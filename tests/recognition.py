"""Categorie dei documenti e dati lasciati da calendario e promemoria, tolti nella v162."""
import json
import os

from playwright.sync_api import sync_playwright
from regression import URL, click, items, ready, serve


def check_recognition(page):
    page.set_input_files('#fin', dict(name='prova.txt', mimeType='text/plain',
                                      buffer=b'Fattura numero 32 del 12/01/2099. Scadenza 31 gennaio 2099.'))
    page.wait_for_selector('#list [data-id]')
    page.reload()
    ready(page)
    click(page, '#bSet')
    click(page, '#bArchiveSet')
    click(page, '#openRecognition')
    page.wait_for_selector('#recognitionDlg[open]')
    assert 'Fattura' in page.inner_text('#recognized')
    # Nessuna data proposta: resta soltanto Apri.
    assert page.locator('#recognized button').all_inner_texts() == ['Apri']
    click(page, '#recognized [data-doc]')
    page.wait_for_selector('#viewer')
    click(page, '#vClose')
    page.wait_for_selector('#viewer', state='hidden')


def check_old_data(page):
    """Note nate come promemoria, preferenze e schede Smart di prima si aprono senza errori e senza perdere nulla."""
    page.evaluate("""async()=>{
      const db=await new Promise(r=>{let q=indexedDB.open('archivio');q.onsuccess=()=>r(q.result)});
      const tx=db.transaction(['items'],'readwrite'),now=Date.now();
      tx.objectStore('items').put({id:'r1',kind:'note',body:'Rinnovare patente',addedAt:now,updatedAt:now,rem:{at:now-1000,done:false,solo:true}});
      tx.objectStore('items').put({id:'r2',kind:'note',body:'Fatto',addedAt:now,updatedAt:now,rem:{at:now-1000,done:true,solo:true}});
      await new Promise(ok=>tx.oncomplete=ok);db.close()
    }""")
    page.evaluate('ui=>localStorage.setItem("archivio.ui",ui)', json.dumps(dict(
        shortcuts=['cal', 'note'], limits=dict(due=2, soon=3),
        home=dict(rev=136, due=True, soon=True, quick=True, order=['soon', 'due', 'recent', 'cards', 'quick']))))
    page.evaluate('f=>localStorage.setItem("archivio.folders",f)', json.dumps([
        dict(id='fsmart', name='Scadenze', c='teal', at=1, modAt=1, smart=dict(info='', query='', type='', fav=False, rem=True))]))
    page.reload()
    ready(page)
    page.wait_for_timeout(3500)
    assert {i['id'] for i in items(page) if i['kind'] == 'note' and not i.get('trashedAt')} == {'r1', 'r2'}
    assert page.locator('#list [data-note]').count() == 2
    assert page.locator('#list .shortcuts button').all_inner_texts() == ['Nuova nota']
    click(page, '#list [data-note="r1"]')
    click(page, '#nEdit')
    page.fill('#nbody', 'Patente rinnovata')
    click(page, '#nDone')
    page.wait_for_selector('#note', state='hidden')
    assert next(i for i in items(page) if i['id'] == 'r1')['body'] == 'Patente rinnovata'
    click(page, '#list [data-f2="folders"]')
    click(page, '[data-fopen="fsmart"]')
    assert page.locator('#list [data-note]').count() == 0
    click(page, '#bHome')


def check_removed(page):
    html = page.content().lower()
    for word in ['promemoria', 'aria-label="calendario"', 'in scadenza']:
        assert word not in html, word


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        context = browser.new_context(viewport={'width': 375, 'height': 720}, has_touch=True, timezone_id='Europe/Rome')
        context.route('**/*', serve)
        tab = context.new_page()
        errors = []
        tab.on('pageerror', lambda e: (errors.append(str(e)), print(e)))
        tab.set_default_timeout(10000)
        tab.goto(URL)
        ready(tab)
        check_recognition(tab)
        check_old_data(tab)
        check_removed(tab)
        assert not errors, errors
        print('Categorie e dati precedenti OK')
        browser.close()
