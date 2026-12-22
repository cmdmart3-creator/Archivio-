"""Verifiche con IndexedDB reale e file sintetici. Tutte le richieste sono locali."""
import io
import json
import os
import zipfile
from pathlib import Path

from playwright.sync_api import sync_playwright


HTML = Path(__file__).resolve().parents[1] / 'index.html'
ZIP_LIB = HTML.parent / 'vendor/jszip.min.js'
URL = 'http://localhost/'


def serve(route):
    url = route.request.url
    if url == URL:
        route.fulfill(path=HTML, content_type='text/html')
    elif url == URL + 'vendor/jszip.min.js':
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


def open_custom_panel(page, panel):
    tab = {'colors': 'colors', 'numbers': 'numbers', 'cards': 'home',
           'sections': 'home', 'photos': 'app', 'reading': 'app'}.get(panel, panel)
    # I contenuti della Home si aprono dalla voce Home; Aspetto ha Stile, Colori, Numeri e Foto.
    button = page.locator(f'[data-custom-tab="{tab}"]')
    if page.locator(f'[data-custom-page="{tab}"]').is_visible():
        return
    if not button.is_visible():
        page.locator('#cBack').click()
        page.locator('#custom:not(.on)').wait_for(state='attached')
        page.locator('#bHomeSet' if tab == 'home' else '#bCustom').click()
        page.locator('#custom.on').wait_for(state='attached')
    if tab != 'home':
        button.click()
    page.locator(f'[data-custom-page="{tab}"]').wait_for(state='visible')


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
    page.wait_for_function("document.querySelector('#bxT').textContent==='Crea backup'")
    click(page, '#bSet')
    click(page, '#bExport')
    page.wait_for_function("document.querySelector('#bxT').textContent==='Scarica backup'")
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
    page.wait_for_selector('#noteAttMenu[open]')
    assert page.input_value('#nbody') == 'Ultima versione'
    with page.expect_file_chooser() as chooser:
        page.click('#noteAttFiles')
    chooser.value.set_files(dict(name='test.txt', mimeType='text/plain', buffer=b'ciao'))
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
                                       buffer=f'ciao {i}'.encode()) for i in range(45)])
    page.wait_for_function("document.querySelector('#tm').textContent.includes('45 file aggiunti')")
    click(page, '#bSearch')
    page.fill('#sq', 'match')
    assert page.locator('#sres .slabel').text_content() == '45 risultati'
    click(page, '#searchMore')
    assert page.locator('#sres [data-id]').count() == 45
    # Il pannello si allarga quando il campo perde il fuoco: misura a pannello fermo e righe entrate.
    page.wait_for_function("document.querySelector('#search .ss').offsetHeight>=innerHeight-25&&!document.querySelector('#sres').classList.contains('enter')&&!document.querySelector('#sres').getAnimations({subtree:true}).length")
    page.locator('#sres [data-id]').last.scroll_into_view_if_needed()
    pos = page.locator('#sres').evaluate('el=>el.scrollTop')
    assert pos > 0
    click(page, '#toggleFilters')
    click(page, '#sx')
    page.wait_for_selector('#search', state='hidden')
    click(page, '#bSearch')
    again = page.locator('#sres').evaluate('el=>[el.scrollTop,el.scrollHeight,el.clientHeight]')
    assert abs(again[0] - pos) <= 1, (pos, again)
    page.locator('#sres [data-id]').last.click()
    page.wait_for_selector('#viewer')
    click(page, '#vClose')
    page.wait_for_selector('#viewer', state='hidden')
    click(page, '#bSearch')
    assert page.input_value('#sq') == 'match'
    assert page.locator('#sres [data-id]').count() == 45
    again = page.locator('#sres').evaluate('el=>[el.scrollTop,el.scrollHeight,el.clientHeight]')
    assert abs(again[0] - pos) <= 1, (pos, again)


