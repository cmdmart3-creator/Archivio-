/* ---------- tour guidato: i comandi, nell'app vera ---------- */
// Il riquadro è la stessa app aperta con ?tour (demo.js la isola). I passi (steps.js) la usano come farebbe un dito:
// se la grafica cambia, cambia anche il tour. Un passo che non trova più il suo elemento si salta e finisce in «missed».
const tour=(()=>{
  const dlg=$('#tourDlg'),box=$('#tourFrame'),hole=$('#tourHole'),dot=$('#tourDot'),card=$('#tourCard'),menu=$('#tourPick');
  const DBS=['tour:archivio','tour:archivio-cassaforte'];
  let api=null,list=[],at=0,run=0,opener=null,timer=0;
  const wipe=()=>Promise.race([Promise.all(DBS.map(n=>new Promise(r=>{try{const q=indexedDB.deleteDatabase(n);q.onsuccess=q.onerror=()=>r()}catch(e){r()}}))),new Promise(r=>setTimeout(r,800))]);
  const inset=side=>{const p=document.createElement('i');p.style.cssText='position:fixed;visibility:hidden;padding-top:var(--'+side+')';document.body.append(p);const n=parseFloat(getComputedStyle(p).paddingTop)||0;p.remove();return n};
  function say(ch,title,text){$('#tourCh').textContent=ch;$('#tourT').textContent=title;$('#tourP').textContent=text;$('#tourTxt').scrollTop=0}
  function clear(){hole.style.opacity=0;dot.classList.remove('on','dn');menu.classList.remove('on')}
  // La scheda sta in basso; sale solo se coprirebbe ciò che il passo indica.
  function place(r){
    const h=card.offsetHeight+24,low=innerHeight-h-host.sab,high=h+host.sat,over=(a,b)=>Math.max(0,Math.min(r.y+r.h,b)-Math.max(r.y,a));
    card.classList.toggle('up',over(low,innerHeight)>over(0,high));
    card.classList.toggle('left',r.x+r.w/2>innerWidth/2)   // conta solo in orizzontale
  }
  const host={sat:0,sab:0,missed:[],speed:1,
    aim(r){if(!r){hole.style.opacity=0;return}
      const x=Math.max(3,r.x),y=Math.max(3,r.y),w=Math.min(innerWidth-3,r.x+r.w)-x,h=Math.min(innerHeight-3,r.y+r.h)-y;
      Object.assign(hole.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px',opacity:1});place({x,y,w,h})},
    finger(x,y,down){dot.style.transform='translate('+x+'px,'+y+'px)';dot.classList.add('on');dot.classList.toggle('dn',!!down)},
    lift(){dot.classList.remove('on','dn')},
    // Il menu di sistema non si può mostrare: se ne disegna uno somigliante, dichiarato come tale.
    menu(on){menu.classList.toggle('on',on);for(const s of menu.children)s.classList.remove('hit');
      return [...menu.querySelectorAll('span')].map(s=>({x:menu.offsetLeft+s.offsetLeft+60,y:menu.offsetTop+s.offsetTop+s.offsetHeight/2,hit:()=>s.classList.add('hit')}))},
    menuBox:()=>({x:menu.offsetLeft-6,y:menu.offsetTop-6,w:menu.offsetWidth+12,h:menu.offsetHeight+12}),
    ready(a){clearTimeout(timer);api=a;list=a.steps.map((s,n)=>({...s,n})).filter(s=>(!s.old||host.notes)&&(!host.chapter||s.ch===host.chapter));show(0,1)},
    fail(){clearTimeout(timer);say('Tour','Tour non disponibile','Non riesco a preparare la dimostrazione. Chiudi e riprova; la guida scritta resta qui.');box.replaceChildren()}
  };
  async function show(n,way){
    if(n>=list.length){close();return}
    if(!api||n<0)return;
    const id=++run;at=n;clear();dlg.classList.add('swap');
    const s=list[n],same=list.filter(x=>x.ch===s.ch);
    const result=await api.play(s.n,text=>{
      if(id!==run)return;
      dlg.classList.remove('swap');say(s.name+' · '+(same.indexOf(s)+1)+' di '+same.length,s.title,text);
      $('#tourGo').style.transform='scaleX('+(n+1)/list.length+')';$('#tourPrev').disabled=!n;$('#tourNext').textContent=n===list.length-1?'Fine':'Avanti'
    });
    if(id!==run)return;
    if(result==='miss'){host.missed.push(s.title);show(n+way<0?n+1:n+way,n+way<0?1:way);return}
    host.done=n
  }
  async function open(chapter='',from=null){
    if(dlg.open)return;
    opener=from;api=null;host.chapter=chapter;host.missed=[];host.done=-1;host.notes=hasNotes();host.sat=inset('sat');host.sab=inset('sab');
    clear();card.classList.remove('up');say('Tour','Preparo la dimostrazione…','Vedrai l’app con foto e file di prova. Il tuo archivio non viene toccato.');
    $('#tourGo').style.transform='';$('#tourPrev').disabled=true;$('#tourNext').textContent='Avanti';
    dlg.showModal();$('#tourNext').focus({preventScroll:true});
    await wipe();if(!dlg.open)return;
    const f=document.createElement('iframe');f.title='Dimostrazione';f.inert=true;f.tabIndex=-1;f.setAttribute('aria-hidden','true');
    window.tourHost=host;f.src='./?tour=1';box.replaceChildren(f);timer=setTimeout(host.fail,20000)
  }
  const close=()=>dlg.close();
  dlg.addEventListener('close',()=>{run++;clearTimeout(timer);api?.stop();api=null;box.replaceChildren();clear();window.tourHost=null;setTimeout(()=>{if(!dlg.open)wipe()},300);opener?.focus({preventScroll:true})});
  $('#tourX').onclick=close;
  $('#tourNext').onclick=()=>show(at+1,1);$('#tourPrev').onclick=()=>show(at-1,-1);$('#tourRe').onclick=()=>show(at,1);
  dlg.addEventListener('keydown',e=>{if(e.key==='ArrowRight')$('#tourNext').click();else if(e.key==='ArrowLeft')$('#tourPrev').click()});
  return {open,host}
})();
$('#guideList').addEventListener('click',e=>{const b=e.target.closest('[data-tour]');if(b)tour.open(b.dataset.tour,b)});
$('#guideTour').addEventListener('click',e=>tour.open('',e.currentTarget));
