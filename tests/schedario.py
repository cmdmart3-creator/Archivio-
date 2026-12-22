"""Schedario: la pila dei riquadri si schiaccia, si riapre e resta apribile con un tocco."""
import json
import os

from playwright.sync_api import sync_playwright
from regression import URL, ready, serve

SEED = '''async()=>{const r=indexedDB.open('archivio');const db=await new Promise(a=>r.onsuccess=()=>a(r.result));
  const tx=db.transaction('items','readwrite');
  for(let i=0;i<40;i++)tx.objectStore('items').put({id:'x'+i,kind:i%4===3?'note':'text',body:'Nota '+i,name:'Documento '+i+'.txt',size:9000,addedAt:Date.now()-i*1e6,fav:i<4,text:'a'});
  await new Promise(a=>tx.oncomplete=a);db.close()}'''
STATE = '''()=>{const p=document.querySelector('#list>.dash'),l=p.querySelector('.lip'),c=p.querySelector('.d-file');
  return {vis:parseFloat(p.style.getPropertyValue('--vis')),ring:getComputedStyle(c.querySelector('.dglow'),'::before').animationPlayState,
    lip:Math.round(l.getBoundingClientRect().top-p.getBoundingClientRect().top),top:Math.round(p.getBoundingClientRect().top),
    head:Math.round(document.querySelector('.top').getBoundingClientRect().bottom),y:Math.round(scrollY)}}'''
OPEN, SHUT = 264, 88


def load(page, **ui):
    ui = dict(layout='schedario', glowStyle='minimal', glowMotion='normal', limits={'recent': 40}, **ui)
    page.evaluate("u=>localStorage.setItem('archivio.ui',u)", json.dumps(ui))
    page.reload()
    ready(page)
    page.evaluate('scrollTo(0,0)')
    page.wait_for_timeout(3300)


def drag(page, dy, start=20):
    box = page.locator('#list>.dash').bounding_box()
    page.mouse.move(90, box['y'] + start)
    page.mouse.down()
    page.mouse.move(90, box['y'] + start + dy, steps=8)
    page.mouse.up()


def check(page):
    load(page)
    s = page.evaluate(STATE)
    assert s['vis'] == OPEN and s['lip'] == OPEN and s['ring'] == 'paused', s
    # Icone al posto dei nomi, che restano leggibili da VoiceOver.
    assert page.locator('#list .d-cat .lico:visible').count() == 4
    assert page.get_by_role('button', name='File').first.is_visible()
    # Mentre si muove il contorno gira; poi si ferma. Schiacciata resta sotto la testata.
    page.evaluate('scrollTo(0,80)')
    page.wait_for_timeout(50)
    s = page.evaluate(STATE)
    assert SHUT < s['vis'] < OPEN and s['ring'] == 'running', s
    page.wait_for_timeout(1200)      # a metà corsa si completa da sola
    assert page.evaluate(STATE)['vis'] in (OPEN, SHUT)
    page.evaluate('scrollTo(0,900)')
    page.wait_for_timeout(1500)
    s = page.evaluate(STATE)
    assert s['vis'] == SHUT and s['ring'] == 'running' and s['top'] == s['head'] and s['y'] == 900, s
    # Tre secondi dopo l'ultimo movimento il contorno è fermo, ma ancora visibile.
    page.wait_for_timeout(900)
    assert page.evaluate(STATE)['ring'] == 'running'
    page.wait_for_timeout(1100)
    assert page.evaluate(STATE)['ring'] == 'paused'
    assert page.locator('#list .d-file>.dglow').evaluate('e=>getComputedStyle(e).visibility') == 'visible'
    # Tirata giù a metà elenco: si apre senza spostare l'elenco né aprire una sezione.
    drag(page, 180)
    page.wait_for_timeout(700)
    s = page.evaluate(STATE)
    assert s['vis'] == OPEN and s['y'] == 900 and page.locator('#bHome').is_hidden(), s
    page.evaluate('scrollTo(0,960)')
    page.wait_for_timeout(800)
    assert page.evaluate(STATE)['vis'] == SHUT
    # Un trascinamento corto torna chiuso; verso l'alto scorre la pagina.
    drag(page, 25)
    page.wait_for_timeout(600)
    assert page.evaluate(STATE)['vis'] == SHUT
    drag(page, -60, 70)
    page.wait_for_timeout(600)
    assert page.evaluate(STATE)['y'] == 1020
    # La maniglia fa lo stesso con un tocco e da tastiera.
    grip = page.locator('.lip>button')
    grip.click()
    page.wait_for_timeout(600)
    assert page.evaluate(STATE)['vis'] == OPEN and grip.get_attribute('aria-expanded') == 'true'
    grip.press('Enter')
    page.wait_for_timeout(600)
    assert page.evaluate(STATE)['vis'] == SHUT
    # Anche schiacciato, un riquadro apre la sezione con un tocco; al ritorno la Home è dov'era.
    page.locator('#list .d-file').click(position={'x': 60, 'y': 20})
    assert page.locator('.ttl2').inner_text() == 'File' and page.locator('#list>.dash').count() == 0
    page.click('#bHome')
    page.wait_for_timeout(900)
    s = page.evaluate(STATE)
    assert s['y'] == 1020 and s['vis'] == SHUT, s
    # Appena schiacciata, tirarla giù riporta la pagina all'inizio.
    page.evaluate('scrollTo(0,176)')
    page.wait_for_timeout(500)
    drag(page, 180)
    page.wait_for_timeout(1500)
    s = page.evaluate(STATE)
    assert s['vis'] == OPEN and s['y'] <= 1, s


