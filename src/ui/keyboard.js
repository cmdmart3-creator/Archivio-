// Chiudi un solo livello, nello stesso ordine del gesto Indietro.
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||e.defaultPrevented||document.querySelector('dialog[open]')||!$('#dlg').hidden)return;
  if(!$('#rdlg').hidden)return closeRem();
  if(!$('#pdlg').hidden)return $('#pNo').click();
  if(!$('#fdlg').hidden)return $('#fNo').click();
  if(dockMenuClose())return;
  if(!vw.hidden)return closeViewer();
  if(!$('#note').hidden)return closeNote();
  if(!$('#search').hidden)return $('#filterForm').hidden?closeSearch():closeFilters();
  {const sp=document.querySelector('.subp.on');if(sp)return closeSub(sp)}
  if($('#custom').classList.contains('on'))return closeCustom();
  if($('#settings').classList.contains('on'))return closeSheet($('#settings'));
  if(SEL.on)endSel()
});
