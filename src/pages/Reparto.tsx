import { Droplets, LogOut } from 'lucide-react';
import { SyncStatusIndicator } from '../components/SyncStatusIndicator';
import { useAuth } from '../contexts/AuthContext';
import { useSyncStatus } from '../hooks/useSyncStatus';

/**
 * Layout principal de la vista del repartidor (`/reparto`), con sincronización
 * automática de la cola Outbox e indicador de estado en vivo.
 */
export function RepartoLayout() {
  const { profile, signOut } = useAuth();
  const sync = useSyncStatus({ enableAutoSync: true });

  /**
   * Advierte al chofer antes de cerrar sesión si todavía existen operaciones
   * offline pendientes en la cola local para evitar pérdida o bloqueo de envíos.
   */
  function handleSignOut(): void {
    if (sync.totalUnsynced > 0) {
      const confirmed = window.confirm(
        `Tenés ${sync.totalUnsynced} operación(es) pendiente(s) de sincronizar. ¿Querés salir igual?`,
      );
      if (!confirmed) {
        return;
      }
    }

    void signOut();
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-600 text-white">
              <Droplets className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight">AppGua</span>
                <span className="rounded-md bg-sky-50 px-2 py-0.5 text-xs font-semibold text-sky-700">
                  Chofer
                </span>
              </div>
              <p className="text-xs text-slate-500">{profile?.fullName}</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <SyncStatusIndicator sync={sync} />

            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              Salir
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 space-y-4 px-4 py-5">

      </main>
    </div>
  );
}
