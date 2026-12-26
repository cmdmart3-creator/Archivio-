/* Regressioni v84 senza browser: contorni e flusso di esportazione. */
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
function node(){
  const classes=new Set(),handlers={},attrs={};
  return {style:{setProperty(k,v){this[k]=v}},hidden:false,children:[],classList:{add:k=>classes.add(k),remove:k=>classes.delete(k),contains:k=>classes.has(k),toggle:(k,on)=>on?classes.add(k):classes.delete(k)},
    setAttribute:(k,v)=>attrs[k]=v,getAttribute:k=>attrs[k],removeAttribute(k){delete attrs[k];delete this[k]},
    append(n){this.children.push(n);this.firstChild=this.children[0]},prepend(n){this.children.unshift(n);this.firstChild=this.children[0]},
    addEventListener:(k,fn)=>handlers[k]=fn,click(){return handlers.click?.({preventDefault(){}})},querySelectorAll:()=>[],matches:()=>false,nodeType:1};
}
const corners={document:{body:node(),documentElement:{dataset:{}},createElement:node,createElementNS:node,querySelectorAll:()=>[]},
  getComputedStyle:el=>({zoom:'1',position:'relative',borderTopLeftRadius:el.radius+'px',borderTopRightRadius:el.radius+'px',borderBottomLeftRadius:el.radius+'px',borderBottomRightRadius:el.radius+'px'}),
  MutationObserver:class{observe(){}},ResizeObserver:class{observe(){}}};
vm.createContext(corners);
vm.runInContext(fs.readFileSync('src/ui/corners.js','utf8'),corners);
for(let w=100;w<200;w++)assert.equal(corners.cachedSqPath(w,50,[12,12,12,12]),corners.sqPath(w,50,[12,12,12,12]));
assert.equal(vm.runInContext('sqPaths.size',corners),64);
const card=node();card.classList.add('dcard');card.radius=26;card.offsetWidth=368;card.offsetHeight=52;
corners.sqInit([card]);corners.sqSetup([card]);corners.sqRun([card]);
assert(!card.classList.contains('sqc'));assert.equal(card.children.length,1);
card.offsetHeight=125;corners.sqRun([card]);
assert(card.classList.contains('sqc'));assert(card.style.clipPath.startsWith('path("M'));
assert.equal(card._ss.firstChild.getAttribute('d'),card.style.clipPath.slice(6,-2));
card.offsetHeight=0;corners.sqRun([card]);assert(!card.classList.contains('sqc'));assert.equal(card.style.clipPath,'');
console.log('check_corner_clip OK');

