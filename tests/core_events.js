/* Date locali, priorità di Escape e interruzioni durante il caricamento. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=file=>fs.readFileSync('src/'+file+'.js','utf8');
process.env.TZ='Europe/Rome';
for(const [now,yesterday] of [['2026-03-30T00:15','2026-03-29'],['2026-10-25T23:30','2026-10-24']]){
  class Clock extends Date{
    constructor(...args){super(...(args.length?args:[now]))}
    static now(){return +new Date(now)}
  }
  const ctx=vm.createContext({Date:Clock,document:{addEventListener(){}}});
  vm.runInContext(source('core/helpers')+'\n'+source('calendar/views').match(/^const dayKey=.*$/m)[0],ctx);
  assert.equal(ctx.dayLabel(yesterday+'T12:00'),'Ieri');
  assert.equal(ctx.dayLabel(now),'Oggi')
}
let key;
const calls=[],nodes={'#note':{hidden:false},'#search':{hidden:false}};
const ctx=vm.createContext({
  document:{querySelector:()=>null,addEventListener:(type,fn)=>{if(type==='keydown')key=fn}},
  $:id=>nodes[id]||{hidden:true},vw:{hidden:true},
  dockMenuClose:()=>false,closeNote:()=>calls.push('note'),closeSearch:()=>calls.push('search')
});
vm.runInContext(source('ui/keyboard'),ctx);
key({key:'Escape'});
nodes['#note'].hidden=true;
key({key:'Escape'});
assert.deepEqual(calls,['note','search']);
(async()=>{
  const startup=source('core/startup').split('const VERSION=')[0];
  const state={items:new Map(),TRASH_DAYS:30,tx:async store=>{
    if(store==='items')return [{id:'a'}];
    throw Error('Anteprime non disponibili')
  },setTimeout(){},checkDue(){},render(){calls.push('render')},receiveShared(){},restorePreparedBackup(){},
  bgPump(){},tgAuto(){},toast(){calls.push('toast')},document:{addEventListener(){}}};
  await vm.runInNewContext(startup,state);
  assert(state.items.has('a'));
  assert.deepEqual(calls.slice(-2),['toast','render']);
  const list={},retry={};
  await vm.runInNewContext(startup,{...state,tx:async()=>{throw Error()},$:id=>id==='#list'?list:retry});
  assert.match(list.innerHTML,/Riprova/);
  assert.equal(typeof retry.onclick,'function');
  console.log('Date, navigazione e avvio OK')
})().catch(err=>{console.error(err);process.exitCode=1});
