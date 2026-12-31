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
 * Una riga presente in due file conta una volta sola; chiede solo quando il testo e' troppo diverso per capirlo.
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
  const has = (imp: number, a: Movement) => !!count.get(imp + '|' + id.get(a)); const range = new Map<string, [string, string]>();
  for (const m of list) { const k = m.importId + '|' + m.account; const r = range.get(k); range.set(k, r ? [m.date < r[0] ? m.date : r[0], m.date > r[1] ? m.date : r[1]] : [m.date, m.date]); }
  const taken = new Set<string>(), waits = new Set<Movement>(), dones = new Set<Movement>();

  for (const m of list) {
    // 1. La stessa riga in due file e' la stessa operazione: ogni Excel elenca tutto il suo periodo. Restano tante copie quante ne contiene il file che ne ha di piu'.
    const free = (a: Movement) => a.importId !== m.importId && active.has(a) && !taken.has(a.key + '|' + m.importId) && yes.get(pairKey(a, m)) !== false;
    const twins = (rows.get(id.get(m)!) ?? []).filter(free); const exact = twins.find((t) => yes.get(pairKey(t, m)) === true) ?? twins[0];
    // 1b. Stesso giorno e importo ma testo ritoccato dalla banca: vale solo se ognuno dei due file contiene una sola delle due versioni.
    const near = exact ? [] : (money.get(m.account + '|' + m.cents) ?? []).filter((a) => free(a) && a.date === m.date && a.kind === m.kind && !has(m.importId, a) && !has(a.importId, m) && [...words(a)].some((x) => words(m).has(x)));
    const pick = exact ?? (near.length === 1 ? near[0] : undefined);
    if (pick) {
      const certain = !!exact && !!m.ident; const k = pairKey(pick, m); taken.add(pick.key + '|' + m.importId);
      joined.push({ key: k, keep: pick, drop: m, type: 'duplicato', level: certain ? 'certa' : 'probabile', decided: yes.has(k), why: certain ? 'Riga identica, stesso riferimento della banca' : exact ? 'Riga identica in due file' : 'Stesso giorno e importo, testo simile in due file' });
      if (!exact && m.booked && !pick.booked) { active.delete(pick); active.add(m); joined[joined.length - 1] = { ...joined.at(-1)!, keep: m, drop: pick }; push(rows, id.get(m)!, m); push(money, m.account + '|' + m.cents, m); } continue;
    }
    // 2. Un pagamento in attesa che la banca ha poi contabilizzato con un altro testo.
    const fits = m.kind !== 'altro' ? [] : (money.get(m.account + '|' + m.cents) ?? []).filter((a) => a.importId !== m.importId && active.has(a) && a.booked !== m.booked && a.kind === 'altro')
      .map((a) => ({ wait: a.booked ? m : a, done: a.booked ? a : m }))
      .filter(({ wait, done }) => { const d = days(wait.date, done.date); return d >= -5 && d <= 10; })
      // Se un file contiene tutte e due le righe, sono due pagamenti diversi.
      .filter(({ wait, done }) => !has(done.importId, wait) && !has(wait.importId, done));
    let absorbed = false;
    for (const { wait, done } of fits) {
      const k = pairKey(wait, done);
      if (yes.get(k) === false || waits.has(wait) || dones.has(done)) continue;
      const w = words(wait);
      const common = [...words(done)].filter((x) => w.has(x));
      const p: Pair = { key: k, keep: done, drop: wait, type: 'contabilizzato', level: common.length && fits.length === 1 ? 'probabile' : 'dubbia', decided: yes.has(k), why: common.length ? `Stesso importo, date vicine e testo simile (${common.slice(0, 2).join(', ')})` : 'Stesso importo e date vicine, ma testo diverso' };
      // La riga in attesa e' sparita da un file che copre quel giorno: la banca l'ha contabilizzata con l'altro testo.
      const r = range.get(done.importId + '|' + done.account)!; const gone = p.level === 'probabile' && wait.date >= r[0] && wait.date <= r[1];
      if (yes.get(k) === true || gone) {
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
