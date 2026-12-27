import type { ImportRec, RawRow } from './db';
import { numberToCents } from './money';
import { serialToISO } from './xlsx';

/** Struttura verificata su "Lista Operazioni" di Intesa Sanpaolo, dicembre 2026. */
const COLS = { date: 'data', title: 'operazione', details: 'dettagli', account: 'conto o carta', booked: 'contabilizzazione', category: 'categoria', currency: 'valuta', amount: 'importo' } as const;
type Col = keyof typeof COLS;
export type Kind = 'salvadanaio' | 'commissione' | 'bonifico' | 'altro';
export interface Movement { key: string; importId: number; row: number; date: string; title: string; details: string; account: string; booked: boolean; category: string; currency: string; cents: number; kind: Kind; ident: string | null; disp: string | null }
export interface Parsed { movements: Movement[]; problems: { row: number; why: string }[]; from: string | null; to: string | null; declared: number | null }

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
const itDate = (s: string) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s.trim()); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };

/** Nell'Excel di una carta la colonna "Conto o carta" contiene un codice diverso per ogni movimento: il nome vero sta in alto, in "Conti e Carte". */
const CODE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function ownerOf(head: string | null): string { const l = [...(head ?? '').matchAll(/\bcarta\b[^,;]*?\d{4}(?:\s*\/\s*\d+)?/gi)].map((m) => norm(m[0])); return l.length === 1 ? l[0] : 'Carta non indicata'; }
export function parseIntesa(rows: RawRow[], imp: Pick<ImportRec, 'id' | 'sha256' | 'date1904'>): Parsed {
  const sorted = [...rows].sort((a, b) => a.row - b.row);
  let header: RawRow | undefined;
  let map = {} as Record<Col, number>;
  for (const r of sorted.slice(0, 60)) {
    const found = {} as Record<Col, number>;
    for (const k of Object.keys(COLS) as Col[]) { const c = r.cells.find((x) => x.t === 's' && norm(x.v).toLowerCase() === COLS[k]); if (c) found[k] = c.c; }
    if (Object.keys(found).length === Object.keys(COLS).length) { header = r; map = found; break; }
  }
  if (!header) throw new Error('INTESA_COLONNE');
  const top = sorted.filter((r) => r.row < header!.row);
  const after = (label: string) => { for (const r of top) { const i = r.cells.findIndex((c) => norm(c.v).toLowerCase().startsWith(label)); if (i >= 0) return r.cells[i + 1]?.v ?? null; } return null; };
  const n = after('i movimenti selezionati'); const owner = ownerOf(after('conti e carte'));
  const out: Parsed = { movements: [], problems: [], from: itDate(after('data inizio') ?? ''), to: itDate(after('data fine') ?? ''), declared: n !== null && /^\d+(\.0+)?$/.test(n) ? Number(n) : null };
  for (const r of sorted.filter((x) => x.row > header!.row)) {
    const cell = (k: Col) => r.cells.find((c) => c.c === map[k]);
    const text = (k: Col) => norm(cell(k)?.v ?? '');
    const why: string[] = [];
    const d = cell('date');
    const date = d?.t === 'd' ? serialToISO(d.v, imp.date1904) : itDate(d?.v ?? '');
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) why.push('data');
    const a = cell('amount');
    const cents = a?.t === 'n' ? numberToCents(a.v) : null;
    if (cents === null) why.push('importo');
    if (!['SI', 'NO'].includes(text('booked').toUpperCase())) why.push('contabilizzazione');
    if (text('currency') !== 'EUR') why.push('valuta diversa da EUR');
    if (!text('account')) why.push('conto');
    if (why.length) { out.problems.push({ row: r.row, why: why.join(', ') }); continue; }
    const title = text('title'), details = text('details');
    const disp = /(?<!\d)(\d{16})(?!\d)/.exec(details)?.[1] ?? null;
    const pos = /(\d{2}\/\d{6})\b.*COD\.\s*(\d+\/\d+)/i.exec(details);
    const kind: Kind = /accantonamento sul salvadanaio/i.test(details) ? 'salvadanaio' : /^commission/i.test(title) ? 'commissione' : /^bonifico/i.test(title) ? 'bonifico' : 'altro';
    out.movements.push({ key: `${imp.sha256.slice(0, 16)}:${r.row}`, importId: imp.id, row: r.row, date: date!, title, details, account: CODE.test(text('account')) ? owner : text('account'), booked: text('booked').toUpperCase() === 'SI', category: text('category'), currency: 'EUR', cents: cents!, kind, ident: pos ? `POS ${pos[1]} ${pos[2]}` : disp ? `DISP ${disp}` : null, disp });
  }
  return out;
}
/**
 * Le carte ricaricabili non si seguono: conta la ricarica che esce dal conto, non le spese fatte poi con la carta.
 * I pagamenti con la carta di debito sono gia' righe del conto e restano.
 */
export const isCard = (m: Pick<Movement, 'account'>) => /^carta\b/i.test(m.account);
