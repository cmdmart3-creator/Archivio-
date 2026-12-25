"""Modifiche contemporanee alla stessa cartella da due finestre."""
import os
from regression import URL, ready, serve, click, sync_playwright


def check_folder_tabs(page):
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(URL)
    ready(page)
    page.evaluate("localStorage.setItem('archivio.folders', JSON.stringify([{id:'f',name:'Casa',c:'sky'}]))")
    page.reload()
    ready(page)

    def edit(target, name):
        click(target, '#list [data-f2="folders"]')
        click(target, '#list [data-fopen="f"]')
        click(target, '[data-fedit]')
        target.fill('#fIn', name)

    edit(page, 'Nome precedente')
    other = page.context.new_page()
    other.goto(URL)
    ready(other)
    edit(other, 'Casa aggiornata')
    click(other, '#fOk')
    page.wait_for_function("document.querySelector('.ttl2').textContent==='Casa aggiornata'")
    click(page, '#fOk')
    page.wait_for_selector('#fdlg', state='hidden')
    page.reload()
    ready(page)
    click(page, '#list [data-f2="folders"]')
    assert 'Casa aggiornata' in page.inner_text('#list [data-fopen="f"]')
    assert not errors, errors


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        context = browser.new_context(locale='it-IT', viewport={'width': 320, 'height': 655}, has_touch=True)
        context.route('**/*', serve)
        page = context.new_page()
        page.set_default_timeout(10000)
        check_folder_tabs(page)
        browser.close()
        print('check_folder_tabs OK')
