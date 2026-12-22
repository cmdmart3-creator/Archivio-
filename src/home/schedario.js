// Schedario: la pila dei riquadri segue lo scorrimento. Aperta mostra tutto; scorrendo i fogli
// si infilano uno dietro l'altro; tirandola giù si riapre, anche a metà di un elenco lungo.
const sched=(()=>{
  const SHUT=44,NUM=.56,LIVE=3000,SLOW=700,LIT=2000,still=()=>UI.rm||matchMedia('(prefers-reduced-motion: reduce)').matches;
  let pile=null,drawer=null,lip=null,fade=null,cards=[],open=0,shut=0,span=0,th=0;
  let pull=0,t=1,frame=0,glideId=0,settleId=0,touching=false,homing=false,from=0,drag=null,moved=false;
  const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),ask=()=>{frame=frame||requestAnimationFrame(draw)};

  // Rilegge la struttura dopo ogni disegno della Home, cambio di font o rotazione.
  function sync(){
    const p=UI.layout==='schedario'?$('#list>.dash'):null;
    if(p)p.classList.toggle('live',performance.now()<until);
    if(!p||UI.glowStyle!=='original')dark();document.body.classList.remove('piletop');
    pile=p;drawer=p&&p.nextElementSibling?.classList.contains('drawer')?p.nextElementSibling:null;
    if(!drawer){pile=null;pull=0;cancelAnimationFrame(glideId);return}
    lip=pile.querySelector('.lip');fade=drawer.querySelector('.dfade');th=$('.top').offsetHeight;
    document.documentElement.style.setProperty('--th',th+'px');
    const els=[...pile.querySelectorAll(':scope>.dcard')],tops=[...new Set(els.map(e=>e.offsetTop))].sort((a,b)=>a-b);
    open=pile.offsetHeight;shut=0;
    const rows=tops.map((y,k)=>{
      const hide=k===0&&tops.length>1&&els[0].classList.contains('d-all'),row={y,s:hide?0:SHUT,at:shut};
      shut+=row.s;return row
    });
    cards=els.map(el=>{
      const st=el.querySelector('.dstat'),n=el.querySelector('.num'),cat=el.classList.contains('d-cat');
      return {el,st,sub:el.querySelector('.sub'),row:rows[tops.indexOf(el.offsetTop)],hide:!cat&&tops.length>1,cat,
        dx:cat?el.offsetWidth-18-n.offsetWidth*NUM-st.offsetLeft:0,dy:cat?22.5-n.offsetHeight*NUM/2-st.offsetTop:0}
    });
    span=open-shut;drawer.style.setProperty('--shut',shut+'px');
    draw()
  }
  // Il contorno di Minimal si muove con la Home e per altri 3 secondi, rallentando alla fine.
  let until=0,liveId=0;
  function wake(){
    const p=UI.layout==='schedario'?$('#list>.dash'):null;if(!p)return;
    if(UI.glowStyle==='original')return light();
    if(UI.glowStyle!=='minimal')return;
    until=performance.now()+LIVE;p.classList.add('live');clearTimeout(liveId);pace(p,1);liveId=setTimeout(slow,LIVE-SLOW)
  }
  // Neon: la luce della ricerca si accende sullo sfondo mentre si usa la Home, poi sfuma.
  let litId=0;
  function light(){
    if(still()||UI.glowMotion==='still'||!UI.glowIntensity)return;
    document.body.classList.add('homelit');clearTimeout(litId);litId=setTimeout(dark,LIT)
  }
  const dark=()=>{clearTimeout(litId);document.body.classList.remove('homelit')};
  // Ritorno alla Home da una sezione, dalle Impostazioni, da un file, dalla ricerca o da un'altra app.
  function back(){if(UI.layout==='schedario'&&UI.glowStyle==='original'&&$('#list>.dash')&&!document.body.matches('.ovopen,.shopen'))light()}
  let busy=false;
  new MutationObserver(()=>{const on=document.body.matches('.ovopen,.shopen');if(busy&&!on)back();busy=on}).observe(document.body,{attributes:true,attributeFilter:['class']});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)back()});
  function pace(p,rate){
    for(const a of p.getAnimations?.({subtree:true})||[])if(a.animationName==='edge-glow'||a.animationName==='card-number-scan')a.playbackRate=rate
  }
  function slow(){
    const p=$('#list>.dash'),left=until-performance.now();if(!p||left>SLOW+50)return;
    if(left<=0){p.classList.remove('live');pace(p,1);return}
    pace(p,Math.max(.05,left/SLOW));liveId=setTimeout(slow,32)
  }
  function draw(){
    frame=0;if(!pile?.isConnected)return;
    const top=pile.getBoundingClientRect().top,gone=drawer.getBoundingClientRect().top-top;   // spazio lasciato dallo scorrimento
    const last=t;t=clamp(Math.max((gone-shut)/span,pull/span));if(Math.abs(t-last)>.001)wake();
    const mix=(a,b)=>a+(b-a)*t,vis=mix(shut,open),u=(1-t)*1.9;
    for(const c of cards){
      const r=c.row;
      const y=mix(r.at,r.y);
      c.el.style.transform='translateY('+(y-r.y).toFixed(2)+'px)';
      c.sub.style.opacity=clamp((t-.8)*5);
      if(c.hide)c.el.style.opacity=clamp(t*2.5-.3);
      // il numero va prima di lato e poi sale, così non passa sopra l'icona
      if(c.cat)c.st.style.transform=t===1?'':'translate('+(c.dx*clamp(u)).toFixed(1)+'px,'+(c.dy*clamp(u-.9)).toFixed(1)+'px) scale('+(1-(1-NUM)*clamp(u)).toFixed(3)+')'
    }
    const s=pile.style;
    s.setProperty('--vis',vis.toFixed(1)+'px');s.setProperty('--cut',(open-vis-30).toFixed(1)+'px');
    fade.style.top=(th+vis+30).toFixed(1)+'px';
    document.body.classList.toggle('piletop',top<=th+.5);
    pile.classList.toggle('stuck',top<=th+.5&&gone<open-.5);pile.classList.toggle('shut',gone<=shut+1);
    lip.firstElementChild.setAttribute('aria-label',t>.5?'Schiaccia i riquadri':'Riapri i riquadri');
    lip.firstElementChild.setAttribute('aria-expanded',String(t>.5));
  }
  const gone=()=>drawer.getBoundingClientRect().top-pile.getBoundingClientRect().top;
  const smooth=y=>window.scrollTo({top:y,behavior:still()?'auto':'smooth'});
  // Posizioni di pagina con pila aperta e chiusa. Hanno senso quando la pila è ferma sotto la testata.
  const openAt=()=>window.scrollY-(open-gone());
  function glide(to){
    cancelAnimationFrame(glideId);if(still()){pull=to;ask();return}
    const a=pull,t0=performance.now(),step=now=>{const x=clamp((now-t0)/300);pull=a+(to-a)*(1-(1-x)**3);draw();if(x<1)glideId=requestAnimationFrame(step)};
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
    wake();if(!pile)return;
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
  // Le cifre cambiano larghezza quando il loro font è pronto.
  document.fonts?.ready.then(()=>{if(pile)sync()});
  document.fonts?.addEventListener?.('loadingdone',()=>{if(pile)sync()});
  return {sync,back}
})();
