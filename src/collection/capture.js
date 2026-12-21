// Condividi con Archivio: ciò che arriva da altre app finisce in Da smistare, dopo una conferma.
const shareUrl=location.href.split(/[?#]/)[0]+'#raccolta';
$('#shareUrl').value=shareUrl;
const installedApp=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
// Prompt per Siri (iOS 27.3 e successivi): con l'app sulla schermata Home Safari ha un archivio separato,
// quindi il comando si limita a copiare negli appunti.
function siriPrompt(){
  // Senza l'origine esplicita Siri può lasciare l'azione Ricevi su «Nowhere» (nessuna origine): il comando non compare in Condividi.
  const base='Crea un comando rapido chiamato «Salva in Archivio» che compaia nel menu Condividi. Nella prima azione, Ricevi, imposta come origine il menu Condividi (Share Sheet), non «Nowhere», e accetta solo testo, URL e immagini. Il comando deve copiare negli appunti l’input ricevuto (Shortcut Input)';
  return installedApp()
    ?base+' e poi mostrare una notifica con il testo «Copiato. Apri Archivio e tocca + → Incolla».'
    :base+' e poi aprire in Safari questo indirizzo: '+shareUrl
}
$('#shareGuide').onclick=()=>{
  $('#siriPrompt').value=siriPrompt();$('#copySiri').textContent='Copia il prompt';$('#copyShare').textContent='Copia indirizzo';
  $('#shareHelp').showModal()
};
async function copyField(field,button,done){
  try{await navigator.clipboard.writeText(field.value);button.textContent=done}
  catch{field.select()}
}
$('#copySiri').onclick=()=>copyField($('#siriPrompt'),$('#copySiri'),'Prompt copiato');
$('#copyShare').onclick=()=>copyField($('#shareUrl'),$('#copyShare'),'Copiato');
function receiveShared(){
  const fragment=location.hash;
  if(fragment!=='#raccolta'&&!fragment.startsWith('#raccolta='))return;
  history.replaceState(null,'',location.pathname+location.search);
  let text='';
  if(fragment.startsWith('#raccolta=')){
    try{
      if(fragment.length>64000)throw Error();
      text=decodeURIComponent(fragment.slice('#raccolta='.length))
    }catch{toast('Testo troppo lungo o non valido. Copialo e usa + → Incolla.');return}
  }
  deliverShared(text,0)
}
function deliverShared(text,tries){
  // Una nota appena salvata può essere ancora in chiusura (salvataggio o animazione): attendi invece di rifiutare.
  if((nSession?.closing||$('#note').classList.contains('closing'))&&tries<20){setTimeout(()=>deliverShared(text,tries+1),150);return}
  if(busy()){toast('Chiudi la schermata aperta e ripeti la condivisione');return}
  ARCH=TRASH=CAL=false;goView('loose');showPaste(text)
}
window.addEventListener('hashchange',()=>{if(db)receiveShared()});
// Finestra di conferma per testi e link: salva nella sezione aperta (in una cartella, se è aperta una cartella).
let pasteRequest=0;
function showPaste(text=''){
  const dlg=$('#sharePaste');
  if(dlg.open)return;
  pasteRequest++;
  dlg.view=filter;
  $('#shareText').value=text;$('#pasteMsg').textContent=text?'Controlla il testo prima di salvarlo.':'Puoi anche incollare direttamente nel campo.';
  $('#pasteRead').hidden=!navigator.clipboard?.read&&!navigator.clipboard?.readText;
  dlg.showModal()
}
const pasteCurrent=()=>$('#sharePaste').view===filter&&!ARCH&&!TRASH&&!CAL;
function incomingFile(file){
  if(!pasteCurrent())return;
  if(!file.size){$('#pasteMsg').textContent='File vuoto. Scegli un altro file.';return}
  $('#sharePaste').close();addFiles([file])
}
$('#shareText').addEventListener('paste',e=>{
  const f=e.clipboardData?.files[0];
  if(f){e.preventDefault();incomingFile(f)}
});
$('#shareText').addEventListener('input',()=>{pasteRequest++});
$('#pasteRead').onclick=async()=>{
  const dlg=$('#sharePaste'),box=$('#shareText'),request=++pasteRequest;
  const current=()=>request===pasteRequest&&dlg.open;
  try{
    let text='';
    if(navigator.clipboard.read){
      const [clip]=await navigator.clipboard.read();
      if(!current())return;
      const type=clip?.types.find(t=>t.startsWith('image/')||t==='application/pdf');
      if(type){
        const blob=await clip.getType(type);
        if(current())incomingFile(new File([blob],'Condivisione-'+Date.now()+'.'+type.split('/')[1],{type}));
        return
      }
      if(clip?.types.includes('text/plain'))text=await (await clip.getType('text/plain')).text()
    }else text=await navigator.clipboard.readText();
    if(!current())return;
    if(!text)throw Error();
    box.value=text;$('#pasteMsg').textContent='Controlla il testo e tocca Salva.'
  }catch{if(current()){$('#pasteMsg').textContent='Tieni premuto nel campo e scegli Incolla. Per altri file usa + → Foto e file.';box.focus()}}
};
$('#pasteSave').onclick=()=>{
  const text=$('#shareText').value;if(!text.trim())return $('#shareText').focus();
  $('#sharePaste').close();
  if(!pasteCurrent()){toast('Destinazione cambiata. Ripeti l’operazione.');return}
  saveCapture(text)
};
function saveCapture(text){
  if(nSession)return;
  openNote(null);$('#nbody').value=text;
  $('#nbody').dispatchEvent(new Event('input',{bubbles:true}));closeNote()
}
$('#sharePaste').onclose=()=>{if($('#sharePaste').open)return;$('#shareText').value=''};
// Posizione attuale: chiede un nome e passa a done() il titolo e il link a Mappe.
function pickPlace(isCurrent,done){
  const dialog=$('#placeDlg'),status=$('#placeStatus'),save=$('#placeSave'),name=$('#placeName');
  const current=()=>dialog.open&&dialog.session===current&&isCurrent();
  dialog.session=current;name.value='';save.disabled=true;
  status.textContent='Ricerca della posizione…';
  $('#placeCancel').onclick=()=>dialog.close();
  dialog.onclose=()=>{if(dialog.open)return;save.onclick=null;status.textContent='';name.value=''};
  dialog.showModal();
  if(!navigator.geolocation){status.textContent='Posizione non disponibile su questo dispositivo.';return}
  navigator.geolocation.getCurrentPosition(({coords})=>{
    if(!current())return;
    const ll=coords.latitude.toFixed(6)+','+coords.longitude.toFixed(6);
    status.textContent=ll+' · Precisione circa '+Math.round(coords.accuracy)+' m';
    save.disabled=false;
    save.onclick=()=>{
      if(!current())return;
      const title=name.value.trim()||'Posizione del '+new Date().toLocaleDateString('it-IT');
      dialog.close();done(title,'https://maps.apple.com/?ll='+ll)
    }
  },error=>{
    if(current())status.textContent=error.code===1?'Accesso negato. Verifica i permessi di localizzazione.':'Posizione non disponibile. Riprova.'
  },{timeout:15000,maximumAge:0,enableHighAccuracy:true})
}
function sortHint(){
  return '<p class="fn">Qui trovi tutto ciò che non è in una cartella, anche quello che condividi da altre app. Quando lo sposti in una cartella, sparisce da qui.</p>'
}
