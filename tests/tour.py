"""Tour: ogni passo trova i suoi elementi nella grafica attuale e l'archivio vero non cambia.

Se fallisce «passi saltati», una modifica alla grafica ha tolto o rinominato ciò che il passo mostra:
aggiorna src/tour/steps.js. TOUR_SHOTS=cartella salva la schermata finale di ogni passo."""
import os
import re
import sys

from regression import HTML, URL, click, ready, sync_playwright, serve

CHAPTERS = ['add', 'home', 'hand', 'folders', 'search', 'files', 'notes', 'backup', 'safe']
STATE = '''async()=>{
  const names=(await indexedDB.databases()).map(d=>d.name).sort();
  const db=await new Promise(r=>{const q=indexedDB.open('archivio');q.onsuccess=()=>r(q.result)});
  const all=n=>new Promise(r=>{const q=db.transaction(n).objectStore(n).getAll();q.onsuccess=()=>r(q.result)});
  const out=[await all('items'),(await all('blobs')).map(b=>b.size),(await all('thumbs')).length,{...localStorage}];db.close();
  return JSON.stringify([names,...out])}'''


def router(source=None, seen=None):
    root = HTML.parent
    def route(r):
        url = r.request.url
        path = url.split('?')[0].removeprefix(URL)
        if url.split('?')[0] == URL:
            r.fulfill(body=source, content_type='text/html') if source else r.fulfill(path=HTML, content_type='text/html')
        elif url.startswith(URL) and re.match(r'(vendor|fonts)/[\w.-]+$', path) and (root / path).exists():
            r.fulfill(path=root / path)
        else:
            if seen is not None and not url.startswith(URL):
                seen.append(url)
            r.abort()
    return route


def start(browser, source=None, seen=None):
    page = browser.new_page(viewport=dict(width=390, height=844), is_mobile=True, has_touch=True)
    page.set_default_timeout(20000)
    page.problems = []
    page.on('pageerror', lambda e: page.problems.append(str(e)))
    page.on('console', lambda m: page.problems.append(m.text) if m.type == 'error' and 'ERR_FAILED' not in m.text else None)
    page.route('**/*', router(source, seen))
    page.goto(URL)
    ready(page)
    page.set_input_files('#fin', dict(name='mio.txt', mimeType='text/plain', buffer=b'privato'))
    page.wait_for_function("document.querySelector('#list').textContent.includes('mio.txt')&&!document.querySelector('#toast.prog')")
    page.wait_for_timeout(900)
    return page


def guide(page):
    click(page, '#bSet')
    click(page, '#bGuide')
    page.wait_for_selector('#pGuide.on')


def speed(page, n):
    page.wait_for_function('window.tourHost')
    page.evaluate('n=>{tourHost.speed=n}', n)


def check_chapter(browser, chapter, old_notes=False):
    seen, shots = [], os.getenv('TOUR_SHOTS')
    page = start(browser, seen=seen)
    if old_notes:
        page.evaluate('''()=>new Promise(r=>{const q=indexedDB.open('archivio');q.onsuccess=()=>{const t=q.result.transaction('items','readwrite');
            t.objectStore('items').put({id:'n',kind:'note',body:'Mia nota',addedAt:1,updatedAt:1});t.oncomplete=()=>{q.result.close();r()}}})''')
        page.reload()
        ready(page)
        page.wait_for_timeout(300)
    before = page.evaluate(STATE)
    guide(page)
    page.evaluate("c=>document.querySelector(`[data-tour=\"${c}\"]`).click()", chapter)
    speed(page, 4)
    page.wait_for_function("document.querySelector('#tourCh').textContent.includes(' di ')")
    total = int(page.inner_text('#tourCh').split(' di ')[1])
    assert chapter != 'notes' or total == (5 if old_notes else 2), total
    for n in range(total):
        page.wait_for_function('n=>tourHost.done>=n||tourHost.missed.length', arg=n, timeout=30000)
        assert not page.evaluate('tourHost.missed'), ('passi saltati', chapter, page.evaluate('tourHost.missed'))
        page.wait_for_timeout(450)
        # La scheda resta nello schermo e non copre ciò che indica, se c'è posto.
        fit = page.evaluate('''()=>{const c=tourCard.getBoundingClientRect(),h=tourHole.getBoundingClientRect(),p=tourP;
            return [c.top>=0&&c.bottom<=innerHeight&&c.left>=0&&c.right<=innerWidth,+tourHole.style.opacity?Math.max(0,Math.min(c.bottom,h.bottom)-Math.max(c.top,h.top)):0,h.height]}''')
        assert fit[0], (chapter, n, fit)
        assert fit[2] > 480 or fit[1] < 24, ('scheda sopra il punto indicato', chapter, page.inner_text('#tourT'), fit)
        if shots:
            page.screenshot(path=f'{shots}/{CHAPTERS.index(chapter)}{"v" * old_notes}-{n}.png')
        page.click('#tourNext')
    page.wait_for_selector('#tourDlg:not([open])', state='attached')
    page.wait_for_timeout(700)
    assert page.locator('iframe').count() == 0
    assert page.locator('#pGuide.on').count() == 1
    assert page.evaluate(STATE) == before, 'il tour ha cambiato l’archivio vero'
    assert not seen, seen
    assert not page.problems, page.problems
    page.close()
    print('check_tour', chapter, total, 'OK', flush=True)


