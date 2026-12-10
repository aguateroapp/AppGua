import { Droplets } from 'lucide-react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { PwaStatusBanner } from '@/components/PwaStatusBanner';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { AdminLayout } from '@/pages/Admin';
import { LoginPage } from '@/pages/LoginPage';
import { RepartoLayout } from '@/pages/Reparto';
import { UnauthorizedPage } from '@/pages/UnauthorizedPage';
import { getHomeRouteForRole } from '@/types/auth';

function RootRedirect() {
  const { profile, role, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-slate-50">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-600 text-white shadow-sm">
          <Droplets className="h-6 w-6 animate-pulse" />
        </div>
        <p className="text-sm font-medium text-slate-600">Cargando AppGua...</p>
      </div>
    );
  }

  if (!profile) {
    return <Navigate to="/login" replace />;
  }

  if (!role) {
    return <Navigate to="/no-autorizado" replace />;
  }

  return <Navigate to={getHomeRouteForRole(role)} replace />;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<RootRedirect />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/no-autorizado" element={<UnauthorizedPage />} />

          <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
            <Route path="/admin/*" element={<AdminLayout />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['repartidor']} />}>
            <Route path="/reparto/*" element={<RepartoLayout />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <PwaStatusBanner />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
