// Archivio: funziona anche offline. La pagina si apre subito dalla copia locale e si aggiorna in background;
// una versione nuova si installa mentre l'app è aperta, che poi si ricarica da sola (core/startup.js).
const C = 'archivio-v211';
const LIB = 'archivio-lib';   // librerie e font: non cambiano con le versioni dell'app
// './' è lo stesso documento di index.html: si riconosce ma non si scarica due volte.
const CORE = ['./vendor/jszip.min.js', './', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './fonts/RoundPegs-Regular.woff2', './fonts/Tiny5Mono-CRTBold.woff2', './fonts/Outfit-Regular.woff2'];
// Librerie con la versione nel nome: non cambiano mai, quindi si servono subito dalla copia locale e passano da una versione all'altra.
const FIXED = ['./vendor/pdf-lib-1.17.1.min.js', './vendor/pdfjs-3.11.174.min.js', './vendor/pdfjs-worker-3.11.174.min.js', './vendor/three-0.170.0-archivio-2.min.js'];
// Lettori dei formati meno comuni: ognuno si scarica e si conserva solo al primo uso. Il convertitore STEP è di circa 8 MB.
const ON_DEMAND = ['./vendor/acad-3.10.0.js', './vendor/libarchive-1.2.0.js', './vendor/libarchive-1.2.0.wasm', './vendor/libraw-1.6.0.js', './vendor/libraw-1.6.0.wasm',
  './vendor/marked-18.4.4.js', './vendor/mediabunny-1.66.8.js', './vendor/utif-4.1.0.js', './vendor/xlsx-0.20.3.js',
  './vendor/occt-import-js-0.0.23.js', './vendor/occt-import-js-0.0.23.wasm'];
