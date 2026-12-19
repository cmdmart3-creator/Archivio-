const SECS=[['all','Tutto l\'archivio'],['media','Foto'],['file','File'],['note','Note'],['rem','Promemoria'],['folder','Cartelle']];
const SWORD=['ruby','coral','rame','orange','yellow','sand','sage','mint','teal','sky','blue','indigo','violet','lavender','fucsia','pink','silver'];   // per tonalità
let cSel='all';
const segH=(k,opts)=>'<div class="seg" role="group" aria-labelledby="setting-'+k+'" data-k="'+k+'">'+opts.map(([v,l])=>{const on=String(uiGet(k))===String(v);return '<button data-v="'+v+'" aria-pressed="'+on+'"'+(on?' class="on"':'')+'>'+l+'</button>'}).join('')+'</div>';
const swRow=(k,l,ctl)=>'<div class="cr"><span id="setting-'+k+'">'+l+'</span>'+ctl+'</div>';
const swInl=(k,l)=>'<label class="cr inl"><span>'+l+'</span><input type="checkbox" switch class="sw" data-k="'+k+'"'+(uiGet(k)?' checked':'')+'></label>';
function uiGet(k){return k.split('.').reduce((o,x)=>o&&o[x],UI)}
function uiSet(k,v){const ks=k.split('.'),last=ks.pop();let o=UI;ks.forEach(x=>o=o[x]);o[last]=v}
// anteprima: bottoni dedicati, selezionano soltanto (niente filtri né backup)
function cPrev(){
  const all=liveItems().filter(i=>!i.archived&&!i.note),cnt=f=>all.filter(f).length,lb=k=>SECS.find(x=>x[0]===k)[1];
  const cd=(k,cls,n,sub)=>'<button type="button"'+' data-sec="'+k+'" aria-pressed="'+(cSel===k)+'" aria-label="Colore: '+esc(lb(k))+'" class="dcard '+cls+(cSel===k?' sel':'')+'"><span class="lbl">'+esc(lb(k))+'</span><span><span class="num">'+pad2(n)+'</span><span class="sub" style="display:block">'+sub+'</span></span></button>';
  return '<div class="dash" style="--n:3"><button type="button" data-sec="all" aria-pressed="'+(cSel==='all')+'" aria-label="Colore: Tutto l\'archivio" class="dcard wide d-all'+(cSel==='all'?' sel':'')+'"><span class="top2"><span class="lbl">Tutto l\'archivio</span></span><span><span class="num">'+pad2(all.length)+'</span><span class="sub" style="display:block">elementi</span></span></button>'
   +cd('media','d-media',cnt(isMedia),'foto e video')+cd('file','d-file',cnt(isFile),'documenti')+cd('note','d-note',cnt(i=>i.kind==='note'),'note')+'</div>'
   +'<button type="button" data-sec="rem" aria-pressed="'+(cSel==='rem')+'" aria-label="Colore: Promemoria" class="dcard rp d-rem'+(cSel==='rem'?' sel':'')+'">'+ico('bell',20)+'<span class="lbl">Promemoria</span><span class="sub">per oggi</span></button>'
   +'<button type="button" data-sec="folder" aria-pressed="'+(cSel==='folder')+'" aria-label="Colore: Cartelle" class="dcard rp d-folder'+(cSel==='folder'?' sel':'')+'">'+ico('folder',20)+'<span class="lbl">Cartelle</span><span class="sub">raccolte</span></button>';
}
function cSwatches(){return SWORD.filter(id=>PAL[id]).map(id=>{const v=PAL[id];return '<button type="button" data-v="'+id+'" aria-label="'+esc(v[0])+'" aria-pressed="'+(UI.c[cSel]===id)+'"'+(UI.c[cSel]===id?' class="on"':'')+'><i class="swc" style="--g1:'+v[1]+';--g2:'+v[2]+';--g3:'+v[3]+'"></i>'+esc(v[0])+'</button>'}).join('')}
function cSelSync(){   // aggiorna selezione carta e riga colori senza ridisegnare
  $('#cBody').querySelectorAll('.cprev [data-sec]').forEach(x=>{const on=x.dataset.sec===cSel;x.classList.toggle('sel',on);x.setAttribute('aria-pressed',on)});
  $('#cBody').querySelectorAll('.sws button').forEach(x=>{const on=x.dataset.v===UI.c[cSel];x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});
  const n=$('#cSelN');if(n)n.textContent=SECS.find(x=>x[0]===cSel)[1];
  const row=$('#cBody .sws'),on=row&&row.querySelector('button.on');if(on)row.scrollTo({left:on.offsetLeft-(row.clientWidth-on.offsetWidth)/2,behavior:'smooth'});   // colore scelto sempre visibile
}
function cDots(){$('#cBody').querySelectorAll('.dord .dot').forEach(d=>d.style.setProperty('--sw',PAL[UI.c[d.dataset.dot]][4]))}
const gripLabel=(label,index,order)=>'Sposta '+label+', posizione '+(index+1)+' di '+order.length;
function grip(group,key,label,index,order){
  return '<button type="button" class="grip" data-order="'+group+'" data-key="'+key+'" aria-label="'+gripLabel(label,index,order)+'" aria-keyshortcuts="ArrowUp ArrowDown Home End"><svg width="22" height="20" viewBox="0 0 22 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M2 5h18M2 10h18M2 15h18"/></svg></button>'
}
function cRender(){
  const b=$('#cBody'),y=b.scrollTop,L={media:'Foto',file:'File',note:'Note'};
  b.innerHTML='<h3 class="cgt">Colori</h3><div class="cprev" id="cPrev">'+cPrev()+'</div>'
  +'<div class="cgrp"><div class="cr sw2"><span class="csn">Colore di <b id="cSelN"></b></span><div class="sws">'+cSwatches()+'</div></div></div><p class="fn">Tocca una card per scegliere cosa colorare.</p>'
  +'<h3 class="cgt">Sezioni della Home</h3><div class="cgrp">'
  +UI.home.order.map((k,n,a)=>{
    const label=HOME_LABELS[k];
    return '<div class="cr inl dord">'+grip('home',k,label,n,a)+'<label class="dl" for="home-'+k+'">'+label+'</label><input type="checkbox" switch class="sw" data-k="home.'+k+'" id="home-'+k+'"'+(UI.home[k]?' checked':'')+'></div>'
  }).join('')+'</div><p class="fn">Raccolta conserva file e appunti da sistemare. Disattivarla nasconde la sezione e mantiene i contenuti. Riprendi ricorda le ultime aperture su questo dispositivo e cancella la cronologia quando lo disattivi.</p>'
  +limitControls()+quickControls()
  +'<h3 class="cgt">Riquadri</h3><div class="cgrp">'
  +'<div class="cr inl dord"><i class="dot" data-dot="all"></i><label class="dl" for="dash-all">Tutto l\'archivio</label><input type="checkbox" switch class="sw" data-k="dash.all" id="dash-all"'+(UI.dash.all?' checked':'')+'></div>'
  +UI.dash.order.map((k,n,a)=>'<div class="cr inl dord">'+grip('dash',k,L[k],n,a)+'<i class="dot" data-dot="'+k+'"></i><label class="dl" for="dash-'+k+'">'+L[k]+'</label><input type="checkbox" switch class="sw" data-k="dash.'+k+'" id="dash-'+k+'"'+(UI.dash[k]?' checked':'')+'></div>').join('')
  +'<div class="cr inl dord"><i class="dot" data-dot="folder"></i><label class="dl" for="dash-folder">Cartelle</label><input type="checkbox" switch class="sw" data-k="dash.folder" id="dash-folder"'+(UI.dash.folder?' checked':'')+'></div>'
  +swRow('num','Numeri',segH('num',[['dot','A puntini'],['jer','Pixel'],['sys','Classici'],['round','Round Pegs'],['tiny','Tiny5 Mono']]))+'</div><p class="fn">Trascina le tre linee a sinistra per cambiare l’ordine.</p>'
  +'<h3 class="cgt">Foto</h3><div class="cgrp">'+swRow('cols','Colonne',segH('cols',[[3,'3'],[4,'4'],[5,'5']]))+swRow('sq','Angoli',segH('sq',[[false,'Tondi'],[true,'Squadrati']]))+'</div>'
  +'<h3 class="cgt">Movimento</h3><div class="cgrp">'+swRow('glow','Bagliori',segH('glow',[['vivid','Vivaci'],['soft','Tenui'],['still','Fermi']]))+swInl('rm','Riduci i movimenti')+'</div>'
  +'<h3 class="cgt">Leggibilità</h3><div class="cgrp">'+swRow('text','Dimensione testo',segH('text',[[1,'Normale'],[1.1,'Grande'],[1.2,'Molto grande']]))+swRow('blur','Sfocatura ai bordi',segH('blur',[['off','No'],['lo','Tenue'],['n','Normale'],['hi','Forte']]))+'</div>'
  +'<div class="cgrp" style="margin-top:26px"><button class="cdanger" id="cReset">Ripristina le impostazioni iniziali</button></div>';
  cDots();cSelSync();b.scrollTop=y;
}
window.addEventListener('storage',e=>{
  if(e.key!=='archivio.ui')return;
  finishOrder(false);
  UI=uiLoad();
  cApply(null,false);
  if($('#custom').classList.contains('on'))cRender()
});
function cApply(k,save=true){
  if($('#quickChoices'))$('#quickChoices').hidden=!UI.home.quick;
  featureButtons();
  if(!UI.home.resume&&(!k||k==='home.resume'))try{localStorage.removeItem(resumeKey)}catch(e){}
  if(['inbox','loose'].includes(filter)&&!UI.home[filter]){filter='all';if(SEL.on)endSel()}
  if(save)uiSave();
  uiApply(UI);sqRescan();if(k==='dash.'+filter&&UI.dash[filter]===false)filter='all';if(!k||k==='cols'||k.startsWith('home')||k.startsWith('dash')){const p=$('#cPrev');if(p)p.innerHTML=cPrev();render()}}   // il resto sono solo variabili CSS
