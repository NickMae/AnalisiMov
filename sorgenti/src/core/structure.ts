import { colName, type Cell, type Sheet } from './xlsx';

/** Descrive la forma di un valore senza rivelarlo. */
export function shape(cell: Cell): string {
  const v = cell.v;
  if (cell.t === 'd') return v.includes('.') ? 'DATA-ORA nativa' : 'DATA nativa';
  if (cell.t === 'b') return 'VERO/FALSO';
  if (cell.t === 'e') return 'ERRORE Excel';
  if (cell.t === 'n') return `NUMERO nativo${v.startsWith('-') ? ' negativo' : ''}, ${/e/i.test(v) ? 'notazione scientifica' : `${v.split('.')[1]?.length ?? 0} decimali`}`;
  const s = v.trim();
  if (/^[A-Z]{1,3}$/.test(s)) return `"${s}"`;
  if (/^\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}$/.test(s)) return 'DATA testo ' + s.replace(/\d/g, '9');
  if (/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(s)) return 'ISIN';
  const amount = /^([+-]?)\s*(?:€\s*)?(\d{1,3}(?:[.,' ]\d{3})+|\d+)(?:([.,])(\d+))?\s*(€|EUR|%)?\s*([+-]?)$/.exec(s);
  if (amount) {
    const thousands = /[.,' ]/.exec(amount[2])?.[0];
    return `NUMERO testo${amount[1] ? `, segno ${amount[1]} davanti` : ''}${amount[6] ? `, segno ${amount[6]} dopo` : ''}, migliaia ${thousands ? `"${thousands}"` : 'senza separatore'}, ${amount[3] ? `decimali "${amount[3]}" x${amount[4].length}` : 'senza decimali'}${amount[5] ? `, simbolo ${amount[5]}` : ''}`;
  }
  return 'TESTO';
}

/** Riga piu' probabile per le intestazioni: quella con piu' celle di testo. Solo un suggerimento. */
export function guessHeader(sheet: Sheet): number {
  let best = { row: sheet.rows[0]?.row ?? 1, n: 0 };
  for (const r of sheet.rows.slice(0, 40)) {
    const n = r.cells.filter((c) => c.t === 's' && shape(c) === 'TESTO').length;
    if (n > best.n) best = { row: r.row, n };
  }
  return best.row;
}

/** Referto da condividere: intestazioni in chiaro, contenuti mai. */
export function structureReport(slot: string, sheet: Sheet, sheetCount: number, headerRow: number): string {
  const header = sheet.rows.find((r) => r.row === headerRow);
  const before = sheet.rows.filter((r) => r.row < headerRow);
  const data = sheet.rows.filter((r) => r.row > headerRow);
  const cols = new Map<number, Map<string, number>>();
  for (const r of data) for (const c of r.cells) {
    const m = cols.get(c.c) ?? new Map<string, number>();
    const k = shape(c);
    m.set(k, (m.get(k) ?? 0) + 1);
    cols.set(c.c, m);
  }
  const width = Math.max(-1, ...cols.keys(), ...(header?.cells.map((c) => c.c) ?? []));
  const out = [`FONTE: ${slot}`, `Fogli nel file: ${sheetCount}`, `Righe con dati: ${sheet.rows.length}`, `Riga intestazioni: ${headerRow}`,
    `Righe prima delle intestazioni: ${before.length}${before.length ? ' (contenuto nascosto; celle: ' + before.map((r) => `${r.row}=${r.cells.length}`).join(', ') + ')' : ''}`, '', 'COLONNE'];
  for (let i = 0; i <= width; i++) {
    const h = header?.cells.find((c) => c.c === i)?.v.replace(/\s+/g, ' ').trim();
    const kinds = [...(cols.get(i) ?? [])].sort((a, b) => b[1] - a[1]);
    if (!h && !kinds.length) continue;
    const filled = kinds.reduce((a, k) => a + k[1], 0);
    out.push(`${colName(i)} | ${h ?? '(senza nome)'} | piene ${filled}/${data.length} | ${kinds.slice(0, 8).map(([k, n]) => `${k} (${n})`).join('; ') || 'vuota'}`);
  }
  const tail = data.slice(-3).map((r) => `riga ${r.row}: ${r.cells.map((c) => colName(c.c)).join(',')}`);
  if (tail.length) out.push('', 'ULTIME RIGHE (solo colonne piene)', ...tail);
  return out.join('\n');
}
