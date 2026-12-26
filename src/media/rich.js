/* ---------- visore dei formati letti dall'app ---------- */
const CAD_LIB='./vendor/acad-3.10.0.js',ARC_LIB=['./vendor/libarchive-1.2.0.js','./vendor/libarchive-1.2.0.wasm'],MD_LIB='./vendor/marked-18.4.4.js',AV_LIB='./vendor/mediabunny-1.66.8.js';
/* Contenuto che si può aggiungere all'archivio dal menu «…»: il documento dentro una firma, un video convertito. */
let vOut=null;
function setOut(label,file){vOut=file?{label,file}:null}
$('#vSaveIn').addEventListener('click',async()=>{const o=vOut;vMenuClose();if(!o)return;
  const r=await addFiles([o.file],null,{id:items.get(vId)?.folderId,label:''}).catch(()=>null);
  if(r?.ok||r?.skipped){if(vOut===o)vOut=null;toast(r.ok?'Aggiunto: '+o.file.name:'Già presente nell\'archivio: '+o.file.name)}
  else toast(r?.err||'Non riesco a salvare: controlla lo spazio disponibile e riprova.',null,6000)
});

const WHY={
  password:'Il file è protetto da password.',drm:'Il libro è protetto da DRM: si apre solo con l\'app del negozio.',grande:'Il file è troppo grande per essere aperto qui.',
  rete:'La prima volta serve la connessione per scaricare il lettore: riprova quando sei online.',tempo:'Il file è troppo complesso da aprire qui.',
  staccata:'Questa firma non contiene il documento, che è in un file separato.',anteprima:'Questo file non contiene un\'anteprima.',
  blender:'Questo file Blender è stato salvato senza anteprima. Per vedere il modello, da Blender esportalo in GLB.'
};
function richFail(box,name,e){
  vb.className='vbody vid';
  box.className='docph';box.innerHTML='<b>'+esc(extOf(name)||'FILE')+'</b>'+(WHY[e?.message]||'Anteprima non disponibile.')+'<br>Tocca Condividi per aprirlo con un\'altra app.'
}
// Una foto che il browser non sa leggere mostra l'avviso degli altri formati, non il simbolo dell'immagine rotta.
function picFail(im,name){if(im.parentNode!==vb)return;zReset();const box=document.createElement('div');im.replaceWith(box);richFail(box,name)}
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
const GRID=200,GRIDCOLS=200;
/* Solo una tabella più larga dello schermo tiene per sé il gesto orizzontale: sulle altre lo swipe cambia file. */
const wideTab=new ResizeObserver(list=>{for(const {target:t} of list){const box=t.closest('.rtab');box?.classList.toggle('wide',box.scrollWidth>box.clientWidth+2)}});
const watchWide=root=>root.querySelectorAll('.rtab,.rtab>table').forEach(e=>wideTab.observe(e));
/* Tabella a blocchi: un foglio con migliaia di righe non rallenta l'apertura. */
function gridView(rows,note=''){
  const box=document.createElement('div'),scroll=document.createElement('div'),table=document.createElement('table'),body=document.createElement('tbody');
  box.className='rgrid';scroll.className='rtab';table.append(body);scroll.append(table);box.append(scroll);watchWide(box);
  const cols=rows.reduce((a,r)=>Math.max(a,r.length),0),num=/^[-+(]?\s*(?:[€$£]\s*)?\d[\d.,' ]*\s*(?:%|€|\$|£)?\)?$/;let n=0;
  const more=document.createElement('button');more.type='button';more.className='vunzip';
  const add=()=>{
    let h='';
    for(const r of rows.slice(n,n+GRID)){n++;h+='<tr>'+'<th>'+n+'</th>'+Array.from({length:Math.min(cols,GRIDCOLS)},(_,i)=>{const v=String(r[i]??'');return '<td'+(v.length<40&&num.test(v)?' class="n"':'')+'>'+esc(v.length>2000?v.slice(0,2000)+'…':v)+'</td>'}).join('')+'</tr>'}
    body.insertAdjacentHTML('beforeend',h);
    if(n<rows.length)more.textContent='Mostra altre righe ('+(rows.length-n).toLocaleString(LC)+')';else more.remove()
  };
  if(cols>GRIDCOLS)note=(note?note+' ':'')+'Le colonne sono '+cols+': qui vedi le prime '+GRIDCOLS+'.';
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
  const pre=document.createElement('pre');pre.textContent=p.text;
  if(e==='md'||e==='markdown'){
    const build=marked=>{const box=document.createElement('div');box.className='rdoc';box.append(DOCS.clean(marked.parse(p.text)));watchWide(box);return box};
    // La prima volta il testo si legge subito e si formatta appena la libreria è arrivata.
    if(window.ArchivioMd)try{return build(ArchivioMd.marked)}catch(err){}
    else mdLib().then(m=>{if(!pre.isConnected)return;const at=vb.scrollTop/(vb.scrollHeight-vb.clientHeight||1);pre.replaceWith(build(m));if(vb.classList.contains('zm'))return;if(at>.01)vb.scrollTop=at*(vb.scrollHeight-vb.clientHeight);else vRestore()}).catch(()=>{})
  }
  if(['txt','md','markdown'].includes(e)||!e)pre.className='prose';
  return pre
}

/* ---------- disegni CAD ---------- */
const CAD_MAX=30*1048576;
async function cadBlob(blob,name,alive){
  if(blob.size>CAD_MAX)throw Error('grande');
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
/* Il motore non confronta il controllo d'integrità dei RAR e non segnala i volumi mancanti: li legge questa funzione dalle
   intestazioni. Le voci sono nello stesso ordine; crc è null se il file ne usa un altro o continua altrove. */
const rarFacts=`(file)=>{
  const u=new Uint8Array(file),d=new DataView(file),list=[];let cut=false,p;
  if(d.byteLength<20||d.getUint32(0)!==0x52617221)return null;
  if(u[6]===0){
    for(p=7;p+7<=u.length;){
      const type=u[p+2],flags=d.getUint16(p+3,true),size=d.getUint16(p+5,true);if(size<7)break;
      if(type===0x73&&flags&128)return null;
      if(type===0x7b){if(flags&1)cut=true;return {list,cut}}
      let data=flags&0x8000||type===0x74?p+11<=u.length?d.getUint32(p+7,true):0:0;
      if(type===0x74&&p+32<=u.length){
        if(flags&0x100&&p+36<=u.length)data+=d.getUint32(p+32,true)*2**32;
        if(flags&3)cut=true;
        if(!(flags&1))list.push(flags&2?null:d.getUint32(p+16,true))
      }
      p+=size+data
    }
    // Il blocco finale è facoltativo: senza, i dati non devono comunque superare la fine del file.
    return {list,cut:cut||p>u.length||p<u.length&&p+7>u.length}
  }
  const num=()=>{let v=0,k=1;for(;;){const b=u[p++];if(b===undefined)throw 0;v+=(b&127)*k;if(b<128)return v;k*=128}};
  try{
    for(p=8;p<u.length;){
      p+=4;const size=num(),end=p+size,type=num(),flags=num();if(type===4)return null;
      if(flags&1)num();const data=flags&2?num():0;
      if(type===5){if(num()&1)cut=true;return {list,cut}}
      if(type===2){
        if(flags&24)cut=true;
        const kind=num();num();num();if(kind&2)p+=4;
        if(!(flags&8))list.push(kind&4&&!(flags&16)?d.getUint32(p,true):null)
      }
      p=end+data
    }
  }catch(e){}
  return {list,cut:true}
}`;
/* Nomi dei TAR scritti senza UTF-8, che il motore restituisce vuoti; e la fine, che deve essere un blocco di zeri. */
const tarFacts=`(file)=>{
  const u=new Uint8Array(file);if(u.length<512||String.fromCharCode(...u.subarray(257,262))!=='ustar')return null;
  const text=(at,n)=>{let e=at;while(e<at+n&&u[e])e++;return new TextDecoder('windows-1252').decode(u.subarray(at,e))},names=[];
  for(let p=0;p+512<=u.length&&u[p];){
    const type=String.fromCharCode(u[p+156]),size=u[p+124]&128?NaN:parseInt(text(p+124,12),8)||0;if(!(size>=0))break;
    if(!'xgLK'.includes(type)){const pre=u[p+263]===48?text(p+345,155):'';names.push((pre?pre+'/':'')+text(p,100))}
    p+=512+Math.ceil(size/512)*512
  }
  return {names,cut:u.subarray(u.length-512).some(b=>b)}
}`;
const ARC_JOB=`async({file,only,damaged},[wasm],say)=>{
  // Il motore cerca il suo .wasm accanto alla pagina: qui è già in memoria.
  self.fetch=async()=>new Response(wasm,{headers:{'Content-Type':'application/wasm'}});
  const mod=await ArchivioArc.libarchiveWasm({wasmBinary:wasm}),reason=mod.error_string;
  // Alla creazione fallita la libreria leggerebbe il messaggio da un indirizzo sbagliato.
  mod.error_string=()=>'archivio';
  // Nomi in UTF-8: è la lingua di sistema del motore, che parte in ASCII e non offre un comando per cambiarla. L'indirizzo vale per questa versione.
  mod.module.HEAP32[223432/4]=1;
  const rar=(${rarFacts})(file),tar=(${tarFacts})(file);
  const table=new Int32Array(256).map((_,n)=>{for(let k=0;k<8;k++)n=n&1?n>>>1^0xedb88320:n>>>1;return n}),sum=b=>{let c=-1;for(let i=0;i<b.length;i++)c=table[(c^b[i])&255]^c>>>8;return (c^-1)>>>0};
  const a=new ArchivioArc.ArchiveReader(mod,new Int8Array(file)),list=[],files=[],move=[],sizes=new Map(),done=new Map();
  let n=0,bad=0,all=0,partial=!!(damaged||rar&&rar.cut||tar&&tar.cut);
  const skip=()=>{try{a.skipData()}catch(e){partial=true}},keep=(name,data)=>{files.push({name,data});move.push(data.buffer)};
  for(;all<60000;all++){
    const e=a.nextEntryPointer();if(!e)break;
    const type=a.getEntryFiletype(e),path=a.getEntryPathname(e)||tar&&tar.names[all]||'',link=type==='File'?'':a.getHardlinkTarget(e)||'';
    if(type!=='File'&&!link){skip();continue}
    const name=path||'File '+(n+1),size=link?sizes.get(link):a.getEntrySize(e),locked=!!a.isEntryEncrypted(e);
    // Un collegamento a un file che non c'è: qualcosa manca.
    if(link&&size===undefined){partial=true;skip();continue}
    if(only&&only.includes(n)){
      say(files.length+bad+1);
      let data=null;try{data=link?done.get(link)&&done.get(link).slice():locked?null:size?a.readData(size):new Int8Array()}catch(err){}
      const crc=rar&&rar.list[all];
      if(data&&data.length===size&&(crc==null||sum(new Uint8Array(data.buffer,data.byteOffset,data.length))===crc)){done.set(path,data);keep(name,data)}else bad++
    }
    if(!link)only&&only.includes(n)||skip();
    sizes.set(path,size);list.push({name,size,locked,n});if(++n>20000)break
  }
  // Se la lettura si è fermata per un errore l'elenco non è completo.
  if(n<=20000&&(reason(a.archive)||rar&&rar.list.length>all))partial=true;
  return {out:{list,files,bad,partial},move}
}`;
/* Decomprime un GZIP: il browser ne controlla l'integrità, ma considera errori più parti di seguito e il riempimento di zeri in fondo.
   In quel caso si cerca dove finisce la parte e la si decomprime da sola. Null oltre il limite. */
async function gunzip(blob,max){
  const parts=[];let at=0,total=0,u=null;
  const one=async b=>{
    const own=[],reader=b.stream().pipeThrough(new DecompressionStream('gzip')).getReader();let size=0;
    try{for(;;){
      const {done,value}=await reader.read();if(done)break;
      size+=value.length;if(total+size>max){reader.cancel().catch(()=>{});return {big:true}}own.push(value)
    }}catch(e){return null}
    return {own,size}
  };
  for(;;){
    let end=blob.size,r=await one(blob.slice(at));
    if(!r){
      u??=new Uint8Array(await blob.arrayBuffer());
      const ends=[];let last=u.length;while(last>at&&!u[last-1])last--;
      for(let i=at+18;i+4<last&&ends.length<20;i++)if(u[i]===31&&u[i+1]===139&&u[i+2]===8&&u[i+3]<32)ends.push(i);
      // La chiusura stessa può terminare con degli zeri.
      for(let i=last;i<=last+8&&i<u.length;i++)ends.push(i);
      for(end of ends)if((r=await one(blob.slice(at,end))))break;
      if(!r)return {ok:false}
    }
    if(r.big)return null;
    parts.push(...r.own);total+=r.size;at=end;
    if(at>=blob.size||u&&!u.subarray(at).some(b=>b))return {blob:new Blob(parts),ok:true}
  }
}
const isGz=async b=>{const u=new Uint8Array(await b.slice(0,2).arrayBuffer());return u[0]===31&&u[1]===139};
const isTar=async b=>new TextDecoder('latin1').decode(await b.slice(257,262).arrayBuffer())==='ustar';
/* Il TAR dentro un TGZ si decomprime prima: il motore non ne controlla l'integrità. Se è danneggiato il motore recupera più dati del browser. */
async function arcRun(blob,opt){
  let src=blob,damaged=false;
  if(await isGz(blob)&&typeof DecompressionStream==='function'){const z=await gunzip(blob,UNZIP_MAX+32*1048576);if(z&&!z.ok)damaged=true;else if(z&&await isTar(z.blob))src=z.blob}
  if(opt.alive&&!opt.alive())return null;
  const file=await src.arrayBuffer();
  return inWorker({js:[ARC_LIB[0]],wasm:[ARC_LIB[1]],job:ARC_JOB,move:[file],limit:180,...opt,data:{file,only:opt.only,damaged}})
}
const isZip=it=>extOf(it.name)==='ZIP';
/* Elenco dei file contenuti, per ogni tipo di archivio; partial se l'archivio è incompleto. Un .gz può essere un solo file compresso, senza elenco. */
async function arcList(it,blob,alive){
  if(isZip(it))return zipIndex(blob);
  if(blob.size>ARC_MAX)throw Error('grande');
  const r=await arcRun(blob,{alive}).catch(e=>{if(WHY[e.message])throw e;return {list:[]}});if(!r)return null;
  if(!r.list.length&&extLow(it.name)==='gz'&&await isGz(blob)){
    const tail=new DataView(await blob.slice(-4).arrayBuffer());
    return [{name:it.name.replace(/\.gz$/i,'')||'File',size:tail.getUint32(0,true),gz:true}]
  }
  if(!r.list.length)return null;
  const list=r.list.sort((a,b)=>byTitle.compare(a.name,b.name));list.partial=r.partial;return list
}
/* Null se «step», chiamata a ogni file, restituisce false. */
async function arcRead(it,blob,list,step){
  if(isZip(it))return unzipRead(blob,list,step);
  const named=(data,path)=>{const name=path.split(/[\\/]/).pop();return new File([data],name,{type:UNZIP_TYPE[extLow(name)]||''})};
  if(list[0]?.gz){
    if(step(1)===false)return null;
    const z=await gunzip(blob,UNZIP_MAX);if(!z)throw Error('grande');
    return z.ok?{files:[named(z.blob,list[0].name)],bad:0}:{files:[],bad:1}
  }
  let live=true;const r=await arcRun(blob,{only:list.map(e=>e.n),alive:()=>live,tick:n=>{if(step(n)===false)live=false}});
  return r&&{files:r.files.map(f=>named(f.data,f.name)),bad:r.bad,partial:r.partial}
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
    const code=core.exec('-i','/w/'+file.name,...(audio?['-vn','-c:a','aac','-b:a','160k']:['-map','0:v:0','-map','0:a:0?','-c:v','libx264','-preset','ultrafast','-crf','24','-pix_fmt','yuv420p','-vf',"scale='trunc(min(1280,iw)/2)*2':-2",'-c:a','aac','-b:a','128k','-movflags','+faststart']),out);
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
  const say=t=>{if(!box.isConnected)show();box.innerHTML='<b>'+esc(extOf(it.name)||(audio?'AUDIO':'VIDEO'))+'</b><span>'+esc(t)+'</span>'},pct=t=>p=>{if(p>=0&&p<=1)box.querySelector('span').textContent=t+' '+Math.round(p*100)+'%'};
  // Restano solo il messaggio e, per l'audio, lo sfondo del lettore.
  const show=()=>{vb.querySelectorAll('audio,video,.mpc,.mp-still').forEach(n=>n.remove());vw.classList.remove('bare');vb.append(box)};
  show();
  // «next» parte se anche il risultato non si riproduce.
  const done=(out,next)=>{
    if(!alive())return;
    const now=document.createElement(audio?'audio':'video');if(!audio){now.playsInline=true;now.setAttribute('playsinline','')}
    if(vURL)URL.revokeObjectURL(vURL);vURL=URL.createObjectURL(out);
    // La copia si propone solo quando si vede; se il browser non lo comunica prima dell'avvio, dopo qualche secondo senza errori.
    let told=false;
    const offerCopy=()=>{
      if(told||!alive()||!now.isConnected||now.error)return;told=true;
      setOut('Salva la copia '+(audio?'M4A':'MP4'),new File([out],it.name.replace(/\.[^.]*$/,'')+(audio?'.m4a':'.mp4'),{type:out.type}));
      toast('Per non ripetere la conversione: menu … → Salva la copia '+(audio?'M4A':'MP4'),null,5000)
    };
    now.addEventListener('loadeddata',offerCopy,{once:true});setTimeout(offerCopy,4000);
    vbClear();viewerMedia(now,out,next?()=>{if(alive())next()}:null);
    if(!audio&&!thumbs.has(it.id)&&!it.trashedAt)videoFrame(out).then(v=>{const k=document.createElement('canvas'),z=360/Math.max(v.videoWidth,v.videoHeight);k.width=v.videoWidth*z;k.height=v.videoHeight*z;k.getContext('2d').drawImage(v,0,0,k.width,k.height);dropVis(v);return keepThumb(it.id,k)}).catch(()=>{})
  };
  if(!audio&&blob.size<=REMUX_MAX){
    say('Preparo il video…');
    try{const out=await remux(blob,alive,pct('Preparo il video…'));if(!out)return;done(out,offer);return}
    catch(e){if(!alive())return;if(e.message==='rete'){say(WHY.rete);return}}
  }
  offer();
  function offer(){
    if(blob.size>FF_MAX){say('Il browser non riproduce questo formato e il file è troppo grande per convertirlo qui. Tocca Condividi per aprirlo con un\'altra app.');return}
    say('Il browser non riproduce questo formato. Si può convertire qui, ma può richiedere diversi minuti: tieni aperta l\'app. La prima volta scarica circa 32 MB. L\'originale non cambia.');
    const go=document.createElement('button');go.type='button';go.className='vunzip';go.textContent='Converti';box.append(go);
    go.addEventListener('click',async()=>{
      say('Converto…');let lock=null;
      try{
        lock=await navigator.wakeLock?.request('screen').catch(()=>null);
        const out=await recode(blob,audio,alive,pct('Converto…'));if(out)done(out)
      }catch(e){if(alive())say(e.message==='rete'?WHY.rete:'Conversione non riuscita. Tocca Condividi per aprirlo con un\'altra app.')}
      finally{lock?.release().catch(()=>{})}
    })
  }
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
      $('#vInfo').textContent+=(extLow(name)==='blend'?' · Solo anteprima (3D: usa GLB)':' · Solo anteprima');box.remove();await showFile(it,f,seq,depth+1);return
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
    if(fill(page)){watchWide(page);richImages(page,d.res,seq);vRestore()}
  }catch(e){
    if(!alive())return;
    // Un'estensione può indicare tutt'altro: .key è anche una chiave di testo.
    if(!WHY[e?.message]||e.message==='anteprima'){
      const head=new Uint8Array(await blob.slice(0,4096).arrayBuffer().catch(()=>new ArrayBuffer(0)));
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
  if(k==='image'){vb.className='vbody pic';const im=new Image();im.alt=f.name;im.draggable=false;im.onerror=()=>picFail(im,f.name);im.src=url();vb.append(im);return}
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
async function richThumb(name,blob,alive){
  if(richOf(name)==='draw')return blob.size<5*1048576?cadBlob(blob,name,alive):null;
  return DOCS.thumb(name,blob)
}
// Oltre il tempo concesso si ferma anche il motore, o resterebbe acceso accanto a quello del file dopo.
async function richWithin(work){let live=true;try{return await withTimeout(work(()=>live),30000)}finally{live=false}}
const richIndex=async(it,blob)=>{
  try{const p=await richWithin(alive=>DOCS.index(it.name,blob,undefined,0,alive));return {text:p.text,textPartial:p.partial,docIndex:'done'}}
  catch(e){
    const why=String(e?.message||e);
    // Solo un difetto del file è definitivo: rete, versione di iOS, tempo e memoria possono cambiare.
    if(why==='rete'||typeof DecompressionStream!=='function')return {docIndex:'pending'};
    if(/^(timeout|tempo|worker)$|memory|allocat/i.test(why))return {docIndex:'try1'};
    return {text:'',docIndex:'none'}
  }
};
