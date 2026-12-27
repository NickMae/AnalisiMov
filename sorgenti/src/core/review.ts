import { inMonth, totals, type Recurring } from './analysis';
import type { Category, Item } from './categories';
import { addDays, addMonths, diffDays, median, sameDay, sum } from './dates';
import type { FinMove } from './finmov';

export interface Review { ym: string; in: number; out: number; rate: number | null; usual: number | null; diff: number | null; up: { name: string; diff: number; now: number }[]; down: { name: string; diff: number; now: number }[]; big: Item[]; fresh: { label: string; cents: number }[]; begun: string[]; quiet: string[] }
/** Un mese in breve. "Di solito" e' la mediana degli altri mesi completi: con meno di tre non c'e' confronto. */
export function review(items: Item[], cats: Category[], full: string[], rec: Recurring[], ym: string): Review | null {
  if (!full.includes(ym)) return null; const now = inMonth(items, ym); const t = totals(now, cats); const past = full.filter((m) => m < ym).slice(-6); const enough = past.length >= 3; const spend = cats.filter((c) => c.group === 'spesa'); const of = (m: string, c: string) => -sum(inMonth(items, m).filter((i) => i.cat === c).map((i) => i.cents));
  const usual = enough ? median(past.map((m) => totals(inMonth(items, m), cats).out)) : null; const d = enough ? spend.map((c) => { const n = of(ym, c.id); return { name: c.name, now: n, diff: Math.round(n - median(past.map((m) => of(m, c.id)))) }; }).filter((x) => Math.abs(x.diff) >= 2000) : [];
  const G = new Map(cats.map((c) => [c.id, c.group])); const mine = now.filter((i) => i.cents < 0 && !i.inner && G.get(i.cat) === 'spesa'); const known = new Set(items.filter((i) => i.date < ym + '-01').map((i) => i.shop)); const fresh = new Map<string, { label: string; cents: number }>(); if (past.length) for (const i of mine) if (i.shop && !known.has(i.shop)) { const x = fresh.get(i.shop) ?? { label: i.label, cents: 0 }; x.cents -= i.cents; fresh.set(i.shop, x); }
  const first = (r: Recurring) => items.filter((i) => r.keys.includes(i.key)).map((i) => i.date).sort()[0] ?? ''; const paid = rec.filter((r) => r.cents < 0 && r.fixed && !r.guess);
  return { ym, in: t.in, out: t.out, rate: t.in > 0 ? ((t.in - t.out) / t.in) * 100 : null, usual, diff: usual === null ? null : Math.round(t.out - usual), up: d.filter((x) => x.diff > 0).sort((a, b) => b.diff - a.diff).slice(0, 3), down: d.filter((x) => x.diff < 0).sort((a, b) => a.diff - b.diff).slice(0, 2), big: [...mine].sort((a, b) => a.cents - b.cents).slice(0, 3), fresh: [...fresh.values()].sort((a, b) => b.cents - a.cents).slice(0, 4), begun: past.length ? paid.filter((r) => first(r).startsWith(ym)).map((r) => r.label) : [], quiet: paid.filter((r) => !r.active && r.last.startsWith(addMonths(ym, -1))).map((r) => r.label) };
}
/** Spese per cui l'utente aspetta un rimborso. Chiuse da sole quando l'accredito viene collegato alla spesa. */
export type Waiting = Record<string, { at: string; cents: number }>;
export function waiting(w: Waiting, items: Item[], now: string): { item: Item; cents: number; days: number; got: number; maybe: Item[] }[] {
  return Object.entries(w).flatMap(([key, x]) => { const item = items.find((i) => i.key === key); if (!item) return []; const got = sum(items.filter((i) => i.refundOf === key).map((i) => i.cents)); if (got >= x.cents) return []; const maybe = items.filter((i) => i.cents > 0 && !i.inner && !i.refundOf && !i.over?.notRefund && i.date >= item.date && (i.shop === item.shop || i.cents === x.cents)).slice(0, 3); return [{ item, cents: x.cents, days: Math.max(0, diffDays(x.at.slice(0, 10), now)), got, maybe }]; }).sort((a, b) => b.days - a.days);
}
export interface Coupon { name: string; date: string; net: number }
/** Incassi raggruppati per titolo e giorno, al netto delle ritenute. */
export function coupons(moves: FinMove[]): Coupon[] { const m = new Map<string, Coupon>(); for (const x of moves) if (x.booked && (x.kind === 'dividendo' || x.kind === 'ritenuta')) { const n = x.name ?? x.full; const k = x.date + '|' + n; const c = m.get(k) ?? { name: n, date: x.date, net: 0 }; c.net += x.cents; m.set(k, c); } return [...m.values()].filter((c) => c.net !== 0).sort((a, b) => b.date.localeCompare(a.date)); }
/** Ripete le date dell'ultimo anno per i titoli che si possiedono ancora. Ipotesi dichiarata: importi e date li decide la societa'. */
export function expected(l: Coupon[], held: (n: string) => boolean, now: string): Coupon[] { const from = addDays(sameDay(now, -12), 0); return l.filter((c) => c.date > from && c.date <= now && c.net > 0 && held(c.name)).map((c) => ({ ...c, date: sameDay(c.date, 12) })).sort((a, b) => a.date.localeCompare(b.date)); }
/** Capitale che coprirebbe le spese con un prelievo annuo dato, e anni per arrivarci versando ogni mese. Valori ai prezzi di oggi. */
export function freedom(spendMonth: number, have: number, save: number, draw: number, rate: number): { target: number; pct: number; years: number | null } {
  const target = draw > 0 ? (spendMonth * 12 * 100) / draw : Infinity; const r = Math.pow(1 + rate / 100, 1 / 12) - 1; let v = have, k = 0; while (v < target && k < 720) { v = v * (1 + r) + save; k++; } return { target: Math.round(target), pct: target > 0 && Number.isFinite(target) ? Math.min(100, (have / target) * 100) : 0, years: v >= target ? k / 12 : null };
}
/** Rendimento di un indice tra due date, in euro. Null se manca un prezzo entro 10 giorni o il cambio. */
export function market(s: { d: string[]; c: number[]; cur: 'EUR' | 'USD' } | undefined, from: string, to: string, fx: (d: string) => number | null): number | null {
  if (!s) return null; const at = (d: string) => { let i = -1; for (let k = 0; k < s.d.length && s.d[k] <= d; k++) i = k; if (i < 0 || diffDays(s.d[i], d) > 10) return null; if (s.cur === 'EUR') return s.c[i]; const f = fx(s.d[i]); return f ? s.c[i] / f : null; }; const a = at(from), b = at(to); return a && b ? b / a - 1 : null;
}
