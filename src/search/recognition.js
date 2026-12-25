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
  if(!i||i.kind==='video'||i.kind==='note')return '';
  if(!categoryCache.has(i)){
    const text=recognitionText(i);
    categoryCache.set(i,documentRules.find(([,rule])=>rule.test(text))?.[0]||'')
  }
  return categoryCache.get(i)
};
