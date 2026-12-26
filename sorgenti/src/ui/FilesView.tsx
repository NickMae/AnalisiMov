import { useState } from 'react';
import type { Holding, ProvaDB } from '../core/db';
import { fmt } from '../core/device';
import { message } from '../core/errors';
import { isFinecoFile, parseFinecoMoves, type FinParsed } from '../core/finmov';
import { doubts, emptyDraft, merge, parseFineco, totalUsable, type Draft, type Field, type Total } from '../core/fineco';
import { sha256 } from '../core/hash';
import { parseIntesa, type Parsed } from '../core/intesa';
import { day, euro, parseCents, today } from '../core/money';
import { readImages } from '../core/ocr';
import { archive, moveSnapshot, removeImport, removeSnapshot, saveSnapshot } from '../core/store';
import { isFund } from '../core/wealth';
import { guessHeader, structureReport } from '../core/structure';
import { readWorkbook, type Workbook } from '../core/xlsx';
import { ReportBox } from './ReportBox';
import type { Data } from './useData';

interface Excel { name: string; bytes: Uint8Array; wb: Workbook; parsed: Parsed | null }
interface Fin { id: string; name: string; bytes: Uint8Array; wb: Workbook; parsed: FinParsed }
type Row = Draft & { edited: boolean };
const NONE: Total = { value: '', gain: '', pct: '' };
type Msg = { bad: boolean; text: string } | null;
export function FilesView({ db, data, refresh, account }: { db: ProvaDB; data: Data; refresh: () => Promise<void>; account?: string }) {
  const brokers = data.finIds.filter((id) => !isFund(id));
  const [excel, setExcel] = useState<Excel | null>(null);
  const [shot, setShot] = useState<{ rows: Row[]; repeated: number; clash: boolean; total: Total; images: string[] } | null>(null);
  const [date, setDate] = useState(today());
  const [acc, setAcc] = useState(account && brokers.includes(account) ? account : brokers[0]);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<Msg>(null);
  const [report, setReport] = useState('');
  const [fin, setFin] = useState<Fin | null>(null); const [queue, setQueue] = useState<Fin[]>([]);
  const Status = () => (msg ? <p role="status" className={msg.bad ? 'msg bad' : 'msg'}>{msg.text}</p> : null);
  const reset = () => { setExcel(null); setShot(null); setFin(null); setQueue([]); setReport(''); };

  const pickExcel = async (input: HTMLInputElement) => {
    const file = input.files?.[0]; input.value = '';
    if (!file) return;
    reset(); setMsg(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const wb = readWorkbook(bytes);
      if (!wb.sheets.some((s) => s.rows.length)) throw new Error('FILE_VUOTO');
      const raw = wb.sheets.flatMap((s) => s.rows.map((r) => ({ importId: 0, sheet: s.name, ...r })));
      if (isFinecoFile(raw)) throw new Error('FILE_FINECO');
      let parsed: Parsed | null = null;
      try { parsed = parseIntesa(wb.sheets.flatMap((s) => s.rows.map((r) => ({ importId: 0, sheet: s.name, ...r }))), { id: 0, sha256: 'anteprima', date1904: wb.date1904 }); } catch (e) { setMsg({ bad: true, text: message(e) }); }
      setExcel({ name: file.name, bytes, wb, parsed });
    } catch (e) { setMsg({ bad: true, text: message(e) }); }
  };
  const pickMoves = async (input: HTMLInputElement, id: string) => {
    const file = input.files?.[0]; input.value = ''; if (!file) return; reset(); setMsg(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer()); const wb = readWorkbook(bytes); const raw = wb.sheets.flatMap((s) => s.rows.map((r) => ({ importId: 0, sheet: s.name, ...r })));
      if (!isFinecoFile(raw)) { let intesa = false; try { parseIntesa(raw, { id: 0, sha256: 'anteprima', date1904: wb.date1904 }); intesa = true; } catch { /* non e' nemmeno Intesa */ } throw new Error(intesa ? 'FILE_INTESA' : 'FINECO_COLONNE'); }
      setFin({ id, name: file.name, bytes, wb, parsed: parseFinecoMoves(raw, wb.date1904) }); scrollTo(0, 0);
    } catch (e) { setMsg({ bad: true, text: message(e) }); scrollTo(0, 0); }
  };
  const next = () => { setFin(queue[0] ?? null); setQueue(queue.slice(1)); };
  /** Un solo pulsante: riconosce ogni file dal contenuto e salva subito quelli senza dubbi. */
  const pickAll = async (input: HTMLInputElement) => {
    const files = [...(input.files ?? [])]; input.value = ''; if (!files.length) return; reset(); setMsg(null); setBusy('Lettura dei file…');
    const good: string[] = [], bad: string[] = []; const ask: Fin[] = []; const img = files.filter((f) => f.type.startsWith('image/')); let last = '';
    for (const f of files.filter((x) => !img.includes(x))) try {
      const bytes = new Uint8Array(await f.arrayBuffer()); const wb = readWorkbook(bytes); const raw = wb.sheets.flatMap((s) => s.rows.map((r) => ({ importId: 0, sheet: s.name, ...r })));
      if (isFinecoFile(raw)) { const p = parseFinecoMoves(raw, wb.date1904); const own = data.finImports.find((i) => i.number && i.number === p.number); const id = own ? own.account ?? brokers[0] : brokers[0]; if ((own || brokers.length === 1) && !p.problems.length && p.moves.length) { await archive(db, 'fineco-conto', f.name, bytes, wb, id); good.push(`Fineco, ${p.moves.length} movimenti nello storico`); } else ask.push({ id, name: f.name, bytes, wb, parsed: p }); }
      else { const p = parseIntesa(raw, { id: 0, sha256: 'anteprima', date1904: wb.date1904 }); if (!p.movements.length) throw new Error('FILE_VUOTO'); await archive(db, 'intesa-conto', f.name, bytes, wb); good.push(`Intesa, ${p.movements.length} movimenti${p.problems.length ? `, ${p.problems.length} righe da controllare` : ''}`); }
    } catch (e) { bad.push(message(e)); }
    await refresh(); setFin(ask[0] ?? null); setQueue(ask.slice(1));
    if (img.length) try { setBusy(`Lettura di ${img.length} ${img.length === 1 ? 'immagine' : 'immagini'}…`); const texts = await readImages(img, (n) => setBusy(`Lette ${n} immagini su ${img.length}…`)); const r = merge(texts.map(parseFineco)); const images = await Promise.all(img.map(async (f) => sha256(new Uint8Array(await f.arrayBuffer()))));
      // Il numero del dossier in alto coincide con quello del conto nei movimenti, zeri iniziali a parte.
      const n = texts.map((t) => /Dossier\D{0,3}0*(\d{4,})/i.exec(t)?.[1]).find(Boolean); const own = n && data.finImports.find((i) => i.number?.replace(/^0+/, '') === n); setAcc(own ? own.account ?? brokers[0] : brokers[0]);
      if (r.rows.length) { setDate(today()); setShot({ rows: r.rows.map((x) => ({ ...x, edited: false })), repeated: r.repeated, clash: r.clash, total: r.total ?? NONE, images }); last = ' Controlla i titoli letti.'; } else bad.push('Nessun titolo riconosciuto nelle immagini.'); } catch { bad.push('Lettura delle immagini non riuscita.'); }
    setBusy(''); if (good.length || bad.length) setMsg({ bad: !good.length, text: `${good.length ? `Aggiornato: ${good.join('; ')}.` : ''}${bad.length ? ` ${bad.join(' ')}` : ''}${last}`.trim() }); scrollTo(0, 0);
  };
  const saveMoves = async () => { if (!fin) return; try { await archive(db, 'fineco-conto', fin.name, fin.bytes, fin.wb, fin.id); await refresh(); setMsg({ bad: false, text: `${fin.parsed.moves.length} movimenti Fineco aggiunti allo storico. Saldi e spese non cambiano.` }); next(); scrollTo(0, 0); } catch (e) { setMsg({ bad: true, text: message(e) }); } };
  const saveExcel = async () => {
    if (!excel?.parsed) return;
    try { await archive(db, 'intesa-conto', excel.name, excel.bytes, excel.wb); await refresh(); setMsg({ bad: false, text: `${excel.parsed.movements.length} movimenti importati.` }); reset(); } catch (e) { setMsg({ bad: true, text: message(e) }); }
  };
  const pickShots = async (input: HTMLInputElement, id: string) => {
    const files = [...(input.files ?? [])]; input.value = '';
    if (!files.length) return;
    setAcc(id); reset(); setMsg(null); setBusy(`Lettura di ${files.length} ${files.length === 1 ? 'immagine' : 'immagini'}…`);
    try {
      const texts = await readImages(files, (n) => setBusy(`Lette ${n} immagini su ${files.length}…`));
      const r = merge(texts.map(parseFineco));
      const images = await Promise.all(files.map(async (f) => sha256(new Uint8Array(await f.arrayBuffer()))));
      if (!r.rows.length) setMsg({ bad: true, text: 'Nessun titolo riconosciuto. Usa la schermata Portafoglio, Sintesi, oppure inserisci i titoli a mano.' });
      else setShot({ rows: r.rows.map((x) => ({ ...x, edited: false })), repeated: r.repeated, clash: r.clash, total: r.total ?? NONE, images });
    } catch { setMsg({ bad: true, text: 'Lettura non riuscita. Puoi inserire i titoli a mano.' }); }
    setBusy('');
  };
  const blank = (): Row => { const d = emptyDraft(); return { ...d, doubts: doubts(d), edited: true }; };
  const change = (i: number, k: Field, v: string) => shot && setShot({ ...shot, rows: shot.rows.map((r, n) => { if (n !== i) return r; const x = { ...r, [k]: v, edited: true }; return { ...x, doubts: doubts(x) }; }) });
  const saveShot = async () => {
    if (!shot || shot.rows.some((r) => r.doubts.length) || (shot.total.value && !totalUsable(shot.total)) || (!shot.rows.length && !shot.total.value)) return;
    if (!date || date > today()) { setMsg({ bad: true, text: 'La data non può essere futura.' }); return; }
    const holdings: Holding[] = shot.rows.map((r) => ({ name: r.name.trim(), qty: r.qty, gainCents: parseCents(r.gain)!, pct: r.pct, edited: r.edited, ...(r.pmc ? { pmc: r.pmc } : {}), ...(r.cost ? { costCents: parseCents(r.cost)! } : {}), ...(r.value ? { valueCents: parseCents(r.value)! } : {}), ...(r.type ? { type: r.type.trim() } : {}) }));
    const total = shot.total.value ? { valueCents: parseCents(shot.total.value)!, gainCents: parseCents(shot.total.gain)! } : undefined;
    try { await saveSnapshot(db, date, shot.images, holdings, total, acc === brokers[0] ? undefined : acc); await refresh(); setMsg({ bad: false, text: `${holdings.length ? `${holdings.length} titoli salvati` : 'Totale dei titoli salvato'}${brokers.length > 1 ? ` in ${data.names.get(acc)}` : ''}.` }); reset(); } catch (e) { setMsg({ bad: true, text: message(e) }); }
  };

  if (fin) {
    const p = fin.parsed; const other = p.number ? data.finImports.find((i) => i.number && (i.number === p.number) !== ((i.account ?? brokers[0]) === fin.id)) : undefined; const t = p.moves.filter((m) => m.kind === 'acquisto' || m.kind === 'vendita');
    return <><h1>Movimenti Fineco</h1><Status />{brokers.length > 1 && <label className="field">Di quale conto è?<select id="conto-mov" value={fin.id} onChange={(e) => setFin({ ...fin, id: e.target.value })}>{brokers.map((id) => <option key={id} value={id}>{data.names.get(id)}</option>)}</select></label>}<section className="card"><div className="row"><span>Conto</span><strong>{p.number ? `n. ${p.number}` : data.names.get(fin.id)}</strong></div><div className="row"><span>Periodo</span><strong>{p.from ? day(p.from) : '?'} – {p.to ? day(p.to) : '?'}</strong></div><div className="row"><span>Movimenti letti</span><strong>{p.moves.length}</strong></div><div className="row"><span>Di cui acquisti e vendite</span><strong>{t.length}</strong></div></section>
      {other && <p className="msg bad" role="alert">Il numero di conto nel file non corrisponde a quello dei file già caricati in {data.names.get(other.account ?? brokers[0])}. Controlla di aver scelto il conto giusto.</p>}
      {p.problems.length > 0 && <section className="card bad"><h2>{p.problems.length} righe non interpretate</h2>{p.problems.slice(0, 20).map((x) => <p key={x.row}>Riga {x.row}: {x.why}</p>)}</section>}
      <section className="card">{p.moves.slice(0, 6).map((m, i) => <div className="row" key={i}><span>{m.name ?? m.title}<small>{day(m.date)}{m.name ? `, ${m.kind}, ${m.qty.toLocaleString('it-IT')} quote` : ''}</small></span><strong>{euro(m.cents)}</strong></div>)}{p.moves.length > 6 && <p className="note">E altri {p.moves.length - 6}.</p>}</section>
      <p className="note">Solo storico e verifica dei PAC. Non entra in saldi, spese, patrimonio o operazioni.</p><button disabled={!p.moves.length} onClick={saveMoves}>Aggiungi allo storico</button><button className="plain" onClick={() => { next(); setMsg(null); }}>Annulla</button></>;
  }
  if (excel) {
    const p = excel.parsed;
    const name = excel.wb.sheets.find((s) => s.rows.length)!;
    return (
      <>
        <h1>Movimenti Intesa</h1><Status />
        {p && <>
          <section className="card"><div className="row"><span>Periodo</span><strong>{p.from ? day(p.from) : '?'} – {p.to ? day(p.to) : '?'}</strong></div>
            <div className="row"><span>Movimenti letti</span><strong>{p.movements.length}</strong></div>
            <div className="row"><span>Dichiarati nel file</span><strong>{p.declared ?? 'non indicati'}</strong></div>
            <div className="row"><span>In attesa di contabilizzazione</span><strong>{p.movements.filter((m) => !m.booked).length}</strong></div>
            <div className="row"><span>Somma</span><strong>{euro(p.movements.reduce((a, m) => a + m.cents, 0))}</strong></div></section>
          {p.declared !== null && p.declared !== p.movements.length && <p className="msg bad">Il numero di movimenti non coincide con quello dichiarato dalla banca.</p>}
          {p.problems.length > 0 && <section className="card bad"><h2>{p.problems.length} righe non interpretate</h2><p>Restano archiviate ma non contano nei totali.</p>{p.problems.slice(0, 20).map((x) => <p key={x.row}>Riga {x.row}: {x.why}</p>)}</section>}
          <section className="card">{p.movements.slice(0, 8).map((m) => <div className="row" key={m.key}><span>{m.title}<small>{day(m.date)}{m.booked ? '' : ', in attesa'}</small></span><strong>{euro(m.cents)}</strong></div>)}{p.movements.length > 8 && <p className="note">E altri {p.movements.length - 8}.</p>}</section>
          <button disabled={!p.movements.length} onClick={saveExcel}>Importa {p.movements.length} movimenti</button></>}
        {!p && <button onClick={() => setReport(structureReport('Intesa', name, excel.wb.sheets.length, guessHeader(name)))}>Crea il referto della struttura</button>}
        {report && <ReportBox text={report} note="Mostra i nomi delle colonne e il tipo di dati, senza importi, date o descrizioni." />}
        <button className="plain" onClick={() => { reset(); setMsg(null); }}>Annulla</button>
      </>
    );
  }
  if (shot) {
    const bad = shot.rows.filter((r) => r.doubts.length).length;
    const wrong = !!(shot.total.value || shot.total.gain || shot.total.pct) && !totalUsable(shot.total);
    const last = data.current.find((s) => (s.account ?? brokers[0]) === acc); const strange = !!last?.holdings.length && shot.rows.length > 0 && !shot.rows.some((r) => last.holdings.some((h) => h.name === r.name.trim()));
    const gap = totalUsable(shot.total) ? parseCents(shot.total.gain)! - shot.rows.reduce((a, r) => a + (parseCents(r.gain) ?? 0), 0) : null;
    const setT = (k: keyof Total, v: string) => setShot({ ...shot, total: { ...shot.total, [k]: v } });
    return (
      <>
        <h1>Controlla i titoli</h1>
        <p className="lead">{!shot.rows.length ? 'Scrivi il totale mostrato da Fineco. Se vuoi, aggiungi i singoli titoli.' : `${shot.rows.length} titoli`}{shot.repeated ? `, ${shot.repeated} ripetuti tra le schermate e contati una volta` : ''}.</p><Status />
        {strange && <p className="msg bad" role="alert">Nessuno di questi titoli era nell'ultimo elenco di {data.names.get(acc)}. Controlla che il conto sia giusto.</p>}
        {brokers.length > 1 && <label className="field">Conto Fineco<select id="conto-foto" value={acc} onChange={(e) => setAcc(e.target.value)}>{brokers.map((id) => <option key={id} value={id}>{data.names.get(id)}</option>)}</select></label>}
        <label className="field">Data dei valori<input id="foto-data" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} /></label>
        <section className={'card' + (wrong ? ' warn' : '')}><h2>Totale del portafoglio</h2>
          <div className="three"><label className="field">Valore €<input id="tot" value={shot.total.value} onChange={(e) => setT('value', e.target.value)} /></label><label className="field">Var €<input value={shot.total.gain} onChange={(e) => setT('gain', e.target.value)} /></label><label className="field">Var %<input value={shot.total.pct} onChange={(e) => setT('pct', e.target.value)} /></label></div>
          <p id="completo">{!shot.rows.length && gap !== null ? 'Senza titoli il valore conta nel patrimonio, ma pesi e raggi X lo mostrano come non elencato.' : wrong ? 'Valore, guadagno e percentuale non tornano tra loro.' : gap === null ? "Totale non letto. Includi la schermata iniziale di Sintesi, con la valorizzazione in alto, oppure scrivilo." : Math.abs(gap) <= shot.rows.length ? "Elenco completo: la somma dei titoli coincide con il totale." : `Elenco incompleto: nei titoli letti mancano ${euro(gap)} di guadagno. Puoi salvare lo stesso, il totale è quello di Fineco.`}</p>
          {shot.clash && <p>Le schermate mostrano totali diversi: uso il primo.</p>}</section>
        {shot.rows.map((r, i) => <section className={'card' + (r.doubts.length ? ' warn' : '')} key={i} data-holding={i}>
          <label className="field">Titolo<input value={r.name} onChange={(x) => change(i, 'name', x.target.value)} /></label>
          <div className="three"><label className="field">Quantità<input value={r.qty} inputMode="decimal" onChange={(x) => change(i, 'qty', x.target.value)} /></label><label className="field">Guadagno €<input value={r.gain} onChange={(x) => change(i, 'gain', x.target.value)} /></label><label className="field">%<input value={r.pct} onChange={(x) => change(i, 'pct', x.target.value)} /></label></div>
          <details><summary>{r.value ? `Valore ${r.value} €` : 'Dettagli non letti'}</summary><div className="pair"><label className="field">Valore di mercato<input value={r.value} onChange={(x) => change(i, 'value', x.target.value)} /></label><label className="field">Valore di carico<input value={r.cost} onChange={(x) => change(i, 'cost', x.target.value)} /></label><label className="field">Prezzo medio<input value={r.pmc} onChange={(x) => change(i, 'pmc', x.target.value)} /></label><label className="field">Tipo<input value={r.type} onChange={(x) => change(i, 'type', x.target.value)} /></label></div></details>
          {r.doubts.length > 0 && <p>{r.doubts.join(', ')}</p>}
          <button className="plain" onClick={() => setShot({ ...shot, rows: shot.rows.filter((_, n) => n !== i) })}>Togli</button></section>)}
        <button className="second" onClick={() => setShot({ ...shot, rows: [...shot.rows, blank()] })}>Aggiungi un titolo</button>
        <button disabled={!!bad || wrong || (!shot.rows.length && gap === null)} onClick={saveShot}>{bad ? `${bad} titoli da sistemare` : shot.rows.length ? `Conferma ${shot.rows.length} titoli` : 'Conferma solo il totale'}</button>
        <button className="plain" onClick={() => { reset(); setMsg(null); }}>Annulla</button>
      </>
    );
  }
  return (
    <>
      <h1>Importa</h1><p className="lead">Tutto viene letto sul telefono.</p><Status />
      {busy && <p className="msg" role="status">{busy}</p>}
      <section className="card tip"><h2>Aggiorna tutto</h2><p>Scegli insieme gli Excel di Intesa e Fineco, oppure gli screenshot dei titoli di un conto. Li riconosco da solo e segnalo i dubbi.</p><label className={'file' + (busy ? ' off' : '')}>Scegli i file<input id="tutto" type="file" multiple disabled={!!busy} onChange={(e) => pickAll(e.currentTarget)} /></label></section>
      <section className="card"><h2>Movimenti Intesa</h2><p>Il file Excel "Lista Operazioni" del conto. Comprende già i pagamenti da Wallet, di ogni telefono. I movimenti delle carte ricaricabili vengono esclusi: conta la ricarica.</p>
        {data.imports.map((i) => <div className="row" key={i.id}><span>{i.period.from ? `${day(i.period.from)} – ${day(i.period.to!)}` : 'Periodo non indicato'}<small>{i.failed ? 'Formato non riconosciuto' : `${i.read} movimenti`}{i.cards ? `, ${i.cards} di carte ricaricabili esclusi` : ''}{i.problems ? `, ${i.problems} righe da controllare` : ''}. Importato il {fmt(i.importedAt)}</small></span><button className="plain" onClick={async () => { if (confirm('Eliminare questo file e i suoi movimenti?')) { await removeImport(db, i.id); await refresh(); } }}>Elimina</button></div>)}
        <label className="file">Scegli il file Excel<input id="intesa" type="file" onChange={(e) => pickExcel(e.currentTarget)} /></label></section>
      {brokers.map((id, k) => { const mine = data.snapshots.filter((s) => (s.account ?? brokers[0]) === id).reverse(); return (
        <section className="card" key={id} data-fin={id}><h2>Titoli di {data.names.get(id)}</h2>{k === 0 && <p>Screenshot di Portafoglio, Sintesi: il primo con la valorizzazione in alto, poi scorri fino in fondo. Sceglili tutti insieme.</p>}
          {mine.map((s) => <div className="row" key={s.id}><span>{day(s.date)}<small>{s.holdings.length ? `${s.holdings.length} titoli` : 'Solo il totale'}</small>{brokers.length > 1 && <select className="mini" aria-label={`Conto della fotografia del ${day(s.date)}`} value={id} onChange={async (e) => { const to = e.target.value; await moveSnapshot(db, s.id, to === brokers[0] ? undefined : to); await refresh(); }}>{brokers.map((x) => <option key={x} value={x}>{x === id ? 'Conto giusto' : `Sposta in ${data.names.get(x)}`}</option>)}</select>}</span><button className="plain" onClick={async () => { if (confirm('Eliminare questa fotografia del portafoglio?')) { await removeSnapshot(db, s.id); await refresh(); } }}>Elimina</button></div>)}
          <label className={'file' + (busy ? ' off' : '')}>Scegli gli screenshot<input id={k === 0 ? 'fineco' : undefined} type="file" accept="image/*" multiple disabled={!!busy} onChange={(e) => pickShots(e.currentTarget, id)} /></label>
          <button className="plain" onClick={() => { setMsg(null); setAcc(id); setShot({ rows: [], repeated: 0, clash: false, total: NONE, images: [] }); }}>Inserisci a mano</button>
          <h3>Movimenti del conto</h3>{data.finImports.filter((i) => (i.account ?? brokers[0]) === id).map((i) => <div className="row" key={i.id}><span>{i.from ? `${day(i.from)} – ${day(i.to!)}` : 'Periodo non indicato'}<small>{i.failed ? 'Formato non riconosciuto' : `${i.read} movimenti`}{i.problems ? `, ${i.problems} righe da controllare` : ''}</small></span><button className="plain" onClick={async () => { if (confirm('Eliminare questo file dallo storico?')) { await removeImport(db, i.id); await refresh(); } }}>Elimina</button></div>)}
          <label className="file small">Carica i movimenti Excel<input type="file" data-finmov={id} onChange={(e) => pickMoves(e.currentTarget, id)} /></label><p className="note">Facoltativo: serve solo per lo storico e per i PAC.</p></section>); })}
      <p className="note">Hai un altro conto Fineco? Aggiungilo in Conti e saldi: comparirà qui.</p>
    </>
  );
}
