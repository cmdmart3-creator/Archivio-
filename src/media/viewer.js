/* ---------- visore ---------- */
let vId=null,vURL=null,vList=[],Z={s:1,x:0,y:0},vSeq=0,vPdf=null,hrTok=0,zT=0,vBlob=null,vText=null;
const vb=$('#vBody'),vw=$('#viewer');
let viewerReturn=null,viewerRequest=0;
async function openViewer(id,list,onClose=null){
  if(vw._ct)teardownViewer();
  // La miniatura vale solo per il file toccato: una nota aperta prima può averne lasciata un'altra.
  const tap=!flowStill()&&vTap?.closest('[data-id]')?.dataset.id===id?vTap:null;vTap=null;if(tap)vFrom=tap.matches('.fth')?'.fcard':'.tile';
  const order=(list||[]).filter(x=>{const i=items.get(x);return i&&i.kind!=='note'});
  if(!await loadViewer(id,order.includes(id)?order:[id]))return false;
  // La foto parte dalla miniatura: serve la sua misura, ma non oltre un attimo di attesa.
  const pic=tap&&vb.classList.contains('pic')&&vb.querySelector('img');
  if(pic&&!pic.naturalWidth){
    const request=viewerRequest;
    await Promise.race([pic.decode().catch(()=>{}),new Promise(r=>setTimeout(r,180))]);
    if(request!==viewerRequest||vw._ct)return false
  }
  viewerReturn=onClose;
  vw.classList.remove('bare');vw.style.backgroundColor='';setT(vb,'',0);vw.hidden=false;updOv();document.documentElement.style.overflow='hidden';
  if(pic)viewerGrow(tap);
  vRestore();
  return true;
}
/* Posizione di lettura di PDF e testi, ripresa alla riapertura (ultimi 150 file). */
const RP_KEY='archivio.readPos';
let RP=null,rpDirty=false;
function rpAll(){if(!RP){try{RP=JSON.parse(localStorage.getItem(RP_KEY))||{}}catch(e){RP={}}}return RP}
const rpGet=id=>rpAll()[id]||null;
function rpSet(id,v){const all=rpAll();if(v)all[id]={...v,t:Date.now()};else delete all[id];rpDirty=true}
function rpSave(){
  if(!rpDirty)return;rpDirty=false;
  RP=Object.fromEntries(Object.entries(rpAll()).sort((a,b)=>b[1].t-a[1].t).slice(0,150));
  try{localStorage.setItem(RP_KEY,JSON.stringify(RP))}catch(e){}
}
const vDoc=()=>vb.classList.contains('doc')&&vb.querySelector('.vdoc');
/* pagina che attraversa la linea di lettura, a un terzo dell'altezza */
function pdfPos(){
  const d=vPdf&&vDoc(),cs=d&&d.children;if(!cs||!cs.length)return null;
  const H=vb.clientHeight*.3,y=vb.classList.contains('zm')?(H-Z.y)/Z.s:vb.scrollTop+H;
  let lo=0,hi=cs.length-1;
  while(lo<hi){const m=(lo+hi+1)>>1;if(cs[m].offsetTop<=y)lo=m;else hi=m-1}
  const c=cs[lo];return{p:lo+1,n:cs.length,f:Math.max(0,Math.min(1,(y-c.offsetTop)/Math.max(1,c.offsetHeight)))}
}
function vPosStore(){
  const it=vId&&items.get(vId);if(!it||!vDoc()?.firstChild||vDoc().querySelector('.docph'))return;   // ancora in apertura: la posizione salvata resta
  if(it.kind==='pdf'||vPdf){const p=pdfPos();if(p)rpSet(vId,p.p>1||p.f>.04?{p:p.p,f:+p.f.toFixed(3)}:null)}
  else if(it.kind==='text'||richOf(it.name)){const max=vDoc().offsetHeight-vb.clientHeight,top=vb.classList.contains('zm')?-Z.y/Z.s:vb.scrollTop,s=max>0?Math.max(0,Math.min(1,top/max)):0;rpSet(vId,s>.01?{s:+s.toFixed(4)}:null)}
}
function vRestore(){
  const it=vId&&items.get(vId),pos=it&&rpGet(vId);if(!pos)return;
  if(pos.s&&(it.kind==='text'||richOf(it.name))){vQuiet();vb.scrollTop=pos.s*(vb.scrollHeight-vb.clientHeight)}
}
let vQuietUntil=0;
const vQuiet=()=>{vQuietUntil=Date.now()+400};
/* Precaricamento dei file accanto a quello aperto: il cambio con lo swipe non aspetta la lettura. */
const VPRE=new Map();
const vNear=(id,order=vList)=>{const n=order.indexOf(id);return new Set(n<0?[]:[order[n-1],order[n+1]].filter(Boolean))};
function preFree(e){
  if(!e||e.taken)return;e.dead=true;
  if(e.task)e.task.destroy().catch(()=>{});else if(e.doc)e.doc.destroy().catch(()=>{});
  if(e.page)e.page.canvas.width=e.page.canvas.height=0;
  if(e.url)URL.revokeObjectURL(e.url);
}
function prePrune(keep=vNear(vId)){for(const [id,e] of VPRE)if(!keep.has(id)){VPRE.delete(id);preFree(e)}}
function preWarm(id){
  let e=VPRE.get(id);
  if(!e){e={id};e.blobP=get('blobs',id).then(b=>e.blob=b,()=>null);VPRE.set(id,e)}
  return e
}
function preTake(id){const e=VPRE.get(id);if(e){VPRE.delete(id);e.taken=true}return e||null}
const PRE_MAX=40e6;
function pdfScale(v){
  const w=Math.min(900,(vb.clientWidth||innerWidth)-20)*(window.devicePixelRatio||1);
  return Math.min(w/v.width,4096/Math.max(v.width,v.height),Math.sqrt(4e6/(v.width*v.height)))
}
function preOpen(e,it){
  if(it.kind==='pdf'){
    e.docP=(async()=>{
      const L=await withTimeout(pdfjs(),15000),blob=await e.blobP;
      if(e.dead||!blob)throw Error('chiuso');
      const task=await pdfOpen(L,blob,true);
      if(e.dead){task.destroy().catch(()=>{});throw Error('chiuso')}
      e.task=task;return e.doc=await withTimeout(task.promise,25000)
    })();
    e.docP.catch(()=>{})
  }else if(it.kind==='image'&&!needsPic(it)&&!richOf(it.name))e.blobP.then(blob=>{
    if(e.dead||e.taken||!blob||blob.size>PRE_MAX)return;
    e.url=URL.createObjectURL(blob);const im=new Image();im.alt=it.name;im.draggable=false;im.onerror=()=>{im._bad=true};im.src=e.url;e.img=im;im.decode().catch(()=>{})
  })
}
/* Il file si comincia a leggere quando il dito tocca, non quando si alza. Se era uno scorrimento si lascia perdere. */
let preTouch=null;
function preDrop(){
  const e=preTouch;preTouch=null;if(!e)return;
  clearTimeout(e.t1);clearTimeout(e.t2);if(e.docP&&!e.taken)setTimeout(pdfWarm,600);
  if(!e.taken&&VPRE.get(e.id)===e){VPRE.delete(e.id);preFree(e)}
}
document.addEventListener('pointerdown',ev=>{
  const id=ev.isPrimary!==false&&vw.hidden&&!SEL.on&&ev.target.closest?.('[data-id]')?.dataset.id,it=id&&items.get(id);
  if(!it||it.kind==='note'||VPRE.has(id))return;
  preDrop();const e=preTouch=preWarm(id);
  e.t1=setTimeout(()=>{if(preTouch===e&&!e.taken&&!e.dead)preOpen(e,it)},45);
  e.t2=setTimeout(()=>{if(preTouch===e)preDrop()},1500)
},{passive:true,capture:true});
document.addEventListener('pointercancel',preDrop,{passive:true,capture:true});
async function prefetch(seq){
  for(const id of vNear(vId)){
    if(seq!==vSeq||vw.hidden||VPRE.has(id))continue;
    const it=items.get(id);if(!it)continue;
    const e=preWarm(id),blob=await e.blobP;
    if(e.dead||e.taken||!blob||seq!==vSeq)continue;
    try{
      if(richOf(it.name))continue;
      if(it.kind==='image'){
        const pic=await picture(it,blob,{quick:true});if(!pic||pic.size>PRE_MAX||e.dead||e.taken)continue;
        e.url=URL.createObjectURL(pic);const im=new Image();im.alt=it.name;im.draggable=false;im.onerror=()=>{im._bad=true};im.src=e.url;e.img=im;
        await im.decode().catch(()=>{})
      }else if(it.kind==='text')e.text=await textPreview(blob,300000);
      // PDF.js solo se già scaricato: il precaricamento non consuma rete.
      else if(it.kind==='pdf'&&pdfP&&blob.size<=PRE_MAX){
        const L=await pdfP;if(e.dead||e.taken)continue;
        const task=await pdfOpen(L,blob);
        // Il visore può averne già aperto uno suo: questo non lo chiuderebbe più nessuno.
        if(e.dead||e.taken){task.promise.catch(()=>{});task.destroy().catch(()=>{});continue}
        e.task=task;
        e.docP=withTimeout(e.task.promise,25000).then(d=>e.doc=d);
        const doc=await e.docP;if(e.dead||e.taken)continue;
        const n=Math.min(doc.numPages,Math.max(1,rpGet(id)?.p||1)),pg=await doc.getPage(n);
        if(e.dead||e.taken)continue;
        const v=pg.getViewport({scale:1}),vp=pg.getViewport({scale:pdfScale(v)}),c=document.createElement('canvas');
        c.width=Math.ceil(vp.width);c.height=Math.ceil(vp.height);c.style.aspectRatio=v.width+' / '+v.height;
        try{await pg.render({canvasContext:c.getContext('2d'),viewport:vp}).promise}
        catch(err){c.width=c.height=0;throw err}
        finally{pg.cleanup()}
        if(e.dead||e.taken){c.width=c.height=0;continue}
        c._bw=vp.width;e.page={n,canvas:c}
      }
    }catch(err){if(e.docP&&!e.doc){e.task?.destroy().catch(()=>{});e.task=e.docP=null}}
  }
}
/* Conserva il file lasciato se resta accanto al nuovo: tornando indietro riappare subito. */
function stash(next,order){
  const id=vId,it=id&&items.get(id);
  if(!it||!vBlob||!vNear(next,order).has(id)||vBlob.size>PRE_MAX)return false;
  const e={id,blob:vBlob,blobP:Promise.resolve(vBlob)};
  if(vPdf&&it.kind==='pdf'){
    const p=pdfPos(),c=p&&vDoc().children[p.p-1];
    if(c&&c.width&&!c._hi&&!c._drawing){c.remove();c.style.transform='';e.page={n:p.p,canvas:c}}
    e.doc=vPdf;e.docP=Promise.resolve(vPdf);vPdf=null;
  }else if(it.kind==='pdf')return false;
  if(vb.classList.contains('pic')&&!['sign','look'].includes(richOf(it.name))){const im=vb.querySelector('img:not(.pquick)');if(im){zReset();im.remove();im.style.transform=im.style.transition='';e.img=im;e.url=vURL;vURL=null}}
  if(vText)e.text=vText;
  VPRE.set(id,e);return true
}
/* Safari trattiene i pixel delle pagine e il video anche dopo averli tolti: liberali subito. */
function vbClear(){m3dFree();mpNow=null;vb.querySelectorAll('canvas,video').forEach(el=>dropVis(el));vb.innerHTML=''}
async function loadViewer(id,order=vList){
  // Non cambiare file o ordine se nel frattempo il visore è stato chiuso o riaperto.
  const request=++viewerRequest;
  let pre=VPRE.get(id)||null;
  let blob;
  // Una lettura anticipata non riuscita si ripete, senza conservarne l'errore.
  try{blob=pre&&await pre.blobP||await get('blobs',id)}
  catch{if(request===viewerRequest)toast('Impossibile leggere il file');return false}
  const list=blob&&['video','doc'].includes(items.get(id)?.kind)&&await playlist(blob);
  if(request!==viewerRequest||vw._ct)return false;
  const it=items.get(id);
  if(!it||!blob){toast('File non trovato');return false}
  // Una copia scartata nel frattempo vale solo per il contenuto già letto.
  if(pre&&(pre.dead||VPRE.get(id)!==pre))pre=null;else if(pre)preTake(id);
  vMenuClose();endRename(true);vPosStore();
  stash(id,order);
  vList=order;
  vb.querySelectorAll('video,audio').forEach(v=>v.pause());if(vURL)URL.revokeObjectURL(vURL);vURL=null;
  rememberOpen(it);vId=id;vBlob=blob;vText=null;vLastY=vAcc=vWide=0;vAt=null;vw.dispatchEvent(new Event('viewerfile'));vSeq++;prePrune();
  if(pre?.url){vURL=pre.url}
  // Nel lettore nativo il tipo deve essere PDF anche se il file ha un MIME errato.
  else vURL=URL.createObjectURL(it.kind==='pdf'?blob.slice(0,blob.size,'application/pdf'):blob);
  vGest(SLIDING);zReset();pdfFree();vPage('',0);
  const n=vList.indexOf(id);$('#vTitle').textContent=it.name;$('#vTitle').setAttribute?.('aria-label','Rinomina '+it.name);$('#vInfo').textContent=(vList.length>1?(n+1)+' di '+vList.length+' · ':'')+(m3dExt(it)?'Modello 3D':RAW_EXT.has(extLow(it.name))?'Foto RAW':KN[it.kind]||'File')+' · '+fmtSize(it.size);$('#vExif').innerHTML=exifLine(it);vw.classList.toggle('trashed',!!it.trashedAt);if(it.trashedAt){$('#vInfo').textContent+=' · '+leftText(it).toLowerCase();$('#vTitle').setAttribute?.('aria-label',it.name)}syncItemBtns();
  vb.className='vbody';vbClear();vb.scrollTop=0;
  setOut('',null);
  const rich=richOf(it.name);
  const audio=!rich&&it.kind!=='image'&&(String(it.type||blob.type).startsWith('audio/')||it.kind==='doc'&&AUDIO_EXT.has(extLow(it.name))),run=vSeq;
  // Un AVI o un MKV salvato come generico dalle versioni precedenti è comunque un video.
  const video=it.kind==='video'||it.kind==='doc'&&!audio&&!rich&&kindOf(it)==='video';
  vw.classList.toggle('mp',(audio||video)&&!list);syncMemo();
  // Un'immagine già pronta accanto a questa si mostra subito, anche se ricavata da un RAW o da un disegno.
  if(pre?.img&&(rich||needsPic(it))){vb.classList.add('pic');vb.append(pre.img)}
  else if(rich==='arc')showZip(it,blob,vSeq);
  else if(rich)showRich(it,blob,vSeq);
  else if(needsPic(it)){vb.classList.add('pic');showPicture(it,blob,vSeq)}
  else if(it.kind==='image'){vb.classList.add('pic');const im=pre?.img||new Image();im.alt=it.name;im.draggable=false;im.onerror=()=>picFail(im,it.name);if(!pre?.img)im.src=vURL;vb.append(im);if(im._bad)picFail(im,it.name)}
  else if(audio&&!list)viewerMedia(document.createElement('audio'),blob,()=>mediaRescue(it,blob,run,true));
  else if(video&&!list){const v=document.createElement('video');v.playsInline=true;v.setAttribute('playsinline','');if(thumbs.has(id))v.poster=thumbs.get(id);viewerMedia(v,blob,()=>mediaRescue(it,blob,run,false))}
  else if(it.kind==='pdf'){
    vb.classList.add('doc');const d=document.createElement('div');d.className='vdoc';vb.append(d);
    // La miniatura della prima pagina si vede subito, finché PDF.js non disegna quella nitida.
    if(thumbs.has(id)&&!pre?.page&&!(rpGet(id)?.p>1)){const im=new Image();im.alt='';im.draggable=false;im.className='pdfpre';im.src=thumbs.get(id);d.append(im)}
    showPdf(blob,d,vSeq,pre)
  }
  // Anche i file salvati come generici prima che l'app ne riconoscesse l'estensione.
  else if(it.kind==='text'||it.kind==='doc'&&kindOf(it)==='text'){
    vb.classList.add('doc');
    const seq=vSeq,d=document.createElement('div');let view;d.className='vdoc';
    try{
      const p=pre?.text||await textPreview(blob,300000);if(seq!==vSeq||request!==viewerRequest||vw._ct)return false;
      view=await textView(it.name,p);if(seq!==vSeq||request!==viewerRequest||vw._ct)return false;
      vText=p;
      if(p.partial)$('#vInfo').textContent+=' · Anteprima parziale';
      if(it.textPartial)$('#vInfo').textContent+=' · Ricerca nei primi 60.000 caratteri';
    }catch(e){if(seq!==vSeq||request!==viewerRequest||vw._ct)return false;view=document.createElement('pre');view.textContent='Anteprima non disponibile'}
    d.append(view);vb.append(d);
  }
  else if(m3dExt(it))showModel(it,blob,vSeq);
  else if(extOf(it.name)==='ZIP')showZip(it,blob,vSeq);
  else{vb.classList.add('vid');vb.innerHTML='<div class="docph"><b>'+esc(extOf(it.name)||'FILE')+'</b>Anteprima non disponibile.<br>Tocca Condividi per aprirlo con un\'altra app.</div>'}
  if(!vw.hidden)vRestore();
  const seq=vSeq;setTimeout(()=>prefetch(seq),350);
  return true;
}
let pdfObserver=null,pdfLoading=null;
async function showPdf(blob,b,seq,pre){
  const fail=()=>{
    if(vSeq!==seq)return;
    pdfFree();zReset();vbClear();vb.classList.add('ifr');
    const f=document.createElement('iframe');f.src=vURL;f.title='PDF';vb.append(f);
  };
  const status=items.get(vId).pdfIndex;
  if(status!=='done'&&items.get(vId)?.kind==='pdf')$('#vInfo').textContent+=status==='partial'?' · Ricerca solo nella prima parte':' · Indicizzazione in attesa';
  try{
    let doc=null;
    if(pre?.docP){
      pdfLoading={destroy:async()=>{pre.dead=true;await pre.task?.destroy()}};
      doc=await withTimeout(pre.docP,25000).catch(()=>null);
      if(vSeq!==seq){(pre.task||doc)?.destroy().catch(()=>{});return}
      if(!doc&&pre.task)pre.task.destroy().catch(()=>{});
    }
    if(!doc){
      const L=await withTimeout(pdfjs(),15000);
      if(vSeq!==seq)return;
      const task=await pdfOpen(L,blob,true);
      if(vSeq!==seq){task.destroy().catch(()=>{});return}
      pdfLoading=task;
      doc=await withTimeout(task.promise,25000);
      if(vSeq!==seq)return;
    }
    pdfLoading=null;vPdf=doc;
    const pos=rpGet(vId),ready=pre?.page&&pre.page.n<=doc.numPages?pre.page:null;
    const first=ready&&ready.n===1?null:(await doc.getPage(1)).getViewport({scale:1});
    if(vSeq!==seq)return;
    const pending=new Set();
    let painting=false;
    const release=c=>{c.width=c.height=0;c._hi=0};
    // Le pagine già lette restano nel worker di PDF.js: oltre il limite si riapre il documento e si libera il precedente.
    async function renew(){
      if(!(doc.loadingTask?.loaded>PDF_HOLD))return;
      let task;
      try{
        task=await pdfOpen(await pdfjs(),blob);
        const next=await withTimeout(task.promise,25000);
        if(seq!==vSeq||doc!==vPdf)throw Error('chiuso');
        const old=doc;hrTok++;doc=vPdf=next;old.destroy().catch(()=>{})
      }catch(e){task?.destroy().catch(()=>{});if(doc.loadingTask)doc.loadingTask.loaded=0}
    }
    // Mantiene l'ingombro delle pagine, liberando i pixel fuori dalla zona visibile.
    async function paint(){
      if(painting)return;
      painting=true;
      try{
        while(pending.size&&seq===vSeq&&doc===vPdf){
          // Prima la pagina che si sta guardando, poi quelle appena fuori dallo schermo.
          const mid=vb.scrollTop+vb.clientHeight/2,far=c=>Math.max(c.offsetTop-mid,mid-c.offsetTop-c.offsetHeight,0);
          const c=[...pending].reduce((a,b)=>far(b)<far(a)?b:a);pending.delete(c);
          const pg=await doc.getPage(c._n).catch(e=>{if(c._n===1)throw e;return null});
          if(seq!==vSeq||doc!==vPdf)return;
          if(!pg||!c._near)continue;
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
          await renew()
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
    },{root:vb,rootMargin:'900px 0px'});
    const frag=document.createDocumentFragment(),ratio=first?first.width+' / '+first.height:ready.canvas.style.aspectRatio;
    for(let n=1;n<=doc.numPages;n++){
      // La pagina già disegnata in anticipo entra subito, senza attendere PDF.js.
      const c=ready&&ready.n===n?ready.canvas:document.createElement('canvas');
      if(c!==ready?.canvas){c.width=c.height=0;c.style.aspectRatio=ratio}
      c._n=n;c._hi=0;
      c.setAttribute('aria-label','Pagina '+n+' di '+doc.numPages);
      frag.append(c);pdfObserver.observe(c);
    }
    const quick=b.querySelector('.pdfpre');
    if(quick){frag.firstChild.style.background='#fff url("'+quick.src+'") 0 0/100% 100%';quick.remove()}
    b.append(frag);
    setTimeout(pdfWarm,900);
    if(pos&&pos.p&&pos.p<=doc.numPages&&(pos.p>1||pos.f>0)){
      if(vw.hidden)await new Promise(r=>setTimeout(r,0));
      if(vSeq!==seq)return;
      const c=b.children[pos.p-1];vQuiet();
      // Un pizzico iniziato prima delle pagine sposterebbe il punto di lettura salvato.
      if(vb.classList.contains('zm')){DG=null;zReset()}
      vb.scrollTop=c.offsetTop+(pos.f||0)*c.offsetHeight-vb.clientHeight*.3;
      if(pos.p>1)vPage('Pagina '+pos.p+' di '+doc.numPages,1600)
    }
  }catch(e){fail()}
}
function pdfFree(){
  hrTok++;
  if(pdfObserver){pdfObserver.disconnect();pdfObserver=null}
  const task=pdfLoading||vPdf;
  pdfLoading=vPdf=null;
  if(task)task.destroy().catch(()=>{});
}
/* Lettura immersiva: scorrendo verso il basso le barre si nascondono, verso l'alto tornano. */
let vLastY=0,vAcc=0,vRaf=0,vPageT=0;
// Punto di lettura e larghezza a cui vale: servono quando si ruota il dispositivo.
let vAt=null,vWide=0;
function vPage(text,ms){
  const el=$('#vPage');clearTimeout(vPageT);
  if(!text){el.classList.remove('on');return}
  el.textContent=text;el.classList.add('on');vPageT=setTimeout(()=>el.classList.remove('on'),ms||1100)
}
function vScroll(){
  vRaf=0;
  if(vw.hidden||vw._ct||!vb.classList.contains('doc')||vb.classList.contains('zm'))return;
  const st=vb.scrollTop,dy=st-vLastY;vLastY=st;
  if(vPdf){const p=pdfPos();if(p){vAt=p;vPage(p.p+' / '+p.n)}}
  else vAt={f:st/Math.max(1,vb.scrollHeight-vb.clientHeight)};
  vWide=vb.clientWidth;
  if(Date.now()<vQuietUntil||TD?.on)return;
  const end=st+vb.clientHeight>=vb.scrollHeight-4;
  if(dy>0){
    vAcc=Math.max(0,vAcc)+dy;
    if(st>60&&vAcc>24&&!end&&!vw.classList.contains('bare')){vw.classList.add('bare');vMenuClose();endRename(true)}
  }else if(dy<0){
    vAcc=Math.min(0,vAcc)+dy;
    if(vAcc<-60||st<30)vw.classList.remove('bare')
  }
  if(end)vw.classList.remove('bare');
}
vb.addEventListener('scroll',()=>{if(!vRaf)vRaf=requestAnimationFrame(vScroll)},{passive:true});
window.addEventListener('pagehide',()=>{vPosStore();rpSave()});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){vPosStore();rpSave()}});
/* Menu Altre azioni: azioni meno frequenti, con il nome scritto. */
const vMenuCtl=dockMenu($('#vMore'),$('#vMenu'),()=>{
  const it=items.get(vId);if(!it)return false;
  $('#vSaveIn').hidden=!vOut||!canSaveAll(it);$('#vSaveLabel').textContent=vOut?.label||'';
  const f=folderOf(it);$('#vFoldNow').textContent=f?'Ora in: '+f.name:'';
  $('#vFavM').querySelector('span').textContent=it.fav?'Togli dai preferiti':'Aggiungi ai preferiti';
  $('#vDel').querySelector('span').textContent=it.trashedAt?'Elimina definitivamente':'Elimina';
});
const vMenuClose=()=>vMenuCtl.close();
/* Rinomina: si tocca il nome in alto e si scrive lì, l'estensione resta fuori dalla selezione. */
const vName=$('#vName');
function startRename(){
  if(items.get(vId)?.trashedAt)return;
  const it=items.get(vId);if(!it)return;
  vMenuClose();vw.classList.remove('bare');
  vName._id=it.id;vName.value=it.name;$('#vTitle').hidden=true;vName.hidden=false;vName.focus();
  const dot=it.name.lastIndexOf('.');vName.setSelectionRange(0,dot>0?dot:it.name.length)
}
function endRename(save){
  if(vName.hidden!==false)return;
  const id=vName._id,name=vName.value.trim();
  vName.hidden=true;$('#vTitle').hidden=false;vName._id=null;
  if(save&&name)renameItem(id,name)
}
async function renameItem(id,name){
  const it=items.get(id);if(!it||name===it.name)return;
  const other=extLow(name)!==extLow(it.name);
  try{
    const up={...it,name};
    // Con un'altra estensione cambia il lettore: il testo si rilegge e il file aperto si riapre.
    if(other&&up.docIndex)delete up.docIndex;
    await put('items',up);items.set(up.id,up);
    if(other){DOC_TRIED.delete(id);await PAPER.renamed(it,up).catch(()=>{});const e=VPRE.get(id);if(e){VPRE.delete(id);preFree(e)}setTimeout(bgPump,1500)}
    if(vId===up.id){if(other&&!vw.hidden&&!vw._ct)loadViewer(id,vList);else $('#vTitle').textContent=up.name}
    render()
  }
  catch(e){toast('Non riesco a salvare: riprova')}
}
$('#vTitle').addEventListener('click',startRename);
$('#vRen').addEventListener('click',startRename);
vName.addEventListener('keydown',e=>{
  e.stopPropagation();
  if(e.key==='Enter'){e.preventDefault();endRename(true)}
  else if(e.key==='Escape'){e.preventDefault();endRename(false)}
});
vName.addEventListener('blur',()=>endRename(true));
function closeViewer(){if(vw.hidden||vw._ct)return;vMenuClose();endRename(true);vPosStore();rpSave();vb.querySelectorAll('video,audio').forEach(v=>v.pause());resumeFresh();const home=viewerHome(),ms=home?viewerShrink(home):200;vw.classList.add('closing');vw._ct=setTimeout(teardownViewer,ms)}
// Uscita con lo swipe: il visore sta già scivolando via; appena è fuori si chiude, senza altre attese.
function leaveViewer(ms){if(vw.hidden||vw._ct)return;vb.querySelectorAll('video,audio').forEach(v=>v.pause());vw.style.pointerEvents='none';vw._ct=setTimeout(teardownViewer,ms)}
function teardownViewer(){viewerRequest++;const onClose=viewerReturn;viewerReturn=null;vMenuClose();endRename(true);vPosStore();rpSave();vGest();lastTap=0;clearTimeout(vw._ct);vw._ct=null;vw.classList.remove('closing');vw.hidden=true;vw.style.pointerEvents='';viewerBackEnd();viewerFlowEnd();vbClear();updOv();setT(vb,'',0);vw.style.backgroundColor='';vw.classList.remove('bare');if(vURL)URL.revokeObjectURL(vURL);vURL=null;vId=null;vBlob=vText=null;setOut('',null);if(BGWAIT){BGWAIT=false;setTimeout(bgPump,1500)}vSeq++;vList=[];PT.clear();G=null;DG=null;pdfFree();prePrune(new Set());vPage('',0);zReset();updOv();resumeFresh();onClose?.()}
function setT(el,tr,ms){el.style.transition=ms?('transform '+ms+'ms cubic-bezier(.2,.9,.25,1)'):'none';el.style.transform=tr}
// slide: nel passaggio al file accanto resta lo swipe già iniziato per quello dopo.
const vGest=(slide=false)=>{DG=TD=null;if(slide&&G&&/^(wait|swipe)$/.test(G.t))return;PT.clear();G=null};
// Il file segue il dito: se il gesto si interrompe va rimesso a posto.
const vDrag=()=>TD?.on||G?.t==='swipe'||G?.t==='down';
window.addEventListener('resize',()=>{if(vw.hidden)return;const drag=vDrag();vGest();if(drag)vReset();if(Z.s!==1||vb.classList.contains('zm')){zReset();vTurn();zLo()}else vTurn()});
// Cambiata la larghezza le pagine hanno un'altra altezza: si torna dove si leggeva e si ridisegnano quelle in vista.
function vTurn(){
  if(!vb.classList.contains('doc')||vb.clientWidth===vWide)return;
  const at=vAt;vWide=vb.clientWidth;
  if(!vPdf){if(at){vQuiet();vb.scrollTop=at.f*(vb.scrollHeight-vb.clientHeight)}return}
  const pages=vDoc().children,c=at&&pages[at.p-1];
  if(c){vQuiet();vb.scrollTop=c.offsetTop+at.f*c.offsetHeight-vb.clientHeight*.3}
  for(const k of pages)if(k._near&&!k._drawing&&k.width){k.width=k.height=0;k._hi=0;pdfObserver?.unobserve(k);pdfObserver?.observe(k)}
}
