/* Condivisione, ricerca e cambio di giornata senza servizi esterni. */
process.env.TZ='Europe/Rome';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const els=new Map(),events={},shared=[],messages=[];
function $(id){
  if(!els.has(id))els.set(id,{addEventListener(type,fn){events[id+type]=fn}});
  return els.get(id)
}
const note={id:'n',kind:'note',body:'Pratica',rem:{at:Date.now()+86400000,msg:'Rinnovare patente'}};
const files=[{id:'a',name:'primo.txt'},{id:'b',name:'secondo.txt'}];
const blobs=new Map(files.map(f=>[f.id,new Blob([f.name])]));
let renders=0;
const ctx=vm.createContext({
  $,File,window:$('window'),document:{...$('document'),querySelector:$},
  navigator:{canShare:data=>!!data.files?.length,share:async data=>shared.push(data)},
  NP:[],attOf:()=>files,get:async(_,id)=>blobs.get(id),toast:(...args)=>messages.push(args),
  db:{},liveItems:()=>[note],render:()=>renders++,setInterval:fn=>ctx.tick=fn,
  KN:{},norm:s=>s.toLowerCase(),location:{}
});
const run=s=>vm.runInContext(s,ctx);
for(const name of ['calendar/views','calendar/reminders','notes/editor','search/search']){
  run(fs.readFileSync('src/'+name+'.js','utf8'))
}
async function test(){
  run("nSession={};nId='n';VDAY='ieri'");
  ctx.tick();ctx.tick();
  assert.equal(renders,1);
  assert.match(ctx.icsFor(note),/SUMMARY:Rinnovare patente\r\n/);
  ctx.sendShortcut(note);
  assert.match(decodeURIComponent(ctx.location.href),/text=Rinnovare patente\n/);
  assert.match(ctx.searchText(note),/rinnovare patente/);
  $('#nbody').value=note.body;
  const share=events['#nShareclick'];
  await share();
  assert.equal(shared.length,1);
  assert.equal(shared[0].files.length,2);
  assert.equal(await shared[0].files[1].text(),'secondo.txt');
  blobs.delete('b');
  await share();
  assert.equal(shared.length,1);
  assert.equal(messages.at(-1)[3],'Solo testo');
  await messages.at(-1)[1]();
  assert.equal(shared[1].text,note.body);
  assert.equal(shared[1].files,undefined);
  ctx.NP.push({note:'n'});
  await share();
  assert.match(messages.at(-1)[0],/caricamento/);
  assert.equal(shared.length,2);
  // La notte del ritorno all'ora solare la fine dell'evento non precede l'inizio.
  const night=ctx.icsFor({...note,rem:{at:Date.parse('2026-10-25T02:50:00+02:00')}});
  assert.match(night,/DTSTART:20261025T025000\r\nDTEND:20261025T030500\r\n/);
  assert.match(night,/END:VCALENDAR\r\n$/);
  // Un promemoria scaduto durante un avanzamento viene annunciato al termine, una volta sola.
  note.rem.at=Date.now()-1000;ctx.tSticky=true;messages.length=0;
  ctx.tick();assert.equal(messages.length,0);
  ctx.tSticky=false;ctx.tick();ctx.tick();
  assert.deepEqual(messages.map(m=>m[0]),['Promemoria: Rinnovare patente']);
  console.log('Condivisione note, ricerca e promemoria OK')
}
test().catch(err=>{console.error(err);process.exitCode=1});
