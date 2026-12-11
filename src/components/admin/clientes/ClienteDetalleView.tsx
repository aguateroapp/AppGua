import { useState } from 'react';
import { ArrowLeft, MessageCircle, Pencil, RefreshCw } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { useClienteDetalle } from '@/hooks/useClienteDetalle';
import { buildSafeWhatsAppUrl } from '@/services';
import { ClienteConsumoSection } from '@/components/admin/clientes/ClienteConsumoSection';
import { ClienteCuentaCorrienteSection } from '@/components/admin/clientes/ClienteCuentaCorrienteSection';
import { ClienteFormModal } from '@/components/admin/clientes/ClienteFormModal';
import { ClientePreciosSection } from '@/components/admin/clientes/ClientePreciosSection';
import { formatCondicionVenta, formatDireccionCliente } from '@/components/admin/clientes/formatters';

/**
 * Vista integral de detalle de un cliente en `/admin/clientes/:clienteId`.
 */
export function ClienteDetalleView() {
  const { clienteId } = useParams<{ clienteId: string }>();
  const {
    detalle,
    loading,
    saving,
    error,
    reload,
    saveCliente,
    savePrecioPersonalizado,
    registrarPago,
    cancelarDeuda,
    marcarAlertaRevisada,
  } = useClienteDetalle(clienteId);

  const [isEditOpen, setIsEditOpen] = useState(false);

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        Cargando ficha del cliente...
      </div>
    );
  }

  if (error || !detalle) {
    return (
      <div className="space-y-3 rounded-2xl border border-rose-200 bg-rose-50 p-5">
        <p className="text-sm font-medium text-rose-900">
          {error ?? 'No se encontró el cliente solicitado.'}
        </p>
        <div className="flex items-center gap-2">
          <Link
            to="/admin/clientes"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver al listado
          </Link>
          <button
            type="button"
            onClick={() => void reload()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  const { cliente } = detalle;
  const whatsappUrl = buildSafeWhatsAppUrl(cliente.telefono);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/admin/clientes"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-sky-700 hover:text-sky-800"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a clientes
        </Link>

        <button
          type="button"
          onClick={() => setIsEditOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          <Pencil className="h-3.5 w-3.5" />
          Editar datos
        </button>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900">{cliente.nombre}</h2>
            <p className="mt-0.5 text-sm text-slate-600">
              {formatDireccionCliente(cliente)}
            </p>
            {cliente.referencias && (
              <p className="mt-1 text-xs text-slate-500">
                Referencias: {cliente.referencias}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
              {formatCondicionVenta(cliente.condicionVenta)}
            </span>
            <span className="rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700">
              Factura {cliente.tipoFacturacion}
            </span>
            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                {cliente.telefono}
              </a>
            )}
          </div>
        </div>

        {cliente.observaciones && (
          <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
            <span className="font-semibold">Observaciones: </span>
            {cliente.observaciones}
          </div>
        )}
      </section>

      <ClienteCuentaCorrienteSection
        cliente={cliente}
        movimientos={detalle.movimientos}
        saving={saving}
        onRegistrarPago={registrarPago}
        onCancelarDeudaMensual={cancelarDeuda}
      />

      <ClientePreciosSection
        productos={detalle.productos}
        preciosPersonalizados={detalle.preciosPersonalizados}
        historialPrecios={detalle.historialPrecios}
        saving={saving}
        onSavePrecio={savePrecioPersonalizado}
        onMarcarAlertaRevisada={marcarAlertaRevisada}
      />

      <ClienteConsumoSection consumo={detalle.consumo} />

      <ClienteFormModal
        isOpen={isEditOpen}
        initialCliente={cliente}
        saving={saving}
        onClose={() => setIsEditOpen(false)}
        onSubmit={saveCliente}
      />
    </div>
  );
}
