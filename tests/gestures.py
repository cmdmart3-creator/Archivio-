"""Gesti ravvicinati, con tocchi veri: swipe veloci tra le foto, fogli ripresi al volo, riga archiviata e riordino (dalla v221)."""
import os
import sys

from overlaps import copy, fingers, load, route, run
from regression import URL, click, open_custom_panel, ready, sync_playwright

X = "new DOMMatrix(getComputedStyle({}).transform).e"
FRAME = "()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))"


def photos(page, count):
    run(page, """(async()=>{const f=[];for(let k=0;k<%d;k++){const c=document.createElement('canvas');c.width=600;c.height=400;const g=c.getContext('2d');
      g.fillStyle='hsl('+k*50+' 70%% 50%%)';g.fillRect(0,0,600,400);f.push(new File([await new Promise(r=>c.toBlob(r))],'f'+k+'.png',{type:'image/png'}))}await addFiles(f)})()""" % count)


def flick(page, touch, way=-1, gap=0):
    start = 320 if way < 0 else 80
    touch('touchStart', (start, 400))
    for step in range(1, 5):
        touch('touchMove', (start + way * step * 45, 400))
    touch('touchEnd')
    page.wait_for_timeout(gap)


def settled(page):
    page.wait_for_function("run('!SLIDING&&!vb.getAnimations().length')")
    return run(page, "[vList.indexOf(vId),vb.getBoundingClientRect().left,vw.style.touchAction]")


def check_fast_photos(page):
    # Ogni swipe conta, anche se parte mentre la foto prima sta ancora arrivando e il file è lento da leggere.
    photos(page, 6)
    touch = fingers(page)
    run(page, "(async()=>{const l=[...items.values()].map(i=>i.id);await openViewer(l[0],l);return 0})()")
    page.wait_for_timeout(600)
    for slow in (0, 300):
        if slow:
            run(page, "(()=>{prefetch=async()=>{};prePrune(new Set());preWarm=id=>{let e=VPRE.get(id);if(!e){e={id};e.blobP=wait(%d).then(()=>get('blobs',id)).then(b=>e.blob=b,()=>null);VPRE.set(id,e)}return e};return 0})()" % slow)
        for way, end in ((-1, 4), (1, 0)):
            for _ in range(4):
                flick(page, touch, way)
            assert settled(page) == [end, 0, ''], (slow, way, settled(page))
        # Oltre l'ultima foto ci si ferma, senza lasciarla fuori posto.
        for _ in range(7):
            flick(page, touch)
        assert settled(page) == [5, 0, ''], (slow, settled(page))
        for _ in range(5):
            flick(page, touch, 1)
        assert settled(page) == [0, 0, ''], (slow, settled(page))
    # Il dito ancora sullo schermo quando la foto arriva la trascina da lì, senza salti.
    run(page, "(prePrune(new Set()),0)")     # le foto già viste arriverebbero subito
    flick(page, touch)
    touch('touchStart', (320, 400))
    for x in (300, 270, 240):
        touch('touchMove', (x, 400))
    page.wait_for_function("run('!SLIDING&&vList.indexOf(vId)===1')")
    page.wait_for_timeout(400)
    touch('touchMove', (220, 400))
    page.evaluate(FRAME)
    left = run(page, 'vb.getBoundingClientRect().left')
    assert -25 <= left <= -15, left
    touch('touchEnd')
    assert settled(page) == [2, 0, ''], settled(page)
    # Le frecce seguono la stessa regola; un tocco nel mezzo non fa altro.
    page.keyboard.press('ArrowRight')
    page.keyboard.press('ArrowRight')
    assert settled(page)[0] == 4


def check_regrab(page):
    # Un foglio lasciato e ripreso mentre torna a posto segue subito il dito, senza ritardi.
    click(page, '#bSet')
    page.wait_for_timeout(500)
    touch = fingers(page)
    touch('touchStart', (5, 400))
    for x in (20, 35, 50):
        touch('touchMove', (x, 400))
    page.wait_for_timeout(200)     # fermo: al rilascio torna indietro
    touch('touchEnd')
    touch('touchStart', (5, 400))
    late = []
    for x in range(30, 200, 10):     # il primo passo supera la tolleranza del browser
        touch('touchMove', (x, 400))
        page.evaluate(FRAME)
        late.append((round(x - 5 - run(page, X.format("$('#settings')"))), run(page, "$('#settings').style.transition")))
    assert all(n == 0 for n, _ in late[1:]), late
    page.wait_for_timeout(100)
    touch('touchEnd')
    page.wait_for_function("!document.querySelector('#settings').classList.contains('on')")


def check_double_back(page):
    # Due ritorni di fila dalla modifica di una combinazione: il secondo non chiude anche il foglio.
    click(page, '#bSet')
    click(page, '#bCustom')
    page.wait_for_timeout(500)
    run(page, "(mixDo('new'),0)")
    page.wait_for_timeout(300)
    left = run(page, """(async()=>{const t=$('#cBody'),ev=(type,x)=>{const l=type==='touchend'?[]:[new Touch({identifier:1,target:t,clientX:x,clientY:600})];
        t.dispatchEvent(new TouchEvent(type,{bubbles:true,cancelable:true,touches:l,changedTouches:l}))};
      const back=async()=>{ev('touchstart',5);for(let x=30;x<=200;x+=60){ev('touchmove',x);await wait(8)}ev('touchend')};
      await back();await wait(20);await back();await wait(700);const one=[!!cEdit,$('#custom').classList.contains('on'),t.style.transform];
      await back();await wait(700);return [one,$('#custom').classList.contains('on')]})()""")
    assert left == [[False, True, ''], False], left


