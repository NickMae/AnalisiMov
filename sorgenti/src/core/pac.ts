import { addDays, diffDays, sameDay, sum } from './dates';

/** `qty`: il piano compra un numero fisso di quote e `cents` e' solo la stima della spesa. */
export interface Step { from: string; cents: number; qty?: number }
/** Piano di accumulo scritto dall'utente. Descrive un'intenzione: le quote reali restano quelle lette da Fineco. */
export interface Pac {
  id: string; name: string; account: string; start: string; every: number; end?: string; fee: number; note?: string;
  /** Importo della rata a partire da una data: un cambio non riscrive il passato. */
  steps: Step[];
  /** Pause, estremi compresi. Senza `to` la pausa e' in corso. */
  pauses: { from: string; to?: string }[];
}
export const EVERY: Record<number, string> = { 1: 'ogni mese', 2: 'ogni 2 mesi', 3: 'ogni 3 mesi', 6: 'ogni 6 mesi', 12: 'ogni anno' };
export const amountAt = (p: Pac, d: string) => [...p.steps].sort((a, b) => a.from.localeCompare(b.from)).reduce((v, s) => (s.from <= d ? s.cents : v), Math.max(0, p.steps[0]?.cents ?? 0));
export const stepAt = (p: Pac, d: string) => [...p.steps].sort((a, b) => a.from.localeCompare(b.from)).reduce<Step | undefined>((v, s) => (s.from <= d ? s : v), p.steps[0]);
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

export interface Buy { key: string; date: string; cents: number; qty: number }
/** Rate reali trovate nei movimenti: descrivono il passato, non cambiano patrimonio o saldi. */
export interface Real { found: Buy[]; paid: number; qty: number; missing: string[]; outside: number; outsideCents: number; other: Buy[]; from: string; maybe: { buy: Buy; date: string; level: 'probabile' | 'dubbia'; why: string }[] }
/**
 * Data e quantita' simili non bastano a dire che un acquisto e' una rata: diventano una proposta in `maybe`, da confermare. Conta come rata solo cio'
 * che l'utente ha collegato (`own` true) oppure, se ha acceso la regola `rule` per quel piano, l'unico acquisto compatibile con quella data.
 * A importo fisso l'addebito puo' variare del 40% perche' la banca arrotonda alle quote intere.
 */
export function match(p: Pac, buys: Buy[], periods: { from: string; to: string }[], now: string, own: Record<string, boolean>, rule = false): Real | null {
  if (!periods.length) return null;
  const known = (d: string) => periods.some((k) => k.from <= d && d <= k.to); const left = new Set(buys.filter((b) => own[b.key] === undefined)); const found = buys.filter((b) => own[b.key] === true); const missing: string[] = []; const maybe: Real['maybe'] = []; let outside = 0, outsideCents = 0;
  const mark = found.map((b) => b.date);
  for (const x of instalments(p, p.start, now)) {
    if (mark.some((d) => Math.abs(diffDays(d, x.date)) <= 10)) continue;
    const step = stepAt(p, x.date); const fit = [...left].filter((b) => Math.abs(diffDays(b.date, x.date)) <= 10 && (step?.qty ? b.qty === step.qty : Math.abs(b.cents / x.cents - 1) <= 0.4)).sort((a, b) => Math.abs(diffDays(a.date, x.date)) - Math.abs(diffDays(b.date, x.date))); const ok = fit[0];
    if (ok && rule && fit.length === 1) { found.push(ok); left.delete(ok); } else if (ok) { left.delete(ok); maybe.push({ buy: ok, date: x.date, level: fit.length === 1 ? 'probabile' : 'dubbia', why: fit.length === 1 ? 'unico acquisto compatibile vicino alla data' : `${fit.length} acquisti compatibili vicino alla data` }); } else if (!known(x.date)) { outside++; outsideCents += x.cents; } else if (diffDays(x.date, now) > 10 && known(addDays(x.date, 7))) missing.push(x.date);
  }
  found.sort((a, b) => a.date.localeCompare(b.date)); const from = periods.map((k) => k.from).sort()[0];
  return { found, paid: sum(found.map((b) => b.cents)), qty: sum(found.map((b) => b.qty)), missing, outside, outsideCents, other: buys.filter((b) => !found.includes(b) && !maybe.some((m) => m.buy === b)), from, maybe };
}
/** Un piano a quote non ha un importo fisso: lo stima dal prezzo piu' recente noto. */
export const priced = (p: Pac, unit: number | null): Pac => (p.steps.some((s) => s.qty) ? { ...p, steps: p.steps.map((s) => (s.qty ? { ...s, cents: unit === null ? s.cents : Math.max(0, Math.round(unit * s.qty) - p.fee) } : s)) } : p);
