/* Transizioni interrotte, richieste asincrone e annullamento di Incolla. */
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const elements=new Map();
function $(id){
  if(!elements.has(id))elements.set(id,{
    style:{},classList:{add(){},remove(){},contains(){return false}},
    addEventListener(type,fn){this['on'+type]=fn},dispatchEvent(){},querySelectorAll:()=>[],querySelector:()=>null,setAttribute(){},focus(){},
    showModal(){this.open=true},close(){this.open=false;this.onclose?.()}
  });
  return elements.get(id)
}
const ctx=vm.createContext({
  $,location:{href:'https://example.test/'},window:$('window'),document:$('document'),
  enabled:()=>true,UI:{home:{loose:true}},filter:'loose',ARCH:false,TRASH:false,CAL:false,navigator:{clipboard:{}},
  URL,Blob,Event,File,setTimeout,clearTimeout,innerWidth:375,innerHeight:800,
  items:new Map(['a','b','c'].map(id=>[id,{id,name:id,kind:'doc'}])),
  exp:[],rememberOpen:it=>ctx.exp.push(it.id),KN:{},fmtSize:()=>'',esc:s=>s,extOf:()=>'',exifLine:()=>'',
  syncRemBtns(){},updOv(){},get:async()=>new Blob(['file']),addFiles(){throw Error('Importazione inattesa')}
});
ctx.document.documentElement=$('html');
const run=s=>vm.runInContext(s,ctx);
for(const module of ['ui/dock','media/viewer','media/gestures','collection/capture']){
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

  ctx.navigator.clipboard.read=()=>new Promise(r=>resolve=r);
  ctx.showPaste();
  const reading=$('#pasteRead').onclick();
  $('#shareText').value='Modifica manuale';
  $('#shareText').oninput();
  resolve([{types:['text/plain'],getType:async()=>new Blob(['Vecchio'])}]);
  await reading;
  assert.equal($('#shareText').value,'Modifica manuale');
  const image=$('#pasteRead').onclick();
  $('#sharePaste').close();
  ctx.showPaste('Nuovo');
  resolve([{types:['image/png'],getType:async()=>new Blob(['Foto'])}]);
  await image;
  assert($('#sharePaste').open);
  assert.equal($('#shareText').value,'Nuovo');
  const fresh=$('#pasteRead').onclick();
  resolve([{types:['text/plain'],getType:async()=>new Blob(['Testo'])}]);
  await fresh;
  assert.equal($('#shareText').value,'Testo');
  // Una copia saltata deve sparire dagli allegati già a fine importazione.
  let pending;
  Object.assign(ctx,{
    PEND:[],NEW:new Set(),uid:()=>1,kindOf:()=>'doc',toast(){},skipDuplicate:async()=>true,
    renderAtt:()=>{pending=run('NP.length')},render:()=>ctx.renderAtt(),
    setTimeout(){},bgPump(){},tgAuto(){}
  });
  $('#toast').style.setProperty=()=>{};
  run(fs.readFileSync('src/media/import.js','utf8'));
  await ctx.addFiles([new File(['test'],'test.txt')],'note');
  assert.equal(pending,0);
  console.log('check_media_events OK')
}
check().catch(e=>{console.error(e);process.exitCode=1});
