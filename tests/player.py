"""Lettore audio e video: comandi, posizione, barre nascoste e menu «…» accanto alla X."""
import base64
import io
import math
import os
import struct
import wave
from regression import URL, items, ready, serve, sync_playwright

SHOTS = os.getenv('PLAYER_SHOTS')


def tone(seconds):
    data = io.BytesIO()
    with wave.open(data, 'wb') as w:
        w.setnchannels(1), w.setsampwidth(2), w.setframerate(8000)
        w.writeframes(b''.join(struct.pack('<h', int(20000 * abs(math.sin(n / 9000)) * math.sin(n / 6))) for n in range(8000 * seconds)))
    return data.getvalue()


# Registrazione WebM: non dichiara la durata, come quelle del microfono.
CLIP = """async()=>{
  const c=document.createElement('canvas');c.width=180;c.height=320;const g=c.getContext('2d');
  const r=new MediaRecorder(c.captureStream(20),{mimeType:'video/webm'}),parts=[];r.ondataavailable=e=>parts.push(e.data);
  let n=0;const t=setInterval(()=>{g.fillStyle='hsl('+(n+=9)+' 60% 45%)';g.fillRect(0,0,180,320)},50);
  r.start();await new Promise(ok=>setTimeout(ok,4500));clearInterval(t);
  await new Promise(ok=>{r.onstop=ok;r.stop()});
  const b=new Uint8Array(await new Blob(parts).arrayBuffer());let s='';for(const x of b)s+=String.fromCharCode(x);return btoa(s)
}"""


def shot(page, name):
    if SHOTS:
        page.wait_for_timeout(500)
        page.screenshot(path=f'{SHOTS}/{name}.png')


def boxes(page, *ids):
    return [page.locator(i).bounding_box() for i in ids]


def check_top_menu(page):
    more, close = boxes(page, '#vMore', '#vClose')
    assert abs(more['y'] - close['y']) <= 1 and 0 < close['x'] - more['x'] - more['width'] <= 12, (more, close)
    assert not page.locator('#vFav').is_visible() and not page.locator('#vShare').is_visible()
    page.click('#vMore')
    page.wait_for_function("!document.querySelector('#vMenu').getAnimations().length")
    menu = page.locator('#vMenu').bounding_box()
    size = page.viewport_size
    assert menu['y'] >= more['y'] + more['height'] and menu['x'] >= 0
    assert menu['x'] + menu['width'] <= size['width'] and menu['y'] + menu['height'] <= size['height']
    assert page.locator('#vShareM').is_visible() and page.locator('#vRen').is_visible()


def check_number_style(page):
    """Tempo grande e sigle degli allegati seguono lo stile dei numeri; con Punctum le sigle restano a puntini."""
    fonts = page.evaluate('''()=>{const c=document.documentElement.classList,old=[...c].filter(x=>x.startsWith('num-')),out={};
      const box=document.createElement('div');box.className='ach';box.innerHTML='<span class="ae">ZIP</span>';document.body.append(box);
      const first=el=>getComputedStyle(el).fontFamily.split(',')[0].replaceAll('"','');c.remove(...old);
      for(const k of ['sys','dot','jer','round','tiny','punctum','outfit']){
        c.add('num-'+k);out[k]=[first(document.querySelector('.mp-big')),first(box.firstChild)];c.remove('num-'+k)}
      box.remove();c.add(...old);return out}''')
    assert fonts == {'sys': ['-apple-system'] * 2, 'dot': ['Doto'] * 2, 'jer': ['Jersey'] * 2, 'round': ['Round Pegs'] * 2,
                     'tiny': ['Tiny5 Mono'] * 2, 'punctum': ['Punctum', 'Doto'], 'outfit': ['Outfit'] * 2}, fonts


