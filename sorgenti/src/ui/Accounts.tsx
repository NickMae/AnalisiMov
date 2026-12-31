import { useState } from 'react';
import type { ProvaDB } from '../core/db';
import { message } from '../core/errors';
import { day, euro, parseCents, today } from '../core/money';
import { decide, removeFinAccount, saveFinAccount, saveSetting, setBalance } from '../core/store';
import { Cards } from './Cards';
import { FundSheet } from './Fund';
import { savedPacs } from './Pacs';
import { FINECO, isFineco, isFund, JAR, pensionOf, type AccountLine } from '../core/wealth';
import { Amt, type View } from './kit';

export function label(id: string, names: Map<string, string>): string {
  if (id.endsWith('|pensione')) return label(id.slice(0, -9), names) + ', fondo pensione';
  return names.get(id) ?? (isFineco(id) ? 'Fineco eliminato' : id === JAR ? id : `${id.startsWith('Carta') ? 'Carta' : id.startsWith('Salvadanaio') ? 'Salvadanaio' : 'Conto'} Intesa …${id.slice(-4)}`);
}
export function Accounts({ db, data, refresh, titles }: View & { titles: (id: string) => void }) {
  const [edit, setEdit] = useState<string | null>(null); const [msg, setMsg] = useState(''); const [name, setName] = useState<{ id: string; v: string } | null>(null);
  const { lines, outcome: o, names } = data; const bank = lines.filter((l) => !isFineco(l.id) && !data.cards.some((c) => c.id === l.id)), all = lines.filter((l) => isFineco(l.id)), fin = all.filter((l) => !isFund(l.id)), funds = all.filter((l) => isFund(l.id)); const [fund, setFund] = useState<string | null | undefined>();
  const at = (id: string, d: string) => { const l = lines.find((x) => x.id === id); return l && l.declared && d === l.asOf && !l.gap && !isFineco(id) ? l.cents : null; };
  const form = (l: AccountLine) => <BalanceForm key={l.id} db={db} line={l} title={label(l.id, names)} pension={data.each.get(l.id)?.pension ?? null} expected={at} done={async (t) => { setEdit(null); setMsg(t); await refresh(); }} cancel={() => setEdit(null)} />;
  const start = (id: string) => { setMsg(''); setEdit(id); };
  return <>
    <h1>Conti e saldi</h1><p className="lead">I file non contengono i saldi: scrivili ogni tanto per tenere tutto allineato.</p>{msg && <p className="msg" role="status">{msg}</p>}
    {bank.length > 0 && <section className="card"><h2>Intesa</h2>{bank.map((l) => edit === l.id ? form(l) : <div className="row" key={l.id} data-account={l.id}><span><strong>{label(l.id, names)}</strong><small>{l.cents === null ? 'Saldo non presente nei file' : <>Al {day(l.asOf!)}{l.moved ? <>, <Amt c={l.moved} sign /> dal {day(l.declared!.date)}</> : ''}</>}</small>{l.gap && <small className="alert">Tra il {day(l.declared!.date)} e il {day(l.asOf!)} mancano dei giorni nei file</small>}</span><button className="plain amount" onClick={() => start(l.id)}>{l.cents === null ? 'Scrivi il saldo' : <Amt c={l.cents} />}</button></div>)}</section>}
    <Cards db={db} data={data} refresh={refresh} say={setMsg} />
    {fin.map((l) => { const f = data.each.get(l.id)!; return <section className="card" key={l.id} data-account={l.id}>{edit === l.id ? form(l) : <><div className="row"><span><strong>{label(l.id, names)}</strong><small>{f.asOf ? `Al ${day(f.asOf)}` : 'Totale di Fineco, con titoli e fondo pensione'}</small></span><button className="plain amount" onClick={() => start(l.id)}>{l.cents === null ? 'Scrivi il saldo' : <Amt c={f.cents!} />}</button></div>
      {f.low && <p className="alert">Il totale scritto è più basso di titoli e fondo pensione: deve comprenderli. Se il fondo pensione è già tra i titoli degli screenshot, lascialo vuoto.</p>}{f.cash !== null && <div className="row"><span>Liquidità</span><strong><Amt c={f.cash} /></strong></div>}{f.titles !== null && <div className="row"><span>Titoli{f.exact ? '' : ', stimati'}</span><strong><Amt c={f.titles} /></strong></div>}{f.pension !== null && <div className="row"><span>Fondo pensione</span><strong><Amt c={f.pension} /></strong></div>}
      <button className="second" onClick={() => titles(l.id)}>{f.titles === null ? 'Aggiungi i suoi titoli' : 'Aggiorna i suoi titoli'}</button>
      {name?.id === l.id ? <><label className="field">Nome del conto<input value={name.v} onChange={(e) => setName({ id: l.id, v: e.target.value })} /></label><div className="two"><button disabled={!name.v.trim()} onClick={async () => { await saveFinAccount(db, l.id, name.v.trim()); setName(null); await refresh(); }}>Salva il nome</button><button className="plain" onClick={() => setName(null)}>Annulla</button></div>{l.id !== FINECO && <button className="plain" onClick={async () => { if (confirm('Eliminare questo conto con i suoi saldi e i suoi screenshot?')) { await removeFinAccount(db, l.id); setName(null); await refresh(); } }}>Elimina il conto</button>}</> : <button className="plain" onClick={() => setName({ id: l.id, v: label(l.id, names) })}>Rinomina</button>}</>}</section>; })}
    <button className="second" onClick={async () => { const id = 'Fineco:' + Date.now().toString(36); await saveFinAccount(db, id, `Fineco ${fin.length + 1}`); await refresh(); setName({ id, v: `Fineco ${fin.length + 1}` }); }}>Aggiungi un conto Fineco</button>
    {funds.map((l) => { const x = data.each.get(l.id)!; return <section className="card" key={l.id} data-account={l.id}><div className="row"><span><strong>{label(l.id, names)}</strong><small>Investimento in Intesa{x.asOf ? `, al ${day(x.asOf)}` : ''}</small></span><strong>{x.cents === null ? '' : <Amt c={x.cents} />}</strong></div><button className="second" onClick={() => setFund(l.id)}>Aggiorna il valore</button><button className="plain" onClick={async () => { if (confirm('Eliminare questo investimento, i suoi valori e il suo PAC?')) { await saveSetting(db, 'pac', savedPacs(data).filter((p) => p.account !== l.id)); await removeFinAccount(db, l.id); await refresh(); } }}>Elimina</button></section>; })}
    <button className="second" onClick={() => setFund(null)}>Aggiungi un investimento Intesa</button>{fund !== undefined && <FundSheet db={db} data={data} refresh={refresh} id={fund} close={() => setFund(undefined)} />}
    {data.fineco.pension !== null && <section className="card"><h2>Fondo pensione</h2><p>È {data.withPension ? 'compreso nel' : 'escluso dal'} patrimonio.</p><button className="second" onClick={async () => { await saveSetting(db, 'pensione', !data.withPension); await refresh(); }}>{data.withPension ? 'Escludilo dal patrimonio' : 'Includilo nel patrimonio'}</button></section>}
    {data.statements.length > 0 && <section className="card"><details><summary>Saldi scritti: {data.statements.length}</summary>{[...data.statements].sort((a, b) => b.date.localeCompare(a.date)).map((s) => <div className="row" key={s.id}><span>{label(s.account, names)}<small>{day(s.date)}{s.computed !== null ? (s.computed === s.cents ? ', quadrato' : <>, l'app prevedeva <Amt c={s.computed} /></>) : ''}</small></span><strong><Amt c={s.cents} /></strong></div>)}</details></section>}
    {o.joined.length > 0 && <section className="card"><details><summary>{o.joined.length} righe unite</summary>{o.joined.slice(0, 200).map((p) => <div className="row" key={p.key}><span>{p.keep.title}<small>{p.why}. {p.decided ? 'Confermata da te' : p.level === 'certa' ? 'Certa' : 'Unita in automatico'}</small></span><button className="plain" onClick={async () => { await decide(db, p.key, false); await refresh(); }}>Separa</button></div>)}</details></section>}
  </>;
}
function BalanceForm({ db, line, title, pension, expected, done, cancel }: { db: ProvaDB; line: AccountLine; title: string; pension: number | null; expected: (id: string, d: string) => number | null; done: (t: string) => Promise<void>; cancel: () => void }) {
  const [v, setV] = useState(''); const [d, setD] = useState(today()); const [err, setErr] = useState(''); const fin = isFineco(line.id); const [pen, setPen] = useState(pension === null ? '' : (pension / 100).toFixed(2).replace('.', ','));
  const save = async () => {
    const c = parseCents(v);
    if (c === null) { setErr("Scrivi l'importo come 1.234,56"); return; }
    if (!d || d > today()) { setErr('La data non può essere futura'); return; }
    const p = fin && pen.trim() ? parseCents(pen) : null;
    if (fin && pen.trim() && (p === null || p < 0)) { setErr('Scrivi il fondo pensione come 1.234,56'); return; }
    if (p !== null && p > c) { setErr('Il fondo pensione non può superare il totale, che lo comprende'); return; }
    const e = expected(line.id, d);
    try { await setBalance(db, line.id, c, d, e); if (fin && (p !== null || pension !== null)) await setBalance(db, pensionOf(line.id), p ?? 0, d); await done(e === null ? 'Saldo salvato.' : e === c ? 'Saldo salvato: coincide con quello calcolato.' : `Saldo salvato. L'app calcolava ${euro(e)}: differenza ${euro(c - e)}. Può dipendere da movimenti in attesa o mancanti.`); } catch (x) { setErr(message(x)); }
  };
  return <div className="form"><strong>{title}</strong>
    <label className="field">{fin ? 'Totale del conto Fineco, tutto compreso' : 'Saldo disponibile'}<input id="saldo" type="text" autoComplete="off" placeholder="1.234,56" value={v} onChange={(e) => setV(e.target.value)} /></label>
    {fin && <label className="field">Di cui fondo pensione, facoltativo<input id="pensione" type="text" autoComplete="off" placeholder="0,00" value={pen} onChange={(e) => setPen(e.target.value)} /></label>}
    <label className="field">A fine giornata del<input id="saldo-data" type="date" value={d} max={today()} onChange={(e) => setD(e.target.value)} /></label>
    {err && <p className="msg bad" role="alert">{err}</p>}<div className="two"><button onClick={save}>Salva</button><button className="plain" onClick={cancel}>Annulla</button></div></div>;
}