def check_controls(browser):
    """Avanti veloce, Indietro e chiusura a metà non lasciano niente in sospeso."""
    page = start(browser)
    before = page.evaluate(STATE)
    guide(page)
    page.click('#guideTour')
    page.wait_for_function("document.querySelector('#tourCh').textContent.includes(' di ')")
    first = page.inner_text('#tourT')
    for _ in range(4):
        page.click('#tourNext')
        page.wait_for_timeout(250)
    for _ in range(4):
        page.click('#tourPrev')
        page.wait_for_timeout(120)
    page.wait_for_function('t=>document.querySelector("#tourT").textContent===t', arg=first)
    page.wait_for_function('tourHost.done===0', timeout=30000)
    assert not page.evaluate('tourHost.missed'), page.evaluate('tourHost.missed')
    # Il dito vero non arriva all'app dimostrativa.
    assert page.evaluate("document.elementFromPoint(195,300).tagName") != 'IFRAME'
    page.click('#tourNext')
    page.wait_for_timeout(300)
    page.keyboard.press('Escape')
    page.wait_for_selector('#tourDlg:not([open])', state='attached')
    page.wait_for_timeout(1500)
    assert page.evaluate(STATE) == before
    assert not page.problems, page.problems
    page.close()
    print('check_controls OK')


def check_follows_ui(browser):
    """Una voce in più nel menu del + compare da sola in tour e guida; un passo senza elemento si salta."""
    source = HTML.read_text(encoding='utf-8')
    entry = '<button role="menuitem" id="addFolder">'
    assert source.count(entry) == 1
    cut = source.replace(entry, '<button role="menuitem"><span>Voce di prova</span></button>' + entry)
    cut = cut.replace('id="openRecognition"', 'id="altro"')
    page = start(browser, cut)
    guide(page)
    assert 'Voce di prova e Nuova cartella' in page.locator('#guideList details').first.text_content()
    page.evaluate("document.querySelector('[data-tour=\"add\"]').click()")
    page.wait_for_function("document.querySelector('#tourCh').textContent.includes(' di ')")
    for _ in range(3):
        page.click('#tourNext')
        page.wait_for_timeout(300)
    page.wait_for_function("document.querySelector('#tourT').textContent.startsWith('Tieni premuto')")
    text = page.inner_text('#tourP')
    assert '«Voce di prova» e «Nuova cartella»' in text, text
    page.click('#tourX')
    page.evaluate("document.querySelector('[data-tour=\"search\"]').click()")
    speed(page, 6)
    page.wait_for_function("document.querySelector('#tourCh').textContent.includes(' di ')")
    for _ in range(3):
        page.click('#tourNext')
        page.wait_for_timeout(500)
    page.wait_for_function('!document.querySelector("#tourDlg").open')
    page.close()
    print('check_follows_ui OK')


def check_plain_link(browser):
    """Aprire a mano l'indirizzo del tour mostra l'archivio normale."""
    page = start(browser)
    page.goto(URL + '?tour=1')
    ready(page)
    assert 'mio.txt' in page.inner_text('#list') and page.evaluate('window.TOUR===null')
    page.close()
    print('check_plain_link OK')


if __name__ == '__main__':
    # Senza argomenti prova tutto; con i nomi dei capitoli (o «controlli») solo quelli, per dividere il lavoro.
    wanted = sys.argv[1:] or CHAPTERS + ['note-autonome', 'controlli']
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        for name in wanted:
            if name == 'controlli':
                check_plain_link(browser)
                check_controls(browser)
                check_follows_ui(browser)
            elif name == 'note-autonome':
                check_chapter(browser, 'notes', True)
            else:
                check_chapter(browser, name)
        browser.close()
