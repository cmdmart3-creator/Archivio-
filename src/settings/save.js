/* ---------- personalizzazione ---------- */
const uiSave=()=>{try{localStorage.setItem('archivio.ui',JSON.stringify(UI))}catch(e){toast('Personalizzazione attiva solo per questa sessione')}};
