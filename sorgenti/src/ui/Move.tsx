import { useState } from 'react';
import type { Item } from '../core/categories';
import { day, euro, today } from '../core/money';
import { waiting, type Waiting } from '../core/review';
import { ownKey } from '../core/reconcile';
import { decide, saveOverride, saveRule, saveSetting } from '../core/store';
import { dropByHand } from './Cards';
import { subKey, type Said } from '../core/subs';
import { trip } from '../core/trips';
import { tripsOf } from './Trips';
import { CatIcon, Amt, Sheet, type View } from './kit';

/** Vale per questo esercente a questo prezzo, anche nei prossimi file. */
export const sayEvery = (db: View['db'], d: View['data'], i: Item, every: Said['every'] | '', name?: string) => { const { [subKey(i)]: old, ...rest } = d.said; return saveSetting(db, 'abbonamenti', every ? { ...rest, [subKey(i)]: { ...old, every, ...(name ? { name } : {}) } } : rest); };
export const waitsOf = (d: View['data']) => (d.settings.get('attesi') as Waiting | undefined) ?? {};
export const waitingOf = (d: View['data']) => waiting(waitsOf(d), d.items, today());
export function MoveRow({ i, data, open, bare }: { i: Item; data: View['data']; open: (i: Item) => void; bare?: boolean }) {
  const c = data.cats.find((x) => x.id === i.cat);
  return <button className="mv" onClick={() => open(i)}><CatIcon c={c} /><span className="grow">{i.label}<small>{bare ? '' : day(i.date) + ', '}{c?.name}{i.booked ? '' : ', in attesa'}{i.refundOf ? ', rimborso' : ''}{i.note ? `, ${i.note}` : ''}</small></span><strong className={i.cents > 0 ? 'up' : ''}><Amt c={i.cents} /></strong></button>;
}
export function MoveSheet({ db, data, refresh, i, close }: View & { i: Item; close: () => void }) {
  const [cat, setCat] = useState(i.cat); const [note, setNote] = useState(i.note ?? '');
  const same = data.items.filter((x) => x.shop === i.shop && x.kind === i.kind);
  const trips = tripsOf(data).slice(0, 6).map((t) => ({ t, inside: trip(t, [i], data.cats, data.rec, today()).items.length > 0 }));
  const src = i.refundOf ? data.items.find((x) => x.key === i.refundOf) : undefined;
  const run = async (f: () => Promise<unknown>) => { await f(); await refresh(); close(); };
  const by = { te: 'Scelta da te', regola: 'Da una tua regola', appresa: 'Appresa dalle tue correzioni', banca: 'Dalla categoria della banca', nome: 'Riconosciuta dal nome', fissa: 'Importo fisso ogni mese: trattato come abbonamento', nessuna: 'Nessuna corrispondenza: da scegliere' }[i.by];
  return <Sheet title={i.label} close={close}>
    <div className="big"><Amt c={i.cents} /></div><p className="note">{day(i.date)}{i.booked ? '' : ', in attesa di contabilizzazione'}. {i.details}</p>
    <label className="field">Categoria<select id="cat" value={cat} onChange={(e) => setCat(e.target.value)}>{data.cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    {cat === i.cat ? <p className="note">{by}.</p> : <div className="stack">
      {!i.shop.startsWith('~') && <button onClick={() => run(() => saveRule(db, 'm:' + i.shop, cat, same.map((x) => x.key)))}>Applica a tutti i {same.length} di questo esercente e ai futuri</button>}
      <button className="second" onClick={() => run(() => saveOverride(db, { key: i.key, cat }))}>Cambia solo questo</button></div>}
    {i.kind === 'bonifico' && <div className="stack"><p className="note">Se è verso un tuo conto non è una spesa. La scelta vale per {same.length === 1 ? 'questo bonifico' : `tutti i ${same.length} bonifici`} allo stesso destinatario e per i futuri.</p>
      {(['fineco', 'altro'] as const).map((to) => <button className="second" key={to} onClick={() => run(async () => { for (const x of same) if (x.over?.to || x.over?.cat) await saveOverride(db, { key: x.key, to: undefined, cat: undefined }); await saveRule(db, 't:' + i.shop, to); })}>{(to === 'fineco') === i.toFineco && i.inner ? '✓ ' : ''}{to === 'fineco' ? 'Verso un mio conto Fineco' : 'Verso un altro mio conto'}</button>)}
      {i.inner && <button className="plain" onClick={() => run(async () => { for (const x of same) { if (x.over?.to) await saveOverride(db, { key: x.key, to: undefined }); if (data.outcome.own.has(x.key)) await decide(db, ownKey(x), null); } await saveRule(db, 't:' + i.shop, null); })}>Non è un trasferimento interno</button>}</div>}
    {src && <div className="stack"><p>Rimborso di {src.label} del {day(src.date)}.</p><button className="second" onClick={() => run(() => saveOverride(db, { key: i.key, refundOf: undefined, notRefund: true }))}>Scollega</button></div>}
    {i.cents < 0 && !i.inner && <button className="plain" id="attendi" onClick={() => run(async () => { const w = { ...waitsOf(data) }; if (w[i.key]) delete w[i.key]; else w[i.key] = { at: new Date().toISOString(), cents: -i.cents }; await saveSetting(db, 'attesi', w); })}>{waitsOf(data)[i.key] ? 'Non aspetto più il rimborso' : 'Aspetto un rimborso'}</button>}
    {i.cents < 0 && !i.inner && !waitsOf(data)[i.key] && <label className="field">Dividi con altri<select id="dividi" value="" onChange={(e) => { const n = Number(e.target.value); if (n > 1) void run(() => saveSetting(db, 'attesi', { ...waitsOf(data), [i.key]: { at: new Date().toISOString(), cents: Math.round((-i.cents * (n - 1)) / n) } })); }}><option value="">Non divisa</option>{[2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>{`In ${n}: ti spettano ${euro(Math.round((-i.cents * (n - 1)) / n))}`}</option>)}</select></label>}
    {i.cents < 0 && !i.inner && !i.shop.startsWith('~') && i.kind !== 'commissione' && <label className="field">È un abbonamento?<select id="abbonamento" value={data.said[subKey(i)]?.every ?? ''} onChange={(e) => run(() => sayEvery(db, data, i, e.target.value as Said['every'] | ''))}><option value="">{((r) => (r ? `Riconosciuto: ${r.cadence}` : 'Non indicato'))(data.rec.find((r) => r.keys.includes(i.key)))}</option><option value="mensile">Sì, ogni mese</option><option value="annuale">Sì, ogni anno</option><option value="no">No</option></select></label>}
    {trips.length > 0 && i.cents < 0 && !i.inner && <div className="chips">{trips.map(({ t, inside }) => <button key={t.id} aria-pressed={inside} onClick={() => run(() => saveSetting(db, 'eventi', tripsOf(data).map((x) => (x.id !== t.id ? x : inside ? { ...x, add: (x.add ?? []).filter((k) => k !== i.key), skip: [...(x.skip ?? []), i.key] } : { ...x, skip: (x.skip ?? []).filter((k) => k !== i.key), add: [...(x.add ?? []), i.key] }))))}>{inside ? 'Togli da ' : 'Aggiungi a '}{t.name}</button>)}</div>}
    <label className="field">Nota<input value={note} onChange={(e) => setNote(e.target.value)} /></label>{note !== (i.note ?? '') && <button className="second" onClick={() => run(() => saveOverride(db, { key: i.key, note: note.trim() || undefined }))}>Salva la nota</button>}
    {data.cards.length > 0 && i.cents < 0 && !data.cards.some((c) => c.id === i.account) && i.kind !== 'salvadanaio' && (() => { const now = data.topups.pairs.some((p) => p.out.key === i.key); const cards = data.cards.filter((c) => c.from <= i.date); const set = (v: string) => run(() => saveSetting(db, 'ricariche', { ...((data.settings.get('ricariche') as Record<string, string> | undefined) ?? {}), [i.key]: v })); return cards.length === 0 ? null : !i.inner ? cards.map((c) => <button className="second" key={c.id} data-ricarica onClick={() => set(c.id)}>È una ricarica di {c.name}</button>) : now ? <button className="plain" onClick={() => set('')}>Non è una ricarica della carta</button> : null; })()}
    {data.readings.some((l) => l.bank === 'mano' && i.key.startsWith(`l:${l.id}:`)) && <button className="danger" onClick={() => run(() => dropByHand(db, data, i.key))}>Elimina il movimento</button>}
    <p className="note">{i.key.startsWith('r:') ? 'Ricavato dalla ricarica uscita dal conto.' : i.key.startsWith('l:mano') ? 'Scritto a mano.' : i.key.startsWith('l:') ? `Letto dallo schermo${i.shop.startsWith('~') ? ': il nome del negozio arriverà con l’Excel' : ''}.` : `Riga ${i.row} del file originale.`} {same.length} {same.length === 1 ? 'movimento' : 'movimenti'} con questo esercente.{data.outcome.fees.has(i.key) ? ' Commissione collegata al pagamento dallo stesso codice della banca.' : ''}</p>
  </Sheet>;
}