def check_touch(page):
    # Eventi touch veri: si schiaccia scorrendo dai riquadri, si tira giù a metà elenco, si richiude scorrendo.
    load(page)
    cdp = page.context.new_cdp_session(page)

    def swipe(y, dy, steps=12):
        def send(kind, points):
            cdp.send('Input.dispatchTouchEvent', dict(type=kind, touchPoints=points))
        send('touchStart', [dict(x=100, y=y)])
        for i in range(1, steps + 1):
            send('touchMove', [dict(x=100, y=y + dy * i / steps)])
            page.wait_for_timeout(16)
        send('touchEnd', [])
        page.wait_for_timeout(1000)
        assert page.locator('#bHome').is_hidden()
        return page.evaluate(STATE)

    s = swipe(300, -200)
    assert s['vis'] == SHUT and s['y'] >= OPEN - SHUT, s
    y = swipe(600, -400)['y']
    s = swipe(90, 200)
    assert s['vis'] == OPEN and s['y'] == y, s
    s = swipe(600, -150)
    assert s['vis'] == SHUT and s['y'] > y, s


def check_variants(page):
    # Ogni combinazione di stile, numeri e riquadri: niente uscite laterali, numeri dentro i fogli.
    combos = [dict(glowStyle=g) for g in ('minimal', 'free')]
    combos += [dict(num=n) for n in ('jer', 'tiny', 'dot', 'round', 'outfit')]
    combos += [dict(dash=d) for d in (dict(all=False), dict(folder=False), dict(media=False, file=False, note=False),
                                      dict(media=False, file=False, note=False, folder=False))]
    for combo in combos:
        ui = dict(layout='schedario', limits={'recent': 40}, **combo)
        page.evaluate("u=>localStorage.setItem('archivio.ui',u)", json.dumps(ui))
        page.reload()
        ready(page)
        for y in (0, 700):
            page.evaluate('y=>scrollTo(0,y)', y)
            page.wait_for_timeout(700)
            bad = page.evaluate('''()=>{const d=document.querySelector('#list>.dash'),lip=d.querySelector('.lip').getBoundingClientRect().top;
              const out=[...d.querySelectorAll('.d-cat')].filter(c=>{const a=c.getBoundingClientRect(),n=c.querySelector('.num').getBoundingClientRect(),i=c.querySelector('.lico').getBoundingClientRect();
                const over=!(n.left>=i.right-1||n.top>=i.bottom-3);const s=c.querySelector('.sub'),b=s.getBoundingClientRect();if(+getComputedStyle(s).opacity&&(b.left<i.right||b.bottom>n.top+6))return true;if(scrollY>600&&c.offsetWidth>100&&Math.abs(a.right-18-n.right)>3)return true;return n.right>a.right||n.left<a.left||n.bottom>lip+3||over}).map(c=>c.className);
              return out.length||document.documentElement.scrollWidth>innerWidth?out.concat(document.documentElement.scrollWidth):0}''')
            assert not bad, (combo, y, bad)
    # Senza contenuti sotto i riquadri non c'è niente da schiacciare.
    home = {k: False for k in ('due', 'soon', 'quick', 'loose', 'resume', 'favorites', 'photos', 'recent')}
    load(page, home=home)
    assert page.locator('.drawer').count() == 0 and page.locator('.lip').is_hidden()
    assert page.locator('#list>.dash').evaluate('e=>getComputedStyle(e).position') != 'sticky'
    # Con sezioni prima dei riquadri la pila si ferma sotto la testata e poi si schiaccia.
    load(page, home=dict(rev=136, order=['favorites', 'cards', 'recent']))
    page.evaluate('scrollTo(0,120)')
    page.wait_for_timeout(500)
    s = page.evaluate(STATE)
    assert s['vis'] == OPEN and s['top'] > s['head'], s
    page.evaluate('scrollTo(0,900)')
    page.wait_for_timeout(700)
    s = page.evaluate(STATE)
    assert s['vis'] == SHUT and s['top'] == s['head'], s
    # Cambiare disposizione dalle Impostazioni non richiede una ricarica.
    load(page)
    page.click('#bSet')
    page.click('#bCustom')
    assert page.locator('#cSchedNote').is_visible()
    page.locator('.seg[data-k="layout"] [data-v="classic"]').click()
    assert page.locator('.drawer').count() == 0
    page.locator('.seg[data-k="layout"] [data-v="schedario"]').click()
    assert page.locator('.drawer').count() == 1


