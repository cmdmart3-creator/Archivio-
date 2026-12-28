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
/* La tastiera di iOS copre la pagina senza rimpicciolirla: la capsula sale di quanto manca.
   Le misure di iOS possono arrivare tardi, restare spostate o dire che la tastiera non c'è. Finché si scrive con il tocco
   la capsula quindi non scende mai: starebbe sotto i tasti, invisibile. */
const memoKb={};let memoTimer=0;
const memoTouch=()=>!!window.visualViewport&&matchMedia('(pointer:coarse) and (hover:none)').matches;
const memoHigh=()=>Math.max(innerHeight,document.documentElement.clientHeight);
const memoSide=()=>matchMedia('(orientation:portrait)').matches?'high':'wide';
const memoLift=kb=>$('#memoDlg').style.setProperty('--kb',Math.round(kb)+'px');
const placeMemo=()=>{
  const v=window.visualViewport;if(!v||!$('#memoDlg').open||v.scale>1.01)return;
  const typing=memoTouch()&&document.activeElement===$('#memoText'),kb=Math.max(0,memoHigh()-v.height-(typing?0:v.offsetTop));
  if(kb>120)memoKb[memoSide()]=kb;else if(typing)return;
  // La pagina spostata da iOS per mostrare il campo torna al suo posto: la capsula è già sopra la tastiera.
  if(typing&&v.offsetTop>1)window.scrollTo(window.scrollX,window.scrollY);
  memoLift(kb)
};
// Si parte già dove arriverà la tastiera, compresa la barra con la spunta: un campo coperto farebbe scorrere tutta la pagina.
function guessMemo(){
  if(!memoTouch())return;
  const side=memoSide();memoLift(memoKb[side]||memoHigh()*(side==='high'?.46:.58));
  clearTimeout(memoTimer);memoTimer=setTimeout(placeMemo,700)
}
for(const type of ['resize','scroll'])window.visualViewport?.addEventListener(type,placeMemo);
// L'altezza segue il testo; dove field-sizing non c'è la calcola questa.
const fitMemo=()=>{
  if(CSS.supports('field-sizing','content'))return;
  const ta=$('#memoText'),y=ta.scrollTop;ta.style.height='auto';ta.style.height=ta.scrollHeight+'px';ta.scrollTop=y
};
// read: la nota si apre intera e senza tastiera; toccando il testo si scrive.
function openMemo(m,read){
  const o=memoOwner(m),dlg=$('#memoDlg'),ta=$('#memoText');
  if(!o||o.trashedAt||dlg.open)return;
  const text=memoValue(m,o);
  // first: com'era all'apertura, per Annulla. base: l'ultima versione salvata.
  MEMO={...m,first:text,base:text,saving:Promise.resolve(true)};
  ta.maxLength=m.folder?FMEMO_MAX:10000;ta.value=text;ta.readOnly=false;
  $('#memoFor').textContent=m.folder?'Cartella '+o.name:o.name;
  $('#memoStatus').textContent='';$('#memoDrop').hidden=true;$('#memoDel').hidden=!text;
  dlg.classList.remove('writing','tabbed');dlg.classList.toggle('onview',!m.folder&&!vw.hidden);dlg.style.removeProperty('--kb');clearTimeout(memoTimer);
  $('#memoExtract').hidden=m.folder||!String(o.text||'').trim();
  document.body.classList.add('memoing');if(!read||!text)guessMemo();dlg.showModal();fitMemo();ta.scrollTop=0;
  if(read&&text)return;
  ta.focus({preventScroll:true});ta.setSelectionRange(text.length,text.length)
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
  // Un punto dell'elenco rimasto vuoto in fondo non si salva.
  if(ta.value.trim()!==m.base)ta.value=ta.value.replace(/(^|\n)• ?\s*$/,'');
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
  if(MEMO===m){ta.value=text;fitMemo()}   // non si è potuta eliminare: il testo torna al suo posto
};
$('#memoDrop').onclick=()=>$('#memoDlg').close();
$('#memoExtract').onclick=()=>{
  const ta=$('#memoText'),text=String(items.get(MEMO?.id)?.text||'').trim();if(!text)return;
  const start=ta.value.trimEnd(),room=Math.max(0,Math.min(4000,ta.maxLength-start.length-1));
  ta.value=(start?start+'\n':'')+text.slice(0,room);
  fitMemo();$('#memoExtract').hidden=true;
  $('#memoStatus').textContent=text.length>room?'Inseriti solo i primi '+room.toLocaleString(LC)+' caratteri.':''
};
/* Elenco: aggiunge o toglie il punto alle righe scelte; Invio continua, su un punto vuoto lo chiude. */
function putMemo(text,start,end,at){
  const ta=$('#memoText');if(ta.value.length-(end-start)+text.length>ta.maxLength)return false;
  ta.setRangeText(text,start,end,'end');if(at)ta.setSelectionRange(...at);
  fitMemo();return true
}
$('#memoList').onclick=()=>{
  const ta=$('#memoText'),v=ta.value,a=ta.selectionStart,b=ta.selectionEnd;if(ta.readOnly)return;
  const start=v.slice(0,a).lastIndexOf('\n')+1,stop=v.indexOf('\n',b),end=stop<0?v.length:stop;
  const rows=v.slice(start,end).split('\n'),full=rows.length>1?rows.filter(x=>x.trim()):rows,off=full.every(x=>x.startsWith('• '));
  const next=rows.map(x=>off?x.replace(/^• /,''):x.startsWith('• ')||rows.length>1&&!x.trim()?x:'• '+x).join('\n');
  const move=next.length-(end-start);
  putMemo(next,start,end,a===b?[Math.max(start,a+move),Math.max(start,a+move)]:[start,start+next.length]);ta.focus({preventScroll:true})
};
$('#memoText').addEventListener('beforeinput',e=>{
  const ta=e.target,at=ta.selectionStart;
  if(!e.cancelable||e.isComposing||e.inputType!=='insertLineBreak'||at!==ta.selectionEnd)return;
  const start=ta.value.slice(0,at).lastIndexOf('\n')+1,row=ta.value.slice(start,at);if(!row.startsWith('• '))return;
  if(row.trim()==='•'?putMemo('',start,at):putMemo('\n• ',at,at))e.preventDefault()
});
$('#memoText').addEventListener('input',fitMemo);
$('#memoText').addEventListener('focus',()=>{$('#memoDlg').classList.add('writing');guessMemo()});
$('#memoText').addEventListener('blur',()=>{clearTimeout(memoTimer);placeMemo()});
// Toccando uno strumento la tastiera resta aperta.
$('.mbar').addEventListener('mousedown',e=>{if(e.target.closest('.mtools'))e.preventDefault()});
$('#memoDlg').addEventListener('pointerdown',()=>$('#memoDlg').classList.remove('tabbed'));
$('#memoDlg').addEventListener('keydown',e=>{if(e.key==='Tab')$('#memoDlg').classList.add('tabbed');e.stopPropagation();if(e.key==='Escape'){e.preventDefault();closeMemo()}});
$('#memoDlg').addEventListener('cancel',e=>{e.preventDefault();closeMemo()});
$('#memoDlg').addEventListener('click',e=>{if(e.target===$('#memoDlg'))closeMemo()});
$('#memoDlg').addEventListener('close',()=>{if($('#memoDlg').open)return;MEMO=null;document.body.classList.remove('memoing');$('#memoText').value=''});
// iOS può chiudere l'app in secondo piano: il testo si salva prima.
document.addEventListener('visibilitychange',()=>{if(document.hidden&&MEMO&&$('#memoText').value.trim())saveMemo()});

