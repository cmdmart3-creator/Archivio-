"""Operazioni che si accavallano e file che non si leggono: difetti corretti dalla v178."""
import io
import json
import os
import sys
import tempfile
import zipfile

from regression import HTML, URL, items, ready, serve, sync_playwright

SOURCE = HTML.read_text(encoding='utf-8')
END = SOURCE.rindex('\n}\n</script>')
SOURCE = SOURCE[:END] + '\nwindow.run=s=>eval(s);' + SOURCE[END:]


def route(r):
    if r.request.url == URL:
        r.fulfill(body=SOURCE, content_type='text/html')
    else:
        serve(r)


def run(page, code):
    return page.evaluate("async c=>JSON.parse(JSON.stringify(await run(c)??null))", code)


def start(page, code):
    page.evaluate("c=>{run(c)}", code)


def copy(ids, folders=(), **extra):
    data = io.BytesIO()
    notes = [dict(id=i, kind='note', body='Nota ' + i, addedAt=1, modAt=1, **({'folderId': 'casa'} if folders else {})) for i in ids]
    with zipfile.ZipFile(data, 'w') as z:
        z.writestr('_archivio/archivio.json', json.dumps(dict(v=2, at=5, items=notes, all=list(ids), folders=list(folders), **extra)))
    return dict(name='copia.zip', mimeType='application/zip', buffer=data.getvalue())


def load(page, backup):
    page.set_input_files('#zin', backup)
    page.wait_for_function("run('!IMPORTING&&items.size>0')")


def check_backup_stays_fresh(page):
    """Leggere il testo delle foto o disegnare una miniatura non fa scadere la copia pronta; una modifica vera sì."""
    load(page, copy('a'))
    assert run(page, "(async()=>{const r=bkRev;await updateIndex(items.get('a'),{text:'x'});return bkRev===r&&items.get('a').text})()") == 'x'
    assert run(page, "(async()=>{const r=bkRev;await setFav(['a']);return bkRev>r})()")
    # Nemmeno la miniatura di un documento, disegnata dopo l'importazione, la fa scadere.
    run(page, "addFiles([new File(['Testo che diventa una miniatura'],'uno.txt',{type:'text/plain'})])")
    rev = run(page, "[bkRev,LS.get('archivio.revision')]")
    page.wait_for_function("run(\"[...items.values()].some(i=>i.name==='uno.txt'&&thumbs.has(i.id))\")", timeout=30000)
    page.wait_for_timeout(300)
    assert run(page, "[bkRev,LS.get('archivio.revision')]") == rev


def check_double_tap(page):
    """Il secondo colpo su Ripristina non conferma anche la domanda successiva."""
    backup = copy('ab', [dict(id='casa', name='Casa', c='sky', at=1, modAt=1)], prefs=dict(ui=dict(num='dot', cols=5)))
    load(page, backup)
    run(page, "(()=>{UI.num='sys';UI.cols=4;uiSave()})()")
    start(page, "deleteFolders(['casa'])")
    page.click('#dlg.in #dlgAlt')
    page.wait_for_selector('#dlg', state='hidden')
    page.set_input_files('#zin', backup)
    page.wait_for_selector('#dlg.in:has-text("Casa")')
    page.wait_for_timeout(500)     # fine dell'ingresso
    box = page.locator('#dlgOk').bounding_box()
    x, y = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
    page.touchscreen.tap(x, y)
    page.wait_for_timeout(200)
    page.touchscreen.tap(x, y)
    page.wait_for_timeout(500)
    assert 'impostazioni' in page.inner_text('#dlg.in #dlgT')
    assert run(page, '[UI.num,UI.cols]') == ['sys', 4]
    page.click('#dlgOk')     # passato quell'istante il pulsante risponde
    page.wait_for_function("run('UI.cols')===5")


def check_import_after_void(page):
    """Importare durante i cinque secondi di Annulla rimette ciò che si era eliminato."""
    backup = copy('abc')
    load(page, backup)
    run(page, "changeTrash(['a','b','c'],true)")
    run(page, "voidItems(['a','b','c'],true,'x')")
    assert run(page, 'VOID.size') == 3
    page.set_input_files('#zin', backup)
    page.wait_for_function("run('!IMPORTING&&VOID.size===0&&items.size===3')")
    assert sorted(i['id'] for i in items(page) if not i.get('trashedAt')) == ['a', 'b', 'c']


