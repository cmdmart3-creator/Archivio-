"""Tema chiaro: ogni testo si legge su ogni combinazione di colori, il visore resta nero e Glass non cambia."""
import base64
import io
import json
import os

from PIL import Image
from playwright.sync_api import sync_playwright
from regression import URL, click, ready, serve

PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')
# Testi visibili e davvero in primo piano: riquadro, colore, dimensione e peso.
TEXTS = '''()=>[...document.querySelectorAll('body *')].flatMap(e=>{
  const n=[...e.childNodes].find(n=>n.nodeType===3&&n.textContent.trim());if(!n||e.closest('svg,.tile,option,script,style,:disabled'))return [];
  const g=document.createRange();g.selectNodeContents(n);const r=g.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,c=getComputedStyle(e);
  if(r.width<2||x<0||y<0||x>innerWidth||y>innerHeight||r.top<90||r.bottom>innerHeight-130)return [];
  const top=document.elementFromPoint(x,y);if(!top||!(e.contains(top)||top.contains(e))||top.contains(e)&&top.matches('.sheet,dialog,.ss'))return [];
  let o=1;for(let p=e;p;p=p.parentElement)o*=+getComputedStyle(p).opacity;if(o<.95)return [];
  const m=c.color.match(/[\\d.]+/g).map(Number);
  return [{t:n.textContent.trim().slice(0,30),x:r.left,y:r.top,w:r.width,h:r.height,c:m.slice(0,3),a:m[3]??1,s:parseFloat(c.fontSize),b:+c.fontWeight}]})'''


def light_of(rgb):
    part = [v / 255 / 12.92 if v / 255 <= .03928 else ((v / 255 + .055) / 1.055) ** 2.4 for v in rgb]
    return .2126 * part[0] + .7152 * part[1] + .0722 * part[2]


def contrast(page, where):
    """Confronta ogni testo con quello che ha davvero dietro: si rifà la schermata senza scritte."""
    page.wait_for_timeout(450)
    texts = page.evaluate(TEXTS)
    style = page.add_style_tag(content='*,*::before,*::after,*::placeholder{color:transparent!important;-webkit-text-fill-color:transparent!important;transition:none!important}svg{visibility:hidden!important}')
    shot = Image.open(io.BytesIO(page.screenshot())).convert('RGB')
    style.evaluate('e=>e.remove()')
    bad = []
    for t in texts:
        box = [max(0, int(t['x'])), max(0, int(t['y'])), min(shot.width, int(t['x'] + t['w']) + 1), min(shot.height, int(t['y'] + t['h']) + 1)]
        back = shot.crop(box).resize((1, 1), Image.BOX).getpixel((0, 0))
        ink = [c * t['a'] + b * (1 - t['a']) for c, b in zip(t['c'], back)]
        a, b = sorted([light_of(ink), light_of(back)], reverse=True)
        ratio = (a + .05) / (b + .05)
        if ratio < (3 if t['s'] >= 24 or t['s'] >= 18.6 and t['b'] >= 700 else 4.5):
            bad.append((round(ratio, 2), t['t'], [round(c) for c in ink], back))
    assert texts, where
    return [(where, *b) for b in bad]


def visit(page, name, bad):
    """Le schermate principali, con tutti i testi misurati."""
    def look(screen):
        bad.extend(contrast(page, f'{name}: {screen}'))
    look('Home')
    click(page, '#bSet')
    look('Impostazioni')
    page.evaluate("document.querySelector('#settings .sh-b').scrollTop=9999")
    look('Impostazioni, fine')
    page.evaluate("document.querySelector('#settings .sh-b').scrollTop=0")
    click(page, '#bCustom')
    look('Colore')
    click(page, '[data-mix="new"]')
    click(page, '#cBody .sws [data-v="orange"]')
    look('Nuova combinazione')
    click(page, '[data-mix="save"]')
    look('Combinazione propria')
    click(page, '[data-mix="edit"]')
    look('Modifica')
    click(page, '#cBack')
    click(page, '#cBack')
    click(page, '#bHomeSet')
    look('Schermata Home')
    click(page, '#cBack')
    click(page, '#wBackup')
    click(page, '#bTg')
    look('Backup')
    click(page, '#bTg')
    click(page, '#pBackup .subBack')
    click(page, '#openHealth')
    look('Spazio')
    for y in (450, 900):
        page.evaluate("y=>document.querySelector('#healthDialog .sh-b').scrollTop=y", y)
        look('Spazio, sotto')
    click(page, '#healthClose')
    click(page, '#openVault')
    look('Cassaforte')
    click(page, '#vaultClose')
    click(page, '#setDone')
    page.wait_for_timeout(300)
    click(page, '#list [data-f2="folders"]')
    look('Cartelle')
    click(page, '#bFolder')
    look('Nuova cartella')
    click(page, '[data-kind="smart"]')
    look('Nuova cartella Smart')
    click(page, '#fNo')
    click(page, '#bHome')
    click(page, '#bSearch')
    page.fill('#sq', 'contratto')
    page.wait_for_selector('#sres .row')
    look('Cerca')
    click(page, '#toggleFilters')
    look('Filtri')
    page.keyboard.press('Escape')
    page.keyboard.press('Escape')
    page.wait_for_timeout(300)


