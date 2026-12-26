"""Schedario: a riposo una riga di numeri; scorrendo si stringe, tirata giù o con la maniglia mostra i dettagli."""
import json
import os

from playwright.sync_api import sync_playwright
from regression import HTML, URL, ready, serve

# In Home gli Aggiunti di recente sono 8: qui servono più righe per avere una pagina che scorre.
SOURCE = HTML.read_text()
LONG = SOURCE.replace('recent:8}[k]', 'recent:40}[k]')
assert LONG != SOURCE

SEED = '''async()=>{const r=indexedDB.open('archivio');const db=await new Promise(a=>r.onsuccess=()=>a(r.result));
  const tx=db.transaction('items','readwrite');
  for(let i=0;i<40;i++)tx.objectStore('items').put({id:'x'+i,kind:i%4===3?'note':'text',body:'Nota '+i,name:'Documento '+i+'.txt',size:9000,addedAt:Date.now()-i*1e6,fav:i<4,text:'a'});
  await new Promise(a=>tx.oncomplete=a);db.close()}'''
STATE = '''()=>{const p=document.querySelector('#list>.dash'),l=p.querySelector('.lip');
  return {vis:Math.round((l.getBoundingClientRect().top-p.getBoundingClientRect().top)*10)/10,
    lip:Math.round(l.getBoundingClientRect().top-p.getBoundingClientRect().top),top:Math.round(p.getBoundingClientRect().top),
    head:Math.round(document.querySelector('.top').getBoundingClientRect().bottom),y:Math.round(scrollY)}}'''
OPEN, SHUT, FULL = 86, 46, 268
# Scorre a passi e annota a ogni fotogramma istante, altezza visibile della pila e altezze dei pezzi.
CLOSE = '''step=>new Promise(done=>{const p=document.querySelector('#list>.dash'),l=p.querySelector('.lip'),out=[],t0=performance.now();let y=0;
  const f=()=>{const t=performance.now()-t0;
    out.push([t,Math.round((l.getBoundingClientRect().top-p.getBoundingClientRect().top)*10)/10,[...p.children].map(e=>e.offsetHeight).join()]);
    if(t>900)return done(out);if(y<80)scrollTo(0,y+=step);requestAnimationFrame(f)};requestAnimationFrame(f)})'''


