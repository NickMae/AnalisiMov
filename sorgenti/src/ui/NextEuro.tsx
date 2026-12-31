import { useState } from 'react';
import { reserve, type Input } from '../core/advice';
import { monthName, sum } from '../core/dates';
import { euro, parseCents, today } from '../core/money';
import { nextEuro } from '../core/nexteuro';
import { pacMonthly } from '../core/pac';
import { path } from '../core/rebalance';
import { saveSetting } from '../core/store';
import { CanI } from './Cover';
import { Amt, Meter, pct, Seg, type View } from './kit';
import { pacsOf } from './Pacs';
import type { Data } from './useData';

export const targetsOf = (d: Data): Record<string, number> => Object.fromEntries(d.meta.filter((m) => m.target !== undefined && d.holdings.rows.some((r) => r.name === m.name)).map((m) => [m.name, m.target!]));
interface Tax { year: string; paid: string; rate: string; lock: boolean }
export function NextEuro(v: View & { x: Input; go: (t: string) => void }) {
  const { db, data, refresh, x, go } = v; const r = reserve(x); const spare = Math.max(0, Math.floor(r.free / 1000) * 1000); const year = today().slice(0, 4); const old = data.settings.get('pensione-tasse') as Tax | undefined; const [tax, setTax] = useState<Tax>(old?.year === year ? old : { year, paid: '', rate: old?.rate ?? '', lock: old?.lock ?? false });
  const [free, setFree] = useState(r.known && spare ? String(spare / 100) : ''); const c = parseCents(free); const targets = targetsOf(data); const keep = async (t: Tax) => { setTax(t); await saveSetting(db, 'pensione-tasse', t); await refresh(); };
  const p = c && c > 0 ? nextEuro({ free: c, lock: tax.lock, paid: tax.paid.trim() ? parseCents(tax.paid) : null, rate: tax.rate ? Number(tax.rate) : null }, x, data.goals, targets, data.holdings.other) : null;
  return <><section className="card"><h2>Dove va il prossimo euro</h2><label className="field">Quanto hai libero, €<input id="libero" inputMode="decimal" value={free} onChange={(e) => setFree(e.target.value)} /></label><p className="note">{r.known ? <>Soldi già presenti sui tuoi conti. Oltre la riserva, oggi ne risultano <Amt c={spare} />.</> : 'Scrivi il saldo del conto e importa almeno un mese: senza, non so se la riserva è coperta.'}</p>
      <label className="row pickrow"><span>Possono restare fermi fino alla pensione<small>solo così il fondo pensione entra nel confronto</small></span><input type="checkbox" id="vincolo" checked={tax.lock} onChange={(e) => void keep({ ...tax, lock: e.target.checked })} /></label>
      {tax.lock && <div className="pair"><label className="field">Già versato nel {year} €<input id="versato" inputMode="decimal" value={tax.paid} onChange={(e) => setTax({ ...tax, paid: e.target.value })} onBlur={() => void keep(tax)} /></label><label className="field">Aliquota IRPEF<select id="aliquota" value={tax.rate} onChange={(e) => void keep({ ...tax, rate: e.target.value })}><option value="">Scegli</option><option value="23">23%</option><option value="33">33%</option><option value="43">43%</option></select></label></div>}</section>
    {p && !p.known && <section className="card warn" id="euro-pochi"><h2>Dati insufficienti</h2><p>Senza saldo del conto e un mese completo non so se la riserva è coperta: qualsiasi ordine sarebbe a caso.</p><button className="second" onClick={() => go('conti')}>Scrivi il saldo</button></section>}
    {p?.known && <section className="card" id="ordine-euro"><h2>In quest'ordine</h2>{p.lines.map((l, i) => <div className={'stepline' + (l.give ? '' : ' zero')} key={l.id} data-passo={l.id}><b aria-hidden="true">{l.id === 'resto' ? '=' : i + 1}</b><div><div className="row"><strong>{l.title}</strong><strong>{l.need === null && l.id !== 'resto' ? <small>non confrontabile</small> : <Amt c={l.give} />}</strong></div><p className="amt-line">{l.why}</p>{!!l.gain && <p className="amt-line up">Circa {euro(l.gain)} di tasse in meno.</p>}{l.id === 'riequilibrio' && p.buys.map((b) => <p key={b.name}>{b.qty} {b.qty === 1 ? 'quota' : 'quote'} di {b.name}, circa <Amt c={b.cents} /></p>)}</div></div>)}<p className="note">Regola uguale per tutti, sui tuoi dati. L'ordine alla banca lo dai tu.</p></section>}
    <Balance {...v} targets={targets} />
    <details className="card"><summary>Ho già in mente un investimento preciso</summary><CanI db={db} data={data} refresh={refresh} x={x} /></details>
    <button className="plain" onClick={() => go('idee')}>Cosa comprare, e perché</button></>;
}
/** Riequilibrio con i soli acquisti: quote intere e numero di mesi. */
function Balance({ data, targets, go }: View & { targets: Record<string, number>; go: (t: string) => void }) {
  const auto = pacMonthly(pacsOf(data), today()); const [m, setM] = useState(auto ? String(Math.round(auto / 100)) : ''); const [h, setH] = useState<'1' | '6' | '12'>('6'); const c = parseCents(m) ?? 0; const tot = sum(Object.values(targets)); const has = Object.keys(targets).length > 0;
  if (!has) return <section className="card" id="riequilibrio"><h2>Riequilibrare senza vendere</h2><p>Scrivi quanto vuoi avere di ogni titolo: ti dico quante quote comprare e in quanti mesi arrivi.</p><button className="second" onClick={() => go('proposte')}>Scrivi i pesi</button></section>;
  const full = path(data.holdings.rows, data.holdings.other, targets, c); const soon = path(data.holdings.rows, data.holdings.other, targets, c, Number(h)); const never = full.months === null;
  return <section className="card" id="riequilibrio"><h2>Riequilibrare senza vendere</h2><label className="field">Quanto investi al mese, €<input id="mensile-r" inputMode="decimal" value={m} onChange={(e) => setM(e.target.value)} /></label>{tot > 100 && <p className="msg bad">I pesi che hai scritto sommano a {pct(tot, 0)}: più di 100, quindi non sono raggiungibili tutti insieme.</p>}
    {full.months === 0 ? <p className="msg">Sei già vicino ai pesi scelti: non serve cambiare nulla.</p> : c <= 0 ? <p className="note">Scrivi un importo mensile.</p> : <><p className="lead-n">{never ? tot < 99.5 ? 'Non posso dirti quando: mancano dei pesi.' : 'Con questo importo non ci arrivi in dieci anni.' : <>Ci arrivi in circa <strong>{full.months} {full.months === 1 ? 'mese' : 'mesi'}</strong>{full.months! < 120 ? `, verso ${monthName(new Date(Date.parse(today()) + full.months! * 30.44 * 864e5).toISOString().slice(0, 7))}` : ''}.</>}</p><Seg label="Periodo" value={h} onChange={setH} options={{ '1': 'Mese prossimo', '6': '6 mesi', '12': '12 mesi' }} />{soon.buys.length ? soon.buys.map((b) => <div className="row" key={b.name}><span>{b.name}<small>{b.qty} {b.qty === 1 ? 'quota' : 'quote'} intere</small></span><strong><Amt c={b.cents} /></strong></div>) : <p className="note">In questo periodo non basta per una quota di ciò che manca di più: si accumula.</p>}{soon.after.map((a) => <div className="cat" key={a.name}><div className="row"><span>{a.name}<small>da {pct(a.was)} a {pct(a.now)}, vuoi {pct(a.target, 0)}</small></span></div><Meter v={a.now} max={100} mark={a.target} /></div>)}</>}
    {full.blocked.length > 0 && <p className="msg bad">Non conosco il prezzo di {full.blocked.join(', ')}: aggiorna i titoli.</p>}{tot < 99.5 && <p className="note">I pesi scritti arrivano al {pct(tot, 0)}. Il resto non è assegnato: scrivi gli altri pesi, così so dove mandare i nuovi soldi.</p>}<p className="note">A prezzi fermi e senza commissioni. I tuoi PAC non cambiano da soli.</p></section>;
}