def check_restore_children(page):
    # La nota viene letta prima di uno degli allegati e dopo l’altro.
    page.evaluate('''async()=>{
        const db=await new Promise(r=>{let q=indexedDB.open('archivio');q.onsuccess=()=>r(q.result)});
        const tr=db.transaction(['items','blobs'],'readwrite'), store=tr.objectStore('items');
        const now=Date.now();
        store.put({id:'m',kind:'note',body:'Prova',addedAt:1,trashedAt:now});
        for(const id of ['a','z','s']){
          store.put({id,note:'m',kind:'text',name:id+'.txt',size:1,addedAt:1,trashedAt:id==='s'?now-10000:now});
          tr.objectStore('blobs').put(new Blob([id]),id)
        }
        await new Promise((ok,fail)=>{tr.oncomplete=ok;tr.onabort=fail});db.close()
    }''')
    page.reload()
    ready(page)
    click(page, '#bSet')
    click(page, '#bTrash')
    page.locator('#list [data-note="m"]').press('Space')
    click(page, '#sBack')
    page.wait_for_selector('#list [data-note="m"]', state='detached')
    trashed = {i['id'] for i in items(page) if i.get('trashedAt')}
    assert trashed == {'s'}, trashed


def check_settings(page):
    page.evaluate("localStorage.setItem('archivio.ui',JSON.stringify({home:{smart:true,order:['smart','cards']}}))")
    page.reload()
    ready(page)
    assert page.locator('#list .d-all').count() == 1
    assert not page.locator('#list .allbtn[data-f2="every"]').count()
    assert 'Schede Smart' not in page.inner_text('#list')
    click(page, '#bArc')
    assert page.locator('#bCal').is_hidden()
    click(page, '#bArc')
    assert page.locator('#bCal').is_visible()
    click(page, '#bSet')
    click(page, '#bTrash')
    assert page.locator('#bCal').is_hidden()
    # Uscendo dal cestino si torna alla pagina Archivio delle Impostazioni.
    click(page, '#bArc')
    page.locator('#pArchive.on').wait_for()
    click(page, '#pArchive .subBack')
    assert 'Rilevamento del testo' in page.inner_text('#ocrGrp')
    # Il bagliore di Telegram è lo stesso della ricerca: nessuna maschera che lo spenga in basso.
    for glow in ['#tgGrp > .air', '#search .ss > .air']:
        assert page.locator(glow).evaluate('el=>getComputedStyle(el).maskImage') == 'none', glow
        # Il bagliore prosegue oltre il suo centro: se il riquadro si accorcia non resta un taglio netto.
        for part in ['::before', '::after']:
            image = page.locator(glow).evaluate('(el,p)=>getComputedStyle(el,p).backgroundImage', part)
            assert image.startswith('radial-gradient(62% 30%') and '100%' not in image, (glow, part, image)
    click(page, '#bCustom')
    assert 'Schede Smart' not in page.locator('#cBody').text_content()
    for key in ['round', 'tiny', 'outfit']:
        assert page.locator(f'[data-k="num"] [data-v="{key}"]').count()
    touch = page.context.new_cdp_session(page)
    for sheet in ['#custom', '#settings']:
        page.wait_for_timeout(600)
        rect = page.locator(sheet+' .sh-h h2').bounding_box()
        for step in range(8):
            touch.send('Input.dispatchTouchEvent', {
                'type': 'touchMove' if step else 'touchStart',
                'touchPoints': [dict(x=180, y=rect['y']+10+step*20)]})
        touch.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        page.wait_for_selector(sheet+'.on', state='detached')
        if sheet == '#custom':
            assert page.locator('#settings.on').count() == 1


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


