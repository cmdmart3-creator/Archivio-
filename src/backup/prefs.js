/* Preferenze nei backup: Aspetto e Home, funzioni facoltative, ordinamenti e lettura del testo.
   Restano fuori il collegamento Telegram con la sua password (lo ZIP non è cifrato) e ciò che riguarda solo questo dispositivo. */
const prefObj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:null;
const PREFS={
  // La lingua resta quella di questo dispositivo.
  ui:['archivio.ui',v=>{if(!prefObj(v))return null;const {lang,...rest}=v;return Object.keys(rest).length?rest:null},true],
  features:['archivio.features',v=>prefObj(v)&&Object.fromEntries(Object.entries(v).filter(([,on])=>typeof on==='boolean')),true],
  sort:['archivio.sort',v=>prefObj(v)&&Object.fromEntries(Object.entries(v).filter(([k,x])=>Object.hasOwn(SORTS,k)&&Array.isArray(x)&&SORTS[k].includes(x[0])).map(([k,x])=>[k,[x[0],x[1]===true]])),true],
  ocr:['archivio.ocr',v=>['0','1'].includes(v)?v:null]
};
// Legge o ripulisce: solo le voci note e valide, le altre si ignorano.
function prefsClean(raw){
  const out={};
  for(const k in PREFS){const v=prefObj(raw)&&Object.hasOwn(raw,k)?PREFS[k][1](raw[k]):null;if(v!==null&&v!==undefined)out[k]=v}
  return out
}
function prefsNow(){
  const raw={};
  for(const k in PREFS){const [key,,json]=PREFS[k],s=LS.get(key);if(s)try{raw[k]=json?JSON.parse(s):s}catch(e){}}
  return prefsClean(raw)
}
// Confronto indipendente dall'ordine delle chiavi.
const prefKey=v=>JSON.stringify(v,(_,x)=>prefObj(x)?Object.fromEntries(Object.entries(x).sort(([a],[b])=>a<b?-1:1)):x);
function prefsDiffer(next){const now=prefsNow();return Object.keys(next).some(k=>prefKey(now[k])!==prefKey(next[k]))}
function prefsApply(next){
  const old=[];if(next.ui)next={...next,ui:{...next.ui,lang:UI.lang}};
  try{
    for(const k in next){const [key,,json]=PREFS[k];old.push([key,localStorage.getItem(key)]);localStorage.setItem(key,json?JSON.stringify(next[k]):next[k])}
  }catch(e){
    for(const [key,v] of old)try{v===null?localStorage.removeItem(key):localStorage.setItem(key,v)}catch(_){}
    return false
  }
  if(next.sort)SORT=next.sort;
  if(next.features)featuresReload();
  if(next.ui)uiReload();
  if(next.ocr){$('#ocrT').checked=ocrOn();ocrStatus();if(ocrOn())setTimeout(bgPump,1500)}
  setSummary();render();
  return true
}
// Un dispositivo mai personalizzato riceve le impostazioni della copia; altrimenti decide l'utente.
async function prefsRestore(raw,at){
  const next=prefsClean(raw);
  if(!Object.keys(next).length||!prefsDiffer(next))return '';
  if(Object.keys(prefsNow()).length&&!await askNext({title:'Ripristinare le impostazioni?',n:null,sub:'Aspetto, Home e preferenze del backup'+(at?' del '+new Date(at).toLocaleDateString(LC,{day:'numeric',month:'long',year:'numeric'}):'')+' sostituiscono quelle attuali',ok:'Ripristina'}))return '';
  return prefsApply(next)?'ok':'errore'
}
