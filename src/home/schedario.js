// Schedario: la pila dei riquadri segue lo scorrimento. Aperta mostra tutto; scorrendo i fogli
// si infilano uno dietro l'altro; tirandola giù si riapre, anche a metà di un elenco lungo.
const sched=(()=>{
  const SHUT=46,NUM=.56,still=()=>UI.rm||matchMedia('(prefers-reduced-motion: reduce)').matches;
  let pile=null,drawer=null,lip=null,fade=null,cards=[],open=0,shut=0,span=0,th=0;
  let pull=0,t=1,speed=0,then=0,frame=0,glideId=0,settleId=0,touching=false,homing=false,from=0,drag=null,moved=false;
  const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),ask=()=>{frame=frame||requestAnimationFrame(draw)};

  // Rilegge la struttura dopo ogni disegno della Home, cambio di font o rotazione.
  function sync(){
    const p=UI.layout==='schedario'?$('#list>.dash'):null,same=p&&p===pile;
    pile=p;drawer=p&&p.nextElementSibling?.classList.contains('drawer')?p.nextElementSibling:null;
    if(!drawer){pile=null;pull=0;cancelAnimationFrame(glideId);return}
    lip=pile.querySelector('.lip');fade=drawer.querySelector('.dfade');th=$('.top').offsetHeight;
    document.documentElement.style.setProperty('--th',th+'px');
    const els=[...pile.querySelectorAll(':scope>.dcard')],tops=[...new Set(els.map(e=>e.offsetTop))].sort((a,b)=>a-b);
    open=pile.offsetHeight;shut=0;
    const rows=tops.map((y,k)=>{
      const hide=k===0&&tops.length>1&&els[0].classList.contains('d-all'),row={y,p:(tops[k+1]??open)-y,s:hide?0:SHUT,at:shut};
      shut+=row.s;return row
    });
    cards=els.map(el=>{
      const st=el.querySelector('.dstat'),n=el.querySelector('.num'),cat=el.classList.contains('d-cat');
      return {el,st,sub:el.querySelector('.sub'),row:rows[tops.indexOf(el.offsetTop)],hide:!cat&&tops.length>1,cat,
        dx:cat?el.offsetWidth-18-n.offsetWidth*NUM-st.offsetLeft:0,dy:cat?24-n.offsetHeight*NUM/2-st.offsetTop:0}
    });
    span=open-shut;drawer.style.setProperty('--shut',shut+'px');
    if(!same)speed=0;
    draw()
  }
  function draw(now=performance.now()){
    frame=0;if(!pile?.isConnected)return;
    const top=pile.getBoundingClientRect().top,gone=drawer.getBoundingClientRect().top-top;   // spazio lasciato dallo scorrimento
    if(speed<=.02)speed=0;const next=clamp(Math.max((gone-shut)/span,pull/span)),dt=Math.min(64,now-then||16);then=now;
    speed=Math.max(speed*Math.exp(-dt/240),Math.min(1,Math.abs(next-t)*14));t=next;
    const neon=UI.glowStyle==='original'&&UI.glowMotion!=='still'&&!still(),light=neon?(clamp(t*1.6)*speed).toFixed(3):0;
    const mix=(a,b)=>a+(b-a)*t,vis=mix(shut,open),u=(1-t)*1.9,acc=[];
    for(const c of cards){
      const r=c.row;if(!acc.includes(r))acc.push(r);
      const y=mix(r.at,r.y),p=mix(r.s,r.p);
      c.el.style.transform='translateY('+(y-r.y).toFixed(2)+'px)';
      c.el.style.setProperty('--ly',(p+36-112).toFixed(1)+'px');if(!c.cat)c.el.style.setProperty('--lya',(p+36-112).toFixed(1)+'px');
      c.sub.style.opacity=clamp((t-.5)*2.4);
      if(c.hide)c.el.style.opacity=clamp(t*2.5-.3);
      // il numero va prima di lato e poi sale, così non passa sopra l'icona
      if(c.cat)c.st.style.transform=t===1?'':'translate('+(c.dx*clamp(u)).toFixed(1)+'px,'+(c.dy*clamp(u-.9)).toFixed(1)+'px) scale('+(1-(1-NUM)*clamp(u)).toFixed(3)+')'
    }
    const s=pile.style;
    s.setProperty('--lo',light);s.setProperty('--vis',vis.toFixed(1)+'px');s.setProperty('--cut',(open-vis-30).toFixed(1)+'px');
    fade.style.top=(th+vis+30).toFixed(1)+'px';
    pile.classList.toggle('stuck',top<=th+.5&&gone<open-.5);pile.classList.toggle('shut',gone<=shut+1);
    lip.firstElementChild.setAttribute('aria-label',t>.5?'Schiaccia i riquadri':'Riapri i riquadri');
    lip.firstElementChild.setAttribute('aria-expanded',String(t>.5));
    if(neon&&speed>.02)ask()
  }
  const gone=()=>drawer.getBoundingClientRect().top-pile.getBoundingClientRect().top;
  const smooth=y=>window.scrollTo({top:y,behavior:still()?'auto':'smooth'});
  // Posizioni di pagina con pila aperta e chiusa. Hanno senso quando la pila è ferma sotto la testata.
  const openAt=()=>window.scrollY-(open-gone());
  function glide(to){
    cancelAnimationFrame(glideId);if(still()){pull=to;ask();return}
    const a=pull,t0=performance.now(),step=now=>{const x=clamp((now-t0)/300);pull=a+(to-a)*(1-(1-x)**3);draw(now);if(x<1)glideId=requestAnimationFrame(step)};
    glideId=requestAnimationFrame(step)
  }
  // Una pila a metà corsa finisce da sola di aprirsi o chiudersi.
  function settle(){
    clearTimeout(settleId);
    settleId=setTimeout(()=>{
      if(!pile?.isConnected||touching||drag)return;
      if(homing){homing=false;pull=0;ask();return}
      const g=gone();if(pull||g<=shut+1||g>=open-1||document.body.matches('.ovopen,.shopen'))return;
      smooth(openAt()+(g-shut>span/2?0:span))
    },140)
  }
  function openPile(){
    // Vicino all'inizio basta tornare su; più in basso la pila si apre sopra l'elenco, che resta dov'è.
    from=window.scrollY;
    if(shut-gone()<60){homing=true;glide(span);smooth(openAt());settle()}else glide(span)
  }
  window.addEventListener('scroll',()=>{
    if(!pile)return;
    if(pull&&!drag&&!homing&&Math.abs(window.scrollY-from)>8){from=window.scrollY;glide(0)}
    ask();settle()
  },{passive:true});
  window.addEventListener('resize',()=>{if(pile)sync()});
  window.addEventListener('touchstart',()=>{touching=true},{passive:true});
  for(const e of ['touchend','touchcancel'])window.addEventListener(e,()=>{touching=false;if(pile)settle()},{passive:true});
  const list=$('#list');
  list.addEventListener('pointerdown',e=>{
    moved=false;if(!pile||!e.isPrimary||e.button||!pile.contains(e.target)||!pile.classList.contains('shut'))return;
    cancelAnimationFrame(glideId);homing=false;drag={id:e.pointerId,y:e.clientY,pull,top:window.scrollY}
  });
  window.addEventListener('pointermove',e=>{
    if(!drag||e.pointerId!==drag.id)return;
    const d=e.clientY-drag.y;if(Math.abs(d)>6)moved=true;if(!moved)return;
    pull=clamp(drag.pull+d,0,span);
    if(drag.pull+d<0)window.scrollTo(0,drag.top-(drag.pull+d));   // verso l'alto continua a scorrere la pagina
    ask()
  });
  for(const n of ['pointerup','pointercancel'])window.addEventListener(n,e=>{
    if(!drag||e.pointerId!==drag.id)return;
    const was=drag.pull;drag=null;from=window.scrollY;if(!moved||!pile)return;
    if(was<span/2?pull>span*.2:pull>span*.8)openPile();else glide(0)
  });
  // Dopo un trascinamento il dito che si alza non deve aprire una sezione.
  list.addEventListener('click',e=>{
    if(!pile||!pile.contains(e.target))return;
    if(moved){moved=false;e.preventDefault();e.stopPropagation();return}
    if(!e.target.closest('.lip'))return;
    e.stopPropagation();
    if(t<=.5)openPile();else if(pull)glide(0);else smooth(openAt()+span)
  },true);
  document.fonts?.ready.then(()=>{if(pile)sync()});
  return {sync}
})();
