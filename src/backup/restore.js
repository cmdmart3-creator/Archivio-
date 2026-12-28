// I frammenti restano disponibili per 24 ore anche tra due importazioni.
async function clearChunks(){
  const now=Date.now();
  await tx('blobs','readwrite',s=>{
    const req=s.openCursor(IDBKeyRange.bound('__c:','__c;'));
    req.onsuccess=()=>{const c=req.result;if(!c)return;if(!(c.value.until>now))c.delete();c.continue()}
  })
}
async function stageChunk(key,value){
  await put('blobs',{value,until:Date.now()+86400000},'__c:'+key)
}
async function readChunk(key){
  const c=await get('blobs','__c:'+key);return c&&c.until>Date.now()?c.value:null
}
// Mezza emoji (surrogato isolato) diventa U+FFFD nei file dello ZIP, ma resta intatta nell'indice JSON.
const zpart=s=>s.replace(/[\p{Cs}\uFFFD]+/gu,'\uFFFD');
const zsame=(a,b)=>a===b||zpart(a)===zpart(b);
const zfile=(zip,path)=>zip.file(path)||zip.file(path.replace(/\p{Cs}/gu,'\uFFFD'));
// password per i backup cifrati
/* Resta aperta finché la password non va bene: check la prova e risponde true quando si può proseguire.
   Se è sbagliata il campo trema e il messaggio lo dice, senza chiudere e riaprire la finestra. Annulla vale null. */
