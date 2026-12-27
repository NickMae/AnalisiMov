import type { Launch, ProvaDB } from './db';
import { integrity } from './store';

export const isStandalone = () => (navigator as { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches;
/** Prova reale della rete: chiede un file mai conservato in cache. */
async function isOffline() {
  try { return !(await fetch(`./probe.txt?${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(4000) })).ok; } catch { return true; }
}
export async function recordLaunch(db: ProvaDB): Promise<Launch> {
  const persisted = (await navigator.storage?.persisted?.()) || (await navigator.storage?.persist?.()) || false;
  const rec = { at: new Date().toISOString(), version: __APP_VERSION__, schema: db.verno, standalone: isStandalone(), offline: await isOffline(), persisted, ...(await integrity(db)) };
  const id = (await db.launches.add(rec as Launch)) as number;
  return { ...rec, id };
}
export interface Check { id: string; name: string; state: 'ok' | 'ko' | 'todo'; detail: string }
export async function checks(db: ProvaDB): Promise<Check[]> {
  const L = await db.launches.toArray();
  const now = L[L.length - 1];
  const live = await integrity(db);
  const get = async <T,>(k: string) => (await db.meta.get(k))?.value as T | undefined;
  const good = (l: Launch) => l.rows > 0 && l.intact;
  const from = L.filter((l) => l.standalone);
  const offline = from.find((l) => l.offline && good(l));
  const b = await get<{ at: string; rows: number }>('ultimoBackup');
  const r = await get<{ at: string; rows: number }>('ultimoRipristino');
  const bad = L.find((l) => !l.intact && l.at > (r?.at ?? '')); /* un ripristino chiude i problemi di prima */
  const t = (d: boolean | undefined, yes: string, no: string): Pick<Check, 'state' | 'detail'> => (d ? { state: 'ok', detail: yes } : { state: 'todo', detail: no });
  return [
    { id: 'installazione', name: 'App installata', ...t(now?.standalone, "Aperta dall'icona sulla schermata Home", "Apri l'app dall'icona, non da Safari") },
    { id: 'persistenza', name: 'Archivio persistente', ...t(now?.persisted, 'iOS ha accettato la richiesta', 'Richiesta non ancora accettata: conta sul backup') },
    { id: 'integrita', name: 'Dati integri', state: bad || !live.intact ? 'ko' : live.rows ? 'ok' : 'todo', detail: bad ? `Dati mancanti o diversi all'avvio del ${fmt(bad.at)}` : !live.intact ? 'Dati mancanti o diversi' : live.rows ? `${live.rows} righe, impronte ricalcolate ora` : 'Archivia almeno un file' },
    { id: 'offline', name: 'Uso offline', ...t(!!offline, offline ? `Avvio senza rete il ${fmt(offline.at)}` : '', 'Per provarlo attiva Uso in aereo, chiudi e riapri') },
    { id: 'backup', name: 'Backup cifrato', ...t(!!b, b ? `Riaperto e confrontato, ${b.rows} righe` : '', 'Crea un backup') },
    { id: 'ripristino', name: 'Ripristino', ...t(!!r, r ? `Completato, ${r.rows} righe` : '', 'Mai usato su questo iPhone') },
  ];
}
export const fmt = (iso: string) => new Date(iso).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
