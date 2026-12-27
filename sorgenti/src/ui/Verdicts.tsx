import { useState } from 'react';
import { diffDays } from '../core/dates';
import { message } from '../core/errors';
import type { Row } from '../core/invest';
import { day, today } from '../core/money';
import { complete, dossierFor, parseDossiers, recent, validIsin, type Dossier, type Rule1 } from '../core/propose';
import type { Card } from '../core/radar';
import { saveInstrument, saveSetting } from '../core/store';
import { SORT, trust, verdict, type Verdict, type Word } from '../core/verdict';
import { stale, type Basis } from '../core/basis';
import { NONE } from '../core/invest';
import { pacMonthly } from '../core/pac';
import { bandOf, sale } from '../core/rebalance';
import { scen } from '../core/whatif';
import { pacsOf } from './Pacs';
import { Amt, BasisLine, Empty, pct, Sheet, type View } from './kit';
import { Bounds, hitsOf, NewsRow, radarOf, type Mkt } from './Market';
import type { Data } from './useData';

export const TONE: Record<Word, string> = { vendi: 'v-sell', riduci: 'v-cut', compra: 'v-buy', decidi: 'v-ask', prezzo: 'v-info', sospeso: 'v-stop', tieni: 'v-hold' };
export const WORD: Record<Word, string> = { vendi: 'Vendi', riduci: 'Riduci', compra: 'Compra', decidi: 'Decidi tu', prezzo: 'Solo prezzo', sospeso: 'Sospeso', tieni: 'Tieni' };
export interface Judged { r: Row; rule: Rule1; v: Verdict; card: Card | null; d: Dossier | null; b: Basis }
/** Un solo giudizio per titolo, uguale in Home, Consigli e nelle domande. */
export function judge(data: Data, m: Mkt): Judged[] {
  const on = !!data.settings.get('chiave'); const rd = on ? radarOf(data, m) : null; const cards = new Map((rd?.mine ?? []).map((c) => [c.row!.name, c])); const unknown = new Set((rd?.unknown ?? []).map((r) => r.name)); const meta = new Map(data.meta.map((x) => [x.name, x])); const list = ((data.settings.get('schede') as Dossier[] | undefined) ?? []).map(complete);
  return data.holdings.rows.map((r): Omit<Judged, 'b'> => { const rule: Rule1 = meta.get(r.name) ?? {}; const card = cards.get(r.name) ?? null; return { r, rule, card, d: dossierFor(r.name, rule.isin, list), v: verdict(r, rule, data.holdings.total, card, !on ? 'spento' : unknown.has(r.name) ? 'ignoto' : card ? 'ok' : 'attesa') }; }).map((x) => ({ ...x, b: basis(x, data) })).map((x) => (x.v.word !== 'decidi' && x.v.word !== 'tieni' && stale(x.b, today()) ? { ...x, v: { ...x.v, word: 'sospeso' as Word, head: 'Giudizio sospeso, dati vecchi', why: `${x.b.from === 'prezzi' ? 'I prezzi' : 'I titoli'} sono del ${day(x.b.date)}.`, todo: x.b.from === 'prezzi' ? 'Aspetta i prezzi nuovi: arrivano da soli.' : 'Aggiorna i titoli da Fineco e il giudizio torna.', cents: 0, qty: 0 } } : x)).sort((a, b) => SORT.indexOf(a.v.word) - SORT.indexOf(b.v.word) || b.r.w - a.r.w);
}
/** Data dei titoli, o dei prezzi quando il giudizio nasce da quelli. */
function basis(x: Omit<Judged, 'b'>, d: Data): Basis {
  const price = x.v.from === 'prezzi' && !!x.card; const snap = d.current.map((s) => s.date).sort()[0] ?? '1970-01-01'; const t = x.rule.target;
  return { date: price ? x.card!.s.lastDate : snap, from: price ? 'prezzi' : 'titoli', trust: price ? 'bassa' : x.r.exact ? 'alta' : 'media', flip: price ? 'Un’inversione del prezzo, o se scrivi quanto ne vuoi avere.' : x.rule.again === 'no' ? 'La tua risposta su quel titolo.' : t !== undefined ? `Un peso tra ${pct(Math.max(0, t - bandOf(t)))} e ${pct(t + bandOf(t))}, o un obiettivo diverso.` : 'Quanto ne vuoi avere.' };
}
/** Ultima commissione scritta: di una vendita se c'e', altrimenti di un acquisto. Null se non la si conosce. */
export const feeOf = (d: Data): number | null => { const l = [...d.ops].filter((o) => o.fees > 0).sort((a, b) => b.date.localeCompare(a.date)); return (l.find((o) => o.type === 'vendita') ?? l[0])?.fees ?? null; };
export const Chip = ({ w, tag }: { w: Word; tag?: string }) => <span className={'verdict ' + TONE[w]} data-call={w}>{tag && w === 'prezzo' ? tag : WORD[w]}</span>;
/** Le tre strade a confronto, compreso il non fare nulla. */
function Roads({ x, data }: { x: Judged; data: Data }) {
  const target = x.rule.target ?? 0; const drops = scen(data.settings.get('scenari') as never).severo; const monthly = pacMonthly(pacsOf(data), today()); const s = sale(x.r, x.v.cents, data.holdings.total, target, { fee: feeOf(data), drop: drops[x.r.cls] ?? drops[NONE], monthly }); if (!s) return null;
  return <div className="roads" data-strade><div><p><strong>Vendere {s.share < 0.995 ? `il ${pct(s.share * 100, 0)}` : 'tutto'}</strong></p><p>Incassi circa <Amt c={s.cents} />, con {s.gain < 0 ? 'una perdita' : 'un guadagno'} di <Amt c={Math.abs(s.gain)} />. {s.fee === null ? 'Commissione non nota.' : <>Commissione come l’ultima scritta, <Amt c={s.fee} />.</>} Imposte non calcolate.</p></div>
    <div><p><strong>Non fare nulla</strong></p><p>Resta al {pct(x.r.w)}. In un ribasso severo questa parte perderebbe circa <Amt c={s.severe} />. Nessun costo.</p></div>
    {target > 0 && <div><p><strong>Correggere con i prossimi acquisti</strong></p><p>{s.months === null ? (monthly > 0 ? 'Con i PAC di oggi servirebbero più di dieci anni.' : 'Senza un PAC attivo non posso dire in quanto tempo.') : s.months === 0 ? 'Sei già vicino al peso scelto.' : <>Mettendo i PAC su altri titoli rientri in circa {s.months} {s.months === 1 ? 'mese' : 'mesi'}, senza vendere e a prezzi fermi.</>}</p></div>}</div>;
}
/** Il segnaposto {€} diventa un importo, cosi' "Nascondi importi" lo sfoca come gli altri. */
const Fill = ({ t, c, sure }: { t: string; c: number; sure: boolean }) => { const [a, b] = t.split('{€}'); return b === undefined ? <>{a}</> : <>{a}{sure ? '' : 'circa '}<Amt c={c} />{b}</>; };
export function Verdicts({ db, data, refresh, go, m }: View & { go: (t: string) => void; m: Mkt }) {
  const [open, setOpen] = useState<Row | null>(null); const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null); const [only, setOnly] = useState<Word | null>(null); const now = today(); const on = !!data.settings.get('chiave');
  if (!data.holdings.rows.length) return <Empty title="Servono i titoli"><p>Importa uno screenshot o una registrazione di Fineco: esamino ogni titolo che possiedi.</p><button onClick={() => go('importa')}>Importa</button></Empty>;
  const all = judge(data, m); const news = hitsOf(data, m.feed); const list = ((data.settings.get('schede') as Dossier[] | undefined) ?? []).map(complete); const n = (w: Word) => all.filter((x) => x.v.word === w).length; const shown = only ? all.filter((x) => x.v.word === only) : all; const cur = open && all.find((x) => x.r.name === open.name);
  const pick = async (i: HTMLInputElement) => { const f = i.files?.[0]; i.value = ''; if (!f) return; try { if (f.size > 1e6) throw new Error('Il file è troppo grande'); const l = parseDossiers(await f.text()); await saveSetting(db, 'schede', [...list.filter((o) => !l.some((x) => x.isin === o.isin)), ...l]); await refresh(); setMsg({ t: `${l.length} schede caricate.` }); } catch (e) { setMsg({ t: message(e), bad: true }); } };
  return <><div className="vcount" role="group" aria-label="Filtra per giudizio">{SORT.filter(n).map((w) => <button key={w} className={TONE[w]} aria-pressed={only === w} onClick={() => setOnly(only === w ? null : w)}><strong>{n(w)}</strong>{WORD[w]}</button>)}</div>
    {!on && <section className="card warn"><h2>Mancano i prezzi</h2><p>Servono per valore aggiornato, andamento e oscillazioni. Si attivano una volta, gratis.</p><button className="second" onClick={() => go('mercato')}>Attiva i prezzi</button></section>}
    {shown.map((x, i) => { const { r, rule, v, card, d, b } = x; const t = card && v.from === 'prezzi' ? trust(card.test) : null; const mine = news.filter((h) => h.names.includes(r.name) && h.topic !== 'altra comunicazione').slice(0, 3); const ev = d ? recent(d, now) : [];
      const ask = v.word === 'decidi'; const body = <><p className="vhead">{v.head}</p><p>{v.why}</p><p className="vtodo"><strong>Cosa fare.</strong> <Fill t={v.todo} c={v.cents} sure={r.exact} /></p>
        <div className="row"><span>Quanto ne hai<small>{pct(r.w)} dei tuoi titoli</small></span><span className="right"><strong>{r.value === null ? '–' : <Amt c={r.value} />}</strong><small className={r.gain < 0 ? 'down' : 'up'}><Amt c={r.gain} sign /></small></span></div>
        {v.note.map((x) => <p className="note" key={x}>{x}</p>)}{(v.word === 'vendi' || v.word === 'riduci') && <Roads x={x} data={data} />}<BasisLine b={b} />
        {mine.length > 0 && <details><summary>Ultime notizie: {mine.length}</summary>{mine.map((h) => <NewsRow key={h.u} h={h} />)}</details>}
        {t && <details><summary>Quanto posso fidarmi?</summary><p>{t.text}</p>{card!.range && <><h3>Tra un anno potrebbe valere</h3><Bounds r={card!.range} total={card!.now ?? r.value ?? undefined} /></>}</details>}
        {d && <details><summary>Scheda del {day(d.date)}</summary>{diffDays(d.date, now) > 30 && <p className="msg bad">È vecchia: aggiornala prima di decidere.</p>}{ev.length > 0 && <><h3>Notizie</h3><ul>{ev.map((e) => <li key={e.date + e.text}>{day(e.date)}: {e.text}</li>)}</ul></>}{([['Motivi per vendere', d.sell], ['Motivi per comprare', d.buy], ['A favore', d.good], ['Contro', d.bad], ['Da controllare', d.watch]] as const).map(([h, l]) => l.length > 0 && <div key={h}><h3>{h}</h3><ul>{l.map((x) => <li key={x}>{x}</li>)}</ul></div>)}<p><strong>{d.ask}</strong></p><p className="note">ISIN {d.isin}{rule.isin ? '' : ', da confermare'}. Fonti: {d.sources.join('; ')}.</p></details>}
        {rule.why && <p className="note">Perché ce l'hai: {rule.why}</p>}<button className="plain" onClick={() => setOpen(r)}>{rule.target === undefined && !rule.again ? 'Di’ quanto ne vuoi avere' : 'Cambia quello che hai deciso'}</button></>;
      // Senza giudizio non serve una scheda intera: una riga, che si apre toccandola.
      return ask ? <section className="card vline" key={r.name} data-prop={r.name}>{(i === 0 || shown[i - 1].v.word !== 'decidi') && <p className="note">Per questi non ho ancora un giudizio. Toccane uno per i dettagli.</p>}<details><summary><span>{r.name}</span><Chip w={v.word} /></summary>{body}</details></section>
        : <section className={'card vcard ' + TONE[v.word]} key={r.name} data-prop={r.name}><div className="tiphead"><h2>{r.name}</h2><Chip w={v.word} tag={v.tag} /></div>{body}</section>; })}
    <button className="second" onClick={() => go('idee')}>Idee nuove, che non hai ancora</button>
    <section className="card"><details><summary>Come nascono questi giudizi</summary><p><strong>Se hai scritto quanto ne vuoi avere</strong>, confronto quello che hai con quello che volevi.</p><p><strong>Se non l'hai scritto</strong>, ti dico solo se il prezzo è in salita, in calo o stabile, rispetto alla media di nove mesi e all'ultimo anno. È un'informazione, non un ordine.</p><p>Con titoli più vecchi di 35 giorni, o prezzi più vecchi di 14, il giudizio si sospende.</p><p className="note">È una regola semplice, uguale per tutti: può sbagliare. Non conosce i tuoi progetti e non sono un consulente abilitato.</p></details>
      <details><summary>Schede preparate a parte</summary><p className="note">Facoltative. {list.length ? `Ne hai ${list.length}.` : 'Non ne hai.'}</p><label className="file small">{list.length ? 'Aggiorna le schede' : 'Carica le schede'}<input type="file" id="schede" onChange={(e) => pick(e.currentTarget)} /></label></details>{msg && <p className={'msg' + (msg.bad ? ' bad' : '')} role="status">{msg.t}</p>}</section>
    {cur && <RuleSheet db={db} data={data} refresh={refresh} r={cur.r} rule={cur.rule} d={cur.d} close={() => setOpen(null)} />}</>;
}
function RuleSheet({ db, refresh, r, rule, d, close }: View & { r: Row; rule: Rule1; d: Dossier | null; close: () => void }) {
  const [isin, setIsin] = useState(rule.isin ?? d?.isin ?? ''); const [target, setTarget] = useState(rule.target === undefined ? '' : String(rule.target).replace('.', ',')); const [again, setAgain] = useState<string>(rule.again ?? ''); const [why, setWhy] = useState(rule.why ?? ''); const [err, setErr] = useState('');
  const save = async () => { const i = isin.replace(/\s/g, '').toUpperCase(); const t = target.trim() ? Number(target.replace(',', '.').replace('%', '')) : undefined; if (i && !validIsin(i)) return setErr('L’ISIN non è corretto: 12 caratteri, controlla nella scheda del titolo su Fineco'); if (t !== undefined && !(t >= 0 && t <= 100)) return setErr('Scrivi la percentuale come 5 o 7,5'); await saveInstrument(db, { name: r.name, isin: i || undefined, target: t, again: (again || undefined) as Rule1['again'], why: why.trim() || undefined, ...(d?.ter !== undefined && d.isin === i && r.ter === undefined ? { ter: d.ter } : {}) }); await refresh(); close(); };
  return <Sheet title={r.name} close={close}><label className="field">Su 100 € di titoli, quanti ne vuoi mettere qui?<input id="peso" inputMode="decimal" placeholder={`oggi ${pct(r.w)}`} value={target} onChange={(e) => setTarget(e.target.value)} /></label><p className="note">Scrivi 10 per il 10%, 0 se non lo vuoi più. Vuoto: nessun giudizio, solo l'andamento del prezzo.</p>
    <label className="field">Se non l'avessi, oggi lo compreresti?<select id="ricompra" value={again} onChange={(e) => setAgain(e.target.value)}><option value="">Non ho risposto</option><option value="si">Sì</option><option value="forse">Non lo so</option><option value="no">No</option></select></label>
    <label className="field">Perché ce l'hai<input id="perche" value={why} onChange={(e) => setWhy(e.target.value)} /></label><label className="field">ISIN, facoltativo<input id="isin" autoCapitalize="characters" value={isin} onChange={(e) => setIsin(e.target.value)} /></label>{d && !rule.isin && <p className="note">Proposto dal nome{d.checked ? '' : ' e non verificato'}: confrontalo con quello su Fineco.</p>}{err && <p className="msg bad" role="alert">{err}</p>}<button onClick={save}>Salva</button></Sheet>;
}