def check_note_and_star(page):
    """Una modifica che non tocca il testo non impedisce di salvare la nota aperta."""
    load(page, copy('a'))
    run(page, "openNote('a')")
    # La stella è già su disco, ma la memoria è ancora quella di prima.
    run(page, """(async()=>{editNote();$('#nbody').value='Nuovo';
      await tx('items','readwrite',s=>onRead(s.get('a'),i=>{i.fav=9;i.modAt+=5;s.put(i)}));await closeNote()})()""")
    note = items(page)[0]
    assert note['body'] == 'Nuovo' and note['fav'] == 9, note
    # Se è cambiato il testo l'avviso resta.
    run(page, """(async()=>{openNote('a');editNote();$('#nbody').value='Mio';
      await tx('items','readwrite',s=>onRead(s.get('a'),i=>{i.body='Altro';i.modAt+=5;s.put(i)}));await saveNote()})()""")
    assert 'cambiata altrove' in page.inner_text('#toast')
    assert items(page)[0]['body'] == 'Altro'


def check_bad_files(page):
    """Un file illeggibile o rifiutato si dichiara e non ferma gli altri."""
    with tempfile.TemporaryDirectory() as d:
        paths = [os.path.join(d, f'f{n}.txt') for n in range(3)]
        for n, p in enumerate(paths):
            with open(p, 'w') as f:
                f.write(f'testo {n}')
        page.evaluate("""()=>document.addEventListener('change',e=>{window.picked=[...e.target.files];e.stopImmediatePropagation()},{capture:true,once:true})""")
        page.set_input_files('#fin', paths)
        os.remove(paths[1])
        out = run(page, "addFiles(window.picked)")
    assert out['ok'] == 2 and 'f1.txt' in out['err'], out
    out = run(page, """(async()=>{const add=IDBObjectStore.prototype.add;
      IDBObjectStore.prototype.add=function(v,...k){if(v instanceof File&&v.name==='k1.bin')throw new DOMException('x',window.why);return add.call(this,v,...k)};
      const lot=t=>addFiles([0,1,2,3].map(n=>new File([t+n],'k'+n+'.bin'))),r=[];
      for(window.why of ['DataCloneError','QuotaExceededError'])r.push(await lot(window.why));IDBObjectStore.prototype.add=add;return r})()""")
    assert out[0]['ok'] == 3 and 'k1.bin' in out[0]['err'], out
    assert out[1]['ok'] == 1 and 'altri 2 file' in out[1]['err'], out


def check_csv(page):
    """Virgolette mai chiuse, riga sep=, a capo dei vecchi Mac e colonne in più."""
    def csv(text):
        return run(page, 'DOCS.csv(' + json.dumps(text) + ')')
    assert csv('N;M;Q\nVite;"5 pollici;3\nDado;m;1\n') == [['N', 'M', 'Q'], ['Vite', '"5 pollici', '3'], ['Dado', 'm', '1']]
    assert csv('A;B\n"x; y";"r1\nr2 ""c"""\nz;"') == [['A', 'B'], ['x; y', 'r1\nr2 "c"'], ['z', '"']]
    assert csv('sep=;\r\nA;B\r\n1,5;2\r\n') == [['A', 'B'], ['1,5', '2']]
    assert csv('A;B\r1;2\r') == [['A', 'B'], ['1', '2']]
    assert run(page, "gridView([...Array(2100).fill(['a']),['a','b','c']]).querySelector('tr').children.length") == 4
    assert '230' in run(page, "gridView([Array(230).fill('a')]).textContent")


def check_viewer(page):
    """Foto rovinata con avviso; il pizzico su «Apro…» non lascia lo zoom attivo; un terzo dito non fa saltare la foto."""
    run(page, "addFiles([new File(['non sono una foto'],'rotta.jpg',{type:'image/jpeg'}),new File(['PK rotto'],'rotto.docx')])")
    run(page, "openViewer([...items.values()].find(i=>i.name==='rotta.jpg').id)")
    page.wait_for_selector('#vBody .docph:has-text("Anteprima non disponibile")')
    run(page, "closeViewer()")
    page.wait_for_selector('#viewer', state='hidden')
    zoom = run(page, """(async()=>{const read=DOCS.read;DOCS.read=async()=>{await wait(400);throw Error('x')};
      const id=[...items.values()].find(i=>i.name==='rotto.docx').id;await openViewer(id,[id]);
      const t=vb.firstElementChild,ev=(type,...p)=>{const l=p.map((x,i)=>new Touch({identifier:i,target:t,clientX:x,clientY:300}));
        t.dispatchEvent(new TouchEvent(type,{bubbles:true,cancelable:true,touches:l,changedTouches:l}))};
      ev('touchstart',100,200);ev('touchmove',50,300);ev('touchend');await wait(900);DOCS.read=read;return [Z.s,vb.innerText]})()""")
    assert zoom[0] == 1 and 'Anteprima non disponibile' in zoom[1], zoom
    run(page, "closeViewer()")
    page.wait_for_selector('#viewer', state='hidden')
    scale = run(page, """(async()=>{const c=document.createElement('canvas');c.width=600;c.height=400;c.getContext('2d').fillRect(0,0,600,400);
      const b=await new Promise(r=>c.toBlob(r));await addFiles([new File([b],'ok.png',{type:'image/png'})]);
      const id=[...items.values()].find(i=>i.name==='ok.png').id;await openViewer(id,[id]);await wait(400);
      const ev=(type,id,x,y)=>vb.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:id,isPrimary:id===1,pointerType:'touch',clientX:x,clientY:y}));
      ev('pointerdown',1,150,300);ev('pointerdown',2,250,300);ev('pointermove',2,350,300);const a=Z.s;
      ev('pointerdown',3,20,700);ev('pointermove',3,22,702);ev('pointerup',1,150,300);ev('pointermove',2,352,300);const b2=Z.s;
      ev('pointerup',2,352,300);ev('pointerup',3,22,702);return [a,b2]})()""")
    assert scale[0] > 1.5 and abs(scale[0] - scale[1]) < .05, scale


