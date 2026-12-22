/* Navigazione semplice e assenza di doppioni per i controlli della personalizzazione. */
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const empty={addEventListener(){},querySelector(){return null},querySelectorAll(){return []},scrollTop:0,innerHTML:''};
const body={...empty,classList:{toggle(){}}},preview={...empty},tabs={...empty},dock={...empty},noteRow={},info={...empty},ver={...empty};
const store={};
const doc={documentElement:{dataset:{},style:{setProperty(){}},classList:{toggle(){}}}};
const context={document:doc,window:null,matchMedia:()=>({matches:false}),localStorage:{getItem:k=>store[k]||null},
  $:s=>({'#custom':{dataset:{}},'#cBody':body,'#cPrev':preview,'#cTabs':tabs,'#cPreviewDock':dock,'#bCustom':empty,'#cBack':empty,'#list':empty,'#cSchedNote':noteRow,'#pInfoBody':empty,'#infoControls':info,'#vVer':ver})[s]||null,VERSION:101,
  ico:(name)=>'<svg data-icon="'+name+'"></svg>',esc:x=>x,dash:()=>'<div class="dash"></div>',
  fList:()=>[{id:'test',name:'Casa'}],
  addEventListener(){},finishOrder(){},requestAnimationFrame(){},sqRescan(){},rowSize(){},
  featureButtons(){},uiSave(){},render(){},filter:'all',toast(msg,undo){context.lastToast=[msg,undo]}};
context.window=context;vm.createContext(context);
vm.runInContext(fs.readFileSync('src/settings/prepaint.js','utf8'),context);
vm.runInContext('let UI=uiLoad()',context);
vm.runInContext(fs.readFileSync('src/home/sections.js','utf8'),context);
vm.runInContext(fs.readFileSync('src/settings/customize.js','utf8'),context);
context.cRender(true);
const html=body.innerHTML;
assert.deepEqual([...html.matchAll(/data-custom-page="([^"]+)"/g)].map(x=>x[1]),['style','colors','numbers','home','app']);
assert(!html.includes('<details'));
assert(!html.includes('data-v="aurora"')&&!html.includes('data-v="mosaico"'));
assert(html.includes('data-v="classic"')&&html.includes('data-v="schedario"')&&!html.includes('data-v="fasce"'));
assert(preview.innerHTML.includes('data-sec="rem"'));
assert(!dock.hidden);
assert(!html.includes('data-k="meters"'));
for(const key of ['layout','num','glowMotion','cols','sq','home.cards','dash.all','dash.media','dash.file','dash.note','dash.folder'])assert(html.includes('data-k="'+key+'"'),key);
assert.equal((html.match(/data-k="home.cards"/g)||[]).length,1);
// Testo, sfocatura e movimenti si regolano solo in Info e accessibilità.
for(const key of ['text','blur','rm'])assert(!html.includes('data-k="'+key+'"'),key);
context.infoRender();
for(const key of ['text','blur','rm'])assert(info.innerHTML.includes('data-k="'+key+'"'),key);
assert.equal(ver.textContent,'Archivio · versione 101');
// v150: un solo stile dei riquadri, nessun residuo degli altri.
for(const old of ['data-style=','Minimal','Neon','Stile dei riquadri','Intensità','Spessore del contorno','Fasce','numScan'])assert(!html.includes(old),old);
// Modalità Riordina.
assert(html.includes('id="cOrder" aria-pressed="false"'));
for(const key of ['due','soon','resume','favorites','photos','recent','quick'])assert(html.includes('data-count="'+key+'"'));
assert(html.includes('id="quickChoices" class="cBlock" hidden'));
context.uiSet('home.quick',true);
context.uiSet('limits.quick',4);
context.cRender();
assert(body.innerHTML.includes('id="quickChoices" class="cBlock">'));
assert(body.innerHTML.includes('data-shortcut="f:test"'));
assert(body.innerHTML.includes('<option value="4" selected>4</option>'));
assert(html.includes('id="cSelN"')&&html.includes('id="cReset"'));
for(const key of ['all','media','file','note','rem','folder'])assert(html.includes('data-sec="'+key+'"'));
for(const tab of ['colors','numbers']){context.cSwitchTab(tab);assert(!dock.hidden,tab)}
context.cSwitchTab('home');assert(dock.hidden);context.cRender();
assert(body.innerHTML.includes('data-custom-page="home">'));
context.cSwitchTab('app');assert(dock.hidden);context.cSwitchTab('style');assert(!dock.hidden);
assert(noteRow.hidden);
context.uiSet('layout','schedario');context.uiSet('num','tiny');context.uiSet('glowMotion','quick');
context.cRender();
for(const v of ['schedario','tiny','quick'])assert(body.innerHTML.includes('data-v="'+v+'" aria-pressed="true"'));
assert(!noteRow.hidden);
console.log('check_customization OK');
