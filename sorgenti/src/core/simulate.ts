import { inMonth, totals } from './analysis';
import type { Category, Item } from './categories';
import { addDays, sameDay, sum } from './dates';
import type { FinMove } from './finmov';
import { upcoming, type Pac } from './pac';

const mean = (x: number[]) => (x.length ? sum(x) / x.length : 0);
/**
 * Meta' piu' fitta dei valori ordinati: descrive il mese tipo anche quando quasi meta' dei mesi e' fuori dal normale,
 * caso in cui la mediana verrebbe trascinata in alto. A parita' vince la finestra piu' bassa.
 */
export function densest(values: number[]): { center: number; spread: number } | null {
  if (values.length < 3) return null; const s = [...values].sort((a, b) => a - b); const h = Math.ceil(s.length / 2); let at = 0;
  for (let i = 1; i + h <= s.length; i++) if (s[i + h - 1] - s[i] < (s[at + h - 1] - s[at]) - 1e-9) at = i;
  const w = s.slice(at, at + h); return { center: mean(w), spread: w[h - 1] - w[0] };
}
/** Un mese e' anomalo se supera il mese tipo di oltre il 35%, o di due volte l'ampiezza dei mesi simili quando sono gia' variabili. */
export const isHigh = (v: number, d: { center: number; spread: number }) => v > d.center + Math.max(0.35 * Math.abs(d.center), 2 * d.spread);

/** Stesso criterio verso il basso, solo per le entrate: succede quando uno stipendio cade nel mese prima o dopo. */
export const isLow = (v: number, d: { center: number; spread: number }) => v < d.center - Math.max(0.35 * Math.abs(d.center), 2 * d.spread);