def check_play_icon(page):
    """Le icone di Riproduci e Pausa si scambiano nello stesso punto e ne resta una sola."""
    look = """async n=>{const b=document.querySelector('[data-mp=play]'),m=document.querySelector('#vBody audio');
      for(let i=0;i<n;i++){const e=new Promise(r=>m.addEventListener(m.paused?'play':'pause',r,{once:true}));b.click();await e}
      const s=[...b.children].map(e=>e.getBoundingClientRect()),c=r=>[r.x+r.width/2,r.y+r.height/2].map(Math.round).join();
      return [b.dataset.icon,s.length,new Set(s.map(c)).size,b.children.length&&b.getAnimations({subtree:true}).filter(a=>!(a instanceof CSSTransition)).length]}"""
    one = "document.querySelectorAll('[data-mp=play]>svg').length===1"
    assert page.evaluate(one)
    assert page.evaluate(look, 1) == ['pause', 2, 1, 2]
    page.wait_for_function(one)
    assert page.evaluate(look, 1) == ['play', 2, 1, 2]
    assert page.evaluate(look, 2) == ['play', 2, 1, 2]   # tocchi ravvicinati
    page.wait_for_function(one)
    page.evaluate("document.documentElement.classList.add('rm')")
    assert page.evaluate(look, 1) == ['pause', 1, 1, 0]
    assert page.evaluate(look, 1) == ['play', 1, 1, 0]
    page.evaluate("()=>{document.documentElement.classList.remove('rm');document.querySelector('#vBody audio').currentTime=0}")


def check_audio(page, db):
    page.locator(f'#list [data-id="{db["tono.wav"]}"]').first.click()
    page.wait_for_selector('#vBody .mp-s.wave')
    page.wait_for_timeout(500)
    assert page.inner_text('.mp-d') == '0:30'
    check_number_style(page)
    check_play_icon(page)
    check_top_menu(page)
    shot(page, 'audio-menu')
    page.click('#vFavM')
    page.wait_for_function("document.querySelector('#vFav').getAttribute('aria-pressed')==='true'")
    page.click('#vMore')
    assert page.inner_text('#vFavM') == 'Togli dai preferiti'
    page.keyboard.press('Escape')
    page.wait_for_selector('#vMenu', state='hidden')

    # Trascinare l'onda sposta l'ascolto senza cambiare file né chiudere.
    s = page.locator('.mp-s').bounding_box()
    y = s['y'] + s['height'] / 2
    page.mouse.move(s['x'] + 5, y)
    page.mouse.down()
    page.mouse.move(s['x'] + s['width'] / 2, y, steps=6)
    page.mouse.up()
    page.wait_for_function("Math.abs(document.querySelector('#vBody audio').currentTime-15)<.6")
    assert page.inner_text('#vTitle') == 'tono.wav'
    page.click('[data-mp=back]')
    page.wait_for_function("Math.abs(document.querySelector('#vBody audio').currentTime-5)<.6")
    page.focus('.mp-s')
    page.keyboard.press('ArrowRight')
    page.wait_for_function("Math.abs(document.querySelector('#vBody audio').currentTime-10)<.6")
    assert page.inner_text('#vTitle') == 'tono.wav'
    page.click('[data-mp=rate]')
    page.click('[data-mp=mute]')
    assert page.evaluate("(a=>[a.playbackRate,a.muted])(document.querySelector('#vBody audio'))") == [1.25, True]
    page.click('[data-mp=play]')
    page.wait_for_function("document.querySelector('#vBody').classList.contains('ai-on')")
    # Il bagliore dell'audio cambia colori e posizione a ogni ascolto.
    look = "(e=>['--h1','--x1','--y1','--h2','--x2','--y2'].map(k=>e.style.getPropertyValue(k)).join())(document.querySelector('#vBody>.air'))"
    seen = [page.evaluate(look)]
    for _ in range(2):
        page.click('[data-mp=play]')
        page.wait_for_function("getComputedStyle(document.querySelector('#vBody>.air')).opacity==='0'")
        page.click('[data-mp=play]')
        page.wait_for_function("document.querySelector('#vBody').classList.contains('ai-on')")
        seen.append(page.evaluate(look))
    assert len(set(seen)) == 3 and ',,' not in ''.join(seen), seen
    # L'audio tiene sempre i comandi in vista.
    page.mouse.click(180, 110)
    assert not page.locator('#viewer.bare').count()
    shot(page, 'audio')
    page.click('#vClose')
    page.wait_for_selector('#viewer', state='hidden')
    page.wait_for_function("!document.querySelector('#vBody audio')")


