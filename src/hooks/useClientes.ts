import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createCliente,
  listAlertasCambioPrecio,
  listClientes,
  marcarAlertaPrecioRevisada,
  updateCliente,
} from '@/services';
import type {
  ClienteAdmin,
  ClienteFormInput,
  CondicionVenta,
  HistorialPrecioItem,
} from '@/types/clientes';

const SEARCH_DEBOUNCE_MS = 300;
const PAGE_SIZE = 50;

export interface UseClientesResult {
  clientes: ClienteAdmin[];
  alertasPrecio: HistorialPrecioItem[];
  search: string;
  setSearch: (value: string) => void;
  condicionVenta: CondicionVenta | 'todas';
  setCondicionVenta: (value: CondicionVenta | 'todas') => void;
  soloConDeuda: boolean;
  setSoloConDeuda: (value: boolean) => void;
  page: number;
  hasMore: boolean;
  nextPage: () => void;
  prevPage: () => void;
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
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);
  const alertasRequestIdRef = useRef(0);

  useEffect(() => {
    if (search === debouncedSearch) {
      return;
    }

    const timerId = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(0);
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      clearTimeout(timerId);
    };
  }, [search, debouncedSearch]);

  const handleSetCondicionVenta = useCallback(
    (value: CondicionVenta | 'todas') => {
      setCondicionVenta(value);
      setPage(0);
    },
    [],
  );

  const handleSetSoloConDeuda = useCallback((value: boolean) => {
    setSoloConDeuda(value);
    setPage(0);
  }, []);

  const loadAlertas = useCallback(async () => {
    const currentRequestId = ++alertasRequestIdRef.current;
    const alertasList = await listAlertasCambioPrecio(true).catch(
      () => [] as HistorialPrecioItem[],
    );

    if (alertasRequestIdRef.current !== currentRequestId) {
      return;
    }

    setAlertasPrecio(alertasList);
  }, []);

  const loadClientes = useCallback(async () => {
    const currentRequestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);

    try {
      const rows = await listClientes({
        search: debouncedSearch,
        condicionVenta,
        soloConDeuda,
        limit: PAGE_SIZE + 1,
        offset: page * PAGE_SIZE,
      });

      if (requestIdRef.current !== currentRequestId) {
        return;
      }

      const nextHasMore = rows.length > PAGE_SIZE;
      setHasMore(nextHasMore);
      setClientes(nextHasMore ? rows.slice(0, PAGE_SIZE) : rows);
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
  }, [debouncedSearch, condicionVenta, soloConDeuda, page]);

  useEffect(() => {
    void loadAlertas();
  }, [loadAlertas]);

  useEffect(() => {
    void loadClientes();
  }, [loadClientes]);

  const reload = useCallback(async () => {
    await Promise.all([loadClientes(), loadAlertas()]);
  }, [loadClientes, loadAlertas]);

  const nextPage = useCallback(() => {
    if (hasMore && !loading) {
      setPage((prev) => prev + 1);
    }
  }, [hasMore, loading]);

  const prevPage = useCallback(() => {
    if (page > 0 && !loading) {
      setPage((prev) => Math.max(0, prev - 1));
    }
  }, [page, loading]);

  const createNewCliente = useCallback(
    async (input: ClienteFormInput): Promise<ClienteAdmin> => {
      setSaving(true);
      try {
        const created = await createCliente(input);
        await loadClientes();
        return created;
      } finally {
        setSaving(false);
      }
    },
    [loadClientes],
  );

  const editCliente = useCallback(
    async (clienteId: string, input: ClienteFormInput): Promise<ClienteAdmin> => {
      setSaving(true);
      try {
        const updated = await updateCliente(clienteId, input);
        await loadClientes();
        return updated;
      } finally {
        setSaving(false);
      }
    },
    [loadClientes],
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
    setCondicionVenta: handleSetCondicionVenta,
    soloConDeuda,
    setSoloConDeuda: handleSetSoloConDeuda,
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
  };
}
