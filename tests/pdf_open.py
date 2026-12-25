"""Apertura rapida dei PDF con il vero PDF.js incluso nell'app."""
import os

from pdf_copy import sample
from regression import HTML, URL, items, ready, serve, sync_playwright

INK = """n=>{const c=document.querySelectorAll('#vBody .vdoc canvas')[n];if(!c||!c.width||c._drawing)return false;
  const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  for(let i=0;i<d.length;i+=4)if(d[i+3]&&d[i]<90)return true;return false}"""
TOUCH = """([type,name])=>{const el=[...document.querySelectorAll('#list [data-id]')].find(e=>e.textContent.includes(name));
  el.dispatchEvent(new PointerEvent(type,{bubbles:true,isPrimary:true,pointerId:1,pointerType:'touch'}))}"""


def engines(page, count):
    """Numero di motori PDF accesi, dopo un breve assestamento."""
    for _ in range(40):
        if len(page.workers) == count:
            return
        page.wait_for_timeout(100)
    raise AssertionError((len(page.workers), count))


def check_open(page, asked):
    with sample(5) as doc:
        good = doc.tobytes()
    page.set_input_files('#fin', [dict(name=n, mimeType='application/pdf', buffer=good + end)
                                     for n, end in (('uno.pdf', b''), ('due.pdf', b'\n'))])
    page.wait_for_function("document.querySelectorAll('#list [data-id]').length===2"
                           "&&!document.querySelector('#toast').classList.contains('prog')")
    assert all('Pagina 5' in i['text'] for i in items(page))
    page.reload()
    ready(page)
    # Un solo motore pronto, avviato prima del primo tocco.
    engines(page, 1)

    # La miniatura si vede nello stesso istante del visore, poi arriva la pagina.
    assert page.evaluate("""async()=>{
      const el=[...document.querySelectorAll('#list [data-id]')].find(e=>e.textContent.includes('uno'));el.click();
      while(document.querySelector('#viewer').hidden)await new Promise(requestAnimationFrame);
      const d=document.querySelector('#vBody .vdoc');
      return !!d.querySelector('.pdfpre')||d.querySelector('canvas')?.style.backgroundImage.includes('blob:')}""")
    page.wait_for_function(INK, arg=0)
    assert page.locator('#vBody .vdoc').evaluate('e=>[...e.children].every(c=>c.tagName==="CANVAS")&&e.children.length===5')
    page.locator('#vBody canvas').nth(4).evaluate('e=>e.scrollIntoView()')
    page.wait_for_function(INK, arg=4)
    page.click('#vClose')
    page.wait_for_selector('#viewer', state='hidden')
    engines(page, 1)

    # Uno scorrimento iniziato sopra un file non lascia documenti aperti.
    page.evaluate(TOUCH, ['pointerdown', 'due'])
    page.wait_for_timeout(120)
    page.evaluate(TOUCH, ['pointercancel', 'due'])
    page.wait_for_function('!document.querySelector("#viewer").offsetParent')
    page.evaluate(TOUCH, ['pointerdown', 'due'])
    page.wait_for_timeout(90)
    page.evaluate("[...document.querySelectorAll('#list [data-id]')].find(e=>e.textContent.includes('due')).click()")
    page.wait_for_function(INK, arg=0)
    # Chiusura immediata, mentre il documento si sta ancora aprendo.
    page.click('#vClose')
    page.wait_for_selector('#viewer', state='hidden')
    page.evaluate(TOUCH, ['pointerdown', 'uno'])
    page.wait_for_timeout(46)
    page.evaluate("""()=>{[...document.querySelectorAll('#list [data-id]')].find(e=>e.textContent.includes('uno')).click();
      setTimeout(()=>document.querySelector('#vClose').click(),5)}""")
    page.wait_for_timeout(1800)
    assert page.locator('#viewer').is_hidden()
    assert len(page.workers) <= 1, len(page.workers)
    assert not asked, asked


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        page = browser.new_page(locale='it-IT', viewport={'width': 375, 'height': 667}, has_touch=True)
        asked = []

        def route(r):
            url = r.request.url
            if url.startswith(URL + 'vendor/pdfjs'):
                r.fulfill(path=HTML.parent / url[len(URL):], content_type='application/javascript',
                          headers={'Access-Control-Allow-Origin': '*'})
            else:
                if 'pdf' in url.lower() and not url.startswith(URL):
                    asked.append(url)
                serve(r)

        page.route('**/*', route)
        page.set_default_timeout(8000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(URL)
        ready(page)
        check_open(page, asked)
        assert not errors, errors
        print('check_pdf_open OK')
        browser.close()
