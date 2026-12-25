"""Copie di PDF grandi: struttura letta a blocchi, dati dal disco. Verifica con PyMuPDF."""
import base64
import io
import os
import re

import fitz
from PIL import Image
from regression import HTML, URL, items, ready, serve, sync_playwright


def data(page, key):
    return base64.b64decode(page.evaluate("""async id=>{
        const rq=indexedDB.open('archivio');
        const db=await new Promise(a=>rq.onsuccess=()=>a(rq.result));
        const get=db.transaction('blobs').objectStore('blobs').get(id);
        const blob=await new Promise(a=>get.onsuccess=()=>a(get.result));db.close();
        return new Promise((a,no)=>{const r=new FileReader();r.onerror=()=>no(Error(r.error+' '+blob.size));
          r.onload=()=>a(r.result.split(',')[1]);r.readAsDataURL(blob)})
    }""", key))


def picture(seed):
    stream = io.BytesIO()
    Image.effect_noise((60, 80), 40 + seed).convert('RGB').save(stream, 'JPEG')
    return stream.getvalue()


def sample(pages=5, padding=0):
    doc = fitz.open()
    for i in range(pages):
        page = doc.new_page(width=300 + 10 * i, height=400)
        page.insert_text((40, 50), f'Pagina {i + 1} (perché \\ no)')
        page.insert_image(fitz.Rect(40, 80, 200, 280), stream=picture(i) + os.urandom(padding))
        page.draw_circle((150, 330), 30, color=(1, 0, 0))
    if pages < 5:
        return doc
    doc[0].insert_link(dict(kind=fitz.LINK_GOTO, page=2, **{'from': fitz.Rect(10, 10, 60, 60)}))
    doc[1].add_highlight_annot(fitz.Rect(40, 35, 160, 55))
    doc[2].set_rotation(90)
    field = fitz.Widget()
    field.field_name, field.field_type = 'campo', fitz.PDF_WIDGET_TYPE_TEXT
    field.field_value, field.rect = 'valore', fitz.Rect(40, 290, 200, 310)
    doc[3].add_widget(field)
    doc.set_metadata(dict(title='Prova è così', author='Test'))
    return doc


def updated(raw, path):
    """Aggiornamento incrementale: la pagina 2 cambia dopo il primo salvataggio."""
    path.write_bytes(raw)
    with fitz.open(path) as doc:
        doc[1].insert_text((40, 120), 'Testo aggiunto dopo')
        doc.saveIncr()
    return path.read_bytes()


def indirect_length(raw):
    """Lunghezze degli stream in oggetti separati e indice ricostruito a mano."""
    objects = {int(m[1]): m[2] for m in re.finditer(
        rb'(?:^|\n)(\d+) 0 obj\s(.*?)\sendobj(?=\s)', raw, re.S)}
    trailer = re.search(rb'trailer\s*<<(.*?)>>\s*startxref', raw, re.S)[1]
    top = max(objects) + 1
    for n in list(objects):
        body = objects[n]
        found = re.search(rb'/Length (\d+)', body.split(b'stream')[0])
        if b'stream' in body and found:
            objects[top] = found[1]
            objects[n] = body.replace(found[0], b'/Length %d 0 R' % top, 1)
            top += 1
    out, places = b'%PDF-1.4\n', {}
    for n, body in objects.items():
        places[n] = len(out)
        out += b'%d 0 obj\n%s\nendobj\n' % (n, body)
    start = len(out)
    out += b'xref\n0 1\n0000000000 65535 f \n'
    for n, place in places.items():
        out += b'%d 1\n%010d 00000 n \n' % (n, place)
    trailer = re.sub(rb'/Size \d+', b'/Size %d' % top, trailer)
    return out + b'trailer\n<<' + trailer + b'>>\nstartxref\n%d\n%%%%EOF' % start


def pixels(page):
    return page.get_pixmap(dpi=60, annots=True).samples


