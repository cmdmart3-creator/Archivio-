"""Protezioni dei dati e comportamenti facili da rompere: spazio esaurito, file illeggibili, copie PDF, avvisi e finestre."""
import base64
import io
import json
import os
import zipfile

import fitz
from formats import add, local
from pdf_copy import data, open_tools, save
from regression import URL, click, items, load, ready, sync_playwright

TINY = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')


def until(page, test, what='condizione non raggiunta'):
    for _ in range(80):
        if test():
            return
        page.wait_for_timeout(100)
    raise AssertionError(what)


def check_voice(page):
    """Con lo spazio esaurito la registrazione resta nel pannello, pronta per un altro tentativo."""
    page.evaluate("""()=>{
      Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>({getTracks:()=>[]})},configurable:true});
      window.MediaRecorder=class{constructor(){this.state='inactive';this.mimeType='audio/webm'}start(){this.state='recording'}
        stop(){this.state='inactive';this.ondataavailable({data:new Blob(['voce'],{type:'audio/webm'})});this.onstop()}};
      const add=IDBObjectStore.prototype.add;window.full=true;
      IDBObjectStore.prototype.add=function(...a){if(window.full&&this.name==='blobs')throw new DOMException('pieno','QuotaExceededError');return add.apply(this,a)}
    }""")
    page.evaluate('openNote(null)')
    page.fill('#nbody', 'Appunto con voce')
    page.evaluate("""()=>{const b=document.createElement('button');b.dataset.action='voice';document.querySelector('#noteTools').append(b);b.click();b.remove()}""")
    page.click('#noteContent button:text("Ferma")')
    page.click('#noteContent button:text("Allega audio")')
    page.wait_for_function("document.querySelector('#notePanel').textContent.includes('Audio non salvato')")
    assert page.locator('#notePanel').evaluate('e=>e.open') and len(items(page)) == 1
    page.evaluate('window.full=false')
    page.click('#noteContent button:text("Allega audio")')
    page.wait_for_function("!document.querySelector('#notePanel').open")
    until(page, lambda: any(i['name'].startswith('Voce-') for i in items(page) if i.get('name')))


def check_memo(page):
    """Annulla riporta l'ultima nota salvata, e svuotare il campo in secondo piano non la elimina."""
    it = add(page, {'conti.txt': b'uno'})['conti.txt']
    memo = lambda: next(i for i in items(page) if i['id'] == it['id']).get('memo')
    page.evaluate("id=>openMemo({id})", it['id'])
    page.fill('#memoText', 'Prima')
    page.click('#memoDone')
    until(page, lambda: memo() == 'Prima')
    page.wait_for_selector('#memoDlg', state='hidden')
    page.evaluate("id=>openMemo({id})", it['id'])
    page.fill('#memoText', 'Prima e dopo')
    hide = "h=>{Object.defineProperty(document,'hidden',{get:()=>h,configurable:true});Object.defineProperty(document,'visibilityState',{get:()=>h?'hidden':'visible',configurable:true});document.dispatchEvent(new Event('visibilitychange'))}"
    page.evaluate(hide, True)
    until(page, lambda: memo() == 'Prima e dopo')
    page.fill('#memoText', '')
    page.evaluate(hide, True)
    page.wait_for_timeout(400)
    assert memo() == 'Prima e dopo'
    page.evaluate(hide, False)
    page.click('#memoDone')
    until(page, lambda: not memo())
    page.click('#tu')
    until(page, lambda: memo() == 'Prima e dopo')


def check_unreadable(page):
    """Un solo file che il dispositivo non riesce più a leggere non blocca il backup degli altri."""
    add(page, {'sano.txt': b'sano', 'rotto.bin': b'x' * 12345})
    page.evaluate("""()=>{const bad=b=>b.size===12345,gone=()=>Promise.reject(new DOMException('perso','NotFoundError'));
      const slice=Blob.prototype.slice,buffer=Blob.prototype.arrayBuffer;
      Blob.prototype.slice=function(...a){const b=slice.apply(this,a);if(bad(this))b.arrayBuffer=gone;return b};
      Blob.prototype.arrayBuffer=function(){return bad(this)?gone():buffer.call(this)}}""")
    click(page, '#bSet')
    click(page, '#bExport')
    page.wait_for_selector('#bExport.ready', state='attached')
    assert 'rotto.bin' in page.inner_text('body')
    with page.expect_download() as download:
        click(page, '#bExport')
    with zipfile.ZipFile(download.value.path()) as z:
        names = z.namelist()
    assert any(n.endswith('sano.txt') for n in names) and not any('rotto' in n for n in names), names


