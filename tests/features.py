"""Attivazione congiunta, condivisione e limiti della Home."""
import os
from playwright.sync_api import sync_playwright
from regression import URL, ready, serve, items, click


def check_features(page):
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(URL)
    ready(page)
    click(page, '#bSet')
    page.click('#bFeatures')
    assert page.locator('#feature-sharing').is_disabled()
    for control in page.locator('[data-feature]').all():
        control.check()
    assert page.evaluate("document.querySelector('#featuresList').scrollWidth<=document.querySelector('#featuresList').clientWidth")
    click(page, '#featureDone')
    for button in ['#openHealth', '#openRecognition', '#openVault', '#shareGuide']:
        assert page.locator(button).is_visible()
    click(page, '#shareGuide')
    assert page.input_value('#shareUrl') == URL + '#raccolta'
    page.reload()
    ready(page)
    page.evaluate("location.hash='raccolta'")
    page.wait_for_selector('#sharePaste[open]')
    page.fill('#shareText', 'https://example.org/a?b=1&c=2')
    page.click('#pasteSave')
    page.wait_for_selector('#list [data-note]')
    assert items(page)[0]['inbox']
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
    page.click('[data-capture="place"]')
    page.wait_for_selector('#placeSave:enabled')
    click(page, '#placeCancel')
    assert len(items(page)) == 2
    page.click('[data-capture="place"]')
    page.fill('#placeName', 'Parcheggio')
    page.click('#placeSave')
    page.wait_for_function("document.querySelectorAll('#list [data-note]').length===3")
    assert any(i.get('inbox') and i['body'] == 'Parcheggio\nhttps://maps.apple.com/?ll=45.123000,9.345000' for i in items(page))
    click(page, '#bHome')
    click(page, '#bSet')
    click(page, '#bCustom')
    page.click('.homeCounts summary')
    page.select_option('select[data-count="recent"]', '1')
    handle = page.locator('[data-key="recent"]')
    handle.press('Home')
    assert page.locator('.homeCounts[open]').count() == 1
    assert handle.evaluate("el=>el===document.activeElement")
    assert 'posizione 1 di' in handle.get_attribute('aria-label')
    click(page, '#home-resume')
    other = page.context.new_page()
    other.route('**/*', serve)
    other.goto(URL)
    ready(other)
    click(page, '#home-resume')
    click(page, '#home-inbox')
    other.wait_for_selector('#list [data-f2="inbox"]', state='detached', timeout=5000)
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
