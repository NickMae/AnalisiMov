import type { Recurring } from './analysis';
import type { Item } from './categories';
import { addDays, addMonths, diffDays, monthEnd } from './dates';

/**
 * Stipendi. Il riconoscimento generico dei pagamenti ricorrenti non basta: la tredicesima, un giorno di accredito che cambia o una
 * descrizione senza nome fisso lo ingannano, e uno stipendio perso falsa ogni saldo previsto. Qui si ragiona per mese, non per intervalli.
 */
export type PaySaid = Record<string, 'stipendio' | 'extra'>;
/** Accredito del mese in corso che puo' essere lo stipendio o un di piu'. `counted`: cosa ha scelto l'app finche' l'utente non risponde. */
export interface PayAsk { key: string; date: string; cents: number; usual: string; counted: boolean }
export interface Pays { recs: Recurring[]; shops: Set<string>; ask: PayAsk[] }
const median = (l: number[]) => { const s = [...l].sort((a, b) => a - b); const h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
const MONTH = /\b(gen(naio)?|feb(braio)?|mar(zo)?|apr(ile)?|mag(gio)?|giu(gno)?|lug(lio)?|ago(sto)?|set(tembre)?|ott(obre)?|nov(embre)?|dic(embre)?)\b/g;
const AID = /assegno unico|\bauu\b|\binps\b/i; const isAid = (i: Item) => AID.test(`${i.title} ${i.details} ${i.label}`);
const groupOf = (i: Item) => (i.shop.startsWith('~') ? '' : i.shop.replace(MONTH, '').replace(/\s+/g, ' ').trim());
interface Pay { i: Item; ym: string; off: number }
const dayOf = (d: string) => Number(d.slice(8)); const size = (ym: string) => dayOf(monthEnd(ym));
/** Giorno previsto: `off` oltre la fine del mese vuol dire nei primi giorni di quello dopo. */
const nominal = (ym: string, off: number) => (off <= 31 ? ym + '-' + String(Math.min(off, size(ym))).padStart(2, '0') : addDays(monthEnd(ym), off - 31));
export function pays(items: Item[], full: string[], asOf: string, said: PaySaid = {}): Pays {
  const plus = items.filter((i) => i.cents > 0 && !i.inner && !i.refundOf && i.date <= asOf); const by = new Map<string, Item[]>(); for (const i of plus) { const k = isAid(i) ? 'u|' : i.cat === 'stipendio' ? 's|' + groupOf(i) : ''; if (!k) continue; by.set(k, [...(by.get(k) ?? []), i]); }
  const seen = (l: Item[]) => new Set(l.map((i) => i.date.slice(0, 7))).size; const out: Pays = { recs: [], shops: new Set(), ask: [] };
  let groups = [...by];
  // Descrizioni sempre diverse, mai due nello stesso mese: e' lo stesso stipendio scritto in modi diversi, o un datore cambiato.
  const small = groups.filter(([k, l]) => k[0] === 's' && seen(l) < 2); const months = small.flatMap(([, l]) => l.map((i) => i.date.slice(0, 7))); if (small.length > 1 && new Set(months).size >= months.length * 0.8) groups = [...groups.filter((g) => !small.includes(g)), ['s|', small.flatMap(([, l]) => l)]];
  const last = (l: Item[]) => l.map((i) => i.date).sort().at(-1)!; const live = groups.filter(([, l]) => diffDays(last(l), asOf) <= 45); const ended = groups.some(([k, l]) => k !== 'u|' && diffDays(last(l), asOf) > 45 && seen(l) >= 2);
  for (const [k, l] of live) {
    if (k !== 'u|' && seen(l) < 2 && !(ended && live.filter((g) => g[0] !== 'u|').length === 1)) continue; const g = one(l, asOf, said, k); if (!g.recs.length) continue; out.recs.push(...g.recs); if (k !== 'u|') out.ask.push(...g.ask); for (const i of l) out.shops.add(i.shop);
  }
  return out;
}
function one(l: Item[], asOf: string, said: PaySaid, id: string): Pays {
  const days = l.map((i) => dayOf(i.date)); const edge = days.some((d) => d <= 6) && days.filter((d) => d >= 24).length >= days.length * 0.4; // Fine mese o primi del mese dopo, secondo i festivi.
  const p: Pay[] = l.map((i) => { const d = dayOf(i.date), ym = i.date.slice(0, 7); return edge && d <= 6 ? { i, ym: addMonths(ym, -1), off: 31 + d } : { i, ym, off: d }; }); const by = new Map<string, Pay[]>(); for (const x of p) by.set(x.ym, [...(by.get(x.ym) ?? []), x]); for (const x of by.values()) x.sort((a, b) => a.off - b.off);
  const now = asOf.slice(0, 7); const past = [...by].filter(([m]) => m !== now); const base = past.length ? past : [...by]; const count = new Map<number, number>(); for (const [, x] of base) count.set(x.length, (count.get(x.length) ?? 0) + 1); const k = Math.min(3, [...count].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0]);
  const ref = base.filter(([, x]) => x.length === k); const slots = Array.from({ length: k }, (_, s) => ({ off: Math.round(median(ref.map(([, x]) => x[s].off))), cents: median(ref.map(([, x]) => x[s].i.cents)), got: [] as Pay[] })); const far = (x: Pay, s: { off: number; cents: number }) => Math.abs(x.off - s.off) / 6 + (2 * Math.abs(x.i.cents - s.cents)) / s.cents; const ask: PayAsk[] = [];
  for (const [ym, list] of [...by].sort((a, b) => a[0].localeCompare(b[0]))) {
    const free = new Set(slots); const left = new Set(list);
    for (const { x, s } of list.flatMap((x) => slots.map((s) => ({ x, s }))).sort((a, b) => far(a.x, a.s) - far(b.x, b.s))) {
      if (!left.has(x) || !free.has(s)) continue;
      if (ym === now && past.length) { // Mese aperto: un accredito lontano dal giorno solito e' un di piu', se lo stipendio puo' ancora arrivare.
        const dev = Math.abs(x.off - s.off); const tol = Math.max(6, ...s.got.map((q) => Math.abs(q.off - s.off) + 2)); const over = addDays(nominal(ym, s.off), 6) < asOf; const like = x.i.cents > 0.5 * s.cents && x.i.cents < 2.5 * s.cents; if (!like) continue; const auto = dev <= tol || over; const key = `${x.i.key}`; const yes = said[key] ? said[key] === 'stipendio' : auto;
        if (said[key] || (dev > 3 && !over)) ask.push({ key, date: x.i.date, cents: x.i.cents, usual: nominal(ym, s.off), counted: yes }); if (!yes) { left.delete(x); continue; }
      }
      s.got.push(x); left.delete(x); free.delete(s);
    }
  }
  const recs = slots.flatMap((s, n): Recurring[] => { if (!s.got.length) return []; const z = s.got.at(-1)!; const day = nominal(z.ym, s.off); const c = Math.round(median(s.got.slice(-6).map((x) => x.i.cents))); let next = nominal(addMonths(z.ym, 1), s.off); if (next <= asOf) next = addDays(asOf, 1); const name = z.i.label; return [{ id: `stip:${id}:${n}`, shop: z.i.shop, label: id === 'u|' ? 'Assegno unico INPS' : z.i.shop.startsWith('~') || !name ? 'Stipendio' : name, cat: z.i.cat, cadence: 'mensile', cents: c, monthly: c, last: day, next, n: s.got.length, fixed: true, active: diffDays(day, asOf) <= 50, before: null, keys: s.got.map((x) => x.i.key) }]; });
  return { recs, shops: new Set(), ask };
}
/** Entrate certe: stipendi e assegno unico. Sono le sole che contano nelle proiezioni. */
export const isWage = (r: Recurring) => r.id.startsWith('stip:');
/** Gli stipendi prendono il posto delle entrate ricorrenti trovate per gli stessi nomi. */
export const withPays = (rec: Recurring[], p: Pays): Recurring[] => [...rec.filter((r) => r.cents < 0 || !p.shops.has(r.shop)), ...p.recs].sort((a, b) => a.monthly - b.monthly);