function openCustom(){$('#settings').inert=true;cRender();const el=$('#custom');el.inert=false;el.classList.add('on');$('#cBack').focus({preventScroll:true})}
function closeCustom(){finishOrder(false);const el=$('#custom');if(!el.classList.contains('on'))return;if($('#settings').classList.contains('on'))$('#settings').inert=false;el.classList.remove('on');el.inert=true;if(!$('#settings').inert)$('#bCustom').focus({preventScroll:true})}
$('#bCustom').addEventListener('click',openCustom);
$('#cBack').addEventListener('click',closeCustom);
$('#cBody').addEventListener('click',e=>{
  const sec=e.target.closest('[data-sec]');
  if(sec){cSel=sec.dataset.sec;cSelSync();return}
  const sw=e.target.closest('.sws button');
  if(sw){UI.c[cSel]=sw.dataset.v;cSelSync();cDots();cApply('c.'+cSel);return}
  const bt=e.target.closest('.seg button');
  if(bt){const k=bt.parentElement.dataset.k;let v=bt.dataset.v;if(k==='cols'||k==='text')v=+v;else if(k==='sq')v=v==='true';uiSet(k,v);
    bt.parentElement.querySelectorAll('button').forEach(x=>{x.classList.toggle('on',x===bt);x.setAttribute('aria-pressed',String(x===bt))});
    cApply(k);return}
  if(e.target.closest('#cReset')){ask({title:'Ripristina',n:null,sub:'colori e opzioni tornano come all\'inizio',ok:'Ripristina'}).then(ok=>{if(!ok)return;UI=JSON.parse(JSON.stringify(UI0));cSel='all';cApply();cRender()});return}
});
