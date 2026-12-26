/* ---------- pallini «al lavoro» (dots.css) ---------- */
/* Lente della ricerca, icone delle righe, sfera dei modelli 3D e percentuale che scorre.
   I disegni si fermano da soli appena non servono: un'app ferma non consuma batteria. */
const dotEase=x=>1-Math.pow(1-x,3),dotCl=x=>Math.max(0,Math.min(1,x));
function dotCanvas(c,w,h){
  const k=Math.min(3,window.devicePixelRatio||1),x=c.getContext('2d');
  if(c.width!==Math.round(w*k)||c.height!==Math.round(h*k)){c.width=Math.round(w*k);c.height=Math.round(h*k)}
  x.setTransform(k,0,0,k,0,0);x.clearRect(0,0,w,h);x.fillStyle=getComputedStyle(c).color;return x
}
const dotAt=(x,a,b,r)=>{x.beginPath();x.arc(a,b,r,0,7);x.fill()};

/* Percentuale: ogni cifra scorre nella sua colonna. Le cifre sono nel foglio di stile, così il testo dell'avviso resta pulito. */
function setPct(el,p){
  if(!el.firstChild)el.innerHTML='<i><b></b></i><i><b></b></i><i><b></b></i><u></u>';
  const n=Math.round(dotCl(p)*100),s=String(n).padStart(3,'0');
  [...el.querySelectorAll('i')].forEach((i,k)=>{i.firstChild.style.transform='translateY(-'+s[k]*10+'%)';i.classList.toggle('z',k===0&&n<100||k===1&&n<10)})
}

/* Lente: si scompone mentre scrivi e si ricompone quando ti fermi. */
const LENS=[];
for(let i=0;i<20;i++)LENS.push([9+7.2*Math.cos(i*Math.PI/10),9+7.2*Math.sin(i*Math.PI/10)]);
for(let i=0;i<5;i++)LENS.push([15.2+i*1.75,15.2+i*1.75]);
const LENSGO=LENS.map(()=>({a:Math.random()*6.28,r:4+Math.random()*7,s:(.6+Math.random())*(Math.random()<.5?-1:1)}));
let lensAt=-1e9,lensRaf=0;
function lensDraw(now=performance.now()){
  lensRaf=0;const c=$('#sqDots'),t=(now-lensAt)/1000,x=dotCanvas(c,24,24);
  const k=flowStill()?0:t<.16?dotEase(dotCl(t/.16)):t<.62?1:1-dotEase(dotCl((t-.62)/.45));
  LENS.forEach(([a,b],i)=>{const g=LENSGO[i],w=g.a+now/260*g.s;dotAt(x,a*(1-k)+(12+Math.cos(w)*g.r)*k,b*(1-k)+(12+Math.sin(w)*g.r)*k,1.15)});
  if(k>0&&!$('#search').hidden)lensRaf=requestAnimationFrame(lensDraw)
}
function lensStir(){
  // Scrivendo di seguito resta scomposta: riparte dall'inizio solo se si era già ricomposta.
  const now=performance.now();lensAt=now-lensAt<620?now-160:now;lensRaf||=requestAnimationFrame(lensDraw)
}

/* Icone delle righe: mentre l'app lavora un'onda attraversa i pallini, alla fine resta per poco la spunta. */
const DOTICON={
  send:x=>{x.moveTo(31,3);x.lineTo(3,14);x.lineTo(14,19.5);x.lineTo(20,31);x.closePath();x.fill();x.globalCompositeOperation='destination-out';x.beginPath();x.moveTo(14,19.5);x.lineTo(25,9);x.stroke()},
  down:x=>{x.rect(14,3,6,13);x.moveTo(7,14);x.lineTo(27,14);x.lineTo(17,24);x.closePath();x.rect(5,27,24,3.4);x.fill()},
  search:x=>{x.lineWidth=4;x.arc(14.5,14.5,9.5,0,7);x.moveTo(21.5,21.5);x.lineTo(30,30);x.stroke()}
},dotShapes={};
function dotShape(name){
  if(dotShapes[name])return dotShapes[name];
  const c=document.createElement('canvas');c.width=c.height=136;const x=c.getContext('2d');x.scale(4,4);x.lineWidth=2;x.beginPath();DOTICON[name](x);
  const d=x.getImageData(0,0,136,136).data,out=[];
  for(let b=1.5;b<34;b+=2.3)for(let a=1.5;a<34;a+=2.3)if(d[(Math.round(b*4)*136+Math.round(a*4))*4+3]>120)out.push([a,b]);
  return dotShapes[name]=out
}
function dotRun(box,on){
  if(box.classList.contains('work')===on)return;
  box.classList.toggle('work',on);if(!on)return;
  box.classList.remove('okd');
  const c=box.querySelector('.dico>canvas'),pts=dotShape(c.dataset.dots);
  const draw=now=>{
    if(!box.classList.contains('work'))return;
    // Con il pannello chiuso l'invio continua, ma non c'è niente da disegnare.
    if(c.offsetWidth&&!c.closest('.sheet:not(.on)')){
      const x=dotCanvas(c,34,34),still=flowStill(),f=still?0:Math.sin(now/420)*.8;
      for(const [a,b] of pts){const w=.5+.5*Math.sin((a-b)*.17-now/210);x.globalAlpha=still?1:.3+.7*w*w;dotAt(x,a+f,b-f,.92)}
      if(still)return
    }
    requestAnimationFrame(draw)
  };
  requestAnimationFrame(draw)
}
function dotOk(box){box.classList.add('okd');clearTimeout(box._ok);box._ok=setTimeout(()=>box.classList.remove('okd'),2600)}

