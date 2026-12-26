/* personalizzazione: applicata qui, prima che la pagina si disegni, così non lampeggia */
/* Lingua: quella scelta, oppure italiano se il telefono è in italiano e inglese in tutti gli altri casi. EN e LC servono già ai nomi qui sotto. */
window.langIsEn=l=>l==='en'||l!=='it'&&!/^it\b/i.test(window.navigator?.language||'it');
window.EN=(()=>{try{return langIsEn(JSON.parse(localStorage.getItem('archivio.ui')||'{}')?.lang)}catch(e){return langIsEn()}})();
window.LC=!EN?'it-IT':/^en\b/i.test(navigator.language)?navigator.language:'en-GB';
if(EN){const h=document.documentElement;h.lang='en';h.style.visibility='hidden'}   // fino alla traduzione della pagina (i18n/page.js)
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
 fucsia:['Fucsia','rgba(225,70,215,.95)','rgba(140,25,140,.55)','rgba(95,15,100,.33)','#e266dc'],
 // neutri per lo sfondo
 nero:['Nero','#000','#000','#000','#000000'],
 grafite:['Grigio scuro','#45454b','#38383d','#2c2c30','#45454b'],
 grigio:['Grigio','#8c8c94','#5c5c63','#3c3c41','#8c8c94']};