export interface Why { name: string; extra: number }
export interface MonthView { ym: string; in: number; out: number; oddIn: boolean; oddOut: boolean; auto: { in: boolean; out: boolean }; why: Why[]; top: { label: string; cents: number }[]; /** Spese delle categorie che fanno a se', tolte da `out`. */ apart: number }
export type Choice = Record<string, boolean>;
const APART = /matrimon|nozze|viagg|vacanz/i;
/** Categorie fuori dal mese tipo: matrimonio e viaggi da sole, le altre se l'utente lo dice. Si toglie la spesa, non il mese intero: con poca storia ogni mese conta. */
export const isApart = (c: Category, choice: Choice) => c.group === 'spesa' && (choice['cat:' + c.id] ?? (c.id === 'viaggi' || APART.test(c.name)));
/** Classifica i mesi completi. `choice` ("out:2026-10") sono le correzioni dell'utente e vincono sempre. */
export function reviewMonths(items: Item[], cats: Category[], full: string[], choice: Choice, last = 12): MonthView[] {
  const away = new Set(cats.filter((c) => isApart(c, choice)).map((c) => c.id)); const all = items; items = all.filter((i) => !away.has(i.cat)); const list = full.slice(-last); const t = list.map((ym) => ({ ym, apart: 0 - sum(inMonth(all, ym).filter((i) => away.has(i.cat)).map((i) => i.cents)), l: inMonth(items, ym).filter((i) => !i.inner), ...totals(inMonth(items, ym), cats) })); const dOut = densest(t.map((x) => x.out)), dIn = densest(t.map((x) => x.in));
  const rows = t.map((x) => { const auto = { in: !!dIn && (isHigh(x.in, dIn) || isLow(x.in, dIn)), out: !!dOut && isHigh(x.out, dOut) }; return { x, auto, oddIn: choice['in:' + x.ym] ?? auto.in, oddOut: choice['out:' + x.ym] ?? auto.out }; });
  const spend = cats.filter((c) => c.group === 'spesa'); const of = (l: Item[], id: string) => -sum(l.filter((i) => i.cat === id).map((i) => i.cents)); const calm = rows.filter((r) => !r.oddOut);
  return rows.map(({ x, auto, oddIn, oddOut }) => ({ ym: x.ym, in: x.in, out: x.out, oddIn, oddOut, auto, apart: x.apart,
    why: oddOut ? spend.map((c) => ({ name: c.name, extra: Math.round(of(x.l, c.id) - mean(calm.map((r) => of(r.x.l, c.id)))) })).filter((w) => w.extra > 0).sort((a, b) => b.extra - a.extra).slice(0, 3) : [],
    top: oddOut ? x.l.filter((i) => i.cents < 0).sort((a, b) => a.cents - b.cents).slice(0, 3).map((i) => ({ label: i.label, cents: -i.cents })) : [] }));
}
export interface Typical { in: number; out: number; net: number; sigma: number; n: number; nIn: number; nOut: number; plain: number }
/** Mese tipo: media dei soli mesi normali. `sigma` e' la variabilita' del risparmio, mai sotto il 5% delle uscite. `plain`: media ingenua, per confronto. */
export function typical(rows: MonthView[]): Typical | null {
  const i = rows.filter((r) => !r.oddIn), o = rows.filter((r) => !r.oddOut); if (!i.length || !o.length) return null;
  const vin = mean(i.map((r) => r.in)), vout = mean(o.map((r) => r.out)); const variance = (l: number[], m: number) => (l.length > 1 ? sum(l.map((x) => (x - m) ** 2)) / (l.length - 1) : (0.2 * m) ** 2);
  const s = Math.sqrt(variance(i.map((r) => r.in), vin) + variance(o.map((r) => r.out), vout));
  // Mai sotto il 5% delle uscite. Nessun tetto: tagliare la variabilita' osservata farebbe sembrare sicura una stima che non lo e'.
  return { in: vin, out: vout, net: vin - vout, sigma: Math.max(s, 0.05 * vout), n: Math.min(i.length, o.length), nIn: i.length, nOut: o.length, plain: mean(rows.map((r) => r.in - r.out)) };
}
/** Uscite regolari dal conto Fineco che non passano dai movimenti Intesa: fondo pensione e costi. */
export function finecoRegular(moves: FinMove[], imports: { from: string | null; to: string | null; account?: string }[]): { pension: number; costs: number } {
  const days = new Map<string, number>(); for (const i of imports) if (i.from && i.to) { const k = i.account ?? ''; days.set(k, Math.max(days.get(k) ?? 0, (Date.parse(i.to) - Date.parse(i.from)) / 86400000)); } const months = Math.max(...days.values(), 0) / 30.44; const booked = moves.filter((m) => m.booked);
  const p = booked.filter((m) => m.kind === 'pensione' && m.cents < 0); const last = [...p].sort((a, b) => b.date.localeCompare(a.date)); const end = imports.map((i) => i.to ?? '').sort().at(-1) ?? '';
  const regular = last.length >= 2 && last[0].date >= addDays(end || '2000-01-01', -45); const by = new Map<string, number>(); for (const m of last.slice(0, 12)) by.set(m.date.slice(0, 7), (by.get(m.date.slice(0, 7)) ?? 0) - m.cents);
  return { pension: regular ? Math.round(mean([...by.values()])) : 0, costs: months >= 1.5 ? Math.max(0, Math.round(-sum(booked.filter((m) => m.kind === 'costo').map((m) => m.cents)) / months)) : 0 };
}
export interface Extra { id: string; name: string; date: string; cents: number; yearly?: boolean }
export interface SimInput { from: string; to: string; cash: number; invested: number; pension: number; in: number; out: number; sigma: number; n: number; pacs: Pac[]; toPension: number; costs: number; extras: Extra[]; invRate: [number, number, number]; penRate: [number, number, number] }
export interface Step { date: string; cash: [number, number, number]; inv: [number, number, number]; pen: [number, number, number]; total: [number, number, number]; skipped: [boolean, boolean, boolean]; drawn: [number, number, number]; short: [number, number, number] }
/** Entrate e uscite del mese tipo; senza mesi completi null. Usato anche da riserva, risparmio e verifiche, perche' un matrimonio non deve falsarli. */
export const usual = (x: { items: Item[]; cats: Category[]; full: string[]; choice?: Choice }) => typical(reviewMonths(x.items, x.cats, x.full, x.choice ?? {}));
/** Uscite che potrebbero essere soldi spostati e non spesi: gonfiano le spese e fanno calare la simulazione due volte. */
export function suspects(items: Item[], months: string[], out: number): { shop: string; label: string; kind: 'bonifico' | 'altro'; monthly: number; count: number }[] {
  const m = new Map<string, { shop: string; label: string; kind: 'bonifico' | 'altro'; monthly: number; count: number }>();
  for (const i of items) { if (i.cents >= 0 || i.inner || !i.shop || !months.includes(i.date.slice(0, 7)) || (i.kind !== 'bonifico' && !(i.kind === 'altro' && /fond[oi]\b|invest|eurizon|risparmio|gestione patr|titoli|polizza|\bpac\b/i.test(i.label + ' ' + i.details)))) continue; const kind = i.kind === 'bonifico' ? 'bonifico' : 'altro'; const k = kind + i.shop; const o = m.get(k) ?? { shop: i.shop, label: i.label, kind, monthly: 0, count: 0 }; o.monthly -= i.cents / Math.max(1, months.length); o.count++; m.set(k, o); }
  return [...m.values()].map((x) => ({ ...x, monthly: Math.round(x.monthly) })).filter((x) => x.monthly >= Math.max(3000, 0.04 * out)).sort((a, b) => b.monthly - a.monthly).slice(0, 5);
}
/** Mese tipo voce per voce, senza le categorie a parte: mediana dei mesi completi, o media se sono meno di tre. Base da confermare quando la storia e' corta. */
export function perCategory(items: Item[], cats: Category[], full: string[], choice: Choice): { id: string; name: string; cents: number }[] {
  const l = full.slice(-6); if (!l.length) return []; return cats.filter((c) => c.group === 'spesa' && !isApart(c, choice)).map((c) => { const v = l.map((m) => Math.max(0, -sum(inMonth(items, m).filter((i) => i.cat === c.id).map((i) => i.cents)))).sort((a, b) => a - b); const h = v.length >> 1; const x = v.length < 3 ? mean(v) : v.length % 2 ? v[h] : (v[h - 1] + v[h]) / 2; return { id: c.id, name: c.name, cents: Math.round(x / 1000) * 1000 }; }).filter((x) => x.cents > 0 || items.some((i) => i.cat === x.id));
}
/** Mesi interi tra due date, arrotondati al giorno uguale o precedente. */
export const monthsBetween = (a: string, b: string) => { let k = 0; while (k < 720 && sameDay(a, k + 1) <= b) k++; return k; };
/** 90o percentile della t di Student per 1, 2, 3... gradi di liberta': lascia fuori due casi su dieci anche quando la variabilita' e' stimata su pochi mesi. */
const T90 = [3.078, 1.886, 1.638, 1.533, 1.476, 1.44, 1.415, 1.397, 1.383, 1.372, 1.363, 1.356, 1.35, 1.345, 1.341, 1.337, 1.333, 1.33, 1.328, 1.325, 1.323, 1.321, 1.319];
export const quantile = (n: number) => (n < 2 ? 1.2816 : T90[Math.min(T90.length, Math.floor(n) - 1) - 1]);
/** Con 3 mesi l'intervallo va allargato del 47% rispetto alla normale, con 4 del 28%: sotto 4 la forbice e' troppo larga per decidere qualcosa. */
export const MIN_MONTHS = 4;
/** Quanto puo' allontanarsi il conto dopo k mesi. L'errore sul mese tipo pesa in pieno per un anno, poi rallenta: chi spende troppo se ne accorge e cambia. */
export const spreadAt = (k: number, sigma: number, n: number) => { const e = k <= 12 ? k : Math.sqrt(12 * k); return quantile(n) * sigma * Math.sqrt(k + (e * e) / Math.max(1, n)); };
/**
 * Un passo al mese, tre casi separati: prudente, centrale, favorevole. Un conto non va sotto zero: se i soldi non bastano prima si fermano PAC e
 * versamenti volontari, come farebbe la banca, poi le spese si coprono con gli investimenti. `short` e' cio' che non troverebbe copertura.
 */
