const ZONES=[['top','In alto'],['mid','Al centro'],['low','In basso']];
const SWORD=['ruby','fiamma','coral','rame','orange','yellow','lime','sand','sage','mint','teal','sky','blue','cobalto','indigo','violet','lavender','fucsia','pink','silver'];   // per tonalità
const BGWORD=[...SWORD.filter(id=>id!=='silver'),'silver','grigio','grafite','nero'];   // i neutri in fondo, accanto a Nessuno
const BGSETS=[['Rossi','ruby','fiamma','coral'],['Oceano','sky','cobalto','teal'],['Tramonto','fucsia','coral','orange'],['Bosco','mint','sage','teal'],['Viola','violet','fucsia','indigo']];
let cZone='top';
const CUSTOM_OPTIONS={
  'bg.kind':[['glass','Satinato'],['black','Nero']],
  'bg.amount':[['soft','Tenue'],['mid','Media'],['full','Intensa']],
  num:[['dot','A puntini'],['jer','Pixel'],['sys','Classici'],['round','Round Pegs'],['tiny','Tiny5 Mono'],['outfit','Outfit']].map(([v,l])=>[v,'<span class="nsam" aria-hidden="true">24</span>'+l]),
  cols:[[3,'3'],[4,'4'],[5,'5']],sq:[[false,'Tondi'],[true,'Squadrati']],
  text:[[1,'Normale'],[1.1,'Grande'],[1.2,'Molto grande']],
  rm:[['auto','Sistema'],['off','Completi'],['on','Ridotti']],
  blur:[['off','No'],['lo','Tenue'],['n','Normale'],['hi','Forte']]
};
let cOrdering=false;
let cTab='colors';
const CUSTOM_TABS=['colors','numbers','home','app'];
const segH=(k,opts)=>'<div class="seg" role="group" aria-labelledby="setting-'+k+'" data-k="'+k+'">'+opts.map(([v,l])=>{const on=String(uiGet(k))===String(v);return '<button data-v="'+v+'" aria-pressed="'+on+'"'+(on?' class="on"':'')+'>'+l+'</button>'}).join('')+'</div>';
const swRow=(k,l,ctl)=>'<div class="cr" id="row-'+k+'"><span id="setting-'+k+'">'+l+'</span>'+ctl+'</div>';
const swInl=(k,l)=>'<label class="cr inl"><span>'+l+'</span><input type="checkbox" switch class="sw" data-k="'+k+'"'+(uiGet(k)?' checked':'')+'></label>';
function uiGet(k){return k.split('.').reduce((o,x)=>o&&o[x],UI)}
function uiSet(k,v){const ks=k.split('.'),last=ks.pop();let o=UI;ks.forEach(x=>o=o[x]);o[last]=v}
function cSwatches(){
  const one=(id,name,style)=>'<button type="button" data-v="'+id+'" aria-label="'+esc(name)+'" aria-pressed="false"'+(id?'':' class="none"')+style+'></button>';
  return BGWORD.map(id=>one(id,PAL[id][0],' style="--tint:'+PAL[id][4]+'"')).join('')+one('','Nessuno','')
}
function cZoneSync(){   // zona scelta e tinte, senza ridisegnare
  const b=$('#cBody'),press=(x,on)=>{x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)};
  b.querySelectorAll('[data-zone]').forEach(x=>press(x,x.dataset.zone===cZone));
  b.querySelectorAll('[data-set]').forEach(x=>press(x,ZONES.every(([k],i)=>UI.bg[k]===BGSETS[x.dataset.set][i+1])));
  b.querySelectorAll('.sws button').forEach(x=>press(x,x.dataset.v===UI.bg[cZone]));
  const name=$('#cColorName');if(name)name.textContent=ZONES.find(([k])=>k===cZone)[1]+': '+(PAL[UI.bg[cZone]]?.[0]||'Nessuno');
}
const gripLabel=(label,index,order)=>'Sposta '+label+', posizione '+(index+1)+' di '+order.length;
function grip(group,key,label,index,order){
  return '<button type="button" class="grip" data-order="'+group+'" data-key="'+key+'" aria-label="'+gripLabel(label,index,order)+'" aria-keyshortcuts="ArrowUp ArrowDown Home End"><svg width="22" height="20" viewBox="0 0 22 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M2 5h18M2 10h18M2 15h18"/></svg></button>'
}
const cGroup=(title,body,id='')=>'<section class="cBlock"'+(id?' id="'+id+'"':'')+'><h3 class="cgt">'+title+'</h3>'+body+'</section>';
const cSet=(title,body,id='')=>'<section class="cSet"><h3'+(id?' id="setting-'+id+'"':'')+'>'+title+'</h3>'+body+'</section>';   // gruppo della scheda Sfondo
function cTabSync(){
  $('#cTabs').querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.customTab===cTab)));
  $('#cBody').querySelectorAll('[data-custom-page]').forEach(el=>el.hidden=el.dataset.customPage!==cTab);
  $('#custom').dataset.tab=cTab;
  $('#cPreviewDock').hidden=cTab==='home'||cTab==='app';
  // Il ripristino riguarda tutto: compare una volta sola in Aspetto e nella Home.
  const reset=$('#cResetGroup');if(reset)reset.hidden=cTab!=='colors'&&cTab!=='home';
}
function cSwitchTab(tab){
  if(!CUSTOM_TABS.includes(tab)||tab===cTab)return;
  const way=Math.sign(CUSTOM_TABS.indexOf(tab)-CUSTOM_TABS.indexOf(cTab));
  finishOrder(false);cTab=tab;cTabSync();$('#cBody').scrollTop=0;sqRescan();
  if(!flowStill())$('#c-'+tab).animate([{opacity:0,transform:'translateX('+way*28+'px)'},{}],{duration:240,easing:FLOW_EASE});
}
function cRender(fresh=false){
  const b=$('#cBody'),y=fresh?0:b.scrollTop,L={media:'Media',file:'File',folder:'Cartelle',fav:'Preferiti'};
  const control=(k,label)=>swRow(k,label,segH(k,CUSTOM_OPTIONS[k]));
  const page=(key,body)=>'<div id="c-'+key+'" data-custom-page="'+key+'"'+(key===cTab?'':' hidden')+'>'+body+'</div>';
  const numbers=cGroup('Stile dei numeri','<div class="cgrp"><span id="setting-num" hidden>Stile dei numeri</span><div class="cr">'+segH('num',CUSTOM_OPTIONS.num)+'</div>'+'</div>');
  const pick=(k,label)=>cSet(label,segH(k,CUSTOM_OPTIONS[k]),k);
  const sets='<div class="cSets" role="group" aria-label="Combinazioni di tinte">'+BGSETS.map(([name,...ids],i)=>'<button type="button" data-set="'+i+'" aria-pressed="false"><i style="background:linear-gradient('+ids.map(id=>PAL[id][4]).join()+')"></i>'+name+'</button>').join('')+'</div>';
  const zones='<div class="seg cColorSections" role="group" aria-label="Zona dello sfondo">'+ZONES.map(([key,label])=>'<button type="button" data-zone="'+key+'" aria-pressed="false">'+label+'</button>').join('')+'</div>';
  const colors=pick('bg.kind','Sfondo della pagina')+'<div id="cTints">'+cSet('Combinazioni',sets)
    +cSet('Tinta di ogni zona',zones+'<div class="sws" role="group" aria-label="Tinte disponibili">'+cSwatches()+'</div><small id="cColorName" aria-live="polite"></small>')
    +pick('bg.amount','Intensità')+'<div class="cSet">'+swInl('bg.move','Sfondo animato')+'</div>'
    +'<p class="fn">Le tinte colorano tutto lo sfondo, sfumando da una zona all’altra. Con Nero la zona è nera piena, con Nessuno resta grigia. Senza nessun colore lo sfondo diventa tutto nero.</p><p class="fn" id="cMoveNote" hidden>Ora lo sfondo resta fermo perché i movimenti sono ridotti: puoi cambiarlo in Info e accessibilità, alla voce Movimenti.</p></div>';
  const cards=cGroup('Singoli riquadri','<p class="fn cHint">Scegli quali riquadri mostrare. Con Riordina puoi cambiarne l’ordine.</p><p class="fn cHint" id="cCardsOff" hidden>Riquadri nascosti. Le scelte si vedranno quando riattivi “Riquadri principali”.</p>'
    +'<div class="cgrp">'
    +'<div class="cr inl dord"><label class="dl" for="dash-all">Tutto l\'archivio</label><input type="checkbox" switch class="sw" data-k="dash.all" id="dash-all"'+(UI.dash.all?' checked':'')+'></div>'
    +UI.dash.order.map((k,n,a)=>'<div class="cr inl dord">'+grip('dash',k,L[k],n,a)+'<label class="dl" for="dash-'+k+'">'+L[k]+'</label><input type="checkbox" switch class="sw" data-k="dash.'+k+'" id="dash-'+k+'"'+(UI.dash[k]?' checked':'')+'></div>').join('')+'</div>');
  const sections=cGroup('Cosa mostrare nella Home','<p class="fn cHint">Attiva le sezioni e scegli quanti elementi mostrare.</p><div class="cgrp">'
    +UI.home.order.map((k,n,a)=>{
      const label=k==='cards'?'Riquadri principali':HOME_LABELS[k];
      return '<div class="cr inl dord cHomeRow">'+grip('home',k,label,n,a)+'<div class="cHomeText"><label class="dl" for="home-'+k+'">'+label+'</label>'+limitControl(k)+'</div><input type="checkbox" switch class="sw" data-k="home.'+k+'" id="home-'+k+'"'+(UI.home[k]?' checked':'')+'></div>'
    }).join('')+'</div><p class="fn">Nascondere Da smistare non elimina i contenuti. Disattivare Riprendi cancella la cronologia delle ultime aperture.</p>');
  const photos=cGroup('Media','<div class="cgrp">'+control('cols','Colonne della galleria')+control('sq','Angoli delle foto')+'</div>');
  b.innerHTML=page('colors',colors)+page('numbers',numbers)
    +page('home','<div class="cOrderBar"><span>'+(cOrdering?'Trascina le maniglie o usa le frecce della tastiera.':'Per cambiare l’ordine tocca Riordina.')+'</span><button type="button" id="cOrder" aria-pressed="'+cOrdering+'">'+(cOrdering?'Fine':'Riordina')+'</button></div>'+sections+cards)
    +page('app',photos)+'<div class="cgrp cResetGroup" id="cResetGroup"><button class="cdanger" id="cReset">Ripristina tutte le impostazioni iniziali</button></div>';
  b.classList.toggle('cOrdering',cOrdering);$('#cPrev').innerHTML=dash(true);cTabSync();cHomeSync();cBgSync();cZoneSync();b.scrollTop=y;
}
function cBgSync(){const t=$('#cTints');if(t)t.hidden=UI.bg.kind==='black';const m=$('#cMoveNote');if(m)m.hidden=!(UI.bg.move&&uiStill(UI));}
function cHomeSync(){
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
  if($('#custom').classList.contains('on'))cRender();
  if($('#pInfo').classList.contains('on'))infoRender()
}
window.addEventListener('storage',e=>{if(e.key===null||e.key==='archivio.ui')uiReload()});
function cApply(k,save=true){
  cHomeSync();cBgSync();
  featureButtons();
  if(!UI.home.resume&&(!k||k==='home.resume'))try{localStorage.removeItem(resumeKey)}catch(e){}
  if(filter==='loose'&&!UI.home.loose){filter='all';if(SEL.on)endSel()}
  if(save)uiSave();
  uiApply(UI);rowSize();sqRescan();if(!k||k==='cols'||k.startsWith('home')||k.startsWith('dash')){const p=$('#cPrev');if(p)p.innerHTML=dash(true);render()}else sched.sync()}   // il resto sono solo variabili CSS
