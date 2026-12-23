"""Note di file e cartelle: visore, elenco, ricerca, cestino, conflitti, backup e barra della Home."""
import io
import os
import wave

from regression import URL, click, items, load, ready, serve, sync_playwright

PIXEL = ("""async n=>{const c=document.createElement('canvas');c.width=600;c.height=800;
  const x=c.getContext('2d');x.fillStyle='#486';x.fillRect(0,0,600,800);x.fillStyle='#fff';x.fillText(n,20,40);
  const b=await new Promise(r=>c.toBlob(r,'image/jpeg'));return [...new Uint8Array(await b.arrayBuffer())]}""")


def one(page, name):
    return next(i for i in items(page) if i.get('name') == name)


def until(page, test):
    for _ in range(60):
        if test():
            return
        page.wait_for_timeout(100)
    raise AssertionError('condizione non raggiunta')


def folders(page):
    return {f['id']: f for f in page.evaluate("JSON.parse(localStorage.getItem('archivio.folders'))")}


def add(page, *files):
    page.set_input_files('#fin', list(files))
    page.wait_for_function("!document.querySelector('#toast').classList.contains('prog')")
    for f in files:
        until(page, lambda f=f: any(i.get('name') == f['name'] for i in items(page)))


def write(page, text):
    page.wait_for_selector('#memoDlg[open]')
    page.fill('#memoText', text)
    page.click('#memoDone')
    page.wait_for_selector('#memoDlg', state='hidden')


def openfile(page, name):
    if not page.evaluate("document.body.classList.contains('intrash')"):
        page.evaluate("goView('every')")
    click(page, f'#list [data-id="{one(page, name)["id"]}"]')
    page.wait_for_selector('#viewer', state='visible')
    page.wait_for_timeout(450)


def box(page, sel):
    return page.locator(sel).bounding_box()


