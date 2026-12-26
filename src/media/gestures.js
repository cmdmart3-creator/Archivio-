/* ZOOM — Z={s,x,y}: translate+scale (origine 0 0) sull'immagine (.pic) o sul contenitore .vdoc dei documenti.
   Nei documenti, da fermi vale lo scroll nativo; durante lo zoom (.zm) lo scroll diventa un translate. */
const ZMAX=5;
// Finché al posto del documento c'è «Apro…» non c'è niente da ingrandire: lo zoom resterebbe attivo sul contenuto che arriva.
function zEl(){return vb.classList.contains('doc')?vb.querySelector('.vdoc:not(:has(>.docph))'):vb.classList.contains('pic')?vb.querySelector('img'):null}
function zGeo(){const el=zEl();if(!el)return null;const r=vb.getBoundingClientRect();return{el,doc:vb.classList.contains('doc'),W:vb.clientWidth,H:vb.clientHeight,ew:el.offsetWidth,eh:el.offsetHeight,vl:r.left,vt:r.top,L:r.left+el.offsetLeft,T:r.top+el.offsetTop}}
function applyZ(ms){const el=zEl();if(!el)return;el.style.transition=ms?('transform '+ms+'ms cubic-bezier(.2,.9,.25,1)'):'none';el.style.transform='translate3d('+Z.x+'px,'+Z.y+'px,0) scale('+Z.s+')'}
/* limiti di traslazione per la scala s: l'elemento non esce dallo schermo (se è più piccolo resta centrato / in alto) */
function zRange(g,s){const w=g.ew*s,h=g.eh*s;let x0,x1,y0,y1;
  if(w<=g.W)x0=x1=(g.ew-w)/2;else{x0=g.vl+g.W-w-g.L;x1=g.vl-g.L}
  if(g.doc){y0=Math.min(0,g.H-h);y1=0}else if(h<=g.H)y0=y1=(g.eh-h)/2;else{y0=g.vt+g.H-h-g.T;y1=g.vt-g.T}
  return[x0,x1,y0,y1]}
/* imposta x,y limitandoli; soft=true lascia un po' di elasticità oltre i bordi */
function zFit(g,s,x,y,soft){const[x0,x1,y0,y1]=zRange(g,s),f=(v,a,b)=>{const c=Math.max(a,Math.min(b,v));return soft?c+(v-c)*.35:c};Z.s=s;Z.x=f(x,x0,x1);Z.y=f(y,y0,y1)}
const zRub=s=>s<1?Math.max(.6,1-(1-s)*.4):s>ZMAX?Math.min(6.5,ZMAX+(s-ZMAX)*.25):s;
/* inizio gesto: nei documenti passa da scroll nativo a translate (stessa posizione a schermo) */
function zBegin(){clearTimeout(zT);hrTok++;const el=zEl();if(!el)return;
  if(vb.classList.contains('doc')&&!vb.classList.contains('zm')){Z={s:1,x:0,y:-Math.max(0,vb.scrollTop)};vb.classList.add('zm');vb.scrollTop=0}
  vb.classList.add('zg');applyZ(0);void el.offsetWidth}
/* porta la scala in [1,ZMAX] mantenendo fermo il punto (mx,my) e rientra nei bordi con animazione */
function zSettle(mx,my){const g=zGeo();if(!g)return;const s=Math.max(1,Math.min(ZMAX,Z.s));let x=Z.x,y=Z.y;
  if(s!==Z.s){const k=s/Z.s;x=mx-g.L-(mx-g.L-x)*k;y=my-g.T-(my-g.T-y)*k}
  zFit(g,s,x,y,false);applyZ(300);zAfter()}