COPY = """async ([source,indices,recover])=>{
  const L=window.PDFLib;
  const bytes=Uint8Array.from(atob(source),c=>c.charCodeAt(0));
  let doc;try{doc=await pdfLazy(L,new Blob([bytes]),!!recover)}catch(e){return e.locked?'cifrato':'errore '+e.message}
  const out=await L.PDFDocument.create();
  for(const p of await out.copyPages(doc,indices))out.addPage(p);
  const parts=[];const size=await pdfWrite(L,out,b=>{parts.push(b)},()=>{});
  const copy=new Uint8Array(await new Blob(parts).arrayBuffer());
  if(copy.length!==size)return 'dimensione errata';
  let text='';for(let i=0;i<copy.length;i+=8192)text+=String.fromCharCode(...copy.subarray(i,i+8192));
  const result={copy:btoa(text),damage:doc.damage};
  if(recover){
    const fixed=await pdfRepair(new Blob([bytes])),all=new Uint8Array(await fixed.slice(0,fixed.size).arrayBuffer());
    // Letture a cavallo fra il file e l'indice aggiunto.
    const edge=bytes.length-Math.max(0,String.fromCharCode(...bytes.subarray(0,1000)).indexOf('%PDF-'));
    for(const at of [edge-7,edge,edge+3]){
      const part=new Uint8Array(await fixed.slice(at,at+20).arrayBuffer());
      if(part.some((b,i)=>b!==all[at+i]))return 'lettura parziale errata'
    }
    let s='';for(let i=0;i<all.length;i+=8192)s+=String.fromCharCode(...all.subarray(i,i+8192));result.fixed=btoa(s)
  }
  return result
}"""


def check_formats(page, folder):
    with sample() as doc:
        plain = doc.tobytes()
        cases = dict(
            classico=plain,
            compresso=doc.tobytes(garbage=3, deflate=True, use_objstms=1),
            aggiornato=updated(plain, folder / 'a.pdf'),
            aggiornato_compresso=updated(doc.tobytes(use_objstms=1), folder / 'b.pdf'),
            lunghezze=indirect_length(plain),
            prefisso=b'Intestazione di posta\r\n' + plain,
        )
        locked = doc.tobytes(encryption=fitz.PDF_ENCRYPT_AES_256, user_pw='x', owner_pw='y')
    assert b'/ObjStm' in cases['compresso']
    order = [4, 0, 1, 2, 3, 1]
    for name, raw in cases.items():
        result = page.evaluate(COPY, [base64.b64encode(raw).decode(), order])
        assert isinstance(result, dict), (name, result)
        with fitz.open(stream=raw, filetype='pdf') as old, \
                fitz.open(stream=base64.b64decode(result['copy']), filetype='pdf') as new:
            assert not new.is_repaired, name
            assert len(new) == len(order), name
            for at, source in enumerate(order):
                assert new[at].get_text() == old[source].get_text(), (name, source)
                assert pixels(new[at]) == pixels(old[source]), (name, source)
    assert page.evaluate(COPY, [base64.b64encode(locked).decode(), [0]]) == 'cifrato'
    # Un indice sbagliato si segnala: l'app passa alla lettura completa.
    broken = re.sub(rb'startxref\s+\d+', b'startxref\n77', plain)
    assert page.evaluate(COPY, [base64.b64encode(broken).decode(), [0]]).startswith('errore')


