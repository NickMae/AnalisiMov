import { sum } from './dates';
import { byWeek, maxDrop } from './quant';
import type { Card } from './radar';

/**
 * Chi compensa i titoli dell'utente. Si guardano solo i periodi di quattro settimane in cui i suoi titoli sono andati peggio e si misura cosa
 * ha fatto ogni altro titolo. Conta il risultato peggiore fra prima e seconda meta' della storia: chi ha tenuto una volta sola non passa.
 */
export interface Shield { card: Card; /** Media nei periodi neri, nella meta' peggiore delle due. */ hold: number; mean: number; up: number; n: number }
export interface Shields { list: Shield[]; mine: number; n: number; years: number; before: number; after: number | null; used: string[] }
/** Hanno tenuto meglio del mercato americano nei suoi mesi peggiori sia nel 1972-1998 sia nel 1999-2026 (49 settori, oro, titoli di Stato). */
export const PROVEN = new Set(['oro', 'gov-eur', 'gov-usa', 'servizi', 'consumi', 'salute']);
const STEP = 4, MIN = 60, SHARE = 0.2;
const euros = (c: Card, fx: Map<number, number> | null) => { const m = byWeek(c.s.d, c.s.c); if (c.s.cur === 'EUR') return m; if (!fx) return null; let last: number | undefined; const out = new Map<number, number>(); for (const [w, v] of [...m].sort((a, b) => a[0] - b[0])) { last = fx.get(w) ?? last; if (last) out.set(w, v / last); } return out; };
/** `fx`: dollari per un euro, per settimana. `whole`: valore di tutti i titoli. Null se la storia copre meno di meta' del valore o e' troppo corta. */
export function shields(mine: Card[], whole: number, cards: Card[], fx: Map<number, number> | null): Shields | null {
  const own = mine.flatMap((c) => { const m = c.row?.value ? euros(c, fx) : null; return m ? [{ v: c.row!.value!, m, id: c.asset.id }] : []; }); if (!own.length || !whole || sum(own.map((o) => o.v)) / whole < 0.5) return null;
  const all = [...new Set(own.flatMap((o) => [...o.m.keys()]))].sort((a, b) => a - b); const end = all.at(-1)!; const at = (m: Map<number, number>, w: number) => m.get(w) ?? m.get(w - 1);
  const steps: { from: number; to: number; r: number }[] = [];
  // Un titolo quotato da poco non accorcia la storia degli altri: in ogni periodo contano quelli gia' presenti, se valgono almeno meta'.
  for (let to = end; to - STEP >= all[0]; to -= STEP) { const l = own.flatMap((o) => { const a = at(o.m, to - STEP), b = at(o.m, to); return a && b ? [{ v: o.v, r: b / a - 1 }] : []; }); const V = sum(l.map((x) => x.v)); if (V / whole >= 0.5) steps.unshift({ from: to - STEP, to, r: sum(l.map((x) => x.v * x.r)) / V }); }
  if (steps.length < MIN) return null; const cut = [...steps].map((s) => s.r).sort((a, b) => a - b)[Math.floor(steps.length * 0.2) - 1]; const bad = steps.map((s, i) => ({ ...s, i })).filter((s) => s.r <= cut && s.r < -0.002); if (bad.length < 10) return null; const half = steps.length / 2;
  const ret = (m: Map<number, number>, s: { from: number; to: number }) => { const a = at(m, s.from), b = at(m, s.to); return a && b ? b / a - 1 : null; }; const mean = (l: number[]) => sum(l) / l.length;
  const held = new Set(own.map((o) => o.id)); const maps = new Map(cards.filter((c) => !held.has(c.asset.id)).flatMap((c) => { const m = euros(c, fx); return m ? [[c, m] as const] : []; }));
  const list = [...maps].flatMap(([card, m]): Shield[] => { const l = bad.map((s) => ({ i: s.i, r: ret(m, s) })).filter((x): x is { i: number; r: number } => x.r !== null); const a = l.filter((x) => x.i < half).map((x) => x.r), b = l.filter((x) => x.i >= half).map((x) => x.r); return a.length < 4 || b.length < 4 ? [] : [{ card, hold: Math.min(mean(a), mean(b)), mean: mean(l.map((x) => x.r)), up: l.filter((x) => x.r > 0).length, n: l.length }]; }).sort((a, b) => b.hold - a.hold || (a.card.asset.id < b.card.asset.id ? -1 : 1));
  // Prova con un quinto del totale nei primi tre fondi, ciascuno di un tipo diverso.
  const pick: Shield[] = []; for (const s of list) if (!s.card.asset.news && s.card.asset.cls !== 'Liquidità' && s.hold > cut && !pick.some((p) => p.card.asset.cls === s.card.asset.cls) && pick.length < 3) pick.push(s);
  const line = (w: number) => { let v = 1; const out = [1]; for (const s of steps) { const l = pick.map((p) => ret(maps.get(p.card)!, s)).filter((x): x is number => x !== null); v *= 1 + (l.length && w ? (1 - w) * s.r + w * mean(l) : s.r); out.push(v); } return maxDrop(out); };
  return { list, mine: mean(bad.map((b) => b.r)), n: bad.length, years: (end - steps[0].from) / 52.18, before: line(0), after: pick.length ? line(SHARE) : null, used: pick.map((p) => p.card.asset.name) };
}