function zoomTo(s,mx,my){const g=zGeo();if(!g)return;const k=s/Z.s;zFit(g,s,mx-g.L-(mx-g.L-Z.x)*k,my-g.T-(my-g.T-Z.y)*k,false);applyZ(300);zAfter()}
function zEnd(mx,my){if(Z.s<1.03)zoomTo(1,mx,my);else zSettle(mx,my)}
function zAfter(){clearTimeout(zT);zT=setTimeout(zIdle,340)}
/* a gesto concluso: torna allo scroll nativo se la scala è 1, altrimenti rinfresca la nitidezza */
function zIdle(){vb.classList.remove('zg');const el=zEl();if(!el)return;
  if(Z.s<=1.01){const st=-Z.y,zm=vb.classList.contains('zm');Z={s:1,x:0,y:0};el.style.transition='none';el.style.transform='';vb.classList.remove('zm');if(zm)vb.scrollTop=Math.max(0,st);zLo()}
  else{if(vb.classList.contains('doc'))vAt=vPdf?pdfPos():{f:-Z.y/Z.s/Math.max(1,el.offsetHeight-vb.clientHeight)};zHi()}}
function zReset(){clearTimeout(zT);hrTok++;const el=zEl(),zm=vb.classList.contains('zm'),st=-Z.y/Z.s;Z={s:1,x:0,y:0};vb.classList.remove('zm','zg');if(el){el.style.transition='none';el.style.transform=''}if(zm)vb.scrollTop=Math.max(0,st)}
function toggleZoom(x,y){if(!zEl())return;if(Z.s>1.01){zoomTo(1,x,y);return}zBegin();zoomTo(2.5,x,y)}
/* PDF: ridisegna le pagine visibili a risoluzione maggiore (max 4096px sul lato lungo, 8M pixel) e libera memoria quando si torna a 1x */
async function pdfRender(c,tw,seq,tok){const pg=await vPdf.getPage(c._n),v1=pg.getViewport({scale:1}),vp=pg.getViewport({scale:tw/v1.width});
  const o=document.createElement('canvas');o.width=Math.ceil(vp.width);o.height=Math.ceil(vp.height);
  try{await pg.render({canvasContext:o.getContext('2d'),viewport:vp}).promise;
    if(vSeq!==seq||hrTok!==tok||!c._near)return false;
    c.width=o.width;c.height=o.height;c.getContext('2d').drawImage(o,0,0);return true}
  finally{o.width=o.height=0;pg.cleanup()}}
async function zHi(){if(!vPdf||Z.s<1.3)return;const seq=vSeq,tok=++hrTok,vr=vb.getBoundingClientRect(),dpr=window.devicePixelRatio||1;
  for(const c of [...vb.querySelectorAll('.vdoc canvas')]){
    if(vSeq!==seq||hrTok!==tok)return;if(!c._near||c._drawing||!c.width)continue;const r=c.getBoundingClientRect();if(r.bottom<vr.top-60||r.top>vr.bottom+60){if(c._hi){try{if(await pdfRender(c,c._bw,seq,tok))c._hi=0}catch(e){return}}continue}
    let tw=c.clientWidth*Z.s*dpr;const th=tw*c.height/c.width;tw*=Math.min(1,4096/Math.max(tw,th),Math.sqrt(8e6/(tw*th)));
    if(tw<=c.width*1.05)continue;
    try{if(await pdfRender(c,tw,seq,tok))c._hi=1}catch(e){return}}}
async function zLo(){if(!vPdf)return;const seq=vSeq,tok=++hrTok;
  for(const c of [...vb.querySelectorAll('.vdoc canvas')]){if(!c._hi)continue;if(vSeq!==seq||hrTok!==tok)return;try{if(await pdfRender(c,c._bw,seq,tok))c._hi=0}catch(e){return}}}
