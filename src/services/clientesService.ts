import type { SupabaseClient } from '@supabase/supabase-js';
import { generateIdempotencyKey } from '@/db';
import { supabase } from '@/lib/supabase';
import type {
  CategoriaProducto,
  ClienteAdmin,
  ClienteDetalleData,
  ClienteFormInput,
  ClientesListFilters,
  ClientesRepository,
  CondicionVenta,
  ConsumoClienteItem,
  HistorialPrecioItem,
  MetodoPagoCuentaCorriente,
  MovimientoCuentaCorriente,
  OrigenCambioPrecio,
  PrecioCliente,
  ProductoCatalogo,
  RegistrarPagoInput,
  TipoFacturacion,
  TipoMovimientoCuentaCorriente,
} from '@/types/clientes';

const MAX_SEARCH_LENGTH = 80;
const MAX_TEXT_LENGTH = 500;
const DEFAULT_LIST_LIMIT = 100;

const VALID_FACTURACION: ReadonlySet<TipoFacturacion> = new Set(['A', 'B', 'C']);
const VALID_CONDICION_VENTA: ReadonlySet<CondicionVenta> = new Set([
  'contado',
  'cuenta_corriente',
  'abono_mensual',
]);
const VALID_METODOS_PAGO: ReadonlySet<MetodoPagoCuentaCorriente> = new Set([
  'efectivo',
  'transferencia',
  'otro',
]);

interface AuthenticatedContext {
  client: SupabaseClient;
  userId: string;
}

interface PostgrestErrorLike {
  code?: string;
  message?: string;
  status?: number;
}

/**
 * Verifica de forma fail-closed que el cliente Supabase esté configurado y que
 * exista una sesión autenticada activa antes de consultar o mutar datos.
 */
async function requireAuthenticatedSupabase(): Promise<AuthenticatedContext> {
  if (!supabase) {
    throw new Error('Supabase no está configurado en este entorno.');
  }

  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();

  if (error || !session?.access_token || !session.user?.id) {
    throw new Error('Sesión expirada o no autenticada. Volvé a iniciar sesión.');
  }

  return {
    client: supabase,
    userId: session.user.id,
  };
}

/**
 * Limpia y escapa términos de búsqueda para filtros PostgREST (`.ilike` / `.or`),
 * evitando inyección de operadores lógicos o comodines no deseados.
 */
export function sanitizePostgrestSearchTerm(term: string): string {
  const trimmed = term.trim().slice(0, MAX_SEARCH_LENGTH);
  if (!trimmed) {
    return '';
  }

  // Elimina delimitadores de sintaxis de filtros `.or(...)` en PostgREST
  const withoutOperators = trimmed.replace(/[,()*]/g, ' ').replace(/\s+/g, ' ').trim();
  // Escapa caracteres especiales de LIKE/ILIKE en PostgreSQL
  return withoutOperators.replace(/([%_\\])/g, '\\$1');
}

/**
 * Normaliza un número de teléfono/WhatsApp conservando únicamente dígitos y un
 * prefijo `+` opcional; devuelve `null` si queda vacío o no tiene longitud válida.
 */
