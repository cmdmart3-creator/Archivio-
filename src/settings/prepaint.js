/* personalizzazione: applicata qui, prima che la pagina si disegni, così non lampeggia */
window.PAL={
 mint:['Menta','rgba(80,255,190,.95)','rgba(14,140,110,.55)','rgba(20,90,70,.35)','#4fe0b0'],
 sky:['Azzurro','rgba(100,210,255,.85)','rgba(10,110,180,.5)','rgba(5,70,120,.3)','#64d2ff'],
 blue:['Blu','rgba(90,140,255,1)','rgba(25,60,210,.6)','rgba(15,40,140,.35)','#5b8cff'],
 cobalto:['Cobalto','rgba(60,90,230,1)','rgba(25,40,170,.6)','rgba(15,25,110,.35)','#2f45c8'],
 violet:['Viola','rgba(150,120,255,1)','rgba(70,50,220,.6)','rgba(60,40,180,.35)','#9d8cff'],
 pink:['Rosa','rgba(255,100,180,.95)','rgba(180,30,110,.55)','rgba(120,20,80,.33)','#ff6fb5'],
 fiamma:['Fiamma','rgba(245,70,25,1)','rgba(160,25,5,.6)','rgba(120,20,5,.35)','#f03a10'],
 coral:['Corallo','rgba(255,95,70,1)','rgba(170,30,20,.6)','rgba(140,25,18,.35)','#ff6a4d'],
 orange:['Arancio','rgba(255,180,40,1)','rgba(210,80,10,.6)','rgba(160,70,10,.35)','#ffb340'],
 yellow:['Giallo','rgba(255,220,60,.95)','rgba(180,130,0,.55)','rgba(110,80,0,.33)','#ffd84a'],
 lime:['Lime','rgba(175,235,30,.95)','rgba(95,150,5,.55)','rgba(60,100,5,.33)','#a6e614'],
 silver:['Argento','rgba(225,225,235,.75)','rgba(110,110,125,.5)','rgba(60,60,70,.33)','#d0d0da'],
 ruby:['Rubino','rgba(240,60,90,.95)','rgba(150,15,45,.55)','rgba(100,10,35,.33)','#f0506e'],
 rame:['Rame','rgba(235,130,80,.95)','rgba(160,70,30,.55)','rgba(110,50,20,.33)','#e8895a'],
 sand:['Sabbia','rgba(235,205,150,.85)','rgba(150,120,70,.5)','rgba(100,80,45,.3)','#e6cf9f'],
 sage:['Salvia','rgba(160,205,130,.85)','rgba(80,125,60,.5)','rgba(50,85,40,.3)','#a8cf8a'],
 teal:['Petrolio','rgba(40,200,200,.9)','rgba(10,110,125,.55)','rgba(8,75,90,.33)','#3cc8c8'],
 indigo:['Indaco','rgba(85,95,235,1)','rgba(40,40,170,.6)','rgba(28,28,125,.35)','#7a82f2'],
 lavender:['Lavanda','rgba(200,170,245,.9)','rgba(120,85,190,.5)','rgba(80,55,140,.3)','#cdb4f5'],
 fucsia:['Fucsia','rgba(225,70,215,.95)','rgba(140,25,140,.55)','rgba(95,15,100,.33)','#e266dc']};
