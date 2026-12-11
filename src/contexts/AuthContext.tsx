import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { clearOperationalData, db, getOutboxSummary } from '@/db';
import {
  backendClient,
  isBackendConfigured,
  type BackendAuthUser,
} from '@/lib/backend';
import {
  isValidUserRole,
  type AuthProfile,
  type UserRole,
} from '@/types/auth';

const CACHED_PROFILE_KEY = 'appgua_cached_profile';

interface SignInResult {
  error: string | null;
}

interface ResolvedProfileResult {
  profile: AuthProfile | null;
  shouldCache: boolean;
}

interface AuthContextValue {
  isAuthenticated: boolean;
  profile: AuthProfile | null;
  role: UserRole | null;
  loading: boolean;
  isConfigured: boolean;
  signIn: (email: string, password: string) => Promise<SignInResult>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function isBrowserOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

function readCachedProfile(expectedUserId: string): AuthProfile | null {
  try {
    const raw = localStorage.getItem(CACHED_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthProfile>;
    if (
      typeof parsed.id === 'string' &&
      parsed.id === expectedUserId &&
      typeof parsed.email === 'string' &&
      typeof parsed.fullName === 'string' &&
      isValidUserRole(parsed.role)
    ) {
      return {
        id: parsed.id,
        email: parsed.email,
        fullName: parsed.fullName,
        role: parsed.role,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeCachedProfile(profile: AuthProfile | null): void {
  try {
    if (profile) {
      localStorage.setItem(CACHED_PROFILE_KEY, JSON.stringify(profile));
    } else {
      localStorage.removeItem(CACHED_PROFILE_KEY);
    }
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

async function resolveProfileForUser(
  user: BackendAuthUser,
  allowOfflineCache: boolean,
): Promise<ResolvedProfileResult> {
  const email = user.email ?? '';
  const metadataName =
    typeof user.user_metadata?.full_name === 'string' &&
    user.user_metadata.full_name.trim()
      ? user.user_metadata.full_name.trim()
      : typeof user.user_metadata?.name === 'string' &&
          user.user_metadata.name.trim()
        ? user.user_metadata.name.trim()
        : email.split('@')[0] || 'Usuario';

  // Only trust server-controlled app_metadata.role (never user_metadata.role)
  const appRole = user.app_metadata?.role;
  if (isValidUserRole(appRole)) {
    return {
      profile: {
        id: user.id,
        email,
        fullName: metadataName,
        role: appRole,
      },
      shouldCache: false,
    };
  }

  // Query server-side profiles table when online
  if (backendClient && isBrowserOnline()) {
    try {
      const { data, error } = await backendClient
        .from('profiles')
        .select('role, full_name')
        .eq('id', user.id)
        .maybeSingle();

      if (!error && data && isValidUserRole(data.role)) {
        return {
          profile: {
            id: user.id,
            email,
            fullName:
              typeof data.full_name === 'string' && data.full_name.trim()
                ? data.full_name.trim()
                : metadataName,
            role: data.role,
          },
          shouldCache: true,
        };
      }
    } catch {
      // Fall through: fail closed while online, or use offline cache only if offline
    }
  }

  if (allowOfflineCache && !isBrowserOnline()) {
    return {
      profile: readCachedProfile(user.id),
      shouldCache: false,
    };
  }

  return { profile: null, shouldCache: false };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<BackendAuthUser | null>(null);
  const [profile, setProfile] = useState<AuthProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const requestIdRef = useRef(0);

  const applyResolvedUser = useCallback(
    async (nextUser: BackendAuthUser | null, allowOfflineCache: boolean) => {
      const currentRequestId = ++requestIdRef.current;

      if (!nextUser) {
        setUser(null);
        setProfile(null);
        writeCachedProfile(null);
        setLoading(false);
        return;
      }

      const { profile: resolved, shouldCache } = await resolveProfileForUser(
        nextUser,
        allowOfflineCache,
      );

      if (requestIdRef.current !== currentRequestId) {
        return;
      }

      setUser(nextUser);
      setProfile(resolved);
      writeCachedProfile(shouldCache ? resolved : null);
      setLoading(false);
    },
    [],
  );

  useEffect(() => {
    let active = true;

    async function bootstrapSession() {
      if (!backendClient) {
        writeCachedProfile(null);
        if (active) {
          setUser(null);
          setProfile(null);
          setLoading(false);
        }
        return;
      }

      try {
        const {
          data: { session },
        } = await backendClient.auth.getSession();

        if (!active) return;

        if (!session?.user) {
          await applyResolvedUser(null, false);
          return;
        }

        if (isBrowserOnline()) {
          const { data: userData, error: userError } =
            await backendClient.auth.getUser();

          if (!active) return;

          if (userError) {
            const status = userError.status;
            const isAuthRejection =
              status === 400 || status === 401 || status === 403;

            if (isAuthRejection) {
              await backendClient.auth
                .signOut({ scope: 'local' })
                .catch(() => undefined);
              if (!active) return;
              await applyResolvedUser(null, false);
              return;
            }

            // Transient network failure despite navigator.onLine
            await applyResolvedUser(session.user, false);
            return;
          }

          await applyResolvedUser(userData.user ?? null, false);
          return;
        }

        // Inicio offline con sesión persistida
        await applyResolvedUser(session.user, true);
      } catch {
        if (active) {
          await applyResolvedUser(null, false);
        }
      }
    }

    void bootstrapSession();

    if (!backendClient) {
      return () => {
        active = false;
      };
    }

    const {
      data: { subscription },
    } = backendClient.auth.onAuthStateChange((event, session) => {
      if (!active || event === 'INITIAL_SESSION') return;

      if (!session?.user) {
        void applyResolvedUser(null, false);
        return;
      }

      void applyResolvedUser(session.user, !isBrowserOnline());
    });

    return () => {
      active = false;
      requestIdRef.current += 1;
      subscription.unsubscribe();
    };
  }, [applyResolvedUser]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<SignInResult> => {
      if (!backendClient) {
        return {
          error:
            'El servidor de base de datos no está configurado. Definí VITE_BACKEND_URL y VITE_BACKEND_ANON_KEY en .env.local.',
        };
      }

      const { data, error } = await backendClient.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        return {
          error:
            error.message === 'Invalid login credentials'
              ? 'Email o contraseña incorrectos.'
              : 'No se pudo iniciar sesión. Verificá tu conexión e intentá nuevamente.',
        };
      }

      await applyResolvedUser(data.user ?? null, false);
      return { error: null };
    },
    [applyResolvedUser],
  );

  const signOut = useCallback(async (): Promise<void> => {
    requestIdRef.current += 1;
    try {
      if (backendClient) {
        const { error } = await backendClient.auth.signOut();
        if (error) {
          await backendClient.auth.signOut({ scope: 'local' }).catch(() => undefined);
        }
      }
    } catch {
      if (backendClient) {
        await backendClient.auth.signOut({ scope: 'local' }).catch(() => undefined);
      }
    } finally {
      try {
        const summary = await getOutboxSummary();
        if (summary.totalUnsynced === 0) {
          await clearOperationalData();
          await db.syncMeta.delete('activeUserId');
        }
      } catch {
        // Ignore IndexedDB cleanup errors so sign-out never blocks
      }
      setUser(null);
      setProfile(null);
      writeCachedProfile(null);
      setLoading(false);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      isAuthenticated: user !== null,
      profile,
      role: profile?.role ?? null,
      loading,
      isConfigured: isBackendConfigured,
      signIn,
      signOut,
    }),
    [user, profile, loading, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe usarse dentro de un AuthProvider.');
  }
  return ctx;
}
