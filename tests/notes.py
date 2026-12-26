"""Verifiche locali di editor, checklist, versioni e audio con microfono simulato."""
import os

from playwright.sync_api import sync_playwright
from regression import URL, click, items, ready, serve, new_note


def check_rich(page):
    page.evaluate("localStorage.setItem('archivio.features', JSON.stringify({notes:true}))")
    page.reload()
    ready(page)
    new_note(page)
    # La barra di lettura (Modifica) compare solo leggendo.
    assert page.locator('.nbar').is_hidden()
    page.fill('#nbody', 'Pranzo\nPane')
    page.click('[data-action="task"]')
    assert page.input_value('#nbody') == 'Pranzo\n- [ ] Pane'
    page.press('#nbody', 'Enter')
    assert page.input_value('#nbody').endswith('Pane\n- [ ] ')
    page.press('#nbody', 'Enter')
    assert page.input_value('#nbody').endswith('Pane\n')
    page.fill('#nbody', 'Pranzo\n- [ ] Pane\n**Frutta** e ==tè==\n| 1 | <img> |')
    click(page, '#nDone')
    page.wait_for_selector('#note', state='hidden')
    click(page, '#list [data-note]')
    assert page.locator('.nbar').is_visible()
    assert page.inner_text('#nview strong') == 'Frutta'
    assert page.inner_text('#nview mark') == 'tè'
    assert page.locator('#nview td').count() == 2
    assert not page.locator('#nview img').count()
    page.check('#nview [data-task]')
    click(page, '#nClose')
    page.wait_for_selector('#note', state='hidden')
    item = items(page)[0]
    assert '- [x] Pane' in item['body']
    assert '- [ ] Pane' in item['history'][0]['body']
    page.reload()
    ready(page)
    click(page, '#list [data-note]')
    assert page.is_checked('#nview [data-task]')
    click(page, '#nEdit')
    page.click('[data-action="history"]')
    page.click('#noteContent summary')
    page.click('[data-restore="0"]')
    click(page, '#nDone')
    page.wait_for_selector('#note', state='hidden')
    assert '- [ ] Pane' in items(page)[0]['body']
    assert '- [x] Pane' in items(page)[0]['history'][0]['body']
    new_note(page)
    page.click('[data-action="models"]')
    page.click('#noteContent .model')
    assert '- [ ] Pane' in page.input_value('#nbody')
    page.click('#nVoice')
    page.wait_for_selector('#noteContent button:text("Ferma")')
    page.wait_for_timeout(450)  # consenti al microfono simulato di produrre un campione
    page.click('#noteContent button:text("Ferma")')
    page.click('#noteContent button:text("Allega audio")')
    page.wait_for_selector('#natt [data-aid]')
    # Allegato nell'angolo in basso a sinistra: raggio + margine = angolo del pannello (26 + 8 = 34),
    # stesso contorno dei pulsanti tondi; la X è concentrica con l'angolo dell'allegato (12 + 14 = 26).
    page.wait_for_function("()=>![...document.querySelectorAll('#note .ss, #natt .ach')].some(el=>el.getAnimations().length)")
    att = page.evaluate("""()=>{const P=document.querySelector('#note .ss'),a=document.querySelector('#natt .ach'),x=a.querySelector('.ax');
      const p=P.getBoundingClientRect(),r=a.getBoundingClientRect(),q=x.getBoundingClientRect(),cs=el=>getComputedStyle(el);
      return {panel:parseFloat(cs(P).borderTopLeftRadius),tile:parseFloat(cs(a).borderBottomLeftRadius),left:r.left-p.left,bottom:p.bottom-r.bottom,
        x:q.height/2,xtop:q.top-r.top,xright:r.right-q.right,sqc:a.classList.contains('sqc'),ring:cs(a).boxShadow}}""")
    assert not att['sqc'] and abs(att['left'] - att['bottom']) <= .5, att
    assert abs(att['tile'] + att['left'] - att['panel']) <= .5, att
    assert abs(att['xtop'] - att['xright']) <= .5 and abs(att['x'] + att['xtop'] - att['tile']) <= .5, att
    assert att['ring'].startswith('rgba(255, 255, 255, 0.13) 0px 0px 0px 1px inset'), att
    # Anche l'estensione più lunga resta dentro l'allegato e sotto la X, sia scritta sia sopra la miniatura.
    clash = page.evaluate("""()=>{const a=document.querySelector('#natt .ach'),b=a.querySelector('[data-aid]'),was=b.innerHTML,r=a.getBoundingClientRect(),x=a.querySelector('.ax').getBoundingClientRect(),bad=[];
      for(const h of ['<span class="ae">BLEND</span>','<span class="ae xs">NUMBERS</span>','<span class="ty">NUMBERS</span>']){b.innerHTML=h;const q=b.firstChild.getBoundingClientRect();if(q.top<x.bottom-.5||q.left<r.left+4||q.right>r.right-4)bad.push([h,q.top-x.bottom,q.left-r.left,r.right-q.right])}
      b.innerHTML=was;return bad}""")
    assert not clash, clash
    voice = next(i for i in items(page) if i.get('note'))
    assert voice['type'].startswith('audio/') and voice['size'] > 0
    page.evaluate("localStorage.setItem('archivio.features','{}')")
    page.reload()
    ready(page)
    # Senza strumenti di scrittura la barra sparisce, ma in lettura le liste restano liste e negli elenchi non si vedono i segni.
    click(page, '#list .row[data-note]')
    assert page.locator('#nview [data-task]').count() and '- [' not in page.inner_text('#nview')
    assert '- [' not in page.inner_text('#list') and '**' not in page.inner_text('#list')
    click(page, '#nEdit')
    assert not page.is_visible('#noteTools')


def check_preservation(page):
    page.evaluate("localStorage.setItem('archivio.features', '{}')")
    page.reload()
    ready(page)
    new_note(page)
    page.fill('#nbody', 'Prima stesura')
    page.wait_for_timeout(800)
    assert items(page)[0]['body'] == 'Prima stesura'
    page.fill('#nbody', 'Seconda stesura')
    click(page, '#nDone')
    page.wait_for_selector('#note', state='hidden')
    record = items(page)[0]
    assert record['body'] == 'Seconda stesura', record
    assert record['history'][0]['body'] == 'Prima stesura'
    new_note(page)
    page.fill('#nbody', 'Testo da recuperare')
    page.wait_for_timeout(800)
    page.fill('#nbody', '')
    click(page, '#nDone')
    page.wait_for_selector('#note', state='hidden')
    assert any(i.get('history', [{}])[0].get('body') == 'Testo da recuperare' for i in items(page))


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),
                                     args=['--use-fake-device-for-media-stream',
                                           '--use-fake-ui-for-media-stream'])
        context = browser.new_context(locale='it-IT', viewport={'width': 375, 'height': 720},
                                      has_touch=True, permissions=['microphone'])
        context.route('**/*', serve)
        tab = context.new_page()
        errors = []
        tab.on('pageerror', lambda e: errors.append(str(e)))
        tab.set_default_timeout(5000)
        tab.goto(URL)
        ready(tab)
        check_rich(tab)
        fresh = browser.new_page(locale='it-IT')
        fresh.route('**/*', serve)
        fresh.set_default_timeout(5000)
        fresh.goto(URL)
        ready(fresh)
        check_preservation(fresh)
        assert not errors, errors
        browser.close()
        print('check_rich OK')
