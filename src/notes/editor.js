/* ---------- note ---------- */
let nId=null,nT=null,nSession=null;
function openSheet(el){sbReady(el);document.body.classList.add('shopen');if(el.id==='settings')$('#bSet').classList.add('spun');$('#scrim').classList.add('on');el.inert=false;el.classList.add('on');document.documentElement.style.overflow='hidden'}
function closeSheet(el){document.body.classList.remove('shopen');if(el.id==='settings'){$('#bSet').classList.remove('spun');closeCustom(true);closeSubs(false)}el.classList.remove('on');el.inert=true;$('#scrim').classList.remove('on');updOv()}
function growNote(){const ta=$('#nbody');ta.style.height='auto';ta.style.height=(ta.scrollHeight+2)+'px'}
const PANELS=':is(dialog,.dlg)';
function updOv(){const on=!$('#note').hidden||!$('#search').hidden||!vw.hidden,panel=!!document.querySelector(PANELS+':is([open],.dlg:not([hidden]))'),c=document.body.classList;c.toggle('ovopen',on);c.toggle('dlopen',panel);document.documentElement.style.overflow=on||c.contains('shopen')||panel?'hidden':''}
// La pagina resta ferma anche dietro conferme e finestre, comunque si aprano o si chiudano.
{const seen=new MutationObserver(updOv);for(const el of document.querySelectorAll(PANELS))seen.observe(el,{attributes:true,attributeFilter:['open','hidden']})}
// Chiudendo a metà dell'ingresso l'uscita parte dall'opacità di quel momento, senza un lampo.
const ovParts=el=>el.querySelectorAll('.ss,.ov-bg');
function ovHold(el){for(const [e,o] of [...ovParts(el)].map(e=>[e,getComputedStyle(e).opacity]))e.style.opacity=o==='1'?'':o}
function ovFree(el){for(const e of ovParts(el))e.style.opacity=''}
function showOv(el){clearTimeout(el._t);ovFree(el);el.classList.remove('closing');el.hidden=false;updOv()}
function hideOv(el){if(el.hidden||el.classList.contains('closing'))return;ovHold(el);el.classList.add('closing');clearTimeout(el._t);el._t=setTimeout(()=>{el.hidden=true;el.classList.remove('closing');ovFree(el);updOv()},220)}
function showNotePage(on){const pg=$('#note');if(on){pg.querySelector('.ss').classList.add('full');showOv(pg);document.documentElement.style.overflow='hidden'}else{hideOv(pg);updOv()}}
function renderAtt(){
  const box=$('#natt');if(!box||$('#note').classList.contains('closing'))return;
  const list=nId&&!$('#note').hidden?attOf(nId):[],pend=NP.filter(x=>x.note===nId);
  const old=spots(box);
  box.innerHTML=list.map(a=>{const t=thumbs.get(a.id);return '<div class="ach'+(NEW.has(a.id)?' pop':'')+'"><button type="button" style="display:block;width:100%;height:100%;outline-offset:-3px" data-aid="'+esc(a.id)+'" aria-label="Apri '+esc(a.name)+'">'+(t?'<img src="'+t+'" alt="">'+typeTag(a):'<span class="ae'+(extOf(a.name).length>5?' xs':'')+'">'+esc(extOf(a.name)||'FILE')+'</span><span class="an">'+esc(a.name)+'</span>')+'</button><button class="ax" data-adel="'+esc(a.id)+'" aria-label="Rimuovi '+esc(a.name)+'">'+ico('x',12)+'</button></div>'}).join('')
    +pend.map(x=>'<div class="ach ph-load" data-pid="'+esc(x.id)+'"><span class="ring" style="--p:'+(+x.p||0)+'"></span></div>').join('');
  $('.nss').classList.toggle('has-att',!!(list.length||pend.length));
  glideFrom(box,old);
}
$('#natt').addEventListener('click',e=>{
  const d=e.target.closest('[data-adel]');if(d){e.stopPropagation();const c=d.closest('.ach');if(c)c.classList.add('gone');setTimeout(()=>removeItems([d.dataset.adel]),190);return}
  const a=e.target.closest('[data-aid]');if(a){$('#nbody').blur();openViewer(a.dataset.aid,attOf(nId).map(i=>i.id))}
});
// La graffetta offre file e posizione; la posizione diventa testo con un link a Mappe.
const noteAttMenu=$('#noteAttMenu');
$('#nAtt').addEventListener('click',()=>{
  if(!nSession||nSession.closing||noteAttMenu.open)return;
  noteAttMenu.session=nSession;noteAttMenu.showModal()
});
$('#noteAttCancel').onclick=()=>noteAttMenu.close();
const attSession=()=>{const s=noteAttMenu.session;noteAttMenu.close();return s&&s===nSession&&!s.closing?s:null};
$('#noteAttFiles').addEventListener('click',()=>{
  const session=attSession();if(!session)return;
  // Il tocco sulla voce è ancora un gesto utente per Safari. La nota viene creata solo dopo la scelta.
  const input=$('#ain');input.noteSession=session;input.click()
});
$('#noteAttPlace').addEventListener('click',()=>{
  const session=attSession();if(!session)return;
  const ta=$('#nbody'),start=ta.selectionStart,end=ta.selectionEnd;
  pickPlace(()=>session===nSession&&!session.closing,(title,link)=>{
    const v=ta.value,from=Math.min(start,v.length),to=Math.min(end,v.length);
    insertNote((from&&v[from-1]!=='\n'?'\n':'')+title+'\n'+link+(to<v.length&&v[to]!=='\n'?'\n':''),from,to)
  })
});
$('#ain').addEventListener('change',async e=>{
  const input=e.target,session=input.noteSession,files=[...input.files];
  input.value='';input.noteSession=null;
  await attachFiles(files,session)
});
$('#nbody').addEventListener('paste',e=>{
  if(!e.clipboardData?.files.length||e.clipboardData.getData('text/plain'))return;
  e.preventDefault();
  attachFiles([...e.clipboardData.files],nSession)
});
async function attachFiles(files,session){
  if(!files.length||!session||session!==nSession||session.closing)return false;
  if(!await saveNote(true,()=>attachFiles(files,session))||session!==nSession||!nId)return false;
  const r=await addFiles(files,nId);return !r?.err
}
// Il testo rimane leggibile anche nelle esportazioni .txt e senza strumenti avanzati.
const noteTools=$('#noteTools'),notePanel=$('#notePanel'),noteContent=$('#noteContent');
function noteFeatures(){
  const rich=enabled('notes');
  // Senza strumenti di scrittura la Cronologia compare solo quando la nota ha versioni salvate.
  const past=rich||versions(items.get(nId)).length>0;
  noteTools.hidden=!rich&&!past;
  for(const b of noteTools.children)b.hidden=b.dataset.action==='history'?!past:!rich;
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)$('#nVoice').hidden=true
}
window.addEventListener('featureschange',noteFeatures);
const taskLine=/^([ \t]*- \[)([ xX])(\] )(.*)$/;
function richText(text){
  return text.split(/(\*\*[^*\n]+\*\*|==[^=\n]+==)/g).map((part,i)=>{
    if(!(i%2))return fmtNote(part);
    const tag=part.startsWith('**')?'strong':'mark';
    return '<'+tag+'>'+fmtNote(part.slice(2,-2))+'</'+tag+'>'
  }).join('')
}
function richNote(text){
  // Le righe vuote iniziali non si mostrano ma contano: l'indice serve a spuntare la riga giusta.
  const lines=text.split('\n'),out=[],top=lines.findIndex(l=>l.trim());
  for(let i=top;i<lines.length;i++){
    const line=lines[i],m=line.match(taskLine);
    if(m){
      out.push('<label class="task"><input type="checkbox" data-task="'+i+'"'+(m[2]===' '?'':' checked')+'><span>'+richText(m[4])+'</span></label>')
    }else if(/^\|.*\|$/.test(line)){
      let rows='';
      while(i<lines.length&&/^\|.*\|$/.test(lines[i])){
        rows+='<tr>'+lines[i].slice(1,-1).split('|').map(cell=>'<td>'+richText(cell.trim())+'</td>').join('')+'</tr>';
        i++
      }
      i--;
      out.push('<table>'+rows+'</table>')
    }else if(i===top)out.push('<b class="nt">'+richText(line)+'</b>');
    else out.push('<div>'+ (richText(line)||'<br>')+'</div>')
  }
  return out.join('')
}
$('#nview').addEventListener('change',async e=>{
  const box=e.target,session=nSession,ta=$('#nbody');
  if(!box.matches('[data-task]')||!session||session.closing||items.get(nId)?.trashedAt)return;
  const lines=ta.value.split('\n'),i=+box.dataset.task;
  if(!taskLine.test(lines[i]))return;
  lines[i]=lines[i].replace(taskLine,(_,a,b,c,text)=>a+(box.checked?'x':' ')+c+text);
  ta.value=lines.join('\n');
  if(!await saveNote()&&session===nSession&&!session.closing)editNote()
});
function insertNote(text,start,end){
  const ta=$('#nbody');
  ta.setRangeText(text,start,end,'end');
  ta.dispatchEvent(new Event('input',{bubbles:true}));ta.focus({preventScroll:true})
}
$('#nbody').addEventListener('beforeinput',e=>{
  if(!enabled('notes')||!e.cancelable||e.isComposing||e.inputType!=='insertLineBreak')return;
  const ta=e.target,pos=ta.selectionStart;
  if(pos!==ta.selectionEnd||pos<ta.value.length&&ta.value[pos]!=='\n')return;
  const start=ta.value.slice(0,pos).lastIndexOf('\n')+1;
  const task=ta.value.slice(start,pos).match(taskLine);
  if(!task)return;
  e.preventDefault();
  if(task[4].trim())insertNote('\n- [ ] ',pos,pos);
  else insertNote('',start,pos)
});
const noteModels={
  'Lista della spesa':'Lista della spesa\n- [ ] Frutta\n- [ ] Pane\n- [ ] Latte',
  'Riunione':'Riunione\nData e partecipanti\n\n**Decisioni**\n\n**Prossimi passi**\n- [ ] ',
  'Spese':'Spese\n| Data | Voce | Euro |\n| | | |\n| | | |',
  'Viaggio':'Viaggio\nDestinazione\n\n**Da preparare**\n- [ ] Documenti\n- [ ] Prenotazioni'
};
function panel(title){
  noteContent.onclick=null;noteContent.replaceChildren();$('#noteTitle').textContent=title;notePanel.showModal()
}
notePanel.addEventListener('keydown',e=>e.stopPropagation());