def check_neon(page):
    # Neon: luce della ricerca sullo sfondo, accesa muovendo la Home o tornandoci, mai dentro i riquadri.
    ui = dict(layout='schedario', glowStyle='original', glowMotion='normal', limits={'recent': 40})
    page.evaluate("u=>localStorage.setItem('archivio.ui',u)", json.dumps(ui))
    page.reload()
    ready(page)
    lit = """()=>['.homeair','.pileair'].map(s=>getComputedStyle(document.querySelector(s)).visibility==='visible')"""

    def on(why):
        page.wait_for_timeout(150)
        assert page.evaluate(lit) == [True, True], why

    def off(why):
        page.wait_for_timeout(3400)
        assert page.evaluate(lit) == [False, False], why

    off('avvio')
    assert page.locator('#list .d-file>.dglow').is_hidden()
    page.evaluate('scrollTo(0,400)')
    on('scorrimento')
    # Dietro la testata la luce arriva ai bordi dello schermo, senza tagli.
    clip = page.evaluate("getComputedStyle(document.querySelector('#list>.dash')).clipPath")
    assert 'calc(50% - 195px)' in clip, clip
    # La luce non intercetta i tocchi e sta sotto la barra.
    assert page.evaluate("document.elementFromPoint(195,800).closest('#mainbar')!==null")
    off('fine scorrimento')
    page.click('#bSet')
    page.wait_for_timeout(300)
    page.click('#setDone')
    on('impostazioni')
    off('impostazioni')
    page.locator('#list .d-file').click(position={'x': 60, 'y': 20})
    page.click('#bHome')
    on('sezione')
    off('sezione')
    page.locator('.drawer .fcard').first.click()
    page.wait_for_timeout(500)
    page.keyboard.press('Escape')
    page.wait_for_function("!document.body.classList.contains('ovopen')")
    on('file')


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        errors = []

        def new(**kw):
            context = browser.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, **kw)
            context.route('**/*', serve)
            page = context.new_page()
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(URL)
            ready(page)
            page.evaluate(SEED)
            return page

        page = new(reduced_motion='no-preference')
        check(page)
        print('check_schedario OK')
        check_variants(page)
        print('check_schedario_variants OK')
        check_neon(new(reduced_motion='no-preference'))
        print('check_schedario_neon OK')
        page = new(reduced_motion='no-preference', is_mobile=True)
        check_touch(page)
        print('check_schedario_touch OK')
        # Movimento ridotto: la pila funziona, senza contorno che gira né scorrimenti animati.
        page = new(reduced_motion='reduce')
        load(page)
        page.evaluate('scrollTo(0,900)')
        page.wait_for_timeout(60)
        s = page.evaluate(STATE)
        assert s['vis'] == SHUT and s['ring'] == 'paused', s
        print('check_schedario_reduced OK')
        assert not errors, errors
        browser.close()


if __name__ == '__main__':
    main()
