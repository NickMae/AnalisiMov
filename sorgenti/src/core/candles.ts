/** Una candela: giorno, chiusura, apertura, massimo, minimo. */
export type Candle = [string, number, number, number, number];
export interface Sign { name: string; up: boolean }
const NAMES: [string, boolean][] = [['Martello', true], ['Uomo appeso', false], ['Stella cadente', false], ['Martello rovesciato', true], ['Engulfing rialzista', true], ['Engulfing ribassista', false], ['Harami rialzista', true], ['Harami ribassista', false], ['Doji dopo un calo', true], ['Doji dopo un rialzo', false], ['Stella del mattino', true], ['Stella della sera', false], ['Tre soldati bianchi', true], ['Tre corvi neri', false], ['Piercing line', true], ['Nuvola scura', false]];
export const FIGURES = NAMES.length;
/** Figure classiche che si completano con la candela `i`. Guarda solo le candele fino a `i`. */
export function signs(l: Candle[], i: number): Sign[] {
  if (i < 12) return []; const C = (k: number) => l[k][1], O = (k: number) => l[k][2]; const body = (k: number) => Math.abs(C(k) - O(k)); const avg = (k: number, f: (j: number) => number) => { let s = 0; for (let j = k - 9; j <= k; j++) s += f(j); return s / 10; };
  const at = (k: number) => { const m = avg(k, C), r = l[k][3] - l[k][4] + 1e-12; return { o: O(k), c: C(k), b: body(k), r, up: C(k) > O(k), dn: C(k) < O(k), low: Math.min(O(k), C(k)) - l[k][4], top: l[k][3] - Math.max(O(k), C(k)), fall: C(k) < m, rise: C(k) > m, wide: body(k) > avg(k, body) }; };
  const a = at(i), p = at(i - 1), q = at(i - 2); const pin = a.top < 0.3 * a.b + 0.05 * a.r && a.b > 0 && a.low > 2 * a.b, cap = a.low < 0.3 * a.b + 0.05 * a.r && a.b > 0 && a.top > 2 * a.b, half = (p.o + p.c) / 2, mid = (q.o + q.c) / 2;
  const on = [a.fall && pin, a.rise && pin, a.rise && cap, a.fall && cap, p.fall && p.dn && a.up && a.o <= p.c && a.c >= p.o && a.b > p.b, p.rise && p.up && a.dn && a.o >= p.c && a.c <= p.o && a.b > p.b, p.fall && p.dn && a.up && p.wide && a.o > p.c && a.c < p.o, p.rise && p.up && a.dn && p.wide && a.o < p.c && a.c > p.o, a.fall && a.b < 0.05 * a.r, a.rise && a.b < 0.05 * a.r,
    q.fall && q.c < q.o && q.wide && p.b < 0.5 * q.b && a.up && a.c > mid, q.rise && q.c > q.o && q.wide && p.b < 0.5 * q.b && a.dn && a.c < mid, a.up && p.up && q.up && a.c > p.c && p.c > q.c && a.b > 0.6 * a.r && p.b > 0.6 * p.r, a.dn && p.dn && q.dn && a.c < p.c && p.c < q.c && a.b > 0.6 * a.r && p.b > 0.6 * p.r, p.fall && p.dn && p.wide && a.up && a.o < p.c && a.c > half && a.c < p.o, p.rise && p.up && p.wide && a.dn && a.o > p.c && a.c < half && a.c > p.o];
  return NAMES.flatMap(([name, up], k) => (on[k] ? [{ name, up }] : []));
}
/** Dopo tante candele senza una nuova figura favorevole, si esce. */
export const PATIENCE = 10;
export interface Seat { in: boolean; age: number }
/** Piu' figure al rialzo che al ribasso: dentro. Il contrario: fuori. Pari o nessuna: si resta com'e', ma non oltre la pazienza. */
export function decide(l: Candle[], i: number, s: Seat): Seat & { why: string } {
  const f = signs(l, i); const n = f.filter((x) => x.up).length * 2 - f.length; if (n > 0) return { in: true, age: 0, why: f.find((x) => x.up)!.name }; if (n < 0) return { in: false, age: 0, why: f.find((x) => !x.up)!.name };
  const age = s.age + 1; return s.in && age >= PATIENCE ? { in: false, age: 0, why: `Nessuna figura al rialzo da ${PATIENCE} candele` } : { in: s.in, age, why: '' };
}
export const isCandle = (x: unknown): x is Candle => Array.isArray(x) && x.length === 5 && /^\d{4}-\d{2}-\d{2}$/.test(x[0]) && x.slice(1).every((v) => typeof v === 'number' && v > 0) && x[3] >= Math.max(x[1], x[2]) * 0.999 && x[4] <= Math.min(x[1], x[2]) * 1.001;
