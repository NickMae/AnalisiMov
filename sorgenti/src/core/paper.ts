import { decide, isCandle, type Candle, type Seat } from './candles';
import { diffDays, sum } from './dates';
import { weekOf } from './quant';

/**
 * Simulatore con soldi finti. Tre strade partono con la stessa cifra: le candele, la media, tenere e basta.
 * Ogni decisione si prende a candela chiusa e vale dalla successiva. Un passo scritto non si ricalcola piu'.
 */
export const COST = 0.002, MONEY = 100000, SPAN = { btc: 100, azioni: 20 } as const, FEW = 10;
export interface Sleeve { id: string; /** Ultima chiusura usata. */ d: string; p: number; hold: number; in: boolean; rule: number; seat: Seat; candle: number }
export interface Move { d: string; id: string; buy: boolean; p: number; who: 'candele' | 'media'; why: string }
export interface Race { start: string; sleeves: Sleeve[]; moves: Move[] }
export interface Games { v: 1; btc?: Race; azioni?: Race }
export const mean = (l: Candle[], i: number, n: number) => (i + 1 < n ? null : sum(l.slice(i + 1 - n, i + 1).map((x) => x[1])) / n);
/** Le settimane non ancora finite non contano: la candela cambierebbe. */
export const closedWeeks = (l: Candle[], today: string) => l.filter((x) => isCandle(x) && weekOf(x[0]) < weekOf(today));
const seatAt = (l: Candle[], i: number) => { let s = { in: false, age: 0, why: '' }; let why = ''; for (let k = 12; k <= i; k++) { const n = decide(l, k, s); if (n.in && !s.in) why = n.why; s = n; } return { in: s.in, age: s.age, why }; };
const overMean = 'Prezzo sopra la media', underMean = 'Prezzo sotto la media';
export function begin(prices: Map<string, Candle[]>, n: number, today: string): Race | null {
  const sleeves: Sleeve[] = [], moves: Move[] = [];
  for (const [id, l] of prices) { const i = l.length - 1; const m = mean(l, i, n); if (!m || diffDays(l[i][0], today) > 21) continue; const [d, p] = l[i]; const buy = p > m, s = seatAt(l, i); sleeves.push({ id, d, p, hold: 1 - COST, in: buy, rule: buy ? 1 - COST : 1, seat: { in: s.in, age: s.age }, candle: s.in ? 1 - COST : 1 }); if (buy) moves.push({ d, id, buy, p, who: 'media', why: overMean }); if (s.in) moves.push({ d, id, buy: true, p, who: 'candele', why: s.why }); }
  return sleeves.length ? { start: today, sleeves, moves } : null;
}
/** Aggiunge solo le candele nuove. Null se non c'e' nulla di nuovo. */
export function advance(r: Race, prices: Map<string, Candle[]>, n: number): Race | null {
  let moved = false; const moves = [...r.moves];
  const sleeves = r.sleeves.map((s) => {
    const l = prices.get(s.id) ?? []; let k = -1; for (let i = l.length - 1; i >= 0; i--) if (l[i][0] <= s.d) { k = i; break; } let x = s;
    // Dentro la stessa serie si usa il suo prezzo: dividendi e frazionamenti riscrivono anche il passato. Se la serie parte dopo, vale il prezzo salvato.
    for (let i = k + 1; i < l.length; i++) {
      const [d, p] = l[i]; const g = p / (i === 0 ? s.p : l[i - 1][1]); const m = mean(l, i, n); const now = m === null ? x.in : p > m; const seat = decide(l, i, x.seat); const f1 = now !== x.in, f2 = seat.in !== x.seat.in;
      x = { ...x, d, p, hold: x.hold * g, in: now, rule: x.rule * (x.in ? g : 1) * (f1 ? 1 - COST : 1), seat: { in: seat.in, age: seat.age }, candle: x.candle * (x.seat.in ? g : 1) * (f2 ? 1 - COST : 1) };
      if (f1) moves.push({ d, id: s.id, buy: now, p, who: 'media', why: now ? overMean : underMean }); if (f2) moves.push({ d, id: s.id, buy: seat.in, p, who: 'candele', why: seat.why }); moved = true;
    } return x;
  });
  return moved ? { ...r, sleeves, moves: moves.sort((a, b) => a.d.localeCompare(b.d)).slice(-600) } : null;
}
export interface Result { candle: number; rule: number; hold: number; candleIn: number; ruleIn: number; n: number; days: number; last: string }
export function result(r: Race): Result { const n = r.sleeves.length, last = r.sleeves.map((s) => s.d).sort().at(-1)!; const avg = (f: (s: Sleeve) => number) => sum(r.sleeves.map(f)) / n - 1; return { candle: avg((s) => s.candle), rule: avg((s) => s.rule), hold: avg((s) => s.hold), candleIn: r.sleeves.filter((s) => s.seat.in).length, ruleIn: r.sleeves.filter((s) => s.in).length, n, days: Math.max(0, diffDays(r.start, last)), last }; }
/** Solo candele plausibili e in ordine: il file pubblico non e' sotto il controllo del telefono. */
export const parseBtc = (o: unknown): Candle[] => { const l = (Array.isArray(o) ? o : []).filter(isCandle).filter((x) => x[1] > 100 && x[1] < 1e8).slice(-500); return l.every((x, i) => !i || (x[0] > l[i - 1][0] && x[1] / l[i - 1][1] < 2 && x[1] / l[i - 1][1] > 0.4)) ? l : []; };
