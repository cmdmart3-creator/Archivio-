/* Pagine Colore, Numeri e Schermata Home: una alla volta, senza doppioni né scelte tolte. */
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const empty={addEventListener(){},classList:{contains:()=>false},querySelector(){return null},querySelectorAll(){return []},scrollTop:0,innerHTML:''};
const body={...empty,classList:{toggle(){}}},preview={...empty},dock={...empty};
const store={};
const doc={documentElement:{dataset:{},style:{setProperty(){}},classList:{toggle(){}}}};
const context={document:doc,window:null,matchMedia:()=>({matches:false}),localStorage:{getItem:k=>store[k]||null},
  $:s=>({'#custom':{dataset:{}},'#cBody':body,'#cPrev':preview,'#cTitle':{...empty},'#cPreviewDock':dock,'#bCustom':empty,'#cBack':empty,'#list':empty,'#settings':empty})[s]||null,VERSION:101,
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
// Colore: sei combinazioni pronte, nessuna tinta singola finché non se ne crea una.
assert.equal((pages.colors.match(/data-set=/g)||[]).length,6);assert(!pages.colors.includes('class="sws"')&&!pages.colors.includes('data-own='));
vm.runInContext("UI.mix.push({n:'<b>',z:['sky','','#112233']})",context);
assert(page('colors').includes('data-own="0"'));
context.mixDo('new');
assert(body.innerHTML.includes('id="cName"')&&body.innerHTML.includes('id="cAny"'));
for(const key of ['top','mid','low'])assert(body.innerHTML.includes('data-zone="'+key+'"'));
assert(!body.innerHTML.includes('data-k="num"'));   // creando una combinazione restano solo i colori
assert.equal((body.innerHTML.match(/<button type="button" data-v=/g)||[]).length,6);
context.mixCancel();assert(!body.innerHTML.includes('id="cName"'));
// L'anteprima accompagna Colore e numeri; la Home si vede già dietro.
for(const [tab,hidden] of [['colors',false],['home',true]]){page(tab);assert.equal(dock.hidden,hidden,tab)}
assert(pages.home.includes('id="cOrder" aria-pressed="false"'));
context.uiSet('num','tiny');assert(page('colors').includes('data-v="tiny" aria-pressed="true"'));
console.log('check_customization OK');
