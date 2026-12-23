"""Schedario: a riposo una riga di numeri; scorrendo si stringe, tirata giù o con la maniglia mostra i dettagli."""
import json
import os

from playwright.sync_api import sync_playwright
from regression import URL, ready, serve

SEED = '''async()=>{const r=indexedDB.open('archivio');const db=await new Promise(a=>r.onsuccess=()=>a(r.result));
  const tx=db.transaction('items','readwrite');
  for(let i=0;i<40;i++)tx.objectStore('items').put({id:'x'+i,kind:i%4===3?'note':'text',body:'Nota '+i,name:'Documento '+i+'.txt',size:9000,addedAt:Date.now()-i*1e6,fav:i<4,text:'a'});
  await new Promise(a=>tx.oncomplete=a);db.close()}'''
STATE = '''()=>{const p=document.querySelector('#list>.dash'),l=p.querySelector('.lip');
  return {vis:Math.round((l.getBoundingClientRect().top-p.getBoundingClientRect().top)*10)/10,
    lip:Math.round(l.getBoundingClientRect().top-p.getBoundingClientRect().top),top:Math.round(p.getBoundingClientRect().top),
    head:Math.round(document.querySelector('.top').getBoundingClientRect().bottom),y:Math.round(scrollY)}}'''
OPEN, SHUT, FULL = 86, 46, 268


def load(page, **ui):
    ui = dict(limits={'recent': 40}, **ui)
    page.evaluate("u=>localStorage.setItem('archivio.ui',u)", json.dumps(ui))
    page.reload()
    ready(page)
    page.evaluate('scrollTo(0,0)')
    page.wait_for_timeout(300)


def drag(page, dy, start=20):
    box = page.locator('#list>.dash').bounding_box()
    page.mouse.move(90, box['y'] + start)
    page.mouse.down()
    page.mouse.move(90, box['y'] + start + dy, steps=8)
    page.mouse.up()


