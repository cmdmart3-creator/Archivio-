/* Cestino: "Elimina" sposta l'elemento nel cestino (resta 30 giorni); solo dal cestino si elimina per sempre. */
// Legge le voci indicate, i loro allegati e ciò che un'altra scheda ha aggiunto, senza caricare i testi di tutto l'archivio.
function readRows(s,ids,known,fn){
  const base=new Set(ids),want=new Set(base);
  for(const i of known.values())if(i.note){if(base.has(i.note))want.add(i.id);if(base.has(i.id))want.add(i.note)}
  onRead(s.getAllKeys(),keys=>{
    for(const k of keys)if(!known.has(k))want.add(k);
    const rows=[];let left=want.size;if(!left)fn(rows);
    for(const id of want)onRead(s.get(id),row=>{if(row)rows.push(row);if(!--left)fn(rows)})
  })
}
async function purge(ids,expected=items){
  const targets=new Set(ids),detached=[];
  await tx(['items','blobs','thumbs'],'readwrite',t=>{
    const s=t.objectStore('items');
    readRows(s,targets,expected,all=>{
      const current=new Map(all.map(it=>[it.id,it]));
      for(const it of all)if(it.note&&targets.has(it.note)&&!targets.has(it.id)){
        // Un allegato cestinato separatamente conserva la propria scadenza.
        checkVersion(it,expected.get(it.id));
        const parent=current.get(it.note);
        if(!parent?.trashedAt||parent.trashedAt===it.trashedAt)throw conflict();
        delete it.note;it.modAt=nextStamp(it);s.put(it);detached.push(it)
      }
      for(const id of ids){
        checkVersion(current.get(id),expected.get(id));
        s.delete(id);t.objectStore('blobs').delete(id);t.objectStore('thumbs').delete(id)
      }
    })
  });
  for(const it of detached)items.set(it.id,it);
  for(const id of ids){items.delete(id);const u=thumbs.get(id);if(u){URL.revokeObjectURL(u);thumbs.delete(id)}}
}
function showBack(list){ // animazione di ricomparsa
  list.forEach(i=>NEW.add(i.id));render();
  const el=list.length&&document.querySelector('[data-id="'+CSS.escape(list[0].id)+'"],[data-note="'+CSS.escape(list[0].id)+'"]');
  if(el){const r=el.getBoundingClientRect();if(r.top<90||r.bottom>innerHeight-110)el.scrollIntoView({block:'center',behavior:flowStill()?'auto':'smooth'})}
  setTimeout(()=>list.forEach(i=>NEW.delete(i.id)),900);
}
async function changeTrash(ids,remove){
  const selected=new Set(ids),changed=[],at=Date.now();
  await tx('items','readwrite',s=>{
    readRows(s,selected,items,rows=>{
      const current=new Map(rows.map(i=>[i.id,i]));
      for(const id of selected)checkVersion(current.get(id),items.get(id));
      // Mantieni in current le date originali anche dopo il ripristino della nota.
      for(const row of rows){
        const parent=row.note&&current.get(row.note);
        const child=parent&&selected.has(parent.id)&&(remove||parent.trashedAt===row.trashedAt);
        if(!selected.has(row.id)&&!child)continue;
        if(!!row.trashedAt===remove)continue;
        // Anche gli allegati coinvolti automaticamente devono essere quelli già visibili.
        if(child&&!selected.has(row.id))checkVersion(row,items.get(row.id));
        const it={...row};
        if(!remove&&it.note&&(!parent||parent.trashedAt&&!selected.has(parent.id)))delete it.note;
        if(remove)it.trashedAt=at;else delete it.trashedAt;
        it.modAt=nextStamp(it);s.put(it);changed.push(it)
      }
    })
  });
  for(const it of changed)items.set(it.id,it);
  return changed
}
async function removeItems(ids){
  let gone;
  try{gone=await changeTrash(ids,true)}
  catch(e){render();toast('Nessun elemento eliminato. Riapri Archivio e riprova.');return}
  render();if(!gone.length)return;
  const vis=gone.filter(i=>!i.note||!gone.some(n=>n.id===i.note));
  toast(vis.length>1?vis.length+' elementi nel cestino':(vis[0].kind==='note'?'Nota nel cestino':'Spostato nel cestino'),()=>restoreItems(gone.map(i=>i.id),true),4000,'Annulla',false,true);
}
async function restoreItems(ids,quiet){
  let back;
  try{back=await changeTrash(ids,false)}
  catch(e){render();toast('Ripristino non riuscito');return}
  if(!back.length){render();return}
  showBack(back);
  if(!quiet)toast(back.length>1?back.length+' elementi ripristinati':'Ripristinato',()=>removeItems(back.map(i=>i.id)));
}
// Una domanda che nasce da sola, per esempio alla fine di un'importazione, aspetta quella già aperta.
async function askNext(o){while(ask.cur)await wait(120);return ask({...o,own:true})}
function ask(o){if(ask.cur)ask.cur(false);return new Promise(res=>{
  // Se segue subito un'altra risposta, il secondo colpo di un doppio tocco non deve confermarla.
  const early=()=>o.own&&performance.now()-(ask.closed??-1e4)<400;
  const d=$('#dlg');clearTimeout(d._t);$('#dlgT').textContent=o.title;$('#dlgN').textContent=o.n==null?'':pad2(o.n);$('#dlgM').textContent=o.sub;$('#dlgOk').textContent=o.ok;
  const alt=$('#dlgAlt');alt.hidden=!o.alt;alt.textContent=o.alt||'';   // seconda scelta facoltativa: risponde 'alt'
  d.hidden=false;d.classList.remove('out');void d.offsetWidth;d.classList.add('in');
  // Il focus va alla finestra: su un pulsante lascerebbe il contorno anche con il tocco. Torna indietro solo a chi usa la tastiera.
  const old=document.activeElement,from=old?.matches('button:focus-visible')?old:null;d.focus({preventScroll:true});
  const k=e=>{if(e.key==='Escape')done(false)};
  const done=v=>{if(ask.cur!==done)return;ask.cur=null;ask.closed=performance.now();$('#dlgOk').onclick=alt.onclick=$('#dlgNo').onclick=$('#dlgBg').onclick=null;document.removeEventListener('keydown',k);d.classList.remove('in');d.classList.add('out');clearTimeout(d._t);d._t=setTimeout(()=>{d.hidden=true;d.classList.remove('out')},220);if(from?.isConnected)from.focus({preventScroll:true});res(v)};
  ask.cur=done;document.addEventListener('keydown',k);$('#dlgOk').onclick=()=>{if(!early())done(true)};alt.onclick=()=>{if(!early())done('alt')};$('#dlgNo').onclick=$('#dlgBg').onclick=()=>done(false);
})}
async function destroyItems(ids,all){
  const expected=new Map(items),targets=new Set(ids.filter(id=>expected.get(id)?.trashedAt));
  const shown=targets.size;if(!shown)return false;
  for(const it of expected.values()){
    if(it.note&&targets.has(it.note)&&it.trashedAt===expected.get(it.note).trashedAt)targets.add(it.id)
  }
  ids=[...targets];
  if(!await ask({title:all?'Svuota il cestino':'Elimina per sempre',n:shown,sub:(shown===1?'elemento':'elementi')+' · avrai 5 secondi per annullare',ok:all?'Svuota':'Elimina'}))return false;
  return voidItems(ids,all,all?'Cestino svuotato':shown>1?shown+' elementi eliminati per sempre':'Eliminato per sempre');
}
// Svuota ed Elimina per sempre: gli elementi spariscono subito, ma si cancellano davvero dopo UNDO_MS, così Annulla li rimette com'erano.
// Se l'app va in secondo piano si cancellano in quel momento: iOS potrebbe chiuderla prima della scadenza.
const UNDO_MS=5000;
let voidRun=null;
async function voidItems(ids,all,done){
  // Chiudere l'eliminazione precedente può staccare allegati dalla loro nota: serve la loro versione aggiornata.
  if(voidRun)await voidRun.commit();
  const expected=new Map(items);
  ids=ids.filter(id=>items.get(id)?.trashedAt);if(!ids.length)return false;
  await (TRASH?poofOut(ids,all):null);
  // Un'altra eliminazione può essere partita durante l'animazione.
  if(voidRun)await voidRun.commit();
  ids.forEach(id=>VOID.add(id));
  let timer;
  const undo=()=>{
    if(voidRun!==run)return;
    clearTimeout(timer);voidRun=null;ids.forEach(id=>VOID.delete(id));
    if(TRASH)showBack(ids.map(id=>items.get(id)).filter(i=>i&&inTrash(i)));else render()
  };
  const run={commit:async()=>{
    if(voidRun!==run)return;
    clearTimeout(timer);voidRun=null;
    // Annulla non vale più: via l'avviso, se è ancora il suo.
    if($('#tu').onclick===button)hideToast();
    let failed=false;
    try{await purge(ids,expected)}catch(e){failed=true}
    ids.forEach(id=>VOID.delete(id));
    if(failed){render();toast(all?'Non riesco a svuotare il cestino: riprova':'Non riesco a eliminare: riprova')}
  }};
  voidRun=run;render();$('#list .empty')?.classList.add('appear');
  toast(done,undo,UNDO_MS,'Annulla',false,true);
  const button=$('#tu').onclick;
  timer=setTimeout(run.commit,UNDO_MS);
  if(document.hidden)run.commit();
  return true
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)voidRun?.commit()});
function poofOut(ids,all){
  const set=new Set(ids),els=[...document.querySelectorAll('#list .tile[data-id],#list [data-sw]')].filter(e=>{
    // Solo ciò che si vede: animare centinaia di elementi fuori schermo rallenterebbe quelli in vista.
    if(!set.has(e.dataset.id||e.dataset.sw))return false;const r=e.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight
  });
  if(!els.length)return Promise.resolve();
  const step=Math.min(28,420/els.length);
  els.forEach((e,k)=>{e.style.animationDelay=Math.round(k*step)+'ms';e.classList.add('poof')});
  if(all)document.querySelectorAll('#list .mh,#list .trashinfo').forEach(e=>e.classList.add('poofh'));
  return wait(Math.round(els.length*step)+440);
}
const removeItem=id=>removeItems([id]);
