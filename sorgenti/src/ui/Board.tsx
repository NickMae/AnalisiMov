import type { ReactNode } from 'react';
import { inMonth, totals } from '../core/analysis';
import { reserve } from '../core/advice';
import { toBuy } from '../core/buy';
import { spendable } from '../core/cashflow';
import { monthName } from '../core/dates';
import type { Span } from '../core/ideas';
import { tenYears } from '../core/long';
import { today } from '../core/money';
import { nextOne } from '../core/pac';
import { flow3, Near } from './Forecast';
import { pct, type View } from './kit';
import type { Mkt } from './Market';
import { targetsOf } from './NextEuro';
import { result } from '../core/paper';
import { gamesOf } from './Paper';
import { pacsOf } from './Pacs';
import { shieldsOf } from './Shield';
import { adviceInput } from './Tips';
import { judge } from './Verdicts';

/** Il colore dice sempre la stessa cosa: verde a posto, giallo da guardare, rosso da correggere, bianco solo informazione. */
type Tone = 'ok' | 'look' | 'bad' | 'info'; const SAY: Record<Tone, string> = { ok: 'A posto', look: 'Da guardare', bad: 'Da correggere', info: '' };
const ICON: Record<Exclude<Tone, 'info'>, string> = { ok: 'M5 12.500l4.500 4.500L19 7.500', look: 'M12 6v7M12 17.500v.01', bad: 'M7 7l10 10M17 7L7 17' };
const Widget = ({ id, tone, q, a, note, go, wide }: { id: string; tone: Tone; q: string; a: ReactNode; note?: ReactNode; go: () => void; wide?: boolean }) => <button className={`wid w-${tone}${wide ? ' wide' : ''}`} id={'w-' + id} onClick={go}><span className="widq">{q}{tone !== 'info' && <svg viewBox="0 0 24 24" role="img" aria-label={SAY[tone]}><path d={ICON[tone]} /></svg>}</span><strong>{a}</strong>{note && <small>{note}</small>}</button>;
const round = (c: number) => <span className="amt">{Math.round(c / 100).toLocaleString('it-IT', { useGrouping: 'always' as never })} €</span>; const dm = (d: string) => `${Number(d.slice(8))} ${monthName(d.slice(0, 7), false).slice(0, 3)}`;
/** Una domanda per riquadro, con la risposta gia' scritta. Un tocco apre i dettagli. */
export function Board({ data, m, go, spend }: Pick<View, 'data'> & { m: Mkt; go: (t: string) => void; spend: () => void }) {
  const x = adviceInput(data); const r = x && reserve(x); const three = flow3(data); const plan = three?.f; const left = three?.x ? spendable(three.x, today()) : null; const close = plan && plan.trust !== 'insufficiente' ? plan.months.find((k) => k.ym === today().slice(0, 7)) : undefined;
  const ym = data.seen?.slice(0, 7); const t = ym ? totals(inMonth(data.items, ym), data.cats) : null; const f = data.folio; const cost = f ? f.value - f.gain : 0; const J = judge(data, m); const fix = J.filter((k) => ['vendi', 'riduci'].includes(k.v.word)).length, old = J.filter((k) => k.v.word === 'sospeso').length;
  const pac = pacsOf(data).map((p) => ({ p, n: nextOne(p, today()) })).filter((k) => k.n).sort((a, b) => a.n!.date.localeCompare(b.n!.date))[0]; const span = (data.settings.get('orizzonte') as Span | undefined) ?? 'lungo'; const b = toBuy(span, data.holdings.rows, targetsOf(data)); const wait = !!r?.known && r.liquid < r.cushion; const s = shieldsOf(data, m); const l = m.feed?.long;
  const buy = wait ? { a: 'Niente per ora', n: 'Prima completa la riserva' } : b.over ? { a: 'Niente di nuovo', n: 'Hai già più azioni mondiali di quante ne volevi' } : b.owned && b.what.length === 1 ? { a: 'Continua così', n: `Con ${b.owned.name}` } : { a: b.title, n: b.what.length > 1 ? 'Azioni, titoli di Stato, oro e liquidità' : `${b.what[0].pick.ticker.split(',')[0]}, ${pct(b.what[0].pick.ter, 2)} l’anno` };
  const game = gamesOf(data); const sign = (v: number) => (v > 0 ? '+' : '') + pct(v * 100, 1);
  return <div className="board" id="cruscotto">
    {left && <Widget id="spendo" tone={left.left < 0 ? 'bad' : 'ok'} q={left.left < 0 ? 'Oltre il solito' : 'Puoi spendere'} a={round(Math.abs(left.left))} note={left.left > 0 ? <>≈ {round(left.perDay)} al giorno</> : 'questo mese'} go={spend} />}
    {r?.known && <Widget id="riserva" tone={wait ? 'bad' : 'ok'} q="Riserva" a={wait ? <>−{round(r.cushion - r.liquid)}</> : 'Completa'} note={wait ? 'mancano' : `${(r.liquid / r.out).toFixed(0)} mesi di spese`} go={() => go('tenuta')} />}
    {close && <Widget id="fine" tone={close.end < 0 ? 'bad' : 'info'} q="A fine mese" a={<Near c={close.end} />} note="sul conto" go={() => go('simula')} />}
    {t && ym && <Widget id="uscite" tone="info" q={`Uscite ${monthName(ym).split(' ')[0]}`} a={round(t.out)} note={<>entrate {round(t.in)}</>} go={() => go('spese')} />}
    <Widget id="compra" wide tone={wait ? 'look' : 'info'} q="Cosa comprare" a={buy.a} note={buy.n} go={() => go('idee')} />
    {f && <Widget id="titoli" tone={fix || old ? 'look' : 'ok'} q="I tuoi titoli" a={fix ? `${fix} da rivedere` : old ? 'Dati vecchi' : 'A posto'} note={<>{f.gain > 0 ? '+' : ''}{round(f.gain)}{cost > 0 ? `, ${pct((f.gain / cost) * 100, 0)}` : ''}</>} go={() => go(old && !fix ? 'importa' : 'proposte')} />}
    {s && s.before > 0 && <Widget id="crollo" tone={s.before > 0.3 ? 'look' : 'info'} q="Calo peggiore" a={<>−{pct(s.before * 100, 0)}</>} note={s.after !== null && s.after < s.before - 0.005 ? `può ridursi a −${pct(s.after * 100, 0)}` : 'dei tuoi titoli'} go={() => go('idee')} />}
    {pac && <Widget id="pac" tone="info" q="Prossimo PAC" a={dm(pac.n!.date)} note={round(pac.n!.cents)} go={() => go('pac')} />}
    {l && <Widget id="mercato" tone="info" q="Azioni USA" a={l.rank > 0.8 ? 'Care' : l.rank < 0.2 ? 'Economiche' : 'Nella media'} note={`attese ≈ ${pct(tenYears(l).mid * 100, 0)} l’anno`} go={() => go('idee')} />}
    {(['btc', 'azioni'] as const).map((k) => { const r = game[k] && result(game[k]!); return r && <Widget key={k} id={'gara-' + k} tone="info" q={k === 'btc' ? 'Simulatore Bitcoin' : 'Simulatore azioni'} a={sign(r.candle)} note={`chi tiene ${sign(r.hold)}`} go={() => go('idee')} />; })}</div>;
}
