const D = 86400000;
export const addDays = (iso: string, n: number) => new Date(Date.parse(iso) + n * D).toISOString().slice(0, 10);
export const diffDays = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / D);
export const monthEnd = (ym: string) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
export const addMonths = (ym: string, n: number) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };
/** Stesso giorno n mesi dopo; se il mese e' piu' corto, l'ultimo giorno. */
export const sameDay = (iso: string, n: number) => { const ym = addMonths(iso.slice(0, 7), n); const last = monthEnd(ym); const d = `${ym}-${iso.slice(8)}`; return d > last ? last : d; };
export const monthName = (ym: string, long = true) => new Date(ym + '-15T12:00:00Z').toLocaleDateString('it-IT', long ? { month: 'long', year: 'numeric', timeZone: 'UTC' } : { month: 'short', timeZone: 'UTC' });
export const median = (x: number[]) => { if (!x.length) return 0; const s = [...x].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
export const sum = (x: number[]) => x.reduce((a, b) => a + b, 0);
