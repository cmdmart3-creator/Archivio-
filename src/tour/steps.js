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
      async type(sel,text){const e=await h.el(sel);for(let k=run.quick?text.length:1;k<=text.length;k=run.quick&&k<text.length?text.length:k+1){e.value=text.slice(0,k);e.dispatchEvent(new Event('input',{bubbles:true}));await h.wait(140)}await h.wait(400)},
      // Il selettore del telefono è disegnato dal tour; ciò che arriva dopo è la vera aggiunta di file.
      async menu(){aimed=null;host.menu(true);await nap(320);host.aim(host.menuBox(),true);await h.wait(500)},
      async pick(n,files){
        const row=host.menu(true)[n];await h.reach(row.x,row.y,'Tocca');h.press(row.x,row.y);row.hit();await h.wait(500);
        host.menu(false);host.lift();host.veil();await nap(380);await addFiles(files);check()
      },
      photos:()=>[0,3].map((k,n)=>new File([tourSeed.pics[k][0],new Uint8Array([n+1])],'Tramonto '+(n+1)+'.jpg',{type:'image/jpeg'})),
      go:async v=>{goView(v);await nap(360)},
      // Dopo il tocco si aspetta che il pannello sia aperto.
      set:async()=>{await h.tap('#bSet');await nap(400)},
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
  /* step(titolo, preparazione nascosta, ...momenti)
     Un momento è una frase breve e al massimo un'azione: [testo, dove guardare, azione, dove guardare dopo].
     «Dove guardare» è un elenco di selettori, null per nessuno, una funzione, o niente per lasciare com'è.
     La scheda sta sopra la barra in basso; up(...) la mette in alto, se qualcosa si apre dal basso.
     Testi: al massimo due righe (88 caratteri); tra «» ciò che si legge su un pulsante da toccare; i luoghi (Home, Cartelle, Impostazioni) senza.
     Solo ciò che serve per orientarsi: tienilo entro 12 momenti. */
  const S=[];const step=(title,pre,...beats)=>S.push({title,pre,beats}),up=(...a)=>{step(...a);S.at(-1).side='up'};

  step('La Home',null,
    ['Questa è la Home. Tocca un numero per vedere solo quel tipo di elementi.',['#list>.dash'],async h=>{await h.tap('#list .d-media');await h.nap(400)},['#list .media']],
    ['La freccia in alto a sinistra riporta alla Home.',['#bHome'],h=>h.tap('#bHome'),['#list>.dash']]);
  up('Aggiungere',null,
    ['Tocca + per aggiungere foto e file.',['#bAdd'],async h=>{await h.tap('#bAdd');await h.menu()}],
    ['Scegli da dove prenderli. Poi, se vuoi, tocca «Metti in cartella».',undefined,h=>h.pick(0,h.photos()),['#toast']],
    [()=>'Tieni premuto + per trovare '+and(names('#addMenu'))+'.',async h=>{hideToast();await h.aim('#bAdd')},h=>h.hold('#bAdd'),['#addMenu']]);
  step('Gli elenchi',h=>h.go('file'),
    ['Scorri una riga verso sinistra per eliminare il file.',[file,2],h=>h.drag(file+' .row',-125,0,.8)],
    ['Scorrila verso destra per archiviarlo: resta, ma fuori dagli elenchi.',async h=>{swClose();await h.nap(400);await h.aim(file,2)},h=>h.drag(file+' .row',125,0,.2)],
    ['Tieni premuta una riga per scegliere più file insieme.',async h=>{swClose();await h.nap(400);await h.aim(file,2)},async h=>{await h.hold(file+' .row');await h.nap(250)},['#selbar']]);
  step('Un file aperto',h=>h.go('media'),
    ['Tocca un file per aprirlo. In basso trovi nota, preferiti, condividi e altro.',['#list .tile[data-id="foto0"]'],h=>h.open('#list .tile[data-id="foto0"]'),['.vbot']]);
  step('Cerca',null,
    ['Tocca «Cerca»: trova i nomi e anche le parole dentro documenti e foto.',['#bSearch'],async h=>{await h.tap('#bSearch');await h.nap(350);await h.aim('#search .sf');await h.type('#sq','deposito')},['#sres .row']]);
  step('Backup',null,
    ['I file sono solo su questo telefono. Dall’ingranaggio puoi crearne un backup.',['#bSet'],h=>h.set(),['#bkState']]);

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
    steps:S.map((s,n)=>({n,side:s.side,title:s.title,beats:s.beats.map(b=>()=>say(b[0]))}))};
  until(()=>BOOTED,15000).then(()=>BOOTED?host.ready(api):host.fail())
})();
