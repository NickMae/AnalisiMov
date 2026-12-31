// Raccoglie notizie pubbliche da fonti ufficiali per l'elenco fisso del catalogo. Gira su GitHub, non conosce nessun utente e non riceve dati.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { PAGES, plain } from './pagine';
import { mentions, type Feed, type Item1, type Kind, type Source } from '../src/core/feed';
import { parseLong } from '../src/core/long';

const UA = 'AnalisiMov/1.0 (+https://github.com/NickMae/AnalisiMov)'; const KEEP = 60, MAX = 40; const out = process.argv[2] ?? 'radar.json'; const now = new Date();
interface Src { id: string; name: string; kind: Kind; url: string; own?: string; page?: string }
const co = (own: string, name: string, url: string): Src => ({ id: 'az-' + own, name: `${name}, sito ufficiale`, kind: 'azienda', url, own }); const au = (id: string, name: string, url: string): Src => ({ id, name, kind: 'autorita', url });
const LIST: Src[] = [
  { ...co('SNY', 'Sanofi', 'https://www.sanofi.com/en/media-room/press-releases'), page: 'sanofi' }, { ...co('QBTS', 'D-Wave', 'https://www.dwavequantum.com/company/newsroom/'), page: 'dwave' },
  co('IONQ', 'IonQ', 'https://investors.ionq.com/rss/pressrelease.aspx'), co('IBM', 'IBM', 'https://newsroom.ibm.com/announcements?pagetemplate=rss'), co('AAPL', 'Apple', 'https://www.apple.com/newsroom/rss-feed.rss'), co('MSFT', 'Microsoft', 'https://news.microsoft.com/source/feed/'), co('NVDA', 'Nvidia', 'https://nvidianews.nvidia.com/releases.xml'), co('GOOGL', 'Google', 'https://blog.google/rss/'), co('META', 'Meta', 'https://investor.atmeta.com/rss/pressrelease.aspx'),
  co('JNJ', 'Johnson & Johnson', 'https://www.investor.jnj.com/rss/pressrelease.aspx'), co('PFE', 'Pfizer', 'https://investors.pfizer.com/rss/pressrelease.aspx'), co('LMT', 'Lockheed Martin', 'https://news.lockheedmartin.com/news-releases?pagetemplate=rss'), co('V', 'Visa', 'https://investor.visa.com/rss/pressrelease.aspx'), co('KO', 'Coca-Cola', 'https://investors.coca-colacompany.com/news-events/press-releases/rss'),
  au('ema', 'EMA, Agenzia europea dei medicinali', 'https://www.ema.europa.eu/en/news.xml'), au('esma', 'ESMA, autorità europea dei mercati', 'https://www.esma.europa.eu/rss.xml'), au('bce', 'Banca centrale europea', 'https://www.ecb.europa.eu/rss/press.html'), au('ue', 'Commissione europea', 'https://ec.europa.eu/commission/presscorner/api/rss?language=en'),
  au('fda', 'FDA, autorità USA dei medicinali', 'https://www.fda.gov/about-fda/contact-fda/stay-informed/rss-feeds/press-releases/rss.xml'), au('sec', 'SEC, comunicati', 'https://www.sec.gov/news/pressreleases.rss'), au('difesa', 'Dipartimento della Difesa USA, contratti', 'https://www.defense.gov/DesktopModules/ArticleCS/RSS.ashx?ContentType=400&Site=945&max=10')];
// PR Newswire tolta il 31 dicembre 2026: le sue condizioni vietano di ripubblicare i contenuti senza consenso. Non rimetterla.
const BANNED = /^https:\/\/([a-z0-9-]+\.)*prnewswire\.com\//i;
LIST.sort((a, b) => a.name.localeCompare(b.name));
// Provate il 26 e 27 dicembre 2026: rifiutano la lettura automatica. Non si insiste e non si aggira il blocco.
const DENIED: Source[] = [['no-sec', 'SEC, documenti delle società (8-K)', 'autorita'], ['no-gnw', 'GlobeNewswire', 'comunicati'], ['no-rgti', 'Rigetti, sito per gli investitori', 'azienda']].map(([id, name, kind]) => ({ id, name, kind: kind as Kind, state: 'negato', code: 403, n: 0 }));