export function sanitizePhoneNumber(raw?: string | null): string | null {
  if (!raw) {
    return null;
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  const hasLeadingPlus = trimmed.startsWith('+');
  const digitsOnly = trimmed.replace(/\D/g, '');
  if (digitsOnly.length < 6 || digitsOnly.length > 16) {
    return null;
  }

  return hasLeadingPlus ? `+${digitsOnly}` : digitsOnly;
}

/**
 * Construye una URL segura de WhatsApp (`https://wa.me/...`) solo si el teléfono
 * contiene dígitos válidos.
 */
export function buildSafeWhatsAppUrl(phone?: string | null): string | null {
  const normalized = sanitizePhoneNumber(phone);
  if (!normalized) {
    return null;
  }

  const digits = normalized.replace(/\D/g, '');
  return digits ? `https://wa.me/${digits}` : null;
}

/**
 * Traduce errores de PostgREST/PostgreSQL a mensajes seguros en español sin
 * exponer nombres internos de tablas, columnas ni trazas SQL.
 */
function sanitizeClientesError(error: unknown, fallback: string): Error {
  if (error instanceof Error && !('code' in error) && !('status' in error)) {
    return error;
  }

  const pgError = (error ?? {}) as PostgrestErrorLike;
  const code = typeof pgError.code === 'string' ? pgError.code : undefined;
  const status = typeof pgError.status === 'number' ? pgError.status : undefined;

  if (status === 401 || code === 'PGRST301' || code === 'PGRST302') {
    return new Error('Tu sesión venció. Volvé a iniciar sesión.');
  }

  if (status === 403 || code === '42501') {
    return new Error('No tenés permisos de encargado para realizar esta acción.');
  }

  if (status === 404 || code === '42P01' || code === 'PGRST205') {
    return new Error(
      'El módulo de clientes aún no está disponible en la base de datos.',
    );
  }

  if (code === '23505') {
    return new Error('Ya existe un registro con los mismos datos.');
  }

  if (code === '22P02' || code === '23503' || code === '23514' || status === 400 || status === 422) {
    return new Error('Los datos ingresados no cumplen las validaciones requeridas.');
  }

  return new Error(fallback);
}

/**
 * Valida los campos del formulario de alta/edición de cliente y devuelve los
 * valores saneados listos para persistir en Supabase.
 */
function validateClienteInput(input: ClienteFormInput): {
  nombre: string;
  calle: string;
  altura: string;
  piso_depto: string | null;
  referencias: string | null;
  telefono: string | null;
  observaciones: string;
  tipo_facturacion: TipoFacturacion;
  condicion_venta: CondicionVenta;
} {
  const nombre = input.nombre.trim();
  const calle = input.calle.trim();
  const altura = input.altura.trim();

  if (!nombre || nombre.length > 150) {
    throw new Error('El nombre o razón social es obligatorio (máximo 150 caracteres).');
  }

  if (!calle || calle.length > 150) {
    throw new Error('La calle es obligatoria (máximo 150 caracteres).');
  }

  if (!altura || altura.length > 30) {
    throw new Error('La altura es obligatoria (máximo 30 caracteres).');
  }

  if (!VALID_FACTURACION.has(input.tipoFacturacion)) {
    throw new Error('El tipo de facturación debe ser A, B o C.');
  }

  if (!VALID_CONDICION_VENTA.has(input.condicionVenta)) {
    throw new Error('La condición de venta seleccionada no es válida.');
  }

  const rawPhone = input.telefono?.trim() ?? '';
  let telefono: string | null = null;
  if (rawPhone) {
    telefono = sanitizePhoneNumber(rawPhone);
    if (!telefono) {
      throw new Error('El teléfono/WhatsApp ingresado no es válido.');
    }
  }

  const pisoDepto = input.pisoDepto?.trim().slice(0, 60) || null;
  const referencias = input.referencias?.trim().slice(0, MAX_TEXT_LENGTH) || null;
  const observaciones = input.observaciones?.trim().slice(0, MAX_TEXT_LENGTH) ?? '';

  return {
    nombre,
    calle,
    altura,
    piso_depto: pisoDepto,
    referencias,
    telefono,
    observaciones,
    tipo_facturacion: input.tipoFacturacion,
    condicion_venta: input.condicionVenta,
  };
}

/**
 * Convierte un valor desconocido a número finito con valor por defecto seguro.
 */
function toSafeNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return fallback;
}

/**
 * Convierte una fila de la tabla `clientes` al modelo `ClienteAdmin`.
 */
function mapClienteRow(row: Record<string, unknown>): ClienteAdmin {
  const tipoFacturacion = VALID_FACTURACION.has(row.tipo_facturacion as TipoFacturacion)
    ? (row.tipo_facturacion as TipoFacturacion)
    : 'B';

  const condicionVenta = VALID_CONDICION_VENTA.has(row.condicion_venta as CondicionVenta)
    ? (row.condicion_venta as CondicionVenta)
    : 'contado';

  return {
    id: String(row.id ?? ''),
    nombre: String(row.nombre ?? row.razon_social ?? ''),
    calle: String(row.calle ?? ''),
    altura: String(row.altura ?? ''),
    pisoDepto: typeof row.piso_depto === 'string' ? row.piso_depto : '',
    referencias: typeof row.referencias === 'string' ? row.referencias : '',
    telefono: typeof row.telefono === 'string' ? row.telefono : '',
    observaciones: typeof row.observaciones === 'string' ? row.observaciones : '',
    tipoFacturacion,
    condicionVenta,
    saldoCuentaCorriente: toSafeNumber(row.saldo_cuenta_corriente, 0),
    envasesAdeudados: toSafeNumber(row.envases_adeudados, 0),
    activo: row.activo !== false,
    createdAt: typeof row.created_at === 'string' ? row.created_at : '',
    updatedAt: typeof row.updated_at === 'string' ? row.updated_at : '',
  };
}