/* Safari iOS: gesti nativi di pinch sulla pagina */
['gesturestart','gesturechange','gestureend'].forEach(t=>vw.addEventListener(t,e=>e.preventDefault(),{passive:false}));
// slideMore: passi chiesti mentre il file accanto sta ancora arrivando. Contano tutti: alla fine si va dove portano.
let SLIDING=false,slideMore=0;
async function slideTo(n,dir){
  if(SLIDING)return;
  SLIDING=true;slideMore=0;vw.style.touchAction='none';let done;
  try{done=await slideTo1(n,dir)}finally{SLIDING=false;vw.style.touchAction=''}
  const i=vList.indexOf(vId),to=Math.max(0,Math.min(vList.length-1,i+slideMore));
  if(done&&to!==i)return slideTo(to,Math.sign(to-i))
}
function vStep(dir){
  if(SLIDING){slideMore+=dir;return true}
  const n=vList.indexOf(vId)+dir;if(n<0||n>=vList.length)return false;
  slideTo(n,dir);return true
}
async function slideTo1(n,dir){
  const w=vb.clientWidth||innerWidth,seq=vSeq,id=vList[n];
  // La lettura del file parte insieme all'animazione d'uscita, non dopo.
  preWarm(id);vMenuClose();
  setT(vb,'translate3d('+(-dir*w)+'px,0,0)',170);
  await new Promise(r=>setTimeout(r,150));
  // Il file si è ricaricato durante l'uscita (rinominato con un'altra estensione): deve tornare al suo posto.
  if(seq!==vSeq||vw.hidden||vw._ct){if(!vw.hidden&&!vw._ct)setT(vb,'',0);return}
  if(!await loadViewer(id)){if(seq===vSeq&&!vw._ct)setT(vb,'',300);return}
  vw.style.backgroundColor='';setT(vb,'translate3d('+(dir*w*.3)+'px,0,0)',0);void vb.offsetWidth;setT(vb,'translate3d(0,0,0)',260);
  return true
}
function dismiss(){
  if(viewerHome()){closeViewer();return}
  const seq=vSeq;
  setT(vb,'translate3d(0,'+innerHeight+'px,0) scale(.7)',260);vw.style.backgroundColor='rgba(0,0,0,0)';
  setTimeout(()=>{if(seq===vSeq)closeViewer()},250)
}
const PT=new Map();let G=null,DG=null,lastTap=0,ltx=0,lty=0;
function vReset(){if(!SLIDING)setT(vb,'translate3d(0,0,0)',350);vw.style.backgroundColor='';vw.classList.remove('bare')}
// Durante il cambio vb è fuori schermo e il dito tocca il visore dietro: lo swipe vale lo stesso.
vw.addEventListener('pointerdown',e=>{
  if(!vb.contains(e.target)&&!(SLIDING&&e.target===vw)||e.target.closest('audio,.mpc button,.mp-bar,.mp-s,.v3d canvas,.vunzip,.vtabs,.vbody a'))return;
  if(e.isPrimary)PT.clear();
  if(PT.size===2)return;   // un terzo dito non entra nel gesto
  PT.set(e.pointerId,{x:e.clientX,y:e.clientY});
  const pic=vb.classList.contains('pic');if(pic){try{vb.setPointerCapture(e.pointerId)}catch(_){}}
  if(PT.size===2){
    if(G&&(G.t==='swipe'||G.t==='down'))vReset();
    if(pic){zBegin();const [a,c]=[...PT.values()],m={x:(a.x+c.x)/2,y:(a.y+c.y)/2};G={t:'pinch',d0:Math.max(1,Math.hypot(a.x-c.x,a.y-c.y)),s0:Z.s,x0:Z.x,y0:Z.y,mx:m.x,my:m.y,lm:m,g:zGeo()}}
    else G={t:'none'};   // sui documenti il pinch passa dagli eventi touch
    return}
  // Una tabella larga scorre da sé: lì il gesto orizzontale non cambia file.
  const wide=e.target.closest('.rtab');
  if(PT.size===1)G={t:'wait',wide:!!wide&&wide.scrollWidth>wide.clientWidth+2,x0:e.clientX,y0:e.clientY,t0:performance.now(),zx:Z.x,zy:Z.y};
});
vw.addEventListener('pointermove',e=>{
  if(!PT.has(e.pointerId))return;PT.set(e.pointerId,{x:e.clientX,y:e.clientY});if(!G)return;
  const pic=vb.classList.contains('pic');
  if(G.t==='pinch'){if(PT.size<2)return;const [a,c]=[...PT.values()],m={x:(a.x+c.x)/2,y:(a.y+c.y)/2},g=G.g,s=zRub(G.s0*Math.hypot(a.x-c.x,a.y-c.y)/G.d0),k=s/G.s0;G.lm=m;
    zFit(g,s,m.x-g.L-(G.mx-g.L-G.x0)*k,m.y-g.T-(G.my-g.T-G.y0)*k,true);applyZ(0);return}
  const dx=e.clientX-G.x0,dy=e.clientY-G.y0;
  if(G.t==='wait'){if(Math.hypot(dx,dy)<8)return;
    if(Z.s>1.01){if(pic){G.t='pan';G.g=zGeo();zBegin()}else{G.t='none';return}}   // zoomato: niente swipe né chiusura
    else if(Math.abs(dx)>Math.abs(dy)&&vList.length>1&&!G.wide)G.t='swipe';
    else if(dy>0&&Math.abs(dy)>Math.abs(dx)&&!vb.classList.contains('doc')&&!SLIDING){G.t='down';resumeFresh()}
    else{G.t='none';return}}
  if(G.t==='pan'){zFit(G.g,Z.s,G.zx+dx,G.zy+dy,true);applyZ(0)}
  else if(G.t==='swipe'){
    if(SLIDING){G.skip=dx;return}   // il file nuovo segue il dito da dove si trova quando arriva
    const n=vList.indexOf(vId),d=dx-(G.skip||0),edge=(d>0&&n<=0)||(d<0&&n>=vList.length-1);setT(vb,'translate3d('+(edge?d*.3:d)+'px,0,0)',0)
  }
  else if(G.t==='down'){const y=Math.max(0,dy);setT(vb,'translate3d('+(dx*.4)+'px,'+y+'px,0) scale('+Math.max(.75,1-y/1200)+')',0);vw.style.backgroundColor='rgba(0,0,0,'+Math.max(.25,1-y/500)+')';vw.classList.add('bare')}
});
function vUp(e){
  if(!PT.has(e.pointerId))return;PT.delete(e.pointerId);if(!G)return;const g=G;
  if(g.t==='pinch'){if(PT.size<2){const m=g.lm;zEnd(m.x,m.y);
    const r=[...PT.values()][0];G=r&&Z.s>=1.03?{t:'pan',x0:r.x,y0:r.y,zx:Z.x,zy:Z.y,g:zGeo()}:null}   // un dito rimasto: continua a trascinare
    return}
  if(PT.size)return;G=null;
  const dx=e.clientX-g.x0,dy=e.clientY-g.y0,dt=Math.max(1,performance.now()-g.t0);
  if(g.t==='swipe'){const far=Math.abs(dx)>vb.clientWidth*.22||Math.abs(dx)/dt>.45;if(!(far&&vStep(dx<0?1:-1))&&!SLIDING)setT(vb,'translate3d(0,0,0)',350)}
  else if(g.t==='down'){if(dy>110||(dy>40&&dy/dt>.5))dismiss();else vReset()}
  else if(g.t==='pan')zSettle(e.clientX,e.clientY);
  else if(g.t==='wait'&&!SLIDING){const now=performance.now();if(zEl()&&now-lastTap<320&&Math.hypot(e.clientX-ltx,e.clientY-lty)<40){lastTap=0;vw.classList.remove('bare');toggleZoom(e.clientX,e.clientY)}else{lastTap=now;ltx=e.clientX;lty=e.clientY;if(Date.now()-vMenuCtl.at>400&&!vb.classList.contains('mp-a'))vw.classList.toggle('bare')}}
}
function vCancel(e){PT.delete(e.pointerId);if(!G)return;const g=G;
  if(g.t==='swipe'||g.t==='down')vReset();
  else if(g.t==='pinch'){if(PT.size<2){zEnd(g.lm.x,g.lm.y);G=null}return}
  else if(g.t==='pan')zSettle(vb.clientWidth/2,vb.clientHeight/2);
  G=null}
