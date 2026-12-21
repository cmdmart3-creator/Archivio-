/* Navigazione semplice e assenza di doppioni per i controlli della personalizzazione. */
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const empty={addEventListener(){},querySelector(){return null},querySelectorAll(){return []},scrollTop:0,innerHTML:''};
const body={...empty,classList:{toggle(){}}},preview={...empty},tabs={...empty},dock={...empty},edgeRow={},intensityRow={},motionRow={},noteRow={},info={...empty},ver={...empty};
const store={};
const doc={documentElement:{dataset:{},style:{setProperty(){}},classList:{toggle(){}}}};
const context={document:doc,window:null,matchMedia:()=>({matches:false}),localStorage:{getItem:k=>store[k]||null},
  $:s=>({'#cBody':body,'#cPrev':preview,'#cTabs':tabs,'#cPreviewDock':dock,'#bCustom':empty,'#cBack':empty,'#list':empty,'#row-edgeWidth':edgeRow,'#cGlowIntensity':intensityRow,'#row-glowMotion':motionRow,'#cMinimalNote':noteRow,'#pInfoBody':empty,'#infoControls':info,'#vVer':ver})[s]||null,VERSION:101,
  ico:(name)=>'<svg data-icon="'+name+'"></svg>',esc:x=>x,dash:()=>'<div class="dash"></div>',
  fList:()=>[{id:'test',name:'Casa'}],
  addEventListener(){},finishOrder(){},requestAnimationFrame(){},sqRescan(){},
  featureButtons(){},uiSave(){},render(){},filter:'all',toast(msg,undo){context.lastToast=[msg,undo]}};
context.window=context;vm.createContext(context);
vm.runInContext(fs.readFileSync('src/settings/prepaint.js','utf8'),context);
vm.runInContext('let UI=uiLoad()',context);
vm.runInContext(fs.readFileSync('src/home/sections.js','utf8'),context);
vm.runInContext(fs.readFileSync('src/settings/customize.js','utf8'),context);
context.cRender(true);
const html=body.innerHTML;
assert.deepEqual([...html.matchAll(/data-custom-page="([^"]+)"/g)].map(x=>x[1]),['style','home','app']);
assert(!html.includes('<details'));
assert(!html.includes('data-v="aurora"')&&!html.includes('data-v="mosaico"'));
assert(html.includes('data-v="classic"')&&html.includes('data-v="fasce"'));
assert(preview.innerHTML.includes('data-sec="rem"'));
assert(!dock.hidden);
for(const key of ['layout','num','numScan','meters','glowStyle','edgeWidth','glowMotion','cols','sq','home.cards','dash.all','dash.media','dash.file','dash.note','dash.folder'])assert(html.includes('data-k="'+key+'"'),key);
assert.equal((html.match(/data-k="home.cards"/g)||[]).length,1);
// Testo, sfocatura e movimenti si regolano solo in Info e accessibilità.
for(const key of ['text','blur','rm'])assert(!html.includes('data-k="'+key+'"'),key);
context.infoRender();
for(const key of ['text','blur','rm'])assert(info.innerHTML.includes('data-k="'+key+'"'),key);
assert.equal(ver.textContent,'Archivio · versione 101');
// Stile dei riquadri (ex Temi ed ex Tipo di bagliore): tre stili e nessun residuo dei vecchi.
assert.deepEqual([...html.matchAll(/data-style="([^"]+)"/g)].map(x=>x[1]),['minimal','original','edge']);
for(const name of ['Minimal','Neon','Bordi neon','Stile dei riquadri'])assert(html.includes(name),name);
for(const old of ['data-theme=','fogShape','Nebbia','Pastello','AI OS','Contorno sfumato','Tipo di bagliore','Nessuno','>Temi<'])assert(!html.includes(old),old);
assert(html.includes('data-style="original" aria-pressed="true"'));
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
assert(html.includes('id="glowIntensity"')&&html.includes('id="cSelN"')&&html.includes('id="cReset"'));
for(const key of ['all','media','file','note','rem','folder'])assert(html.includes('data-sec="'+key+'"'));
context.cSwitchTab('home');assert(dock.hidden);context.cRender();
assert(body.innerHTML.includes('data-custom-page="home">'));
context.cSwitchTab('app');assert(dock.hidden);context.cSwitchTab('style');assert(!dock.hidden);
context.uiSet('layout','fasce');context.uiSet('num','tiny');context.uiSet('glowIntensity',35);
context.uiSet('glowStyle','edge');context.uiSet('edgeWidth','micro');context.uiSet('numScan',true);context.uiSet('glowMotion','slow');
context.cRender();
assert(body.innerHTML.includes('value="35"'));
for(const v of ['fasce','tiny','micro','slow'])assert(body.innerHTML.includes('data-v="'+v+'" aria-pressed="true"'));
assert(body.innerHTML.includes('data-style="edge" aria-pressed="true"'));
assert(body.innerHTML.includes('data-k="numScan" checked'));
assert(!edgeRow.hidden&&!intensityRow.hidden&&!motionRow.hidden);
assert(noteRow.hidden);
context.uiSet('glowStyle','minimal');context.cGlowSync();
assert(!edgeRow.hidden&&!intensityRow.hidden&&!motionRow.hidden&&!noteRow.hidden);
assert.equal(context.uiGet('numScan'),true);
context.uiSet('glowStyle','original');context.cGlowSync();
assert(edgeRow.hidden&&!intensityRow.hidden&&!motionRow.hidden&&noteRow.hidden);
assert.equal(context.uiGet('edgeWidth'),'micro');
// Scegliere uno stile applica il suo preset ma non tocca mai numeri, scansione e percentuali.
context.uiSet('num','round');context.uiSet('numScan',false);context.uiSet('meters',true);context.uiSet('c.media','pink');
const numbers=()=>[context.uiGet('num'),context.uiGet('numScan'),context.uiGet('meters')].join();
for(const [style,name] of [['original','Neon'],['minimal','Minimal'],['edge','Bordi neon']]){
  context.cStyle(style);
  assert.equal(context.uiGet('glowStyle'),style);assert.equal(numbers(),'round,false,true',style);
  assert.equal(context.uiGet('glowIntensity'),100);assert.equal(context.lastToast[0],'Stile '+name+' applicato');
}
// Neon porta la sua palette; Bordi neon e Minimal lasciano i colori dell'utente.
assert.equal(context.uiGet('c.media'),'fucsia');
context.uiSet('c.media','pink');context.cStyle('edge');assert.equal(context.uiGet('c.media'),'pink');
context.cStyle('minimal');assert.equal(context.uiGet('c.media'),'pink');
context.uiSet('num','jer');context.uiSet('numScan',true);context.cStyle('original');
assert.equal(context.uiGet('num'),'jer');assert.equal(context.uiGet('numScan'),true);
// Annulla dal messaggio: tornano stile e colori precedenti.
context.lastToast[1]();assert.equal(context.uiGet('glowStyle'),'minimal');assert.equal(context.uiGet('c.media'),'pink');
// Una palette tutta Argento (vecchio tema Minimal) torna ai colori iniziali con Bordi neon.
for(const k of ['all','media','file','note','rem','folder'])context.uiSet('c.'+k,'silver');
context.cStyle('edge');assert.equal(context.uiGet('c.media'),context.UI0.c.media);
assert(!html.includes('data-v="nebula"')&&!html.includes('data-v="wave"'));
console.log('check_customization OK');
