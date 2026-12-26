"""Miniature di Word, fogli e testi: contenuto, segno del tipo, fallimenti, rinomina, copie e assenza di richieste di rete."""
import io
import json
import os
import sys
import time
import zipfile
from urllib.parse import urlparse
from PIL import Image
from formats import add, close, fixture, local, show
from regression import DB, URL, click, items, load, ready, sync_playwright

W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"'
PNG = io.BytesIO()
Image.new('RGB', (600, 200), (220, 30, 30)).save(PNG, 'PNG')
MARKS = "JSON.parse(localStorage.getItem('archivio.paper')||'{}')"
FAST = "document.dispatchEvent(new Event('visibilitychange'))"


def docx(body, rels='', extra=()):
    out = io.BytesIO()
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('_rels/.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
        z.writestr('word/document.xml', f'<w:document {W}><w:body>{body}</w:body></w:document>')
        z.writestr('word/styles.xml', f'<w:styles {W}><w:style w:styleId="T1"><w:name w:val="heading 1"/></w:style></w:styles>')
        z.writestr('word/_rels/document.xml.rels', f'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">{rels}</Relationships>')
        for name, data in extra:
            z.writestr(name, data)
    return out.getvalue()


def par(text, style=''):
    return f'<w:p>{"<w:pPr><w:pStyle w:val=%r/></w:pPr>" % style if style else ""}<w:r><w:t>{text}</w:t></w:r></w:p>'.replace("'", '"')


def image(rid):
    return f'<w:p><w:r><w:drawing><a:blip r:embed="{rid}"/></w:drawing></w:r></w:p>'


def rel(rid, target, mode=''):
    return f'<Relationship Id="{rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="{target}"{mode}/>'


def pictures(page):
    """Miniature salvate: nome del file -> immagine."""
    raw = page.evaluate("""async()=>{const db=await new Promise(r=>{const q=indexedDB.open('archivio');q.onsuccess=()=>r(q.result)}),t=db.transaction(['thumbs','items']);
      const all=(s,k)=>new Promise(r=>{const q=t.objectStore(s)[k]();q.onsuccess=()=>r(q.result)});
      const [keys,vals,its]=await Promise.all([all('thumbs','getAllKeys'),all('thumbs','getAll'),all('items','getAll')]);db.close();const o={};
      for(let k=0;k<keys.length;k++)o[(its.find(i=>i.id===keys[k])||{name:'?'+keys[k]}).name]=[...new Uint8Array(await vals[k].arrayBuffer())];return o}""")
    return {n: Image.open(io.BytesIO(bytes(b))).convert('RGB') for n, b in raw.items()}


def settled(page, names, seconds=40, read=pictures):
    """Aspetta che ogni file abbia una miniatura o un tentativo fallito, e restituisce le miniature."""
    for _ in range(seconds * 4):
        marks, ids = page.evaluate(MARKS), {i['name']: i['id'] for i in items(page)}
        got = page.evaluate(DB, ['thumbs', 'getAllKeys', None])
        if all(ids[n] in got or marks.get(ids[n]) == 2 for n in names):
            return read(page)
        page.wait_for_timeout(250)
    raise AssertionError((marks, [n for n in names if ids[n] not in got]))


def share(im, test, box=None):
    px = (lambda b: [tuple(b[k:k + 3]) for k in range(0, len(b), 3)])((im.crop(box) if box else im).tobytes())
    return sum(map(test, px)) / len(px)


def dark(p):
    return sum(p) < 330


def red(p):
    return p[0] > 170 and p[1] < 90


def check_kinds(page, asked):
    page.evaluate('window.__leak=0')
    evil = ('<img src="https://spia.example/a.png" onerror="window.__leak=1"><script>window.__leak=1</script>'
            '<svg xmlns="http://www.w3.org/2000/svg" onload="window.__leak=1"><image href="https://spia.example/b.png"/></svg>')
    long = ''.join(par(f'Paragrafo {n} di un documento molto lungo, con parole che si ripetono.') for n in range(9000))
    good = {
        'contratto.docx': docx(par('Contratto di locazione', 'T1') + par('Il presente contratto regola la locazione. ' * 5)),
        'logo.docx': docx(image('i1') + image('i2') + par('Preventivo'), rel('i1', 'media/a.png') + rel('i2', 'https://spia.example/c.png', ' TargetMode="External"'), [('word/media/a.png', PNG.getvalue())]),
        'tabella.docx': docx('<w:tbl>' + ''.join(f'<w:tr><w:tc>{par("Voce " + str(n))}</w:tc><w:tc>{par(str(n * 12))}</w:tc></w:tr>' for n in range(6)) + '</w:tbl>'),
        'lungo.docx': docx(long),
        'movimenti.csv': 'Data;Descrizione;Importo\n02/01/2026;Spesa;-54,20\n03/01/2026;Stipendio;1850,00\n'.encode('cp1252'),
        'lista.txt': 'Lista per il viaggio\n\nPassaporto\nBiglietti\n'.encode(),
        'cinese.txt': ('合同' * 400).encode(),
        'leggimi.md': b'# Titolo\n\nTesto **importante** e un [link](https://spia.example).',
        'config.json': json.dumps({'tema': 'glass', 'lista': [1, 2, 3]}, indent=2).encode(),
        'pagina.html': evil.encode(),
        **{n: b for n, b in fixture('contratto.doc', 'contratto.rtf', 'contratto.odt', 'spese.xls', 'spese.xlsx').items()},
    }
    got = add(page, good)
    pics = settled(page, good)
    assert set(good) <= set(pics), set(good) - set(pics)
    for name in good:
        im = pics[name]
        assert max(im.size) == 360, (name, im.size)
        assert share(im, dark) > .002, (name, share(im, dark))
    assert share(pics['logo.docx'], red, (40, 20, 300, 110)) > .5, share(pics['logo.docx'], red)
    assert share(pics['contratto.docx'], red) == 0
    # La griglia di un foglio ha un'intestazione colorata, un testo no.
    head = lambda p: p[2] - p[0] > 10 and p[0] > 200
    assert share(pics['movimenti.csv'], head) > .05 and share(pics['spese.xlsx'], head) > .05 and share(pics['lista.txt'], head) < .02
    assert page.evaluate(MARKS) == {}
    assert page.evaluate('window.__leak') == 0
    assert not [u for u in asked if urlparse(u).hostname != 'localhost'], asked
    # Le icone cambiano da sole; il tipo è scritto nella riga, non sopra la miniatura.
    page.evaluate("goView('every')") if page.evaluate("typeof goView==='function'") else None
    kinds = page.evaluate("[...document.querySelectorAll('.row[data-id]')].filter(e=>e.querySelector('.ic.page img')).map(e=>e.querySelector('small').textContent.split(' · ')[0])")
    assert {'Word', 'Excel', 'CSV', 'Testo'} <= set(kinds) and page.locator('#list .ty').count() == 0, kinds
    # Nessun campo nuovo nei dati.
    known = {'id', 'kind', 'name', 'type', 'size', 'addedAt', 'text', 'modAt', 'textPartial', 'docIndex'}
    assert all(set(i) <= known for i in items(page)), [set(i) - known for i in items(page)]
    return got


def check_failures(page, asked):
    locked = bytearray(docx(par('Segreto')))
    for at in [i for i in range(len(locked) - 4) if locked[i:i + 4] in (b'PK\3\4', b'PK\1\2')]:
        locked[at + (6 if locked[at + 2] == 3 else 8)] |= 1
    bad = {'vuoto.docx': docx('<w:p/>'), 'zero.txt': b'\n \n', 'rotto.docx': b'PK\3\4' + bytes(500), 'protetto.docx': bytes(locked),
           'rotto.xlsx': b'PK\3\4' + bytes(900), 'vuoto.csv': b';;\n;;\n', 'binario.txt': bytes(range(256)) * 20, 'xml.docx': docx('<w:p><w:r>')}
    other = {'cose.zip': docx(par('x')), 'canzone.mp3': b'ID3' + bytes(300)}
    got = add(page, {**bad, **other})
    assert not settled(page, bad), 'nessuna miniatura'
    marks = page.evaluate(MARKS)
    assert marks == {got[n]['id']: 2 for n in bad}, marks
    # Non si riprova alla riapertura, e chi elimina il file elimina anche il tentativo.
    page.evaluate("window.__n=0")
    page.reload()
    ready(page)
    page.evaluate("()=>{const f=Blob.prototype.arrayBuffer;window.__n=0;Blob.prototype.arrayBuffer=function(){window.__n++;return f.call(this)}}")
    page.wait_for_timeout(6500)
    assert page.evaluate('window.__n') == 0, page.evaluate('window.__n')
    assert page.locator('.ic.page').count() == 0
    # Un tentativo interrotto si ripete una volta sola.
    good = add(page, {'dopo.txt': b'Riga uno'})['dopo.txt']['id']
    page.evaluate(f"id=>localStorage.setItem('archivio.paper',JSON.stringify({{...{MARKS},[id]:1}}))", good)
    assert settled(page, ['dopo.txt']).keys() == {'dopo.txt'}
    # Cambio di estensione: la miniatura del vecchio tipo sparisce, poi nasce quella del nuovo.
    for name, there in (('dopo.zip', False), ('dopo.md', True)):
        show(page, {'id': good})
        page.click('#vTitle')
        page.fill('#vName', name)
        page.keyboard.press('Enter')
        page.wait_for_function("n=>document.querySelector('#vTitle').textContent===n", arg=name)
        page.wait_for_function("async id=>{const db=await new Promise(r=>{const q=indexedDB.open('archivio');q.onsuccess=()=>r(q.result)});const k=await new Promise(r=>{const q=db.transaction('thumbs').objectStore('thumbs').count(id);q.onsuccess=()=>r(q.result)});db.close();return k===0}", arg=good) if not there else None
        close(page)
        if there:
            assert name in settled(page, [name])
        else:
            assert page.locator(f'[data-id="{good}"] .gl').count()


def check_calm(page, asked):
    """Con il visore aperto o l'elenco in movimento non si disegna niente."""
    got = add(page, {'primo.txt': b'Primo'})
    show(page, got['primo.txt'])
    page.wait_for_timeout(5000)
    assert not pictures(page), 'visore aperto'
    close(page)
    stop = time.time() + 5
    while time.time() < stop:
        page.evaluate("window.dispatchEvent(new Event('scroll'))")
        page.wait_for_timeout(200)
    assert not pictures(page), 'elenco in movimento'
    assert 'primo.txt' in settled(page, ['primo.txt'])


def check_backup(page, asked):
    """La miniatura viaggia con la copia; da una copia che non ce l'ha rinasce da sola."""
    add(page, {'nota.txt': b'Testo della nota'})
    before = settled(page, ['nota.txt'])['nota.txt'].tobytes()
    click(page, '#bSet')
    click(page, '#bExport')
    page.wait_for_selector('#bExport.ready', state='attached')
    with page.expect_download() as got:
        click(page, '#bExport')
    copy = got.value.path().read_bytes()
    bare = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(copy)) as old, zipfile.ZipFile(bare, 'w') as new:
        assert 'archivio.paper' not in old.read('_archivio/archivio.json').decode()
        assert [n for n in old.namelist() if n.startswith('_archivio/anteprime/')]
        for n in old.namelist():
            if not n.startswith('_archivio/anteprime/'):
                new.writestr(n, old.read(n))
    for data, there in ((copy, True), (bare.getvalue(), False)):
        context = page.context.browser.new_context(locale='it-IT')
        context.route('**/*', local)
        fresh = context.new_page()
        fresh.goto(URL)
        ready(fresh)
        load(fresh, dict(name='copia.zip', mimeType='application/zip', buffer=data))
        assert bool(pictures(fresh)) == there
        assert settled(fresh, ['nota.txt'])['nota.txt'].tobytes() == before
        context.close()


