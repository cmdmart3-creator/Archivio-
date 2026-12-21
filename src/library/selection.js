/* ---------- preferiti ---------- */
async function setFav(ids){ // se sono già tutti preferiti li toglie, altrimenti li aggiunge
  const list=ids.map(id=>items.get(id)).filter(Boolean);if(!list.length)return;
  const on=!list.every(i=>i.fav),now=Date.now();let n=0;
  try{
    const changed=await changeItems(ids,it=>{
      if(!!it.fav===on)return false;
      if(on)it.fav=now;else delete it.fav;return true
    });n=changed.length
  }
  catch(e){render();toast('Non riesco a salvare: riprova');return}
  render();syncRemBtns();toast(on?(n>1?n+' elementi nei preferiti':'Aggiunto ai preferiti'):(n>1?n+' elementi tolti dai preferiti':'Tolto dai preferiti'));setTimeout(tgAuto,4000);
}
$('#vFav').addEventListener('click',()=>{if(vId)setFav([vId])});
$('#nbFav').addEventListener('click',()=>{if(nId)setFav([nId])});
$('#sFav').addEventListener('click',async()=>{const ids=[...SEL.ids];if(!ids.length)return;endSel();await setFav(ids)});

/* ---------- selezione multipla ---------- */
let lp=null,suppressClick=false;
const listEl=$('#list');
listEl.addEventListener('keydown',e=>{
  const row=e.target.closest('[data-id],[data-note]');
  if(!row||e.key!==' '||SEL.on)return;
  e.preventDefault();startSel(row.dataset.id||row.dataset.note);$('#sAll').focus()
});
listEl.addEventListener('pointerdown',e=>{if(!e.swClosed)suppressClick=false;const t=e.target.closest('[data-id],[data-note]');if(!t||SEL.on)return;const id=t.dataset.id||t.dataset.note;if(lp)clearTimeout(lp.t);lp={x:e.clientX,y:e.clientY,t:setTimeout(()=>{lp=null;suppressClick=true;startSel(id)},450)}});
listEl.addEventListener('pointermove',e=>{if(lp&&Math.hypot(e.clientX-lp.x,e.clientY-lp.y)>8){clearTimeout(lp.t);lp=null}});
['pointerup','pointercancel'].forEach(ev=>listEl.addEventListener(ev,()=>{if(lp){clearTimeout(lp.t);lp=null}}));
listEl.addEventListener('contextmenu',e=>e.preventDefault());
// Elementi della schermata: nella Home anche i Preferiti.
const selIds=()=>filter==='all'&&!ARCH&&!TRASH&&!CAL?[...new Set([...ORDER.fav,...ORDER.list])]:ORDER.list;
function selCount(){const n=SEL.ids.size,ids=selIds(),full=ids.length>0&&ids.every(id=>SEL.ids.has(id));$('#sAll').textContent=full?'Nessuno':'Tutti';$('#sAll').setAttribute('aria-label',full?'Deseleziona tutto':'Seleziona tutto');$('#sCount').textContent=n===0?'Seleziona':n+(n===1?' scelto':' scelti')}
function startSel(id){SW=null;swClose();$('#sFold').hidden=!!TRASH;$('#sArc').innerHTML=ico(ARCH||TRASH?'restore':'archive',22)+'<span>'+(ARCH||TRASH?'Ripristina':'Archivia')+'</span>';$('#sDel').querySelector('span').textContent=TRASH?'Elimina per sempre':'Elimina';SEL.on=true;SEL.ids=new Set(id?[id]:[]);$('#sFav').hidden=TRASH;document.body.classList.add('selecting');$('#selbar').hidden=false;selCount();render()}
const selMenu=dockMenu($('#sMore'),$('#sMenu'),()=>SEL.on&&SEL.ids.size>0);
function endSel(){selMenu.close();SEL.on=false;SEL.ids.clear();document.body.classList.remove('selecting');$('#selbar').hidden=true;document.body.classList.add('anim-bar');setTimeout(()=>document.body.classList.remove('anim-bar'),450);render()}
function toggleSel(id){
  SEL.ids.has(id)?SEL.ids.delete(id):SEL.ids.add(id);selCount();const on=SEL.ids.has(id);
  const els=document.querySelectorAll('#list [data-id="'+CSS.escape(id)+'"],#list [data-note="'+CSS.escape(id)+'"]');if(!els.length){render();return}
  els.forEach(el=>{el.classList.toggle('sel',on);const m=el.querySelector('.mk');if(m){m.classList.toggle('on',on);m.innerHTML=on?ico('check',14):'';m.classList.remove('mkpop');void m.offsetWidth;m.classList.add('mkpop')}});
}
$('#sCancel').addEventListener('click',endSel);
$('#sAll').addEventListener('click',()=>{
  const ids=selIds();
  SEL.ids=new Set(ids.every(id=>SEL.ids.has(id))?[]:ids);selCount();render()
});
$('#sArc').addEventListener('click',async()=>{const ids=[...SEL.ids];if(!ids.length)return;const to=!ARCH;endSel();if(TRASH)await restoreItems(ids);else await toggleArchive(ids,to)});
$('#sDel').addEventListener('click',async()=>{const ids=[...SEL.ids];if(!ids.length)return;if(TRASH){if(await destroyItems(ids))endSel();return}endSel();await removeItems(ids)});
$('#sShare').addEventListener('click',async()=>{
  const ids=[...SEL.ids],button=$('#sShare'),files=[];
  if(!ids.length||button.disabled)return;
  button.disabled=true;
  try{
    for(const id of ids){
      const it=items.get(id);
      if(!it)throw Error();
      if(it.kind==='note'){
        const first=(String(it.body||'').split('\n').find(l=>l.trim())||'Nota').trim().replace(/[\\/:*?"<>|#]/g,'').slice(0,40)||'Nota';
        files.push(new File([it.body||''],first+'.txt',{type:'text/plain'}))
      }else{
        const b=await get('blobs',id);
        if(!fitsBlob(b,it))throw Error();
        files.push(new File([b],it.name,{type:it.type||b.type||'application/octet-stream'}))
      }
    }
    // Non condividere una selezione incompleta o già annullata durante la lettura.
    if(!SEL.on||SEL.ids.size!==ids.length||!ids.every(id=>SEL.ids.has(id)))return;
    if(!navigator.share||!navigator.canShare?.({files})){toast('Condivisione dei file selezionati non disponibile qui');return}
    try{await navigator.share({files});endSel()}
    catch(e){if(e.name!=='AbortError')toast('Condivisione non riuscita. Riprova.')}
  }catch(e){toast('Impossibile leggere tutti gli elementi. Nessun file condiviso.')}
  finally{button.disabled=false}
});
