// sezioni: stesso elenco, ordinabile per data, nome, peso o tipo
function sectionView(all){
  const v=filter;if(v==='folders'){ORDER.list=[];const n=fList().length;return (n?sectionNumber(v,n):'')+foldersView()}
  const fid=v.startsWith('f:')?v.slice(2):'',sv=fid?'every':v,[by,rev]=sortOf(sv);
  const list=v==='fav'?favItems():all.filter(i=>(v==='loose'&&isLoose(i))||(fid?inFolder(i,fid):v==='every')||(v==='media'&&isMedia(i))||(v==='file'&&isFile(i)));
  const smart=fid&&FOLDERS.get(fid)?.smart;
  const open=fid&&FOLDERS.get(fid),head=(list.length?sectionNumber(v,list.length):'')+(smart?smartHeader(open,list):folhead(fid))+(open&&!open.del?folderNote(open):'');
  if(!list.length){ORDER.list=[];if(fid)return head+'<p class="empty"><b>Nessun elemento</b>'+(smart?'Collega elementi esistenti o aggiungine di nuovi.':'Seleziona un elemento e spostalo qui.')+'</p>';if(v==='loose')return '<p class="empty"><b>Tutto in ordine</b>Ogni elemento è in una cartella.</p>';return '<p class="empty">'+(v==='fav'?'<b>Nessun preferito</b>Tieni premuto un elemento<br>e tocca la stella.':'<b>Niente qui</b>Tocca il pulsante bianco per aggiungere.')+'</p>'}
  const names=by==='name'&&new Map(list.map(i=>[i,itemTitle(i)]));
  const coll=(a,b)=>byTitle.compare(names.get(a),names.get(b)),byDate=(a,b)=>dateOf(b)-dateOf(a);
  const TYPES=['Foto','Video','PDF','Testo','File','Note'],typ=i=>i.kind==='note'?'Note':KN[i.kind]||'File';
  list.sort(by==='name'?coll:by==='size'?(a,b)=>(b.size||0)-(a.size||0)||byDate(a,b):by==='type'?(a,b)=>TYPES.indexOf(typ(a))-TYPES.indexOf(typ(b))||byDate(a,b):byDate);
  if(rev)list.reverse();
  const key=by==='date'?i=>monthLabel(dateOf(i)):by==='type'?typ:()=>'';
  const groups=new Map();for(const i of list){const k=key(i);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(i)}
  // con nome o peso l'ordine deve restare unico: foto in griglia solo nella sezione Media
  const split=v==='media'||by==='date'||by==='type';
  ORDER.list=[];SIZEB=by==='size'&&v==='media';
  let h=head+'<div class="sortbar" role="group" aria-label="Ordina per">'+SORTS[sv].map(k=>'<button data-sort="'+k+'" aria-pressed="'+(k===by)+'"'+(k===by?' class="on"':'')+'>'+SLAB[k]+(k===by&&k!=='type'?ico((k==='name')!==rev?'asc':'desc',14):'')+'</button>').join('')+'</div>';
  for(const [k,g] of groups){const m=split?g.filter(isMedia):[],r=split?g.filter(i=>!isMedia(i)):g;ORDER.list.push(...uniqIds(m.concat(r)));
    h+='<section>'+(k?'<h2 class="mh">'+esc(k)+'</h2>':'<div style="height:10px"></div>')+grid(m)+group(r)+'</section>'}
  SIZEB=false;return h;
}
function goView(f){
  if(f===filter)return;if(filter==='all')HOMEY=window.scrollY;PREVF=filter;filter=f;if(SEL.on)endSel();render();window.scrollTo(0,f==='all'?HOMEY:0);
  sched.sync();   // la Home riparte già con i numeri nella forma giusta per il punto in cui si torna
}
$('#bHome').addEventListener('click',()=>ARCH||TRASH?leaveArch():goView(backView()));
// Ordinare non cambia schermata: gli elementi raggiungono il posto nuovo invece di rientrare a cascata.
const viewPart=k=>k.split('|').filter((x,n)=>n!==3).join('|');
function render(){
  const l=$('#list'),old=spots(l),view=viewPart(VIEWKEY),name=$('.ttl2'),title=name.textContent;
  // Le file orizzontali restano dove si erano fatte scorrere; Riprendi torna all'inizio solo quando ha un file nuovo in testa.
  const strips=['.pstrip','.favs'].map(q=>[q,q==='.favs'&&RESNEW?0:l.querySelector(q)?.scrollLeft]).filter(([,x])=>x);
  render0();afterRender();const same=viewPart(VIEWKEY)===view;
  if(same)for(const [q,x] of strips){const s=l.querySelector(q);if(s)s.scrollLeft=x}
  glideFrom(l,old,same&&!QUIET);if(same)selFade();else SELOUT=null;
  if(name.textContent!==title&&!flowStill())name.animate([{opacity:0,transform:'translateY(6px)'},{}],{duration:240,easing:FLOW_EASE});
  backupDot()
}
// Le righe fuori schermo non si disegnano (list.css): serve la loro altezza esatta, o lo scorrimento farebbe piccoli salti.
// Dipende solo dal font e dalla Dimensione testo, quindi si misura una volta per dimensione.
// Le righe con la nota di un file sono più alte e hanno la loro misura.
const rowText={};
function rowSize(){rowSize1('--rowh',':not(.hm)');rowSize1('--rowmh','.hm')}
function rowSize1(prop,kind){
  if(rowText[prop]===UI.text)return;
  const s=$('#list .group>.swr'+kind),r=s?.querySelector('.row');if(!r)return;
  // l'altezza di partenza è quella di un nome su una riga
  const b=r.querySelector('b');s.style.contentVisibility='visible';b.style.whiteSpace='nowrap';const h=r.getBoundingClientRect().height;s.style.contentVisibility=b.style.whiteSpace='';
  if(h){rowText[prop]=UI.text;document.documentElement.style.setProperty(prop,h+'px')}
}
function afterRender(){
  const l=$('#list'),key=[TRASH,ARCH,filter,sortOf(SEC[filter]?filter:'every').join()].join('|');
  // profondità della schermata: Home, sezione, cartella aperta. Decide da che lato si entra.
  const deep=TRASH?(TRASHFROM==='arch'?3:1):ARCH?2:filter==='all'?0:filter.startsWith('f:')?2:1,
    way=VIEWKEY?Math.sign(deep-(afterRender.deep||0)):0;afterRender.deep=deep;
  const all=viewPart(key)!==viewPart(VIEWKEY);VIEWKEY=key;
  if(all){const kids=[...l.children];l.classList.remove('enter','fwd','back');void l.offsetWidth;
    kids.forEach((c,k)=>c.style.setProperty('--i',Math.min(k,8)));
    l.querySelectorAll('.dash .dcard').forEach((c,k)=>c.style.setProperty('--j',k));
    if(way)l.classList.add(way>0?'fwd':'back');
    l.classList.add('enter');clearTimeout(l._et);l._et=setTimeout(()=>{l.classList.remove('enter')},1100)}
  else{clearTimeout(l._et);l.classList.remove('enter')}
  // numeri del cruscotto: girano le cifre cambiate (ui/accents.js)
  l.querySelectorAll('.dash .dcard').forEach(c=>{const k=c.dataset.f2,n=c.querySelector('.num');if(!n)return;rollDigits(n,k,DASHN[k]);DASHN[k]=n.textContent});
rowSize();sched.sync();secNumber.sync();freshMark();
}
function render0(){
  // Foto, file e Archivio aprono il selettore di sistema; Cartelle ne crea subito una.
  $('#bAdd').setAttribute('aria-label',{media:'Aggiungi foto o video',file:'Aggiungi documenti'}[addMode()]||'Aggiungi');
  const insec=TRASH||ARCH||filter!=='all';$('#bFolder').hidden=TRASH||ARCH||!(filter==='folders'||filter==='all'&&!firstRun());document.body.classList.toggle('insec',insec);document.body.classList.toggle('intrash',TRASH);$('#bEmpty').hidden=!TRASH||![...items.values()].some(inTrash);$('#bHome').hidden=!insec;$('.ttl2').textContent=TRASH?'Cestino':ARCH?'Archiviati':filter!=='all'?secTitle():'Archivio';
  const top=()=>TRASH?trashBar():ARCH?trashLink():'';
  ATTC=new Map();for(const i of items.values())if(i.note&&live(i))ATTC.set(i.note,(ATTC.get(i.note)||0)+1);
  renderAtt();
  const all=[...items.values()].filter(i=>TRASH?inTrash(i):live(i)&&(!i.note||ARCH)&&(ARCH?!!i.archived:!i.archived)).concat(ARCH||TRASH?[]:PEND);
  if(TRASH&&!all.length){ORDER.list=[];$('#list').innerHTML='<p class="empty"><b>Cestino vuoto</b>Gli elementi eliminati restano qui<br>per '+TRASH_DAYS+' giorni, poi spariscono.</p>';return}
  if(ARCH&&!all.length){ORDER.list=[];$('#list').innerHTML=top()+'<p class="empty"><b>Archivio vuoto</b>Scorri un file verso destra<br>per archiviarlo senza eliminarlo.</p>';return}
  if(!ARCH&&!TRASH){
    if(filter!=='all'){$('#list').innerHTML=sectionView(all);return}
    if(firstRun()){ORDER.list=[];ORDER.fav=[];$('#list').innerHTML=heroView();return}
    RESNEW=false;$('#list').innerHTML=homeView(all,backupBar())+(!all.length?'<p class="empty"><b>Ancora niente qui</b>Tocca + per aggiungere foto e file.</p>':'');return
  }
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
  const hs=e.target.closest('[data-shut]');
  if(hs){homeShut(hs.dataset.shut);return}
  const so=e.target.closest('[data-sort]');
  if(so){const k=so.dataset.sort,[by,rev]=sortOf(skey());SORT[skey()]=[k,k===by&&k!=='type'?!rev:false];try{localStorage.setItem('archivio.sort',JSON.stringify(SORT))}catch(_){}render();return}
  const fc=e.target.closest('.folcard');
  if(fc&&suppressClick){suppressClick=false;return}
  if(fc&&SEL.on){toggleSel(fc.dataset.fopen);return}
  const fb=e.target.closest('[data-fopen],[data-fedit]');
  if(fb){const d=fb.dataset;if(SEL.on)endSel();if('fopen' in d){if(fb.closest('#search')){closeSearch(true);if(ARCH){ARCH=false;filter='all'}}goView('f:'+d.fopen)}else editFolder(d.fedit);return}
  const a=e.target.closest('[data-act]');
  if(a){if(a.dataset.act==='trash')openTrash('arch');else if(a.dataset.act==='arch')openArch();else if(a.dataset.act==='empty')destroyItems([...items.values()].filter(inTrash).map(i=>i.id),true);return}
  const t=e.target.closest('[data-id],[data-note]');
  if(!t){if(SEL.on&&!suppressClick&&!e.target.closest('#selbar,.dockmenu,.top,.toast,#search,#viewer,#settings,#custom,#note,#dlg,#pdlg,#fdlg,.sortbar,.favs'))endSel();suppressClick=false;return}
  if(suppressClick){suppressClick=false;return}
  const id=t.dataset.id||t.dataset.note;
  if(SEL.on&&t.closest('#list')){toggleSel(id);return}
  const fromSearch=!!t.closest('#search');if(fromSearch)closeSearch(true);else vTap=thumbBox(e.target.closest('.tile,.fcard'));
  if(t.dataset.id)openViewer(id,fromSearch?ORDER.search:t.closest('.favs')?[...t.closest('.favs').querySelectorAll('[data-id]')].map(el=>el.dataset.id):t.matches('#list .tile')&&filter==='all'&&!ARCH&&!TRASH?homeMediaIds():ORDER.list);else openNote(id);
});
function openItem(id){const it=items.get(id);if(!it)return;if(it.kind==='note')openNote(id);else openViewer(id,[id])}
function syncItemBtns(){
  syncRelations();syncMemo();
  const n=nId&&items.get(nId),v=vId&&items.get(vId);
  if(FAVFX&&FAVFX.id!==(FAVFX.b.id==='vFav'?vId:nId))favEnd();   // passando a un altro file l'effetto non lo segue
  [['#vFav',v],['#nbFav',n]].forEach(([q,i])=>{const b=$(q),on=!!(i&&i.fav);b.classList.toggle('faved',on);b.setAttribute('aria-pressed',on);b.setAttribute('aria-label',on?'Togli dai preferiti':'Aggiungi ai preferiti')});
  $('#nbFold').classList.toggle('on',!!folderOf(n));
}
// A mezzanotte cambiano «Oggi», «Ieri» e i giorni rimasti nel cestino.
let VDAY=new Date().toDateString();
function refreshDay(){
  if(document.hidden||!BOOTED)return;
  const day=new Date().toDateString();
  if(day!==VDAY){VDAY=day;render()}
}
setInterval(refreshDay,30000);
document.addEventListener('visibilitychange',refreshDay);
