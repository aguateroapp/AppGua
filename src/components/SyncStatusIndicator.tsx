import {
  AlertCircle,
  CloudUpload,
  RefreshCw,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {
  SyncVisualStatus,
  UseSyncStatusResult,
} from '../hooks/useSyncStatus';

export interface SyncStatusIndicatorProps {
  sync: UseSyncStatusResult;
}

interface StatusPresentation {
  label: string;
  badgeClassName: string;
}

/**
 * Resuelve la etiqueta y clases visuales del indicador según el estado actual
 * de red y cola Outbox.
 */
function getStatusPresentation(
  status: SyncVisualStatus,
  sync: UseSyncStatusResult,
): StatusPresentation {
  switch (status) {
    case 'syncing':
      return {
        label: 'Sincronizando...',
        badgeClassName: 'bg-sky-50 text-sky-700',
      };
    case 'offline':
      return {
        label:
          sync.totalUnsynced > 0
            ? `Offline · ${sync.totalUnsynced} pend.`
            : 'Offline',
        badgeClassName: 'bg-amber-50 text-amber-800',
      };
    case 'error':
      return {
        label: `${sync.errorCount} con error`,
        badgeClassName: 'bg-rose-50 text-rose-700',
      };
    case 'pending':
      return {
        label:
          sync.pendingCount === 1
            ? '1 pendiente'
            : `${sync.pendingCount} pendientes`,
        badgeClassName: 'bg-amber-50 text-amber-800',
      };
    case 'online':
      return {
        label: 'Online',
        badgeClassName: 'bg-emerald-50 text-emerald-700',
      };
  }
}

/**
 * Renderiza el ícono correspondiente al estado visual de sincronización.
 */
function renderStatusIcon(status: SyncVisualStatus) {
  switch (status) {
    case 'syncing':
      return <RefreshCw className="h-3.5 w-3.5 animate-spin" />;
    case 'offline':
      return <WifiOff className="h-3.5 w-3.5" />;
    case 'error':
      return <AlertCircle className="h-3.5 w-3.5" />;
    case 'pending':
      return <CloudUpload className="h-3.5 w-3.5" />;
    case 'online':
      return <Wifi className="h-3.5 w-3.5" />;
  }
}

/**
 * Indicador visual mínimo de estado de sincronización (Online / Offline /
 * Pendientes / Error) con botón manual de reintento.
 */
export function SyncStatusIndicator({ sync }: SyncStatusIndicatorProps) {
  const { label, badgeClassName } = getStatusPresentation(sync.status, sync);
  const canManualRetry =
    sync.isOnline &&
    !sync.isSyncing &&
    (sync.pendingCount > 0 || sync.errorCount > 0);

  return (
    <div className="flex items-center gap-1.5">
      <span
        role="status"
        aria-live="polite"
        title={sync.lastError ?? undefined}
        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${badgeClassName}`}
      >
        {renderStatusIcon(sync.status)}
        <span>{label}</span>
      </span>

      {canManualRetry && (
        <button
          type="button"
          onClick={() => void sync.retrySync()}
          className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
        >
          <RefreshCw className="h-3 w-3" />
          Reintentar
        </button>
      )}
    </div>
  );
}
