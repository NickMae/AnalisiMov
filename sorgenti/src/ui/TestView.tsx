import { useState } from 'react';
import type { Check } from '../core/device';
import { ReportBox } from './ReportBox';

const LABEL = { ok: 'A posto', ko: 'Problema', todo: 'Da fare' };
export function TestView({ list }: { list: Check[] | null }) {
  const [report, setReport] = useState('');
  if (!list) return <><h1>Stato dell'app</h1><p className="lead">Controllo dei dati in corso…</p></>;
  const done = list.filter((c) => c.state === 'ok').length;
  const make = () => setReport([`AnalisiMov ${__APP_VERSION__}`, `Sistema: ${navigator.userAgent}`, ...list.map((c) => `${LABEL[c.state]} | ${c.name} | ${c.detail}`)].join('\n'));
  return (
    <>
      <h1>Stato dell'app</h1>
      <p className="lead">{done} di {list.length} a posto. Versione {__APP_VERSION__}.</p>
      <ul className="card list">{list.map((c) => <li key={c.id} data-check={c.id} data-state={c.state}><div><strong>{c.name}</strong><span>{c.detail}</span></div><em className={c.state === 'todo' ? 'attesa' : c.state}>{LABEL[c.state]}</em></li>)}</ul>
      <button onClick={make}>Prepara l'esito da condividere</button>
      {report && <ReportBox text={report} note="Contiene solo gli esiti e la versione di iOS, nessun dato finanziario." />}
    </>
  );
}
