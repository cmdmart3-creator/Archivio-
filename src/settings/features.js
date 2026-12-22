// Interruttori solo per le scelte reali: cambiano l'aspetto, scaricano dati o nascondono contenuti.
const featureGroups=[
  ['Note',[
    ['notes','Strumenti di scrittura','Liste di controllo, grassetto, evidenziato, tabelle, modelli e registrazione vocale.']
  ]],
  ['Privacy',[
    ['vault','Cassaforte privata','Archivio cifrato con password, separato dal resto. Si apre da Impostazioni → Archivio.']
  ]]
];
// Sempre attivi: compaiono solo dove servono, non scaricano nulla e non modificano i contenuti da soli.
const alwaysOn=new Set(['location','recognition','deadlines','search','smartRules','relations','history','recurrence','pdf','duplicates','storage','integrity','autoIntegrity']);
const featuresKey='archivio.features';
function readFeatures(){
  try{const o=JSON.parse(localStorage.getItem(featuresKey));if(o&&typeof o==='object'&&!Array.isArray(o))return o}catch{}
  return {}
}
let features=readFeatures();
window.enabled=key=>alwaysOn.has(key)||features[key]===true;
function featureButtons(){
  $('#openVault').hidden=!enabled('vault');
  $('#featuresList').querySelectorAll('[data-feature]').forEach(el=>{el.checked=enabled(el.dataset.feature)})
}
// Elenco disegnato una volta.
function renderFeatures(){
  $('#featuresList').innerHTML=featureGroups.map(([title,rows])=>'<h3 class="cgt">'+title+'</h3><div class="grp">'+rows.map(([key,label,desc])=>
    '<label class="row" data-row="'+key+'"><span class="rt"><b>'+label+'</b><small>'+desc+'</small></span><input type="checkbox" class="sw" switch data-feature="'+key+'" id="feature-'+key+'"></label>').join('')+'</div>').join('')
}
renderFeatures();
$('#featuresList').onchange=e=>{
  const k=e.target.dataset.feature;if(!k)return;
  features[k]=e.target.checked;
  try{localStorage.setItem(featuresKey,JSON.stringify(features));$('#featureError').hidden=true}
  catch{$('#featureError').hidden=false}
  featureButtons();window.dispatchEvent(new Event('featureschange'));render()
};
function featuresReload(){features=readFeatures();featureButtons();window.dispatchEvent(new Event('featureschange'));render()}
window.addEventListener('storage',e=>{if(e.key===featuresKey)featuresReload()});
featureButtons();
