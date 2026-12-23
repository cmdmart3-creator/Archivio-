"""Verifica riordino, spazio disponibile e voci opzionali nelle Impostazioni."""
import os
import sys
from pathlib import Path
from html.parser import HTMLParser


def check_markup():
    # Ogni controllo resta nella pagina giusta: prima schermata o sottopagina.
    class Settings(HTMLParser):
        def __init__(self):
            super().__init__()
            self.ids = {}
            self.page = None
        def handle_starttag(self, tag, attrs):
            a = dict(attrs)
            if tag == "section":
                self.page = a.get("id")
            if "id" in a:
                assert a["id"] not in self.ids
                self.ids[a["id"]] = (tag, self.page, a)
    root = Path(__file__).resolve().parents[1]
    parser = Settings()
    parser.feed((root / "src/settings/settings.html").read_text())
    ids = parser.ids
    pages = {
        "settings": ["wBackup", "wCreate", "bCustom", "bHomeSet", "bArchiveSet", "bFeatures", "bInfoSet", "bGuide"],
        "pBackup": ["bExport", "bkFileDownload", "bkStatus", "bImport", "vLast", "bTg", "tgP"],
        "pArchive": ["vSpace", "vCount", "vContent", "vOther", "vStorageBar", "openHealth", "openRecognition", "openVault", "bTrash", "vTrash"],
        "pTools": ["ocrT", "vOcr", "featuresList", "featureDone"],
        "pInfo": ["infoControls", "vVer"],
        "pGuide": ["guideList"],
    }
    for page, names in pages.items():
        for name in names:
            assert ids[name][1] == page, (name, page)
    for sub in ["pBackup", "pArchive", "pTools", "pInfo", "pGuide"]:
        assert "inert" in ids[sub][2] and "subp" in ids[sub][2]["class"]
    # Spazio e controlli, Documenti e scadenze e la guida di Condividi sono sempre visibili; la Cassaforte dipende dall'interruttore.
    assert "hidden" in ids["openVault"][2]
    for button in ["openHealth", "openRecognition"]:
        assert "hidden" not in ids[button][2]
    assert ids["ocrT"][2]["type"] == "checkbox"
    assert ids["bkStatus"][2]["role"] == "status"
    print("check_settings_markup OK")


