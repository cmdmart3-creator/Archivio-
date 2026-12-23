// Schedario: a riposo la Home mostra una riga sola di numeri grandi. Scorrendo si stringe accanto ai nomi;
// tirandola giù, o con la maniglia, si apre la griglia con i dettagli, anche a metà di un elenco lungo.
const sched=(()=>{
  const SHUT=38,NUM=.56,PAD=8,still=()=>uiStill(UI);
  // Altezze visibili della pila: shut stretta, open a riposo, full con i dettagli. v è quella del momento.
  let pile=null,drawer=null,lip=null,pane=null,cards=[],whole=null,open=0,shut=0,full=0,th=0;
  let pull=0,v=0,push=0,last=0,frame=0,glideId=0,settleId=0,touching=false,homing=false,from=0,drag=null,moved=false;
  const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n)),ask=()=>{frame=frame||requestAnimationFrame(follow)};

  // Rilegge la struttura dopo ogni disegno della Home, cambio di font o rotazione.
  function sync(){
    const p=$('#list>.dash');
    if(p!==pile&&p)p.addEventListener('touchmove',hold,{passive:false});
    pile=p;drawer=p&&p.querySelector(':scope>.d-cat')&&p.nextElementSibling?.classList.contains('drawer')?p.nextElementSibling:null;
    if(!drawer){pile=null;pull=push=0;drag=null;$('.top').classList.remove('onpile');cancelAnimationFrame(glideId);return}
    lip=pile.querySelector('.lip');pane=pile.querySelector('.pane');th=$('.top').offsetHeight;whole=pile.querySelector('.d-all');
    document.documentElement.style.setProperty('--th',th+'px');
    const els=[...pile.querySelectorAll(':scope>.d-cat')];els.forEach(e=>{e.style.height=''});
    const wide=pile.clientWidth,half=(wide-18)/2,lead=whole?96:0,rowH=86;
    open=pile.offsetHeight;shut=PAD+SHUT;full=Math.max(open+30,lead+Math.ceil(els.length/2)*rowH);
    cards=els.map((el,k)=>{
      const st=el.querySelector('.dstat'),n=el.querySelector('.num'),l=el.querySelector('.lbl'),w=el.offsetWidth,nw=n.offsetWidth;
      return {el,st,sub:el.querySelector('.sub'),w,nw,nh:n.offsetHeight,left:l.offsetLeft+l.offsetWidth+6,sx:st.offsetLeft,sy:st.offsetTop,
        fx:(k%2)*(half+18)-el.offsetLeft,fy:lead+Math.floor(k/2)*rowH,room:half-nw-30}
    });
    // Tutti i numeri hanno la stessa misura: la decide quello con meno posto.
    const fit=(f,max)=>Math.min(max,...cards.map(f));
    const big=fit(c=>(c.w-c.sx-3)/c.nw,1),small=Math.min(big,Math.max(.3,fit(c=>(c.w-c.left-1)/c.nw,NUM)));
    for(const c of cards){
      c.big=big;c.small=small;c.dx=c.left-c.sx;c.dy=SHUT/2-c.nh*small/2-c.sy;c.drop=(1-big)*c.nh;
      c.sub.style.maxWidth=Math.max(0,c.room)+'px';c.tall=true
    }
    drawer.style.setProperty('--shut',shut+'px');pile.style.setProperty('--open',open+'px');pile.style.setProperty('--full',full+'px');
    draw()
  }
  // Spazio lasciato dallo scorrimento, senza contare quanto i dettagli aperti spingono giù i contenuti.
  const gone=()=>drawer.getBoundingClientRect().top-push-pile.getBoundingClientRect().top;
  const base=()=>clamp(gone(),shut,open)-shut;
  const goal=()=>shut+Math.max(base(),pull);
  // Insegue lo scorrimento invece di copiarlo. Tra riga grande e riga stretta ci sono solo 40 pixel: copiandoli, un gesto rapido
  // li farebbe in due o tre scatti e uno lento a passi di un pixel. Così il cambio dura sempre qualche fotogramma.
  // Sotto il dito che apre o chiude la griglia la risposta resta immediata.
  function follow(now){
    frame=0;if(!pile?.isConnected)return;
    const to=goal(),dt=last?Math.min(now-last,50):16;last=now;
    let next=v+(to-v)*(1-Math.exp(-dt/(drag&&moved?25:75)));
    if(still()||Math.abs(to-next)<.1)next=to;
    draw(next);
    if(next!==to)ask();else last=0
  }
  // Solo trasformazioni e opacità: durante la corsa non si ricalcola la disposizione della pagina.
  function draw(at){
    if(!pile?.isConnected)return;
    const top=pile.getBoundingClientRect().top,g=gone();
    v=at??goal();
    const t=clamp((v-shut)/(open-shut)),x=clamp((v-open)/(full-open)),u=clamp((1-t)*1.6),side=clamp((x-.55)/.45);   // prima si scende, poi ci si sposta di lato: File e Note si incrociano senza toccarsi
    for(const c of cards){
      c.el.style.transform=x?'translate('+(c.fx*side).toFixed(2)+'px,'+(c.fy*x).toFixed(2)+'px)':'';
      c.sub.style.opacity=clamp((x-.85)/.15);
      // l'altezza conta solo per il tocco: cambia una volta, a pila chiusa
      const tall=t>0;if(tall!==c.tall){c.tall=tall;c.el.style.height=tall?'':SHUT+'px'}
      // il numero va di lato più in fretta di quanto sale, così non passa sopra il nome
      const k=x?c.big+(1-c.big)*x:c.big+(c.small-c.big)*u;
      c.st.style.transform='translate('+(c.dx*u).toFixed(1)+'px,'+(c.dy*(1-t)+c.drop*t*(1-x)).toFixed(1)+'px) scale('+k.toFixed(3)+')'
    }
    // Prima, accanto ai numeri in riga, i dettagli uscirebbero dallo schermo.
    pile.classList.toggle('full',x>.85);
    pile.classList.toggle('out',x>0);   // una volta sola: con la griglia aperta serve un velo più alto
    if(whole)whole.style.opacity=clamp((x-.45)/.55);
    // In cima i dettagli spingono giù i contenuti; a metà elenco si aprono sopra, senza spostarlo.
    push=Math.max(0,v-open)*clamp(1-(open-g)/40);
    drawer.style.transform=push?'translateY('+push.toFixed(2)+'px)':'';
    lip.style.transform='translateY('+v.toFixed(2)+'px)';
    // Il velo sfocato si sposta e basta: cambiarne l'altezza a ogni fotogramma obbligherebbe a ricalcolare disposizione e sfocatura.
    pane.style.transform='translateY('+(v-(x?full:open)).toFixed(2)+'px)';
    // Il velo cresce con la chiusura, senza scatti: serve intero solo quando i contenuti arrivano sotto i numeri.
    // La sfumatura della testata gli lascia il posto nella stessa misura.
    const on=top<=th+.5&&g<open-.5,k=clamp((open-g)/(open-shut)),veil=on?k*k*(3-2*k):0,bar=$('.top');
    pane.style.setProperty('--veiled',veil.toFixed(3));bar.style.setProperty('--veiled',veil.toFixed(3));
    pile.classList.toggle('stuck',on);bar.classList.toggle('onpile',on);pile.classList.toggle('shut',g<=shut+1);
    const grip=lip.firstElementChild,up=String(x>.5);
    if(grip.getAttribute('aria-expanded')!==up){grip.setAttribute('aria-expanded',up);grip.setAttribute('aria-label',x>.5?'Chiudi i dettagli':'Mostra i dettagli')}
  }
  const smooth=y=>window.scrollTo({top:y,behavior:still()?'auto':'smooth'});
  // Posizione di pagina con la riga a riposo. Ha senso quando la pila è ferma sotto la testata.
  const openAt=()=>window.scrollY-(open-gone());
  function glide(to){
    cancelAnimationFrame(glideId);
    const end=()=>{if(pull<=base()+.5)pull=0;ask()};
    if(still()){pull=to;end();return}
    const a=Math.max(pull,v-shut),t0=performance.now(),step=now=>{if(!pile?.isConnected)return;const x=clamp((now-t0)/300);pull=a+(to-a)*(1-(1-x)**3);draw();if(x<1)glideId=requestAnimationFrame(step);else end()};
    glideId=requestAnimationFrame(step)
  }
  const closePile=()=>glide(base());
  // Una pila a metà corsa finisce da sola di aprirsi o chiudersi.
  function settle(){
    clearTimeout(settleId);
    settleId=setTimeout(()=>{
      if(!pile?.isConnected||touching||drag)return;
      // Il ritorno all'inizio può rallentare a metà: finché non è arrivato non conta come uno scorrimento di chi usa l'app.
      if(homing){from=window.scrollY;if(gone()<open-1&&homing++<8){settle();return}homing=false;return}
      const g=gone();if(pull||g<=shut+1||g>=open-1||document.body.matches('.ovopen,.shopen'))return;
      smooth(openAt()+(g-shut>(open-shut)/2?0:open-shut))
    },140)
  }
  function openPile(){
    // Vicino all'inizio la pagina torna anche su; più in basso la griglia si apre sopra l'elenco, che resta dov'è.
    from=window.scrollY;
    if(gone()<open-1&&shut-gone()<60){homing=1;smooth(openAt());settle()}
    glide(full-shut)
  }
  // Le tinte animate dello sfondo si fermano mentre si scorre: il velo sfocato non va ricalcolato due volte.
  const bg=$('.bg');let rest=0;
  window.addEventListener('scroll',()=>{
    bg?.classList.add('hold');clearTimeout(rest);rest=setTimeout(()=>bg?.classList.remove('hold'),250);
    if(!pile)return;
    if(pull&&!drag&&!homing&&Math.abs(window.scrollY-from)>8){from=window.scrollY;closePile()}
    ask();settle()
  },{passive:true});
  window.addEventListener('resize',()=>{if(pile)sync()});
  window.addEventListener('touchstart',()=>{touching=true;homing=false},{passive:true});
  for(const e of ['touchend','touchcancel'])window.addEventListener(e,()=>{touching=false;if(pile)settle()},{passive:true});
  const list=$('#list');
  // A riposo si trascina solo verso il basso e solo dall'inizio della pagina: il resto è normale scorrimento.
  const atRest=()=>gone()>=open-1;
  // Il dito che apre o chiude i dettagli non deve anche scorrere la pagina.
  function hold(e){if(drag&&(moved||drag.free)&&e.cancelable)e.preventDefault()}
  list.addEventListener('pointerdown',e=>{
    moved=false;if(!pile||!e.isPrimary||e.button||!pile.contains(e.target))return;
    const calm=atRest()&&!pull;if(calm&&window.scrollY>0&&!e.target.closest('.lip'))return;
    if(!calm&&!pull&&!pile.classList.contains('shut'))return;
    cancelAnimationFrame(glideId);homing=false;
    drag={id:e.pointerId,y:e.clientY,pull:Math.max(pull,base()),calm,free:!calm,top:window.scrollY}
  });
  window.addEventListener('pointermove',e=>{
    if(!drag||e.pointerId!==drag.id)return;
    const d=e.clientY-drag.y;
    if(drag.calm&&!moved&&d<-2){drag=null;return}
    if(Math.abs(d)>(drag.calm?3:6))moved=true;if(!moved)return;
    pull=clamp(drag.pull+d,0,full-shut);
    if(!drag.calm&&drag.pull+d<0)window.scrollTo(0,drag.top-(drag.pull+d));   // verso l'alto continua a scorrere la pagina
    ask()
  });
  for(const n of ['pointerup','pointercancel'])window.addEventListener(n,e=>{
    if(!drag||e.pointerId!==drag.id)return;
    const was=drag.pull,all=full-shut;drag=null;if(!pile)return;from=window.scrollY;if(!moved)return;
    if(was<all*.6?pull-was>(all-was)*.2:pull>all*.8)openPile();else closePile()
  });
  // Dopo un trascinamento il dito che si alza non deve aprire una sezione.
  list.addEventListener('click',e=>{
    if(!pile||!pile.contains(e.target))return;
    if(moved){moved=false;e.preventDefault();e.stopPropagation();return}
    if(!e.target.closest('.lip'))return;
    e.stopPropagation();
    if(v>(open+full)/2)closePile();else openPile()
  },true);
  // Le cifre cambiano larghezza quando il loro font è pronto.
  document.fonts?.ready.then(()=>{if(pile)sync()});
  document.fonts?.addEventListener?.('loadingdone',()=>{if(pile)sync()});
  return {sync}
})();

