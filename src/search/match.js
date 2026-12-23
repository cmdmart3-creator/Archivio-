/* ---------- parole cercate ---------- */
// Una parola trova se stessa ovunque e, come parola intera, il suo singolare o plurale.
const LETTER=/[a-z0-9]/;
function wordForms(t){
  if(!/^[a-z]{4,}$/.test(t))return [];
  const end=t.at(-1),base=t.slice(0,-1),out=[];
  // Le coppie che cambiano davvero numero: casa trova case, non caso.
  for(const v of ({a:'e',e:'ai',o:'i',i:'oe'})[end]||'')out.push(base+v);
  if(/[cg]a$/.test(t))out.push(base+'he');
  if(/[cg]o$/.test(t))out.push(base+'hi');
  if(/[cg]he$/.test(t))out.push(t.slice(0,-2)+'a');
  if(/[cg]hi$/.test(t))out.push(t.slice(0,-2)+'o');
  if(/[cg]ia$/.test(t))out.push(t.slice(0,-2)+'e');
  if(/[cg]e$/.test(t))out.push(base+'ia');
  if(end==='i')out.push(t+'o');
  if(t.endsWith('io'))out.push(base);
  return out
}
function searchTerm(t){
  const forms=wordForms(t);
  // Radice comune: se manca, il testo non contiene nessuna forma e basta una lettura.
  let stem=t;for(const f of forms)while(!f.startsWith(stem))stem=stem.slice(0,-1);
  return {t,forms,stem}
}
const searchTerms=q=>norm(q).split(/\s+/).filter(Boolean).map(searchTerm);
// Posizione e lunghezza in un testo già normalizzato, oppure null.
function findTerm(h,term){
  const p=h.indexOf(term.t);if(p>=0)return [p,term.t.length];
  if(!term.forms.length||!h.includes(term.stem))return null;
  let best=null;
  for(const f of term.forms)for(let k=h.indexOf(f);k>=0;k=h.indexOf(f,k+1)){
    if(LETTER.test(h[k-1]||'')||LETTER.test(h[k+f.length]||''))continue;
    if(!best||k<best[0])best=[k,f.length];
    break
  }
  return best
}
const TITLEC=new WeakMap(),WORDC=new WeakMap();
function titleText(i){let h=TITLEC.get(i);if(h===undefined){h=norm(itemTitle(i));TITLEC.set(i,h)}return h}
// 0: tutte le parole nel titolo; 1: solo alcune; 2: soltanto nel contenuto.
function titleRank(i,terms){
  const h=titleText(i),n=terms.filter(t=>findTerm(h,t)).length;
  return n===terms.length?0:n?1:2
}
/* Refusi: si guardano prima i titoli, poi tutto il resto. Le parole vengono da titoli, note e inizio dei testi;
   quella trovata si cerca poi dappertutto. */
