"""Dalla v183: riquadro Preferiti al posto di Note, nessuna nota autonoma nuova, quelle salvate sempre raggiungibili."""
import os

from regression import URL, click, items, ready, serve, sync_playwright

SEED = """async records=>{const db=await new Promise(r=>{const q=indexedDB.open('archivio');q.onsuccess=()=>r(q.result)});
  const tx=db.transaction('items','readwrite');for(const i of records)tx.objectStore('items').put(i);
  await new Promise(r=>tx.oncomplete=r);db.close()}"""
LABELS = '#list .d-cat .lbl'


def start(page, records, ui=None):
    page.evaluate(SEED, records)
    page.evaluate("u=>localStorage.setItem('archivio.ui',JSON.stringify(u))", ui or {})
    page.reload()
    ready(page)


def check_empty(page):
    start(page, [dict(id='doc', kind='text', name='doc.txt', size=5, text='a', addedAt=1)])
    assert page.locator(LABELS).all_inner_texts() == ['Media', 'File', 'Cartelle', 'Preferiti']
    assert page.locator('#list .d-fav .num').inner_text() == '00'
    click(page, '#list .d-fav')
    assert page.inner_text('.ttl2') == 'Preferiti' and 'Nessun preferito' in page.inner_text('#list')
    click(page, '#bHome')
    # Senza note autonome le voci che le riguardano non compaiono.
    click(page, '#bSet')
    click(page, '#bFeatures')
    assert page.locator('#feature-notes').is_hidden() and page.locator('#feature-vault').is_visible()


def check_old_archive(page):
    # Preferenze della v182: Note prima, riquadro Cartelle spento, sezione Preferiti attiva.
    start(page, [dict(id='doc', kind='text', name='doc.txt', size=5, text='a', addedAt=1, fav=5),
                 dict(id='n', kind='note', body='Lista della spesa', addedAt=2, updatedAt=2, fav=6)],
          dict(dash=dict(order=['note', 'file', 'media'], note=True, folder=False), homev=180,
               home=dict(order=['favorites', 'cards', 'resume', 'recent'], favorites=True)))
    assert page.locator(LABELS).all_inner_texts() == ['File', 'Media', 'Preferiti']
    assert page.locator('#list .d-fav .num').inner_text() == '02'
    assert 'Preferiti' not in page.locator('#list .hh h2').all_inner_texts()
    # La nota di prima si apre dai Preferiti, da Tutto e dalla ricerca, e si modifica ancora.
    for view in ('fav', 'every'):
        page.evaluate('v=>goView(v)', view)
        assert page.locator('#list [data-note="n"]').count() == 1, view
    page.click('#list [data-note="n"]')
    page.wait_for_selector('#note', state='visible')
    page.evaluate('editNote()')
    page.fill('#nbody', 'Lista della spesa: pane')
    page.click('#nDone')
    page.wait_for_selector('#note', state='hidden')
    assert next(i for i in items(page) if i['id'] == 'n')['body'].endswith('pane')
    page.click('#bSearch')
    page.fill('#sq', 'spesa')
    page.wait_for_selector('#sres [data-note="n"]')
    assert page.locator('#quickFilters [data-kind="note"]').count() == 1
    click(page, '#sx')
    page.wait_for_selector('#search', state='hidden')
    # In Personalizza il riquadro si nasconde e la sezione non c'è più.
    click(page, '#bSet')
    click(page, '#bHomeSet')
    assert page.locator('#home-favorites, #dash-note').count() == 0
    click(page, '#dash-fav')
    assert page.locator('#list .d-fav').count() == 0


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        for check in (check_empty, check_old_archive):
            context = browser.new_context(viewport={'width': 390, 'height': 844})
            context.route('**/*', serve)
            page = context.new_page()
            page.set_default_timeout(8000)
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(URL)
            ready(page)
            check(page)
            assert not errors, errors
            context.close()
            print(check.__name__, 'OK')
        browser.close()
