"""Movimento degli elenchi: chi resta scivola al suo posto, chi c'era già non rifà l'ingresso."""
import base64
import os
from flow import PHOTO
from regression import URL, click, new_note, ready, serve, sync_playwright

# Registra ogni animazione avviata: nome, elemento e, per gli scivolamenti, lo spostamento iniziale.
SPY = """()=>{window.ran=[];window.glides=[];window.smooth=[];
  const who=e=>e.dataset?.id||e.dataset?.sw||e.className;
  document.addEventListener('animationstart',e=>ran.push([e.animationName,who(e.target),e.elapsedTime]),true);
  const go=Element.prototype.animate;
  Element.prototype.animate=function(k,o){if(k[0]?.translate)glides.push([who(this),k[0].translate]);return go.call(this,k,o)};
  const to=window.scrollTo;window.scrollTo=function(o,y){if(o?.behavior)smooth.push(o.behavior);return to.apply(window,arguments)}}"""


def photos(page, first, count):
    if not first:
        page.evaluate("uiSet('home.photos',true)")
    page.set_input_files('#fin', [dict(name=f'f{n}.jpg', mimeType='image/jpeg',
                                       buffer=base64.b64decode(page.evaluate(PHOTO, n)))
                                  for n in range(first, first + count)])
    page.wait_for_function("n=>document.querySelectorAll('#list .tile[data-id]').length===n", arg=first + count)
    page.wait_for_function("!document.querySelector('#toast').classList.contains('prog')")


def reset(page):
    page.wait_for_timeout(350)
    page.evaluate('()=>{ran.length=glides.length=smooth.length=0}')


def go(page, selector):
    if page.locator('#bHome').is_visible():
        click(page, '#bHome')
    click(page, selector)
    page.wait_for_timeout(700)


def ids_of(page):
    return page.locator('#list .tile[data-id]').evaluate_all('l=>l.map(e=>e.dataset.id)')


def remove_first(page):
    """Elimina la prima foto dalla selezione, come fa l'utente."""
    page.locator('#list .tile[data-id]').first.press('Space')
    page.wait_for_selector('#selbar', state='visible')
    reset(page)
    click(page, '#sMore')
    click(page, '#sDel')


def check_import(page):
    photos(page, 0, 4)
    page.wait_for_timeout(700)
    # Ogni foto entra una volta: gli altri disegni la trovano a metà ingresso o già arrivata.
    pops = page.evaluate("ran.filter(r=>r[0]==='pop'&&r[2]===0).map(r=>r[1])")
    seen = page.evaluate("[...new Set(ran.filter(r=>r[0]==='pop').map(r=>r[1]))].filter(id=>document.querySelector('#list .tile[data-id=\"'+id+'\"]')).length")
    assert seen == 4 and len(pops) == len(set(pops)), (seen, pops)


def check_glide(page):
    # Tolta la prima foto, le altre scivolano di un posto e lei sfuma; annullando rientra solo lei.
    go(page, '.d-media')
    ids = ids_of(page)
    page.evaluate("()=>{window.left=0;new MutationObserver(m=>m.forEach(x=>x.addedNodes.forEach(n=>{if(n.className==='leaving')left+=n.children.length}))).observe(document.querySelector('#list'),{childList:true})}")
    remove_first(page)
    page.wait_for_function('document.querySelectorAll("#list .tile[data-id]").length===3')
    assert set(ids[1:]) <= {g[0] for g in page.evaluate('glides')} and page.evaluate('left') == 1
    page.wait_for_timeout(300)
    assert page.locator('#list .leaving').count() == 0
    reset(page)
    page.click('#tu')
    page.wait_for_function('document.querySelectorAll("#list .tile[data-id]").length===4')
    page.wait_for_timeout(700)
    assert {r[1] for r in page.evaluate("ran.filter(r=>r[0]==='pop')")} == {ids[0]}
    assert set(ids[1:]) <= {g[0] for g in page.evaluate('glides')}