def check_pdf_pages(page):
    """La copia di una pagina non porta con sé, nascoste, le pagine escluse che quella richiama."""
    with fitz.open() as doc:
        for n in range(3):
            doc.new_page(width=300, height=400).insert_text((40, 50), f'Riservato{n}')
        doc[0].insert_link(dict(kind=fitz.LINK_GOTO, page=2, **{'from': fitz.Rect(10, 10, 60, 60)}))
        for n in (0, 1):
            field = fitz.Widget()
            field.field_name, field.field_type = f'campo{n}', fitz.PDF_WIDGET_TYPE_TEXT
            field.field_value, field.rect = f'valore{n}', fitz.Rect(40, 290, 200, 310)
            doc[n].add_widget(field)
        raw = doc.tobytes()
    it = add(page, {'atti.pdf': raw})['atti.pdf']
    open_tools(page, it['id'])
    page.fill('#pdfSources input', '1')
    page.fill('#pdfName', 'Solo la prima')
    save(page)
    key = next(i['id'] for i in items(page) if i['name'] == 'Solo la prima.pdf')
    with fitz.open(stream=data(page, key), filetype='pdf') as new:
        inside = b''.join((new.xref_stream(x) or b'') + new.xref_object(x).encode() for x in range(1, new.xref_length()))
        assert len(new) == 1 and new[0].get_text().startswith('Riservato0')
        assert next(new[0].widgets()).field_value == 'valore0'
    text = inside.decode('latin1')
    for word in ('Riservato1', 'Riservato2', 'valore1'):
        assert word not in text and word.encode().hex() not in text.lower(), word


def check_dialogs(page):
    """Avviso scaduto fuori portata, conferma con il focus e pagina ferma dietro le finestre."""
    add(page, {f'{n}.txt': str(n).encode() for n in range(40)})
    page.evaluate("goView('every')")
    page.evaluate("()=>{window.done=0;toast('Prova',()=>{done++},300)}")
    page.wait_for_function("!document.querySelector('#toast').classList.contains('on')")
    page.evaluate("()=>{const u=document.querySelector('#tu');u.focus();if(document.activeElement===u)u.click()}")
    assert page.evaluate('window.done') == 0
    held = "getComputedStyle(document.documentElement).overflowY==='hidden'"
    page.locator('#bSearch').focus()
    page.evaluate("()=>{ask({title:'Prova',n:1,sub:'',ok:'Sì'}).then(v=>window.answer=v)}")
    page.wait_for_function(held)
    # Nessun contorno su un pulsante che nessuno ha scelto; con Tab si arriva subito ad Annulla.
    assert page.evaluate("document.activeElement.id") == 'dlg' and page.locator('#dlg button:focus-visible').count() == 0
    assert page.locator('#dlg').evaluate("e=>getComputedStyle(e).outlineStyle") == 'none'
    page.keyboard.press('Tab')
    assert page.evaluate("document.activeElement.id") == 'dlgNo'
    page.keyboard.press('Escape')
    page.wait_for_function('window.answer===false&&!(' + held + ')')
    assert page.evaluate("document.activeElement.id") == 'bSearch'
    page.evaluate("document.querySelector('#healthDialog').showModal()")
    page.wait_for_function(held)
    page.evaluate("document.querySelector('#healthDialog').close()")
    page.wait_for_function('!(' + held + ')')
    # La selezione si sente anche con VoiceOver.
    row = page.locator('#list .row[data-id]').first
    page.evaluate("id=>startSel(id)", row.get_attribute('data-id'))
    assert page.locator('#list .row[aria-pressed="true"]').count() == 1
    row.click()
    assert page.locator('#list .row[aria-pressed="true"]').count() == 0


def check_restored(page):
    """Dati di scatto di un tipo sbagliato in una copia non impediscono di aprire la foto."""
    out = io.BytesIO()
    record = dict(id='f', kind='image', type='image/png', size=len(TINY), name='foto.png', zipPath='Foto e video/foto.png',
                  addedAt=1, modAt=1, exif=dict(model={'x': 1}, f='due'))
    with zipfile.ZipFile(out, 'w') as z:
        z.writestr('_archivio/archivio.json', json.dumps(dict(v=2, at=1, items=[record], all=['f'])))
        z.writestr('Foto e video/foto.png', TINY)
    load(page, dict(name='copia.zip', mimeType='application/zip', buffer=out.getvalue()))
    until(page, lambda: items(page))
    page.evaluate("goView('every')")
    page.click('#list [data-id="f"]')
    page.wait_for_selector('#viewer:not([hidden]) #vBody img')
    assert not items(page)[0].get('exif')


