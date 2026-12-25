"""Cartelle suggerite dentro lo smistamento: proposta, correzione, cartella nuova, Annulla; l'avviso resta quello di prima."""
import json
import os

from playwright.sync_api import sync_playwright
from regression import HTML, URL, ready, serve
from sort import folders

NOTHING = 'Nessun suggerimento'
# Le variabili dell'app sono private: la prova le raggiunge con una funzione aggiunta solo alla pagina servita qui.
MARK = 'const suggestFolder=(()=>{'
PAGE = HTML.read_text(encoding='utf-8')
assert PAGE.count(MARK) == 1
PAGE = PAGE.replace(MARK, 'window.probe=s=>eval(s);' + MARK)


def serve_probe(route):
    if route.request.url == URL:
        route.fulfill(body=PAGE, content_type='text/html')
    else:
        serve(route)


def inside(page, code):
    return page.evaluate('s=>probe(s)', code)


def add(page, files):
    page.set_input_files('#fin', [dict(name=n, mimeType='text/plain', buffer=t.encode()) for n, t in files.items()])
    page.wait_for_function("n=>document.querySelector('#tm').textContent===(n>1?n+' file aggiunti':'Aggiunto')&&!document.querySelector('#toast').classList.contains('prog')", arg=len(files))
    # La pillola del caricamento non parla dei suggerimenti.
    assert page.inner_text('#tu') == 'Metti in cartella'
    page.click('#tu')


def tips(page):
    return {r[0]: r[1:] for r in page.evaluate("[...document.querySelectorAll('.tip')].map(r=>[r.querySelector('b').textContent,r.querySelector('button').textContent,r.querySelector('small').textContent])")}


def names(page):
    return [f['name'] for f in json.loads(page.evaluate("localStorage.getItem('archivio.folders')")) if not f.get('del')]


def moved(page, text):
    page.wait_for_selector('#sortDlg', state='hidden')
    page.wait_for_function("t=>document.querySelector('#tm').textContent===t", arg=text)


def check_flow(page):
    page.evaluate("""()=>localStorage.setItem('archivio.folders',JSON.stringify([{id:'a',name:'Casa',c:'sky',at:1},{id:'b',name:'Auto',c:'coral',at:2},{id:'s',name:'Referti',c:'teal',at:3,smart:{query:'zzz'}}]))""")
    page.reload()
    ready(page)
    add(page, {'Enel_novembre.txt': 'Fornitura di energia elettrica, bolletta di novembre',
               'Polizza_2027.txt': 'Polizza numero 12, contraente Rossi, massimale unico',
               'Referto_analisi.txt': 'Emocromo completo', 'Bozza.txt': 'niente di particolare'})
    got = tips(page)
    assert got['Enel_novembre.txt'][0] == 'Casa' and 'fornitura di energia' in got['Enel_novembre.txt'][1], got
    assert got['Polizza_2027.txt'] == ['Assicurazioni', 'Nel nome: «polizza»'], got
    assert got['Referto_analisi.txt'][0] == 'Salute', got          # una scheda Smart non è una destinazione
    assert got['Bozza.txt'] == ['Scegli', NOTHING], got
    assert names(page) == ['Casa', 'Auto', 'Referti']             # niente nasce prima della conferma
    # Indietro ed Esc tornano ai suggerimenti senza cambiarli; poi si corregge.
    for leave in (lambda: page.click('#sortDone'), lambda: page.keyboard.press('Escape')):
        page.click('.tip:nth-child(2) button')
        assert page.inner_text('#sortTitle') == 'Cartella'
        leave()
        assert page.locator('#sortDlg').is_visible() and tips(page) == got
    page.click('.tip:nth-child(2) button')
    page.click('#sortFolders [data-into="b"]')
    assert tips(page)['Polizza_2027.txt'] == ['Auto', 'Scelta da te']
    assert page.inner_text('#sortGo') == 'Sposta 3 file'
    page.click('#sortGo')
    moved(page, '3 file in 3 cartelle')
    want = {'Enel_novembre.txt': 'Casa', 'Polizza_2027.txt': 'Auto', 'Referto_analisi.txt': 'Salute', 'Bozza.txt': None}
    assert folders(page) == want and 'Salute' in names(page)
    # Annulla rimette i file e toglie la cartella appena nata.
    page.click('#tu')
    page.wait_for_function("!JSON.parse(localStorage.getItem('archivio.folders')).some(f=>f.name==='Salute'&&!f.del)")
    assert set(folders(page).values()) == {None}


