import {
  db,
  getPendingOutboxEvents,
  markOutboxError,
  markOutboxRetry,
  markOutboxSynced,
  markOutboxSyncing,
  pruneSyncedOutbox,
  type OutboxRecord,
} from '@/db';
import { supabaseSyncTransport, type SyncTransport } from '@/services/syncTransport';

const META_ACTIVE_USER_ID = 'activeUserId';
const META_LAST_SUCCESSFUL_SYNC_AT = 'lastSuccessfulSyncAt';
const SYNC_LOCK_NAME = 'appgua_outbox_sync_lock';

const BASE_BACKOFF_MS = 5_000;
const MAX_BACKOFF_MS = 300_000;
const MAX_AUTOMATIC_RETRIES = 10;
const DEFAULT_PERIODIC_INTERVAL_MS = 60_000;

/**
 * Motivo por el cual un ciclo de sincronización se omitió o detuvo anticipadamente.
 */
export type SyncSkipReason =
  | 'offline'
  | 'unauthenticated'
  | 'user_mismatch'
  | 'already_running'
  | 'empty';

/**
 * Resumen cuantitativo de una ejecución del motor de sincronización.
 */
export interface SyncCycleResult {
  synced: number;
  retried: number;
  failed: number;
  skippedReason?: SyncSkipReason;
}

/**
 * Instantánea observable del estado en vivo del motor de sincronización.
 */
export interface SyncStateSnapshot {
  isSyncing: boolean;
  lastRunAt: string | null;
  lastSuccessfulSyncAt: string | null;
  lastError: string | null;
}

/**
 * Callback suscriptor a cambios de estado del motor de sincronización.
 */
export type SyncStateListener = (snapshot: SyncStateSnapshot) => void;

/**
 * Opciones para ejecutar un ciclo manual o automático de sincronización.
 */
export interface SyncOutboxOptions {
  forceRetryErrors?: boolean;
  expectedUserId?: string;
  transport?: SyncTransport;
}

/**
 * Opciones para inicializar los disparadores automáticos de sincronización.
 */
export interface AutoSyncOptions {
  expectedUserId?: string;
  periodicIntervalMs?: number;
  transport?: SyncTransport;
}

let activeSyncPromise: Promise<SyncCycleResult> | null = null;

let currentState: SyncStateSnapshot = {
  isSyncing: false,
  lastRunAt: null,
  lastSuccessfulSyncAt: null,
  lastError: null,
};

const listeners = new Set<SyncStateListener>();

/**
 * Indica si el navegador reporta conectividad de red disponible.
 */
function isBrowserOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

/**
 * Actualiza la instantánea inmutable de estado y notifica de forma segura
 * a todos los suscriptores registrados.
 */
function updateSyncState(partial: Partial<SyncStateSnapshot>): void {
  currentState = { ...currentState, ...partial };
  const snapshot = { ...currentState };

  for (const listener of listeners) {
    try {
      listener(snapshot);
    } catch {
      // Aíslar errores de UI suscriptora para no interrumpir el motor de sincronización.
    }
  }
}

/**
 * Devuelve una copia actual del estado del motor de sincronización.
 */
export function getSyncState(): SyncStateSnapshot {
  return { ...currentState };
}

/**
 * Registra un listener para recibir cambios de estado de sincronización y
 * devuelve la función de desuscripción correspondiente.
 */
export function subscribeSyncState(listener: SyncStateListener): () => void {
  listeners.add(listener);
  listener({ ...currentState });

  return () => {
    listeners.delete(listener);
  };
}

/**
 * Calcula el tiempo de espera exponencial con jitter (±20 %) usando entropía
 * criptográfica para evitar ráfagas simultáneas al reconectar dispositivos.
 */
function calculateBackoffDelayMs(retryCount: number): number {
  const exponent = Math.max(0, Math.min(retryCount, 10));
  const rawDelay = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * 2 ** exponent);

  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buffer = new Uint32Array(1);
    crypto.getRandomValues(buffer);
    const ratio = buffer[0] / 0xffffffff;
    const jitterFactor = 0.8 + ratio * 0.4;
    return Math.round(rawDelay * jitterFactor);
  }

  return rawDelay;
}

/**
 * Persiste en `syncMeta` el identificador del usuario dueño de los datos locales
 * actuales para evitar mezcla de operaciones entre distintos repartidores.
 */
export async function setActiveLocalUser(userId: string): Promise<void> {
  const normalized = userId.trim();
  if (!normalized) {
    throw new Error('El userId activo no puede estar vacío.');
  }

  await db.syncMeta.put({
    key: META_ACTIVE_USER_ID,
    value: normalized,
    updatedAt: new Date().toISOString(),
  });
}

/**
 * Verifica que el usuario autenticado coincida con el propietario registrado en
 * `syncMeta` antes de enviar eventos Outbox desde un dispositivo compartido.
 */