# Stato della scelta a ogni disegno, dal primo dopo il tocco.
PICK = """async sort=>{const out=[],t=performance.now();
  document.querySelector('#list .sortbar [data-sort="'+sort+'"]').click();
  while(performance.now()-t<600){await new Promise(requestAnimationFrame);
    const bar=document.querySelector('#list .sortbar');
    out.push({veil:!!bar.querySelector('.pickveil'),bg:getComputedStyle(bar.querySelector('.on')).backgroundColor})}
  return out}"""


def check_sort(page):
    # L'ordine inverso sposta le foto, senza cascata; il velo della scelta scivola su Peso.
    reset(page)
    first = ids_of(page)
    click(page, '#list .sortbar .on')
    assert ids_of(page) == first[::-1] and page.evaluate('glides.length') >= 4
    assert not page.evaluate("document.querySelector('#list').classList.contains('enter')")
    click(page, '#list .sortbar button:not(.on)')
    page.wait_for_selector('#list .sortbar.picking .pickveil', state='attached')
    page.wait_for_function("!document.querySelector('.pickveil,.picking')")
    # Un bagliore solo: in ogni fotogramma la scelta è accesa, dal velo o dal pulsante, mai spenta o in dissolvenza.
    for sort, slides in [('date', True), ('date', False)]:
        frames = page.evaluate(PICK, sort)
        assert all(f['veil'] or f['bg'] == frames[-1]['bg'] for f in frames), frames
        assert frames[0]['veil'] == slides and any(f['veil'] for f in frames) == slides, frames


def check_progress(page):
    # L'anello passa per i valori intermedi.
    mid, end = page.evaluate("""async()=>{
      const e=document.body.appendChild(Object.assign(document.createElement('i'),{className:'ring'})),read=()=>+getComputedStyle(e).getPropertyValue('--p'),wait=ms=>new Promise(r=>setTimeout(r,ms));
      e.style.setProperty('--p',.1);await wait(400);e.style.setProperty('--p',.9);await wait(60);const mid=read();await wait(400);const end=read();e.remove();return [mid,end]}""")
    assert .1 < mid < .9 and abs(end - .9) < .001, (mid, end)
    # Percentuale nella pillola: solo durante il lavoro, senza entrare nel testo dell'avviso; alla fine un cerchio con la spunta e poi il risultato.
    page.evaluate("()=>{toast('Aggiungo 3 di 4…',null,0);tprog(.42)}")
    page.wait_for_timeout(600)
    seen = page.evaluate("""()=>[document.querySelector('#toast').textContent,getComputedStyle(document.querySelector('.toast .pct')).display,
      ...[...document.querySelectorAll('.toast .pct>i')].map(i=>i.offsetWidth?Math.round(-new DOMMatrix(getComputedStyle(i.firstChild).transform).f/24):null)]""")
    assert seen == ['Aggiungo 3 di 4…Annulla', 'flex', None, 4, 2], seen
    page.evaluate("()=>toastDone('4 file aggiunti',()=>{},4000,'Mostra')")
    page.wait_for_timeout(650)
    box = page.locator('#toast').bounding_box()
    assert abs(box['width'] - 56) < 3 and abs(box['height'] - 56) < 3 and page.inner_text('#tm') == '4 file aggiunti', box
    # Un avviso nuovo interrompe la spunta.
    page.evaluate("toast('Altro avviso')")
    assert page.locator('#toast').evaluate("e=>!e.classList.contains('morph')&&!e.getAnimations().some(a=>!(a instanceof CSSTransition))") and page.locator('#toast').bounding_box()['width'] > 100
    page.evaluate("()=>{hideToast();document.querySelector('#toast').classList.remove('prog')}")


SWIPE = """async xs=>{const el=document.querySelector('#vBody'),vw=document.querySelector('#viewer'),out=[];
  const send=(type,x)=>el.dispatchEvent(new TouchEvent(type,{touches:x==null?[]:[new Touch({identifier:1,target:el,clientX:x,clientY:400})],bubbles:true,cancelable:true}));
  const at=()=>new DOMMatrix(getComputedStyle(vw).transform).e;
  send('touchstart',xs[0]);
  for(const x of xs.slice(1)){send('touchmove',x);out.push([at(),getComputedStyle(vw).opacity]);await new Promise(r=>setTimeout(r,16))}
  send('touchend');const t=performance.now();const run=[];
  while(!vw.hidden&&performance.now()-t<600){await new Promise(requestAnimationFrame);if(!vw.hidden)run.push([Math.round(performance.now()-t),Math.round(at())])}
  return {out,run,hidden:vw.hidden,ms:performance.now()-t,left:[vw.className,vw.style.transform,vw.style.pointerEvents]}}"""


