/* ---------- Impostazioni: prima schermata, stato del backup e sottopagine ---------- */
// Ogni categoria apre una pagina sopra le Impostazioni, con lo stesso tasto Indietro.
let subOpener=null;
// Una classe, non «body:has(…)»: con quella ogni elemento inserito nella pagina faceva ricalcolare tutti gli stili.
const coverSet=()=>$('#settings').classList.toggle('covered',!!document.querySelector('.subp.on,#custom.on'));
function openSub(id,opener){
  closeSubs(false);
  const el=$('#'+id);subOpener=opener||null;
  $('#settings').inert=true;el.inert=false;el.classList.add('on');coverSet();el.querySelector('.sh-b').scrollTop=0;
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
// Archivio: quanto occupa l'app sul dispositivo e il cestino. Senza una stima valida vale il peso dei contenuti.
async function setSpace(){
  const run=++setSpaceRun,total=archiveContentBytes(),trash=[...items.values()].filter(inTrash).length;
  const show=bytes=>$('#sArchive').textContent=storageSize(bytes).replace(/,0(?= )/,'')+' · '+(trash?'cestino: '+trash+(trash===1?' elemento':' elementi'):'cestino vuoto');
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
  if(!ready&&!stuck&&a===null&&Date.now()-Math.min(...liveItems().map(i=>i.addedAt||0))<7*864e5)return '';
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
  setBackup();setSpace();
  $('#sAspetto').textContent='Sfondo '+CUSTOM_OPTIONS['bg.kind'].find(([k])=>k===(document.documentElement.dataset.bg||UI.bg.kind))[1].toLowerCase();
  const sections=UI.home.order.filter(k=>UI.home[k]).length;
  $('#sHome').textContent=sections===1?'1 sezione attiva':sections+' sezioni attive';
  // Gli strumenti di scrittura servono solo a chi ha ancora note autonome.
  const notes=hasNotes();$('#featuresList [data-features="Note"]').hidden=!notes;
  const keys=featureGroups.filter(([title])=>notes||title!=='Note').flatMap(([,rows])=>rows.map(([k])=>k)),on=keys.filter(enabled).length+(ocrOn()?1:0);
  $('#sTools').textContent=on+(on===1?' scelta attiva':' scelte attive')+' su '+(keys.length+1);
  $('#sInfo').textContent='Movimenti, testo · versione '+VERSION
}
$('#bHomeSet').addEventListener('click',e=>openCustom('home',e.currentTarget));
$('#bArchiveSet').addEventListener('click',e=>openSub('pArchive',e.currentTarget));
$('#bFeatures').addEventListener('click',e=>openSub('pTools',e.currentTarget));
$('#bInfoSet').addEventListener('click',e=>{infoRender();openSub('pInfo',e.currentTarget)});
$('#wBackup').addEventListener('click',e=>openSub('pBackup',e.currentTarget));
// Apre la pagina Backup e avvia subito la copia, così lo stato resta visibile.
$('#wCreate').addEventListener('click',e=>{openSub('pBackup',e.currentTarget);$('#bExport').click()});
