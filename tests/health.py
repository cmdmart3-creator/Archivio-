"""Verifica in locale i controlli facoltativi senza modificare gli originali."""
import io
import json
import zipfile

from regression import URL, DB, archive, items, ready, serve, click, load, os, sync_playwright


def check_concurrent(page):
    # Un file importato durante il controllo non è un'anomalia.
    page.evaluate('''async () => {
        const r = indexedDB.open('archivio');
        const db = await new Promise(ok => r.onsuccess = () => ok(r.result));
        const tx = db.transaction(['items', 'blobs'], 'readwrite');
        for (let i = 0; i < 400; i++) {
            tx.objectStore('items').put({id: 's' + i, kind: 'doc', name: 's' + i, size: 2, addedAt: 1});
            tx.objectStore('blobs').put(new Blob(['ab']), 's' + i);
        }
        await new Promise(ok => tx.oncomplete = ok);
        db.close();
    }''')
    page.reload()
    ready(page)
    page.evaluate('''() => {
        window.during = '';
        document.querySelector('#openHealth').click();
        document.querySelector('#checkIntegrity').click();
        const data = new DataTransfer(), input = document.querySelector('#fin');
        data.items.add(new File(['importato'], 'nuovo.txt', {type: 'text/plain'}));
        input.files = data.files;
        input.dispatchEvent(new Event('change'));
        new MutationObserver(() => {
            if (document.querySelector('#tm').textContent === 'Aggiunto')
                window.during ||= document.querySelector('#integrityReport').textContent;
        }).observe(document.querySelector('#tm'), {childList: true});
    }''')
    page.wait_for_selector('#integrityReport:has-text("elementi controllati")')
    assert page.evaluate('window.during').startswith('Controllo '), page.evaluate('window.during')
    assert len(items(page)) == 401
    assert 'Nessuna anomalia' in page.inner_text('#integrityReport'), page.inner_text('#integrityReport')


