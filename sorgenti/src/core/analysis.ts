import type { Category, Item } from './categories';
import { addDays, addMonths, diffDays, median, monthEnd, sameDay, sum } from './dates';

export interface Totals { out: number; in: number; moved: number; count: number }
const groups = (cats: Category[]) => new Map(cats.map((c) => [c.id, c.group]));
/** Il gruppo della categoria decide il segno: un accredito in una categoria di spesa la riduce. */
export function totals(items: Item[], cats: Category[]): Totals {
  const g = groups(cats); const t = { out: 0, in: 0, moved: 0, count: items.length };
  for (const i of items) { const k = g.get(i.cat); if (k === 'trasferimento') t.moved -= i.cents; else if (k === 'entrata') t.in += i.cents; else t.out -= i.cents; }
  return t;
}
export const inMonth = (items: Item[], ym: string) => items.filter((i) => i.date.startsWith(ym));
export const between = (items: Item[], a: string, b: string) => items.filter((i) => i.date >= a && i.date <= b);
export function byCategory(items: Item[], cats: Category[]) {
  const m = new Map<string, number>();
  for (const i of items) m.set(i.cat, (m.get(i.cat) ?? 0) - i.cents);
  return cats.filter((c) => c.group === 'spesa').map((c) => ({ cat: c, cents: m.get(c.id) ?? 0 })).filter((x) => x.cents !== 0 || x.cat.budget).sort((a, b) => b.cents - a.cents);
}
export function byShop(items: Item[], cats: Category[]) {
  const g = groups(cats); const m = new Map<string, { label: string; cents: number; n: number }>();
  for (const i of items) if (g.get(i.cat) === 'spesa') { const x = m.get(i.shop) ?? { label: i.label, cents: 0, n: 0 }; x.cents -= i.cents; x.n++; m.set(i.shop, x); }
  return [...m].map(([shop, x]) => ({ shop, ...x })).filter((x) => x.cents > 0).sort((a, b) => b.cents - a.cents);
}
export const monthsOf = (items: Item[]) => { const k = items.map((i) => i.date.slice(0, 7)).sort(); if (!k.length) return []; const out = [k[0]]; while (out.at(-1)! < k.at(-1)!) out.push(addMonths(out.at(-1)!, 1)); return out; };
/** Mesi coperti per intero dai file: solo questi entrano nelle medie. */
export function fullMonths(months: string[], covered: (a: string, b: string) => boolean) { return months.filter((m) => covered(m + '-01', monthEnd(m))); }

export type Cadence = 'settimanale' | 'mensile' | 'bimestrale' | 'trimestrale' | 'semestrale' | 'annuale';
const CAD: { name: Cadence; lo: number; hi: number; months: number; min: number }[] = [
  { name: 'settimanale', lo: 6, hi: 8, months: 0, min: 5 }, { name: 'mensile', lo: 25, hi: 36, months: 1, min: 3 }, { name: 'bimestrale', lo: 54, hi: 68, months: 2, min: 3 },
  { name: 'trimestrale', lo: 83, hi: 99, months: 3, min: 3 }, { name: 'semestrale', lo: 172, hi: 192, months: 6, min: 2 }, { name: 'annuale', lo: 353, hi: 378, months: 12, min: 2 }];
