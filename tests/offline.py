"""Primo utilizzo ZIP a rete disattivata dopo l’installazione della PWA."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
import threading
import time
import zipfile

from regression import HTML, items, load, ready, sync_playwright, new_note


# Quando è attivo la pagina resta in attesa, come con una rete connessa che non risponde.
STALLED = threading.Event()


class LocalSite(SimpleHTTPRequestHandler):
    def do_GET(self):
        if STALLED.is_set() and self.path.split('?')[0] in ('/', '/index.html'):
            time.sleep(6)
        try:
            super().do_GET()
        except (BrokenPipeError, ConnectionResetError):
            pass

    def log_message(self, *args):
        pass


def check_offline(browser, url):
    context = browser.new_context(locale='it-IT', viewport={'width': 390, 'height': 844}, has_touch=True)
    page = context.new_page()
    page.set_default_timeout(12000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url)
    page.evaluate("""async()=>{
      await navigator.serviceWorker.register('./sw.js');
      await navigator.serviceWorker.ready
    }""")
    page.wait_for_function('!!navigator.serviceWorker.controller')
    # Le visite con parametri diversi aggiornano la stessa pagina offline.
    for version in [1, 2]:
        page.goto(f'{url}?version={version}')
        ready(page)
    assert page.evaluate('''async()=>{
        const name=(await caches.keys()).find(k=>/^archivio-v[0-9]+$/.test(k));
        const keys=await (await caches.open(name)).keys();
        return keys.length>0 && keys.every(k=>!new URL(k.url).search)
    }''')
    # Con una copia locale l'app si apre senza aspettare la rete.
    STALLED.set()
    started = time.monotonic()
    page.goto(url)
    ready(page)
    waited = time.monotonic() - started
    STALLED.clear()
    assert waited < 3.5, f'apertura in {waited:.1f} s con la rete ferma'
    # Il convertitore STEP non si scarica con l'app, ma al primo uso resta disponibile senza rete.
    engine = ['vendor/occt-import-js-0.0.23.js', 'vendor/occt-import-js-0.0.23.wasm',
              'vendor/draco-three-0.170.0.js', 'vendor/draco-three-0.170.0.wasm']
    assert page.evaluate("async list=>(await Promise.all(list.map(p=>caches.match(new URL(p,location.href).href)))).every(r=>!r)", engine)
    for path in engine:
        page.evaluate('async path=>{await (await fetch(path)).blob()}', path)
    page.wait_for_function("async list=>(await Promise.all(list.map(p=>caches.match(new URL(p,location.href).href)))).every(Boolean)", arg=engine)
    context.set_offline(True)
    page.reload()
    ready(page)
    assert page.evaluate('''async()=>{
        try{await fetch('./vendor/mancante.js');return false}catch{return true}
    }''')
    for path in ['fonts/RoundPegs-Regular.woff2', 'fonts/Tiny5Mono-CRTBold.woff2', 'fonts/Outfit-Regular.woff2', 'fonts/Punctum-Medium.woff2',
                 'vendor/pdf-lib-1.17.1.min.js', 'vendor/pdfjs-3.11.174.min.js', 'vendor/pdfjs-worker-3.11.174.min.js',
                 'vendor/three-0.170.0-archivio-3.min.js', *engine]:
        assert page.evaluate('async path=>(await (await fetch(path)).blob()).size', path) == (HTML.parent / path).stat().st_size
    new_note(page)
    page.fill('#nbody', 'Nota senza rete')
    page.click('#nDone')
    page.wait_for_selector('#note', state='hidden')
    page.click('#bSet')
    page.click('#wBackup')
    page.click('#bExport')
    page.wait_for_selector('#bExport.ready')
    with page.expect_download() as downloaded:
        page.click('#bExport')
    path = downloaded.value.path()
    with zipfile.ZipFile(path) as z:
        assert not z.testzip()
    backup = dict(name='offline.zip', mimeType='application/zip', buffer=path.read_bytes())
    page.click('#pBackup .subBack')
    page.click('#openHealth')
    page.set_input_files('#healthZip', backup)
    page.wait_for_selector('#backupReport:has-text("Backup verificato")')
    page.click('#healthClose')
    page.reload()
    ready(page)
    page.evaluate("""async()=>{
        const db=await new Promise(r=>{const req=indexedDB.open('archivio');req.onsuccess=()=>r(req.result)});
        const tx=db.transaction('items','readwrite');
        tx.objectStore('items').clear();
        await new Promise(r=>tx.oncomplete=r);
        db.close()
    }""")
    page.reload()
    ready(page)
    assert not items(page)
    load(page, backup)
    assert items(page)[0]['body'] == 'Nota senza rete'
    assert not errors, errors
    context.close()


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(LocalSite, directory=str(HTML.parent))) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
            check_offline(browser, f'http://127.0.0.1:{server.server_port}/')
            browser.close()
        server.shutdown()
        print('check_offline OK')
