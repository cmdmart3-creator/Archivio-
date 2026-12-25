function manageLinks(f){
  const dlg=$('#linksDlg'),box=$('#linkOptions'),search=$('#linkSearch'),save=$('#linkSave');
  const pool=liveItems().filter(i=>!i.archived&&!i.note),edits=new Map();
  let limit=60;
  function refresh(){
    const tokens=norm(search.value).split(/\s+/).filter(Boolean);
    const matches=pool.filter(i=>tokens.every(t=>searchText(i).includes(t)));
    box.innerHTML=matches.slice(0,limit).map(i=>{
      const checked=edits.get(i.id)??linked(i,f);
      return '<label class="fopt"><input type="checkbox" data-link="'+esc(i.id)+'"'+(checked?' checked':'')+'><span>'+esc(itemTitle(i))+'</span><small>'+(autoLink(i,f.smart)?'Regola':i.kind==='note'?'Nota':esc(KN[i.kind]||'File'))+'</small></label>'
    }).join('')+(matches.length>limit?'<button class="fopt" id="moreLinks">Mostra altri</button>':'')||'<p class="smart-info">Nessun elemento disponibile</p>';
    const more=$('#moreLinks');if(more)more.onclick=()=>{limit+=60;refresh()}
  }
  search.value='';search.oninput=()=>{limit=60;refresh();box.scrollTop=0};
  box.onchange=e=>{const el=e.target,id=el.dataset.link;if(!id)return;
    if(!items.has(id))return;
    if(el.checked===linked(items.get(id),f))edits.delete(id);else edits.set(id,el.checked)};
  $('#linkCancel').onclick=()=>dlg.close();
  save.onclick=async()=>{
    if(FOLDERS.get(f.id)!==f){dlg.close();toast('Scheda modificata, riaprila');return}
    save.disabled=true;$('#linkCancel').disabled=true;
    try{
      if(edits.size)await changeItems(edits.keys(),i=>{
        const automatic=autoLink(i,f.smart),checked=edits.get(i.id);
        for(const key of ['links','excluded']){
          const ids=(Array.isArray(i[key])?i[key]:[]).filter(id=>id!==f.id);
          if(key==='links'?checked&&!automatic:!checked&&automatic)ids.push(f.id);
          if(ids.length)i[key]=ids;else delete i[key]
        }
        return true
      });
      dlg.close();render();if(edits.size)fAuto()
    }catch(e){dlg.close();toast('Collegamenti non salvati. Riprova.')}
    finally{save.disabled=false;$('#linkCancel').disabled=false}
  };
  dlg.onclose=()=>{if(dlg.open)return;box.replaceChildren();search.value='';box.onchange=search.oninput=save.onclick=null};
  refresh();dlg.showModal();box.scrollTop=0
}
$('#list').addEventListener('click',e=>{
  const btn=e.target.closest('[data-links]');if(!btn)return;
  const f=FOLDERS.get(btn.dataset.links);if(f?.smart&&!f.del)manageLinks(f)
});
const folTint=c=>tintHex(c)||PAL.teal[4];   // un colore dell'app o uno qualsiasi, #rrggbb
function folhead(fid,count){const f=fid&&FOLDERS.get(fid);if(!f||f.del)return '';const n=count??fCount(fid);
  return '<div class="folhead" style="--fc:'+folTint(f.c)+'"><i></i><b>'+n+(n===1?' elemento':' elementi')+'</b><button class="cb sm" data-fedit="'+esc(f.id)+'" aria-label="Modifica cartella">'+ico('pen',18)+'</button></div>'}
