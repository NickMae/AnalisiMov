import { useState, type ReactNode } from 'react';
import { inMonth, insights, totals } from '../core/analysis';
import { addDays, addMonths, diffDays, monthEnd, monthName, sum } from '../core/dates';
import { day, euro, today } from '../core/money';
import type { Pair } from '../core/reconcile';
import { decide, saveOverride } from '../core/store';
import { isFineco } from '../core/wealth';
import { Amt, Bars, Empty, Line, Meter, Seg, type View } from './kit';
import type { Data } from './useData';
import { label } from './Accounts';
import { nextOne } from '../core/pac';
import { pacsOf, pending } from './Pacs';
import { MarketHome, type Mkt } from './Market';
import { ChangeCard } from './Perf';
import { flowInput, Near, SpendCard } from './Forecast';
import { forecastCash } from '../core/cashflow';
import { unknown } from '../core/categories';
import { unlinked } from './History';
import { activeTips } from './Tips';

export function Home({ db, data, refresh, go, m }: View & { go: (t: string) => void; m: Mkt }) {
  const [span, setSpan] = useState<'m' | 't' | 'a' | 'x'>('t'); const [what, setWhat] = useState<'tutto' | 'banca'>('tutto');
  const { lines, fineco: f, folio, items, cats, asOf } = data;
  if (!items.length && !folio) return <><h1>Benvenuto</h1><Empty title="Importa i primi dati"><p>Serve l'Excel "Lista Operazioni" di Intesa. Poi aggiungi gli screenshot di Fineco e scrivi i saldi.</p><button onClick={() => go('importa')}>Importa</button></Empty></>;
  const missing = lines.filter((l) => l.cents === null).map((l) => (isFineco(l.id) && data.each.get(l.id)?.titles ? 'la liquidità di ' + label(l.id, data.names) : 'il saldo di ' + label(l.id, data.names)));
  const ym = asOf?.slice(0, 7) ?? today().slice(0, 7);
  const t = totals(inMonth(items, ym), cats);
  const src = what === 'tutto' && data.worth.length > 1 ? data.worth : data.bank; const end = src.at(-1)?.d;
  const from = end ? { m: addDays(end, -30), t: addDays(end, -91), a: addDays(end, -365), x: '0' }[span] : '0'; const pts = src.filter((p) => p.d >= from);
  const liquid = sum(lines.filter((l) => !isFineco(l.id)).map((l) => l.cents ?? 0)) + (f.cash ?? 0); const inv = f.titles ?? 0; const pen = f.pension ?? 0; const rest = sum(data.finIds.map((id) => { const x = data.each.get(id)!; return x.cents !== null && x.cash === null && x.titles === null ? x.cents - (x.pension ?? 0) : 0; }));
  const old = [asOf && diffDays(asOf, today()) > 35 ? `I movimenti Intesa si fermano al ${day(asOf)}.` : '', data.snapshots.at(-1) && diffDays(data.snapshots.at(-1)!.date, today()) > 35 ? `I titoli Fineco sono del ${day(data.snapshots.at(-1)!.date)}.` : ''].filter(Boolean);
  const tips = asOf ? insights(items, cats, data.rec, ym, asOf, data.full, euro) : [];
  const last = Array.from({ length: 6 }, (_, k) => addMonths(ym, k - 5)).filter((m) => data.months.includes(m));
  const pacs = pacsOf(data).map((p) => ({ p, n: nextOne(p, today()) })).filter((x) => x.n).sort((a, b) => a.n!.date.localeCompare(b.n!.date));
  const flow = flowInput(data, 3); const plan = flow && forecastCash(flow, today()); const risky = plan && plan.trust !== 'insufficiente' ? plan.months.find((m) => m.alert === 'scoperto' || m.alert === 'soglia') : undefined; const close = plan && plan.trust !== 'insufficiente' ? plan.months.find((m) => m.ym === today().slice(0, 7)) : undefined;
  const advice = activeTips(data); const worthIt = sum(advice.map((t) => t.year));
  const budget = cats.filter((c) => c.budget).length; const spent = budget ? sum(cats.filter((c) => c.budget).map((c) => totals(inMonth(items, ym).filter((i) => i.cat === c.id), cats).out)) : 0; const cap = sum(cats.map((c) => c.budget ?? 0));
  return (
    <>
      <section className="hero"><h1>Patrimonio{missing.length ? ' parziale' : f.exact ? '' : ' stimato'}</h1><div className="big"><Amt c={data.total} /></div>
        {pts.length > 1 && <p><Amt c={pts.at(-1)!.v - pts[0].v} sign /> dal {day(pts[0].d)}{what === 'banca' || data.worth.length < 2 ? ', solo conti Intesa' : ''}</p>}
        {missing.length > 0 && <button className="onhero" onClick={() => go('conti')}>Manca {missing.join(', ')}</button>}
        {pts.length > 1 && <Line points={pts} name={what === 'tutto' && data.worth.length > 1 ? 'Patrimonio' : 'Conti Intesa'} />}
        <Seg label="Periodo" value={span} onChange={setSpan} options={{ m: 'Mese', t: '3 mesi', a: 'Anno', x: 'Tutto' }} />
        {data.worth.length > 1 && data.bank.length > data.worth.length && <Seg label="Serie" value={what} onChange={setWhat} options={{ tutto: 'Tutto', banca: 'Solo Intesa' }} />}
        {data.finecoSeries.length === 1 && <p className="note">Il patrimonio completo parte dal {day(data.finecoSeries[0].d)}, primo valore Fineco noto. Cresce a ogni aggiornamento.</p>}</section>
      <div className="two"><button className="second" onClick={() => go('importa')}>Aggiorna i dati</button><button className="second" onClick={() => go('simula')}>Simula il futuro</button></div>
      <SpendCard data={data} go={go} />
      <Todo data={data} go={go} old={old} risky={risky && <>A {monthName(risky.ym)} la liquidità {risky.alert === 'scoperto' ? 'non basterebbe' : 'scenderebbe sotto la tua soglia'}</>} />
      <MarketHome data={data} m={m} go={go} />
      <ChangeCard data={data} feed={m.feed} go={go} />
      {advice.length > 0 && <section className="card tip"><div className="tiphead"><h2>{advice.length === 1 ? 'Un consiglio' : `${advice.length} consigli`} per te</h2>{worthIt > 0 && <span className="gain">≈ <Amt c={worthIt} /><small>all'anno</small></span>}</div><ul className="tips">{advice.slice(0, 3).map((t) => <li key={t.id} className="amt-line">{t.title}</li>)}</ul><button onClick={() => go('consigli')}>Guarda i consigli</button></section>}
      {pacs[0] && <section className="card"><h2>Prossima rata PAC</h2><div className="row"><span>{pacs[0].p.name}<small>{day(pacs[0].n!.date)}</small></span><strong><Amt c={pacs[0].n!.cents} /></strong></div></section>}
      {data.outcome.open.length > 0 && <section className="card warn"><h2>Da confermare: {data.outcome.open.length}</h2><p>Finché non decidi, contano separatamente e i totali sono provvisori.</p>{data.outcome.open.slice(0, 5).map((p) => <Ask key={p.key} p={p} act={async (k, y) => { await decide(db, k, y); await refresh(); }} />)}{data.outcome.open.length > 5 && <p>Altre {data.outcome.open.length - 5} dopo queste.</p>}</section>}
      <section className="card"><h2>{monthName(ym)}</h2><div className="tri"><div><small>Entrate</small><strong className="up"><Amt c={t.in} /></strong></div><div><small>Uscite</small><strong><Amt c={t.out} /></strong></div><div><small>Risparmio</small><strong className={t.in - t.out < 0 ? 'down' : 'up'}><Amt c={t.in - t.out} /></strong></div></div>
        {cap > 0 && <><Meter v={spent} max={cap} color={spent > cap ? 'var(--hot)' : undefined} /><p className="note">Budget: <Amt c={spent} /> di <Amt c={cap} /></p></>}
        {last.length > 1 && <Bars legend={['Entrate', 'Uscite']} bars={last.map((m) => { const x = totals(inMonth(items, m), cats); return { label: monthName(m, false), a: x.out, b: x.in, dim: !data.full.includes(m) }; })} />}</section>
      {tips.length > 0 && <section className="card"><h2>In sintesi</h2><ul className="tips">{tips.map((x) => <li key={x} className="amt-line">{x}</li>)}</ul></section>}
      {close && <section className="card" id="finemese"><h2>Fine mese previsto</h2><div className="big"><Near c={close.end} /></div><p className="note">Liquidità al {day(monthEnd(close.ym))}, tra <Amt c={Math.round(close.low / 1000) * 1000} /> e <Amt c={Math.round(close.high / 1000) * 1000} />, partendo dal {day(flow!.asOf)}. Affidabilità {plan!.trust}.</p><details><summary>Come è calcolato</summary>{close.lines.map((k, n) => <div className="row" key={n}><span>{k.label}<small>atteso il {day(k.date)}</small></span><strong><Amt c={k.cents} /></strong></div>)}<div className="row"><span>Spese variabili<small>distribuite sui giorni che mancano</small></span><strong><Amt c={-(close.out + sum(close.lines.filter((l) => l.cents < 0 && l.kind !== 'pac' && l.kind !== 'pensione').map((l) => l.cents)))} /></strong></div></details></section>}
      {data.alerts.length > 0 && <section className="card"><h2>Da guardare</h2>{data.alerts.slice(0, 5).map((a) => <div className="ask" key={a.kind + a.key}><div className="row"><span>{a.item?.label}<small>{a.item && day(a.item.date)}. {a.text}</small></span><strong>{a.item && <Amt c={a.item.cents} />}</strong></div><button className="plain" onClick={async () => { await saveOverride(db, { key: a.key, seen: true }); await refresh(); }}>Va bene così</button></div>)}</section>}
      <section className="card"><h2>Dove sono i soldi</h2><Meter v={liquid} max={liquid + inv + pen + rest} color="var(--gold)" /><div className="row"><span><i className="pin gold" />Liquidità</span><strong><Amt c={liquid} /></strong></div><div className="row"><span><i className="pin track" />Investimenti<small>{f.exact ? '' : 'Valore stimato'}</small></span><strong><Amt c={inv} /></strong></div>{pen > 0 && <div className="row"><span><i className="pin track" />Fondo pensione<small>Vincolato{data.withPension ? '' : ', escluso dal patrimonio'}</small></span><strong><Amt c={pen} /></strong></div>}{rest > 0 && <div className="row"><span><i className="pin track" />Fineco da dividere<small>Aggiungi gli screenshot per separare i titoli</small></span><strong><Amt c={rest} /></strong></div>}<button className="second" onClick={() => go('conti')}>Conti e saldi</button></section>
    </>
  );
}
function Ask({ p, act }: { p: Pair; act: (k: string, yes: boolean) => Promise<void> }) {
  return <div className="ask"><strong><Amt c={p.keep.cents} />, corrispondenza {p.level}</strong><p>{day(p.keep.date)}: {p.keep.title}<br />{day(p.drop.date)}: {p.drop.title === 'Pagamento Pos' ? p.drop.details : p.drop.title}</p><small>{p.why}</small><div className="two"><button className="second" onClick={() => act(p.key, true)}>Stessa operazione</button><button className="second" onClick={() => act(p.key, false)}>Sono diverse</button></div></div>;
}
/** Cose che solo l'utente puo' sbloccare, ognuna con il motivo. */
function Todo({ data, go, old, risky }: { data: Data; go: (t: string) => void; old: string[]; risky?: ReactNode }) {
  const wait = pending(data), names = unlinked(data).length, cat = unknown(data.items).length, back = data.backupAt ? diffDays(data.backupAt.slice(0, 10), today()) : null; const l: [string, ReactNode, string, string][] = [];
  if (risky) l.push(['rischio', risky, 'Vedi quando e quanto manca', 'simula']); for (const o of old) l.push(['vecchi' + o, o, 'I calcoli usano gli ultimi dati caricati', 'importa']); if (names) l.push(['nomi', names === 1 ? 'Un titolo da collegare' : `${names} titoli da collegare`, 'Fineco abbrevia i nomi nei movimenti', 'storico']); if (wait) l.push(['pac', wait === 1 ? 'Un acquisto è una rata del PAC?' : `${wait} acquisti sono rate del PAC?`, 'In Titoli, PAC', 'investi']); if (cat) l.push(['cat', cat === 1 ? 'Un esercente senza categoria' : `${cat} esercenti senza categoria`, 'Scegli una volta, vale per sempre', 'spese']); if (data.refunds.length) l.push(['rimborsi', data.refunds.length === 1 ? 'Un possibile rimborso' : `${data.refunds.length} possibili rimborsi`, 'Se lo sono, abbassano la spesa', 'spese']); if (back === null || back > 30) l.push(['backup', back === null ? 'Non hai ancora un backup' : `Ultimo backup ${back} giorni fa`, 'Se perdi il telefono è l’unica copia', 'backup']);
  return l.length ? <section className="card" id="dafare"><h2>Da fare</h2>{l.map(([k, t, w, to]) => <button className="mv" key={k} onClick={() => go(to)}><span className="grow">{t}<small>{w}</small></span><i className="chev" aria-hidden="true" /></button>)}</section> : null;
}
