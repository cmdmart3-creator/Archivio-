(async()=>{
  try{db=hookDB(await openDB())}catch(e){$('#list').innerHTML='<p class="empty"><b>Memoria non disponibile</b>Apri l\'app in Safari, non in una finestra privata.</p>';return}
  const stale=[],old=Date.now()-TRASH_DAYS*864e5;(await tx('items','readonly',s=>s.getAll())).forEach(i=>{if(i.deletedAt||(i.trashedAt&&i.trashedAt<old))stale.push(i);else items.set(i.id,i)});if(stale.length){
    const expected=new Map(items);
    for(const i of stale)expected.set(i.id,i);
    await purge(stale.map(i=>i.id),expected).catch(()=>{})
  }
  // Chiavi e anteprime nella stessa transazione. Una mappa locale non prova che un file sia orfano.
  await tx('thumbs','readonly',s=>{
    const keys=s.getAllKeys();
    onRead(s.getAll(),values=>{
      keys.result.forEach((id,k)=>{
        if(items.has(id)&&values[k] instanceof Blob)thumbs.set(id,URL.createObjectURL(values[k]))
      })
    })
  });
  setTimeout(()=>{if(!IMPORTING)clearChunks().catch(()=>{})},6000);
  checkDue(true);render();receiveShared();restorePreparedBackup();
  try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}
  setTimeout(bgPump,4000);setTimeout(tgAuto,7000);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){setTimeout(bgPump,2000);setTimeout(tgAuto,3500)}});
})();
const VERSION=88;
let pendingReload=false;
const busy=()=>!!document.querySelector('dialog[open]')||IMPORTING||!!BKRUN||!!BK||!!TGRUN||document.body.classList.contains('editing')||PEND.length>0||NP.length>0||!$('#rdlg').hidden||!$('#dlg').hidden||($('#toast').classList.contains('on')&&$('#toast').classList.contains('sticky'))||!$('#viewer').hidden||!$('#search').hidden||$('#settings').classList.contains('on')||SEL.on;
function maybeReload(){if(pendingReload&&!busy())location.reload()}
setInterval(maybeReload,3000);document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='hidden')return;if(!$('#note').hidden)saveNote();if(pendingReload&&!busy())location.reload()});
if('serviceWorker' in navigator&&location.protocol==='https:'){
  const hadCtl=!!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(reg=>{reg.update().catch(()=>{});document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')reg.update().catch(()=>{})})}).catch(()=>{});
  let done=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!hadCtl||done)return;done=true;pendingReload=true;maybeReload()});
}
