"""Cestino con allegati eliminati in momenti diversi, in IndexedDB reale."""
import os

from playwright.sync_api import sync_playwright
from regression import DB, URL, click, items, ready, serve


def seed(page, expired=False):
    page.evaluate("""async expired=>{
      const db=await new Promise(r=>{let q=indexedDB.open('archivio');q.onsuccess=()=>r(q.result)});
      const tr=db.transaction(['items','blobs'],'readwrite'), store=tr.objectStore('items');
      const now=Date.now(), stamp=expired?now-31*86400000:now;
      store.put({id:'m',kind:'note',body:'Prova',addedAt:1,trashedAt:stamp});
      for(const id of ['a','b']){
        store.put({id,note:'m',kind:'text',name:id+'.txt',size:1,addedAt:1,trashedAt:id==='a'?stamp:now-10000});
        tr.objectStore('blobs').put(new Blob([id]),id)
      }
      await new Promise((ok,fail)=>{tr.oncomplete=ok;tr.onabort=fail});db.close()
    }""", expired)
    page.reload()
    ready(page)
    click(page, '#bSet')
    click(page, '#bTrash')


def check_purge(page):
    seed(page)
    page.locator('#list [data-note="m"]').press('Space')
    click(page, '#sDel')
    click(page, '#dlgOk')
    page.wait_for_selector('#list [data-note="m"]', state='detached')
    # La cancellazione vera avviene allo scadere dei 5 secondi di Annulla.
    assert len(items(page)) == 3
    page.wait_for_timeout(5500)
    check_remaining(page)


def check_swipe(page):
    # Cambiare vista durante l'animazione non deve trasformare Ripristina in Archivia.
    seed(page)
    page.locator('#list [data-sw="m"]').evaluate("""row=>{
        const fire=(type,x)=>row.dispatchEvent(new PointerEvent(type,{
          bubbles:true,pointerId:1,clientX:x,clientY:100,pointerType:'touch'
        }));
        fire('pointerdown',1);fire('pointermove',row.clientWidth);fire('pointerup',row.clientWidth);
        document.querySelector('#bHome').click()
    }""")
    page.wait_for_selector('#list [data-note="m"]', state='attached')
    assert {r['id'] for r in items(page) if r.get('trashedAt')} == {'b'}


def check_expiry(page):
    seed(page, True)
    check_remaining(page)


def check_remaining(page):
    rows = items(page)
    assert [r['id'] for r in rows] == ['b'], rows
    assert rows[0]['trashedAt'] and 'note' not in rows[0]
    assert page.evaluate(DB, ['blobs', 'get', 'a']) is None
    assert page.evaluate(DB, ['blobs', 'get', 'b']) == 'b'
    page.locator('#list [data-id="b"]').press('Space')
    click(page, '#sBack')
    page.wait_for_selector('#list [data-id="b"]', state='detached')
    assert 'trashedAt' not in items(page)[0]


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        for check in [check_purge, check_expiry, check_swipe]:
            page = browser.new_page(locale='it-IT')
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.route('**/*', serve)
            page.set_default_timeout(5000)
            page.goto(URL)
            ready(page)
            check(page)
            assert not errors, errors
            page.close()
            print(check.__name__, 'OK')
        browser.close()
