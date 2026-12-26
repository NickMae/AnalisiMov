import type { Snapshot } from './db';
import { addDays } from './dates';
import type { Outcome } from './reconcile';
import { covered, FINECO, isFineco, JAR, pensionOf, portfolio, type AccountLine, type Period } from './wealth';

export interface Statement { id: number; account: string; cents: number; date: string; at: string; computed: number | null }
export interface Point { d: string; v: number }
/** Saldi giorno per giorno all'indietro dal saldo dichiarato, fin dove i file coprono ogni giorno. */
export function accountHistory(line: AccountLine, o: Outcome, periods: Period[]): Point[] {
  if (!line.declared || line.cents === null || isFineco(line.id)) return [];
  const flows = new Map<string, number>();
  for (const m of o.active) { const c = line.id === JAR ? (m.kind === 'salvadanaio' ? -m.cents : 0) : m.account === line.id ? m.cents : 0; if (c) flows.set(m.eff, (flows.get(m.eff) ?? 0) + c); }
  const starts = periods.map((p) => p.from).filter((x): x is string => !!x).sort();
  const base = line.declared.date;
  const last = periods.map((p) => p.to).filter((x): x is string => !!x).sort().at(-1) ?? base;
  let start = starts.find((s) => covered(s, base < last ? base : last, periods)) ?? base;
  if (start > base) start = base;
  const out: Point[] = [];
  let v = line.declared.cents;
  for (let d = base; d >= start; d = addDays(d, -1)) { out.push({ d, v }); v -= flows.get(d) ?? 0; }
  out.reverse();
  v = line.declared.cents;
  for (let d = addDays(base, 1); d <= line.asOf!; d = addDays(d, 1)) { v += flows.get(d) ?? 0; out.push({ d, v }); }
  return out;
}
export interface FinPoint extends Point { titles: number | null; pension: number }
const sorted = <T extends { date: string; at: string }>(l: T[]) => [...l].sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at));
/** Valore di un conto Fineco nei soli giorni in cui e' noto. */
export function finecoHistory(statements: Statement[], snaps: Snapshot[], id = FINECO): FinPoint[] {
  const st = sorted(statements.filter((s) => s.account === id)), pe = sorted(statements.filter((s) => s.account === pensionOf(id))), sn = sorted(snaps.filter((s) => (s.account ?? FINECO) === id));
  const at = <T extends { date: string }>(l: T[], d: string) => l.filter((x) => x.date <= d).at(-1);
  return [...new Set([...st, ...sn].map((s) => s.date))].sort().map((d) => {
    const titles = portfolio(at(sn, d))?.value ?? null, pension = at(pe, d)?.cents ?? 0; const s = at(st, d);
    if (!s) return { d, v: (titles ?? 0) + pension, titles, pension };
    const then = portfolio(at(sn, s.date))?.value ?? null;
    return { d, v: then === null || titles === null ? s.cents : s.cents - then + titles, titles, pension };
  });
}
/** Piu' conti insieme, da quando sono tutti noti. */
export function finecoTogether(list: FinPoint[][]): FinPoint[] {
  const l = list.filter((x) => x.length); if (!l.length) return []; const start = l.map((x) => x[0].d).sort().at(-1)!;
  return [...new Set(l.flatMap((x) => x.map((p) => p.d)).filter((d) => d >= start))].sort().map((d) => { const p = l.map((x) => x.filter((y) => y.d <= d).at(-1)!); return { d, v: p.reduce((a, x) => a + x.v, 0), titles: p.some((x) => x.titles !== null) ? p.reduce((a, x) => a + (x.titles ?? 0), 0) : null, pension: p.reduce((a, x) => a + x.pension, 0) }; });
}
/** Somma le serie dal primo giorno in cui tutte sono note. */
export function combine(series: Point[][]): Point[] {
  const s = series.filter((x) => x.length);
  if (!s.length) return [];
  const start = s.map((x) => x[0].d).sort().at(-1)!, end = s.map((x) => x.at(-1)!.d).sort().at(-1)!;
  const idx = s.map(() => 0); const out: Point[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push({ d, v: s.reduce((a, x, i) => { while (idx[i] + 1 < x.length && x[idx[i] + 1].d <= d) idx[i]++; return a + x[idx[i]].v; }, 0) });
  return out;
}
