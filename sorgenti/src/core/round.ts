import type { Category, Item } from './categories';
import { sum } from './dates';

/** Arrotondamento delle spese (come fanno gli "spiccioli" di altre app): quanto si metterebbe da parte al mese. Solo conti, nessun movimento di denaro. */
export function roundUp(items: Item[], cats: Category[], full: string[], step: number): { month: number; year: number; n: number } | null {
  const m = full.slice(-6); if (!m.length || step <= 0) return null; const kind = new Map(cats.map((c) => [c.id, c.group])); const l = items.filter((i) => i.cents < 0 && kind.get(i.cat) === 'spesa' && m.includes(i.date.slice(0, 7))); const tot = sum(l.map((i) => { const r = -i.cents % step; return r ? step - r : 0; }));
  return { month: Math.round(tot / m.length), year: Math.round((tot / m.length) * 12), n: Math.round(l.length / m.length) };
}
