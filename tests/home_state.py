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
    assert page.text_content('#sCount') == '2 scelti'
    click(page, '#bSet')
    click(page, '#bCustom')
    open_custom_panel(page, 'sections')
    # v204: quanti elementi mostrare non si sceglie più, neanche con una scelta già salvata.
    assert page.locator('#custom select').count() == 0
    click(page, '#home-photos')
    # La foto rimane visibile in Riprendi finché non viene nascosta anche quella sezione.
    assert page.text_content('#sCount') == '2 scelti'
    click(page, '#home-resume')
    # Senza Media recenti le foto stanno in Aggiunti di recente.
    assert page.text_content('#sCount') == '2 scelti'
    click(page, '#home-recent')
    assert page.text_content('#sCount') == 'Seleziona'
    check_shut(page)
    assert not errors, errors


def check_shut(page):
    """v198: il titolo chiude e riapre il suo elenco, anche da tastiera e dopo una nuova apertura."""
    page.evaluate("""()=>{
      localStorage.setItem('archivio.ui',JSON.stringify({homev:180,home:{resume:true,photos:true}}));
      localStorage.setItem('archivio.resume','["foto"]')
    }""")
    page.reload()
    ready(page)
    page.wait_for_function("!document.querySelector('#list').matches('.enter')")   # posizioni ferme
    for key, inside in (('resume', '.favs'), ('photos', '.pstrip'), ('recent', '.group')):
        head, body = page.locator(f'#list [data-shut="{key}"]'), page.locator(f'#list>.drawer>.hsec>{inside}')
        assert head.get_attribute('aria-expanded') == 'true' and body.count() == 1, key
        y = head.bounding_box()['y']
        head.click()
        assert head.get_attribute('aria-expanded') == 'false' and body.count() == 0, key
        assert page.evaluate('document.activeElement.dataset.shut') == key
        page.wait_for_timeout(350)
        assert abs(head.bounding_box()['y'] - y) < 1, key
    page.reload()
    ready(page)
    assert page.locator('#list .hh').count() == 3
    assert page.locator('#list :is(.favs,.pstrip,.group)').count() == 0
    for key in ('resume', 'photos', 'recent'):
        page.locator(f'#list [data-shut="{key}"]').press('Enter')
    assert page.locator('#list :is(.favs,.pstrip,.group)').count() == 3
    # Tutto resta un collegamento a sé.
    page.click('#list .more[data-f2="every"]')
    assert page.locator('.ttl2').inner_text() == 'Tutto'


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        page = browser.new_page(locale='it-IT', viewport={'width': 390, 'height': 844}, has_touch=True)
        page.route('**/*', serve)
        page.set_default_timeout(7000)
        check_home_state(page)
        browser.close()
        print('check_home_state OK')
