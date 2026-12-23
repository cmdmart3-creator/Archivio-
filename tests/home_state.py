"""Verifica selezione e visore con una Home personalizzata e preferenze pregresse."""
import os
from regression import URL, ready, serve, click, open_custom_panel, sync_playwright


def check_home_state(page):
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(URL)
    ready(page)
    page.evaluate("""async () => {
      const req=indexedDB.open('archivio');
      const db=await new Promise(resolve=>req.onsuccess=()=>resolve(req.result));
      const tx=db.transaction(['items','blobs'],'readwrite');
      for(const [id,kind] of [['doc','text'],['foto','image']]){
        tx.objectStore('items').put({id,kind,name:id,addedAt:1,size:1});
        tx.objectStore('blobs').put(new Blob(['x']),id);
      }
      await new Promise((ok,fail)=>{tx.oncomplete=ok;tx.onabort=()=>fail(tx.error)});
      db.close();
      localStorage.setItem('archivio.ui',JSON.stringify({
          home:{order:['recent','photos'],resume:true},
          limits:{recent:7},cols:[5],text:'1.1',c:{file:'sky',media:'inesistente'}
      }));
      localStorage.setItem('archivio.resume',JSON.stringify(['foto','foto']));
    }""")
    page.reload()
    ready(page)
    assert page.locator('#list .favs [data-id="foto"]').count() == 1
    assert page.evaluate("document.documentElement.style.getPropertyValue('--cols')") == '3'
    assert page.evaluate("document.documentElement.style.getPropertyValue('--tz')") == '1.1'
    page.click('#list .row[data-id="doc"]')
    page.wait_for_selector('#viewer')
    assert page.inner_text('#vInfo').startswith('1 di 2')
    page.click('#vClose')
    page.wait_for_selector('#viewer', state='hidden')
    page.locator('#list .row[data-id="doc"]').press('Space')
    click(page, '#sAll')
    assert page.inner_text('#sCount') == '2 scelti'
    click(page, '#bSet')
    click(page, '#bCustom')
    open_custom_panel(page, 'sections')
    assert page.input_value('select[data-count="recent"]') == '7'
    click(page, '#home-photos')
    # La foto rimane visibile in Riprendi finché non viene nascosta anche quella sezione.
    assert page.inner_text('#sCount') == '2 scelti'
    click(page, '#home-resume')
    # Senza Media recenti le foto stanno in Aggiunti di recente.
    assert page.inner_text('#sCount') == '2 scelti'
    page.select_option('select[data-count="recent"]', '1')
    assert page.inner_text('#sCount') == '1 scelto'
    assert page.locator('#list .row.sel[data-id="doc"]').count() == 1
    assert not errors, errors


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        page = browser.new_page(viewport={'width': 390, 'height': 844}, has_touch=True)
        page.route('**/*', serve)
        page.set_default_timeout(7000)
        check_home_state(page)
        browser.close()
        print('check_home_state OK')
