/* Pagine Personalizzazione e Schermata Home: una alla volta, senza doppioni né scelte tolte. */
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const empty={addEventListener(){},classList:{contains:()=>false},querySelector(){return null},querySelectorAll(){return []},scrollTop:0,innerHTML:''};
const body={...empty,classList:{toggle(){}}},preview={...empty},dock={...empty};
const store={};
const doc={documentElement:{dataset:{},style:{setProperty(){}},classList:{toggle(){}}}};
const context={document:doc,window:null,matchMedia:()=>({matches:false}),localStorage:{getItem:k=>store[k]||null},
  $:s=>({'#custom':{...empty,dataset:{},style:{},classList:{contains:()=>false,add(){},remove(){},toggle(){}}},'#cBody':body,'#cPrev':preview,'#cMixAct':{},'#cAny':{},'#cTitle':{...empty},'#cPreviewDock':dock,'#bCustom':empty,'#cBack':empty,'#list':empty,'#settings':empty})[s]||null,VERSION:101,
  ico:(name)=>'<svg data-icon="'+name+'"></svg>',esc:x=>x,dash:()=>'<div class="dash"></div>',
  addEventListener(){},finishOrder(){},requestAnimationFrame(){},sqRescan(){},rowSize(){},sched:{sync(){}},flowStill:()=>true,
  featureButtons(){},uiSave(){},render(){},filter:'all',toast(msg,undo){context.lastToast=[msg,undo]}};
context.window=context;vm.createContext(context);
vm.runInContext(fs.readFileSync('src/settings/prepaint.js','utf8'),context);
vm.runInContext('let UI=uiLoad()',context);
vm.runInContext(fs.readFileSync('src/home/sections.js','utf8'),context);
vm.runInContext(fs.readFileSync('src/settings/customize.js','utf8'),context);
const page=tab=>{vm.runInContext("cTab='"+tab+"'",context);context.cRender(true);return body.innerHTML};
const pages=Object.fromEntries(['colors','home'].map(k=>[k,page(k)])),html=Object.values(pages).join('');
for(const k in pages)assert.deepEqual([...pages[k].matchAll(/data-custom-page="([^"]+)"/g)].map(x=>x[1]),[k]);
assert(!html.includes('<details'));
for(const key of ['num','bg.move','home.cards','dash.all','dash.media','dash.file','dash.folder','dash.fav'])assert.equal(html.split('data-k="'+key+'"').length,2,key);
// v204: intensità, colonne, angoli, sfocatura e numero di elementi non si scelgono più; tema, testo e movimenti stanno nelle Impostazioni.
for(const key of ['bg.amount','cols','sq','blur','bg.kind','text','rm','layout','meters'])assert(!html.includes('data-k="'+key+'"'),key);
for(const old of ['data-count=','<select','data-custom-tab','cReset','data-style=','Minimal','Neon','glowIntensity','Fasce','home.favorites','dash.note','home.quick','Accesso rapido'])assert(!html.includes(old),old);
// Colore: sei combinazioni pronte, e Nuova per crearne; i colori si scelgono solo lì.
assert.equal((pages.colors.match(/data-set=/g)||[]).length,6);assert(pages.colors.includes('data-mix="new"')&&!pages.colors.includes('class="sws"')&&!pages.colors.includes('data-mix="edit"'));assert(!pages.colors.includes('data-zone')&&!pages.colors.includes('data-own='));
vm.runInContext("UI.mix.push({n:'<b>',z:['sky','','#112233']})",context);
assert(page('colors').includes('data-own="0"'));
vm.runInContext("bgSet(UI.mix[0].z)",context);assert(page('colors').includes('data-mix="edit"')&&body.innerHTML.includes('data-mix="new"'));
context.mixDo('edit');
assert(body.innerHTML.includes('id="cName"')&&vm.runInContext('cSwatches(ONEWORD)+cSwatches(BASEWORD)',context).split('id="cAny"').length===3);
for(const key of ['all','top','mid','low'])assert(body.innerHTML.includes('data-zone="'+key+'"'));
assert(!body.innerHTML.includes('data-k="num"'));   // modificando una combinazione restano solo i colori
for(const list of ['ONEWORD','BASEWORD'])assert.equal((vm.runInContext('cSwatches('+list+')',context).match(/<button type="button" data-v=/g)||[]).length,6);
context.mixCancel();assert(!body.innerHTML.includes('id="cName"'));
// Tutto: lo stesso colore nelle tre zone, e solo così la combinazione conta come un colore solo.
for(const id of ['ruby','yellow','#2244aa']){
  vm.runInContext("cZone='all';cPaint('"+id+"')",context);
  assert.equal(vm.runInContext('bgNow().join()',context),[id,id,id].join());assert(vm.runInContext('oneColor()',context))
}
vm.runInContext("cZone='low';cPaint('mint')",context);assert.equal(vm.runInContext('bgNow().join()',context),'#2244aa,#2244aa,mint');assert(!vm.runInContext('oneColor()',context));
// Colori in uso ma non salvati (v208): entrano tra le proprie una volta sola, senza toccare le altre.
vm.runInContext("bgSet(sameAll('mint'));mixKeep();mixKeep()",context);
assert.equal(vm.runInContext('UI.mix.length',context),2);assert(page('colors').includes('data-own="1"')&&body.innerHTML.includes('data-mix="edit"'));
// L'anteprima accompagna Personalizzazione; la Home si vede già dietro.
for(const [tab,hidden] of [['colors',false],['home',true]]){page(tab);assert.equal(dock.hidden,hidden,tab)}
assert(pages.home.includes('id="cOrder" aria-pressed="false"'));
context.uiSet('num','tiny');assert(page('colors').includes('data-v="tiny" aria-pressed="true"'));
console.log('check_customization OK');
