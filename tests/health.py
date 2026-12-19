"""Verifica in locale i controlli facoltativi senza modificare gli originali."""
from regression import URL, DB, archive, items, ready, serve, click, load, os, sync_playwright


def check_health(page):
    load(page, archive(3))
    click(page, '#bSet')
    assert page.locator('#openHealth').is_hidden()
    click(page, '#bFeatures')
    for feature in ['inbox', 'sharing', 'duplicates', 'integrity', 'storage']:
        click(page, '#feature-' + feature)
    click(page, '#featureDone')
    click(page, '#setDone')

    def upload(txt):
        page.set_input_files('#fin', dict(name='prova.txt', mimeType='text/plain', buffer=txt))

    click(page, '[data-f2="inbox"]')
    click(page, '[data-capture="paste"]')
    page.evaluate('''() => {
        const data = new DataTransfer();
        data.items.add(new File(['FRASE1'], 'incollato.txt', {type:'text/plain'}));
        document.querySelector('#shareText').dispatchEvent(new ClipboardEvent('paste',{clipboardData:data}));
    }''')
    page.click('#duplicatePrompt [value=skip]')
    assert len(items(page)) == 2
    click(page, '#bHome')
    upload(b'FRASE1')
    page.click('#duplicatePrompt [value=skip]')
    assert len(items(page)) == 2
    upload(b'FRASE1')
    page.click('#duplicatePrompt [value=keep]')
    page.wait_for_function("document.querySelector('#tm').textContent==='Aggiunto'")
    upload(b'FRASE2')
    page.wait_for_function("document.querySelectorAll('#list [data-id]').length>=3")
    snapshot = items(page)
    assert len(snapshot) == 4
    page.reload()
    ready(page)
    click(page, '#bSet')
    click(page, '#openHealth')
    assert '18 B' in page.inner_text('#healthStorage')
    click(page, '#findDuplicates')
    page.wait_for_selector('#duplicateReport [data-health-file]')
    assert page.locator('#duplicateReport [data-health-file]').count() == 2
    click(page, '#checkIntegrity')
    page.wait_for_selector('#integrityReport:has-text("Nessuna anomalia")')
    page.set_input_files('#healthZip', archive(3))
    page.wait_for_selector('#backupReport:has-text("Backup verificato")')
    page.set_input_files('#healthZip', archive(3, damaged=True))
    page.wait_for_selector('#backupReport:has-text("Verifica non riuscita")')
    assert items(page) == snapshot
    page.evaluate(DB, ['blobs', 'delete', 'f'])
    click(page, '#checkIntegrity')
    page.wait_for_selector('#integrityReport:has-text("File mancante")')
    assert items(page) == snapshot
    click(page, '#healthClose')
    click(page, '#bFeatures')
    click(page, '#feature-storage')
    click(page, '#featureDone')
    click(page, '#openHealth')
    assert page.locator('#healthStorage').is_hidden()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        context = browser.new_context(viewport={'width': 375, 'height': 667}, has_touch=True)
        context.route('**/*', serve)
        tab = context.new_page()
        tab.set_default_timeout(6000)
        errors = []
        tab.on('pageerror', lambda e: errors.append(str(e)))
        tab.goto(URL)
        ready(tab)
        check_health(tab)
        assert not errors, errors
        print('check_health OK')
        browser.close()
