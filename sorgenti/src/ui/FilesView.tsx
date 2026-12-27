import { useState } from 'react';
import type { Holding, ProvaDB } from '../core/db';
import { fmt } from '../core/device';
import { message } from '../core/errors';
import { isFinecoFile, parseFinecoMoves, type FinParsed } from '../core/finmov';
import { doubts, emptyDraft, merge, parseFineco, totalUsable, type Draft, type Field, type Total } from '../core/fineco';
import { sha256 } from '../core/hash';
import { parseIntesa, type Parsed } from '../core/intesa';
import { labelOf } from '../core/categories';
import { label } from './Accounts';
import { day, euro, parseCents, today } from '../core/money';
import { readImages } from '../core/ocr';
import { readFrames, safe, type Group } from '../core/recording';
import { frames } from '../core/video';
import { cardOf, type Card } from '../core/cards';
import { patchCard } from './Cards';
import { rowKey } from '../core/readings';
import { archive, moveSnapshot, removeImport, removeSnapshot, saveFund, saveSetting, saveSnapshot } from '../core/store';
import { isFund } from '../core/wealth';
import { guessHeader, structureReport } from '../core/structure';
import { readWorkbook, type Workbook } from '../core/xlsx';
import { findLists, keep, ListReview, nameOf, ready, said, type Found } from './Lists';
import { Notices } from './Notices';
import { ReportBox } from './ReportBox';
import type { Data } from './useData';

