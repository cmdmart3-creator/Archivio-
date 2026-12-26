/* ---------- Impostazioni: valori attuali, stato del backup e sottopagina Backup ---------- */
// Una sottopagina si apre sopra le Impostazioni, con lo stesso tasto Indietro.
let subOpener=null;
// Una classe, non «body:has(…)»: con quella ogni elemento inserito nella pagina faceva ricalcolare tutti gli stili.
// Con le Impostazioni aperte la pagina sta nello stesso pannello, che resta fermo: cambia solo il contenuto (classe nest).
const SETPAGES=document.querySelectorAll('.subp,#custom,.dpage');
function coverSet(){
  const set=$('#settings'),inside=set.classList.contains('on');let open=false;
  for(const el of SETPAGES)if(el.matches('.on,[open]')){open=true;el.classList.toggle('nest',inside);if(inside)el.classList.toggle('edge',set.classList.contains('edge'))}
  set.classList.toggle('covered',open)
}
{const seen=new MutationObserver(coverSet);for(const el of document.querySelectorAll('.dpage'))seen.observe(el,{attributes:true,attributeFilter:['open']})}
function openSub(id,opener){
  closeSubs(false);if(id==='pBackup')vaultNote();
  const el=$('#'+id);subOpener=opener||null;
  $('#settings').inert=true;el.inert=false;sbReady(el);el.classList.add('on');coverSet();el.querySelector('.sh-b').scrollTop=0;
  el.querySelector('.subBack').focus({preventScroll:true})
}
function closeSub(el,focus=true){
  if(!el||!el.classList.contains('on'))return;
  el.classList.remove('on');el.inert=true;coverSet();
  if($('#settings').classList.contains('on')){$('#settings').inert=false;setSummary()}
  if(focus&&subOpener&&!$('#settings').inert)subOpener.focus({preventScroll:true});
  subOpener=null
}
function closeSubs(focus){document.querySelectorAll('.subp.on').forEach(el=>closeSub(el,focus))}
document.querySelectorAll('.subp .subBack').forEach(b=>b.addEventListener('click',()=>closeSub(b.closest('.subp'))));

