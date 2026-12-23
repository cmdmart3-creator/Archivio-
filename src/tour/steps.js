/* ---------- tour: i passi ---------- */
// Ogni passo parte dalla Home con i dati dimostrativi, usa l'app come un dito e dice che cosa sta succedendo.
// Nei testi, i nomi dei comandi che cambiano spesso si leggono dall'app (nomi).
if(window.TOUR)(()=>{
  const host=window.TOUR,STOP=Symbol(),MISS=Symbol();let turn=0,aimed=null;
  const names=menu=>[...$(menu).querySelectorAll('button:not([hidden]) span')].map(s=>'«'+(s.firstChild?.textContent||'').trim()+'»');
  const and=l=>l.length<2?l.join(''):l.slice(0,-1).join(', ')+' e '+l.at(-1);
  const seen=el=>{if(!el||el.closest('[hidden]'))return false;const r=el.getBoundingClientRect();return r.width>1&&r.height>1&&(s=>s.visibility!=='hidden'&&s.opacity!=='0')(getComputedStyle(el))};
  const frame=()=>new Promise(r=>setTimeout(r,16));
  function tools(id){
    const check=()=>{if(id!==turn)throw STOP},still=flowStill();
    const nap=async ms=>{await new Promise(r=>setTimeout(r,ms));check()};   // tempi che servono all'app
    const h={nap,wait:ms=>nap(ms/host.speed),
      async el(sel,ms=1800){
        for(const end=performance.now()+ms;;){
          const e=typeof sel==='string'?[...document.querySelectorAll(sel)].find(seen):seen(sel)&&sel;
          if(e)return e;if(performance.now()>end)throw MISS;await nap(40)
        }
      },
      // Porta in vista un elemento lontano, senza spostare ciò che si vede già.
      async near(sel){
        const e=await h.el(sel),r=e.getBoundingClientRect();
        if(r.top<host.sat+60||r.bottom>innerHeight-90){if(getComputedStyle(e).position!=='fixed'&&!e.closest('nav,.top,.dockmenu,.vbot,.vtop'))e.scrollIntoView({block:'center'});await nap(320)}
        return e
      },
      async aim(...sels){const pad=typeof sels.at(-1)==='number'?sels.pop():6;for(const s of sels)await h.near(s);aimed={sels,pad};follow();await h.wait(650)},
      async mid(sel){const r=(await h.el(sel)).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}},
      send(e,type,x,y){e.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,composed:true,pointerId:7,pointerType:'touch',isPrimary:true,button:type==='pointermove'?-1:0,buttons:type==='pointerup'?0:1,clientX:x,clientY:y}))},
      async tap(sel,hold=0){
        const e=await h.near(sel),{x,y}=await h.mid(e);
        host.finger(x,y);await h.wait(450);host.finger(x,y,true);h.send(e,'pointerdown',x,y);
        try{await (hold?nap(hold):h.wait(180))}finally{h.send(e,'pointerup',x,y)}
        host.finger(x,y);e.click();await h.wait(260);host.lift()
      },
      async drag(sel,dx,dy,fx=.5,fy=.5){
        const e=await h.near(sel),r=e.getBoundingClientRect(),x=r.x+r.width*fx,y=r.y+r.height*fy,n=still?4:24;
        host.finger(x,y);await h.wait(400);host.finger(x,y,true);h.send(e,'pointerdown',x,y);await nap(60);
        let k=0;
        try{for(k=1;k<=n;k++){const u=k/n,s=u*u*(3-2*u);host.finger(x+dx*s,y+dy*s,true);h.send(e,'pointermove',x+dx*s,y+dy*s);await frame();check()}await h.wait(160)}
        finally{h.send(e,'pointerup',x+dx,y+dy)}
        await h.wait(200);host.lift()
      },
      async type(sel,text){const e=await h.el(sel);for(let k=1;k<=text.length;k++){e.value=text.slice(0,k);e.dispatchEvent(new Event('input',{bubbles:true}));await h.wait(75)}},
      // Il selettore del telefono è disegnato dal tour; ciò che arriva dopo è la vera aggiunta di file.
      async pick(n,files){
        aimed=null;host.menu(true);await nap(300);const rows=host.menu(true);host.aim(host.menuBox());await h.wait(900);
        host.finger(rows[n].x,rows[n].y);await h.wait(500);host.finger(rows[n].x,rows[n].y,true);rows[n].hit();await h.wait(350);
        host.menu(false);host.lift();host.aim(null);await addFiles(files);check()
      },
      photos:()=>[0,3].map((k,n)=>new File([tourSeed.pics[k][0],new Uint8Array([n+1])],'Tramonto '+(n+1)+'.jpg',{type:'image/jpeg'})),
      go:async v=>{goView(v);await nap(360)}
    };
    return h
  }
  // Il foro segue gli elementi mentre si muovono.
  let loop=0,last='';
  function follow(){
    clearTimeout(loop);if(!aimed)return;
    const rs=aimed.sels.map(s=>typeof s==='string'?[...document.querySelectorAll(s)].find(seen):seen(s)&&s).filter(Boolean).map(e=>e.getBoundingClientRect());
    if(rs.length){const p=aimed.pad,x=Math.min(...rs.map(r=>r.left))-p,y=Math.min(...rs.map(r=>r.top))-p,r={x,y,w:Math.max(...rs.map(r=>r.right))+p-x,h:Math.max(...rs.map(r=>r.bottom))+p-y},key=[r.x,r.y,r.w,r.h].map(Math.round).join();
      if(key!==last){last=key;host.aim(r)}}
    else if(last){last='';host.aim(null)}   // l'elemento non c'è più
    loop=setTimeout(follow,90)
  }
  const until=async(ok,ms=1500)=>{for(const end=performance.now()+ms;!ok()&&performance.now()<end;)await frame()};
  async function reset(){
    aimed=null;last='';clearTimeout(loop);host.lift();host.menu(false);
    await until(()=>!PEND.length&&!NP.length,3000);
    swClose();dockMenuClose();ask.cur?.(false);fDialog.cur?.(null);
    for(const d of document.querySelectorAll('dialog[open]'))d.close();
    hideToast();if(!vw.hidden)closeViewer();if(nSession)await closeNote();
    if(!$('#search').hidden)closeSearch(true);filters={};$('#sq').value='';closeFilters();
    if($('#settings').classList.contains('on'))closeSheet($('#settings'));if(SEL.on)endSel(false);
    await until(()=>vw.hidden&&$('#search').hidden&&$('#note').hidden);
    ARCH=TRASH=false;filter='all';PREVF='all';SORT={};hideToast();
    await tourSeed();render();window.scrollTo(0,0)
  }
  const file='#list .swr[data-sw="luce"]',set=async(h,row)=>{await h.tap('#bSet');await h.nap(350);if(row){await h.tap(row);await h.nap(350)}};
  const NAMES={add:'Aggiungere',home:'Home e aspetto',hand:'Gesti e selezione',folders:'Cartelle',search:'Cerca',files:'Aprire i file',notes:'Note',backup:'Backup',safe:'Cestino e sicurezza'};
  const S=[];const step=(ch,title,text,run)=>S.push({ch,title,text,run}),old=(...a)=>{step(...a);S.at(-1).old=true};   // old: solo per chi ha ancora note autonome

  step('add','Un tocco su +: foto e file','Tocca + una volta per aggiungere foto, video o qualsiasi file. Il telefono chiede da dove: la libreria, la fotocamera o File. Puoi sceglierne più di uno insieme.',async h=>{
    await h.aim('#bAdd');await h.tap('#bAdd');await h.pick(0,h.photos());await h.aim('#toast')});
  step('add','Metti subito in cartella','Appena finito, l’avviso propone «Metti in cartella». Tocca una cartella e ci va tutto. Se vuoi dividerli, tocca prima solo alcuni file: gli altri aspettano la cartella successiva.',async h=>{
    await addFiles(h.photos());await h.aim('#toast');await h.tap('#tu');await h.aim('#sortDlg',0);await h.wait(700);await h.tap('#sortFiles [data-pick]');await h.wait(500);await h.tap('#sortFolders [data-into="casa"]')});
  step('add','La cartella suggerita','Se l’app riconosce di che cosa si tratta, accanto a ogni file propone una cartella e spiega perché. Toccala per cambiarla. Con + la cartella è nuova. Niente si sposta finché non confermi, e poi puoi ancora annullare.',async h=>{
    await addFiles([['Bolletta gas ottobre.txt','Bolletta gas\nPeriodo: ottobre\nImporto: 41,30 euro'],['Garanzia forno.txt','Certificato di garanzia\nValida due anni']].map(([n,t])=>new File([t],n,{type:'text/plain'})));
    await h.tap('#tu');await h.aim('#sortDlg',0);await h.wait(1200);await h.aim('#sortTips [data-tip]');await h.wait(1200);await h.tap('#sortGo');await h.aim('#toast')});
  step('add','Tieni premuto +: crea',()=>'È un gesto diverso dal tocco. Tenendo premuto + non scegli file: trovi '+and(names('#addMenu'))+', da quasi ogni schermata. Per foto e file basta sempre il tocco.',async h=>{
    await h.aim('#bAdd');await h.tap('#bAdd',650);await h.aim('#bAdd','#addMenu')});
  step('add','Il + segue la schermata','Dentro '+SEC.media+' il tocco propone solo foto e video. In Cartelle crea una cartella. Dentro una cartella, ciò che aggiungi finisce lì.',async h=>{
    for(const v of ['media','folders','f:casa']){await h.go(v);await h.aim('#bAdd','.top');await h.wait(800)}});
  step('add','File già presenti','Se aggiungi un file identico a uno che hai già, l’app se ne accorge anche se ha un altro nome. Puoi saltarlo o tenerne una copia.',async h=>{
    const row=tourSeed.data.find(([i])=>i.id==='luce');addFiles([new File([row[1]],'Copia bolletta.txt',{type:'text/plain'})]).catch(()=>{});await h.aim('#duplicatePrompt',0);await h.wait(900);await h.tap('#duplicatePrompt [value="skip"]')});

  step('home','I numeri aprono le sezioni','Ogni numero è una sezione: toccalo per vedere solo quel tipo di contenuto. La freccia in alto a sinistra riporta alla Home.',async h=>{
    await h.aim('#list>.dash');await h.tap('#list .d-media');await h.nap(350);await h.aim('.top','#list .media');await h.wait(900);await h.tap('#bHome')});
  step('home','Tira giù per i dettagli','Trascina i numeri verso il basso, o tocca la maniglia: compaiono lo spazio occupato e Tutto l’archivio. Scorrendo la pagina si richiudono.',async h=>{
    await h.aim('#list>.dash','#list>.dash .lip');await h.drag('#list .d-file',0,190);await h.nap(450);await h.aim('#list .d-all','#list>.dash .lip')});
  step('home','Riprendi e recenti','Sotto i numeri trovi gli ultimi file aperti e ciò che hai aggiunto da poco.',async h=>{await h.aim('#list .hsec');await h.wait(900);const more=[...document.querySelectorAll('#list .hsec')].at(-1);await h.aim(more)});
  step('home','Scegli che cosa vedere','In Impostazioni → Home accendi o spegni le sezioni e decidi quanti elementi mostrare. «Riordina» fa comparire le maniglie per spostarle. «Da smistare» raccoglie ciò che non è ancora in una cartella.',async h=>{
    await h.aim('#bSet');await set(h,'#bHomeSet');await h.aim('#custom',0);await h.wait(600);await h.tap('#home-loose');await h.wait(500);await h.tap('#cOrder')});
  step('home','Cambia l’aspetto','In Aspetto scegli i colori dello sfondo, lo stile dei numeri e quante foto stanno in una riga. La dimensione del testo è in Info e accessibilità.',async h=>{
    await set(h,'#bCustom');await h.aim('#custom',0);await h.wait(500);await h.tap('[data-custom-tab="numbers"]');await h.wait(600);await h.tap('.seg[data-k="num"] [data-v="round"]');await h.wait(700);await h.tap('.seg[data-k="num"] [data-v="outfit"]')});

  step('hand','Swipe: elimina o archivia','Scorri una riga verso sinistra per Elimina, verso destra per Archivia. Il pulsante aspetta il tuo tocco. Solo se continui verso destra fino in fondo, archivia subito.',async h=>{
    await h.go('file');await h.aim(file,2);await h.drag(file+' .row',-125,0,.8);await h.wait(1100);swClose();await h.nap(400);await h.drag(file+' .row',125,0,.2);await h.wait(1100);swClose()});
  step('hand','Tieni premuto: selezione','Tieni premuto un elemento per selezionarlo, poi tocca gli altri. «Tutti» li prende insieme.',async h=>{
    await h.go('file');await h.aim(file,2);await h.tap(file+' .row',650);await h.nap(250);await h.tap('#list .swr[data-sw="garanzia"] .row');await h.aim('#selbar')});
  step('hand','Che cosa fare con la selezione',()=>'Nella barra ci sono Condividi ed Elimina. Il menu … contiene '+and(names('#sMenu'))+'.',async h=>{
    await h.go('file');await h.tap(file+' .row',650);await h.nap(250);await h.tap('#sMore');await h.aim('#sMenu','#selbar')});
  step('hand','Preferiti','Tocca la stella in un file aperto per segnarlo. Lo ritrovi nel riquadro Preferiti della Home, insieme agli altri.',async h=>{
    await h.go('file');await h.tap(file+' .row');await h.nap(500);await h.aim('#vFav');await h.tap('#vFav');await h.wait(500);await h.tap('#vClose');await h.nap(500);await h.go('all');await h.aim('#list .d-fav');await h.tap('#list .d-fav');await h.nap(350);await h.aim('.top','#list .group')});
  step('hand','Cambia l’ordine','In cima agli elenchi scegli come ordinare. Un secondo tocco sulla stessa voce inverte l’ordine: la freccia indica il verso.',async h=>{
    await h.go('file');await h.aim('#list .sortbar');await h.tap('#list [data-sort="name"]');await h.wait(900);await h.tap('#list [data-sort="name"]')});

  step('folders','Dentro una cartella','Ogni elemento sta in una sola cartella. La nota in cima serve per ciò che vale per tutto il contenuto: toccala per scriverla. La matita cambia nome e colore.',async h=>{
    await h.tap('#list .d-folder');await h.nap(350);await h.aim('.folcard[data-fopen="casa"]');await h.tap('.folcard[data-fopen="casa"]');await h.nap(350);await h.aim('#list .fmemo');await h.wait(900);await h.aim('#list [data-fedit]')});
  step('folders','Sposta in una cartella','Seleziona gli elementi, apri il menu … e scegli «Sposta in cartella». Da un file aperto trovi la stessa voce nel suo menu.',async h=>{
    await h.go('file');await h.tap(file+' .row',650);await h.nap(250);await h.tap('#sMore');await h.aim('#sFold');await h.tap('#sFold');await h.nap(250);await h.aim('#fdlg .dlg-c');await h.wait(500);await h.tap('#fMove [data-fid="casa"]')});
  step('folders','Crea una cartella','Da Cartelle tocca +. Scrivi il nome e scegli il colore. «Classica» è la cartella normale, che riempi tu.',async h=>{
    await h.go('folders');await h.tap('#bAdd');await h.nap(300);await h.aim('#fdlg .dlg-c',4);await h.type('#fIn','Viaggi');await h.wait(500);await h.tap('#fOk');await h.nap(300);await h.aim('#list .folgrid')});
  step('folders','Cartelle Smart: si riempiono da sole','Scegli «Smart» e dai una regola: parole, tipo, date, dimensione o preferiti. Qui la regola è «bolletta». Gli originali restano dove sono: la cartella Smart li raccoglie soltanto.',async h=>{
    await h.go('folders');await h.tap('#bAdd');await h.nap(300);await h.aim('#fdlg .dlg-c',4);await h.tap('#folderKind [data-kind="smart"]');await h.type('#smartQuery','bolletta');await h.wait(700);await h.tap('#fNo');await h.nap(350);await h.tap('.folcard[data-fopen="bollette"]');await h.nap(350);await h.aim('#list .group')});
  step('folders','Archiviati','Archivia ciò che vuoi tenere ma non vedere ogni giorno. Lo ritrovi in fondo a Cartelle, e la ricerca lo trova comunque.',async h=>{
    await h.go('folders');await h.aim('#list .archlink');await h.tap('#list .archlink');await h.nap(350);await h.aim('.top','#list .group')});

  step('search','Cerca, anche con un refuso','Tocca Cerca e scrivi. Se sbagli una lettera, l’app prova a correggere la parola e te lo dice.',async h=>{
    await h.aim('#bSearch');await h.tap('#bSearch');await h.nap(300);await h.aim('#search .sf','#sres');await h.type('#sq','boletta')});
  step('search','Trova anche le parole dentro','La ricerca legge il testo di documenti e PDF, le note e le scritte nelle foto. Sotto al nome vedi il punto in cui compare la parola.',async h=>{
    await h.tap('#bSearch');await h.nap(300);await h.type('#sq','deposito');await h.wait(500);await h.aim('#sres .row')});
  step('search','Filtri','I filtri rapidi si accendono con un tocco e si spengono con un altro. «Filtri» aggiunge cartella, posizione, periodo e dimensione. Le scelte valgono subito.',async h=>{
    await h.tap('#bSearch');await h.nap(300);await h.aim('#searchTools');await h.tap('#quickFilters [data-kind="pdf"]');await h.wait(800);await h.tap('#toggleFilters');await h.aim('#search .ss',0)});
  step('search','Documenti riconosciuti','In Impostazioni → Archivio l’app raggruppa bollette, contratti, garanzie e altri documenti in base alle parole che contengono. È un aiuto: può sbagliare.',async h=>{
    await set(h,'#bArchiveSet');await h.aim('#openRecognition');await h.tap('#openRecognition');await h.nap(250);await h.aim('#recognitionDlg',0)});

  step('files','Sfoglia e ingrandisci','Tocca una foto per aprirla. Scorri di lato per la successiva, tocca due volte o pizzica per ingrandire, trascina giù per chiudere.',async h=>{
    await h.go('media');await h.tap('#list .tile[data-id="foto0"]');await h.nap(650);await h.drag('#vBody',-230,0,.8);await h.nap(600);await h.tap('#vBody');await h.nap(60);const m=await h.mid('#vBody');
    for(const k of [1,2]){const b=$('#vBody');host.finger(m.x,m.y,true);h.send(b,'pointerdown',m.x,m.y);h.send(b,'pointerup',m.x,m.y);await h.nap(110);host.finger(m.x,m.y);await h.nap(60)}host.lift();await h.wait(900)});
  step('files','Rinomina','Tocca il nome in alto e scrivi quello nuovo. L’estensione del file resta com’è.',async h=>{
    await h.go('file');await h.tap(file+' .row');await h.nap(500);await h.aim('#vTitle');await h.tap('#vTitle');await h.nap(200);await h.aim('.vtop')});
  step('files','Il menu … e i PDF','«Collegamenti» unisce il file ad altri elementi. Sui PDF, «Crea copia PDF» sceglie, ruota e unisce pagine o aggiunge una firma disegnata: l’originale non cambia.',async h=>{
    await h.go('file');await h.tap('#list .swr[data-sw="garanzia"] .row');await h.nap(700);await h.tap('#vMore');await h.nap(200);await h.aim('#vMenu');await h.wait(1300);await h.tap('#vTools');await h.nap(250);await h.aim('#pdfTools',0)});
  step('files','Tabelle e documenti','I fogli di calcolo si aprono come tabelle. Si leggono anche Word, PowerPoint, email, foto RAW, disegni CAD e modelli 3D. I formati meno comuni scaricano il loro lettore la prima volta.',async h=>{
    await h.go('file');await h.tap('#list .swr[data-sw="spese"] .row');await h.nap(600);await h.aim('#vBody table')});

  step('notes','Una nota su qualsiasi file','La matita aggiunge una nota al file: si legge aprendolo, negli elenchi sotto al nome, e si trova con la ricerca. Chiudendo si salva da sola.',async h=>{
    await h.go('media');await h.tap('#list .tile[data-id="foto0"]');await h.nap(650);await h.aim('#vNote');await h.tap('#vNote');await h.nap(250);await h.aim('#memoDlg',0);await h.type('#memoText','La spiaggia del primo giorno');await h.wait(500);await h.tap('#memoDone');await h.nap(350);await h.aim('#vMemo','.vbot')});
  step('notes','Una nota sulla cartella','Tocca il riquadro in cima alla cartella per scrivere ciò che vale per tutto il contenuto. Con # davanti a una parola la ritrovi più in fretta.',async h=>{
    await h.go('f:auto');await h.aim('#list .fmemo');await h.tap('#list .fmemo');await h.nap(250);await h.aim('#memoDlg',0);await h.type('#memoText','Tagliando a maggio #officina');await h.wait(500);await h.tap('#memoDone');await h.nap(350);await h.aim('#list .fmemo')});
  old('notes','Liste da spuntare','Le note autonome già salvate stanno in Tutto l’archivio. In una nota aperta tocca una casella per spuntarla, senza entrare in modifica.',async h=>{
    await h.go('every');await h.tap('#list [data-note="spesa"]');await h.nap(400);await h.aim('#nview');await h.tap('#nview [data-task]:not(:checked)')});
  old('notes','Strumenti di scrittura',()=>'Si accendono in Impostazioni → Strumenti e aggiungono questa barra: '+[...document.querySelectorAll('#noteTools [data-action]:not([data-action="history"])')].map(b=>b.textContent.replace('☑','').trim().toLowerCase()).join(', ')+'. «Cronologia» riporta a una versione precedente.',async h=>{
    await h.go('every');await h.tap('#list [data-note="lisbona"]');await h.nap(400);await h.tap('#note [data-nb="nEdit"]');await h.nap(300);await h.aim('#noteTools')});
  old('notes','Allega foto, file o la posizione','Con la graffetta aggiungi allegati alla nota. Gli allegati restano insieme a lei, anche nel cestino.',async h=>{
    await h.go('every');await h.tap('#list [data-note="lisbona"]');await h.nap(400);await h.tap('#note [data-nb="nEdit"]');await h.nap(300);await h.aim('#nAtt');await h.tap('#nAtt');await h.nap(250);await h.aim('#noteAttMenu',0)});

  step('backup','Perché serve un backup','I dati stanno solo sul telefono: se lo perdi o cancelli i dati del sito, senza una copia perdi tutto. Un puntino sull’ingranaggio avvisa quando serve.',async h=>{
    await h.aim('#bSet');await h.wait(700);await set(h);await h.aim('#bkState')});
  step('backup','Crea e salva la copia','«Crea backup» prepara un file ZIP. Salvalo fuori dall’app, per esempio su iCloud Drive. Lo ZIP non è cifrato. Il cestino e la Cassaforte restano fuori.',async h=>{await set(h,'#wBackup');await h.aim('#bExport')});
  step('backup','Rimetti i dati da una copia','«Importa backup» legge lo ZIP e rimette foto, file, note e cartelle. Prova il ripristino prima di buttare le copie vecchie.',async h=>{await set(h,'#wBackup');await h.aim('#bImport')});
  step('backup','Copie automatiche su Telegram','Una volta collegato un bot, l’app invia da sola copie cifrate mentre è aperta. I tre passi sono scritti qui. Conserva la password: senza, le copie non si aprono.',async h=>{await set(h,'#wBackup');await h.aim('#bTg');await h.tap('#bTg');await h.nap(200);await h.aim('#tgP .tgSteps')});

  step('safe','Hai eliminato per sbaglio?','Dopo ogni eliminazione compare «Annulla» per qualche secondo.',async h=>{
    await h.go('file');await h.drag(file+' .row',-125,0,.8);await h.nap(450);await h.tap(file+' .act.r');await h.nap(550);await h.aim('#toast');await h.wait(700);await h.tap('#tu')});
  step('safe','Il cestino',()=>'Gli elementi eliminati restano '+TRASH_DAYS+' giorni, poi spariscono. Il cestino è in Impostazioni → Archivio e in cima ad Archiviati. Apri un elemento, o scorri la riga verso destra, per ripristinarlo.',async h=>{
    await set(h,'#bArchiveSet');await h.aim('#bTrash');await h.tap('#bTrash');await h.nap(500);await h.aim('#list .swr');await h.drag('#list .swr .row',125,0,.2);await h.wait(900)});
  step('safe','Spazio e controlli','Mostra che cosa occupa spazio e i file più grandi, trova i duplicati e controlla che file e backup ZIP siano leggibili. Non elimina niente da solo.',async h=>{
    await set(h,'#bArchiveSet');await h.aim('#openHealth');await h.tap('#openHealth');await h.nap(350);await h.aim('#healthDialog',0)});
  step('safe','Cassaforte privata','Note e file cifrati con una password, separati dal resto. Si accende in Strumenti e si apre da qui. Si blocca dopo 2 minuti o quando esci. La password non si può recuperare e i backup normali non la includono: esporta la sua copia.',async h=>{
    await set(h,'#bArchiveSet');await h.aim('#openVault');await h.tap('#openVault');await h.nap(500);await h.aim('#vaultDlg',0)});

  async function play(n,card){
    const id=++turn,s=S[n];
    // Un passo interrotto lascia finire ciò che ha avviato, poi si riparte puliti.
    play.last=(play.last||Promise.resolve()).catch(()=>{}).then(async()=>{
      if(id!==turn)return 'stop';
      try{await reset()}catch(e){console.error(e)}
      if(id!==turn)return 'stop';
      card(typeof s.text==='function'?s.text():s.text);
      try{const h=tools(id);await h.wait(350);await s.run(h);return 'ok'}
      catch(e){if(e===STOP)return 'stop';if(e!==MISS)console.error(e);return id===turn?'miss':'stop'}
      finally{host.lift()}
    });
    return play.last
  }
  until(()=>BOOTED,15000).then(()=>BOOTED?host.ready({steps:S.map(s=>({ch:s.ch,old:s.old,name:NAMES[s.ch],title:s.title})),play,stop:()=>{turn++;aimed=null;clearTimeout(loop)}}):host.fail())
})();
