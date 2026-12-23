"""Formati letti dall'app: RAW, documenti, fogli, archivi, CAD, firme e video da convertire.

I file in fixtures/ sono stati creati con LibreOffice, ezdxf, acad-ts, OpenSSL, FFmpeg e Open CASCADE; i due RAR vengono
dai test di rarfile (licenza ISC). I RAW sono composti qui, con la struttura delle diverse marche."""
import gzip
import io
import os
import random
import struct
import tarfile
from pathlib import Path
from urllib.parse import unquote, urlparse
from PIL import Image, ImageDraw
from regression import HTML, URL, items, ready, serve, sync_playwright

FIX = Path(__file__).parent / 'fixtures'
MIME = {'.js': 'application/javascript', '.wasm': 'application/wasm'}


def local(route):
    path = HTML.parent / unquote(urlparse(route.request.url).path).lstrip('/')
    if route.request.url.startswith(URL + 'vendor/') and path.is_file():
        route.fulfill(path=path, content_type=MIME.get(path.suffix, 'application/octet-stream'))
    else:
        serve(route)


def jpeg(size=(3000, 2000)):
    im = Image.new('RGB', size, (40, 120, 200))
    ImageDraw.Draw(im).rectangle((0, 0, size[0] // 3, size[1] // 3), fill=(220, 40, 40))
    out = io.BytesIO()
    im.save(out, 'JPEG')
    return out.getvalue()


class Tiff:
    """TIFF little endian minimo: la base di quasi tutti i RAW."""
    SIZE = {1: 'B', 3: 'H', 4: 'I'}

    def __init__(self, magic=b'II*\0'):
        self.b = bytearray(magic + bytes(4))

    def blob(self, data):
        self.b += bytes(len(self.b) % 2)
        at = len(self.b)
        self.b += data
        return at

    def ifd(self, tags, after=0):
        out = b''
        for tag, kind, value in sorted(tags, key=lambda t: t[0]):
            if kind == 2:
                data = value.encode() + b'\0'
                count = len(data)
            elif kind == 7:
                data, count = value, len(value)
            else:
                values = value if isinstance(value, list) else [value]
                count = len(values)
                data = b''.join(struct.pack('<II', *v) if kind == 5 else struct.pack('<' + self.SIZE[kind], v) for v in values)
            if len(data) > 4:
                data = struct.pack('<I', self.blob(data))
            out += struct.pack('<HHI', tag, kind, count) + data.ljust(4, b'\0')
        return self.blob(struct.pack('<H', len(tags)) + out + struct.pack('<I', after))

    def exif(self):
        return self.ifd([(0x829a, 5, [(1, 250)]), (0x829d, 5, [(28, 10)]), (0x8827, 3, 400), (0x9003, 2, '2026:05:04 10:20:30')])

    def done(self, first):
        self.b[4:8] = struct.pack('<I', first)
        return bytes(self.b)


def raws():
    big, small, noise = jpeg(), jpeg((160, 120)), random.Random(1).randbytes(200000)
    out = {}
    # Canon CR2: accanto all'anteprima c'è un JPEG senza perdita, che i browser non aprono.
    t = Tiff()
    preview = t.blob(big)
    sensor = t.blob(b'\xff\xd8\xff\xc3\x00\x0b\x0e\x20\x00\x30\x00\x01\x01\x00\x00\xff\xda' + noise)
    second = t.ifd([(0x103, 3, 6), (0x111, 4, sensor), (0x117, 4, len(noise))])
    out['canon.cr2'] = t.done(t.ifd([(0x10f, 2, 'Canon'), (0x110, 2, 'Canon EOS R5'), (0x112, 3, 6), (0x103, 3, 6), (0x111, 4, preview),
                                     (0x117, 4, len(big)), (0x8769, 4, t.exif())], second))
    # Nikon NEF e simili: anteprima in una tabella secondaria.
    t = Tiff()
    preview = t.blob(big)
    sub = t.ifd([(0x103, 3, 6), (0x201, 4, preview), (0x202, 4, len(big))])
    other = t.ifd([(0x103, 3, 34713), (0x111, 4, 8), (0x106, 3, 32803)])
    out['nikon.nef'] = t.done(t.ifd([(0x10f, 2, 'NIKON CORPORATION'), (0x110, 2, 'NIKON Z 6'), (0x112, 3, 8), (0x14a, 4, [sub, other]), (0x8769, 4, t.exif())]))
    # Sony ARW: dichiarata solo la miniatura, l'immagine grande si trova cercando nel file.
    t = Tiff()
    mini = t.blob(small)
    t.blob(noise)
    t.blob(big)
    out['sony.arw'] = t.done(t.ifd([(0x10f, 2, 'SONY'), (0x110, 2, 'ILCE-7M4'), (0x201, 4, mini), (0x202, 4, len(small)), (0x8769, 4, t.exif())]))
    t = Tiff(b'IIRO')
    t.blob(noise)
    t.blob(big)
    out['olympus.orf'] = t.done(t.ifd([(0x10f, 2, 'OLYMPUS'), (0x110, 2, 'E-M1'), (0x112, 3, 3)]))
    t = Tiff(b'IIU\0')
    out['lumix.rw2'] = t.done(t.ifd([(0x2e, 7, big), (0x10f, 2, 'Panasonic'), (0x110, 2, 'DC-S5')]))
    out['fuji.raf'] = (b'FUJIFILMCCD-RAW 0201' + bytes(64))[:84] + struct.pack('>II', 160, len(big)) + bytes(68) + big + noise

    def box(kind, data):
        return struct.pack('>I', len(data) + 8) + kind + data
    a, b = Tiff(), Tiff()
    first = a.done(a.ifd([(0x10f, 2, 'Canon'), (0x110, 2, 'Canon EOS R6'), (0x112, 3, 8)]))
    second = b.done(b.exif())
    out['canon.cr3'] = (box(b'ftyp', b'crx \0\0\0\1crx isom') + box(b'moov', box(b'uuid', bytes.fromhex('85c0b687820f11e08111f4ce462b6a48') +
                        box(b'CMT1', first) + box(b'CMT2', second))) + box(b'mdat', big + noise))
    # DNG con i soli dati del sensore: si sviluppa.
    w, h = 1200, 800
    rows = [struct.pack('<2H', 3000, 6000) * (w // 2), struct.pack('<2H', 6000, 12000) * (w // 2)]
    data = b''.join(rows) * (h // 2)
    t = Tiff()
    at = t.blob(data)
    one, zero = (1, 1), (0, 1)
    out['sensore.dng'] = t.done(t.ifd([
        (0xfe, 4, 0), (0x100, 4, w), (0x101, 4, h), (0x102, 3, 16), (0x103, 3, 1), (0x106, 3, 32803), (0x10f, 2, 'Prova'), (0x110, 2, 'Sensore'),
        (0x111, 4, at), (0x112, 3, 1), (0x115, 3, 1), (0x116, 4, h), (0x117, 4, len(data)), (0x11c, 3, 1), (0x828d, 3, [2, 2]), (0x828e, 1, [0, 1, 1, 2]),
        (0xc612, 1, [1, 4, 0, 0]), (0xc614, 2, 'Prova Sensore'), (0xc61d, 4, 16383), (0xc621, 5, [one, zero, zero, zero, one, zero, zero, zero, one]),
        (0xc628, 5, [one, one, one]), (0xc65a, 3, 21)]))
    out['rotta.nef'] = b'II*\0' + bytes(300)
    return out


def psd():
    w, h = 300, 200
    im = Image.new('RGB', (w, h), (10, 200, 30))
    return (b'8BPS' + struct.pack('>H6xHIIHH', 1, 3, h, w, 8, 3) + bytes(12) + struct.pack('>H', 0) + b''.join(c.tobytes() for c in im.split()))


def tiff(mode):
    out = io.BytesIO()
    Image.new('RGB', (300, 200), (10, 200, 30)).convert(mode).save(out, 'TIFF')
    return out.getvalue()


def tar():
    out = io.BytesIO()
    with tarfile.open(fileobj=out, mode='w:gz') as t:
        for name in ['uno.txt', 'perché/èlite.xml']:
            info = tarfile.TarInfo(name)
            info.size = len(name)
            t.addfile(info, io.BytesIO(name.encode()[:len(name)]))
    return out.getvalue()


def add(page, files):
    old = len(items(page))
    page.set_input_files('#fin', [dict(name=n, mimeType='', buffer=b) for n, b in files.items()])
    page.wait_for_function('n=>document.querySelectorAll("[data-id]").length>0&&!document.querySelector(".pending")', arg=old)
    for _ in range(300):
        now = items(page)
        if len(now) >= old + len(files):
            return {i['name']: i for i in now}
        page.wait_for_timeout(100)
    raise AssertionError((len(now), old, len(files)))


def show(page, it):
    """Apre il file passando dalla griglia, come fa chi usa l'app."""
    page.evaluate("""id=>document.querySelector('[data-id="'+id+'"]').scrollIntoView({block:'center'})""", it['id'])
    page.click(f'[data-id="{it["id"]}"]')
    page.wait_for_selector('#viewer:not([hidden])')


def close(page):
    page.click('#vClose')
    page.wait_for_selector('#viewer', state='hidden')


def picture(page):
    page.wait_for_function("(()=>{const i=document.querySelector('#vBody img:not(.pquick)');return i&&i.complete&&i.naturalWidth>0})()")
    return page.evaluate("""()=>{const i=document.querySelector('#vBody img'),c=document.createElement('canvas'),x=c.getContext('2d');c.width=c.height=10;x.drawImage(i,0,0,10,10);
      const p=(a,b)=>[...x.getImageData(a,b,1,1).data].slice(0,3);return {w:i.naturalWidth,h:i.naturalHeight,a:p(1,1),b:p(8,1),c:p(8,8)}}""")


def near(a, b, tolerance=30):
    return all(abs(x - y) <= tolerance for x, y in zip(a, b))


def text(page, wanted):
    page.wait_for_function("t=>document.querySelector('#vBody').innerText.includes(t)", arg=wanted)
    return page.inner_text('#vBody')


def check_raw(page):
    red, blue = (220, 40, 40), (40, 120, 200)
    got = add(page, raws())
    for name, model, turned in [('canon.cr2', 'Canon EOS R5', True), ('nikon.nef', 'NIKON Z 6', True), ('canon.cr3', 'Canon EOS R6', True),
                                ('sony.arw', 'ILCE-7M4', False), ('olympus.orf', 'E-M1', False), ('lumix.rw2', 'DC-S5', False), ('fuji.raf', None, False)]:
        it = got[name]
        assert it['kind'] == 'image', name
        if model:
            assert it['exif']['model'] == model, (name, it)
        if name in ('canon.cr2', 'nikon.nef', 'canon.cr3', 'sony.arw'):
            assert it['exif']['iso'] == 400 and it['takenAt'], (name, it)
        show(page, it)
        p = picture(page)
        assert (p['w'], p['h']) == ((2000, 3000) if turned else (3000, 2000)), (name, p)
        # Il riquadro rosso è in alto a sinistra nel sensore: si sposta con l'orientamento dello scatto.
        corners = {'canon.cr2': 'b', 'olympus.orf': 'c'}.get(name, 'a')
        if name not in ('nikon.nef', 'canon.cr3'):
            assert near(p[corners], red), (name, p)
            assert near(p['c' if corners != 'c' else 'a'], blue), (name, p)
        close(page)
    show(page, got['sensore.dng'])
    p = picture(page)
    assert p['w'] == 600 and p['c'][2] > p['c'][0], p
    close(page)
    show(page, got['rotta.nef'])
    text(page, 'Anteprima non disponibile')
    close(page)


def check_pictures(page):
    got = add(page, {'a.psd': psd(), 'rgb.tif': tiff('RGB'), 'stampa.tiff': tiff('CMYK')})
    for it in [got['a.psd'], got['rgb.tif'], got['stampa.tiff']]:
        show(page, it)
        p = picture(page)
        assert p['w'] == 300 and near(p['c'], (10, 200, 30)), (it['name'], p)
        close(page)


def fixture(*names):
    return {n: gzip.decompress((FIX / (n + '.gz')).read_bytes()) if (FIX / (n + '.gz')).exists() and not (FIX / n).exists() else (FIX / n).read_bytes() for n in names}


def check_documents(page):
    got = add(page, fixture('contratto.docx', 'contratto.odt', 'contratto.rtf', 'contratto.doc', 'lancio.pptx', 'lancio.ppt', 'libro.epub'))
    for name in ['contratto.docx', 'contratto.odt', 'contratto.rtf', 'contratto.doc']:
        assert got[name]['docIndex'] == 'done' and 'perché così è' in got[name]['text'], got[name]
        show(page, got[name])
        t = text(page, 'Contratto di prova')
        assert all(w in t for w in ['grassetto', 'Secondo', 'R1C2']), (name, t)
        if name != 'contratto.doc':
            assert picture(page)['w'] == 1600, name
        close(page)
    for name in ['lancio.pptx', 'lancio.ppt']:
        show(page, got[name])
        assert 'Punto beta' in text(page, 'Lancio prodotto')
        close(page)
    show(page, got['libro.epub'])
    assert 'Capitolo due' in text(page, 'Capitolo uno')
    # Il codice contenuto in un libro non si esegue e i collegamenti non sicuri spariscono.
    assert picture(page)['w'] == 1600
    assert page.evaluate("[window.HACK===undefined,document.querySelectorAll('#vBody a[href]').length,document.querySelectorAll('#vBody script,#vBody [onclick],#vBody [onerror]').length]") == [True, 1, 0]
    close(page)
    got |= add(page, fixture('mail.eml', 'posta.msg'))
    show(page, got['posta.msg'])
    assert 'zafferano' in text(page, 'Oggetto è') and 'nota.txt' in page.inner_text('#vBody')
    close(page)
    show(page, got['mail.eml'])
    assert 'Buongiorno Anna' in text(page, 'Preventivo perché sì')
    assert page.evaluate("[...document.querySelectorAll('#vBody img')].every(i=>!i.src||i.src.startsWith('blob:'))"), 'Nessuna immagine remota'
    count = len(items(page))
    page.click('#vBody .vunzip')
    page.wait_for_selector('#viewer', state='hidden')
    for _ in range(100):
        if len(items(page)) == count + 2:
            break
        page.wait_for_timeout(100)
    saved = {i['name']: i for i in items(page)}
    assert saved['nota.txt']['folderId'] and saved['nota.txt']['folderId'] == saved['spese è.xlsx']['folderId']


def check_old(page):
    """Un documento aggiunto prima che l'app lo leggesse riceve da solo testo cercabile e miniatura."""
    it = add(page, fixture('lancio.pptx'))['lancio.pptx']
    page.evaluate("""async id=>{
      const r=indexedDB.open('archivio'),db=await new Promise(a=>r.onsuccess=()=>a(r.result)),tx=db.transaction('items','readwrite'),s=tx.objectStore('items'),q=s.get(id);
      q.onsuccess=()=>{const it=q.result;delete it.text;delete it.docIndex;s.put(it)};
      await new Promise(ok=>tx.oncomplete=ok);db.close()
    }""", it['id'])
    page.reload()
    ready(page)
    for _ in range(200):
        now = items(page)[0]
        if now.get('docIndex'):
            break
        page.wait_for_timeout(100)
    assert now['docIndex'] == 'done' and 'Punto beta' in now['text'], now


def check_sheets(page):
    got = add(page, {**fixture('spese.xlsx', 'spese.xls'), 'dati.csv': 'nome;città\n"Rossi; Mario";Forlì\n'.encode(),
                     'leggimi.md': b'# Titolo\n\nTesto **forte** <img src=x onerror="window.HACK=1">\n\n- a\n- b\n'})
    for name in ['spese.xlsx', 'spese.xls']:
        assert 'zucchina' in got[name]['text'], name
        show(page, got[name])
        assert '1.234,50' in text(page, 'Voce 1') and '22%' in page.inner_text('#vBody')
        rows = '#vBody tbody tr'
        assert page.locator(rows).count() == 200
        page.locator('#vBody .rgrid>.vunzip').scroll_into_view_if_needed()
        page.click('#vBody .rgrid>.vunzip')
        assert page.locator(rows).count() == 261 and page.locator('#vBody .rgrid>.vunzip').count() == 0
        page.locator('#vBody .vtabs button').nth(1).click()
        text(page, 'zucchina')
        close(page)
    show(page, got['dati.csv'])
    text(page, 'Forlì')
    assert page.locator('#vBody td').nth(2).inner_text() == 'Rossi; Mario'
    close(page)
    show(page, got['leggimi.md'])
    text(page, 'Titolo')
    assert page.evaluate("[document.querySelector('#vBody h1').textContent,document.querySelectorAll('#vBody li').length,window.HACK===undefined]") == ['Titolo', 2, True]
    close(page)


def check_archives(page):
    got = add(page, {**fixture('cose.7z', 'rar5-subdirs.rar'), 'cose.tar.gz': tar(), 'solo.txt.gz': gzip.compress(b'ciao')})
    for name, inside in [('cose.7z', 'foto.png'), ('cose.tar.gz', 'perché/èlite.xml'), ('rar5-subdirs.rar', 'sub/üȵĩöḋè/file.txt'), ('solo.txt.gz', 'solo.txt')]:
        show(page, got[name])
        text(page, inside)
        if name == 'rar5-subdirs.rar':
            close(page)
            continue
        old = {i['id'] for i in items(page)}
        page.click('#vBody .vunzip')
        page.wait_for_selector('#viewer', state='hidden')
        want = 1 if name == 'solo.txt.gz' else 2
        for _ in range(100):
            new = [i for i in items(page) if i['id'] not in old]
            if len(new) == want:
                break
            page.wait_for_timeout(100)
        assert len(new) == want and any(i['name'] == inside.split('/')[-1] for i in new), (name, new)
        page.click('#fback') if page.locator('#fback').is_visible() else None
        page.reload()
        ready(page)
    got |= add(page, {**fixture('rar5-psw.rar'), 'rotto.rar': b'Rar!' + bytes(100)})
    show(page, got['rar5-psw.rar'])
    text(page, 'protetti da password')
    close(page)
    show(page, got['rotto.rar'])
    text(page, 'non leggibile')
    close(page)


def check_drawings(page):
    got = add(page, fixture('pianta-AC1015.dwg', 'pianta-AC1032.dwg', 'metri.dxf', 'r12.dxf', 'staffa.sldprt', 'cubo.iges', 'cubo.brep'))
    for name in ['pianta-AC1015.dwg', 'pianta-AC1032.dwg', 'metri.dxf', 'r12.dxf']:
        show(page, got[name])
        p = picture(page)
        assert max(p['w'], p['h']) >= 2300, (name, p)
        # Il disegno occupa il foglio: coordinate perse darebbero un quadro quasi bianco.
        ink = page.evaluate("""()=>{const i=document.querySelector('#vBody img'),c=document.createElement('canvas'),x=c.getContext('2d');c.width=c.height=400;x.drawImage(i,0,0,400,400);const d=x.getImageData(0,0,400,400).data;
          const rows=new Set(),cols=new Set();for(let n=0;n<d.length;n+=4)if(d[n]<200||d[n+1]<200||d[n+2]<200){rows.add(n/4/400|0);cols.add(n/4%400)}return [rows.size,cols.size]}""")
        assert min(ink) > 300, (name, ink)
        close(page)
    show(page, got['staffa.sldprt'])
    assert picture(page)['w'] == 1600 and 'Solo anteprima' in page.inner_text('#vInfo')
    close(page)
    for name in ['cubo.iges', 'cubo.brep']:
        show(page, got[name])
        page.wait_for_function("document.querySelector('#vInfo').textContent.includes('40 × 20 × 10 mm')", timeout=60000)
        close(page)


def check_signed(page):
    got = add(page, fixture('contratto.pdf.p7m', 'staccata.pdf.p7m'))
    assert 'perché così è' in got['contratto.pdf.p7m']['text']
    show(page, got['contratto.pdf.p7m'])
    page.wait_for_selector('#vBody canvas')
    assert 'non verificata' in page.inner_text('#vInfo')
    page.click('#vMore')
    page.click('#vSaveIn')
    for _ in range(100):
        new = [i for i in items(page) if i['name'] == 'contratto.pdf']
        if new:
            break
        page.wait_for_timeout(100)
    assert new and new[0]['kind'] == 'pdf'
    close(page)
    show(page, got['staccata.pdf.p7m'])
    text(page, 'non contiene il documento')
    close(page)


def check_video(page):
    """Un video TS cambia contenitore; se il browser non ha i codec H.264 si controlla solo il risultato."""
    got = add(page, {**fixture('av.ts'), 'codice.ts': b'const x:number=1;\n' * 30, 'vecchio.avi': b'RIFF' + bytes(500)})
    assert got['av.ts']['kind'] == 'video' and got['codice.ts']['kind'] == 'text'
    show(page, got['av.ts'])
    page.wait_for_function("document.querySelector('#vSaveIn')&&document.querySelector('#toast').textContent.includes('Salva la copia MP4')")
    assert page.locator('#vBody video').count() == 1
    close(page)
    show(page, got['vecchio.avi'])
    text(page, 'Si può convertire qui')
    # Senza rete la conversione spiega perché non parte.
    page.click('#vBody .vunzip')
    text(page, 'serve la connessione')
    close(page)


def main():
    only = os.environ.get('ONLY')
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
        for check in [check_raw, check_pictures, check_documents, check_old, check_sheets, check_archives, check_drawings, check_signed, check_video]:
            if only and 'check_' + only != check.__name__:
                continue
            context = browser.new_context(viewport={'width': 390, 'height': 844}, has_touch=True)
            context.route('**/*', local)
            page = context.new_page()
            page.set_default_timeout(20000)
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(URL)
            ready(page)
            check(page)
            assert not errors, (check.__name__, errors)
            context.close()
            print(check.__name__, 'OK')
        browser.close()


if __name__ == '__main__':
    main()
