const SECS=[['all','Tutto l\'archivio'],['media','Foto'],['file','File'],['note','Note'],['rem','Promemoria'],['folder','Cartelle']];
const SWORD=['ruby','fiamma','coral','rame','orange','yellow','lime','sand','sage','mint','teal','sky','blue','cobalto','indigo','violet','lavender','fucsia','pink','silver'];   // per tonalità
let cSel='all';
const CUSTOM_OPTIONS={
  layout:[['classic','Classico'],['fasce','Fasce'],['schedario','Schedario']],
  num:[['dot','A puntini'],['jer','Pixel'],['sys','Classici'],['round','Round Pegs'],['tiny','Tiny5 Mono'],['outfit','Outfit']].map(([v,l])=>[v,'<span class="nsam" aria-hidden="true">24</span>'+l]),
  edgeWidth:[['micro','Micro'],['ultra','Ultrasottile'],['thin','Sottile']],
  glowMotion:[['slow','Lento'],['normal','Normale'],['quick','Vivace'],['still','Fermo']],
  cols:[[3,'3'],[4,'4'],[5,'5']],sq:[[false,'Tondi'],[true,'Squadrati']],
  text:[[1,'Normale'],[1.1,'Grande'],[1.2,'Molto grande']],
  blur:[['off','No'],['lo','Tenue'],['n','Normale'],['hi','Forte']]
};
// Stile dei riquadri: un solo controllo (ex Temi ed ex Tipo di bagliore). Ogni stile applica il suo
// preset. Numeri e scansione restano sempre quelli scelti dall'utente.
const TILE_STYLES=[
  ['free','Libero',{glowMotion:'slow'}],
  ['minimal','Minimal',{glowIntensity:100,glowMotion:'normal'}],
  ['edge','Bordi neon',{glowIntensity:100,glowMotion:'normal'}],
  ['original','Neon',{glowIntensity:100,glowMotion:'quick',c:{all:'mint',media:'fucsia',file:'yellow',note:'pink',rem:'sky',folder:'indigo'}}]
];
function cStyleH(){return '<div class="cStyles" role="group" aria-label="Stile dei riquadri" data-k="glowStyle">'+TILE_STYLES.map(([id,name])=>{
  const on=UI.glowStyle===id;
  return '<button type="button" data-style="'+id+'" aria-pressed="'+on+'"'+(on?' class="on"':'')+'><i class="cStyleSw" data-sample="'+id+'" aria-hidden="true"></i>'+name+'</button>'}).join('')+'</div>'}
