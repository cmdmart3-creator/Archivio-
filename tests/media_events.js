/* Transizioni interrotte e richieste asincrone. */
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const elements=new Map();
function $(id){
  if(!elements.has(id))elements.set(id,{
    style:{},classList:{add(){},remove(){},toggle(){},contains(){return false}},
    addEventListener(type,fn){this['on'+type]=fn},dispatchEvent(){},querySelectorAll:()=>[],querySelector:()=>null,setAttribute(){},focus(){},getAnimations:()=>[],
    showModal(){this.open=true},close(){this.open=false;this.onclose?.()}
  });
  return elements.get(id)
}
const ctx=vm.createContext({
  $,location:{href:'https://example.test/'},window:$('window'),document:$('document'),
  enabled:()=>true,UI:{home:{loose:true}},filter:'loose',ARCH:false,TRASH:false,navigator:{clipboard:{}},
  URL,Blob,Event,File,setTimeout,clearTimeout,matchMedia:()=>({matches:true}),innerWidth:375,innerHeight:800,
  items:new Map(['a','b','c'].map(id=>[id,{id,name:id,kind:'doc'}])),
  SEL:{on:false},tKeep:false,thumbs:new Map(),rpGet:()=>null,
  exp:[],rememberOpen:it=>ctx.exp.push(it.id),KN:{},kindOf:i=>i.kind,fmtSize:()=>'',esc:s=>s,extOf:()=>'',exifLine:()=>'',
  RAW_EXT:new Set(),AUDIO_EXT:new Set(),richOf:()=>'',extLow:()=>'',needsPic:()=>false,setOut(){},BGWAIT:false,vOut:null,canSaveAll:()=>false,
  blobReadable:async()=>true,playlist:async()=>false,lostNames:a=>a.join(', '),
  syncItemBtns(){},syncMemo(){},updOv(){},resumeFresh(){},airOn(){},get:async()=>new Blob(['file']),addFiles(){throw Error('Importazione inattesa')}
});
ctx.document.documentElement=$('html');
const run=s=>vm.runInContext(s,ctx);
for(const module of ['ui/dock','media/model3d','media/viewer','ui/flow','media/gestures','ui/navigation','collection/capture']){
  run(fs.readFileSync('src/'+module+'.js','utf8'))
}
async function check(){
  let resolve;
  const slow=new Promise(r=>resolve=r),fast=ctx.get;
  ctx.get=()=>slow;
  const old=ctx.openViewer('b',['b']);
  ctx.get=fast;
  assert(await ctx.openViewer('a',['a','b']));
  resolve(new Blob(['b']));
  assert.equal(await old,false);
  assert.equal($('#vTitle').textContent,'a');
  const sliding=ctx.slideTo(1,1);
  ctx.closeViewer();
  assert(await ctx.openViewer('c',['c','a']));
  await sliding;
  assert.deepEqual(ctx.exp,['a','c']);
  ctx.dismiss();
  ctx.closeViewer();
  assert(await ctx.openViewer('a',['a','b']));
  await new Promise(r=>setTimeout(r,300));
  assert(!$('#viewer')._ct);
  assert(!$('#viewer').hidden);
  await ctx.slideTo(1,1);
  assert.equal($('#vTitle').textContent,'b');
  ctx.teardownViewer();

  // Una copia saltata deve sparire dagli allegati già a fine importazione.
  let pending;
  Object.assign(ctx,{
    PEND:[],NEW:new Set(),uid:()=>1,kindOf:()=>'doc',toast(){},skipDuplicate:async()=>true,
    renderAtt:()=>{pending=run('NP.length')},render:()=>ctx.renderAtt(),
    setTimeout(){},bgPump(){},tgAuto(){}
  });
  $('#toast').style.setProperty=()=>{};
  // Soglia abbassata per provare la lettura a blocchi con file piccoli.
  run(fs.readFileSync('src/media/import.js','utf8').replace('PDF_WHOLE=48*','PDF_WHOLE=16*'));
  await ctx.addFiles([new File(['test'],'test.txt')],'note');
  assert.equal(pending,0);

  // Un PDF grande si legge a blocchi e si riapre oltre la soglia, senza perdere pagine né lasciare documenti aperti.
  const opened=[];let whole=0;
  class Range{constructor(size){this.size=size}onDataRange(from,bytes){this.got(from,bytes)}}
  const L={GlobalWorkerOptions:{},PDFDataRangeTransport:Range,getDocument(options){
    if(options.data)whole++;
    const read=async()=>{for(let i=0;i<5;i++)await new Promise(ok=>{options.range.got=(from,bytes)=>{assert.equal(bytes.length,4194304);ok()};options.range.requestDataRange(0,4194304)})};
    const task={open:true,destroy:async()=>{task.open=false},promise:Promise.resolve({numPages:12,getPage:async n=>({
      getViewport:()=>({width:1,height:1}),render:()=>({promise:Promise.resolve()}),cleanup(){},
      getTextContent:async()=>{assert(task.open);if(options.range)await read();return {items:[{str:'p'+n}]}}})})};
    opened.push(task);return task
  }};
  ctx.L=L;ctx.setTimeout=setTimeout;ctx.document.createElement=()=>({getContext(){}});
  run('pdfP=Promise.resolve(L)');
  const all=Array.from({length:12},(_,i)=>'p'+(i+1)).join(' ')+' ';
  const big=await ctx.pdfInfo(new Blob([new Uint8Array(17*1048576)]));
  assert.equal(big.text,all);assert.equal(big.partial,false);
  assert.equal(whole,0);assert.equal(opened.length,3);assert(opened.every(t=>!t.open));
  assert.equal((await ctx.pdfInfo(new Blob(['piccolo']))).text,all);assert.equal(whole,1);
  // Indice danneggiato: PDF.js chiede tutto il file, l'app riapre con l'indice ricostruito. Se non riesce, risponde come prima.
  for(const repairable of [true,false]){
    const asked=[],tasks=[];
    const M={PDFDataRangeTransport:Range,getDocument({range}){
      const damaged=range.size===17*1048576,task={open:true,destroy:async()=>{task.open=false}};
      task.promise=new Promise(ok=>{range.got=(from,bytes)=>{asked.push(bytes.length);ok({size:range.size})};setTimeout(()=>range.requestDataRange(0,damaged?range.size:1000),0)});
      tasks.push(task);return task
    }};
    ctx.pdfRepair=async b=>{if(!repairable)throw Error('no');return {size:b.size+9,slice:(a,z)=>b.slice(a,z)}};
    const blob=new Blob([new Uint8Array(17*1048576)]),task=await ctx.pdfOpen(M,blob),doc=await task.promise;
    assert.equal(doc.size,blob.size+(repairable?9:0));assert.deepEqual(asked,[repairable?1000:blob.size]);
    assert.deepEqual(tasks.map(t=>t.open),repairable?[false,true]:[true]);
    if(repairable){await (await ctx.pdfOpen(M,blob)).promise;assert.equal(tasks.length,3)}
  }
  console.log('check_media_events OK')
}
check().catch(e=>{console.error(e);process.exitCode=1});
