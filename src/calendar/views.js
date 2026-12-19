const pad2=n=>n<10?'0'+n:String(n);
let ARCH=false,TRASH=false,CAL=false,CALM=null,CALD=0;
const dayKey=t=>{const d=new Date(t);return d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate()};
const keyDate=k=>new Date(Math.floor(k/10000),Math.floor(k/100)%100-1,k%100);
const endToday=()=>{const d=new Date();d.setHours(23,59,59,999);return +d};
const itemTitle=i=>i.kind==='note'?(String(i.body||'').split('\n').map(x=>x.trim()).find(Boolean)||'Nota'):i.name;
const remItems=()=>liveItems().filter(i=>i.rem&&i.rem.at&&!i.rem.arch);
const dueRems=()=>remItems().filter(i=>!i.rem.done&&i.rem.at<=endToday()).sort((a,b)=>a.rem.at-b.rem.at);
const fmtWhen=t=>{const d=new Date(t),k=dayKey(t),today=dayKey(Date.now()),tom=dayKey(quickDate('tomorrow')),h=d.toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'});return (k===today?'Oggi':k===tom?'Domani':d.toLocaleDateString('it-IT',{weekday:'short',day:'numeric',month:'short'}))+', '+h};
function remRow(i){
  const r=i.rem,late=!r.done&&r.at<Date.now(),title=r.msg&&i.kind!=='note'?r.msg:itemTitle(i);
  const sub=(late?'In ritardo · ':'')+repeatLabel(r)+fmtWhen(r.at)+(i.kind!=='note'?' · '+i.name:'')+(r.msg&&i.kind==='note'&&r.msg!==title?' · '+r.msg:'');
  return '<div class="swr rsw'+(ARCHIVING.has(i.id)?' gone':'')+'" data-sw="'+esc(i.id)+'" data-swk="rem"><button class="act r" data-swact="del" tabindex="-1"><span class="in">'+ico('trash',22)+'Elimina</span></button><div class="rrow'+(r.done?' done':'')+(late?' late':'')+(NEW.has(i.id)?' rnew':'')+'"><button class="rchk" data-rdone="'+esc(i.id)+'" aria-label="'+(r.done?'Segna da fare':'Segna come fatto')+'">'+(r.done?ico('check',16):'')+'</button><button class="rbody" data-ropen="'+esc(i.id)+'"><b>'+esc(title)+'</b><small>'+esc(sub)+'</small></button><button class="rmore" data-redit="'+esc(i.id)+'" aria-label="Cambia promemoria">'+ico('bell',18)+'</button></div></div>';
}
function dueBar(){const d=dueRems();if(!d.length)return '';return '<div class="duebar"><div class="dt">'+ico('bell',18)+(d.length===1?'1 promemoria per oggi':d.length+' promemoria per oggi')+'</div><div class="rlist">'+d.slice(0,homeLimit('due')).map(remRow).join('')+'</div></div>'}
function calView(){
  const y=CALM.getFullYear(),m=CALM.getMonth(),off=(new Date(y,m,1).getDay()+6)%7,n=new Date(y,m+1,0).getDate(),today=dayKey(Date.now());
  const map=new Map();for(const i of remItems()){const k=dayKey(i.rem.at);const v=map.get(k)||{open:0,done:0};i.rem.done?v.done++:v.open++;map.set(k,v)}
  let g='';for(let k=0;k<off;k++)g+='<span></span>';
  for(let d=1;d<=n;d++){const k=y*10000+(m+1)*100+d,v=map.get(k);g+='<button class="cd'+(k===today?' today':'')+(k<today?' past':'')+(k===CALD?' sel':'')+'" data-day="'+k+'"><span>'+d+'</span>'+(v?'<i class="'+(v.open?'':'dn')+'"></i>':'')+'</button>'}
  const day=remItems().filter(i=>dayKey(i.rem.at)===CALD).sort((a,b)=>a.rem.at-b.rem.at);
  const late=CALD===today?remItems().filter(i=>!i.rem.done&&dayKey(i.rem.at)<today).sort((a,b)=>a.rem.at-b.rem.at):[];
  const lbl=keyDate(CALD).toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long'});
  return '<div class="cal"><div class="calh"><button data-cal="-1" aria-label="Mese precedente">'+ico('chev',18).replace('<svg','<svg style="transform:scaleX(-1)"')+'</button><b>'+esc(monthLabel(+CALM))+'</b><button data-cal="1" aria-label="Mese successivo">'+ico('chev',18)+'</button></div><div class="calw"><span>L</span><span>M</span><span>M</span><span>G</span><span>V</span><span>S</span><span>D</span></div><div class="calg">'+g+'</div></div>'
    +(late.length?'<div class="rsec late">In ritardo</div><div class="rlist">'+late.map(remRow).join('')+'</div>':'')
    +'<div class="rsec">'+esc(CALD===today?'Oggi · '+lbl:lbl)+'</div>'
    +(day.length?'<div class="rlist">'+day.map(remRow).join('')+'</div>':'<p class="cempty">Nessun promemoria in questo giorno.<br>Tocca il pulsante bianco per aggiungerne uno.</p>');
}
