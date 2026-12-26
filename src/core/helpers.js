document.addEventListener('touchstart',()=>{},{passive:true});
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s==null?'':s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[‘’ʼ]/g,"'");
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
// Intera, o niente: «BLEN» non dice cos'è, e ciò che segue l'ultimo punto non è sempre un'estensione.
const extOf=n=>{const p=String(n||'').split('.'),x=p.length>1?p.pop().toUpperCase():'';return /^[A-Z0-9]{1,7}$/.test(x)?x:''};
// La virgola dei decimali in inglese è un punto.
const dec=n=>EN?String(n):String(n).replace('.',',');
const fmtSize=b=>!b?'0 KB':b<1048576?Math.max(1,Math.round(b/1024))+' KB':b<1073741824?dec((b/1048576).toFixed(1))+' MB':dec((b/1073741824).toFixed(2))+' GB';
const byTitle=new Intl.Collator(LC,{numeric:true,sensitivity:'base'});
const shortDate=new Intl.DateTimeFormat(LC,{day:'numeric',month:'short'});
const longDate=new Intl.DateTimeFormat(LC,{day:'numeric',month:'short',year:'numeric'});
const monthDate=new Intl.DateTimeFormat(LC,{month:'long',year:'numeric'});
const dateText=(fmt,t)=>{const d=new Date(t);return isNaN(+d)?'Data sconosciuta':fmt.format(d)};
const fmtDate=t=>dateText(shortDate,t);
function dayLabel(t){
  const today=new Date(),date=new Date(t),key=dayKey(date);
  if(key===dayKey(today))return 'Oggi';
  const sameYear=date.getFullYear()===today.getFullYear();
  // Il giorno precedente può durare 23 o 25 ore.
  today.setDate(today.getDate()-1);
  if(key===dayKey(today))return 'Ieri';
  return dateText(sameYear?shortDate:longDate,date)
}
const fmtDur=s=>{s=Math.round(s||0);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
const monthKey=t=>{const d=new Date(t);return d.getFullYear()*100+d.getMonth()};
const monthLabel=t=>dateText(monthDate,t);
const SEC={loose:'Da smistare',every:'Tutto',media:'Media',file:'File',fav:'Preferiti',folders:'Cartelle'};
const SORTS={loose:['date','name','size','type'],media:['date','name','size'],file:['date','name','size','type'],every:['date','name','size','type'],fav:['date','name','size','type']};
const SLAB={date:'Data',name:'Nome',size:'Peso',type:'Tipo'};
let SORT={};try{SORT=JSON.parse(localStorage.getItem('archivio.sort')||'{}')}catch(e){}
if(!SORT||typeof SORT!=='object'||Array.isArray(SORT))SORT={};
const sortOf=v=>{const x=SORT[v];return Array.isArray(x)&&SORTS[v]?.includes(x[0])?x:['date',false]};
let SIZEB=false,HOMEY=0;
// Nota di un file: solo testo, assente se vuota.
const memoOf=i=>i&&i.kind!=='note'&&typeof i.memo==='string'?i.memo:'';
const nFiles=n=>n+(EN&&n!==1?' files':' file');
const andMore=n=>EN?' and '+n+' more':' e altri '+n;
// Un giorno scritto come 2026-03-09.
const fmtDay=d=>EN?new Date(d+'T12:00').toLocaleDateString(LC):d.split('-').reverse().join('/');
// Un peso senza lo zero dopo la virgola.
const roundSize=n=>storageSize(n).replace(/[.,]0(?= )/,'');
const isMedia=i=>i.kind==='image'||i.kind==='video';
const isFile=i=>i.kind==='pdf'||i.kind==='text'||i.kind==='doc';
const live=i=>!i.trashedAt;                       // non nel cestino
const when=i=>i.takenAt||i.addedAt||0;            // foto: data di scatto
const TRASH_DAYS=30;
function liveItems(){
  const result=[];
  for(const item of items.values())if(live(item))result.push(item);
  return result
}
const NOTEB=new WeakMap();   // ogni modifica crea un oggetto nuovo, come per la ricerca
// Dimensione logica dei contenuti, indipendente dallo spazio stimato dal browser.
function archiveItemBytes(i){
  if(i.kind==='note'){
    let n=NOTEB.get(i);if(n===undefined)NOTEB.set(i,n=new Blob([i.body||'']).size);
    return n
  }
  const n=Number(i.size);
  return Number.isFinite(n)&&n>=0?n:0
}
const archiveContentBytes=()=>[...items.values()].reduce((total,i)=>total+archiveItemBytes(i),0);
const storageSize=n=>n<1024?n+' B':fmtSize(n);
const validStorageBytes=n=>Number.isFinite(n)&&n>=0;
async function archiveStorageEstimate(){
  try{
    const e=await navigator.storage?.estimate?.();
    return {usage:validStorageBytes(e?.usage)?e.usage:null,quota:validStorageBytes(e?.quota)?e.quota:null}
  }catch(e){return {usage:null,quota:null}}
}
// Una stima del browser inferiore al peso registrato non permette una ripartizione.
const archiveOtherBytes=(total,usage)=>usage!==null&&usage>=total?usage-total:null;
const attOf=nid=>[...items.values()].filter(i=>i.note===nid&&live(i)).sort((a,b)=>a.addedAt-b.addedAt);
// Negli elenchi i segni di scrittura non servono: resta il testo, con la spunta sulle voci fatte.
const plainLine=s=>s.replace(/^- \[ \] ?/,'').replace(/^- \[[xX]\] ?/,'✓ ').replace(/\*\*([^*\n]+)\*\*|==([^=\n]+)==/g,(_,a,b)=>a||b).replace(/^\|(.*)\|$/,(_,r)=>r.split('|').map(c=>c.trim()).filter(Boolean).join(' · ')).trim();
// Prime righe non vuote, senza dividere tutto il testo.
function firstLines(body,max){
  const re=/\S[^\n]*/g,text=String(body||''),lines=[];
  for(let m;lines.length<max&&(m=re.exec(text));){const line=plainLine(m[0].trim());if(line)lines.push(line)}
  return lines
}
// Dalla v183 non si creano più note autonome: quelle già salvate restano tra gli altri elementi.
const hasNotes=()=>[...items.values()].some(i=>i.kind==='note'&&live(i));
const itemTitle=i=>i.kind==='note'?firstLines(i.body,1)[0]||'Nota':i.name;
const noteTitle=nid=>{const n=items.get(nid);return n?itemTitle(n):'Nota'};
// nel cestino: gli allegati di una nota cestinata viaggiano con lei e non si mostrano da soli
// Elementi di un cestino appena svuotato: nascosti finché si può annullare (trash.js).
const VOID=new Set();
const inTrash=i=>!!i.trashedAt&&!VOID.has(i.id)&&!(i.note&&items.get(i.note)?.trashedAt===i.trashedAt);
let ATTC=new Map();
let ARCH=false,TRASH=false;
const pad2=n=>n<10?'0'+n:String(n);
const dayKey=t=>{const d=new Date(t);return d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate()};
