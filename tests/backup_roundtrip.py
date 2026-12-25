"""Verifica nomi Unicode, indici incoerenti e ripristino di copie simulate."""
import io
import json
import os
import zipfile

from regression import DB, URL, click, items, load, ready, serve, sync_playwright


def check_broken_emoji(browser):
    # Mezza emoji in una nota o in un nome non deve rendere illeggibile l'intera copia.
    page = browser.new_page(locale='it-IT')
    page.route('**/*', serve)
    page.goto(URL)
    ready(page)
    load(page, packed([dict(id='n', kind='note', body='taglio \ud83d qui', addedAt=1, modAt=1),
                       dict(id='d', kind='text', name='foto\ud83d - copia.txt', size=4,
                            zipPath='File/f.txt', addedAt=1, modAt=1)]))
    expected = items(page)
    click(page, '#bSet')
    click(page, '#bExport')
    page.wait_for_selector('#bExport.ready', state='attached')
    with page.expect_download() as downloaded:
        click(page, '#bExport')
    payload = downloaded.value.path().read_bytes()
    page.close()
    # Le copie create prima della correzione hanno il nome spezzato anche nell'indice.
    old = io.BytesIO()
    record = dict(id='d', kind='text', name='foto\ud83d.txt', size=4, zipPath='File/foto\ud83d.txt', addedAt=1, modAt=1)
    with zipfile.ZipFile(old, 'w') as z:
        z.writestr('File/foto\ufffd.txt', 'test')
        z.writestr('_archivio/archivio.json', json.dumps(dict(v=2, at=10, items=[record], all=['d'])))
    for data, count in [(payload, 2), (old.getvalue(), 1)]:
        page = browser.new_page(locale='it-IT')
        page.route('**/*', serve)
        page.goto(URL)
        ready(page)
        load(page, dict(name='copia.zip', mimeType='application/zip', buffer=data))
        found = items(page)
        assert len(found) == count
        assert count == 1 or found == expected
        page.close()