const demandUrls=new Set(ON_DEMAND.map(path=>new URL(path,self.registration.scope).href));
const fixedUrls=new Set(FIXED.map(path=>new URL(path,self.registration.scope).href));
// I parametri di versione non devono creare copie illimitate della stessa risorsa.
const coreUrls=new Set(CORE.map(path=>new URL(path,self.registration.scope).href));
self.addEventListener('install', e => {
  // se una parte essenziale non si scarica, l'installazione fallisce e resta la versione precedente
  e.waitUntil(caches.open(C).then(c => Promise.all([...[...fixedUrls].map(async u => {
    const r = await caches.match(u) || await fetch(u, { cache: 'no-store' });if (!r.ok) throw new Error(u);await c.put(u, r);
  }), ...CORE.filter(u => u !== './').map(u => fetch(u, { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error(u); return c.put(u, r); }))])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C && /^archivio-v[0-9]+$/.test(k)).map(k => caches.delete(k)))).then(dropOld).catch(() => {}).then(() => self.clients.claim()));
});
// PDF.js arrivava da cdnjs: ora è dentro l'app.
async function dropOld(){
  if(!await caches.has(LIB))return;
  const cache=await caches.open(LIB);
  for(const r of await cache.keys())if(new URL(r.url).hostname==='cdnjs.cloudflare.com')await cache.delete(r)
}
// Il motore che legge il testo nelle foto si carica da sé, senza dichiarare l'impronta: la controlla il service worker.
const SRI={
  'tesseract.js@7.0.0/dist/worker.min.js':'iUyp1FxLBc4DYaSwxT1/G6elMdSh3vvQffNSmMiySoXDpk2XfS9ZcM4RjPSiqiw3',
  '@tesseract.js-data/ita@1.0.0/4.0.0_best_int/ita.traineddata.gz':'bYaS9eoIdyX0scqc490EOhyzgPEWB0SgGWEkCyROUZfVr+o0KhvOqTg7UUZfDEpr',
  'tesseract.js-core@7.0.0/tesseract-core-lstm.wasm.js':'ljppwjVnA7rpAU/v9enQiR6pXDStaEAYw9I+7ddiEynJcmDNnjHCmcvizBeO3cSA',
  'tesseract.js-core@7.0.0/tesseract-core-simd-lstm.wasm.js':'1PHRxr8cs/w6IDh6HZYHEHS+Li9cfjahWYKnioD1xvjs7wZD20qpwhD2+ZvhDmHU',
  'tesseract.js-core@7.0.0/tesseract-core-relaxedsimd-lstm.wasm.js':'/8lT8Rpy0sk4iWEyUA0rKewXOiWu/nV0JjVCd2vMw2nlpqBsk1/6GttRwex7g/S8'
};
// Una richiesta «no-cors» darebbe una risposta illeggibile, che non si può né controllare né conservare per l'uso offline.
function cdnRequest(request){
  const hash=SRI[request.url.replace('https://cdn.jsdelivr.net/npm/','')];
  return hash||request.mode==='no-cors'?new Request(request.url,{mode:'cors',credentials:'omit',integrity:hash?'sha384-'+hash:request.integrity}):request
}
async function localFirst(request,key,name,event){
  const hit=await caches.open(name).then(c=>c.match(key)).catch(()=>null);
  if(hit)return hit;
  const response=await fetch(request);
  if(response.ok&&response.status!==206){const copy=response.clone();event.waitUntil(caches.open(name).then(c=>c.put(key,copy)).catch(()=>{}))}
  return response
}
// Se la cache è piena, restituisci comunque la risposta della rete.
// Una pagina di errore del server non sostituisce la copia locale.
// La pagina non aspetta la rete se ha una copia locale. Per il resto, se la rete è lenta o non risponde,
// dopo NET_WAIT usa la copia locale; in entrambi i casi la rete aggiorna la cache in seguito.
const NET_WAIT=4000;
async function networkFirst(request,key,event){
  const cache=await caches.open(C).catch(()=>null);
  const network=fetch(request,{cache:'no-store'}).then(async response=>{
    // Il limite vale per tutto il file.
    if(response.ok&&!response.redirected)response=new Response(await response.blob(),response);
    if(cache&&response.ok&&response.status!==206){
      const copy=response.clone();
      event.waitUntil(cache.put(key,copy).catch(()=>{}))
    }
    return response
  });
  event.waitUntil(network.catch(()=>{}));
  const saved=async()=>{
    const hit=cache&&await cache.match(key);
    if(hit)return hit;
    // Un asset assente non deve essere interpretato come una pagina HTML valida.
    if(request.mode==='navigate'&&cache)return await cache.match('./index.html')||null;
    return null
  };
  if(request.mode==='navigate'){
    const hit=await saved().catch(()=>null);
    if(hit)return hit
  }
  let timer;
  const slow=new Promise(ok=>{timer=setTimeout(ok,NET_WAIT)}).then(saved).then(hit=>hit||network);
  try{
    const response=await Promise.race([network,slow]);
    return response.status>=400&&await saved().catch(()=>null)||response
  }
  catch{return await saved().catch(()=>null)||Response.error()}
  finally{clearTimeout(timer)}
}
// Percorso virtuale per ZIP preparati sul dispositivo; nessun upload e nessun fallback alla rete.
const BACKUP_CACHE='archivio-backup-ready-v1',BACKUP_DISK='archivio-backup-temp-v1';
const BACKUP_PREFIX=new URL('./__backup_local__/',self.registration.scope).href;
self.addEventListener('message',e=>{
  const type=e.data?.type;
  if(type==='archivio-cache')e.ports[0]?.postMessage(C);
  if(type==='archivio-backup-local-v1'||type==='archivio-backup-local-v2'&&typeof self.navigator?.storage?.getDirectory==='function')e.ports[0]?.postMessage(type)
});
async function backupLocalResponse(request){
  const missing=()=>new Response('Copia ZIP non disponibile. Riapri Archivio e prepara il backup.',{status:404,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
  try{
    if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405});
    const path=request.url.slice(BACKUP_PREFIX.length);
    if(!/^[a-f0-9]{32}\/archivio-backup-\d{4}-\d{2}-\d{2}\.zip$/.test(path))return missing();
    const [token,name]=path.split('/');
    let hit=null,file=null;
    // Un File di OPFS può essere consegnato senza ricostruire lo ZIP in RAM.
    if(typeof self.navigator?.storage?.getDirectory==='function')try{
      const root=await self.navigator.storage.getDirectory(),dir=await root.getDirectoryHandle(BACKUP_DISK),sub=await dir.getDirectoryHandle(token);
      file=await (await sub.getFileHandle(name)).getFile();
      if(file.lastModified+864e5<Date.now()||!file.size)file=null;
    }catch(e){file=null}
    if(file)hit=new Response(file,{headers:{'Content-Type':'application/zip','Content-Length':String(file.size),'Content-Disposition':'attachment; filename="'+name+'"','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Accept-Ranges':'bytes'}});
    else{
      const cache=await caches.open(BACKUP_CACHE);hit=await cache.match(request.url);
      if(!hit)return missing();
      if(+(hit.headers.get('X-Archivio-Expires')||0)<Date.now()){await cache.delete(request.url);return missing()}
    }
    const headers=new Headers(hit.headers);headers.delete('X-Archivio-Expires');headers.set('Accept-Ranges','bytes');
    const size=+headers.get('Content-Length');
    if(request.method==='HEAD')return new Response(null,{headers});
    // L'anteprima iOS può chiedere una parte del file. Rispondi soltanto dalla copia locale.
    const range=request.headers.get('Range');
    if(!range)return hit;
    const match=/^bytes=(\d*)-(\d*)$/.exec(range);
    const invalid=()=>new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size,'Cache-Control':'no-store'}});
    if(!match||!size||(!match[1]&&!match[2]))return invalid();
    const start=match[1]?+match[1]:Math.max(0,size-(+match[2]));
    const end=match[1]&&match[2]?Math.min(size-1,+match[2]):size-1;
    if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=size||start>end)return invalid();
    const data=(file||await hit.blob()).slice(start,end+1,'application/zip');
    headers.set('Content-Length',String(data.size));headers.set('Content-Range','bytes '+start+'-'+end+'/'+size);
    return new Response(data,{status:206,headers})
  }catch(e){return missing()}
}
self.addEventListener('fetch', e => {
  const request=e.request;
  if(request.url.startsWith(BACKUP_PREFIX)){e.respondWith(backupLocalResponse(request));return}
  if(request.method!=='GET'||request.headers.has('range'))return;
  const url=new URL(request.url),local=url.origin===location.origin;
  if(local){
    url.search='';url.hash='';
    if(fixedUrls.has(url.href)){e.respondWith(localFirst(request,url.href,C,e));return}
    if(demandUrls.has(url.href)){e.respondWith(localFirst(request,url.href,LIB,e));return}
    if(!coreUrls.has(url.href))return;
    if(url.href===self.registration.scope)url.pathname+='index.html';
    // Font, icone e JSZip si riscaricano a ogni versione dell'app: nel frattempo basta la copia locale.
    if(/\.(woff2|png|js)$/.test(url.pathname))e.respondWith(localFirst(request,url.href,C,e));
    else e.respondWith(networkFirst(request,url.href,e))
  }else if(url.hostname==='cdn.jsdelivr.net'){
    // Anche qui ogni indirizzo contiene la versione esatta.
    e.respondWith(localFirst(cdnRequest(request),request.url,LIB,e))
  }
});
