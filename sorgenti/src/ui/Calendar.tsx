import { useState } from 'react';
import { calendar, offset } from '../core/calendar';
import type { Item } from '../core/categories';
import { addMonths, monthName, sum } from '../core/dates';
import { day, euro, today } from '../core/money';
import { extrasOf } from './Forecast';
import { Amt, type View } from './kit';
import { MoveRow } from './Move';
import { pacsOf } from './Pacs';
import { soonOf } from './Perf';

const WHAT = { fissa: 'pagamento fisso', entrata: 'entrata attesa', pac: 'rata del PAC', evento: 'l’hai previsto tu', dividendo: 'dividendo, come l’anno scorso' } as const;
const short = (c: number) => (c >= 100000 ? (c / 100000).toLocaleString('it-IT', { maximumFractionDigits: 1 }) + 'k' : String(Math.round(c / 100)));
export function Calendar({ data, open }: View & { open: (i: Item) => void }) {
  const now = today(); const last = addMonths(now.slice(0, 7), 6); const [ym, setYm] = useState(now.slice(0, 7)); const [at, setAt] = useState<string | null>(null);
  const l = calendar(ym, { items: data.items, cats: data.cats, rec: data.rec, pacs: pacsOf(data), extras: extrasOf(data), asOf: data.asOf ?? now, coupons: soonOf(data), ends: data.settings.get('scadenze') as Record<string, string> | undefined }); const max = Math.max(1, ...l.map((d) => d.out)); const cur = l.find((d) => d.date === at); const plan = l.flatMap((d) => d.plan); const go = (n: number) => { setYm(addMonths(ym, n)); setAt(null); };
  return <><div className="stepper"><button className="plain" aria-label="Mese precedente" disabled={ym <= data.months[0]} onClick={() => go(-1)}>‹</button><strong>{monthName(ym)}</strong><button className="plain" aria-label="Mese successivo" disabled={ym >= last} onClick={() => go(1)}>›</button></div>
    <section className="card" id="calendario"><div className="calhead">{['L', 'M', 'M', 'G', 'V', 'S', 'D'].map((x, i) => <small key={i}>{x}</small>)}</div><div className="cal">{Array.from({ length: offset(ym) }, (_, i) => <i key={'v' + i} />)}{l.map((d) => { const p = sum(d.plan.map((x) => x.cents)); return <button key={d.date} data-day={d.date} aria-pressed={at === d.date} aria-current={d.date === now ? 'date' : undefined} aria-label={`${day(d.date)}: ${d.out > 0 ? 'uscite ' + euro(d.out) : 'nessuna uscita'}${d.in > 0 ? ', entrate ' + euro(d.in) : ''}${d.plan.length ? ', in arrivo ' + euro(p) : ''}`} onClick={() => setAt(at === d.date ? null : d.date)}><span className="heat" style={{ opacity: d.out > 0 ? 0.12 + 0.55 * Math.sqrt(d.out / max) : 0 }} /><b>{Number(d.date.slice(8))}</b>{d.out > 0 && <span className="amt o">{short(d.out)}</span>}{d.in > 0 && <span className="amt i">+{short(d.in)}</span>}{d.plan.length > 0 && !d.out && !d.in && <span className={'amt p' + (p > 0 ? ' i' : '')}>{p > 0 ? '+' : ''}{short(Math.abs(p))}</span>}</button>; })}</div>
      <div className="legend cal-l"><span className="k-o">Uscite</span><span className="k-i">Entrate</span><span className="k-p">In arrivo</span></div></section>
    {cur && <section className="card" id="giorno"><h2>{new Date(cur.date + 'T12:00:00Z').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}</h2>{cur.items.map((i) => <MoveRow key={i.key} i={i} data={data} open={open} bare />)}{cur.plan.map((p) => <PlanRow key={p.label + p.kind} p={p} />)}{!cur.items.length && !cur.plan.length && <p className="note">{data.asOf && cur.date > data.asOf ? 'Niente in arrivo. I movimenti si fermano al ' + day(data.asOf) + '.' : 'Nessun movimento.'}</p>}</section>}
    {plan.length > 0 && !cur && <section className="card" id="arrivo"><h2>{ym < now.slice(0, 7) ? 'Attesi, senza conferma' : 'In arrivo'}</h2><div className="row"><span>Da pagare</span><strong><Amt c={sum(plan.filter((p) => p.cents < 0).map((p) => p.cents))} /></strong></div>{plan.some((p) => p.cents > 0) && <div className="row"><span>Da ricevere</span><strong className="up"><Amt c={sum(plan.filter((p) => p.cents > 0).map((p) => p.cents))} sign /></strong></div>}{plan.map((p) => <PlanRow key={p.date + p.label + p.kind} p={p} full />)}<p className="note">Date e importi stimati da quelli passati.{data.asOf && data.asOf < now ? ` I tuoi movimenti si fermano al ${day(data.asOf)}: quelli dopo compaiono al prossimo Excel.` : ''}</p></section>}</>;
}
const PlanRow = ({ p, full }: { p: ReturnType<typeof calendar>[number]['plan'][number]; full?: boolean }) => <div className="row"><span>{p.label}<small>{full ? day(p.date) + ', ' : ''}{WHAT[p.kind]}</small></span><strong className={p.cents > 0 ? 'up' : ''}><Amt c={p.cents} sign={p.cents > 0} /></strong></div>;
