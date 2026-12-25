const ZONES=[['top','In alto'],['mid','Al centro'],['low','In basso']];
// Colori delle cartelle, per tonalità.
const SWORD=['ruby','fiamma','coral','rame','orange','yellow','lime','sand','sage','mint','teal','sky','blue','cobalto','indigo','violet','lavender','fucsia','pink','silver'];
// Colori di base per rifinire una zona; accanto c'è il selettore per sceglierne uno qualsiasi.
const BASEWORD=['ruby','orange','mint','sky','violet','grigio'];
// Quelli da cui nasce uno sfondo intero con un tocco: il grigio c'è già, è Grafite.
const ONEWORD=['ruby','orange','yellow','mint','sky','violet'];
const NUM_STYLES=[['outfit','Outfit'],['sys','Classici'],['dot','A puntini'],['jer','Pixel'],['round','Round Pegs'],['tiny','Tiny5 Mono']];
let cZone='top';
let cEdit=null;   // combinazione in lavorazione: {i: posizione; n: nome; was: tinte da rimettere annullando}
let cOrdering=false;
let cTab='colors';
const CUSTOM_TABS={colors:'Personalizzazione',home:'Schermata Home'};
const swInl=(k,l)=>'<label class="cr inl"><span>'+l+'</span><input type="checkbox" switch class="sw" data-k="'+k+'"'+(uiGet(k)?' checked':'')+'></label>';
function uiGet(k){return k.split('.').reduce((o,x)=>o&&o[x],UI)}
function uiSet(k,v){const ks=k.split('.'),last=ks.pop();let o=UI;ks.forEach(x=>o=o[x]);o[last]=v}
const bgNow=()=>ZONES.map(([k])=>UI.bg[k]),bgSet=z=>ZONES.forEach(([k],i)=>UI.bg[k]=z[i]),bgIs=z=>z.join()===bgNow().join();
const tintBg=z=>'linear-gradient('+z.map(id=>tintHex(id)||'#6e6e76').join()+')';
const mixName=i=>UI.mix[i].n||'La mia '+(i+1);
function mixLabel(){
  const set=BGSETS.find(([,...z])=>bgIs(z)),i=UI.mix.findIndex(m=>bgIs(m.z));
  return set?set[0]:i>=0?mixName(i):'Personale'
}
// Da un solo colore: al centro quello scelto, sopra e sotto la stessa tinta ruotata di poco, con la stessa forza.
function shades(id){
  const [r,g,b]=[1,3,5].map(i=>parseInt(tintHex(id).slice(i,i+2),16)/255),hi=Math.max(r,g,b),lo=Math.min(r,g,b),d=hi-lo,l=(hi+lo)/2,a=d/2;
  const h=!d?0:60*(hi===r?(g-b)/d:hi===g?2+(b-r)/d:4+(r-g)/d);
  const turn=t=>'#'+[0,8,4].map(n=>{const k=(n+(h+t+360)/30)%12;return Math.round(255*(l-a*Math.max(-1,Math.min(k-3,9-k,1)))).toString(16).padStart(2,'0')}).join('');
  return [turn(-22),id,turn(22)]
}
// Accanto al titolo c'è ciò che si può fare con i colori di adesso: tenerli tra le combinazioni o rifinire quella scelta.
function mixAct(){
  if(BGSETS.some(([,...z])=>bgIs(z)))return '';
  return UI.mix.some(m=>bgIs(m.z))?'<button type="button" class="cEditB" data-mix="edit">Modifica</button>':'<button type="button" class="cEditB" data-mix="keep">Salva</button>'
}
function mixSync(){   // senza ridisegnare: il selettore dei colori resta aperto mentre si prova
  $('#cBody').querySelectorAll('[data-set],[data-own]').forEach(x=>{
    const on=bgIs(x.dataset.set?BGSETS[x.dataset.set].slice(1):UI.mix[x.dataset.own].z);x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});
  const id=UI.bg.mid,one=!!tintHex(id)&&bgIs(shades(id)),own=one&&!ONEWORD.includes(id),any=$('#cBody').querySelector('.any');
  $('#cBody').querySelectorAll('.sws button').forEach(x=>{const on=one&&x.dataset.v===id;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});
  if(any){any.classList.toggle('on',own);any.style.background=own?tintHex(id):'';$('#cAny').value=tintHex(id)||'#8c8c94'}
  $('#cMixAct').innerHTML=mixAct()
}
// Un colore scelto a mano sta sull'ultimo cerchio, che altrimenti mostra tutti i colori.
function cSwatches(list=BASEWORD){
  return list.map(id=>'<button type="button" data-v="'+id+'" aria-label="'+esc(PAL[id][0])+'" aria-pressed="false" style="--tint:'+PAL[id][4]+'"></button>').join('')
    +'<label class="any"><input type="color" id="cAny" aria-label="Un altro colore"></label>'
}
function cZoneSync(){   // zona scelta e tinte, senza ridisegnare
  if(!cEdit){if(cTab==='colors')mixSync();return}
  const b=$('#cBody'),press=(x,on)=>{x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)};
  b.querySelectorAll('[data-zone]').forEach(x=>press(x,x.dataset.zone===cZone));
  const id=UI.bg[cZone],own=!!id&&!BASEWORD.includes(id),any=b.querySelector('.any');
  b.querySelectorAll('.sws button').forEach(x=>press(x,x.dataset.v===id));
  if(any){any.classList.toggle('on',own);any.style.background=own?tintHex(id):'';$('#cAny').value=tintHex(id)||'#8c8c94'}
}
const gripLabel=(label,index,order)=>'Sposta '+label+', posizione '+(index+1)+' di '+order.length;
function grip(group,key,label,index,order){
  return '<button type="button" class="grip" data-order="'+group+'" data-key="'+key+'" aria-label="'+gripLabel(label,index,order)+'" aria-keyshortcuts="ArrowUp ArrowDown Home End"><svg width="22" height="20" viewBox="0 0 22 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M2 5h18M2 10h18M2 15h18"/></svg></button>'
}
const cGroup=(title,body,id='')=>'<section class="cBlock"'+(id?' id="'+id+'"':'')+'><h3 class="cgt">'+title+'</h3>'+body+'</section>';
const cSet=(title,body,id='')=>'<section class="cSet"><h3'+(id?' id="setting-'+id+'"':'')+'>'+title+'</h3>'+body+'</section>';   // gruppo della scheda Sfondo
function cRender(fresh=false){
  // Modificando una combinazione il foglio resta alto com'era: lo spazio in più va all'anteprima.
  const sheet=$('#custom'),h=sheet.offsetHeight;
  if(!cEdit){sheet.style.minHeight='';sheet.classList.remove('making','wide')}
  else if(!sheet.classList.contains('making')){
    sheet.style.minHeight='min('+h+'px,calc(100% - var(--sat) - 20px))';
    sheet.classList.toggle('wide',sheet.classList.contains('edge'));sheet.classList.add('making')
  }
  const b=$('#cBody'),y=fresh?0:b.scrollTop,L={media:'Media',file:'File',folder:'Cartelle',fav:'Preferiti'};
  const pages={
    colors:()=>{
      const pill=(attr,on,z,name)=>'<button type="button" '+attr+' aria-pressed="'+on+'"'+(on?' class="on"':'')+'><i style="background:'+tintBg(z)+'"></i>'+esc(name)+'</button>';
      const own=UI.mix.findIndex(m=>bgIs(m.z)),set=BGSETS.findIndex(([,...z])=>bgIs(z));
      if(cEdit)return cSet('Nome','<input class="rmsg" id="cName" maxlength="18" autocomplete="off" aria-labelledby="setting-name" placeholder="'+esc('La mia '+(cEdit.i+1))+'" value="'+esc(cEdit.n)+'">','name')
        +cSet('Tinta di ogni zona','<div class="seg cColorSections" role="group" aria-label="Zona dello sfondo">'+ZONES.map(([key,label])=>'<button type="button" data-zone="'+key+'" aria-pressed="false">'+label+'</button>').join('')+'</div>'
          +'<div class="sws" role="group" aria-label="Tinte disponibili">'+cSwatches()+'</div>')
        +'<div class="cActs"><button type="button" class="del" data-mix="del">Elimina</button><button type="button" data-mix="cancel">Annulla</button><button type="button" class="main" data-mix="save">Salva</button></div>';
      return '<p class="fn" id="cDark">Con il tema Scuro lo sfondo è nero pieno. I colori si vedono con Glass e Chiaro.</p><div id="cTints">'
        +cSet('Combinazioni','<div class="cSets" role="group" aria-label="Combinazioni di colori">'+BGSETS.map(([name,...z],i)=>pill('data-set="'+i+'"',i===set,z,name)).join('')
          +UI.mix.map((m,i)=>pill('data-own="'+i+'"',i===own&&set<0,m.z,mixName(i))).join('')
          +'</div>')
        +'<section class="cSet cMine"><div><h3 id="setting-mine">Il tuo colore</h3><span id="cMixAct"></span></div><div class="sws" role="group" aria-labelledby="setting-mine">'+cSwatches(ONEWORD)+'</div></section>'
        +'<div class="cSet">'+swInl('bg.move','Sfondo animato')+'<p class="fn" id="cMoveNote" hidden>Ora lo sfondo resta fermo perché Movimenti è spento nelle Impostazioni.</p></div></div>'
        +cSet('Numeri','<div class="seg" role="group" aria-label="Stile dei numeri" data-k="num">'+NUM_STYLES.map(([v,l])=>'<button type="button" data-v="'+v+'" aria-pressed="'+(UI.num===v)+'"'+(UI.num===v?' class="on"':'')+'><span class="nsam" aria-hidden="true">24</span>'+l+'</button>').join('')+'</div>')
    },
    home:()=>{
      const row=(group,k,label,n,order,on)=>'<div class="cr inl dord">'+(order?grip(group,k,label,n,order):'')+'<label class="dl" for="'+group+'-'+k+'">'+label+'</label><input type="checkbox" switch class="sw" data-k="'+group+'.'+k+'" id="'+group+'-'+k+'"'+(on?' checked':'')+'></div>';
      return '<div class="cOrderBar"><span>'+(cOrdering?'Trascina le maniglie o usa le frecce della tastiera.':'Per cambiare l’ordine tocca Riordina.')+'</span><button type="button" id="cOrder" aria-pressed="'+cOrdering+'">'+(cOrdering?'Fine':'Riordina')+'</button></div>'
        +cGroup('Sezioni','<div class="cgrp">'+UI.home.order.map((k,n,a)=>row('home',k,k==='cards'?'Riquadri principali':HOME_LABELS[k],n,a,UI.home[k])).join('')+'</div><p class="fn">Nascondere Da smistare non elimina i contenuti. Disattivare Riprendi cancella la cronologia delle ultime aperture.</p>')
        +cGroup('Riquadri','<p class="fn cHint" id="cCardsOff" hidden>Ora sono nascosti. Le scelte si vedranno quando riattivi “Riquadri principali”.</p><div class="cgrp">'+row('dash','all','Tutto l\'archivio',0,null,UI.dash.all)+UI.dash.order.map((k,n,a)=>row('dash',k,L[k],n,a,UI.dash[k])).join('')+'</div>')
    }
  };
  $('#cTitle').textContent=cTab==='colors'&&cEdit?'Modifica':CUSTOM_TABS[cTab];
  $('#custom').dataset.tab=cTab;$('#cPreviewDock').hidden=cTab==='home';
  b.innerHTML='<div id="c-'+cTab+'" data-custom-page="'+cTab+'">'+pages[cTab]()+'</div>';
  b.classList.toggle('cOrdering',cOrdering);$('#cPrev').innerHTML=dash(true);cHomeSync();cBgSync();cZoneSync();b.scrollTop=y;
}
function cBgSync(){
  const dark=UI.bg.kind==='black',t=$('#cTints'),m=$('#cMoveNote'),n=$('#cDark');
  if(t)t.hidden=dark;if(n)n.hidden=!dark;if(m)m.hidden=!(UI.bg.move&&uiStill(UI))
}
function cHomeSync(){
  // Le preferenze dei riquadri restano modificabili anche quando sono nascosti.
  const off=$('#cCardsOff');if(off)off.hidden=UI.home.cards;
}
function uiReload(){
  finishOrder(false);cEdit=null;
  UI=uiLoad();
  cApply(null,false);
  if($('#custom').classList.contains('on'))cRender();
  if($('#settings').classList.contains('on'))setValues()
}
window.addEventListener('storage',e=>{if(e.key===null||e.key==='archivio.ui')uiReload()});
function cApply(k,save=true){
  cHomeSync();cBgSync();
  featureButtons();
  if(!UI.home.resume&&(!k||k==='home.resume'))try{localStorage.removeItem(resumeKey)}catch(e){}
  if(filter==='loose'&&!UI.home.loose){filter='all';if(SEL.on)endSel()}
  if(save)uiSave();
  uiApply(UI);rowSize();sqRescan();if(!k||k.startsWith('home')||k.startsWith('dash')){const p=$('#cPrev');if(p)p.innerHTML=dash(true);render()}else sched.sync()}   // il resto sono solo variabili CSS
