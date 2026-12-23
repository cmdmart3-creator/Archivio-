/* ---------- tour: i passi ---------- */
// Ogni passo parte dalla Home con i dati dimostrativi, usa l'app come un dito e dice che cosa sta succedendo.
// Nei testi, i nomi dei comandi che cambiano spesso si leggono dall'app (nomi).
if(window.TOUR)(()=>{
  const host=window.TOUR,STOP=Symbol(),MISS=Symbol();let turn=0,aimed=null;
  const names=menu=>[...$(menu).querySelectorAll('button:not([hidden]) span')].map(s=>'«'+(s.firstChild?.textContent||'').trim()+'»');
  const and=l=>l.length<2?l.join(''):l.slice(0,-1).join(', ')+' e '+l.at(-1);
  const seen=el=>{if(!el||el.closest('[hidden]'))return false;const r=el.getBoundingClientRect();return r.width>1&&r.height>1&&(s=>s.visibility!=='hidden'&&s.opacity!=='0')(getComputedStyle(el))};
  const frame=()=>new Promise(r=>setTimeout(r,16));
  // quick: si arriva in fretta a un punto già visto, senza dito né attese. hurry: l'utente ha già letto.
  // after: dopo il gesto si guarda altrove (un elenco di selettori) o tutta l'app (null).
  const run={quick:false,hurry:false,go:null,after:undefined};
  function tools(id){
    const check=()=>{if(id!==turn)throw STOP},still=flowStill();
    const nap=async ms=>{await new Promise(r=>setTimeout(r,ms));check()};   // tempi che servono all'app
    const h={nap,check,
      // Tempi per chi guarda.
      async wait(ms,reading){for(const end=performance.now()+ms/host.speed;performance.now()<end&&!run.quick&&!(reading&&run.hurry);)await nap(Math.min(40,ms/host.speed));check()},
      async el(sel,ms=1800){
        for(const end=performance.now()+ms;;){
          const e=typeof sel==='string'?[...document.querySelectorAll(sel)].find(seen):seen(sel)&&sel;
          if(e)return e;if(performance.now()>end)throw MISS;await nap(40)
        }
      },
      // Porta in vista un elemento lontano, senza spostare ciò che si vede già.
      async near(sel){
        const e=await h.el(sel),r=e.getBoundingClientRect(),slow=!run.quick&&!still,tall=r.height>innerHeight*.45;
        if(r.top<host.sat+60||r.bottom>innerHeight-90||!tall&&host.hides({y:r.y,h:r.height})){if(getComputedStyle(e).position!=='fixed'&&!e.closest('nav,.top,.dockmenu,.vbot,.vtop')){
          // Una sezione lunga si guarda dall'inizio, sotto la testata.
          if(tall)e.style.scrollMarginTop=host.sat+84+'px';
          e.scrollIntoView({block:tall?'start':'center',behavior:slow?'smooth':'auto'});await nap(slow?750:200);e.style.scrollMarginTop=''}}
        return e
      },
      async aim(...sels){const pad=typeof sels.at(-1)==='number'?sels.pop():6;for(const s of sels)await h.near(s);
        // Il riquadro compare quando ciò che indica si è fermato.
        const spot=()=>box(sels).map(r=>[r.left,r.top,r.width,r.height].map(Math.round)).join();
        for(let was='',now=spot(),k=0;was!==now&&k<8;k++){was=now;await nap(60);now=spot()}
        if(aimed?.sels.join()!==sels.join())last='';
        aimed={sels,pad};follow();await h.wait(600)},
      async mid(sel){const r=(await h.el(sel)).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}},
      // Il dito arriva piano, dice che cosa sta per fare e poi lo fa.
      async reach(x,y,label){if(run.quick)return;host.finger(x,y,false,label);await h.wait(1350)},
      press(x,y){if(!run.quick)host.finger(x,y,true)},
      // Dopo il gesto ciò che si è toccato di solito sparisce: il suo riquadro non deve restare lì.
      leave(){if(run.quick||run.after===undefined)return;aimed=null;last='';run.after?host.veil():host.aim(null)},
      send(e,type,x,y){e.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,composed:true,pointerId:7,pointerType:'touch',isPrimary:true,button:type==='pointermove'?-1:0,buttons:type==='pointerup'?0:1,clientX:x,clientY:y}))},
      async tap(sel,hold=0){
        const e=await h.near(sel),{x,y}=await h.mid(e);
        // Un tocco resta breve: oltre 380 ms per l'app è una pressione lunga.
        await h.reach(x,y,hold?'Tieni premuto':'Tocca');h.press(x,y);h.send(e,'pointerdown',x,y);
        try{await (hold?nap(run.quick?hold:Math.max(hold,1300/host.speed)):h.wait(200))}finally{h.send(e,'pointerup',x,y)}
        if(!run.quick)host.finger(x,y);e.click();h.leave();await h.wait(350);host.lift()
      },
      hold:sel=>h.tap(sel,650),
      async drag(sel,dx,dy,fx=.5,fy=.5){
        const e=await h.near(sel),r=e.getBoundingClientRect(),x=r.x+r.width*fx,y=r.y+r.height*fy;
        await h.reach(x,y,dy>0?'Trascina verso il basso':dx>0?'Scorri verso destra':'Scorri verso sinistra');h.press(x,y);await h.wait(250);
        // Il movimento parte subito: fermandosi, per l'app sarebbe una pressione lunga.
        h.send(e,'pointerdown',x,y);await nap(30);
        const ms=run.quick||still?120:Math.max(250,1300/host.speed),from=performance.now();
        try{for(let k=0;k<1;){k=Math.min(1,(performance.now()-from)/ms);const s=1-(1-k)**2;h.press(x+dx*s,y+dy*s);h.send(e,'pointermove',x+dx*s,y+dy*s);await frame();check()}await h.wait(450)}
        finally{h.send(e,'pointerup',x+dx,y+dy)}
        await h.wait(300);host.lift()
      },
      async twice(sel){
        const {x,y}=await h.mid(sel),b=await h.el(sel);await h.reach(x,y,'Tocca due volte');
        for(let k=0;k<2;k++){h.press(x,y);h.send(b,'pointerdown',x,y);h.send(b,'pointerup',x,y);await nap(110);if(!run.quick)host.finger(x,y);await nap(60)}
        await h.wait(500);host.lift();await nap(350)
      },
      async type(sel,text){const e=await h.el(sel);for(let k=run.quick?text.length:1;k<=text.length;k=run.quick&&k<text.length?text.length:k+1){e.value=text.slice(0,k);e.dispatchEvent(new Event('input',{bubbles:true}));await h.wait(140)}await h.wait(400)},
      // Il selettore del telefono è disegnato dal tour; ciò che arriva dopo è la vera aggiunta di file.
      async menu(){aimed=null;host.menu(true);await nap(320);host.aim(host.menuBox(),true);await h.wait(500)},
      async pick(n,files){
        const row=host.menu(true)[n];await h.reach(row.x,row.y,'Tocca');h.press(row.x,row.y);row.hit();await h.wait(500);
        host.menu(false);host.lift();host.veil();await nap(380);await addFiles(files);check()
      },
      photos:()=>[0,3].map((k,n)=>new File([tourSeed.pics[k][0],new Uint8Array([n+1])],'Tramonto '+(n+1)+'.jpg',{type:'image/jpeg'})),
      go:async v=>{goView(v);await nap(360)},
      // Apre senza mostrarlo ciò che serve prima del passo.
      set:async row=>{await h.tap('#bSet');await nap(400);if(row){await h.tap(row);await nap(400)}},
      open:async sel=>{await h.tap(sel);await nap(700)}
    };
    return h
  }
  const box=sels=>sels.map(s=>typeof s==='string'?[...document.querySelectorAll(s)].find(seen):seen(s)&&s).filter(Boolean).map(e=>e.getBoundingClientRect());
  // Il riquadro segue gli elementi mentre si muovono.
  let loop=0,last='';
  function follow(){
    clearTimeout(loop);if(!aimed)return;
    const rs=box(aimed.sels);
    if(rs.length){const p=aimed.pad,x=Math.min(...rs.map(r=>r.left))-p,y=Math.min(...rs.map(r=>r.top))-p,r={x,y,w:Math.max(...rs.map(r=>r.right))+p-x,h:Math.max(...rs.map(r=>r.bottom))+p-y},key=[r.x,r.y,r.w,r.h].map(Math.round).join();
      if(key!==last){const fresh=!last;last=key;host.aim(r,fresh)}}
    else if(last){last='';host.veil()}   // l'elemento non c'è più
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
  const file='#list .swr[data-sw="luce"]';
  const NAMES={start:'L’essenziale',add:'Aggiungere',home:'Home e aspetto',hand:'Gesti e selezione',folders:'Cartelle',search:'Cerca',files:'Aprire i file',notes:'Note',backup:'Backup',safe:'Cestino e sicurezza'};
  /* step(capitolo, titolo, preparazione nascosta, ...momenti)
     Un momento è una frase breve e al massimo un'azione: [testo, dove guardare, azione, dove guardare dopo, posto della scheda da qui in poi].
     «Dove guardare» è un elenco di selettori, null per nessuno, una funzione, o niente per lasciare com'è.
     La scheda sta sopra la barra in basso. up(...) la mette in alto, se qualcosa si apre dal basso; low(...) in fondo, se si guarda un pannello alto.
     Testi: al massimo due righe (88 caratteri); tra «» ciò che si legge su un pulsante da toccare; i luoghi (Home, Cartelle, Impostazioni) senza. */
  const S=[];const step=(ch,title,pre,...beats)=>S.push({ch,title,pre,beats}),up=(...a)=>{step(...a);S.at(-1).side='up'},low=(...a)=>{step(...a);S.at(-1).side='low'},
    old=(...a)=>{step(...a);S.at(-1).old=true};   // old: solo per chi ha ancora note autonome

  // Il tour principale: solo ciò che serve per orientarsi da soli. Il resto è nei capitoli e nella guida. Tienilo entro 12 momenti.
  step('start','La Home',null,
    ['Questa è la Home. Tocca un numero per vedere solo quel tipo di elementi.',['#list>.dash'],async h=>{await h.tap('#list .d-media');await h.nap(400)},['#list .media']],
    ['La freccia in alto a sinistra riporta alla Home.',['#bHome'],h=>h.tap('#bHome'),['#list>.dash']]);
  up('start','Aggiungere',null,
    ['Tocca + per aggiungere foto e file.',['#bAdd'],async h=>{await h.tap('#bAdd');await h.menu()}],
    ['Scegli da dove prenderli. Poi, se vuoi, tocca «Metti in cartella».',undefined,h=>h.pick(0,h.photos()),['#toast']],
    [()=>'Tieni premuto + per trovare '+and(names('#addMenu'))+'.',async h=>{hideToast();await h.aim('#bAdd')},h=>h.hold('#bAdd'),['#addMenu']]);
  step('start','Gli elenchi',h=>h.go('file'),
    ['Scorri una riga verso sinistra per eliminare il file.',[file,2],h=>h.drag(file+' .row',-125,0,.8)],
    ['Scorrila verso destra per archiviarlo: resta, ma fuori dagli elenchi.',async h=>{swClose();await h.nap(400);await h.aim(file,2)},h=>h.drag(file+' .row',125,0,.2)],
    ['Tieni premuta una riga per scegliere più file insieme.',async h=>{swClose();await h.nap(400);await h.aim(file,2)},async h=>{await h.hold(file+' .row');await h.nap(250)},['#selbar']]);
  step('start','Un file aperto',h=>h.go('media'),
    ['Tocca un file per aprirlo. In basso trovi nota, preferiti, condividi e altro.',['#list .tile[data-id="foto0"]'],h=>h.open('#list .tile[data-id="foto0"]'),['.vbot']]);
  step('start','Cerca',null,
    ['Tocca «Cerca»: trova i nomi e anche le parole dentro documenti e foto.',['#bSearch'],async h=>{await h.tap('#bSearch');await h.nap(350);await h.aim('#search .sf');await h.type('#sq','deposito')},['#sres .row']]);
  step('start','Backup',null,
    ['I file sono solo su questo telefono. Dall’ingranaggio puoi crearne un backup.',['#bSet'],h=>h.set(),['#bkState']],
    ['Il resto è spiegato in «Come funziona», in fondo alle Impostazioni.',['#bGuide']]);

  up('add','Un tocco su +',null,
    ['Con + aggiungi foto e file all’archivio.',['#bAdd']],
    ['Toccalo: il telefono ti chiede da dove prendere i file.',['#bAdd'],async h=>{await h.tap('#bAdd');await h.menu()}],
    ['Tocca, per esempio, «Libreria foto». Puoi scegliere più foto insieme.',undefined,h=>h.pick(0,h.photos()),['#toast']],
    ['Fatto: le foto sono nell’archivio. L’avviso in basso lo conferma.',['#toast']]);
  up('add','Metti subito in cartella',async h=>addFiles(h.photos()),
    ['Dopo un’aggiunta puoi sistemare subito i file: tocca «Metti in cartella».',['#toast'],h=>h.tap('#tu'),['#sortDlg',0]],
    ['Se vanno in cartelle diverse, tocca prima quelli da mettere insieme.',['#sortFiles'],h=>h.tap('#sortFiles [data-pick]')],
    ['Poi tocca la cartella: i file scelti vanno lì.',['#sortFolders'],h=>h.tap('#sortFolders [data-into="casa"]')],
    ['Gli altri aspettano la cartella successiva. Quando hai finito, tocca «Fine».',['#sortDlg',0],h=>h.tap('#sortDone'),null]);
  up('add','La cartella suggerita',async h=>{
    await addFiles([['Bolletta gas ottobre.txt','Bolletta gas\nPeriodo: ottobre\nImporto: 41,30 euro'],['Garanzia forno.txt','Certificato di garanzia\nValida due anni']].map(([n,t])=>new File([t],n,{type:'text/plain'})))},
    ['Se l’app riconosce di che cosa parla un file, ti suggerisce una cartella.',['#toast'],h=>h.tap('#tu'),['#sortDlg',0]],
    ['Accanto al file c’è la cartella proposta, sotto al nome il motivo.',['#sortTips .tip']],
    ['Se non è quella giusta, toccala e scegline un’altra.',['#sortTips [data-tip]'],h=>h.tap('#sortTips [data-tip]'),['#sortFolders']],
    ['Se cambi idea, tocca «Indietro» nel pannello: resta la cartella di prima.',['#sortDone'],h=>h.tap('#sortDone'),['#sortDlg',0]],
    ['Tocca «Sposta» per confermare. Prima di allora non si muove niente.',['#sortGo'],h=>h.tap('#sortGo'),['#toast']],
    ['Anche dopo, per qualche secondo, puoi toccare «Annulla».',['#toast']]);
  up('add','Tieni premuto +',null,
    ['Lo stesso pulsante ha un secondo gesto: la pressione lunga.',['#bAdd']],
    ['Tieni premuto + finché si apre il menu.',['#bAdd'],h=>h.hold('#bAdd'),['#addMenu']],
    [()=>'Qui trovi '+and(names('#addMenu'))+'.',['#addMenu']],
    ['In breve: un tocco aggiunge foto e file, la pressione lunga apre questo menu.',['#addMenu']]);
  step('add','Il + segue la schermata',null,
    ['Il + cambia in base alla schermata in cui ti trovi.',['#bAdd']],
    ['In '+SEC.media+' propone solo foto e video.',async h=>{await h.go('media');await h.aim('#bAdd')}],
    ['In Cartelle crea una cartella nuova.',async h=>{await h.go('folders');await h.aim('#bAdd')}],
    ['Dentro una cartella, ciò che aggiungi finisce lì.',async h=>{await h.go('f:casa');await h.aim('#bAdd')}]);
  up('add','File già presenti',null,
    ['Se aggiungi un file che hai già, l’app se ne accorge, anche con un altro nome.',null,async h=>{
      const row=tourSeed.data.find(([i])=>i.id==='luce');addFiles([new File([row[1]],'Copia bolletta.txt',{type:'text/plain'})]).catch(()=>{});await h.nap(500)},['#duplicatePrompt',0]],
    ['Tocca «Salta» per non aggiungerlo, «Aggiungi copia» per tenerli entrambi.',['#duplicatePrompt',0],h=>h.tap('#duplicatePrompt [value="skip"]'),null]);

  step('home','I numeri aprono le sezioni',null,
    ['Ogni numero della Home dice quanti elementi hai di quel tipo.',['#list>.dash']],
    ['Tocca un numero per vedere solo quelli.',['#list .d-media'],async h=>{await h.tap('#list .d-media');await h.nap(400)},['#list .media']],
    ['La freccia in alto a sinistra riporta alla Home.',['#bHome'],h=>h.tap('#bHome'),['#list>.dash']]);
  low('home','Tira giù per i dettagli',null,
    ['Sotto i numeri c’è una piccola maniglia.',['#list>.dash .lip',12]],
    ['Trascina i numeri verso il basso: compaiono i dettagli e Tutto l’archivio.',['#list>.dash'],async h=>{await h.drag('#list .d-file',0,190);await h.nap(450)},['#list .d-all','#list>.dash .lip']],
    ['Tocca la maniglia per richiudere.',['#list>.dash .lip',12],async h=>{await h.tap('#list>.dash .lip button');await h.nap(500)},['#list>.dash']]);
  low('home','Riprendi e recenti',null,
    ['In Riprendi ci sono gli ultimi file che hai aperto.',['#list .hsec']],
    ['Più sotto, in Aggiunti di recente, ci sono gli ultimi arrivati.',['#list .hsec:last-of-type']]);
  low('home','Scegli che cosa vedere',null,
    ['La Home si può cambiare. Tocca l’ingranaggio.',['#bSet'],h=>h.set(),['#bHomeSet']],
    ['Nelle Impostazioni tocca «Home».',['#bHomeSet'],h=>h.open('#bHomeSet'),['#custom',0]],
    ['Tocca una voce per mostrarla. In Da smistare c’è ciò che è senza cartella.',['#home-loose',10],h=>h.tap('#home-loose')],
    ['Tocca «Riordina» e usa le maniglie per spostare le sezioni.',['#cOrder'],h=>h.tap('#cOrder'),['#custom',0]]);
  low('home','Cambia l’aspetto',h=>h.set(),
    ['Nelle Impostazioni tocca «Aspetto» per cambiare colori e stile.',['#bCustom'],h=>h.open('#bCustom'),['#custom',0]],
    ['In alto scegli che cosa cambiare: tocca «Numeri».',['.cTabs'],h=>h.tap('[data-custom-tab="numbers"]')],
    ['Tocca uno stile: l’anteprima cambia subito.',['.seg[data-k="num"]'],h=>h.tap('.seg[data-k="num"] [data-v="round"]')],
    ['Puoi provarli tutti: i tuoi file non cambiano.',['.seg[data-k="num"]'],h=>h.tap('.seg[data-k="num"] [data-v="outfit"]')]);

  step('hand','Scorri una riga',h=>h.go('file'),
    ['Ogni riga di un elenco nasconde due comandi.',[file,2]],
    ['Scorri verso sinistra: compare «Elimina».',[file,2],h=>h.drag(file+' .row',-125,0,.8)],
    ['Finché non lo tocchi, non succede niente.',[file,2]],
    ['Scorri verso destra: compare «Archivia».',async h=>{swClose();await h.nap(400);await h.aim(file,2)},h=>h.drag(file+' .row',125,0,.2)],
    ['Attenzione: se scorri verso destra fino in fondo, archivia subito.',[file,2]]);
  step('hand','Scegli più elementi',h=>h.go('file'),
    ['Tieni premuta una riga per sceglierla.',[file,2],async h=>{await h.hold(file+' .row');await h.nap(250)}],
    ['Ora basta un tocco per aggiungerne altre.',['#list .swr[data-sw="garanzia"]',2],h=>h.tap('#list .swr[data-sw="garanzia"] .row')],
    ['In basso c’è la barra dei comandi. «Tutti» sceglie tutto l’elenco.',['#selbar']]);
  up('hand','Che cosa fare con la selezione',async h=>{await h.go('file');await h.hold(file+' .row');await h.nap(250)},
    ['La freccia verso l’alto condivide, il cestino elimina.',['#sShare','#sDel']],
    ['Tocca i tre puntini per gli altri comandi.',['#sMore'],h=>h.tap('#sMore'),['#sMenu']],
    [()=>'Qui trovi '+and(names('#sMenu'))+'.',['#sMenu']]);
  step('hand','Preferiti',async h=>{await h.go('file');await h.open(file+' .row')},
    ['Quando un file è aperto, in basso c’è una stella.',['#vFav']],
    ['Toccala per aggiungere il file ai preferiti.',['#vFav'],h=>h.tap('#vFav')],
    ['Nella Home, il numero Preferiti li raccoglie tutti.',async h=>{closeViewer();await h.nap(600);await h.go('all');await h.aim('#list .d-fav')},async h=>{await h.tap('#list .d-fav');await h.nap(400)},['#list .media','#list .group']]);
  step('hand','Cambia l’ordine',h=>h.go('file'),
    ['In cima agli elenchi scegli come ordinare.',['#list .sortbar']],
    ['Tocca «Nome» per l’ordine alfabetico.',['#list .sortbar'],h=>h.tap('#list [data-sort="name"]')],
    ['Toccalo di nuovo per invertire l’ordine: la freccia mostra il verso.',['#list .sortbar'],h=>h.tap('#list [data-sort="name"]')]);

  low('folders','Dentro una cartella',null,
    ['Nella Home, tocca il numero Cartelle per vederle tutte.',['#list .d-folder'],async h=>{await h.tap('#list .d-folder');await h.nap(400)},['#list .folgrid']],
    ['Tocca una cartella per aprirla.',['.folcard[data-fopen="casa"]'],async h=>{await h.tap('.folcard[data-fopen="casa"]');await h.nap(400)},['#list .group']],
    ['Ogni elemento sta in una sola cartella.',['#list .group']],
    ['La matita in alto cambia nome e colore.',['#list [data-fedit]']]);
  step('folders','Sposta in una cartella',h=>h.go('file'),
    ['Per spostare un file, tieni premuta la sua riga.',[file,2],async h=>{await h.hold(file+' .row');await h.nap(250)}],
    ['Tocca i tre puntini.',['#sMore'],h=>h.tap('#sMore'),['#sMenu'],'up'],
    ['Tocca «Sposta in cartella».',['#sFold'],async h=>{await h.tap('#sFold');await h.nap(300)},['#fdlg .dlg-c']],
    ['Tocca la cartella: il file va lì.',['#fMove'],h=>h.tap('#fMove [data-fid="casa"]'),null,'dock']);
  step('folders','Crea una cartella',h=>h.go('folders'),
    ['In Cartelle tocca + per crearne una.',['#bAdd'],async h=>{await h.tap('#bAdd');await h.nap(350)},['#fdlg .dlg-c',4]],
    ['Scrivi il nome e, se vuoi, scegli il colore.',['#fIn'],h=>h.type('#fIn','Viaggi')],
    ['Tocca «Crea».',['#fOk'],async h=>{await h.tap('#fOk');await h.nap(350)},['#list .folgrid']]);
  low('folders','Cartelle che si riempiono da sole',async h=>{await h.go('folders');await h.open('#bAdd')},
    ['Una cartella Smart si riempie da sola. Quando ne crei una, tocca «Smart».',['#folderKind'],h=>h.tap('#folderKind [data-kind="smart"]')],
    ['Scrivi una regola, per esempio tutto ciò che contiene «bolletta».',['#smartQuery'],h=>h.type('#smartQuery','bolletta')],
    ['Ecco il risultato: le bollette compaiono qui da sole.',async h=>{fDialog.cur?.(null);await h.nap(400);await h.open('.folcard[data-fopen="bollette"]');await h.aim('#list .group')}],
    ['I file restano anche dov’erano: la cartella Smart li raccoglie soltanto.',['#list .group']]);
  step('folders','Archiviati',h=>h.go('folders'),
    ['Archivia ciò che vuoi tenere, ma non vedere ogni giorno.',null],
    ['Lo ritrovi in Archiviati, in fondo a Cartelle.',['#list .archlink'],async h=>{await h.tap('#list .archlink');await h.nap(400)},['#list .group']],
    ['Anche la ricerca continua a trovarlo.',['#list .group']]);

  step('search','Cerca, anche con un errore',null,
    ['Tocca «Cerca» per cercare in tutto l’archivio.',['#bSearch'],async h=>{await h.tap('#bSearch');await h.nap(350)},['#search .sf']],
    ['Scrivi una parola. Qui c’è un errore: «boletta», con una elle sola.',['#search .sf'],h=>h.type('#sq','boletta'),['#sres']],
    ['L’app corregge la parola, te lo dice e trova lo stesso.',['#sres']]);
  step('search','Trova le parole dentro i file',h=>h.open('#bSearch'),
    ['La ricerca legge anche dentro i documenti, i PDF e le note.',['#search .sf'],h=>h.type('#sq','deposito'),['#sres .row']],
    ['Sotto al nome vedi il punto in cui compare la parola.',['#sres .row']],
    ['Vale anche per le scritte nelle foto, come un cartello o uno scontrino.',['#sres .row']]);
  step('search','Filtri',h=>h.open('#bSearch'),
    ['Sotto il campo ci sono i filtri rapidi.',['#searchTools']],
    ['Tocca «PDF» per vedere solo i PDF. Un altro tocco lo spegne.',['#searchTools'],h=>h.tap('#quickFilters [data-kind="pdf"]'),['#sres .row']],
    ['Tocca «Filtri» per gli altri: cartella, periodo, dimensione.',['#toggleFilters'],h=>h.tap('#toggleFilters'),['#search .ss',0]]);
  up('search','Documenti riconosciuti',h=>h.set('#bArchiveSet'),
    ['Nelle Impostazioni, in Archivio, tocca «Documenti riconosciuti».',['#openRecognition'],h=>h.open('#openRecognition'),['#recognitionDlg',0]],
    ['L’app raggruppa bollette, contratti e garanzie in base alle parole.',['#recognitionDlg',0],undefined,undefined,'low'],
    ['È un aiuto: qualche volta può sbagliare.',['#recognitionDlg',0]]);

  step('files','Sfoglia le foto',h=>h.go('media'),
    ['Tocca una foto per aprirla.',['#list .tile[data-id="foto0"]'],h=>h.open('#list .tile[data-id="foto0"]'),null],
    ['Scorri verso sinistra per passare alla successiva.',null,async h=>{await h.drag('#vBody',-230,0,.8,.35);await h.nap(600)}],
    ['Tocca due volte per ingrandire, oppure allarga con due dita.',null,async h=>h.twice('#vBody')],
    ['Per chiudere tocca la × in alto, o trascina la foto verso il basso.',null]);
  step('files','Rinomina',async h=>{await h.go('file');await h.open(file+' .row')},
    ['In alto c’è il nome del file.',['#vTitle']],
    ['Toccalo e scrivi quello nuovo.',['#vTitle'],async h=>{await h.tap('#vTitle');await h.nap(250)},['.vtop']]);
  up('files','Lavora sui PDF',async h=>{await h.go('file');await h.open('#list .swr[data-sw="garanzia"] .row')},
    ['Quando un file è aperto, tocca i tre puntini per gli altri comandi.',['#vMore'],async h=>{await h.tap('#vMore');await h.nap(250)},['#vMenu',0]],
    ['«Collegamenti» unisce questo file ad altri che c’entrano.',['#vRelations']],
    ['Tocca «Crea copia PDF»: compare solo sui PDF.',['#vTools'],async h=>{await h.tap('#vTools');await h.nap(300)},['#pdfTools',0]],
    ['Qui scegli le pagine, le giri, le unisci o firmi. L’originale non cambia.',['#pdfTools',0],undefined,undefined,'low']);
  low('files','Tabelle e documenti',h=>h.go('file'),
    ['Tocca un foglio di calcolo: si apre come tabella.',['#list .swr[data-sw="spese"]',2],h=>h.open('#list .swr[data-sw="spese"] .row'),['#vBody table']],
    ['Si aprono anche Word, PowerPoint, email, disegni CAD e modelli 3D.',['#vBody table']],
    ['Per i formati meno comuni, la prima volta serve internet.',['#vBody table']]);

  step('notes','Una nota su un file',async h=>{await h.go('media');await h.open('#list .tile[data-id="foto0"]')},
    ['Puoi scrivere una nota su qualsiasi file: tocca la matita.',['#vNote'],async h=>{await h.tap('#vNote');await h.nap(300)},['#memoDlg',0]],
    ['Scrivi quello che vuoi ricordare.',['#memoDlg',0],h=>h.type('#memoText','La spiaggia del primo giorno')],
    ['Tocca «Fatto»: la nota si chiude e si salva.',['#memoDone'],async h=>{await h.tap('#memoDone');await h.nap(400)},['#vMemo','.vbot']],
    ['La ritrovi quando apri il file e con la ricerca.',['#vMemo','.vbot']]);
  step('notes','Una nota su una cartella',h=>h.go('f:auto'),
    ['Anche una cartella può avere una nota: tocca la riga in cima.',['#list .fmemo'],async h=>{await h.tap('#list .fmemo');await h.nap(300)},['#memoDlg',0]],
    ['Metti # davanti a una parola per ritrovarla più in fretta.',['#memoDlg',0],h=>h.type('#memoText','Tagliando a maggio #officina')],
    ['Tocca «Fatto»: la nota resta in cima alla cartella.',['#memoDone'],async h=>{await h.tap('#memoDone');await h.nap(400)},['#list .fmemo']]);
  old('notes','Liste da spuntare',h=>h.go('every'),
    ['Le note di prima sono in Tutto l’archivio. Toccane una per aprirla.',['#list [data-note="spesa"]'],h=>h.open('#list [data-note="spesa"]'),['#nview']],
    ['Tocca una casella per spuntarla.',['#nview'],h=>h.tap('#nview [data-task]:not(:checked)')]);
  old('notes','Strumenti di scrittura',async h=>{await h.go('every');await h.open('#list [data-note="lisbona"]');await h.open('#note [data-nb="nEdit"]')},
    [()=>'Questa barra aggiunge '+and([...document.querySelectorAll('#noteTools [data-action]:not([data-action="history"])')].map(b=>b.textContent.replace('☑','').trim().toLowerCase()))+'.',['#noteTools']],
    ['Si accende e si spegne nelle Impostazioni, in Strumenti.',['#noteTools']],
    ['«Cronologia» riporta la nota a una versione precedente.',['#noteTools [data-action="history"]']]);
  old('notes','Allega foto e file',async h=>{await h.go('every');await h.open('#list [data-note="lisbona"]');await h.open('#note [data-nb="nEdit"]')},
    ['Tocca la graffetta per aggiungere un allegato alla nota.',['#nAtt'],async h=>{await h.tap('#nAtt');await h.nap(300)},['#noteAttMenu',0]],
    ['Gli allegati restano insieme alla nota, anche nel cestino.',['#noteAttMenu',0]]);

  step('backup','Perché serve un backup',null,
    ['I tuoi file sono solo su questo telefono: se lo perdi senza un backup, perdi tutto.',null],
    ['Un puntino sull’ingranaggio ti avvisa quando è ora di fare un backup.',['#bSet'],h=>h.set(),['#bkState']],
    ['In cima alle Impostazioni vedi se il backup c’è e se è aggiornato.',['#bkState']]);
  up('backup','Crea il backup',h=>h.set('#wBackup'),
    ['«Crea backup» prepara un unico file con tutto l’archivio.',['#bExport']],
    ['Poi salvalo fuori dall’app, per esempio su iCloud Drive.',['#bExport']],
    ['Il file non ha una password: chi lo riceve può aprirlo.',['#bExport']],
    ['Cestino e Cassaforte non sono compresi.',['#bExport']]);
  up('backup','Ripristina i dati',h=>h.set('#wBackup'),
    ['«Importa backup» rimette al loro posto foto, file, note e cartelle.',['#bImport']],
    ['Provalo una volta, prima di buttare i backup vecchi.',['#bImport']]);
  up('backup','Backup automatici',h=>h.set('#wBackup'),
    ['Con Telegram l’app può inviarti backup cifrati da sola, mentre è aperta.',['#bTg'],async h=>{await h.tap('#bTg');await h.nap(300)},['#tgP .tgSteps']],
    ['I passi per collegarlo sono scritti qui.',['#tgP .tgSteps']],
    ['Conserva bene la password: senza, questi backup non si aprono.',['#tgP .tgSteps']]);

  step('safe','Hai eliminato per sbaglio?',h=>h.go('file'),
    ['Proviamo: scorri una riga verso sinistra.',[file,2],h=>h.drag(file+' .row',-125,0,.8)],
    ['Tocca «Elimina».',[file,2],async h=>{await h.tap(file+' .act.r');await h.nap(550)},['#toast']],
    ['Per qualche secondo puoi toccare «Annulla»: il file torna al suo posto.',['#toast'],async h=>{await h.tap('#tu');await h.nap(500)},[file,2]]);
  up('safe','Il cestino',h=>h.set('#bArchiveSet'),
    ['Nelle Impostazioni, in Archivio, tocca «Cestino».',['#bTrash'],async h=>{await h.tap('#bTrash');await h.nap(550)},['#list .swr']],
    [()=>'Ciò che elimini resta qui '+TRASH_DAYS+' giorni, poi sparisce.',['#list .swr'],undefined,undefined,'dock'],
    ['Per riprenderlo, scorri verso destra e tocca «Ripristina».',['#list .swr'],h=>h.drag('#list .swr .row',125,0,.2)]);
  up('safe','Spazio e controlli',h=>h.set('#bArchiveSet'),
    ['Tocca «Spazio e controlli» per sapere che cosa occupa spazio.',['#openHealth'],h=>h.open('#openHealth'),['#healthDialog',0]],
    ['Trova anche i file doppi e controlla che tutto si legga.',['#healthDialog',0],undefined,undefined,'low'],
    ['Da solo non elimina niente.',['#healthDialog',0]]);
  up('safe','La Cassaforte',h=>h.set('#bArchiveSet'),
    ['La Cassaforte protegge ciò che è privato. Si accende in Strumenti, si apre qui.',['#openVault'],h=>h.open('#openVault'),['#vaultDlg',0]],
    ['Scegli una password: note e file qui dentro sono cifrati, separati dal resto.',['#vaultDlg',0],undefined,undefined,'low'],
    ['Si blocca da sola dopo 2 minuti, o quando esci dall’app.',['#vaultDlg',0]],
    ['Attenzione: se dimentichi la password, nessuno può recuperarla.',['#vaultDlg',0]],
    ['I backup normali non la comprendono: esporta la sua copia da qui dentro.',['#vaultDlg',0]]);

  const show=async(h,look)=>{if(typeof look==='function')await look(h);else if(look)await h.aim(...look);else if(look===null){aimed=null;last='';host.aim(null)}};
  // Da from in poi si va al ritmo dell'utente; ciò che viene prima si rifà in fretta, a schermo velato.
  async function play(n,from,ui){
    const id=++turn,s=S[n];run.go?.();aimed=null;clearTimeout(loop);
    // Un passo interrotto lascia finire ciò che ha avviato, poi si riparte puliti.
    play.last=(play.last||Promise.resolve()).catch(()=>{}).then(async()=>{
      if(id!==turn)return 'stop';
      await new Promise(r=>setTimeout(r,320/host.speed));   // il velo copre prima che l'app si rimetta in ordine
      run.quick=true;run.hurry=false;
      try{await reset()}catch(e){console.error(e)}
      if(id!==turn)return 'stop';
      try{
        const h=tools(id);if(s.pre)await s.pre(h);
        for(const [k,[text,look,act,after]] of s.beats.entries()){
          const live=k>=from;run.quick=!live;run.hurry=false;
          run.after=live?after:undefined;
          // Riquadro e scheda vanno al loro posto a schermo velato, prima del primo momento.
          if(k===from){run.quick=true;await show(h,look);run.quick=false}
          if(live)ui.beat(k);
          if(k!==from)await show(h,look);
          if(live)await h.wait(Math.min(4500,Math.max(1500,say(text).length*48)),true);
          if(act){if(live)ui.act(k);await act(h)}
          if(after!==undefined)await show(h,after);
          if(live){const gate=new Promise(r=>run.go=r);ui.ready(k);if(k<s.beats.length-1){await gate;h.check()}}
        }
        return 'ok'
      }
      catch(e){if(e===STOP)return 'stop';if(e!==MISS)console.error(e);return id===turn?'miss':'stop'}
      finally{host.lift()}
    });
    return play.last
  }
  const say=t=>typeof t==='function'?t():t;
  const api={play,next:()=>run.go?.(),hurry:()=>{run.hurry=true},quick:()=>{run.quick=true;host.lift()},stop:()=>{turn++;run.go?.();aimed=null;clearTimeout(loop)},
    steps:S.map((s,n)=>({n,ch:s.ch,old:s.old,side:s.side,sides:s.beats.map(b=>b[4]),name:NAMES[s.ch],title:s.title,beats:s.beats.map(b=>()=>say(b[0]))}))};
  until(()=>BOOTED,15000).then(()=>BOOTED?host.ready(api):host.fail())
})();
