/* ---------- cartelle: dialoghi e azioni ---------- */
function secTitle(){if(filter.startsWith('f:')){const f=FOLDERS.get(filter.slice(2));return f&&!f.del?f.name:'Cartella'}return SEC[filter]||'Archivio'}
const skey=()=>filter.startsWith('f:')?'every':filter;
const backView=()=>filter.startsWith('f:')&&PREVF==='folders'?'folders':'all';
function smartHeader(f,list){
  const s=f.smart;
  const rules=[s.query,({file:'File',media:'Foto e video',pdf:'PDF',note:'Note'})[s.type],s.fav?'Preferiti':'',rangeCaption(s.range)].filter(Boolean);
  return folhead(f.id,list.length)+(s.info?'<p class="smart-info">'+esc(s.info)+'</p>':'')
    +'<p class="smart-info">'+(rules.length?'Regole · '+esc(rules.join(' · ')):'Collegamenti manuali')+'</p>'
    +'<button class="allbtn" data-links="'+esc(f.id)+'">Gestisci collegamenti'+chev()+'</button>'
}
