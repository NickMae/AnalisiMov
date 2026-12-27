import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ProvaDB } from '../core/db';
import type { Point } from '../core/history';
import { day, euro } from '../core/money';
import type { Data } from './useData';

export interface View { db: ProvaDB; data: Data; refresh: () => Promise<void> }
/** Ogni importo passa da qui: con "Nascondi importi" viene sfocato. */
export const Amt = ({ c, sign }: { c: number; sign?: boolean }) => <span className="amt">{sign && c > 0 ? '+' : ''}{euro(c)}</span>;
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
export interface Slice { label: string; cents: number; color: string; note?: string; pick?: () => void }
/** Grafico a torta con legenda: le quote si leggono anche senza distinguere i colori. */
export function Pie({ slices, title, center }: { slices: Slice[]; title: string; center?: ReactNode }) {
  const l = slices.filter((s) => s.cents > 0); const total = l.reduce((a, s) => a + s.cents, 0); const [on, setOn] = useState<number | null>(null); if (!total) return null; let at = 0; const C = 2 * Math.PI * 40; const cur = on === null ? null : l[on]; const share = (c: number) => { const p = (c / total) * 100; return p < 1 ? '<1%' : pct(p, 0); };
  return <div className="pie"><div className="pie-box"><svg viewBox="0 0 100 100" role="img" aria-label={`${title}: ${l.map((s) => `${s.label} ${share(s.cents)}`).join(', ')}`}>{l.map((s, i) => { const len = (s.cents / total) * C; const a = at; at += len; return <circle key={s.label + i} cx="50" cy="50" r="40" fill="none" stroke={s.color} strokeWidth={on === i ? 19 : 15} strokeDasharray={`${Math.max(0.5, len - (l.length > 1 ? 1.2 : 0))} ${C}`} strokeDashoffset={-a} transform="rotate(-90 50 50)" onClick={() => setOn(on === i ? null : i)} />; })}</svg><div className="pie-in">{cur ? <><strong>{share(cur.cents)}</strong><small>{cur.label}</small></> : center}</div></div>
    <div className="pie-list">{l.map((s, i) => <button className="mv" key={s.label + i} aria-pressed={on === i} onClick={() => (s.pick ? s.pick() : setOn(on === i ? null : i))}><i className="pin" style={{ background: s.color }} /><span className="grow">{s.label}<small>{share(s.cents)}{s.note ? `, ${s.note}` : ''}</small></span><strong><Amt c={s.cents} /></strong></button>)}</div></div>;
}
export const Switch = ({ on, onChange, label, id }: { on: boolean; onChange: () => void; label: string; id?: string }) => <button className="switch" role="switch" id={id} aria-checked={on} onClick={onChange}><span>{label}</span><i aria-hidden="true" /></button>;
/** Riquadro colorato della Home: una cifra, una riga di spiegazione, un tocco per approfondire. */
export const Tile = ({ tone, label, value, note, go, id }: { tone: 'teal' | 'blue' | 'violet' | 'orange' | 'pink' | 'slate'; label: string; value: ReactNode; note?: ReactNode; go: () => void; id?: string }) => <button className={'tile t-' + tone} id={id} onClick={go}><span>{label}</span><strong>{value}</strong>{note && <small>{note}</small>}</button>;
export const HUES = ['#0E7C66', '#2F6FDE', '#D9822B', '#7A5BD0', '#C2477A', '#2A9DB0', '#8A9A2B', '#B5561F', '#5D7FA3', '#A98B1F', '#8A4B8F', '#6E7F7A'];
