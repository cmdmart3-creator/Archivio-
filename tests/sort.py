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


def check_add(page):
    """Il + aggiunge soltanto; la cartella si crea dall'icona nella testata, che c'è solo dove si vedono le cartelle."""
    page.evaluate("()=>{window.picks=0;document.querySelector('#fin').click=()=>{picks++}}")
    icon = page.locator('#bFolder')
    # Tenere premuto il + non apre più nulla: alzando il dito vale come un tocco.
    hold(page)
    assert page.evaluate('picks') == 1 and page.locator('.dockmenu:visible').count() == 0
    gear, new = page.locator('#bSet').bounding_box(), icon.bounding_box()
    assert new['x'] + new['width'] < gear['x'] and new['y'] == gear['y']
    # Dalla Home si apre la cartella appena creata, e lì l'icona non serve.
    icon.click()
    page.fill('#fIn', '  ')
    page.click('#fOk')
    assert page.locator('#fdlg').is_visible()      # senza un nome non si crea
    page.fill('#fIn', 'Viaggi')
    page.click('#fOk')
    page.wait_for_function("document.querySelector('.ttl2').textContent==='Viaggi'")
    page.wait_for_selector('#fdlg', state='hidden')   # la chiusura dura un quinto di secondo
    assert icon.is_hidden() and page.locator('#bSet').is_hidden()
    click(page, '#bHome')
    click(page, '[data-f2="folders"]')
    page.wait_for_function("document.querySelector('.ttl2').textContent==='Cartelle'")
    # In Cartelle l'icona prende il posto dell'ingranaggio, si resta nell'elenco e il + aggiunge file.
    assert abs(icon.bounding_box()['x'] - gear['x']) < 1 and page.locator('#bSet').is_hidden()
    page.click('#bAdd')
    assert page.evaluate('picks') == 2 and page.locator('#fdlg').is_hidden()
    icon.click()
    page.fill('#fIn', 'Ricette')
    page.fill('#fAny', '#c08a3a')
    assert page.locator('#fSws .any.on').count() == 1 and page.locator('#fSws [aria-pressed="true"]').count() == 0
    page.keyboard.press('Enter') if page.evaluate("document.activeElement.id") == 'fIn' else page.click('#fOk')
    page.wait_for_selector('#fdlg', state='hidden')
    assert page.inner_text('.ttl2') == 'Cartelle' and 'Ricette' in page.locator('#list .foln').all_inner_texts()
    # Il colore qualsiasi resta anche riaprendo l'app, e nella modifica è quello scelto.
    page.reload()
    ready(page)
    click(page, '[data-f2="folders"]')
    card = page.locator('#list .folcard', has_text='Ricette')
    assert '#c08a3a' in card.get_attribute('style')
    card.click()
    click(page, '[data-fedit]')
    assert page.input_value('#fAny') == '#c08a3a' and page.locator('#fSws .any.on').count() == 1
    page.click('#fSws [data-v="mint"]')
    page.click('#fOk')
    page.wait_for_selector('#fdlg', state='hidden')
    assert page.evaluate("JSON.parse(localStorage['archivio.folders']).find(f=>f.name==='Ricette').c") == 'mint'
    for where in ('media', 'file', 'fav'):
        page.evaluate("v=>goView(v)", where)
        assert icon.is_hidden(), where
    page.evaluate("goView('all')")
    page.locator('#list .row[data-id]').first.press('Space')
    page.wait_for_selector('#selbar', state='visible')
    assert icon.is_hidden()
    page.click('#sCancel')
    icon.wait_for(state='visible')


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
        page = browser.new_page(locale='it-IT', viewport={'width': 390, 'height': 844}, has_touch=True)
        page.route('**/*', serve)
        page.set_default_timeout(8000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(URL)
        ready(page)
        page.evaluate(SEED, 10)
        for check in (check_sort, check_add, check_banner, check_number, check_task, check_home):
            check(page)
            print(check.__name__, 'OK')
        assert not errors, errors
        browser.close()
