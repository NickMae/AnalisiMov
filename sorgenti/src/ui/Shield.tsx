import { PROVEN, shields, type Shield as One, type Shields as All } from '../core/shield';
import { byWeek } from '../core/quant';
import type { Card } from '../core/radar';
import { PICKS } from '../core/ideas';
import { radarOf, type Mkt } from './Market';
import { pct, type View } from './kit';

const p1 = (x: number) => (x > 0 ? '+' : '') + pct(x * 100, 1);
/** Settori: movimento medio nei mesi peggiori del mercato americano, 1972-1998 e 1999-2026. */
const LONG: [string, number, number][] = [['Oro', 0.9, 1.6], ['Titoli di Stato', -0.1, 0.7], ['Miniere d’oro', -4.2, 0.2], ['Elettricità, gas, acqua', -2.6, -2.1], ['Alimentari', -3.5, -2.4], ['Tabacco', -3.8, -2.7], ['Farmaceutici', -3.8, -3.3], ['Difesa', -4.7, -2.2], ['Mercato intero', -5.1, -5.9]];
/** Un fondo acquistabile per i tipi piu' utili: dati pubblici, dicembre 2026. */
const CODE = new Map<string, string>([...PICKS.map((p) => [p.id, `${p.ticker.split(',')[0]}, ISIN ${p.isin}`] as [string, string]), ['consumi', 'XDWS, ISIN IE00BM67HN09'], ['servizi', 'XDWU, ISIN IE00BM67HQ30']]);
const Line = ({ s }: { s: One }) => <div className="row" data-scudo={s.card.asset.id}><span>{s.card.asset.name}<small>in rialzo {s.up} volte su {s.n}{!PROVEN.has(s.card.asset.id) ? '' : /^(oro|gov)/.test(s.card.asset.id) ? '. Ha compensato anche in 50 anni di dati americani' : '. In 50 anni di dati americani perdeva meno del mercato'}{CODE.has(s.card.asset.id) && <><br />{CODE.get(s.card.asset.id)}</>}</small></span><strong className={s.mean > 0 ? 'up' : undefined}>{p1(s.mean)}</strong></div>;
let last: { a: unknown; b: unknown; v: All | null } | undefined;
/** Stesso risultato in Home e in Idee, calcolato una volta sola. */
export function shieldsOf(data: View['data'], m: Mkt): All | null { if (last && last.a === m.series && last.b === data.holdings) return last.v; const rd = radarOf(data, m); const e = m.series.find((s) => s.id === 'EURUSD'); const v = shields(rd.mine, data.holdings.total, rd.mine.concat(rd.free) as Card[], e ? byWeek(e.d, e.c) : null); last = { a: m.series, b: data.holdings, v }; return v; }
/** Barra dal centro: a sinistra chi perde, a destra chi guadagna. Tutte sulla stessa scala. */
const Duel = ({ t, v, max, me }: { t: string; v: number; max: number; me?: boolean }) => { const w = Math.min(50, (Math.abs(v) / max) * 50); return <div className={'duel' + (me ? ' me' : '')}><span>{t}</span><span className="duelbar" aria-hidden="true"><i className={v < 0 ? 'neg' : 'pos'} style={{ width: `${w}%`, left: `${v < 0 ? 50 - w : 50}%` }} /></span><strong>{p1(v)}</strong></div>; };
export function Shields({ data, m }: Pick<View, 'data'> & { m: Mkt }) {
  const s = shieldsOf(data, m); const ok = (x: One) => x.hold > (s?.mine ?? 0) / 2;
  const f = s?.list.filter((x) => !x.card.asset.news && ok(x)).slice(0, 5) ?? [], a = s?.list.filter((x) => x.card.asset.news && ok(x)).slice(0, 5) ?? [];
  return <section className="card" id="compensa"><h2>Chi compensa i tuoi titoli</h2>
    {!s ? <p>{data.holdings.rows.length ? 'Servono i prezzi di almeno metà dei tuoi titoli, per cinque anni. Intanto qui sotto trovi cosa dicono 50 anni di dati.' : 'Importa i tuoi titoli per il confronto personale. Intanto qui sotto trovi cosa dicono 50 anni di dati.'}</p>
      : <><p>Media nei tuoi momenti peggiori.</p><div className="duels"><Duel t="I tuoi titoli" v={s.mine} max={Math.abs(s.mine)} me />{f.slice(0, 3).map((x) => <Duel key={x.card.asset.id} t={x.card.asset.name} v={x.mean} max={Math.abs(s.mine)} />)}</div>{!f.length && <p className="msg">Nessun fondo letto finora ha tenuto abbastanza in entrambe le metà della storia.</p>}
        {s.after !== null && s.before > 0 && <div className="swap" data-prova><span><strong>−{pct(s.before * 100, 0)}</strong><small>calo peggiore oggi</small></span><span><strong>−{pct(s.after * 100, 0)}</strong><small>con un quinto in {s.used.join(' + ')}</small></span></div>}
        {f.length > 0 && <details data-fondi><summary>Fondi e codici</summary>{f.map((x) => <Line key={x.card.asset.id} s={x} />)}<p className="note">Sono i {s.n} periodi di 4 settimane peggiori, in circa {Math.round(s.years)} anni di prezzi in euro, con i pesi di oggi. Chi ha tenuto in passato può non tenere la prossima volta.</p></details>}
        {a.length > 0 && <details data-aziende><summary>Singole aziende che hanno tenuto</summary>{a.map((x) => <Line key={x.card.asset.id} s={x} />)}<p className="note">Una sola azienda può crollare per motivi suoi: per compensare, un fondo è più affidabile.</p></details>}</>}
    <details data-storia><summary>Cosa dicono 50 anni di dati</summary><p>Ho confrontato 49 settori americani, oro e titoli di Stato: 2.550 coppie. Ecco cosa facevano nei mesi peggiori del mercato.</p><div className="row"><span><small>Media al mese</small></span><span className="right"><small>1972-98 e 1999-2026</small></span></div>{LONG.map(([n, x, y]) => <div className="row" key={n}><span>{n}</span><strong>{p1(x / 100)} / {p1(y / 100)}</strong></div>)}
      <p><strong>Solo oro e titoli di Stato compensano davvero.</strong> Gli altri settori perdono meno, ma perdono. Tra 2.352 coppie di settori, solo 3 si sono compensate in entrambi i periodi, e tutte con miniere d’oro.</p><p><strong>Tenere bene si ripete, rendere tanto no.</strong> Le aziende più solide nei crolli di un periodo lo sono state spesso anche in quello dopo. Quelle che avevano reso di più, no.</p><p><strong>Il prezzo da pagare.</strong> Chi tiene di più nei crolli spesso rende meno quando tutto sale.</p><p className="note">Fonte dei settori: Kenneth French Data Library.</p></details></section>;
}
