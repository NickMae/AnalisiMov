import { strFromU8, unzipSync } from 'fflate';

/** Valore originale di una cella: `v` e' il testo esatto nel file, mai convertito. */
export interface Cell { c: number; t: 'n' | 'd' | 's' | 'b' | 'e'; v: string }
export interface Row { row: number; cells: Cell[] }
export interface Sheet { name: string; rows: Row[] }
export interface Workbook { sheets: Sheet[]; date1904: boolean }
export type FileKind = 'xlsx' | 'xls' | 'html' | 'altro';

const MAX_FILE = 20 * 1024 * 1024;
const MAX_UNZIPPED = 150 * 1024 * 1024;

/** Riconosce il formato dal contenuto: l'estensione puo' mentire. */
export function detectKind(b: Uint8Array): FileKind {
  if (b[0] === 0x50 && b[1] === 0x4b) return 'xlsx';
  if (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0) return 'xls';
  const head = new TextDecoder().decode(b.subarray(0, 512)).trimStart().toLowerCase();
  if (head.startsWith('<')) return 'html';
  return 'altro';
}

export function readWorkbook(bytes: Uint8Array): Workbook {
  if (bytes.length > MAX_FILE) throw new Error('FILE_TROPPO_GRANDE');
  const kind = detectKind(bytes);
  if (kind !== 'xlsx') throw new Error('FORMATO_' + kind.toUpperCase());
  let total = 0;
  let zip: Record<string, Uint8Array>;
  try {
    zip = unzipSync(bytes, {
      filter: (f) => {
        if (!/^xl\/(workbook|sharedStrings|styles|worksheets\/|_rels\/workbook)/.test(f.name)) return false;
        total += f.originalSize;
        if (total > MAX_UNZIPPED) throw new Error('FILE_TROPPO_GRANDE');
        return true;
      },
    });
  } catch (e) {
    throw e instanceof Error && e.message === 'FILE_TROPPO_GRANDE' ? e : new Error('FILE_DANNEGGIATO');
  }
  const xml = (path: string) => {
    if (!zip[path]) return null;
    const doc = new DOMParser().parseFromString(strFromU8(zip[path]), 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('FILE_DANNEGGIATO');
    return doc;
  };
  const tags = (n: Document | Element, name: string) => [...n.getElementsByTagNameNS('*', name)];
  const wb = xml('xl/workbook.xml');
  if (!wb) throw new Error('NON_E_UN_EXCEL');

  const text = (n: Element) => tags(n, 't').filter((t) => t.parentElement?.localName !== 'rPh').map((t) => t.textContent ?? '').join('');
  const shared = tagsOf(xml('xl/sharedStrings.xml'), 'si').map(text);
  const styles = xml('xl/styles.xml');
  const formats = new Map(tagsOf(styles, 'numFmt').map((n) => [n.getAttribute('numFmtId'), n.getAttribute('formatCode') ?? '']));
  const xfs = styles ? tags(styles, 'cellXfs')[0] : undefined;
  const isDate = (xfs ? tags(xfs, 'xf') : []).map((x) => {
    const id = Number(x.getAttribute('numFmtId') ?? 0);
    const code = (formats.get(String(id)) ?? '').replace(/"[^"]*"|\[[^\]]*\]|\\./g, '');
    return (id >= 14 && id <= 22) || (id >= 45 && id <= 47) || /[dmyhs]/i.test(code);
  });
  const rels = new Map(tagsOf(xml('xl/_rels/workbook.xml.rels'), 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target') ?? '']));

  const sheets = tags(wb, 'sheet').map((s): Sheet => {
    const rid = [...s.attributes].find((a) => a.localName === 'id' && a.name.includes(':'))?.value ?? '';
    const target = rels.get(rid) ?? '';
    const doc = xml(target.startsWith('/') ? target.slice(1) : 'xl/' + target);
    let last = 0;
    const rows = tagsOf(doc, 'row').map((r): Row => {
      const row = Number(r.getAttribute('r') ?? last + 1);
      last = row;
      let col = -1;
      const cells: Cell[] = [];
      for (const c of tags(r, 'c')) {
        const ref = c.getAttribute('r');
        col = ref ? colIndex(ref) : col + 1;
        const t = c.getAttribute('t') ?? 'n';
        const v = tags(c, 'v')[0]?.textContent ?? '';
        if (t === 's') cells.push({ c: col, t: 's', v: shared[Number(v)] ?? '' });
        else if (t === 'inlineStr') cells.push({ c: col, t: 's', v: text(c) });
        else if (t === 'str') cells.push({ c: col, t: 's', v });
        else if (t === 'b') cells.push({ c: col, t: 'b', v });
        else if (t === 'e') cells.push({ c: col, t: 'e', v });
        else if (v !== '') cells.push({ c: col, t: t === 'd' || isDate[Number(c.getAttribute('s') ?? 0)] ? 'd' : 'n', v });
      }
      return { row, cells: cells.filter((x) => x.v !== '') };
    }).filter((r) => r.cells.length);
    return { name: s.getAttribute('name') ?? '', rows };
  });
  const d = tags(wb, 'workbookPr')[0]?.getAttribute('date1904');
  return { sheets, date1904: d === '1' || d === 'true' };

  function tagsOf(n: Document | null, name: string) { return n ? tags(n, name) : []; }
}

export function colIndex(ref: string): number {
  let n = 0;
  for (const ch of ref.replace(/\d+$/, '')) n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
}
export function colName(i: number): string {
  let s = '';
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}
/** Solo per mostrare la data: l'originale resta il numero seriale. */
export function serialToISO(v: string, date1904 = false): string {
  if (!/^-?\d+(\.\d+)?$/.test(v)) return v;
  const days = Math.floor(Number(v)) + (date1904 ? 1462 : 0);
  return new Date(Date.UTC(1899, 11, 30) + days * 86400000).toISOString().slice(0, 10);
}
