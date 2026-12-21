/* ---------- continuità dei movimenti ---------- */
const flowStill=()=>document.documentElement.classList.contains('rm')||matchMedia('(prefers-reduced-motion:reduce)').matches;
const FLOW_EASE='cubic-bezier(.2,.8,.2,1)';

/* Foto → visore: la foto cresce dalla miniatura toccata e, chiudendo, torna alla sua. */
let vTap=null,vHole=null;
const vPic=()=>{const im=vb.classList.contains('pic')&&vb.querySelector('img');return im&&im.naturalWidth?im:null};
// Rettangolo occupato davvero dalla foto, senza le fasce attorno.
function picRect(im){
  const b=im.getBoundingClientRect(),k=Math.min(b.width/im.naturalWidth,b.height/im.naturalHeight),w=im.naturalWidth*k,h=im.naturalHeight*k;
  return{w,h,x:b.left+b.width/2,y:b.top+b.height/2,bw:b.width,bh:b.height}
}
const thumbBox=el=>el&&(el.querySelector('.fth')||el);
function thumbOf(id){
  if(!id)return null;
  for(const el of document.querySelectorAll('#list .tile[data-id="'+CSS.escape(id)+'"],#list .fcard[data-id="'+CSS.escape(id)+'"]')){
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

/* Primo avvio: due azioni chiare al posto dei riquadri a zero.
   Chi ha già scelto come comporre la Home ritrova le sue sezioni anche ad archivio vuoto. */
const firstRun=()=>{if(items.size||PEND.length||fList().length)return false;try{return localStorage.getItem('archivio.ui')===null}catch(_){return true}};
const heroView=()=>'<section class="hero"><div class="heroFan" aria-hidden="true"><span style="--c:var(--media-c)">'+ico('img',28)+'</span><span style="--c:var(--file-c)">'+ico('doc',28)+'</span><span style="--c:var(--note-c)">'+ico('pen',26)+'</span></div><b>Metti qui le prime cose</b>Foto, documenti e note restano su questo dispositivo.<button type="button" class="main" data-hero="bAdd">'+ico('plus',20)+'Aggiungi foto o file</button><button type="button" data-hero="bNote">'+ico('pen',20)+'Scrivi una nota</button><button type="button" class="link" data-hero="bImport">Hai già una copia? Importa backup</button></section>';
$('#list').addEventListener('click',e=>{const b=e.target.closest('[data-hero]');if(b)$('#'+b.dataset.hero).click()});
