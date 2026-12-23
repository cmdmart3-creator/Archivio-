"""Movimento degli elenchi: chi resta scivola al suo posto, chi c'era già non rifà l'ingresso."""
import base64
import os
from flow import PHOTO
from regression import URL, click, ready, serve, sync_playwright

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
    # Le barre passano per i valori intermedi.
    for prop, pseudo, make in [('--tp', '::after', "document.querySelector('#toast')"),
                               ('--p', None, "document.body.appendChild(Object.assign(document.createElement('i'),{className:'ring'}))")]:
        mid, end = page.evaluate("""async([prop,pseudo,make])=>{
          const e=eval(make),read=()=>+getComputedStyle(e,pseudo).getPropertyValue(prop),wait=ms=>new Promise(r=>setTimeout(r,ms));
          e.classList.add('prog','on');e.style.setProperty(prop,.1);await wait(400);
          e.style.setProperty(prop,.9);await wait(60);const mid=read();await wait(400);const end=read();
          e.classList.remove('prog','on');e.style.removeProperty(prop);if(prop==='--p')e.remove();return [mid,end]}""", [prop, pseudo, make])
        assert .1 < mid < .9 and abs(end - .9) < .001, (prop, mid, end)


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
    # Movimenti su Ridotti: stessi risultati, nessuno spostamento.
    go(page, '.d-media')
    click(page, '#bSet')
    click(page, '#bInfoSet')
    click(page, '#pInfo .seg[data-k="rm"] [data-v="on"]')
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


CHECKS = [check_import, check_glide, check_sort, check_progress, check_swipe_out, check_still, check_added, check_select]

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        page = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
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
