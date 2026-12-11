import type { CondicionVenta, TipoFacturacion } from '@/db/schema';

/**
 * Datos generales de la planta y cuentas de cobro para transferencias.
 */
export interface PlantaSettings {
  nombrePlanta: string;
  cuit: string;
  direccion: string;
  telefonoContacto: string;
  aliasTransferencia: string;
  cbuTransferencia: string;
  titularCuenta: string;
}

/**
 * Valores iniciales sugeridos al dar de alta nuevos clientes desde `/admin`.
 */
export interface ClientesDefaultSettings {
  tipoFacturacion: TipoFacturacion;
  condicionVenta: CondicionVenta;
}

/**
 * Reglas operativas sobre modificaciones de precios unitarios desde `/reparto`.
 */
export interface PreciosCalleSettings {
  permitirCambioPrecioEnCalle: boolean;
  porcentajeMaximoCambioPrecio: number;
  requerirRevisionAdminCambioPrecio: boolean;
}

/**
 * Umbrales visuales para alertas de morosidad y envases retornables adeudados.
 * Un valor igual a `0` desactiva la alerta correspondiente.
 */
export interface AlertasLimitesSettings {
  umbralAlertaDeuda: number;
  umbralAlertaEnvases: number;
}

/**
 * Contrato completo de las configuraciones de AppGua.
 */
export interface AppSettings {
  planta: PlantaSettings;
  clientesDefault: ClientesDefaultSettings;
  preciosCalle: PreciosCalleSettings;
  alertas: AlertasLimitesSettings;
}

/**
 * Clave bajo la cual se persisten estas configuraciones en `db.syncMeta`.
 */
export const APP_SETTINGS_META_KEY = 'appSettings';

/**
 * Versión actual de la aplicación inyectada en tiempo de build.
 */
export const APP_VERSION =
  typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.1.0';

/**
 * Valores por defecto del menú de configuraciones.
 */
export const DEFAULT_APP_SETTINGS: AppSettings = {
  planta: {
    nombrePlanta: '',
    cuit: '',
    direccion: '',
    telefonoContacto: '',
    aliasTransferencia: '',
    cbuTransferencia: '',
    titularCuenta: '',
  },
  clientesDefault: {
    tipoFacturacion: 'B',
    condicionVenta: 'contado',
  },
  preciosCalle: {
    permitirCambioPrecioEnCalle: true,
    porcentajeMaximoCambioPrecio: 15,
    requerirRevisionAdminCambioPrecio: true,
  },
  alertas: {
    umbralAlertaDeuda: 50000,
    umbralAlertaEnvases: 5,
  },
};

/**
 * Catálogo descriptivo de las secciones del menú de configuración.
 */
export const APP_SETTINGS_SECTIONS = [
  {
    id: 'planta',
    title: 'Datos de la Planta y Transferencias',
    description:
      'Identidad de la distribuidora y datos bancarios (Alias, CBU/CVU, Titular) visibles en calle.',
    keys: [
      'planta.nombrePlanta',
      'planta.cuit',
      'planta.direccion',
      'planta.telefonoContacto',
      'planta.aliasTransferencia',
      'planta.cbuTransferencia',
      'planta.titularCuenta',
    ],
  },
  {
    id: 'clientesDefault',
    title: 'Valores por Defecto de Clientes',
    description:
      'Condición comercial y tipo de facturación preseleccionados al crear clientes.',
    keys: [
      'clientesDefault.tipoFacturacion',
      'clientesDefault.condicionVenta',
    ],
  },
  {
    id: 'preciosCalle',
    title: 'Permisos de Precios en Calle',
    description:
      'Control sobre la edición de precios desde /reparto, tope porcentual y revisión admin.',
    keys: [
      'preciosCalle.permitirCambioPrecioEnCalle',
      'preciosCalle.porcentajeMaximoCambioPrecio',
      'preciosCalle.requerirRevisionAdminCambioPrecio',
    ],
  },
  {
    id: 'alertas',
    title: 'Límites de Alerta',
    description:
      'Umbrales de deuda en cuenta corriente (ARS) y envases retornables adeudados.',
    keys: ['alertas.umbralAlertaDeuda', 'alertas.umbralAlertaEnvases'],
  },
  {
    id: 'diagnosticoPwa',
    title: 'Diagnóstico Offline y Versión PWA',
    description:
      'Estado de red y cola Outbox, limpieza segura de caché operativa y chequeo de actualización PWA.',
    keys: ['system.syncStatus', 'system.clearOperationalData', 'system.appVersion'],
  },
] as const;