// La chiave rem è la tinta di accento di collegamenti e pulsanti Salva: il nome resta per i colori già salvati.
// bgv distingue uno sfondo scelto dalla v167 da quello iniziale della v151, che va sostituito.
window.UI0={bgv:167,bg:{move:true,kind:'glass',top:'nero',mid:'grigio',low:'grafite'},mix:[],c:{all:'mint',media:'violet',file:'orange',note:'coral',rem:'sky',folder:'teal'},rm:'auto',cols:3,dash:{all:true,media:true,file:true,folder:true,fav:true,order:['media','file','folder','fav']},num:'outfit',text:1,lang:'auto'};
// Combinazioni pronte: nome e tinte in alto, al centro e in basso. La prima è lo sfondo iniziale.
window.BGSETS=[['Grafite','nero','grigio','grafite'],['Rossi','ruby','fiamma','coral'],['Oceano','sky','cobalto','teal'],['Tramonto','fucsia','coral','orange'],['Bosco','mint','sage','teal'],['Viola','violet','fucsia','indigo']];
// Una tinta è il nome di un colore dell'app oppure un colore scelto a mano, come #1a2b3c.
window.tintHex=id=>/^#[0-9a-f]{6}$/.test(id)?id:Object.prototype.hasOwnProperty.call(PAL,id)?PAL[id][4]:'';
// L'ordine delle voci è quello iniziale della Home: prima i riquadri, poi i contenuti.
const HOME_LABELS={cards:'Riquadri',loose:'Da smistare',resume:'Riprendi',photos:'Media recenti',recent:'Aggiunti di recente'};
const HOME_LISTS=['resume','photos','recent'];
// Elenchi della Home chiusi toccandone il titolo (dalla v198).
UI0.shut=[];
UI0.home={order:Object.keys(HOME_LABELS),cards:true,photos:false,recent:true,loose:false,resume:true};
UI0.homev=180;
// Movimenti: 'auto' segue il dispositivo, 'off' li tiene completi, 'on' li riduce. Vale solo questa scelta (classe rm).
window.sysStill=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
window.uiStill=u=>u.rm==='on'||u.rm!=='off'&&sysStill();
window.uiLoad=function(){let u={};try{u=JSON.parse(localStorage.getItem('archivio.ui')||'{}')||{}}catch(e){}if(typeof u!=='object'||Array.isArray(u))u={};
 const d=JSON.parse(JSON.stringify(UI0)),o={...d,...u,c:{...d.c},dash:{...d.dash,...(u.dash||{})}},one=(v,l,f)=>l.includes(v)?v:f;
 const own=id=>typeof id==='string'&&Object.prototype.hasOwnProperty.call(PAL,id);for(const k of Object.keys(d.c))if(own(u.c?.[k]))o.c[k]=u.c[k];
 const numeric=v=>typeof v==='string'?Number(v):v;
 o.cols=one(numeric(o.cols),[2,3,4,5,6],3);o.text=one(numeric(o.text),[1,1.1,1.2],1);delete o.glass;o.lang=one(o.lang,['auto','it','en'],'auto');o.num=one(o.num,['dot','jer','sys','round','tiny','outfit','punctum'],d.num);// Fino alla v153 era un interruttore copiato una volta sola dal dispositivo: acceso resta Ridotti solo se non viene da lì.
 o.rm=o.rm===true&&!sysStill()?'on':one(o.rm,['auto','off','on'],'auto');
 // Dalla v204 angoli delle foto, sfocatura ai bordi, intensità delle tinte e numero di elementi in Home non si scelgono più.
 for(const k of ['sq','blur','limits'])delete o[k];
 // Dalla v154 la Home ha una sola disposizione, lo Schedario: la vecchia scelta si scarta.
 delete o.layout;
 // Dalla v150 lo stile dei riquadri è uno solo: le vecchie preferenze di bagliore e contorno si scartano,
 // dalla v151 anche il movimento dei numeri.
 for(const k of ['glow','glowStyle','glowIntensity','glowMotion','edgeWidth','numScan','fogShape','meters'])delete o[k];
 // Dalla v164 Accesso rapido non c'è più: le vecchie scelte si scartano.
 delete o.shortcuts;
 // Dalla v151 i colori scelti valgono per lo sfondo: tre zone, ognuna con una tinta o nessuna.
 // Chi aveva ancora lo sfondo iniziale della v151 riceve quello nuovo della v154 (nero, grigio, grigio scuro, animato).
 const old=!u.bgv&&u.bg&&u.bg.top===''&&u.bg.mid===''&&u.bg.low==='rame'&&u.bg.amount==='soft'&&u.bg.kind!=='black';if(old)delete u.bg;
 const tint=v=>v===''||typeof v==='string'&&!!tintHex(v);
 o.bgv=d.bgv;o.bg={...d.bg};for(const k of ['top','mid','low'])if(tint(u.bg?.[k]))o.bg[k]=u.bg[k];o.bg.move=u.bg?.move!==false;o.bg.kind=one(u.bg?.kind,['glass','light','black'],d.bg.kind);
 // Le combinazioni create dall'utente. Chi prima della v204 aveva scelto le tinte zona per zona le ritrova come combinazione propria.
 o.mix=(Array.isArray(u.mix)?u.mix:[]).filter(m=>Array.isArray(m?.z)&&m.z.length===3&&m.z.every(tint)).slice(0,24).map(m=>({n:typeof m.n==='string'?m.n.trim().slice(0,18):'',z:[...m.z]}));
 const zones=[o.bg.top,o.bg.mid,o.bg.low],same=z=>z.join()===zones.join();
 if(!Array.isArray(u.mix)&&zones.some(id=>id&&id!=='nero')&&!BGSETS.some(([,...z])=>same(z)))o.mix.push({n:'',z:zones});
 o.shut=HOME_LISTS.filter(k=>Array.isArray(u.shut)&&u.shut.includes(k));
 o.home={...d.home};
 // Dalla v180 la Home iniziale ha Riprendi e un solo elenco di recenti. Chi non aveva mai cambiato le sezioni passa a quella nuova.
 const first=u.homev!==180&&u.home&&['cards','favorites','photos','recent'].every(k=>u.home[k]!==false)&&!u.home.loose&&!u.home.resume&&!u.home.inbox;
 o.homev=180;if(first)u.home={...u.home,photos:false,resume:true};
 else if(u.homev!==180&&u.home)u.home={photos:true,resume:false,...u.home};
 for(const k of d.home.order)if(typeof u.home?.[k]==='boolean')o.home[k]=u.home[k];
 let sections=Array.isArray(u.home?.order)?u.home.order:[];
 // Dalla v118 Raccolta e Da organizzare sono un'unica sezione, Da smistare: resta visibile se lo era una delle due
 // e prende il posto di quella visibile (Raccolta se erano attive entrambe).
 if(u.home?.inbox===true){o.home.loose=true;sections=sections.filter(k=>k!=='loose').map(k=>k==='inbox'?'loose':k)}
 o.home.order=[...new Set([...sections.filter(k=>d.home.order.includes(k)),...d.home.order])];
 const ord=Array.isArray(o.dash.order)?o.dash.order.filter((k,i,a)=>d.dash.order.includes(k)&&a.indexOf(k)===i):[];d.dash.order.forEach(k=>ord.includes(k)||ord.push(k));o.dash.order=ord;
 // Dalla v183 Preferiti è un riquadro e prende il posto di Note.
 delete o.dash.note;
 ['all',...d.dash.order].forEach(k=>o.dash[k]=o.dash[k]!==false);return o};
