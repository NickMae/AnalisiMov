import { readdirSync, readFileSync } from 'node:fs';
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { alerts, byCategory, forecast, fullMonths, inMonth, insights, monthsOf, recurring, refunds, totals } from '../src/core/analysis';
import { amountAt, instalments, nextOne, status, type Pac } from '../src/core/pac';
import { coverage, overall, plan, STRESS } from '../src/core/check';
import { recent, dossierFor, parseDossiers, propose, validIsin } from '../src/core/propose';
import { linkOf, mergeMoves, parseFinecoMoves, rhythm, suggestTitle, summary } from '../src/core/finmov';
import { type RawRow } from '../src/core/db';
import { archive, removeFinAccount, resetAdvice, saveFund, saveInstrument, saveSetting, saveFinAccount } from '../src/core/store';
import { load } from '../src/ui/useData';
import { match, priced } from '../src/core/pac';
import { perf, pieces, together, type Trade } from '../src/core/perf';
import { backcast, bonuses, dates, forecastCash, remember, season, spendable, trust, type FlowIn } from '../src/core/cashflow';
import { apply, DROPS, loss, picture, scen } from '../src/core/whatif';
import { fxOf, hits, mentions, parseFeed, solicitation, topic } from '../src/core/feed';
import { factsFor } from '../src/core/catalog';
import { day as day2, PAGES } from '../scripts/pagine';
import { answer, span, type World } from '../src/core/ask';
import { art, dell, trust as trustOf, verdict } from '../src/core/verdict';
import { join as joinRows, like, readFrames, safe } from '../src/core/recording';
import { changed, keeper } from '../src/core/video';
import { parseFineco } from '../src/core/fineco';
import { backtest as past } from '../src/core/backtest';
import { treemap } from '../src/core/treemap';
import { unit, watchHits } from '../src/core/alerts';
import { carry, propose as proposeB, setAside, statusOf, type Budget } from '../src/core/budget';
import { calendar, offset } from '../src/core/calendar';
import { findTrips, trip } from '../src/core/trips';
import { arrange } from '../src/ui/Home';
import { gap } from '../src/core/propose';
import { reserve } from '../src/core/advice';
import { coupons, expected, freedom, market, review, waiting } from '../src/core/review';
import { sureCash } from '../src/core/wealth';
import { parseFund } from '../src/core/fund';
import { densest, finecoRegular, isHigh, isLow, spreadAt, suspects, usual, monthsBetween, reviewMonths, simulate, typical, type SimInput } from '../src/core/simulate';
import { assetFor, CATALOG } from '../src/core/catalog';
import { address, check, DAILY, MarketDB, parseNews, parseWeekly, tagOf, update } from '../src/core/market';
import { backtest, byWeek, scenarios, signal } from '../src/core/quant';
import { radar } from '../src/core/radar';
import { folioTips, monthlyLeft, monthlyOut, pension, RATES, tips } from '../src/core/advice';
import { adopt, classify, DEFAULTS, shopOf, unknown, type Override, type Rule } from '../src/core/categories';
import { build, company, guess, num, overlap, readTable, xray, type Composition } from '../src/core/composition';
import { addMonths, monthEnd, sameDay } from '../src/core/dates';
import { risk } from '../src/core/risk';
import { roundUp } from '../src/core/round';
import { ProvaDB } from '../src/core/db';
import { dietz, linked, positions, xirr, type Op } from '../src/core/engine';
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
describe('consigli', () => {
  const l = items(); const rec = recurring(l, ASOF); const row = (name: string, w: number, x: object = {}) => ({ name, qty: '1', value: w * 10000, exact: true, gain: 0, w, cls: 'Altro', sure: true, stock: false, ...x }); const flat = (v: number) => Array.from({ length: 91 }, (_, i) => ({ d: new Date(Date.parse(ASOF) - (90 - i) * 86400000).toISOString().slice(0, 10), v }));
  const base = { items: l, cats: DEFAULTS, rec, alerts: alerts(l, rec, ASOF), full: fullMonths(monthsOf(l), cov), asOf: ASOF, account: flat(1500000), jar: 0, finCash: 0, hasFineco: true, rows: [], total: 0, months: 3, rates: RATES, verdict: {}, euro, now: ASOF, pacs: [] as Pac[], cashOf: () => 5000 as number | null, nameOf: () => 'Uno' };
  const get = (x: object, id: string) => tips({ ...base, ...x }).find((t) => t.id === id);
  it('liquidita: riserva, parte ferma e resa seguono le ipotesi dichiarate', () => {
    const t = get({}, 'liquidita')!; const idle = Math.floor((1500000 - monthlyOut(base) * 3) / 10000) * 10000; expect(t.year).toBe(Math.round(idle * 0.0276)); expect(t.sure).toBe(false);
    expect(get({ account: flat(200000) }, 'liquidita')).toBeUndefined(); expect(get({ account: flat(200000) }, 'riserva')!.why).toContain('tu ne vuoi 3'); expect(get({ account: [] }, 'liquidita')).toBeUndefined();
  });
  it('tagli scelti da te, rincari, doppi addebiti', () => { const v = rec.find((r) => r.shop === 'videoflusso')!; expect(get({}, 'tagli')).toBeUndefined(); expect(get({ verdict: { [v.id]: 'taglio' } }, 'tagli')!.year).toBe(1599 * 12); expect(get({}, 'rincaro:' + v.id)!.year).toBe(3600); expect(get({ verdict: { [v.id]: 'taglio' } }, 'rincaro:' + v.id)).toBeUndefined(); expect(tips(base).filter((t) => t.id.startsWith('doppio')).map((t) => t.once)).toEqual([1840]); });
  it('commissioni annue dai mesi completi e bollo solo nella fascia evitabile', () => {
    const fee = base.full.slice(-12).flatMap((m, i) => [0, 1].map((k) => ({ ...l[0], key: `f${i}${k}`, date: m + '-10', kind: 'commissione' as const, cents: -50, label: 'Commissione', details: '' }))); expect(get({ items: [...l, ...fee] }, 'commissioni')!.year).toBe(1200); expect(get({}, 'commissioni')).toBeUndefined();
    expect(get({ account: flat(600000) }, 'bollo')!.year).toBe(3420); expect(get({ account: flat(400000) }, 'bollo')).toBeUndefined(); expect(get({ account: flat(1500000) }, 'bollo')).toBeUndefined();
  });
  it('portafoglio: doppioni, temi, tetto, dividendi e costi, senza dire compra o vendi', () => {
    const t = folioTips([row('Global All-World ETF', 50, { cls: 'Azioni globali', ter: 0.1 }), row('Some Emerging ETF (Dist)', 10), row('Quantum Fund', 15, { cls: 'Azioni di area o settore', ter: 0.6 }), row('Alfa Quant', 12, { cls: 'Azioni singole', stock: true }), ...['A', 'B', 'C'].map((n) => row(n, 2))], euro);
    expect(t.map((x) => x.id).sort()).toEqual(['briciole', 'costi', 'dividendi', 'emergenti', 'grande', 'satelliti', 'tema:quantistico']); expect(t.find((x) => x.id === 'costi')!.why).toContain(euro(750)); expect(t.map((x) => x.title + x.todo).join(' ')).not.toMatch(/\b(compra|vendi)\b/i); expect(folioTips([], euro)).toEqual([]);
  });
  it('fondo pensione: tetto rispettato', () => { expect(pension(330000, 100000, 33)).toEqual({ room: 200000, used: 100000, saving: 33000, over: 0 }); expect(pension(500000, 100000, 43)).toMatchObject({ used: 30000, saving: 12900, over: 70000 }); expect(pension(900000, 1, 23).saving).toBe(0); });
});
describe('PAC', () => {
  const p: Pac = { id: 'a', name: 'Fondo Prova', account: 'Conto Fineco', start: '2026-01-31', every: 1, fee: 200, steps: [{ from: '2026-01-31', cents: 10000 }, { from: '2026-04-01', cents: 15000 }], pauses: [{ from: '2026-05-01', to: '2026-05-31' }] };
  it('fine mese, cambio rata e pausa', () => { expect(instalments(p, '2026-01-01', '2026-06-30').map((x) => [x.date, x.cents])).toEqual([['2026-01-31', 10000], ['2026-02-28', 10000], ['2026-03-31', 10000], ['2026-04-30', 15000], ['2026-06-30', 15000]]); expect(amountAt(p, '2026-03-31')).toBe(10000); const s = status(p, '2026-06-30'); expect([s.count, s.paid, s.fees, s.monthly]).toEqual([5, 60000, 1000, 15000]); });
  it('prossima rata: futuro lontano, oggi, terminato, in pausa', () => { expect(nextOne({ ...p, start: '2028-03-10', steps: [{ from: '2028-03-10', cents: 1 }] }, '2026-01-01')!.date).toBe('2028-03-10'); expect(nextOne(p, '2026-06-30')!.date).toBe('2026-06-30'); expect(nextOne(p, '2026-07-01')!.date).toBe('2026-07-31'); expect(nextOne({ ...p, every: 12 }, '2026-02-01')!.date).toBe('2027-01-31'); expect(status({ ...p, end: '2026-06-01' }, '2026-07-01')).toMatchObject({ over: true, next: null, monthly: 0, count: 4 }); expect(status({ ...p, pauses: [{ from: '2026-06-01' }] }, '2026-07-01')).toMatchObject({ stop: true, next: null, count: 5 }); });
  it('consigli: commissioni, liquidita del conto', () => { const l = items(); const x = { items: l, cats: DEFAULTS, rec: [], alerts: [], full: [], asOf: ASOF, account: [], jar: 0, finCash: 0, hasFineco: true, rows: [], total: 0, months: 3, rates: RATES, verdict: {}, euro, now: '2026-06-30', pacs: [p], cashOf: () => 5000, nameOf: () => 'Uno' }; const t = tips(x); expect(t.find((k) => k.id === 'pac-costi')!.year).toBe(1600); expect(t.find((k) => k.id === 'pac-saldo:Conto Fineco')!.why).toContain(euro(15200)); expect(tips({ ...x, cashOf: () => null }).some((k) => k.id.startsWith('pac-saldo'))).toBe(false); });
});
describe('copertura e piano', () => {
  const full = ['2026-01', '2026-02', '2026-03', '2026-04']; const seed = items()[0]; const mk = (d: string, cents: number) => ({ ...seed, key: d + cents, date: d, cents, kind: 'altro' as const, label: 'x', details: '', cat: cents > 0 ? DEFAULTS.find((c) => c.group === 'entrata')!.id : DEFAULTS.find((c) => c.group === 'spesa')!.id, inner: false });
  const mv = full.flatMap((m) => [mk(m + '-01', 200000), mk(m + '-05', -150000)]); const x = (cash: number, more: object = {}) => ({ items: mv, cats: DEFAULTS, rec: [], alerts: [], full, asOf: '2026-04-30', account: Array.from({ length: 30 }, (_, i) => ({ d: `2026-04-${String(i + 1).padStart(2, '0')}`, v: cash })), jar: 0, finCash: 0, hasFineco: true, rows: [], total: 0, months: 3, rates: RATES, verdict: {}, euro, now: '2026-05-01', pacs: [] as Pac[], cashOf: () => null, nameOf: () => '', ...more });
  const ask = { name: 'Fondo', cls: 'Azioni globali', cents: 200000, kind: 'once' as const, years: 10, spread: 1, fee: 0 }; const tot = (p: ReturnType<typeof plan>) => p.steps.reduce((a, s) => a + s.cents, 0);
  it('una somma: subito, a tappe, distribuita, non adesso', () => {
    const a = plan(ask, x(700000)); expect([a.verdict, a.steps.length, tot(a)]).toEqual(['si', 1, 200000]);
    const b = plan(ask, x(550000)); expect(b.verdict).toBe('parte'); expect(b.steps.map((s) => s.cents)).toEqual([100000, 50000, 50000]); expect(b.done).toBe(true);
    const c = plan({ ...ask, spread: 3 }, x(700000)); expect(c.steps.length).toBe(3); expect(tot(c)).toBe(200000); expect(c.verdict).toBe('si');
    expect(plan(ask, x(300000))).toMatchObject({ verdict: 'no', steps: [] }); expect(plan({ ...ask, years: 1 }, x(900000))).toMatchObject({ verdict: 'no', steps: [] }); expect(plan(ask, x(700000, { account: [] })).verdict).toBe('dati');
  });
  it('ogni mese: limite dato dal margine meno i PAC', () => { const m = { ...ask, kind: 'monthly' as const, cents: 30000 }; expect(plan(m, x(700000)).verdict).toBe('si'); const pacs: Pac[] = [{ id: '1', name: 'F', account: 'a', start: '2026-01-10', every: 1, fee: 0, steps: [{ from: '2026-01-10', cents: 40000 }], pauses: [] }]; const p = plan(m, x(700000, { pacs })); expect([p.verdict, p.can]).toEqual(['parte', 10000]); expect(plan(m, x(100000)).verdict).toBe('no'); });
  it('mai oltre il disponibile, commissioni comprese', () => { for (const cash of [450000, 460000, 512300, 800000]) for (const spread of [1, 3, 12]) { const p = plan({ ...ask, cents: 333333, spread, fee: 295 }, x(cash)); let paid = 0; p.steps.forEach((s) => { paid += s.cents + 295; const k = Number(s.date.slice(0, 4)) * 12 + Number(s.date.slice(5, 7)) - (2026 * 12 + 5); expect(paid).toBeLessThanOrEqual(cash - 450000 + 50000 * k); expect(s.cents).toBeGreaterThan(0); }); expect(tot(p)).toBeLessThanOrEqual(333333); } });
  it('punteggi: noti a mano, e quelli senza dati non contano', () => {
    const row = (name: string, w: number, cls: string, stock = false) => ({ name, qty: '1', value: w * 10000, exact: true, gain: 0, w, cls, sure: true, stock }); const s = coverage(x(225000, { rows: [row('G', 65, 'Azioni globali'), row('S', 35, 'Azioni singole', true)], total: 1000000 }), { shields: { rcf: 'si' }, countries: null }); const g = (id: string) => s.find((k) => k.id === id)!.score;
    expect([g('riserva'), g('risparmio'), g('mirate'), g('azienda'), g('paesi'), g('costi'), g('protezioni')]).toEqual([50, 100, 50, 0, null, null, null]); const hit = (650000 * 0.5 + 350000 * 0.75) / 1225000 * 100; expect(g('ribasso')).toBe(Math.round(((50 - hit) / 35) * 100)); expect(overall(s)).toBe(Math.round((50 + 100 + 50 + 0 + g('ribasso')!) / 5)); expect(STRESS['Azioni singole']).toBe(75);
    const half = coverage(x(225000, { rows: [row('G', 65, 'Azioni globali')], total: 1000000 }), { shields: {}, countries: null }); expect(half.find((k) => k.id === 'mirate')).toMatchObject({ score: null }); expect(coverage(x(1, { account: [], rows: [row('G', 100, 'Azioni globali')], total: 1000000 }), { shields: {}, countries: null }).find((k) => k.id === 'ribasso')!.score).toBeNull();
    expect(coverage(x(1), { shields: { rcf: 'si', infortuni: 'no', vita: 'nonserve', casa: 'si', pensione: 'no' }, countries: null }).find((k) => k.id === 'protezioni')!.score).toBe(50);
  });
});
describe('proposte', () => {
  const r = { name: 'Alfa Fund Acc', qty: '10', value: 100000, exact: true, gain: 20000, w: 10, cls: 'Altro', sure: true, stock: false };
  const ok = { isin: 'US0378331005', name: 'Alfa', match: 'Alfa Fund', date: '2026-01-01', checked: true, ter: 0.2, good: ['a'], bad: ['b'], watch: ['c'], ask: '?', sources: ['d'] }; const file = (t: object) => JSON.stringify({ tipo: 'schede-titoli', versione: 1, titoli: [t] });
  it('senza una regola non propone di comprare o vendere', () => { const p = propose(r, {}, 1000000, []); expect([p.kind, p.cents]).toEqual(['decidi', 0]); expect(propose(r, { again: 'si' }, 1000000, []).kind).toBe('decidi'); });
  it('riduci, aumenta, tieni, uscita: importi e quote, nessuna stima fiscale', () => { expect(propose(r, { target: 5 }, 1000000, [])).toMatchObject({ kind: 'riduci', cents: 50000, qty: 5 }); expect(propose(r, { target: 20 }, 1000000, [])).toMatchObject({ kind: 'aumenta', cents: 100000 }); expect(propose(r, { target: 11 }, 1000000, []).kind).toBe('tieni'); expect(propose(r, { target: 20, again: 'no' }, 1000000, [])).toMatchObject({ kind: 'esci', cents: 100000 }); expect(propose({ ...r, value: null }, { target: 5 }, 1000000, []).kind).toBe('decidi'); expect('tax' in propose(r, { target: 5 }, 1000000, [])).toBe(false); });
  it('scostamento in punti e in percentuale, mai confusi', () => { expect(gap(10, 5)).toBe('+5,0 punti, +100% rispetto all\'obiettivo'); expect(gap(4, 5)).toBe('−1,0 punti, −20% rispetto all\'obiettivo'); expect(gap(3, 0)).toBe('+3,0 punti'); });
  it('ISIN e schede: controllo, abbinamento, file sbagliati', () => { expect(validIsin('US0378331005')).toBe(true); expect(validIsin('US0378331006')).toBe(false); expect(validIsin('us0378331005')).toBe(false); const l = parseDossiers(file(ok)); expect(dossierFor('ALFA FUND (Acc)', undefined, l)!.isin).toBe('US0378331005'); expect(dossierFor('Beta', undefined, l)).toBeNull(); expect(dossierFor('Beta', 'US0378331005', l)!.name).toBe('Alfa'); expect(l[0].events).toEqual([]); const n = parseDossiers(file({ ...ok, sell: ['s'], events: [{ date: '2026-01-01', side: 'pro', text: 'a' }, { date: '2026-03-01', side: 'contro', text: 'b' }] }))[0]; expect(n.events.map((e) => e.text)).toEqual(['b', 'a']); expect(recent(n, '2026-03-20').length).toBe(1); for (const bad of [file({ ...ok, events: [{ date: 'x', side: 'pro', text: 'a' }] }), file({ ...ok, events: [{ date: '2026-01-01', side: 'su', text: 'a' }] }), 'x', '{}', file({ ...ok, isin: 'US0378331006' }), file({ ...ok, good: 'a' }), file({ ...ok, ter: 'a' })]) expect(() => parseDossiers(bad)).toThrow(); });
});
describe('movimenti Fineco', () => {
  const ser = (iso: string) => String((Date.parse(iso) - Date.UTC(1899, 11, 30)) / 86400000); type M = [string, number, string, string, string?];
  const sheet = (list: M[], from = '01/01/2026', to = '30/06/2026', n = '1112223') => [
    { row: 1, cells: [{ c: 0, t: 's' as const, v: `Conto Corrente: ${n}` }] }, { row: 3, cells: [{ c: 0, t: 's' as const, v: `Periodo Dal: ${from} Al: ${to}` }] }, { row: 5, cells: [{ c: 0, t: 's' as const, v: 'Saldo Finale: 9.999,99' }] },
    { row: 13, cells: ['Data_Operazione', 'Data_Valuta', 'Entrate', 'Uscite', 'Descrizione', 'Descrizione_Completa', 'Stato'].map((v, c) => ({ c, t: 's' as const, v })) },
    ...list.map(([d, c, t, f, st], i) => ({ row: 14 + i, cells: [{ c: 0, t: 'd' as const, v: ser(d) }, { c: 1, t: 'd' as const, v: ser(d) }, { c: c > 0 ? 2 : 3, t: 'n' as const, v: String(c) }, { c: 4, t: 's' as const, v: t }, { c: 5, t: 's' as const, v: f }, { c: 6, t: 's' as const, v: st ?? 'Contabilizzato' }] }))];
  const raw = (r: ReturnType<typeof sheet>): RawRow[] => r.map((x) => ({ importId: 1, sheet: 'Movimenti', ...x })); const T = 'Compravendita Titoli'; const buy = (d: string, c: number, q: string, n = 'ALF WORLD USD-AC'): M => [d, c, T, `${T} ${n} Qta/Val.nom. ${q}`];
  const L: M[] = [buy('2026-06-17', -121, '2,000000'), buy('2026-05-18', -120, '2,000000'), buy('2026-04-17', -118.5, '2,000000'), buy('2026-04-02', -600, '10,000000'), ['2026-03-10', 1000.4, T, `${T} BETA SPA Qta/Val.nom. 1.073,000000`], ['2026-03-01', 5.5, 'Dividendo Italia', 'Div.su 12,000 ALF WORLD USD-AC'], ['2026-03-01', -1.4, 'Riten.DIVIDENDI ETF armoniz.', 'Rit.div.su 12,000 ALF WORLD USD-AC'], ['2026-02-21', -90, 'Conferimento Fondo Pensione', 'FONDO Rata'], ['2026-02-05', -7.25, 'Canone Mensile Conto', 'Canone'], ['2026-02-05', 7.25, 'Sconto Canone Mensile', 'Sconto'], ['2026-01-05', -8.1, 'Imposta bollo dossier titoli', 'Bollo'], ['2026-01-04', -50, 'Bonifico Istantaneo', 'A']];
  const P = parseFinecoMoves(raw(sheet(L))); const all = mergeMoves([{ account: 'Conto Fineco', parsed: P }]);
  it('legge tipi, quantita e riepilogo', () => { expect([P.from, P.to, P.number, P.balance, P.problems.length, P.moves.length]).toEqual(['2026-01-01', '2026-06-30', '1112223', '9.999,99', 0, 12]); expect(P.moves.map((m) => m.kind)).toEqual(['acquisto', 'acquisto', 'acquisto', 'acquisto', 'vendita', 'dividendo', 'ritenuta', 'pensione', 'costo', 'costo', 'costo', 'altro']); expect(P.moves[4]).toMatchObject({ name: 'BETA SPA', qty: 1073, cents: 100040 }); expect(summary(all)).toEqual({ bought: 95950, sold: 100040, dividends: 410, pension: 9000, costs: 810 }); });
  it('righe strane segnalate, altri file rifiutati', () => { const bad = parseFinecoMoves(raw(sheet([['2026-06-01', -5, T, 'Compravendita Titoli senza quantita']]))); expect([bad.moves.length, bad.problems[0].why]).toEqual([0, 'titolo o quantità']); expect(() => parseFinecoMoves([])).toThrow('FINECO_COLONNE'); });
  it('periodi sovrapposti contati una volta, righe uguali nello stesso file no', () => { const twin = [buy('2026-05-01', -10, '1,000000'), buy('2026-05-01', -10, '1,000000')]; const a = parseFinecoMoves(raw(sheet(twin))), b = parseFinecoMoves(raw(sheet([...twin, buy('2026-05-02', -10, '1,000000')]))); expect(mergeMoves([{ account: 'x', parsed: a }, { account: 'x', parsed: b }]).length).toBe(3); expect(mergeMoves([{ account: 'x', parsed: a }, { account: 'y', parsed: a }]).length).toBe(4); });
  it('nomi abbreviati: proposta da confermare, mai sicura', () => { const row = (name: string, value: number, qty: string) => ({ name, qty, value, exact: true, gain: 0, w: 0, cls: '', sure: true, stock: false }); const rows = [row('Alfa World Fund UCITS ETF USD Acc', 60000, '10'), row('Gamma World ETF', 900000, '10')]; expect(suggestTitle('ALF WORLD USD-AC', all, rows)).toEqual({ name: rows[0].name, sure: false }); expect(suggestTitle('BETA SPA', all, rows)).toBeNull(); expect(linkOf('ALF WORLD USD-AC', {}, rows)).toBeNull(); expect(linkOf('GAMMA WORLD ETF', {}, rows)).toBe('Gamma World ETF'); expect(linkOf('GAMMA WORLD ETF', { 'GAMMA WORLD ETF': '' }, rows)).toBeNull(); });
  it('PAC a quote: ritmo, rate reali, mancanti, fuori periodo, scelte', () => {
    const b = all.filter((m) => m.kind === 'acquisto'); expect(rhythm(b)).toEqual({ qty: 2, first: '2026-04-17', last: '2026-06-17', count: 3 }); const buys = b.map((m) => ({ key: m.key, date: m.date, cents: -m.cents, qty: m.qty }));
    const p: Pac = { id: 'a', name: 'n', account: 'c', start: '2025-12-17', every: 1, fee: 0, steps: [{ from: '2025-12-17', cents: 0, qty: 2 }], pauses: [] }; const per = [{ from: '2026-01-01', to: '2026-06-30' }]; const idea = match(p, buys, per, '2026-06-30', {})!; expect([idea.found.length, idea.paid, idea.maybe.length, idea.maybe[0].level]).toEqual([0, 0, 3, 'probabile']); expect(idea.missing).toEqual(['2026-01-17', '2026-02-17', '2026-03-17']);
    const two = [...buys, { key: 'z', date: '2026-06-19', cents: 12100, qty: 2 }]; const amb = match(p, two, per, '2026-06-30', {}, true)!; expect(amb.maybe.map((m) => m.level)).toEqual(['dubbia']); expect(amb.found.length).toBe(2);
    const r = match(p, buys, per, '2026-06-30', {}, true)!;
    expect([r.found.length, r.paid, r.qty, r.outside, r.other.length]).toEqual([3, 35950, 6, 1, 1]); expect(r.missing).toEqual(['2026-01-17', '2026-02-17', '2026-03-17']); const k = buys.find((x) => x.qty === 10)!.key; expect(match(p, buys, [{ from: '2026-01-01', to: '2026-06-30' }], '2026-06-30', { [k]: true }, true)!.paid).toBe(95950); expect(match(p, buys, [], '2026-06-30', {})).toBeNull();
    expect(status(priced(p, 6050), '2026-06-30')).toMatchObject({ cents: 12100, monthly: 12100 }); expect(priced({ ...p, fee: 100 }, 6050).steps[0].cents).toBe(12000); const e = { ...p, steps: [{ from: p.start, cents: 5 }] }; expect(priced(e, 6050)).toBe(e);
  });
  it('ISOLAMENTO: importare i movimenti Fineco non cambia nient’altro', async () => {
    const db = new ProvaDB('isolamento'); await setBalance(db, 'Conto Fineco', 2000000, '2026-06-20'); await setBalance(db, 'Conto Intesa', 500000, '2026-06-20'); await saveSnapshot(db, '2026-06-19', [], [{ name: 'Alfa World Fund', qty: '10', gainCents: 1000, pct: '10', edited: false }], { valueCents: 1100000, gainCents: 100000 }); await saveFinAccount(db, 'Fineco:b', 'Secondo');
    const strip = ({ finImports: _f, moves: _m, rows: _r, ...rest }: Awaited<ReturnType<typeof load>>) => JSON.stringify(rest, (_, v) => (typeof v === 'function' ? undefined : v instanceof Map ? [...v] : v)); const before = strip(await load(db));
    const wb = { sheets: [{ name: 'Movimenti', rows: sheet(L) }], date1904: false }; await archive(db, 'fineco-conto', 'a.xlsx', new Uint8Array([1]), wb); await archive(db, 'fineco-conto', 'b.xlsx', new Uint8Array([2]), wb, 'Fineco:b'); const d = await load(db); expect(d.moves.length).toBe(24); expect(d.imports.length).toBe(0); expect(strip(d)).toBe(before); expect((await integrity(db)).intact).toBe(true);
    await removeFinAccount(db, 'Fineco:b'); expect((await load(db)).moves.length).toBe(12); expect((await integrity(db)).intact).toBe(true); await db.delete();
  });
});
describe('ripartenza', () => {
  it('rigenera: cancella solo le risposte scelte', async () => {
    const db = new ProvaDB('azzera'); for (const k of ['visti', 'esame', 'pac', 'schede']) await saveSetting(db, k, { x: 1 }); await saveInstrument(db, { name: 'A', isin: 'US0378331005', ter: 0.2, target: 5, again: 'no', why: 'z' }); await resetAdvice(db, ['visti', 'esame'], false); expect((await db.settings.toCollection().primaryKeys()).sort()).toEqual(['pac', 'schede']); expect((await db.instruments.get('A'))!.target).toBe(5);
    await resetAdvice(db, [], true); expect(await db.instruments.get('A')).toEqual({ name: 'A', isin: 'US0378331005', ter: 0.2 }); expect((await integrity(db)).intact).toBe(true); await db.delete();
  });
});
describe('investimento in Intesa', () => {
  // 20,5 quote a 48,732 = 999,01; carico 990,07; valori inventati.
  const page = (o: { v?: string; g?: string; c?: string; p?: string; q?: string } = {}) => ['23:27', 'Dettaglio fondo', 'Controvalore e U/P totale', o.v ?? '999,01 €', o.g ?? '+0,90% T  +8,94 €', 'Controvalore di carico fiscale', o.c ?? '990 o7<€', 'Valore ultima quota (18.11.2026)', o.p ?? '48 732 €', 'Quote Possedute', o.q ?? '20,500', 'Prezzo medio fiscale'].join('\n');
  it('legge Dettaglio fondo, ripara i decimali e controlla i conti', () => {
    expect(parseFund(page())).toEqual({ value: 99901, gain: 894, qty: '20,5', date: '2026-11-18', checked: true }); expect(parseFund(page({ q: '21,500' }))!.checked).toBe(false); expect(parseFund(page({ g: '+8,99 €' }))!.checked).toBe(false); expect(parseFund(page({ g: '-0,90% -8,94 €', c: '1.007,95 €' }))).toMatchObject({ gain: -894, checked: true }); expect(parseFund(page({ g: '' }))).toMatchObject({ gain: 894, checked: false }); expect(parseFund(page({ v: 'boh' }))).toBeNull(); expect(parseFund('altro')).toBeNull();
  });
  it('valore contato una volta, aggiornabile, eliminabile senza residui', async () => {
    const db = new ProvaDB('fondo'); await setBalance(db, 'Conto Fineco', 2000000, '2026-06-20'); const id = 'Fineco:intesa-x'; await saveFund(db, id, 'Fondo Finto', { value: 100000, gain: 5000, qty: '', date: '2026-06-20' }); let d = await load(db);
    expect([d.total, d.each.get(id)!.cash, d.each.get(id)!.titles, d.holdings.rows[0].name, d.holdings.rows[0].gain]).toEqual([2100000, 0, 100000, 'Fondo Finto', 5000]);
    await saveFund(db, id, 'Fondo Finto', { value: 112000, gain: 7000, qty: '', date: '2026-07-20' }); await saveFund(db, id, 'Fondo Finto', { value: 113000, gain: 8000, qty: '', date: '2026-07-20' }); d = await load(db); expect([d.total, d.snapshots.length, d.statements.length]).toEqual([2113000, 2, 3]); expect(perf({ id, snaps: d.snapshots, trades: [], covers: () => false })).toMatchObject({ result: null, before: 100000, after: 113000 }); expect((await integrity(db)).intact).toBe(true);
    await removeFinAccount(db, id); d = await load(db); expect([d.total, d.snapshots.length]).toEqual([2000000, 0]); expect((await integrity(db)).intact).toBe(true); await db.delete();
  });
});
describe('simulazione', () => {
  const seed = items()[0]; const [inc, a, b] = [DEFAULTS.find((c) => c.group === 'entrata')!, ...DEFAULTS.filter((c) => c.group === 'spesa')]; const mk = (d: string, cents: number, cat: string, label = 'x') => ({ ...seed, key: d + cents + cat, date: d, cents, kind: 'altro' as const, label, details: '', cat, inner: false });
  const full = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']; const outs = [150000, 156000, 148000, 152000, 610000, 480000]; const l = full.flatMap((m, i) => [mk(m + '-01', 220000, inc.id), mk(m + '-05', -Math.min(outs[i], 156000), a.id), ...(outs[i] > 156000 ? [mk(m + '-09', -(outs[i] - 156000), b.id, 'Evento finto')] : [])]);
  it('riconosce due mesi straordinari su sei e spiega perche', () => {
    const r = reviewMonths(l, DEFAULTS, full, {}); expect(r.filter((x) => x.oddOut).map((x) => x.ym)).toEqual(['2026-10', '2026-11']); expect(r[4].why[0]).toMatchObject({ name: b.name, extra: 454000 }); expect(r[4].top[0].label).toBe('Evento finto'); expect(r.some((x) => x.oddIn)).toBe(false);
    const t = typical(r)!; expect([Math.round(t.in), Math.round(t.out), t.n]).toEqual([220000, 151500, 4]); expect(t.net).toBe(68500); expect(t.plain).toBeLessThan(-60000);
    const u = reviewMonths(l, DEFAULTS, full, { 'out:2026-10': false, 'out:2026-06': true }); expect(u.filter((x) => x.oddOut).map((x) => x.ym)).toEqual(['2026-06', '2026-11']);
  });
  it('regge fino a meta dei mesi anomali e non segnala mesi simili', () => { const odd = (v: number[]) => v.map((x) => isHigh(x, densest(v)!)); expect(odd([100, 104, 300, 420])).toEqual([false, false, true, true]); expect(odd([100, 110, 95, 120, 105])).toEqual([false, false, false, false, false]); expect(odd([100, 101, 125])).toEqual([false, false, false]); expect(densest([1, 2])).toBeNull(); expect(typical([])).toBeNull(); });
  const base: SimInput = { from: '2026-12-26', to: '2027-12-26', cash: 1000000, invested: 2000000, pension: 500000, in: 220000, out: 150000, sigma: 0, n: 4, pacs: [], toPension: 0, costs: 0, extras: [], invRate: [0, 0, 0], penRate: [0, 0, 0] };
  it('i soldi non nascono: ogni versamento esce dal conto', () => {
    const p: Pac = { id: 'p', name: 'n', account: 'a', start: '2026-01-15', every: 1, fee: 100, steps: [{ from: '2026-01-15', cents: 20000 }], pauses: [] }; const s = simulate({ ...base, pacs: [p], toPension: 15000, costs: 700, extras: [{ id: '1', name: 'x', date: '2027-03-01', cents: -90000 }, { id: '2', name: 'y', date: '2027-12-20', cents: 180000, yearly: true }] }); const e = s.at(-1)!;
    expect(s.length).toBe(13); expect(e.inv[1]).toBe(2000000 + 12 * 20000); expect(e.pen[1]).toBe(500000 + 12 * 15000); expect(e.total[1]).toBe(3500000 + 12 * (70000 - 700 - 100) - 90000 + 180000); expect(e.total[0]).toBe(e.total[2]);
  });
  it('rendimenti composti, fascia che si allarga, eventi annuali ripetuti', () => {
    const e = simulate({ ...base, invRate: [0, 4, 7], penRate: [1, 3, 5] }).at(-1)!; expect(e.inv).toEqual([2000000, 2080000, 2140000]); expect(e.pen).toEqual([505000, 515000, 525000]); const s = simulate({ ...base, sigma: 10000 }); const w = (k: number) => s[k].cash[2] - s[k].cash[1]; expect(w(1)).toBe(Math.round(1.28 * 10000 * Math.sqrt(1.25))); expect(w(12)).toBeGreaterThan(w(6)); expect(simulate({ ...base, sigma: 10000, n: 12 })[12].cash[2]).toBeLessThan(s[12].cash[2]);
    expect(simulate({ ...base, to: '2029-12-26', extras: [{ id: '1', name: 'y', date: '2027-06-01', cents: 1000, yearly: true }] }).at(-1)!.cash[1]).toBe(1000000 + 36 * 70000 + 3000); expect(monthsBetween('2026-01-31', '2026-02-28')).toBe(1); expect(monthsBetween('2026-01-31', '2026-02-27')).toBe(0);
  });
  it('un conto non va mai sotto zero: prima si fermano i PAC, poi si usano gli investimenti', () => {
    const p: Pac = { id: 'p', name: 'n', account: 'a', start: '2026-01-15', every: 1, fee: 0, steps: [{ from: '2026-01-15', cents: 50000 }], pauses: [] }; const s = simulate({ ...base, to: '2036-12-26', cash: 100000, invested: 300000, pension: 0, in: 100000, out: 110000, sigma: 20000, n: 3, pacs: [p] }); for (const x of s) for (const j of [0, 1, 2]) { expect(x.cash[j]).toBeGreaterThanOrEqual(0); expect(x.inv[j]).toBeGreaterThanOrEqual(0); expect(x.total[j]).toBe(x.cash[j] + x.inv[j] + x.pen[j]); } expect(s.find((x) => x.skipped[1])!.date).toBe('2027-02-26'); expect(s.at(-1)!.short[1]).toBeGreaterThan(0);
    const ok = simulate({ ...base, cash: 0, in: 100000, out: 40000, pacs: [p] }); expect(ok.some((x) => x.skipped[1] || x.drawn[1])).toBe(false); expect(ok.at(-1)!.cash[1]).toBe(120000);
  });
  it('la fascia non esplode sui tempi lunghi', () => { expect(spreadAt(120, 10000, 3)).toBeLessThan(0.3 * 1.28 * 10000 * Math.sqrt(120 + (120 * 120) / 3) * 1.3); expect(spreadAt(13, 10000, 3) - spreadAt(12, 10000, 3)).toBeLessThan(spreadAt(12, 10000, 3) - spreadAt(11, 10000, 3)); let last = 0; for (let k = 1; k < 200; k++) { expect(spreadAt(k, 1, 4)).toBeGreaterThan(last); last = spreadAt(k, 1, 4); } });
  it('stipendio slittato di mese e bonifici a se stessi non falsano il mese tipo', () => {
    const shift = full.slice(0, 5).flatMap((m, i) => [mk(m + '-05', -100000, a.id), ...(i === 1 ? [] : [mk(m + '-28', 200000, inc.id)]), ...(i === 2 ? [mk(m + '-02', 200000, inc.id, 'y')] : [])]); const t = usual({ items: shift, cats: DEFAULTS, full: full.slice(0, 5) })!; expect([t.in, t.out, t.nIn]).toEqual([200000, 100000, 3]); expect(isLow(0, densest([1, 1, 0])!)).toBe(true);
    const own = full.map((m) => ({ ...mk(m + '-03', -30000, a.id, 'Mio conto'), kind: 'bonifico' as const, shop: 'mio conto' })); expect(suspects([...l, ...own], full, 150000)).toEqual([{ shop: 'mio conto', label: 'Mio conto', kind: 'bonifico', monthly: 30000, count: 6 }]); expect(suspects(own.map((x) => ({ ...x, inner: true })), full, 150000)).toEqual([]);
  });
  it('riserva e risparmio usano il mese normale, non quello del grande evento', () => { const x = { items: l, cats: DEFAULTS, full }; expect(Math.round(monthlyOut(x))).toBe(151500); expect(monthlyLeft(x)!.left).toBe(68500); });
  it('versamenti regolari al fondo pensione dai movimenti Fineco', () => { const m = (date: string, cents: number, kind: 'pensione' | 'costo') => ({ key: date + kind, account: 'c', date, value: date, cents, title: '', full: '', booked: true, kind, name: null, qty: 0 }); const im = [{ from: '2026-09-01', to: '2026-11-30' }]; expect(finecoRegular([m('2026-11-20', -9000, 'pensione'), m('2026-10-20', -9000, 'pensione'), m('2026-11-05', -600, 'costo')], im)).toEqual({ pension: 9000, costs: 203 }); expect(finecoRegular([m('2026-09-02', -9000, 'pensione')], im).pension).toBe(0); expect(finecoRegular([], [])).toEqual({ pension: 0, costs: 0 }); });
});
describe('mercato', () => {
  const week = (n: number) => Array.from({ length: n }, (_, i) => new Date(Date.parse('2026-12-18') - (n - 1 - i) * 7 * 86400000).toISOString().slice(0, 10)); const up = (n: number, g = 0.002) => Array.from({ length: n }, (_, i) => 100 * Math.exp(g * i + 0.02 * Math.sin(i))); const reply = (d: string[], c: number[]) => ({ 'Meta Data': {}, 'Weekly Adjusted Time Series': Object.fromEntries(d.map((x, i) => [x, { '4. close': String(c[i] * 2), '5. adjusted close': String(c[i]) }]).reverse()) });
  it('regola: compra, vendi, tieni e troppo poca storia', () => { expect(signal(up(120))!.call).toBe('compra'); expect(signal(up(120, -0.004))!.call).toBe('vendi'); const c = up(120); expect(signal([...c, ...Array(3).fill(c.at(-1)! * 0.93)])!.call).toBe('tieni'); expect(signal([...c, c.at(-1)! * 1.6])).toMatchObject({ hot: true, call: 'tieni' }); expect(signal(up(52))).toBeNull(); expect(signal(up(53))).not.toBeNull(); });
  it('prova storica senza guardare il futuro', () => {
    const c = up(300); const t = backtest(c)!; expect(t.trades).toBe(1); expect(Math.abs(t.rule - t.hold)).toBeLessThan(0.02); expect(backtest(up(100))).toBeNull(); const crash = [...c, ...Array.from({ length: 80 }, (_, i) => c.at(-1)! * Math.exp(-0.015 * (i + 1)))]; const k = backtest(crash)!; expect(k.trades).toBe(2); expect(k.ruleDrop).toBeLessThan(k.holdDrop); expect(k.rule).toBeGreaterThan(k.hold);
    // Un salto dell'ultima settimana non puo' essere incassato da una decisione presa quella stessa settimana.
    const flat = Array(170).fill(100); expect(backtest([...flat, 300])!.rule).toBe(0);
  });
  it('scenari: ripetibili, senza crescita promessa, meno rischio se diversificati', () => { const d = week(300); const noise = (s: number) => { let v = 100; return Array.from({ length: 300 }, (_, i) => (v *= Math.exp(0.004 + 0.04 * Math.sin(i * i * s)))); }; const a = byWeek(d, noise(1.7)), b = byWeek(d, noise(2.9)); const x = scenarios([{ w: 1, c: a }])!; expect(scenarios([{ w: 1, c: a }])).toEqual(x); expect(x.low).toBeLessThan(0); expect(Math.abs(x.mid)).toBeLessThan(0.08); const y = scenarios([{ w: 1, c: a }, { w: 1, c: b }])!; expect(y.high - y.low).toBeLessThan(x.high - x.low); expect(scenarios([{ w: 1, c: byWeek(week(40), up(40)) }])).toBeNull(); });
  it('risposte del servizio: dati, limiti, errori, formati ignoti', () => {
    const w = parseWeekly(reply(week(3), [1, 2, 3])); expect([w.c, w.last, w.d.length]).toEqual([[1, 2, 3], 6, 3]); expect(() => parseWeekly({ altro: 1 })).toThrow('formato'); const k = (j: object) => { try { check(j as never); return 'ok'; } catch (e) { return (e as Error).message; } };
    expect([k({ Information: 'The **demo** API key is for demo purposes only.' }), k({ Information: 'our standard API rate limit is 25 requests per day' }), k({ 'Error Message': 'Invalid API call. Please retry' }), k({ 'Error Message': 'the parameter apikey is invalid or missing.' }), k({ Information: 'This is a premium endpoint' }), k({ feed: [] })]).toEqual(['chiave', 'limite', 'simbolo', 'chiave', 'premium', 'ok']);
    const art = (title: string, r = '0.9') => ({ title, url: 'https://x.y/z', time_published: '20261215T120000', source: 'S', ticker_sentiment: [{ ticker: 'ZZZ', relevance_score: r, ticker_sentiment_score: '-0.3' }] }); const n = parseNews({ feed: [art('Class action filed'), art('Class action filed'), art('Poco rilevante', '0.1'), { ...art('x'), url: 'javascript:alert(1)' }, { rotto: true }] } as never, 'ZZZ'); expect(n.map((x) => [x.d, x.tag, x.u])).toEqual([['2026-12-15', 'causa legale', 'https://x.y/z'], ['2026-12-15', null, '']]); expect(tagOf('Firm agrees to acquire rival')).toBe('acquisizione'); expect(() => parseNews({}, 'ZZZ')).toThrow('formato');
  });
  it('si puo chiedere solo l\'elenco pubblico', () => { expect(address('TIME_SERIES_WEEKLY_ADJUSTED', 'ABT', 'ABCDEFGH1234')).toBe('https://www.alphavantage.co/query?function=TIME_SERIES_WEEKLY_ADJUSTED&symbol=ABT&apikey=ABCDEFGH1234'); expect(() => address('TIME_SERIES_WEEKLY_ADJUSTED', 'saldo 1234', 'ABCDEFGH1234')).toThrow(); expect(() => address('NEWS_SENTIMENT', 'ABT', 'x&y=1')).toThrow(); expect(new Set(CATALOG.map((a) => a.id)).size).toBe(CATALOG.length); expect(assetFor('Stoxx Europe 600 Healthcare X')!.id).toBe('salute-eu'); expect(assetFor('Msci Emerging Markets X')!.id).toBe('emergenti'); expect(assetFor('Fondo Ignoto')).toBeNull(); });
  it('aggiornamento: ordine indipendente dai titoli, riserva se il simbolo manca, limite del giorno', async () => {
    const m = new MarketDB('mercato-prova'); const asked: string[] = []; const real = globalThis.fetch; let after = Infinity; globalThis.fetch = (async (u: string) => { const q = new URL(u).searchParams; const s = q.get('symbol') ?? q.get('tickers') ?? 'FX'; asked.push(s); const j = asked.length > after ? { Information: 'rate limit is 25 requests per day' } : s === 'FX' ? { 'Time Series FX (Weekly)': { '2026-12-18': { '4. close': '1.25' } } } : q.get('function') === 'NEWS_SENTIMENT' ? { feed: [] } : s === 'VWCE.DEX' ? { 'Error Message': 'Invalid API call' } : reply(week(120), up(120)); return { ok: true, status: 200, json: async () => j }; }) as never;
    try { const p = await update(m, 'ABCDEFGH1234', () => undefined, 0); expect(asked.length).toBe(DAILY); expect(p.stop).toBe('limite'); expect(asked.slice(0, 3)).toEqual(['FX', 'VWCE.DEX', 'VT']); expect(await m.series.get('mondo-em')).toMatchObject({ sym: 'VT', same: false }); await update(m, 'ABCDEFGH1234', () => undefined, 0); expect(asked.length).toBe(DAILY); await m.log.clear(); after = 30; const q = await update(m, 'ABCDEFGH1234', () => undefined, 0); expect(q.stop).toBe('limite'); expect(asked.length).toBe(31); expect(new Set(asked).has('VWCE.DEX') && asked.filter((x) => x === 'VWCE.DEX').length).toBe(1); } finally { globalThis.fetch = real; await m.delete(); }
  });
  it('radar: valore ai prezzi, simbolo sbagliato scartato, notizie frenano gli acquisti', () => {
    const row = (name: string, qty: string, value: number) => ({ name, qty, value, exact: true, gain: 0, w: 50, cls: '', sure: true, stock: true }); const c = up(200); const s = (id: string, last: number, x: object = {}) => ({ id, sym: id, same: true, cur: 'USD' as const, at: '', d: week(200), c, last, lastDate: '2026-12-18', ...x }); const fx = { ...s('EURUSD', 1.25) }; const rows = [row('Ibm', '10', 100000), row('Visa', '5', 50000), row('Boh', '1', 1000)];
    const r = radar(rows, 151000, [fx, s('IBM', 137.5), s('V', 999), s('KO', 10)], [], '2026-12-20'); expect(r.mine.map((k) => k.now)).toEqual([110000, null]); expect(r.value).toMatchObject({ cents: 161000, before: 151000 }); expect(r.unknown.map((x) => x.name)).toEqual(['Boh']); expect(r.ideas.map((k) => k.asset.id)).toEqual(['KO']); expect(r.all!.low).toBeLessThan(0);
    const legal = { id: 'IBM', at: '', list: [{ t: 'x', u: '', s: '', d: '2026-12-10', score: 0, tag: 'causa legale' }] }; expect(radar(rows, 151000, [fx, s('IBM', 137.5)], [legal], '2026-12-20').mine[0].call).toBe('tieni');
  });
});
describe('nessuna uscita di dati', () => {
  const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(d + '/' + f.name) : [d + '/' + f.name]));
  it('un solo canale verso l\'esterno, e solo nel modulo dei prezzi', () => {
    const bad = /XMLHttpRequest|sendBeacon|WebSocket|EventSource|RTCPeer|mailto:|<form|window\.open|https?:\/\/(?!www\.w3\.org)/; const files = walk('src').filter((f) => /\.tsx?$/.test(f)); expect(files.filter((f) => !f.endsWith('core/market.ts')).filter((f) => bad.test(readFileSync(f, 'utf8').replace('/^https:\/\//', '')))).toEqual([]);
    const m = readFileSync('src/core/market.ts', 'utf8'); expect(m.match(/https:\/\/[a-z.]+/g)).toEqual(['https://www.alphavantage.co']); expect(m).not.toMatch(/POST|body:|sendBeacon|XMLHttp/); expect(/from '\.\/(?!catalog|feed)/.test(m)).toBe(false);
    const net = files.flatMap((f) => (readFileSync(f, 'utf8').match(/\bfetch\([^)]*/g) ?? []).map((x) => [f.split('/').pop(), x])); expect(net).toEqual([['device.ts', 'fetch(`./probe.txt?${Date.now('], ['market.ts', "fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: AbortSignal.timeout(20000"], ['market.ts', "fetch('./radar.json', { cache: 'no-store', signal: AbortSignal.timeout(20000"]]);
    for (const f of ['index.html', 'public/_headers']) expect(readFileSync(f, 'utf8').match(/connect-src ([^;]+)/)![1]).toBe("'self' https://www.alphavantage.co");
  });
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
  it('regge migliaia di movimenti sovrapposti', () => {
    const big = Array.from({ length: 6 }, (_, k) => G.movements.map((m) => ({ ...m, importId: k + 1, key: `${k}:${m.row}` }))).flat(); const t = performance.now(); const o = reconcile(big, []); const ms = performance.now() - t; expect(big.length).toBeGreaterThan(1800); expect(ms).toBeLessThan(1500);
    expect(o.joined.length).toBeGreaterThan(1000);
  });
});

