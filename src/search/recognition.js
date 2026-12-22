/* ---------- categorie dei documenti, dal testo indicizzato ---------- */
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
const categoryCache=new WeakMap();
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
function showRecognition(){
  if(!enabled('recognition'))return;
  const dlg=$('#recognitionDlg'),list=$('#recognized'),found=[];
  for(const i of liveItems()){
    if(i.archived||i.note)continue;
    const category=window.documentCategory(i);
    if(category)found.push({i,category})
  }
  found.sort((a,b)=>b.i.addedAt-a.i.addedAt);
  let limit=30;
  function paint(){
    list.innerHTML=found.slice(0,limit).map(({i,category})=>'<article><b>'+esc(itemTitle(i))+'</b><small>'+esc(category)+'</small><button class="detect-action" data-doc="'+esc(i.id)+'">Apri</button></article>').join('')||'<p>Nessun documento riconosciuto.</p>';
    if(found.length>limit)list.insertAdjacentHTML('beforeend','<button class="detect-action" id="detectMore">Mostra altri</button>')
  }
  paint();dlg.showModal();dlg.scrollTop=0;
  list.onclick=e=>{
    if(e.target.closest('#detectMore')){limit+=30;paint();return}
    const b=e.target.closest('[data-doc]');if(!b)return;
    const i=items.get(b.dataset.doc);
    if(!i||!live(i)||i.archived){showRecognition();return}
    dlg.close();closeSheet($('#settings'));openItem(i.id)
  };
}
$('#detectDone').onclick=()=>$('#recognitionDlg').close();
$('#recognitionDlg').onclose=()=>{if($('#recognitionDlg').open)return;$('#recognized').onclick=null;$('#recognized').replaceChildren()};
document.addEventListener('click',e=>{if(e.target.closest('#openRecognition'))showRecognition()});
