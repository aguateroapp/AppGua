import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createCliente,
  listAlertasCambioPrecio,
  listClientes,
  marcarAlertaPrecioRevisada,
  updateCliente,
} from '../services';
import type {
  ClienteAdmin,
  ClienteFormInput,
  CondicionVenta,
  HistorialPrecioItem,
} from '../types/clientes';

const SEARCH_DEBOUNCE_MS = 300;

export interface UseClientesResult {
  clientes: ClienteAdmin[];
  alertasPrecio: HistorialPrecioItem[];
  search: string;
  setSearch: (value: string) => void;
  condicionVenta: CondicionVenta | 'todas';
  setCondicionVenta: (value: CondicionVenta | 'todas') => void;
  soloConDeuda: boolean;
  setSoloConDeuda: (value: boolean) => void;
  loading: boolean;
  saving: boolean;
  error: string | null;
  reload: () => Promise<void>;
  createNewCliente: (input: ClienteFormInput) => Promise<ClienteAdmin>;
  editCliente: (clienteId: string, input: ClienteFormInput) => Promise<ClienteAdmin>;
  dismissAlertaPrecio: (historialId: string) => Promise<void>;
}

/**
 * Extrae un mensaje legible de un error lanzado por la capa de servicios.
 */
function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

/**
 * Hook de estado para la cartera de clientes. Maneja búsqueda con
 * debounce, filtros, alertas de precios modificados en calle y alta/edición.
 */
export function useClientes(): UseClientesResult {
  const [clientes, setClientes] = useState<ClienteAdmin[]>([]);
  const [alertasPrecio, setAlertasPrecio] = useState<HistorialPrecioItem[]>([]);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [condicionVenta, setCondicionVenta] = useState<CondicionVenta | 'todas'>(
    'todas',
  );
  const [soloConDeuda, setSoloConDeuda] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    const timerId = setTimeout(() => {
      setDebouncedSearch(search);
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      clearTimeout(timerId);
    };
  }, [search]);

  const loadData = useCallback(async () => {
    const currentRequestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);

    try {
      const [clientesList, alertasList] = await Promise.all([
        listClientes({
          search: debouncedSearch,
          condicionVenta,
          soloConDeuda,
        }),
        listAlertasCambioPrecio(true).catch(() => [] as HistorialPrecioItem[]),
      ]);

      if (requestIdRef.current !== currentRequestId) {
        return;
      }

      setClientes(clientesList);
      setAlertasPrecio(alertasList);
    } catch (err) {
      if (requestIdRef.current !== currentRequestId) {
        return;
      }
      setError(getErrorMessage(err, 'No se pudo cargar la cartera de clientes.'));
    } finally {
      if (requestIdRef.current === currentRequestId) {
        setLoading(false);
      }
    }
  }, [debouncedSearch, condicionVenta, soloConDeuda]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const createNewCliente = useCallback(
    async (input: ClienteFormInput): Promise<ClienteAdmin> => {
      setSaving(true);
      try {
        const created = await createCliente(input);
        await loadData();
        return created;
      } finally {
        setSaving(false);
      }
    },
    [loadData],
  );

  const editCliente = useCallback(
    async (clienteId: string, input: ClienteFormInput): Promise<ClienteAdmin> => {
      setSaving(true);
      try {
        const updated = await updateCliente(clienteId, input);
        await loadData();
        return updated;
      } finally {
        setSaving(false);
      }
    },
    [loadData],
  );

  const dismissAlertaPrecio = useCallback(
    async (historialId: string): Promise<void> => {
      await marcarAlertaPrecioRevisada(historialId);
      setAlertasPrecio((prev) => prev.filter((item) => item.id !== historialId));
    },
    [],
  );

  return {
    clientes,
    alertasPrecio,
    search,
    setSearch,
    condicionVenta,
    setCondicionVenta,
    soloConDeuda,
    setSoloConDeuda,
    loading,
    saving,
    error,
    reload: loadData,
    createNewCliente,
    editCliente,
    dismissAlertaPrecio,
  };
}