describe('rendimento degli investimenti', () => {
  const h = (name: string, qty: string, value: number, gain: number) => ({ name, qty, gainCents: gain, pct: '1', edited: false, valueCents: value }); const s = (id: number, date: string, holdings: ReturnType<typeof h>[]) => ({ id, date, at: date + 'T0' + id, images: [], holdings, hash: '' }); const T = (date: string, kind: Trade['kind'], cents: number, name: string | null = null, qty = 0): Trade => ({ date, kind, cents, name, qty }); const yes = () => true; const self = (n: string) => n;
  // A: 10 quote da 100 a 110, poi 5 comprate a 105 (costo 525 piu' 5 di commissione). B: 4 quote da 50, tutte vendute a 60.
  const a = s(1, '2026-01-01', [h('A', '10', 100000, 10000), h('B', '4', 20000, 0)]), b = s(2, '2026-07-01', [h('A', '15', 165000, 22500)]); const tr = [T('2026-03-01', 'acquisto', -53000, 'A', 5), T('2026-04-01', 'vendita', 24000, 'B', 4), T('2026-05-01', 'dividendo', 1000, 'A', 15), T('2026-05-01', 'ritenuta', -260, 'A', 15), T('2026-06-01', 'costo', -500)];
  const p = perf({ id: 'x', snaps: [a, b], trades: tr, covers: yes }, self)!;
  it('versamenti e vendite non sono guadagno, le parti sommano al risultato', () => {
    expect([p.before, p.after, p.bought, p.sold, p.dividends, p.withheld, p.costs]).toEqual([120000, 165000, 53000, 24000, 1000, 260, 500]); expect(p.result).toBe(165000 - 120000 - 53000 + 24000 + 1000 - 260); expect(p.unrealised).toBe(12500);
    // Costo iniziale 110.000, acquisti 53.000, costo finale 142.500: escono 20.500, incassati 24.000.
    expect(p.realised).toBe(3500); expect(p.realised! + p.unrealised - p.load + p.dividends - p.withheld).toBe(p.result);
  });
  it('titolo per titolo: capitale, prezzo e quote scambiate sommano alla variazione', () => {
    for (const k of p.pieces) expect(k.capital + k.price + k.traded + (k.fx ?? 0)).toBe(k.after - k.before); const A = p.pieces.find((k) => k.name === 'A')!; expect([A.price, A.capital, A.traded]).toEqual([10000, 53000, 2000]); expect(p.pieces.find((k) => k.name === 'B')).toMatchObject({ price: 4000, capital: -24000, traded: 0 });
    const t = together([p])!; expect(t.price + t.traded + t.fx + t.bought - t.sold).toBe(t.after - t.before);
  });
  it('TWR esatto solo senza movimenti in mezzo, altrimenti dichiarato stimato', () => {
    expect(p.twr!.exact).toBe(false); const q = perf({ id: 'x', snaps: [s(1, '2026-01-01', [h('A', '10', 100000, 0)]), s(2, '2026-02-01', [h('A', '10', 110000, 10000)]), s(3, '2026-03-01', [h('A', '10', 99000, -1000)])], trades: [], covers: yes }, self)!; expect(q.twr!.exact).toBe(true); expect(q.twr!.rate).toBeCloseTo(-0.01, 10); expect(q.irr).toBeNull();
    const late = perf({ id: 'x', snaps: [s(1, '2026-01-01', [h('A', '10', 100000, 0)]), s(2, '2027-01-01', [h('A', '10', 110000, 10000)])], trades: [], covers: yes }, self)!; expect(late.irr).toBeCloseTo(0.1, 6);
  });
  it('senza movimenti del periodo non attribuisce nulla ai mercati', () => { const q = perf({ id: 'x', snaps: [a, b], trades: tr, covers: () => false }, self)!; expect([q.result, q.twr, q.irr, q.realised, q.pieces.length]).toEqual([null, null, null, null, 0]); expect(together([q])!.ok.length).toBe(0); expect(perf({ id: 'x', snaps: [a], trades: [], covers: yes }, self)).toBeNull(); });
  it('quantita che non tornano: non spiegato, non inventato', () => { const k = pieces(a, b, [T('2026-03-01', 'acquisto', -53000, 'A', 4)], self, () => false, () => null); expect(k.find((x) => x.name === 'A')!.why).toMatch(/non tornano/); expect(k.find((x) => x.name === 'B')!.why).toMatch(/senza un movimento/); });
  it('cambio separato dal prezzo solo per le azioni in dollari', () => { const c = s(1, '2026-01-01', [h('U', '10', 100000, 0)]), d = s(2, '2026-02-01', [h('U', '10', 100000, 0)]); const fx = (x: string) => (x === '2026-01-01' ? 1.0 : 1.25); const [k] = pieces(c, d, [], self, () => true, fx); expect(k.fx).toBe(-25000); expect(k.price).toBe(25000); expect(pieces(c, d, [], self, () => false, fx)[0].fx).toBeNull(); expect(pieces(c, d, [], self, () => true, () => null)[0].fx).toBeNull(); });
  it('PMC, commissioni e dividendi nel motore delle operazioni', () => { const o = (id: number, type: Op['type'], date: string, qty: number, cents: number, fees = 0): Op => ({ id, name: 'Z', type, date, qty, cents, fees }); const z = positions([o(1, 'acquisto', '2026-01-01', 10, 100000, 500), o(2, 'acquisto', '2026-02-01', 10, 120000, 500), o(3, 'vendita', '2026-03-01', 5, 65000, 500), o(4, 'dividendo', '2026-04-01', 0, 1000), o(5, 'commissione', '2026-05-01', 0, 200), o(6, 'imposta', '2026-05-02', 0, 260)]).get('Z')!; expect([z.cost / z.qty, z.realised, z.dividends, z.fees, z.taxes]).toEqual([11050, 9250, 1000, 1700, 260]); });
});
describe('previsione di liquidita', () => {
  const E = DEFAULTS.find((c) => c.group === 'entrata')!.id, S1 = DEFAULTS.find((c) => c.group === 'spesa')!.id; const seed = items()[0]; const mk = (d: string, cents: number, shop: string): (typeof seed) => ({ ...seed, key: d + shop + cents, date: d, eff: d, cents, kind: 'altro' as const, label: shop, shop, details: '', cat: cents > 0 ? E : S1, inner: false, refundOf: undefined, over: undefined });
  const ms = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06']; const l = ms.flatMap((m) => [mk(m + '-27', 200000, 'Ditta'), mk(m + '-05', -50000, 'Mutuo'), mk(m + '-12', -30000, 'spesa' + m), mk(m + '-20', -30000, 'altra' + m)]); const rec = recurring(l, '2026-06-30');
  const x = (o: Partial<FlowIn> = {}): FlowIn => ({ items: l, cats: DEFAULTS, rec, full: ms, asOf: '2026-06-30', cash: 100000, pacs: [], extras: [], months: 3, ...o });
  it('riporta entrate, impegni e variabili senza contarli due volte', () => { const f = forecastCash(x({ cash: 200000 })); expect(f.months.map((m) => m.ym)).toEqual(['2026-07', '2026-08', '2026-09']); expect([f.fixed, f.variable, f.otherIn, f.trust]).toEqual([50000, 60000, 0, 'media']); for (const m of f.months) { expect([m.in, m.out, m.saving]).toEqual([200000, 110000, 90000]); expect(m.lines.filter((k) => k.kind === 'fissa').map((k) => k.date.slice(8))).toEqual(['05']); } expect(f.months.at(-1)!.end).toBe(200000 + 3 * 90000); });
  it('trova il giorno peggiore dentro il mese e non mostra mai un saldo negativo', () => { const f = forecastCash(x({ cash: 60000 })); expect(f.months[0].alert).toBe('scoperto'); expect(f.months[0].minDate >= '2026-07-05' && f.months[0].minDate < '2026-07-27').toBe(true); expect(f.months[0].short).toBeGreaterThan(0); for (const m of f.months) expect(Math.min(m.end, m.min, m.low)).toBeGreaterThanOrEqual(0); expect(forecastCash(x({ cash: 300000, floor: 250000 })).months[0].alert).toBe('soglia'); });
  it('eventi, tredicesima annuale, fine di una rata, PAC', () => { const f = forecastCash(x({ cash: 200000, months: 12, extras: [{ id: 'a', name: 'Tredicesima', date: '2025-12-15', cents: 180000, yearly: true }, { id: 'b', name: 'Auto', date: '2026-09-10', cents: -70000 }], ends: { [rec.find((r) => r.shop === 'Mutuo')!.id]: '2026-08-31' }, pacs: [{ id: 'p', name: 'P', account: 'c', start: '2026-07-10', every: 1, fee: 100, steps: [{ from: '2026-07-10', cents: 10000 }], pauses: [] }] })); const m = (y: string) => f.months.find((k) => k.ym === y)!; expect(m('2026-12').in).toBe(380000); expect(m('2026-08').out).toBe(110000); expect(m('2026-09').out).toBe(60000 + 70000); expect(m('2026-07').invested).toBe(10100); expect(m('2026-07').end).toBe(200000 + 90000 - 10100); });
  it('affidabilita dichiarata: poca storia, spese irregolari, dati vecchi', () => { expect(forecastCash(x({ full: ms.slice(0, 2) })).trust).toBe('insufficiente'); const mine = forecastCash(x({ full: [], rec: [], own: { in: 200000, out: 150000 } })); expect([mine.trust, mine.months[0].saving]).toEqual(['bassa', 50000]); expect(mine.months[0].high - mine.months[0].end).toBeGreaterThan(20000); const t = usual({ items: l, cats: DEFAULTS, full: ms })!; expect(trust(t, 3, 0).level).toBe('media'); expect(trust(t, 12, 0).level).toBe('bassa'); expect(trust({ ...t, n: 14 }, 3, 0).level).toBe('alta'); expect(trust({ ...t, n: 14 }, 3, 40).level).toBe('media'); expect(trust({ ...t, n: 14, sigma: t.out }, 3, 40).reasons.length).toBe(2); });
  it('stagionalita solo con due anni concordi', () => { const row = (ym: string, out: number) => ({ ym, in: 0, out, oddIn: false, oddOut: false, auto: { in: false, out: false }, why: [], top: [] }); const t = { in: 0, out: 100, net: 0, sigma: 1, n: 14, nIn: 14, nOut: 14, plain: 0 }; expect(season([row('2025-08', 140)], t, '08')).toBe(1); expect(season([row('2024-08', 130), row('2025-08', 150)], t, '08')).toBeCloseTo(1.4); expect(season([row('2024-08', 130), row('2025-08', 80)], t, '08')).toBe(1); });
  it('confronta previsto ed effettivo usando solo i dati di allora', () => { const b = backcast(x()); expect(b.map((k) => k.ym)).toEqual(['2026-04', '2026-05', '2026-06']); for (const k of b) { expect(k.actual).toBe(90000); expect(Math.abs(k.expected - k.actual)).toBeLessThan(2000); } const s = [{ at: '2026-04-30', months: [{ ym: '2026-05', net: 12345, end: 0 }] }]; expect(backcast(x(), s).find((k) => k.ym === '2026-05')).toMatchObject({ expected: 12345, saved: true }); const f = forecastCash(x()); expect(remember(s, '2026-04-30', f)).toBeNull(); expect(remember(s, '2026-06-30', f)!.length).toBe(2); });
  it('tredicesima proposta, non applicata', () => { const more = [...l, mk('2026-06-28', 150000, 'Ditta')]; const r = recurring(more, '2026-06-30'); expect(bonuses(l, rec)).toEqual([]); expect(bonuses(more, r)).toEqual([{ label: 'Ditta', date: '2026-06-28', cents: 150000 }]); expect(bonuses(l.map((i) => (i.date === '2026-06-27' ? { ...i, cents: 380000 } : i)), r)[0].cents).toBe(180000); expect(forecastCash(x({ items: more, rec: r, cash: 300000 })).months[0].in).toBe(200000); });
  it('un pagamento in ritardo si aspetta subito, uno finito non torna', () => { const r = rec.find((k) => k.shop === 'Mutuo')!; expect(dates({ ...r, last: '2026-05-05' }, '2026-06-08', '2026-06-30')).toEqual(['2026-06-09']); expect(dates(r, '2026-06-30', '2026-09-30', '2026-08-01')).toEqual(['2026-07-05']); });
  it('puoi spendere: entrate normali meno impegni, investimenti e gia speso', () => { const july = [...l, mk('2026-07-05', -50000, 'Mutuo'), mk('2026-07-08', -20000, 'x')]; const y = x({ items: july, rec: recurring(july, '2026-07-10'), asOf: '2026-07-10' }); const s = spendable(y, '2026-07-10')!; expect([s.in, s.fixed, s.spent, s.left, s.days]).toEqual([200000, 50000, 20000, 130000, 22]); expect(spendable(y, '2026-08-01')).toBeNull(); });
});
describe('ipotesi, ribassi, riserva', () => {
  const row = (name: string, value: number, cls: string, stock = false) => ({ name, qty: '1', value, exact: true, gain: 0, w: 0, cls, sure: true, stock }); const rows = [row('G', 60000, 'Azioni globali'), row('S', 40000, 'Azioni singole', true)];
  it('le operazioni ipotetiche non toccano il portafoglio vero', () => { const copy = JSON.stringify(rows); const r = apply(rows, [{ name: 'G', cls: '', cents: 50000 }, { name: 'S', cls: '', cents: -90000 }, { name: 'N', cls: 'Obbligazioni', cents: 10000 }]); expect(JSON.stringify(rows)).toBe(copy); expect(r.cut).toEqual(['S']); expect(r.done.map((h) => h.cents)).toEqual([50000, -40000, 10000]); const p = picture(r.rows, 0); expect(p.total).toBe(120000); expect(p.rows.map((k) => k.name)).toEqual(['G', 'N']); expect(p.top!.w).toBeCloseTo(91.67, 1); expect(p.company).toBeNull(); const q = picture(rows, 0); expect([q.company!.w, q.bets, q.top3]).toEqual([40, 40, 100]); expect(q.effective).toBeCloseTo(1 / (0.36 + 0.16)); });
  it('tre ribassi crescenti e modificabili', () => { expect(loss(rows, 0, DROPS.ordinario)).toBe(12000 + 14000); expect(loss(rows, 10000, DROPS.severo)).toBe(30000 + 30000 + 5000); for (const c of Object.keys(DROPS.severo)) expect(DROPS.ordinario[c] <= DROPS.severo[c] && DROPS.severo[c] <= DROPS.estremo[c]).toBe(true); expect(scen({ severo: { 'Azioni globali': 33 } }).severo).toMatchObject({ 'Azioni globali': 33, 'Azioni singole': 75 }); });
  it('l’eccedenza toglie soglia, spese previste e obiettivi', () => { const l = items(); const x = { items: l, cats: DEFAULTS, full: fullMonths(monthsOf(l), cov), asOf: ASOF, account: [{ d: ASOF, v: 2000000 }], jar: 0, finCash: 0, months: 3 }; const a = reserve(x); expect(a.free).toBe(a.liquid - a.cushion); const b = reserve({ ...x, floor: 1500000, planned: 100000, goals: 50000 }); expect([b.cushion, b.free]).toEqual([1500000, 350000]); });
  it('la liquidita Fineco non nasconde titoli o pensione', () => { const f = (o: object) => ({ cents: 100, cash: 40, titles: 60, pension: null, asOf: null, exact: true, low: false, ...o }) as never; const m = new Map([['a', f({})], ['b', f({ titles: null, cash: null })], ['c', f({ pension: 10 })]]); expect(sureCash(['a', 'b', 'c'], m, [], (i) => i === 'a')).toMatchObject({ cents: 40, out: [{ id: 'a' }, { id: 'b' }] }); expect(sureCash(['a', 'c'], m, [], () => false).cents).toBe(80); });
  it('raggi X: valute, voci in lingue diverse unite, quota diretta', () => { const c = (h: string, p: object[]) => [h, { id: 1, holding: h, file: '', sha: '', at: '', date: '', pieces: p, total: 100 }] as never; const x = xray([{ name: 'E1', w: 50, stock: false }, { name: 'E2', w: 30, stock: false }, { name: 'ABBOTT LABORATORIES', w: 20, stock: true, facts: factsFor('ABBOTT LABORATORIES') }], new Map([c('E1', [{ n: 'Abbott Laboratories', w: 100, s: 'Health Care', c: 'United States', y: 'USD' }]), c('E2', [{ n: 'Zeta', w: 100, s: 'Salute', c: 'Stati Uniti' }])])); expect(x.sectors).toEqual([['Salute', 100]]); expect(x.countries).toEqual([['Stati Uniti', 100]]); expect([x.currencies, x.currencyCover]).toEqual([[['USD', 70]], 70]); expect(x.names[0]).toMatchObject({ w: 70, direct: 20, via: 2 }); expect(factsFor('Vanguard FTSE All-World UCITS ETF')).toBeNull(); });
});
describe('notizie ufficiali', () => {
  const src = [{ id: 'prn', name: 'PR', kind: 'comunicati', state: 'ok', code: 200, n: 3 }]; const it1 = (t: string, d = '2026-12-20', u = 'https://e.com/' + t.length, a = mentions(t)) => ({ t, u, s: 'prn', d, a }); const F = (items: object[]) => parseFeed({ v: 1, at: '2026-12-26T00:00:00Z', sources: src, items, usd: [['2026-12-23', 1.06], ['2026-12-24', 1.07]] });
  it('confronto locale per nome, senza false corrispondenze note', () => { expect(mentions('Abbott Reports Fourth-Quarter Results')).toEqual(['ABT']); expect(mentions('New visa rules for travellers')).toEqual([]); expect(mentions('Merck KGaA opens site')).toEqual([]); expect(mentions('An apple a day')).toEqual([]); const f = F([it1('Sanofi to acquire Inventata'), it1('D-Wave Announces $400 Million At-The-Market Offering'), it1('Zenith Robotics wins order')]); const held = [{ name: 'SANOFI', id: 'SNY', stock: true }, { name: 'ZENITH ROBOTICS', id: null, stock: true }]; expect(hits(f, held, '2026-12-26').map((h) => [h.names[0], h.topic])).toEqual([['SANOFI', 'acquisizione o fusione'], ['ZENITH ROBOTICS', 'ordine o contratto']]); expect(hits(f, held, '2027-03-01')).toEqual([]); });
  it('eventi e annunci di studi legali', () => { expect(topic('Company declares quarterly dividend')).toBe('dividendo'); expect(topic('Pricing of $500 Million Public Offering')).toBe('aumento di capitale o debito'); expect(topic('Awarded Contract for Radar')).toBe('ordine o contratto'); expect(solicitation('INVESTOR ALERT: Rossi & Bianchi LLP reminds investors of class action')).toBe(true); expect(solicitation('Court dismisses lawsuit')).toBe(false); });
  it('senza collegamento sicuro, data o fonte la notizia non esiste', () => { expect(F([it1('Titolo valido abbastanza'), it1('Titolo senza link', '2026-12-20', 'http://e.com'), it1('Titolo senza data', 'ieri'), { ...it1('Fonte ignota qui'), s: 'boh' }]).items.length).toBe(1); expect(() => parseFeed({ v: 2 })).toThrow(); expect(() => parseFeed(null)).toThrow(); });
  it('cambio BCE: ultimo noto entro una settimana', () => { const fx = fxOf(F([])); expect(fx('2026-12-26')).toBe(1.07); expect(fx('2026-12-23')).toBe(1.06); expect(fx('2027-01-10')).toBeNull(); expect(fx('2026-12-01')).toBeNull(); });
});