def check_health(page):
    load(page, archive(3))
    click(page, '#bSet')
    # Controlli e spazio è sempre in Archivio, senza interruttori dedicati.
    click(page, '#bArchiveSet')
    assert page.locator('#openHealth').is_visible()
    click(page, '#pArchive .subBack')
    click(page, '#bFeatures')
    assert page.locator('#feature-storage, #feature-integrity, #feature-duplicates, #feature-autoIntegrity').count() == 0
    click(page, '#featureDone')
    click(page, '#setDone')

    def upload(txt):
        page.set_input_files('#fin', dict(name='prova.txt', mimeType='text/plain', buffer=txt))

    # Un file incollato con la tastiera passa dal controllo dei duplicati.
    page.wait_for_function("!document.querySelector('.sheet.on,dialog[open]')")
    page.evaluate('''() => {
        const data = new DataTransfer();
        data.items.add(new File(['FRASE1'], 'incollato.txt', {type:'text/plain'}));
        document.body.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));
    }''')
    page.click('#duplicatePrompt [value=skip]')
    assert len(items(page)) == 2
    click(page, '#bHome')
    upload(b'FRASE1')
    page.wait_for_selector('#duplicatePrompt[open]')
    page.set_input_files('#fin', dict(name='secondo.txt', mimeType='text/plain', buffer=b'FRASE1'))
    page.wait_for_timeout(100)
    page.click('#duplicatePrompt [value=skip]')
    page.wait_for_selector('#duplicateSummary:has-text("secondo.txt")')
    page.click('#duplicatePrompt [value=skip]')
    assert len(items(page)) == 2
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
    click(page, '#bArchiveSet')
    click(page, '#openHealth')
    assert '18 B' in page.inner_text('#healthStorage')
    click(page, '#findDuplicates')
    page.wait_for_selector('#duplicateReport [data-health-file]')
    duplicates = page.locator('#duplicateReport [data-health-file]')
    assert duplicates.count() == 2
    first = duplicates.nth(0)
    first.scroll_into_view_if_needed()
    before = page.locator('#healthDialog .sh-b').evaluate('(el) => el.scrollTop')
    first.click()
    page.wait_for_selector('#viewer:not([hidden])')
    page.wait_for_selector('#healthDialog', state='hidden')
    assert '1 di 2' in page.inner_text('#vInfo')
    # Swipe in the preview, away from the back gesture at the screen edge.
    cdp = page.context.new_cdp_session(page)
    try:
        box = page.locator('#vBody').bounding_box()
        x, y = box['x'] + box['width'] * .8, box['y'] + box['height'] * .5
        for kind, points in [('touchStart', [{'x': x, 'y': y}])] + [
            ('touchMove', [{'x': x - box['width'] * step / 10, 'y': y}])
            for step in (1, 2, 4)
        ] + [('touchEnd', [])]:
            cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': points})
    finally:
        cdp.detach()
    page.wait_for_selector('#vInfo:has-text("2 di 2")')
    page.keyboard.press('ArrowLeft')
    page.wait_for_selector('#vInfo:has-text("1 di 2")')
    click(page, '#vClose')
    page.wait_for_selector('#healthDialog[open]')
    assert duplicates.count() == 2
    assert first.evaluate('(el) => el === document.activeElement')
    assert abs(page.locator('#healthDialog .sh-b').evaluate('(el) => el.scrollTop') - before) <= 1
    click(page, '#checkIntegrity')
    page.wait_for_selector('#integrityReport:has-text("Nessuna anomalia")')
    page.set_input_files('#healthZip', archive(3))
    page.wait_for_selector('#backupReport:has-text("Backup verificato")')
    # Two distinct IDs claiming the same file cannot establish a full backup.
    backup = archive(3)
    with zipfile.ZipFile(io.BytesIO(backup['buffer'])) as source:
        idx = json.loads(source.read('_archivio/archivio.json'))
    idx['items'].append(dict(idx['items'][-1], id='copy'))
    idx['all'].append('copy')
    output = io.BytesIO()
    with zipfile.ZipFile(output, 'w') as target:
        target.writestr('_archivio/archivio.json', json.dumps(idx))
        target.writestr('File/file.txt', 'FRASE1')
    page.set_input_files('#healthZip', dict(backup, buffer=output.getvalue()))
    page.wait_for_selector('#backupReport:has-text("Verifica non riuscita")')
    page.set_input_files('#healthZip', archive(3))
    page.wait_for_selector('#backupReport:has-text("Backup verificato")')
    page.set_input_files('#healthZip', archive(3, damaged=True))
    page.wait_for_selector('#backupReport:has-text("Verifica non riuscita")')
    # Una copia con mezza emoji si ripristina: la verifica non deve dichiararla danneggiata.
    note = dict(id='n', kind='note', body='taglio \ud83d qui', zipPath='Note/n\ud83d.txt', addedAt=1, modAt=1)
    broken = io.BytesIO()
    with zipfile.ZipFile(broken, 'w') as target:
        target.writestr('_archivio/archivio.json', json.dumps(dict(v=2, at=10, items=[note], all=['n'])))
        target.writestr('Note/n\ufffd.txt', 'taglio \ufffd qui')
    page.set_input_files('#healthZip', dict(backup, buffer=broken.getvalue()))
    page.wait_for_selector('#backupReport:has-text("Backup verificato")')
    assert items(page) == snapshot
    page.evaluate(DB, ['blobs', 'delete', 'f'])
    click(page, '#checkIntegrity')
    page.wait_for_selector('#integrityReport:has-text("File mancante")')
    assert items(page) == snapshot
    click(page, '#healthClose')
    # Il controllo automatico è sempre attivo: parte da solo alla riapertura, se l'ultimo ha più di un giorno.
    page.evaluate("localStorage.removeItem('archivio.quickHealth')")
    page.reload()
    ready(page)
    click(page, '#bSet')
    click(page, '#bArchiveSet')
    page.wait_for_function("document.querySelector('#quickHealthBadge').textContent.includes('Anomalie da verificare')", timeout=15000)
    click(page, '#openHealth')
    page.wait_for_selector('#quickHealth:has-text("File mancanti 1")')
    assert page.locator('#checkIntegrity').is_visible()
    assert items(page) == snapshot
    page.reload()
    ready(page)
    click(page, '#bSet')
    click(page, '#bArchiveSet')
    assert 'Anomalie da verificare' in page.inner_text('#quickHealthBadge')
    assert page.locator('#openHealth').is_visible()
    assert items(page) == snapshot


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
        fresh = browser.new_page()
        fresh.route('**/*', serve)
        fresh.set_default_timeout(10000)
        fresh.on('pageerror', lambda e: errors.append(str(e)))
        fresh.goto(URL)
        ready(fresh)
        check_concurrent(fresh)
        assert not errors, errors
        print('check_health OK')
        browser.close()
