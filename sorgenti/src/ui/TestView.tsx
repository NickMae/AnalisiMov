import { useState } from 'react';
import type { ProvaDB } from '../core/db';
import type { Check } from '../core/device';
import { ReportBox } from './ReportBox';

const LABEL = { ok: 'Superata', ko: 'Fallita', todo: 'Da fare' };
export function TestView({ db, list, refresh }: { db: ProvaDB; list: Check[] | null; refresh: () => Promise<void> }) {
  const [report, setReport] = useState('');
  if (!list) return <><h1>Prove</h1><p className="lead">Controllo dei dati in corso…</p></>;
  const done = list.filter((c) => c.state === 'ok').length;
  const confirmRestart = async () => {
    const last = await db.launches.orderBy('id').last();
    if (last) await db.launches.update(last.id, { restartConfirmed: true });
    await refresh();
  };
  const make = () => setReport([`Prova tecnica ${__APP_VERSION__}`, `Sistema: ${navigator.userAgent}`, ...list.map((c) => `${LABEL[c.state]} | ${c.name} | ${c.detail}`)].join('\n'));
  const hasRows = list.find((c) => c.id === 'integrita')?.state === 'ok';
  return (
    <>
      <h1>Prove su questo iPhone</h1>
      <p className="lead">{done} di {list.length} superate. Versione {__APP_VERSION__}.</p>
      <ul className="card list">{list.map((c) => <li key={c.id} data-check={c.id} data-state={c.state}><div><strong>{c.name}</strong><span>{c.detail}</span></div><em className={c.state}>{LABEL[c.state]}</em></li>)}</ul>
      {hasRows && list.find((c) => c.id === 'riavvio')?.state === 'todo' && <button className="second" onClick={confirmRestart}>Ho appena riavviato l'iPhone</button>}
      <button onClick={make}>Prepara l'esito da condividere</button>
      {report && <ReportBox text={report} note="Contiene solo gli esiti e la versione di iOS, nessun dato finanziario." />}
    </>
  );
}