def check_damaged(page, folder):
    """Indice ricostruito dal contenuto: copia e file per il visore devono coincidere con l'originale."""
    with sample() as doc:
        plain, packed = doc.tobytes(), doc.tobytes(garbage=3, deflate=True, use_objstms=1)
        locked = doc.tobytes(encryption=fitz.PDF_ENCRYPT_AES_256, user_pw='x', owner_pw='y')
    whole = dict(
        spostato=b'Intestazione di posta\r\n\r\n' + plain,
        compresso_spostato=b'xx\n' + packed,
        aggiornato=b'\n' + updated(plain, folder / 'c.pdf'),
        indice_azzerato=re.sub(rb'\d{10} (\d{5}) n', rb'0000000009 \1 n', plain),
        lunghezze=re.sub(rb'/Length \d+', b'/Length 5', plain),
        senza_fine_oggetto=plain.replace(b'endobj', b''),
        senza_coda=plain[:plain.rindex(b'xref\n0')],
    )
    order = [2, 0, 1, 3, 4]
    for name, raw in whole.items():
        result = page.evaluate(COPY, [base64.b64encode(raw).decode(), order, True])
        assert isinstance(result, dict), (name, result)
        assert not result['damage']['partial'], name
        reference = updated(plain, folder / 'c.pdf') if name == 'aggiornato' else plain
        with fitz.open(stream=reference, filetype='pdf') as old, \
                fitz.open(stream=base64.b64decode(result['copy']), filetype='pdf') as new, \
                fitz.open(stream=base64.b64decode(result['fixed']), filetype='pdf') as fixed:
            assert not new.is_repaired and len(new) == len(fixed) == 5, name
            for at, source in enumerate(order):
                assert new[at].get_text() == old[source].get_text(), (name, source)
                assert pixels(new[at]) == pixels(old[source]), (name, source)
                # PyMuPDF si fida delle lunghezze errate, PDF.js no: qui il file riparato non si confronta.
                if name != 'lunghezze':
                    assert pixels(fixed[source]) == pixels(old[source]), (name, source)
            if name not in ('lunghezze', 'senza_fine_oggetto'):
                assert not fixed.is_repaired, name

    # File interrotto senza elenco delle pagine: si recuperano quelle complete.
    with sample(1) as doc:
        for i in range(3):
            doc.new_page(width=300, height=400).insert_text((40, 50), f'Extra {i}')
        raw = doc.tobytes()
    names = re.findall(rb'(\d+) 0 obj\s*<<\s*/Type\s*/(Catalog|Pages)\b', raw)
    assert len(names) == 2
    for number, _ in names:
        raw = raw.replace(b'\n%s 0 obj' % number, b'\n%s 0 xxx' % number)
    raw = raw[:raw.rindex(b'xref\n0')]
    result = page.evaluate(COPY, [base64.b64encode(raw).decode(), [0, 1, 2, 3], True])
    assert result['damage'] == dict(pages=4, expected=4, partial=True), result['damage']
    for key in ('copy', 'fixed'):
        with fitz.open(stream=base64.b64decode(result[key]), filetype='pdf') as new:
            assert [p.get_text().strip() for p in new][1:] == ['Extra 0', 'Extra 1', 'Extra 2'], key

    assert page.evaluate(COPY, [base64.b64encode(b'x' + locked).decode(), [0], True]) == 'cifrato'
    junk = base64.b64encode(b'%PDF-1.4\n' + os.urandom(300000)).decode()
    assert page.evaluate(COPY, [junk, [0], True]).startswith('errore')


def open_tools(page, key):
    page.locator(f'#list [data-id="{key}"]').first.click()
    page.wait_for_selector('#viewer')
    page.click('#vMore')
    page.click('#vTools')


def save(page):
    page.click('#pdfSave')
    page.wait_for_function("!document.querySelector('#pdfTools').open||"
                           "!document.querySelector('#pdfSave').disabled", timeout=30000)
    assert page.evaluate("!document.querySelector('#pdfTools').open"), page.inner_text('#pdfStatus')
    page.wait_for_selector('#pdfTools', state='hidden')


LEFT = """async()=>{let n=0;const root=await navigator.storage.getDirectory();
  for await(const [,top] of root.entries())for await(const _ of top.entries())n++;return n}"""


