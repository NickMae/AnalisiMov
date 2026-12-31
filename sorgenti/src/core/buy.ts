import { assetFor } from './catalog';
import { PICKS, type Pick, type Span } from './ideas';
import type { Row } from './invest';

/** Su 100 periodi passati di questa durata, quanti sono finiti sopra l'inflazione, senza costi e tasse. La fonte cambia con la durata: vedi `from`. */
export interface Odd { years: number; won: number }
export interface Choice { pick: Pick; share: number }
export interface Buy { what: Choice[]; odds: Odd[]; owned: Row | null; over: boolean; from: string; title: string; why: string }
const by = (id: string) => PICKS.find((p) => p.id === id)!;
const PLAN: Record<Span, { what: [string, number][]; odds: Odd[]; from: string; why: string }> = {
  breve: { what: [['monetario', 100]], odds: [], from: '', why: 'Ti servono presto: qui conta ritrovarli, non farli crescere.' },
  medio: { what: [['mondo-em', 25], ['gov-eur', 25], ['oro', 25], ['monetario', 25]], odds: [{ years: 1, won: 77 }, { years: 3, won: 90 }, { years: 5, won: 99 }], from: 'Azioni, titoli di Stato, oro e liquidità americani, 1972-2026, prima di costi e tasse.', why: 'Quattro parti uguali che spesso si muovono in modo diverso: quando una perde, le altre possono compensare.' },
  lungo: { what: [['mondo-em', 100]], odds: [{ years: 1, won: 75 }, { years: 5, won: 83 }, { years: 10, won: 91 }, { years: 20, won: 98 }], from: 'Azioni di 16 paesi dal 1871 al 2020, prima di costi e tasse.', why: 'È la scelta che nella storia si è avvicinata di più alla certezza, se lasciata lì a lungo.' },
};
const WORLD = /all-?world|acwi|all country/i;
/** Regola fissa e uguale per tutti: dipende solo dalla durata. I titoli gia' tenuti servono per dire se continuare con quelli. `targets`: pesi scelti dall'utente. */
export function toBuy(span: Span, rows: Row[], targets: Record<string, number>): Buy {
  const p = PLAN[span]; const what = p.what.map(([id, share]) => ({ pick: by(id), share })); const world = span === 'breve' ? null : rows.filter((r) => WORLD.test(r.name) || ['mondo-em', 'mondo'].includes(assetFor(r.name)?.id ?? '')).sort((a, b) => (b.value ?? 0) - (a.value ?? 0))[0] ?? null;
  const goal = world ? targets[world.name] : undefined; const over = !!world && goal !== undefined && world.w > goal + 1;
  return { what, odds: p.odds, owned: world, over, from: p.from, title: what.length > 1 ? 'Quattro parti uguali' : what[0].pick.name, why: p.why };
}
/** Divide un importo in centesimi senza perderne: l'ultimo resto va alla prima parte. */
export function split(cents: number, what: Choice[]): number[] { const l = what.map((x) => Math.floor((cents * x.share) / 100)); l[0] += cents - l.reduce((a, x) => a + x, 0); return l; }
