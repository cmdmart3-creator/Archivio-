"""Tour: ogni passo trova i suoi elementi nella grafica attuale e l'archivio vero non cambia.

Se fallisce «passi saltati», una modifica alla grafica ha tolto o rinominato ciò che il passo mostra:
aggiorna src/tour/steps.js. TOUR_SHOTS=cartella salva la schermata finale di ogni momento; TOUR_SPEED=1 usa il ritmo reale."""
import os
import re
import sys

from regression import HTML, URL, click, ready, sync_playwright, serve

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


def launch(page):
    click(page, '#bSet')
    page.click('#bTour')


def speed(page, n):
    page.wait_for_function('window.tourHost')
    page.evaluate('n=>{tourHost.speed=n}', n)


# Guarda anche ciò che succede tra un momento e l'altro: scheda, dito ed etichetta non si coprono, e la scheda non attraversa lo schermo.
WATCH = '''()=>{const q=s=>document.querySelector(s),box=s=>q(s).getBoundingClientRect(),see=s=>+getComputedStyle(q(s)).opacity;
  const over=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>2&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2;
  window.BAD=new Set();let was=null;
  setInterval(()=>{const d=q('#tourDlg');if(!d.open||!window.tourHost?.total||d.classList.contains('swap')){was=null;return}
    const card=box('#tourCard'),shown=see('#tourCard'),at=tourHost.at,now={y:card.top,shown};
    if(was&&Math.abs(was.y-now.y)>30&&was.shown>.7&&shown>.7)BAD.add(at+': la scheda salta');
    was=now;if(shown<.7)return;
    const label=see('#tourDot')>.5&&see('#tourLab')>.5&&box('#tourLab');
    if(label&&over(label,card))BAD.add(at+': etichetta sulla scheda');
    if(label&&see('#tourPick')>.5&&over(label,box('#tourPick')))BAD.add(at+': etichetta sul menu');
    if(label&&(label.left<0||label.right>innerWidth||label.top<0||label.bottom>innerHeight))BAD.add(at+': etichetta fuori');
  },30)}'''


def check_tour(browser):
    seen, shots = [], os.getenv('TOUR_SHOTS')
    page = start(browser, seen=seen)
    before = page.evaluate(STATE)
    page.evaluate(WATCH)
    launch(page)
    speed(page, float(os.getenv('TOUR_SPEED', 4)))
    page.wait_for_function('tourHost.total')
    total = page.evaluate('tourHost.total')
    assert total <= 12, 'il tour deve restare breve'
    for n in range(total):
        page.wait_for_function('n=>tourHost.done>=n||tourHost.missed.length', arg=n, timeout=30000)
        assert not page.evaluate('tourHost.missed'), ('passi saltati', page.evaluate('tourHost.missed'), n)
        page.wait_for_timeout(750)
        assert page.evaluate('tourHost.at') == n, 'il tour deve aspettare Avanti'
        text = page.inner_text('#tourP')
        assert 8 < len(text) <= 100, ('una frase breve per momento', text)
        lines = page.evaluate("Math.round(tourP.offsetHeight/parseFloat(getComputedStyle(tourP).lineHeight))")
        assert lines == 2, ('due righe: la scheda non cambia altezza', text)
        assert text.count('«') == text.count('»') and text[-1] in '.!?', text
        # La scheda resta nello schermo e non copre ciò che indica, se c'è posto.
        fit = page.evaluate('''()=>{const c=tourCard.getBoundingClientRect(),h=tourHole.getBoundingClientRect();
            return [c.top>=0&&c.bottom<=innerHeight&&c.left>=0&&c.right<=innerWidth,+tourHole.style.opacity?Math.max(0,Math.min(c.bottom,h.bottom)-Math.max(c.top,h.top)):0,h.height]}''')
        assert fit[0], (n, fit)
        assert fit[1] < 4, ('scheda sopra il punto indicato', text, fit)
        if shots:
            page.screenshot(path=f'{shots}/{n:02}.png')
        page.click('#tourNext')
    page.wait_for_selector('#tourDlg:not([open])', state='attached')
    page.wait_for_timeout(700)
    assert page.locator('iframe').count() == 0
    # Si torna alla riga da cui si era partiti.
    assert page.locator('#settings.on').count() == 1 and page.evaluate('document.activeElement.id') == 'bTour'
    assert page.evaluate(STATE) == before, 'il tour ha cambiato l’archivio vero'
    assert not seen, seen
    assert not page.problems, page.problems
    assert not page.evaluate('[...BAD]'), page.evaluate('[...BAD]')
    page.close()
    print('check_tour', total, 'OK', flush=True)


def ready_at(page, n):
    page.wait_for_function('n=>tourHost.at===n&&tourHost.done===n&&document.querySelector("#tourNext").matches(".now")', arg=n, timeout=30000)


