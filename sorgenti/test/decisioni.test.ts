import { describe, expect, it } from 'vitest';
import type { Input } from '../src/core/advice';
import { forecastCash, type FlowIn } from '../src/core/cashflow';
import { DEFAULTS, type Item } from '../src/core/categories';
import { MARKS, outcome, settled, tally, type Ctx, type Entry } from '../src/core/diary';
import { BLANK, debtAt, instalment, live } from '../src/core/life';
import { nextEuro } from '../src/core/nexteuro';
import type { Pac } from '../src/core/pac';
import { hold, moves, type Body } from '../src/core/resist';
import { bestDay, ics, renewals, tensions } from '../src/core/tension';
import { recurring } from '../src/core/analysis';
import { addDays } from '../src/core/dates';

const euro = (c: number) => (c / 100).toFixed(2) + ' €';
const it1 = (date: string, cents: number, label: string, cat = 'altro'): Item => ({ key: date + label + cents, date, cents, label, shop: label.toLowerCase(), cat, by: 'banca', kind: 'altro', inner: false, account: 'Conto 1', title: label, details: '', category: '' }) as unknown as Item;
const months = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06']; const items = months.flatMap((m) => [it1(m + '-27', 200000, 'Ditta', 'stipendio'), it1(m + '-05', -80000, 'Affitto Finto', 'casa'), it1(m + '-12', -60000 - Number(m.slice(5)) * 100, 'Mercato', 'alimentari')]);
const pac: Pac = { id: 'p', name: 'Fondo Finto', account: 'Fineco', start: '2026-07-08', every: 1, fee: 0, steps: [{ from: '2026-07-08', cents: 30000 }], pauses: [] };
const flow = (o: Partial<FlowIn> = {}): FlowIn => ({ items, cats: DEFAULTS, rec: recurring(items, '2026-06-30'), full: months, asOf: '2026-06-30', cash: 100000, pacs: [pac], extras: [], months: 3, floor: 20000, ...o });
describe('tensioni e promemoria', () => {
  it('giorno e causa dello scoperto o della soglia', () => {
    const f = forecastCash(flow({ cash: 95000 })); const t = tensions(f, 20000); expect(t.length).toBeGreaterThan(0); expect(t[0].date.startsWith('2026-07')).toBe(true); expect(t[0].causes[0].label).toBe('Affitto Finto'); expect(t[0].miss).toBeGreaterThan(0); expect(f.path.length).toBeGreaterThan(80); expect(tensions(forecastCash(flow({ cash: 5000000 })), 20000)).toEqual([]);
  });
  it('spostare il PAC dopo lo stipendio alza il minimo, e il conto torna con una previsione rifatta', () => {
    const f = forecastCash(flow({ cash: 300000 })); const [s] = bestDay(f.path, [pac], '2026-06-30'); expect(s.day).toBeGreaterThanOrEqual(27); expect(s.to - s.from).toBeGreaterThanOrEqual(5000); const again = forecastCash(flow({ cash: 300000, pacs: [{ ...pac, start: '2026-07-' + s.day, steps: [{ from: '2026-07-' + s.day, cents: 30000 }] }] })); expect(Math.min(...again.path.map((p) => p.v))).toBe(s.to); expect(bestDay(f.path, [{ ...pac, pauses: [{ from: '2026-01-01' }] }], '2026-06-30')).toEqual([]);
  });
  it('rinnovi annuali con data per decidere', () => { const r = { id: 'x', shop: 's', label: 'Polizza Finta', cat: 'altro', cadence: 'annuale', cents: -30000, monthly: -2500, last: '2025-08-10', next: '2026-08-10', n: 1, fixed: true, active: true, before: null, keys: [] } as never; const [k] = renewals([r], '2026-07-01'); expect([k.by, k.days]).toEqual(['2026-07-11', 40]); expect(renewals([r], '2026-08-01')[0].by).toBe('2026-08-01'); expect(renewals([r], '2026-05-01')).toEqual([]); });
  it('evento per il Calendario senza dati', () => { const t = ics('2026-12-31', '2026-12-27T10:00:00.000Z'); expect(t).toContain('DTSTART;VALUE=DATE:20261231'); expect(t).toContain('DTEND;VALUE=DATE:20270101'); expect(t).toContain('DTSTAMP:20261227T100000Z'); expect(t).toMatch(/SUMMARY:Promemoria personale\r\n/); expect(t).not.toMatch(/€|Intesa|Fineco|conto|saldo|PAC/i); });
});
const input = (o: Partial<Input> = {}): Input => ({ items, cats: DEFAULTS, rec: [], alerts: [], full: months, asOf: '2026-06-30', now: '2026-06-30', account: Array.from({ length: 40 }, (_, i) => ({ d: addDays('2026-05-22', i), v: 1000000 })), jar: 0, finCash: 0, hasFineco: true, rows: [], total: 0, months: 3, rates: { net: 2, label: '' }, verdict: {}, euro, pacs: [], cashOf: () => null, nameOf: () => '', ...o }) as Input;
describe('prossimo euro', () => {
  const row = (name: string, value: number, qty: string) => ({ name, qty, value, exact: true, gain: 0, w: 0, cls: 'Azioni globali', sure: true, stock: false }); const rows = [row('A', 900000, '90'), row('B', 100000, '10')];
  it('ordine, somme esatte e nessun euro contato due volte', () => {
    const p = nextEuro({ free: 800000, lock: true, paid: 500000, rate: 33 }, input({ rows, total: 1000000, planned: 100000 }), [{ id: 1, name: 'Bici', target: 120000, have: 0, date: '2027-06-30' }], { A: 50, B: 50 }, 0); expect(p.lines.map((l) => l.id)).toEqual(['riserva', 'spese', 'obiettivi', 'pac', 'pensione', 'riequilibrio', 'resto']); expect(p.lines.reduce((a, l) => a + l.give, 0)).toBe(800000);
    const by = Object.fromEntries(p.lines.map((l) => [l.id, l])); const out = 140350 * 3; expect(by.riserva.give).toBe(out - 200000); expect(by.spese.give).toBe(100000); expect(by.obiettivi.give).toBe(10000); expect(by.pensione).toMatchObject({ give: 30000, gain: 9900 }); expect(p.buys).toEqual([{ name: 'B', qty: Math.floor(by.riequilibrio.need! / 10000), cents: by.riequilibrio.give }]); expect(by.resto.give).toBeLessThan(10000);
  });
  it('dati mancanti: non confrontabile, mai un numero inventato', () => { const p = nextEuro({ free: 100000, lock: true, paid: null, rate: null }, input({ account: [], full: [] }), [], {}, 0); const by = Object.fromEntries(p.lines.map((l) => [l.id, l])); expect([by.riserva.need, by.pensione.need, by.riequilibrio.need]).toEqual([null, null, null]); expect(p.known).toBe(false); expect(by.resto.give).toBe(100000); });
});
describe('diario', () => {
  const e = (o: Partial<Entry>): Entry => ({ id: 'a', at: '2026-01-10T10:00:00Z', tip: 't', title: 'x', choice: 'seguo', why: '', kind: 'vendi', name: 'A', qty: 10, price: 1000, date: '2026-01-10', ...o }); const x: Ctx = { now: '2026-07-20', asOf: '2026-07-19', items: [], euro, priceAt: (_, d) => (d === '2026-04-10' ? { price: 800, date: d } : d === '2026-07-10' ? { price: 1300, date: d } : null) };
  it('confronta col non fare nulla e ammette gli errori', () => { expect(outcome(e({}), 3, x)).toMatchObject({ state: 'misurato', gain: 2000 }); const bad = outcome(e({}), 6, x); expect(bad.gain).toBe(-3000); expect(bad.text).toMatch(/l’app ha sbagliato/); expect(outcome(e({}), 12, x).state).toBe('presto'); expect(outcome(e({ kind: 'compra' }), 6, x).gain).toBe(3000); expect(outcome(e({}), 3, { ...x, priceAt: () => null })).toMatchObject({ state: 'assente', gain: null }); expect(outcome(e({ kind: 'altro' }), 3, x).state).toBe('assente'); });
  it('una disdetta vale solo se gli addebiti sono finiti davvero', () => { const t = e({ kind: 'taglio', shop: 'video', cents: -1000, next: '2026-01-15', every: 1, account: 'Conto 1' }); const other = it1('2026-07-10', -500, 'Pane'); const g = (items: Item[]) => outcome(t, 3, { ...x, items }); expect(g([other]).gain).toBe(3000); expect(g([other, it1('2026-01-15', -1000, 'Video')]).gain).toBe(2000); expect(g(['2026-01-15', '2026-02-15', '2026-03-15'].map((d) => it1(d, -1000, 'Video')).concat(other))).toMatchObject({ gain: 0 }); expect(g([it1('2026-03-01', -500, 'Pane')]).state).toBe('assente'); expect(g([{ ...other, account: 'Conto 2' }]).state).toBe('assente'); expect(outcome({ ...t, next: '2026-12-01', every: 12 }, 3, { ...x, items: [other] })).toMatchObject({ gain: 0 }); });
  it('niente giudizio con pochi casi, e un consiglio deciso non torna subito', () => { const l = Array.from({ length: 9 }, (_, i) => e({ id: String(i) })); expect(tally(l, x)).toMatchObject({ n: 9, bad: 9, enough: false }); expect(tally([...l, e({})], x).enough).toBe(true); expect(settled([e({})], 't', '2026-04-01')).toBe(true); expect(settled([e({})], 't', '2026-04-20')).toBe(false); expect(settled([e({ choice: 'dopo' })], 't', '2026-01-25')).toBe(false); expect(MARKS).toEqual([3, 6, 12]); });
});
describe('resistenza', () => {
  const b: Body = { cash: 600000, invested: 1000000, in: 200000, fixed: 100000, variable: 60000, pac: 20000, cuts: 5000 };
  it('mesi coperti, vendendo poi ai prezzi scesi', () => { expect(hold(b, { drop: 0, income: 0, hit: 0 })).toMatchObject({ cash: null, all: null }); const h = hold(b, { drop: 50, income: 100, hit: 60000 }); expect(h.cash).toBeCloseTo(3); expect(h.all).toBeCloseTo(3 + 500000 / 160000); expect(hold(b, { drop: 100, income: 100, hit: 700000 })).toMatchObject({ cash: 0, short: 100000 }); expect(hold({ ...b, cash: 0, invested: 0 }, { drop: 0, income: 100, hit: 0 })).toMatchObject({ cash: 0, all: 0 }); });
  it('la mossa migliore e davvero quella con piu mesi', () => { const m = moves(b, { drop: 0, income: 100, hit: 0 }, 160000); expect(m[0].id).toBe('cuscino'); for (let i = 1; i < m.length; i++) expect(m[i - 1].gain!).toBeGreaterThanOrEqual(m[i].gain!); expect(moves(b, { drop: 0, income: 0, hit: 0 }, 160000)).toEqual([]); });
});
describe('scelte di vita', () => {
  const base = { from: '2026-07-01', to: '2026-07-01', cash: 2000000, invested: 1000000, pension: 0, in: 200000, out: 150000, sigma: 0, n: 12, pacs: [], toPension: 0, costs: 0, extras: [], invRate: [0, 0, 0] as [number, number, number], penRate: [0, 0, 0] as [number, number, number] };
  it('rata e debito residuo tornano', () => { expect(instalment(12000000, 0, 10)).toBe(100000); const r = instalment(10000000, 3, 20); expect(r).toBeCloseTo(55459.8, 0); expect(debtAt(10000000, 3, 20, 240)).toBe(0); expect(debtAt(10000000, 3, 20, 0)).toBe(10000000); expect(debtAt(10000000, 3, 20, 239)).toBeCloseTo(r / 1.0025, 0); });
  it('senza scelta nulla cambia; una pausa costa esattamente il reddito perso', () => { const no = live(null, base, []); expect(no.at.map((a) => a.net)).toEqual([3600000, 4800000, 6000000, 9000000]); const p = live({ ...BLANK, name: 'Pausa', from: '2027-01-01', income: 100, months: 6 }, base, []); expect(no.at[0].cash - p.at[0].cash).toBe(1200000); expect(p.low.cents).toBeLessThan(no.low.cents + 1); });
  it('casa: anticipo, mutuo, valore e debito entrano nel patrimonio', () => { const c = live({ ...BLANK, name: 'Casa', from: '2026-08-01', once: 1500000, loan: 10000000, rate: 0, years: 20, asset: 11000000 }, base, []); expect(c.pay).toBe(41667); const one = c.at[0]; expect(one.net - one.wealth).toBe(Math.round(11000000 - (10000000 - (10000000 / 240) * 11))); expect(live({ ...BLANK, name: 'x', from: '2026-08-01', once: 2500000 }, base, [{ id: 1, name: 'Bici', target: 100000, have: 0, date: '2026-09-01' }]).goals).toEqual([{ name: 'Bici', ok: false }]); });
});
