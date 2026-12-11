import {
  APP_SETTINGS_META_KEY,
  DEFAULT_APP_SETTINGS,
  sanitizeAppSettings,
  type AppSettings,
} from '@/config/appSettings';
import { db } from '@/db';

/**
 * Contrato desacoplado de persistencia para las configuraciones de la aplicación.
 * Permite migrar o sincronizar contra un servidor remoto sin modificar la UI.
 */
export interface ConfiguracionRepository {
  loadSettings(): Promise<AppSettings>;
  saveSettings(settings: AppSettings): Promise<AppSettings>;
  resetSettings(): Promise<AppSettings>;
}

export type AppSettingsListener = (settings: AppSettings) => void;

const listeners = new Set<AppSettingsListener>();

function notifyListeners(settings: AppSettings): void {
  for (const listener of listeners) {
    try {
      listener(settings);
    } catch {
      // Aíslar errores de suscriptores individuales.
    }
  }
}

/**
 * Implementación offline-first respaldada por IndexedDB (`db.syncMeta`).
 */
export const localConfiguracionRepository: ConfiguracionRepository = {
  async loadSettings(): Promise<AppSettings> {
    const record = await db.syncMeta.get(APP_SETTINGS_META_KEY);
    if (!record?.value) {
      return sanitizeAppSettings(DEFAULT_APP_SETTINGS);
    }

    try {
      const parsed: unknown = JSON.parse(record.value);
      return sanitizeAppSettings(parsed);
    } catch {
      return sanitizeAppSettings(DEFAULT_APP_SETTINGS);
    }
  },

  async saveSettings(settings: AppSettings): Promise<AppSettings> {
    const sanitized = sanitizeAppSettings(settings);
    const now = new Date().toISOString();

    await db.syncMeta.put({
      key: APP_SETTINGS_META_KEY,
      value: JSON.stringify(sanitized),
      updatedAt: now,
    });

    notifyListeners(sanitized);
    return sanitized;
  },

  async resetSettings(): Promise<AppSettings> {
    const defaults = sanitizeAppSettings(DEFAULT_APP_SETTINGS);
    await db.syncMeta.delete(APP_SETTINGS_META_KEY);
    notifyListeners(defaults);
    return defaults;
  },
};

let activeRepository: ConfiguracionRepository = localConfiguracionRepository;

export function getConfiguracionRepository(): ConfiguracionRepository {
  return activeRepository;
}

export function setConfiguracionRepository(
  repository: ConfiguracionRepository,
): void {
  activeRepository = repository;
}

export function subscribeAppSettings(listener: AppSettingsListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function loadAppSettings(): Promise<AppSettings> {
  return activeRepository.loadSettings();
}

export function saveAppSettings(
  settings: AppSettings,
): Promise<AppSettings> {
  return activeRepository.saveSettings(settings);
}

export function resetAppSettings(): Promise<AppSettings> {
  return activeRepository.resetSettings();
}

/**
 * Solicita al Service Worker registrado buscar una nueva versión de la PWA.
 * Si hay actualización disponible, `PwaStatusBanner` mostrará el aviso para recargar.
 */
export async function checkForPwaUpdate(): Promise<'checked' | 'unsupported'> {
  if (
    typeof navigator === 'undefined' ||
    !('serviceWorker' in navigator)
  ) {
    return 'unsupported';
  }

  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) {
    return 'unsupported';
  }

  await registration.update();
  return 'checked';
}
