/* Collegamenti tra elementi indipendenti. Un solo riferimento salvato,
   consultabile in entrambi i sensi. Cestino e allegati restano esclusi. */
const canRelate=i=>!!i&&live(i)&&!i.deletedAt&&!i.note;
const areRelated=(a,b)=>hasLink(a,'related',b.id)||hasLink(b,'related',a.id);
function syncRelations(){
  $('#nRelations').hidden=!enabled('relations')||!canRelate(items.get(nId));
  $('#vRelations').hidden=!enabled('relations')||!canRelate(items.get(vId))
}
window.addEventListener('featureschange',()=>{
  syncRelations();if(!enabled('relations'))$('#relationsDlg').close()
});
$('#nRelations').onclick=()=>manageRelations(nId);
$('#vRelations').onclick=()=>manageRelations(vId);
function manageRelations(id){
  if(!enabled('relations')||!canRelate(items.get(id)))return;
  const dlg=$('#relationsDlg'),box=$('#relationList'),find=$('#relationSearch'),status=$('#relationStatus');
  const view=$('#relationView'),all=$('#relationAll'),done=$('#relationClose');
  const pool=liveItems().filter(i=>i.id!==id&&canRelate(i)).sort((a,b)=>b.addedAt-a.addedAt).map(i=>i.id);
  let only=pool.some(k=>areRelated(items.get(id),items.get(k))),limit=40,saving=false;
  function refresh(msg=''){
    const source=items.get(id);if(!canRelate(source)){dlg.close();return}
    const tokens=norm(find.value).split(/\s+/).filter(Boolean);
    const matches=pool.map(k=>items.get(k)).filter(i=>canRelate(i)&&(!only||areRelated(source,i))&&tokens.every(t=>searchText(i).includes(t)));
    for(const button of [view,all]){
      const selected=(button===view)===only;
      button.setAttribute('aria-pressed',selected);button.classList.toggle('on',selected)
    }
    status.textContent=msg||(matches.length?'Tocca un titolo per aprirlo. Scollegare conserva entrambi gli elementi.':only&&!tokens.length?'Nessun collegamento. Scegli Tutti per aggiungerne uno.':'Nessun elemento trovato.');
    box.innerHTML=matches.slice(0,limit).map(i=>{
      const key=esc(i.id),name=esc(itemTitle(i)),on=areRelated(source,i),action=on?'Scollega':'Collega';
      const sub=[i.kind==='note'?'Nota':KN[i.kind]||'File',i.archived?'Archiviati':folderOf(i)?.name,fmtDate(i.addedAt)].filter(Boolean).join(' · ');
      return '<div class="rentry"><button class="fopt" data-related-open="'+key+'"><span>'+name+'<small>'+esc(sub)+'</small></span></button><button data-related-toggle="'+key+'" aria-label="'+action+' '+name+'" aria-pressed="'+on+'">'+action+'</button></div>'
    }).join('')+(matches.length>limit?'<button class="allbtn" id="relationMore">Mostra altri</button>':'')
  }
  function choose(linkedOnly){only=linkedOnly;find.value='';limit=40;refresh()}
  view.onclick=()=>choose(true);all.onclick=()=>choose(false);
  done.onclick=()=>dlg.close();dlg.oncancel=e=>{if(saving)e.preventDefault()};
  find.oninput=()=>{limit=40;refresh()};
  box.onclick=async e=>{
    if(saving||!enabled('relations'))return;
    if(e.target.closest('#relationMore')){limit+=40;refresh();return}
    const b=e.target.closest('button');if(!b)return;
    const dest=b.dataset.relatedOpen||b.dataset.relatedToggle;
    const src=items.get(id),other=items.get(dest);
    if(!canRelate(src)||!canRelate(other)||id===dest){refresh();return}
    if(b.dataset.relatedOpen){
      dlg.close();
      if(nSession){await closeNote();if(nSession)return}
      if(!vw.hidden)teardownViewer();
      openItem(dest);return
    }
    const remove=areRelated(src,other);saving=done.disabled=true;
    try{
      // Verifica entrambi i record nella stessa transazione prima di aggiornare.
      await changeItems([id,dest],i=>{
        checkVersion(i,i.id===id?src:other);
        if(!canRelate(i))throw conflict();
        const target=i.id===id?dest:id;
        if(!remove&&i.id!==id||remove&&!hasLink(i,'related',target))return false;
        const refs=new Set(Array.isArray(i.related)?i.related:[]);
        if(remove)refs.delete(target);else refs.add(target);
        if(refs.size)i.related=[...refs];else delete i.related;
        return true
      });
      fAuto();refresh(remove?'Collegamento rimosso.':'Collegamento salvato.');
      const next=box.querySelector('[data-related-toggle="'+CSS.escape(dest)+'"]');
      (next||view).focus({preventScroll:true})
    }catch(err){status.textContent=err.name==='ConflictError'?'Elemento cambiato. Riapri Archivio.':'Modifica non salvata. Riprova.'}
    finally{saving=done.disabled=false}
  };
  dlg.onclose=()=>{if(dlg.open)return;box.replaceChildren();find.value='';box.onclick=find.oninput=done.onclick=view.onclick=all.onclick=dlg.oncancel=null};
  choose(only);dlg.showModal();dlg.querySelector('.toolbody').scrollTop=0
}