def check_swipe_out(page):
    # Il file segue il dito senza scatti né dissolvenze e, uscito, lascia subito l'elenco.
    go(page, '.d-media')
    def swipe(xs):
        page.locator('#list .tile').first.click()
        page.wait_for_selector('#viewer img')
        page.wait_for_timeout(500)
        return page.evaluate(SWIPE, xs)
    fast = swipe([5, 20, 50, 80, 110, 140, 170])
    assert [round(x) for x, _ in fast['out']] == [0, 30, 60, 90, 120, 150] and {o for _, o in fast['out']} == {'1'}, fast
    assert fast['hidden'] and fast['ms'] < 400, fast
    # Dopo il rilascio prosegue in avanti, passando per molte posizioni.
    path = [x for _, x in fast['run']]
    assert path == sorted(path) and len(set(path)) >= 5 and path[-1] > 300, fast
    assert fast['left'] == ['viewer', '', ''], fast
    # Oltre metà strada, ma il dito torna indietro: resta aperto e a posto.
    back = swipe([5, 20, 100, 200, 260, 230, 200, 170])
    assert not back['hidden'] and back['run'][-1][1] == 0 and 'back' not in back['left'][0] and back['left'][1:] == ['', ''], back
    # Un tocco sul bordo senza trascinare non lascia nulla.
    tap = page.evaluate(SWIPE, [5, 8])
    assert not tap['hidden'] and 'back' not in tap['left'][0] and tap['left'][1:] == ['', ''], tap
    click(page, '#vClose')
    page.wait_for_selector('#viewer', state='hidden')


def check_still(page):
    # Movimenti spento: stessi risultati, nessuno spostamento.
    go(page, '.d-media')
    click(page, '#bSet')
    click(page, '#motionT')
    page.wait_for_function("document.documentElement.classList.contains('rm')")
    click(page, '#setDone')
    page.wait_for_timeout(500)
    page.evaluate('smooth.length=0')
    photos(page, 4, 1)
    remove_first(page)
    page.wait_for_function('document.querySelectorAll("#list .tile[data-id]").length===4')
    assert page.evaluate('glides.length') == 0 and page.locator('#list .leaving').count() == 0
    assert 'smooth' not in page.evaluate('smooth')


