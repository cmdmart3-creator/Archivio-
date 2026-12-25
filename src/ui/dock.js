/* Menu «Altre azioni» delle barre a capsula. Si chiude toccando fuori, con Esc o dopo una scelta. */
const DOCK_MENUS=new Set();
function dockMenu(btn,menu,onOpen,tap=true){
  // Una voce può essere nascosta anche dal foglio di stile, secondo la larghezza.
  const seen=()=>[...menu.querySelectorAll('button:not([hidden])')].filter(b=>b.getClientRects().length);
  const m={at:0,
    get isOpen(){return menu.hidden===false},
    open(focus){
      if(onOpen?.()===false)return;
      for(const o of DOCK_MENUS)if(o!==m)o.close();
      menu.hidden=false;btn.setAttribute('aria-expanded','true');
      if(focus)seen()[0]?.focus({preventScroll:true})
    },
    close(){if(menu.hidden!==false)return;menu.hidden=true;m.at=Date.now();btn.setAttribute('aria-expanded','false')}
  };
  if(tap)btn.addEventListener('click',e=>m.isOpen?m.close():m.open(e.detail===0));
  menu.addEventListener('click',e=>{if(e.target.closest('button'))m.close()});
  menu.addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();m.close();btn.focus()}
    else if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();e.stopPropagation();
      const bs=seen(),i=bs.indexOf(document.activeElement);
      bs[(i+(e.key==='ArrowDown'?1:-1)+bs.length)%bs.length]?.focus()
    }
  });
  DOCK_MENUS.add(m);return m
}
function dockMenuClose(){let any=false;for(const m of DOCK_MENUS)if(m.isOpen){m.close();any=true}return any}
document.addEventListener('pointerdown',e=>{if(!e.target.closest?.('.dockmenu,[aria-haspopup=menu]'))dockMenuClose()},true);
