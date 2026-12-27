import Dexie, { type EntityTable } from 'dexie';
import { CATALOG, type Asset } from './catalog';
import { parseFeed, type Feed } from './feed';

/** Unico punto dell'app che scarica informazioni pubbliche. Puo' chiedere solo voci dell'elenco pubblico: nessun parametro proviene dai dati dell'utente, tranne la sua chiave. */
export const HOST = 'https://www.alphavantage.co';
export const DAILY = 25;
export interface Series { id: string; sym: string; same: boolean; cur: 'EUR' | 'USD'; at: string; d: string[]; c: number[]; last: number; lastDate: string }
export interface Article { t: string; u: string; s: string; d: string; score: number; tag: string | null }
export interface News { id: string; at: string; list: Article[] }
export interface Log { day: string; n: number }
export interface Skip { sym: string; at: string }
/** Pochi numeri di bilancio di un'azienda dell'elenco pubblico, dalla stessa fonte dei prezzi. */
export interface Facts { id: string; at: string; margin: number | null; roe: number | null; growth: number | null; pe: number | null; fpe: number | null; quarter: string | null }
export interface State { key: string; value: unknown }
/** Archivio separato: contiene solo dati pubblici, fuori dal backup e dai controlli sui dati dell'utente. */
export class MarketDB extends Dexie {
  series!: EntityTable<Series, 'id'>; news!: EntityTable<News, 'id'>; log!: EntityTable<Log, 'day'>; skip!: EntityTable<Skip, 'sym'>; facts!: EntityTable<Facts, 'id'>; state!: EntityTable<State, 'key'>;
  constructor(name = 'finanze-mercato') { super(name); this.version(1).stores({ series: 'id', news: 'id', log: 'day', skip: 'sym', state: 'key' }); this.version(2).stores({ facts: 'id' }); }
}
export type Fail = 'limite' | 'chiave' | 'simbolo' | 'rete' | 'formato' | 'premium';
export class MarketError extends Error { constructor(public kind: Fail) { super(kind); } }
type Fn = 'TIME_SERIES_WEEKLY_ADJUSTED' | 'NEWS_SENTIMENT' | 'FX_WEEKLY' | 'OVERVIEW';
const SYMBOLS = new Set(CATALOG.flatMap((a) => a.syms.map((s) => s.s))), TICKERS = new Set(CATALOG.map((a) => a.news).filter(Boolean));
export function address(fn: Fn, what: string, key: string): string {
  if (!/^[A-Za-z0-9]{8,32}$/.test(key) || !(fn === 'FX_WEEKLY' ? what === 'EURUSD' : fn === 'NEWS_SENTIMENT' || fn === 'OVERVIEW' ? TICKERS.has(what) : SYMBOLS.has(what))) throw new MarketError('chiave');
  return `${HOST}/query?${new URLSearchParams({ function: fn, ...(fn === 'FX_WEEKLY' ? { from_symbol: 'EUR', to_symbol: 'USD' } : fn === 'NEWS_SENTIMENT' ? { tickers: what, limit: '50' } : { symbol: what }), apikey: key })}`;
}
type Json = Record<string, unknown>;
async function ask(fn: Fn, what: string, key: string): Promise<Json> {
  let r: Response; const url = address(fn, what, key); try { r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: AbortSignal.timeout(20000) }); } catch { throw new MarketError('rete'); }
  if (!r.ok) throw new MarketError(r.status === 429 ? 'limite' : 'rete'); let j: Json; try { j = await r.json(); } catch { throw new MarketError('formato'); } return check(j);
}
/** Il servizio segnala limiti ed errori con risposta 200 e un testo. */
export function check(j: Json): Json {
  if (typeof j !== 'object' || !j) throw new MarketError('formato'); if (typeof j['Error Message'] === 'string') throw new MarketError(/apikey|api key/i.test(j['Error Message'] as string) && !/symbol|api call/i.test(j['Error Message'] as string) ? 'chiave' : 'simbolo');
  const t = [j.Information, j.Note].find((x) => typeof x === 'string') as string | undefined; if (t) throw new MarketError(/demo/i.test(t) ? 'chiave' : /per day|rate limit|per second|per minute|frequency|spread/i.test(t) ? 'limite' : /premium/i.test(t) ? 'premium' : /invalid|key/i.test(t) ? 'chiave' : 'limite'); return j;
}
const YEARS = 10;
export function parseWeekly(j: Json): { d: string[]; c: number[]; last: number; lastDate: string } {
  const k = Object.keys(j).find((x) => /weekly/i.test(x) && /time series/i.test(x)); const s = k && (j[k] as Record<string, Record<string, string>>); if (!s) throw new MarketError('formato');
  const rows = Object.entries(s).map(([d, v]) => ({ d, a: Number(v['5. adjusted close'] ?? v['4. close']), r: Number(v['4. close']) })).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.d) && x.a > 0 && x.r > 0).sort((a, b) => a.d.localeCompare(b.d)).slice(-52 * YEARS); if (!rows.length) throw new MarketError('simbolo');
  return { d: rows.map((x) => x.d), c: rows.map((x) => x.a), last: rows.at(-1)!.r, lastDate: rows.at(-1)!.d };
}
/** Eventi societari riconosciuti dal titolo inglese dell'articolo: un indizio, da verificare. */
export const tagOf = (t: string): string | null => /class action|lawsuit|sued|securities fraud|investigation|shareholder alert/i.test(t) ? 'causa legale' : /offering|dilut|convertible notes/i.test(t) ? 'nuove azioni o debito' : /acqui(re|sition)|merger|takeover|to buy /i.test(t) ? 'acquisizione' : /earnings|results|revenue|guidance|quarter/i.test(t) ? 'risultati e previsioni' : /fda|approv(al|es|ed)|recall/i.test(t) ? 'autorità sanitarie' : /contract|order|agreement|sells|sale of/i.test(t) ? 'contratto o vendita' : /ceo|cfo|resign|steps down/i.test(t) ? 'vertici' : /upgrade|downgrade|price target/i.test(t) ? 'giudizio analisti' : null;
export function parseNews(j: Json, ticker: string): Article[] {
  if (!Array.isArray(j.feed)) throw new MarketError('formato'); const out: Article[] = [];
  for (const x of j.feed as Json[]) { const m = Array.isArray(x.ticker_sentiment) ? (x.ticker_sentiment as Json[]).find((k) => k.ticker === ticker) : undefined; const day = /^(\d{4})(\d{2})(\d{2})T/.exec(String(x.time_published)); const score = Number(m?.ticker_sentiment_score), rel = Number(m?.relevance_score); if (!m || !day || typeof x.title !== 'string' || !Number.isFinite(score) || !(rel >= 0.3)) continue; const u = String(x.url ?? ''); out.push({ t: x.title.slice(0, 220), u: /^https:\/\//.test(u) ? u : '', s: String(x.source ?? '').slice(0, 60), d: `${day[1]}-${day[2]}-${day[3]}`, score, tag: tagOf(x.title) }); }
  const seen = new Set<string>(); return out.sort((a, b) => b.d.localeCompare(a.d)).filter((x) => { const k = x.t.toLowerCase().replace(/[^a-z]+/g, ' ').slice(0, 40); return !seen.has(k) && !!seen.add(k); }).slice(0, 12);
}
const figure = (v: unknown) => (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : null);
/** Un'azienda che la fonte non conosce risponde con un oggetto vuoto. */
export function parseFacts(j: Json, id: string, at: string): Facts {
  if (typeof j.Symbol !== 'string') throw new MarketError('simbolo'); return { id, at, margin: figure(j.ProfitMargin), roe: figure(j.ReturnOnEquityTTM), growth: figure(j.QuarterlyRevenueGrowthYOY), pe: figure(j.PERatio), fpe: figure(j.ForwardPE), quarter: /^\d{4}-\d{2}-\d{2}$/.test(String(j.LatestQuarter)) ? String(j.LatestQuarter) : null };
}
/** Ogni quanti giorni si aggiorna ogni voce. Con questo elenco servono in media meno di 25 richieste al giorno: lo controlla una prova. */
export const AGE = { price: 8, news: 28, facts: 60, fx: 3 };
export const perDay = () => { const n = CATALOG.filter((a) => a.news).length; const miss = CATALOG.filter((a) => a.syms.length > 1).length; return CATALOG.length / AGE.price + n / AGE.news + n / AGE.facts + 1 / AGE.fx + miss / 30; };
export interface Progress { left: number; stop: Fail | null; done: number }
const day = () => new Date().toISOString().slice(0, 10); const age = (iso?: string) => (iso ? (Date.now() - Date.parse(iso)) / 86400000 : Infinity);
/** Cosa manca, dal piu' vecchio. L'ordine dipende solo dall'elenco pubblico e dall'eta' dei dati. */
export async function todo(m: MarketDB): Promise<{ kind: 'fx' | 'price' | 'news' | 'facts'; a?: Asset }[]> {
  const s = new Map((await m.series.toArray()).map((x) => [x.id, x])), n = new Map((await m.news.toArray()).map((x) => [x.id, x])); const fx = s.get('EURUSD');
  const p = CATALOG.filter((a) => age(s.get(a.id)?.at) >= AGE.price).sort((a, b) => (s.get(a.id)?.at ?? '').localeCompare(s.get(b.id)?.at ?? '')).map((a) => ({ kind: 'price' as const, a })); const w = CATALOG.filter((a) => a.news && s.has(a.id) && age(n.get(a.id)?.at) >= AGE.news).sort((a, b) => (n.get(a.id)?.at ?? '').localeCompare(n.get(b.id)?.at ?? '')).map((a) => ({ kind: 'news' as const, a }));
  // Quattro prezzi ogni notizia: i segnali vengono prima, ma le notizie non aspettano la fine dell'elenco.
  // I bilanci cambiano ogni tre mesi: bastano ogni due.
  const b = new Map((await m.facts.toArray()).map((x) => [x.id, x])); const f = CATALOG.filter((a) => a.news && s.has(a.id) && age(b.get(a.id)?.at) >= AGE.facts).sort((x, y) => (b.get(x.id)?.at ?? '').localeCompare(b.get(y.id)?.at ?? '')).map((a) => ({ kind: 'facts' as const, a }));
  const mix: { kind: 'price' | 'news' | 'facts'; a: Asset }[] = []; while (p.length || w.length || f.length) mix.push(...p.splice(0, 4), ...f.splice(0, 1), ...w.splice(0, 1)); return [...(age(fx?.at) >= AGE.fx ? [{ kind: 'fx' as const }] : []), ...mix];
}
/** File unico delle notizie, sullo stesso indirizzo dell'app: la richiesta non contiene nulla e non passa da altri siti. */
export async function news(m: MarketDB, force = false): Promise<Feed | null> {
  const old = (await m.state.get('notizie'))?.value as { got: string; feed: Feed } | undefined; if (!force && old && age(old.got) < 3 / 24) return old.feed;
  try { const r = await fetch('./radar.json', { cache: 'no-store', signal: AbortSignal.timeout(20000) }); if (!r.ok) throw 0; const feed = parseFeed(await r.json()); await m.state.put({ key: 'notizie', value: { got: new Date().toISOString(), feed } }); return feed; } catch { return old?.feed ?? null; }
}
let running = false;
export async function update(m: MarketDB, key: string, tell: (p: Progress) => void, pause = 1500): Promise<Progress> {
  const p: Progress = { left: 0, stop: null, done: 0 }; if (running) return p; running = true;
  try {
    const used = (await m.log.get(day()))?.n ?? 0; let room = DAILY - used; const list = await todo(m); p.left = list.length; const premium = new Set<string>();
    for (const job of list) {
      if (room <= 0) { p.stop = 'limite'; break; } if (premium.has(job.kind)) { p.left--; continue; } const bad = new Set((await m.skip.toArray()).filter((x) => age(x.at) < 30).map((x) => x.sym)); const at = new Date().toISOString();
      const pay = async () => { room--; await m.log.put({ day: day(), n: DAILY - room }); }; let ok = false;
      const syms = job.kind === 'price' ? job.a!.syms.filter((s) => !bad.has(s.s)) : [null];
      for (const s of syms) { if (room <= 0) break; if (p.done || ok) await new Promise((r) => setTimeout(r, pause)); await pay();
        try { if (job.kind === 'fx') { const w = parseWeekly(await ask('FX_WEEKLY', 'EURUSD', key)); await m.series.put({ id: 'EURUSD', sym: 'EURUSD', same: true, cur: 'USD', at, ...w }); } else if (job.kind === 'facts') { await m.facts.put(parseFacts(await ask('OVERVIEW', job.a!.news!, key), job.a!.id, at)); } else if (job.kind === 'news') { await m.news.put({ id: job.a!.id, at, list: parseNews(await ask('NEWS_SENTIMENT', job.a!.news!, key), job.a!.news!) }); } else { const w = parseWeekly(await ask('TIME_SERIES_WEEKLY_ADJUSTED', s!.s, key)); await m.series.put({ id: job.a!.id, sym: s!.s, same: s!.same, cur: s!.cur, at, ...w }); } ok = true; break; }
        catch (e) { const k = e instanceof MarketError ? e.kind : 'formato'; p.done++; if (k === 'simbolo' && s) { await m.skip.put({ sym: s.s, at }); continue; } if (k === 'simbolo' && job.kind === 'facts') { await m.facts.put({ id: job.a!.id, at, margin: null, roe: null, growth: null, pe: null, fpe: null, quarter: null }); break; } if (k === 'premium') { premium.add(job.kind); break; } if (k === 'formato' || k === 'simbolo') break; p.stop = k; break; } }
      if (p.stop) break; if (ok) p.done++; p.left--; tell({ ...p });
    }
    if (p.stop === 'limite') await m.log.put({ day: day(), n: DAILY }); await m.state.put({ key: 'ultimo', value: { at: new Date().toISOString(), stop: p.stop, left: p.left } }); tell({ ...p }); return p;
  } finally { running = false; }
}