def load(page, **ui):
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
    assert page.locator('#list .d-cat .lbl').all_inner_texts() == ['Media', 'File', 'Cartelle', 'Preferiti']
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
    # Appena si scorre si stringe con un movimento solo: sempre in discesa, senza salti, uguale piano o veloce.
    for step in (2, 40):
        page.evaluate('scrollTo(0,0)')
        page.wait_for_timeout(700)
        seen = page.evaluate(CLOSE, step)
        vis = [v for _, v, _ in seen]
        assert vis[0] == OPEN and vis[-1] == SHUT and all(a >= b for a, b in zip(vis, vis[1:])), vis
        assert len(set(vis)) > 4, vis
        run = [t for t, v, _ in seen if SHUT < v < OPEN]
        assert run[-1] - run[0] < 400, seen
        # Le altezze cambiano una volta sola: nel movimento il browser non ricalcola la pagina.
        assert sum(a[2] != b[2] for a, b in zip(seen, seen[1:])) == 1, seen
    # Sul confine non va avanti e indietro, e non resta mai a metà.
    page.evaluate('scrollTo(0,0)')
    page.wait_for_timeout(600)
    for y, want in ((8, OPEN), (12, SHUT), (8, SHUT), (2, OPEN)):
        page.evaluate('y=>scrollTo(0,y)', y)
        page.wait_for_timeout(500)
        assert page.evaluate(STATE)['vis'] == want, (y, want)
    page.evaluate('scrollTo(0,900)')
    page.wait_for_timeout(1500)
    s = page.evaluate(STATE)
    assert s['vis'] == SHUT and s['top'] == s['head'] and s['y'] == 900, s
    # Una copia dello sfondo copre ciò che scorre sotto i numeri, senza schede, e lascia toccare l'elenco appena più in basso.
    pane = page.evaluate('''()=>{const p=document.querySelector('#list>.dash>.pane'),c=getComputedStyle(p),b=p.getBoundingClientRect();
      return [c.backdropFilter==='none'&&p.firstElementChild.matches('.bg'),getComputedStyle(document.querySelector('#list .d-file')).backgroundColor,!!document.elementFromPoint(195,p.parentElement.getBoundingClientRect().top+140).closest('.drawer')]}''')
    assert pane == [True, 'rgba(0, 0, 0, 0)', True], pane
    # La copia sta nello stesso punto della pagina e le sue tinte sono allo stesso istante: nessuna fascia visibile.
    same = page.evaluate('''()=>{const l=[document.querySelector('body>.bg'),document.querySelector('.pane>.bg')];
      const box=l.map(e=>{const b=e.getBoundingClientRect();return [b.x,b.y,b.width,b.height].map(Math.round).join()});
      const at=l.map(e=>e.getAnimations({subtree:true}).filter(a=>a.animationName==='bgDrift').map(a=>a.currentTime));
      return [box[0]===box[1],at[0].length,at[0].every((t,i)=>Math.abs(t-at[1][i])<20)]}''')
    assert same == [True, 2, True], same
    # La copia compare e sparisce sfumando. Dalla v201 il velo della testata qui è sempre spento: sulle tinte faceva una fascia.
    veil = '''()=>{const p=document.querySelector('#list>.dash>.pane'),v=getComputedStyle(p),h=getComputedStyle(document.querySelector('.top'),'::before');
      return [getComputedStyle(p).visibility,+v.opacity,+h.opacity]}'''
    assert page.evaluate(veil) == ['visible', 1, 0]
    page.evaluate('scrollTo(0,0)')
    page.wait_for_function('()=>{const o=(' + veil + ')();return o[1]>0&&o[1]<1&&o[2]===0}')
    page.wait_for_timeout(600)
    assert page.evaluate(veil) == ['hidden', 0, 0]
    # In una sezione il velo c'è solo quando l'elenco passa sotto la testata.
    section = "+getComputedStyle(document.querySelector('.top'),'::before').opacity"
    page.locator('#list>.dash .d-file').click()
    page.wait_for_function("document.body.classList.contains('insec')")
    page.wait_for_timeout(500)
    assert page.evaluate(section) == 0
    page.evaluate('scrollTo(0,300)')
    page.wait_for_timeout(500)
    assert page.evaluate(section) == 1
    page.evaluate('scrollTo(0,0)')
    page.locator('#bHome').click()
    page.wait_for_selector('#list>.dash')
    page.wait_for_timeout(500)
    page.evaluate('scrollTo(0,900)')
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


# Fotogramma per fotogramma, da quando la Home è a schermo: altezza dei numeri, velo dietro di loro e scorrimento.
BACK = '''go=>new Promise(done=>{const out=[];eval(go);
  const f=()=>{const p=document.querySelector('#list>.dash');
    if(p&&p.isConnected)out.push([Math.round(p.querySelector('.lip').getBoundingClientRect().top-p.getBoundingClientRect().top),+getComputedStyle(p.querySelector('.pane')).opacity,Math.round(scrollY)]);
    out.length<40?requestAnimationFrame(f):done(out)};requestAnimationFrame(f)})'''


def check_back(page):
    """Tornando a una Home già scorsa i numeri sono subito stretti e coperti: i contenuti non si vedono dietro."""
    load(page)
    page.set_input_files('#fin', [dict(name=f'vero{n}.txt', mimeType='text/plain', buffer=b'testo %d' % n) for n in range(2)])
    page.wait_for_function("document.querySelectorAll('#list [data-id]').length>30&&document.querySelector('#list').textContent.includes('vero1')")
    page.wait_for_timeout(600)
    swipe = """const l=document.querySelector('#list'),ev=(k,x)=>{const t=new Touch({identifier:1,target:l,clientX:x,clientY:500});
      l.dispatchEvent(new TouchEvent(k,{bubbles:true,cancelable:true,touches:k==='touchend'?[]:[t],changedTouches:[t]}))};
      ev('touchstart',5);for(const x of [30,90,160,240])ev('touchmove',x);ev('touchend',240)"""
    for n, y in enumerate((60, 600)):
        for go in (swipe, "document.querySelector('#bHome').click()"):
            page.evaluate('y=>scrollTo(0,y)', y)
            page.wait_for_timeout(700)
            page.evaluate("document.querySelector('#list .d-file').click()")
            page.wait_for_timeout(500)
            seen = page.evaluate(BACK, go)
            assert {tuple(f) for f in seen} == {(SHUT, 1, y)}, (y, seen)
        # Anche un nuovo disegno a metà pagina non scopre i contenuti.
        seen = page.evaluate(BACK, 'render()')
        assert {tuple(f) for f in seen} == {(SHUT, 1, y)}, (y, seen)
        # Chiudendo un file con lo swipe la Home si ridisegna da sola per aggiornare Riprendi.
        page.evaluate("document.querySelector('#list>.dash').dataset.old='1';[...document.querySelectorAll('#list .group [data-id]')].find(e=>e.textContent.includes('vero" + str(n) + "')).click()")
        page.wait_for_selector('#viewer:not([hidden])', timeout=5000)
        page.wait_for_timeout(500)
        seen = page.evaluate(BACK.replace('out.length<40', 'out.length<60'), swipe.replace("'#list'", "'#vBody'"))
        assert page.evaluate("document.querySelector('#viewer').hidden&&!document.querySelector('#list>.dash').dataset.old"), 'la Home doveva ridisegnarsi'
        assert {tuple(f) for f in seen} == {(SHUT, 1, y)}, (y, seen)
    # Da una sezione scorsa a una Home in cima: i numeri sono subito larghi.
    page.evaluate('scrollTo(0,0)')
    page.wait_for_timeout(700)
    page.evaluate("document.querySelector('#list .d-file').click()")
    page.wait_for_timeout(500)
    page.evaluate('scrollTo(0,600)')
    page.wait_for_timeout(400)
    seen = page.evaluate(BACK, "document.querySelector('#bHome').click()")
    assert {tuple(f) for f in seen} == {(OPEN, 0, 0)}, seen


