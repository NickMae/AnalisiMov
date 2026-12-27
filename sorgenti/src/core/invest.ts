import type { Snapshot } from './db';
import { sum } from './dates';
import { estimate, portfolio } from './wealth';

/** Informazioni sullo strumento scritte dall'utente. */
export interface Instrument { name: string; cls?: string; ter?: number; isin?: string; target?: number; again?: 'si' | 'no' | 'forse'; why?: string }
export const CLASSES = ['Azioni globali', 'Azioni di area o settore', 'Mercati emergenti', 'Azioni singole', 'Obbligazioni', 'Materie prime', 'Liquidità', 'Altro'];
export const NONE = 'Da classificare';
/** Proposta ricavata dal solo nome: va confermata dall'utente. */
export const suggest = (name: string, type?: string): string | null => /azion/i.test(type ?? '') ? 'Azioni singole' : /bond|treasury|govt|global agg|obblig|btp|bot\b/i.test(name) ? 'Obbligazioni' : /overnight rate|money market|monetario/i.test(name) ? 'Liquidità' : /emerging|emergent/i.test(name) ? 'Mercati emergenti' : /all-?world|msci world|acwi/i.test(name) ? 'Azioni globali' : /gold|silver|commod|\boro\b/i.test(name) ? 'Materie prime' : /ucits etf/i.test(name) ? 'Azioni di area o settore' : null;
export interface Row { name: string; qty: string; type?: string; value: number | null; exact: boolean; gain: number; w: number; cls: string; sure: boolean; ter?: number; stock: boolean; pmc?: string }
/** Titoli di tutti i conti: lo stesso titolo su due conti diventa una riga sola. */
export function rowsOf(snaps: Snapshot[], meta: Instrument[]): { rows: Row[]; total: number; other: number } {
  const m = new Map(meta.map((x) => [x.name, x])); const total = sum(snaps.map((s) => portfolio(s)!.value)); const by = new Map<string, Row>(); const n = (q: string) => Number(q.replace(/\./g, '').replace(',', '.'));
  for (const h of snaps.flatMap((s) => s.holdings)) {
    const e = estimate(h); const old = by.get(h.name);
    if (old) { old.value = old.value === null || !e ? null : old.value + e.value; old.exact &&= !!e?.exact; old.gain += h.gainCents; old.qty = (n(old.qty) + n(h.qty)).toLocaleString('it-IT', { useGrouping: false }); old.pmc = undefined; old.type ??= h.type; continue; }
    const i = m.get(h.name); const type = h.type; const isEtf = /etf|etc|fund|fondo/i.test(h.name + ' ' + (type ?? '')); const cls = i?.cls ?? suggest(h.name, type) ?? NONE;
    by.set(h.name, { name: h.name, qty: h.qty, type, value: e?.value ?? null, exact: !!e?.exact, gain: h.gainCents, w: 0, cls, sure: !!i?.cls, ter: i?.ter, stock: cls === 'Azioni singole' || (!isEtf && /azion/i.test(type ?? '')), pmc: h.pmc });
  }
  const rows = [...by.values()].map((r) => ({ ...r, w: r.value && total ? (r.value / total) * 100 : 0 })).sort((a, b) => b.w - a.w);
  return { rows, total, other: snaps.some((s) => s.total) ? Math.max(0, total - sum(rows.map((r) => r.value ?? 0))) : 0 };
}
export function byClass(rows: Row[], other: number): { cls: string; cents: number }[] {
  const m = new Map<string, number>(); for (const r of rows) if (r.value) m.set(r.cls, (m.get(r.cls) ?? 0) + r.value);
  if (other > rows.length * 200) m.set('Titoli non elencati', other);
  return [...m].map(([cls, cents]) => ({ cls, cents })).sort((a, b) => b.cents - a.cents);
}
/** Numero di titoli "equivalenti": 1 diviso la somma dei quadrati dei pesi. */
export const effective = (w: number[]) => { const t = sum(w); return t ? 1 / sum(w.map((x) => (x / t) ** 2)) : 0; };
export const terCost = (rows: Row[]) => ({ year: Math.round(sum(rows.map((r) => (r.value && r.ter !== undefined ? (r.value * r.ter) / 100 : 0)))), covered: sum(rows.filter((r) => r.ter !== undefined).map((r) => r.w)) });
/** Divide un versamento tra le classi sotto l'obiettivo, senza vendere nulla. */
export function rebalance(now: Record<string, number>, targets: Record<string, number>, add: number): { cls: string; now: number; add: number; after: number; target: number }[] {
  const keys = [...new Set([...Object.keys(now), ...Object.keys(targets)])]; const T = sum(Object.values(now)); const after = T + add;
  const need = keys.map((k) => Math.max(0, ((targets[k] ?? 0) / 100) * after - (now[k] ?? 0))); const N = sum(need); let left = add;
  const parts = need.map((x) => { const p = N ? Math.min(left, Math.round((add * x) / N)) : 0; left -= p; return p; });
  if (left && N) parts[need.indexOf(Math.max(...need))] += left;
  return keys.map((k, i) => ({ cls: k, now: T ? ((now[k] ?? 0) / T) * 100 : 0, add: parts[i], after: after ? (((now[k] ?? 0) + parts[i]) / after) * 100 : 0, target: targets[k] ?? 0 })).sort((a, b) => b.target - a.target || b.now - a.now);
}
/** Capitalizzazione mensile, versamento a fine mese. `inflation` riporta il valore ai prezzi di oggi. */
export function project(start: number, monthly: number, years: number, rate: number, inflation = 0): number[] {
  const r = Math.pow(1 + rate / 100, 1 / 12) - 1, f = Math.pow(1 + inflation / 100, 1 / 12); let v = start; const out = [start];
  for (let k = 1; k <= years * 12; k++) { v = v * (1 + r) + monthly; if (k % 12 === 0) out.push(Math.round(v / Math.pow(f, k))); }
  return out;
}
/** Versamento mensile per arrivare all'obiettivo. */
export function monthlyFor(target: number, have: number, months: number, rate: number): number {
  if (months <= 0) return Math.max(0, target - have);
  const r = Math.pow(1 + rate / 100, 1 / 12) - 1; const g = Math.pow(1 + r, months);
  return Math.max(0, Math.ceil(r ? ((target - have * g) * r) / (g - 1) : (target - have) / months));
}
