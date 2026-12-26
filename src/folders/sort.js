/* Smistamento dopo un caricamento: si toccano solo i file da spostare (nessuno scelto = tutti), poi la cartella.
   Quelli che restano aspettano la cartella successiva.
   Se per qualche file c'è una cartella suggerita il pannello parte da lì: si conferma, si corregge o si sceglie a mano. */
const sortFiles=(()=>{
  const dlg=$('#sortDlg'),strip=$('#sortFiles'),list=$('#sortFolders'),hint=$('#sortHint'),tips=$('#sortTips'),KEY='archivio.sortUsed';
  let left=[],picked=new Set(),done=[],into=new Set(),busy=false,leaving=false;
  // plan: cartella proposta o scelta per ogni file. choosing: il file di cui si sta cambiando la cartella.
  let plan=null,choosing='',shown=false;
  const used=()=>{try{const o=JSON.parse(LS.get(KEY)||'{}');return o&&typeof o==='object'?o:{}}catch(e){return {}}};
  const item=id=>{const i=items.get(id);return i&&live(i)&&!i.archived?i:null};
  // In cima le cartelle usate da poco: per uno smistamento, per l'ultimo arrivo o perché appena create.
  function order(){
    const at=new Map(Object.entries(used()));
    for(const i of items.values())if(i.folderId&&(i.addedAt||0)>(at.get(i.folderId)||0))at.set(i.folderId,i.addedAt);
    const when=f=>Math.max(at.get(f.id)||0,f.at||0);
    return fList().filter(f=>!f.smart).sort((a,b)=>when(b)-when(a))
  }
  const target=p=>p&&(p.make||FOLDERS.get(p.fid)&&!FOLDERS.get(p.fid).del)?p:null;
  const ready=()=>left.filter(id=>target(plan.get(id)));
  const makeColor=name=>FNEXT[(fList().length+[...new Set([...plan.values()].map(p=>p.make).filter(Boolean))].indexOf(name))%FNEXT.length];
  const blank=i=>i.kind==='image'&&!i.ocr?'Testo non ancora letto':'Nessun suggerimento';
  function tipRow(id){
    const i=item(id),p=plan.get(id),t=target(p),pic=thumbs.get(id),f=t&&FOLDERS.get(t.fid);
    return '<div class="tip"><span class="sth">'+(pic?'<img src="'+pic+'" alt="">'+typeTag(i):fileGlyph(i))+'</span><span class="tx"><b>'+esc(i.name)+'</b><small>'+esc(t?t.why:p?.none?'Resta fuori dalle cartelle':blank(i))+'</small></span>'
      +'<button type="button" data-tip="'+esc(id)+'"'+(t?'':' class="no"')+' aria-label="'+esc((t?'Cartella '+(t.make?'nuova '+t.make:f.name)+', cambia':'Scegli la cartella')+': '+i.name)+'">'
      +(t?t.make?ico('plus',14)+'<span>'+esc(t.make)+'</span>':'<i style="--sw:'+folTint(f.c)+'"></i><span>'+esc(f.name)+'</span>':'<span>Scegli</span>')+'</button></div>'
  }
  function drawTips(){
    const n=ready().length,fresh=left.some(id=>target(plan.get(id))?.make);
    hint.textContent=(left.length===1?'Cartella suggerita.':n+' su '+left.length+' con una cartella.')+' Toccala per cambiarla.'+(fresh?' Con + viene creata.':'');
    tips.innerHTML=left.map(tipRow).join('')+'<button type="button" id="sortGo"'+(n?'':' disabled')+'>'+(n?'Sposta '+nFiles(n):'Nessun file da spostare')+'</button><button type="button" id="sortHand">Scelgo a mano</button>'
  }
  function draw(){
    left=left.filter(item);
    dlg.classList.toggle('tips',!!plan&&!choosing);tips.hidden=!plan||!!choosing;list.hidden=!tips.hidden;
    $('#sortTitle').textContent=choosing?'Cartella':'Metti in cartella';if(shown!==!!choosing){shown=!!choosing;const b=$('#sortDone');b.innerHTML=ico(shown?'chev':'x');b.classList.toggle('subBack',shown);b.setAttribute('aria-label',shown?'Indietro':'Chiudi');$('#sortDlg .side'+(shown?'':'.r')).append(b)}   // Indietro a sinistra, Chiudi a destra
    if(!tips.hidden){strip.hidden=true;drawTips();return}for(const id of picked)if(!left.includes(id))picked.delete(id);
    const n=picked.size,all=left.length;
    if(choosing)hint.textContent=item(choosing)?.name||'';
    else hint.textContent=all===1?'Scegli la cartella.':n?n+' di '+all+(n===1?' scelto':' scelti')+'. Ora tocca la cartella.':'Tutti e '+all+' nella stessa cartella, oppure tocca prima quelli da mettere insieme.';
    strip.hidden=all<2||!!choosing;
    const x=strip.scrollLeft;
    strip.innerHTML=left.map(id=>{const i=item(id),t=thumbs.get(id),on=picked.has(id);
      return '<button type="button" data-pick="'+esc(id)+'" aria-pressed="'+on+'" aria-label="'+esc(i.name)+'"><span class="sth">'+(t?'<img src="'+t+'" alt="">'+typeTag(i):fileGlyph(i))+(on?'<span class="mk on">'+ico('check',14)+'</span>':'')+'</span><span class="fname">'+esc(i.name)+'</span></button>'}).join('');
    strip.scrollLeft=x;
    const counts=folderCounts();
    const cur=choosing&&plan.get(choosing)?.fid;
    list.innerHTML=order().map(f=>'<button type="button" class="fopt'+(f.id===cur?' cur':'')+'" data-into="'+esc(f.id)+'"><i style="--sw:'+folTint(f.c)+'"></i><span>'+esc(f.name)+'</span><small>'+(counts.get(f.id)||0)+'</small></button>').join('')
      +(choosing?'<button type="button" class="fopt" data-into=""><i class="none"></i><span>Nessuna cartella</span></button>':'')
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
      if(choosing){
        plan.set(choosing,fid?{fid,why:'Scelta da te',mine:true}:{none:true,mine:true});const back=choosing;choosing='';
        draw();if(!dlg.open)dlg.showModal();leaving=false;
        tips.querySelector('[data-tip="'+CSS.escape(back)+'"]')?.focus();return
      }
      const ids=(picked.size?[...picked]:left).filter(item);
      if(!await moveItems(ids,fid,true)){if(dlg.open)dlg.close();leaving=false;return}
      const u=used();u[fid]=Date.now();LS.set(KEY,JSON.stringify(u));
      done.push(...ids);into.add(fid);left=left.filter(id=>!ids.includes(id));picked.clear();
      if(left.length){draw();if(!dlg.open)dlg.showModal();leaving=false;list.scrollTop=0}
      else{leaving=false;if(dlg.open)dlg.close();else finish()}
    }finally{busy=false}
  }
  // Conferma: crea le cartelle nuove, sposta ogni file nella sua e lascia Annulla per tutto insieme.
  async function go(){
    if(busy)return;busy=true;
    const made=[];
    const drop=()=>{const empty=made.filter(f=>FOLDERS.get(f.id)===f&&!fCount(f.id));if(empty.length)fPutAll(empty.map(f=>[{id:f.id,name:f.name,c:f.c,at:f.at,del:1},f]))};
    try{
      left=left.filter(item);
      const names=new Map(),to=new Map(),now=Date.now();
      for(const id of ready()){
        const p=plan.get(id);let fid=p.fid;
        if(p.make){
          // Nel frattempo potrebbe esserne nata una con lo stesso nome.
          fid=names.get(p.make)||fList().find(f=>!f.smart&&norm(f.name)===norm(p.make))?.id;
          if(!fid){const f={id:'f'+uid(),name:p.make,c:makeColor(p.make),at:now};made.push(f);fid=f.id}
          names.set(p.make,fid)
        }
        to.set(id,fid)
      }
      if(!to.size){draw();return}
      if(made.length&&!fPutAll(made.map(f=>[f]))){made.length=0;return}
      let prev;
      try{
        const valid=availableFolders();
        if([...to.values()].some(f=>!valid.has(f))){drop();toast('Cartella non disponibile');draw();return}
        prev=await changeFolders([...to.keys()],(old,id)=>to.get(id))
      }catch(e){drop();render();toast('Non riesco a salvare: riprova');return}
      const u=used();for(const f of to.values())u[f]=now;LS.set(KEY,JSON.stringify(u));
      dlg.close();render();syncItemBtns();fAuto();
      const n=prev.size,into=new Set([...prev.keys()].map(id=>to.get(id)));if(!n)return;
      toast(into.size===1?nFiles(n)+' in «'+FOLDERS.get([...into][0]).name+'»':n+' file in '+into.size+' cartelle',async()=>{
        try{
          const valid=availableFolders();
          const undone=await changeFolders([...prev.keys()],(cur,id)=>cur!==to.get(id)?null:valid.has(prev.get(id))?prev.get(id):'');
          drop();if(undone.size!==n)toast('Alcuni elementi sono cambiati nel frattempo')
        }catch(e){toast('Non riesco a salvare: riprova')}
        render();syncItemBtns();fAuto()
      },5000)
    }finally{busy=false}
  }
  tips.addEventListener('click',e=>{
    if(busy)return;const b=e.target.closest('[data-tip]');
    if(b){choosing=b.dataset.tip;draw();list.scrollTop=0;(list.querySelector('.cur')||list.firstElementChild).focus({preventScroll:true})}
    else if(e.target.closest('#sortGo'))go();
    else if(e.target.closest('#sortHand')){plan=null;draw();list.scrollTop=0;list.firstElementChild.focus({preventScroll:true})}
  });
  strip.addEventListener('click',e=>{
    const b=e.target.closest('[data-pick]');if(!b)return;const id=b.dataset.pick;
    picked.has(id)?picked.delete(id):picked.add(id);draw();
    strip.querySelector('[data-pick="'+CSS.escape(id)+'"]')?.focus({preventScroll:true})
  });
  list.addEventListener('click',e=>{const b=e.target.closest('[data-into]');if(b)put(b.dataset.into)});
  const back=()=>{const id=choosing;choosing='';draw();tips.querySelector('[data-tip="'+CSS.escape(id)+'"]')?.focus()};
  $('#sortDone').onclick=()=>choosing?back():dlg.close();
  dlg.addEventListener('cancel',e=>{if(choosing&&e.target===dlg){e.preventDefault();back()}});
  dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});
  dlg.addEventListener('close',()=>{if(!leaving&&!dlg.open)finish()});
  const open=ids=>{
    left=ids.filter(item);picked=new Set();done=[];into=new Set();leaving=false;
    if(!left.length){toast('Questi file non sono più qui');return}
    choosing='';plan=null;
    // Un suggerimento mancato non deve impedire lo smistamento a mano.
    try{const m=suggestFolder(left.map(item));if(m.size)plan=m}catch(e){}
    draw();strip.scrollLeft=0;tips.scrollTop=0;dlg.showModal();list.scrollTop=0
  };
  // Testo letto a pannello aperto: completa solo le righe ancora senza cartella e mai toccate.
  open.refresh=id=>{
    if(!dlg.open||!plan||busy||!left.includes(id)||!item(id)||plan.has(id))return;
    let p;try{p=suggestFolder([item(id)]).get(id)}catch(e){}
    if(p)plan.set(id,p);
    if(!choosing){const at=document.activeElement?.dataset?.tip;draw();if(at)tips.querySelector('[data-tip="'+CSS.escape(at)+'"]')?.focus({preventScroll:true})}
  };
  return open
})();