def check_smart(page):
    load(page, archive(10))
    page.reload()
    ready(page)
    click(page, '[data-f2="folders"]')
    assert not page.locator('#list [data-fnew]').count()
    page.wait_for_selector('#bAdd[aria-label="Nuova cartella"]')
    click(page, '#bAdd')
    assert not page.locator('#smartFields').is_visible()
    click(page, '[data-kind="smart"]')
    page.fill('#fIn', 'Automobile')
    page.fill('#smartInfo', 'Targa AB 123 CD')
    page.fill('#smartQuery', 'nota')
    page.select_option('#smartType', 'note')
    click(page, '#fOk')
    page.wait_for_selector('[data-links]')
    assert page.locator('#bAdd').get_attribute('aria-label') == 'Aggiungi'
    assert page.locator('#bAdd').get_attribute('aria-haspopup') is None
    assert page.locator('#list [data-note]').count() == 1
    assert not page.locator('#list [data-id]').count()
    click(page, '[data-links]')
    click(page, '[data-link="f"]')
    click(page, '[data-link="n"]')
    click(page, '#linkSave')
    page.wait_for_selector('#list [data-id]')
    assert not page.locator('#list [data-note]').count()
    page.reload()
    ready(page)
    click(page, '[data-f2="folders"]')
    click(page, '[data-fopen]')
    assert page.locator('#list [data-id]').count() == 1
    assert not page.locator('#list [data-note]').count()
    click(page, '#bNote')
    page.fill('#nbody', 'Assicurazione')
    click(page, '#nDone')
    page.wait_for_selector('#note', state='hidden')
    assert page.locator('#list [data-note]').count() == 1
    click(page, '#bSet')
    click(page, '#bExport')
    page.wait_for_selector('#bExport.ready', state='attached')
    with page.expect_download() as download:
        click(page, '#bExport')
    backup = download.value.path().read_bytes()
    click(page, '#setDone')
    # Import the exported archive into a separate, empty browser profile.
    fresh = page.context.browser.new_context()
    try:
        fresh.route('**/*', serve)
        other = fresh.new_page()
        other.goto(URL)
        ready(other)
        load(other, dict(name='smart.zip', mimeType='application/zip', buffer=backup))
        other.reload()
        ready(other)
        click(other, '[data-f2="folders"]')
        click(other, '[data-fopen]')
        assert 'Targa AB 123 CD' in other.locator('#list').inner_text()
        assert other.locator('#list [data-id]').count() == 1
        assert other.locator('#list [data-note]').count() == 1
        assert not other.locator('#list [data-note="n"]').count()
    finally:
        fresh.close()
    click(page, '[data-fedit]')
    click(page, '#fDel')
    click(page, '#dlgOk')
    page.wait_for_selector('#bAdd[aria-label="Nuova cartella"]')
    assert not page.locator('#list [data-fnew]').count()
    assert not page.locator('[data-fopen]').count()
    assert len(items(page)) == 3
    assert all(not i.get('folderId') and not i.get('trashedAt') for i in items(page))
    assert page.evaluate(DB, ['blobs', 'get', 'f']) == 'FRASE1'


def check_reorder(page):
    click(page, '#bSet')
    click(page, '#bCustom')
    touch = page.context.new_cdp_session(page)

    def gesture(selector, delta, cancel=False):
        h = page.locator(selector)
        h.evaluate("el=>el.scrollIntoView({block:'center'})")
        page.wait_for_timeout(500)
        rect = h.bounding_box()
        x, y = rect['x'] + rect['width']/2, rect['y'] + rect['height']/2
        for step in range(7):
            touch.send('Input.dispatchTouchEvent', {
                'type': 'touchMove' if step else 'touchStart',
                'touchPoints': [dict(x=x, y=y+delta*step/6)]})
        touch.send('Input.dispatchTouchEvent', {
            'type': 'touchCancel' if cancel else 'touchEnd', 'touchPoints': []})

    def order(group):
        return page.locator(f'[data-order="{group}"]').evaluate_all('els=>els.map(e=>e.dataset.key)')

    open_custom_panel(page, 'sections')
    # Le maniglie compaiono solo in modalità Riordina.
    assert page.locator('[data-key="loose"]').is_hidden()
    click(page, '#cOrder')
    home = order('home')
    gesture('[data-key="loose"]', -104, cancel=True)
    assert order('home') == home
    gesture('[data-key="loose"]', -104)
    # Dalla v136 Da smistare parte dal quinto posto: due righe più su è il terzo.
    moved = [k for k in home if k != 'loose']
    moved.insert(home.index('loose') - 2, 'loose')
    assert order('home') == moved
    assert not page.locator('#home-loose').is_checked()
    open_custom_panel(page, 'cards')
    gesture('[data-key="media"]', 104)
    assert order('dash') == ['file', 'note', 'media']
    page.locator('[data-key="media"]').press('ArrowUp')
    assert order('dash') == ['file', 'media', 'note']
    page.reload()
    ready(page)
    click(page, '#bSet')
    click(page, '#bCustom')
    assert order('home') == moved
    assert order('dash') == ['file', 'media', 'note']


