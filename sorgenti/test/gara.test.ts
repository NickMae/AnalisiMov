import { describe, expect, it } from 'vitest';
import { addDays } from '../src/core/dates';
import { parseFeed } from '../src/core/feed';
import { advance, begin, closedWeeks, COST, parseBtc, result } from '../src/core/paper';
import { decide, signs, type Candle as Price } from '../src/core/candles';
const flat = (d: string, p: number): Price => [d, p, p, p, p]; const line = (v: number[], end = '2026-12-30'): Price[] => v.map((p, i) => flat(addDays(end, i - v.length + 1), p)); const M = (l: Price[]) => new Map([['BTC', l]]);
describe('prova con soldi finti', () => {
  it('parte dentro o fuori secondo la media e paga il costo', () => {
    const up = begin(M(line([10, 11, 12, 13])), 3, '2026-12-31')!; expect(up.sleeves[0]).toMatchObject({ in: true, rule: 1 - COST, hold: 1 - COST }); const dn = begin(M(line([13, 12, 11, 10])), 3, '2026-12-31')!; expect(dn.sleeves[0]).toMatchObject({ in: false, rule: 1 }); expect(dn.moves).toHaveLength(0); expect(begin(M(line([1, 2])), 3, '2026-12-31')).toBeNull(); expect(begin(M(line([1, 2, 3, 4], '2026-10-01')), 3, '2026-12-31')).toBeNull();
  });
  it('il segnale vale dalla chiusura dopo: il crollo del giorno del segnale si paga', () => {
    const a = line([10, 10, 11, 12]); const s = begin(M(a), 3, '2026-12-31')!; const b: Price[] = [...a, flat('2026-12-31', 6), flat('2027-01-01', 3), flat('2027-01-02', 9)]; const r = advance(s, M(b), 3)!; const x = r.sleeves[0];
    // -50% subito perche' era dentro, poi fuori mentre dimezza ancora; il rimbalzo la fa rientrare solo dopo.
    expect(x.rule).toBeCloseTo((1 - COST) * 0.5 * (1 - COST) * (1 - COST)); expect(x.hold).toBeCloseTo((1 - COST) * 0.75); expect(r.moves.map((m) => m.buy)).toEqual([true, false, true]); expect(advance(r, M(b), 3)).toBeNull();
  });
  it('a pezzi o tutto insieme il risultato e uguale, e il futuro non cambia il passato', () => {
    const v = Array.from({ length: 80 }, (_, i) => 100 + 20 * Math.sin(i / 5) + i / 4); const all = line(v, '2027-02-20'); const s = begin(M(all.slice(0, 20)), 10, all[19][0])!; const one = advance(s, M(all), 10)!; let two = s; for (let i = 21; i <= 80; i++) two = advance(two, M(all.slice(0, i)), 10) ?? two; expect(two).toEqual(one); const n = result(one); expect(one.moves.length).toBeGreaterThan(2); expect(n.n).toBe(1);
  });
  it('un frazionamento riscrive la serie ma non il risultato; con storia mancante usa il prezzo salvato', () => {
    const a = line([10, 11, 12, 13]); const s = begin(M(a), 3, '2026-12-31')!; const split: Price[] = [...a.map(([d, p]) => flat(d, p / 10)), flat('2026-12-31', 1.43)]; expect(advance(s, M(split), 3)!.sleeves[0].hold).toBeCloseTo((1 - COST) * 1.1); const late: Price[] = [flat('2027-03-01', 26), flat('2027-03-02', 26)]; expect(advance(s, M(late), 3)!.sleeves[0].hold).toBeCloseTo((1 - COST) * 2);
  });
  it('la settimana in corso non conta e i prezzi strani si rifiutano', () => {
    expect(closedWeeks([flat('2026-12-18', 1), flat('2026-12-24', 2), flat('2026-12-30', 3)], '2026-12-31')).toHaveLength(2); const ok = line([100000, 101000, 99000]); expect(parseBtc(ok)).toHaveLength(3); expect(parseBtc([...ok, flat('2026-12-31', 5000)])).toEqual([]); expect(parseBtc([ok[1], ok[0]])).toEqual([]); expect(parseBtc('x')).toEqual([]); expect(parseFeed({ v: 1, at: '', items: [], sources: [], btc: ok }).btc).toHaveLength(3); expect(parseFeed({ v: 1, at: '', items: [], sources: [] }).btc).toBeUndefined();
  });
  it('riconosce le figure, entra al rialzo, esce al ribasso o dopo dieci candele', () => {
    const down = Array.from({ length: 13 }, (_, i): Price => [addDays('2026-01-01', i), 99 - i, 100 - i, 100.2 - i, 98.8 - i]); const eng: Price = ['2026-01-14', 89, 86.5, 89.2, 86.3]; const l = [...down, eng]; expect(signs(l, 13).map((s) => s.name)).toContain('Engulfing rialzista'); const s = decide(l, 13, { in: false, age: 0 }); expect(s).toMatchObject({ in: true, age: 0 });
    const quiet = [...l]; let k: { in: boolean; age: number; why: string } = s; for (let i = 0; i < 10; i++) { quiet.push([addDays('2026-01-15', i), 89.5 + i * 0.01, 89 + i * 0.01, 90, 88.5]); const f = signs(quiet, quiet.length - 1); k = f.length ? k : decide(quiet, quiet.length - 1, k); } expect(k.age <= 10).toBe(true); const flatDay: Price[] = Array.from({ length: 14 }, (_, i): Price => [addDays('2026-03-01', i), 100, 99, 100.5, 98.5]); expect(decide(flatDay, 13, { in: true, age: 9 })).toMatchObject({ in: false, why: expect.stringContaining('10 candele') }); expect(signs(l.slice(0, 5), 4)).toEqual([]); expect(signs([...l, ['2026-01-15', 1, 1, 1, 1]], 13)).toEqual(signs(l, 13));
  });
});