function folderNote(f){
  const text=folderMemo(f),at=' data-fmemo="'+esc(f.id)+'"';
  return text?'<button class="fmemo has"'+at+' aria-label="Modifica la nota della cartella: '+esc(text)+'"><small>'+ico('pen',14)+'Nota della cartella</small><span>'+esc(text)+'</span></button>'
    :'<button class="fmemo"'+at+'>'+ico('pen',16)+'Aggiungi una nota alla cartella</button>'
}
function folderCounts(){
  const counts=new Map();
  for(const i of items.values())if(i.folderId&&live(i)&&!i.archived&&!i.note)
    counts.set(i.folderId,(counts.get(i.folderId)||0)+1);
  return counts;
}
function foldersView(){const L=fList(),counts=folderCounts(),free=liveItems().filter(i=>!i.archived&&!i.note);
  // Una cartella eliminata altrove esce anche dalla selezione.
  if(SEL.on){for(const id of SEL.ids)if(!L.some(f=>f.id===id))SEL.ids.delete(id);selCount()}
  return '<div class="folgrid">'+L.map(f=>{const n=f.smart?free.filter(i=>linked(i,f)).length:counts.get(f.id)||0;return '<button type="button" class="dcard folcard'+selc(f)+'"'+press(f)+' data-fopen="'+esc(f.id)+'" style="--fc:'+folTint(f.c)+'">'+mk(f)+(f.smart?'<b>Smart</b>':ico('folder',24))+'<span><span class="foln">'+esc(f.name)+'</span><span class="sub" style="display:block">'+n+(n===1?' elemento':' elementi')+'</span></span></button>'}).join('')
   +'</div>'
   +(L.length?'':'<div class="nofold">'+ico('folder',44)+'<b>Ancora nessuna cartella</b><span>Tieni insieme foto, file e documenti.</span><br><button type="button" data-fnew>'+ico('folderAdd',20)+'Crea la prima cartella</button></div>')+archLink()}