def check_settings(page):
    from regression import URL, ready, click
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(URL)
    ready(page)
    click(page, '#bSet')
    page.wait_for_selector('#settings.on')
    # Una riga per il backup al posto dei riquadri; con l'archivio vuoto non chiede niente.
    assert page.locator('#settings .cgt, #settings .dcard').count() == 0
    assert page.locator('#wBackupT').inner_text() == 'Nessun backup'
    assert page.locator('#wBackupState').inner_text() == 'Archivio vuoto'
    assert page.locator('#wCreate').is_hidden()
    assert page.locator('#sTools').inner_text().endswith('su 2')
    assert page.locator('#vCount').inner_text() == '0'
    assert page.locator('#vLast').inner_text() == 'Mai'
    assert page.locator('#bExport').inner_text() == 'Crea backup'

    # La riga Backup apre la sua pagina; Indietro riporta alla voce di partenza.
    click(page, '#wBackup')
    page.wait_for_selector('#pBackup.on')
    assert page.locator('#settings').evaluate('el=>el.inert')
    assert page.locator('#bExport').is_visible()
    page.keyboard.press('Escape')
    page.wait_for_selector('#pBackup:not(.on)')
    assert page.locator('#settings.on').count() == 1
    assert page.evaluate("document.activeElement.id") == 'wBackup'

    page.click('#bCustom')
    page.wait_for_selector('#custom.on')
    assert page.locator('#cTabs button[aria-pressed="true"]').inner_text() == 'Sfondo'
    # Aspetto non ripete i contenuti della Home, già raggiungibili dalla voce Home.
    assert page.locator('#cTabs button:visible').all_text_contents() == ['Sfondo', 'Numeri', 'Media']
    assert page.locator('#cTitle').inner_text() == 'Aspetto'
    click(page, '#cBack')
    page.wait_for_selector('#custom:not(.on)', state='attached')
    assert page.locator('#sAspetto').inner_text() == 'Sfondo satinato'
    page.click('#bHomeSet')
    page.wait_for_selector('#custom.on')
    assert page.locator('#cTabs').is_hidden() and page.locator('#cTitle').inner_text() == 'Home'
    assert page.locator('[data-custom-page="home"]').is_visible()
    click(page, '#cBack')
    page.wait_for_selector('#custom:not(.on)')

    page.click('#bFeatures')
    page.wait_for_selector('#pTools.on')
    assert page.locator('#ocrT').is_visible()
    assert page.locator('[data-feature]').count() == 2
    assert page.locator('#feature-notes').is_hidden()   # nessuna nota autonoma
    page.locator('#feature-vault').check()
    assert page.locator('#shareGuide').count() == 0
    click(page, '#featureDone')
    page.wait_for_selector('#pTools:not(.on)')
    assert page.locator('#sTools').inner_text() == ('2 scelte attive' if page.locator('#ocrT').is_checked() else '1 scelta attiva') + ' su 2'
    page.click('#bArchiveSet')
    page.wait_for_selector('#pArchive.on')
    for selector in ['#openHealth', '#openRecognition', '#openVault']:
        assert page.locator(selector).is_visible()
    click(page, '#pArchive .subBack')

    # Tutte le pagine restano dentro lo schermo, anche con il testo ingrandito.
    for sheet, opener in [('#settings', None), ('#pBackup', '#wBackup'), ('#pArchive', '#bArchiveSet'),
                          ('#pTools', '#bFeatures'), ('#pInfo', '#bInfoSet'), ('#pGuide', '#bGuide')]:
        if opener:
            page.set_viewport_size(dict(width=390, height=844))
            click(page, opener)
            page.wait_for_selector(sheet + '.on')
        if sheet == '#pGuide':
            page.evaluate("document.querySelectorAll('#guideList details').forEach(d=>d.open=true)")
        for width, height in [(320, 650), (390, 844), (430, 932), (650, 320)]:
            page.set_viewport_size(dict(width=width, height=height))
            for zoom in [1, 1.2]:
                page.evaluate("z=>document.documentElement.style.setProperty('--tz',z)", zoom)
                page.wait_for_timeout(450)
                assert page.evaluate("""s=>{
                    const body=document.querySelector(s+' .setBody');
                    const bounds=body.getBoundingClientRect();
                    const visible=[...body.querySelectorAll('.grp,.row,.setStats,.setInfo,.bkNow')].filter(el=>el.getClientRects().length);
                    return body.scrollWidth<=body.clientWidth+1&&visible.every(el=>{
                        const r=el.getBoundingClientRect();
                        return r.left>=bounds.left-1&&r.right<=bounds.right+1&&el.scrollWidth<=el.clientWidth+1;
                    })
                }""", sheet), (sheet, width, height, zoom)
                # Alto quanto il contenuto, ancorato in basso, mai oltre lo schermo; se non ci sta scorre.
                top, gap, blank = page.evaluate("""s=>{
                    const el=document.querySelector(s),r=el.getBoundingClientRect(),b=el.querySelector('.setBody');
                    const last=[...b.children].filter(x=>x.getClientRects().length).pop().getBoundingClientRect().bottom;
                    return [r.top,innerHeight-r.bottom,b.scrollHeight>b.clientHeight+1?0:r.bottom-last]
                }""", sheet)
                assert top >= 11 and abs(gap - 8) <= 1 and blank <= 32, (sheet, width, height, zoom, top, gap, blank)
        if sheet == '#pInfo':
            page.evaluate("document.querySelector('#pInfo .setBody').scrollTop=1e6")
            assert page.locator('#vVer').evaluate("""el=>el.getBoundingClientRect().bottom<=
                document.querySelector('#pInfo .setBody').getBoundingClientRect().bottom+1""")
            assert page.locator('#vVer').inner_text().startswith('Archivio · versione')
        if opener:
            click(page, sheet + ' .subBack')
            page.wait_for_selector(sheet + ':not(.on)')
    page.set_viewport_size(dict(width=390, height=844))
    page.evaluate("document.documentElement.style.setProperty('--tz',1);document.querySelector('#settings .setBody').scrollTop=0")
    page.wait_for_timeout(450)
    if os.getenv('SETTINGS_SCREENSHOT'):
        page.screenshot(path=os.environ['SETTINGS_SCREENSHOT'])

    # Info e accessibilità: il testo ingrandito vale per tutta l'app.
    click(page, '#bInfoSet')
    click(page, '#pInfo .seg[data-k="text"] [data-v="1.2"]')
    assert page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--tz').trim()") == '1.2'
    click(page, '#pInfo .seg[data-k="text"] [data-v="1"]')
    click(page, '#pInfo .subBack')

    # La pagina Backup si apre dalla riga in cima, non da una categoria.
    assert page.locator('#bBackupSet').count() == 0
    # Giorni di calendario: le 23:15 di ieri sono «ieri» anche dopo meno di 24 ore.
    assert page.evaluate("(()=>{const d=new Date();d.setDate(d.getDate()-1);d.setHours(23,15,0,0);return calDays(+d)})()") == 1
    assert page.evaluate("calDays(Date.now())") == 0 and page.evaluate("calDays(Date.now()+36e5*30)") == 0
    click(page, '#wBackup')
    page.click('#bTg')
    assert page.locator('#tgP').is_visible()
    page.click('#bTg')
    assert page.locator('#tgP').is_hidden()
    click(page, '#pBackup .subBack')
    # Chiudere le Impostazioni chiude anche una sottopagina aperta.
    click(page, '#bArchiveSet')
    page.evaluate("closeSheet(document.querySelector('#settings'))")
    page.wait_for_selector('#pArchive:not(.on)')
    assert page.locator('#settings').evaluate('el=>!el.classList.contains("on")')
    assert not errors, errors


