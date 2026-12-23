/* ---------- visore dei formati letti dall'app ---------- */
const CAD_LIB='./vendor/acad-3.10.0.js',ARC_LIB=['./vendor/libarchive-1.2.0.js','./vendor/libarchive-1.2.0.wasm'],MD_LIB='./vendor/marked-18.4.4.js',AV_LIB='./vendor/mediabunny-1.66.8.js';
/* Contenuto che si può aggiungere all'archivio dal menu «…»: il documento dentro una firma, un video convertito. */
let vOut=null;
function setOut(label,file){vOut=file?{label,file}:null}
$('#vSaveIn').addEventListener('click',async()=>{const o=vOut;vMenuClose();if(o){vOut=null;await addFiles([o.file],null,{id:items.get(vId)?.folderId,label:''});toast('Aggiunto: '+o.file.name)}});

const WHY={
  password:'Il file è protetto da password.',drm:'Il libro è protetto da DRM: si apre solo con l\'app del negozio.',grande:'Il file è troppo grande per essere aperto qui.',
  rete:'La prima volta serve la connessione per scaricare il lettore: riprova quando sei online.',tempo:'Il file è troppo complesso da aprire qui.',
  staccata:'Questa firma non contiene il documento, che è in un file separato.',anteprima:'Questo file non contiene un\'anteprima.'
};
function richFail(box,name,e){
  vb.className='vbody vid';
  box.className='docph';box.innerHTML='<b>'+esc(extOf(name)||'FILE')+'</b>'+(WHY[e?.message]||'Anteprima non disponibile.')+'<br>Tocca Condividi per aprirlo con un\'altra app.'
}
/* Immagini interne al documento: si estraggono solo quelle vicine allo schermo. */
function richImages(root,res,seq){
  const imgs=[...root.querySelectorAll('img[data-r]')];if(!imgs.length)return;
  const watch=new IntersectionObserver(list=>{
    if(seq!==vSeq){watch.disconnect();return}
    for(const x of list)if(x.isIntersecting){
      const im=x.target;watch.unobserve(im);
      Promise.resolve(res?.(im.dataset.r)).catch(()=>null).then(b=>{
        if(!b||seq!==vSeq){im.remove();return}
        const u=URL.createObjectURL(b);im.onload=()=>URL.revokeObjectURL(u);im.onerror=()=>{URL.revokeObjectURL(u);im.remove()};im.src=u
      })
    }
  },{root:vb,rootMargin:'800px 0px'});
  imgs.forEach(im=>watch.observe(im))
}
const GRID=200;
/* Tabella a blocchi: un foglio con migliaia di righe non rallenta l'apertura. */
function gridView(rows,note=''){
  const box=document.createElement('div'),scroll=document.createElement('div'),table=document.createElement('table'),body=document.createElement('tbody');
  box.className='rgrid';scroll.className='rtab';table.append(body);scroll.append(table);box.append(scroll);
  const cols=rows.slice(0,2000).reduce((a,r)=>Math.max(a,r.length),0),num=/^[-+(]?\s*(?:[€$£]\s*)?\d[\d.,' ]*\s*(?:%|€|\$|£)?\)?$/;let n=0;
  const more=document.createElement('button');more.type='button';more.className='vunzip';
  const add=()=>{
    let h='';
    for(const r of rows.slice(n,n+GRID)){n++;h+='<tr>'+'<th>'+n+'</th>'+Array.from({length:Math.min(cols,200)},(_,i)=>{const v=String(r[i]??'');return '<td'+(num.test(v)?' class="n"':'')+'>'+esc(v.length>2000?v.slice(0,2000)+'…':v)+'</td>'}).join('')+'</tr>'}
    body.insertAdjacentHTML('beforeend',h);
    if(n<rows.length)more.textContent='Mostra altre righe ('+(rows.length-n).toLocaleString('it')+')';else more.remove()
  };
  if(!rows.length){scroll.innerHTML='<p>Foglio vuoto</p>';return box}
  if(rows.length>GRID)box.append(more);
  add();more.addEventListener('click',add);
  if(note){const p=document.createElement('p');p.textContent=note;box.append(p)}
  return box
}
let mdP=null;
const mdLib=()=>mdP??=loadScript(MD_LIB).then(()=>window.ArchivioMd.marked).catch(e=>{mdP=null;throw e});
/* Testo: CSV come tabella e Markdown formattato; il resto così com'è. Senza libreria anche il Markdown resta leggibile. */
async function textView(name,p){
  const e=extLow(name);
  if((e==='csv'||e==='tsv')&&p.text.trim()){
    const rows=DOCS.csv(p.text,p.partial);
    if(rows.some(r=>r.length>1))return gridView(rows,p.partial?'Il file continua: qui vedi solo la prima parte.':'')
  }
  if(e==='md'||e==='markdown'){
    try{
      const box=document.createElement('div');box.className='rdoc';box.append(DOCS.clean((await withTimeout(mdLib(),8000)).parse(p.text)));return box
    }catch(err){}
  }
  const pre=document.createElement('pre');pre.textContent=p.text;
  if(['txt','md','markdown'].includes(e)||!e)pre.className='prose';
  return pre
}

/* ---------- disegni CAD ---------- */
async function cadBlob(blob,name,alive){
  const file=await blob.arrayBuffer(),svg=await inWorker({js:[CAD_LIB],data:{file,dwg:extLow(name)==='dwg'},move:[file],alive,limit:90,job:`async d=>({out:ArchivioCad.cadSvg(d.file,d.dwg)})`});
  if(svg===null)return null;
  const d=new DOMParser().parseFromString(svg,'image/svg+xml'),root=d.documentElement,NS='http://www.w3.org/2000/svg';
  if(root.localName!=='svg')throw Error('cad');
  const view=document.createElementNS(NS,'svg'),g=document.createElementNS(NS,'g');
  g.setAttribute('transform','scale(1,-1)');for(const n of [...root.childNodes])if(n.nodeType===1)g.append(document.adoptNode(n));
  view.append(g);view.style.cssText='position:fixed;left:-9999px;top:0;width:1000px;height:1000px;visibility:hidden';document.body.append(view);
  let b;
  // L'ingombro misurato comprende anche i testi, che la libreria non conta.
  try{b=view.getBBox();const own=root.getAttribute('viewBox')?.split(' ').map(Number);if(!(b.width>0||b.height>0)&&own?.[2]>0)b={x:own[0],y:-own[1]-own[3],width:own[2],height:own[3]}}finally{view.remove()}
  const side=Math.max(b.width,b.height);if(!(side>0)||!Number.isFinite(side))throw Error('vuoto');
  const pad=side*.03,x=b.x-pad,y=b.y-pad,w=b.width+2*pad,h=b.height+2*pad,k=2400/Math.max(w,h),paper=document.createElementNS(NS,'rect');
  for(const [a,v] of Object.entries({x,y,width:w,height:h,fill:'#fff'}))paper.setAttribute(a,v);
  view.removeAttribute('style');view.prepend(paper);
  view.setAttribute('viewBox',[x,y,w,h].join(' '));view.setAttribute('width',Math.max(1,w*k));view.setAttribute('height',Math.max(1,h*k));
  view.querySelectorAll('[stroke-width]').forEach(n=>n.setAttribute('stroke-width','2'));
  return new Blob([new XMLSerializer().serializeToString(view)],{type:'image/svg+xml'})
}

/* ---------- TAR, GZ, RAR e 7Z ---------- */
const ARC_MAX=300*1048576;
const ARC_JOB=`async({file,only},[wasm],say)=>{
  // Il motore cerca il suo .wasm accanto alla pagina: qui è già in memoria.
  self.fetch=async()=>new Response(wasm,{headers:{'Content-Type':'application/wasm'}});
  const mod=await ArchivioArc.libarchiveWasm({wasmBinary:wasm});
  // Alla creazione fallita la libreria leggerebbe il messaggio da un indirizzo sbagliato.
  mod.error_string=()=>'archivio';
  // Nomi in UTF-8: è la lingua di sistema del motore, che parte in ASCII e non offre un comando per cambiarla. L'indirizzo vale per questa versione.
  mod.module.HEAP32[223432/4]=1;
  const a=new ArchivioArc.ArchiveReader(mod,new Int8Array(file)),list=[],files=[],move=[];
  let n=0,bad=0;
  for(;;){
    const e=a.nextEntryPointer();if(!e)break;
    if(a.getEntryFiletype(e)!=='File'){a.skipData();continue}
    const name=a.getEntryPathname(e)||'File '+(n+1),size=a.getEntrySize(e),locked=!!a.isEntryEncrypted(e);
    if(only&&only.includes(n)){
      say(files.length+bad+1);
      let data=null;try{data=locked?null:size?a.readData(size):new Int8Array()}catch(err){}
      if(data&&data.length===size){files.push({name,data});move.push(data.buffer)}else bad++
    }else a.skipData();
    list.push({name,size,locked,n});if(++n>20000)break
  }
  return {out:{list,files,bad},move}
}`;
const arcRun=async(blob,opt)=>{const file=await blob.arrayBuffer();return inWorker({js:[ARC_LIB[0]],wasm:[ARC_LIB[1]],job:ARC_JOB,move:[file],limit:180,...opt,data:{file,only:opt.only}})};
const isZip=it=>extOf(it.name)==='ZIP';
/* Elenco dei file contenuti, per ogni tipo di archivio. Un .gz può essere un solo file compresso, senza elenco. */
async function arcList(it,blob,alive){
  if(isZip(it))return zipIndex(blob);
  if(blob.size>ARC_MAX)throw Error('grande');
  const r=await arcRun(blob,{alive}).catch(e=>{if(e.message==='rete')throw e;return {list:[]}});if(!r)return null;
  if(!r.list.length&&extLow(it.name)==='gz'){
    const d=new DataView(await blob.slice(0,2).arrayBuffer()),tail=new DataView(await blob.slice(-4).arrayBuffer());
    if(d.getUint16(0)===0x1f8b)return [{name:it.name.replace(/\.gz$/i,'')||'File',size:tail.getUint32(0,true),gz:true}]
  }
  return r.list.length?r.list.sort((a,b)=>byTitle.compare(a.name,b.name)):null
}
/* Null se «step», chiamata a ogni file, restituisce false. */
async function arcRead(it,blob,list,step){
  if(isZip(it))return unzipRead(blob,list,step);
  const named=(data,path)=>{const name=path.split(/[\\/]/).pop();return new File([data],name,{type:UNZIP_TYPE[extLow(name)]||''})};
  if(list[0]?.gz){
    if(step(1)===false)return null;
    const parts=[],reader=blob.stream().pipeThrough(new DecompressionStream('gzip')).getReader();let size=0;
    try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>UNZIP_MAX){reader.cancel().catch(()=>{});throw 0}parts.push(value)}}catch(e){return {files:[],bad:1}}
    return {files:[named(new Blob(parts),list[0].name)],bad:0}
  }
  let live=true;const r=await arcRun(blob,{only:list.map(e=>e.n),alive:()=>live,tick:n=>{if(step(n)===false)live=false}});
  return r&&{files:r.files.map(f=>named(f.data,f.name)),bad:r.bad}
}

