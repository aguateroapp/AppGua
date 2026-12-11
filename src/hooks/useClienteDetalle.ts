import { useCallback, useEffect, useRef, useState } from 'react';
import {
  cancelarDeudaMensual,
  getClienteDetalle,
  marcarAlertaPrecioRevisada,
  registrarPagoCuentaCorriente,
  updateCliente,
  upsertPrecioCliente,
} from '../services';
import type {
  ClienteDetalleData,
  ClienteFormInput,
  MetodoPagoCuentaCorriente,
  RegistrarPagoInput,
} from '../types/clientes';

export interface UseClienteDetalleResult {
  detalle: ClienteDetalleData | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
  reload: () => Promise<void>;
  saveCliente: (input: ClienteFormInput) => Promise<void>;
  savePrecioPersonalizado: (
    productoId: string,
    precioUnitario: number,
  ) => Promise<void>;
  registrarPago: (
    input: Omit<RegistrarPagoInput, 'clienteId'>,
  ) => Promise<void>;
  cancelarDeuda: (
    metodoPago: MetodoPagoCuentaCorriente,
    observacion?: string,
  ) => Promise<void>;
  marcarAlertaRevisada: (historialId: string) => Promise<void>;
}

/**
 * Extrae un mensaje legible de un error recibido desde servicios.
 */
function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

/**
 * Hook de estado para la ficha integral de un cliente.
 */
export function useClienteDetalle(clienteId?: string): UseClienteDetalleResult {
  const [detalle, setDetalle] = useState<ClienteDetalleData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  const loadDetalle = useCallback(async () => {
    if (!clienteId) {
      setDetalle(null);
      setLoading(false);
      setError('Identificador de cliente no especificado.');
      return;
    }

    const currentRequestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);

    try {
      const data = await getClienteDetalle(clienteId);
      if (requestIdRef.current !== currentRequestId) {
        return;
      }
      setDetalle(data);
    } catch (err) {
      if (requestIdRef.current !== currentRequestId) {
        return;
      }
      setError(getErrorMessage(err, 'No se pudo cargar la ficha del cliente.'));
    } finally {
      if (requestIdRef.current === currentRequestId) {
        setLoading(false);
      }
    }
  }, [clienteId]);

  useEffect(() => {
    void loadDetalle();
  }, [loadDetalle]);

  const saveCliente = useCallback(
    async (input: ClienteFormInput): Promise<void> => {
      if (!clienteId) return;
      setSaving(true);
      try {
        await updateCliente(clienteId, input);
        await loadDetalle();
      } finally {
        setSaving(false);
      }
    },
    [clienteId, loadDetalle],
  );

  const savePrecioPersonalizado = useCallback(
    async (productoId: string, precioUnitario: number): Promise<void> => {
      if (!clienteId) return;
      setSaving(true);
      try {
        await upsertPrecioCliente(clienteId, productoId, precioUnitario);
        await loadDetalle();
      } finally {
        setSaving(false);
      }
    },
    [clienteId, loadDetalle],
  );

  const registrarPago = useCallback(
    async (input: Omit<RegistrarPagoInput, 'clienteId'>): Promise<void> => {
      if (!clienteId) return;
      setSaving(true);
      try {
        await registrarPagoCuentaCorriente({
          ...input,
          clienteId,
        });
        await loadDetalle();
      } finally {
        setSaving(false);
      }
    },
    [clienteId, loadDetalle],
  );

  const cancelarDeuda = useCallback(
    async (
      metodoPago: MetodoPagoCuentaCorriente,
      observacion?: string,
    ): Promise<void> => {
      if (!clienteId) return;
      setSaving(true);
      try {
        await cancelarDeudaMensual(clienteId, metodoPago, observacion);
        await loadDetalle();
      } finally {
        setSaving(false);
      }
    },
    [clienteId, loadDetalle],
  );

  const marcarAlertaRevisada = useCallback(
    async (historialId: string): Promise<void> => {
      setSaving(true);
      try {
        await marcarAlertaPrecioRevisada(historialId);
        await loadDetalle();
      } finally {
        setSaving(false);
      }
    },
    [loadDetalle],
  );

  return {
    detalle,
    loading,
    saving,
    error,
    reload: loadDetalle,
    saveCliente,
    savePrecioPersonalizado,
    registrarPago,
    cancelarDeuda,
    marcarAlertaRevisada,
  };
}
