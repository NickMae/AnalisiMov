import { isWage } from './pay';
import { inMonth, recurring, totals, type Recurring } from './analysis';
import type { Category, Item } from './categories';
import { addDays, addMonths, diffDays, median, monthEnd, sameDay, sum } from './dates';
import { upcoming, type Pac } from './pac';
import { MIN_MONTHS, reviewMonths, spreadAt, typical, type Choice, type Extra, type MonthView, type Typical } from './simulate';

export type Trust = 'insufficiente' | 'bassa' | 'media' | 'alta';
export interface Line { date: string; label: string; cents: number; kind: 'fissa' | 'entrata' | 'pac' | 'evento' | 'pensione' }
export interface MonthPlan {
  ym: string; partial: boolean; start: number; in: number; out: number; invested: number; end: number; low: number; high: number;
  /** Punto piu' basso dentro il mese e giorno in cui cade; `short`: quanto mancherebbe per pagare tutto. */
  min: number; minDate: string; short: number; saving: number; alert: 'scoperto' | 'soglia' | 'possibile' | null; lines: Line[]; season: number;
}
export interface FlowIn { items: Item[]; cats: Category[]; rec: Recurring[]; full: string[]; choice?: Choice; asOf: string; /** Ultimo giorno con un pagamento da notifica: basta per sapere quanto resta da spendere nel mese. */ seen?: string; cash: number; pacs: Pac[]; extras: Extra[]; ends?: Record<string, string>; floor?: number; toPension?: number; costs?: number; months: number; own?: { in?: number; out?: number } }
export interface FlowOut { months: MonthPlan[]; trust: Trust; reasons: string[]; variable: number; otherIn: number; fixed: number; usual: Typical | null; seasonal: string[]; /** Saldo previsto a fine giornata, anche sotto zero: serve per capire cosa cambia spostando una data. */ path: { d: string; v: number }[] }
const MONTHS: Record<string, number> = { mensile: 1, bimestrale: 2, trimestrale: 3, semestrale: 6, annuale: 12 };

/** Date attese di una ricorrenza dopo `from`. Un pagamento in ritardo si aspetta il giorno dopo. */
export function dates(r: Recurring, from: string, to: string, end?: string): string[] {
  const out: string[] = []; const step = MONTHS[r.cadence]; let late = false;
  for (let k = 1; k < 200; k++) { const d = step ? sameDay(r.last, k * step) : addDays(r.last, 7 * k); if (d > to) break; if (end && d > end) break; if (d <= from) { late = true; continue; } if (late && !out.length && step && diffDays(from, d) > 20 * step) out.push(addDays(from, 1)); out.push(d); }
  const next = addDays(from, 1); if (late && !out.length && step && next <= to && !(end && next > end)) out.push(next);
  return out;
}
/** Rapporto tra uno stesso mese di almeno due anni diversi e il mese tipo. Con meno storia vale 1: nessuna stagionalita' inventata. */
export function season(rows: MonthView[], t: Typical, month: string): number {
  const l = rows.filter((r) => r.ym.slice(5) === month && !r.oddOut); if (new Set(l.map((r) => r.ym.slice(0, 4))).size < 2 || !t.out) return 1; const k = l.map((r) => r.out / t.out); return k.every((x) => x > 1.1) || k.every((x) => x < 0.9) ? Math.min(1.5, Math.max(0.6, sum(k) / k.length)) : 1;
}
export function trust(t: Typical | null, months: number, gapDays: number): { level: Trust; reasons: string[] } {
  const reasons: string[] = []; if (!t || t.n < MIN_MONTHS) return { level: 'insufficiente', reasons: [`Servono almeno ${MIN_MONTHS} mesi completi e normali, ne ho ${t?.n ?? 0}. Con meno, l’intervallo sarebbe troppo largo per decidere qualcosa.`] };
  const L: Trust[] = ['bassa', 'media', 'alta']; let k = t.n >= 12 ? 2 : t.n >= 6 ? 1 : 0; if (t.n < 12) reasons.push(`Mese tipo ricavato da ${t.n} mesi: non bastano per vedere spese annuali e stagionali.`);
  if (t.sigma > 0.18 * t.out) { k--; reasons.push('Le tue spese cambiano molto da un mese all’altro.'); } if (months > t.n) { k--; reasons.push(`Guardo ${months} mesi avanti con ${t.n} mesi di storia.`); } if (gapDays > 20) { k--; reasons.push(`I movimenti sono fermi da ${gapDays} giorni.`); }
  return { level: L[Math.max(0, k)], reasons };
}
/**
 * Liquidita' mese per mese dalla data dell'ultimo movimento. Giorno per giorno: impegni alla loro data, spese variabili distribuite, entrate non
 * ricorrenti a fine mese. Un conto non va sotto zero: quello che manca diventa `short`.
 */
