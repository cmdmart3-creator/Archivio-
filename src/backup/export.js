/* ---------- impostazioni e backup ---------- */
function trashLabel(){const t=[...items.values()].filter(inTrash),all=[...items.values()].filter(i=>i.trashedAt);$('#vTrash').textContent=t.length?t.length+' · '+fmtSize(all.reduce((a,i)=>a+(i.size||0),0)):'Vuoto'}
$('#bTrash').addEventListener('click',()=>{closeSheet($('#settings'));TRASH=true;ARCH=false;CAL=false;filter='all';if(SEL.on)endSel();render();window.scrollTo({top:0})});
$('#ocrT').addEventListener('change',e=>{LS.set('archivio.ocr',e.target.checked?'1':'0');ocrStatus();if(e.target.checked)setTimeout(bgPump,300)});
$('#bSet').addEventListener('click',async()=>{openSheet($('#settings'));bkUI();tgUI();$('#vCount').textContent=liveItems().length;trashLabel();$('#ocrT').checked=ocrOn();ocrStatus();$('#vVer').textContent='Archivio · versione '+VERSION;lastLabel();try{const e=await navigator.storage.estimate();$('#vSpace').textContent=fmtSize(e.usage||0)}catch(err){$('#vSpace').textContent='–'}});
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
function bkUI(){
  const t=$('#bxT'),sm=$('#bxS'),g=$('#bkGrp'),b=$('#bExport'),dl=$('#bDownload'),confirm=$('#bBackupConfirm');
  const ready=!!BK&&BK.rev===bkRev,available=ready&&!BK.saving;
  dl.hidden=!available;confirm.hidden=!available||!BK.downloadStarted;
  if(available){dl.href=BK.url;dl.download=BK.name}else dl.removeAttribute('href');
  b.disabled=!!BKRUN||!!(BK&&BK.saving);
  if(BKRUN){t.textContent='Preparo il backup…';sm.textContent=BKRUN.msg||'';sm.hidden=!BKRUN.msg;g.classList.add('ai-on');b.classList.remove('ready')}
  else if(BK){const stale=!ready;t.textContent=stale?'Rigenera backup':BK.saving?'Apro la condivisione…':BK.bad.length?'Salva copia parziale':'Salva backup';sm.textContent=stale?'Le ultime modifiche sono escluse':BK.desc;sm.hidden=false;g.classList.remove('ai-on');b.classList.add('ready')}
  else{t.textContent='Esporta backup';sm.hidden=true;g.classList.remove('ai-on');b.classList.remove('ready')}
}
function releaseBackup(b){
  if(BK!==b)return;
  BK=null;
  // Su iOS il download può partire in ritardo: non revocare subito lo ZIP.
  const url=b.url;setTimeout(()=>URL.revokeObjectURL(url),120000)
}
function finishBackup(b){
  if(BK!==b)return;
  releaseBackup(b);
  if(b.bad.length)toast('Copia parziale · esclusi '+lostNames(b.bad),doBackup,8000,'Riprova');
  else if(b.rev!==bkRev)toast('Copia esportata senza le ultime modifiche',doBackup,7000,'Rigenera');
  else{LS.set('archivio.lastBackup',Math.max(b.at,+LS.get('archivio.lastBackup')||0));toast('Backup esportato')}
  bkUI();lastLabel();render();
}
async function saveBackup(){ // nessun await prima della condivisione nativa
  const b=BK;if(!b||b.saving)return;
  if(b.rev!==bkRev){releaseBackup(b);bkUI();return doBackup()}
  let shareable=false;
  try{shareable=!!b.file&&typeof navigator.share==='function'&&(!navigator.canShare||navigator.canShare({files:[b.file]}))}catch(e){}
  if(!shareable){$('#bDownload').click();return}
  b.saving=true;bkUI();
  try{await navigator.share({files:[b.file]});finishBackup(b)}
  catch(e){
    // Annullamento o rifiuto di iOS: lo ZIP resta pronto per un nuovo tocco.
    if(!e||e.name!=='AbortError')toast('Condivisione non riuscita. Tocca Scarica ZIP.',null,6000)
  }finally{b.saving=false;bkUI()}
}
$('#bExport').addEventListener('click',()=>{if(BK)saveBackup();else doBackup()});
$('#bDownload').addEventListener('click',e=>{
  if(!BK||BK.rev!==bkRev||BK.saving){e.preventDefault();return}
  BK.downloadStarted=true;$('#bBackupConfirm').hidden=false;
  toast('Controlla lo ZIP in File o Download, poi conferma il salvataggio.',null,6000)
  // Lascia al collegamento nativo il download. Non presumere che sia riuscito.
});
$('#bBackupConfirm').addEventListener('click',()=>{
  if(BK&&BK.downloadStarted&&BK.rev===bkRev&&!BK.saving)finishBackup(BK)
});
/* nomi dentro gli zip: cartelle leggibili, nomi veri, niente doppioni */
const zclean=n=>{let s=String(n||'').replace(/[\\/:*?"<>|#\u0000-\u001f]/g,'_').replace(/^\.+/,'').trim();const m=s.match(/\.[a-z0-9]{1,6}$/i),e=m?m[0]:'';if(s.length>120)s=s.slice(0,120-e.length)+e;return s.replace(/[. ]+$/,'')};
const znamer=()=>{const used=new Set();return (dir,name)=>{const q=name.lastIndexOf('.'),b=q>0?name.slice(0,q):name,e=q>0?name.slice(q):'';let path=dir+'/'+name,n=2;while(used.has(path.toLowerCase()))path=dir+'/'+b+' ('+(n++)+')'+e;used.add(path.toLowerCase());return path}};
const zdir=it=>{const par=it.note&&items.get(it.note),fo=!par&&folderOf(it);if(fo)return (it.archived?'Archiviati/':'')+'Cartelle/'+(zclean(fo.name).slice(0,40)||'Cartella');return par?(par.archived?'Archiviati/':'')+'Note/'+(zclean(noteTitle(it.note)).slice(0,50)||'Nota')+' - allegati':(it.archived?'Archiviati/':'')+(it.kind==='note'?'Note':isMedia(it)?'Foto e video':'File')};
async function doBackup(){
  if(!$('#settings').classList.contains('on'))$('#bSet').click();
  if(BKRUN||BK)return;
  try{const rev=bkRev,at=Date.now();BKRUN={msg:''};bkUI();const Z=await jszip();const zip=new Z();const list=await backupSnapshot();
    const tot=list.reduce((t,i)=>t+(i.size||0),0);
    const folders=[...FOLDERS.values()],folderCount=folders.filter(f=>!f.del).length;
    if((!list.length&&!folderCount)||tot>600*1048576&&!await ask({title:'Backup molto grande',sub:fmtSize(tot)+' · potrebbe servire più memoria.',ok:'Prova lo stesso'})){
      BKRUN=null;bkUI();if(!list.length)toast('Niente da salvare');return
    }
    // struttura leggibile: Foto e video / File / Note (+ Archiviati/…), nomi veri; l'indice per reimportare sta in _archivio/
    const clean=zclean,uniq=znamer();
    const meta=[],bad=[];let nf=0,nn=0,i=0;
    for(const it of list){i++;BKRUN.msg=i+' di '+list.length;bkUI();
      const dir=zdir(it),date=new Date(it.updatedAt||it.addedAt||Date.now());
      if(it.kind==='note'){const first=(String(it.body||'').split('\n').find(l=>l.trim())||'Nota').trim();const path=uniq(dir,(clean(first).slice(0,50)||'Nota')+'.txt');zip.file(path,String(it.body||''),{date});meta.push({...it,zipPath:path});nn++;continue}
      let data=null;try{const b=await get('blobs',it.id);if(fitsBlob(b,it))data=await b.arrayBuffer()}catch(e){}
      if(!data){bad.push(it.name||it.id);continue}
      let name=clean(it.name)||'file';if(!/\.[a-z0-9]{1,5}$/i.test(name)){const ex={'image/jpeg':'.jpg','image/png':'.png','image/heic':'.heic','video/mp4':'.mp4','video/quicktime':'.mov','application/pdf':'.pdf','text/plain':'.txt'}[it.type];if(ex)name+=ex}
      const path=uniq(dir,name);zip.file(path,data,{date,binary:true});nf++;
      try{const t=await get('thumbs',it.id);if(t)zip.file('_archivio/anteprime/'+it.id+'.jpg',await t.arrayBuffer(),{binary:true})}catch(e){}
      meta.push({...it,zipPath:path})}
    zip.file('_archivio/archivio.json',JSON.stringify({v:2,at,items:meta,all:list.map(i=>i.id),folders}));
    BKRUN.msg='Creo il file…';bkUI();
    const out=await zip.generateAsync({type:'blob',compression:'STORE'});const d=new Date();const name='archivio-backup-'+d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')+'.zip';
    // la condivisione deve partire da un tocco: il file pronto resta nella riga "Salva backup"
    const what=[folderCount?folderCount+(folderCount===1?' cartella':' cartelle'):'',nf?nf+' file':'',nn?nn+(nn===1?' nota':' note'):''].filter(Boolean).join(' e ');
    const url=URL.createObjectURL(out);let file=null;
    try{file=new File([out],name,{type:'application/zip'})}catch(e){}
    BK={rev,at,bad,url,file,name,desc:(bad.length?'Esclusi '+lostNames(bad)+' · ':'')+what+' · '+fmtSize(out.size)};BKRUN=null;bkUI();render();
  }catch(e){BKRUN=null;bkUI();toast(e&&e.message==='zip'?'Libreria ZIP non disponibile. Riapri Archivio online.':'Backup non riuscito: memoria insufficiente?',null,5000)}
}
