import type { Snapshot } from './db';
import { sum } from './dates';
import { estimate, FINECO, order, portfolio } from './wealth';

export interface Move1 { name: string; kind: 'mercato' | 'nuovo' | 'uscito' | 'ridotto'; market: number; qty: number }
export interface Change { from: string; to: string; before: number; after: number; market: number; moved: number; partial: boolean; titles: Move1[] }
const num = (q: string) => Number(q.replace(/\./g, '').replace(',', '.'));
/**
 * Confronta le ultime due fotografie di ogni conto. `market`: quanto e' cambiato il guadagno dei titoli rimasti; `moved`: il resto,
 * cioe' acquisti e vendite. Dove hai venduto il guadagno incassato non e' noto: `partial` lo segnala.
 */
export function changes(snaps: Snapshot[]): Change | null {
  const by = new Map<string, Snapshot[]>(); for (const s of order(snaps)) { const k = s.account ?? FINECO; const l = by.get(k) ?? []; if (l.at(-1)?.date === s.date) l.pop(); l.push(s); by.set(k, l); }
  const pairs = [...by.values()].filter((l) => l.length > 1).map((l) => [l.at(-2)!, l.at(-1)!] as const); if (!pairs.length) return null;
  const titles: Move1[] = []; let before = 0, after = 0, market = 0, partial = false;
  for (const [a, b] of pairs) {
    const pa = portfolio(a)!, pb = portfolio(b)!; before += pa.value; after += pb.value;
    if (!a.holdings.length || !b.holdings.length) { market += pb.gain - pa.gain; continue; }
    const old = new Map(a.holdings.map((h) => [h.name, h])); const now = new Set(b.holdings.map((h) => h.name));
    for (const h of b.holdings) { const o = old.get(h.name); const dq = o ? num(h.qty) - num(o.qty) : num(h.qty); if (o && dq < -1e-9) { partial = true; titles.push({ name: h.name, kind: 'ridotto', market: 0, qty: dq }); continue; } const m = h.gainCents - (o?.gainCents ?? 0); market += m; titles.push({ name: h.name, kind: o ? 'mercato' : 'nuovo', market: m, qty: dq }); }
    for (const h of a.holdings) if (!now.has(h.name)) { partial = true; titles.push({ name: h.name, kind: 'uscito', market: 0, qty: -num(h.qty) }); }
    // Valori parziali: se un titolo non e' stimabile il confronto resta indicativo.
    if ([...a.holdings, ...b.holdings].some((h) => !estimate(h)) && !(a.total && b.total)) partial = true;
  }
  return { from: pairs.map(([a]) => a.date).sort()[0], to: pairs.map(([, b]) => b.date).sort().at(-1)!, before, after, market, moved: after - before - market, partial, titles: titles.sort((x, y) => Math.abs(y.market) - Math.abs(x.market)) };
}
export const topMoves = (c: Change) => ({ up: c.titles.filter((t) => t.market > 0).slice(0, 2), down: c.titles.filter((t) => t.market < 0).slice(0, 2), traded: c.titles.filter((t) => t.kind !== 'mercato' || t.qty > 0), total: sum(c.titles.map((t) => t.market)) });