export function forecastCash(x: FlowIn, today = x.asOf): FlowOut {
  const rows = reviewMonths(x.items, x.cats, x.full, x.choice ?? {}); const t = typical(rows); const kind = new Map(x.cats.map((c) => [c.id, c.group])); const live = x.rec.filter((r) => r.active && kind.get(r.cat) !== 'trasferimento');
  // Per le entrate vale l'importo tipico: se l'ultimo accredito era una tredicesima non deve ripetersi ogni mese.
  const price = new Map(x.items.map((i) => [i.key, i.cents])); const paid = live.filter((r) => r.cents < 0), got = live.filter((r) => r.cents > 0).map((r) => { const m = Math.round(median(r.keys.slice(-12).map((k) => price.get(k) ?? r.cents))) || r.cents; return { ...r, cents: m, monthly: Math.round((r.monthly * m) / r.cents) }; }); const fixed = 0 - sum(paid.map((r) => r.monthly)), sure = sum(got.map((r) => r.monthly)); const vout = x.own?.out ?? t?.out ?? 0, vin = x.own?.in ?? t?.in ?? 0; const variable = Math.max(0, vout - fixed), otherIn = Math.max(0, vin - sure);
  const said = x.own?.in !== undefined && x.own?.out !== undefined; const auto = trust(t, x.months, Math.max(0, diffDays(x.asOf, today))); const { level, reasons } = auto.level === 'insufficiente' && said ? { level: 'bassa' as Trust, reasons: ['Uso il mese tipo confermato da te: la storia caricata è ancora corta per verificarlo.'] } : auto; const enough = !!t && t.n >= MIN_MONTHS; const sigma = enough ? t.sigma : 0.2 * vout, size1 = enough ? t.n : 1; const seasonal: string[] = []; const months: MonthPlan[] = []; let cash = x.cash, raw = x.cash; const path: { d: string; v: number }[] = []; const first = x.asOf.slice(0, 7); const all = reviewMonths(x.items, x.cats, x.full, x.choice ?? {}, 36);
  const last = monthEnd(addMonths(first, x.months)); const due = upcoming(x.pacs, addDays(x.asOf, 1), last); const ends = x.ends ?? {}; const floor = x.floor ?? 0;
  const events = x.extras.flatMap((e) => (e.yearly ? Array.from({ length: 6 }, (_, k) => ({ ...e, date: sameDay(e.date, 12 * k) })) : [e]));
  const plan: Line[] = [...[...paid, ...got].flatMap((r) => dates(r, x.asOf, last, ends[r.id]).map((d): Line => ({ date: d, label: r.label, cents: r.cents, kind: r.cents > 0 ? 'entrata' : 'fissa' }))), ...due.map((d): Line => ({ date: d.date, label: d.pac.name, cents: -(d.cents + d.pac.fee), kind: 'pac' })), ...events.map((e): Line => ({ date: e.date, label: e.name, cents: e.cents, kind: 'evento' }))];
  for (let m = 0; m <= x.months; m++) {
    const ym = addMonths(first, m); const end = monthEnd(ym); const from = m ? ym + '-01' : addDays(x.asOf, 1); if (from > end) continue; const f = t ? season(all, t, ym.slice(5)) : 1; if (f !== 1) seasonal.push(ym); const days = diffDays(from, end) + 1; const size = diffDays(ym + '-01', end) + 1; const daily = (variable * f) / size;
    const lines = plan.filter((l) => l.date >= from && l.date <= end).sort((a, b) => a.date.localeCompare(b.date)); if (x.toPension) lines.push({ date: end, label: 'Fondo pensione', cents: -x.toPension, kind: 'pensione' }); const start = cash; let min = cash, minDate = from, short = 0;
    for (let d = from; d <= end; d = addDays(d, 1)) { const step = sum(lines.filter((l) => l.date === d).map((l) => l.cents)) - daily + (d === end ? (otherIn * days) / size - ((x.costs ?? 0) * days) / size : 0); cash += step; raw += step; path.push({ d, v: Math.round(raw) }); if (cash < 0) { short -= cash; cash = 0; } if (cash < min) { min = cash; minDate = d; } }
    const pick = (k: Line['kind'][], sign: number) => sum(lines.filter((l) => k.includes(l.kind) && Math.sign(l.cents) === sign).map((l) => l.cents)); const vin = pick(['entrata', 'evento'], 1) + (otherIn * days) / size, vout = -pick(['fissa', 'evento'], -1) + daily * days + ((x.costs ?? 0) * days) / size, inv = -pick(['pac', 'pensione'], -1); const w = spreadAt(m + days / size, sigma, size1);
    const r = Math.round; const low = Math.max(0, r(cash - w)); months.push({ ym, partial: m === 0 && from !== ym + '-01', start: r(start), in: r(vin), out: r(vout), invested: r(inv), end: r(cash), low, high: r(cash + w), min: r(min), minDate, short: r(short), saving: r(vin - vout), alert: short > 0 ? 'scoperto' : min < floor ? 'soglia' : min - w < floor ? 'possibile' : null, lines, season: f });
  }
  return { months, trust: level, reasons, variable: Math.round(variable), otherIn: Math.round(otherIn), fixed: Math.round(fixed) || 0, usual: t, seasonal, path };
}
export interface Back { ym: string; expected: number; actual: number; odd: boolean; saved: boolean }
/** Riprova la previsione sui mesi gia' passati usando solo cio' che si sapeva il giorno prima. Confronta entrate meno uscite, senza spostamenti tra conti. */
export function backcast(x: Pick<FlowIn, 'items' | 'cats' | 'full' | 'choice'>, saved: Saved[] = []): Back[] {
  x = { ...x, own: undefined } as typeof x; const view = reviewMonths(x.items, x.cats, x.full, x.choice ?? {}); const odd = new Set(view.filter((r) => r.oddOut || r.oddIn).map((r) => r.ym));
  return x.full.slice(-6).flatMap((ym): Back[] => {
    const day = addDays(ym + '-01', -1); const known = x.full.filter((m) => m < ym); const a = view.find((v) => v.ym === ym) ?? totals(inMonth(x.items, ym), x.cats); const s = saved.filter((k) => k.at < ym + '-01').at(-1)?.months.find((m) => m.ym === ym);
    if (s) return [{ ym, expected: s.net, actual: a.in - a.out, odd: odd.has(ym), saved: true }]; if (known.length < MIN_MONTHS) return []; const past = x.items.filter((i) => i.date <= day); const o = forecastCash({ ...x, items: past, full: known, rec: recurring(past, day), asOf: day, cash: 1e11, pacs: [], extras: [], months: 1 }); const m = o.months.find((k) => k.ym === ym);
    return m && o.trust !== 'insufficiente' ? [{ ym, expected: m.saving, actual: a.in - a.out, odd: odd.has(ym), saved: false }] : [];
  });
}
/** Previsione conservata una volta per mese, per confrontarla poi con i fatti. */
export interface Saved { at: string; months: { ym: string; net: number; end: number }[] }
export const remember = (old: Saved[], at: string, f: FlowOut): Saved[] | null => (f.trust === 'insufficiente' || old.some((o) => o.at.slice(0, 7) === at.slice(0, 7)) ? null : [...old, { at, months: f.months.filter((m) => !m.partial).map((m) => ({ ym: m.ym, net: m.saving, end: m.end })) }].slice(-24));
/** Accrediti dello stesso datore piu' alti del solito, o doppi nel mese: possibili tredicesima, quattordicesima o premio. Solo proposti. */
export function bonuses(items: Item[], rec: Recurring[]): { label: string; date: string; cents: number }[] {
  const all = rec.filter((r) => r.cents > 0 && r.cadence === 'mensile'); const plus = all.filter(isWage); const taken = new Set(plus.flatMap((r) => r.keys)); const price = new Map(items.map((i) => [i.key, i]));
  // Dentro gli stipendi riconosciuti conta solo la parte molto sopra il solito; gli altri accrediti dello stesso datore sono un di piu'.
  const wages = plus.flatMap((r) => { const pay = r.cents; const over = r.keys.flatMap((k) => { const i = price.get(k); return i && i.cents > pay * 1.4 ? [{ label: i.label, date: i.date, cents: i.cents - pay }] : []; });
    const more = items.filter((i) => i.cents > 0 && !i.inner && !i.refundOf && !taken.has(i.key) && (i.shop === r.shop || (isWage(r) && i.cat === 'stipendio'))); for (const i of more) taken.add(i.key); return [...over, ...more.map((i) => ({ label: i.label, date: i.date, cents: i.cents }))].filter((b) => b.cents >= 0.3 * pay); });
  const others = all.filter((r) => !isWage(r)).flatMap((r) => { const l = items.filter((i) => i.shop === r.shop && i.cents > 0 && !i.inner && !i.refundOf); const pay = median(l.map((i) => i.cents)); const by = new Map<string, Item[]>(); for (const i of l) by.set(i.date.slice(0, 7), [...(by.get(i.date.slice(0, 7)) ?? []), i]);
    return [...by.values()].flatMap((g) => { const [main, ...rest] = [...g].sort((a, b) => Math.abs(a.cents - pay) - Math.abs(b.cents - pay)); return [...(main.cents > pay * 1.4 ? [{ label: main.label, date: main.date, cents: main.cents - pay }] : []), ...rest.map((i) => ({ label: i.label, date: i.date, cents: i.cents }))].filter((b) => b.cents >= 0.3 * pay); }); });
  return [...wages, ...others].sort((a, b) => a.date.localeCompare(b.date));
}
export interface Spendable { ym: string; budget: number; spent: number; left: number; perDay: number; days: number; fixed: number; invested: number; in: number }
/** Quanto resta per le spese variabili del mese: entrate normali, meno impegni e investimenti, meno quanto gia' speso. Null se i dati sono vecchi. */
export function spendable(x: FlowIn, today: string): Spendable | null {
  const cur = today.slice(0, 7); if (x.asOf.slice(0, 7) !== cur && !(x.seen?.slice(0, 7) === cur && x.asOf.slice(0, 7) === addMonths(cur, -1))) return null; const from = x.asOf < cur ? addDays(cur + '-01', -1) : x.asOf; const rows = reviewMonths(x.items, x.cats, x.full, x.choice ?? {}); const t = typical(rows); if (!t || t.n < MIN_MONTHS) return null; const ym = today.slice(0, 7), end = monthEnd(ym); const kind = new Map(x.cats.map((c) => [c.id, c.group])); const live = x.rec.filter((r) => r.active && r.cents < 0 && kind.get(r.cat) !== 'trasferimento'); const keys = new Set(live.flatMap((r) => r.keys)); const now = inMonth(x.items, ym);
  const mine = now.filter((i) => keys.has(i.key)); const fixed = -sum(mine.map((i) => i.cents)) - sum(live.flatMap((r) => dates(r, from, end, x.ends?.[r.id]).map(() => r.cents))); const invested = sum(upcoming(x.pacs, ym + '-01', end).map((d) => d.cents + d.pac.fee)) + (x.toPension ?? 0); const spent = totals(now.filter((i) => !keys.has(i.key)), x.cats).out;
  const planned = -sum(x.extras.filter((e) => e.cents < 0 && e.date > from && e.date <= end).map((e) => e.cents)); const budget = Math.round(t.in - fixed - invested - planned); const left = Math.round(budget - spent); const days = diffDays(today, end) + 1; return { ym, budget, spent, left, perDay: Math.floor(left / days), days, fixed: fixed + planned, invested, in: Math.round(t.in) };
}
