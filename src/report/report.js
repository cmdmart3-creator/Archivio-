/* ---------- Segnala un problema: cifrato sul dispositivo, consegnato su Telegram ---------- */
// url: indirizzo del Worker (segnalazioni/worker.js). key: chiave pubblica creata in segnalazioni/. Entrambi possono stare nel codice.
// Finché uno dei due è vuoto la voce non compare nelle Impostazioni.
const REPORT={url:'',key:''};
const REP_DRAFT='archivio.segnalazione',REP_BYTES=2800;   // oltre, il messaggio cifrato non entra in un messaggio Telegram
const repOn=()=>!!(REPORT.url&&REPORT.key&&window.crypto?.subtle);
const repDraft=()=>{try{return prefObj(JSON.parse(LS.get(REP_DRAFT)||'null'))||{}}catch(e){return {}}};
const repUtf=s=>new TextEncoder().encode(s);
const repB64=u=>b64e(u).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const repUnb64=s=>b64d(s.replace(/-/g,'+').replace(/_/g,'/'));
let REPRUN=false,repInfo=[],repErrs=[];

function repDevice(){
  const ua=navigator.userAgent,ios=/(?:iPhone )?OS (\d+(?:_\d+)*) like Mac/.exec(ua),android=/Android (\d+(?:\.\d+)*)/.exec(ua);
  if(/iPhone|iPod/.test(ua))return 'iPhone'+(ios?', iOS '+ios[1].replace(/_/g,'.'):'');
  if(/iPad/.test(ua)||/Macintosh/.test(ua)&&navigator.maxTouchPoints>1)return 'iPad'+(ios?', iPadOS '+ios[1].replace(/_/g,'.'):'');
  if(android)return 'Android '+android[1];
  return /Macintosh/.test(ua)?'Mac':/Windows/.test(ua)?'Windows':/Linux/.test(ua)?'Linux':'Altro'
}
async function repCollect(){
  const {usage}=await archiveStorageEstimate(),home=navigator.standalone===true||matchMedia('(display-mode:standalone)').matches;
  repInfo=[
    'Archivio v'+VERSION+', '+(home?'dalla schermata Home':'nel browser'),
    'Dispositivo: '+repDevice(),
    'Browser: '+navigator.userAgent.slice(0,260),
    'Schermo: '+innerWidth+'×'+innerHeight,
    'Spazio usato: '+(usage===null?'non disponibile':storageSize(usage))+', '+items.size+(items.size===1?' elemento':' elementi')
  ];
  repErrs=errRead().map(x=>new Date(x.t).toLocaleString('it-IT',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})+' v'+x.v+' '+x.m)
}
const repTech=errs=>[...repInfo,'Errori recenti: '+(errs.length?'':'nessuno'),...errs.map(x=>'- '+x)].join('\n');
// Il testo da cifrare. Se non ci sta si tolgono prima gli errori più vecchi; null: descrizione troppo lunga.
function repCompose(){
  const text=$('#repText').value.trim(),contact=$('#repContact').value.trim(),tech=$('#repTech').checked;
  for(let errs=tech?repErrs.slice():[];;errs.shift()){
    const data=tech?repTech(errs):'',plain=JSON.stringify({testo:text,contatto:contact,dati:data});
    if(repUtf(plain).length<=REP_BYTES)return {plain,data};
    if(!errs.length)return null
  }
}
function repPreview(){
  const on=$('#repTech').checked,out=repCompose(),p=$('#repData');
  p.hidden=!on;p.textContent=on?out?out.data:repTech(repErrs):'';
  $('#repSend').disabled=REPRUN||!$('#repText').value.trim()
}
function repSave(pending){
  const text=$('#repText').value,contact=$('#repContact').value;
  LS.set(REP_DRAFT,text||contact?JSON.stringify({text,contact,tech:$('#repTech').checked,pending}):'')
}
// ECDH P-256 con una chiave usa e getta, HKDF e AES-256-GCM: chi invia non può più riaprire il messaggio.
async function repSeal(plain){
  const pub=repUnb64(REPORT.key),curve={name:'ECDH',namedCurve:'P-256'},s=crypto.subtle;
  const to=await s.importKey('raw',pub,curve,false,[]),pair=await s.generateKey(curve,true,['deriveBits']);
  const eph=new Uint8Array(await s.exportKey('raw',pair.publicKey)),iv=crypto.getRandomValues(new Uint8Array(12));
  const secret=await s.importKey('raw',await s.deriveBits({name:'ECDH',public:to},pair.privateKey,256),'HKDF',false,['deriveKey']);
  const info=new Uint8Array([...repUtf('archivio-segnalazione-1'),...pub]);
  const key=await s.deriveKey({name:'HKDF',hash:'SHA-256',salt:eph,info},secret,{name:'AES-GCM',length:256},false,['encrypt']);
  const data=new Uint8Array(await s.encrypt({name:'AES-GCM',iv,additionalData:repUtf('ARS1')},key,repUtf(plain)));
  return 'ARS1.'+repB64(new Uint8Array([...eph,...iv,...data]))
}
async function repPost(sealed){
  const ac=new AbortController(),t=setTimeout(()=>ac.abort(),20000);
  try{return (await fetch(REPORT.url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({v:VERSION,r:sealed}),signal:ac.signal})).status}
  catch(e){return 0}
  finally{clearTimeout(t)}
}
async function repSend(){
  if(REPRUN||!$('#repText').value.trim())return;
  const out=repCompose(),fields=[$('#repText'),$('#repContact'),$('#repTech')],b=$('#repSend'),say=m=>{$('#repMsg').textContent=m};
  if(!out){say('La descrizione è troppo lunga: accorciala.');return}
  REPRUN=true;b.disabled=true;b.textContent='Invio…';fields.forEach(x=>x.disabled=true);say('');repSave(true);
  let status=-1;
  try{status=await repPost(await repSeal(out.plain))}catch(e){logErr('segnalazione',e)}
  REPRUN=false;b.textContent='Invia';fields.forEach(x=>x.disabled=false);
  if(status===200){
    $('#repText').value=$('#repContact').value='';repSave(false);repPreview();
    if($('#pReport').classList.contains('on'))closeSub($('#pReport'));else repRow();
    toast('Segnalazione inviata. Grazie!');return
  }
  say(status===-1?'Questo browser non riesce a cifrare la segnalazione. Non è stato inviato niente.'
    :status===0?'Invio non confermato: controlla la connessione e riprova. La segnalazione resta salvata qui.'
    :status===429?'Troppe segnalazioni in poco tempo. Resta salvata qui: riprova tra qualche minuto.'
    :'Il servizio non è disponibile. La segnalazione resta salvata qui: riprova più tardi.');
  repPreview();repRow()
}
function repRow(){
  $('#bReport').hidden=!repOn();
  $('#sReport').textContent=repDraft().pending?'Una segnalazione da inviare':'Invia un messaggio cifrato'
}
async function repOpen(opener){
  if(!REPRUN){
    const d=repDraft();$('#repText').value=String(d.text||'').slice(0,1200);$('#repContact').value=String(d.contact||'').slice(0,100);$('#repTech').checked=d.tech!==false;$('#repMsg').textContent=''
  }
  openSub('pReport',opener);repPreview();await repCollect();repPreview()
}
// Una segnalazione rimasta in sospeso si ripropone quando c'è rete, senza inviarla da sola.
function repRemind(){
  if(!repOn()||REPRUN||!BOOTED||navigator.onLine===false||!repDraft().pending||busy())return;
  toast('Hai una segnalazione da inviare',()=>{$('#bSet').click();repOpen($('#bReport'))},6000,'Apri')
}
$('#bReport').addEventListener('click',e=>repOpen(e.currentTarget));
for(const id of ['#repText','#repContact','#repTech'])$(id).addEventListener('input',()=>{repSave(!!repDraft().pending);repPreview()});
$('#repSend').addEventListener('click',repSend);
window.addEventListener('online',()=>setTimeout(repRemind,1500));
setTimeout(repRemind,5000);
repRow();
