const shareUrl=location.href.split(/[?#]/)[0]+'#raccolta';
$('#shareUrl').value=shareUrl;
$('#shareGuide').onclick=()=>$('#shareHelp').showModal();
$('#copyShare').onclick=async()=>{
  try{await navigator.clipboard.writeText(shareUrl);$('#copyShare').textContent='Copiato'}
  catch{$('#shareUrl').select()}
};
function receiveShared(){
  const fragment=location.hash;
  if(fragment!=='#raccolta'&&!fragment.startsWith('#raccolta='))return;
  history.replaceState(null,'',location.pathname+location.search);
  if(!UI.home.inbox||!enabled('sharing')){
    toast('Attiva Raccolta e Condividi con Archivio in Impostazioni → Funzionalità',null,6000);return
  }
  let text='';
  if(fragment.startsWith('#raccolta=')){
    try{
      if(fragment.length>64000)throw Error();
      text=decodeURIComponent(fragment.slice('#raccolta='.length))
    }catch{toast('Testo troppo lungo o non valido. Usa Incolla nella Raccolta.');return}
  }
  deliverShared(text,0)
}
function deliverShared(text,tries){
  // Una nota appena salvata può essere ancora in chiusura (salvataggio o animazione): attendi invece di rifiutare.
  if((nSession?.closing||$('#note').classList.contains('closing'))&&tries<20){setTimeout(()=>deliverShared(text,tries+1),150);return}
  if(!UI.home.inbox||!enabled('sharing'))return;
  if(busy()){toast('Chiudi la schermata aperta e ripeti la condivisione');return}
  ARCH=TRASH=CAL=false;filter='all';goView('inbox');showPaste(text)
}
window.addEventListener('hashchange',()=>{if(db)receiveShared()});
let pasteRequest=0;
function showPaste(text=''){
  const dlg=$('#sharePaste');
  if(dlg.open)return;
  pasteRequest++;
  $('#shareText').value=text;$('#pasteMsg').textContent=text?'Controlla il testo condiviso prima di salvarlo.':'Puoi anche incollare direttamente nel campo.';
  $('#pasteRead').hidden=!navigator.clipboard?.read&&!navigator.clipboard?.readText;
  dlg.showModal()
}
function incomingFile(file){
  if(filter!=='inbox'||!UI.home.inbox||!enabled('sharing'))return;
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
  const current=()=>request===pasteRequest&&dlg.open&&UI.home.inbox&&enabled('sharing');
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
  }catch{if(current()){$('#pasteMsg').textContent='Tieni premuto nel campo e scegli Incolla. Per altri file usa Foto e file.';box.focus()}}
};
$('#pasteSave').onclick=()=>{
  const text=$('#shareText').value;if(!text.trim())return $('#shareText').focus();
  if(filter!=='inbox'||!UI.home.inbox||!enabled('sharing'))return;
  $('#sharePaste').close();saveCapture(text)
};
function saveCapture(text){
  if(nSession||filter!=='inbox'||!UI.home.inbox)return;
  openNote(null);$('#nbody').value=text;
  $('#nbody').dispatchEvent(new Event('input',{bubbles:true}));closeNote()
}
$('#sharePaste').onclose=()=>{if($('#sharePaste').open)return;$('#shareText').value=''};
function capturePlace(){
  if(!enabled('location')||filter!=='inbox'||!UI.home.inbox)return;
  const dialog=$('#placeDlg'),status=$('#placeStatus'),save=$('#placeSave'),name=$('#placeName');
  const current=()=>dialog.open&&dialog.session===current&&enabled('location');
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
      dialog.close();saveCapture(title+'\nhttps://maps.apple.com/?ll='+ll)
    }
  },error=>{
    if(current())status.textContent=error.code===1?'Accesso negato. Verifica i permessi di localizzazione.':'Posizione non disponibile. Riprova.'
  },{timeout:15000,maximumAge:0,enableHighAccuracy:true})
}
function collectionTools(){
  return '<p class="fn">Aggiungi file con + o usa la matita per testi e link. Sposta gli elementi in una cartella per toglierli dalla Raccolta.</p><div class="capture"><button class="allbtn" data-capture="note">Testo o link</button><button class="allbtn" data-capture="files">Foto e file</button>'+(enabled('sharing')?'<button class="allbtn" data-capture="paste">Incolla</button>':'')+(enabled('location')?'<button class="allbtn" data-capture="place">Posizione</button>':'')+'</div>'
}