const VALID_FACTURACION: ReadonlySet<TipoFacturacion> = new Set(['A', 'B', 'C']);
const VALID_CONDICION_VENTA: ReadonlySet<CondicionVenta> = new Set([
  'contado',
  'cuenta_corriente',
  'abono_mensual',
]);

function normalizeText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim().slice(0, maxLength);
}

function normalizeNonNegativeNumber(
  value: unknown,
  fallback: number,
  maxValue?: number,
): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return fallback;
  }
  if (typeof maxValue === 'number' && parsed > maxValue) {
    return maxValue;
  }
  return parsed;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Valida y normaliza un objeto arbitrario contra el esquema `AppSettings`,
 * rellenando cualquier campo faltante o inválido con `DEFAULT_APP_SETTINGS`.
 */
export function sanitizeAppSettings(raw: unknown): AppSettings {
  const root = isRecord(raw) ? raw : {};
  const rawPlanta = isRecord(root.planta) ? root.planta : {};
  const rawClientes = isRecord(root.clientesDefault)
    ? root.clientesDefault
    : {};
  const rawPrecios = isRecord(root.preciosCalle) ? root.preciosCalle : {};
  const rawAlertas = isRecord(root.alertas) ? root.alertas : {};

  const tipoFacturacion = VALID_FACTURACION.has(
    rawClientes.tipoFacturacion as TipoFacturacion,
  )
    ? (rawClientes.tipoFacturacion as TipoFacturacion)
    : DEFAULT_APP_SETTINGS.clientesDefault.tipoFacturacion;

  const condicionVenta = VALID_CONDICION_VENTA.has(
    rawClientes.condicionVenta as CondicionVenta,
  )
    ? (rawClientes.condicionVenta as CondicionVenta)
    : DEFAULT_APP_SETTINGS.clientesDefault.condicionVenta;

  return {
    planta: {
      nombrePlanta: normalizeText(rawPlanta.nombrePlanta, 120),
      cuit: normalizeText(rawPlanta.cuit, 20),
      direccion: normalizeText(rawPlanta.direccion, 180),
      telefonoContacto: normalizeText(rawPlanta.telefonoContacto, 40),
      aliasTransferencia: normalizeText(rawPlanta.aliasTransferencia, 80),
      cbuTransferencia: normalizeText(rawPlanta.cbuTransferencia, 40),
      titularCuenta: normalizeText(rawPlanta.titularCuenta, 120),
    },
    clientesDefault: {
      tipoFacturacion,
      condicionVenta,
    },
    preciosCalle: {
      permitirCambioPrecioEnCalle:
        typeof rawPrecios.permitirCambioPrecioEnCalle === 'boolean'
          ? rawPrecios.permitirCambioPrecioEnCalle
          : DEFAULT_APP_SETTINGS.preciosCalle.permitirCambioPrecioEnCalle,
      porcentajeMaximoCambioPrecio: Math.round(
        normalizeNonNegativeNumber(
          rawPrecios.porcentajeMaximoCambioPrecio,
          DEFAULT_APP_SETTINGS.preciosCalle.porcentajeMaximoCambioPrecio,
          100,
        ),
      ),
      requerirRevisionAdminCambioPrecio:
        typeof rawPrecios.requerirRevisionAdminCambioPrecio === 'boolean'
          ? rawPrecios.requerirRevisionAdminCambioPrecio
          : DEFAULT_APP_SETTINGS.preciosCalle.requerirRevisionAdminCambioPrecio,
    },
    alertas: {
      umbralAlertaDeuda: normalizeNonNegativeNumber(
        rawAlertas.umbralAlertaDeuda,
        DEFAULT_APP_SETTINGS.alertas.umbralAlertaDeuda,
      ),
      umbralAlertaEnvases: Math.floor(
        normalizeNonNegativeNumber(
          rawAlertas.umbralAlertaEnvases,
          DEFAULT_APP_SETTINGS.alertas.umbralAlertaEnvases,
        ),
      ),
    },
  };
}
