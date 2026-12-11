import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useAuth } from '@/contexts/AuthContext';
import {
  clearOperationalData,
  db,
  getOutboxSummary,
  type OutboxSummary,
} from '@/db';
import {
  getSyncState,
  retrySyncNow,
  setActiveLocalUser,
  startAutoSync,
  subscribeSyncState,
  type SyncCycleResult,
  type SyncStateSnapshot,
} from '@/services';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';

const META_ACTIVE_USER_ID = 'activeUserId';

const DEFAULT_OUTBOX_SUMMARY: OutboxSummary = {
  pending: 0,
  syncing: 0,
  error: 0,
  totalUnsynced: 0,
};

/**
 * Estado visual unificado de conectividad y cola de sincronización.
 */
export type SyncVisualStatus =
  | 'online'
  | 'offline'
  | 'syncing'
  | 'pending'
  | 'error';

/**
 * Opciones de configuración para el hook `useSyncStatus`.
 */
export interface UseSyncStatusOptions {
  enableAutoSync?: boolean;
}

/**
 * Estado reactivo y acciones de sincronización expuestos a la UI.
 */
export interface UseSyncStatusResult {
  status: SyncVisualStatus;
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  syncingCount: number;
  errorCount: number;
  totalUnsynced: number;
  lastRunAt: string | null;
  lastSuccessfulSyncAt: string | null;
  lastError: string | null;
  retrySync: () => Promise<SyncCycleResult>;
}

/**
 * Deriva el estado visual prioritario combinando conectividad, estado del motor
 * de sincronización y conteos de la cola Outbox local.
 */
function deriveSyncVisualStatus(
  isOnline: boolean,
  isSyncing: boolean,
  summary: OutboxSummary,
): SyncVisualStatus {
  if (isSyncing || summary.syncing > 0) {
    return 'syncing';
  }
  if (!isOnline) {
    return 'offline';
  }
  if (summary.error > 0) {
    return 'error';
  }
  if (summary.pending > 0) {
    return 'pending';
  }
  return 'online';
}

/**
 * Solicita almacenamiento persistente al navegador (best-effort) para reducir
 * el riesgo de que el sistema operativo purgue IndexedDB bajo presión de disco.
 */
async function requestPersistentStorage(): Promise<void> {
  try {
    if (
      typeof navigator === 'undefined' ||
      !navigator.storage ||
      typeof navigator.storage.persist !== 'function'
    ) {
      return;
    }

    if (typeof navigator.storage.persisted === 'function') {
      const alreadyPersisted = await navigator.storage.persisted();
      if (alreadyPersisted) {
        return;
      }
    }

    await navigator.storage.persist();
  } catch {
    // Ignorar fallos si el navegador o entorno restringe la API de persistencia.
  }
}

/**
 * Vincula el usuario autenticado a los datos locales si es seguro hacerlo:
 * limpia tablas operativas si cambia de chofer y no quedan pendientes en `outbox`;
 * si hay pendientes de otro usuario, preserva `activeUserId` para bloquear mezclas.
 */
async function bindLocalUserIfSafe(userId: string): Promise<void> {
  const stored = await db.syncMeta.get(META_ACTIVE_USER_ID);
  if (!stored || !stored.value) {
    await setActiveLocalUser(userId);
    return;
  }

  if (stored.value === userId) {
    return;
  }

  const summary = await getOutboxSummary();
  if (summary.totalUnsynced === 0) {
    await clearOperationalData();
    await setActiveLocalUser(userId);
  }
}

/**
 * Hook reactivo que observa la cola Outbox en IndexedDB, el estado de red y
 * el ciclo de sincronización, opcionalmente activando el auto-sync en segundo plano.
 */
export function useSyncStatus(
  options: UseSyncStatusOptions = {},
): UseSyncStatusResult {
  const { enableAutoSync = false } = options;
  const isOnline = useOnlineStatus();
  const { profile } = useAuth();
  const userId = profile?.id;

  const summary =
    useLiveQuery(() => getOutboxSummary(), [], DEFAULT_OUTBOX_SUMMARY) ??
    DEFAULT_OUTBOX_SUMMARY;

  const [syncState, setSyncState] = useState<SyncStateSnapshot>(() =>
    getSyncState(),
  );

  useEffect(() => {
    return subscribeSyncState(setSyncState);
  }, []);

  useEffect(() => {
    if (!enableAutoSync || !userId) {
      return;
    }

    let cancelled = false;
    let stopAutoSync: (() => void) | undefined;

    void requestPersistentStorage();

    void bindLocalUserIfSafe(userId)
      .then(() => {
        if (!cancelled) {
          stopAutoSync = startAutoSync({ expectedUserId: userId });
        }
      })
      .catch(() => {
        if (!cancelled) {
          stopAutoSync = startAutoSync({ expectedUserId: userId });
        }
      });

    return () => {
      cancelled = true;
      stopAutoSync?.();
    };
  }, [enableAutoSync, userId]);

  const retrySync = useCallback((): Promise<SyncCycleResult> => {
    return retrySyncNow(userId);
  }, [userId]);

  const status = useMemo(
    () => deriveSyncVisualStatus(isOnline, syncState.isSyncing, summary),
    [isOnline, syncState.isSyncing, summary],
  );

  return {
    status,
    isOnline,
    isSyncing: syncState.isSyncing || summary.syncing > 0,
    pendingCount: summary.pending,
    syncingCount: summary.syncing,
    errorCount: summary.error,
    totalUnsynced: summary.totalUnsynced,
    lastRunAt: syncState.lastRunAt,
    lastSuccessfulSyncAt: syncState.lastSuccessfulSyncAt,
    lastError: syncState.lastError,
    retrySync,
  };
}
