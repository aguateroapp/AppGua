import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';

/**
 * Cliente remoto de base de datos y autenticación.
 * Es el único punto de acoplamiento con el proveedor externo (`@supabase/supabase-js`),
 * por lo que migrar a otro backend solo requiere reemplazar este adaptador.
 */
export type BackendClient = SupabaseClient;

/**
 * Usuario autenticado provisto por el adaptador de backend.
 */
export type BackendAuthUser = User;

const envRecord = import.meta.env as Record<string, string | undefined>;
const backendUrl = (envRecord.VITE_BACKEND_URL ?? envRecord.VITE_SUPABASE_URL ?? '').trim();
const backendAnonKey = (
  envRecord.VITE_BACKEND_ANON_KEY ??
  envRecord.VITE_SUPABASE_ANON_KEY ??
  ''
).trim();

export const isBackendConfigured = Boolean(backendUrl && backendAnonKey);

export const backendClient: BackendClient | null = isBackendConfigured
  ? createClient(backendUrl, backendAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
