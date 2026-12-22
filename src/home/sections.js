const resumeKey='archivio.resume';
function homeLimit(k){
  return UI.limits[k]||({photos:12,resume:8,recent:8,favorites:12})[k]||Infinity
}
function limitControl(k){
  if(!HOME_LIMITS.includes(k))return '';
  const values=[1,2,3,4,5,6,8,10,12,16,20,24,30,40,50];
  if(UI.limits[k]&&!values.includes(UI.limits[k]))values.push(UI.limits[k]);
  const opts=values.sort((a,b)=>a-b).map(n=>'<option value="'+n+'"'+(UI.limits[k]===n?' selected':'')+'>'+n+'</option>');
  return '<label class="cCount" data-home-count="'+k+'">Mostra: <select data-count="'+k+'" aria-label="Numero di elementi: '+HOME_LABELS[k]+'"><option value="">Automatico</option>'+opts.join('')+'</select></label>'
}
function recentIds(){
  try{
    const ids=JSON.parse(localStorage.getItem(resumeKey));
    if(Array.isArray(ids))return [...new Set(ids.filter(id=>typeof id==='string'))].slice(0,homeLimit('resume'))
  }catch(e){}
  return []
}
function rememberOpen(i){
  if(!UI.home.resume||!i||i.note||i.archived||!live(i))return;
  const ids=[i.id,...recentIds().filter(id=>id!==i.id)].slice(0,homeLimit('resume'));
  try{localStorage.setItem(resumeKey,JSON.stringify(ids))}catch(e){}
}
function upcoming(){
  const start=endToday(),end=new Date(start);end.setDate(end.getDate()+7);
  const rows=remItems().filter(i=>!i.rem.done&&i.rem.at>start&&i.rem.at<=+end).sort((a,b)=>a.rem.at-b.rem.at);
  return rows.length?'<section class="hsec">'+hhead('In scadenza','','')+'<div class="rlist">'+rows.slice(0,homeLimit('soon')).map(remRow).join('')+'</div></section>':''
}
const quickActions={note:'Nuova nota',files:'Aggiungi file',cal:'Calendario',folder:'Nuova cartella'};
function quickChoices(){
  return [...Object.entries(quickActions),...fList().map(f=>['f:'+f.id,f.name])]
}
function quickControls(){
  return '<section id="quickChoices" class="cBlock"'+(UI.home.quick?'':' hidden')+'><h3 class="cgt">Azioni e cartelle di accesso rapido</h3><p class="fn cHint">Seleziona le azioni e le cartelle da mostrare. Senza selezione vedrai tutte le cartelle e il pulsante per crearne una.</p><div class="cgrp">'+
    quickChoices().map(([k,name])=>'<label class="cr inl"><span>'+esc(name)+'</span><input type="checkbox" class="sw" switch data-shortcut="'+esc(k)+'"'+(UI.shortcuts.includes(k)?' checked':'')+'></label>').join('')+'</div></section>'
}
function quickView(){
  const choices=new Map(quickChoices());
  let keys=UI.shortcuts.filter(k=>choices.has(k));
  if(!keys.length)keys=[...choices.keys()].filter(k=>k.startsWith('f:')).concat('folder');
  keys=keys.slice(0,homeLimit('quick'));
  return '<section class="hsec">'+hhead('Accesso rapido','','')+'<div class="favs shortcuts">'+keys.map(k=>{
    const folder=k.startsWith('f:');
    const attr=folder?'data-fopen="'+esc(k.slice(2))+'"':'data-action-quick="'+k+'"';
    return '<button class="allbtn" '+attr+'>'+ico(folder?'folder':({note:'pen',files:'plus',cal:'cal',folder:'plus'})[k],18)+'<span>'+esc(choices.get(k))+'</span></button>'
  }).join('')+'</div></section>'
}
$('#list').addEventListener('click',e=>{
  const action=e.target.closest('[data-action-quick]')?.dataset.actionQuick;if(!action)return;
  if(SEL.on)endSel();
  if(action==='folder')newFolder();
  else if(action==='note')openNote(null);
  else if(action==='cal')$('#bCal').click();
  else if(action==='files')$('#bAdd').click()
});
// Da Foto recenti il visore scorre tutte le foto, non solo le anteprime mostrate.
const homeMediaIds=()=>[...items.values()].filter(i=>live(i)&&!i.archived&&!i.pending&&!i.note&&isMedia(i)).sort((a,b)=>recAt(b)-recAt(a)).map(i=>i.id);
function homeView(all){
  const H=UI.home,favs=favItems(),rec=[...all].sort((a,b)=>recAt(b)-recAt(a));
  const media=H.photos?rec.filter(isMedia).slice(0,homeLimit('photos')):[],other=H.recent?rec.filter(i=>!isMedia(i)).slice(0,homeLimit('recent')):[];
  ORDER.fav=H.favorites?uniqIds(favs.slice(0,homeLimit('favorites'))):[];
  // Lo scorrimento del visore segue l’ordine scelto per le sezioni della Home.
  ORDER.list=uniqIds(H.order.indexOf('photos')<H.order.indexOf('recent')?media.concat(other):other.concat(media));
  const link=(key,label,count)=>'<button class="allbtn" data-f2="'+key+'"><span>'+label+'</span><span>'+count+chev()+'</span></button>';
  const strip=(title,list,key)=>'<section class="hsec">'+hhead(title,key,key?'Tutti '+favs.length:'')+'<div class="favs">'+list.map(favCard).join('')+'</div></section>';
  const blocks={
    due:dueBar,cards:dash,soon:upcoming,
    loose:()=>link('loose','Da smistare',all.filter(isLoose).length),
    quick:quickView,
    resume:()=>{
      const list=recentIds().map(id=>items.get(id)).filter(i=>i&&live(i)&&!i.archived&&!i.note);
      ORDER.fav=ORDER.fav.concat(uniqIds(list));
      return list.length?strip('Riprendi',list,''):''
    },
    favorites:()=>favs.length?strip('Preferiti',favs.slice(0,homeLimit('favorites')),'fav'):all.length?'<p class="favhint">'+ico('star',18)+'<span>Tieni premuto un elemento per i preferiti.</span></p>':'',
    photos:()=>media.length?'<section class="hsec">'+hhead('Foto recenti','media','Tutte')+'<div class="pstrip">'+media.map(tile).join('')+'</div>'+'</section>':'',
    recent:()=>other.length?'<section class="hsec">'+hhead('File e note recenti','every','Tutto')+group(other)+'</section>':''
  };
  const parts=H.order.map(k=>[k,H[k]?blocks[k]():'']),at=parts.findIndex(([k])=>k==='cards');
  const join=list=>list.map(([,x])=>x).join(''),after=join(parts.slice(at+1));
  // Schedario: ciò che sta sotto i riquadri vive in un cassetto che scorre dietro di loro.
  const html=join(parts.slice(0,at+1))+(UI.layout==='schedario'&&parts[at][1]&&after?'<div class="drawer"><i class="dfade"></i>'+after+'</div>':after);
  // Un cambio di sezione o limite può nascondere elementi già selezionati.
  if(SEL.on){
    const visible=new Set([...ORDER.fav,...ORDER.list]);
    for(const id of SEL.ids)if(!visible.has(id))SEL.ids.delete(id);
    selCount()
  }
  return html
}