def check_large(page, folder):
    """Unione, firma e divisione dall'interfaccia, senza mai leggere il documento intero."""
    with sample(5, 3600000) as doc:
        (folder / 'grande.pdf').write_bytes(doc.tobytes())
    raw = (folder / 'grande.pdf').read_bytes()
    broken = re.sub(rb'startxref\s+\d+', b'startxref\n77', raw)
    (folder / 'rotto.pdf').write_bytes(broken)
    with sample(1) as doc:
        (folder / 'piccolo.pdf').write_bytes(doc.tobytes())
    page.set_input_files('#fin', [folder / n for n in ('grande.pdf', 'piccolo.pdf', 'rotto.pdf')])
    page.wait_for_function("document.querySelectorAll('#list [data-id]').length===3"
                           "&&!document.querySelector('#toast').classList.contains('prog')")
    db = {i['name']: i['id'] for i in items(page)}
    page.evaluate("""()=>{window.longest=0;window.written=0;
      const open=FileSystemFileHandle.prototype.createWritable;
      FileSystemFileHandle.prototype.createWritable=function(){if(this.name.endsWith('.pdf'))written++;return open.call(this)};const read=Blob.prototype.arrayBuffer;
      Blob.prototype.arrayBuffer=function(){longest=Math.max(longest,this.size);return read.call(this)}}""")

    open_tools(page, db['grande.pdf'])
    page.fill('#pdfSources input', '2,1')
    page.select_option('#pdfOther', db['piccolo.pdf'])
    page.fill('#pdfName', 'Unione')
    page.click('#pdfSign summary')
    page.locator('#pdfPad').evaluate("e=>e.scrollIntoView({block:'center'})")
    box = page.locator('#pdfPad').bounding_box()
    page.mouse.move(box['x'] + 10, box['y'] + 10)
    page.mouse.down()
    page.mouse.move(box['x'] + 100, box['y'] + 40, steps=5)
    page.mouse.up()
    save(page)
    made = {i['name']: i['id'] for i in items(page)}
    with fitz.open(stream=data(page, made['Unione.pdf']), filetype='pdf') as new, \
            fitz.open(folder / 'grande.pdf') as old:
        assert [len(p.get_image_info()) for p in new] == [2, 1, 1]
        assert new[0].get_text() == old[1].get_text()
        assert pixels(new[1]) == pixels(old[0])

    open_tools(page, db['grande.pdf'])
    page.fill('#pdfSources input', '3-5')
    page.check('#pdfSplit')
    save(page)
    assert page.evaluate('longest') <= 4 * 1048576
    assert page.evaluate('written') == 4
    parts = sorted((i for i in items(page) if ' - copia - ' in i['name']), key=lambda i: i['name'])
    assert len(parts) == 3
    with fitz.open(folder / 'grande.pdf') as old:
        for at, item in enumerate(parts, 2):
            with fitz.open(stream=data(page, item['id']), filetype='pdf') as new:
                assert len(new) == 1 and pixels(new[0]) == pixels(old[at])
                assert not new.is_repaired

    # Struttura irregolare: indice ricostruito, sempre senza leggere tutto.
    open_tools(page, db['rotto.pdf'])
    page.fill('#pdfSources input', '1')
    page.fill('#pdfName', 'Recuperato')
    save(page)
    key = next(i['id'] for i in items(page) if i['name'] == 'Recuperato.pdf')
    with fitz.open(stream=data(page, key), filetype='pdf') as new:
        assert len(new) == 1 and 'Pagina 1' in new[0].get_text()
    assert page.evaluate('longest') <= 4 * 1048576

    # Senza scrittura su disco il risultato non cambia.
    page.evaluate('delete FileSystemFileHandle.prototype.createWritable')
    open_tools(page, db['grande.pdf'])
    page.fill('#pdfSources input', '5')
    page.fill('#pdfName', 'Memoria')
    save(page)
    key = next(i['id'] for i in items(page) if i['name'] == 'Memoria.pdf')
    with fitz.open(stream=data(page, key), filetype='pdf') as new, fitz.open(folder / 'grande.pdf') as old:
        assert pixels(new[0]) == pixels(old[4])
    # Nessun file provvisorio dimenticato, originale invariato.
    assert page.evaluate(LEFT) == 0
    assert data(page, db['grande.pdf']) == raw


if __name__ == '__main__':
    from pathlib import Path
    from tempfile import TemporaryDirectory
    with sync_playwright() as pw, TemporaryDirectory() as tmp:
        # In incognito IndexedDB conserva solo riferimenti ai file su disco: serve un profilo vero.
        context = pw.chromium.launch_persistent_context(
            Path(tmp) / 'profilo', locale='it-IT', executable_path=os.getenv('CHROMIUM_PATH'), viewport={'width': 375, 'height': 667})
        context.route('**/*', serve)
        context.route('**/vendor/pdf-lib-1.17.1.min.js', lambda r: r.fulfill(
            path=HTML.parent / 'vendor/pdf-lib-1.17.1.min.js', content_type='application/javascript'))
        page = context.new_page()
        page.set_default_timeout(8000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(URL)
        ready(page)
        check_large(page, Path(tmp))
        page.add_script_tag(path=HTML.parent / 'vendor/pdf-lib-1.17.1.min.js')
        page.add_script_tag(path=HTML.parent / 'src/media/pdfcopy.js')
        check_formats(page, Path(tmp))
        check_damaged(page, Path(tmp))
        assert not errors, errors
        print('check_pdf_copy OK')
        context.close()
