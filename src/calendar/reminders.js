/* Una sola prossima occorrenza per elemento. Conserva il giorno originale nei mesi corti. */
const repeatNames={day:['giorno','giorni'],week:['settimana','settimane'],month:['mese','mesi'],year:['anno','anni']};
function repeatRule(r){
  const q=r?.repeat;
  return q&&typeof q.unit==='string'&&Object.hasOwn(repeatNames,q.unit)&&Number.isInteger(q.step)&&q.step>=1&&q.step<=365?q:null
}
function repeatLabel(r){
  const q=repeatRule(r);
  return q?'Ogni '+(q.step===1?repeatNames[q.unit][0]:q.step+' '+repeatNames[q.unit][1])+' · ':''
}
const repeatHour=r=>{const h=r?.repeat?.hour;return Number.isInteger(h)&&h>=0&&h<1440?h:null};
function nextOccurrence(r,now){
  const q=repeatRule(r),hour=repeatHour(r),start=new Date(r.at),target=new Date(Math.max(now,r.at));
  const month=q.unit==='month'||q.unit==='year',stride=q.step*(q.unit==='year'?12:q.unit==='week'?7:1);
  const localDays=d=>Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000;
  const elapsed=month?(target.getFullYear()-start.getFullYear())*12+target.getMonth()-start.getMonth():localDays(target)-localDays(start);
  const anchor=Number.isInteger(q.anchor)&&q.anchor>=1&&q.anchor<=31?q.anchor:start.getDate();
  let n=Math.max(1,Math.floor(elapsed/stride)),next;
  do{
    next=new Date(start);
    if(month){
      next.setMonth(start.getMonth()+n*stride,1);
      const last=new Date(next.getFullYear(),next.getMonth()+1,0).getDate();
      next.setDate(Math.min(anchor,last))
    }else next.setDate(start.getDate()+n*stride);
    n++
    if(hour!==null)next.setHours(Math.floor(hour/60),hour%60)
  }while(next<=target);
  return +next
}
/* Passo successivo. Un orario che non esiste nella notte dell'ora legale slitta solo quel giorno: hour ricorda i minuti scelti. */
function nextRem(r,now){
  const minutes=t=>{const d=new Date(t);return d.getHours()*60+d.getMinutes()};
  const {hour,...rule}=r.repeat,wanted=repeatHour(r)??minutes(r.at),at=nextOccurrence(r,now);
  return {...r,at,done:false,repeat:minutes(at)===wanted?rule:{...rule,hour:wanted}}
}
/* ---------- calendario e promemoria ---------- */
$('#bCal').addEventListener('click',()=>{CAL=!CAL;if(CAL){TRASH=false;ARCH=false;const d=new Date();CALM=new Date(d.getFullYear(),d.getMonth(),1);CALD=dayKey(+d)}if(SEL.on)endSel();render();window.scrollTo({top:0})});
document.addEventListener('click',async e=>{
  const c=e.target.closest('[data-cal]');if(c){
    CALM=new Date(CALM.getFullYear(),CALM.getMonth()+(+c.dataset.cal),1);
    const last=new Date(CALM.getFullYear(),CALM.getMonth()+1,0).getDate();
    CALD=dayKey(+new Date(CALM.getFullYear(),CALM.getMonth(),Math.min(CALD%100||1,last)));
    render();return
  }
  const d=e.target.closest('[data-day]');if(d){CALD=+d.dataset.day;render();return}
  if((e.target.closest('[data-rdone],[data-ropen],[data-redit]'))&&Date.now()-SWEND<400)return;
  const k=e.target.closest('[data-rdone]');if(k){
    const id=k.dataset.rdone,it=items.get(id);if(!it||!it.rem)return;const done=!it.rem.done,up={...it,rem:{...it.rem,done}};
    if(done)up.rem.finishAt=Date.now()+3000;else delete up.rem.finishAt;
    try{await put('items',up);items.set(id,up)}catch(err){toast('Non riesco a salvare: riprova');return}
    clearTimeout(DONE_T.get(id));DONE_T.delete(id);
    if(done){
      // segna subito la riga, poi dopo 3 secondi la archivia (salvo ripensamenti)
      document.querySelectorAll('[data-rdone="'+CSS.escape(id)+'"]').forEach(b=>{const r=b.closest('.rrow');r.classList.add('done');r.classList.remove('late');b.innerHTML=ico('check',16);b.classList.add('tick');b.setAttribute('aria-label','Segna da fare')});
      scheduleDone(up);
      toast(repeatRule(up.rem)?'Fatto · prossima data tra 3 secondi':'Fatto · sparisce tra 3 secondi',()=>undoDone(id),3000);
    }else render();
    return}
  const o=e.target.closest('[data-ropen]');if(o){openRem(o.dataset.ropen);return}
  const r=e.target.closest('[data-redit]');if(r){editRem(r.dataset.redit);return}
});
const DONE_T=new Map(),ARCHIVING=new Set();
function scheduleDone(i){
  if(DONE_T.has(i.id)||ARCHIVING.has(i.id))return;
  const delay=Math.max(0,Math.min(3000,(Number(i.rem.finishAt)||0)-Date.now()));
  DONE_T.set(i.id,setTimeout(()=>archiveRem(i.id),delay));
}
function resumeDone(){
  for(const i of remItems())if(i.rem.done)scheduleDone(i)
}
async function undoDone(id){
  clearTimeout(DONE_T.get(id));DONE_T.delete(id);
  const it=items.get(id);if(!it||!it.rem)return;
  const up={...it,rem:{...it.rem,done:false}};delete up.rem.finishAt;
  try{await put('items',up);items.set(id,up)}catch(e){toast('Non riesco ad annullare: riprova')}
  render()
}
async function archiveRem(id){ // completato: dopo 3 s il promemoria sparisce
  const it=items.get(id);if(!it||!it.rem||it.trashedAt||!it.rem.done){DONE_T.delete(id);return}
  ARCHIVING.add(id);document.querySelectorAll('[data-sw="'+CSS.escape(id)+'"].rsw').forEach(w=>w.classList.add('gone'));
  await new Promise(r=>setTimeout(r,200));DONE_T.delete(id);ARCHIVING.delete(id);
  const cur=items.get(id);if(!cur||!cur.rem||cur.trashedAt||!cur.rem.done){render();return}
  if(cur.rem.finishAt>Date.now()){scheduleDone(cur);return}
  // Non rimuovere una nota mentre l'utente ne modifica il contenuto.
  if(nId===id||RD?.id===id){DONE_T.set(id,setTimeout(()=>archiveRem(id),3000));return}
  if(repeatRule(cur.rem)){
    const rem=nextRem(cur.rem,Date.now()),at=rem.at;
    if(!Number.isFinite(at)||new Date(at).getFullYear()>9999){toast('Modifica la data del promemoria');render();return}
    const up={...cur,rem};delete up.rem.finishAt;
    try{await put('items',up);items.set(id,up);ALERTED.delete(id)}
    catch(e){toast('Impossibile aggiornare la prossima data');render();return}
    render();syncRemBtns();toast('Prossima data · '+fmtWhen(at));return
  }
  await deleteRem(id,'done');
}
// Anche per i vecchi promemoria autonomi conserviamo note modificate e allegati.
async function deleteRem(id,why){
  const it=items.get(id);if(!it||!it.rem||it.trashedAt)return;
  clearTimeout(DONE_T.get(id));DONE_T.delete(id);
  const solo=it.rem.solo&&it.kind==='note'&&!(it.updatedAt>it.addedAt)
    &&!NP.some(p=>p.note===id)&&![...items.values()].some(a=>a.note===id);
  const up={...it};delete up.rem;
  if(solo)up.trashedAt=Date.now();
  try{await put('items',up);items.set(id,up)}
  catch(e){toast('Non riesco a eliminare: riprova');render();return}
  render();syncRemBtns();
  toast(why==='done'?'Promemoria completato':'Promemoria eliminato',async()=>{
    const cur=items.get(id);
    if(!cur||cur.rem||cur.trashedAt!==up.trashedAt){toast('Elemento cambiato: impossibile annullare');return}
    const back={...cur,rem:{...it.rem,done:false}};delete back.rem.finishAt;
    if(solo)delete back.trashedAt;
    try{await put('items',back);items.set(id,back)}catch(e){toast('Ripristino non riuscito');return}
    NEW.add(id);render();setTimeout(()=>NEW.delete(id),900);syncRemBtns()
  });
}
function openRem(id){const it=items.get(id);if(!it)return;if(it.kind==='note')openNote(id);else openViewer(id,[id])}
const pad=n=>String(n).padStart(2,'0');
const dateVal=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()),timeVal=d=>pad(d.getHours())+':'+pad(d.getMinutes());
function quickDate(q){if(/^d\d+$/.test(q)&&RD&&RD.day){const d=keyDate(RD.day);d.setHours(+q.slice(1),0,0,0);return d}const d=new Date();d.setSeconds(0,0);
  if(q==='tonight'){d.setHours(20,0)}else if(q==='tomorrow'){d.setDate(d.getDate()+1);d.setHours(9,0)}
  else if(q==='weekend'){d.setDate(d.getDate()+((6-d.getDay()+7)%7||7));d.setHours(10,0)}
  else if(q==='monday'){d.setDate(d.getDate()+((1-d.getDay()+7)%7||7));d.setHours(9,0)}return d}
