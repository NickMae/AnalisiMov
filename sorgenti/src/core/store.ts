import { DEFAULTS, type Category, type Override } from './categories';
import type { Composition } from './composition';
import type { Op } from './engine';
import type { Instrument } from './invest';
import type { Goal, Holding, ImportRec, ProvaDB, RawRow, Slot, Snapshot } from './db';
import { sha256 } from './hash';
import type { Workbook } from './xlsx';

/** Tabelle con dati dell'utente. Le diagnostiche (avvii, esiti) restano fuori dal backup. */
export const DATA = ['imports', 'rawRows', 'balances', 'decisions', 'snapshots', 'categories', 'rules', 'overrides', 'statements', 'instruments', 'ops', 'compositions', 'goals', 'finAccounts', 'settings'] as const;
export const dataTables = (db: ProvaDB) => db.tables.filter((t) => (DATA as readonly string[]).includes(t.name));

const byKey = (a: RawRow, b: RawRow) => a.importId - b.importId || (a.sheet < b.sheet ? -1 : a.sheet > b.sheet ? 1 : a.row - b.row);
/** Impronta delle righe originali, indipendente dall'id assegnato dal database. */
export const hashRows = (rows: RawRow[]) => sha256(JSON.stringify([...rows].sort(byKey).map((r) => [r.sheet, r.row, r.cells.map((c) => [c.c, c.t, c.v])])));
export const hashSnapshot = (s: Pick<Snapshot, 'date' | 'images' | 'holdings' | 'total' | 'account'>) => sha256(JSON.stringify([s.date, s.images, s.holdings.map((h) => [h.name, h.qty, h.gainCents, h.pct, h.edited, h.pmc ?? null, h.costCents ?? null, h.valueCents ?? null, h.type ?? null]), s.total ? [s.total.valueCents, s.total.gainCents] : null, ...(s.account ? [s.account] : [])]));

export async function setExpected(db: ProvaDB) {
  const counts: Record<string, number> = {};
  for (const t of dataTables(db)) counts[t.name] = await t.count();
  await db.meta.bulkPut([{ key: 'righeAttese', value: counts.rawRows }, { key: 'conteggi', value: counts }]);
}
/** Ogni scrittura aggiorna dati e conteggi attesi nella stessa transazione. */
export const write = <T,>(db: ProvaDB, f: () => Promise<T>) => db.transaction('rw', [...dataTables(db), db.meta], async () => { const r = await f(); await setExpected(db); return r; });