const FNEXT=['sky','violet','orange','mint','ruby','yellow'];   // gli stessi sei di ONEWORD, uno diverso a ogni cartella
const fAuto=()=>setTimeout(()=>{try{tgAuto()}catch(e){}},4000);
function fDialog(o){
  if(fDialog.cur)fDialog.cur(null);
  return new Promise(res=>{
    const d=$('#fdlg'),inp=$('#fIn'),mv=$('#fMove'),sws=$('#fSws'),move=o.mode==='move';let col=tintHex(o.c)?o.c:'teal';
    let smart=!!o.smart;
    const mode=$('#folderKind');
    $('#fdlg .fbody').scrollTop=0;
    $('#fKinds').hidden=move||!!o.del||!!o.classicOnly;
    $('#smartQuery').value=o.smart?.query||'';
    $('#smartAdvanced').open=!!o.smart?.range;
    setRange('smart',o.smart?.range);
    // Il tipo Note serve solo a chi ne ha ancora.
    $('#smartType [value=note]')?.remove();if(o.smart?.type==='note'||hasNotes())$('#smartType').add(new Option('Note','note'));
    $('#smartType').value=o.smart?.type||'';$('#smartFav').checked=!!o.smart?.fav;
    function setKind(on){
      smart=on;$('#smartFields').hidden=!on;
      $('#fDel').textContent=on?'Elimina scheda':'Elimina cartella';
      $('#fHow').textContent=on?'Le regole collegano gli elementi che le rispettano tutte. Senza regole scegli tu cosa collegare. Gli originali restano al loro posto.':'Ci metti tu foto e file.';
      inp.placeholder=on?'Nome della scheda':'Nome della cartella';inp.setAttribute('aria-label',inp.placeholder);
      for(const b of mode.children){const active=(b.dataset.kind==='smart')===on;b.classList.toggle('on',active);b.setAttribute('aria-pressed',active)}
    }
    mode.onclick=e=>{if(e.target.dataset.kind)setKind(e.target.dataset.kind==='smart')};setKind(smart);
    clearTimeout(d._t);
    // Il colore si vede sull'icona accanto al nome; l'ultimo cerchio mostra quello scelto fuori dai sei.
    const tint=id=>{
      col=id;$('#fNew').style.setProperty('--fc',folTint(id));
      const own=!ONEWORD.includes(id),any=sws.querySelector('.any');
      sws.querySelectorAll('button').forEach(x=>{const on=x.dataset.v===id;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});
      any.classList.toggle('on',own);any.style.background=own?folTint(id):'';$('#fAny').value=folTint(id)
    };
    $('#fT').textContent=o.title;$('#fForm').hidden=move;mv.hidden=!move;$('#fOk').hidden=move;$('#fDel').hidden=!o.del;$('#fOk').textContent=o.ok||'Salva';
    if(move){
      const row=(id,name,n,c)=>'<button type="button" class="fopt'+(o.cur===id?' cur':'')+'"'+(c?' style="--fc:'+c+'"':'')+(o.cur===id?' aria-current="true"':'')+' data-fid="'+esc(id)+'">'+ico(id?'folder':'x',22)+'<span>'+esc(name)+'</span>'+(o.cur===id?ico('check',18):n==null?'':'<small>'+n+'</small>')+'</button>';
      const counts=folderCounts();
      mv.innerHTML=fList().filter(f=>!f.smart).map(f=>row(f.id,f.name,counts.get(f.id)||0,folTint(f.c))).join('')+row('','Nessuna cartella',null,'')+'<button type="button" class="fopt add" data-fid="__new">'+ico('folderAdd',22)+'<span>Nuova cartella…</span></button>';
    }else{
      inp.value=o.name||'';sws.innerHTML=cSwatches(ONEWORD,'fAny');tint(col)
    }
    d.hidden=false;d.classList.remove('out');void d.offsetWidth;d.classList.add('in');
    const origin=document.activeElement;
    if(move)mv.querySelector('button').focus({preventScroll:true});
    else setTimeout(()=>{const now=document.activeElement;if(fDialog.cur===done&&(now===origin||!now?.matches('#fCard input,#fCard select'))){inp.focus();if(!o.name)inp.select()}},70);
    const done=v=>{if(fDialog.cur!==done)return;fDialog.cur=null;$('#fOk').onclick=$('#fNo').onclick=$('#fBg').onclick=$('#fDel').onclick=inp.onkeydown=mv.onclick=sws.onclick=sws.oninput=null;inp.blur();if(origin&&origin.isConnected)origin.focus({preventScroll:true});d.classList.remove('in');d.classList.add('out');clearTimeout(d._t);d._t=setTimeout(()=>{d.hidden=true;d.classList.remove('out')},220);res(v)};
    fDialog.cur=done;
    const save=()=>{const n=inp.value.replace(/\s+/g,' ').trim();if(!n){inp.focus();return}
      const range=smart?readRange('smart'):o.smart?.range;
      if(range===false){$('#smartAdvanced').open=true;$('#smartError').scrollIntoView({block:'nearest'});return}
      done({name:n.slice(0,40),c:col,...(smart?{smart:smartData({range,info:o.smart?.info,query:$('#smartQuery').value,type:$('#smartType').value,fav:$('#smartFav').checked})}:{})})};
    $('#fOk').onclick=save;inp.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();save()}};
    $('#fNo').onclick=$('#fBg').onclick=()=>done(null);$('#fDel').onclick=()=>done('del');
    mv.onclick=e=>{const b=e.target.closest('[data-fid]');if(b)done({id:b.dataset.fid})};
    sws.onclick=e=>{const b=e.target.closest('button[data-v]');if(b)tint(b.dataset.v)};sws.oninput=e=>tint(e.target.value);
  })}
async function newFolder(kind='classic'){
  const r=await fDialog({mode:'name',title:'Nuova cartella',classicOnly:kind==='move',ok:'Crea',c:FNEXT[fList().length%FNEXT.length]});
  if(!r||r==='del')return null;
  const f={id:'f'+Date.now().toString(36)+Math.random().toString(36).slice(2,7),...r,at:Date.now()};
  if(!fPut(f))return null;if(f.smart)goView('f:'+f.id);else render();fAuto();return f}
