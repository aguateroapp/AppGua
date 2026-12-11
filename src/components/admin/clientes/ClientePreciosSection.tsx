import { useState } from 'react';
import { AlertTriangle, Check } from 'lucide-react';
import type {
  HistorialPrecioItem,
  PrecioCliente,
  ProductoCatalogo,
} from '@/types/clientes';
import { formatCurrency, formatDateTime } from '@/components/admin/clientes/formatters';

export interface ClientePreciosSectionProps {
  productos: ProductoCatalogo[];
  preciosPersonalizados: PrecioCliente[];
  historialPrecios: HistorialPrecioItem[];
  saving: boolean;
  onSavePrecio: (productoId: string, precioUnitario: number) => Promise<void>;
  onMarcarAlertaRevisada: (historialId: string) => Promise<void>;
}

/**
 * Sección de precios unitarios personalizados por producto y alertas de cambios
 * realizados desde `/reparto`.
 */
export function ClientePreciosSection({
  productos,
  preciosPersonalizados,
  historialPrecios,
  saving,
  onSavePrecio,
  onMarcarAlertaRevisada,
}: ClientePreciosSectionProps) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [sectionError, setSectionError] = useState<string | null>(null);

  const precioMap = new Map(
    preciosPersonalizados.map((item) => [item.productoId, item.precioUnitario]),
  );

  const alertasPendientes = historialPrecios.filter(
    (item) => item.origen === 'reparto' && !item.revisadoPorAdmin,
  );

  /**
   * Obtiene el valor actual del input para un producto (borrador o precio guardado).
   */
  function getInputValue(producto: ProductoCatalogo): string {
    if (producto.id in drafts) {
      return drafts[producto.id];
    }
    const existing = precioMap.get(producto.id);
    return existing !== undefined ? String(existing) : String(producto.precioBase);
  }

  /**
   * Valida y persiste el precio unitario personalizado de un producto.
   */
  async function handleSaveRow(producto: ProductoCatalogo): Promise<void> {
    setSectionError(null);
    const raw = getInputValue(producto).trim();
    const parsed = Number(raw);

    if (!raw || !Number.isFinite(parsed) || parsed < 0) {
      setSectionError(`Ingresá un precio válido para ${producto.nombre}.`);
      return;
    }

    try {
      await onSavePrecio(producto.id, parsed);
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[producto.id];
        return next;
      });
    } catch (err) {
      setSectionError(
        err instanceof Error ? err.message : 'No se pudo guardar el precio.',
      );
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div>
        <h3 className="text-base font-bold text-slate-900">
          Precios personalizados por producto
        </h3>
        <p className="text-xs text-slate-500">
          Configurá el precio unitario acordado con el cliente frente al precio base.
        </p>
      </div>

      {sectionError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
        >
          {sectionError}
        </div>
      )}

      {alertasPendientes.length > 0 && (
        <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              Cambios de precio realizados por el repartidor ({alertasPendientes.length})
            </span>
          </div>
          <ul className="space-y-2">
            {alertasPendientes.map((alerta) => (
              <li
                key={alerta.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/80 px-3 py-2 text-xs text-slate-800"
              >
                <div>
                  <span className="font-semibold">
                    {alerta.productoNombre ?? 'Producto'}
                  </span>
                  {': '}
                  <span>{formatCurrency(alerta.precioAnterior)}</span>
                  {' → '}
                  <span className="font-semibold">
                    {formatCurrency(alerta.precioNuevo)}
                  </span>
                  <span className="ml-2 text-slate-500">
                    ({formatDateTime(alerta.createdAt)})
                  </span>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void onMarcarAlertaRevisada(alerta.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
                >
                  <Check className="h-3.5 w-3.5" />
                  Marcar revisado
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {productos.length === 0 ? (
        <p className="text-sm text-slate-500">
          No hay productos activos cargados en el catálogo.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-xs uppercase text-slate-500">
                <th className="py-2 pr-3 font-semibold">Producto</th>
                <th className="py-2 pr-3 font-semibold">Precio base</th>
                <th className="py-2 pr-3 font-semibold">Precio cliente</th>
                <th className="py-2 text-right font-semibold">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {productos.map((producto) => {
                const hasCustom = precioMap.has(producto.id);
                return (
                  <tr key={producto.id}>
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-slate-900">
                        {producto.nombre}
                      </div>
                      {hasCustom && (
                        <span className="text-[11px] font-semibold text-sky-700">
                          Personalizado
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600">
                      {formatCurrency(producto.precioBase)}
                    </td>
                    <td className="py-2.5 pr-3">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        aria-label={`Precio personalizado para ${producto.nombre}`}
                        value={getInputValue(producto)}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [producto.id]: e.target.value,
                          }))
                        }
                        className="w-28 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
                      />
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleSaveRow(producto)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                      >
                        Guardar
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
