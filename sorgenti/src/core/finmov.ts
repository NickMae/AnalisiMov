import type { ImportRec, RawRow } from './db';
import { diffDays, sum } from './dates';
import type { Row } from './invest';
import { numberToCents } from './money';
import { serialToISO } from './xlsx';

/** Struttura verificata su "Movimenti" di Fineco, dicembre 2026. Solo storico: non alimenta saldi, spese o patrimonio. */
const COLS = { date: 'data_operazione', value: 'data_valuta', plus: 'entrate', minus: 'uscite', title: 'descrizione', full: 'descrizione_completa', state: 'stato' } as const;
type Col = keyof typeof COLS;
export type FinKind = 'acquisto' | 'vendita' | 'dividendo' | 'ritenuta' | 'pensione' | 'costo' | 'altro';
export interface FinMove { key: string; account: string; date: string; value: string; cents: number; title: string; full: string; booked: boolean; kind: FinKind; name: string | null; qty: number }
export interface FinParsed { moves: Omit<FinMove, 'key' | 'account'>[]; problems: { row: number; why: string }[]; from: string | null; to: string | null; number: string | null; balance: string | null }

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
const it = (s: string) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s.trim()); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };
const num = (s: string) => Number(s.replace(/\./g, '').replace(',', '.'));
const headerOf = (rows: RawRow[]) => { for (const r of rows.slice(0, 60)) { const map = {} as Record<Col, number>; for (const k of Object.keys(COLS) as Col[]) { const c = r.cells.find((x) => x.t === 's' && norm(x.v).toLowerCase() === COLS[k]); if (c) map[k] = c.c; } if (Object.keys(map).length === Object.keys(COLS).length) return { row: r.row, map }; } return null; };
export const isFinecoFile = (rows: RawRow[]) => headerOf([...rows].sort((a, b) => a.row - b.row)) !== null;

/** Tipo di operazione, titolo e quantita' dal testo della banca. */
export function kindOf(title: string, full: string, cents: number): { kind: FinKind; name: string | null; qty: number; bad?: boolean } {
  const kind: FinKind = /ritenuta|^riten|^rit\.div/i.test(title) ? 'ritenuta' : /dividend|cedol|^div\.su/i.test(title) ? 'dividendo' : /fondo pensione/i.test(title) ? 'pensione' : /canone|bollo|commission/i.test(title) ? 'costo' : 'altro';
  if (/^compravendita titoli/i.test(title)) { const m = /^Compravendita Titoli (.+?) Qta\/Val\.nom\. ([\d.]+(?:,\d+)?)$/i.exec(full); return m && num(m[2]) > 0 ? { kind: cents < 0 ? 'acquisto' : 'vendita', name: m[1], qty: num(m[2]) } : { kind, name: null, qty: 0, bad: true }; }
  if (kind === 'dividendo' || kind === 'ritenuta') { const m = /^(?:Rit\.)?div\.su ([\d.]+(?:,\d+)?) (.+)$/i.exec(full); if (m) return { kind, name: m[2], qty: num(m[1]) }; }
  return { kind, name: null, qty: 0 };
}
export function parseFinecoMoves(raw: RawRow[], date1904 = false): FinParsed {
  const rows = [...raw].sort((a, b) => a.row - b.row); const h = headerOf(rows); if (!h) throw new Error('FINECO_COLONNE');
  const top = rows.filter((r) => r.row < h.row).flatMap((r) => r.cells.map((c) => norm(c.v))); const find = (re: RegExp) => top.map((t) => re.exec(t)).find(Boolean) ?? null;
  const p = find(/^Periodo Dal: (\S+) Al: (\S+)/i); const out: FinParsed = { moves: [], problems: [], from: p ? it(p[1]) : null, to: p ? it(p[2]) : null, number: find(/^Conto Corrente: (\d+)$/i)?.[1] ?? null, balance: find(/^Saldo Finale: (-?[\d.]+,\d{2})$/i)?.[1] ?? null };
  for (const r of rows.filter((x) => x.row > h.row)) {
    const cell = (k: Col) => r.cells.find((c) => c.c === h.map[k]); const text = (k: Col) => norm(cell(k)?.v ?? ''); const why: string[] = [];
    const dt = (k: Col) => { const c = cell(k); const d = c?.t === 'd' ? serialToISO(c.v, date1904) : it(c?.v ?? ''); return d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null; };
    const date = dt('date'), value = dt('value'); if (!date) why.push('data');
    const a = cell('plus'), b = cell('minus'); const one = a && !b ? a : b && !a ? b : null; const n = one?.t === 'n' ? numberToCents(one.v) : null;
    const cents = n === null ? null : one === a ? n : -Math.abs(n); if (cents === null || (one === a && cents < 0)) why.push('importo');
    const title = text('title'), full = text('full'); const state = text('state'); if (!title && !full) why.push('descrizione'); if (!state) why.push('stato');
    const k = kindOf(title, full, cents ?? 0); const { kind, name, qty } = k; if (k.bad) why.push('titolo o quantità');
    if (why.length) { out.problems.push({ row: r.row, why: why.join(', ') }); continue; }
    out.moves.push({ date: date!, value: value ?? date!, cents: cents!, title, full, booked: /^contabilizzato$/i.test(state), kind, name, qty });
  }
  return out;
}
export interface FinImport extends ImportRec { from: string | null; to: string | null; number: string | null; read: number; problems: number; failed: boolean }
/** Unisce i file di un conto: una riga presente in due periodi sovrapposti conta una volta, due righe uguali nello stesso file restano due. */
export function mergeMoves(files: { account: string; parsed: FinParsed }[]): FinMove[] {
  const out = new Map<string, FinMove>();
  for (const f of files) { const seen = new Map<string, number>(); for (const m of f.parsed.moves) { const base = [f.account, m.date, m.cents, m.full].join('|'); const n = (seen.get(base) ?? 0) + 1; seen.set(base, n); const key = `${base}|${n}`; const old = out.get(key); if (!old || (!old.booked && m.booked)) out.set(key, { ...m, key, account: f.account }); } }
  return [...out.values()].sort((a, b) => b.date.localeCompare(a.date) || a.key.localeCompare(b.key));
}