/* Sfera dei modelli 3D. La lettura di un modello tiene occupato il processore, quindi durante l'attesa si muove solo con
   trasformazioni CSS, che il browser anima a parte. I pallini stanno su piccole tessere rivolte verso l'esterno: viste di
   fronte restano tonde, e verso i bordi si stringono come su una sfera vera. */
const BALLR=104;
let BALL=null;
function ballParts(){
  if(BALL)return BALL;
  const pts=Array.from({length:760},(_,i)=>{const y=1-2*(i+.5)/760,r=Math.sqrt(1-y*y),a=i*Math.PI*(3-Math.sqrt(5));return new DOMPoint(BALLR*r*Math.cos(a),BALLR*y,BALLR*r*Math.sin(a))});
  const tiles=[[0,12],[30,10],[-30,10],[60,6],[-60,6],[90,1],[-90,1]].flatMap(([lat,n])=>Array.from({length:n},(_,k)=>{
    const m=new DOMMatrix().rotateAxisAngle(0,1,0,k*360/n).rotateAxisAngle(1,0,0,lat);
    return {m,back:m.inverse(),out:m.transformPoint(new DOMPoint(0,0,1)),dots:[]}
  }));
  for(const p of pts){
    const near=t=>t.out.x*p.x+t.out.y*p.y+t.out.z*p.z,t=tiles.reduce((a,b)=>near(b)>near(a)?b:a),q=t.back.transformPoint(p);
    t.dots.push('<circle cx="'+q.x.toFixed(1)+'" cy="'+q.y.toFixed(1)+'" r="1.3"/>')
  }
  const html=tiles.map(t=>'<b style=\'transform:'+t.m.translate(0,0,BALLR*.97)+';background-image:url("data:image/svg+xml,'+
    encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-40 -40 80 80" fill="#fff">'+t.dots.join('')+'</svg>')+'")\'></b>').join('');
  return BALL={pts,html}
}
function dotBall(){
  const ball=document.createElement('div');ball.className='ball';ball.setAttribute('aria-hidden','true');
  ball.innerHTML='<i><s>'+ballParts().html+'</s></i>';return ball
}
/* Posizione dei pallini della sfera in questo istante, rispetto al riquadro. */
function ballNow(ball,box){
  const m=e=>new DOMMatrix(getComputedStyle(e).transform),M=m(ball.firstChild).multiply(m(ball.querySelector('s')));
  const r=ball.getBoundingClientRect(),o=box.getBoundingClientRect(),cx=r.left-o.left+r.width/2,cy=r.top-o.top+r.height/2;
  return ballParts().pts.map(v=>{const p=M.transformPoint(v),q=700/(700-p.z);return [cx+p.x*q,cy+p.y*q]})
}
/* I pallini volano sulla superficie del modello, poi il modello compare. Un tocco salta alla fine. */
function dotMorph(box,canvas,from,to){
  if(!from.length||!to.length||flowStill())return ()=>{};
  const c=document.createElement('canvas'),w=box.clientWidth,h=box.clientHeight;
  c.className='mdots';c.setAttribute('aria-hidden','true');box.append(c);canvas.style.opacity='0';
  const dots=to.map((b,i)=>({a:from[i%from.length],b,d:Math.random()*.32,c:(Math.random()-.5)*70}));
  let raf=0,t0=0;
  const end=()=>{cancelAnimationFrame(raf);canvas.removeEventListener('pointerdown',end);canvas.style.transition=canvas.style.opacity='';c.remove()};
  const draw=now=>{
    t0||=now;const t=(now-t0)/1000,x=dotCanvas(c,w,h);if(t>1.25||!box.isConnected)return end();
    if(t>.7&&canvas.style.opacity==='0'){canvas.style.transition='opacity .45s ease';canvas.style.opacity='1'}
    x.globalAlpha=1-dotCl((t-.85)/.35);
    for(const d of dots){const k=dotEase(dotCl((t-d.d)/.6)),m=Math.sin(k*Math.PI)*d.c,X=d.b[0]-d.a[0],Y=d.b[1]-d.a[1],l=Math.hypot(X,Y)||1;dotAt(x,d.a[0]+X*k-Y/l*m,d.a[1]+Y*k+X/l*m,1.1)}
    raf=requestAnimationFrame(draw)
  };
  canvas.addEventListener('pointerdown',end);raf=requestAnimationFrame(draw);return end
}