export async function verifyActiveUserOwnership(
  expectedUserId?: string,
): Promise<boolean> {
  if (!expectedUserId) {
    return true;
  }

  const stored = await db.syncMeta.get(META_ACTIVE_USER_ID);
  if (!stored || !stored.value) {
    return true;
  }

  return stored.value === expectedUserId;
}

/**
 * Recupera registros que quedaron atascados en estado `syncing` tras un cierre
 * inesperado de la PWA, devolviéndolos a `pending` para reprocesarlos en orden.
 */
async function recoverStaleSyncingRecords(): Promise<number> {
  return db.transaction('rw', db.outbox, async () => {
    const staleItems = await db.outbox.where('status').equals('syncing').toArray();
    if (staleItems.length === 0) {
      return 0;
    }

    const nowIso = new Date().toISOString();
    await Promise.all(
      staleItems
        .filter((item): item is OutboxRecord & { id: number } => typeof item.id === 'number')
        .map((item) =>
          db.outbox.update(item.id, {
            status: 'pending',
            updatedAt: nowIso,
          }),
        ),
    );

    return staleItems.length;
  });
}

/**
 * Habilita el reprocesamiento inmediato de eventos en estado `error` y limpia
 * esperas de backoff en eventos `pending` cuando el usuario pulsa Reintentar.
 */
async function resetEventsForManualRetry(): Promise<number> {
  return db.transaction('rw', db.outbox, async () => {
    const [erroredItems, pendingItems] = await Promise.all([
      db.outbox.where('status').equals('error').toArray(),
      db.outbox.where('status').equals('pending').toArray(),
    ]);

    const nowIso = new Date().toISOString();
    let updatedCount = 0;

    for (const item of erroredItems) {
      if (typeof item.id === 'number') {
        await db.outbox.update(item.id, {
          status: 'pending',
          nextRetryAt: null,
          updatedAt: nowIso,
        });
        updatedCount += 1;
      }
    }

    for (const item of pendingItems) {
      if (typeof item.id === 'number' && item.nextRetryAt !== null) {
        await db.outbox.update(item.id, {
          nextRetryAt: null,
          updatedAt: nowIso,
        });
        updatedCount += 1;
      }
    }

    return updatedCount;
  });
}

/**
 * Devuelve un ítem de `syncing` a `pending` sin incrementar su contador de
 * reintentos cuando el fallo se debe a sesión expirada o falta de autenticación.
 */
async function revertItemToPendingWithoutPenalty(id: number): Promise<void> {
  await db.outbox.update(id, {
    status: 'pending',
    updatedAt: new Date().toISOString(),
  });
}

/**
 * Registra en `syncMeta` la marca temporal de la última sincronización exitosa.
 */
async function recordLastSuccessfulSync(timestampIso: string): Promise<void> {
  await db.syncMeta.put({
    key: META_LAST_SUCCESSFUL_SYNC_AT,
    value: timestampIso,
    updatedAt: timestampIso,
  });
}

/**
 * Procesa secuencialmente un único registro de la cola Outbox contra el
 * transporte configurado y actualiza su estado persistido según el resultado.
 */
async function processSingleOutboxRecord(
  record: OutboxRecord,
  transport: SyncTransport,
): Promise<'synced' | 'retried' | 'failed' | 'auth_abort'> {
  if (typeof record.id !== 'number') {
    return 'failed';
  }

  await markOutboxSyncing(record.id);
  const result = await transport.send(record);

  if (result.ok) {
    await markOutboxSynced(record.id);
    return 'synced';
  }

  if (result.kind === 'auth') {
    await revertItemToPendingWithoutPenalty(record.id);
    updateSyncState({ lastError: result.message });
    return 'auth_abort';
  }

  if (result.kind === 'transient' && record.retryCount + 1 < MAX_AUTOMATIC_RETRIES) {
    const delayMs = calculateBackoffDelayMs(record.retryCount);
    const nextRetryAt = new Date(Date.now() + delayMs).toISOString();
    await markOutboxRetry(record.id, result.message, nextRetryAt);
    updateSyncState({ lastError: result.message });
    return 'retried';
  }

  await markOutboxError(record.id, result.message);
  updateSyncState({ lastError: result.message });
  return 'failed';
}

/**
 * Ejecuta internamente un ciclo completo FIFO de sincronización de `outbox`
 * respetando validaciones de conectividad, propiedad de usuario y sesión.
 */
