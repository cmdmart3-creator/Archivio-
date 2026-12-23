/* ---------- cartella suggerita per un file ---------- */
/* Tutto sul dispositivo, solo da ciò che l'app ha già letto. Nell'ordine: il nome di una cartella nel nome del file,
   file simili già sistemati, categoria del documento, foto scattate insieme ad altre. Nel dubbio non propone niente. */
const suggestFolder=(()=>{
  // Parole che non dicono di che cosa parla un file.
  const PLAIN=new Set(('image immagine immagini photo foto picture screenshot schermata scansione scan scansioni documento documenti document file copia copy nuovo nuova senza titolo untitled whatsapp telegram video audio download allegato pagina pagine page definitivo finale versione '
    +'gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre lunedi martedi mercoledi giovedi venerdi sabato domenica oggi data nome cognome numero codice indirizzo telefono email mail http https '
    +'della delle dello degli dalla dalle dallo dagli nella nelle nello negli sulla sulle sullo sugli alla alle allo agli questa questo queste questi quella quello quelle quelli sono essere stato stata stati state come anche dove quando perche oppure ogni tutti tutte tutto tutta dopo prima entro presso tramite verso sotto sopra altri altre altro altra viene vengono deve devono puo possono hanno aveva cosi solo molto piu meno loro nostro vostro with from this that your have').split(' '));
  // Nome della cartella da creare e inizi di parola con cui riconoscerne una già presente.
  const HOMES={
    'Bolletta':['Bollette','bollett','utenz','casa'],'Assicurazione':['Assicurazioni','assicuraz','polizz'],
    'Documento personale':['Documenti personali','personal','document','identita'],'Salute':['Salute','salute','sanit','medic','referti'],
    'Viaggio':['Viaggi','viagg','vacanz'],'Garanzia':['Garanzie','garanz'],'Fattura':['Fatture','fattur'],
    'Ricevuta':['Ricevute','ricevut','scontrin'],'Contratto':['Contratti','contratt']
  };
  const HEAD=3000,NEAR=6*36e5,WC=new WeakMap(),CC=new WeakMap();
  const stem=n=>String(n||'').replace(/\.[a-z0-9]{1,5}$/i,'').replace(/(\p{Ll})(?=\p{Lu})/gu,'$1 ');
  const tokens=s=>norm(s).match(/[a-z]{3,}/g)||[];
  const quote=i=>'«'+itemTitle(i)+'»';
  // Peso delle parole: nel nome contano tre volte.
  function words(i){
    let w=WC.get(i);if(w)return w;w=new Map();
    const add=(s,n)=>{for(const t of s)if(t.length>3&&!PLAIN.has(t))w.set(t,Math.max(w.get(t)||0,n))};
    add(tokens(String(i.kind==='note'?i.body||'':i.text||'').slice(0,HEAD)),1);
    add(tokens(stem(i.kind==='note'?itemTitle(i):i.name)),3);
    WC.set(i,w);return w
  }
  // Conta di più il nome, poi l'inizio del testo; se due categorie si equivalgono non sceglie.
  function category(i){
    if(CC.has(i))return CC.get(i);
    const name=norm(stem(i.name)).replace(/[_-]+/g,' '),text=norm(String(i.text||'').slice(0,20000)),found=[];
    if(i.kind!=='video'&&i.kind!=='note')for(const [cat,rule] of documentRules){
      const all=new RegExp(rule.source,'g'),inName=name.match(rule);let score=inName?6:0,word=inName?.[0]||'',n=0;
      for(const m of text.matchAll(all)){score+=m.index<400?3:1;word=word||m[0];if(++n===4)break}
      if(score>1)found.push({cat,score,why:(inName?'Nel nome: «':'Contiene «')+word.replace(/identita$/,'identità')+'»'})
    }
    found.sort((a,b)=>b.score-a.score);
    const best=found[0]&&found[0].score>(found[1]?.score||0)?found[0]:null;
    CC.set(i,best);return best
  }
  const tally=(m,k,n=1)=>m.set(k,(m.get(k)||0)+n);
  // La prima voce, solo se stacca la seconda.
  const leader=(m,gap)=>{const [a,b]=[...m].sort((x,y)=>y[1]-x[1]);return a&&(!b||a[1]>=b[1]*gap)?a:null};
  // Le parole rare tra i file già sistemati pesano di più. Pesi e lunghezze si calcolano una volta per tutti i file nuovi.
  function weigh(filed){
    const df=new Map(),rare=new Map();for(const i of filed)for(const t of words(i).keys())tally(df,t);
    const idf=t=>{let v=rare.get(t);if(v===undefined)rare.set(t,v=Math.log(1+(filed.length+1)/(1+(df.get(t)||0)))**2);return v};
    const size=w=>{let n=0;for(const [t,k] of w)n+=k*k*idf(t);return Math.sqrt(n)};
    return {idf,size,rows:filed.map(i=>({i,w:words(i),len:size(words(i))}))}
  }
  function alike(item,{idf,size,rows}){
    const mine=words(item);if(!mine.size)return null;
    const len=size(mine),parts=[...mine].map(([t,k])=>[t,k*idf(t)]),close=[];
    for(const {i,w,len:other} of rows){
      let dot=0;for(const [t,k] of parts){const n=w.get(t);if(n)dot+=k*n}
      const sim=dot&&dot/(len*other);if(sim>=.3)close.push({i,sim})
    }
    // Ogni cartella vale quanto i suoi tre file più simili.
    close.sort((a,b)=>b.sim-a.sim);const sum=new Map(),seen=new Map();
    for(const {i,sim} of close){if((seen.get(i.folderId)||0)<3){tally(seen,i.folderId);tally(sum,i.folderId,sim)}}
    const top=leader(sum,1.4);if(!top)return null;
    const near=close.find(c=>c.i.folderId===top[0]);
    return {fid:top[0],why:'Simile a '+quote(near.i),sim:near.sim}
  }
  return list=>{
    const folders=fList().filter(f=>!f.smart),out=new Map(),skip=new Set(list.map(i=>i.id));
    const filed=[...items.values()].filter(i=>live(i)&&!i.note&&!skip.has(i.id)&&folderOf(i)).sort((a,b)=>b.addedAt-a.addedAt).slice(0,1500),base=weigh(filed);
    for(const item of list){
      const own=new Set(tokens(stem(item.name)));
      const named=folders.filter(f=>{const w=tokens(f.name);return w.length&&!w.every(t=>PLAIN.has(t))&&w.every(t=>own.has(t)||wordForms(t).some(x=>own.has(x)))});
      const like=alike(item,base);
      if(like&&like.sim>=.6){out.set(item.id,like);continue}
      if(named.length===1){out.set(item.id,{fid:named[0].id,why:'Nel nome: «'+named[0].name+'»'});continue}
      if(like){out.set(item.id,like);continue}
      const c=category(item);
      if(c){
        const used=new Map();for(const i of filed)if(category(i)?.cat===c.cat)tally(used,i.folderId);
        const [name,...starts]=HOMES[c.cat];let f=FOLDERS.get(leader(used,1.5)?.[0]);
        for(const s of starts)f=f||folders.find(x=>tokens(x.name).some(t=>t.startsWith(s)));
        out.set(item.id,f?{fid:f.id,why:c.why}:{make:name,why:c.why});continue
      }
      if(item.takenAt&&isMedia(item)){
        const day=filed.filter(i=>i.takenAt&&Math.abs(i.takenAt-item.takenAt)<NEAR),by=new Map();for(const i of day)tally(by,i.folderId);
        const top=leader(by,3);if(top&&top[1]>1)out.set(item.id,{fid:top[0],why:'Scattata vicino ad altre '+top[1]+' foto'})
      }
    }
    return out
  }
})();
