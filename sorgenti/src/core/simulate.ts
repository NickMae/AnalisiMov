import { inMonth, totals } from './analysis';
import type { Category, Item } from './categories';
import { addDays, sameDay, sum } from './dates';
import type { FinMove } from './finmov';
import { upcoming, type Pac } from './pac';

const mean = (x: number[]) => (x.length ? sum(x) / x.length : 0);
/**
 * Meta' piu' fitta dei valori ordinati: descrive il mese tipo anche quando quasi meta' dei mesi e' fuori dal normale,
 * caso in cui la mediana verrebbe trascinata in alto. A parita' vince la finestra piu' bassa.
 */
export function densest(values: number[]): { center: number; spread: number } | null {
  if (values.length < 3) return null; const s = [...values].sort((a, b) => a - b); const h = Math.ceil(s.length / 2); let at = 0;
  for (let i = 1; i + h <= s.length; i++) if (s[i + h - 1] - s[i] < (s[at + h - 1] - s[at]) - 1e-9) at = i;
  const w = s.slice(at, at + h); return { center: mean(w), spread: w[h - 1] - w[0] };
}
/** Un mese e' anomalo se supera il mese tipo di oltre il 35%, o di due volte l'ampiezza dei mesi simili quando sono gia' variabili. */
export const isHigh = (v: number, d: { center: number; spread: number }) => v > d.center + Math.max(0.35 * Math.abs(d.center), 2 * d.spread);

export interface Why { name: string; extra: number }
export interface MonthView { ym: string; in: number; out: number; oddIn: boolean; oddOut: boolean; auto: { in: boolean; out: boolean }; why: Why[]; top: { label: string; cents: number }[] }
export type Choice = Record<string, boolean>;
/** Classifica i mesi completi. `choice` ("out:2026-10") sono le correzioni dell'utente e vincono sempre. */
export function reviewMonths(items: Item[], cats: Category[], full: string[], choice: Choice): MonthView[] {
  const list = full.slice(-24); const t = list.map((ym) => ({ ym, l: inMonth(items, ym).filter((i) => !i.inner), ...totals(inMonth(items, ym), cats) })); const dOut = densest(t.map((x) => x.out)), dIn = densest(t.map((x) => x.in));
  const rows = t.map((x) => { const auto = { in: !!dIn && isHigh(x.in, dIn), out: !!dOut && isHigh(x.out, dOut) }; return { x, auto, oddIn: choice['in:' + x.ym] ?? auto.in, oddOut: choice['out:' + x.ym] ?? auto.out }; });
  const spend = cats.filter((c) => c.group === 'spesa'); const of = (l: Item[], id: string) => -sum(l.filter((i) => i.cat === id).map((i) => i.cents)); const calm = rows.filter((r) => !r.oddOut);
  return rows.map(({ x, auto, oddIn, oddOut }) => ({ ym: x.ym, in: x.in, out: x.out, oddIn, oddOut, auto,
    why: oddOut ? spend.map((c) => ({ name: c.name, extra: Math.round(of(x.l, c.id) - mean(calm.map((r) => of(r.x.l, c.id)))) })).filter((w) => w.extra > 0).sort((a, b) => b.extra - a.extra).slice(0, 3) : [],
    top: oddOut ? x.l.filter((i) => i.cents < 0).sort((a, b) => a.cents - b.cents).slice(0, 3).map((i) => ({ label: i.label, cents: -i.cents })) : [] }));
}
export interface Typical { in: number; out: number; net: number; sigma: number; n: number; nIn: number; nOut: number; plain: number }
/** Mese tipo: media dei soli mesi normali. `sigma` e' la variabilita' del risparmio, mai sotto il 5% delle uscite. `plain`: media ingenua, per confronto. */
export function typical(rows: MonthView[]): Typical | null {
  const i = rows.filter((r) => !r.oddIn), o = rows.filter((r) => !r.oddOut); if (!i.length || !o.length) return null;
  const vin = mean(i.map((r) => r.in)), vout = mean(o.map((r) => r.out)); const variance = (l: number[], m: number) => (l.length > 1 ? sum(l.map((x) => (x - m) ** 2)) / (l.length - 1) : (0.2 * m) ** 2);
  const s = Math.sqrt(variance(i.map((r) => r.in), vin) + variance(o.map((r) => r.out), vout));
  return { in: vin, out: vout, net: vin - vout, sigma: Math.max(s, 0.05 * vout), n: Math.min(i.length, o.length), nIn: i.length, nOut: o.length, plain: mean(rows.map((r) => r.in - r.out)) };
}
/** Uscite regolari dal conto Fineco che non passano dai movimenti Intesa: fondo pensione e costi. */
export function finecoRegular(moves: FinMove[], imports: { from: string | null; to: string | null; account?: string }[]): { pension: number; costs: number } {
  const days = new Map<string, number>(); for (const i of imports) if (i.from && i.to) { const k = i.account ?? ''; days.set(k, Math.max(days.get(k) ?? 0, (Date.parse(i.to) - Date.parse(i.from)) / 86400000)); } const months = Math.max(...days.values(), 0) / 30.44; const booked = moves.filter((m) => m.booked);
  const p = booked.filter((m) => m.kind === 'pensione' && m.cents < 0); const last = [...p].sort((a, b) => b.date.localeCompare(a.date)); const end = imports.map((i) => i.to ?? '').sort().at(-1) ?? '';
  const regular = last.length >= 2 && last[0].date >= addDays(end || '2000-01-01', -45); const by = new Map<string, number>(); for (const m of last.slice(0, 12)) by.set(m.date.slice(0, 7), (by.get(m.date.slice(0, 7)) ?? 0) - m.cents);
  return { pension: regular ? Math.round(mean([...by.values()])) : 0, costs: months >= 1.5 ? Math.max(0, Math.round(-sum(booked.filter((m) => m.kind === 'costo').map((m) => m.cents)) / months)) : 0 };
}
export interface Extra { id: string; name: string; date: string; cents: number; yearly?: boolean }
export interface SimInput { from: string; to: string; cash: number; invested: number; pension: number; in: number; out: number; sigma: number; n: number; pacs: Pac[]; toPension: number; costs: number; extras: Extra[]; invRate: [number, number, number]; penRate: [number, number, number] }
export interface Step { date: string; cash: [number, number, number]; inv: [number, number, number]; pen: [number, number, number]; total: [number, number, number] }
/** Mesi interi tra due date, arrotondati al giorno uguale o precedente. */
export const monthsBetween = (a: string, b: string) => { let k = 0; while (k < 720 && sameDay(a, k + 1) <= b) k++; return k; };
/**
 * Un passo al mese, tre linee: prudente, centrale, favorevole. L'incertezza del conto cresce con il tempo per due motivi:
 * i mesi oscillano (radice dei mesi) e il mese tipo e' stimato su pochi mesi (in proporzione ai mesi). 1,28 lascia fuori circa un caso su dieci per lato.
 */
