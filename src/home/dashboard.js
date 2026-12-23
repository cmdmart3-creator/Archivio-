// La Home e la Personalizzazione condividono la stessa struttura dei riquadri.
function homeInfo(){
  const all=liveItems().filter(i=>!i.archived&&!i.note),cnt=k=>all.filter(k).length,bytes=all.reduce((t,i)=>t+(i.size||0),0);
  const favs=favItems(),weight=l=>fmtSize(l.reduce((t,i)=>t+(i.size||0),0)),size=f=>weight(all.filter(f));
  const counts={media:cnt(isMedia),file:cnt(isFile),folder:fList().length,fav:favs.length};
  // Dalla v124 il testo sotto il numero aggiunge un'informazione invece di ripetere il titolo:
  // spazio occupato per Media, File e Preferiti, elementi contenuti per Cartelle.
  // Come nelle schede: note comprese, cartelle Smart comprese, ogni elemento contato una volta sola.
  const smart=fList().filter(f=>f.smart),inFolders=all.filter(i=>folderOf(i)||smart.some(f=>linked(i,f))).length;
  const info={media:['Media',size(isMedia)],file:['File',size(isFile)],folder:['Cartelle',inFolders===1?'1 elemento':inFolders+' elementi'],fav:['Preferiti',weight(favs)]};
  return {all,bytes,counts,info}
}
function dash(preview=false){
  const {all,bytes,counts,info}=homeInfo(),D=UI.dash,small=D.order.filter(k=>(preview||D[k])&&info[k]),showAll=preview||D.all;
  if(!showAll&&!small.length)return '';
  const attrs=(key,f)=>preview?'':' data-f2="'+f+'"';
  const stat=(n,sub)=>'<span class="dstat"><span class="num">'+pad2(n)+'</span><span class="sub" style="display:block">'+sub+'</span></span>';
  const card=k=>{
    const [label,sub]=info[k];
    return '<button type="button" class="dcard d-'+k+' d-cat"'+attrs(k,k==='folder'?'folders':k)+'><span class="dhead"><span class="lbl">'+label+'</span></span>'+stat(counts[k],sub)+'</button>'
  };
  const summary=showAll?'<'+(preview?'button type="button"':'div role="button" tabindex="0"')+' class="dcard wide d-all"'+attrs('all','all')+'><span class="top2"><span class="lbl">Tutto l\'archivio</span></span>'+stat(all.length,'elementi · '+fmtSize(bytes))+'</'+(preview?'button':'div')+'>':'';
  return '<div class="dash" data-tiles="'+small.length+'">'+(preview?'':'<div class="lip"><button type="button" aria-label="Schiaccia i riquadri"></button></div>')+'<i class="pane" aria-hidden="true"><b class="bg"></b></i>'+summary+small.map(card).join('')+'</div>'
}

// Il numero grande di una sezione, con lo stesso dettaglio della Home.
function sectionNumber(v,n){
  const {all,bytes,info}=homeInfo(),key=v==='folders'?'folder':v;
  const sub=v.startsWith('f:')?(n===1?'elemento':'elementi'):v==='every'?(n===1?'elemento':'elementi')+' · '+fmtSize(bytes):info[key]?.[1]??(n===1?'elemento':'elementi');
  return '<div class="secn" data-n="'+pad2(n)+'" role="img" aria-label="'+n+' '+(v==='folders'?n===1?'cartella':'cartelle':n===1?'elemento':'elementi')+'"><span>'+sub+'</span></div>'
}