export function simulate(x: SimInput): Step[] {
  const N = monthsBetween(x.from, x.to); const due = upcoming(x.pacs, addDays(x.from, 1), x.to); const rate = (r: number) => Math.pow(1 + r / 100, 1 / 12); type T = [number, number, number];
  const ex = x.extras.flatMap((e) => (e.yearly ? Array.from({ length: 61 }, (_, k) => ({ ...e, date: sameDay(e.date, 12 * k) })) : [e])).filter((e) => e.date > x.from && e.date <= x.to);
  const cash: T = [x.cash, x.cash, x.cash], inv: T = [x.invested, x.invested, x.invested], pen: T = [x.pension, x.pension, x.pension], drawn: T = [0, 0, 0], short: T = [0, 0, 0]; const skipped: [boolean, boolean, boolean] = [false, false, false];
  const snap = (date: string): Step => { const r = (t: T) => t.map(Math.round) as T; const c = r(cash), i = r(inv), p = r(pen); return { date, cash: c, inv: i, pen: p, total: [0, 1, 2].map((j) => c[j] + i[j] + p[j]) as T, skipped: [...skipped], drawn: r(drawn), short: r(short) }; }; const out = [snap(x.from)]; let a = x.from;
  for (let k = 1; k <= N; k++) {
    const b = sameDay(x.from, k); const buys = due.filter((d) => d.date > a && d.date <= b); const extra = sum(ex.filter((e) => e.date > a && e.date <= b).map((e) => e.cents)); const step = spreadAt(k, x.sigma, x.n) - spreadAt(k - 1, x.sigma, x.n);
    for (const j of [0, 1, 2] as const) {
      inv[j] *= rate(x.invRate[j]); pen[j] *= rate(x.penRate[j]); cash[j] += x.in - x.out - x.costs + extra + (j - 1) * step; skipped[j] = false;
      for (const d of buys) { const cost = d.cents + d.pac.fee; if (cash[j] >= cost) { cash[j] -= cost; inv[j] += d.cents; } else skipped[j] = true; }
      if (x.toPension) { if (cash[j] >= x.toPension) { cash[j] -= x.toPension; pen[j] += x.toPension; } else skipped[j] = true; }
      if (cash[j] < 0) { const take = Math.min(inv[j], -cash[j]); inv[j] -= take; drawn[j] += take; short[j] += -cash[j] - take; cash[j] = 0; }
    }
    out.push(snap(b)); a = b;
  }
  return out;
}