def check_preferences(browser):
    # Aspetto e preferenze viaggiano con la copia; Telegram e la sua password no.
    def fresh(prefs):
        context = browser.new_context(locale='it-IT')
        page = context.new_page()
        page.route('**/*', serve)
        page.goto(URL)
        ready(page)
        page.evaluate("p=>{for(const k in p)localStorage.setItem(k,p[k])}", prefs)
        page.reload()
        ready(page)
        return page

    def stored(page, key):
        return page.evaluate('k=>localStorage.getItem(k)', key)

    chosen = {
        'archivio.ui': json.dumps(dict(bg=dict(kind='black'), num='dot', text=1.1, c=dict(all='yellow'), home=dict(loose=True))),
        'archivio.features': json.dumps(dict(notes=True)),
        'archivio.sort': json.dumps(dict(file=['name', True])),
        'archivio.ocr': '0',   # scelta tolta con la v210: non deve viaggiare
        'archivio.tgKey': 'SEGRETO',
    }
    page = fresh(chosen)
    load(page, packed([dict(id='n', kind='note', body='Prova', addedAt=1, modAt=1)]))

    def export():
        click(page, '#bSet')
        click(page, '#bExport')
        page.wait_for_selector('#bExport.ready', state='attached')
        with page.expect_download() as downloaded:
            click(page, '#bExport')
        return downloaded.value.path().read_bytes()

    payload = export()
    with zipfile.ZipFile(io.BytesIO(payload)) as z:
        index = z.read('_archivio/archivio.json').decode()
    assert 'SEGRETO' not in index
    prefs = json.loads(index)['prefs']
    assert set(prefs) == {'ui', 'features', 'sort'}
    # Una preferenza cambiata dopo la preparazione rende vecchio lo ZIP pronto.
    page.evaluate('localStorage.setItem("archivio.sort",JSON.stringify({file:["size",true]}))')
    click(page, '#bExport')
    page.wait_for_function("document.querySelector('#bExport.ready')&&!document.querySelector('#bxS').textContent.includes('modificato')")
    with page.expect_download() as downloaded:
        click(page, '#bExport')
    with zipfile.ZipFile(downloaded.value.path()) as z:
        assert json.loads(z.read('_archivio/archivio.json'))['prefs']['sort'] == dict(file=['size', True])

    # Telegram simulato: le preferenze viaggiano cifrate con ogni invio; da sole partono solo con «Invia ora».
    page.evaluate("""()=>{
      localStorage.setItem('archivio.tg',JSON.stringify({chat:0,token:'dummy',bot:'simulato',salt:btoa('0'.repeat(16))}));
      localStorage.setItem('archivio.tgKey',btoa('0'.repeat(32)));localStorage.setItem('archivio.tgXhr','0');
      window.sent=[];const original=window.fetch;
      window.fetch=async(url,options)=>{
        if(!String(url).endsWith('/sendDocument'))return original(url,options);
        sent.push(options.body.get('document'));return new Response('{"ok":true}')
      }
    }""")
    idle = "!document.querySelector('#tgNow').disabled"
    for count, change in [(1, None), (1, None), (2, 'localStorage.setItem("archivio.sort",JSON.stringify({file:["name",true]}))')]:
        if change:
            page.evaluate(change)
            page.evaluate("dispatchEvent(new Event('online'))")
            page.wait_for_timeout(600)
            assert page.evaluate('sent.length') == count - 1
        click(page, '#tgNow')
        page.wait_for_function('n=>sent.length===n&&' + idle, arg=count)
    encrypted = bytes(page.evaluate('async()=>Array.from(new Uint8Array(await sent[1].arrayBuffer()))'))
    page.context.close()

    page = fresh({'archivio.tg': json.dumps(dict(salt='MDAwMDAwMDAwMDAwMDAwMA==')),
                  'archivio.tgKey': 'MDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDA='})
    load(page, dict(name='test.arcv', mimeType='application/octet-stream', buffer=encrypted))
    page.wait_for_selector('#toast:has-text("Impostazioni ripristinate")')
    assert page.evaluate("document.documentElement.dataset.bg") == 'black' and stored(page, 'archivio.ocr') is None
    page.context.close()

    backup = dict(name='copia.zip', mimeType='application/zip', buffer=payload)
    # Dispositivo nuovo: si applicano subito, senza domande, anche a schermo.
    page = fresh({})
    load(page, backup)
    page.wait_for_selector('#toast:has-text("Impostazioni ripristinate")')
    assert page.evaluate("document.documentElement.dataset.bg") == 'black'
    ui = json.loads(stored(page, 'archivio.ui'))
    assert ui['text'] == 1.1 and ui['c']['all'] == 'yellow' and ui['home']['loose'] is True
    assert json.loads(stored(page, 'archivio.sort')) == dict(file=['name', True])
    assert (stored(page, 'archivio.ocr'), stored(page, 'archivio.tgKey')) == (None, None)
    assert page.evaluate("enabled('notes')") is True
    # La stessa copia non chiede e non cambia nulla.
    load(page, backup)
    page.wait_for_selector('#toast:has-text("Niente di nuovo")')
    page.context.close()

    # Dispositivo già personalizzato: decide l'utente.
    mine = json.dumps(dict(bg=dict(kind='glass')))
    for answer, style in [('#dlgNo', 'glass'), ('#dlgOk', 'black')]:
        page = fresh({'archivio.ui': mine})
        page.set_input_files('#zin', backup)
        page.wait_for_selector('#dlg:not([hidden]) :text("Ripristinare le impostazioni?")')
        assert len(items(page)) == 1
        click(page, answer)
        page.wait_for_selector('#toast:has-text("Importato 1 elemento")')
        assert page.evaluate("document.documentElement.dataset.bg") == style
        assert answer == '#dlgOk' or stored(page, 'archivio.ui') == mine
        page.context.close()

    # Valori non validi o sconosciuti si ignorano.
    page = fresh({})
    load(page, packed([dict(id='n', kind='note', body='Prova', addedAt=1, modAt=1)],
                      prefs=dict(ui=[1], features=dict(notes='si'), sort=dict(file=['<b>'], altro=1), remOut='cal', ocr='0', tg='x')))
    page.wait_for_selector('#toast:has-text("Importato 1 elemento")')
    assert [stored(page, 'archivio.' + k) for k in ('ui', 'remOut', 'ocr', 'tg')] == [None] * 4
    page.context.close()


