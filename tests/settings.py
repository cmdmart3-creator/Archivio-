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
        "settings": ["wBackup", "wCreate", "bCustom", "motionT", "bHomeSet", "feature-notes",
                     "bTrash", "vTrash", "bArcSet", "openHealth", "vSpace", "openVault", "cReset", "vVer"],
        "pBackup": ["bExport", "bkFileDownload", "bkStatus", "bImport", "vLast", "bTg", "tgP"],
    }
    for page, names in pages.items():
        for name in names:
            assert ids[name][1] == page, (name, page)
    assert "inert" in ids["pBackup"][2] and "subp" in ids["pBackup"][2]["class"]
    assert not {"pArchive", "pTools", "pInfo"} & set(ids)   # v204: una pagina sola, senza categorie
    # Spazio e controlli è sempre visibile, come la Cassaforte: non ha più un interruttore.
    assert "hidden" not in ids["openVault"][2] and "feature-vault" not in ids
    assert "hidden" not in ids["openHealth"][2]
    assert not {"ocrT", "openRecognition"} & set(ids)   # v210: il testo nelle foto si legge sempre, le categorie restano nei filtri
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
    # Tutto in una pagina, divisa per argomento. Con l'archivio vuoto il backup non chiede niente.
    assert [t.lower() for t in page.locator('#settings .cgt').all_inner_texts()] == ['aspetto', 'generali', 'archivio', 'privacy']
    assert page.locator('#wBackupT').inner_text() == 'Nessun backup'
    assert page.locator('#wBackupState').inner_text() == 'Archivio vuoto'
    assert page.locator('#wCreate').is_hidden()
    assert page.locator('#vColor').inner_text() == 'Grafite'
    assert page.locator('#vHome').inner_text() == '3 sezioni'
    assert page.locator('#vVer').inner_text().startswith('Archivio · versione')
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

    # Ogni voce apre la sua pagina, senza schede, e tornando mostra il valore nuovo.
    for opener, tab, title in [('#bCustom', 'colors', 'Personalizzazione'), ('#bHomeSet', 'home', 'Schermata Home')]:
        page.click(opener)
        page.wait_for_selector('#custom.on')
        assert page.locator('#cTitle').inner_text() == title and page.locator('[data-custom-page]').count() == 1
        assert page.locator(f'[data-custom-page="{tab}"]').is_visible()
        if tab == 'colors':
            page.click('[data-k="num"] [data-v="jer"]')
        if tab == 'home':
            page.click('#home-photos')
        click(page, '#cBack')
        page.wait_for_selector('#custom:not(.on)', state='attached')
        assert page.evaluate("'#'+document.activeElement.id") == opener
    assert page.evaluate("JSON.parse(localStorage['archivio.ui']).num") == 'jer' and page.locator('#vHome').inner_text() == '4 sezioni'

    assert page.locator('[data-feature]').count() == 1
    assert page.locator('#feature-notes').is_hidden()   # nessuna nota autonoma
    for selector in ['#openHealth', '#openVault']:
        assert page.locator(selector).is_visible()

    # Tutte le pagine restano dentro lo schermo, anche con il testo ingrandito.
    for sheet, opener in [('#settings', None), ('#pBackup', '#wBackup')]:
        if opener:
            page.set_viewport_size(dict(width=390, height=844))
            click(page, opener)
            page.wait_for_selector(sheet + '.on')
        for width, height in [(320, 650), (390, 844), (430, 932), (650, 320)]:
            page.set_viewport_size(dict(width=width, height=height))
            for zoom in [1, 1.2]:
                page.evaluate("z=>document.documentElement.style.setProperty('--tz',z)", zoom)
                page.wait_for_timeout(450)
                assert page.evaluate("""s=>{
                    const body=document.querySelector(s+' .setBody');
                    const bounds=body.getBoundingClientRect();
                    const visible=[...body.querySelectorAll('.grp,.row,.seg,.setInfo,.bkNow')].filter(el=>el.getClientRects().length);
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
                # Se riempie lo schermo arriva ai bordi, senza strisce ai lati; se è basso resta staccato.
                tall = page.evaluate("s=>{const b=document.querySelector(s+' .setBody');return b.scrollHeight>b.clientHeight+1}", sheet)
                if sheet != '#settings':   # v218: una pagina è grande come il pannello delle Impostazioni, che non si muove
                    box = "s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.left,r.top,r.width,r.height]}"
                    assert page.evaluate(box, sheet) == page.evaluate(box, '#settings') and top >= 11, (sheet, width, height, zoom)
                    continue
                assert top >= 11 and abs(gap - (-1 if tall else 8)) <= 1 and blank <= 32, (sheet, width, height, zoom, top, gap, blank)
                side = page.evaluate("s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.left,innerWidth-r.right]}", sheet)
                assert side == ([-1, -1] if tall else [8, 8]), (sheet, width, height, zoom, side)
        if opener:
            click(page, sheet + ' .subBack')
            page.wait_for_selector(sheet + ':not(.on)')
    # Modificando una combinazione il foglio non cambia altezza, e tornando nemmeno.
    size = "(()=>{const r=document.querySelector('#custom').getBoundingClientRect();return [r.top,r.width,r.bottom].map(Math.round)})()"
    for zoom in ['1', '1.2']:
        page.evaluate("z=>document.documentElement.style.setProperty('--tz',z)", zoom)
        click(page, '#bCustom')
        page.wait_for_timeout(450)
        if page.locator('[data-mix="edit"]').count() == 0:
            click(page, '[data-mix="new"]')
            click(page, '#cBody .sws [data-v="orange"]')
            click(page, '[data-mix="save"]')
            page.wait_for_timeout(100)
        before = page.evaluate(size)
        click(page, '[data-mix="edit"]')
        page.wait_for_timeout(100)
        assert page.evaluate(size) == before, zoom
        low = page.evaluate("innerHeight-document.querySelector('[data-mix=save]').getBoundingClientRect().bottom")
        assert zoom == '1.2' or low <= 40, low   # niente vuoto sotto i pulsanti
        click(page, '#cBack')
        page.wait_for_timeout(100)
        assert page.evaluate(size) == before and page.locator('#custom.making').count() == 0, zoom
        click(page, '#cBack')
        page.wait_for_timeout(450)
    click(page, '#bCustom')
    click(page, '[data-mix="edit"]')
    click(page, '[data-mix="del"]')
    click(page, '#cBack')
    # Personalizzazione ai bordi è più largo e può guadagnare una riga: non deve passare di continuo da una forma all'altra.
    click(page, '#bCustom')
    page.evaluate("document.documentElement.style.setProperty('--tz',1.1)")
    for height in [*range(1000, 740, -5), 1100]:
        page.set_viewport_size(dict(width=390, height=height))
        flips = page.evaluate('''async()=>{
            const frame=()=>new Promise(requestAnimationFrame),el=document.querySelector('#custom'),widths=new Set();
            for(let i=0;i<4;i++)await frame();
            for(let i=0;i<5;i++){await frame();widths.add(el.offsetWidth)}
            return widths.size
        }''')
        assert flips == 1, height
    assert page.locator('#custom.edge').count() == page.locator('#settings.edge').count()   # segue il pannello
    click(page, '#cBack')
    page.set_viewport_size(dict(width=390, height=844))
    page.evaluate("document.documentElement.style.setProperty('--tz',1);document.querySelector('#settings .setBody').scrollTop=0")
    page.wait_for_timeout(450)
    if os.getenv('SETTINGS_SCREENSHOT'):
        page.screenshot(path=os.environ['SETTINGS_SCREENSHOT'])

    # Le scelte brevi si fanno qui: il testo ingrandito vale per tutta l'app.
    click(page, '#settings .seg[data-k="text"] [data-v="1.2"]')
    assert page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--tz').trim()") == '1.2'
    click(page, '#settings .seg[data-k="text"] [data-v="1"]')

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
    click(page, '#wBackup')
    page.evaluate("closeSheet(document.querySelector('#settings'))")
    page.wait_for_selector('#pBackup:not(.on)')
    assert page.locator('#settings').evaluate('el=>!el.classList.contains("on")')
    assert not errors, errors


def check_swipe_back(page):
    """Con lo swipe da Modifica il foglio resta al suo posto: prima usciva e per un attimo si vedeva la Home."""
    from regression import URL, ready, click
    page.goto(URL)
    ready(page)
    click(page, '#bSet')
    click(page, '#bCustom')
    page.wait_for_timeout(450)
    click(page, '[data-mix="new"]')
    click(page, '[data-mix="save"]')
    click(page, '[data-mix="edit"]')
    click(page, '#cBody .sws [data-v="mint"]')
    page.wait_for_timeout(100)
    seen = page.evaluate("""async()=>{
      const el=document.querySelector('#custom'),from=document.querySelector('#cTitle'),seen=new Set();let run=true;
      const touch=(type,x)=>from.dispatchEvent(new TouchEvent(type,{touches:x==null?[]:[new Touch({identifier:1,target:from,clientX:x,clientY:300})],bubbles:true,cancelable:true}));
      const look=()=>{const r=el.getBoundingClientRect();seen.add([Math.round(r.left),getComputedStyle(el).opacity].join());if(run)requestAnimationFrame(look)};look();
      touch('touchstart',10);for(let i=1;i<=10;i++){touch('touchmove',10+i*20);await new Promise(requestAnimationFrame)}
      touch('touchend');await new Promise(r=>setTimeout(r,900));run=false;return [...seen]
    }""")
    assert len(seen) == 1 and seen[0].endswith(',1'), seen
    assert page.locator('#cTitle').inner_text() == 'Personalizzazione' and page.locator('#custom.on').count() == 1
    body = page.locator('#cBody').evaluate("el=>[el.style.transform,getComputedStyle(el).opacity]")
    assert body == ['', '1'], body
    print('check_swipe_back OK')


def check_still_panel(page):
    """v218: le pagine delle Impostazioni si aprono nello stesso pannello, che non si muove e non cambia altezza."""
    from regression import URL, ready, click
    page.goto(URL)
    ready(page)
    pages = [('#bCustom', '#custom', '#cBack'), ('#bHomeSet', '#custom', '#cBack'), ('#wBackup', '#pBackup', '#pBackup .subBack'),
             ('#openHealth', '#healthDialog', '#healthClose')]
    watch = """()=>{window.panel=new Set();window.look=true;const s=document.querySelector('#settings');
      const f=()=>{const r=s.getBoundingClientRect();panel.add([r.left,r.top,r.width,r.height,getComputedStyle(s).opacity].join());if(look)requestAnimationFrame(f)};f()}"""
    stop = '()=>{look=false;return [...panel]}'
    box = "s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.left,r.top,r.width,r.height].join()}"
    drag = """async([sel,dx,dy])=>{const el=document.querySelector(sel+' h2'),x=dx?10:200,y=dx?300:el.getBoundingClientRect().top+5;
      const t=(type,k)=>el.dispatchEvent(new TouchEvent(type,{touches:k==null?[]:[new Touch({identifier:1,target:el,clientX:x+dx*k,clientY:y+dy*k})],bubbles:true,cancelable:true}));
      t('touchstart',0);for(let i=1;i<=10;i++){t('touchmove',i/10);await new Promise(requestAnimationFrame)}t('touchend')}"""
    text = "getComputedStyle(document.querySelector('#settings .sh-b')).opacity"
    still = "s=>!document.querySelector(s).getAnimations().length"   # movimento finito, anche su una macchina lenta
    clean = "s=>['#settings',s].every(q=>{const e=document.querySelector(q);return !e.style.transform&&!e.style.opacity&&!e.style.transition&&!e.classList.contains('downout')})"
    size = page.viewport_size
    for view in [size, dict(width=820, height=1180)]:
        page.set_viewport_size(view)
        click(page, '#bSet')
        page.wait_for_function(still, arg='#settings')
        for row, sheet, back in pages:
            for leave in [lambda: click(page, back), lambda: page.evaluate(drag, [sheet, view['width'] * .6, 0])]:
                page.evaluate(watch)
                click(page, row)
                page.wait_for_timeout(300)
                page.wait_for_function(still, arg=sheet)
                assert page.evaluate(box, sheet) == page.evaluate(box, '#settings') and page.evaluate(text) == '0', (view, sheet)
                leave()
                page.wait_for_timeout(750)
                frames = page.evaluate(stop)
                assert len(frames) == 1 and page.evaluate(text) == '1', (view, sheet, frames)
                assert page.evaluate(clean, sheet) and page.evaluate("settings.classList.contains('on')&&!settings.inert"), (view, sheet)
        # Trascinando in basso, o toccando fuori, si chiude il pannello intero; riaprendolo c'è l'elenco.
        for row, sheet, _ in pages:
            for leave in [lambda: page.evaluate(drag, [sheet, 0, 240]), lambda: click(page, '#scrim')][:1 if sheet == '#healthDialog' else 2]:
                click(page, row)
                page.wait_for_timeout(450)
                leave()
                page.wait_for_timeout(600)
                assert page.locator('#settings.on,.subp.on,#custom.on,.dpage[open]').count() == 0 and page.evaluate(clean, sheet), (view, sheet)
                click(page, '#bSet')
                page.wait_for_timeout(450)
                assert page.evaluate(text) == '1' and page.evaluate("getComputedStyle(settings).opacity") == '1', (view, sheet)
        click(page, '#setDone')
        page.wait_for_timeout(300)
    page.set_viewport_size(size)
    print('check_still_panel OK')


def check_home_edit(page):
    """Modifica Home apre Schermata Home senza le Impostazioni; chiudendo in ogni modo si resta nello stesso punto."""
    from regression import URL, ready, click, load, archive
    page.goto(URL)
    ready(page)
    assert page.locator('[data-homeedit]').count() == 0   # primo avvio
    load(page, archive(1))
    page.evaluate("""async()=>{const db=await new Promise(r=>{const q=indexedDB.open('archivio');q.onsuccess=()=>r(q.result)});
        const t=db.transaction('items','readwrite');for(let i=0;i<12;i++)t.objectStore('items').put({id:'z'+i,kind:'note',body:'Nota '+i,addedAt:i+9});await new Promise(r=>t.oncomplete=r);db.close()}""")
    page.reload()
    ready(page)
    page.wait_for_timeout(500)
    edit = page.locator('#list [data-homeedit]')
    page.evaluate("document.querySelector('[data-homeedit]').scrollIntoView({block:'center'})")
    page.wait_for_timeout(500)
    assert edit.inner_text() == 'Modifica Home' and edit.bounding_box()['height'] >= 44
    # Ogni fotogramma: le Impostazioni non compaiono mai e, una volta uscito, il foglio non torna.
    watch = """()=>{window.seen={settings:false,back:false,gone:false};window.look=true;const s=document.querySelector('#settings'),c=document.querySelector('#custom');
      const f=()=>{if(s.classList.contains('on'))seen.settings=true;const r=c.getBoundingClientRect(),v=c.classList.contains('on')&&+getComputedStyle(c).opacity>.05&&r.left<innerWidth-5&&r.top<innerHeight-5;
        if(!v&&seen.shown)seen.gone=true;if(v&&seen.gone)seen.back=true;if(v)seen.shown=true;if(look)requestAnimationFrame(f)};f()}"""
    drag = """async([dx,dy])=>{const el=document.querySelector('#cTitle'),x=dx?10:200,y=dx?300:el.getBoundingClientRect().top+5;
      const t=(type,k)=>el.dispatchEvent(new TouchEvent(type,{touches:k==null?[]:[new Touch({identifier:1,target:el,clientX:x+dx*k,clientY:y+dy*k})],bubbles:true,cancelable:true}));
      t('touchstart',0);for(let i=1;i<=10;i++){t('touchmove',i/10);await new Promise(requestAnimationFrame)}t('touchend')}"""
    ways = {'indietro': lambda: click(page, '#cBack'), 'Esc': lambda: page.keyboard.press('Escape'), 'fuori': lambda: click(page, '#scrim'),
            'di lato': lambda: page.evaluate(drag, [240, 0]), 'in basso': lambda: page.evaluate(drag, [0, 240])}
    for name, close in ways.items():
        at = page.evaluate('scrollY')
        page.evaluate(watch)
        edit.click()
        page.wait_for_selector('#custom.on')
        page.wait_for_timeout(450)
        assert page.locator('#cTitle').inner_text() == 'Schermata Home' and page.locator('[data-custom-page="home"]').is_visible(), name
        close()
        page.wait_for_selector('#custom:not(.on)', state='attached')
        page.wait_for_timeout(700)
        seen = page.evaluate('()=>{look=false;return seen}')
        assert not seen['settings'] and not seen['back'] and seen['gone'], (name, seen)
        assert abs(page.evaluate('scrollY') - at) <= 1 and page.locator('#scrim.on').count() == 0, name
        assert page.evaluate("[document.body.classList.contains('shopen'),document.documentElement.style.overflow]") == [False, ''], name
        # v217: le Impostazioni aperte subito dopo si devono vedere.
        click(page, '#bSet')
        page.wait_for_timeout(400)
        assert page.evaluate("getComputedStyle(document.querySelector('#settings')).opacity") == '1', name
        click(page, '#setDone')
        page.wait_for_timeout(300)
    # La scelta vale subito e il pulsante resta.
    edit.click()
    page.wait_for_selector('#custom.on')
    click(page, '#home-recent')
    click(page, '#cBack')
    page.wait_for_timeout(300)
    assert page.locator('#list [data-shut="recent"]').count() == 0 and edit.count() == 1
    edit.click()
    click(page, '#home-recent')
    click(page, '#cBack')
    page.wait_for_timeout(300)
    # Né in selezione né fuori dalla Home; dalle Impostazioni si torna ancora alle Impostazioni.
    page.locator('#list [data-note]').first.press('Space')
    assert not edit.is_visible()
    click(page, '#sCancel')
    page.evaluate("goView('folders')")
    page.wait_for_timeout(300)
    assert edit.count() == 0
    click(page, '#bHome')
    page.wait_for_timeout(300)
    click(page, '#bSet')
    click(page, '#bHomeSet')
    page.wait_for_selector('#custom.on')
    click(page, '#cBack')
    page.wait_for_timeout(300)
    assert page.locator('#settings.on').count() == 1 and page.evaluate("document.activeElement.id") == 'bHomeSet'
    print('check_home_edit OK')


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
    # Archivio: il totale occupato dall'app e il cestino, sulle rispettive voci.
    page.wait_for_function("document.querySelector('#vSpace').textContent==='127 KB'")
    assert page.locator('#vTrash').inner_text()=='1 · 1 KB', page.locator('#vTrash').inner_text()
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
    # È una pagina come le altre: sotto non si vedono le Impostazioni e il fuoco non accende il pulsante.
    page.wait_for_function("getComputedStyle(document.querySelector('#settings .sh-b')).opacity==='0'")
    assert page.evaluate("document.activeElement.id") == 'healthTitle'
    page.wait_for_function("!document.querySelector('#healthDialog').getAnimations().length")
    assert page.evaluate("(()=>{const r=document.querySelector('#healthDialog').getBoundingClientRect();return [r.left,innerWidth-r.right,innerHeight-r.bottom]})()") == [-1, -1, -1]
    # Si chiude con gli stessi gesti: di lato torna alle Impostazioni, verso il basso chiude il pannello intero (v218).
    touch = page.context.new_cdp_session(page)
    for dx, dy in [(30, 0), (0, 30)]:
        if not page.locator('#healthDialog[open]').count():
            click(page, '#openHealth')
        page.wait_for_selector('#healthDialog[open]')
        page.wait_for_timeout(500)
        for step in range(9):
            touch.send('Input.dispatchTouchEvent', dict(type='touchMove' if step else 'touchStart',
                       touchPoints=[dict(x=120 + step * dx, y=60 + step * dy)]))
        touch.send('Input.dispatchTouchEvent', dict(type='touchEnd', touchPoints=[]))
        page.wait_for_selector('#healthDialog', state='hidden')
        page.wait_for_function("o=>getComputedStyle(document.querySelector('#settings')).opacity===o", arg='1' if dx else '0')
        page.wait_for_timeout(500)
        assert page.locator('#settings.on').count() == (1 if dx else 0)
        assert page.evaluate("(()=>{const s=document.querySelector('#healthDialog');return s.style.transform+s.style.opacity+s.style.transition+s.classList.contains('downout')})()") == 'false'
    click(page, '#bSet')
    page.wait_for_selector('#settings.on')
    click(page, '#setDone')
    # Una stima mancante o minore del peso dei file non deve diventare zero.
    # Il totale non è mai minore dei contenuti.
    for usage in [None, 100]:
        page.evaluate('usage=>window.testUsage=usage', usage)
        click(page, '#bSet')
        page.wait_for_function("document.querySelector('#vSpace').textContent==='55 KB'")
        click(page, '#setDone')
    click(page, '#bSet')
    click(page, '#openHealth')
    page.wait_for_selector('#healthQuota:has-text("non attendibile")')
    assert 'Spazio totale stimato' not in page.inner_text('#healthQuota')
    click(page, '#bSpaceScan')
    page.wait_for_selector('#bSpaceClean')
    report=page.inner_text('#spaceReport')
    assert 'è incompleta' in report and 'Non spiegato' not in report and 'è vicina' not in report, report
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
    click(page, '#openHealth')
    click(page, '#bSpaceScan')
    page.wait_for_selector('#bSpaceClean')
    report = page.inner_text('#spaceReport')
    for text in ['Copia di backup pronta', '4 KB', 'Residui di backup', '2 KB', '1 file temporaneo', 'Versioni precedenti',
                 'Cache «altra-app»', 'Database «altra-app-db»', 'Stima del browser', '11,40 GB', 'Non spiegato', 'non aver ancora liberato']:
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
        page = browser.new_page(locale='it-IT', viewport=dict(width=390,height=844), is_mobile=True, has_touch=True)
        page.route('**/*', serve)
        page.set_default_timeout(8000)
        check_settings(page)
        page.close()
        page = browser.new_page(locale='it-IT', viewport=dict(width=390,height=844), is_mobile=True, has_touch=True)
        page.route('**/*', serve)
        page.set_default_timeout(8000)
        check_archive_space(page)
        page.close()
        page = browser.new_page(locale='it-IT', viewport=dict(width=390,height=844), is_mobile=True, has_touch=True)
        page.route('**/*', serve)
        page.set_default_timeout(8000)
        check_space_detail(page)
        page.close()
        page = browser.new_page(locale='it-IT', viewport=dict(width=390,height=844), is_mobile=True, has_touch=True)
        page.route('**/*', serve)
        page.set_default_timeout(8000)
        check_swipe_back(page)
        page.close()
        page = browser.new_page(locale='it-IT', viewport=dict(width=390,height=844), is_mobile=True, has_touch=True)
        page.route('**/*', serve)
        page.set_default_timeout(8000)
        check_home_edit(page)
        page.close()
        page = browser.new_page(locale='it-IT', viewport=dict(width=390,height=844), is_mobile=True, has_touch=True)
        page.route('**/*', serve)
        page.set_default_timeout(8000)
        check_still_panel(page)
        browser.close()
        print('check_settings OK')
