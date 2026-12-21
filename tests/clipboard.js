/* Gestione dell'importazione dagli appunti senza dipendere da un browser. */
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const elements=new Map(),saved=[],notes=[],messages=[];
function $(id){
  if(!elements.has(id))elements.set(id,{
    addEventListener(type,fn){this['on'+type]=fn},
    showModal(){this.open=true},close(){this.open=false},
    setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]},click(){this.clicked=true}
  });
  return elements.get(id)
}
const png=new Blob(['img'],{type:'image/png'}),jpg=new Blob(['jpg'],{type:'image/jpeg'}),pdf=new Blob(['%PDF'],{type:'application/pdf'});
const blobs={'image/png':png,'image/jpeg':jpg,'application/pdf':pdf};
let n=0;
const ctx=vm.createContext({$,document:$('document'),navigator:{clipboard:{}},File,Blob,Date,setTimeout,
  ARCH:false,TRASH:false,CAL:false,filter:'all',FOLDERS:new Map([['folder',{id:'folder'}]]),
  items:new Map(),NEW:new Set(),PEND:[],NP:[],db:{},busy:()=>false,uid:()=>'id'+(++n),render(){},
  fNew:()=>ctx.filter.startsWith('f:')?{folderId:ctx.filter.slice(2)}:{},
  put:async(store,v)=>notes.push({...v,view:ctx.filter}),
  goView(f){ctx.filter=f},newFolder(){ctx.folderCreated=true},openNote(){ctx.noteOpened=true},
  toast(m){messages.push(m)}
});
vm.runInContext(fs.readFileSync('src/media/import.js','utf8'),ctx);
// Sostituisce solo il normale importatore; si verifica la consegna dei File alla pipeline.
ctx.addFiles=files=>saved.push({files,view:ctx.filter});
const button=$('#importClipboard'),menu=$('#importMenu');
const clickAdd=()=>$('#bAdd').onclick();
const clip=(...types)=>({types,getType:async t=>blobs[t]||new Blob([t==='text/uri-list'?'#c\nhttps://a.it':'ciao'],{type:t})});
const tick=()=>new Promise(r=>setTimeout(r,0));
async function check(){
  let calls=0;
  ctx.navigator.clipboard.read=async()=>{calls++;return [clip('text/plain','image/png','image/jpeg')]};
  clickAdd();assert(menu.open);assert.equal(calls,0);
  // Una sola voce per i file: il selettore di iOS mostra già foto, fotocamera e File.
  assert.equal($('#importAll').hidden,false);assert.equal($('#importMedia').hidden,true);assert.equal($('#importDocuments').hidden,true);
  await button.onclick();assert.equal(calls,1);assert(!menu.open);
  assert.equal(saved.length,1);assert.equal(saved[0].files.length,1);assert.equal(saved[0].files[0].type,'image/png');
  assert.equal(await saved[0].files[0].text(),'img');
  ctx.filter='f:folder';clickAdd();ctx.navigator.clipboard.read=async()=>[clip('image/jpeg'),clip('image/png')];
  await button.onclick();assert.equal(saved[1].view,'f:folder');assert.equal(saved[1].files.length,2);
  assert.match(saved[1].files[0].name,/\.jpg$/);assert.match(saved[1].files[1].name,/\.png$/);
  // Appunti vuoti: il menu resta aperto con un messaggio.
  clickAdd();ctx.navigator.clipboard.read=async()=>[];await button.onclick();assert(menu.open);assert.match($('#importStatus').textContent,/appunti sono vuoti/);
  // Il testo diventa subito una nota nella stessa destinazione.
  ctx.navigator.clipboard.read=async()=>[clip('text/plain')];await button.onclick();await tick();
  assert(!menu.open);assert.equal(notes.length,1);assert.equal(notes[0].body,'ciao');assert.equal(notes[0].folderId,'folder');assert.equal(notes[0].kind,'note');
  // Solo un link (text/uri-list): i commenti vengono tolti.
  clickAdd();ctx.navigator.clipboard.read=async()=>[clip('text/uri-list')];await button.onclick();await tick();
  assert.equal(notes[1].body,'https://a.it');assert.match(messages.at(-1),/Link salvato/);
  // Un PDF esposto dagli appunti diventa un file.
  clickAdd();ctx.navigator.clipboard.read=async()=>[clip('text/plain','application/pdf')];await button.onclick();
  assert.equal(saved.length,3);assert.equal(saved[2].files[0].type,'application/pdf');assert.match(saved[2].files[0].name,/\.pdf$/);
  // Permesso negato: nessun campo di testo, solo un messaggio.
  clickAdd();ctx.navigator.clipboard.read=async()=>{throw Error('NotAllowed')};await button.onclick();
  assert(menu.open);assert.match($('#importStatus').textContent,/non consentito/);
  // Incolla nativo (⌘V) nel menu: qualsiasi file o testo.
  let defaultPrevented=false;menu.onpaste({preventDefault(){defaultPrevented=true},stopPropagation(){},clipboardData:{files:[],items:[{kind:'file',type:'application/pdf',getAsFile:()=>new File([pdf],'doc.pdf',{type:'application/pdf'})}]}});
  assert(defaultPrevented);assert.equal(saved.length,4);assert.equal(saved[3].files[0].name,'doc.pdf');assert(!menu.open);
  clickAdd();menu.onpaste({preventDefault(){},stopPropagation(){},clipboardData:{files:[],items:[],getData:()=>'testo'}});await tick();
  assert(!menu.open);assert.equal(notes.at(-1).body,'testo');
  // Una lettura lenta annullata non viene riusata dopo una riapertura.
  clickAdd();let resolve;ctx.navigator.clipboard.read=()=>new Promise(r=>resolve=r);const old=button.onclick();
  assert(button.disabled);$('#importCancel').onclick();clickAdd();assert(!button.disabled);
  resolve([clip('image/png')]);await old;assert(menu.open);assert.equal(saved.length,4);
  // Senza read si usa readText; senza Clipboard API un messaggio.
  ctx.navigator.clipboard={readText:async()=>'solo testo'};await button.onclick();await tick();assert.equal(notes.at(-1).body,'solo testo');
  clickAdd();ctx.navigator.clipboard=undefined;await button.onclick();assert.match($('#importStatus').textContent,/non consente/);
  // In File una foto incollata passa a Foto, un testo a Note.
  $('#importCancel').onclick();ctx.filter='file';clickAdd();assert($('#importMedia').hidden);assert(!$('#importDocuments').hidden);assert($('#importAll').hidden);
  ctx.navigator.clipboard={read:async()=>[clip('image/png')]};await button.onclick();assert.equal(saved.at(-1).view,'media');assert.equal(ctx.filter,'media');
  ctx.filter='file';clickAdd();ctx.navigator.clipboard.read=async()=>[clip('text/plain')];await button.onclick();await tick();assert.equal(ctx.filter,'note');
  // Le voci dei file usano gli accept della sezione.
  ctx.filter='media';clickAdd();assert(!$('#importMedia').hidden);assert($('#importDocuments').hidden);$('#importMedia').onclick();assert.equal($('#fin').accept,'image/*,video/*');assert($('#fin').clicked);assert(!menu.open);
  ctx.filter='file';clickAdd();$('#importDocuments').onclick();assert(!$('#fin').accept.includes('image'));assert($('#fin').accept.includes('.pdf'));
  ctx.filter='all';clickAdd();$('#importAll').onclick();assert.equal($('#fin').accept,undefined);
  // Incolla da tastiera fuori dal menu, senza campi attivi.
  const before=saved.length;
  ctx.document.onpaste({defaultPrevented:false,target:{closest:()=>null},preventDefault(){},clipboardData:{files:[new File([png],'image.png',{type:'image/png'})],items:[]}});
  assert.equal(saved.length,before+1);assert.match(saved.at(-1).files[0].name,/^Foto-incollata/);
  ctx.document.onpaste({defaultPrevented:false,target:{closest:()=>({})},preventDefault(){},clipboardData:{files:[new File([png],'x.png',{type:'image/png'})],items:[]}});
  assert.equal(saved.length,before+1);
  ctx.filter='f:folder';clickAdd();ctx.FOLDERS.delete('folder');ctx.navigator.clipboard.read=async()=>[clip('image/png')];await button.onclick();assert(!menu.open);assert.match(messages.at(-1),/Destinazione cambiata/);
  ctx.filter='folders';clickAdd();assert(ctx.folderCreated);assert(!menu.open);
  ctx.filter='note';clickAdd();assert(ctx.noteOpened);assert(!menu.open);
  console.log('check_clipboard OK')
}
check().catch(e=>{console.error(e);process.exitCode=1});