window.UI0={c:{all:'mint',media:'violet',file:'orange',note:'coral',rem:'sky',folder:'teal'},layout:'classic',glow:'vivid',glowStyle:'minimal',glowIntensity:100,glowMotion:'normal',edgeWidth:'ultra',numScan:false,rm:false,cols:3,sq:false,dash:{all:true,media:true,file:true,note:true,folder:true,order:['media','file','note']},num:'outfit',text:1,blur:'n'};
// L'ordine delle voci è quello iniziale della Home: prima ciò che scade, poi i riquadri e le azioni, infine i contenuti.
const HOME_LABELS={due:'Promemoria',soon:'In scadenza',cards:'Riquadri',quick:'Accesso rapido',loose:'Da smistare',resume:'Riprendi',favorites:'Preferiti',photos:'Foto recenti',recent:'File e note recenti'};
const HOME_ORDER_V131='due,cards,loose,resume,soon,quick,favorites,photos,recent';
const HOME_LIMITS=['due','soon','resume','favorites','photos','recent','quick'];
UI0.limits={};
UI0.shortcuts=[];
UI0.home={rev:136,order:Object.keys(HOME_LABELS),due:true,cards:true,favorites:true,photos:true,recent:true,loose:false,resume:false,soon:false,quick:false};
window.UI0.rm=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
window.uiLoad=function(){let u={};try{u=JSON.parse(localStorage.getItem('archivio.ui')||'{}')||{}}catch(e){}if(typeof u!=='object'||Array.isArray(u))u={};
 const d=JSON.parse(JSON.stringify(UI0)),o={...d,...u,c:{...d.c},dash:{...d.dash,...(u.dash||{})}},one=(v,l,f)=>l.includes(v)?v:f;
 const own=id=>typeof id==='string'&&Object.prototype.hasOwnProperty.call(PAL,id);for(const k of Object.keys(d.c))if(own(u.c?.[k]))o.c[k]=u.c[k];
 const numeric=v=>typeof v==='string'?Number(v):v;
 o.cols=one(numeric(o.cols),[3,4,5],3);o.text=one(numeric(o.text),[1,1.1,1.2],1);o.glow=one(o.glow,['vivid','soft','still'],'vivid');o.blur=one(o.blur,['off','lo','n','hi'],'n');delete o.glass;o.num=one(o.num,['dot','jer','sys','round','tiny','outfit'],d.num);o.rm=!!o.rm;o.sq=!!o.sq;
 // Aurora e Mosaico confluiscono in Fasce; Classico resta invariato.
 o.layout=one(['aurora','mosaico'].includes(o.layout)?'fasce':o.layout,['classic','fasce','schedario'],d.layout);
 // Migra il vecchio selettore Vivaci/Tenui/Fermi senza cambiare la scelta dell'utente.
 // Stili dei riquadri dalla v108: Minimal e Neon (original), dalla v136 anche Libero (free); dalla v112 l'opzione Percentuali è tolta.
 // Dalla v150 Bordi neon (edge) non c'è più: con Nebulosa, Onda liquida e Nebbia diventa Neon, con gli stessi colori. Nessuno diventa Neon con intensità 0.
 const oldStyle=o.glowStyle;
 o.glowStyle=one(['nebula','wave','fog','edge','none'].includes(oldStyle)?'original':oldStyle,['free','minimal','original'],d.glowStyle);
 delete o.fogShape;delete o.meters;
 o.edgeWidth=one(u.edgeWidth,['micro','ultra','thin'],d.edgeWidth);
 o.numScan=typeof u.numScan==='boolean'?u.numScan:['nebula','wave','edge'].includes(oldStyle);
 const intensity={vivid:100,soft:50,still:55}[o.glow],motion={vivid:'normal',soft:'slow',still:'still'}[o.glow];
 o.glowIntensity=oldStyle==='none'?0:Number.isInteger(u.glowIntensity)&&u.glowIntensity>=0&&u.glowIntensity<=100?u.glowIntensity:intensity;
 o.glowMotion=one(u.glowMotion,['slow','normal','quick','still'],motion);
 o.shortcuts=Array.isArray(u.shortcuts)?[...new Set(u.shortcuts.filter(k=>typeof k==='string'))]:[];
 o.limits={};
 for(const k of HOME_LIMITS){
   const n=u.limits?.[k];
   if(Number.isInteger(n)&&n>=1&&n<=50)o.limits[k]=n
 }
 o.home={...d.home};
 for(const k of d.home.order)if(typeof u.home?.[k]==='boolean')o.home[k]=u.home[k];
 let sections=Array.isArray(u.home?.order)?u.home.order:[];
 // Dalla v118 Raccolta e Da organizzare sono un'unica sezione, Da smistare: resta visibile se lo era una delle due
 // e prende il posto di quella visibile (Raccolta se erano attive entrambe).
 if(u.home?.inbox===true){o.home.loose=true;sections=sections.filter(k=>k!=='loose').map(k=>k==='inbox'?'loose':k)}
 o.home.order=[...new Set([...sections.filter(k=>d.home.order.includes(k)),...d.home.order])];
 // Dalla v136 l'ordine iniziale è cambiato: chi non lo aveva mai toccato riceve quello nuovo, gli altri tengono il proprio.
 if(u.home?.rev!==136&&o.home.order.join()===HOME_ORDER_V131)o.home.order=[...d.home.order];
 const ord=Array.isArray(o.dash.order)?o.dash.order.filter((k,i,a)=>d.dash.order.includes(k)&&a.indexOf(k)===i):[];d.dash.order.forEach(k=>ord.includes(k)||ord.push(k));o.dash.order=ord;
 ['all','media','file','note','folder'].forEach(k=>o.dash[k]=o.dash[k]!==false);return o};
window.uiApply=function(u){const r=document.documentElement,st=r.style;
 for(const k in u.c){const v=PAL[u.c[k]]||PAL[UI0.c[k]],h=v[4].replace('#',''),L=(parseInt(h.slice(0,2),16)*.299+parseInt(h.slice(2,4),16)*.587+parseInt(h.slice(4,6),16)*.114)/255;st.setProperty('--'+k+'-ink',L>.72?'#141414':'#fff');st.setProperty('--'+k+'-g1',v[1]);st.setProperty('--'+k+'-g2',v[2]);st.setProperty('--'+k+'-c',v[4])}
 st.setProperty('--cols',u.cols);st.setProperty('--colsw',Math.max(5,u.cols+2));st.setProperty('--tz',u.text);
 st.setProperty('--eb',{lo:'9px',n:'20px',hi:'26px'}[u.blur]||'20px');
 r.dataset.homeLayout=u.layout;r.dataset.glowStyle=u.glowStyle;r.dataset.edgeWidth=u.edgeWidth;
 st.setProperty('--glow-intensity',u.glowIntensity/100);st.setProperty('--glow-tempo',{slow:1.5,normal:.8,quick:.55,still:1}[u.glowMotion]||1);
 const c=r.classList;c.toggle('g-still',u.glowMotion==='still');c.toggle('g-off',u.glowIntensity===0);c.toggle('num-scan',u.numScan===true||u.glowStyle==='free');c.toggle('rm',!!u.rm);c.toggle('sq',!!u.sq);c.toggle('num-sys',u.num==='sys');c.toggle('num-jer',u.num==='jer');c.toggle('num-round',u.num==='round');c.toggle('num-tiny',u.num==='tiny');c.toggle('num-outfit',u.num==='outfit');c.toggle('blur-off',u.blur==='off')};
try{uiApply(uiLoad())}catch(e){}
