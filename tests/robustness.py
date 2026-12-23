"""Difetti corretti dalla v167: note, ricerca, PDF, miniature, testi e rotazione del dispositivo."""
import base64
import os
import sys

from pdf_copy import sample
from regression import HTML, URL, click, items, ready, serve, sync_playwright

SEED = """async records=>{
  const r=indexedDB.open('archivio');const db=await new Promise(a=>r.onsuccess=()=>a(r.result));
  const tx=db.transaction(['items','blobs'],'readwrite');
  for(const {blob,...it} of records){
    tx.objectStore('items').put({addedAt:1,modAt:1,...it});
    if(blob!==undefined)tx.objectStore('blobs').put(new Blob([Uint8Array.from(atob(blob),c=>c.charCodeAt(0))],{type:it.type||''}),it.id)
  }
  await new Promise((ok,no)=>{tx.oncomplete=ok;tx.onerror=no});db.close()}"""
IDLE = "!document.querySelector('#toast').classList.contains('prog')"


def seed(page, records):
    page.evaluate(SEED, records)
    page.reload()
    ready(page)


def b64(data):
    return base64.b64encode(data).decode()


def found(page, text):
    """Titoli trovati cercando `text`."""
    if page.locator('#search').is_hidden():
        click(page, '#bSearch')
        page.wait_for_selector('#sq')
    page.fill('#sq', text)
    page.wait_for_timeout(350)
    return page.locator('#sres [data-id] b, #sres [data-note] b').all_text_contents()


def check_trashed_note(page):
    """Le caselle di una nota nel cestino non modificano la nota."""
    page.evaluate("localStorage.setItem('archivio.features','{\"notes\":true}')")
    seed(page, [dict(id='n', kind='note', body='Spesa\n- [ ] Pane', trashedAt=page.evaluate('Date.now()'))])
    page.evaluate("openNote('n')")
    page.wait_for_selector('#nview [data-task]')
    assert page.is_disabled('#nview [data-task]')
    page.evaluate("""()=>{const b=document.querySelector('#nview [data-task]');b.disabled=false;b.checked=true;
      b.dispatchEvent(new Event('change',{bubbles:true}))}""")
    page.wait_for_timeout(200)
    assert items(page)[0]['body'].endswith('[ ] Pane')


def check_new_note_links(page):
    """In una nota nuova Collegamenti compare appena la nota è salvata."""
    click(page, '#bNote')
    page.fill('#nbody', 'Nuova')
    page.wait_for_function("!document.querySelector('#nRelations').hidden")


def check_failed_attachment(page):
    """Se la nota non si salva, Riprova aggiunge anche il file scelto."""
    click(page, '#bNote')
    page.evaluate("""()=>{const add=IDBObjectStore.prototype.put;let fail=true;
      IDBObjectStore.prototype.put=function(...a){
        if(this.name==='items'&&fail){fail=false;throw new DOMException('Full','QuotaExceededError')}return add.apply(this,a)}}""")
    click(page, '#nAtt')
    with page.expect_file_chooser() as chooser:
        page.click('#noteAttFiles')
    chooser.value.set_files(dict(name='scelto.txt', mimeType='text/plain', buffer=b'contenuto'))
    page.locator('#toast button', has_text='Riprova').click()
    page.wait_for_selector('#natt [data-aid]')
    assert any(i.get('name') == 'scelto.txt' for i in items(page))


def check_search(page):
    """Apostrofi equivalenti; un allegato segue cartella e archiviazione della sua nota."""
    page.evaluate("localStorage.setItem('archivio.folders',JSON.stringify([{id:'c',name:'Casa',at:1}]))")
    seed(page, [dict(id='n', kind='note', body='Revisione dell’auto', folderId='c'),
                dict(id='f', kind='doc', name="bollo dell'auto.xyz", size=1, blob=b64(b'x')),
                dict(id='a', kind='note', body='Vecchia', archived=True),
                dict(id='x', kind='doc', name='allegato.xyz', size=1, note='a', blob=b64(b'x'))])
    assert len(found(page, "dell'auto")) == 2
    assert len(found(page, 'dell’auto')) == 2
    scope = """v=>{const s=document.querySelector('#searchScope');s.value=v;s.dispatchEvent(new Event('change',{bubbles:true}))}"""
    click(page, '#toggleFilters')
    page.evaluate(scope, 'archived')
    assert found(page, 'allegato') == ['allegato.xyz']
    click(page, '#toggleFilters')
    page.evaluate(scope, 'active')
    assert not found(page, 'allegato')


