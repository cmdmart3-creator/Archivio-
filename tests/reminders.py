"""Promemoria ricorrenti e suggerimenti locali sulle scadenze."""
import os

from playwright.sync_api import sync_playwright
from regression import URL, click, items, ready, serve


def check_recognition(page):
    assert page.locator('#openRecognition').is_hidden()
    page.set_input_files('#fin', dict(name='prova.txt', mimeType='text/plain',
                                      buffer=b'Fattura numero 32 del 12/01/2099. Scadenza 31 gennaio 2099. Scade il 31/02/2099.'))
    page.wait_for_selector('#list [data-id]')
    assert not page.evaluate("documentCategory({name:'Fattura.pdf'})")
    page.evaluate("""localStorage.setItem('archivio.features', JSON.stringify({
        recurrence:true, recognition:true, deadlines:true
    }))""")
    page.reload()
    ready(page)
    click(page, '#bSet')
    click(page, '#openRecognition')
    page.wait_for_selector('#recognitionDlg[open]')
    assert 'Fattura' in page.inner_text('#recognized')
    assert page.locator('[data-deadline]').count() == 1
    click(page, '[data-deadline]')
    assert page.input_value('#rDate') == '2099-01-31'
    assert not items(page)[0].get('rem')
    click(page, '#rNo')
    page.wait_for_selector('#rdlg', state='hidden')
    assert not items(page)[0].get('rem')
    click(page, '#openRecognition')
    click(page, '[data-deadline]')
    page.select_option('#rRepeat', 'month')
    click(page, '#rOk')
    page.wait_for_selector('#rdlg', state='hidden')
    assert items(page)[0]['rem']['repeat'] == {'unit': 'month', 'step': 1, 'anchor': 31}


def check_recurrence(page):
    click(page, '#setDone')
    click(page, '#list [data-id]')
    page.wait_for_selector('#viewer')
    click(page, '#vRem')
    assert page.input_value('#rRepeat') == 'month'
    click(page, '#rNo')
    click(page, '#vClose')
    page.wait_for_selector('#viewer', state='hidden')
    click(page, '#bCal')
    click(page, '#bAdd')
    # La correzione di un errore non deve bloccare il pulsante Salva.
    click(page, '#rOk')
    page.fill('#rMsg', 'Revisione')
    page.fill('#rDate', '2027-03-28')
    page.fill('#rTime', '02:30')
    click(page, '#rOk')
    page.wait_for_function("document.querySelector('#tm').textContent==='Data o ora non valida'")
    assert len(items(page)) == 1
    page.fill('#rTime', '09:00')
    page.fill('#rDate', '2099-01-31')
    page.select_option('#rRepeat', 'month')
    click(page, '#rOk')
    page.wait_for_selector('#rdlg', state='hidden')
    rec = next(i for i in items(page) if i['kind'] == 'note')
    click(page, f'[data-rdone="{rec["id"]}"]')
    page.wait_for_timeout(3700)
    page.reload()
    ready(page)
    rec = next(i for i in items(page) if i['kind'] == 'note')
    assert not rec.get('trashedAt') and not rec['rem']['done']
    assert page.evaluate('t=>new Date(t).getDate()', rec['rem']['at']) == 28
    assert rec['rem']['repeat']['anchor'] == 31


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        context = browser.new_context(viewport={'width': 375, 'height': 720}, has_touch=True, timezone_id='Europe/Rome')
        context.route('**/*', serve)
        tab = context.new_page()
        errors = []
        tab.on('pageerror', lambda e: (errors.append(str(e)), print(e)))
        tab.set_default_timeout(10000)
        tab.goto(URL)
        ready(tab)
        check_recognition(tab)
        check_recurrence(tab)
        assert not errors, errors
        print('Promemoria e scadenze OK')
        browser.close()