def check_collection(page):
    def customize(*selectors):
        click(page, '#bSet')
        click(page, '#bCustom')
        open_custom_panel(page, 'sections')
        for selector in selectors:
            click(page, selector)
        click(page, '#cBack')
        click(page, '#setDone')

    loose = '#list [data-f2="loose"]'
    assert not page.locator(loose).count()
    customize('#home-loose', '#home-resume', '#home-quick', '#home-soon')
    click(page, '#bSet')
    click(page, '#bCustom')
    open_custom_panel(page, 'sections')
    click(page, '#cOrder')
    for _ in range(3):
        page.locator('[data-key="loose"]').press('ArrowUp')
    page.reload()
    ready(page)
    assert page.locator('#list > *').first.get_attribute('data-f2') == 'loose'
    assert page.locator(loose).inner_text().startswith('Da smistare')
    click(page, loose)
    # Da smistare non ripete i pulsanti della barra: la matita crea la nota, il + importa.
    assert not page.locator('[data-capture]').count()
    click(page, '#bNote')
    page.fill('#nbody', 'Visita https://example.org')
    click(page, '#nDone')
    page.wait_for_selector('#note', state='hidden')
    page.set_input_files('#fin', dict(name='prova.txt', mimeType='text/plain', buffer=b'abc'))
    page.wait_for_selector('#list [data-id]', state='attached')
    assert len(items(page)) == 2 and not any(i.get('folderId') or i.get('inbox') for i in items(page))
    click(page, '#list [data-note]')
    assert page.locator('#nview a').get_attribute('href') == 'https://example.org'
    click(page, '#nClose')
    page.wait_for_selector('#note', state='hidden')
    click(page, '#bHome')
    page.wait_for_selector('.favs [data-note]', state='attached')
    customize('#home-loose', '#home-resume')
    page.reload()
    ready(page)
    assert not page.locator(loose).count()
    assert page.evaluate("localStorage.getItem('archivio.resume')") is None
    assert len(items(page)) == 2
    # Le preferenze salvate con Raccolta passano a Da smistare, nella stessa posizione.
    page.evaluate("""()=>{const u=JSON.parse(localStorage.getItem('archivio.ui'));
      u.home.inbox=true;u.home.loose=false;u.home.order=['due','inbox','cards',...u.home.order.filter(k=>!['due','cards','loose'].includes(k)),'loose'];
      localStorage.setItem('archivio.ui',JSON.stringify(u))}""")
    page.reload()
    ready(page)
    assert page.locator('#list > *').first.get_attribute('data-f2') == 'loose'  # Promemoria è vuoto
    click(page, '#bSet')
    click(page, '#bCustom')
    open_custom_panel(page, 'sections')
    assert page.locator('#home-loose').is_checked() and not page.locator('#home-inbox').count()
    click(page, '#cBack')
    click(page, '#setDone')
    click(page, loose)
    assert page.locator('#list [data-note]').count() == 1
    assert page.locator('#list [data-id]').count() == 1

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        for check in [check_restore_children, check_settings, check_reorder, check_smart, check_collection, check_backup, check_notes, check_search, check_reminder]:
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
