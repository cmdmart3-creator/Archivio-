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
    # Dalla Home il visore scorre tutte le foto, non solo le anteprime di Media recenti.
    photos = [page.evaluate('''n=>{const c=document.createElement('canvas');c.width=c.height=8;
        const x=c.getContext('2d');x.fillStyle=`hsl(${n*25} 70% 50%)`;x.fillRect(0,0,8,8);
        return c.toDataURL('image/png').split(',')[1]}''', n) for n in range(14)]
    page.evaluate("uiSet('home.photos',true)")
    page.set_input_files('#fin', [dict(name=f'foto{n}.png', mimeType='image/png', buffer=base64.b64decode(d))
                                  for n, d in enumerate(photos)])
    page.wait_for_function("!document.querySelector('#toast').classList.contains('prog')", timeout=30000)
    page.wait_for_selector('#list .tile[data-id]')
    assert page.locator('#list .pstrip .tile').count() == 12
    page.locator('#list .tile[data-id]').first.click()
    page.wait_for_selector('#vInfo:has-text("1 di 14")')
    page.keyboard.press('Escape')
    page.wait_for_selector('#viewer', state='hidden')


def check_interrupted(page):
    # Gesti interrotti, frecce dentro una finestra, letture non riuscite e testo ingrandito.
    page.reload()
    ready(page)
    page.locator('#list [data-f2="file"]').first.click()
    page.set_input_files('#fin', [text('uno.txt', 600)] + [
        dict(name=n + '.bin', mimeType='application/x-prova', buffer=n.encode()) for n in ('due', 'tre')])
    page.wait_for_function("!document.querySelector('#toast').classList.contains('prog')")
    db = {i['name']: i['id'] for i in items(page)}
    body = "document.querySelector('#vBody')"

    def open_file(name):
        page.locator(f'#list [data-id="{db[name]}"]').first.click()
        page.wait_for_selector('#viewer')
        page.evaluate("""()=>{const t=document.querySelector('#vBody').firstElementChild;
            window.touch=(type,...pts)=>{const touches=pts.map(([x,y],n)=>new Touch({identifier:n,target:t,clientX:x,clientY:y}));
                t.dispatchEvent(new TouchEvent(type,{bubbles:true,cancelable:true,touches,changedTouches:touches}))};
            window.tap=(type,x,y)=>t.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:1,isPrimary:true,clientX:x,clientY:y}))}""")

    def close():
        page.click('#vClose')
        page.wait_for_selector('#viewer', state='hidden')

    def centered():
        page.wait_for_timeout(500)
        assert page.locator('#viewer').is_visible()
        assert page.evaluate(body + ".style.transform") == 'translate3d(0px, 0px, 0px)'

    drag = "touch('touchstart',[200,100]);touch('touchmove',[200,150]);touch('touchmove',[200,280]);"
    open_file('due.bin')
    page.evaluate(drag + "touch('touchcancel')")
    centered()
    page.evaluate(drag + "touch('touchstart',[200,280],[90,300]);touch('touchend',[200,280]);touch('touchend')")
    centered()
    page.evaluate("tap('pointerdown',200,100);tap('pointermove',120,100);"
                  "window.dispatchEvent(new Event('resize'));tap('pointerup',120,100)")
    centered()

    # Le frecce non cambiano il file sotto una finestra aperta.
    page.click('#vMore')
    page.click('#vFold')
    page.wait_for_selector('#fdlg')
    for key in ('ArrowLeft', 'ArrowRight'):
        page.locator('#fNo').press(key)
        page.wait_for_timeout(500)
        assert page.inner_text('#vTitle') == 'due.bin'
    page.click('#fNo')
    page.wait_for_selector('#fdlg', state='hidden')
    close()

    # Un errore di lettura passeggero non resta memorizzato.
    page.evaluate("""()=>{const get=IDBObjectStore.prototype.get;
        IDBObjectStore.prototype.get=function(){
            if(window.unreadable&&this.name==='blobs')throw new DOMException('prova','UnknownError');
            return get.apply(this,arguments)}}""")
    open_file('due.bin')
    page.evaluate('window.unreadable=true')
    page.keyboard.press('ArrowRight')
    page.wait_for_function("document.querySelector('#tm').textContent==='Impossibile leggere il file'")
    page.evaluate('window.unreadable=false')
    page.wait_for_timeout(400)
    page.keyboard.press('ArrowRight')
    page.wait_for_function("document.querySelector('#vTitle').textContent==='tre.bin'")
    close()

    # Chiudendo un testo ingrandito la posizione di lettura resta.
    open_file('uno.txt')
    page.evaluate(body + '.scrollTop=4000')
    page.evaluate("for(let n=0;n<2;n++){tap('pointerdown',200,300);tap('pointerup',200,300)}")
    page.wait_for_selector('#vBody.zm')
    page.wait_for_timeout(450)
    close()
    open_file('uno.txt')
    page.wait_for_function(body + '.scrollTop>3900')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        page = browser.new_page(locale='it-IT', viewport={'width': 390, 'height': 700}, has_touch=True)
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
        check_interrupted(page)
        assert not errors, errors
        print('check_viewer, check_home_photos, check_interrupted OK')
        browser.close()
