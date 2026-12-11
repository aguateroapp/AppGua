/**
 * Tipos de facturación permitidos por cliente.
 */
export type TipoFacturacion = 'A' | 'B' | 'C';

/**
 * Condición comercial del cliente.
 */
export type CondicionVenta = 'contado' | 'cuenta_corriente' | 'abono_mensual';

/**
 * Estado operativo del reparto diario.
 */
export type EstadoReparto = 'pendiente' | 'en_calle' | 'cerrado';

/**
 * Estado de cada parada en la hoja de ruta del repartidor.
 */
export type EstadoParada =
  | 'pendiente'
  | 'entregado'
  | 'ausente'
  | 'no_compro'
  | 'no_visitar';

/**
 * Métodos de cobro soportados al registrar una parada.
 */
export type MetodoCobro = 'efectivo' | 'transferencia' | 'fiado' | 'pago_a_cuenta';

/**
 * Categorías base del catálogo de productos.
 */
export type CategoriaProducto =
  | 'bidon'
  | 'soda'
  | 'dispenser'
  | 'descartable'
  | 'otro';

/**
 * Tipos de eventos registrados en la cola Outbox para sincronización idempotente.
 */
export type OutboxEventType =
  | 'entrega_parada'
  | 'actualizar_observacion'
  | 'actualizar_precio';

/**
 * Estado de procesamiento de cada ítem en la cola Outbox.
 */
export type OutboxStatus = 'pending' | 'syncing' | 'synced' | 'error';

/**
 * Metadatos del reparto diario activo descargado en IndexedDB.
 */
export interface RepartoActivoRecord {
  id: string;
  fecha: string;
  rutaId: string;
  rutaNombre: string;
  camionId: string;
  camionPatente?: string;
  repartidorId: string;
  estado: EstadoReparto;
  iniciadoAt?: string;
  lastSyncedAt: string;
}

/**
 * Parada individual dentro de la hoja de ruta diaria (fija o temporal).
 */
export interface ParadaHojaRutaRecord {
  id: string;
  repartoId: string;
  clienteId: string;
  orden: number;
  esVisitaTemporal: boolean;
  estado: EstadoParada;
  entregaIdLocal?: string;
  updatedAt: string;
}

/**
 * Ítem resumido de consumo histórico para consulta offline en calle.
 */
export interface ConsumoRecienteItem {
  fecha: string;
  productoId: string;
  productoNombre: string;
  cantidad: number;
}

/**
 * Ficha local del cliente asignado a la hoja de ruta.
 */
export interface ClienteLocalRecord {
  id: string;
  nombre: string;
  direccion: string;
  calle?: string;
  altura?: string;
  pisoDepto?: string;
  referencias?: string;
  telefono?: string;
  observaciones: string;
  tipoFacturacion: TipoFacturacion;
  condicionVenta: CondicionVenta;
  /** Mapa productoId -> precio unitario personalizado */
  preciosPersonalizados: Record<string, number>;
  /** Positivo indica deuda del cliente; negativo indica saldo a favor */
  saldoCuentaCorriente: number;
  envasesAdeudados: number;
  historialConsumo: ConsumoRecienteItem[];
  updatedAt: string;
}

/**
 * Producto del catálogo disponible para venta/entrega en reparto.
 */
export interface ProductoLocalRecord {
  id: string;
  nombre: string;
  categoria: CategoriaProducto;
  precioBase: number;
  esRetornable: boolean;
  activo: boolean;
  updatedAt: string;
}

/**
 * Estado en tiempo real del stock cargado en el camión para el reparto activo.
 */
export interface StockCamionRecord {
  productoId: string;
  repartoId: string;
  cargaInicial: number;
  llenosRestantes: number;
  vaciosAcumulados: number;
  updatedAt: string;
}

/**
 * Detalle de un producto entregado en una parada.
 */
export interface EntregaItemPayload {
  productoId: string;
  cantidad: number;
  precioUnitario: number;
}

/**
 * Detalle de cobro asociado a una parada.
 */
export interface CobroPayload {
  metodo: MetodoCobro;
  monto: number;
}

/**
 * Payload para eventos de registro de parada/entrega en calle.
 */
export interface EntregaParadaPayload {
  paradaId: string;
  clienteId: string;
  estado: Exclude<EstadoParada, 'pendiente'>;
  items: EntregaItemPayload[];
  envasesVaciosRecuperados: number;
  envasesAdeudadosDelta: number;
  cobros: CobroPayload[];
  observaciones?: string;
  registradoAt: string;
}

/**
 * Payload para actualización de observaciones operativas del cliente desde calle.
 */
export interface ActualizarObservacionPayload {
  clienteId: string;
  observaciones: string;
  registradoAt: string;
}

/**
 * Payload para modificación de precio personalizado del cliente desde calle.
 */
export interface ActualizarPrecioPayload {
  clienteId: string;
  productoId: string;
  precioAnterior: number;
  precioNuevo: number;
  registradoAt: string;
}

/**
 * Unión discriminada de payloads soportados por la cola Outbox.
 */
export type OutboxPayload =
  | EntregaParadaPayload
  | ActualizarObservacionPayload
  | ActualizarPrecioPayload;

/**
 * Registro persistido en la tabla `outbox` de IndexedDB.
 */
export interface OutboxRecord {
  id?: number;
  idempotencyKey: string;
  repartoId: string;
  type: OutboxEventType;
  payload: OutboxPayload;
  status: OutboxStatus;
  retryCount: number;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
  nextRetryAt: string | null;
}

/**
 * Metadatos auxiliares de sincronización y sesión local.
 */
export interface SyncMetaRecord {
  key: string;
  value: string;
  updatedAt: string;
}
