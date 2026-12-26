import type { Tip } from './advice';
import type { Row } from './invest';

/** Notizia pubblica datata. `side`: se pesa a favore, contro o in entrambi i sensi. */
export interface News { date: string; side: 'pro' | 'contro' | 'misto'; text: string }
/** Scheda di un titolo: fatti pubblici preparati fuori dall'app e importati a mano. Non contiene dati dell'utente. */
export interface Dossier { isin: string; name: string; match: string; date: string; checked: boolean; ter?: number; good: string[]; bad: string[]; watch: string[]; ask: string; sources: string[]; events: News[]; sell: string[]; buy: string[] }
/** Regole scritte dall'utente per un titolo. */
export interface Rule1 { isin?: string; target?: number; again?: 'si' | 'no' | 'forse'; why?: string }
export interface Proposal { kind: 'esci' | 'riduci' | 'aumenta' | 'decidi' | 'tieni'; head: string; why: string; cents: number; qty: number }

/** Cifra di controllo ISO 6166. */
export function validIsin(s: string): boolean {
  if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(s)) return false;
  const d = [...s].map((c) => parseInt(c, 36)).join(''); let t = 0;
  [...d].reverse().forEach((c, i) => { const n = Number(c) * (i % 2 ? 2 : 1); t += Math.floor(n / 10) + (n % 10); }); return t % 10 === 0;
}
export function parseDossiers(text: string): Dossier[] {
  let o: unknown; try { o = JSON.parse(text); } catch { throw new Error('Il file non è leggibile'); }
  const r = o as { tipo?: string; versione?: number; titoli?: unknown[] }; if (r?.tipo !== 'schede-titoli' || r.versione !== 1 || !Array.isArray(r.titoli) || r.titoli.length > 200) throw new Error('Questo non è un file di schede titoli');
  const s = (v: unknown, n = 600) => { if (typeof v !== 'string' || v.length > n) throw new Error('Il file contiene una scheda non valida'); return v; }; const l = (v: unknown) => { if (!Array.isArray(v) || v.length > 12) throw new Error('Il file contiene una scheda non valida'); return v.map((x) => s(x)); };
  const news = (v: unknown): News[] => { if (!Array.isArray(v) || v.length > 12) throw new Error('Il file contiene una scheda non valida'); return v.map((x) => { const e = x as Record<string, unknown>; const date = s(e.date, 10), side = s(e.side, 6); if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !['pro', 'contro', 'misto'].includes(side)) throw new Error('Il file contiene una scheda non valida'); return { date, side: side as News['side'], text: s(e.text) }; }).sort((a, b) => b.date.localeCompare(a.date)); };
  return r.titoli.map((t) => { const k = t as Record<string, unknown>; const isin = s(k.isin, 12); const date = s(k.date, 10); if (!validIsin(isin) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`Scheda con ISIN o data non validi: ${isin}`); const ter = k.ter; if (ter !== undefined && !(typeof ter === 'number' && ter >= 0 && ter < 10)) throw new Error('Il file contiene una scheda non valida'); return { isin, name: s(k.name, 120), match: s(k.match, 120), date, checked: k.checked === true, ter: ter as number | undefined, good: l(k.good), bad: l(k.bad), watch: l(k.watch), ask: s(k.ask), sources: l(k.sources), sell: l(k.sell ?? []), buy: l(k.buy ?? []), events: news(k.events ?? []) }; });
}
/** Le schede salvate da versioni precedenti non hanno notizie datate. */
export const complete = (d: Dossier): Dossier => ({ ...d, events: d.events ?? [], sell: d.sell ?? [], buy: d.buy ?? [] });
/** Notizie recenti, prima le piu' nuove. */
export const recent = (d: Dossier, now: string, days = 45) => d.events.filter((e) => (Date.parse(now) - Date.parse(e.date)) / 86400000 <= days && e.date <= now);
const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
/** Per ISIN quando l'utente l'ha confermato, altrimenti per nome: in quel caso l'ISIN resta da confermare. */
export const dossierFor = (name: string, isin: string | undefined, l: Dossier[]) => (isin ? l.find((d) => d.isin === isin) : l.find((d) => norm(name).startsWith(norm(d.match)))) ?? null;

/** Scostamento detto in due modi, che altrimenti si confondono: punti percentuali e percentuale dell'obiettivo. */
export const gap = (now: number, target: number) => { const d = now - target; const f = (x: number, n: number) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(n).replace('.', ',')}`; return `${f(d, 1)} punti${target > 0 ? `, ${f((d / target) * 100, 0)}% rispetto all'obiettivo` : ''}`; };

/** Traduce in un'azione le regole dell'utente. Senza regole non propone acquisti o vendite. */
export function propose(r: Row, rule: Rule1, total: number, notes: Tip[]): Proposal {
  const none = { cents: 0, qty: 0 }; const v = r.value; const units = Number(r.qty.replace(/\./g, '').replace(',', '.')); const p = (n: number) => n.toFixed(1).replace('.', ',') + '%';
  const size = (c: number) => { const cents = Math.round(c); const qty = v && units ? (cents / v) * units : 0; return { cents, qty }; };
  if (rule.again === 'no') return { kind: 'esci', head: 'Valuta l’uscita', why: 'Hai risposto che oggi non lo ricompreresti. Tenerlo è una scelta quanto comprarlo: se resta, scrivi perché.', ...(v ? size(v) : none) };
  if (rule.target !== undefined && v !== null && total > 0) {
    const goal = (rule.target / 100) * total; const band = Math.max(1, rule.target * 0.25);
    if (r.w > rule.target + band) return { kind: 'riduci', head: rule.target === 0 ? 'Valuta l’uscita' : 'Riduci per tornare al tuo peso', why: `Pesa il ${p(r.w)}, tu vuoi il ${p(rule.target)}: ${gap(r.w, rule.target)}, oltre lo scarto ammesso di ${band.toFixed(1).replace('.', ',')} punti.`, ...size(v - goal) };
    if (r.w < rule.target - band) return { kind: 'aumenta', head: 'Aumenta per arrivare al tuo peso', why: `Pesa il ${p(r.w)}, tu vuoi il ${p(rule.target)}: ${gap(r.w, rule.target)}, oltre lo scarto ammesso di ${band.toFixed(1).replace('.', ',')} punti. Meglio con nuovi versamenti che vendendo altro.`, ...size(goal - v) };
    return { kind: 'tieni', head: 'Tieni, sei sul tuo peso', why: `Pesa il ${p(r.w)}, dentro lo scarto intorno al ${p(rule.target)}.`, ...none };
  }
  return { kind: 'decidi', head: 'Da decidere', why: notes.length ? notes.map((n) => n.title + '.').join(' ') + ' Scrivi quanto vuoi che pesi.' : 'Non hai scritto quanto vuoi che pesi: senza una tua regola non propongo di comprare o vendere.', ...none };
}
export const ORDER: Proposal['kind'][] = ['esci', 'riduci', 'aumenta', 'decidi', 'tieni'];
