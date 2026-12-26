import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { alerts, byCategory, forecast, fullMonths, inMonth, insights, monthsOf, recurring, refunds, totals } from '../src/core/analysis';
import { adopt, classify, DEFAULTS, shopOf, unknown, type Override, type Rule } from '../src/core/categories';
import { build, company, guess, num, overlap, readTable, xray, type Composition } from '../src/core/composition';
import { sameDay } from '../src/core/dates';
import { ProvaDB } from '../src/core/db';
import { dietz, linked, positions, xirr, type Op } from '../src/core/engine';
import { movementsCsv } from '../src/core/export';
import { accountHistory, combine, finecoHistory } from '../src/core/history';
import { isCard, parseIntesa } from '../src/core/intesa';
import { totalUsable } from '../src/core/fineco';
import { finecoTogether } from '../src/core/history';
import { byClass, effective, monthlyFor, project, rebalance, rowsOf, suggest } from '../src/core/invest';
import { reconcile } from '../src/core/reconcile';
import { integrity, moveSnapshot, saveOverride, saveRule, saveSnapshot, setBalance, wipe, write } from '../src/core/store';
import { accounts, covered, latest, portfolioAll, withFineco } from '../src/core/wealth';
import { readWorkbook } from '../src/core/xlsx';

const file = (n: string) => new Uint8Array(readFileSync('test/tmp/' + n));
const movs = (f: string, id = 1) => { const wb = readWorkbook(file(f)); return parseIntesa(wb.sheets.flatMap((x) => x.rows.map((r) => ({ importId: id, sheet: x.name, ...r }))), { id, sha256: String(id).repeat(64), date1904: false }); };
const G = movs('grande.xlsx'); const P = [{ from: G.from, to: G.to }]; const cov = (a: string, b: string) => covered(a, b, P); const ASOF = '2026-11-20';
const items = (rules: Rule[] = [], over: Override[] = []) => classify(reconcile(G.movements, []), DEFAULTS, rules, over);
const euro = (c: number) => (c / 100).toFixed(2);

