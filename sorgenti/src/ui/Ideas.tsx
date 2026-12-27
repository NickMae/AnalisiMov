import { useState } from 'react';
import { reserve } from '../core/advice';
import { sum } from '../core/dates';
import { funds, PICKED, SPANS, spread, stocks, type Idea, type Out, type Span } from '../core/ideas';
import { day, euro } from '../core/money';
import { saveSetting } from '../core/store';
import { CanI } from './Cover';
import { Amt, pct, Seg, Sheet, type View } from './kit';
import { radarOf, type Mkt } from './Market';
import { adviceInput } from './Tips';

const YEARS: Record<Span, string> = { breve: '2', medio: '5', lungo: '10' };
export function Ideas({ db, data, refresh, m, go }: View & { m: Mkt; go: (t: string) => void }) {
  const span = (data.settings.get('orizzonte') as Span | undefined) ?? 'lungo'; const hide = (data.settings.get('ideenascoste') as string[] | undefined) ?? []; const [ask, setAsk] = useState<Idea | null>(null); const x = adviceInput(data); const on = !!data.settings.get('chiave');
  const rd = radarOf(data, m); const r = x && reserve(x); const { rows, total } = data.holdings; const w = { rows, total, cash: r?.known ? Math.max(0, r.liquid) : 0, mine: rd.mine, free: rd.free, facts: m.facts, span }; const f = funds(w), s = stocks(w); const seen = (l: Idea[]) => l.filter((i) => !hide.includes(i.id)); const { top, rest } = spread(seen(f.list)); const one = seen(s.list); const single = sum(rows.filter((k) => k.stock).map((k) => k.w));
  const Tile = ({ i }: { i: Idea }) => <IdeaCard i={i} ask={x ? () => setAsk(i) : undefined} drop={async () => { await saveSetting(db, 'ideenascoste', [...hide, i.id]); await refresh(); }} />;
  return <><p className="lead">Cose che non hai, ordinate per quanto servirebbero al tuo portafoglio.</p>
    <Seg label="Tra quanto ti servono i soldi" value={span} onChange={async (v) => { await saveSetting(db, 'orizzonte', v); await refresh(); }} options={SPANS} />
    {r?.known && r.liquid < r.cushion && <section className="card warn" data-riserva><h2>Prima la riserva</h2><p>Mancano <Amt c={Math.round(r.cushion - r.liquid)} /> ai mesi di spese che vuoi tenere da parte. Finché non ci sono, queste idee possono aspettare.</p></section>}
    {!rows.length && <p className="msg">Senza i tuoi titoli non so cosa ti manca: importali da Fineco per idee più precise.</p>}
    <h2>Fondi per un PAC</h2>{top.map((i) => <Tile key={i.id} i={i} />)}{!top.length && <p className="msg">Nessun fondo supera il voto minimo di 60: per questa durata non ti manca nulla di importante.</p>}{rest.length > 0 && <details className="card"><summary>{rest.length === 1 ? 'Un altro fondo' : `Altri ${rest.length} fondi`}</summary>{rest.map((i) => <Tile key={i.id} i={i} />)}</details>}<Outs l={f.out} />
    <h2>Singole aziende</h2>{single > 10 && <p className="msg bad">Hai già il {pct(single, 0)} dei titoli in singole aziende. Oltre il 10% ogni nuova azienda aumenta il rischio più del solito.</p>}
    {span !== 'lungo' ? <p className="msg">Per meno di 7 anni non propongo singole aziende: potresti dover vendere in perdita.</p> : !on ? <section className="card warn"><h2>Servono prezzi e bilanci</h2><p>Si attivano una volta, gratis.</p><button className="second" onClick={() => go('mercato')}>Attiva i prezzi</button></section>
      : <>{s.ready < s.all || !s.all ? <p className="note" role="status">Bilanci letti: {s.ready} su {s.all || 29}. Arrivano da soli un po’ al giorno: l'elenco si completa in circa due settimane.</p> : null}{one.slice(0, 3).map((i) => <Tile key={i.id} i={i} />)}{!one.length && s.ready > 0 && <p className="msg">Nessuna azienda supera il voto minimo di 60. Va bene così: non serve comprare per forza.</p>}{one.length > 3 && <details className="card"><summary>{one.length === 4 ? 'Un’altra azienda' : `Altre ${one.length - 3} aziende`}</summary>{one.slice(3).map((i) => <Tile key={i.id} i={i} />)}</details>}<Outs l={s.out} /></>}
    {hide.length > 0 && <button className="plain" onClick={async () => { await saveSetting(db, 'ideenascoste', []); await refresh(); }}>Mostra di nuovo le {hide.length} nascoste</button>}
    <section className="card"><details><summary>Come nasce il voto</summary><p><strong>Fondi.</strong> Cosa ti manca 35%, effetto sulle oscillazioni 25%, durata 20%, costo 10%, solidità 10%. L'elenco è di 10 fondi ampi, grandi ed economici. In cima ne metto uno per tipo, solo con almeno 60.</p><p><strong>Aziende.</strong> Bilancio 30%, prezzo rispetto agli utili 25%, crescita 20%, andamento 15%, oscillazioni 10%. Guardo solo le aziende dell'elenco pubblico dell'app, non tutta la Borsa.</p><p>Il voto dice quanto un'idea rispetta questi criteri, non quanto renderà. Le oscillazioni passate possono cambiare, e i calcoli non correggono il cambio tra euro e dollaro.</p><p className="note">La regola è uguale per tutti e non sono un consulente abilitato. Costi e dimensioni dei fondi sono di {PICKED}: ricontrollali nella scheda su Fineco.</p></details></section>
    {ask && x && <Sheet title={ask.name} close={() => setAsk(null)}><CanI db={db} data={data} refresh={refresh} x={x} seed={{ name: ask.name, cls: ask.cls, kind: ask.pick ? 'monthly' : 'once', years: YEARS[span] }} /></Sheet>}</>;
}
const Outs = ({ l }: { l: Out[] }) => l.length ? <details className="card"><summary>Scartati: {l.length}, e perché</summary>{l.map((o) => <div className="row" key={o.name}><span>{o.name}<small>{o.why}</small></span></div>)}</details> : null;
function IdeaCard({ i, ask, drop }: { i: Idea; ask?: () => void; drop: () => void }) {
  const tone = i.score >= 75 ? 'ok' : i.score >= 60 ? 'mid' : 'low'; const p = i.pick;
  return <section className="card" data-idea={i.id}><div className="tiphead"><h2>{i.name}</h2><span className={'mark ' + tone}>{i.score}<small>su 100</small></span></div><p className="note">{i.cls}</p>{i.why.map((t) => <p key={t}>{t}</p>)}<p><strong>Contro.</strong> {i.con}</p>
    {i.effect && !p && <p className="note">{i.effect.after > i.effect.before ? 'Farebbe oscillare di più il tuo portafoglio.' : 'Non aumenterebbe le oscillazioni del tuo portafoglio.'}</p>}
    {p && <div className="row"><span>{p.ticker}<small>ISIN {p.isin}</small></span><span className="right"><strong>{p.ter.toFixed(2).replace('.', ',')}%</strong><small>costo annuo</small></span></div>}{p && <p className="note">Su 1.000 € paghi circa {euro(Math.round(p.ter * 1000))} all'anno, già tolti dal prezzo.</p>}
    <details><summary>Il voto, voce per voce</summary>{i.parts.map((k) => <div className="row" key={k.name}><span>{k.name}<small>{k.why}</small></span><strong>{k.score ?? '–'}</strong></div>)}{i.facts?.quarter && <p className="note">Bilancio aggiornato al {day(i.facts.quarter)}, fonte Alpha Vantage.</p>}{i.card && !i.card.s.same && <p className="note">I prezzi sono di {i.card.s.sym}, un titolo simile quotato in America.</p>}</details>
    {ask && <button onClick={ask}>{p ? 'Posso farci un PAC?' : 'Posso comprarla?'}</button>}<button className="plain" onClick={drop}>Non mi interessa</button></section>;
}
