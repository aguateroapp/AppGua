import type { Table } from 'dexie';
import { db } from '@/db/appguaDb';
import type { OutboxEventType, OutboxPayload, OutboxRecord } from '@/db/schema';

export interface EnqueueOutboxInput {
  repartoId: string;
  type: OutboxEventType;
  payload: OutboxPayload;
  idempotencyKey?: string;
}

export interface OutboxSummary {
  pending: number;
  syncing: number;
  error: number;
  totalUnsynced: number;
}

/**
 * Genera una clave de idempotencia UUID v4 por operación offline.
 */
export function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    // Ajusta bits de versión (v4) y variante RFC 4122
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;

    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  throw new Error('Web Crypto API no disponible para generar idempotency_key UUID.');
}

/**
 * Inserta un evento pendiente en la tabla `outbox`.
 */
export async function enqueueOutboxEvent(
  input: EnqueueOutboxInput,
): Promise<OutboxRecord> {
  const now = new Date().toISOString();
  const record: OutboxRecord = {
    idempotencyKey: input.idempotencyKey ?? generateIdempotencyKey(),
    repartoId: input.repartoId,
    type: input.type,
    payload: input.payload,
    status: 'pending',
    retryCount: 0,
    lastError: null,
    createdAt: now,
    updatedAt: now,
    nextRetryAt: null,
  };

  const id = await db.outbox.add(record);
  return { ...record, id };
}

/**
 * Ejecuta una mutación local en IndexedDB y el encolado en `outbox`
 * dentro de una única transacción atómica de Dexie.
 */
export async function enqueueWithLocalMutation<T>(
  tables: Table[],
  localMutation: () => Promise<T>,
  outboxInput: EnqueueOutboxInput,
): Promise<{ result: T; outboxRecord: OutboxRecord }> {
  const uniqueTables = Array.from(new Set<Table>([...tables, db.outbox]));

  return db.transaction('rw', uniqueTables, async () => {
    const result = await localMutation();
    const outboxRecord = await enqueueOutboxEvent(outboxInput);
    return { result, outboxRecord };
  });
}

/**
 * Obtiene en orden FIFO los eventos `pending` listos para sincronizar.
 */
export async function getPendingOutboxEvents(
  nowIso: string = new Date().toISOString(),
): Promise<OutboxRecord[]> {
  const pending = await db.outbox
    .where('status')
    .equals('pending')
    .sortBy('createdAt');

  return pending.filter(
    (item) => item.nextRetryAt === null || item.nextRetryAt <= nowIso,
  );
}

/**
 * Devuelve conteos agregados del estado actual de la cola Outbox.
 */
export async function getOutboxSummary(): Promise<OutboxSummary> {
  const [pending, syncing, error] = await Promise.all([
    db.outbox.where('status').equals('pending').count(),
    db.outbox.where('status').equals('syncing').count(),
    db.outbox.where('status').equals('error').count(),
  ]);

  return {
    pending,
    syncing,
    error,
    totalUnsynced: pending + syncing + error,
  };
}

/**
 * Marca un evento como en curso de sincronización.
 */
export async function markOutboxSyncing(id: number): Promise<void> {
  await db.outbox.update(id, {
    status: 'syncing',
    updatedAt: new Date().toISOString(),
  });
}

/**
 * Marca un evento como sincronizado correctamente.
 */
export async function markOutboxSynced(id: number): Promise<void> {
  await db.outbox.update(id, {
    status: 'synced',
    lastError: null,
    nextRetryAt: null,
    updatedAt: new Date().toISOString(),
  });
}

/**
 * Programa un reintento futuro tras un fallo transitorio de red o servidor.
 */
export async function markOutboxRetry(
  id: number,
  errorMessage: string,
  nextRetryAt: string,
): Promise<void> {
  await db.transaction('rw', db.outbox, async () => {
    const existing = await db.outbox.get(id);
    if (!existing) {
      return;
    }

    await db.outbox.update(id, {
      status: 'pending',
      retryCount: existing.retryCount + 1,
      lastError: errorMessage,
      nextRetryAt,
      updatedAt: new Date().toISOString(),
    });
  });
}

/**
 * Marca un evento con error permanente/de negocio para revisión o reintento manual.
 */
export async function markOutboxError(
  id: number,
  errorMessage: string,
): Promise<void> {
  await db.transaction('rw', db.outbox, async () => {
    const existing = await db.outbox.get(id);
    if (!existing) {
      return;
    }

    await db.outbox.update(id, {
      status: 'error',
      retryCount: existing.retryCount + 1,
      lastError: errorMessage,
      nextRetryAt: null,
      updatedAt: new Date().toISOString(),
    });
  });
}

/**
 * Elimina de IndexedDB los eventos ya sincronizados.
 */
export async function pruneSyncedOutbox(): Promise<number> {
  return db.outbox.where('status').equals('synced').delete();
}