/**
 * Convierte una fila de `productos` al modelo `ProductoCatalogo`.
 */
function mapProductoRow(row: Record<string, unknown>): ProductoCatalogo {
  const rawCategoria = String(row.categoria ?? 'otro') as CategoriaProducto;
  const categoria: CategoriaProducto =
    rawCategoria === 'bidon' ||
    rawCategoria === 'soda' ||
    rawCategoria === 'dispenser' ||
    rawCategoria === 'descartable'
      ? rawCategoria
      : 'otro';

  return {
    id: String(row.id ?? ''),
    nombre: String(row.nombre ?? ''),
    categoria,
    precioBase: toSafeNumber(row.precio_base, 0),
    esRetornable: Boolean(row.es_retornable),
    activo: row.activo !== false,
  };
}

/**
 * Convierte una fila de `precios_cliente` al modelo `PrecioCliente`.
 */
function mapPrecioClienteRow(row: Record<string, unknown>): PrecioCliente {
  return {
    id: String(row.id ?? ''),
    clienteId: String(row.cliente_id ?? ''),
    productoId: String(row.producto_id ?? ''),
    precioUnitario: toSafeNumber(row.precio_unitario, 0),
    updatedAt: typeof row.updated_at === 'string' ? row.updated_at : '',
  };
}

/**
 * Convierte una fila de `historial_precios` al modelo `HistorialPrecioItem`.
 */
function mapHistorialPrecioRow(row: Record<string, unknown>): HistorialPrecioItem {
  const origen: OrigenCambioPrecio =
    row.origen === 'reparto' ? 'reparto' : 'admin';

  const clienteRel =
    row.clientes && typeof row.clientes === 'object'
      ? (row.clientes as Record<string, unknown>)
      : null;
  const productoRel =
    row.productos && typeof row.productos === 'object'
      ? (row.productos as Record<string, unknown>)
      : null;

  return {
    id: String(row.id ?? ''),
    clienteId: String(row.cliente_id ?? ''),
    clienteNombre:
      clienteRel && typeof clienteRel.nombre === 'string'
        ? clienteRel.nombre
        : undefined,
    productoId: String(row.producto_id ?? ''),
    productoNombre:
      productoRel && typeof productoRel.nombre === 'string'
        ? productoRel.nombre
        : undefined,
    precioAnterior: toSafeNumber(row.precio_anterior, 0),
    precioNuevo: toSafeNumber(row.precio_nuevo, 0),
    origen,
    modificadoPorId:
      typeof row.modificado_por === 'string' ? row.modificado_por : null,
    modificadoPorNombre:
      typeof row.modificado_por_nombre === 'string'
        ? row.modificado_por_nombre
        : undefined,
    revisadoPorAdmin: Boolean(row.revisado_por_admin),
    createdAt: typeof row.created_at === 'string' ? row.created_at : '',
  };
}

/**
 * Convierte una fila de `movimientos_cuenta_corriente` al modelo tipado.
 */
function mapMovimientoRow(row: Record<string, unknown>): MovimientoCuentaCorriente {
  const rawTipo = String(row.tipo ?? 'ajuste') as TipoMovimientoCuentaCorriente;
  const tipo: TipoMovimientoCuentaCorriente =
    rawTipo === 'fiado' ||
    rawTipo === 'pago' ||
    rawTipo === 'cancelacion_mensual' ||
    rawTipo === 'ajuste'
      ? rawTipo
      : 'ajuste';

  const rawMetodo = row.metodo_pago;
  const metodoPago: MetodoPagoCuentaCorriente | null =
    rawMetodo === 'efectivo' || rawMetodo === 'transferencia' || rawMetodo === 'otro'
      ? rawMetodo
      : null;

  return {
    id: String(row.id ?? ''),
    clienteId: String(row.cliente_id ?? ''),
    tipo,
    metodoPago,
    monto: toSafeNumber(row.monto, 0),
    saldoResultante:
      row.saldo_resultante !== null && row.saldo_resultante !== undefined
        ? toSafeNumber(row.saldo_resultante, 0)
        : null,
    observacion: typeof row.observacion === 'string' ? row.observacion : '',
    createdAt: typeof row.created_at === 'string' ? row.created_at : '',
    registradoPorId:
      typeof row.registrado_por === 'string' ? row.registrado_por : null,
  };
}

