import { sameDay, sum } from './dates';

/** Piano di accumulo scritto dall'utente. Descrive un'intenzione: le quote reali restano quelle lette da Fineco. */
export interface Pac {
  id: string; name: string; account: string; start: string; every: number; end?: string; fee: number; note?: string;
  /** Importo della rata a partire da una data: un cambio non riscrive il passato. */
  steps: { from: string; cents: number }[];
  /** Pause, estremi compresi. Senza `to` la pausa e' in corso. */
  pauses: { from: string; to?: string }[];
}
export const EVERY: Record<number, string> = { 1: 'ogni mese', 2: 'ogni 2 mesi', 3: 'ogni 3 mesi', 6: 'ogni 6 mesi', 12: 'ogni anno' };
export const amountAt = (p: Pac, d: string) => [...p.steps].sort((a, b) => a.from.localeCompare(b.from)).reduce((v, s) => (s.from <= d ? s.cents : v), Math.max(0, p.steps[0]?.cents ?? 0));
const paused = (p: Pac, d: string) => p.pauses.some((x) => x.from <= d && (!x.to || d <= x.to));
export const isPaused = (p: Pac, d: string) => paused(p, d);
export const isOver = (p: Pac, d: string) => !!p.end && p.end < d;
/** Rate previste tra due date comprese, dal giorno di inizio. */
export function instalments(p: Pac, from: string, to: string): { date: string; cents: number }[] {
  const out: { date: string; cents: number }[] = [];
  for (let k = 0; k < 1200; k++) { const d = sameDay(p.start, k * p.every); if (d > to || (p.end && d > p.end)) break; if (d >= from && !paused(p, d)) out.push({ date: d, cents: amountAt(p, d) }); }
  return out;
}
export const nextOne = (p: Pac, now: string) => instalments(p, now, sameDay(now, p.every + 1))[0] ?? instalments(p, now, sameDay(p.start > now ? p.start : now, p.every))[0] ?? null;
export function status(p: Pac, now: string) {
  const done = instalments(p, p.start, now); const over = isOver(p, now); const stop = paused(p, now); const cents = amountAt(p, now > p.start ? now : p.start); const live = !over && !stop;
  return { count: done.length, paid: sum(done.map((x) => x.cents)), fees: done.length * p.fee, cents, over, stop, live, next: live ? nextOne(p, now) : null, monthly: live ? cents / p.every : 0, feePct: cents ? (p.fee / cents) * 100 : 0, feeYear: live ? (p.fee * 12) / p.every : 0 };
}
export const pacMonthly = (l: Pac[], now: string) => Math.round(sum(l.map((p) => status(p, now).monthly)));
export const upcoming = (l: Pac[], now: string, to: string) => l.flatMap((p) => instalments(p, now, to).map((x) => ({ ...x, pac: p }))).sort((a, b) => a.date.localeCompare(b.date));
