/* ---------- miniature di documenti, fogli e testi ---------- */
/* Un'anteprima semplificata dell'inizio del file, ingrandita quanto basta per riconoscerla negli elenchi: non è la pagina
   di Word né quella di Excel. Si disegna solo su canvas: niente finisce nella pagina e niente si scarica dalla rete.
   Lavora in bgPump, un file alla volta, e si ferma quando l'utente scorre, scrive o ha qualcosa di aperto. */
const PAPER=(()=>{
  const MB=1048576,S=360,PAD=34,INK='#15151a',BODY='#3a3a42',KEY='archivio.paper';
  const SANS='-apple-system,system-ui,"Segoe UI",Roboto,sans-serif',MONO='ui-monospace,Menlo,Consolas,monospace';
  const WORD=new Set('docx docm dotx doc dot odt ott rtf'.split(' '));
  // Word e OpenDocument si leggono a pezzi; gli altri formati stanno interi in memoria.
  const kind=it=>{
    const e=extLow(it.name);
    if(it.kind==='doc'&&WORD.has(e))return it.size<=(/^(doc|dot|rtf)$/.test(e)?10:60)*MB?'word':'';
    if(it.kind==='doc'&&richOf(it.name)==='sheet')return it.size<=8*MB?'sheet':'';
    return it.kind==='text'?/^[ct]sv$/.test(e)?'csv':'text':''
  };

  /* --- tentativi --- */
  // Restano su questo dispositivo, fuori dai dati e dalle copie. 1: iniziato e mai finito, si riprova una volta. 2: non riesce.
  const tries=()=>{try{const v=JSON.parse(LS.get(KEY)||'{}');return v&&typeof v==='object'&&!Array.isArray(v)?v:{}}catch(e){return {}}};
  function mark(id,n){
    const all=tries();if(n)all[id]=n;else if(id in all)delete all[id];else return;
    for(const k in all)if(!items.has(k))delete all[k];
    LS.set(KEY,JSON.stringify(all))
  }

  /* --- disegno --- */
  function lines(g,text,x,y,w,size,lh,max){
    let line='',n=0;
    const put=()=>{y+=size*lh;if(++n<=max&&y<S+size)g.fillText(line,x,y);line=''};
    for(let word of text.slice(0,900).split(/\s+/)){
      const next=line?line+' '+word:word;
      if(g.measureText(next).width<=w){line=next;continue}
      if(line)put();
      // Un indirizzo lungo, o una lingua senza spazi, va a capo dove finisce la riga.
      while(word&&n<max&&y<S&&g.measureText(word).width>w){
        let k=word.length;while(k>1&&g.measureText(word.slice(0,k)).width>w)k=Math.min(k-1,Math.ceil(k*w/g.measureText(word.slice(0,k)).width));
        line=word.slice(0,k);word=word.slice(k);put()
      }
      line=word;if(n>=max||y>S)return y
    }
    if(line)put();return y
  }
  const font=(g,weight,size,family=SANS)=>{g.font=weight+' '+size+'px '+family};
  const NUM=/^[-+(]?\s*(?:[€$£]\s*)?\d[\d.,' ]*\s*(?:%|€|\$|£)?\)?$/;
  function table(g,rows,x,y,w,size){
    rows=rows.map(r=>Array.from(r,v=>String(v??'').replace(/\s+/g,' ').trim().slice(0,60)));
    const h=size*1.7,gap=size*.32,cols=Math.min(12,rows.reduce((a,r)=>Math.max(a,r.length),0)),wide=[];
    // Una colonna è larga quanto il suo contenuto; quelle che non ci stanno restano fuori.
    for(let k=0,sum=0;k<cols&&sum<w;k++){
      let m=size*1.6;rows.forEach((r,n)=>{font(g,n?400:700,size);m=Math.max(m,g.measureText(r[k]||'').width+gap*2+2)});
      sum+=wide[k]=Math.min(m,w*.55)
    }
    const sum=wide.reduce((a,b)=>a+b,0);if(sum<w&&wide.length)wide.forEach((v,k)=>wide[k]=v*w/sum);
    g.save();g.beginPath();g.rect(x-1,0,w+2,S);g.clip();g.lineWidth=1.6;
    rows.forEach((r,n)=>{
      if(y>S)return;let cx=x;
      if(!n){g.fillStyle='#dde5ee';g.fillRect(x,y,w,h)}
      wide.forEach((cw,k)=>{
        const v=r[k]||'',right=NUM.test(v);
        g.save();g.beginPath();g.rect(cx,y,cw,h);g.clip();font(g,n?400:700,size);g.fillStyle=n?BODY:INK;
        g.textAlign=right?'right':'left';g.fillText(v,right?cx+cw-gap:cx+gap,y+h*.69);g.restore();
        g.strokeStyle='#b4bcc7';g.strokeRect(cx,y,cw,h);cx+=cw
      });
      y+=h
    });
    g.restore();return y
  }
  const BLOCKS='p,h1,h2,h3,h4,h5,h6,li,div,section,blockquote,table,pre';
  async function word(g,name,blob){
    const d=await DOCS.read(name,blob,true),root=DOCS.clean(d.html),w=S-PAD*2;let y=22,ink=0,pics=0;
    async function picture(im){
      const n=im.dataset.r;if(!n||pics>=3||extLow(n)==='svg')return;pics++;
      let v;
      try{
        const b=await d.res?.(n);if(!b||b.size>12*MB)return;
        v=await decode(b);const vw=v.width,vh=v.height;if(vw<24||vh<12)return;
        const k=Math.min(w/vw,S*.42/vh);g.drawImage(v,PAD,y+8,vw*k,vh*k);y+=vh*k+14;ink++
      }catch(e){}finally{dropVis(v)}
    }
    async function walk(n){
      for(const b of n.childNodes){
        if(y>S)return;
        if(b.nodeType===3||b.nodeType===1&&!b.matches(BLOCKS)&&!b.querySelector(BLOCKS)){
          if(b.localName==='img')await picture(b);else if(b.nodeType===1)for(const im of b.querySelectorAll('img'))await picture(im);
          const t=b.textContent.trim();if(t){font(g,400,22);g.fillStyle=BODY;y=lines(g,t,PAD,y,w,22,1.36,9)+7;ink++}
          continue
        }
        if(b.nodeType!==1)continue;
        const tab=b.localName==='table'?b:b.classList.contains('rtab')?b.firstElementChild:null;
        if(tab){
          for(const im of tab.querySelectorAll('img'))await picture(im);
          const rows=[...tab.rows].slice(0,14).map(r=>[...r.cells].map(c=>c.textContent)),full=rows.filter(r=>r.some(v=>v.trim()));
          if(full.length&&y<S){y=table(g,full,PAD,y+10,w,20)+10;ink++}continue
        }
        if(b.querySelector(BLOCKS)){await walk(b);continue}
        for(const im of b.querySelectorAll('img'))await picture(im);
        const t=b.textContent.trim(),l=+/^h(\d)$/.exec(b.localName)?.[1]||0;if(!t||y>S)continue;ink++;
        if(l){const size=l===1?40:l===2?31:27;font(g,700,size);g.fillStyle=INK;y=lines(g,t,PAD,y+(ink>1?6:0),w,size,1.16,3)+7}
        else{const dot=b.localName==='li'||b.dataset.l?14:0;font(g,400,22);g.fillStyle=BODY;y=lines(g,(b.localName==='li'?'• ':'')+t,PAD+dot,y,w-dot,22,1.36,9)+8}
      }
    }
    await walk(root);return ink>0
  }
  function grid(g,rows){
    rows=rows.filter(r=>r.some(v=>String(v??'').trim())).slice(0,12);if(!rows.length)return false;
    // Molti fogli lasciano vuote le prime colonne.
    const from=Math.min(...rows.map(r=>r.findIndex(v=>String(v??'').trim())));
    table(g,rows.map(r=>r.slice(from,from+12)),16,24,S-16,28);return true
  }
  function plain(g,name,text){
    // Un file binario con il nome di un testo non ha righe da mostrare.
    if(/\0/.test(text)||(text.match(/[\x01-\x08\x0e-\x1f\uFFFD]/g)||[]).length>text.length*.02)return false;
    const e=extLow(name),prose=['txt','md','markdown','srt','vtt',''].includes(e)||e===name.toLowerCase(),md=/^(md|markdown)$/.test(e);let y=24,ink=0;
    for(const l of text.replace(/^\s*\n/,'').split(/\r\n?|\n/)){
      if(y>S)break;
      if(!l.trim()){if(ink)y+=prose?14:22;continue}
      ink++;
      if(!prose){font(g,400,22,MONO);g.fillStyle=BODY;y+=29;g.fillText(l.slice(0,80).replace(/\t/g,'  '),PAD-6,y);continue}
      const big=md&&/^#{1,3}\s/.test(l);
      font(g,big?700:400,big?34:24);g.fillStyle=big?INK:BODY;
      y=lines(g,md?l.replace(/^#+\s*/,'').replace(/\*\*|__|`/g,''):l,PAD,y,S-PAD*2,big?34:24,big?1.18:1.36,8)+4
    }
    return ink>0
  }
  // Restituisce un canvas, o null se non c'è niente da mostrare. Gli errori dicono perché.
  async function draw(it,blob,alive){
    const how=kind(it);if(!how||!blob.size)return null;
    const c=document.createElement('canvas');c.width=c.height=S;
    const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,S,S);
    let ok=false;
    try{
      if(how==='word')ok=await word(g,it.name,blob);
      else if(how==='sheet')ok=(await DOCS.sheets(blob,alive,40)||[]).slice(0,3).some(s=>grid(g,s.rows));
      else{const p=await textPreview(blob,8000);ok=how==='csv'?grid(g,DOCS.csv(p.text,p.partial)):plain(g,it.name,p.text)}
      return ok?c:null
    }finally{if(!ok)dropVis(c)}
  }

  /* --- in background --- */
  let last=0,again=0;
  for(const type of ['scroll','touchstart','touchmove','pointerdown','wheel','keydown'])window.addEventListener(type,()=>{last=performance.now()},{capture:true,passive:true});
  const calm=()=>!panelOpen()&&performance.now()-last>1200;
  const pause=ms=>new Promise(r=>setTimeout(r,ms));
  const wants=it=>it.kind!=='note'&&!it.trashedAt&&!thumbs.has(it.id)&&!!kind(it);
  // Cambia solo l'icona già sullo schermo: ridisegnare l'elenco per ogni file si vedrebbe.
  function show(it){
    for(const el of document.querySelectorAll('[data-id="'+CSS.escape(it.id)+'"]')){
      const old=el.querySelector('.gl');if(old){old.outerHTML=rowPic(it,true);continue}
      const box=el.querySelector('.fth');if(box&&!box.querySelector('img'))box.innerHTML='<img src="'+thumbs.get(it.id)+'" alt="">'+typeTag(it)
    }
  }
  async function one(it){
    const n=(tries()[it.id]||0)+1;let left=2,c;
    // Il tentativo si annota prima: un file che blocca l'app non deve bloccarla a ogni apertura.
    mark(it.id,n);
    try{
      const blob=await get('blobs',it.id);
      if(blob){
        let live=true;
        try{
          const ready=await withTimeout(DOCS.thumb(it.name,blob).catch(()=>null),10000);
          if(ready)c=ready instanceof Blob?fitCanvas(await decode(ready),S):ready
        }catch(e){}
        if(!c)try{c=await withTimeout(draw(it,blob,()=>live),20000)}finally{live=false}
      }
      if(c){
        const pic=await toJpeg(c,S);let saved=false;
        await tx(['items','thumbs'],'readwrite',t=>onRead(t.objectStore('items').get(it.id),now=>{
          if(now&&!now.trashedAt&&now.name===it.name&&now.size===it.size){t.objectStore('thumbs').put(pic,it.id);saved=true}
        }),true);
        left=0;
        if(saved&&items.has(it.id)&&!thumbs.has(it.id)){thumbs.set(it.id,URL.createObjectURL(pic));show(items.get(it.id))}
      }
    }catch(e){
      const why=String(e?.name==='QuotaExceededError'?'spazio':e?.message||e);
      // Il lettore dei fogli non ancora scaricato e lo spazio finito non dipendono dal file.
      if(/^(rete|spazio)$/.test(why)){mark(it.id,n-1);return false}
      if(/^(timeout|tempo|worker)$|memory|allocat/i.test(why))left=n
    }finally{dropVis(c)}
    mark(it.id,left);return true
  }
  async function pump(){
    const seen=tries(),tried=new Set();let waited=0;
    const list=[...items.values()].filter(it=>wants(it)&&!(seen[it.id]>1)).sort((a,b)=>b.addedAt-a.addedAt);
    for(const {id} of list){
      while(idle()&&!calm()){
        // Il testo delle foto non resta in attesa di chi sta usando l'app: qui si torna dopo.
        if(waited>15000){clearTimeout(again);again=setTimeout(bgPump,8000);return}
        await pause(400);waited+=400
      }
      if(!idle())return;
      const it=items.get(id);if(!it||tried.has(id)||!wants(it))continue;
      tried.add(id);waited=0;
      if(!await one(it)&&richOf(it.name)!=='sheet')return;
      await pause(150)
    }
  }
  // Nuova estensione: la miniatura disegnata per il vecchio tipo non vale più.
  async function renamed(was,it){
    mark(it.id,0);if(!kind(was)||!thumbs.has(it.id))return;
    await tx('thumbs','readwrite',s=>s.delete(it.id));
    const u=thumbs.get(it.id);thumbs.delete(it.id);URL.revokeObjectURL(u)
  }
  return {pump,draw,renamed,forget:id=>mark(id,0),tries}
})();