def packed(records, **extra):
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, 'w') as z:
        z.writestr('_archivio/archivio.json', json.dumps(dict(v=3, at=10, items=records, **extra)))
        z.writestr('File/f.txt', 'test')
    return dict(name='copia.zip', mimeType='application/zip', buffer=stream.getvalue())


def check_roundtrip(browser):
    page = browser.new_page(locale='it-IT')
    page.route('**/*', serve)
    page.set_default_timeout(10000)
    page.goto(URL)
    ready(page)
    note = dict(id='n', kind='note', body='x'*49+'📚', addedAt=1, modAt=1)
    doc = dict(id='constructor', kind='text', name='a'*115+'📚.txt', size=4,
               zipPath='File/f.txt', addedAt=1, modAt=1)
    load(page, packed([note, dict(doc, chunks=-1)]))
    assert not items(page)
    load(page, packed([note], deleted=['n'], all=['n']))
    assert not items(page)
    load(page, packed([note, doc]))
    expected = items(page)
    assert len(expected) == 2
    click(page, '#bSet')
    click(page, '#bExport')
    page.wait_for_selector('#bExport.ready', state='attached')
    with page.expect_download() as downloaded:
        click(page, '#bExport')
    payload = downloaded.value.path().read_bytes()
    with zipfile.ZipFile(io.BytesIO(payload)) as z:
        records = json.loads(z.read('_archivio/archivio.json'))['items']
        assert len(records) == 2
        for record in records:
            assert z.read(record['zipPath']).decode() == record.get('body', 'test')

    # Nessun invio esterno. Conserviamo il file generato per provarne il ripristino.
    page.evaluate("""()=>{
      localStorage.setItem('archivio.tg',JSON.stringify({chat:0,token:'dummy',
        bot:'simulato',salt:btoa('0'.repeat(16))}));
      localStorage.setItem('archivio.tgKey',btoa('0'.repeat(32)));
      localStorage.setItem('archivio.tgXhr','0');
      const original=window.fetch;
      window.fetch=async (url,options)=>{
        if(!String(url).endsWith('/sendDocument'))return original(url,options);
        window.sentFile=options.body.get('document');
        return new Response('{"ok":true}');
      }
    }""")
    click(page, '#tgFull')
    click(page, '#dlgOk')
    page.wait_for_function("!!localStorage.getItem('archivio.tgFullAt')")
    encrypted = bytes(page.evaluate('async()=>Array.from(new Uint8Array(await sentFile.arrayBuffer()))'))
    for backup in [dict(name='test.zip', mimeType='application/zip', buffer=payload),
                   dict(name='test.arcv', mimeType='application/octet-stream', buffer=encrypted)]:
        other = browser.new_page(locale='it-IT')
        other.route('**/*', serve)
        other.goto(URL)
        ready(other)
        if backup['name'].endswith('.arcv'):
            other.evaluate("""()=>{
              localStorage.setItem('archivio.tg',JSON.stringify({salt:btoa('0'.repeat(16))}));
              localStorage.setItem('archivio.tgKey',btoa('0'.repeat(32)));
            }""")
        load(other, backup)
        assert items(other) == expected
        assert other.evaluate(DB, ['blobs', 'get', 'constructor']) == 'test'
        other.close()
    page.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        check_roundtrip(browser)
        check_broken_emoji(browser)
        check_preferences(browser)
        browser.close()
        print('check_backup_roundtrip OK')
