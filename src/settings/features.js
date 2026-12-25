// Interruttori delle Impostazioni con data-feature: scaricano dati o nascondono contenuti.
const featuresKey='archivio.features';
function readFeatures(){
  try{const o=JSON.parse(localStorage.getItem(featuresKey));if(o&&typeof o==='object'&&!Array.isArray(o))return o}catch{}
  return {}
}
let features=readFeatures();
window.enabled=key=>features[key]===true;
function featureButtons(){
  $('#openVault').hidden=$('#bkVault').hidden=!enabled('vault');
  $('#settings').querySelectorAll('[data-feature]').forEach(el=>{el.checked=enabled(el.dataset.feature)})
}
$('#settings').addEventListener('change',e=>{
  const k=e.target.dataset.feature;if(!k)return;
  features[k]=e.target.checked;
  try{localStorage.setItem(featuresKey,JSON.stringify(features));$('#featureError').hidden=true}
  catch{$('#featureError').hidden=false}
  featureButtons();window.dispatchEvent(new Event('featureschange'));render()
});
function featuresReload(){features=readFeatures();featureButtons();window.dispatchEvent(new Event('featureschange'));render()}
window.addEventListener('storage',e=>{if(e.key===null||e.key===featuresKey)featuresReload()});
featureButtons();