def check(page):
    load(page)
    s = page.evaluate(STATE)
    assert s['vis'] == OPEN and s['lip'] == OPEN, s
    # Il nome in ogni riquadro, senza simbolo.
    assert page.locator('#list .d-cat .dhead svg').count() == 0
    assert page.locator('#list .d-cat .lbl').all_inner_texts() == ['Foto', 'File', 'Note', 'Cartelle']
    assert page.get_by_role('button', name='File').first.is_visible()
    # Una riga sola: stessi numeri alla stessa altezza, dettagli e totale nascosti, niente che esca di lato.
    tops = page.locator('#list .d-cat .num').evaluate_all('l=>l.map(e=>Math.round(e.getBoundingClientRect().top))')
    assert len(set(tops)) == 1 and page.locator('#list .d-all').is_hidden() and page.locator('#list .d-cat .sub').first.is_hidden()
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    # Un tocco sulla maniglia apre la griglia e spinge giù i contenuti; un altro la richiude.
    below = "document.querySelector('.drawer').getBoundingClientRect().top"
    at = page.evaluate(below)
    page.click('.lip>button')
    page.wait_for_timeout(600)
    assert page.evaluate(STATE)['vis'] == FULL and page.locator('#list .d-all').is_visible() and page.locator('#list .d-file .sub').is_visible()
    assert abs(page.evaluate(below) - at - FULL + OPEN) < 1
    page.click('.lip>button')
    page.wait_for_timeout(600)
    assert page.evaluate(STATE)['vis'] == OPEN and abs(page.evaluate(below) - at) < 1
    # Dall'inizio si può anche tirare giù con il dito.
    drag(page, 180)
    page.wait_for_timeout(600)
    assert page.evaluate(STATE)['vis'] == FULL and page.locator('#bHome').is_hidden()
    page.evaluate('scrollTo(0,30)')
    page.wait_for_timeout(900)
    assert page.evaluate(STATE)['vis'] <= OPEN
    # Scorrendo si schiaccia e resta sotto la testata.
    page.evaluate('scrollTo(0,0)')
    page.wait_for_timeout(700)
    page.evaluate("dispatchEvent(new Event('touchstart'))")
    page.evaluate('scrollTo(0,20)')
    page.wait_for_timeout(400)
    s = page.evaluate(STATE)
    assert SHUT < s['vis'] < OPEN, s
    page.evaluate("dispatchEvent(new Event('touchend'))")
    page.wait_for_timeout(1200)      # a metà corsa si completa da sola
    assert page.evaluate(STATE)['vis'] in (OPEN, SHUT)
    page.evaluate('scrollTo(0,900)')
    page.wait_for_timeout(1500)
    s = page.evaluate(STATE)
    assert s['vis'] == SHUT and s['top'] == s['head'] and s['y'] == 900, s
    # Il velo sfoca ciò che scorre sotto i numeri, senza schede, e lascia toccare l'elenco appena più in basso.
    pane = page.evaluate('''()=>{const p=document.querySelector('#list>.dash>.pane'),c=getComputedStyle(p),b=p.getBoundingClientRect();
      return [c.backdropFilter.includes('blur'),getComputedStyle(document.querySelector('#list .d-file')).backgroundColor,!!document.elementFromPoint(195,p.parentElement.getBoundingClientRect().top+140).closest('.drawer')]}''')
    assert pane == [True, 'rgba(0, 0, 0, 0)', True], pane
    # Il velo cresce poco alla volta con la chiusura: nessuno stacco nello sfondo appena si comincia a scorrere.
    page.evaluate("dispatchEvent(new Event('touchstart'))")
    veil = []
    for y in (0, 2, 10, 20, 30, 40, 900):
        page.evaluate('y=>scrollTo(0,y)', y)
        page.wait_for_timeout(500)
        veil.append(page.evaluate('''()=>{const p=document.querySelector('#list>.dash>.pane'),v=getComputedStyle(p,'::before'),h=getComputedStyle(document.querySelector('.top'),'::before');
          return [getComputedStyle(p).display==='none'?0:+v.opacity,+h.opacity]}'''))
    page.evaluate("dispatchEvent(new Event('touchend'))")
    page.wait_for_timeout(300)
    assert veil[0] == [0, 1] and veil[1][0] < .05 and veil[-1] == [1, 0], veil
    assert all(0 <= b[0] - a[0] < .4 and abs(a[0] + a[1] - 1) < .01 for a, b in zip(veil, veil[1:])), veil
    # Nel mezzo della corsa si muovono solo trasformazioni e opacità: nessuna altezza cambia, nemmeno quella del velo.
    page.evaluate("dispatchEvent(new Event('touchstart'))")
    sizes = []
    for y in (10, 20, 30):
        page.evaluate('y=>scrollTo(0,y)', y)
        page.wait_for_timeout(500)
        sizes.append(page.evaluate("[...document.querySelectorAll('#list>.dash>*')].map(e=>e.offsetHeight).join()"))
    assert len(set(sizes)) == 1, sizes
    page.evaluate("dispatchEvent(new Event('touchend'));scrollTo(0,900)")
    page.wait_for_timeout(700)
    # Tirata giù a metà elenco: si apre senza spostare l'elenco né aprire una sezione.
    drag(page, 180)
    page.wait_for_timeout(700)
    s = page.evaluate(STATE)
    assert s['vis'] == FULL and s['y'] == 900 and page.locator('#bHome').is_hidden(), s
    page.evaluate('scrollTo(0,960)')
    page.wait_for_timeout(800)
    assert page.evaluate(STATE)['vis'] == SHUT
    # Un trascinamento corto torna chiuso; verso l'alto scorre la pagina.
    drag(page, 25)
    page.wait_for_timeout(600)
    assert page.evaluate(STATE)['vis'] == SHUT
    drag(page, -30, 40)
    page.wait_for_timeout(600)
    assert page.evaluate(STATE)['y'] == 990
    # La maniglia fa lo stesso con un tocco e da tastiera.
    grip = page.locator('.lip>button')
    grip.click()
    page.wait_for_timeout(600)
    assert page.evaluate(STATE)['vis'] == FULL and grip.get_attribute('aria-expanded') == 'true'
    grip.press('Enter')
    page.wait_for_timeout(600)
    assert page.evaluate(STATE)['vis'] == SHUT
    # Anche schiacciato, un riquadro apre la sezione con un tocco; al ritorno la Home è dov'era.
    page.locator('#list .d-file').click(position={'x': 30, 'y': 20})
    assert page.locator('.ttl2').inner_text() == 'File' and page.locator('#list>.dash').count() == 0
    page.click('#bHome')
    page.wait_for_timeout(900)
    s = page.evaluate(STATE)
    assert s['y'] == 990 and s['vis'] == SHUT, s
    # Appena schiacciata, tirarla giù riporta la pagina all'inizio.
    page.evaluate('scrollTo(0,40)')
    page.wait_for_timeout(500)
    drag(page, 180)
    page.wait_for_timeout(1500)
    s = page.evaluate(STATE)
    assert s['vis'] == FULL and s['y'] <= 1, s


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
    assert s['vis'] == FULL and s['y'] == y, s
    s = swipe(600, -150)
    assert s['vis'] == SHUT and s['y'] > y, s


