(()=>{
'use strict';
pageLang(document.getElementById('vaultDlg'));
const el=id=>document.getElementById(id);
const dlg=el('vaultDlg'),body=el('vaultBody'),status=el('vaultStatus');
const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
const magic=encoder.encode('AV01'),limit=32*1024*1024;
const random=n=>crypto.getRandomValues(new Uint8Array(n));
const message=text=>{status.textContent=text};
let generation=0,session=null,timer,preview,transaction,editor=null;

function clearPreview(){
  if(preview)URL.revokeObjectURL(preview);
  preview=null
}
function lock(){
  if(editor){if(editor.field.value.trim())editor.saved=null;saveDraft(editor)}
  editor=null;
  generation++;clearTimeout(timer);
  if(transaction)try{transaction.abort()}catch{}
  session=null;clearPreview();body.replaceChildren();message('');
  if(dlg.open)dlg.close()
}
function resetTimer(){
  clearTimeout(timer);
  if(dlg.open)timer=setTimeout(lock,120000)
}
el('vaultClose').onclick=lock;
// Anche annullare la scelta di un file emette «cancel», che risale fin qui: non deve bloccare la Cassaforte.
dlg.oncancel=e=>{if(e.target!==dlg)return;e.preventDefault();lock()};
dlg.addEventListener('keydown',e=>{e.stopPropagation();resetTimer()});
for(const event of ['pointerdown','input','scroll'])dlg.addEventListener(event,resetTimer,true);
window.addEventListener('pagehide',lock);
window.addEventListener('featureschange',()=>{if(!window.enabled('vault'))lock()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)lock()});
window.addEventListener('drop',e=>{if(dlg.open){e.preventDefault();e.stopImmediatePropagation()}},true);

function check(token){
  if(generation!==token||!dlg.open)throw new Error('Cassaforte bloccata')
}
function fail(text){throw new Error(text)}
async function run(action){
  if(body.inert)return;
  const token=generation;
  body.inert=true;message('Operazione in corso…');
  try{await action(token)}
  catch(e){
    if(generation===token)message(e instanceof DOMException?'Operazione interrotta. Verifica spazio e disponibilità del browser.':e.message)
  }finally{if(generation===token)body.inert=false}
}

// La transazione rifiuta scritture basate su una versione obsoleta aperta in un'altra scheda.
function storage(token,next,dropDraft){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('archivio-cassaforte',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('sealed');
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{
      const db=req.result;
      if(token!==generation){db.close();reject(new Error('Bloccata'));return}
      let tx;
      try{tx=transaction=db.transaction('sealed',next?'readwrite':'readonly')}
      catch(e){db.close();reject(e);return}
      let read,conflict=false;
      tx.oncomplete=tx.onabort=event=>{
        db.close();if(transaction===tx)transaction=null;
        if(event.type==='complete')resolve(read.result);
        else reject(conflict?new Error('Modifica in un’altra finestra. Chiudi e riapri la cassaforte.'):tx.error||new Error('Operazione interrotta.'))
      };
      let store;
      try{store=tx.objectStore('sealed');read=store.get('data')}
      catch(e){tx.abort();reject(e);return}
      read.onsuccess=()=>{
        if(!next)return;
        if((read.result?.revision??null)!==(session?.revision??null)){conflict=true;tx.abort();return}
        store.put(next,'data');
        if(dropDraft)store.delete('draft')
      };
    }
  })
}
/* La nota che si sta scrivendo si conserva cifrata, con la stessa chiave, accanto alla cassaforte: il blocco può arrivare
   in qualsiasi momento. Le scritture sono in fila, così una bozza vecchia non torna dopo il salvataggio. */
