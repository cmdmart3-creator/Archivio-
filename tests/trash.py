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


def check_forever(page):
    """Elimina per sempre si annulla da visore, nota e selezione; l'avviso resta anche toccando altrove."""
    page.evaluate(SEED)
    page.reload()
    ready(page)
    click(page, '#bTrash')
    # Dal visore.
    page.locator('#list [data-id=p1]').click()
    page.locator('#vKill').click()
    page.locator('#dlgOk').click()
    page.wait_for_function("document.querySelector('#viewer').hidden&&!document.querySelector('#list [data-id=p1]')")
    page.locator('#toast.on').wait_for()
    assert trashed(page) == {'p1', 'p2', 'n', 'a'}
    page.locator('#tu').click()
    page.locator('#list [data-id=p1]').wait_for()
    # Dalla nota, con il suo allegato.
    page.locator('#list [data-note=n]').click()
    click(page, '#nDel')
    page.locator('#dlgOk').click()
    page.wait_for_function("document.querySelector('#note').hidden&&!document.querySelector('#list [data-note=n]')")
    assert page.locator('#tm').inner_text() == 'Eliminato per sempre'
    page.locator('#tu').click()
    page.locator('#list [data-note=n]').wait_for()
    assert trashed(page) == {'p1', 'p2', 'n', 'a'}
    # Dalla selezione; una seconda eliminazione conclude la prima, e Annulla vale solo per l'ultima.
    page.locator('#list [data-id=p1]').press('Space')
    page.locator('#sDel').click()
    page.locator('#dlgOk').click()
    page.wait_for_function("document.querySelector('#selbar').hidden&&!document.querySelector('#list [data-id=p1]')")
    page.locator('#list [data-id=p2]').press('Space')
    page.locator('#list [data-note=n]').click()
    page.locator('#sDel').click()
    page.locator('#dlgOk').click()
    page.wait_for_function("document.querySelector('#list .empty')")
    assert page.locator('#tm').inner_text() == '2 elementi eliminati per sempre'
    assert trashed(page) == {'p2', 'n', 'a'}
    page.locator('#tu').click()
    page.locator('#list [data-id=p2]').wait_for()
    page.wait_for_timeout(5300)
    assert trashed(page) == {'p2', 'n', 'a'}
    # Senza Annulla si cancella allo scadere, allegato compreso.
    page.locator('#list [data-note=n]').press('Space')
    page.locator('#sDel').click()
    page.locator('#dlgOk').click()
    page.wait_for_timeout(6500)
    assert trashed(page) == {'p2'} and all(i['id'] not in ('n', 'a') for i in items(page))
    # Spostare nel cestino: Annulla resta anche toccando altrove.
    page.reload()
    ready(page)
    page.locator('#list .row[data-note=v]').first.press('Space')
    click(page, '#sDel')
    page.locator('#toast.on').wait_for()
    page.wait_for_timeout(600)
    page.mouse.click(195, 500)
    assert page.locator('#toast.on').count() == 1
    page.locator('#tu').click()
    page.wait_for_timeout(300)
    assert trashed(page) == {'p2'}


