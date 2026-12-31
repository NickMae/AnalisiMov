import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { split, toBuy } from '../src/core/buy';
import { CATALOG } from '../src/core/catalog';
import { band, exam, register, report, score, shake, type Guess } from '../src/core/compass';
import { addDays } from '../src/core/dates';
import { parseFeed } from '../src/core/feed';
import { parseLong, tenYears } from '../src/core/long';
import { MarketDB, todo } from '../src/core/market';
import { weekOf } from '../src/core/quant';
import { shields } from '../src/core/shield';
import { card, type Card } from '../src/core/radar';

/** Prezzi inventati, sempre uguali: rumore normale con seme fisso. */
const noise = (n: number, sd: number, drift = 0, seed = 7) => { let s = seed; const u = () => (s = (s * 16807) % 2147483647) / 2147483647; const out = [100]; for (let i = 1; i < n; i++) out.push(out[i - 1] * Math.exp(drift + sd * Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u()))); return out; };
const days = (n: number, end = '2026-12-18') => Array.from({ length: n }, (_, i) => addDays(end, (i - n + 1) * 7)); const A = CATALOG[0];
const make = (c: number[], end = '2026-12-18', a = A): Card => card(a, { id: a.id, sym: 'X', same: true, cur: 'EUR', at: '', d: days(c.length, end), c, last: c.at(-1)!, lastDate: end }, undefined, null, null, end)!;
describe('cosa comprare', () => {
  const row = (name: string, w: number) => ({ name, qty: '1', value: w * 100, exact: true, gain: 0, w, cls: '', sure: true, stock: false });
  it('una risposta per durata, pesi che sommano a 100, percentuali che crescono col tempo', () => {
    for (const s of ['breve', 'medio', 'lungo'] as const) { const b = toBuy(s, [], {}); expect(b.what.reduce((a, x) => a + x.share, 0)).toBe(100); expect(b.what.every((x) => x.pick)).toBe(true); expect(b.odds.map((o) => o.won)).toEqual([...b.odds.map((o) => o.won)].sort((a, c) => a - c)); expect(b.odds.every((o) => o.won < 100)).toBe(true); }
    expect(toBuy('medio', [], {}).what.map((x) => x.share)).toEqual([25, 25, 25, 25]); for (const c of [100, 1000001, 3, 99999]) { const l = split(c, toBuy('medio', [], {}).what); expect(l.reduce((a, x) => a + x, 0)).toBe(c); expect(Math.max(...l) - Math.min(...l)).toBeLessThanOrEqual(3); } expect(toBuy('breve', [], {}).what[0].pick.id).toBe('monetario'); expect(toBuy('lungo', [], {}).title).toBe('Vanguard FTSE All-World');
  });
  it('riconosce il fondo mondiale che hai e non spinge oltre il peso scelto', () => {
    const l = [row('Vanguard FTSE All-World X', 60), row('Ibm', 40)]; expect(toBuy('lungo', l, {})).toMatchObject({ owned: { name: 'Vanguard FTSE All-World X' }, over: false }); expect(toBuy('lungo', l, { 'Vanguard FTSE All-World X': 40 }).over).toBe(true); expect(toBuy('lungo', l, { 'Vanguard FTSE All-World X': 70 }).over).toBe(false); expect(toBuy('breve', l, {}).owned).toBeNull(); expect(toBuy('lungo', [row('Ibm', 100)], {}).owned).toBeNull();
  });
});
describe('stima a dieci anni', () => {
  const file = (n: number, pe = (i: number) => 10 + (i % 20)) => ['Date,SP500,Dividend,Earnings,PE10', ...Array.from({ length: n }, (_, i) => `${1881 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-01,100,${i > n - 4 ? '' : 2},5,${pe(i)}`)].join('\n');
  it('legge il file, usa l ultimo dividendo noto e rifiuta file diversi', () => { const l = parseLong(file(1300))!; expect(l.dy).toBeCloseTo(0.02); expect(l.d).toBe('1989-04-01'); expect(l.rank).toBeGreaterThan(0.9); expect(parseLong(file(100))).toBeNull(); expect(parseLong('a,b\n1,2')).toBeNull(); expect(parseLong('')).toBeNull(); expect(parseLong(file(1300, () => 500))).toBeNull(); });
  it('piu si paga, meno ci si aspetta, e il margine contiene la stima', () => { const at = (cape: number) => tenYears({ d: '2026-12-01', cape, dy: 0.4 / cape, rank: 0.5 }); expect(at(10).mid).toBeGreaterThan(at(20).mid); expect(at(20).mid).toBeGreaterThan(at(38).mid); const x = at(38); expect(x.low).toBeLessThan(0); expect(x.high).toBeGreaterThan(x.mid); expect(parseFeed({ v: 1, at: '', sources: [], items: [], long: { d: 'x', cape: 1, dy: 1, rank: 9 } }).long).toBeUndefined(); });
});
describe('chi compensa', () => {
  const as = (id: string) => CATALOG.find((a) => a.id === id)!; const base = noise(520, 0.03, 0, 11); const own = (c: Card, value: number): Card => ({ ...c, row: { name: c.asset.name, qty: '1', value, exact: true, gain: 0, w: 50, cls: '', sure: true, stock: false } }); const mk = (id: string, c: number[], cur: 'EUR' | 'USD' = 'EUR') => { const k = make(c, '2026-12-18', as(id)); return { ...k, s: { ...k.s, cur } }; };
  it('trova chi sale quando i miei scendono e scarta chi scende insieme', () => {
    const mine = [own(mk('usa', base), 10000)]; const anti = base.map((x) => 10000 / x), same = base.map((x) => x * 2); const s = shields(mine, 10000, [mk('oro', anti), mk('nasdaq', same), mk('chip', noise(520, 0.02, 0, 99))], null)!;
    expect(s.list[0].card.asset.id).toBe('oro'); expect(s.list.at(-1)!.card.asset.id).toBe('nasdaq'); expect(s.mine).toBeLessThan(0); expect(s.list[0].mean).toBeGreaterThan(0); expect(s.list.at(-1)!.mean).toBeCloseTo(s.mine); expect(s.after!).toBeLessThan(s.before); expect(s.list[0].hold).toBeLessThanOrEqual(s.list[0].mean + 1e-9); expect(s.n).toBeGreaterThan(20);
  });
  it('chi ha tenuto solo in una meta non passa, e servono prezzi per meta del valore', () => {
    const half = base.map((x, i) => (i < 260 ? 10000 / x : (10000 / base[260] ** 2) * x)); const mine = [own(mk('usa', base), 10000)]; const s = shields(mine, 10000, [mk('oro', half)], null)!; expect(s.list[0].hold).toBeLessThan(0); expect(s.list[0].mean).toBeGreaterThan(s.list[0].hold); expect(shields(mine, 30000, [mk('oro', half)], null)).toBeNull(); expect(shields([], 0, [], null)).toBeNull(); expect(shields([own(mk('usa', base.slice(0, 150)), 10000)], 10000, [], null)).toBeNull();
  });
  it('un titolo quotato da poco non accorcia la storia, il dollaro si converte', () => {
    const old = own(mk('usa', base), 10000), young = own(mk('nasdaq', base.slice(-80)), 4000); expect(shields([old, young], 14000, [mk('oro', base)], null)!.years).toBeGreaterThan(9); const d = own(mk('usa', base, 'USD'), 10000); expect(shields([d], 10000, [mk('oro', base)], null)).toBeNull(); const fx = new Map(days(520).map((x, i) => [weekOf(x), base[i] / 100])); expect(shields([d], 10000, [mk('oro', base)], fx)).toBeNull();
  });
});
describe('bussola', () => {
  it('la fascia segue le oscillazioni, si allarga col tempo e non usa il futuro', () => {
    const c = noise(520, 0.03); expect(shake(c)!).toBeGreaterThan(0.025); expect(shake(c)!).toBeLessThan(0.035); const q = band(c, 13, false)!, y = band(c, 52, false)!; expect(y.high).toBeGreaterThan(q.high); expect(y.low).toBeLessThan(q.low); expect((1 + q.low) * (1 + q.high)).toBeCloseTo(1); expect(band(noise(520, 0.01), 13, false)!.high).toBeLessThan(q.high);
    expect(band(c, 13, false, 200)).toEqual(band([...c.slice(0, 201), ...c.slice(201).map((x) => x * 9)], 13, false, 200)); expect(band(c.slice(0, 40), 13, false)).toBeNull(); expect(band(c, 13, true)!.high).toBeGreaterThan(q.high); expect(band(noise(520, 0.001), 13, true)).toBeNull();
  });
  it('su prezzi casuali tiene circa 8 volte su 10', () => { let n = 0, ok = 0; for (let s = 1; s <= 40; s++) { const e = exam(noise(520, 0.03, 0, s * 101), false); n += e.n; ok += e.ok; } expect(n).toBe(40 * 35); expect(ok / n).toBeGreaterThan(0.75); expect(ok / n).toBeLessThan(0.85); });
  it('registro: scrive una volta a trimestre, non ritocca e verifica col prezzo vero', () => {
    const c = noise(300, 0.03); const l = register([], [make(c)], '2026-12-20')!; expect(l).toHaveLength(1); expect(register(l, [make(c)], '2026-12-20')).toBeNull(); expect(register([], [make(c)], '2027-03-01')).toBeNull();
    const later = [...c, ...Array.from({ length: 13 }, () => c.at(-1)! * 1.02)]; const end = addDays('2026-12-18', 91); const v = register(l, [make(later, end)], end)!; expect(v).toHaveLength(2); expect(v[0]).toMatchObject({ d: l[0].d, low: l[0].low, high: l[0].high }); expect(v[0].got).toBeCloseTo(0.02); expect(score(v)).toMatchObject({ done: 1, open: 1, ok: 1, up: null, next: addDays(end, 91) });
    const g = (call: 'compra' | 'vendi', got: number): Guess => ({ id: 'a', sym: 'X', d: '2026-01-01', low: -0.1, high: 0.1, call, got }); expect(score([...Array(5).fill(g('compra', 0.04)), ...Array(5).fill(g('vendi', -0.2))])).toMatchObject({ done: 10, ok: 5, up: 0.04 }); expect(report([make(c)])!.titles).toBe(1); expect(report([])).toBeNull();
  });
  it('primo esame: prima i prezzi mai letti, poi i bilanci di chi sale, ultimi quelli di chi scende', async () => {
    const m = new MarketDB('mercato-ordine'); try { const st = CATALOG.filter((a) => a.news); const put = (id: string, up: boolean) => m.series.put({ id, sym: id, same: true, cur: 'USD', at: new Date().toISOString(), d: days(120), c: Array.from({ length: 120 }, (_, i) => 100 * Math.pow(up ? 1.003 : 0.995, i)), last: 1, lastDate: '2026-12-18' });
      await put(st[0].id, false); await put(st[5].id, true); let l = await todo(m); expect(l.slice(1, CATALOG.length - 1).every((x) => x.kind === 'price')).toBe(true); const f = l.filter((x) => x.kind === 'facts').map((x) => x.a!.id); expect(f).toEqual([st[5].id, st[0].id]); l = l.filter((x) => x.kind !== 'price'); expect(l.at(-1)).toMatchObject({ kind: 'facts', a: { id: st[0].id } }); } finally { await m.delete(); }
  });
});
