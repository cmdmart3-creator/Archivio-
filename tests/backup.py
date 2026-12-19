"""Backup di sole cartelle e importazione con indice incompleto."""
import io
import json
import os
import zipfile

from regression import URL, archive, click, items, load, ready, serve, sync_playwright


def check_backup_edges(page):
    page.goto(URL)
    ready(page)
    click(page, '[data-f2="folders"]')
    click(page, '#bAdd')
    click(page, '[data-kind="smart"]')
    page.fill('#fIn', 'Documenti')
    page.fill('#smartQuery', 'contratto')
    click(page, '#fOk')
    page.wait_for_selector('[data-links]')
    click(page, '#bSet')
    click(page, '#bExport')
    page.wait_for_selector('#bExport.ready')
    with page.expect_download() as downloaded:
        click(page, '#bExport')
    payload = downloaded.value.path().read_bytes()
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


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        page = browser.new_page()
        page.route('**/*', serve)
        page.set_default_timeout(8000)
        check_backup_edges(page)
        browser.close()
        print('check_backup_edges OK')
