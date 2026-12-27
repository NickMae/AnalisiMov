import { useState } from 'react';
import type { ProvaDB } from '../core/db';
import { fresh, parseNotices, type NoticeStore } from '../core/notices';
import { day, today } from '../core/money';
import { saveSetting } from '../core/store';
import { isFineco } from '../core/wealth';
import { label } from './Accounts';
import { Amt } from './kit';
import type { Data } from './useData';

/** Pagamenti dalle notifiche di Intesa, raccolti da un comando sull'iPhone e letti qui da un file. */
export function Notices({ db, data, refresh }: { db: ProvaDB; data: Data; refresh: () => Promise<void> }) {
  const store = data.settings.get('avvisi') as NoticeStore | undefined; const map = (data.settings.get('avvisicarte') as Record<string, string> | undefined) ?? {}; const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null); const [other, setOther] = useState<string[]>([]);
  const ids = [...new Set(data.lines.map((l) => l.id))].filter((id) => /^(conto|carta)/i.test(id) && !isFineco(id)); const cards = [...new Set((store?.list ?? []).map((n) => n.card))]; const open = cards.filter((c) => !data.noticeOf(c)); const last = [...(store?.list ?? [])].sort((a, b) => b.stamp.localeCompare(a.stamp));
  const take = async (text: string) => {
    const p = parseNotices(text, today()); setOther(p.other.slice(0, 5)); if (!p.list.length) return setMsg({ t: p.undated ? 'I pagamenti ci sono, ma senza data: nel comando metti la data prima del testo della notifica.' : 'Qui non trovo pagamenti di Intesa.', bad: true });
    const old = ((await db.settings.get('avvisi'))?.value as NoticeStore | undefined)?.list ?? []; const add = fresh(p.list, old); if (add.length) await saveSetting(db, 'avvisi', { list: [...old, ...add], at: new Date().toISOString() } satisfies NoticeStore); await refresh();
    const same = p.list.length - add.length; setMsg({ t: `${add.length === 1 ? 'Aggiunto 1 pagamento' : `Aggiunti ${add.length} pagamenti`}${same ? `, ${same} già ${same === 1 ? 'presente' : 'presenti'}` : ''}${p.undated ? `. ${p.undated} senza data, non aggiunti` : ''}.` });
  };
  const pick = async (i: HTMLInputElement) => { const f = i.files?.[0]; i.value = ''; if (!f) return; if (f.size > 5e6) return setMsg({ t: 'Il file è troppo grande.', bad: true }); await take(await f.text()); };
  return <section className="card" id="avvisi-intesa"><details open={!!store}><summary>Pagamenti dalle notifiche, facoltativo</summary>{last[0] ? <p>Ultimo: <strong>{last[0].shop}</strong>, <Amt c={last[0].cents} /> il {day(last[0].date)}.</p> : <p>L'iPhone raccoglie le notifiche di Intesa in un file. Qui lo leggi con pochi tocchi.</p>}
    {open.map((c) => <label className="field" key={c}>Di chi è la carta *{c}?<select data-avviso-carta={c} value="" onChange={async (e) => { await saveSetting(db, 'avvisicarte', { ...map, [c]: e.target.value }); await refresh(); }}><option value="">Scegli</option>{(store!.list.some((n) => n.card === c && n.left !== undefined) && data.cards.length ? ids.filter((id) => data.cards.some((k) => k.id === id)) : ids).map((id) => <option key={id} value={id}>{label(id, data.names)}</option>)}</select><small>Finché non rispondi, i suoi pagamenti non contano.</small></label>)}
    <label className="file main">Scegli il file delle notifiche<input id="avvisi-file" type="file" onChange={(e) => void pick(e.currentTarget)} /></label><button className="second" onClick={async () => { try { await take(await navigator.clipboard.readText()); } catch { setMsg({ t: 'Non posso leggere gli appunti: usa il file.', bad: true }); } }}>Incolla il testo</button>
    {msg && <p className={'msg' + (msg.bad ? ' bad' : '')} role="status">{msg.t}</p>}{other.length > 0 && <details open><summary>Avvisi che non so leggere: {other.length}</summary>{other.map((t, i) => <p className="note amt-line" key={i}>{t}</p>)}<p className="note">Non li ho contati. Se sono movimenti, arrivano con l'Excel.</p></details>}
    <details id="avvisi-guida"><summary>Come si imposta, una volta sola</summary><ol className="steps"><li>In Comandi crea un comando nuovo, tocca Automazione e scegli Notifica</li><li>Come app scegli Intesa Sanpaolo</li><li>Togli la conferma prima dell'esecuzione e consenti l'avvio a iPhone bloccato</li><li>Aggiungi l'azione che accoda il corpo della notifica a un file di testo, su iPhone e non su iCloud, con nome AnalisiMov.txt</li></ol><p className="note">I nomi delle voci possono cambiare un po'. Il file non è cifrato: dopo averlo caricato puoi eliminarlo, i pagamenti restano qui. Per le prepagate aggiorno anche il saldo, perché l'avviso lo riporta.</p></details>
    {cards.filter((c) => map[c]).map((c) => <div className="row" key={c}><span>Carta *{c}<small>{label(map[c], data.names)}</small></span><button className="plain" onClick={async () => { const n = { ...map }; delete n[c]; await saveSetting(db, 'avvisicarte', n); await refresh(); }}>Cambia</button></div>)}
    {!!store && <button className="plain" onClick={async () => { if (confirm('Eliminare i pagamenti letti dalle notifiche? Quelli dell’Excel restano.')) { await saveSetting(db, 'avvisi', undefined); await refresh(); setMsg(null); } }}>Elimina i pagamenti letti</button>}<p className="note">Sono provvisori: l'Excel della banca li sostituisce e aggiunge bonifici, stipendio e addebiti, che qui non arrivano.</p></details></section>;
}
