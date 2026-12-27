import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { ProvaDB } from '../src/core/db';
import { dump, inMemory } from '../src/core/memory';
import { archive, integrity, saveSetting } from '../src/core/store';
import { canUndo, create, discard, exists, remove, unlock, weak } from '../src/core/vault';
import { readWorkbook } from '../src/core/xlsx';
import { load } from '../src/ui/useData';

const P = 'una frase inventata 7', V = 'cassa-prova', D = 'chiaro-prova';
const seed = async () => { const db = new ProvaDB(D); const b = new Uint8Array(readFileSync('test/tmp/grande.xlsx')); await archive(db, 'intesa-conto', 'x.xlsx', b, readWorkbook(b)); await saveSetting(db, 'chiave', 'SEGRETO123'); await saveSetting(db, 'nota', 'esercente riservato'); return db; };
const raw = async () => { const d = await new Dexie(V).open(); const out: string[] = []; for (const t of d.tables) for (const r of await t.toArray()) out.push(Object.values(r as object).map((x) => (x instanceof Uint8Array ? Buffer.from(x).toString('latin1') : String(x))).join(' ')); d.close(); return out.join('\n'); };
afterEach(async () => { await Dexie.delete(V); await Dexie.delete(D); });
describe('cassaforte', () => {
  it('cifra, si riapre identica e cancella il leggibile solo dopo il primo sblocco', async () => {
    const db = await seed(); const before = await dump(db); const total = (await load(db)).items.length; await create(db, P, V); db.close(); expect(await canUndo(V, D)).toBe(true); expect(await Dexie.exists(D)).toBe(true);
    const seen = await raw(); for (const w of ['SEGRETO123', 'riservato', 'Mercato', 'rawRows', 'Intesa']) expect(seen.includes(w), w).toBe(false);
    const o = await unlock(P, V, D); expect(await dump(o.db)).toEqual(before); expect((await load(o.db)).items.length).toBe(total); expect((await integrity(o.db)).intact).toBe(true); expect(await Dexie.exists(D)).toBe(false); expect(await canUndo(V, D)).toBe(false); o.keeper.close();
  });
  it('codice sbagliato: non apre e non tocca nulla', async () => { const db = await seed(); await create(db, P, V); db.close(); await expect(unlock(P + 'x', V, D)).rejects.toThrow('CODICE_SBAGLIATO'); expect(await Dexie.exists(D)).toBe(true); expect(await canUndo(V, D)).toBe(true); await discard(V); expect(await exists(V)).toBe(false); expect((await load(new ProvaDB(D))).items.length).toBeGreaterThan(300); });
  it('ogni modifica finisce cifrata, con la copia precedente se l’ultima si rovina', async () => {
    const db = await seed(); await create(db, P, V); db.close(); const o = await unlock(P, V, D); await saveSetting(o.db, 'riserva', 5); await Promise.all([1, 2, 3, 4].map((k) => saveSetting(o.db, 'k' + k, k))); await o.keeper.flush(); o.keeper.close(); const again = await unlock(P, V, D); const s = (await load(again.db)).settings; expect([s.get('riserva'), s.get('k4')]).toEqual([5, 4]); await saveSetting(again.db, 'ultima', 1); await again.keeper.flush(); again.keeper.close();
    const d = await new Dexie(V).open(); const t = d.table('boxes'); const b = await t.get('corrente'); b.data[40] ^= 1; await t.put(b); d.close(); const old = await unlock(P, V, D); expect(old.older).toBe(true); const z = (await load(old.db)).settings; expect([z.get('riserva'), z.get('ultima')]).toEqual([5, undefined]); old.keeper.close();
  });
  it('si toglie il codice senza perdite', async () => { const db = await seed(); await create(db, P, V); db.close(); const o = await unlock(P, V, D); await saveSetting(o.db, 'riserva', 4); await o.keeper.flush(); const now = await dump(o.db); await remove(o, V, D); expect(await exists(V)).toBe(false); const p = new ProvaDB(D); expect(await dump(p)).toEqual(now); p.close(); });
  it('aggiornamento di versione dentro la cassaforte', async () => { const old = await inMemory({ schema: 3, tables: { balances: [{ account: 'Conto 1', cents: 100, date: '2026-01-01', at: '' }] } }); expect(old.verno).toBe(5); expect(await old.statements.count()).toBe(1); expect(await old.categories.count()).toBeGreaterThan(5); await expect(inMemory({ schema: 99, tables: {} })).rejects.toThrow('BACKUP_PIU_RECENTE'); });
  it('codici deboli rifiutati', () => { expect(weak('123456')).toBeTruthy(); expect(weak('aaaaaaaaaaaaaa')).toBeTruthy(); expect(weak(P)).toBeNull(); });
});
