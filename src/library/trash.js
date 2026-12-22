/* Cestino: "Elimina" sposta l'elemento nel cestino (resta 30 giorni); solo dal cestino si elimina per sempre. */
async function purge(ids,expected=items){
  const targets=new Set(ids),detached=[];
  await tx(['items','blobs','thumbs'],'readwrite',t=>{
    const s=t.objectStore('items');
    onRead(s.getAll(),all=>{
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
  const el=list.length&&document.querySelector('[data-id="'+list[0].id+'"],[data-note="'+list[0].id+'"]');
  if(el){const r=el.getBoundingClientRect();if(r.top<90||r.bottom>innerHeight-110)el.scrollIntoView({block:'center',behavior:flowStill()?'auto':'smooth'})}
  setTimeout(()=>list.forEach(i=>NEW.delete(i.id)),900);
}
async function changeTrash(ids,remove){
  const selected=new Set(ids),changed=[],at=Date.now();
  await tx('items','readwrite',s=>{
    onRead(s.getAll(),rows=>{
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
  toast(vis.length>1?vis.length+' elementi nel cestino':(vis[0].kind==='note'?'Nota nel cestino':'Spostato nel cestino'),()=>restoreItems(gone.map(i=>i.id),true));
}
async function restoreItems(ids,quiet){
  let back;
  try{back=await changeTrash(ids,false)}
  catch(e){toast('Ripristino non riuscito');return}
  if(!back.length){render();return}
  showBack(back);
  if(!quiet)toast(back.length>1?back.length+' elementi ripristinati':'Ripristinato',()=>removeItems(back.map(i=>i.id)));
}
function ask(o){if(ask.cur)ask.cur(false);return new Promise(res=>{
  const d=$('#dlg');clearTimeout(d._t);$('#dlgT').textContent=o.title;$('#dlgN').textContent=o.n==null?'':pad2(o.n);$('#dlgM').textContent=o.sub;$('#dlgOk').textContent=o.ok;
  const alt=$('#dlgAlt');alt.hidden=!o.alt;alt.textContent=o.alt||'';   // seconda scelta facoltativa: risponde 'alt'
  d.hidden=false;d.classList.remove('out');void d.offsetWidth;d.classList.add('in');
  const k=e=>{if(e.key==='Escape')done(false)};
  const done=v=>{if(ask.cur!==done)return;ask.cur=null;$('#dlgOk').onclick=alt.onclick=$('#dlgNo').onclick=$('#dlgBg').onclick=null;document.removeEventListener('keydown',k);d.classList.remove('in');d.classList.add('out');clearTimeout(d._t);d._t=setTimeout(()=>{d.hidden=true;d.classList.remove('out')},220);res(v)};
  ask.cur=done;document.addEventListener('keydown',k);$('#dlgOk').onclick=()=>done(true);alt.onclick=()=>done('alt');$('#dlgNo').onclick=$('#dlgBg').onclick=()=>done(false);
})}
async function destroyItems(ids,all){
  const expected=new Map(items),targets=new Set(ids.filter(id=>expected.get(id)?.trashedAt));
  const shown=targets.size;if(!shown)return false;
  for(const it of expected.values()){
    if(it.note&&targets.has(it.note)&&it.trashedAt===expected.get(it.note).trashedAt)targets.add(it.id)
  }
  ids=[...targets];
  if(!await ask({title:all?'Svuota il cestino':'Elimina per sempre',n:shown,sub:shown===1?'elemento · non si potrà più recuperare':'elementi · non si potranno più recuperare',ok:all?'Svuota':'Elimina'}))return false;
  const anim=TRASH?poofOut(ids,all):Promise.resolve();
  try{await Promise.all([purge(ids,expected),anim])}catch(e){render();toast('Non riesco a eliminare: riprova');return false}
  render();if(all){const em=$('#list .empty');if(em)em.classList.add('appear')}toast(shown>1?shown+' elementi eliminati per sempre':'Eliminato per sempre');return true;
}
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