def check(page):
    # Home: niente bollino, puntino sull'ingranaggio finché manca una copia.
    assert page.locator('#list .d-all button').count() == 0
    assert page.locator('#bSet.todo').get_attribute('aria-label') == 'Impostazioni, backup da fare'
    # Dagli Archiviati al cestino e ritorno.
    click(page, '#list [data-f2="folders"]')
    assert page.locator('#list [data-act="arch"]').count() == 0   # niente di archiviato: la riga non c'è
    page.evaluate('openArch()')
    page.locator('.tolink').click()
    assert title(page) == 'Cestino'
    # Il velo della testata non copre ciò che sta appena sotto.
    assert page.evaluate("getComputedStyle(document.querySelector('.top'),'::before').bottom") == '0px'
    assert page.locator('#list .tleft').all_inner_texts() == ['29 g', '2 g']
    assert page.locator('#list .tleft.soon').count() == 1
    assert page.locator('#bSearch').is_visible()
    assert page.locator('#bAdd').is_hidden()
    # Tenendo premuto si seleziona; lasciando prima l'elemento torna com'era.
    box = page.locator('#list [data-id=p1]').bounding_box()
    page.mouse.move(box['x'] + 40, box['y'] + 40)
    page.mouse.down()
    assert page.locator('#list .hold').count() == 1
    page.mouse.move(box['x'] + 40, box['y'] + 60)
    assert page.locator('#list .hold').count() == 0
    page.wait_for_timeout(500)
    assert page.locator('#selbar').is_hidden()
    page.mouse.move(380, 700)   # si rilascia fuori, altrimenti è un tocco che apre la foto
    page.mouse.up()
    page.mouse.move(box['x'] + 40, box['y'] + 40)
    page.mouse.down()
    page.locator('#selbar').wait_for()
    page.mouse.up()
    assert page.locator('#sCount').inner_text() == '1 scelto'
    page.wait_for_function("!document.querySelector('#list :is(.hold,.mkin)')")
    page.locator('#sCancel').click()
    # Selezione: nel cestino Ripristina è nella barra, senza menu.
    page.locator('#list [data-id=p1]').press('Space')
    assert page.locator('#sBack').is_visible() and page.locator('#sDel').is_visible() and page.locator('#sMore').is_hidden()
    page.locator('#sCancel').click()
    assert page.locator('#bEmpty').is_visible() and page.locator('#list [data-act]').count() == 0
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
    assert all(page.locator(s).is_hidden() for s in ('#vNote', '#vFav', '#vMore'))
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
    assert title(page) == 'Cartelle'
    click(page, '#bHome')
    assert title(page) == 'Archivio' and page.locator('#bAdd').is_visible()
    # Fuori dal cestino: Elimina nella barra, Preferiti nel menu.
    page.locator('#list .row[data-note=v]').first.press('Space')
    assert page.locator('#sDel').is_visible() and page.locator('#sBack').is_hidden() and page.locator('#sFav').is_hidden()
    page.locator('#sMore').click()
    assert page.locator('#sFav').inner_text() == 'Aggiungi ai preferiti'
    page.locator('#sFav').click()
    page.wait_for_function("document.querySelector('#selbar').hidden")
    assert next(i for i in items(page) if i['id'] == 'v')['fav']
    page.locator('#list .row[data-note=v]').first.press('Space')
    page.locator('#sMore').click()
    assert page.locator('#sFav').inner_text() == 'Togli dai preferiti'
    page.keyboard.press('Escape')
    page.locator('#sCancel').click()
    assert page.locator('#bEmpty').is_hidden()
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
    # Svuota sta in basso, chiede conferma e a cestino vuoto sparisce.
    page.locator('#bEmpty').click()
    page.locator('#dlgOk').click()
    page.wait_for_function("document.querySelector('#list .empty')")
    assert page.locator('#bEmpty').is_hidden() and page.locator('#bSearch').is_visible()
    # Per 5 secondi si può annullare, anche dopo aver toccato altrove; nel frattempo niente è cancellato.
    page.wait_for_timeout(600)
    page.mouse.click(195, 500)
    assert page.locator('#toast.on').count() == 1 and trashed(page) == {'p2'}
    page.locator('#tu').click()
    page.locator('#list [data-id=p2]').wait_for()
    page.wait_for_timeout(5300)
    assert trashed(page) == {'p2'} and page.locator('#bEmpty').is_visible()
    # Senza Annulla si cancella allo scadere e l'avviso sparisce.
    page.locator('#bEmpty').click()
    page.locator('#dlgOk').click()
    page.wait_for_function("document.querySelector('#list .empty')")
    page.wait_for_timeout(4000)
    assert trashed(page) == {'p2'} and page.locator('#toast.on').count() == 1
    page.wait_for_timeout(1500)
    assert not trashed(page) and page.locator('#toast.on').count() == 0
    check_forever(page)
    # Se l'app va in secondo piano si cancella subito.
    page.evaluate(SEED)
    page.reload()
    ready(page)
    click(page, '#bTrash')
    page.locator('#bEmpty').click()
    page.locator('#dlgOk').click()
    page.wait_for_function("document.querySelector('#list .empty')")
    page.evaluate("Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden")
    page.wait_for_timeout(500)
    assert not trashed(page)
    click(page, '#bHome')
    page.locator('#settings.on').wait_for()
    # Fatta una copia, il puntino sparisce.
    page.evaluate("localStorage.setItem('archivio.lastBackup',Date.now())")
    page.reload()
    ready(page)
    assert page.locator('#bSet.todo').count() == 0


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        context = browser.new_context(locale='it-IT', viewport={'width': 390, 'height': 844}, reduced_motion='reduce', service_workers='block')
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
