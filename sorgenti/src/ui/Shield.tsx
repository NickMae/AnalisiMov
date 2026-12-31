import { PROVEN, shields, type Shield as One } from '../core/shield';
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
export function Shields({ data, m }: Pick<View, 'data'> & { m: Mkt }) {
  const rd = radarOf(data, m); const e = m.series.find((s) => s.id === 'EURUSD'); const s = shields(rd.mine, data.holdings.total, rd.mine.concat(rd.free) as Card[], e ? byWeek(e.d, e.c) : null); const ok = (x: One) => x.hold > (s?.mine ?? 0) / 2;
  const f = s?.list.filter((x) => !x.card.asset.news && ok(x)).slice(0, 5) ?? [], a = s?.list.filter((x) => x.card.asset.news && ok(x)).slice(0, 5) ?? [];
  return <section className="card" id="compensa"><h2>Chi compensa i tuoi titoli</h2>
    {!s ? <p>{data.holdings.rows.length ? 'Servono i prezzi di almeno metà dei tuoi titoli, per cinque anni. Intanto qui sotto trovi cosa dicono 50 anni di dati.' : 'Importa i tuoi titoli per il confronto personale. Intanto qui sotto trovi cosa dicono 50 anni di dati.'}</p>
      : <><p>Ho preso i {s.n} periodi di 4 settimane in cui i tuoi titoli sono andati peggio: in media <strong>{p1(s.mine)}</strong>. Negli stessi giorni:</p>{f.length ? f.map((x) => <Line key={x.card.asset.id} s={x} />) : <p className="msg">Nessun fondo letto finora ha tenuto abbastanza in entrambe le metà della storia.</p>}
        {a.length > 0 && <details data-aziende><summary>Singole aziende che hanno tenuto</summary>{a.map((x) => <Line key={x.card.asset.id} s={x} />)}<p className="note">Una sola azienda può crollare per motivi suoi: per compensare, un fondo è più affidabile.</p></details>}
        {s.after !== null && s.before > 0 && <p className="msg" data-prova>Con un quinto dei soldi diviso tra {s.used.join(' + ')}, il calo più forte sarebbe stato {pct(s.after * 100, 0)} invece di {pct(s.before * 100, 0)}.</p>}
        <p className="note">Circa {Math.round(s.years)} anni di prezzi in euro, con i pesi di oggi. Chi ha tenuto in passato può non tenere la prossima volta.</p></>}
    <details data-storia><summary>Cosa dicono 50 anni di dati</summary><p>Ho confrontato 49 settori americani, oro e titoli di Stato: 2.550 coppie. Ecco cosa facevano nei mesi peggiori del mercato.</p><div className="row"><span><small>Media al mese</small></span><span className="right"><small>1972-98 e 1999-2026</small></span></div>{LONG.map(([n, x, y]) => <div className="row" key={n}><span>{n}</span><strong>{p1(x / 100)} / {p1(y / 100)}</strong></div>)}
      <p><strong>Solo oro e titoli di Stato compensano davvero.</strong> Gli altri settori perdono meno, ma perdono. Tra 2.352 coppie di settori, solo 3 si sono compensate in entrambi i periodi, e tutte con miniere d’oro.</p><p><strong>Tenere bene si ripete, rendere tanto no.</strong> Le aziende più solide nei crolli di un periodo lo sono state spesso anche in quello dopo. Quelle che avevano reso di più, no.</p><p><strong>Il prezzo da pagare.</strong> Chi tiene di più nei crolli spesso rende meno quando tutto sale.</p><p className="note">Fonte dei settori: Kenneth French Data Library.</p></details></section>;
}
