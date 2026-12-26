import { assetFor, CATALOG, type Asset } from './catalog';
import type { Row } from './invest';
import type { Article, News, Series } from './market';
import { backtest, byWeek, scenarios, signal, type Call, type Range, type Signal, type Test } from './quant';

export interface Card { asset: Asset; s: Series; sig: Signal; test: Test | null; range: Range | null; news: Article[]; mood: number | null; call: Call; why: string[]; row: Row | null; price: number | null; now: number | null }
const p = (n: number) => `${n > 0 ? '+' : ''}${(n * 100).toFixed(0)}%`;
const qty = (r: Row) => Number(r.qty.replace(/\./g, '').replace(',', '.')) || 0;
export function moodOf(l: Article[], today: string): number | null { const r = l.filter((a) => (Date.parse(today) - Date.parse(a.d)) / 86400000 <= 30); return r.length >= 3 ? r.reduce((a, x) => a + x.score, 0) / r.length : null; }
/** Unisce regola di tendenza e notizie. Le notizie possono solo frenare un acquisto: da sole non fanno vendere ne' comprare. */
export function card(asset: Asset, s: Series, news: News | undefined, row: Row | null, fx: number | null, today: string): Card | null {
  const sig = signal(s.c); if (!sig) return null; const list = news?.list ?? []; const mood = moodOf(list, today); const legal = list.some((a) => a.tag === 'causa legale' && (Date.parse(today) - Date.parse(a.d)) / 86400000 <= 45); let call = sig.call; const why = [`Prezzo ${p(sig.trend)} rispetto alla media di 40 settimane, ultimo anno ${p(sig.mom)}.`];
  if (sig.hot) why.push('È già molto sopra la media: la regola non aggiunge.'); if (call === 'compra' && mood !== null && mood < -0.15) { call = 'tieni'; why.push('Le notizie recenti sono in prevalenza negative: niente acquisto.'); } if (legal) { why.push('Tra le notizie compare una causa legale: verificala.'); if (call === 'compra') call = 'tieni'; }
  if (!s.same) why.push(`Calcolato su un titolo simile (${s.sym}): il tuo può comportarsi in modo diverso.`);
  // Prezzo utilizzabile solo per lo stesso titolo e se somiglia a quello dell'ultimo screenshot: un simbolo sbagliato si vede subito.
  let price: number | null = s.same ? (s.cur === 'EUR' ? s.last : fx ? s.last / fx : null) : null; const q = row ? qty(row) : 0; if (price && row?.value && q) { const unit = row.value / q / 100; if (Math.abs(price / unit - 1) > 0.4) { price = null; why.push('Il prezzo scaricato è troppo lontano dal tuo: non lo uso per il valore.'); } }
  return { asset, s, sig, test: backtest(s.c), range: scenarios([{ w: 1, c: byWeek(s.d, s.c) }], 1000), news: list, mood, call, why, row, price, now: price && q ? Math.round(price * q * 100) : null };
}
export interface Radar { mine: Card[]; ideas: Card[]; unknown: Row[]; waiting: Row[]; all: Range | null; allCover: number; value: { cents: number; before: number; covered: number; date: string } | null; ready: number; total: number }
export function radar(rows: Row[], total: number, series: Series[], news: News[], today: string): Radar {
  const S = new Map(series.map((s) => [s.id, s])), N = new Map(news.map((n) => [n.id, n])); const fx = S.get('EURUSD')?.last ?? null; const held = rows.map((r) => ({ r, a: assetFor(r.name) })); const mine: Card[] = [], waiting: Row[] = [];
  for (const { r, a } of held) if (a) { const s = S.get(a.id); const c = s && card(a, s, N.get(a.id), r, fx, today); if (c) mine.push(c); else waiting.push(r); }
  const own = new Set(held.map((h) => h.a?.id)); const rank = (c: Card) => c.sig.mom / Math.max(0.05, c.sig.vol); const ideas = CATALOG.filter((a) => !own.has(a.id) && S.has(a.id)).map((a) => card(a, S.get(a.id)!, N.get(a.id), null, fx, today)).filter((c): c is Card => !!c && c.call === 'compra').sort((a, b) => rank(b) - rank(a)).slice(0, 5);
  const w = mine.filter((c) => c.row!.value); const cover = total ? w.reduce((a, c) => a + c.row!.value!, 0) / total : 0; const priced = mine.filter((c) => c.now !== null && c.row!.value !== null);
  return { mine: mine.sort((a, b) => ['vendi', 'compra', 'tieni'].indexOf(a.call) - ['vendi', 'compra', 'tieni'].indexOf(b.call) || b.row!.w - a.row!.w), ideas, unknown: held.filter((h) => !h.a).map((h) => h.r), waiting, all: cover >= 0.5 ? scenarios(w.map((c) => ({ w: c.row!.value!, c: byWeek(c.s.d, c.s.c) }))) : null, allCover: cover,
    value: priced.length ? { before: total, cents: total + priced.reduce((a, c) => a + c.now! - c.row!.value!, 0), covered: total ? priced.reduce((a, c) => a + c.row!.value!, 0) / total : 0, date: priced.map((c) => c.s.lastDate).sort()[0] } : null, ready: CATALOG.filter((a) => S.has(a.id)).length, total: CATALOG.length };
}
