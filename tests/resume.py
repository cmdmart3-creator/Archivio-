"""Riprendi: al ritorno dal file è già in ordine, senza movimenti, e le file orizzontali non saltano."""
import base64
import os
from flow import PHOTO
from regression import URL, ready, serve, sync_playwright

# Scorrimento e posizione delle schede a ogni fotogramma, mentre si esegue un'azione; tiene solo i cambiamenti.
TRACE = """act=>new Promise(done=>{const out=[],t0=performance.now();eval(act);
  const f=()=>{const s=document.querySelector('#list .favs');
    out.push([Math.round(s.scrollLeft),...[...s.children].slice(0,4).map(e=>e.dataset.id+'@'+Math.round(e.getBoundingClientRect().left))].join(' '));
    performance.now()-t0<800?requestAnimationFrame(f):done(out.filter((x,i)=>x!==out[i-1]))};requestAnimationFrame(f)})"""
TOUCH = """const l=document.querySelector('#vBody'),ev=(k,x,y)=>{const t=new Touch({identifier:1,target:l,clientX:x,clientY:y});
  l.dispatchEvent(new TouchEvent(k,{bubbles:true,cancelable:true,touches:k==='touchend'?[]:[t],changedTouches:[t]}))};"""
SWIPE = TOUCH + "ev('touchstart',5,500);for(const x of [30,90,160,240])ev('touchmove',x,500);ev('touchend',240,500)"
IDS = "[...document.querySelectorAll('#list .favs [data-id]')].map(e=>e.dataset.id)"


def set_resume(page, ids):
    page.evaluate("i=>localStorage.setItem('archivio.resume',JSON.stringify(i))", ids)


def open_card(page, n):
    page.locator('#list .favs .fcard').nth(n).click()
    page.wait_for_selector('#viewer:not([hidden])')
    page.wait_for_timeout(450)


def check_resume(page):
    page.set_input_files('#fin', [dict(name=f'd{n}.txt', mimeType='text/plain', buffer=b'testo %d' % n) for n in range(7)])
    page.wait_for_function("document.querySelectorAll('#list .group [data-id]').length===7")
    ids = page.evaluate("[...document.querySelectorAll('#list .group [data-id]')].map(e=>e.dataset.id)")
    set_resume(page, ids)
    page.reload()
    ready(page)
    # Swipe, X e trascinamento: appena il file si scosta l'ordine nuovo è già lì, e da quel momento niente si muove.
    for close in (SWIPE, "document.querySelector('#vClose').click()"):
        was = page.evaluate(IDS)
        open_card(page, 2)
        seen = page.evaluate(TRACE, close)
        assert len(seen) == 1 and seen[0].startswith('0 '), seen
        assert page.evaluate(IDS) == [was[2], *was[:2], *was[3:]]
        assert page.locator('#viewer').is_hidden()
    # Un gesto annullato non perde l'aggiornamento e lascia il file aperto.
    was = page.evaluate(IDS)
    open_card(page, 1)
    page.evaluate(TOUCH + "ev('touchstart',5,500);for(const x of [30,60,30,8])ev('touchmove',x,500);ev('touchend',8,500)")
    page.wait_for_timeout(500)
    assert page.locator('#viewer').is_visible() and page.evaluate(IDS)[0] == was[1]
    page.click('#vClose')
    page.wait_for_selector('#viewer', state='hidden')
    # Se le schede scivolano per un altro motivo, la fila non le insegue: lo scorrimento resta dov'è.
    page.evaluate("document.querySelector('#list .favs').scrollLeft=0")
    was = page.evaluate(IDS)
    set_resume(page, [was[2], *was[:2], *was[3:]])
    seen = page.evaluate(TRACE, 'render()')
    assert len(seen) > 3 and all(f.startswith('0 ') for f in seen), seen
    assert page.evaluate("document.querySelector('#list .favs').style.scrollSnapType") == ''
    # Un nuovo disegno senza file nuovi in testa non riporta la fila all'inizio.
    page.evaluate("document.querySelector('#list .favs').scrollLeft=228")
    page.wait_for_timeout(300)
    seen = page.evaluate(TRACE, 'render()')
    assert len(seen) == 1 and seen[0].startswith('228 '), seen


def check_photo(page):
    # Una foto aperta da Media recenti torna alla sua miniatura, non a quella di Riprendi, e la fila resta dov'era.
    page.evaluate("uiSet('home.photos',true)")
    page.set_input_files('#fin', [dict(name=f'f{n}.jpg', mimeType='image/jpeg',
                                       buffer=base64.b64decode(page.evaluate(PHOTO, n))) for n in range(7)])
    page.wait_for_function("document.querySelectorAll('#list .pstrip .tile[data-id] img').length===7")
    page.wait_for_function("!document.querySelector('#toast').classList.contains('prog')")
    page.evaluate("document.querySelector('#list .pstrip').scrollLeft=264")
    page.wait_for_timeout(300)
    tile = page.locator('#list .pstrip .tile').nth(3)
    pic, left = tile.get_attribute('data-id'), page.evaluate("document.querySelector('#list .pstrip').scrollLeft")
    assert left > 200
    tile.click()
    page.wait_for_selector('#viewer img')
    page.wait_for_timeout(600)
    hidden = page.evaluate("""()=>{document.querySelector('#vClose').click();
      return [...document.querySelectorAll('#list [style*="visibility"]')].map(e=>[e.className.split(' ')[0],e.closest('[data-id]').dataset.id])}""")
    assert hidden == [['tile', pic]], hidden
    page.wait_for_selector('#viewer', state='hidden')
    assert page.evaluate(IDS)[0] == pic
    assert page.evaluate("document.querySelector('#list .pstrip').scrollLeft") == left


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        page = browser.new_context(locale='it-IT', viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True,
                                   reduced_motion='no-preference').new_page()
        page.route('**/*', serve)
        page.set_default_timeout(8000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(URL)
        ready(page)
        check_resume(page)
        check_photo(page)
        assert not errors, errors
        print('check_resume OK')
        browser.close()
