/* ---------- note di file e cartelle ----------
   Il testo sta nel campo memo dell'elemento o della cartella: segue spostamenti, cestino e backup
   e non compare tra le note autonome. */
let MEMO=null;
const memoOwner=m=>{const o=m.folder?FOLDERS.get(m.id):items.get(m.id);return o&&!o.del?o:null};
const memoValue=(m,o)=>m.folder?folderMemo(o):memoOf(o);
// Scrive solo se la nota è ancora quella che si stava modificando.
async function writeMemo(m,text,base){
  if(m.folder){
    const f=memoOwner(m);if(!f||folderMemo(f)!==base)throw conflict();
    const next={...f};delete next.memo;
    if(text)next.memo=text;
    // I vecchi «Dettagli» di una scheda Smart diventano la sua nota.
    if(next.smart?.info)next.smart={...next.smart,info:''};
    if(!fPut(next,f))throw Error('cartella')
  }else await changeItems([m.id],i=>{
    if(i.trashedAt||memoOf(i)!==base)throw conflict();
    if(text)i.memo=text;else delete i.memo;
    return true
  });
  render();syncItemBtns();if(!$('#search').hidden)runSearch();
  fAuto()
}
function openMemo(m){
  const o=memoOwner(m),dlg=$('#memoDlg'),ta=$('#memoText');
  if(!o||o.trashedAt||dlg.open)return;
  const text=memoValue(m,o);
  // first: com'era all'apertura, per Annulla. base: l'ultima versione salvata.
  MEMO={...m,first:text,base:text,saving:Promise.resolve(true)};
  ta.maxLength=m.folder?FMEMO_MAX:10000;ta.value=text;ta.readOnly=false;
  $('#memoFor').textContent=m.folder?'Cartella '+o.name:o.name;
  $('#memoStatus').textContent='';$('#memoDrop').hidden=true;$('#memoDel').hidden=!text;
  $('#memoExtract').hidden=m.folder||!String(o.text||'').trim();
  dlg.showModal();ta.focus({preventScroll:true});ta.setSelectionRange(text.length,text.length);ta.scrollTop=0
}
function saveMemo(){
  const m=MEMO;if(!m)return Promise.resolve(false);
  return m.saving=m.saving.then(async()=>{
    const text=$('#memoText').value.trim();
    if(MEMO!==m)return false;
    if(text===m.base)return true;
    try{await writeMemo(m,text,m.base);m.base=text;if(text)m.first=text;return true}
    catch(e){
      $('#memoStatus').textContent=e?.name==='ConflictError'?m.folder?'Nota o cartella cambiate altrove. Copia il testo prima di chiudere.':'Nota o elemento cambiati altrove. Copia il testo, poi riapri Archivio.':'Nota non salvata. Riprova.';
      $('#memoDrop').hidden=false;return false
    }
  })
}
async function closeMemo(){
  const m=MEMO,ta=$('#memoText');if(!m||m.closing)return;
  m.closing=true;ta.readOnly=true;
  const ok=await saveMemo();
  m.closing=false;ta.readOnly=false;
  if(!ok)return;
  $('#memoDlg').close();
  if(m.first&&!m.base)toast('Nota eliminata',async()=>{
    try{await writeMemo(m,m.first,'')}catch(e){toast('Annullamento non riuscito')}
  },4000,'Annulla',false,true)
}
$('#memoDone').onclick=closeMemo;
$('#memoDel').onclick=async()=>{
  const ta=$('#memoText'),m=MEMO,text=ta.value;if(!m||m.closing)return;
  if(m.base)m.first=text.trim()||m.first;ta.value='';await closeMemo();
  if(MEMO===m)ta.value=text   // non si è potuta eliminare: il testo torna al suo posto
};
$('#memoDrop').onclick=()=>$('#memoDlg').close();
$('#memoExtract').onclick=()=>{
  const ta=$('#memoText'),text=String(items.get(MEMO?.id)?.text||'').trim();if(!text)return;
  const start=ta.value.trimEnd(),room=Math.max(0,Math.min(4000,ta.maxLength-start.length-1));
  ta.value=(start?start+'\n':'')+text.slice(0,room);
  $('#memoExtract').hidden=true;
  $('#memoStatus').textContent=text.length>room?'Inseriti solo i primi '+room.toLocaleString('it-IT')+' caratteri.':''
};
$('#memoDlg').addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();closeMemo()}});
$('#memoDlg').addEventListener('cancel',e=>{e.preventDefault();closeMemo()});
$('#memoDlg').addEventListener('click',e=>{if(e.target===$('#memoDlg'))closeMemo()});
$('#memoDlg').addEventListener('close',()=>{if($('#memoDlg').open)return;MEMO=null;$('#memoText').value=''});
// iOS può chiudere l'app in secondo piano: il testo si salva prima.
document.addEventListener('visibilitychange',()=>{if(document.hidden&&MEMO&&$('#memoText').value.trim())saveMemo()});

/* visore: nota e pulsanti nella stessa capsula; con il lettore audio e video la nota sta da sola sopra i comandi */
function syncMemo(){
  const it=vId&&items.get(vId),text=memoOf(it),el=$('#vMemo'),pen=$('#vNote'),bot=$('.vbot');
  const host=vw.classList.contains('mp')?vw:bot;
  if(el.parentNode!==host){if(host===bot)bot.prepend(el);else vw.append(el)}
  const span=el.firstElementChild;
  if(span.textContent!==text){span.textContent=text;span.scrollTop=0}
  el.hidden=!text;vw.classList.toggle('memo',!!text);
  el.setAttribute('aria-label',(it?.trashedAt?'Nota: ':'Modifica nota: ')+text);
  pen.toggleAttribute('data-on',!!text);pen.setAttribute('aria-label',text?'Modifica nota':'Aggiungi una nota');
  sizeMemo()
}
const sizeMemo=()=>vw.style.setProperty('--vm',$('#vMemo').offsetHeight+'px');
new ResizeObserver(sizeMemo).observe($('#vMemo'));
const viewerMemo=()=>{if(vId)openMemo({id:vId})};
$('#vNote').addEventListener('click',viewerMemo);
$('#vMemo').addEventListener('click',viewerMemo);
$('#list').addEventListener('click',e=>{
  const b=e.target.closest('[data-fmemo]');if(b&&!SEL.on)openMemo({folder:true,id:b.dataset.fmemo})
});
