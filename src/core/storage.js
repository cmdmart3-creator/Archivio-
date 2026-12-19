/* ---------- archivio sul dispositivo (IndexedDB) ---------- */
let db;
function openDB(){return new Promise((res,rej)=>{const r=indexedDB.open('archivio',1);r.onupgradeneeded=()=>{const d=r.result;d.createObjectStore('items',{keyPath:'id'});d.createObjectStore('blobs');d.createObjectStore('thumbs')};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
function hookDB(d){d.onclose=()=>{if(db===d)db=null};d.onversionchange=()=>{d.close();if(db===d)db=null};return d}
function tx1(store,mode,fn){return new Promise((resolve,reject)=>{
  const t=db.transaction(store,mode);let result;
  t.oncomplete=()=>{
    if(mode==='readwrite'&&t.objectStoreNames.contains('items')){
      backupChanged();LS.set('archivio.revision',uid())
    }
    resolve(result)
  };
  t.onabort=()=>reject(t.failure||t.error||new DOMException('Scrittura annullata','AbortError'));
  try{
    const req=fn(Array.isArray(store)?t:t.objectStore(store));
    if(req)req.onsuccess=()=>{result=req.result}
  }catch(e){t.failure=e;try{t.abort()}catch(_){reject(e)}}
})}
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
let DBP=null;
async function tx(store,mode,fn){for(let k=0;;k++){if(!db){DBP=DBP||openDB().then(hookDB).finally(()=>{DBP=null});db=await DBP}try{return await tx1(store,mode,fn)}catch(e){if(k||!e||e.name!=='InvalidStateError')throw e;db=null}}}
async function put(st,v,k){
  if(st!=='items')return tx(st,'readwrite',s=>k===undefined?s.put(v):s.put(v,k));
  const prev=items.get(v.id);
  await tx(st,'readwrite',s=>{
    onRead(s.get(v.id),cur=>{
      checkVersion(cur,prev);
      v.modAt=nextStamp(cur);
      // Conserva l'indicizzazione completata mentre era aperto l'editor.
      if(cur)for(const field of ['text','ocr','exif','exv','takenAt','pdfIndex']){
        if(cur[field]!==undefined&&v[field]===prev[field])v[field]=cur[field]
      }
      s.put(v)
    })
  });
  return v.id
}
const get=(st,k)=>tx(st,'readonly',s=>s.get(k));

const items=new Map(),thumbs=new Map();
let filter='all',PREVF='all';
