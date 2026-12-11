import type {
  ActualizarObservacionPayload,
  ActualizarPrecioPayload,
  EntregaParadaPayload,
  OutboxEventType,
  OutboxRecord,
} from '@/db';
import { backendClient } from '@/lib/backend';

const SYNC_RPC_NAME = 'sincronizar_evento_reparto';
const SYNC_REQUEST_TIMEOUT_MS = 15_000;

const ALLOWED_EVENT_TYPES: ReadonlySet<OutboxEventType> = new Set<OutboxEventType>([
  'entrega_parada',
  'actualizar_observacion',
  'actualizar_precio',
]);

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const FORBIDDEN_OBJECT_KEYS: ReadonlySet<string> = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);

/**
 * Clasificación del fallo de transporte para decidir reintento o detención.
 */
export type SyncTransportFailureKind = 'auth' | 'transient' | 'permanent';

/**
 * Resultado normalizado de un intento de envío hacia el servidor remoto.
 */
export type SyncTransportResult =
  | { ok: true; alreadyProcessed?: boolean }
  | { ok: false; kind: SyncTransportFailureKind; message: string };

/**
 * Contrato de transporte desacoplado para enviar eventos Outbox al backend.
 */
export interface SyncTransport {
  send(record: OutboxRecord): Promise<SyncTransportResult>;
}

interface BackendRpcErrorLike {
  code?: string;
  message?: string;
  status?: number;
}

/**
 * Valida que una cadena cumpla con el formato estándar UUID (v1-v5)
 * para garantizar claves de idempotencia íntegras antes de llamar al RPC.
 */
function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

/**
 * Verifica recursivamente que un objeto o arreglo no contenga claves peligrosas
 * (`__proto__`, `constructor`, `prototype`) ante posible manipulación de IndexedDB.
 */
function hasForbiddenObjectKeys(value: unknown): boolean {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  if (Array.isArray(value)) {
    return value.some((item) => hasForbiddenObjectKeys(item));
  }

  for (const key of Object.keys(value)) {
    if (FORBIDDEN_OBJECT_KEYS.has(key)) {
      return true;
    }
    const nested = (value as Record<string, unknown>)[key];
    if (hasForbiddenObjectKeys(nested)) {
      return true;
    }
  }

  return false;
}

/**
 * Valida que un valor numérico sea finito y opcionalmente mayor o igual a cero.
 */
function isValidFiniteNumber(value: unknown, nonNegative: boolean): value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return false;
  }
  return nonNegative ? value >= 0 : true;
}

/**
 * Valida los campos obligatorios e invariantes numéricas de un evento `entrega_parada`.
 */
function validateEntregaPayload(payload: EntregaParadaPayload): string | null {
  if (!payload.paradaId?.trim() || !payload.clienteId?.trim()) {
    return 'Payload de entrega incompleto (paradaId o clienteId vacío).';
  }

  if (!Array.isArray(payload.items) || !Array.isArray(payload.cobros)) {
    return 'Payload de entrega inválido (items o cobros no son listas).';
  }

  if (
    !isValidFiniteNumber(payload.envasesVaciosRecuperados, true) ||
    !isValidFiniteNumber(payload.envasesAdeudadosDelta, false)
  ) {
    return 'Cantidades de envases inválidas en el payload de entrega.';
  }

  for (const item of payload.items) {
    if (
      !item.productoId?.trim() ||
      !isValidFiniteNumber(item.cantidad, true) ||
      !isValidFiniteNumber(item.precioUnitario, true)
    ) {
      return 'Ítem de entrega con producto o importes inválidos.';
    }
  }

  for (const cobro of payload.cobros) {
    if (!cobro.metodo || !isValidFiniteNumber(cobro.monto, true)) {
      return 'Registro de cobro con método o monto inválido.';
    }
  }

  return null;
}

/**
 * Valida los campos mínimos de un evento `actualizar_observacion`.
 */
function validateObservacionPayload(payload: ActualizarObservacionPayload): string | null {
  if (!payload.clienteId?.trim() || typeof payload.observaciones !== 'string') {
    return 'Payload de actualización de observación inválido.';
  }
  return null;
}

/**
 * Valida que la actualización de precio personalizado contenga cliente, producto
 * y montos finitos no negativos.
 */
function validatePrecioPayload(payload: ActualizarPrecioPayload): string | null {
  if (
    !payload.clienteId?.trim() ||
    !payload.productoId?.trim() ||
    !isValidFiniteNumber(payload.precioAnterior, true) ||
    !isValidFiniteNumber(payload.precioNuevo, true)
  ) {
    return 'Payload de actualización de precio inválido.';
  }
  return null;
}

/**
 * Valida en profundidad un registro `OutboxRecord` leído desde IndexedDB antes
 * de enviarlo al servidor, protegiendo contra corrupción o manipulación local.
 */
function validateOutboxRecordForTransport(record: OutboxRecord): string | null {
  if (!isValidUuid(record.idempotencyKey)) {
    return 'Clave de idempotencia inválida.';
  }

  if (typeof record.repartoId !== 'string' || !record.repartoId.trim()) {
    return 'Identificador de reparto inválido.';
  }

  if (!ALLOWED_EVENT_TYPES.has(record.type)) {
    return 'Tipo de evento Outbox no permitido.';
  }

  if (!record.payload || typeof record.payload !== 'object') {
    return 'Payload de evento faltante.';
  }

  if (hasForbiddenObjectKeys(record.payload)) {
    return 'El payload contiene claves de objeto prohibidas.';
  }

  switch (record.type) {
    case 'entrega_parada':
      return validateEntregaPayload(record.payload as EntregaParadaPayload);
    case 'actualizar_observacion':
      return validateObservacionPayload(record.payload as ActualizarObservacionPayload);
    case 'actualizar_precio':
      return validatePrecioPayload(record.payload as ActualizarPrecioPayload);
  }
}

