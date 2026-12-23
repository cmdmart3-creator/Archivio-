"""Smistamento dopo un caricamento, + tenuto premuto, avviso backup, numero grande delle sezioni, Home della v180."""
import json
import os

from playwright.sync_api import sync_playwright
from regression import URL, click, items, ready, serve

DAY = 864e5
SEED = '''async age=>{const r=indexedDB.open('archivio');const db=await new Promise(a=>r.onsuccess=()=>a(r.result));
  const tx=db.transaction(['items','blobs'],'readwrite');
  for(let i=0;i<40;i++){tx.objectStore('items').put({id:'x'+i,kind:'text',name:'Vecchio '+i+'.txt',size:900,addedAt:Date.now()-age*864e5-i*1e6,text:'a'});tx.objectStore('blobs').put(new Blob(['a'.repeat(900)]),'x'+i)}
  await new Promise(a=>tx.oncomplete=a);db.close()}'''


def add(page, *names):
    page.set_input_files('#fin', [dict(name=n, mimeType='text/plain', buffer=n.encode()) for n in names])
    page.wait_for_function("n=>document.querySelector('#tm').textContent.startsWith(n>1?n+' file aggiunti':'Aggiunto')", arg=len(names))
    page.wait_for_function("!document.querySelector('#toast').classList.contains('prog')")


def folders(page):
    names = {f['id']: f['name'] for f in json.loads(page.evaluate("localStorage.getItem('archivio.folders')"))}
    return {i['name']: names.get(i.get('folderId')) for i in items(page)}


def hold(page, ms=550):
    b = page.locator('#bAdd').bounding_box()
    page.mouse.move(b['x'] + b['width'] / 2, b['y'] + b['height'] / 2)
    page.mouse.down()
    page.wait_for_timeout(ms)
    page.mouse.up()


def check_sort(page):
    page.evaluate("""()=>localStorage.setItem('archivio.folders',JSON.stringify([{id:'a',name:'Casa',c:'sky',at:1},{id:'b',name:'Lavoro',c:'coral',at:2},{id:'s',name:'Regole',c:'teal',at:3,smart:{query:'zzz'}}]))""")
    page.reload()
    ready(page)
    # Tre file: due in una cartella, il resto in una creata sul momento.
    add(page, 'uno.txt', 'due.txt', 'tre.txt')
    page.click('#tu')
    assert page.locator('#sortDlg').is_visible() and page.locator('#sortFiles button').count() == 3
    assert page.locator('#sortFolders button span').all_inner_texts() == ['Lavoro', 'Casa', 'Nuova cartella…']
    page.click('#sortFiles [aria-label="uno.txt"]')
    page.click('#sortFiles [aria-label="due.txt"]')
    assert page.inner_text('#sortHint').startswith('2 di 3 scelti')
    page.click('#sortFolders [data-into="a"]')
    page.wait_for_function("document.querySelectorAll('#sortFiles button').length===1")
    assert page.locator('#sortFolders button span').first.inner_text() == 'Casa'      # l'ultima usata sale in cima
    page.click('#sortFolders .add')
    page.fill('#fIn', 'Nuova')
    page.click('#fOk')
    page.wait_for_selector('#sortDlg', state='hidden')
    got = folders(page)
    assert (got['uno.txt'], got['due.txt'], got['tre.txt']) == ('Casa', 'Casa', 'Nuova'), got
    assert page.inner_text('#tm') == '3 file in 2 cartelle'
    # Tutti insieme, poi Mostra apre la cartella e li evidenzia.
    add(page, 'quattro.txt', 'cinque.txt')
    page.click('#tu')
    page.click('#sortFolders [data-into="b"]')
    page.wait_for_selector('#sortDlg', state='hidden')
    assert page.inner_text('#tm') == '2 file in «Lavoro»'
    page.click('#tu')
    assert page.inner_text('.ttl2') == 'Lavoro' and page.locator('#list .fresh').count() == 2
    # Dentro una cartella i file sono già al loro posto: resta solo Mostra.
    add(page, 'sei.txt')
    assert page.inner_text('#tu') == 'Mostra' and folders(page)['sei.txt'] == 'Lavoro'
    # Annullare la cartella nuova riporta allo smistamento; Fine lascia i file dove sono.
    click(page, '#bHome')
    add(page, 'sette.txt')
    page.click('#tu')
    page.click('#sortFolders .add')
    page.click('#fNo')
    page.wait_for_selector('#sortDlg', state='visible')
    page.click('#sortDone')
    assert folders(page)['sette.txt'] is None
    # Toccare il testo mostra i file, come prima.
    add(page, 'otto.txt')
    page.click('#tm')
    assert page.inner_text('.ttl2') == 'File' and page.locator('#list .fresh').count() == 1
    click(page, '#bHome')