export function simulate(x: SimInput): Step[] {
  const N = monthsBetween(x.from, x.to); const due = upcoming(x.pacs, addDays(x.from, 1), x.to); const rate = (r: number) => Math.pow(1 + r / 100, 1 / 12);
  const ex = x.extras.flatMap((e) => (e.yearly ? Array.from({ length: 61 }, (_, k) => ({ ...e, date: sameDay(e.date, 12 * k) })) : [e])).filter((e) => e.date > x.from && e.date <= x.to);
  const three = (v: number): [number, number, number] => [v, v, v]; const out: Step[] = [{ date: x.from, cash: three(x.cash), inv: three(x.invested), pen: three(x.pension), total: three(x.cash + x.invested + x.pension) }];
  let mid = x.cash; let inv = three(x.invested), pen = three(x.pension); let a = x.from;
  for (let k = 1; k <= N; k++) {
    const b = sameDay(x.from, k); const buys = due.filter((d) => d.date > a && d.date <= b); const put = sum(buys.map((d) => d.cents)); const fees = sum(buys.map((d) => d.pac.fee)); const extra = sum(ex.filter((e) => e.date > a && e.date <= b).map((e) => e.cents));
    mid += x.in - x.out - put - fees - x.toPension - x.costs + extra; const band = 1.28 * x.sigma * Math.sqrt(k + (k * k) / Math.max(1, x.n));
    inv = inv.map((v, i) => v * rate(x.invRate[i]) + put) as typeof inv; pen = pen.map((v, i) => v * rate(x.penRate[i]) + x.toPension) as typeof pen;
    const cash: Step['cash'] = [mid - band, mid, mid + band]; const r = (t: [number, number, number]) => t.map(Math.round) as [number, number, number]; const c = r(cash), i = r(inv), p = r(pen); out.push({ date: b, cash: c, inv: i, pen: p, total: [0, 1, 2].map((j) => c[j] + i[j] + p[j]) as [number, number, number] }); a = b;
  }
  return out;
}