let customOpener=null;
// Personalizzazione e Schermata Home usano lo stesso foglio, una pagina alla volta.
function openCustom(tab,opener){
  cTab=tab;cEdit=null;cZone='top';customOpener=opener;cOrdering=false;$('#settings').inert=true;cRender(true);
  const el=$('#custom');el.inert=false;el.classList.add('on');coverSet();$('#cBack').focus({preventScroll:true})
}
function closeCustom(all=false){
  // Con una combinazione in lavorazione Indietro torna all'elenco e rimette le tinte di prima.
  if(cEdit){mixCancel();if(!all)return}
  finishOrder(false);const el=$('#custom');if(!el.classList.contains('on'))return;
  if($('#settings').classList.contains('on'))$('#settings').inert=false;
  el.classList.remove('on');el.inert=true;coverSet();
  if(!$('#settings').inert){setSummary();customOpener?.focus({preventScroll:true})}
}
function mixCancel(){bgSet(cEdit.was);cEdit=null;cApply('bg');cRender(true)}
function mixDo(act){
  const own=UI.mix.findIndex(m=>bgIs(m.z));
  if(act==='edit'){cEdit={i:own,n:UI.mix[own].n,was:bgNow()};cZone='top';cRender(true);return}
  if(act==='keep'){
    if(UI.mix.length>=24){toast('Puoi salvare fino a 24 combinazioni');return}
    UI.mix.push({n:'',z:bgNow()});cApply('bg');cRender();return
  }
  if(act==='cancel'){mixCancel();return}
  if(act==='del'){UI.mix.splice(cEdit.i,1);bgSet(BGSETS[0].slice(1))}
  else UI.mix[cEdit.i]={n:$('#cName').value.trim(),z:bgNow()};
  cEdit=null;cApply('bg');cRender(true)
}
$('#cBack').addEventListener('click',()=>closeCustom());
$('#cBody').addEventListener('click',e=>{
  const zone=e.target.closest('[data-zone]');
  if(zone){cZone=zone.dataset.zone;cZoneSync();return}
  const set=e.target.closest('[data-set],[data-own]');
  if(set){bgSet(set.dataset.set?BGSETS[set.dataset.set].slice(1):UI.mix[set.dataset.own].z);cApply('bg');cRender();return}
  const mix=e.target.closest('[data-mix]');if(mix){mixDo(mix.dataset.mix);return}
  const sw=e.target.closest('.sws button');
  if(sw&&!cEdit){bgSet(shades(sw.dataset.v));cApply('bg');mixSync();return}
  // Finché la combinazione non si salva cambia solo l'anteprima.
  if(sw){UI.bg[cZone]=sw.dataset.v;cZoneSync();cApply('bg',false);return}
  const bt=e.target.closest('.seg button');
  if(bt){segPick(bt);return}
  if(e.target.closest('#cOrder')){finishOrder(false);cOrdering=!cOrdering;cRender();$('#cOrder').focus({preventScroll:true})}
});
$('#cBody').addEventListener('input',e=>{
  if(e.target.id==='cAny'&&!cEdit){bgSet(shades(e.target.value));cApply('bg',false);mixSync()}
  else if(e.target.id==='cAny'){UI.bg[cZone]=e.target.value;cZoneSync();cApply('bg',false)}
  else if(e.target.id==='cName')cEdit.n=e.target.value
});
$('#cBody').addEventListener('change',e=>{if(e.target.id==='cAny'&&!cEdit)uiSave()});   // un colore qualsiasi si salva quando il selettore si chiude
function segPick(bt){
  const k=bt.parentElement.dataset.k,v=bt.dataset.v;uiSet(k,k==='text'?+v:v);
  bt.parentElement.querySelectorAll('button').forEach(x=>{x.classList.toggle('on',x===bt);x.setAttribute('aria-pressed',String(x===bt))});
  cApply(k)
}
if(window.matchMedia)matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change',()=>{uiApply(UI);cBgSync();setValues()});
