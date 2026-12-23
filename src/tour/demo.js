/* Tour: l'app vera gira in un riquadro con dati dimostrativi. Qui, prima di ogni altro script, si sostituiscono
   memoria, rete e selettori di sistema: dal riquadro non si può leggere né cambiare l'archivio vero. */
window.TOUR=null;
if(/[?&]tour=/.test(location.search)){
  let host=null;try{host=parent!==window&&parent.tourHost||null}catch(e){}
  if(host){
    const real=[window.localStorage,window.indexedDB],keep={'archivio.features':'{"notes":true,"vault":true}','archivio.ocr':'0'};
    // Dall'app vera si copia solo l'aspetto, così il tour ha i colori e la Home che l'utente conosce.
    try{const ui=real[0].getItem('archivio.ui');if(ui)keep['archivio.ui']=ui}catch(e){}
    const memory=start=>{const m=new Map(Object.entries(start));return {getItem:k=>m.has(String(k))?m.get(String(k)):null,setItem:(k,v)=>{m.set(String(k),String(v))},removeItem:k=>{m.delete(String(k))},clear:()=>m.clear(),key:n=>[...m.keys()][n]??null,get length(){return m.size}}};
    const set=(o,k,value)=>{try{Object.defineProperty(o,k,{value,configurable:true,writable:true})}catch(e){}};
    const no=()=>Promise.reject(new TypeError('Non disponibile nel tour')),never=()=>new Promise(()=>{});
    set(window,'localStorage',memory(keep));set(window,'sessionStorage',memory({}));
    set(window,'indexedDB',{open:(name,version)=>real[1].open('tour:'+name,version),deleteDatabase:name=>real[1].deleteDatabase('tour:'+name),databases:async()=>[],cmp:(a,b)=>real[1].cmp(a,b)});
    set(window,'caches',{open:async()=>({match:async()=>undefined,put:async()=>{},delete:async()=>false,keys:async()=>[]}),match:async()=>undefined,keys:async()=>[],delete:async()=>false,has:async()=>false});
    set(window,'fetch',no);set(window,'open',()=>null);
    set(navigator,'storage',{estimate:async()=>({usage:48e6,quota:64e9}),persist:async()=>false,persisted:async()=>false});
    set(navigator,'serviceWorker',{controller:null,ready:never(),register:never,getRegistration:async()=>undefined,getRegistrations:async()=>[],addEventListener(){},removeEventListener(){}});
    set(navigator,'share',undefined);set(navigator,'canShare',undefined);set(navigator,'geolocation',undefined);set(navigator,'mediaDevices',undefined);
    // Il selettore dei file e i salvataggi sono finestre del telefono: nel tour non si aprono.
    const press=HTMLElement.prototype.click;
    HTMLInputElement.prototype.click=function(){if(this.type!=='file')press.call(this)};
    HTMLInputElement.prototype.showPicker=function(){};
    HTMLAnchorElement.prototype.click=function(){};
    if(window.localStorage===real[0]||window.indexedDB===real[1]){host.fail();throw new Error('Tour non isolato')}
    window.TOUR=host;document.documentElement.classList.add('intour');
    document.documentElement.style.setProperty('--sat',host.sat+'px');document.documentElement.style.setProperty('--sab',host.sab+'px');
  }
}
