const ZONES=[['top','In alto'],['mid','Al centro'],['low','In basso']];
const SWORD=['ruby','fiamma','coral','rame','orange','yellow','lime','sand','sage','mint','teal','sky','blue','cobalto','indigo','violet','lavender','fucsia','pink','silver'];   // per tonalità
let cZone='top';
const CUSTOM_OPTIONS={
  'bg.kind':[['glass','Satinato'],['black','Nero']],
  'bg.amount':[['soft','Tenue'],['mid','Media'],['full','Intensa']],
  layout:[['classic','Classico'],['schedario','Schedario']],
  num:[['dot','A puntini'],['jer','Pixel'],['sys','Classici'],['round','Round Pegs'],['tiny','Tiny5 Mono'],['outfit','Outfit']].map(([v,l])=>[v,'<span class="nsam" aria-hidden="true">24</span>'+l]),
  cols:[[3,'3'],[4,'4'],[5,'5']],sq:[[false,'Tondi'],[true,'Squadrati']],
  text:[[1,'Normale'],[1.1,'Grande'],[1.2,'Molto grande']],
  blur:[['off','No'],['lo','Tenue'],['n','Normale'],['hi','Forte']]
};
let cOrdering=false;
let cTab='style';
const CUSTOM_TABS=['style','colors','numbers','home','app'];
const segH=(k,opts)=>'<div class="seg" role="group" aria-labelledby="setting-'+k+'" data-k="'+k+'">'+opts.map(([v,l])=>{const on=String(uiGet(k))===String(v);return '<button data-v="'+v+'" aria-pressed="'+on+'"'+(on?' class="on"':'')+'>'+l+'</button>'}).join('')+'</div>';
const swRow=(k,l,ctl)=>'<div class="cr" id="row-'+k+'"><span id="setting-'+k+'">'+l+'</span>'+ctl+'</div>';
const swInl=(k,l)=>'<label class="cr inl"><span>'+l+'</span><input type="checkbox" switch class="sw" data-k="'+k+'"'+(uiGet(k)?' checked':'')+'></label>';
function uiGet(k){return k.split('.').reduce((o,x)=>o&&o[x],UI)}
function uiSet(k,v){const ks=k.split('.'),last=ks.pop();let o=UI;ks.forEach(x=>o=o[x]);o[last]=v}
// anteprima: solo da guardare
function cPrev(){
  return dash(true)
}
function cSwatches(){
  const one=(id,name,style)=>'<button type="button" data-v="'+id+'" aria-label="'+esc(name)+'" aria-pressed="false"><i class="swc'+(id?'':' none')+'"'+style+'></i>'+esc(name)+'</button>';
  return one('','Nessuno','')+SWORD.filter(id=>PAL[id]).map(id=>one(id,PAL[id][0],' style="--g1:'+PAL[id][1]+';--g2:'+PAL[id][2]+'"')).join('')
}
function cZoneSync(){   // zona scelta e tinte, senza ridisegnare
  const b=$('#cBody'),press=(x,on)=>{x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)};
  b.querySelectorAll('[data-zone]').forEach(x=>{
    press(x,x.dataset.zone===cZone);
    x.querySelector('.cColorDot').style.background=PAL[UI.bg[x.dataset.zone]]?.[4]||'';
  });
  b.querySelectorAll('.sws button').forEach(x=>press(x,x.dataset.v===UI.bg[cZone]));
  const name=$('#cColorName');if(name)name.textContent=PAL[UI.bg[cZone]]?.[0]||'Nessuno';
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
  const numbers=cGroup('Stile dei numeri','<div class="cgrp"><span id="setting-num" hidden>Stile dei numeri</span><div class="cr" id="row-num">'+segH('num',CUSTOM_OPTIONS.num)+'</div>'+'</div>');
  const layout=cGroup('Disposizione','<div class="cgrp">'+control('layout','Layout della Home')+'</div><p class="fn" id="cSchedNote" hidden>Scorri la Home per schiacciare i riquadri e tirali giù per riaprirli.</p><p class="fn">Movimenti ridotti e dimensione del testo sono in Info e accessibilità.</p>');
  const zones='<div class="cColorSections" role="group" aria-label="Zona dello sfondo">'+ZONES.map(([key,label])=>'<button type="button" data-zone="'+key+'" aria-pressed="false"><i class="cColorDot"></i>'+label+'</button>').join('')+'</div>';
  const colors=cGroup('Sfondo','<div class="cgrp">'+control('bg.kind','Sfondo della pagina')+'</div>')+'<div id="cTints">'+cGroup('Colori dello sfondo','<div class="cgrp">'+control('bg.amount','Intensità')+swInl('bg.move','Sfondo animato')+'<div class="cr sw2">'+zones+'<div class="cPaletteHead"><span>Tinta</span><small id="cColorName"></small></div><div class="sws" role="group" aria-label="Tinte disponibili">'+cSwatches()+'</div></div></div><p class="fn">Scegli una zona e la sua tinta: puoi combinarne fino a tre. Con Nessuno la zona resta grigia.</p><p class="fn" id="cMoveNote" hidden>Lo sfondo resta fermo finché in Info e accessibilità è attivo “Riduci tutti i movimenti dell’app”.</p>','cColors')+'</div>';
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
  b.innerHTML=page('style',layout)+page('colors',colors)+page('numbers',numbers)
    +page('home','<div class="cOrderBar"><span>'+(cOrdering?'Trascina le maniglie o usa le frecce della tastiera.':'Per cambiare l’ordine tocca Riordina.')+'</span><button type="button" id="cOrder" aria-pressed="'+cOrdering+'">'+(cOrdering?'Fine':'Riordina')+'</button></div>'+sections+cards+quickControls())
    +page('app',photos)+'<div class="cgrp cResetGroup" id="cResetGroup"><button class="cdanger" id="cReset">Ripristina tutte le impostazioni iniziali</button></div>';
  b.classList.toggle('cOrdering',cOrdering);$('#cPrev').innerHTML=cPrev();cTabSync();cHomeSync();cLayoutSync();cDots();cZoneSync();b.scrollTop=y;
}
function cLayoutSync(){const t=$('#cTints');if(t)t.hidden=UI.bg.kind==='black';const m=$('#cMoveNote');if(m)m.hidden=!(UI.bg.move&&UI.rm);const n=$('#cSchedNote');if(n)n.hidden=UI.layout!=='schedario'}
function cHomeSync(){
  if($('#quickChoices'))$('#quickChoices').hidden=!UI.home.quick;
  // Le preferenze dei riquadri restano modificabili anche quando sono nascosti.
  const off=$('#cCardsOff');if(off)off.hidden=UI.home.cards;
}
$('#cTabs').addEventListener('click',e=>{
  const tab=e.target.closest('[data-custom-tab]');if(tab)cSwitchTab(tab.dataset.customTab)
});
function uiReload(){
  finishOrder(false);
  UI=uiLoad();
  cApply(null,false);
  if($('#custom').classList.contains('on'))cRender()
}
window.addEventListener('storage',e=>{if(e.key==='archivio.ui')uiReload()});
function cApply(k,save=true){
  cHomeSync();cLayoutSync();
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
  const zone=e.target.closest('[data-zone]');
  if(zone){cZone=zone.dataset.zone;cZoneSync();return}
  const sw=e.target.closest('.sws button');
  if(sw){UI.bg[cZone]=sw.dataset.v;cZoneSync();cApply('bg');return}
  const bt=e.target.closest('.seg button');
  if(bt){segPick(bt);return}
  if(e.target.closest('#cOrder')){finishOrder(false);cOrdering=!cOrdering;cRender();$('#cOrder').focus({preventScroll:true});return}
  if(e.target.closest('#cReset')){ask({title:'Ripristina',n:null,sub:'sfondo e opzioni tornano come all\'inizio',ok:'Ripristina'}).then(ok=>{if(!ok)return;UI=JSON.parse(JSON.stringify(UI0));cZone='top';cApply();cRender()});return}
});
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
