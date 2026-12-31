import { useState } from 'react';
import { reserve } from '../core/advice';
import { diffDays, sum } from '../core/dates';
import { funds, PICKED, SPANS, board, stocks, type Idea, type Out, type Span } from '../core/ideas';
import { CATALOG } from '../core/catalog';
import { FRESH } from '../core/basis';
import { day, euro, today } from '../core/money';
import { saveSetting } from '../core/store';
import { CanI } from './Cover';
import { Buy } from './Buy';
import { Paper } from './Paper';
import { Shields } from './Shield';
import { Compass, Logic, Outlook } from './Compass';
import { BasisLine, pct, Seg, Sheet, type View } from './kit';
import { radarOf, ReadNow, type Mkt } from './Market';
import { adviceInput } from './Tips';

const YEARS: Record<Span, string> = { breve: '2', medio: '5', lungo: '10' };
export function Ideas({ db, data, refresh, m, go }: View & { m: Mkt; go: (t: string) => void }) {
  const span = (data.settings.get('orizzonte') as Span | undefined) ?? 'lungo'; const hide = (data.settings.get('ideenascoste') as string[] | undefined) ?? []; const [ask, setAsk] = useState<Idea | null>(null); const x = adviceInput(data); const on = !!data.settings.get('chiave');
  const rd = radarOf(data, m); const r = x && reserve(x); const { rows, total } = data.holdings; const w = { rows, total, cash: r?.known ? Math.max(0, r.liquid) : 0, mine: rd.mine, free: rd.free, facts: m.facts, span }; const f = funds(w), s = stocks(w); const seen = (l: Idea[]) => l.filter((i) => !hide.includes(i.id)); const F = board(seen(f.list)), O = board(seen(s.list), false); const { top, rest } = F; const one = [...O.top, ...O.rest]; const last = rd.free.concat(rd.mine).map((c) => c.s.lastDate).sort().at(-1); const old = !!last && diffDays(last, today()) > FRESH.prezzi; const single = sum(rows.filter((k) => k.stock).map((k) => k.w));
  const Tile = ({ i, same }: { i: Idea; same?: string[] }) => <IdeaCard i={i} same={same} last={last} ask={x ? () => setAsk(i) : undefined} drop={async () => { await saveSetting(db, 'ideenascoste', [...hide, i.id]); await refresh(); }} />;
  return <><p className="lead">Una risposta sola, in base a quando ti servono i soldi.</p>
    <Seg label="Tra quanto ti servono i soldi" value={span} onChange={async (v) => { await saveSetting(db, 'orizzonte', v); await refresh(); }} options={SPANS} />
    <Buy db={db} data={data} refresh={refresh} span={span} />
    <Shields data={data} m={m} />
    <details className="group" id="gara-gruppo"><summary>Simulatore a candele, soldi finti</summary><Paper db={db} data={data} refresh={refresh} m={m} /></details>
    <details className="group" id="altre-idee"><summary>Altre idee, bussola e dati</summary><div className="stack"><p className="lead">Cose che non hai, ordinate per quanto servirebbero al tuo portafoglio.</p>
    {on && <section className="card" id="lettura"><h2>Dati dalla rete</h2><p>Aziende valutabili: <strong>{s.ready} su {CATALOG.filter((a) => a.news).length}</strong>.{s.ready < 60 ? ' Prima leggo tutti i prezzi, poi i bilanci di chi supera il primo esame.' : ''}</p>{s.passed.length + s.failed > 0 && <details data-esame><summary>Primo esame, solo prezzo: {s.passed.length} su {s.passed.length + s.failed}</summary><p>Passa chi sta sopra la media di 40 settimane, ha l’ultimo anno positivo e non è già salito troppo. Dalla più calma alla più agitata: {s.passed.join(', ') || 'nessuna'}.</p><p className="note">Non è un invito a comprare: manca ancora il bilancio.</p></details>}<ReadNow m={m} /></section>}
    {m.feed?.long && <Logic l={m.feed.long} />}
    {on && <Compass db={db} data={data} refresh={refresh} cards={rd.mine.concat(rd.free)} />}
    {!rows.length && <p className="msg">Senza i tuoi titoli non so cosa ti manca: importali da Fineco per idee più precise.</p>}
    <h2>Fondi per un PAC</h2>{top.length > 1 && <Order on={F.ranked} />}{top.map((i) => <Tile key={i.id} i={i} same={F.peers.get(i.id)} />)}{!top.length && <p className="msg">Nessun fondo supera il voto minimo di 60: per questa durata non ti manca nulla di importante.</p>}{rest.length > 0 && <details className="card"><summary>{rest.length === 1 ? 'Un altro fondo' : `Altri ${rest.length} fondi`}</summary>{rest.map((i) => <Tile key={i.id} i={i} />)}</details>}<Outs l={f.out} />
    <h2>Singole aziende</h2>{single > 10 && <p className="msg bad">Hai già il {pct(single, 0)} dei titoli in singole aziende. Oltre il 10% ogni nuova azienda aumenta il rischio più del solito.</p>}
    {span !== 'lungo' ? <p className="msg">Per meno di 7 anni non propongo singole aziende: potresti dover vendere in perdita.</p> : !on ? <section className="card warn"><h2>Servono prezzi e bilanci</h2><p>Si attivano una volta, gratis.</p><button className="second" onClick={() => go('mercato')}>Attiva i prezzi</button></section>
      : old ? <p className="msg bad" data-sospese>Sospese: l'ultimo prezzo è del {day(last!)}. Torneranno con prezzi più recenti.</p> : <>{O.top.length > 1 && <Order on={O.ranked} />}{one.slice(0, 3).map((i) => <Tile key={i.id} i={i} />)}{!one.length && s.ready > 0 && <p className="msg">Nessuna azienda supera il voto minimo di 60. Va bene così: non serve comprare per forza.</p>}{one.length > 3 && <details className="card"><summary>{one.length === 4 ? 'Un’altra azienda' : `Altre ${one.length - 3} aziende`}</summary>{one.slice(3).map((i) => <Tile key={i.id} i={i} />)}</details>}<Outs l={s.out} /></>}
    {hide.length > 0 && <button className="plain" onClick={async () => { await saveSetting(db, 'ideenascoste', []); await refresh(); }}>Mostra di nuovo le {hide.length} nascoste</button>}
    <section className="card"><details><summary>Come nasce il voto</summary><p><strong>Fondi.</strong> Cosa ti manca 35%, effetto sulle oscillazioni 25%, durata 20%, costo 10%, solidità 10%. L'elenco è di 10 fondi ampi, grandi ed economici. In cima ne metto uno per tipo, solo con almeno 60.</p><p><strong>Aziende.</strong> Bilancio 30%, prezzo rispetto agli utili 25%, crescita 20%, andamento 15%, oscillazioni 10%. Guardo solo le aziende dell'elenco pubblico dell'app, non tutta la Borsa.</p><p><strong>Se manca un dato</strong> quella voce resta non misurabile e il voto usa solo le altre. Sotto il 60% di dati non do un voto.</p><p>Il voto dice quanto un'idea rispetta questi criteri, non quanto renderà. Le oscillazioni passate possono cambiare, e i calcoli non correggono il cambio tra euro e dollaro.</p><p className="note">La regola è uguale per tutti e non sono un consulente abilitato. Costi e dimensioni dei fondi sono di {PICKED}: ricontrollali nella scheda su Fineco.</p></details></section>
    </div></details>
    {ask && x && <Sheet title={ask.name} close={() => setAsk(null)}><CanI db={db} data={data} refresh={refresh} x={x} seed={{ name: ask.name, cls: ask.cls, kind: ask.pick ? 'monthly' : 'once', years: YEARS[span] }} /></Sheet>}</>;
}
const Outs = ({ l }: { l: Out[] }) => l.length ? <details className="card"><summary>Scartati: {l.length}, e perché</summary>{l.map((o) => <div className="row" key={o.name}><span>{o.name}<small>{o.why}</small></span></div>)}</details> : null;
const Order = ({ on }: { on: boolean }) => <p className="note" data-classifica={on ? 'si' : 'no'}>{on ? 'In ordine di voto. L’ordine resta lo stesso anche cambiando di un quarto il peso di ogni criterio.' : 'In ordine alfabetico, non è una classifica: cambiando di poco il peso dei criteri l’ordine cambierebbe.'}</p>;
function IdeaCard({ i, ask, drop, same, last }: { i: Idea; same?: string[]; last?: string; ask?: () => void; drop: () => void }) {
  const n = i.score; const tone = n === null ? 'low' : n >= 75 ? 'ok' : n >= 60 ? 'mid' : 'low'; const p = i.pick;
  return <section className="card" data-idea={i.id}><div className="tiphead"><h2>{i.name}</h2><span className={'mark ' + tone}>{n ?? '–'}<small>{n === null ? 'senza voto' : 'su 100'}</small></span></div><p className="note">{i.cls}. {i.cover === 100 ? 'Voto tutto retto da dati.' : `Voto retto da dati per il ${i.cover}%: con la parte mancante andrebbe da ${i.low} a ${i.high}.`}</p>{!!same?.length && <p className="note">Quasi alla pari: {same.join(', ')}.</p>}{i.why.map((t) => <p key={t}>{t}</p>)}<p><strong>Contro.</strong> {i.con}</p>
    {i.effect && !p && <p className="note">{i.effect.after > i.effect.before ? 'Farebbe oscillare di più il tuo portafoglio.' : 'Non aumenterebbe le oscillazioni del tuo portafoglio.'}</p>}
    {p && <div className="row"><span>{p.ticker}<small>ISIN {p.isin}</small></span><span className="right"><strong>{p.ter.toFixed(2).replace('.', ',')}%</strong><small>costo annuo</small></span></div>}{p && <p className="note">Su 1.000 € paghi circa {euro(Math.round(p.ter * 1000))} all'anno, già tolti dal prezzo.</p>}
    {i.card && <Outlook c={i.card} />}
    <BasisLine b={{ date: p ? (last && i.effect ? last : '2026-12-27') : last ?? today(), from: 'prezzi', trust: i.cover === 100 ? 'media' : 'bassa', flip: p ? 'Titoli nuovi nel portafoglio, una durata diversa o prezzi che cambiano le oscillazioni.' : 'Un nuovo bilancio, un prezzo molto diverso o una causa legale.' }} />
    <details><summary>Il voto, voce per voce</summary>{i.parts.map((k) => <div className="row" key={k.name}><span>{k.name}<small>{k.why}</small></span><strong>{k.score ?? <small>non misurabile</small>}</strong></div>)}{i.facts?.quarter && <p className="note">Bilancio aggiornato al {day(i.facts.quarter)}, fonte Alpha Vantage.</p>}{i.card && !i.card.s.same && <p className="note">I prezzi sono di {i.card.s.sym}, un titolo simile quotato in America.</p>}</details>
    {ask && <button onClick={ask}>{p ? 'Posso farci un PAC?' : 'Posso comprarla?'}</button>}<button className="plain" onClick={drop}>Non mi interessa</button></section>;
}