interface Excel { name: string; bytes: Uint8Array; wb: Workbook; parsed: Parsed | null }
interface Fin { id: string; name: string; bytes: Uint8Array; wb: Workbook; parsed: FinParsed }
type Row = Draft & { edited: boolean };
const NONE: Total = { value: '', gain: '', pct: '' };
type Msg = { bad: boolean; text: string } | null;
export function FilesView({ db, data, refresh, account, go }: { db: ProvaDB; data: Data; refresh: () => Promise<void>; account?: string; go: (t: string) => void }) {
  const brokers = data.finIds.filter((id) => !isFund(id));
  const [excel, setExcel] = useState<Excel | null>(null);
  const [shot, setShot] = useState<{ rows: Row[]; repeated: number; clash: boolean; total: Total; images: string[] } | null>(null);
  const [date, setDate] = useState(today());
  const [acc, setAcc] = useState(account && brokers.includes(account) ? account : brokers[0]);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<Msg>(null);
  const [report, setReport] = useState(''); const [part, setPart] = useState<number | null>(null); const [wait, setWait] = useState<{ g: Group; acc: string; sha: string }[]>([]);
  const [fin, setFin] = useState<Fin | null>(null); const [queue, setQueue] = useState<Fin[]>([]);
  const [lists, setLists] = useState<Found[]>([]); const [who, setWho] = useState<{ card: Card; name: string; bytes: Uint8Array; wb: Workbook; parsed: Parsed } | null>(null);
  /** Caricando dalla sezione della carta si segue da quando ci sono i suoi movimenti: altrimenti quelli vecchi sparirebbero senza spiegazione. */
  const claimed = async (c: Card, l: { date: string }[]) => { const first = l.map((m) => m.date).sort()[0]; const now = ((await db.settings.get('carte'))?.value as Card[] | undefined)?.find((x) => x.id === c.id); if (first && now && first < now.from) await patchCard(db, c.id, { from: first }); return `${c.name}, ${l.length} ${l.length === 1 ? 'movimento' : 'movimenti'}${first ? ` dal ${day(first)}` : ''}`; };
  const Status = () => (msg ? <p role="status" className={msg.bad ? 'msg bad' : 'msg'}>{msg.text}</p> : null);
  const reset = () => { setLists([]); setWho(null); setExcel(null); setShot(null); setFin(null); setQueue([]); setReport(''); };
  const review = (l: typeof wait) => { const x = l[0]; setWait(l.slice(1)); if (!x) { setShot(null); return; } setAcc(x.acc); setDate(today()); setShot({ rows: x.g.rows.map((r) => ({ ...r, edited: false })), repeated: 0, clash: false, total: x.g.total ?? NONE, images: [x.sha] }); };
  const holdingsOf = (rows: (Draft & { edited?: boolean })[]): Holding[] => rows.map((r) => ({ name: r.name.trim(), qty: r.qty, gainCents: parseCents(r.gain)!, pct: r.pct, edited: !!r.edited, ...(r.pmc ? { pmc: r.pmc } : {}), ...(r.cost ? { costCents: parseCents(r.cost)! } : {}), ...(r.value ? { valueCents: parseCents(r.value)! } : {}), ...(r.type ? { type: r.type.trim() } : {}) }));
  /** Liste di movimenti: quelle lette senza dubbi si aggiungono da sole, le altre aprono il controllo. */
  const take = async (shots: Blob[], texts: string[], good: string[], tell: (p: number) => void, target?: string): Promise<{ rest: string[]; ask: Found[] }> => { const { found, rest } = await findLists(shots, texts, data, (n, of) => { setBusy('Leggo i movimenti…'); tell(n / of); }, target); const ok = found.filter(ready); if (ok.length) { await keep(db, data, ok); const c = data.cards.find((x) => x.id === target); if (c) for (const f of ok) if (f.account === c.id) await claimed(c, f.rows); good.push(...ok.map((f) => said(f, data) + (/^carta/i.test(f.account!) && nameOf(f, data).startsWith('Carta Intesa') ? ' (carta non seguita: attivala in Conti e saldi)' : ''))); } return { rest: rest.map((i) => texts[i]), ask: found.filter((f) => !ready(f) && f.rows.length) }; };
  /** Registrazione dello schermo: i titoli senza dubbi si salvano da soli, gli altri aprono il controllo. */
  const readVideo = async (file: File, good: string[], bad: string[], target?: string): Promise<typeof wait> => {
    setBusy('Guardo la registrazione…'); setPart(0); const v = await frames(file, (n) => setPart(n * 0.4)); if (v.dark) { bad.push('La registrazione è nera: l’app della banca nasconde lo schermo mentre registri. Usa gli screenshot.'); return []; }
    setBusy(`Leggo ${v.shots.length} ${v.shots.length === 1 ? 'schermata' : 'schermate'}…`); const texts = await readImages(v.shots, (n) => setPart(0.4 + (0.3 * n) / v.shots.length)); const lt = await take(v.shots, texts, good, (p) => setPart(0.7 + 0.3 * p), target); if (lt.ask.length) setLists((x) => [...x, ...lt.ask]); const r = readFrames(lt.rest); const sha = await sha256(new Uint8Array(await file.slice(0, 4e6).arrayBuffer())); const ask: typeof wait = [];
    for (const g of r.groups) { const own = g.number && data.finImports.find((i) => i.number?.replace(/^0+/, '') === g.number); const byName = brokers.filter((id) => { const h = data.current.find((s) => (s.account ?? brokers[0]) === id)?.holdings ?? []; return h.length && g.rows.filter((x) => h.some((y) => y.name === x.name.trim())).length > g.rows.length / 2; }); const id = own ? own.account ?? brokers[0] : brokers.length === 1 ? brokers[0] : byName.length === 1 ? byName[0] : null;
      const before = id ? data.current.find((s) => (s.account ?? brokers[0]) === id)?.holdings.map((h) => h.name) ?? null : null;
      if (id && safe(g, before)) { await saveSnapshot(db, today(), [sha], holdingsOf(g.rows), { valueCents: parseCents(g.total!.value)!, gainCents: parseCents(g.total!.gain)! }, id === brokers[0] ? undefined : id); good.push(`${data.names.get(id)}, ${g.rows.length} titoli per ${g.total!.value} €`); } else if (g.rows.length || g.total) ask.push({ g, acc: id ?? brokers[0], sha }); }
    if (r.fund) { const funds = data.finIds.filter(isFund); const d = r.fund.date && r.fund.date <= today() ? r.fund.date : today(); const name = funds.length === 1 ? data.current.find((s) => s.account === funds[0])?.holdings[0]?.name ?? data.names.get(funds[0])! : ''; if (funds.length === 1 && r.fund.checked) { await saveFund(db, funds[0], name, { value: r.fund.value, gain: r.fund.gain, qty: r.fund.qty, date: d }); good.push(`${name}, ${euro(r.fund.value)}`); } else bad.push(funds.length ? 'Ho visto il fondo Intesa, ma i numeri non tornano: aggiornalo da Titoli, PAC.' : 'Ho visto un fondo Intesa che non hai ancora aggiunto: fallo da Titoli, PAC.'); }
    if (!r.groups.length && !r.fund && lt.rest.length === texts.length) bad.push('Non ho riconosciuto schermate. Apri i movimenti di Intesa o Fineco, oppure Portafoglio, Sintesi in Fineco, e scorri piano.'); if (v.cut) bad.push('La registrazione è lunga: ho letto solo la prima parte.'); return ask;
  };
  const pickVideo = async (input: HTMLInputElement) => {
    const file = input.files?.[0]; input.value = ''; if (!file) return; reset(); setMsg(null); const good: string[] = [], bad: string[] = [];
    try { const ask = await readVideo(file, good, bad); await refresh(); setMsg({ bad: !good.length && !ask.length && !!bad.length, text: `${good.length ? `Aggiornato: ${good.join('; ')}.` : ''}${ask.length ? ' Controlla i valori letti e conferma.' : ''}${bad.length ? ` ${bad.join(' ')}` : ''}`.trim() }); review(ask); } catch { setMsg({ bad: true, text: 'Non riesco ad aprire questo video. Usa la registrazione così com’è nelle Foto, senza modificarla.' }); }
    setBusy(''); setPart(null); scrollTo(0, 0);
  };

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
      // Un Excel della carta caricato dal pulsante del conto finisce comunque alla carta.
      if (parsed && parsed.movements.length && parsed.movements.every((m) => /^carta/i.test(m.account)) && new Set(parsed.movements.map((m) => m.account)).size === 1) { const a = parsed.movements[0].account; const c = cardOf(a, data.cards); await archive(db, 'intesa-conto', file.name, bytes, wb); const t = c ? await claimed(c, parsed.movements) : `${a}, ${parsed.movements.length} movimenti: per contarli attiva la carta in Conti e saldi`; await refresh(); setMsg({ bad: false, text: `Aggiornato: ${t}.` }); scrollTo(0, 0); return; }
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
  /** Riconosce ogni file dal contenuto e salva subito quelli senza dubbi. `target`: il conto o la carta della sezione da cui si e' partiti. */
  const pickAll = async (input: HTMLInputElement, target?: string) => { const mine = data.cards.find((c) => c.id === target);
    const picked = [...(input.files ?? [])]; input.value = ''; if (!picked.length) return; const films = picked.filter((f) => f.type.startsWith('video/')), files = picked.filter((f) => !films.includes(f)); reset(); setMsg(null); setBusy('Lettura dei file…'); let ask2: typeof wait = [];
    const good: string[] = [], bad: string[] = []; const ask: Fin[] = []; const img = files.filter((f) => f.type.startsWith('image/')); let last = '';
    for (const f of files.filter((x) => !img.includes(x))) try {
      const bytes = new Uint8Array(await f.arrayBuffer()); const wb = readWorkbook(bytes); const raw = wb.sheets.flatMap((s) => s.rows.map((r) => ({ importId: 0, sheet: s.name, ...r })));
      if (isFinecoFile(raw)) { const p = parseFinecoMoves(raw, wb.date1904); const own = data.finImports.find((i) => i.number && i.number === p.number); const id = own ? own.account ?? brokers[0] : target && brokers.includes(target) ? target : brokers[0]; if ((own || brokers.length === 1) && !p.problems.length && p.moves.length) { await archive(db, 'fineco-conto', f.name, bytes, wb, id); good.push(`Fineco, ${p.moves.length} movimenti nello storico`); } else ask.push({ id, name: f.name, bytes, wb, parsed: p }); }
      else { const p = parseIntesa(raw, { id: 0, sha256: 'anteprima', date1904: wb.date1904 }); if (!p.movements.length) throw new Error('FILE_VUOTO');
        // Excel caricato dalla sezione di una carta: se contiene un solo conto o carta che l'app non conosce ancora, e' quello.
        const inside = [...new Set(p.movements.map((m) => m.account))]; const only = inside.length === 1 && /^carta/i.test(inside[0]) ? inside[0] : null; const theirs = only ? cardOf(only, data.cards) : null;
        // Excel di una sola carta: si importa senza domande, da qualunque pulsante. Se nomina un'altra carta seguita, va a quella.
        if (theirs) { await archive(db, 'intesa-conto', f.name, bytes, wb); good.push(await claimed(theirs, p.movements)); continue; }
        if (only && !mine) { await archive(db, 'intesa-conto', f.name, bytes, wb); good.push(`${only}, ${p.movements.length} movimenti: per contarli attiva la carta in Conti e saldi`); continue; }
        if (mine) { const known = data.lines.map((l) => l.id); const free = inside.filter((a) => !known.includes(a) && !cardOf(a, data.cards));
          if (inside.some((a) => cardOf(a, [mine]))) { await archive(db, 'intesa-conto', f.name, bytes, wb); good.push(await claimed(mine, p.movements.filter((m) => cardOf(m.account, [mine])))); }
          else if (inside.length === 1 && free.length === 1) { await patchCard(db, mine.id, { alias: free[0] }); await archive(db, 'intesa-conto', f.name, bytes, wb); good.push(await claimed(mine, p.movements)); }
          else { setWho({ card: mine, name: f.name, bytes, wb, parsed: p }); last = ' Dimmi di chi sono i movimenti del file.'; } continue; }
        await archive(db, 'intesa-conto', f.name, bytes, wb); good.push(`Intesa, ${p.movements.length} movimenti${p.problems.length ? `, ${p.problems.length} righe da controllare` : ''}`); }
    } catch (e) { bad.push(message(e)); }
    await refresh(); setFin(ask[0] ?? null); setQueue(ask.slice(1));
    if (img.length) try { setBusy(`Lettura di ${img.length} ${img.length === 1 ? 'immagine' : 'immagini'}…`); const first = await readImages(img, (n) => setBusy(`Lette ${n} immagini su ${img.length}…`)); const lt = await take(img, first, good, () => undefined, target); if (lt.ask.length) { setLists(lt.ask); last = ' Controlla i movimenti letti.'; } const texts = lt.rest; const r = merge(texts.map(parseFineco)); if (lt.rest.length < first.length) await refresh(); const images = await Promise.all(img.map(async (f) => sha256(new Uint8Array(await f.arrayBuffer()))));
      // Il numero del dossier in alto coincide con quello del conto nei movimenti, zeri iniziali a parte.
      const n = texts.map((t) => /Dossier\D{0,3}0*(\d{4,})/i.exec(t)?.[1]).find(Boolean); const own = n && data.finImports.find((i) => i.number?.replace(/^0+/, '') === n); setAcc(own ? own.account ?? brokers[0] : brokers[0]);
      if (r.rows.length) { setDate(today()); setShot({ rows: r.rows.map((x) => ({ ...x, edited: false })), repeated: r.repeated, clash: r.clash, total: r.total ?? NONE, images }); last = ' Controlla i titoli letti.'; } else if (texts.length) bad.push(texts.length < first.length ? 'Alcune immagini non le ho riconosciute.' : 'Non ho riconosciuto le immagini: servono i movimenti di Intesa o Fineco, oppure Portafoglio, Sintesi.'); } catch { bad.push('Lettura delle immagini non riuscita.'); }
    for (const f of films) try { ask2 = [...ask2, ...(await readVideo(f, good, bad, target))]; } catch { bad.push('Una registrazione non si apre.'); } if (films.length) await refresh(); if (ask2.length && !img.length) { review(ask2); last = ' Controlla i valori letti.'; } else setWait(ask2);
    setBusy(''); setPart(null); if (good.length || bad.length || last) setMsg({ bad: !good.length && !last, text: `${good.length ? `Aggiornato: ${good.join('; ')}.` : ''}${bad.length ? ` ${bad.join(' ')}` : ''}${last}`.trim() }); scrollTo(0, 0);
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
    const holdings = holdingsOf(shot.rows);
    const total = shot.total.value ? { valueCents: parseCents(shot.total.value)!, gainCents: parseCents(shot.total.gain)! } : undefined;
    try { await saveSnapshot(db, date, shot.images, holdings, total, acc === brokers[0] ? undefined : acc); await refresh(); setMsg({ bad: false, text: `${holdings.length ? `${holdings.length} titoli salvati` : 'Totale dei titoli salvato'}${brokers.length > 1 ? ` in ${data.names.get(acc)}` : ''}.` }); reset(); review(wait); scrollTo(0, 0); } catch (e) { setMsg({ bad: true, text: message(e) }); }
  };

  if (who) { const by = new Map<string, Parsed['movements']>(); for (const m of who.parsed.movements) by.set(m.account, [...(by.get(m.account) ?? []), m]); const known = data.lines.map((l) => l.id); const one = by.size === 1;
    const save = async (a: string) => { try { const l = by.get(a)!; if (known.includes(a)) await archive(db, 'intesa-conto', who.name, who.bytes, who.wb, who.card.id); else { await patchCard(db, who.card.id, { alias: a }); await archive(db, 'intesa-conto', who.name, who.bytes, who.wb); } const t = await claimed(who.card, l); setWho(null); await refresh(); setMsg({ bad: false, text: `Aggiornato: ${t}.` }); } catch (e) { setWho(null); setMsg({ bad: true, text: message(e) }); } scrollTo(0, 0); };
    return <><h1>Di chi sono?</h1><p className="lead">{one ? `Nel file la banca non scrive ${who.card.name}. Guarda i movimenti: sono della carta?` : `Nel file ci sono più conti o carte. Quale è ${who.card.name}?`}</p><Status />
      {[...by].map(([a, l]) => { const main = known.includes(a); const other = cardOf(a, data.cards); return <section className="card" key={a} data-chi={a}><h2>{other?.name ?? (main ? label(a, data.names) : a)}</h2><p className="note">{l.length} {l.length === 1 ? 'movimento' : 'movimenti'}, dal {day(l.map((m) => m.date).sort()[0])} al {day(l.map((m) => m.date).sort().at(-1)!)}</p>{l.slice(0, 5).map((m) => <div className="row" key={m.key}><span>{labelOf(m)}<small>{day(m.date)}</small></span><strong>{euro(m.cents)}</strong></div>)}
        {other ? <p className="note">È già un'altra tua carta.</p> : !main ? <button onClick={() => save(a)}>È {who.card.name}</button> : one ? <><button onClick={() => save(a)}>Sì, sono di {who.card.name}</button><p className="note">Scegli Sì solo se riconosci le spese fatte con la carta. Se sono quelle del conto, annulla e caricalo da Conto Intesa.</p></> : <p className="note">È il tuo conto, non la carta.</p>}</section>; })}
      <button className="plain" onClick={() => { setWho(null); setMsg(null); }}>Annulla</button></>; }
  if (lists.length && !fin) return <><Status /><ListReview key={lists.length} data={data} list={lists} cancel={() => { setLists([]); setMsg(null); }} save={async (l) => { await keep(db, data, l); await refresh(); setLists([]); setMsg({ bad: false, text: `Aggiornato: ${l.map((f) => said(f, data)).join('; ')}.` }); scrollTo(0, 0); }} /></>;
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
        <button className="plain" onClick={() => { reset(); setMsg(null); review(wait); }}>Annulla</button>
      </>
    );
  }
  return (
    <>
      <h1>Importa</h1><p className="lead">Tutto viene letto sul telefono.</p><Status />
      {busy && <div className="msg" role="status"><p>{busy}</p>{part !== null && <progress max={1} value={part} aria-label="Avanzamento" />}</div>}
      <Notices db={db} data={data} refresh={refresh} />
      <section className="card" id="sez-conto"><h2>Conto Intesa</h2><p>Meglio l'Excel "Lista Operazioni": ha i nomi dei negozi. In alternativa registra o fotografa Tutti i movimenti{data.asOf ? `, scorrendo fino al ${day(data.asOf)}` : ''}.</p>
        {data.imports.filter((i) => !i.owner).map((i) => <div className="row" key={i.id}><span>{i.period.from ? `${day(i.period.from)} – ${day(i.period.to!)}` : 'Periodo non indicato'}<small>{i.failed ? 'Formato non riconosciuto' : `${i.read} movimenti`}{i.cards ? `, ${i.cards} di carte non seguite, esclusi` : ''}{i.problems ? `, ${i.problems} righe da controllare` : ''}. Importato il {fmt(i.importedAt)}</small></span><button className="plain" onClick={async () => { if (confirm('Eliminare questo file e i suoi movimenti?')) { await removeImport(db, i.id); await refresh(); } }}>Elimina</button></div>)}
        <label className="file">Scegli il file Excel<input id="intesa" type="file" onChange={(e) => pickExcel(e.currentTarget)} /></label><label className={'file' + (busy ? ' off' : '')}>Registrazione o screenshot<input data-sez="conto" type="file" accept="video/*,image/*" multiple disabled={!!busy} onChange={(e) => pickAll(e.currentTarget)} /></label></section>
      {data.cards.map((c) => { const n = data.items.filter((x) => x.account === c.id); const l = data.lines.find((x) => x.id === c.id); return <section className="card" key={c.id} data-sez-carta={c.name}><h2>{c.name}</h2><p>Apri i movimenti di questa carta e registra o fotografa la lista. Va bene anche l'Excel, se lo esporti dalla carta.</p><div className="row"><span>{n.length ? `${n.length} ${n.length === 1 ? 'movimento' : 'movimenti'}` : 'Nessun movimento'}<small>{n.length ? `l'ultimo del ${day(n.map((x) => x.date).sort().at(-1)!)}` : `La seguo dal ${day(c.from)}`}</small></span><strong>{l?.cents != null ? euro(l.cents) : ''}</strong></div>{data.imports.filter((i) => i.owner === c.id).map((i) => <div className="row" key={i.id}><span>Excel {i.period.from ? `${day(i.period.from)} – ${day(i.period.to!)}` : ''}<small>{i.plastic} movimenti</small></span><button className="plain" onClick={async () => { if (confirm('Eliminare questo file e i suoi movimenti?')) { await removeImport(db, i.id); await refresh(); } }}>Elimina</button></div>)}<label className={'file' + (busy ? ' off' : '')}>Carica i movimenti di {c.name}<input data-carica={c.name} type="file" multiple disabled={!!busy} onChange={(e) => pickAll(e.currentTarget, c.id)} /></label><button className="plain" onClick={() => go('conti')}>Scrivi un movimento o il saldo</button></section>; })}
      <section className="card"><h2>{data.cards.length ? 'Un\'altra prepagata' : 'Carte prepagate'}</h2><p>{data.cards.length ? 'Ogni carta ha la sua sezione qui sopra, con il suo caricamento.' : 'Aggiungi la carta con il suo saldo: qui comparirà la sua sezione, separata dal conto.'}</p><button className="second" onClick={() => go('conti')}>Aggiungi una carta</button></section>
      {brokers.map((id, k) => { const mine = data.snapshots.filter((s) => (s.account ?? brokers[0]) === id).reverse(); return (
        <section className="card" key={id} data-fin={id}><h2>{data.names.get(id)}</h2><h3>Titoli</h3>{k === 0 && <p>Screenshot di Portafoglio, Sintesi: il primo con la valorizzazione in alto, poi scorri fino in fondo. Sceglili tutti insieme.</p>}
          {mine.map((s) => <div className="row" key={s.id}><span>{day(s.date)}<small>{s.holdings.length ? `${s.holdings.length} titoli` : 'Solo il totale'}</small>{brokers.length > 1 && <select className="mini" aria-label={`Conto della fotografia del ${day(s.date)}`} value={id} onChange={async (e) => { const to = e.target.value; await moveSnapshot(db, s.id, to === brokers[0] ? undefined : to); await refresh(); }}>{brokers.map((x) => <option key={x} value={x}>{x === id ? 'Conto giusto' : `Sposta in ${data.names.get(x)}`}</option>)}</select>}</span><button className="plain" onClick={async () => { if (confirm('Eliminare questa fotografia del portafoglio?')) { await removeSnapshot(db, s.id); await refresh(); } }}>Elimina</button></div>)}
          <label className={'file' + (busy ? ' off' : '')}>Scegli gli screenshot<input id={k === 0 ? 'fineco' : undefined} type="file" accept="image/*" multiple disabled={!!busy} onChange={(e) => pickShots(e.currentTarget, id)} /></label>
          <button className="plain" onClick={() => { setMsg(null); setAcc(id); setShot({ rows: [], repeated: 0, clash: false, total: NONE, images: [] }); }}>Inserisci a mano</button>
          <h3>Movimenti del conto</h3>{data.finImports.filter((i) => (i.account ?? brokers[0]) === id).map((i) => <div className="row" key={i.id}><span>{i.from ? `${day(i.from)} – ${day(i.to!)}` : 'Periodo non indicato'}<small>{i.failed ? 'Formato non riconosciuto' : `${i.read} movimenti`}{i.problems ? `, ${i.problems} righe da controllare` : ''}</small></span><button className="plain" onClick={async () => { if (confirm('Eliminare questo file dallo storico?')) { await removeImport(db, i.id); await refresh(); } }}>Elimina</button></div>)}
          <label className="file small">Carica i movimenti Excel<input type="file" data-finmov={id} onChange={(e) => pickMoves(e.currentTarget, id)} /></label><label className={'file small' + (busy ? ' off' : '')}>Registrazione o screenshot<input type="file" accept="video/*,image/*" multiple data-sez-fin={id} disabled={!!busy} onChange={(e) => pickAll(e.currentTarget, id)} /></label><p className="note">Facoltativo: serve solo per lo storico e per i PAC.</p></section>); })}
      <section className="card"><details><summary>Carica tutto insieme</summary><p className="note">Se registri più app di fila, o scegli file misti, riconosco io a chi appartengono.</p><ol className="steps"><li>Apri il Centro di Controllo e tocca Registrazione schermo</li><li>In Intesa apri Tutti i movimenti e scorri piano fino all'ultimo che l'app conosce già{data.asOf ? `, cioè il ${day(data.asOf)}` : ''}</li><li>In Fineco apri Portafoglio, Sintesi e scorri fino in fondo. Poi, se vuoi, i Movimenti del conto</li><li>Ferma la registrazione, torna qui e scegli il video</li></ol><label className={'file main' + (busy ? ' off' : '')}>Scegli la registrazione<input id="video" type="file" accept="video/*" disabled={!!busy} onChange={(e) => pickVideo(e.currentTarget)} /></label><label className={'file' + (busy ? ' off' : '')}>Scegli i file<input id="tutto" type="file" multiple disabled={!!busy} onChange={(e) => pickAll(e.currentTarget)} /></label><p className="note">Leggo i video su questo iPhone e non li conservo: dopo puoi eliminarli dalle Foto.</p></details></section>
      {data.readings.some((l) => l.bank !== 'mano') && <section className="card" id="letture"><h2>Movimenti letti dallo schermo</h2><p className="note">Sono provvisori: quando carichi l'Excel della banca, lui li sostituisce e nulla conta due volte.</p>{data.readings.filter((l) => l.bank !== 'mano').slice().reverse().map((l) => { const n = l.rows.filter((r) => data.readLive.has(rowKey(l, r))).length; const f = { ...l, bank: l.bank as 'intesa' | 'fineco' }; return <div className="row" key={l.id}><span>{nameOf(f, data)}<small>Letti il {fmt(l.at)}: {l.rows.length}, {n ? `${n} ancora in uso` : 'già sostituiti'}{l.whole ? '' : ', con possibili buchi tra le schermate'}</small></span><button className="plain" onClick={async () => { if (confirm('Eliminare questa lettura?')) { await saveSetting(db, 'letture', data.readings.filter((x) => x.id !== l.id)); await refresh(); } }}>Elimina</button></div>; })}</section>}
      <p className="note">Hai un altro conto Fineco? Aggiungilo in Conti e saldi: comparirà qui.</p>
    </>
  );
}