window.uiApply=function(u){const r=document.documentElement,st=r.style,light=u.bg.kind==='light',glass=u.bg.kind!=='black',zones=['top','mid','low'];
 const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),lum=p=>p[0]*.299+p[1]*.587+p[2]*.114,half=(a,b)=>a.map((x,i)=>(x+b[i])/2),
  hex=p=>'#'+p.map(x=>Math.min(255,Math.round(x)).toString(16).padStart(2,'0')).join(''),
  pale=(p,y)=>{const l=lum(p),k=l<y?(y-l)/(255-l):0;return p.map(x=>x+(255-x)*k)};   // schiarisce fino alla luminosità y
 // Le tinte dell'app servono anche come colore di testi e simboli: sul chiaro si scuriscono quanto basta per leggerle.
 for(const k in u.c){const v=PAL[u.c[k]]||PAL[UI0.c[k]],p=rgb(v[4]),l=lum(p),q=light&&l>74?p.map(x=>x*74/l):p;st.setProperty('--'+k+'-ink',lum(q)>184?'#141414':'#fff');st.setProperty('--'+k+'-c',hex(q));st.setProperty('--'+k+'-fill',v[4])}
 // Ogni zona: nera, neutra o con una tinta. Un colore scelto a mano senza tinta vale come i neutri dell'app.
 const zone={};
 for(const k of zones){const id=u.bg[k],h=tintHex(id),p=h?rgb(h):null;
  zone[k]={p,type:!p?'':lum(p)<8?'nero':['grafite','grigio','silver'].includes(id)||Math.max(...p)-Math.min(...p)<16?'flat':'tint'}}
 // Tinta satinata: il colore è smorzato col grigio e pesa meno se è chiaro, così il testo resta leggibile.
 // In movimento le macchie sono più raccolte e un po' più presenti, altrimenti non si noterebbero.
 // I neutri restano com'è il loro colore e un po' più coprenti; il nero scurisce la zona. Con il tema chiaro le macchie sono pastello.
 for(const k of zones){const {p,type}=zone[k];let t='transparent';
  if(p&&light)t=type==='tint'?'rgba('+pale(p,190).map(Math.round).join()+',.5)':type==='flat'?'rgba(206,206,214,.5)':t;
  else if(p){const flat=type!=='tint';
   t='rgba('+p.map(x=>Math.round(flat?x:x*.72+128*.28)).join()+','+(.13*(u.bg.move?1.6:1)*(1.25-.6*lum(p)/255)*(flat?{nero:2,silver:1.6}[type==='nero'?type:u.bg[k]]||1.5:1)).toFixed(3)+')'}
  st.setProperty('--bg-'+k,t)}
 // Dalla v200 anche la base sotto le macchie prende una versione scura delle tinte, sfumata da una zona all'altra: prima restava
 // grigia e si vedeva dove le macchie non arrivano. La luminosità è fissa, per il testo. Zone neutre o vuote: i grigi di dashboard.css.
 // Con il tema chiaro la base è pastello, anche lei a luminosità fissa.
 const base1=(k,y,rest)=>{const {p,type}=zone[k];if(light)return type==='tint'?pale(p,222):rest;if(type==='nero')return[0,0,0];if(!glass||type!=='tint')return rest;
   const q=y/lum(p);return p.map(x=>x*q*.65+y*.35)},tinted=k=>glass&&zone[k].type==='tint',
  T=tinted('top'),M=tinted('mid'),B=tinted('low'),[ta,ma,la]=light?[[246,246,249],[232,232,238],[240,240,244]]:[[28,28,32],[50,50,55],[35,34,34]],
  top=base1('top',36,ta),mid=base1('mid',42,ma),low=base1('low',38,la),
  s2=half(top,mid),s4=half(mid,low),base={s1:T&&top,s2:(T||M)&&s2,s3:M&&mid,s4:(M||B)&&s4,s5:B&&low,sb:(T||M||B)&&half(s2,s4)};
 for(const k in base)st.setProperty('--'+k,base[k]?hex(base[k]):'');
 st.setProperty('--cols',u.cols);st.setProperty('--colsw',u.cols+2);st.setProperty('--tz',u.text);
 // Una zona Nero è nera piena anche sotto la tinta. Senza nessun colore (solo Nero o Nessuno) la pagina è come con Scuro.
 const kind=glass&&(light||zones.some(k=>zone[k].p&&zone[k].type!=='nero'))?'glass':'black';
 r.dataset.theme=light?'light':'dark';
 r.dataset.bg=kind;r.dataset.bgMove=u.bg.move&&kind==='glass'&&!uiStill(u)?'on':'off';
 r.dataset.bgBlack=light?'':zones.filter(k=>zone[k].type==='nero').join(' ');
 document.querySelector?.('meta[name="theme-color"]')?.setAttribute('content',light?hex(top):kind==='black'||zone.top.type==='nero'?'#000000':T?hex(top):'#1f2024');
 // Come app installata iOS scrive l'ora in bianco sopra la pagina: con il tema chiaro la barra di stato torna quella normale.
 document.querySelector?.('meta[name="apple-mobile-web-app-status-bar-style"]')?.setAttribute('content',light?'default':'black-translucent');
 const c=r.classList;c.toggle('rm',uiStill(u));c.toggle('num-sys',u.num==='sys');c.toggle('num-jer',u.num==='jer');c.toggle('num-round',u.num==='round');c.toggle('num-tiny',u.num==='tiny');c.toggle('num-outfit',u.num==='outfit');c.toggle('num-punctum',u.num==='punctum')};
try{uiApply(uiLoad())}catch(e){}