describe('categorie', () => {
  it('ricava esercente e categoria dalla banca', () => {
    expect(shopOf({ title: 'Addebito diretto disposto a favore di VIDEOFLUSSO MANDATO ABC123', details: '' })).toBe('videoflusso');
    expect(shopOf({ title: 'Pagamento Pos', details: 'Bottega Uno 12' })).toBe('bottega uno');
    const l = items(); const c = (s: string) => l.find((i) => i.shop === s)!.cat;
    expect([c('mercato fantasia'), c('trattoria inventata'), c('videoflusso'), c('stipendio'), c('padrone casa')]).toEqual(['alimentari', 'ristoranti', 'bollette', 'stipendio', 'casa']);
  });
  it('la scelta sul movimento vince sulla regola, la regola sulla banca', () => {
    const k = G.movements.find((m) => m.title === 'Mercato Fantasia')!.key;
    const l = items([{ key: 'm:mercato fantasia', cat: 'famiglia', at: '' }], [{ key: k, cat: 'viaggi' }]).filter((i) => i.shop === 'mercato fantasia');
    expect(l.filter((i) => i.cat === 'viaggi').length).toBe(1); expect(l.filter((i) => i.cat === 'famiglia').length).toBe(l.length - 1);
    expect(items([{ key: 'm:mercato fantasia', cat: 'inesistente', at: '' }]).find((i) => i.shop === 'mercato fantasia')!.cat).toBe('alimentari');
  });
  it('i totali quadrano con la somma dei movimenti', () => {
    const l = items(); const t = totals(l, DEFAULTS); expect(t.in - t.out - t.moved).toBe(G.movements.reduce((a, m) => a + m.cents, 0));
    expect(byCategory(l, DEFAULTS).reduce((a, x) => a + x.cents, 0)).toBe(t.out);
  });
  it('un bonifico verso Fineco esce dalle spese', () => {
    const keys = G.movements.filter((m) => /Titoli Mio/.test(m.title)).map((m) => m.key); const a = totals(items(), DEFAULTS), b = totals(items([], keys.map((key) => ({ key, to: 'fineco' as const }))), DEFAULTS);
    expect(a.out - b.out).toBe(30000 * keys.length); expect(b.moved).toBe(30000 * keys.length);
  });
  it('una regola sul destinatario sposta tutti i suoi bonifici, e un bonifico fisso non diventa abbonamento', () => { const l = items([{ key: 't:conto titoli mio', cat: 'fineco', at: '' }]).filter((i) => i.shop === 'conto titoli mio'); expect(l.length).toBeGreaterThan(10); expect(l.every((i) => i.toFineco && i.inner)).toBe(true); const b = items().find((i) => i.shop === 'conto titoli mio')!; expect(adopt([b], new Set([b.key]), DEFAULTS)[0].cat).toBe('altro'); });
  it('una correzione fatta su un pagamento in attesa segue quello contabilizzato', () => {
    const m = [...movs('intesa1.xlsx', 1).movements, ...movs('intesa2.xlsx', 2).movements]; const p = reconcile(m, []).open.find((x) => x.type === 'contabilizzato')!;
    const l = classify(reconcile(m, [{ key: p.key, yes: true, at: '' }]), DEFAULTS, [], [{ key: p.drop.key, cat: 'viaggi' }]); expect(l.find((i) => i.key === p.keep.key)!.cat).toBe('viaggi');
  });
});
describe('categorie automatiche', () => {
  const one = (title: string, category = 'Altre uscite', kind = 'altro', cents = -1000, n = 1) => Array.from({ length: n }, (_, i) => ({ ...G.movements[0], key: `${title}${i}`, row: i, title, details: 'x', category, kind: kind as never, cents, ident: null, disp: null }));
  const cat = (m: ReturnType<typeof one>, over: Override[] = [], rules: Rule[] = []) => classify(reconcile(m, []), DEFAULTS, rules, over);
  it('riconosce dal nome quando la banca e generica', () => {
    const t: [string, string][] = [['Farmacia Inventata', 'salute'], ['Pizzeria Da Nessuno', 'ristoranti'], ['Panificio Fantasia', 'alimentari'], ['Distributore Carburanti', 'auto'], ['Autoparking Centro', 'trasporti'], ['Hotel Inesistente', 'viaggi'], ['Cinema Finto', 'tempo'], ['Ferramenta Zeta', 'casa'], ['Netflix.com', 'abbonamenti'], ['Asilo Prova', 'famiglia']];
    expect(t.map(([n]) => cat(one(n))[0].cat)).toEqual(t.map((x) => x[1])); expect(cat(one('Zzyx Qwerty'))[0]).toMatchObject({ cat: 'altro', by: 'nessuna' });
  });
  it('se la banca e precisa vince la banca, salvo i servizi in abbonamento', () => { expect(cat(one('Bar Farmacia', 'Generi alimentari e supermercato'))[0]).toMatchObject({ cat: 'alimentari', by: 'banca' }); expect(cat(one('Spotify', 'Domiciliazioni e Utenze'))[0].cat).toBe('abbonamenti'); expect(cat(one('Commissione X', 'Boh', 'commissione'))[0].cat).toBe('tasse'); });
  it('impara da due correzioni uguali, non da correzioni discordi', () => {
    const m = one('Zzyx Qwerty', 'Altre uscite', 'altro', -1000, 4); const k = m.map((x) => x.key); const l = cat(m, [{ key: k[0], cat: 'casa' }, { key: k[1], cat: 'casa' }]); expect(l.map((i) => i.cat)).toEqual(['casa', 'casa', 'casa', 'casa']); expect(l[2].by).toBe('appresa');
    expect(cat(m, [{ key: k[0], cat: 'casa' }, { key: k[1], cat: 'auto' }])[2].cat).toBe('altro');
  });
  it('un importo fisso mensile sconosciuto diventa abbonamento, il resto resta da scegliere', () => { const l = cat([...one('Zzyx Qwerty'), ...one('Kkk Jjj')]); const a = adopt(l, new Set([l[0].key]), DEFAULTS); expect(a[0]).toMatchObject({ cat: 'abbonamenti', by: 'fissa' }); expect(unknown(a).map((x) => x.shop)).toEqual(['kkk jjj']); });
});
describe('titoli per conto', () => {
  it('solo il totale, spostamento di conto e integrita', async () => {
    const db = new ProvaDB('conti', 5); const id = (await saveSnapshot(db, '2026-01-01', [], [], { valueCents: 50000, gainCents: 5000 })) as number; const all = async () => latest(await db.snapshots.toArray());
    expect(portfolioAll(await all())).toMatchObject({ value: 50000, gain: 5000, exact: true, gap: 5000 }); expect(rowsOf(await all(), [])).toMatchObject({ rows: [], total: 50000, other: 50000 });
    await moveSnapshot(db, id, 'Fineco:b'); expect((await all())[0].account).toBe('Fineco:b'); expect((await integrity(db)).intact).toBe(true); await moveSnapshot(db, id); expect((await all())[0].account).toBeUndefined(); expect((await integrity(db)).intact).toBe(true); db.close();
  });
  it('il totale a mano vale senza percentuale, ma se c e deve tornare', () => { expect([{ value: '500,00', gain: '50,00', pct: '' }, { value: '500,00', gain: '50,00', pct: '11,11' }, { value: '500,00', gain: '50,00', pct: '30,00' }, { value: '', gain: '', pct: '' }].map(totalUsable)).toEqual([true, true, false, false]); });
});
describe('piu conti Fineco e fondo pensione', () => {
  const snap = (id: number, date: string, v: number, account?: string, holdings: { name: string; qty: string; gainCents: number; pct: string; edited: boolean; valueCents: number }[] = []) => ({ id, date, at: date, images: [], hash: '', holdings, total: { valueCents: v, gainCents: 0 }, ...(account ? { account } : {}) }); const F = 'Conto Fineco', B = 'Fineco:b'; const h = (name: string, v: number) => ({ name, qty: '2', gainCents: 10, pct: '1,00', edited: false, valueCents: v });
  const bal = (account: string, cents: number, date = '2026-01-10') => ({ account, cents, date, at: '' });
  it('ogni conto separa liquidita, titoli e pensione; il totale conta tutto una volta', () => {
    const b = [bal(F, 1000000), bal(F + '|pensione', 300000), bal(B, 500000)]; const l = accounts(reconcile([], []), b, [], [F, B]); expect(l.map((x) => x.id)).toEqual([F, B]);
    const w = withFineco(l, [snap(1, '2026-01-10', 600000), snap(2, '2026-01-10', 400000, B)], b); expect(w.total).toBe(1500000); expect(w.each.get(F)).toMatchObject({ cash: 100000, titles: 600000, pension: 300000 }); expect(w.each.get(B)).toMatchObject({ cash: 100000, titles: 400000, pension: null }); expect(w.fineco).toMatchObject({ cash: 200000, titles: 1000000, pension: 300000 });
    expect(withFineco(l, [snap(1, '2026-01-10', 600000), snap(3, '2026-02-10', 650000)], b).total).toBe(1550000);
    expect(withFineco(accounts(reconcile([], []), [bal(F, 500000), bal(F + '|pensione', 300000)], []), [snap(1, '2026-01-10', 400000)], [bal(F + '|pensione', 300000)]).fineco.low).toBe(true);
  });
  it('unisce lo stesso titolo su due conti e usa l ultima fotografia di ognuno', () => {
    const s = latest([snap(1, '2026-01-01', 9), snap(2, '2026-01-10', 300, undefined, [h('A', 200), h('C', 100)]), snap(3, '2026-01-05', 100, B, [h('A', 100)])]); expect(s.length).toBe(2); expect(portfolioAll(s)!.value).toBe(400); const r = rowsOf(s, []); expect(r.rows.map((x) => [x.name, x.value, x.qty, x.w])).toEqual([['A', 300, '4', 75], ['C', 100, '2', 25]]);
  });
  it('lo storico parte da quando tutti i conti sono noti', () => { const p = (d: string, v: number, pension = 0) => ({ d, v, titles: null, pension }); expect(finecoTogether([[p('2026-01-01', 10, 3), p('2026-03-01', 20, 4)], [p('2026-02-01', 5)]])).toEqual([p('2026-02-01', 15, 3), p('2026-03-01', 25, 4)]); });
});
it('le carte ricaricabili restano fuori, i pagamenti dal conto restano dentro', () => { const p = movs('carte.xlsx'); expect([p.movements.length, p.declared]).toEqual([8, 8]); const k = p.movements.filter((m) => !isCard(m)); expect(k.length).toBe(6); expect(k.some((m) => /Carta n\./.test(m.details))).toBe(true); });
describe('analisi delle spese', () => {
  const l = items(); const rec = recurring(l, ASOF); const r = (s: string) => rec.find((x) => x.shop === s);
  it('riconosce cadenza, importo fisso e rincaro', () => {
    expect(r('videoflusso')).toMatchObject({ cadence: 'mensile', fixed: true, active: true, cents: -1599, before: 1299, next: '2026-12-12' });
    expect(r('padrone casa')).toMatchObject({ cadence: 'mensile', cents: -65000 }); expect(r('energia finta')).toMatchObject({ cadence: 'bimestrale', fixed: false }); expect(r('stipendio')).toMatchObject({ cadence: 'mensile', cents: 210000 });
    expect(r('mercato fantasia')).toBeUndefined(); expect(r('bottega uno')).toBeUndefined(); expect(r('trattoria inventata')).toBeUndefined();
  });
  it('segnala importo anomalo, doppio addebito e aumento, e tace se lo dici tu', () => {
    const a = alerts(l, rec, ASOF); expect(a.map((x) => x.kind).sort()).toEqual(['alto', 'alto', 'aumento', 'doppio']); expect(a.filter((x) => x.kind === 'alto').map((x) => x.item!.cents).sort()).toEqual([-26000, -7990]);
    const k = a.map((x) => ({ key: x.key, seen: true })); const l2 = items([], k); expect(alerts(l2, recurring(l2, ASOF), ASOF)).toEqual([]);
  });
  it('propone il rimborso senza applicarlo, poi riduce la spesa', () => {
    const [x] = refunds(l); expect(x).toMatchObject({ level: 'probabile' }); expect(x.refund.cents).toBe(7990);
    const b = items([], [{ key: x.refund.key, refundOf: x.source.key }]); const m = (i: typeof l) => totals(inMonth(i, '2026-11'), DEFAULTS); expect(m(l).out - m(b).out).toBe(7990); expect(m(l).in - m(b).in).toBe(7990); expect(refunds(b)).toEqual([]);
  });
  it('mesi completi e previsione di fine mese verificabile', () => {
    const mm = monthsOf(l); expect([mm.length, fullMonths(mm, cov).length]).toEqual([13, 12]);
    const f = forecast(l, DEFAULTS, rec, ASOF, cov)!; expect(f.known.map((k) => k.label)).toEqual(['Stipendio']); expect(f.days).toBe(10); expect(f.delta).toBe(210000 - f.perDay * 10); expect(f.perDay).toBeGreaterThan(1000); expect(f.perDay).toBeLessThan(6000);
    expect(forecast(l, DEFAULTS, rec, ASOF, () => false)).toBeNull();
  });
  it('confronta il mese con gli stessi giorni del precedente', () => { const s = insights(l, DEFAULTS, rec, '2026-11', ASOF, fullMonths(monthsOf(l), cov), euro); expect(s[0]).toMatch(/^Hai speso [\d.]+ in (più|meno) rispetto agli stessi giorni/); expect(s.length).toBeGreaterThan(2); });
  it('il giorno di un pagamento mensile non slitta oltre fine mese', () => expect([sameDay('2026-01-31', 1), sameDay('2024-01-31', 1), sameDay('2026-12-15', 2)]).toEqual(['2026-02-28', '2024-02-29', '2027-02-15']));
});
describe('storico', () => {
  it('ricostruisce i saldi e li ferma dove mancano i file', () => {
    const o = reconcile(G.movements, []); const l = accounts(o, [{ account: 'Conto 9999/00001111', cents: 500000, date: '2026-11-25', at: '' }], P); const h = accountHistory(l[0], o, P);
    expect(h.at(-1)).toEqual({ d: '2026-11-25', v: 500000 }); expect(h[0].d).toBe('2025-11-01');
    const all = G.movements.filter((m) => m.date > '2025-11-01').reduce((a, m) => a + m.cents, 0); expect(h[0].v).toBe(500000 - all);
    const gap = accountHistory(l[0], o, [{ from: '2025-11-01', to: '2026-01-31' }, { from: '2026-03-01', to: '2026-11-20' }]); expect(gap[0].d).toBe('2026-03-01');
  });
  it('unisce le serie solo da quando sono tutte note', () => {
    expect(combine([[{ d: '2026-01-01', v: 1 }, { d: '2026-01-02', v: 2 }, { d: '2026-01-03', v: 3 }], [{ d: '2026-01-02', v: 10 }]])).toEqual([{ d: '2026-01-02', v: 12 }, { d: '2026-01-03', v: 13 }]);
    const snap = (date: string, v: number) => ({ id: 1, date, at: date, images: [], hash: '', holdings: [], total: { valueCents: v, gainCents: 0 } });
    expect(finecoHistory([{ id: 1, account: 'Conto Fineco', cents: 1000, date: '2026-01-10', at: '', computed: null }], [snap('2026-01-10', 900), snap('2026-02-10', 950)]).map((x) => x.v)).toEqual([1000, 1050]);
  });
});
const op = (type: Op['type'], date: string, qty: number, cents: number, fees = 0, x = {}): Op => ({ id: Number(date.replace(/-/g, '')), name: 'A', type, date, qty, cents, fees, ...x });
describe('motore finanziario', () => {
  it('caso di prova del documento', () => {
    const p = positions([op('acquisto', '2026-01-01', 10, 100000, 500), op('acquisto', '2026-02-01', 10, 120000, 500), op('vendita', '2026-03-01', 5, 65000, 500)]).get('A')!;
    expect([p.qty, p.cost, p.realised, p.fees]).toEqual([15, 165750, 9250, 1500]); expect(187500 - p.cost).toBe(21750);
  });
  it('vendita totale, frazionamento, dividendi, vendita eccessiva', () => {
    const p = positions([op('acquisto', '2026-01-01', 3, 10000), op('frazionamento', '2026-01-05', 2, 0), op('dividendo', '2026-01-06', 0, 300, 10), op('vendita', '2026-01-07', 6, 12001)]).get('A')!; expect([p.qty, p.cost, p.realised, p.dividends]).toEqual([0, 0, 2001, 290]);
    expect(positions([op('acquisto', '2026-01-01', 1, 100), op('vendita', '2026-01-02', 2, 100)]).get('A')!.problems.length).toBe(1);
  });
  it('la posizione iniziale assorbe le operazioni precedenti e senza valore di mercato non da un rendimento', () => {
    const p = positions([op('acquisto', '2025-01-01', 10, 1000), op('apertura', '2026-01-01', 10, 900), op('acquisto', '2026-02-01', 10, 1100)]).get('A')!; expect([p.qty, p.cost, p.declared, p.problems.length]).toEqual([20, 2000, true, 2]);
  });
  it('XIRR: casi noti, assenza e soluzioni multiple', () => {
    expect(xirr([{ date: '2025-01-01', cents: -10000 }, { date: '2026-01-01', cents: 11000 }])!).toBeCloseTo(0.1, 6);
    expect(xirr([{ date: '2025-01-01', cents: -10000 }, { date: '2026-01-01', cents: 5000 }])!).toBeCloseTo(-0.5, 6);
    expect(xirr([{ date: '2008-01-01', cents: -1000000 }, { date: '2008-03-01', cents: 275000 }, { date: '2008-10-30', cents: 425000 }, { date: '2009-02-15', cents: 325000 }, { date: '2009-04-01', cents: 275000 }])!).toBeCloseTo(0.373362535, 5);
    expect(xirr([{ date: '2025-01-01', cents: 100 }])).toBeNull(); expect(xirr([{ date: '2024-01-01', cents: -1000 }, { date: '2025-01-01', cents: 2300 }, { date: '2026-01-01', cents: -1320 }])).toBeNull();
  });
  it('Dietz e rendimento concatenato', () => {
    expect(dietz(1000, 1200, '2026-01-01', '2026-01-11', [{ date: '2026-01-06', cents: 100 }])!).toBeCloseTo(100 / 1050, 8);
    const v = [{ d: '2026-01-01', v: 1000 }, { d: '2026-02-01', v: 1100 }, { d: '2026-03-01', v: 1210 }]; expect(linked(v, [])).toMatchObject({ exact: true }); expect(linked(v, [])!.rate).toBeCloseTo(0.21, 8); expect(linked(v, [{ date: '2026-02-10', cents: 50 }])!.exact).toBe(false); expect(linked(v.slice(0, 1), [])).toBeNull();
  });
});
describe('portafoglio', () => {
  const h = (name: string, v: number, type?: string) => ({ name, qty: '1', gainCents: 0, pct: '0,00', edited: false, valueCents: v, ...(type ? { type } : {}) }); const snap = { id: 1, date: '', at: '', images: [], hash: '', holdings: [h('Gamma World Bond UCITS ETF', 3000), h('Alfa Spa', 1000, 'Azione')], total: { valueCents: 5000, gainCents: 0 } };
  it('pesi sul totale, classi proposte, parte non elencata', () => {
    const r = rowsOf([snap], [{ name: 'Alfa Spa', ter: 0, cls: 'Altro' }]); expect(r.rows.map((x) => [x.w, x.cls, x.sure])).toEqual([[60, 'Obbligazioni', false], [20, 'Altro', true]]); expect(r.other).toBe(1000); expect(byClass(r.rows, r.other).map((c) => c.cents)).toEqual([3000, 1000, 1000]); expect(suggest('Qualcosa Srl')).toBeNull(); expect(effective([25, 25, 25, 25])).toBeCloseTo(4);
  });
  it('ribilancia senza vendere e distribuisce ogni centesimo', () => {
    const p = rebalance({ A: 75000, B: 25000 }, { A: 70, B: 30 }, 10000); expect(p.map((x) => x.add)).toEqual([2000, 8000]); expect(p[1].after).toBeCloseTo(30);
    const q = rebalance({ A: 90000, B: 5000, C: 5000 }, { A: 34, B: 33, C: 33 }, 1001); expect(q.reduce((a, x) => a + x.add, 0)).toBe(1001); expect(q.find((x) => x.cls === 'A')!.add).toBe(0);
  });
  it('proiezioni e obiettivi', () => { expect(project(100000, 0, 2, 10)).toEqual([100000, 110000, 121000]); expect(project(0, 10000, 1, 0)).toEqual([0, 120000]); expect(project(100000, 0, 1, 2, 2)[1]).toBe(100000); expect(monthlyFor(120000, 0, 12, 0)).toBe(10000); expect(monthlyFor(100, 200, 12, 0)).toBe(0); });
});
describe('composizioni ETF', () => {
  const comp = (f: string, holding: string): Composition => { const t = readTable(file(f)); const b = build(t, guess(t)!); return { id: 1, holding, file: f, sha: '', at: '', date: '', pieces: b.pieces, total: b.total }; };
  it('legge CSV con preambolo e Excel con pesi in frazione', () => {
    const b = comp('beta.csv', 'B'), g = comp('gamma.xlsx', 'G'); expect([b.pieces.length, b.total]).toEqual([4, 100]); expect(b.pieces[2]).toMatchObject({ n: 'CERVO, PLC', w: 20, s: 'Energy', c: 'United Kingdom' }); expect(g.pieces.map((p) => Math.round(p.w))).toEqual([50, 30, 20]); expect(g.pieces[0].i).toBe('US0000000001');
    expect(['5,92%', '1,234.5', '1.234,5', 'x', '4.2E-2'].map(num)).toEqual([5.92, 1234.5, 1234.5, null, 0.042]); expect(guess([['a', 'b']])).toBeNull();
  });
  it('sovrapposizione e copertura dichiarata', () => {
    const b = comp('beta.csv', 'B'), g = comp('gamma.xlsx', 'G'); expect(company('Société Aquila Corp.')).toBe('SOCIETE AQUILA'); expect(overlap(b.pieces, g.pieces).pct).toBeCloseTo(60);
    const x = xray([{ name: 'B', w: 60, stock: false }, { name: 'Senza file', w: 30, stock: false }, { name: 'BALENA', w: 10, stock: true }], new Map([['B', b]])); expect(x.covered).toBeCloseTo(70); expect(x.names.find((n) => n.n === 'BALENA SA')!.w).toBeCloseTo(31.3); expect(x.countryCover).toBeCloseTo(57.3);
    expect(xray([{ name: 'B', w: 100, stock: false }], new Map([['B', { ...b, pieces: b.pieces.slice(0, 1), total: 40 }]])).covered).toBeCloseTo(40);
  });
});
describe('archivio versione 5', () => {
  it('migra saldi e categorie, poi salva regole e correzioni senza perdere integrita', async () => {
    const a = new ProvaDB('v5', 4); await setBalance(a, 'x', 100, '2026-01-01'); a.close();
    const db = new ProvaDB('v5', 5); expect((await integrity(db)).intact).toBe(true); expect(await db.categories.count()).toBe(DEFAULTS.length); expect((await db.statements.toArray())[0]).toMatchObject({ cents: 100, computed: null });
    await saveOverride(db, { key: 'k', cat: 'casa', note: 'n' }); await saveOverride(db, { key: 'k', note: undefined }); expect(await db.overrides.get('k')).toEqual({ key: 'k', cat: 'casa' }); await saveRule(db, 'm:x', 'auto', ['k']); expect(await db.overrides.get('k')).toEqual({ key: 'k' });
    await setBalance(db, 'x', 200, '2025-12-01'); expect((await db.balances.get('x'))!.cents).toBe(100); expect(await db.statements.count()).toBe(2); expect((await integrity(db)).intact).toBe(true);
    await wipe(db); expect(await db.rules.count()).toBe(0); expect(await db.categories.count()).toBe(DEFAULTS.length); await write(db, async () => undefined); db.close();
  });
  it('neutralizza le formule nel CSV esportato', () => { const s = movementsCsv([{ ...items()[0], label: '=cmd("x")', cents: -1234 }], DEFAULTS); expect(s).toContain('"\'=cmd(""x"")"'); expect(s).toContain('-12,34'); });
  it('regge migliaia di movimenti sovrapposti', () => {
    const big = Array.from({ length: 6 }, (_, k) => G.movements.map((m) => ({ ...m, importId: k + 1, key: `${k}:${m.row}` }))).flat(); const t = performance.now(); const o = reconcile(big, []); const ms = performance.now() - t; expect(big.length).toBeGreaterThan(1800); expect(ms).toBeLessThan(1500);
    expect(o.joined.length).toBeGreaterThan(1000);
  });
});
