"""File che arrivano tardi, non si leggono o cambiano mentre si aprono."""
import io
import os
import sys
import zipfile

from model3d import glb, stl
from overlaps import route, run, start
from regression import HTML, URL, items, ready, sync_playwright

FIXTURES = HTML.parent / 'tests/fixtures'


def vendor(r):
    path = HTML.parent / r.request.url.replace(URL, '').split('?')[0]
    if path.is_file():
        r.fulfill(path=path, headers={'Access-Control-Allow-Origin': '*'})
    else:
        r.abort()


def add(page, *files):
    page.set_input_files('#fin', [dict(name=n, mimeType='', buffer=b) for n, b in files])
    page.wait_for_function("n=>run('!PEND.length&&!IMPORTING&&items.size>='+n)", arg=len(files))


def named(name):
    return f"[...items.values()].find(i=>i.name==='{name}').id"


def check_full_warning(page):
    # Spazio finito durante l'estrazione: l'avviso resta anche se un altro file dello ZIP era danneggiato.
    data = io.BytesIO()
    with zipfile.ZipFile(data, 'w') as z:
        for n in range(4):
            z.writestr(f'f{n}.bin', f'dati{n}')
    add(page, ('z.zip', data.getvalue().replace(b'dati0', b'datiX', 1)))
    page.evaluate("""()=>{const add=IDBObjectStore.prototype.add;IDBObjectStore.prototype.add=function(v,...k){
      if(v instanceof File&&v.name==='f2.bin')throw new DOMException('x','QuotaExceededError');return add.call(this,v,...k)}}""")
    run(page, f"openViewer({named('z.zip')})")
    page.click('.vunzip')
    page.wait_for_function("document.querySelector('#tm').textContent.includes('danneggiato')")
    assert 'interrotto' in page.inner_text('#tm'), page.inner_text('#tm')


def check_late_model(page):
    # Un modello rotto che fallisce tardi non spegne quello aperto dopo.
    add(page, ('b.stl', stl()), ('a.glb', glb()[:200] + b'x' * 7000))
    page.evaluate("""()=>{const read=Blob.prototype.arrayBuffer;window.late=0;Blob.prototype.arrayBuffer=async function(){
      if(this.size<=5000||this.size>=9000)return read.call(this);
      await new Promise(r=>setTimeout(r,1200));const b=await read.call(this);late++;return b}}""")
    run(page, f"openViewer({named('a.glb')},[{named('a.glb')},{named('b.stl')}])")
    page.wait_for_timeout(200)
    start(page, 'slideTo(1,1)')
    page.wait_for_function("run('!!m3dNow')&&document.querySelector('#vTitle').textContent==='b.stl'")
    page.wait_for_function('late>0')
    page.wait_for_timeout(500)
    assert run(page, "[!!m3dNow,!!vb.querySelector('canvas')?.getContext('webgl2')?.isContextLost()]") == [True, False]


def check_rename_and_slide(page):
    # Rinominato con un'altra estensione e subito scorso: il contenuto non resta fuori schermo.
    add(page, ('a.txt', b'uno;due\n1;2'), ('b.txt', b'ciao'))
    run(page, 'openViewer(items.keys().next().value,[...items.keys()])')
    run(page, "(startRename(),vName.value='c.csv',0)")
    page.keyboard.press('Enter')
    page.keyboard.press('ArrowRight')
    page.wait_for_timeout(1200)
    assert run(page, 'vb.getBoundingClientRect().left') == 0


def check_unreadable(page):
    # Il contenuto non si legge più: si vede un avviso, non «Apro…» per sempre.
    add(page, *[(n, (FIXTURES / f).read_bytes()) for n, f in (('a.docx', 'contratto.docx'), ('a.dxf', 'r12.dxf'))])
    page.wait_for_function("run('!BG')")
    page.evaluate("()=>{Blob.prototype.arrayBuffer=async()=>{throw new DOMException('x','NotReadableError')}}")
    for name in ('a.docx', 'a.dxf'):
        run(page, f'openViewer({named(name)})')
        page.wait_for_function("run('vb.innerText').includes('Anteprima non disponibile')")
        run(page, 'teardownViewer()')


def check_missing_photo(page):
    # Foto senza contenuto: tre tentativi in tutto, poi ci si ferma.
    page.evaluate("""()=>{window.engines=0;run("exifLib=async()=>{throw 1}");
      run("tessLib=async()=>({createWorker:async()=>{engines++;return {terminate:async()=>{},recognize:async()=>({data:{}})}}})")}""")
    add(page, ('f.svg', b'<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>'))
    run(page, "tx('blobs','readwrite',s=>s.clear())")
    for _ in range(6):
        run(page, '(async()=>{while(BG)await new Promise(r=>setTimeout(r,50));await bgPump()})()')
    assert items(page)[0]['ocrTry'] == 3 and page.evaluate('engines') == 3


def check_playlist(page):
    # Una playlist travestita da video non deve far partire richieste, né aggiungendola né aprendola.
    asked = []
    page.context.on('request', lambda r: asked.append(r.url) if 'evil.test' in r.url else None)
    text = b'#EXTM3U\n#EXT-X-TARGETDURATION:9\n#EXTINF:9,\nhttp://evil.test/seg.ts\n#EXT-X-ENDLIST\n'
    add(page, ('vacanza.mp4', text), ('musica.mp3', text + b'\n'))
    page.wait_for_timeout(1500)
    for name in ('vacanza.mp4', 'musica.mp3'):
        run(page, f'openViewer({named(name)})')
        page.wait_for_function("run('vb.innerText').includes('Anteprima non disponibile')")
        page.wait_for_timeout(500)
        run(page, 'teardownViewer()')
    assert not asked, asked
    # La regola della pagina vale anche per ciò che non si riconosce dal contenuto.
    page.evaluate("()=>{const v=document.createElement('video');v.src='http://evil.test/v.mp4';v.load()}")
    page.wait_for_timeout(300)
    assert not asked, asked


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        failed = []
        for check in (check_full_warning, check_late_model, check_rename_and_slide, check_unreadable, check_missing_photo,
                      check_playlist):
            context = browser.new_context(locale='it-IT', viewport={'width': 390, 'height': 800}, has_touch=True)
            context.route('**/*', route)
            context.route('**/vendor/**', vendor)
            page = context.new_page()
            page.set_default_timeout(15000)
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
                print(check.__name__, 'ERRORE', repr(e)[:400], 'riga', e.__traceback__.tb_next and e.__traceback__.tb_next.tb_lineno)
            context.close()
        browser.close()
    sys.exit(f'Falliti: {failed}' if failed else 0)
