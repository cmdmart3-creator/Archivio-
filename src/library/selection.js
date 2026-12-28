/* ---------- preferiti ---------- */
async function setFav(ids){ // se sono già tutti preferiti li toglie, altrimenti li aggiunge
  const list=ids.map(id=>items.get(id)).filter(Boolean);if(!list.length){render();return}
  const on=!list.every(i=>i.fav),now=Date.now();let n=0;
  try{
    const changed=await changeItems(ids,it=>{
      if(!!it.fav===on)return false;
      if(on)it.fav=now;else delete it.fav;return true
    });n=changed.length
  }
  catch(e){render();toast('Non riesco a salvare: riprova');return}
  render();syncItemBtns();toast(on?(n>1?n+' elementi nei preferiti':'Aggiunto ai preferiti'):(n>1?n+' elementi tolti dai preferiti':'Tolto dai preferiti'));setTimeout(tgAuto,4000);
  if(n)return on
}
$('#vFav').addEventListener('click',async e=>{const b=e.currentTarget,id=vId;if(!id)return;const on=await setFav([id]);if(on!==undefined&&vId===id)favFx(b,id,on)});
$('#nbFav').addEventListener('click',async e=>{const b=e.currentTarget,id=nId;if(!id)return;const on=await setFav([id]);if(on!==undefined&&nId===id)favFx(b,id,on)});
$('#sFav').addEventListener('click',async()=>{const ids=[...SEL.ids];if(!ids.length)return;endSel(false);await setFav(ids)});

