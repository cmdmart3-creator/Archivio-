/* ---------- copie di PDF grandi ----------
   pdf-lib riceve solo la struttura del documento. Immagini, caratteri e contenuti restano nel file originale:
   ogni stream conserva posizione e lunghezza, e i byte passano dal disco alla copia pochi MB alla volta. */
const PDF_STEP=4*1048576,PDF_HEAVY=150*1048576;
const pdfLatin=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode.apply(null,bytes.subarray(i,i+8192));return s};
const pdfText=new TextDecoder('windows-1252');
const pdfDamaged=why=>Error('Struttura PDF: '+why);
function pdfBlobStream(L){
  return L.ArchivioStream??=class ArchivioStream extends L.PDFStream{
    constructor(dict,blob,start,size){super(dict);this.blob=blob;this.start=start;this.size=size}
    clone(context){return new ArchivioStream(this.dict.clone(context),this.blob,this.start,this.size)}
    getContentsSize(){return this.size}
  }
}
// Predittori PNG usati negli indici compressi, che pdf-lib non applica.
function pdfUnpredict(bytes,colors,bits,columns){
  const bpp=Math.max(1,colors*bits>>3),row=Math.ceil(colors*bits*columns/8),rows=Math.floor(bytes.length/(row+1));
  const out=new Uint8Array(rows*row);
  for(let r=0;r<rows;r++){
    const kind=bytes[r*(row+1)],from=r*(row+1)+1,to=r*row;
    for(let i=0;i<row;i++){
      const a=i<bpp?0:out[to+i-bpp],b=r?out[to+i-row]:0,c=r&&i>=bpp?out[to+i-row-bpp]:0;
      let p=0;
      if(kind===1)p=a;else if(kind===2)p=b;else if(kind===3)p=a+b>>1;
      else if(kind===4){const q=a+b-c,x=Math.abs(q-a),y=Math.abs(q-b),z=Math.abs(q-c);p=x<=y&&x<=z?a:y<=z?b:c}
      out[to+i]=bytes[from+i]+p
    }
  }
  return out
}
let pdfLibP=null;
function pdfLib(){
  return pdfLibP??=loadScript('./vendor/pdf-lib-1.17.1.min.js').then(()=>{if(!window.PDFLib)throw Error('load');return window.PDFLib}).catch(e=>{pdfLibP=null;throw e})
}
// Byte estranei prima dell'intestazione: le posizioni nel PDF si contano da %PDF.
async function pdfTrim(blob){
  const at=pdfText.decode(await blob.slice(0,1024).arrayBuffer()).indexOf('%PDF-');
  return at>0?blob.slice(at):blob
}
/* recover: l'indice del file è inutilizzabile. Si ricostruisce cercando gli oggetti dall'inizio alla fine, a blocchi. */
async function pdfLazy(L,blob,recover=false){
  blob=await pdfTrim(blob);
  const {PDFContext,PDFName,PDFNumber,PDFRef,PDFDict,PDFArray,PDFRawStream,PDFObjectParser}=L;
  const Stream=pdfBlobStream(L),context=PDFContext.create(),key=PDFName.of,size=blob.size;
  let win=new Uint8Array(0),at=0,ended=0;
  async function read(from,to){
    to=Math.min(to,size);
    if(from<at||to>at+win.length){win=new Uint8Array(await blob.slice(from,Math.max(to,Math.min(size,from+65536))).arrayBuffer());at=from}
    return win.subarray(from-at,to-at)
  }
  async function find(pattern,from){
    // Quasi sempre il prossimo oggetto è subito dopo: prima la finestra già letta.
    for(let step=2048;from<size;from+=step,step=1048576){
      const bytes=step===2048?await read(from,from+step+64):new Uint8Array(await blob.slice(from,from+step+64).arrayBuffer());
      const hit=pattern.exec(pdfText.decode(bytes));
      if(hit&&(hit.index<step||from+bytes.length>=size))return {at:from+hit.index,hit}
    }
    return null
  }
  // Legge "N G obj" e il valore. Gli stream restano su disco: se ne controlla solo la fine.
  async function objectAt(from,want,lengthOf){
    for(let span=4096;;span*=4){
      const bytes=await read(from,from+span),head=/^\s*(\d+)\s+(\d+)\s+obj/.exec(pdfLatin(bytes.subarray(0,64)));
      if(!head||want!==null&&+head[1]!==want)throw pdfDamaged('oggetto '+want);
      let value,offset,tail='';
      try{
        const parser=PDFObjectParser.forBytes(bytes,context);
        parser.bytes.moveTo(head[0].length);parser.skipWhitespaceAndComments();
        value=parser.bytes.peek()===60&&parser.bytes.peekAhead(1)===60?parser.parseDict():parser.parseObject();
        parser.skipWhitespaceAndComments();offset=parser.bytes.offset();
        tail=pdfLatin(bytes.subarray(offset,offset+24))
      }catch(e){if(from+span>=size)throw e}
      if(value&&(tail.startsWith('endobj')||recover&&/^(\d+\s+\d+\s+obj|xref|trailer|startxref)/.test(tail))){ended=from+offset;return value}
      if(value instanceof PDFDict&&/^stream(\r\n|\n|\r[^\n])/.test(tail)){
        const start=from+offset+(tail[6]==='\r'&&tail[7]==='\n'?8:7);
        let length=value.get(key('Length'));
        if(length instanceof PDFRef)length=await lengthOf(length);
        let count=length instanceof PDFNumber?length.asNumber():-1;
        if(count<0||start+count>size||!/^\s*endstream/.test(pdfLatin(await read(start+count,start+count+16)))){
          if(!recover)throw pdfDamaged('fine stream');
          const stop=await find(/endstream|endobj/,start);if(!stop)throw pdfDamaged('stream interrotto');
          count=stop.at-start-/(\r\n|\n|\r)?$/.exec(pdfLatin(await read(Math.max(start,stop.at-2),stop.at)))[0].length
        }
        ended=start+count;
        return new Stream(value,blob,start,count)
      }
      // Un oggetto senza fine non deve far leggere tutto il file.
      if(from+span>=size||span>=(recover?4194304:67108864))throw pdfDamaged('oggetto incompleto')
    }
  }
  async function decoded(stream){
    let bytes=new Uint8Array(await blob.slice(stream.start,stream.start+stream.size).arrayBuffer());
    bytes=L.decodePDFRawStream(PDFRawStream.of(stream.dict,bytes)).decode();
    let parms=stream.dict.get(key('DecodeParms'));if(parms instanceof PDFArray)parms=parms.get(0);
    if(!(parms instanceof PDFDict))return bytes;
    const n=(name,normal)=>{const v=parms.get(key(name));return v instanceof PDFNumber?v.asNumber():normal},kind=n('Predictor',1);
    if(kind===1)return bytes;
    if(kind<10)throw pdfDamaged('predittore');
    return pdfUnpredict(bytes,n('Colors',1),n('BitsPerComponent',8),n('Columns',1))
  }
  // Indice degli oggetti: dal più recente al più vecchio, vale la prima posizione trovata.
  const entries=new Map(),seen=new Set(),number=(dict,name)=>{const v=dict.get(key(name));return v instanceof PDFNumber?v.asNumber():null};
  let trailer=null;
  const add=(n,type,where,gen)=>{if(!entries.has(n))entries.set(n,type===1&&!where?{type:0}:{type,where,gen})};
  async function table(from){
    for(let span=65536;;span*=4){
      const text=pdfLatin(await read(from,from+span)),stop=text.indexOf('trailer');
      if(stop>=0)try{
        const parser=PDFObjectParser.forBytes(await read(from+stop+7,from+stop+7+span),context);
        parser.skipWhitespaceAndComments();const dict=parser.parseDict();
        const rows=text.slice(text.indexOf('xref')+4,stop).trim().split(/\s+/),list=[];
        for(let i=0;i<rows.length&&rows[i];){
          let first=+rows[i++];const count=+rows[i++];
          if(first===1&&rows[i+1]==='65535'&&rows[i+2]==='f')first=0;
          for(let k=0;k<count;k++,i+=3){
            if(rows[i+2]!=='n'&&rows[i+2]!=='f')throw pdfDamaged('indice');
            list.push([first+k,rows[i+2]==='n'?1:0,+rows[i],+rows[i+1]])
          }
        }
        return {dict,list}
      }catch(e){if(from+span>=size||e.message.startsWith('Struttura'))throw e}
      if(from+span>=size)throw pdfDamaged('indice')
    }
  }
  async function section(from){
    if(!(from>=0&&from<size)||seen.has(from))return null;
    seen.add(from);
    if(/^\s*xref/.test(pdfLatin(await read(from,from+32)))){
      const {dict,list}=await table(from),hybrid=number(dict,'XRefStm');
      if(hybrid!==null)await section(hybrid);
      list.forEach(e=>add(...e));return dict
    }
    const stream=await objectAt(from,null,()=>null);
    if(!(stream instanceof Stream))throw pdfDamaged('indice');
    const bytes=await decoded(stream),w=stream.dict.get(key('W')).asArray().map(v=>v.asNumber());
    const index=stream.dict.get(key('Index'))?.asArray().map(v=>v.asNumber())||[0,number(stream.dict,'Size')];
    let p=0;const field=(n,normal)=>{if(!n)return normal;let v=0;while(n--)v=v*256+bytes[p++];return v};
    for(let i=0;i<index.length;i+=2)for(let k=0;k<index[i+1]&&p<bytes.length;k++){
      const type=field(w[0],1),where=field(w[1],0),gen=field(w[2],0);
      add(index[i]+k,type,where,gen)
    }
    return stream.dict
  }
  const info=context.trailerInfo;
  if(recover)return rebuild();
  const found=/startxref\s+(\d+)(?![\s\S]*startxref)/.exec(pdfLatin(await read(Math.max(0,size-2048),size)));
  if(!found)throw pdfDamaged('fine del file');
  for(let next=+found[1];next!==null;){
    const dict=await section(next);if(!dict)break;
    trailer??=dict;next=number(dict,'Prev')
  }
  for(const name of ['Root','Encrypt','Info','ID'])info[name]=trailer?.get(key(name));
  if(info.Encrypt)throw Object.assign(Error('PDF protetto'),{locked:true});
  async function lengthOf(ref){
    const e=entries.get(ref.objectNumber);
    if(e?.type!==1)throw pdfDamaged('lunghezza');
    return objectAt(e.where,ref.objectNumber,()=>null)
  }
  const packs=new Map(),direct=[];
  for(const [n,e] of entries){
    if(e.type===1)direct.push([n,e]);
    else if(e.type===2){if(!packs.has(e.where))packs.set(e.where,new Set());packs.get(e.where).add(n)}
  }
  direct.sort((a,b)=>a[1].where-b[1].where);
  for(const [n,e] of direct)if(!packs.has(n))context.assign(PDFRef.of(n,e.gen),await objectAt(e.where,n,lengthOf));
  for(const [n,wanted] of packs){
    const e=entries.get(n);if(e?.type!==1)throw pdfDamaged('gruppo');
    const stream=await objectAt(e.where,n,lengthOf),bytes=await decoded(stream),first=number(stream.dict,'First');
    const head=pdfLatin(bytes.subarray(0,first)).trim().split(/\s+/).map(Number);
    for(let i=0;i+1<head.length;i+=2)if(wanted.has(head[i])){
      const parser=PDFObjectParser.forBytes(bytes.subarray(first+head[i+1]),context);
      parser.skipWhitespaceAndComments();context.assign(PDFRef.of(head[i],0),parser.parseObject())
    }
  }
  const doc=new L.PDFDocument(context,false,false),expected=declared(doc.catalog);
  if(!doc.getPageCount()||doc.getPageCount()<expected)throw pdfDamaged('pagine');
  doc.lazy=true;return doc

  function declared(catalog){const tree=catalog.lookup(key('Pages')),n=tree instanceof PDFDict?tree.lookup(key('Count')):null;return n instanceof PDFNumber?n.asNumber():0}
  async function rebuild(){
    const known=ref=>{const v=context.lookup(ref);return v instanceof PDFNumber?v:null},roots=[],extra=[];
    const note=dict=>{for(const name of ['Root','Encrypt','Info','ID']){const v=dict.get(key(name));if(v){info[name]=v;if(name==='Root')roots.push(v)}}};
    // Le versioni successive di un oggetto sostituiscono le precedenti, come negli aggiornamenti del PDF.
    for(let from=0;;){
      const next=await find(/(\d{1,10})\s+(\d{1,5})\s+obj|trailer/,from);if(!next)break;
      from=next.at+next.hit[0].length;
      try{
        if(next.hit[0]==='trailer'){
          const parser=PDFObjectParser.forBytes(await read(from,from+65536),context);
          parser.skipWhitespaceAndComments();note(parser.parseDict());continue
        }
        const n=+next.hit[1],gen=+next.hit[2],value=await objectAt(next.at,n,known);
        from=ended;
        if(value instanceof Stream&&value.dict.get(key('Type'))===key('XRef')){note(value.dict);continue}
        context.assign(PDFRef.of(n,gen),value);entries.set(n,{type:1,where:next.at,gen});
        if(!(value instanceof Stream)||value.dict.get(key('Type'))!==key('ObjStm')||info.Encrypt)continue;
        const bytes=await decoded(value),first=number(value.dict,'First'),head=pdfLatin(bytes.subarray(0,first)).trim().split(/\s+/).map(Number);
        for(let i=0;i+1<head.length;i+=2){
          const parser=PDFObjectParser.forBytes(bytes.subarray(first+head[i+1]),context);
          parser.skipWhitespaceAndComments();
          context.assign(PDFRef.of(head[i],0),parser.parseObject());entries.set(head[i],{type:2,where:n,gen:i/2})
        }
      }catch(e){}
    }
    if(info.Encrypt)throw Object.assign(Error('PDF protetto'),{locked:true});
    const all=context.enumerateIndirectObjects(),leaves=all.filter(([,o])=>o instanceof L.PDFPageLeaf);
    if(!leaves.length)throw pdfDamaged('nessuna pagina');
    const open=()=>{try{const d=new L.PDFDocument(context,false,false);return d.getPageCount()?d:null}catch(e){return null}};
    const valid=ref=>context.lookup(ref) instanceof L.PDFCatalog;
    info.Root=roots.filter(valid).pop()||all.filter(([,o])=>o instanceof L.PDFCatalog).pop()?.[0];
    let doc=info.Root?open():null;
    const expected=info.Root&&valid(info.Root)?declared(context.lookup(info.Root)):0;
    if(!doc||doc.getPageCount()<expected&&leaves.length===expected){
      // Manca l'elenco delle pagine, di solito in fondo a un file interrotto: vale l'ordine nel file.
      const tree=L.PDFPageTree.fromMapWithContext(new Map(),context),ref=context.register(tree);
      tree.set(key('Type'),key('Pages'));tree.set(key('Count'),PDFNumber.of(leaves.length));
      tree.set(key('Kids'),context.obj(leaves.map(([r])=>r)));tree.set(key('MediaBox'),context.obj([0,0,612,792]));
      for(const [,leaf] of leaves)if(!(leaf.lookup(key('Parent')) instanceof PDFDict))leaf.set(key('Parent'),ref);
      const catalog=L.PDFCatalog.withContextAndPages(context,ref);info.Root=context.register(catalog);
      extra.push([ref,tree],[info.Root,catalog]);doc=open();
      if(!doc)throw pdfDamaged('pagine')
    }
    if(!(context.lookup(info.Info) instanceof PDFDict))info.Info=undefined;
    const pages=doc.getPageCount();
    return Object.assign(doc,{lazy:true,entries,extra,damage:{pages,expected:Math.max(pages,expected),partial:!expected||pages<expected}})
  }
}
/* Per il visore: il file originale seguito da un indice nuovo, composto solo in lettura. PDF.js altrimenti lo caricherebbe tutto. */
async function pdfRepair(blob){
  blob=await pdfTrim(blob);
  const doc=await pdfLazy(await pdfLib(),blob,true),info=doc.context.trailerInfo,text=s=>Uint8Array.from(s,c=>c.charCodeAt(0)&255);
  const entries=new Map(doc.entries),parts=[text('\n')];let position=blob.size+1;
  const put=bytes=>{parts.push(bytes);position+=bytes.length};
  for(const [ref,object] of doc.extra){
    entries.set(ref.objectNumber,{type:1,where:position,gen:0});
    const bytes=new Uint8Array(object.sizeInBytes());object.copyBytesInto(bytes,0);
    put(text(ref.objectNumber+' 0 obj\n'));put(bytes);put(text('\nendobj\n'))
  }
  const own=[...entries.keys()].reduce((a,b)=>Math.max(a,b),0)+1,start=position,rows=new Uint8Array((own+1)*9),view=new DataView(rows.buffer);
  entries.set(own,{type:1,where:start,gen:0});
  for(const [n,e] of entries){view.setUint8(n*9,e.type);view.setUint16(n*9+1,Math.floor(e.where/2**32));view.setUint32(n*9+3,e.where%2**32);view.setUint16(n*9+7,e.gen)}
  put(text(own+' 0 obj\n<< /Type /XRef /Size '+(own+1)+' /W [1 6 2] /Root '+info.Root+(info.Info?' /Info '+info.Info:'')+' /Length '+rows.length+' >>\nstream\n'));
  put(rows);put(text('\nendstream\nendobj\nstartxref\n'+start+'\n%%EOF\n'));
  const tail=new Uint8Array(position-blob.size);let p=0;for(const b of parts){tail.set(b,p);p+=b.length}
  const size=position,edge=blob.size;
  return {size,slice:(from,to)=>({arrayBuffer:async()=>{
    to=Math.min(to,size);const out=new Uint8Array(to-from);
    if(from<edge)out.set(new Uint8Array(await blob.slice(from,Math.min(to,edge)).arrayBuffer()));
    if(to>edge)out.set(tail.subarray(Math.max(0,from-edge),to-edge),Math.max(0,edge-from));
    return out.buffer
  }})}
}
// Scrive il documento in ordine, senza comporlo in memoria.
async function pdfWrite(L,doc,write,progress){
  await doc.flush();
  const Stream=pdfBlobStream(L),text=s=>Uint8Array.from(s,c=>c.charCodeAt(0)&255);
  const objects=doc.context.enumerateIndirectObjects(),offsets=[];
  let position=0,held=[],weight=0;
  const total=objects.reduce((n,[,o])=>n+(o instanceof Stream?o.size:0),1);
  async function flush(){
    if(!weight)return;
    const bytes=new Uint8Array(weight);let p=0;for(const b of held){bytes.set(b,p);p+=b.length}
    held=[];weight=0;await write(bytes);progress(Math.min(1,position/total))
  }
  async function put(bytes){held.push(bytes);weight+=bytes.length;position+=bytes.length;if(weight>=PDF_STEP)await flush()}
  await put(text('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n'));
  for(const [ref,object] of objects){
    offsets[ref.objectNumber]=[position,ref.generationNumber];
    await put(text(ref.objectNumber+' '+ref.generationNumber+' obj\n'));
    if(object instanceof Stream){
      object.updateDict();
      const dict=new Uint8Array(object.dict.sizeInBytes());object.dict.copyBytesInto(dict,0);
      await put(dict);await put(text('\nstream\n'));
      for(let i=0;i<object.size;i+=PDF_STEP){
        const from=object.start+i,part=new Uint8Array(await object.blob.slice(from,object.start+Math.min(object.size,i+PDF_STEP)).arrayBuffer());
        if(part.length!==Math.min(PDF_STEP,object.size-i))throw Error('Lettura incompleta');
        await put(part)
      }
      await put(text('\nendstream'))
    }else{const bytes=new Uint8Array(object.sizeInBytes());object.copyBytesInto(bytes,0);await put(bytes)}
    await put(text('\nendobj\n'))
  }
  const start=position,count=Math.max(offsets.length,1);
  let table='xref\n0 '+count+'\n0000000000 65535 f \n';
  for(let i=1;i<count;i++){const o=offsets[i];table+=(o?String(o[0]).padStart(10,'0')+' '+String(o[1]).padStart(5,'0')+' n':'0000000000 00000 f')+' \n'}
  const {Root,Info,ID}=doc.context.trailerInfo;
  await put(text(table+'trailer\n<< /Size '+count+' /Root '+Root+(Info?' /Info '+Info:'')+(ID?' /ID '+ID:'')+' >>\nstartxref\n'+start+'\n%%EOF\n'));
  await flush();return position
}
/* Copie provvisorie nell'area privata su disco dei backup. Senza scrittura su disco i blocchi restano in memoria.
   Non si archiviano riferimenti a parti di un altro file: non è documentato come Safari li salvi in IndexedDB.
   Alcuni browser (Chromium in incognito) archiviano solo un riferimento al file provvisorio: una piccola prova lo scopre prima. */
