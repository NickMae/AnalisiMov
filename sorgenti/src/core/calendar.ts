import type { Recurring } from './analysis';
import type { Category, Item } from './categories';
import { dates } from './cashflow';
import { monthEnd, sameDay } from './dates';
import { upcoming, type Pac } from './pac';
import type { Extra } from './simulate';

export interface Plan { date: string; label: string; cents: number; kind: 'fissa' | 'entrata' | 'pac' | 'evento' | 'dividendo' }
export interface Day { date: string; out: number; in: number; items: Item[]; plan: Plan[] }
/** Un mese giorno per giorno: movimenti veri fino all'ultimo file, pagamenti attesi dopo. I trasferimenti tra conti propri si vedono ma non contano. */
export function calendar(ym: string, x: { items: Item[]; cats: Category[]; rec: Recurring[]; pacs: Pac[]; extras: Extra[]; asOf: string; ends?: Record<string, string>; coupons?: { name: string; date: string; net: number }[] }): Day[] {
  const end = monthEnd(ym), start = ym + '-01'; const kind = new Map(x.cats.map((c) => [c.id, c.group])); const days = Array.from({ length: Number(end.slice(8)) }, (_, k): Day => ({ date: `${ym}-${String(k + 1).padStart(2, '0')}`, out: 0, in: 0, items: [], plan: [] })); const at = (d: string) => days[Number(d.slice(8)) - 1];
  for (const i of x.items) if (i.date.startsWith(ym)) { const d = at(i.date); d.items.push(i); const g = kind.get(i.cat); if (g === 'entrata') d.in += i.cents; else if (g !== 'trasferimento') d.out -= i.cents; }
  const add = (p: Plan) => { if (p.date >= start && p.date <= end && p.date > x.asOf) at(p.date).plan.push(p); };
  if (end > x.asOf) {
    for (const r of x.rec) if (r.active) for (const d of dates(r, x.asOf, end, x.ends?.[r.id])) add({ date: d, label: r.label, cents: r.cents, kind: r.cents > 0 ? 'entrata' : 'fissa' });
    for (const p of upcoming(x.pacs, x.asOf, end)) add({ date: p.date, label: p.pac.name, cents: -p.cents, kind: 'pac' });
    for (const e of x.extras) for (let k = 0; k < (e.yearly ? 6 : 1); k++) add({ date: sameDay(e.date, 12 * k), label: e.name, cents: e.cents, kind: 'evento' });
    for (const c of x.coupons ?? []) add({ date: c.date, label: c.name, cents: c.net, kind: 'dividendo' });
  }
  return days;
}
/** Caselle vuote prima del giorno 1, con la settimana che parte da lunedi'. */
export const offset = (ym: string) => (new Date(ym + '-01T12:00:00Z').getUTCDay() + 6) % 7;
