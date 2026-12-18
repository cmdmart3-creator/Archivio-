"""Verifiche con IndexedDB reale e file sintetici. Tutte le richieste sono locali."""
import io
import json
import os
import zipfile
from pathlib import Path

from playwright.sync_api import sync_playwright


HTML = Path(__file__).resolve().parents[1] / 'index.html'
ZIP_LIB = Path(os.environ['JSZIP_PATH']).resolve()
URL = 'http://localhost/'


def serve(route):
    url = route.request.url
    if url == URL:
        route.fulfill(path=HTML, content_type='text/html')
    elif url.endswith('/jszip.min.js'):
        route.fulfill(path=ZIP_LIB, content_type='application/javascript',
                      headers={'Access-Control-Allow-Origin': '*'})
    elif url.startswith('https://api.telegram.org/'):
        route.fulfill(json={'ok': True}, headers={'Access-Control-Allow-Origin': '*'})
    else:
        route.abort()


def archive(version, damaged=False):
    data = io.BytesIO()
    records = [
        dict(id='n', kind='note', body=f'Nota {version}', addedAt=1, modAt=version),
        dict(id='f', kind='text', size=6, name='file.txt', zipPath='File/file.txt',
             addedAt=1, modAt=version),
    ]
    with zipfile.ZipFile(data, 'w') as z:
        z.writestr('_archivio/archivio.json', json.dumps(
            dict(v=2, at=version, items=records, all=['n', 'f'])))
        z.writestr('File/file.txt', 'FRASE1')
    payload = data.getvalue()
    if damaged:
        payload = payload.replace(b'FRASE1', b'FRASE2')
    return dict(name=f'backup-{version}.zip', mimeType='application/zip', buffer=payload)


DB = """async ([store,operation,key])=>{
  const r=indexedDB.open('archivio');
  const db=await new Promise(a=>r.onsuccess=()=>a(r.result));
  const tx=db.transaction(store,operation==='delete'?'readwrite':'readonly');
  const s=tx.objectStore(store);
  const q=operation==='getAll'?s.getAll():s[operation](key);
  await new Promise((ok,fail)=>{tx.oncomplete=ok;tx.onabort=()=>fail(tx.error)});
  db.close();
  return q.result instanceof Blob?await q.result.text():q.result;
}"""


def items(page):
    return page.evaluate(DB, ['items', 'getAll', None])


def click(page, selector):
    page.evaluate('s=>document.querySelector(s).click()', selector)


def ready(page):
    page.wait_for_function("document.querySelector('#list').innerText.length>0")


def load(page, files):
    page.set_input_files('#zin', files)
    page.wait_for_function("!document.querySelector('#toast').classList.contains('prog')")


def check_backup(page):
    load(page, archive(3, damaged=True))
    assert not items(page), 'ZIP corrotto accettato'
    load(page, [archive(2), archive(1)])
    assert page.evaluate(DB, ['items', 'get', 'n'])['body'] == 'Nota 2'
    page.evaluate(DB, ['blobs', 'delete', 'f'])
    page.evaluate("""()=>{
      localStorage.setItem('archivio.tg',JSON.stringify({chat:0,token:'dummy',
        bot:'simulato',salt:btoa('0'.repeat(16))}));
      localStorage.setItem('archivio.tgKey',btoa('0'.repeat(32)));
      localStorage.setItem('archivio.tgXhr','0');
    }""")
    click(page, '#tgFull')
    click(page, '#dlgOk')
    page.wait_for_function("document.querySelector('#tm').textContent.includes('parziale')")
    assert page.evaluate("localStorage.getItem('archivio.tgFullAt')") is None
    page.evaluate('localStorage.clear()')
    load(page, archive(2))
    assert page.evaluate(DB, ['blobs', 'get', 'f']) == 'FRASE1'
    click(page, '#bSet')
    click(page, '#bExport')
    page.wait_for_selector('#bExport.ready', state='attached')
    click(page, '#setDone')
    click(page, '#bNote')
    page.fill('#nbody', 'Ultima nota')
    click(page, '#nDone')
    page.wait_for_function("document.querySelector('#bxT').textContent==='Rigenera backup'")
    click(page, '#bSet')
    click(page, '#bExport')
    page.wait_for_function("document.querySelector('#bxT').textContent==='Salva backup'")
    with page.expect_download() as download:
        click(page, '#bExport')
    with zipfile.ZipFile(download.value.path()) as z:
        saved = json.loads(z.read('_archivio/archivio.json'))['items']
        assert any(it.get('body') == 'Ultima nota' for it in saved)
        assert not z.testzip()


def fail_write(page, number):
    page.evaluate("""number=>{
      const put=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(...args){
        if(this.name==='items'&&!--number)throw new DOMException('Full','QuotaExceededError');
        return put.apply(this,args)
      }
    }""", number)


