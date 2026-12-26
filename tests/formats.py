"""Formati letti dall'app: RAW, documenti, fogli, archivi, CAD, firme e video da convertire.

I file in fixtures/ sono stati creati con LibreOffice, ezdxf, acad-ts, OpenSSL, FFmpeg e Open CASCADE; i due RAR vengono
dai test di rarfile (licenza ISC). I RAW sono composti qui, con la struttura delle diverse marche."""
import gzip
import io
import os
import random
import struct
import tarfile
import zipfile
import zlib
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


def psd(kind='rgb', size=(300, 200)):
    """Immagine unita di un PSD, sempre dello stesso verde."""
    w, h = size
    n, color = w * h, (10, 200, 30)
    head = lambda channels, depth, mode, table=b'': b'8BPS' + struct.pack('>H6xHIIHH', 1, channels, h, w, depth, mode) + struct.pack('>I', len(table)) + table + bytes(8)
    if kind == 'rle':
        rows = [b''.join(bytes([257 - min(128, w - x), v]) for x in range(0, w, 128)) for v in color]
        return head(3, 8, 3) + b'\0\1' + b''.join(struct.pack('>H', len(r)) * h for r in rows) + b''.join(r * h for r in rows)
    if kind == '16':
        return head(3, 16, 3) + bytes(2) + b''.join(bytes([v, 0]) * n for v in color)
    if kind == 'cmyk':
        return head(4, 8, 4) + bytes(2) + b''.join(bytes([v]) * n for v in (*color, 255))
    if kind == 'tavolozza':
        return head(1, 8, 2, b''.join(bytes([0] * 7 + [v] + [0] * 248) for v in color)) + bytes(2) + b'\7' * n
    return head(3, 8, 3) + bytes(2) + b''.join(bytes([v]) * n for v in color)


def tiff(mode):
    out = io.BytesIO()
    Image.new('RGB', (300, 200), (10, 200, 30)).convert(mode).save(out, 'TIFF')
    return out.getvalue()


def tar(start=''):
    out = io.BytesIO()
    with tarfile.open(fileobj=out, mode='w:gz') as t:
        for name in [start + 'uno.txt', 'perché/' + start + 'èlite.xml']:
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
    page.evaluate("id=>{if(!document.querySelector('[data-id=\"'+id+'\"]'))goView('every')}", it['id'])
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


def rar(names, wrong=None, more=False):
    """RAR 4 senza compressione; «wrong» ha un controllo che non torna, «more» rimanda a un altro volume."""
    def block(kind, flags, head, data=b''):
        body = struct.pack('<BHH', kind, flags, 7 + len(head)) + head
        return struct.pack('<H', zlib.crc32(body) & 0xffff) + body + data
    out = b'Rar!\x1a\x07\0' + block(0x73, 0, bytes(6))
    for name in names:
        data = name.encode() * 50
        crc = zlib.crc32(data) ^ (name == wrong)
        out += block(0x74, 0x8000, struct.pack('<IIBIIBBHI', len(data), len(data), 3, crc, 0x5a000000, 20, 0x30, len(name), 0o100644) + name.encode(), data)
    return out + block(0x7b, 0x4000 | more, b'')


def zipped(files):
    out = io.BytesIO()
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        for name, data in files.items():
            z.writestr(name, data)
    return out.getvalue()


def change(page, item, body):
    """Modifica una voce salvata, come se fosse arrivata da una versione o da una sessione precedente."""
    page.evaluate("""async([id,body])=>{
      const r=indexedDB.open('archivio'),db=await new Promise(a=>r.onsuccess=()=>a(r.result)),tx=db.transaction('items','readwrite'),s=tx.objectStore('items'),q=s.get(id);
      q.onsuccess=()=>{const it=q.result;Function('it',body)(it);s.put(it)};
      await new Promise(ok=>tx.oncomplete=ok);db.close()
    }""", [item['id'], body])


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
    turned = io.BytesIO()
    im = Image.new('RGB', (300, 200), (40, 120, 200))
    im.paste((220, 40, 40), (0, 0, 100, 60))
    im.save(turned, 'TIFF', tiffinfo={274: 6})
    kinds = {k + '.psd': psd(k) for k in ['rle', '16', 'cmyk', 'tavolozza']}
    more = add(page, {**kinds, 'grande.psd': psd('rle', (6000, 4000))})
    for name, it in more.items():
        show(page, it)
        p = picture(page)
        # Oltre i 16 milioni di pixel l'immagine si riduce.
        assert p['w'] == (3000 if name == 'grande.psd' else 300) and near(p['c'], (10, 200, 30)) and near(p['a'], (10, 200, 30)), (name, p)
        close(page)
    got = add(page, {'a.psd': psd(), 'rgb.tif': tiff('RGB'), 'stampa.tiff': tiff('CMYK'), 'girata.tif': turned.getvalue()})
    show(page, got['girata.tif'])
    p = picture(page)
    assert (p['w'], p['h']) == (200, 300) and near(p['b'], (220, 40, 40)), p
    close(page)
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
        if now.get('docIndex', 'try1') != 'try1':
            break
        page.wait_for_timeout(100)
    assert now['docIndex'] == 'done' and 'Punto beta' in now['text'], now


