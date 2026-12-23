/* ---------- registro locale degli ultimi errori, allegato alle segnalazioni ---------- */
// Resta sul dispositivo finché non si invia una segnalazione. Non contiene nomi di file né testo dell'archivio:
// dei messaggi si conservano solo quelli scritti dal browser sul codice, senza le parti tra virgolette doppie e gli indirizzi.
const ERR_KEY='archivio.errori',ERR_MAX=8;
const errRead=()=>{try{const a=JSON.parse(localStorage.getItem(ERR_KEY)||'[]');return Array.isArray(a)?a.filter(x=>x&&typeof x==='object'):[]}catch(e){return []}};
function errText(e){
  const name=/^[A-Za-z]{1,40}$/.test(e?.name||'')?e.name:'Errore';
  if(!['TypeError','ReferenceError','RangeError'].includes(name))return name;
  const text=String(e.message||'').replace(/["“«][\s\S]*["”»]/g,'…').replace(/\b[a-z][a-z0-9+.-]*:\/?\/?\S+/gi,'…').replace(/\s+/g,' ').trim();
  return name+(text?': '+text.slice(0,120):'')
}
function logErr(where,e){
  if(e?.name==='AbortError')return;
  try{
    const at=/:(\d+):(\d+)\)?\s*(?:\n|$)/.exec(String(e?.stack||'')),list=errRead();
    let v=0;try{v=VERSION}catch(_){}   // un errore durante l'avvio precede la costante
    const row={t:Date.now(),v,m:where+' · '+errText(e)+(at?' ('+at[1]+':'+at[2]+')':'')},last=list.at(-1);
    // Un errore che si ripete occupa una riga sola.
    if(last&&last.m===row.m&&last.v===row.v)list.pop();
    list.push(row);localStorage.setItem(ERR_KEY,JSON.stringify(list.slice(-ERR_MAX)))
  }catch(_){}
}
window.addEventListener('error',e=>{if(e.error)logErr('app',e.error)});
window.addEventListener('unhandledrejection',e=>logErr('app',e.reason));