describe('mese in breve, rimborsi, dividendi, indipendenza', () => {
  const E = DEFAULTS.find((c) => c.group === 'entrata')!.id, [A, B] = DEFAULTS.filter((c) => c.group === 'spesa').map((c) => c.id); const seed = items()[0]; const mk = (d: string, cents: number, shop: string, cat = A): (typeof seed) => ({ ...seed, key: d + shop + cents, date: d, eff: d, cents, kind: 'altro' as const, label: shop, shop, details: '', cat: cents > 0 ? E : cat, inner: false, refundOf: undefined, over: undefined });
  const full = ['2026-01', '2026-02', '2026-03', '2026-04']; const l = [...full.flatMap((m) => [mk(m + '-27', 200000, 'Ditta'), mk(m + '-10', -50000, 'Solito')]), mk('2026-04-12', -30000, 'Nuovo', B)];
  it('confronta con la mediana degli altri mesi e tace senza storia', () => { const r = review(l, DEFAULTS, full, [], '2026-04')!; expect([r.usual, r.diff, r.rate]).toEqual([50000, 30000, 60]); expect(r.up.map((x) => x.diff)).toEqual([30000]); expect(r.fresh).toEqual([{ label: 'Nuovo', cents: 30000 }]); expect(review(l, DEFAULTS, full, [], '2026-02')).toMatchObject({ usual: null, diff: null, up: [] }); expect(review(l, DEFAULTS, full, [], '2026-05')).toBeNull(); });
  it('rimborso atteso: proposto, poi chiuso dal collegamento', () => { const k = l.at(-1)!; const w = { [k.key]: { at: '2026-04-20T10:00:00Z', cents: 30000 } }; const back = mk('2026-04-29', 30000, 'Nuovo'); expect(waiting(w, l, '2026-04-30')).toMatchObject([{ cents: 30000, days: 10, got: 0, maybe: [] }]); expect(waiting(w, [...l, back], '2026-04-30')[0].maybe.length).toBe(1); expect(waiting(w, [...l, { ...back, refundOf: k.key }], '2026-04-30')).toEqual([]); });
  it('dividendi netti e attesi solo per i titoli posseduti', () => { const m = (date: string, kind: 'dividendo' | 'ritenuta', cents: number, name: string) => ({ key: date + kind + name, account: 'c', date, value: date, cents, title: '', full: '', booked: true, kind, name, qty: 1 }); const c = coupons([m('2026-03-01', 'dividendo', 1000, 'A'), m('2026-03-01', 'ritenuta', -260, 'A'), m('2026-05-01', 'dividendo', 500, 'B')]); expect(c.map((x) => x.net)).toEqual([500, 740]); expect(expected(c, (n) => n === 'A', '2026-12-27')).toEqual([{ name: 'A', date: '2027-03-01', net: 740 }]); });
  it('capitale necessario e anni, casi noti', () => { expect(freedom(100000, 0, 100000, 4, 0)).toEqual({ target: 30000000, pct: 0, years: 25 }); expect(freedom(100000, 30000000, 0, 4, 0).years).toBe(0); expect(freedom(100000, 0, 0, 4, 5).years).toBeNull(); });
  it('confronto con il mercato in euro, o niente', () => { const s = { d: ['2026-01-02', '2026-06-26'], c: [100, 121], cur: 'USD' as const }; const fx = (d: string) => (d < '2026-02' ? 1 : 1.1); expect(market(s, '2026-01-05', '2026-06-30', fx)).toBeCloseTo(0.1); expect(market(s, '2026-01-05', '2026-09-30', fx)).toBeNull(); expect(market(s, '2026-01-05', '2026-06-30', () => null)).toBeNull(); expect(market(undefined, '2026-01-05', '2026-06-30', fx)).toBeNull(); });
});