let customOpener=null;
// Aspetto ha tre schede; Home apre solo i contenuti della Home, senza schede.
function customMode(home){
  $('#cTitle').textContent=home?'Home':'Aspetto';
  $('#cTabs').hidden=home
}
function openCustom(tab,opener){const home=tab==='home';customMode(home);cTab=home?'home':CUSTOM_TABS.includes(tab)?tab:cTab==='home'?'colors':cTab;customOpener=opener||$('#bCustom');cOrdering=false;$('#settings').inert=true;cRender(true);const el=$('#custom');el.inert=false;el.classList.add('on');coverSet();$('#cBack').focus({preventScroll:true})}
function closeCustom(){finishOrder(false);const el=$('#custom');if(!el.classList.contains('on'))return;if($('#settings').classList.contains('on'))$('#settings').inert=false;el.classList.remove('on');el.inert=true;coverSet();if(!$('#settings').inert){setSummary();customOpener?.focus({preventScroll:true})}}
$('#bCustom').addEventListener('click',e=>openCustom('colors',e.currentTarget));
$('#cBack').addEventListener('click',closeCustom);
$('#cBody').addEventListener('click',e=>{
  const zone=e.target.closest('[data-zone]');
  if(zone){cZone=zone.dataset.zone;cZoneSync();return}
  const set=e.target.closest('[data-set]');
  if(set){ZONES.forEach(([k],i)=>UI.bg[k]=BGSETS[set.dataset.set][i+1]);cZoneSync();cApply('bg');return}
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
  cApply(k);if(k==='rm')rmNote()
}
function rmNote(){
  const n=$('#rmNote');if(!n)return;
  n.textContent=(UI.rm==='auto'?'Sistema segue “Riduci movimento” del dispositivo, ora '+(sysStill()?'attivo':'non attivo')+'. ':'')
    +(uiStill(UI)?'I pannelli si aprono senza spostamenti, lo sfondo è fermo e il bagliore si accende senza muoversi.':'Pannelli, sfondo e bagliore si muovono normalmente.')
}
if(window.matchMedia)matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change',()=>{uiApply(UI);cBgSync();rmNote()});
// Info e accessibilità: preferenze valide per tutta l'app.
function infoRender(){
  const control=(k,label)=>swRow(k,label,segH(k,CUSTOM_OPTIONS[k]));
  $('#infoControls').innerHTML=cGroup('Accessibilità','<div class="cgrp">'+control('rm','Movimenti')+control('text','Dimensione del testo')+control('blur','Sfocatura ai bordi')+'</div><p class="fn" id="rmNote"></p>');rmNote();
  $('#vVer').textContent='Archivio · versione '+VERSION
}
$('#pInfoBody').addEventListener('click',e=>{const bt=e.target.closest('.seg button');if(bt)segPick(bt)});
