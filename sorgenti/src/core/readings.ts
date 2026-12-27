import type { Movement } from './intesa';
import { addDays, diffDays } from './dates';
import { kindOf, type FinMove } from './finmov';
import { covered, type Period } from './wealth';

/** Una riga letta dallo schermo o scritta a mano. `ask`: qualcosa che solo l'utente puo' chiarire. */
export interface ReadRow { k: number; date: string; cents: number; title: string; booked: boolean; account: string | null; ask?: string; adj?: boolean }
/** `whole`: le schermate si sovrappongono, quindi tra la prima e l'ultima riga non manca niente. */
export interface Reading { id: string; at: string; bank: 'intesa' | 'fineco' | 'mano'; account: string; whole: boolean; rows: ReadRow[] }
export type Bank = 'intesa' | 'fineco';

const AMT = /^([-+−–—]?)\s*(\d{1,3}(?:\.\d{3})+|\d+),(\d{2})\s*€?\s*[>)›]?$/;
const amount = (s: string): { cents: number; sign: string } | null => { const m = AMT.exec(s.trim()); if (!m) return null; const c = Number(m[2].replace(/\./g, '')) * 100 + Number(m[3]); if (!c) return null; const neg = /[-−–—]/.test(m[1]); return { cents: neg ? -c : c, sign: neg ? '-' : m[1] }; };
const iso = (d: string, m: string, y: string) => { const s = `${y}-${m}-${d}`; const t = new Date(s + 'T00:00:00Z'); return !Number.isNaN(+t) && t.toISOString().slice(0, 10) === s ? s : null; };
/** Riconosce le due schermate viste: "Tutti i movimenti" di Intesa e "Movimenti" di Fineco. */
export function listOf(text: string): Bank | null {
  if (/tutti i movimenti|non contabilizza/i.test(text) || (/\b(conto|carta)\s+[\dxX*.]{2,}\s*\/\s*[\dxX*]{4,}/i.test(text) && /\d{2}\.\d{2}\.20\d{2}/.test(text))) return 'intesa';
  if (!/q\.?ta\s+[\d.]/i.test(text) && (/compravendita titoli/i.test(text) || (/^\W*movimenti\b/im.test(text) && /^(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre) 20\d\d\s*$/im.test(text)))) return 'fineco';
  return null;
}
/** Intesa: data, eventuale "NON CONTABILIZZATO", descrizione, importo, conto o carta. Le righe tagliate dal bordo si scartano: compaiono intere nel fotogramma vicino. */
export function parseIntesaList(text: string): ReadRow[] {
  const out: ReadRow[] = []; let d: string | null = null, words: string[] = [], a: ReturnType<typeof amount> = null, booked = true;
  for (const raw of text.split(/\n/)) {
    const s = raw.replace(/\s+/g, ' ').trim(); if (!s) continue; const h = /^(\d{2})\.(\d{2})\.(20\d{2})\b(.*)$/.exec(s);
    // Riga intera ma conto o carta non riconosciuti: non si butta, si chiede di chi e'.
    if (h && d && a) { const title = words.filter((w) => /[a-zà-ù]{3,}/i.test(w))[0]; out.push({ k: 0, date: d, cents: a.cents, title: title ?? 'Movimento', booked, account: null, ...(a.sign ? {} : { ask: 'Entrata o uscita?' }) }); }
    if (h) { d = iso(h[1], h[2], h[3]); words = []; a = null; booked = !/non contab/i.test(h[4]); continue; } if (!d) continue;
    if (/^non contab/i.test(s)) { booked = false; continue; }
    const acc = /^(conto|carta)\s+([\dxX*. ]{2,}\/\s*[\dxX*]{4,}|[\dxX*. ]*\d{4}|(?:prepagat\S*|ricaricabil\S*|superflash|flash|n\.?)[\sa-z]{0,20}[\dxX*. /]*\d{4})$/i.exec(s);
    if (acc) { { const title = words.filter((w) => /[a-zà-ù]{3,}/i.test(w)).join(' ').trim(); out.push({ k: 0, date: d, cents: a?.cents ?? 0, title: title || 'Movimento', booked, account: `${acc[1][0].toUpperCase()}${acc[1].slice(1).toLowerCase()} ${acc[2].replace(/^[^\dxX*]+/, '').replace(/\s+/g, '')}`, ...(!a ? { ask: 'Importo non letto' } : title ? a.sign ? {} : { ask: 'Entrata o uscita?' } : { ask: 'Descrizione non letta' }) }); } d = null; continue; }
    const v = amount(s); if (v) { a = v; continue; } words.push(s);
  }
  return out;
}
const MONTH = /^(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre) 20\d\d$/i;
/** Fineco: descrizione su una o due righe, importo, poi la data che chiude la riga. */
export function parseFinecoList(text: string): ReadRow[] {
  const out: ReadRow[] = []; let words: string[] = [], a: ReturnType<typeof amount> = null, clean = false;
  for (const raw of text.split(/\n/)) {
    const s = raw.replace(/\s+/g, ' ').trim(); if (!s) continue; const h = /^(\d{2})\/(\d{2})\/(20\d{2})$/.exec(s);
    if (MONTH.test(s) || /^\W*movimenti\W*\w?$/i.test(s)) { words = []; a = null; clean = true; continue; }
    if (h) { const d = iso(h[1], h[2], h[3]); if (d && words.length && clean) { const title = words.reduce((t, w) => (t ? t + (/[-/]$/.test(t) ? '' : ' ') + w : w), '').replace(/[QO0]+ta\s*\/\s*Val\.?\s*nom\.?\s*/i, 'Qta/Val.nom. '); out.push({ k: 0, date: d, cents: a?.cents ?? 0, title, booked: true, account: null, ...(!a ? { ask: 'Importo non letto' } : a.sign ? {} : { ask: 'Entrata o uscita?' }) }); } words = []; a = null; clean = true; continue; }
    const v = amount(s); if (v) { a = v; continue; } if (/[a-zà-ù]{2,}|\d/i.test(s) && !/^ultimi \d+ giorni|^filtri/i.test(s)) words.push(s);
  }
  return out;
}
const sig = (r: ReadRow) => `${r.date}|${r.cents}`;
/** Due letture della stessa riga: se in una manca l'importo basta la data, l'altra lo completa. */
const eq = (a: ReadRow, b: ReadRow) => a.date === b.date && (a.cents === b.cents || !a.cents || !b.cents);
/** Mette in fila le schermate usando le righe in comune. Due spese identiche nella stessa schermata restano due. */
export function stitch(frames: ReadRow[][]): { rows: ReadRow[]; whole: boolean } {
  let m: ReadRow[] = [], whole = true; const best = (x: ReadRow, y: ReadRow) => (x.ask && !y.ask ? y : x);
  for (const f of frames.filter((x) => x.length)) {
    if (!m.length) { m = [...f]; continue; } const n = f.length, t = m.map(sig); let done = false;
    for (let i = 0; i + n <= t.length && !done; i++) if (f.every((x, j) => eq(x, m[i + j]))) { f.forEach((x, j) => { m[i + j] = best(m[i + j], x); }); done = true; }
    for (let k = Math.min(n, t.length); k > 0 && !done; k--) { if (f.slice(0, k).every((x, j) => eq(x, m[m.length - k + j]))) { for (let j = 0; j < k; j++) m[m.length - k + j] = best(m[m.length - k + j], f[j]); m = [...m, ...f.slice(k)]; done = true; } else if (f.slice(n - k).every((x, j) => eq(x, m[j]))) { m = [...f.slice(0, n - k), ...m]; done = true; } }
    if (!done) { whole = false; const have = new Map<string, number>(); for (const x of t) have.set(x, (have.get(x) ?? 0) + 1); for (const x of f) { const c = have.get(sig(x)) ?? 0; if (c) have.set(sig(x), c - 1); else m.push(x); } }
  }
  // Le liste vanno dal piu' recente al piu' vecchio: se l'ordine non torna, una data o un incastro e' sbagliato.
  if (m.some((r, i) => i > 0 && r.date > m[i - 1].date)) whole = false; return { rows: m.map((r, k) => ({ ...r, k })), whole };
}
/** Date impossibili: lette male, si chiedono. */
export const check = (l: ReadRow[], today: string): ReadRow[] => l.map((r) => (r.date > addDays(today, 5) || r.date < addDays(today, -800) ? { ...r, ask: 'Data letta male' } : r));