def check_long_list(page):
    """Le anteprime lontane non si caricano e tenere premuto resta rapido e completo."""
    now = 1700000000000
    seed(page, [dict(id=f'n{k}', kind='note', body=f'Nota {k}\n' + 'testo ' * 300, addedAt=now + k) for k in range(600)])
    click(page, '#list .dash [data-f2="note"]')
    page.wait_for_function("document.querySelectorAll('#list [data-note]').length===600")
    page.wait_for_timeout(1200)
    lit = page.evaluate("""()=>{let far=0;const read=Element.prototype.getBoundingClientRect;
      Element.prototype.getBoundingClientRect=function(){if(this.matches('.swr>.row'))far++;return read.call(this)};
      startSel('n599');Element.prototype.getBoundingClientRect=read;
      return [far,document.querySelectorAll('#list .mkin').length,document.querySelectorAll('#list .grab').length]}""")
    assert lit[0] < 50 and lit[1] > 3 and lit[2] == 1, lit
    page.wait_for_function("!document.querySelector('#list .mkin,#list .grab')")
    draws = page.evaluate("""async()=>{let n=0;const w=new MutationObserver(l=>{n+=l.some(m=>m.removedNodes.length>0)});
      w.observe(document.querySelector('#list'),{childList:true});
      document.querySelector('#sFav').click();await new Promise(r=>setTimeout(r,600));w.disconnect();return n}""")
    assert draws == 1, draws
    assert sum(bool(i.get('fav')) for i in items(page)) == 1


def check_text_charset(page):
    """CSV di Excel in Windows-1252 leggibile; UTF-8 e UTF-16 invariati."""
    read = "async b=>(await textPreview(new Blob([Uint8Array.from(atob(b),c=>c.charCodeAt(0))]),1000)).text"
    text = 'Società;perché;10 €'
    for charset in ('cp1252', 'utf-8', 'utf-16'):
        assert page.evaluate(read, b64(text.encode(charset))) == text, charset
    damaged = 'Società perché così'.encode() + b'\xff'
    assert page.evaluate(read, b64(damaged)).startswith('Società perché così')


def check_transparent_thumb(page):
    """Un disegno nero su fondo trasparente resta visibile nella miniatura."""
    spread = page.evaluate("""async()=>{const c=document.createElement('canvas');c.width=c.height=100;
      const x=c.getContext('2d');x.fillRect(10,45,80,10);
      const im=await createImageBitmap(await toJpeg(c,360)),o=document.createElement('canvas');o.width=o.height=100;
      const y=o.getContext('2d');y.drawImage(im,0,0);
      return y.getImageData(50,20,1,1).data[0]-y.getImageData(50,50,1,1).data[0]}""")
    assert spread > 100, spread


def check_drop_text(page):
    """Il testo si può trascinare in una nota; i file restano gestiti dall'app."""
    click(page, '#bNote')
    blocked = page.evaluate("""()=>[false,true].map(file=>{const d=new DataTransfer();
      file?d.items.add(new File(['x'],'x.xyz')):d.setData('text/plain','ciao');
      return !document.querySelector('#nbody').dispatchEvent(new DragEvent('dragover',{bubbles:true,cancelable:true,dataTransfer:d}))})""")
    assert blocked == [False, True], blocked


def check_pdf_thumb(page):
    """Una copia PDF nata senza miniatura la riceve dall'indicizzazione."""
    with sample(2) as doc:
        data = doc.tobytes()
    seed(page, [dict(id='p', kind='pdf', name='copia.pdf', type='application/pdf', size=len(data), pdfIndex='pending', blob=b64(data))])
    page.evaluate('bgPump()')
    page.wait_for_function("document.querySelector('#list [data-id=\"p\"] img')")
    page.wait_for_timeout(200)
    assert items(page)[0]['pdfIndex'] == 'done'


