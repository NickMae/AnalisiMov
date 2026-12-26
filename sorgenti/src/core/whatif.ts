import { sum } from './dates';
import { byClass, effective, NONE, type Row } from './invest';

export type Level = 'ordinario' | 'severo' | 'estremo';
export type Drops = Record<string, number>;
/** Ribassi ipotizzati per classe, in %. Sono ipotesi di partenza dell'app, modificabili: non previsioni ne' statistiche. */
export const DROPS: Record<Level, Drops> = {
  ordinario: { 'Azioni globali': 20, 'Azioni di area o settore': 25, 'Mercati emergenti': 25, 'Azioni singole': 35, Obbligazioni: 5, 'Materie prime': 15, 'Liquidità': 0, Altro: 20, [NONE]: 20 },
  severo: { 'Azioni globali': 50, 'Azioni di area o settore': 60, 'Mercati emergenti': 60, 'Azioni singole': 75, Obbligazioni: 20, 'Materie prime': 45, 'Liquidità': 0, Altro: 50, [NONE]: 50 },
  estremo: { 'Azioni globali': 60, 'Azioni di area o settore': 75, 'Mercati emergenti': 75, 'Azioni singole': 90, Obbligazioni: 35, 'Materie prime': 60, 'Liquidità': 0, Altro: 65, [NONE]: 65 } };
export type Scen = Record<Level, Drops>;
export const scen = (own?: Partial<Record<Level, Drops>>): Scen => ({ ordinario: { ...DROPS.ordinario, ...own?.ordinario }, severo: { ...DROPS.severo, ...own?.severo }, estremo: { ...DROPS.estremo, ...own?.estremo } });
/** Acquisto se positivo, vendita se negativo. */
export interface Hyp { name: string; cls: string; cents: number }
export interface Picture { total: number; rows: Row[]; other: number; classes: { cls: string; w: number }[]; top: { name: string; w: number } | null; top3: number; effective: number; company: { name: string; w: number } | null; bets: number }
export function picture(rows: Row[], other: number): Picture {
  const total = sum(rows.map((r) => r.value ?? 0)) + other; const l = rows.map((r) => ({ ...r, w: total ? ((r.value ?? 0) / total) * 100 : 0 })).filter((r) => r.value === null || r.value > 0).sort((a, b) => b.w - a.w); const w = l.map((r) => r.w); const stock = l.find((r) => r.stock);
  return { total, rows: l, other, classes: byClass(l, other).map((c) => ({ cls: c.cls, w: total ? (c.cents / total) * 100 : 0 })), top: l[0] ? { name: l[0].name, w: l[0].w } : null, top3: sum(w.slice(0, 3)), effective: effective(w), company: stock ? { name: stock.name, w: stock.w } : null, bets: sum(l.filter((r) => ['Azioni singole', 'Azioni di area o settore'].includes(r.cls)).map((r) => r.w)) };
}
/** Applica le operazioni ipotetiche a una copia: il portafoglio reale non viene toccato. Non si vende piu' di quanto si possiede. */
export function apply(rows: Row[], hyps: Hyp[]): { rows: Row[]; done: Hyp[]; cut: string[] } {
  const out = rows.map((r) => ({ ...r })); const cut: string[] = []; const done: Hyp[] = [];
  for (const h of hyps) { const r = out.find((x) => x.name === h.name); if (h.cents < 0) { const have = r?.value ?? 0; const c = Math.min(have, -h.cents); if (c < -h.cents) cut.push(h.name); if (r && r.value !== null) r.value -= c; if (c) done.push({ ...h, cents: -c }); } else { done.push(h); if (r) { if (r.value === null) cut.push(h.name); else r.value += h.cents; } else out.push({ name: h.name, qty: '', value: h.cents, exact: true, gain: 0, w: 0, cls: h.cls, sure: true, stock: h.cls === 'Azioni singole' }); } }
  return { rows: out, done, cut };
}
export const loss = (rows: Row[], other: number, d: Drops) => Math.round(sum(rows.map((r) => ((r.value ?? 0) * (d[r.cls] ?? d[NONE])) / 100)) + (other * d[NONE]) / 100);
