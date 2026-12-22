/* Scrittore ZIP progressivo: interoperabilità, CRC32 e limite del buffer. */
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict'),os=require('node:os'),path=require('node:path');
const JSZip=require('../vendor/jszip.min.js');
const ctx={Blob,File,TextEncoder,TextDecoder,Uint8Array,Uint32Array,DataView,Date,crypto:globalThis.crypto,navigator:{}};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('src/backup/zipstream.js','utf8'),ctx);
const Writer=vm.runInContext('BackupZipStream',ctx);
async function test(){
  const chunks=[];let max=0;
  let writer=new Writer({write:async data=>{max=Math.max(max,data.length);chunks.push(Buffer.from(data))},close:async()=>{}});
  const body=new Uint8Array(2*1048576+123);for(let i=0;i<body.length;i++)body[i]=i%251;
  await writer.add('Cartelle/Caffè/Foto.jpg',new Blob([body]),new Date('2026-12-19'));
  await writer.add('Note/Nota.txt','testo è corretto');
  await writer.add('File/vuoto.txt',new Blob([]));
  await writer.add('_archivio/archivio.json',JSON.stringify({v:2,items:[{id:'a',kind:'image',zipPath:'Cartelle/Caffè/Foto.jpg'}],all:['a']}));
  await writer.finish();
  assert(max<=1048576);
  const bytes=Buffer.concat(chunks),restored=await JSZip.loadAsync(bytes,{checkCRC32:true});
  assert.deepEqual(await restored.file('Cartelle/Caffè/Foto.jpg').async('uint8array'),body);
  assert.equal(await restored.file('Note/Nota.txt').async('string'),'testo è corretto');
  assert.equal((await restored.file('File/vuoto.txt').async('uint8array')).length,0);
  assert.equal(JSON.parse(await restored.file('_archivio/archivio.json').async('string')).v,2);
  console.log('check_streamed_zip_crc OK');
  // Lettura a blocchi: stessi contenuti di JSZip, CRC verificato, rinuncia sugli altri formati.
  const open=vm.runInContext('bkZipOpen',ctx),zip=await open(new Blob([bytes]));
  assert.deepEqual(Buffer.from(await zip.file('Cartelle/Caffè/Foto.jpg').async('uint8array')),Buffer.from(body));
  assert.equal(await zip.file('Note/Nota.txt').async('string'),'testo è corretto');
  assert.equal((await zip.file('File/vuoto.txt').async('arraybuffer')).byteLength,0);
  assert.equal(zip.file(/^Note\//).length,1);assert.equal(zip.file('Note/'),null);
  const damaged=Buffer.from(bytes);damaged[1500000]^=1;
  await assert.rejects(open(new Blob([damaged])),/danneggiato/);
  assert.equal(await open(new Blob([bytes.subarray(0,bytes.length-1)])),null);
  assert.equal(await open(new Blob(['non è uno zip'])),null);
  const other=new JSZip();other.file('a/è.txt','ciao ciao ciao');
  const stored=await open(new Blob([await other.generateAsync({type:'uint8array',compression:'STORE',streamFiles:true})]));
  assert.equal(await stored.file('a/è.txt').async('string'),'ciao ciao ciao');assert.equal(stored.file('a/'),null);
  assert.equal(await open(new Blob([await other.generateAsync({type:'uint8array',compression:'DEFLATE'})])),null);
  console.log('check_zip_reader OK');
  // Simula un backup superiore a 100 MB utilizzando un file di prova e un sink su disco.
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'archivio-zip-')),file=path.join(dir,'large.zip');
  try{
    const out=fs.openSync(file,'w');let maxLarge=0;
    writer=new Writer({write:async data=>{maxLarge=Math.max(maxLarge,data.length);fs.writeSync(out,data)},close:async()=>fs.closeSync(out)});
    const megabyte=new Uint8Array(1048576).fill(17),large=new Blob(Array.from({length:110},()=>megabyte));
    await writer.add('File/video.bin',large);
    await writer.add('_archivio/archivio.json','{"v":2,"items":[],"all":[]}');
    await writer.finish();
    assert(maxLarge<=1048576);
    const {execFileSync}=require('node:child_process');
    execFileSync('python3',['-c','import zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; assert z.getinfo("File/video.bin").file_size==110*1048576',file]);
    console.log('check_110_mib_zip_stream OK');
  }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
test().catch(e=>{console.error(e);process.exitCode=1});
