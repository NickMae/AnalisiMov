import type { Recurring } from './analysis';
import type { Category, Item } from './categories';
import { dates } from './cashflow';
import { addMonths, diffDays, median, monthEnd, sum } from './dates';

/** Un tetto di spesa mensile su una o piu' categorie. `roll`: quello che avanza (o manca) passa al mese dopo. `moves`: soldi spostati da o verso un altro budget. */
export interface Budget { id: string; name: string; cats: string[]; cents: number; roll?: boolean; from: string; moves?: Record<string, number>; old?: boolean }
export interface Status { b: Budget; top: number; carry: number; spent: number; left: number; due: number; free: number; perDay: number; days: number; state: 'ok' | 'attento' | 'oltre' }
export const spentIn = (b: Budget, items: Item[], ym: string) => 0 - sum(items.filter((i) => i.date.startsWith(ym) && b.cats.includes(i.cat)).map((i) => i.cents));
/** Riporto dai mesi completi precedenti, dal mese in cui il budget e' nato. */
export function carry(b: Budget, items: Item[], full: string[], ym: string): number {
  if (!b.roll) return 0; let c = 0; for (let m = b.from; m < ym; m = addMonths(m, 1)) if (full.includes(m)) c += b.cents + (b.moves?.[m] ?? 0) - spentIn(b, items, m); return c;
}
/** `due`: pagamenti fissi che devono ancora arrivare entro il mese, gia' tolti da quanto resta libero. */
export function statusOf(b: Budget, x: { items: Item[]; full: string[]; rec: Recurring[]; asOf: string; today: string; ym: string }): Status {
  const end = monthEnd(x.ym); const c = carry(b, x.items, x.full, x.ym); const top = b.cents + c + (b.moves?.[x.ym] ?? 0); const spent = spentIn(b, x.items, x.ym); const left = top - spent;
  const due = 0 - sum(x.rec.filter((r) => r.active && r.cents < 0 && b.cats.includes(r.cat)).map((r) => (end > x.asOf ? dates(r, x.asOf, end).length : 0) * r.cents));
  const live = x.today.slice(0, 7) === x.ym; const days = live ? diffDays(x.today, end) + 1 : 0; const free = left - due; const all = Number(end.slice(8)); const gone = live ? Number(x.today.slice(8)) : all;
  const state = left < 0 ? 'oltre' : free < 0 || (top > 0 && spent / top > 0.8 && spent / top > gone / all + 0.1) ? 'attento' : 'ok';
  return { b, top, carry: c, spent, left, due, free, perDay: days > 0 && free > 0 ? Math.floor(free / days) : 0, days, state };
}
const GROUPS: [string, string[]][] = [['Spesa', ['alimentari']], ['Ristoranti', ['ristoranti']], ['Auto e trasporti', ['auto', 'trasporti']], ['Shopping e tempo libero', ['shopping', 'tempo']], ['Famiglia', ['famiglia']], ['Salute', ['salute']], ['Bollette e abbonamenti', ['bollette', 'abbonamenti']]];
/** Proposte dal mese tipico: mediana degli ultimi mesi completi, cosi' un mese strano non le sposta. */
export function propose(items: Item[], cats: Category[], full: string[], taken: string[], ym: string): Budget[] {
  const m = full.slice(-6); if (m.length < 2) return [];
  return GROUPS.map(([name, ids], k): Budget => { const own = ids.filter((id) => !taken.includes(id) && cats.some((c) => c.id === id && c.group === 'spesa')); const b: Budget = { id: `b${k}`, name, cats: own, cents: 0, from: ym }; return { ...b, cents: own.length ? Math.ceil(median(m.map((x) => spentIn(b, items, x))) / 1000) * 1000 : 0 }; }).filter((b) => b.cents >= 2000);
}
/** Spese non mensili divise per dodici: quanto mettere da parte ogni mese per non trovarle scoperte. */
export function setAside(rec: Recurring[], yearly: { name: string; cents: number; date: string }[]): { l: { label: string; cents: number; date: string; monthly: number }[]; monthly: number } {
  const l = [...rec.filter((r) => r.active && r.cents < 0 && ['trimestrale', 'semestrale', 'annuale'].includes(r.cadence)).map((r) => ({ label: r.label, cents: r.cents, date: r.next, monthly: 0 - r.monthly })), ...yearly.filter((e) => e.cents < 0).map((e) => ({ label: e.name, cents: e.cents, date: e.date, monthly: Math.round(-e.cents / 12) }))].sort((a, b) => a.date.localeCompare(b.date));
  return { l, monthly: sum(l.map((x) => x.monthly)) };
}
