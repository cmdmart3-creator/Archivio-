/* ---------- tour guidato: i comandi, nell'app vera ---------- */
// Il riquadro è la stessa app aperta con ?tour (demo.js la isola). I passi (steps.js) la usano come farebbe un dito:
// se la grafica cambia, cambia anche il tour. Un passo che non trova più il suo elemento si salta e finisce in «missed».
const tour=(()=>{
  const dlg=$('#tourDlg'),box=$('#tourFrame'),hole=$('#tourHole'),dot=$('#tourDot'),card=$('#tourCard'),menu=$('#tourPick');
  const DOCK=152;   // sotto restano visibili la barra, l'etichetta del dito e gli avvisi
  const DBS=['tour:archivio','tour:archivio-cassaforte'];
  let api=null,list=[],at=0,run=0,opener=null,timer=0;
  const wipe=()=>Promise.race([Promise.all(DBS.map(n=>new Promise(r=>{try{const q=indexedDB.deleteDatabase(n);q.onsuccess=q.onerror=()=>r()}catch(e){r()}}))),new Promise(r=>setTimeout(r,800))]);
  const inset=side=>{const p=document.createElement('i');p.style.cssText='position:fixed;visibility:hidden;padding-top:var(--'+side+')';document.body.append(p);const n=parseFloat(getComputedStyle(p).paddingTop)||0;p.remove();return n};
  const still=()=>uiStill(UI),move=(el,frames,ms)=>{if(!still()&&el.animate)el.animate(frames,{duration:ms,easing:'cubic-bezier(.2,.7,.2,1)'})};
  function say(ch,title,text){
    $('#tourCh').textContent=ch;$('#tourT').textContent=title;$('#tourP').textContent=text;$('#tourTxt').scrollTop=0;
    move($('#tourTxt'),[{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}],420)
  }
  function clear(){hole.style.opacity=0;spot=null;dot.classList.remove('on','dn','say');menu.classList.remove('on')}
  /* La scheda ha tre posti: dock (sopra la barra in basso, il solito), low (in fondo, per i pannelli alti), up (in alto,
     quando qualcosa si apre dal basso). Lo sceglie il passo prima di cominciare, così non si muove durante un gesto. */
  let side='dock',pending=null,spot=null;
  const wide=()=>innerHeight<=480,gap=v=>v==='dock'&&!wide()?DOCK:12;
  const band=v=>{const h=card.offsetHeight,top=v==='up'?host.sat+12:innerHeight-host.sab-gap(v)-h;return [top,top+h]};
  const cover=(r,v)=>{const [a,b]=band(v);return Math.max(0,Math.min(r.y+r.h,b+8)-Math.max(r.y,a-8))};
  // Se deve cambiare posto non attraversa lo schermo: sfuma di qua e riappare di là.
  function shift(change){
    if(pending){pending.next.push(change);return}
    if(still()||!card.animate){change();return}
    const job=pending={next:[change]},out=card.animate([{opacity:1},{opacity:0}],{duration:140,fill:'forwards'});
    const done=()=>{if(pending!==job)return;pending=null;for(const f of job.next)f();out.cancel();card.animate([{opacity:0},{opacity:1}],240)};
    out.onfinish=done;setTimeout(done,400)
  }
  function seat(v,left=card.classList.contains('left')){side=v;card.classList.toggle('up',v==='up');card.classList.toggle('left',left);card.style.setProperty('--gap',gap(v)+'px')}
  // Rimedio per gli schermi piccoli: se il posto scelto copre ciò che si indica, va dove copre meno. In alto coprirebbe il titolo: vale doppio.
  function place(r){
    if(wide()){const left=r.x+r.w/2>innerWidth/2;if(left!==card.classList.contains('left'))shift(()=>seat(side,left));return r}
    const cost=v=>cover(r,v)*(v==='up'?2:1),now=cost(side);let to=side;
    if(now>8)for(const v of ['dock','low','up'])if(cost(v)<cost(to)-16)to=v;
    if(to!==side){side=to;shift(()=>seat(to))}
    // Un pannello più alto dello spazio libero si incornicia fino alla scheda, non sotto.
    if(!cover(r,to))return r;
    const [a,b]=band(to),y=to==='up'?Math.max(r.y,b+8):r.y,end=to==='up'?r.y+r.h:Math.min(r.y+r.h,a-8);
    return end-y>40?{...r,y,h:end-y}:r
  }
  // Il riquadro luminoso non vola da un punto all'altro: quello vecchio sfuma mentre compare il nuovo. Il velo resta costante.
  function light(change){
    const was=+hole.style.opacity;
    if(was&&!still()&&hole.animate){const g=hole.cloneNode();g.removeAttribute('id');hole.after(g);g.animate([{opacity:1},{opacity:0}],{duration:320,fill:'forwards'});setTimeout(()=>g.remove(),320)}
    hole.style.transition='none';change();hole.style.opacity=1;move(hole,[{opacity:0},{opacity:1}],320);void hole.offsetWidth;hole.style.transition=''
  }
  const host={sat:0,sab:0,missed:[],speed:1,
    // fresh: un elemento nuovo. Altrimenti è lo stesso che si sposta, e il riquadro lo segue.
    aim(r,fresh){
      if(!r){hole.style.opacity=0;spot=null;return}
      const x=Math.max(3,r.x),y=Math.max(3,r.y);
      spot=place({x,y,w:Math.min(innerWidth-3,r.x+r.w)-x,h:Math.min(innerHeight-3,r.y+r.h)-y});
      const set=()=>{hole.classList.remove('shut');Object.assign(hole.style,{left:spot.x+'px',top:spot.y+'px',width:spot.w+'px',height:spot.h+'px'})};
      if(fresh||!+hole.style.opacity)light(set);else set()
    },
    // Solo velo: l'elemento toccato è sparito e il prossimo non c'è ancora.
    veil(){spot=null;if(!hole.classList.contains('shut'))light(()=>{hole.classList.add('shut');Object.assign(hole.style,{left:'50%',top:'50%',width:0,height:0})})},
    hides:r=>!wide()&&cover(r,side)>24,
    // Senza pressione il dito scivola fino al punto; premuto segue il movimento. L'etichetta compare all'arrivo e sparisce al rilascio.
    finger(x,y,down,label){
      const at=(a,b)=>{dot.style.transform='translate('+a+'px,'+b+'px)'};
      if(!down&&!dot.classList.contains('on')){dot.classList.remove('go');at(x+(x>innerWidth/2?-100:100),y+(y>innerHeight/2?0:40));void dot.offsetWidth}
      dot.classList.toggle('go',!down);at(x,y);dot.classList.add('on');dot.classList.toggle('dn',!!down);
      if(!down)dot.classList.toggle('say',!!label);
      if(label){
        const l=$('#tourLab');l.textContent=label;
        // Sta fuori da ciò che si tocca: sopra, o sotto se sopra non c'è posto.
        const s=spot&&y>=spot.y&&y<=spot.y+spot.h?spot:{y:y-24,h:48},top=y-s.y<=96?s.y:y-24,end=s.y+s.h-y<=96?s.y+s.h:y+24,h=l.offsetHeight,up=top-h-9;
        l.style.top=(up<host.sat+6||!wide()&&cover({y:up,h},side)>8?end+9:up)-y+22+'px';
      }
      const l=$('#tourLab'),half=l.offsetWidth/2+10;l.style.setProperty('--shift',Math.max(0,half-x)-Math.max(0,x+half-innerWidth)+'px')
    },
    lift(){dot.classList.remove('on','dn','say')},
    // Il menu di sistema non si può mostrare: se ne disegna uno somigliante, dichiarato come tale.
    menu(on){menu.classList.toggle('on',on);for(const s of menu.children)s.classList.remove('hit');
      return [...menu.querySelectorAll('span')].map(s=>({x:menu.offsetLeft+s.offsetLeft+60,y:menu.offsetTop+s.offsetTop+s.offsetHeight/2,hit:()=>s.classList.add('hit')}))},
    menuBox:()=>({x:menu.offsetLeft-6,y:menu.offsetTop-6,w:menu.offsetWidth+12,h:menu.offsetHeight+12}),
    ready(a){
      clearTimeout(timer);api=a;list=[];const own=a.steps.filter(s=>(!s.old||host.notes)&&s.ch===(host.chapter||'start'));
      own.forEach((s,i)=>{let to=s.side||'dock';s.beats.forEach((text,k)=>{to=s.sides[k]||to;list.push({s,k,text,to,of:s.beats.length,head:s.name+' · '+(i+1)+' di '+own.length})})});
      // Il tour principale è breve: conta i momenti, non i passi.
      if(!host.chapter)list.forEach((b,i)=>{b.head=b.s.name+' · '+(i+1)+' di '+list.length;b.dot=i;b.of=list.length});
      host.total=list.length;show(0)
    },
    fail(){clearTimeout(timer);say('Tour','Tour non disponibile','Non riesco a preparare la dimostrazione. Chiudi e riprova; la guida scritta resta qui.');box.replaceChildren()}
  };
  // read: si legge. act: l'app si muove. ready: tocca all'utente.
  let phase='load',eager=false;
  function setPhase(p){
    phase=p;$('#tourNext').classList.toggle('now',p==='ready');
    if(p==='ready'){host.done=at;if(eager){eager=false;show(at+1)}}
  }
  function show(n){
    if(n>=list.length){close();return}
    if(!api||n<0)return;
    const was=list[at],b=list[n],same=run&&b.s===was?.s&&n===at+1&&phase==='ready',id=same?run:++run;
    at=n;eager=false;host.at=n;
    $('#tourPrev').disabled=!n;$('#tourNext').textContent=n===list.length-1?'Fine':'Avanti';
    const words=()=>{say(b.head,b.s.title,b.text());
        $('#tourDots').innerHTML=Array.from({length:b.of},(_,k)=>'<i class="'+(k<(b.dot??b.k)?'was':k===(b.dot??b.k)?'on':'')+'"></i>').join('');},
      go=()=>{if(b.to===side&&!pending)words();else{side=b.to;shift(()=>{seat(b.to);words()})}};
    setPhase('load');
    if(same){b.s.sides[b.k]?go():pending?shift(words):words();api.next();return}
    clear();dlg.classList.add('swap');go();
    const mine=f=>k=>{if(id===run)f(k)};
    api.play(b.s.n,b.k,{beat:mine(()=>{dlg.classList.remove('swap');setPhase('read')}),act:mine(()=>setPhase('act')),ready:mine(()=>setPhase('ready'))}).then(result=>{
      if(id!==run||result!=='miss')return;
      host.missed.push(b.s.title);const next=list.findIndex((x,i)=>i>at&&x.s!==b.s);show(next<0?list.length:next)
    })
  }
  // Un tocco mentre si legge fa partire la dimostrazione; mentre si muove, la conclude e va avanti.
  function next(){
    if(!api)return;
    if(phase==='ready')show(at+1);
    else if(phase==='read'){setPhase('act');api.hurry()}
    else if(phase==='act'){eager=true;api.quick()}
  }
  async function open(chapter='',from=null){
    if(dlg.open)return;
    opener=from;api=null;host.chapter=chapter;host.missed=[];host.done=-1;host.notes=hasNotes();host.sat=inset('sat');host.sab=inset('sab');
    clear();pending=null;for(const a of card.getAnimations?.()||[])a.cancel();seat('dock',false);dlg.classList.remove('keys');say('Tour','Preparo la dimostrazione…','Vedrai l’app con foto e file di prova. Il tuo archivio non viene toccato.');
    dlg.classList.add('swap');$('#tourDots').innerHTML='';phase='load';at=0;run++;$('#tourNext').classList.remove('now');$('#tourPrev').disabled=true;$('#tourNext').textContent='Avanti';
    dlg.showModal();$('#tourNext').focus({preventScroll:true});
    await wipe();if(!dlg.open)return;
    const f=document.createElement('iframe');f.title='Dimostrazione';f.inert=true;f.tabIndex=-1;f.setAttribute('aria-hidden','true');
    window.tourHost=host;f.src='./?tour=1';box.replaceChildren(f);timer=setTimeout(host.fail,20000)
  }
  const close=()=>dlg.close();
  dlg.addEventListener('close',()=>{run++;clearTimeout(timer);api?.stop();api=null;box.replaceChildren();clear();window.tourHost=null;setTimeout(()=>{if(!dlg.open)wipe()},300);opener?.focus({preventScroll:true})});
  $('#tourX').onclick=close;
  $('#tourNext').onclick=next;$('#tourPrev').onclick=()=>show(at-1);
  $('#tourRe').onclick=()=>show(at);
  // Il contorno del pulsante serve solo a chi usa la tastiera.
  dlg.addEventListener('keydown',e=>{dlg.classList.add('keys');if(e.key==='ArrowRight')$('#tourNext').click();else if(e.key==='ArrowLeft')$('#tourPrev').click()});
  return {open,host}
})();
$('#guideList').addEventListener('click',e=>{const b=e.target.closest('[data-tour]');if(b)tour.open(b.dataset.tour,b)});
$('#guideTour').addEventListener('click',e=>tour.open('',e.currentTarget));
