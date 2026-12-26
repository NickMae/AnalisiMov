import { useState } from 'react';
import { monthName } from '../core/dates';
import { linkOf, suggestTitle, summary, type Alias, type FinMove } from '../core/finmov';
import { day } from '../core/money';
import { saveSetting } from '../core/store';
import { Amt, Empty, Seg, type View } from './kit';

export const aliasOf = (d: View['data']) => (d.settings.get('finnomi') as Alias | undefined) ?? {};
/** Titoli comprati il cui nome abbreviato non e' ancora collegato al portafoglio. */
export const unlinked = (d: View['data']) => { const a = aliasOf(d); return [...new Set(d.moves.filter((m) => m.kind === 'acquisto').map((m) => m.name!))].filter((n) => !(n in a) && !linkOf(n, a, d.holdings.rows)); };
export function Links({ db, data, refresh }: View) {
  const open = unlinked(data); const rows = data.holdings.rows; const [pick, setPick] = useState<Alias>({}); if (!open.length || !rows.length) return null;
  const of = (n: string) => pick[n] ?? suggestTitle(n, data.moves, rows)?.name ?? '';
  return <section className="card warn" id="collega"><h2>Collega i nomi dei titoli</h2><p>Nei movimenti Fineco abbrevia i nomi. Controlla le proposte, poi conferma.</p>{open.map((n) => <label className="field" key={n}>{n}<select data-link={n} value={of(n)} onChange={(e) => setPick({ ...pick, [n]: e.target.value })}><option value="">Nessuno, non è in portafoglio</option>{rows.map((r) => <option key={r.name}>{r.name}</option>)}</select></label>)}<button onClick={async () => { await saveSetting(db, 'finnomi', { ...aliasOf(data), ...Object.fromEntries(open.map((n) => [n, of(n)])) }); await refresh(); }}>Conferma i collegamenti</button></section>;
}
const LABEL: Record<FinMove['kind'], string> = { acquisto: 'Acquisto', vendita: 'Vendita', dividendo: 'Dividendo', ritenuta: 'Ritenuta', pensione: 'Fondo pensione', costo: 'Costo del conto', altro: '' };
export function FinHistory(v: View & { go: (t: string) => void }) {
  const { data, go } = v; const [kind, setKind] = useState<'tutti' | 'titoli' | 'cedole' | 'altro'>('tutti'); const [acc, setAcc] = useState(''); const [q, setQ] = useState(''); const [n, setN] = useState(60); const alias = aliasOf(data);
  if (!data.moves.length) return <><h1>Storico Fineco</h1><Empty title="Nessun movimento"><p>In Fineco apri Movimenti, scegli il periodo più lungo e scarica l'Excel. Poi caricalo nel conto giusto.</p><button onClick={() => go('importa')}>Vai a Importa</button></Empty></>;
  const full = (m: FinMove) => (m.name ? linkOf(m.name, alias, data.holdings.rows) ?? m.name : null); const mine = data.moves.filter((m) => !acc || m.account === acc); const s = summary(mine.filter((m) => m.booked)); const used = data.finIds.filter((id) => data.moves.some((m) => m.account === id));
  const g = { tutti: () => true, titoli: (m: FinMove) => m.kind === 'acquisto' || m.kind === 'vendita', cedole: (m: FinMove) => m.kind === 'dividendo' || m.kind === 'ritenuta', altro: (m: FinMove) => ['pensione', 'costo', 'altro'].includes(m.kind) }[kind]; const w = q.trim().toLowerCase();
  const list = mine.filter(g).filter((m) => !w || `${m.title} ${m.full} ${full(m) ?? ''}`.toLowerCase().includes(w)); const shown = list.slice(0, n); const dates = data.finImports.filter((i) => i.from && (!acc || (i.account ?? data.finIds[0]) === acc));
  return <><h1>Storico Fineco</h1><p className="lead">Solo consultazione: non entra in saldi, spese o patrimonio.</p><Links {...v} />
    {used.length > 1 && <label className="field">Conto<select value={acc} onChange={(e) => setAcc(e.target.value)}><option value="">Tutti</option>{used.map((id) => <option key={id} value={id}>{data.names.get(id)}</option>)}</select></label>}
    <section className="card"><h2>{dates.length ? `Dal ${day(dates.map((i) => i.from!).sort()[0])} al ${day(dates.map((i) => i.to!).sort().at(-1)!)}` : 'Riepilogo'}</h2>{([['Titoli comprati', s.bought], ['Titoli venduti', s.sold], ['Dividendi netti', s.dividends], ['Versato al fondo pensione', s.pension], ['Costi del conto e bollo', s.costs]] as const).filter(([, c]) => c).map(([t, c]) => <div className="row" key={t}><span>{t}</span><strong><Amt c={c} /></strong></div>)}</section>
    <Seg label="Tipo" value={kind} onChange={(k) => { setKind(k); setN(60); }} options={{ tutti: 'Tutti', titoli: 'Titoli', cedole: 'Dividendi', altro: 'Altro' }} /><label className="field">Cerca<input type="search" id="cerca-fin" value={q} placeholder="Titolo o descrizione" onChange={(e) => { setQ(e.target.value); setN(60); }} /></label>
    {[...new Set(shown.map((m) => m.date.slice(0, 7)))].map((ym) => <section className="card" key={ym}><h2>{monthName(ym)}</h2>{shown.filter((m) => m.date.startsWith(ym)).map((m) => <div className="row" key={m.key} data-finmove={m.kind}><span className="amt-line">{full(m) ?? (LABEL[m.kind] || m.title)}<small>{day(m.date)}{m.name ? `, ${LABEL[m.kind].toLowerCase()}` : m.kind === 'altro' ? '' : `, ${m.title}`}{m.qty ? `, ${m.qty.toLocaleString('it-IT')} ${m.qty === 1 ? 'quota' : 'quote'}` : ''}{m.qty && (m.kind === 'acquisto' || m.kind === 'vendita') ? <>, <Amt c={Math.round(Math.abs(m.cents) / m.qty)} /> l'una</> : ''}{m.booked ? '' : ', in attesa'}</small></span><strong><Amt c={m.cents} /></strong></div>)}</section>)}
    {!list.length && <p className="msg">Nessun movimento trovato.</p>}{list.length > n && <button className="second" onClick={() => setN(n + 60)}>Mostra altri</button>}</>;
}
