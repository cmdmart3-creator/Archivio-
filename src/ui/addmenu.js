// Un tocco aggiunge; tenendo premuto si sceglie tra nota e cartella, da qualsiasi schermata.
{
  const b=$('#bAdd'),menu=dockMenu(b,$('#addMenu'),()=>!TRASH,false);let t=0,at=null,held=false;
  const stop=()=>{clearTimeout(t);at=null;b.classList.remove('hold')};
  b.addEventListener('pointerdown',e=>{
    held=false;if(e.button||menu.isOpen)return;
    at=[e.clientX,e.clientY];b.classList.add('hold');
    t=setTimeout(()=>{stop();held=true;menu.open()},380)
  });
  b.addEventListener('pointermove',e=>{if(at&&Math.hypot(e.clientX-at[0],e.clientY-at[1])>14)stop()});
  for(const n of ['pointerup','pointercancel','pointerleave'])b.addEventListener(n,stop);
  // Clic destro, tasto Menu e pressione lunga di VoiceOver.
  b.addEventListener('contextmenu',e=>{e.preventDefault();if(!menu.isOpen&&!held){stop();held=e.pointerType==='touch';menu.open(!e.clientX)}});
  // Il dito che si alza dopo la pressione non deve aprire la scelta dei file.
  b.addEventListener('click',e=>{
    if(!held&&!menu.isOpen)return;
    if(!held)menu.close();held=false;e.preventDefault();e.stopImmediatePropagation()
  },true);
}
$('#addNote').addEventListener('click',()=>openNote(null));
$('#addFolder').addEventListener('click',async()=>{const f=await newFolder();if(f&&!f.smart)goView('f:'+f.id)});
