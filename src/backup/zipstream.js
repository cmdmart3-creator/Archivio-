/* Scrittura ZIP STORE incrementale: una sola finestra di memoria da 1 MiB.
   Il formato rimane ZIP standard (UTF-8, CRC32, data descriptor); il lettore JSZip
   già presente nell'app può leggere anche i file creati su disco. */
const BK_DISK_DIR='archivio-backup-temp-v1',BK_BLOCK=1048576;
const bkToken=()=>[...crypto.getRandomValues(new Uint8Array(16))].map(x=>x.toString(16).padStart(2,'0')).join('');
const bkCRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
const bkCRCStep=(crc,bytes)=>{for(let i=0;i<bytes.length;i++)crc=bkCRC[(crc^bytes[i])&255]^(crc>>>8);return crc>>>0};
function bkZipDate(date){
  const d=date instanceof Date&&Number.isFinite(date.getTime())?date:new Date();
  const year=Math.max(1980,Math.min(2107,d.getFullYear()));
  return [(d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1),((year-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate()]
}
class BackupZipStream{
  constructor(sink){this.sink=sink;this.pos=0;this.entries=[];this.names=new Set();this.queue=[];this.queued=0}
  async write(bytes){
    if(this.pos+bytes.byteLength>=0xffffffff)throw Error('zip64');
    if(this.queued+bytes.byteLength>BK_BLOCK)await this.drain();
    this.queue.push(bytes);this.queued+=bytes.byteLength;this.pos+=bytes.byteLength;
    if(this.queued>=BK_BLOCK)await this.drain()
  }
  // Una scrittura su disco costa molto più di una copia in memoria: le voci piccole si scrivono insieme.
  async drain(){
    if(!this.queued)return;
    const all=new Uint8Array(this.queued);let at=0;
    for(const bytes of this.queue){all.set(bytes,at);at+=bytes.byteLength}
    this.queue=[];this.queued=0;await this.sink.write(all)
  }
  async add(path,data,date){
    const name=new TextEncoder().encode(path),text=typeof data==='string'?new TextEncoder().encode(data):null,blob=text?{size:text.length}:data;
    if(!name.length||name.length>65535||blob.size>=0xffffffff||this.entries.length>=65534||this.names.has(path))throw Error('zip64');
    this.names.add(path);
    const offset=this.pos,[time,day]=bkZipDate(date),flags=0x0808;
    const local=new Uint8Array(30+name.length),l=new DataView(local.buffer);
    l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,flags,true);
    l.setUint16(10,time,true);l.setUint16(12,day,true);l.setUint16(26,name.length,true);local.set(name,30);
    await this.write(local);
    let crc=0xffffffff;
    for(let i=0;i<blob.size;i+=BK_BLOCK){
      const bytes=text?text.subarray(i,i+BK_BLOCK):new Uint8Array(await blob.slice(i,Math.min(i+BK_BLOCK,blob.size)).arrayBuffer());
      crc=bkCRCStep(crc,bytes);await this.write(bytes)
    }
    crc=(crc^0xffffffff)>>>0;
    const desc=new Uint8Array(16),dd=new DataView(desc.buffer);
    dd.setUint32(0,0x08074b50,true);dd.setUint32(4,crc,true);dd.setUint32(8,blob.size,true);dd.setUint32(12,blob.size,true);
    await this.write(desc);this.entries.push({name,offset,time,day,flags,crc,size:blob.size})
  }
  async finish(){
    const start=this.pos;
    for(const e of this.entries){
      const bytes=new Uint8Array(46+e.name.length),v=new DataView(bytes.buffer);
      v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);v.setUint16(6,20,true);v.setUint16(8,e.flags,true);
      v.setUint16(12,e.time,true);v.setUint16(14,e.day,true);v.setUint32(16,e.crc,true);v.setUint32(20,e.size,true);v.setUint32(24,e.size,true);
      v.setUint16(28,e.name.length,true);v.setUint32(42,e.offset,true);bytes.set(e.name,46);await this.write(bytes);
    }
    const size=this.pos-start,n=this.entries.length,end=new Uint8Array(22),v=new DataView(end.buffer);
    v.setUint32(0,0x06054b50,true);v.setUint16(8,n,true);v.setUint16(10,n,true);v.setUint32(12,size,true);v.setUint32(16,start,true);
    await this.write(end);await this.drain();await this.sink.close()
  }
}
/* Lettura degli ZIP non compressi a blocchi: indice e voci si leggono dal file, senza caricarlo tutto in RAM.
   Restituisce null per i formati che richiedono JSZip; lancia un errore se un CRC non corrisponde. */