/* ---------- video e audio che il browser non riproduce ---------- */
/* Molti MKV, TS e M2TS contengono già video e audio adatti: si cambia solo il contenitore, in pochi secondi e senza perdita.
   Gli altri si ricodificano con FFmpeg, che si scarica al primo uso: è lento, perciò parte solo su richiesta. */
const FF='https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core.';
const FF_LIB=[[FF+'js','sha384-sKfkiFtvUk+vexk+0EUhEh366190/4WpgUAsUvaxEfyg7+E1Zt5Y5hrsU808g8Q9'],[FF+'wasm','sha384-U1VDhkPYrM3wTCT4/vjSpSsKqG/UjljYrYCI4hBSJ02svbCkxuCi6U6u/peg5vpW']];
const REMUX_MAX=600*1048576,FF_MAX=300*1048576;
async function remux(blob,alive,tick){
  const r=await inWorker({js:[AV_LIB],data:blob,alive,tick,limit:300,job:`async(blob,_,say)=>{
    const M=ArchivioMedia,input=new M.Input({formats:[M.MATROSKA,M.WEBM,M.MPEG_TS,M.MP4,M.QTFF],source:new M.BlobSource(blob)});
    const v=await input.getPrimaryVideoTrack(),a=await input.getPrimaryAudioTrack();
    if(!v||!['avc','hevc'].includes(v.codec)||a&&!['aac','mp3','opus','flac','ac3','eac3'].includes(a.codec))throw Error('codec');
    const target=new M.BufferTarget(),output=new M.Output({format:new M.Mp4OutputFormat({fastStart:'in-memory'}),target});
    const c=await M.Conversion.init({input,output,video:t=>t.id===v.id?{}:{discard:true},audio:t=>a&&t.id===a.id?{}:{discard:true}});
    if(!c.isValid||!c.utilizedTracks.includes(v))throw Error('codec');
    c.onProgress=p=>say(p);await c.execute();
    return {out:target.buffer,move:[target.buffer]}
  }`});
  return r&&new Blob([r],{type:'video/mp4'})
}
async function recode(blob,audio,alive,tick){
  const file=new File([blob],'in');
  const r=await inWorker({js:[FF_LIB[0]],wasm:[FF_LIB[1]],data:{file,audio},alive,tick,limit:3600,job:`async({file,audio},[wasmBinary],say)=>{
    const core=await createFFmpegCore({wasmBinary,mainScriptUrlOrBlob:'x#'+btoa(JSON.stringify({wasmURL:'x',workerURL:''}))});
    core.setLogger(()=>{});core.setProgress(p=>say(p.progress));
    core.FS.mkdir('/w');core.FS.mount(core.FS.filesystems.WORKERFS,{files:[file]},'/w');
    const out=audio?'/o.m4a':'/o.mp4';
    core.setTimeout(-1);
    const code=core.exec('-i','/w/'+file.name,...(audio?['-vn','-c:a','aac','-b:a','160k']:['-map','0:v:0','-map','0:a:0?','-c:v','libx264','-preset','ultrafast','-crf','24','-pix_fmt','yuv420p','-vf',"scale='min(1280,iw)':-2",'-c:a','aac','-b:a','128k','-movflags','+faststart']),out);
    if(code!==0)throw Error('ffmpeg');
    const data=core.FS.readFile(out);if(!data.length)throw Error('ffmpeg');
    return {out:data,move:[data.buffer]}
  }`});
  return r&&new Blob([r],{type:audio?'audio/mp4':'video/mp4'})
}
/* Chiamata quando il lettore del browser rinuncia. */
async function mediaRescue(it,blob,seq,audio){
  if(seq!==vSeq||vw._ct)return;
  const alive=()=>seq===vSeq&&!vw._ct,box=document.createElement('div');box.className='docph';box.setAttribute('role','status');
  const say=t=>{box.innerHTML='<b>'+esc(extOf(it.name)||(audio?'AUDIO':'VIDEO'))+'</b><span>'+esc(t)+'</span>'},pct=t=>p=>{if(p>=0&&p<=1)box.querySelector('span').textContent=t+' '+Math.round(p*100)+'%'};
  // Restano solo il messaggio e, per l'audio, lo sfondo del lettore.
  vb.querySelectorAll('audio,video,.mpc').forEach(n=>n.remove());vw.classList.remove('bare');vb.append(box);
  const done=out=>{
    if(!alive())return;
    const now=document.createElement(audio?'audio':'video');if(!audio){now.playsInline=true;now.setAttribute('playsinline','')}
    if(vURL)URL.revokeObjectURL(vURL);vURL=URL.createObjectURL(out);
    vbClear();viewerMedia(now,out);
    setOut('Salva la copia '+(audio?'M4A':'MP4'),new File([out],it.name.replace(/\.[^.]*$/,'')+(audio?'.m4a':'.mp4'),{type:out.type}));
    toast('Per non ripetere la conversione: menu … → Salva la copia '+(audio?'M4A':'MP4'),null,5000);
    if(!audio&&!thumbs.has(it.id)&&!it.trashedAt)videoFrame(out).then(v=>{const k=document.createElement('canvas'),z=360/Math.max(v.videoWidth,v.videoHeight);k.width=v.videoWidth*z;k.height=v.videoHeight*z;k.getContext('2d').drawImage(v,0,0,k.width,k.height);dropVis(v);return keepThumb(it.id,k)}).catch(()=>{})
  };
  if(!audio&&blob.size<=REMUX_MAX){
    say('Preparo il video…');
    try{const out=await remux(blob,alive,pct('Preparo il video…'));if(!out)return;done(out);return}
    catch(e){if(!alive())return;if(e.message==='rete'){say(WHY.rete);return}}
  }
  if(blob.size>FF_MAX){say('Il browser non riproduce questo formato e il file è troppo grande per convertirlo qui. Tocca Condividi per aprirlo con un\'altra app.');return}
  say('Il browser non riproduce questo formato. Si può convertire qui, ma può richiedere diversi minuti: tieni aperta l\'app. La prima volta scarica circa 32 MB. L\'originale non cambia.');
  const go=document.createElement('button');go.type='button';go.className='vunzip';go.textContent='Converti';box.append(go);
  go.addEventListener('click',async()=>{
    say('Converto…');let lock=null;
    try{
      lock=await navigator.wakeLock?.request('screen').catch(()=>null);
      const out=await recode(blob,audio,alive,pct('Converto…'));if(out)done(out)
    }catch(e){if(e.message!=='rete')logErr('conversione',e);if(alive())say(e.message==='rete'?WHY.rete:'Conversione non riuscita. Tocca Condividi per aprirlo con un\'altra app.')}
    finally{lock?.release().catch(()=>{})}
  })
}

