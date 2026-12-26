import type { Decision } from './db';
import type { Movement } from './intesa';

export type Level = 'certa' | 'probabile' | 'dubbia';
/** `drop` e' il movimento che non conta piu' se la coppia e' la stessa operazione. */
export interface Pair { key: string; keep: Movement; drop: Movement; type: 'duplicato' | 'contabilizzato'; level: Level; why: string; decided: boolean }
export interface Outcome { active: (Movement & { eff: string })[]; joined: Pair[]; open: Pair[]; fees: Map<string, string>; own: Set<string> }

export const pairKey = (a: Movement, b: Movement) => 'stesso|' + [a.key, b.key].sort().join('|');
export const ownKey = (m: Movement) => 'interno|' + m.key;
const same = (m: Movement) => [m.account, m.date, m.cents, m.booked, m.title, m.details].join('|');
const words = (m: Movement) => new Set(`${m.title} ${m.details}`.toLowerCase().split(/[^a-zà-ù]+/).filter((w) => w.length >= 4 && !['pagamento', 'carta', 'xxxx', 'della', 'presso'].includes(w)));
const days = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86400000;

/**
 * Ricostruisce tutto dai movimenti e dalle decisioni: nulla di derivato viene salvato.
 * Unisce da solo solo righe identiche con un identificativo della banca e un solo candidato.
 */
export function reconcile(movements: Movement[], decisions: Decision[]): Outcome {
  const yes = new Map(decisions.map((d) => [d.key, d.yes]));
  const list = [...movements].sort((a, b) => a.importId - b.importId || a.row - b.row);
  const active = new Set<Movement>();
  const eff = new Map<string, string>();
  const joined: Pair[] = [], open: Pair[] = [];
  const push = (m: Map<string, Movement[]>, k: string, v: Movement) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };
  // Indici per riga identica e per conto e importo: con migliaia di movimenti il confronto resta immediato.
  const rows = new Map<string, Movement[]>(), money = new Map<string, Movement[]>(), count = new Map<string, number>();
  const id = new Map(list.map((m) => [m, same(m)]));
  for (const m of list) { const k = m.importId + '|' + id.get(m); count.set(k, (count.get(k) ?? 0) + 1); }
  const taken = new Set<string>(), asked = new Set<string>(), waits = new Set<Movement>(), dones = new Set<Movement>();

  for (const m of list) {
    // 1. La stessa riga presente in due file con periodi sovrapposti.
    const twins = (rows.get(id.get(m)!) ?? []).filter((a) => a.importId !== m.importId && active.has(a) && !taken.has(a.key + '|' + m.importId));
    const mine = count.get(m.importId + '|' + id.get(m))!;
    const pick = twins.find((t) => yes.get(pairKey(t, m)) === true) ?? twins.find((t) => !yes.has(pairKey(t, m)) && !asked.has(t.key + '|' + m.importId)) ?? twins.find((t) => !yes.has(pairKey(t, m)));
    if (pick) {
      const certain = !!m.ident && twins.length === 1 && mine === 1;
      const level: Level = certain ? 'certa' : twins.length === mine ? 'probabile' : 'dubbia';
      const p: Pair = { key: pairKey(pick, m), keep: pick, drop: m, type: 'duplicato', level, decided: yes.has(pairKey(pick, m)), why: certain ? `Riga identica, stesso riferimento della banca` : 'Riga identica in due file, senza un riferimento univoco' };
      if (yes.get(p.key) === true || certain) { joined.push(p); taken.add(pick.key + '|' + m.importId); continue; }
      if (!asked.has(pick.key + '|' + m.importId)) { open.push(p); asked.add(pick.key + '|' + m.importId); }
    }
    // 2. Un pagamento in attesa che la banca ha poi contabilizzato con un altro testo.
    const fits = m.kind !== 'altro' ? [] : (money.get(m.account + '|' + m.cents) ?? []).filter((a) => a.importId !== m.importId && active.has(a) && a.booked !== m.booked && a.kind === 'altro')
      .map((a) => ({ wait: a.booked ? m : a, done: a.booked ? a : m }))
      .filter(({ wait, done }) => { const d = days(wait.date, done.date); return d >= -5 && d <= 10; });
    let absorbed = false;
    for (const { wait, done } of fits) {
      const k = pairKey(wait, done);
      if (yes.get(k) === false || waits.has(wait) || dones.has(done)) continue;
      const w = words(wait);
      const common = [...words(done)].filter((x) => w.has(x));
      const p: Pair = { key: k, keep: done, drop: wait, type: 'contabilizzato', level: common.length && fits.length === 1 ? 'probabile' : 'dubbia', decided: yes.has(k), why: common.length ? `Stesso importo, date vicine e testo simile (${common.slice(0, 2).join(', ')})` : 'Stesso importo e date vicine, ma testo diverso' };
      if (yes.get(k) === true) {
        joined.push(p); eff.set(done.key, wait.date); waits.add(wait); dones.add(done);
        if (wait === m) absorbed = true; else active.delete(wait);
        break;
      }
      open.push(p);
    }
    if (!absorbed) { active.add(m); push(rows, id.get(m)!, m); push(money, m.account + '|' + m.cents, m); }
  }
  const live = open.filter((p) => active.has(p.keep) && active.has(p.drop));
  // Commissioni legate al loro pagamento dallo stesso codice di disposizione.
  const all = [...active]; const fees = new Map<string, string>(); const disp = new Map<string, Movement[]>();
  for (const x of all) if (x.disp && x.kind !== 'commissione') push(disp, x.account + x.disp, x);
  for (const f of all.filter((x) => x.kind === 'commissione' && x.disp)) {
    const c = disp.get(f.account + f.disp) ?? [];
    if (c.length === 1) fees.set(f.key, c[0].key);
  }
  return { active: all.map((m) => ({ ...m, eff: eff.get(m.key) ?? m.date })), joined, open: live, fees, own: new Set(all.filter((m) => yes.get(ownKey(m))).map((m) => m.key)) };
}
