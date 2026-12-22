// Schedario: il pannello dei riquadri segue lo scorrimento. Aperto mostra tutto; scorrendo i tasselli
// si accorciano; tirandola giù si riapre, anche a metà di un elenco lungo.
const sched=(()=>{
  const SHUT=38,GAP=8,NUM=.56,still=()=>UI.rm||matchMedia('(prefers-reduced-motion: reduce)').matches;
  let pile=null,drawer=null,lip=null,cards=[],open=0,shut=0,span=0,th=0;
  let pull=0,t=1,frame=0,glideId=0,settleId=0,touching=false,homing=false,from=0,drag=null,moved=false;
  const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),ask=()=>{frame=frame||requestAnimationFrame(draw)};

  // Rilegge la struttura dopo ogni disegno della Home, cambio di font o rotazione.
  function sync(){
    const p=UI.layout==='schedario'?$('#list>.dash'):null;
    pile=p;drawer=p&&p.nextElementSibling?.classList.contains('drawer')?p.nextElementSibling:null;
    if(!drawer){pile=null;pull=0;cancelAnimationFrame(glideId);return}
    lip=pile.querySelector('.lip');th=$('.top').offsetHeight;
    document.documentElement.style.setProperty('--th',th+'px');
    const els=[...pile.querySelectorAll(':scope>.dcard')];els.forEach(e=>e.style.height='');
    const tops=[...new Set(els.map(e=>e.offsetTop))].sort((a,b)=>a-b);
    open=pile.offsetHeight;shut=tops[0];
    const rows=tops.map((y,k)=>{
      const hide=k===0&&tops.length>1&&els[0].classList.contains('d-all'),row={y,at:shut};
      if(!hide)shut+=SHUT+GAP;return row
    });
    shut-=GAP;
    cards=els.map(el=>{
      const st=el.querySelector('.dstat'),n=el.querySelector('.num'),cat=el.classList.contains('d-cat');
      return {el,st,sub:el.querySelector('.sub'),row:rows[tops.indexOf(el.offsetTop)],hide:!cat&&tops.length>1,cat,h:el.offsetHeight,
        dx:cat?el.offsetWidth-14-n.offsetWidth*NUM-st.offsetLeft:0,dy:cat?SHUT/2-n.offsetHeight*NUM/2-st.offsetTop:0}
    });
    span=open-shut;drawer.style.setProperty('--shut',shut+'px');
    draw()
  }
  function draw(){
    frame=0;if(!pile?.isConnected)return;
    const top=pile.getBoundingClientRect().top,gone=drawer.getBoundingClientRect().top-top;   // spazio lasciato dallo scorrimento
    t=clamp(Math.max((gone-shut)/span,pull/span));
    const mix=(a,b)=>a+(b-a)*t,vis=mix(shut,open),u=(1-t)*1.9;
    for(const c of cards){
      const r=c.row;
      const y=mix(r.at,r.y);
      c.el.style.transform='translateY('+(y-r.y).toFixed(2)+'px)';
      c.sub.style.opacity=clamp((t-.8)*5);
      if(c.hide){c.el.style.opacity=clamp(t*2.4-.5);c.st.style.opacity=clamp(t*3-2);c.el.style.height=Math.max(0,c.h*t-GAP*(1-t)).toFixed(1)+'px'}
      else c.el.style.height=mix(SHUT,c.h).toFixed(1)+'px';
      // il numero va di lato più in fretta di quanto sale, così non passa sopra l'icona
      if(c.cat)c.st.style.transform=t===1?'':'translate('+(c.dx*clamp(u)).toFixed(1)+'px,'+(c.dy*(1-t)).toFixed(1)+'px) scale('+(1-(1-NUM)*clamp(u)).toFixed(3)+')'
    }
    const s=pile.style;
    s.setProperty('--vis',vis.toFixed(1)+'px');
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
  // Le cifre cambiano larghezza quando il loro font è pronto.
  document.fonts?.ready.then(()=>{if(pile)sync()});
  document.fonts?.addEventListener?.('loadingdone',()=>{if(pile)sync()});
  return {sync}
})();
