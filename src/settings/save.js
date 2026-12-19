/* ---------- personalizzazione ---------- */
const uiSave=()=>{UI.glow=UI.glowMotion==='still'?'still':UI.glowMotion==='slow'&&UI.glowIntensity<=55?'soft':'vivid';try{localStorage.setItem('archivio.ui',JSON.stringify(UI))}catch(e){toast('Personalizzazione attiva solo per questa sessione')}};
