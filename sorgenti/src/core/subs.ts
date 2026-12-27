import type { Recurring } from './analysis';
import type { Item } from './categories';
import { diffDays, sameDay } from './dates';

/** Servizi che si pagano solo a cadenza: basta un pagamento per proporli, senza aspettarne tre. */
const SURE = /netflix|spotify|disney ?(\+|plus)|dazn|now ?tv|\bsky\b|youtube ?premium|icloud|google one|audible|chatgpt|openai|anthropic|claude\.ai|dropbox|iliad|kena ?mobile|very ?mobile|ho\.? ?mobile/i;
export interface Said { every: 'mensile' | 'annuale' | 'no'; name?: string }
export type SaidMap = Record<string, Said>;
/** Stesso esercente e stesso importo: con Apple passano piu' abbonamenti diversi, distinguibili solo dal prezzo. */
export const subKey = (i: Pick<Item, 'shop' | 'cents'>) => `${i.shop}|${i.cents}`;
const usable = (i: Item) => i.cents < 0 && !i.inner && !i.refundOf && i.kind !== 'commissione' && !i.shop.startsWith('~');
const latest = (l: Item[]) => l.reduce((a, b) => (b.date > a.date ? b : a));
const group = (l: Item[], f: (i: Item) => string) => { const m = new Map<string, Item[]>(); for (const i of l) m.set(f(i), [...(m.get(f(i)) ?? []), i]); return m; };
const make = (id: string, l: Item[], every: 'mensile' | 'annuale', guess: 'nome' | 'te', asOf: string, name?: string): Recurring => {
  const i = latest(l); const y = every === 'annuale';
  return { id, shop: i.shop, label: name || i.label, cat: i.cat, cadence: every, cents: i.cents, monthly: Math.round(i.cents / (y ? 12 : 1)), last: i.date, next: sameDay(i.date, y ? 12 : 1), n: l.length, fixed: true, active: diffDays(i.date, asOf) <= (y ? 400 : 50), before: null, keys: l.map((x) => x.key), guess };
};
/** Aggiunge alle ricorrenze dimostrate dai pagamenti quelle dette dall'utente e quelle evidenti dal nome. Non conta mai due volte lo stesso movimento. */
export function withSubs(rec: Recurring[], items: Item[], said: SaidMap, asOf: string): Recurring[] {
  const out = rec.map((r) => { const s = said[`${r.shop}|${r.cents}`]; return s?.name ? { ...r, label: s.name } : r; });
  const taken = new Set(rec.flatMap((r) => r.keys)); const free = items.filter((i) => usable(i) && !taken.has(i.key));
  for (const [k, l] of group(free, subKey)) { const s = said[k]; if (s && s.every !== 'no') { out.push(make('-' + k, l, s.every, 'te', asOf, s.name)); for (const i of l) taken.add(i.key); } }
  const shops = new Set(out.filter((r) => r.cents < 0).map((r) => r.shop));
  for (const [shop, l] of group(free.filter((i) => !taken.has(i.key) && SURE.test(i.label) && said[subKey(i)]?.every !== 'no'), (i) => i.shop)) if (!shops.has(shop)) out.push(make('-' + shop, l, 'mensile', 'nome', asOf));
  return out.sort((a, b) => a.monthly - b.monthly);
}
/** Pagamenti recenti in "Abbonamenti" di cui non si conosce la cadenza: si chiede una volta sola. */
export function maybeSubs(rec: Recurring[], items: Item[], said: SaidMap, asOf: string): Item[] {
  const taken = new Set(rec.flatMap((r) => r.keys)); const shops = new Set(rec.filter((r) => r.guess === 'nome').map((r) => r.shop));
  return [...group(items.filter((i) => usable(i) && i.cat === 'abbonamenti' && !taken.has(i.key) && !shops.has(i.shop) && !said[subKey(i)] && diffDays(i.date, asOf) <= 62), subKey).values()].map(latest).sort((a, b) => b.date.localeCompare(a.date));
}
/** Apple non scrive quale servizio e': il nome proposto si puo' cambiare prima di confermare. */
export const hint = (i: Pick<Item, 'label' | 'cents'>) => (i.label === 'Apple' && [-99, -299, -999, -1099].includes(i.cents) ? 'iCloud' : i.label);
