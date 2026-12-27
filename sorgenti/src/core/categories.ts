import type { Movement } from './intesa';
import type { Outcome } from './reconcile';

export type Group = 'spesa' | 'entrata' | 'trasferimento';
export interface Category { id: string; name: string; color: string; group: Group; budget: number | null; order: number }
/** Chiave "m:esercente", "b:categoria della banca" oppure "t:destinatario" per i bonifici verso un proprio conto (cat: fineco o altro). */
export interface Rule { key: string; cat: string; at: string }
/** Correzioni dell'utente su un singolo movimento. */
export interface Override { key: string; cat?: string; note?: string; to?: 'fineco' | 'altro'; refundOf?: string; notRefund?: boolean; seen?: boolean }
export interface Item extends Movement { eff: string; cat: string; by: 'te' | 'regola' | 'appresa' | 'banca' | 'nome' | 'fissa' | 'nessuna'; shop: string; label: string; inner: boolean; note?: string; refundOf?: string; toFineco: boolean; over?: Override }

export const PALETTE = ['#0B6B57', '#D9822B', '#3B6FB6', '#B5476B', '#7A5BB0', '#4C8C2B', '#B8860B', '#2A8C9E', '#A34310', '#6B7F3A', '#8A4B8F', '#4F6D7A', '#C0504D', '#5D7FA3', '#9A7B4F', '#6E7F7A'];
const S: [string, string][] = [['casa', 'Casa'], ['alimentari', 'Alimentari'], ['ristoranti', 'Ristoranti'], ['trasporti', 'Trasporti'], ['auto', 'Auto'], ['salute', 'Salute'], ['shopping', 'Shopping'], ['famiglia', 'Famiglia'], ['viaggi', 'Viaggi'], ['bollette', 'Bollette'], ['abbonamenti', 'Abbonamenti'], ['tempo', 'Tempo libero'], ['tasse', 'Tasse e commissioni'], ['altro', 'Altro']];
export const DEFAULTS: Category[] = [
  ...S.map(([id, name], i): Category => ({ id, name, color: PALETTE[i], group: 'spesa', budget: null, order: i })),
  { id: 'stipendio', name: 'Stipendio', color: '#0B6B57', group: 'entrata', budget: null, order: 20 },
  { id: 'entrate', name: 'Altre entrate', color: '#2A8C9E', group: 'entrata', budget: null, order: 21 },
  { id: 'interni', name: 'Trasferimenti interni', color: '#6E7F7A', group: 'trasferimento', budget: null, order: 30 },
  { id: 'investimenti', name: 'Investimenti', color: '#3B6FB6', group: 'trasferimento', budget: null, order: 31 },
];
/** Dal nome della categoria della banca alla categoria iniziale. L'utente puo' cambiarla. */
const BANK: [RegExp, string][] = [
  [/salvadanaio/i, 'interni'], [/investiment|titoli|previdenza/i, 'investimenti'], [/stipend|pension/i, 'stipendio'], [/giroconto|trasferiment/i, 'interni'],
  [/aliment|supermerc/i, 'alimentari'], [/ristor|bar\b|pizzer/i, 'ristoranti'], [/carbur|auto\b|moto|veicol|pedagg/i, 'auto'], [/trasport|taxi|parchegg|noleg/i, 'trasporti'],
  [/medic|farmac|salute|benesser/i, 'salute'], [/viagg|vacanz|hotel/i, 'viaggi'], [/utenz|domicil|bollett|telefon|internet/i, 'bollette'], [/impost|boll[io]\b|tass|commission|tribut/i, 'tasse'],
  [/abbiglia|shopping|elettron|cura della persona/i, 'shopping'], [/bambin|famigl|istruz|scuol|figli|animal/i, 'famiglia'], [/casa|affitt|mutuo|arred|condomin/i, 'casa'], [/abbonam/i, 'abbonamenti'], [/libri|film|music|sport|tempo libero|divertim|spettacol/i, 'tempo'],
];
/** Servizi riconoscibili dal nome anche quando la banca li mette tra le utenze. */
const SUBS = /itunes|netflix|spotify|disney|prime video|amazon prime|dazn|now ?tv|\bsky\b|youtube|icloud|apple\.com|google (one|play|storage)|audible|kindle|playstation|xbox|nintendo|chatgpt|openai|anthropic|claude|dropbox|adobe|canva|patreon|palestr|fitness|gym/i;
/** Parole generiche e marchi noti, usati solo quando la categoria della banca non dice nulla. */
const WORDS: [RegExp, string][] = [
  [/supermerc|ipermerc|minimarket|alimentar|panific|forno\b|fornaio|macell|salumer|ortofrut|frutta|pescher|latter|\bcoop\b|conad|carrefour|lidl|eurospin|\bmd\b|aldi|penny|despar|iper\b|\bpam\b|tigros|bennet|famila|\bnaturasi/i, 'alimentari'],
  [/ristor|trattor|osteria|pizz|\bbar\b|caff|gelat|pasticc|burger|mcdonald|kebab|sushi|piadin|paninot|pub\b|birr|enotec|roadhouse|old wild|autogrill|glovo|just ?eat|deliveroo|mensa|bistro|taverna|braceria/i, 'ristoranti'],
  [/carbur|benzin|distribut|\beni\b|\bq8\b|\bip\b|tamoil|esso\b|shell|autostrad|telepass|pedagg|autoffic|officin|gommist|pneumat|autolavag|car wash|concession|\baci\b|revision/i, 'auto'],
  [/parchegg|parking|garage|taxi|uber|trenital|trenord|italo\b|ferrovi|metro\b|\batm\b|\batb\b|autobus|bus\b|flixbus|easypark|moovit|enjoy|bird|lime\b/i, 'trasporti'],
  [/farmac|parafarm|medic|dentist|odontoi|ospedal|clinic|poliambul|ottic|fisioter|ambulat|laborator[io]+ anal|psicolog|veterin|sanitar/i, 'salute'],
  [/hotel|albergh?o|b&b|booking|airbnb|expedia|ryanair|easyjet|wizz|ita airways|volotea|resort|camping|ostello|agriturism|rooms\b|viaggi|tour\b|museo|traghett/i, 'viaggi'],
  [/enel|a2a|edison|iren\b|hera\b|acea|sorgenia|illumia|plenitude|\bgas\b|luce|acqued|\btim\b|vodafone|windtre|iliad|kena ?mobile|very ?mobile|fastweb|ho\.? ?mobile|tiscali|energia|teleris/i, 'bollette'],
  [/affitto|canone locaz|condomin|mutuo|ikea|leroy|brico|\bobi\b|ferrament|arred|mobili|casaling|giardin|idraulic|elettricist/i, 'casa'],
  [/amazon|zalando|\bh&?m\b|zara|ovs\b|decathlon|mediaworld|unieuro|euronics|abbigl|calzat|scarpe|boutique|gioiell|profumer|sephora|douglas|kiko|tigota|acqua ?(e|&) ?sapone|ebay|temu|shein|vinted|primark|intimissimi|calzedonia|parrucch|barbier|estetic|centro comm/i, 'shopping'],
  [/scuola|asilo|nido\b|infanz|prenatal|chicco|giocatt|toys|bimb|bambin|babysit|ludotec|pannolin|pediatr/i, 'famiglia'],
  [/cinema|teatro|libreri|edicol|concert|ticket|stadio|piscin|sport|museo|videogioc|steam|parco|spettacol|bowling|\bsci\b/i, 'tempo'],
  [/f24|agenzia (delle )?entrate|pagopa|tribut|\bimu\b|\btari\b|bollo|multa|comune di|commission|canone conto|imposta/i, 'tasse'],
];
/** Categorie della banca che non dicono di che spesa si tratta. */
const VAGUE = /^$|addebiti vari|rimborsi spese|cellulare|altre? (uscite|spese|entrate)|varie|bonific|pagament|non categor|da categor|prelie/i;
const byName = (text: string) => WORDS.find(([r]) => r.test(text))?.[1];
/** Amazon e PayPal aggiungono un codice diverso a ogni pagamento: senza toglierlo sembrerebbero negozi sempre nuovi. */
const clean = (s: string) => /^(www\.)?(amazon|amzn)\b\S*(\s|\*|$)/i.test(s) && /\*|^www|^amzn/i.test(s) ? 'Amazon' : s.replace(/^paypal\s*\*\s*/i, '').replace(/^(addebito diretto|bonifico)\b.*?\b(a favore di|favore)\s+/i, '').replace(/\s+mandato\b.*$/i, '').replace(/^pagamento su pos\s+/i, '');
/** Nome leggibile: per i pagamenti in attesa il nome sta nei dettagli. */
export const labelOf = (m: Pick<Movement, 'title' | 'details'>) => clean(/^pagamento pos$/i.test(m.title) ? m.details : m.title).trim() || m.title;
/** Nome chiaro dei servizi che la banca scrive in codice. Cambia solo il testo mostrato, mai la chiave usata dalle regole. */
const NICE: [RegExp, string][] = [[/^itunes|^apple\.com/i, 'Apple'], [/^netflix/i, 'Netflix'], [/^iliad/i, 'Iliad'], [/^spotify/i, 'Spotify']];
export const niceOf = (m: Pick<Movement, 'title' | 'details'>) => { const l = labelOf(m); return NICE.find(([r]) => r.test(l))?.[1] ?? l; };
/** Chiave dell'esercente: minuscole, senza numeri, forme societarie e punteggiatura, prime tre parole. */
export const shopOf = (m: Pick<Movement, 'title' | 'details'>) => labelOf(m).toLowerCase().replace(/[^a-zà-ù ]+/g, ' ').split(/\s+/).filter((w) => w.length > 1 && !['srl', 'spa', 'snc', 'sas', 'di', 'the', 'via'].includes(w)).slice(0, 3).join(' ') || 'senza nome';