/**
 * Traduce códigos PostgREST/HTTP a mensajes seguros en español sin exponer
 * detalles internos de SQL, nombres de tablas, esquemas ni trazas del servidor.
 */
function sanitizeErrorMessage(
  code: string | undefined,
  status: number | undefined,
  fallback: string,
): string {
  if (status === 401 || code === 'PGRST301' || code === 'PGRST302') {
    return 'Sesión vencida o no autorizada. Volvé a iniciar sesión para sincronizar.';
  }

  if (status === 403 || code === '42501') {
    return 'No tenés permisos para sincronizar esta operación.';
  }

  if (status === 404 || code === 'PGRST202') {
    return 'El servicio de sincronización aún no está disponible en el servidor.';
  }

  if (status === 409 || status === 422 || status === 400 || code === '22P02' || code === '23503') {
    return 'El servidor rechazó la operación por validación de negocio.';
  }

  if (status === 408 || status === 429 || (status !== undefined && status >= 500)) {
    return 'El servidor no respondió temporalmente. Se reintentará automáticamente.';
  }

  return fallback;
}

/**
 * Clasifica un error devuelto por el RPC remoto en resultado idempotente exitoso,
 * error de autenticación, fallo transitorio reintentable o error permanente.
 */
function classifyBackendError(error: BackendRpcErrorLike): SyncTransportResult {
  const code = typeof error.code === 'string' ? error.code : undefined;
  const status = typeof error.status === 'number' ? error.status : undefined;
  const rawMessage = typeof error.message === 'string' ? error.message.toLowerCase() : '';

  // Violación de unicidad en idempotency_key: el evento ya había sido aplicado en servidor.
  if (code === '23505') {
    return { ok: true, alreadyProcessed: true };
  }

  if (
    status === 401 ||
    code === 'PGRST301' ||
    code === 'PGRST302' ||
    rawMessage.includes('jwt')
  ) {
    return {
      ok: false,
      kind: 'auth',
      message: sanitizeErrorMessage(code, status, 'Sesión inválida para sincronizar.'),
    };
  }

  if (
    status === 408 ||
    status === 429 ||
    (status !== undefined && status >= 500) ||
    rawMessage.includes('network') ||
    rawMessage.includes('fetch') ||
    rawMessage.includes('timeout')
  ) {
    return {
      ok: false,
      kind: 'transient',
      message: sanitizeErrorMessage(
        code,
        status,
        'Error temporal de conexión con el servidor.',
      ),
    };
  }

  if (
    status === 400 ||
    status === 403 ||
    status === 404 ||
    status === 409 ||
    status === 422 ||
    code === '42501' ||
    code === '22P02' ||
    code === '23503' ||
    code === 'PGRST202'
  ) {
    return {
      ok: false,
      kind: 'permanent',
      message: sanitizeErrorMessage(
        code,
        status,
        'La operación fue rechazada por el servidor.',
      ),
    };
  }

  return {
    ok: false,
    kind: 'transient',
    message: sanitizeErrorMessage(
      code,
      status,
      'No se pudo completar la sincronización. Se reintentará luego.',
    ),
  };
}

/**
 * Envuelve una promesa con un tiempo límite estricto liberando el timer al
 * resolverse para evitar que conexiones colgadas bloqueen la cola Outbox.
 */
async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  try {
    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      timeoutId = setTimeout(() => {
        reject(new Error('timeout'));
      }, timeoutMs);
    });

    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
}

/**
 * Envía un registro Outbox hacia el servidor mediante el RPC transaccional
 * `sincronizar_evento_reparto`, aplicando fail-closed si no hay sesión activa
 * o si el registro falla la validación local.
 */
export async function sendOutboxEventToBackend(
  record: OutboxRecord,
): Promise<SyncTransportResult> {
  if (!backendClient) {
    return {
      ok: false,
      kind: 'permanent',
      message: 'El servidor de base de datos no está configurado en este entorno.',
    };
  }

  const validationError = validateOutboxRecordForTransport(record);
  if (validationError) {
    return {
      ok: false,
      kind: 'permanent',
      message: validationError,
    };
  }

  try {
    const {
      data: { session },
      error: sessionError,
    } = await backendClient.auth.getSession();

    if (sessionError || !session?.access_token) {
      return {
        ok: false,
        kind: 'auth',
        message: 'No hay una sesión autenticada activa para sincronizar.',
      };
    }

    const rpcPromise = Promise.resolve(
      backendClient.rpc(SYNC_RPC_NAME, {
        p_idempotency_key: record.idempotencyKey,
        p_reparto_id: record.repartoId,
        p_type: record.type,
        p_payload: record.payload,
      }),
    );

    const { data, error } = await withTimeout(rpcPromise, SYNC_REQUEST_TIMEOUT_MS);

    if (error) {
      return classifyBackendError(error as BackendRpcErrorLike);
    }

    if (
      data &&
      typeof data === 'object' &&
      'already_processed' in data &&
      (data as { already_processed?: unknown }).already_processed === true
    ) {
      return { ok: true, alreadyProcessed: true };
    }

    return { ok: true };
  } catch (err) {
    const isTimeout = err instanceof Error && err.message === 'timeout';
    return {
      ok: false,
      kind: 'transient',
      message: isTimeout
        ? 'Tiempo de espera agotado al sincronizar con el servidor.'
        : 'Error de red inesperado al intentar sincronizar.',
    };
  }
}

/**
 * Implementación productiva del transporte Outbox contra el backend remoto.
 */
export const defaultSyncTransport: SyncTransport = {
  send: sendOutboxEventToBackend,
};
