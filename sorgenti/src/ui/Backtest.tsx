import { useState } from 'react';
import { backtest, type Part, type Past } from '../core/backtest';
import { assetFor, CATALOG } from '../core/catalog';
import { monthName } from '../core/dates';
import { fxOf } from '../core/feed';
import { parseCents, today } from '../core/money';
import { Amt, pct, Seg, Switch, type View } from './kit';
import type { Mkt } from './Market';

/** "Prova nel passato": il portafoglio di oggi, o un solo fondo, messi alla prova sui prezzi veri. */
export function Backtest({ data, m, go }: View & { m: Mkt; go: (t: string) => void }) {
  const [start, setStart] = useState('10000'); const [mon, setMon] = useState('200'); const [span, setSpan] = useState<'5' | '10' | 'x'>('10'); const [reb, setReb] = useState(true); const [vs, setVs] = useState('mondo-em');
  const by = new Map(m.series.map((s) => [s.id, s])); const mine = data.holdings.rows.filter((r) => r.w > 0).map((r) => { const a = assetFor(r.name); return { r, s: a ? by.get(a.id) : undefined }; }); const known = mine.filter((x) => x.s && x.s.d.length >= 60); // Meno di un anno di prezzi: fuori, e la copertura lo dice.
  const cover = known.reduce((a, x) => a + x.r.w, 0); const group = new Map<string, Part>(); for (const x of known) { const k = x.s!.sym; const o = group.get(k); if (o) o.w += x.r.w; else group.set(k, { s: x.s!, w: x.r.w }); }
  const others = CATALOG.filter((a) => by.has(a.id) && a.syms.length && !a.news); if (!known.length || !m.series.length) return <section className="card" id="passato"><h2>Prova nel passato</h2><p>Con i prezzi attivi ti mostro come sarebbe andato il tuo portafoglio negli ultimi anni, crisi comprese.</p><button className="second" onClick={() => go('mercato')}>Attiva i prezzi</button></section>;
  const p = { start: parseCents(start) ?? 0, monthly: parseCents(mon) ?? 0, rebalance: reb, years: span === 'x' ? undefined : Number(span) }; const fx = fxOf(m.feed); const a = backtest([...group.values()], p, fx, today()); const alt = by.get(vs); const b = alt && a ? backtest([{ s: alt, w: 1 }], { ...p, years: Math.max(1, (a.pts.length - 1) / 12) }, fx, today()) : null; const usd = [...group.values(), ...(alt ? [{ s: alt }] : [])].some((x) => x.s.cur === 'USD');
  return <section className="card" id="passato"><h2>Prova nel passato</h2><p>Se negli anni scorsi avessi avuto i titoli di oggi, negli stessi pesi.</p>
    <div className="pair"><label className="field">Subito €<input id="bt-start" inputMode="decimal" value={start} onChange={(e) => setStart(e.target.value)} /></label><label className="field">Ogni mese €<input id="bt-mese" inputMode="decimal" value={mon} onChange={(e) => setMon(e.target.value)} /></label></div>
    <Seg label="Anni" value={span} onChange={setSpan} options={{ 5: '5 anni', 10: '10 anni', x: 'Tutto' }} /><Switch on={reb} label="Riporta ai pesi iniziali ogni anno" onChange={() => setReb(!reb)} />
    <label className="field">Confronta con<select id="bt-vs" value={vs} onChange={(e) => setVs(e.target.value)}>{others.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
    {!a ? <p className="msg bad">{p.start + p.monthly <= 0 ? 'Scrivi un importo.' : 'Per questi titoli non ho ancora abbastanza prezzi o cambi del dollaro. Riprova dopo il prossimo aggiornamento.'}</p> : <><div id="bt-esito"><small>A {monthName(a.to)} avresti</small><div className="big"><Amt c={a.end} /></div><small>avendo versato <Amt c={a.paid} /></small></div><Chart a={a} b={b} />
      <table className="cmp"><thead><tr><th /><td>I tuoi titoli</td>{b && <td>{CATALOG.find((x) => x.id === vs)?.name}</td>}</tr></thead><tbody>
        {([['Valore finale', (x) => <Amt c={x.end} />], ['In media all’anno', (x) => pct(x.rate * 100)], ['Discesa peggiore', (x) => <>{pct(-x.drop * 100, 0)}<small>{monthName(x.dropTo, false)} {x.dropTo.slice(0, 4)}</small></>], ['Tempo per recuperare', (x) => (x.drop < 0.001 ? '–' : x.back === null ? 'non ancora' : `${x.back} mesi`)], ['Anno migliore', (x) => best(x, 1)], ['Anno peggiore', (x) => best(x, -1)]] as [string, (x: Past) => React.ReactNode][]).map(([n, f]) => <tr key={n}><th>{n}</th><td>{f(a)}</td>{b && <td>{f(b)}</td>}</tr>)}</tbody></table>
      <p className="note">Da {monthName(a.from)} a {monthName(a.to)}, dividendi reinvestiti, senza tasse e commissioni.{usd ? ' Per i fondi europei senza storico uso un fondo simile americano, convertito in euro.' : ''}{cover < 99 ? ` Copre il ${pct(cover, 0)} dei tuoi titoli: degli altri non ho abbastanza prezzi.` : ''}{p.years && a.pts.length < p.years * 12 ? ` Più indietro non ho prezzi o cambi per ${a.short}.` : ''}</p><p className="note">Attenzione: i titoli che hai oggi li hai scelti anche perché sono andati bene. Il passato li fa sembrare migliori di quanto saranno.</p></>}</section>;
}
const best = (x: Past, k: 1 | -1) => { const y = [...x.years].sort((a, b) => k * (b.r - a.r))[0]; return y ? <>{pct(y.r * 100, 0)}<small>{y.y}</small></> : '–'; };
function Chart({ a, b }: { a: Past; b: Past | null }) {
  const hi = Math.max(1, ...a.pts.map((x) => x.v), ...a.put.map((x) => x.v), ...(b?.pts.map((x) => x.v) ?? [])); const path = (l: { v: number }[]) => l.map((x, i) => `${i ? 'L' : 'M'}${((i / (l.length - 1)) * 340 + 5).toFixed(1)} ${(134 - (x.v / hi) * 124).toFixed(1)}`).join('');
  return <figure className="chart bt"><div className="legend"><span className="k1">I tuoi titoli</span>{b && <span className="k2">Confronto</span>}<span className="k3">Versato</span></div><svg viewBox="0 0 350 140" role="img" aria-label="Valore nel tempo rispetto al versato"><path className="put" d={path(a.put)} />{b && <path className="alt" d={path(b.pts)} />}<path className="line" d={path(a.pts)} /></svg><div className="axis"><span>{a.from.slice(0, 4)}</span><span>{a.to.slice(0, 4)}</span></div></figure>;
}
