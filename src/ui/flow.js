/* ---------- continuità dei movimenti ---------- */
const flowStill=()=>document.documentElement.classList.contains('rm');
const FLOW_EASE='cubic-bezier(.2,.8,.2,1)';

/* Foto → visore: la foto cresce dalla miniatura toccata e, chiudendo, torna alla sua. */
let vTap=null,vHole=null,vFrom='.tile';
const vPic=()=>{const im=vb.classList.contains('pic')&&vb.querySelector('img');return im&&im.naturalWidth?im:null};
// Rettangolo occupato davvero dalla foto, senza le fasce attorno.
function picRect(im){
  const b=im.getBoundingClientRect(),k=Math.min(b.width/im.naturalWidth,b.height/im.naturalHeight),w=im.naturalWidth*k,h=im.naturalHeight*k;
  return{w,h,x:b.left+b.width/2,y:b.top+b.height/2,bw:b.width,bh:b.height}
}
const thumbBox=el=>el&&(el.querySelector('.fth')||el);
function thumbOf(id){
  if(!id)return null;
  const all=[...document.querySelectorAll('#list .tile[data-id="'+CSS.escape(id)+'"],#list .fcard[data-id="'+CSS.escape(id)+'"]')];
  // La stessa foto può stare in Riprendi e in Media recenti: si torna nella fila da cui è partita.
  for(const el of all.sort((a,b)=>b.matches(vFrom)-a.matches(vFrom))){
    const r=thumbBox(el).getBoundingClientRect();
    if(r.width&&r.bottom>80&&r.top<innerHeight-60&&r.right>0&&r.left<innerWidth)return thumbBox(el)
  }
  return null
}
function hole(el){if(vHole)vHole.style.visibility='';vHole=el;if(el)el.style.visibility='hidden'}
function thumbFrame(thumb,p){
  const a=thumb.getBoundingClientRect(),s=Math.max(a.width/p.w,a.height/p.h);
  return{transform:'translate('+(a.left+a.width/2-p.x)+'px,'+(a.top+a.height/2-p.y)+'px) scale('+s+')',
    clipPath:'inset('+Math.max(0,(p.bh-a.height/s)/2)+'px '+Math.max(0,(p.bw-a.width/s)/2)+'px round '+(thumb.matches('.fth,.pstrip .tile')?parseFloat(getComputedStyle(thumb).borderTopLeftRadius)/s:0)+'px)'}
}
const PIC_FULL={transform:'none',clipPath:'inset(0px 0px round 0px)'};
function viewerGrow(thumb){
  const im=vPic();if(!im||!thumb.isConnected)return;
  vw.classList.add('morph');hole(thumb);
  vw.animate([{backgroundColor:'rgba(0,0,0,0)'},{backgroundColor:'#000'}],{duration:240,easing:'ease-out'});
  im.animate([thumbFrame(thumb,picRect(im)),PIC_FULL],{duration:320,easing:FLOW_EASE}).finished.catch(()=>{}).then(()=>{if(vHole===thumb)hole(null)})
}
// Miniatura a cui tornare, se la foto è visibile e senza zoom.
const viewerHome=()=>!flowStill()&&!vw.hidden&&!vw.style.transform&&Z.s<=1.01&&vPic()?thumbOf(vId):null;
function viewerShrink(thumb){
  const im=vPic(),seen=picRect(im),bg=vw.style.backgroundColor||'#000';
  setT(vb,'',0);const p=picRect(im);
  vw.classList.add('morph');hole(thumb);
  vw.animate([{backgroundColor:bg},{backgroundColor:'rgba(0,0,0,0)'}],{duration:240,easing:'ease-out',fill:'forwards'});
  im.animate([{...PIC_FULL,transform:'translate('+(seen.x-p.x)+'px,'+(seen.y-p.y)+'px) scale('+seen.w/p.w+')'},thumbFrame(thumb,p)],{duration:280,easing:FLOW_EASE,fill:'forwards'});
  return 280
}
function viewerFlowEnd(){hole(null);vw.classList.remove('morph');vw.getAnimations().forEach(a=>a.cancel())}

