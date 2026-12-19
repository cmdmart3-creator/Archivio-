/* Verifica le categorie, i valori riassuntivi e le preferenze originali senza un browser. */
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const empty={addEventListener(){},querySelector(){return null},querySelectorAll(){return []},scrollTop:0,innerHTML:''};
const body={...empty};
const store={};
const doc={documentElement:{dataset:{},style:{setProperty(){}},classList:{toggle(){}}}};
const context={document:doc,window:null,matchMedia:()=>({matches:false}),localStorage:{getItem:k=>store[k]||null},
  $:s=>s==='#cBody'?body:s==='#bCustom'||s==='#cBack'?empty:null,
  ico:(name)=>'<svg data-icon="'+name+'"></svg>',esc:x=>x,dash:()=>'<div class="dash"></div>',
  limitControls:()=>'<details class="cgrp homeCounts"><summary>Elementi per sezione</summary></details>',
  quickControls:()=>'<details id="quickChoices" class="cgrp homeCounts"><summary>Personalizza accesso rapido</summary></details>',
  addEventListener(){},finishOrder(){},requestAnimationFrame(){}};
context.window=context;vm.createContext(context);
vm.runInContext(fs.readFileSync('src/settings/prepaint.js','utf8'),context);
vm.runInContext('let UI=uiLoad()',context);
vm.runInContext(fs.readFileSync('src/settings/customize.js','utf8'),context);
context.cRender(true);
const html=body.innerHTML;
assert.equal((html.match(/data-custom-panel="/g)||[]).length,6);
assert.equal((html.match(/id="cPrev"/g)||[]).length,1);
assert.deepEqual([...html.matchAll(/data-custom-panel="([^"]+)"/g)].map(x=>x[1]),['layout','glow','cards','sections','photos','reading']);
assert(!html.match(/name="custom-section"[^>]+ open/));
for(const key of ['layout','num','glowStyle','glowMotion','cols','sq','text','blur','rm','home.cards','dash.all','dash.media','dash.file','dash.note','dash.folder'])assert(html.includes('data-k="'+key+'"'),key);
assert.equal((html.match(/data-k="home.cards"/g)||[]).length,2);
assert(html.includes('id="glowIntensity"')&&html.includes('id="cSelN"')&&html.includes('id="cReset"'));
for(const key of ['all','media','file','note','rem','folder'])assert(html.includes('option value="'+key+'"'));
assert.equal(context.cPanelSummary('layout'),'Classico · A puntini');
assert.equal(context.cPanelSummary('glow'),'Originale · 100% · Normale');
assert.equal(context.cPanelSummary('cards'),'5 di 5 visibili');
context.uiSet('layout','mosaico');context.uiSet('num','tiny');context.uiSet('glowIntensity',0);
context.uiSet('home.cards',false);
assert.equal(context.cPanelSummary('layout'),'Mosaico · Tiny5 Mono');
assert.equal(context.cPanelSummary('glow'),'Bagliori spenti');
assert.equal(context.cPanelSummary('cards'),'Riquadri nascosti');
context.uiSet('home.cards',true);context.uiSet('dash.folder',false);
assert.equal(context.cPanelSummary('cards'),'4 di 5 visibili');
context.uiSet('glowIntensity',35);context.uiSet('glowStyle','wave');context.uiSet('glowMotion','slow');
assert.equal(context.cPanelSummary('glow'),'Onda liquida · 35% · Lento');
context.cRender(true);
assert(body.innerHTML.includes('value="35"'));
assert(body.innerHTML.includes('Onda liquida · 35% · Lento'));
console.log('check_customization OK');