def check_folders_back(page):
    """Un backup completo può riportare le cartelle eliminate dopo la copia, con gli elementi rimasti senza cartella."""
    def zipped(at, folders):
        out = io.BytesIO()
        records = [dict(id=i, kind='note', body=f'Nota {i}', addedAt=1, modAt=1, folderId='casa') for i in 'abc']
        with zipfile.ZipFile(out, 'w') as z:
            z.writestr('_archivio/archivio.json', json.dumps(dict(v=2, at=at, items=records, all=list('abc'), folders=folders)))
        return dict(name=f'copia-{at}.zip', mimeType='application/zip', buffer=out.getvalue())

    casa, lavoro = (dict(id=i, name=n, c='sky', at=1, modAt=1) for i, n in (('casa', 'Casa'), ('lavoro', 'Lavoro')))
    old = zipped(5, [dict(casa, memo='Chiavi dal vicino'), lavoro])
    state = lambda: {i['id']: i.get('folderId') for i in items(page)}
    folder = lambda: next(f for f in json.loads(page.evaluate("localStorage.getItem('archivio.folders')")) if f['id'] == 'casa')
    done = lambda: page.wait_for_function("!document.querySelector('#toast').classList.contains('prog')")
    # Su un dispositivo nuovo le cartelle tornano senza domande.
    load(page, old)
    until(page, lambda: state() == dict.fromkeys('abc', 'casa'))
    assert page.locator('#dlg').is_hidden()
    page.evaluate("goView('f:casa')")
    click(page, '[data-fedit]')
    click(page, '#fDel')
    page.click('#dlgAlt')
    until(page, lambda: state() == dict.fromkeys('abc') and folder().get('del'))
    page.evaluate("goView('every')")
    page.evaluate("startSel('c')")
    click(page, '#sFold')
    click(page, '#fMove [data-fid="lavoro"]')
    until(page, lambda: state()['c'] == 'lavoro')
    # Annulla lascia tutto com'è.
    page.set_input_files('#zin', old)
    page.wait_for_selector('#dlg.in:has-text("«Casa»")')
    page.click('#dlgNo')
    page.wait_for_selector('#dlg', state='hidden')
    done()
    assert folder().get('del') and state() == dict(a=None, b=None, c='lavoro')
    # Se la copia più recente fra quelle scelte non ha la cartella, non c'è nulla da chiedere.
    page.set_input_files('#zin', [old, zipped(9, [dict(casa, **{'del': 1}), lavoro])])
    page.wait_for_function("document.querySelector('#tm').textContent.includes('Niente di nuovo')")
    assert page.locator('#dlg').is_hidden() and folder().get('del')
    page.set_input_files('#zin', old)
    page.wait_for_selector('#dlg.in:has-text("«Casa»")')
    page.click('#dlgOk')
    until(page, lambda: state() == dict(a='casa', b='casa', c='lavoro'))
    assert not folder().get('del') and folder()['memo'] == 'Chiavi dal vicino' and folder()['name'] == 'Casa'
    page.wait_for_selector('#toast:has-text("Cartella ripristinata")')


def sheet():
    out, main = io.BytesIO(), 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
    office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
    with zipfile.ZipFile(out, 'w') as z:
        z.writestr('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
                   '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
                   '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
                   '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>')
        z.writestr('_rels/.rels', f'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="a" Type="{office}/officeDocument" Target="xl/workbook.xml"/></Relationships>')
        z.writestr('xl/_rels/workbook.xml.rels', f'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="a" Type="{office}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="b" Type="{office}/styles" Target="styles.xml"/></Relationships>')
        z.writestr('xl/workbook.xml', f'<workbook xmlns="{main}" xmlns:r="{office}"><sheets><sheet name="Uno" sheetId="1" r:id="a"/></sheets></workbook>')
        z.writestr('xl/styles.xml', f'<styleSheet xmlns="{main}"><numFmts count="1"><numFmt numFmtId="170" formatCode="d mmmm yyyy"/></numFmts><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="170" applyNumberFormat="1"/></cellXfs></styleSheet>')
        z.writestr('xl/worksheets/sheet1.xml', f'<worksheet xmlns="{main}"><sheetData><row r="1"><c r="A1" s="1"><v>45366</v></c></row></sheetData></worksheet>')
    return out.getvalue()


def check_texts(page):
    """Lettere divise fra due parole dell'oggetto, emoji nei documenti RTF e mesi dei fogli in italiano."""
    subject = 'Perché così'.encode()
    cut = subject.index('é'.encode()) + 1
    words = '\r\n '.join('=?utf-8?B?' + base64.b64encode(p).decode() + '?=' for p in (subject[:cut], subject[cut:]))
    got = add(page, {'posta.eml': f'From: a@b.it\r\nSubject: {words}\r\n\r\ntesto\r\n'.encode(),
                     'emoji.rtf': rb'{\rtf1\ansi\uc1 Ciao {\b\u-10179?\u-8704?} fine\par}', 'date.xlsx': sheet()})
    assert 'Perché così' in got['posta.eml']['text'], got['posta.eml']['text']
    assert '\U0001F600' in got['emoji.rtf']['text'], got['emoji.rtf']['text']
    assert '15 marzo 2024' in got['date.xlsx']['text'], got['date.xlsx']['text']


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        for check in [check_voice, check_memo, check_unreadable, check_pdf_pages, check_dialogs, check_restored, check_folders_back, check_texts]:
            if os.getenv('ONLY') and 'check_' + os.environ['ONLY'] != check.__name__:
                continue
            context = browser.new_context(locale='it-IT', viewport={'width': 390, 'height': 844}, has_touch=True)
            context.route('**/*', local)
            page = context.new_page()
            page.set_default_timeout(15000)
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