/* Cerca: la capsula in basso sale fino al campo e, chiudendo, torna giù.
   Si muove una copia: il campo vero resta fermo, così Safari non sposta la pagina quando apre la tastiera. */
let pillGhost=null;
function pillFly(open){
  const el=$('#search'),pill=$('#bSearch');
  if(pillGhost){pillGhost.remove();pillGhost=null;pill.style.visibility=''}
  const a=pill.getBoundingClientRect(),can=!flowStill()&&a.width>0&&!$('#search .ss').style.transform;
  el.classList.toggle('fly',can);if(!can)return;
  const b=$('#sq').getBoundingClientRect(),g=pillGhost=document.createElement('div');
  g.className='pillfly';g.setAttribute('aria-hidden','true');g.innerHTML=pill.innerHTML;
  const box=(r,o)=>({left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',opacity:o});
  document.body.append(g);pill.style.visibility='hidden';
  const end=()=>{if(pillGhost!==g)return;g.remove();pillGhost=null;pill.style.visibility=''};
  g.animate(open?[box(a,1),{...box(b,1),offset:.8},box(b,0)]:[box(b,0),{...box(b,1),offset:.15},box(a,1)],{duration:open?340:290,easing:FLOW_EASE,fill:'both'}).finished.then(end,end)
}

/* Elenchi che cambiano: chi resta scivola dal posto vecchio al nuovo, chi esce sfuma, chi entra compare.
   Ogni disegno ricrea gli elementi, quindi si riconoscono dal tipo e dall'id. Si muove solo ciò che è in vista,
   e solo con spostamento e opacità: la pagina non viene ricalcolata durante il movimento. */
const SPOT='.swr,.tile,.fcard,.ach,.mh,.hh',BORN=new Map(),ENTER=500;
const spotKey=el=>{
  const d=el.dataset,id=d.sw||d.id||d.note||el.querySelector('[data-aid]')?.dataset.aid;
  return id?el.classList[0]+' '+id:el.matches('.mh,.hh')?'h '+(el.querySelector('h2')||el).textContent:''
};
const born=el=>BORN.set(spotKey(el),performance.now());
const inView=r=>r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth;
// Misura solo gli elementi entro uno schermo da quello visibile: sono in ordine dall'alto, il primo si trova per bisezione.
// Degli altri basta sapere se stanno sopra (-1) o sotto (1): con centinaia di righe misurarle tutte si sentirebbe.
function nearby(box){
  const els=[...box.querySelectorAll(SPOT)],rect=e=>e.getBoundingClientRect(),H=innerHeight;let a=0,b=els.length;
  while(a<b){const m=a+b>>1;if(rect(els[m]).bottom<-H)a=m+1;else b=m}
  let off=false;
  return els.map((el,n)=>{if(n<a)return[el,-1];if(!off){const r=rect(el);if(r.top<=2*H)return[el,r];off=true}return[el,1]})
}
function spots(box){
  const at=new Map(),go=!flowStill();
  for(const [el,r] of go?nearby(box):[...box.querySelectorAll(SPOT)].map(el=>[el,1])){const k=spotKey(el);if(k&&!at.has(k))at.set(k,{el,r,in:el.parentElement.className})}
  return at
}
function glideFrom(box,old,move=true){
  const now=performance.now(),go=move&&!flowStill(),H=innerHeight,seen=new Set(),known=[],slide=[],show=[];
  // Una riga appena ricreata vale l'altezza standard finché non si disegna (content-visibility): con i nomi su due righe
  // le misure sarebbero sbagliate e l'elenco farebbe un salto. Si parte dall'altezza che aveva.
  if(go)for(const el of box.querySelectorAll('.group>.swr')){const r=old.get(spotKey(el))?.r;if(r?.height)el.style.containIntrinsicHeight='auto '+r.height+'px'}
  // Prima tutte le letture, poi tutte le scritture: un solo calcolo della pagina.
  for(const [el,b] of go?nearby(box):[...box.querySelectorAll(SPOT)].map(el=>[el,1])){
    const k=spotKey(el);if(!k||seen.has(k))continue;
    const was=old.get(k),a=was?.r;
    if(!was)BORN.set(k,now);else if(NEW.size)known.push([el,k]);
    // Arrivato lontano da qui: per chi guarda è uscito, quindi sfuma al suo posto.
    if(go&&typeof b==='number'&&typeof a==='object')continue;
    seen.add(k);
    if(!go||typeof b==='number')continue;
    if(!was){if(inView(b)&&!el.matches('.pop,.rin'))show.push(el);continue}
    if(typeof a==='number'){if(inView(b))slide.push([el,0,a*H]);continue}
    // Una foto scelta è più piccola ma sta nello stesso posto: contano i centri.
    const c=el.matches('.tile')?.5:0,dx=a.left-b.left+(a.width-b.width)*c,dy=a.top-b.top+(a.height-b.height)*c;
    if(a.width&&Math.hypot(dx,dy)>=1&&(inView(a)||inView(b)))slide.push([el,dx,Math.max(-H,Math.min(H,dy))])
  }
  const gone=go&&box.id==='list'?[...old].filter(([k,o])=>typeof o.r==='object'&&!seen.has(k)&&inView(o.r)&&!o.el.matches('.poof,.poofh,.gone')):[],home=gone.length&&box.getBoundingClientRect();
  // Un nuovo disegno durante l'ingresso lo prosegue; a ingresso finito non lo ripete.
  for(const [el,k] of known){
    const e=el.matches('.pop,.rin')?el:null;
    if(e){const age=now-(BORN.get(k)??-ENTER);if(age<ENTER)e.style.animationDelay=-age+'ms';else e.classList.remove('pop','rin')}
  }
  // «translate» è separata da «transform», che serve già allo swipe e al tocco.
  // Safari aggancia lo scorrimento di una fila anche a una scheda che si sta spostando, e la insegue: durante il movimento niente aggancio.
  const strips=new Set(slide.map(([el])=>el.closest('.favs,.pstrip')).filter(Boolean));
  for(const s of strips)s.style.scrollSnapType='none';
  if(strips.size)setTimeout(()=>{for(const s of strips)s.style.scrollSnapType=''},320);
  for(const [el,dx,dy] of slide)el.animate([{translate:dx+'px '+dy+'px'},{translate:'0px 0px'}],{duration:280,easing:FLOW_EASE});
  for(const el of show)el.animate([{opacity:0},{}],{duration:220,easing:'ease-out'});
  // Una riga uscita con lo swipe si richiude dal basso, al passo delle righe che salgono; il resto sfuma insieme.
  for(const away of [false,true]){
    const list=gone.filter(([,o])=>o.el.matches('.away')===away);if(!list.length)continue;
    const layer=document.createElement('div');layer.className='leaving';layer.inert=true;layer.setAttribute('aria-hidden','true');
    for(const [,{el,r,in:cls}] of list){
      const w=document.createElement('div');w.className=cls;w.append(el);layer.append(w);
      for(const e of [el,...el.querySelectorAll('[data-id],[data-note],[data-sw]')])for(const d of ['id','note','sw'])delete e.dataset[d];
      Object.assign(el.style,{position:'absolute',margin:0,left:r.left-home.left+'px',top:r.top-home.top+'px',width:r.width+'px',height:r.height+'px'})
    }
    box.append(layer);
    const ends=away?list.map(([,{el}])=>el.animate([{clipPath:'inset(0 0 0 0 round 18px)'},{clipPath:'inset(0 0 100% 0 round 18px)'}],{duration:280,easing:FLOW_EASE,fill:'forwards'}))
      :[layer.animate([{},{opacity:0}],{duration:160,easing:'ease-in',fill:'forwards'})];
    Promise.allSettled(ends.map(a=>a.finished)).then(()=>layer.remove())
  }
}

/* Righe che cambiano posto senza essere ricreate: scivolano da dove si vedono, anche a metà di un altro movimento.
   scale: ingrandimento della Dimensione testo, che vale per gli spostamenti ma non per le misure. */
function glideRows(rows,move,scale=1){
  const top=e=>e.getBoundingClientRect().top,from=rows.map(top);move();if(flowStill())return;
  rows.map((e,n)=>(from[n]-top(e))/scale).forEach((dy,n)=>{if(Math.abs(dy)>=1)rows[n].animate([{translate:'0px '+dy+'px'},{translate:'0px 0px'}],{duration:220,easing:FLOW_EASE})})
}

/* Indietro con lo swipe: la schermata lasciata finisce di uscire sopra quella che entra, senza un vuoto in mezzo.
   Gli elementi già disegnati passano in un livello fermo sullo schermo, da x e opacità o in cui li ha lasciati il dito. */
function swipeOut(l,go,x,o){
  if(flowStill()){go();return}
  l.querySelectorAll(':scope>:is(.swipeout,.leaving)').forEach(e=>e.remove());
  const near=nearby(l),box=l.getBoundingClientRect(),mark=near.find(([,r])=>typeof r==='object'&&inView(r))?.[0]||l.firstElementChild,y=mark?.getBoundingClientRect().top;
  const layer=document.createElement('div'),page=document.createElement('div');
  layer.className='swipeout';layer.inert=true;layer.setAttribute('aria-hidden','true');layer.append(page);
  Object.assign(page.style,{left:box.left+'px',top:box.top+'px',width:box.width+'px',padding:getComputedStyle(l).padding});
  // Le righe lontane dallo schermo non servono: senza, il livello resta leggero anche con elenchi lunghi.
  for(const [el,r] of near)if(typeof r==='number'&&el.matches('.swr'))el.remove();
  page.append(...l.childNodes);
  for(const e of page.querySelectorAll('[data-id],[data-note],[data-sw]'))for(const d of ['id','note','sw'])delete e.dataset[d];
  go();l.append(layer);
  if(mark)page.style.top=box.top+y-mark.getBoundingClientRect().top+'px';
  layer.animate([{transform:'translate3d('+x+'px,0,0)',opacity:o},{opacity:0,offset:.7},{transform:'translate3d('+innerWidth+'px,0,0)',opacity:0}],{duration:200,easing:'ease-out',fill:'both'}).finished.catch(()=>{}).then(()=>layer.remove())
}

/* File appena aggiunti: dall'avviso si va dove stanno e una patina li segnala per un paio di secondi. */
const FRESH_MS=2400;let FRESH=null;
function freshMark(){
  if(!FRESH)return;
  const age=performance.now()-FRESH.at;if(age>=FRESH_MS){FRESH=null;return}
  for(const el of document.querySelectorAll('#list :is(.swr[data-sw],.tile[data-id])')){
    if(!FRESH.ids.has(el.dataset.sw||el.dataset.id)||el.querySelector('.fresh'))continue;
    const veil=document.createElement('i');veil.className='fresh';veil.setAttribute('aria-hidden','true');
    veil.style.animationDelay=-age+'ms';el.append(veil)   // un nuovo disegno prosegue la patina, non la ripete
  }
}
function showAdded(ids,from){
  const list=ids.map(id=>items.get(id)).filter(i=>i&&live(i)&&!i.archived);
  if(!list.length){toast('Questi file non sono più qui');return}
  FRESH=null;document.querySelectorAll('#list .fresh').forEach(e=>e.remove());   // solo gli ultimi arrivati
  if(SEL.on)endSel();
  const shown=()=>{const on=new Set([...document.querySelectorAll('#list :is(.swr[data-sw],.tile[data-id])')].map(e=>e.dataset.sw||e.dataset.id));return list.every(i=>on.has(i.id))};
  // Se la sezione aperta li mostra tutti si resta lì; altrimenti la cartella in cui sono entrati o la sezione del loro tipo.
  if(ARCH||TRASH||filter==='all'||!shown()){
    const fid=from.startsWith('f:')&&list.every(i=>inFolder(i,from.slice(2))),
      to=fid?from:list.every(isMedia)?'media':list.every(isFile)?'file':'every';
    ARCH=TRASH=false;if(filter===to)render();else goView(to)
  }
  const want=new Set(list.map(i=>i.id)),first=[...document.querySelectorAll('#list :is(.swr[data-sw],.tile[data-id])')].find(e=>want.has(e.dataset.sw||e.dataset.id));
  if(first){const b=first.getBoundingClientRect();if(b.top<90||b.bottom>innerHeight-120)window.scrollTo(0,Math.max(0,b.top+window.scrollY-innerHeight*.3))}
  const mine=FRESH={ids:want,at:performance.now()};freshMark();
  setTimeout(()=>{if(FRESH===mine){FRESH=null;document.querySelectorAll('#list .fresh').forEach(e=>e.remove())}},FRESH_MS)
}

/* Schede e scelte: il velo della voce attiva scivola su quella nuova. */
const PICKS='.seg,.sortbar',PICKED=':is(.on,[aria-checked=true],[aria-pressed=true])';
document.addEventListener('click',e=>{
  const box=e.target.closest(PICKS),from=box?.querySelector(PICKED);if(!from||flowStill())return;
  const a=from.getBoundingClientRect(),value=from.textContent;
  // Dopo la risposta al tocco (l'elenco può aver ridisegnato la barra) ma prima del disegno: la voce nuova non si accende in anticipo.
  requestAnimationFrame(()=>{
    const bar=box.isConnected?box:box.matches('.sortbar')&&$('#list .sortbar'),to=bar&&bar.querySelector(PICKED);
    if(!to||to===from||!to.offsetWidth||to.textContent===value)return;
    const o=bar.getBoundingClientRect(),b=to.getBoundingClientRect();
    if(Math.hypot(a.left-b.left,a.top-b.top)<1)return;   // stessa voce, ordine invertito: cambia solo la freccia
    const css=getComputedStyle(to),veil=document.createElement('i');
    bar.querySelector('.pickveil')?.remove();
    veil.className='pickveil';veil.setAttribute('aria-hidden','true');
    const k=o.width/bar.offsetWidth||1;   // Dimensione testo ingrandisce con zoom
    Object.assign(veil.style,{left:(b.left-o.left)/k+'px',top:(b.top-o.top)/k+'px',width:b.width/k+'px',height:b.height/k+'px',borderRadius:css.borderRadius});
    bar.classList.add('picking');bar.append(veil);
    veil.animate([{transform:'translate('+(a.left-b.left)/k+'px,'+(a.top-b.top)/k+'px)'},{transform:'none'}],{duration:260,easing:FLOW_EASE}).finished.catch(()=>{}).then(()=>{veil.remove();if(!bar.querySelector('.pickveil'))bar.classList.remove('picking')})
  })
},true);

/* Primo avvio: azioni chiare al posto dei riquadri a zero.
   Chi ha già scelto come comporre la Home ritrova le sue sezioni anche ad archivio vuoto. */
const firstRun=()=>{if(items.size||PEND.length||fList().length)return false;try{return localStorage.getItem('archivio.ui')===null}catch(_){return true}};
const heroView=()=>'<section class="hero"><div class="heroFan" aria-hidden="true"><span style="--c:var(--media-c)">'+ico('img',28)+'</span><span style="--c:var(--file-c)">'+ico('doc',28)+'</span><span style="--c:var(--folder-c)">'+ico('folder',26)+'</span></div><b>Metti qui le prime cose</b>Foto e documenti restano su questo dispositivo.<button type="button" class="main" data-hero="bAdd">'+ico('plus',20)+'Aggiungi foto o file</button><button type="button" class="link" data-hero="bImport">Hai già una copia? Importa backup</button></section>';
$('#list').addEventListener('click',e=>{const b=e.target.closest('[data-hero]');if(b)$('#'+b.dataset.hero).click()});
