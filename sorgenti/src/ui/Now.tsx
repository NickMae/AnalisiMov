import { useState, type ReactNode } from 'react';
import type { Basis } from '../core/basis';
import { diffDays, monthName } from '../core/dates';
import { CHOICE, settled, type Choice3, type Entry } from '../core/diary';
import { day, today } from '../core/money';
import { pacMonthly } from '../core/pac';
import { sale } from '../core/rebalance';
import { saveSetting } from '../core/store';
import { renewals, tensions } from '../core/tension';
import { scen } from '../core/whatif';
import { flow3 } from './Forecast';
import { About, Amt, BasisLine, Sheet, type View } from './kit';
import type { Mkt } from './Market';
import { pacsOf } from './Pacs';
import { splitTips } from './Tips';
import type { Data } from './useData';
import { judge } from './Verdicts';

export const diaryOf = (d: Data) => (d.settings.get('diario') as Entry[] | undefined) ?? [];
/** Dopo "Rigenera da zero" le scelte vecchie restano nel diario ma non nascondono piu' i consigli. */
export const isSettled = (d: Data, tip: string) => { const from = (d.settings.get('ripartenza') as string | undefined) ?? ''; return settled(diaryOf(d).filter((e) => e.at > from), tip, today()); };
/** `euro`: soldi in gioco, da perdere o da recuperare. `first`: senza questo gli altri consigli non reggono. */
export interface Action { id: string; title: ReactNode; plain: string; why: ReactNode; euro: number | null; unit: 'rischio evitato' | "all'anno" | 'una volta' | null; first?: boolean; to: string; act: string; basis: Basis; entry?: Partial<Entry> }
const FLOOR = 2000;
export function actionsOf(data: Data, m: Mkt): Action[] {
  const now = today(); const l: Action[] = []; const moves = data.asOf ?? '1970-01-01'; const mb = (flip: string, trust: Basis['trust'] = 'media'): Basis => ({ date: moves, from: 'movimenti', trust, flip }); const three = flow3(data); const f = three && diffDays(moves, now) <= 35 ? three.f : null;
  if (f) { const t = tensions(f, three!.x.floor ?? 0)[0]; if (t) l.push({ id: 'tensione:' + t.date.slice(0, 7), plain: t.kind === 'scoperto' ? 'Il conto non basterà' : 'Il conto scende sotto la tua soglia', title: t.kind === 'scoperto' ? `Il ${day(t.date)} il conto non basterà` : `Il ${day(t.date)} scendi sotto la tua soglia`, why: <>{t.causes.length ? <>Pesano {t.causes.map((c, i) => <span key={i}>{i ? ' e ' : ''}{c.label} (<Amt c={-c.cents} />)</span>)}.</> : 'Pesano le spese di tutti i giorni.'} Mancano circa <About c={t.miss} />.</>, euro: t.miss, unit: 'rischio evitato', first: t.kind === 'scoperto', to: 'simula', act: 'Guarda quando e perché', basis: mb('Un’entrata, una spesa spostata o una rata rinviata.', f.trust === 'alta' ? 'alta' : f.trust === 'media' ? 'media' : 'bassa') }); }
  const back = data.backupAt ? diffDays(data.backupAt.slice(0, 10), now) : null; if (data.items.length && (back === null || back > 30)) l.push({ id: 'backup', plain: 'Fai un backup', title: back === null ? 'Fai il primo backup' : `Rifai il backup, ha ${back} giorni`, why: 'I dati esistono solo su questo iPhone. Se si perde, si perdono con lui.', euro: null, unit: null, first: true, to: 'backup', act: 'Vai al backup', basis: { date: now, from: 'movimenti', trust: 'alta', flip: 'Un backup nuovo.' } });
  const { live, held } = splitTips(data); const J = judge(data, m); const stop = J.filter((x) => x.v.word === 'sospeso' && x.b.from === 'titoli').length; if (held.length || stop) l.push({ id: 'vecchi', plain: 'Aggiorna i dati', title: 'Aggiorna i dati', why: `${held.length + stop === 1 ? 'Un consiglio è sospeso' : `${held.length + stop} consigli sono sospesi`}: ${held.length ? `i movimenti si fermano al ${day(moves)}` : 'i titoli hanno più di 35 giorni'}.`, euro: null, unit: null, first: true, to: 'importa', act: 'Aggiorna', basis: mb('Dati più recenti.', 'alta') });
  for (const { t, b } of live) { const c = t.once ?? t.year; const need = t.id === 'riserva' || t.id.startsWith('pac-saldo'); if (t.area === 'portafoglio' || (c < FLOOR && !need)) continue; l.push({ id: t.id, plain: t.title, title: <span className="amt-line">{t.title}</span>, why: <span className="amt-line">{t.why}</span>, euro: c || null, unit: c ? (t.once ? 'una volta' : "all'anno") : null, first: need, to: 'consigli', act: 'Vedi cosa fare', basis: b }); }
  const drops = scen(data.settings.get('scenari') as never).severo; const monthly = pacMonthly(pacsOf(data), now);
  for (const x of J) if (x.v.word === 'vendi' || x.v.word === 'riduci' || x.v.word === 'compra') { const s = x.v.word === 'compra' ? null : sale(x.r, x.v.cents, data.holdings.total, x.rule.target ?? 0, { fee: null, drop: drops[x.r.cls] ?? 50, monthly }); l.push({ id: 'titolo:' + x.r.name, plain: `${x.r.name}: ${x.v.word}`, title: `${x.r.name}: ${x.v.head.charAt(0).toLowerCase() + x.v.head.slice(1)}`, why: x.v.word === 'compra' ? 'Basta usare i prossimi versamenti, senza fretta.' : 'Puoi venderne, non fare nulla o correggere con i prossimi acquisti: i conti sono lì.', euro: s?.severe ?? null, unit: s ? 'rischio evitato' : null, to: x.v.word === 'compra' ? 'euro' : 'proposte', act: 'Confronta le strade', basis: x.b, entry: entryOf(x) }); }
  for (const r of renewals(data.rec, now)) l.push({ id: 'rinnovo:' + r.r.id + r.date, plain: `${r.r.label} si rinnova`, title: `${r.r.label} si rinnova il ${day(r.date)}`, why: `Se non ti serve, decidi entro il ${day(r.by)}. Il preavviso vero è nel contratto.`, euro: -r.r.cents, unit: "all'anno", to: 'fisse', act: 'Vedi i pagamenti fissi', basis: mb('La disdetta, o un prezzo nuovo.') });
  const seen = new Set<string>(); return l.filter((a) => !isSettled(data, a.id) && !seen.has(a.id) && !!seen.add(a.id)).sort((a, b) => Number(!!b.first) - Number(!!a.first) || (b.euro ?? 0) - (a.euro ?? 0));
}
export const entryOf = (x: ReturnType<typeof judge>[number]): Partial<Entry> => ({ kind: x.v.word === 'compra' ? 'compra' : 'vendi', name: x.r.name, qty: Math.max(0, Math.round(x.v.qty * 1000) / 1000), price: x.v.qty ? x.v.cents / x.v.qty : undefined });
const HEAD = (a: Action) => <><h3>{a.title}</h3>{a.euro !== null && <span className="gain"><About c={a.euro} /><small>{a.unit}</small></span>}</>;
/** `prima`: la mossa che conta di piu', in cima. `altre`: due righe chiuse, sotto i riquadri. */
export function NowCard({ db, data, refresh, m, go, part }: View & { m: Mkt; go: (t: string) => void; part: 'prima' | 'altre' }) {
  const l = actionsOf(data, m); const [ask, setAsk] = useState<Action | null>(null); const last = data.full.at(-1); const done = ((data.settings.get('revisioni') as string[] | undefined) ?? []).includes(last ?? ''); const fixed = (a: Action) => ['backup', 'vecchi'].includes(a.id); const a = l[0];
  const sheet = ask && <Decide db={db} data={data} refresh={refresh} tip={ask.id} title={ask.plain} date={ask.basis.date} entry={ask.entry} close={() => setAsk(null)} />;
  if (part === 'prima') return <section className="now" id="adesso">{!a ? <div className="nothing"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500" /></svg><p><strong>Niente da fare</strong><span>Nessuna mossa vale il tuo tempo, oggi.</span></p></div>
    : <article data-azione={a.id}><small className="todo1">Da fare adesso</small><div className="nowtop">{HEAD(a)}</div><button onClick={() => go(a.to)}>{a.act}</button><details><summary>Perché</summary><p>{a.why}</p><BasisLine b={a.basis} />{!fixed(a) && <button className="second" onClick={() => setAsk(a)}>Decidi</button>}</details></article>}{sheet}</section>;
  const rest = l.slice(1, 3); if (!rest.length && (!last || done)) return null;
  return <section className="now" id="poi">{rest.length > 0 && <h2>Poi, con calma</h2>}{rest.map((k) => <details className="nextact" key={k.id} data-azione={k.id}><summary><span className="nowtop">{HEAD(k)}</span></summary><div className="stack"><p>{k.why}</p><BasisLine b={k.basis} /><div className="two"><button onClick={() => go(k.to)}>{k.act}</button>{!fixed(k) && <button className="second" onClick={() => setAsk(k)}>Decidi</button>}</div></div></details>)}
    {l.length > 3 && <p className="note">{l.length === 4 ? 'Un’altra vale meno: la trovi in Consigli.' : `Altre ${l.length - 3} valgono meno: le trovi in Consigli.`}</p>}
    {last && !done && <button className="mv revisit" onClick={() => go('revisione')}><span className="grow">Revisione di {monthName(last).split(' ')[0]}<small>Cinque minuti, una decisione</small></span><i className="chev" aria-hidden="true" /></button>}{sheet}</section>;
}
/** Registra la scelta nel diario: il consiglio sparisce e tra 3, 6 e 12 mesi si confronta con il non fare nulla. */
export function Decide({ db, data, refresh, tip, title, date, entry, close }: View & { tip: string; title: string; date: string; entry?: Partial<Entry>; close: () => void }) {
  const [c, setC] = useState<Choice3 | null>(null); const [why, setWhy] = useState('');
  return <Sheet title="La tua decisione" close={close}><p className="amt-line"><strong>{title}</strong></p><div className="choices" role="group" aria-label="Scelta">{(Object.keys(CHOICE) as Choice3[]).map((k) => <button key={k} data-scelta={k} aria-pressed={c === k} onClick={() => setC(k)}>{CHOICE[k]}</button>)}</div><label className="field">Perché, facoltativo<input id="motivo" value={why} onChange={(e) => setWhy(e.target.value)} /></label><p className="note">{c === 'dopo' ? 'Te lo ripropongo tra due settimane.' : 'Non te lo ripropongo per tre mesi. Dopo 3, 6 e 12 mesi ti dico com’è andata rispetto a non fare nulla.'}</p>
    <button disabled={!c} onClick={async () => { await saveSetting(db, 'diario', [...diaryOf(data), { kind: 'altro', ...entry, id: 'd' + Date.now().toString(36), at: new Date().toISOString(), tip, title, choice: c!, why: why.trim(), date } as Entry]); await refresh(); close(); }}>Salva nel diario</button></Sheet>;
}