async function backup(){
  const storage=new Map(),entries=new Map(),messages=[],released=[];
  const cache={put:async(k,v)=>entries.set(typeof k==='string'?k:k.url,v.clone()),match:async k=>entries.get(typeof k==='string'?k:k.url)?.clone(),
    keys:async()=>[...entries.keys()].map(url=>({url})),delete:async k=>entries.delete(typeof k==='string'?k:k.url)};
  const caches={open:async()=>cache};
  let timer=0,blobCount=0;
  function make(){
    const els=new Map(),nav={};
    const ctx={$:id=>{if(!els.has(id))els.set(id,node());return els.get(id)},navigator:nav,
      localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},toast:m=>messages.push(m),
      location:{href:'https://test.example/Archivio-/'},crypto:globalThis.crypto,caches,Response,File,Blob,TextEncoder,Uint8Array,Uint32Array,DataView,Date,db:{},
      URL:class extends URL{static revokeObjectURL(url){released.push(url)}static createObjectURL(){return 'blob:zip-'+(++blobCount)}},
      setTimeout:(fn,delay)=>{if(delay===500)fn();return ++timer},clearTimeout(){},render(){},lastLabel(){},setBackup(){},dotRun(){},dotOk(){}};
    ctx.window=ctx;vm.createContext(ctx);
    vm.runInContext(fs.readFileSync('src/backup/zipstream.js','utf8'),ctx);
    vm.runInContext(fs.readFileSync('src/backup/prefs.js','utf8'),ctx);
    vm.runInContext(fs.readFileSync('src/backup/export.js','utf8'),ctx);
    return {ctx,nav,run:s=>vm.runInContext(s,ctx)}
  }
  let {ctx,nav,run}=make();
  const AT=Date.now();
  let prepare=(bad=[])=>run('BK={rev:bkRev,at:'+AT+',bad:'+JSON.stringify(bad)+',file:{name:"archivio.zip"},url:"blob:zip",name:"archivio.zip",desc:"ZIP pronto"};bkUI()');
  const button=ctx.$('#bxT'),dl=ctx.$('#bkFileDownload'),status=ctx.$('#bkStatus');
  let shares=0;
  nav.canShare=()=>true;
  nav.share=()=>{shares++;return Promise.resolve()};
  nav.userActivation={isActive:false};
  prepare();assert.equal(button.textContent,'Salva in File');
  await ctx.saveBackup(true);assert.equal(shares,0);assert(run('!!BK'));
  nav.userActivation.isActive=true;
  await ctx.saveBackup(true);assert.equal(shares,1);
  assert(status.textContent.includes('Controlla la copia in File'));
  // Condividi concluso: la copia completa aggiorna Ultimo backup.
  assert.equal(storage.get('archivio.lastBackup'),String(AT));
  storage.delete('archivio.lastBackup');
  nav.share=()=>Promise.reject({name:'AbortError'});
  await ctx.saveBackup();assert(run('!!BK'));assert.equal(button.textContent,'Salva in File');
  nav.share=()=>Promise.reject({name:'NotAllowedError'});
  await ctx.saveBackup(true);assert.equal(button.textContent,'Salva in File');
  await ctx.saveBackup();assert.equal(button.textContent,'Scarica backup');
  // Menu annullato o non aperto: nessun backup registrato.
  assert(!storage.has('archivio.lastBackup'));
  await ctx.saveBackup();assert.equal(dl.href,'blob:zip');assert(run('!!BK'));
  // Toccare Scarica registra il backup con l'ora della copia, senza tornare indietro.
  assert.equal(storage.get('archivio.lastBackup'),String(AT));
  storage.set('archivio.lastBackup',String(AT+74));await ctx.saveBackup();assert.equal(storage.get('archivio.lastBackup'),String(AT+74));
  storage.delete('archivio.lastBackup');
  prepare(['danneggiato']);assert.equal(button.textContent,'Salva copia parziale');
  run('BK.useDownload=true');await ctx.saveBackup();assert.equal(dl.href,'blob:zip');
  // Una copia parziale non conta come backup.
  assert(!storage.has('archivio.lastBackup'));
  prepare(['danneggiato']);
  run('bkRev++;bkUI()');assert.equal(button.textContent,'Crea backup');
  // Una scelta della cartella più lunga del tempo limite resta un backup riuscito.
  prepare();storage.delete('archivio.lastBackup');let settle;ctx.navigator.share=()=>new Promise(ok=>settle=ok);
  const late=ctx.saveBackup();run('BK.saving=false;BK.shareAttempt++;BK.useDownload=true');settle();await late;
  assert.equal(storage.get('archivio.lastBackup'),String(AT));assert.equal(run('BK.useDownload'),false);
  // Dopo 24 ore il service worker non serve più il file: la copia va rifatta.
  prepare();run('BK.at-=864e5;bkUI()');assert.equal(button.textContent,'Crea backup');
  console.log('check_backup_save OK');

  // ZIP conservato nel dispositivo, ripristinabile al riavvio (anche dopo una condivisione fallita).
  storage.clear();
  ctx.bkWorkerReady=async()=>true;
  const bytes=new Blob(['PK\x03\x04payload'],{type:'application/zip'});
  const data={rev:0,stamp:['','{}'],at:AT,bad:[],name:'archivio-backup-2026-12-19.zip',desc:'ZIP di prova',url:'blob:real',file:new File([bytes],'archivio-backup-2026-12-19.zip',{type:bytes.type})};
  await ctx.bkStage(data,bytes);
  assert(data.localURL.startsWith('https://test.example/Archivio-/__backup_local__/'));
  assert.equal((await cache.match(data.localURL)).headers.get('Content-Disposition'),'attachment; filename="'+data.name+'"');
  assert.equal(await (await cache.match(data.localURL)).text(),await bytes.text());
  const recovered=make();ctx=recovered.ctx;run=recovered.run;ctx.bkWorkerReady=async()=>true;
  await ctx.restorePreparedBackup();
  assert(run('!!BK'));
  await ctx.saveBackup();assert.equal(ctx.$('#bkFileDownload').href,data.localURL);
  await ctx.saveBackup();assert.equal(ctx.$('#bkFileDownload').href,run('BK.url'));
  assert.equal(storage.get('archivio.lastBackup'),String(data.at));

  // Verifica il Service Worker con Request/Response reali: mai accesso alla rete.
  const sw={self:{registration:{scope:'https://test.example/Archivio-/'},addEventListener(){}},
    location:{origin:'https://test.example'},URL,Request,Response,Headers,caches,fetch(){throw Error('rete inattesa')}};
  vm.createContext(sw);vm.runInContext(fs.readFileSync('sw.js','utf8'),sw);
  let response=await sw.backupLocalResponse(new Request(data.localURL));
  assert.equal(response.status,200);assert.equal(await response.text(),await bytes.text());
  response=await sw.backupLocalResponse(new Request(data.localURL,{method:'HEAD'}));
  assert.equal(response.headers.get('Content-Length'),String(bytes.size));assert.equal(await response.text(),'');
  response=await sw.backupLocalResponse(new Request(data.localURL,{headers:{Range:'bytes=0-1'}}));
  assert.equal(response.status,206);assert.equal(await response.text(),'PK');
  response=await sw.backupLocalResponse(new Request(data.localURL+'?missing=1'));
  assert.equal(response.status,404);
  console.log('check_local_download_and_recovery OK')
  // Mock delle API OPFS: il file condiviso è quello restituito da getFile, non una seconda copia nella cache.
  function directory(){
    const children=new Map();
    return {kind:'directory',async getDirectoryHandle(k,opt={}){
      if(!children.has(k)){if(!opt.create)throw Error('missing');children.set(k,directory())}return children.get(k)
    },async getFileHandle(k,opt={}){
      if(!children.has(k)){if(!opt.create)throw Error('missing');
        let file=new File([],k);
        children.set(k,{kind:'file',getFile:async()=>file,createWritable:async()=>{const parts=[];return {
          write:async x=>parts.push(x),close:async()=>{file=new File(parts,k,{type:'application/zip'})},abort:async()=>{}
        }}})
      }return children.get(k)
    },removeEntry:async k=>children.delete(k),async *entries(){yield*children.entries()}}
  }
  const opfs=directory(),storageAPI={getDirectory:async()=>opfs};
  storage.clear();const disk=make();ctx=disk.ctx;run=disk.run;disk.nav.storage=storageAPI;ctx.bkWorkerReady=async()=>true;
  // Le funzioni nel VM usano i tipi nativi dal test.
  Object.assign(ctx,{TextEncoder,Uint8Array,Uint32Array,DataView,Date});
  const writer=await ctx.bkMakeWriter('archivio-backup-2026-12-19.zip');
  assert(writer.token);
  await writer.add('Nota.txt','nota su disco');
  const native=await writer.finish();assert(native instanceof File);
  const staged={rev:0,stamp:['','{}'],at:AT,bad:[],name:native.name,desc:'Disco',diskToken:writer.token,file:native,url:'blob:disk'};
  await ctx.bkStage(staged,native);assert.equal(await cache.match(staged.localURL),undefined);
  assert(staged.localURL.endsWith('/'+native.name));
  const diskRecovered=make();diskRecovered.nav.storage=storageAPI;diskRecovered.ctx.bkWorkerReady=async()=>true;
  await diskRecovered.ctx.restorePreparedBackup();
  assert.equal(diskRecovered.run('BK.diskToken'),writer.token);
  assert.equal(diskRecovered.run('BK.file.size'),native.size);
  sw.self.navigator={storage:storageAPI};
  response=await sw.backupLocalResponse(new Request(staged.localURL));
  assert.equal(response.status,200);assert.deepEqual(new Uint8Array(await response.arrayBuffer()),new Uint8Array(await native.arrayBuffer()));
  console.log('check_disk_download_and_recovery OK');

}
backup().catch(e=>{console.error(e);process.exitCode=1});