def check_edge_twice(page):
    """Un secondo gesto dal bordo mentre il visore si chiude non lascia il file dopo fuori schermo."""
    run(page, "addFiles([new File(['uno'],'uno.txt'),new File(['due'],'due.txt')])")
    left = run(page, """(async()=>{const id=n=>[...items.values()].find(i=>i.name===n).id;await openViewer(id('uno.txt'));await wait(500);
      closeViewer();const t=document.body,ev=(type,x)=>{const l=type==='touchend'?[]:[new Touch({identifier:1,target:t,clientX:x,clientY:400})];
        t.dispatchEvent(new TouchEvent(type,{bubbles:true,cancelable:true,touches:l,changedTouches:l}))};
      ev('touchstart',5);for(let x=30;x<340;x+=50){ev('touchmove',x);await wait(40)}ev('touchend');await wait(500);
      await openViewer(id('due.txt'));await wait(500);return vw.getBoundingClientRect().left})()""")
    assert left == 0, left


def check_memo_kept(page):
    """Se la nota di un file non si può eliminare, il testo resta nel riquadro."""
    run(page, "addFiles([new File(['uno'],'uno.txt')])")
    text = run(page, """(async()=>{const id=[...items.keys()][0];await writeMemo({id},'Prima','');openMemo({id});$('#memoText').value='Testo lungo';
      await tx('items','readwrite',s=>onRead(s.get(id),i=>{i.memo='Altrove';i.modAt+=5;s.put(i)}));
      $('#memoDel').click();await wait(400);return [$('#memoDlg').open,$('#memoText').value]})()""")
    assert text == [True, 'Testo lungo'], text


def check_narrow_selection(page):
    """Su schermi stretti i pulsanti della selezione restano dentro la capsula e il numero si legge."""
    load(page, copy([f'n{n}' for n in range(32)]))
    run(page, "goView('every')")
    run(page, "startSel()")
    page.click('#sAll')
    for width in (320, 360, 375, 390):
        page.set_viewport_size({'width': width, 'height': 700})
        page.wait_for_timeout(200)
        out = page.evaluate("""()=>{const b=document.querySelector('#selbar'),m=document.querySelector('#sMore'),c=document.querySelector('#sCount');
          return [b.getBoundingClientRect().right-m.getBoundingClientRect().right,c.scrollWidth-c.clientWidth]}""")
        assert out[0] >= 3 and out[1] <= 1, (width, out)


def check_closing(page):
    """Chiudendo un pannello niente lampi, sfocatura tolta solo alla fine e sfondo fermo mentre è coperto."""
    seen = run(page, """(async()=>{const s=$('#search .ss');$('#bSearch').click();await wait(200);const at=+getComputedStyle(s).opacity;closeSearch();
      const o=[at];for(let k=0;k<12&&!$('#search').hidden;k++){await new Promise(requestAnimationFrame);if(!$('#search').hidden)o.push(+getComputedStyle(s).opacity)}await wait(300);return [o,s.style.opacity]})()""")
    assert all(b <= a + .02 for a, b in zip(seen[0], seen[0][1:])) and seen[1] == '', seen
    state = "[getComputedStyle($('#settings')).backdropFilter,getComputedStyle($('.bg'),'::before').animationPlayState]"
    out = run(page, """(async()=>{const st=()=>STATE;$('#bSet').click();await wait(450);const a=st();closeSheet($('#settings'));
      await new Promise(requestAnimationFrame);const b=st();await wait(400);return [a,b,st()]})()""".replace('STATE', state))
    assert 'blur' in out[0][0] and 'blur' in out[1][0] and out[2][0] == 'none', out
    assert 'paused' in out[0][1] and 'running' in out[2][1], out
    out = run(page, """(async()=>{const st=()=>STATE[1];ask({title:'x',sub:'',ok:'ok'});await wait(300);const a=st();
      ask.cur(false);await wait(400);return [a,st()]})()""".replace('STATE', state))
    assert 'paused' in out[0] and 'running' in out[1], out


