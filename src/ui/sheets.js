/* ---------- fogli e pagine delle Impostazioni: sospesi se bassi, attaccati ai bordi se alti ---------- */
// Un foglio che riempie lo schermo lascerebbe ai lati solo una striscia: arriva ai bordi. La larghezza la decide surface.css.
// Si misura sempre da staccato: ai bordi è più largo, può guadagnare una riga e tornare basso, e oscillerebbe tra i due stati.
{
  const set=$('#settings'),pages=document.querySelectorAll('.subp,#custom,.dpage');
  // Le pagine aperte dalle Impostazioni hanno la stessa misura del loro pannello.
  const size=()=>{const h=getComputedStyle(set).height,edge=set.classList.contains('edge');for(const el of pages){el.style.setProperty('--set-h',h);if(el.classList.contains('nest'))el.classList.toggle('edge',edge)}};
  const fit=el=>{
    if(el.classList.contains('nest')){size();return}
    const body=el.querySelector('.sh-b'),y=body.scrollTop;
    el.classList.remove('edge');
    if(body.scrollHeight>body.clientHeight+1||el.classList.contains('wide')){el.classList.add('edge');body.scrollTop=y}
    if(el===set)size()
  };
  const watch=new ResizeObserver(list=>{for(const {target} of list)fit(target)});
  const all=document.querySelectorAll('.sheet,.dpage');
  for(const el of all)watch.observe(el);
  addEventListener('resize',()=>all.forEach(fit));   // se cambia solo lo schermo il foglio può restare alto uguale
}
