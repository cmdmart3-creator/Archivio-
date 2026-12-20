/* ---------- ricerca ---------- */
let searchLimit=40,searchScroll=0;
let filters={};
function documentLabel(i){return enabled('recognition')&&window.documentCategory?.(i)||''}
function matchesFilters(i){
  const f=filters;
  if(f.kind&&f.kind!==i.kind)return false;
  if(f.category&&documentLabel(i)!==f.category)return false;
  if(f.scope&&!!i.archived!==(f.scope==='archived'))return false;
  if(f.folder){
    const folder=FOLDERS.get(f.folder);
    if(f.folder==='*' ? folderOf(i) : !folder||folder.del||!inFolder(i,f.folder))return false
  }
  if(f.fav&&!i.fav)return false;
  if(f.rem&&(!i.rem?.at||i.rem.done||i.rem.arch))return false;
  return inRange(i,f.range)
}
function updateFilterBar(){
  const n=Object.keys(filters).length;
  $('#searchTools').hidden=!enabled('search');
  $('#toggleFilters').textContent=$('#filterForm').hidden?('Filtri'+(n?' · '+n:'')):'Annulla';
  $('#toggleFilters').setAttribute('aria-expanded',!$('#filterForm').hidden);
  $('#clearFilters').hidden=!n&&$('#filterForm').hidden
}
function closeFilters(){
  const wasOpen=!$('#filterForm').hidden;
  $('#filterForm').hidden=true;$('#sres').hidden=false;updateFilterBar();
  if(wasOpen)$('#sres').scrollTop=searchScroll
}
function applyFilters(value){
  filters=value;closeFilters();searchLimit=40;searchScroll=0;runSearch();$('#sres').scrollTop=0
}
function prepareFilters(){
  if(!enabled('search'))filters={};
  if(!enabled('recognition'))delete filters.category;
  if(filters.folder&&filters.folder!=='*'&&!fList().some(f=>f.id===filters.folder))delete filters.folder;
  closeFilters()
}
window.addEventListener('featureschange',()=>{
  prepareFilters();if(!$('#search').hidden)runSearch()
});
$('#toggleFilters').onclick=()=>{
  if(!$('#filterForm').hidden){closeFilters();return}
  searchScroll=$('#sres').scrollTop;
  $('#sq').blur();$('#search .ss').classList.add('full');
  $('#searchFolder').innerHTML='<option value="">Tutte</option><option value="*">Senza cartella</option>'+fList().map(f=>'<option value="'+esc(f.id)+'">'+esc(f.name)+(f.smart?' · Smart':'')+'</option>').join('');
  const categories=enabled('recognition')?[...new Set(liveItems().map(documentLabel).filter(Boolean))].sort():[];
  $('#categoryField').hidden=!categories.length;
  $('#searchCategory').innerHTML='<option value="">Tutte</option>'+categories.map(c=>'<option>'+esc(c)+'</option>').join('');
  for(const k of ['Kind','Scope','Category','Folder'])$('#search'+k).value=filters[k.toLowerCase()]||'';
  $('#searchFav').checked=!!filters.fav;$('#searchRem').checked=!!filters.rem;
  setRange('search',filters.range);
  $('#filterForm').hidden=false;$('#filterForm').scrollTop=0;$('#sres').hidden=true;updateFilterBar()
};
$('#filterForm').onsubmit=e=>{
  e.preventDefault();
  const range=readRange('search');if(range===false)return;
  const f={};if(range)f.range=range;
  for(const k of ['Kind','Scope','Category','Folder']){
    const v=$('#search'+k).value;if(v)f[k.toLowerCase()]=v
  }
  if($('#searchFav').checked)f.fav=true;
  if($('#searchRem').checked)f.rem=true;
  applyFilters(f)
};
$('#clearFilters').onclick=()=>applyFilters({});
$('#sq').addEventListener('focus',closeFilters);
function openSearch(){
  const el=$('#search'),ss=$('#search .ss'),q=$('#sq'),r=$('#sres');
  prepareFilters();
  const resume=!!q.value.trim()||!!Object.keys(filters).length;
  ss.classList.toggle('full',resume);
  showOv(el);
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
function closeSearch(){
  const el=$('#search');
  if(el.hidden||el.classList.contains('closing'))return;
  if(!$('#sres').hidden)searchScroll=$('#sres').scrollTop;
  $('#sq').blur();$('#search .ss').classList.remove('ai-on');hideOv(el);
}
$('#bSearch').addEventListener('click',openSearch);
$('#sx').addEventListener('click',closeSearch);
$('#sbg').addEventListener('click',closeSearch);
$('#sq').addEventListener('input',()=>{searchLimit=40;searchScroll=0;runSearch();$('#sres').scrollTop=0;const ss=$('#search .ss');ss.classList.toggle('ai-on',!!$('#sq').value.trim());clearTimeout(ss._ai);ss._ai=setTimeout(()=>ss.classList.remove('ai-on'),1300)});
$('#sq').addEventListener('focus',()=>$('.ss').classList.remove('full'));
$('#sq').addEventListener('blur',()=>{$('.ss').classList.add('full');window.scrollTo(window.scrollX,window.scrollY)});
$('#sq').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('#sq').blur()}});
const NORMC=new WeakMap();   // ogni modifica crea un oggetto nuovo: la cache si rinnova da sola
function searchText(i){let h=NORMC.get(i);if(h===undefined){h=norm([i.name,i.body,i.rem?.msg,i.text,KN[i.kind],i.exif&&i.exif.make,i.exif&&i.exif.model,i.exif&&i.exif.lens].join(' '));NORMC.set(i,h)}return h}
function runSearch(){
  const tk=norm($('#sq').value).split(/\s+/).filter(Boolean);const filtered=!!Object.keys(filters).length;
  const all=filtered?liveItems().filter(matchesFilters):liveItems();let res,label;
  if(!tk.length&&!filtered){res=all.sort((a,b)=>(b.updatedAt||b.addedAt)-(a.updatedAt||a.addedAt)).slice(0,6);label='Recenti'}
  else{res=all.filter(i=>{if(!tk.length)return true;const h=searchText(i);return tk.every(t=>h.includes(t))}).sort((a,b)=>(b.addedAt||0)-(a.addedAt||0));label=res.length?res.length+(res.length===1?' risultato':' risultati'):'Nessun risultato'}
  const more=res.length>searchLimit;res=res.slice(0,searchLimit);ORDER.search=res.map(i=>i.id);
  $('#sres').innerHTML=(res.length||tk.length||filtered?'<div class="slabel">'+label+'</div>':'')+res.map(row).join('')+(more?'<button class="allbtn" id="searchMore">Mostra altri risultati</button>':'');
  if(more)$('#searchMore').onclick=()=>{const count=res.length;searchLimit+=40;runSearch();$('#sres').querySelectorAll('[data-id],[data-note]')[count]?.focus()};
}
