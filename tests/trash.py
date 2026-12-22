"""Cestino: ripristino da visore e nota, ritorno, ricerca dedicata; puntino del backup nella Home."""
import os

from playwright.sync_api import sync_playwright
from regression import URL, click, items, ready, serve

SEED = '''async()=>{const r=indexedDB.open('archivio');const db=await new Promise(a=>r.onsuccess=()=>a(r.result));
  const now=Date.now(),day=864e5,png=await (await fetch('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')).blob();
  const tx=db.transaction(['items','blobs','thumbs'],'readwrite'),s=tx.objectStore('items');
  for(const [id,d] of [['p1',1.5],['p2',28.5]]){
    s.put({id,kind:'image',name:id+'.png',size:70,addedAt:now,trashedAt:now-d*day});
    tx.objectStore('blobs').put(png,id);tx.objectStore('thumbs').put(png,id)}
  s.put({id:'n',kind:'note',body:'Nota eliminata',addedAt:now,trashedAt:now-day});
  s.put({id:'a',kind:'text',note:'n',name:'allegato.txt',size:1,addedAt:now,trashedAt:now-day});
  s.put({id:'v',kind:'note',body:'Nota viva',addedAt:now});
  await new Promise((ok,no)=>{tx.oncomplete=ok;tx.onabort=()=>no(tx.error)});db.close()}'''


def trashed(page):
    return {i['id'] for i in items(page) if i.get('trashedAt')}


def title(page):
    return page.locator('.ttl2').inner_text()


def check(page):
    # Home: niente bollino, puntino sull'ingranaggio finché manca una copia.
    assert page.locator('#list .d-all button').count() == 0
    assert page.locator('#bSet.todo').get_attribute('aria-label') == 'Impostazioni, backup da fare'
    # Dagli Archiviati al cestino e ritorno.
    click(page, '#bArc')
    page.locator('.tolink').click()
    assert title(page) == 'Cestino'
    assert page.locator('#list .tleft').all_inner_texts() == ['29 g', '2 g']
    assert page.locator('#list .tleft.soon').count() == 1
    assert page.locator('#bSearch').is_visible()
    assert page.locator('#bNote').is_hidden() and page.locator('#bAdd').is_hidden()
    # La ricerca trova solo gli elementi eliminati e non lascia il testo all'archivio.
    page.locator('#bSearch').click()
    page.locator('#sq').fill('nota')
    page.wait_for_function("document.querySelectorAll('#sres [data-note]').length===1")
    assert page.locator('#sres [data-note]').get_attribute('data-note') == 'n'
    assert page.locator('#toggleFilters').is_hidden() and page.locator('#quickFilters [data-flag]').count() == 0
    # Nota aperta dal cestino: non si modifica, si ripristina con i suoi allegati.
    page.locator('#sres [data-note]').click()
    page.locator('#nBack').wait_for()
    assert page.locator('#note .nbedit').is_hidden() and page.locator('#nbFav').is_hidden()
    page.locator('#nBack').click()
    page.wait_for_function("document.querySelector('#note').hidden&&!document.querySelector('#list [data-note=n]')")
    assert trashed(page) == {'p1', 'p2'}
    assert next(i for i in items(page) if i['id'] == 'a')['note'] == 'n'
    # Foto: eliminazione annullabile, poi ripristino.
    page.locator('#list [data-id=p1]').click()
    page.locator('#vBack').wait_for()
    assert all(page.locator(s).is_hidden() for s in ('#vFav', '#vRem', '#vMore'))
    page.locator('#vTitle').click()
    assert page.locator('#vName').is_hidden()
    page.locator('#vKill').click()
    page.locator('#dlgNo').click()
    page.wait_for_function("document.querySelector('#dlg').hidden")
    assert trashed(page) == {'p1', 'p2'}
    page.locator('#vBack').click()
    page.wait_for_function("document.querySelector('#viewer').hidden&&!document.querySelector('#list [data-id=p1]')")
    assert trashed(page) == {'p2'}
    click(page, '#bHome')
    assert title(page) == 'Archiviati'
    click(page, '#bHome')
    assert title(page) == 'Archivio' and page.locator('#bAdd').is_visible()
    # Una foto non eliminata conserva i comandi normali.
    page.evaluate("document.querySelector('[data-id=p1]').click()")
    page.locator('#vMore').wait_for()
    assert page.locator('#vBack').is_hidden() and page.locator('#vFav').is_visible()
    page.keyboard.press('Escape')
    page.wait_for_function("document.querySelector('#viewer').hidden")
    page.locator('#bSearch').click()
    assert page.locator('#sq').input_value() == ''
    page.locator('#sx').click()
    page.wait_for_function("document.querySelector('#search').hidden")
    # Dalle Impostazioni: Indietro riapre la pagina Archivio.
    click(page, '#bTrash')
    assert title(page) == 'Cestino'
    click(page, '#bHome')
    page.locator('#pArchive.on').wait_for()
    # Fatta una copia, il puntino sparisce.
    page.evaluate("localStorage.setItem('archivio.lastBackup',Date.now())")
    page.reload()
    ready(page)
    assert page.locator('#bSet.todo').count() == 0


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        context = browser.new_context(viewport={'width': 390, 'height': 844}, reduced_motion='reduce', service_workers='block')
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.route('**/*', serve)
        page.goto(URL)
        ready(page)
        page.evaluate(SEED)
        page.reload()
        ready(page)
        check(page)
        assert not errors, errors
        print('check_trash OK')
        browser.close()


if __name__ == '__main__':
    main()
