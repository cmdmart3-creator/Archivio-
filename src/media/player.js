/* ---------- lettore audio e video ----------
   Comandi dell'app al posto di quelli del browser. L'elemento <audio> o <video> resta quello nativo:
   mediaPlayer(m) crea solo i comandi, che si fermano da soli quando l'elemento lascia la pagina. */
const MP_RATES=[1,1.25,1.5,2],MP_IDLE=2800;
// La decodifica tiene in memoria tutto l'audio: oltre questi limiti resta la barra semplice.
const WAVE_MAX=12e6,WAVE_SECONDS=360;
const mpTime=s=>{s=Math.max(0,Math.floor(s||0));const h=Math.floor(s/3600),m=Math.floor(s/60)%60;return(h?h+':'+String(m).padStart(2,'0'):m)+':'+String(s%60).padStart(2,'0')};
// Su iPhone i video si guardano nel lettore di sistema: nel visore resta solo il pulsante che lo apre.
const mpSystem=m=>m.tagName==='VIDEO'&&/iPhone|iPod/.test(navigator.userAgent)&&!!m.webkitEnterFullscreen;
let mpNow=null;   // lettore aperto nel visore
/* L'icona nuova entra mentre la vecchia sfuma nello stesso punto. Un tocco a metà scambio riparte da dove si trova l'icona. */
function swapIcon(b,name,size){
  if(b.dataset.icon===name)return;
  const old=b.dataset.icon&&b.lastElementChild,now=old&&getComputedStyle(old),from=old&&{opacity:now.opacity,scale:now.scale==='none'?1:now.scale};
  if(old)old.getAnimations().forEach(a=>a.cancel());   // prima di staccarla: dopo non le elenca più
  b.dataset.icon=name;b.innerHTML=ico(name,size);
  if(!old||flowStill()||!b.offsetWidth)return;
  const go=(e,frames,fill)=>e.animate(frames,{duration:220,easing:FLOW_EASE,fill}),seen={opacity:1,scale:1},away={opacity:0,scale:.5};
  go(b.firstChild,[away,seen],'none');b.prepend(old);
  go(old,[from,away],'forwards').finished.catch(()=>{}).then(()=>old.remove())
}
function mediaPlayer(m,{blob=null,compact=false,rescue=null}={}){
  const video=m.tagName==='VIDEO',system=mpSystem(m);
  const btn=(k,cls,label,icon)=>'<button type="button" class="'+cls+'" data-mp="'+k+'" aria-label="'+label+'">'+(icon||'')+'</button>';
  const play=btn('play','mp-play','Riproduci'),back=btn('back','mp-skip','Indietro di 10 secondi',ico('back10',30)),fwd=btn('fwd','mp-skip','Avanti di 10 secondi',ico('fwd10',30));
  const rate=btn('rate','mp-sm','Velocità 1×','1×'),mute=btn('mute','mp-sm','Disattiva audio');
  const line='<div class="mp-s" role="slider" tabindex="0" aria-label="Posizione" aria-valuemin="0" aria-valuemax="0" aria-valuenow="0"><i></i></div>';
  const el=document.createElement('div');
  el.className='mpc '+(compact?'mp-mini':video?'mp-video':'mp-audio');
  el.innerHTML=compact?play+line+'<span class="mp-t"></span>'
    :video?'<div class="mp-mid">'+back+play+fwd+'</div><div class="mp-bar">'+line+'<div class="mp-line"><span class="mp-times"><span class="mp-t"></span> / <span class="mp-d"></span></span>'+rate+mute+btn('full','mp-sm','Schermo intero',ico('full'))+'</div></div>'
    :'<div class="mp-t mp-big"></div><div class="mp-of">di <span class="mp-d"></span></div>'+line+'<div class="mp-ctl">'+rate+back+play+fwd+mute+'</div>';
  const q=s=>el.querySelector(s),slider=q('.mp-s'),t=q('.mp-t'),d=q('.mp-d'),pb=q('[data-mp=play]'),mb=q('[data-mp=mute]');
  let drag=null,want=null,raf=0,probing=false,shown='';
  const total=()=>Number.isFinite(m.duration)?m.duration:0;
  const at=()=>probing?0:drag??want??m.currentTime;
  function draw(){
    const all=total(),now=at(),text=mpTime(now);
    slider.style.setProperty('--mp',(all?Math.min(100,now/all*100):0)+'%');
    if(shown===text+all)return;shown=text+all;
    // Nel tempo grande i due punti sono disegnati: nel carattere a puntini si leggono male. Ogni cifra ha la sua cella: in Pixel hanno larghezze diverse.
    if(t.classList.contains('mp-big'))t.innerHTML=text.replace(/\d/g,'<b>$&</b>').replaceAll(':','<i>:</i>');else t.textContent=text;
    if(d)d.textContent=mpTime(all);
    slider.setAttribute('aria-valuemax',Math.floor(all));slider.setAttribute('aria-valuenow',Math.floor(now));slider.setAttribute('aria-valuetext',text+' di '+mpTime(all))
  }
  function state(){
    swapIcon(pb,m.paused?'play':'pause',compact?22:34);pb.setAttribute('aria-label',m.paused?'Riproduci':'Pausa');
    if(mb){mb.innerHTML=ico(m.muted?'muted':'sound');mb.setAttribute('aria-label',m.muted?'Riattiva audio':'Disattiva audio')}
    if(el.parentElement)airOn(el.parentElement,!video&&!compact&&!m.paused);
    draw()
  }
  function loop(){raf=0;if(!m.isConnected){m.pause();return}draw();if(!m.paused)raf=requestAnimationFrame(loop)}
  // Un solo spostamento alla volta: durante il trascinamento vale l'ultima posizione chiesta.
  function seek(s){
    if(!total())return;
    s=Math.max(0,Math.min(total(),s));
    if(m.seeking)want=s;else{want=null;m.currentTime=s}
    draw()
  }
  const toggle=()=>{
    if(!m.paused){m.pause();return}
    if(system){cover?.remove();if(m.readyState)enter();else m.addEventListener('loadedmetadata',enter,{once:true})}
    m.play().catch(()=>{})
  };
  /* Uscendo dal lettore di sistema Safari può lasciare i propri comandi sul video nella pagina: cambiare l'attributo
     glieli fa ricalcolare e il fotogramma corrente, disegnato sopra, li copre comunque. */
  let cover=null;
  const enter=()=>{try{m.webkitEnterFullscreen()}catch(e){}};
  const pip=()=>m.webkitPresentationMode==='picture-in-picture';
  function leave(){
    if(!m.isConnected||pip()||m.webkitDisplayingFullscreen)return;
    m.controls=true;m.controls=false;m.pause();cover?.remove();
    try{
      const c=document.createElement('canvas'),k=Math.min(1,1600/Math.max(m.videoWidth,m.videoHeight));
      c.width=Math.round(m.videoWidth*k);c.height=Math.round(m.videoHeight*k);c.className='mp-still';c.setAttribute('aria-hidden','true');
      c.getContext('2d').drawImage(m,0,0,c.width,c.height);m.after(c);cover=c
    }catch(e){}
  }
  // La modalità Picture in Picture può essere dichiarata poco dopo la chiusura.
  if(system)for(const type of ['webkitendfullscreen','webkitpresentationmodechanged'])m.addEventListener(type,()=>setTimeout(leave,300));
  // I comandi del video si nascondono durante la riproduzione, ma non mentre li si usa.
  let idle=0;
  function wake(){
    clearTimeout(idle);
    if(video&&!system&&!m.paused)idle=setTimeout(()=>{
      if(m.paused||!m.isConnected||vw.hidden)return;
      if(drag!==null||vMenuCtl.isOpen||!vName.hidden||vw.querySelector(':focus-visible'))return wake();
      vw.classList.add('bare')
    },MP_IDLE)
  }
  function full(){
    // A schermo intero servono i comandi del browser.
    if(m.requestFullscreen)m.requestFullscreen().catch(()=>toast('Schermo intero non disponibile'));
    else try{m.webkitEnterFullscreen()}catch(e){toast('Avvia il video, poi riprova')}
  }
  if(!system)m.addEventListener('fullscreenchange',()=>{m.controls=document.fullscreenElement===m});
  m.addEventListener('play',()=>{state();if(!raf)loop();wake()});
  m.addEventListener('pause',()=>{state();if(video&&m.isConnected)vw.classList.remove('bare');wake()});
  m.addEventListener('volumechange',state);
  m.addEventListener('timeupdate',draw);
  m.addEventListener('seeked',()=>{if(want!==null){const s=want;want=null;seek(s)}draw()});
  // Le registrazioni WebM non dichiarano la durata: il browser la trova andando in fondo.
  m.addEventListener('loadedmetadata',()=>{if(m.duration===Infinity){probing=true;m.currentTime=1e101}else wave();draw()});
  m.addEventListener('durationchange',()=>{if(probing&&total()){probing=false;m.currentTime=0;wave()}draw()});
  let ready=false,again=false;m.addEventListener('loadeddata',()=>{ready=true});
  m.addEventListener('error',()=>{
    if(!m.isConnected||!m.getAttribute('src'))return;
    if(rescue&&!ready)return rescue();
    // Si vedeva: non è il formato. Si riprova una volta dallo stesso punto, per esempio dopo che iOS ha liberato la memoria.
    if(ready&&!again){again=true;const t=m.currentTime;m.addEventListener('loadedmetadata',()=>{m.currentTime=t},{once:true});m.load();return}
    const p=document.createElement('div');p.className='docph';p.textContent=compact?'Riproduzione non disponibile.':ready?'La riproduzione si è interrotta: il file può essere danneggiato.':'Questo dispositivo non riproduce il formato del file. Usa Condividi per aprirlo con un’altra app.';
    el.replaceWith(p)
  });
  el.addEventListener('click',e=>{
    const k=e.target.closest('[data-mp]')?.dataset.mp;
    if(k==='play')toggle();
    else if(k==='back')seek(at()-10);
    else if(k==='fwd')seek(at()+10);
    else if(k==='mute')m.muted=!m.muted;
    else if(k==='full')full();
    else if(k==='rate'){
      const r=MP_RATES[(MP_RATES.indexOf(m.playbackRate)+1)%MP_RATES.length],b=q('[data-mp=rate]');
      m.playbackRate=r;b.textContent=dec(r)+'×';b.setAttribute('aria-label','Velocità '+b.textContent)
    }
  });
  const move=e=>{const r=slider.getBoundingClientRect();drag=Math.max(0,Math.min(1,(e.clientX-r.left)/Math.max(1,r.width)))*total();seek(drag)};
  const drop=()=>{if(drag===null)return;drag=null;slider.classList.remove('on');draw();wake()};
  slider.addEventListener('pointerdown',e=>{if(e.button||!total())return;try{slider.setPointerCapture(e.pointerId)}catch(_){}slider.classList.add('on');move(e)});
  slider.addEventListener('pointermove',e=>{if(drag!==null)move(e)});
  for(const type of ['pointerup','pointercancel','lostpointercapture'])slider.addEventListener(type,drop);
  slider.addEventListener('keydown',e=>{
    const s={ArrowLeft:at()-5,ArrowDown:at()-5,ArrowRight:at()+5,ArrowUp:at()+5,Home:0,End:total()}[e.key];
    if(s===undefined)return;
    e.preventDefault();e.stopPropagation();seek(s)
  });
  /* Forma d'onda vera, usata come maschera della barra. */
  async function wave(){
    if(video||!blob||blob.size>WAVE_MAX||!total()||total()>WAVE_SECONDS)return;
    try{
      const Ctx=window.OfflineAudioContext||window.webkitOfflineAudioContext,data=await blob.arrayBuffer();
      if(!m.isConnected)return;
      const sound=(await new Ctx(1,1,8000).decodeAudioData(data)).getChannelData(0);
      if(!m.isConnected)return;
      slider.classList.add('wave');
      const w=slider.clientWidth,h=slider.clientHeight,n=Math.floor(w/6),step=sound.length/n,peaks=[];
      if(!n)throw Error('larghezza');
      for(let i=0;i<n;i++){let top=0;for(let j=Math.floor(i*step),end=(i+1)*step;j<end;j++)top=Math.max(top,Math.abs(sound[j]||0));peaks.push(top)}
      const max=peaks.reduce((a,b)=>Math.max(a,b),.01);
      const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'" preserveAspectRatio="none">'+peaks.map((p,i)=>{const k=Math.max(3.5,p/max*h);return '<rect x="'+(i*6+1)+'" y="'+((h-k)/2).toFixed(1)+'" width="3.5" height="'+k.toFixed(1)+'" rx="1.75"/>'}).join('')+'</svg>';
      slider.style.setProperty('--wave','url("data:image/svg+xml,'+encodeURIComponent(svg)+'")')
    }catch(e){slider.classList.remove('wave')}
  }
  m.controls=false;m.preload='metadata';state();
  return{el,m,video,system,toggle,wake,state}
}
/* Nel visore: il video riempie lo schermo, l'audio ha tempo grande, onda e bagliore. */
function viewerMedia(m,blob,rescue=null){
  const p=mpNow=mediaPlayer(m,{blob,rescue});
  vb.classList.add('vid',p.video?'mp-v':'mp-a');vb.classList.toggle('mp-sys',p.system);vw.classList.remove('bare');
  if(!p.video){const glow=document.createElement('i');glow.className='air';glow.setAttribute('aria-hidden','true');vb.append(glow)}
  m.src=vURL;vb.append(m,p.el);p.state()
}
const mpOpen=()=>!vw.hidden&&!vw._ct&&mpNow?.m.isConnected?mpNow:null;
vw.addEventListener('pointerup',()=>mpOpen()?.wake());
vw.addEventListener('pointermove',e=>{const p=e.pointerType==='mouse'&&mpOpen();if(p?.video&&!p.m.paused){vw.classList.remove('bare');p.wake()}});
document.addEventListener('keydown',e=>{
  const p=e.key===' '&&!e.defaultPrevented&&mpOpen();
  if(!p||document.querySelector('dialog[open],.dlg:not([hidden])')||e.target.closest?.('button,input,textarea,select,audio,video'))return;
  e.preventDefault();p.toggle()
});
$('#vFavM').addEventListener('click',()=>$('#vFav').click());
$('#vShareM').addEventListener('click',()=>$('#vShare').click());
