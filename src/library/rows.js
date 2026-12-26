// Il tipo di un elemento, al singolare.
const KN={image:'Foto',video:'Video',pdf:'PDF',text:'Testo',doc:'File'};
/* ---------- elenco ---------- */
const SEL={on:false,ids:new Set()};const ORDER={list:[],search:[],fav:[]};
const mk=i=>SEL.on?'<span class="mk'+(SEL.ids.has(i.id)?' on':'')+'">'+(SEL.ids.has(i.id)?ico('check',14):'')+'</span>':'';
const selc=i=>SEL.on&&SEL.ids.has(i.id)?' sel':'';
// Durante la selezione lo stato si legge anche con VoiceOver.
const press=i=>SEL.on?' aria-pressed="'+SEL.ids.has(i.id)+'"':'';
const chev=()=>ico('chev',16).replace('<svg','<svg class="chev"');
const PEND=[],NEW=new Set();
const pop=i=>NEW.has(i.id)?' pop':'';
const left=i=>Math.max(1,Math.ceil((i.trashedAt+TRASH_DAYS*864e5-Date.now())/864e5));
const leftText=i=>'Si elimina tra '+left(i)+(left(i)===1?' giorno':' giorni');
const tsub=(i,base)=>TRASH&&i.trashedAt?leftText(i):base;
// Negli elenchi la stella sta nella riga dei dettagli, con un nome per VoiceOver.
const favIn=i=>i.fav&&!(TRASH&&i.trashedAt)?ico('star',14).replace('aria-hidden="true"','class="rfav" role="img" aria-label="Preferito"'):'';
const tmark=i=>(i.fav&&!TRASH?ico('star',14).replace('<svg','<svg class="fv"'):'')+(memoOf(i)?ico('pen',14).replace('<svg','<svg class="tmemo"'):'')+(SIZEB?'<span class="sz">'+fmtSize(i.size)+'</span>':'');
// Senza anteprima: un file è una pagina con l'angolo piegato e l'estensione, una nota un foglietto con le righe.
const EXTC={PDF:'red',XLS:'green',XLSX:'green',XLSM:'green',ODS:'green',NUMBERS:'green',CSV:'green',TSV:'green',XLTX:'green',XLSB:'green',DOC:'blue',DOCX:'blue',DOCM:'blue',DOTX:'blue',ODT:'blue',RTF:'blue',PAGES:'blue',PPT:'gold',PPTX:'gold',ODP:'gold',ZIP:'gold',RAR:'gold','7Z':'gold',TAR:'gold',GZ:'gold',TGZ:'gold',MP3:'pink',M4A:'pink',WAV:'pink'};
// Il tipo di un file come lo si chiama a voce; per gli altri basta l'estensione.
const APPN=Object.fromEntries(Object.entries({Word:'doc docx docm dot dotx',Excel:'xls xlsx xlsm xlsb xltx',PowerPoint:'ppt pptx pptm pps ppsx',Pages:'pages',Numbers:'numbers',Keynote:'key',Blender:'blend',SolidWorks:'sldprt sldasm slddrw',Fusion:'f3d f3z'}).flatMap(([n,l])=>l.split(' ').map(x=>[x.toUpperCase(),n])));
const typeName=i=>{const x=isFile(i)&&extOf(i.name);return x&&x!=='TXT'&&(APPN[x]||x)||KN[i.kind]||'File'};
const glyph=(cls,h)=>'<span class="gl '+cls+'"><svg viewBox="0 0 36 36" aria-hidden="true">'+h+'</svg></span>';
const noteGlyph=()=>glyph('gnote','<rect class="pg" x="4.5" y="4.5" width="27" height="27" rx="7.5"/><path class="ti" d="M11 12.5h9"/><path class="ln" d="M11 18.5h14M11 24h10"/>');
const fileGlyph=i=>{const x=extOf(i.name);return glyph('gfile '+(EXTC[x]||''),'<path class="pg" d="M10.5 2.5h10.6l8.4 8.4v18.6a4 4 0 0 1-4 4h-15a4 4 0 0 1-4-4v-23a4 4 0 0 1 4-4z"/><path class="fo" d="M21.1 2.5l8.4 8.4h-5.4a3 3 0 0 1-3-3z"/>'+(x?'<text x="18" y="25.5" text-anchor="middle"'+(x.length>5?' class="xxs"':x.length>3?' class="xs"':'')+'>'+esc(x)+'</text>':'<path class="ln" d="M12 18.5h12M12 24h8"/>'))};
// L'estensione sopra la miniatura, solo dove il nome del file non si legge (allegati). Altrove il tipo è scritto nel testo.
const typeTag=i=>{const x=isFile(i)&&extOf(i.name);return x?'<span class="ty" aria-hidden="true">'+esc(x)+'</span>':''};
const rowPic=(i,now)=>{const t=thumbPic(i.id,now);return t?'<span class="ic'+(isFile(i)?' page':'')+'">'+t+'</span>':fileGlyph(i)};
// Creare insieme gli indirizzi di migliaia di anteprime blocca l'app per secondi: i primi subito, gli altri poco alla volta.
let URLNOW=100,thumbTodo=[],thumbT=0;
const thumbPic=(id,now)=>!thumbs.has(id)?'':'<img '+(now||thumbs.made(id)||URLNOW-->0?'src="'+thumbs.get(id):'data-th="'+esc(id))+'" alt="" loading="lazy" decoding="async">';
function thumbFill(after){
  thumbTodo=[...document.querySelectorAll('#list img[data-th]')].reverse();
  clearTimeout(thumbT);if(thumbTodo.length)thumbT=setTimeout(thumbStep,after)
}
function thumbStep(){
  for(const end=performance.now()+8;thumbTodo.length&&performance.now()<end;){
    const im=thumbTodo.pop(),u=im.isConnected&&thumbs.get(im.dataset.th);if(u){im.src=u;im.removeAttribute('data-th')}
  }
  if(thumbTodo.length)thumbT=setTimeout(thumbStep,16)
}
function tile(i){if(i.pending)return '<div class="tile ph-load" data-pid="'+esc(i.id)+'" aria-label="Caricamento '+esc(i.name)+'"><span class="ring" style="--p:'+(+i.p||0)+'"></span><span class="pname">'+esc(i.name)+'</span></div>';const t=thumbPic(i.id);return '<button class="tile'+selc(i)+pop(i)+'"'+press(i)+' data-id="'+esc(i.id)+'" aria-label="'+esc(i.name)+(memoOf(i)?', con nota':'')+(TRASH&&i.trashedAt?'. '+leftText(i):'')+'">'+mk(i)+(t||'<span class="ph">'+ico(i.kind==='video'?'play':'img',26)+'</span>')+tmark(i)+(TRASH&&i.trashedAt?'<span class="tleft'+(left(i)<=3?' soon':'')+'">'+left(i)+' g</span>':'')+(i.kind==='video'?'<span class="dur">'+(i.dur?fmtDur(i.dur):ico('play',14))+'</span>':'')+'</button>'}
// Un taglio non deve lasciare mezza emoji.
const whole=s=>s.replace(/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/g,'');
// Una riga di testo della nota; nella ricerca parte poco prima della parola trovata, evidenziata.
function memoLine(i,tokens){
  const text=memoOf(i).replace(/\s+/g,' ').trim();if(!text)return '';
  const html=tokens?.length?markLine(text,tokens):'';
  return '<span class="rmemo">'+ico('pen',13)+'<span>'+(html||esc(whole(text.slice(0,140))))+'</span></span>'
}
const folderRow=(f,tokens)=>'<button class="row" data-fopen="'+esc(f.id)+'"><span class="ic fold" style="--fc:'+folTint(f.c)+'">'+ico('folder',24)+'</span><span class="rt"><b>'+esc(f.name)+'</b><small>Cartella</small>'+memoLine({memo:folderMemo(f)},tokens)+'</span>'+chev()+'</button>';
function row(i,tokens){
  if(i.pending)return '<div class="row ph-load" data-pid="'+esc(i.id)+'"><span class="ic"><span class="ring" style="--p:'+(+i.p||0)+'"></span></span><span class="rt"><b>'+esc(i.name)+'</b><small class="pst">Caricamento…</small></span></div>';
  if(i.kind==='note'){const L=firstLines(i.body,2),found=foundLine(i,tokens);return '<button class="row'+selc(i)+pop(i)+'"'+press(i)+' data-note="'+esc(i.id)+'">'+noteGlyph()+'<span class="rt"><b>'+esc(L[0]||'Nota vuota')+'</b><small>'+favIn(i)+esc(tsub(i,fTag(i,tokens)+(i.archived?'Archiviata · ':'')+(ATTC.get(i.id)?ATTC.get(i.id)+(ATTC.get(i.id)===1?' allegato · ':' allegati · '):'')+(!found&&L[1]||dayLabel(i.updatedAt||i.addedAt))))+'</small>'+found+'</span>'+(SEL.on?mk(i):chev())+'</button>'}
  return '<button class="row'+selc(i)+pop(i)+'"'+press(i)+' data-id="'+esc(i.id)+'">'+rowPic(i,!!tokens)+'<span class="rt"><b>'+esc(i.name)+'</b><small>'+favIn(i)+esc(tsub(i,fTag(i,tokens)+(i.note?'Allegato a «'+noteTitle(i.note).slice(0,30)+'» · ':'')+(i.archived?'Archiviato · ':'')+typeName(i)+' · '+fmtSize(i.size)+' · '+dayLabel(when(i))))+'</small>'+memoLine(i,tokens)+foundLine(i,tokens)+'</span>'+(SEL.on?mk(i):chev())+'</button>';
}