/* visore: nota e pulsanti nella stessa capsula; con il lettore audio e video la nota sta da sola sopra i comandi */
function syncMemo(){
  const it=vId&&items.get(vId),text=memoOf(it),el=$('#vMemo'),pen=$('#vNote'),bot=$('.vbot');
  const host=vw.classList.contains('mp')?vw:bot;
  if(el.parentNode!==host){if(host===bot)bot.prepend(el);else vw.append(el)}
  // Nelle poche righe dell'anteprima le righe vuote sprecherebbero spazio.
  const span=el.firstElementChild,show=it?.trashedAt?text:text.replace(/\n\s*\n/g,'\n');
  if(span.textContent!==show){span.textContent=show;span.scrollTop=0}
  el.hidden=!text;vw.classList.toggle('memo',!!text);
  el.setAttribute('aria-label','Nota: '+text);
  pen.toggleAttribute('data-on',!!text);pen.setAttribute('aria-label',text?'Modifica nota':'Aggiungi una nota');
  sizeMemo()
}
const sizeMemo=()=>vw.style.setProperty('--vm',$('#vMemo').offsetHeight+'px');
new ResizeObserver(sizeMemo).observe($('#vMemo'));
$('#vNote').addEventListener('click',()=>{if(vId)openMemo({id:vId})});
$('#vMemo').addEventListener('click',()=>{if(vId)openMemo({id:vId},true)});
$('#list').addEventListener('click',e=>{
  const b=e.target.closest('[data-fmemo]');if(b&&!SEL.on)openMemo({folder:true,id:b.dataset.fmemo},true)
});