def check_added(page):
    # L'avviso di fine importazione porta ai file nuovi e li segnala, anche dopo un nuovo disegno.
    marked = "[...document.querySelectorAll('#list .fresh')].map(e=>e.closest('[data-sw]')?.querySelector('.row').innerText||'foto')"
    seen = "[...document.querySelectorAll('#list .fresh')].some(e=>{const r=e.getBoundingClientRect();return r.height>0&&r.top>0&&r.bottom<innerHeight})"
    title = "document.querySelector('.ttl2').textContent"

    def add(*names):
        page.set_input_files('#fin', [dict(name=n, mimeType='application/octet-stream', buffer=n.encode()) if n.endswith('.bin') else
                                      dict(name=n, mimeType='image/jpeg', buffer=base64.b64decode(page.evaluate(PHOTO, 60 + len(n)))) for n in names])
        page.wait_for_selector('#tm.go')

    def gone():
        page.wait_for_function("!document.querySelector('.fresh')", timeout=4000)
    page.evaluate("document.documentElement.classList.remove('rm')")  # lasciato da check_still
    if page.locator('#bHome').is_visible():
        click(page, '#bHome')
    add(*[f'v{n:02}.bin' for n in range(30)])
    page.click('#tm')
    assert page.evaluate(title) == 'File' and len(page.evaluate(marked)) == 30 and page.evaluate(seen)
    assert not page.evaluate("document.querySelector('#toast').classList.contains('on')")
    gone()
    # Ordine per nome: il file nuovo sta in fondo, la pagina scorre fino a lui.
    click(page, '#list .sortbar [data-sort="name"]')
    add('zz.bin')
    page.click('#tm')
    assert 'zz' in page.evaluate(marked)[0] and page.evaluate(seen) and page.evaluate('scrollY') > 500, (page.evaluate(marked), page.evaluate('scrollY'))
    assert page.evaluate("()=>{const old=document.querySelector('.fresh');document.querySelector('#list .sortbar [data-sort=\"name\"]').click();const now=[...document.querySelectorAll('#list .fresh')].filter(e=>!e.closest('.leaving'));return now.length===1&&now[0]!==old}")
    gone()
    # Tipi diversi: Tutto. Trascinando l'avviso verso il basso non si apre nulla.
    click(page, '#bHome')
    add('misto.bin', 'mista.jpg')
    page.click('#tm')
    assert page.evaluate(title) == 'Tutto' and len(page.evaluate(marked)) == 2
    # Due importazioni ravvicinate: si segnala solo l'ultima.
    add('dopo.bin')
    page.click('#tm')
    assert len(page.evaluate(marked)) == 1
    gone()
    click(page, '#bHome')
    add('giu.bin')
    box = page.locator('#tm').bounding_box()
    page.mouse.move(box['x'] + 5, box['y'] + 5)
    page.mouse.down()
    page.mouse.move(box['x'] + 5, box['y'] + 60, steps=4)
    page.mouse.up()
    page.wait_for_timeout(300)
    assert not page.locator('.fresh').count() and page.locator('#bHome').is_hidden()


def check_select(page):
    """Tenendo premuto la foto si stringe una volta sola e resta così; il testo delle righe non si sposta."""
    page.set_input_files('#fin', [dict(name='Contratto di locazione.xyz', mimeType='application/octet-stream', buffer=b'x')])
    go(page, '#list [data-f2="media"]')
    tile = page.locator('#list .tile[data-id]').nth(1)
    fid = tile.get_attribute('data-id')
    box = tile.bounding_box()
    page.evaluate("""id=>{window.sizes=[];const f=()=>{const e=document.querySelector('#list .tile[data-id="'+id+'"]');
      if(e)sizes.push(e.getBoundingClientRect().width);window.sizing=requestAnimationFrame(f)};f()}""", fid)
    page.mouse.move(box['x'] + 40, box['y'] + 40)
    page.mouse.down()
    page.locator('#selbar').wait_for()
    page.wait_for_timeout(100)
    page.mouse.up()
    page.wait_for_timeout(500)
    sizes = page.evaluate('()=>{cancelAnimationFrame(sizing);return sizes}')
    assert all(b <= a + .01 for a, b in zip(sizes, sizes[1:])) and sizes[-1] < sizes[0] * .93, sizes
    # Uscita: i cerchietti sfumano; riselezionando subito ci sono tutti e restano.
    page.evaluate("endSel()")
    assert page.locator('#list .mkout').count() > 1
    page.evaluate('id=>startSel(id)', fid)
    page.wait_for_timeout(500)
    assert page.locator('#list .mkout').count() == 0
    assert page.locator('#list .tile .mk').count() == page.locator('#list .tile[data-id]').count()
    page.evaluate("endSel()")
    page.wait_for_function("!document.querySelector('#list .mk')")
    go(page, '#list [data-f2="file"]')
    width = "()=>document.querySelector('#list .row[data-id] .rt').getBoundingClientRect().width"
    before = page.evaluate(width)
    page.evaluate("startSel(document.querySelector('#list .row[data-id]').dataset.id)")
    page.wait_for_timeout(400)
    assert abs(page.evaluate(width) - before) < .5
    page.evaluate("endSel()")
    # Con nomi su due righe un nuovo disegno non sposta le altre righe.
    page.set_input_files('#fin', [dict(name=f'Contratto di locazione dell appartamento {n}.xyz', mimeType='application/octet-stream',
                                       buffer=b'y%d' % n) for n in range(4)])
    page.wait_for_function("document.querySelectorAll('#list .row[data-id]').length>=5")
    page.wait_for_timeout(900)
    reset(page)
    page.evaluate("startSel(document.querySelector('#list .row[data-id]').dataset.id)")
    page.wait_for_timeout(400)
    page.evaluate("endSel()")
    assert page.evaluate('glides') == []
    # Riprendi: la spunta resta dentro l'angolo tondo della scheda scelta, che è più piccola.
    click(page, '#bHome')
    page.evaluate("id=>{localStorage.setItem('archivio.resume',JSON.stringify([id]));render();startSel(id)}", fid)
    page.wait_for_timeout(500)
    gap = page.evaluate("""()=>{const c=document.querySelector('#list .fcard.sel'),t=c.querySelector('.fth').getBoundingClientRect(),
      m=c.querySelector('.mk').getBoundingClientRect(),r=24*t.width/104,x=m.left+m.width/2-(t.right-r),y=t.top+r-(m.top+m.height/2);
      return r-Math.hypot(Math.max(0,x),Math.max(0,y))-m.width/2}""")
    assert gap > 2.5, gap
    page.evaluate("endSel()")


