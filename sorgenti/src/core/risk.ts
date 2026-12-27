import { DROPS } from './whatif';

/** Livello da 1 a 7, come i portafogli dei gestori: dipende solo da quanto si perderebbe in una crisi forte, con le cadute dichiarate per classe. */
export function risk(cls: { cls: string; cents: number }[], own?: Record<string, number>): { level: number; pct: number; cents: number } | null {
  const tot = cls.reduce((a, c) => a + c.cents, 0); if (tot <= 0) return null; const D = own ?? (DROPS.severo as Record<string, number>); const loss = cls.reduce((a, c) => a + (c.cents * (D[c.cls] ?? 50)) / 100, 0); const p = (loss / tot) * 100;
  return { level: 1 + [8, 16, 25, 35, 45, 56].filter((x) => p >= x).length, pct: p, cents: Math.round(loss) };
}
