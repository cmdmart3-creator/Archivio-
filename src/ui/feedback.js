/* ---------- vetro liquido: tocco ---------- */
function lgBind(el){const end=()=>el.classList.remove('lg-on');el.addEventListener('pointerdown',()=>el.classList.add('lg-on'),{passive:true});['pointerup','pointercancel','pointerleave','lostpointercapture'].forEach(t=>el.addEventListener(t,end,{passive:true}))}
document.querySelectorAll('.cb,.pill').forEach(lgBind);

/* ---------- avviso ---------- */
let tT;
// avvisi: 2 s (4 s con un'azione); spariscono se tocchi altrove o scorri; si spingono giù col dito; tenendoli premuti restano.
// Quelli di avanzamento (ms=0) restano finché serve ma lasciano passare i tocchi.
// Con «keep» restano per tutta la durata anche se tocchi altrove o scorri.
let tShown=0,tSticky=false,tKeep=false;
function hideToast(){clearTimeout(tT);const t=$('#toast');t.classList.remove('on','drag');t.style.transform='';t.inert=true}
// Con «whole» l'azione parte toccando qualsiasi punto dell'avviso, non solo il pulsante.
let tDone=null;
function tprog(x){const t=$('#toast');t.classList.add('prog');setPct(t.querySelector('.pct'),x)}
/* Avviso di fine lavoro: la pillola dell'avanzamento si chiude in un cerchio con la spunta e si riapre con il risultato. */
function toastDone(...args){
  const t=$('#toast'),live=t.classList.contains('on')&&tSticky,w=t.offsetWidth,h=t.offsetHeight;
  toast(...args);
  if(!live||flowStill()||!t.animate)return;
  const tm=$('#tm'),W=t.offsetWidth,H=t.offsetHeight,ms=1500,fade=[{opacity:0},{opacity:0,offset:.7},{opacity:1}];
  // Larghezza ferma: il testo non va a capo mentre la pillola si riapre.
  tm.style.flex='none';tm.style.width=tm.offsetWidth+'px';t.classList.add('morph');
  const run=[t.animate([{width:w+'px',height:h+'px',minHeight:0,easing:'cubic-bezier(.4,0,.2,1)'},{width:'56px',height:'56px',minHeight:0,offset:.24},{width:'56px',height:'56px',minHeight:0,offset:.64,easing:'cubic-bezier(.3,1.3,.5,1)'},{width:W+'px',height:H+'px',minHeight:0}],ms),
    t.querySelector('.tok').animate([{opacity:0},{opacity:1,offset:.16},{opacity:1,offset:.64},{opacity:0,offset:.78},{opacity:0}],ms),
    t.querySelector('.tok path').animate([{strokeDashoffset:24},{strokeDashoffset:24,offset:.2},{strokeDashoffset:0,offset:.44},{strokeDashoffset:0}],ms),
    tm.animate(fade,ms),$('#tu').animate(fade,ms)];
  const end=tDone=()=>{if(tDone!==end)return;tDone=null;run.forEach(a=>a.cancel());t.classList.remove('morph');tm.style.flex=tm.style.width=''};
  run[0].onfinish=end;
  t._d+=ms-300;clearTimeout(tT);tT=setTimeout(hideToast,t._d)
}
function toast(msg,undo,ms,label,whole,keep){
  const t=$('#toast');tDone?.();$('#tm').textContent=msg;const u=$('#tu');u.hidden=!undo;u.textContent=label||'Annulla';
  u.onclick=undo?()=>{hideToast();u.onclick=null;undo()}:null;t._whole=undo&&whole;
  // Con una funzione l'avviso ha due azioni: il pulsante e il testo, che porta altrove.
  const two=typeof t._whole==='function',tm=$('#tm');tm.classList.toggle('go',two);two?(tm.setAttribute('role','button'),tm.tabIndex=0):(tm.removeAttribute('role'),tm.removeAttribute('tabindex'));
  tSticky=ms===0;tKeep=!!keep;t.classList.toggle('sticky',tSticky);t.classList.remove('drag');t.style.transform='';t.inert=false;t.classList.add('on');tShown=Date.now();clearTimeout(tT);
  if(!tSticky){t._d=ms||(undo?4000:2200);tT=setTimeout(hideToast,t._d)}
}
document.addEventListener('pointerdown',e=>{const t=$('#toast');if(!t.classList.contains('on')||tSticky||tKeep||e.target.closest('#toast'))return;if(Date.now()-tShown>450)hideToast()},true);
window.addEventListener('scroll',()=>{const t=$('#toast');if(t.classList.contains('on')&&!tSticky&&!tKeep&&Date.now()-tShown>450)hideToast()},{passive:true});
{const t=document.getElementById('toast');let y0=null,dy=0;
  t.addEventListener('pointerdown',e=>{if(e.target.closest('#tu')||tSticky)return;y0=e.clientY;dy=0;clearTimeout(tT);t.classList.add('drag');try{t.setPointerCapture(e.pointerId)}catch(_){}});
  t.addEventListener('pointermove',e=>{if(y0===null)return;dy=Math.max(-10,e.clientY-y0);t.style.transform='translate(-50%,'+dy+'px)'});
  const up=()=>{if(y0===null)return;y0=null;t.classList.remove('drag');if(dy>26){t.style.transform='translate(-50%,'+(dy+40)+'px) scale(.94)';t.classList.remove('on');t.inert=true;setTimeout(()=>{if(!t.classList.contains('on'))t.style.transform=''},400)}else{t.style.transform='';clearTimeout(tT);if(!tSticky)tT=setTimeout(hideToast,Math.max(1500,t._d-(Date.now()-tShown)))}};
  t.addEventListener('click',e=>{if(t._whole&&!tSticky&&Math.abs(dy)<=10&&!e.target.closest('#tu')){if(typeof t._whole==='function'){const go=t._whole;t._whole=false;hideToast();go()}else $('#tu').onclick?.()}});
  $('#tm').addEventListener('keydown',e=>{if(e.key==='Enter'&&typeof t._whole==='function'){dy=0;e.target.click()}});
  t.addEventListener('pointerup',up);t.addEventListener('pointercancel',up)}
