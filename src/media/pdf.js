/* ---------- copie PDF locali ---------- */
(()=>{
  const dlg=$('#pdfTools'),form=$('#pdfForm'),fields=$('#pdfFields'),sources=$('#pdfSources');
  const pad=$('#pdfPad'),ctx=pad.getContext('2d'),other=$('#pdfOther'),status=$('#pdfStatus');
  let ink=false,stroke=null,busy=false;
  const syncTools=()=>$('#vTools').hidden=!(vId&&items.get(vId)?.kind==='pdf'&&live(items.get(vId)));
  vw.addEventListener('viewerfile',syncTools);
  function clearInk(){ctx.clearRect(0,0,pad.width,pad.height);ink=false;stroke=null}
  function point(e){
    const r=pad.getBoundingClientRect();
    return [(e.clientX-r.left)*pad.width/r.width,(e.clientY-r.top)*pad.height/r.height]
  }
  pad.onpointerdown=e=>{
    if(!e.isPrimary||busy)return;
    pad.setPointerCapture(e.pointerId);stroke=e.pointerId;
    ctx.lineWidth=5;ctx.lineJoin=ctx.lineCap='round';ctx.beginPath();ctx.moveTo(...point(e))
  };
  pad.onpointermove=e=>{
    if(e.pointerId!==stroke||busy)return;
    ctx.lineTo(...point(e));ctx.stroke();ink=true
  };
  pad.onlostpointercapture=()=>stroke=null;
  $('#pdfClear').onclick=clearInk;
  function addSource(item,first=false){
    const group=document.createElement('section');group.dataset.source=item.id;
    group.innerHTML=(first?'':'<button type="button">Rimuovi</button>')+
      '<b>'+esc(item.name)+'</b><div class="pdfPair"><label>Pagine<input type="text" placeholder="Tutte" autocomplete="off"></label>'+
      '<label>Ruota<select><option value="0">0°</option><option value="90">90°</option><option value="180">180°</option><option value="270">270°</option></select></label></div>';
    if(!first)group.querySelector('button').onclick=()=>group.remove();
    sources.append(group)
  }
  other.onchange=()=>{
    const item=items.get(other.value);
    if(item)addSource(item);
    other.selectedIndex=0
  };
  $('#vTools').onclick=()=>{
    const item=items.get(vId);
    if(item?.kind!=='pdf'||!live(item)||busy)return;
    form.reset();sources.replaceChildren();clearInk();status.textContent='';$('#pdfSign').open=false;
    addSource(item,true);
    other.replaceChildren(new Option('Scegli da Archivio…',''));
    for(const i of liveItems())if(i.kind==='pdf')other.add(new Option(i.name,i.id));
    $('#pdfName').value=item.name.replace(/\.pdf$/i,'').slice(0,108)+' - copia';
    dlg.showModal();dlg.scrollTop=0;$('#pdfCancel').focus({preventScroll:true})
  };
  $('#pdfCancel').onclick=()=>dlg.close();
  dlg.oncancel=e=>{if(busy)e.preventDefault()};
  dlg.onkeydown=e=>e.stopPropagation();
  dlg.onclose=()=>{if(dlg.open)return;clearInk();sources.replaceChildren();other.replaceChildren();form.reset()};
  class PdfError extends Error{}
  function pageIndices(text,count){
    if(!text.trim())return Array.from({length:count},(_,i)=>i);
    const indices=[];
    for(const part of text.split(',')){
      const range=part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
      if(!range)throw new PdfError('Usa numeri e intervalli, ad esempio 3, 1-2.');
      const a=Number(range[1]),b=Number(range[2]||a);
      if(a<1||b<1||a>count||b>count)throw new PdfError('Pagina fuori intervallo. Il documento contiene '+count+' pagine.');
      const step=b<a?-1:1;
      for(let n=a;n!==b+step;n+=step)indices.push(n-1)
    }
    return indices
  }
  async function sign(doc,page,L){
    const box=page.getCropBox(),angle=(page.getRotation().angle%360+360)%360;
    const w=box.width,h=box.height,W=angle%180?h:w,H=angle%180?w:h;
    const width=Math.min(W*.32,H*.6),height=width/3,position=$('#pdfPosition').value;
    const left=position.endsWith('left')?.06*W:.94*W-width,bottom=position.startsWith('top')?.94*H-height:.06*H;
    // Posizione visiva convertita nelle coordinate della pagina prima della rotazione.
    const [x,y]=({0:[left,bottom],90:[w-bottom,left],180:[w-left,h-bottom],270:[bottom,h-left]})[angle];
    const image=await doc.embedPng(pad.toDataURL('image/png'));
    page.drawImage(image,{x:x+box.x,y:y+box.y,width,height,rotate:L.degrees(angle)})
  }
  // I documenti piccoli si aprono interi, per gli altri basta la struttura. Se è danneggiata si ricostruisce dal contenuto.
  async function openSource(L,blob){
    try{
      if(blob.size>PDF_RANGE)return await pdfLazy(L,blob);
      const doc=await L.PDFDocument.load(await blob.arrayBuffer()),count=doc.catalog.Pages().lookup(L.PDFName.of('Count'));
      // pdf-lib scarta senza avvisare le pagine che non riesce a leggere.
      if(!doc.getPageCount()||count instanceof L.PDFNumber&&doc.getPageCount()<count.asNumber())throw Error('pagine');
      return doc
    }
    catch(e){if(e.locked)throw e;return pdfLazy(L,blob,true)}
  }
  function heavy(size,why){
    if(size>PDF_HEAVY&&!confirm(why+' ('+fmtSize(size)+'). L’app potrebbe chiudersi durante la copia; gli originali restano salvati. Continuare?'))throw new PdfError('Copia annullata.')
  }
  // pdf-lib copia tutto ciò che una pagina richiama: collegamenti e moduli porterebbero nella copia, nascoste, anche le pagine escluse.
  function isolate(L,original,ids){
    const {context}=original,key=L.PDFName.of,pages=original.getPages();
    for(const id of new Set(ids)){
      const notes=pages[id].node.lookup(key('Annots'));if(!(notes instanceof L.PDFArray))continue;
      for(let i=0;i<notes.size();i++){
        const seen=new Set();
        for(let field=notes.lookup(i);field instanceof L.PDFDict&&!seen.has(field);field=field.lookup(key('Parent'))){seen.add(field);field.delete(key('Kids'))}
      }
    }
    for(const page of pages)context.assign(page.ref,L.PDFNull)
  }
  async function build(specs,split,name,temp){
    const L=await pdfLib().catch(()=>null);
    if(!L)throw new PdfError('Strumenti PDF non disponibili. Riapri Archivio con la connessione attiva.');
    const signingPage=Number($('#pdfPage').value);
    let doc=await L.PDFDocument.create(),number=0,large=false;
    const copies=[];
    async function saveCopy(){
      const suffix=split?' - '+String(number).padStart(3,'0'):'',part=split?'Pagina '+number+' · ':'';
      const data=large?await temp.save(L,doc,copies.length+1,n=>{status.textContent=part+'Preparazione in corso… '+Math.floor(n*100)+'%'}):new Blob([await doc.save()],{type:'application/pdf'});
      copies.push({name:name+suffix+'.pdf',blob:data})
    }
    for(const source of specs){
      const blob=await get('blobs',source.id);
      if(!blob)throw new PdfError('File non disponibile. Riapri il documento.');
      const original=await openSource(L,blob);
      if(original.lazy)large=true;
      if(original.damage?.partial)copies.damage=original.damage;
      const ids=pageIndices(source.pages,original.getPageCount());
      if(!ids.length)throw new PdfError('Il PDF non contiene pagine.');
      if(split&&number+ids.length>100)throw new PdfError('Per dividere più di 100 pagine, seleziona un intervallo alla volta.');
      // pdf-lib condivide gli stream fra copie della stessa pagina. Isola quella
      // da firmare per evitare che la firma compaia anche sulle altre copie.
      const signedIndex=ink?signingPage-number-1:-1;
      isolate(L,original,ids);
      const pages=split?[]:await doc.copyPages(original,ids.filter((_,index)=>index!==signedIndex));
      let nextPage=0;
      for(const [index,id] of ids.entries()){
        const page=split||index===signedIndex?(await doc.copyPages(original,[id]))[0]:pages[nextPage++];
        page.setRotation(L.degrees((page.getRotation().angle+source.turn)%360));
        doc.addPage(page);number++;
        if(ink&&number===signingPage)await sign(doc,page,L);
        if(split){await saveCopy();doc=await L.PDFDocument.create()}
      }
    }
    if(ink&&(!Number.isInteger(signingPage)||signingPage<1||signingPage>number))throw new PdfError('Controlla il numero della pagina da firmare.');
    if(!split)await saveCopy();
    return copies
  }
  form.onsubmit=async e=>{
    e.preventDefault();if(busy)return;
    const specs=[...sources.children].map(g=>({id:g.dataset.source,pages:g.querySelector('input').value,turn:+g.querySelector('select').value}));
    const name=$('#pdfName').value.trim().replace(/\.pdf$/i,'').trim();
    if(!name){$('#pdfName').focus();return}
    const split=$('#pdfSplit').checked;
    busy=fields.disabled=$('#pdfCancel').disabled=$('#pdfSave').disabled=true;
    status.textContent='Preparazione in corso…';
    let temp;
    try{
      const weight=specs.reduce((n,s)=>n+(items.get(s.id)?.size||0),0);
      const big=specs.some(s=>items.get(s.id)?.size>PDF_RANGE);
      temp=await pdfTemp(big);
      // Senza scrittura su disco la copia si compone in memoria.
      if(big&&!temp.disk)heavy(weight,'Questo browser compone la copia in memoria');
      const copies=await build(specs,split,name,temp);
      status.textContent='Salvataggio in corso…';
      const now=Date.now();
      const records=copies.map((file,i)=>({id:uid(),kind:'pdf',type:'application/pdf',name:file.name,size:file.blob.size,addedAt:now-i,modAt:now,text:'',pdfIndex:'pending'}));
      // Unica transazione anche per la divisione, mai sovrascrivere i documenti originali.
      await tx(['items','blobs'],'readwrite',t=>{
        records.forEach((it,i)=>{t.objectStore('items').add(it);t.objectStore('blobs').add(copies[i].blob,it.id)})
      });
      // Rilegge la fine di ogni copia, senza più il file provvisorio: un documento archiviato male non deve sembrare salvato.
      await temp?.clear();
      for(const it of records){
        const saved=await get('blobs',it.id).catch(()=>null);
        if(saved?.size===it.size&&/%%EOF\s*$/.test(await saved.slice(-32).text().catch(()=>'')))continue;
        await tx(['items','blobs'],'readwrite',t=>{records.forEach(r=>{t.objectStore('items').delete(r.id);t.objectStore('blobs').delete(r.id)})});
        throw new PdfError('Il dispositivo non ha salvato correttamente la copia. Gli originali sono intatti.')
      }
      records.forEach(it=>items.set(it.id,it));
      dlg.close();closeViewer();render();const d=copies.damage;
      toast((records.length===1?'Copia salvata in File':records.length+' copie salvate in File')+(d?' · PDF danneggiato: '+(d.expected>d.pages?'recuperate '+d.pages+' pagine su '+d.expected:'controlla che le pagine ci siano tutte'):''));
      setTimeout(bgPump,1500);setTimeout(tgAuto,4000)
    }catch(error){
      status.textContent=error instanceof PdfError?error.message:error.name==='QuotaExceededError'?'Spazio insufficiente.':'Impossibile creare la copia. Controlla che il PDF sia leggibile e senza password.';
      status.scrollIntoView({block:'center'})
    }finally{
      await temp?.clear();
      busy=fields.disabled=$('#pdfCancel').disabled=$('#pdfSave').disabled=false
    }
  }
})();
$('#vShare').addEventListener('click',async()=>{const it=items.get(vId);if(!it)return;const blob=await get('blobs',it.id).catch(()=>null);if(blob)shareBlob(blob,it.name,it.type);else toast('Impossibile leggere il file')});
$('#vKill').addEventListener('click',()=>$('#vDel').click());
$('#vBack').addEventListener('click',()=>{const id=vId;closeViewer();restoreItems([id])});
$('#vDel').addEventListener('click',async()=>{const id=vId,it=items.get(id);if(it&&it.trashedAt){if(await destroyItems([id]))closeViewer();return}closeViewer();removeItem(id)});
async function shareBlob(blob,name,type){
  if(!blob)return false;const f=new File([blob],name,{type:type||blob.type||'application/octet-stream'});
  if(navigator.canShare&&navigator.canShare({files:[f]})){try{await navigator.share({files:[f]});return true}catch(e){if(e&&e.name!=='AbortError')toast('Condivisione non riuscita');return false}}
  const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);return true;
}