def check_file_memo(page):
    # La Home ha solo Cerca e +; una nota autonoma nasce in Note con il +.
    assert page.locator('#mainbar button:visible').evaluate_all('l=>l.map(b=>b.id)') == ['bSearch', 'bAdd']
    page.evaluate("goView('note')")
    page.click('#bAdd')
    page.wait_for_selector('#nbody')
    page.fill('#nbody', 'Appunto a parte')
    page.click('#nDone')
    page.wait_for_selector('#note', state='hidden')
    page.evaluate("goView('all')")

    photo = bytes(page.evaluate(PIXEL, 'caldaia'))
    add(page, dict(name='caldaia.jpg', mimeType='image/jpeg', buffer=photo),
        dict(name='conti.txt', mimeType='text/plain', buffer=('Totale 479\n' * 900).encode()),
        dict(name='strano.xyz', mimeType='application/octet-stream', buffer=b'abc'))

    openfile(page, 'caldaia.jpg')
    assert page.locator('#vMemo').is_hidden()
    assert page.locator('.vbot button:visible').evaluate_all('l=>l.map(b=>b.id)') == ['vNote', 'vFav', 'vShare', 'vMore']
    page.click('#vNote')
    assert page.locator('#memoExtract').is_hidden() and page.locator('#memoDel').is_hidden()
    text = "Revisione fatta da Rossi, 90 €.\nPerché <b>no</b>: l'ha detto lui. " + 'Dettagli lunghi. ' * 30
    write(page, text)
    assert one(page, 'caldaia.jpg')['memo'] == text.strip()
    # Testo e pulsanti nella stessa capsula, dentro lo schermo e senza coprire la foto.
    bar, memo, pen, pic = (box(page, s) for s in ('.vbot', '#vMemo', '#vNote', '#vBody img'))
    assert memo['y'] >= bar['y'] and memo['y'] + memo['height'] <= pen['y'] + 1, (bar, memo, pen)
    assert bar['x'] >= 13 and bar['x'] + bar['width'] <= 375 - 13 and bar['height'] < 300
    assert pic['y'] + pic['height'] <= bar['y'] + 1, (pic, bar)
    assert not page.locator('#vMemo b').count()
    # Il tocco sul testo la riapre; Esc salva e lascia aperto il visore.
    page.click('#vMemo')
    page.fill('#memoText', 'Tecnico: Rossi')
    page.keyboard.press('Escape')
    page.wait_for_selector('#memoDlg', state='hidden')
    assert page.locator('#viewer').is_visible() and page.inner_text('#vMemo') == 'Tecnico: Rossi'
    # Elimina, poi Annulla.
    page.click('#vNote')
    page.click('#memoDel')
    page.wait_for_selector('#vMemo', state='hidden')
    assert 'memo' not in one(page, 'caldaia.jpg')
    page.click('#tu')
    page.wait_for_selector('#vMemo')
    assert one(page, 'caldaia.jpg')['memo'] == 'Tecnico: Rossi'
    # Una modifica arrivata da un'altra scheda non viene sovrascritta.
    page.click('#vNote')
    page.evaluate("""async id=>{const d=await openDB(),t=d.transaction('items','readwrite'),s=t.objectStore('items'),q=s.get(id);
      q.onsuccess=()=>s.put({...q.result,memo:'Altra scheda',modAt:q.result.modAt+1});
      await new Promise(r=>t.oncomplete=r);d.close()}""", one(page, 'caldaia.jpg')['id'])
    page.fill('#memoText', 'La mia')
    page.click('#memoDone')
    page.wait_for_selector('#memoDrop')
    assert one(page, 'caldaia.jpg')['memo'] == 'Altra scheda' and page.input_value('#memoText') == 'La mia'
    page.click('#memoDrop')
    page.reload()
    ready(page)

    # Il testo si nasconde con le barre mentre si legge e l'ultima riga resta raggiungibile.
    until(page, lambda: one(page, 'conti.txt').get('text'))
    openfile(page, 'conti.txt')
    page.click('#vNote')
    page.click('#memoExtract')
    assert 'primi 4000' in page.inner_text('#memoStatus')
    assert len(page.input_value('#memoText')) <= 4000
    write(page, 'Garanzia fino al 2028')
    page.evaluate("document.querySelector('#vBody').scrollTop=1e6")
    page.wait_for_timeout(200)
    assert page.evaluate("document.querySelector('#vBody pre').getBoundingClientRect().bottom<=document.querySelector('.vbot').getBoundingClientRect().top+1")
    page.keyboard.press('Escape')
    page.wait_for_selector('#viewer', state='hidden')
    openfile(page, 'strano.xyz')
    page.click('#vNote')
    write(page, 'Formato ignoto')
    page.keyboard.press('Escape')
    page.wait_for_selector('#viewer', state='hidden')

    # Elenco: riga in più per i file, segno sulle foto; le note autonome restano una sola.
    page.evaluate("goView('every')")
    assert sorted(page.locator('#list .rmemo').all_inner_texts()) == ['Formato ignoto', 'Garanzia fino al 2028']
    assert page.locator('#list .tile .tmemo').count() == 1
    high, low = page.evaluate("""()=>{const v=k=>parseFloat(getComputedStyle(document.documentElement).getPropertyValue(k));
      return [v('--rowmh'),v('--rowh')]}""")
    assert high > low > 50
    page.evaluate("goView('note')")
    assert page.locator('#list [data-note], #list [data-id]').count() == 1

    # Ricerca nella nota, con la parola evidenziata.
    page.click('#bSearch')
    page.fill('#sq', 'altra')
    assert page.inner_text('#sres mark') == 'Altra'
    page.fill('#sq', 'garanzia')
    assert page.locator('#sres [data-id]').count() == 1 and page.inner_text('#sres mark') == 'Garanzia'
    page.click('#sx')
    page.wait_for_selector('#search', state='hidden')

    # Cestino: si legge, non si modifica; ripristinando resta.
    openfile(page, 'conti.txt')
    page.click('#vMore')
    page.click('#vDel')
    page.wait_for_selector('#viewer', state='hidden')
    until(page, lambda: one(page, 'conti.txt').get('trashedAt'))
    page.evaluate("openTrash('set')")
    openfile(page, 'conti.txt')
    assert page.inner_text('#vMemo') == 'Garanzia fino al 2028' and page.locator('#vNote').is_hidden()
    page.click('#vMemo')
    assert not page.locator('#memoDlg').is_visible()
    page.click('#vBack')
    until(page, lambda: not one(page, 'conti.txt').get('trashedAt'))
    assert one(page, 'conti.txt')['memo'] == 'Garanzia fino al 2028'


def check_folder_memo(page):
    # I «Dettagli» di una vecchia scheda Smart diventano la sua nota.
    page.evaluate("""()=>localStorage.setItem('archivio.folders',JSON.stringify([
      {id:'casa',name:'Casa',c:'orange',at:1,modAt:1},
      {id:'auto',name:'Auto',c:'sky',at:1,modAt:1,smart:{info:'Targa AB 123 CD',query:'polizza'}}]))""")
    page.reload()
    ready(page)
    page.evaluate("goView('f:casa')")
    page.click('.fmemo')
    assert page.locator('#memoExtract').is_hidden()
    write(page, 'Contatore in cantina\nManca il certificato')
    assert page.inner_text('.fmemo span') == 'Contatore in cantina\nManca il certificato'
    page.click('[data-fedit]')
    page.fill('#fIn', 'Casa mia')
    page.click('#fOk')
    page.wait_for_function("document.querySelector('.ttl2').textContent==='Casa mia'")
    page.reload()
    ready(page)
    page.click('#bSearch')
    page.fill('#sq', 'cantina')
    assert page.inner_text('#sres .slabel') == '1 risultato'
    page.click('#sres [data-fopen=casa]')
    page.wait_for_selector('#search', state='hidden')
    assert 'certificato' in page.inner_text('.fmemo')

    page.evaluate("goView('f:auto')")
    assert page.inner_text('.fmemo span') == 'Targa AB 123 CD'
    page.click('[data-fedit]')
    page.click('#fOk')
    page.wait_for_selector('#fdlg', state='hidden')
    page.click('.fmemo')
    write(page, 'Targa ZZ')
    saved = folders(page)
    assert saved['auto']['memo'] == 'Targa ZZ' and saved['auto']['smart']['info'] == ''
    assert saved['auto']['smart']['query'] == 'polizza'
    page.click('.fmemo')
    page.click('#memoDel')
    page.wait_for_selector('.fmemo:not(.has)')
    page.click('#tu')
    page.wait_for_selector('.fmemo.has')

    # Eliminare la cartella e annullare conserva la nota.
    page.evaluate("goView('f:casa')")
    page.click('[data-fedit]')
    page.click('#fDel')
    page.click('#dlgOk')
    until(page, lambda: folders(page)['casa'].get('del'))
    page.click('#tu')
    until(page, lambda: 'cantina' in folders(page)['casa'].get('memo', ''))


