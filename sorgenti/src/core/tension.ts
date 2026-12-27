import type { Recurring } from './analysis';
import type { FlowOut, Line } from './cashflow';
import { addDays, addMonths, diffDays, monthEnd, sum } from './dates';
import { instalments, status, type Pac } from './pac';

export interface Tension { date: string; min: number; miss: number; kind: 'scoperto' | 'soglia'; causes: { label: string; cents: number }[] }
/** Il primo giorno sotto la soglia e cosa lo provoca: le uscite piu' grandi nei dieci giorni prima. */
export function tensions(f: FlowOut, floor: number): Tension[] {
  if (f.trust === 'insufficiente') return []; const lines = f.months.flatMap((m) => m.lines); const out: Tension[] = [];
  for (const m of f.months) { const kind = m.alert === 'scoperto' ? 'scoperto' : m.alert === 'soglia' ? 'soglia' : null; if (!kind) continue; const lim = kind === 'scoperto' ? 0 : floor; const day = f.path.find((p) => p.d.startsWith(m.ym) && p.v < lim)?.d ?? m.minDate; out.push({ date: day, min: m.min, miss: kind === 'scoperto' ? m.short : floor - m.min, kind, causes: big(lines, day) }); }
  return out;
}
const big = (l: Line[], d: string) => l.filter((x) => x.cents < 0 && x.date <= d && x.date > addDays(d, -10)).sort((a, b) => a.cents - b.cents).slice(0, 2).map((x) => ({ label: x.label, cents: x.cents }));
export interface Shift { pac: Pac; day: number; from: number; to: number }
/** Il giorno del mese che alza di piu' il punto minimo del conto, per ogni PAC mensile. Si propone solo se la differenza conta. */
export function bestDay(path: { d: string; v: number }[], pacs: Pac[], now: string): Shift[] {
  if (path.length < 40) return []; const end = path.at(-1)!.d, start = path[0].d; const low = (p: { v: number }[]) => Math.min(...p.map((x) => x.v)); const base = low(path); const lastFull = end === monthEnd(end.slice(0, 7)) ? end : monthEnd(addMonths(end.slice(0, 7), -1));
  return pacs.filter((p) => p.every === 1 && status(p, now).live).flatMap((p) => {
    const old = instalments(p, start, end); if (old.length < 2) return []; const cost = old[0].cents + p.fee; const nowDay = Number(old[0].date.slice(8)); let best = { day: nowDay, v: base };
    for (let day = 1; day <= 28; day++) { if (day === nowDay) continue; const dd = String(day).padStart(2, '0'); const fresh = old.map((o) => o.date.slice(0, 8) + dd).filter((d) => d >= start && d <= lastFull); let k = 0; const v = Math.min(...path.map((x) => { k = x.v + cost * old.filter((o) => o.date <= x.d).length - cost * fresh.filter((d) => d <= x.d).length; return k; })); if (v > best.v + 1) best = { day, v }; }
    return best.day !== nowDay && best.v - base >= Math.max(5000, 0.25 * cost) ? [{ pac: p, day: best.day, from: base, to: best.v }] : [];
  }).sort((a, b) => b.to - b.from - (a.to - a.from));
}
export interface Renewal { r: Recurring; date: string; by: string; days: number }
/** Rinnovi annuali vicini. `by`: trenta giorni prima, il preavviso piu' comune; quello vero e' nel contratto. */
export const renewals = (rec: Recurring[], now: string, ahead = 60): Renewal[] => rec.filter((r) => r.cents < 0 && r.cadence === 'annuale' && r.active && r.next >= now && diffDays(now, r.next) <= ahead).map((r) => ({ r, date: r.next, by: addDays(r.next, -30) < now ? now : addDays(r.next, -30), days: diffDays(now, r.next) })).sort((a, b) => a.date.localeCompare(b.date));
/** Promemoria per il Calendario: testo generico, nessun importo, titolo o banca. */
export function ics(date: string, stamp: string): string {
  const d = date.replace(/-/g, ''), n = addDays(date, 1).replace(/-/g, ''); return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Promemoria//IT', 'BEGIN:VEVENT', `UID:${stamp.replace(/\D/g, '')}-${d}@promemoria`, `DTSTAMP:${stamp.replace(/[-:]/g, '').replace(/\.\d+/, '')}`, `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${n}`, `SUMMARY:${NOTE}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${NOTE}`, 'TRIGGER:PT9H', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
}
export const NOTE = 'Promemoria personale'; export const total = (l: { cents: number }[]) => sum(l.map((x) => x.cents));