const tag = (x: string, n: string) => { const m = new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, 'i').exec(x); return m ? plain(m[1]) : ''; };
export function read(xml: string): { t: string; u: string; d: string; body: string }[] {
  return (xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi) ?? []).flatMap((x) => { const u = tag(x, 'link') || (/<link[^>]*rel="alternate"[^>]*href="([^"]+)"/i.exec(x) ?? /<link[^>]*href="([^"]+)"/i.exec(x))?.[1] || ''; const stamp = /<(?:pubDate|published|updated)[^>]*>[\s\S]{0,200}?datetime=(?:"|&quot;)([^"&]+)/i.exec(x)?.[1]; const when = Date.parse(stamp || tag(x, 'pubDate') || tag(x, 'published') || tag(x, 'updated') || tag(x, 'dc:date')); const t = tag(x, 'title'); return t && u && Number.isFinite(when) ? [{ t, u: u.replace(/^http:/, 'https:').replace(/&amp;/g, '&'), d: new Date(when).toISOString().slice(0, 10), body: tag(x, 'description') || tag(x, 'summary') }] : []; });
}
async function get(url: string): Promise<{ code: number; text: string }> { try { const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/rss+xml, application/atom+xml, application/xml, text/csv, */*' }, signal: AbortSignal.timeout(20000) }); return { code: r.status, text: r.ok ? await r.text() : '' }; } catch { return { code: 0, text: '' }; } }
const state = (code: number, n: number): Source['state'] => (code === 401 || code === 403 || code === 429 ? 'negato' : code !== 200 ? 'errore' : n ? 'ok' : 'vuota');
async function main() {
  let old: Feed | null = null; try { if (existsSync(out)) old = JSON.parse(readFileSync(out, 'utf8')); } catch { /* si riparte da zero */ }
  const items: Item1[] = []; const sources: Source[] = [];
  for (const s of LIST) { const r = await get(s.url); const l = (s.page ? PAGES[s.page](r.text) : read(r.text)).slice(0, MAX); for (const x of l) items.push({ t: x.t.slice(0, 240), u: x.u, s: s.id, d: x.d, a: s.own ? [s.own] : mentions(`${x.t} ${x.body}`) }); sources.push({ id: s.id, name: s.name, kind: s.kind, state: state(r.code, l.length), code: r.code, n: l.length }); }
  const fx = await get('https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A?startPeriod=' + 2012 + '-01-01&format=csvdata'); const rows = fx.text.split(/\r?\n/); const h = (rows[0] ?? '').split(','); const di = h.indexOf('TIME_PERIOD'), vi = h.indexOf('OBS_VALUE'); const recent = `${now.getUTCFullYear() - 3}-01-01`; const usd = di < 0 || vi < 0 ? [] : rows.slice(1).map((r) => r.split(',')).filter((r) => /^\d{4}-\d\d-\d\d$/.test(r[di]) && Number(r[vi]) > 0).map((r): [string, number] => [r[di], Number(r[vi])]).filter(([d], i, a) => d >= recent || !a[i + 1] || new Date(d).getUTCDay() === 5);
  sources.push({ id: 'cambi', name: 'BCE, cambio euro dollaro', kind: 'autorita', state: state(fx.code, usd.length), code: fx.code, n: usd.length }); sources.push(...DENIED);
  const sh = await get('https://raw.githubusercontent.com/datasets/s-and-p-500/main/data/data.csv'); const long = parseLong(sh.text) ?? old?.long; sources.push({ id: 'shiller', name: 'Prezzo del mercato americano, serie di Robert Shiller', kind: 'autorita', state: state(sh.code, long ? 1 : 0), code: sh.code, n: long ? 1 : 0 });
  if (!sources.some((s) => s.state === 'ok')) throw new Error('Nessuna fonte leggibile: tengo il file precedente'); const ids = new Set(sources.map((s) => s.id)); const min = new Date(now.getTime() - KEEP * 86400000).toISOString().slice(0, 10), max = now.toISOString().slice(0, 10); const all = new Map<string, Item1>();
  for (const x of [...items, ...(old?.items ?? [])]) if (!all.has(x.u) && x.d >= min && x.d <= max && ids.has(x.s) && /^https:\/\//.test(x.u) && !BANNED.test(x.u)) all.set(x.u, x);
  const f: Feed = { v: 1, at: now.toISOString(), sources, items: [...all.values()].sort((a, b) => b.d.localeCompare(a.d)).slice(0, 2500), usd: usd.length ? usd : old?.usd ?? [], ...(long ? { long } : {}) }; writeFileSync(out, JSON.stringify(f)); console.log(`${f.items.length} notizie, ${f.usd.length} cambi`); for (const s of sources) console.log(`${s.state.padEnd(7)} ${s.code} ${String(s.n).padStart(4)}  ${s.name}`);
}
if (process.argv[1]?.includes('fonti')) await main();