def check_star(page):
    """La stella si riempie solo dopo un tocco, non passando a un altro file."""
    page.evaluate("document.documentElement.classList.remove('rm')")
    go(page, '#list [data-f2="media"]')
    page.locator('#list .tile[data-id]').first.click()
    page.wait_for_selector('#viewer img')
    page.wait_for_timeout(500)
    # Livello presente subito dopo il tocco: scintille, stato e, alla fine, nessun resto.
    tap = """async sel=>{const b=document.querySelector(sel),on=b.classList.contains('faved');b.click();
      const t=performance.now();while(b.classList.contains('faved')===on&&performance.now()-t<3000)await new Promise(r=>setTimeout(r,1));
      return [b.querySelectorAll('.favfx').length,b.querySelectorAll('.spark').length,b.classList.contains('faved'),b.getAttribute('aria-pressed')]}"""
    clean = "!document.querySelector('.favfx,.favgo')"
    assert page.evaluate(tap, '#vFav') == [1, 8, True, 'true']
    # Durante l'effetto si passa a un altro file: il nuovo non lo eredita. Tornando alla preferita non riparte.
    page.keyboard.press("ArrowRight")
    page.wait_for_function("!document.querySelector('#vFav').classList.contains('faved')")
    assert page.evaluate(clean)
    page.wait_for_timeout(500)
    page.keyboard.press("ArrowLeft")
    page.wait_for_function("document.querySelector('#vFav').classList.contains('faved')")
    assert page.evaluate(clean)
    page.wait_for_timeout(500)
    # Togliendola nessuna scintilla; un secondo tocco a metà non lascia due livelli.
    assert page.evaluate(tap, '#vFav') == [1, 0, False, 'false']
    assert page.evaluate(tap, '#vFav') == [1, 8, True, 'true']
    page.wait_for_function(clean)
    page.evaluate("document.documentElement.classList.add('rm')")
    assert page.evaluate(tap, '#vFav') == [0, 0, False, 'false']
    page.evaluate("document.documentElement.classList.remove('rm')")
    click(page, '#vClose')
    page.wait_for_selector('#viewer', state='hidden')
    new_note(page)
    page.fill('#nbody', 'Nota con stella')
    click(page, '#nDone')
    page.wait_for_function("document.querySelector('#nbFav').offsetWidth||document.querySelector('#note').hidden")
    if page.locator('#note').is_hidden():
        go(page, '#list [data-f2="all"]')
        page.locator('#list [data-note]').first.click()
    page.wait_for_selector('#nbFav', state='visible')
    page.wait_for_timeout(400)
    assert page.evaluate(tap, '#nbFav') == [1, 8, True, 'true']
    page.wait_for_function(clean)
    click(page, '#nClose')
    page.wait_for_selector('#note', state='hidden')


