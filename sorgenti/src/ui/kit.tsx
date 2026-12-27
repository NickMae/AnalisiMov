import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Category } from '../core/categories';
import type { ProvaDB } from '../core/db';
import type { Basis } from '../core/basis';
import type { Point } from '../core/history';
import { day, euro, euro0 } from '../core/money';
import type { Data } from './useData';

export interface View { db: ProvaDB; data: Data; refresh: () => Promise<void> }
/** Ogni importo passa da qui: con "Nascondi importi" viene sfocato. */
export const Amt = ({ c, sign }: { c: number; sign?: boolean }) => <span className="amt">{sign && c > 0 ? '+' : ''}{euro(c)}</span>;
/** Data dei dati, affidabilita' e cosa farebbe cambiare il consiglio: sempre in vista, mai in fondo a un menu. */
export const BasisLine = ({ b }: { b: Basis }) => <p className="basis" data-base><span>Dati del {day(b.date)}</span><span>Affidabilità {b.trust}</span><span>Cambia con: {b.flip.charAt(0).toLowerCase() + b.flip.slice(1)}</span></p>;
export const About = ({ c }: { c: number }) => <span className="amt">{euro0(c)}</span>;
/** Ricorda un risultato finche' i dati non cambiano: `load` crea un oggetto nuovo a ogni aggiornamento. */
export function once<K extends object, V>(f: (k: K) => V): (k: K) => V { const m = new WeakMap<K, V>(); return (k) => { if (!m.has(k)) m.set(k, f(k)); return m.get(k)!; }; }
export const pct = (n: number, d = 1) => n.toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d }) + '%';
export const Seg = <T extends string>({ value, options, onChange, label }: { value: T; options: Record<T, string>; onChange: (v: T) => void; label: string }) => <div className="seg" role="group" aria-label={label}>{(Object.keys(options) as T[]).map((k) => <button key={k} aria-pressed={k === value} onClick={() => onChange(k)}>{options[k]}</button>)}</div>;
export const Meter = ({ v, max, color, mark }: { v: number; max: number; color?: string; mark?: number }) => <svg className="meter" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true"><rect className="track" width="100" height="8" rx="1" /><rect width={max > 0 ? Math.max(0, Math.min(100, (v / max) * 100)) : 0} height="8" rx="1" fill={color ?? 'var(--acc)'} />{!!mark && <rect className="mark" x={Math.min(99, mark)} width="1" height="8" />}</svg>;
export function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return <dialog ref={ref} aria-label={title} onCancel={(e) => { e.preventDefault(); close(); }}><header><h2>{title}</h2><button className="plain" onClick={close}>Chiudi</button></header><div className="body">{children}</div></dialog>;
}
export function Line({ points, name, step }: { points: Point[]; name: string; step?: boolean }) {
  const [at, setAt] = useState<number | null>(null);
  if (points.length < 2) return null;
  const n = Math.ceil(points.length / 240); const p = points.filter((_, i) => i % n === 0 || i === points.length - 1);
  const v = p.map((x) => x.v); const lo = Math.min(...v), hi = Math.max(...v); const span = hi - lo || Math.abs(hi) || 1;
  const X = (i: number) => (i / (p.length - 1)) * 340 + 5, Y = (y: number) => 128 - ((y - lo) / span) * 112;
  const path = p.map((x, i) => (i ? (step ? `H${X(i).toFixed(1)}V${Y(x.v).toFixed(1)}` : `L${X(i).toFixed(1)} ${Y(x.v).toFixed(1)}`) : `M${X(0)} ${Y(x.v).toFixed(1)}`)).join('');
  const cur = p[at ?? p.length - 1]; const i = at ?? p.length - 1;
  const move = (e: React.PointerEvent<SVGSVGElement>) => { const r = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(p.length - 1, Math.round(((e.clientX - r.left) / r.width) * (p.length - 1))))); };
  return <figure className="chart"><figcaption><span>{day(cur.d)}</span><strong><Amt c={cur.v} /></strong></figcaption>
    <svg viewBox="0 0 350 140" role="img" aria-label={`${name}: da ${euro(p[0].v)} del ${day(p[0].d)} a ${euro(p.at(-1)!.v)} del ${day(p.at(-1)!.d)}`} onPointerDown={move} onPointerMove={move} onPointerLeave={() => setAt(null)} onPointerUp={() => setAt(null)}>
      <path className="area" d={`${path}V140H5Z`} /><path className="line" d={path} />{at !== null && <line className="cursor" x1={X(i)} x2={X(i)} y1="4" y2="140" />}<circle className="dot" cx={X(i)} cy={Y(cur.v)} r="5" /></svg>
    <div className="axis"><span>{day(p[0].d)}</span><span>min <Amt c={lo} />, max <Amt c={hi} /></span><span>{day(p.at(-1)!.d)}</span></div></figure>;
}
export interface Bar { label: string; a: number; b?: number; on?: boolean; dim?: boolean; pick?: () => void }
/** Barre per mese: `a` uscite, `b` entrate. */
export function Bars({ bars, legend }: { bars: Bar[]; legend?: [string, string] }) {
  const max = Math.max(1, ...bars.flatMap((b) => [b.a, b.b ?? 0]));
  return <div className="bars-box">{legend && <div className="legend"><span className="k1">{legend[0]}</span><span className="k2">{legend[1]}</span></div>}
    <div className="bars">{bars.map((b, i) => { const body = <><svg viewBox="0 0 24 100" preserveAspectRatio="none" aria-hidden="true">{b.b !== undefined && <rect className="in" x="1" width="10" y={100 - (Math.max(0, b.b) / max) * 100} height={(Math.max(0, b.b) / max) * 100} />}<rect className={b.dim ? 'out dim' : 'out'} x={b.b !== undefined ? 13 : 4} width={b.b !== undefined ? 10 : 16} y={100 - (Math.max(0, b.a) / max) * 100} height={(Math.max(0, b.a) / max) * 100} /></svg><span>{b.label}</span></>; return b.pick ? <button key={i} aria-pressed={!!b.on} aria-label={`${b.label}: ${euro(b.a)}`} onClick={b.pick}>{body}</button> : <div key={i} aria-label={`${b.label}: ${euro(b.a)}`}>{body}</div>; })}</div></div>;
}
export const Empty = ({ title, children }: { title: string; children: ReactNode }) => <section className="card empty"><h2>{title}</h2>{children}</section>;
export interface Slice { label: string; cents: number; color: string; note?: string; cat?: Category; pick?: () => void }
/** Grafico a torta con legenda: le quote si leggono anche senza distinguere i colori. */
export function Pie({ slices, title, center }: { slices: Slice[]; title: string; center?: ReactNode }) {
  const l = slices.filter((s) => s.cents > 0); const total = l.reduce((a, s) => a + s.cents, 0); const [on, setOn] = useState<number | null>(null); if (!total) return null; let at = 0; const C = 2 * Math.PI * 40; const cur = on === null ? null : l[on]; const share = (c: number) => { const p = (c / total) * 100; return p < 1 ? '<1%' : pct(p, 0); };
  return <div className="pie"><div className="pie-box"><svg viewBox="0 0 100 100" role="img" aria-label={`${title}: ${l.map((s) => `${s.label} ${share(s.cents)}`).join(', ')}`}>{l.map((s, i) => { const len = (s.cents / total) * C; const a = at; at += len; return <circle key={s.label + i} cx="50" cy="50" r="40" fill="none" stroke={s.color} strokeWidth={on === i ? 19 : 15} strokeDasharray={`${Math.max(0.5, len - (l.length > 1 ? 1.2 : 0))} ${C}`} strokeDashoffset={-a} transform="rotate(-90 50 50)" onClick={() => setOn(on === i ? null : i)} />; })}</svg><div className="pie-in">{cur ? <><strong>{share(cur.cents)}</strong><small>{cur.label}</small></> : center}</div></div>
    <div className="pie-list">{l.map((s, i) => <button className="mv" key={s.label + i} aria-pressed={on === i} onClick={() => (s.pick ? s.pick() : setOn(on === i ? null : i))}>{s.cat ? <CatIcon c={s.cat} /> : <i className="pin" style={{ background: s.color }} />}<span className="grow">{s.label}<small>{share(s.cents)}{s.note ? `, ${s.note}` : ''}</small></span><strong><Amt c={s.cents} /></strong></button>)}</div></div>;
}
export const Switch = ({ on, onChange, label, id }: { on: boolean; onChange: () => void; label: string; id?: string }) => <button className="switch" role="switch" id={id} aria-checked={on} onClick={onChange}><span>{label}</span><i aria-hidden="true" /></button>;
/** Riquadro colorato della Home: una cifra, una riga di spiegazione, un tocco per approfondire. */
export const Tile = ({ tone, label, value, note, go, id }: { tone: 'teal' | 'blue' | 'violet' | 'orange' | 'pink' | 'slate'; label: string; value: ReactNode; note?: ReactNode; go: () => void; id?: string }) => <button className={'tile t-' + tone} id={id} onClick={go}><span>{label}</span><strong>{value}</strong>{note && <small>{note}</small>}</button>;
const PATHS: Record<string, string> = { casa: 'M4 11l8-7 8 7v9H4zM10 20v-5h4v5', alimentari: 'M3 5h2l2.5 10h9.500L19 8H6M9 19h.01M16 19h.01', ristoranti: 'M7 3v18M4.500 3v5a2.500 2.500 0 0 0 5 0V3M17 21V3c-2.500 1.500-3 5-3 9h3', trasporti: 'M6 4h12v13H6zM6 11h12M8 17v3M16 17v3', auto: 'M4 17v-5l2-5h12l2 5v5zM4 12h16M7 17v2M17 17v2', salute: 'M12 5v14M5 12h14', shopping: 'M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2', famiglia: 'M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.500 20v-2a5.500 5.500 0 0 1 11 0v2M16 10a2.500 2.500 0 1 0 0-5M17 14a4 4 0 0 1 3.500 4v2', viaggi: 'M3 12.500L21 4l-7 17-3-7z', bollette: 'M13 3L6 14h5l-1 7 8-11h-6z', abbonamenti: 'M5 11a7 7 0 0 1 12.500-3.500L19 9M19 5v4h-4M19 13a7 7 0 0 1-12.500 3.500L5 15M5 19v-4h4', tempo: 'M12 4l2.400 5 5.600.8-4 3.900 1 5.500-5-2.700-5 2.700 1-5.500-4-3.900 5.600-.8z', tasse: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 9h6M9 13h6', altro: 'M6 12h.01M12 12h.01M18 12h.01', stipendio: 'M12 4v13M6 12l6 6 6-6', entrate: 'M12 4v13M6 12l6 6 6-6', interni: 'M4 9h15l-4-4M20 15H5l4 4', investimenti: 'M4 18l5-6 4 3 7-9M20 11V6h-5' };
/** Icona della categoria; per quelle create dall'utente, l'iniziale. */
export const CatIcon = ({ c }: { c?: Category }) => <i className="cicon" aria-hidden="true" style={{ background: c?.color ?? '#6E7F7A' }}>{c && PATHS[c.id] ? <svg viewBox="0 0 24 24"><path d={PATHS[c.id]} /></svg> : (c?.name ?? '?').charAt(0).toUpperCase()}</i>;
export const HUES = ['#0E7C66', '#2F6FDE', '#D9822B', '#7A5BD0', '#C2477A', '#2A9DB0', '#8A9A2B', '#B5561F', '#5D7FA3', '#A98B1F', '#8A4B8F', '#6E7F7A'];
