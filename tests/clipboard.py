"""Importazione dagli appunti, errori, cartelle, permessi e annullamento."""
import os
from regression import URL, ready, serve, items, click, sync_playwright

# Lo script principale è racchiuso in un blocco: le prove leggono solo DOM, IndexedDB e localStorage.
BLOB = """async id=>{
  const r=indexedDB.open('archivio');const db=await new Promise(a=>r.onsuccess=()=>a(r.result));
  const q=db.transaction('blobs').objectStore('blobs').get(id);const b=await new Promise(a=>q.onsuccess=()=>a(q.result));
  db.close();return b instanceof Blob&&b.type==='image/png'&&b.size>0
}"""

MOCK = """()=>{
  // Ogni immagine ha un colore diverso: i file identici attivano la richiesta sui duplicati, sempre attiva.
  let shade=0;
  window.makePhoto=async()=>{
    const canvas=document.createElement('canvas');canvas.width=2;canvas.height=2;
    const ctx=canvas.getContext('2d');ctx.fillStyle='rgb('+(Date.now()%256)+','+(++shade)+','+((Date.now()>>8)%256)+')';ctx.fillRect(0,0,2,2);
    return await (await fetch(canvas.toDataURL('image/png'))).blob()
  };
  window.clipMode='photo';window.clipCalls=0;
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{read:async()=>{
    window.clipCalls++;
    if(window.clipMode==='denied')throw new DOMException('Negato','NotAllowedError');
    if(window.clipMode==='empty')return [];
    if(window.clipMode==='slow')return new Promise(ok=>window.resolveClip=ok);
    if(window.clipMode==='text')return [{types:['text/plain'],getType:async()=>new Blob(['Testo incollato'],{type:'text/plain'})}];
    const clip={types:['text/html','image/png','image/jpeg'],getType:async t=>{
      if(t!=='image/png')throw Error('Tipo inatteso');return window.makePhoto()
    }};
    return window.clipMode==='multiple'?[clip,clip]:[clip]
  }}})
}"""


def open_menu(page):
    page.click('#bAdd')
    page.wait_for_selector('#importMenu[open]')


def wait_import(page, count):
    page.wait_for_selector('#importMenu', state='hidden')
    page.wait_for_function("!document.querySelector('#toast').classList.contains('prog')")
    for _ in range(50):
        if len(items(page)) == count:
            break
        page.wait_for_timeout(100)
    assert len(items(page)) == count


def check_clipboard(page):
    page.goto(URL)
    ready(page)
    page.evaluate(MOCK)
    open_menu(page)
    assert page.evaluate('window.clipCalls') == 0  # Nessun accesso al solo ingresso nel menu.
    # Una sola voce per foto e file, più Incolla.
    assert page.locator('#importAll').is_visible() and not page.locator('#importMedia').is_visible()
    assert not page.locator('#importDocuments').is_visible()
    page.click('#importClipboard')
    wait_import(page, 1)
    record = items(page)[0]
    assert record['kind']=='image' and record['type']=='image/png' and record['size']>0
    assert record['name'].endswith('.png') and not record.get('inbox')
    assert page.evaluate(BLOB, record['id'])
    # La sezione Foto mostra solo il selettore pertinente e consente l'incolla.
    page.locator('[data-f2="media"]').first.click()
    photos_title = page.locator('.ttl2').inner_text()
    open_menu(page)
    assert page.locator('#importMedia').is_visible() and not page.locator('#importDocuments').is_visible()
    page.evaluate("window.clipMode='empty'")
    page.click('#importClipboard')
    assert 'appunti sono vuoti' in page.locator('#importStatus').inner_text()
    page.evaluate("window.clipMode='denied'")
    page.click('#importClipboard')
    page.wait_for_function("document.querySelector('#importStatus').textContent.includes('non consentito')")
    assert page.locator('#importMenu [contenteditable], #importMenu textarea').count() == 0
    # Il testo incollato da Foto diventa subito una nota, visibile in Note.
    page.evaluate("window.clipMode='text'")
    page.click('#importClipboard')
    page.wait_for_selector('#importMenu', state='hidden')
    for _ in range(50):
        if any(i['kind'] == 'note' for i in items(page)):
            break
        page.wait_for_timeout(100)
    note = next(i for i in items(page) if i['kind'] == 'note')
    assert note['body'] == 'Testo incollato'
    assert page.locator('.ttl2').inner_text() != photos_title  # Passa alla sezione Note.
    # Incolla nativo da tastiera: il browser consegna un File mediante l'evento paste.
    page.click('#bHome')
    page.locator('[data-f2="media"]').first.click()
    open_menu(page)
    page.locator('#importMenu').evaluate("""async menu=>{
      const dt=new DataTransfer();dt.items.add(new File([await makePhoto()],'foto.png',{type:'image/png'}));
      menu.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}))
    }""")
    wait_import(page, 3)
    page.click('#bHome')
    page.locator('[data-f2="folders"]').first.click()
    page.click('#bAdd')
    page.fill('#fIn', 'Foto di prova')
    page.click('#fOk')
    page.wait_for_selector('#fdlg', state='hidden')
    # La creazione apre la cartella: se rimaniamo nella lista, aprila.
    if page.locator('[data-fopen]').count():
        page.locator('[data-fopen]').first.click()
    assert page.locator('.ttl2').inner_text() == 'Foto di prova'
    folder = next(f['id'] for f in page.evaluate("JSON.parse(localStorage.getItem('archivio.folders')||'[]')") if f['name'] == 'Foto di prova')
    page.evaluate("window.clipMode='multiple'")
    open_menu(page)
    page.click('#importClipboard')
    wait_import(page, 5)
    assert sum(i.get('folderId')==folder for i in items(page)) == 2
    # La richiesta negata o annullata non va riutilizzata dopo una riapertura.
    page.evaluate("window.clipMode='slow'")
    open_menu(page)
    page.click('#importClipboard')
    page.wait_for_function('!!window.resolveClip')
    page.click('#importCancel')
    open_menu(page)
    page.evaluate("window.resolveClip([{types:['image/png'],getType:()=>makePhoto()}])")
    page.wait_for_timeout(150)
    assert page.locator('#importMenu').is_visible() and len(items(page)) == 5
    # Senza Clipboard API resta solo un messaggio, nessun campo di testo.
    page.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined})")
    page.click('#importClipboard')
    assert 'non consente' in page.locator('#importStatus').inner_text()
    page.click('#importCancel')
    page.reload()
    ready(page)
    assert sum(i.get('folderId')==folder for i in items(page)) == 2
    # Si può incollare anche da File; il risultato è visibile in Foto.
    page.evaluate(MOCK)
    page.locator('[data-f2="file"]').first.click()
    open_menu(page)
    assert not page.locator('#importMedia').is_visible() and page.locator('#importDocuments').is_visible()
    page.click('#importClipboard')
    wait_import(page, 6)
    assert page.locator('.ttl2').inner_text() == photos_title
    # I selettori normali continuano a usare gli accept della sezione.
    open_menu(page)
    with page.expect_file_chooser() as chooser:
        page.click('#importMedia')
    assert page.locator('#fin').get_attribute('accept') == 'image/*,video/*'
    chooser.value.set_files([])


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        page = browser.new_page(viewport={'width': 320, 'height': 655}, has_touch=True)
        page.route('**/*', serve)
        errors=[]
        page.on('pageerror', lambda e: errors.append(str(e)))
        try:
            check_clipboard(page)
            assert not errors, errors
            print('check_clipboard OK')
        finally:
            browser.close()