$('#noteExit').onclick=()=>notePanel.close();
notePanel.addEventListener('close',()=>{if(!notePanel.open){noteContent.onclick=null;noteContent.replaceChildren()}});
function versions(n){
  return Array.isArray(n?.history)?n.history.filter(v=>typeof v?.body==='string'&&Number.isFinite(v.at)).slice(0,20):[]
}
async function noteHistory(){
  const session=nSession;
  if(!await saveNote()||session!==nSession||session.closing||notePanel.open)return;
  const list=versions(items.get(nId));
  panel('Cronologia');
  noteContent.innerHTML='<p>Ultime 20 versioni del testo. Gli allegati non cambiano.</p>'+
    (list.length?list.map((v,i)=>'<details><summary>'+esc(new Date(v.at).toLocaleString(LC))+' · '+esc(v.body.slice(0,44))+'</summary><p>'+esc(v.body)+'</p><button data-restore="'+i+'">Ripristina testo</button></details>').join(''):'<p>Nessuna versione precedente.</p>');
  noteContent.onclick=async e=>{
    const v=list[e.target.dataset.restore];if(!v||session!==nSession)return;
    session.snapshotAt=0;notePanel.close();
    insertNote(v.body,0,$('#nbody').value.length);
    if(await saveNote())toast('Testo ripristinato')
  }
}
async function recordNote(){
  const session=nSession;
  panel('Nota vocale');
  const status=document.createElement('p');status.textContent='Attendo il microfono…';noteContent.append(status);
  let stream,rec,timer,url;
  const stopHidden=()=>{if(document.hidden&&rec?.state==='recording')rec.stop()};
  document.addEventListener('visibilitychange',stopHidden);
  const release=()=>{
    document.removeEventListener('visibilitychange',stopHidden);
    clearInterval(timer);stream?.getTracks().forEach(t=>t.stop())
  };
  const valid=()=>notePanel.open&&status.isConnected&&nSession===session;
  notePanel.addEventListener('close',()=>{release();noteContent.querySelector('audio')?.pause();if(url)URL.revokeObjectURL(url)},{once:true});
  try{
    stream=await navigator.mediaDevices.getUserMedia({audio:true});
    if(!valid()||document.hidden){release();status.textContent="Registrazione annullata";return}
    const chunks=[],button=document.createElement('button'),start=Date.now();
    rec=new MediaRecorder(stream);
    rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
    rec.onstop=()=>{
      release();if(!valid())return;
      if(!chunks.length){status.textContent='Nessun audio registrato';button.remove();return}
      const type=chunks[0].type||rec.mimeType,extension=type.includes('mp4')?'m4a':type.includes('ogg')?'ogg':'webm';
      const file=new File(chunks,'Voce-'+start+'.'+extension,{type});
      const player=document.createElement('audio');player.src=url=URL.createObjectURL(file);
      const controls=mediaPlayer(player,{blob:file,compact:true});button.before(player,controls.el);status.textContent='Ascolta prima di allegare';button.textContent='Allega audio';
      // Il pannello si chiude solo con la nota salvata: altrimenti la registrazione andrebbe persa.
      button.onclick=async()=>{
        button.disabled=true;const ok=await attachFiles([file],session);button.disabled=false;
        if(!valid())return;
        if(ok)notePanel.close();else status.textContent='Audio non salvato: la registrazione è ancora qui. Libera spazio e riprova.'
      }
    };
    button.onclick=()=>{if(rec.state==='recording')rec.stop()};
    rec.start();button.textContent='Ferma';noteContent.append(button);status.textContent='Registrazione in corso…';
    timer=setInterval(()=>{
      const seconds=Math.floor((Date.now()-start)/1000);
      status.textContent='Registrazione · '+seconds+' s di 300 s';
      if(seconds>=300&&rec.state==='recording')rec.stop()
    },500)
  }catch(e){release();status.textContent='Microfono non disponibile. Controlla i permessi del browser.'}
}
noteTools.addEventListener('pointerdown',e=>{if(e.target.closest('button'))e.preventDefault()});
noteTools.addEventListener('click',e=>{
  const action=e.target.closest('[data-action]')?.dataset.action,ta=$('#nbody');
  if(!action||!nSession||nSession.closing)return;
  const start=ta.selectionStart,end=ta.selectionEnd,text=ta.value.slice(start,end);
  if(action==='history'){noteHistory();return}
  if(action==='voice'){recordNote();return}
  if(action==='models'){
    panel('Inserisci modello');
    noteContent.innerHTML=Object.keys(noteModels).map(k=>'<button class="model">'+k+'</button>').join('');
    noteContent.onclick=e=>{
      const value=noteModels[e.target.textContent];if(!value)return;
      notePanel.close();insertNote((end?'\n':'')+value+(end<ta.value.length?'\n':''),end,end)
    };return
  }
  if(action==='task'){
    const from=ta.value.slice(0,start).lastIndexOf('\n')+1;
    const next=ta.value.indexOf('\n',end>start?end-1:end);
    const until=next<0?ta.value.length:next;
    const lines=ta.value.slice(from,until).split('\n'),remove=lines.every(l=>taskLine.test(l));
    insertNote(lines.map(l=>remove?l.slice(l.indexOf('] ')+2):taskLine.test(l)?l:'- [ ] '+l).join('\n'),from,until);
    return
  }
  if(action==='table'){insertNote((end?'\n':'')+'| Voce | Valore |\n| | |\n',end,end);return}
  const marker=action==='bold'?'**':'==',sample=text||'testo';
  insertNote(marker+sample+marker,start,end);
  if(!text)ta.setSelectionRange(start+2,start+2+sample.length)
});
function noteHTML(t){
  // In lettura liste e grassetti si vedono sempre: l'interruttore riguarda solo la barra per scriverli.
  t=String(t||'').replace(/\r\n?/g,'\n');
  return t.trim()?richNote(t):'<span class="nv-empty">Nessun testo</span>'
}
function fmtNote(t){
  return esc(t).replace(/(https?:\/\/(?:\([^\s<()]*\)|[^\s<])*?)(?=[.,;:!?)\]]*(?:\s|$|&quot;|&#39;|&lt;|&gt;))/g,'<a href="$1" target="_blank" rel="noopener">$1</a>').replace(/(^|\s)(#[\p{L}\p{N}_-]+)/gu,'$1<span class="tag">$2</span>');
}
// le note esistenti si aprono in lettura; si modificano solo con la matita
function editNote(){if(items.get(nId)?.trashedAt)return;
  const ta=$('#nbody'),l=ta.value.length;$('.nss').classList.remove('ro');
  growNote();ta.focus({preventScroll:true});ta.setSelectionRange(l,l)
}
$('#nEdit').addEventListener('click',editNote);
document.querySelector('.nbar').addEventListener('click',e=>{const b=e.target.closest('[data-nb]');if(b)$('#'+b.dataset.nb).click()});
$('#nClose').addEventListener('click',()=>closeNote());
function openNote(id){
  if(nSession){if(nId!==id)toast('Chiudi la nota corrente prima di aprirne un’altra');return}
  if(id&&!items.has(id))return;
  nId=id||null;const ta=$('#nbody');const n=id&&items.get(id);ta.value=n?n.body:'';
  noteFeatures();rememberOpen(n);nSession={fresh:!n,base:ta.value,closing:false,item:n};
  $('#nwhen').textContent=n?new Date(n.updatedAt||n.addedAt).toLocaleDateString(LC,{day:'numeric',month:'short'})+', '+new Date(n.updatedAt||n.addedAt).toLocaleTimeString(LC,{hour:'2-digit',minute:'2-digit'}):'Nuova nota';showNotePage(true);renderAtt();growNote();$('.nss').classList.toggle('ro',!!n);$('#note').classList.toggle('trashed',!!n?.trashedAt);if(n?.trashedAt)$('#nwhen').textContent=leftText(n);syncItemBtns();if(n){$('#nview').innerHTML=noteHTML(n.body);if(n.trashedAt)$('#nview').querySelectorAll('[data-task]').forEach(b=>b.disabled=true);$('#nview').scrollTop=0}else ta.focus({preventScroll:true})}
let SAVING=Promise.resolve();
function saveNote(attach=false,retry){
  const session=nSession;
  if(!session||session.closing||$('#note').hidden)return Promise.resolve(false);
  clearTimeout(nT);
  const run=()=>saveNote1(session,attach===true,retry);
  SAVING=SAVING.then(run,run);return SAVING
}
async function saveNote1(session,attach,retry=()=>saveNote(),again=false){
  if(session!==nSession)return false;
  const body=$('#nbody').value;
  try{
    if(!nId){
      if(!attach&&!body.trim())return true;
      const now=Date.now(),n={id:uid(),kind:'note',body,addedAt:now,updatedAt:now,...fNew()};
      await put('items',n);items.set(n.id,n);nId=n.id;syncItemBtns();
    }else{
      const changed=body!==session.base;
      if(!changed&&!attach)return true;
      const n=items.get(nId);
      if(!n||String(n.body||'').replace(/\r\n?/g,'\n')!==session.base){
        toast('Nota cambiata altrove. Copia il testo prima di ricaricare.',null,6000);return false
      }
      if(!changed)return true;
      const up={...n,body,updatedAt:Date.now()};
      // Un punto di ripristino per sessione e poi ogni cinque minuti di modifiche.
      const snapshot=changed&&session.base.trim()&&up.updatedAt-(session.snapshotAt||0)>=300000;
      if(snapshot){
        const prev={body:session.base,at:n.updatedAt||n.addedAt||up.updatedAt};
        up.history=[prev,...versions(n)].slice(0,20)
      }
      await put('items',up);items.set(up.id,up);
      if(snapshot)session.snapshotAt=up.updatedAt;
    }
    session.base=body;return true
  }catch(e){
    // Se è cambiato altro (preferiti, cartella) e il testo è lo stesso, si riprova sulla versione aggiornata.
    if(e?.name==='ConflictError'&&nId&&!again){
      const id=nId,cur=await get('items',id).catch(()=>null);
      if(session!==nSession)return false;
      if(cur&&!cur.trashedAt===!items.get(id)?.trashedAt&&String(cur.body||'').replace(/\r\n?/g,'\n')===session.base){
        items.set(id,cur);return saveNote1(session,attach,retry,true)
      }
    }
    if(e?.name==='ConflictError')toast('Nota cambiata altrove. Copia il testo prima di ricaricare.',null,6000);
    else toast('Nota non salvata',()=>{if(session===nSession)retry()},6000,'Riprova');
    return false
  }
}
async function closeNote(deleting=false){
  const session=nSession;
  if(!session||session.closing)return;
  const ta=$('#nbody');ta.readOnly=true;
  const saved=saveNote();session.closing=true;
  try{
    if(!await saved||session!==nSession)return;
    const id=nId,n=id&&items.get(id);
    if(deleting===true&&n?.trashedAt&&!await destroyItems([id]))return;
    if(deleting!==true&&session.fresh&&n&&!n.trashedAt&&!String(n.body||'').trim()&&!versions(n).length
        &&![...items.values()].some(a=>a.note===id)&&!NP.some(x=>x.note===id)){
      try{await purge([id])}catch(e){toast('Impossibile eliminare la bozza vuota');return}
    }
    ta.blur();resumeFresh();showNotePage(false);nId=null;nSession=null;
    if(deleting===true&&id&&items.has(id)&&!items.get(id).trashedAt)removeItem(id);
    // Nota solo letta: fuori dalla Home l'elenco è già giusto.
    else if(filter==='all'&&!ARCH&&!TRASH||!session.item||items.get(id)!==session.item)render();
    setTimeout(()=>{if($('#note').hidden&&!nSession)ta.value=''},260);
  }finally{session.closing=false;ta.readOnly=false}
}
$('#nbody').addEventListener('focus',()=>$('.nss').classList.remove('full'));
$('#nbody').addEventListener('blur',()=>{$('.nss').classList.add('full')});
$('#nbg').addEventListener('click',()=>closeNote());
$('#nbody').addEventListener('input',()=>{growNote();clearTimeout(nT);nT=setTimeout(saveNote,500)});
$('#nDone').addEventListener('click',closeNote);
$('#nDel').addEventListener('click',()=>closeNote(true));
$('#nBack').addEventListener('click',async()=>{const id=nId;await closeNote();if($('#note').hidden||!nSession)restoreItems([id])});
$('#nShare').addEventListener('click',async()=>{
  const session=nSession,text=$('#nbody').value;
  if(!session||session.closing||session.sharing)return;
  if(nId&&NP.some(p=>p.note===nId)){toast('Attendi il caricamento degli allegati');return}
  const active=()=>session===nSession&&!session.closing;
  const shareText=async()=>{
    if(!active())return;
    if(!text.trim()){toast('Nessun testo da condividere');return}
    try{
      if(navigator.share)await navigator.share({text});
      else{await navigator.clipboard.writeText(text);toast('Copiata')}
    }catch(e){if(active()&&e?.name!=='AbortError')toast('Impossibile condividere il testo')}
  };
  const attachments=nId?attOf(nId):[];
  if(!attachments.length)return shareText();
  // Mai inviare una nota incompleta senza avvisare.
  const failed=msg=>{
    if(active())toast(msg,text.trim()?shareText:null,6000,'Solo testo')
  };
  if(!navigator.share||!navigator.canShare)return failed('Condivisione allegati non disponibile');
  session.sharing=true;
  try{
    const files=[];
    for(const a of attachments){
      const b=await get('blobs',a.id);
      if(!active())return;
      if(!b)return failed('Un allegato non è disponibile');
      files.push(new File([b],a.name,{type:a.type||b.type||'application/octet-stream'}))
    }
    const data=text.trim()?{text,files}:{files};
    if(!navigator.canShare(data))return failed('Condivisione allegati non disponibile');
    await navigator.share(data)
  }catch(e){if(e?.name!=='AbortError')failed('Impossibile condividere gli allegati')}
  finally{session.sharing=false}
});
