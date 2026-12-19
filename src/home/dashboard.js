function dash(){
  const all=liveItems().filter(i=>!i.archived&&!i.note),cnt=k=>all.filter(k).length,bytes=all.reduce((t,i)=>t+(i.size||0),0),a=backupAge(),warn=all.length>=5&&(a===null||a>=7);
  const badge=BK?'<button class="badge warn" data-act="backup">Salva il backup</button>':warn?'<button class="badge warn" data-act="backup">'+(a===null?'Fai un backup':'Backup '+a+' gg fa')+'</button>':'<span class="badge">'+(a===null?'Nessun backup':a===0?'Backup oggi':a===1?'Backup ieri':'Backup '+a+' gg fa')+'</span>';
  const c=(f,cls,lbl,n,sub)=>'<button class="dcard '+cls+(filter===f&&f!=='all'?' on':'')+'" data-f2="'+f+'"><span class="lbl">'+lbl+'</span><span><span class="num">'+pad2(n)+'</span><span class="sub" style="display:block">'+sub+'</span></span></button>';
  const D=UI.dash,cards={media:()=>c('media','d-media','Foto',cnt(isMedia),'foto e video'),file:()=>c('file','d-file','File',cnt(isFile),'documenti'),note:()=>c('note','d-note','Note',cnt(i=>i.kind==='note'),'note')};
  const small=D.order.filter(k=>D[k]&&cards[k]);const nf=fList().length,fcard=!D.folder?'':'<button type="button" class="dcard wide fold d-folder'+(isFView()?' on':'')+'" data-f2="folders" aria-label="Cartelle">'+ico('folder',22)+'<span class="lbl">Cartelle</span><span><span class="num">'+pad2(nf)+'</span><span class="sub">'+(nf===1?'cartella':'cartelle')+'</span></span></button>';
  if(!D.all&&!small.length&&!D.folder)return '';
  return '<div class="dash'+(filter!=='all'?' picked':'')+'" style="--n:'+Math.max(1,small.length)+';--ph:-'+(performance.now()/1000).toFixed(2)+'s">'
   +(!D.all?'':'<div class="dcard wide d-all" data-f2="all" role="button" tabindex="0"><div class="top2"><span class="lbl">Tutto l\'archivio</span>'+badge+'</div><span><span class="num">'+pad2(all.length)+'</span><span class="sub" style="display:block">elementi · '+fmtSize(bytes)+'</span></span></div>')
   +small.map(k=>cards[k]()).join('')+fcard+'</div>';
}
