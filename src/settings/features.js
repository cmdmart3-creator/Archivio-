// Interruttori solo per le scelte reali: cambiano l'aspetto, scaricano dati o nascondono contenuti.
const featureGroups=[
  ['Raccolta',[
    ['inbox','Raccolta','Uno spazio per file, testi, link e posizioni da sistemare dopo. Riceve anche ciò che condividi da altre app.']
  ]],
  ['Note',[
    ['notes','Strumenti di scrittura','Liste di controllo, grassetto, evidenziato, tabelle, modelli e registrazione vocale.']
  ]],
  ['Privacy',[
    ['vault','Cassaforte privata','Archivio cifrato con password, separato dal resto. Si apre da Impostazioni → Archivio.']
  ]]
];
// Sempre attivi: compaiono solo dove servono, non scaricano nulla e non modificano i contenuti da soli.
const alwaysOn=new Set(['location','sharing','recognition','deadlines','search','smartRules','relations','history','recurrence','pdf','duplicates','storage','integrity','autoIntegrity']);
const featuresKey='archivio.features';
function readFeatures(){
  try{const o=JSON.parse(localStorage.getItem(featuresKey));if(o&&typeof o==='object'&&!Array.isArray(o))return o}catch{}
  return {}
}
let features=readFeatures();
window.enabled=key=>key==='inbox'?UI.home.inbox:alwaysOn.has(key)||features[key]===true;
function featureButtons(){
  $('#openVault').hidden=!enabled('vault');
  $('#shareGuide').hidden=!UI.home.inbox;
  if($('#shareGuide').hidden&&$('#sharePaste').open)$('#sharePaste').close();
  if(!UI.home.inbox&&$('#placeDlg').open)$('#placeDlg').close();
  $('#featuresList').querySelectorAll('[data-feature]').forEach(el=>{el.checked=enabled(el.dataset.feature)})
}
// Elenco disegnato una volta: le opzioni di uno strumento stanno subito sotto il suo interruttore.
function renderFeatures(){
  $('#featuresList').innerHTML=featureGroups.map(([title,rows])=>'<h3 class="cgt">'+title+'</h3><div class="grp">'+rows.map(([key,label,desc])=>
    '<label class="row" data-row="'+key+'"><span class="rt"><b>'+label+'</b><small>'+desc+'</small></span><input type="checkbox" class="sw" switch data-feature="'+key+'" id="feature-'+key+'"></label>').join('')+'</div>').join('');
  const row=$('#featuresList [data-row="inbox"]');
  $('#shareGuide').classList.add('subopt');row.after($('#shareGuide'))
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
