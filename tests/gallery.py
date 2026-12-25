"""Galleria: le colonne cambiano con due dita, con la rotella e con i tasti + e −, senza spostare la foto guardata."""
import base64
import os

from playwright.sync_api import sync_playwright
from overlaps import route, run
from regression import URL, click, ready, serve

PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')
COLS = "getComputedStyle(document.querySelector('#list .media')).gridTemplateColumns.split(' ').length"
SAVED = "JSON.parse(localStorage['archivio.ui']||'{}').cols"
# Foto più vicina al punto tra le dita, e la sua distanza da lì.
NEAR = """([x,y,id])=>{const far=e=>{const r=e.getBoundingClientRect();return Math.hypot((r.left+r.right)/2-x,(r.top+r.bottom)/2-y)};
  const all=[...document.querySelectorAll('#list .media>.tile')],e=id?all.find(t=>t.dataset.id===id):all.sort((a,b)=>far(a)-far(b))[0],r=e.getBoundingClientRect();
  return [e.dataset.id,(r.top+r.bottom)/2]}"""


def pinch(page, touch, start, end, x=195, y=420):
    def send(kind, half):
        touch.send('Input.dispatchTouchEvent', dict(type=kind, touchPoints=[
            dict(x=x - half, y=y, id=1), dict(x=x + half, y=y, id=2)] if half else []))
    send('touchStart', start / 2)
    for i in range(1, 9):
        send('touchMove', (start + (end - start) * i / 8) / 2)
        page.wait_for_timeout(16)
    send('touchEnd', 0)
    page.wait_for_timeout(350)


def check_pinch(browser):
    context = browser.new_context(viewport=dict(width=390, height=844), has_touch=True, is_mobile=True, locale='it-IT')
    context.route('**/*', serve)
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(URL)
    ready(page)
    page.set_input_files('#fin', [dict(name=f'foto {i}.png', mimeType='image/png', buffer=PNG + bytes([i])) for i in range(120)])
    page.wait_for_function("document.querySelector('#list .d-media .num,#list [data-f2=media] .num')?.textContent==='120'")
    click(page, '#list [data-f2="media"]')
    page.wait_for_selector('#list .media')
    page.wait_for_timeout(500)
    touch = context.new_cdp_session(page)
    assert page.evaluate(COLS) == 3
    page.evaluate('scrollTo(0,1500)')
    page.wait_for_timeout(200)
    # Avvicinando le dita le colonne aumentano e la foto in mezzo resta lì.
    tile, y = page.evaluate(NEAR, [195, 420, None])
    pinch(page, touch, 200, 120)
    assert page.evaluate(COLS) == 5 and page.evaluate(SAVED) == 5
    assert abs(page.evaluate(NEAR, [195, 420, tile])[1] - y) < 2
    # Allontanandole diminuiscono; mai meno di 2 né più di 6.
    pinch(page, touch, 80, 380)
    assert page.evaluate(COLS) == 2
    pinch(page, touch, 380, 40)
    assert page.evaluate(COLS) == 6 and page.evaluate(SAVED) == 6
    # Un movimento piccolo non cambia niente e il gesto non apre né seleziona foto.
    pinch(page, touch, 200, 185)
    assert page.evaluate(COLS) == 6
    assert page.locator('#viewer').is_hidden() and page.locator('#list .sel').count() == 0
    assert page.evaluate('visualViewport.scale') == 1
    page.reload()
    ready(page)
    click(page, '#list [data-f2="media"]')
    page.wait_for_selector('#list .media')
    assert page.evaluate(COLS) == 6
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    # Un dito solo scorre come sempre.
    before = page.evaluate('scrollY')
    touch.send('Input.synthesizeScrollGesture', dict(x=195, y=600, yDistance=-300, speed=1500))
    assert page.evaluate('scrollY') > before + 200
    assert not errors, errors
    context.close()


def check_steady(browser):
    # Due cambi di seguito, anche con il primo ancora in movimento o in un gesto lento: la foto guardata non si sposta.
    page = browser.new_page(viewport=dict(width=390, height=844), locale='it-IT')
    page.route('**/*', route)
    page.goto(URL)
    ready(page)
    page.set_input_files('#fin', [dict(name=f'foto {i}.png', mimeType='image/png', buffer=PNG + bytes([i])) for i in range(120)])
    page.wait_for_function("run('items.size===120&&!IMPORTING')")
    run(page, "goView('media')")
    page.wait_for_timeout(500)
    for gap in (0, 50, 120, 200, 450):
        run(page, '(UI.cols=3,uiApply(UI),colsAt=null,0)')
        page.evaluate('scrollTo(0,1730)')
        page.wait_for_timeout(300)
        tile, y = page.evaluate(NEAR, [195, 420, None])
        page.evaluate("async gap=>{run('setCols(4,195,420,true)');await new Promise(r=>setTimeout(r,gap));run('setCols(5,195,420,true)')}", gap)
        page.wait_for_timeout(330)
        moved = page.evaluate(NEAR, [195, 420, tile])[1] - y
        assert abs(moved) < 2, (gap, moved)
    page.close()


def check_desktop(browser):
    page = browser.new_page(viewport=dict(width=1200, height=800), locale='it-IT')
    page.route('**/*', serve)
    page.goto(URL)
    ready(page)
    page.set_input_files('#fin', [dict(name=f'foto {i}.png', mimeType='image/png', buffer=PNG + bytes([i])) for i in range(30)])
    page.wait_for_function("document.querySelector('#list [data-f2=media] .num')?.textContent==='30'")
    click(page, '#list [data-f2="media"]')
    page.wait_for_selector('#list .media')
    assert page.evaluate(COLS) == 5      # schermo largo: due in più
    page.keyboard.press('-')
    assert page.evaluate(COLS) == 6 and page.evaluate(SAVED) == 4
    page.keyboard.press('+')
    assert page.evaluate(COLS) == 5
    page.mouse.move(600, 400)
    page.keyboard.down('Control')
    page.mouse.wheel(0, 40)
    page.keyboard.up('Control')
    page.wait_for_function(COLS + '===6')
    # Mentre si scrive o con un pannello aperto i tasti restano di chi scrive.
    click(page, '#bSearch')
    page.fill('#sq', '')
    page.keyboard.type('+')
    assert page.input_value('#sq') == '+' and page.evaluate(SAVED) == 4
    page.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        check_steady(browser)
        check_pinch(browser)
        check_desktop(browser)
        browser.close()
    print('check_gallery OK')