function askPass(wrong,check){return new Promise(res=>{
  const d=$('#pdlg'),i=$('#pIn'),m=$('#pM');let run=null;clearTimeout(d._t);
  const say=bad=>{m.textContent=bad?'Password sbagliata: riprova.':'I backup sono cifrati: scrivi la password.';m.classList.toggle('bad',bad);i.setAttribute('aria-invalid',bad)};
  say(wrong);i.value='';
  d.hidden=false;d.classList.remove('out');void d.offsetWidth;d.classList.add('in');setTimeout(()=>i.focus(),60);
  const done=v=>{$('#pOk').onclick=$('#pNo').onclick=$('#pBg').onclick=i.onkeydown=i.oninput=null;i.blur();d.classList.remove('in','busy');d.classList.add('out');clearTimeout(d._t);d._t=setTimeout(()=>{d.hidden=true;d.classList.remove('out')},220);
    Promise.resolve(run).then(()=>res(v))};   // annullando a metà prova si aspetta che finisca
  const go=async()=>{
    if(run)return;
    const v=i.value;d.classList.add('busy');run=check(v);
    const ok=await run;run=null;if(!i.onkeydown)return;   // annullata nel frattempo
    d.classList.remove('busy');if(ok){done(v);return}
    say(true);i.value='';i.focus();
    if(!flowStill())i.animate([0,-7,6,-4,2,0].map(x=>({translate:x+'px'})),{duration:340,easing:'ease-out'})
  };
  $('#pOk').onclick=go;$('#pNo').onclick=$('#pBg').onclick=()=>done(null);i.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();go()}};
  i.oninput=()=>{if(i.getAttribute('aria-invalid')==='true')say(false)}
})}
function lastLabel(){const a=backupAge();$('#vLast').textContent=a===null?'Mai':a===0?'Oggi':a===1?'Ieri':a+' giorni fa'}
$('#bImport').addEventListener('click',()=>$('#zin').click());
let IMPORTING=false;
$('#zin').addEventListener('change',async e=>{if(TGRUN||BKRUN){e.target.value='';toast(TGRUN?'Attendi la fine dell’invio':'Attendi la fine del backup');return}if(IMPORTING){e.target.value='';toast('Importazione già in corso');return}IMPORTING=true;try{await importFiles(e)}finally{KEYS.clear();$('#pIn').value='';IMPORTING=false;setTimeout(bgPump,1500)}});
// Le cartelle eliminate dopo un backup completo tornano solo se lo chiedi: colori, regole Smart, nota ed elementi che ora non ne hanno un'altra.
async function reviveFolders(lost){
  const list=[...lost.values()].map(x=>({...x,cur:FOLDERS.get(x.f.id)})).filter(x=>x.cur?.del);if(!list.length)return 0;
  const one=list.length===1,names=list.slice(0,3).map(x=>'«'+x.f.name+'»').join(', ')+(list.length>3?EN?andMore(list.length-3):' e altre '+(list.length-3):'');
  if(!await askNext({title:one?'Ripristina cartella':'Ripristina cartelle',n:list.length,ok:'Ripristina',
    sub:(one?'cartella eliminata':'cartelle eliminate')+' dopo questo backup: '+names+'. '+(one?'Torna con i suoi elementi, tranne quelli che hai già spostato altrove.':'Tornano con i loro elementi, tranne quelli che hai già spostato altrove.')+(list.some(x=>x.ids.some(id=>items.get(id)?.trashedAt))?' Quelli nel cestino ci restano.':'')}))return 0;
  const back=list.filter(x=>FOLDERS.get(x.f.id)?.del);
  if(!back.length||!fPutAll(back.map(x=>[x.f,x.cur])))return -1;
  const home=new Map(back.flatMap(x=>x.ids.map(id=>[id,x.f.id])));
  try{await changeFolders([...home.keys()],(cur,id)=>cur?null:home.get(id))}catch(e){fAuto();return -1}
  fAuto();return back.length
}
async function importFiles(e){
  // prima i backup completi (.zip), poi i .arcv in ordine di data e di parte
  const fs=[...e.target.files].sort((a,b)=>(/\.zip$/i.test(b.name)-/\.zip$/i.test(a.name))||a.name.localeCompare(b.name,LC,{numeric:true}));e.target.value='';if(!fs.length)return;
  // Gli elementi in attesa di «Annulla» sono ancora nell'archivio: senza cancellarli ora, la copia non li rimetterebbe.
  await voidRun?.commit();
  let n=0,upd=0,gone=0,miss=0,pass=null,tries=0,wrote=false,man=null;const bad=[],T=$('#toast'),missing=new Set(),pending=new Map(),seen=new Map(),deletions=new Map();let half=0,fixed=0,foldersChanged=false,prefs=null;
  const lost=new Map();let lostAt=-1;   // cartelle vive nel backup completo più recente fra quelli scelti
  const validId=id=>typeof id==='string'&&/^[\w-]{1,80}$/.test(id);
  const ok=it=>it&&validId(it.id)&&['image','video','pdf','text','doc','note'].includes(it.kind);
  const stamp=i=>Number(i.modAt||i.updatedAt||i.addedAt)||0,NOW=Date.now();
  async function restore(it,at,blob,thumb,keys=[]){
    const id=it.id,cur=await get('items',id);
    // Un ID non passa da nota a file o viceversa. Un indice incoerente non deve sostituire i dati locali.
    if(cur&&(cur.kind==='note')!==(it.kind==='note')){bad.push(id);return}
    const update=!cur||stamp(it)>stamp(cur)||(seen.has(id)&&stamp(it)===stamp(cur)&&at>seen.get(id));
    const use=update?it:cur;
    let repair=false;
    if(use.kind!=='note'){
      const old=cur?await get('blobs',id):null;
      repair=!fitsBlob(old,use)||!await blobReadable(old);
      if(repair&&(!fitsBlob(blob,it)||!fitsBlob(blob,use))){missing.add(id);return}
    }
    missing.delete(id);
    if(update||repair){
      let changed=false;
      await tx(['items','blobs','thumbs'],'readwrite',tr=>{
        const s=tr.objectStore('items'),q=s.get(id);
        q.onsuccess=()=>{
          if(JSON.stringify(q.result)!==JSON.stringify(cur))return;
          if(repair)tr.objectStore('blobs').put(blob,id);
          if(repair&&thumb)tr.objectStore('thumbs').put(thumb,id);
          s.put(use);changed=true
        }
      });
      if(!changed){bad.push(it.name||id);return}
      if(update){seen.set(id,at);if(cur)upd++;else n++}
      if(repair&&cur){fixed++;PAPER.forget(id)}
      if(repair&&thumb){if(thumbs.has(id))URL.revokeObjectURL(thumbs.get(id));thumbs.set(id,URL.createObjectURL(thumb))}
      items.set(id,use);wrote=true;
    }
    if(keys.length)await tx('blobs','readwrite',s=>{for(const k of keys)s.delete('__c:'+k)});
  }
  try{
    toast('Importo…',null,0);tprog(0);const Z=await jszip();
    for(let fi=0;fi<fs.length;fi++){
      const f=fs[fi];$('#tm').textContent=fs.length>1?'Importo '+(fi+1)+' di '+fs.length+'…':'Importo…';tprog(fi/fs.length);
      let buf;try{buf=await f.slice(0,34).arrayBuffer();if(isEnc(buf))buf=await f.arrayBuffer();else buf=null}catch(err){bad.push(f.name);continue}
      if(buf){
        let out=null;const tc=tgCfg(),own=tc&&LS.get('archivio.tgKey')&&b64e(new Uint8Array(buf,5,16))===tc.salt;
        if(own){try{out=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(buf,21,12)},await aesKey(b64d(LS.get('archivio.tgKey'))),new Uint8Array(buf,33))}catch(err){bad.push(f.name);continue}}
        // Vero quando non serve più chiedere: file aperto, danneggiato o terzo errore.
        let over=false;
        const attempt=async v=>{
          try{out=await decBuf(buf,v);pass=v}
          catch(err){if(err.message==='danneggiato'){pass=v;over=true}else{pass=null;over=++tries>=3}}
          return !!out||over
        };
        if(!out&&(pass===null||!await attempt(pass))){
          if(await askPass(tries>0,attempt)===null)throw new Error('annullato');
          T.classList.add('on')
        }
        if(!out)bad.push(f.name);
        tries=0;
        if(!out)continue;buf=out;
      }
      let zip,j;
      try{
        zip=!buf&&await bkZipOpen(f)||await Z.loadAsync(buf||await f.arrayBuffer(),{checkCRC32:true});buf=null;
        const mf=zip.file('_archivio/archivio.json')||zip.file('archivio.json');
        j=JSON.parse(await mf.async('string'));if(!Array.isArray(j.items))throw Error();
        // Controlla l'indice prima di scrivere. Una copia parziale può elencare in all anche file esclusi.
        for(const list of [j.deleted,j.all]){
          if(list!=null&&(!Array.isArray(list)||!list.every(validId)))throw Error();
        }
        const deleted=new Set(j.deleted||[]);
        if(j.all?.some(id=>deleted.has(id)))throw Error();
        const ids=new Set(),paths=new Set([mf.name]);
        for(const it of j.items){
          if(!ok(it)||ids.has(it.id)||deleted.has(it.id))throw Error();
          if(it.name!=null&&typeof it.name!=='string'||it.type!=null&&typeof it.type!=='string')throw Error();
          if(it.chunks!=null&&(!Number.isSafeInteger(it.chunks)||it.chunks<1||it.chunks>4096||it.metaOnly))throw Error();
          ids.add(it.id);
          if(it.kind==='note'&&(typeof it.body!=='string'||it.note||it.metaOnly||it.chunks))throw Error();
          if(it.metaOnly||it.chunks||it.kind==='note'&&!it.zipPath)continue;
          const entry=it.zipPath?zfile(zip,it.zipPath):zip.file('files/'+it.id);
          if(!entry||paths.has(entry.name))throw Error();
          paths.add(entry.name);
          if(it.kind==='note'&&!zsame(await entry.async('string'),it.body))throw Error()
        }
      }
      catch(err){bad.push(f.name);continue}
      const at=Number(j.at)||0;
      // Le cartelle prima dei file: pesano poco e devono restare anche se lo spazio finisce a metà.
      if(!j.delta&&at>=lostAt&&Array.isArray(j.folders)){
        lost.clear();lostAt=at;
        for(const raw of j.folders){const f=fClean(raw);if(f&&!f.del&&FOLDERS.get(f.id)?.del)lost.set(f.id,{f,ids:f.smart?[]:j.items.filter(it=>it.folderId===f.id).map(it=>it.id)})}
      }
      if(Array.isArray(j.folders)){
        const prev=new Map(FOLDERS);let changed=false;
        for(const raw of j.folders){
          const f=fClean(raw);if(!f)continue;
          const cur=FOLDERS.get(f.id);
          if(!cur||f.modAt>cur.modAt){FOLDERS.set(f.id,f);changed=true}
        }
        if(changed){
          if(fSave()){wrote=true;foldersChanged=true}
          else{FOLDERS.clear();for(const [id,f] of prev)FOLDERS.set(id,f);bad.push('Cartelle')}
        }
      }
      // pezzi dei file grandi: messi da parte finché non arrivano tutti
      const chunks=new Set();
      for(const ze of zip.file(/^_archivio\/pezzi\/[\w-]+\/\d+$/)){
        const [, ,id,q]=ze.name.split('/');
        await stageChunk(id+':'+q,new Blob([await ze.async('arraybuffer')]));
        chunks.add(id);
      }
      for(const it of j.items){
        if(Array.isArray(it.related)){
          it.related=[...new Set(it.related.filter(id=>typeof id==='string'&&/^[\w-]{1,80}$/.test(id)&&id!==it.id))]
        }else delete it.related;
        for(const k of ['links','excluded']){
          if(Array.isArray(it[k]))it[k]=it[k].filter(id=>typeof id==='string'&&FID.test(id));else delete it[k]
        }
        // Dati di scatto del tipo sbagliato impedirebbero di aprire la foto.
        const ex=it.exif;if(ex&&!(typeof ex==='object'&&['make','model','lens'].every(k=>ex[k]===undefined||typeof ex[k]==='string')&&['f','t','iso','fl','fl35'].every(k=>ex[k]===undefined||Number.isFinite(ex[k]))))delete it.exif;
        delete it.pending;delete it.p;if(it.memo!==undefined&&(typeof it.memo!=='string'||it.kind==='note'))delete it.memo;if(it.folderId!==undefined&&!(typeof it.folderId==='string'&&FID.test(it.folderId)))delete it.folderId;
        const zp=it.zipPath,mo=it.metaOnly,nch=+it.chunks||0;
        ['zipPath','metaOnly','chunks','deletedAt','trashedAt'].forEach(x=>delete it[x]);
        if(it.kind==='note'){await restore(it,at);continue}
        const tb=zip.file('_archivio/anteprime/'+it.id+'.jpg')||zip.file('thumbs/'+it.id),t=tb?new Blob([await tb.async('arraybuffer')],{type:'image/jpeg'}):null;
        if(nch){
          await stageChunk(it.id+':meta',{it,at,t,nch});chunks.add(it.id);continue
        }
        const fb=!mo&&(zp?zfile(zip,zp):zip.file('files/'+it.id));
        const blob=fb?new Blob([await fb.async(fb.length>64*1048576?'blob':'arraybuffer')],{type:it.type||''}):null;
        if(fb&&!fitsBlob(blob,it)){bad.push(it.name||f.name);continue}
        await restore(it,at,blob,t);
        if(mo&&missing.has(it.id)&&(!pending.has(it.id)||stamp(it)>stamp(pending.get(it.id).it)))pending.set(it.id,{it,at});
      }
      for(const id of chunks){
        const info=await readChunk(id+':meta');
        if(!info){missing.add(id);continue}
        const {it,at,t,nch}=info,keys=Array.from({length:nch},(_,q)=>id+':'+q);
        const ps=await Promise.all(keys.map(readChunk));
        if(!ps.every(Boolean)){missing.add(id);continue}
        await restore(it,at,new Blob(ps,{type:it.type||''}),t,[...keys,id+':meta']);
      }
      if(j.prefs&&(!prefs||at>=prefs.at))prefs={at,raw:j.prefs};
      if(j.final===false)half=Math.max(half,at);
      if(Array.isArray(j.all)&&(!man||at>=man.at))man={at,ids:new Set(j.all)};
      for(const id of (Array.isArray(j.deleted)?j.deleted:[]))deletions.set(id,Math.max(at,deletions.get(id)||0));
    }
    for(const {it,at} of pending.values())await restore(it,at);
    for(const [id,at] of deletions){
      // Una copia successiva può aver reinserito la voce con il modAt originale.
      if(man&&man.at>at&&man.ids.has(id))continue;
      const it=await get('items',id);
      if(it&&!it.trashedAt&&stamp(it)<=at){
        let up;
        await tx('items','readwrite',s=>{
          const q=s.get(id);q.onsuccess=()=>{
            if(JSON.stringify(q.result)!==JSON.stringify(it))return;
            up={...it,trashedAt:NOW,modAt:at};s.put(up)
          }
        });
        if(up){items.set(id,up);gone++;wrote=true}
      }
    }
    await clearChunks();
    if(man)await tx('blobs','readonly',s=>{
      for(const id of man.ids){
        const it=items.get(id);
        if(!it)missing.add(id);
        else if(it.kind!=='note')onRead(s.get(id),blob=>{if(!fitsBlob(blob,it))missing.add(id)})
      }
    });
    // Un file iniziato a pezzi e poi eliminato non serve più: conta solo ciò che è nell'ultimo elenco completo.
    if(man&&man.at>=half)for(const id of missing)if(!man.ids.has(id))missing.delete(id);
    miss=missing.size;
    T.classList.remove('prog');render();
    $('#tm').textContent='Contenuti importati';
    const revived=await reviveFolders(lost);if(revived>0){wrote=true;render()}else if(revived<0)bad.push('Cartelle');
    const pr=prefs?await prefsRestore(prefs.raw,prefs.at):'';if(pr==='errore')bad.push('Impostazioni');
    const s=[pr==='ok'?'Impostazioni ripristinate':'',revived>0?(revived===1?'Cartella ripristinata':revived+' cartelle ripristinate'):foldersChanged?'Cartelle aggiornate':'',fixed?fixed+(fixed===1?' file riparato':' file riparati'):'',n?(n===1?'Importato 1 elemento':'Importati '+n+' elementi'):'',upd?upd+(upd===1?' aggiornato':' aggiornati'):'',gone?gone+' nel cestino':'',miss?miss+(miss===1?' file mancante':' file mancanti')+' · seleziona tutte le parti e i backup precedenti (frammenti conservati per 24 ore)':'',half&&!(man&&man.at>=half)?'Manca l’ultima parte della copia':'',bad.length?bad.length+(bad.length===1?' file danneggiato o non valido':' file danneggiati o non validi')+' · '+lostNames(bad):''].filter(Boolean);
    const part=miss||bad.length||half&&!(man&&man.at>=half);
    (s.length&&!part?toastDone:toast)(s.length?s.join(' · '):'Niente di nuovo da importare',null,part?6000:undefined);
  }catch(err){clearChunks().catch(()=>{});T.classList.remove('prog');if(wrote)render();
    const m=err&&err.message;toast(m==='annullato'?'Importazione annullata'+(n?' · importati '+n+' elementi':''):m==='password'?'Password sbagliata: importazione interrotta':m==='zip'?'Libreria ZIP non disponibile. Riapri Archivio online.':'Importazione interrotta'+(n?': importati '+n+' elementi':'')+'. Spazio o memoria insufficienti?',null,5000)}
}
