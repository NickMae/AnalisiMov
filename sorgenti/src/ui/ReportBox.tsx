import { useState } from 'react';
export function ReportBox({ text, note }: { text: string; note: string }) {
  const [msg, setMsg] = useState('');
  const copy = async () => { try { await navigator.clipboard.writeText(text); setMsg('Copiato'); } catch { setMsg('Copia non riuscita: tieni premuto sul testo e scegli Copia'); } };
  return <section className="card"><p>{note} Controllalo prima di condividerlo.</p><pre tabIndex={0}>{text}</pre><button className="second" onClick={copy}>Copia il testo</button><p role="status">{msg}</p></section>;
}