export interface Known { key: string; date: string; cents: number; account: string; booked: boolean }
export interface FileSpan extends Period { at: string }
/** Solo un pagamento in attesa puo' cambiare data, quando viene contabilizzato. Una riga scritta a mano puo' avere una data approssimativa. */
const near = (r: ReadRow, k: Known, hand: boolean) => { const x = diffDays(r.date, k.date); return x === 0 || ((hand || (!r.booked && k.booked)) && x >= -5 && x <= 10); };
export const rowKey = (l: Reading, r: ReadRow) => `l:${l.id}:${r.k}`;
/**
 * Quali righe lette contano ancora. L'Excel della banca vince sempre: una riga letta sparisce se il file la contiene o se il file, scaricato dopo,
 * copre quel giorno. Tra due letture vince la piu' recente.
 */
export function settle(list: Reading[], files: Known[], spans: FileSpan[]): { live: { l: Reading; r: ReadRow }[]; swap: Map<string, string> } {
  const live: { l: Reading; r: ReadRow }[] = [], swap = new Map<string, string>(); let used = new Set<string>();
  const pick = (r: ReadRow, pool: Known[], loose: boolean) => pool.filter((x) => !used.has(x.key) && x.cents === r.cents && near(r, x, loose)).sort((a, b) => Math.abs(diffDays(r.date, a.date)) - Math.abs(diffDays(r.date, b.date)))[0];
  for (const account of new Set(list.map((l) => l.account))) {
    const official = files.filter((x) => x.account === account); const has = !/^carta/i.test(account); const sorted = list.filter((l) => l.account === account).sort((a, b) => b.at.localeCompare(a.at)); const newer: { from: string; to: string }[] = [];
    for (const l of sorted) {
      used = new Set(); // Ogni lettura si confronta da sola: la stessa riga della banca puo' comparire in piu' letture.
      const mine: Known[] = live.filter((x) => x.l.account === account).map((x) => ({ key: rowKey(x.l, x.r), date: x.r.date, cents: x.r.cents, account, booked: x.r.booked })); const add: ReadRow[] = [];
      // Prima le righe con la stessa data, cosi' una spesa uguale di un altro giorno non prende il posto sbagliato.
      const order = [...l.rows].sort((a, b) => Number(official.some((x) => x.cents === b.cents && x.date === b.date)) - Number(official.some((x) => x.cents === a.cents && x.date === a.date)));
      for (const r of order) { const loose = l.bank === 'mano'; const hit = pick(r, official, loose); if (hit) { used.add(hit.key); swap.set(rowKey(l, r), hit.key); continue; }
        if (has && !loose && spans.some((s) => s.from && s.to && covered(r.date, r.date, [s]) && (s.at > l.at || diffDays(r.date, s.to) > 6))) continue;
        if (l.bank !== 'mano' && newer.some((n) => r.date > n.from && r.date <= n.to)) continue; const again = pick(r, mine, loose); if (again) { used.add(again.key); swap.set(rowKey(l, r), again.key); continue; } add.push(r); }
      for (const r of add) live.push({ l, r }); if (l.whole && l.bank !== 'mano' && l.rows.length) { const d = l.rows.map((r) => r.date).sort(); newer.push({ from: d[0], to: d.at(-1)! }); }
    }
  }
  // Se la riga che ha preso il posto e' stata a sua volta sostituita, si segue fino in fondo.
  for (const [k, v] of swap) { let t = v; while (swap.has(t)) t = swap.get(t)!; swap.set(k, t); } return { live, swap };
}
/** Giorni coperti da una lettura senza buchi. Il giorno piu' vecchio puo' essere visibile solo in parte, quindi non conta. */
export const spanOf = (l: Reading): Period | null => { if (!l.whole || l.bank === 'mano' || l.rows.length < 2) return null; const d = l.rows.map((r) => r.date).sort(); const from = addDays(d[0], 1); return from <= d.at(-1)! ? { from, to: d.at(-1)! } : null; };
export function asMovement(l: Reading, r: ReadRow): Movement {
  const kind: Movement['kind'] = /^arrotondamento operazioni/i.test(r.title) ? 'salvadanaio' : /^commission/i.test(r.title) ? 'commissione' : /^bonifico/i.test(r.title) ? 'bonifico' : 'altro';
  return { key: rowKey(l, r), importId: 0, row: r.k, date: r.date, title: r.title, details: '', account: l.account, booked: r.booked, category: '', currency: 'EUR', cents: r.cents, kind, ident: null, disp: null };
}
const flat = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim(); const shape = (s: string) => flat(s).replace(/\d+/g, '#');
/** Sullo schermo c'e' solo la descrizione lunga: il tipo di operazione si riprende dai file gia' caricati con lo stesso testo, altrimenti dalle parole. */
export function asFinMove(l: Reading, r: ReadRow, known: FinMove[]): FinMove {
  const twin = known.find((m) => shape(m.full) === shape(r.title)); const k = kindOf(twin?.title ?? r.title, r.title, r.cents); const same = k.name && known.find((m) => m.name && flat(m.name) === flat(k.name!))?.name;
  return { key: rowKey(l, r), account: l.account, date: r.date, value: r.date, cents: r.cents, title: twin?.title ?? (k.name ? 'Compravendita Titoli' : r.title), full: r.title, booked: r.booked, kind: k.kind, name: same || k.name, qty: k.qty };
}
/** Conto Fineco a cui appartiene la lista: quello che ha gia' trattato quei titoli o ha gia' quelle righe. Null se non e' uno solo. */
export function guessFineco(rows: ReadRow[], moves: FinMove[], ids: string[]): string | null {
  if (ids.length === 1) return ids[0]; const score = ids.map((id) => { const own = moves.filter((m) => m.account === id); return { id, n: rows.filter((r) => own.some((m) => m.cents === r.cents && m.date === r.date)).length }; }).filter((x) => x.n > 0); return score.length === 1 ? score[0].id : null;
}
