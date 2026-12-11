import type { ConsumoClienteItem } from '@/types/clientes';
import { formatCurrency, formatDateTime } from '@/components/admin/clientes/formatters';

export interface ClienteConsumoSectionProps {
  consumo: ConsumoClienteItem[];
}

/**
 * Muestra el historial cronológico de productos y cantidades entregadas al cliente.
 */
export function ClienteConsumoSection({ consumo }: ClienteConsumoSectionProps) {
  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div>
        <h3 className="text-base font-bold text-slate-900">
          Historial de consumo
        </h3>
        <p className="text-xs text-slate-500">
          Registro cronológico de entregas realizadas al cliente.
        </p>
      </div>

      {consumo.length === 0 ? (
        <p className="text-sm text-slate-500">
          Todavía no hay entregas registradas para este cliente.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-xs uppercase text-slate-500">
                <th className="py-2 pr-3 font-semibold">Fecha</th>
                <th className="py-2 pr-3 font-semibold">Producto</th>
                <th className="py-2 pr-3 font-semibold">Cantidad</th>
                <th className="py-2 font-semibold">Precio unit.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {consumo.map((item) => (
                <tr key={item.id}>
                  <td className="py-2 pr-3 text-xs text-slate-600">
                    {formatDateTime(item.fecha)}
                  </td>
                  <td className="py-2 pr-3 font-medium text-slate-900">
                    {item.productoNombre}
                  </td>
                  <td className="py-2 pr-3 font-semibold text-slate-900">
                    {item.cantidad}
                  </td>
                  <td className="py-2 text-slate-600">
                    {item.precioUnitario !== null
                      ? formatCurrency(item.precioUnitario)
                      : '—'}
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
