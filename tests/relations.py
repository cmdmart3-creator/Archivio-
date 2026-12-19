"""Collegamenti diretti fra note e file, in entrambi i sensi."""
import os
from regression import URL, ready, serve, click, archive, load, items, sync_playwright


def check_relations(page):
    load(page, archive(3))
    click(page, '#list [data-note="n"]')
    assert page.locator('#nRelations').is_hidden()
    click(page, '#nClose')
    page.wait_for_selector('#note', state='hidden')
    click(page, '#bSet')
    click(page, '#bFeatures')
    click(page, '#feature-relations')
    click(page, '#featureDone')
    click(page, '#setDone')
    click(page, '#list [data-note="n"]')
    page.click('#nRelations')
    page.fill('#relationSearch', 'file.txt')
    assert page.locator('#relationList .rentry').count() == 1
    page.click('[data-related-toggle="f"]')
    page.wait_for_selector('[data-related-toggle="f"][aria-pressed=true]')
    page.click('[data-related-open="f"]')
    page.click('#vRelations')
    assert page.locator('[data-related-toggle="n"]').get_attribute('aria-pressed') == 'true'
    page.click('[data-related-open="n"]')
    page.wait_for_selector('#nRelations')
    page.reload()
    ready(page)
    click(page, '#bSet')
    click(page, '#bExport')
    page.wait_for_selector('#bExport.ready', state='attached')
    with page.expect_download() as downloaded:
        click(page, '#bExport')
    backup = dict(name='note.zip', mimeType='application/zip',
                  buffer=downloaded.value.path().read_bytes())
    fresh = page.context.browser.new_context()
    try:
        fresh.route('**/*', serve)
        other = fresh.new_page()
        other.goto(URL)
        ready(other)
        load(other, backup)
        records = {i['id']: i for i in items(other)}
        assert records['n']['related'] == ['f']
        assert not records['f'].get('related')
    finally:
        fresh.close()
    click(page, '#setDone')
    click(page, '#list [data-id="f"]')
    page.click('#vRelations')
    page.click('[data-related-toggle="n"]')
    page.wait_for_selector('#relationStatus:has-text("rimosso")')
    assert not page.locator('#relationList .rentry').count()
    assert len(items(page)) == 2 and not any(i.get('related') for i in items(page))


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        page = browser.new_page(viewport={'width': 320, 'height': 650}, has_touch=True)
        page.route('**/*', serve)
        page.set_default_timeout(9000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(URL)
        ready(page)
        check_relations(page)
        assert not errors, errors
        print('check_relations OK')
        browser.close()