/* ---------- selezione multipla ---------- */
let lp=null,suppressClick=false;
// Tenendo premuto l'elemento si stringe; se si lascia prima, torna com'era.
function lpEnd(){if(!lp)return;clearTimeout(lp.t);lp.el.classList.remove('hold');lp=null}
// Elementi in vista con il loro riquadro. Si misura il contenitore: leggere una riga saltata da content-visibility obbligherebbe a impaginarla.
function selNear(){
  const near=[],away=new Map();
  for(const e of listEl.querySelectorAll(SELQ)){
    // Un blocco intero sopra lo schermo si salta senza misurarne gli elementi.
    const box=e.closest('.media,.group');
    if(box){if(!away.has(box))away.set(box,box.getBoundingClientRect().bottom<=0);if(away.get(box))continue}
    const r=(e.closest('.swr')||e).getBoundingClientRect();
    if(r.bottom>0&&r.top<innerHeight)near.push([e,r]);
    else if(r.top>innerHeight&&!e.closest('.favs,.pstrip'))break
  }
  return near
}
// I cerchietti sfumano quasi insieme, a partire dall'elemento scelto. Prima tutte le letture, poi le scritture.
function selIn(id){
  const near=selNear(),at=near.find(([e])=>selKey(e)===id)?.[1];
  for(const [e,r] of near){
    const m=e.querySelector('.mk');if(!m)continue;
    m.style.animationDelay=(at?Math.min(90,Math.round(Math.hypot(r.top-at.top,r.left-at.left)*.2)):0)+'ms';m.classList.add('mkin')
  }
  setTimeout(()=>listEl.querySelectorAll('.mkin').forEach(m=>{m.classList.remove('mkin');m.style.animationDelay=''}),400)
}
// Uscita: il disegno che segue ricrea gli elementi già a riposo, quindi da lì sfumano cerchietti e fondo e la foto torna grande.
let SELOUT=null;
const selShrink=e=>e.matches('.fcard')?e.querySelector('.fth'):e.matches('.row')?null:e;
function selLeave(){
  SELOUT=flowStill()?null:{at:performance.now(),was:new Map(selNear().filter(([e])=>e.querySelector('.mk')).map(([e])=>{
    const s=SEL.ids.has(selKey(e))&&selShrink(e);return [selKey(e),{on:SEL.ids.has(selKey(e)),scale:s?getComputedStyle(s).scale:''}]
  }))}
}
function selFade(){
  const out=SELOUT;if(!out||SEL.on)return;SELOUT=null;
  if(performance.now()-out.at>600)return;
  const o={duration:220,easing:FLOW_EASE};
  for(const [e] of selNear()){
    const was=out.was.get(selKey(e));if(!was)continue;
    const m=document.createElement('span');m.className='mk mkout'+(was.on?' on':'');m.setAttribute('aria-hidden','true');if(was.on)m.innerHTML=ico('check',14);
    e.append(m);m.animate([{opacity:1},{opacity:0}],{duration:160,easing:'ease-out',fill:'forwards'}).finished.catch(()=>{}).then(()=>m.remove());
    if(e.matches('.row')){e.querySelector('.chev')?.animate([{opacity:0},{}],o);if(was.on)e.animate([{backgroundColor:'rgba(10,132,255,.14)'},{}],o)}
    else if(was.scale&&was.scale!=='none')selShrink(e)?.animate([{scale:was.scale},{scale:1}],o)
  }
}
// Entrare in selezione cambia solo i cerchietti: ricreare un elenco lungo costerebbe secondi.
function selPaint(){
  listEl.querySelectorAll('.mkout').forEach(m=>m.remove());   // selezione ripresa mentre la precedente sfumava
  for(const el of listEl.querySelectorAll(SELQ)){
    const on=SEL.ids.has(selKey(el));let m=el.querySelector('.mk');
    if(!m){m=document.createElement('span');el.matches('.row')?el.lastElementChild.replaceWith(m):el.prepend(m)}
    el.classList.toggle('sel',on);el.setAttribute('aria-pressed',on);
    const cls='mk'+(on?' on':'');if(m.className!==cls){m.className=cls;m.innerHTML=on?ico('check',14):''}
  }
}
const listEl=$('#list'),SELQ='[data-id],[data-note],.folcard',selKey=e=>e.dataset.id||e.dataset.note||e.dataset.fopen;
// In Cartelle si scelgono le cartelle: l'unica azione è Elimina.
const selFold=()=>filter==='folders'&&!ARCH&&!TRASH;
listEl.addEventListener('keydown',e=>{
  const row=e.target.closest(SELQ);
  if(!row||e.key!==' '||SEL.on)return;
  e.preventDefault();startSel(selKey(row));$('#sAll').focus()
});
listEl.addEventListener('pointerdown',e=>{if(!e.swClosed)suppressClick=false;const t=e.target.closest(SELQ);if(!t||SEL.on)return;const id=selKey(t);lpEnd();t.classList.add('hold');lp={el:t,x:e.clientX,y:e.clientY,t:setTimeout(()=>{lpEnd();suppressClick=true;startSel(id)},450)}});
listEl.addEventListener('pointermove',e=>{if(lp&&Math.hypot(e.clientX-lp.x,e.clientY-lp.y)>8)lpEnd()});
['pointerup','pointercancel'].forEach(ev=>listEl.addEventListener(ev,lpEnd));
listEl.addEventListener('contextmenu',e=>e.preventDefault());
// Elementi della schermata: nella Home anche i Preferiti.
const selIds=()=>filter==='all'&&!ARCH&&!TRASH?[...new Set([...ORDER.fav,...ORDER.list])]:selFold()?fList().map(f=>f.id):ORDER.list;
// Il numero gira solo per le cifre cambiate, come nella Home (ui/accents.js); all'inizio di una selezione compare intero.
function selCount(first){const n=SEL.ids.size,ids=selIds(),full=ids.length>0&&ids.every(id=>SEL.ids.has(id)),fem=selFold();$('#sAll').textContent=full?(fem?'Nessuna':'Nessuno'):fem?'Tutte':'Tutti';$('#sAll').setAttribute('aria-label',full?'Deseleziona tutto':'Seleziona tutto');const c=$('#sCount'),was=first?undefined:c.querySelector('.cn')?.textContent;if(first||!n)ROLLS.get('sel')?.end();
  c.innerHTML=n===0?'Seleziona':'<span class="cn">'+n+'</span><span class="cw"> '+(fem?(n===1?'scelta':'scelte'):n===1?'scelto':'scelti')+'</span>';if(n)rollDigits(c.firstChild,'sel',was)}
