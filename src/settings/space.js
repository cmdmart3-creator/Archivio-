/* Dettaglio dello spazio: misura ciò che l'app può vedere su questo indirizzo e libera solo i residui di Archivio.
   La stima del browser vale per l'intero indirizzo (origine): su GitHub Pages comprende anche le altre pagine
   pubblicate dallo stesso account. Contenuti, cassaforte e dati di altre pagine non vengono mai cancellati. */
const SPACE_DB=['archivio','archivio-cassaforte'],SPACE_LIB='archivio-lib';
let spaceRun=0,spaceLast=null;
const spaceOwnCache=n=>/^archivio-v\d+$/.test(n);
// Se un aggiornamento è già installato, la cache della versione nuova è quella che serve offline: non è un residuo.
const spaceAppCache=n=>Number(/^archivio-v(\d+)$/.exec(n)?.[1])>=VERSION;
// La cache usata adesso dal service worker: '' se non ce n'è uno, null se è di una versione che non risponde.
async function spaceServing(){
  const worker=(await navigator.serviceWorker?.getRegistration().catch(()=>null))?.active;if(!worker)return '';
  return new Promise(res=>{
    const {port1,port2}=new MessageChannel(),done=v=>{clearTimeout(timer);port1.close();res(v)},timer=setTimeout(()=>done(null),1000);
    port1.onmessage=e=>done(e.data);worker.postMessage({type:'archivio-cache'},[port2])
  })
}
function spacePending(){
  // Una copia di backup ancora valida resta: l'utente potrebbe doverla salvare.
  // Quella in uso conta anche se il suo segno non è stato salvato, per esempio con le preferenze piene.
  if(BK?.cachePath&&!bkExpired(BK))return {path:BK.cachePath,diskToken:BK.diskToken};
  try{const b=JSON.parse(LS.get(BK_KEY)||'null');return b&&b.expires>Date.now()?b:null}catch(e){return null}
}
async function spaceCache(name,skip){
  const out={bytes:0,opaque:0,stale:0,staleBytes:0};
  const cache=await caches.open(name);
  for(const req of await cache.keys()){
    const res=await cache.match(req);if(!res)continue;
    if(res.type==='opaque'){out.opaque++;continue}   // il browser non permette di leggerne il peso
    const len=+res.headers.get('Content-Length'),size=len>0&&name===BK_CACHE?len:(await res.blob()).size;
    out.bytes+=size;
    if(skip&&skip(req.url)){out.stale++;out.staleBytes+=size}
  }
  return out
}
async function spaceDir(dir,depth=0){
  let bytes=0,files=0;
  for await(const [,h] of dir.entries()){
    if(h.kind==='file'){try{bytes+=(await h.getFile()).size;files++}catch(e){}}
    else if(depth<6){const s=await spaceDir(h,depth+1);bytes+=s.bytes;files+=s.files}
  }
  return {bytes,files}
}
// Peso dei dati sigillati della cassaforte, senza sbloccarla e senza crearne il database.
function spaceVault(){
  return new Promise(res=>{
    let req;try{req=indexedDB.open('archivio-cassaforte')}catch(e){res(null);return}
    req.onupgradeneeded=()=>{req.transaction.abort()};
    req.onerror=()=>res(null);
    req.onsuccess=()=>{
      const db=req.result;
      try{
        const get=db.transaction('sealed','readonly').objectStore('sealed').get('data');
        get.onsuccess=()=>{db.close();res(spaceSize(get.result))};
        get.onerror=()=>{db.close();res(null)}
      }catch(e){db.close();res(null)}
    }
  })
}
function spaceSize(v,depth=0){
  if(v==null||depth>8)return 0;
  if(typeof v==='string')return v.length*2;
  if(v instanceof Blob)return v.size;
  if(v instanceof ArrayBuffer)return v.byteLength;
  if(ArrayBuffer.isView(v))return v.byteLength;
  if(typeof v==='object')return Object.values(v).reduce((n,x)=>n+spaceSize(x,depth+1),0);
  return 8
}
async function spaceScan(){
  const pending=spacePending();
  const r={content:archiveContentBytes(),app:null,lib:null,old:0,oldCaches:[],ready:0,left:0,leftFiles:0,vault:null,prefs:0,
    foreign:[],foreignDB:[],scopes:[],opaque:0,usage:null};
  const serving=await spaceServing();
  if('caches' in window){
    for(const name of await caches.keys()){
      if(name===BK_CACHE){
        const c=await spaceCache(name,url=>url!==pending?.path);
        r.ready+=c.bytes-c.staleBytes;r.left+=c.staleBytes;r.leftFiles+=c.stale
      }else if(spaceAppCache(name)||spaceOwnCache(name)&&(serving===null||serving===name)){const c=await spaceCache(name);r.app={bytes:(r.app?.bytes||0)+c.bytes};r.opaque+=c.opaque}
      else if(name===SPACE_LIB){r.lib=await spaceCache(name);r.opaque+=r.lib.opaque}
      else if(spaceOwnCache(name)){const c=await spaceCache(name);r.old+=c.bytes;r.oldCaches.push(name)}
      else{const c=await spaceCache(name);r.foreign.push(['Cache «'+name+'»',c.bytes]);r.opaque+=c.opaque}
    }
  }
  try{
    if(typeof navigator.storage?.getDirectory==='function'){
      const root=await navigator.storage.getDirectory();
      for await(const [name,h] of root.entries()){
        if(name===BK_DISK_DIR&&h.kind==='directory'){
          for await(const [token,sub] of h.entries()){
            const s=sub.kind==='directory'?await spaceDir(sub):{bytes:(await sub.getFile()).size,files:1};
            if(pending?.diskToken===token)r.ready+=s.bytes;else{r.left+=s.bytes;r.leftFiles+=s.files}
          }
        }else{
          const s=h.kind==='directory'?await spaceDir(h):{bytes:(await h.getFile()).size};
          r.foreign.push(['File «'+name+'»',s.bytes])
        }
      }
    }
  }catch(e){}
  try{
    if(typeof indexedDB.databases==='function'){
      const dbs=(await indexedDB.databases()).map(d=>d.name).filter(Boolean);
      r.foreignDB=dbs.filter(n=>!SPACE_DB.includes(n));
      if(dbs.includes('archivio-cassaforte'))r.vault=await spaceVault()
    }
  }catch(e){}
  try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);r.prefs+=(k.length+(localStorage.getItem(k)||'').length)*2}}catch(e){}
  try{
    const own=new URL('./',location.href).href;
    r.scopes=(await navigator.serviceWorker?.getRegistrations?.()||[]).map(x=>x.scope).filter(s=>s!==own)
  }catch(e){}
  r.usage=(await archiveStorageEstimate()).usage;
  return r
}
const spaceFree=r=>r.old+r.left+(r.lib?.bytes||0);
function spaceRender(r){
  const size=n=>storageSize(n).replace(/,0(?= )/,'');
  const row=(label,value,detail='')=>'<div class="row"><span class="rt"><b>'+esc(label)+'</b>'+(detail?'<small>'+esc(detail)+'</small>':'')+'</span><strong>'+esc(value)+'</strong></div>';
  const measured=r.content+(r.app?.bytes||0)+(r.lib?.bytes||0)+r.old+r.ready+r.left+(r.vault||0)+r.prefs+r.foreign.reduce((n,x)=>n+x[1],0);
  const lib=r.lib?size(r.lib.bytes)+(r.lib.opaque?' + '+r.lib.opaque+' non misurabili':''):'–';
  let h='<div class="grp">'
    +row('Foto, file e note',size(r.content),'Compreso il cestino')
    +row('App per l’uso offline',r.app?size(r.app.bytes):'–','Versione '+VERSION)
    +row('Librerie scaricate',lib,'Testo nelle foto, convertitore STEP')
    +(r.vault!==null?row('Cassaforte privata',size(r.vault),'Dati cifrati'):'')
    +row('Copia di backup pronta',r.ready?size(r.ready):'Nessuna')
    +row('Residui di backup',r.left?size(r.left):'Nessuno',r.leftFiles?r.leftFiles+(r.leftFiles===1?' file temporaneo':' file temporanei'):'')
    +row('Versioni precedenti',r.old?size(r.old):'Nessuna')
    +row('Preferenze',size(r.prefs))
    +'</div>';
  const others=r.foreign.map(([n,b])=>row(n,size(b))).concat(r.foreignDB.map(n=>row('Database «'+n+'»','Peso non misurabile')),r.scopes.map(s=>row('Altra app installata',new URL(s).pathname)));
  h+='<h3 class="cgt">Altri dati allo stesso indirizzo</h3>'
    +(others.length?'<div class="grp">'+others.join('')+'</div><p class="fn">Appartengono ad altre pagine pubblicate allo stesso indirizzo. Archivio non li cancella.</p>'
      :'<p class="fn">Nessuno trovato tra i dati che il browser permette di vedere.</p>');
  // Sotto i contenuti, o molto sotto quanto misurato, la stima è incompleta e la differenza non dice nulla.
  const low=r.usage!==null&&(r.usage<r.content||r.usage<measured*.9),gap=r.usage===null||low?null:Math.max(0,r.usage-measured);
  h+='<h3 class="cgt">Confronto</h3><div class="grp">'+row('Misurato da Archivio',size(measured))
    +row('Stima del browser',r.usage===null?'Non disponibile':size(r.usage))
    +(gap===null?'':row('Non spiegato',size(gap)))+'</div>'
    +'<p class="fn">'+(r.usage===null?'Il browser non fornisce una stima: vale quanto misurato da Archivio.'
      :low?'La stima del browser è più bassa di quanto misurato, quindi è incompleta: vale il valore misurato da Archivio.'
      :gap>Math.max(50*1048576,measured)
      ?'La differenza non è leggibile dall’app. Può essere spazio di elementi eliminati che il browser non ha ancora liberato, dati di altre pagine allo stesso indirizzo o un’approssimazione del browser. Se resta, chiudere e riaprire l’app o riavviare il telefono può aiutare il browser a liberarlo.'
      :'La stima del browser è vicina a quanto misurato.')
    +(r.opaque?' I file scaricati da altri siti ('+r.opaque+') sono conteggiati dal browser con un margine che l’app non può leggere.':'')+'</p>';
  const free=spaceFree(r);
  h+='<div class="grp"><button class="row" id="bSpaceClean"'+(free?'':' disabled')+'>'+ico('trash',22)+'<span class="rt"><b>Libera i residui di Archivio</b><small>'
    +(free?'Residui di backup, versioni precedenti e librerie':'Nessun residuo da liberare')+'</small></span><span class="val">'+(free?size(free):'')+'</span></button></div>'
    +'<p class="fn">Le librerie si riscaricano quando servono, con una connessione. Contenuti, cassaforte, copia di backup pronta e dati di altre pagine restano.</p>';
  $('#spaceReport').innerHTML=h
}
async function spaceAnalyze(){
  const run=++spaceRun,b=$('#bSpaceScan'),note=$('#vSpaceScan');
  b.disabled=true;note.textContent='Analisi in corso…';
  try{
    const r=await spaceScan();if(run!==spaceRun)return;
    spaceLast=r;spaceRender(r);note.textContent='Aggiornato ora. Tocca di nuovo per ripetere.'
  }catch(e){if(run===spaceRun){note.textContent='Analisi non riuscita. Riprova.';$('#spaceReport').innerHTML=''}}
  finally{if(run===spaceRun)b.disabled=false}
}
async function spaceClean(){
  const r=spaceLast;if(!r||!spaceFree(r))return;
  if(!await healthAside(()=>ask({title:'Libera spazio',n:null,sub:'Residui di backup, versioni precedenti e librerie scaricate. Contenuti e cassaforte restano.',ok:'Libera'})))return;
  // Il file ZIP in preparazione non è ancora registrato come copia pronta: sembrerebbe un residuo.
  if(BKRUN){$('#vSpaceScan').textContent='Attendi la fine del backup, poi riprova.';return}
  let freed='';
  const pending=spacePending();
  try{
    for(const name of r.oldCaches)await caches.delete(name);
    if(r.lib)await caches.delete(SPACE_LIB);
    if('caches' in window&&(await caches.keys()).includes(BK_CACHE)){
      if(!pending?.path||pending.diskToken)await caches.delete(BK_CACHE);
      else{const c=await caches.open(BK_CACHE);for(const req of await c.keys())if(req.url!==pending.path)await c.delete(req)}
    }
    if(typeof navigator.storage?.getDirectory==='function'){
      const dir=await bkDiskRoot(false).catch(()=>null);
      if(dir){
        if(!pending?.diskToken)await (await navigator.storage.getDirectory()).removeEntry(BK_DISK_DIR,{recursive:true});
        else for await(const [token] of dir.entries())if(token!==pending.diskToken)await dir.removeEntry(token,{recursive:true})
      }
    }
    freed='Liberati '+storageSize(spaceFree(r)).replace(/,0(?= )/,'')+'.'
  }catch(e){freed='Pulizia non completata. Riprova.'}
  await spaceAnalyze();if(healthDialog.open)$('#vSpaceScan').textContent=freed;if(typeof setSummary==='function')setSummary()
}
function spaceReset(){spaceRun++;spaceLast=null;const b=$('#bSpaceScan');if(!b)return;b.disabled=false;$('#vSpaceScan').textContent='App offline, librerie, residui di backup e altre pagine allo stesso indirizzo. Da qui puoi liberare i residui.';$('#spaceReport').innerHTML=''}
$('#bSpaceScan').addEventListener('click',spaceAnalyze);
$('#spaceReport').addEventListener('click',e=>{if(e.target.closest('#bSpaceClean'))spaceClean()});