/** Un pagamento letto dallo schermo di cui la banca non mostra ancora il negozio: non si impara nulla da lui. */
export const nameless = (m: Pick<Movement, 'key' | 'title'>) => m.key.startsWith('l:') && /^(pagamento (tramite )?pos|movimento|prelievo)$/i.test(m.title.trim());
export const isPay = (m: Pick<Movement, 'cents' | 'category'>) => m.cents > 0 && /stipend|pension/i.test(m.category) && !/previdenza|fondo/i.test(m.category);
export const bankCategory = (name: string) => BANK.find(([r]) => r.test(name))?.[1];
export function classify(o: Outcome, cats: Category[], rules: Rule[], overrides: Override[]): Item[] {
  const known = new Map(cats.map((c) => [c.id, c]));
  const rule = new Map(rules.map((r) => [r.key, r.cat]));
  const over = new Map(overrides.map((x) => [x.key, x]));
  // Se un movimento in attesa viene sostituito da quello definitivo, le correzioni seguono.
  for (const p of o.joined) if (!over.has(p.keep.key) && over.has(p.drop.key)) over.set(p.keep.key, over.get(p.drop.key)!);
  const pick = (id?: string) => (id && known.has(id) ? id : undefined);
  // Se correggi piu' volte lo stesso esercente nello stesso modo, l'app lo impara.
  const votes = new Map<string, Map<string, number>>();
  for (const m of o.active) { const c = over.get(m.key)?.cat; if (c && !nameless(m)) { const s = shopOf(m); const v = votes.get(s) ?? new Map<string, number>(); v.set(c, (v.get(c) ?? 0) + 1); votes.set(s, v); } }
  const learned = (s: string) => { const v = votes.get(s); return v?.size === 1 && [...v.values()][0] >= 2 ? [...v.keys()][0] : undefined; };
  const list = o.active.map((m): Item => {
    const v = over.get(m.key);
    const shop = nameless(m) ? '~' + m.key : shopOf(m);
    // "Stipendi e pensioni" lo scrive la banca: una regola nata da un altro movimento con lo stesso nome non puo' farlo sparire dalle entrate.
    const pay = isPay(m); const to = v?.to ?? (m.kind === 'bonifico' && !pay ? (rule.get('t:' + shop) as Override['to']) : undefined);
    const own = o.own.has(m.key) || !!to;
    let cat = pick(v?.cat), by: Item['by'] = 'te';
    if (!cat && (m.kind === 'salvadanaio' || own)) { cat = pick(to === 'fineco' ? 'investimenti' : 'interni') ?? 'interni'; by = own ? 'te' : 'banca'; }
    if (!cat && pay && (cat = pick('stipendio'))) by = 'banca';
    if (!cat && (cat = pick(rule.get('m:' + shop)))) { if (m.cents < 0 && cat === 'stipendio') cat = undefined; else by = 'regola'; }
    if (!cat && (cat = pick(learned(shop)))) by = 'appresa';
    const spend = m.cents < 0; const text = labelOf(m);
    if (!cat && spend && m.kind === 'altro' && SUBS.test(text) && (cat = pick('abbonamenti'))) by = 'nome';
    if (!cat && (cat = pick(rule.get('b:' + m.category)))) by = 'regola';
    if (!cat && spend && m.kind === 'commissione' && (cat = pick('tasse'))) by = 'nome';
    if (!cat && spend && VAGUE.test(m.category) && (cat = pick(byName(text)))) by = 'nome';
    if (!cat) {
      cat = pick(bankCategory(m.category)); by = 'banca';
      if (cat && (m.cents > 0) !== (known.get(cat)!.group === 'entrata') && known.get(cat)!.group !== 'trasferimento') cat = undefined;
      if (!cat) { cat = pick(m.cents > 0 ? 'entrate' : 'altro') ?? cats.find((c) => c.group === (m.cents > 0 ? 'entrata' : 'spesa'))?.id ?? 'altro'; by = 'nessuna'; }
    }
    return { ...m, cat, by, shop, label: niceOf(m), inner: known.get(cat)?.group === 'trasferimento', note: v?.note, refundOf: v?.refundOf, toFineco: to === 'fineco', over: v };
  });
  // Un rimborso riduce la categoria della spesa originale.
  const byKey = new Map(list.map((i) => [i.key, i]));
  for (const i of list) { const src = i.refundOf ? byKey.get(i.refundOf) : undefined; if (src) { i.cat = src.cat; i.inner = src.inner; i.by = 'te'; } else i.refundOf = undefined; }
  return list;
}
/** Ultima possibilita': un importo fisso che torna ogni mese e che nessun'altra regola riconosce e' trattato come abbonamento. */
export function adopt(items: Item[], keys: Set<string>, cats: Category[]): Item[] {
  if (!cats.some((c) => c.id === 'abbonamenti')) return items;
  return items.map((i) => (i.by === 'nessuna' && i.cents < 0 && i.kind !== 'bonifico' && keys.has(i.key) ? { ...i, cat: 'abbonamenti', by: 'fissa' as const } : i));
}
/** Esercenti ancora senza categoria, dal piu' pesante. */
export function unknown(items: Item[]) {
  const m = new Map<string, { shop: string; label: string; n: number; cents: number }>();
  for (const i of items) if (i.by === 'nessuna' && i.cents < 0 && !i.shop.startsWith('~')) { const x = m.get(i.shop) ?? { shop: i.shop, label: i.label, n: 0, cents: 0 }; x.n++; x.cents -= i.cents; m.set(i.shop, x); }
  return [...m.values()].sort((a, b) => b.cents - a.cents);
}
