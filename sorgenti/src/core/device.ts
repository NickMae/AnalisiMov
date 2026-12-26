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
  const bad = L.find((l) => !l.intact);
  const from = L.filter((l) => l.standalone);
  const reopened = from.filter(good);
  const read = await db.imports.count();
  const shots = db.verno >= 3 ? await db.snapshots.count() : 0;
  const offline = from.find((l) => l.offline && good(l));
  const restart = from.find((l) => l.restartConfirmed && good(l));
  const upgraded = L.some((l, i) => good(l) && L.slice(0, i).some((p) => p.version !== l.version && good(p)));
  const b = await get<{ at: string; rows: number }>('ultimoBackup');
  const r = await get<{ at: string; rows: number }>('ultimoRipristino');
  const t = (d: boolean | undefined, yes: string, no: string): Pick<Check, 'state' | 'detail'> => (d ? { state: 'ok', detail: yes } : { state: 'todo', detail: no });
  return [
    { id: 'installazione', name: 'App installata', ...t(now?.standalone, "Aperta dall'icona sulla schermata Home", "Apri l'app dall'icona, non da Safari") },
    { id: 'persistenza', name: 'Archivio persistente', ...t(now?.persisted, 'iOS ha accettato la richiesta', 'Richiesta non ancora accettata: conta sul backup') },
    { id: 'integrita', name: 'Dati integri', state: bad || !live.intact ? 'ko' : live.rows ? 'ok' : 'todo', detail: bad ? `Dati mancanti o diversi all'avvio del ${fmt(bad.at)}` : !live.intact ? 'Dati mancanti o diversi' : live.rows ? `${live.rows} righe, impronte ricalcolate ora` : 'Archivia almeno un file' },
    { id: 'intesa', name: 'File Intesa', ...t(read > 0, `${read} importati`, 'Importa la Lista Operazioni') },
    { id: 'fineco', name: 'Screenshot Fineco', ...t(shots > 0, 'Letto sul telefono e confermato da te', 'Leggi una schermata del portafoglio') },
    { id: 'chiusura', name: 'Dati dopo chiusura', ...t(reopened.length >= 1, `${reopened.length} avvii con dati integri`, "Archivia un file, chiudi l'app del tutto e riaprila") },
    { id: 'offline', name: 'Uso offline', ...t(!!offline, offline ? `Avvio senza rete il ${fmt(offline.at)}` : '', 'Con un file archiviato, attiva Uso in aereo, chiudi e riapri') },
    { id: 'riavvio', name: "Riavvio dell'iPhone", ...t(!!restart, restart ? `Confermato da te il ${fmt(restart.at)}` : '', "Riavvia il telefono, riapri l'app e conferma qui sotto") },
    { id: 'backup', name: 'Backup cifrato', ...t(!!b, b ? `Riaperto e confrontato, ${b.rows} righe` : '', 'Crea un backup') },
    { id: 'ripristino', name: 'Ripristino', ...t(!!r, r ? `Completato, ${r.rows} righe` : '', 'Cancella i dati e ripristina il backup') },
    { id: 'aggiornamento', name: 'Aggiornamento del codice', ...t(upgraded, `Dati integri dopo il passaggio alla versione ${__APP_VERSION__}`, 'Riapri l\'app quando esce una nuova versione') },
  ];
}
export const fmt = (iso: string) => new Date(iso).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
