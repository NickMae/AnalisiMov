import { describe, expect, it } from 'vitest';
import { asReadings, fresh, parseNotices, type Notice } from '../src/core/notices';
import { settle, type Known } from '../src/core/readings';
import { spendable, type FlowIn } from '../src/core/cashflow';
import { DEFAULTS, type Item } from '../src/core/categories';

const row = (d: string, e = '25,50', n = 'BAR FINTO', c = '1234') => `${d}\nHai effettuato un pagamento di ${e} EUR presso ${n} con la tua carta *${c}.\n`;
describe('notifiche di Intesa', () => {
  it('legge importo, negozio, carta e data in piu formati', () => {
    const p = parseNotices(row('27/12/2026, 20:49') + row('27 dic 2026 alle ore 9:05', '1.234,00', "L'ANGOLO S.R.L. 24") + row('2026-12-26T08:00:01+01:00', '3,00', 'X SPA', '9999') + row('5/1/26 07:00'), '2026-12-27'); expect(p.list).toEqual([{ date: '2026-12-27', stamp: '2026-12-27 20:49', cents: -2550, shop: 'BAR FINTO', card: '1234' }, { date: '2026-12-27', stamp: '2026-12-27 09:05', cents: -123400, shop: "L'ANGOLO S.R.L. 24", card: '1234' }, { date: '2026-12-26', stamp: '2026-12-26 08:00:01', cents: -300, shop: 'X SPA', card: '9999' }, { date: '2026-01-05', stamp: '2026-01-05 07:00', cents: -2550, shop: 'BAR FINTO', card: '1234' }]);
  });
  it('senza data non inventa, e gli avvisi sconosciuti si mostrano', () => { const p = parseNotices(row('') + 'Prelievo di 50,00 EUR inventato\nciao\n' + row('30/12/2026 10:00'), '2026-12-27'); expect([p.list.length, p.undated, p.other]).toEqual([0, 2, ['Prelievo di 50,00 EUR inventato']]); });
  it('una data dentro il testo del negozio precedente non passa al pagamento dopo', () => { const p = parseNotices(row('26/12/2026 10:00', '1,00', 'FIERA 01/02/2025') + row('27/12/2026 11:00', '2,00'), '2026-12-27'); expect(p.list.map((n) => [n.date, n.cents])).toEqual([['2026-12-26', -100], ['2026-12-27', -200]]); });
  it('stesso file due volte: niente doppioni; due spese uguali vere restano due', () => { const a = parseNotices(row('27/12/2026 10:00') + row('27/12/2026 10:00') + row('27/12/2026 10:05'), '2026-12-27').list; expect(fresh(a, [])).toHaveLength(3); expect(fresh(a, a)).toEqual([]); expect(fresh(a, a.slice(0, 1))).toHaveLength(2); });
  const n = (date: string, cents: number, card = '1234'): Notice => ({ date, stamp: date + ' 10:00', cents, shop: 'BAR', card }); const of = (c: string) => (c === '1234' || c === '5678' ? 'Conto 1' : null); const known = (key: string, date: string, cents: number, booked = true): Known => ({ key, date, cents, account: 'Conto 1', booked });
  it('due carte sullo stesso conto con la stessa spesa contano due volte, una carta ignota non conta', () => { const l = asReadings({ at: '2026-12-27T10:00:00Z', list: [n('2026-12-20', -100), n('2026-12-20', -100, '5678'), n('2026-12-20', -100, '0000')] }, of); expect(settle(l, [], []).live).toHaveLength(2); });
  it("l'Excel sostituisce le righe anche con data contabile diversa", () => { const l = asReadings({ at: '2026-12-22T10:00:00Z', list: [n('2026-12-20', -100), n('2026-12-24', -300)] }, of); const s = settle(l, [known('x', '2026-12-22', -100)], [{ from: '2026-12-01', to: '2026-12-23', at: '2026-12-23T10:00:00Z' }]); expect(s.live.map((x) => x.r.cents)).toEqual([-300]); expect([...s.swap.values()]).toEqual(['x']); });
  it('nel mese nuovo quanto resta da spendere parte dagli avvisi, con gli impegni ancora tutti da pagare', () => {
    const it1 = (date: string, cents: number, cat: string, label: string): Item => ({ key: date + label, date, cents, label, shop: label, cat, by: 'banca', kind: 'altro', inner: false, account: 'Conto 1', title: label, details: '', category: '' }) as unknown as Item; const full = ['2026-02', '2026-03', '2026-04', '2026-05', '2026-06']; const items = [...full.flatMap((m) => [it1(m + '-01', 200000, 'stipendio', 'Ditta'), it1(m + '-15', -100000 - Number(m.slice(6)) * 10, 'alimentari', 'Mercato')]), it1('2026-07-03', -5000, 'alimentari', 'Bar')]; const x: FlowIn = { items, cats: DEFAULTS, rec: [], full, asOf: '2026-06-30', cash: 0, pacs: [], extras: [], months: 1 };
    expect(spendable(x, '2026-07-04')).toBeNull(); const s = spendable({ ...x, seen: '2026-07-03' }, '2026-07-04')!; expect([s.budget, s.spent, s.left]).toEqual([200000, 5000, 195000]); expect(spendable({ ...x, asOf: '2026-05-31', seen: '2026-07-03' }, '2026-07-04')).toBeNull();
  });
});
