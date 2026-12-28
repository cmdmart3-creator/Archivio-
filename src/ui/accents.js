/* ---------- stella dei preferiti e cifre di Home e sezioni ----------
   Movimenti adattati da beUI (vendor/beui.LICENSE.txt), riscritti senza React. */

/* Stella: il giallo riempie dal centro con un anello e 8 scintille; togliendola si svuota e basta.
   Lo stato vero è la classe faved (syncItemBtns): qui c'è solo un livello sopra il pulsante, tolto alla fine. */
let FAVFX=null;
function favEnd(){if(!FAVFX)return;const {b,layer}=FAVFX;FAVFX=null;layer.remove();b.classList.remove('favgo')}
function favFx(b,id,on){
  const disc=n=>'circle('+n+'% at 50% 55%)',old=FAVFX?.b===b&&FAVFX.layer.querySelector('.full');
  const from=old?getComputedStyle(old).clipPath:disc(on?0:75);   // un secondo tocco riparte da dove era arrivato il colore
  favEnd();if(flowStill()||!b.offsetWidth)return;
  const layer=document.createElement('span'),line=b.querySelector('svg');
  layer.className='favfx';layer.setAttribute('aria-hidden','true');
  layer.innerHTML=ico('star',22)+(on?'<i class="halo"></i>'+'<i class="spark"></i>'.repeat(8):'');
  const full=layer.firstChild,go=(el,frames,o)=>el.animate(frames,{easing:FLOW_EASE,fill:'both',...o});
  full.classList.add('full');b.classList.add('favgo');b.append(layer);
  const me=FAVFX={b,id,layer},all=[go(full,[{clipPath:from},{clipPath:disc(on?75:0)}],{duration:on?320:180})];
  if(on){
    for(const s of [line,full])all.push(go(s,[{scale:.7},{scale:1.08,offset:.6},{scale:1}],{duration:360,fill:'none'}));
    all.push(go(layer.querySelector('.halo'),[{opacity:.8,scale:.3},{opacity:0,scale:1.8}],{duration:400}));
    layer.querySelectorAll('.spark').forEach((s,n)=>{
      const a=n/8*Math.PI*2-Math.PI/2,r=n%2?21:28;
      all.push(go(s,[{opacity:0,translate:'0px 0px'},{opacity:1,offset:.5},{opacity:0,translate:(Math.cos(a)*r).toFixed(1)+'px '+(Math.sin(a)*r).toFixed(1)+'px'}],{duration:440,delay:n%2?70:40}))
    })
  }
  Promise.allSettled(all.map(a=>a.finished)).then(()=>{if(FAVFX===me)favEnd()})
}

/* Cifre: girano solo quelle cambiate, verso l'alto se il numero cresce. Il testo vero resta al suo posto, trasparente:
   misure e lettura accessibile non cambiano. Sopra c'è un livello con le cifre in ::before, messe dove le ha disegnate il browser.
   La Home si ricrea a ogni disegno: il livello passa nel numero nuovo e le animazioni proseguono. */
const ROLLS=new Map();
function digitSpots(n,text){
  // Le misure servono anche per il numero di prima: si rimette per un istante, senza che venga disegnato.
  const now=n.textContent,range=document.createRange(),out=[];
  if(text!==now)n.textContent=text;
  const box=n.getBoundingClientRect(),z=box.width/n.offsetWidth||1,k=Math.abs(z-1)<.03||Math.abs(box.width-n.offsetWidth)<1?1:z,node=n.firstChild;   // offsetWidth è arrotondato
  for(let i=0;i<text.length;i++){range.setStart(node,i);range.setEnd(node,i+1);out.push((range.getBoundingClientRect().left-box.left)/k)}
  if(text!==now)n.textContent=now;
  return out
}
function rollDigits(n,key,was){
  let R=ROLLS.get(key);const now=n.textContent,same=was===undefined||was===now;
  if(flowStill()){if(R)R.end();return}
  if(same&&!R)return;
  const a=R||same?null:digitSpots(n,was),b=same?null:digitSpots(n,now);
  if(!R){
    const layer=document.createElement('span');layer.className='roll';layer.setAttribute('aria-hidden','true');
    R={layer,run:0,cells:new Map(),end(){R.num?.classList.remove('rolling');layer.remove();ROLLS.delete(key)}};
    ROLLS.set(key,R)
  }
  const {layer,cells}=R,put=(c,x)=>{const e=document.createElement('i');e.dataset.c=c;e.x=x;e.style.left=x+'px';layer.append(e);return e};
  const go=(el,frames,o,then)=>{R.run++;el.animate(frames,{duration:300,easing:FLOW_EASE,fill:'both',...o}).finished.catch(()=>{}).then(()=>{then?.();if(!--R.run)R.end()})};
  // Il posto si conta da destra: le unità restano unità anche quando il numero si allunga.
  if(a)[...was].forEach((c,i)=>cells.set(was.length-1-i,put(c,a[i])));
  R.num=n;n.append(layer);n.classList.add('rolling');
  if(same)return;
  const y=+now>+was?60:-60;
  for(let r=0;r<Math.max(now.length,was.length);r++){
    const old=cells.get(r),i=now.length-1-r,c=now[i],o={delay:r*35};
    if(old&&old.dataset.c===c){
      const dx=old.x-b[i];if(Math.abs(dx)<.1)continue;
      old.x=b[i];old.style.left=b[i]+'px';go(old,[{translate:dx+'px'},{translate:'0px'}],{composite:'add'});continue
    }
    if(old){
      // Una cifra ancora in arrivo se ne va da dove si trova.
      const at=getComputedStyle(old),from={opacity:at.opacity,transform:at.transform};
      cells.delete(r);go(old,[from,{opacity:0,transform:'translateY('+-y+'%)'}],o,()=>old.remove())
    }
    if(c!==undefined){const e=put(c,b[i]);cells.set(r,e);go(e,[{opacity:0,transform:'translateY('+y+'%)'},{opacity:1,transform:'translateY(0%)'}],o)}
  }
}
