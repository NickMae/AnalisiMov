import type { Card } from './radar';
import { addDays, diffDays } from './dates';
import type { Call } from './quant';

/**
 * Bussola: cosa si puo' dire del futuro di un prezzo. La direzione no, l'ampiezza dei movimenti in parte si'.
 * Le settimane recenti pesano di piu': ogni settimana conta il 2,4% in meno della successiva.
 */
const LAMBDA = 0.976, PAST = 156, START = 52;
/**
 * Larghezza per tenere 8 volte su 10. Aziende: 20 azioni americane, 1989-2018, 1.603 prove a 3 mesi e 394 a un anno.
 * Fondi: mercato americano dal 1926, titoli di Stato a 10 anni dal 1953, oro dal 1971. Serve piu' margine, perche' la fascia non conta crescita e cedole.
 */
const WIDE = { firm: { 13: 1.28, 52: 1.5 }, fund: { 13: 1.6, 52: 2 } } as const; const STILL = 0.02;
export const isFund = (c: Card) => !c.asset.news;
export interface Band { low: number; high: number }
export function shake(c: number[], i = c.length - 1): number | null {
  if (i < START) return null; let s = 0, w = 1, W = 0; for (let k = i; k > Math.max(0, i - PAST); k--) { s += w * Math.log(c[k] / c[k - 1]) ** 2; W += w; w *= LAMBDA; } return Math.sqrt(s / W);
}
/** Dove finisce il prezzo in circa 8 casi su 10, senza supporre ne' crescita ne' calo. Null se il prezzo e' quasi fermo, come nei fondi monetari: li' contano i tassi. */
export function band(c: number[], weeks: 13 | 52, fund: boolean, i = c.length - 1): Band | null { const s = shake(c, i); if (!s || s * Math.sqrt(52) < STILL) return null; const m = WIDE[fund ? 'fund' : 'firm'][weeks] * s * Math.sqrt(weeks); return { low: Math.exp(-m) - 1, high: Math.exp(m) - 1 }; }
export const inside = (b: Band, r: number) => r >= b.low && r <= b.high;
/** Rifa' la fascia a 3 mesi in ogni trimestre passato, con i soli prezzi noti allora. */
export function exam(c: number[], fund: boolean): { n: number; ok: number } { let n = 0, ok = 0; for (let i = START; i + 13 < c.length; i += 13) { const b = band(c, 13, fund, i); if (b) { n++; if (inside(b, c[i + 13] / c[i] - 1)) ok++; } } return { n, ok }; }

/** Una previsione scritta prima. `got`: com'e' andata, quando sono passati tre mesi. */
export interface Guess { id: string; sym: string; d: string; low: number; high: number; call: Call; got?: number }
const SPAN = 91, KEEP = 3000;
const at = (d: string[], c: number[], day: string): number | null => { let k = -1; for (let i = d.length - 1; i >= 0; i--) if (d[i] <= day) { k = i; break; } return k >= 0 && diffDays(d[k], day) <= 10 ? c[k] : null; };
/** Verifica le previsioni scadute e ne scrive una nuova per titolo ogni tre mesi. Null se non cambia nulla. Una previsione scritta non si modifica piu'. */
export function register(old: Guess[], cards: Card[], today: string): Guess[] | null {
  let moved = false; const S = new Map(cards.map((c) => [c.asset.id, c.s]));
  const list = old.map((g) => { const s = S.get(g.id); const end = addDays(g.d, SPAN); if (g.got !== undefined || !s || s.sym !== g.sym || s.lastDate < end) return g; const a = at(s.d, s.c, g.d), b = at(s.d, s.c, end); if (!a || !b) return g; moved = true; return { ...g, got: b / a - 1 }; });
  const last = new Map<string, string>(); for (const g of list) if (g.d > (last.get(g.id) ?? '')) last.set(g.id, g.d);
  for (const c of cards) { const p = last.get(c.asset.id); const b = band(c.s.c, 13, isFund(c)); if (!b || diffDays(c.s.lastDate, today) > 14 || (p && diffDays(p, c.s.lastDate) < SPAN)) continue; list.push({ id: c.asset.id, sym: c.s.sym, d: c.s.lastDate, ...b, call: c.sig.call }); last.set(c.asset.id, c.s.lastDate); moved = true; }
  return moved ? list.slice(-KEEP) : null;
}
export interface Score { open: number; done: number; ok: number; up: number | null; down: number | null; next: string | null }
export function score(l: Guess[]): Score {
  const done = l.filter((g) => g.got !== undefined), open = l.filter((g) => g.got === undefined); const mean = (k: Call) => { const x = done.filter((g) => g.call === k); return x.length >= 5 ? x.reduce((a, g) => a + g.got!, 0) / x.length : null; };
  return { open: open.length, done: done.length, ok: done.filter((g) => inside(g, g.got!)).length, up: mean('compra'), down: mean('vendi'), next: open.length ? addDays(open.map((g) => g.d).sort()[0], SPAN) : null };
}
/** Pagella del metodo su tutti i titoli letti: fascia rispettata e regola di tendenza contro chi compra e tiene. */
export function report(cards: Card[]): { n: number; ok: number; titles: number; won: number; calmer: number } | null {
  const e = cards.map((c) => exam(c.s.c, isFund(c))); const n = e.reduce((a, x) => a + x.n, 0); if (!n) return null; const t = cards.flatMap((c) => (c.test ? [c.test] : []));
  return { n, ok: e.reduce((a, x) => a + x.ok, 0), titles: t.length, won: t.filter((x) => x.rule > x.hold).length, calmer: t.filter((x) => x.ruleDrop < x.holdDrop).length };
}
