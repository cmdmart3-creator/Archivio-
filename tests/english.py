"""Lingua: ogni testo ha la traduzione, l'inglese copre tutte le schermate e la scelta segue il telefono o le Impostazioni."""
import base64
import os
from pathlib import Path
import re
import sys

from playwright.sync_api import sync_playwright
from regression import URL, click, items, ready, serve

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import i18n

PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')
WORDS = r'''il lo gli della dello delle dei degli dal dalla di con non sono nel nella sul una uno che questo questa quando dopo ogni
    cartella cartelle elemento elementi nessun nessuna nessuno foto nota cerca aggiungi impostazioni elimina riprova chiudi apri salva
    scegli mostra annulla è già più può così'''
ITALIAN = re.compile(r'(?<![\w-])(' + '|'.join(WORDS.split()) + r')(?![\w-])', re.I)
SHOWN = '''()=>{const out=new Set(),walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  while(walk.nextNode()){const n=walk.currentNode;if(!/^(SCRIPT|STYLE)$/.test(n.parentNode.tagName)&&n.data.trim())out.add(n.data.trim())}
  for(const k of ['aria-label','placeholder','title','alt'])for(const e of document.querySelectorAll('['+k+']'))out.add(e.getAttribute(k));return [...out]}'''


def check_dictionary():
    """Nel codice e nelle pagine nessuna frase italiana resta senza traduzione, e nel dizionario nessuna è di troppo."""
    words = i18n.load(ROOT / 'src/i18n/en.json')
    text, exact, _ = words
    missing, used = [], set()
    for path in sorted((ROOT / 'src').glob('*/*.js')):
        name = path.relative_to(ROOT / 'src').as_posix().removesuffix('.js')
        code = path.read_text(encoding='utf-8')
        parts = i18n.tokens(code)
        assert ''.join(p[1] for p in parts) == code, name
        for kind, body, _ in parts:
            if kind == 'code':
                continue
            plain = (body[1:-1] if kind == 'str' else body).replace("\\'", "'")
            key = next((k for k in (f'{name}:{plain}', plain) if k in exact), None)
            if key:
                used.add(key)
                continue
            for a, b in i18n.segments(plain):
                part = plain[a:b]
                if part in text:
                    used.add(part)
                # Restano fuori le parole chiave per riconoscere i documenti e gli errori interni, mai mostrati.
                elif ITALIAN.search(part) and ' ' in part and len(part) < 400 and not re.search(r'[{}]', part) and name not in ('folders/suggest', 'media/pdfcopy'):
                    missing.append((name, part))
    for path in sorted((ROOT / 'src').glob('*/*.html')):
        for part in i18n.page_texts(path.read_text(encoding='utf-8')):
            if part in text:
                used.add(part)
            elif part not in words[2]:
                missing.append((path.name, part))
    assert not missing, missing
    assert not (extra := [k for k in (*text, *exact) if k not in used]), extra
    assert not (left := [(k, v) for k, v in text.items() if ITALIAN.search(v)]), left


def look(page, where):
    page.wait_for_timeout(200)
    bad = [t for t in page.evaluate(SHOWN) if ITALIAN.search(t)]
    assert not bad, (where, bad)