/* Nelle sezioni il numero grande sta sotto il titolo; scorrendo si rimpicciolisce e gli si affianca nella testata.
   Vive nella testata, così passa sopra ai contenuti: nell'elenco resta il suo posto, con il dettaglio accanto. */
const secNumber=(()=>{
  const el=$('#secNum'),n=el.firstElementChild,name=$('.ttl2');
  let place=null,dx=0,dy=0,k=.6,run=1,fits=true,frame=0;
  function draw(){
    frame=0;if(!place)return;
    const y=window.scrollY,p=Math.max(0,Math.min(1,y/run)),side=p*p;
    el.style.transform='translate('+(dx*side).toFixed(1)+'px,'+(y<0?-y:dy*p).toFixed(1)+'px) scale('+(1-(1-k)*p).toFixed(3)+')';
    el.style.opacity=fits?1:Math.max(0,1-p*2);
    place.style.setProperty('--gone',Math.max(0,1-p*2).toFixed(2))
  }
  function sync(){
    const was=place;place=$('#list>.secn');el.hidden=!place;if(!place)return;
    const text=place.dataset.n,fresh=!was||n.textContent!==text;n.textContent=text;
    el.style.transform='none';
    const bar=$('.top').getBoundingClientRect(),a=n.getBoundingClientRect(),r=document.createRange();r.selectNodeContents(name);
    const t=r.getBoundingClientRect(),end=Math.min(t.right,name.getBoundingClientRect().right);
    place.style.setProperty('--nw',a.width+'px');
    k=Math.min(1,24/a.height);dx=end+12-a.left;dy=t.top+t.height/2-a.top-a.height*k/2+1;run=Math.max(1,-dy);
    fits=end+12+a.width*k<bar.right-12;
    if(!fits)dx=0;
    draw();if(fresh&&!flowStill())n.animate([{opacity:0,transform:'translateY(8px)'},{}],{duration:260,easing:FLOW_EASE})
  }
  window.addEventListener('scroll',()=>{if(place)frame=frame||requestAnimationFrame(draw)},{passive:true});
  window.addEventListener('resize',()=>{if(place)sync()});
  document.fonts?.ready.then(()=>{if(place)sync()});
  return {sync}
})();
