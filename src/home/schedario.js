// Schedario: i riquadri seguono lo scorrimento. Aperti mostrano tutto; scorrendo si stringono; tirandola giù si riapre, anche a metà di un elenco lungo.
const sched=(()=>{
  const SHUT=38,GAP=8,NUM=.56,still=()=>uiStill(UI);
  let pile=null,drawer=null,lip=null,pane=null,cards=[],open=0,shut=0,span=0,th=0;
  let pull=0,t=1,last=0,frame=0,glideId=0,settleId=0,touching=false,homing=false,from=0,drag=null,moved=false;
  const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),ask=()=>{frame=frame||requestAnimationFrame(follow)};

  // Rilegge la struttura dopo ogni disegno della Home, cambio di font o rotazione.
  function sync(){
    const p=$('#list>.dash');
    pile=p;drawer=p&&p.nextElementSibling?.classList.contains('drawer')?p.nextElementSibling:null;
    if(!drawer){pile=null;pull=0;$('.top').classList.remove('onpile');cancelAnimationFrame(glideId);return}
    lip=pile.querySelector('.lip');pane=pile.querySelector('.pane');th=$('.top').offsetHeight;
    document.documentElement.style.setProperty('--th',th+'px');
    const els=[...pile.querySelectorAll(':scope>.dcard')];els.forEach(e=>{e.style.height=e.style.visibility=''});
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
        dx:cat?el.offsetWidth-8-n.offsetWidth*NUM-st.offsetLeft:0,dy:cat?SHUT/2-n.offsetHeight*NUM/2-st.offsetTop:0}
    });
    span=open-shut;drawer.style.setProperty('--shut',shut+'px');pile.style.setProperty('--open',open+'px');
    for(const c of cards)c.tall=true;
    draw()
  }
  // Insegue lo scorrimento invece di copiarlo: in un gesto lento la pagina avanza a scatti di un pixel e i numeri,
  // che fanno più strada, li mostrerebbero ingranditi. Il ritardo resta minimo anche nei gesti rapidi.
  function follow(now){
    frame=0;if(!pile?.isConnected)return;
    const goal=clamp(Math.max((gone()-shut)/span,pull/span)),dt=last?Math.min(now-last,50):16;last=now;
    let next=t+(goal-t)*(1-Math.exp(-dt/55));
    next=clamp(next,goal-.1,goal+.1);
    if(still()||Math.abs(goal-next)<.001)next=goal;
    draw(next);
    if(next!==goal)ask();else last=0
  }
  // Solo trasformazioni e opacità: durante la corsa non si ricalcola la disposizione della pagina.
  function draw(at){
    if(!pile?.isConnected)return;
    const top=pile.getBoundingClientRect().top,gone=drawer.getBoundingClientRect().top-top;   // spazio lasciato dallo scorrimento
    t=at??clamp(Math.max((gone-shut)/span,pull/span));
    const mix=(a,b)=>a+(b-a)*t,vis=mix(shut,open),u=(1-t)*1.9;
    for(const c of cards){
      const r=c.row;
      const y=mix(r.at,r.y);
      c.el.style.transform='translateY('+(y-r.y).toFixed(2)+'px)';
      c.sub.style.opacity=clamp((t-.8)*5);
      if(c.hide){c.el.style.opacity=clamp(t*2.4-.5);c.st.style.opacity=clamp(t*4-3)}
      // l'altezza conta solo per il tocco: cambia una volta, a pila chiusa
      const tall=t>0;if(tall!==c.tall){c.tall=tall;c.el.style.height=tall?'':(c.hide?0:SHUT)+'px';if(c.hide)c.el.style.visibility=tall?'':'hidden'}
      // il numero va di lato più in fretta di quanto sale, così non passa sopra il nome
      if(c.cat)c.st.style.transform=t===1?'':'translate('+(c.dx*clamp(u)).toFixed(1)+'px,'+(c.dy*(1-t)).toFixed(1)+'px) scale('+(1-(1-NUM)*clamp(u)).toFixed(3)+')'
    }
    lip.style.transform='translateY('+vis.toFixed(2)+'px)';pane.style.transform='translateY('+(vis-open).toFixed(2)+'px)';
    // Il velo cresce con la chiusura, senza scatti: serve intero solo quando i contenuti arrivano sotto i numeri.
    // La sfumatura della testata gli lascia il posto nella stessa misura.
    const on=top<=th+.5&&gone<open-.5,k=clamp((open-gone)/span),veil=on?k*k*(3-2*k):0,bar=$('.top');
    pane.style.setProperty('--veiled',veil.toFixed(3));bar.style.setProperty('--veiled',veil.toFixed(3));
    pile.classList.toggle('stuck',on);bar.classList.toggle('onpile',on);pile.classList.toggle('shut',gone<=shut+1);
    const grip=lip.firstElementChild,up=String(t>.5);
    if(grip.getAttribute('aria-expanded')!==up){grip.setAttribute('aria-expanded',up);grip.setAttribute('aria-label',t>.5?'Schiaccia i riquadri':'Riapri i riquadri')}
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
  // Le tinte animate dello sfondo si fermano mentre si scorre: il velo sfocato non va ricalcolato due volte.
  const bg=$('.bg');let hold=0;
  window.addEventListener('scroll',()=>{
    bg?.classList.add('hold');clearTimeout(hold);hold=setTimeout(()=>bg?.classList.remove('hold'),250);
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
