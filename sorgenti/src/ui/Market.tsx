import { useCallback, useEffect, useState } from 'react';
import { diffDays } from '../core/dates';
import { MarketDB, news as readNews, update, type News, type Progress, type Series } from '../core/market';
import { day, today } from '../core/money';
import { assetFor, factsFor } from '../core/catalog';
import { hits, type Feed, type Hit } from '../core/feed';
import { radar, type Card, type Radar } from '../core/radar';
import { byPrice, trust } from '../core/verdict';
import { saveSetting } from '../core/store';
import { Amt, Empty, pct, Sheet, type View } from './kit';
import type { Data } from './useData';

export interface Mkt { feed: Feed | null; series: Series[]; news: News[]; used: number; stop: Progress['stop']; at: string | null; busy: boolean; left: number; run: () => void }
const db = new MarketDB();
/** Aggiorna da solo all'apertura e quando l'app torna in primo piano. Con l'app chiusa iOS non lo permette. */
export function useMarket(data: Data | null): Mkt {
  const key = data?.settings.get('chiave') as string | undefined; const [m, setM] = useState<Omit<Mkt, 'run' | 'busy' | 'left' | 'feed'>>({ series: [], news: [], used: 0, stop: null, at: null }); const [busy, setBusy] = useState(false); const [left, setLeft] = useState(0); const [feed, setFeed] = useState<Feed | null>(null); const live = !!data;
  const read = useCallback(async () => { const [series, news, log, st] = await Promise.all([db.series.toArray(), db.news.toArray(), db.log.get(new Date().toISOString().slice(0, 10)), db.state.get('ultimo')]); const u = st?.value as { at: string; stop: Progress['stop']; left: number } | undefined; setM({ series, news, used: log?.n ?? 0, stop: u?.stop ?? null, at: u?.at ?? null }); if (u) setLeft(u.left); }, []);
  const run = useCallback(async () => { if (!key || navigator.onLine === false) return; setBusy(true); try { await update(db, key, (p) => { setLeft(p.left); if (p.done % 5 === 0) void read(); }); } catch { /* lo stato resta quello precedente */ } setBusy(false); await read(); }, [key, read]);
  useEffect(() => { void read(); }, [read]);
  useEffect(() => { if (!live) return; const get = () => { if (document.visibilityState === 'visible') void readNews(db).then(setFeed); }; get(); document.addEventListener('visibilitychange', get); return () => document.removeEventListener('visibilitychange', get); }, [live]);
  useEffect(() => { if (!key) return; void run(); const on = () => { if (document.visibilityState === 'visible') void run(); }; document.addEventListener('visibilitychange', on); return () => document.removeEventListener('visibilitychange', on); }, [key, run]);
  return { ...m, feed, busy, left, run: () => void run() };
}
const sign = (n: number) => { const r = Math.round(n * 100); return `${r > 0 ? '+' : ''}${pct(r || 0, 0)}`; };
export const radarOf = (d: Data, m: Mkt): Radar => radar(d.holdings.rows, d.holdings.total, m.series, m.news, today());
const STOP = { limite: 'Richieste gratuite di oggi finite: riprendo da solo domani.', chiave: 'La chiave non è valida: controllala.', rete: 'Non riesco a collegarmi: riprovo alla prossima apertura.', simbolo: '', formato: 'Una risposta non era leggibile.', premium: '' } as const;
export function Market({ db: own, data, refresh, m, go }: View & { m: Mkt; go: (t: string) => void }) {
  const [edit, setEdit] = useState(false); const key = data.settings.get('chiave') as string | undefined; const r = radarOf(data, m);
  if (!key) return <><h1>Prezzi e notizie</h1><Reports data={data} feed={m.feed} /><Empty title="Attiva i prezzi automatici"><p>Serve una chiave gratuita di Alpha Vantage, una volta sola. Poi l'app scarica i prezzi da sola e ti dice cosa vendere, tenere o comprare.</p><button onClick={() => setEdit(true)}>Attiva</button></Empty>{edit && <KeySheet save={async (k) => { await saveSetting(own, 'chiave', k); setEdit(false); await refresh(); }} close={() => setEdit(false)} />}</>;
  return <><h1>Prezzi e notizie</h1>
    <button onClick={() => go('proposte')}>Cosa fare con i miei titoli</button>
    <section className="card"><div className="row"><span>{m.busy ? 'Aggiornamento in corso' : 'Aggiornamento automatico'}<small>{r.ready} titoli su {r.total} scaricati{m.used ? `, ${m.used} richieste usate oggi su 25` : ''}</small></span></div>{!m.busy && m.stop && STOP[m.stop] && <p className="note" role="status">{STOP[m.stop]}</p>}{r.ready < r.total && !m.busy && !m.stop && <p className="note">Mancano alcuni titoli: li completo nei prossimi giorni.</p>}<button className="plain" onClick={() => setEdit(true)}>Chiave e privacy</button></section>
    <Reports data={data} feed={m.feed} />
    {r.value && <section className="card" id="valore"><h2>I tuoi titoli ai prezzi di mercato</h2><div className="big"><Amt c={r.value.cents} /></div><p className={r.value.cents < r.value.before ? 'down' : 'up'}><Amt c={r.value.cents - r.value.before} sign /> rispetto all'ultimo screenshot</p><p className="note">Prezzi dal {day(r.value.date)}, disponibili per il {pct(r.value.covered * 100, 0)} del valore. Il resto è fermo allo screenshot. Stima: il patrimonio salvato non cambia.</p></section>}
    {r.all && <section className="card" id="scenario"><h2>Il tuo portafoglio tra un anno</h2><Bounds r={r.all} total={r.value?.cents ?? data.holdings.total} /><p className="note">Ho simulato più di mille anni possibili partendo da {r.all.weeks} settimane vere. Serve a capire quanto rischi, non quanto guadagnerai.{r.allCover < 0.95 ? ` Copre il ${pct(r.allCover * 100, 0)} dei titoli.` : ''}</p></section>}
    {r.waiting.length > 0 && <section className="card"><h2>In arrivo</h2><p>{r.waiting.map((x) => x.name).join(', ')}.</p></section>}
    {r.unknown.length > 0 && <section className="card"><h2>Non seguiti</h2><p>{r.unknown.map((x) => x.name).join(', ')}: non sono nell'elenco pubblico dell'app.</p></section>}
    {r.ideas.length > 0 && <><h2>Titoli che non hai e che stanno salendo</h2><p className="note">I cinque che salgono con meno scossoni, tra quelli che seguo. Non serve comprarli: prima controlla in «Posso?» se hai i soldi per farlo.</p>{r.ideas.map((c) => <Idea key={c.asset.id} c={c} />)}<button className="second" onClick={() => go('consigli')}>Vai a Consigli, Posso?</button></>}
    {edit && <KeySheet old={key} save={async (k) => { await saveSetting(own, 'chiave', k); setEdit(false); await refresh(); m.run(); }} close={() => setEdit(false)} />}</>;
}
export function Bounds({ r, total }: { r: NonNullable<Radar['all']>; total?: number }) {
  return <>{([['Se va male', r.low], ['Se va come al solito', r.mid], ['Se va bene', r.high]] as const).map(([l, v]) => <div className="row" key={l}><span>{l}{l !== 'Se va come al solito' && <small>1 volta su 20 va {l === 'Se va male' ? 'peggio' : 'meglio'}</small>}</span><strong className={v < -0.005 ? 'down' : v > 0.005 ? 'up' : ''}>{total ? <><Amt c={Math.round(total * (1 + v))} /> </> : ''}{sign(v)}</strong></div>)}<div className="row"><span>Probabilità di perdere più del 20%</span><strong>{pct(r.bad * 100, 0)}</strong></div></>;
}
function Idea({ c }: { c: Card }) {
  const v = byPrice(c), t = trust(c.test); return <section className="card vcard v-buy" data-segnale={c.asset.id}><div className="tiphead"><h2>{c.asset.name}</h2></div><p className="vhead">{v.head}</p><p>{v.why}</p>{!c.s.same && <p className="note">I prezzi sono quelli di {c.s.sym}, un fondo simile quotato in America.</p>}<details><summary>Quanto posso fidarmi?</summary><p>{t.text}</p>{c.range && <><h3>Tra un anno</h3><Bounds r={c.range} /></>}</details></section>;
}
function KeySheet({ old, save, close }: { old?: string; save: (k: string | null) => Promise<void>; close: () => void }) {
  const [v, setV] = useState(''); const k = v.trim(); const ok = /^[A-Za-z0-9]{8,32}$/.test(k);
  return <Sheet title="Prezzi automatici" close={close}><ol className="steps"><li>In Safari apri alphavantage.co/support e tocca Get Free API Key</li><li>Scegli Investor, scrivi un'email e conferma</li><li>Copia la chiave e incollala qui</li></ol><label className="field">Chiave<input id="chiave" autoComplete="off" autoCapitalize="characters" value={v} placeholder={old ? 'già salvata' : ''} onChange={(e) => setV(e.target.value)} /></label>{k && !ok && <p className="msg bad">La chiave ha solo lettere e numeri.</p>}<button disabled={!ok} onClick={() => save(k)}>Salva e aggiorna</button>{old && <button className="plain" onClick={() => save(null)}>Disattiva i prezzi automatici</button>}
    <h3>Cosa esce dal telefono</h3><p>Solo la richiesta dei prezzi, uguale per chiunque: tutto l'elenco pubblico di titoli, mai i tuoi in particolare. Il fornitore vede la chiave, l'email con cui l'hai creata e l'indirizzo di rete. Quantità, importi, conti e nomi non escono mai.</p></Sheet>;
}
export const hitsOf = (d: Data, f: Feed | null): Hit[] => (f ? hits(f, d.holdings.rows.map((r) => ({ name: r.name, id: assetFor(r.name)?.id ?? null, stock: r.stock })), today()) : []);
const ago = (at: string) => { const h = (Date.now() - Date.parse(at)) / 3600000; return h < 1 ? 'meno di un’ora fa' : h < 48 ? `${Math.round(h)} ore fa` : `${Math.round(h / 24)} giorni fa`; };
export const NewsRow = ({ h }: { h: Hit }) => <div className="news"><p><strong>{h.names.join(', ')}</strong> <small>{day(h.d)}, {h.topic}</small></p><a href={h.u} target="_blank" rel="noopener noreferrer" lang="en">{h.t}</a><small>Fonte: {h.source.name}.{h.law ? ' È un annuncio di uno studio legale che cerca clienti: non dimostra che la causa sia fondata.' : ''}</small></div>;
/** Notizie ufficiali trovate confrontando sul telefono un file uguale per tutti. */
function Reports({ data, feed }: { data: Data; feed: Feed | null }) {
  const l = hitsOf(data, feed); const main = l.filter((h) => h.topic !== 'altra comunicazione'), rest = l.filter((h) => h.topic === 'altra comunicazione'); const S = { ok: 'letta', negato: 'rifiuta la lettura automatica', errore: 'non raggiungibile', vuota: 'nessuna voce leggibile' }; const context = feed?.items.filter((x) => ['bce', 'sec', 'esma', 'ue'].includes(x.s)).slice(0, 6) ?? []; const stocks = data.holdings.rows.filter((r) => r.stock); const quiet = stocks.filter((r) => !l.some((h) => h.names.includes(r.name)));
  if (!feed) return <section className="card" id="notizie"><h2>Notizie ufficiali</h2><p>Non ho ancora potuto scaricarle: riprovo alla prossima apertura con la rete attiva.</p></section>;
  return <section className="card" id="notizie"><h2>Notizie ufficiali sui tuoi titoli</h2><p className="note">Raccolte {ago(feed.at)}, ultimi 45 giorni, titoli in inglese.{diffDays(feed.at.slice(0, 10), today()) > 3 ? ' La raccolta è ferma: potrebbero mancare novità.' : ''}</p>{main.slice(0, 8).map((h) => <NewsRow key={h.u} h={h} />)}{!l.length && <p>Nessuna notizia nelle fonti che posso leggere.</p>}{main.length + rest.length > Math.min(8, main.length) && <details><summary>Altre {main.length - Math.min(8, main.length) + rest.length}</summary>{[...main.slice(8), ...rest].slice(0, 30).map((h) => <NewsRow key={h.u} h={h} />)}</details>}
    {quiet.length > 0 && <p className="note">Niente su {quiet.map((r) => r.name).join(', ')}{quiet.some((r) => !factsFor(r.name)) ? '. I titoli fuori dall’elenco pubblico si trovano solo se una fonte li nomina' : ''}: non vuol dire che non sia successo nulla.</p>}
    {context.length > 0 && <details><summary>Contesto: autorità e banche centrali</summary>{context.map((x) => <div className="news" key={x.u}><a href={x.u} target="_blank" rel="noopener noreferrer" lang="en">{x.t}</a><small>{day(x.d)}, {feed.sources.find((s) => s.id === x.s)?.name}</small></div>)}</details>}
    <details><summary>Fonti lette: {feed.sources.filter((s) => s.state === 'ok').length} su {feed.sources.length}</summary>{feed.sources.map((s) => <div className="row" key={s.id}><span>{s.name}</span><small className={s.state === 'ok' ? '' : 'down'}>{S[s.state]}</small></div>)}<p className="note">Dove una fonte rifiuta non aggiro il blocco. L'elenco delle aziende seguite è pubblico e uguale per tutti: il confronto con i tuoi titoli avviene solo su questo iPhone.</p></details></section>;
}
