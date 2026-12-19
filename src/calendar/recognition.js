/* ---------- suggerimenti locali sul testo indicizzato ---------- */
const documentRules=[
  ['Bolletta',/\b(bolletta|utenza|fornitura (di )?(luce|gas|energia|acqua)|energia elettrica)\b/],
  ['Assicurazione',/\b(assicurazione|polizza|rc auto|rca)\b/],
  ['Documento personale',/\b(passaporto|carta (di |d[’']?)?identita|patente|tessera sanitaria)\b/],
  ['Salute',/\b(referto|prescrizione|ricetta medica|esami clinici)\b/],
  ['Viaggio',/\b(carta d[’']imbarco|boarding pass|biglietto|prenotazione hotel|check-in)\b/],
  ['Garanzia',/\b(certificato di garanzia|garanzia del produttore)\b/],
  ['Fattura',/\b(fattura|invoice|imponibile iva)\b/],
  ['Ricevuta',/\b(scontrino|ricevuta|documento commerciale|receipt)\b/],
  ['Contratto',/\b(contratto|locazione|affitto|comodato)\b/]
];
const categoryCache=new WeakMap(),deadlineCache=new WeakMap();
function recognitionText(i){
  return norm([i.name,i.body,i.text].join(' ')).replace(/_/g,' ')
}
window.documentCategory=i=>{
  if(!i||!enabled('recognition')||i.kind==='video'||i.kind==='note')return '';
  if(!categoryCache.has(i)){
    const text=recognitionText(i);
    categoryCache.set(i,documentRules.find(([,rule])=>rule.test(text))?.[0]||'')
  }
  return categoryCache.get(i)
};
function candidateDates(i){
  if(!i||!enabled('deadlines')||i.rem||i.kind==='video')return [];
  if(!deadlineCache.has(i)){
    const dates=new Set(),monthNames='gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre'.split(' ');
    // Richiedi una dicitura di scadenza per non proporre date di emissione o di nascita.
    const re=/\b(?:scadenz[ae]|scade|scad\.|pagare entro|entro (?:il|la data del)|valid[oa] fino (?:a|al)|da saldare entro|due date|expires?)[^\d]{0,32}(?:(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})|(\d{1,2})(?:\s*[-/.]\s*|\s+)(\d{1,2}|[a-z]+)(?:\s*[-/.]\s*|\s+)(\d{4}))\b/g;
    for(const m of recognitionText(i).matchAll(re)){
      const y=+(m[1]||m[6]),mo=+(m[2]||m[5])||monthNames.indexOf(m[5])+1,d=+(m[3]||m[4]);
      const at=new Date(y,mo-1,d,9);
      if(y>=2000&&dayKey(+at)===y*10000+mo*100+d)dates.add(dayKey(+at))
    }
    deadlineCache.set(i,[...dates].sort((a,b)=>a-b))
  }
  const today=dayKey(Date.now());
  return deadlineCache.get(i).filter(day=>day>=today)
}
const suggestedLabel=k=>keyDate(k).toLocaleDateString('it-IT',{day:'2-digit',month:'2-digit',year:'numeric'});
function showRecognition(){
  if(!enabled('deadlines')&&!enabled('recognition'))return;
  const dlg=$('#recognitionDlg'),list=$('#recognized'),found=[];
  $('#detectTitle').textContent=enabled('recognition')?(enabled('deadlines')?'Documenti e scadenze':'Documenti riconosciuti'):'Scadenze suggerite';
  $('#detectHelp').textContent='Analisi locale di nomi e testo già indicizzato. Per le foto attiva la lettura del testo. '+(enabled('deadlines')?'Controlla le date proposte. Solo Salva crea un promemoria.':'Le categorie sono indicative.');
  for(const i of liveItems()){
    if(i.archived||i.note)continue;
    const category=window.documentCategory(i),dates=candidateDates(i);
    if(category||dates.length)found.push({i,category,dates})
  }
  found.sort((a,b)=>(a.dates[0]??Infinity)-(b.dates[0]??Infinity)||b.i.addedAt-a.i.addedAt);
  let limit=30;
  function paint(){
    list.innerHTML=found.slice(0,limit).map(({i,category,dates})=>'<article><b>'+esc(itemTitle(i))+'</b><small>'+esc(category||'Possibile scadenza')+'</small><button class="detect-action" data-doc="'+esc(i.id)+'">Apri</button>'+dates.map(d=>'<button class="detect-action" data-doc="'+esc(i.id)+'" data-deadline="'+d+'">Ricorda il '+suggestedLabel(d)+'</button>').join('')+'</article>').join('')||'<p>Nessun suggerimento disponibile.</p>';
    if(found.length>limit)list.insertAdjacentHTML('beforeend','<button class="detect-action" id="detectMore">Mostra altri</button>')
  }
  paint();dlg.showModal();dlg.scrollTop=0;
  list.onclick=e=>{
    if(e.target.closest('#detectMore')){limit+=30;paint();return}
    const b=e.target.closest('[data-doc]');if(!b)return;
    const i=items.get(b.dataset.doc);
    if(!i||!live(i)||i.archived||(b.dataset.deadline&&!candidateDates(i).includes(+b.dataset.deadline))){showRecognition();return}
    dlg.close();
    if(b.dataset.deadline)editRem(i.id,+b.dataset.deadline);
    else{closeSheet($('#settings'));openRem(i.id)}
  };
}
$('#detectDone').onclick=()=>$('#recognitionDlg').close();
$('#recognitionDlg').onclose=()=>{if($('#recognitionDlg').open)return;$('#recognized').onclick=null;$('#recognized').replaceChildren()};
document.addEventListener('click',e=>{if(e.target.closest('#openRecognition'))showRecognition()});
