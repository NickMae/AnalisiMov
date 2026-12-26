import type { Snapshot } from './db';
import { diffDays, sum } from './dates';
import { linked, xirr, type Flow } from './engine';
import { estimate, FINECO, order, portfolio } from './wealth';

/** Operazione letta dai movimenti. `cents` ha il segno del conto: negativo per un acquisto o una ritenuta. */
export interface Trade { date: string; kind: 'acquisto' | 'vendita' | 'dividendo' | 'ritenuta' | 'costo'; cents: number; name: string | null; qty: number }
export interface Sleeve { id: string; snaps: Snapshot[]; trades: Trade[]; covers: (from: string, to: string) => boolean }
/** Cambio EURUSD noto a una data, o null. */
export type Fx = (date: string) => number | null;
export interface Piece { name: string; before: number; after: number; capital: number; price: number; traded: number; fx: number | null; why: string | null }
export interface Perf {
  id: string; from: string; to: string; days: number; exact: boolean; covered: boolean; before: number; after: number;
  bought: number; sold: number; dividends: number; withheld: number; costs: number;
  /** Variazione del guadagno sui titoli in portafoglio, guadagno incassato con le vendite, costi entrati nel carico. */
  unrealised: number; realised: number | null; load: number; openGain: number;
  /** Null senza movimenti che coprono il periodo: la sola differenza tra due valori non e' un rendimento. */
  result: number | null; twr: { rate: number; exact: boolean } | null; irr: number | null; pieces: Piece[];
}
const num = (q: string) => Number(q.replace(/\./g, '').replace(',', '.')) || 0;
const flat = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
/** Una fotografia per data: se due hanno la stessa data vale l'ultima. */
export const daily = (l: Snapshot[]) => [...new Map(order(l).map((s) => [s.date, s])).values()];

/**
 * Variazione di ogni titolo divisa in tre parti che sommano sempre: capitale versato o tolto, prezzo sulle quote iniziali, risultato delle quote
 * scambiate. Se le quantita' non si spiegano con le operazioni lette, il titolo resta "non spiegato" e nessun effetto gli viene attribuito.
 */
