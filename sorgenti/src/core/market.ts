import Dexie, { type EntityTable } from 'dexie';
import { isCandle, type Candle } from './candles';
import { signal } from './quant';
import { CATALOG, type Asset } from './catalog';
import { parseFeed, type Feed } from './feed';

/** Unico punto dell'app che scarica informazioni pubbliche. Puo' chiedere solo voci dell'elenco pubblico: nessun parametro proviene dai dati dell'utente, tranne la sua chiave. */
export const HOST = 'https://www.alphavantage.co';
export const DAILY = 25;
export interface Series { id: string; sym: string; same: boolean; cur: 'EUR' | 'USD'; at: string; d: string[]; c: number[]; last: number; lastDate: string; /** Ultime 60 candele settimanali, solo per le aziende. */ k?: Candle[] }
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
export type Fail = 'limite' | 'raffica' | 'chiave' | 'simbolo' | 'rete' | 'formato' | 'premium';
export class MarketError extends Error { constructor(public kind: Fail, public said = '') { super(kind); } }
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
/**
 * Il servizio segnala limiti ed errori con risposta 200 e un testo. Solo "our standard API rate limit is 25 requests per day" vuol dire giornata finita:
 * l'avviso di richieste troppo vicine cita anch'esso i 25 al giorno, e "Invalid inputs" riguarda la singola voce. Un testo sconosciuto non ferma nulla.
 */