// L'icona nella testata: dalla Home apre la cartella appena creata, in Cartelle resta nell'elenco.
$('#bFolder').addEventListener('click',async()=>{const home=filter==='all',f=await newFolder();if(home&&f&&!f.smart)goView('f:'+f.id)});
$('#list').addEventListener('click',e=>{if(e.target.closest('[data-fnew]'))newFolder()});
async function editFolder(id){
  const f=FOLDERS.get(id);if(!f||f.del)return;
  const r=await fDialog({mode:'name',title:f.smart?'Scheda Smart':'Cartella',smart:f.smart,name:f.name,c:f.c,ok:'Salva',del:true});
  if(!r)return;
  if(r==='del'){await deleteFolders([id]);return}
  if(!fPut({...f,...r},f))return;
  render();fAuto()}

// Elimina le cartelle e, se richiesto, sposta nel cestino gli elementi che mostrano.
// Le schede Smart mostrano elementi che stanno altrove: si elimina sempre soltanto la scheda.
async function deleteFolders(ids){
  const list=ids.map(id=>FOLDERS.get(id)).filter(f=>f&&!f.del);if(!list.length)return false;
  const many=list.length>1,smart=list.filter(f=>f.smart).length,only=smart===list.length;
  const own=new Set(list.filter(f=>!f.smart).map(f=>f.id)),inside=[...items.values()].filter(i=>own.has(i.folderId)&&live(i)&&!i.archived&&!i.note).map(i=>i.id),n=inside.length;
  const kept=[...items.values()].some(i=>own.has(i.folderId)&&live(i)&&i.archived&&!i.note);
  const title='Elimina '+(many?list.length+(only?' schede':' cartelle'):only?'scheda':'cartella');
  const keep=smart?'Gli elementi '+(smart>1?'delle schede Smart':'della scheda Smart')+' restano in Archivio.':'';
  const answer=await ask(n?{title,n,sub:(n===1?'elemento all’interno. Se elimini anche il contenuto, resta':'elementi all’interno. Se elimini anche i contenuti, restano')+' nel cestino per '+TRASH_DAYS+' giorni.'+(keep?' '+keep:''),
    alt:many?'Solo le cartelle':'Solo la cartella',ok:many?'Cartelle e contenuti':'Cartella e contenuti'}
    :{title,n:null,sub:[keep,kept?'Gli elementi archiviati restano negli Archiviati.':''].filter(Boolean).join(' ')||(many?'Le cartelle sono vuote.':'La cartella è vuota.'),ok:'Elimina'});
  if(!answer)return false;
  let gone=[];
  if(n&&answer!=='alt'){
    try{gone=await changeTrash(inside,true)}
    catch(e){render();toast('Niente eliminato. Riapri Archivio e riprova.');return false}
  }
  const dead=list.map(f=>({id:f.id,name:f.name,c:f.c,at:f.at,del:1}));
  if(!fPutAll(dead.map((d,k)=>[d,list[k]]))){
    // Le cartelle restano: rimetti a posto anche i contenuti.
    if(gone.length)try{await changeTrash(gone.map(i=>i.id),false)}catch(e){toast('Cartella non eliminata. I contenuti sono nel cestino.')}
    render();return false
  }
  // La cartella è già nascosta. Rimuovi soltanto i riferimenti ancora validi.
  let ok=true,prev=new Map();
  try{prev=await changeFolders([...items.values()].filter(i=>own.has(i.folderId)).map(i=>i.id),cur=>own.has(cur)?'':null)}catch(e){ok=false}
  if(SEL.on)endSel();
  if(list.some(f=>filter==='f:'+f.id))goView('folders');else render();
  const what=many?list.length+(only?' schede eliminate':' cartelle eliminate'):only?'Scheda eliminata':'Cartella eliminata';
  toast(!ok?what+', alcuni riferimenti non sono stati aggiornati':gone.length?what+', contenuti nel cestino':what,async()=>{
    if(!fPutAll(list.map((f,k)=>[{...f},dead[k]])))return;
    try{
      if(gone.length)await changeTrash(gone.map(i=>i.id),false);
      // Non toccare ciò che nel frattempo è stato spostato in un'altra cartella.
      await changeFolders([...prev.keys()],(cur,id)=>cur?null:prev.get(id))
    }catch(e){toast('Cartella ripristinata, ma non tutti i contenuti')}
    render();fAuto()
  },4000,'Annulla',false,true);
  fAuto();return true
}

