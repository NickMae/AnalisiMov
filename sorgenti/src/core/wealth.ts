import type { Balance, Holding, Snapshot } from './db';
import type { Outcome } from './reconcile';

export const FINECO = 'Conto Fineco';
/** Il primo conto Fineco ha un nome fisso, gli altri iniziano con "Fineco:". Il fondo pensione e' un saldo a parte dello stesso conto. */
export const isFineco = (id: string) => id === FINECO || id.startsWith('Fineco:');
/** Investimento tenuto in Intesa: stesse regole di un conto titoli, cioe' il valore scritto comprende tutto e non si somma due volte. */
export const isFund = (id: string) => id.startsWith('Fineco:intesa-');
export const pensionOf = (id: string) => id + '|pensione';
export const JAR = 'Salvadanaio Intesa';
export interface AccountLine { id: string; cents: number | null; asOf: string | null; declared?: Balance; moved: number; gap: boolean }
export interface Period { from: string | null; to: string | null }
const next = (iso: string) => new Date(Date.parse(iso) + 86400000).toISOString().slice(0, 10);

/** I file coprono ogni giorno da `from` a `to`? */
export function covered(from: string, to: string, periods: Period[]): boolean {
  let day = from;
  for (const p of periods.filter((x) => x.from && x.to).sort((a, b) => a.from!.localeCompare(b.from!))) if (p.from! <= day && p.to! >= day) day = next(p.to!);
  return day > to;
}
/** Saldo = saldo dichiarato + movimenti successivi. Senza saldo dichiarato non si inventa nulla. */
export function accounts(o: Outcome, balances: Balance[], periods: Period[], extra: string[] = [], cards: string[] = []): AccountLine[] {
  const last = periods.map((p) => p.to).filter((x): x is string => !!x).sort().at(-1) ?? null;
  const ids = [...new Set([...o.active.map((m) => m.account), ...cards])];
  const line = (id: string, flow: { eff: string; cents: number }[]): AccountLine => {
    const d = balances.find((b) => b.account === id);
    if (!d) return { id, cents: null, asOf: null, moved: 0, gap: false };
    const moved = flow.filter((f) => f.eff > d.date).reduce((a, f) => a + f.cents, 0);
    const asOf = flow.length && last && last > d.date ? last : d.date;
    return { id, cents: d.cents + moved, asOf, declared: d, moved, gap: !cards.includes(id) && asOf > d.date && !covered(next(d.date), asOf, periods) };
  };
  const out = ids.map((id) => line(id, o.active.filter((m) => m.account === id)));
  const jar = o.active.filter((m) => m.kind === 'salvadanaio');
  if (jar.length) out.push(line(JAR, jar.map((m) => ({ eff: m.eff, cents: -m.cents }))));
  for (const id of [FINECO, ...extra.filter((x) => x !== FINECO)]) out.push(line(id, []));
  return out;
}
export interface Estimate { cost: number; value: number; low: number; high: number; exact: boolean }
/** Valore di un titolo: quello letto, se c'e'. Altrimenti stimato: costo = guadagno / percentuale, con l'intervallo dovuto all'arrotondamento. */
export function estimate(h: Pick<Holding, 'gainCents' | 'pct' | 'valueCents'>): Estimate | null {
  if (h.valueCents !== undefined) return { cost: h.valueCents - h.gainCents, value: h.valueCents, low: h.valueCents, high: h.valueCents, exact: true };
  const p = Number(h.pct.replace(/\./g, '').replace(',', '.'));
  if (!Number.isFinite(p) || Math.abs(p) < 0.01 || !h.gainCents || Math.sign(p) !== Math.sign(h.gainCents)) return null;
  const at = (x: number) => (Math.abs(h.gainCents) / x) * 100;
  const a = Math.abs(p);
  const cost = Math.round(at(a));
  return { cost, value: cost + h.gainCents, low: Math.round(at(a + 0.005)) + h.gainCents, high: Math.round(at(a - 0.005)) + h.gainCents, exact: false };
}
/** Il totale e' esatto se letto dall'intestazione o se ogni titolo ha il suo valore. `gap`: guadagno non spiegato dai titoli salvati. */
export function portfolio(s: Snapshot | undefined) {
  if (!s) return null;
  const e = s.holdings.map(estimate);
  const sum = (k: 'value' | 'low' | 'high') => e.reduce((a, x) => a + (x?.[k] ?? 0), 0);
  const gain = s.holdings.reduce((a, h) => a + h.gainCents, 0);
  const base = { count: e.length, missing: s.total ? 0 : e.filter((x) => !x).length };
  if (s.total) return { ...base, value: s.total.valueCents, low: s.total.valueCents, high: s.total.valueCents, gain: s.total.gainCents, exact: true, gap: s.total.gainCents - gain };
  return { ...base, value: sum('value'), low: sum('low'), high: sum('high'), gain, exact: e.every((x) => x?.exact), gap: null };
}
/** Somma i portafogli di piu' conti. */
export function portfolioAll(list: Snapshot[]) {
  const p = list.map((s) => portfolio(s)!); if (!p.length) return null;
  const add = (k: 'count' | 'missing' | 'value' | 'low' | 'high' | 'gain') => p.reduce((a, x) => a + x[k], 0); const gaps = p.filter((x) => x.gap !== null);
  return { count: add('count'), missing: add('missing'), value: add('value'), low: add('low'), high: add('high'), gain: add('gain'), exact: p.every((x) => x.exact), gap: gaps.length ? gaps.reduce((a, x) => a + x.gap!, 0) : null };
}
export const order = (l: Snapshot[]) => [...l].sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at));
/** L'ultima fotografia di ogni conto. */
export const latest = (l: Snapshot[]) => [...new Map(order(l).map((s) => [s.account ?? FINECO, s])).values()];
export interface Fineco { cents: number | null; cash: number | null; titles: number | null; pension: number | null; asOf: string | null; exact: boolean; low: boolean }
/**
 * Il saldo che l'utente legge in Fineco comprende gia' titoli e fondo pensione. La liquidita' e' la differenza alla data del saldo;
 * se poi arriva una fotografia piu' recente si aggiorna solo la parte titoli. Nulla si somma due volte.
 */
