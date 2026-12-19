const SECS=[['all','Tutto l\'archivio'],['media','Foto'],['file','File'],['note','Note'],['rem','Promemoria'],['folder','Cartelle']];
const SWORD=['ruby','coral','rame','orange','yellow','sand','sage','mint','teal','sky','blue','indigo','violet','lavender','fucsia','pink','silver'];   // per tonalità
let cSel='all';
const CUSTOM_OPTIONS={
  layout:[['classic','Classico'],['aurora','Aurora'],['mosaico','Mosaico']],
  num:[['dot','A puntini'],['jer','Pixel'],['sys','Classici'],['round','Round Pegs'],['tiny','Tiny5 Mono']],
  glowStyle:[['original','Originale'],['nebula','Nebulosa'],['wave','Onda liquida'],['edge','Contorno luminoso']],
  glowMotion:[['slow','Lento'],['normal','Normale'],['quick','Vivace'],['still','Fermo']],
  cols:[[3,'3'],[4,'4'],[5,'5']],sq:[[false,'Tondi'],[true,'Squadrati']],
  text:[[1,'Normale'],[1.1,'Grande'],[1.2,'Molto grande']],
  blur:[['off','No'],['lo','Tenue'],['n','Normale'],['hi','Forte']]
};
const cLabel=k=>CUSTOM_OPTIONS[k].find(([v])=>v===uiGet(k))?.[1]||'';
function cPanelSummary(key){
  switch(key){
    case 'layout':return cLabel('layout')+' · '+cLabel('num');
    case 'glow':return UI.glowIntensity===0?'Bagliori spenti':cLabel('glowStyle')+' · '+UI.glowIntensity+'% · '+(UI.rm?'Movimento ridotto':cLabel('glowMotion'));
    case 'cards':return UI.home.cards?['all','media','file','note','folder'].filter(k=>UI.dash[k]).length+' di 5 visibili':'Riquadri nascosti';
    case 'sections':return UI.home.order.filter(k=>UI.home[k]).length+' di '+UI.home.order.length+' sezioni attive';
    case 'photos':return UI.cols+' colonne · '+cLabel('sq');
    case 'reading':return 'Testo '+cLabel('text').toLowerCase()+(UI.rm?' · Movimento ridotto':'');
  }
  return '';
}
function cSummarySync(){
  $('#cBody').querySelectorAll('[data-custom-summary]').forEach(el=>el.textContent=cPanelSummary(el.dataset.customSummary));
}
const segH=(k,opts)=>'<div class="seg" role="group" aria-labelledby="setting-'+k+'" data-k="'+k+'">'+opts.map(([v,l])=>{const on=String(uiGet(k))===String(v);return '<button data-v="'+v+'" aria-pressed="'+on+'"'+(on?' class="on"':'')+'>'+l+'</button>'}).join('')+'</div>';
const swRow=(k,l,ctl)=>'<div class="cr"><span id="setting-'+k+'">'+l+'</span>'+ctl+'</div>';
const swInl=(k,l)=>'<label class="cr inl"><span>'+l+'</span><input type="checkbox" switch class="sw" data-k="'+k+'"'+(uiGet(k)?' checked':'')+'></label>';
function uiGet(k){return k.split('.').reduce((o,x)=>o&&o[x],UI)}
function uiSet(k,v){const ks=k.split('.'),last=ks.pop();let o=UI;ks.forEach(x=>o=o[x]);o[last]=v}
// anteprima: bottoni dedicati, selezionano soltanto (niente filtri né backup)
function cPrev(){
  return dash(true)+'<button type="button" data-sec="rem" aria-pressed="'+(cSel==='rem')+'" aria-label="Colore: Promemoria" class="dcard rp d-rem'+(cSel==='rem'?' sel':'')+'">'+ico('bell',20)+'<span class="lbl">Promemoria</span><span class="sub">per oggi</span></button>';
}
function cSwatches(){return SWORD.filter(id=>PAL[id]).map(id=>{const v=PAL[id];return '<button type="button" data-v="'+id+'" aria-label="'+esc(v[0])+'" aria-pressed="'+(UI.c[cSel]===id)+'"'+(UI.c[cSel]===id?' class="on"':'')+'><i class="swc" style="--g1:'+v[1]+';--g2:'+v[2]+';--g3:'+v[3]+'"></i>'+esc(v[0])+'</button>'}).join('')}
function cSelSync(){   // aggiorna selezione carta e riga colori senza ridisegnare
  $('#cBody').querySelectorAll('.cprev [data-sec]').forEach(x=>{const on=x.dataset.sec===cSel;x.classList.toggle('sel',on);x.setAttribute('aria-pressed',on)});
  $('#cBody').querySelectorAll('.sws button').forEach(x=>{const on=x.dataset.v===UI.c[cSel];x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});
  const n=$('#cSelN');if(n)n.value=cSel;
}
function cDots(){$('#cBody').querySelectorAll('.dord .dot').forEach(d=>d.style.setProperty('--sw',PAL[UI.c[d.dataset.dot]][4]))}
const gripLabel=(label,index,order)=>'Sposta '+label+', posizione '+(index+1)+' di '+order.length;
function grip(group,key,label,index,order){
  return '<button type="button" class="grip" data-order="'+group+'" data-key="'+key+'" aria-label="'+gripLabel(label,index,order)+'" aria-keyshortcuts="ArrowUp ArrowDown Home End"><svg width="22" height="20" viewBox="0 0 22 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M2 5h18M2 10h18M2 15h18"/></svg></button>'
}
function cPanel(key,title,icon,body,open){
  return '<details class="csection" name="custom-section" data-custom-panel="'+key+'"'+(open?' open':'')+'>'
    +'<summary class="row">'+ico(icon)+'<span class="rt"><b>'+title+'</b><small data-custom-summary="'+key+'">'+cPanelSummary(key)+'</small></span>'+ico('chev',16).replace('<svg','<svg class="csectionChev"')+'</summary>'
    +'<div class="csectionBody">'+body+'</div></details>';
}
function cRender(fresh=false){
  const b=$('#cBody'),y=fresh?0:b.scrollTop,L={media:'Foto',file:'File',note:'Note'};
  const active=fresh?null:b.querySelector('.csection[open]')?.dataset.customPanel;
  const previewOpen=!fresh&&!!$('#cLivePreview')?.open;
  const countsOpen=!fresh&&!!$('#cBody .homeCounts:not(#quickChoices)')?.open;
  const quickOpen=!fresh&&!!$('#quickChoices')?.open;
  const control=(k,label)=>swRow(k,label,segH(k,CUSTOM_OPTIONS[k]));
  const panel=(key,title,icon,body)=>cPanel(key,title,icon,body,active===key);
  // L'anteprima è unica: si sposta fra Layout e Bagliori quando si apre la relativa sezione.
  const preview='<details class="cPreview" id="cLivePreview"'+(previewOpen?' open':'')+'>'
    +'<summary>Anteprima della Home '+ico('chev',16)+'</summary><div class="cprev" id="cPrev">'+cPrev()+'</div></details>';
  const slot=key=>'<div class="cPreviewSlot" data-preview-slot="'+key+'">'+((active==='layout'?'layout':'glow')===key?preview:'')+'</div>';
  const layout='<div class="cgrp">'+control('layout','Layout della Home')+control('num','Stile dei numeri')+'</div>'+slot('layout');
  const colors='<div class="cgrp">'
    +control('glowStyle','Tipo di bagliore')
    +'<div class="cr glowRange"><label for="glowIntensity">Intensità <output id="glowIntensityValue" for="glowIntensity">'+UI.glowIntensity+'%</output></label><input id="glowIntensity" type="range" min="0" max="100" step="1" value="'+UI.glowIntensity+'" aria-describedby="glowZero"><small id="glowZero">0% = bagliori spenti</small></div>'
    +control('glowMotion','Movimento')+'</div>'
    +'<h3 class="csub">Colori delle sezioni</h3><div class="cgrp"><div class="cr sw2"><label for="cSelN">Sezione da colorare</label><select id="cSelN" class="cColorSelect">'+SECS.map(([key,label])=>'<option value="'+key+'"'+(cSel===key?' selected':'')+'>'+label+'</option>').join('')+'</select><div class="sws">'+cSwatches()+'</div></div></div>'+slot('glow');
  const cards='<p class="fn cHint">Mostra i riquadri principali e trascina le maniglie per riordinare Foto, File e Note.</p>'
    +'<div class="cgrp">'+swInl('home.cards','Mostra i riquadri nella Home')
    +'<div class="cr inl dord"><i class="dot" data-dot="all"></i><label class="dl" for="dash-all">Tutto l\'archivio</label><input type="checkbox" switch class="sw" data-k="dash.all" id="dash-all"'+(UI.dash.all?' checked':'')+'></div>'
    +UI.dash.order.map((k,n,a)=>'<div class="cr inl dord">'+grip('dash',k,L[k],n,a)+'<i class="dot" data-dot="'+k+'"></i><label class="dl" for="dash-'+k+'">'+L[k]+'</label><input type="checkbox" switch class="sw" data-k="dash.'+k+'" id="dash-'+k+'"'+(UI.dash[k]?' checked':'')+'></div>').join('')
    +'<div class="cr inl dord"><i class="dot" data-dot="folder"></i><label class="dl" for="dash-folder">Cartelle</label><input type="checkbox" switch class="sw" data-k="dash.folder" id="dash-folder"'+(UI.dash.folder?' checked':'')+'></div></div>';
  const sections='<p class="fn cHint">Attiva le sezioni che vuoi vedere e trascina le maniglie per cambiarne la posizione.</p><div class="cgrp">'
    +UI.home.order.map((k,n,a)=>{
      const label=HOME_LABELS[k];
      return '<div class="cr inl dord">'+grip('home',k,label,n,a)+'<label class="dl" for="home-'+k+'">'+label+'</label><input type="checkbox" switch class="sw" data-k="home.'+k+'" id="home-'+k+'"'+(UI.home[k]?' checked':'')+'></div>'
    }).join('')+'</div>'+limitControls()+quickControls()
    +'<p class="fn">Nascondere Raccolta non elimina i contenuti. Disattivare Riprendi cancella la cronologia delle ultime aperture.</p>';
  const photos='<div class="cgrp">'+control('cols','Colonne della galleria')+control('sq','Angoli delle foto')+'</div>';
  const reading='<div class="cgrp">'+control('text','Dimensione del testo')+control('blur','Sfocatura ai bordi')+swInl('rm','Riduci tutti i movimenti')+'</div>';
  b.innerHTML='<h3 class="cgt">Home</h3>'
    +panel('layout','Layout e numeri','stack',layout)
    +panel('glow','Bagliori e colori','sliders',colors)
    +panel('cards','Riquadri','archive',cards)
    +panel('sections','Sezioni e accesso rapido','folder',sections)
    +'<h3 class="cgt">Aspetto generale</h3>'
    +panel('photos','Foto','img',photos)
    +panel('reading','Leggibilità e movimento','gear',reading)
    +'<div class="cgrp cResetGroup"><button class="cdanger" id="cReset">Ripristina le impostazioni iniziali</button></div>';
  if(countsOpen)$('#cBody .homeCounts:not(#quickChoices)').open=true;
  if(quickOpen)$('#quickChoices').open=true;
  cDots();cSelSync();b.scrollTop=y;
}
// Fallback per i browser che non supportano details[name] e anteprima condivisa.
$('#cBody').addEventListener('toggle',e=>{
  const section=e.target;if(!section.matches('.csection')||!section.open)return;
  finishOrder(false);
  $('#cBody').querySelectorAll('.csection[open]').forEach(el=>{if(el!==section)el.open=false});
  const slot=section.querySelector('.cPreviewSlot'),preview=$('#cLivePreview');
  if(slot&&preview&&!slot.contains(preview))slot.append(preview);
  // Quando il pannello precedente si richiude, non perdere la nuova testata fuori schermo.
  requestAnimationFrame(()=>{
    if(!section.open||!section.isConnected)return;
    const body=$('#cBody'),r=section.querySelector('summary').getBoundingClientRect(),box=body.getBoundingClientRect();
    if(r.top<box.top||r.bottom>box.bottom)body.scrollTop+=r.top-box.top-8;
  });
},true);
window.addEventListener('storage',e=>{
  if(e.key!=='archivio.ui')return;
  finishOrder(false);
  UI=uiLoad();
  cApply(null,false);
  if($('#custom').classList.contains('on'))cRender()
});
function cApply(k,save=true){
  if($('#quickChoices'))$('#quickChoices').hidden=!UI.home.quick;
  if(k==='home.cards')$('#cBody').querySelectorAll('input[data-k="home.cards"]').forEach(el=>el.checked=UI.home.cards);
  cSummarySync();
  featureButtons();
  if(!UI.home.resume&&(!k||k==='home.resume'))try{localStorage.removeItem(resumeKey)}catch(e){}
  if(['inbox','loose'].includes(filter)&&!UI.home[filter]){filter='all';if(SEL.on)endSel()}
  if(save)uiSave();
  uiApply(UI);sqRescan();if(k==='dash.'+filter&&UI.dash[filter]===false)filter='all';if(!k||k==='cols'||k.startsWith('home')||k.startsWith('dash')){const p=$('#cPrev');if(p)p.innerHTML=cPrev();render()}}   // il resto sono solo variabili CSS
function openCustom(){$('#settings').inert=true;cRender(true);const el=$('#custom');el.inert=false;el.classList.add('on');$('#cBack').focus({preventScroll:true})}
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
// La luminosità segue il dito senza ricostruire i riquadri o riavviare il glow.
function cGlowInput(e){
  if(e.target.id!=='glowIntensity')return;
  UI.glowIntensity=Number(e.target.value);
  $('#glowIntensityValue').textContent=UI.glowIntensity+'%';
  document.documentElement.style.setProperty('--glow-intensity',UI.glowIntensity/100);
  document.documentElement.classList.toggle('g-off',UI.glowIntensity===0);
  cSummarySync();
  if(e.type==='change')uiSave()
}
$('#cBody').addEventListener('change',e=>{if(e.target.id==='cSelN'){cSel=e.target.value;cSelSync()}});
$('#cBody').addEventListener('input',cGlowInput);
$('#cBody').addEventListener('change',cGlowInput);
