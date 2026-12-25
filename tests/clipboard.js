/* Pulsante + e incolla da tastiera senza dipendere da un browser. */
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const elements=new Map(),saved=[],notes=[],messages=[];
function $(id){
  if(!elements.has(id))elements.set(id,{
    addEventListener(type,fn){this['on'+type]=fn},
    setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]},click(){this.clicked=true}
  });
  return elements.get(id)
}
const png=new Blob(['img'],{type:'image/png'}),pdf=new Blob(['%PDF'],{type:'application/pdf'});
let n=0;
const ctx=vm.createContext({$,document:$('document'),File,Blob,Date,setTimeout,
  ARCH:false,TRASH:false,filter:'all',FOLDERS:new Map([['folder',{id:'folder'}]]),
  items:new Map(),NEW:new Set(),PEND:[],NP:[],BOOTED:true,busy:()=>false,uid:()=>'id'+(++n),render(){},
  fNew:()=>ctx.filter.startsWith('f:')?{folderId:ctx.filter.slice(2)}:{},
  put:async(store,v)=>notes.push({...v,view:ctx.filter}),
  goView(f){ctx.filter=f},
  toast(m){messages.push(m)}
});
vm.runInContext(fs.readFileSync('src/media/import.js','utf8'),ctx);
// Sostituisce solo il normale importatore; si verifica la consegna dei File alla pipeline.
ctx.addFiles=files=>saved.push({files,view:ctx.filter});
const clickAdd=()=>{$('#fin').clicked=false;$('#bAdd').onclick()};
const tick=()=>new Promise(r=>setTimeout(r,0));
function paste({files=[],items=[],text='',field=false}={}){
  let prevented=false;
  ctx.document.onpaste({defaultPrevented:false,target:{closest:()=>field?{}:null},preventDefault(){prevented=true},clipboardData:{files,items,getData:()=>text}});
  return prevented
}
async function check(){
  // Il + apre subito il selettore con gli accept della sezione.
  clickAdd();assert($('#fin').clicked);assert.equal($('#fin').accept,undefined);
  ctx.filter='media';clickAdd();assert($('#fin').clicked);assert.equal($('#fin').accept,'image/*,video/*');
  ctx.filter='file';clickAdd();assert($('#fin').clicked);assert.equal($('#fin').accept,undefined);
  ctx.filter='f:folder';clickAdd();assert($('#fin').clicked);assert.equal($('#fin').accept,undefined);
  ctx.filter='folders';clickAdd();assert($('#fin').clicked);assert.equal($('#fin').accept,undefined);
  // Le foto senza un nome proprio ne ricevono uno; i file mantengono il loro.
  ctx.filter='all';assert(paste({files:[new File([png],'image.png',{type:'image/png'})]}));
  assert.equal(saved.length,1);assert.match(saved[0].files[0].name,/^Foto-incollata.*\.png$/);assert.equal(await saved[0].files[0].text(),'img');
  paste({items:[{kind:'file',type:'application/pdf',getAsFile:()=>new File([pdf],'doc.pdf',{type:'application/pdf'})}]});
  assert.equal(saved.length,2);assert.equal(saved[1].files[0].name,'doc.pdf');
  // Testo e link diventano file di testo nella stessa destinazione, non più note.
  ctx.filter='f:folder';paste({text:'ciao'});await tick();
  assert.equal(saved.length,3);assert.match(saved[2].files[0].name,/^Testo-incollato.*\.txt$/);assert.equal(await saved[2].files[0].text(),'ciao');assert.equal(saved[2].view,'f:folder');
  // In File una foto passa a Foto e in Foto un documento o un testo passa a File.
  ctx.filter='file';paste({files:[new File([png],'a.png',{type:'image/png'})]});assert.equal(saved.at(-1).view,'media');
  ctx.filter='media';paste({files:[new File([pdf],'b.pdf',{type:'application/pdf'})]});assert.equal(saved.at(-1).view,'file');
  ctx.filter='media';paste({text:'testo'});await tick();assert.equal(saved.at(-1).view,'file');assert.equal(notes.length,0);
  // Appunti vuoti, campi di testo, finestre aperte: nessuna azione.
  const before=[saved.length,notes.length],photo={files:[new File([png],'x.png',{type:'image/png'})]};
  ctx.filter='all';assert(!paste());assert(!paste({...photo,field:true}));
  ctx.busy=()=>true;assert(!paste(photo));ctx.busy=()=>false;
  await tick();assert.deepEqual([saved.length,notes.length],before);
  // Dalla v208 anche in Cartelle si aggiungono file.
  ctx.filter='folders';assert(paste(photo));assert.equal(saved.length,before[0]+1);
  console.log('check_clipboard OK')
}
check().catch(e=>{console.error(e);process.exitCode=1});
