"""Backup di sole cartelle e importazione con indice incompleto."""
import io
import json
import os
import zipfile

from regression import URL, archive, click, items, load, ready, serve, sync_playwright


def check_backup_edges(page):
    page.goto(URL)
    ready(page)
    page.evaluate("localStorage.setItem('archivio.ui','{}')")
    page.reload()
    ready(page)
    click(page, '[data-f2="folders"]')
    click(page, '#bFolder')
    click(page, '[data-kind="smart"]')
    # Il cursore iniziale sul nome non deve interrompere chi scrive già in un altro campo.
    page.evaluate("document.querySelector('#folderKind').closest('#fdlg').querySelector('#smartQuery').focus()")
    page.wait_for_timeout(120)
    assert page.evaluate('document.activeElement.id') == 'smartQuery'
    page.fill('#fIn', 'Documenti')
    page.fill('#smartQuery', 'contratto')
    click(page, '#fOk')
    page.wait_for_selector('[data-links]')
    click(page, '#bSet')
    page.evaluate("""()=>{
      window.backupShares=0;
      Object.defineProperty(navigator,'userActivation',{configurable:true,value:{isActive:false}});
      Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true});
      Object.defineProperty(navigator,'share',{configurable:true,value:({files})=>{
        if(files.length!==1||files[0].type!=='application/zip')throw Error('ZIP mancante');
        window.backupShares++;
        return Promise.reject(new DOMException('Rifiuto',window.backupShares===1?'AbortError':'NotAllowedError'))
      }});
    }""")
    click(page, '#bExport')
    page.wait_for_selector('#bExport.ready:has-text("Salva in File")')
    assert page.evaluate('window.backupShares') == 0
    assert page.locator('#bkGrp .row:visible:not(#bImport)').count() == 1
    click(page, '#bExport')
    page.wait_for_selector('#bkStatus:has-text("Lo ZIP è ancora pronto")')
    click(page, '#bExport')
    page.wait_for_selector('#bExport:has-text("Scarica backup")')
    assert page.locator('#bkGrp .row:visible:not(#bImport)').count() == 1
    # Annullare Condividi non conta come backup; toccare Scarica sì.
    assert page.evaluate("localStorage.getItem('archivio.lastBackup')") is None
    with page.expect_download() as downloaded:
        click(page, '#bExport')
    payload = downloaded.value.path().read_bytes()
    assert page.evaluate("localStorage.getItem('archivio.lastBackup')") is not None
    page.evaluate("localStorage.clear()")
    page.reload()
    ready(page)
    load(page, dict(name='cartelle.zip', mimeType='application/zip', buffer=payload))
    assert page.evaluate("JSON.parse(localStorage.getItem('archivio.folders'))[0].smart.query") == 'contratto'
    assert not items(page)

    # La chat di prova è intercettata e non riceve traffico reale.
    page.evaluate("""()=>{
      localStorage.setItem('archivio.tg',JSON.stringify({chat:0,token:'dummy',
        bot:'simulato',salt:btoa('0'.repeat(16))}));
      localStorage.setItem('archivio.tgKey',btoa('0'.repeat(32)));
      localStorage.setItem('archivio.tgXhr','0');
    }""")
    click(page, '#tgNow')
    page.wait_for_function("!!localStorage.getItem('archivio.tgFold')")
    click(page, '#tgFull')
    click(page, '#dlgOk')
    page.wait_for_function("!!localStorage.getItem('archivio.tgFullAt')")
    page.evaluate("localStorage.clear()")
    load(page, archive(3))
    before = items(page)
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, 'w') as z:
        records = [dict(id='n', kind='note', modAt=5),
                   dict(id='f', kind='note', body='ID errato', modAt=5)]
        z.writestr('_archivio/archivio.json', json.dumps(dict(v=2, at=5, items=records, all=['n','f'])))
    load(page, dict(name='indice.zip', mimeType='application/zip', buffer=stream.getvalue()))
    assert items(page) == before

    def packed(name, manifest):
        data = io.BytesIO()
        with zipfile.ZipFile(data, 'w') as z:
            z.writestr('_archivio/archivio.json', json.dumps(manifest))
            z.writestr('File/file.txt', 'FRASE1')
            z.writestr('Note/test.txt', 'testo originale')
        return dict(name=name, mimeType='application/zip', buffer=data.getvalue())

    # Un percorso ambiguo non deve produrre due file o sovrascrivere una nota.
    records = [dict(id=i, kind='text', size=6, zipPath='File/file.txt') for i in ('a', 'b')]
    load(page, packed('doppio.zip', dict(v=2, at=6, items=records, all=['a', 'b'])))
    assert items(page) == before
    note = dict(id='n', kind='note', body='testo diverso', modAt=7, zipPath='Note/test.txt')
    load(page, packed('nota.zip', dict(v=2, at=7, items=[note], all=['n'])))
    assert items(page) == before

    # Copia successiva a un ripristino da ZIP: modAt originale, ma voce di nuovo attiva.
    restored = [i for i in before if i['id'] == 'n']
    load(page, [packed('prima.zip', dict(v=3, delta=True, at=8, deleted=['n'], items=[], all=['f'])),
                packed('dopo.zip', dict(v=3, delta=True, at=9, items=restored, all=['n', 'f']))])
    assert items(page) == before


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        page = browser.new_page(locale='it-IT')
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.route('**/*', serve)
        page.set_default_timeout(8000)
        check_backup_edges(page)
        browser.close()
        assert not errors, errors
        print('check_backup_edges OK')