def check_video(page, db):
    page.locator(f'#list [data-id="{db["clip.webm"]}"]').first.click()
    page.wait_for_function("+document.querySelector('.mp-s')?.getAttribute('aria-valuemax')>=3")
    page.wait_for_function("document.querySelector('#vBody video').currentTime===0")
    page.wait_for_timeout(500)
    check_top_menu(page)
    page.keyboard.press('Escape')
    page.wait_for_selector('#vMenu', state='hidden')
    shot(page, 'video')
    page.wait_for_timeout(450)
    page.evaluate("document.querySelector('#vBody video').playbackRate=.25")  # la prova non deve arrivare in fondo
    page.locator('[data-mp=play]').tap()
    page.wait_for_selector('#viewer.bare', timeout=6000)
    page.wait_for_timeout(350)
    shot(page, 'video-bare')
    page.touchscreen.tap(60, 200)
    page.wait_for_function("!document.querySelector('#viewer').classList.contains('bare')")
    assert not page.evaluate("document.querySelector('#vBody video').paused")
    page.locator('[data-mp=play]').tap()
    page.wait_for_function("document.querySelector('#vBody video').paused")
    page.wait_for_timeout(3100)
    assert not page.locator('#viewer.bare').count()

    # In orizzontale comandi e barra restano separati.
    page.set_viewport_size({'width': 740, 'height': 360})
    page.wait_for_timeout(400)
    mid, bar, top = boxes(page, '[data-mp=play]', '.mp-bar', '#vMore')
    assert top['y'] + top['height'] < mid['y'] and mid['y'] + mid['height'] <= bar['y'], (top, mid, bar)
    check_top_menu(page)
    page.keyboard.press('Escape')
    page.wait_for_selector('#vMenu', state='hidden')
    shot(page, 'video-land')
    page.set_viewport_size({'width': 375, 'height': 667})

    # Gli altri file tengono la barra in basso.
    page.click('#vClose')
    page.wait_for_selector('#viewer', state='hidden')
    page.locator(f'#list [data-id="{db["testo.txt"]}"]').first.click()
    page.wait_for_selector('#vBody pre')
    assert page.locator('#vFav').is_visible() and page.locator('#vMore').bounding_box()['y'] > 500
    page.click('#vMore')
    assert not page.locator('#vFavM').is_visible()
    page.keyboard.press('Escape')
    page.click('#vClose')
    page.wait_for_selector('#viewer', state='hidden')


def check_broken(page, db):
    page.locator(f'#list [data-id="{db["rotto.mp3"]}"]').first.click()
    page.wait_for_selector('#vBody .docph')
    assert 'non riproduce' in page.inner_text('#vBody .docph')
    assert page.locator('#vMore').is_visible()
    page.click('#vClose')
    page.wait_for_selector('#viewer', state='hidden')