export async function archive(db: ProvaDB, slot: Slot, fileName: string, bytes: Uint8Array, wb: Workbook, account?: string): Promise<number> {
  const digest = await sha256(bytes);
  const rows: RawRow[] = wb.sheets.flatMap((s) => s.rows.map((r) => ({ importId: 0, sheet: s.name, row: r.row, cells: r.cells })));
  if (!rows.length) throw new Error('FILE_VUOTO');
  const rowsHash = await hashRows(rows);
  return write(db, async () => {
    if (await db.imports.where('sha256').equals(digest).count()) throw new Error('GIA_IMPORTATO');
    const id = (await db.imports.add({ slot, fileName, sha256: digest, importedAt: new Date().toISOString(), rowCount: rows.length, rowsHash, date1904: wb.date1904, ...(account ? { account } : {}) } as ImportRec)) as number;
    await db.rawRows.bulkAdd(rows.map((r) => ({ ...r, importId: id })));
    return id;
  });
}
export const removeImport = (db: ProvaDB, id: number) => write(db, async () => { await db.rawRows.where('importId').equals(id).delete(); await db.imports.delete(id); });
export async function saveSnapshot(db: ProvaDB, date: string, images: string[], holdings: Holding[], total?: Snapshot['total'], account?: string) {
  const data = { date, images, holdings, ...(total ? { total } : {}), ...(account ? { account } : {}) };
  const hash = await hashSnapshot(data);
  return write(db, () => db.snapshots.add({ ...data, at: new Date().toISOString(), hash } as Snapshot));
}
/** Corregge il conto di una fotografia assegnata a quello sbagliato. `account` assente: il primo conto. */
export async function moveSnapshot(db: ProvaDB, id: number, account?: string) {
  const s = await db.snapshots.get(id); if (!s) return;
  const next: Snapshot = { ...s }; if (account) next.account = account; else delete next.account;
  next.hash = await hashSnapshot(next); await write(db, () => db.snapshots.put(next));
}
export const removeSnapshot = (db: ProvaDB, id: number) => write(db, () => db.snapshots.delete(id));
/** Il saldo piu' recente guida i calcoli; tutti restano nello storico. `computed`: quanto prevedeva l'app per quella data. */
export const setBalance = (db: ProvaDB, account: string, cents: number, date: string, computed: number | null = null) => write(db, async () => {
  const at = new Date().toISOString(); const cur = await db.balances.get(account);
  if (!cur || date >= cur.date) await db.balances.put({ account, cents, date, at });
  if (db.verno >= 5) { await db.statements.where('account').equals(account).filter((s) => s.date === date).delete(); await db.statements.add({ account, cents, date, at, computed } as never); }
});
const merge = <T extends object>(a: T | undefined, b: T): T => { const o = { ...a, ...b } as Record<string, unknown>; for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k]; return o as T; };
export const saveOverride = (db: ProvaDB, o: Override) => write(db, async () => { await db.overrides.put(merge(await db.overrides.get(o.key), o)); });
export const saveRule = (db: ProvaDB, key: string, cat: string | null, clear: string[] = []) => write(db, async () => { if (cat) await db.rules.put({ key, cat, at: new Date().toISOString() }); else await db.rules.delete(key); for (const k of clear) { const o = await db.overrides.get(k); if (o?.cat) { delete o.cat; await db.overrides.put(o); } } });
export const saveCategory = (db: ProvaDB, c: Category) => write(db, () => db.categories.put(c));
export const removeCategory = (db: ProvaDB, id: string) => write(db, async () => { await db.categories.delete(id); await db.rules.filter((r) => r.cat === id).delete(); });
export const saveInstrument = (db: ProvaDB, i: Instrument) => write(db, async () => { await db.instruments.put(merge(await db.instruments.get(i.name), i)); });
export const saveOp = (db: ProvaDB, o: Omit<Op, 'id'>) => write(db, () => db.ops.add(o as Op));
export const saveComposition = (db: ProvaDB, c: Omit<Composition, 'id'>) => write(db, async () => { await db.compositions.where('holding').equals(c.holding).delete(); await db.compositions.add(c as Composition); });
export const saveGoal = (db: ProvaDB, g: Omit<Goal, 'id'> & { id?: number }) => write(db, () => db.goals.put(g as Goal));
export const saveSetting = (db: ProvaDB, key: string, value: unknown) => write(db, () => db.settings.put({ key, value }));
/** Riporta i consigli allo stato iniziale. I dati importati non cambiano; `titles` toglie anche pesi, risposte e motivi scritti sui titoli, non ISIN, classe e TER. */
export const resetAdvice = (db: ProvaDB, keys: string[], titles: boolean) => write(db, async () => {
  await db.settings.bulkDelete(keys);
  if (titles) for (const i of await db.instruments.toArray()) { const { target: _t, again: _a, why: _w, ...rest } = i; await db.instruments.put(rest); }
});
/** Valore di un fondo Intesa: fotografia con un solo titolo e saldo uguale, nella stessa transazione. */
export async function saveFund(db: ProvaDB, id: string, name: string, v: { value: number; gain: number; qty: string; date: string }) {
  const pct = ((v.gain / (v.value - v.gain)) * 100).toFixed(2).replace('.', ','); const data = { date: v.date, images: [], holdings: [{ name, qty: v.qty, gainCents: v.gain, pct, edited: true, valueCents: v.value, costCents: v.value - v.gain, type: 'Fondo' }], total: { valueCents: v.value, gainCents: v.gain }, account: id };
  const hash = await hashSnapshot(data); await write(db, async () => {
    const at = new Date().toISOString(); await db.finAccounts.put({ id, name }); await db.snapshots.filter((s) => s.account === id && s.date === v.date).delete(); await db.snapshots.add({ ...data, at, hash } as unknown as Snapshot);
    await db.balances.put({ account: id, cents: v.value, date: v.date, at }); await db.statements.where('account').equals(id).filter((s) => s.date === v.date).delete(); await db.statements.add({ account: id, cents: v.value, date: v.date, at, computed: null } as never);
  });
}
export const saveFinAccount = (db: ProvaDB, id: string, name: string) => write(db, () => db.finAccounts.put({ id, name }));
/** Elimina un conto Fineco aggiunto, con i suoi saldi e le sue fotografie. */
export const removeFinAccount = (db: ProvaDB, id: string) => write(db, async () => {
  await db.finAccounts.delete(id);
  for (const k of [id, id + '|pensione']) { await db.balances.delete(k); await db.statements.where('account').equals(k).delete(); }
  await db.snapshots.filter((s) => s.account === id).delete();
  for (const i of await db.imports.filter((x) => x.account === id).toArray()) { await db.rawRows.where('importId').equals(i.id).delete(); await db.imports.delete(i.id); }
});
export const drop = (db: ProvaDB, t: 'ops' | 'goals' | 'compositions', id: number) => write(db, () => db.table(t).delete(id));
export const decide = (db: ProvaDB, key: string, yes: boolean | null) => write(db, async () => { if (yes === null) await db.decisions.delete(key); else await db.decisions.put({ key, yes, at: new Date().toISOString() }); });
export const wipe = (db: ProvaDB) => write(db, async () => { for (const t of dataTables(db)) await t.clear(); if (db.verno >= 5) await db.categories.bulkPut(DEFAULTS); });

/** Ricalcola conteggi e impronte di tutti i dati. */
export async function integrity(db: ProvaDB) {
  const d = await db.transaction('r', [...dataTables(db), db.meta], async () => ({
    imports: await db.imports.toArray(), rows: await db.rawRows.toArray(), snaps: db.verno >= 3 ? await db.snapshots.toArray() : [],
    counts: Object.fromEntries(await Promise.all(dataTables(db).map(async (t) => [t.name, await t.count()] as const))),
    expected: ((await db.meta.get('righeAttese'))?.value as number | undefined) ?? 0,
    known: (await db.meta.get('conteggi'))?.value as Record<string, number> | undefined,
  }));
  let intact = d.rows.length === d.expected;
  for (const [k, n] of Object.entries(d.known ?? {})) if (d.counts[k] !== n) intact = false;
  for (const i of d.imports) {
    const own = d.rows.filter((r) => r.importId === i.id);
    if (own.length !== i.rowCount || (await hashRows(own)) !== i.rowsHash) intact = false;
  }
  for (const s of d.snaps) if ((await hashSnapshot(s)) !== s.hash) intact = false;
  return { imports: d.imports.length + d.snaps.length, rows: d.rows.length + d.snaps.reduce((a, s) => a + s.holdings.length, 0), expected: d.expected, intact };
}
