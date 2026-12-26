(async()=>{
  let records;
  try{
    records=await tx('items','readonly',s=>s.getAll())
  }catch(e){
    $('#list').innerHTML='<p class="empty"><b>Memoria non disponibile</b>Riapri Archivio e verifica lo spazio disponibile. <button id="retryLoad">Riprova</button></p>';
    $('#retryLoad').onclick=()=>location.reload();
    return
  }
  const stale=[],old=Date.now()-TRASH_DAYS*864e5;
  for(const i of records){
    if(i.deletedAt||(i.trashedAt&&i.trashedAt<old))stale.push(i);
    else items.set(i.id,i)
  }
  if(stale.length){
    const expected=new Map(items);
    for(const i of stale)expected.set(i.id,i);
    await purge(stale.map(i=>i.id),expected).catch(()=>{})
  }
  // Chiavi e anteprime nella stessa transazione. Una mappa locale non prova che un file sia orfano.
  await tx('thumbs','readonly',s=>{
    const keys=s.getAllKeys();
    onRead(s.getAll(),values=>{
      keys.result.forEach((id,k)=>{
        if(items.has(id)&&values[k] instanceof Blob)thumbs.set(id,values[k])
      })
    })
  }).catch(()=>toast('Anteprime non disponibili. Riapri Archivio per riprovare.',null,5000));
  setTimeout(()=>{if(!IMPORTING)clearChunks().catch(()=>{})},6000);
  BOOTED=true;render();restorePreparedBackup();
  // Dopo un cambio di lingua si torna dov'era la scelta.
  try{if(sessionStorage.getItem('archivio.lang')){sessionStorage.removeItem('archivio.lang');$('#bSet').click()}}catch(e){}
  // Gli altri indirizzi a piccoli passi, così anche la prima apertura di Foto o Tutto non li aspetta.
  setTimeout(()=>{const ids=thumbs.keys(),warm=()=>{
    for(const end=performance.now()+8;performance.now()<end;){const k=ids.next();if(k.done)return;thumbs.get(k.value)}
    setTimeout(warm,50)
  };warm()},1500);
  // Il tour è stato tolto nella v193: se era rimasto interrotto, qui spariscono i suoi dati di prova.
  setTimeout(()=>{for(const n of ['archivio','archivio-cassaforte'])try{indexedDB.deleteDatabase('tour:'+n)}catch(e){}},9000);
  try{navigator.storage?.persist?.().catch(()=>{})}catch(e){}
  setTimeout(()=>{if([...items.values()].some(i=>i.kind==='pdf'&&live(i)))pdfWarm()},1200);
  setTimeout(bgPump,4000);setTimeout(tgAuto,7000);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){setTimeout(bgPump,2000);setTimeout(tgAuto,3500)}});
})();
const VERSION=216;
let pendingReload=false;
const busy=()=>!!document.querySelector('dialog[open],.dlg:not([hidden]),#toast.on.sticky')||
  IMPORTING||!!BKRUN||!!BK||!!TGRUN||PEND.length>0||NP.length>0||UNZIPPING||VOID.size>0||
  !$('#note').hidden||!vw.hidden||!$('#search').hidden||!!document.querySelector('#settings.on,#custom.on')||SEL.on;
// Un selettore di file aperto o un «Annulla» ancora valido andrebbero persi con la ricarica.
let picking=false;
document.addEventListener('click',e=>{if(e.target.type==='file')picking=true},true);
for(const ev of ['change','cancel'])document.addEventListener(ev,e=>{if(e.target.type==='file')picking=false},true);
const undoOn=()=>$('#toast').classList.contains('on')&&!$('#tu').hidden;
function maybeReload(){if(pendingReload&&!picking&&!undoOn()&&!busy())location.reload()}
setInterval(maybeReload,3000);
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState!=='hidden')return;
  if(!$('#note').hidden)saveNote();
  maybeReload()
});
if('serviceWorker' in navigator&&location.protocol==='https:'){
  const hadCtl=!!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(reg=>{reg.update().catch(()=>{});document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')reg.update().catch(()=>{})})}).catch(()=>{});
  let done=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(!hadCtl||done)return;done=true;
    // Se la pagina è già arrivata nuova dalla rete non serve ricaricarla.
    caches.keys().catch(()=>[]).then(ks=>{if(ks.some(k=>+/^archivio-v(\d+)$/.exec(k)?.[1]>VERSION)){pendingReload=true;maybeReload()}else done=false})
  });
}
