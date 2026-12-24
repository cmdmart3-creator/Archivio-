/* ---------- archivio e swipe ---------- */
async function changeItems(ids,edit){
  const changes=[];
  await tx('items','readwrite',s=>{
    for(const id of new Set(ids))onRead(s.get(id),cur=>{
      if(!cur)throw conflict();
      const next={...cur};
      if(!edit(next))return;
      next.modAt=nextStamp(cur);s.put(next);changes.push(next)
    })
  });
  for(const it of changes)items.set(it.id,it);
  return changes
}
async function toggleArchive(ids,to){
  const before=new Map();
  try{
    const changed=await changeItems(ids,it=>{
      if(!!it.archived===to)return false;
      before.set(it.id,!!it.archived);it.archived=to;return true
    });
    render();if(!changed.length)return;
    const n=changed.length,arc=changed[0].archived;
    toast(n>1?n+' elementi '+(arc?'archiviati':'ripristinati'):(arc?'Archiviato':'Ripristinato'),async()=>{
      try{showBack(await changeItems(before.keys(),it=>{it.archived=before.get(it.id);return true}))}
      catch(e){toast('Annullamento non riuscito')}
    })
  }catch(e){render();toast('Non riesco a salvare. Riapri Archivio e riprova.')}
}
// Gli Archiviati stanno in fondo a Cartelle e in Impostazioni → Archivio, come il Cestino. Si torna sempre da dove si era partiti.
let ARCHFROM='';
function openArch(from=''){ARCHFROM=from;ARCH=true;TRASH=false;filter='all';if(SEL.on)endSel();render();window.scrollTo({top:0})}
function leaveArch(){
  if(TRASH&&TRASHFROM==='arch'){openArch(ARCHFROM);return}
  const set=(TRASH?TRASHFROM:ARCHFROM)==='set';
  if(TRASH||set)filter='all';else{filter='folders';PREVF='all'}
  TRASH=ARCH=false;if(SEL.on)endSel();render();window.scrollTo({top:0});sched.sync();
  if(set){$('#bSet').click();openSub('pArchive',$('#bArchiveSet'))}
}
let SW=null,SWO=null;const REV=92;
function swReset(s){s.row.style.transition='transform .35s cubic-bezier(.3,1.3,.5,1),background-color 0s .35s';s.row.style.transform='';s.r.classList.remove('armed','open','open-l','open-r','full');s.r.querySelectorAll('.act').forEach(a=>{a.style.transition='opacity .25s';a.style.opacity=0})}
function swClose(){if(SWO){swReset(SWO);SWO=null}}
function swOpen(s,dir){s.row.style.transition='transform .3s cubic-bezier(.3,1.2,.5,1)';s.row.style.transform='translate3d('+(dir*REV)+'px,0,0)';s.r.classList.add('open',dir>0?'open-l':'open-r');s.r.classList.remove(dir>0?'open-r':'open-l','armed','full');const a=s.r.querySelector(dir>0?'.act.l':'.act.r'),o=s.r.querySelector(dir>0?'.act.r':'.act.l');if(a)a.style.opacity=1;if(o)o.style.opacity=0;s.t=Date.now();SWO=s}
function swDo(s,dir){const restoring=TRASH,archive=!ARCH;s.row.style.transition='transform .2s ease-out';s.row.style.transform='translate3d('+(dir*s.r.clientWidth)+'px,0,0)';(dir>0?s.r.querySelector('.act.l'):s.r.querySelector('.act.r')).style.opacity=1;SWO=null;
  setTimeout(()=>{s.r.style.height=s.r.offsetHeight+'px';void s.r.offsetHeight;s.r.style.transition='height .2s ease';s.r.style.height='0px';setTimeout(()=>{dir>0?(restoring?restoreItems([s.id]):toggleArchive([s.id],archive)):removeItems([s.id])},200)},190)}