def check_hold(page):
    page.evaluate("()=>{window.picks=0;document.querySelector('#fin').click=()=>{picks++}}")
    page.wait_for_timeout(300)
    # Il colore cresce dal centro mentre si tiene premuto; lasciando prima rientra e il menu non si apre.
    fill = "new DOMMatrix(getComputedStyle(document.querySelector('#bAdd'),'::before').transform).a"
    b = page.locator('#bAdd').bounding_box()
    page.mouse.move(b['x'] + 20, b['y'] + 20)
    page.mouse.down()
    page.wait_for_function('0<' + fill + '&&' + fill + '<1')
    page.mouse.move(b['x'] - 60, b['y'] + 20)
    page.wait_for_function(fill + '===0')
    page.mouse.up()
    assert page.locator('#addMenu').is_hidden() and page.evaluate('picks') == 0
    # Tenendo premuto si apre il menu e il selettore dei file non parte.
    hold(page)
    assert page.locator('#addMenu').is_visible() and page.evaluate('picks') == 0 and page.evaluate(fill) == 1
    assert page.locator('#addMenu button').all_inner_texts() == ['Nuova nota', 'Nuova cartella']
    page.click('#bAdd')
    page.wait_for_selector('#addMenu', state='hidden')
    assert page.evaluate('picks') == 0
    page.click('#bAdd')
    assert page.evaluate('picks') == 1 and page.locator('#addMenu').is_hidden()
    hold(page)
    page.click('#addFolder')
    page.fill('#fIn', 'Viaggi')
    page.click('#fOk')
    page.wait_for_function("document.querySelector('.ttl2').textContent==='Viaggi'")
    hold(page)
    page.click('#addNote')
    page.wait_for_selector('#nbody', state='visible')
    page.keyboard.press('Escape')
    page.wait_for_selector('#note', state='hidden')
    click(page, '#bHome')


def check_banner(page):
    def start(**store):
        page.evaluate("""s=>{for(const k of ['lastBackup','bkHide','tg','tgFail'])localStorage.removeItem('archivio.'+k);
          for(const [k,v] of Object.entries(s))localStorage.setItem('archivio.'+k,v)}""", store)
        page.reload()
        ready(page)
        page.wait_for_timeout(150)
        return page.locator('.bkbar').inner_text().split('\n')[0] if page.locator('.bkbar').count() else ''
    now = page.evaluate('Date.now()')
    tg = json.dumps(dict(token='1:' + 'a' * 35, chat=1, name='x', bot='b', key='k'))
    due = "document.querySelector('#bSet').classList.contains('todo')"
    assert start(lastBackup=now - 2 * DAY) == '' and not page.evaluate(due)
    assert start(lastBackup=now - 9 * DAY) == 'Ultimo backup 9 giorni fa' and page.evaluate(due)
    # Con la × sparisce e torna dopo tre giorni; il puntino resta.
    page.click('.bkx')
    assert page.locator('.bkbar').count() == 0 and page.evaluate(due)
    assert start(lastBackup=now - 9 * DAY, bkHide=now - 2 * DAY) == ''
    assert start(lastBackup=now - 9 * DAY, bkHide=now - 4 * DAY) != ''
    # Chi non ha mai fatto copie: l'archivio ha elementi vecchi di dieci giorni.
    assert start() == 'Nessun backup'
    # Con Telegram che funziona non si vede niente, anche se l'ultima copia è vecchia; se gli invii falliscono sì.
    assert start(lastBackup=now - 9 * DAY, tg=tg) == '' and page.evaluate("!!localStorage.getItem('archivio.tg')") and not page.evaluate(due)
    assert start(lastBackup=now - 1 * DAY, tg=tg, tgFail=now) == ''
    assert start(lastBackup=now - 3 * DAY, tg=tg, tgFail=now) == 'Telegram non riceve copie da 3 giorni' and page.evaluate(due)
    # Un invio riuscito toglie l'avviso; quando non c'è niente di nuovo la data si aggiorna lo stesso.
    page.evaluate("""()=>{const s=(k,v)=>localStorage.setItem('archivio.'+k,v);
      s('tg',JSON.stringify({chat:0,token:'dummy',bot:'simulato',salt:btoa('0'.repeat(16))}));s('tgKey',btoa('0'.repeat(32)));s('tgXhr','0');s('tgSent','{}')}""")
    fresh = "Date.now()-localStorage.getItem('archivio.lastBackup')<60000&&!localStorage.getItem('archivio.tgFail')"
    for _ in range(2):
        page.evaluate("()=>{localStorage.setItem('archivio.lastBackup',Date.now()-5*864e5);localStorage.setItem('archivio.tgFail','1');render()}")
        assert page.locator('.bkgo').inner_text() == 'Riprova'
        page.click('.bkgo')
        page.wait_for_function(fresh, timeout=20000)
        page.wait_for_selector('.bkbar', state='detached')
    for k in ('tg', 'tgKey', 'tgSent'):
        page.evaluate("k=>localStorage.removeItem('archivio.'+k)", k)
    assert start(lastBackup=now) == ''