function startSel(id){SW=null;swClose();$('#sBack').hidden=!TRASH;$('#sMore').hidden=TRASH||selFold();$('#sShare').hidden=selFold();$('#sMove').hidden=TRASH||selFold();$('#sArc').innerHTML=ico(ARCH?'restore':'archive',22)+'<span>'+(ARCH?'Ripristina':'Archivia')+'</span>';$('#sDel').setAttribute('aria-label',TRASH?'Elimina per sempre i selezionati':selFold()?'Elimina le cartelle selezionate':'Elimina selezionati');SEL.on=true;SEL.ids=new Set(id?[id]:[]);SELOUT=null;document.body.classList.add('selecting');$('#selbar').hidden=false;selCount(true);selPaint();if(id)selIn(id)}
const selMenu=dockMenu($('#sMore'),$('#sMenu'),()=>{
  if(!SEL.on||!SEL.ids.size)return false;
  $('#sZip').hidden=![...SEL.ids].every(id=>canUnzip(items.get(id)));
  $('#sFav').querySelector('span').textContent=[...SEL.ids].every(id=>items.get(id)?.fav)?'Togli dai preferiti':'Aggiungi ai preferiti'
});
// Con draw a false ridisegna l'azione che segue: un solo passaggio invece di due.
function endSel(draw=true){selMenu.close();if(SEL.on)selLeave();SEL.on=false;SEL.ids.clear();document.body.classList.remove('selecting');$('#selbar').hidden=true;document.body.classList.add('anim-bar');setTimeout(()=>document.body.classList.remove('anim-bar'),450);if(draw)render()}
function toggleSel(id){
  SEL.ids.has(id)?SEL.ids.delete(id):SEL.ids.add(id);selCount();const on=SEL.ids.has(id);
  const els=document.querySelectorAll('#list [data-id="'+CSS.escape(id)+'"],#list [data-note="'+CSS.escape(id)+'"],#list .folcard[data-fopen="'+CSS.escape(id)+'"]');if(!els.length){render();return}
  els.forEach(el=>{el.classList.toggle('sel',on);el.setAttribute('aria-pressed',on);const m=el.querySelector('.mk');if(m){m.classList.toggle('on',on);m.innerHTML=on?ico('check',14):'';m.classList.toggle('mkpop',on)}});
}
$('#sCancel').addEventListener('click',()=>endSel());
$('#sAll').addEventListener('click',()=>{
  const ids=selIds();
  SEL.ids=new Set(ids.every(id=>SEL.ids.has(id))?[]:ids);selCount();
  // Centinaia di miniature in movimento insieme rallenterebbero il telefono: oltre un certo numero cambiano subito.
  const many=ids.length>120;listEl.classList.toggle('bulk',many);selPaint();
  if(many)requestAnimationFrame(()=>requestAnimationFrame(()=>listEl.classList.remove('bulk')))
});
$('#sArc').addEventListener('click',async()=>{const ids=[...SEL.ids];if(!ids.length)return;const to=!ARCH;endSel(false);await toggleArchive(ids,to)});
$('#sBack').addEventListener('click',async()=>{const ids=[...SEL.ids];if(!ids.length)return;endSel(false);await restoreItems(ids)});
$('#sDel').addEventListener('click',async()=>{const ids=[...SEL.ids];if(!ids.length)return;if(TRASH){if(await destroyItems(ids))endSel();return}if(selFold()){if(await deleteFolders(ids)&&SEL.on)endSel();return}endSel(false);await removeItems(ids)});
$('#sZip').addEventListener('click',()=>{const ids=[...SEL.ids];if(!ids.length)return;if(UNZIPPING){toast('Attendi la fine dell\'estrazione in corso');return}endSel();unzipMany(ids)});
$('#sShare').addEventListener('click',async()=>{
  const ids=[...SEL.ids],button=$('#sShare'),files=[];
  if(!ids.length||button.disabled)return;
  button.disabled=true;
  try{
    for(const id of ids){
      const it=items.get(id);
      if(!it)throw Error();
      if(it.kind==='note'){
        const first=itemTitle(it).replace(/[\\/:*?"<>|#]/g,'').slice(0,40)||'Nota';
        files.push(new File([it.body||''],first+'.txt',{type:'text/plain'}))
      }else{
        const b=await get('blobs',id);
        if(!fitsBlob(b,it))throw Error();
        files.push(new File([b],it.name,{type:it.type||b.type||'application/octet-stream'}))
      }
    }
    // Non condividere una selezione incompleta o già annullata durante la lettura.
    if(!SEL.on||SEL.ids.size!==ids.length||!ids.every(id=>SEL.ids.has(id)))return;
    if(!navigator.share||!navigator.canShare?.({files})){toast('Condivisione dei file selezionati non disponibile qui');return}
    try{await navigator.share({files});endSel()}
    catch(e){if(e.name!=='AbortError')toast('Condivisione non riuscita. Riprova.')}
  }catch(e){toast('Impossibile leggere tutti gli elementi. Nessun file condiviso.')}
  finally{button.disabled=false}
});
