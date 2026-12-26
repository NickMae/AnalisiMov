import { useState } from 'react';
import { inMonth, totals } from '../core/analysis';
import { addDays, sum } from '../core/dates';
import { NONE, project, suggest } from '../core/invest';
import { day, parseCents, today } from '../core/money';
import { EVERY, instalments, pacMonthly, status, upcoming, type Pac } from '../core/pac';
import { saveSetting } from '../core/store';
import { Amt, Empty, Meter, pct, Sheet, type View } from './kit';
import type { OpSeed } from './Invest';

export const pacsOf = (d: View['data']) => (d.settings.get('pac') as Pac[] | undefined) ?? [];
const Y = [5, 10, 20];
export function Pacs({ db, data, refresh, register }: View & { register: (o: OpSeed) => void }) {
  const list = pacsOf(data); const now = today(); const [edit, setEdit] = useState<Pac | 'new' | null>(null); const [rate, setRate] = useState('4');
  const put = async (l: Pac[]) => { await saveSetting(db, 'pac', l); await refresh(); };
  if (!list.length) return <><Empty title="I tuoi piani di accumulo"><p>Per ogni PAC scrivi titolo, conto, rata, frequenza e commissione. L'app calcola prossime rate, versato, costi e peso sul portafoglio.</p><button onClick={() => setEdit('new')}>Aggiungi un PAC</button></Empty>{edit && <PacSheet db={db} data={data} refresh={refresh} pac={null} save={put} close={() => setEdit(null)} />}</>;
  const st = list.map((p) => ({ p, s: status(p, now) })).sort((a, b) => Number(b.s.live) - Number(a.s.live) || b.s.monthly - a.s.monthly); const m = pacMonthly(list, now); const soon = upcoming(list, now, addDays(now, 30)); const row = new Map(data.holdings.rows.map((r) => [r.name, r]));
  const full = data.full.slice(-6); const left = full.length ? Math.round(sum(full.map((k) => { const t = totals(inMonth(data.items, k), data.cats); return t.in - t.out; })) / full.length) : null; const fees = Math.round(sum(st.map((x) => x.s.feeYear)));
  const cls = new Map<string, number>(); for (const { p, s } of st) if (s.monthly) { const c = row.get(p.name)?.cls ?? suggest(p.name) ?? NONE; cls.set(c, (cls.get(c) ?? 0) + s.monthly); } const g = Number(rate.replace(',', '.'));
  return <><section className="card"><small>Investi con i PAC</small><div className="big"><Amt c={m} /></div><p>in media al mese, <Amt c={m * 12} /> all'anno.{left !== null && left > 0 && m > 0 ? ` È il ${pct((m / left) * 100, 0)} di quanto ti resta in media ogni mese.` : ''}</p>{fees > 0 && <div className="row"><span>Commissioni sulle rate</span><strong><Amt c={fees} /> /anno</strong></div>}<div className="row"><span>Versato finora, secondo i piani</span><strong><Amt c={sum(st.map((x) => x.s.paid))} /></strong></div></section>
    {soon.length > 0 && <section className="card"><h2>Prossimi 30 giorni</h2>{soon.map((x) => <div className="row" key={x.pac.id + x.date}><span>{x.pac.name}<small>{day(x.date)}, {data.names.get(x.pac.account) ?? 'conto eliminato'}</small></span><strong><Amt c={x.cents + x.pac.fee} /></strong></div>)}<p className="note">Commissioni comprese. Se il giorno è festivo la banca esegue di solito il primo giorno utile.</p></section>}
    <button onClick={() => setEdit('new')}>Aggiungi un PAC</button>
    {st.map(({ p, s }) => { const r = row.get(p.name); const last = instalments(p, p.start, now).at(-1); return <section className="card" key={p.id} data-pac={p.name}><h2>{p.name}</h2><p className="note">{data.names.get(p.account) ?? 'Conto eliminato'}{s.over ? ', terminato' : s.stop ? ', in pausa' : ''}</p>
      <div className="row"><span>Rata<small>{EVERY[p.every]}</small></span><strong><Amt c={s.cents} /></strong></div>{s.next && <div className="row"><span>Prossima rata</span><strong>{day(s.next.date)}</strong></div>}
      <div className="row"><span>Versato secondo il piano<small>{s.count} rate dal {day(p.start)}</small></span><strong><Amt c={s.paid} /></strong></div>{p.fee > 0 && <div className="row"><span>Commissione<small>{pct(s.feePct, 2)} di ogni rata</small></span><strong><Amt c={p.fee} /></strong></div>}{p.end && <div className="row"><span>Fine</span><strong>{day(p.end)}</strong></div>}
      {r ? <><div className="row"><span>In portafoglio oggi<small>{r.qty} quote, peso {pct(r.w)}</small></span><strong>{r.value === null ? 'non stimabile' : <Amt c={r.value} />}</strong></div><div className="row"><span>Guadagno del titolo<small>Comprende anche acquisti fuori dal PAC</small></span><strong className={r.gain < 0 ? 'down' : 'up'}><Amt c={r.gain} sign /></strong></div></> : <p className="note">Non è tra i titoli dell'ultimo screenshot: quando comparirà con lo stesso nome vedrai qui valore e guadagno.</p>}
      {p.steps.length > 1 && <details><summary>Importi nel tempo</summary>{p.steps.map((x) => <div className="row" key={x.from}><span>dal {day(x.from)}</span><strong><Amt c={x.cents} /></strong></div>)}</details>}{p.note && <p className="note">{p.note}</p>}
      <div className="two"><button className="second" onClick={() => setEdit(p)}>Modifica</button>{!s.over && <button className="second" onClick={() => put(list.map((x) => (x.id !== p.id ? x : s.stop ? { ...x, pauses: x.pauses.flatMap((q) => (q.to ? [q] : q.from >= now ? [] : [{ ...q, to: addDays(now, -1) }])) } : { ...x, pauses: [...x.pauses, { from: now }] })))}>{s.stop ? 'Riprendi' : 'Metti in pausa'}</button>}</div>
      {last && <button className="plain" onClick={() => register({ name: p.name, date: last.date, cents: last.cents, fee: p.fee })}>Registra l'ultima rata tra le operazioni</button>}</section>; })}
    {cls.size > 0 && <section className="card"><h2>Dove vanno i nuovi soldi</h2>{[...cls].sort((a, b) => b[1] - a[1]).map(([c, v]) => <div className="cat" key={c}><div className="row"><span>{c}</span><strong>{pct((v / m) * 100, 0)}</strong></div><Meter v={v} max={m} /></div>)}</section>}
    {m > 0 && <section className="card"><h2>Se continui così</h2><label className="field">Rendimento annuo ipotizzato %<input id="pac-ipotesi" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} /></label>{rate.trim() && g > -50 && g < 30 ? Y.map((y) => <div className="row" key={y}><span>Tra {y} anni<small>versati <Amt c={m * 12 * y} /></small></span><strong><Amt c={project(0, m, y, g).at(-1)!} /></strong></div>) : <p className="msg bad">Scrivi una percentuale come 4 o 4,5</p>}<p className="note">Solo le nuove rate, senza tasse e inflazione. È un'ipotesi: i mercati possono anche perdere.</p></section>}
    <p className="note">Il PAC descrive il piano, non aggiunge soldi al patrimonio: valori e quote arrivano dagli screenshot.</p>
    {edit && <PacSheet db={db} data={data} refresh={refresh} pac={edit === 'new' ? null : edit} save={put} close={() => setEdit(null)} />}</>;
}
function PacSheet({ data, pac, save, close }: View & { pac: Pac | null; save: (l: Pac[]) => Promise<void>; close: () => void }) {
  const list = pacsOf(data); const now = today(); const f = (c: number) => (c / 100).toFixed(2).replace('.', ',');
  const [o, setO] = useState({ name: pac?.name ?? '', account: pac?.account ?? data.finIds[0], cents: pac ? f(status(pac, now).cents) : '', every: pac?.every ?? 1, start: pac?.start ?? '', end: pac?.end ?? '', fee: pac?.fee ? f(pac.fee) : '', note: pac?.note ?? '', from: now }); const [err, setErr] = useState('');
  const set = (k: keyof typeof o) => (e: { target: { value: string } }) => setO({ ...o, [k]: k === 'every' ? Number(e.target.value) : e.target.value }); const cents = parseCents(o.cents); const changed = !!pac && cents !== null && cents !== status(pac, now).cents;
  const done = async () => {
    const fee = o.fee.trim() ? parseCents(o.fee) : 0;
    if (!o.name.trim()) return setErr('Scegli o scrivi il titolo'); if (cents === null || cents <= 0) return setErr('Scrivi la rata come 100 o 100,00'); if (fee === null || fee < 0) return setErr('Scrivi la commissione come 2,95'); if (!o.start) return setErr('Indica la data della prima rata'); if (o.end && o.end < o.start) return setErr('La fine viene prima dell’inizio'); if (changed && !o.from) return setErr('Indica da quando vale la nuova rata');
    const old = pac ? pac.steps.filter((s) => s.from > pac.start || s === pac.steps[0]) : []; let steps = old.length ? [{ ...old[0], from: o.start }, ...old.slice(1).filter((s) => s.from > o.start)] : [{ from: o.start, cents }];
    if (changed) steps = o.from <= o.start ? [{ from: o.start, cents }] : [...steps.filter((s) => s.from < o.from), { from: o.from, cents }];
    const p: Pac = { id: pac?.id ?? 'p' + Date.now().toString(36), name: o.name.trim(), account: o.account, start: o.start, every: o.every, end: o.end || undefined, fee, note: o.note.trim() || undefined, steps, pauses: pac?.pauses ?? [] };
    await save(pac ? list.map((x) => (x.id === p.id ? p : x)) : [...list, p]); close();
  };
  return <Sheet title={pac ? 'Modifica PAC' : 'Nuovo PAC'} close={close}><label className="field">Titolo<input id="pac-nome" list="pac-titoli" value={o.name} onChange={set('name')} /></label><datalist id="pac-titoli">{data.holdings.rows.map((r) => <option key={r.name} value={r.name} />)}</datalist><p className="note">Se lo hai già, scegli lo stesso nome dall'elenco: così lo collego a valore e guadagno.</p>
    {data.finIds.length > 1 && <label className="field">Conto<select id="pac-conto" value={o.account} onChange={set('account')}>{data.finIds.map((id) => <option key={id} value={id}>{data.names.get(id)}</option>)}</select></label>}
    <label className="field">Rata €<input id="pac-rata" value={o.cents} onChange={set('cents')} /></label>{changed && <label className="field">La nuova rata vale dal<input type="date" id="pac-dal" value={o.from} onChange={set('from')} /></label>}
    <label className="field">Frequenza<select id="pac-freq" value={o.every} onChange={set('every')}>{Object.entries(EVERY).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
    <label className="field">Prima rata<input type="date" id="pac-inizio" value={o.start} onChange={set('start')} /></label><p className="note">Il giorno del mese vale anche per le rate successive.</p><label className="field">Ultima rata, facoltativa<input type="date" id="pac-fine" value={o.end} onChange={set('end')} /></label>
    <label className="field">Commissione per rata €, facoltativa<input id="pac-fee" value={o.fee} onChange={set('fee')} /></label><label className="field">Note<input id="pac-note" value={o.note} onChange={set('note')} /></label>{err && <p className="msg bad" role="alert">{err}</p>}<button onClick={done}>Salva il PAC</button>
    {pac && <button className="plain" onClick={async () => { if (confirm('Eliminare questo PAC? I titoli in portafoglio restano.')) { await save(list.filter((x) => x.id !== pac.id)); close(); } }}>Elimina</button>}</Sheet>;
}
