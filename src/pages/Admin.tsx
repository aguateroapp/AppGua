import { Droplets, LogOut, Settings, Users, Wifi, WifiOff } from 'lucide-react';
import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { ClienteDetalleView } from '@/components/admin/clientes/ClienteDetalleView';
import { ClientesListView } from '@/components/admin/clientes/ClientesListView';
import { ConfiguracionView } from '@/components/admin/configuracion/ConfiguracionView';
import { useAuth } from '@/contexts/AuthContext';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';

/**
 * Layout principal del panel de administración (`/admin/*`) con navegación
 * modular y subrutas para la cartera de clientes.
 */
export function AdminLayout() {
  const { profile, signOut } = useAuth();
  const isOnline = useOnlineStatus();

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900">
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
                  Encargado
                </span>
              </div>
              <p className="text-xs text-slate-500">{profile?.fullName}</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
                isOnline
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-800'
              }`}
            >
              {isOnline ? (
                <>
                  <Wifi className="h-3.5 w-3.5" />
                  Online
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5" />
                  Offline
                </>
              )}
            </span>

            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              Salir
            </button>
          </div>
        </div>

        <nav
          aria-label="Secciones de administración"
          className="mx-auto flex max-w-6xl gap-2 border-t border-slate-100 px-4 py-2 sm:px-6"
        >
          <NavLink
            to="/admin/clientes"
            className={({ isActive }) =>
              `inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                isActive
                  ? 'bg-sky-50 text-sky-700'
                  : 'text-slate-600 hover:bg-slate-100'
              }`
            }
          >
            <Users className="h-3.5 w-3.5" />
            Clientes
          </NavLink>

          <NavLink
            to="/admin/configuracion"
            className={({ isActive }) =>
              `inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                isActive
                  ? 'bg-sky-50 text-sky-700'
                  : 'text-slate-600 hover:bg-slate-100'
              }`
            }
          >
            <Settings className="h-3.5 w-3.5" />
            Configuración
          </NavLink>
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <Routes>
          <Route index element={<Navigate to="clientes" replace />} />
          <Route path="clientes" element={<ClientesListView />} />
          <Route path="clientes/:clienteId" element={<ClienteDetalleView />} />
          <Route path="configuracion" element={<ConfiguracionView />} />
          <Route path="*" element={<Navigate to="clientes" replace />} />
        </Routes>
      </main>
    </div>
  );
}