def check_notes(page):
    click(page, '#bNote')
    page.fill('#nbody', 'Originale')
    click(page, '#nDone')
    page.wait_for_selector('#note', state='hidden')
    other = page.context.new_page()
    other.goto(URL)
    ready(other)
    click(page, '#list [data-note]')
    click(page, '#nEdit')
    page.fill('#nbody', 'Ultima versione')
    click(page, '#nAtt')
    assert page.input_value('#nbody') == 'Ultima versione'
    page.set_input_files('#ain', dict(name='test.txt', mimeType='text/plain', buffer=b'ciao'))
    page.wait_for_selector('[data-aid]', state='attached')
    click(other, '#list [data-note]')
    click(other, '#nbFav')
    other.wait_for_selector('#nbFav.faved', state='attached')
    assert next(i for i in items(page) if i['kind'] == 'note')['body'] == 'Ultima versione'
    other.wait_for_timeout(6200)  # oltre la vecchia pulizia automatica
    child = next(i for i in items(page) if i['kind'] == 'text')
    assert page.evaluate(DB, ['blobs', 'get', child['id']]) == 'ciao'
    other.close()
    page.reload()
    ready(page)
    click(page, '#list [data-note]')
    click(page, '#nEdit')
    fail_write(page, 2)
    click(page, '#nDel')
    page.wait_for_function("document.querySelector('#tm').textContent.includes('Nessun elemento')")
    assert all(not i.get('trashedAt') for i in items(page))
    page.reload()
    ready(page)
    click(page, '#bNote')
    fail_write(page, 1)
    page.fill('#nbody', 'Bozza da conservare')
    click(page, '#nDone')
    page.wait_for_function("document.querySelector('#tm').textContent.includes('non salvata')")
    page.wait_for_timeout(350)
    assert page.is_visible('#note') and page.input_value('#nbody') == 'Bozza da conservare'


def check_search(page):
    page.set_input_files('#fin', [dict(name=f'match{i}.txt', mimeType='text/plain',
                                       buffer=b'ciao') for i in range(45)])
    page.wait_for_function("document.querySelector('#tm').textContent.includes('45 file aggiunti')")
    click(page, '#bSearch')
    page.fill('#sq', 'match')
    assert page.locator('#sres .slabel').text_content() == '45 risultati'
    click(page, '#searchMore')
    assert page.locator('#sres [data-id]').count() == 45


def check_reminder(page):
    click(page, '#bCal')
    click(page, '#bAdd')
    page.fill('#rMsg', 'Promemoria')
    click(page, '#rOk')
    page.wait_for_selector('[data-ropen]')
    click(page, '[data-ropen]')
    click(page, '#nEdit')
    page.fill('#nbody', 'Testo da conservare')
    click(page, '#nDone')
    page.wait_for_selector('#note', state='hidden')
    click(page, '[data-rdone]')
    page.wait_for_selector('.rrow.done', state='attached')
    page.reload()
    ready(page)
    click(page, '#bCal')
    page.wait_for_selector('[data-rdone]', state='detached')
    record = items(page)[0]
    assert record['body'] == 'Testo da conservare'
    assert 'trashedAt' not in record and 'rem' not in record


def check_mobile(page):
    page.emulate_media(reduced_motion='reduce')
    page.evaluate("""async()=>{
      const r=indexedDB.open('archivio');
      const db=await new Promise(a=>r.onsuccess=()=>a(r.result));
      const tx=db.transaction('items','readwrite');
      for(let i=0;i<14;i++){
        const it={id:'n'+i,kind:'note',body:'Progetto '+i,addedAt:Date.now()-i*60000};
        if(i<2)it.rem={at:Date.now()-60000,done:false};
        if(i===13)it.fav=Date.now();
        tx.objectStore('items').put(it)
      }
      await new Promise(a=>tx.oncomplete=a);db.close()
    }""")
    page.reload()
    ready(page)
    for width in [320, 375, 390, 430]:
        page.set_viewport_size(dict(width=width, height=740))
        page.evaluate('()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))')
        page.wait_for_function('document.documentElement.scrollWidth<=innerWidth', timeout=2000)
        assert page.locator('.compact .dcard').count() == 4
        assert page.locator('.duebar .rrow').count() == 1
        assert page.locator('.hsec .row').count() == 12
    page.tap('#dueToggle')
    assert page.locator('.duebar .rrow').count() == 2
    page.tap('#dueToggle')
    page.tap('.fcard')
    page.tap('#nMore')
    assert page.is_visible('#nbFold') and page.is_visible('#nbTrash')
    page.keyboard.press('Escape')
    assert page.is_hidden('#noteActions') and page.is_visible('#note')
    page.tap('.nbedit')
    assert page.input_value('#nbody') == 'Progetto 13'
    page.tap('#nDone')
    page.wait_for_selector('#note', state='hidden')
    page.focus('.fcard')
    page.keyboard.press('Space')
    page.tap('#sAll')
    assert page.locator('#sCount').text_content() == '13 selezionati'
    page.tap('#sCancel')
    page.tap('[data-f2="note"]')
    assert page.locator('#list .row').count() == 14
    page.tap('#bHome')
    page.tap('#bSet')
    page.tap('#bCustom')
    page.tap('#cPrev [data-sec="folder"]')
    assert page.locator('#cSelN').text_content() == 'Cartelle'
    page.tap('#cBack')
    page.tap('#setDone')
    page.tap('.fcard')
    page.tap('#nMore')
    page.tap('#nbFold')
    page.wait_for_selector('#fdlg')
    page.tap('#fNo')
    page.tap('#nClose')
    page.wait_for_selector('#note', state='hidden')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        for check in [check_mobile, check_backup, check_notes, check_search, check_reminder]:
            context = browser.new_context(viewport={'width': 375, 'height': 667}, has_touch=True)
            errors = []
            context.on('page', lambda p: p.on('pageerror', lambda e: errors.append(str(e))))
            context.route('**/*', serve)
            tab = context.new_page()
            tab.set_default_timeout(15000)
            tab.goto(URL)
            ready(tab)
            check(tab)
            assert not errors, errors
            context.close()
            print(check.__name__, 'OK')
        browser.close()
