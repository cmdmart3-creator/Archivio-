const SECS=[['all','Tutto l\'archivio'],['media','Foto'],['file','File'],['note','Note'],['rem','Promemoria'],['folder','Cartelle']];
const SWORD=['ruby','coral','rame','orange','yellow','sand','sage','mint','teal','sky','blue','indigo','violet','lavender','fucsia','pink','silver'];   // per tonalità
let cSel='all';
const CUSTOM_OPTIONS={
  layout:[['classic','Classico'],['fasce','Fasce']],
  num:[['dot','A puntini'],['jer','Pixel'],['sys','Classici'],['round','Round Pegs'],['tiny','Tiny5 Mono']],
  glowStyle:[['none','Nessuno'],['original','Originale'],['edge','Contorno sfumato']],
  edgeWidth:[['micro','Micro'],['ultra','Ultrasottile'],['thin','Sottile']],
  glowMotion:[['slow','Lento'],['normal','Normale'],['quick','Vivace'],['still','Fermo']],
  cols:[[3,'3'],[4,'4'],[5,'5']],sq:[[false,'Tondi'],[true,'Squadrati']],
  text:[[1,'Normale'],[1.1,'Grande'],[1.2,'Molto grande']],
  blur:[['off','No'],['lo','Tenue'],['n','Normale'],['hi','Forte']]
};
let cTab='style';
const CUSTOM_TABS=['style','home','app'];
const segH=(k,opts)=>'<div class="seg" role="group" aria-labelledby="setting-'+k+'" data-k="'+k+'">'+opts.map(([v,l])=>{const on=String(uiGet(k))===String(v);return '<button data-v="'+v+'" aria-pressed="'+on+'"'+(on?' class="on"':'')+'>'+l+'</button>'}).join('')+'</div>';
const swRow=(k,l,ctl)=>'<div class="cr" id="row-'+k+'"><span id="setting-'+k+'">'+l+'</span>'+ctl+'</div>';
const swInl=(k,l)=>'<label class="cr inl"><span>'+l+'</span><input type="checkbox" switch class="sw" data-k="'+k+'"'+(uiGet(k)?' checked':'')+'></label>';
function uiGet(k){return k.split('.').reduce((o,x)=>o&&o[x],UI)}
function uiSet(k,v){const ks=k.split('.'),last=ks.pop();let o=UI;ks.forEach(x=>o=o[x]);o[last]=v}
// anteprima: bottoni dedicati, selezionano soltanto (niente filtri né backup)
function cPrev(){
  return dash(true)+'<button type="button" data-sec="rem" aria-pressed="'+(cSel==='rem')+'" aria-label="Colore: Promemoria" class="dcard rp d-rem'+(cSel==='rem'?' sel':'')+'">'+ico('bell',20)+'<span class="lbl">Promemoria</span><span class="sub">per oggi</span></button>';
}
function cSwatches(){return SWORD.filter(id=>PAL[id]).map(id=>{const v=PAL[id];return '<button type="button" data-v="'+id+'" aria-label="'+esc(v[0])+'" aria-pressed="'+(UI.c[cSel]===id)+'"'+(UI.c[cSel]===id?' class="on"':'')+'><i class="swc" style="--g1:'+v[1]+';--g2:'+v[2]+';--g3:'+v[3]+'"></i>'+esc(v[0])+'</button>'}).join('')}
function cSelSync(){   // aggiorna selezione carta e riga colori senza ridisegnare
  $('#cPrev').querySelectorAll('[data-sec]').forEach(x=>{const on=x.dataset.sec===cSel;x.classList.toggle('sel',on);x.setAttribute('aria-pressed',on)});
  $('#cBody').querySelectorAll('.cColorSections [data-sec]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.sec===cSel)));
  $('#cBody').querySelectorAll('.sws button').forEach(x=>{const on=x.dataset.v===UI.c[cSel];x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});
  const n=$('#cSelN');if(n)n.textContent=SECS.find(([k])=>k===cSel)?.[1]||'';
  const name=$('#cColorName');if(name)name.textContent=PAL[UI.c[cSel]][0];
}
function cDots(){$('#cBody').querySelectorAll('.dord .dot').forEach(d=>d.style.setProperty('--sw',PAL[UI.c[d.dataset.dot]][4]))}
const gripLabel=(label,index,order)=>'Sposta '+label+', posizione '+(index+1)+' di '+order.length;
function grip(group,key,label,index,order){
  return '<button type="button" class="grip" data-order="'+group+'" data-key="'+key+'" aria-label="'+gripLabel(label,index,order)+'" aria-keyshortcuts="ArrowUp ArrowDown Home End"><svg width="22" height="20" viewBox="0 0 22 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M2 5h18M2 10h18M2 15h18"/></svg></button>'
}
const cGroup=(title,body,id='')=>'<section class="cBlock"'+(id?' id="'+id+'"':'')+'><h3 class="cgt">'+title+'</h3>'+body+'</section>';
function cTabSync(){
  $('#cTabs').querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.customTab===cTab)));
  $('#cBody').querySelectorAll('[data-custom-page]').forEach(el=>el.hidden=el.dataset.customPage!==cTab);
  $('#cPreviewDock').hidden=cTab!=='style';
}
function cSwitchTab(tab){
  if(!CUSTOM_TABS.includes(tab)||tab===cTab)return;
  finishOrder(false);cTab=tab;cTabSync();$('#cBody').scrollTop=0;sqRescan();
}
function cRender(fresh=false){
  const b=$('#cBody'),y=fresh?0:b.scrollTop,L={media:'Foto',file:'File',note:'Note'};
  const control=(k,label)=>swRow(k,label,segH(k,CUSTOM_OPTIONS[k]));
  const page=(key,body)=>'<div id="c-'+key+'" data-custom-page="'+key+'"'+(key===cTab?'':' hidden')+'>'+body+'</div>';
  const layout=cGroup('Layout e numeri','<div class="cgrp">'+control('layout','Layout della Home')+control('num','Stile dei numeri')+swInl('numScan','Scansione morbida dei numeri')+'</div>');
  const glow=cGroup('Bagliori dei riquadri','<div class="cgrp">'
    +control('glowStyle','Tipo di bagliore')+control('edgeWidth','Spessore del contorno')
    +'<div class="cr glowRange" id="cGlowIntensity"><label for="glowIntensity">Intensità <output id="glowIntensityValue" for="glowIntensity">'+UI.glowIntensity+'%</output></label><input id="glowIntensity" type="range" min="0" max="100" step="1" value="'+UI.glowIntensity+'" aria-describedby="glowZero"><small id="glowZero">0% = solo il bagliore dei riquadri spento</small></div>'
    +control('glowMotion','Movimento di bagliore e numeri')+swInl('rm','Riduci tutti i movimenti dell’app')+'</div>');
  const colorChoices='<div class="cColorSections" role="group" aria-label="Sezione da colorare">'+SECS.map(([key,label])=>'<button type="button" data-sec="'+key+'" aria-pressed="'+(cSel===key)+'"><i class="cColorDot" style="background:var(--'+key+'-c)"></i>'+label+'</button>').join('')+'</div>';
  const colors=cGroup('Colori dei riquadri','<div class="cgrp"><div class="cr sw2">'+colorChoices+'<div class="cPaletteHead"><span id="cSelN"></span><small id="cColorName"></small></div><div class="sws" role="group" aria-label="Colori disponibili">'+cSwatches()+'</div></div></div>','cColors');
  const cards=cGroup('Singoli riquadri','<p class="fn cHint">Scegli quali riquadri mostrare. Trascina Foto, File e Note per riordinarli.</p><p class="fn cHint" id="cCardsOff" hidden>Riquadri nascosti. Le scelte si vedranno quando riattivi “Riquadri principali”.</p>'
    +'<div class="cgrp" id="cCardOptions">'
    +'<div class="cr inl dord"><i class="dot" data-dot="all"></i><label class="dl" for="dash-all">Tutto l\'archivio</label><input type="checkbox" switch class="sw" data-k="dash.all" id="dash-all"'+(UI.dash.all?' checked':'')+'></div>'
    +UI.dash.order.map((k,n,a)=>'<div class="cr inl dord">'+grip('dash',k,L[k],n,a)+'<i class="dot" data-dot="'+k+'"></i><label class="dl" for="dash-'+k+'">'+L[k]+'</label><input type="checkbox" switch class="sw" data-k="dash.'+k+'" id="dash-'+k+'"'+(UI.dash[k]?' checked':'')+'></div>').join('')
    +'<div class="cr inl dord"><i class="dot" data-dot="folder"></i><label class="dl" for="dash-folder">Cartelle</label><input type="checkbox" switch class="sw" data-k="dash.folder" id="dash-folder"'+(UI.dash.folder?' checked':'')+'></div></div>');
  const sections=cGroup('Cosa mostrare nella Home','<p class="fn cHint">Attiva le sezioni, trascinale per ordinarle e scegli quanti elementi mostrare.</p><div class="cgrp">'
    +UI.home.order.map((k,n,a)=>{
      const label=k==='cards'?'Riquadri principali':HOME_LABELS[k];
      return '<div class="cr inl dord cHomeRow">'+grip('home',k,label,n,a)+'<div class="cHomeText"><label class="dl" for="home-'+k+'">'+label+'</label>'+limitControl(k)+'</div><input type="checkbox" switch class="sw" data-k="home.'+k+'" id="home-'+k+'"'+(UI.home[k]?' checked':'')+'></div>'
    }).join('')+'</div><p class="fn">Nascondere Raccolta non elimina i contenuti. Disattivare Riprendi cancella la cronologia delle ultime aperture.</p>');
  const photos=cGroup('Foto','<div class="cgrp">'+control('cols','Colonne della galleria')+control('sq','Angoli delle foto')+'</div>');
  const reading=cGroup('Testo e interfaccia','<div class="cgrp">'+control('text','Dimensione del testo')+control('blur','Sfocatura ai bordi')+'</div>');
  b.innerHTML=page('style',layout+glow+colors)
    +page('home',sections+cards+quickControls())
    +page('app',photos+reading)+'<div class="cgrp cResetGroup"><button class="cdanger" id="cReset">Ripristina tutte le impostazioni iniziali</button></div>';
  $('#cPrev').innerHTML=cPrev();cTabSync();cHomeSync();cGlowSync();cDots();cSelSync();b.scrollTop=y;
}
function cGlowSync(){
  const width=$('#row-edgeWidth');if(width)width.hidden=UI.glowStyle!=='edge';
  for(const id of ['#cGlowIntensity','#row-glowMotion']){const el=$(id);if(el)el.hidden=UI.glowStyle==='none'}
}
function cHomeSync(){
  if($('#quickChoices'))$('#quickChoices').hidden=!UI.home.quick;
  // Le preferenze dei riquadri restano modificabili anche quando sono nascosti.
  const off=$('#cCardsOff');if(off)off.hidden=UI.home.cards;
}
$('#cTabs').addEventListener('click',e=>{
  const tab=e.target.closest('[data-custom-tab]');if(tab)cSwitchTab(tab.dataset.customTab)
});
$('#cPrev').addEventListener('click',e=>{
  const sec=e.target.closest('[data-sec]');if(!sec)return;
  cSel=sec.dataset.sec;cSelSync();
  const body=$('#cBody');body.scrollTop+=$('#cColors').getBoundingClientRect().top-body.getBoundingClientRect().top-6;
});
window.addEventListener('storage',e=>{
  if(e.key!=='archivio.ui')return;
  finishOrder(false);
  UI=uiLoad();
  cApply(null,false);
  if($('#custom').classList.contains('on'))cRender()
});
function cApply(k,save=true){
  cHomeSync();cGlowSync();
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
  document.documentElement.classList.toggle('g-off',UI.glowStyle==='none'||UI.glowIntensity===0);
  if(e.type==='change')uiSave()
}
$('#cBody').addEventListener('input',cGlowInput);
$('#cBody').addEventListener('change',cGlowInput);
