import { unit, watchHits, type Watch } from '../core/alerts';
import { assetFor } from '../core/catalog';
import { byClass, type Row } from '../core/invest';
import { risk } from '../core/risk';
import type { Series } from '../core/market';
import { day, euro, parseCents } from '../core/money';
import { saveSetting } from '../core/store';
import { treemap } from '../core/treemap';
import { useState } from 'react';
import { addDays } from '../core/dates';
import { scenOf } from './WhatIf';
import { Amt, pct, Seg, type View } from './kit';
import type { Data } from './useData';

export const watchOf = (d: Data) => (d.settings.get('avvisi') as Record<string, Watch> | undefined) ?? {};
export const hitsNow = (d: Data) => watchHits(d.holdings.rows, watchOf(d));
const rate = (r: Row) => (r.value !== null && r.value - r.gain > 0 ? (r.gain / (r.value - r.gain)) * 100 : 0);
/** Verde se guadagna, rosso se perde: piu' scuro, piu' forte. Il segno e' sempre scritto, quindi il colore non e' l'unica informazione. */
const tone = (p: number) => (p >= 20 ? '#0B5B45' : p >= 8 ? '#12745A' : p >= 0 ? '#3A7F69' : p > -8 ? '#A65A4B' : p > -20 ? '#9A3B28' : '#7A2314');
export function PortMap({ rows, open }: { rows: Row[]; open: (r: Row) => void }) {
  const l = rows.filter((r) => r.value); if (l.length < 2) return null; const W = 340, H = Math.min(330, 190 + l.length * 10); const cells = treemap(l.map((r) => ({ v: r.value!, of: r })), W, H);
  return <section className="card" id="mappa"><h2>Mappa dei titoli</h2><p className="note">Più è grande, più ci hai messo. Verde guadagna, rosso perde.</p><div className="tree" style={{ aspectRatio: `${W} / ${H}` }}>{cells.map((c) => { const p = rate(c.of); const big = c.w > 62 && c.h > 40; return <button key={c.of.name} style={{ left: `${(c.x / W) * 100}%`, top: `${(c.y / H) * 100}%`, width: `${(c.w / W) * 100}%`, height: `${(c.h / H) * 100}%`, background: tone(p) }} aria-label={`${c.of.name}: ${pct(c.of.w)} dei titoli, ${p >= 0 ? '+' : ''}${pct(p)}`} onClick={() => open(c.of)}>{big && <span className="n" style={{ WebkitLineClamp: Math.max(1, Math.floor((c.h - 26) / 16)) }}>{c.of.name}</span>}{c.w > 40 && c.h > 20 && <b>{p >= 0 ? '+' : ''}{pct(p, Math.abs(p) < 10 ? 1 : 0)}</b>}</button>; })}</div></section>;
}
const LEVEL = ['molto prudente', 'prudente', 'moderato', 'medio', 'vivace', 'alto', 'molto alto'];
export function RiskCard({ data }: { data: Data }) {
  const r = risk(byClass(data.holdings.rows, data.holdings.other), scenOf(data).severo as Record<string, number>); if (!r) return null;
  return <section className="card" id="rischio"><h2>Quanto è rischioso</h2><div className="lvl" role="img" aria-label={`Livello ${r.level} su 7`}>{LEVEL.map((x, i) => <span key={x} className={i + 1 === r.level ? 'on' : ''} style={{ background: ['#2A9D7C', '#4FA765', '#8FA93C', '#C9A227', '#D9822B', '#C75B26', '#A33117'][i] }}>{i + 1}</span>)}</div><p>Livello {r.level} su 7, <strong>{LEVEL[r.level - 1]}</strong>. In una crisi forte potresti vedere <strong><Amt c={-r.cents} /></strong> ({pct(-r.pct, 0)}), prima di un eventuale recupero.</p><p className="note">È una stima da cadute tipiche di ogni classe di titoli, non il peggio possibile.</p></section>;
}
/** Andamento del prezzo di un titolo: solo se i prezzi sono attivi. Per i titoli seguiti con un sostituto lo dice. */
export function PriceChart({ name, series }: { name: string; series: Series[] }) {
  const [k, setK] = useState<'m' | 'a' | 't'>('a'); const a = assetFor(name); const s = a && series.find((x) => x.id === a.id); if (!s || s.d.length < 10) return null;
  const from = addDays(s.d.at(-1)!, { m: -183, a: -365, t: -1830 }[k]); const p = s.d.map((d, i) => ({ d, v: s.c[i] })).filter((x) => x.d >= from); if (p.length < 2) return null; const lo = Math.min(...p.map((x) => x.v)), hi = Math.max(...p.map((x) => x.v)); const X = (i: number) => (i / (p.length - 1)) * 340 + 5, Y = (v: number) => 104 - ((v - lo) / (hi - lo || 1)) * 92; const ch = (p.at(-1)!.v / p[0].v - 1) * 100; const f = (v: number) => v.toLocaleString('it-IT', { style: 'currency', currency: s.cur });
  return <div className="stack" id="prezzo"><h3>Andamento del prezzo</h3><Seg label="Periodo" value={k} onChange={setK} options={{ m: '6 mesi', a: '1 anno', t: '5 anni' }} /><figure className="chart"><svg viewBox="0 0 350 110" role="img" aria-label={`Prezzo da ${f(p[0].v)} a ${f(p.at(-1)!.v)}`}><path className="line" d={p.map((x, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(x.v).toFixed(1)}`).join('')} /><circle className="dot" cx={X(p.length - 1)} cy={Y(p.at(-1)!.v)} r="4" /></svg></figure>
    <div className="row"><span>Variazione</span><strong className={ch < 0 ? 'down' : 'up'}>{ch >= 0 ? '+' : ''}{pct(ch)}</strong></div><div className="row"><span>Minimo e massimo</span><strong>{f(lo)} – {f(hi)}</strong></div><p className="note">Prezzi settimanali di {s.sym}{s.same ? '' : ', un fondo simile quotato in America'}, senza dividendi persi. Ultimo: {day(s.lastDate)}.</p></div>;
}
export function WatchBox({ db, data, refresh, r }: View & { r: Row }) {
  const cur = watchOf(data)[r.name] ?? {}; const t = (c?: number) => (c ? (c / 100).toFixed(2).replace('.', ',') : ''); const [lo, setLo] = useState(t(cur.lo)); const [hi, setHi] = useState(t(cur.hi)); const p = unit(r); if (!p) return null; const num = (s: string) => (s.trim() ? parseCents(s) : 0); const a = num(lo), b = num(hi); const bad = a === null || b === null || (a > 0 && b > 0 && a >= b); const same = lo === t(cur.lo) && hi === t(cur.hi);
  return <details open={!!(cur.lo || cur.hi)}><summary>Avvisami a un certo prezzo</summary><p className="note">Oggi una quota vale circa <Amt c={Math.round(p)} />. Controllo ogni volta che aggiorni i titoli e te lo dico in Home.</p><div className="pair"><label className="field">Se scende a €<input id="av-lo" inputMode="decimal" value={lo} onChange={(e) => setLo(e.target.value)} /></label><label className="field">Se sale a €<input id="av-hi" inputMode="decimal" value={hi} onChange={(e) => setHi(e.target.value)} /></label></div>{bad && <p className="msg bad">Il primo prezzo deve essere più basso del secondo.</p>}<button className="second" disabled={bad || same} onClick={async () => { const w = { ...watchOf(data) }; if (a || b) w[r.name] = { ...(a ? { lo: a } : {}), ...(b ? { hi: b } : {}) }; else delete w[r.name]; await saveSetting(db, 'avvisi', w); await refresh(); }}>Salva l'avviso</button></details>;
}
export const watchText = (h: ReturnType<typeof hitsNow>[number]) => `${h.r.name} è ${h.side === 'sotto' ? 'sceso' : 'salito'} a ${euro(Math.round(h.price))}`;
