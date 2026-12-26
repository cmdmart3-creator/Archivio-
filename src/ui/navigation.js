/* ---------- indietro con lo swipe verso destra ---------- */
// dal bordo sinistro vale sempre; altrove solo dove lo swipe a destra non serve già ad altro (archivia, scorri le foto)
const EDGE=32;let SB=null,SBGO=false;   // SBGO: la schermata lasciata sta uscendo, un altro gesto chiuderebbe anche quella dietro
function backTarget(){
  const dlgs=document.querySelectorAll('dialog[open]');
  if(dlgs.length)return dlgs.length===1&&dlgs[0].matches('.dpage')?{el:dlgs[0],go:()=>dlgs[0].close(),wait:420}:null;
  if(!$('#dlg').hidden||!$('#pdlg').hidden||!$('#fdlg').hidden)return null;
  // Se il visore si sta già chiudendo il gesto non serve più: sposterebbe fuori schermo il file aperto dopo.
  if(!vw.hidden)return vw._ct||Z.s>1.01?null:{el:vw,go:closeViewer,edge:true,wait:300};
  if(!$('#note').hidden)return{el:$('#note .nss'),go:closeNote,edge:!$('.nss').classList.contains('ro'),wait:300};
  if(!$('#search').hidden)return{el:$('#search .ss'),go:()=>{if($('#filterForm').hidden)closeSearch();else{closeFilters();sbClear($('#search .ss'))}},wait:300};
  {const sp=document.querySelector('.subp.on');if(sp)return{el:sp,go:()=>closeSub(sp),wait:420}}
  // Dalla modifica di una combinazione si torna all'elenco nello stesso foglio: esce solo il contenuto, o dietro si vedrebbe la Home.
  if(cEdit)return{el:$('#cBody'),go:closeCustom,wait:1};
  if($('#custom').classList.contains('on'))return{el:$('#custom'),go:closeCustom,wait:420};
  if($('#settings').classList.contains('on'))return{el:$('#settings'),go:()=>closeSheet($('#settings')),wait:420};
  if(SEL.on)return null;
  const go=TRASH||ARCH?leaveArch:filter!=='all'?()=>goView(backView()):null;
  return go?{el:$('#list'),go,wait:0}:null;
}
const sbClear=el=>{el.style.transition='none';el.style.transform=el.style.opacity='';void el.offsetWidth;el.style.transition=''};
// Il foglio appena uscito resta spostato finché la chiusura non è finita. Se si riapre prima, sbReady lo rimette subito a posto.
function sbLater(el,fn,ms){const t=setTimeout(()=>sbReady(el),ms);el._away=()=>{clearTimeout(t);fn()}}
function sbReady(el){const f=el._away;el._away=null;f?.()}
// Il visore esce come una pagina di iOS: segue il dito senza sfumare e al rilascio prosegue alla velocità del dito.
// Niente opacità: su un documento intero costa molto e cambia la sfocatura delle barre a metà gesto.
const vwAt=(x,ms)=>{vw.style.transition=ms?'transform '+ms+'ms cubic-bezier(.25,.6,.3,1)':'none';vw.style.transform=x?'translate3d('+x+'px,0,0)':'translate3d(0,0,0)'};
function vwRelease(s,ended){
  const w=innerWidth,p=s.path,a=p[0],b=p.at(-1),v=performance.now()-b.t<80&&b.t>a.t?(b.x-a.x)/(b.t-a.t):0;   // px/ms negli ultimi istanti; end: oltre il bordo, ombra compresa
  const out=ended&&(v>.35||s.dx>w*.35&&v>-.15),end=w+50,rest=out?end-s.dx:s.dx;
  // 2,4 è la pendenza iniziale della curva: con questa durata la velocità non cambia quando il dito si stacca.
  const ms=flowStill()?0:Math.round(Math.max(140,Math.min(320,2.4*rest/Math.max(Math.abs(v),.5))));
  if(out){vwAt(end,ms);leaveViewer(ms);return}
  vwAt(0,ms);vw._bk=setTimeout(viewerBackEnd,ms)
}
function viewerBackEnd(){clearTimeout(vw._bk);if(!vw.classList.contains('back'))return;vw.classList.remove('back');sbClear(vw)}
// Una pagina delle Impostazioni sta nel loro pannello: verso il basso si trascinano insieme.
const sbPanel=el=>el.classList.contains('nest')?[el,$('#settings')]:[el];
const sbDrop=()=>{if(SB?.el===vw)viewerBackEnd();else if(SB?.on)sbPanel(SB.el).forEach(sbClear);SB=null};   // gesto interrotto da un secondo dito
document.addEventListener('touchstart',e=>{
  sbDrop();
  if(SBGO||e.touches.length!==1||e.target.closest('.grip'))return;const c=backTarget();if(!c)return;
  const t=e.touches[0],edge=t.clientX<=EDGE;
  if(!edge&&(c.edge||e.target.closest('.swr,.favs,.natt,.sws,#quickFilters,.seg,.rquick,input,textarea,select,.bar,.nbar,.toast')))return;
  // Solo le impostazioni: dalla testata o dall'inizio della lista, senza partire da un controllo.
  const body=e.target.closest('.sh-b'),header=e.target.closest('.sh-h');
  const down=c.el.matches('.sheet,.dpage')&&c.el.contains(e.target)
    &&(header||(body&&body.scrollTop<=1))
    &&!e.target.closest('button,a,input,textarea,select,label,summary,[contenteditable]');
  SB={...c,x:t.clientX,y:t.clientY,t0:performance.now(),dx:0,dy:0,axis:'',down,on:false};
  if(edge){SW=null;if(c.el===vw){viewerBackEnd();vw.classList.add('back');vGest();e.stopPropagation()}}   // il bordo è riservato al ritorno
},{capture:true,passive:true});
document.addEventListener('touchmove',e=>{
  if(!SB)return;if(e.touches.length!==1){sbDrop();return}
  const t=e.touches[0],dx=t.clientX-SB.x,dy=t.clientY-SB.y,flat=dx>0&&dx>Math.abs(dy)*1.3;
  const down=SB.down&&dy>0&&dy>Math.abs(dx)*1.3;
  if(!SB.on){if(Math.hypot(dx,dy)<10){if(((flat&&dx>4)||(down&&dy>4))&&e.cancelable)e.preventDefault();return}
    if(!flat&&(!down||!e.cancelable)){sbDrop();return}
    if(SB.el===vw){SB.x=t.clientX;SB.path=[];resumeFresh()}   // parte da qui: senza lo scatto dei primi 10 px
    SB.axis=down?'y':'x';SB.on=true;SW=null;if(lp){clearTimeout(lp.t);lp=null}for(const el of down?sbPanel(SB.el):[SB.el]){clearTimeout(el._sb);el.style.transition='none'}}   // ripreso mentre tornava a posto: segue subito il dito
  if(e.cancelable)e.preventDefault();e.stopPropagation();
  if(SB.axis==='y'){SB.dy=Math.max(0,dy);for(const el of sbPanel(SB.el))el.style.transform='translate3d(0,'+SB.dy+'px,0)';return}
  if(SB.el===vw){
    const now=performance.now(),p=SB.path;SB.dx=Math.max(0,t.clientX-SB.x);p.push({x:t.clientX,t:now});while(p.length>2&&now-p[0].t>50)p.shift();
    vwAt(SB.dx,0);return
  }
  SB.dx=Math.max(0,dx);SB.el.style.transform='translate3d('+SB.dx+'px,0,0)';SB.el.style.opacity=1-Math.min(.5,SB.dx/innerWidth*.6);
},{capture:true,passive:false});
function sbEnd(e){
  if(!SB)return;const s=SB,el=s.el;SB=null;if(!s.on){if(el===vw)viewerBackEnd();return}e.stopPropagation();
  if(s.axis==='y'){
    const ok=e.type==='touchend'&&(s.dy>=100||(s.dy>=42&&s.dy/Math.max(1,performance.now()-s.t0)>.55));
    // Rimetti la transizione nativa: al rilascio chiude verso il basso o torna in posizione.
    const panel=sbPanel(el);
    for(const p of panel){void p.offsetWidth;p.style.transition='';p.style.transform=''}
    if(ok){
      // Trascinata in basso esce dal basso, poi torna di nascosto al suo lato.
      for(const p of panel){p.classList.add('downout');sbLater(p,()=>{p.style.transition='none';p.classList.remove('downout');void p.offsetWidth;p.style.transition=''},420)}
      if(panel[1]){if(el.open)el.close();closeSheet(panel[1])}else s.go()
    }
    return
  }
  if(el===vw){vwRelease(s,e.type==='touchend');return}
  const ok=e.type==='touchend'&&(s.dx>innerWidth*.3||(s.dx>40&&s.dx/Math.max(1,performance.now()-s.t0)>.5));
  el.style.transition='transform .2s ease-out,opacity .2s';
  if(!ok){el.style.transform=el.style.opacity='';el._sb=setTimeout(()=>el.style.transition='',220);return}
  if(!s.wait){const o=el.style.opacity;sbClear(el);swipeOut(el,s.go,s.dx,o);return}   // le sezioni: chi esce e chi entra si muovono insieme
  const nest=el.classList.contains('nest');
  if(nest)$('#settings').classList.remove('covered');   // il contenuto delle Impostazioni rientra mentre l'altro esce
  el.style.transform='translate3d('+(nest?s.dx+el.offsetWidth*.3:innerWidth)+'px,0,0)';el.style.opacity=0;
  SBGO=true;setTimeout(async()=>{SBGO=false;await s.go();sbLater(el,()=>sbClear(el),s.wait)},200);
}
document.addEventListener('touchend',sbEnd,true);document.addEventListener('touchcancel',sbEnd,true);
