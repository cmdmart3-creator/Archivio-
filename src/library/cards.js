function archLink(){const n=liveItems().filter(i=>i.archived&&!i.note).length;return !n?'':'<button class="trashbar tolink archlink" data-act="arch">'+ico('archive',20)+'<span>Archiviati</span><em>'+n+'</em>'+chev()+'</button>'}
function trashLink(){const n=[...items.values()].filter(inTrash).length;return '<button class="trashbar tolink" data-act="trash">'+ico('trash',20)+'<span>Cestino</span><em>'+(n||'Vuoto')+'</em>'+chev()+'</button>'}
function trashBar(){const t=[...items.values()].filter(inTrash),all=[...items.values()].filter(i=>i.trashedAt&&!VOID.has(i.id));return '<p class="trashinfo">'+t.length+(t.length===1?' elemento · ':' elementi · ')+fmtSize(all.reduce((a,i)=>a+(i.size||0),0))+' · spariscono dopo '+TRASH_DAYS+' giorni</p>'}
const swr=(html,i)=>'<div class="swr'+(NEW.has(i.id)?' rin':'')+(memoOf(i)?' hm':'')+'" data-sw="'+esc(i.id)+'">'+html+'</div>';
// Archivia ed Elimina nascono al primo swipe: in ogni riga sarebbero metà della pagina.
const swActs=()=>'<button class="act l" data-swact="arc" tabindex="-1"><span class="in">'+ico(ARCH||TRASH?'restore':'archive',22)+(ARCH||TRASH?'Ripristina':'Archivia')+'</span></button><button class="act r" data-swact="del" tabindex="-1"><span class="in">'+ico('trash',22)+'Elimina</span></button>';
let VIEWKEY='',DASHN={};
const recAt=i=>i.pending?i.addedAt:Math.max(i.addedAt||0,i.updatedAt||0);
const dateOf=i=>i.pending?i.addedAt:i.kind==='note'?(i.updatedAt||i.addedAt):when(i);
const favItems=()=>liveItems().filter(i=>i.fav&&!i.archived&&!(i.note&&(items.get(i.note)||{}).archived)).sort((a,b)=>b.fav-a.fav);
// --n e --nm, --t: quante righe (e con nota) o foto contiene, per l'altezza finché è fuori schermo (list.css).
const group=rows=>rows.length?'<div class="group" style="'+boxRows(rows)+'">'+rows.map(i=>i.pending?row(i):swr(row(i),i)).join('')+'</div>':'';
const boxRows=rows=>{const nm=rows.filter(memoOf).length;return '--n:'+(rows.length-nm)+';--nm:'+nm};
const grid=m=>m.length?'<div class="media" style="--t:'+m.length+'">'+m.map(tile).join('')+'</div>':'';
// Il titolo apre e chiude il suo elenco (homeShut).
const hhead=(k,t,go,l)=>'<div class="hh"><h2><button type="button" class="hfold" data-shut="'+k+'" aria-expanded="'+!UI.shut.includes(k)+'">'+t+chev()+'</button></h2>'+(go?'<button class="more" data-f2="'+go+'">'+l+chev()+'</button>':'')+'</div>';
function favCard(i){
  const t=thumbs.get(i.id),n=i.kind==='note',name=itemTitle(i);
  return '<button class="fcard'+selc(i)+pop(i)+'" '+(n?'data-note':'data-id')+'="'+esc(i.id)+'" aria-label="'+esc(name)+'">'+mk(i)+'<span class="fth'+(n?' note':'')+'">'+(t?'<img src="'+t+'" alt="" loading="lazy">':n?ico('pen',30):esc(extOf(i.name)||'FILE'))+(i.kind==='video'?'<span class="dur">'+ico('play',14)+'</span>':'')+'</span><span class="fname">'+esc(name)+'</span>'+(isFile(i)?'<span class="fkind">'+esc(typeName(i))+'</span>':'')+'</button>';
}
const uniqIds=list=>[...new Set(list.filter(i=>!i.pending).map(i=>i.id))];
const isLoose=i=>!folderOf(i);
