/* ---------- impostazioni e backup ---------- */
function trashLabel(){const t=[...items.values()].filter(inTrash),all=[...items.values()].filter(i=>i.trashedAt&&!VOID.has(i.id));$('#vArc').textContent=liveItems().filter(i=>i.archived&&!i.note).length||'Nessuno';$('#vTrash').textContent=t.length?t.length+' · '+fmtSize(all.reduce((a,i)=>a+(i.size||0),0)):'Vuoto'}
// Il cestino si apre dalle Impostazioni o dagli Archiviati: Indietro riporta da dove si era partiti.
let TRASHFROM='';
function openTrash(from){TRASHFROM=from;TRASH=true;ARCH=false;filter='all';if(SEL.on)endSel();render();window.scrollTo({top:0})}
$('#bArcSet').addEventListener('click',()=>{closeSheet($('#settings'));openArch('set')});
$('#bTrash').addEventListener('click',()=>{closeSheet($('#settings'));openTrash('set')});
$('#ocrT').addEventListener('change',e=>{LS.set('archivio.ocr',e.target.checked?'1':'0');ocrStatus();if(e.target.checked)setTimeout(bgPump,300)});
let settingsStorageRun=0;
async function settingsStorage(){
  const run=++settingsStorageRun,total=archiveContentBytes();
  $('#vContent').textContent=storageSize(total);
  $('#vSpace').textContent=$('#vOther').textContent='–';
  $('#vStorageBar').hidden=true;
  const {usage}=await archiveStorageEstimate();
  if(run!==settingsStorageRun)return;
  const other=archiveOtherBytes(total,usage);
  // Il totale non può essere minore dei contenuti: senza una stima coerente vale il loro peso.
  $('#vSpace').textContent=storageSize(other===null?total:usage);
  $('#vOtherRow').hidden=other===null;
  $('#vSpaceNote').textContent='I contenuti comprendono anche il cestino. '+(other!==null?'Gli altri dati sono una stima del browser.'
    :(usage===null?'Il browser non fornisce una stima':'La stima del browser ('+storageSize(usage)+') è più bassa dei contenuti e non viene usata')+': il totale non comprende l’app e gli altri dati del sito.');
  if(other===null)return;
  $('#vOther').textContent=storageSize(other);
  if(usage>0){
    $('#vStorageFill').style.width=100*total/usage+'%';
    $('#vStorageBar').hidden=false
  }
}
$('#bSet').addEventListener('click',()=>{openSheet($('#settings'));bkUI();bkRefreshRoute();tgUI();$('#vCount').textContent=liveItems().length;trashLabel();$('#ocrT').checked=ocrOn();ocrStatus();$('#vVer').textContent='Archivio · versione '+VERSION;lastLabel();settingsStorage();setSummary()});
$('#setDone').addEventListener('click',()=>closeSheet($('#settings')));
$('#scrim').addEventListener('click',()=>closeSheet($('#settings')));
let zipP=null;
function jszip(){
  if(!zipP)zipP=loadScript('./vendor/jszip.min.js').then(()=>{
    if(!window.JSZip)throw Error();
    return window.JSZip
  }).catch(()=>{zipP=null;throw Error('zip')});
  return zipP
}
const LS={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{localStorage.setItem(k,String(v))}catch(e){}}};
// Giorni di calendario trascorsi: le 23:15 di ieri sono «ieri» anche dopo meno di 24 ore.
function calDays(t){return Math.max(0,Math.round((new Date().setHours(0,0,0,0)-new Date(t).setHours(0,0,0,0))/864e5))}
function backupAge(){const t=+LS.get('archivio.lastBackup')||0;return t?calDays(t):null}
let BK=null,BKRUN=null,bkRev=0;
function backupChanged(){bkRev++;if(BK)bkUI()}
// Un file della dimensione giusta può essere comunque illeggibile: si provano il primo e l'ultimo byte.
const blobReadable=b=>Promise.all(b.size?[b.slice(0,1).arrayBuffer(),b.slice(b.size-1).arrayBuffer()]:[b.arrayBuffer()]).then(()=>true,()=>false);
function fitsBlob(b,it){return b instanceof Blob&&(it.size==null||b.size===Number(it.size))}
const lostNames=a=>a.slice(0,3).join(', ')+(a.length>3?' e altri '+(a.length-3):'');
// Il file ZIP è conservato esclusivamente in una cache locale separata.
const BK_CACHE='archivio-backup-ready-v1',BK_KEY='archivio.backupPronto',BK_TTL=864e5;
const bkPrefix=()=>new URL('./__backup_local__/',location.href).href;
const bkStamp=()=>[LS.get('archivio.revision')||'',(LS.get('archivio.folders')||'')+prefKey(prefsNow())];
const bkExpired=b=>Date.now()-b.at>=BK_TTL;
const bkFresh=b=>!bkExpired(b)&&b.rev===bkRev&&(!b.stamp||b.stamp.every((v,i)=>v===bkStamp()[i]));
const bkFile=(blob,name)=>{try{return blob instanceof File&&blob.name===name?blob:new File([blob],name,{type:'application/zip'})}catch(e){return null}};
const bkShareSupported=b=>{
  try{return !!b.file&&typeof navigator.share==='function'&&(!navigator.canShare||navigator.canShare({files:[b.file]}))}catch(e){return false}
};
function bkWorkerReady(disk=false){
  const worker=navigator.serviceWorker?.controller;
  if(!worker||typeof MessageChannel==='undefined')return Promise.resolve(false);
  return new Promise(resolve=>{
    const channel=new MessageChannel(),done=v=>{clearTimeout(timer);channel.port1.close();resolve(v)};
    const timer=setTimeout(()=>done(false),600);
    const type=disk?'archivio-backup-local-v2':'archivio-backup-local-v1';
    channel.port1.onmessage=e=>done(e.data===type);
    try{worker.postMessage({type},[channel.port2])}catch(e){done(false)}
  })
}
async function bkRefreshRoute(){
  const b=BK;if(!b?.cachePath||b.localURL)return;
  if(await bkWorkerReady(!!b.diskToken)&&BK===b){b.localURL=b.cachePath;if(!b.saving)bkUI()}
}
if(navigator.serviceWorker)navigator.serviceWorker.addEventListener('controllerchange',bkRefreshRoute);
async function bkStage(b,blob){
  try{
    if(b.diskToken){
      const path=bkPrefix()+b.diskToken+'/'+b.name;
      b.cachePath=path;
      LS.set(BK_KEY,JSON.stringify({path,name:b.name,at:b.at,bad:b.bad,desc:b.desc,stamp:b.stamp,expires:b.at+BK_TTL,diskToken:b.diskToken}));
      if(await bkWorkerReady(true))b.localURL=path;
      return
    }
    if(!('caches' in window))return;
    const token=bkToken();
    const path=bkPrefix()+token+'/'+b.name;
    const cache=await caches.open(BK_CACHE);
    const expires=b.at+BK_TTL;
    await cache.put(path,new Response(blob,{headers:{
      'Content-Type':'application/zip','Content-Length':String(blob.size),
      'Content-Disposition':'attachment; filename="'+b.name+'"',
      'Cache-Control':'no-store','X-Archivio-Expires':String(expires),'X-Content-Type-Options':'nosniff','Accept-Ranges':'bytes'
    }}));
    b.cachePath=path;
    LS.set(BK_KEY,JSON.stringify({path,name:b.name,at:b.at,bad:b.bad,desc:b.desc,stamp:b.stamp,expires}));
    if(await bkWorkerReady())b.localURL=path;
  }catch(e){/* quota o cache non disponibile: resta il File in memoria */}
}
async function restorePreparedBackup(){
  if(BK||BKRUN)return;
  bkDiskCleanup();
  try{
    const record=JSON.parse(LS.get(BK_KEY)||'null');
    let cache=null;
    // Rimuovi solo copie temporanee scadute, mai la memoria dell'archivio.
    if('caches' in window)try{
      cache=await caches.open(BK_CACHE);
      for(const request of await cache.keys()){
        if(!request.url.startsWith(bkPrefix()))continue;
        const response=await cache.match(request);
        if(!response||+(response.headers.get('X-Archivio-Expires')||0)<Date.now())await cache.delete(request)
      }
    }catch(e){}
    if(!record||typeof record.path!=='string'||!record.path.startsWith(bkPrefix())||
       !/^archivio-backup-\d{4}-\d{2}-\d{2}\.zip$/.test(record.name)||!Array.isArray(record.stamp)||record.stamp.length!==2||!Array.isArray(record.bad)||record.expires<Date.now())return;
    let blob;
    if(record.diskToken)blob=await bkDiskFile(record.diskToken,record.name);
    else{const response=cache&&await cache.match(record.path);if(response)blob=await response.blob()}
    if(!blob?.size||BK||BKRUN)return;
    const local=await bkWorkerReady(!!record.diskToken);if(BK||BKRUN)return;
    BK={rev:bkRev,stamp:record.stamp,at:record.at,bad:record.bad,name:record.name,desc:record.desc,diskToken:record.diskToken||null,
      url:URL.createObjectURL(blob),file:bkFile(blob,record.name),cachePath:record.path,localURL:local?record.path:null,status:'ZIP recuperato. Tocca il pulsante per salvarlo.'};
    bkUI();render()
  }catch(e){/* una copia temporanea mancante non impedisce un nuovo backup */}
}
function bkUI(){
  const t=$('#bxT'),sm=$('#bxS'),g=$('#bkGrp'),b=$('#bExport'),status=$('#bkStatus');
  airOn(g,!!BKRUN);
  b.classList.toggle('ready',!!BK&&!BKRUN);
  b.disabled=!!BKRUN||!!BK?.saving;
  status.hidden=!BK?.status||!!BKRUN;
  status.textContent=status.hidden?'':BK.status;
  if(BKRUN){t.textContent='Preparo il backup…';sm.textContent=BKRUN.msg||'';sm.hidden=!BKRUN.msg}
  else if(BK){
    const stale=!bkFresh(BK);
    t.textContent=stale?'Crea backup':BK.bad.length?'Salva copia parziale':BK.useDownload||!bkShareSupported(BK)?'Scarica backup':'Salva in File';
    sm.textContent=(!stale?'':bkExpired(BK)?'Copia scaduta · ':'Archivio modificato · ')+BK.desc;sm.hidden=false
  }else{t.textContent='Crea backup';sm.hidden=true}
  setBackup()
}
function releaseBackup(b){
  if(BK!==b)return;
  BK=null;
  try{const prior=JSON.parse(LS.get(BK_KEY)||'null');if(prior?.path===b.cachePath)LS.set(BK_KEY,'')}catch(e){}
  // Un download nativo può continuare dopo il ritorno nell'app.
  const url=b.url,path=b.cachePath,token=b.diskToken;
  setTimeout(()=>{if(url)URL.revokeObjectURL(url);if(token)bkDiskDelete(token);else if(path&&typeof caches!=='undefined')caches.open(BK_CACHE).then(c=>c.delete(path)).catch(()=>{})},120000)
}
// Una copia completa conta come backup quando si tocca Scarica o si conclude Condividi.
function bkMark(b){
  if(b.bad.length)return;
  LS.set('archivio.lastBackup',Math.max(b.at,+LS.get('archivio.lastBackup')||0));lastLabel();setBackup();render()
}
function downloadBackup(b){
  const a=$('#bkFileDownload');
  // Offline il download nativo può non passare dal Service Worker.
  const local=b.localURL&&!b.triedLocal&&navigator.onLine!==false;
  a.href=local?b.localURL:b.url;
  if(local)b.triedLocal=true;
  a.download=b.name;
  a.click();
  b.status='Controlla lo ZIP in File → Download.';
  bkUI();bkMark(b);
}
async function shareBackup(b,automatic){
  b.saving=true;const attempt=b.shareAttempt=(b.shareAttempt||0)+1;
  const current=()=>BK===b&&b.shareAttempt===attempt;
  // Alcune versioni di iOS non risolvono la Promise quando si chiude il menu.
  const timer=setTimeout(()=>{if(current()&&b.saving){
    b.saving=false;b.shareAttempt++;b.useDownload=true;
    b.status='Il menu non ha risposto. Puoi scaricare lo stesso ZIP.';bkUI()
  }},20000);
  try{
    // La chiamata nativa deve avvenire prima di qualsiasi attesa o modifica del layout.
    const pending=navigator.share({files:[b.file]});
    b.status='Nel menu di iOS, scegli Salva in File.';
    bkUI();
    await pending;
    // Vale anche se la scelta della cartella ha richiesto più del tempo limite.
    if(BK===b){
      if(current()||!b.saving){b.useDownload=false;b.status='Lo ZIP resta disponibile. Controlla la copia in File.'}
      bkMark(b);bkUI()
    }
  }catch(e){
    if(current()){
      if(e?.name==='AbortError')b.status='Lo ZIP è ancora pronto.';
      else if(automatic)b.status='ZIP pronto. Tocca Salva in File per aprire il menu.';
      else{b.useDownload=true;b.status='Il menu non si è aperto. Puoi scaricare lo stesso ZIP.'}
    }
  }finally{clearTimeout(timer);if(current()){b.saving=false;bkUI()}}
}
function saveBackup(automatic=false){
  const b=BK;if(!b||b.saving)return;
  if(!bkFresh(b)){
    if(!automatic){releaseBackup(b);bkUI();return doBackup()}
    return
  }
  if(bkShareSupported(b)&&!b.useDownload){
    if(!automatic||navigator.userActivation?.isActive===true)return shareBackup(b,automatic);
  }else if(!automatic)return downloadBackup(b)
}
$('#bExport').addEventListener('click',()=>{if(BK)saveBackup();else doBackup()});
/* nomi dentro gli zip: cartelle leggibili, nomi veri, niente doppioni */
// Non separare i due caratteri UTF-16 di un'emoji: indice e percorso ZIP devono coincidere.
const zcut=(s,n)=>s.slice(0,n).replace(/[\uD800-\uDBFF]$/,'');
const zclean=n=>{let s=String(n||'').replace(/[\\/:*?"<>|#\u0000-\u001f]|\p{Cs}/gu,'_').replace(/^\.+/,'').trim();const m=s.match(/\.[a-z0-9]{1,6}$/i),e=m?m[0]:'';if(s.length>120)s=zcut(s,120-e.length)+e;return s.replace(/[. ]+$/,'')};
const znamer=()=>{const used=new Set();return (dir,name)=>{const q=name.lastIndexOf('.'),b=q>0?name.slice(0,q):name,e=q>0?name.slice(q):'';let path=dir+'/'+name,n=2;while(used.has(path.toLowerCase()))path=dir+'/'+b+' ('+(n++)+')'+e;used.add(path.toLowerCase());return path}};
const zdir=it=>{const par=it.note&&items.get(it.note),fo=!par&&folderOf(it);if(fo)return (it.archived?'Archiviati/':'')+'Cartelle/'+(zcut(zclean(fo.name),40)||'Cartella');return par?(par.archived?'Archiviati/':'')+'Note/'+(zcut(zclean(noteTitle(it.note)),50)||'Nota')+' - allegati':(it.archived?'Archiviati/':'')+(it.kind==='note'?'Note':isMedia(it)?'Foto e video':'File')};
async function doBackup(){
  if(!$('#settings').classList.contains('on'))$('#bSet').click();
  if(BKRUN||BK)return;
  if(IMPORTING){toast('Attendi la fine del ripristino');return}
  let writer=null;
  try{
    const rev=bkRev,at=Date.now(),stamp=bkStamp();BKRUN={msg:''};bkUI();const list=await backupSnapshot();
    const tot=list.reduce((t,i)=>t+(i.size||0),0);
    if(tot>=0xffffffff)throw Error('zip64');
    const folders=[...FOLDERS.values()],folderCount=folders.filter(f=>!f.del).length;
    if((!list.length&&!folderCount)||tot>600*1048576&&!await ask({title:'Backup molto grande',sub:fmtSize(tot)+' · potrebbe servire più spazio.',ok:'Prova lo stesso'})){
      BKRUN=null;bkUI();if(!list.length)toast('Niente da salvare');return
    }
    const d=new Date();const name='archivio-backup-'+d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')+'.zip';
    writer=await bkMakeWriter(name);
    // Ogni file viene letto e scritto una sola volta; su iPhone con OPFS non si accumulano gli array in RAM.
    const clean=zclean,uniq=znamer(),meta=[],bad=[];let nf=0,nn=0,i=0;
    for(const it of list){
      i++;BKRUN.msg=i+' di '+list.length;if(i===1)bkUI();else $('#bxS').textContent=BKRUN.msg;
      const dir=zdir(it),date=new Date(it.updatedAt||it.addedAt||Date.now());
      if(it.kind==='note'){
        const path=uniq(dir,(zcut(clean(itemTitle(it)),50)||'Nota')+'.txt');
        await writer.add(path,String(it.body||''),date);meta.push({...it,zipPath:path});nn++;continue
      }
      let blob=null;try{const b=await get('blobs',it.id);if(fitsBlob(b,it)&&await blobReadable(b))blob=b}catch(e){}
      if(!blob){bad.push(it.name||it.id);continue}
      let fileName=clean(it.name)||'file';if(!/\.[a-z0-9]{1,5}$/i.test(fileName)){const ex={'image/jpeg':'.jpg','image/png':'.png','image/heic':'.heic','video/mp4':'.mp4','video/quicktime':'.mov','application/pdf':'.pdf','text/plain':'.txt'}[it.type];if(ex)fileName+=ex}
      const path=uniq(dir,fileName);await writer.add(path,blob,date);nf++;
      let thumb=null;try{thumb=await get('thumbs',it.id)}catch(e){}
      if(thumb instanceof Blob&&await blobReadable(thumb))await writer.add('_archivio/anteprime/'+it.id+'.jpg',thumb,date);
      meta.push({...it,zipPath:path})
    }
    await writer.add('_archivio/archivio.json',JSON.stringify({v:2,at,items:meta,all:list.map(i=>i.id),folders,prefs:prefsNow()}),d);
    BKRUN.msg='Chiudo il file ZIP…';bkUI();const out=await writer.finish();
    const what=[folderCount?folderCount+(folderCount===1?' cartella':' cartelle'):'',nf?nf+' file':'',nn?nn+(nn===1?' nota':' note'):''].filter(Boolean).join(' e ');
    const url=URL.createObjectURL(out),file=bkFile(out,name);
    const prepared={rev,at,bad,url,file,stamp,name,diskToken:writer.token,desc:(bad.length?'Esclusi '+lostNames(bad)+' · ':'')+what+' · '+fmtSize(out.size),
      status:bad.length?'Copia incompleta: conserva il backup precedente.':''};
    BKRUN.msg='Conservo lo ZIP sul dispositivo…';bkUI();await bkStage(prepared,out);
    BK=prepared;BKRUN=null;bkUI();render();
    if(!bad.length&&$('#settings').classList.contains('on'))saveBackup(true);
  }catch(e){
    if(writer)try{await writer.abort()}catch(_){}
    BKRUN=null;bkUI();toast(e?.message==='zip'?'Libreria ZIP non disponibile. Riapri Archivio online.':e?.message==='zip64'?'Backup troppo grande per un unico ZIP.':'Backup non riuscito: controlla lo spazio disponibile.',null,6000)
  }
}
