"""Continuità dei movimenti: foto dalla miniatura, sezioni, ricerca, selezione e pagine delle Impostazioni."""
import base64
import io
import json
import os
import zipfile
from regression import URL, click, load, ready, serve, sync_playwright

PHOTO = """n=>{const c=document.createElement('canvas');c.width=300;c.height=200;const x=c.getContext('2d');
  x.fillStyle=`hsl(${n*50} 70% 50%)`;x.fillRect(0,0,300,200);return c.toDataURL('image/jpeg').split(',')[1]}"""
HIDDEN = "document.querySelectorAll('#list [style*=\"visibility\"]').length"


def add_photos(page):
    page.set_input_files('#fin', [dict(name=f'f{n}.jpg', mimeType='image/jpeg',
                                       buffer=base64.b64decode(page.evaluate(PHOTO, n))) for n in range(3)])
    page.wait_for_function("document.querySelectorAll('#list .tile[data-id] img').length===3")
    page.wait_for_function("!document.querySelector('#toast').classList.contains('prog')")


def check_viewer_flow(page, moves=True):
    page.locator('#list .tile').first.click()
    page.wait_for_selector('#viewer img')
    assert page.evaluate("document.querySelector('#viewer').classList.contains('morph')") == moves
    page.wait_for_function(HIDDEN + '===0')
    click(page, '#vClose')
    page.wait_for_selector('#viewer', state='hidden')
    assert page.evaluate(HIDDEN) == 0
    assert page.locator('#viewer.morph').count() == 0


def check_flow(page):
    # Primo avvio: i pulsanti dell'invito aprono le azioni vere.
    page.click('.hero [data-hero="bNote"]')
    page.wait_for_selector('#nbody')
    page.keyboard.press('Escape')
    page.wait_for_selector('#note', state='hidden')
    add_photos(page)
    assert page.locator('.hero').count() == 0
    check_viewer_flow(page)

    # Avanti e indietro hanno versi opposti e non allargano la pagina.
    click(page, '#list .d-media')
    assert page.locator('#list.fwd').count() == 1
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.click('#bHome')
    assert page.locator('#list.back').count() == 1
    for opener, title in [('#bCal', 'Calendario'), ('#bArc', 'Archiviati')]:
        click(page, opener)
        assert page.inner_text('.ttl2') == title and page.locator('.hb').is_hidden()
        page.click('#bHome')
        assert page.inner_text('.ttl2') == 'Archivio' and page.locator('.hb').is_visible()

    # La copia della capsula sparisce e il pulsante vero torna visibile, anche chiudendo subito.
    page.click('#bSearch')
    page.keyboard.press('Escape')
    page.wait_for_selector('#search', state='hidden')
    page.wait_for_selector('.pillfly', state='detached')
    assert page.locator('#bSearch').is_visible()

    page.locator('#list .tile').first.press('Space')
    page.click('#sAll')
    assert page.inner_text('#sCount') == '3 scelti' and page.inner_text('#sAll') == 'Nessuno'
    page.click('#sAll')
    assert page.inner_text('#sAll') == 'Tutti'
    page.click('#sCancel')

    # Un solo materiale per tutto ciò che sta sopra la pagina.
    tints = page.evaluate("""()=>['#bNote','#selbar','#sMenu','#search .ss','#note .ss','#settings','#pArchive','#custom','#toast','#noteAttMenu','#healthDialog','#pdfTools']
      .map(s=>getComputedStyle(document.querySelector(s)).backgroundColor)""")
    assert len(set(tints)) == 1 and '0.72' in tints[0], tints
    cards = page.evaluate("[...document.querySelectorAll('#list .dcard')].map(x=>getComputedStyle(x).backgroundColor)")
    assert set(cards) == {'rgba(0, 0, 0, 0)'}, cards      # i riquadri stanno sulla pagina, il resto ha il fondo pieno
    solid = page.evaluate("[...document.querySelectorAll('.dlg-no')].map(x=>getComputedStyle(x).backgroundColor)")
    assert solid and 'rgba(0, 0, 0, 0)' not in solid, solid

    # Sotto una sottopagina la prima schermata sparisce; chiudendo torna.
    opacity = "getComputedStyle(document.querySelector('#settings')).opacity"
    page.click('#bSet')
    page.wait_for_selector('#settings.on')
    for opener in ['#bArchiveSet', '#bCustom']:
        click(page, opener)
        page.wait_for_function(opacity + "==='0'")
        page.keyboard.press('Escape')
        page.wait_for_function(opacity + "==='1'")
    assert page.locator('#wCreate').is_visible()
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    click(page, '#setDone')

    # Con i movimenti ridotti si apre e si chiude senza spostamenti.
    page.evaluate("document.documentElement.classList.add('rm')")
    check_viewer_flow(page, moves=False)
    page.click('#bSearch')
    assert page.locator('.pillfly').count() == 0



