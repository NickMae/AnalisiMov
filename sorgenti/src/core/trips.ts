import type { Recurring } from './analysis';
import type { Category, Item } from './categories';
import { diffDays, sum } from './dates';

/** Un viaggio o un evento: tutte le spese del periodo, tolte quelle fisse e quelle escluse, piu' quelle aggiunte a mano (per esempio i voli pagati prima). */
export interface Trip { id: string; name: string; from: string; to: string; limit?: number; skip?: string[]; add?: string[]; people?: number }
export interface TripView { t: Trip; items: Item[]; total: number; before: number; days: number; gone: number; perDay: number; cats: { cat: Category; cents: number }[]; top: { date: string; cents: number } | null; left: number | null; leftDay: number | null }
export function trip(t: Trip, items: Item[], cats: Category[], rec: Recurring[], today: string): TripView {
  const kind = new Map(cats.map((c) => [c.id, c.group])); const fixed = new Set(rec.filter((r) => r.active).flatMap((r) => r.keys)); const skip = new Set(t.skip), add = new Set(t.add);
  const l = items.filter((i) => kind.get(i.cat) === 'spesa' && !skip.has(i.key) && (add.has(i.key) || (i.date >= t.from && i.date <= t.to && !fixed.has(i.key)))); const during = l.filter((i) => i.date >= t.from && i.date <= t.to);
  const days = diffDays(t.from, t.to) + 1; const gone = Math.max(0, Math.min(days, diffDays(t.from, today) + 1)); const total = 0 - sum(l.map((i) => i.cents)); const before = total + sum(during.map((i) => i.cents)); const by = new Map<string, number>(); for (const i of during) by.set(i.date, (by.get(i.date) ?? 0) - i.cents); const best = [...by].sort((a, b) => b[1] - a[1])[0];
  const left = t.limit ? t.limit - total : null;
  return { t, items: l.sort((a, b) => b.date.localeCompare(a.date)), total, before, days, gone, perDay: gone ? Math.round((total - before) / gone) : 0, cats: cats.map((cat) => ({ cat, cents: 0 - sum(l.filter((i) => i.cat === cat.id).map((i) => i.cents)) })).filter((x) => x.cents > 0).sort((a, b) => b.cents - a.cents), top: best && best[1] > 0 ? { date: best[0], cents: best[1] } : null, left, leftDay: left !== null && gone < days && left > 0 ? Math.floor(left / (days - gone)) : null };
}
/** Viaggi riconoscibili dai movimenti: almeno due spese "Viaggi" a meno di dieci giorni l'una dall'altra, su almeno due giorni e per almeno 150 euro. */
export function findTrips(items: Item[], known: Trip[], rec: Recurring[]): { from: string; to: string; cents: number }[] {
  const fixed = new Set(rec.flatMap((r) => r.keys)); const l = items.filter((i) => i.cat === 'viaggi' && i.cents < 0 && !fixed.has(i.key)).sort((a, b) => a.date.localeCompare(b.date)); const out: Item[][] = [];
  for (const i of l) { const g = out.at(-1); if (g && diffDays(g.at(-1)!.date, i.date) <= 9) g.push(i); else out.push([i]); }
  return out.map((g) => ({ from: g[0].date, to: g.at(-1)!.date, cents: 0 - sum(g.map((i) => i.cents)) })).filter((g) => g.from < g.to && g.cents >= 15000 && !known.some((k) => k.from <= g.to && k.to >= g.from)).reverse().slice(0, 3);
}
