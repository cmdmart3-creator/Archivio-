const resumeKey='archivio.resume';
function homeLimit(k){
  return UI.limits[k]||({photos:12,resume:8,recent:8})[k]||Infinity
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
  if(ids.join()!==recentIds().join())RESNEW=true;
  try{localStorage.setItem(resumeKey,JSON.stringify(ids))}catch(e){}
}
// Riprendi si riordina mentre il file copre ancora la Home, un attimo prima di scoprirla: chi torna la trova già a posto, senza movimenti.
let RESNEW=false,QUIET=false;
function resumeFresh(){
  if(!RESNEW||filter!=='all'||ARCH||TRASH)return;
  QUIET=true;try{render()}finally{QUIET=false}
}
// Da Media recenti il visore scorre tutte le foto e i video, non solo le anteprime mostrate.
const homeMediaIds=()=>[...items.values()].filter(i=>live(i)&&!i.archived&&!i.pending&&!i.note&&isMedia(i)).sort((a,b)=>recAt(b)-recAt(a)).map(i=>i.id);
// Un elenco chiuso lascia solo il titolo; la scelta resta tra un'apertura e l'altra.
function homeShut(k){
  const shut=!UI.shut.includes(k),focus=document.activeElement?.dataset.shut===k;
  UI.shut=shut?[...UI.shut,k]:UI.shut.filter(x=>x!==k);uiSave();render();
  // Il disegno ricrea il titolo: tastiera e VoiceOver restano lì, e la freccia gira dal verso che aveva.
  const b=$('#list [data-shut="'+k+'"]');if(!b)return;
  if(focus)b.focus({preventScroll:true});   // dopo un tocco Safari non lo dà al titolo: darglielo qui mostrerebbe il contorno
  if(!flowStill())b.querySelector('.chev').animate([{rotate:shut?'90deg':'0deg'},{}],{duration:280,easing:FLOW_EASE})
}
function homeView(all,warn=''){
  const H=UI.home,open=k=>!UI.shut.includes(k),rec=[...all].sort((a,b)=>recAt(b)-recAt(a));
  const media=H.photos?rec.filter(isMedia).slice(0,homeLimit('photos')):[],other=H.recent?rec.filter(i=>!H.photos||!isMedia(i)).slice(0,homeLimit('recent')):[];
  ORDER.fav=[];
  // Lo scorrimento del visore segue l’ordine scelto per le sezioni della Home.
  // Un elenco chiuso non entra né lì né nella selezione.
  const seen={photos:open('photos')?media:[],recent:open('recent')?other:[]};
  ORDER.list=uniqIds(H.order.filter(k=>seen[k]).flatMap(k=>seen[k]));
  const link=(key,label,count)=>'<button class="allbtn" data-f2="'+key+'"><span>'+label+'</span><span>'+count+chev()+'</span></button>';
  const blocks={
    cards:dash,
    loose:()=>link('loose','Da smistare',all.filter(isLoose).length),
    resume:()=>{
      const list=recentIds().map(id=>items.get(id)).filter(i=>i&&live(i)&&!i.archived&&!i.note);
      if(open('resume'))ORDER.fav=uniqIds(list);
      return list.length?'<section class="hsec">'+hhead('resume','Riprendi')+(open('resume')?'<div class="favs">'+list.map(favCard).join('')+'</div>':'')+'</section>':''
    },
    photos:()=>media.length?'<section class="hsec">'+hhead('photos','Media recenti','media','Tutti')+(open('photos')?'<div class="pstrip">'+media.map(tile).join('')+'</div>':'')+'</section>':'',
    recent:()=>other.length?'<section class="hsec">'+hhead('recent',H.photos?'File recenti':'Aggiunti di recente','every','Tutto')+group(seen.recent)+'</section>':''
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
