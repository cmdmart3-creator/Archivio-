/* ---------- tour guidato: i comandi, nell'app vera ---------- */
// Il riquadro è la stessa app aperta con ?tour (demo.js la isola). I passi (steps.js) la usano come farebbe un dito:
// se la grafica cambia, cambia anche il tour. Un passo che non trova più il suo elemento si salta e finisce in «missed».
const tour=(()=>{
  const dlg=$('#tourDlg'),box=$('#tourFrame'),hole=$('#tourHole'),dot=$('#tourDot'),card=$('#tourCard'),menu=$('#tourPick');
  const DBS=['tour:archivio','tour:archivio-cassaforte'];
  let api=null,list=[],at=0,run=0,opener=null,timer=0;
  const wipe=()=>Promise.race([Promise.all(DBS.map(n=>new Promise(r=>{try{const q=indexedDB.deleteDatabase(n);q.onsuccess=q.onerror=()=>r()}catch(e){r()}}))),new Promise(r=>setTimeout(r,800))]);
  const inset=side=>{const p=document.createElement('i');p.style.cssText='position:fixed;visibility:hidden;padding-top:var(--'+side+')';document.body.append(p);const n=parseFloat(getComputedStyle(p).paddingTop)||0;p.remove();return n};
  const still=()=>uiStill(UI),move=(el,frames,ms)=>{if(!still()&&el.animate)el.animate(frames,{duration:ms,easing:'cubic-bezier(.2,.7,.2,1)'})};
  function say(ch,title,text){
    $('#tourCh').textContent=ch;$('#tourT').textContent=title;$('#tourP').textContent=text;$('#tourTxt').scrollTop=0;
    move($('#tourTxt'),[{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}],420)
  }
  function clear(){hole.style.opacity=0;dot.classList.remove('on','dn');menu.classList.remove('on')}
  // La scheda resta dov'è finché può; se copre ciò che il passo indica scivola dall'altra parte.
  function place(r){
    const h=card.offsetHeight+24,low=innerHeight-h-host.sab,high=h+host.sat,over=(a,b)=>Math.max(0,Math.min(r.y+r.h,b)-Math.max(r.y,a));
    const down=over(low,innerHeight),top=over(0,high),up=card.classList.contains('up'),left=r.x+r.w/2>innerWidth/2,was=card.getBoundingClientRect();
    if((up?top:down)>8&&(up?down<top:top<down))card.classList.toggle('up',!up);
    card.classList.toggle('left',left);   // conta solo in orizzontale
    const now=card.getBoundingClientRect(),dx=was.x-now.x,dy=was.y-now.y;
    if(Math.abs(dx)+Math.abs(dy)>30)move(card,[{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'none'}],650)
  }
  const host={sat:0,sab:0,missed:[],speed:1,
    aim(r){if(!r){hole.style.opacity=0;return}
      const x=Math.max(3,r.x),y=Math.max(3,r.y),w=Math.min(innerWidth-3,r.x+r.w)-x,h=Math.min(innerHeight-3,r.y+r.h)-y;
      Object.assign(hole.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px',opacity:1});place({x,y,w,h})},
    // Senza pressione il dito scivola fino al punto; premuto segue il movimento.
    finger(x,y,down,label){
      const at=(a,b)=>{dot.style.transform='translate('+a+'px,'+b+'px)'};
      if(!down&&!dot.classList.contains('on')){dot.classList.remove('go');at(x+(x>innerWidth/2?-70:70),y+(y>innerHeight/2?-110:110));void dot.offsetWidth}
      dot.classList.toggle('go',!down);at(x,y);dot.classList.add('on');dot.classList.toggle('dn',!!down);
      if(label){const l=$('#tourLab');l.textContent=label;l.classList.toggle('below',y<130);const half=l.offsetWidth/2+10;l.style.setProperty('--shift',Math.max(0,half-x)-Math.max(0,x+half-innerWidth)+'px')}
    },
    lift(){dot.classList.remove('on','dn')},
    // Il menu di sistema non si può mostrare: se ne disegna uno somigliante, dichiarato come tale.
    menu(on){menu.classList.toggle('on',on);for(const s of menu.children)s.classList.remove('hit');
      return [...menu.querySelectorAll('span')].map(s=>({x:menu.offsetLeft+s.offsetLeft+60,y:menu.offsetTop+s.offsetTop+s.offsetHeight/2,hit:()=>s.classList.add('hit')}))},
    menuBox:()=>({x:menu.offsetLeft-6,y:menu.offsetTop-6,w:menu.offsetWidth+12,h:menu.offsetHeight+12}),
    ready(a){
      clearTimeout(timer);api=a;list=[];const own=a.steps.filter(s=>(!s.old||host.notes)&&s.ch===(host.chapter||'start'));
      own.forEach((s,i)=>s.beats.forEach((text,k)=>list.push({s,k,text,of:s.beats.length,head:s.name+' · '+(i+1)+' di '+own.length})));
      // Il tour principale è breve: conta i momenti, non i passi.
      if(!host.chapter)list.forEach((b,i)=>{b.head=(i+1)+' di '+list.length;b.dot=i;b.of=list.length});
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
    $('#tourDots').innerHTML=Array.from({length:b.of},(_,k)=>'<i class="'+(k<(b.dot??b.k)?'was':k===(b.dot??b.k)?'on':'')+'"></i>').join('');
    say(b.head,b.s.title,b.text());
    setPhase('load');
    if(same){api.next();return}
    clear();dlg.classList.add('swap');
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
    clear();card.classList.remove('up');say('Tour','Preparo la dimostrazione…','Vedrai l’app con foto e file di prova. Il tuo archivio non viene toccato.');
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
  dlg.addEventListener('keydown',e=>{if(e.key==='ArrowRight')$('#tourNext').click();else if(e.key==='ArrowLeft')$('#tourPrev').click()});
  return {open,host}
})();
$('#guideList').addEventListener('click',e=>{const b=e.target.closest('[data-tour]');if(b)tour.open(b.dataset.tour,b)});
$('#guideTour').addEventListener('click',e=>tour.open('',e.currentTarget));
