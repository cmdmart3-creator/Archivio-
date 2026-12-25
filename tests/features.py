"""Funzioni facoltative, condivisione e ordine della Home."""
import os
from playwright.sync_api import sync_playwright
from regression import URL, ready, serve, items, click, open_custom_panel, new_note


def check_features(page):
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(URL)
    ready(page)
    click(page, '#bSet')
    # Solo due scelte personali: il resto è sempre attivo e non ha interruttore.
    assert sorted(c.get_attribute('data-feature') for c in page.locator('[data-feature]').all()) == ['notes', 'vault']
    assert page.locator('#feature-inbox, #feature-sharing, #feature-location, #feature-pdf').count() == 0
    page.set_viewport_size({'width':320,'height':650})

    # Gli strumenti di scrittura si vedono solo se c'è ancora una nota autonoma: qui l'archivio è vuoto.
    assert page.locator('#feature-notes').is_hidden()
    page.locator('#feature-vault').check()
    for button in ['#openHealth', '#openRecognition', '#openVault']:
        assert page.locator(button).is_visible()
    # Condividi con Archivio è stato tolto: la guida non c'è e l'indirizzo #raccolta non apre nulla.
    assert page.locator('#shareGuide, #shareHelp, #sharePaste').count() == 0
    click(page, '#setDone')
    page.evaluate("location.hash='raccolta='+encodeURIComponent('Testo')")
    page.wait_for_timeout(300)
    assert page.locator('dialog[open]').count() == 0 and len(items(page)) == 0
    for body in ['https://example.org/a?b=1&c=2', 'Città & foto #2']:
        new_note(page)
        page.fill('#nbody', body)
        click(page, '#nDone')
        page.wait_for_selector('#note', state='hidden')
    assert len(items(page)) == 2
    page.context.grant_permissions(['geolocation'])
    page.context.set_geolocation({'latitude': 45.123, 'longitude': 9.345})
    # La posizione si allega a una nota dalla graffetta.
    new_note(page)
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
    click(page, '#cOrder')
    handle = page.locator('[data-key="recent"]')
    handle.press('Home')
    assert handle.evaluate("el=>el===document.activeElement")
    assert 'posizione 1 di' in handle.get_attribute('aria-label')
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
    assert page.locator('#list [data-note]').count() == 3
    assert len(items(page)) == 3
    assert not errors, errors


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        context = browser.new_context(locale='it-IT', viewport={'width': 320, 'height': 650}, has_touch=True)
        page = context.new_page()
        page.route('**/*', serve)
        page.set_default_timeout(7000)
        check_features(page)
        print('check_features OK')
        browser.close()
