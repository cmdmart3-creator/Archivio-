/* ---------- indietro con lo swipe verso destra ---------- */
// dal bordo sinistro vale sempre; altrove solo dove lo swipe a destra non serve già ad altro (archivia, scorri le foto)
const EDGE=32;let SB=null;
function backTarget(){
  if(document.querySelector('dialog[open]'))return null;
  if(!$('#dlg').hidden||!$('#rdlg').hidden||!$('#pdlg').hidden||!$('#fdlg').hidden)return null;
  if(!vw.hidden)return Z.s>1.01?null:{el:vw,go:closeViewer,edge:true,wait:300};
  if(!$('#note').hidden)return{el:$('#note .nss'),go:closeNote,edge:!$('.nss').classList.contains('ro'),wait:300};
  if(!$('#search').hidden)return{el:$('#search .ss'),go:closeSearch,wait:300};
  {const sp=document.querySelector('.subp.on');if(sp)return{el:sp,go:()=>closeSub(sp),wait:420}}
  if($('#custom').classList.contains('on'))return{el:$('#custom'),go:closeCustom,wait:420};
  if($('#settings').classList.contains('on'))return{el:$('#settings'),go:()=>closeSheet($('#settings')),wait:420};
  if(SEL.on)return null;
  const go=CAL?()=>$('#bCal').click():TRASH||ARCH?()=>$('#bArc').click():filter!=='all'?()=>goView(backView()):null;
  return go?{el:$('#list'),go,wait:0}:null;
}
const sbClear=el=>{el.style.transition='none';el.style.transform=el.style.opacity='';void el.offsetWidth;el.style.transition=''};
const sbDrop=()=>{if(SB?.on){sbClear(SB.el);document.body.classList.remove('peek')}SB=null};   // gesto interrotto da un secondo dito
document.addEventListener('touchstart',e=>{
  sbDrop();
  if(e.touches.length!==1||e.target.closest('.grip'))return;const c=backTarget();if(!c)return;
  const t=e.touches[0],edge=t.clientX<=EDGE;
  if(!edge&&(c.edge||e.target.closest('.swr:not(.rsw),.swr.open,.favs,.natt,.sws,#quickFilters,.seg,.rquick,input,textarea,select,.bar,.nbar,.toast')))return;
  // Solo le impostazioni: dalla testata o dall'inizio della lista, senza partire da un controllo.
  const body=e.target.closest('.sh-b'),header=e.target.closest('.sh-h');
  const down=c.el.classList.contains('sheet')&&c.el.contains(e.target)
    &&(header||(body&&body.scrollTop<=1))
    &&!e.target.closest('button,a,input,textarea,select,label,summary,[contenteditable]');
  SB={...c,x:t.clientX,y:t.clientY,t0:performance.now(),dx:0,dy:0,axis:'',down,on:false};
  if(edge){SW=null;if(c.el===vw){vGest();e.stopPropagation()}}   // il bordo è riservato al ritorno
},{capture:true,passive:true});
document.addEventListener('touchmove',e=>{
  if(!SB)return;if(e.touches.length!==1){sbDrop();return}
  const t=e.touches[0],dx=t.clientX-SB.x,dy=t.clientY-SB.y,flat=dx>0&&dx>Math.abs(dy)*1.3;
  const down=SB.down&&dy>0&&dy>Math.abs(dx)*1.3;
  if(!SB.on){if(Math.hypot(dx,dy)<10){if(((flat&&dx>4)||(down&&dy>4))&&e.cancelable)e.preventDefault();return}
    if(!flat&&(!down||!e.cancelable)){SB=null;return}
    SB.axis=down?'y':'x';SB.on=true;document.body.classList.toggle('peek',SB.el.classList.contains('sheet'));SW=null;if(lp){clearTimeout(lp.t);lp=null}SB.el.style.transition='none'}
  if(e.cancelable)e.preventDefault();e.stopPropagation();
  if(SB.axis==='y'){SB.dy=Math.max(0,dy);SB.el.style.transform='translate3d(0,'+SB.dy+'px,0)';return}
  SB.dx=Math.max(0,dx);SB.el.style.transform='translate3d('+SB.dx+'px,0,0)';SB.el.style.opacity=1-Math.min(.5,SB.dx/innerWidth*.6);
},{capture:true,passive:false});
function sbEnd(e){
  if(!SB)return;const s=SB,el=s.el;SB=null;if(!s.on)return;e.stopPropagation();setTimeout(()=>{if(!SB)document.body.classList.remove('peek')},240);
  if(s.axis==='y'){
    const ok=e.type==='touchend'&&(s.dy>=100||(s.dy>=42&&s.dy/Math.max(1,performance.now()-s.t0)>.55));
    // Rimetti la transizione nativa: al rilascio chiude verso il basso o torna in posizione.
    void el.offsetWidth;el.style.transition='';el.style.transform='';
    if(ok){
      // Trascinata in basso esce dal basso, poi torna di nascosto al suo lato.
      el.classList.add('downout');setTimeout(()=>{el.style.transition='none';el.classList.remove('downout');void el.offsetWidth;el.style.transition=''},420);
      s.go()
    }
    return
  }
  const ok=e.type==='touchend'&&(s.dx>innerWidth*.3||(s.dx>40&&s.dx/Math.max(1,performance.now()-s.t0)>.5));
  el.style.transition='transform .2s ease-out,opacity .2s';
  if(!ok){el.style.transform=el.style.opacity='';setTimeout(()=>el.style.transition='',220);return}
  el.style.transform='translate3d('+innerWidth+'px,0,0)';el.style.opacity=0;
  setTimeout(async()=>{await s.go();if(s.wait)setTimeout(()=>sbClear(el),s.wait);else sbClear(el)},200);
}
document.addEventListener('touchend',sbEnd,true);document.addEventListener('touchcancel',sbEnd,true);