def check_screens(page):
    assert page.evaluate('[document.documentElement.lang,EN,document.documentElement.style.visibility]') == ['en', True, '']
    look(page, 'Home vuota')
    page.locator('#fin').set_input_files([
        dict(name='alpha.png', mimeType='image/png', buffer=PNG),
        dict(name='beta.txt', mimeType='text/plain', buffer=b'hello'),
        dict(name='invoice.pdf', mimeType='application/pdf', buffer=b'%PDF-1.4 broken')])
    page.wait_for_function("document.querySelector('#toast').textContent.includes('3 files added')")
    look(page, 'Home')
    for f in ('media', 'file', 'folders', 'fav', 'every'):
        page.evaluate("f=>document.querySelector(`#list [data-f2=\"${f}\"]`).click()", f)
        look(page, f)
        click(page, '#bHome')
    click(page, '#bSet')
    look(page, 'Impostazioni')
    for opener in ('#bCustom', '#bNumbers', '#bHomeSet'):
        click(page, opener)
        look(page, opener)
        click(page, '#cBack')
    click(page, '#wBackup')
    click(page, '#bTg')
    look(page, 'Backup')
    click(page, '#pBackup .subBack')
    click(page, '#openHealth')
    page.wait_for_timeout(500)
    look(page, 'Spazio')
    for action in ('#bSpaceScan', '#findDuplicates', '#checkIntegrity'):
        page.evaluate('s=>document.querySelector(s)?.click()', action)
        page.wait_for_timeout(500)
        look(page, action)
    click(page, '#healthClose')
    click(page, '#openRecognition')
    look(page, 'Documenti riconosciuti')
    page.keyboard.press('Escape')
    # Numeri e date con le abitudini della lingua.
    page.locator('#fin').set_input_files([dict(name='big.bin', mimeType='application/octet-stream', buffer=bytes(1572864))])
    page.locator('#list', has_text='File · 1.5 MB · Today').wait_for()


def check_item(page):
    page.evaluate('id=>openItem(id)', next(i['id'] for i in items(page) if i.get('name') == 'beta.txt'))
    page.wait_for_timeout(600)
    look(page, 'Visore')
    page.evaluate("document.querySelector('#vMore').click()")
    look(page, 'Menu del visore')
    click(page, '#vDel')
    page.wait_for_function("document.querySelector('#toast').textContent==='Moved to the trashUndo'")
    click(page, '#tu')
    page.wait_for_timeout(500)
    look(page, 'Annullamento')


def choose(page, value, wait):
    page.locator('#langS').select_option(value)
    page.wait_for_function(wait)
    ready(page)


def check_choice(page):
    """La scelta vale subito, riapre le Impostazioni e resta dopo la ricarica e il ripristino."""
    click(page, '#bSet')
    assert page.locator('#langS').input_value() == 'auto'
    choose(page, 'it', 'window.EN===false')
    page.wait_for_function("document.querySelector('#settings').classList.contains('on')")
    assert page.locator('#settings h2').inner_text() == 'Impostazioni' and page.locator('#langS').input_value() == 'it'
    assert page.evaluate('document.documentElement.lang') == 'it'
    click(page, '#cReset')
    click(page, '#dlgOk')
    page.wait_for_timeout(300)
    assert page.evaluate("JSON.parse(localStorage['archivio.ui']).lang") == 'it'
    assert page.evaluate("!('lang' in (prefsNow().ui||{}))")   # nei backup la lingua non c'è
    choose(page, 'en', 'window.EN===true')
    page.wait_for_function("document.querySelector('#settings').classList.contains('on')")
    assert page.locator('#settings h2').inner_text() == 'Settings'
    assert items(page)


def check_auto(browser):
    for locale, lang, title in (('it-CH', 'it', 'Impostazioni'), ('en-GB', 'en', 'Settings'), ('fr-FR', 'en', 'Settings')):
        page = browser.new_page(locale=locale)
        page.route('**/*', serve)
        page.goto(URL)
        ready(page)
        assert page.evaluate('document.documentElement.lang') == lang, locale
        assert page.locator('#settings h2').text_content() == title, locale
        page.close()


if __name__ == '__main__':
    check_dictionary()
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        page = browser.new_page(viewport=dict(width=390, height=844), has_touch=True, is_mobile=True, locale='en-US')
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.route('**/*', serve)
        page.goto(URL)
        ready(page)
        check_screens(page)
        page.reload()
        ready(page)
        check_item(page)
        page.reload()
        ready(page)
        check_choice(page)
        check_auto(browser)
        assert not errors, errors
        browser.close()
    print('english ok')