function cStyle(id){
  const st=TILE_STYLES.find(([k])=>k===id);if(!st)return;
  const {c,...rest}=st[2];
  Object.assign(UI,rest,{glowStyle:id});
  if(c)UI.c={...UI.c,...c};
  // Bordi neon usa i colori dell'utente; solo una palette tutta Argento (vecchio tema Minimal) torna ai colori iniziali.
  else if(id==='edge'&&Object.values(UI.c).every(v=>v==='silver'))UI.c={...UI0.c};
  // Nessun messaggio in basso: lo stile scelto si vede subito nell'anteprima.
  cApply();cRender()
}
let cOrdering=false;
let cTab='style';
const CUSTOM_TABS=['style','colors','numbers','home','app'];
const segH=(k,opts)=>'<div class="seg" role="group" aria-labelledby="setting-'+k+'" data-k="'+k+'">'+opts.map(([v,l])=>{const on=String(uiGet(k))===String(v);return '<button data-v="'+v+'" aria-pressed="'+on+'"'+(on?' class="on"':'')+'>'+l+'</button>'}).join('')+'</div>';
const swRow=(k,l,ctl)=>'<div class="cr" id="row-'+k+'"><span id="setting-'+k+'">'+l+'</span>'+ctl+'</div>';
const swInl=(k,l)=>'<label class="cr inl"><span>'+l+'</span><input type="checkbox" switch class="sw" data-k="'+k+'"'+(uiGet(k)?' checked':'')+'></label>';
function uiGet(k){return k.split('.').reduce((o,x)=>o&&o[x],UI)}
function uiSet(k,v){const ks=k.split('.'),last=ks.pop();let o=UI;ks.forEach(x=>o=o[x]);o[last]=v}
// anteprima: bottoni dedicati, selezionano soltanto (niente filtri né backup)
function cPrev(){
  return dash(true)+'<button type="button" data-sec="rem" aria-pressed="'+(cSel==='rem')+'" aria-label="Colore: Promemoria" class="dcard rp d-rem'+(cSel==='rem'?' sel':'')+'">'+ico('bell',20)+'<span class="lbl">Promemoria</span><span class="sub">per oggi</span></button>';
}
function cSwatches(){return SWORD.filter(id=>PAL[id]).map(id=>{const v=PAL[id];return '<button type="button" data-v="'+id+'" aria-label="'+esc(v[0])+'" aria-pressed="'+(UI.c[cSel]===id)+'"'+(UI.c[cSel]===id?' class="on"':'')+'><i class="swc" style="--g1:'+v[1]+';--g2:'+v[2]+'"></i>'+esc(v[0])+'</button>'}).join('')}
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
  $('#custom').dataset.tab=cTab;
  $('#cPreviewDock').hidden=cTab==='home'||cTab==='app';
  // Il ripristino riguarda tutto: compare una volta sola in Aspetto e nella Home.
  const reset=$('#cResetGroup');if(reset)reset.hidden=cTab!=='style'&&cTab!=='home';
}
function cSwitchTab(tab){
  if(!CUSTOM_TABS.includes(tab)||tab===cTab)return;
  finishOrder(false);cTab=tab;cTabSync();$('#cBody').scrollTop=0;sqRescan();
}
function cRender(fresh=false){
  const b=$('#cBody'),y=fresh?0:b.scrollTop,L={media:'Foto',file:'File',note:'Note'};
  const control=(k,label)=>swRow(k,label,segH(k,CUSTOM_OPTIONS[k]));
  const page=(key,body)=>'<div id="c-'+key+'" data-custom-page="'+key+'"'+(key===cTab?'':' hidden')+'>'+body+'</div>';
  const numbers=cGroup('Stile dei numeri','<div class="cgrp"><span id="setting-num" hidden>Stile dei numeri</span><div class="cr" id="row-num">'+segH('num',CUSTOM_OPTIONS.num)+'</div>'+swInl('numScan','Scansione morbida dei numeri')+'</div><p class="fn" id="cScanNote" hidden>Con Libero il riflesso nei numeri è sempre attivo. Per fermarlo scegli Movimento: Fermo.</p>');
  const layout=cGroup('Disposizione','<div class="cgrp">'+control('layout','Layout della Home')+'</div><p class="fn" id="cSchedNote" hidden>Scorri la Home per schiacciare i riquadri e tirali giù per riaprirli. Con Neon la luce si accende solo mentre si muovono.</p><p class="fn">Movimenti ridotti e dimensione del testo sono in Info e accessibilità.</p>');
  const glow=cGroup('Stile dei riquadri','<div class="cgrp">'
    +'<div class="cr" id="row-glowStyle">'+cStyleH()+'</div>'+control('edgeWidth','Spessore del contorno')
    +'<div class="cr glowRange" id="cGlowIntensity"><label for="glowIntensity">Intensità <output id="glowIntensityValue" for="glowIntensity">'+UI.glowIntensity+'%</output></label><input id="glowIntensity" type="range" min="0" max="100" step="1" value="'+UI.glowIntensity+'" ></div>'
    +control('glowMotion','Movimento di bagliore e numeri')+'</div>');
  const colorChoices='<div class="cColorSections" role="group" aria-label="Sezione da colorare">'+SECS.map(([key,label])=>'<button type="button" data-sec="'+key+'" aria-pressed="'+(cSel===key)+'"><i class="cColorDot" style="background:var(--'+key+'-c)"></i>'+label+'</button>').join('')+'</div>';
  const colors=cGroup('Colori dei riquadri','<div class="cgrp"><div class="cr sw2">'+colorChoices+'<div class="cPaletteHead"><span id="cSelN"></span><small id="cColorName"></small></div><div class="sws" role="group" aria-label="Colori disponibili">'+cSwatches()+'</div></div></div><p class="fn" id="cMinimalNote" hidden>Con Libero e Minimal i riquadri restano in bianco e nero; i colori valgono per promemoria, note e gli altri dettagli dell’app.</p><p class="fn" id="cNeonNote" hidden>Con Neon ogni riquadro della Home ha il bagliore del suo colore. Nelle cartelle la tinta cambia da sola, come nella ricerca.</p>','cColors');
  const cards=cGroup('Singoli riquadri','<p class="fn cHint">Scegli quali riquadri mostrare. Con Riordina puoi spostare Foto, File e Note.</p><p class="fn cHint" id="cCardsOff" hidden>Riquadri nascosti. Le scelte si vedranno quando riattivi “Riquadri principali”.</p>'
    +'<div class="cgrp" id="cCardOptions">'
    +'<div class="cr inl dord"><i class="dot" data-dot="all"></i><label class="dl" for="dash-all">Tutto l\'archivio</label><input type="checkbox" switch class="sw" data-k="dash.all" id="dash-all"'+(UI.dash.all?' checked':'')+'></div>'
    +UI.dash.order.map((k,n,a)=>'<div class="cr inl dord">'+grip('dash',k,L[k],n,a)+'<i class="dot" data-dot="'+k+'"></i><label class="dl" for="dash-'+k+'">'+L[k]+'</label><input type="checkbox" switch class="sw" data-k="dash.'+k+'" id="dash-'+k+'"'+(UI.dash[k]?' checked':'')+'></div>').join('')
    +'<div class="cr inl dord"><i class="dot" data-dot="folder"></i><label class="dl" for="dash-folder">Cartelle</label><input type="checkbox" switch class="sw" data-k="dash.folder" id="dash-folder"'+(UI.dash.folder?' checked':'')+'></div></div>');
  const sections=cGroup('Cosa mostrare nella Home','<p class="fn cHint">Attiva le sezioni e scegli quanti elementi mostrare.</p><div class="cgrp">'
    +UI.home.order.map((k,n,a)=>{
      const label=k==='cards'?'Riquadri principali':HOME_LABELS[k];
      return '<div class="cr inl dord cHomeRow">'+grip('home',k,label,n,a)+'<div class="cHomeText"><label class="dl" for="home-'+k+'">'+label+'</label>'+limitControl(k)+'</div><input type="checkbox" switch class="sw" data-k="home.'+k+'" id="home-'+k+'"'+(UI.home[k]?' checked':'')+'></div>'
    }).join('')+'</div><p class="fn">Nascondere Da smistare non elimina i contenuti. Disattivare Riprendi cancella la cronologia delle ultime aperture.</p>');
  const photos=cGroup('Foto','<div class="cgrp">'+control('cols','Colonne della galleria')+control('sq','Angoli delle foto')+'</div>');
  b.innerHTML=page('style',glow+layout)+page('colors',colors)+page('numbers',numbers)
    +page('home','<div class="cOrderBar"><span>'+(cOrdering?'Trascina le maniglie o usa le frecce della tastiera.':'Per cambiare l’ordine tocca Riordina.')+'</span><button type="button" id="cOrder" aria-pressed="'+cOrdering+'">'+(cOrdering?'Fine':'Riordina')+'</button></div>'+sections+cards+quickControls())
    +page('app',photos)+'<div class="cgrp cResetGroup" id="cResetGroup"><button class="cdanger" id="cReset">Ripristina tutte le impostazioni iniziali</button></div>';
  b.classList.toggle('cOrdering',cOrdering);$('#cPrev').innerHTML=cPrev();cTabSync();cHomeSync();cGlowSync();cDots();cSelSync();b.scrollTop=y;
}
function cGlowSync(){
  // Lo spessore vale per i contorni: Minimal e Bordi neon.
  const width=$('#row-edgeWidth');if(width)width.hidden=UI.glowStyle==='original'||UI.glowStyle==='free';
  // Libero non ha bagliore: l'intensità non avrebbe effetto e la scansione è sempre attiva.
  const free=UI.glowStyle==='free',glow=$('#cGlowIntensity');if(glow)glow.hidden=free;
  const scan=$('#cBody [data-k="numScan"]');if(scan)scan.closest('label').hidden=free;
  const scanNote=$('#cScanNote');if(scanNote)scanNote.hidden=!free;
  const note=$('#cMinimalNote');if(note)note.hidden=UI.glowStyle!=='minimal'&&!free;
  const sn=$('#cSchedNote');if(sn)sn.hidden=UI.layout!=='schedario';
  const neon=$('#cNeonNote');if(neon)neon.hidden=UI.glowStyle!=='original';
  $('#cBody').querySelectorAll('.cStyles [data-style]').forEach(x=>{const on=x.dataset.style===UI.glowStyle;x.classList.toggle('on',on);x.setAttribute('aria-pressed',String(on))});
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
  // Toccare un riquadro dell'anteprima porta ai suoi colori.
  cSel=sec.dataset.sec;cSelSync();cSwitchTab('colors');
});
function uiReload(){
  finishOrder(false);
  UI=uiLoad();
  cApply(null,false);
  if($('#custom').classList.contains('on'))cRender()
}
window.addEventListener('storage',e=>{if(e.key==='archivio.ui')uiReload()});
function cApply(k,save=true){
  cHomeSync();cGlowSync();
  featureButtons();
  if(!UI.home.resume&&(!k||k==='home.resume'))try{localStorage.removeItem(resumeKey)}catch(e){}
  if(filter==='loose'&&!UI.home.loose){filter='all';if(SEL.on)endSel()}
  if(save)uiSave();
  uiApply(UI);rowSize();sqRescan();if(k==='dash.'+filter&&UI.dash[filter]===false)filter='all';if(!k||k==='cols'||k==='layout'||k.startsWith('home')||k.startsWith('dash')){const p=$('#cPrev');if(p)p.innerHTML=cPrev();render()}else sched.sync()}   // il resto sono solo variabili CSS