def check_guide(page):
    from regression import URL, ready, click
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(URL)
    ready(page)
    click(page, '#bSet')
    page.click('#bGuide')
    page.wait_for_selector('#pGuide.on')
    topics = page.locator('#guideList details')
    count = topics.count()
    assert count == 9 and page.locator('#guideList details[open]').count() == 0
    # Icone esistenti: un nome sbagliato lascerebbe un simbolo vuoto.
    assert page.evaluate("[...document.querySelectorAll('#guideList svg,#bGuide svg')].every(s=>s.childElementCount)")
    for n in range(count):
        topic = topics.nth(n)
        topic.locator('summary').click()
        assert topic.locator('dl').is_visible()
        topic.locator('summary').click()
        assert topic.locator('dl').is_hidden()
    # Ogni pulsante apre una sola pagina, quella della sua riga; Indietro riporta alla riga.
    target = {'wBackup': 'pBackup', 'bArchiveSet': 'pArchive', 'bFeatures': 'pTools', 'bHomeSet': 'custom', 'bCustom': 'custom'}
    page.evaluate("document.querySelectorAll('#guideList details').forEach(d=>d.open=true)")
    for n in range(page.locator('[data-go]').count()):
        button = page.locator('[data-go]').nth(n)
        row, label = button.get_attribute('data-go'), button.inner_text()
        button.click()
        page.wait_for_selector('#' + target[row] + '.on')
        assert page.locator('.subp.on,#custom.on').count() == 1, row
        assert label == 'Apri ' + page.locator('#' + target[row] + ' h2').inner_text(), (row, label)
        page.keyboard.press('Escape')
        page.wait_for_selector('#' + target[row] + ':not(.on)', state='attached')
        assert page.evaluate('document.activeElement.id') == row
        click(page, '#bGuide')
        page.wait_for_selector('#pGuide.on')
    page.keyboard.press('Escape')
    assert page.evaluate('document.activeElement.id') == 'bGuide'
    assert not errors, errors
    print('check_guide OK')


