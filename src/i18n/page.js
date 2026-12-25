/* Le pagine sono scritte in italiano: in inglese i loro testi si sostituiscono qui, prima che arrivino i contenuti di chi usa l'app.
   I testi nel codice hanno già le due lingue: le affianca tools/build.py dal dizionario en.json. */
window.pageLang=root=>{
  if(!EN)return;
  const words={/* testi */},put=(text,set)=>{const key=text.trim().replace(/\s+/g,' '),to=words[key];if(to)set(text.replace(text.trim(),()=>to))};
  const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  while(walk.nextNode())if(!/^(SCRIPT|STYLE)$/.test(walk.currentNode.parentNode.tagName))put(walk.currentNode.data,t=>walk.currentNode.data=t);
  for(const el of root.querySelectorAll('[aria-label],[placeholder],[title],[alt]'))for(const k of ['aria-label','placeholder','title','alt'])if(el.hasAttribute(k))put(el.getAttribute(k),t=>el.setAttribute(k,t))
};
try{pageLang(document.body)}finally{document.documentElement.style.visibility=''}
