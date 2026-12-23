/* Condivisione e ricerca delle note senza servizi esterni. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const els=new Map(),events={},shared=[],messages=[];
function $(id){
  if(!els.has(id))els.set(id,{addEventListener(type,fn){events[id+type]=fn}});
  return els.get(id)
}
const note={id:'n',kind:'note',body:'Pratica'};
const files=[{id:'a',name:'primo.txt'},{id:'b',name:'secondo.txt'}];
const blobs=new Map(files.map(f=>[f.id,new Blob([f.name])]));
const ctx=vm.createContext({
  $,File,window:$('window'),document:{...$('document'),querySelector:$,querySelectorAll:()=>[]},MutationObserver:class{observe(){}},
  navigator:{canShare:data=>!!data.files?.length,share:async data=>shared.push(data)},
  NP:[],attOf:()=>files,get:async(_,id)=>blobs.get(id),toast:(...args)=>messages.push(args),
  db:{},liveItems:()=>[note],render(){},
  KN:{},memoOf:i=>i.memo||'',norm:s=>s.toLowerCase(),location:{}
});
const run=s=>vm.runInContext(s,ctx);
for(const name of ['notes/editor','search/search']){
  run(fs.readFileSync('src/'+name+'.js','utf8'))
}
async function test(){
  run("nSession={};nId='n'");
  assert.match(ctx.searchText(note),/pratica/);
  $('#nbody').value=note.body;
  const share=events['#nShareclick'];
  await share();
  assert.equal(shared.length,1);
  assert.equal(shared[0].files.length,2);
  assert.equal(await shared[0].files[1].text(),'secondo.txt');
  blobs.delete('b');
  await share();
  assert.equal(shared.length,1);
  assert.equal(messages.at(-1)[3],'Solo testo');
  await messages.at(-1)[1]();
  assert.equal(shared[1].text,note.body);
  assert.equal(shared[1].files,undefined);
  ctx.NP.push({note:'n'});
  await share();
  assert.match(messages.at(-1)[0],/caricamento/);
  assert.equal(shared.length,2);
  console.log('Condivisione e ricerca note OK')
}
test().catch(err=>{console.error(err);process.exitCode=1});