def check_rotation(page):
    """Ruotando il dispositivo PDF e testi restano dove si leggeva e le pagine tornano nitide."""
    with sample(20) as doc:
        data = doc.tobytes()
    text = '\n'.join(f'riga {n} ' + 'parola ' * 20 for n in range(500)).encode()
    seed(page, [dict(id='p', kind='pdf', name='a.pdf', type='application/pdf', size=len(data), pdfIndex='done', blob=b64(data)),
                dict(id='t', kind='text', name='a.txt', type='text/plain', size=len(text), blob=b64(text))])
    # Safari non mantiene da solo il punto di lettura.
    page.add_style_tag(content='#vBody,#vBody *{overflow-anchor:none!important}')
    page.evaluate("openViewer('p',['p'])")
    page.wait_for_function("document.querySelectorAll('#vBody canvas').length===20")
    page.evaluate("()=>{const c=document.querySelectorAll('#vBody canvas')[14];document.querySelector('#vBody').scrollTop=c.offsetTop}")
    page.wait_for_function("document.querySelectorAll('#vBody canvas')[14].width>100")
    page.wait_for_timeout(200)
    page.set_viewport_size({'width': 812, 'height': 375})
    page.wait_for_timeout(300)
    where = page.evaluate("pdfPos().p")
    assert abs(where - 15) <= 1, where
    page.wait_for_function("n=>{const c=document.querySelectorAll('#vBody canvas')[n-1];return c.width>=c.clientWidth*.95}", arg=where)
    page.evaluate('closeViewer()')
    page.wait_for_selector('#viewer', state='hidden')
    page.set_viewport_size({'width': 390, 'height': 800})
    page.evaluate("openViewer('t',['t'])")
    page.wait_for_selector('#vBody pre')
    share = "()=>{const b=document.querySelector('#vBody');return b.scrollTop/(b.scrollHeight-b.clientHeight)}"
    page.evaluate("()=>{const b=document.querySelector('#vBody');b.scrollTop=b.scrollHeight*.4}")
    page.wait_for_timeout(200)
    before = page.evaluate(share)
    page.set_viewport_size({'width': 812, 'height': 375})
    page.wait_for_timeout(300)
    assert abs(page.evaluate(share) - before) < .03, (before, page.evaluate(share))


def check_closed_database(page):
    """Se il browser chiude la connessione ai dati, Telegram la riapre invece di fermarsi in silenzio."""
    page.evaluate("""()=>{localStorage.setItem('archivio.tg',JSON.stringify({chat:0,token:'dummy',bot:'simulato',salt:btoa('0'.repeat(16))}));
      localStorage.setItem('archivio.tgKey',btoa('0'.repeat(32)));localStorage.setItem('archivio.tgXhr','0')}""")
    seed(page, [dict(id='n', kind='note', body='Da inviare')])
    page.evaluate('dropDB()')
    with page.expect_request('https://api.telegram.org/**'):
        click(page, '#tgNow')


def check_many_notes_backup(page):
    """Le voci piccole dello ZIP si scrivono insieme: poche scritture anche con molte note."""
    seed(page, [dict(id=f'n{k}', kind='note', body=f'Nota {k}') for k in range(400)])
    page.evaluate("""()=>{window.writes=0;const w=FileSystemWritableFileStream.prototype,old=w.write;
      w.write=function(...a){window.writes++;return old.apply(this,a)}}""")
    click(page, '#bSet')
    click(page, '#bExport')
    page.wait_for_selector('#bExport.ready', state='attached', timeout=20000)
    assert page.evaluate('window.writes') in range(0, 5), page.evaluate('window.writes')


