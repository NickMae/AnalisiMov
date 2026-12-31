import { useEffect } from 'react';
import { band, exam, isFund, register, report, score, type Band, type Guess } from '../core/compass';
import { tenYears, type Long } from '../core/long';
import { day, today } from '../core/money';
import type { Call } from '../core/quant';
import type { Card } from '../core/radar';
import { saveSetting } from '../core/store';
import { pct, type View } from './kit';

const WIND: Record<Call, string> = { compra: 'Tendenza a favore', tieni: 'Tendenza incerta', vendi: 'Tendenza contraria' };
const wind = (c: Card) => (c.sig.hot ? 'Già salito molto' : WIND[c.sig.call]);
const p0 = (x: number) => (x > 0 ? '+' : '') + pct(x * 100, 0);
/** La barra va da -60% a +60%: oltre si ferma al bordo. */
const Bar = ({ b }: { b: Band }) => { const x = (v: number) => 50 + (Math.max(-0.6, Math.min(0.6, v)) / 0.6) * 50; return <span className="fan" aria-hidden="true"><i style={{ left: `${x(b.low)}%`, width: `${x(b.high) - x(b.low)}%` }} /></span>; };
const Fan = ({ t, b }: { t: string; b: Band }) => <div className="fanrow"><span>{t}</span><Bar b={b} /><strong>{p0(b.low)} / {p0(b.high)}</strong></div>;