def check_archive_space(page):
    from regression import URL, ready, click, items
    # La stima del browser è controllata; i contenuti hanno byte reali.
    page.add_init_script('''(() => {
        window.testUsage=127*1024;
        navigator.storage.estimate=async()=> {
            if(window.testUsage===null)throw Error('Stima non disponibile');
            return {usage:window.testUsage};
        }
    })()''')
    page.goto(URL)
    ready(page)
    page.evaluate('''async () => {
        const q=indexedDB.open('archivio');
        const db=await new Promise(r=>q.onsuccess=()=>r(q.result));
        const t=db.transaction(['items','blobs'],'readwrite'), it=t.objectStore('items'), b=t.objectStore('blobs');
        const f=new Blob([new Uint8Array(55*1024-3)]);
        it.put({id:'f',kind:'doc',name:'file.bin',addedAt:1,size:f.size});
        it.put({id:'n',kind:'note',body:'è',addedAt:1});
        it.put({id:'t',kind:'doc',name:'cestino.bin',addedAt:1,size:1,trashedAt:Date.now()});
        b.put(f,'f');b.put(new Blob(['x']),'t');
        await new Promise((ok,fail)=>{t.oncomplete=ok;t.onabort=fail});
        db.close();
    }''')
    page.reload()
    ready(page)
    snapshot=items(page)
    click(page, '#bSet')
    page.wait_for_function("document.querySelector('#vOther').textContent==='72 KB'")
    assert page.locator('#vContent').inner_text()=='55 KB'
    assert page.locator('#vSpace').inner_text()=='127 KB'
    assert page.locator('#vCount').inner_text()=='2'
    assert page.locator('#vStorageBar').is_visible()
    assert abs(page.locator('#vStorageFill').evaluate('el=>parseFloat(el.style.width)')-55/127*100)<0.01
    # Archivio: il totale occupato dall'app e il cestino, nel sottotitolo.
    page.wait_for_function("document.querySelector('#sArchive').textContent==='127 KB · cestino: 1 elemento'")
    # La riga del backup: manca, vecchio, recente, poi pronto da salvare.
    def state():
        return page.evaluate("[bkState.dataset.state,wBackupT.textContent,wBackupState.textContent,wCreate.hidden?'':wCreate.textContent]")
    def aged(days):
        click(page, '#setDone')
        page.evaluate("d=>{const t=new Date();t.setDate(t.getDate()-d);localStorage.setItem('archivio.lastBackup',+t)}", days)
        click(page, '#bSet')
        return state()
    assert state() == ['warn', 'Nessun backup', '2 elementi senza una copia', 'Crea'], state()
    assert page.locator('#bkState .chev').is_hidden()
    assert aged(7) == ['warn', 'Backup da rifare', 'Ultima copia 7 giorni fa', 'Crea']
    assert aged(1) == ['ok', 'Backup aggiornato', 'Ultima copia ieri', '']
    assert page.locator('#bkState .chev').is_visible()
    assert aged(8)[3] == 'Crea'
    for width in [320, 390]:
        for zoom in [1, 1.2]:
            page.set_viewport_size(dict(width=width, height=844))
            page.evaluate("z=>document.documentElement.style.setProperty('--tz',z)", zoom)
            assert page.evaluate("bkState.scrollWidth<=bkState.clientWidth+1&&wBackup.getBoundingClientRect().right<=wCreate.getBoundingClientRect().left+1"), (width, zoom)
    page.evaluate("document.documentElement.style.removeProperty('--tz')")
    click(page, '#wCreate')
    page.wait_for_selector('#pBackup.on')
    page.wait_for_selector('#bExport.ready')
    click(page, '#pBackup .subBack')
    assert state() == ['warn', 'Backup pronto', 'Copia da salvare', 'Salva'], state()
    # Una copia già salvata non è più da salvare.
    assert aged(-1)[1] == 'Backup aggiornato'
    page.evaluate("localStorage.removeItem('archivio.lastBackup')")
    click(page, '#openHealth')
    page.wait_for_selector('#healthQuota:has-text("72 KB")')
    assert '55 KB' in page.inner_text('#healthStorage')
    click(page, '#healthClose')
    click(page, '#pArchive .subBack')
    click(page, '#setDone')
    # Una stima mancante o minore del peso dei file non deve diventare zero.
    for usage, label in [(None, '–'), (100, '100 B')]:
        page.evaluate('usage=>window.testUsage=usage', usage)
        click(page, '#bSet')
        page.wait_for_function("(label)=>document.querySelector('#vSpace').textContent===label", arg=label)
        assert page.locator('#vContent').inner_text()=='55 KB'
        assert page.locator('#vOther').inner_text()=='–'
        assert page.locator('#vStorageBar').is_hidden()
        assert page.locator('#sArchive').inner_text()=='55 KB · cestino: 1 elemento'
        click(page, '#setDone')
    assert items(page)==snapshot
    print('check_archive_space OK')