def check_archive_row(page):
    # La riga archiviata esce, il suo posto si chiude e le altre salgono, senza cambiare altezza a ogni fotogramma.
    load(page, copy('abcdef'))
    run(page, "(async()=>{for(const i of [...items.values()]){i.kind='text';i.name=i.id+'.txt';i.size=1;await put('items',i)}hideToast();goView('every');return 0})()")
    page.wait_for_timeout(1300)
    page.evaluate("""()=>{window.seen=[];const animate=Element.prototype.animate;Element.prototype.animate=function(k,o){
      const w=this.closest('.leaving');if(w||this.matches('.swr'))seen.push([this.className.split(' ')[0],Object.keys(k[0]).concat(Object.keys(k.at(-1))).join()]);return animate.call(this,k,o)}}""")
    touch = fingers(page)

    def swipe(n):
        row = page.locator('#list .swr').nth(n)
        box = row.bounding_box()
        y, height, name = box['y'] + box['height'] / 2, box['height'], row.get_attribute('data-sw')
        touch('touchStart', (60, y))
        for x in range(90, 380, 30):
            touch('touchMove', (x, y))
        page.evaluate("()=>{const r=document.querySelector('#list .swr.drag');window.low=9999;(function look(){if(!r.isConnected||r.closest('.leaving'))return;low=Math.min(low,r.offsetHeight);requestAnimationFrame(look)})()}")
        touch('touchEnd')
        return name, height

    name, height = swipe(1)
    page.wait_for_function("n=>!document.querySelector('#list [data-sw=\"'+n+'\"]')", arg=name)
    assert page.evaluate('low') == round(height), (page.evaluate('low'), height)
    page.wait_for_function("!document.querySelector('.leaving')")
    seen = page.evaluate('seen')
    assert ['swr', 'clipPath,clipPath'] in seen and seen.count(['swr', 'translate,translate']) == 4, seen
    assert run(page, f"items.get('{name}').archived") is True
    assert page.locator('#list .swr').count() == 5
    # Se il salvataggio non riesce la riga torna al suo posto.
    run(page, "(()=>{window.keep=changeItems;changeItems=async()=>{throw Error('x')};return 0})()")
    name, height = swipe(2)
    page.wait_for_function("run(\"$('#tm').textContent.startsWith('Non riesco a salvare')\")")
    page.wait_for_timeout(400)
    box = page.locator(f'#list [data-sw="{name}"] .row').bounding_box()
    assert round(box['height']) == round(height) and box['x'] < 40, box


def check_reorder_settles(page):
    # La riga lasciata scivola al suo posto da dove l'aveva il dito, anche con il testo ingrandito.
    run(page, "(uiSet('text','l'),0)")
    click(page, '#bSet')
    open_custom_panel(page, 'sections')
    click(page, '#cOrder')
    page.wait_for_timeout(500)
    touch = fingers(page)
    row = "document.querySelectorAll('[data-order=home]')[1].closest('.dord')"
    page.evaluate("()=>{window.moves=[];const animate=Element.prototype.animate;Element.prototype.animate=function(k,o){if(this.matches('.dord'))moves.push([this.getBoundingClientRect().top,parseFloat(k[0].translate.split(' ')[1])]);return animate.call(this,k,o)}}")
    box = page.locator('[data-order=home]').nth(1).bounding_box()
    x, y = box['x'] + 20, box['y'] + 20
    touch('touchStart', (x, y))
    for step in range(1, 6):
        touch('touchMove', (x, y + step * 4))
    page.evaluate(FRAME)     # l'ultimo movimento arriva con il fotogramma
    before = page.evaluate(f'{row}.getBoundingClientRect().top')
    touch('touchEnd')
    moves = page.evaluate('moves')
    zoom = page.evaluate(f'{row}.getBoundingClientRect().height/{row}.offsetHeight')
    assert len(moves) == 1 and abs(moves[0][0] + moves[0][1] * zoom - before) < 1.5, (moves, zoom, before)
    page.wait_for_timeout(400)
    assert page.evaluate(f'{row}.style.transform') == ''


CHECKS = [check_fast_photos, check_regrab, check_double_back, check_archive_row, check_reorder_settles]

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        failed = []
        for check in [c for c in CHECKS if not sys.argv[1:] or c.__name__ in sys.argv[1:]]:
            context = browser.new_context(locale='it-IT', viewport={'width': 390, 'height': 800}, has_touch=True)
            context.route('**/*', route)
            page = context.new_page()
            page.set_default_timeout(8000)
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            try:
                page.goto(URL)
                ready(page)
                check(page)
                assert not errors, errors
                print(check.__name__, 'OK')
            except Exception as e:
                failed.append(check.__name__)
                print(check.__name__, 'ERRORE', repr(e)[:500], 'riga', e.__traceback__.tb_next and e.__traceback__.tb_next.tb_lineno)
            context.close()
        browser.close()
    assert not failed, failed
