// Genera il service worker con l'elenco esatto dei file pubblicati.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';
const out = process.env.OUT ?? 'dist';
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
const all = walk(out).map((f) => relative(out, f)).filter((f) => !['sw.js', '_headers', 'probe.txt', 'radar.json', '.nojekyll'].includes(f)).sort();
const h = createHash('sha256');
for (const f of all) h.update(f).update(readFileSync(join(out, f)));
const id = h.digest('hex').slice(0, 16);
// index.html si chiede come "./": alcuni hosting reindirizzano /index.html e una risposta reindirizzata non puo' aprire l'app offline.
const urls = all.map((f) => (f === 'index.html' ? './' : './' + f));
writeFileSync(join(out, 'sw.js'), `const CACHE='finanze-prova-${id}';
const FILES=${JSON.stringify(urls)};
self.addEventListener('install',(e)=>e.waitUntil(caches.open(CACHE).then((c)=>c.addAll(FILES.map((u)=>new Request(u,{cache:'reload'}))))));
self.addEventListener('activate',(e)=>e.waitUntil(caches.keys().then((ks)=>Promise.all(ks.filter((k)=>k.startsWith('finanze-prova-')&&k!==CACHE).map((k)=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('message',(e)=>{if(e.data==='ATTIVA')self.skipWaiting();});
self.addEventListener('fetch',(e)=>{const r=e.request;const u=new URL(r.url);
if(u.origin==='https://www.alphavantage.co'&&u.pathname==='/query'&&r.method==='GET')return;
if(u.origin!==location.origin&&u.protocol!=='blob:'&&u.protocol!=='data:'){e.respondWith(Response.error());return;}
if(r.method!=='GET'||u.pathname.endsWith('/probe.txt')||u.pathname.endsWith('/radar.json'))return;
if(r.mode==='navigate'){e.respondWith(caches.open(CACHE).then((c)=>c.match('./')).then((x)=>x||fetch(r)));return;}
e.respondWith(caches.open(CACHE).then((c)=>c.match(r)).then((x)=>x||fetch(r)));});
`);
console.log('sw', id, urls.length, 'file');
