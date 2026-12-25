"""Visore multimediale, PDF con MIME generico e indicizzazione in background."""
import io
import os
import wave
from regression import URL, click, items, ready, serve, sync_playwright



def sound():
    out = io.BytesIO()
    with wave.open(out, 'wb') as w:
        w.setparams((1, 2, 8000, 0, 'NONE', ''))
        w.writeframes(bytes(16000))
    return out.getvalue()


def check_media(page):
    page.set_input_files('#fin', [
        dict(name='voce.wav', mimeType='audio/wav', buffer=sound()),
        dict(name='pagina.pdf', mimeType='application/octet-stream', buffer=b'%PDF-1.4'),
        dict(name='testo.txt', mimeType='text/plain', buffer=b'testo'),
    ])
    page.wait_for_selector('#list [data-id]', state='attached')
    page.wait_for_function("!document.querySelector('#toast').classList.contains('prog')")
    db = {i['name']: i['id'] for i in items(page)}

    def open_file(name):
        page.locator(f'#list [data-id="{db[name]}"]').first.click()
        page.wait_for_selector('#viewer')

    open_file('voce.wav')
    page.locator('#vBody audio').evaluate("""a=>{
        for(const t of ['pointerdown','pointermove','pointerup'])
            a.dispatchEvent(new PointerEvent(t,{bubbles:true,pointerId:1,clientX:t==='pointerdown'?300:30}));
        a.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key:'ArrowRight'}))
    }""")
    page.wait_for_timeout(450)
    assert page.inner_text('#vTitle') == 'voce.wav'
    assert not page.locator('#viewer.bare').count()
    page.click('#vClose')
    page.wait_for_selector('#viewer', state='hidden')
    open_file('pagina.pdf')
    frame = page.locator('#vBody iframe')
    assert frame.evaluate("async f=>(await fetch(f.src)).headers.get('content-type')") == 'application/pdf'
    page.click('#vClose')
    page.wait_for_selector('#viewer', state='hidden')

    # Un caricamento lento viene annullato alla chiusura del lettore.
    page.route('**/vendor/pdfjs-3.11.174.min.js', lambda r: r.fulfill(
        content_type='application/javascript', headers={'Access-Control-Allow-Origin': '*'},
        body="""window.pdfjsLib={GlobalWorkerOptions:{},getDocument(options){
            window.pdfOptions=options;
            return {promise:new Promise(()=>{}),destroy:async()=>{window.stopped=true}}
        }}"""))
    open_file('pagina.pdf')
    page.wait_for_function("window.pdfOptions?.isEvalSupported===false")
    page.click('#vClose')
    page.wait_for_function('window.stopped')
    open_file('testo.txt')
    assert page.inner_text('#vBody pre') == 'testo'


def check_background(page):
    # Una richiesta arrivata durante la lettura delle foto non si perde.
    # Il motore qui è finto: la sua impronta non può corrispondere.
    page.evaluate("Object.defineProperty(HTMLScriptElement.prototype,'integrity',{set(){}})")
    page.route('**/tesseract.min.js', lambda r: r.fulfill(
        content_type='application/javascript', headers={'Access-Control-Allow-Origin': '*'},
        body="""window.Tesseract={createWorker:async()=>({terminate:async()=>{},recognize:()=>{
            window.reading=true;return new Promise(done=>window.finish=()=>done({data:{}}))}})}"""))
    page.set_input_files('#fin', [
        dict(name='foto.svg', mimeType='image/svg+xml',
             buffer=b'<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>'),
        dict(name='attesa.pdf', mimeType='application/pdf', buffer=b'%PDF-1.5'),
    ])
    page.wait_for_function('window.reading')
    page.route('**/vendor/pdfjs-3.11.174.min.js', lambda r: r.fulfill(
        content_type='application/javascript', headers={'Access-Control-Allow-Origin': '*'},
        body="""window.pdfjsLib={GlobalWorkerOptions:{},getDocument:()=>({destroy:async()=>{},promise:Promise.resolve({
            numPages:1,getPage:async()=>({cleanup(){},getViewport:()=>({width:9,height:9}),
                render:()=>({promise:Promise.resolve()}),getTextContent:async()=>({items:[{str:'trovato'}]})})})})}"""))
    page.evaluate("window.dispatchEvent(new Event('online'))")
    page.wait_for_function('performance.now()>5000')  # dopo la lettura prevista all'avvio
    page.evaluate('window.finish()')
    for _ in range(40):
        done = [i['name'] for i in items(page) if i.get('pdfIndex') == 'done']
        if 'attesa.pdf' in done:
            break
        page.wait_for_timeout(100)
    assert 'attesa.pdf' in done


def check_ocr_tries(page):
    """Una foto che chiude l'app durante la lettura si prova tre volte, poi solo a mano; la vecchia scelta «spento» non conta."""
    page.evaluate("localStorage.setItem('archivio.ocr','0')")
    page.add_init_script("Object.defineProperty(HTMLScriptElement.prototype,'integrity',{set(){}})")
    page.set_input_files('#fin', dict(name='blocca.svg', mimeType='image/svg+xml',
                                      buffer=b'<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>'))
    photo = lambda: next(i for i in items(page) if i['name'] == 'blocca.svg')
    page.wait_for_function("document.querySelector('#list').innerText.includes('blocca')||!document.querySelector('#toast.prog')&&document.querySelector('#toast.on')")
    page.wait_for_timeout(500)
    for n in (1, 2, 3):
        page.reload()   # la lettura precedente non è mai finita
        ready(page)
        page.wait_for_function('window.reading')
        assert photo()['ocrTry'] == n and not photo().get('ocr')
    # Uscire dall'app mentre legge non è un tentativo.
    page.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))")
    page.wait_for_timeout(200)
    assert photo()['ocrTry'] == 2
    page.reload()
    ready(page)
    page.wait_for_function('window.reading')
    page.reload()
    ready(page)
    page.wait_for_timeout(5500)
    assert page.evaluate('!window.reading') and photo()['ocrTry'] == 3
    click(page, '#bSet')
    click(page, '#openHealth')
    assert '1 non riuscite' in page.inner_text('#vOcr'), page.inner_text('#vOcr')
    click(page, '#ocrRetry')
    page.wait_for_function('window.reading')
    page.evaluate('window.finish()')
    page.wait_for_function("document.querySelector('#vOcr').textContent.startsWith('Tutte lette')")
    assert photo()['ocr'] == 1 and photo()['ocrTry'] == 0


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        page = browser.new_page(locale='it-IT', viewport={'width': 375, 'height': 667}, has_touch=True)
        page.route('**/*', serve)
        page.set_default_timeout(8000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        try:
            page.goto(URL)
            ready(page)
            check_background(page)
            check_ocr_tries(page)
            page.unroute('**/vendor/pdfjs-3.11.174.min.js')
            page.reload()
            ready(page)
            check_media(page)
            assert not errors, errors
            print('check_background, check_media OK')
        finally:
            browser.close()
