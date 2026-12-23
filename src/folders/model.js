/* ---------- cartelle (un livello, un elemento in una sola cartella) ---------- */
const FKEY='archivio.folders',FID=/^[\w-]{1,40}$/,FOLDERS=new Map();
// Intervalli condivisi da ricerca e schede Smart. Le date usano giorni locali inclusivi.
function cleanRange(value){
  const r={};
  if(!value||typeof value!=='object')return null;
  for(const field of ['from','to']){
    const d=value[field];
    if(typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d)r[field]=d
  }
  for(const field of ['min','max']){
    if(Number.isFinite(value[field])&&value[field]>=0&&value[field]<=1e9)r[field]=value[field]
  }
  if([1,7,30,90,365].includes(value.days))r.days=value.days;
  if((r.from||r.to||r.days)&&value.basis==='taken')r.basis='taken';
  return Object.keys(r).length?r:null
}
function inRange(i,r){
  if(!r)return true;
  if(r.min!=null||r.max!=null){
    if(i.kind==='note'||!Number.isFinite(i.size))return false;
    const mb=i.size/1048576;
    if((r.min!=null&&mb<r.min)||(r.max!=null&&mb>r.max))return false
  }
  if(r.from||r.to||r.days){
    const stamp=r.basis==='taken'?i.takenAt:i.addedAt;
    if(!Number.isFinite(stamp))return false;
    const k=dayKey(stamp);
    if((r.from&&k<Number(r.from.replaceAll('-','')))||(r.to&&k>Number(r.to.replaceAll('-',''))))return false;
    if(r.days){
      const start=new Date(),today=dayKey(start);
      start.setDate(start.getDate()-r.days+1);
      if(k<dayKey(start)||k>today)return false
    }
  }
  return true
}
const rangeMB=n=>String(n).replace('.',',')+' MB';
function rangeCaption(r){
  if(!r)return '';
  const date=d=>d.split('-').reverse().join('/');
  return [(r.from||r.to||r.days)?(r.basis==='taken'?'Scatto':'Aggiunta'):'',
    r.days?(r.days===1?'oggi':'ultimi '+r.days+' giorni'):'',r.from?'dal '+date(r.from):'',r.to?'al '+date(r.to):'',
    r.min!=null?'da '+rangeMB(r.min):'',r.max!=null?'fino a '+rangeMB(r.max):''].filter(Boolean).join(' ')
}
// Periodo e dimensione si scelgono da un menu; i campi manuali compaiono solo con «Personalizzato».
const RANGE_SIZES=[['0-1','Fino a 1 MB',null,1],['1-10','Da 1 a 10 MB',1,10],['10-100','Da 10 a 100 MB',10,100],['100-','Oltre 100 MB',100,null]];
function rangePick(r){
  const size=r?.min!=null||r?.max!=null?RANGE_SIZES.find(([,,min,max])=>(r.min??null)===min&&(r.max??null)===max)?.[0]||'custom':'';
  return {when:r?.from||r?.to?'custom':r?.days?String(r.days):'',size}
}
function syncRange(box){
  const when=box.querySelector('[data-pick="when"]').value,size=box.querySelector('[data-pick="size"]').value;
  for(const el of box.querySelectorAll('[data-show]')){
    const [pick,value]=el.dataset.show.split(':'),cur=pick==='when'?when:size;
    el.hidden=value==='any'?!cur:cur!==value
  }
}
function setRange(prefix,r){
  const box=$('#'+prefix+'Range'),pick=rangePick(r);
  const input=(key,title,attrs,show)=>'<label data-show="'+show+'">'+title+'<input class="rmsg" data-rule="'+key+'" '+attrs+'></label>';
  const num='type="number" step="any" min="0" max="1000000000" inputmode="decimal" placeholder="MB"';
  box.innerHTML='<label>Periodo<select class="rmsg" data-pick="when"><option value="">Sempre</option><option value="1">Oggi</option>'+[7,30,90,365].map(n=>'<option value="'+n+'">Ultimi '+n+' giorni</option>').join('')+'<option value="custom">Personalizzato…</option></select></label>'
    +'<label>Dimensione<select class="rmsg" data-pick="size"><option value="">Qualsiasi</option>'+RANGE_SIZES.map(([v,t])=>'<option value="'+v+'">'+t+'</option>').join('')+'<option value="custom">Personalizzata…</option></select></label>'
    +input('from','Dal','type="date"','when:custom')+input('to','Al','type="date"','when:custom')
    +'<label class="both" data-show="when:any">Data di riferimento<select class="rmsg" data-rule="basis"><option value="">Aggiunta all’archivio</option><option value="taken">Scatto della foto</option></select></label>'
    +input('min','Minimo (MB)',num,'size:custom')+input('max','Massimo (MB)',num,'size:custom');
  box.querySelector('[data-pick="when"]').value=pick.when;
  box.querySelector('[data-pick="size"]').value=pick.size;
  for(const el of box.querySelectorAll('[data-rule]'))el.value=r?.[el.dataset.rule]??'';
  syncRange(box);
  box.onchange=e=>{if(e.target.dataset.pick)syncRange(box)};
  $('#'+prefix+'Error').hidden=true
}
function readRange(prefix){
  const value={},error=$('#'+prefix+'Error'),box=$('#'+prefix+'Range');
  const fail=msg=>{error.textContent=msg;error.hidden=false;error.scrollIntoView({block:'nearest'});return false};
  error.hidden=true;
  const when=box.querySelector('[data-pick="when"]').value,size=box.querySelector('[data-pick="size"]').value;
  for(const el of box.querySelectorAll('[data-rule]')){
    if(el.closest('[hidden]'))continue;
    if(!el.validity.valid)return fail('Controlla date e dimensioni inserite.');
    const key=el.dataset.rule;
    if(el.value)value[key]=['min','max'].includes(key)?Number(el.value):el.value
  }
  if(when&&when!=='custom')value.days=Number(when);
  const preset=RANGE_SIZES.find(([v])=>v===size);
  if(preset){if(preset[2]!=null)value.min=preset[2];if(preset[3]!=null)value.max=preset[3]}
  if(value.from&&value.to&&value.from>value.to)return fail('La data iniziale deve precedere quella finale.');
  if(value.min!=null&&value.max!=null&&value.min>value.max)return fail('Il minimo non può superare il massimo.');
  return cleanRange(value)
}
function smartData(v){
  if(!v||typeof v!=='object'||Array.isArray(v))return null;
  const text=(x,n)=>typeof x==='string'?x.trim().slice(0,n):'';
  return {info:text(v.info,240),query:text(v.query,100),type:['file','media','pdf','note'].includes(v.type)?v.type:'',fav:v.fav===true,range:cleanRange(v.range)}
}
function autoLink(i,s){
  if(!s||!(s.query||s.type||s.fav||s.range)||!inRange(i,s.range))return false;
  if(s.fav&&!i.fav)return false;
  if(s.type&&!(s.type==='file'?isFile(i):s.type==='media'?isMedia(i):i.kind===s.type))return false;
  return !s.query||queryHit(i,s.query)
}
// Le parole di una cartella Smart si cercano una volta per elemento: la Home le richiede a ogni disegno.
const QHIT=new Map();
function queryHit(i,query){
  let hits=QHIT.get(query);
  if(!hits){if(QHIT.size>Math.max(100,2*FOLDERS.size))QHIT.clear();QHIT.set(query,hits=new WeakMap());hits.words=norm(query).split(/\s+/)}
  let hit=hits.get(i);
  if(hit===undefined)hits.set(i,hit=hits.words.every(t=>searchText(i).includes(t)));
  return hit
}
const hasLink=(i,key,id)=>Array.isArray(i[key])&&i[key].includes(id);
function linked(i,f){
  return !hasLink(i,'excluded',f.id)&&(hasLink(i,'links',f.id)||autoLink(i,f.smart))
}
function fClean(f){if(!f||typeof f!=='object'||typeof f.id!=='string'||!FID.test(f.id))return null;const n=String(f.name==null?'':f.name).replace(/\s+/g,' ').trim().slice(0,40);if(!f.del&&!n)return null;return{id:f.id,name:n,c:(typeof f.c==='string'&&Object.prototype.hasOwnProperty.call(PAL,f.c))?f.c:'teal',at:+f.at||0,modAt:+f.modAt||0,...(f.del?{del:1}:{...(f.smart?{smart:smartData(f.smart)}:{}),...(typeof f.memo==='string'&&f.memo.trim()?{memo:f.memo.trim().slice(0,FMEMO_MAX)}:{})})}}
const FMEMO_MAX=4000;
// Le schede Smart create prima delle note di cartella hanno i «Dettagli».
const folderMemo=f=>f?.memo||f?.smart?.info||'';
let folderSnapshot=null;
function refreshFolders(){
  const raw=localStorage.getItem(FKEY);
  if(raw===folderSnapshot)return false;
  const data=JSON.parse(raw||'[]').map(fClean).filter(Boolean);
  FOLDERS.clear();for(const f of data)FOLDERS.set(f.id,f);
  folderSnapshot=raw;return true
}
try{refreshFolders()}catch(e){}
function fSave(){
  try{
    if(localStorage.getItem(FKEY)!==folderSnapshot)return false;
    const raw=JSON.stringify([...FOLDERS.values()]);
    localStorage.setItem(FKEY,raw);folderSnapshot=raw
  }
  catch(e){return false}
  backupChanged();return true
}
const fPut=(f,expected)=>fPutAll([[f,expected]]);
// Più cartelle si salvano insieme: tutte o nessuna.
function fPutAll(pairs){
  // L'evento storage di un'altra scheda potrebbe essere ancora in coda.
  try{if(refreshFolders()){backupChanged();render()}}
  catch(e){toast('Non riesco a leggere le cartelle. Riapri Archivio.');return false}
  const prev=pairs.map(([f])=>FOLDERS.get(f.id));
  if(pairs.some(([,expected],n)=>prev[n]!==expected&&JSON.stringify(fClean(prev[n]))!==JSON.stringify(fClean(expected)))){
    toast('Cartella modificata altrove. Riaprila prima di salvare.');return false
  }
  pairs.forEach(([f],n)=>{f.modAt=Math.max(Date.now(),(prev[n]?.modAt||0)+1);FOLDERS.set(f.id,f)});
  if(fSave())return true;
  pairs.forEach(([f],n)=>{if(prev[n])FOLDERS.set(f.id,prev[n]);else FOLDERS.delete(f.id)});
  toast('Cartella non salvata. Controlla lo spazio disponibile.');return false
}
window.addEventListener('storage',e=>{
  if(e.key===FKEY||e.key===null){
    try{if(refreshFolders()){backupChanged();if(BOOTED)render()}}catch(_){}
  }else if(e.key==='archivio.revision')backupChanged()
});
function fList(){return [...FOLDERS.values()].filter(f=>!f.del).sort((a,b)=>a.name.localeCompare(b.name,'it',{numeric:true,sensitivity:'base'}))}
function folderOf(i){const f=i&&i.folderId&&FOLDERS.get(i.folderId);return f&&!f.del&&!f.smart?f:null}
function inFolder(i,id){if(i.note)return false;const f=FOLDERS.get(id);if(f?.smart&&!f.del)return linked(i,f);return i.folderId===id&&!!folderOf(i)}
function fCount(id){let n=0;for(const i of items.values())if(i.folderId===id&&live(i)&&!i.archived&&!i.note)n++;return n}
function fNew(){const id=filter.startsWith('f:')?filter.slice(2):'';const f=id&&FOLDERS.get(id);return f&&!f.del?(f.smart?{links:[id]}:{folderId:id}):{}}
// Nella ricerca, che copre tutto l'archivio, il nome serve anche se sotto c'è una cartella aperta.
function fTag(i,all){const f=folderOf(i);return f&&(all||!filter.startsWith('f:'))?f.name+' · ':''}
function loadScript(src,integrity=''){return new Promise((res,rej)=>{const s=document.createElement('script');s.crossOrigin='anonymous';s.integrity=integrity;s.src=src;s.onload=()=>res();s.onerror=()=>{s.remove();rej(new Error('load'))};document.head.append(s)})}
const TEXT_EXT=new Set('txt md markdown csv tsv json log xml html htm css js mjs jsx tsx yaml yml toml ini conf srt vtt ics vcf sql sh py rb php java kt swift c h cpp hpp cs go rs tex mtl gcode gpx kml geojson ipynb ts bat cmd ps1 vue svelte scss less properties env lua pl r dart scala ass diff patch ino scad plist nfo'.split(' '));
const extLow=n=>{const s=String(n||''),d=s.lastIndexOf('.');return d<0?'':s.slice(d+1).toLowerCase()};
// Negativi digitali: sono foto, anche se il browser da solo non li disegna (raw.js).
const RAW_EXT=new Set('cr2 cr3 crw nef nrw arw srf sr2 raf orf rw2 rwl pef dng srw x3f 3fr fff iiq mrw dcr kdc erf mef mos'.split(' '));
const PIC_EXT=new Set(['tif','tiff','psd','psb',...RAW_EXT]);
/* Formati che l'app legge da sé, con il modo in cui si mostrano: restano di tipo 'doc', così le versioni precedenti ne ripristinano le copie. */
const RICH=Object.fromEntries(Object.entries({
  doc:'docx docm dotx odt ott rtf doc dot pptx pptm ppsx odp ppt pps epub eml msg',
  sheet:'xlsx xlsm xltx xlsb xls ods numbers',
  arc:'tar tgz gz tbz2 bz2 txz xz rar 7z',
  draw:'dxf dwg',look:'pages key sldprt sldasm slddrw f3d f3z',sign:'p7m'
}).flatMap(([how,list])=>list.split(' ').map(e=>[e,how])));
const richOf=name=>{const e=extLow(name);return Object.hasOwn(RICH,e)?RICH[e]:''};
const AUDIO_EXT=new Set('mp3 m4a aac wav ogg oga opus flac aif aiff wma amr ac3'.split(' '));
const VIDEO_EXT=new Set('mov mp4 m4v webm mkv avi wmv asf mpg mpeg mts m2ts 3gp flv vob'.split(' '));
function kindOf(f){const e=(String(f.name).split('.').pop()||'').toLowerCase(),t=f.type||'';
  // L'estensione viene prima: molti sistemi dichiarano i DXF come immagini, gli RTF come testo e i .ts come video.
  if(richOf(f.name))return'doc';
  if(e==='ts')return'text';
  if(t.startsWith('image/')||PIC_EXT.has(e)||['heic','heif','jpg','jpeg','png','gif','webp','avif'].includes(e))return'image';
  if(t.startsWith('audio/')||AUDIO_EXT.has(e))return'doc';
  if(t.startsWith('video/')||VIDEO_EXT.has(e))return'video';
  if(t==='application/pdf'||e==='pdf')return'pdf';
  if(t.startsWith('text/')||TEXT_EXT.has(e))return'text';
  return'doc'}
