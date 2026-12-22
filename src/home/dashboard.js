// La Home e la Personalizzazione condividono la stessa struttura dei riquadri.
// I riquadri fuori dallo schermo non animano bagliore né numeri: meno lavoro per GPU e batteria.
// Le cartelle possono essere molte: ognuna si osserva da sola e si riaccende poco prima di entrare.
const offIO=rootMargin=>typeof IntersectionObserver==='function'?new IntersectionObserver(es=>{for(const e of es)e.target.classList.toggle('offview',!e.isIntersecting)},{rootMargin}):null;
const dashIO=offIO('0px'),folIO=offIO('160px 0px');
function watchDash(){
  if(!dashIO)return;
  for(const [io,cards] of [[dashIO,'.dash'],[folIO,'.folcard']]){io.disconnect();$('#list').querySelectorAll(cards).forEach(d=>io.observe(d))}
}
// Nello Schedario l'icona prende il posto del nome, che resta per VoiceOver.
const TILE_ICONS={media:'img',file:'doc',note:'note',folder:'folder'};
function dash(preview=false){
  const all=liveItems().filter(i=>!i.archived&&!i.note),cnt=k=>all.filter(k).length,bytes=all.reduce((t,i)=>t+(i.size||0),0),a=backupAge(),warn=all.length>=5&&(a===null||a>=7);
  const badgeLabel=BK?'Salva il backup':warn?(a===null?'Fai un backup':'Backup '+a+' gg fa'):(a===null?'Nessun backup':a===0?'Backup oggi':a===1?'Backup ieri':'Backup '+a+' gg fa');
  const badge=(!preview&&(BK||warn)?'<button type="button" class="badge warn" data-act="backup">'+badgeLabel+'</button>':'<span class="badge'+(warn||BK?' warn':'')+'">'+badgeLabel+'</span>');
  const counts={media:cnt(isMedia),file:cnt(isFile),note:cnt(i=>i.kind==='note'),folder:fList().length};
  // Dalla v124 il testo sotto il numero aggiunge un'informazione invece di ripetere il titolo:
  // spazio occupato per Foto e File, ultima modifica per Note, elementi contenuti per Cartelle.
  const size=f=>fmtSize(all.filter(f).reduce((t,i)=>t+(i.size||0),0));
  const lastNote=all.reduce((t,i)=>i.kind==='note'?Math.max(t,i.updatedAt||i.modAt||i.addedAt||0):t,0),nd=lastNote?calDays(lastNote):null;
  const noteSub=nd===null?'nessuna nota':nd===0?'ultima oggi':nd===1?'ultima ieri':'ultima '+nd+' gg fa';
  // Come nelle schede: note comprese, cartelle Smart comprese, ogni elemento contato una volta sola.
  const smart=fList().filter(f=>f.smart),inFolders=all.filter(i=>folderOf(i)||smart.some(f=>linked(i,f))).length;
  const info={media:['Foto',size(isMedia)],file:['File',size(isFile)],note:['Note',noteSub],folder:['Cartelle',inFolders===1?'1 elemento':inFolders+' elementi']};
  const D=UI.dash,small=D.order.filter(k=>(preview||D[k])&&info[k]),showAll=preview||D.all,showFolder=preview||D.folder;
  if(!showAll&&!small.length&&!showFolder)return '';
  const attrs=(key,f,label)=>preview?' data-sec="'+key+'" aria-pressed="'+(cSel===key)+'" aria-label="Colore: '+esc(label)+'"':' data-f2="'+f+'"';
  const selected=(key,f)=>preview?(cSel===key?' sel':''):(filter===f&&f!=='all'||key==='folder'&&isFView()?' on':'');
  const stat=(n,sub)=>'<span class="dstat"><span class="num">'+pad2(n)+'</span><span class="sub" style="display:block">'+sub+'</span></span>';
  const rows=[...small,...(showFolder?['folder']:[])];
  const card=k=>{
    const [label,sub]=info[k],folder=k==='folder',f=folder?'folders':k;
    return '<button type="button" class="dcard d-'+k+' d-cat'+(rows.indexOf(k)>1?' r2':'')+selected(k,f)+'"'+attrs(k,f,label)+(!preview&&folder?' aria-label="Cartelle"':'')+'><span class="dhead">'+ico(TILE_ICONS[k],25).replace('<svg','<svg class="lico"')+'<span class="lbl">'+label+'</span></span>'+stat(counts[k],sub)+'</button>'
  };
  const summary=showAll?'<'+(preview?'button type="button"':'div role="button" tabindex="0"')+' class="dcard wide d-all'+selected('all','all')+'"'+attrs('all','all',"Tutto l'archivio")+'><span class="top2"><span class="lbl">Tutto l\'archivio</span>'+badge+'</span>'+stat(all.length,'elementi · '+fmtSize(bytes))+'</'+(preview?'button':'div')+'>':'';
  return '<div class="dash'+(!preview&&filter!=='all'?' picked':'')+'" data-small="'+small.length+'" data-tiles="'+(small.length+Number(showFolder))+'" style="--ph:-'+(performance.now()/1000).toFixed(2)+'s">'+summary+small.map(card).join('')+(showFolder?card('folder'):'')+(preview?'':'<i class="air pileair" aria-hidden="true"></i><div class="lip"><button type="button" aria-label="Schiaccia i riquadri"></button></div>')+'</div>'
}
