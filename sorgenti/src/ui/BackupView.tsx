import { useEffect, useState } from 'react';
import { diffDays } from '../core/dates';
import { sha256 } from '../core/hash';
import { euro, today } from '../core/money';
import type { Keeper } from '../core/vault';
import { CodeCard } from './Lock';
import { load, type Data } from './useData';
import { countRows, createBackup, open, restore, type Payload } from '../core/backup';
import type { ProvaDB } from '../core/db';
import { fmt } from '../core/device';
import { message } from '../core/errors';
import { integrity, wipe } from '../core/store';

/** Esito di una prova di ripristino, fatta in un archivio a parte che sparisce subito dopo. */
interface Trial { at: string; of: string; rows: number; same: boolean }
const print = async (d: Data) => sha256(JSON.stringify([d.rows, d.total, d.items.map((i) => [i.key, i.cents, i.cat]), d.holdings.total, d.statements.length, d.ops.length, d.goals.length]));
export function BackupView({ db, keeper, data, rows, hasData, refresh }: { db: ProvaDB; keeper?: Keeper; data: Data; rows: number; hasData: boolean; refresh: () => Promise<void> }) {
  const [trial, setTrial] = useState<Trial | null>(null); const [last, setLast] = useState<{ at: string; rows: number } | null>(null);
  useEffect(() => { void db.meta.get('ultimaProva').then((x) => setTrial((x?.value as Trial) ?? null)); void db.meta.get('ultimoBackup').then((x) => setLast((x?.value as { at: string; rows: number }) ?? null)); }, [db, data]);
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState(''); const [rpw, setRpw] = useState('');
  const [ready, setReady] = useState<File | null>(null);
  const [text, setText] = useState(''); const [found, setFound] = useState<Payload | null>(null);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ bad: boolean; text: string } | null>(null);
  const run = async (f: () => Promise<void>) => { setBusy(true); setMsg(null); try { await f(); } catch (e) { setMsg({ bad: true, text: message(e) }); } setBusy(false); };

  const create = () => run(async () => {
    if (pw !== pw2) { setMsg({ bad: true, text: 'Le due password non coincidono.' }); return; }
    const b = await createBackup(db, pw, __APP_VERSION__);
    await db.meta.put({ key: 'ultimoBackup', value: { at: b.createdAt, rows: b.rows } });
    setReady(new File([b.text], `analisimov-backup-${b.createdAt.slice(0, 16).replace(/[:T]/g, '-')}.json`, { type: 'application/json' }));
    setPw(''); setPw2(''); await refresh();
    setMsg({ bad: false, text: `Backup creato e verificato: ${b.rows} righe.` });
  });
  const share = async () => {
    if (!ready) return;
    if (navigator.canShare?.({ files: [ready] })) {
      try { await navigator.share({ files: [ready] }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(ready); a.download = ready.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  };
  const choose = async (input: HTMLInputElement) => { const f = input.files?.[0]; input.value = ''; if (f) { setFound(null); setMsg(null); setText(await f.text()); } };
  const check = () => run(async () => { setFound(await open(text, rpw, db.verno)); });
  const attempt = () => run(async () => {
    if (!found) return; const { inMemory } = await import('../core/memory'); const m = await inMemory();
    try {
      await restore(m, found); const i = await integrity(m); if (!i.intact) throw new Error('RIPRISTINO_INCOMPLETO'); const there = await load(m); const same = (await print(there)) === (await print(data));
      const t: Trial = { at: new Date().toISOString(), of: found.createdAt, rows: there.rows, same }; await db.meta.put({ key: 'ultimaProva', value: t }); await refresh(); setTrial(t);
      setMsg({ bad: false, text: `Ripristino provato davvero: ${there.rows} righe integre, ${there.items.length} movimenti, patrimonio ${euro(there.total)}. ${same ? 'Tutto uguale ai dati di adesso.' : 'I dati di adesso sono diversi: dopo il backup hai cambiato qualcosa.'} I tuoi dati non sono stati toccati.` });
    } finally { m.close(); }
  });
  const apply = () => run(async () => {
    if (!found) return;
    await restore(db, found);
    const i = await integrity(db);
    if (!i.intact) throw new Error('RIPRISTINO_INCOMPLETO');
    await db.meta.put({ key: 'ultimoRipristino', value: { at: new Date().toISOString(), rows: i.rows } });
    setFound(null); setText(''); setRpw(''); await refresh();
    setMsg({ bad: false, text: `Ripristino completato: ${i.rows} righe integre.` });
  });
  const clear = () => { if (confirm("Cancellare tutti i dati dell'app da questo iPhone?")) run(async () => { await wipe(db); await refresh(); setMsg({ bad: false, text: 'Dati cancellati.' }); }); };

  return (
    <>
      <h1>Backup</h1>
      <p className="lead">{hasData ? `${rows} righe tra movimenti e titoli, più saldi, categorie e scelte.` : 'Nessun dato archiviato.'}</p>
      {msg && <p role="status" className={msg.bad ? 'msg bad' : 'msg'}>{msg.text}</p>}
      <section className="card" id="stato-backup"><h2>La tua rete di sicurezza</h2><div className="row"><span>Ultimo backup</span><strong className={last && diffDays(last.at.slice(0, 10), today()) <= 30 ? '' : 'down'}>{last ? fmt(last.at) : 'mai'}</strong></div><div className="row"><span>Ultimo ripristino provato<small>{trial ? (trial.same ? 'dati identici' : 'riuscito, con dati diversi da quelli di allora') : 'un backup vale solo se si riapre'}</small></span><strong className={trial ? '' : 'down'}>{trial ? fmt(trial.at) : 'mai'}</strong></div></section>
      <section className="card"><h2>Crea</h2><p>Se perdi la password, il backup non si può recuperare.</p>
        <label className="field">Password, almeno 12 caratteri<input id="pw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
        <label className="field">Ripeti la password<input id="pw2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></label>
        <button disabled={busy || !hasData || !pw} onClick={create}>Crea backup cifrato</button>
        {ready && <button className="second" onClick={share}>Salva in File</button>}</section>
      <section className="card"><h2>Prova o ripristina</h2><p className="note">La prova riapre il backup in un archivio a parte e lo confronta: non tocca i tuoi dati.</p>
        <label className="file">{text ? 'File scelto, cambialo' : 'Scegli il backup'}<input type="file" id="backup-file" onChange={(e) => choose(e.currentTarget)} /></label>
        {text && !found && <><label className="field">Password del backup<input id="rpw" type="password" autoComplete="off" value={rpw} onChange={(e) => setRpw(e.target.value)} /></label><button disabled={busy || !rpw} onClick={check}>Controlla il backup</button></>}
        {found && <><p>Backup del {fmt(found.createdAt)}: {found.imports.length} file di movimenti, {found.snapshots?.length ?? 0} fotografie Fineco, {countRows(found)} righe.</p><button disabled={busy} onClick={attempt}>Prova il ripristino</button><p className="note">Il ripristino vero sostituisce {hasData ? 'tutti i dati attuali' : "l'archivio vuoto"}.</p><button className="second" disabled={busy} onClick={apply}>Sostituisci e ripristina</button><button className="plain" onClick={() => setFound(null)}>Annulla</button></>}</section>
      <CodeCard db={db} keeper={keeper} ready={!!trial && trial.same && Date.now() - Date.parse(trial.at) < 864e5 && Date.now() - Date.parse(trial.of) < 864e5 && trial.rows === data.rows} />
      <section className="card"><h2>Cancella</h2><p>Serve per provare il ripristino. Crea prima un backup.</p><button className="danger" disabled={busy || !hasData} onClick={clear}>Cancella tutti i dati</button></section>
    </>
  );
}
