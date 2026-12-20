"""Verifica nomi Unicode, indici incoerenti e ripristino di copie simulate."""
import io
import json
import os
import zipfile

from regression import DB, URL, click, items, load, ready, serve, sync_playwright


def packed(records, **extra):
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, 'w') as z:
        z.writestr('_archivio/archivio.json', json.dumps(dict(v=3, at=10, items=records, **extra)))
        z.writestr('File/f.txt', 'test')
    return dict(name='copia.zip', mimeType='application/zip', buffer=stream.getvalue())


def check_roundtrip(browser):
    page = browser.new_page()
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
        other = browser.new_page()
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
        browser.close()
        print('check_backup_roundtrip OK')
