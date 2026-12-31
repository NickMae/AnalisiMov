import { assetFor } from './catalog';
import { PICKS, type Pick, type Span } from './ideas';
import type { Row } from './invest';

/** Su 100 periodi passati di questa durata, quanti sono finiti sopra l'inflazione. Azioni di 16 paesi, 1871-2020, pesate per economia, in dollari, senza costi e tasse. */
export interface Odd { years: number; won: number }
export interface Choice { pick: Pick; share: number }
export interface Buy { what: Choice[]; odds: Odd[]; owned: Row | null; over: boolean; title: string; why: string }
const by = (id: string) => PICKS.find((p) => p.id === id)!;
const PLAN: Record<Span, { what: [string, number][]; odds: Odd[]; why: string }> = {
  breve: { what: [['monetario', 100]], odds: [], why: 'Ti servono presto: qui conta ritrovarli, non farli crescere.' },
  medio: { what: [['mondo-em', 60], ['obblig-mondo', 40]], odds: [{ years: 1, won: 75 }, { years: 5, won: 86 }, { years: 10, won: 88 }], why: 'Una parte cresce con le aziende del mondo, l’altra frena le cadute.' },
  lungo: { what: [['mondo-em', 100]], odds: [{ years: 1, won: 75 }, { years: 5, won: 83 }, { years: 10, won: 91 }, { years: 20, won: 98 }], why: 'È la scelta che nella storia si è avvicinata di più alla certezza, se lasciata lì a lungo.' },
};
const WORLD = /all-?world|acwi|all country/i;
/** Regola fissa e uguale per tutti: dipende solo dalla durata. I titoli gia' tenuti servono per dire se continuare con quelli. `targets`: pesi scelti dall'utente. */
export function toBuy(span: Span, rows: Row[], targets: Record<string, number>): Buy {
  const p = PLAN[span]; const what = p.what.map(([id, share]) => ({ pick: by(id), share })); const world = span === 'breve' ? null : rows.filter((r) => WORLD.test(r.name) || ['mondo-em', 'mondo'].includes(assetFor(r.name)?.id ?? '')).sort((a, b) => (b.value ?? 0) - (a.value ?? 0))[0] ?? null;
  const goal = world ? targets[world.name] : undefined; const over = !!world && goal !== undefined && world.w > goal + 1;
  return { what, odds: p.odds, owned: world, over, title: what.map((x) => (what.length > 1 ? `${x.share}% ` : '') + x.pick.name).join(' + '), why: p.why };
}
