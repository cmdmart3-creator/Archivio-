/* Stato dell’archivio. Le scansioni leggono i dati senza modificare IndexedDB. */
const healthDialog=$('#healthDialog'),duplicatePrompt=$('#duplicatePrompt');
const healthPiece=1024*1024;
const healthSize=storageSize;
const healthPlace=i=>i.trashedAt?'Cestino':i.note?'Allegato · '+noteTitle(i.note):i.archived?'Archiviati':folderOf(i)?.name||'Archivio';
const healthRow=(label,value,detail='',color='')=>'<div class="row">'+(color?'<i class="healthDot" style="background:'+color+'"></i>':'')+'<span class="rt"><b>'+esc(label)+'</b>'+(detail?'<small>'+esc(detail)+'</small>':'')+'</span><strong>'+esc(value)+'</strong></div>';
const healthFile=i=>'<button class="row" data-health-file="'+esc(i.id)+'"><span class="rt"><b>'+esc(i.name)+'</b><small>'+esc(healthPlace(i))+'</small></span><strong>'+healthSize(Number(i.size)||0)+'</strong>'+chev()+'</button>';
const healthMsg=text=>'<p class="healthReport">'+esc(text)+'</p>';
async function equalFiles(a,b,active=()=>true){
  if(!(a instanceof Blob&&b instanceof Blob)||a.size!==b.size)return false;
  for(let offset=0;offset<a.size;offset+=healthPiece){
    if(!active())return false;
    const [x,y]=await Promise.all([a,b].map(async blob=>new Uint8Array(await blob.slice(offset,offset+healthPiece).arrayBuffer())));
    if(x.length!==y.length)return false;
    for(let i=0;i<x.length;i++)if(x[i]!==y[i])return false
  }
  return true
}
let confirmingDuplicate=null;
async function skipDuplicate(file){
  for(const it of items.values()){
    if(!live(it)||it.kind==='note'||Number(it.size)!==file.size)continue;
    if(!await equalFiles(file,await get('blobs',it.id)))continue;
    // Importazioni sovrapposte richiedono ciascuna la propria conferma.
    while(confirmingDuplicate)await confirmingDuplicate;
    $('#duplicateSummary').textContent='«'+file.name+'» è identico a «'+it.name+'» in '+healthPlace(it)+'. Vuoi aggiungere un’altra copia?';
    duplicatePrompt.returnValue='skip';
    duplicatePrompt.showModal();
    confirmingDuplicate=new Promise(resolve=>duplicatePrompt.addEventListener('close',resolve,{once:true}));
    await confirmingDuplicate;
    confirmingDuplicate=null;
    return duplicatePrompt.returnValue!=='keep'
  }
  return false
}
// Controllo leggero: legge solo le chiavi. Il controllo manuale legge anche i contenuti.
const quickHealthKey='archivio.quickHealth',healthDay=86400000;
let quickHealthTimer,quickHealthBusy=false,quickHealthLast;
try{
  const x=JSON.parse(LS.get(quickHealthKey));
  if(x&&[x.at,x.checked,x.missing,x.orphans,x.attachments,x.skipped].every(n=>Number.isSafeInteger(n)&&n>=0))quickHealthLast=x
}catch{}
function paintQuickHealth(){
  const target=$('#quickHealth'),badge=$('#quickHealthBadge'),r=quickHealthLast;
  target.hidden=badge.hidden=!enabled('autoIntegrity');
  if(target.hidden)return;
  if(!r){
    target.textContent=badge.textContent='Controllo automatico in attesa';
    return
  }
  const time=new Date(r.at).toLocaleString('it-IT',{dateStyle:'short',timeStyle:'short'});
  const total=r.missing+r.orphans+r.attachments;
  badge.textContent=total?'Anomalie da verificare · '+total:r.skipped?'Controllo parziale':'Controllo · '+time;
  const detail=total?'File mancanti '+r.missing+' · File o anteprime senza voce '+r.orphans+' · Allegati senza nota '+r.attachments+'. Avvia il controllo completo per i dettagli.':'Nessuna anomalia tra le voci controllate.';
  target.textContent='Controllo automatico del '+time+' · '+r.checked+' elementi. '+detail+(r.skipped?' '+r.skipped+' voci nuove in altre finestre. Riapri Archivio.':'')+' Verifica giornaliera dei collegamenti, senza leggere il contenuto dei file.'
}
function scheduleQuickHealth(){
  clearTimeout(quickHealthTimer);
  paintQuickHealth();
  if(!enabled('autoIntegrity')||document.hidden||quickHealthBusy)return;
  const age=Date.now()-(quickHealthLast?.at||0);
  quickHealthTimer=setTimeout(quickHealth,age>=0&&age<healthDay?healthDay-age:1500)
}
// Le chiavi dei tre archivi lette insieme: un'importazione in corso non deve sembrare un'anomalia.
async function healthKeys(){
  const keys={},stores=['items','blobs','thumbs'];
  await tx(stores,'readonly',tr=>{
    for(const store of stores)onRead(tr.objectStore(store).getAllKeys(),ids=>{keys[store]=new Set(ids)})
  });
  return keys
}
const healthOrphans=(keys,store)=>[...keys[store]].filter(id=>!String(id).startsWith('__c:')&&!keys.items.has(id)).length;
async function quickHealth(){
  if(!enabled('autoIntegrity')||document.hidden)return;
  if(!idle()||IMPORTING||BKRUN||TGRUN){quickHealthTimer=setTimeout(quickHealth,10000);return}
  quickHealthBusy=true;
  try{
    const keys=await healthKeys();
    if(!enabled('autoIntegrity'))return;
    const r={at:Date.now(),checked:0,missing:0,orphans:0,attachments:0,skipped:0};
    for(const id of keys.items){
      const i=items.get(id);
      if(!i){r.skipped++;continue}
      r.checked++;
      if(i.kind!=='note'&&!keys.blobs.has(id))r.missing++;
      if(i.note&&(!keys.items.has(i.note)||items.has(i.note)&&items.get(i.note).kind!=='note'))r.attachments++
    }
    r.orphans=healthOrphans(keys,'blobs')+healthOrphans(keys,'thumbs');
    quickHealthLast=r;
    LS.set(quickHealthKey,JSON.stringify(r))
  }catch{
    if(enabled('autoIntegrity')){
      $('#quickHealthBadge').textContent=$('#quickHealth').textContent='Controllo automatico interrotto. Nuovo tentativo tra 30 minuti.';
      quickHealthTimer=setTimeout(quickHealth,1800000)
    }
    return
  }finally{quickHealthBusy=false}
  scheduleQuickHealth()
}
window.addEventListener('featureschange',scheduleQuickHealth);
document.addEventListener('visibilitychange',scheduleQuickHealth);
scheduleQuickHealth();
let healthRun=0,healthPreview=false;
function healthActive(run){return healthRun===run&&(healthDialog.open||healthPreview)}
function healthShow(){
  ++healthRun;
  $('#healthStorage').hidden=!enabled('storage');
  $('#healthDuplicates').hidden=!enabled('duplicates');
  $('#healthIntegrity').hidden=!enabled('integrity')&&!enabled('autoIntegrity');
  for(const id of ['duplicateReport','integrityReport','backupReport'])$('#'+id).replaceChildren();
  healthDialog.querySelectorAll('button').forEach(b=>b.disabled=false);
  if(!healthDialog.open)healthDialog.showModal();
  healthDialog.querySelector('.sh-b').scrollTop=0;
  spaceReset();
  if(enabled('storage'))healthStorage(healthRun);
}
$('#openHealth').addEventListener('click',healthShow);
$('#healthClose').onclick=()=>healthDialog.close();
healthDialog.addEventListener('close',()=>{if(healthDialog.open||healthPreview)return;++healthRun;$('#healthZip').value=''});
window.addEventListener('featureschange',()=>{if(healthDialog.open)healthDialog.close()});
for(const dlg of [duplicatePrompt,healthDialog]){
  dlg.addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation()});
  dlg.addEventListener('click',e=>e.stopPropagation())
}
// La conferma e gli avvisi stanno sotto un dialogo nativo: sospendilo, poi riaprilo dov'era.
async function healthAside(work){
  const body=healthDialog.querySelector('.sh-b'),scroll=body.scrollTop;
  healthPreview=true;healthDialog.close();
  try{return await work()}
  finally{
    healthPreview=false;
    if($('#pArchive').classList.contains('on')){healthDialog.showModal();body.scrollTop=scroll}
  }
}
healthDialog.addEventListener('click',async e=>{
  const b=e.target.closest('[data-health-file]');if(!b||healthPreview)return;
  const id=b.dataset.healthFile;
  const visibleFile=key=>{const it=items.get(key);return it&&live(it)&&it.kind!=='note'};
  if(!visibleFile(id)){toast('File non più disponibile. Aggiorna i risultati.');return}
  const section=b.closest('#duplicateReport,#healthStorage');
  const list=section?[...section.querySelectorAll('[data-health-file]')].map(row=>row.dataset.healthFile).filter(visibleFile):[id];
  const body=healthDialog.querySelector('.sh-b'),scroll=body.scrollTop;
  const settings=$('#settings'),wasInert=settings.inert;
  const restore=()=>{
    healthPreview=false;settings.inert=wasInert;
    healthDialog.showModal();
    if(b.isConnected)b.focus({preventScroll:true});
    body.scrollTop=scroll;
  };
  // Sospendi il dialogo nativo, senza scartare risultati, posizione o scansioni in corso.
  healthPreview=true;settings.inert=true;healthDialog.close();
  try{
    if(await openViewer(id,list,restore))$('#vClose').focus({preventScroll:true});
    else restore();
  }catch(e){restore();toast('Anteprima non disponibile')}
});
async function healthStorage(run){
  const sections=[['Foto','#8883ff'],['Video','#4cb9fa'],['Documenti','#f6ad56'],['Note','#ff7165'],['Cestino','#86868b']];
  const sizes=sections.map(()=>0),files=[];
  for(const i of items.values()){
    const k=!live(i)?4:i.kind==='note'?3:i.kind==='image'?0:i.kind==='video'?1:2;
    const size=archiveItemBytes(i);
    sizes[k]+=size;
    if(k<3)files.push(i)
  }
  const total=sizes.reduce((a,b)=>a+b,0);
  files.sort((a,b)=>archiveItemBytes(b)-archiveItemBytes(a));
  $('#healthContent').innerHTML='<h3 class="cgt">Contenuti locali</h3><div class="grp"><div class="healthTotal">'+healthSize(total)+'</div><div class="healthBar">'+sections.map((s,k)=>'<span style="background:'+s[1]+';width:'+100*sizes[k]/(total||1)+'%"></span>').join('')+'</div>'
    +sections.map(([label,c],k)=>healthRow(label,healthSize(sizes[k]),'',c)).join('')+'</div>'
    +'<p class="fn">Dimensioni registrate di file e testo delle note, senza anteprime, cronologia o cache.</p><div id="healthQuota"></div>';
  $('#healthFiles').innerHTML=(files.length?'<h3 class="cgt">File più grandi</h3><div class="grp">'+files.slice(0,10).map(healthFile).join('')+'</div>':'');
  const {usage,quota}=await archiveStorageEstimate();
  if(healthActive(run)&&usage!==null){
    const other=archiveOtherBytes(total,usage);
    $('#healthQuota').innerHTML='<div class="grp">'+healthRow('Spazio totale stimato',healthSize(usage))
      +healthRow('Altri dati del sito (stima)',other===null?'–':healthSize(other),'Stima del browser meno i contenuti locali')
      +(quota===null?'':healthRow('Quota residua stimata',healthSize(Math.max(0,quota-usage))))+'</div>'
  }
}
async function healthTask(button,report,work){
  const run=healthRun,current=()=>healthActive(run);
  button.disabled=true;report.innerHTML=healthMsg('Verifica in corso…');
  try{
    const result=await work(current,msg=>{if(current())report.innerHTML=healthMsg(msg)});
    if(current())report.innerHTML=result
  }catch(e){
    if(current())report.innerHTML=healthMsg(e.message==='zip'?'Libreria ZIP non disponibile. Riprova con una connessione.':'Verifica interrotta. Controlla che i dati siano leggibili e riprova.')
  }finally{if(current())button.disabled=false}
}
async function scanDuplicates(active,progress){
  const sizes=new Map(),groups=[];let checked=0,unreadable=0;
  for(const i of await backupSnapshot()){
    if(i.kind==='note')continue;
    const size=Number(i.size);
    if(!sizes.has(size))sizes.set(size,[]);
    sizes.get(size).push(i)
  }
  const candidates=[...sizes.values()].filter(g=>g.length>1);
  const total=candidates.reduce((n,g)=>n+g.length,0);
  for(const bucket of candidates){
    const matches=new Map();
    for(const i of bucket){
      if(!active())return;
      progress('Confronto '+(++checked)+' di '+total);
      try{
        const blob=await get('blobs',i.id);
        if(!fitsBlob(blob,i)){unreadable++;continue}
        // Il campione riduce i confronti. Ogni corrispondenza richiede tutti i byte identici.
        const first=await blob.slice(0,65536).arrayBuffer();
        const key=crypto.subtle?new Uint8Array(await crypto.subtle.digest('SHA-256',first)).join('.'):'';
        if(!matches.has(key))matches.set(key,[]);
        const pending=matches.get(key);let found=false;
        for(const group of pending){
          if(!active())return;
          if(await equalFiles(blob,await get('blobs',group[0].id),active)){
            if(group.length===1)groups.push(group);
            group.push(i);found=true;break
          }
        }
        if(!found)pending.push([i])
      }catch(e){unreadable++}
    }
  }
  const extra=groups.reduce((n,g)=>n+(g.length-1)*g[0].size,0);
  return healthMsg((groups.length?'Gruppi di copie identiche · '+groups.length+' · Copie aggiuntive '+healthSize(extra):'Nessuna copia identica trovata.')+(unreadable?' · File non verificati '+unreadable:''))
    +groups.map(g=>'<div class="grp">'+g.map(healthFile).join('')+'</div>').join('')
}
async function scanIntegrity(active,progress){
  const entries=await tx('items','readonly',s=>s.getAll()),records=new Map(entries.map(i=>[i.id,i]));
  const issues=[];let checked=0;
  for(const i of entries){
    if(!active())return;
    progress('Controllo '+(++checked)+' di '+entries.length);
    const issue=msg=>issues.push(healthRow(itemTitle(i)||i.id,'',msg));
    if(i.note&&records.get(i.note)?.kind!=='note')issue('Nota di origine mancante');
    if(i.kind==='note'){if(typeof i.body!=='string')issue('Testo non valido');continue}
    try{
      const data=await get('blobs',i.id);
      if(!data){if(await get('items',i.id))issue('File mancante');continue} // eliminato durante il controllo
      if(!fitsBlob(data,i)){issue('Dimensione incoerente');continue}
      for(let pos=0;pos<data.size;pos+=healthPiece){
        if(!active())return;
        const part=data.slice(pos,pos+healthPiece);
        if((await part.arrayBuffer()).byteLength!==part.size)throw Error()
      }
    }catch(e){issue('File illeggibile')}
  }
  const keys=await healthKeys();
  for(const store of ['blobs','thumbs']){
    const orphans=healthOrphans(keys,store);
    if(orphans)issues.push(healthRow(store==='blobs'?'File senza voce':'Anteprime senza voce',orphans))
  }
  return healthMsg(checked+' elementi controllati · '+(issues.length?'Anomalie rilevate':'Nessuna anomalia rilevata'))+(issues.length?'<div class="grp">'+issues.join('')+'</div>':'')
}
async function verifyBackup(file,active,progress){
  const Zip=await jszip();
  try{
    const zip=await bkZipOpen(file)||await Zip.loadAsync(file,{checkCRC32:true});
    const manifest=zip.file('_archivio/archivio.json')||zip.file('archivio.json');
    if(!manifest)return healthMsg('Indice di Archivio mancante.');
    const m=JSON.parse(await manifest.async('string'));
    if(!Array.isArray(m.items)||m.delta||m.v!==2||!Array.isArray(m.all))return healthMsg('Seleziona un backup ZIP completo di Archivio v2.');
    const ids=new Map(m.items.map(i=>[i.id,i]));
    if(ids.size!==m.items.length||m.all.length!==ids.size||new Set(m.all).size!==ids.size||m.all.some(id=>!ids.has(id)))return healthMsg('Backup incompleto o indice incoerente.');
    const paths=new Set([manifest.name]);
    let n=0;
    for(const i of m.items){
      if(!active())return;
      progress('Verifica '+(++n)+' di '+m.items.length);
      if(typeof i.id!=='string'||!/^[\w-]{1,80}$/.test(i.id)||!['image','video','pdf','text','doc','note'].includes(i.kind)||i.note&&ids.get(i.note)?.kind!=='note')throw Error();
      if(i.kind==='note'&&(typeof i.body!=='string'||i.note))throw Error();
      if(i.metaOnly||i.chunks)throw Error();
      const entry=i.zipPath?zfile(zip,i.zipPath):zip.file('files/'+i.id);
      if(i.kind==='note'&&!i.zipPath)continue;
      if(!entry||paths.has(entry.name))throw Error();
      paths.add(entry.name);
      if(i.kind==='note'){if(!zsame(await entry.async('string'),i.body))throw Error()}
      else{const size=(await entry.async('blob')).size;if(i.size!=null&&size!==Number(i.size))throw Error()}
    }
    return healthMsg('Backup verificato · '+n+' elementi. Indice, dimensioni e CRC coerenti.')
  }catch(e){return healthMsg('Verifica non riuscita. ZIP illeggibile, incompleto o danneggiato.')}
}
$('#findDuplicates').onclick=e=>healthTask(e.currentTarget,$('#duplicateReport'),scanDuplicates);
$('#checkIntegrity').onclick=e=>healthTask(e.currentTarget,$('#integrityReport'),scanIntegrity);
$('#chooseBackup').onclick=()=>$('#healthZip').click();
$('#healthZip').onchange=e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  healthTask($('#chooseBackup'),$('#backupReport'),(active,progress)=>verifyBackup(file,active,progress))
};
