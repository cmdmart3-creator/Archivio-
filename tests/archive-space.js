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
  const ctx=vm.createContext({document:{addEventListener(){}},localStorage:{getItem:()=>null},navigator,
    Blob,items,$:element,healthActive:()=>true});
  vm.runInContext(src('core/helpers.js'),ctx);
  const settings=src('backup/export.js');
  vm.runInContext(settings.slice(settings.indexOf('let settingsStorageRun='),settings.indexOf("$('#bSet').addEventListener")),ctx);
  await vm.runInContext('settingsStorage()',ctx);
  assert.equal(element('#vContent').textContent,'55,0 MB');
  assert.equal(element('#vSpace').textContent,'127,0 MB');
  assert.equal(element('#vOther').textContent,'72,0 MB');
  assert.equal(element('#vStorageBar').hidden,false);
  assert.ok(Math.abs(parseFloat(element('#vStorageFill').style.width)-55/127*100)<0.001);
  // Un valore non attendibile o assente non deve essere presentato come 0.
  for(const estimate of [async()=>({usage:100}),async()=>{throw Error()},async()=>({quota:123}),undefined]){
    navigator.storage.estimate=estimate;
    await vm.runInContext('settingsStorage()',ctx);
    assert.equal(element('#vContent').textContent,'55,0 MB');
    assert.equal(element('#vOther').textContent,'–');
    // Il totale non è mai minore dei contenuti che comprende.
    assert.equal(element('#vSpace').textContent,'55,0 MB');
    assert.equal(element('#vOtherRow').hidden,true);
    assert.match(element('#vSpaceNote').textContent,/il totale non comprende/);
    assert.equal(element('#vStorageBar').hidden,true);
  }
  // Nessun dato e nessun utilizzo: differenza nota, ma nessuna barra.
  items.clear();navigator.storage.estimate=async()=>({usage:0,quota:100});
  await vm.runInContext('settingsStorage()',ctx);
  assert.equal(element('#vContent').textContent,'0 B');
  assert.equal(element('#vSpace').textContent,'0 B');
  assert.equal(element('#vOther').textContent,'0 B');
  assert.equal(element('#vOtherRow').hidden,false);
  assert.equal(element('#vStorageBar').hidden,true);
  items.set('f',{kind:'doc',size:55*MB});
  // Una richiesta lenta non deve sovrascrivere una riapertura più recente.
  let resolveSlow;
  navigator.storage.estimate=()=>new Promise(r=>resolveSlow=r);
  const slow=vm.runInContext('settingsStorage()',ctx);
  navigator.storage.estimate=async()=>({usage:127*MB});
  await vm.runInContext('settingsStorage()',ctx);
  resolveSlow({usage:88*MB});await slow;
  assert.equal(element('#vSpace').textContent,'127,0 MB');
  assert.equal(element('#vOther').textContent,'72,0 MB');
  console.log('check_archive_space OK');
})().catch(err=>{console.error(err);process.exitCode=1});