async function pdfTemp(large){
  const token=bkToken(),probe='prova-'+token;let dir=null;
  if(large&&typeof navigator.storage?.getDirectory==='function'&&typeof FileSystemFileHandle!=='undefined'&&'createWritable' in FileSystemFileHandle.prototype)try{
    const top=await (await bkDiskRoot(true)).getDirectoryHandle(token,{create:true}),handle=await top.getFileHandle('prova',{create:true});
    const sink=await handle.createWritable();await sink.write(new Uint8Array(262144).fill(7));await sink.close();
    await put('blobs',await handle.getFile(),probe);await top.removeEntry('prova');
    const bytes=new Uint8Array(await (await get('blobs',probe)).arrayBuffer());
    if(bytes.length===262144&&bytes[262143]===7)dir=top
  }catch(e){}
  if(large){await tx('blobs','readwrite',s=>s.delete(probe)).catch(()=>{});if(!dir)await bkDiskDelete(token)}
  return {
    disk:!!dir,
    async save(L,doc,n,progress){
      if(!dir){
        const parts=[];await pdfWrite(L,doc,bytes=>{parts.push(new Blob([bytes]))},progress);
        return new Blob(parts,{type:'application/pdf'})
      }
      const handle=await dir.getFileHandle('archivio-pdf-'+n+'.pdf',{create:true}),sink=await handle.createWritable();
      try{await pdfWrite(L,doc,bytes=>sink.write(bytes),progress);await sink.close()}
      catch(e){try{await sink.abort()}catch(_){}throw e}
      return handle.getFile()
    },
    clear:()=>dir?bkDiskDelete(token):null
  }
}
