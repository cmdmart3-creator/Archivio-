// Service Worker: rete lenta, rete assente e aggiornamento della cache, senza accesso alla rete.
const assert=require('assert'),fs=require('fs'),vm=require('vm');
(async()=>{
  const scope='https://test.example/Archivio-/',page=scope+'index.html';
  const entries=new Map();
  const cache={put:async(k,v)=>{entries.set(typeof k==='string'?k:k.url,v)},match:async k=>entries.get(typeof k==='string'?k:k.url)?.clone()};
  let next=null;
  const sw={self:{registration:{scope},addEventListener(){}},location:{origin:'https://test.example'},
    URL,Request,Response,Headers,caches:{open:async()=>cache},fetch:()=>next(),
    // Il limite di attesa viene accorciato solo nel test.
    setTimeout:(fn,ms)=>setTimeout(fn,ms===4000?20:ms),clearTimeout};
  vm.createContext(sw);vm.runInContext(fs.readFileSync('sw.js','utf8'),sw);
  const run=async()=>{
    const waits=[],event={waitUntil:p=>waits.push(p)};
    const response=await sw.networkFirst(new Request(page),page,event);
    return {response,settle:()=>Promise.all(waits)}
  };
  // Apertura dell'app: una navigazione non si può costruire con new Request.
  const open=async()=>{
    const waits=[];
    const response=await sw.networkFirst({url:page,mode:'navigate'},page,{waitUntil:p=>waits.push(p)});
    return {response,settle:()=>Promise.all(waits)}
  };
  const text=async r=>r.type==='error'?null:await r.text();

  // Rete veloce: risponde la rete e la cache si aggiorna.
  next=async()=>new Response('rete');
  let r=await run();assert.equal(await text(r.response),'rete');await r.settle();
  assert.equal(await (await cache.match(page)).text(),'rete');

  // Rete lenta con copia locale: dopo il limite risponde la cache, poi la rete la aggiorna.
  let release;next=()=>new Promise(ok=>release=ok);
  const started=Date.now();r=await run();
  assert.equal(await text(r.response),'rete');assert(Date.now()-started<1000);
  release(new Response('nuova'));await r.settle();
  assert.equal(await (await cache.match(page)).text(),'nuova');

  // Apertura con copia locale: risponde subito anche se la rete non risponde mai, e in background la cache si aggiorna.
  next=()=>new Promise(ok=>release=ok);
  let waited=false;const timeout=sw.setTimeout;sw.setTimeout=(...a)=>{waited=true;return timeout(...a)};
  r=await open();sw.setTimeout=timeout;
  assert.equal(await text(r.response),'nuova');assert(!waited,'l’apertura non deve aspettare la rete');
  release(new Response('nuova'));await r.settle();
  next=async()=>new Response('seguente');
  r=await open();assert.equal(await text(r.response),'nuova');await r.settle();
  r=await open();assert.equal(await text(r.response),'seguente');await r.settle();
  next=async()=>new Response('errore',{status:503});
  r=await open();assert.equal(await text(r.response),'seguente');await r.settle();
  assert.equal(await (await cache.match(page)).text(),'seguente');
  next=async()=>{throw new TypeError('offline')};
  r=await open();assert.equal(await text(r.response),'seguente');
  await cache.put(page,new Response('nuova'));

  // Intestazioni arrivate e contenuto fermo a metà: il limite vale per tutto il file.
  next=async()=>new Response(new ReadableStream({start(c){c.enqueue(new TextEncoder().encode('metà'))}}));
  r=await run();assert.equal(await text(r.response),'nuova');
  assert.equal(await (await cache.match(page)).text(),'nuova');

  // Rete assente: risponde subito la copia locale.
  next=async()=>{throw new TypeError('offline')};
  r=await run();assert.equal(await text(r.response),'nuova');

  // Errore del server: resta la copia locale e la cache non cambia.
  for(const status of [404,503]){
    next=async()=>new Response('errore',{status});
    r=await run();assert.equal(await text(r.response),'nuova');await r.settle();
    assert.equal(await (await cache.match(page)).text(),'nuova')
  }

  // Senza copia locale una rete lenta va comunque attesa.
  entries.clear();
  next=()=>new Promise(ok=>setTimeout(()=>ok(new Response('tardiva')),80));
  r=await run();assert.equal(await text(r.response),'tardiva');await r.settle();

  // Primo avvio, ancora senza copia: l'apertura arriva dalla rete.
  entries.clear();next=async()=>new Response('prima');
  r=await open();assert.equal(await text(r.response),'prima');await r.settle();

  // Senza copia locale si vede la risposta del server.
  entries.clear();next=async()=>new Response('errore',{status:503});
  r=await run();assert.equal(r.response.status,503);

  // Né rete né cache: errore di rete, mai una pagina sbagliata.
  entries.clear();next=async()=>{throw new TypeError('offline')};
  r=await run();assert.equal(r.response.type,'error');
  // Librerie con versione nel nome: dalla copia locale senza toccare la rete, che serve solo la prima volta.
  entries.clear();let calls=0;const fixed=scope+'vendor/pdfjs-3.11.174.min.js';
  const local=async()=>{const waits=[],r=await sw.localFirst(new Request(fixed),fixed,'x',{waitUntil:p=>waits.push(p)});await Promise.all(waits);return r};
  next=async()=>{calls++;return new Response('errore',{status:503})};
  assert.equal((await local()).status,503);assert.equal(entries.size,0);
  next=async()=>{calls++;return new Response('libreria')};
  assert.equal(await (await local()).text(),'libreria');assert.equal(await (await local()).text(),'libreria');assert.equal(calls,2);
  // Il motore che legge il testo nelle foto passa solo con la sua impronta; gli altri file della CDN restano leggibili.
  const cdn='https://cdn.jsdelivr.net/npm/',lib=sw.cdnRequest(new Request(cdn+'tesseract.js@7.0.0/dist/worker.min.js',{mode:'no-cors'}));
  assert.equal(lib.mode,'cors');assert(lib.integrity.startsWith('sha384-'));
  assert(sw.cdnRequest(new Request(cdn+'@tesseract.js-data/ita@1.0.0/4.0.0_best_int/ita.traineddata.gz')).integrity.startsWith('sha384-'));
  const other=sw.cdnRequest(new Request(cdn+'altro@1.0.0/x.js',{mode:'no-cors'}));
  assert.equal(other.mode,'cors');assert.equal(other.integrity,'');
  console.log('check_sw_network OK');
})().catch(e=>{console.error(e);process.exit(1)});
