/* ---------- lavoro pesante fuori dalla pagina ---------- */
/* Esegue «job» in un worker con le librerie indicate, già nella copia locale o scaricate al primo uso (sw.js, ON_DEMAND).
   Chiudendo il file il worker si ferma e la memoria torna libera. Null se nel frattempo il file è stato chiuso.
   job riceve i dati, i file .wasm e una funzione per comunicare l'avanzamento. */
async function inWorker({js=[],wasm=[],job,data,move=[],alive=()=>true,tick,limit=300}){
  const load=async(u,how)=>{
    // Le librerie esterne hanno anche l'impronta: un file diverso da quello provato non si esegue.
    const [url,integrity]=[u].flat();
    try{const r=await fetch(url,integrity?{integrity}:{});if(!r.ok)throw 0;return await r[how]()}catch(e){throw Error('rete')}
  };
  const [code,bins]=await Promise.all([Promise.all(js.map(u=>load(u,'text'))),Promise.all(wasm.map(u=>load(u,'arrayBuffer')))]);
  if(!alive())return null;
  const url=URL.createObjectURL(new Blob([...code.flatMap(c=>[c,'\n;\n']),'const EN='+EN+',LC="'+LC+'",job='+job+';onmessage=async e=>{try{const r=await job(e.data.data,e.data.bins,t=>postMessage({tick:t}));postMessage({done:r.out},r.move||[])}catch(err){postMessage({error:String(err&&err.message||err)})}}'],{type:'text/javascript'}));
  let worker,timer;
  try{
    worker=new Worker(url);
    return await new Promise((ok,no)=>{
      let n=0;
      // Si contano gli scatti, non l'orologio: il tempo passato in background non vale.
      timer=setInterval(()=>{if(!alive())ok(null);else if(++n>limit*4)no(Error('tempo'))},250);
      worker.onmessage=e=>{const m=e.data;if('tick'in m)tick?.(m.tick);else if('error'in m)no(Error(m.error));else ok(m.done)};
      worker.onerror=e=>{e.preventDefault();no(Error('worker'))};
      worker.postMessage({data,bins},[...move,...bins])
    })
  }finally{clearInterval(timer);worker?.terminate();URL.revokeObjectURL(url)}
}
/* ---------- foto RAW ---------- */
/* Ogni fotocamera salva nel RAW anche un JPEG già sviluppato, spesso a piena risoluzione: mostrarlo è immediato e non pesa
   sulla memoria. L'app lo cerca nella struttura del file (TIFF, RAF, CR3) e, se è piccolo o manca, in tutto il file.
   Solo quando non basta si sviluppano i dati del sensore con LibRaw. */
