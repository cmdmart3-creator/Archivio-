/* ---------- aggiunta file ---------- */
// il "+" segue la sezione aperta: Media → solo foto e video, File → documenti, Note → nuova nota
const ACC={media:'image/*,video/*'};
const addMode=()=>!ARCH&&!TRASH?(filter==='folders'?'folder':ACC_SEC.includes(filter)?filter:'all'):'all';
const ACC_SEC=['media','file','note'];
function openFilePicker(m){const f=$('#fin');if(ACC[m])f.setAttribute('accept',ACC[m]);else f.removeAttribute('accept');f.click()}
// Dalla v124 il + apre subito il selettore di sistema, senza pannello intermedio:
// nella Home e in File quello di iOS (Libreria foto, Fotocamera, File), in Media foto e video.
// In File niente accept: iOS lascia in grigio le estensioni che non conosce, come .step e .3mf. Incollare resta possibile con ⌘V o Ctrl+V.
$('#bAdd').addEventListener('click',()=>{const m=addMode();if(m==='folder'){newFolder();return}if(m==='note'){openNote(null);return}openFilePicker(m)});
const CLIP_EXT={'image/jpeg':'jpg','image/svg+xml':'svg','image/x-icon':'ico','application/pdf':'pdf','text/plain':'txt','text/markdown':'md','text/csv':'csv','application/json':'json','application/zip':'zip'};
function clipboardFile(blob,type,index){
  const ext=CLIP_EXT[type]||String(type.split('/')[1]||'').replace(/[^a-z0-9]/gi,'').slice(0,8)||'bin';
  const base=type.startsWith('image/')?'Foto-incollata':'File-incollato';
  return new File([blob],base+'-'+Date.now()+'-'+(index+1)+'.'+ext,{type})
}
// Una nota appena incollata va dove l'utente la vedrà: in Media e File passa a Note.
async function savePastedText(text){
  ARCH=TRASH=false;
  if(filter==='media'||filter==='file')goView('note');
  else if(filter==='fav')goView('all');
  const now=Date.now(),n={id:uid(),kind:'note',body:text,addedAt:now,updatedAt:now,...fNew()};
  try{await put('items',n)}catch(e){toast('Nota non salvata. Verifica lo spazio disponibile.',null,5000);return}
  items.set(n.id,n);NEW.add(n.id);render();
  toast(/^\s*https?:\/\/\S+\s*$/.test(text)?'Link salvato nelle note':'Testo salvato nelle note');
  setTimeout(()=>{if(!PEND.length&&!NP.length)NEW.delete(n.id)},1500)
}
function savePastedFiles(files){
  // Una foto in File o un documento in Media non sarebbero visibili: passa alla sezione giusta.
  const media=files.every(f=>/^(image|video)\//.test(f.type));
  if(filter==='file'&&media)goView('media');
  else if(filter==='media'&&!media)goView('file');
  addFiles(files)
}
// Incolla da tastiera (⌘V o Ctrl+V) nell'archivio, senza campi di testo attivi.
function pastedData(e){
  const data=e.clipboardData;
  let files=Array.from(data?.files||[]).filter(f=>f.size);
  if(!files.length)files=Array.from(data?.items||[]).filter(i=>i.kind==='file').map(i=>i.getAsFile()).filter(f=>f?.size);
  files=files.map((f,i)=>f.name&&!/^image\.(png|jpe?g|gif|webp|heic)$/i.test(f.name)?f:clipboardFile(f,f.type||'application/octet-stream',i));
  return {files,text:files.length?'':String(data?.getData?.('text/plain')||'')}
}
const editable=el=>!!el?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"])');
document.addEventListener('paste',e=>{
  if(e.defaultPrevented||editable(e.target)||editable(document.activeElement)||!BOOTED||busy())return;
  const mode=addMode();if(mode==='folder'||mode==='note')return;
  const data=pastedData(e);if(!data.files.length&&!data.text.trim())return;
  e.preventDefault();if(data.files.length)savePastedFiles(data.files);else savePastedText(data.text)
});
$('#fin').addEventListener('change',e=>{const files=[...e.target.files];e.target.value='';if(files.length)(filter==='file'?savePastedFiles:addFiles)(files)});
// Il testo trascinato in un campo segue il comportamento normale del browser.
const dragText=e=>editable(e.target)&&!e.dataTransfer?.types.includes('Files');
document.addEventListener('dragover',e=>{if(!dragText(e))e.preventDefault()});
document.addEventListener('drop',e=>{if(dragText(e))return;e.preventDefault();if(document.querySelector('dialog[open]'))return;if(e.dataTransfer&&e.dataTransfer.files.length)addFiles(e.dataTransfer.files)});
async function decode(blob){try{return await createImageBitmap(blob)}catch(e){}return await new Promise((res,rej)=>{const u=URL.createObjectURL(blob),im=new Image();im.onload=()=>{URL.revokeObjectURL(u);res(im)};im.onerror=e=>{URL.revokeObjectURL(u);rej(e)};im.src=u})}
// Il JPEG non ha trasparenza: senza fondo un disegno nero su PNG trasparente diventerebbe tutto nero.
function toJpeg(src,max){const w=src.videoWidth||src.naturalWidth||src.width,h=src.videoHeight||src.naturalHeight||src.height;const k=Math.min(1,max/Math.max(w,h));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*k));c.height=Math.max(1,Math.round(h*k));const x=c.getContext('2d');x.fillStyle='#98989d';x.fillRect(0,0,c.width,c.height);x.drawImage(src,0,0,c.width,c.height);return new Promise((r,j)=>c.toBlob(b=>b?r(b):j(new Error('canvas')),'image/jpeg',.78))}
function videoFrame(blob){return new Promise((res,rej)=>{const v=document.createElement('video'),u=URL.createObjectURL(blob);v.muted=true;v.playsInline=true;v.setAttribute('playsinline','');v.preload='auto';let done=false;const fin=ok=>{if(done)return;done=true;clearTimeout(t);if(!ok)dropVis(v);ok?res(v):rej(new Error('video'))};const t=setTimeout(()=>fin(false),10000);v.onloadedmetadata=()=>{try{v.currentTime=Math.min(.5,(v.duration||1)/3)}catch(e){fin(false)}};v.onseeked=()=>fin(true);v.onerror=()=>fin(false);v.src=u;v.load()})}
function dropVis(v){try{if(!v)return;if(v.close)v.close();if(v.tagName==='VIDEO'){const u=v.src;v.removeAttribute('src');v.load();URL.revokeObjectURL(u)}if(v.tagName==='CANVAS'){v.width=v.height=0}}catch(e){}}
let pdfP=null;
function pdfjs(){
  return pdfP??=loadScript('./vendor/pdfjs-3.11.174.min.js').then(()=>{
    const L=window.pdfjsLib;if(!L)throw Error('pdf');
    L.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdfjs-worker-3.11.174.min.js',location.href).href;return L
  }).catch(e=>{pdfP=null;throw e})
}
/* Avviare il motore di PDF.js costa più che leggere quasi ogni documento: uno resta acceso per la prossima apertura.
   Ogni documento usa il suo e lo chiude con sé, così la memoria torna libera. In background non se ne tengono. */