async function bkZipOpen(file){
  let win=new Uint8Array(0),base=0;
  const read=async(from,to)=>{
    if(from>=base&&to<=base+win.length)return win.slice(from-base,to-base);
    if(to-from>=262144)return new Uint8Array(await file.slice(from,to).arrayBuffer());
    const next=new Uint8Array(await file.slice(from,from+262144).arrayBuffer());win=next;base=from;
    return next.slice(0,to-from)
  };
  const view=b=>new DataView(b.buffer),from=Math.max(0,file.size-65557),tail=await read(from,file.size),t=view(tail);
  let end=tail.length-22;
  while(end>=0&&!(t.getUint32(end,true)===0x06054b50&&end+22+t.getUint16(end+20,true)===tail.length))end--;
  if(end<0)return null;
  const count=t.getUint16(end+10,true),size=t.getUint32(end+12,true),start=t.getUint32(end+16,true);
  if(t.getUint32(end+4,true)||t.getUint16(end+8,true)!==count||count===65535||start+size!==from+end)return null;
  const dir=await read(start,start+size),d=view(dir),entries=new Map(),decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
  for(let n=0,p=0;n<count;n++){
    if(p+46>size||d.getUint32(p,true)!==0x02014b50)return null;
    const flags=d.getUint16(p+8,true),length=d.getUint32(p+24,true),next=p+46+d.getUint16(p+28,true);
    if(flags&1||d.getUint16(p+10,true)||d.getUint32(p+20,true)!==length||length===0xffffffff||next>size)return null;
    const raw=dir.subarray(p+46,next);let name;
    if(!(flags&0x0800)&&raw.some(x=>x>127))return null;
    try{name=decoder.decode(raw)}catch(e){return null}
    if(entries.has(name))return null;
    if(!name.endsWith('/'))entries.set(name,{name,crc:d.getUint32(p+16,true),length,offset:d.getUint32(p+42,true)});
    p=next+d.getUint16(p+30,true)+d.getUint16(p+32,true)
  }
  for(const e of entries.values()){
    const head=await read(e.offset,e.offset+30),h=view(head);
    if(head.length<30||h.getUint32(0,true)!==0x04034b50)throw Error('danneggiato');
    e.data=e.offset+30+h.getUint16(26,true)+h.getUint16(28,true);
    if(e.data+e.length>start)throw Error('danneggiato');
    let crc=0xffffffff;
    for(let i=0;i<e.length;i+=BK_BLOCK)crc=bkCRCStep(crc,await read(e.data+i,e.data+Math.min(i+BK_BLOCK,e.length)));
    if(((crc^0xffffffff)>>>0)!==e.crc)throw Error('danneggiato');
    e.async=async type=>{
      // Porzione del file: i video lunghi non passano dalla memoria.
      if(type==='blob')return file.slice(e.data,e.data+e.length);
      const bytes=await read(e.data,e.data+e.length);
      return type==='string'?new TextDecoder('utf-8',{ignoreBOM:true}).decode(bytes):type==='arraybuffer'?bytes.buffer:bytes
    }
  }
  return {file:q=>typeof q==='string'?entries.get(q)||null:[...entries.values()].filter(e=>q.test(e.name))}
}
async function bkDiskRoot(create){
  if(typeof navigator.storage?.getDirectory!=='function')return null;
  const root=await navigator.storage.getDirectory();
  return root.getDirectoryHandle(BK_DISK_DIR,{create:!!create})
}
async function bkDiskDelete(token){
  if(!/^[a-f0-9]{32}$/.test(token||''))return;
  try{const dir=await bkDiskRoot(false);if(dir)await dir.removeEntry(token,{recursive:true})}catch(e){}
}
async function bkDiskFile(token,name){
  if(!/^[a-f0-9]{32}$/.test(token||'')||!/^archivio-backup-\d{4}-\d{2}-\d{2}\.zip$/.test(name))return null;
  const top=await bkDiskRoot(false);if(!top)return null;
  const dir=await top.getDirectoryHandle(token);return (await dir.getFileHandle(name)).getFile()
}
async function bkDiskCleanup(){
  try{
    const top=await bkDiskRoot(false);if(!top)return;
    for await(const [token,dir] of top.entries()){
      if(!/^[a-f0-9]{32}$/.test(token)||dir.kind!=='directory')continue;
      let expired=true;
      for await(const [name,handle] of dir.entries()){
        if(handle.kind!=='file'||!/^archivio-(backup-\d{4}-\d{2}-\d{2}\.zip|pdf-\d+\.pdf)$/.test(name)){expired=false;continue}
        const f=await handle.getFile();if(f.lastModified+864e5>Date.now())expired=false
      }
      // Una directory temporaneamente vuota può appartenere a un'altra finestra che sta preparando un file.
      if(expired){let nonempty=false;for await(const _ of dir.entries()){nonempty=true;break}if(nonempty)await bkDiskDelete(token)}
    }
  }catch(e){}
}
async function bkMakeWriter(name){
  const token=bkToken();
  let sink=null;
  try{
    const top=await bkDiskRoot(true);
    if(top){
      const dir=await top.getDirectoryHandle(token,{create:true}),handle=await dir.getFileHandle(name,{create:true});
      if(typeof handle.createWritable==='function'){
        sink=await handle.createWritable();const zip=new BackupZipStream(sink);
        return {token,add:(...args)=>zip.add(...args),finish:async()=>{await zip.finish();return handle.getFile()},
          abort:async()=>{try{await sink.abort()}catch(e){}await bkDiskDelete(token)}}
      }
    }
  }catch(e){if(sink)try{await sink.abort()}catch(_){}}
  await bkDiskDelete(token);
  // Browser precedenti: mantieni l'esportazione ZIP originale in memoria.
  const Z=await jszip(),zip=new Z();
  return {token:null,add:async(path,data,date)=>{
    const value=data instanceof Blob?await data.arrayBuffer():data;
    zip.file(path,value,{date,binary:typeof value!=='string'})
  },finish:()=>zip.generateAsync({type:'blob',compression:'STORE',streamFiles:true,mimeType:'application/zip'}),abort:async()=>{}}
}
