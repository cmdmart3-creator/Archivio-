/* ---------- visore ---------- */
let vId=null,vURL=null,vList=[],Z={s:1,x:0,y:0},vSeq=0,vPdf=null,hrTok=0,zT=0;
const vb=$('#vBody'),vw=$('#viewer');
let viewerReturn=null,viewerRequest=0;
async function openViewer(id,list,onClose=null){
  if(vw._ct)teardownViewer();
  const order=(list||[]).filter(x=>{const i=items.get(x);return i&&i.kind!=='note'});
  if(!await loadViewer(id,order.includes(id)?order:[id]))return false;
  viewerReturn=onClose;
  vw.classList.remove('bare');vw.style.backgroundColor='';setT(vb,'',0);vw.hidden=false;updOv();document.documentElement.style.overflow='hidden';
  return true;
}
async function loadViewer(id,order=vList){
  // Non cambiare file o ordine se nel frattempo il visore è stato chiuso o riaperto.
  const request=++viewerRequest;
  let blob;
  try{blob=await get('blobs',id)}
  catch{if(request===viewerRequest)toast('Impossibile leggere il file');return false}
  if(request!==viewerRequest||vw._ct)return false;
  const it=items.get(id);
  if(!it||!blob){toast('File non trovato');return false}
  vList=order;
  vb.querySelectorAll('video,audio').forEach(v=>v.pause());if(vURL)URL.revokeObjectURL(vURL);
  rememberOpen(it);vId=id;vw.dispatchEvent(new Event('viewerfile'));vSeq++;
  // Nel lettore nativo il tipo deve essere PDF anche se il file ha un MIME errato.
  vURL=URL.createObjectURL(it.kind==='pdf'?blob.slice(0,blob.size,'application/pdf'):blob);
  vGest();zReset();pdfFree();
  const n=vList.indexOf(id);$('#vTitle').textContent=it.name;$('#vInfo').textContent=(vList.length>1?(n+1)+' di '+vList.length+' · ':'')+(KN[it.kind]||'File')+' · '+fmtSize(it.size);$('#vExif').innerHTML=exifLine(it);syncRemBtns();
  vb.className='vbody';vb.innerHTML='';vb.scrollTop=0;
  if(it.kind==='image'){vb.classList.add('pic');const im=new Image();im.alt=it.name;im.draggable=false;im.src=vURL;vb.append(im)}
  else if(String(it.type||blob.type).startsWith('audio/')){
    vb.classList.add('vid');const audio=document.createElement('audio');audio.controls=true;audio.src=vURL;vb.append(audio)
  }
  else if(it.kind==='video'){vb.classList.add('vid');const v=document.createElement('video');v.controls=true;v.playsInline=true;v.setAttribute('playsinline','');v.src=vURL;vb.append(v)}
  else if(it.kind==='pdf'){vb.classList.add('doc');const d=document.createElement('div');d.className='vdoc';vb.append(d);showPdf(blob,d,vSeq)}
  else if(it.kind==='text'){
    vb.classList.add('doc');
    const seq=vSeq,d=document.createElement('div'),pre=document.createElement('pre');d.className='vdoc';
    try{
      const p=await textPreview(blob,300000);if(seq!==vSeq||request!==viewerRequest||vw._ct)return false;
      pre.textContent=p.text;
      if(p.partial)$('#vInfo').textContent+=' · Anteprima parziale';
      if(it.textPartial)$('#vInfo').textContent+=' · Ricerca nei primi 60.000 caratteri';
    }catch(e){if(seq!==vSeq||request!==viewerRequest||vw._ct)return false;pre.textContent='Anteprima non disponibile'}
    d.append(pre);vb.append(d);
  }
  else{vb.classList.add('vid');vb.innerHTML='<div class="docph"><b>'+esc(extOf(it.name)||'FILE')+'</b>Anteprima non disponibile.<br>Tocca Condividi per aprirlo con un\'altra app.</div>'}
  return true;
}
let pdfObserver=null,pdfLoading=null;
async function showPdf(blob,b,seq){
  const fail=()=>{
    if(vSeq!==seq)return;
    pdfFree();zReset();vb.querySelectorAll('canvas').forEach(dropVis);vb.innerHTML='';vb.classList.add('ifr');
    const f=document.createElement('iframe');f.src=vURL;f.title='PDF';vb.append(f);
  };
  const status=items.get(vId).pdfIndex;
  if(status!=='done')$('#vInfo').textContent+=status==='partial'?' · Ricerca nei primi 60.000 caratteri':' · Indicizzazione in attesa';
  try{
    const L=await withTimeout(pdfjs(),15000);
    if(vSeq!==seq)return;
    const data=new Uint8Array(await blob.arrayBuffer());
    if(vSeq!==seq)return;
    const task=pdfLoading=L.getDocument({data,isEvalSupported:false});
    const doc=await withTimeout(task.promise,25000);
    if(vSeq!==seq)return;
    pdfLoading=null;vPdf=doc;
    const first=(await doc.getPage(1)).getViewport({scale:1});
    if(vSeq!==seq)return;
    const pending=new Set();
    let painting=false;
    const release=c=>{c.width=c.height=0;c._hi=0};
    // Mantiene l'ingombro delle pagine, liberando i pixel fuori dalla zona visibile.
    async function paint(){
      if(painting)return;
      painting=true;
      try{
        while(pending.size&&seq===vSeq&&doc===vPdf){
          const c=pending.values().next().value;pending.delete(c);
          const pg=await doc.getPage(c._n);
          if(seq!==vSeq||doc!==vPdf)return;
          if(!c._near)continue;
          const v=pg.getViewport({scale:1});
          c.style.aspectRatio=v.width+' / '+v.height;
          const w=(c.clientWidth||Math.min(900,vb.clientWidth-20))*(window.devicePixelRatio||1);
          const scale=Math.min(w/v.width,4096/Math.max(v.width,v.height),Math.sqrt(4e6/(v.width*v.height)));
          const vp=pg.getViewport({scale});
          c._bw=vp.width;c.width=Math.ceil(vp.width);c.height=Math.ceil(vp.height);
          c._drawing=true;
          try{await pg.render({canvasContext:c.getContext('2d'),viewport:vp}).promise}
          finally{c._drawing=false;pg.cleanup()}
          if(!c._near)release(c);
        }
        if(seq===vSeq&&doc===vPdf&&Z.s>=1.3&&!vb.classList.contains('zg'))zHi();
      }catch(e){if(doc===vPdf)fail()}
      finally{painting=false}
    }
    pdfObserver=new IntersectionObserver(entries=>{
      if(doc!==vPdf||vSeq!==seq)return;
      for(const entry of entries){
        const c=entry.target;c._near=entry.isIntersecting;
        if(c._near){if(!c.width)pending.add(c)}
        else{pending.delete(c);if(!c._drawing)release(c)}
      }
      if(pending.size)paint();
    },{root:vb,rootMargin:'500px 0px'});
    const frag=document.createDocumentFragment();
    for(let n=1;n<=doc.numPages;n++){
      const c=document.createElement('canvas');c.width=c.height=0;c._n=n;
      c.style.aspectRatio=first.width+' / '+first.height;
      c.setAttribute('aria-label','Pagina '+n+' di '+doc.numPages);
      frag.append(c);pdfObserver.observe(c);
    }
    b.append(frag);
  }catch(e){fail()}
}
function pdfFree(){
  hrTok++;
  if(pdfObserver){pdfObserver.disconnect();pdfObserver=null}
  const task=pdfLoading||vPdf;
  pdfLoading=vPdf=null;
  if(task)task.destroy().catch(()=>{});
}
function closeViewer(){if(vw.hidden||vw._ct)return;vb.querySelectorAll('video,audio').forEach(v=>v.pause());vw.classList.add('closing');vw._ct=setTimeout(teardownViewer,200)}
function teardownViewer(){viewerRequest++;const onClose=viewerReturn;viewerReturn=null;vGest();lastTap=0;clearTimeout(vw._ct);vw._ct=null;vw.classList.remove('closing');vw.hidden=true;vb.querySelectorAll('canvas').forEach(c=>{c.width=c.height=0});vb.innerHTML='';updOv();setT(vb,'',0);vw.style.backgroundColor='';vw.classList.remove('bare');if(vURL)URL.revokeObjectURL(vURL);vURL=null;vId=null;vSeq++;vList=[];PT.clear();G=null;DG=null;pdfFree();zReset();updOv();if(UI.home.resume&&filter==='all')render();onClose?.()}
function setT(el,tr,ms){el.style.transition=ms?('transform '+ms+'ms cubic-bezier(.2,.9,.25,1)'):'none';el.style.transform=tr}
const vGest=()=>{PT.clear();G=DG=TD=null};
window.addEventListener('resize',()=>{if(vw.hidden)return;vGest();if(Z.s!==1||vb.classList.contains('zm')){zReset();zLo()}});