def check_controls(browser):
    """Il tour aspetta; Avanti in anticipo, Indietro, Rivedi, Salta e chiusura a metà non lasciano niente in sospeso."""
    page = start(browser)
    before = page.evaluate(STATE)
    launch(page)
    page.wait_for_function('tourHost.total')
    # A velocità normale si ha il tempo di leggere prima che succeda qualcosa, e poi il tour aspetta.
    page.wait_for_function('!document.querySelector("#tourDlg.swap")')
    page.wait_for_timeout(1300)
    assert not page.evaluate('tourHost.done>=0')
    ready_at(page, 0)
    page.wait_for_timeout(1500)
    assert page.evaluate('tourHost.at') == 0
    page.evaluate('tourHost.speed=5')
    page.click('#tourNext')
    ready_at(page, 1)
    # Un tocco su + non deve diventare una pressione lunga, nemmeno al ritmo più lento.
    page.evaluate('tourHost.speed=1')
    page.click('#tourNext')
    ready_at(page, 2)
    inside = "s=>document.querySelector('#tourFrame iframe').contentDocument.querySelector(s)"
    assert page.evaluate(inside + "?.hidden!==false", '#addMenu')
    page.evaluate('tourHost.speed=5')
    page.click('#tourNext')
    page.wait_for_timeout(250)
    page.click('#tourNext')   # salta la lettura
    page.wait_for_timeout(60)
    page.click('#tourNext')   # conclude l'azione e prosegue
    ready_at(page, 4)
    assert page.evaluate(inside + "?.hidden===false", '#addMenu')
    # Anche lo swipe, al ritmo reale, deve restare uno swipe e non selezionare la riga.
    page.evaluate('tourHost.speed=1')
    for n, action in ((5, '.act.r'), (6, '.act.l')):
        page.click('#tourNext')
        ready_at(page, n)
        assert page.evaluate(inside + ".matches('.on,:not([hidden])')", '#selbar') is False, n
        assert page.evaluate('''s=>{const d=document.querySelector('#tourFrame iframe').contentDocument,a=d.querySelector('#list .swr[data-sw="luce"] '+s).getBoundingClientRect();
            return !!d.elementFromPoint(a.x+a.width/2,a.y+a.height/2)&&Math.abs(d.querySelector('#list .swr[data-sw="luce"] .row').getBoundingClientRect().x)>40}''', action), n
    page.evaluate('tourHost.speed=5')
    for _ in range(2):
        page.click('#tourPrev')
        page.wait_for_timeout(100)
    ready_at(page, 4)
    page.click('#tourPrev')
    ready_at(page, 3)
    page.click('#tourRe')
    ready_at(page, 3)
    assert not page.evaluate('tourHost.missed'), page.evaluate('tourHost.missed')
    # Il dito vero non arriva all'app dimostrativa.
    assert page.evaluate("document.elementFromPoint(195,300).tagName") != 'IFRAME'
    for _ in range(3):
        page.click('#tourPrev')
        page.wait_for_timeout(120)
    assert page.evaluate('tourHost.at') == 0
    page.keyboard.press('Escape')
    page.wait_for_selector('#tourDlg:not([open])', state='attached')
    page.wait_for_timeout(1500)
    assert page.locator('#settings.on').count() == 1, 'Esc chiude solo il tour'
    assert page.evaluate(STATE) == before
    assert not page.problems, page.problems
    page.close()
    print('check_controls OK')


def check_follows_ui(browser):
    """Una voce in più nel menu del + compare da sola nel tour; un passo senza elemento si salta."""
    source = HTML.read_text(encoding='utf-8')
    entry = '<button role="menuitem" id="addFolder">'
    last = "['#bSet'],h=>h.set(),['#bkState']"
    assert source.count(entry) == 1 and source.count(last) == 1
    cut = source.replace(entry, '<button role="menuitem"><span>Voce di prova</span></button>' + entry)
    page = start(browser, cut.replace(last, last.replace('#bSet', '#manca')))
    launch(page)
    speed(page, 8)
    page.wait_for_function('tourHost.total')
    texts = []
    for n in range(page.evaluate('tourHost.total') - 1):
        ready_at(page, n)
        texts.append(page.inner_text('#tourP'))
        page.click('#tourNext')
    assert any('«Voce di prova» e «Nuova cartella»' in t for t in texts), texts
    page.wait_for_function('!document.querySelector("#tourDlg").open', timeout=20000)
    page.close()
    print('check_follows_ui OK')


def check_plain_link(browser):
    """Aprire a mano l'indirizzo del tour mostra l'archivio normale."""
    page = start(browser)
    page.goto(URL + '?tour=1')
    ready(page)
    page.wait_for_function("document.querySelector('#list').textContent.includes('mio.txt')")
    assert page.evaluate('window.TOUR===null')
    page.close()
    print('check_plain_link OK')


if __name__ == '__main__':
    # Senza argomenti prova tutto; con dei nomi (tour, plain_link, controls, follows_ui) solo quelli.
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        for check in (check_tour, check_plain_link, check_controls, check_follows_ui):
            if not sys.argv[1:] or check.__name__.removeprefix('check_') in sys.argv[1:]:
                check(browser)
        browser.close()