/** Nella scheda di un'idea: tendenza, fascia e pagella del metodo su quel titolo. */
export function Outlook({ c }: { c: Card }) {
  const q = band(c.s.c, 13, isFund(c)), y = band(c.s.c, 52, isFund(c)); if (!q || !y) return null; const e = exam(c.s.c, isFund(c)), t = c.test;
  return <div data-fascia={c.asset.id}><p><strong>{wind(c)}.</strong> In 8 casi su 10 il prezzo dovrebbe restare qui dentro:</p><Fan t="3 mesi" b={q} /><Fan t="Un anno" b={y} />
    <details><summary>Quanto ci ha azzeccato</summary><p>Fascia a 3 mesi: rispettata <strong>{e.ok} volte su {e.n}</strong>.{e.n < 12 ? ' Prove ancora poche.' : ''}</p>{t && <p>Seguire la tendenza: <strong>{p0(t.rule)}</strong> all'anno, contro {p0(t.hold)} di chi compra e tiene. Discesa peggiore {pct(t.ruleDrop * 100, 0)} contro {pct(t.holdDrop * 100, 0)}. {t.rule > t.hold ? 'Qui la regola ha reso di più.' : 'Qui la regola non ha reso di più.'}</p>}<p className="note">Calcolato su ogni trimestre passato con i soli prezzi noti allora, senza tasse e senza cambio.</p></details></div>;
}
/** Bussola dei mercati: fondi letti, pagella complessiva e registro delle previsioni. */
export function Compass({ db, data, refresh, cards }: Pick<View, 'db' | 'data' | 'refresh'> & { cards: Card[] }) {
  const old = (data.settings.get('bussola') as Guess[] | undefined) ?? []; const stamp = cards.map((c) => c.asset.id + c.s.lastDate).sort().join();
  useEffect(() => { const l = register(old, cards, today()); if (l) void saveSetting(db, 'bussola', l).then(refresh); }, [stamp, old.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const funds = cards.filter((c) => !c.asset.news); const seen = new Set<string>(); const main = funds.filter((c) => !seen.has(c.asset.cls) && !!seen.add(c.asset.cls)); const rest = funds.filter((c) => !main.includes(c)); const r = report(cards), s = score(old);
  const Row = ({ c }: { c: Card }) => { const b = band(c.s.c, 13, isFund(c)); return !b ? <div className="row"><span>{c.asset.name}<small>Quasi fermo: conta il tasso, non la fascia</small></span></div> : <div className="wind" data-vento={c.sig.call}><div className="row"><span>{c.asset.name}<small>{wind(c)}</small></span><strong>{p0(b.low)} / {p0(b.high)}</strong></div><Bar b={b} /></div>; };
  return <section className="card" id="bussola"><h2>Bussola dei mercati</h2>{!funds.length ? <p>Appena leggo i prezzi dei fondi ti mostro tendenza e fascia probabile.</p> : <><p>Dove può arrivare ogni mercato in 3 mesi, in 8 casi su 10.</p>{main.map((c) => <Row key={c.asset.id} c={c} />)}{rest.length > 0 && <details><summary>{rest.length === 1 ? 'Un altro fondo' : `Altri ${rest.length} fondi`}</summary>{rest.map((c) => <Row key={c.asset.id} c={c} />)}</details>}</>}
    {r && <details data-pagella><summary>Pagella: {pct((r.ok / r.n) * 100, 0)} di fasce rispettate</summary><p>Su {r.n} trimestri passati la fascia ha tenuto {r.ok} volte. L'obiettivo è l'80%.</p>{r.titles > 0 && <p>Seguire la tendenza ha reso più di comprare e tenere in {r.won} titoli su {r.titles}. Ha avuto discese più piccole in {r.calmer}.</p>}<p className="note">L'elenco contiene titoli scelti oggi: i falliti mancano, quindi il passato sembra un po' migliore.</p></details>}
    {old.length > 0 && <details data-registro><summary>Registro: {s.done ? `${s.ok} giuste su ${s.done}` : `${s.open} previsioni in attesa`}</summary><p>Ogni tre mesi scrivo una previsione per titolo e non la tocco più. Dopo tre mesi la confronto con il prezzo vero.{s.next ? ` Prossima verifica dal ${day(s.next)}.` : ''}</p>{s.up !== null && s.down !== null && <p>Risultato medio: {p0(s.up)} con tendenza a favore, {p0(s.down)} con tendenza contraria.</p>}<p className="note">Resta solo nel telefono, dentro il backup.</p></details>}
    <details><summary>Cosa si può prevedere, e cosa no</summary><p><strong>Su o giù: no.</strong> Tre metodi provati sul mercato americano dal 1956 al 2026 non hanno fatto meglio in modo utile di dire sempre "sale".</p><p><strong>Quanto si muove: in parte sì.</strong> La fascia a 3 mesi ha tenuto nell'81% dei casi, sia su 20 azioni americane sia su mercato americano, titoli di Stato e oro. A un anno le prove sono meno.</p><p><strong>Rischio di crollo: in parte sì.</strong> In 18 paesi, dal 1986 al 2020, i crolli annui oltre il 20% sono arrivati nel 23% dei casi dopo un anno cattivo e nel 10% dopo uno buono. Stessa direzione dal 1900 al 1985.</p><p><strong>Seguire la tendenza costa qualcosa.</strong> Sul mercato americano dal 1927: 9,7% all'anno contro 10,2%, ma discesa peggiore del 45% invece dell'84%. Prima delle tasse, che riducono ancora il risultato.</p><p className="note">Dati: Kenneth French Data Library e Jordà-Schularick-Taylor. Una tendenza contraria non vuol dire vendere un PAC: a rate, i cali fanno comprare a meno.</p></details></section>;
}

/** La logica dei rendimenti: tre pezzi, quanto e' caro il mercato e una stima larga a dieci anni. */
export function Logic({ l }: { l: Long }) {
  const t = tenYears(l); const dear = l.rank > 0.8 ? 'Caro' : l.rank < 0.2 ? 'Economico' : 'Nella media';
  return <section className="card" id="logica"><h2>I prossimi 10 anni</h2><p className="buyname">Circa {pct(t.mid * 100, 0)} l'anno</p><p>È la stima per le azioni americane, oltre l'inflazione. In 8 casi su 10 il risultato vero sta tra {p0(t.low)} e {p0(t.high)} l'anno.</p>
    <div className="row"><span>Prezzo del mercato<small>{l.cape.toFixed(0)} volte gli utili medi di 10 anni</small></span><strong>{dear}</strong></div><p className="note">Costava meno di oggi nel {pct(l.rank * 100, 0)} dei mesi dal 1881. Dato del {day(l.d)}.</p>
    <details><summary>Da dove viene il rendimento</summary><div className="row"><span>Dividendi<small>quasi sempre prevedibili</small></span><strong>4,1%</strong></div><div className="row"><span>Crescita degli utili<small>prevedibile solo in media</small></span><strong>1,8%</strong></div><div className="row"><span>Umore<small>quanto si paga ogni euro di utili: quasi imprevedibile</small></span><strong>0,5%</strong></div><p className="note">Media annua dal 1881, oltre l'inflazione.</p><p>L'umore porta poco ma decide quasi tutta la differenza tra un periodo buono e uno cattivo. Per questo a un anno non si prevede quasi nulla, a dieci qualcosa sì.</p></details>
    <details><summary>Come usarlo, e come no</summary><p>Serve per non aspettarsi troppo e per decidere quanto mettere da parte. Non dice quando vendere: a fine 2017 il mercato era già caro, eppure poi ha reso oltre il 10% l'anno.</p><p>La stima unisce dividendi più crescita, prezzo pagato e media storica. A 10 anni sbaglia di solito di 5,2 punti l'anno, contro 5,5 della sola media storica: meglio, ma di poco. A un anno non aiuta.</p><p className="note">Fonte: serie pubblica di Robert Shiller. Riguarda gli Stati Uniti, non tutto il mondo.</p></details></section>;
}
