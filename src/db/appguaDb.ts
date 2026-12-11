import Dexie, { type EntityTable } from 'dexie';
import type {
  ClienteLocalRecord,
  OutboxRecord,
  ParadaHojaRutaRecord,
  ProductoLocalRecord,
  RepartoActivoRecord,
  StockCamionRecord,
  SyncMetaRecord,
} from '@/db/schema';

/**
 * Base de datos local IndexedDB de AppGua para operación 100% offline-first.
 */
export class AppGuaDatabase extends Dexie {
  repartoActivo!: EntityTable<RepartoActivoRecord, 'id'>;
  hojaRuta!: EntityTable<ParadaHojaRutaRecord, 'id'>;
  clientes!: EntityTable<ClienteLocalRecord, 'id'>;
  productos!: EntityTable<ProductoLocalRecord, 'id'>;
  stockCamion!: EntityTable<StockCamionRecord, 'productoId'>;
  outbox!: EntityTable<OutboxRecord, 'id'>;
  syncMeta!: EntityTable<SyncMetaRecord, 'key'>;

  constructor() {
    super('AppGuaDB');

    this.version(1).stores({
      repartoActivo: 'id, fecha, repartidorId, estado',
      hojaRuta: 'id, repartoId, [repartoId+orden], clienteId, estado',
      clientes: 'id, nombre',
      productos: 'id, categoria, activo',
      stockCamion: 'productoId, repartoId',
      outbox:
        '++id, &idempotencyKey, repartoId, status, createdAt, nextRetryAt, [status+createdAt]',
      syncMeta: 'key',
    });
  }
}

export const db = new AppGuaDatabase();

/**
 * Limpia las tablas operativas de la jornada preservando `outbox` y `syncMeta`
 * para no perder transacciones pendientes de sincronización.
 */
export async function clearOperationalData(): Promise<void> {
  await db.transaction(
    'rw',
    [db.repartoActivo, db.hojaRuta, db.clientes, db.productos, db.stockCamion],
    async () => {
      await Promise.all([
        db.repartoActivo.clear(),
        db.hojaRuta.clear(),
        db.clientes.clear(),
        db.productos.clear(),
        db.stockCamion.clear(),
      ]);
    },
  );
}

/**
 * Limpia por completo todas las tablas locales de IndexedDB, incluyendo `outbox` y `syncMeta`.
 */
export async function clearAllLocalData(): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.repartoActivo,
      db.hojaRuta,
      db.clientes,
      db.productos,
      db.stockCamion,
      db.outbox,
      db.syncMeta,
    ],
    async () => {
      await Promise.all([
        db.repartoActivo.clear(),
        db.hojaRuta.clear(),
        db.clientes.clear(),
        db.productos.clear(),
        db.stockCamion.clear(),
        db.outbox.clear(),
        db.syncMeta.clear(),
      ]);
    },
  );
}
