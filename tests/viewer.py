"""Visore: menu Altre azioni, rinomina dal titolo, posizione di lettura e cambio file."""
import base64
import os
from regression import URL, items, ready, serve, sync_playwright


def text(name, lines):
    body = ''.join(f'Riga {n} di {name}\n' for n in range(lines))
    return dict(name=name, mimeType='text/plain', buffer=body.encode())


def check_viewer(page):
    page.set_input_files('#fin', [text('lungo.txt', 600), text('dati.csv', 40)])
    page.wait_for_selector('#list [data-id]', state='attached')
    page.wait_for_function("!document.querySelector('#toast').classList.contains('prog')")
    db = {i['name']: i['id'] for i in items(page)}
    page.locator(f'#list [data-id="{db["lungo.txt"]}"]').first.click()
    page.wait_for_selector('#vBody pre.prose')

    # Le azioni rare stanno nel menu, che si chiude con Esc senza chiudere il visore.
    assert not page.locator('#vRen').is_visible()
    page.click('#vMore')
    assert page.locator('#vRen').is_visible() and page.locator('#vDel').is_visible()
    assert not page.locator('#vTools').is_visible()
    page.keyboard.press('Escape')
    page.wait_for_selector('#vMenu', state='hidden')  # esce sfumando
    assert page.locator('#viewer').is_visible()

    # Rinomina dal titolo: selezione senza estensione, Esc annulla, Invio salva.
    page.click('#vTitle')
    assert page.evaluate("(e=>[e.selectionStart,e.selectionEnd])(document.querySelector('#vName'))") == [0, 5]
    page.keyboard.type('scartato')
    page.keyboard.press('Escape')
    assert page.locator('#viewer').is_visible() and page.inner_text('#vTitle') == 'lungo.txt'
    page.click('#vMore')
    page.click('#vRen')
    page.keyboard.type('appunti')
    page.keyboard.press('Enter')
    page.wait_for_function("document.querySelector('#vTitle').textContent==='appunti.txt'")
    page.wait_for_function(f"""async()=>{{
        const r=indexedDB.open('archivio');const db=await new Promise(a=>r.onsuccess=()=>a(r.result));
        const g=db.transaction('items').objectStore('items').get('{db["lungo.txt"]}');
        const it=await new Promise(a=>g.onsuccess=()=>a(g.result));db.close();return it.name==='appunti.txt'}}""")

    # Scorrendo verso il basso le barre si nascondono; la posizione viene ripresa.
    for _ in range(4):
        page.evaluate("document.querySelector('#vBody').scrollBy(0,500)")
        page.wait_for_timeout(60)
    assert page.evaluate("document.querySelector('#viewer').classList.contains('bare')")
    top = page.evaluate("document.querySelector('#vBody').scrollTop")
    page.keyboard.press('ArrowRight')
    page.wait_for_function("document.querySelector('#vTitle').textContent==='dati.csv'")
    assert page.locator('#vBody pre:not(.prose)').count() == 1
    page.keyboard.press('Escape')
    page.wait_for_selector('#viewer', state='hidden')
    page.reload()
    ready(page)
    page.locator(f'#list [data-id="{db["lungo.txt"]}"]').first.click()
    page.wait_for_selector('#vBody pre.prose')
    page.wait_for_function(f"Math.abs(document.querySelector('#vBody').scrollTop-{top})<40")


def check_home_photos(page):
    # Dalla Home il visore scorre tutte le foto, non solo le anteprime di Foto recenti.
    photos = [page.evaluate('''n=>{const c=document.createElement('canvas');c.width=c.height=8;
        const x=c.getContext('2d');x.fillStyle=`hsl(${n*40} 70% 50%)`;x.fillRect(0,0,8,8);
        return c.toDataURL('image/png').split(',')[1]}''', n) for n in range(8)]
    page.set_input_files('#fin', [dict(name=f'foto{n}.png', mimeType='image/png', buffer=base64.b64decode(d))
                                  for n, d in enumerate(photos)])
    page.wait_for_function("!document.querySelector('#toast').classList.contains('prog')")
    page.wait_for_selector('#list .tile[data-id]')
    assert page.locator('#list .tile').count() < 8
    page.locator('#list .tile[data-id]').first.click()
    page.wait_for_selector('#vInfo:has-text("1 di 8")')
    page.keyboard.press('Escape')
    page.wait_for_selector('#viewer', state='hidden')


def check_note_bar(page):
    # La barra di lettura non compare mentre si scrive.
    page.click('#bNote')
    page.fill('#nbody', 'Prova barra')
    assert page.locator('.nbar').is_hidden()
    page.click('#nDone')
    page.wait_for_selector('#note', state='hidden')
    page.locator('#list [data-note]').first.click()
    page.wait_for_selector('.nbar', state='visible')
    page.click('.nbedit')
    page.wait_for_selector('.nbar', state='hidden')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        page = browser.new_page(viewport={'width': 390, 'height': 700}, has_touch=True)
        page.route('**/*', serve)
        page.set_default_timeout(9000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(URL)
        ready(page)
        check_viewer(page)
        page.keyboard.press('Escape')
        page.wait_for_selector('#viewer', state='hidden')
        check_home_photos(page)
        check_note_bar(page)
        assert not errors, errors
        print('check_viewer, check_home_photos, check_note_bar OK')
        browser.close()