const RAWS=(()=>{
  const PAGE=65536,GOOD=1200,LIBRAW=['./vendor/libraw-1.6.0.js','./vendor/libraw-1.6.0.wasm'];
  const SIZE=[0,1,1,2,4,8,1,1,2,4,8,4,8,4];
  function reader(blob){
    const pages=new Map();
    return async(at,len)=>{
      if(!(at>=0)||at+len>blob.size)throw Error('raw');
      const n=Math.floor(at/PAGE);
      if(at+len>(n+1)*PAGE)return new DataView(await blob.slice(at,at+len).arrayBuffer());
      let p=pages.get(n);if(!p){p=await blob.slice(n*PAGE,(n+1)*PAGE).arrayBuffer();if(pages.size>40)pages.clear();pages.set(n,p)}
      return new DataView(p,at-n*PAGE,len)
    }
  }
  /* Legge le tabelle TIFF che iniziano a base; le voci restano in ordine di lettura. */
  async function tiff(read,base){
    const head=await read(base,8),little=head.getUint16(0)===0x4949;
    if(!little&&head.getUint16(0)!==0x4d4d)throw Error('raw');
    const dirs=[],seen=new Set(),queue=[head.getUint32(4,little)];
    while(queue.length&&dirs.length<40){
      const at=queue.shift();if(!at||seen.has(at))continue;seen.add(at);
      try{
        const count=(await read(base+at,2)).getUint16(0,little);if(!count||count>1000)continue;
        const d=await read(base+at+2,count*12),dir=new Map();
        for(let i=0;i<count;i++){
          const p=i*12,tag=d.getUint16(p,little),type=d.getUint16(p+2,little),n=d.getUint32(p+4,little),size=(SIZE[type]||0)*n;
          if(!size||size>65536)continue;
          let v=d,o=p+8;
          if(size>4)try{v=await read(base+d.getUint32(p+8,little),size);o=0}catch(e){continue}
          if(type===2){let s='';for(let k=0;k<n&&v.getUint8(o+k);k++)s+=String.fromCharCode(v.getUint8(o+k));dir.set(tag,s.trim());continue}
          const a=[];
          for(let k=0;k<n&&k<4096;k++){const q=o+k*SIZE[type];a.push(type===3||type===8?v.getUint16(q,little):type===4||type===9||type===13?v.getUint32(q,little):type===5||type===10?v.getUint32(q,little)/v.getUint32(q+4,little):v.getUint8(q))}
          dir.set(tag,a)
        }
        dirs.push(dir);
        for(const t of [0x14a,0x8769])if(Array.isArray(dir.get(t)))queue.push(...dir.get(t).slice(0,10));
        const next=base+at+2+count*12;if(next+4<=read.size)queue.push((await read(next,4)).getUint32(0,little))
      }catch(e){}
    }
    return dirs
  }
  const open=blob=>Object.assign(reader(blob),{size:blob.size});
  /* Intestazione di un JPEG. Null se non lo è o se è quello senza perdita dei dati del sensore, che i browser non leggono. */
  async function jpeg(read,at){
    try{
      if((await read(at,3)).getUint16(0)!==0xffd8)return null;
      let p=at+2,out=null,exif=0;
      for(let n=0;n<200;n++){
        const d=await read(p,4),m=d.getUint16(0);
        if(m===0xffff){p++;continue}
        if(m<0xffc0||m===0xffd8||m===0xffd9)return null;
        const len=d.getUint16(2);if(len<2)return null;
        if(m===0xffe1&&!exif&&len>16&&(await read(p+4,4)).getUint32(0)===0x45786966)exif=p+10;
        if(m>=0xffc0&&m<=0xffcf&&![0xffc4,0xffc8,0xffcc].includes(m)){
          if(m>0xffc2)return null;
          const s=await read(p+4,6);if(s.getUint8(0)!==8)return null;
          out={at,h:s.getUint16(1),w:s.getUint16(3),exif};if(!out.w||!out.h||![1,3].includes(s.getUint8(5)))return null
        }
        if(m===0xffda)return out&&Object.assign(out,{data:p+2+len});
        p+=2+len
      }
    }catch(e){}
    return null
  }
  // Nei dati compressi FF D9 non compare mai: la prima occorrenza chiude l'immagine.
  async function jpegEnd(blob,from){
    const STEP=1048576;
    for(let at=from;at<blob.size;at+=STEP){
      const b=new Uint8Array(await blob.slice(at,at+STEP+1).arrayBuffer());
      for(let i=b.indexOf(255);i>=0&&i<b.length-1;i=b.indexOf(255,i+1))if(b[i+1]===0xd9)return at+i+2
    }
    return blob.size
  }
  async function scan(blob,read){
    const STEP=1048576,found=[];
    for(let at=0;at<Math.min(blob.size,400*STEP);at+=STEP){
      const b=new Uint8Array(await blob.slice(at,at+STEP+3).arrayBuffer());
      for(let i=b.indexOf(255);i>=0&&i<b.length-3;i=b.indexOf(255,i+1)){
        if(b[i+1]!==0xd8||b[i+2]!==255||b[i+3]<0xc0)continue;
        const j=await jpeg(read,at+i);if(j)found.push(j);
        if(found.length>60)return found
      }
    }
    return found
  }
  function facts(dirs){
    const one=t=>{for(const d of dirs)if(d.has(t)){const v=d.get(t);return Array.isArray(v)?v[0]:v}},o={};
    const text=t=>{const v=one(t);return typeof v==='string'&&v?v:''},num=t=>{const v=+one(t);return v>0&&Number.isFinite(v)?v:0};
    if(text(0x10f))o.make=text(0x10f);if(text(0x110))o.model=text(0x110);if(text(0xa434))o.lens=text(0xa434);
    if(num(0x829d))o.f=num(0x829d);if(num(0x829a))o.t=num(0x829a);if(num(0x8827))o.iso=num(0x8827);if(num(0x920a))o.fl=num(0x920a);if(num(0xa405))o.fl35=num(0xa405);
    const d=/^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(text(0x9003)||text(0x132)),at=d&&+new Date(+d[1],d[2]-1,+d[3],+d[4],+d[5],+d[6]);
    return {exif:Object.keys(o).length?o:null,takenAt:at>0?at:null,turn:num(0x112)}
  }
  async function dirsOf(blob,read){
    const head=await read(0,Math.min(16,blob.size)),first=head.getUint32(0),dirs=[],spots=[];
    if(first===0x46554a49){ // FUJIFILM
      const d=await read(84,8);spots.push(d.getUint32(0));
      const j=await jpeg(read,d.getUint32(0));if(j?.exif)dirs.push(...await tiff(read,j.exif))
    }else if(head.getUint32(4)===0x66747970){ // CR3: i dati di scatto stanno in blocchi CMT1 e CMT2
      const b=new Uint8Array(await blob.slice(0,1048576).arrayBuffer());
      for(let i=b.indexOf(67);i>=0&&i<b.length-12;i=b.indexOf(67,i+1))
        if(b[i+1]===77&&b[i+2]===84&&(b[i+3]===49||b[i+3]===50))try{dirs.push(...await tiff(read,i+4))}catch(e){}
    }else if([0x4949,0x4d4d].includes(first>>>16)&&head.getUint32(6)!==0x48454150)dirs.push(...await tiff(read,0));
    else if(first===0x004d524d){ // MRW
      for(let p=8;p<4096;){const d=await read(p,8);if(d.getUint32(0)===0x00545457){dirs.push(...await tiff(read,p+8));break}p+=8+d.getUint32(4)}
    }
    for(const d of dirs){
      const a=d.get(0x201),strip=d.get(0x111),how=d.get(0x103)?.[0],colour=d.get(0x106)?.[0];
      if(Array.isArray(a))spots.push(a[0]);
      if(Array.isArray(strip)&&strip.length===1&&(how===6||how===7||how===34892)&&colour!==32803&&colour!==34892)spots.push(strip[0])
    }
    // Panasonic e Leica: il JPEG è dentro una voce della tabella, troppo grande per leggerla come le altre.
    if(first===0x49495500){
      const at=(await read(4,4)).getUint32(0,true),n=(await read(at,2)).getUint16(0,true);
      for(let i=0;i<n;i++){const d=await read(at+2+i*12,12);if(d.getUint16(0,true)===0x2e){const p=d.getUint32(8,true);spots.push(p);const j=await jpeg(read,p);if(j?.exif)dirs.push(...await tiff(read,j.exif))}}
    }
    return {dirs,spots}
  }
  async function info(blob){const read=open(blob),r=await dirsOf(blob,read).catch(()=>({dirs:[]}));return facts(r.dirs)}
  /* Il JPEG più grande contenuto nel file, orientato come la foto. */
  async function preview(blob){
    const read=open(blob),{dirs,spots}=await dirsOf(blob,read).catch(()=>({dirs:[],spots:[]}));
    const found=[];for(const at of new Set(spots)){const j=await jpeg(read,at);if(j)found.push(j)}
    const area=j=>j.w*j.h,best=()=>found.sort((a,b)=>area(b)-area(a))[0];
    if(!best()||Math.max(best().w,best().h)<1600)found.push(...await scan(blob,read));
    const j=best();if(!j)return null;
    const end=await jpegEnd(blob,j.data);
    let own=0;if(j.exif)try{own=facts(await tiff(read,j.exif)).turn}catch(e){}
    const turn=own?0:facts(dirs).turn,parts=[blob.slice(j.at,end)];
    // La rotazione si scrive nell'intestazione: nessuna copia dell'immagine in memoria.
    if(turn>1&&turn<9)parts.splice(0,1,new Uint8Array([0xff,0xd8,0xff,0xe1,0,34,69,120,105,102,0,0,0x4d,0x4d,0,42,0,0,0,8,0,1,1,0x12,0,3,0,0,0,1,0,turn,0,0,0,0,0,0]),blob.slice(j.at+2,end));
    return {blob:new Blob(parts,{type:'image/jpeg'}),w:j.w,h:j.h}
  }
  /* Sviluppo dei dati del sensore, a metà risoluzione: un quarto della memoria e un'attesa breve. */
  async function develop(blob,alive){
    const file=await blob.arrayBuffer();
    const r=await inWorker({js:[LIBRAW[0]],wasm:[LIBRAW[1]],data:file,move:[file],alive,limit:120,job:`async(file,[wasmBinary])=>{
      // Senza la seconda parte un motore che non parte lascerebbe in attesa fino al limite di tempo.
      const lib=await new Promise((ok,no)=>ArchivioRaw.LibRaw({locateFile:f=>f,instantiateWasm:(env,go)=>{WebAssembly.instantiate(wasmBinary,env).then(r=>go(r.instance)).catch(no);return {}},print(){},printErr(){}}).then(ok,no)),raw=new lib.LibRaw();
      raw.open(new Uint8Array(file),{halfSize:true,useCameraWb:true,outputBps:8});
      const p=raw.imageData();if(!p||!p.data||!p.width)throw Error('raw');
      const data=new Uint8Array(p.data);return {out:{data,w:p.width,h:p.height,n:p.colors||3},move:[data.buffer]}
    }`});
    return r&&pixelBlob(r.data,r.w,r.h,r.n)
  }
  /* quick: solo ciò che è già nel file, senza sviluppare. */
  async function picture(blob,{quick=false,alive}={}){
    const p=await preview(blob).catch(()=>null);
    if(p&&Math.max(p.w,p.h)>=GOOD)return p.blob;
    if(quick)return null;
    if(blob.size<=250*1048576)try{const b=await develop(blob,alive);if(b)return b}catch(e){if(!p)throw e}
    if(p)return p.blob;
    throw Error('raw')
  }
  return {picture,info}
})();
/* ---------- immagini che il browser non disegna: TIFF e PSD ---------- */
// I canvas di iOS arrivano a circa 16 milioni di pixel: oltre si riduce facendo la media.
const PIX_MAX=16e6;
async function pixelBlob(src,w,h,n,turn=1){
  const k=Math.ceil(Math.sqrt(w*h/PIX_MAX)),W=Math.floor(w/k)||1,H=Math.floor(h/k)||1,out=new ImageData(W,H),o=out.data;let clear=false;
  for(let y=0,q=0;y<H;y++)for(let x=0;x<W;x++,q+=4){
    let r=0,g=0,b=0,a=0;
    for(let j=0;j<k;j++)for(let i=0;i<k;i++){const p=((y*k+j)*w+x*k+i)*n;r+=src[p];g+=src[n<3?p:p+1];b+=src[n<3?p:p+2];a+=n===4?src[p+3]:255}
    const d=k*k;o[q]=r/d;o[q+1]=g/d;o[q+2]=b/d;o[q+3]=a/d;if(a<255*d)clear=true
  }
  let c=document.createElement('canvas');c.width=W;c.height=H;c.getContext('2d').putImageData(out,0,0);
  // Orientamento TIFF: dal 5 all'8 i lati si scambiano.
  const m=[,null,[-1,0,0,1,W,0],[-1,0,0,-1,W,H],[1,0,0,-1,0,H],[0,1,1,0,0,0],[0,1,-1,0,H,0],[0,-1,-1,0,H,W],[0,-1,1,0,0,W]][turn];
  if(m){const r=document.createElement('canvas'),x=r.getContext('2d');r.width=turn>4?H:W;r.height=turn>4?W:H;x.setTransform(...m);x.drawImage(c,0,0);c.width=c.height=0;c=r}
  try{return await new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('canvas')),clear?'image/png':'image/jpeg',.93))}finally{c.width=c.height=0}
}
async function tiffBlob(blob,alive){
  if(blob.size>250*1048576)throw Error('grande');
  const file=await blob.arrayBuffer();
  const r=await inWorker({js:['./vendor/utif-4.1.0.js'],data:file,move:[file],alive,limit:90,job:`async file=>{
    const U=ArchivioTiff.UTIF,pages=U.decode(file).filter(p=>p.t256&&p.t257),area=p=>p.t256[0]*p.t257[0];
    if(!pages.length)throw Error('tiff');
    // La prima pagina, a meno che non sia una miniatura.
    let p=pages[0];if(p.t254&&p.t254[0]&1)p=pages.reduce((a,b)=>area(b)>area(a)?b:a);
    if(area(p)>12e7)throw Error('grande');
    U.decodeImage(file,p);const data=U.toRGBA8(p);
    return {out:{data,w:p.width,h:p.height,turn:p.t274&&p.t274[0]},move:[data.buffer]}
  }`});
  return r&&pixelBlob(r.data,r.w,r.h,4,r.turn)
}
/* PSD e PSB: l'immagine unita che Photoshop salva in fondo al file. Si legge a tratti e solo quella: i livelli possono pesare centinaia di MB. */
async function psdBlob(blob,alive=()=>true){
  const view=async(at,len)=>{if(!(at>=0&&len>=0)||at+len>blob.size)throw Error('psd');return new DataView(await blob.slice(at,at+len).arrayBuffer())};
  const d=await view(0,30);if(d.getUint32(0)!==0x38425053)throw Error('psd');
  const big=d.getUint16(4)===2,ch=d.getUint16(12),h=d.getUint32(14),w=d.getUint32(18),depth=d.getUint16(22),mode=d.getUint16(24);
  if(!(w*h)||w*h>4e8||![8,16].includes(depth)||![1,2,3,4,8].includes(mode))throw Error('psd');
  const colors=d.getUint32(26),palette=mode===2?new Uint8Array((await view(30,768)).buffer):null;
  let p=30+colors;p+=4+(await view(p,4)).getUint32(0);
  const layers=await view(p,big?8:4);p+=big?8+layers.getUint32(0)*2**32+layers.getUint32(4):4+layers.getUint32(0);
  const how=(await view(p,2)).getUint16(0);p+=2;if(how>1)throw Error('psd');
  const step=depth/8,line=w*step,want=mode===3?Math.min(ch,3):mode===4?Math.min(ch,4):1,k=Math.ceil(Math.sqrt(w*h/PIX_MAX)),W=Math.floor(w/k)||1,H=Math.floor(h/k)||1;
  let rows=null;
  if(how){const unit=big?4:2,v=await view(p,ch*h*unit);rows=new Uint32Array(ch*h);for(let i=0;i<rows.length;i++)rows[i]=big?v.getUint32(i*4):v.getUint16(i*2);p+=ch*h*unit}
  const out=new Uint8Array(W*H*3).fill(mode===4?0:255),ink=mode===4?new Uint8Array(W*H*4):null,buf=new Uint8Array(line),maps=palette?[0,256,512].map(o=>palette.subarray(o,o+256)):[null],sum=maps.map(()=>new Uint32Array(W));
  for(let c=0;c<want;c++)for(let y=0;y<h;){
    if(!alive())return null;
    let n=0,size=0;while(y+n<h&&(!n||size<8e6)){size+=rows?rows[c*h+y+n]:line;n++}
    const v=await view(p,size),u=new Uint8Array(v.buffer);p+=size;
    for(let q=0;n--;y++){
      let row;
      if(rows){
        const end=q+rows[c*h+y];let x=0;
        while(q<end&&x<line){const m=v.getInt8(q++);if(m>=0){buf.set(u.subarray(q,q+Math.min(m+1,line-x)),x);q+=m+1;x+=m+1}else if(m>-128){buf.fill(u[q++],x,x+1-m);x+=1-m}}
        q=end;row=buf
      }else{row=u.subarray(q,q+line);q+=line}
      const Y=Math.floor(y/k);if(Y>=H)continue;
      for(let m=0;m<maps.length;m++){const map=maps[m],s=sum[m];for(let X=0,x=0;X<W;X++)for(let i=0;i<k;i++,x++){const b=row[x*step];s[X]+=map?map[b]:b}}
      if(y%k<k-1&&y<h-1)continue;
      const area=k*(y%k+1);
      for(let m=0;m<maps.length;m++){const s=sum[m];for(let X=0,o=Y*W;X<W;X++,o++){
        const b=s[X]/area;
        if(ink)ink[o*4+c]=b;else if(palette)out[o*3+m]=b;else if(mode===3)out[o*3+c]=b;else out[o*3]=out[o*3+1]=out[o*3+2]=b
      }s.fill(0)}
    }
  }
  // In CMYK i valori sono già invertiti: 255 è assenza d'inchiostro.
  if(ink)for(let i=0;i<W*H;i++)for(let c=0;c<3;c++)out[i*3+c]=ink[i*4+c]*(want>3?ink[i*4+3]:255)/255;
  return pixelBlob(out,W,H,3)
}
const needsPic=it=>PIC_EXT.has(extLow(it.name));
/* Un'immagine che il browser sa disegnare. Per i formati comuni è il file stesso; con quick null se serve un lavoro lungo. */
async function picture(it,blob,opt={}){
  const e=extLow(it.name);
  if(!PIC_EXT.has(e))return blob;
  if(RAW_EXT.has(e))return RAWS.picture(blob,opt);
  if(opt.quick)return null;
  if(e.startsWith('ps'))return psdBlob(blob,opt.alive);
  // Safari apre da solo quasi tutti i TIFF.
  try{const v=await createImageBitmap(blob);v.close();return blob}catch(err){}
  return tiffBlob(blob,opt.alive)
}
/* Con un limite di tempo: scaduto, il lavoro si ferma davvero. */
async function pictureIn(it,blob,ms){let on=true;try{return await withTimeout(picture(it,blob,{alive:()=>on}),ms)}finally{on=false}}
/* Nel visore la miniatura fa da anteprima finché l'immagine non è pronta. */
async function showPicture(it,blob,seq){
  const quick=thumbs.get(it.id),alive=()=>seq===vSeq&&!vw._ct;
  const place=src=>{const im=new Image();im.alt=it.name;im.draggable=false;im.src=src;return im};
  let shown=null;
  if(quick){shown=place(quick);shown.className='pquick';vb.append(shown)}
  else{shown=document.createElement('div');shown.className='docph';shown.innerHTML='<b>'+esc(extOf(it.name))+'</b>Preparo l\'immagine…';vb.append(shown)}
  try{
    const out=await picture(it,blob,{alive});if(!alive()||!out)return;
    const url=URL.createObjectURL(out),im=place(url);
    try{await im.decode()}catch(e){if(!im.naturalWidth){URL.revokeObjectURL(url);throw Error('immagine')}}
    if(!alive()){URL.revokeObjectURL(url);return}
    if(vURL)URL.revokeObjectURL(vURL);vURL=url;
    zReset();shown.replaceWith(im);
    if(!thumbs.has(it.id)&&!it.trashedAt)keepThumb(it.id,fitCanvas(im,360))
  }catch(e){
    if(!alive())return;
    if(quick){toast(e?.message==='rete'?'Serve la connessione per sviluppare questa foto: vedi solo la miniatura.':'Immagine completa non leggibile: vedi solo la miniatura.',null,5000);return}
    vb.className='vbody vid';
    shown.innerHTML='<b>'+esc(extOf(it.name))+'</b>'+(e?.message==='rete'?'La prima volta serve la connessione: riprova quando sei online.':'Anteprima non disponibile.<br>Tocca Condividi per aprirlo con un\'altra app.')
  }
}