def start(browser, ui):
    context = browser.new_context(viewport=dict(width=390, height=844), has_touch=True, is_mobile=True, locale='it-IT', reduced_motion='reduce')
    context.route('**/*', serve)
    page = context.new_page()
    page.on('pageerror', lambda e: (_ for _ in ()).throw(AssertionError(str(e))))
    page.set_default_timeout(8000)
    page.goto(URL)
    ready(page)
    page.evaluate("u=>{localStorage.setItem('archivio.ui',u);localStorage.setItem('archivio.features',JSON.stringify({vault:true}));localStorage.setItem('archivio.folders',JSON.stringify([{id:'a',name:'Casa',c:'yellow',at:1,modAt:1},{id:'b',name:'Lavoro',c:'sky',at:2,modAt:2}]))}", json.dumps(ui))
    page.reload()
    ready(page)
    page.set_input_files('#fin', [dict(name='foto.png', mimeType='image/png', buffer=PNG), dict(name='contratto.txt', mimeType='text/plain', buffer=b'ciao')])
    page.wait_for_function("document.querySelector('#list').textContent.includes('contratto')")
    page.evaluate("document.querySelector('#toast').style.display='none'")
    return page


def check_contrast(browser, sets):
    bad = []
    for name, ids in sets:
        page = start(browser, dict(bg=dict(kind='light', top=ids[0], mid=ids[1], low=ids[2]), bgv=167, mix=[]))
        assert page.evaluate("[document.documentElement.dataset.theme,getComputedStyle(document.documentElement).colorScheme].join()") == 'light,light'
        visit(page, name, bad)
        page.context.close()
    assert not bad, '\n'.join(map(str, sorted(bad, key=lambda b: b[1])[:40]))


def check_switch(browser):
    page = start(browser, {})
    look = "(()=>{const c=s=>getComputedStyle(document.querySelector(s));return [document.documentElement.dataset.theme,c('body').color,c('#bAdd').backgroundColor,c('#settings').backgroundColor]})()"
    meta = "[...document.querySelectorAll('meta[name=\"theme-color\"],meta[name$=\"status-bar-style\"]')].map(m=>m.content)"
    glass = page.evaluate(look)
    assert glass == ['dark', 'rgb(255, 255, 255)', 'rgb(255, 255, 255)', 'rgba(42, 42, 47, 0.72)'], glass
    assert page.evaluate(meta)[0] == 'black-translucent'
    # Il pannello delle cartelle è satinato come i fogli e i menu.
    same = "['#fCard','.dockmenu'].map(s=>{const c=getComputedStyle(document.querySelector(s));return [c.backgroundColor,c.backdropFilter].join()})"
    card, menu = page.evaluate(same)
    assert card == menu and 'blur(28px)' in card, (card, menu)
    click(page, '#bSet')
    click(page, '.seg[data-k="bg.kind"] [data-v="light"]')
    # Con la macchina carica il colore del + arriva qualche fotogramma dopo.
    try:
        page.wait_for_function("getComputedStyle(document.querySelector('#bAdd')).backgroundColor==='rgb(28, 28, 34)'", timeout=5000)
    except Exception:
        pass   # lo dice il controllo qui sotto, con i valori trovati
    light = page.evaluate(look)
    assert light[0] == 'light' and light[1] == 'rgb(23, 23, 28)' and light[2] == 'rgb(28, 28, 34)', light
    assert page.evaluate(meta) == ['default', '#f6f6f9']
    click(page, '#setDone')
    page.wait_for_timeout(300)
    # Il visore è nero con testi chiari anche con il tema chiaro.
    page.locator('#list .row[data-id]', has_text='contratto').click()
    page.wait_for_selector('#viewer')
    page.wait_for_timeout(300)
    dark = page.evaluate("['#viewer','#vTitle','.vbody pre','.vbot .cb'].map(s=>{const c=getComputedStyle(document.querySelector(s));return [c.color,c.backgroundColor]})")
    assert dark[0] == ['rgb(255, 255, 255)', 'rgb(0, 0, 0)'], dark
    assert all(min(map(float, c[0][c[0].index('(') + 1:-1].split(',')[:3])) > 200 for c in dark), dark
    click(page, '#vMore')
    assert page.evaluate("getComputedStyle(document.querySelector('#vMenu')).backgroundColor") == 'rgba(42, 42, 47, 0.72)'
    page.keyboard.press('Escape')
    click(page, '#vClose')
    # Resta dopo la riapertura e tornando a Glass è tutto come prima.
    page.reload()
    ready(page)
    assert page.evaluate(look)[0] == 'light'
    click(page, '#bSet')
    click(page, '.seg[data-k="bg.kind"] [data-v="glass"]')
    page.wait_for_timeout(400)
    assert page.evaluate(look) == glass
    page.context.close()