let pdfSpare=null;
const pdfWarm=()=>pdfjs().then(L=>{if(!pdfSpare&&L.PDFWorker&&document.visibilityState!=='hidden')pdfSpare=new L.PDFWorker()}).catch(()=>{});
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='hidden'){pdfSpare?.destroy();pdfSpare=null}else if(pdfP)setTimeout(pdfWarm,600)
});
function pdfStart(L,options,fast){
  const worker=fast?pdfSpare:null;if(!worker)return L.getDocument(options);
  pdfSpare=null;
  const task=L.getDocument({...options,worker}),end=task.destroy.bind(task);
  task.destroy=()=>end().finally(()=>worker.destroy());return task
}
const withTimeout=(p,ms)=>Promise.race([p,new Promise((_,r)=>setTimeout(()=>r(new Error('timeout')),ms))]);
// Limita la lettura, anche se il file originale supera la memoria disponibile.
async function textPreview(blob,limit){
  const [a,b]=new Uint8Array(await blob.slice(0,2).arrayBuffer());
  const wide=a===255&&b===254?'utf-16le':a===254&&b===255?'utf-16be':'';
  const out=await textRead(blob,limit,wide||'utf-8');
  // I CSV di Excel in italiano sono spesso in Windows-1252: le lettere accentate risulterebbero illeggibili.
  const bad=(out.text.match(/\uFFFD/g)||[]).length;
  return !wide&&bad&&bad>(out.text.match(/[^\x00-\x7F\uFFFD]/g)||[]).length?textRead(blob,limit,'windows-1252'):out
}
async function textRead(blob,limit,charset){
  const dec=new TextDecoder(charset),step=65536;
  let str='',pos=0;
  while(pos<blob.size&&str.length<=limit){
    const end=Math.min(pos+step,blob.size);
    str+=dec.decode(await blob.slice(pos,end).arrayBuffer(),{stream:end<blob.size});
    pos=end;
  }
  let text=str.slice(0,limit);
  if(/[\uD800-\uDBFF]$/.test(text))text=text.slice(0,-1);
  return {text,partial:str.length>limit};
}
/* PDF grandi: PDF.js chiede solo i blocchi che servono, letti dal disco. All'apertura ne tocca uno per pagina:
   per questo sono piccoli. task.loaded conta i byte letti dopo l'apertura, che il suo worker trattiene:
   oltre PDF_HOLD chi legge riapre il documento, così la memoria non cresce quanto il file. */
