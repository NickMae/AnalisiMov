const CACHE='finanze-prova-8cd909bf974c9736';
const FILES=["./assets/index-C6sRAvtB.js","./assets/index-LrPxSXKG.css","./assets/src-DwVnfNuf.js","./icon-180.png","./icon-192.png","./icon-512.png","./","./manifest.webmanifest","./ocr/core.wasm.js","./ocr/ita.traineddata","./ocr/worker.min.js"];
self.addEventListener('install',(e)=>e.waitUntil(caches.open(CACHE).then((c)=>c.addAll(FILES.map((u)=>new Request(u,{cache:'reload'}))))));
self.addEventListener('activate',(e)=>e.waitUntil(caches.keys().then((ks)=>Promise.all(ks.filter((k)=>k.startsWith('finanze-prova-')&&k!==CACHE).map((k)=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('message',(e)=>{if(e.data==='ATTIVA')self.skipWaiting();});
self.addEventListener('fetch',(e)=>{const r=e.request;const u=new URL(r.url);
if(u.origin==='https://www.alphavantage.co'&&u.pathname==='/query'&&r.method==='GET')return;
if(u.origin!==location.origin&&u.protocol!=='blob:'&&u.protocol!=='data:'){e.respondWith(Response.error());return;}
if(r.method!=='GET'||u.pathname.endsWith('/probe.txt')||u.pathname.endsWith('/radar.json'))return;
if(r.mode==='navigate'){e.respondWith(caches.open(CACHE).then((c)=>c.match('./')).then((x)=>x||fetch(r)));return;}
e.respondWith(caches.open(CACHE).then((c)=>c.match(r)).then((x)=>x||fetch(r)));});