def check_loading(browser):
    """Un file in arrivo ha la forma dei suoi vicini: riga senza riquadro, foto con lo stesso velo."""
    page = start(browser, {})
    page.set_input_files('#fin', [dict(name=f'f{n}.txt', mimeType='text/plain', buffer=b'testo %d' % n) for n in range(2)])
    page.wait_for_function("document.querySelectorAll('#list .swr').length>1&&!document.querySelector('#toast').classList.contains('prog')")
    got = page.evaluate("""()=>{
      const wait=(kind,k)=>({id:'pt'+k,pending:true,kind,name:'arrivo '+k+'.'+kind,p:.55});
      document.querySelector('#list .swr').parentElement.insertAdjacentHTML('afterbegin',row(wait('pdf',0))+row(wait('pdf',1)));
      document.querySelector('#list .group').insertAdjacentHTML('beforebegin','<div class="media">'+tile(wait('image',2))+'</div>');
      const c=(e,p)=>getComputedStyle(e,p),rows=[...document.querySelectorAll('#list .row.ph-load')],next=document.querySelectorAll('#list .swr .row');
      const box=document.querySelector('#list .tile.ph-load'),probe=document.createElement('button');probe.className='tile';box.after(probe);
      const out={rows:rows.map(e=>[c(e).backgroundColor,c(e).borderTopLeftRadius,c(e,'::after').content]),
        lines:[rows[1],next[0],next[1]].map(e=>[c(e,'::before').left,c(e,'::before').height]),
        lefts:[rows[1],next[0]].map(e=>e.querySelector('.rt').getBoundingClientRect().left),tile:c(box).backgroundColor,near:c(probe).backgroundColor};
      probe.remove();return out}""")
    assert got['rows'] == [['rgba(0, 0, 0, 0)', '18px', 'none']] * 2, got
    assert got['lines'][0] == got['lines'][1] == got['lines'][2], got
    assert got['lefts'][0] == got['lefts'][1] and got['tile'] == got['near'], got
    if os.environ.get('SHOT'):
        page.screenshot(path=os.environ['SHOT'])
    page.context.close()


if __name__ == '__main__':
    import sys
    # Le combinazioni pronte e un caso difficile: tinte molto chiare e molto scure insieme.
    SETS = [('Grafite', ('nero', 'grigio', 'grafite')), ('Rossi', ('ruby', 'fiamma', 'coral')), ('Oceano', ('sky', 'cobalto', 'teal')),
            ('Bosco', ('mint', 'sage', 'teal')), ('Viola', ('violet', 'fucsia', 'indigo')), ('Estremi', ('#ffff00', '#0000ff', '#000040'))]
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        check_switch(browser)
        check_loading(browser)
        check_contrast(browser, SETS)
        browser.close()
    print('check_theme OK')
