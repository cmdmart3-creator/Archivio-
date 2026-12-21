/* ---------- aggiunta file ---------- */
// il "+" segue la sezione aperta: Foto → solo foto e video, File → documenti, Note → nuova nota
const ACC={media:'image/*,video/*',file:'.pdf,.txt,.md,.csv,.json,.rtf,.html,.xml,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.pages,.numbers,.key,.zip,.epub,application/pdf,text/plain'};
const addMode=()=>CAL?'cal':!ARCH&&!TRASH?(filter==='folders'?'folder':ACC_SEC.includes(filter)?filter:'all'):'all';
const ACC_SEC=['media','file','note'];
function openFilePicker(m){const f=$('#fin');if(ACC[m])f.setAttribute('accept',ACC[m]);else f.removeAttribute('accept');f.click()}
$('#bAdd').addEventListener('click',()=>{const m=addMode();if(m==='folder'){newFolder();return}if(m==='note'){openNote(null);return}if(m==='cal'){editRem(null,CALD);return}showImportMenu(m)});
const importMenu=$('#importMenu'),pasteImageBox=$('#pasteImageBox'),pasteImageButton=$('#importClipboard');
let importSession=null;
function showImportMenu(mode){
  if(importMenu.open)return;
  importSession={mode,view:filter,arch:ARCH,trash:TRASH,cal:CAL,reading:false};
  $('#importMedia').hidden=mode==='file';$('#importDocuments').hidden=mode==='media';
  pasteImageBox.hidden=true;pasteImageBox.textContent='';$('#importStatus').textContent='';pasteImageButton.disabled=false;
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
$('#importMedia').onclick=()=>chooseImport('media');
$('#importDocuments').onclick=()=>chooseImport(importSession?.mode==='file'?'file':'all');
function imagePasteFallback(message){
  $('#importStatus').textContent=message;pasteImageBox.hidden=false;
  // Il fuoco evita un tocco in più prima di tenere premuto e scegliere Incolla.
  try{pasteImageBox.focus({preventScroll:true})}catch(e){}
}
function clipboardImageFile(blob,type,index){
  const ext=({'image/jpeg':'jpg','image/svg+xml':'svg','image/x-icon':'ico'})[type]||type.split('/')[1].replace(/[^a-z0-9]/gi,'')||'img';
  return new File([blob],'Foto-incollata-'+Date.now()+'-'+(index+1)+'.'+ext,{type})
}
// Testi e link copiati (anche dal comando Salva in Archivio) passano dalla finestra di conferma.
function pasteText(text){importMenu.close();showPaste(text)}
function importClipboardImages(session,files){
  if(!importSessionCurrent(session))return;
  if(!files.length){imagePasteFallback('Appunti vuoti. Copia una foto, un testo o un link e riprova.');return}
  importMenu.close();
  // In File la foto non sarebbe visibile: portala nella sezione Foto. Le cartelle restano invariate.
  if(filter==='file'){ARCH=TRASH=false;goView('media')}
  addFiles(files)
}
pasteImageButton.onclick=async()=>{
  const session=importSession;
  if(!importSessionCurrent(session)||session.reading)return;
  if(!navigator.clipboard?.read){imagePasteFallback('Tieni premuto nel campo qui sotto e scegli Incolla.');return}
  session.reading=true;pasteImageButton.disabled=true;
  $('#importStatus').textContent='Autorizza Incolla se richiesto.';
  try{
    // La lettura va avviata direttamente dal tocco, senza attendere altre operazioni.
    const clips=await navigator.clipboard.read();
    if(!importSessionCurrent(session))return;
    const files=[];let unreadable=false,text='';
    for(const clip of clips){
      if(!text&&clip.types.includes('text/plain'))try{text=await (await clip.getType('text/plain')).text()}catch(e){}
      for(const type of clip.types.filter(t=>t.startsWith('image/'))){
        try{
          const blob=await clip.getType(type);
          if(!importSessionCurrent(session))return;
          if(blob.size){files.push(clipboardImageFile(blob,type,files.length));break}
          unreadable=true
        }catch(e){unreadable=true}
      }
    }
    if(!importSessionCurrent(session))return;
    if(!files.length&&text.trim()){pasteText(text);return}
    if(!files.length&&unreadable)imagePasteFallback('Impossibile leggere l’immagine. Prova a incollarla nel campo qui sotto.');
    else importClipboardImages(session,files)
  }catch(e){if(importSessionCurrent(session))imagePasteFallback('Tieni premuto nel campo qui sotto e scegli Incolla.')}
  finally{session.reading=false;if(importSession===session)pasteImageButton.disabled=false}
};
// Alternativa nativa per i browser che non espongono la Clipboard API o negano l'accesso.
importMenu.addEventListener('paste',e=>{
  const session=importSession;if(!importSessionCurrent(session))return;
  e.preventDefault();
  const data=e.clipboardData;
  let files=Array.from(data?.files||[]).filter(f=>f.type.startsWith('image/')&&f.size);
  if(!files.length)files=Array.from(data?.items||[]).filter(i=>i.kind==='file'&&i.type.startsWith('image/')).map(i=>i.getAsFile()).filter(f=>f?.size);
  const text=data?.getData?.('text/plain')||'';
  if(!files.length&&text.trim()){pasteText(text);return}
  importClipboardImages(session,files.map((f,i)=>clipboardImageFile(f,f.type,i)))
});
pasteImageBox.addEventListener('input',()=>{pasteImageBox.textContent=''});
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
