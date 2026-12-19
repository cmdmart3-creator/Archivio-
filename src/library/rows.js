/* ---------- elenco ---------- */
const SEL={on:false,ids:new Set()};const ORDER={list:[],search:[],fav:[]};
const mk=i=>SEL.on?'<span class="mk'+(SEL.ids.has(i.id)?' on':'')+'">'+(SEL.ids.has(i.id)?ico('check',14):'')+'</span>':'';
const selc=i=>SEL.on&&SEL.ids.has(i.id)?' sel':'';
const chev=()=>ico('chev',16).replace('<svg','<svg class="chev"');
const PEND=[],NEW=new Set();
const pop=i=>NEW.has(i.id)?' pop':'';
const left=i=>Math.max(1,Math.ceil((i.trashedAt+TRASH_DAYS*864e5-Date.now())/864e5));
const tsub=(i,base)=>TRASH&&i.trashedAt?'Si elimina tra '+left(i)+(left(i)===1?' giorno':' giorni'):(i.fav?'★ ':'')+base;
const tmark=i=>(i.fav&&!TRASH?ico('star',14).replace('<svg','<svg class="fv"'):'')+(SIZEB?'<span class="sz">'+fmtSize(i.size)+'</span>':'');
function tile(i){if(i.pending)return '<div class="tile ph-load" data-pid="'+esc(i.id)+'" aria-label="Caricamento '+esc(i.name)+'"><span class="ring" style="--p:'+(+i.p||0)+'"></span><span class="pname">'+esc(i.name)+'</span></div>';const t=thumbs.get(i.id);return '<button class="tile'+selc(i)+pop(i)+'" data-id="'+esc(i.id)+'" aria-label="'+esc(i.name)+'">'+mk(i)+(t?'<img src="'+t+'" alt="" loading="lazy" decoding="async">':'<span class="ph">'+ico(i.kind==='video'?'play':'img',26)+'</span>')+tmark(i)+(i.kind==='video'?'<span class="dur">'+(i.dur?fmtDur(i.dur):ico('play',14))+'</span>':'')+'</button>'}
function row(i){
  if(i.pending)return '<div class="row ph-load" data-pid="'+esc(i.id)+'"><span class="ic"><span class="ring" style="--p:'+(+i.p||0)+'"></span></span><span class="rt"><b>'+esc(i.name)+'</b><small class="pst">Caricamento…</small></span></div>';
  if(i.kind==='note'){const L=String(i.body||'').split('\n').map(s=>s.trim()).filter(Boolean);return '<button class="row'+selc(i)+pop(i)+'" data-note="'+esc(i.id)+'"><span class="ic note">'+ico('pen',18)+'</span><span class="rt"><b>'+esc(L[0]||'Nota vuota')+'</b><small>'+esc(tsub(i,fTag(i)+(i.archived?'Archiviata · ':'')+(ATTC.get(i.id)?ATTC.get(i.id)+(ATTC.get(i.id)===1?' allegato · ':' allegati · '):'')+(L[1]||dayLabel(i.updatedAt||i.addedAt))))+'</small></span>'+(SEL.on?mk(i):chev())+'</button>'}
  const t=thumbs.get(i.id);
  return '<button class="row'+selc(i)+pop(i)+'" data-id="'+esc(i.id)+'"><span class="ic">'+(t?'<img src="'+t+'" alt="">':(esc(extOf(i.name))||ico('doc',18)))+'</span><span class="rt"><b>'+esc(i.name)+'</b><small>'+esc(tsub(i,fTag(i)+(i.note?'Allegato a «'+noteTitle(i.note).slice(0,30)+'» · ':'')+(i.archived?'Archiviato · ':'')+(KN[i.kind]||'File')+' · '+fmtSize(i.size)+' · '+dayLabel(when(i))))+'</small></span>'+(SEL.on?mk(i):chev())+'</button>';
}
