"""Verifica strumenti PDF con pagine sintetiche e un lettore indipendente (PyMuPDF)."""
import os

import fitz
from regression import HTML, URL, items, ready, serve, sync_playwright


def source(name, labels):
    with fitz.open() as doc:
        for text in labels:
            doc.new_page().insert_text((50, 50), text)
        return dict(name=name, mimeType='application/pdf', buffer=doc.tobytes())


def data(page, key):
    return bytes(page.evaluate("""async id=>{
        const rq=indexedDB.open('archivio');
        const db=await new Promise(a=>rq.onsuccess=()=>a(rq.result));
        const get=db.transaction('blobs').objectStore('blobs').get(id);
        const blob=await new Promise(a=>get.onsuccess=()=>a(get.result));
        db.close();return Array.from(new Uint8Array(await blob.arrayBuffer()))
    }""", key))


def check_pdf(page):
    first = source('a.pdf', ['Prima', 'Seconda', 'Terza'])
    page.set_input_files('#fin', [first, source('b.pdf', ['Quarta'])])
    page.wait_for_selector('#list [data-id]', state='attached')
    page.wait_for_function("!document.querySelector('#toast').classList.contains('prog')")
    db = {i['name']: i['id'] for i in items(page)}
    sel = f'#list [data-id="{db["a.pdf"]}"]'
    page.locator(sel).first.click()
    page.wait_for_selector('#viewer')
    page.click('#vMore')
    assert page.locator('#vTools').is_visible()
    page.keyboard.press('Escape')
    page.reload()
    ready(page)
    page.locator(sel).first.click()
    page.click('#vMore')
    page.click('#vTools')
    page.fill('#pdfSources input', '4')
    page.click('#pdfSave')
    page.wait_for_function("document.querySelector('#pdfStatus').textContent.includes('fuori intervallo')")
    assert len(items(page)) == 2

    page.fill('#pdfSources input', '3,1,3')
    page.select_option('#pdfSources select', '90')
    page.select_option('#pdfOther', db['b.pdf'])
    page.fill('#pdfName', 'Unione')
    page.click('#pdfSign summary')
    page.locator('#pdfPad').evaluate("e=>e.scrollIntoView({block:'center'})")
    box = page.locator('#pdfPad').bounding_box()
    page.mouse.move(box['x'] + 10, box['y'] + 10)
    page.mouse.down()
    page.mouse.move(box['x'] + 100, box['y'] + 40, steps=10)
    page.mouse.up()
    page.click('#pdfSave')
    page.wait_for_selector('#viewer', state='hidden')
    saved = next(i for i in items(page) if i['name'] == 'Unione.pdf')
    with fitz.open(stream=data(page, saved['id']), filetype='pdf') as merged:
        assert [p.get_text().strip() for p in merged] == ['Terza', 'Prima', 'Terza', 'Quarta']
        assert [p.rotation for p in merged] == [90, 90, 90, 0]
        # Solo la prima copia della pagina 3 deve visualizzare la firma.
        assert [len(p.get_image_info()) for p in merged] == [1, 0, 0, 0]

    page.locator(sel).first.click()
    page.click('#vMore')
    page.click('#vTools')
    page.fill('#pdfSources input', '2-3')
    page.check('#pdfSplit')
    page.click('#pdfSave')
    page.wait_for_selector('#viewer', state='hidden')
    saved = sorted((i for i in items(page) if 'copia' in i['name']), key=lambda i: i['name'])
    assert len(saved) == 2
    for i, label in zip(saved, ['Seconda', 'Terza']):
        with fitz.open(stream=data(page, i['id']), filetype='pdf') as single:
            assert len(single) == 1 and single[0].get_text().strip() == label
    assert data(page, db['a.pdf']) == first['buffer']


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        context = browser.new_context(locale='it-IT', viewport={'width': 375, 'height': 667}, has_touch=True)
        context.route('**/*', serve)
        context.route('**/vendor/pdf-lib-1.17.1.min.js', lambda r: r.fulfill(
            path=HTML.parent / 'vendor/pdf-lib-1.17.1.min.js', content_type='application/javascript'))
        page = context.new_page()
        page.set_default_timeout(8000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        try:
            page.goto(URL)
            ready(page)
            check_pdf(page)
            assert not errors, errors
            print('check_pdf OK')
        finally:
            if errors:
                print(errors)
            browser.close()