def check_iphone(browser, clip):
    """Su iPhone play apre il lettore di sistema; qui la chiamata è simulata."""
    page = browser.new_page(locale='it-IT', viewport={'width': 375, 'height': 667}, has_touch=True, device_scale_factor=2,
                            user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1')
    page.route('**/*', serve)
    page.set_default_timeout(8000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script("HTMLVideoElement.prototype.webkitEnterFullscreen=function(){window.system=(window.system||0)+1}")
    page.goto(URL)
    ready(page)
    page.set_input_files('#fin', [dict(name='clip.webm', mimeType='video/webm', buffer=clip),
                                  dict(name='tono.wav', mimeType='audio/wav', buffer=tone(5))])
    page.wait_for_function("document.querySelectorAll('#list [data-id]').length>=2", timeout=20000)
    page.wait_for_function("!document.querySelector('#toast').classList.contains('prog')")
    db = {i['name']: i['id'] for i in items(page)}
    page.locator(f'#list [data-id="{db["clip.webm"]}"]').first.click()
    page.wait_for_function("(v=>v?.duration<9&&v.currentTime===0)(document.querySelector('#vBody video'))")
    assert page.locator('#vMore').is_visible()
    assert not any(page.locator(s).is_visible() for s in ('.mp-bar', '[data-mp=back]', '[data-mp=fwd]'))
    shot(page, 'iphone')
    page.locator('[data-mp=play]').tap()
    page.wait_for_function("window.system===1&&document.querySelector('#vBody video').currentTime>.3")
    # In Picture in Picture il video prosegue; chiuso il lettore si ferma dov'è.
    leave = """mode=>{const v=document.querySelector('#vBody video');
        v.webkitPresentationMode=mode;v.dispatchEvent(new Event('webkitendfullscreen'))}"""
    page.evaluate(leave, 'picture-in-picture')
    page.wait_for_timeout(450)
    assert not page.evaluate("document.querySelector('#vBody video').paused")
    page.evaluate(leave, 'inline')
    page.wait_for_function("document.querySelector('#vBody video').paused")
    assert page.evaluate("document.querySelector('#vBody video').currentTime") > .3
    # Il fotogramma copre tutto il video, compresa la zona dei comandi di Safari, e resta sotto il pulsante play.
    page.wait_for_selector('#vBody .mp-still')
    seen = page.evaluate('''()=>{const c=document.querySelector('.mp-still'),v=document.querySelector('#vBody video'),r=c.getBoundingClientRect();
        document.querySelector('.mpc').style.pointerEvents='none';
        const low=document.elementFromPoint(innerWidth/2,innerHeight-30);document.querySelector('.mpc').style.pointerEvents='';
        return {controls:v.controls,size:[r.width,r.height],low:low===c,play:!!document.elementFromPoint(innerWidth/2,innerHeight/2).closest('[data-mp=play]'),
          pixel:[...c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data]}}''')
    assert not seen['controls'] and seen['low'] and seen['play'] and seen['size'] == [375, 667], seen
    assert max(seen['pixel'][:3]) > 60, seen
    shot(page, 'iphone-dopo')
    page.locator('[data-mp=play]').tap()
    page.wait_for_function("window.system===2&&!document.querySelector('.mp-still')")
    page.click('#vClose')
    page.wait_for_selector('#viewer', state='hidden')
    page.locator(f'#list [data-id="{db["tono.wav"]}"]').first.click()
    page.wait_for_selector('#vBody .mp-s.wave')
    assert page.locator('[data-mp=back]').is_visible()
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        page = browser.new_page(locale='it-IT', viewport={'width': 375, 'height': 667}, has_touch=True, device_scale_factor=2)
        page.route('**/*', serve)
        page.set_default_timeout(8000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        try:
            page.goto(URL)
            ready(page)
            clip = base64.b64decode(page.evaluate(CLIP))
            page.set_input_files('#fin', [
                dict(name='tono.wav', mimeType='audio/wav', buffer=tone(30)),
                dict(name='clip.webm', mimeType='video/webm', buffer=clip),
                dict(name='rotto.mp3', mimeType='audio/mpeg', buffer=b'niente'),
                dict(name='testo.txt', mimeType='text/plain', buffer=b'testo'),
            ])
            page.wait_for_function("document.querySelectorAll('#list [data-id]').length>=4", timeout=20000)
            page.wait_for_function("!document.querySelector('#toast').classList.contains('prog')")
            db = {i['name']: i['id'] for i in items(page)}
            check_audio(page, db)
            check_video(page, db)
            check_broken(page, db)
            assert not errors, errors
            check_iphone(browser, clip)
            print('check_audio, check_video, check_broken, check_iphone OK')
        finally:
            browser.close()
