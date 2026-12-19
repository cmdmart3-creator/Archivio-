"""Verifica di ricerca avanzata e regole Smart con dati locali."""
from regression import URL, ready, serve, click, sync_playwright, os


def check_filters(page):
    page.evaluate("""async()=>{
      localStorage.setItem('archivio.features',JSON.stringify({smartRules:true,search:true}));
      const db=await new Promise(r=>{let q=indexedDB.open('archivio');q.onsuccess=()=>r(q.result)});
      const tx=db.transaction(['items'],'readwrite'), store=tx.objectStore('items');
      const now=Date.now(), date=new Date(2025,2,30,23,59,59).getTime();
      for(const row of [
        {id:'a',kind:'note',body:'Casa',addedAt:now},
        {id:'b',kind:'text',name:'Casa.txt',addedAt:date,size:1048576,fav:1},
        {id:'c',kind:'text',name:'Casa grande.txt',addedAt:date+1000,size:2097152},
        {id:'d',kind:'text',name:'Altro.txt',addedAt:date,size:3145728}
      ])store.put(row);
      await new Promise((ok,fail)=>{tx.oncomplete=ok;tx.onabort=fail});db.close()
    }""")
    page.reload()
    ready(page)
    click(page, '#bSearch')
    click(page, '#toggleFilters')
    page.fill('#searchRange [data-rule="from"]', '2025-03-30')
    page.fill('#searchRange [data-rule="to"]', '2025-03-30')
    click(page, '#applyFilters')
    assert page.locator('#sres [data-id]').count() == 2
    page.fill('#sq', 'casa')
    assert page.locator('#sres [data-id="b"]').count() == 1
    click(page, '#toggleFilters')
    page.fill('#searchRange [data-rule="max"]', '0.5')
    click(page, '#applyFilters')
    assert page.locator('#sres .slabel').inner_text() == 'Nessun risultato'
    click(page, '#clearFilters')
    assert page.locator('#sres .slabel').inner_text() == '3 risultati'
    click(page, '#toggleFilters')
    page.select_option('#searchRange [data-rule="days"]', '7')
    click(page, '#applyFilters')
    assert page.locator('#sres [data-note="a"]').count() == 1
    click(page, '#sx')
    page.wait_for_selector('#search', state='hidden')
    click(page, '[data-f2="folders"]')
    click(page, '#bAdd')
    click(page, '[data-kind="smart"]')
    page.fill('#fIn', 'File grandi')
    page.click('#smartAdvanced summary')
    page.fill('#smartRange [data-rule="min"]', '1')
    page.fill('#smartRange [data-rule="max"]', '0.5')
    click(page, '#fOk')
    assert page.locator('#smartError').is_visible()
    page.fill('#smartRange [data-rule="max"]', '2')
    page.fill('#smartRange [data-rule="to"]', '2025-03-30')
    click(page, '#fOk')
    page.wait_for_selector('[data-links]')
    assert page.locator('#list [data-id]').count() == 1
    assert page.locator('#list [data-id="b"]').count() == 1
    # Restoring a rule match clears the exclusion without pinning the file.
    click(page, '[data-links]')
    assert page.locator('#linkOptions label:has([data-link="b"]) small').inner_text() == 'Regola'
    click(page, '[data-link="b"]')
    click(page, '#linkSave')
    page.wait_for_selector('#list [data-id="b"]', state='detached')
    # Reopen before the browser delivers the previous asynchronous close event.
    page.evaluate('''()=>{
      document.querySelector('[data-links]').click();
      document.querySelector('#linksDlg').dispatchEvent(new Event('close'))
    }''')
    click(page, '[data-link="b"]')
    click(page, '#linkSave')
    page.wait_for_selector('#list [data-id="b"]')
    click(page, '[data-fedit]')
    page.fill('#smartQuery', 'Altro')
    click(page, '#fOk')
    assert not page.locator('#list [data-id]').count()
    click(page, '[data-fedit]')
    page.fill('#smartQuery', '')
    # Simulate another tab writing before the storage event has arrived.
    page.evaluate("""()=>{
      const key='archivio.folders',data=JSON.parse(localStorage.getItem(key));
      data.push({id:'other',name:'Zeta',c:'sky'});
      localStorage.setItem(key,JSON.stringify(data))
    }""")
    click(page, '#fOk')
    assert page.evaluate("JSON.parse(localStorage.getItem('archivio.folders')).some(f=>f.id==='other')")
    page.evaluate("localStorage.setItem('archivio.features','{}')")
    page.reload()
    ready(page)
    click(page, '[data-f2="folders"]')
    click(page, '[data-fopen]')
    assert page.locator('#list [data-id]').count() == 1
    click(page, '[data-fedit]')
    assert page.locator('#smartAdvanced').is_hidden()
    page.check('#smartFav')
    page.fill('#fIn', 'Archivio')
    click(page, '#fOk')
    assert page.locator('#list [data-id]').count() == 1
    page.reload()
    ready(page)
    click(page, '[data-f2="folders"]')
    click(page, '[data-fopen]')
    assert 'Preferiti' in page.inner_text('.smart-info')
    click(page, '[data-fedit]')
    assert page.is_checked('#smartFav')
    click(page, '#fNo')
    click(page, '#bSearch')
    assert page.locator('#searchTools').is_hidden()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        context = browser.new_context(viewport={'width': 320, 'height': 655},
                                      timezone_id='Europe/Rome', has_touch=True)
        context.route('**/*', serve)
        tab = context.new_page()
        tab.on('pageerror', lambda e: print(e))
        tab.set_default_timeout(5000)
        tab.goto(URL)
        ready(tab)
        check_filters(tab)
        browser.close()
        print('check_filters OK')
