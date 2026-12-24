/* ---------- bagliore «al lavoro» (progress.css) ---------- */
/* A ogni accensione cambia: colori, lato da cui arriva, direzione, velocità e grandezza dei due bagliori sono scelti a caso.
   Rispetto all'accensione precedente dello stesso riquadro colore e lato cambiano sempre in modo evidente.
   I centri stanno lungo il bordo o poco fuori: anche muovendosi restano lontani dal testo al centro. */
const AIRS=new Map();
function airMix(el,key,full){
  const rnd=(a,b)=>a+Math.random()*(b-a),old=AIRS.get(key),set=(k,v)=>el.style.setProperty(k,v);
  const hue=old?old.hue+rnd(60,300):rnd(0,360),turn=old?old.turn+rnd(50,310):rnd(0,360);
  AIRS.set(key,{hue,turn});
  [[hue,turn],[hue+rnd(50,310),turn+rnd(80,280)]].forEach(([h,t],i)=>{
    const n=i+1,a=t*Math.PI/180,time=rnd(5,10);
    set('--h'+n,(h%360).toFixed());
    set('--x'+n,(50+Math.cos(a)*rnd(80,92)).toFixed(1)+'%');set('--y'+n,(50+Math.sin(a)*(full?rnd(48,60):rnd(76,90))).toFixed(1)+'%');
    // Il percorso corre lungo il bordo, in un verso o nell'altro: verso il centro coprirebbe il testo, verso fuori lascerebbe lo schermo buio.
    // Nei riquadri, bassi e larghi, resta orizzontale.
    set('--r'+n,((full?t+90+rnd(-25,25):0)%360+180*Math.round(Math.random())).toFixed()+'deg');
    set('--z'+n,rnd(.75,1.1).toFixed(2));set('--t'+n,time.toFixed(1)+'s');set('--d'+n,(-rnd(0,time*2)).toFixed(1)+'s')
  })
}
function airOn(box,on,cls='ai-on'){
  const el=box.querySelector(':scope>.air');
  // Se si riaccende mentre sta ancora sfumando prosegue com'era: i colori non cambiano mai sotto gli occhi.
  // Un bagliore appena creato (altro audio, altro modello) riceve sempre i suoi colori.
  if(on&&el&&(!el.style.length||!box.classList.contains(cls)&&+getComputedStyle(el).opacity<.05))airMix(el,box.id||box.classList[0],box.matches('.v3d,.mp-a'));
  box.classList.toggle(cls,on)
}
