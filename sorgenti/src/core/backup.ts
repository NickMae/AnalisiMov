import { gunzipSync, gzipSync, strFromU8, strToU8 } from 'fflate';
import type { Balance, Decision, ImportRec, ProvaDB, RawRow, Snapshot } from './db';
import { DEFAULTS } from './categories';
import { sha256 } from './hash';
import { DATA, dataTables, hashRows, hashSnapshot, write } from './store';

const FORMAT = 'finanze-prova-backup';
const ITER = 600_000;
export interface Payload { schema: number; createdAt: string; imports: ImportRec[]; rawRows: RawRow[]; balances?: Balance[]; decisions?: Decision[]; snapshots?: Snapshot[]; [table: string]: unknown }
interface Head { format: string; v: number; createdAt: string; app: string; kdf: { name: string; hash: string; iterations: number; salt: string }; cipher: { name: string; iv: string } }

const b64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const aad = (h: Head) => strToU8(JSON.stringify([h.format, h.v, h.createdAt, h.app, h.kdf.name, h.kdf.hash, h.kdf.iterations, h.kdf.salt, h.cipher.name, h.cipher.iv])) as BufferSource;

async function key(password: string, salt: Uint8Array, iterations: number, use: KeyUsage) {
  const base = await crypto.subtle.importKey('raw', strToU8(password.normalize('NFC')) as BufferSource, 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, base, { name: 'AES-GCM', length: 256 }, false, [use]);
}
export async function seal(p: Payload, password: string, app: string): Promise<string> {
  if (password.length < 12) throw new Error('PASSWORD_CORTA');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const head: Head = { format: FORMAT, v: 1, createdAt: p.createdAt, app, kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: ITER, salt: b64(salt) }, cipher: { name: 'AES-GCM', iv: b64(iv) } };
  const body = gzipSync(strToU8(JSON.stringify(p)));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource, additionalData: aad(head) }, await key(password, salt, ITER, 'encrypt'), body as BufferSource);
  return JSON.stringify({ ...head, data: b64(new Uint8Array(data)) });
}
/** Apre e convalida un backup senza toccare il database. */
export async function open(text: string, password: string, maxSchema: number): Promise<Payload> {
  let e: Head & { data: string };
  let salt: Uint8Array, iv: Uint8Array, data: Uint8Array;
  try {
    e = JSON.parse(text);
    if (e.format !== FORMAT) throw 0;
    salt = unb64(e.kdf.salt); iv = unb64(e.cipher.iv); data = unb64(e.data);
  } catch { throw new Error('NON_E_UN_BACKUP'); }
  if (e.v !== 1) throw new Error('BACKUP_PIU_RECENTE');
  if (!(e.kdf.iterations >= 100_000 && e.kdf.iterations <= 5_000_000)) throw new Error('NON_E_UN_BACKUP');
  let p: Payload;
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv as BufferSource, additionalData: aad(e) }, await key(password, salt, e.kdf.iterations, 'decrypt'), data as BufferSource);
    p = JSON.parse(strFromU8(gunzipSync(new Uint8Array(plain))));
  } catch { throw new Error('PASSWORD_O_FILE'); }
  if (p.schema > maxSchema) throw new Error('BACKUP_PIU_RECENTE');
  if (!Array.isArray(p.imports) || !Array.isArray(p.rawRows)) throw new Error('BACKUP_INCOERENTE');
  if (p.imports.reduce((a, i) => a + i.rowCount, 0) !== p.rawRows.length) throw new Error('BACKUP_INCOERENTE');
  for (const i of p.imports) if ((await hashRows(p.rawRows.filter((r) => r.importId === i.id))) !== i.rowsHash) throw new Error('BACKUP_INCOERENTE');
  for (const t of DATA) if (p[t] !== undefined && !Array.isArray(p[t])) throw new Error('BACKUP_INCOERENTE');
  for (const s of p.snapshots ?? []) if ((await hashSnapshot(s)) !== s.hash) throw new Error('BACKUP_INCOERENTE');
  return p;
}
export async function createBackup(db: ProvaDB, password: string, app: string) {
  const p = await db.transaction('r', dataTables(db), async (): Promise<Payload> => {
    const out: Record<string, unknown> = { schema: db.verno, createdAt: new Date().toISOString() };
    for (const t of dataTables(db)) out[t.name] = await t.toArray();
    return out as unknown as Payload;
  });
  const text = await seal(p, password, app);
  // Verifica: il file appena creato viene riaperto e confrontato con i dati di partenza.
  const back = await open(text, password, db.verno);
  if ((await sha256(JSON.stringify(back))) !== (await sha256(JSON.stringify(p)))) throw new Error('BACKUP_INCOERENTE');
  return { text, rows: countRows(p), createdAt: p.createdAt };
}
/** Righe originali piu' titoli nelle fotografie. */
export const countRows = (p: Payload) => p.rawRows.length + (p.snapshots ?? []).reduce((a, s) => a + s.holdings.length, 0);
/** Sostituisce tutto in una sola transazione: se fallisce, i dati attuali restano. */
export async function restore(db: ProvaDB, p: Payload) {
  await write(db, async () => {
    for (const name of DATA) {
      const t = dataTables(db).find((x) => x.name === name);
      const rows = (p[name] ?? []) as unknown[];
      if (!t) { if (rows.length) throw new Error('BACKUP_PIU_RECENTE'); continue; }
      await t.clear(); await t.bulkAdd(rows);
      if ((await t.count()) !== rows.length) throw new Error('RIPRISTINO_INCOMPLETO');
    }
    // Un backup fatto prima delle categorie: si parte da quelle iniziali e dai saldi presenti.
    if (db.verno >= 5 && !p.categories) { await db.categories.bulkPut(DEFAULTS); await db.statements.bulkAdd((p.balances ?? []).map((b) => ({ ...b, computed: null })) as never[]); }
  });
}
