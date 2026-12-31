import { useState } from 'react';
import { reserve } from '../core/advice';
import { toBuy } from '../core/buy';
import type { Span } from '../core/ideas';
import { euro } from '../core/money';
import { CanI } from './Cover';
import { Amt, pct, Sheet, type View } from './kit';
import { targetsOf } from './NextEuro';
import { adviceInput } from './Tips';

const TIME: Record<Span, string> = { breve: 'meno di 3 anni', medio: '3-7 anni', lungo: 'più di 7 anni' };
const Why = ({ t, children }: { t: string; children: React.ReactNode }) => <><h3>{t}</h3><p>{children}</p></>;
/** Una sola risposta, uguale per tutti a parita' di durata, con il perche' per esteso. */
export function Buy({ db, data, refresh, span }: View & { span: Span }) {
  const [ask, setAsk] = useState(false); const x = adviceInput(data); const r = x && reserve(x); const b = toBuy(span, data.holdings.rows, targetsOf(data)); const wait = !!r?.known && r.liquid < r.cushion; const main = b.what[0].pick; const own = b.owned;
  return <section className="card" id="compra"><h2>Cosa comprare</h2>
    {wait ? <><p className="buyname">Per ora niente</p><p>Prima la riserva: mancano <Amt c={Math.round(r!.cushion - r!.liquid)} />. Senza, un imprevisto ti farebbe vendere nel momento peggiore.</p><p className="note">Quando è completa, la regola indica: {b.title}.</p></>
      : <><p className="buyname">{b.title}</p><p>{b.why}</p>{own && <p className="msg" data-gia>{b.over ? <>Hai già {own.name}, e pesa più di quanto hai scelto. Non serve comprarne altro: vedi Consigli, Titoli.</> : <>Hai già {own.name}: puoi continuare con quello, non serve un altro fondo uguale.</>}</p>}</>}
    {b.what.map(({ pick: p, share }) => <div className="row" key={p.id}><span>{p.ticker}<small>{b.what.length > 1 ? `${share}%, ` : ''}ISIN {p.isin}</small></span><span className="right"><strong>{pct(p.ter, 2)}</strong><small>costo annuo</small></span></div>)}
    {b.odds.length > 0 && <><h3>Quante volte ha battuto l'inflazione</h3><div className="odds">{b.odds.map((o) => <div className="oddrow" key={o.years}><span>{o.years === 1 ? '1 anno' : `${o.years} anni`}</span><span className="oddbar" aria-hidden="true"><i style={{ width: `${o.won}%` }} /></span><strong>{o.won} su 100</strong></div>)}</div><p className="note">Azioni di 16 paesi dal 1871 al 2020, prima di costi e tasse. Il fondo è più giovane: è una stima, non una promessa.</p></>}
    {!wait && !b.over && x && <button onClick={() => setAsk(true)}>Posso farci un PAC?</button>}
    <details data-perche><summary>Perché, spiegato bene</summary>{span === 'breve' ? <>
      <Why t="Cosa compri">{main.what} Il prezzo si muove pochissimo.</Why>
      <Why t="Perché non azioni">In un anno le azioni di tutto il mondo hanno perso contro l'inflazione 25 volte su 100, fino al 42% nel caso peggiore. Se i soldi ti servono presto non hai tempo di aspettare il recupero.</Why>
      <Why t="Quanto è sicuro">I titoli a breve hanno chiuso in positivo tra 97 e 99 volte su 100. Contando l'inflazione però solo 66 su 100 in un anno: protegge la cifra, non sempre quello che ci compri.</Why>
      <Why t="Alternative con lo stesso scopo">Un BOT tenuto fino alla scadenza restituisce una cifra nota in anticipo, salvo insolvenza dello Stato. Un conto deposito è coperto dal fondo di garanzia fino a 100.000 € per banca.</Why></> : <>
      <Why t="Cosa compri">{main.what} Se un'azienda fallisce pesa pochissimo, se una nuova cresce entra da sola.{b.what[1] ? ` L'altra parte: ${b.what[1].pick.what.charAt(0).toLowerCase() + b.what[1].pick.what.slice(1)}` : ''}</Why>
      <Why t="Perché tutto il mondo e non un paese">In 20 anni il mondo intero ha battuto l'inflazione 98 volte su 100. Un paese solo 83, l'Italia 67. Nessuno sa prima quale paese resterà indietro.</Why>
      <Why t="Perché non una singola azienda">Con una sola azienda americana presa a caso, dopo cinque anni si era in perdita 29 volte su 100. Con il paniere intero, 1. Il rischio vero è maggiore, perché nei dati mancano molte aziende fallite.</Why>
      {b.what[1] ? <Why t="Perché anche obbligazioni">Rendono meno, ma nel caso peggiore di un anno la perdita storica scende dal 42% al 35%. Con pochi anni davanti conta.</Why> : <Why t="Perché il tempo è il vero vantaggio">Le aziende producono utili ogni anno, i crolli invece passano. Più anni aspetti, più gli utili pesano rispetto alla fortuna del giorno in cui compri.</Why>}
      <Why t="Perché non aspettare il momento giusto">Ho provato oltre 400.000 regole per entrare e uscire dal mercato americano, e altre 37.000 per scegliere le aziende. Nessuna si avvicina alla certezza. Le cinque migliori sul mercato, scelte sugli anni 1929-1989, hanno poi perso tutte contro chi ha comprato e tenuto dal 1990 al 2026.</Why>
      <Why t="Perché a rate">Le rate non rendono più sicuro l'investimento: a 20 anni battono l'inflazione 96 volte su 100, contro 98. Servono a investire ciò che risparmi ogni mese senza dover scegliere il giorno.</Why>
      <Why t="Perché costa poco">Costa {pct(main.ter, 2)} l'anno, cioè circa {euro(Math.round(main.ter * 1000))} ogni 1.000 €. Il costo si conosce prima, il rendimento no.</Why></>}</details>
    <details data-rischi><summary>Cosa può andare storto</summary>{span === 'breve' ? <p>Se i tassi scendono rende meno. Se i prezzi salgono in fretta perdi potere d'acquisto. Il fondo non ha la garanzia dei depositi.</p> : <><p><strong>Cadute forti.</strong> In un solo anno il mondo ha perso fino al 42%. Se vendi lì, la perdita diventa definitiva.</p><p><strong>Decenni persi.</strong> Dal 2000 al 2009, visto dall'Italia, il risultato reale è stato -35%. Con le guerre mondiali un decennio è arrivato a -52%.</p><p><strong>Tasse.</strong> Con il 26% sul guadagno, a 10 anni si scende da 91 a 84 periodi buoni su 100. A 20 anni resta 98.</p><p><strong>Pochi casi davvero diversi.</strong> In 150 anni ci sono solo 7 periodi di 20 anni separati tra loro. Il rischio vero può essere più alto di quello che si legge.</p></>}</details>
    <details data-certo><summary>Cosa è più certo di qualsiasi titolo</summary><p><strong>Il contributo del datore di lavoro.</strong> Se il tuo contratto lo prevede, versando la tua quota minima nel fondo pensione di categoria ricevi anche la sua. Sono soldi aggiunti subito, ma restano vincolati.</p><p><strong>La deduzione fiscale.</strong> I versamenti alla previdenza riducono le tasse, entro il limite annuo di legge.</p><p><strong>Chiudere un debito caro.</strong> Rende esattamente l'interesse che smetti di pagare.</p></details>
    <p className="note">Regola generale legata alla durata: non conosce tutta la tua situazione e non sono un consulente abilitato. Vale per soldi che ti servono tra {TIME[span]}.</p>
    {ask && x && <Sheet title={main.name} close={() => setAsk(false)}><CanI db={db} data={data} refresh={refresh} x={x} seed={{ name: main.name, cls: main.cls, kind: 'monthly', years: span === 'breve' ? '2' : span === 'medio' ? '5' : '10' }} /></Sheet>}</section>;
}
