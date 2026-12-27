import { useState } from 'react';
import { monthlyOut, pension, RATES, tips, type Input, type Rates, type Tip } from '../core/advice';
import { sum } from '../core/dates';
import { day, euro, parseCents, today } from '../core/money';
import { resetAdvice, saveSetting } from '../core/store';
import { isFund, JAR } from '../core/wealth';
import { pacsOf } from './Pacs';
import { cashOf, Floor, floorOf, plannedOf } from './Forecast';
import { scen } from '../core/whatif';
import { Verdicts } from './Verdicts';
import type { Mkt } from './Market';
import { Cover } from './Cover';
import { NextEuro } from './NextEuro';
import { Resist } from './Resist';
import { Decide, diaryOf, isSettled } from './Now';
import { saved, type Entry } from '../core/diary';
import { basisOf, stale, type Basis } from '../core/basis';
import { Amt, BasisLine, Empty, once, Seg, Sheet, type View } from './kit';
import type { Data } from './useData';

const hidden = (d: Data) => (d.settings.get('visti') as Record<string, string> | undefined) ?? {};
const verdicts = (d: Data) => (d.settings.get('esame') as Record<string, 'tengo' | 'taglio'> | undefined) ?? {};
export function adviceInput(d: Data): Input | null {
  if (!d.asOf && !d.holdings.rows.length) return null;
  return { items: d.items, cats: d.cats, rec: d.rec, alerts: d.alerts, full: d.full, asOf: d.asOf ?? today(), account: d.cc, jar: d.lines.find((l) => l.id === JAR)?.cents ?? 0, finCash: cashOf(d).cents, floor: floorOf(d), planned: plannedOf(d), goals: sum(d.goals.filter((g) => g.date > today()).map((g) => g.have)), cashOut: cashOf(d).out.map((o) => ({ name: d.names.get(o.id) ?? 'Fineco', why: o.why })), stress: scen(d.settings.get('scenari') as never).severo, hasFineco: d.finIds.some((id) => !isFund(id) && d.each.get(id)?.cents != null), rows: d.holdings.rows, total: d.holdings.total, months: (d.settings.get('riserva') as number | undefined) ?? 3, rates: (d.settings.get('tasso') as Rates | undefined) ?? RATES, verdict: verdicts(d), choice: d.settings.get('mesianomali') as Input['choice'], euro, now: today(), pacs: pacsOf(d), cashOf: (a) => isFund(a) ? null : d.each.get(a)?.cash ?? null, nameOf: (a) => d.names.get(a) ?? 'Conto Fineco' };
}
/** Consigli attivi: quelli messi da parte tornano dopo 90 giorni. */
const allTips = once((d: Data): Tip[] => { const x = adviceInput(d); return x ? tips(x) : []; });
export function activeTips(d: Data): Tip[] { const h = hidden(d); const now = Date.now(); return allTips(d).filter((t) => !isSettled(d, t.id) && !(h[t.id] && now - Date.parse(h[t.id]) < 90 * 86400000)); }
const AREA = { subito: 'Da vedere subito', risparmio: 'Dove puoi risparmiare', sicurezza: 'Prima la riserva', portafoglio: 'Sul portafoglio' } as const;

