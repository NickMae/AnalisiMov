import { useState } from 'react';
import { monthlyLeft, monthlyOut, reserve, type Input } from '../core/advice';
import { forecastCash } from '../core/cashflow';
import { parseCents, today } from '../core/money';
import { pacMonthly } from '../core/pac';
import { hold, moves, type Body, type Shock } from '../core/resist';
import { sum } from '../core/dates';
import { loss, type Level } from '../core/whatif';
import { flowInput } from './Forecast';
import { About, pct, Seg, type View } from './kit';
import { Falls, scenOf } from './WhatIf';

const span = (n: number | null) => (n === null ? 'oltre 10 anni' : n < 0.5 ? 'meno di un mese' : n < 24 ? `${n.toFixed(1).replace('.', ',').replace(',0', '')} mesi`.replace(/^1 mesi/, '1 mese') : `${(n / 12).toFixed(1).replace('.', ',')} anni`);
export function Resist({ db, data, refresh, x }: View & { x: Input }) {
  const [lv, setLv] = useState<Level | 'nessuno'>('severo'); const [inc, setInc] = useState<'0' | '30' | '100'>('30'); const [hit, setHit] = useState('2.000'); const r = reserve(x); const left = monthlyLeft(x); const h = parseCents(hit) ?? 0; const flow = flowInput(data, 1);
  if (!r.known || !left || !flow) return <><section className="card" id="resistenza"><h2>Quanto reggi se va male</h2><p>Dati insufficienti: servono il saldo del conto e almeno tre mesi completi.</p></section><Falls db={db} data={data} refresh={refresh} /></>;
  const f = forecastCash(flow, today()); const out = monthlyOut(x); const fixed = Math.min(out, f.fixed); const T = data.holdings.total; const fall = lv === 'nessuno' || !T ? 0 : (loss(data.holdings.rows, data.holdings.other, scenOf(data)[lv]) / T) * 100; const cuts = -sum(data.rec.filter((k) => k.active && k.cents < 0 && x.verdict[k.id] === 'taglio').map((k) => k.monthly));
  const b: Body = { cash: r.liquid, invested: T, in: left.in, fixed, variable: out - fixed, pac: pacMonthly(x.pacs, x.now), cuts }; const s: Shock = { drop: fall, income: Number(inc), hit: h }; const k = hold(b, s); const m = moves(b, s, out);
  return <><section className="card" id="resistenza"><h2>Quanto reggi se va male</h2><p className="tag">Scenario, non previsione</p>
      <div className="field">Mercati<Seg label="Mercati" value={lv} onChange={setLv} options={{ nessuno: 'Fermi', ordinario: 'Calo', severo: 'Crollo', estremo: 'Estremo' }} /></div><div className="field">Reddito<Seg label="Reddito" value={inc} onChange={setInc} options={{ '0': 'Intero', '30': '−30%', '100': 'Zero' }} /></div><label className="field">Spesa imprevista €<input id="colpo" inputMode="decimal" value={hit} onChange={(e) => setHit(e.target.value)} /></label>
      <div className="duo"><div><small>Con la sola liquidità</small><strong id="reggo">{span(k.cash)}</strong></div><div><small>Vendendo anche i titoli</small><strong>{span(k.all)}</strong></div></div>
      {k.short > 0 && <p className="msg bad">La spesa imprevista supera tutto quello che hai: mancherebbero <About c={k.short} />.</p>}<p className="note">Parto da <About c={b.cash} /> liquidi. {T > 0 && fall > 0 ? <>I titoli scenderebbero del {pct(fall, 0)}. </> : ''}{k.gap > 0 ? <>Ogni mese mancherebbero <About c={k.gap} />.</> : 'Le entrate coprirebbero comunque le spese.'}</p></section>
    {m[0] && <section className="card" id="mossa"><h2>La mossa che aiuta di più</h2><p className="lead-n"><strong>{m[0].title}</strong>: {m[0].gain === null ? 'da sola ti fa reggere oltre dieci anni' : `${span(m[0].gain)} in più`}.</p>{m.slice(1).map((q) => <div className="row" key={q.id}><span>{q.title}</span><strong>{q.gain === null ? 'oltre 10 anni' : q.gain < 1 ? 'meno di un mese' : '+' + span(q.gain)}</strong></div>)}<p className="note">Una mossa alla volta, sulla sola liquidità.</p></section>}<Falls db={db} data={data} refresh={refresh} /></>;
}
