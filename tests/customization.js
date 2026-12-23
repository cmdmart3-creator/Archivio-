/* Navigazione semplice e assenza di doppioni per i controlli della personalizzazione. */
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const empty={addEventListener(){},querySelector(){return null},querySelectorAll(){return []},scrollTop:0,innerHTML:''};
const body={...empty,classList:{toggle(){}}},preview={...empty},tabs={...empty},dock={...empty},info={...empty},ver={...empty};
const store={};
const doc={documentElement:{dataset:{},style:{setProperty(){}},classList:{toggle(){}}}};
const context={document:doc,window:null,matchMedia:()=>({matches:false}),localStorage:{getItem:k=>store[k]||null},
  $:s=>({'#custom':{dataset:{}},'#cBody':body,'#cPrev':preview,'#cTabs':tabs,'#cPreviewDock':dock,'#bCustom':empty,'#cBack':empty,'#list':empty,'#pInfoBody':empty,'#infoControls':info,'#vVer':ver})[s]||null,VERSION:101,
  ico:(name)=>'<svg data-icon="'+name+'"></svg>',esc:x=>x,dash:()=>'<div class="dash"></div>',
  addEventListener(){},finishOrder(){},requestAnimationFrame(){},sqRescan(){},rowSize(){},flowStill:()=>true,
  featureButtons(){},uiSave(){},render(){},filter:'all',toast(msg,undo){context.lastToast=[msg,undo]}};
context.window=context;vm.createContext(context);
vm.runInContext(fs.readFileSync('src/settings/prepaint.js','utf8'),context);
vm.runInContext('let UI=uiLoad()',context);
vm.runInContext(fs.readFileSync('src/home/sections.js','utf8'),context);
vm.runInContext(fs.readFileSync('src/settings/customize.js','utf8'),context);
context.cRender(true);
const html=body.innerHTML;
assert.deepEqual([...html.matchAll(/data-custom-page="([^"]+)"/g)].map(x=>x[1]),['colors','numbers','home','app']);
assert(!html.includes('<details'));
assert(!html.includes('data-v="aurora"')&&!html.includes('data-v="mosaico"'));
assert(!html.includes('data-k="layout"')&&!html.includes('data-v="classic"'));
assert(!dock.hidden);
assert(!html.includes('data-k="meters"'));
for(const key of ['num','cols','sq','home.cards','dash.all','dash.media','dash.file','dash.folder','dash.fav'])assert(html.includes('data-k="'+key+'"'),key);
assert.equal((html.match(/data-k="home.cards"/g)||[]).length,1);
// Testo, sfocatura e movimenti si regolano solo in Info e accessibilità.
for(const key of ['text','blur','rm'])assert(!html.includes('data-k="'+key+'"'),key);
context.infoRender();
for(const key of ['text','blur','rm'])assert(info.innerHTML.includes('data-k="'+key+'"'),key);
for(const v of ['auto','off','on'])assert(info.innerHTML.includes('data-v="'+v+'"'),v);
assert.equal(ver.textContent,'Archivio · versione 101');
// v150: un solo stile dei riquadri, nessun residuo degli altri.
for(const old of ['data-style=','Minimal','Neon','Stile dei riquadri','glowIntensity','Spessore del contorno','Fasce','numScan','glowMotion'])assert(!html.includes(old),old);
// Modalità Riordina.
assert(html.includes('id="cOrder" aria-pressed="false"'));
for(const key of ['resume','photos','recent'])assert(html.includes('data-count="'+key+'"'));
// v183: Preferiti è un riquadro, non più una sezione; le note autonome non hanno più un riquadro.
for(const old of ['home.favorites','data-count="favorites"','dash.note'])assert(!html.includes(old),old);
context.uiSet('limits.recent',4);
context.cRender();
// v164: Accesso rapido non c'è più.
for(const old of ['quickChoices','data-shortcut','home.quick','Accesso rapido'])assert(!body.innerHTML.includes(old),old);
assert(body.innerHTML.includes('<option value="4" selected>4</option>'));
assert(html.includes('id="cReset"'));
for(const key of ['top','mid','low'])assert(html.includes('data-zone="'+key+'"'));
assert(html.includes('data-k="bg.amount"')&&!html.includes('data-sec='));
for(const tab of ['colors','numbers']){context.cSwitchTab(tab);assert(!dock.hidden,tab)}
context.cSwitchTab('home');assert(dock.hidden);context.cRender();
assert(body.innerHTML.includes('data-custom-page="home">'));
context.cSwitchTab('app');assert(dock.hidden);context.cSwitchTab('colors');assert(!dock.hidden);
context.uiSet('num','tiny');
context.cRender();
for(const v of ['tiny'])assert(body.innerHTML.includes('data-v="'+v+'" aria-pressed="true"'));
console.log('check_customization OK');
