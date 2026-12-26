/* ---------- dati di scatto (EXIF) e testo nelle foto (OCR) ---------- */
const EXIFR='https://cdn.jsdelivr.net/npm/exifr@7.1.3/dist/lite.umd.js';
const TESS='https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/',TCORE='https://cdn.jsdelivr.net/npm/tesseract.js-core@7.0.0',TLANG='https://cdn.jsdelivr.net/npm/@tesseract.js-data/ita@1.0.0/4.0.0_best_int';
let exP=null,tsP=null;
function exifLib(){if(!exP)exP=loadScript(EXIFR,'sha384-KRanV2NRwHPanp7iM6nlLQC5jPCTscSYMko30dLJHzNXJaUNtcucWv+SOi3jV3PE').then(()=>{if(!window.exifr)throw new Error('load');return window.exifr}).catch(e=>{exP=null;throw e});return exP}
function tessLib(){if(!tsP)tsP=loadScript(TESS+'tesseract.min.js','sha384-2BQ3U3OdKOb0Uczxqr41I9UvZkzr4V9Hv8uSzMMZAlmhsFClvdZX5wi5fDCzG+tM').then(()=>{if(!window.Tesseract)throw new Error('load');return window.Tesseract}).catch(e=>{tsP=null;throw e});return tsP}
async function readExif(blob){
  if(RAW_EXT.has(extLow(blob.name)))return RAWS.info(blob);
  const ex=await exifLib();let d=null;
  try{d=await ex.parse(blob,{gps:false})}catch(e){}
  if(!d)return{};const o={},T=v=>String(v).replace(/\u0000/g,'').trim();
  if(d.Make)o.make=T(d.Make);if(d.Model)o.model=T(d.Model);if(d.LensModel)o.lens=T(d.LensModel);
  if(+d.FNumber)o.f=+d.FNumber;if(+d.ExposureTime)o.t=+d.ExposureTime;if(+d.ISO)o.iso=+d.ISO;if(+d.FocalLength)o.fl=+d.FocalLength;if(+d.FocalLengthIn35mmFormat)o.fl35=+d.FocalLengthIn35mmFormat;
  const t=d.DateTimeOriginal||d.CreateDate;
  return{exif:Object.keys(o).length?o:null,takenAt:t instanceof Date&&!isNaN(t)?+t:null};
}
function exifLine(it){
  const ex=it.exif,p=[],num=v=>dec(+v.toFixed(1));
  if(ex){
    let cam=ex.model||'';if(cam&&ex.make&&ex.make!=='Apple'&&!cam.toLowerCase().includes(ex.make.toLowerCase().split(' ')[0]))cam=ex.make+' '+cam;if(cam)p.push(cam);
    if(ex.lens&&!/iphone|ipad/i.test(ex.lens)&&ex.lens.length<40)p.push(ex.lens);
    const fl=ex.fl35||ex.fl;if(fl)p.push(Math.round(fl)+' mm');if(ex.f)p.push('ƒ/'+num(ex.f));
    if(ex.t)p.push(ex.t>=1?num(ex.t)+' s':'1/'+Math.round(1/ex.t)+' s');if(ex.iso)p.push('ISO '+ex.iso);
  }
  const d=it.takenAt?new Date(it.takenAt).toLocaleString(LC,{day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'}):'';
  return esc(p.join(' · '))+(d?(p.length?'<br>':'')+'Scattata il '+esc(d):'');
}
const OCR_TRIES=3;
// Foto che la lettura non riprova più da sola: tre tentativi falliti, o interrotti dalla chiusura improvvisa dell'app.
const ocrLost=i=>i.ocr!==1&&i.ocr!==true&&(i.ocr===-2||(i.ocrTry||0)>=OCR_TRIES);
let OCR={on:false,w:null,now:null};
function ocrStatus(msg){
  const im=liveItems().filter(i=>i.kind==='image'),lost=im.filter(ocrLost).length;
  const done=im.filter(i=>i.ocr===1||i.ocr===true).length,found=im.filter(i=>i.text).length;
  const g=$('#ocrGrp');if(g.classList.contains('work')&&!OCR.on&&done===im.length)dotOk(g);dotRun(g,OCR.on);$('#healthOcr').hidden=!im.length;$('#ocrRetry').disabled=!lost||OCR.on;
  $('#vOcr').textContent=msg||(done===im.length?'Tutte lette · testo in '+found:(OCR.on?'Sto leggendo… ':'')+done+' di '+im.length+' lette'+(lost?' · '+lost+' non riuscite. Tocca per riprovare.':''))
}
async function ocrRetry(){
  for(const it of [...items.values()].filter(i=>i.kind==='image'&&ocrLost(i)))await updateIndex(it,{ocr:0,ocrTry:0});
  ocrStatus();bgPump()
}
$('#ocrRetry').addEventListener('click',()=>ocrRetry().catch(()=>toast('Non riesco a salvare: riprova')));
// Uscire dall'app durante la lettura non conta come tentativo: una chiusura improvvisa non passa da qui.
document.addEventListener('visibilitychange',()=>{const it=OCR.now;if(document.hidden&&it)updateIndex(it,{ocrTry:it.ocrTry||0}).catch(()=>{})});
function fitCanvas(v,max){const w=v.width||v.naturalWidth,h=v.height||v.naturalHeight,k=Math.min(1,max/Math.max(w,h)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*k));c.height=Math.max(1,Math.round(h*k));c.getContext('2d').drawImage(v,0,0,c.width,c.height);return c}
function ocrWords(d){
  const out=[];
  for(const b of d.blocks||[])for(const pa of b.paragraphs||[])for(const l of pa.lines||[]){const w=(l.words||[]).filter(x=>x.confidence>=60&&/[\p{L}\p{N}]{2,}/u.test(x.text)).map(x=>x.text);if(w.length)out.push(w.join(' '))}
  const t=out.join('\n');return t.replace(/[^\p{L}\p{N}]/gu,'').length>=4?t.slice(0,20000):'';
}
const idle=()=>!document.hidden&&!PEND.length&&!NP.length&&!UNZIPPING&&!IMPORTING&&BOOTED;
let BG=false,BGNEXT=false;
// PDF con password o danneggiati: inutile riaprirli a ogni passaggio.
const PDF_LOCKED=new Set();
// Applica solo i dati estratti al record corrente, senza ricreare file eliminati.
async function updateIndex(it,fields){
  let updated;
  await tx('items','readwrite',store=>{
    const req=store.get(it.id);
    req.onsuccess=()=>{
      const record=req.result;
      if(!record||record.trashedAt||record.deletedAt||record.kind!==it.kind||record.addedAt!==it.addedAt||record.size!==it.size)return;
      updated={...record,...fields};store.put(updated);
    };
  },true);
  if(updated&&items.has(it.id)){
    items.set(it.id,updated);sortFiles.refresh(it.id);
    if(!SEL.on&&filter.startsWith('f:')){
      const f=FOLDERS.get(filter.slice(2));
      if(f?.smart&&linked(it,f)!==linked(updated,f))render()
    }
  }
}
window.addEventListener('online',()=>setTimeout(bgPump,500));
const DOC_TRIED=new Set();   // documenti già tentati in questa sessione
let BGWAIT=false;            // foto rimandate perché il visore era aperto
async function bgPump(){
  // Una richiesta arrivata durante la lettura si esegue alla fine: può riguardare file nuovi.
  if(BG){BGNEXT=true;return}if(!BOOTED)return;BG=true;
  try{
    // 1. dati di scatto delle foto già presenti (veloce)
    let moved=false;
    for(const it of items.values()){
      if(!idle())break;
      if(it.kind!=='image'||it.exv||it.trashedAt)continue;
      let r={};try{const b=await get('blobs',it.id);if(b)r=await withTimeout(RAW_EXT.has(extLow(it.name))?RAWS.info(b):readExif(b),10000)}catch(e){if(window.exifr)continue;break}   // libreria non scaricabile: riprova più tardi
      const fields={exv:1};if(r.exif)fields.exif=r.exif;if(r.takenAt)fields.takenAt=r.takenAt;
      try{await updateIndex(it,fields)}catch(e){break}if(r.takenAt)moved=true;
    }
    if(moved&&!SEL.on)render();
    // Un solo tentativo per documento a ogni passaggio. Include i PDF delle versioni precedenti.
    for(const it of items.values()){
      if(!idle())break;
      if(it.kind!=='pdf'||it.trashedAt||it.pdfIndex==='done'||it.pdfIndex==='partial'||PDF_LOCKED.has(it.id))continue;
      try{
        const blob=await get('blobs',it.id);if(!blob)continue;
        const p=await pdfInfo(blob);
        if(thumbs.has(it.id))dropVis(p.canvas);else await keepThumb(it.id,p.canvas);
        await updateIndex(it,{text:p.text,pdfIndex:p.partial?'partial':'done'});
      }catch(e){if(['PasswordException','InvalidPDFException'].includes(e?.name))PDF_LOCKED.add(it.id);if(!pdfP)break}
    }
    // Documenti, fogli ed email, anche aggiunti prima che l'app li leggesse.
    for(const it of items.values()){
      if(!idle())break;
      if(it.kind==='note'||it.trashedAt||['done','none','try2'].includes(it.docIndex)||DOC_TRIED.has(it.id)||!DOCS.indexed(it.name)||it.size>150*1048576)continue;
      try{
        const blob=await get('blobs',it.id);if(!blob)continue;
        // Il tentativo si annota prima di leggere: un file che blocca l'app non deve bloccarla a ogni apertura.
        const was=it.docIndex||'',mark=was==='try1'?'try2':'try1';await updateIndex(it,{docIndex:mark});
        const r=await richIndex(it,blob);
        if(r.docIndex==='try1'){DOC_TRIED.add(it.id);continue}
        await updateIndex(it,r.docIndex==='pending'?{docIndex:was||'pending'}:r);if(r.docIndex==='pending')continue;
        if(!thumbs.has(it.id)){const pic=await richWithin(alive=>richThumb(it.name,blob,alive));if(pic)await keepThumb(it.id,pic instanceof Blob?fitCanvas(await decode(pic),360):pic)}
      }catch(e){DOC_TRIED.add(it.id)}
    }
    await PAPER.pump();
    // Testo nelle foto, sempre attivo. Dopo un errore si riprova ai passaggi successivi, fino a tre volte.
    {
      OCR.on=true;ocrStatus();
      try{
        for(const it of items.values()){
          if(!idle())break;
          // RAW, TIFF e PSD vanno prima convertiti: una volta sola, e mai insieme al visore. -2: tentativo fatto.
          const heavy=needsPic(it);
          if(it.kind!=='image'||it.trashedAt||(it.ocr&&(it.ocr!==-1||heavy))||ocrLost(it))continue;
          if(heavy&&!vw.hidden){BGWAIT=true;continue}
          if(!OCR.w){ocrStatus('Preparo la lettura…');const T=await tessLib(),worker=T.createWorker('ita',1,{workerPath:TESS+'worker.min.js',corePath:TCORE,langPath:TLANG,errorHandler:()=>{}});
            // Un motore pronto dopo il limite va chiuso, o resterebbe acceso.
            try{OCR.w=await withTimeout(worker,120000)}catch(e){worker.then(w=>w.terminate()).catch(()=>{});throw e}}
          let v,c,fields;
          try{
            // Il tentativo si annota prima di leggere: una foto che chiude l'app non deve farlo a ogni apertura.
            if(heavy)await updateIndex(it,{ocr:-2});else{OCR.now=it;await updateIndex(it,{ocrTry:(it.ocrTry||0)+1})}
            const b=await get('blobs',it.id);if(!b)throw new Error('Foto assente');
            // Di un RAW si legge solo il JPEG già pronto; gli altri si convertono fino a 60 MB.
            const pic=RAW_EXT.has(extLow(it.name))?await picture(it,b,{quick:true}):heavy&&b.size>60*1048576?null:await pictureIn(it,b,90000);if(!pic)throw new Error('Foto assente');v=await decode(pic);c=fitCanvas(v,1800);
            const r=await withTimeout(OCR.w.recognize(c,{},{blocks:true}),60000);
            fields={ocr:1,ocrTry:0,text:ocrWords(r.data||{})};
          }catch(e){
            fields={ocr:heavy?-2:-1};
            if(c){try{await OCR.w.terminate()}catch(_){}OCR.w=null}
          }finally{OCR.now=null;dropVis(v);dropVis(c)}
          try{await updateIndex(it,fields)}catch(e){break}ocrStatus();
          await new Promise(r=>setTimeout(r,120));
        }
      }catch(e){/* lettura non disponibile (offline?): riprova alla prossima apertura */}
      finally{OCR.on=false;if(OCR.w){try{await OCR.w.terminate()}catch(e){}OCR.w=null}ocrStatus()}
    }
  }finally{BG=false;if(BGNEXT){BGNEXT=false;setTimeout(bgPump,500)}}
}