// Fino a PDF_WHOLE la lettura intera è più rapida: a blocchi PDF.js fa un'andata e ritorno per pagina già all'apertura.
const PDF_RANGE=16*1048576,PDF_WHOLE=48*1048576,PDF_HOLD=64*1048576;
const PDF_FIXED=new WeakMap();
async function pdfOpen(L,blob,fast=false){
  if(blob.size<=PDF_WHOLE||!L.PDFDataRangeTransport)return pdfStart(L,{data:new Uint8Array(await blob.arrayBuffer()),isEvalSupported:false},fast);
  if(PDF_FIXED.has(blob))return pdfRange(L,PDF_FIXED.get(blob),null,fast);
  // Con l'indice danneggiato PDF.js chiede tutto il file in una volta: prima si prova a ricostruirlo.
  let broken;const damage=new Promise(r=>broken=r),task=pdfRange(L,blob,broken,fast);
  const resume=await Promise.race([damage,task.promise.then(()=>null,()=>null),new Promise(r=>setTimeout(r,20000))]);
  if(!resume)return task;
  try{PDF_FIXED.set(blob,await pdfRepair(blob))}
  catch(e){resume();return task}
  await task.destroy().catch(()=>{});
  return pdfRange(L,PDF_FIXED.get(blob))
}
function pdfRange(L,blob,broken,fast){
  const range=new L.PDFDataRangeTransport(blob.size,null);let task,ready=false;
  range.requestDataRange=function load(from,to,anyway){
    if(broken&&!ready&&!anyway&&to-from>blob.size/3){broken(()=>load(from,to,true));return}
    blob.slice(from,to).arrayBuffer().then(b=>{task.loaded+=b.byteLength;range.onDataRange(from,new Uint8Array(b))}).catch(()=>task.destroy().catch(()=>{}))
  };
  task=pdfStart(L,{range,rangeChunkSize:32768,disableAutoFetch:true,disableStream:true,isEvalSupported:false},fast);task.loaded=0;
  task.promise.then(()=>{task.loaded=0;ready=true},()=>{});
  return task
}
async function pdfInfo(blob){
  const L=await withTimeout(pdfjs(),15000);
  const start=Date.now();
  let task=await pdfOpen(L,blob),canvas=null,ended=false;
  try{
    return await withTimeout((async()=>{
      let doc=await task.promise;
      let text='',partial=false;
      for(let n=1;n<=doc.numPages;n++){
        let pg;try{pg=await doc.getPage(n)}catch(e){if(n===1||ended)throw e;partial=true;continue}
        if(n===1){
          const v=pg.getViewport({scale:1}),vp=pg.getViewport({scale:Math.min(2,360/Math.max(v.width,v.height))});
          canvas=document.createElement('canvas');canvas.width=Math.ceil(vp.width);canvas.height=Math.ceil(vp.height);
          await pg.render({canvasContext:canvas.getContext('2d'),viewport:vp}).promise;
        }
        const tc=await pg.getTextContent();
        text+=(tc.items.map(o=>o.str).join(' ')+' ').replace(/\s+/g,' ');
        pg.cleanup();
        if(text.length>60000){partial=true;break}
        if(n===doc.numPages)continue;
        // Un PDF lento si indicizza fin dove il tempo lo permette, invece di riprovare da capo ogni volta.
        if(Date.now()-start>15000){partial=true;break}
        if(task.loaded!==undefined&&task.loaded>PDF_HOLD){
          await task.destroy();if(ended)break;
          task=await pdfOpen(L,blob);if(ended){task.destroy().catch(()=>{});break}
          doc=await task.promise
        }
      }
      return {canvas,text:text.slice(0,60000),partial};
    })(),25000);
  }catch(e){dropVis(canvas);throw e}
  finally{ended=true;task.destroy().catch(()=>{})}
}
async function publishFile(it,f,thumb){
  it.modAt=Date.now();
  await tx(['items','blobs','thumbs'],'readwrite',t=>{
    const records=t.objectStore('items');
    const write=()=>{
      records.add(it);
      t.objectStore('blobs').add(f,it.id);
      if(thumb)t.objectStore('thumbs').put(thumb,it.id);
    };
    if(!it.note){write();return}
    onRead(records.get(it.note),parent=>{
      if(!parent||parent.trashedAt)throw conflict();
      write()
    })
  });
}
function setPend(pe,p){pe.p=p;document.querySelectorAll('[data-pid="'+pe.id+'"]').forEach(el=>{const r=el.querySelector('.ring');if(r)r.style.setProperty('--p',p);const st=el.querySelector('.pst');if(st)st.textContent='Caricamento… '+Math.round(p*100)+'%'})}
function tprog(x){$('#toast').style.setProperty('--tp',x)}
const RICH_NOW=10*1048576;
const NP=[];   // allegati in caricamento
const panelOpen=()=>!!document.querySelector('.viewer:not([hidden]),.ov:not([hidden]),.sheet.on,dialog[open]');
// Con «into» (cartella e prefisso degli avvisi) i file entrano in quella cartella senza cambiare schermata, e l'esito torna a chi chiama.
async function addFiles(list,nid,into){
  const arr=[...list];if(!arr.length)return;
  if(!nid&&!into){ARCH=false;TRASH=false;if(filter==='fav')filter='all'}
  const base=Date.now(),from=filter,added=[];
  const pend=arr.map((f,k)=>({id:'p'+uid(),pending:true,kind:kindOf(f),name:f.name||'file',addedAt:nid?base+k:base+arr.length-k,p:.06,...(nid?{}:into?{folderId:into.id}:fNew())}));
  if(nid){pend.forEach(p=>p.note=nid);NP.push(...pend);renderAtt()}else{PEND.push(...pend);render();if(!into)window.scrollTo({top:0,behavior:flowStill()?'auto':'smooth'})}
  $('#toast').classList.add('prog');let n=0,ok=0,err=null,skipped=0,unchecked=0,drawn=0;const lost=[];
  try{for(const f of arr){
    const pe=pend[n];n++;
    if(!(tKeep&&$('#toast').classList.contains('on')))toast((into?.label||'')+(arr.length>1?'Aggiungo '+n+' di '+arr.length+'…':'Aggiungo…'),null,0);tprog((n-1)/arr.length);
    // Un file spostato o non ancora scaricato da iCloud entrerebbe nell'archivio senza contenuto.
    if(!await blobReadable(f)){lost.push(pe.name);continue}
    try{if(await skipDuplicate(f)){skipped++;continue}}
    catch(e){unchecked++} // Se il confronto fallisce, conserva il file in ingresso.
    // Un .ts può essere TypeScript o un video: lo dicono i primi byte.
    if(extLow(f.name)==='ts'&&f.size>188){const b=new Uint8Array(await f.slice(0,189).arrayBuffer().catch(()=>new ArrayBuffer(0)));if(b[0]===0x47&&b[188]===0x47)pe.kind='video'}
    const id=uid(),kind=pe.kind;
    const it={id,kind,name:f.name||'file',type:f.type||'',size:f.size,addedAt:pe.addedAt,text:''};
    if(nid)it.note=nid;
    else if(pe.links)it.links=pe.links;
    else if(pe.folderId)it.folderId=pe.folderId;
    setPend(pe,.55);tprog((n-.5)/arr.length);
    const raw=kind==='image'&&RAW_EXT.has(extLow(it.name));
    if(raw||kind==='image'&&window.exifr){try{const r=await withTimeout(readExif(f),8000);if(r.exif)it.exif=r.exif;if(r.takenAt)it.takenAt=r.takenAt;it.exv=1}catch(e){}}
    let vis=null;
    try{
      if(kind==='image'){const pic=await pictureIn(it,f,90000);if(pic)vis=await decode(pic)}
      else if(kind==='video'){vis=await videoFrame(f);it.dur=Number.isFinite(vis.duration)?vis.duration:0}
      else if(kind==='pdf'){
        const p=await pdfInfo(f);vis=p.canvas;it.text=p.text;it.pdfIndex=p.partial?'partial':'done';
      }
      else if(kind==='text'){const p=await textPreview(f,60000);it.text=p.text;it.textPartial=p.partial}
      else if(m3dExt(it))vis=await m3dThumb(f,m3dExt(it));
      else if(richOf(it.name)){
        // Il testo dei documenti più pesanti si legge dopo, in background.
        if(DOCS.indexed(it.name)&&f.size<=RICH_NOW)Object.assign(it,await richIndex(it,f));
        const pic=await richWithin(alive=>richThumb(it.name,f,alive)).catch(()=>null);if(pic)vis=pic instanceof Blob?await decode(pic):pic
      }
    }catch(e){if(kind==='pdf')it.pdfIndex='pending'}
    setPend(pe,.85);
    let tb=null;
    if(vis){try{tb=await toJpeg(vis,360)}catch(e){}finally{dropVis(vis)}}
    try{await publishFile(it,f,tb)}
    catch(e){
      // Spazio finito o nota non più disponibile valgono anche per i file dopo; altri errori riguardano solo questo.
      if(!['QuotaExceededError','ConflictError'].includes(e?.name)){lost.push(it.name);continue}
      const left=arr.length-n;
      err=(ok?'Aggiunti '+ok+' file. ':'')+'Salvataggio interrotto per '+it.name+(left?left===1?' e un altro file':' e altri '+left+' file':'')+'. Verifica lo spazio e la destinazione.';break
    }
    items.set(id,it);ok++;added.push(id);
    if(tb)thumbs.set(id,URL.createObjectURL(tb));
    NEW.add(id);
    if(nid){NP.splice(NP.indexOf(pe),1);renderAtt();tprog(n/arr.length);continue}
    PEND.splice(PEND.indexOf(pe),1);
    const el=document.querySelector('[data-pid="'+pe.id+'"]');
    if(el&&!SEL.on){const t=document.createElement('template');t.innerHTML=el.classList.contains('tile')?tile(it):swr(row(it),it);const now=t.content.firstElementChild;el.replaceWith(now);born(now);const d=document.querySelector('#list .dash');if(d){const t2=document.createElement('template');t2.innerHTML=dash();d.replaceWith(t2.content.firstElementChild);sched.sync()}}
    // Con molti file un ridisegno al secondo basta: alla fine l'elenco si aggiorna comunque.
    else if(Date.now()-drawn>1000){render();drawn=Date.now()}
    tprog(n/arr.length);
  }}finally{
    for(const pe of pend){let k=PEND.indexOf(pe);if(k>=0)PEND.splice(k,1);k=NP.indexOf(pe);if(k>=0)NP.splice(k,1)}
    // Aggiorna subito anche l'ordine del visore e rimuovi i segnaposto saltati.
    render();
    setTimeout(()=>{if(!PEND.length&&!NP.length){$('#toast').classList.remove('prog');NEW.clear()}},800);
  }
  if(lost.length)err=(err?err+' ':ok?'Aggiunti '+ok+' file. ':'')+'Non riesco a leggere o salvare: '+lostNames(lost)+'.';
  if(into){setTimeout(bgPump,1500);setTimeout(tgAuto,4000);return {ok,skipped,err}}
  // Dalla Home e dalle sezioni l'avviso porta ai file; dentro una nota o un altro pannello resta un semplice avviso.
  const open=!nid&&ok&&!panelOpen()?()=>showAdded(added,from):null;
  // Fuori da una cartella il pulsante smista i file appena entrati; toccare il testo li mostra evidenziati.
  const sort=open&&!from.startsWith('f:'),act=sort?()=>sortFiles(added):open,label=sort?'Metti in cartella':'Mostra',ms=sort?6500:4000,whole=sort?open:true;
  if(err){$('#toast').classList.remove('prog');toast(err,open,5000,'Mostra',true)}
  else if(skipped||unchecked)toast('Aggiunti '+ok+(skipped?' · Duplicati saltati '+skipped:'')+(unchecked?' · Non verificati '+unchecked:''),act,ms,label,whole);
  else toast(nid?(ok>1?ok+' allegati aggiunti':'Allegato aggiunto'):(ok>1?ok+' file aggiunti':'Aggiunto'),act,open?ms:undefined,label,whole);
  setTimeout(bgPump,1500);setTimeout(tgAuto,4000);
  return {ok,skipped,err}
}
