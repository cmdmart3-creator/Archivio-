/* ---------- backup su Telegram: cifrato sul telefono (AES-256-GCM), solo le novità, a ogni apertura ---------- */
const TGAPI=t=>'https://api.telegram.org/bot'+t;
const tgCfg=()=>{try{return JSON.parse(LS.get('archivio.tg')||'null')}catch(e){return null}};
const b64e=u=>{let s='';u.forEach(x=>s+=String.fromCharCode(x));return btoa(s)},b64d=s=>Uint8Array.from(atob(s||''),c=>c.charCodeAt(0));
const h32=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return (h>>>0).toString(36)};
const sig=it=>h32(JSON.stringify(it));
const MAGIC='ARCV1';
async function deriveRaw(pass,salt){const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveBits']);return new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},base,256))}
const aesKey=raw=>crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
async function encBuf(buf,key,salt){const iv=crypto.getRandomValues(new Uint8Array(12));const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,buf);return new Blob([new TextEncoder().encode(MAGIC),salt,iv,new Uint8Array(ct)],{type:'application/octet-stream'})}
const isEnc=buf=>buf.byteLength>33&&new TextDecoder().decode(new Uint8Array(buf,0,5))===MAGIC;
const KEYS=new Map(),kid=(buf,pass)=>b64e(new Uint8Array(buf,5,16))+'|'+pass;
async function decBuf(buf,pass){ // errore 'danneggiato' se la stessa password ha già aperto un file con lo stesso sale
  const u=new Uint8Array(buf),k=kid(buf,pass);let key=KEYS.get(k);const known=!!key;
  if(!key)key=await aesKey(await deriveRaw(pass,u.slice(5,21)));
  try{const out=await crypto.subtle.decrypt({name:'AES-GCM',iv:u.slice(21,33)},key,u.subarray(33));KEYS.set(k,key);return out}
  catch(e){throw new Error(known?'danneggiato':'password')}
}
let TGRUN=null,TGERR='',tgPair=null,tgTimer=0;
function tgBar(p){
  const g=$('#tgGrp'),sv=g&&g.querySelector('.tgbar');if(!sv)return;
  if(p==null){sv.classList.remove('on');return}
  const W=g.offsetWidth,r=parseFloat(getComputedStyle(g).borderTopLeftRadius)||26,i=1.25,q=r-i;
  if(sv._w!==W||sv._r!==r){const d='M'+i+','+r+' A'+q+','+q+' 0 0 1 '+r+','+i+' H'+(W-r)+' A'+q+','+q+' 0 0 1 '+(W-i)+','+r;sv.querySelectorAll('path').forEach(x=>x.setAttribute('d',d));sv._w=W;sv._r=r}
  sv.classList.add('on');sv.querySelector('.pg').style.strokeDashoffset=String(100-Math.max(0,Math.min(1,p))*100);
}
let TGRAF=0;const tgUIq=()=>{if(!TGRAF)TGRAF=requestAnimationFrame(()=>{TGRAF=0;tgUI()})};
function tgUI(){
  const c=tgCfg(),sm=$('#tgS');if(!sm)return;airOn($('#tgGrp'),!!TGRUN);
  const last=+LS.get('archivio.tgLast')||0,ago=last?calDays(last):null,when=ago===null?'mai':ago===0?'oggi, '+new Date(last).toLocaleTimeString(LC,{hour:'2-digit',minute:'2-digit'}):ago===1?'ieri':ago+' giorni fa';
  sm.textContent=TGRUN?TGRUN.msg+(TGRUN.p!=null&&TGRUN.p<1?' '+Math.floor(TGRUN.p*100)+'%':''):!c?'Non collegato':TGERR?TGERR:'Cifrato · ultimo invio '+when;
  tgBar(TGRUN&&TGRUN.p!=null?TGRUN.p:null);
  $('#tgOff').hidden=!!c;$('#tgOn').hidden=!c;
  if(c)$('#tgInfo').innerHTML='Collegato a <b>@'+esc(c.bot)+'</b>. Parte da solo quando c’è qualcosa di nuovo. Per ripristinare, seleziona insieme tutte le parti dell’ultima copia completa e gli invii successivi.';
  $('#tgNow').disabled=$('#tgFull').disabled=$('#tgOff2').disabled=!!TGRUN;
}
$('#bTg').addEventListener('click',()=>{const p=$('#tgP');p.hidden=!p.hidden;tgUI()});
const tgMsg=m=>{$('#tgMsg').textContent=m};
$('#tgLink').addEventListener('click',async()=>{const b=$('#tgLink');if(b.disabled)return;b.disabled=true;try{await tgLinkDo()}finally{b.disabled=false}});
async function tgLinkDo(){if(TGRUN){tgMsg('Aspetta che finisca l\'invio in corso');return}
  const tok=$('#tgTok').value.trim(),p1=$('#tgP1').value,p2=$('#tgP2').value;
  if(!/^\d{5,}:[\w-]{20,}$/.test(tok)){tgMsg('Il codice non sembra giusto: è del tipo 123456789:AAE…');return}
  if(p1.length<8){tgMsg('La password deve avere almeno 8 caratteri');return}
  if(p1!==p2){tgMsg('Le due password non coincidono');return}
  tgMsg('Controllo il bot…');
  try{
    const me=await (await fetch(TGAPI(tok)+'/getMe')).json();if(!me.ok){tgMsg('Telegram dice che il codice non è valido');return}
    const o=$('#tgOpen'),base='https://t.me/'+me.result.username;
    if(!tgPair||tgPair.bot!==me.result.id||Date.now()>tgPair.until){
      const code=Array.from(crypto.getRandomValues(new Uint8Array(12)),v=>v.toString(16).padStart(2,'0')).join('');
      tgPair={bot:me.result.id,code,until:Date.now()+600000};
      o.href=base+'?start='+code;o.hidden=false;
      tgMsg('Tocca «Apri il bot», poi «Avvia» in Telegram e torna qui su «Collega» entro 10 minuti.');return
    }
    // Gli ultimi 100 messaggi: senza offset arriverebbero i più vecchi.
    const pair=tgPair,up=await (await fetch(TGAPI(tok)+'/getUpdates?offset=-100')).json();
    const m=(up.result||[]).map(u=>u.message).find(x=>x&&x.chat&&x.chat.type==='private'&&x.text==='/start '+pair.code);
    if(!m){tgMsg('Codice non ricevuto. Usa «Apri il bot» qui sotto, tocca «Avvia» e riprova.');return}
    const who=[m.chat.first_name,m.chat.last_name,m.chat.username&&'@'+m.chat.username].filter(Boolean).join(' ');
    tgPair=null;o.hidden=true;
    if(!await ask({title:'Confermi la chat?',sub:who+' · ID '+m.chat.id+' · Qui arriveranno i backup cifrati tramite @'+me.result.username,ok:'Collega e invia'})||Date.now()>pair.until){tgMsg('Collegamento annullato o scaduto. Riprova.');return}
    tgMsg('Preparo la cifratura…');
    const salt=crypto.getRandomValues(new Uint8Array(16)),raw=await deriveRaw(p1,salt);
    const sm=await (await fetch(TGAPI(tok)+'/sendMessage',{method:'POST',body:new URLSearchParams({chat_id:m.chat.id,text:'✅ Archivio collegato. Qui arriveranno i backup cifrati.'})})).json().catch(()=>({}));
    if(!sm.ok){tgMsg('Il bot non riesce a scriverti ('+(sm.description||'errore')+'). Riprova.');return}
    // si salva solo a collegamento riuscito
    const cfg=JSON.stringify({token:tok,chat:m.chat.id,bot:me.result.username,salt:b64e(salt)});
    try{
      localStorage.setItem('archivio.tgKey',b64e(raw));localStorage.setItem('archivio.tgSent','{}');
      localStorage.setItem('archivio.tgV','3');localStorage.setItem('archivio.tgErrAt','');localStorage.setItem('archivio.tgFold','');localStorage.setItem('archivio.tgPref','');
      localStorage.setItem('archivio.tg',cfg);
    }catch(e){tgMsg('Non posso salvare il collegamento. Controlla lo spazio disponibile.');return}
    ['#tgTok','#tgP1','#tgP2'].forEach(k=>$(k).value='');$('#tgOpen').hidden=true;tgMsg('');TGERR='';tgUI();tgRun(true);
  }catch(e){tgMsg('Non riesco a raggiungere Telegram da qui ('+(e&&e.message||e)+'). Controlla la connessione.')}
}
$('#tgOff2').addEventListener('click',async()=>{if(!await ask({title:'Scollega Telegram',n:null,sub:'i backup già inviati restano nella chat',ok:'Scollega'}))return;['archivio.tg','archivio.tgKey','archivio.tgSent','archivio.tgLast','archivio.tgFail'].forEach(k=>LS.set(k,''));TGERR='';tgUI();render()});
$('#tgNow').addEventListener('click',()=>tgRun(true));
$('#tgFull').addEventListener('click',async()=>{if(TGRUN)return;if(!await ask({title:'Nuovo backup completo',n:liveItems().length,sub:'elementi da inviare di nuovo · può richiedere qualche minuto',ok:'Invia'}))return;tgRun(true,true)});
function tgAuto(){
  clearTimeout(tgTimer);
  if(!tgCfg()||document.hidden||navigator.onLine===false)return;
  if(TGRUN||BG||IMPORTING||!BOOTED||PEND.length||NP.length||UNZIPPING){tgTimer=setTimeout(tgAuto,3000);return}
  tgRun(false)
}
window.addEventListener('online',tgAuto);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const TG_LIM=32*1048576,TG_CH=28*1048576;  // Telegram accetta file fino a 50 MB dai bot
function xhrPost(url,fd,onp,ms){return new Promise((res,rej)=>{
  const x=new XMLHttpRequest();x.open('POST',url);x.timeout=ms;
  if(onp)x.upload.onprogress=e=>{if(e.lengthComputable)onp(e.loaded/e.total)};
  x.onload=()=>{let j={};try{j=JSON.parse(x.responseText)}catch(e){}res({status:x.status,j})};
  x.onerror=x.onabort=()=>rej(new TypeError('rete'));x.ontimeout=()=>rej(Object.assign(new Error('rete troppo lenta'),{name:'AbortError'}));x.send(fd)})}