def check_mail(page):
    head = 'From: a@b.it\r\nSubject: prova\r\nMIME-Version: 1.0\r\n'
    mixed = head + 'Content-Type: multipart/mixed; boundary=B\r\n\r\n--B\r\n\r\nTesto principale\r\n\r\nSecondo capoverso\r\n--B\r\nContent-Type: text/html\r\n\r\n<p>Firma<img src="cid:logo 100%"></p>\r\n' \
        '--B\r\nContent-Type: application/pdf\r\nContent-Disposition: attachment; filename="fattura.pdf"; filename*=UTF-8\'\'fattura%20marzo.pdf\r\n\r\nabc\r\n--B--\r\n'
    got = add(page, {'mista.eml': mixed.encode(), 'spazi.eml': (head + 'Content-Transfer-Encoding: quoted-printable\r\n\r\nInizio' + ' ' * 400000 + 'fine\r\n').encode()})
    show(page, got['mista.eml'])
    t = text(page, 'Testo principale')
    assert all(w in t for w in ['Secondo capoverso', 'Firma', 'fattura marzo.pdf']) and 'UTF-8' not in t, t
    close(page)
    assert got['spazi.eml']['docIndex'] == 'done'


def check_structure(page):
    """Numerazione, tabelle, capitoli e file con password."""
    w = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
    para = ''.join(f'<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="{n}"/></w:numPr></w:pPr><w:r><w:t>{t}</w:t></w:r></w:p>' for n, t in [(1, 'uno'), (1, 'due'), (2, 'tre'), (3, 'sette')])
    docx = zipped({'_rels/.rels': '<Relationships/>', 'word/document.xml': f'<w:document {w}><w:body>{para}</w:body></w:document>',
                   'word/numbering.xml': f'<w:numbering {w}><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl></w:abstractNum>'
                   '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="0"/></w:num>'
                   '<w:num w:numId="3"><w:abstractNumId w:val="0"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="7"/></w:lvlOverride></w:num></w:numbering>'})

    def table(inner):
        return '<t:table><t:table-row><t:table-cell>' + inner + '</t:table-cell></t:table-row></t:table>'
    deep = '<x:p>fondo</x:p>'
    for _ in range(18):
        deep = table(deep)
    merged = ('<t:table><t:table-row><t:table-cell t:number-rows-spanned="2"><x:p>Nord</x:p></t:table-cell><t:table-cell><x:p>Gen</x:p></t:table-cell></t:table-row>'
              '<t:table-row><t:covered-table-cell/><t:table-cell><x:p>Feb</x:p></t:table-cell></t:table-row></t:table>')
    odt = zipped({'content.xml': '<o:document-content xmlns:o="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:t="urn:oasis:names:tc:opendocument:xmlns:table:1.0" '
                  'xmlns:x="urn:oasis:names:tc:opendocument:xmlns:text:1.0"><o:body><o:text>' + merged + deep + '</o:text></o:body></o:document-content>'})
    page_of = '<html xmlns="http://www.w3.org/1999/xhtml"><head><title/><script src="a.js"/></head><body><p>Capitolo {}</p></body></html>'
    epub = zipped({'META-INF/container.xml': '<container><rootfiles><rootfile full-path="o.opf"/></rootfiles></container>', '1.xhtml': page_of.format('primo'), '2.xhtml': page_of.format('secondo'),
                   'c.png': b'non e\' un\'immagine',
                   'o.opf': '<package><manifest><item id="a" href="1.xhtml"/><item id="b" href="2.xhtml"/><item id="c" href="c.png" properties="cover-image"/></manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>'})
    locked, other = (zipped({'content.xml': bytes([n]), 'META-INF/manifest.xml': '<manifest><encryption-data/></manifest>'}) for n in (1, 2))
    got = add(page, {'numeri.docx': docx, 'tabelle.odt': odt, 'libro.epub': epub, 'chiuso.odt': locked, 'chiuso.ods': other})
    show(page, got['numeri.docx'])
    text(page, 'sette')
    assert page.locator('#vBody p>span').all_inner_texts() == ['1.', '2.', '3.', '7.']
    close(page)
    show(page, got['tabelle.odt'])
    assert text(page, 'fondo').count('fondo') == 1
    assert page.evaluate("[document.querySelector('#vBody td').rowSpan,document.querySelectorAll('#vBody table')[0].rows[1].cells.length]") == [2, 1]
    close(page)
    show(page, got['libro.epub'])
    assert 'Capitolo primo' in text(page, 'Capitolo secondo')
    close(page)
    for name in ['chiuso.odt', 'chiuso.ods']:
        show(page, got[name])
        text(page, 'protetto da password')
        close(page)
    # Una copertina illeggibile non impedisce la ricerca nel libro; un file che ha già bloccato l'app due volte non si riprova.
    change(page, got['libro.epub'], "delete it.text;delete it.docIndex")
    change(page, got['numeri.docx'], "delete it.text;it.docIndex='try2'")
    page.reload()
    ready(page)
    for _ in range(150):
        now = {i['name']: i for i in items(page)}
        if now['libro.epub'].get('docIndex', 'try1') != 'try1':
            break
        page.wait_for_timeout(100)
    page.wait_for_timeout(500)
    now = {i['name']: i for i in items(page)}
    assert now['libro.epub']['docIndex'] == 'done' and 'primo' in now['libro.epub']['text'], now['libro.epub']
    assert now['numeri.docx']['docIndex'] == 'try2', now['numeri.docx']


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
    got |= add(page, {'banca.csv': 'Estratto di Rossi, Mario\nData;Importo;Nota\n05/03/2026;1.234,56;affitto, marzo\n'.encode(),
                      'banca.xls': b'<table><tr><td>Data</td><td>Importo</td></tr><tr><td>05/03/2026</td><td>1.234,56</td></tr></table>',
                      'date.xlsx': zipped({
                          '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
                          '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
                          'xl/workbook.xml': '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="A" sheetId="1" r:id="r1"/></sheets></workbook>',
                          'xl/_rels/workbook.xml.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
                          'xl/styles.xml': '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cellXfs count="3"><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="22"/></cellXfs></styleSheet>',
                          'xl/worksheets/sheet1.xml': '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" s="1"><v>46086</v></c><c r="B1" s="2"><v>46086.5</v></c></row></sheetData></worksheet>'})})
    for name, wanted in [('banca.csv', ['1.234,56', 'affitto, marzo']), ('banca.xls', ['1.234,56', '05/03/2026']), ('date.xlsx', ['05/03/2026', '05/03/2026 12:00'])]:
        show(page, got[name])
        text(page, wanted[0])
        cells = page.locator('#vBody td').all_inner_texts()
        assert all(w in cells for w in wanted), (name, cells)
        # Una tabella che entra nello schermo lascia allo swipe il gesto orizzontale.
        page.wait_for_function("[...document.querySelectorAll('#vBody .rtab')].every(t=>t.classList.contains('wide')===t.scrollWidth>t.clientWidth+2)")
        close(page)
    show(page, got['leggimi.md'])
    page.wait_for_selector('#vBody h1')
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