document.getElementById('list').addEventListener('pointerdown',e=>{
  if(SW?.on){SW.r.classList.remove('drag');swReset(SW);SW=null}   // un secondo dito interrompe lo swipe in corso
  if(e.target.closest('.act'))return;
  if(SWO&&!SWO.r.isConnected)SWO=null;
  const r=e.target.closest('.swr');if(SWO&&(!r||r!==SWO.r)){swClose();e.swClosed=true;suppressClick=true;SW=null;return}
  if(!r||SEL.on||(e.pointerType==='mouse'&&e.button>0)){SW=null;return}
  const base=SWO&&SWO.r===r?(SWO.r.classList.contains('open')?parseFloat((SWO.row.style.transform.match(/translate3d\((-?[\d.]+)px/)||[0,0])[1]):0):0;
  SW={r,row:r.querySelector('.row'),id:r.dataset.sw,x0:e.clientX,y0:e.clientY,pid:e.pointerId,on:false,dx:base,base};
});
document.getElementById('list').addEventListener('pointermove',e=>{
  if(!SW||e.pointerId!==SW.pid)return;const dx=e.clientX-SW.x0,dy=e.clientY-SW.y0;
  if(!SW.on){if(Math.abs(dy)>10&&Math.abs(dy)>=Math.abs(dx)){SW=null;return}if(!(Math.abs(dx)>10&&Math.abs(dx)>Math.abs(dy)*1.2))return;SW.on=true;if(!SW.r.querySelector('.act'))SW.r.insertAdjacentHTML('afterbegin',swActs());SW.r.classList.add('drag');SW.w=SW.r.clientWidth;SWO=null;try{SW.r.setPointerCapture(SW.pid)}catch(_){}lpEnd();SW.r.classList.remove('open','open-l','open-r');SW.r.querySelectorAll('.act').forEach(a=>a.style.transition='none')}
  const w=SW.w;let x=SW.base+dx;
  if(x<0){const lim=REV*1.6;if(-x>lim)x=-(lim+(-x-lim)*.2)}       // a sinistra: si blocca, Elimina va confermato col tocco
  else{const lim=w*.85;if(x>lim)x=lim+(x-lim)*.25}
  SW.dx=x;SW.row.style.transition='none';SW.row.style.transform='translate3d('+x+'px,0,0)';
  {const al=SW.r.querySelector('.act.l');if(al)al.style.opacity=x>0?Math.min(1,x/50):0}SW.r.querySelector('.act.r').style.opacity=x<0?Math.min(1,-x/50):0;
  SW.r.classList.toggle('full',x>w*.66);SW.r.classList.toggle('armed',x>w*.66);
});
function swEnd(e){
  if(!SW||e.pointerId!==SW.pid)return;const s=SW;SW=null;s.r.classList.remove('drag');if(!s.on){if(s.base){swClose();suppressClick=true}return}suppressClick=true;
  const x=s.dx,w=s.w;
  if(e.type==='pointercancel'){swReset(s);return}
  if(x>w*.66)swDo(s,1);                 // archivia solo con swipe lunghissimo
  else if(x>REV*.6)swOpen(s,1);         // altrimenti mostra il pulsante
  else if(x<-REV*.6)swOpen(s,-1);       // elimina: sempre e solo pulsante
  else swReset(s);
}
document.addEventListener('pointerdown',e=>{if(SWO&&!SWO.r.contains(e.target)&&!e.target.closest('#list')){swClose()}},true);
document.addEventListener('click',e=>{const a=e.target.closest('[data-swact]');if(!a)return;e.stopPropagation();e.preventDefault();const r=a.closest('.swr'),dir=a.dataset.swact==='arc'?1:-1;
  if(!SWO||SWO.r!==r||!r.classList.contains(dir>0?'open-l':'open-r')||Date.now()-(SWO.t||0)<300)return;
  const rb=r.getBoundingClientRect(),hit=dir>0?e.clientX<=rb.left+REV:e.clientX>=rb.right-REV;if(e.clientX&&!hit){swClose();return}
  const s={r,row:r.querySelector('.row'),id:r.dataset.sw};if(TRASH&&dir<0){swClose();destroyItems([s.id]);return}SWO=null;swDo(s,dir)},true);
document.getElementById('list').addEventListener('pointerup',swEnd);
document.getElementById('list').addEventListener('pointercancel',swEnd);
document.getElementById('list').addEventListener('touchmove',e=>{if(SW&&SW.on)e.preventDefault()},{passive:false});
