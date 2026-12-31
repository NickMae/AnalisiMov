import { useEffect } from 'react';
import { FIGURES, PATIENCE, type Candle } from '../core/candles';
import { CATALOG } from '../core/catalog';
import { day, today } from '../core/money';
import { advance, begin, closedWeeks, FEW, MONEY, result, SPAN, type Games, type Race } from '../core/paper';
import { saveSetting } from '../core/store';
import { Amt, pct, type View } from './kit';
import type { Mkt } from './Market';

type Which = 'btc' | 'azioni'; const p1 = (x: number) => (x > 0 ? '+' : '') + pct(x * 100, 1);
export const gamesOf = (data: View['data']): Games => (data.settings.get('gara') as Games | undefined) ?? { v: 1 };
export function pricesOf(m: Mkt, k: Which): Map<string, Candle[]> { if (k === 'btc') return new Map(m.feed?.btc?.length ? [['BTC', m.feed.btc]] : []); const firm = new Set(CATALOG.filter((a) => a.news).map((a) => a.id)); const t = today(); return new Map(m.series.filter((s) => firm.has(s.id) && s.k).map((s) => [s.id, closedWeeks(s.k!, t)] as [string, Candle[]]).filter(([, l]) => l.length >= SPAN.azioni)); }
const nameOf = (id: string) => (id === 'BTC' ? 'Bitcoin' : CATALOG.find((a) => a.id === id)?.name ?? id);
const Track = ({ t, v, max }: { t: string; v: number; max: number }) => { const w = Math.min(50, (Math.abs(v) / max) * 50); return <div className="duel"><span>{t}</span><span className="duelbar" aria-hidden="true"><i className={v < 0 ? 'neg' : 'pos'} style={{ width: `${w}%`, left: `${v < 0 ? 50 - w : 50}%` }} /></span><strong><Amt c={Math.round(MONEY * (1 + v))} /> <small>{p1(v)}</small></strong></div>; };
/** Risultati misurati con questo stesso codice sui prezzi passati, costi dello 0,2% a movimento, prima delle tasse. */
const PAST: Record<Which, { t: string; candle: string; rule: string; hold: string }[]> = { btc: [{ t: 'Aprile 2014 - 2020', candle: '+16%, calo 61%', rule: '+86%, calo 65%', hold: '+88%, calo 83%' }, { t: '2021 - 2026', candle: '+2%, calo 59%', rule: '+26%, calo 39%', hold: '+9%, calo 77%' }], azioni: [{ t: '476 aziende USA, 2013 - 2018', candle: '+5%, calo 8%', rule: '+5%, calo 11%', hold: '+13%, calo 14%' }] };

