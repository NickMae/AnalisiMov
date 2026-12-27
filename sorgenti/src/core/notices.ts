import type { Reading } from './readings';

/** Un pagamento letto da una notifica di Intesa. `stamp`: giorno e, se c'e', ora: distingue due spese uguali e riconosce quelle gia' caricate. */
export interface Notice { date: string; stamp: string; cents: number; shop: string; card: string }
/** Unico testo visto: "Hai effettuato un pagamento di 25,50 EUR presso NOME con la tua carta *1234." Gli altri si mostrano, non si indovinano. */
const PAY = /hai effettuato un pagamento di\s+(\d{1,3}(?:\.\d{3})+|\d+),(\d{2})\s*(?:EUR|€)\s+presso\s+([\s\S]{1,120}?)\s+con la tua carta\s+[*•x]*\s*(\d{4})(?!\d)/gi;
const MONTHS = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
const WHEN = /(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2})[:.](\d{2})(?:[:.](\d{2}))?)?|(\d{1,2})[/.](\d{1,2})[/.](\d{4}|\d{2})(?!\d)(?:[\s,]+(?:alle\s+)?(?:ore\s+)?(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?)?|(\d{1,2})\s+(gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic)[a-z]*\.?\s+(\d{4})(?:[\s,]+(?:alle\s+)?(?:ore\s+)?(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?)?/gi;
const two = (s: string | undefined) => (s ?? '').padStart(2, '0');
function whens(t: string): { at: number; date: string; stamp: string }[] {
  return [...t.matchAll(WHEN)].flatMap((m) => {
    const [y, mo, d, h, mi, s] = m[1] ? [m[1], m[2], m[3], m[4], m[5], m[6]] : m[7] ? [m[9].length === 2 ? '20' + m[9] : m[9], two(m[8]), two(m[7]), m[10], m[11], m[12]] : [m[15], two(String(MONTHS.indexOf(m[14].toLowerCase()) + 1)), two(m[13]), m[16], m[17], m[18]];
    const date = `${y}-${mo}-${d}`; const t = new Date(date + 'T00:00:00Z'); return Number.isNaN(+t) || t.toISOString().slice(0, 10) !== date ? [] : [{ at: m.index!, date, stamp: h ? `${date} ${two(h)}:${mi}${s ? ':' + s : ''}` : date }];
  });
}
export interface Parsed1 { list: Notice[]; undated: number; other: string[] }
/** Il file del comando: una data e il testo della notifica, ripetuti. La data vale per il testo che la segue. */
export function parseNotices(text: string, today: string): Parsed1 {
  const r: Parsed1 = { list: [], undated: 0, other: [] }; let end = 0; let rest = '';
  for (const m of text.matchAll(PAY)) {
    const before = text.slice(end, m.index!); rest += before + '\n'; end = m.index! + m[0].length; const w = whens(before).at(-1); if (!w || w.date > today) { r.undated++; continue; }
    const cents = Number(m[1].replace(/\./g, '')) * 100 + Number(m[2]); if (cents) r.list.push({ date: w.date, stamp: w.stamp, cents: -cents, shop: m[3].replace(/\s+/g, ' ').trim(), card: m[4] });
  }
  rest += text.slice(end); r.other = rest.split(/\n/).map((s) => s.trim()).filter((s) => /\d[.,]\d{2}\s*(?:EUR|€)|\bEUR\b/i.test(s)); return r;
}
/** Righe da aggiungere: il file puo' contenere anche quelle gia' caricate. Due avvisi uguali nello stesso istante contano due volte solo se il file ne ha due. */
export function fresh(list: Notice[], have: Notice[]): Notice[] {
  const id = (n: Notice) => [n.stamp, n.cents, n.shop.toUpperCase(), n.card].join('|'); const left = new Map<string, number>(); for (const n of have) left.set(id(n), (left.get(id(n)) ?? 0) + 1); return list.filter((n) => { const c = left.get(id(n)) ?? 0; if (c) left.set(id(n), c - 1); return !c; });
}
export const NOTICE = 'avviso-';
export interface NoticeStore { list: Notice[]; at: string }
/** Una lettura provvisoria per conto, anche con piu' carte, altrimenti due spese uguali con carte diverse sembrerebbero la stessa: cosi' l'Excel della banca sostituisce le righe come fa con quelle lette dallo schermo. La posizione nell'elenco non cambia mai. */
export function asReadings(s: NoticeStore | undefined, of: (card: string) => string | null): Reading[] {
  if (!s) return []; const by = new Map<string, Reading>(); s.list.forEach((n, k) => { const account = of(n.card); if (!account) return; const r = by.get(account) ?? { id: NOTICE + 'intesa', at: s.at, bank: 'intesa' as const, account, whole: false, rows: [] }; r.rows.push({ k, date: n.date, cents: n.cents, title: n.shop, booked: false, account }); by.set(account, r); }); return [...by.values()];
}