vw.addEventListener('pointerup',vUp);vw.addEventListener('pointercancel',vCancel);
/* documenti/video: scroll nativo; qui gestiamo con eventi touch il trascinamento in basso per chiudere (Safari altrimenti usa il gesto per scorrere)
   e, sui documenti, il pinch / pan / zoom (DG) */
let TD=null;
const tMid=e=>{const a=e.touches[0],c=e.touches[1];return{x:(a.clientX+c.clientX)/2,y:(a.clientY+c.clientY)/2,d:Math.max(1,Math.hypot(a.clientX-c.clientX,a.clientY-c.clientY))}};
vb.addEventListener('touchstart',e=>{
  if(e.target.closest('audio,.mpc button,.mp-bar,.mp-s,.v3d canvas,.vunzip,.vtabs')){TD=null;return}
  const doc=vb.classList.contains('doc')&&vb.querySelector('.vdoc');
  if(TD?.on)vReset();   // un altro dito interrompe la chiusura
  if(doc&&e.touches.length===2&&zEl()){TD=null;G=null;zBegin();const m=tMid(e);DG={t:'pinch',d0:m.d,s0:Z.s,x0:Z.x,y0:Z.y,mx:m.x,my:m.y,lm:m,g:zGeo()};return}
  if(doc&&Z.s>1.01&&e.touches.length===1){TD=null;zBegin();const t=e.touches[0];DG={t:'pan',x0:t.clientX,y0:t.clientY,zx:Z.x,zy:Z.y,g:zGeo()};return}
  if(vb.classList.contains('pic')||vb.classList.contains('zm')||e.touches.length!==1){TD=null;return}
  const t=e.touches[0];TD={x0:t.clientX,y0:t.clientY,t0:performance.now(),top:vb.scrollTop<=0,on:false}},{passive:true});