def check_damaged(page):
    """Un archivio danneggiato o incompleto non deve sembrare estratto per intero."""
    bad = bytearray(tar('x'))
    bad[-8] ^= 1
    noise = random.Random(2).randbytes(200000)
    files = {'buono.rar': rar(['a.txt', 'b.txt']), 'crc.rar': rar(['c.txt', 'd.txt'], wrong='d.txt'), 'volume.rar': rar(['e.txt'], more=True),
             'crc.tar.gz': bytes(bad), 'corto.tar': gzip.decompress(tar('y'))[:1024], 'buono.tar': gzip.decompress(tar('z')), 'pieno.txt.gz': gzip.compress(noise) + gzip.compress(noise) + bytes(64)}
    for name, short, bad in [('buono.rar', False, 0), ('crc.rar', False, 1), ('volume.rar', True, 0), ('crc.tar.gz', True, 0), ('corto.tar', True, 0), ('buono.tar', False, 0), ('pieno.txt.gz', False, 0)]:
        show(page, add(page, {name: files[name]})[name])
        page.wait_for_selector('#vBody .vunzip')
        assert ('Archivio incompleto' in page.inner_text('#vBody')) == short, name
        page.click('#vBody .vunzip')
        page.wait_for_selector('#viewer', state='hidden')
        if short or bad:
            page.wait_for_function("w=>document.querySelector('#toast').textContent.includes(w)", arg='Archivio incompleto' if short else 'danneggiato')
        else:
            page.wait_for_timeout(700)
            assert 'danneggiat' not in page.inner_text('#toast'), name
        page.reload()
        ready(page)
    assert next(i for i in items(page) if i['name'] == 'pieno.txt')['size'] == 400000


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