def check_digits(page):
    """Nella Home girano solo le cifre cambiate; testo e misure restano quelli veri e un nuovo disegno prosegue."""
    if page.locator('#bHome').is_visible():
        click(page, '#bHome')
    # Nove preferiti; gli altri si aggiungono e si tolgono dalla selezione, come fa l'utente.
    ids = page.evaluate("""async()=>{const db=await new Promise(r=>{const q=indexedDB.open('archivio');q.onsuccess=()=>r(q.result)});
      const tx=db.transaction('items','readwrite'),s=tx.objectStore('items');
      for(let n=0;n<12;n++)s.put({id:'cifra'+n,kind:'text',name:'cifra'+n+'.txt',size:5,text:'a',addedAt:Date.now()+n,...(n<9?{fav:n+1}:{})});
      const all=await new Promise(r=>{const q=s.getAll();q.onsuccess=()=>r(q.result)});
      for(const i of all)if(i.fav&&!i.id.startsWith('cifra')){delete i.fav;s.put(i)}
      await new Promise(r=>tx.oncomplete=r);db.close();return ['cifra9','cifra10','cifra11']}""")
    page.reload()
    ready(page)
    page.evaluate("document.documentElement.classList.remove('rm')")  # salvato da check_still
    page.wait_for_timeout(700)
    assert page.locator('#list .d-fav .num').inner_text() == '09' and page.locator('.roll').count() == 0
    look = """async ids=>{const num=()=>document.querySelector('#list .d-fav .num'),old=num().textContent;
      startSel(ids[0]);ids.slice(1).forEach(id=>toggleSel(id));document.querySelector('#sFav').click();
      const t=performance.now();while(num().textContent===old&&performance.now()-t<3000)await new Promise(r=>setTimeout(r,1));
      const n=num(),l=n.querySelector('.roll');if(!l)return {text:n.innerText};
      const y=e=>e.getAnimations().map(a=>a.effect.getKeyframes()).find(k=>k[0].opacity==='0')?.[0].transform||'',
        cells=[...l.children].map(e=>[e.dataset.c,e.getAnimations().length>0,y(e)]);
      const size=[n.offsetWidth,n.offsetHeight];n.classList.remove('rolling');l.remove();const bare=[n.offsetWidth,n.offsetHeight];n.append(l);n.classList.add('rolling');
      // un nuovo disegno a metà: stesso livello, stesse animazioni, nel numero nuovo
      const run=l.querySelector('i:last-child').getAnimations()[0],at=run.currentTime;render();
      const again=num();
      return {text:n.innerText,content:n.textContent,hidden:l.getAttribute('aria-hidden'),cells,same:size.join()===bare.join(),
        moved:again!==n&&again.querySelector('.roll')===l,goes:run.playState!=='idle'&&run.currentTime>=at,rolls:document.querySelectorAll('.d-fav .roll').length,
        others:document.querySelectorAll('#list .dcard:not(.d-fav) .roll').length}}"""
    done = "!document.querySelector('.roll,.rolling')"
    for text, ids_now, cells in [('10', ids[:1], {('0', 'in'), ('1', 'in'), ('9', 'out'), ('0', 'out')}),
                                 ('11', ids[1:2], {('1', 'still'), ('0', 'out'), ('1', 'in')})]:
        s = page.evaluate(look, ids_now)
        assert s['text'] == s['content'] == text and s['hidden'] == 'true' and s['same'], s
        assert s['moved'] and s['goes'] and s['rolls'] == 1 and s['others'] == 0, s
        assert {(c, 'still' if not moves else 'in' if y else 'out') for c, moves, y in s['cells']} == cells, s
        assert all(y in ('', 'translateY(60%)') for _, _, y in s['cells']), s
        page.wait_for_function(done)
    s = page.evaluate(look, ids[1:2])
    assert s['text'] == '10' and 'translateY(-60%)' in [y for _, _, y in s['cells']], s
    # Un altro cambio mentre girano: resta un livello solo e alla fine il numero è quello giusto.
    s = page.evaluate(look, ids[1:3])
    assert s['text'] == '12' and s['rolls'] == 1, s
    page.wait_for_function(done)
    page.evaluate("document.documentElement.classList.add('rm')")
    assert page.evaluate(look, ids[:1]) == {'text': '11'}
    page.evaluate("document.documentElement.classList.remove('rm')")



