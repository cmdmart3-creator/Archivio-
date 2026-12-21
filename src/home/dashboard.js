// La Home e la Personalizzazione condividono la stessa struttura dei riquadri.
// I riquadri fuori dallo schermo non animano bagliore né numeri: meno lavoro per GPU e batteria.
const dashIO=typeof IntersectionObserver==='function'?new IntersectionObserver(es=>{for(const e of es)e.target.classList.toggle('offview',!e.isIntersecting)}):null;
function watchDash(){if(!dashIO)return;dashIO.disconnect();$('#list').querySelectorAll('.dash').forEach(d=>dashIO.observe(d))}
function dash(preview=false){
  const all=liveItems().filter(i=>!i.archived&&!i.note),cnt=k=>all.filter(k).length,bytes=all.reduce((t,i)=>t+(i.size||0),0),a=backupAge(),warn=all.length>=5&&(a===null||a>=7);
  const badgeLabel=BK?'Salva il backup':warn?(a===null?'Fai un backup':'Backup '+a+' gg fa'):(a===null?'Nessun backup':a===0?'Backup oggi':a===1?'Backup ieri':'Backup '+a+' gg fa');
  const badge=(!preview&&(BK||warn)?'<button type="button" class="badge warn" data-act="backup">'+badgeLabel+'</button>':'<span class="badge'+(warn||BK?' warn':'')+'">'+badgeLabel+'</span>');
  const counts={media:cnt(isMedia),file:cnt(isFile),note:cnt(i=>i.kind==='note'),folder:fList().length};
  const info={media:['Foto','foto e video','img'],file:['File','documenti','doc'],note:['Note','note','pen'],folder:['Cartelle',counts.folder===1?'cartella':'cartelle','folder']};
  const D=UI.dash,small=D.order.filter(k=>(preview||D[k])&&info[k]),showAll=preview||D.all,showFolder=preview||D.folder;
  if(!showAll&&!small.length&&!showFolder)return '';
  const attrs=(key,f,label)=>preview?' data-sec="'+key+'" aria-pressed="'+(cSel===key)+'" aria-label="Colore: '+esc(label)+'"':' data-f2="'+f+'"';
  const selected=(key,f)=>preview?(cSel===key?' sel':''):(filter===f&&f!=='all'||key==='folder'&&isFView()?' on':'');
  // Indicatori facoltativi: solo dati reali (quota di elementi, spazio rispetto al limite del browser).
  const meter=(v,label)=>'<span class="mrow"><span class="meter" aria-hidden="true" style="--v:'+v.toFixed(1)+'%"><i></i></span><span class="mlab">'+label+'</span></span>';
  const pct=v=>v>0&&v<1?'<1%':Math.round(v)+'%';
  const share=k=>{if(!UI.meters||!all.length||!['media','file','note'].includes(k))return '';const v=100*counts[k]/all.length;return meter(v,pct(v))};
  const space=()=>{if(!UI.meters)return '';const q=dashQuota();if(!q)return '';const v=100*q.usage/q.quota;return meter(v,pct(v)+' del limite')};
  const stat=(n,sub)=>'<span class="dstat"><span class="num">'+pad2(n)+'</span><span class="sub" style="display:block">'+sub+'</span></span>';
  const card=k=>{
    const [label,sub,icon]=info[k],folder=k==='folder',f=folder?'folders':k;
    return '<button type="button" class="dcard d-'+k+(folder?' wide fold':' d-cat')+selected(k,f)+'"'+attrs(k,f,label)+(!preview&&folder?' aria-label="Cartelle"':'')+'><span class="dhead"><span class="dicon">'+ico(icon,22)+'</span><span class="lbl">'+label+'</span></span>'+stat(counts[k],sub)+share(k)+'</button>'
  };
  const summary=showAll?'<'+(preview?'button type="button"':'div role="button" tabindex="0"')+' class="dcard wide d-all'+selected('all','all')+'"'+attrs('all','all',"Tutto l'archivio")+'><span class="top2"><span class="lbl">Tutto l\'archivio</span>'+badge+'</span>'+stat(all.length,'elementi · '+fmtSize(bytes))+space()+'</'+(preview?'button':'div')+'>':'';
  return '<div class="dash'+(!preview&&filter!=='all'?' picked':'')+'" data-small="'+small.length+'" data-tiles="'+(small.length+Number(showFolder))+'" style="--n:'+Math.max(1,small.length)+';--ph:-'+(performance.now()/1000).toFixed(2)+'s">'+summary+small.map(card).join('')+(showFolder?card('folder'):'')+'</div>'
}

// Stima dello spazio per l'indicatore: letta in background, al massimo una volta al minuto.
let DASHQ=null,dashQuotaAt=0;
function dashQuota(){
  if(Date.now()-dashQuotaAt>6e4){
    dashQuotaAt=Date.now();
    archiveStorageEstimate().then(({usage,quota})=>{
      const next=usage!==null&&quota>0?{usage,quota}:null,changed=JSON.stringify(next)!==JSON.stringify(DASHQ);
      DASHQ=next;
      if(!changed||!UI.meters)return;
      if(filter==='all'&&!CAL&&!TRASH&&!ARCH)render();
      if($('#custom').classList.contains('on'))$('#cPrev').innerHTML=cPrev()
    })
  }
  return DASHQ
}
