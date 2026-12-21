"""Continuità dei movimenti: foto dalla miniatura, sezioni, ricerca, selezione e pagine delle Impostazioni."""
import base64
import os
from regression import URL, click, ready, serve, sync_playwright

PHOTO = """n=>{const c=document.createElement('canvas');c.width=300;c.height=200;const x=c.getContext('2d');
  x.fillStyle=`hsl(${n*50} 70% 50%)`;x.fillRect(0,0,300,200);return c.toDataURL('image/jpeg').split(',')[1]}"""
HIDDEN = "document.querySelectorAll('#list [style*=\"visibility\"]').length"


def add_photos(page):
    page.set_input_files('#fin', [dict(name=f'f{n}.jpg', mimeType='image/jpeg',
                                       buffer=base64.b64decode(page.evaluate(PHOTO, n))) for n in range(3)])
    page.wait_for_function("document.querySelectorAll('#list .tile[data-id] img').length===3")
    page.wait_for_function("!document.querySelector('#toast').classList.contains('prog')")


def check_viewer_flow(page, moves=True):
    page.locator('#list .tile').first.click()
    page.wait_for_selector('#viewer img')
    assert page.evaluate("document.querySelector('#viewer').classList.contains('morph')") == moves
    page.wait_for_function(HIDDEN + '===0')
    click(page, '#vClose')
    page.wait_for_selector('#viewer', state='hidden')
    assert page.evaluate(HIDDEN) == 0
    assert page.locator('#viewer.morph').count() == 0


def check_flow(page):
    # Primo avvio: i pulsanti dell'invito aprono le azioni vere.
    page.click('.hero [data-hero="bNote"]')
    page.wait_for_selector('#nbody')
    page.keyboard.press('Escape')
    page.wait_for_selector('#note', state='hidden')
    add_photos(page)
    assert page.locator('.hero').count() == 0
    check_viewer_flow(page)

    # Avanti e indietro hanno versi opposti e non allargano la pagina.
    click(page, '#list .d-media')
    assert page.locator('#list.fwd').count() == 1
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.click('#bHome')
    assert page.locator('#list.back').count() == 1
    for opener, title in [('#bCal', 'Calendario'), ('#bArc', 'Archiviati')]:
        click(page, opener)
        assert page.inner_text('.ttl2') == title and page.locator('.hb').is_hidden()
        page.click('#bHome')
        assert page.inner_text('.ttl2') == 'Archivio' and page.locator('.hb').is_visible()

    # La copia della capsula sparisce e il pulsante vero torna visibile, anche chiudendo subito.
    page.click('#bSearch')
    page.keyboard.press('Escape')
    page.wait_for_selector('#search', state='hidden')
    page.wait_for_selector('.pillfly', state='detached')
    assert page.locator('#bSearch').is_visible()

    page.locator('#list .tile').first.press('Space')
    page.click('#sAll')
    assert page.inner_text('#sCount') == '3 scelti' and page.inner_text('#sAll') == 'Nessuno'
    page.click('#sAll')
    assert page.inner_text('#sAll') == 'Tutti'
    page.click('#sCancel')

    # Un solo materiale per tutto ciò che sta sopra la pagina.
    tints = page.evaluate("""()=>['#bNote','#selbar','#sMenu','#search .ss','#note .ss','#settings','#pArchive','#custom','#toast','#noteAttMenu','#healthDialog','#pdfTools']
      .map(s=>getComputedStyle(document.querySelector(s)).backgroundColor)""")
    assert len(set(tints)) == 1 and '0.72' in tints[0], tints
    cards = page.evaluate("[...document.querySelectorAll('#list .dcard')].map(x=>getComputedStyle(x).backgroundColor)")
    assert set(cards) == {'rgb(26, 26, 29)'}, cards

    # Sotto una sottopagina la prima schermata sparisce; chiudendo torna.
    opacity = "getComputedStyle(document.querySelector('#settings')).opacity"
    page.click('#bSet')
    page.wait_for_selector('#settings.on')
    for opener in ['#bArchiveSet', '#bCustom']:
        click(page, opener)
        page.wait_for_function(opacity + "==='0'")
        page.keyboard.press('Escape')
        page.wait_for_function(opacity + "==='1'")
    assert not page.evaluate("document.querySelector('#wCreate').classList.contains('quiet')")
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    click(page, '#setDone')

    # Con i movimenti ridotti si apre e si chiude senza spostamenti.
    page.evaluate("document.documentElement.classList.add('rm')")
    check_viewer_flow(page, moves=False)
    page.click('#bSearch')
    assert page.locator('.pillfly').count() == 0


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
        check_flow(page)
        assert not errors, errors
        print('check_flow OK')
        browser.close()
