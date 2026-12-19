// La posizione di anteprima non cambia le preferenze fino al rilascio.
const orderBody=$('#cBody');
let dragOrder=null;
function saveOrder(handle,to,keyboard=false){
  const {order:group,key}=handle.dataset,order=UI[group].order,from=order.indexOf(key);
  if(from<0||from===to||to<0||to>=order.length)return;
  order.splice(from,1);order.splice(to,0,key);
  // Sposta solo la riga interessata, senza richiudere le opzioni espanse.
  const rows=handle.closest('.cgrp'),target=rows.querySelectorAll('.grip')[to].closest('.dord');
  if(from<to)target.after(handle.closest('.dord'));else target.before(handle.closest('.dord'));
  rows.querySelectorAll('.grip').forEach((el,n)=>{
    const label=el.closest('.dord').querySelector('.dl').textContent;
    el.setAttribute('aria-label',gripLabel(label,n,order))
  });
  cApply(group);
  if(keyboard){
    handle.focus({preventScroll:true});handle.scrollIntoView({block:'nearest'})
  }
}
function drawOrder(){
  const d=dragOrder,origin=d.rects[d.from];
  const delta=d.y-d.start+orderBody.scrollTop-d.scroll;
  const dy=Math.max(d.rects[0].top-origin.top,Math.min(delta,d.rects.at(-1).bottom-origin.bottom));
  // Soglie calcolate sulle altezze reali, anche con etichette su due righe.
  let to=d.from;
  while(to<d.rows.length-1&&origin.bottom+dy>d.rects[to+1].top+d.rects[to+1].height/2)to++;
  while(to>0&&to<=d.from&&origin.top+dy<d.rects[to-1].bottom-d.rects[to-1].height/2)to--;
  d.to=to;
  d.rows.forEach((row,i)=>{
    const y=i===d.from?dy:i>d.from&&i<=to?-origin.height:i<d.from&&i>=to?origin.height:0;
    row.style.transform='translateY('+y/d.scale+'px)'
  })
}
function scrollOrder(){
  const d=dragOrder;if(!d)return;
  const box=orderBody.getBoundingClientRect();
  const speed=d.y<box.top+48?Math.max(-12,(d.y-box.top-48)/4):Math.min(12,Math.max(0,(d.y-box.bottom+48)/4));
  if(speed){
    // Continua fino a mostrare per intero la prima o l'ultima riga.
    const scrolled=orderBody.scrollTop-d.scroll;
    const minStep=Math.min(0,d.rects[0].top-scrolled-box.top-8);
    const maxStep=Math.max(0,d.rects.at(-1).bottom-scrolled-box.bottom+8);
    orderBody.scrollTop+=Math.max(minStep,Math.min(speed,maxStep));
    drawOrder()
  }
  d.frame=requestAnimationFrame(scrollOrder)
}
function finishOrder(commit){
  const d=dragOrder;if(!d)return;
  dragOrder=null;cancelAnimationFrame(d.frame);
  d.group.classList.remove('reordering');d.rows[d.from].classList.remove('lifted');
  d.rows.forEach(row=>row.style.removeProperty('transform'));
  if(d.handle.hasPointerCapture(d.id))d.handle.releasePointerCapture(d.id);
  if(commit)saveOrder(d.handle,d.to)
}
orderBody.addEventListener('pointerdown',e=>{
  const handle=e.target.closest('.grip');
  if(!handle||dragOrder||!e.isPrimary||e.button!==0)return;
  e.preventDefault();handle.setPointerCapture(e.pointerId);
  const group=handle.closest('.cgrp'),rows=[...group.querySelectorAll('.grip')].map(h=>h.closest('.dord'));
  const from=rows.indexOf(handle.closest('.dord')),rects=rows.map(r=>r.getBoundingClientRect());
  dragOrder={handle,group,rows,rects,from,to:from,id:e.pointerId,start:e.clientY,y:e.clientY,scroll:orderBody.scrollTop,scale:rects[from].height/rows[from].offsetHeight};
  group.classList.add('reordering');rows[from].classList.add('lifted')
});
orderBody.addEventListener('pointermove',e=>{
  const d=dragOrder;if(!d||d.id!==e.pointerId)return;
  d.y=e.clientY;
  if(!d.frame&&Math.abs(d.y-d.start)<4)return;
  drawOrder();if(!d.frame)d.frame=requestAnimationFrame(scrollOrder)
});
for(const event of ['pointerup','pointercancel','lostpointercapture']){
  orderBody.addEventListener(event,e=>{
    if(dragOrder?.id===e.pointerId)finishOrder(event==='pointerup')
  })
}
window.addEventListener('blur',()=>finishOrder(false));
orderBody.addEventListener('change',e=>{
  const shortcut=e.target.dataset.shortcut;
  if(shortcut){
    UI.shortcuts=UI.shortcuts.filter(k=>k!==shortcut);
    if(e.target.checked)UI.shortcuts.push(shortcut);
    uiSave();render();return
  }
  const key=e.target.dataset.count;if(!HOME_LIMITS.includes(key))return;
  if(e.target.value)UI.limits[key]=Number(e.target.value);else delete UI.limits[key];
  if(key==='resume'&&UI.home.resume)try{localStorage.setItem(resumeKey,JSON.stringify(recentIds()))}catch{}
  uiSave();render()
});
orderBody.addEventListener('keydown',e=>{
  const handle=e.target.closest('.grip');if(!handle||dragOrder)return;
  const order=UI[handle.dataset.order].order,i=order.indexOf(handle.dataset.key);
  const to={ArrowUp:i-1,ArrowDown:i+1,Home:0,End:order.length-1}[e.key];
  if(Number.isInteger(to)){e.preventDefault();saveOrder(handle,to,true)}
});
$('#cBody').addEventListener('change',e=>{const k=e.target.dataset.k;if(!k||e.target.type!=='checkbox')return;uiSet(k,e.target.checked);cApply(k)});