export interface Recurring { id: string; shop: string; label: string; cat: string; cadence: Cadence; cents: number; monthly: number; last: string; next: string; n: number; fixed: boolean; active: boolean; before: number | null; keys: string[]; /** Non ancora dimostrata da pagamenti ripetuti: dedotta dal nome o detta dall'utente. */ guess?: 'nome' | 'te' }
export function recurring(items: Item[], asOf: string): Recurring[] {
  const by = new Map<string, Item[]>();
  for (const i of items) if (!i.inner && i.kind !== 'commissione' && !i.refundOf) { const k = (i.cents < 0 ? '-' : '+') + i.shop; by.set(k, [...(by.get(k) ?? []), i]); }
  const out: Recurring[] = [];
  const test = (id: string, list: Item[]): boolean => {
    const days = [...new Map(list.map((i) => [i.date, i])).values()].sort((a, b) => a.date.localeCompare(b.date));
    if (days.length < 2 || days.length < list.length * 0.8) return false;
    const gaps = days.slice(1).map((d, k) => diffDays(days[k].date, d.date));
    const mid = median(gaps);
    const c = CAD.find((x) => mid >= x.lo && mid <= x.hi);
    if (!c || days.length < c.min || gaps.filter((g) => g >= c.lo && g <= c.hi).length / gaps.length < 0.75) return false;
    const amounts = days.map((d) => Math.abs(d.cents)); const m = median(amounts);
    const spread = median(amounts.map((a) => Math.abs(a - m))) / m;
    if (spread > 0.5) return false;
    const last = days.at(-1)!; const prev = median(amounts.slice(0, -1).slice(-4));
    const step = (d: string) => (c.months ? sameDay(d, c.months) : addDays(d, 7));
    // Fisso se quasi ogni pagamento ripete il precedente: un rincaro isolato non cambia la natura.
    const fixed = amounts.slice(1).filter((a, k) => Math.abs(a - amounts[k]) <= amounts[k] * 0.01).length / (amounts.length - 1) >= 0.6;
    // Un'abitudine settimanale a importo variabile non e' un impegno.
    if (c.name === 'settimanale' && !fixed) return false;
    const now = fixed ? Math.abs(last.cents) : m;
    const sign = last.cents < 0 ? -1 : 1;
    out.push({ id, shop: last.shop, label: last.label, cat: last.cat, cadence: c.name, cents: sign * Math.round(now), monthly: Math.round((sign * now) / (c.months || 12 / 52)), last: last.date, next: step(last.date), n: days.length, fixed, active: diffDays(last.date, asOf) <= c.hi * 1.4, before: fixed && Math.abs(now - prev) / prev > 0.02 ? Math.round(prev) : null, keys: days.map((d) => d.key) });
    return true;
  };
  for (const [k, list] of by) {
    if (test(k, list)) continue;
    // Stesso esercente con acquisti vari e un importo fisso che si ripete.
    const same = new Map<number, Item[]>();
    for (const i of list) same.set(i.cents, [...(same.get(i.cents) ?? []), i]);
    for (const [c, l] of same) if (l.length >= 3) test(`${k}|${c}`, l);
  }
  return out.sort((a, b) => a.monthly - b.monthly);
}
export interface Alert { key: string; kind: 'alto' | 'doppio' | 'aumento'; item?: Item; text: string }
/** Segnala solo cio' che si discosta molto dallo storico dello stesso esercente o della stessa categoria. */
export function alerts(items: Item[], rec: Recurring[], asOf: string): Alert[] {
  const out: Alert[] = []; const from = addDays(asOf, -45);
  const spend = items.filter((i) => !i.inner && i.cents < 0 && i.kind !== 'commissione');
  const by = (f: (i: Item) => string) => { const m = new Map<string, number[]>(); for (const i of spend) m.set(f(i), [...(m.get(f(i)) ?? []), -i.cents]); return m; };
  const shops = by((i) => i.shop), cats = by((i) => i.cat);
  const seen = new Set<string>();
  for (const i of spend) {
    if (i.date < from || i.over?.seen) continue;
    const s = shops.get(i.shop)!, c = cats.get(i.cat)!, a = -i.cents;
    const ms = median(s), mc = median(c);
    if (s.length >= 5 && a > ms * 2.5 && a - ms > 2000) out.push({ key: i.key, kind: 'alto', item: i, text: `${Math.round(a / ms)} volte la tua spesa tipica da ${i.label}` });
    else if (s.length < 5 && c.length >= 12 && a > mc * 6 && a > 10000) out.push({ key: i.key, kind: 'alto', item: i, text: 'Molto più alta delle altre spese della categoria' });
    const k = [i.shop, i.date, i.cents].join('|');
    if (seen.has(k)) out.push({ key: i.key, kind: 'doppio', item: i, text: 'Stesso importo ed esercente nello stesso giorno: possibile doppio addebito' });
    seen.add(k);
  }
  for (const r of rec) if (r.active && r.cents < 0 && r.before !== null && -r.cents > r.before && r.last >= from) { const i = items.find((x) => x.key === r.keys.at(-1)); if (!i?.over?.seen) out.push({ key: i?.key ?? r.id, kind: 'aumento', item: i, text: `Prezzo aumentato: prima ${(r.before / 100).toFixed(2).replace('.', ',')} €` }); }
  return out;
}
/** Accrediti che somigliano a un rimborso: sempre proposti, mai applicati da soli. */
export function refunds(items: Item[]): { refund: Item; source: Item; level: 'probabile' | 'dubbia' }[] {
  const spend = new Map<string, Item[]>();
  for (const i of items) if (i.cents < 0 && !i.inner) spend.set(i.shop, [...(spend.get(i.shop) ?? []), i]);
  const used = new Set(items.map((i) => i.refundOf).filter(Boolean));
  const out: ReturnType<typeof refunds> = [];
  for (const r of items) {
    if (r.cents <= 0 || r.inner || r.refundOf || r.over?.notRefund || r.over?.cat) continue;
    const c = (spend.get(r.shop) ?? []).filter((s) => !used.has(s.key) && s.date <= r.date && diffDays(s.date, r.date) <= 180 && -s.cents >= r.cents).sort((a, b) => b.date.localeCompare(a.date));
    if (!c.length) continue;
    const exact = c.filter((s) => -s.cents === r.cents);
    out.push({ refund: r, source: exact[0] ?? c[0], level: exact.length === 1 ? 'probabile' : 'dubbia' });
  }
  return out;
}
export interface Forecast { end: string; known: { label: string; date: string; cents: number }[]; perDay: number; days: number; variable: number; delta: number }
/** Fine mese = ricorrenze attese + media giornaliera delle altre spese degli ultimi 90 giorni coperti. */
export function forecast(items: Item[], cats: Category[], rec: Recurring[], asOf: string, covered: (a: string, b: string) => boolean): Forecast | null {
  const from = addDays(asOf, -89);
  if (!covered(addDays(asOf, -29), asOf)) return null;
  const start = covered(from, asOf) ? from : addDays(asOf, -29);
  const end = monthEnd(asOf.slice(0, 7));
  const live = rec.filter((r) => r.active); const keys = new Set(live.flatMap((r) => r.keys));
  const known = live.flatMap((r) => { const l = []; let d = r.next; while (d <= end) { if (d > asOf) l.push({ label: r.label, date: d, cents: r.cents }); d = r.cadence === 'settimanale' ? addDays(d, 7) : '9999'; } return l; }).sort((a, b) => a.date.localeCompare(b.date));
  const other = between(items, start, asOf).filter((i) => !keys.has(i.key));
  const perDay = Math.round(totals(other, cats).out / (diffDays(start, asOf) + 1));
  const days = diffDays(asOf, end); const variable = -perDay * days;
  return { end, known, perDay, days, variable, delta: variable + sum(known.map((k) => k.cents)) };
}
/** Frasi ricavate dai numeri, ognuna verificabile nelle schermate. */
export function insights(items: Item[], cats: Category[], rec: Recurring[], ym: string, asOf: string, full: string[], euro: (c: number) => string): string[] {
  const out: string[] = [];
  const day = ym === asOf.slice(0, 7) ? asOf.slice(8) : '31';
  const cut = (m: string) => between(items, m + '-01', `${m}-${day}`);
  const now = cut(ym), prev = addMonths(ym, -1);
  const t = totals(now, cats);
  if (full.includes(prev)) {
    const p = totals(cut(prev), cats);
    if (p.out > 0) { const d = t.out - p.out; out.push(`Hai speso ${euro(Math.abs(d))} in ${d > 0 ? 'più' : 'meno'} rispetto agli stessi giorni del mese prima.`); }
    const pc = new Map(byCategory(cut(prev), cats).map((x) => [x.cat.id, x.cents]));
    const g = byCategory(now, cats).map((x) => ({ n: x.cat.name, d: x.cents - (pc.get(x.cat.id) ?? 0) })).sort((a, b) => b.d - a.d);
    if (g[0]?.d > 2000) out.push(`La voce cresciuta di più è ${g[0].n}: ${euro(g[0].d)} in più.`);
    const l = g.at(-1); if (l && l.d < -2000) out.push(`Il calo maggiore è in ${l.n}: ${euro(-l.d)} in meno.`);
  }
  // A mese aperto lo stipendio puo' mancare: si guarda l'ultimo mese completo.
  const done = full.at(-1); const f = done ? totals(inMonth(items, done), cats) : null;
  if (f && f.in > 0) out.push(f.in >= f.out ? `Nell'ultimo mese completo hai messo da parte il ${Math.round(((f.in - f.out) / f.in) * 100)}% delle entrate.` : `Nell'ultimo mese completo le uscite hanno superato le entrate di ${euro(f.out - f.in)}.`);
  const subs = rec.filter((r) => r.active && r.fixed && r.cents < 0);
  if (subs.length) out.push(`${subs.length} pagamenti fissi pesano ${euro(-sum(subs.map((s) => s.monthly)))} al mese.`);
  return out;
}