def check_blender(page):
    """L'anteprima salvata da Blender: un file vero della 5.3 compresso e i formati delle versioni precedenti."""
    real = fixture('cubo.blend')['cubo.blend']
    # Metà alta rossa e metà bassa blu; nel file le righe partono dal basso.
    pixels = b'\x00\x00\xff\xff' * (128 * 64) + b'\xff\x00\x00\xff' * (128 * 64)

    def old(size, end, shot=True):
        mark = '<' if end == 'v' else '>'
        block = lambda code, data: struct.pack(mark + '4si' + ('Q' if size == '-' else 'I') + 'ii', code, len(data), 1, 0, 1) + data
        return (b'BLENDER' + (size + end).encode() + b'279' + block(b'REND', bytes(72)) * 3 +
                (block(b'TEST', struct.pack(mark + 'ii', 128, 128) + pixels) if shot else b'') + block(b'GLOB', bytes(500)) + b'ENDB' + bytes(20))
    files = {'nuovo.blend': real, 'v64.blend': old('-', 'v'), 'v32.blend': old('_', 'V'), 'gz.blend': gzip.compress(old('-', 'v')),
             'senza.blend': old('-', 'v', False), 'tagliato.blend': old('-', 'v')[:5000], 'finto.blend': bytes(300)}
    got = add(page, files)
    thumbs = page.evaluate("""()=>new Promise(ok=>{const o=indexedDB.open('archivio');o.onsuccess=()=>{const q=o.result.transaction('thumbs').objectStore('thumbs').getAllKeys();
      q.onsuccess=()=>{o.result.close();ok(q.result)}}})""")
    for name in files:
        good = name in ('nuovo.blend', 'v64.blend', 'v32.blend', 'gz.blend')
        assert got[name]['kind'] == 'doc' and (got[name]['id'] in thumbs) == good, name
        show(page, got[name])
        if good:
            p = picture(page)
            assert p['w'] == p['h'] == 512 and '3D: usa GLB' in page.inner_text('#vInfo'), (name, p)
            if name == 'nuovo.blend':
                # Il fondo trasparente diventa grigio scuro e al centro c'è il cubo.
                tone = page.evaluate("""()=>{const i=document.querySelector('#vBody img'),c=document.createElement('canvas'),x=c.getContext('2d');c.width=c.height=512;x.drawImage(i,0,0);
                  return [[20,20],[210,250],[300,270]].map(([a,b])=>x.getImageData(a,b,1,1).data[0])}""")
                assert tone[0] == 44 and tone[1] > tone[2] + 20 and tone[2] > 60, tone
            else:
                assert near(p['a'], (255, 0, 0)) and near(p['c'], (0, 0, 255)), (name, p)
        else:
            text(page, 'senza anteprima' if name != 'finto.blend' else 'non contiene un')
        close(page)


def check_signed(page):
    got = add(page, fixture('contratto.pdf.p7m', 'staccata.pdf.p7m'))
    assert 'perché così è' in got['contratto.pdf.p7m']['text']
    show(page, got['contratto.pdf.p7m'])
    page.wait_for_selector('#vBody canvas')
    assert 'non verificata' in page.inner_text('#vInfo')
    # Se il salvataggio non riesce l'app lo dice e il documento resta disponibile.
    page.evaluate("()=>{const put=IDBObjectStore.prototype.put;window.undo=()=>{IDBObjectStore.prototype.put=put};IDBObjectStore.prototype.put=function(){throw new DOMException('pieno','QuotaExceededError')}}")
    page.click('#vMore')
    page.click('#vSaveIn')
    page.wait_for_function("document.querySelector('#toast').textContent.includes('interrotto')")
    page.evaluate('undo()')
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
        for check in [check_raw, check_pictures, check_documents, check_old, check_mail, check_structure, check_sheets, check_archives, check_damaged, check_drawings, check_blender, check_signed, check_video]:
            if only and 'check_' + only != check.__name__:
                continue
            context = browser.new_context(locale='it-IT', viewport={'width': 390, 'height': 844}, has_touch=True)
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
