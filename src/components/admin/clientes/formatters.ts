import type { ClienteAdmin, CondicionVenta } from '../../../types/clientes';

const currencyFormatter = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 2,
});

const dateTimeFormatter = new Intl.DateTimeFormat('es-AR', {
  dateStyle: 'short',
  timeStyle: 'short',
});

/**
 * Formatea importes en pesos argentinos.
 */
export function formatCurrency(amount: number): string {
  return currencyFormatter.format(Number.isFinite(amount) ? amount : 0);
}

/**
 * Formatea una fecha ISO 8601 a formato local legible o devuelve guion si falla.
 */
export function formatDateTime(iso: string): string {
  if (!iso) {
    return '—';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return dateTimeFormatter.format(date);
}

/**
 * Devuelve la etiqueta legible de la condición comercial del cliente.
 */
export function formatCondicionVenta(condicion: CondicionVenta): string {
  switch (condicion) {
    case 'contado':
      return 'Contado';
    case 'cuenta_corriente':
      return 'Cuenta Corriente';
    case 'abono_mensual':
      return 'Abono mensual';
  }
}

/**
 * Compone la dirección completa en una línea para listados y fichas.
 */
export function formatDireccionCliente(cliente: ClienteAdmin): string {
  const base = `${cliente.calle} ${cliente.altura}`.trim();
  return cliente.pisoDepto ? `${base} (${cliente.pisoDepto})` : base;
}