const wordsIn=s=>new Set(norm(s).match(/[a-z]{4,}/g)||[]);
function itemWords(i){
  let w=WORDC.get(i);
  // Il testo della ricerca è già normalizzato: rifarlo per ogni elemento bloccherebbe la scrittura.
  if(!w){w=new Set((searchText(i).slice(0,2500)+' '+norm(memoOf(i))).match(/[a-z]{4,}/g)||[]);WORDC.set(i,w)}
  return w
}
// Lettere aggiunte, tolte, cambiate o scambiate con la vicina; oltre max non serve sapere quante.
function typoDistance(a,b,max){
  if(Math.abs(a.length-b.length)>max)return max+1;
  let old=[],prev=Array.from({length:b.length+1},(_,k)=>k);
  for(let x=1;x<=a.length;x++){
    const row=[x];
    for(let y=1;y<=b.length;y++){
      row[y]=Math.min(prev[y]+1,row[y-1]+1,prev[y-1]+(a[x-1]===b[y-1]?0:1));
      if(x>1&&y>1&&a[x-1]===b[y-2]&&a[x-2]===b[y-1])row[y]=Math.min(row[y],old[y-2]+1)
    }
    if(Math.min(...row)>max)return max+1;
    old=prev;prev=row
  }
  return prev[b.length]
}
// Con quattro lettere quasi ogni parola somiglia a un'altra: casa diventerebbe caso.
const canFix=term=>/^[a-z]{5,}$/.test(term.t);
// Le stesse parole con i refusi corretti, oppure null se nulla somiglia.
function fixTypos(terms,list,folders){
  const sets=[...list.map(itemWords),...folders.map(f=>wordsIn(f.name+' '+folderMemo(f)))];
  let changed=false,cost=0;
  const out=terms.map(term=>{
    const t=term.t;
    if(!canFix(term))return term;
    if(list.some(i=>findTerm(searchText(i),term))||folders.some(f=>findTerm(norm(f.name+' '+folderMemo(f)),term)))return term;
    let best=null,min=t.length>7?2:1;const seen=new Map();
    for(const words of sets)for(const w of words)if(w[0]===t[0]&&Math.abs(w.length-t.length)<=min)seen.set(w,(seen.get(w)||0)+1);
    let uses=0;
    for(const [w,n] of seen){
      const d=typoDistance(t,w,min);
      if(d<min||d===min&&n>uses){best=w;min=d;uses=n}
    }
    if(!best)return term;
    changed=true;cost+=min;return searchTerm(best)
  });
  return changed?{terms:out,cost}:null
}
// Parole di un titolo senza estensione; «ContrattoLavoro» vale anche come due parole.
const TITLEW=new WeakMap();
const titleWords=s=>[...new Set([...wordsIn(s),...wordsIn(s.replace(/(\p{Ll})(?=\p{Lu})/gu,'$1 '))])];
function itemTitleWords(i){
  let w=TITLEW.get(i);
  if(!w){const t=itemTitle(i);w=titleWords(i.kind==='note'?t:t.replace(/\.[a-z0-9]{1,5}$/i,''));TITLEW.set(i,w)}
  return w
}
// Quanto una parola scritta male dista da quella di un titolo; Infinity se non le somiglia.
// partial: vale anche una parola non ancora finita, un po' meno di una intera.
function titleDistance(t,w,partial){
  const max=t.length>7?2:1,d=typoDistance(t,w,max);
  // Con quattro lettere una cambiata non basta: casa non è caso.
  if(d<=max&&(t.length>4||t.length!==w.length||[...t].sort().join()===[...w].sort().join()))return d;
  if(partial&&t.length>4&&w.length>t.length&&w[0]===t[0])
    for(const n of [t.length,t.length-1,t.length+1])if(n<w.length&&typoDistance(t,w.slice(0,n),1)<=1)return 1.5;
  return Infinity
}
// Il titolo più vicino a tutte le parole insieme: una scritta male nel titolo, le altre dove capita.
function fixTitle(terms,list,folders,partial=true){
  const near=terms.map(()=>new Map()),found=new Map();
  const look=(words,text)=>{
    let cost=0;const out=[];
    for(let k=0;k<terms.length;k++){
      const term=terms[k],t=term.t;
      if(findTerm(text,term)){out.push(t);continue}
      if(!/^[a-z]{4,}$/.test(t))return;
      let best='',min=Infinity;
      for(const w of words){
        let d=near[k].get(w);if(d===undefined)near[k].set(w,d=titleDistance(t,w,partial));
        if(d<min){min=d;best=w}
      }
      if(!best)return;
      out.push(best);cost+=min
    }
    if(!cost)return;
    const key=out.join(' '),f=found.get(key);
    if(f)f.uses++;else found.set(key,{words:out,cost,uses:1})
  };
  for(const i of list)look(itemTitleWords(i),searchText(i));
  for(const f of folders)look(titleWords(f.name),norm(f.name+' '+folderMemo(f)));
  const best=[...found.values()].sort((a,b)=>a.cost-b.cost||b.uses-a.uses)[0];
  return best?{terms:best.words.map(searchTerm),cost:best.cost}:null
}
// Pezzo di testo intorno alla prima parola trovata, anche in documenti lunghi: si legge a tratti e ci si ferma lì.
function textAround(text,terms){
  const s=String(text||''),STEP=4000;
  // Quasi sempre bastano le minuscole, molto più rapide da ottenere; gli accenti si guardano dopo.
  const low=s.toLowerCase();
  if(low.length===s.length){
    const hit=terms.map(t=>findTerm(low,t)).filter(Boolean).sort((a,b)=>a[0]-b[0])[0];
    if(hit)return s.slice(Math.max(0,hit[0]-60),hit[0]+240)
  }
  for(let p=0;p<s.length;p+=STEP){
    const part=s.slice(p,p+STEP+80),h=norm(part);
    const hit=terms.map(t=>findTerm(h,t)).filter(Boolean).sort((a,b)=>a[0]-b[0])[0];
    // norm() può accorciare il testo: il margine copre lo scarto, poi markLine trova il punto preciso.
    if(hit)return part.length===h.length?part.slice(Math.max(0,hit[0]-60),hit[0]+240):part
  }
  return ''
}
// Riga con la parola evidenziata, che parte poco prima. Vuota se la parola non c'è.
function markLine(text,terms){
  const flat=norm(text),hit=terms.map(t=>findTerm(flat,t)).filter(Boolean).sort((a,b)=>a[0]-b[0])[0];
  if(!hit)return '';
  let [a,len]=hit,b=a+len;
  // norm() può cambiare la lunghezza: allora ogni posizione si riporta al testo originale, fino alla parola.
  if(flat.length!==text.length){
    const at=[];for(let k=0;k<text.length&&at.length<b;k++)for(const c of norm(text[k]))at.push(k);
    a=at[a]??0;b=(at[b-1]??a)+1
  }
  const from=a>22?a-16:0;
  return (from?'…':'')+esc(whole(text.slice(from,a)))+'<mark>'+esc(text.slice(a,b))+'</mark>'+esc(whole(text.slice(b,b+120)))
}
// Perché un elemento è tra i risultati, quando dal titolo e dalla sua nota non si capisce.
function foundLine(i,terms){
  if(!terms?.length)return '';
  const title=titleText(i),memo=norm(memoOf(i)),missing=terms.filter(t=>!findTerm(title,t)&&!findTerm(memo,t));
  if(!missing.length)return '';
  const line=markLine(textAround(i.kind==='note'?i.body:i.text,missing).replace(/\s+/g,' ').trim(),missing);
  return line?'<span class="rmemo rfound"><span>'+line+'</span></span>':''
}
