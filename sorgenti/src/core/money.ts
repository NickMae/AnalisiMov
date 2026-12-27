/** "1.234,56", "1234,56", "-12.34" -> centesimi. Null se non e' chiaro: mai indovinare. */
export function parseCents(s: string): number | null {
  let t = s.replace(/[\s€]/g, '').replace(/[−–]/g, '-');
  if (/^[+-]?\d{1,3}(\.\d{3})*,\d{1,2}$/.test(t) || /^[+-]?\d+,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^[+-]?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  else if (!/^[+-]?\d+(\.\d{1,2})?$/.test(t)) return null;
  const m = /^([+-]?)(\d+)(?:\.(\d{1,2}))?$/.exec(t)!;
  const c = Number(m[2]) * 100 + Number((m[3] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(c) ? (m[1] === '-' && c ? -c : c) : null;
}
/** Numero nativo di Excel -> centesimi. Null se ha piu' di due decimali reali. */
export function numberToCents(v: string): number | null {
  const n = Number(v) * 100;
  if (v.trim() === '' || !Number.isFinite(n) || Math.abs(n - Math.round(n)) > 1e-4) return null;
  return Math.round(n) || 0;
}
const F = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always' } as unknown as Intl.NumberFormatOptions);
/** Senza centesimi: per stime e scenari, dove sarebbero finti. */
export const euro0 = (c: number) => euro(Math.round(c / 100) * 100).replace(/,00/, '');
export const euro = (cents: number) => F.format(cents / 100);
export const day = (iso: string) => iso.split('-').reverse().join('/');
export const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
