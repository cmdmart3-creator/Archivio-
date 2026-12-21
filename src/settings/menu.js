/* ---------- Impostazioni: prima schermata, riquadri di stato e sottopagine ---------- */
// Ogni categoria apre una pagina sopra le Impostazioni, con lo stesso tasto Indietro.
let subOpener=null;
function openSub(id,opener){
  closeSubs(false);
  const el=$('#'+id);subOpener=opener||null;
  $('#settings').inert=true;el.inert=false;el.classList.add('on');el.querySelector('.sh-b').scrollTop=0;
  el.querySelector('.subBack').focus({preventScroll:true})
}
function closeSub(el,focus=true){
  if(!el||!el.classList.contains('on'))return;
  el.classList.remove('on');el.inert=true;
  if($('#settings').classList.contains('on')){$('#settings').inert=false;setSummary()}
  if(focus&&subOpener&&!$('#settings').inert)subOpener.focus({preventScroll:true});
  subOpener=null
}
function closeSubs(focus){document.querySelectorAll('.subp.on').forEach(el=>closeSub(el,focus))}
document.querySelectorAll('.subp .subBack').forEach(b=>b.addEventListener('click',()=>closeSub(b.closest('.subp'))));

// Colori dei riquadri di stato: stessa resa dei riquadri della Home, Nebbia compresa.
function setWidgetColor(el,id){
  const v=PAL[id],t=fogTone(v[4]);
  [['--g1',v[1]],['--g2',v[2]],['--g3',v[3]],['--fc',v[4]],['--fink',t[0]],['--fc1',t[1]],['--fc2',t[2]],['--fsh',t[3]]].forEach(([k,x])=>el.style.setProperty(k,x))
}
const GLOW_NAMES={none:'Nessun bagliore',original:'Bagliore originale',edge:'Contorno sfumato',fog:'Nebbia'};
let setSpaceRun=0;
// Quadrante: al centro lo spazio occupato, l'arco è la parte dovuta ai contenuti dell'archivio.
function setSpaceValue(bytes){
  const size=storageSize(bytes).replace(/,0(?= )/,''),cut=size.lastIndexOf(' ');
  $('#wSpaceN').textContent=cut>0?size.slice(0,cut):size;$('#wSpaceU').textContent=cut>0?size.slice(cut+1):''
}
async function setSpace(){
  const run=++setSpaceRun,total=archiveContentBytes(),arc=$('#wSpaceArc');
  setSpaceValue(total);arc.style.strokeDasharray='0 100';arc.style.opacity=0;
  $('#wSpaceState').textContent='Contenuti dell’archivio';
  const {usage}=await archiveStorageEstimate();
  if(run!==setSpaceRun||archiveOtherBytes(total,usage)===null||!(usage>0))return;
  const v=Math.min(100,100*total/usage);
  setSpaceValue(usage);
  // Il fotogramma successivo fa partire l'animazione dell'arco da zero.
  requestAnimationFrame(()=>{if(run!==setSpaceRun)return;arc.style.opacity=v>0?1:0;arc.style.strokeDasharray=v.toFixed(1)+' 100'});
  $('#wSpaceState').textContent='Contenuti '+(v>0&&v<1?'<1%':Math.round(v)+'%')
}
function setSummary(){
  const a=backupAge(),warn=a===null||a>=7;
  setWidgetColor($('#wBackup'),warn?'coral':'mint');setWidgetColor($('#wSpace'),'teal');
  $('#wBackupN').textContent=a===null?'–':String(a);
  $('#wBackupU').textContent=a===null?'mai fatto':a===0?'oggi':a===1?'giorno fa':'giorni fa';
  $('#wBackupM').style.setProperty('--v',(a===null?100:Math.min(100,a/30*100)).toFixed(1)+'%');
  $('#wBackupState').textContent=BK?'Copia pronta da salvare':warn?'Da rifare · tocca':'Aggiornato';
  setSpace();
  $('#sAspetto').textContent=(GLOW_NAMES[UI.glowStyle]||'Grafica')+' · '+(UI.layout==='fasce'?'Fasce':'Classico');
  const sections=UI.home.order.filter(k=>UI.home[k]).length;
  $('#sHome').textContent=sections===1?'1 sezione attiva':sections+' sezioni attive';
  $('#sBackup').textContent='Telegram: '+$('#tgS').textContent.toLowerCase();
  const trash=[...items.values()].filter(inTrash).length;
  $('#sArchive').textContent=trash?'Cestino: '+trash+(trash===1?' elemento':' elementi'):'Cestino vuoto';
  const keys=featureGroups.flatMap(([,rows])=>rows.map(([k])=>k)),on=keys.filter(enabled).length+(ocrOn()?1:0);
  $('#sTools').textContent=on+(on===1?' attivo':' attivi')+' su '+(keys.length+1);
  $('#sInfo').textContent='Movimenti, testo · versione '+VERSION
}
$('#bHomeSet').addEventListener('click',e=>openCustom('home',e.currentTarget));
$('#bBackupSet').addEventListener('click',e=>openSub('pBackup',e.currentTarget));
$('#bArchiveSet').addEventListener('click',e=>openSub('pArchive',e.currentTarget));
$('#bFeatures').addEventListener('click',e=>openSub('pTools',e.currentTarget));
$('#bInfoSet').addEventListener('click',e=>{infoRender();openSub('pInfo',e.currentTarget)});
$('#wBackup').addEventListener('click',e=>openSub('pBackup',e.currentTarget));
$('#wSpace').addEventListener('click',e=>openSub('pArchive',e.currentTarget));
// Apre la pagina Backup e avvia subito la copia, così lo stato resta visibile.
$('#wCreate').addEventListener('click',e=>{openSub('pBackup',e.currentTarget);$('#bExport').click()});
