import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_APP_SETTINGS,
  sanitizeAppSettings,
  type AppSettings,
} from '@/config/appSettings';
import {
  loadAppSettings,
  resetAppSettings,
  saveAppSettings,
  subscribeAppSettings,
} from '@/services';

export interface UseAppSettingsResult {
  settings: AppSettings;
  loading: boolean;
  saving: boolean;
  error: string | null;
  saveSettings: (next: AppSettings) => Promise<AppSettings>;
  resetSettings: () => Promise<AppSettings>;
}

/**
 * Hook reactivo para leer, guardar y restablecer las configuraciones
 * almacenadas localmente en IndexedDB.
 */
export function useAppSettings(): UseAppSettingsResult {
  const [settings, setSettings] = useState<AppSettings>(() =>
    sanitizeAppSettings(DEFAULT_APP_SETTINGS),
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    void loadAppSettings()
      .then((loaded) => {
        if (!cancelled) {
          setSettings(loaded);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'No se pudieron cargar las configuraciones.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    const unsubscribe = subscribeAppSettings((updated) => {
      if (!cancelled) {
        setSettings(updated);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const handleSave = useCallback(
    async (next: AppSettings): Promise<AppSettings> => {
      setSaving(true);
      setError(null);
      try {
        const saved = await saveAppSettings(next);
        setSettings(saved);
        return saved;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'No se pudieron guardar las configuraciones.';
        setError(message);
        throw err;
      } finally {
        setSaving(false);
      }
    },
    [],
  );

  const handleReset = useCallback(async (): Promise<AppSettings> => {
    setSaving(true);
    setError(null);
    try {
      const defaults = await resetAppSettings();
      setSettings(defaults);
      return defaults;
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'No se pudieron restaurar los valores por defecto.';
      setError(message);
      throw err;
    } finally {
      setSaving(false);
    }
  }, []);

  return {
    settings,
    loading,
    saving,
    error,
    saveSettings: handleSave,
    resetSettings: handleReset,
  };
}