vb.addEventListener('touchmove',e=>{
  if(DG){e.preventDefault();
    if(DG.t==='pinch'){if(e.touches.length<2)return;const m=tMid(e),g=DG.g,s=zRub(DG.s0*m.d/DG.d0),k=s/DG.s0;DG.lm=m;
      zFit(g,s,m.x-g.L-(DG.mx-g.L-DG.x0)*k,m.y-g.T-(DG.my-g.T-DG.y0)*k,true);applyZ(0)}
    else{const t=e.touches[0];zFit(DG.g,Z.s,DG.zx+t.clientX-DG.x0,DG.zy+t.clientY-DG.y0,true);applyZ(0)}
    return}
  if(vb.classList.contains('pic')){e.preventDefault();return}
  if(!TD)return;if(e.touches.length!==1){if(TD.on)vReset();TD=null;return}
  const t=e.touches[0],dx=t.clientX-TD.x0,dy=t.clientY-TD.y0;
  if(!TD.on){if(Math.hypot(dx,dy)<8)return;if(TD.top&&dy>0&&dy>Math.abs(dx)*1.2){TD.on=true;G=null;resumeFresh()}else{TD=null;return}}
  e.preventDefault();const y=Math.max(0,dy);TD.dy=y;TD.dx=dx;
  setT(vb,'translate3d('+(dx*.4)+'px,'+y+'px,0) scale('+Math.max(.75,1-y/1200)+')',0);vw.style.backgroundColor='rgba(0,0,0,'+Math.max(.25,1-y/500)+')';vw.classList.add('bare');
},{passive:false});
function tdEnd(e){
  if(DG){const d=DG;
    if(d.t==='pinch'&&e.touches.length<2){zEnd(d.lm.x,d.lm.y);const t=e.touches[0];DG=t&&Z.s>=1.03?{t:'pan',x0:t.clientX,y0:t.clientY,zx:Z.x,zy:Z.y,g:zGeo()}:null}
    // Con tre dita può alzarsene uno della coppia: si riparte da quelle rimaste, senza salti.
    else if(d.t==='pinch'){const m=tMid(e);Object.assign(d,{d0:m.d,s0:Z.s,x0:Z.x,y0:Z.y,mx:m.x,my:m.y,lm:m})}
    else if(d.t==='pan'&&!e.touches.length){zSettle(vb.clientWidth/2,vb.clientHeight/2);DG=null}
    return}
  if(!TD)return;const d=TD;TD=null;if(!d.on)return;const dy=d.dy||0,dt=Math.max(1,performance.now()-d.t0);if(e.type!=='touchcancel'&&(dy>110||(dy>40&&dy/dt>.5)))dismiss();else vReset()}
vb.addEventListener('touchend',tdEnd);vb.addEventListener('touchcancel',tdEnd);
document.addEventListener('keydown',e=>{if(document.querySelector('dialog[open],.dlg:not([hidden])')||vw.hidden||e.target.closest?.('audio,video')||e.repeat&&SLIDING)return;const dir={ArrowRight:1,ArrowLeft:-1}[e.key];if(dir)vStep(dir)});
$('#vClose').addEventListener('click',closeViewer);
