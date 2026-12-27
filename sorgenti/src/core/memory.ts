import { IDBFactory as FDBFactory, IDBKeyRange as FDBKeyRange } from 'fake-indexeddb';
import type { Table } from 'dexie';
import { ProvaDB } from './db';

/**
 * Archivio che vive solo nella memoria dell'app: stesso codice dell'archivio normale, ma nulla finisce sul telefono. Serve quando i dati sono
 * cifrati e per provare un ripristino senza toccare quelli veri.
 */
function quick() { // Safari non ha un modo rapido di mettere in coda un lavoro: setTimeout aspetterebbe 4 ms per ogni riga.
  const g = globalThis as { setImmediate?: (f: () => void) => void }; if (g.setImmediate) return; const c = new MessageChannel(); const q: (() => void)[] = []; c.port1.onmessage = () => q.shift()?.(); g.setImmediate = (f) => { q.push(f); c.port2.postMessage(0); };
}
export type Dump = { schema: number; tables: Record<string, unknown[]> };
export async function dump(db: ProvaDB): Promise<Dump> {
  const t = db.tables; const l = await db.transaction('r', t, () => Promise.all(t.map((x) => x.toArray()))); return { schema: db.verno, tables: Object.fromEntries(t.map((x, i) => [x.name, l[i] as unknown[]])) };
}
/** Riempie un archivio vuoto. Se le righe non tornano, errore: meglio fermarsi che continuare con dati a meta'. */
export async function fill(db: ProvaDB, d: Dump) {
  await db.transaction('rw', db.tables, async () => { for (const t of db.tables as Table[]) { const rows = d.tables[t.name] ?? []; await t.clear(); await t.bulkAdd(rows); if ((await t.count()) !== rows.length) throw new Error('RIPRISTINO_INCOMPLETO'); } });
  const lost = Object.keys(d.tables).filter((n) => d.tables[n].length && !db.tables.some((t) => t.name === n)); if (lost.length) throw new Error('BACKUP_PIU_RECENTE');
}
export async function inMemory(d?: Dump, before?: (db: ProvaDB) => void): Promise<ProvaDB> {
  quick(); const where = { indexedDB: new FDBFactory() as unknown as IDBFactory, IDBKeyRange: FDBKeyRange as unknown as typeof IDBKeyRange };
  // Dati di una versione precedente: si riempie quella e poi si apre la nuova, cosi' valgono le stesse migrazioni dell'archivio normale.
  if (d && d.schema < __SCHEMA__) { const old = new ProvaDB('memoria', d.schema, where); await old.open(); await fill(old, d); old.close(); const db = new ProvaDB('memoria', __SCHEMA__, where); before?.(db); await db.open(); return db; }
  if (d && d.schema > __SCHEMA__) throw new Error('BACKUP_PIU_RECENTE'); const db = new ProvaDB('memoria', __SCHEMA__, where); before?.(db); await db.open(); if (d) await fill(db, d); return db;
}
