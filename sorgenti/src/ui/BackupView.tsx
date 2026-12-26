import { useState } from 'react';
import { countRows, createBackup, open, restore, type Payload } from '../core/backup';
import type { ProvaDB } from '../core/db';
import { fmt } from '../core/device';
import { message } from '../core/errors';
import { integrity, wipe } from '../core/store';

export function BackupView({ db, rows, hasData, refresh }: { db: ProvaDB; rows: number; hasData: boolean; refresh: () => Promise<void> }) {
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState(''); const [rpw, setRpw] = useState('');
  const [ready, setReady] = useState<File | null>(null);
  const [text, setText] = useState(''); const [found, setFound] = useState<Payload | null>(null);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ bad: boolean; text: string } | null>(null);
  const run = async (f: () => Promise<void>) => { setBusy(true); setMsg(null); try { await f(); } catch (e) { setMsg({ bad: true, text: message(e) }); } setBusy(false); };

  const create = () => run(async () => {
    if (pw !== pw2) { setMsg({ bad: true, text: 'Le due password non coincidono.' }); return; }
    const b = await createBackup(db, pw, __APP_VERSION__);
    await db.meta.put({ key: 'ultimoBackup', value: { at: b.createdAt, rows: b.rows } });
    setReady(new File([b.text], `finanze-prova-backup-${b.createdAt.slice(0, 16).replace(/[:T]/g, '-')}.json`, { type: 'application/json' }));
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
      <section className="card"><h2>Crea</h2><p>Se perdi la password, il backup non si può recuperare.</p>
        <label className="field">Password, almeno 12 caratteri<input id="pw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
        <label className="field">Ripeti la password<input id="pw2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></label>
        <button disabled={busy || !hasData || !pw} onClick={create}>Crea backup cifrato</button>
        {ready && <button className="second" onClick={share}>Salva in File</button>}</section>
      <section className="card"><h2>Ripristina</h2>
        <label className="file">{text ? 'File scelto, cambialo' : 'Scegli il backup'}<input type="file" id="backup-file" onChange={(e) => choose(e.currentTarget)} /></label>
        {text && !found && <><label className="field">Password del backup<input id="rpw" type="password" autoComplete="off" value={rpw} onChange={(e) => setRpw(e.target.value)} /></label><button disabled={busy || !rpw} onClick={check}>Controlla il backup</button></>}
        {found && <><p>Backup del {fmt(found.createdAt)}: {found.imports.length} file di movimenti, {found.snapshots?.length ?? 0} fotografie Fineco, {countRows(found)} righe. Sostituirà {hasData ? 'tutti i dati attuali' : "l'archivio vuoto"}.</p><button disabled={busy} onClick={apply}>Sostituisci e ripristina</button><button className="plain" onClick={() => setFound(null)}>Annulla</button></>}</section>
      <section className="card"><h2>Cancella</h2><p>Serve per provare il ripristino. Crea prima un backup.</p><button className="danger" disabled={busy || !hasData} onClick={clear}>Cancella tutti i dati</button></section>
    </>
  );
}
