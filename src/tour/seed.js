/* ---------- tour: archivio dimostrativo ---------- */
// Si riscrive prima di ogni passo: ognuno parte sempre dalla stessa situazione. Vive solo nel riquadro isolato.
async function tourSeed(){
  if(!window.TOUR)return;
  const DAY=864e5,now=Date.now();
  if(!tourSeed.data){
    const toBlob=(c,q)=>new Promise(r=>c.toBlob(r,'image/jpeg',q));
    // Paesaggi disegnati: nessuna immagine da scaricare.
    const photo=async(sky,sun,hills,k)=>{
      const c=document.createElement('canvas');c.width=900;c.height=1200;const x=c.getContext('2d'),g=x.createLinearGradient(0,0,0,900);
      g.addColorStop(0,sky[0]);g.addColorStop(1,sky[1]);x.fillStyle=g;x.fillRect(0,0,900,1200);
      x.fillStyle=sun;x.beginPath();x.arc(220+k*110,330+k*28,90,0,7);x.fill();
      hills.forEach((col,n)=>{x.fillStyle=col;x.beginPath();x.moveTo(0,1200);for(let i=0;i<=900;i+=20)x.lineTo(i,640+n*150+Math.sin(i/(150+n*45)+k+n*2)*(75-n*14));x.lineTo(900,1200);x.fill()});
      const t=document.createElement('canvas');t.width=270;t.height=360;t.getContext('2d').drawImage(c,0,0,270,360);
      return [await toBlob(c,.85),await toBlob(t,.8)]
    };
    const P=[[['#1f3b73','#f7b267'],'#ffe3a3',['#3d5a80','#2b4162','#16243b']],[['#5ec5e8','#d9f2ff'],'#fff6c9',['#5fa777','#3f8259','#23563b']],[['#3a1c5c','#ff7e6b'],'#ffd0a0',['#5b2a6e','#3f1d52','#251033']],
      [['#87b6d9','#f1e4d2'],'#fffdf2',['#c9a227','#a37f1c','#6b5312']],[['#0b1d3a','#3b6ea5'],'#e8eefc',['#27496d','#1a3350','#0c1b2f']],[['#f3a6b8','#fde7d6'],'#fff',['#a6617d','#7d4562','#532c45']]];
    const pics=await Promise.all(P.map((p,k)=>photo(...p,k))),made=[];
    const text=(id,name,body,days,more={})=>{const b=new Blob([body],{type:'text/plain'});made.push([{id,kind:'text',name,type:'text/plain',size:b.size,text:body,docIndex:'done',addedAt:now-days*DAY,...more},b])};
    const note=(id,body,days,more={})=>made.push([{id,kind:'note',body,addedAt:now-days*DAY,updatedAt:now-days*DAY,...more}]);
    pics.forEach(([b,t],k)=>made.push([{id:'foto'+k,kind:'image',name:'Vacanza '+(k+1)+'.jpg',type:'image/jpeg',size:b.size,text:'',exv:1,ocr:1,addedAt:now-(k+3)*DAY,...(k===1?{fav:now}:{})},b,t]));
    text('luce','Bolletta luce ottobre.txt','Bolletta energia elettrica\nPeriodo: ottobre\nImporto: 64,20 euro',1);
    text('affitto','Contratto affitto.txt','Contratto di locazione\nIl deposito cauzionale è pari a due mensilità.\nDurata: quattro anni più quattro.',2,{folderId:'casa',memo:'Disdetta: sei mesi prima'});
    text('spese','Spese casa.csv','Voce;Mese;Importo\nCondominio;Ottobre;85,00\nLuce;Ottobre;64,20\nInternet;Ottobre;27,90\nSpesa;Ottobre;312,45\n',4,{folderId:'casa'});
    text('gas','Bolletta gas settembre.txt','Bolletta gas\nPeriodo: settembre\nImporto: 38,10 euro',9,{folderId:'casa'});
    text('auto','Assicurazione auto.txt','Polizza RC auto\nScadenza: 14 marzo',12,{folderId:'auto'});
    text('vecchio','Preventivo vecchio.txt','Preventivo non più valido',20,{trashedAt:now-2*DAY});
    text('trasloco','Trasloco 2021.txt','Inventario scatole',40,{archived:true});
    const page='BT /F1 26 Tf 60 740 Td (Garanzia lavatrice) Tj 0 -44 Td /F1 15 Tf (Valida due anni dalla data di acquisto.) Tj 0 -24 Td (Conservare insieme allo scontrino.) Tj ET';
    const objs=['<</Type/Catalog/Pages 2 0 R>>','<</Type/Pages/Kids[3 0 R]/Count 1>>','<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>','<</Length '+page.length+'>>stream\n'+page+'\nendstream','<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
    let pdf='%PDF-1.4\n';const pos=objs.map((o,k)=>{const p=pdf.length;pdf+=(k+1)+' 0 obj'+o+'endobj\n';return p}),end=pdf.length;
    pdf+='xref\n0 6\n0000000000 65535 f \n'+pos.map(p=>String(p).padStart(10,'0')+' 00000 n \n').join('')+'trailer<</Size 6/Root 1 0 R>>\nstartxref\n'+end+'\n%%EOF';
    const pb=new Blob([pdf],{type:'application/pdf'});
    made.push([{id:'garanzia',kind:'pdf',name:'Garanzia lavatrice.pdf',type:'application/pdf',size:pb.size,text:'Garanzia lavatrice valida due anni',pdfIndex:'done',addedAt:now-3*DAY},pb]);
    // Le note autonome non si creano più: ci sono solo se l'utente ne ha ancora.
    if(TOUR.notes)note('spesa','Lista della spesa\n- [x] Latte\n- [ ] Pane\n- [ ] Caffè\n- [ ] Pomodori',0);
    if(TOUR.notes)note('lisbona','Idee per Lisbona #viaggi\nTram 28, Belém, **pastéis de nata**',5);
    tourSeed.data=made;tourSeed.pics=pics
  }
  const rows=tourSeed.data.map(([i,...x])=>[{...i,modAt:1},...x]);
  await tx(['items','blobs','thumbs'],'readwrite',t=>{
    const [a,b,c]=['items','blobs','thumbs'].map(n=>t.objectStore(n));for(const s of [a,b,c])s.clear();
    for(const [i,blob,thumb] of rows){a.put(i);if(blob)b.put(blob,i.id);if(thumb)c.put(thumb,i.id)}
  });
  items.clear();thumbs.clear();
  for(const [i,,thumb] of rows){items.set(i.id,i);if(thumb)thumbs.set(i.id,thumb)}
  localStorage.setItem('archivio.folders',JSON.stringify([{id:'casa',name:'Casa',c:'sky',memo:'Amministratore: chiamare entro il 15',at:1,modAt:1},{id:'auto',name:'Auto',c:'coral',at:1,modAt:1},{id:'bollette',name:'Bollette',c:'yellow',smart:{query:'bolletta'},at:1,modAt:1}]));
  localStorage.setItem('archivio.resume','["affitto","garanzia","foto0"]');localStorage.removeItem('archivio.sort');
  refreshFolders()
}
