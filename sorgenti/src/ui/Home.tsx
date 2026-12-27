import { Fragment, useState, type ReactNode } from 'react';
import { byCategory, inMonth, totals } from '../core/analysis';
import { answer, EXAMPLES, type Answer, type World } from '../core/ask';
import { spendable } from '../core/cashflow';
import { unknown } from '../core/categories';
import { addDays, diffDays, monthName, sum } from '../core/dates';
import { byClass, NONE } from '../core/invest';
import { day, today } from '../core/money';
import { nextOne } from '../core/pac';
import type { Pair } from '../core/reconcile';
import { decide, saveSetting } from '../core/store';
import { isFineco, JAR } from '../core/wealth';
import { label } from './Accounts';
import { BudgetRow, statuses } from './Budgets';
import { flow3, Near, SpendCard } from './Forecast';
import { unlinked } from './History';
import { Amt, Empty, HUES, Line, pct, Pie, Seg, Sheet, Switch, Tile, type Slice, type View } from './kit';
import type { Mkt } from './Market';
import { NowCard } from './Now';
import { pacsOf, pending } from './Pacs';
import { hitsNow, watchText } from './PortMap';
import { splitTips } from './Tips';
import type { Data } from './useData';
import { judge, type Judged } from './Verdicts';

export function Home({ db, data, refresh, go, m }: View & { go: (t: string) => void; m: Mkt }) {
  const [span, setSpan] = useState<'m' | 't' | 'a' | 'x'>('t'); const [picked, setWhat] = useState<'tutto' | 'banca' | null>(null); const [sheet, setSheet] = useState<'dettaglio' | 'spendo' | 'ordine' | null>(null);
  const { lines, fineco: f, folio, items, cats, seen } = data;
  if (!items.length && !folio) return <><h1>Benvenuto</h1><Empty title="Importa i primi dati"><p>Serve l'Excel "Lista Operazioni" di Intesa. Poi aggiungi gli screenshot, o una registrazione dello schermo, di Fineco e scrivi i saldi.</p><button onClick={() => go('importa')}>Importa</button></Empty></>;
  const missing = lines.filter((l) => l.cents === null).map((l) => (isFineco(l.id) && data.each.get(l.id)?.titles ? 'la liquidità di ' + label(l.id, data.names) : 'il saldo di ' + label(l.id, data.names)));
  const ym = seen?.slice(0, 7) ?? today().slice(0, 7); const now = inMonth(items, ym); const t = totals(now, cats);
  // Con pochi giorni di valori Fineco il patrimonio completo sarebbe una riga piatta: finche' non ha un mese di storia si apre su Intesa.
  const days = data.worth.length > 1 ? diffDays(data.worth[0].d, data.worth.at(-1)!.d) : 0; const short = days < 30 && data.bank.length > data.worth.length; const what = picked ?? (short ? 'banca' : 'tutto');
  const src = what === 'tutto' && data.worth.length > 1 ? data.worth : data.bank; const end = src.at(-1)?.d; const from = end ? { m: addDays(end, -30), t: addDays(end, -91), a: addDays(end, -365), x: '0' }[span] : '0'; const pts = src.filter((p) => p.d >= from);
  const pacs = pacsOf(data).map((p) => ({ p, n: nextOne(p, today()) })).filter((x) => x.n).sort((a, b) => a.n!.date.localeCompare(b.n!.date));
  const three = flow3(data); const flow = three?.x ?? null; const plan = three?.f; const sure = plan && plan.trust !== 'insufficiente'; const close = sure ? plan.months.find((x) => x.ym === today().slice(0, 7)) : undefined; const left = flow ? spendable(flow, today()) : null;
  const advice = splitTips(data).live.map((x) => x.t); const worthIt = sum(advice.map((x) => x.year)); const judged = judge(data, m); const spend = byCategory(now, cats).filter((x) => x.cents > 0); const top = spend.slice(0, 5), other = sum(spend.slice(5).map((x) => x.cents)); const gain = folio && folio.value - folio.gain > 0 ? (folio.gain / (folio.value - folio.gain)) * 100 : null;
  const buds = statuses(data).sort((a, b) => RANK.indexOf(a.state) - RANK.indexOf(b.state) || b.spent / (b.top || 1) - a.spent / (a.top || 1)); const cfg = (data.settings.get('home') as { order?: Block[]; off?: Block[] } | undefined) ?? {}; const order = arrange(cfg.order); const off = cfg.off ?? []; const on = order.filter((k) => !off.includes(k));
  const blocks: Record<Block, ReactNode> = {
    riquadri: <div className="tiles" id="cruscotto">
      {left && <Tile id="t-spendo" tone={left.left < 0 ? 'pink' : 'teal'} label={left.left < 0 ? 'Oltre il solito' : 'Puoi ancora spendere'} value={<Amt c={Math.round(Math.abs(left.left) / 100) * 100} />} note={left.left > 0 ? <>≈ <Amt c={Math.round(left.perDay / 100) * 100} /> al giorno</> : 'questo mese'} go={() => setSheet('spendo')} />}
      {items.length > 0 && <Tile tone="orange" label={`Uscite di ${monthName(ym).split(' ')[0]}`} value={<Amt c={t.out} />} note={<>entrate <Amt c={t.in} /></>} go={() => go('spese')} />}
      {folio && <Tile tone="blue" label={folio.gain < 0 ? 'I titoli perdono' : 'I titoli guadagnano'} value={<Amt c={folio.gain} sign />} note={gain !== null ? `${pct(gain)} da quando li hai` : undefined} go={() => go('investi')} />}
      {close && <Tile tone="violet" label="A fine mese avrai" value={<Near c={close.end} />} note={`affidabilità ${plan!.trust}`} go={() => go('simula')} />}
      {pacs[0] && <Tile tone="slate" label="Prossimo PAC" value={<Amt c={pacs[0].n!.cents} />} note={`${day(pacs[0].n!.date)}, ${pacs[0].p.name}`} go={() => go('investi')} />}
      {worthIt > 0 && <Tile tone="teal" label="Puoi risparmiare" value={<>≈ <Amt c={worthIt} /></>} note={`all'anno, ${advice.length} ${advice.length === 1 ? 'consiglio' : 'consigli'}`} go={() => go('consigli')} />}</div>,
    completa: <Todo data={data} go={go} />,
    budget: buds.length > 0 ? <section className="card" id="budget-home"><h2>Budget</h2>{buds.slice(0, 3).map((b) => <BudgetRow key={b.b.id} s={b} data={data} pick={() => go('budget')} />)}<button className="second" onClick={() => go('budget')}>{buds.length > 3 ? `Vedi tutti e ${buds.length}` : 'Apri i budget'}</button></section> : data.full.length >= 2 && <section className="card" id="budget-home"><h2>Budget</h2><p>Un limite per le spese di ogni mese, calcolato da quanto spendi di solito.</p><button className="second" onClick={() => go('budget')}>Guarda la proposta</button></section>,
    torta: spend.length > 0 && <section className="card" id="torta-spese"><h2>Dove sono andati i soldi a {monthName(ym).split(' ')[0]}</h2><Pie title="Spese per categoria" center={<><strong className="amt-line"><Amt c={sum(spend.map((x) => x.cents))} /></strong><small>uscite</small></>} slices={[...top.map((x) => ({ label: x.cat.name, cents: x.cents, color: x.cat.color, cat: x.cat, pick: () => go('spese') })), ...(other > 0 ? [{ label: 'Il resto', cents: other, color: '#9AA8A4', pick: () => go('spese') }] : [])]} /></section>,
    chiedi: <AskBox data={data} judged={judged} left={left} pacs={pacs.map((x) => ({ name: x.p.name, date: x.n!.date, cents: x.n!.cents }))} go={go} /> };
  return <>
    <section className="hero"><h1>Patrimonio{missing.length ? ' parziale' : f.exact ? '' : ' stimato'}</h1><div className="big"><Amt c={data.total} /></div>
      {pts.length > 1 && <p><span className={pts.at(-1)!.v < pts[0].v ? 'less' : 'more'}><Amt c={pts.at(-1)!.v - pts[0].v} sign /></span> dal {day(pts[0].d)}{what === 'banca' || data.worth.length < 2 ? ', solo conti Intesa' : ''}</p>}
      {f.pension !== null ? <Switch id="con-pensione" on={data.withPension} label={data.withPension ? 'Fondo pensione compreso' : 'Fondo pensione escluso'} onChange={async () => { await saveSetting(db, 'pensione', !data.withPension); await refresh(); }} /> : data.finecoSeries.length > 0 && <button className="onhero" onClick={() => go('conti')}>Scrivi quanto vale il fondo pensione, per includerlo o escluderlo</button>}
      {missing.length > 0 && <button className="onhero" onClick={() => go('conti')}>Manca {missing.join(', ')}</button>}
      <button className="heroact" id="dettaglio" onClick={() => setSheet('dettaglio')}>Vedi com'è diviso</button></section>
    <NowCard db={db} data={data} refresh={refresh} m={m} go={go} />
    {pts.length > 1 && <section className="card" id="andamento"><h2>{what === 'tutto' && data.worth.length > 1 ? 'Andamento del patrimonio' : 'Andamento dei conti Intesa'}</h2>
      {pts.length > 1 && <Line points={pts} name={what === 'tutto' && data.worth.length > 1 ? 'Patrimonio' : 'Conti Intesa'} />}
      {pts.length > 1 && <Seg label="Periodo" value={span} onChange={setSpan} options={{ m: 'Mese', t: '3 mesi', a: 'Anno', x: 'Tutto' }} />}
      {data.worth.length > 1 && data.bank.length > data.worth.length && <Seg label="Serie" value={what} onChange={setWhat} options={{ banca: 'Conti Intesa', tutto: 'Patrimonio' }} />}
      {short && data.finecoSeries.length > 0 && <p className="note">Il patrimonio con Fineco si può disegnare solo dal {day(data.finecoSeries[0].d)}, primo valore noto. Si allunga ogni volta che aggiorni i titoli.</p>}</section>}
    <div className="two"><button className="second" onClick={() => go('importa')}>Aggiorna i dati</button><button className="second" onClick={() => go('simula')}>Simula il futuro</button></div>
    {data.outcome.open.length > 0 && <section className="card warn"><h2>Da confermare: {data.outcome.open.length}</h2><p>Finché non decidi, contano separatamente e i totali sono provvisori.</p>{data.outcome.open.slice(0, 5).map((p) => <Confirm key={p.key} p={p} act={async (k, y) => { await decide(db, k, y); await refresh(); }} />)}{data.outcome.open.length > 5 && <p>Altre {data.outcome.open.length - 5} dopo queste.</p>}</section>}
    {on.filter((k) => !LESS.includes(k)).map((k) => <Fragment key={k}>{blocks[k]}</Fragment>)}
    {on.some((k) => LESS.includes(k)) && <details className="fold" id="altri"><summary>Budget, spese e domande</summary><div className="stack">{on.filter((k) => LESS.includes(k)).map((k) => <Fragment key={k}>{blocks[k]}</Fragment>)}</div></details>}
    <button className="plain" id="personalizza" onClick={() => setSheet('ordine')}>Personalizza la Home</button>
    {sheet === 'dettaglio' && <Detail data={data} go={go} close={() => setSheet(null)} />}{sheet === 'ordine' && <Arrange order={order} off={off} close={() => setSheet(null)} save={async (o, h) => { await saveSetting(db, 'home', { order: o, off: h }); await refresh(); }} />}{sheet === 'spendo' && <Sheet title="Quanto puoi spendere" close={() => setSheet(null)}><SpendCard data={data} go={go} /></Sheet>}</>;
}
/** Riquadri utili ma mai urgenti: stanno chiusi, sotto. */
const LESS: Block[] = ['budget', 'torta', 'chiedi'];
type Block = 'riquadri' | 'completa' | 'budget' | 'torta' | 'chiedi';
const NAMES: Record<Block, string> = { riquadri: 'Riquadri colorati', completa: 'Da completare', budget: 'Budget', torta: 'Dove sono andati i soldi', chiedi: 'Chiedi all’app' }; const ALL = Object.keys(NAMES) as Block[]; const RANK = ['oltre', 'attento', 'ok'];
/** L'ordine salvato, con le sezioni nate dopo aggiunte in fondo. */
export const arrange = (o?: string[]): Block[] => { const l = (o ?? []).filter((x, i, a): x is Block => ALL.includes(x as Block) && a.indexOf(x) === i); return [...l, ...ALL.filter((x) => !l.includes(x))]; };
function Arrange({ order, off, close, save }: { order: Block[]; off: Block[]; close: () => void; save: (o: Block[], h: Block[]) => Promise<void> }) {
  const up = (i: number) => { const o = [...order]; [o[i - 1], o[i]] = [o[i], o[i - 1]]; void save(o, off); };
  return <Sheet title="Personalizza la Home" close={close}><p className="note">Accendi quello che vuoi vedere e portalo più in alto.</p>{order.map((k, i) => <div className="arr" key={k}><button className="second" aria-label={`Sposta su: ${NAMES[k]}`} disabled={i === 0} onClick={() => up(i)}>↑</button><Switch id={'casa-' + k} on={!off.includes(k)} label={NAMES[k]} onChange={() => void save(order, off.includes(k) ? off.filter((x) => x !== k) : [...off, k])} /></div>)}</Sheet>;
}
/** Il patrimonio diviso in tre modi. Le parti sommano sempre al totale mostrato in Home. */
export function slicesOf(d: Data, by: 'tipo' | 'conto' | 'titolo'): Slice[] {
  const out: Omit<Slice, 'color'>[] = []; const f = d.fineco; const pen = d.withPension ? f.pension ?? 0 : 0; const bank = d.lines.filter((l) => !isFineco(l.id) && l.cents);
  if (by === 'conto') { for (const l of bank) out.push({ label: label(l.id, d.names), cents: l.cents! }); for (const id of d.finIds) { const e = d.each.get(id); const c = e?.cents ?? e?.titles; if (c) out.push({ label: d.names.get(id) ?? 'Fineco', cents: c - (d.withPension ? 0 : e?.pension ?? 0) }); } }
  else { const isCard = (id: string) => d.cards.some((c) => c.id === id); const cash = sum(bank.filter((l) => l.id !== JAR && !isCard(l.id)).map((l) => l.cents!)); const cards = sum(bank.filter((l) => isCard(l.id)).map((l) => l.cents!)); const jar = bank.find((l) => l.id === JAR)?.cents ?? 0; out.push({ label: 'Conto corrente', cents: cash }, { label: 'Salvadanaio', cents: jar }, { label: d.cards.length > 1 ? 'Carte prepagate' : 'Carta prepagata', cents: cards }, { label: 'Liquidità su Fineco', cents: f.cash ?? 0 }); if (by === 'tipo') { for (const c of byClass(d.holdings.rows, d.holdings.other)) out.push({ label: c.cls === NONE ? 'Titoli da classificare' : c.cls, cents: c.cents }); } else { for (const r of d.holdings.rows) out.push({ label: r.name, cents: r.value ?? 0 }); out.push({ label: 'Altri titoli non elencati', cents: d.holdings.other }); } out.push({ label: 'Fondo pensione', cents: pen, note: 'vincolato' }); }
  const rest = d.total - sum(out.map((o) => o.cents)); if (Math.abs(rest) > out.length + 2 && rest > 0) out.push({ label: 'Da dividere', cents: rest, note: 'mancano screenshot o saldi' });
  return out.filter((o) => o.cents > 0).sort((a, b) => b.cents - a.cents).map((o, i) => ({ ...o, color: HUES[i % HUES.length] }));
}
function Detail({ data, go, close }: { data: Data; go: (t: string) => void; close: () => void }) {
  const [by, setBy] = useState<'tipo' | 'conto' | 'titolo'>('tipo'); const s = slicesOf(data, by); const diff = sum(s.map((x) => x.cents)) - data.total;
  return <Sheet title="Com'è diviso il patrimonio" close={close}><Seg label="Dividi per" value={by} onChange={setBy} options={{ tipo: 'Tipo', conto: 'Conto', titolo: 'Titolo' }} /><Pie key={by} title="Patrimonio" slices={s} center={<><strong className="amt-line"><Amt c={data.total} /></strong><small>{data.withPension || !data.fineco.pension ? 'totale' : 'senza pensione'}</small></>} />{Math.abs(diff) > s.length + 2 && <p className="note">La somma supera il totale di <Amt c={Math.abs(diff)} />: c'è un saldo negativo o un valore non aggiornato.</p>}<button className="second" onClick={() => go('conti')}>Controlla conti e saldi</button></Sheet>;
}
function AskBox({ data, judged, left, pacs, go }: { data: Data; judged: Judged[]; left: World['left']; pacs: World['pacs']; go: (t: string) => void }) {
  const [q, setQ] = useState(''); const [a, setA] = useState<Answer | null | undefined>(undefined);
  const run = (text: string) => { setQ(text); setA(answer(text, { items: data.items, cats: data.cats, rec: data.rec, asOf: data.asOf, today: today(), total: data.total, left, months: data.months, pacs, titlesTotal: data.holdings.total, titlesGain: data.folio?.gain ?? 0, titles: judged.map((x) => ({ name: x.r.name, value: x.r.value, gain: x.r.gain, w: x.r.w, word: x.v.word, head: x.v.head })) })); };
  return <section className="card" id="chiedi"><h2>Chiedi all'app</h2><div className="askrow"><input aria-label="La tua domanda" id="domanda" value={q} placeholder="Scrivi una domanda" enterKeyHint="search" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.currentTarget.blur(); run(q); } }} /><button disabled={q.trim().length < 3} onClick={() => run(q)}>Chiedi</button></div>
    {a === undefined && <div className="chips">{EXAMPLES.map((e) => <button key={e} onClick={() => run(e)}>{e}</button>)}</div>}{a === null && <><p id="risposta">Non ho capito. Prova con una di queste:</p><div className="chips">{EXAMPLES.map((e) => <button key={e} onClick={() => run(e)}>{e}</button>)}</div></>}
    {a && <div id="risposta" className="reply" role="status">{a.cents !== undefined && <div className="big"><Amt c={a.cents} /></div>}<p>{a.text}</p>{a.rows?.map((r, i) => <div className="row" key={i}><span>{r.label}{r.note && <small>{r.note}</small>}</span><strong><Amt c={r.cents} /></strong></div>)}{a.more && <p className="note">{a.more}</p>}{a.go && <button className="plain" onClick={() => go(a.go!)}>Approfondisci</button>}</div>}</section>;
}
function Confirm({ p, act }: { p: Pair; act: (k: string, yes: boolean) => Promise<void> }) {
  return <div className="ask"><strong><Amt c={p.keep.cents} />, corrispondenza {p.level}</strong><p>{day(p.keep.date)}: {p.keep.title}<br />{day(p.drop.date)}: {p.drop.title === 'Pagamento Pos' ? p.drop.details : p.drop.title}</p><small>{p.why}</small><div className="two"><button className="second" onClick={() => act(p.key, true)}>Stessa operazione</button><button className="second" onClick={() => act(p.key, false)}>Sono diverse</button></div></div>;
}
/** Risposte che solo l'utente puo' dare. Chiuse: non sono una priorita'. */
function Todo({ data, go }: { data: Data; go: (t: string) => void }) {
  const wait = pending(data), names = unlinked(data).length, cat = unknown(data.items).length; const l: [string, ReactNode, string, string][] = [];
  for (const h of hitsNow(data)) l.push(['prezzo' + h.r.name, watchText(h), 'È il prezzo a cui volevi essere avvisato', 'investi']); if (names) l.push(['nomi', names === 1 ? 'Un titolo da collegare' : `${names} titoli da collegare`, 'Fineco abbrevia i nomi nei movimenti', 'storico']); if (wait) l.push(['pac', wait === 1 ? 'Un acquisto è una rata del PAC?' : `${wait} acquisti sono rate del PAC?`, 'In Titoli, PAC', 'investi']); if (data.alerts.length) l.push(['avvisi', data.alerts.length === 1 ? 'Una spesa insolita' : `${data.alerts.length} spese insolite`, 'Importi alti, doppi o aumentati', 'spese']); const over = statuses(data).filter((x) => x.state === 'oltre'); if (over.length) l.push(['budget', over.length === 1 ? `Budget superato: ${over[0].b.name}` : `${over.length} budget superati`, 'Puoi coprirli con quello che avanza altrove', 'budget']); const open = data.topups.pending.length + data.topups.which.length; if (open) l.push(['ricariche', open === 1 ? 'Una ricarica della carta da abbinare' : `${open} ricariche della carta da abbinare`, 'Serve a non contarla due volte', 'conti']); if (cat) l.push(['cat', cat === 1 ? 'Un esercente senza categoria' : `${cat} esercenti senza categoria`, 'Scegli una volta, vale per sempre', 'spese']); if (data.maybe.length) l.push(['abbonamenti', data.maybe.length === 1 ? 'Un possibile abbonamento' : `${data.maybe.length} possibili abbonamenti`, 'Dimmi se torna ogni mese o ogni anno', 'fisse']); if (data.refunds.length) l.push(['rimborsi', data.refunds.length === 1 ? 'Un possibile rimborso' : `${data.refunds.length} possibili rimborsi`, 'Se lo sono, abbassano la spesa', 'spese']);
  const Row = ([k, t, w, to]: (typeof l)[number]) => <button className="mv" key={k} onClick={() => go(to)}><span className="grow">{t}<small>{w}</small></span><i className="chev" aria-hidden="true" /></button>;
  return l.length ? <section className="card" id="dafare"><details><summary>Da completare<b className="count">{l.length}</b></summary><p className="note">Piccole risposte che rendono i conti più precisi.</p>{l.map(Row)}</details></section> : null;
}
