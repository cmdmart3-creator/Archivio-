"""Azioni su più elementi e dati cambiati in un’altra finestra."""
import os

from playwright.sync_api import sync_playwright
from regression import URL, DB, click, items, load, archive, ready, serve


def check_share(page):
    page.evaluate("""() => {
      window.sent=[];
      navigator.canShare=()=>true;
      navigator.share=async ({files})=>sent.push(files.map(f=>f.name));
    }""")
    click(page, '[data-f2="all"]')
    page.locator('#list [data-note="n"]').press('Space')
    click(page, '#sAll')
    click(page, '#sShare')
    page.wait_for_function('sent.length===1')
    assert sorted(page.evaluate('sent[0]')) == ['Nota 3.txt', 'file.txt']
    page.evaluate(DB, ['blobs', 'delete', 'f'])
    page.locator('#list [data-note="n"]').press('Space')
    click(page, '#sAll')
    click(page, '#sShare')
    page.wait_for_function("document.querySelector('#tm').textContent.includes('Nessun file condiviso')")
    assert page.evaluate('sent.length') == 1
    assert page.locator('#sShare').is_enabled()


def check_attachment(page):
    page.evaluate("""async () => {
      const q=indexedDB.open('archivio');
      const db=await new Promise(r=>q.onsuccess=()=>r(q.result));
      const tx=db.transaction(['items','blobs'],'readwrite');
      tx.objectStore('items').put({id:'extra',kind:'text',name:'extra.txt',note:'n',size:1,addedAt:2});
      tx.objectStore('blobs').put(new Blob(['a']),'extra');
      await new Promise((ok,fail)=>{tx.oncomplete=ok;tx.onabort=fail});
      db.close()
    }""")
    page.locator('#list [data-note="n"]').press('Space')
    click(page, '#sDel')
    page.wait_for_function("document.querySelector('#tm').textContent.includes('Nessun elemento eliminato')")
    assert all(not i.get('trashedAt') for i in items(page))
    page.reload()
    ready(page)
    page.locator('#list [data-note="n"]').press('Space')
    click(page, '#sDel')
    page.wait_for_function("document.querySelector('#tm').textContent.includes('Nota nel cestino')")
    assert {i['id'] for i in items(page) if i.get('trashedAt')} == {'n', 'extra'}


def check_folder(page):
    page.evaluate("""localStorage.setItem('archivio.folders', JSON.stringify([{id:'lost',name:'Prova'}]))""")
    page.reload()
    ready(page)
    page.locator('#list [data-note="n"]').press('Space')
    click(page, '#sFold')
    page.wait_for_selector('[data-fid="lost"]')
    page.evaluate("localStorage.removeItem('archivio.folders')")
    click(page, '[data-fid="lost"]')
    page.wait_for_function("document.querySelector('#tm').textContent.includes('Cartella non disponibile')")
    assert all(not i.get('folderId') for i in items(page))


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        for check in [check_share, check_attachment, check_folder]:
            page = browser.new_page(locale='it-IT')
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.route('**/*', serve)
            page.set_default_timeout(5000)
            page.goto(URL)
            ready(page)
            load(page, archive(3))
            check(page)
            assert not errors, errors
            page.close()
            print(check.__name__, 'OK')
        browser.close()
