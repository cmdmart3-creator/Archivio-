const featureGroups=[
  ['Raccolta e ricerca',[
    ['inbox','Raccolta','Salva file, testi e link da organizzare.'],
    ['location','Salva posizione','Aggiungi alla Raccolta una nota con le coordinate e un link alla mappa.'],
    ['sharing','Condividi con Archivio','Ricevi contenuti nella Raccolta. Su iPhone configura Comandi Rapidi.'],
    ['recognition','Riconosci documenti','Classifica i documenti in base al testo disponibile.'],
    ['deadlines','Suggerisci scadenze','Controlla le date proposte prima di creare i promemoria.'],
    ['search','Filtri di ricerca','Affina i risultati con più criteri.'],
    ['smartRules','Regole Smart avanzate','Filtra per data e dimensione. Le regole salvate restano valide.']
  ]],
  ['Note e strumenti',[
    ['relations','Collegamenti','Collega direttamente note, foto e documenti senza spostarli.'],
    ['notes','Note evolute','Usa liste di controllo e strumenti di scrittura.'],
    ['history','Cronologia note','Conserva versioni del testo delle note.'],
    ['recurrence','Promemoria ricorrenti','Imposta ripetizioni nel calendario.'],
    ['pdf','Strumenti PDF','Crea documenti modificati conservando gli originali.']
  ]],
  ['Spazio e privacy',[
    ['duplicates','Duplicati','Controlla i file identici senza eliminarli.'],
    ['storage','Gestione spazio','Esamina le dimensioni e i file più grandi.'],
    ['integrity','Integrità e backup','Verifica i dati sul dispositivo e i backup.'],
    ['autoIntegrity','Controllo automatico','Verifica periodicamente l’archivio locale e consulta il risultato in Controlli e spazio.'],
    ['vault','Cassaforte privata','Archivio cifrato separato con backup dedicato.']
  ]]
];
const featuresKey='archivio.features';
function readFeatures(){
  try{const o=JSON.parse(localStorage.getItem(featuresKey));if(o&&typeof o==='object'&&!Array.isArray(o))return o}catch{}
  return {}
}
let features=readFeatures();
window.enabled=key=>key==='inbox'?UI.home.inbox:features[key]===true;
function featureButtons(){
  $('#openHealth').hidden=!['storage','duplicates','integrity','autoIntegrity'].some(enabled);
  $('#openRecognition').hidden=!enabled('recognition')&&!enabled('deadlines');
  $('#openVault').hidden=!enabled('vault');
  $('#shareGuide').hidden=!enabled('sharing')||!UI.home.inbox;
  if($('#shareGuide').hidden&&$('#sharePaste').open)$('#sharePaste').close();
  if((!UI.home.inbox||!enabled('location'))&&$('#placeDlg').open)$('#placeDlg').close();
  $('#featuresList').querySelectorAll('[data-feature]').forEach(el=>{
    el.checked=enabled(el.dataset.feature);
    if(['sharing','location'].includes(el.dataset.feature))el.disabled=!UI.home.inbox
  })
}
// Elenco disegnato una volta: le scorciatoie di uno strumento stanno subito sotto il suo interruttore.
function renderFeatures(){
  $('#featuresList').innerHTML=featureGroups.map(([title,rows])=>'<h3 class="cgt">'+title+'</h3><div class="grp">'+rows.map(([key,label,desc])=>
    '<label class="row" data-row="'+key+'"><span class="rt"><b>'+label+'</b><small>'+desc+'</small></span><input type="checkbox" class="sw" switch data-feature="'+key+'" id="feature-'+key+'"></label>').join('')+'</div>').join('');
  const after=(key,el)=>{const row=$('#featuresList [data-row="'+key+'"]');if(row){el.classList.add('subopt');row.after(el)}};
  after('sharing',$('#shareGuide'));after('deadlines',$('#openRecognition'))
}
renderFeatures();
$('#featuresList').onchange=e=>{
  const k=e.target.dataset.feature;if(!k)return;
  if(k==='inbox'){UI.home.inbox=e.target.checked;cApply('home.inbox')}
  else{
    features[k]=e.target.checked;
    try{localStorage.setItem(featuresKey,JSON.stringify(features));$('#featureError').hidden=true}
    catch{$('#featureError').hidden=false}
  }
  featureButtons();window.dispatchEvent(new Event('featureschange'));render()
};
window.addEventListener('storage',e=>{
  if(e.key!==featuresKey)return;
  features=readFeatures();featureButtons();window.dispatchEvent(new Event('featureschange'));render()
});
featureButtons();