def check_space_detail(page):
    from regression import URL, ready, click
    # Stima del browser molto più alta dei dati misurabili, come su iPhone.
    page.add_init_script("navigator.storage.estimate=async()=>({usage:11.4*1024**3,quota:50*1024**3})")
    page.goto(URL)
    ready(page)
    keep, stale = 'a'*32, 'b'*32
    page.evaluate('''async ([keep,stale]) => {
        const put=async(name,url,n)=>(await caches.open(name)).put(url,new Response(new Uint8Array(n)));
        await put('archivio-v1','/vecchia.html',3000);
        await put('archivio-v9999','/nuova.html',700);   // aggiornamento già installato: serve offline
        await put('archivio-lib','/lib.js',1000);
        await put('altra-app','/altra.js',500);
        const root=await navigator.storage.getDirectory(),dir=await root.getDirectoryHandle('archivio-backup-temp-v1',{create:true});
        for(const [t,n] of [[keep,4096],[stale,2048]]){
            const f=await (await dir.getDirectoryHandle(t,{create:true})).getFileHandle('archivio-backup-2026-12-21.zip',{create:true});
            const w=await f.createWritable();await w.write(new Uint8Array(n));await w.close()
        }
        localStorage.setItem('archivio.backupPronto',JSON.stringify({path:'x',name:'b.zip',at:Date.now(),expires:Date.now()+864e5,diskToken:keep}));
        await new Promise(r=>{const q=indexedDB.open('altra-app-db');q.onsuccess=()=>{q.result.close();r()}});
    }''', [keep, stale])
    click(page, '#bSet')
    click(page, '#bArchiveSet')
    page.wait_for_selector('#pArchive.on')
    assert page.locator('#vOther').evaluate("el=>el.closest('div').innerText").startswith('Altri dati del sito')
    assert page.locator('#pArchive #bSpaceScan').count() == 0
    click(page, '#openHealth')
    click(page, '#bSpaceScan')
    page.wait_for_selector('#bSpaceClean')
    report = page.inner_text('#spaceReport')
    for text in ['Copia di backup pronta', '4 KB', 'Residui di backup', '2 KB', '1 file temporaneo', 'Versioni precedenti',
                 'Cache «altra-app»', 'Database «altra-app-db»', 'Stima del browser', '11,40 GB', 'Non spiegato', 'non ha ancora liberato']:
        assert text in report, (text, report)
    assert page.locator('#bSpaceClean').is_enabled()
    # La pagina resta dentro lo schermo anche con il dettaglio aperto.
    assert page.evaluate("document.querySelector('#healthDialog .sh-b').scrollWidth<=document.querySelector('#healthDialog .sh-b').clientWidth")
    click(page, '#bSpaceClean')
    # La conferma è visibile e toccabile davvero: il dialogo si sospende e poi torna.
    page.click('#dlgOk')
    page.wait_for_selector('#healthDialog[open]')
    page.wait_for_function("document.querySelector('#vSpaceScan').textContent.startsWith('Liberati ')")
    page.wait_for_function("document.querySelector('#spaceReport').innerText.includes('Nessun residuo da liberare')")
    left = page.evaluate('''async () => {
        const root=await navigator.storage.getDirectory(),dir=await root.getDirectoryHandle('archivio-backup-temp-v1'),tokens=[];
        for await(const [t] of dir.entries())tokens.push(t);
        return {caches:await caches.keys(),tokens,dbs:(await indexedDB.databases()).map(d=>d.name)}
    }''')
    assert 'archivio-v1' not in left['caches'] and 'archivio-lib' not in left['caches'], left
    assert 'archivio-v9999' in left['caches'], left
    assert 'altra-app' in left['caches'] and 'altra-app-db' in left['dbs'], left
    assert left['tokens'] == [keep], left
    # Durante la preparazione di un backup il file parziale non è un residuo da cancellare.
    page.set_input_files('#fin', dict(name='a.txt', mimeType='text/plain', buffer=b'ciao'))
    page.wait_for_function("document.querySelector('#list').textContent.includes('a.txt')")
    page.evaluate("localStorage.removeItem('archivio.backupPronto')")
    page.evaluate('''async()=>{
        const w=FileSystemWritableFileStream.prototype,write=w.write;window.release=null;
        w.write=async function(...a){if(!window.release)await new Promise(r=>window.release=r);return write.apply(this,a)};
        await (await caches.open('archivio-v1')).put('/vecchia.html',new Response('x'));
        document.querySelector('#bExport').click()
    }''')
    page.wait_for_function('!!window.release')
    click(page, '#bSpaceScan')
    page.wait_for_selector('#bSpaceClean:enabled')
    click(page, '#bSpaceClean')
    page.click('#dlgOk')
    page.wait_for_function("document.querySelector('#vSpaceScan').textContent.startsWith('Attendi')")
    page.evaluate('window.release()')
    page.wait_for_selector('#bExport.ready', state='attached')
    # Uscendo e rientrando il dettaglio si azzera.
    click(page, '#healthClose')
    click(page, '#openHealth')
    assert page.inner_text('#spaceReport') == ''
    print('check_space_detail OK')


if __name__ == '__main__':
    check_markup()
    if '--markup-only' in sys.argv:
        sys.exit(0)
    from regression import serve, sync_playwright
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        page = browser.new_page(viewport=dict(width=390,height=844), is_mobile=True, has_touch=True)
        page.route('**/*', serve)
        page.set_default_timeout(8000)
        check_settings(page)
        page.close()
        page = browser.new_page(viewport=dict(width=390,height=844), is_mobile=True, has_touch=True)
        page.route('**/*', serve)
        page.set_default_timeout(8000)
        check_guide(page)
        page.close()
        page = browser.new_page(viewport=dict(width=390,height=844), is_mobile=True, has_touch=True)
        page.route('**/*', serve)
        page.set_default_timeout(8000)
        check_archive_space(page)
        page.close()
        page = browser.new_page(viewport=dict(width=390,height=844), is_mobile=True, has_touch=True)
        page.route('**/*', serve)
        page.set_default_timeout(8000)
        check_space_detail(page)
        browser.close()
        print('check_settings OK')
