import { useCallback, useEffect, useState } from 'react';
import { ProvaDB } from '../core/db';
import { checks, isStandalone, recordLaunch, type Check } from '../core/device';
import { Accounts } from './Accounts';
import { Analysis } from './Analysis';
import { BackupView } from './BackupView';
import { FilesView } from './FilesView';
import { Home } from './Home';
import { Invest } from './Invest';
import { Categories, More, Rules } from './More';
import { Spend } from './Spend';
import { TestView } from './TestView';
import { Advice } from './Tips';
import { Simulator } from './Simulate';
import { Market, useMarket } from './Market';
import { FinHistory } from './History';
import { load, type Data } from './useData';
import { integrity } from '../core/store';
import { exists, type Keeper } from '../core/vault';
import { Lock } from './Lock';
import { Diary } from './Diary';
import { ReviewMonth } from './Review';

let launch: ReturnType<typeof recordLaunch> | undefined;
const TABS = { home: 'Home', consigli: 'Consigli', spese: 'Spese', investi: 'Titoli', altro: 'Altro' } as const;
const ICONS: Record<keyof typeof TABS, string> = { home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', spese: 'M5 4h14v16l-3-2-2 2-2-2-2 2-2-2-3 2zM8.5 9h7M8.5 13h5', investi: 'M4 20V10M10 20V4M16 20v-8M21 20H3', consigli: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3z', altro: 'M5 12h.01M12 12h.01M19 12h.01' };

