"""Cartelle: selezione tenendo premuto, eliminazione con o senza contenuti, annullamento."""
import os

from playwright.sync_api import sync_playwright
from regression import URL, click, items, ready, serve

SEED = '''async()=>{
  localStorage.setItem('archivio.folders',JSON.stringify([
    {id:'fa',name:'Alfa',c:'sky',at:1,modAt:1},{id:'fb',name:'Beta',c:'teal',at:1,modAt:1},
    {id:'fe',name:'Vuota',c:'pink',at:1,modAt:1},{id:'fs',name:'Smart',c:'coral',at:1,modAt:1,smart:{type:'note'}}]));
  const r=indexedDB.open('archivio');const db=await new Promise(a=>r.onsuccess=()=>a(r.result)),now=Date.now();
  const tx=db.transaction(['items','blobs'],'readwrite'),s=tx.objectStore('items');
  s.put({id:'n1',kind:'note',body:'Uno',addedAt:now,folderId:'fa'});
  s.put({id:'at',kind:'text',note:'n1',name:'allegato.txt',size:1,addedAt:now});tx.objectStore('blobs').put(new Blob(['x']),'at');
  s.put({id:'n2',kind:'note',body:'Due',addedAt:now,folderId:'fa',archived:true});
  s.put({id:'n3',kind:'note',body:'Tre',addedAt:now,folderId:'fb'});
  s.put({id:'n4',kind:'note',body:'Quattro',addedAt:now});
  await new Promise((ok,no)=>{tx.oncomplete=ok;tx.onabort=()=>no(tx.error)});db.close()}'''


def state(page):
    return {i['id']: (i.get('folderId'), bool(i.get('trashedAt'))) for i in items(page)}


def names(page):
    return page.locator('#list .foln').all_inner_texts()


def hold(page, fid):
    box = page.locator(f'.folcard[data-fopen={fid}]').bounding_box()
    page.mouse.move(box['x'] + 40, box['y'] + 40)
    page.mouse.down()
    page.locator('#selbar').wait_for()
    page.mouse.up()


def closed(page):
    page.wait_for_function("document.querySelector('#dlg').hidden")


def undo(page, expected):
    page.locator('#tu').click()
    page.wait_for_function('n=>document.querySelectorAll("#list .folcard").length===n', arg=4)
    page.wait_for_function("!document.querySelector('#toast.on')")
    assert state(page) == expected


def check(page):
    start = state(page)
    click(page, '[data-f2="folders"]')
    assert names(page) == ['Alfa', 'Beta', 'Smart', 'Vuota']
    # Tenere premuto seleziona senza aprire; il tocco successivo aggiunge o toglie.
    hold(page, 'fa')
    assert page.locator('.ttl2').inner_text() == 'Cartelle'
    assert page.locator('#sCount').text_content() == '1 scelta'
    assert page.locator('#sShare').is_hidden() and page.locator('#sMore').is_hidden()
    page.locator('.folcard[data-fopen=fb]').click()
    assert page.locator('#sCount').text_content() == '2 scelte'
    if os.getenv('SHOTS'):
        page.wait_for_timeout(800)
        page.screenshot(path=os.environ['SHOTS'] + '/sel.png')
    page.locator('.folcard[data-fopen=fb]').click()
    # Annulla non cambia nulla e conserva la selezione.
    page.locator('#sDel').click()
    assert page.locator('#dlgAlt').inner_text() == 'Solo la cartella'
    if os.getenv('SHOTS'):
        page.wait_for_timeout(500)
        page.screenshot(path=os.environ['SHOTS'] + '/dlg.png')
    page.locator('#dlgNo').click()
    closed(page)
    assert state(page) == start and page.locator('#sCount').text_content() == '1 scelta'
    # Solo la cartella: gli elementi restano nell'archivio.
    page.locator('#sDel').click()
    page.locator('#dlgAlt').click()
    page.wait_for_function("document.querySelector('#selbar').hidden&&document.querySelectorAll('#list .folcard').length===3")
    assert state(page) == {**start, 'n1': (None, False), 'n2': (None, False)}
    undo(page, start)
    # Cartella e contenuti: nel cestino nota e allegato, non l'elemento archiviato.
    hold(page, 'fa')
    page.locator('#sDel').click()
    page.locator('#dlgOk').click()
    page.wait_for_function("document.querySelector('#selbar').hidden&&document.querySelectorAll('#list .folcard').length===3")
    assert state(page) == {**start, 'n1': (None, True), 'at': (None, True), 'n2': (None, False)}
    undo(page, start)
    # Dalla matita dentro la cartella c'è la stessa scelta, poi si torna alle cartelle.
    page.locator('.folcard[data-fopen=fb]').click()
    page.locator('[data-fedit]').click()
    page.locator('#fDel').click()
    page.locator('#dlgOk').click()
    page.wait_for_function("document.querySelectorAll('#list .folcard').length===3")
    assert state(page)['n3'] == (None, True)
    undo(page, start)
    # Vuota: una sola conferma, senza seconda scelta.
    page.locator('.folcard[data-fopen=fe]').press('Space')
    page.locator('#sDel').click()
    assert page.locator('#dlgAlt').is_hidden()
    page.locator('#dlgNo').click()
    closed(page)
    # Salvataggio delle cartelle impossibile: anche i contenuti tornano al loro posto.
    page.locator('#sAll').click()
    assert page.locator('#sCount').text_content() == '4 scelte'
    page.evaluate("()=>{const p=Storage.prototype,o=p.setItem;window.fix=()=>p.setItem=o;p.setItem=function(k,v){if(k==='archivio.folders')throw Error('pieno');return o.call(this,k,v)}}")
    page.locator('#sDel').click()
    page.locator('#dlgOk').click()
    page.wait_for_function("document.querySelector('#tm').textContent.startsWith('Cartella non salvata')")
    page.wait_for_timeout(300)
    assert state(page) == start and len(names(page)) == 4
    page.evaluate('()=>{fix()}')
    closed(page)
    # Tutte insieme: della scheda Smart sparisce solo la scheda, n4 resta.
    page.locator('#sDel').click()
    page.locator('#dlgOk').click()
    page.wait_for_function("!document.querySelector('#list .folcard')")
    page.reload()
    ready(page)
    end = state(page)
    assert end == {'n1': (None, True), 'at': (None, True), 'n2': (None, False), 'n3': (None, True), 'n4': (None, False)}
    click(page, '[data-f2="folders"]')
    assert names(page) == []


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    context = browser.new_context(locale='it-IT', viewport={'width': 390, 'height': 760}, has_touch=True)
    errors = []
    context.on('page', lambda p: p.on('pageerror', lambda e: errors.append(str(e))))
    context.route('**/*', serve)
    page = context.new_page()
    page.goto(URL)
    ready(page)
    page.evaluate(SEED)
    page.reload()
    ready(page)
    check(page)
    assert not errors, errors
    browser.close()
print('check_folders OK')
