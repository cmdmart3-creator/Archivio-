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


def check_archived_row(page):
    """In fondo a Cartelle la riga Archiviati compare solo se c'è qualcosa di archiviato."""
    rows = "id=>new Promise(r=>{const q=indexedDB.open('archivio');q.onsuccess=()=>{const db=q.result,t=db.transaction('items','readwrite'),s=t.objectStore('items');if(id)s.put({id,kind:'note',body:'Archiviata',addedAt:1,archived:true});else s.delete('arc');t.oncomplete=()=>{db.close();r()}}})"
    for one in ('arc', None):
        page.evaluate(rows, one)
        page.reload()
        ready(page)
        page.evaluate("goView('folders')")
        page.wait_for_timeout(300)
        row = page.locator('#list [data-act="arch"]')
        assert row.count() == (1 if one else 0)
        if one:
            assert row.locator('em').inner_text() == '1'
            row.click()
            assert page.inner_text('.ttl2') == 'Archiviati' and page.locator('#list [data-note="arc"]').count() == 1
    page.evaluate("goView('all')")


def check_folder(page):
    page.evaluate("""localStorage.setItem('archivio.folders', JSON.stringify([{id:'lost',name:'Prova'}]))""")
    page.reload()
    ready(page)
    page.locator('#list [data-note="n"]').press('Space')
    # A ogni larghezza c'è una sola via per spostare e niente esce dalla barra.
    size = page.viewport_size
    for width in (320, 374, 375, 390, 430, 820):
        page.set_viewport_size(dict(width=width, height=700))
        click(page, '#sMore')
        page.wait_for_timeout(250)
        assert [page.locator(s).is_visible() for s in ('#sMove', '#sFold')] == ([False, True] if width < 375 else [True, False]), width
        click(page, '#sMore')
        room = page.evaluate('''()=>{const b=document.querySelector('#selbar').getBoundingClientRect(),n=document.querySelector('#sCount');
          n.innerHTML='88<span class="cw"> scelti</span>';const r=[...document.querySelectorAll('#selbar .cb')].filter(x=>x.offsetWidth).map(x=>x.getBoundingClientRect());
          return [r.every(x=>x.left>=b.left&&x.right<=b.right&&x.width>=42),n.scrollWidth<=n.clientWidth]}''')
        assert room == [True, True], (width, room)
    page.set_viewport_size(size)
    # Sposta è nella barra; sugli schermi più stretti di 375 px resta nel menu.
    click(page, '#sMove')
    page.wait_for_selector('[data-fid="lost"]')
    page.evaluate("localStorage.removeItem('archivio.folders')")
    click(page, '[data-fid="lost"]')
    page.wait_for_function("document.querySelector('#tm').textContent.includes('Cartella non disponibile')")
    assert all(not i.get('folderId') for i in items(page))


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        for check in [check_share, check_attachment, check_archived_row, check_folder]:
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
