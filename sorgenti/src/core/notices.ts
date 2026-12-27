import type { Reading } from './readings';

/** Un pagamento letto da una notifica di Intesa. `stamp`: giorno e, se c'e', ora: distingue due spese uguali e riconosce quelle gia' caricate. */
export interface Notice { date: string; stamp: string; cents: number; shop: string; card: string; /** "Hai ancora a disposizione": compare solo sulle prepagate ed e' il saldo della banca in quel momento. */ left?: number }
/** Testo vero, da due avvisi reali: "Hai pagato 9,90 € con la carta *1234 il 24.12 alle ore 16:56 da NOME 12, CITTA. Hai ancora a disposizione 50,00€." L'anno non c'e'. */
const PAID = /hai pagato\s+(\d{1,3}(?:\.\d{3})+|\d+),(\d{2})\s*(?:€|EUR)\s+con la(?:\s+tua)?\s+carta\s+[*•x]*\s*(\d{4})\s+il\s+(\d{1,2})\.(\d{1,2})\s+alle\s+ore\s+(\d{1,2})[:.](\d{2})\s+da\s+([^,\n]{1,80}?)(?:\s*,[^\n]{0,100}?)?\s*\.?\s*(?=hai ancora a disposizione|hai pagato|\n|$)(?:hai ancora a disposizione\s+(\d{1,3}(?:\.\d{3})+|\d+),(\d{2})\s*(?:€|EUR))?/gi;
/** Forma riferita a voce, tenuta per sicurezza: "Hai effettuato un pagamento di 25,50 EUR presso NOME con la tua carta *1234." Gli altri testi si mostrano, non si indovinano. */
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
const big = (a: string, b: string) => Number(a.replace(/\./g, '')) * 100 + Number(b);
/** Giorno e ora sono dentro l'avviso; l'anno e' l'ultimo per cui quel giorno non cade dopo la data di riferimento. */
function dated(m: RegExpMatchArray, ref: string): { date: string; stamp: string } | null { for (const back of [0, 1]) { const w = whens(`${two(m[4])}/${two(m[5])}/${Number(ref.slice(0, 4)) - back} ${m[6]}:${m[7]}`)[0]; if (w && w.date <= ref) return w; } return null; }
export interface Parsed1 { list: Notice[]; undated: number; other: string[] }
/** Il file del comando: una data e il testo della notifica, ripetuti. La data vale per il testo che la segue. */
export function parseNotices(text: string, today: string): Parsed1 {
  const r: Parsed1 = { list: [], undated: 0, other: [] }; let end = 0; let rest = '';
  const all = [...[...text.matchAll(PAY)].map((m) => ({ m, own: false })), ...[...text.matchAll(PAID)].map((m) => ({ m, own: true }))].sort((a, b) => a.m.index! - b.m.index!);
  for (const { m, own } of all) {
    const before = text.slice(end, m.index!); rest += before + '\n'; end = m.index! + m[0].length; const ref = whens(before).at(-1); const cents = big(m[1], m[2]); if (!cents) continue; const w = own ? dated(m, ref?.date ?? today) : ref; if (!w || w.date > today) { r.undated++; continue; }
    r.list.push({ date: w.date, stamp: w.stamp, cents: -cents, shop: m[own ? 8 : 3].replace(/\s+/g, ' ').trim(), card: m[own ? 3 : 4], ...(own && m[9] ? { left: big(m[9], m[10]) } : {}) });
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
/** Saldo della prepagata scritto nell'ultimo avviso. Vale solo se e' piu' recente di quello che l'app ha gia'. */
export function noticeBalances<T extends { account: string; cents: number; date: string; at: string }>(balances: T[], s: NoticeStore | undefined, of: (card: string) => string | null, cards: string[]): (T | { account: string; cents: number; date: string; at: string })[] {
  const best = new Map<string, Notice>(); for (const n of s?.list ?? []) { const a = of(n.card); if (n.left === undefined || !a || !cards.includes(a)) continue; const b = best.get(a); if (!b || n.stamp >= b.stamp) best.set(a, n); }
  const out = [...balances] as (T | { account: string; cents: number; date: string; at: string })[]; for (const [account, n] of best) { const at = new Date(n.stamp.replace(' ', 'T')).toISOString(); const i = out.findIndex((b) => b.account === account); const cur = out[i]; if (cur && (cur.date > n.date || (cur.date === n.date && cur.at > at))) continue; const b = { account, cents: n.left!, date: n.date, at }; if (cur) out[i] = b; else out.push(b); } return out;
}