def check_gestures(page):
    """Gesti che si contendono lo stesso dito: chip di Cerca, righe scoperte, secondo dito, menu della selezione."""
    page.evaluate("""async()=>{
      const db=await new Promise(r=>{let q=indexedDB.open('archivio');q.onsuccess=()=>r(q.result)});
      const tx=db.transaction(['items'],'readwrite'),now=Date.now();
      for(const [n,kind] of ['note','note','pdf','text','doc','image','video'].entries())
        tx.objectStore('items').put({id:'g'+n,kind,name:'g'+n,body:'Gesto '+n,size:1,addedAt:now,...(n?{}:{rem:{at:now}})});
      await new Promise(ok=>tx.oncomplete=ok);db.close()
    }""")
    page.reload()
    ready(page)
    page.evaluate("""()=>{
      const wait=ms=>new Promise(r=>setTimeout(r,ms));
      window.pointer=(el,type,x,y,id=5)=>el.dispatchEvent(new PointerEvent(type,{pointerId:id,pointerType:'touch',clientX:x,clientY:y,bubbles:true}));
      window.touch=(el,type,pts)=>el.dispatchEvent(new TouchEvent(type,{touches:pts.map(([x,y],i)=>new Touch({identifier:i,target:el,clientX:x,clientY:y})),bubbles:true,cancelable:true}));
      window.swipe=async(el,from,to,y=400)=>{
        pointer(el,'pointerdown',from,y);touch(el,'touchstart',[[from,y]]);
        for(let i=1;i<=10;i++){const x=from+(to-from)*i/10;pointer(el,'pointermove',x,y);touch(el,'touchmove',[[x,y]])}
        pointer(el,'pointerup',to,y);touch(el,'touchend',[]);await wait(500)
      }
    }""")
    # Riportare indietro i chip di Cerca non chiude la ricerca; dai risultati invece sì.
    page.click('#bSearch')
    page.evaluate("document.activeElement.blur()")
    page.evaluate("swipe(document.querySelector('#quickFilters .qf'),150,310)")
    assert page.locator('#search').is_visible()
    page.evaluate("swipe(document.querySelector('#sres .slabel'),150,310)")
    page.wait_for_selector('#search', state='hidden')
    # Un promemoria scoperto si richiude senza uscire dal calendario.
    click(page, '#bCal')
    for start, end, opened in [(300, 200, 1), (200, 340, 0)]:
        page.evaluate("([a,b])=>swipe(document.querySelector('#list .rsw .rbody'),a,b)", [start, end])
        assert page.inner_text('.ttl2') == 'Calendario' and page.locator('#list .rsw.open').count() == opened
    click(page, '#bHome')
    # Un secondo dito rimette a posto la riga trascinata.
    click(page, '#list .d-all')
    assert page.evaluate("""()=>{
      const [a,b]=document.querySelectorAll('#list .swr .row');
      pointer(a,'pointerdown',200,300);pointer(a,'pointermove',120,300);
      const moved=a.style.transform;pointer(b,'pointerdown',200,380,6);
      pointer(b,'pointerup',200,380,6);pointer(a,'pointerup',120,300);
      return [!!moved,a.style.transform,a.closest('.swr').classList.contains('drag')]
    }""") == [True, '', False]
    # Annullare «Sposta in cartella» conserva la selezione.
    page.locator('#list .row').first.press('Space')
    page.click('#sMore')
    page.click('#sFold')
    page.click('#fNo')
    page.wait_for_selector('#fdlg', state='hidden')
    assert page.locator('#selbar').is_visible() and page.inner_text('#sCount') == '1 scelto'
    page.click('#sCancel')
    click(page, '#bHome')
    # Il ritorno interrotto dalle Impostazioni non lascia attiva la vista sottostante.
    page.click('#bSet')
    page.wait_for_selector('#settings.on')
    assert page.evaluate("""()=>{
      const el=document.querySelector('#settings'),peek=()=>document.body.classList.contains('peek');
      touch(el,'touchstart',[[10,300]]);touch(el,'touchmove',[[60,300]]);const on=peek();
      touch(el,'touchmove',[[60,300],[200,300]]);touch(el,'touchend',[]);return [on,peek(),el.style.transform]
    }""") == [True, False, '']
    click(page, '#setDone')


def check_long_list(browser):
    # Le righe fuori schermo non si disegnano, ma occupano l'altezza vera: nessun salto, anche cambiando il testo.
    page = browser.new_page(viewport={'width': 375, 'height': 667})
    page.route('**/*', serve)
    page.goto(URL)
    ready(page)
    records = [dict(id=f'n{i}', kind='note', body=f'Nota {i}', addedAt=1.7e12, modAt=1) for i in range(300)]
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, 'w') as z:
        z.writestr('_archivio/archivio.json', json.dumps(dict(v=2, at=10, items=records)))
    load(page, dict(name='note.zip', mimeType='application/zip', buffer=stream.getvalue()))
    click(page, '.d-note')
    page.wait_for_function("document.querySelectorAll('#list .group>.swr').length===300")
    heights = """async()=>{
      const two=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));await two();
      const rows=[...document.querySelectorAll('#list .group>.swr')],off=rows.at(-1),h=()=>off.getBoundingClientRect().height;
      const lazy=getComputedStyle(off).contentVisibility,before=h();
      off.style.contentVisibility='visible';const real=h();off.style.contentVisibility='';return [lazy,before,real]
    }"""
    lazy, before, small = page.evaluate(heights)
    assert lazy == 'auto' and abs(before - small) < .1, (lazy, before, small)
    click(page, '#bSet')
    click(page, '#bInfoSet')
    click(page, '#pInfo .seg[data-k="text"] [data-v="1.2"]')
    _, before, large = page.evaluate(heights)
    assert large > small and abs(before - large) < .1, (small, before, large)
    page.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        page = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
        page.route('**/*', serve)
        page.set_default_timeout(8000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(URL)
        ready(page)
        check_flow(page)
        page.evaluate("document.documentElement.classList.remove('rm')")
        page.keyboard.press('Escape')
        page.wait_for_selector('#search', state='hidden')
        check_gestures(page)
        check_long_list(browser)
        assert not errors, errors
        print('check_flow OK')
        browser.close()