def check_media_memo(page):
    data = io.BytesIO()
    with wave.open(data, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(8000)
        w.writeframes(b'\0\0' * 8000)
    add(page, dict(name='voce.wav', mimeType='audio/wav', buffer=data.getvalue()))
    openfile(page, 'voce.wav')
    # Con il lettore restano in alto matita, «…» e X, senza sovrapporsi.
    pen, more, close = (box(page, s) for s in ('#vNote', '#vMore', '#vClose'))
    assert pen['y'] < 60 and pen['x'] + pen['width'] <= more['x'] + 1 and more['x'] + more['width'] <= close['x'] + 1
    title = box(page, '.vtw')
    assert page.locator('#vInfo').is_visible() and title['x'] < pen['x']
    page.click('#vNote')
    write(page, 'Riunione con Bianchi ' * 20)
    memo, controls = box(page, '#vMemo'), box(page, '.mp-audio')
    assert memo['y'] + memo['height'] <= 667 and controls['y'] + controls['height'] <= memo['y'], (memo, controls)
    page.set_viewport_size({'width': 740, 'height': 375})
    page.wait_for_timeout(300)
    memo, controls = box(page, '#vMemo'), box(page, '.mp-audio')
    assert memo['y'] + memo['height'] <= 375 and controls['y'] + controls['height'] <= memo['y'] + 1, (memo, controls)
    page.set_viewport_size({'width': 375, 'height': 667})
    page.keyboard.press('Escape')
    page.wait_for_selector('#viewer', state='hidden')
    # Un file senza lettore riporta la nota nella capsula.
    add(page, dict(name='a.txt', mimeType='text/plain', buffer=b'abc'))
    openfile(page, 'a.txt')
    assert page.evaluate("document.querySelector('#vMemo').parentNode.classList.contains('vbot')")
    assert page.locator('#vMemo').is_hidden()


def check_backup_memo(page):
    add(page, dict(name='polizza.txt', mimeType='text/plain', buffer=b'abc'))
    openfile(page, 'polizza.txt')
    page.click('#vNote')
    write(page, 'Scade a marzo')
    page.keyboard.press('Escape')
    page.wait_for_selector('#viewer', state='hidden')
    page.evaluate("""()=>localStorage.setItem('archivio.folders',JSON.stringify([
      {id:'casa',name:'Casa',c:'teal',at:1,modAt:1,memo:'Chiavi dal portiere'}]))""")
    page.reload()
    ready(page)
    before = one(page, 'polizza.txt')
    click(page, '#bSet')
    click(page, '#bExport')
    page.wait_for_selector('#bExport.ready', state='attached')
    with page.expect_download() as downloaded:
        click(page, '#bExport')
    payload = downloaded.value.path().read_bytes()
    # Su un dispositivo vuoto tornano la nota del file e quella della cartella.
    other = page.context.browser.new_context()
    fresh = other.new_page()
    fresh.route('**/*', serve)
    fresh.goto(URL)
    ready(fresh)
    load(fresh, dict(name='copia.zip', mimeType='application/zip', buffer=payload))
    assert one(fresh, 'polizza.txt') == before and before['memo'] == 'Scade a marzo'
    assert folders(fresh)['casa']['memo'] == 'Chiavi dal portiere'
    other.close()


CHECKS = [check_file_memo, check_folder_memo, check_media_memo, check_backup_memo]

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        for check in CHECKS:
            context = browser.new_context(viewport={'width': 375, 'height': 667}, has_touch=True)
            errors = []
            context.on('page', lambda p: p.on('pageerror', lambda e: errors.append(str(e))))
            context.route('**/*', serve)
            tab = context.new_page()
            tab.set_default_timeout(8000)
            tab.goto(URL)
            ready(tab)
            check(tab)
            assert not errors, errors
            context.close()
            print(check.__name__, 'OK')
        browser.close()