let setSpaceRun=0;
// Quanto occupa l'app sul dispositivo. Senza una stima valida vale il peso dei contenuti.
async function setSpace(){
  const run=++setSpaceRun,total=archiveContentBytes(),show=bytes=>$('#vSpace').textContent=roundSize(bytes);
  show(total);
  const {usage}=await archiveStorageEstimate();
  if(run===setSpaceRun&&archiveOtherBytes(total,usage)!==null&&usage>0)show(usage)
}
// Backup: il pulsante e il rosso compaiono solo se c'è qualcosa da copiare o una copia da salvare.
function backupState(){
  const a=backupAge(),n=liveItems().length;
  // Con Telegram collegato conta solo se le copie non arrivano: un invio non riuscito, o nessun invio dopo un minuto con l'app aperta.
  const tg=!!tgCfg(),stuck=tg&&!TGRUN&&(a===null||a>=2)&&(!!LS.get('archivio.tgFail')||(a===null||a>=7)&&performance.now()>6e4);
  // Una copia già salvata o superata da modifiche non è più «da salvare».
  return {a,n,stuck,due:n>0&&(tg?stuck:a===null||a>=7),ready:!!BK&&bkFresh(BK)&&!(BK.at<=(+LS.get('archivio.lastBackup')||0))}
}
// Nella Home basta un puntino sull'ingranaggio: stato e pulsante stanno nella riga Backup delle Impostazioni.
function backupDot(){
  const {due,ready}=backupState(),b=$('#bSet');
  b.classList.toggle('todo',due||ready);
  b.setAttribute('aria-label','Impostazioni'+(ready?', backup da salvare':due?', backup da fare':''))
}
// Avviso in Home: si toglie con la ×, torna dopo tre giorni se serve ancora.
const NAG_DAYS=3;
function backupBar(){
  const {a,due,ready,stuck}=backupState();
  if(BKRUN||!due&&!ready||Date.now()-(+LS.get('archivio.bkHide')||0)<NAG_DAYS*864e5)return '';
  // Chi ha appena cominciato non va rincorso: senza nessuna copia si aspetta una settimana dal primo elemento.
  if(!ready&&!stuck&&a===null&&Date.now()-liveItems().reduce((a,i)=>Math.min(a,i.addedAt||0),Infinity)<7*864e5)return '';
  const [text,act]=ready?['Backup pronto da salvare','Salva']
    :stuck?[a===null?'Telegram non riceve le copie':'Telegram non riceve copie da '+a+' giorni','Riprova']
    :[a===null?'Nessun backup':'Ultimo backup '+a+' giorni fa','Crea'];
  return '<div class="bkbar" role="group" aria-label="Avviso backup"><span>'+text+'</span><button type="button" class="bkgo" data-bk="'+(stuck&&!ready?'tg':'open')+'">'+act+'</button><button type="button" class="bkx" data-bk="hide" aria-label="Nascondi per '+NAG_DAYS+' giorni">'+ico('x',18)+'</button></div>'
}
$('#list').addEventListener('click',e=>{
  const b=e.target.closest('[data-bk]');if(!b)return;
  if(b.dataset.bk==='hide'){LS.set('archivio.bkHide',Date.now());render()}
  else if(b.dataset.bk==='tg'){tgRun(true);render()}
  else{$('#bSet').click();$('#wCreate').click()}
});
function setBackup(){
  const {a,n,due,ready}=backupState();backupDot();
  const last=a===null?'':'Ultima copia '+(a===0?'oggi':a===1?'ieri':a+' giorni fa');
  const [title,text,action]=BKRUN?['Backup in corso','Preparo la copia…','']
    :ready?['Backup pronto','Copia da salvare','Salva']
    :a===null?['Nessun backup',n?n+(n===1?' elemento':' elementi')+' senza una copia':'Archivio vuoto',n?'Crea':'']
    :due?['Backup da rifare',last,'Crea']:['Backup aggiornato',last,''];
  $('#bkState').dataset.state=BKRUN?'':ready||due?'warn':a===null?'':'ok';
  $('#wBackupT').textContent=title;$('#wBackupState').textContent=text;
  const b=$('#wCreate');b.hidden=!action;b.textContent=action;b.setAttribute('aria-label',action==='Salva'?'Salva il backup':'Crea backup ora')
}
function setSummary(){
  setBackup();setSpace();setValues();
  // Gli strumenti di scrittura servono solo a chi ha ancora note autonome.
  $('#notesRow').hidden=!hasNotes();
  $('#vVer').textContent='Archivio · versione '+VERSION
}
// Il valore attuale di ogni voce di Aspetto e Generali.
function setValues(){
  $('#settings').querySelectorAll('.seg').forEach(seg=>seg.querySelectorAll('button').forEach(b=>{const on=String(uiGet(seg.dataset.k))===b.dataset.v;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)}));
  const dark=UI.bg.kind==='black';
  $('#vColor').innerHTML=dark?'Nero':'<i class="setDot" style="background:'+tintBg(bgNow())+'"></i>'+esc(mixLabel());
  $('#langS').value=UI.lang;
  const sections=UI.home.order.filter(k=>UI.home[k]).length;
  $('#vHome').textContent=sections===1?'1 sezione':sections+' sezioni';
  $('#motionT').checked=!uiStill(UI);
  // Finché l'interruttore non si tocca vale la scelta del dispositivo.
  const auto=UI.rm==='auto'&&sysStill();$('#vMotion').hidden=!auto;$('#vMotion').textContent=auto?'Ridotti come sul dispositivo':''
}
$('#settings').addEventListener('click',e=>{
  const b=e.target.closest('.seg button');if(b){segPick(b);setValues();return}
  if(e.target.closest('#cReset'))ask({title:'Ripristina',n:null,sub:'aspetto e Home tornano come all\'inizio, le tue combinazioni restano',ok:'Ripristina'}).then(ok=>{
    if(!ok)return;const {mix,lang}=UI;UI={...JSON.parse(JSON.stringify(UI0)),mix,lang};cApply();setValues()
  })
});
// Se la scelta coincide con quella del dispositivo si torna a seguirlo.
$('#motionT').addEventListener('change',e=>{const on=e.target.checked;UI.rm=on===!sysStill()?'auto':on?'off':'on';cApply('rm');setValues()});
// Il cambio di lingua ricarica la pagina, che poi riapre le Impostazioni. Si aspetta la fine di ciò che è in corso.
$('#langS').addEventListener('change',e=>{
  const old=UI.lang;UI.lang=e.target.value;
  if(IMPORTING||BKRUN||TGRUN||PEND.length||NP.length||UNZIPPING||VOID.size){UI.lang=old;setValues();toast('Attendi la fine dell’operazione in corso');return}
  uiSave();
  if(uiLoad().lang!==UI.lang||langIsEn(UI.lang)===EN)return;
  try{sessionStorage.setItem('archivio.lang','1')}catch(_){}
  location.reload()
});
$('#bCustom').addEventListener('click',e=>openCustom('colors',e.currentTarget));
$('#bHomeSet').addEventListener('click',e=>openCustom('home',e.currentTarget));
$('#wBackup').addEventListener('click',e=>openSub('pBackup',e.currentTarget));
// Apre la pagina Backup e avvia subito la copia, così lo stato resta visibile.
$('#wCreate').addEventListener('click',e=>{openSub('pBackup',e.currentTarget);$('#bExport').click()});
