import { diffDays } from './dates';

export type OpType = 'apertura' | 'acquisto' | 'vendita' | 'dividendo' | 'commissione' | 'imposta' | 'frazionamento';
/** `cents`: controvalore lordo in euro, senza commissioni. Per l'apertura e' il costo storico. */
export interface Op { id: number; name: string; type: OpType; date: string; qty: number; cents: number; fees: number; market?: number }
export interface Flow { date: string; cents: number }
export interface Position { name: string; qty: number; cost: number; realised: number; dividends: number; fees: number; taxes: number; declared: boolean; problems: string[]; flows: Flow[]; ops: number[] }
const ORDER: OpType[] = ['apertura', 'frazionamento', 'acquisto', 'vendita', 'dividendo', 'commissione', 'imposta'];

/** Costo medio ponderato. Le commissioni entrano nel costo in acquisto e riducono l'incasso in vendita. */
export function positions(ops: Op[]): Map<string, Position> {
  const out = new Map<string, Position>();
  const opened = new Map(ops.filter((o) => o.type === 'apertura').map((o) => [o.name, o.date]));
  for (const o of [...ops].sort((a, b) => a.date.localeCompare(b.date) || ORDER.indexOf(a.type) - ORDER.indexOf(b.type) || a.id - b.id)) {
    const p = out.get(o.name) ?? { name: o.name, qty: 0, cost: 0, realised: 0, dividends: 0, fees: 0, taxes: 0, declared: false, problems: [], flows: [], ops: [] };
    out.set(o.name, p);
    // Le operazioni fino alla data di apertura sono gia' nella posizione dichiarata.
    if (o.type !== 'apertura' && opened.has(o.name) && o.date <= opened.get(o.name)!) { p.problems.push('Operazioni precedenti all’apertura ignorate'); continue; }
    p.ops.push(o.id);
    if (o.type === 'apertura') { p.declared = true; p.qty += o.qty; p.cost += o.cents; if (o.market !== undefined) p.flows.push({ date: o.date, cents: -o.market }); else p.problems.push('Manca il valore di mercato alla data di apertura: rendimento annuo non calcolabile'); }
    else if (o.type === 'acquisto') { p.qty += o.qty; p.cost += o.cents + o.fees; p.fees += o.fees; p.flows.push({ date: o.date, cents: -(o.cents + o.fees) }); }
    else if (o.type === 'vendita') {
      if (o.qty > p.qty + 1e-9) { p.problems.push('Vendita superiore alle quote possedute'); continue; }
      const out = Math.abs(o.qty - p.qty) < 1e-9 ? p.cost : Math.round((p.cost * o.qty) / p.qty);
      p.realised += o.cents - o.fees - out; p.cost -= out; p.qty = Math.abs(p.qty - o.qty) < 1e-9 ? 0 : p.qty - o.qty; p.fees += o.fees; p.flows.push({ date: o.date, cents: o.cents - o.fees });
    } else if (o.type === 'dividendo') { p.dividends += o.cents - o.fees; p.flows.push({ date: o.date, cents: o.cents - o.fees }); }
    else if (o.type === 'commissione') { p.fees += o.cents; p.flows.push({ date: o.date, cents: -o.cents }); }
    else if (o.type === 'imposta') p.taxes += o.cents;
    else if (o.qty > 0) p.qty *= o.qty;
  }
  return out;
}
/** Rendimento annuo che azzera il valore attuale dei flussi. Null se manca o non e' unico. */
export function xirr(flows: Flow[]): number | null {
  const f = flows.filter((x) => x.cents).sort((a, b) => a.date.localeCompare(b.date));
  if (!f.some((x) => x.cents > 0) || !f.some((x) => x.cents < 0) || f[0].date === f.at(-1)!.date) return null;
  const npv = (r: number) => f.reduce((a, x) => a + x.cents * Math.pow(1 + r, -diffDays(f[0].date, x.date) / 365), 0);
  const grid = [-0.99, -0.95, -0.9, -0.8, -0.7, -0.6, -0.5, -0.4, -0.3, -0.2, -0.1, -0.05, 0, 0.05, 0.1, 0.2, 0.3, 0.5, 0.75, 1, 1.5, 2, 3, 5, 10, 50, 100];
  const at = grid.map(npv); const hits: number[] = [];
  for (let i = 1; i < grid.length; i++) if (at[i - 1] === 0) hits.push(i - 1); else if (at[i - 1] * at[i] < 0) hits.push(i);
  if (hits.length !== 1) return null;
  let [lo, hi] = [grid[Math.max(0, hits[0] - 1)], grid[hits[0]]];
  if (npv(hi) === 0) return hi;
  for (let k = 0; k < 200; k++) { const mid = (lo + hi) / 2; if (npv(lo) * npv(mid) <= 0) hi = mid; else lo = mid; }
  return (lo + hi) / 2;
}
/** Dietz modificato: stima che pesa ogni versamento per i giorni in cui e' stato investito. */
export function dietz(v0: number, v1: number, from: string, to: string, flows: Flow[]): number | null {
  const n = diffDays(from, to); if (n <= 0) return null;
  const f = flows.filter((x) => x.date > from && x.date <= to);
  const base = v0 + f.reduce((a, x) => a + x.cents * (diffDays(x.date, to) / n), 0);
  return base > 0 ? (v1 - v0 - f.reduce((a, x) => a + x.cents, 0)) / base : null;
}
/** Rendimento del periodo concatenando gli intervalli tra due valori noti. Esatto solo se nessun versamento cade dentro un intervallo. */
export function linked(values: { d: string; v: number }[], flows: Flow[]): { rate: number; exact: boolean; from: string; to: string } | null {
  if (values.length < 2) return null;
  let r = 1, exact = true;
  for (let i = 1; i < values.length; i++) { const a = values[i - 1], b = values[i]; const x = dietz(a.v, b.v, a.d, b.d, flows); if (x === null) return null; if (flows.some((f) => f.date > a.d && f.date <= b.d)) exact = false; r *= 1 + x; }
  return { rate: r - 1, exact, from: values[0].d, to: values.at(-1)!.d };
}
