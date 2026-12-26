import { useCallback, useEffect, useState } from 'react';
import { diffDays } from '../core/dates';
import { MarketDB, update, type News, type Progress, type Series } from '../core/market';
import { day, today } from '../core/money';
import { radar, type Card, type Radar } from '../core/radar';
import { saveSetting } from '../core/store';
import { Amt, Empty, pct, Sheet, type View } from './kit';
import type { Data } from './useData';

export interface Mkt { series: Series[]; news: News[]; used: number; stop: Progress['stop']; at: string | null; busy: boolean; left: number; run: () => void }
const db = new MarketDB();
/** Aggiorna da solo all'apertura e quando l'app torna in primo piano. Con l'app chiusa iOS non lo permette. */
export function useMarket(data: Data | null): Mkt {
  const key = data?.settings.get('chiave') as string | undefined; const [m, setM] = useState<Omit<Mkt, 'run' | 'busy' | 'left'>>({ series: [], news: [], used: 0, stop: null, at: null }); const [busy, setBusy] = useState(false); const [left, setLeft] = useState(0);
  const read = useCallback(async () => { const [series, news, log, st] = await Promise.all([db.series.toArray(), db.news.toArray(), db.log.get(new Date().toISOString().slice(0, 10)), db.state.get('ultimo')]); const u = st?.value as { at: string; stop: Progress['stop']; left: number } | undefined; setM({ series, news, used: log?.n ?? 0, stop: u?.stop ?? null, at: u?.at ?? null }); if (u) setLeft(u.left); }, []);
  const run = useCallback(async () => { if (!key || navigator.onLine === false) return; setBusy(true); try { await update(db, key, (p) => { setLeft(p.left); if (p.done % 5 === 0) void read(); }); } catch { /* lo stato resta quello precedente */ } setBusy(false); await read(); }, [key, read]);
  useEffect(() => { void read(); }, [read]);
  useEffect(() => { if (!key) return; void run(); const on = () => { if (document.visibilityState === 'visible') void run(); }; document.addEventListener('visibilitychange', on); return () => document.removeEventListener('visibilitychange', on); }, [key, run]);
  return { ...m, busy, left, run: () => void run() };
}
const TONE = { compra: 'ok', tieni: 'mid', vendi: 'low' } as const; const sign = (n: number) => { const r = Math.round(n * 100); return `${r > 0 ? '+' : ''}${pct(r || 0, 0)}`; };
export const radarOf = (d: Data, m: Mkt): Radar => radar(d.holdings.rows, d.holdings.total, m.series, m.news, today());
const STOP = { limite: 'Richieste gratuite di oggi finite: riprendo da solo domani.', chiave: 'La chiave non è valida: controllala.', rete: 'Non riesco a collegarmi: riprovo alla prossima apertura.', simbolo: '', formato: 'Una risposta non era leggibile.', premium: '' } as const;
export function Market({ db: own, data, refresh, m, go }: View & { m: Mkt; go: (t: string) => void }) {
  const [edit, setEdit] = useState(false); const key = data.settings.get('chiave') as string | undefined; const r = radarOf(data, m); const n = (c: Card['call']) => r.mine.filter((x) => x.call === c).length;
  if (!key) return <><h1>Segnali</h1><Empty title="Attiva i prezzi automatici"><p>Serve una chiave gratuita di Alpha Vantage, una volta sola. Poi l'app scarica da sola prezzi e notizie e dice cosa la regola venderebbe, terrebbe o comprerebbe.</p><button onClick={() => setEdit(true)}>Attiva</button></Empty>{edit && <KeySheet save={async (k) => { await saveSetting(own, 'chiave', k); setEdit(false); await refresh(); }} close={() => setEdit(false)} />}</>;
  return <><h1>Segnali</h1>
    <section className="hero"><h1>La regola oggi dice</h1><div className="tri" id="conteggi">{([['vendi', 'Vendi'], ['tieni', 'Tieni'], ['compra', 'Compra']] as const).map(([k, l]) => <div key={k}><small>{l}</small><strong>{n(k)}</strong></div>)}</div><p>{r.mine.length ? `Su ${r.mine.length} ${r.mine.length === 1 ? 'tuo titolo' : 'tuoi titoli'}. ` : ''}Regola «segui la tendenza», uguale per tutti: non è una previsione né una consulenza su misura.</p></section>
    <section className="card"><div className="row"><span>{m.busy ? 'Aggiornamento in corso' : 'Aggiornamento automatico'}<small>{r.ready} titoli su {r.total} scaricati{m.used ? `, ${m.used} richieste usate oggi su 25` : ''}</small></span></div>{!m.busy && m.stop && STOP[m.stop] && <p className="note" role="status">{STOP[m.stop]}</p>}{r.ready < r.total && !m.busy && !m.stop && <p className="note">Mancano alcuni titoli: li completo nei prossimi giorni.</p>}<button className="plain" onClick={() => setEdit(true)}>Chiave e privacy</button></section>
    {r.value && <section className="card" id="valore"><h2>I tuoi titoli ai prezzi di mercato</h2><div className="big"><Amt c={r.value.cents} /></div><p className={r.value.cents < r.value.before ? 'down' : 'up'}><Amt c={r.value.cents - r.value.before} sign /> rispetto all'ultimo screenshot</p><p className="note">Prezzi dal {day(r.value.date)}, disponibili per il {pct(r.value.covered * 100, 0)} del valore. Il resto è fermo allo screenshot. Stima: il patrimonio salvato non cambia.</p></section>}
    {r.all && <section className="card" id="scenario"><h2>Il tuo portafoglio tra un anno</h2><Bounds r={r.all} total={r.value?.cents ?? data.holdings.total} /><p className="note">Mille e più anni possibili, ricostruiti da {r.all.weeks} settimane vere e tenendo insieme i titoli. Ho tolto la crescita passata: misura il rischio, non promette guadagni.{r.allCover < 0.95 ? ` Copre il ${pct(r.allCover * 100, 0)} dei titoli.` : ''}</p></section>}
    {r.mine.map((c) => <One key={c.row!.name} c={c} />)}
    {r.waiting.length > 0 && <section className="card"><h2>In arrivo</h2><p>{r.waiting.map((x) => x.name).join(', ')}.</p></section>}
    {r.unknown.length > 0 && <section className="card"><h2>Non seguiti</h2><p>{r.unknown.map((x) => x.name).join(', ')}: non sono nell'elenco pubblico dell'app.</p></section>}
    {r.ideas.length > 0 && <><h2>Comprerebbe, e non li hai</h2><p className="note">I cinque con il miglior rapporto tra andamento e oscillazioni nell'elenco. Prima verifica in «Posso?» se te lo puoi permettere.</p>{r.ideas.map((c) => <One key={c.asset.id} c={c} />)}<button className="second" onClick={() => go('consigli')}>Vai a Consigli, Posso?</button></>}
    <p className="note">Compra: prezzo sopra la media di 40 settimane e ultimo anno positivo. Vendi: oltre il 2% sotto la media e anno negativo. Tieni: segnali discordi, prezzo già tirato o notizie contrarie. Prima di vendere considera le tasse sul guadagno.</p>
    {edit && <KeySheet old={key} save={async (k) => { await saveSetting(own, 'chiave', k); setEdit(false); await refresh(); m.run(); }} close={() => setEdit(false)} />}</>;
}
function Bounds({ r, total }: { r: NonNullable<Radar['all']>; total?: number }) {
  return <>{([['Caso cattivo', r.low], ['Caso centrale', r.mid], ['Caso buono', r.high]] as const).map(([l, v]) => <div className="row" key={l}><span>{l}{l !== 'Caso centrale' && <small>1 volta su 20 va {l === 'Caso cattivo' ? 'peggio' : 'meglio'}</small>}</span><strong className={v < -0.005 ? 'down' : v > 0.005 ? 'up' : ''}>{total ? <><Amt c={Math.round(total * (1 + v))} /> </> : ''}{sign(v)}</strong></div>)}<div className="row"><span>Rischio di perdere oltre il 20%</span><strong>{pct(r.bad * 100, 0)}</strong></div></>;
}
function One({ c }: { c: Card }) {
  const t = c.test; const old = diffDays(c.s.lastDate, today()) > 14; const better = t && t.rule > t.hold;
  return <section className="card" data-segnale={c.asset.id}><div className="tiphead"><h2>{c.row?.name ?? c.asset.name}</h2><span className={'mark word ' + TONE[c.call]} data-call>{c.call}</span></div>{c.why.map((w) => <p key={w}>{w}</p>)}{old && <p className="msg bad">Prezzo fermo al {day(c.s.lastDate)}.</p>}
    {t && <p><strong>Alla prova del passato.</strong> In {t.years.toFixed(0)} anni la regola avrebbe reso {sign(t.rule)} all'anno, tenere sempre {sign(t.hold)}. Perdita massima {pct(t.ruleDrop * 100, 0)} contro {pct(t.holdDrop * 100, 0)}. {better ? 'Qui avrebbe funzionato, senza contare le tasse.' : t.ruleDrop < t.holdDrop ? 'Avrebbe reso meno, con cadute più piccole.' : 'Qui non avrebbe aiutato: dalle poco peso.'}</p>}{!t && <p className="note">Meno di tre anni di prezzi: la regola non è verificabile su questo titolo.</p>}
    <details><summary>Scenari a un anno e numeri</summary>{c.range && <Bounds r={c.range} total={c.now ?? c.row?.value ?? undefined} />}<div className="row"><span>Oscillazione annua</span><strong>{pct(c.sig.vol * 100, 0)}</strong></div><div className="row"><span>Distanza dal massimo dell'anno</span><strong>{sign(-c.sig.down)}</strong></div>{c.price !== null && <div className="row"><span>Ultimo prezzo<small>{day(c.s.lastDate)}, {c.s.sym}</small></span><strong><Amt c={Math.round(c.price * 100)} /></strong></div>}</details>
    {c.news.length > 0 && <details><summary>Notizie: {c.news.length}{c.mood !== null ? `, tono ${c.mood > 0.15 ? 'positivo' : c.mood < -0.15 ? 'negativo' : 'neutro'}` : ''}</summary>{c.news.map((a) => <div className="row" key={a.t + a.d}><span>{a.u ? <a href={a.u} target="_blank" rel="noopener noreferrer">{a.t}</a> : a.t}<small>{day(a.d)}, {a.s}{a.tag ? `, ${a.tag}` : ''}</small></span></div>)}<p className="note">Tono e tipo sono assegnati da un automatismo: leggi l'articolo prima di decidere.</p></details>}</section>;
}
function KeySheet({ old, save, close }: { old?: string; save: (k: string | null) => Promise<void>; close: () => void }) {
  const [v, setV] = useState(''); const k = v.trim(); const ok = /^[A-Za-z0-9]{8,32}$/.test(k);
  return <Sheet title="Prezzi automatici" close={close}><ol className="steps"><li>In Safari apri alphavantage.co/support e tocca Get Free API Key</li><li>Scegli Investor, scrivi un'email e conferma</li><li>Copia la chiave e incollala qui</li></ol><label className="field">Chiave<input id="chiave" autoComplete="off" autoCapitalize="characters" value={v} placeholder={old ? 'già salvata' : ''} onChange={(e) => setV(e.target.value)} /></label>{k && !ok && <p className="msg bad">La chiave ha solo lettere e numeri.</p>}<button disabled={!ok} onClick={() => save(k)}>Salva e aggiorna</button>{old && <button className="plain" onClick={() => save(null)}>Disattiva i prezzi automatici</button>}
    <h3>Cosa esce dal telefono</h3><p>Solo la richiesta dei prezzi, uguale per chiunque: tutto l'elenco pubblico di titoli, mai i tuoi in particolare. Il fornitore vede la chiave, l'email con cui l'hai creata e l'indirizzo di rete. Quantità, importi, conti e nomi non escono mai.</p></Sheet>;
}
/** Riquadro per la Home. */
export function MarketHome({ data, m, go }: { data: Data; m: Mkt; go: (t: string) => void }) {
  if (!data.holdings.rows.length) return null; if (!data.settings.get('chiave')) return <section className="card tip"><h2>Prezzi e segnali automatici</h2><p>Vendi, tieni o compra, con prezzi e notizie scaricati da soli.</p><button className="second" onClick={() => go('mercato')}>Attiva</button></section>;
  const r = radarOf(data, m); const hot = r.mine.filter((c) => c.call !== 'tieni').slice(0, 4);
  return <section className="card tip" id="segnali"><h2>Segnali di oggi</h2>{r.mine.length ? <>{hot.map((c) => <div className="row" key={c.row!.name}><span>{c.row!.name}</span><span className={'mark word ' + TONE[c.call]}>{c.call}</span></div>)}<p className="note">{r.mine.filter((c) => c.call === 'tieni').length} da tenere{r.value ? <>. Titoli ai prezzi di mercato: <Amt c={r.value.cents} /></> : ''}.</p></> : <p>{m.busy ? 'Sto scaricando i prezzi…' : 'I primi segnali arrivano con i prossimi aggiornamenti.'}</p>}<button className="second" onClick={() => go('mercato')}>Vedi tutto</button></section>;
}