export function check(j: Json): Json {
  if (typeof j !== 'object' || !j) throw new MarketError('formato'); const said = (t: string) => t.replace(/(key as |apikey=)\S+/gi, '$1…').slice(0, 200);
  const e = j['Error Message']; if (typeof e === 'string') throw new MarketError(/apikey|api key/i.test(e) && !/symbol|api call/i.test(e) ? 'chiave' : 'simbolo', said(e));
  const t = [j.Information, j.Note].find((x) => typeof x === 'string') as string | undefined; if (t === undefined) return j;
  throw new MarketError(/\bdemo\b/i.test(t) ? 'chiave' : /spreading out|sparingly|burst|per second|per minute|call frequency/i.test(t) && !/rate limit is \d+ requests per day/i.test(t) ? 'raffica' : /per day|daily/i.test(t) ? 'limite' : /invalid inputs?|no articles/i.test(t) ? 'simbolo' : /(invalid|missing).{0,30}(api ?key)|(api ?key).{0,30}(invalid|missing)/i.test(t) ? 'chiave' : /premium/i.test(t) ? 'premium' : 'formato', said(t));
}
const YEARS = 10;
export function parseWeekly(j: Json): { d: string[]; c: number[]; last: number; lastDate: string; k: Candle[] } {
  const k = Object.keys(j).find((x) => /weekly/i.test(x) && /time series/i.test(x)); const s = k && (j[k] as Record<string, Record<string, string>>); if (!s) throw new MarketError('formato');
  const rows = Object.entries(s).map(([d, v]) => ({ d, a: Number(v['5. adjusted close'] ?? v['4. close']), r: Number(v['4. close']), o: Number(v['1. open']), h: Number(v['2. high']), l: Number(v['3. low']) })).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.d) && x.a > 0 && x.r > 0).sort((a, b) => a.d.localeCompare(b.d)).slice(-52 * YEARS); if (!rows.length) throw new MarketError('simbolo');
  return { d: rows.map((x) => x.d), c: rows.map((x) => x.a), last: rows.at(-1)!.r, lastDate: rows.at(-1)!.d, k: rows.slice(-60).map((x): Candle => { const f = x.a / x.r; const g = (v: number) => Number((v * f).toPrecision(7)); return [x.d, g(x.r), g(x.o), g(x.h), g(x.l)]; }).filter(isCandle) };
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
export interface Progress { left: number; stop: Fail | null; done: number; /** Nomi letti in questa apertura. */ names: string[] }
/** Quanto aspettare dopo che il servizio dice basta. */
const REST = 4 * 3600000;
/** Giorno del telefono: le letture di oggi non superano mai DAILY, qualunque cosa risponda il servizio. */
export const day = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }; const age = (iso?: string) => (iso ? (Date.now() - Date.parse(iso)) / 86400000 : Infinity);
/** Cosa manca, dal piu' vecchio. L'ordine dipende solo dall'elenco pubblico e dall'eta' dei dati. */
export async function todo(m: MarketDB): Promise<{ kind: 'fx' | 'price' | 'news' | 'facts'; a?: Asset }[]> {
  const s = new Map((await m.series.toArray()).map((x) => [x.id, x])), n = new Map((await m.news.toArray()).map((x) => [x.id, x])); const fx = s.get('EURUSD');
  /** Le aziende lette prima della 0.30 non hanno le candele: si rileggono subito dopo quelle mai lette. */
  const bare = (a: Asset) => !!a.news && !s.get(a.id)?.k; const p = CATALOG.filter((a) => age(s.get(a.id)?.at) >= AGE.price || bare(a)).sort((a, b) => (s.get(a.id)?.at ?? '').localeCompare(s.get(b.id)?.at ?? '')).map((a) => ({ kind: 'price' as const, a })); const w = CATALOG.filter((a) => a.news && s.has(a.id) && age(n.get(a.id)?.at) >= AGE.news).sort((a, b) => (n.get(a.id)?.at ?? '').localeCompare(n.get(b.id)?.at ?? '')).map((a) => ({ kind: 'news' as const, a }));
  // Prezzi e bilanci insieme: un'azienda si puo' valutare solo con tutti e due. I bilanci cambiano ogni tre mesi: bastano ogni due.
  const b = new Map((await m.facts.toArray()).map((x) => [x.id, x])); const f = CATALOG.filter((a) => a.news && s.has(a.id) && age(b.get(a.id)?.at) >= AGE.facts).sort((x, y) => (b.get(x.id)?.at ?? '').localeCompare(b.get(y.id)?.at ?? '')).map((a) => ({ kind: 'facts' as const, a }));
  // Primo esame con il solo prezzo: prima quelli mai letti. Poi i bilanci di chi sale, e per ultimi quelli di chi scende, che verrebbe scartato comunque.
  const call = new Map([...s.values()].map((x) => [x.id, signal(x.c)?.call])); const falls = f.filter((x) => call.get(x.a.id) === 'vendi'); const good = f.filter((x) => call.get(x.a.id) === 'compra'); const mid = f.filter((x) => !falls.includes(x) && !good.includes(x)); f.splice(0, f.length, ...good, ...mid);
  const mix: { kind: 'price' | 'news' | 'facts'; a: Asset }[] = [...p.filter((x) => !s.has(x.a.id)), ...p.filter((x) => s.has(x.a.id) && bare(x.a))]; p.splice(0, p.length, ...p.filter((x) => s.has(x.a.id) && !bare(x.a))); while (p.length || w.length || f.length) mix.push(...p.splice(0, 2), ...f.splice(0, 2), ...w.splice(0, 1)); mix.push(...falls); return [...(age(fx?.at) >= AGE.fx ? [{ kind: 'fx' as const }] : []), ...mix];
}
/** File unico delle notizie, sullo stesso indirizzo dell'app: la richiesta non contiene nulla e non passa da altri siti. */
export async function news(m: MarketDB, force = false): Promise<Feed | null> {
  const old = (await m.state.get('notizie'))?.value as { got: string; feed: Feed } | undefined; if (!force && old && age(old.got) < 3 / 24) return old.feed;
  try { const r = await fetch('./radar.json', { cache: 'no-store', signal: AbortSignal.timeout(20000) }); if (!r.ok) throw 0; const feed = parseFeed(await r.json()); await m.state.put({ key: 'notizie', value: { got: new Date().toISOString(), feed } }); return feed; } catch { return old?.feed ?? null; }
}
let running = false;
/** A ogni apertura usa le letture rimaste nella giornata; se chiudi prima, riprende da li'. `by`: 'tocco' riprova anche durante l'attesa dopo un rifiuto. */
export async function update(m: MarketDB, key: string, tell: (p: Progress) => void, by: 'solo' | 'tocco' = 'solo', pause = 2000): Promise<Progress> {
  const p: Progress = { left: 0, stop: null, done: 0, names: [] }; if (running) return p; running = true; const wait = (ms: number) => new Promise((r) => setTimeout(r, pause ? ms : 0)); let said = '';
  try {
    // Due freni distinti. Il conto del giorno non si azzera mai prima di domani. Se il servizio rifiuta prima, perche' la sua giornata non finisce a mezzanotte italiana, si aspetta quattro ore senza toccare il conto.
    const block = (await m.state.get('blocco'))?.value as string | undefined; const shut = !!block && Date.parse(block) > Date.now() && Date.parse(block) - Date.now() <= REST; const start = day(); let used = (await m.log.get(start))?.n ?? 0;
    const list = await todo(m); p.left = list.length; if (shut && by === 'solo') { p.stop = 'limite'; return p; } let room = Math.max(0, DAILY - used); const count = async (n: number) => { room -= n; used += n; await m.log.put({ day: start, n: used }); }; let odd = 0; let sent = 0; const premium = new Set<string>(); const later = new Map(Object.entries(((await m.state.get('rimandate'))?.value as Record<string, string> | undefined) ?? {}).filter(([, at]) => age(at) < 3));
    for (const job of list) {
      const id = job.kind + ':' + (job.a?.id ?? ''); if (premium.has(job.kind) || later.has(id)) { p.left--; continue; } if (room <= 0) { p.stop = 'limite'; break; } const bad = new Set((await m.skip.toArray()).filter((x) => age(x.at) < 30).map((x) => x.sym)); const at = new Date().toISOString(); let ok = false;
      const syms = job.kind === 'price' ? job.a!.syms.filter((s) => !bad.has(s.s)) : [null]; if (!syms.length) { p.left--; continue; }
      for (const s of syms) {
        let fail: Fail | null = null;
        for (let go = 0; go < 3; go++) {
          if (room <= 0) { fail = 'limite'; break; } if (sent) await wait(go ? 8000 * go : pause); sent++; fail = null; await count(1);
          try { if (job.kind === 'fx') { const w = parseWeekly(await ask('FX_WEEKLY', 'EURUSD', key)); await m.series.put({ id: 'EURUSD', sym: 'EURUSD', same: true, cur: 'USD', at, ...w }); } else if (job.kind === 'facts') { await m.facts.put(parseFacts(await ask('OVERVIEW', job.a!.news!, key), job.a!.id, at)); } else if (job.kind === 'news') { await m.news.put({ id: job.a!.id, at, list: parseNews(await ask('NEWS_SENTIMENT', job.a!.news!, key), job.a!.news!) }); } else { const w = parseWeekly(await ask('TIME_SERIES_WEEKLY_ADJUSTED', s!.s, key)); await m.series.put({ id: job.a!.id, sym: s!.s, same: s!.same, cur: s!.cur, at, ...w }); } }
          catch (e) { fail = e instanceof MarketError ? e.kind : 'formato'; if (e instanceof MarketError && e.said) said = e.said; }
          if (fail === 'rete') await count(-1); else if (fail !== 'raffica') break;
        }
        if (!fail) { ok = true; if (block) await m.state.delete('blocco'); break; }
        if (fail === 'simbolo' && s) { await m.skip.put({ sym: s.s, at }); continue; } if (fail === 'simbolo' && job.kind === 'facts') { await m.facts.put({ id: job.a!.id, at, margin: null, roe: null, growth: null, pe: null, fpe: null, quarter: null }); break; } if (fail === 'simbolo' && job.kind === 'news') { await m.news.put({ id: job.a!.id, at, list: [] }); break; }
        if (fail === 'premium') { premium.add(job.kind); break; } if (fail === 'formato' || fail === 'simbolo') { later.set(id, at); if (++odd >= 3) p.stop = 'formato'; break; } p.stop = fail; break;
      }
      if (p.stop) break; if (ok) { p.done++; const n = job.a?.name ?? 'Cambio euro-dollaro'; if (!p.names.includes(n)) p.names.push(n); } p.left--; tell({ ...p, names: [...p.names] });
    }
    if (p.stop === 'limite' && used < DAILY) { await m.state.put({ key: 'blocco', value: new Date(Date.now() + REST).toISOString() }); }
    await m.state.put({ key: 'rimandate', value: Object.fromEntries(later) }); const last = (await m.state.get('ultimo'))?.value as { names?: string[]; ok?: string } | undefined; await m.state.put({ key: 'ultimo', value: { at: new Date().toISOString(), stop: p.stop, left: p.left, said: p.stop ? said : '', names: p.names.length ? p.names : (last?.names ?? []), ok: p.names.length ? new Date().toISOString() : last?.ok } }); tell({ ...p }); return p;
  } finally { running = false; }
}