def check_swipe_out(page):
    """Indietro con lo swipe: la sezione esce mentre la Home entra, dal punto in cui l'ha lasciata il dito e senza un vuoto."""
    page.evaluate(SEED.replace("name:'Documento '", "name:'Un nome lungo che occupa sempre due righe intere '"))
    load(page)
    for at in (0, 700):
        page.evaluate("document.querySelector('#list .d-file').click()")
        page.wait_for_timeout(500)
        page.evaluate('y=>scrollTo(0,y)', at)
        page.wait_for_timeout(400)
        s = page.evaluate("""async()=>{const l=document.querySelector('#list'),box=e=>{const r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top)]};
          const ev=(k,x)=>{const t=new Touch({identifier:1,target:l,clientX:x,clientY:500});
            l.dispatchEvent(new TouchEvent(k,{bubbles:true,cancelable:true,touches:k==='touchend'?[]:[t],changedTouches:[t]}))};
          ev('touchstart',5);for(const x of [30,90,160])ev('touchmove',x);
          const row=[...l.querySelectorAll('.swr')].find(e=>e.getBoundingClientRect().top>200),was=box(row);ev('touchend',160);
          const g=l.querySelector('.swipeout'),out={was,now:box(row),home:!!l.querySelector(':scope>.dash'),kept:g.contains(row),ids:g.querySelectorAll('[data-id],[data-sw],[data-note]').length,
            wide:document.documentElement.scrollWidth<=innerWidth,t:l.style.transform+l.style.opacity};
          await new Promise(r=>setTimeout(r,500));out.left=l.querySelectorAll('.swipeout').length;return out}""")
        assert s['home'] and s['kept'] and not s['ids'] and s['wide'] and not s['t'] and not s['left'], s
        assert abs(s['was'][0] - s['now'][0]) <= 1 and abs(s['was'][1] - s['now'][1]) <= 1, s


def check_variants(page):
    # Ogni combinazione di numeri e riquadri: niente uscite laterali, numeri dentro i fogli.
    combos = [dict(num=n) for n in ('jer', 'tiny', 'dot', 'round', 'outfit', 'punctum')]
    combos += [dict(dash=d) for d in (dict(all=False), dict(folder=False), dict(media=False, file=False, fav=False),
                                      dict(media=False, file=False, fav=False, folder=False))]
    for combo in combos:
        page.evaluate("u=>localStorage.setItem('archivio.ui',u)", json.dumps(combo))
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
    page.evaluate("localStorage.setItem('archivio.resume',JSON.stringify(['x0','x1','x2']))")
    load(page, homev=180, home=dict(order=['resume', 'cards', 'recent'], resume=True))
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
            context = browser.new_context(locale='it-IT', viewport={'width': 390, 'height': 844}, has_touch=True, **kw)
            context.route('**/*', serve)
            context.route(URL, lambda r: r.fulfill(body=LONG, content_type='text/html'))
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
        check_back(page)
        print('check_schedario_back OK')
        check_swipe_out(page)
        print('check_schedario_swipe_out OK')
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
