import { CHOICE, ENOUGH, MARKS, outcome, tally, type Ctx } from '../core/diary';
import { rowsOf } from '../core/invest';
import { day, euro, today } from '../core/money';
import { saveSetting } from '../core/store';
import { Amt, Empty, type View } from './kit';
import { diaryOf } from './Now';
import type { Data } from './useData';

/** Prezzo per quota nella prima fotografia dei titoli vicina alla data. Nessun prezzo stimato. */
const ctxOf = (d: Data): Ctx => ({ now: today(), asOf: d.asOf, items: d.items, euro, priceAt: (name, date) => { for (const s of [...d.snapshots].sort((a, b) => a.date.localeCompare(b.date))) { if (Date.parse(s.date) < Date.parse(date) - 7 * 864e5) continue; if (Date.parse(s.date) > Date.parse(date) + 45 * 864e5) return null; const r = rowsOf([s], d.meta).rows.find((x) => x.name === name); const q = r && Number(r.qty.replace(/\./g, '').replace(',', '.')); if (r?.value && q) return { price: r.value / q, date: s.date }; } return null; } });
export function Diary({ db, data, refresh }: View) {
  const l = [...diaryOf(data)].reverse(); const x = ctxOf(data); const t = tally(l, x);
  if (!l.length) return <><h1>Diario delle decisioni</h1><Empty title="Ancora nessuna decisione"><p>Quando tocchi Decidi su un consiglio, la scelta e il motivo finiscono qui. Dopo 3, 6 e 12 mesi vedi se seguirlo conveniva rispetto a non fare nulla.</p></Empty></>;
  return <><h1>Diario delle decisioni</h1>
    <section className="card" id="bilancio"><h2>Come se la cava l'app</h2>{t.n === 0 ? <p>Nessun consiglio ancora misurabile: il primo confronto arriva dopo tre mesi.</p> : <><div className="row"><span>Consigli misurati</span><strong>{t.n}</strong></div><div className="row"><span>Utili</span><strong>{t.good}</strong></div><div className="row"><span>Sbagliati</span><strong className={t.bad ? 'down' : ''}>{t.bad}</strong></div>{t.enough ? <div className="row"><span>Seguendoli tutti, rispetto a non fare nulla</span><strong className={t.sum < 0 ? 'down' : 'up'}><Amt c={t.sum} sign /></strong></div> : <p className="msg">Troppo pochi per giudicare: servono almeno {ENOUGH} casi misurati.</p>}</>}</section>
    {l.map((e) => <section className="card" key={e.id} data-diario={e.tip}><div className="tiphead"><h2 className="amt-line">{e.title}</h2><span className="mark word">{CHOICE[e.choice]}</span></div><p className="note">{day(e.at.slice(0, 10))}, con dati del {day(e.date)}</p>{e.why && <p>«{e.why}»</p>}
      {e.kind === 'altro' ? <p className="note">Questo consiglio non si misura in euro: resta la tua scelta.</p> : (() => { const l = MARKS.map((k) => outcome(e, k, x)); const wait = l.filter((r) => r.state === 'presto'); return <>{l.filter((r) => r.state !== 'presto').map((r) => <div className="row" key={r.months}><span>Dopo {r.months} mesi<small className="amt-line">{r.text}</small></span>{r.gain !== null && <strong className={r.gain < 0 ? 'down' : r.gain > 0 ? 'up' : ''}><Amt c={r.gain} sign /></strong>}</div>)}{wait.length > 0 && <p className="note">Confronto con il non fare nulla: {wait.map((r) => day(r.due)).join(', ')}.</p>}</>; })()}
      <button className="plain" onClick={async () => { if (confirm('Eliminare questa decisione dal diario?')) { await saveSetting(db, 'diario', diaryOf(data).filter((k) => k.id !== e.id)); await refresh(); } }}>Elimina</button></section>)}</>;
}
