import { useState } from 'react';
import { addMonths, diffDays, monthEnd, monthName, sum } from '../core/dates';
import { day, today } from '../core/money';
import { review } from '../core/review';
import { saveSetting } from '../core/store';
import { About, Amt, Empty, pct, type View } from './kit';
import type { Mkt } from './Market';
import { actionsOf, Decide } from './Now';
import { statuses } from './Budgets';

/** Mese in breve: usato dalla revisione, l'unico posto in cui compare. */
function Month({ data, ym }: { data: View['data']; ym: string }) {
  const r = review(data.items, data.cats, data.full, data.rec, ym); if (!r) return <p>Questo mese non è completo.</p>; const big = r.up[0], w = data.worth.filter((p) => p.d <= monthEnd(ym)); const before = w.filter((p) => p.d <= monthEnd(addMonths(ym, -1))).at(-1), after = w.at(-1);
  return <div id="resoconto"><div className="duo"><div><small>Entrate</small><strong><Amt c={r.in} /></strong></div><div><small>Uscite</small><strong><Amt c={r.out} /></strong></div></div>{r.rate !== null && <p>Hai messo da parte il <strong>{pct(r.rate, 0)}</strong> delle entrate{r.diff === null ? '.' : <>, spendendo <Amt c={Math.abs(r.diff)} /> {r.diff > 0 ? 'più' : 'meno'} del solito.</>}</p>}{big && <p>La voce cresciuta di più è <strong>{big.name}</strong>: <Amt c={big.diff} sign />.</p>}{r.begun.length > 0 && <p>Pagamenti fissi nuovi: {r.begun.join(', ')}.</p>}{r.quiet.length > 0 && <p>Non ho visto: {r.quiet.join(', ')}.</p>}{before && after && before !== after && <p>Patrimonio: <strong><Amt c={after.v - before.v} sign /></strong> nel mese.</p>}
    <details><summary>I pagamenti più grandi</summary>{r.big.map((i) => <div className="row" key={i.key}><span>{i.label}<small>{day(i.date)}</small></span><strong><Amt c={i.cents} /></strong></div>)}</details></div>;
}
export function ReviewMonth({ db, data, refresh, m, go }: View & { m: Mkt; go: (t: string) => void }) {
  const now = today(); const last = data.full.at(-1); const [step, setStep] = useState(0); const [ask, setAsk] = useState(false); const [skip, setSkip] = useState(false);
  if (!last) return <><h1>Revisione del mese</h1><Empty title="Manca un mese completo"><p>Importa i movimenti di almeno un mese intero.</p><button onClick={() => go('importa')}>Importa</button></Empty></>;
  // Solo i dati che cambiano un risultato: ognuno dice quale.
  const prev = addMonths(now.slice(0, 7), -1); const snap = data.current.map((s) => s.date).sort()[0]; const need: [string, string, string][] = []; const J = data.meta.some((x) => x.target !== undefined || x.again);
  if (!data.asOf || data.asOf < monthEnd(prev)) need.push(['Movimenti Intesa', `fermi al ${data.asOf ? day(data.asOf) : 'nulla'}: cambiano previsione, risparmio e riserva`, 'importa']);
  if (snap && diffDays(snap, now) > 25) need.push(['Titoli Fineco', `del ${day(snap)}: cambiano patrimonio${J ? ', giudizi e riequilibrio' : ''}`, 'importa']); if (data.topups.pending.length) need.push(['Movimenti delle carte', 'alcune ricariche non hanno il loro doppio', 'importa']);
  const missing = data.lines.filter((l) => l.cents === null && l.id.startsWith('Conto')); if (missing.length) need.push(['Saldo del conto', 'senza, niente previsione né riserva', 'conti']);
  const act = actionsOf(data, m).find((a) => !['vecchi', 'backup'].includes(a.id)); const T = ['Cosa aggiornare', 'Cosa è cambiato', 'Una decisione', 'Fine']; const over = statuses(data).filter((b) => b.state === 'oltre');
  const end = async () => { const l = (data.settings.get('revisioni') as string[] | undefined) ?? []; await saveSetting(db, 'revisioni', [...new Set([...l, last])].slice(-36)); await refresh(); go('home'); };
  return <><h1>Revisione di {monthName(last)}</h1><ol className="steps3" aria-label="Passi">{T.map((t, i) => <li key={t} aria-current={i === step ? 'step' : undefined} className={i < step ? 'done' : ''}><span>{t}</span></li>)}</ol>
    {step === 0 && <section className="card"><h2>{need.length ? 'Aggiorna solo questo' : 'I dati bastano'}</h2>{need.length ? need.map(([t, w, to]) => <button className="mv" key={t} onClick={() => go(to)}><span className="grow">{t}<small>{w}</small></span><i className="chev" aria-hidden="true" /></button>) : <p>Nessun aggiornamento cambierebbe un risultato in modo utile.</p>}</section>}
    {step === 1 && <section className="card"><h2>Cosa è cambiato</h2><Month data={data} ym={last} />{over.length > 0 && <p>Budget superati: {over.map((b) => b.b.name).join(', ')}, per <Amt c={-sum(over.map((b) => b.left))} />.</p>}</section>}
    {step === 2 && <section className="card" data-decisione><h2>{act && !skip ? 'La più importante' : 'Nessuna decisione da prendere'}</h2>{act && !skip ? <><h3>{act.title}</h3><p>{act.why}</p>{act.euro !== null && <p><strong><About c={act.euro} /></strong> {act.unit}</p>}<button onClick={() => setAsk(true)}>Decidi ora</button><button className="plain" onClick={() => setSkip(true)}>Questo mese no</button></> : <p>Va bene così.</p>}</section>}
    {step === 3 && <section className="card"><h2>Fatto</h2><p>Ci rivediamo il mese prossimo. Se vuoi, fai un backup adesso.</p><button className="second" onClick={() => go('backup')}>Fai un backup</button></section>}
    <div className="two">{step > 0 ? <button className="second" onClick={() => setStep(step - 1)}>Indietro</button> : <button className="second" onClick={() => go('home')}>Più tardi</button>}{step < 3 ? <button id="avanti" onClick={() => setStep(step + 1)}>Avanti</button> : <button id="chiudi-revisione" onClick={() => void end()}>Chiudi la revisione</button>}</div>
    {ask && act && <Decide db={db} data={data} refresh={refresh} tip={act.id} title={act.plain} date={act.basis.date} entry={act.entry} close={() => { setAsk(false); setStep(3); }} />}</>;
}
