/* ---------- aggiunta file ---------- */
// il "+" segue la sezione aperta: Foto → solo foto e video, File → documenti, Note → nuova nota
const ACC={media:'image/*,video/*',file:'.pdf,.txt,.md,.csv,.json,.rtf,.html,.xml,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.pages,.numbers,.key,.zip,.epub,application/pdf,text/plain'};
const addMode=()=>CAL?'cal':!ARCH&&!TRASH?(filter==='folders'?'folder':ACC_SEC.includes(filter)?filter:'all'):'all';
const ACC_SEC=['media','file','note'];
function openFilePicker(m){const f=$('#fin');if(ACC[m])f.setAttribute('accept',ACC[m]);else f.removeAttribute('accept');f.click()}
$('#bAdd').addEventListener('click',()=>{const m=addMode();if(m==='folder'){newFolder();return}if(m==='note'){openNote(null);return}if(m==='cal'){editRem(null,CALD);return}showImportMenu(m)});
// Il menu offre una sola scelta per i file (il selettore di iOS distingue già foto, fotocamera e File) e Incolla.
const importMenu=$('#importMenu'),pasteButton=$('#importClipboard');
let importSession=null;
function showImportMenu(mode){
  if(importMenu.open)return;
  importSession={mode,view:filter,arch:ARCH,trash:TRASH,cal:CAL,reading:false};
  $('#importAll').hidden=mode==='media'||mode==='file';$('#importMedia').hidden=mode!=='media';$('#importDocuments').hidden=mode!=='file';
  $('#importStatus').textContent='';pasteButton.disabled=false;
  importMenu.showModal()
}
function importSessionCurrent(session){
  if(!session||!importMenu.open||importSession!==session)return false;
  const folder=session.view.startsWith('f:')?FOLDERS.get(session.view.slice(2)):null;
  if(filter!==session.view||ARCH!==session.arch||TRASH!==session.trash||CAL!==session.cal||
    (session.view.startsWith('f:')&&(!folder||folder.del))){
    importMenu.close();toast('Destinazione cambiata. Riapri il menu +.');return false
  }
  return true
}
$('#importCancel').onclick=()=>importMenu.close();
function chooseImport(mode){
  if(!importSessionCurrent(importSession))return;
  importMenu.close();openFilePicker(mode)
}
$('#importAll').onclick=()=>chooseImport('all');
$('#importMedia').onclick=()=>chooseImport('media');
// In File si apre direttamente l'app File: gli accept senza immagini evitano il menu di iOS.
$('#importDocuments').onclick=()=>chooseImport('file');
const CLIP_EXT={'image/jpeg':'jpg','image/svg+xml':'svg','image/x-icon':'ico','application/pdf':'pdf','text/plain':'txt','text/markdown':'md','text/csv':'csv','application/json':'json','application/zip':'zip'};
function clipboardFile(blob,type,index){
  const ext=CLIP_EXT[type]||String(type.split('/')[1]||'').replace(/[^a-z0-9]/gi,'').slice(0,8)||'bin';
  const base=type.startsWith('image/')?'Foto-incollata':'File-incollato';
  return new File([blob],base+'-'+Date.now()+'-'+(index+1)+'.'+ext,{type})
}
// Testo e link restano testo; ogni altro tipo diventa un file. Le immagini hanno la precedenza.
const clipFileType=t=>!t.startsWith('text/')&&!t.startsWith('web ');
const uriText=s=>s.split(/\r?\n/).filter(l=>l.trim()&&!l.startsWith('#')).join('\n');
async function readClipboard(alive){
  const out={files:[],text:'',unreadable:false};
  if(!navigator.clipboard?.read){
    if(!navigator.clipboard?.readText)throw Error('Appunti non disponibili');
    out.text=await navigator.clipboard.readText();return out
  }
  // La lettura va avviata direttamente dal tocco, senza attendere altre operazioni.
  const clips=await navigator.clipboard.read();
  const texts=[];
  for(const clip of clips){
    if(!alive())return null;
    const types=[...(clip.types||[])];
    const candidates=[...types.filter(t=>t.startsWith('image/')),...types.filter(t=>clipFileType(t)&&!t.startsWith('image/'))];
    let found=false;
    for(const type of candidates){
      try{
        const blob=await clip.getType(type);
        if(!alive())return null;
        if(blob.size){out.files.push(clipboardFile(blob,type,out.files.length));found=true;break}
        out.unreadable=true
      }catch(e){out.unreadable=true}
    }
    if(found)continue;
    for(const type of ['text/plain','text/uri-list']){
      if(!types.includes(type))continue;
      try{
        let t=await (await clip.getType(type)).text();
        if(!alive())return null;
        if(type==='text/uri-list')t=uriText(t);
        if(t.trim()){texts.push(t);break}
      }catch(e){out.unreadable=true}
    }
  }
  out.text=texts.join('\n\n');return out
}
// Una nota appena incollata va dove l'utente la vedrà: in Foto e File passa a Note.
async function savePastedText(text){
  ARCH=TRASH=CAL=false;
  if(filter==='media'||filter==='file')goView('note');
  else if(filter==='fav')goView('all');
  const now=Date.now(),n={id:uid(),kind:'note',body:text,addedAt:now,updatedAt:now,...fNew()};
  try{await put('items',n)}catch(e){toast('Nota non salvata. Verifica lo spazio disponibile.',null,5000);return}
  items.set(n.id,n);NEW.add(n.id);render();
  toast(/^\s*https?:\/\/\S+\s*$/.test(text)?'Link salvato nelle note':'Testo salvato nelle note');
  setTimeout(()=>{if(!PEND.length&&!NP.length)NEW.delete(n.id)},1500)
}
function savePastedFiles(files){
  // Una foto in File o un documento in Foto non sarebbero visibili: passa alla sezione giusta.
  const media=files.every(f=>/^(image|video)\//.test(f.type));
  if(filter==='file'&&media)goView('media');
  else if(filter==='media'&&!media)goView('file');
  addFiles(files)
}
// Consegna il contenuto letto; restituisce un messaggio se non c'era nulla da salvare.
function deliverClipboard(data){
  if(data.files.length){savePastedFiles(data.files);return ''}
  if(data.text.trim()){savePastedText(data.text);return ''}
  return data.unreadable?'Impossibile leggere il contenuto copiato. Copialo di nuovo e riprova.':'Gli appunti sono vuoti. Copia una foto, un file, un testo o un link e riprova.'
}
pasteButton.onclick=async()=>{
  const session=importSession;
  if(!importSessionCurrent(session)||session.reading)return;
  session.reading=true;pasteButton.disabled=true;
  $('#importStatus').textContent='Se compare, tocca Incolla.';
  try{
    const data=await readClipboard(()=>importSession===session&&importMenu.open);
    if(!data||!importSessionCurrent(session))return;
    const empty=!data.files.length&&!data.text.trim();
    if(empty){$('#importStatus').textContent=deliverClipboard(data);return}
    importMenu.close();deliverClipboard(data)
  }catch(e){
    if(importSessionCurrent(session))$('#importStatus').textContent=navigator.clipboard?.read||navigator.clipboard?.readText?
      'Accesso agli appunti non consentito. Tocca di nuovo Incolla e conferma.':'Questo browser non consente di leggere gli appunti. Usa Foto e file.'
  }
  finally{session.reading=false;if(importSession===session)pasteButton.disabled=false}
};
// Incolla da tastiera (⌘V o Ctrl+V): con il menu aperto o nell'archivio, senza campi di testo attivi.
function pastedData(e){
  const data=e.clipboardData;
  let files=Array.from(data?.files||[]).filter(f=>f.size);
  if(!files.length)files=Array.from(data?.items||[]).filter(i=>i.kind==='file').map(i=>i.getAsFile()).filter(f=>f?.size);
  files=files.map((f,i)=>f.name&&!/^image\.(png|jpe?g|gif|webp|heic)$/i.test(f.name)?f:clipboardFile(f,f.type||'application/octet-stream',i));
  return {files,text:files.length?'':String(data?.getData?.('text/plain')||''),unreadable:false}
}
importMenu.addEventListener('paste',e=>{
  const session=importSession;if(!importSessionCurrent(session))return;
  e.preventDefault();e.stopPropagation();
  const data=pastedData(e);
  if(!data.files.length&&!data.text.trim()){$('#importStatus').textContent=deliverClipboard(data);return}
  importMenu.close();deliverClipboard(data)
});
const editable=el=>!!el?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"])');
document.addEventListener('paste',e=>{
  if(e.defaultPrevented||editable(e.target)||editable(document.activeElement)||!db||busy())return;
  const mode=addMode();if(mode==='folder'||mode==='note'||mode==='cal')return;
  const data=pastedData(e);if(!data.files.length&&!data.text.trim())return;
  e.preventDefault();deliverClipboard(data)
});
// Incolla della Raccolta: stessa lettura diretta, con destinazione Raccolta.
async function pasteToCollection(){
  const view=filter,alive=()=>filter===view&&!busy();
  try{
    const data=await readClipboard(alive);
    if(!data||!alive())return;
    const msg=deliverClipboard(data);if(msg)toast(msg,null,4000)
  }catch(e){if(alive())toast('Accesso agli appunti non consentito. Tocca di nuovo Incolla e conferma.',null,4000)}
}
$('#fin').addEventListener('change',e=>{addFiles(e.target.files);e.target.value=''});
document.addEventListener('dragover',e=>e.preventDefault());
document.addEventListener('drop',e=>{e.preventDefault();if(document.querySelector('dialog[open]'))return;if(e.dataTransfer&&e.dataTransfer.files.length)addFiles(e.dataTransfer.files)});
async function decode(blob){try{return await createImageBitmap(blob)}catch(e){}return await new Promise((res,rej)=>{const u=URL.createObjectURL(blob),im=new Image();im.onload=()=>{URL.revokeObjectURL(u);res(im)};im.onerror=e=>{URL.revokeObjectURL(u);rej(e)};im.src=u})}
function toJpeg(src,max){const w=src.videoWidth||src.naturalWidth||src.width,h=src.videoHeight||src.naturalHeight||src.height;const k=Math.min(1,max/Math.max(w,h));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*k));c.height=Math.max(1,Math.round(h*k));c.getContext('2d').drawImage(src,0,0,c.width,c.height);return new Promise((r,j)=>c.toBlob(b=>b?r(b):j(new Error('canvas')),'image/jpeg',.78))}
function videoFrame(blob){return new Promise((res,rej)=>{const v=document.createElement('video'),u=URL.createObjectURL(blob);v.muted=true;v.playsInline=true;v.setAttribute('playsinline','');v.preload='auto';let done=false;const fin=ok=>{if(done)return;done=true;clearTimeout(t);if(!ok)dropVis(v);ok?res(v):rej(new Error('video'))};const t=setTimeout(()=>fin(false),10000);v.onloadedmetadata=()=>{try{v.currentTime=Math.min(.5,(v.duration||1)/3)}catch(e){fin(false)}};v.onseeked=()=>fin(true);v.onerror=()=>fin(false);v.src=u;v.load()})}
function dropVis(v){try{if(!v)return;if(v.close)v.close();if(v.tagName==='VIDEO'){const u=v.src;v.removeAttribute('src');v.load();URL.revokeObjectURL(u)}if(v.tagName==='CANVAS'){v.width=v.height=0}}catch(e){}}
let pdfP=null;
function pdfjs(){if(!pdfP)pdfP=new Promise((res,rej)=>{const s=document.createElement('script');s.crossOrigin='anonymous';s.src='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';s.onload=()=>{const L=window.pdfjsLib;if(!L)return rej(new Error('pdf'));L.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';res(L)};s.onerror=()=>{pdfP=null;rej(new Error('pdf'))};document.head.appendChild(s)});return pdfP}
const withTimeout=(p,ms)=>Promise.race([p,new Promise((_,r)=>setTimeout(()=>r(new Error('timeout')),ms))]);
// Limita la lettura, anche se il file originale supera la memoria disponibile.
async function textPreview(blob,limit){
  const dec=new TextDecoder(),step=65536;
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
async function pdfInfo(blob){
  const L=await withTimeout(pdfjs(),15000);
  const task=L.getDocument({data:new Uint8Array(await blob.arrayBuffer()),isEvalSupported:false});
  let canvas=null;
  try{
    return await withTimeout((async()=>{
      const doc=await task.promise;
      let text='',partial=false;
      for(let n=1;n<=doc.numPages;n++){
        const pg=await doc.getPage(n);
        if(n===1){
          const v=pg.getViewport({scale:1}),vp=pg.getViewport({scale:Math.min(2,360/Math.max(v.width,v.height))});
          canvas=document.createElement('canvas');canvas.width=Math.ceil(vp.width);canvas.height=Math.ceil(vp.height);
          await pg.render({canvasContext:canvas.getContext('2d'),viewport:vp}).promise;
        }
        const tc=await pg.getTextContent();
        text+=(tc.items.map(o=>o.str).join(' ')+' ').replace(/\s+/g,' ');
        pg.cleanup();
        if(text.length>60000){partial=true;break}
      }
      return {canvas,text:text.slice(0,60000),partial};
    })(),25000);
  }catch(e){dropVis(canvas);throw e}
  finally{task.destroy().catch(()=>{})}
}
async function publishFile(it,f,thumb){
  it.modAt=Date.now();let parentStamp;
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
      if(parent.rem?.solo){
        checkVersion(parent,items.get(it.note));
        delete parent.rem.solo;
        parentStamp=parent.modAt=nextStamp(parent);records.put(parent)
      }
      write()
    })
  });
  const parent=items.get(it.note);
  if(parentStamp&&parent?.rem){delete parent.rem.solo;parent.modAt=parentStamp}
}
function setPend(pe,p){pe.p=p;document.querySelectorAll('[data-pid="'+pe.id+'"]').forEach(el=>{const r=el.querySelector('.ring');if(r)r.style.setProperty('--p',p);const st=el.querySelector('.pst');if(st)st.textContent='Caricamento… '+Math.round(p*100)+'%'})}
function tprog(x){$('#toast').style.setProperty('--tp',x)}
const NP=[];   // allegati in caricamento
async function addFiles(list,nid){
  const arr=[...list];if(!arr.length)return;
  if(!nid){ARCH=false;TRASH=false;CAL=false;if(filter==='fav')filter='all'}
  const base=Date.now();
  const pend=arr.map((f,k)=>({id:'p'+uid(),pending:true,kind:kindOf(f),name:f.name||'file',addedAt:nid?base+k:base+arr.length-k,p:.06,...(nid?{}:fNew())}));
  if(nid){pend.forEach(p=>p.note=nid);NP.push(...pend);renderAtt()}else{PEND.push(...pend);render();window.scrollTo({top:0,behavior:'smooth'})}
  $('#toast').classList.add('prog');let n=0,ok=0,err=null,skipped=0,unchecked=0;
  try{for(const f of arr){
    const pe=pend[n];n++;
    toast(arr.length>1?'Aggiungo '+n+' di '+arr.length+'…':'Aggiungo…',null,0);tprog((n-1)/arr.length);
    if(enabled('duplicates')){
      try{if(await skipDuplicate(f)){skipped++;continue}}
      catch(e){unchecked++} // Se il confronto fallisce, conserva il file in ingresso.
    }
    const id=uid(),kind=pe.kind;
    const it={id,kind,name:f.name||'file',type:f.type||'',size:f.size,addedAt:pe.addedAt,text:''};
    if(nid)it.note=nid;
    else if(pe.links)it.links=pe.links;
    else if(pe.inbox)it.inbox=true;
    else if(pe.folderId)it.folderId=pe.folderId;
    setPend(pe,.55);tprog((n-.5)/arr.length);
    if(kind==='image'&&window.exifr){try{const r=await withTimeout(readExif(f),8000);if(r.exif)it.exif=r.exif;if(r.takenAt)it.takenAt=r.takenAt;it.exv=1}catch(e){}}
    let vis=null;
    try{
      if(kind==='image')vis=await decode(f);
      else if(kind==='video'){vis=await videoFrame(f);it.dur=vis.duration||0}
      else if(kind==='pdf'){
        const p=await pdfInfo(f);vis=p.canvas;it.text=p.text;it.pdfIndex=p.partial?'partial':'done';
      }
      else if(kind==='text'){const p=await textPreview(f,60000);it.text=p.text;it.textPartial=p.partial}
    }catch(e){if(kind==='pdf')it.pdfIndex='pending'}
    setPend(pe,.85);
    let tb=null;
    if(vis){try{tb=await toJpeg(vis,360)}catch(e){}finally{dropVis(vis)}}
    try{await publishFile(it,f,tb)}
    catch(e){err=(ok?'Aggiunti '+ok+' file. ':'')+'Salvataggio interrotto per '+it.name+'. Verifica lo spazio e la destinazione.';break}
    items.set(id,it);ok++;
    if(tb)thumbs.set(id,URL.createObjectURL(tb));
    NEW.add(id);
    if(nid){NP.splice(NP.indexOf(pe),1);renderAtt();tprog(n/arr.length);continue}
    PEND.splice(PEND.indexOf(pe),1);
    const el=document.querySelector('[data-pid="'+pe.id+'"]');
    if(el&&!SEL.on){const t=document.createElement('template');t.innerHTML=el.classList.contains('tile')?tile(it):swr(row(it),it);el.replaceWith(t.content.firstElementChild);const d=document.querySelector('#list .dash');if(d){const t2=document.createElement('template');t2.innerHTML=dash();d.replaceWith(t2.content.firstElementChild)}}
    else render();
    tprog(n/arr.length);
  }}finally{
    for(const pe of pend){let k=PEND.indexOf(pe);if(k>=0)PEND.splice(k,1);k=NP.indexOf(pe);if(k>=0)NP.splice(k,1)}
    // Aggiorna subito anche l'ordine del visore e rimuovi i segnaposto saltati.
    render();
    setTimeout(()=>{if(!PEND.length&&!NP.length){$('#toast').classList.remove('prog');NEW.clear()}},800);
  }
  if(err){$('#toast').classList.remove('prog');toast(err,null,5000)}
  else if(skipped||unchecked)toast('Aggiunti '+ok+(skipped?' · Duplicati saltati '+skipped:'')+(unchecked?' · Non verificati '+unchecked:''),null,4000);
  else toast(nid?(ok>1?ok+' allegati aggiunti':'Allegato aggiunto'):(ok>1?ok+' file aggiunti':'Aggiunto'));
  setTimeout(bgPump,1500);setTimeout(tgAuto,4000);
}