export function pieces(a: Snapshot, b: Snapshot, trades: Trade[], link: (n: string) => string | null, usd: (n: string) => boolean, fx: Fx): Piece[] {
  const out: Piece[] = []; const names = [...new Set([...a.holdings, ...b.holdings].map((h) => h.name))]; const f0 = fx(a.date), f1 = fx(b.date);
  for (const name of names) {
    const h0 = a.holdings.find((h) => h.name === name), h1 = b.holdings.find((h) => h.name === name); const e0 = h0 && estimate(h0), e1 = h1 && estimate(h1); const q0 = h0 ? num(h0.qty) : 0, q1 = h1 ? num(h1.qty) : 0;
    const none = (why: string): Piece => ({ name, before: e0?.value ?? 0, after: e1?.value ?? 0, capital: 0, price: 0, traded: 0, fx: null, why });
    if ((h0 && !e0) || (h1 && !e1)) { out.push(none('valore non leggibile')); continue; } const v0 = e0?.value ?? 0, v1 = e1?.value ?? 0;
    const mine = trades.filter((t) => t.name && (t.kind === 'acquisto' || t.kind === 'vendita') && (link(t.name) ?? t.name) === name); const dq = sum(mine.map((t) => (t.kind === 'acquisto' ? t.qty : -t.qty)));
    if (Math.abs(q1 - q0 - dq) > Math.max(0.01, 0.001 * Math.max(q0, q1))) { out.push(none(mine.length ? 'le quantità non tornano con i movimenti' : 'quantità cambiata senza un movimento letto')); continue; }
    const capital = -sum(mine.map((t) => t.cents)); const price = q0 ? (q1 ? Math.round(q0 * (v1 / q1)) - v0 : -capital - v0) : 0; const traded = v1 - v0 - capital - price; let ex: number | null = null;
    if (usd(name) && f0 && f1 && v0 && q1) { const r = f0 / f1 - 1; const local = (1 + price / v0) / (1 + r) - 1; ex = Math.round(v0 * (1 + local) * r); }
    out.push({ name, before: v0, after: v1, capital, price: price - (ex ?? 0), traded, fx: ex, why: null });
  }
  return out.sort((x, y) => Math.abs(y.price + y.traded + (y.fx ?? 0)) - Math.abs(x.price + x.traded + (x.fx ?? 0)));
}
/** Rendimento dei soli titoli di un conto tra la prima e l'ultima fotografia. Misura economica, mai fiscale. */
export function perf(s: Sleeve, link: (n: string) => string | null = () => null, usd: (n: string) => boolean = () => false, fx: Fx = () => null): Perf | null {
  const l = daily(s.snaps); if (l.length < 2) return null; const a = l[0], b = l.at(-1)!; const pa = portfolio(a)!, pb = portfolio(b)!; const t = s.trades.filter((x) => x.date > a.date && x.date <= b.date);
  const of = (...k: Trade['kind'][]) => sum(t.filter((x) => k.includes(x.kind)).map((x) => x.cents)); const bought = -of('acquisto'), sold = of('vendita'), dividends = of('dividendo'), withheld = -of('ritenuta'), costs = -of('costo'); const covered = s.covers(a.date, b.date);
  const cost0 = pa.value - pa.gain, cost1 = pb.value - pb.gain; const left = cost0 + bought - cost1; const complete = pa.missing === 0 && pb.missing === 0; const base = { id: s.id, from: a.date, to: b.date, days: diffDays(a.date, b.date), exact: pa.exact && pb.exact, covered, before: pa.value, after: pb.value, bought, sold, dividends, withheld, costs, unrealised: pb.gain - pa.gain, openGain: pb.gain };
  if (!covered || !complete) return { ...base, realised: null, load: 0, result: null, twr: null, irr: null, pieces: covered ? pieces(a, b, t, link, usd, fx) : [] };
  const flows: Flow[] = t.filter((x) => x.kind !== 'costo').map((x) => ({ date: x.date, cents: -x.cents })); const twr = linked(l.map((x) => ({ d: x.date, v: portfolio(x)!.value })), flows);
  // Con una vendita il costo uscito e' cost0 + acquisti - cost1. Senza vendite la stessa differenza sono commissioni e arrotondamenti nel carico.
  return { ...base, realised: sold ? sold - left : 0, load: sold ? 0 : left, result: pb.value - pa.value - bought + sold + dividends - withheld,
    twr: twr && { rate: twr.rate, exact: twr.exact && base.exact }, irr: base.days >= 90 ? xirr([{ date: a.date, cents: -pa.value }, ...flows.map((f) => ({ date: f.date, cents: -f.cents })), { date: b.date, cents: pb.value }]) : null, pieces: pieces(a, b, t, link, usd, fx) };
}
export const bySleeve = (snaps: Snapshot[]) => { const m = new Map<string, Snapshot[]>(); for (const s of order(snaps)) { const k = s.account ?? FINECO; m.set(k, [...(m.get(k) ?? []), s]); } return m; };
export interface Total { ok: Perf[]; blind: Perf[]; before: number; after: number; bought: number; sold: number; dividends: number; withheld: number; costs: number; unrealised: number; realised: number; load: number; result: number; price: number; traded: number; fx: number; fxKnown: number; unexplained: number; irr: number | null; from: string; to: string }
/** Somma i conti misurabili. Il TWR resta per conto: con date diverse una media sarebbe inventata. */
export function together(list: Perf[]): Total | null {
  if (!list.length) return null; const ok = list.filter((p) => p.result !== null), blind = list.filter((p) => p.result === null); const add = (f: (p: Perf) => number) => sum(ok.map(f)); const pc = ok.flatMap((p) => p.pieces); const good = pc.filter((p) => !p.why);
  return { ok, blind, before: add((p) => p.before), after: add((p) => p.after), bought: add((p) => p.bought), sold: add((p) => p.sold), dividends: add((p) => p.dividends), withheld: add((p) => p.withheld), costs: add((p) => p.costs), unrealised: add((p) => p.unrealised), realised: add((p) => p.realised!), load: add((p) => p.load), result: add((p) => p.result!),
    price: sum(good.map((p) => p.price)), traded: sum(good.map((p) => p.traded)), fx: sum(good.map((p) => p.fx ?? 0)), fxKnown: good.filter((p) => p.fx !== null).length, unexplained: pc.length - good.length, irr: ok.length === 1 ? ok[0].irr : null, from: list.map((p) => p.from).sort()[0], to: list.map((p) => p.to).sort().at(-1)! };
}
export const same = (a: string, b: string) => flat(a) === flat(b);