def check_section_digits(page):
    """Nella sezione il numero grande gira quando cambia; passando a un'altra sezione no."""
    page.evaluate("document.documentElement.classList.remove('rm')")
    look = """async act=>{const n=document.querySelector('#secNum .num'),old=n.textContent;act();
      const t=performance.now();while(n.textContent===old&&performance.now()-t<3000)await new Promise(r=>setTimeout(r,1));
      const l=n.querySelector('.roll');render();   // un nuovo disegno non toglie il livello
      return [+old,+n.textContent,n.innerText===n.textContent,!!l,n.querySelector('.roll')===l,
        l?[...l.children].filter(e=>e.getAnimations().length).length:0]}"""
    done = "!document.querySelector('.roll,.rolling')"
    go(page, '#list [data-f2="fav"]')
    assert page.locator('.roll').count() == 0
    toggle = look.replace('act();', "startSel(document.querySelector('#list [data-id]').dataset.id);document.querySelector('#sFav').click();")
    old, new, text, layer, kept, moving = page.evaluate(toggle)
    assert new == old - 1 and text and layer and kept and moving, (old, new, text, layer, kept, moving)
    page.wait_for_function(done)
    # Da una sezione all'altra il numero è un altro: compare intero.
    old, new, text, layer, _, _ = page.evaluate(look.replace('act();', "goView('every');"))
    assert old != new and text and not layer, (old, new, layer)
    # Durante il giro si cambia sezione: nessun resto.
    page.evaluate("goView('fav')")
    page.wait_for_timeout(300)
    page.evaluate(toggle)
    page.evaluate("goView('every')")
    assert page.evaluate(done)
    click(page, '#bHome')


def check_count_digits(page):
    """Nella barra della selezione girano solo le cifre cambiate; una selezione nuova parte dal numero intero."""
    go(page, '#list [data-f2="media"]')
    ids = ids_of(page)
    look = """()=>{const c=document.querySelector('#sCount'),n=c.querySelector('.cn'),l=c.querySelectorAll('.roll'),b=n&&n.getBoundingClientRect();
      return [c.textContent,l.length,l.length?[...l[0].children].filter(e=>e.getAnimations().length).length:0,
        l.length?Math.abs(l[0].lastChild.getBoundingClientRect().left-b.left)<1:true]}"""
    done = "!document.querySelector('.roll,.rolling')"
    page.evaluate('id=>startSel(id)', ids[0])
    assert page.evaluate(look) == ['1 scelto', 0, 0, True]
    page.evaluate('id=>toggleSel(id)', ids[1])
    assert page.evaluate(look) == ['2 scelti', 1, 2, True], page.evaluate(look)
    page.evaluate('id=>toggleSel(id)', ids[2])   # un altro tocco mentre gira
    assert page.evaluate(look)[:2] == ['3 scelti', 1]
    page.wait_for_function(done)
    assert page.evaluate(look) == ['3 scelti', 0, 0, True]
    page.evaluate('id=>toggleSel(id)', ids[2])
    page.evaluate('ids=>ids.forEach(toggleSel)', ids[:2])
    assert page.evaluate(look) == ['Seleziona', 0, 0, True]
    page.evaluate('ids=>ids.forEach(toggleSel)', ids[:2])
    # Uscendo mentre gira, la selezione dopo non ne porta traccia.
    page.evaluate('id=>{endSel();startSel(id)}', ids[0])
    assert page.evaluate(look) == ['1 scelto', 0, 0, True]
    page.evaluate("document.documentElement.classList.add('rm')")
    page.evaluate('id=>toggleSel(id)', ids[1])
    assert page.evaluate(look) == ['2 scelti', 0, 0, True]
    page.evaluate("()=>{document.documentElement.classList.remove('rm');endSel()}")
    page.wait_for_timeout(700)


CHECKS = [check_import, check_glide, check_sort, check_progress, check_swipe_out, check_still, check_added, check_select, check_star, check_digits, check_section_digits, check_count_digits]

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        page = browser.new_page(locale='it-IT', viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
        page.route('**/*', serve)
        page.set_default_timeout(8000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(URL)
        ready(page)
        page.evaluate(SPY)
        for check in CHECKS:
            check(page)
            print(check.__name__, 'OK')
        assert not errors, errors
        browser.close()
