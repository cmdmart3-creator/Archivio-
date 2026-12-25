/* ---------- colonne della galleria con due dita ----------
   Allontanando le dita le foto crescono e le colonne diminuiscono, avvicinandole il contrario: da 2 a 6 sul telefono.
   La foto sotto le dita resta al suo posto. Al computer: pinch sul trackpad, Ctrl con la rotella, oppure i tasti + e −. */
const COLS_MIN=2,COLS_MAX=6;
let colsAt=null;   // foto di riferimento dell'ultimo cambio: più cambi di seguito tengono ferma sempre la stessa
function setCols(n,x,y,same){
  n=Math.max(COLS_MIN,Math.min(COLS_MAX,n));
  const tiles=[...document.querySelectorAll('#list .media>.tile')];
  if(n===UI.cols||!tiles.length)return;
  const seen=r=>r.bottom>-80&&r.top<innerHeight+80,old=tiles.map(t=>t.getBoundingClientRect()),far=r=>Math.hypot((r.left+r.right)/2-x,(r.top+r.bottom)/2-y);
  // Riferimento: la foto più vicina alle dita tra quelle in vista.
  const t0=performance.now(),last=colsAt&&(same||t0-colsAt.t<400)&&Math.abs(colsAt.y-scrollY)<2?colsAt:null;
  let k=last?tiles.indexOf(last.el):-1;
  if(k<0)old.forEach((r,i)=>{if(seen(r)&&(k<0||far(r)<far(old[k])))k=i});
  const mid=last&&last.el===tiles[k]?last.mid:k>=0&&(old[k].top+old[k].bottom)/2;
  // Finché il cambio prima è in corso le foto sono a metà strada: si misura il posto vero.
  for(const t of tiles){t._cols?.cancel();t._cols=null}
  UI.cols=n;uiApply(UI);
  if(k>=0){const r=tiles[k].getBoundingClientRect();window.scrollBy({top:(r.top+r.bottom)/2-mid,behavior:'instant'});colsAt={el:tiles[k],mid,t:t0,y:scrollY}}
  if(flowStill())return;
  const now=tiles.map(t=>t.getBoundingClientRect());
  tiles.forEach((t,i)=>{
    const a=old[i],b=now[i];if(!b.width||!seen(a)&&!seen(b))return;
    t._cols=t.animate([{transformOrigin:'0 0',transform:'translate('+(a.left-b.left)+'px,'+(a.top-b.top)+'px) scale('+a.width/b.width+')'},{transformOrigin:'0 0',transform:'none'}],{duration:260,easing:FLOW_EASE})
  })
}
{
  const list=$('#list'),on=()=>!!list.querySelector('.media');let P=null;
  const at=e=>{const [a,b]=e.touches;return {d:Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)),x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2}};
  const end=()=>{if(!P)return;if(P.from!==UI.cols)uiSave();P=null};
  list.addEventListener('touchstart',e=>{
    if(e.touches.length!==2||!on()){end();return}
    e.preventDefault();lpEnd();colsAt=null;P={...at(e),from:UI.cols};
  },{passive:false});
  // Mezza colonna di scarto prima di tornare indietro: al confine non balla.
  list.addEventListener('touchmove',e=>{
    if(!P||e.touches.length!==2)return;e.preventDefault();
    const m=at(e),want=P.from*P.d/m.d;if(Math.abs(want-UI.cols)>.6)setCols(Math.round(want),m.x,m.y,true)
  },{passive:false});
  for(const type of ['touchend','touchcancel'])list.addEventListener(type,e=>{if(P){if(e.cancelable)e.preventDefault();end()}},{passive:false});
  // Safari non deve ingrandire anche la pagina.
  for(const type of ['gesturestart','gesturechange'])list.addEventListener(type,e=>{if(on())e.preventDefault()},{passive:false});
  let turn=0;
  list.addEventListener('wheel',e=>{
    if(!e.ctrlKey||!on())return;e.preventDefault();turn+=e.deltaY;
    if(Math.abs(turn)>=20){setCols(UI.cols+Math.sign(turn),e.clientX,e.clientY);turn=0;uiSave()}
  },{passive:false});
  document.addEventListener('keydown',e=>{
    if(!['+','-'].includes(e.key)||e.ctrlKey||e.metaKey||e.altKey||e.defaultPrevented||!on()||!vw.hidden||document.querySelector('.sheet.on,dialog[open],.ov:not([hidden]),.dlg:not([hidden])')||e.target.closest('input,textarea,select,[contenteditable]'))return;
    setCols(UI.cols+(e.key==='-'?1:-1),innerWidth/2,innerHeight/2);uiSave()
  })
}
