import { useState } from 'react';
import { sameDay } from '../core/dates';
import type { Goal } from '../core/db';
import { BLANK, live, type Life } from '../core/life';
import { day, parseCents, today } from '../core/money';
import type { SimInput } from '../core/simulate';
import { saveSetting } from '../core/store';
import { About, Amt, Seg, Sheet, type View } from './kit';

type Kind = 'casa' | 'auto' | 'figli' | 'pausa' | 'altro'; type Form = Record<keyof Life, string> & { kind: Kind };
const KIND: Record<Kind, string> = { casa: 'Casa', auto: 'Auto', figli: 'Figli', pausa: 'Pausa dal lavoro', altro: 'Altro' };
const HINT: Record<Kind, string> = { casa: 'Nella spesa mensile metti la differenza rispetto a oggi: se smetti di pagare un affitto, scrivi un numero negativo.', auto: 'Nella spesa mensile metti assicurazione, bollo e carburante in più rispetto a oggi.', figli: 'Metti nido, spese e reddito in meno. Gli aiuti vanno tolti dalla spesa mensile.', pausa: 'Scrivi quanto reddito perdi e per quanti mesi.', altro: 'Riempi solo quello che ti serve.' };
const FIELDS: Record<Kind, (keyof Life)[]> = { casa: ['once', 'monthly', 'loan', 'rate', 'years', 'asset', 'trend'], auto: ['once', 'monthly', 'loan', 'rate', 'years', 'asset', 'trend'], figli: ['once', 'monthly', 'income', 'months'], pausa: ['income', 'months', 'monthly', 'once'], altro: ['once', 'monthly', 'income', 'months'] };
const NAME: Partial<Record<keyof Life, string>> = { once: 'Spesa iniziale €', monthly: 'Spesa in più al mese €', income: 'Reddito in meno, %', months: 'Per quanti mesi, vuoto se per sempre', loan: 'Mutuo o finanziamento €', rate: 'Tasso annuo %', years: 'Durata in anni', asset: 'Valore del bene €', trend: 'Quanto cambia valore ogni anno, %' }; const CENTS = ['once', 'monthly', 'loan', 'asset'];
const empty = (kind: Kind): Form => ({ ...Object.fromEntries(Object.keys(BLANK).map((k) => [k, ''])), kind, name: KIND[kind], from: sameDay(today(), 6) }) as Form;
const num = (s: string) => Number(s.trim().replace(',', '.').replace('−', '-'));
function read(f: Form): Life | string { const o = { ...BLANK, name: f.name.trim() || KIND[f.kind], from: f.from } as Life; for (const k of FIELDS[f.kind]) { const t = String(f[k]).trim(); if (!t) continue; const neg = /^[-−]/.test(t); const v = CENTS.includes(k) ? parseCents(t.replace(/^[-−]/, '')) : num(t); if (v === null || !Number.isFinite(v)) return `${NAME[k]}: scrivi un numero`; (o[k] as number) = CENTS.includes(k) && neg ? -v : v; } if (!o.from) return 'Scegli una data'; if (o.income < 0 || o.income > 100) return 'Il reddito in meno va da 0 a 100'; if (o.loan > 0 && !(o.years > 0 && o.years <= 40 && o.rate >= 0 && o.rate < 30)) return 'Per il finanziamento servono tasso e durata'; if (Math.abs(o.trend) > 50) return 'La variazione annua va da −50 a 50'; if (!FIELDS[f.kind].some((k) => o[k])) return 'Scrivi almeno un numero'; return o; }
export function LifeView({ db, data, refresh, base }: View & { base: SimInput | null }) {
  const saved = (data.settings.get('scelte') as Form[] | undefined) ?? []; const [edit, setEdit] = useState<number | null>(null); const pair = saved.slice(0, 2); const goals: Goal[] = data.goals;
  if (!base) return <section className="card warn"><h2>Dati insufficienti</h2><p>Per confrontare due scelte servono il saldo e il mese tipo, qui sotto.</p></section>;
  const no = live(null, base, goals); const cols = [{ name: 'Come oggi', o: no }, ...pair.map((f) => { const l = read(f); return { name: f.name, o: typeof l === 'string' ? null : live(l, base, goals) }; })].filter((c) => c.o); const save = async (l: Form[]) => { await saveSetting(db, 'scelte', l); await refresh(); };
  return <><section className="card" id="scelte"><h2>Confronta due scelte</h2><p className="tag">Scenari, non previsioni</p>{pair.map((f, i) => <div className="row" key={i}><span>{f.name}<small>dal {day(f.from)}</small></span><span className="right"><button className="plain" onClick={() => setEdit(i)}>Cambia</button><button className="plain" onClick={() => void save(saved.filter((_, k) => k !== i))}>Togli</button></span></div>)}{pair.length < 2 && <button className={pair.length ? 'second' : ''} onClick={() => setEdit(pair.length)}>{pair.length ? 'Aggiungi la seconda scelta' : 'Aggiungi una scelta'}</button>}</section>
    {cols.length > 1 && <section className="card" id="scelte-esito"><h2>Come cambia</h2><div className="wide"><table className="cmp"><thead><tr><th />{cols.map((c) => <td key={c.name}>{c.name}</td>)}</tr></thead><tbody>
      {no.at.map((a, i) => <tr key={'c' + a.years}><th>Liquidità tra {a.years} {a.years === 1 ? 'anno' : 'anni'}</th>{cols.map((c) => <td key={c.name}><About c={round(c.o!.at[i].cash)} /></td>)}</tr>)}
      <tr><th>Punto più basso</th>{cols.map((c) => <td key={c.name}><About c={round(c.o!.low.cents)} /><small>{day(c.o!.low.date)}</small></td>)}</tr>
      {no.at.map((a, i) => <tr key={'n' + a.years}><th>Patrimonio tra {a.years} {a.years === 1 ? 'anno' : 'anni'}</th>{cols.map((c) => <td key={c.name}><About c={round(c.o!.at[i].net)} /></td>)}</tr>)}
      {no.goals.map((g, i) => <tr key={g.name}><th>Obiettivo {g.name}</th>{cols.map((c) => <td key={c.name}>{c.o!.goals[i].ok ? 'coperto' : <span className="down">non coperto</span>}</td>)}</tr>)}</tbody></table></div>
      {cols.filter((c) => c.o!.short > 0).map((c) => <p className="msg bad" key={c.name}>{c.name}: i soldi non bastano. Mancherebbero fino a <About c={round(c.o!.short)} />.</p>)}{cols.filter((c) => c.o!.pay).map((c) => <p className="note" key={c.name}>{c.name}: rata calcolata <Amt c={c.o!.pay} /> al mese.</p>)}
      <p className="note">Rendimenti e mese tipo sono quelli centrali scritti in questa pagina. Il patrimonio comprende il valore del bene, tolto il debito che resta. Tasse, notaio e inflazione solo se li metti tu nelle spese.</p></section>}
    {edit !== null && <Edit f={saved[edit] ?? empty('casa')} close={() => setEdit(null)} save={async (f) => { const l = [...saved]; l[edit] = f; await save(l); setEdit(null); }} />}</>;
}
const round = (c: number) => Math.round(c / 10000) * 10000;
function Edit({ f, save, close }: { f: Form; save: (f: Form) => Promise<void>; close: () => void }) {
  const [o, setO] = useState(f); const [err, setErr] = useState('');
  return <Sheet title="Una scelta" close={close}><Seg label="Tipo" value={o.kind} onChange={(k) => setO({ ...o, kind: k, name: Object.values(KIND).includes(o.name) ? KIND[k] : o.name })} options={{ casa: 'Casa', auto: 'Auto', figli: 'Figli', pausa: 'Pausa', altro: 'Altro' }} /><p className="note">{HINT[o.kind]} Non propongo cifre: scrivi quelle che conosci.</p><label className="field">Nome<input id="sc-nome" value={o.name} onChange={(e) => setO({ ...o, name: e.target.value })} /></label><label className="field">Da quando<input type="date" id="sc-da" min={today()} value={o.from} onChange={(e) => setO({ ...o, from: e.target.value })} /></label>
    {FIELDS[o.kind].map((k) => <label className="field" key={k}>{NAME[k]}<input id={'sc-' + k} value={o[k]} onChange={(e) => setO({ ...o, [k]: e.target.value })} /></label>)}{err && <p className="msg bad" role="alert">{err}</p>}<button onClick={() => { const l = read(o); if (typeof l === 'string') return setErr(l); void save(o); }}>Salva la scelta</button></Sheet>;
}