// Ogni spostamento legge la versione corrente e conserva i campi modificati in altre schede.
// Restituire null dalla funzione di scelta lascia invariata la cartella.
async function changeFolders(ids,choose){
  const updates=new Map(),prev=new Map();
  if(!ids.length)return prev;
  await tx('items','readwrite',store=>{
    updates.clear();prev.clear();
    for(const id of new Set(ids)){
      const req=store.get(id);
      req.onsuccess=()=>{
        const it=req.result;if(!it||it.note)return;
        const old=it.folderId||'',next=choose(old,id);
        if(next===null||next===old)return;
        if(next)it.folderId=next;else delete it.folderId;
        it.modAt=Math.max(Date.now(),(+it.modAt||0)+1);
        store.put(it);updates.set(id,it);prev.set(id,old);
      };
    }
  });
  for(const [id,it] of updates)items.set(id,it);
  return prev;
}
function availableFolders(){
  const raw=localStorage.getItem(FKEY);
  return new Set((raw===null?[]:JSON.parse(raw)).filter(f=>!f.del&&!f.smart).map(f=>f.id));
}
async function moveItems(ids,fid,quiet){
  const f=fid&&FOLDERS.get(fid);let prev;
  try{
    if(fid&&(!f||f.del||!availableFolders().has(fid))){toast('Cartella non disponibile');return false}
    prev=await changeFolders(ids,()=>fid);
  }catch(e){render();toast('Non riesco a salvare: riprova');return false}
  render();syncItemBtns();
  const n=prev.size;if(!n)return true;fAuto();if(quiet)return true;
  toast(n>1?n+(fid?' elementi in «'+f.name+'»':' elementi tolti dalla cartella'):(fid?'Spostato in «'+f.name+'»':'Tolto dalla cartella'),async()=>{
    try{
      const valid=availableFolders();
      const undone=await changeFolders([...prev.keys()],(cur,id)=>{
        const old=prev.get(id);
        // Non annullare spostamenti più recenti o ripristinare cartelle eliminate.
        if(cur!==fid)return null;
        return old&&valid.has(old)?old:'';
      });
      if(undone.size!==prev.size)toast('Alcuni elementi sono cambiati nel frattempo');
    }catch(e){toast('Non riesco a salvare: riprova')}
    render();syncItemBtns();fAuto()});
  return true}
async function chooseFolder(ids){
  ids=ids.filter(id=>{const it=items.get(id);return it&&!it.note});
  if(!ids.length){toast('Gli allegati restano con la loro nota');return false}
  const cur=new Set(ids.map(id=>{const f=folderOf(items.get(id));return f?f.id:''}));
  const r=await fDialog({mode:'move',title:ids.length>1?'Sposta '+ids.length+' elementi':'Sposta in cartella',cur:cur.size===1?[...cur][0]:null});
  if(!r)return false;
  let fid=r.id;if(fid==='__new'){const f=await newFolder('move');if(!f)return false;fid=f.id}
  return moveItems(ids,fid)}
$('#sFold').addEventListener('click',async()=>{const ids=[...SEL.ids];if(!ids.length)return;if(await chooseFolder(ids))endSel()});
$('#vFold').addEventListener('click',()=>{if(vId)chooseFolder([vId])});
$('#nbFold').addEventListener('click',()=>{if(nId)chooseFolder([nId])});
