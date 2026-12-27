import type { Row } from './invest';

/** Prezzi di una quota, in centesimi, sotto o sopra i quali l'utente vuole essere avvisato. */
export interface Watch { lo?: number; hi?: number }
export const unit = (r: Row): number | null => { const q = Number(r.qty.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return r.value !== null && q > 0 ? r.value / q : null; };
export interface Hit { r: Row; price: number; side: 'sotto' | 'sopra'; limit: number }
export const watchHits = (rows: Row[], w: Record<string, Watch>): Hit[] => rows.flatMap((r): Hit[] => { const x = w[r.name], p = x && unit(r); if (!x || !p) return []; return x.lo && p <= x.lo ? [{ r, price: p, side: 'sotto', limit: x.lo }] : x.hi && p >= x.hi ? [{ r, price: p, side: 'sopra', limit: x.hi }] : []; });