def check_number(page):
    click(page, '#list .d-file')
    n = page.locator('#secNum')
    page.wait_for_timeout(400)
    a = n.bounding_box()
    head = page.locator('.top').bounding_box()
    assert n.inner_text() == page.locator('.secn').get_attribute('data-n') and a['y'] >= head['y'] + head['height'] - 1
    assert page.locator('.ttl2').inner_text() == 'File'
    page.evaluate('scrollTo(0,400)')
    page.wait_for_timeout(200)
    b = n.bounding_box()
    assert b['height'] < a['height'] * .7 and b['x'] > a['x'] + 40 and b['y'] + b['height'] <= head['y'] + head['height'], (a, b)
    page.evaluate('scrollTo(0,0)')
    page.wait_for_timeout(200)
    assert abs(n.bounding_box()['y'] - a['y']) < 1
    click(page, '#bHome')
    assert n.is_hidden()


def check_task(page):
    # Le righe vuote in cima non spostano la spunta sulla voce sbagliata.
    page.evaluate("""async()=>{const r=indexedDB.open('archivio');const db=await new Promise(a=>r.onsuccess=()=>a(r.result));const tx=db.transaction('items','readwrite');
      tx.objectStore('items').put({id:'spesa',kind:'note',body:'\\n\\nSpesa\\n- [ ] Pane\\n- [ ] Latte',addedAt:Date.now(),updatedAt:Date.now()});await new Promise(a=>tx.oncomplete=a);db.close()}""")
    page.reload()
    ready(page)
    click(page, '#list .row[data-note="spesa"]')
    assert page.inner_text('#nview .nt') == 'Spesa'
    page.locator('#nview [data-task]').nth(1).check()
    page.wait_for_timeout(300)
    assert next(i for i in items(page) if i['id'] == 'spesa')['body'].endswith('- [ ] Pane\n- [x] Latte')
    page.keyboard.press('Escape')


def check_home(page):
    def home(ui):
        page.evaluate("u=>u?localStorage.setItem('archivio.ui',u):localStorage.removeItem('archivio.ui')", json.dumps(ui) if ui else None)
        page.reload()
        ready(page)
        return page.evaluate("()=>{const h=uiLoad().home;return [h.resume,h.photos]}")
    old = dict(cards=True, favorites=True, photos=True, recent=True, loose=False, resume=False)
    assert home(None) == [True, False] and home(dict(home=old)) == [True, False]
    # Chi aveva scelto altro, o sceglie dopo, resta com'è.
    assert home(dict(home={**old, 'loose': True})) == [False, True]
    assert home(dict(homev=180, home=old)) == [False, True]
    home(None)


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        page = browser.new_page(viewport={'width': 390, 'height': 844}, has_touch=True)
        page.route('**/*', serve)
        page.set_default_timeout(8000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(URL)
        ready(page)
        page.evaluate(SEED, 10)
        for check in (check_sort, check_hold, check_banner, check_number, check_task, check_home):
            check(page)
            print(check.__name__, 'OK')
        assert not errors, errors
        browser.close()
