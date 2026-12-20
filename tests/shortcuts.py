"""Accesso rapido, cartelle classiche e modifiche contemporanee."""
import os
from regression import URL, ready, serve, click, sync_playwright, open_custom_panel


def check_shortcut_limit(page):
    page.evaluate('''()=>{
      localStorage.setItem('archivio.folders', JSON.stringify([{id:'f',name:'Casa',c:'sky'}]));
      localStorage.setItem('archivio.ui', JSON.stringify({home:{quick:true},limits:{quick:1}}))
    }''')
    page.reload()
    ready(page)
    count = page.locator('.shortcuts button').count()
    assert count == 1, count
    assert page.locator('.shortcuts [data-fopen="f"]').count() == 1


def check_shortcuts(page):
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(URL)
    ready(page)
    click(page, '#bSet')
    click(page, '#bCustom')
    open_custom_panel(page, 'sections')
    click(page, '#home-quick')
    assert page.locator('#quickChoices').is_visible()
    page.check('[data-shortcut="folder"]')
    page.check('[data-shortcut="note"]')
    page.reload()
    ready(page)
    assert page.locator('.shortcuts button').count() == 2
    page.click('[data-action-quick="folder"]')
    page.fill('#fIn', 'Casa')
    page.click('#fOk')
    page.wait_for_selector('#fdlg', state='hidden')
    click(page, '#bSet')
    click(page, '#bCustom')
    open_custom_panel(page, 'sections')
    assert page.locator('#quickChoices').is_visible()
    page.check('[data-shortcut^="f:"]')
    page.uncheck('[data-shortcut="folder"]')
    page.reload()
    ready(page)
    assert not page.locator('[data-action-quick="folder"]').count()
    page.click('.shortcuts [data-fopen]')
    page.click('[data-fedit]')
    page.fill('#fIn', 'Nome precedente')
    other = page.context.new_page()
    other.goto(URL)
    ready(other)
    other.click('.shortcuts [data-fopen]')
    other.click('[data-fedit]')
    other.fill('#fIn', 'Casa aggiornata')
    other.click('#fOk')
    page.wait_for_function("document.querySelector('.ttl2').textContent==='Casa aggiornata'")
    click(page, '#fOk')
    page.wait_for_selector('#fdlg', state='hidden')
    page.reload()
    ready(page)
    assert page.inner_text('.shortcuts [data-fopen]') == 'Casa aggiornata'
    page.click('[data-action-quick="note"]')
    page.wait_for_selector('#nbody')
    assert not errors, errors


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        context = browser.new_context(viewport={'width': 320, 'height': 655}, has_touch=True)
        context.route('**/*', serve)
        page = context.new_page()
        page.set_default_timeout(10000)
        check_shortcuts(page)
        check_shortcut_limit(page)
        browser.close()
        print('check_shortcuts OK')
