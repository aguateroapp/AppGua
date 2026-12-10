import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  isValidUserRole,
  type AuthProfile,
  type UserRole,
} from '@/types/auth';

const CACHED_PROFILE_KEY = 'appgua_cached_profile';

interface SignInResult {
  error: string | null;
}

interface AuthContextValue {
  profile: AuthProfile | null;
  role: UserRole | null;
  loading: boolean;
  isConfigured: boolean;
  signIn: (email: string, password: string) => Promise<SignInResult>;
  signOut: () => Promise<void>;
  signInDemo?: (role: UserRole) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function readCachedProfile(expectedUserId?: string): AuthProfile | null {
  try {
    const raw = localStorage.getItem(CACHED_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthProfile>;
    if (
      typeof parsed.id === 'string' &&
      typeof parsed.email === 'string' &&
      typeof parsed.fullName === 'string' &&
      isValidUserRole(parsed.role) &&
      (!expectedUserId || parsed.id === expectedUserId)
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

async function resolveProfileForUser(user: User): Promise<AuthProfile | null> {
  const email = user.email ?? '';
  const metadataName =
    typeof user.user_metadata?.full_name === 'string'
      ? user.user_metadata.full_name
      : typeof user.user_metadata?.name === 'string'
        ? user.user_metadata.name
        : email.split('@')[0] || 'Usuario';

  const appRole = user.app_metadata?.role;
  if (isValidUserRole(appRole)) {
    return {
      id: user.id,
      email,
      fullName: metadataName,
      role: appRole,
    };
  }

  const userMetaRole = user.user_metadata?.role;
  if (isValidUserRole(userMetaRole)) {
    return {
      id: user.id,
      email,
      fullName: metadataName,
      role: userMetaRole,
    };
  }

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('role, full_name')
        .eq('id', user.id)
        .maybeSingle();

      if (!error && data && isValidUserRole(data.role)) {
        return {
          id: user.id,
          email,
          fullName:
            typeof data.full_name === 'string' && data.full_name.trim()
              ? data.full_name
              : metadataName,
          role: data.role,
        };
      }
    } catch {
      // Offline or profiles table not provisioned yet: fall back to cache
    }
  }

  return readCachedProfile(user.id);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<AuthProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;

    async function bootstrapSession() {
      if (!supabase) {
        if (import.meta.env.DEV) {
          const cached = readCachedProfile();
          if (active && cached) {
            setProfile(cached);
          }
        }
        if (active) setLoading(false);
        return;
      }

      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!active) return;

        if (session?.user) {
          const resolved = await resolveProfileForUser(session.user);
          if (!active) return;
          setProfile(resolved);
          writeCachedProfile(resolved);
        } else {
          setProfile(null);
          writeCachedProfile(null);
        }
      } catch {
        if (active) {
          const cached = readCachedProfile();
          setProfile(cached);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void bootstrapSession();

    if (!supabase) {
      return () => {
        active = false;
      };
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      if (!session?.user) {
        setProfile(null);
        writeCachedProfile(null);
        setLoading(false);
        return;
      }

      void resolveProfileForUser(session.user).then((resolved) => {
        if (!active) return;
        setProfile(resolved);
        writeCachedProfile(resolved);
        setLoading(false);
      });
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(
    async (email: string, password: string): Promise<SignInResult> => {
      if (!supabase) {
        return {
          error:
            'Supabase no está configurado. Definí VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en .env.local.',
        };
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        return {
          error:
            error.message === 'Invalid login credentials'
              ? 'Email o contraseña incorrectos.'
              : error.message,
        };
      }

      if (data.user) {
        const resolved = await resolveProfileForUser(data.user);
        setProfile(resolved);
        writeCachedProfile(resolved);
      }

      return { error: null };
    },
    [],
  );

  const signOut = useCallback(async (): Promise<void> => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setProfile(null);
    writeCachedProfile(null);
  }, []);

  const signInDemo = useMemo(() => {
    if (!(import.meta.env.DEV && !isSupabaseConfigured)) {
      return undefined;
    }

    return (demoRole: UserRole) => {
      const demoProfile: AuthProfile =
        demoRole === 'admin'
          ? {
              id: 'demo-admin',
              email: 'encargado@appgua.local',
              fullName: 'Encargado (Demo)',
              role: 'admin',
            }
          : {
              id: 'demo-repartidor',
              email: 'chofer@appgua.local',
              fullName: 'Chofer Reparto (Demo)',
              role: 'repartidor',
            };
      setProfile(demoProfile);
      writeCachedProfile(demoProfile);
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      profile,
      role: profile?.role ?? null,
      loading,
      isConfigured: isSupabaseConfigured,
      signIn,
      signOut,
      ...(signInDemo ? { signInDemo } : {}),
    }),
    [profile, loading, signIn, signOut, signInDemo],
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