/**
 * Convierte un registro de ítem entregado al modelo cronológico de consumo.
 */
function mapConsumoRow(row: Record<string, unknown>): ConsumoClienteItem {
  const productoRel =
    row.productos && typeof row.productos === 'object'
      ? (row.productos as Record<string, unknown>)
      : null;
  const entregaRel =
    row.entregas && typeof row.entregas === 'object'
      ? (row.entregas as Record<string, unknown>)
      : null;

  const fecha =
    typeof row.created_at === 'string'
      ? row.created_at
      : entregaRel && typeof entregaRel.created_at === 'string'
        ? entregaRel.created_at
        : '';

  return {
    id: String(row.id ?? ''),
    fecha,
    productoId: String(row.producto_id ?? ''),
    productoNombre:
      productoRel && typeof productoRel.nombre === 'string'
        ? productoRel.nombre
        : 'Producto',
    cantidad: toSafeNumber(row.cantidad, 0),
    precioUnitario:
      row.precio_unitario !== null && row.precio_unitario !== undefined
        ? toSafeNumber(row.precio_unitario, 0)
        : null,
  };
}

/**
 * Implementación por defecto del repositorio de clientes sobre Supabase PostgREST.
 * Centraliza el mapeo de tablas y columnas para facilitar su adaptación al contrato
 * definitivo de base de datos o RPCs del backend.
 */
