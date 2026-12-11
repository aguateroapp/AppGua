import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { ClientesDefaultSettings } from '@/config/appSettings';
import { useAppSettings } from '@/hooks/useAppSettings';
import type {
  ClienteAdmin,
  ClienteFormInput,
  CondicionVenta,
  TipoFacturacion,
} from '@/types/clientes';

export interface ClienteFormModalProps {
  isOpen: boolean;
  initialCliente?: ClienteAdmin | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (input: ClienteFormInput) => Promise<void>;
}

const EMPTY_FORM: ClienteFormInput = {
  nombre: '',
  calle: '',
  altura: '',
  pisoDepto: '',
  referencias: '',
  telefono: '',
  observaciones: '',
  tipoFacturacion: 'B',
  condicionVenta: 'contado',
};

/**
 * Convierte un cliente existente en valores iniciales del formulario, aplicando
 * las preferencias por defecto en modo alta.
 */
function toFormInput(
  cliente?: ClienteAdmin | null,
  defaults?: ClientesDefaultSettings,
): ClienteFormInput {
  if (!cliente) {
    return {
      ...EMPTY_FORM,
      tipoFacturacion: defaults?.tipoFacturacion ?? EMPTY_FORM.tipoFacturacion,
      condicionVenta: defaults?.condicionVenta ?? EMPTY_FORM.condicionVenta,
    };
  }

  return {
    nombre: cliente.nombre,
    calle: cliente.calle,
    altura: cliente.altura,
    pisoDepto: cliente.pisoDepto,
    referencias: cliente.referencias,
    telefono: cliente.telefono,
    observaciones: cliente.observaciones,
    tipoFacturacion: cliente.tipoFacturacion,
    condicionVenta: cliente.condicionVenta,
  };
}

/**
 * Formulario modal de alta y edición rápida de clientes para `/admin`.
 */
export function ClienteFormModal({
  isOpen,
  initialCliente,
  saving,
  onClose,
  onSubmit,
}: ClienteFormModalProps) {
  const { settings } = useAppSettings();
  const [form, setForm] = useState<ClienteFormInput>(() =>
    toFormInput(initialCliente, settings.clientesDefault),
  );
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setForm(toFormInput(initialCliente, settings.clientesDefault));
      setFormError(null);
    }
  }, [
    isOpen,
    initialCliente,
    settings.clientesDefault.tipoFacturacion,
    settings.clientesDefault.condicionVenta,
  ]);

  if (!isOpen) {
    return null;
  }

  const isEditing = Boolean(initialCliente);

  /**
   * Valida localmente y envía los datos del formulario al controlador padre.
   */
  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);

    try {
      await onSubmit(form);
      onClose();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'No se pudo guardar el cliente.',
      );
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cliente-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
        <div className="mb-4 flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
          <h2 id="cliente-modal-title" className="text-lg font-bold text-slate-900">
            {isEditing ? 'Editar cliente' : 'Nuevo cliente'}
          </h2>
          <button
            type="button"
            aria-label="Cerrar formulario"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
            >
              {formError}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold text-slate-700">
                Nombre / Razón social *
              </span>
              <input
                type="text"
                required
                maxLength={150}
                value={form.nombre}
                onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
                placeholder="Ej. Familia Pérez / Estudio Norte SRL"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-700">
                Calle *
              </span>
              <input
                type="text"
                required
                maxLength={150}
                value={form.calle}
                onChange={(e) => setForm({ ...form, calle: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700">
                  Altura *
                </span>
                <input
                  type="text"
                  required
                  maxLength={30}
                  value={form.altura}
                  onChange={(e) => setForm({ ...form, altura: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700">
                  Piso / Depto
                </span>
                <input
                  type="text"
                  maxLength={60}
                  value={form.pisoDepto ?? ''}
                  onChange={(e) => setForm({ ...form, pisoDepto: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
                />
              </label>
            </div>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-700">
                Referencias de entrega
              </span>
              <input
                type="text"
                maxLength={500}
                value={form.referencias ?? ''}
                onChange={(e) => setForm({ ...form, referencias: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
                placeholder="Portón verde, timbre arriba"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-700">
                Teléfono / WhatsApp
              </span>
              <input
                type="tel"
                maxLength={25}
                value={form.telefono ?? ''}
                onChange={(e) => setForm({ ...form, telefono: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
                placeholder="+54911..."
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-700">
                Tipo de facturación
              </span>
              <select
                value={form.tipoFacturacion}
                onChange={(e) =>
                  setForm({
                    ...form,
                    tipoFacturacion: e.target.value as TipoFacturacion,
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
                Condición de venta
              </span>
              <select
                value={form.condicionVenta}
                onChange={(e) =>
                  setForm({
                    ...form,
                    condicionVenta: e.target.value as CondicionVenta,
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
              >
                <option value="contado">Contado</option>
                <option value="cuenta_corriente">Cuenta Corriente</option>
                <option value="abono_mensual">Abono mensual</option>
              </select>
            </label>

            <label className="block sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold text-slate-700">
                Observaciones operativas
              </span>
              <textarea
                rows={3}
                maxLength={500}
                value={form.observaciones ?? ''}
                onChange={(e) =>
                  setForm({ ...form, observaciones: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
              />
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-700 disabled:opacity-60"
            >
              {saving ? 'Guardando...' : isEditing ? 'Guardar cambios' : 'Crear cliente'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