/* ---------- documenti, fogli, disegni e firme ---------- */
const canSaveAll=it=>!!it&&!it.note&&!it.trashedAt;
async function showRich(it,blob,seq,name=it.name,depth=0){
  const box=document.createElement('div'),alive=()=>seq===vSeq&&box.isConnected&&!vw._ct,how=richOf(name);
  box.className='vdoc';vb.className='vbody doc';box.innerHTML='<div class="docph"><b>'+esc(extOf(name))+'</b>Apro…</div>';vb.append(box);
  const fill=(...nodes)=>{if(!alive())return false;box.replaceChildren(...nodes);return true};
  try{
    if(how==='sign'){
      if(depth>3)throw Error('p7m');
      const f=await DOCS.unsigned(blob,name);if(!alive())return;
      if(!depth)$('#vInfo').textContent+=' · Firma presente, non verificata';
      setOut('Salva il documento senza firma',f);box.remove();await showFile(it,f,seq,depth+1);return
    }
    if(how==='look'){
      const f=await DOCS.look(blob,name);if(!alive())return;
      $('#vInfo').textContent+=' · Solo anteprima';box.remove();await showFile(it,f,seq,depth+1);return
    }
    if(how==='draw'){
      const out=await cadBlob(blob,name,alive);if(!out||!alive())return;
      const url=URL.createObjectURL(out),im=new Image();im.alt=it.name;im.draggable=false;im.src=url;
      try{await im.decode()}catch(e){if(!im.naturalWidth){URL.revokeObjectURL(url);throw e}}
      if(!alive()){URL.revokeObjectURL(url);return}
      if(vURL)URL.revokeObjectURL(vURL);vURL=url;box.remove();vb.className='vbody pic';vb.append(im);
      if(!thumbs.has(it.id)&&!it.trashedAt)keepThumb(it.id,fitCanvas(im,360));return
    }
    if(how==='sheet'){
      const list=await DOCS.sheets(blob,alive);if(!list||!alive())return;
      const holder=document.createElement('div'),tabs=document.createElement('div');holder.className='rsheet';tabs.className='vtabs';
      const open=n=>{const s=list[n];[...tabs.children].forEach((b,i)=>b.setAttribute('aria-pressed',i===n));holder.querySelector('.rgrid')?.remove();holder.append(gridView(s.rows,s.partial?'Il foglio continua: qui vedi solo la prima parte.':''))};
      list.forEach((s,n)=>{const b=document.createElement('button');b.type='button';b.textContent=s.name;b.addEventListener('click',()=>{open(n);vb.scrollTop=0});tabs.append(b)});
      if(list.length>1)holder.append(tabs);
      if(list.length)open(0);else throw Error('xlsx');
      fill(holder);vRestore();return
    }
    const d=await DOCS.read(name,blob);if(!alive())return;
    const page=document.createElement('div');page.className='rdoc';
    if(d.files?.length){
      const part=document.createElement('div');part.className='vzip';
      part.innerHTML='<p>'+(d.files.length===1?'1 allegato':d.files.length+' allegati')+'</p>'+d.files.map(f=>'<div><span>'+esc(f.name)+'</span><small>'+storageSize(f.size)+'</small></div>').join('');
      if(canSaveAll(it)){const b=document.createElement('button');b.type='button';b.className='vunzip';b.textContent='Salva gli allegati in una cartella';b.addEventListener('click',()=>saveInFolder(it,d.files));part.append(b)}
      page.append(part)
    }
    page.append(DOCS.clean(d.html));
    if(!page.textContent.trim()&&!page.querySelector('img'))throw Error('vuoto');
    if(d.partial)$('#vInfo').textContent+=' · Anteprima parziale';
    if(fill(page)){richImages(page,d.res,seq);vRestore()}
  }catch(e){
    if(!alive())return;
    // Un'estensione può indicare tutt'altro: .key è anche una chiave di testo.
    if(!WHY[e?.message]||e.message==='anteprima'){
      const head=new Uint8Array(await blob.slice(0,4096).arrayBuffer());
      if(head.length&&!head.some(b=>b<9)&&!(head[0]===80&&head[1]===75)&&head[0]!==0xd0){const p=await textPreview(blob,300000).catch(()=>null);if(p&&alive()){const v=document.createElement('pre');v.textContent=p.text;fill(v);return}}
    }
    if(alive())richFail(box,name,e)
  }
}
/* Un file contenuto in un altro si mostra come se fosse stato aperto da solo. */
async function showFile(it,f,seq,depth){
  const k=kindOf(f),url=()=>{if(vURL)URL.revokeObjectURL(vURL);return vURL=URL.createObjectURL(f)};
  if(richOf(f.name)&&richOf(f.name)!=='arc')return showRich(it,f,seq,f.name,depth);
  if(k==='pdf'){vb.className='vbody doc';const d=document.createElement('div');d.className='vdoc';vb.append(d);url();return showPdf(f,d,seq,null)}
  if(k==='image'){vb.className='vbody pic';const im=new Image();im.alt=f.name;im.draggable=false;im.src=url();vb.append(im);return}
  const box=document.createElement('div');box.className='vdoc';vb.className='vbody doc';vb.append(box);
  if(k==='text'){const v=await textView(f.name,await textPreview(f,300000));if(seq===vSeq)box.append(v);return}
  richFail(box,f.name)
}
/* Allegati di un'email in una nuova cartella con il nome del file. */
async function saveInFolder(it,files){
  const f=unzipFolder(it);if(!f)return;
  viewerReturn=null;teardownViewer();if(!$('#search').hidden)closeSearch(true);
  ARCH=TRASH=false;goView('f:'+f.id);fAuto();await addFiles(files)
}
/* Miniatura e testo dei formati letti dall'app, all'importazione e in background. */
async function richThumb(name,blob){
  if(richOf(name)==='draw')return blob.size<20*1048576?cadBlob(blob,name):null;
  return DOCS.thumb(name,blob)
}
const richIndex=async(it,blob)=>{
  try{const p=await withTimeout(DOCS.index(it.name,blob),30000);return {text:p.text,textPartial:p.partial,docIndex:'done'}}
  catch(e){return e?.message==='rete'?{docIndex:'pending'}:{text:'',docIndex:'none'}}
};
