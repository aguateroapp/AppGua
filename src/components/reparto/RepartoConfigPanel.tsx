import { useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  Copy,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { APP_VERSION } from '@/config/appSettings';
import { formatCurrency, formatDateTime } from '@/components/admin/clientes/formatters';
import { clearOperationalData } from '@/db';
import { useAppSettings } from '@/hooks/useAppSettings';
import type { UseSyncStatusResult } from '@/hooks/useSyncStatus';
import { checkForPwaUpdate } from '@/services';

export interface RepartoConfigPanelProps {
  sync: UseSyncStatusResult;
  onClose: () => void;
}

/**
 * Panel móvil de configuración y diagnóstico offline/PWA para el chofer (`/reparto`).
 */
export function RepartoConfigPanel({ sync, onClose }: RepartoConfigPanelProps) {
  const { settings } = useAppSettings();
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [checkingPwa, setCheckingPwa] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);

  const hasBankData = Boolean(
    settings.planta.aliasTransferencia ||
      settings.planta.cbuTransferencia ||
      settings.planta.titularCuenta,
  );

  async function handleCopy(label: string, value: string): Promise<void> {
    if (!value) {
      return;
    }

    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      setTimeout(() => {
        setCopiedField((current) => (current === label ? null : current));
      }, 2000);
    } catch {
      setFeedback({
        type: 'error',
        message: `No se pudo copiar ${label} al portapapeles.`,
      });
    }
  }

  async function handleCheckUpdate(): Promise<void> {
    setCheckingPwa(true);
    setFeedback(null);
    try {
      const result = await checkForPwaUpdate();
      setFeedback({
        type: 'success',
        message:
          result === 'checked'
            ? 'Comprobación completada. Si hay una versión nueva, aparecerá el aviso inferior.'
            : 'No hay un Service Worker activo en este entorno.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'No se pudo comprobar actualizaciones.',
      });
    } finally {
      setCheckingPwa(false);
    }
  }

  async function handleClearCache(): Promise<void> {
    if (sync.totalUnsynced > 0) {
      setFeedback({
        type: 'error',
        message:
          'Tenés operaciones pendientes de sincronizar. Sincronizá antes de limpiar la caché.',
      });
      return;
    }

    const confirmed = window.confirm(
      'Se eliminará la caché operativa descargada en el teléfono, conservando tus configuraciones. ¿Continuar?',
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
        message: 'Caché operativa local limpiada.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'No se pudo limpiar la caché local.',
      });
    } finally {
      setClearingCache(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Configuración</h1>
          <p className="text-xs text-slate-500">
            Datos de cobro, reglas activas y diagnóstico offline
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar configuración"
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
        >
          <X className="h-3.5 w-3.5" />
          Volver
        </button>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
            feedback.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          ) : (
            <Check className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Datos para Transferencia */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-2.5">
          <Building2 className="h-4 w-4 text-sky-600" />
          <h2 className="text-sm font-bold text-slate-900">
            Datos para Transferencia
          </h2>
        </div>

        {hasBankData ? (
          <div className="space-y-2.5 text-xs">
            {settings.planta.aliasTransferencia && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2">
                <div>
                  <span className="block text-[11px] text-slate-500">Alias</span>
                  <span className="font-semibold text-slate-900">
                    {settings.planta.aliasTransferencia}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy('Alias', settings.planta.aliasTransferencia)
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {copiedField === 'Alias' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedField === 'Alias' ? 'Copiado' : 'Copiar'}
                </button>
              </div>
            )}

            {settings.planta.cbuTransferencia && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2">
                <div className="min-w-0">
                  <span className="block text-[11px] text-slate-500">
                    CBU / CVU
                  </span>
                  <span className="block truncate font-semibold text-slate-900">
                    {settings.planta.cbuTransferencia}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy(
                      'CBU/CVU',
                      settings.planta.cbuTransferencia,
                    )
                  }
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {copiedField === 'CBU/CVU' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedField === 'CBU/CVU' ? 'Copiado' : 'Copiar'}
                </button>
              </div>
            )}

            {settings.planta.titularCuenta && (
              <p className="text-slate-600">
                <span className="font-semibold text-slate-800">Titular: </span>
                {settings.planta.titularCuenta}
              </p>
            )}
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            El encargado todavía no cargó Alias ni CBU/CVU en{' '}
            <span className="font-medium">/admin/configuracion</span>.
          </p>
        )}
      </section>

      {/* Reglas activas de planta (solo lectura) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-2.5">
          <ShieldCheck className="h-4 w-4 text-sky-600" />
          <h2 className="text-sm font-bold text-slate-900">
            Reglas Activas de Planta
          </h2>
        </div>

        <dl className="space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <dt className="text-slate-600">Cambio de precio en calle</dt>
            <dd className="font-semibold text-slate-900">
              {settings.preciosCalle.permitirCambioPrecioEnCalle
                ? `Habilitado (hasta ±${settings.preciosCalle.porcentajeMaximoCambioPrecio}%)`
                : 'Deshabilitado'}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-slate-600">Alerta de deuda cliente</dt>
            <dd className="font-semibold text-slate-900">
              {settings.alertas.umbralAlertaDeuda > 0
                ? formatCurrency(settings.alertas.umbralAlertaDeuda)
                : 'Desactivada'}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-slate-600">Alerta de envases adeudados</dt>
            <dd className="font-semibold text-slate-900">
              {settings.alertas.umbralAlertaEnvases > 0
                ? `${settings.alertas.umbralAlertaEnvases} envases`
                : 'Desactivada'}
            </dd>
          </div>
        </dl>
      </section>

      {/* Diagnóstico Offline y PWA */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-slate-700" />
            <h2 className="text-sm font-bold text-slate-900">
              Diagnóstico Offline y PWA
            </h2>
          </div>
          <span className="text-[11px] font-semibold text-slate-500">
            v{APP_VERSION}
          </span>
        </div>

        <dl className="grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-xl bg-slate-50 p-2.5">
            <dt className="text-slate-500">Pendientes</dt>
            <dd className="mt-0.5 text-sm font-bold text-slate-900">
              {sync.pendingCount}
            </dd>
          </div>
          <div className="rounded-xl bg-slate-50 p-2.5">
            <dt className="text-slate-500">Con error</dt>
            <dd className="mt-0.5 text-sm font-bold text-rose-700">
              {sync.errorCount}
            </dd>
          </div>
          <div className="col-span-2 rounded-xl bg-slate-50 p-2.5">
            <dt className="text-slate-500">Última sincronización</dt>
            <dd className="mt-0.5 font-semibold text-slate-900">
              {sync.lastSuccessfulSyncAt
                ? formatDateTime(sync.lastSuccessfulSyncAt)
                : 'Sin registros'}
            </dd>
          </div>
        </dl>

        <div className="mt-3 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => void sync.retrySync()}
            disabled={
              !sync.isOnline || sync.isSyncing || sync.totalUnsynced === 0
            }
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-sky-700 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${sync.isSyncing ? 'animate-spin' : ''}`}
            />
            Sincronizar ahora
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void handleCheckUpdate()}
              disabled={checkingPwa}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${checkingPwa ? 'animate-spin' : ''}`}
              />
              Actualizar PWA
            </button>

            <button
              type="button"
              onClick={() => void handleClearCache()}
              disabled={clearingCache || sync.totalUnsynced > 0}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Limpiar caché
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
