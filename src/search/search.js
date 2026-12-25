/* ---------- ricerca ---------- */
let searchLimit=40,searchScroll=0;
let filters={},searchTrash=false;
// Dal cestino si cerca solo tra gli elementi eliminati.
const searchItems=()=>TRASH?[...items.values()].filter(inTrash):liveItems();
function documentLabel(i){return documentCategory(i)||''}
function matchesFilters(i){
  const f=filters;
  if(f.kind&&f.kind!==i.kind)return false;
  if(f.category&&documentLabel(i)!==f.category)return false;
  // Un allegato sta dove sta la sua nota.
  const home=i.note&&items.get(i.note)||i;
  if(f.scope&&!!(i.archived||home.archived)!==(f.scope==='archived'))return false;
  if(f.folder){
    const folder=FOLDERS.get(f.folder);
    if(f.folder==='*' ? folderOf(home) : !folder||folder.del||!inFolder(home,f.folder))return false
  }
  if(f.fav&&!i.fav)return false;
  return inRange(i,f.range)
}
// Filtri rapidi (tipo, preferiti) sempre visibili; gli altri nel pannello Filtri.
// Ogni scelta si applica subito; i filtri attivi compaiono come chip rimovibili.
const QUICK_KINDS=[['image','Foto'],['video','Video'],['pdf','PDF'],['note','Note'],['text','Testo'],['doc','Altri file']];
let searchCount=0;
function rangeParts(r){
  if(!r)return [];
  const date=fmtDay,parts=[];
  if(r.days||r.from||r.to){
    const when=r.days?(r.days===1?'Oggi':'Ultimi '+r.days+' giorni'):r.from&&r.from===r.to?'Il '+date(r.from):r.from&&r.to?date(r.from)+' – '+date(r.to):r.from?'Dal '+date(r.from):'Fino al '+date(r.to);
    parts.push(['date',(r.basis==='taken'?'Scatto: ':'')+when])
  }
  if(r.min!=null||r.max!=null){
    const preset=RANGE_SIZES.find(([,,min,max])=>(r.min??null)===min&&(r.max??null)===max);
    parts.push(['size',preset?preset[1]:r.min!=null&&r.max!=null?dec(r.min)+'–'+rangeMB(r.max):r.min!=null?'Da '+rangeMB(r.min):'Fino a '+rangeMB(r.max)])
  }
  return parts
}
function activeFilters(){
  const f=filters,out=[];
  if(f.folder)out.push(['folder',f.folder==='*'?'Senza cartella':FOLDERS.get(f.folder)?.name||'Cartella']);
  if(f.scope)out.push(['scope',f.scope==='archived'?'Archiviati':'Attivi']);
  if(f.category)out.push(['category',f.category]);
  for(const [k,label] of rangeParts(f.range))out.push(['range.'+k,label]);
  return out
}
function dropFilter(key){
  const f={...filters};
  if(key.startsWith('range.')){
    const r={...f.range};
    for(const k of key==='range.date'?['days','from','to','basis']:['min','max'])delete r[k];
    f.range=cleanRange(r);if(!f.range)delete f.range
  }else delete f[key];
  return f
}
function updateFilterBar(){
  const open=!$('#filterForm').hidden,adv=activeFilters();
  $('#toggleFilters').hidden=TRASH;
  $('#toggleFilters').textContent='Filtri'+(adv.length?' · '+adv.length:'');
  $('#toggleFilters').setAttribute('aria-expanded',open);
  const kinds=new Set(searchItems().map(i=>i.kind));
  const chip=(attr,label,on)=>({on,html:'<button type="button" class="qf'+(on?' on':'')+'" '+attr+' aria-pressed="'+on+'">'+label+'</button>'});
  const quick=[...QUICK_KINDS.filter(([k])=>kinds.has(k)||filters.kind===k).map(([k,label])=>chip('data-kind="'+k+'"',label,filters.kind===k)),
    ...(TRASH?[]:[chip('data-flag="fav"',ico('star',14)+'Preferiti',!!filters.fav)])];
  // I filtri rapidi restano al loro posto: quelli attivi cambiano solo colore.
  $('#quickFilters').innerHTML=adv.map(([k,label])=>'<button type="button" class="qf on x" data-drop="'+k+'" aria-label="Rimuovi filtro '+esc(label)+'">'+esc(label)+''+ico('x',14)+'</button>').join('')
    +quick.map(c=>c.html).join('')
    +(Object.keys(filters).length?'<button type="button" class="qf clear" data-clear aria-label="Azzera filtri">'+ico('x',18)+'</button>':'');
  $('#clearFilters').hidden=!adv.length;
  const query=!!$('#sq').value.trim(),filtered=!!Object.keys(filters).length;
  $('#applyFilters').textContent=!query&&!filtered?'Fatto':searchCount?'Mostra '+searchCount+(searchCount===1?' risultato':' risultati'):'Nessun risultato'
}
function closeFilters(){
  const wasOpen=!$('#filterForm').hidden;
  $('#filterForm').hidden=true;$('#sres').hidden=false;updateFilterBar();
  if(wasOpen)$('#sres').scrollTop=searchScroll
}
// Aggiorna risultati e conteggio; il pannello resta com'è.
function setFilters(value){
  filters=value;searchLimit=40;searchScroll=0;runSearch();$('#sres').scrollTop=0;updateFilterBar()
}
function applyFilters(value){setFilters(value);closeFilters()}
function prepareFilters(){
  if(filters.folder&&filters.folder!=='*'&&!fList().some(f=>f.id===filters.folder))delete filters.folder;
  closeFilters()
}
window.addEventListener('featureschange',()=>{
  prepareFilters();if(!$('#search').hidden)runSearch()
});
$('#quickFilters').onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  const {kind,flag,drop}=b.dataset,x=$('#quickFilters').scrollLeft;
  let f={...filters};
  if(kind){if(f.kind===kind)delete f.kind;else f.kind=kind}
  else if(flag){if(f[flag])delete f[flag];else f[flag]=true}
  else if(drop)f=dropFilter(drop);
  else f={};
  setFilters(f);
  if(!$('#filterForm').hidden)fillFilterForm();
  $('#quickFilters').scrollLeft=x;
  // Il fuoco resta sul chip toccato (o su Filtri se il chip è sparito).
  const sel=kind?'[data-kind="'+kind+'"]':flag?'[data-flag="'+flag+'"]':'';
  (sel&&$('#quickFilters '+sel)||$('#toggleFilters')).focus({preventScroll:true})
};
function fillFilterForm(){
  $('#searchFolder').innerHTML='<option value="">Tutte</option><option value="*">Senza cartella</option>'+fList().map(f=>'<option value="'+esc(f.id)+'">'+esc(f.name)+(f.smart?' · Smart':'')+'</option>').join('');
  const categories=[...new Set(liveItems().map(documentLabel).filter(Boolean))].sort();
  $('#categoryField').hidden=!categories.length;
  $('#searchCategory').innerHTML='<option value="">Tutte</option>'+categories.map(c=>'<option>'+esc(c)+'</option>').join('');
  for(const k of ['Scope','Category','Folder'])$('#search'+k).value=filters[k.toLowerCase()]||'';
  setRange('search',filters.range)
}
// Legge il pannello: un intervallo non valido lascia attivi i filtri precedenti.
function readFilterForm(){
  const range=readRange('search');if(range===false)return null;
  const f={};
  for(const k of ['kind','fav'])if(filters[k])f[k]=filters[k];
  if(range)f.range=range;
  for(const k of ['Scope','Category','Folder']){
    const v=$('#search'+k).value;if(v)f[k.toLowerCase()]=v
  }
  return f
}
$('#toggleFilters').onclick=()=>{
  if(!$('#filterForm').hidden){closeFilters();return}
  searchScroll=$('#sres').scrollTop;
  $('#sq').blur();$('#search .ss').classList.add('full');
  fillFilterForm();
  $('#filterForm').hidden=false;$('#filterForm').scrollTop=0;$('#sres').hidden=true;updateFilterBar()
};
$('#filterForm').addEventListener('change',()=>{if($('#filterForm').hidden)return;const f=readFilterForm();if(f)setFilters(f)});
$('#filterForm').onsubmit=e=>{
  e.preventDefault();
  const f=readFilterForm();if(f)applyFilters(f)
};
$('#clearFilters').onclick=()=>{
  const f={};for(const k of ['kind','fav'])if(filters[k])f[k]=filters[k];
  setFilters(f);fillFilterForm()
};
$('#sq').addEventListener('focus',closeFilters);
// Con la tastiera aperta iOS usa il trascinamento per spostare la pagina dietro, anche se la lista può scorrere.
// Finché il campo è attivo il gesto non arriva a iOS: la lista si muove da qui, con la sua inerzia.
let searchDrag=null,searchGlide=0;
const stopGlide=()=>{cancelAnimationFrame(searchGlide);searchGlide=0};
$('#search').addEventListener('touchstart',e=>{
  stopGlide();const t=e.touches[0];
  searchDrag=e.touches.length===1?{x:t.clientX,y:t.clientY,last:t.clientY,at:e.timeStamp,v:0,typing:document.activeElement===$('#sq'),
    box:e.target.closest('#sres,#filterForm'),chips:!!e.target.closest('#quickFilters'),axis:''}:null
},{passive:true});
$('#search').addEventListener('touchmove',e=>{
  const d=searchDrag;if(!d||e.touches.length!==1)return;
  const t=e.touches[0],dx=t.clientX-d.x,dy=t.clientY-d.y,box=d.box;
  if(!dx&&!dy)return;
  d.axis=d.axis||(Math.abs(dx)>Math.abs(dy)?'x':'y');
  if(d.chips&&d.axis==='x')return;
  if(!d.typing){
    if(e.target.closest('input,select')||!dy)return;
    const can=box&&(dy<0?box.scrollTop+box.clientHeight<box.scrollHeight-1:box.scrollTop>0);
    if(!can&&e.cancelable)e.preventDefault();
    return
  }
  if(e.cancelable)e.preventDefault();
  if(!box)return;
  const step=d.last-t.clientY,ms=Math.max(1,e.timeStamp-d.at);
  box.scrollTop+=step;d.v=d.v*.3+step/ms*.7;d.last=t.clientY;d.at=e.timeStamp
},{passive:false});
$('#search').addEventListener('touchend',e=>{
  const d=searchDrag;searchDrag=null;
  if(!d?.typing||!d.box||e.timeStamp-d.at>80||Math.abs(d.v)<.1)return;
  let v=Math.max(-4,Math.min(4,d.v)),pos=d.box.scrollTop,then=performance.now();
  const glide=now=>{
    const ms=Math.min(40,Math.max(0,now-then)),max=d.box.scrollHeight-d.box.clientHeight;then=now;
    pos+=v*ms;v*=Math.pow(.998,ms);d.box.scrollTop=pos;
    searchGlide=pos>0&&pos<max&&Math.abs(v)>.02?requestAnimationFrame(glide):0
  };
  searchGlide=requestAnimationFrame(glide)
});
$('#search').addEventListener('touchcancel',()=>{searchDrag=null});
$('#sq').addEventListener('input',stopGlide);
// Il pannello resta sopra la tastiera, così anche l'ultima riga è raggiungibile.
// Con la tastiera aperta la ricerca e il pannello delle cartelle finiscono sopra.
window.visualViewport?.addEventListener('resize',()=>{for(const el of [$('#search .ss'),$('#fdlg')])el.style.setProperty('--vvh',visualViewport.height+'px')});
function openSearch(){
  const el=$('#search'),ss=$('#search .ss'),q=$('#sq'),r=$('#sres');
  // Testo e filtri non passano dall'archivio al cestino, né viceversa.
  if(searchTrash!==TRASH){searchTrash=TRASH;q.value='';filters={};searchLimit=40;searchScroll=0}
  q.placeholder=TRASH?'Cerca nel cestino':'Cerca file e note';
  prepareFilters();
  const resume=!!q.value.trim()||!!Object.keys(filters).length;
  ss.classList.toggle('full',resume);
  showOv(el);
  pillFly(true);
  runSearch();
  clearTimeout(r._t);r.classList.remove('enter');
  if(resume){
    // Lascia la tastiera chiusa e ripristina la posizione anche dopo «Mostra altri risultati».
    $('#sx').focus({preventScroll:true});
    r.scrollTop=searchScroll;
  }else{
    q.focus();r.scrollTop=0;
    r.classList.add('enter');
    r._t=setTimeout(()=>r.classList.remove('enter'),600);
  }
}
// still: si esce aprendo un risultato, senza far tornare giù la capsula.
function closeSearch(still){
  const el=$('#search');
  if(el.hidden||el.classList.contains('closing'))return;
  stopGlide();
  if(!$('#sres').hidden)searchScroll=$('#sres').scrollTop;
  $('#sq').blur();$('#search .ss').classList.remove('ai-on');if(still===true)el.classList.remove('fly');else pillFly(false);hideOv(el);
}
$('#bSearch').addEventListener('click',openSearch);
$('#sx').addEventListener('click',closeSearch);
$('#sbg').addEventListener('click',closeSearch);
$('#sq').addEventListener('input',()=>{searchLimit=40;searchScroll=0;runSearch();$('#sres').scrollTop=0;const ss=$('#search .ss');airOn(ss,!!$('#sq').value.trim());clearTimeout(ss._ai);ss._ai=setTimeout(()=>ss.classList.remove('ai-on'),1300)});
$('#sq').addEventListener('focus',()=>$('.ss').classList.remove('full'));
$('#sq').addEventListener('blur',()=>{$('.ss').classList.add('full');window.scrollTo(window.scrollX,window.scrollY)});
$('#sq').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('#sq').blur()}});
const NORMC=new WeakMap();   // ogni modifica crea un oggetto nuovo: la cache si rinnova da sola
function searchText(i){let h=NORMC.get(i);if(h===undefined){h=norm([i.name,i.body,i.text,memoOf(i),KN[i.kind],i.exif&&i.exif.make,i.exif&&i.exif.model,i.exif&&i.exif.lens].join(' '));NORMC.set(i,h)}return h}
// Elementi e cartelle che contengono tutte le parole: prima quelle nel titolo, poi i più recenti.
function searchFor(terms,pool,folders){
  const res=pool.filter(i=>{const h=searchText(i);return terms.every(t=>findTerm(h,t))});
  const rank=terms.length?new Map(res.map(i=>[i,titleRank(i,terms)])):null;
  res.sort((a,b)=>(rank?rank.get(a)-rank.get(b):0)||(b.addedAt||0)-(a.addedAt||0));
  // Una cartella si trova dal nome e dalle parole della sua nota.
  return {res,folders:terms.length?folders.filter(f=>{const h=norm(f.name+' '+folderMemo(f));return terms.every(t=>findTerm(h,t))}):[]}
}
// I refusi si cercano solo quando si smette di scrivere, così ogni lettera resta immediata.
let typoTimer=0;
function suggestTitle(tk,all,shown){
  // Qui la parola esiste già da qualche parte: si guardano solo gli elementi che non la contengono.
  const next=fixTitle(tk,all,shown,false);if(!next||next.terms.some((t,k)=>t.t!==tk[k].t&&tk[k].t.length<6))return;
  const {res,folders}=searchFor(next.terms,all,shown),n=res.length+folders.length,words=next.terms.map(t=>t.t).join(' ');
  if(!n)return;
  $('#sres .slabel')?.insertAdjacentHTML('afterend','<button class="allbtn" id="searchFix"><span>Forse cercavi «'+esc(words)+'»</span><span>'+n+'</span></button>');
  $('#searchFix').onclick=()=>{$('#sq').value=words;searchLimit=40;searchScroll=0;runSearch();$('#sres').scrollTop=0}
}
function runSearch(typos=false){
  clearTimeout(typoTimer);
  let tk=searchTerms($('#sq').value);const filtered=!!Object.keys(filters).length;
  const every=searchItems(),all=filtered?every.filter(matchesFilters):every;let res,folders=[],label,help='';
  if(!tk.length&&!filtered){res=all.sort((a,b)=>TRASH?b.trashedAt-a.trashedAt:(b.updatedAt||b.addedAt)-(a.updatedAt||a.addedAt)).slice(0,6);label=TRASH?'Eliminati di recente':'Recenti'}
  else{
    const pool=TRASH?[]:fList(),shown=filtered?[]:pool;
    ({res,folders}=searchFor(tk,all,shown));
    let fixed='';
    if(!res.length&&!folders.length&&tk.length){
      // Prima i filtri, che nascondono risultati veri; poi i refusi.
      const free=filtered?searchFor(tk,every,pool):null,n=free?free.res.length+free.folders.length:0;
      if(n)help='<button class="allbtn" id="searchFree"><span>Cerca senza filtri</span><span>'+n+'</span></button>';
      else{
        // A parità di errori vince il titolo.
        const next=typos===true?[fixTitle(tk,all,shown),fixTypos(tk,all,shown)].filter(Boolean).sort((a,b)=>a.cost-b.cost):[];
        for(const {terms} of next){
          const found=searchFor(terms,all,shown);
          if(found.res.length||found.folders.length){tk=terms;({res,folders}=found);fixed=terms.map(t=>t.t).join(' ');break}
        }
        if(!fixed){
          if(typos!==true&&tk.some(t=>/^[a-z]{4,}$/.test(t.t)))typoTimer=setTimeout(()=>{if(!$('#search').hidden)runSearch(true)},250);
          help='<p class="shelp">'+(tk.length>1?'Prova con meno parole.':'Controlla come è scritta o prova con una parola più breve.')+'</p>'
        }
      }
    }
    // Trovata solo dentro i testi, ma un titolo le somiglia: si propone, senza togliere i risultati.
    else if(res.length&&!folders.length&&tk.some(t=>/^[a-z]{6,}$/.test(t.t))&&titleRank(res[0],tk))typoTimer=setTimeout(()=>{if(!$('#search').hidden)suggestTitle(tk,all,shown)},250);
    const n=res.length+folders.length;
    label=(fixed?'Forse cercavi «'+esc(fixed)+'» · ':'')+(n?n+(n===1?' risultato':' risultati'):'Nessun risultato')
  }
  searchCount=res.length+folders.length;const more=res.length>searchLimit;res=res.slice(0,searchLimit);ORDER.search=res.map(i=>i.id);
  $('#sres').innerHTML=(res.length||tk.length||filtered?'<div class="slabel">'+label+'</div>':'')+help+folders.map(f=>folderRow(f,tk)).join('')+res.map(i=>row(i,tk)).join('')+(more?'<button class="allbtn" id="searchMore">Mostra altri risultati</button>':'');
  if(more)$('#searchMore').onclick=()=>{const count=res.length;searchLimit+=40;runSearch(typos);$('#sres').querySelectorAll('[data-id],[data-note]')[count]?.focus()};
  if($('#searchFree'))$('#searchFree').onclick=()=>{setFilters({});$('#toggleFilters').focus({preventScroll:true})}
}
