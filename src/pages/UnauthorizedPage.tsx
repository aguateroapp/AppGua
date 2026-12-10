import { LogIn, LogOut, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { getHomeRouteForRole } from '@/types/auth';

export function UnauthorizedPage() {
  const { isAuthenticated, role, signOut } = useAuth();

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">Acceso no autorizado</h1>
        <p className="mt-2 text-sm text-slate-600">
          {isAuthenticated
            ? 'Tu usuario no tiene un rol operativo válido asignado.'
            : 'No tenés permisos para acceder a esta sección.'}
        </p>

        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          {role && (
            <Link
              to={getHomeRouteForRole(role)}
              className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-700"
            >
              Ir a mi panel
            </Link>
          )}
          {isAuthenticated ? (
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              <LogOut className="h-4 w-4" />
              Cerrar sesión
            </button>
          ) : (
            <Link
              to="/login"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-700"
            >
              <LogIn className="h-4 w-4" />
              Ir a iniciar sesión
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