let customOpener=null;
// Aspetto ha quattro schede; Home apre solo i contenuti della Home, senza schede.
function customMode(home){
  $('#custom').dataset.mode=home?'home':'look';$('#cTitle').textContent=home?'Home':'Aspetto';
  $('#cTabs').hidden=home
}
function openCustom(tab,opener){const home=tab==='home';customMode(home);cTab=home?'home':CUSTOM_TABS.includes(tab)?tab:cTab==='home'?'style':cTab;customOpener=opener||$('#bCustom');cOrdering=false;$('#settings').inert=true;cRender(true);const el=$('#custom');el.inert=false;el.classList.add('on');$('#cBack').focus({preventScroll:true})}
function closeCustom(){finishOrder(false);const el=$('#custom');if(!el.classList.contains('on'))return;if($('#settings').classList.contains('on'))$('#settings').inert=false;el.classList.remove('on');el.inert=true;if(!$('#settings').inert){setSummary();customOpener?.focus({preventScroll:true})}}
$('#bCustom').addEventListener('click',e=>openCustom('style',e.currentTarget));
$('#cBack').addEventListener('click',closeCustom);
$('#cBody').addEventListener('click',e=>{
  const sec=e.target.closest('[data-sec]');
  if(sec){cSel=sec.dataset.sec;cSelSync();return}
  const sw=e.target.closest('.sws button');
  if(sw){UI.c[cSel]=sw.dataset.v;cSelSync();cDots();cApply('c.'+cSel);return}
  const bt=e.target.closest('.seg button');
  if(bt){segPick(bt);return}
  const st=e.target.closest('[data-style]');if(st){cStyle(st.dataset.style);return}
  if(e.target.closest('#cOrder')){finishOrder(false);cOrdering=!cOrdering;cRender();$('#cOrder').focus({preventScroll:true});return}
  if(e.target.closest('#cReset')){ask({title:'Ripristina',n:null,sub:'colori e opzioni tornano come all\'inizio',ok:'Ripristina'}).then(ok=>{if(!ok)return;UI=JSON.parse(JSON.stringify(UI0));cSel='all';cApply();cRender()});return}
});
// La luminosità segue il dito senza ricostruire i riquadri o riavviare il glow.
function cGlowInput(e){
  if(e.target.id!=='glowIntensity')return;
  UI.glowIntensity=Number(e.target.value);
  $('#glowIntensityValue').textContent=UI.glowIntensity+'%';
  document.documentElement.style.setProperty('--glow-intensity',UI.glowIntensity/100);
  document.documentElement.classList.toggle('g-off',UI.glowIntensity===0);
  if(e.type==='change')uiSave()
}
$('#cBody').addEventListener('input',cGlowInput);
$('#cBody').addEventListener('change',cGlowInput);

function segPick(bt){
  const k=bt.parentElement.dataset.k;let v=bt.dataset.v;if(k==='cols'||k==='text')v=+v;else if(k==='sq')v=v==='true';uiSet(k,v);
  bt.parentElement.querySelectorAll('button').forEach(x=>{x.classList.toggle('on',x===bt);x.setAttribute('aria-pressed',String(x===bt))});
  cApply(k)
}
// Info e accessibilità: preferenze valide per tutta l'app.
function infoRender(){
  const control=(k,label)=>swRow(k,label,segH(k,CUSTOM_OPTIONS[k]));
  $('#infoControls').innerHTML=cGroup('Accessibilità','<div class="cgrp">'+swInl('rm','Riduci tutti i movimenti dell’app')+control('text','Dimensione del testo')+control('blur','Sfocatura ai bordi')+'</div>');
  $('#vVer').textContent='Archivio · versione '+VERSION
}
$('#pInfoBody').addEventListener('click',e=>{const bt=e.target.closest('.seg button');if(bt)segPick(bt)});
$('#pInfoBody').addEventListener('change',e=>{const k=e.target.dataset.k;if(!k||e.target.type!=='checkbox')return;uiSet(k,e.target.checked);cApply(k)});
