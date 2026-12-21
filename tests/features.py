"""Attivazione congiunta, condivisione e limiti della Home."""
import os
from playwright.sync_api import sync_playwright
from regression import URL, ready, serve, items, click, open_custom_panel


def check_features(page):
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(URL)
    ready(page)
    click(page, '#bSet')
    page.click('#bFeatures')
    # Solo quattro scelte personali: il resto è sempre attivo e non ha interruttore.
    assert sorted(c.get_attribute('data-feature') for c in page.locator('[data-feature]').all()) == ['notes', 'vault']
    assert page.locator('#feature-inbox, #feature-sharing, #feature-location, #feature-pdf').count() == 0
    # Condividi con Archivio è sempre disponibile, senza attivare nulla.
    assert page.locator('#shareGuide').is_visible()
    # La pagina Strumenti (ora breve) resta nello schermo e, se serve, scorre per intero.
    for width,height in [(320,650),(402,874),(650,320)]:
        page.set_viewport_size({'width':width,'height':height})
        page.wait_for_timeout(450)
        assert page.evaluate("""()=>{
          const p=document.querySelector('#pTools'),b=p.querySelector('.sh-b');
          const r=p.getBoundingClientRect();
          b.scrollTop=b.scrollHeight;
          const last=b.querySelector('#featuresList .grp:last-child label:last-child');
          return r.left>=0&&r.right<=innerWidth+1&&b.scrollWidth<=b.clientWidth+1&&
            (b.scrollHeight<=b.clientHeight+1||b.scrollTop>0)&&
            last.getBoundingClientRect().bottom<=b.getBoundingClientRect().bottom+1
        }""")
    page.set_viewport_size({'width':320,'height':650})
    page.evaluate("document.querySelector('#pTools .sh-b').scrollTop=0")

    for control in page.locator('[data-feature]').all():
        control.check()
    # Controlli, Documenti e scadenze e Cassaforte in Archivio.
    assert page.locator('#pTools #openRecognition').count() == 0
    click(page, '#featureDone')
    click(page, '#bArchiveSet')
    for button in ['#openHealth', '#openRecognition', '#openVault']:
        assert page.locator(button).is_visible()
    click(page, '#pArchive .subBack')
    click(page, '#bFeatures')
    click(page, '#shareGuide')
    assert page.input_value('#shareUrl') == URL + '#raccolta'
    # In Safari il prompt per Siri apre l'indirizzo; nell'app installata copia soltanto.
    prompt = page.input_value('#siriPrompt')
    assert 'menu Condividi' in prompt and prompt.endswith(URL + '#raccolta')
    page.reload()
    ready(page)
    page.evaluate("location.hash='raccolta'")
    page.wait_for_selector('#sharePaste[open]')
    page.fill('#shareText', 'https://example.org/a?b=1&c=2')
    page.click('#pasteSave')
    page.wait_for_selector('#list [data-note]')
    # Ciò che arriva da altre app finisce in Da smistare, fuori da ogni cartella.
    assert 'tutto ciò che non è in una cartella' in page.locator('#list .fn').first.inner_text()
    assert not items(page)[0].get('folderId') and not items(page)[0].get('inbox')
    assert items(page)[0]['body'] == 'https://example.org/a?b=1&c=2'
    page.evaluate("location.hash='raccolta='+encodeURIComponent('Città & foto #2')")
    page.wait_for_selector('#sharePaste[open]')
    assert page.input_value('#shareText') == 'Città & foto #2'
    assert len(items(page)) == 1
    assert '#' not in page.url
    page.click('#pasteSave')
    page.wait_for_function("document.querySelectorAll('#list [data-note]').length===2")
    page.context.grant_permissions(['geolocation'])
    page.context.set_geolocation({'latitude': 45.123, 'longitude': 9.345})
    # La posizione si allega a una nota dalla graffetta.
    click(page, '#bNote')
    page.fill('#nbody', 'Cena')
    click(page, '#nAtt')
    click(page, '#noteAttPlace')
    page.wait_for_selector('#placeSave:enabled')
    click(page, '#placeCancel')
    assert page.input_value('#nbody') == 'Cena'
    click(page, '#nAtt')
    click(page, '#noteAttPlace')
    page.fill('#placeName', 'Parcheggio')
    page.click('#placeSave')
    assert page.input_value('#nbody') == 'Cena\nParcheggio\nhttps://maps.apple.com/?ll=45.123000,9.345000'
    click(page, '#nDone')
    page.wait_for_function("document.querySelectorAll('#list [data-note]').length===3")
    assert any(i['body'] == 'Cena\nParcheggio\nhttps://maps.apple.com/?ll=45.123000,9.345000' for i in items(page))
    click(page, '#bHome')
    click(page, '#bSet')
    click(page, '#bCustom')
    open_custom_panel(page, 'sections')
    page.select_option('select[data-count="recent"]', '1')
    click(page, '#cOrder')
    handle = page.locator('[data-key="recent"]')
    handle.press('Home')
    assert page.locator('select[data-count="recent"]').is_visible()
    assert handle.evaluate("el=>el===document.activeElement")
    assert 'posizione 1 di' in handle.get_attribute('aria-label')
    click(page, '#home-resume')
    other = page.context.new_page()
    other.route('**/*', serve)
    other.goto(URL)
    ready(other)
    click(page, '#home-resume')
    click(page, '#home-loose')
    other.wait_for_selector('#list [data-f2="loose"]', state='attached', timeout=5000)
    click(other, '#list [data-note]')
    other.wait_for_selector('#nview')
    assert other.evaluate("localStorage.getItem('archivio.resume')") is None
    other.close()
    page.reload()
    ready(page)
    assert page.locator('#list [data-note]').count() == 1
    assert len(items(page)) == 3
    assert not errors, errors


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        context = browser.new_context(viewport={'width': 320, 'height': 650}, has_touch=True)
        page = context.new_page()
        page.route('**/*', serve)
        page.set_default_timeout(7000)
        check_features(page)
        print('check_features OK')
        browser.close()