function icsFor(it){
  // Orari locali senza fuso: anche la fine segue l'orologio, così non precede l'inizio quando torna l'ora solare.
  const t=new Date(it.rem.at),e=new Date(t.getFullYear(),t.getMonth(),t.getDate(),t.getHours(),t.getMinutes()+15),f=d=>d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate())+'T'+pad(d.getHours())+pad(d.getMinutes())+'00';
  const x=v=>String(v).replace(/\\/g,'\\\\').replace(/\r\n?|\n/g,'\\n').replace(/([,;])/g,'\\$1');
  const title=it.rem.msg||itemTitle(it);
  const desc=it.kind==='note'?String(it.body||'').slice(0,800):'File in Archivio: '+it.name;
  const z=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+/,'');
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Archivio//IT','CALSCALE:GREGORIAN','METHOD:PUBLISH','BEGIN:VEVENT','UID:'+it.id+'-'+it.rem.at+'@archivio','DTSTAMP:'+z,'DTSTART:'+f(t),'DTEND:'+f(e),'SUMMARY:'+x(title),'DESCRIPTION:'+x(desc),'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+x(title),'TRIGGER:PT0M','END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n');
}
function sendIcs(it){ // deve partire dal tocco su Salva
  const f=new File([icsFor(it)],'Promemoria.ics',{type:'text/calendar'});
  if(navigator.canShare&&navigator.canShare({files:[f]})){navigator.share({files:[f]}).catch(()=>{});return}
  const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download='Promemoria.ics';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),8000);
}
let RD=null;  // promemoria in modifica
// "Promemoria": l'app avvia il comando rapido «Archivio Promemoria», che crea il promemoria nell'app Promemoria
const SC_NAME='Archivio Promemoria';
let OUT='none';
function setOut(o){OUT=o;$('#rOut').querySelectorAll('button').forEach(b=>b.setAttribute('aria-checked',b.dataset.o===o?'true':'false'));
  $('#rHint').textContent=o==='rem'?'Usa il comando rapido «'+SC_NAME+'» (da creare una volta sola in Comandi).':o==='cal'?'Crea un evento con avviso: tocca Calendario nel menu che si apre.':'';
  if($('#rRepeat').value)$('#rHint').textContent+=' In Archivio la prossima data viene calcolata al completamento. Gli avvisi esterni valgono solo per questa data.'
}
function syncRepeat(){
  $('#rInterval').hidden=!$('#rRepeat').value;
  setOut(OUT)
}
$('#rRepeat').onchange=syncRepeat;
$('#rSuggest').onclick=e=>{
  const b=e.target.closest('[data-suggestion]');if(!b)return;
  $('#rDate').value=dateVal(keyDate(+b.dataset.suggestion));$('#rTime').value='09:00'
};
$('#rOut').addEventListener('click',e=>{const b=e.target.closest('[data-o]');if(b)setOut(b.dataset.o)});
function sendShortcut(it){
  const d=new Date(it.rem.at),title=it.rem.msg||itemTitle(it);
  location.href='shortcuts://run-shortcut?name='+encodeURIComponent(SC_NAME)+'&input=text&text='+encodeURIComponent(title+'\n'+dateVal(d)+' '+timeVal(d));
}
function editRem(id,day){
  const it=id&&items.get(id),r=it&&it.rem,dl=$('#rdlg');
  let at;if(r&&r.at)at=new Date(r.at);else if(day){at=keyDate(day);at.setHours(9,0,0,0);if(day===dayKey(Date.now())&&at<Date.now()){at=new Date();if(at.getHours()<23){at.setMinutes(0,0,0);at.setHours(at.getHours()+1)}else at.setMinutes(59,0,0)}}else at=quickDate('tomorrow');
  RD={id:id||null,day:day&&!it&&day!==dayKey(Date.now())?day:0};
  const dayLbl=RD.day?keyDate(RD.day).toLocaleDateString('it-IT',{weekday:'short',day:'numeric',month:'short'}):'';
  $('#rT').textContent=it?(r?'Promemoria · ':'Ricordami · ')+itemTitle(it).slice(0,40):'Nuovo promemoria'+(dayLbl?' · '+dayLbl:'');
  // giorno scelto nel calendario: le scelte rapide sono orari di quel giorno
  $('#rQuick').innerHTML=RD.day?'<button data-q="d9">Mattina 9:00</button><button data-q="d15">Pomeriggio 15:00</button><button data-q="d20">Sera 20:00</button>':'<button data-q="tonight">Stasera 20:00</button><button data-q="tomorrow">Domani 9:00</button><button data-q="weekend">Sabato 10:00</button><button data-q="monday">Lunedì 9:00</button>';
  $('#rMsg').value=r&&r.msg||'';$('#rMsg').placeholder=it?'Nota per il promemoria (facoltativa)':'Cosa ricordare?';
  const repeat=repeatRule(r);
  $('#rRepeatRow').hidden=!enabled('recurrence')&&!repeat;
  $('#rRepeat').value=repeat?.unit||'';$('#rInterval').value=repeat?.step||1;syncRepeat();
  $('#rSuggest').innerHTML=candidateDates(it).map(k=>'<button data-suggestion="'+k+'">Usa '+suggestedLabel(k)+'</button>').join('');
  $('#rDate').value=dateVal(at);$('#rTime').value=timeVal(at);setOut(LS.get('archivio.remOut')||(LS.get('archivio.remIcs')==='1'?'cal':'none'));$('#rDel').hidden=!r;
  clearTimeout(dl._t);dl.hidden=false;dl.classList.remove('out');void dl.offsetWidth;dl.classList.add('in');
  if(!it)setTimeout(()=>$('#rMsg').focus(),60);
}
function closeRem(){const dl=$('#rdlg');$('#rMsg').blur();dl.classList.remove('in');dl.classList.add('out');clearTimeout(dl._t);dl._t=setTimeout(()=>{dl.hidden=true;dl.classList.remove('out')},220);RD=null}
$('#rQuick').addEventListener('click',e=>{const b=e.target.closest('[data-q]');if(!b)return;const d=quickDate(b.dataset.q);$('#rDate').value=dateVal(d);$('#rTime').value=timeVal(d)});
$('#rNo').addEventListener('click',closeRem);$('#rBg').addEventListener('click',closeRem);
$('#rMsg').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('#rMsg').blur()}});
$('#rDel').addEventListener('click',async()=>{
  if(!RD||!RD.id||RD.busy)return;
  const it=items.get(RD.id);closeRem();if(!it?.rem)return;
  const up={...it};delete up.rem;
  try{await put('items',up);items.set(up.id,up)}
  catch(e){toast('Non riesco a salvare: riprova');return}
  render();syncRemBtns();
  toast('Promemoria rimosso',async()=>{
    // Ripristina soltanto il promemoria, mantenendo le modifiche successive alla nota.
    const cur=items.get(it.id);
    if(!cur||cur.rem||cur.trashedAt!==up.trashedAt){toast('Elemento cambiato: impossibile annullare');return}
    const back={...cur,rem:{...it.rem}};
    if(cur.body!==up.body||cur.updatedAt!==up.updatedAt)delete back.rem.solo;
    try{await put('items',back);items.set(back.id,back)}
    catch(e){toast('Ripristino non riuscito');return}
    render();syncRemBtns()
  })
});
$('#rOk').addEventListener('click',async()=>{
  if(!RD||RD.busy)return;
  const dialog=RD,isNew=!RD.id,msg=$('#rMsg').value.trim(),dv=$('#rDate').value,tv=$('#rTime').value||'09:00';
  if(!dv){toast('Scegli un giorno');return}
  const date=new Date(dv+'T'+tv),at=+date;
  // Evita la normalizzazione silenziosa delle ore inesistenti al cambio d'ora.
  if(!at||dateVal(date)!==dv||timeVal(date)!==tv||date.getFullYear()>9999){toast('Data o ora non valida');return}
  if(!RD.id&&!msg){toast('Scrivi cosa ricordare');$('#rMsg').focus();return}
  const out=OUT;LS.set('archivio.remOut',out);
  const now=Date.now();let up;
  if(RD.id){const it=items.get(RD.id);if(!it){closeRem();return}up={...it,rem:{at,done:false,msg:msg||undefined,solo:it.rem&&it.rem.solo||undefined}};if(!up.rem.solo)delete up.rem.solo}
  else up={id:uid(),kind:'note',body:msg,addedAt:now,updatedAt:now,rem:{at,done:false,solo:true}};
  const unit=$('#rRepeat').value;
  if(unit){
    const step=Number($('#rInterval').value);
    if(!Number.isInteger(step)||step<1||step>365){$('#rInterval').focus();$('#rInterval').reportValidity();return}
    const prev=items.get(up.id)?.rem,rule=repeatRule(prev);
    const anchor=rule?.unit===unit&&dayKey(prev.at)===dayKey(at)?rule.anchor:null;
    up.rem.repeat={unit,step,anchor:anchor||new Date(at).getDate()};
    if(rule&&prev.at===at&&repeatHour(prev)!==null)up.rem.repeat.hour=rule.hour
  }
  if(!up.rem.msg)delete up.rem.msg;
  dialog.busy=true;
  try{
    if(out==='cal')sendIcs(up);else if(out==='rem')sendShortcut(up);   // prima di ogni attesa: serve il tocco
    await put('items',up);items.set(up.id,up)
  }catch(e){toast('Non riesco a salvare: riprova');return}
  finally{dialog.busy=false}
  ALERTED.delete(up.id);if(RD===dialog)closeRem();
  if(CAL){const d=new Date(at);CALD=dayKey(at);CALM=new Date(d.getFullYear(),d.getMonth(),1)}
  if(isNew){NEW.add(up.id);setTimeout(()=>NEW.delete(up.id),900)}render();syncRemBtns();
  toast('Promemoria: '+fmtWhen(at));
});
function syncRemBtns(){
  syncRelations();
  const n=nId&&items.get(nId),v=vId&&items.get(vId);
  [['#vFav',v],['#nbFav',n]].forEach(([q,i])=>{const b=$(q),on=!!(i&&i.fav);b.classList.toggle('faved',on);b.setAttribute('aria-pressed',on);b.setAttribute('aria-label',on?'Togli dai preferiti':'Aggiungi ai preferiti')});
  $('#nRem').classList.toggle('on',!!(n&&n.rem&&!n.rem.done));$('#nbRem').classList.toggle('on',!!(n&&n.rem&&!n.rem.done));$('#vRem').classList.toggle('on',!!(v&&v.rem&&!v.rem.done));$('#vFold').classList.toggle('on',!!folderOf(v));$('#nbFold').classList.toggle('on',!!folderOf(n));
}
$('#nRem').addEventListener('click',async()=>{
  const session=nSession;
  if(!await saveNote()||session!==nSession||session.closing||RD)return;
  if(nId)editRem(nId);
  else{toast('Scrivi la nota prima di aggiungere un promemoria');$('#nbody').focus()}
});
$('#vRem').addEventListener('click',()=>{if(vId)editRem(vId)});
// avviso dentro l'app quando scade un promemoria mentre è aperta
const ALERTED=new Set();
function checkDue(first){
  resumeDone();
  for(const i of remItems()){if(i.rem.done||i.rem.at>Date.now()||ALERTED.has(i.id))continue;
    if(!first&&tSticky)continue; // un avanzamento è in corso: l'avviso resta in attesa del prossimo controllo
    ALERTED.add(i.id);
    if(!first)toast('Promemoria: '+(i.rem.msg||itemTitle(i)).slice(0,40),()=>openRem(i.id),10000,'Apri')}
}
let VDAY=new Date().toDateString();
function refreshDue(){
  if(document.hidden||!db)return;
  const day=new Date().toDateString(),count=ALERTED.size;
  checkDue(false);
  if(day!==VDAY||count!==ALERTED.size){VDAY=day;render()}
}
setInterval(refreshDue,30000);
document.addEventListener('visibilitychange',refreshDue);
