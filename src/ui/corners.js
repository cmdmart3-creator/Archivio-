/* ---------- angoli a superellisse ---------- */
// Stessa curva per il ritaglio e il bordo su Safari e sugli altri browser.
// Restano fuori i contenitori che hanno pulsanti o campi tondi negli angoli (ricerca, nota,
// fogli delle Impostazioni, allegati della nota): lì l'angolo è un arco normale, raggio interno + margine,
// così la distanza dal bordo resta uguale lungo tutta la curva.
const SQS='.dcard,.group,.media,.duebar,.trashbar,.rrow,.swr.rsw,.grp,.cgrp,.fth,.ic,.cal,.sortbar,.fopt,.swc';
const SVGNS='http://www.w3.org/2000/svg';

// Un quarto di superellisse |x|^n + |y|^n = 1, dal lato superiore a quello destro.
// Campionamento per angolo polare per distribuire i punti anche vicino ai lati.
const cornerPoints=Array.from({length:25},(_,step)=>{
  const angle=step*Math.PI/48;
  const x=Math.sin(angle),y=Math.cos(angle);
  const exponent=2.55;
  const scale=(x**exponent+y**exponent)**(-1/exponent);
  return [1-x*scale,1-y*scale]
});
function sqPath(w,h,radii){
  // Estendi il raccordo lungo i lati, fino al punto d'incontro con l'angolo vicino.
  const radiiPx=radii.map(radius=>radius*1.42);
  const [tl,tr,br,bl]=radiiPx;
  const fit=Math.min(1,w/(Math.max(tl+tr,bl+br)||1),h/(Math.max(tl+bl,tr+br)||1));
  const [a,b,c,d]=radiiPx.map(radius=>radius*fit);
  const point=(x,y)=>Math.round(x*100)/100+' '+Math.round(y*100)/100;
  let path='M'+point(a,0);
  function corner(x,y,radius,startX,startY,endX,endY){
    if(!radius){path+='L'+point(x,y);return}
    for(const [u,v] of cornerPoints){
      path+='L'+point(x+radius*(u*startX+v*endX),y+radius*(u*startY+v*endY))
    }
  }
  corner(w,0,b,-1,0,0,1);
  corner(w,h,c,0,-1,-1,0);
  corner(0,h,d,1,0,0,-1);
  corner(0,0,a,0,1,1,0);
  return path+'Z'
}
const sqRadii=cs=>['TopLeft','TopRight','BottomRight','BottomLeft'].map(k=>{const v=cs['border'+k+'Radius']||'';return v.includes('%')?0:parseFloat(v)||0});
// Il wrapper non si muove: la maschera segue il contorno effettivo della scheda.
function sqGlowClip(el,r,d,w=0,h=0){
  if(!el._dg)return;
  const clip=d?'path("'+d+'")':'inset(0 round '+r.map(x=>Math.max(0,x)+'px').join(' ')+')';
  el._dg.style.clipPath=el._dg.style.webkitClipPath=clip;
  // Il pannello interno segue la stessa curva, con un rientro uniforme subpixel.
  // La sua sfocatura viene applicata DOPO il ritaglio, sul genitore.
  const inset={micro:.08,ultra:.28,thin:.5}[document.documentElement.dataset.edgeWidth]??.28;
  const innerR=r.map(x=>Math.max(0,x-inset/1.42));
  const innerClip=d&&w>2*inset&&h>2*inset
    ?'path("'+cachedSqPath(w-2*inset,h-2*inset,innerR)+'")'
    :'inset(0 round '+r.map(x=>Math.max(0,x-inset)+'px').join(' ')+')';
  el._dg.style.setProperty('--edge-inset',inset+'px');
  el._dg.style.setProperty('--glow-core-clip',innerClip)
}
// Le righe di una lista hanno spesso dimensioni identiche. Limita la memoria
// anche dopo molti ridimensionamenti o cambi di orientamento.
const sqPaths=new Map();
function cachedSqPath(w,h,r){
  const key=[w,h,...r].join(',');
  let path=sqPaths.get(key);
  if(!path){
    path=sqPath(w,h,r);
    if(sqPaths.size>=64)sqPaths.delete(sqPaths.keys().next().value);
    sqPaths.set(key,path)
  }
  return path
}
function sqRun(els){
  const m=els.map(el=>{const z=getComputedStyle(el).zoom;return[el,el.offsetWidth,el.offsetHeight,!!z&&z!=='1'&&z!=='normal']});
  m.forEach(([el,w,h,zm])=>{const r=el._sr,m2=Math.min(w,h)/2-.5;
    if(!w||!h||zm||r.every(x=>!x||x>=m2)){el.classList.remove('sqc');el.style.clipPath=el.style.webkitClipPath='';el._ss.style.display='none';sqGlowClip(el,r);return}
    const d=cachedSqPath(w,h,r);el.classList.add('sqc');el.style.clipPath=el.style.webkitClipPath='path("'+d+'")';
    sqGlowClip(el,r,d,w,h);
    const sv=el._ss;sv.style.display='';sv.setAttribute('viewBox','0 0 '+w+' '+h);sv.firstChild.setAttribute('d',d)});
}
const sqRO=new ResizeObserver(es=>sqRun(es.map(e=>e.target)));
function sqInit(list){
  const rd=[...new Set(list)].filter(el=>!el._sq&&el.isConnected!==false).map(el=>{const cs=getComputedStyle(el);return[el,sqRadii(cs),cs.position==='static']});
  rd.forEach(([el,r,st])=>{el._sq=1;el._sr=r;if(st)el.style.position='relative';
    if(el.classList.contains('dcard')){
      const glow=document.createElement('span');glow.className='dglow';glow.setAttribute('aria-hidden','true');
      const core=document.createElement('span');core.className='dglow-core';glow.append(core);
      el.prepend(glow);el._dg=glow;sqGlowClip(el,r)
    }
    const sv=document.createElementNS(SVGNS,'svg');sv.setAttribute('class','sqr');sv.setAttribute('aria-hidden','true');sv.append(document.createElementNS(SVGNS,'path'));
    el.prepend(sv);el._ss=sv;sqRO.observe(el)});
}
const sqFind=n=>{const l=[];if(n.nodeType!==1||(n.classList&&n.classList.contains('sqr')))return l;if(n.matches(SQS))l.push(n);l.push(...n.querySelectorAll(SQS));return l};
function sqRescan(){   // dopo un cambio di angoli o di testo: rilegge i raggi e ridisegna
  const l=[...document.querySelectorAll(SQS)].filter(e=>e._sq);l.forEach(e=>e.classList.remove('sqc'));
  const rd=l.map(e=>sqRadii(getComputedStyle(e)));l.forEach((e,i)=>e._sr=rd[i]);sqRun(l);
}
new MutationObserver(ms=>{const l=[];for(const m of ms)m.addedNodes.forEach(n=>l.push(...sqFind(n)));if(l.length)sqInit(l)}).observe(document.body,{childList:true,subtree:true});
sqInit(sqFind(document.body));
