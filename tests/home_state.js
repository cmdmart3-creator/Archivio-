/* Preferenze pregresse, ordine del visore e selezione al cambio di sezioni. */
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const items=new Map([['doc',{id:'doc',kind:'text'}],['foto',{id:'foto',kind:'image'}]]);
const store={
  'archivio.ui':JSON.stringify({home:{order:['recent','photos'],resume:true},
    limits:{recent:7},cols:[5],text:'1.1',c:{file:'sky',media:'inesistente'}}),
  'archivio.resume':JSON.stringify(['foto','foto'])
};
let count;
const ctx={
  window:null,localStorage:{getItem:k=>store[k]},$:()=>({addEventListener(){}}),
  document:{documentElement:{style:{setProperty(){}},dataset:{},classList:{toggle(){}}}},
  items,liveItems:()=>[...items.values()],live:()=>true,isMedia:i=>i.kind==='image',isFile:()=>false,
  dueBar:()=>'',dash:()=>'',chev:()=>'',ARCH:false,TRASH:false,NEW:new Set(),tile:i=>i.id,row:i=>i.id,esc:s=>s,ico:()=>'',
  thumbs:new Map(),itemTitle:i=>i.id,extOf:()=>'',selc:()=>'',pop:()=>'',mk:()=>'',
  ORDER:{},SEL:{on:true,ids:new Set(items.keys())},selCount:()=>{count=ctx.SEL.ids.size}
};
ctx.window=ctx;ctx.memoOf=i=>i.memo||'';vm.createContext(ctx);
for(const file of ['settings/prepaint','library/cards','home/sections']){
  vm.runInContext(fs.readFileSync('src/'+file+'.js','utf8'),ctx)
}
ctx.UI=ctx.uiLoad();
assert.equal(ctx.UI.cols,3);for(const n of [2,3,4,5,6]){store['archivio.ui']=JSON.stringify({cols:n});assert.equal(ctx.uiLoad().cols,n)}for(const n of [1,7,'x']){store['archivio.ui']=JSON.stringify({cols:n});assert.equal(ctx.uiLoad().cols,3)}
assert.equal(ctx.UI.text,1.1);
assert.equal(ctx.UI.c.file,'sky');assert.equal(ctx.UI.c.media,'violet');
assert(!('limits' in ctx.UI));assert.equal(ctx.homeLimit('recent'),8);
assert.deepEqual([...ctx.recentIds()],['foto']);
const render=()=>ctx.homeView([...items.values()]);
render();assert.deepEqual([...ctx.ORDER.list],['doc','foto']);
ctx.UI.home.order.reverse();render();assert.deepEqual([...ctx.ORDER.list],['foto','doc']);
ctx.UI.home.photos=false;render();assert.equal(count,2); // Foto ancora in Riprendi
ctx.UI.home.resume=false;render();assert.equal(count,2); // e in Aggiunti di recente, che senza Media recenti mostra tutto
for(let i=0;i<10;i++)items.set('n'+i,{id:'n'+i,kind:'text'});
render();assert.equal(ctx.ORDER.list.length,8);   // quantità fissa
for(let i=0;i<10;i++)items.delete('n'+i);items.delete('foto');render();
assert.equal(count,1);assert.deepEqual([...ctx.SEL.ids],['doc']);
// v198: un elenco chiuso tiene il titolo ma non i suoi elementi, né nel visore né nella selezione.
assert.deepEqual([...ctx.UI.shut],[]);
ctx.UI.shut=['recent'];const closed=render();
assert(closed.includes('data-shut="recent" aria-expanded="false"')&&closed.includes('Aggiunti di recente')&&!closed.includes('class="group"'));
assert.deepEqual([...ctx.ORDER.list],[]);assert.equal(count,0);
ctx.UI.shut=[];assert(render().includes('aria-expanded="true"'));assert.deepEqual([...ctx.ORDER.list],['doc']);
for(const [saved,want] of [[['recent','cards','x'],['recent']],['recent',[]],[null,[]]]){
  store['archivio.ui']=JSON.stringify({shut:saved});assert.deepEqual([...ctx.uiLoad().shut],want)
}
console.log('check_home_state_logic OK');