/** Consigli sospesi: i dati su cui si reggono sono troppo vecchi. */
export const tipBasis = (d: Data, t: Tip): Basis => basisOf(t, d.asOf, d.current.map((s) => s.date).sort()[0] ?? null, d.full.length);
export const splitTips = (d: Data) => { const l = activeTips(d).map((t) => ({ t, b: tipBasis(d, t) })); return { live: l.filter((x) => !stale(x.b, today())), held: l.filter((x) => stale(x.b, today())) }; };
export function TipCard({ t, b, decide }: { t: Tip; b: Basis; decide?: () => void }) {
  return <section className="card tip" data-tip={t.id}><div className="tiphead"><h2 className="amt-line">{t.title}</h2>{(t.year > 0 || t.once) && <span className="gain">{t.sure ? '' : '≈ '}<Amt c={t.once ?? t.year} /><small>{t.once ? 'una volta' : "all'anno"}</small></span>}</div><p className="amt-line">{t.why}</p><p className="todo-line amt-line"><strong>Cosa fare.</strong> {t.todo}</p><BasisLine b={b} />{decide && <button className="second" onClick={decide}>Decidi</button>}</section>;
}
export function Advice(v: View & { go: (t: string) => void; m: Mkt; first?: 'proposte' | 'euro' | 'tenuta' }) {
  const [tab, setTab] = useState<'consigli' | 'proposte' | 'euro' | 'tenuta'>(v.first ?? 'consigli'); const x = adviceInput(v.data);
  if (!x) return <><h1>Consigli</h1><Empty title="Servono i tuoi dati"><p>Importa i movimenti Intesa e i titoli Fineco: i consigli nascono da lì.</p></Empty></>;
  return <><h1>Consigli</h1><div className="tight"><Seg label="Sezione" value={tab} onChange={setTab} options={{ consigli: 'Risparmia', proposte: 'Titoli', euro: 'Nuovi soldi', tenuta: 'Tenuta' }} /></div>{tab === 'consigli' ? <Tips {...v} x={x} /> : tab === 'proposte' ? <Verdicts {...v} /> : tab === 'tenuta' ? <><Resist {...v} x={x} /><Cover {...v} x={x} /></> : <NextEuro {...v} x={x} />}</>;
}
function Tips({ db, data, refresh, x, go }: View & { x: Input; go: (t: string) => void }) {
  const [ask, setAsk] = useState<Tip | null>(null); const { live, held } = splitTips(data); const list = live.map((x) => x.t); const [set, setSet] = useState(false); const [floor, setFloor] = useState(false); const [again, setAgain] = useState(false); const [msg, setMsg] = useState('');
  const judge = data.rec.filter((r) => r.active && r.cents < 0 && r.cat !== 'casa'); const v = verdicts(data); const open = judge.filter((r) => !v[r.id]); const out = monthlyOut(x);
  const vote = async (id: string, k: 'tengo' | 'taglio' | null) => { const n = { ...v }; if (k) n[id] = k; else delete n[id]; await saveSetting(db, 'esame', n); const tip = 'taglio:' + id; const r = data.rec.find((q) => q.id === id); const old = diaryOf(data); const young = (e: Entry) => e.tip === tip && Date.now() - Date.parse(e.at) < 7 * 864e5;
    if (k === 'taglio' && r && !old.some(young)) { const keys = new Set(r.keys); await saveSetting(db, 'diario', [...old, { id: 'd' + Date.now().toString(36), at: new Date().toISOString(), tip, title: 'Disdire ' + r.label, choice: 'seguo', why: '', kind: 'taglio', shop: r.shop, cents: r.cents, next: r.next, every: STEP[r.cadence], account: data.items.find((q) => keys.has(q.key))?.account, date: data.asOf ?? today() } satisfies Entry]); } else if (k === null && old.some(young)) await saveSetting(db, 'diario', old.filter((e) => !young(e))); await refresh(); };
  return <>
    {(data.full.length < 6 || !data.cc.length) && <section className="card warn" data-need><h2>Dammi più storia, ti do più consigli</h2><p>{data.full.length < 6 && `${data.full.length === 0 ? 'Non hai ancora un mese completo' : data.full.length === 1 ? 'Hai un mese completo' : `Hai ${data.full.length} mesi completi`} di movimenti. Esporta da Intesa gli ultimi 12 mesi: servono per rincari, pagamenti fissi, commissioni e categorie che crescono.`} {!data.cc.length && 'Scrivi anche il saldo del conto: senza, non posso dirti quanto puoi investire.'}</p><div className="two"><button className="second" onClick={() => go('importa')}>Importa</button><button className="second" onClick={() => go('conti')}>Scrivi i saldi</button></div></section>}
    <Pension />
    {(Object.keys(AREA) as (keyof typeof AREA)[]).map((a) => { const l = list.filter((t) => t.area === a); return l.length ? <div className="stack" key={a}><h3>{AREA[a]}</h3>{l.map((t) => <TipCard key={t.id} t={t} b={tipBasis(data, t)} decide={() => setAsk(t)} />)}</div> : null; })}
    {held.length > 0 && <section className="card warn" data-sospesi><h2>{held.length === 1 ? 'Un consiglio sospeso' : `${held.length} consigli sospesi`}</h2><p>I dati sono troppo vecchi per fidarsi: {held.map((x) => x.t.title).join('; ')}.</p><button className="second" onClick={() => go('importa')}>Aggiorna i dati</button></section>}{ask && <Decide db={db} data={data} refresh={refresh} tip={ask.id} title={ask.title} date={tipBasis(data, ask).date} close={() => setAsk(null)} />}
    {!list.length && !held.length && <p className="msg">Nessun consiglio aperto. Con più mesi di movimenti ne compariranno altri.</p>}
    {judge.length > 0 && <section className="card"><h2>{open.length ? 'Ti serve ancora?' : 'Pagamenti ricorrenti valutati'}</h2><p className="note">Rispondi una volta: quelli da tagliare entrano nel conto del risparmio.</p>{judge.map((r) => <div className="ask" key={r.id}><div className="row"><span>{r.label}<small>{r.cadence}{v[r.id] ? `, ${v[r.id] === 'tengo' ? 'lo tieni' : 'da tagliare'}` : ''}</small></span><strong><Amt c={-r.monthly * 12} /> /anno</strong></div>{v[r.id] ? <button className="plain" onClick={() => vote(r.id, null)}>Cambia risposta</button> : <div className="two"><button className="second" onClick={() => vote(r.id, 'tengo')}>Sì, lo tengo</button><button className="second" onClick={() => vote(r.id, 'taglio')}>No, da tagliare</button></div>}</div>)}</section>}
    <Saved data={data} />
    <section className="card"><h2>Ricomincia</h2><p>I consigli si ricalcolano da soli a ogni nuovo dato. Se vuoi, puoi cancellare le tue risposte e ripartire da zero.</p><button className="second" onClick={() => setAgain(true)}>Rigenera i consigli da zero</button>{msg && <p className="msg" role="status">{msg}</p>}</section>
    <section className="card"><h2>Le tue ipotesi</h2><div className="row"><span>Riserva per imprevisti<small>{out > 0 ? <>{x.months} mesi, <Amt c={Math.round(out * x.months)} /></> : `${x.months} mesi di spese`}</small></span><button className="plain" onClick={() => setSet(true)}>Modifica</button></div><div className="row"><span>Soglia minima di liquidità<small>vale se supera i mesi di riserva</small></span><button className="plain" onClick={() => setFloor(true)}>{x.floor ? <Amt c={x.floor} /> : 'Imposta'}</button></div>{!!x.planned && <div className="row"><span>Spese previste entro un anno<small>da Simula, Eventi previsti</small></span><strong><Amt c={x.planned} /></strong></div>}{!!x.goals && <div className="row"><span>Già destinati a obiettivi</span><strong><Amt c={x.goals} /></strong></div>}{x.cashOut?.map((o) => <p className="msg bad" key={o.name}>Non conto la liquidità di {o.name}: {o.why}.</p>)}<div className="row"><span>Rendimento netto di un deposito<small>{x.rates.label}</small></span><strong>{x.rates.net.toLocaleString('it-IT')}%</strong></div></section>
    <p className="note">Osservazioni calcolate sui tuoi dati, non consulenza finanziaria o fiscale. Tassi e regole sono di dicembre 2026 e non si aggiornano da soli.</p>
    {floor && <Floor now={x.floor ?? 0} close={() => setFloor(false)} save={async (c) => { await saveSetting(db, 'soglia', c || undefined); await refresh(); setFloor(false); }} />}
    {again && <Again db={db} data={data} refresh={refresh} close={() => setAgain(false)} done={() => { setMsg('Fatto: consigli ricalcolati da zero.'); }} />}{set && <Assume db={db} data={data} refresh={refresh} x={x} close={() => setSet(false)} />}</>;
}
const STEP: Record<string, number> = { mensile: 1, bimestrale: 2, trimestrale: 3, semestrale: 6, annuale: 12 };
/** Risparmio ottenuto davvero: conta solo gli addebiti che dovevano arrivare e non sono arrivati. */
function Saved({ data }: { data: Data }) {
  const l = diaryOf(data).filter((e) => e.kind === 'taglio').map((e) => ({ e, s: saved(e, data.items, data.asOf ?? today()) })); if (!l.length) return null; const t = sum(l.map((x) => x.s?.cents ?? 0));
  return <section className="card" id="risparmio-vero"><h2>Risparmio ottenuto davvero</h2><div className="big"><Amt c={t} /></div>{l.map(({ e, s }) => <div className="row" key={e.id}><span>{e.title}<small>{!s ? `deciso il ${day(e.at.slice(0, 10))}, servono movimenti più recenti` : s.came ? `ancora addebitato ${s.came} ${s.came === 1 ? 'volta' : 'volte'}: controlla la disdetta` : s.missed ? `${s.missed} ${s.missed === 1 ? 'addebito evitato' : 'addebiti evitati'}, controllato al ${day(s.asOf)}` : `prossimo addebito atteso il ${day(e.next!)}`}</small></span><strong className={s?.came ? 'down' : ''}><Amt c={s?.cents ?? 0} /></strong></div>)}<p className="note">Conto solo gli addebiti che dovevano arrivare e non sono arrivati.</p></section>;
}
function Pension() {
  const now = today(); const y = now.slice(0, 4); const [open, setOpen] = useState(false); const [paid, setPaid] = useState(''); const [add, setAdd] = useState('1.000'); const [rate, setRate] = useState(33);
  const left = Math.round((Date.parse(y + '-12-31') - Date.parse(now)) / 86400000); if (left > 60) return null;
  const r = pension(parseCents(paid || '0') ?? 0, parseCents(add || '0') ?? 0, rate);
  return <section className="card warn" data-tip="pensione"><h2>Fondo pensione: {left === 0 ? 'ultimo giorno' : left === 1 ? 'manca 1 giorno' : `mancano ${left} giorni`}</h2><p>Quello che versi entro il {day(y + '-12-31')} riduce il reddito tassato del {y}, fino a 5.300 € compresi i contributi del datore di lavoro.</p>{!open ? <button className="second" onClick={() => setOpen(true)}>Calcola quanto mi rende</button> : <><label className="field">Già versato nel {y}, tuo più datore, senza TFR €<input id="pen-gia" value={paid} placeholder="0" onChange={(e) => setPaid(e.target.value)} /></label><label className="field">Quanto potresti aggiungere €<input id="pen-piu" value={add} onChange={(e) => setAdd(e.target.value)} /></label><label className="field">La tua aliquota IRPEF più alta<select id="pen-ali" value={rate} onChange={(e) => setRate(Number(e.target.value))}><option value={23}>23%, fino a 28.000 €</option><option value={33}>33%, da 28.000 a 50.000 €</option><option value={43}>43%, oltre 50.000 €</option></select></label><div className="big" id="pen-out"><Amt c={r.saving} /></div><p>di tasse in meno, stimate senza addizionali. Spazio rimasto: <Amt c={r.room} />.{r.over > 0 && <> <Amt c={r.over} /> supererebbero il tetto.</>}</p><p>I soldi restano vincolati quasi sempre fino alla pensione. Chiedi al fondo entro quando deve arrivare il bonifico e verifica con il CAF: è una stima, non un calcolo fiscale.</p></>}</section>;
}
function Again({ db, refresh, close, done }: View & { close: () => void; done: () => void }) {
  const [o, setO] = useState({ visti: true, esame: true, ipotesi: true, protezioni: false, titoli: false }); const L: [keyof typeof o, string, string][] = [['visti', 'Consigli già decisi', 'Tornano visibili, il diario resta'], ['esame', 'Risposte sui pagamenti ricorrenti', 'Ti richiedo se servono ancora'], ['ipotesi', 'Riserva e rendimento del deposito', 'Tornano ai valori iniziali'], ['protezioni', 'Risposte sulle protezioni', 'Si azzera quella parte della copertura'], ['titoli', 'Regole sui titoli', 'Quanto ne volevi, risposte e motivi']];
  return <Sheet title="Da zero" close={close}><p>Scegli cosa cancellare. Movimenti, titoli, saldi, PAC e schede restano.</p>{L.map(([k, t, d]) => <label className="row pickrow" key={k}><span>{t}<small>{d}</small></span><input type="checkbox" data-reset={k} checked={o[k]} onChange={(e) => setO({ ...o, [k]: e.target.checked })} /></label>)}<button disabled={!Object.values(o).some(Boolean)} onClick={async () => { await resetAdvice(db, [...(o.visti ? ['visti'] : []), ...(o.esame ? ['esame'] : []), ...(o.ipotesi ? ['riserva', 'tasso'] : []), ...(o.protezioni ? ['protezioni'] : [])], o.titoli); if (o.visti) await saveSetting(db, 'ripartenza', new Date().toISOString()); await refresh(); done(); close(); }}>Rigenera</button></Sheet>;
}
function Assume({ db, refresh, x, close }: View & { x: Input; close: () => void }) {
  const [m, setM] = useState(String(x.months)); const [r, setR] = useState(String(x.rates.net).replace('.', ',')); const mm = Number(m), rr = Number(r.replace(',', '.')); const ok = mm >= 1 && mm <= 24 && Number.isInteger(mm) && rr >= 0 && rr < 15 && r.trim() !== '';
  return <Sheet title="Le tue ipotesi" close={close}><label className="field">Mesi di spese da tenere come riserva<input id="mesi" inputMode="numeric" value={m} onChange={(e) => setM(e.target.value)} /></label><label className="field">Rendimento netto annuo di un deposito %<input id="tasso" inputMode="decimal" value={r} onChange={(e) => setR(e.target.value)} /></label><button disabled={!ok} onClick={async () => { await saveSetting(db, 'riserva', mm); if (rr !== x.rates.net) await saveSetting(db, 'tasso', { net: rr, label: 'scritto da te il ' + day(today()) }); await refresh(); close(); }}>Salva</button></Sheet>;
}
