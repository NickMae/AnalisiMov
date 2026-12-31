import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/core/catalog';
import { band, exam, register, report, score, shake, type Guess } from '../src/core/compass';
import { addDays } from '../src/core/dates';
import { MarketDB, todo } from '../src/core/market';
import { card, type Card } from '../src/core/radar';

/** Prezzi inventati, sempre uguali: rumore normale con seme fisso. */
const noise = (n: number, sd: number, drift = 0, seed = 7) => { let s = seed; const u = () => (s = (s * 16807) % 2147483647) / 2147483647; const out = [100]; for (let i = 1; i < n; i++) out.push(out[i - 1] * Math.exp(drift + sd * Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u()))); return out; };
const days = (n: number, end = '2026-12-18') => Array.from({ length: n }, (_, i) => addDays(end, (i - n + 1) * 7)); const A = CATALOG[0];
const make = (c: number[], end = '2026-12-18', a = A): Card => card(a, { id: a.id, sym: 'X', same: true, cur: 'EUR', at: '', d: days(c.length, end), c, last: c.at(-1)!, lastDate: end }, undefined, null, null, end)!;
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
