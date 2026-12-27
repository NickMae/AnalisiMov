import { useState } from 'react';
import { cardOf } from '../core/cards';
import type { ProvaDB } from '../core/db';
import { day, euro, parseCents, today } from '../core/money';
import { readLists } from '../core/ocr';
import { check, guessFineco, listOf, parseFinecoList, parseIntesaList, stitch, type Reading, type ReadRow } from '../core/readings';
import { saveSetting } from '../core/store';
import { isFineco, isFund } from '../core/wealth';
import { label } from './Accounts';
import type { Data } from './useData';

export interface Found { bank: 'intesa' | 'fineco'; account: string | null; whole: boolean; rows: ReadRow[] }
/** Da foto o fotogrammi alle liste di movimenti, una per conto. `texts` e' la prima lettura: solo le schermate giuste vengono rilette meglio. */
export async function findLists(shots: Blob[], texts: string[], data: Data, tell: (n: number, of: number) => void, target?: string): Promise<{ found: Found[]; rest: number[] }> {
  const kind = texts.map(listOf); const idx = kind.flatMap((k, i) => (k ? [i] : [])); const rest = kind.flatMap((k, i) => (k ? [] : [i])); if (!idx.length) return { found: [], rest };
  const sharp = await readLists(idx.map((i) => shots[i]), (n) => tell(n, idx.length)); const found: Found[] = []; const known = [...new Set(data.lines.map((l) => l.id))].filter((id) => !isFineco(id) && /^conto/i.test(id));
  for (const bank of ['intesa', 'fineco'] as const) {
    const frames = idx.flatMap((i, n) => (kind[i] === bank ? [bank === 'intesa' ? parseIntesaList(sharp[n]) : parseFinecoList(sharp[n])] : [])); const s = stitch(frames); if (!s.rows.length) continue; const rows = check(s.rows, today());
    if (bank === 'fineco') { found.push({ bank, account: target && isFineco(target) ? target : guessFineco(rows, data.moves, data.finIds.filter((id) => !isFund(id))), whole: s.whole, rows }); continue; }
    // Un numero di conto letto quasi giusto e' comunque quello che l'app conosce gia'.
    // Un numero diverso, invece, puo' essere un'altra carta: si chiede. Dalla sezione di una carta la risposta e' gia' nota.
    const mine = target && data.cards.find((c) => c.id === target); const almost = (a: string, b: string) => { const x = a.replace(/\D/g, ''), y = b.replace(/\D/g, ''); return x.length === y.length && [...x].filter((q, i) => q !== y[i]).length <= 1; };
    const fix = (a: string) => { if (known.includes(a)) return a; const c = a && cardOf(a, data.cards); if (c) return c.id; const n = a && !/^carta/i.test(a) ? known.find((x) => almost(x, a)) : undefined; return n ?? (mine ? mine.id : /^carta/i.test(a) ? a : ''); }; const by = new Map<string, ReadRow[]>(); for (const r of rows) { const a = fix(r.account ?? ''); by.set(a, [...(by.get(a) ?? []), r]); } for (const [account, l] of by) found.push({ bank, account: account || null, whole: s.whole && !by.has(''), rows: l });
  }
  return { found, rest };
}
export const ready = (f: Found) => !!f.account && f.rows.length > 0 && f.rows.every((r) => !r.ask);
/** Le righe vecchie gia' coperte dai file non servono piu': si tengono solo le ultime trenta letture. */
export async function keep(db: ProvaDB, data: Data, list: Found[]) {
  const at = new Date().toISOString(); const old = ((await db.settings.get('letture'))?.value as Reading[] | undefined) ?? []; const hand = old.filter((l) => l.bank === 'mano'), seen = old.filter((l) => l.bank !== 'mano');
  const add = list.map((f, i): Reading => ({ id: Date.now().toString(36) + i, at, bank: f.bank, account: f.account!, whole: f.whole, rows: f.rows.map(({ ask: _, ...r }) => r) })); await saveSetting(db, 'letture', [...hand, ...[...seen, ...add].slice(-30)]); void data;
}
export const nameOf = (f: Found, data: Data) => { if (!f.account) return f.bank === 'fineco' ? 'Fineco' : 'Intesa'; if (f.bank === 'fineco') return data.names.get(f.account) ?? 'Fineco'; const c = /^carta/i.test(f.account) ? cardOf(f.account, data.cards) : null; return c?.name ?? label(f.account, data.names); };
export const said = (f: Found, data: Data) => `${nameOf(f, data)}, ${f.rows.length} ${f.rows.length === 1 ? 'movimento' : 'movimenti'} dal ${day(f.rows.map((r) => r.date).sort()[0])}`;
export function ListReview({ data, list, save, cancel }: { data: Data; list: Found[]; save: (l: Found[]) => Promise<void>; cancel: () => void }) {
  const [l, setL] = useState(list); const brokers = data.finIds.filter((id) => !isFund(id)); const banks = data.lines.map((x) => x.id).filter((id) => /^(conto|carta)/i.test(id) && !isFineco(id)); const put = (f: number, g: (x: Found) => Found) => setL(l.map((x, i) => (i === f ? g(x) : x))); const row = (f: number, k: number, g: (r: ReadRow) => ReadRow | null) => put(f, (x) => ({ ...x, whole: x.whole && g(x.rows[0]) !== null, rows: x.rows.flatMap((r) => (r.k === k ? g(r) ?? [] : r)) })); const left = l.reduce((a, f) => a + f.rows.filter((r) => r.ask).length + (f.account ? 0 : 1), 0); const n = l.reduce((a, f) => a + f.rows.length, 0);
  return <><h1>Controlla i movimenti</h1><p className="lead">Correggi le righe evidenziate. Le altre le ho lette senza dubbi.</p>
    {l.map((f, i) => <section className="card" key={i} data-lista={f.bank}><h2>{nameOf(f, data)}</h2>{(f.bank === 'fineco' ? brokers.length > 1 : !list[i]?.account) && <label className="field">{f.bank === 'fineco' ? 'Di quale conto è?' : 'Di quale conto o carta è?'}<select data-lista-conto value={f.account ?? ''} onChange={(e) => put(i, (x) => ({ ...x, account: e.target.value || null }))}><option value="">Scegli</option>{(f.bank === 'fineco' ? brokers : banks).map((id) => <option key={id} value={id}>{f.bank === 'fineco' ? data.names.get(id) : label(id, data.names)}</option>)}</select></label>}
      {[...f.rows].sort((a, b) => Number(!!b.ask) - Number(!!a.ask)).map((r) => <div key={r.k} className={r.ask ? 'ask alert' : 'row'} data-riga={r.k}>{r.ask ? <><strong>{r.ask}</strong><label className="field">Descrizione<input value={r.title} onChange={(e) => row(i, r.k, (x) => ({ ...x, title: e.target.value }))} /></label><label className="field">Data<input type="date" value={r.date} max={today()} onChange={(e) => e.target.value && row(i, r.k, (x) => ({ ...x, date: e.target.value }))} /></label>{r.ask === 'Importo non letto' && <label className="field">Importo €<input inputMode="decimal" placeholder="0,00" onChange={(e) => row(i, r.k, (x) => ({ ...x, cents: Math.abs(parseCents(e.target.value) ?? 0) }))} /></label>}<div className="two"><button className="second" disabled={!r.cents} onClick={() => row(i, r.k, (x) => ({ ...x, cents: -Math.abs(x.cents), ask: undefined }))}>Uscita {euro(Math.abs(r.cents))}</button><button className="second" disabled={!r.cents} onClick={() => row(i, r.k, (x) => ({ ...x, cents: Math.abs(x.cents), ask: undefined }))}>Entrata {euro(Math.abs(r.cents))}</button></div></> : <span>{r.title}<small>{day(r.date)}{r.booked ? '' : ', in attesa'}</small></span>}{!r.ask && <strong className={r.cents > 0 ? 'up' : ''}>{euro(r.cents)}</strong>}<button className="plain" aria-label={`Togli ${r.title}`} onClick={() => row(i, r.k, () => null)}>Togli</button></div>)}</section>)}
    <button disabled={left > 0 || !n} onClick={() => save(l.filter((f) => f.rows.length))}>{left ? `${left} ${left === 1 ? 'cosa' : 'cose'} da sistemare` : `Aggiungi ${n} ${n === 1 ? 'movimento' : 'movimenti'}`}</button><button className="plain" onClick={cancel}>Annulla</button></>;
}
