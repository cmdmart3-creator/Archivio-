// Schedario: a riposo la Home mostra una riga sola di numeri grandi. Appena si scorre si stringe accanto ai nomi;
// tirandola giù, o con la maniglia, si apre la griglia con i dettagli, anche a metà di un elenco lungo.
// Ogni passaggio è una sola animazione affidata al browser: non dipende dalla velocità del gesto e resta fluida
// anche mentre la pagina scorre o carica anteprime. Solo sotto il dito che trascina si disegna a mano.
const sched=(()=>{
  const SHUT=38,NUM=.56,PAD=8,STEPS=20,still=()=>uiStill(UI),bg=$('.bg');
  // Altezze visibili della pila: shut stretta, open a riposo, full con i dettagli.
  let pile=null,drawer=null,lip=null,pane=null,skin=null,cards=[],whole=null,open=0,shut=0,full=0,th=0;
  // v e f (quanto i dettagli spingono giù i contenuti) sono i valori d'arrivo; run è l'animazione in corso.
  let pose='rest',v=0,f=0,run=null,homing=0,from=0,drag=null,moved=false;
  const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n)),ease=s=>1-(1-s)**3;
  const height=()=>pose==='full'?full:pose==='thin'?shut:open;

  // Rilegge la struttura dopo ogni disegno della Home, cambio di font o rotazione.
  function sync(){
    const p=$('#list>.dash');stop();
    if(p!==pile&&p)p.addEventListener('touchmove',hold,{passive:false});
    pile=p;drawer=p&&p.querySelector(':scope>.d-cat')&&p.nextElementSibling?.classList.contains('drawer')?p.nextElementSibling:null;
    if(!drawer){pile=null;pose='rest';f=0;drag=null;head();return}
    lip=pile.querySelector('.lip');pane=pile.querySelector('.pane');skin=pane.firstElementChild;th=$('.top').offsetHeight;whole=pile.querySelector('.d-all');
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
    const fit=(g,max)=>Math.min(max,...cards.map(g));
    const big=fit(c=>(c.w-c.sx-3)/c.nw,1),small=Math.min(big,Math.max(.3,fit(c=>(c.w-c.left-1)/c.nw,NUM)));
    for(const c of cards){
      c.big=big;c.small=small;c.dx=c.left-c.sx;c.dy=SHUT/2-c.nh*small/2-c.sy;c.drop=(1-big)*c.nh;
      c.sub.style.maxWidth=Math.max(0,c.room)+'px'
    }
    drawer.style.setProperty('--shut',shut+'px');pile.style.setProperty('--open',open+'px');pile.style.setProperty('--full',full+'px');
    if(pose!=='full')pose=slid()>10?'thin':'rest';
    skin.style.height=bg.offsetHeight+'px';inStep();
    // Qui la pila è appena disegnata: il velo c'è subito, altrimenti i contenuti si vedrebbero dietro ai numeri mentre sfuma.
    pane.style.transition='none';v=height();dress(v>open);put(v,f);void getComputedStyle(pane).opacity;pane.style.transition=''
  }
  // Quanto i contenuti sono già saliti sotto la riga. Si leggono le posizioni della disposizione, che le animazioni non toccano.
  const slid=()=>open-(drawer.offsetTop+(drawer.offsetParent||document.body).getBoundingClientRect().top-pile.getBoundingClientRect().top);

  // Aspetto di ogni pezzo quando la pila è alta h: solo trasformazioni e opacità.
  function look(h,k,tall){
    const p=clamp((open-h)/(open-shut)),x=clamp((h-open)/(full-open)),out=[];
    // il numero va di lato più in fretta di quanto sale, così non passa sopra il nome
    const u=1-(1-p)**2,side=clamp((x-.55)/.45);   // aprendo prima si scende e poi ci si sposta: i riquadri si incrociano senza toccarsi
    const move=(a,b)=>'translate('+a.toFixed(2)+'px,'+b.toFixed(2)+'px)';
    for(const c of cards){
      const z=x?c.big+(1-c.big)*x:c.big+(c.small-c.big)*u;
      out.push([c.el,{transform:move(c.fx*side,c.fy*x)}],
        [c.st,{transform:move(c.dx*u,c.dy*p+c.drop*(1-p)*(1-x))+' scale('+z.toFixed(4)+')'}],
        // finché non sono al loro posto i dettagli non devono allargare la pagina
        [c.sub,{opacity:clamp((x-.85)/.15),transform:x>.85?'none':'scale(0)'}])
    }
    if(whole)out.push([whole,{opacity:clamp((x-.45)/.55)}]);
    out.push([drawer,{transform:move(0,Math.max(0,h-open)*k)}],[lip,{transform:move(0,h)}],[pane,{transform:move(0,h-(tall?full:open))}],[skin,{transform:move(0,(tall?full:open)-h)}]);   // lo sfondo copiato non si sposta con il suo riquadro
    return out
  }
  // A riposo niente trasformazione sui contenuti: i loro elementi fissi e le ombre restano normali.
  const rest=(e,o)=>e===drawer&&o.transform==='translate(0.00px,0.00px)'?{transform:''}:o;
  function put(h,k){for(const [e,o] of look(h,k,pile.classList.contains('out')))Object.assign(e.style,rest(e,o))}
  // Classi e altezze cambiano una volta sola, prima di muoversi o ad animazione finita.
  function dress(tall){
    pile.classList.toggle('out',tall);pile.classList.toggle('full',tall);
    pile.classList.toggle('shut',pose==='thin');
    for(const c of cards)c.el.style.height=pose==='thin'?SHUT+'px':'';
    veil();
    const grip=lip.firstElementChild,up=pose==='full';
    grip.setAttribute('aria-expanded',up);grip.setAttribute('aria-label',up?'Chiudi i dettagli':'Mostra i dettagli')
  }
  // Le tinte della copia si muovono insieme a quelle della pagina.
  function inStep(){
    const tints=e=>e.getAnimations({subtree:true}).filter(a=>a.animationName==='bgDrift'),page=tints(bg);
    for(const a of tints(skin)){const b=page.find(p=>p.effect.pseudoElement===a.effect.pseudoElement);if(b)a.currentTime=b.currentTime}
  }
  // La copia dello sfondo serve solo quando i contenuti passano sotto i numeri; sfuma da sola (schedario.css) e la testata le lascia il posto.
  function veil(){
    const on=pose==='thin'||(pose==='full'||drag)&&slid()>4&&pile.getBoundingClientRect().top<=th+.5;
    if(on&&!pile.classList.contains('stuck'))inStep();
    pile.classList.toggle('stuck',on);head()
  }
  // Il velo della testata serve solo se qualcosa le passa sotto: non a inizio pagina, né quando sotto ci sono i numeri,
  // che hanno già la loro copia dello sfondo. Sempre acceso, sulle tinte si vedeva come una fascia.
  function head(){$('.top').classList.toggle('bare',window.scrollY<=4||!!pile&&pile.getBoundingClientRect().top<=th+.5)}
  // Punto raggiunto dall'animazione in corso: da lì riparte la successiva, senza salti.
  function here(){
    if(!run)return [v,f];
    const e=ease(clamp((performance.now()-run.t0)/run.ms));
    return [run.v+(v-run.v)*e,run.f+(f-run.f)*e]
  }
  function stop(){if(!run)return;clearTimeout(run.id);for(const a of run.list)a.cancel();run=null}
  function go(to,push=f){
    if(!pile?.isConnected)return;
    const [v0,f0]=here();stop();pose=to;v=height();f=push;
    const tall=Math.max(v0,v)>open+.5;dress(tall);put(v,f);
    const done=()=>{if(pile?.isConnected){dress(v>open);put(v,f)}stop()};
    if(still()||Math.abs(v-v0)<.5&&!f0===!f){done();return}
    const ms=Math.abs(v-v0)>open-shut+1?360:280,tracks=[];
    for(let i=0;i<=STEPS;i++){
      const e=ease(i/STEPS);
      look(v0+(v-v0)*e,f0+(f-f0)*e,tall).forEach(([el,o],n)=>{(tracks[n]=tracks[n]||{el,frames:[]}).frames.push(o)})
    }
    const list=tracks.filter(({frames})=>frames.some(o=>o.transform!==frames[0].transform||o.opacity!==frames[0].opacity)).map(({el,frames})=>el.animate(frames,{duration:ms,fill:'both'}));   // 'both': nessun fotogramma scoperto prima dell'avvio o prima di done
    run={v:v0,f:f0,t0:performance.now(),ms,list,id:setTimeout(done,ms)}
  }
  const closePile=()=>go(slid()>10?'thin':'rest');
  function openPile(){
    // Vicino all'inizio la pagina torna anche su; più in basso la griglia si apre sopra l'elenco, che resta dov'è.
    const near=slid()<60;from=window.scrollY;
    if(near&&slid()>1){homing=performance.now();window.scrollTo({top:window.scrollY-slid(),behavior:still()?'auto':'smooth'})}
    go('full',near?1:0)
  }
  function scrolled(){
    if(!pile?.isConnected||drag&&moved)return;
    const d=slid();
    if(homing){from=window.scrollY;if(d<1||performance.now()-homing>1200)homing=0;veil();return}
    if(pose==='full'){if(Math.abs(window.scrollY-from)>8)closePile();else veil()}
    // Due soglie diverse: fermandosi sul confine la riga non va avanti e indietro.
    else if(pose==='rest'?d>10:d<4)go(d>10?'thin':'rest')
  }
  // Le tinte animate dello sfondo si fermano mentre si scorre, nella pagina e nella copia.
  let calm=0;const calmBg=on=>{bg.classList.toggle('hold',on);skin?.classList.toggle('hold',on)};
  window.addEventListener('scroll',()=>{
    calmBg(true);clearTimeout(calm);calm=setTimeout(()=>{calmBg(false);if(pile)inStep()},250);
    if(pile)scrolled();head()
  },{passive:true});
  window.addEventListener('resize',()=>{if(pile)sync()});
  window.addEventListener('touchstart',()=>{homing=0},{passive:true});
  const list=$('#list');
  // Il dito che apre o chiude i dettagli non deve anche scorrere la pagina.
  function hold(e){if(drag&&(moved||drag.free)&&e.cancelable)e.preventDefault()}
  list.addEventListener('pointerdown',e=>{
    // Un secondo dito non interrompe il trascinamento in corso.
    if(!e.isPrimary)return;
    moved=false;if(!pile||e.button||!pile.contains(e.target))return;
    // A riposo si trascina solo verso il basso e solo dall'inizio della pagina: il resto è normale scorrimento.
    const quiet=pose==='rest';if(quiet&&window.scrollY>0&&!e.target.closest('.lip'))return;
    homing=0;drag={id:e.pointerId,y:e.clientY,quiet,free:!quiet,top:window.scrollY,pose}
  });
  window.addEventListener('pointermove',e=>{
    if(!drag||e.pointerId!==drag.id)return;
    const d=e.clientY-drag.y;
    if(!moved){
      if(drag.quiet&&d<-2){drag=null;return}
      if(Math.abs(d)<=(drag.quiet?3:6))return;
      moved=true;[drag.v,drag.f]=here();stop();if(drag.quiet)drag.f=1;pile.classList.add('out','full');veil()
    }
    v=clamp(drag.v+d,Math.min(drag.v,pose==='full'?slid()>10?shut:open:drag.v),full);f=drag.f;put(v,f);
    if(drag.pose==='thin'&&d<0)window.scrollTo(0,drag.top-d)   // verso l'alto continua a scorrere la pagina
  });
  for(const n of ['pointerup','pointercancel'])window.addEventListener(n,e=>{
    if(!drag||e.pointerId!==drag.id)return;
    const was=drag;drag=null;if(!pile||!moved)return;from=window.scrollY;
    if(was.pose==='full'?v>full-(full-open)*.2:v-was.v>(full-was.v)*.2)openPile();else closePile()
  });
  // Dopo un trascinamento il dito che si alza non deve aprire una sezione.
  list.addEventListener('click',e=>{
    if(!pile||!pile.contains(e.target))return;
    if(moved){moved=false;e.preventDefault();e.stopPropagation();return}
    if(!e.target.closest('.lip'))return;
    e.stopPropagation();
    pose==='full'?closePile():openPile()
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
  let place=null,view='',dx=0,dy=0,k=.6,run=1,fits=true,frame=0;
  function draw(){
    frame=0;if(!place)return;
    const y=window.scrollY,p=Math.max(0,Math.min(1,y/run)),side=p*p;
    el.style.transform='translate('+(dx*side).toFixed(1)+'px,'+(y<0?-y:dy*p).toFixed(1)+'px) scale('+(1-(1-k)*p).toFixed(3)+')';
    el.style.opacity=fits?1:Math.max(0,1-p*2);
    place.style.setProperty('--gone',Math.max(0,1-p*2).toFixed(2))
  }
  function sync(){
    const was=place;place=$('#list>.secn');el.hidden=!place;if(!place)return;
    // Nella stessa sezione girano le cifre cambiate (ui/accents.js); entrando in un'altra il numero compare intero.
    const text=place.dataset.n,old=n.textContent,fresh=!was||view!==filter;view=filter;n.textContent=text;
    el.style.transform='none';if(fresh)ROLLS.get('sec')?.end();rollDigits(n,'sec',fresh?text:old);
    const bar=$('.top').getBoundingClientRect(),a=n.getBoundingClientRect(),r=document.createRange();r.selectNodeContents(name);
    const t=r.getBoundingClientRect(),end=Math.min(t.right,name.getBoundingClientRect().right);
    place.style.setProperty('--nw',a.width+'px');
    k=Math.min(1,24/a.height);dx=end+12-a.left;dy=t.top+t.height/2-a.top-a.height*k/2+1;run=Math.max(1,-dy);
    fits=end+12+a.width*k<($('#bFolder').offsetWidth?$('#bFolder').getBoundingClientRect().left:bar.right)-12;
    if(!fits)dx=0;
    draw();if(fresh&&!flowStill())n.animate([{opacity:0,transform:'translateY(8px)'},{}],{duration:260,easing:FLOW_EASE})
  }
  window.addEventListener('scroll',()=>{if(place)frame=frame||requestAnimationFrame(draw)},{passive:true});
  window.addEventListener('resize',()=>{if(place)sync()});
  document.fonts?.ready.then(()=>{if(place)sync()});
  return {sync}
})();