async function executeSyncCycle(
  options: SyncOutboxOptions,
): Promise<SyncCycleResult> {
  const runAt = new Date().toISOString();
  updateSyncState({ isSyncing: true, lastRunAt: runAt });

  if (!isBrowserOnline()) {
    updateSyncState({ isSyncing: false });
    return { synced: 0, retried: 0, failed: 0, skippedReason: 'offline' };
  }

  const ownsLocalQueue = await verifyActiveUserOwnership(options.expectedUserId);
  if (!ownsLocalQueue) {
    const mismatchMsg =
      'La cola offline pertenece a otro usuario. Sincronización bloqueada por seguridad.';
    updateSyncState({ isSyncing: false, lastError: mismatchMsg });
    return { synced: 0, retried: 0, failed: 0, skippedReason: 'user_mismatch' };
  }

  await recoverStaleSyncingRecords();

  if (options.forceRetryErrors) {
    await resetEventsForManualRetry();
  }

  const queue = await getPendingOutboxEvents();
  if (queue.length === 0) {
    updateSyncState({ isSyncing: false });
    return { synced: 0, retried: 0, failed: 0, skippedReason: 'empty' };
  }

  const transport = options.transport ?? supabaseSyncTransport;
  let synced = 0;
  let retried = 0;
  let failed = 0;

  for (const record of queue) {
    if (!isBrowserOnline()) {
      updateSyncState({ isSyncing: false });
      return { synced, retried, failed, skippedReason: 'offline' };
    }

    const outcome = await processSingleOutboxRecord(record, transport);

    if (outcome === 'auth_abort') {
      updateSyncState({ isSyncing: false });
      return { synced, retried, failed, skippedReason: 'unauthenticated' };
    }

    if (outcome === 'synced') {
      synced += 1;
    } else if (outcome === 'retried') {
      retried += 1;
    } else {
      failed += 1;
    }
  }

  if (synced > 0) {
    await pruneSyncedOutbox();
    const successAt = new Date().toISOString();
    await recordLastSuccessfulSync(successAt);
    updateSyncState({
      isSyncing: false,
      lastSuccessfulSyncAt: successAt,
      lastError: retried === 0 && failed === 0 ? null : currentState.lastError,
    });
  } else {
    updateSyncState({ isSyncing: false });
  }

  return { synced, retried, failed };
}

/**
 * Coordina el ciclo de sincronización entre múltiples pestañas abiertas usando
 * Web Locks API (`ifAvailable: true`) para evitar envíos duplicados en paralelo.
 */
async function runWithCrossTabLock(
  task: () => Promise<SyncCycleResult>,
): Promise<SyncCycleResult> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.locks ||
    typeof navigator.locks.request !== 'function'
  ) {
    return task();
  }

  return navigator.locks.request(
    SYNC_LOCK_NAME,
    { ifAvailable: true },
    async (lock) => {
      if (!lock) {
        return {
          synced: 0,
          retried: 0,
          failed: 0,
          skippedReason: 'already_running',
        };
      }

      return task();
    },
  );
}

/**
 * Sincroniza la cola Outbox en orden FIFO usando un lock de concurrencia para
 * evitar envíos duplicados ante múltiples disparadores simultáneos.
 */
export async function syncOutbox(
  options: SyncOutboxOptions = {},
): Promise<SyncCycleResult> {
  if (activeSyncPromise) {
    return { synced: 0, retried: 0, failed: 0, skippedReason: 'already_running' };
  }

  const cyclePromise = runWithCrossTabLock(() =>
    executeSyncCycle(options),
  ).catch((err) => {
    const message =
      err instanceof Error
        ? 'Error inesperado durante el ciclo de sincronización.'
        : 'Fallo inesperado en la sincronización.';
    updateSyncState({ isSyncing: false, lastError: message });
    throw err;
  });

  activeSyncPromise = cyclePromise;

  try {
    return await cyclePromise;
  } finally {
    activeSyncPromise = null;
  }
}

/**
 * Dispara un reintento manual inmediato incluyendo eventos marcados con error
 * previo o en espera de backoff.
 */
export async function retrySyncNow(
  expectedUserId?: string,
): Promise<SyncCycleResult> {
  return syncOutbox({
    forceRetryErrors: true,
    expectedUserId,
  });
}

/**
 * Inicia los disparadores automáticos de sincronización al reconectar red,
 * volver la app a primer plano y en intervalos periódicos; devuelve cleanup.
 */
export function startAutoSync(options: AutoSyncOptions = {}): () => void {
  const intervalMs = options.periodicIntervalMs ?? DEFAULT_PERIODIC_INTERVAL_MS;

  const triggerIfEligible = () => {
    if (
      !isBrowserOnline() ||
      activeSyncPromise !== null ||
      (typeof document !== 'undefined' && document.visibilityState === 'hidden')
    ) {
      return;
    }

    void syncOutbox({
      expectedUserId: options.expectedUserId,
      transport: options.transport,
    }).catch(() => undefined);
  };

  const handleOnline = () => {
    triggerIfEligible();
  };

  const handleVisibilityChange = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      triggerIfEligible();
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('online', handleOnline);
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }

  const intervalId = setInterval(triggerIfEligible, intervalMs);

  // Disparo inicial si el dispositivo ya cuenta con conexión al montar.
  triggerIfEligible();

  return () => {
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', handleOnline);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    }
    clearInterval(intervalId);
  };
}
