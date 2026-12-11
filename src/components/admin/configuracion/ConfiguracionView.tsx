import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  HardDrive,
  RefreshCw,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Tag,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  APP_VERSION,
  DEFAULT_APP_SETTINGS,
  type AppSettings,
} from '@/config/appSettings';
import { formatDateTime } from '@/components/admin/clientes/formatters';
import { clearOperationalData, type CondicionVenta, type TipoFacturacion } from '@/db';
import { useAppSettings } from '@/hooks/useAppSettings';
import { useSyncStatus } from '@/hooks/useSyncStatus';
import { checkForPwaUpdate } from '@/services';

/**
 * Panel de configuración para el Encargado (`/admin/configuracion`).
 * Incluye parámetros de planta/transferencia, valores por defecto de clientes,
 * permisos de precios en calle, límites de alerta y diagnóstico offline/PWA.
 */
export function ConfiguracionView() {
  const { settings, loading, saving, error, saveSettings, resetSettings } =
    useAppSettings();
  const sync = useSyncStatus({ enableAutoSync: false });

  const [draft, setDraft] = useState<AppSettings>(settings);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [checkingPwa, setCheckingPwa] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFeedback(null);

    try {
      const saved = await saveSettings(draft);
      setDraft(saved);
      setFeedback({
        type: 'success',
        message: 'Configuración guardada correctamente en este dispositivo.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'No se pudo guardar la configuración.',
      });
    }
  }

  async function handleReset(): Promise<void> {
    const confirmed = window.confirm(
      '¿Restaurar todos los ajustes a sus valores por defecto?',
    );
    if (!confirmed) {
      return;
    }

    setFeedback(null);
    try {
      const defaults = await resetSettings();
      setDraft(defaults);
      setFeedback({
        type: 'success',
        message: 'Se restauraron los valores por defecto.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'No se pudieron restaurar los valores por defecto.',
      });
    }
  }

  async function handleCheckPwaUpdate(): Promise<void> {
    setCheckingPwa(true);
    setFeedback(null);
    try {
      const result = await checkForPwaUpdate();
      setFeedback({
        type: 'success',
        message:
          result === 'checked'
            ? 'Búsqueda de actualización completada. Si hay una versión nueva, aparecerá el aviso inferior.'
            : 'No hay un Service Worker activo en este entorno (ej. modo desarrollo).',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'No se pudo comprobar actualizaciones de la PWA.',
      });
    } finally {
      setCheckingPwa(false);
    }
  }

  async function handleClearOperationalCache(): Promise<void> {
    if (sync.totalUnsynced > 0) {
      setFeedback({
        type: 'error',
        message:
          'Hay operaciones pendientes de sincronizar. Sincronizá antes de limpiar la caché local.',
      });
      return;
    }

    const confirmed = window.confirm(
      'Se limpiarán los datos operativos locales (reparto, hoja de ruta, clientes y stock offline), conservando tus configuraciones y la cola sincronizada. ¿Continuar?',
    );
    if (!confirmed) {
      return;
    }

    setClearingCache(true);
    setFeedback(null);
    try {
      await clearOperationalData();
      setFeedback({
        type: 'success',
        message: 'Caché operativa local limpiada correctamente.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'No se pudo limpiar la caché operativa.',
      });
    } finally {
      setClearingCache(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Configuración</h1>
          <p className="text-xs text-slate-500">
            Parámetros de la planta, reglas comerciales, precios en calle y diagnóstico offline.
          </p>
        </div>

        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
          App v{APP_VERSION}
        </span>
      </div>

      {(error || feedback) && (
        <div
          role={feedback?.type === 'error' || error ? 'alert' : 'status'}
          className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm ${
            feedback?.type === 'error' || error
              ? 'border-rose-200 bg-rose-50 text-rose-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          {feedback?.type === 'error' || error ? (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          )}
          <span>{error ?? feedback?.message}</span>
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 shadow-xs">
          Cargando configuraciones...
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
          {/* 1. Datos de la Planta y Transferencias */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex items-center gap-2.5 border-b border-slate-100 pb-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                <Building2 className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Datos de la Planta y Transferencias
                </h2>
                <p className="text-xs text-slate-500">
                  Información comercial y datos bancarios disponibles para el chofer en calle.
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700">
                  Nombre de la planta / distribuidora
                </span>
                <input
                  type="text"
                  maxLength={120}
                  value={draft.planta.nombrePlanta}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      planta: { ...draft.planta, nombrePlanta: e.target.value },
                    })
                  }
                  placeholder="Ej. Aguas del Sur"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700">
                  CUIT
                </span>
                <input
                  type="text"
                  maxLength={20}
                  value={draft.planta.cuit}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      planta: { ...draft.planta, cuit: e.target.value },
                    })
                  }
                  placeholder="Ej. 30-12345678-9"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700">
                  Dirección de la planta
                </span>
                <input
                  type="text"
                  maxLength={180}
                  value={draft.planta.direccion}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      planta: { ...draft.planta, direccion: e.target.value },
                    })
                  }
                  placeholder="Ej. Av. San Martín 1250"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700">
                  Teléfono / WhatsApp de contacto
                </span>
                <input
                  type="tel"
                  maxLength={40}
                  value={draft.planta.telefonoContacto}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      planta: {
                        ...draft.planta,
                        telefonoContacto: e.target.value,
                      },
                    })
                  }
                  placeholder="Ej. +54911..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700">
                  Alias para transferencias
                </span>
                <input
                  type="text"
                  maxLength={80}
                  value={draft.planta.aliasTransferencia}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      planta: {
                        ...draft.planta,
                        aliasTransferencia: e.target.value,
                      },
                    })
                  }
                  placeholder="Ej. APPGUA.DISTRIBUIDORA"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700">
                  CBU / CVU
                </span>
                <input
                  type="text"
                  maxLength={40}
                  value={draft.planta.cbuTransferencia}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      planta: {
                        ...draft.planta,
                        cbuTransferencia: e.target.value,
                      },
                    })
                  }
                  placeholder="22 dígitos"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
                />
              </label>

              <label className="block sm:col-span-2">
                <span className="mb-1 block text-xs font-semibold text-slate-700">
                  Titular de la cuenta bancaria
                </span>
                <input
                  type="text"
                  maxLength={120}
                  value={draft.planta.titularCuenta}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      planta: { ...draft.planta, titularCuenta: e.target.value },
                    })
                  }
                  placeholder="Nombre y apellido o razón social"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
                />
              </label>
            </div>
          </section>

          {/* 2. Valores por Defecto de Clientes */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex items-center gap-2.5 border-b border-slate-100 pb-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                <UserPlus className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Valores por Defecto de Clientes
                </h2>
                <p className="text-xs text-slate-500">
                  Preselección automática al abrir el formulario de alta rápida de clientes.
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700">
                  Tipo de facturación inicial
                </span>
                <select
                  value={draft.clientesDefault.tipoFacturacion}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      clientesDefault: {
                        ...draft.clientesDefault,
                        tipoFacturacion: e.target.value as TipoFacturacion,
                      },
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
                >
                  <option value="A">Factura A</option>
                  <option value="B">Factura B</option>
                  <option value="C">Factura C</option>
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700">
                  Condición de venta inicial
                </span>
                <select
                  value={draft.clientesDefault.condicionVenta}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      clientesDefault: {
                        ...draft.clientesDefault,
                        condicionVenta: e.target.value as CondicionVenta,
                      },
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
                >
                  <option value="contado">Contado</option>
                  <option value="cuenta_corriente">Cuenta Corriente</option>
                  <option value="abono_mensual">Abono mensual</option>
                </select>
              </label>
            </div>
          </section>

          {/* 3. Permisos de Precios en Calle */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex items-center gap-2.5 border-b border-slate-100 pb-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                <Tag className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Permisos de Precios en Calle
                </h2>
                <p className="text-xs text-slate-500">
                  Regula cómo los repartidores pueden ajustar precios personalizados durante el reparto.
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={draft.preciosCalle.permitirCambioPrecioEnCalle}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      preciosCalle: {
                        ...draft.preciosCalle,
                        permitirCambioPrecioEnCalle: e.target.checked,
                      },
                    })
                  }
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                />
                <span>
                  <span className="block text-sm font-semibold text-slate-900">
                    Permitir modificar precios desde /reparto
                  </span>
                  <span className="block text-xs text-slate-500">
                    Habilita al chofer a actualizar el precio unitario de un cliente en ruta.
                  </span>
                </span>
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-700">
                    Variación máxima permitida (%)
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    disabled={!draft.preciosCalle.permitirCambioPrecioEnCalle}
                    value={draft.preciosCalle.porcentajeMaximoCambioPrecio}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        preciosCalle: {
                          ...draft.preciosCalle,
                          porcentajeMaximoCambioPrecio: Math.min(
                            100,
                            Math.max(0, Number(e.target.value) || 0),
                          ),
                        },
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
                  />
                </label>

                <label className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3">
                  <input
                    type="checkbox"
                    disabled={!draft.preciosCalle.permitirCambioPrecioEnCalle}
                    checked={draft.preciosCalle.requerirRevisionAdminCambioPrecio}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        preciosCalle: {
                          ...draft.preciosCalle,
                          requerirRevisionAdminCambioPrecio: e.target.checked,
                        },
                      })
                    }
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                  />
                  <span>
                    <span className="block text-xs font-semibold text-slate-900">
                      Exigir revisión del encargado
                    </span>
                    <span className="block text-xs text-slate-500">
                      Genera alerta en /admin/clientes cuando un chofer cambia un precio.
                    </span>
                  </span>
                </label>
              </div>
            </div>
          </section>

          {/* 4. Límites de Alerta */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex items-center gap-2.5 border-b border-slate-100 pb-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                <SlidersHorizontal className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Límites de Alerta (Deuda y Envases)
                </h2>
                <p className="text-xs text-slate-500">
                  Umbrales para destacar clientes con saldo alto o envases pendientes (0 desactiva la alerta).
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700">
                  Umbral de alerta de deuda (ARS)
                </span>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={draft.alertas.umbralAlertaDeuda}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      alertas: {
                        ...draft.alertas,
                        umbralAlertaDeuda: Math.max(
                          0,
                          Number(e.target.value) || 0,
                        ),
                      },
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
                />
                <span className="mt-1 block text-[11px] text-slate-400">
                  Por defecto: ${DEFAULT_APP_SETTINGS.alertas.umbralAlertaDeuda.toLocaleString('es-AR')}
                </span>
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700">
                  Umbral de envases adeudados
                </span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={draft.alertas.umbralAlertaEnvases}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      alertas: {
                        ...draft.alertas,
                        umbralAlertaEnvases: Math.max(
                          0,
                          Math.floor(Number(e.target.value) || 0),
                        ),
                      },
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
                />
                <span className="mt-1 block text-[11px] text-slate-400">
                  Por defecto: {DEFAULT_APP_SETTINGS.alertas.umbralAlertaEnvases} envases
                </span>
              </label>
            </div>
          </section>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => void handleReset()}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
            >
              <RotateCcw className="h-4 w-4" />
              Restaurar por defecto
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-700 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Guardando...' : 'Guardar configuración'}
            </button>
          </div>
        </form>
      )}

      {/* 5. Diagnóstico Offline y Versión PWA */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <HardDrive className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Diagnóstico Offline y PWA
              </h2>
              <p className="text-xs text-slate-500">
                Estado de la cola local, limpieza segura de caché y versión instalada.
              </p>
            </div>
          </div>

          <span
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
              sync.isOnline
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-amber-50 text-amber-800'
            }`}
          >
            {sync.isOnline ? 'Conectado' : 'Sin conexión'}
          </span>
        </div>

        <dl className="grid gap-3 text-xs sm:grid-cols-4">
          <div className="rounded-xl bg-slate-50 p-3">
            <dt className="text-slate-500">Pendientes Outbox</dt>
            <dd className="mt-1 text-base font-bold text-slate-900">
              {sync.pendingCount}
            </dd>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <dt className="text-slate-500">Con error</dt>
            <dd className="mt-1 text-base font-bold text-rose-700">
              {sync.errorCount}
            </dd>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <dt className="text-slate-500">Última sincronización</dt>
            <dd className="mt-1 font-semibold text-slate-900">
              {sync.lastSuccessfulSyncAt
                ? formatDateTime(sync.lastSuccessfulSyncAt)
                : 'Sin registros'}
            </dd>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <dt className="text-slate-500">Versión PWA</dt>
            <dd className="mt-1 font-semibold text-slate-900">v{APP_VERSION}</dd>
          </div>
        </dl>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void sync.retrySync()}
            disabled={!sync.isOnline || sync.isSyncing || sync.totalUnsynced === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${sync.isSyncing ? 'animate-spin' : ''}`}
            />
            Reintentar sincronización
          </button>

          <button
            type="button"
            onClick={() => void handleCheckPwaUpdate()}
            disabled={checkingPwa}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${checkingPwa ? 'animate-spin' : ''}`}
            />
            Buscar actualización PWA
          </button>

          <button
            type="button"
            onClick={() => void handleClearOperationalCache()}
            disabled={clearingCache || sync.totalUnsynced > 0}
            title={
              sync.totalUnsynced > 0
                ? 'Sincronizá las operaciones pendientes antes de limpiar.'
                : undefined
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Limpiar caché operativa
          </button>
        </div>
      </section>
    </div>
  );
}
