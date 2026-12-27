import { useState } from 'react';
import { carry, propose, setAside, statusOf, type Budget, type Status } from '../core/budget';
import type { Item } from '../core/categories';
import { monthName, sum } from '../core/dates';
import { day, parseCents, today } from '../core/money';
import { saveCategory, saveSetting } from '../core/store';
import { extrasOf } from './Forecast';
import { roundUp } from '../core/round';
import { Amt, CatIcon, Meter, Seg, Sheet, Switch, type View } from './kit';
import { Trips } from './Trips';
import type { Data } from './useData';

/** I budget nuovi, piu' i vecchi limiti scritti su una singola categoria. */
export function budgetsOf(d: Data): Budget[] {
  const l = (d.settings.get('budget') as Budget[] | undefined) ?? []; const used = new Set(l.flatMap((b) => b.cats));
  return [...l, ...d.cats.filter((c) => c.budget && c.group === 'spesa' && !used.has(c.id)).map((c): Budget => ({ id: 'cat:' + c.id, name: c.name, cats: [c.id], cents: c.budget!, from: today().slice(0, 7), old: true }))];
}
/** Il mese da mostrare e' quello degli ultimi movimenti: un mese senza dati sembrerebbe a spesa zero. */
export const budgetMonth = (d: Data) => { const a = d.seen?.slice(0, 7), t = today().slice(0, 7); return a && a < t ? a : t; };
function Rounding({ data }: { data: Data }) {
  const [k, setK] = useState<'1' | '2' | '5'>('1'); const r = roundUp(data.items, data.cats, data.full, Number(k) * 100); if (!r || !r.month) return null;
  return <section className="card" id="arrotonda"><h2>Risparmiare con gli spiccioli</h2><p>Arrotondando ogni spesa metteresti da parte</p><Seg label="Arrotonda a" value={k} onChange={setK} options={{ 1: 'a 1 €', 2: 'a 2 €', 5: 'a 5 €' }} /><div className="big"><Amt c={r.month} /></div><small>al mese, <Amt c={r.year} /> all'anno, su circa {r.n} spese al mese</small><p className="note">L'app non sposta soldi: per farlo, imposta un bonifico fisso di questa cifra verso il salvadanaio o il PAC.</p></section>;
}
export const statuses = (d: Data): Status[] => budgetsOf(d).map((b) => statusOf(b, { items: d.items, full: d.full, rec: d.rec, asOf: d.asOf ?? today(), today: today(), ym: budgetMonth(d) }));
const COLOR = { ok: 'var(--acc)', attento: 'var(--gold)', oltre: 'var(--hot)' } as const;
export function BudgetRow({ s, data, pick }: { s: Status; data: Data; pick: () => void }) {
  const c = data.cats.find((x) => x.id === s.b.cats[0]); const n = s.top > 0 ? Math.round((s.spent / s.top) * 100) : 100;
  return <div className="bud" data-budget={s.b.name} data-state={s.state}><button className="mv" onClick={pick}><CatIcon c={c} /><span className="grow">{s.b.name}<small><Amt c={s.spent} /> su <Amt c={s.top} />, {n}%</small></span><span className="right"><strong className={s.left < 0 ? 'down' : ''}><Amt c={Math.abs(s.left)} /></strong><small>{s.left < 0 ? 'in più' : 'restano'}</small></span></button><Meter v={s.spent} max={s.top} color={COLOR[s.state]} />
    {s.state !== 'oltre' && s.due > 0 && <small>Devono ancora uscire <Amt c={s.due} /> di pagamenti fissi.</small>}{s.state === 'ok' && s.perDay > 0 && <small>Fino a fine mese: <Amt c={Math.floor(s.perDay / 100) * 100} /> al giorno.</small>}{s.state === 'attento' && <small className="alert">{s.free < 0 ? 'Con i pagamenti fissi in arrivo non basta.' : 'Stai spendendo più in fretta del mese.'}</small>}</div>;
}
export function Budgets({ db, data, refresh, open: openMove }: View & { open: (i: Item) => void }) {
  const [edit, setEdit] = useState<(Budget & { text: string }) | null>(null); const [cover, setCover] = useState<Status | null>(null); const [msg, setMsg] = useState(''); const ym = budgetMonth(data); const st = statuses(data); const list = st.map((s) => s.b); const ideas = propose(data.items, data.cats, data.full, list.flatMap((b) => b.cats), ym);
  const top = sum(st.map((s) => s.top)), spent = sum(st.map((s) => s.spent));
  /** Salvare riunisce anche i vecchi limiti: da qui in poi vivono in un posto solo. */
  const save = async (l: Budget[]) => { await saveSetting(db, 'budget', l.map(({ old: _, ...b }) => b)); for (const c of data.cats) if (c.budget) await saveCategory(db, { ...c, budget: null }); await refresh(); };
  const open = (b: Budget) => { setMsg(''); setEdit({ ...b, text: b.cents ? (b.cents / 100).toFixed(2).replace('.', ',') : '' }); }; const cents = edit ? parseCents(edit.text) : null; const others = new Map(list.filter((b) => b.id !== edit?.id).flatMap((b) => b.cats.map((c) => [c, b.name] as const)));
  const move = async (to: Status, from: Status, c: number) => { const step = (b: Budget, x: number): Budget => ({ ...b, moves: { ...b.moves, [ym]: (b.moves?.[ym] ?? 0) + x } }); await save(list.map((b) => (b.id === to.b.id ? step(b, c) : b.id === from.b.id ? step(b, -c) : b))); setCover(null); setMsg('Fatto: hai coperto lo sforamento.'); };
  return <>
    {st.length > 0 && <section className="card" id="budget"><small>Restano per {monthName(ym)}</small><div className={'big' + (spent > top ? ' down' : '')}><Amt c={top - spent} /></div><Meter v={spent} max={top} color={spent > top ? 'var(--hot)' : undefined} /><small><Amt c={spent} /> su <Amt c={top} />{data.asOf && data.asOf < today() ? `, movimenti fino al ${day(data.asOf)}` : ''}</small></section>}
    {msg && <p className="msg" role="status">{msg}</p>}
    {st.length > 0 && <section className="card">{st.map((s) => <div key={s.b.id}><BudgetRow s={s} data={data} pick={() => open(s.b)} />{s.left < 0 && st.some((o) => o.free > 0) && <button className="plain" onClick={() => setCover(s)}>Copri con un altro budget</button>}</div>)}</section>}
    {ideas.length > 0 && <section className="card" id="idee-budget"><h2>{st.length ? 'Altri budget possibili' : 'Creo io i budget?'}</h2><p>Partono da quanto spendi di solito in un mese. Poi li cambi quando vuoi.</p>{ideas.map((b) => <div className="row" key={b.id}><span>{b.name}</span><strong><Amt c={b.cents} /></strong></div>)}<button onClick={async () => { await save([...list, ...ideas.map((b) => ({ ...b, id: 'n' + b.id + Date.now().toString(36) }))]); setMsg('Budget creati. Tocca un budget per cambiarlo.'); }}>{ideas.length === 1 ? 'Crea questo budget' : `Crea questi ${ideas.length} budget`}</button></section>}
    {!st.length && !ideas.length && <p className="note">Dopo due mesi completi di movimenti ti propongo i budget dalle tue spese.</p>}
    <button className="second" onClick={() => open({ id: 'n' + Date.now().toString(36), name: '', cats: [], cents: 0, from: ym })}>Nuovo budget</button>
    <Trips db={db} data={data} refresh={refresh} open={openMove} />
    <Aside data={data} /><Rounding data={data} />
    {edit && <Sheet title={edit.name || 'Nuovo budget'} close={() => setEdit(null)}><label className="field">Nome<input id="bud-nome" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label><label className="field">Limite al mese, €<input id="bud-limite" inputMode="decimal" value={edit.text} onChange={(e) => setEdit({ ...edit, text: e.target.value })} /></label>
      <h3>Quali categorie comprende</h3><div className="chips">{data.cats.filter((c) => c.group === 'spesa').map((c) => <button key={c.id} aria-pressed={edit.cats.includes(c.id)} disabled={others.has(c.id)} title={others.get(c.id)} onClick={() => setEdit({ ...edit, cats: edit.cats.includes(c.id) ? edit.cats.filter((x) => x !== c.id) : [...edit.cats, c.id] })}>{c.name}</button>)}</div>{others.size > 0 && <p className="note">Quelle spente sono già in un altro budget.</p>}
      <Switch id="bud-riporto" on={!!edit.roll} label="Porta al mese dopo quello che avanza o manca" onChange={() => setEdit({ ...edit, roll: !edit.roll, from: edit.roll ? edit.from : ym })} />{edit.roll && carry(edit, data.items, data.full, ym) !== 0 && <p className="note">Riporto attuale: <Amt c={carry(edit, data.items, data.full, ym)} sign />.</p>}
      <button disabled={!edit.name.trim() || !edit.cats.length || !cents || cents <= 0} onClick={async () => { const { text: _, old, ...b } = edit; const n: Budget = { ...b, id: old ? 'n' + Date.now().toString(36) : b.id, name: b.name.trim(), cents: cents! }; await save(list.some((x) => x.id === edit.id) ? list.map((x) => (x.id === edit.id ? n : x)) : [...list, n]); setEdit(null); }}>Salva il budget</button>{list.some((b) => b.id === edit.id) && <button className="danger" onClick={async () => { await save(list.filter((b) => b.id !== edit.id)); setEdit(null); }}>Elimina il budget</button>}</Sheet>}
    {cover && <Sheet title={`Copri ${cover.b.name}`} close={() => setCover(null)}><p>Hai speso <Amt c={-cover.left} /> più del limite. Da quale budget li prendo? Vale solo per {monthName(ym)}.</p>{st.filter((o) => o.b.id !== cover.b.id && o.free > 0).sort((a, b) => b.free - a.free).map((o) => { const c = Math.min(o.free, -cover.left); return <button className="mv" key={o.b.id} data-cover={o.b.name} onClick={() => move(cover, o, c)}><CatIcon c={data.cats.find((x) => x.id === o.b.cats[0])} /><span className="grow">{o.b.name}<small>liberi <Amt c={o.free} /></small></span><strong><Amt c={c} /></strong></button>; })}<p className="note">Non sposta soldi veri: cambia solo i limiti.</p></Sheet>}</>;
}
function Aside({ data }: { data: Data }) {
  const s = setAside(data.rec, extrasOf(data).filter((e) => e.yearly)); if (!s.l.length) return null;
  return <section className="card" id="accantona"><h2>Spese che non arrivano ogni mese</h2><p>Mettendo da parte <strong><Amt c={s.monthly} /></strong> al mese non ti colgono di sorpresa.</p>{s.l.map((x) => <div className="row" key={x.label + x.date}><span>{x.label}<small>prossima il {day(x.date)}, <Amt c={x.monthly} /> al mese</small></span><strong><Amt c={x.cents} /></strong></div>)}</section>;
}