const draftMagic=encoder.encode('AD01');
let draftQueue=Promise.resolve();
function draftStore(mode,action){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('archivio-cassaforte',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('sealed');
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{
      const db=req.result;
      try{
        const tx=db.transaction('sealed',mode),result=action(tx.objectStore('sealed'));
        tx.oncomplete=()=>{db.close();resolve(result?.result)};
        tx.onabort=()=>{db.close();reject(tx.error)}
      }catch(e){db.close();reject(e)}
    }
  })
}
function saveDraft(draft){
  clearTimeout(draft.timer);
  const text=draft.field.value,{key}=draft;
  draftQueue=draftQueue.then(async()=>{
    if(draft.done||draft.saved===text)return;
    let value=null;
    if(text.trim()){
      const iv=random(12);
      value={iv,data:await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:draftMagic},key,encoder.encode(text))}
    }
    await draftStore('readwrite',store=>{if(!draft.done)value?store.put(value,'draft'):store.delete('draft')});
    draft.saved=text
  }).catch(()=>{if(editor===draft)message('Bozza non conservata: salva la nota prima di uscire.')})
}
async function readDraft(key){
  await draftQueue;
  const value=await draftStore('readonly',store=>store.get('draft')).catch(()=>null);
  if(!value)return '';
  try{return decoder.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:value.iv,additionalData:draftMagic},key,value.data))}
  catch{return ''}
}
async function derive(password,salt){
  const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},key,
    {name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
// AV01 | sale (16) | IV (12) | AES-GCM di [lunghezza indice, indice JSON, dati].
async function seal(token,key,salt,rows,dropDraft){
  check(token);
  const index=encoder.encode(JSON.stringify(rows.map(r=>[r.name,r.type,r.bytes.length])));
  const size=4+index.length+rows.reduce((n,r)=>n+r.bytes.length,0);
  if(size>limit||rows.length>1000)fail('Limite della cassaforte superato (32 MiB o 1.000 elementi).');
  const data=new Uint8Array(size);
  new DataView(data.buffer).setUint32(0,index.length);
  data.set(index,4);
  let offset=4+index.length;
  for(const row of rows){data.set(row.bytes,offset);offset+=row.bytes.length}
  const iv=random(12);
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:magic},key,data);
  const blob=new Blob([magic,salt,iv,cipher],{type:'application/octet-stream'});
  const revision=Array.from(iv).join('-');
  check(token);await storage(token,{revision,blob},dropDraft);check(token);
  session={key,salt,rows,revision,blob};render()
}
async function decrypt(blob,password){
  if(!blob||blob.size>limit+48||blob.size<54)fail('Formato della copia non valido.');
  const raw=new Uint8Array(await blob.arrayBuffer());
  if(!magic.every((b,i)=>raw[i]===b))fail('Scegli una copia .avlt della cassaforte.');
  const salt=raw.slice(4,20),iv=raw.slice(20,32),key=await derive(password,salt);
  try{
    const buffer=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:magic},key,raw.subarray(32));
    let offset=4+new DataView(buffer).getUint32(0);
    const index=JSON.parse(decoder.decode(new Uint8Array(buffer,4,offset-4)));
    if(!Array.isArray(index)||index.length>1000)throw Error();
    const rows=index.map(([name,type,size])=>{
      if(typeof name!=='string'||!['file','note'].includes(type)||!Number.isSafeInteger(size)||size<0)throw Error();
      const bytes=new Uint8Array(buffer,offset,size);offset+=size;
      if(type==='note')decoder.decode(bytes);
      return {name,type,bytes}
    });
    if(offset!==buffer.byteLength)throw Error();
    return {salt,key,rows}
  }catch{fail('Password errata o copia danneggiata.')}
}
function download(blob,name){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function screen(html){
  editor=null;
  clearPreview();message('');body.innerHTML=html;dlg.scrollTop=0;resetTimer()
}
function credentials(existing,backup){
  const create=!existing&&!backup;
  const label=create?'Crea cassaforte':backup?'Ripristina copia':'Sblocca';
  screen('<form id="vaultForm"><input class="rmsg" id="vaultPass" aria-label="Password" required type="password" autocomplete="'+(create?'new-password':'current-password')+'" placeholder="'+(create?'Password di almeno 12 caratteri':'Password')+'">'+
    (create?'<input class="rmsg" id="vaultConfirm" required type="password" autocomplete="new-password" placeholder="Ripeti la password" aria-label="Ripeti la password">':'')+
    '<button class="vwide vmain" id="vaultUnlock">'+label+'</button></form>'+
    (existing?'':backup?'<button class="vwide" id="vaultBack">Annulla</button>':'<input id="vaultRestore" hidden type="file"><button class="vwide" id="vaultImport">Ripristina copia cifrata</button>')+
    '<p>AES-GCM a 256 bit. Blocco automatico in background e dopo 2 minuti di inattività. Una nota non ancora salvata resta cifrata e si riapre allo sblocco.</p>');
  if(backup)el('vaultBack').onclick=()=>credentials(null);
  if(create){
    el('vaultImport').onclick=()=>el('vaultRestore').click();
    el('vaultRestore').onchange=e=>{
      if(!body.contains(e.target))return;
      const file=e.target.files[0];if(file)credentials(null,file)
    }
  }
  el('vaultForm').onsubmit=e=>{
    e.preventDefault();
    const password=el('vaultPass').value;
    if(create&&(password.trim().length<12||password!==el('vaultConfirm').value)){
      message('Inserisci due password uguali di almeno 12 caratteri.');return
    }
    e.target.reset();
    run(async token=>{
      if(create){
        const salt=random(16);
        await seal(token,await derive(password,salt),salt,[]);return
      }
      const data=await decrypt(backup||existing.blob,password);check(token);
      if(backup){await seal(token,data.key,data.salt,data.rows);return}
      const draft=await readDraft(data.key);check(token);
      session={...existing,...data};
      if(draft){compose(draft);message('Nota non salvata recuperata.')}else render()
    })
  }
}
function display(row){
  screen('<button id="vaultBack">Indietro</button><h3></h3><div id="vaultContent"></div>');
  el('vaultBack').onclick=render;body.querySelector('h3').textContent=row.name;
  const target=el('vaultContent');
  if(row.type==='note'){
    const text=document.createElement('pre');text.textContent=decoder.decode(row.bytes);target.append(text);return
  }
  const blob=new Blob([row.bytes],{type:'application/octet-stream'});
  if(/\.(jpe?g|png|gif|webp)$/i.test(row.name)){
    const image=document.createElement('img');image.alt=row.name;
    image.src=preview=URL.createObjectURL(blob);target.append(image)
  }
  target.insertAdjacentHTML('beforeend','<p>La copia scaricata sarà leggibile fuori dalla cassaforte.</p><button class="vwide" id="vaultDownload">Scarica copia in chiaro</button>');
  el('vaultDownload').onclick=()=>download(blob,row.name)
}
function compose(text=''){
  const {rows,key,salt}=session;
  screen('<textarea class="rmsg" spellcheck="false" autocorrect="off" autocomplete="off" id="vaultText" aria-label="Nota privata" placeholder="Nota privata"></textarea><div class="vgrid"><button id="vaultBack">Annulla</button><button id="vaultSave" class="vmain">Salva</button></div>');
  const field=el('vaultText'),draft=editor={field,key,done:false,saved:text};
  field.value=text;field.focus();
  field.oninput=()=>{clearTimeout(draft.timer);draft.timer=setTimeout(saveDraft,300,draft)};
  el('vaultBack').onclick=()=>{field.value='';saveDraft(draft);render()};
  el('vaultSave').onclick=()=>{
    const text=field.value;
    if(!text.trim()){message('Scrivi la nota prima di salvarla.');return}
    run(async token=>{
      saveDraft(draft);await draftQueue;check(token);
      draft.done=true;
      try{await seal(token,key,salt,[...rows,{name:text.trim().split('\n')[0].slice(0,60),type:'note',bytes:encoder.encode(text)}],true)}
      catch(e){draft.done=false;throw e}
    })
  }
}
function render(){
  const {rows,key,salt,blob}=session;
  screen('<div class="vgrid"><button id="vaultNote">Nuova nota</button><button id="vaultAdd">Aggiungi file</button></div>'+
    '<input id="vaultFiles" hidden type="file" multiple><div id="vaultList"></div>'+
    '<p>Gli originali restano sul dispositivo. Limite totale di 32 MiB. Il ripristino è disponibile su un dispositivo senza cassaforte.</p>'+
    '<button id="vaultExport" class="vwide vmain">Esporta copia cifrata</button>');
  const list=el('vaultList');
  if(!rows.length)list.textContent='Cassaforte vuota';
  rows.forEach((row,i)=>{
    const line=document.createElement('div');line.className='vline';
    line.innerHTML='<button class="vname"></button><button class="vdel">Elimina</button>';
    line.firstChild.textContent=row.name;line.firstChild.onclick=()=>display(row);
    line.lastChild.onclick=()=>{
      if(confirm('Eliminare definitivamente «'+row.name+'» dalla cassaforte?'))
        run(token=>seal(token,key,salt,rows.filter((_,index)=>index!==i)))
    };
    list.append(line)
  });
  el('vaultNote').onclick=()=>compose();
  el('vaultAdd').onclick=()=>el('vaultFiles').click();
  el('vaultFiles').onchange=e=>{
    // Il selettore di sistema può rispondere dopo il blocco o una nuova apertura.
    if(!body.contains(e.target)||!dlg.open)return;
    const files=[...e.target.files];e.target.value='';if(!files.length)return;
    run(async token=>{
      if(rows.length+files.length>1000||files.reduce((n,f)=>n+f.size,blob.size-48)>limit)fail('Spazio insufficiente nella cassaforte.');
      const next=[...rows];
      for(const file of files){check(token);next.push({name:file.name,type:'file',bytes:new Uint8Array(await file.arrayBuffer())})}
      await seal(token,key,salt,next)
    })
  };
  el('vaultExport').onclick=()=>download(blob,'Cassaforte-'+new Date().toLocaleDateString('sv')+'.avlt')
}
el('openVault')?.addEventListener('click',()=>{
  if(!window.enabled('vault')||dlg.open)return;
  dlg.showModal();resetTimer();body.inert=false;
  if(!window.crypto?.subtle||!window.indexedDB){message('Servono HTTPS e memoria locale disponibile.');return}
  run(async token=>{
    const record=await storage(token);check(token);
    credentials(record)
  })
})
})();
