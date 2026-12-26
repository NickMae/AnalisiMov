import { useState } from 'react';
import { byCategory, byShop, inMonth, totals } from '../core/analysis';
import { unknown, type Item } from '../core/categories';
import { addMonths, monthName, sum } from '../core/dates';
import { day } from '../core/money';
import { saveOverride, saveRule } from '../core/store';
import { Amt, Bars, Empty, Meter, pct, Seg, type View } from './kit';
import { MoveRow, MoveSheet } from './Move';

type Tab = 'mese' | 'movimenti' | 'fissi';
export function Spend(v: View) {
  const { data } = v; const [tab, setTab] = useState<Tab>('mese'); const [open, setOpen] = useState<Item | null>(null); const [cat, setCat] = useState('');
  if (!data.items.length) return <><h1>Spese</h1><Empty title="Nessun movimento"><p>Importa l'Excel di Intesa da Altro, Importa.</p></Empty></>;
  return <><h1>Spese</h1><Seg label="Sezione" value={tab} onChange={setTab} options={{ mese: 'Mese', movimenti: 'Movimenti', fissi: 'Ricorrenti' }} />
    {tab === 'mese' && <Month {...v} open={setOpen} show={(c) => { setCat(c); setTab('movimenti'); scrollTo(0, 0); }} />}{tab === 'movimenti' && <List {...v} open={setOpen} cat={cat} setCat={setCat} />}{tab === 'fissi' && <Fixed {...v} />}
    {open && <MoveSheet {...v} i={open} close={() => setOpen(null)} />}</>;
}
function Month({ db, data, refresh, open, show }: View & { open: (i: Item) => void; show: (c: string) => void }) {
  const [ym, setYm] = useState(data.months.at(-1)!); const [sel, setSel] = useState<string | null>(null);
  const { cats, items } = data; const now = inMonth(items, ym), t = totals(now, cats); const full = data.full.includes(ym);
  const prior = [1, 2, 3, 4, 5, 6].map((n) => addMonths(ym, -n)).filter((m) => data.full.includes(m)).slice(0, 3);
  const avg = (c: string) => (prior.length ? sum(prior.map((m) => totals(inMonth(items, m).filter((i) => i.cat === c), cats).out)) / prior.length : null);
  const list = byCategory(now, cats); const top = Math.max(1, ...list.map((x) => x.cents)); const shops = byShop(now, cats).slice(0, 6);
  const months = data.months.slice(-12); const picked = sel ? now.filter((i) => i.cat === sel) : []; const sub = new Map<string, number>(); for (const i of picked) sub.set(i.category || 'Senza categoria', (sub.get(i.category || 'Senza categoria') ?? 0) - i.cents);
  const todo = unknown(items); const auto = items.filter((i) => i.by !== 'nessuna').length;
  return <>
    {todo.length > 0 && <section className="card"><h2>Categorie automatiche: {pct((auto / items.length) * 100, 0)}</h2><p className="note">Restano {todo.length} esercenti che né la banca né il nome spiegano. Scegli una volta sola: vale per tutti i loro movimenti, anche futuri.</p>{todo.slice(0, 4).map((x) => <div className="todo" key={x.shop}><span>{x.label}<small>{x.n} {x.n === 1 ? 'volta' : 'volte'}, <Amt c={x.cents} /></small></span><select aria-label={`Categoria di ${x.label}`} value="" onChange={async (e) => { await saveRule(db, 'm:' + x.shop, e.target.value); await refresh(); }}><option value="">Scegli</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>)}</section>}
    <div className="stepper"><button className="plain" aria-label="Mese precedente" disabled={ym <= data.months[0]} onClick={() => setYm(addMonths(ym, -1))}>‹</button><strong>{monthName(ym)}</strong><button className="plain" aria-label="Mese successivo" disabled={ym >= data.months.at(-1)!} onClick={() => setYm(addMonths(ym, 1))}>›</button></div>
    <section className="card"><small>Uscite</small><div className="big"><Amt c={t.out} /></div>{!full && <p className="note">Mese non coperto per intero dai file.</p>}
      <Bars bars={months.map((m) => ({ label: monthName(m, false), a: totals(inMonth(items, m), cats).out, on: m === ym, dim: m !== ym, pick: () => setYm(m) }))} />
      <div className="row"><span>Entrate</span><strong><Amt c={t.in} /></strong></div><div className="row"><span>Spostati tra tuoi conti<small>Non contano come spesa</small></span><strong><Amt c={t.moved} /></strong></div></section>
    <section className="card"><h2>Categorie</h2>{list.map(({ cat: c, cents }) => { const a = avg(c.id); const over = c.budget !== null && cents > c.budget; return <div key={c.id} className="cat"><button className="mv" aria-expanded={sel === c.id} onClick={() => setSel(sel === c.id ? null : c.id)}><i className="pin" style={{ background: c.color }} /><span className="grow">{c.name}<small>{c.budget ? <>{over ? 'oltre' : 'su'} <Amt c={c.budget} /></> : a !== null ? <>media <Amt c={Math.round(a)} />{a > 500 && <> ({cents >= a ? '+' : ''}{pct(((cents - a) / a) * 100, 0)})</>}</> : `${now.filter((i) => i.cat === c.id).length} movimenti`}</small></span><strong className={over ? 'down' : ''}><Amt c={cents} /></strong></button><Meter v={cents} max={c.budget ?? top} color={over ? 'var(--hot)' : c.color} />
      {sel === c.id && <div className="inner">{sub.size > 1 && [...sub].sort((x, y) => y[1] - x[1]).map(([n, x]) => <div className="row" key={n}><small>{n}</small><small><Amt c={x} /></small></div>)}{picked.sort((x, y) => x.cents - y.cents).slice(0, 5).map((i) => <MoveRow key={i.key} i={i} data={data} open={open} />)}<button className="plain" onClick={() => show(c.id)}>Vedi tutti</button></div>}</div>; })}</section>
    {data.refunds.length > 0 && <section className="card warn"><h2>Sono rimborsi?</h2><p>Se confermi, riducono la spesa originale invece di contare come entrate.</p>{data.refunds.slice(0, 5).map((r) => <div className="ask" key={r.refund.key}><strong><Amt c={r.refund.cents} sign /> {r.refund.label}</strong><p>{day(r.refund.date)}. Spesa di <Amt c={r.source.cents} /> del {day(r.source.date)}, corrispondenza {r.level}</p><div className="two"><button className="second" onClick={async () => { await saveOverride(db, { key: r.refund.key, refundOf: r.source.key }); await refresh(); }}>È un rimborso</button><button className="second" onClick={async () => { await saveOverride(db, { key: r.refund.key, notRefund: true }); await refresh(); }}>No</button></div></div>)}</section>}
    {shops.length > 0 && <section className="card"><h2>Dove spendi di più</h2>{shops.map((s) => <div className="row" key={s.shop}><span>{s.label}<small>{s.n} {s.n === 1 ? 'volta' : 'volte'}</small></span><strong><Amt c={s.cents} /></strong></div>)}</section>}
  </>;
}
function List({ data, open, cat, setCat }: View & { open: (i: Item) => void; cat: string; setCat: (c: string) => void }) {
  const [q, setQ] = useState(''); const [dir, setDir] = useState<'t' | 'u' | 'e'>('t'); const [a, setA] = useState(''); const [b, setB] = useState(''); const [min, setMin] = useState(''); const [more, setMore] = useState(false); const [n, setN] = useState(60);
  const text = q.trim().toLowerCase(); const m = Number(min.replace(',', '.')) * 100 || 0;
  const l = data.items.filter((i) => (!cat || i.cat === cat) && (dir === 't' || (dir === 'u') === i.cents < 0) && (!a || i.date >= a) && (!b || i.date <= b) && Math.abs(i.cents) >= m && (!text || `${i.label} ${i.details} ${i.note ?? ''} ${i.category}`.toLowerCase().includes(text) || String(Math.abs(i.cents) / 100).replace('.', ',').startsWith(text))).sort((x, y) => y.date.localeCompare(x.date) || y.importId - x.importId || x.row - y.row);
  return <><label className="field">Cerca<input id="cerca" type="search" value={q} placeholder="Nome, nota o importo" onChange={(e) => { setQ(e.target.value); setN(60); }} /></label>
    <div className="pair"><label className="field">Categoria<select value={cat} onChange={(e) => setCat(e.target.value)}><option value="">Tutte</option>{data.cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label className="field">Tipo<select value={dir} onChange={(e) => setDir(e.target.value as typeof dir)}><option value="t">Tutti</option><option value="u">Uscite</option><option value="e">Entrate</option></select></label></div>
    {more ? <div className="three"><label className="field">Dal<input type="date" value={a} onChange={(e) => setA(e.target.value)} /></label><label className="field">Al<input type="date" value={b} onChange={(e) => setB(e.target.value)} /></label><label className="field">Almeno €<input inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} /></label></div> : <button className="plain" onClick={() => setMore(true)}>Altri filtri</button>}
    <section className="card"><div className="row"><span id="trovati">{l.length} movimenti</span><strong><Amt c={sum(l.map((i) => i.cents))} /></strong></div>{l.slice(0, n).map((i) => <MoveRow key={i.key} i={i} data={data} open={open} />)}{l.length > n && <button className="second" onClick={() => setN(n + 100)}>Mostra altri</button>}</section></>;
}
function Fixed({ data }: View) {
  const live = data.rec.filter((r) => r.active); const out = live.filter((r) => r.cents < 0); const inc = live.filter((r) => r.cents > 0); const gone = data.rec.filter((r) => !r.active && r.cents < 0);
  const Row = ({ r }: { r: (typeof live)[number] }) => <div className="row"><span>{r.label}<small>{r.cadence}, {r.active ? `${data.asOf && r.next <= data.asOf ? 'atteso dal' : 'prossimo il'} ${day(r.next)}` : `ultimo il ${day(r.last)}`}{r.before !== null ? <>, prima <Amt c={r.before} /></> : ''}</small></span><strong className={r.cents > 0 ? 'up' : ''}><Amt c={r.cents} /></strong></div>;
  if (!data.rec.length) return <Empty title="Nessuna ricorrenza trovata"><p>Servono almeno tre pagamenti regolari allo stesso esercente. Con più mesi di movimenti compariranno qui.</p></Empty>;
  const fixed = out.filter((r) => r.fixed), vary = out.filter((r) => !r.fixed); const m = -sum(out.map((r) => r.monthly));
  return <><section className="card"><small>Impegni ricorrenti al mese</small><div className="big"><Amt c={m} /></div><p className="note"><Amt c={m * 12} /> all'anno. Riconosciuti dalla regolarità di date e importi.</p></section>
    {fixed.length > 0 && <section className="card"><h2>Importo fisso</h2><p className="note">Abbonamenti, rate, canoni.</p>{fixed.map((r) => <Row key={r.id} r={r} />)}</section>}{vary.length > 0 && <section className="card"><h2>Importo variabile</h2><p className="note">Utenze e simili: mostro il valore tipico.</p>{vary.map((r) => <Row key={r.id} r={r} />)}</section>}{inc.length > 0 && <section className="card"><h2>Entrate regolari</h2>{inc.map((r) => <Row key={r.id} r={r} />)}</section>}{gone.length > 0 && <section className="card"><details><summary>Non più attive: {gone.length}</summary>{gone.map((r) => <Row key={r.id} r={r} />)}</details></section>}</>;
}