function one(line: AccountLine, snapshots: Snapshot[], pension: number | null): Fineco {
  const list = order(snapshots); const last = list.at(-1); const now = portfolio(last); const titles = now ? now.value : null; const d = line.declared; const pen = pension ?? 0;
  if (!d) return { cents: titles === null && pension === null ? null : (titles ?? 0) + pen, cash: null, titles, pension, asOf: last?.date ?? null, exact: now?.exact ?? true, low: false };
  const then = portfolio(list.filter((s) => s.date <= d.date).at(-1) ?? list[0]);
  const cash = then ? d.cents - then.value - pen : null; const low = (cash !== null && cash < 0) || pen > d.cents;
  return { cents: cash === null || low ? d.cents : cash + titles! + pen, cash: low ? null : cash, titles, pension, asOf: last && last.date > d.date ? last.date : d.date, exact: !then || (then.exact && now!.exact), low };
}
export function withFineco(lines: AccountLine[], snapshots: Snapshot[], pensions: Balance[] = []): { total: number; fineco: Fineco; each: Map<string, Fineco> } {
  const others = lines.filter((l) => !isFineco(l.id)).reduce((a, l) => a + (l.cents ?? 0), 0);
  const each = new Map(lines.filter((l) => isFineco(l.id)).map((l) => [l.id, one(l, snapshots.filter((s) => (s.account ?? FINECO) === l.id), pensions.find((p) => p.account === pensionOf(l.id))?.cents ?? null)]));
  const all = [...each.values()]; const add = (k: 'cents' | 'cash' | 'titles' | 'pension') => { const v = all.map((x) => x[k]).filter((x): x is number => x !== null); return v.length ? v.reduce((a, b) => a + b, 0) : null; };
  const f: Fineco = { cents: add('cents'), cash: add('cash'), titles: add('titles'), pension: add('pension'), asOf: all.map((x) => x.asOf).filter((x): x is string => !!x).sort().at(-1) ?? null, exact: all.every((x) => x.exact), low: all.some((x) => x.low) };
  return { total: others + (f.cents ?? 0), fineco: f, each };
}
/** Uscite ed entrate di un mese: esclusi Salvadanaio e trasferimenti indicati dall'utente. */
export function month(o: Outcome, ym: string) {
  const inner = (m: Outcome['active'][number]) => m.kind === 'salvadanaio' || o.own.has(m.key);
  const l = o.active.filter((m) => m.date.startsWith(ym));
  const s = (f: (m: Outcome['active'][number]) => boolean) => l.filter(f).reduce((a, m) => a + m.cents, 0);
  return { out: -s((m) => !inner(m) && m.cents < 0), in: s((m) => !inner(m) && m.cents > 0), moved: -s(inner), count: l.length };
}
/**
 * Liquidita' Fineco davvero disponibile. Il totale comprende titoli e fondo pensione: se uno dei due non e' noto, la differenza non e' liquidita'
 * e il conto resta fuori, con il motivo.
 */
export function sureCash(ids: string[], each: Map<string, Fineco>, snaps: Snapshot[], pays: (id: string) => boolean): { cents: number; out: { id: string; why: string }[] } {
  const out: { id: string; why: string }[] = []; let cents = 0;
  for (const id of ids) { const f = each.get(id); if (!f || f.cents === null) continue; const p = portfolio(snaps.find((s) => (s.account ?? FINECO) === id));
    if (f.titles === null) out.push({ id, why: 'il totale comprende i titoli, che non ho' }); else if (f.cash === null) { if (f.low) out.push({ id, why: 'il totale scritto è più basso dei titoli' }); } else if (f.pension === null && pays(id)) out.push({ id, why: 'versi al fondo pensione ma non hai scritto quanto vale' }); else if (p && p.missing > 0) out.push({ id, why: 'alcuni titoli non hanno un valore' }); else cents += Math.max(0, f.cash); }
  return { cents, out };
}
