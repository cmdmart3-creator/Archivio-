/* Azioni su selezioni e allegati. Nessun accesso al dispositivo. */
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const nodes=new Map(),storage=new Map(),messages=[],sent=[];
function $(id){
  if(!nodes.has(id))nodes.set(id,{addEventListener(key,fn){this[key]=fn},classList:{remove(){},add(){}}});
  return nodes.get(id)
}
const ctx=vm.createContext({EN:false,LC:'it-IT',$,Blob,File,DOMException,document:{body:$('body'),getElementById:$,addEventListener(){}},
  localStorage:{getItem:k=>storage.get(k)??null},navigator:{canShare:()=>true,share:async({files})=>sent.push(files)},
  flowStill:()=>true,toast:m=>messages.push(m),render(){},setTimeout(){},fList:()=>[{id:'old'}],FKEY:'folders',FOLDERS:new Map()});
const run=s=>vm.runInContext(s,ctx);
const src=name=>fs.readFileSync('src/'+name+'.js','utf8');
for(const name of ['core/storage','ui/dock','library/rows','library/swipe','library/selection','library/trash','folders/dialogs'])run(src(name));
run(src('core/helpers').match(/^const plainLine[\s\S]*?^function firstLines[\s\S]*?^const itemTitle[^\n]*/m)[0]);
run(src('backup/export').match(/^function fitsBlob[^\n]*/m)[0]);
async function check(){
  assert.equal(run('availableFolders().size'),0);
  storage.set('folders','[{"id":"ok"},{"id":"old","del":1}]');
  assert.deepEqual([...run('availableFolders()')],['ok']);
  const note={id:'n',kind:'note',body:'Prova'},file={id:'f',kind:'text',name:'test.txt',size:3};
  ctx.items=run('items');ctx.items.set('n',note);ctx.items.set('f',file);
  run("SEL.on=true;SEL.ids=new Set(['n','f'])");
  for(const blob of [undefined,new Blob(['ab']),new Blob(['abc'])]){
    ctx.tx=async()=>blob;
    await $('#sShare').click();
    assert.equal($('#sShare').disabled,false);
    assert.equal(sent.length,blob?.size===3?1:0)
  }
  assert.equal(messages.length,2);
  assert.deepEqual(Array.from(sent[0],x=>x.name),['Prova.txt','test.txt']);
  const attachment={...file,id:'a',note:'n'},rows=[note,attachment];
  ctx.onRead=(result,callback)=>callback(result);
  ctx.tx=async(store,mode,write)=>write({getAll:()=>rows,getAllKeys:()=>rows.map(r=>r.id),get:id=>rows.find(r=>r.id===id),put(){}});
  await assert.rejects(ctx.changeTrash(['n'],true),{name:'ConflictError'});
  assert.equal(ctx.items.get('n').trashedAt,undefined);
  ctx.items.set('a',attachment);
  const changed=await ctx.changeTrash(['n'],true);
  assert.equal(changed.length,2);
  assert.equal(changed[0].trashedAt,changed[1].trashedAt);
  const stale={r:{isConnected:false}};
  ctx.stale=stale;
  run('SWO=stale');
  $('list').pointerdown({target:{closest:()=>null}});
  assert.equal(run('SWO'),null);
  Object.assign(ctx,{window:{addEventListener(){}},LS:storage,storageSize:String,enabled:()=>true,idle:()=>true,
    clearTimeout(){},IMPORTING:false,BKRUN:false,TGRUN:false});
  run(src('health/health'));
  ctx.items.set('a',{...attachment,note:'f'});
  const keys={items:['a','f','n'],blobs:['a','f'],thumbs:[]};
  ctx.tx=async(store,mode,read)=>read({objectStore:k=>({getAllKeys:()=>keys[k]})});
  await ctx.quickHealth();
  assert.equal(JSON.parse(storage.get('archivio.quickHealth')).attachments,1);
  console.log('Cartelle, condivisione multipla, allegati, swipe e controllo rapido OK')
}
check().catch(e=>{console.error(e);process.exitCode=1});