def check_many(page, asked):
    """Molti documenti già in archivio: tempo per file, blocchi della pagina e memoria."""
    count = int(os.environ.get('MANY', '60'))
    body = par('Relazione', 'T1') + ''.join(par('Una riga di testo qualsiasi per riempire la pagina. ' * 4) for _ in range(150))
    page.evaluate("()=>{window.__long=[];new PerformanceObserver(l=>window.__long.push(...l.getEntries().map(e=>e.duration))).observe({type:'longtask'})}")
    files = {}
    for n in range(count):
        files[f'relazione {n}.docx'] = docx(body.replace('Relazione', f'Relazione {n}'))
        files[f'dati {n}.csv'] = ''.join(f'{r};Voce {r};{r * n}\n' for r in range(500)).encode()
    add(page, files)
    cdp = page.context.new_cdp_session(page)
    heap = lambda: (cdp.send('HeapProfiler.collectGarbage'), cdp.send('Runtime.getHeapUsage')['usedSize'])[1] / 1048576
    before, start = heap(), time.time()
    page.evaluate('window.__long.length=0')
    # I blocchi si leggono prima delle miniature: anche estrarle tutte per la prova ferma la pagina.
    blocks = settled(page, files, 240, lambda p: p.evaluate('window.__long'))
    took, longest = time.time() - start, max(blocks or [0])
    pics = pictures(page)
    assert len(pics) == len(files)
    weight = page.evaluate(DB, ['items', 'getAll', None]) and sum(len(p.tobytes()) for p in pics.values())
    grown = heap() - before
    print(f'  {len(files)} file: {took:.1f} s, {took / len(files) * 1000:.0f} ms a file, blocco più lungo {longest:.0f} ms, memoria JS {grown:+.1f} MB')
    assert weight and longest < 700 and grown < 40, (longest, grown)


def main():
    only = os.environ.get('ONLY')
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
        for check in [check_kinds, check_failures, check_calm, check_backup, check_many]:
            if only and 'check_' + only != check.__name__:
                continue
            context = browser.new_context(locale='it-IT', viewport={'width': 390, 'height': 844}, has_touch=True)
            asked, errors = [], []
            context.on('request', lambda r: asked.append(r.url) if r.url.startswith('http') else None)
            context.route('**/*', local)
            page = context.new_page()
            page.set_default_timeout(20000)
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(URL)
            ready(page)
            check(page, asked)
            assert not errors, (check.__name__, errors)
            context.close()
            print(check.__name__, 'OK')
        browser.close()


if __name__ == '__main__':
    sys.exit(main())
