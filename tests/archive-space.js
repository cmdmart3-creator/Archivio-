/* Verifica deterministica del riepilogo, senza browser o dati dell'utente. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const src=name=>fs.readFileSync(path.join(__dirname,'..','src',name),'utf8');

(async()=>{
  const KB=1024, MB=KB*KB;
  const items=new Map([
    ['f',{kind:'doc',size:55*MB-3}],
    ['n',{kind:'note',body:'è'}],
    ['t',{kind:'doc',size:1,trashedAt:Date.now()}]
  ]);
  let nodes=new Map();
  const element=sel=>{if(!nodes.has(sel))nodes.set(sel,{textContent:'',style:{},hidden:false,innerHTML:''});return nodes.get(sel)};
  const navigator={storage:{estimate:async()=>({usage:127*MB})}};
  const ctx=vm.createContext({EN:false,LC:'it-IT',document:{addEventListener(){}},localStorage:{getItem:()=>null},navigator,
    Blob,items,$:element,healthActive:()=>true});
  vm.runInContext(src('core/helpers.js'),ctx);
  const menu=src('settings/menu.js');
  vm.runInContext('let setSpaceRun=0;'+menu.slice(menu.indexOf('async function setSpace('),menu.indexOf('// Backup: il pulsante')),ctx);
  const shown=async()=>{await vm.runInContext('setSpace()',ctx);return element('#vSpace').textContent};
  assert.equal(await shown(),'127 MB');
  // Una stima assente o minore dei contenuti non conta: il totale non è mai minore dei contenuti che comprende.
  for(const estimate of [async()=>({usage:100}),async()=>{throw Error()},async()=>({quota:123}),undefined]){
    navigator.storage.estimate=estimate;assert.equal(await shown(),'55 MB')
  }
  items.clear();navigator.storage.estimate=async()=>({usage:0,quota:100});
  assert.equal(await shown(),'0 B');
  items.set('f',{kind:'doc',size:55*MB});
  // Una richiesta lenta non deve sovrascrivere una riapertura più recente.
  let resolveSlow;
  navigator.storage.estimate=()=>new Promise(r=>resolveSlow=r);
  const slow=vm.runInContext('setSpace()',ctx);
  navigator.storage.estimate=async()=>({usage:127*MB});
  await vm.runInContext('setSpace()',ctx);
  resolveSlow({usage:88*MB});await slow;
  assert.equal(element('#vSpace').textContent,'127 MB');
  console.log('check_archive_space OK');
})().catch(err=>{console.error(err);process.exitCode=1});