describe('lettura delle pagine ufficiali', () => {
  it('titolo, data e collegamento restano insieme', () => {
    const card = (u: string, t: string, d: string) => `<li><a href="${u}"><img/><h3 class="x">${t}</h3><p><span>${d}</span></p></a></li>`; const dw = PAGES.dwave(`<a href="/news">Tutte</a>${card('/news/uno-due', 'Uno &amp; Due', 'December 8, 2026')}${card('/news/senza-data', 'Senza data', '')}${card('/news/tre', 'Tre annunci', 'November 30, 2026')}`); expect(dw).toEqual([{ t: 'Uno & Due', u: 'https://www.dwavequantum.com/news/uno-due', d: '2026-12-08', body: '' }, { t: 'Tre annunci', u: 'https://www.dwavequantum.com/news/tre', d: '2026-11-30', body: '' }]);
    expect(PAGES.sanofi('<a title="Press Release: Prova inventata" class="a" href="/en/media-room/press-releases/2026/2026-12-18-06-00-00-1" id="z">')).toEqual([{ t: 'Prova inventata', u: 'https://www.sanofi.com/en/media-room/press-releases/2026/2026-12-18-06-00-00-1', d: '2026-12-18', body: '' }]);
    expect(PAGES.prn('<a class="k" href="/news-releases/abc-123456789.html"><div></div><h3><small>Dec 11, 2026, 08:00 ET</small> Company raises dividend </h3>')).toEqual([{ t: 'Company raises dividend', u: 'https://www.prnewswire.com/news-releases/abc-123456789.html', d: '2026-12-11', body: '' }]);
  });
  it('una pagina cambiata da un elenco vuoto', () => { for (const f of Object.values(PAGES)) { expect(f('')).toEqual([]); expect(f('<html><a href="/altro">x</a></html>')).toEqual([]); } expect(day2('32 boh')).toBeNull(); });
});

