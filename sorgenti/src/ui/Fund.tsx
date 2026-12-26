import { useState } from 'react';
import { day, parseCents, today } from '../core/money';
import type { Item } from '../core/categories';
import { diffDays } from '../core/dates';
import { parseFund } from '../core/fund';
import { readImages } from '../core/ocr';
import { EVERY, instalments, type Pac } from '../core/pac';
import { saveFund, saveOverride, saveRule, saveSetting } from '../core/store';
import { Amt, Sheet, type View } from './kit';
import { savedPacs } from './Pacs';

const f = (c: number) => (c / 100).toFixed(2).replace('.', ',');
/** Investimento tenuto in Intesa: valore e guadagno scritti dall'utente, contati una volta sola nel patrimonio. */
export function FundSheet({ db, data, refresh, id, close }: View & { id: string | null; close: () => void }) {
  const old = id ? data.current.find((s) => s.account === id) : undefined; const h = old?.holdings[0];
  const [o, setO] = useState({ name: h?.name ?? '', value: '', gain: '', qty: h?.qty ?? '', date: today(), rata: '', every: '1', start: '' }); const [err, setErr] = useState(''); const set = (k: keyof typeof o) => (e: { target: { value: string } }) => setO({ ...o, [k]: e.target.value });
  const [read, setRead] = useState<{ t: string; bad: boolean } | null>(null);
  const shot = async (i: HTMLInputElement) => { const file = i.files?.[0]; i.value = ''; if (!file) return; setRead({ t: 'Lettura dello screenshot…', bad: false }); try { const r = parseFund((await readImages([file], () => undefined))[0]); if (!r) { setRead({ t: 'Non riconosco la schermata. Usa Dettaglio fondo, La tua posizione, oppure scrivi i valori.', bad: true }); return; }
    setO((x) => ({ ...x, value: f(r.value), gain: f(r.gain), qty: r.qty, date: r.date && r.date <= today() ? r.date : x.date })); setRead(r.checked ? { t: 'Letto e verificato: quote per valore della quota danno il controvalore.', bad: false } : { t: 'Letto, ma i numeri non tornano tra loro: controllali prima di salvare.', bad: true }); } catch { setRead({ t: 'Lettura non riuscita: scrivi i valori.', bad: true }); } };
  const save = async () => {
    const v = parseCents(o.value), g = parseCents(o.gain), r = o.rata.trim() ? parseCents(o.rata) : null; const q = o.qty.trim(); const name = o.name.trim();
    if (!name) return setErr('Scrivi il nome del fondo come lo vedi in Intesa'); if (!id && data.holdings.rows.some((x) => x.name === name)) return setErr('Hai già un titolo con questo nome: aggiungi qualcosa per distinguerlo');
    if (v === null || v <= 0) return setErr('Scrivi il valore di oggi come 1.234,56'); if (g === null) return setErr('Scrivi il guadagno, anche negativo, come 12,30 o -12,30'); if (v - g <= 0) return setErr('Il guadagno non può essere uguale o maggiore del valore');
    if (q && !/^\d+(\.\d{3})*(,\d+)?$/.test(q)) return setErr('Scrivi le quote come 12,345'); if (!o.date || o.date > today()) return setErr('La data non può essere futura'); if (old && o.date < old.date) return setErr(`Hai già un valore del ${day(old.date)}: scegli una data uguale o successiva`);
    if (o.rata.trim() && (r === null || r <= 0)) return setErr('Scrivi la rata come 50 o 50,00'); if (r && !o.start) return setErr('Indica la data della prima rata');
    const acc = id ?? 'Fineco:intesa-' + Date.now().toString(36); await saveFund(db, acc, name, { value: v, gain: g, qty: q, date: o.date });
    if (!id && r) { const p: Pac = { id: 'p' + Date.now().toString(36), name, account: acc, start: o.start, every: Number(o.every), fee: 0, steps: [{ from: o.start, cents: r }], pauses: [] }; await saveSetting(db, 'pac', [...savedPacs(data), p]); }
    await refresh(); close();
  };
  return <Sheet title={id ? `Aggiorna ${h?.name ?? ''}` : 'Investimento in Intesa'} close={close}><label className="file small">Leggi dallo screenshot<input id="fondo-shot" type="file" accept="image/*" onChange={(e) => shot(e.currentTarget)} /></label><p className="note">In Intesa apri il fondo, Dettaglio fondo, La tua posizione.</p>{read && <p className={'msg' + (read.bad ? ' bad' : '')} role="status" id="fondo-letto">{read.t}</p>}{!id && <label className="field">Nome del fondo<input id="fondo-nome" value={o.name} onChange={set('name')} /></label>}
    <label className="field">Valore di oggi €<input id="fondo-valore" value={o.value} placeholder={old?.total ? f(old.total.valueCents) : '1.234,56'} onChange={set('value')} /></label><label className="field">Guadagno o perdita €<input id="fondo-guadagno" value={o.gain} placeholder={old?.total ? f(old.total.gainCents) : '12,30'} onChange={set('gain')} /></label><label className="field">Quote, facoltative<input id="fondo-quote" value={o.qty} onChange={set('qty')} /></label><label className="field">Valore del giorno<input type="date" id="fondo-data" value={o.date} max={today()} onChange={set('date')} /></label>
    {!id && <><h3>Il PAC</h3><label className="field">Rata €<input id="fondo-rata" value={o.rata} onChange={set('rata')} /></label><label className="field">Frequenza<select id="fondo-freq" value={o.every} onChange={set('every')}>{Object.entries(EVERY).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label><label className="field">Prima rata<input type="date" id="fondo-inizio" value={o.start} onChange={set('start')} /></label><p className="note">Se non ricordi la prima, metti la più vecchia che conosci: il giorno del mese vale per le altre.</p></>}
    <p className="note">Il valore si somma al patrimonio. Il saldo del conto Intesa non lo comprende.</p>{err && <p className="msg bad" role="alert">{err}</p>}<button onClick={save}>Salva</button></Sheet>;
}
/** Addebiti Intesa uguali alla rata, vicini alla data prevista e ancora contati come spesa. */
export function debits(p: Pac, items: Item[]): Item[] {
  const plan = instalments(p, p.start, today()); return items.filter((i) => i.cents < 0 && !i.inner && plan.some((x) => x.cents === -i.cents && Math.abs(diffDays(x.date, i.date)) <= 10));
}
export function Debits({ db, data, refresh, p }: View & { p: Pac }) {
  const l = debits(p, data.items); if (!l.length) return null;
  return <div className="msg bad" data-debiti><p>{l.length === 1 ? 'Questo addebito ha' : 'Questi addebiti hanno'} l'importo della rata e {l.length === 1 ? 'conta' : 'contano'} ancora come spesa:</p>{l.slice(0, 6).map((i) => <div className="row" key={i.key}><span>{i.label}<small>{day(i.date)}</small></span><strong><Amt c={i.cents} /></strong></div>)}<button onClick={async () => { const shops = new Set(l.filter((i) => i.shop && i.kind === 'altro').map((i) => i.shop)); if (shops.size === 1 && l.length > 1) await saveRule(db, 'm:' + [...shops][0], 'investimenti'); for (const i of l) await saveOverride(db, { key: i.key, cat: 'investimenti' }); const all = (data.settings.get('pacscelte') as Record<string, Record<string, boolean>> | undefined) ?? {}; await saveSetting(db, 'pacscelte', { ...all, [p.id]: { ...all[p.id], ...Object.fromEntries(l.map((i) => [i.key, true])) } }); await refresh(); }}>Sì, sono rate: non contarle come spese</button></div>;
}
