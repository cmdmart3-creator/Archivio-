// Archivio: funziona anche offline. Le pagine dell'app arrivano sempre prima dalla rete,
// saltando la cache del browser, così ogni aggiornamento si vede alla riapertura.
const C = 'archivio-v83';
const LIB = 'archivio-lib';   // librerie e font: non cambiano con le versioni dell'app
const CORE = ['./vendor/jszip.min.js', './vendor/pdf-lib-1.17.1.min.js', './', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './fonts/RoundPegs-Regular.woff2', './fonts/Tiny5Mono-CRTBold.woff2'];
// I parametri di versione non devono creare copie illimitate della stessa risorsa.
const coreUrls=new Set(CORE.map(path=>new URL(path,self.registration.scope).href));
self.addEventListener('install', e => {
  // se una parte essenziale non si scarica, l'installazione fallisce e resta la versione precedente
  e.waitUntil(caches.open(C).then(c => Promise.all(CORE.map(u => fetch(u, { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error(u); return c.put(u, r); })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C && /^archivio-v[0-9]+$/.test(k)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Se la cache è piena, restituisci comunque la risposta della rete.
async function networkFirst(request,key,event){
  const local=typeof key==="string";
  const cache=await caches.open(local?C:LIB).catch(()=>null);
  let response;
  try{
    response=await fetch(request,local?{cache:'no-store'}:{})
  }catch{
    const hit=cache&&await cache.match(key);
    if(hit)return hit;
    // Un asset assente non deve essere interpretato come una pagina HTML valida.
    if(local&&request.mode==='navigate'&&cache){
      const page=await cache.match('./index.html');
      if(page)return page
    }
    return Response.error()
  }
  if(cache&&response.ok&&response.status!==206){
    const copy=response.clone();
    event.waitUntil(cache.put(key,copy).catch(()=>{}))
  }
  return response
}
self.addEventListener('fetch', e => {
  const request=e.request;
  if(request.method!=='GET'||request.headers.has('range'))return;
  const url=new URL(request.url),local=url.origin===location.origin;
  if(local){
    url.search='';url.hash='';
    if(!coreUrls.has(url.href))return;
    if(url.href===self.registration.scope)url.pathname+='index.html';
    e.respondWith(networkFirst(request,url.href,e))
  }else if(url.hostname==='cdnjs.cloudflare.com'||url.hostname==='cdn.jsdelivr.net'){
    e.respondWith(networkFirst(request,request,e))
  }
});
