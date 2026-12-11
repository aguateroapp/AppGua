import { useState, type FormEvent } from 'react';
import type {
  ClienteAdmin,
  MetodoPagoCuentaCorriente,
  MovimientoCuentaCorriente,
  RegistrarPagoInput,
  TipoMovimientoCuentaCorriente,
} from '@/types/clientes';
import { formatCurrency, formatDateTime } from '@/components/admin/clientes/formatters';

export interface ClienteCuentaCorrienteSectionProps {
  cliente: ClienteAdmin;
  movimientos: MovimientoCuentaCorriente[];
  saving: boolean;
  onRegistrarPago: (
    input: Omit<RegistrarPagoInput, 'clienteId'>,
  ) => Promise<void>;
  onCancelarDeudaMensual: (
    metodoPago: MetodoPagoCuentaCorriente,
    observacion?: string,
  ) => Promise<void>;
}

/**
 * Devuelve la etiqueta legible de cada tipo de movimiento en cuenta corriente.
 */
function formatTipoMovimiento(tipo: TipoMovimientoCuentaCorriente): string {
  switch (tipo) {
    case 'fiado':
      return 'Entrega fiada';
    case 'pago':
      return 'Pago';
    case 'cancelacion_mensual':
      return 'Cancelación mensual';
    case 'ajuste':
      return 'Ajuste';
  }
}

/**
 * Sección de cuenta corriente del cliente: muestra deuda actual o saldo a
 * favor, envases adeudados, formulario de pago y cancelación directa de deuda.
 */
export function ClienteCuentaCorrienteSection({
  cliente,
  movimientos,
  saving,
  onRegistrarPago,
  onCancelarDeudaMensual,
}: ClienteCuentaCorrienteSectionProps) {
  const [monto, setMonto] = useState('');
  const [metodoPago, setMetodoPago] =
    useState<MetodoPagoCuentaCorriente>('efectivo');
  const [observacion, setObservacion] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const saldo = cliente.saldoCuentaCorriente;
  const tieneDeuda = saldo > 0;
  const tieneSaldoAFavor = saldo < 0;

  /**
   * Valida y registra un pago parcial, total o excedente (saldo a favor).
   */
  async function handlePagoSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    setActionError(null);

    const parsed = Number(monto);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setActionError('Ingresá un monto mayor a 0.');
      return;
    }

    try {
      await onRegistrarPago({
        monto: parsed,
        metodoPago,
        observacion,
      });
      setMonto('');
      setObservacion('');
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'No se pudo registrar el pago.',
      );
    }
  }

  /**
   * Solicita confirmación y ejecuta la cancelación completa de la deuda vigente.
   */
  async function handleCancelarDeuda(): Promise<void> {
    setActionError(null);
    if (!tieneDeuda) {
      return;
    }

    const confirmed = window.confirm(
      `¿Confirmás cancelar la deuda total de ${formatCurrency(saldo)} (${metodoPago})?`,
    );
    if (!confirmed) {
      return;
    }

    try {
      await onCancelarDeudaMensual(metodoPago, observacion || undefined);
      setObservacion('');
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'No se pudo cancelar la deuda.',
      );
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">Cuenta corriente</h3>
          <p className="text-xs text-slate-500">
            Pagos parciales, excedentes (saldo a favor) y cancelación de deuda mensual.
          </p>
        </div>

        {tieneDeuda && (
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleCancelarDeuda()}
            className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
          >
            Cancelar deuda mensual ({formatCurrency(saldo)})
          </button>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div
          className={`rounded-xl border p-3 ${
            tieneDeuda
              ? 'border-rose-200 bg-rose-50/70'
              : tieneSaldoAFavor
                ? 'border-emerald-200 bg-emerald-50/70'
                : 'border-slate-200 bg-slate-50'
          }`}
        >
          <p className="text-xs font-medium text-slate-600">
            {tieneDeuda
              ? 'Deuda actual'
              : tieneSaldoAFavor
                ? 'Saldo a favor'
                : 'Estado de cuenta'}
          </p>
          <p className="mt-1 text-lg font-bold text-slate-900">
            {tieneSaldoAFavor
              ? formatCurrency(Math.abs(saldo))
              : tieneDeuda
                ? formatCurrency(saldo)
                : 'Al día'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <p className="text-xs font-medium text-slate-600">Envases adeudados</p>
          <p className="mt-1 text-lg font-bold text-slate-900">
            {cliente.envasesAdeudados}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <p className="text-xs font-medium text-slate-600">Facturación</p>
          <p className="mt-1 text-lg font-bold text-slate-900">
            Tipo {cliente.tipoFacturacion}
          </p>
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
        >
          {actionError}
        </div>
      )}

      <form
        onSubmit={(e) => void handlePagoSubmit(e)}
        className="grid gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-4"
      >
        <input
          type="number"
          min="0.01"
          step="0.01"
          required
          placeholder="Monto a acreditar"
          value={monto}
          onChange={(e) => setMonto(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
        />

        <select
          value={metodoPago}
          onChange={(e) =>
            setMetodoPago(e.target.value as MetodoPagoCuentaCorriente)
          }
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
        >
          <option value="efectivo">Efectivo</option>
          <option value="transferencia">Transferencia</option>
          <option value="otro">Otro</option>
        </select>

        <input
          type="text"
          maxLength={200}
          placeholder="Observación (opcional)"
          value={observacion}
          onChange={(e) => setObservacion(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
        />

        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-sky-600 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-sky-700 disabled:opacity-60"
        >
          {saving ? 'Registrando...' : 'Registrar pago'}
        </button>
      </form>

      {movimientos.length === 0 ? (
        <p className="text-sm text-slate-500">
          Sin movimientos registrados en cuenta corriente.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-xs uppercase text-slate-500">
                <th className="py-2 pr-3 font-semibold">Fecha</th>
                <th className="py-2 pr-3 font-semibold">Tipo</th>
                <th className="py-2 pr-3 font-semibold">Medio</th>
                <th className="py-2 pr-3 font-semibold">Monto</th>
                <th className="py-2 font-semibold">Detalle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movimientos.map((mov) => (
                <tr key={mov.id}>
                  <td className="py-2 pr-3 text-xs text-slate-600">
                    {formatDateTime(mov.createdAt)}
                  </td>
                  <td className="py-2 pr-3 font-medium text-slate-900">
                    {formatTipoMovimiento(mov.tipo)}
                  </td>
                  <td className="py-2 pr-3 text-slate-600">
                    {mov.metodoPago ?? '—'}
                  </td>
                  <td className="py-2 pr-3 font-semibold text-slate-900">
                    {formatCurrency(mov.monto)}
                  </td>
                  <td className="py-2 text-xs text-slate-600">
                    {mov.observacion || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
