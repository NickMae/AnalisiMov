import { addMonths, sameDay } from './dates';
import type { Goal } from './db';
import { simulate, type Extra, type SimInput, type Step } from './simulate';

/** Una scelta di vita descritta dall'utente. Nessun valore di mercato e' inventato: i campi vuoti valgono zero. */
export interface Life { name: string; from: string; once: number; monthly: number; income: number; months: number; loan: number; rate: number; years: number; asset: number; trend: number }
export const BLANK: Life = { name: '', from: '', once: 0, monthly: 0, income: 0, months: 0, loan: 0, rate: 0, years: 0, asset: 0, trend: 0 };
export const instalment = (loan: number, rate: number, years: number) => { const n = Math.round(years * 12), i = rate / 1200; return loan <= 0 || n <= 0 ? 0 : i ? (loan * i) / (1 - Math.pow(1 + i, -n)) : loan / n; };
export const debtAt = (loan: number, rate: number, years: number, k: number) => { const n = Math.round(years * 12), i = rate / 1200; if (loan <= 0 || k >= n) return 0; if (k <= 0) return loan; return i ? loan * Math.pow(1 + i, k) - (instalment(loan, rate, years) * (Math.pow(1 + i, k) - 1)) / i : loan - (loan / n) * k; };
export interface At { years: number; cash: number; wealth: number; net: number }
export interface Outcome { at: At[]; low: { cents: number; date: string }; short: number; pay: number; goals: { name: string; ok: boolean }[] }
const YEARS = [1, 3, 5, 10];
export function live(l: Life | null, base: SimInput, goals: Goal[]): Outcome {
  const to = sameDay(base.from, 120); const ex: Extra[] = []; const pay = l ? Math.round(instalment(l.loan, l.rate, l.years)) : 0; const start = l ? (l.from > base.from ? l.from : sameDay(base.from, 1)) : base.from;
  if (l) { if (l.once) ex.push({ id: 'una', name: l.name, date: start, cents: -l.once }); for (let k = 0; k < 120; k++) { const d = sameDay(start, k); if (d > to) break; const on = !l.months || k < l.months; const c = -(on ? l.monthly + Math.round((base.in * l.income) / 100) : 0) - (k < Math.round(l.years * 12) ? pay : 0); if (c) ex.push({ id: 'm' + k, name: l.name, date: d, cents: c }); } }
  const s = simulate({ ...base, to, extras: [...base.extras, ...ex] }); const own = (x: Step, k: number) => { if (!l || x.date < start) return 0; const m = Math.max(0, k - months(base.from, start)); return l.asset * Math.pow(1 + l.trend / 100, m / 12) - debtAt(l.loan, l.rate, l.years, m); };
  let low = { cents: Infinity, date: '' }; for (const x of s) if (x.cash[1] < low.cents) low = { cents: x.cash[1], date: x.date };
  return { at: YEARS.map((y) => { const x = s[y * 12]; return { years: y, cash: x.cash[1], wealth: x.total[1], net: Math.round(x.total[1] + own(x, y * 12)) }; }), low, short: Math.max(...s.map((x) => x.short[1])), pay,
    goals: goals.filter((g) => g.date > base.from && g.date <= to).map((g) => ({ name: g.name, ok: (s.find((x) => x.date >= g.date) ?? s.at(-1)!).cash[1] >= g.target - g.have })) };
}
const months = (a: string, b: string) => { let k = 0; while (k < 120 && sameDay(a, k) < b) k++; return k; };
export const inYear = (ym: string, n: number) => addMonths(ym, n);