export const supabaseClientesRepository: ClientesRepository = {
  async listClientes(
    filters: ClientesListFilters = {},
  ): Promise<ClienteAdmin[]> {
    const { client } = await requireAuthenticatedSupabase();

    const limit = Math.min(Math.max(filters.limit ?? DEFAULT_LIST_LIMIT, 1), 200);
    const offset = Math.max(filters.offset ?? 0, 0);

    let query = client
      .from('clientes')
      .select('*')
      .order('nombre', { ascending: true })
      .range(offset, offset + limit - 1);

    if (filters.condicionVenta && filters.condicionVenta !== 'todas') {
      query = query.eq('condicion_venta', filters.condicionVenta);
    }

    if (filters.soloConDeuda) {
      query = query.gt('saldo_cuenta_corriente', 0);
    }

    const sanitizedSearch = sanitizePostgrestSearchTerm(filters.search ?? '');
    if (sanitizedSearch) {
      const pattern = `%${sanitizedSearch}%`;
      query = query.or(
        `nombre.ilike.${pattern},calle.ilike.${pattern},telefono.ilike.${pattern}`,
      );
    }

    const { data, error } = await query;
    if (error) {
      throw sanitizeClientesError(error, 'No se pudo cargar la cartera de clientes.');
    }

    return (data ?? []).map((row) => mapClienteRow(row as Record<string, unknown>));
  },

  async createCliente(input: ClienteFormInput): Promise<ClienteAdmin> {
    const { client } = await requireAuthenticatedSupabase();
    const validated = validateClienteInput(input);

    const { data, error } = await client
      .from('clientes')
      .insert(validated)
      .select('*')
      .single();

    if (error || !data) {
      throw sanitizeClientesError(error, 'No se pudo crear el cliente.');
    }

    return mapClienteRow(data as Record<string, unknown>);
  },

  async updateCliente(
    clienteId: string,
    input: ClienteFormInput,
  ): Promise<ClienteAdmin> {
    const { client } = await requireAuthenticatedSupabase();
    const validated = validateClienteInput(input);

    const { data, error } = await client
      .from('clientes')
      .update(validated)
      .eq('id', clienteId)
      .select('*')
      .single();

    if (error || !data) {
      throw sanitizeClientesError(error, 'No se pudo actualizar el cliente.');
    }

    return mapClienteRow(data as Record<string, unknown>);
  },

  async listProductosActivos(): Promise<ProductoCatalogo[]> {
    const { client } = await requireAuthenticatedSupabase();

    const { data, error } = await client
      .from('productos')
      .select('*')
      .eq('activo', true)
      .order('nombre', { ascending: true });

    if (error) {
      throw sanitizeClientesError(error, 'No se pudo cargar el catálogo de productos.');
    }

    return (data ?? []).map((row) => mapProductoRow(row as Record<string, unknown>));
  },

  async getClienteDetalle(clienteId: string): Promise<ClienteDetalleData> {
    const { client } = await requireAuthenticatedSupabase();

    const [
      clienteRes,
      productosRes,
      preciosRes,
      historialRes,
      movimientosRes,
      consumoRes,
    ] = await Promise.all([
      client.from('clientes').select('*').eq('id', clienteId).single(),
      client
        .from('productos')
        .select('*')
        .eq('activo', true)
        .order('nombre', { ascending: true }),
      client.from('precios_cliente').select('*').eq('cliente_id', clienteId),
      client
        .from('historial_precios')
        .select('*, productos(nombre)')
        .eq('cliente_id', clienteId)
        .order('created_at', { ascending: false })
        .limit(50),
      client
        .from('movimientos_cuenta_corriente')
        .select('*')
        .eq('cliente_id', clienteId)
        .order('created_at', { ascending: false })
        .limit(100),
      client
        .from('entrega_items')
        .select(
          'id, producto_id, cantidad, precio_unitario, created_at, productos(nombre), entregas!inner(cliente_id, created_at)',
        )
        .eq('entregas.cliente_id', clienteId)
        .order('created_at', { ascending: false })
        .limit(100),
    ]);

    if (clienteRes.error || !clienteRes.data) {
      throw sanitizeClientesError(
        clienteRes.error,
        'No se pudo cargar la ficha del cliente.',
      );
    }

    if (productosRes.error) {
      throw sanitizeClientesError(
        productosRes.error,
        'No se pudo cargar el catálogo de productos.',
      );
    }

    if (preciosRes.error) {
      throw sanitizeClientesError(
        preciosRes.error,
        'No se pudieron cargar los precios personalizados.',
      );
    }

    if (historialRes.error) {
      throw sanitizeClientesError(
        historialRes.error,
        'No se pudo cargar el historial de precios.',
      );
    }

    if (movimientosRes.error) {
      throw sanitizeClientesError(
        movimientosRes.error,
        'No se pudieron cargar los movimientos de cuenta corriente.',
      );
    }

    if (consumoRes.error) {
      throw sanitizeClientesError(
        consumoRes.error,
        'No se pudo cargar el historial de consumo.',
      );
    }

    return {
      cliente: mapClienteRow(clienteRes.data as Record<string, unknown>),
      productos: (productosRes.data ?? []).map((r) =>
        mapProductoRow(r as Record<string, unknown>),
      ),
      preciosPersonalizados: (preciosRes.data ?? []).map((r) =>
        mapPrecioClienteRow(r as Record<string, unknown>),
      ),
      historialPrecios: (historialRes.data ?? []).map((r) =>
        mapHistorialPrecioRow(r as Record<string, unknown>),
      ),
      movimientos: (movimientosRes.data ?? []).map((r) =>
        mapMovimientoRow(r as Record<string, unknown>),
      ),
      consumo: (consumoRes.data ?? []).map((r) =>
        mapConsumoRow(r as Record<string, unknown>),
      ),
    };
  },

  async upsertPrecioCliente(
    clienteId: string,
    productoId: string,
    precioUnitario: number,
  ): Promise<PrecioCliente> {
    const { client } = await requireAuthenticatedSupabase();

    const { data, error } = await client
      .from('precios_cliente')
      .upsert(
        {
          cliente_id: clienteId,
          producto_id: productoId,
          precio_unitario: Math.round(precioUnitario * 100) / 100,
        },
        { onConflict: 'cliente_id,producto_id' },
      )
      .select('*')
      .single();

    if (error || !data) {
      throw sanitizeClientesError(
        error,
        'No se pudo guardar el precio personalizado.',
      );
    }

    return mapPrecioClienteRow(data as Record<string, unknown>);
  },

  async registrarPagoCuentaCorriente(
    input: RegistrarPagoInput,
  ): Promise<MovimientoCuentaCorriente> {
    const { client, userId } = await requireAuthenticatedSupabase();
    const observacion = input.observacion?.trim().slice(0, MAX_TEXT_LENGTH) ?? '';

    // TODO(backend): Reemplazar por RPC transaccional que reciba `p_idempotency_key: input.idempotencyKey`
    // y derive `registrado_por` desde `auth.uid()` en el servidor.
    const { data, error } = await client
      .from('movimientos_cuenta_corriente')
      .insert({
        cliente_id: input.clienteId,
        tipo: 'pago',
        metodo_pago: input.metodoPago,
        monto: Math.round(input.monto * 100) / 100,
        observacion,
        registrado_por: userId,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw sanitizeClientesError(error, 'No se pudo registrar el pago.');
    }

    return mapMovimientoRow(data as Record<string, unknown>);
  },

  async cancelarDeudaMensual(
    clienteId: string,
    metodoPago: MetodoPagoCuentaCorriente,
    observacion?: string,
    _idempotencyKey?: string,
  ): Promise<MovimientoCuentaCorriente> {
    const { client, userId } = await requireAuthenticatedSupabase();

    // TODO(backend): Reemplazar lectura + insert por un RPC transaccional con
    // `SELECT ... FOR UPDATE` e `idempotency_key` para evitar condiciones de carrera.
    const { data: clienteRow, error: clienteError } = await client
      .from('clientes')
      .select('saldo_cuenta_corriente')
      .eq('id', clienteId)
      .single();

    if (clienteError || !clienteRow) {
      throw sanitizeClientesError(
        clienteError,
        'No se pudo consultar el saldo actual del cliente.',
      );
    }

    const deudaActual = toSafeNumber(
      (clienteRow as Record<string, unknown>).saldo_cuenta_corriente,
      0,
    );

    if (deudaActual <= 0) {
      throw new Error('El cliente no tiene deuda pendiente para cancelar.');
    }

    const obs =
      observacion?.trim().slice(0, MAX_TEXT_LENGTH) ||
      'Cancelación directa de deuda mensual';

    const { data, error } = await client
      .from('movimientos_cuenta_corriente')
      .insert({
        cliente_id: clienteId,
        tipo: 'cancelacion_mensual',
        metodo_pago: metodoPago,
        monto: Math.round(deudaActual * 100) / 100,
        observacion: obs,
        registrado_por: userId,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw sanitizeClientesError(error, 'No se pudo cancelar la deuda mensual.');
    }

    return mapMovimientoRow(data as Record<string, unknown>);
  },

  async listAlertasCambioPrecio(
    soloPendientes = true,
  ): Promise<HistorialPrecioItem[]> {
    const { client } = await requireAuthenticatedSupabase();

    let query = client
      .from('historial_precios')
      .select('*, clientes(nombre), productos(nombre)')
      .eq('origen', 'reparto')
      .order('created_at', { ascending: false })
      .limit(50);

    if (soloPendientes) {
      query = query.eq('revisado_por_admin', false);
    }

    const { data, error } = await query;
    if (error) {
      throw sanitizeClientesError(
        error,
        'No se pudieron cargar las alertas de cambio de precio.',
      );
    }

    return (data ?? []).map((row) =>
      mapHistorialPrecioRow(row as Record<string, unknown>),
    );
  },

  async marcarAlertaPrecioRevisada(historialId: string): Promise<void> {
    const { client } = await requireAuthenticatedSupabase();

    const { error } = await client
      .from('historial_precios')
      .update({ revisado_por_admin: true })
      .eq('id', historialId);

    if (error) {
      throw sanitizeClientesError(
        error,
        'No se pudo marcar la alerta de precio como revisada.',
      );
    }
  },
};

let activeClientesRepository: ClientesRepository = supabaseClientesRepository;

/**
 * Devuelve el repositorio de clientes actualmente configurado.
 */
export function getClientesRepository(): ClientesRepository {
  return activeClientesRepository;
}

/**
 * Permite reemplazar el repositorio activo de clientes (por ejemplo, para
 * pruebas, mocks locales o al adaptar el contrato definitivo del backend).
 */
export function setClientesRepository(repository: ClientesRepository): void {
  activeClientesRepository = repository;
}

/**
 * Lista los clientes de la cartera aplicando búsqueda rápida saneada y filtros
 * por condición de venta o deuda vigente.
 */
export async function listClientes(
  filters: ClientesListFilters = {},
): Promise<ClienteAdmin[]> {
  return activeClientesRepository.listClientes(filters);
}

/**
 * Crea un nuevo cliente validando todos los datos de contacto y comerciales.
 */
export async function createCliente(
  input: ClienteFormInput,
): Promise<ClienteAdmin> {
  validateClienteInput(input);
  return activeClientesRepository.createCliente(input);
}

/**
 * Actualiza los datos operativos y comerciales de un cliente existente.
 */
export async function updateCliente(
  clienteId: string,
  input: ClienteFormInput,
): Promise<ClienteAdmin> {
  if (!clienteId.trim()) {
    throw new Error('Identificador de cliente inválido.');
  }

  validateClienteInput(input);
  return activeClientesRepository.updateCliente(clienteId, input);
}

/**
 * Obtiene el catálogo de productos activos ordenados alfabéticamente para
 * configurar precios personalizados por cliente.
 */
export async function listProductosActivos(): Promise<ProductoCatalogo[]> {
  return activeClientesRepository.listProductosActivos();
}

/**
 * Carga la ficha integral de un cliente: datos base, catálogo activo, precios
 * personalizados, auditoría de precios, cuenta corriente e historial de consumo.
 */
export async function getClienteDetalle(
  clienteId: string,
): Promise<ClienteDetalleData> {
  if (!clienteId.trim()) {
    throw new Error('Identificador de cliente inválido.');
  }

  return activeClientesRepository.getClienteDetalle(clienteId);
}

/**
 * Crea o actualiza el precio personalizado de un producto para un cliente.
 */
export async function upsertPrecioCliente(
  clienteId: string,
  productoId: string,
  precioUnitario: number,
): Promise<PrecioCliente> {
  if (!clienteId.trim() || !productoId.trim()) {
    throw new Error('Cliente y producto son obligatorios para definir precio.');
  }

  if (!Number.isFinite(precioUnitario) || precioUnitario < 0) {
    throw new Error('El precio personalizado debe ser un número mayor o igual a 0.');
  }

  return activeClientesRepository.upsertPrecioCliente(
    clienteId,
    productoId,
    precioUnitario,
  );
}

/**
 * Registra un pago parcial, total o excedente en cuenta corriente generando
 * una clave de idempotencia por operación.
 */
export async function registrarPagoCuentaCorriente(
  input: RegistrarPagoInput,
): Promise<MovimientoCuentaCorriente> {
  if (!input.clienteId.trim()) {
    throw new Error('Identificador de cliente inválido.');
  }

  if (!Number.isFinite(input.monto) || input.monto <= 0) {
    throw new Error('El monto del pago debe ser mayor a 0.');
  }

  if (!VALID_METODOS_PAGO.has(input.metodoPago)) {
    throw new Error('Método de pago no válido.');
  }

  const idempotencyKey = input.idempotencyKey?.trim() || generateIdempotencyKey();
  return activeClientesRepository.registrarPagoCuentaCorriente({
    ...input,
    idempotencyKey,
  });
}

/**
 * Cancela la deuda mensual vigente generando una clave de idempotencia por operación.
 */
export async function cancelarDeudaMensual(
  clienteId: string,
  metodoPago: MetodoPagoCuentaCorriente,
  observacion?: string,
  idempotencyKey?: string,
): Promise<MovimientoCuentaCorriente> {
  if (!clienteId.trim()) {
    throw new Error('Identificador de cliente inválido.');
  }

  if (!VALID_METODOS_PAGO.has(metodoPago)) {
    throw new Error('Método de pago no válido.');
  }

  const resolvedIdempotencyKey =
    idempotencyKey?.trim() || generateIdempotencyKey();
  return activeClientesRepository.cancelarDeudaMensual(
    clienteId,
    metodoPago,
    observacion,
    resolvedIdempotencyKey,
  );
}

/**
 * Obtiene las modificaciones de precios realizadas desde `/reparto` para alertar
 * al encargado en `/admin`.
 */
export async function listAlertasCambioPrecio(
  soloPendientes = true,
): Promise<HistorialPrecioItem[]> {
  return activeClientesRepository.listAlertasCambioPrecio(soloPendientes);
}

/**
 * Marca como revisada una alerta de cambio de precio realizada por un repartidor.
 */
export async function marcarAlertaPrecioRevisada(
  historialId: string,
): Promise<void> {
  if (!historialId.trim()) {
    throw new Error('Identificador de historial inválido.');
  }

  return activeClientesRepository.marcarAlertaPrecioRevisada(historialId);
}