const flat = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
/** Prezzo pagato per quota nell'acquisto piu' recente, come addebitato sul conto. */
export const lastPrice = (l: FinMove[]) => { const b = l.filter((m) => m.kind === 'acquisto' && m.qty > 0).sort((x, y) => y.date.localeCompare(x.date))[0]; return b ? -b.cents / b.qty : null; };
/** Titolo in portafoglio corrispondente: nome identico, altrimenti una proposta da confermare in base a parole e prezzo. */
export function suggestTitle(name: string, moves: FinMove[], rows: Row[]): { name: string; sure: boolean } | null {
  const same = rows.find((r) => flat(r.name) === flat(name)); if (same) return { name: same.name, sure: true };
  const price = lastPrice(moves.filter((m) => m.name === name)); const words = flat(name).split(' ').filter((w) => w.length > 1 && w !== 'ETF');
  const s = rows.map((r) => { const q = num(r.qty); const unit = r.value && q ? r.value / q : null; const t = flat(r.name).split(' '); const near = price && unit ? Math.abs(price / unit - 1) < 0.2 : false; return { r, near, hits: words.filter((w) => t.some((x) => x.startsWith(w))).length }; }).filter((x) => x.near && x.hits > 0).sort((a, b) => b.hits - a.hits);
  return s.length && (s.length === 1 || s[0].hits > s[1].hits) ? { name: s[0].r.name, sure: false } : null;
}
export type Alias = Record<string, string>;
/** Nome in portafoglio: scelta dell'utente, oppure nome identico. '' significa "non collegare". */
export const linkOf = (name: string, alias: Alias, rows: Row[]): string | null => (name in alias ? alias[name] || null : rows.find((r) => flat(r.name) === flat(name))?.name ?? null);

/** Acquisti ripetuti ogni mese con la stessa quantita'. */
export function rhythm(buys: FinMove[]): { qty: number; first: string; last: string; count: number } | null {
  const by = new Map<number, FinMove[]>(); for (const b of buys) by.set(b.qty, [...(by.get(b.qty) ?? []), b]);
  for (const [qty, l] of [...by].sort((a, b) => b[1].length - a[1].length)) { const s = [...l].sort((a, b) => a.date.localeCompare(b.date)); const gaps = s.slice(1).map((x, i) => diffDays(s[i].date, x.date)); if (s.length >= 2 && gaps.every((g) => g >= 24 && g <= 38)) return { qty, first: s[0].date, last: s.at(-1)!.date, count: s.length }; }
  return null;
}
export function summary(l: FinMove[]) {
  const t = (...k: FinKind[]) => sum(l.filter((m) => k.includes(m.kind)).map((m) => m.cents));
  return { bought: -t('acquisto'), sold: t('vendita'), dividends: t('dividendo', 'ritenuta'), pension: -t('pensione'), costs: -t('costo') };
}