describe('giudizi in italiano chiaro', () => {
  const row = (o: object = {}) => ({ name: 'A', qty: '10', value: 100000, exact: true, gain: 5000, w: 10, cls: 'Altro', sure: true, stock: true, ...o }) as never; const card = (trend: number, mom: number, call: string, o: object = {}) => ({ call, sig: { call, trend, mom, vol: 0.2, down: 0, hot: trend > 0.3, ...o }, s: { same: true, sym: 'A' }, row: { value: 1 }, price: 1, news: [] }) as never;
  it('dice cosa succede, in un anno e rispetto alla media, senza gergo', () => {
    const v = verdict(row(), {}, 1000000, card(-0.08, -0.12, 'vendi'), 'ok'); expect([v.word, v.from, v.head]).toEqual(['vendi', 'prezzi', 'Il prezzo scende da mesi']); expect(v.why).toBe("Oggi costa l'8% in meno della sua media degli ultimi nove mesi e nell’ultimo anno ha perso il 12%.");
    expect(verdict(row(), {}, 1000000, card(0.05, 0.11, 'compra'), 'ok').why).toBe("Oggi costa il 5% in più della sua media degli ultimi nove mesi e nell’ultimo anno ha guadagnato l'11%."); expect(verdict(row(), {}, 1000000, card(0.35, 0.5, 'tieni'), 'ok').head).toBe('È già salito molto'); expect(verdict(row(), {}, 1000000, card(0.05, 0.1, 'tieni', { call: 'compra' }), 'ok').head).toMatch(/notizie da controllare/);
    for (const w of ['spento', 'attesa', 'ignoto'] as const) expect(verdict(row(), {}, 1000000, null, w).word).toBe('decidi');
    for (const [t, m, c] of [[-0.08, -0.12, 'vendi'], [0.05, 0.11, 'compra'], [0.35, 0.5, 'tieni'], [0.01, -0.1, 'tieni']] as const) { const x = verdict(row(), {}, 1000000, card(t, m, c), 'ok'); expect(`${x.head} ${x.why} ${x.todo}`).not.toMatch(/regola|segnal[ei] discord|media di 40|oscillazion|momentum|scarto/i); }
  });
  it('viene prima quello che ha deciso l’utente, con quote e importo', () => {
    const more = verdict(row(), { target: 5 }, 1000000, card(0.05, 0.1, 'compra'), 'ok'); expect([more.word, more.from, more.cents, more.qty]).toEqual(['riduci', 'te', 50000, 5]); expect(more.why).toBe('Oggi è il 10% dei tuoi titoli, tu volevi il 5%.'); expect(more.todo).toMatch(/Vendine circa 5 quote, \{€\}/);
    const less = verdict(row(), { target: 20 }, 1000000, card(-0.1, -0.1, 'vendi'), 'ok'); expect([less.word, less.cents]).toEqual(['compra', 100000]); expect(less.todo).toMatch(/scende da mesi: se compri, fallo un po’ alla volta/); expect(verdict(row(), { target: 11 }, 1000000, null, 'spento')).toMatchObject({ word: 'tieni', cents: 0 }); expect(verdict(row(), { target: 0 }, 1000000, null, 'ok')).toMatchObject({ word: 'vendi', cents: 100000 }); expect(verdict(row(), { again: 'no' }, 1000000, null, 'ok')).toMatchObject({ word: 'vendi', from: 'te' }); expect(verdict(row({ w: 8 }), { target: 2 }, 1000000, null, 'ok').why).toMatch(/^Oggi è l'8%/);
  });
  it('dichiara quando la regola non ha aiutato', () => { const t = (rule: number, hold: number, a: number, b: number) => trustOf({ years: 12, rule, hold, ruleDrop: a, holdDrop: b, trades: 9 }); expect(t(0.09, 0.05, 0.2, 0.4).good).toBe(true); expect(t(0.05, 0.09, 0.2, 0.45).text).toMatch(/Avresti guadagnato meno. Nel momento peggiore però avresti perso il 20% invece del 45%/); expect(t(0.03, 0.09, 0.4, 0.4)).toMatchObject({ good: false }); expect(t(-0.03, 0, 0.4, 0.4).text).toMatch(/avresti perso in media il 3% all’anno.*non avresti guadagnato né perso/); expect(trustOf(null).good).toBeNull(); expect([art(8), art(11), art(80), art(18), art(1), dell(8)]).toEqual(["l'8%", "l'11%", "l'80%", 'il 18%', "l'1%", "dell'8%"]); });
});
describe('registrazione dello schermo', () => {
  const T = (rows: [string, string, string, string][], total?: string, n = '00001234') => `Portafoglio\nDossier ${n}\n${total ? `VALORIZZAZIONE € VAR € VAR %\n${total}\n` : ''}${rows.map(([a, q, g, p]) => `${a}\nQ.ta ${q} ${g} € ${p}%`).join('\n')}`; const A: [string, string, string, string] = ['ALFA INVENTATA', '12', '+100,00', '10,00'], B: typeof A = ['Beta World UCITS ETF Acc', '40', '-50,00', '-5,00'], C: typeof A = ['Gamma Bond UCITS ETF', '7', '+1200,50', '24,01'];
  it('unisce fotogrammi ripetuti, nomi letti male e righe tagliate', () => { const r = readFrames([T([A, B], '9.050,50 +1250,50 16,03%'), T([['ALFA 1NVENTATA', '12', '+100,00', '10,00'], B]), 'Portafoglio\nQ.ta 12 +100,00 € 10,00%\n' + 'Beta World UCITS ETF Acc\nQ.ta 40 -50,00 € -5,00%\nGamma Bond UCITS ETF\nQ.ta 7 +1200,50 € 24,01%', T([A, B, C]), 'altra schermata']); expect(r.groups.length).toBe(1); const g = r.groups[0]; expect(g.rows.map((x) => [x.name, x.qty, x.gain, x.doubts.length])).toEqual([['ALFA INVENTATA', '12', '100,00', 0], ['Beta World UCITS ETF Acc', '40', '-50,00', 0], ['Gamma Bond UCITS ETF', '7', '1200,50', 0]]); expect([g.number, r.blank]).toEqual(['1234', 1]); expect(safe(g, g.rows.map((x) => x.name))).toBe(true); expect(safe(g, null)).toBe(false); expect(safe(g, ['ALFA INVENTATA'])).toBe(false); });
  it('prezzo che cambia: vale l’ultimo, e se il totale non torna chiede conferma', () => { const r = readFrames([T([A, B, C], '9.050,50 +1250,50 16,03%'), T([['ALFA INVENTATA', '12', '+110,00', '11,00'], B, C])]).groups[0]; expect(r.rows.length).toBe(3); expect(r.rows[0].gain).toBe('110,00'); expect(safe(r, r.rows.map((x) => x.name))).toBe(false); });
  it('due conti nella stessa registrazione restano separati', () => { const r = readFrames([T([A], undefined, '1111'), T([B], undefined, '2222'), T([C], undefined, '2222')]); expect(r.groups.map((g) => [g.number, g.rows.length])).toEqual([['1111', 1], ['2222', 2]]); });
  it('titoli dal nome simile nello stesso elenco non si confondono', () => { const x: typeof A = ['Beta World UCITS ETF Dist', '10', '+5,00', '1,00']; expect(joinRows([T([B, x]), T([B, x])].map((t) => parseFineco(t).rows)).length).toBe(2); expect(like('ALFA', 'ALFA')).toBe(1); });
  it('tiene i fotogrammi fermi e nuovi, uno al secondo durante lo scorrimento', () => { const f = (n: number) => { const a = new Uint8Array(48 * 104); for (let i = 0; i < a.length; i++) a[i] = ((i * 7 + n * 131) % 97) * 2; return a; }; const k = keeper(0.25); expect([0, 0, 0, 1, 1, 1].map((n) => k(f(n)))).toEqual([false, true, false, false, true, false]); const m = keeper(0.25); expect([1, 2, 3, 4, 5, 6, 7, 8].map((n) => m(f(n))).filter(Boolean).length).toBe(2); const s = f(1); s[10] = 255; expect(changed(f(1), s)).toBe(0); });
});
describe('domande', () => {
  const seed = items()[0]; const mk = (d: string, cents: number, label: string, cat: string): (typeof seed) => ({ ...seed, key: d + label + cents, date: d, eff: d, cents, label, shop: label.toLowerCase(), details: '', cat, inner: false, refundOf: undefined, over: undefined }); const l = [mk('2026-11-03', -4000, 'Trattoria Finta', 'ristoranti'), mk('2026-11-20', -1000, 'Pizzeria Finta', 'ristoranti'), mk('2026-12-02', -3000, 'Mercato Finto', 'alimentari'), mk('2026-12-05', -700, 'Trattoria Finta', 'ristoranti'), mk('2026-11-27', 200000, 'Ditta', 'stipendio')];
  const w: World = { items: l, cats: DEFAULTS, rec: [], asOf: '2026-12-20', today: '2026-12-27', total: 500000, left: { left: 12000, perDay: 2400 }, titles: [{ name: 'OMEGA INVENTATA', value: 10000, gain: -500, w: 5, word: 'vendi', head: 'Il prezzo scende da mesi' }], titlesTotal: 10000, titlesGain: -500, pacs: [], months: ['2026-11', '2026-12'] }; const c = (q: string) => answer(q, w)?.cents;
  it('capisce categoria, negozio e periodo', () => { expect(c('Quanto ho speso al ristorante il mese scorso?')).toBe(5000); expect(c('quanto ho speso a novembre')).toBe(5000); expect(c('Quanto ho speso?')).toBe(3700); expect(c('trattoria finta negli ultimi 2 mesi')).toBe(4700); expect(c('quanto ho speso alla trattoria finta a dicembre')).toBe(700); expect(c('stipendio di novembre')).toBe(200000); expect(answer('quanto ho speso?', w)!.more).toMatch(/20\/12\/2026/); expect(span('a marzo', '2026-01-10').from).toBe('2025-03-01'); });
  it('risponde su titoli, patrimonio, disponibile', () => { expect(c('quanto posso ancora spendere?')).toBe(12000); expect(c('a quanto ammonta il patrimonio')).toBe(500000); expect(answer('Cosa devo vendere?', w)!.text).toMatch(/OMEGA INVENTATA, il prezzo scende/); expect(answer('cosa devo comprare', w)!.text).toMatch(/nessuno/); expect(c('come va omega')).toBe(10000); });
  it('se non capisce lo dice', () => { for (const q of ['che tempo fa domani', 'ciao', 'raccontami una storia', '??']) expect(answer(q, w)).toBeNull(); });
});

describe('budget, calendario e viaggi', () => {
  const seed = items()[0]; let q = 0; const mk = (d: string, cents: number, cat: string, label = 'Negozio Finto'): (typeof seed) => ({ ...seed, key: 'k' + q++, date: d, eff: d, cents, label, shop: label.toLowerCase(), details: '', cat, inner: false, refundOf: undefined, over: undefined });
  const l = [mk('2026-09-10', -9000, 'ristoranti'), mk('2026-10-10', -12000, 'ristoranti'), mk('2026-11-10', -11000, 'ristoranti'), mk('2026-12-05', -8000, 'ristoranti'), mk('2026-12-06', 2000, 'ristoranti'), mk('2026-12-07', -500, 'viaggi')]; const full = ['2026-09', '2026-10', '2026-11']; const b: Budget = { id: 'a', name: 'Ristoranti', cats: ['ristoranti'], cents: 10000, from: '2026-10' }; const rec = { id: 'r', shop: 'x', label: 'Rata Finta', cat: 'ristoranti', cadence: 'mensile', cents: -5000, monthly: -5000, last: '2026-11-28', next: '2026-12-28', n: 4, fixed: true, active: true, before: null, keys: ['zz'] } as never; const x = { items: l, full, rec: [], asOf: '2026-12-20', today: '2026-12-21', ym: '2026-12' };
  it('resto, storni, riporto e soldi spostati', () => { expect(statusOf(b, x)).toMatchObject({ spent: 6000, left: 4000, state: 'ok', days: 11, perDay: 363 }); expect(carry({ ...b, roll: true }, l, full, '2026-12')).toBe(-3000); expect(statusOf({ ...b, roll: true, moves: { '2026-12': 500 } }, x)).toMatchObject({ top: 7500, left: 1500 }); expect(carry(b, l, full, '2026-12')).toBe(0); });
  it('avvisa per i pagamenti fissi in arrivo e per il ritmo', () => { expect(statusOf(b, { ...x, rec: [rec] })).toMatchObject({ due: 5000, free: -1000, state: 'attento', perDay: 0 }); expect(statusOf({ ...b, cents: 5000 }, x).state).toBe('oltre'); expect(statusOf({ ...b, cents: 7000 }, { ...x, today: '2026-12-10' }).state).toBe('attento'); });
  it('propone i limiti dal mese tipico, senza categorie già usate', () => { const p = proposeB(l, DEFAULTS, full, [], '2026-12'); expect(p.map((y) => [y.name, y.cents])).toEqual([['Ristoranti', 11000]]); expect(proposeB(l, DEFAULTS, full, ['ristoranti'], '2026-12')).toEqual([]); expect(proposeB(l, DEFAULTS, ['2026-11'], [], '2026-12')).toEqual([]); });
  it('divide per dodici le spese non mensili', () => { const s = setAside([{ ...(rec as object), cadence: 'annuale', cents: -12000, monthly: -1000 } as never, rec], [{ name: 'Bollo Finto', cents: -24000, date: '2027-03-01' }, { name: 'Premio', cents: 5000, date: '2027-01-01' }]); expect([s.monthly, s.l.length]).toEqual([3000, 2]); });
  it('calendario: veri fino all’ultimo file, attesi dopo, trasferimenti esclusi', () => { const d = calendar('2026-12', { items: [...l, mk('2026-12-05', -99999, 'interni'), mk('2026-12-05', 200000, 'stipendio')], cats: DEFAULTS, rec: [rec], pacs: [], extras: [{ id: 'e', name: 'Regalo', date: '2026-12-31', cents: -3000 }, { id: 'f', name: 'Passato', date: '2026-12-10', cents: -1 }], asOf: '2026-12-20' }); expect(d.length).toBe(31); expect([d[4].out, d[4].in, d[4].items.length]).toEqual([8000, 200000, 3]); expect(d.flatMap((y) => y.plan.map((p) => [p.date, p.cents, p.kind]))).toEqual([['2026-12-28', -5000, 'fissa'], ['2026-12-31', -3000, 'evento']]); expect(calendar('2026-11', { items: l, cats: DEFAULTS, rec: [rec], pacs: [], extras: [], asOf: '2026-12-20' }).flatMap((y) => y.plan)).toEqual([]); expect([offset('2026-12'), offset('2026-06'), offset('2026-11')]).toEqual([1, 0, 6]); });
  it('viaggio: periodo, aggiunte, esclusioni, spese fisse fuori, limite', () => { const g = [mk('2026-08-01', -30000, 'viaggi', 'Volo Finto'), mk('2026-08-20', -10000, 'viaggi', 'Hotel Finto'), mk('2026-08-21', -5000, 'ristoranti'), mk('2026-08-22', -2000, 'viaggi'), mk('2026-08-22', -9900, 'casa', 'Affitto'), mk('2026-08-22', -40000, 'investimenti')]; const r = [{ ...(rec as object), keys: [g[4].key] } as never]; const t = { id: 't', name: 'Mare', from: '2026-08-20', to: '2026-08-23', limit: 60000, add: [g[0].key] }; const v = trip(t, g, DEFAULTS, r, '2026-12-01'); expect([v.total, v.before, v.perDay, v.days, v.left]).toEqual([47000, 30000, 4250, 4, 13000]); expect(v.top).toEqual({ date: '2026-08-20', cents: 10000 }); expect(trip({ ...t, skip: [g[1].key] }, g, DEFAULTS, r, '2026-08-21')).toMatchObject({ total: 37000, gone: 2, leftDay: 11500 }); expect(findTrips([...g, mk('2026-08-23', -9000, 'viaggi')], [], [])).toEqual([{ from: '2026-08-20', to: '2026-08-23', cents: 21000 }]); expect(findTrips([...g, mk('2026-08-23', -9000, 'viaggi')], [t], [])).toEqual([]); });
  it('spiccioli: arrotonda le spese, non i trasferimenti', () => { const g = [mk('2026-11-01', -120, 'altro'), mk('2026-11-02', -300, 'altro'), mk('2026-11-03', -250, 'interni'), mk('2026-11-04', 990, 'altro'), mk('2026-12-01', -150, 'altro')]; expect(roundUp(g, DEFAULTS, ['2026-11'], 100)).toEqual({ month: 80, year: 960, n: 2 }); expect(roundUp(g, DEFAULTS, [], 100)).toBeNull(); });
  it('la Home mantiene l’ordine scelto e accoglie sezioni nuove', () => { expect(arrange(['torta', 'inventata', 'torta', 'fare']).slice(0, 3)).toEqual(['torta', 'fare', 'riquadri']); expect(new Set(arrange()).size).toBe(6); });
});
describe('mappa e avvisi di prezzo', () => {
  it('i riquadri riempiono la mappa senza sovrapporsi, in proporzione al valore', () => { const v = [500, 200, 120, 80, 50, 30, 15, 5]; const c = treemap(v.map((x, i) => ({ v: x, of: i })), 340, 260); expect(c.length).toBe(8); for (const x of c) { expect((x.w * x.h) / (340 * 260)).toBeCloseTo(v[x.of] / 1000, 6); expect(x.x >= -1e-6 && x.y >= -1e-6 && x.x + x.w <= 340.0001 && x.y + x.h <= 260.0001).toBe(true); } for (const a of c) for (const b of c) if (a !== b) expect(Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1e-6 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1e-6).toBe(false); expect(treemap([], 10, 10)).toEqual([]); });
  it('avvisa solo oltre la soglia scelta', () => { const r = { name: 'Alfa', qty: '1.250,5', value: 1250500, gain: 0, w: 1, exact: true, cls: '', sure: true, stock: false } as never; expect(unit(r)).toBe(1000); expect(watchHits([r], { Alfa: { lo: 1100 } })[0]).toMatchObject({ side: 'sotto', price: 1000 }); expect(watchHits([r], { Alfa: { lo: 900, hi: 1200 } })).toEqual([]); expect(watchHits([r], { Alfa: { hi: 1000 } })[0].side).toBe('sopra'); expect(watchHits([r], {})).toEqual([]); });
});
describe('livello di rischio', () => { it('cresce con la parte più rischiosa e resta tra 1 e 7', () => { const c = (a: number, b: number, d = 0) => risk([{ cls: 'Liquidità', cents: a }, { cls: 'Azioni globali', cents: b }, { cls: 'Azioni singole', cents: d }])!; expect(c(100, 0).level).toBe(1); const l = [c(100, 0), c(70, 30), c(30, 70), c(0, 100), c(0, 0, 100)].map((x) => x.level); expect([...l].sort()).toEqual(l); expect(l.at(-1)!).toBeLessThanOrEqual(7); expect(l[4]).toBeGreaterThan(l[1]); expect(risk([])).toBeNull(); }); });
describe('prova nel passato', () => {
  const ser = (sym: string, f: (i: number) => number, n = 37, cur: 'EUR' | 'USD' = 'EUR', y = 2023) => ({ sym, cur, d: Array.from({ length: n }, (_, i) => monthEnd(addMonths(`${y - 1}-12`, i))), c: Array.from({ length: n }, (_, i) => f(i)) }); const no = () => null; const T = '2026-01-15';
  it('capitale e versamenti: valore, versato e rendimento separati', () => { const r = past([{ s: ser('A', (i) => 100 * 1.01 ** i), w: 50 }], { start: 100000, monthly: 1000, rebalance: false }, no, T)!; expect(r.paid).toBe(136000); expect(r.rate).toBeCloseTo(1.01 ** 12 - 1, 8); let v = 100000; for (let i = 0; i < 36; i++) v = v * 1.01 + 1000; expect(r.end).toBe(Math.round(v)); expect([r.drop, r.back, r.years.length, r.from, r.to]).toEqual([0, null, 3, '2022-12', '2025-12']); expect(r.years[0].r).toBeCloseTo(1.01 ** 12 - 1, 8); });
  it('discesa peggiore e tempo di recupero', () => { const r = past([{ s: ser('B', (i) => [100, 120, 90, 60, 80, 121][i] ?? 130), w: 1 }], { start: 1000, monthly: 0, rebalance: true }, no, T)!; expect(r.drop).toBeCloseTo(0.5, 10); expect([r.dropFrom, r.dropTo, r.back]).toEqual(['2023-01', '2023-03', 4]); });
  it('riporta ai pesi ogni anno, converte in euro e parte dal titolo più giovane', () => { const up = ser('C', (i) => 100 * 1.02 ** i), flat = ser('D', () => 50); const y = past([{ s: up, w: 1 }, { s: flat, w: 1 }], { start: 100000, monthly: 0, rebalance: true }, no, T)!; const n = past([{ s: up, w: 1 }, { s: flat, w: 1 }], { start: 100000, monthly: 0, rebalance: false }, no, T)!; const g = 1.02 ** 12; expect(y.end).toBe(Math.round(100000 * ((1 + g) / 2) ** 3)); expect(n.end).toBe(Math.round(50000 * (1 + g ** 3))); const usd = past([{ s: ser('E', () => 100, 37, 'USD'), w: 1 }], { start: 1000, monthly: 0, rebalance: false }, (d) => (d < '2025-01-01' ? 1 : 1.25), T)!; expect(usd.end).toBe(800); expect(past([{ s: ser('E', () => 100, 37, 'USD'), w: 1 }], { start: 1000, monthly: 0, rebalance: false }, no, T)).toBeNull(); const mix = past([{ s: up, w: 1 }, { s: ser('G', () => 1, 25, 'EUR', 2024), w: 1 }], { start: 1000, monthly: 0, rebalance: false }, no, T)!; expect([mix.from, mix.short]).toEqual(['2023-12', 'G']); expect(past([{ s: ser('H', () => 1, 6), w: 1 }], { start: 1, monthly: 0, rebalance: false }, no, '2023-06-15')).toBeNull(); });
});
