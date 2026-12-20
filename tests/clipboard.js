/* Gestione dell'importazione dagli appunti senza dipendere da un browser. */
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const elements=new Map(),saved=[],messages=[];
function $(id){
  if(!elements.has(id))elements.set(id,{
    addEventListener(type,fn){this['on'+type]=fn},
    showModal(){this.open=true},close(){this.open=false},
    setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]},click(){this.clicked=true}
  });
  return elements.get(id)
}
const png=new Blob(['img'],{type:'image/png'}),jpg=new Blob(['jpg'],{type:'image/jpeg'});
const ctx=vm.createContext({$,document:$('document'),navigator:{clipboard:{}},File,Blob,Date,
  ARCH:false,TRASH:false,CAL:false,filter:'all',FOLDERS:new Map([['folder',{id:'folder'}]]),
  goView(f){ctx.filter=f},newFolder(){ctx.folderCreated=true},openNote(){ctx.noteOpened=true},
  toast(m){messages.push(m)}
});
vm.runInContext(fs.readFileSync('src/media/import.js','utf8'),ctx);
// Sostituisce solo il normale importatore; si verifica la consegna dei File alla pipeline.
ctx.addFiles=files=>saved.push({files,view:ctx.filter});
const button=$('#importClipboard'),menu=$('#importMenu');
const clickAdd=()=>$('#bAdd').onclick();
const clip=(...types)=>({types,getType:async t=>t==='image/png'?png:jpg});
async function check(){
  let calls=0;
  ctx.navigator.clipboard.read=async()=>{calls++;return [clip('text/plain','image/png','image/jpeg')]};
  clickAdd();assert(menu.open);assert.equal(calls,0);
  assert.equal($('#importMedia').hidden,false);assert.equal($('#importDocuments').hidden,false);
  await button.onclick();assert.equal(calls,1);assert(!menu.open);
  assert.equal(saved.length,1);assert.equal(saved[0].files.length,1);assert.equal(saved[0].files[0].type,'image/png');
  assert.equal(await saved[0].files[0].text(),'img');
  ctx.filter='f:folder';clickAdd();ctx.navigator.clipboard.read=async()=>[clip('image/jpeg'),clip('image/png')];
  await button.onclick();assert.equal(saved[1].view,'f:folder');assert.equal(saved[1].files.length,2);
  assert.match(saved[1].files[0].name,/\.jpg$/);assert.match(saved[1].files[1].name,/\.png$/);
  clickAdd();ctx.navigator.clipboard.read=async()=>[];await button.onclick();assert(menu.open);assert.match($('#importStatus').textContent,/Nessuna immagine/);
  ctx.navigator.clipboard.read=async()=>[{types:['text/plain'],getType:async()=>{throw Error('Non leggere testo')}}];await button.onclick();assert.equal(saved.length,2);
  ctx.navigator.clipboard.read=async()=>{throw Error('NotAllowed')};await button.onclick();assert(!$('#pasteImageBox').hidden);
  let defaultPrevented=false;menu.onpaste({preventDefault(){defaultPrevented=true},clipboardData:{files:[],items:[{kind:'file',type:'image/png',getAsFile:()=>new File([png],'p.png',{type:'image/png'})}]}});
  assert(defaultPrevented);assert.equal(saved.length,3);assert.equal(saved[2].view,'f:folder');assert(!menu.open);
  clickAdd();let resolve;ctx.navigator.clipboard.read=()=>new Promise(r=>resolve=r);const old=button.onclick();
  assert(button.disabled);$('#importCancel').onclick();clickAdd();assert(!button.disabled);
  resolve([clip('image/png')]);await old;assert(menu.open);assert.equal(saved.length,3);
  ctx.navigator.clipboard=undefined;await button.onclick();assert(!$('#pasteImageBox').hidden);
  $('#importCancel').onclick();ctx.filter='file';clickAdd();assert($('#importMedia').hidden);assert(!$('#importDocuments').hidden);
  ctx.navigator.clipboard={read:async()=>[clip('image/png')]};await button.onclick();assert.equal(saved[3].view,'media');assert.equal(ctx.filter,'media');
  clickAdd();assert(!$('#importMedia').hidden);assert($('#importDocuments').hidden);$('#importMedia').onclick();assert.equal($('#fin').accept,'image/*,video/*');assert($('#fin').clicked);assert(!menu.open);
  ctx.filter='f:folder';clickAdd();ctx.FOLDERS.delete('folder');await button.onclick();assert(!menu.open);assert.match(messages.at(-1),/Destinazione cambiata/);
  ctx.filter='folders';clickAdd();assert(ctx.folderCreated);assert(!menu.open);
  ctx.filter='note';clickAdd();assert(ctx.noteOpened);assert(!menu.open);
  console.log('check_clipboard OK')
}
check().catch(e=>{console.error(e);process.exitCode=1});