/** Senza cassaforte si apre l'archivio normale; con la cassaforte prima si chiede il codice. */
export function App() {
  const [at, setAt] = useState<{ db: ProvaDB; keeper?: Keeper; older?: boolean } | 'chiusa' | null>(null); const installed = isStandalone();
  useEffect(() => { if (installed) exists().then((x) => setAt(x ? 'chiusa' : { db: new ProvaDB() })).catch(() => setAt({ db: new ProvaDB() })); }, [installed]);
  if (!installed) return <Install />; if (at === 'chiusa') return <Lock done={setAt} />; return at ? <Main {...at} /> : null;
}
function Main({ db, keeper, older }: { db: ProvaDB; keeper?: Keeper; older?: boolean }) {
  const [tab, setTab] = useState<string>('home');
  const [acc, setAcc] = useState<string | undefined>();
  const [list, setList] = useState<Check[] | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState(false); const [unsaved, setUnsaved] = useState(false); const [broken, setBroken] = useState(false);
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const installed = true;

  // I dati si vedono subito: rete e impronte si controllano dopo, senza far aspettare.
  const refresh = useCallback(async () => { setList(null); setData(await load(db)); if (keeper) await keeper.flush().then(() => setUnsaved(false), () => setUnsaved(true)); }, [db, keeper]);
  // Con il codice attivo, dopo cinque minuti in secondo piano si torna alla richiesta del codice.
  useEffect(() => { if (!keeper) return; let left = 0; const on = () => { if (document.visibilityState === 'hidden') { left = Date.now(); void keeper.flush().catch(() => undefined); } else if (left && Date.now() - left > 300000) location.reload(); }; document.addEventListener('visibilitychange', on); return () => document.removeEventListener('visibilitychange', on); }, [keeper]);
  useEffect(() => {
    if (installed) refresh().then(() => (launch ??= recordLaunch(db)).then((l) => setBroken(!l.intact)).catch(() => undefined)).catch(() => setError(true));
    if (!('serviceWorker' in navigator)) return;
    let reloading = false;
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !reloading) { reloading = true; location.reload(); } });
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
      const look = () => { if (reg.waiting && navigator.serviceWorker.controller) setWaiting(reg.waiting); };
      look();
      reg.addEventListener('updatefound', () => reg.installing?.addEventListener('statechange', look));
      reg.update().catch(() => undefined);
    }).catch(() => undefined);
  }, [installed, refresh]);

  useEffect(() => { if (tab === 'prove' && data && !list) Promise.resolve(launch).then(() => checks(db)).then(setList).catch(() => undefined); }, [tab, data, list]);
  useEffect(() => { if (broken && data) integrity(db).then((x) => setBroken(!x.intact)).catch(() => undefined); }, [data, broken]);
  const market = useMarket(installed ? data : null);
  const go = (t: string) => { setTab(t); scrollTo(0, 0); };
  const v = data && { db, data, refresh }; const root = tab in TABS ? tab : tab === 'proposte' || tab === 'euro' || tab === 'tenuta' ? 'consigli' : tab === 'idee' || tab === 'pac' ? 'investi' : tab === 'budget' || tab === 'fisse' ? 'spese' : 'altro';
  return (
    <div className={data?.settings.get('privacy') ? 'priv' : ''}>
      <main>
        {waiting && <section className="card warn"><h2>Nuova versione pronta</h2><p>Prima crea un backup. I dati restano nel database, ma è la tua rete di sicurezza.</p><button onClick={() => waiting.postMessage('ATTIVA')}>Aggiorna ora</button></section>}
        {error && <section className="card bad" role="alert"><h2>Archivio non disponibile</h2><p>Il database non si apre. Non cancellare l'app: chiudila e riaprila.</p></section>}
        {unsaved && <section className="card bad" role="alert"><h2>Ultima modifica non salvata</h2><p>L'archivio cifrato non si è aggiornato. Libera spazio sull'iPhone, poi fai un backup prima di chiudere l'app.</p><button onClick={() => void refresh()}>Riprova</button></section>}
        {older && <section className="card warn" role="alert"><h2>Ho usato la copia precedente</h2><p>L'ultimo salvataggio era rovinato: controlla che non manchi l'ultima modifica.</p></section>}
        {broken && <section className="card bad" role="alert"><h2>Alcuni dati non tornano</h2><p>Qualche riga manca o è diversa da quando l'hai importata. Non cancellare l'app: ripristina l'ultimo backup.</p><button onClick={() => go('backup')}>Vai al backup</button></section>}
        {!data && !error && <p className="lead" role="status">Controllo dei dati in corso…</p>}
        {root === 'altro' && tab !== 'altro' && <button className="back plain" onClick={() => go('altro')}>‹ Altro</button>}
        {v && tab === 'home' && <Home {...v} go={go} m={market} />}{v && (tab === 'consigli' || tab === 'proposte' || tab === 'euro' || tab === 'tenuta') && <Advice key={tab} {...v} go={go} m={market} first={tab === 'consigli' ? undefined : tab} />}{v && (tab === 'spese' || tab === 'budget' || tab === 'fisse') && <Spend key={tab} {...v} first={tab === 'budget' ? 'budget' : tab === 'fisse' ? 'fissi' : undefined} />}{v && (tab === 'investi' || tab === 'idee' || tab === 'pac') && <Invest key={tab} {...v} m={market} first={tab === 'idee' || tab === 'pac' ? tab : undefined} go={go} feed={market.feed} series={market.series} />}{v && tab === 'analisi' && <Analysis {...v} m={market} go={go} />}{v && tab === 'altro' && <More {...v} go={go} />}
        {v && tab === 'mercato' && <Market {...v} m={market} go={go} />}{v && tab === 'diario' && <Diary {...v} />}{v && tab === 'revisione' && <ReviewMonth {...v} m={market} go={go} />}{v && tab === 'simula' && <Simulator {...v} go={go} />}{v && tab === 'storico' && <FinHistory {...v} go={go} />}{v && tab === 'importa' && <FilesView {...v} go={go} account={acc} />}{v && tab === 'conti' && <Accounts {...v} titles={(id) => { setAcc(id); setTab('importa'); requestAnimationFrame(() => document.querySelector(`[data-fin="${id}"]`)?.scrollIntoView({ block: 'center' })); }} />}{v && tab === 'categorie' && <Categories {...v} />}{v && tab === 'regole' && <Rules {...v} />}
        {data && tab === 'backup' && <BackupView db={db} keeper={keeper} data={data} rows={data.rows} hasData={data.rows + data.statements.length + data.ops.length > 0} refresh={refresh} />}
        {tab === 'prove' && <TestView list={list} />}
      </main>
      <nav aria-label="Principale">{(Object.keys(TABS) as (keyof typeof TABS)[]).map((t) => <button key={t} aria-current={root === t ? 'page' : undefined} onClick={() => go(t)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[t]} /></svg>{TABS[t]}</button>)}</nav>
    </div>
  );
}
function Install() {
  return (
    <main>
      <h1>Aggiungi l'app alla schermata Home</h1>
      <p className="lead">Dentro una scheda del browser i dati potrebbero essere cancellati. Per questo l'app funziona solo una volta installata.</p>
      <ol className="card steps"><li>In Chrome tocca l'icona Condividi nella barra dell'indirizzo. In Safari tocca Condividi</li><li>Scegli "Aggiungi alla schermata Home"</li><li>Lascia attivo "Apri come app web", se compare</li><li>Apri l'app dalla nuova icona, con la rete attiva la prima volta</li></ol>
    </main>
  );
}
