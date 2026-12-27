import { describe, expect, it } from 'vitest';
import { topUps, type Card } from '../src/core/cards';
import type { Movement } from '../src/core/intesa';
import { addDays } from '../src/core/dates';
import { settle, stitch, type Reading, type ReadRow } from '../src/core/readings';

/** Casi generati a caso, sempre gli stessi: cercano combinazioni che a mano non verrebbero in mente. */
const rng = (s: number) => () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
const C = 'Conto 9999/00001111';
describe('regole che devono valere sempre', () => {
  it('l’Excel completo, caricato dopo, sostituisce ogni riga letta: niente doppioni e niente resti', () => {
    for (let n = 1; n <= 400; n++) { const r = rng(n); const file = Array.from({ length: 5 + Math.floor(r() * 30) }, (_, i) => ({ key: 'e' + i, date: addDays('2026-12-01', Math.floor(r() * 24)), cents: -100 * (1 + Math.floor(r() * 6)), account: C, booked: true })); const reads: Reading[] = Array.from({ length: 1 + Math.floor(r() * 3) }, (_, q) => ({ id: 'l' + q, at: `2026-12-2${q}T10:00:00Z`, bank: 'intesa', account: C, whole: r() < 0.5, rows: file.filter(() => r() < 0.4).sort((a, b) => b.date.localeCompare(a.date)).map((x, k): ReadRow => { const wait = r() < 0.3; return { k, date: wait ? addDays(x.date, -Math.floor(r() * 3)) : x.date, cents: x.cents, title: 'Pagamento Tramite Pos', booked: !wait, account: C }; }) }));
      const s = settle(reads, file, [{ from: '2026-11-25', to: '2026-12-31', at: '2026-12-31T10:00:00Z' }]); expect(s.live, `caso ${n}`).toEqual([]); }
  });
  it('rileggere le stesse schermate non cambia il totale', () => {
    for (let n = 1; n <= 400; n++) { const r = rng(n); const rows = Array.from({ length: 3 + Math.floor(r() * 15) }, (): ReadRow => ({ k: 0, date: addDays('2026-12-01', Math.floor(r() * 10)), cents: -100 * (1 + Math.floor(r() * 4)), title: 'X', booked: r() < 0.7, account: C })).sort((a, b) => b.date.localeCompare(a.date)).map((x, k) => ({ ...x, k })); const one = (id: string, h: number): Reading => ({ id, at: `2026-12-20T1${h}:00:00Z`, bank: 'intesa', account: C, whole: true, rows }); const tot = (l: Reading[]) => settle(l, [], []).live.reduce((a, x) => a + x.r.cents, 0); expect(tot([one('a', 0), one('b', 1), one('c', 2)]), `caso ${n}`).toBe(tot([one('a', 0)])); }
  });
  it('schermate che si sovrappongono ricostruiscono la lista esatta', () => {
    for (let n = 1; n <= 400; n++) { const r = rng(n); const all = Array.from({ length: 12 + Math.floor(r() * 20) }, (_, i): ReadRow => ({ k: i, date: addDays('2026-12-28', -Math.floor(i / 3)), cents: -100 * (i + 1), title: 'X', booked: true, account: C })); const f: ReadRow[][] = []; for (let i = 0; i < all.length; i += 2 + Math.floor(r() * 3)) f.push(all.slice(i, i + 5)); const s = stitch(f); expect([s.whole, s.rows.map((x) => x.cents)], `caso ${n}`).toEqual([true, all.map((x) => x.cents)]); }
  });
  it('ricariche: tolti sempre due lati uguali, mai uno solo, con una o due carte', () => {
    for (let n = 1; n <= 800; n++) { const r = rng(n); const cards: Card[] = [{ id: 'Carta prepagata 1111', name: 'A', digits: '1111', from: '2026-12-05' }, { id: 'Carta prepagata 2222', name: 'B', digits: '2222', from: '2026-11-20' }].slice(0, r() < 0.5 ? 1 : 2); const mk = (key: string, account: string, cents: number, title: string): Movement => ({ key, importId: 1, row: 1, date: addDays('2026-12-01', Math.floor(r() * 25)), title, details: '', account, booked: true, category: '', currency: 'EUR', cents, kind: 'altro', ident: null, disp: null }); const eur = () => 5000 * (1 + Math.floor(r() * 3));
      const conto = Array.from({ length: Math.floor(r() * 8) }, (_, i) => mk('o' + i, C, -eur(), r() < 0.6 ? 'Ricarica carta prepagata' : 'Spesa')); const carta = Array.from({ length: Math.floor(r() * 8) }, (_, i) => mk('i' + i, cards[Math.floor(r() * cards.length)].id, eur(), r() < 0.8 ? 'Ricarica' : 'Rimborso')); const pick: Record<string, string> = {}; for (const o of conto) if (r() < 0.15) pick[o.key] = r() < 0.3 ? '' : cards[0].id;
      const t = topUps(conto, carta, cards, pick); const all = [...conto, ...carta, ...t.extra]; expect(all.filter((m) => t.inner.has(m.key)).reduce((a, m) => a + m.cents, 0), `caso ${n}`).toBe(0); expect(t.inner.size).toBe(t.pairs.length * 2); expect(new Set(t.pairs.flatMap((p) => [p.out.key, p.in.key])).size).toBe(t.pairs.length * 2); for (const p of t.pairs) expect(pick[p.out.key]).not.toBe(''); }
  });
});