def check_variants(page):
    # Ogni combinazione di numeri e riquadri: niente uscite laterali, numeri dentro i fogli.
    combos = [dict(num=n) for n in ('jer', 'tiny', 'dot', 'round', 'outfit')]
    combos += [dict(dash=d) for d in (dict(all=False), dict(folder=False), dict(media=False, file=False, note=False),
                                      dict(media=False, file=False, note=False, folder=False))]
    for combo in combos:
        ui = dict(limits={'recent': 40}, **combo)
        page.evaluate("u=>localStorage.setItem('archivio.ui',u)", json.dumps(ui))
        page.reload()
        ready(page)
        for y in (0, 700, 'full'):
            if y == 'full':
                if not page.locator('.lip>button').is_visible():
                    continue
                page.click('.lip>button')
            else:
                page.evaluate('y=>scrollTo(0,y)', y)
            page.wait_for_timeout(700)
            bad = page.evaluate('''()=>{const d=document.querySelector('#list>.dash'),lip=d.querySelector('.lip').getBoundingClientRect().top;
              const out=[...d.querySelectorAll('.d-cat')].filter(c=>{const a=c.getBoundingClientRect(),n=c.querySelector('.num').getBoundingClientRect(),i=c.querySelector('.lbl').getBoundingClientRect();
                const over=!(n.left>=i.right-1||n.top>=i.bottom-3);const s=c.querySelector('.sub'),b=s.getBoundingClientRect();if(+getComputedStyle(s).opacity&&(b.left<n.right||b.right>innerWidth-8))return true;return n.right>a.right+1||n.left<a.left||n.bottom>Math.min(lip,a.bottom)+3||over}).map(c=>c.className);
              return out.length||document.documentElement.scrollWidth>innerWidth?out.concat(document.documentElement.scrollWidth):0}''')
            assert not bad, (combo, y, bad)
    # Senza contenuti sotto i riquadri non c'è niente da schiacciare.
    home = {k: False for k in ('due', 'soon', 'loose', 'resume', 'favorites', 'photos', 'recent')}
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
    page.wait_for_function('s=>(' + STATE + ')().vis===s', arg=SHUT)
    s = page.evaluate(STATE)
    assert s['vis'] == SHUT and s['top'] == s['head'], s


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
        page = new(reduced_motion='no-preference', is_mobile=True)
        check_touch(page)
        print('check_schedario_touch OK')
        # Movimento ridotto: la pila funziona, senza scorrimenti animati.
        page = new(reduced_motion='reduce')
        load(page)
        # Un solo salto da aperta a chiusa, fotogramma per fotogramma: nessun valore intermedio.
        seen = page.evaluate('''()=>new Promise(done=>{const p=document.querySelector('#list>.dash'),l=p.querySelector('.lip'),v=[];
          scrollTo(0,900);const f=()=>{v.push(Math.round(l.getBoundingClientRect().top-p.getBoundingClientRect().top));v.length<15?requestAnimationFrame(f):done(v)};requestAnimationFrame(f)})''')
        assert set(seen) <= {OPEN, SHUT} and seen[-1] == SHUT, seen
        print('check_schedario_reduced OK')
        assert not errors, errors
        browser.close()


if __name__ == '__main__':
    main()