async function fetchPost(url,fd,ms){const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),ms);try{const r=await fetch(url,{method:'POST',body:fd,signal:ac.signal});return {status:r.status,j:await r.json().catch(()=>({}))}}finally{clearTimeout(tm)}}
async function tgSend(c,blob,name,caption,onp){
  const url=TGAPI(c.token)+'/sendDocument',ms=Math.max(9e4,blob.size/40);  // al minimo ~40 KB/s
  const mk=()=>{const fd=new FormData();fd.append('chat_id',String(c.chat));fd.append('disable_notification','true');fd.append('caption',caption);fd.append('document',blob,name);return fd};
  for(let a=0;;a++){
    let r,viaX=false;
    try{
      if(LS.get('archivio.tgXhr')!=='0'){
        try{r=await xhrPost(url,mk(),onp,ms);viaX=true}
        catch(e){if(e.name==='AbortError')throw e;r=await fetchPost(url,mk(),ms);const nx=(+LS.get('archivio.tgXhrF')||0)+1;LS.set('archivio.tgXhrF',nx);if(nx>=2)LS.set('archivio.tgXhr','0')}   // fetch passa e XHR no: niente percentuale su questo telefono
      }else r=await fetchPost(url,mk(),ms);
    }catch(e){if(a<2&&navigator.onLine!==false&&!document.hidden){await wait(3e3*(a+1));continue}throw e.name==='AbortError'?new Error('rete troppo lenta'):e}
    const j=r.j||{};if(j.ok){onp&&onp(1);if(viaX)LS.set('archivio.tgXhrF',0);return}
    const ra=j.parameters&&j.parameters.retry_after;if(ra&&a<3){await wait((ra+1)*1e3);continue}   // troppi invii ravvicinati
    if(r.status>=500&&a<2){await wait(4e3);continue}
    throw new Error(j.description||('errore '+r.status));
  }
}
async function tgRun(manual,full){
  const c=tgCfg();if(!c||TGRUN||!BOOTED)return;const gen=LS.get('archivio.tg'),same=()=>{if(LS.get('archivio.tg')!==gen)throw new Error('collegamento cambiato')};
  let sent={};try{sent=JSON.parse(LS.get('archivio.tgSent')||'{}')||{}}catch(e){}
  if(LS.get('archivio.tgV')!=='3'){for(const i of items.values())if((i.size||0)>45*1048576)delete sent[i.id];LS.set('archivio.tgSent',JSON.stringify(sent));LS.set('archivio.tgV','3')}   // la v45 saltava i file sopra i 45 MB: ora si mandano a pezzi
  // Anche gli ID importati come «constructor» devono avere un file nella prima copia.
  sent=Object.assign(Object.create(null),sent);
  const have=full?Object.create(null):sent;   // completo: ogni file si rimanda; la lista di ciò che è nella chat resta
  if(IMPORTING){if(manual)toast('Attendi la fine del ripristino');return}
  const rev=bkRev,started=Date.now(),lost=[];
  TGRUN={msg:'Verifico i dati…',p:0};tgUI();
  let live;
  try{live=await backupSnapshot()}
  catch(e){TGRUN=null;TGERR='Archivio non disponibile';tgUI();return}
  const ids=new Set(live.map(i=>i.id));
  const ch=live.filter(i=>have[i.id]!==sig(i)),del=Object.keys(sent).filter(id=>!ids.has(id));
  const fsig=h32(JSON.stringify([...FOLDERS.values()])),fchg=FOLDERS.size>0&&(full||fsig!==LS.get('archivio.tgFold'));
  // Le preferenze viaggiano con ogni invio; da sole partono solo con «Invia ora», per non riempire la chat.
  const prefs=prefsNow(),psig=h32(prefKey(prefs)),pchg=!!manual&&Object.keys(prefs).length>0&&psig!==LS.get('archivio.tgPref');
  if(!ch.length&&!del.length&&!fchg&&!pchg){TGRUN=null;if(manual)toast(full?'Non c\'è niente da inviare':'Niente di nuovo da inviare');
    // Tutto è già nella chat: la copia è aggiornata a questo momento, anche se non c'era nulla da mandare.
    if(live.length&&rev===bkRev){TGERR='';LS.set('archivio.tgFail','');LS.set('archivio.lastBackup',Math.max(started,+LS.get('archivio.lastBackup')||0));lastLabel();if($('#list>.bkbar,.drawer>.bkbar'))render();else backupDot()}
    tgUI();return}
  const total=ch.reduce((t,i)=>t+JSON.stringify(i).length+256+(i.kind==='note'?String(i.body||'').length*3:have[i.id]?0:(i.size||0)+3e4),0)||1;
  let k=0,doneB=0,delivered=0;
  TGRUN={msg:'Preparo il backup…',p:0};tgUI();
  const prog=f=>{if(!TGRUN)return;TGRUN.p=Math.min(.99,(doneB+bytesNow*f)/total);tgUIq()};let bytesNow=0;
  try{
    const Z=await jszip(),key=await aesKey(b64d(LS.get('archivio.tgKey'))),salt=b64d(c.salt);
    const d=new Date(),stamp=d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate())+' '+pad2(d.getHours())+'.'+pad2(d.getMinutes())+'.'+pad2(d.getSeconds());
    const when=d.toLocaleString(LC,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
    const clean=zclean;let zip,uniq,meta,bytes,done;
    const fresh=()=>{zip=new Z();uniq=znamer();meta=[];bytes=0;done=[]};fresh();
    // le parti si chiudono quando la prossima cosa non ci sta più; ogni parte inviata è subito segnata, così un'interruzione riparte da lì
    const flush=async final=>{
      if(!bytes&&!(final&&(del.length||fchg||pchg)))return;
      k++;const one=final&&k===1;
      zip.file('_archivio/archivio.json',JSON.stringify({v:3,delta:true,at:Date.now(),part:k,final,items:meta,deleted:final?del:[],all:final?[...ids]:undefined,folders:[...FOLDERS.values()],prefs}));
      TGRUN.msg=one?'Invio il backup…':'Invio parte '+k+'…';tgUI();
      const enc=await encBuf(await zip.generateAsync({type:'arraybuffer',compression:'STORE'}),key,salt);
      bytesNow=bytes;prog(0);
      // Telegram può ricevere la parte senza che la risposta arrivi: segnata senza firma si rimanda intera, ma se il file viene eliminato lo si dichiara.
      same();for(const [id] of done)sent[id]??='';LS.set('archivio.tgSent',JSON.stringify(sent));
      await tgSend(c,enc,'Archivio '+stamp+(full?' completo':'')+(one?'':' parte '+k)+'.arcv','🔒 '+(full?'Backup completo':'Backup')+' Archivio · '+when+(one?'':' · parte '+k+(final?' (ultima)':'')),prog);
      delivered++;doneB+=bytes;bytesNow=0;
      same();for(const [id,sg] of done)sent[id]=sg;if(final){del.forEach(id=>delete sent[id]);LS.set('archivio.tgFold',fsig);LS.set('archivio.tgPref',psig)}LS.set('archivio.tgSent',JSON.stringify(sent));fresh();
    };
    const room=async n=>{if(bytes&&bytes+n>TG_LIM)await flush(false)};
    for(const it of ch){
      const sg=sig(it),mj=JSON.stringify(it).length+256,date=new Date(it.updatedAt||it.addedAt||Date.now());
      const dir=zdir(it);
      if(it.kind==='note'){const body=String(it.body||''),n=body.length*3+mj;await room(n);
        const path=uniq(dir,(zcut(clean(itemTitle(it)),50)||'Nota')+'.txt');zip.file(path,body,{date});meta.push({...it,zipPath:path});done.push([it.id,sg]);bytes+=n;continue}
      if(have[it.id]){await room(mj);meta.push({...it,metaOnly:true});done.push([it.id,sg]);bytes+=mj;continue}   // il file è già nella chat: solo i dati
      let blob=null,th=null;try{blob=await get('blobs',it.id)}catch(e){}
      if(!fitsBlob(blob,it)||!await blobReadable(blob)){lost.push(it.name||it.id);delete sent[it.id];continue}   // non segnato: si riprova al prossimo invio
      try{const t=await get('thumbs',it.id);if(t)th=await t.arrayBuffer()}catch(e){}
      const tn=th?th.byteLength:0,name=clean(it.name)||'file';
      if(blob.size<=TG_CH){
        const data=await blob.arrayBuffer(),n=data.byteLength+tn+mj;await room(n);
        const path=uniq(dir,name);zip.file(path,data,{date,binary:true});if(th)zip.file('_archivio/anteprime/'+it.id+'.jpg',th,{binary:true});
        meta.push({...it,zipPath:path});done.push([it.id,sg]);bytes+=n;
      }else{   // file grandi (video lunghi): spezzati in pezzi da 28 MB, ricomposti all'importazione
        const nch=Math.ceil(blob.size/TG_CH);
        for(let q=0;q<nch;q++){
          const data=await blob.slice(q*TG_CH,Math.min(blob.size,(q+1)*TG_CH)).arrayBuffer(),lastc=q===nch-1,n=data.byteLength+(lastc?tn+mj:0);await room(n);
          zip.file('_archivio/pezzi/'+it.id+'/'+q,data,{binary:true});bytes+=n;
          if(lastc){if(th)zip.file('_archivio/anteprime/'+it.id+'.jpg',th,{binary:true});meta.push({...it,chunks:nch});done.push([it.id,sg])}
        }
      }
    }
    await flush(true);
    same();
    if(lost.length){
      LS.set('archivio.tgSent',JSON.stringify(sent));TGRUN=null;
      TGERR=(k?'Copia parziale':'Invio saltato')+' · esclusi '+lostNames(lost);LS.set('archivio.tgFail',Date.now());tgUI();render();
      toast(TGERR,()=>tgRun(true,full),9000,'Riprova');return
    }
    TGRUN=null;TGERR='';LS.set('archivio.tgFail','');LS.set('archivio.tgLast',Date.now());
    if(rev!==bkRev){
      tgUI();toast('Invio terminato · restano modifiche da inviare');tgTimer=setTimeout(tgAuto,4000);return
    }
    LS.set('archivio.lastBackup',Math.max(started,+LS.get('archivio.lastBackup')||0));tgUI();lastLabel();render();
    if(full){LS.set('archivio.tgFullAt',started);toast('Backup completo inviato'+(k>1?' in '+k+' parti':'')+'. Conserva le copie precedenti fino alla verifica del ripristino',null,7000)}
    else if(manual)toast(k>1?'Backup inviato su Telegram in '+k+' parti':'Backup inviato su Telegram');
  }catch(e){
    TGRUN=null;const msg=e&&e.name==='TypeError'?'Telegram non raggiungibile':'Errore: '+String(e&&e.message||e).slice(0,80);TGERR=msg+(delivered?' · parti inviate '+delivered:'');LS.set('archivio.tgFail',Date.now());tgUI();render();
    const lastErr=+LS.get('archivio.tgErrAt')||0;if(manual||Date.now()-lastErr>6*36e5){LS.set('archivio.tgErrAt',Date.now());toast('Backup su Telegram non riuscito · '+msg,null,4000)}
  }
}
