"""Pulsante + con selettore di sistema diretto e incolla da tastiera."""
import os
from regression import URL, ready, serve, items, click, sync_playwright

# Lo script principale è racchiuso in un blocco: le prove leggono solo DOM, IndexedDB e localStorage.
BLOB = """async id=>{
  const r=indexedDB.open('archivio');const db=await new Promise(a=>r.onsuccess=()=>a(r.result));
  const q=db.transaction('blobs').objectStore('blobs').get(id);const b=await new Promise(a=>q.onsuccess=()=>a(q.result));
  db.close();return b instanceof Blob&&b.type==='image/png'&&b.size>0
}"""

# Ogni immagine ha un colore diverso: i file identici attivano la richiesta sui duplicati, sempre attiva.
PASTE = """async ([photos,text,target])=>{
  const dt=new DataTransfer();
  for(let i=0;i<photos;i++){
    const shade=window.shade=(window.shade||0)+1;
    const canvas=document.createElement('canvas');canvas.width=canvas.height=2;
    const ctx=canvas.getContext('2d');ctx.fillStyle='rgb('+(Date.now()%256)+','+shade+','+((Date.now()>>8)%256)+')';ctx.fillRect(0,0,2,2);
    const blob=await (await fetch(canvas.toDataURL('image/png'))).blob();
    dt.items.add(new File([blob],'image.png',{type:'image/png'}));
  }
  if(text)dt.setData('text/plain',text);
  document.querySelector(target).dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}))
}"""


def paste(page, photos=0, text='', target='body'):
    page.evaluate(PASTE, [photos, text, target])


def picker(page):
    """Un solo tocco sul + apre il selettore, senza finestre intermedie."""
    with page.expect_file_chooser() as chooser:
        page.click('#bAdd')
    assert page.locator('dialog[open]').count() == 0
    assert chooser.value.is_multiple()
    return chooser.value, page.locator('#fin').get_attribute('accept')


def wait_items(page, count):
    page.wait_for_function("!document.querySelector('#toast').classList.contains('prog')")
    for _ in range(50):
        if len(items(page)) == count:
            break
        page.wait_for_timeout(100)
    assert len(items(page)) == count


def check_clipboard(page):
    page.goto(URL)
    ready(page)
    assert page.locator('#importMenu').count() == 0
    # Home: nessun filtro, quindi iOS offre Libreria foto, Fotocamera e File.
    chooser, accept = picker(page)
    assert accept is None
    chooser.set_files([dict(name='nota.txt', mimeType='text/plain', buffer=b'prova')])
    wait_items(page, 1)
    # Incolla da tastiera: una foto diventa una foto.
    paste(page, photos=1)
    wait_items(page, 2)
    record = next(i for i in items(page) if i['kind'] == 'image')
    assert record['type'] == 'image/png' and record['size'] > 0
    assert record['name'].startswith('Foto-incollata') and record['name'].endswith('.png')
    assert page.evaluate(BLOB, record['id'])
    # Foto: solo foto e video. Il testo incollato qui diventa un file, visibile in File.
    page.locator('[data-f2="media"]').first.click()
    photos_title = page.locator('.ttl2').inner_text()
    assert picker(page)[1] == 'image/*,video/*'
    paste(page, text='Testo incollato')
    wait_items(page, 3)
    pasted = next(i for i in items(page) if i['name'].startswith('Testo-incollato'))
    assert pasted['kind'] == 'text' and not any(i['kind'] == 'note' for i in items(page))
    assert page.locator('.ttl2').inner_text() == 'File'
    # File: nessun filtro, perché iOS non riconosce tutte le estensioni. Una foto aggiunta qui si vede in Foto.
    page.click('#bHome')
    page.locator('[data-f2="file"]').first.click()
    assert picker(page)[1] is None
    paste(page, photos=1)
    wait_items(page, 4)
    assert page.locator('.ttl2').inner_text() == photos_title
    # In una cartella aperta gli elementi incollati restano nella cartella.
    page.click('#bHome')
    page.locator('[data-f2="folders"]').first.click()
    page.click('#bFolder')
    page.fill('#fIn', 'Foto di prova')
    # Con un campo attivo l'incolla resta al campo.
    paste(page, photos=1, target='#fIn')
    page.wait_for_timeout(150)
    assert len(items(page)) == 4
    page.click('#fOk')
    page.wait_for_selector('#fdlg', state='hidden')
    # La creazione apre la cartella: se rimaniamo nella lista, aprila.
    if page.locator('[data-fopen]').count():
        page.locator('[data-fopen]').first.click()
    assert page.locator('.ttl2').inner_text() == 'Foto di prova'
    folder = next(f['id'] for f in page.evaluate("JSON.parse(localStorage.getItem('archivio.folders')||'[]')") if f['name'] == 'Foto di prova')
    assert picker(page)[1] is None
    paste(page, photos=2)
    wait_items(page, 6)
    page.reload()
    ready(page)
    assert sum(i.get('folderId') == folder for i in items(page)) == 2


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        page = browser.new_page(locale='it-IT', viewport={'width': 320, 'height': 655}, has_touch=True)
        page.route('**/*', serve)
        errors=[]
        page.on('pageerror', lambda e: errors.append(str(e)))
        try:
            check_clipboard(page)
            assert not errors, errors
            print('check_clipboard OK')
        finally:
            browser.close()
