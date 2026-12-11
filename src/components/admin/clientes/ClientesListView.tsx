import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useClientes } from '@/hooks/useClientes';
import type {
  ClienteAdmin,
  ClienteFormInput,
  CondicionVenta,
} from '@/types/clientes';
import { ClienteFormModal } from '@/components/admin/clientes/ClienteFormModal';
import {
  formatCondicionVenta,
  formatCurrency,
  formatDateTime,
  formatDireccionCliente,
} from '@/components/admin/clientes/formatters';

/**
 * Vista principal de la cartera de clientes en `/admin/clientes` con búsqueda
 * rápida, filtros comerciales, alertas de precios y alta/edición rápida.
 */
export function ClientesListView() {
  const {
    clientes,
    alertasPrecio,
    search,
    setSearch,
    condicionVenta,
    setCondicionVenta,
    soloConDeuda,
    setSoloConDeuda,
    page,
    hasMore,
    nextPage,
    prevPage,
    loading,
    saving,
    error,
    reload,
    createNewCliente,
    editCliente,
    dismissAlertaPrecio,
  } = useClientes();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCliente, setEditingCliente] = useState<ClienteAdmin | null>(
    null,
  );

  /**
   * Abre el formulario modal vacío para dar de alta un nuevo cliente.
   */
  function handleOpenCreate(): void {
    setEditingCliente(null);
    setModalOpen(true);
  }

  /**
   * Abre el formulario modal precargado con los datos del cliente seleccionado.
   */
  function handleOpenEdit(cliente: ClienteAdmin): void {
    setEditingCliente(cliente);
    setModalOpen(true);
  }

  /**
   * Delega el guardado al hook correspondiente según si es alta o edición.
   */
  async function handleSubmitModal(input: ClienteFormInput): Promise<void> {
    if (editingCliente) {
      await editCliente(editingCliente.id, input);
    } else {
      await createNewCliente(input);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Cartera de clientes
          </h1>
          <p className="text-xs text-slate-500">
            Administrá datos comerciales, precios personalizados y cuentas corrientes.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-sky-700"
        >
          <Plus className="h-4 w-4" />
          Nuevo cliente
        </button>
      </div>

      {alertasPrecio.length > 0 && (
        <section className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              Precios modificados por repartidores ({alertasPrecio.length})
            </span>
          </div>
          <ul className="space-y-1.5">
            {alertasPrecio.map((alerta) => (
              <li
                key={alerta.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/85 px-3 py-2 text-xs text-slate-800"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <Link
                    to={`/admin/clientes/${alerta.clienteId}`}
                    className="font-bold text-sky-700 hover:underline"
                  >
                    {alerta.clienteNombre ?? 'Cliente'}
                  </Link>
                  <span>— {alerta.productoNombre ?? 'Producto'}:</span>
                  <span>{formatCurrency(alerta.precioAnterior)}</span>
                  <span>→</span>
                  <span className="font-semibold">
                    {formatCurrency(alerta.precioNuevo)}
                  </span>
                  <span className="text-slate-500">
                    ({formatDateTime(alerta.createdAt)})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void dismissAlertaPrecio(alerta.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-semibold text-amber-900 hover:bg-amber-100"
                >
                  <Check className="h-3.5 w-3.5" />
                  Revisado
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 sm:grid-cols-4">
        <label className="relative block sm:col-span-2">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre, calle o teléfono..."
            className="w-full rounded-xl border border-slate-200 py-2 pr-3 pl-9 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
          />
        </label>

        <select
          aria-label="Filtrar por condición de venta"
          value={condicionVenta}
          onChange={(e) =>
            setCondicionVenta(e.target.value as CondicionVenta | 'todas')
          }
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
        >
          <option value="todas">Todas las condiciones</option>
          <option value="contado">Contado</option>
          <option value="cuenta_corriente">Cuenta Corriente</option>
          <option value="abono_mensual">Abono mensual</option>
        </select>

        <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={soloConDeuda}
            onChange={(e) => setSoloConDeuda(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-sky-600"
          />
          <span>Solo con deuda</span>
        </label>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void reload()}
            className="inline-flex items-center gap-1 rounded-xl border border-rose-300 bg-white px-3 py-1 text-xs font-semibold text-rose-900 hover:bg-rose-100"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Reintentar
          </button>
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          Cargando clientes...
        </div>
      ) : clientes.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
          No se encontraron clientes con los filtros actuales.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <ul className="divide-y divide-slate-100">
            {clientes.map((cliente) => {
              const saldo = cliente.saldoCuentaCorriente;
              return (
                <li
                  key={cliente.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition hover:bg-slate-50/70"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/admin/clientes/${cliente.id}`}
                        className="text-sm font-bold text-slate-900 hover:text-sky-700"
                      >
                        {cliente.nombre}
                      </Link>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        {formatCondicionVenta(cliente.condicionVenta)}
                      </span>
                      <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700">
                        Fac. {cliente.tipoFacturacion}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {formatDireccionCliente(cliente)}
                      {cliente.telefono ? ` · ${cliente.telefono}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5">
                    {saldo > 0 && (
                      <span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700">
                        Debe {formatCurrency(saldo)}
                      </span>
                    )}
                    {saldo < 0 && (
                      <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                        A favor {formatCurrency(Math.abs(saldo))}
                      </span>
                    )}
                    {saldo === 0 && (
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                        Al día
                      </span>
                    )}

                    <button
                      type="button"
                      aria-label={`Editar ${cliente.nombre}`}
                      onClick={() => handleOpenEdit(cliente)}
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>

                    <Link
                      to={`/admin/clientes/${cliente.id}`}
                      aria-label={`Ver ficha de ${cliente.nombre}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Ficha
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {!loading && (page > 0 || hasMore) && (
        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs">
          <button
            type="button"
            disabled={page === 0}
            onClick={prevPage}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Anterior
          </button>

          <span className="font-medium text-slate-600">
            Página {page + 1}
          </span>

          <button
            type="button"
            disabled={!hasMore}
            onClick={nextPage}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Siguiente
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <ClienteFormModal
        isOpen={modalOpen}
        initialCliente={editingCliente}
        saving={saving}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSubmitModal}
      />
    </div>
  );
}
