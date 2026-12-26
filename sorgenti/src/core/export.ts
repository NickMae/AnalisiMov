import type { Category, Item } from './categories';
import type { Row } from './invest';
/** Punto e virgola e virgola decimale: Excel italiano lo apre senza passaggi. Un testo che sembra una formula viene neutralizzato. */
const cell = (v: string | number | null) => { if (typeof v === 'number') return (v / 100).toFixed(2).replace('.', ','); const s = (v ?? '').replace(/\s+/g, ' '); return `"${(/^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`; };
export const toCsv = (head: string[], rows: (string | number | null)[][]) => '\ufeff' + [head.map(cell), ...rows.map((r) => r.map(cell))].map((r) => r.join(';')).join('\r\n');
export const movementsCsv = (items: Item[], cats: Category[]) => { const n = new Map(cats.map((c) => [c.id, c.name])); return toCsv(['Data', 'Descrizione', 'Dettagli', 'Categoria', 'Categoria banca', 'Importo', 'Conto', 'Contabilizzato', 'Nota'], [...items].sort((a, b) => b.date.localeCompare(a.date)).map((i) => [i.date, i.label, i.details, n.get(i.cat) ?? '', i.category, i.cents, i.account, i.booked ? 'SI' : 'NO', i.note ?? ''])); };
export const holdingsCsv = (rows: Row[]) => toCsv(['Titolo', 'Tipo', 'Classe', 'Quantità', 'Valore', 'Valore esatto', 'Guadagno', 'Peso %'], rows.map((r) => [r.name, r.type ?? '', r.cls, r.qty, r.value, r.exact ? 'SI' : 'NO', r.gain, r.w.toFixed(2).replace('.', ',')]));