const need0 = (k: Which) => (k === 'btc' ? 1 : FEW);
function One({ db, data, refresh, m, k }: View & { m: Mkt; k: Which }) {
  const g = gamesOf(data), race = g[k]; const P = pricesOf(m, k); const n = SPAN[k], btc = k === 'btc'; const stamp = [...P].map(([id, l]) => id + (l.at(-1)?.[0] ?? '')).join(); const save = async (r: Race | undefined) => { await saveSetting(db, 'gara', { ...g, [k]: r }); await refresh(); };
  useEffect(() => { const next = race && advance(race, P, n); if (next) void save(next); }, [stamp, race?.start]); // eslint-disable-line react-hooks/exhaustive-deps
  const ready = !race && P.size >= need0(k) ? begin(P, n, today()) : null; const title = btc ? 'Bitcoin' : 'Azioni'; const need = need0(k); const r = race && result(race); const last = race?.moves.filter((x) => x.who === 'candele').at(-1); const max = r ? Math.max(0.05, Math.abs(r.candle), Math.abs(r.rule), Math.abs(r.hold)) : 1; const best = r ? Math.max(r.candle, r.rule, r.hold) : 0;
  return <section className="card" id={'gara-' + k}><h2>{title}</h2>
    {!r ? <><p>{btc ? 'Una candela al giorno.' : 'Una candela a settimana per ogni azienda.'} Entra, esce e scrive il perché, da solo.</p>
      {ready ? <button onClick={() => void save(ready)}>Inizia con 1.000 € finti{btc ? '' : ` su ${ready.sleeves.length} aziende`}</button> : P.size >= need ? <p className="msg">I prezzi hanno più di tre settimane: si parte appena arrivano quelli nuovi.</p> : <p className="msg">{btc ? 'I prezzi di Bitcoin arrivano con il prossimo aggiornamento delle notizie.' : `Aziende pronte: ${P.size}. Ne servono ${FEW}: leggo le candele da solo a ogni apertura.`}</p>}</>
      : <><p className="buyname">{r.days === 0 ? 'Appena partito' : best === r.candle && r.candle > r.hold ? 'Vincono le candele' : best === r.hold ? 'Vince chi tiene' : 'Vince la media'}</p><div className="duels"><Track t="Candele" v={r.candle} max={max} /><Track t={btc ? 'Media di 100 giorni' : 'Media di 20 settimane'} v={r.rule} max={max} /><Track t="Tenere e basta" v={r.hold} max={max} /></div>
        <p>{btc ? <>Le candele ora sono <strong>{r.candleIn ? 'dentro' : 'fuori'}</strong>.</> : <>Le candele sono dentro <strong>{r.candleIn} aziende su {r.n}</strong>.</>}{last ? ` Ultima mossa: ${last.buy ? 'entra' : 'esce'}${btc ? '' : ' da ' + nameOf(last.id)}, ${last.why.toLowerCase()}.` : ''}</p>
        <details data-mosse><summary>Entrate e uscite</summary>{race!.moves.slice(-30).reverse().map((v, i) => <div className="row" key={v.d + v.id + v.who + i}><span>{v.buy ? 'Entra' : 'Esce'}{btc ? '' : `, ${nameOf(v.id)}`}<small>{day(v.d)}, {v.who}: {v.why.toLowerCase()}</small></span></div>)}{!race!.moves.length && <p>Ancora nessuna: è rimasto fuori dall'inizio.</p>}</details>
        <p className="note">Dal {day(race!.start)}, prezzi fino al {day(r.last)}.{r.days < 730 ? ' Sotto i due anni è quasi solo fortuna.' : ''}</p></>}
    <details><summary>Com'è andata in passato</summary>{PAST[k].map((x) => <div key={x.t}><h3>{x.t}</h3>{([['Candele', x.candle], ['Media', x.rule], ['Tenere e basta', x.hold]] as const).map(([t, v]) => <div className="row" key={t}><span>{t}</span><strong>{v}</strong></div>)}</div>)}<p className="note">Resa annua e calo peggiore, con costi dello 0,2% a movimento, prima delle tasse. {btc ? 'Bitcoin è sopravvissuto: altre monete no.' : 'Sono aziende ancora esistenti nel 2018: le fallite mancano.'}</p></details>
    {r && <details><summary>Ricomincia</summary><p>Cancella questa prova e riparte da zero.</p><button className="second" onClick={() => void save(undefined)}>Cancella la prova di {title}</button></details>}</section>;
}
export function Paper(p: View & { m: Mkt }) {
  return <section className="stack" id="gara"><p className="lead">Il simulatore legge le candele ed entra ed esce da solo. Nessun soldo vero, nessun ordine.</p><One {...p} k="btc" /><One {...p} k="azioni" />
    <section className="card"><details><summary>Come decide</summary><p>Cerca {FIGURES} figure classiche, come martello, engulfing, stella del mattino e tre soldati bianchi.</p><p><strong>Entra</strong> quando le figure al rialzo sono più di quelle al ribasso. <strong>Esce</strong> nel caso contrario, o dopo {PATIENCE} candele senza una nuova figura al rialzo.</p><p>Decide a candela chiusa. Se non apri l'app per giorni, recupera le candele perse con le stesse regole.</p></details></section>
    <p className="note">Prezzi in dollari, senza cambio e senza tasse. Non è un invito a comprare: su Bitcoin e singole aziende puoi perdere tutto.</p></section>;
}
