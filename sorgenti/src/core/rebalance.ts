import { sum } from './dates';
import type { Row } from './invest';

/** Stesso scarto usato per i giudizi: un quarto dell'obiettivo, almeno un punto. */
export const bandOf = (target: number) => Math.max(1, target * 0.25);
export const unitsOf = (r: Pick<Row, 'qty'>) => Number(r.qty.replace(/\./g, '').replace(',', '.')) || 0;
/** Mesi perche' un titolo torni nel suo scarto comprando solo altro. Prezzi fermi. Null se non succede in dieci anni. */
export function dilute(value: number, total: number, target: number, monthly: number): number | null {
  const lim = (target + bandOf(target)) / 100; if (value <= lim * total) return 0; if (monthly <= 0 || target <= 0) return null; const k = Math.ceil((value / lim - total) / monthly); return k > 120 ? null : k;
}
export interface Sale { cents: number; share: number; gain: number; fee: number | null; severe: number; months: number | null }
/** Vendere una parte: guadagno o perdita di quella parte, commissione nota e le due alternative. Le imposte non si calcolano. */
export function sale(r: Row, cents: number, total: number, target: number, o: { fee: number | null; drop: number; monthly: number }): Sale | null {
  if (!r.value || cents <= 0) return null; const share = Math.min(1, cents / r.value); return { cents, share, gain: Math.round(r.gain * share), fee: o.fee, severe: Math.round((cents * o.drop) / 100), months: dilute(r.value, total, target, o.monthly) };
}
export interface Step1 { name: string; qty: number; cents: number }
export interface Path { months: number | null; first: Step1[]; buys: Step1[]; spent: number; left: number; after: { name: string; was: number; now: number; target: number }[]; blocked: string[] }
/** Quote intere da comprare con i prossimi versamenti per avvicinarsi ai pesi scelti, senza vendere. Ogni mese si compra cio' che manca di piu'; se costa troppo si aspetta il mese dopo. */
export function path(rows: Row[], other: number, targets: Record<string, number>, monthly: number, max = 120): Path {
  const l = rows.filter((r) => targets[r.name] !== undefined && r.value).map((r) => ({ name: r.name, value: r.value!, price: unitsOf(r) ? r.value! / unitsOf(r) : 0, target: targets[r.name], qty: 0 })); const start = sum(rows.map((r) => r.value ?? 0)) + other; let T = start, cash = 0, months: number | null = null; let first: Step1[] = [];
  const w = (x: (typeof l)[number]) => (T ? (x.value / T) * 100 : 0); const fine = () => l.every((x) => Math.abs(w(x) - x.target) <= bandOf(x.target)); const blocked = rows.filter((r) => targets[r.name] && (!r.value || !unitsOf(r))).map((r) => r.name);
  const steps = () => l.filter((x) => x.qty).map((x) => ({ name: x.name, qty: x.qty, cents: Math.round(x.qty * x.price) })); if (l.length && fine()) months = 0;
  for (let m = 1; months === null && l.length && monthly > 0 && m <= max; m++) {
    cash += monthly;
    for (let g = 0; g < 500; g++) { const need = l.filter((x) => x.price > 0).map((x) => ({ x, gap: (x.target / 100) * (T + cash) - x.value })).filter((k) => k.gap > k.x.price / 2).sort((a, b) => b.gap - a.gap)[0]; if (!need || need.x.price > cash) break; need.x.qty++; need.x.value += need.x.price; T += need.x.price; cash -= need.x.price; }
    if (m === 1) first = steps(); if (fine()) months = m;
  }
  const buys = steps(); return { months, first, buys, spent: sum(buys.map((b) => b.cents)), left: Math.round(cash), after: l.map((x) => ({ name: x.name, was: start ? (rows.find((r) => r.name === x.name)!.value! / start) * 100 : 0, now: w(x), target: x.target })), blocked };
}