def check_menu_keys(page):
    # Con la tastiera le frecce passano da tutte le voci visibili del menu, anche con una voce nascosta dalla larghezza.
    page.set_input_files('#zin', copy(['a', 'b']))
    page.wait_for_function("run('!IMPORTING&&items.size===2')")
    page.evaluate("()=>document.querySelector('#list [data-note]').focus()")
    page.keyboard.press('Space')
    page.wait_for_selector('#selbar', state='visible')
    page.focus('#sMore')
    page.keyboard.press('Enter')
    want = page.evaluate("()=>[...document.querySelector('#sFav').closest('.dockmenu').querySelectorAll('button')].filter(b=>b.getClientRects().length).map(b=>b.id)")
    got = []
    for _ in want:
        got.append(page.evaluate('document.activeElement.id'))
        page.keyboard.press('ArrowDown')
    assert len(want) > 1 and got == want, (got, want)


def fingers(page):
    cdp = page.context.new_cdp_session(page)

    def send(kind, *points):
        cdp.send('Input.dispatchTouchEvent', dict(type=kind, touchPoints=[dict(x=x, y=y, id=n) for n, (x, y) in enumerate(points)]))
        page.wait_for_timeout(20)
    return send


def check_second_finger(page):
    # Un secondo dito mentre si aprono i numeri della Home non li lascia a metà.
    page.set_input_files('#zin', copy(['n%d' % n for n in range(40)]))
    page.wait_for_function("run('!IMPORTING&&items.size===40')")
    page.wait_for_timeout(1200)
    run(page, '(hideToast(),scrollTo(0,0),0)')
    touch = fingers(page)
    height = "()=>{const d=document.querySelector('#list>.dash');return Math.round(d.querySelector('.lip').getBoundingClientRect().top-d.getBoundingClientRect().top)}"
    touch('touchStart', (100, 100))
    for y in range(105, 161, 5):
        touch('touchMove', (100, y))
    half = page.evaluate(height)
    touch('touchStart', (100, 160), (250, 500))
    touch('touchMove', (100, 168), (250, 500))
    assert abs(page.evaluate(height) - half - 8) <= 2, (half, page.evaluate(height))
    touch('touchEnd')
    page.wait_for_timeout(1200)
    assert page.evaluate(height) > half + 60, (half, page.evaluate(height))


def check_attachment_folder(page):
    # Un allegato sta nella cartella della sua nota anche per il filtro della ricerca.
    page.set_input_files('#zin', copy(['n'], [dict(id='casa', name='Casa', c='sky', at=1, modAt=1)]))
    page.wait_for_function("run('!IMPORTING&&items.size===1')")
    run(page, "addFiles([new File(['ciao'],'biglietto.txt')],'n')")
    found = run(page, "(()=>{const r=[];openSearch();for(const f of [{},{folder:'*'},{folder:'casa'}]){setFilters(f);$('#sq').value='biglietto';runSearch();r.push(ORDER.search.length)}return r})()")
    assert found == [1, 0, 1], found


def check_reopen_sheet(page):
    # Impostazioni chiuse con lo swipe e riaperte subito: si vedono, senza restare fuori schermo.
    page.evaluate("()=>document.querySelector('#bSet').click()")
    page.wait_for_timeout(500)
    touch = fingers(page)
    touch('touchStart', (5, 400))
    for x in range(20, 260, 20):
        touch('touchMove', (x, 400))
    touch('touchEnd')
    page.wait_for_function("!document.querySelector('#settings').classList.contains('on')")
    state = page.evaluate("()=>{const s=document.querySelector('#settings');document.querySelector('#bSet').click();return [s.style.transform,s.style.opacity]}")
    assert state == ['', ''], state
    page.wait_for_timeout(700)
    assert page.evaluate("()=>{const s=document.querySelector('#settings'),r=s.getBoundingClientRect();return [r.left<20,getComputedStyle(s).opacity,s.style.transition]}") == [True, '1', '']


CHECKS = [check_closing, check_backup_stays_fresh, check_double_tap, check_import_after_void, check_note_and_star, check_bad_files, check_csv, check_viewer,
          check_edge_twice, check_memo_kept, check_narrow_selection,
          check_menu_keys, check_second_finger, check_attachment_folder, check_reopen_sheet]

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
