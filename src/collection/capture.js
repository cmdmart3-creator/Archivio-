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
  return '<p class="fn">Qui trovi tutto ciò che non è in una cartella. Quando lo sposti in una cartella, sparisce da qui.</p>'
}
