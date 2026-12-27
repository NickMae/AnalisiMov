import { useState } from 'react';
import { ics, NOTE } from '../core/tension';

/** Promemoria generico: nessun importo, titolo o banca. Se il telefono non apre l'evento, resta il testo da copiare. */
export function Remind({ date }: { date: string }) {
  const [msg, setMsg] = useState(''); const nice = date.split('-').reverse().join('/');
  const go = async () => {
    const f = new File([ics(date, new Date().toISOString())], 'promemoria.ics', { type: 'text/calendar' });
    if (navigator.canShare?.({ files: [f] })) try { await navigator.share({ files: [f] }); setMsg('Se il Calendario non compare tra le app, usa Copia.'); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); setMsg('Apri il file per aggiungerlo. Se non si apre, usa Copia.');
  };
  return <div className="remind"><div className="two"><button className="second" onClick={() => void go()}>Al Calendario</button><button className="second" onClick={async () => { try { await navigator.clipboard.writeText(`${NOTE}, ${nice}`); setMsg('Copiato: incollalo in un evento o in un promemoria.'); } catch { setMsg(`Scrivi tu: ${NOTE}, ${nice}`); } }}>Copia</button></div><p className="note" role="status">{msg || 'Nel promemoria c’è solo la data, nessun dato tuo.'}</p></div>;
}
