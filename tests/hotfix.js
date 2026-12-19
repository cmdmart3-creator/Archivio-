/* Regressioni v84 senza browser: contorni e flusso di esportazione. */
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
function node(){
  const classes=new Set(),handlers={},attrs={};
  return {style:{},hidden:false,children:[],classList:{add:k=>classes.add(k),remove:k=>classes.delete(k),contains:k=>classes.has(k)},
    setAttribute:(k,v)=>attrs[k]=v,getAttribute:k=>attrs[k],removeAttribute(k){delete attrs[k];delete this[k]},
    append(n){this.children.push(n);this.firstChild=this.children[0]},prepend(n){this.children.unshift(n);this.firstChild=this.children[0]},
    addEventListener:(k,fn)=>handlers[k]=fn,click(){return handlers.click?.({preventDefault(){}})},querySelectorAll:()=>[],matches:()=>false,nodeType:1};
}
const corners={document:{body:node(),createElement:node,createElementNS:node,querySelectorAll:()=>[]},
  getComputedStyle:el=>({zoom:'1',position:'relative',borderTopLeftRadius:el.radius+'px',borderTopRightRadius:el.radius+'px',borderBottomLeftRadius:el.radius+'px',borderBottomRightRadius:el.radius+'px'}),
  MutationObserver:class{observe(){}},ResizeObserver:class{observe(){}}};
vm.createContext(corners);
vm.runInContext(fs.readFileSync('src/ui/corners.js','utf8'),corners);
const card=node();card.classList.add('dcard');card.radius=26;card.offsetWidth=368;card.offsetHeight=52;
corners.sqInit([card]);corners.sqRun([card]);
assert(card._dg);assert.equal(card._dg.className,'dglow');assert.equal(card._dg.getAttribute('aria-hidden'),'true');
assert(!card.classList.contains('sqc'));assert.equal(card._dg.style.clipPath,'inset(0 round 26px 26px 26px 26px)');
card.offsetHeight=125;corners.sqRun([card]);
assert(card.classList.contains('sqc'));assert(card._dg.style.clipPath.startsWith('path("M'));assert.equal(card.style.clipPath,card._dg.style.webkitClipPath);
assert.equal(card._ss.firstChild.getAttribute('d'),card.style.clipPath.slice(6,-2));
card.offsetHeight=0;corners.sqRun([card]);assert(card._dg.style.clipPath.startsWith('inset('));
card._sr=[0,0,0,0];card.offsetHeight=98;corners.sqRun([card]);assert.equal(card._dg.style.clipPath,'inset(0 round 0px 0px 0px 0px)');
console.log('check_glow_clip OK');

async function backup(){
  const els=new Map(),storage=new Map(),messages=[],released=[];
  const nav={};
  const ctx={$:id=>{if(!els.has(id))els.set(id,node());return els.get(id)},navigator:nav,
    localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},toast:m=>messages.push(m),
    URL:{revokeObjectURL:url=>released.push(url)},setTimeout:fn=>{fn()},render(){},lastLabel(){}};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync('src/backup/export.js','utf8'),ctx);
  const run=s=>vm.runInContext(s,ctx);
  const prepare=(bad=[])=>run('BK={rev:bkRev,at:25,bad:'+JSON.stringify(bad)+',file:{name:"archivio.zip"},url:"blob:zip",name:"archivio.zip",desc:"ZIP pronto"};bkUI()');
  const button=ctx.$('#bExport'),dl=ctx.$('#bDownload'),confirm=ctx.$('#bBackupConfirm');
  prepare();assert(!dl.hidden&&confirm.hidden);assert.equal(dl.href,'blob:zip');
  nav.canShare=()=>true;nav.share=()=>Promise.reject({name:'NotAllowedError'});
  await ctx.saveBackup();assert(run('!!BK'));assert(!dl.hidden);assert(messages.at(-1).includes('Scarica ZIP'));assert(!storage.has('archivio.lastBackup'));
  nav.share=()=>Promise.reject({name:'AbortError'});
  await ctx.saveBackup();assert(run('!!BK'));assert(!dl.hidden);
  dl.click();assert(!confirm.hidden);assert(run('!!BK'));assert(!storage.has('archivio.lastBackup'));
  confirm.click();assert(!run('BK'));assert.equal(storage.get('archivio.lastBackup'),'25');assert(dl.hidden);assert.equal(released.at(-1),'blob:zip');
  storage.clear();prepare();nav.canShare=()=>{throw Error('non supportata')};
  await ctx.saveBackup();assert(!confirm.hidden);assert(!storage.has('archivio.lastBackup'));
  run('bkRev++;bkUI()');assert(dl.hidden&&confirm.hidden);confirm.click();assert(!storage.has('archivio.lastBackup'));
  prepare(['danneggiato']);nav.share=()=>Promise.resolve();nav.canShare=()=>true;
  await ctx.saveBackup();assert(!run('BK'));assert(!storage.has('archivio.lastBackup'));assert(messages.at(-1).includes('parziale'));
  prepare();await ctx.saveBackup();assert.equal(storage.get('archivio.lastBackup'),'25');assert(!button.disabled);
  console.log('check_backup_save OK')
}
backup().catch(e=>{console.error(e);process.exitCode=1});
