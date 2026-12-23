// Worker delle segnalazioni: accetta solo blocchi cifrati, limita gli invii e non espone il codice del bot.
const assert=require('node:assert'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../segnalazioni/worker.js'),'utf8');
const load=n=>import('data:text/javascript;base64,'+Buffer.from(source+'\n// '+n).toString('base64')).then(m=>m.default);
const ORIGIN='https://cmdmart3-creator.github.io',env={BOT_TOKEN:'1:segreto',CHAT_ID:'42'},good={v:171,r:'ARS1.'+'A'.repeat(300)};
const post=(body,{ip='1.1.1.1',origin=ORIGIN}={})=>new Request('https://w.example/',{method:'POST',headers:{Origin:origin,'CF-Connecting-IP':ip},body:typeof body==='string'?body:JSON.stringify(body)});
(async()=>{
  const sent=[];let ok=true;
  globalThis.fetch=async(url,init)=>{sent.push([url,JSON.parse(init.body)]);if(ok===null)throw Error('rete con '+url);return new Response('{}',{status:ok?200:401})};
  let w=await load(1);
  const pre=await w.fetch(new Request('https://w.example/',{method:'OPTIONS'}),env);
  assert.equal(pre.status,204);assert.equal(pre.headers.get('Access-Control-Allow-Origin'),ORIGIN);assert.equal(pre.headers.get('Access-Control-Allow-Headers'),'Content-Type');
  assert.equal(await (await w.fetch(new Request('https://w.example/'),env)).text(),'Worker pronto');
  assert.match(await (await w.fetch(new Request('https://w.example/'),{})).text(),/Mancano/);
  for(const [bad,status] of [['x',400],['null',400],[{v:171,r:'testo in chiaro'},400],[{v:171,r:good.r+'<b>'},400],[{v:'171',r:good.r},400],[{v:1.5,r:good.r},400],[{v:171,r:'ARS1.'+'A'.repeat(4000)},400],['a'.repeat(6000),413]])
    assert.equal((await w.fetch(post(bad),env)).status,status,JSON.stringify(bad).slice(0,60));
  assert.equal((await w.fetch(post(good,{origin:'https://altro.example'}),env)).status,403);
  assert.equal((await w.fetch(post(good),{})).status,503);
  assert.equal(sent.length,0);
  for(const status of [200,200,200,429])assert.equal((await w.fetch(post(good),env)).status,status);
  assert.equal((await w.fetch(post(good,{ip:'2.2.2.2'}),env)).status,200);
  assert.equal(sent.length,4);
  assert.equal(sent[0][0],'https://api.telegram.org/bot1:segreto/sendMessage');
  assert.equal(sent[0][1].chat_id,'42');assert(sent[0][1].text.includes('v171')&&sent[0][1].text.includes('<pre>'+good.r+'</pre>'));
  // Limite complessivo, anche con indirizzi sempre diversi.
  w=await load(2);let passed=0;
  for(let i=0;i<40;i++)if((await w.fetch(post(good,{ip:'9.9.9.'+i}),env)).status===200)passed++;
  assert.equal(passed,30);
  w=await load(3);
  for(ok of [false,null]){const r=await w.fetch(post(good),env);assert.equal(r.status,502);assert(!(await r.text()).includes('segreto'))}
  // Il blocco più grande ammesso entra in un messaggio Telegram.
  assert(('🐞 Nuova segnalazione, Archivio v99999\nARS1.'+'A'.repeat(3950)).length<=4096);
  console.log('report_worker OK')
})().catch(e=>{console.error(e);process.exit(1)});