def check_toast_touch(page):
    """Sfiorare l'avviso non accorcia il tempo per annullare."""
    page.evaluate("toast('Cestino svuotato',()=>{},3500,'Annulla',false,true)")
    page.wait_for_timeout(250)
    page.evaluate("""()=>{const t=document.querySelector('#toast');for(const type of ['pointerdown','pointerup'])
      t.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:1,clientY:5}))}""")
    page.wait_for_timeout(2300)
    assert page.locator('#toast.on').count() == 1
    page.wait_for_selector('#toast:not(.on)', state='attached', timeout=2500)


def check_vault_cancel(page):
    """Annullare la scelta di un file non chiude la Cassaforte; Esc sì."""
    page.evaluate("localStorage.setItem('archivio.features','{\"vault\":true}')")
    page.reload()
    ready(page)
    click(page, '#bSet')
    click(page, '#openVault')
    page.wait_for_selector('#vaultDlg[open] input')
    page.evaluate("document.querySelector('#vaultBody input').dispatchEvent(new Event('cancel',{bubbles:true}))")
    assert page.locator('#vaultDlg[open]').count() == 1
    page.keyboard.press('Escape')
    page.wait_for_selector('#vaultDlg:not([open])', state='attached')


def check_preferences(page):
    """Ordinamento corrotto recuperabile; uno sfondo scelto resta anche se è uguale al vecchio predefinito."""
    page.evaluate("""()=>{localStorage.setItem('archivio.sort','5');
      const u=uiLoad();u.bg={...u.bg,top:'',mid:'',low:'rame',amount:'soft'};localStorage.setItem('archivio.ui',JSON.stringify(u))}""")
    seed(page, [dict(id=k, kind='note', body=k) for k in 'ab'])
    assert page.evaluate('uiLoad().bg.low') == 'rame'
    click(page, '#list .dash [data-f2="note"]')
    click(page, '[data-sort="name"]')
    assert page.get_attribute('[data-sort="name"]', 'aria-pressed') == 'true'


def check_folder_colors(page):
    """Nella griglia Cartelle ogni icona ha il colore scelto."""
    page.evaluate("""localStorage.setItem('archivio.folders',JSON.stringify(
      [{id:'a',name:'Casa',c:'sky',at:1},{id:'b',name:'Lavoro',c:'pink',at:2},{id:'s',name:'Auto',c:'lime',at:3,smart:{query:'auto'}}]))""")
    seed(page, [dict(id='n', kind='note', body='Nota', folderId='a')])
    click(page, '#list .dash [data-f2="folders"]')
    for name, color in (('a', 'rgb(100, 210, 255)'), ('b', 'rgb(255, 111, 181)')):
        page.wait_for_selector(f'.folcard[data-fopen="{name}"] > svg')
        assert page.eval_on_selector(f'.folcard[data-fopen="{name}"] > svg', 'e=>getComputedStyle(e).color') == color


CHECKS = [v for k, v in list(globals().items()) if k.startswith('check_')]


def route(r):
    path = r.request.url.removeprefix(URL)
    if not path:
        r.fulfill(body=PAGE, content_type='text/html')
        return
    if path.startswith('vendor/pdfjs'):
        r.fulfill(path=HTML.parent / path, content_type='application/javascript', headers={'Access-Control-Allow-Origin': '*'})
    else:
        serve(r)


# Le funzioni asincrone restano private nel blocco principale: qui si espongono soltanto alla prova.
PAGE = HTML.read_text(encoding='utf-8').replace(
    '\n}\n</script>', '\nObject.assign(window,{openViewer,textPreview,bgPump,dropDB(){db.close();db=null}});\n}\n</script>', 1)


if __name__ == '__main__':
    failed = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        for check in CHECKS:
            if sys.argv[1:] and check.__name__ not in sys.argv[1:]:
                continue
            context = browser.new_context(viewport={'width': 390, 'height': 800})
            page = context.new_page()
            page.route('**/*', route)
            page.set_default_timeout(6000)
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            try:
                page.goto(URL)
                ready(page)
                check(page)
                assert not errors, errors
                print(check.__name__, 'OK')
            except Exception as e:
                failed.append(check.__name__)
                print(check.__name__, 'ERRORE', repr(e)[:400])
            context.close()
        browser.close()
    if failed:
        sys.exit(', '.join(failed))
