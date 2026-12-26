import { sum } from './dates';

export type Call = 'compra' | 'tieni' | 'vendi';
export interface Signal { call: Call; trend: number; mom: number; vol: number; down: number; hot: boolean }
const mean = (x: number[]) => sum(x) / x.length;
const logs = (c: number[]) => c.slice(1).map((x, i) => Math.log(x / c[i]));
export const maxDrop = (c: number[]) => { let top = -Infinity, d = 0; for (const x of c) { top = Math.max(top, x); d = Math.max(d, 1 - x / top); } return d; };
const LONG = 40, YEAR = 52, SKIP = 4; export const NEED = YEAR + SKIP - 3;
/** Le due misure della regola, calcolate solo con i dati noti alla settimana `i`. */
function at(c: number[], i: number): { trend: number; mom: number } | null { if (i < YEAR) return null; let s = 0; for (let k = i - LONG + 1; k <= i; k++) s += c[k]; return { trend: c[i] / (s / LONG) - 1, mom: c[i - SKIP] / c[i - YEAR] - 1 }; }
/**
 * Regola "segui la tendenza", uguale per tutti i titoli. Compra: prezzo sopra la media di 40 settimane e ultimo anno positivo.
 * Vendi: prezzo oltre il 2% sotto la media e ultimo anno negativo. Tieni: segnali discordi, oppure prezzo gia' oltre il 30% sopra la media.
 */
export function signal(c: number[]): Signal | null {
  const m = at(c, c.length - 1); if (!m) return null; const r = logs(c.slice(-YEAR - 1)); const a = mean(r); const vol = Math.sqrt((sum(r.map((x) => (x - a) ** 2)) / (r.length - 1)) * YEAR); const hot = m.trend > 0.3;
  return { ...m, vol, down: 1 - c.at(-1)! / Math.max(...c.slice(-YEAR)), hot, call: m.trend > 0 && m.mom > 0 ? (hot ? 'tieni' : 'compra') : m.trend < -0.02 && m.mom < 0 ? 'vendi' : 'tieni' };
}
export interface Test { years: number; rule: number; hold: number; ruleDrop: number; holdDrop: number; trades: number }
/** Prova la regola sul passato: decide a fine settimana, esegue alla chiusura successiva, 0,2% di costo per operazione. Niente tasse. */
export function backtest(c: number[]): Test | null {
  if (c.length < YEAR * 3) return null; let inside = false, want = false, v = 1, trades = 0; const line = [1];
  for (let i = YEAR + 1; i < c.length; i++) { if (inside) v *= c[i] / c[i - 1]; if (want !== inside) { inside = want; v *= 0.998; trades++; } const m = at(c, i)!; if (m.trend > 0 && m.mom > 0) want = true; else if (m.trend < -0.02 && m.mom < 0) want = false; line.push(v); }
  const h = c.slice(YEAR); const years = (h.length - 1) / YEAR; const y = (x: number) => Math.pow(x, 1 / years) - 1; return { years, rule: y(v), hold: y(h.at(-1)! / h[0]), ruleDrop: maxDrop(line), holdDrop: maxDrop(h), trades };
}
/** Generatore con seme fisso: lo stesso dato produce sempre lo stesso scenario. */
const random = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export interface Range { low: number; mid: number; high: number; bad: number; weeks: number }
/**
 * Un anno possibile, ripescando a blocchi di 4 settimane quelle passate e tenendo insieme i titoli, che cosi' scendono insieme come nella realta'.
 * La crescita media del passato viene tolta: gli scenari descrivono il rischio, non promettono che la corsa continui.
 */
export function scenarios(assets: { w: number; c: Map<number, number> }[], paths = 2000): Range | null {
  if (!assets.length) return null; const keys = [...assets[0].c.keys()].filter((k) => assets.every((a) => a.c.has(k))).sort((a, b) => a - b); if (keys.length < 60) return null;
  const rets = assets.map((a) => { const v = keys.map((k) => a.c.get(k)!); const r = logs(v).filter((_, i) => keys[i + 1] - keys[i] <= 2); const m = mean(r); return r.map((x) => x - m); }); const n = rets[0].length; const W = sum(assets.map((a) => a.w)); const rnd = random(n * 7919 + assets.length); const ends: number[] = [];
  for (let p = 0; p < paths; p++) { const s = assets.map(() => 0); for (let k = 0; k < YEAR; k += 4) { const from = Math.floor(rnd() * (n - 3)); for (let j = 0; j < 4; j++) for (let a = 0; a < s.length; a++) s[a] += rets[a][from + j]; } ends.push(sum(assets.map((a, i) => (a.w / W) * Math.exp(s[i]))) - 1); }
  ends.sort((a, b) => a - b); const q = (x: number) => ends[Math.floor(x * (paths - 1))]; return { low: q(0.05), mid: q(0.5), high: q(0.95), bad: ends.filter((x) => x < -0.2).length / paths, weeks: n };
}
/** Numero della settimana, per allineare borse con festivita' diverse. */
export const weekOf = (d: string) => Math.floor((Date.parse(d) / 86400000 + 3) / 7);
export const byWeek = (d: string[], c: number[]) => new Map(d.map((x, i) => [weekOf(x), c[i]]));
