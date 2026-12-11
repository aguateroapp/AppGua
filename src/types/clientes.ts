import type {
  CategoriaProducto,
  CondicionVenta,
  TipoFacturacion,
} from '@/db/schema';

export type { CategoriaProducto, CondicionVenta, TipoFacturacion };

/**
 * Métodos de pago aceptados al registrar un cobro o cancelación en cuenta corriente.
 */
export type MetodoPagoCuentaCorriente = 'efectivo' | 'transferencia' | 'otro';

/**
 * Tipos de movimiento en la cuenta corriente del cliente.
 */
export type TipoMovimientoCuentaCorriente =
  | 'fiado'
  | 'pago'
  | 'cancelacion_mensual'
  | 'ajuste';

/**
 * Origen de una modificación de precio unitario personalizado.
 */
export type OrigenCambioPrecio = 'admin' | 'reparto';

/**
 * Representación completa de un cliente en el panel `/admin`.
 */
export interface ClienteAdmin {
  id: string;
  nombre: string;
  calle: string;
  altura: string;
  pisoDepto: string;
  referencias: string;
  telefono: string;
  observaciones: string;
  tipoFacturacion: TipoFacturacion;
  condicionVenta: CondicionVenta;
  /** Positivo = deuda del cliente; negativo = saldo a favor */
  saldoCuentaCorriente: number;
  envasesAdeudados: number;
  activo: boolean;
  createdAt: string;
  updatedAt: string;
}

/**
 * Datos editables desde el formulario de alta o edición de cliente.
 */
export interface ClienteFormInput {
  nombre: string;
  calle: string;
  altura: string;
  pisoDepto?: string;
  referencias?: string;
  telefono?: string;
  observaciones?: string;
  tipoFacturacion: TipoFacturacion;
  condicionVenta: CondicionVenta;
}

/**
 * Filtros soportados para el listado y búsqueda rápida de clientes.
 */
export interface ClientesListFilters {
  search?: string;
  condicionVenta?: CondicionVenta | 'todas';
  soloConDeuda?: boolean;
  limit?: number;
  offset?: number;
}

/**
 * Producto activo del catálogo con su precio base de referencia.
 */
export interface ProductoCatalogo {
  id: string;
  nombre: string;
  categoria: CategoriaProducto;
  precioBase: number;
  esRetornable: boolean;
  activo: boolean;
}

/**
 * Precio unitario personalizado vigente para un cliente y producto.
 */
export interface PrecioCliente {
  id: string;
  clienteId: string;
  productoId: string;
  precioUnitario: number;
  updatedAt: string;
}

/**
 * Registro de auditoría cuando se modifica un precio (especialmente desde `/reparto`).
 */
export interface HistorialPrecioItem {
  id: string;
  clienteId: string;
  clienteNombre?: string;
  productoId: string;
  productoNombre?: string;
  precioAnterior: number;
  precioNuevo: number;
  origen: OrigenCambioPrecio;
  modificadoPorId: string | null;
  modificadoPorNombre?: string;
  revisadoPorAdmin: boolean;
  createdAt: string;
}

/**
 * Movimiento cronológico de la cuenta corriente de un cliente.
 */
export interface MovimientoCuentaCorriente {
  id: string;
  clienteId: string;
  tipo: TipoMovimientoCuentaCorriente;
  metodoPago: MetodoPagoCuentaCorriente | null;
  monto: number;
  saldoResultante: number | null;
  observacion: string;
  createdAt: string;
  registradoPorId: string | null;
}

/**
 * Datos requeridos para registrar un pago parcial, total o excedente en cuenta corriente.
 */
export interface RegistrarPagoInput {
  clienteId: string;
  monto: number;
  metodoPago: MetodoPagoCuentaCorriente;
  observacion?: string;
  idempotencyKey?: string;
}

/**
 * Contrato desacoplado de acceso a datos para el módulo de clientes en `/admin`.
 * Permite adaptar fácilmente el frontend cuando el esquema o RPCs del backend cambien,
 * o inyectar un repositorio mock durante el desarrollo.
 */
export interface ClientesRepository {
  listClientes(filters?: ClientesListFilters): Promise<ClienteAdmin[]>;
  createCliente(input: ClienteFormInput): Promise<ClienteAdmin>;
  updateCliente(
    clienteId: string,
    input: ClienteFormInput,
  ): Promise<ClienteAdmin>;
  listProductosActivos(): Promise<ProductoCatalogo[]>;
  getClienteDetalle(clienteId: string): Promise<ClienteDetalleData>;
  upsertPrecioCliente(
    clienteId: string,
    productoId: string,
    precioUnitario: number,
  ): Promise<PrecioCliente>;
  registrarPagoCuentaCorriente(
    input: RegistrarPagoInput,
  ): Promise<MovimientoCuentaCorriente>;
  cancelarDeudaMensual(
    clienteId: string,
    metodoPago: MetodoPagoCuentaCorriente,
    observacion?: string,
    idempotencyKey?: string,
  ): Promise<MovimientoCuentaCorriente>;
  listAlertasCambioPrecio(
    soloPendientes?: boolean,
  ): Promise<HistorialPrecioItem[]>;
  marcarAlertaPrecioRevisada(historialId: string): Promise<void>;
}

/**
 * Ítem del historial cronológico de entregas/consumo del cliente.
 */
export interface ConsumoClienteItem {
  id: string;
  fecha: string;
  productoId: string;
  productoNombre: string;
  cantidad: number;
  precioUnitario: number | null;
}

/**
 * Paquete completo para la vista de detalle de cliente en `/admin`.
 */
export interface ClienteDetalleData {
  cliente: ClienteAdmin;
  productos: ProductoCatalogo[];
  preciosPersonalizados: PrecioCliente[];
  historialPrecios: HistorialPrecioItem[];
  movimientos: MovimientoCuentaCorriente[];
  consumo: ConsumoClienteItem[];
}
