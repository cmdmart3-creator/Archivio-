// sezioni: stesso elenco, ordinabile per data, nome, peso o tipo
function sectionView(all){
  const v=filter;if(v==='folders'){ORDER.list=[];return foldersView()}
  const fid=v.startsWith('f:')?v.slice(2):'',sv=fid?'every':v,[by,rev]=sortOf(sv);
  const list=v==='fav'?favItems():all.filter(i=>(v==='loose'&&isLoose(i))||(fid?inFolder(i,fid):v==='every')||(v==='media'&&isMedia(i))||(v==='file'&&isFile(i))||(v==='note'&&i.kind==='note'));
  const smart=fid&&FOLDERS.get(fid)?.smart;
  const head=smart?smartHeader(FOLDERS.get(fid),list):folhead(fid);
  if(!list.length){ORDER.list=[];if(fid)return head+'<p class="empty"><b>Nessun elemento</b>'+(smart?'Collega elementi esistenti o aggiungine di nuovi.':'Seleziona un elemento e spostalo qui.')+'</p>';if(v==='loose')return '<p class="empty"><b>Tutto in ordine</b>Ogni elemento è in una cartella.</p>';return '<p class="empty">'+(v==='fav'?'<b>Nessun preferito</b>Tieni premuto un elemento<br>e tocca la stella.':(fid?'<b>Cartella vuota</b>Tieni premuto un elemento, selezionalo<br>e tocca l\'icona cartella per spostarlo qui.':'<b>Niente qui</b>Tocca il pulsante bianco per aggiungere.'))+'</p>'}
  const coll=(a,b)=>byTitle.compare(itemTitle(a),itemTitle(b)),byDate=(a,b)=>dateOf(b)-dateOf(a);
  const TYPES=['Foto','Video','PDF','Testo','File','Note'],typ=i=>i.kind==='note'?'Note':KN[i.kind]||'File';
  list.sort(by==='name'?coll:by==='size'?(a,b)=>(b.size||0)-(a.size||0)||byDate(a,b):by==='type'?(a,b)=>TYPES.indexOf(typ(a))-TYPES.indexOf(typ(b))||byDate(a,b):byDate);
  if(rev)list.reverse();
  const key=by==='date'?i=>monthLabel(dateOf(i)):by==='type'?typ:()=>'';
  const groups=new Map();for(const i of list){const k=key(i);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(i)}
  // con nome o peso l'ordine deve restare unico: foto in griglia solo nella sezione Foto
  const split=v==='media'||by==='date'||by==='type';
  ORDER.list=[];SIZEB=by==='size'&&v==='media';
  let h=(v==='loose'?'':head)+'<div class="sortbar" role="group" aria-label="Ordina per">'+SORTS[sv].map(k=>'<button data-sort="'+k+'" aria-pressed="'+(k===by)+'"'+(k===by?' class="on"':'')+'>'+SLAB[k]+(k===by&&k!=='type'?((k==='name')!==rev?' ↑':' ↓'):'')+'</button>').join('')+'</div>';
  for(const [k,g] of groups){const m=split?g.filter(isMedia):[],r=split?g.filter(i=>!isMedia(i)):g;ORDER.list.push(...uniqIds(m.concat(r)));
    h+='<section>'+(k?'<h2 class="mh">'+esc(k)+'</h2>':'<div style="height:10px"></div>')+grid(m)+group(r)+'</section>'}
  SIZEB=false;return h;
}
function goView(f){
  if(f===filter)return;if(filter==='all')HOMEY=window.scrollY;PREVF=filter;filter=f;if(SEL.on)endSel();render();window.scrollTo(0,f==='all'?HOMEY:0);
}
$('#bHome').addEventListener('click',()=>CAL?$('#bCal').click():ARCH||TRASH?$('#bArc').click():goView(backView()));
// Ordinare non cambia schermata: gli elementi raggiungono il posto nuovo invece di rientrare a cascata.
const viewPart=k=>k.split('|').filter((x,n)=>n!==4).join('|');
function render(){
  const l=$('#list'),old=spots(l),view=viewPart(VIEWKEY),day=afterRender.day,name=$('.ttl2'),title=name.textContent;
  render0();afterRender();glideFrom(l,old,viewPart(VIEWKEY)===view&&afterRender.day===day);
  if(name.textContent!==title&&!flowStill())name.animate([{opacity:0,transform:'translateY(6px)'},{}],{duration:240,easing:FLOW_EASE});
  backupDot()
}
// Le righe fuori schermo non si disegnano (list.css): serve la loro altezza esatta, o lo scorrimento farebbe piccoli salti.
// Dipende solo dal font e dalla Dimensione testo, quindi si misura una volta per dimensione.
let rowText=0;
function rowSize(){
  if(rowText===UI.text)return;
  const s=$('#list .group>.swr'),r=s?.querySelector('.row');if(!r)return;
  s.style.contentVisibility='visible';const h=r.getBoundingClientRect().height;s.style.contentVisibility='';
  if(h){rowText=UI.text;document.documentElement.style.setProperty('--rowh',h+'px')}
}
function afterRender(){
  const l=$('#list'),key=[CAL,TRASH,ARCH,filter,sortOf(SEC[filter]?filter:'every').join(),CAL&&CALM?+CALM:0].join('|'),day=CAL?CALD:0;
  // profondità della schermata: Home, sezione, cartella aperta. Decide da che lato si entra.
  const deep=CAL||TRASH||ARCH?1:filter==='all'?0:filter.startsWith('f:')?2:1,month=CAL&&CALM?+CALM:0,
    way=VIEWKEY?Math.sign(deep-(afterRender.deep||0)||(month&&afterRender.month?month-afterRender.month:0)):0;afterRender.deep=deep;afterRender.month=month;
  const all=viewPart(key)!==viewPart(VIEWKEY),onlyDay=!all&&CAL&&day!==afterRender.day;VIEWKEY=key;afterRender.day=day;
  if(all||onlyDay){const kids=[...l.children];l.classList.remove('enter','fwd','back');void l.offsetWidth;
    kids.forEach((c,k)=>{c.style.setProperty('--i',Math.min(k,8));if(onlyDay&&k===0)c.style.animation='none'});
    l.querySelectorAll('.dash .dcard').forEach((c,k)=>c.style.setProperty('--j',k));
    if(all&&way)l.classList.add(way>0?'fwd':'back');
    l.classList.add('enter');clearTimeout(l._et);l._et=setTimeout(()=>{l.classList.remove('enter');kids.forEach(c=>c.style.animation='')},1100)}
  else{clearTimeout(l._et);l.classList.remove('enter')}
  // numeri del cruscotto: piccola animazione quando cambiano
  l.querySelectorAll('.dash .dcard').forEach(c=>{const k=c.dataset.f2,n=c.querySelector('.num');if(!n)return;if(DASHN[k]!==undefined&&DASHN[k]!==n.textContent)n.classList.add('bump');DASHN[k]=n.textContent});
rowSize();sched.sync();freshMark();
}
function render0(){
  {const d=dueRems().length,dot=$('#calDot');dot.hidden=!d;dot.textContent=d>9?'9+':d;const ci=CAL?'x':'cal',b=$('#bCal');b.hidden=ARCH||TRASH;if((b.dataset.ic||'cal')!==ci){b.dataset.ic=ci;b.innerHTML=ico(ci,22)+'<span id="calDot"'+(d?'':' hidden')+'>'+(d>9?'9+':d)+'</span>';b.firstChild.classList.add('icin')}b.setAttribute('aria-pressed',CAL?'true':'false');b.setAttribute('aria-label',CAL?'Chiudi calendario':'Calendario')}
  document.body.classList.toggle('f-note',addMode()==='note');{const ai=addMode()==='note'?'pen':addMode()==='cal'?'bell':'plus',b=$('#bAdd');if((b.dataset.ic||'plus')!==ai){b.dataset.ic=ai;b.innerHTML=ico(ai,22);b.firstChild.classList.add('icin')}}$('#bNote').tabIndex=addMode()==='note'?-1:0;
  // Foto, file e Archivio aprono il selettore di sistema; note, promemoria e cartelle creano subito l'elemento.
  {const m=addMode(),direct={note:'Nuova nota',cal:'Nuovo promemoria',folder:'Nuova cartella'}[m];
  $('#bAdd').setAttribute('aria-label',direct||{media:'Aggiungi foto o video',file:'Aggiungi documenti'}[m]||'Aggiungi');
  $('#bAdd').removeAttribute('aria-haspopup')}
  const insec=CAL||TRASH||ARCH||filter!=='all';document.body.classList.toggle('insec',insec);document.body.classList.toggle('intrash',TRASH);$('#bEmpty').hidden=!TRASH||![...items.values()].some(inTrash);$('#bHome').hidden=!insec;$('.ttl2').textContent=CAL?'Calendario':TRASH?'Cestino':ARCH?'Archiviati':filter!=='all'?secTitle():'Archivio';$('#bArc').setAttribute('aria-pressed',ARCH||TRASH?'true':'false');$('#bArc').setAttribute('aria-label',TRASH?'Esci dal cestino':'Archiviati');const bi=TRASH||ARCH?'x':'archive';if(($('#bArc').dataset.ic||'archive')!==bi){$('#bArc').dataset.ic=bi;$('#bArc').innerHTML=ico(bi,22);$('#bArc').firstChild.classList.add('icin')}
  const top=()=>TRASH?trashBar():ARCH?trashLink():'';
  ATTC=new Map();for(const i of items.values())if(i.note&&live(i))ATTC.set(i.note,(ATTC.get(i.note)||0)+1);
  renderAtt();
  if(CAL){ORDER.list=[];$('#list').innerHTML=calView();return}
  const all=[...items.values()].filter(i=>TRASH?inTrash(i):live(i)&&(!i.note||ARCH)&&(ARCH?!!i.archived:!i.archived)).concat(ARCH||TRASH?[]:PEND);
  if(TRASH&&!all.length){ORDER.list=[];$('#list').innerHTML='<p class="empty"><b>Cestino vuoto</b>Gli elementi eliminati restano qui<br>per '+TRASH_DAYS+' giorni, poi spariscono.</p>';return}
  if(ARCH&&!all.length){ORDER.list=[];$('#list').innerHTML=top()+'<p class="empty"><b>Archivio vuoto</b>Scorri un file o una nota verso destra<br>per archiviarlo senza eliminarlo.</p>';return}
  if(!ARCH&&!TRASH){
    if(filter!=='all'){$('#list').innerHTML=sectionView(all);return}
    if(firstRun()){ORDER.list=[];ORDER.fav=[];$('#list').innerHTML=heroView();return}
    $('#list').innerHTML=homeView(all)+(!all.length&&!favItems().length?'<p class="empty"><b>Ancora niente qui</b>Tocca + per aggiungere foto e file,<br>o la matita per scrivere una nota.</p>':'');return
  }
  if(!all.length){$('#list').innerHTML=top()+'<p class="empty"><b>Ancora niente qui</b>Tocca + per aggiungere foto e file,<br>o la matita per scrivere una nota.</p>';return}
  const list=all.sort((a,b)=>TRASH?b.trashedAt-a.trashedAt:(b.pending?b.addedAt:when(b))-(a.pending?a.addedAt:when(a)));
  const groups=new Map();
  for(const i of list){const d=TRASH?i.trashedAt:i.pending?i.addedAt:when(i),k=monthKey(d);if(!groups.has(k))groups.set(k,{t:d,m:[],r:[]});const g=groups.get(k);(isMedia(i)?g.m:g.r).push(i)}
  let h=top();ORDER.list=[];
  for(const g of groups.values()){g.m.forEach(i=>{if(!i.pending)ORDER.list.push(i.id)});g.r.forEach(i=>{if(!i.pending)ORDER.list.push(i.id)})}
  for(const g of groups.values())h+='<section><h2 class="mh">'+esc(monthLabel(g.t))+'</h2>'+(g.m.length?'<div class="media">'+g.m.map(tile).join('')+'</div>':'')+(g.r.length?'<div class="group">'+g.r.map(i=>i.pending?row(i):swr(row(i),i)).join('')+'</div>':'')+'</section>';
  $('#list').innerHTML=h;
}
document.addEventListener('keydown',e=>{const d=e.target.closest&&e.target.closest('.d-all[data-f2]');if(d&&e.target===d&&(e.key==='Enter'||e.key===' ')){e.preventDefault();d.click()}});
document.addEventListener('click',e=>{
  const f2=e.target.closest('[data-f2]');
  if(f2&&!e.target.closest('[data-act]')){const f=f2.dataset.f2;goView(f==='all'?'every':f);return}
  const so=e.target.closest('[data-sort]');
  if(so){const k=so.dataset.sort,[by,rev]=sortOf(skey());SORT[skey()]=[k,k===by&&k!=='type'?!rev:false];try{localStorage.setItem('archivio.sort',JSON.stringify(SORT))}catch(_){}render();return}
  const fc=e.target.closest('.folcard');
  if(fc&&suppressClick){suppressClick=false;return}
  if(fc&&SEL.on){toggleSel(fc.dataset.fopen);return}
  const fb=e.target.closest('[data-fopen],[data-fnew],[data-fedit]');
  if(fb){const d=fb.dataset;if(SEL.on)endSel();if('fopen' in d)goView('f:'+d.fopen);else if('fnew' in d)newFolder(d.fnew==='smart'?'smart':'classic');else editFolder(d.fedit);return}
  const a=e.target.closest('[data-act]');
  if(a){if(a.dataset.act==='trash')openTrash('arch');else if(a.dataset.act==='empty')destroyItems([...items.values()].filter(inTrash).map(i=>i.id),true);return}
  const t=e.target.closest('[data-id],[data-note]');
  if(!t){if(SEL.on&&!suppressClick&&!e.target.closest('#selbar,.dockmenu,.top,.toast,#search,#viewer,#settings,#custom,#note,#dlg,#rdlg,#pdlg,#fdlg,.cal,.rrow,.duebar,.sortbar,.favs'))endSel();suppressClick=false;return}
  if(suppressClick){suppressClick=false;return}
  const id=t.dataset.id||t.dataset.note;
  if(SEL.on&&t.closest('#list')){toggleSel(id);return}
  const fromSearch=!!t.closest('#search');if(fromSearch)closeSearch(true);else vTap=thumbBox(e.target.closest('.tile,.fcard'));
  if(t.dataset.id)openViewer(id,fromSearch?ORDER.search:t.closest('.favs')?[...t.closest('.favs').querySelectorAll('[data-id]')].map(el=>el.dataset.id):t.matches('#list .tile')&&filter==='all'&&!ARCH&&!TRASH?homeMediaIds():ORDER.list);else openNote(id);
});