def check_learning(page):
    # La correzione fatta su una polizza vale per la successiva.
    inside(page, "moveItems([[...items.values()].find(i=>i.name.startsWith('Polizza')).id],'b',true)")
    add(page, {'Polizza_2028.txt': 'Polizza numero 13, contraente Rossi, massimale unico'})
    assert tips(page) == {'Polizza_2028.txt': ['Auto', 'Simile a «Polizza_2027.txt»']}, tips(page)
    page.click('#sortGo')
    moved(page, '1 file in «Auto»')
    # Il nome di una cartella nel nome del file; un contratto che cita una polizza resta un contratto.
    add(page, {'FotoCasa.txt': 'vuoto', 'Contratto_affitto.txt': 'Locazione. Il conduttore stipula una polizza.'})
    got = tips(page)
    assert got['FotoCasa.txt'] == ['Casa', 'Nel nome: «Casa»'] and got['Contratto_affitto.txt'][0] == 'Contratti', got
    # Togliendo tutto non resta niente da spostare; a mano si torna al pannello di prima.
    for n in (1, 2):
        page.click(f'.tip:nth-child({n}) button')
        page.click('#sortFolders [data-into=""]')
    assert page.locator('#sortGo').is_disabled()
    page.click('#sortHand')
    assert page.locator('#sortFiles button').count() == 2 and page.locator('#sortTips').is_hidden()
    assert page.locator('#sortFolders [data-into=""]').count() == 0
    page.click('#sortDone')
    assert folders(page)['FotoCasa.txt'] is None


def check_late(page):
    # Il testo letto a pannello aperto completa solo la riga vuota.
    add(page, {'Contratto_luce.txt': 'Contratto', 'Pagina.txt': 'xx'})
    assert tips(page)['Pagina.txt'] == ['Scegli', NOTHING]
    inside(page, "updateIndex([...items.values()].find(i=>i.name==='Pagina.txt'),{text:'Scontrino. Documento commerciale'})")
    assert tips(page)['Pagina.txt'][0] == 'Ricevute', tips(page)
    page.click('.tip:nth-child(2) button')
    page.click('#sortFolders .add')
    page.fill('#fIn', 'Spese')
    page.click('#fOk')
    page.wait_for_selector('#sortDlg', state='visible')
    assert tips(page)['Pagina.txt'] == ['Spese', 'Scelta da te']
    # Senza indizi il pannello è quello di sempre.
    page.click('#sortDone')
    add(page, {'zeta.txt': 'qwerty'})
    assert page.locator('#sortTips').is_hidden() and page.locator('#sortFolders').is_visible()
    page.click('#sortDone')


def check_many(page):
    # Con molti file già sistemati il pannello si apre subito.
    ms = inside(page, """(()=>{const t=Array.from({length:500},(_,k)=>'parola'+String.fromCharCode(97+k%26,97+k%23,97+k%19)).join(' ');
      for(let k=0;k<2000;k++)items.set('m'+k,{id:'m'+k,kind:'text',name:'Voce '+k+'.txt',text:t,addedAt:k,folderId:k%2?'a':'b'});
      const list=Array.from({length:20},(_,k)=>({id:'n'+k,kind:'text',name:'Nuovo.txt',text:t,addedAt:1})),at=performance.now();suggestFolder(list);
      const d=performance.now()-at;for(let k=0;k<2000;k++)items.delete('m'+k);return d})()""")
    print('2000 file, 20 nuovi:', round(ms), 'ms')
    assert ms < 2000, ms


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        page = browser.new_page(locale='it-IT', viewport={'width': 390, 'height': 844}, has_touch=True)
        page.route('**/*', serve_probe)
        page.set_default_timeout(8000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(URL)
        ready(page)
        for check in (check_flow, check_learning, check_late, check_many):
            check(page)
            print(check.__name__, 'OK')
        assert not errors, errors
        browser.close()
