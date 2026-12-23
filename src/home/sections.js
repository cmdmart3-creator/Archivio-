const resumeKey='archivio.resume';
function homeLimit(k){
  return UI.limits[k]||({photos:12,resume:8,recent:8,favorites:12})[k]||Infinity
}
function limitControl(k){
  if(!HOME_LIMITS.includes(k))return '';
  const values=[1,2,3,4,5,6,8,10,12,16,20,24,30,40,50];
  if(UI.limits[k]&&!values.includes(UI.limits[k]))values.push(UI.limits[k]);
  const opts=values.sort((a,b)=>a-b).map(n=>'<option value="'+n+'"'+(UI.limits[k]===n?' selected':'')+'>'+n+'</option>');
  return '<label class="cCount">Mostra: <select data-count="'+k+'" aria-label="Numero di elementi: '+HOME_LABELS[k]+'"><option value="">Automatico</option>'+opts.join('')+'</select></label>'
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
// Da Media recenti il visore scorre tutte le foto e i video, non solo le anteprime mostrate.
const homeMediaIds=()=>[...items.values()].filter(i=>live(i)&&!i.archived&&!i.pending&&!i.note&&isMedia(i)).sort((a,b)=>recAt(b)-recAt(a)).map(i=>i.id);
function homeView(all,warn=''){
  const H=UI.home,favs=favItems(),rec=[...all].sort((a,b)=>recAt(b)-recAt(a));
  const media=H.photos?rec.filter(isMedia).slice(0,homeLimit('photos')):[],other=H.recent?rec.filter(i=>!H.photos||!isMedia(i)).slice(0,homeLimit('recent')):[];
  ORDER.fav=H.favorites?uniqIds(favs.slice(0,homeLimit('favorites'))):[];
  // Lo scorrimento del visore segue l’ordine scelto per le sezioni della Home.
  ORDER.list=uniqIds(H.order.indexOf('photos')<H.order.indexOf('recent')?media.concat(other):other.concat(media));
  const link=(key,label,count)=>'<button class="allbtn" data-f2="'+key+'"><span>'+label+'</span><span>'+count+chev()+'</span></button>';
  const strip=(title,list,key)=>'<section class="hsec">'+hhead(title,key,key?'Tutti '+favs.length:'')+'<div class="favs">'+list.map(favCard).join('')+'</div></section>';
  const blocks={
    cards:dash,
    loose:()=>link('loose','Da smistare',all.filter(isLoose).length),
    resume:()=>{
      const list=recentIds().map(id=>items.get(id)).filter(i=>i&&live(i)&&!i.archived&&!i.note);
      ORDER.fav=ORDER.fav.concat(uniqIds(list));
      return list.length?strip('Riprendi',list,''):''
    },
    favorites:()=>favs.length?strip('Preferiti',favs.slice(0,homeLimit('favorites')),'fav'):all.length?'<p class="favhint">'+ico('star',18)+'<span>Tieni premuto un elemento per i preferiti.</span></p>':'',
    photos:()=>media.length?'<section class="hsec">'+hhead('Media recenti','media','Tutti')+'<div class="pstrip">'+media.map(tile).join('')+'</div>'+'</section>':'',
    recent:()=>other.length?'<section class="hsec">'+hhead(H.photos?'File e note recenti':'Aggiunti di recente','every','Tutto')+group(other)+'</section>':''
  };
  const parts=H.order.map(k=>[k,H[k]?blocks[k]():'']),at=parts.findIndex(([k])=>k==='cards');
  const join=list=>list.map(([,x])=>x).join(''),shown=!!parts[at][1],after=(shown?warn:'')+join(parts.slice(at+1));
  // Schedario: ciò che sta sotto i riquadri vive in un cassetto che scorre dietro di loro.
  const html=(shown?'':warn)+join(parts.slice(0,at+1))+(shown&&after?'<div class="drawer">'+after+'</div>':after);
  // Un cambio di sezione o limite può nascondere elementi già selezionati.
  if(SEL.on){
    const visible=new Set([...ORDER.fav,...ORDER.list]);
    for(const id of SEL.ids)if(!visible.has(id))SEL.ids.delete(id);
    selCount()
  }
  return html
}
