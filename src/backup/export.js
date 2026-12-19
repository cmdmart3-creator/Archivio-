/* ---------- impostazioni e backup ---------- */
function trashLabel(){const t=[...items.values()].filter(inTrash),all=[...items.values()].filter(i=>i.trashedAt);$('#vTrash').textContent=t.length?t.length+' · '+fmtSize(all.reduce((a,i)=>a+(i.size||0),0)):'Vuoto'}
$('#bTrash').addEventListener('click',()=>{closeSheet($('#settings'));TRASH=true;ARCH=false;CAL=false;filter='all';if(SEL.on)endSel();render();window.scrollTo({top:0})});
$('#ocrT').addEventListener('change',e=>{LS.set('archivio.ocr',e.target.checked?'1':'0');ocrStatus();if(e.target.checked)setTimeout(bgPump,300)});
$('#bSet').addEventListener('click',async()=>{openSheet($('#settings'));bkUI();bkRefreshRoute();tgUI();$('#vCount').textContent=liveItems().length;trashLabel();$('#ocrT').checked=ocrOn();ocrStatus();$('#vVer').textContent='Archivio · versione '+VERSION;lastLabel();try{const e=await navigator.storage.estimate();$('#vSpace').textContent=fmtSize(e.usage||0)}catch(err){$('#vSpace').textContent='–'}});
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
function backupAge(){const t=+LS.get('archivio.lastBackup')||0;return t?Math.floor((Date.now()-t)/864e5):null}
let BK=null,BKRUN=null,bkRev=0;
function backupChanged(){bkRev++;if(BK)bkUI()}
function fitsBlob(b,it){return b instanceof Blob&&(it.size==null||b.size===Number(it.size))}
const lostNames=a=>a.slice(0,3).join(', ')+(a.length>3?' e altri '+(a.length-3):'');
// Il file ZIP è conservato esclusivamente in una cache locale separata.
const BK_CACHE='archivio-backup-ready-v1',BK_KEY='archivio.backupPronto',BK_TTL=864e5;
const bkPrefix=()=>new URL('./__backup_local__/',location.href).href;
const bkStamp=()=>[LS.get('archivio.revision')||'',LS.get('archivio.folders')||''];
const bkFresh=b=>b.rev===bkRev&&(!b.stamp||b.stamp.every((v,i)=>v===bkStamp()[i]));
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
      url:URL.createObjectURL(blob),file:bkFile(blob,record.name),cachePath:record.path,localURL:local?record.path:null,downloadStarted:record.downloadStarted===true,status:record.diskToken?'ZIP recuperato su disco. Scegli come salvarlo.':'ZIP recuperato. Tocca Rigenera ZIP per usare il nuovo metodo su disco.'};
    bkUI();if(db)render()
  }catch(e){/* una copia temporanea mancante non impedisce un nuovo backup */}
}
function bkUI(){
  const t=$('#bxT'),sm=$('#bxS'),g=$('#bkGrp'),b=$('#bExport'),dl=$('#bDownload'),alt=$('#bDownloadBlob'),share=$('#bShareBackup'),confirm=$('#bBackupConfirm'),status=$('#bkStatus');
  const ready=!!BK,iosApp=navigator.standalone===true;
  $('#bRegenerateBackup').hidden=!ready;
  dl.hidden=!ready||iosApp&&!BK.localURL&&bkShareSupported(BK);
  alt.hidden=!ready||!BK.localURL||iosApp;share.hidden=!ready||!bkShareSupported(BK);
  confirm.hidden=!ready;confirm.disabled=!ready||!BK.downloadStarted||!!BK.saving;
  status.hidden=!ready;status.textContent=ready?(BK.status||'Salva lo ZIP in File, poi conferma. La copia pronta resta disponibile.'):'';
  if(ready){
    dl.href=BK.localURL||BK.url;dl.download=BK.name;
    $('#bkDownloadHint').textContent=BK.localURL?'Download locale, senza invio online':'Copia ZIP pronta';
    if(BK.localURL){alt.href=BK.url;alt.download=BK.name}else alt.removeAttribute('href');
  }else{dl.removeAttribute('href');alt.removeAttribute('href')}
  b.disabled=!!BKRUN;
  if(BKRUN){t.textContent='Preparo il backup…';sm.textContent=BKRUN.msg||'';sm.hidden=!BKRUN.msg;g.classList.add('ai-on');b.classList.remove('ready')}
  else if(BK){const stale=!bkFresh(BK);t.textContent=stale?'Rigenera backup':BK.bad.length?'Salva copia parziale':'Salva backup';sm.textContent=stale?'Modifiche successive · '+BK.desc:BK.desc;sm.hidden=false;g.classList.remove('ai-on');b.classList.add('ready')}
  else{t.textContent='Esporta backup';sm.hidden=true;g.classList.remove('ai-on');b.classList.remove('ready')}
}
function releaseBackup(b){
  if(BK!==b)return;
  BK=null;
  try{const prior=JSON.parse(LS.get(BK_KEY)||'null');if(prior?.path===b.cachePath)LS.set(BK_KEY,'')}catch(e){}
  // Un download nativo può continuare dopo il ritorno nell'app.
  const url=b.url,path=b.cachePath,token=b.diskToken;
  setTimeout(()=>{if(url)URL.revokeObjectURL(url);if(token)bkDiskDelete(token);else if(path&&typeof caches!=='undefined')caches.open(BK_CACHE).then(c=>c.delete(path)).catch(()=>{})},120000)
}
function finishBackup(b){
  if(BK!==b)return;
  const fresh=bkFresh(b);releaseBackup(b);
  if(b.bad.length)toast('Copia parziale · esclusi '+lostNames(b.bad),doBackup,8000,'Riprova');
  else if(!fresh)toast('Copia esportata senza le ultime modifiche',doBackup,7000,'Rigenera');
  else{LS.set('archivio.lastBackup',Math.max(b.at,+LS.get('archivio.lastBackup')||0));toast('Backup esportato')}
  bkUI();lastLabel();render();
}
function bkRememberAttempt(b){
  b.downloadStarted=true;
  try{
    const record=JSON.parse(LS.get(BK_KEY)||'null');
    if(record?.path&&record.path===b.cachePath){record.downloadStarted=true;LS.set(BK_KEY,JSON.stringify(record))}
  }catch(e){}
}
async function shareBackup(){
  const b=BK;if(!b||b.saving)return;
  if(!bkShareSupported(b)){b.status='Condivisione non disponibile. Tocca Scarica ZIP.';bkUI();return}
  // Non nascondere pulsanti, ridisegnare la Home o cambiare il layout prima del foglio iOS.
  b.saving=true;const attempt=b.shareAttempt=(b.shareAttempt||0)+1;
  const current=()=>BK===b&&b.shareAttempt===attempt;
  // Alcuni iPhone non risolvono la Promise al ritorno dal menu: non lasciare il backup bloccato.
  const timer=setTimeout(()=>{if(current()&&b.saving){
    b.saving=false;b.shareAttempt++;b.status='Lo ZIP è ancora pronto. Riprova o scaricalo direttamente.';bkUI()
  }},20000);
  try{
    const pending=navigator.share({files:[b.file]});
    // Mostra che la richiesta è partita, senza cambiare pulsanti prima della chiamata nativa.
    if(current()){b.status='iOS sta aprendo il menu Condividi…';$('#bkStatus').textContent=b.status}
    await pending;
    if(current()){bkRememberAttempt(b);b.status='Verifica il file in File, poi conferma il salvataggio.'}
  }catch(e){
    if(current())b.status=e?.name==='AbortError'?'iOS ha annullato la condivisione. Lo ZIP è ancora pronto.':'Condivisione non riuscita ('+(e?.name||'errore iOS')+'). Tocca Scarica ZIP.'
  }finally{clearTimeout(timer);if(current()){b.saving=false;bkUI()}}
}
async function saveBackup(){
  const b=BK;if(!b)return;
  if(b.saving){$('#bDownload').click();return}
  if(!bkFresh(b)){releaseBackup(b);bkUI();return doBackup()}
  // Se il Service Worker è pronto, usa il percorso locale; la condivisione è indipendente.
  if((b.localURL&&navigator.standalone!==true)||!bkShareSupported(b)){$('#bDownload').click();return}
  return shareBackup()
}
$('#bExport').addEventListener('click',()=>{if(BK)saveBackup();else doBackup()});
$('#bShareBackup').addEventListener('click',shareBackup);
$('#bRegenerateBackup').addEventListener('click',()=>{
  if(BK&&!BK.saving){releaseBackup(BK);bkUI();doBackup()}
});
function bkDownloadClick(e){
  const b=BK;if(!b){e.preventDefault();return}
  if(b.saving){b.saving=false;b.shareAttempt++}
  bkRememberAttempt(b);
  // Il collegamento è un vero <a>; non alterare href, focus o altezza durante il tocco.
  setTimeout(()=>{if(BK===b)$('#bBackupConfirm').disabled=false},500)
}
$('#bDownload').addEventListener('click',bkDownloadClick);
$('#bDownloadBlob').addEventListener('click',bkDownloadClick);
$('#bBackupConfirm').addEventListener('click',()=>{
  if(BK&&BK.downloadStarted&&!BK.saving)finishBackup(BK)
});
/* nomi dentro gli zip: cartelle leggibili, nomi veri, niente doppioni */
const zclean=n=>{let s=String(n||'').replace(/[\\/:*?"<>|#\u0000-\u001f]/g,'_').replace(/^\.+/,'').trim();const m=s.match(/\.[a-z0-9]{1,6}$/i),e=m?m[0]:'';if(s.length>120)s=s.slice(0,120-e.length)+e;return s.replace(/[. ]+$/,'')};
const znamer=()=>{const used=new Set();return (dir,name)=>{const q=name.lastIndexOf('.'),b=q>0?name.slice(0,q):name,e=q>0?name.slice(q):'';let path=dir+'/'+name,n=2;while(used.has(path.toLowerCase()))path=dir+'/'+b+' ('+(n++)+')'+e;used.add(path.toLowerCase());return path}};
const zdir=it=>{const par=it.note&&items.get(it.note),fo=!par&&folderOf(it);if(fo)return (it.archived?'Archiviati/':'')+'Cartelle/'+(zclean(fo.name).slice(0,40)||'Cartella');return par?(par.archived?'Archiviati/':'')+'Note/'+(zclean(noteTitle(it.note)).slice(0,50)||'Nota')+' - allegati':(it.archived?'Archiviati/':'')+(it.kind==='note'?'Note':isMedia(it)?'Foto e video':'File')};
async function doBackup(){
  if(!$('#settings').classList.contains('on'))$('#bSet').click();
  if(BKRUN||BK)return;
  let writer=null;
  try{
    const rev=bkRev,at=Date.now(),stamp=bkStamp();BKRUN={msg:''};bkUI();const list=await backupSnapshot();
    const tot=list.reduce((t,i)=>t+(i.size||0),0);
    const folders=[...FOLDERS.values()],folderCount=folders.filter(f=>!f.del).length;
    if((!list.length&&!folderCount)||tot>600*1048576&&!await ask({title:'Backup molto grande',sub:fmtSize(tot)+' · potrebbe servire più spazio.',ok:'Prova lo stesso'})){
      BKRUN=null;bkUI();if(!list.length)toast('Niente da salvare');return
    }
    const d=new Date();const name='archivio-backup-'+d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')+'.zip';
    writer=await bkMakeWriter(name);
    // Ogni file viene letto e scritto una sola volta; su iPhone con OPFS non si accumulano gli array in RAM.
    const clean=zclean,uniq=znamer(),meta=[],bad=[];let nf=0,nn=0,i=0;
    for(const it of list){
      i++;BKRUN.msg=i+' di '+list.length;bkUI();
      const dir=zdir(it),date=new Date(it.updatedAt||it.addedAt||Date.now());
      if(it.kind==='note'){
        const first=(String(it.body||'').split('\n').find(l=>l.trim())||'Nota').trim(),path=uniq(dir,(clean(first).slice(0,50)||'Nota')+'.txt');
        await writer.add(path,String(it.body||''),date);meta.push({...it,zipPath:path});nn++;continue
      }
      let blob=null;try{const b=await get('blobs',it.id);if(fitsBlob(b,it))blob=b}catch(e){}
      if(!blob){bad.push(it.name||it.id);continue}
      let fileName=clean(it.name)||'file';if(!/\.[a-z0-9]{1,5}$/i.test(fileName)){const ex={'image/jpeg':'.jpg','image/png':'.png','image/heic':'.heic','video/mp4':'.mp4','video/quicktime':'.mov','application/pdf':'.pdf','text/plain':'.txt'}[it.type];if(ex)fileName+=ex}
      const path=uniq(dir,fileName);await writer.add(path,blob,date);nf++;
      let thumb=null;try{thumb=await get('thumbs',it.id)}catch(e){}
      if(thumb instanceof Blob)await writer.add('_archivio/anteprime/'+it.id+'.jpg',thumb,date);
      meta.push({...it,zipPath:path})
    }
    await writer.add('_archivio/archivio.json',JSON.stringify({v:2,at,items:meta,all:list.map(i=>i.id),folders}),d);
    BKRUN.msg='Chiudo il file ZIP…';bkUI();const out=await writer.finish();
    const what=[folderCount?folderCount+(folderCount===1?' cartella':' cartelle'):'',nf?nf+' file':'',nn?nn+(nn===1?' nota':' note'):''].filter(Boolean).join(' e ');
    const url=URL.createObjectURL(out),file=bkFile(out,name);
    const prepared={rev,at,bad,url,file,stamp,name,diskToken:writer.token,desc:(bad.length?'Esclusi '+lostNames(bad)+' · ':'')+what+' · '+fmtSize(out.size),
      status:writer.token?'ZIP preparato su disco. Tocca Condividi / Salva in File.':'ZIP pronto. Salva il file, poi conferma.'};
    BKRUN.msg='Conservo lo ZIP sul dispositivo…';bkUI();await bkStage(prepared,out);
    BK=prepared;BKRUN=null;bkUI();render();
  }catch(e){
    if(writer)try{await writer.abort()}catch(_){}
    BKRUN=null;bkUI();toast(e?.message==='zip'?'Libreria ZIP non disponibile. Riapri Archivio online.':e?.message==='zip64'?'Backup troppo grande per un unico ZIP.':'Backup non riuscito: controlla lo spazio disponibile.',null,6000)
  }
}
