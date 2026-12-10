import { RefreshCw, WifiOff, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';

export function PwaStatusBanner() {
  const isOnline = useOnlineStatus();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (isOnline && !needRefresh) {
    return null;
  }

  return (
    <div className="fixed inset-x-0 bottom-3 z-50 mx-auto flex max-w-md flex-col gap-2 px-3">
      {!isOnline && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-sm font-medium text-amber-950 shadow-md"
        >
          <WifiOff className="h-4 w-4 shrink-0 text-amber-700" />
          <span>Sin conexión. Operando con la caché local de la app.</span>
        </div>
      )}

      {needRefresh && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-900 px-3.5 py-2.5 text-sm text-white shadow-lg"
        >
          <div className="flex items-center gap-2">
            <RefreshCw className="h-4 w-4 shrink-0 text-sky-300" />
            <span>Hay una nueva versión disponible.</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void updateServiceWorker(true)}
              className="rounded-lg bg-sky-500 px-3 py-1 text-xs font-semibold text-white transition hover:bg-sky-400"
            >
              Actualizar
            </button>
            <button
              type="button"
              aria-label="Cerrar aviso de actualización"
              onClick={() => setNeedRefresh(false)}
              className="rounded-lg p-1 text-sky-200 transition hover:bg-sky-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
