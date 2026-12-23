/* Smistamento dopo un caricamento: si toccano solo i file da spostare (nessuno scelto = tutti), poi la cartella.
   Quelli che restano aspettano la cartella successiva. */
const sortFiles=(()=>{
  const dlg=$('#sortDlg'),strip=$('#sortFiles'),list=$('#sortFolders'),hint=$('#sortHint'),KEY='archivio.sortUsed';
  let left=[],picked=new Set(),done=[],into=new Set(),busy=false,leaving=false;
  const used=()=>{try{const o=JSON.parse(LS.get(KEY)||'{}');return o&&typeof o==='object'?o:{}}catch(e){return {}}};
  const item=id=>{const i=items.get(id);return i&&live(i)&&!i.archived?i:null};
  // In cima le cartelle usate da poco: per uno smistamento, per l'ultimo arrivo o perché appena create.
  function order(){
    const at=new Map(Object.entries(used()));
    for(const i of items.values())if(i.folderId&&(i.addedAt||0)>(at.get(i.folderId)||0))at.set(i.folderId,i.addedAt);
    const when=f=>Math.max(at.get(f.id)||0,f.at||0);
    return fList().filter(f=>!f.smart).sort((a,b)=>when(b)-when(a))
  }
  function draw(){
    left=left.filter(item);for(const id of picked)if(!left.includes(id))picked.delete(id);
    const n=picked.size,all=left.length;
    hint.textContent=all===1?'Scegli la cartella.':n?n+' di '+all+(n===1?' scelto':' scelti')+'. Ora tocca la cartella.':'Tutti e '+all+' nella stessa cartella, oppure tocca prima quelli da mettere insieme.';
    strip.hidden=all<2;
    const x=strip.scrollLeft;
    strip.innerHTML=left.map(id=>{const i=item(id),t=thumbs.get(id),on=picked.has(id);
      return '<button type="button" data-pick="'+esc(id)+'" aria-pressed="'+on+'" aria-label="'+esc(i.name)+'"><span class="sth">'+(t?'<img src="'+t+'" alt="">':fileGlyph(i))+(on?'<span class="mk on">'+ico('check',14)+'</span>':'')+'</span><span class="fname">'+esc(i.name)+'</span></button>'}).join('');
    strip.scrollLeft=x;
    const counts=folderCounts();
    list.innerHTML=order().map(f=>'<button type="button" class="fopt" data-into="'+esc(f.id)+'"><i style="--sw:'+(PAL[f.c]||PAL.teal)[4]+'"></i><span>'+esc(f.name)+'</span><small>'+(counts.get(f.id)||0)+'</small></button>').join('')
      +'<button type="button" class="fopt add" data-into="__new">'+ico('plus',18)+'<span>Nuova cartella…</span></button>'
  }
  function finish(){
    if(!done.length)return;
    const ids=done,one=into.size===1?[...into][0]:'',f=one&&FOLDERS.get(one);
    toast(f?ids.length+(ids.length===1?' file in «':' file in «')+f.name+'»':ids.length+' file in '+into.size+' cartelle',()=>{
      if(f&&!f.del&&filter!=='f:'+one){ARCH=TRASH=false;goView('f:'+one)}
      showAdded(ids,one?'f:'+one:filter)
    },4500,'Mostra',true)
  }
  async function put(fid){
    if(busy)return;busy=true;
    try{
      if(fid==='__new'){
        // Il nome si chiede in un'altra finestra: questa si fa da parte e poi torna.
        leaving=true;dlg.close();
        const f=await newFolder('move');
        if(!f){dlg.showModal();leaving=false;return}
        fid=f.id
      }
      const ids=(picked.size?[...picked]:left).filter(item);
      if(!await moveItems(ids,fid,true)){if(dlg.open)dlg.close();leaving=false;return}
      const u=used();u[fid]=Date.now();LS.set(KEY,JSON.stringify(u));
      done.push(...ids);into.add(fid);left=left.filter(id=>!ids.includes(id));picked.clear();
      if(left.length){draw();if(!dlg.open)dlg.showModal();leaving=false;list.scrollTop=0}
      else{leaving=false;if(dlg.open)dlg.close();else finish()}
    }finally{busy=false}
  }
  strip.addEventListener('click',e=>{
    const b=e.target.closest('[data-pick]');if(!b)return;const id=b.dataset.pick;
    picked.has(id)?picked.delete(id):picked.add(id);draw();
    strip.querySelector('[data-pick="'+CSS.escape(id)+'"]')?.focus({preventScroll:true})
  });
  list.addEventListener('click',e=>{const b=e.target.closest('[data-into]');if(b)put(b.dataset.into)});
  $('#sortDone').onclick=()=>dlg.close();
  dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});
  dlg.addEventListener('close',()=>{if(!leaving&&!dlg.open)finish()});
  return ids=>{
    left=ids.filter(item);picked=new Set();done=[];into=new Set();leaving=false;
    if(!left.length){toast('Questi file non sono più qui');return}
    draw();strip.scrollLeft=0;dlg.showModal();list.scrollTop=0
  }
})();
