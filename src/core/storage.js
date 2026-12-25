/* ---------- archivio sul dispositivo (IndexedDB) ---------- */
let db;
// Elementi caricati in memoria. La connessione può chiudersi in seguito: tx() la riapre da sola.
let BOOTED=false;
function openDB(){return new Promise((res,rej)=>{const r=indexedDB.open('archivio',1);r.onupgradeneeded=()=>{const d=r.result;d.createObjectStore('items',{keyPath:'id'});d.createObjectStore('blobs');d.createObjectStore('thumbs')};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
function hookDB(d){d.onclose=()=>{if(db===d)db=null};d.onversionchange=()=>{d.close();if(db===d)db=null};return d}
let DBP=null;
// quiet: scrittura ricavata dai file (testo, dati di scatto), non una modifica dell'utente: la copia pronta resta valida.
async function tx(store,mode,fn,quiet=false){
  // Riapri una connessione chiusa dal browser solo prima di iniziare il lavoro.
  // Una volta invocato, il callback non deve mai essere eseguito una seconda volta.
  let t;
  for(let attempt=0;;attempt++){
    if(!db){
      DBP??=openDB().then(hookDB).finally(()=>{DBP=null});
      db=await DBP
    }
    try{t=db.transaction(store,mode);break}
    catch(e){
      if(attempt||e?.name!=='InvalidStateError')throw e;
      db=null
    }
  }
  return new Promise((resolve,reject)=>{
    let result;
    t.oncomplete=()=>{
      // La scrittura è già confermata, anche se l'aggiornamento della UI fallisce.
      resolve(result);
      if(!quiet&&mode==='readwrite'&&t.objectStoreNames.contains('items')){
        LS.set('archivio.revision',uid());backupChanged()
      }
    };
    t.onabort=()=>reject(t.failure||t.error||new DOMException('Transazione annullata','AbortError'));
    try{
      const req=fn(Array.isArray(store)?t:t.objectStore(store));
      if(req)req.onsuccess=()=>{result=req.result}
    }catch(e){t.failure=e;try{t.abort()}catch(_){reject(e)}}
  })
}
// Le letture e le scritture correlate devono restare nella stessa transazione.
function onRead(req,fn){
  req.onsuccess=()=>{try{fn(req.result)}catch(e){req.transaction.failure=e;req.transaction.abort()}}
}
function conflict(){return new DOMException('Elemento modificato in un’altra scheda. Riapri Archivio.','ConflictError')}
function checkVersion(cur,prev){
  if(!!cur!==!!prev||cur&&(cur.modAt!==prev.modAt||cur.trashedAt!==prev.trashedAt||cur.body!==prev.body))throw conflict()
}
const nextStamp=it=>Math.max(Date.now(),(Number(it?.modAt)||0)+1);
const backupSnapshot=async()=>(await tx('items','readonly',s=>s.getAll())).filter(i=>!i.deletedAt&&live(i));
async function put(st,v,k){
  if(st!=='items')return tx(st,'readwrite',s=>k===undefined?s.put(v):s.put(v,k));
  const prev=items.get(v.id);
  await tx(st,'readwrite',s=>{
    onRead(s.get(v.id),cur=>{
      checkVersion(cur,prev);
      v.modAt=nextStamp(cur);
      // Conserva l'indicizzazione completata mentre era aperto l'editor.
      if(cur)for(const field of ['text','ocr','ocrTry','exif','exv','takenAt','pdfIndex','docIndex','textPartial']){
        if(cur[field]!==undefined&&v[field]===prev[field])v[field]=cur[field]
      }
      s.put(v)
    })
  });
  return v.id
}
const get=(st,k)=>tx(st,'readonly',s=>s.get(k));

const items=new Map();
// All'avvio contiene i Blob: l'indirizzo si crea la prima volta che l'anteprima si mostra.
const thumbs=new class extends Map{get(id){let u=super.get(id);if(u instanceof Blob)this.set(id,u=URL.createObjectURL(u));return u}made(id){return !(super.get(id) instanceof Blob)}};
let filter='all',PREVF='all';
