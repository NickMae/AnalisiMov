import Dexie, { type EntityTable } from 'dexie';
import { gunzipSync, gzipSync, strFromU8, strToU8 } from 'fflate';
import { ProvaDB } from './db';
import { sha256 } from './hash';
import { dump, fill, inMemory, type Dump } from './memory';

/** Cassaforte: un unico blocco cifrato al posto delle tabelle leggibili. La chiave nasce dal codice e vive solo in memoria. */
export const NAME = 'analisimov-cassaforte', ITER = 600_000, MIN = 12;
interface Box { id: 'corrente' | 'precedente'; iv: Uint8Array; data: Uint8Array; at: string }
interface Info { id: 'testa'; v: 1; salt: Uint8Array; iter: number; iv: Uint8Array; check: Uint8Array; /** Data del primo sblocco riuscito: solo da li' le tabelle leggibili si cancellano. */ proven?: string }
class VaultDB extends Dexie { boxes!: EntityTable<Box, 'id'>; info!: EntityTable<Info, 'id'>; constructor(name = NAME) { super(name); this.version(1).stores({ boxes: 'id', info: 'id' }); } }
const SIGN = strToU8('analisimov'); const bytes = (n: number) => crypto.getRandomValues(new Uint8Array(n)); const B = (u: Uint8Array) => u as BufferSource;
async function derive(phrase: string, salt: Uint8Array, iter: number) {
  const base = await crypto.subtle.importKey('raw', B(strToU8(phrase.normalize('NFC'))), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: B(salt), iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
const enc = async (k: CryptoKey, iv: Uint8Array, x: Uint8Array) => new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: B(iv) }, k, B(x)));
const dec = async (k: CryptoKey, iv: Uint8Array, x: Uint8Array) => new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: B(iv) }, k, B(x)));
const pack = (d: Dump) => gzipSync(strToU8(JSON.stringify(d)), { level: 4 }); const unpack = (u: Uint8Array): Dump => JSON.parse(strFromU8(gunzipSync(u)));
export const weak = (p: string) => (p.normalize('NFC').length < MIN ? `Servono almeno ${MIN} caratteri: meglio una frase` : new Set(p).size < 5 ? 'Troppo facile da indovinare: usa più caratteri diversi' : null);
export const exists = (name = NAME) => Dexie.exists(name);

/** Tiene la cassaforte aggiornata: ogni modifica completata viene cifrata e scritta, conservando la copia precedente. */
export class Keeper {
  private armed = false; private want = false; private run: Promise<void> | null = null; private failed: unknown = null;
  constructor(private box: VaultDB, private key: CryptoKey) {}
  /** Va chiamato prima di aprire l'archivio: ascolta la fine di ogni scrittura. */
  watch(db: ProvaDB) {
    db.use({ stack: 'dbcore', name: 'cassaforte', create: (down) => ({ ...down, transaction: (stores, mode, o) => { const tx = down.transaction(stores, mode, o); if (mode === 'readwrite') (tx as unknown as EventTarget).addEventListener('complete', () => { if (this.armed) this.touch(db); }); return tx; } }) });
  }
  arm() { this.armed = true; }
  private touch(db: ProvaDB) { this.want = true; this.run ??= (async () => { try { while (this.want) { this.want = false; await this.save(await dump(db)); } this.failed = null; } catch (e) { this.failed = e; } finally { this.run = null; } })(); }
  async save(d: Dump) { const iv = bytes(12); const data = await enc(this.key, iv, pack(d)); await this.box.transaction('rw', this.box.boxes, async () => { const old = await this.box.boxes.get('corrente'); if (old) await this.box.boxes.put({ ...old, id: 'precedente' }); await this.box.boxes.put({ id: 'corrente', iv, data, at: new Date().toISOString() }); }); }
  /** Aspetta che tutto sia scritto. Se una scrittura e' fallita lo dice: nessuna modifica si perde in silenzio. */
  async flush() { while (this.run) await this.run; if (this.failed) { const e = this.failed; throw e; } }
  close() { this.box.close(); }
}
/** Crea la cassaforte e la rilegge con il codice appena scritto. Le tabelle leggibili restano finche' il primo sblocco non riesce. */
export async function create(db: ProvaDB, phrase: string, name = NAME) {
  const bad = weak(phrase); if (bad) throw new Error('CODICE_DEBOLE'); await Dexie.delete(name); const box = new VaultDB(name);
  try {
    const salt = bytes(16), iv = bytes(12); const key = await derive(phrase, salt, ITER); await box.info.put({ id: 'testa', v: 1, salt, iter: ITER, iv, check: await enc(key, iv, SIGN) }); const d = await dump(db); await new Keeper(box, key).save(d);
    const back = await read(box, phrase); if ((await sha256(JSON.stringify(back.dump))) !== (await sha256(JSON.stringify(d)))) throw new Error('CASSAFORTE_DIVERSA');
  } catch (e) { box.close(); await Dexie.delete(name); throw e; } box.close();
}
async function read(box: VaultDB, phrase: string): Promise<{ dump: Dump; key: CryptoKey; older: boolean; info: Info }> {
  const info = await box.info.get('testa'); if (!info) throw new Error('CASSAFORTE_ROTTA'); const key = await derive(phrase, info.salt, info.iter); try { await dec(key, info.iv, info.check); } catch { throw new Error('CODICE_SBAGLIATO'); }
  for (const id of ['corrente', 'precedente'] as const) { const b = await box.boxes.get(id); if (b) try { return { dump: unpack(await dec(key, b.iv, b.data)), key, older: id === 'precedente', info }; } catch { /* si prova la copia precedente */ } } throw new Error('CASSAFORTE_ROTTA');
}
export interface Opened { db: ProvaDB; keeper: Keeper; older: boolean }
export async function unlock(phrase: string, name = NAME, plain = 'finanze-prova'): Promise<Opened> {
  const box = new VaultDB(name);
  try {
    const { dump: d, key, older, info } = await read(box, phrase); const keeper = new Keeper(box, key); const db = await inMemory(d, (x) => keeper.watch(x)); keeper.arm();
    // Primo sblocco riuscito: la prova che il codice funziona e' fatta, le tabelle leggibili non servono piu'.
    if (!info.proven || (await Dexie.exists(plain))) { await Dexie.delete(plain); await box.info.put({ ...info, proven: info.proven ?? new Date().toISOString() }); } return { db, keeper, older };
  } catch (e) { box.close(); throw e; }
}
/** Vero se la cassaforte e' stata creata ma mai riaperta: si puo' ancora tornare indietro senza codice. */
export async function canUndo(name = NAME, plain = 'finanze-prova') { const box = new VaultDB(name); try { return !(await box.info.get('testa'))?.proven && (await Dexie.exists(plain)); } finally { box.close(); } }
export const discard = (name = NAME) => Dexie.delete(name);
/** Toglie il codice: riscrive le tabelle leggibili, le confronta e solo dopo elimina la cassaforte. */
export async function remove(o: { db: ProvaDB; keeper: Keeper }, name = NAME, plain = 'finanze-prova') {
  await o.keeper.flush(); const d = await dump(o.db); await Dexie.delete(plain); const p = new ProvaDB(plain); try { await p.open(); await fill(p, d); if ((await sha256(JSON.stringify(await dump(p)))) !== (await sha256(JSON.stringify(d)))) throw new Error('CASSAFORTE_DIVERSA'); } catch (e) { p.close(); await Dexie.delete(plain); throw e; } p.close(); o.keeper.close(); await Dexie.delete(name);
}
