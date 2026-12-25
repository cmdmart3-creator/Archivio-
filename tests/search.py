"""Verifica di ricerca avanzata e regole Smart con dati locali."""
from regression import URL, ready, serve, click, sync_playwright, os


CORNERS = """(sel)=>{
  const px=v=>parseFloat(v)||0,box=el=>el.getBoundingClientRect();
  const panel=document.querySelector(sel),P=box(panel),R=px(getComputedStyle(panel).borderTopLeftRadius);
  // Ogni figlio tondo vicino a un angolo: raggio interno + distanza dai due lati = raggio esterno.
  return {sqc:panel.classList.contains('sqc')||!!panel.querySelector(':scope>.sqr'),R,
    fit:(child,corner)=>{const c=document.querySelector(child),B=box(c),r=Math.min(px(getComputedStyle(c).borderTopLeftRadius),B.height/2);
      const dx=corner.includes('l')?B.left-P.left:P.right-B.right,dy=corner.includes('t')?B.top-P.top:P.bottom-B.bottom;
      return [Math.round(dx*10)/10,Math.round(dy*10)/10,Math.round((r+dx)*10)/10]}}
}"""


# Il campo Nome prende il fuoco poco dopo l'apertura della finestra: scrivere prima finirebbe lì.
NAME_FOCUS = "document.activeElement.id==='fIn'"


def check_corners(page):
    """Angoli concentrici e un solo contorno per i controlli del pannello di ricerca e dei fogli."""
    # Misure a fine animazione di apertura (il pannello entra scalato).
    page.wait_for_function("()=>!document.querySelector('#search .ss').getAnimations().length")
    fit = lambda sel, child, corner: page.evaluate(
        '([sel,child,corner])=>(' + CORNERS + ')(sel).fit(child,corner)', [sel, child, corner])
    info = page.evaluate('(sel)=>{const r=(' + CORNERS + ')(sel);return {sqc:r.sqc,R:r.R}}', '#search .ss')
    assert not info['sqc'] and info['R'] == 34, info
    for child, corner in [('#sq', 'tl'), ('#sx', 'tr'), ('#toggleFilters', 'bl')]:
        dx, dy, outer = fit('#search .ss', child, corner)
        # Filtri tocca l'angolo in basso solo quando sotto non ci sono risultati.
        assert (abs(dx - dy) <= .5 or corner == 'bl' and dy > 40) and abs(outer - 34) <= .5, (child, dx, dy, outer)
    page.evaluate("document.querySelector('#sres').hidden=true")
    dx, dy, outer = fit('#search .ss', '#toggleFilters', 'bl')
    page.evaluate("document.querySelector('#sres').hidden=false")
    assert abs(dx - dy) <= .5 and abs(outer - 34) <= .5, ('#toggleFilters', dx, dy, outer)
    rings = page.evaluate(r"""()=>['#sq','#sx','#toggleFilters'].map(s=>getComputedStyle(document.querySelector(s)).boxShadow.split(/,(?![^(]*\))/)[0].trim())""")
    assert len(set(rings)) == 1 and rings[0].startswith('rgba(255, 255, 255, 0.13) 0px 0px 0px 1px inset'), rings


def check_typing_scroll(page):
    """Con il campo attivo la lista scorre da sola e il trascinamento non arriva mai alla pagina dietro."""
    page.evaluate("""async()=>{
      const db=await new Promise(r=>{let q=indexedDB.open('archivio');q.onsuccess=()=>r(q.result)});
      const tx=db.transaction(['items'],'readwrite');
      for(let i=0;i<60;i++)tx.objectStore('items').put({id:'scr'+i,kind:'note',body:'Scorri '+i,addedAt:Date.now()+i});
      await new Promise(ok=>tx.oncomplete=ok);db.close()
    }""")
    page.reload()
    ready(page)
    click(page, '#bSearch')
    page.fill('#sq', 'scorri')
    drag = """([sel,step])=>{
      const el=document.querySelector(sel),list=document.querySelector('#sres'),out=[];
      const fire=(type,y)=>{const e=new TouchEvent(type,{touches:type==='touchend'?[]:[new Touch({identifier:1,target:el,clientX:150,clientY:y})],bubbles:true,cancelable:true});el.dispatchEvent(e);return e.defaultPrevented};
      fire('touchstart',300);for(let i=1;i<=6;i++)out.push(fire('touchmove',300+step*i));
      const top=list.scrollTop;fire('touchend');return {top,blocked:out.every(Boolean)}
    }"""
    assert page.evaluate("document.activeElement.id") == 'sq'
    assert page.evaluate(drag, ['#sres .row', -20]) == {'top': 120, 'blocked': True}
    # Al rilascio prosegue per inerzia e un nuovo tocco la ferma.
    page.wait_for_function("document.querySelector('#sres').scrollTop>130")
    for target in ['#sq', '#sbg']:
        assert page.evaluate(drag, [target, -20])['blocked'], target
    click(page, '#sx')
    page.evaluate("""async()=>{
      const db=await new Promise(r=>{let q=indexedDB.open('archivio');q.onsuccess=()=>r(q.result)});
      const tx=db.transaction(['items'],'readwrite');
      for(let i=0;i<60;i++)tx.objectStore('items').delete('scr'+i);
      await new Promise(ok=>tx.oncomplete=ok);db.close()
    }""")
    page.reload()
    ready(page)


def check_filters(page):
    page.evaluate("""async()=>{
      const db=await new Promise(r=>{let q=indexedDB.open('archivio');q.onsuccess=()=>r(q.result)});
      const tx=db.transaction(['items'],'readwrite'), store=tx.objectStore('items');
      const now=Date.now(), date=new Date(2025,2,30,23,59,59).getTime();
      for(const row of [
        {id:'a',kind:'note',body:'Casa',addedAt:now},
        {id:'b',kind:'text',name:'Casa.txt',addedAt:date,size:1048576,fav:1},
        {id:'c',kind:'text',name:'Casa grande.txt',addedAt:date+1000,size:2097152},
        {id:'d',kind:'text',name:'Altro.txt',addedAt:date,size:3145728}
      ])store.put(row);
      await new Promise((ok,fail)=>{tx.oncomplete=ok;tx.onabort=fail});db.close()
    }""")
    page.reload()
    ready(page)
    click(page, '#bSearch')
    check_corners(page)
    click(page, '#toggleFilters')
    page.select_option('#searchRange [data-pick="when"]', 'custom')
    page.fill('#searchRange [data-rule="from"]', '2025-03-30')
    page.fill('#searchRange [data-rule="to"]', '2025-03-30')
    # Le scelte del pannello si applicano subito: il pulsante mostra già il conteggio.
    assert page.inner_text('#applyFilters') == 'Mostra 2 risultati'
    click(page, '#applyFilters')
    assert page.locator('#sres [data-id]').count() == 2
    page.fill('#sq', 'casa')
    assert page.locator('#sres [data-id="b"]').count() == 1
    click(page, '#toggleFilters')
    page.select_option('#searchRange [data-pick="size"]', 'custom')
    page.fill('#searchRange [data-rule="max"]', '0.5')
    click(page, '#applyFilters')
    assert page.locator('#sres .slabel').inner_text() == 'Nessun risultato'
    # Ogni filtro attivo è un chip che si toglie da solo.
    assert page.locator('#quickFilters [data-drop]').all_inner_texts() == ['Il 30/03/2025', 'Fino a 0,5 MB']
    assert page.locator('#quickFilters [data-drop]>svg').count() == 2   # la × è un'icona
    click(page, '#quickFilters [data-drop="range.size"]')
    assert page.locator('#sres .slabel').inner_text() == '1 risultato'
    click(page, '#toggleFilters')
    click(page, '#clearFilters')
    assert page.inner_text('#applyFilters') == 'Mostra 3 risultati'
    click(page, '#applyFilters')
    assert page.locator('#sres .slabel').inner_text() == '3 risultati'
    # Filtri rapidi: un tocco applica, un altro toglie; i chip attivi vanno in testa.
    assert page.locator('#quickFilters [data-clear]').count() == 0
    order = page.locator('#quickFilters .qf').all_inner_texts()
    click(page, '#quickFilters [data-flag="fav"]')
    # Con un filtro attivo compare in fondo alla riga la X che li toglie tutti.
    assert page.locator('#quickFilters .qf').last.get_attribute('aria-label') == 'Azzera filtri'
    assert page.locator('#sres [data-id]').count() == 1
    # Il chip toccato resta al suo posto e cambia solo colore.
    assert page.locator('#quickFilters .qf:not(.clear)').all_inner_texts() == order
    assert page.locator('#quickFilters .qf.on').get_attribute('data-flag') == 'fav'
    click(page, '#quickFilters [data-kind="note"]')
    assert page.locator('#sres .slabel').inner_text() == 'Nessun risultato'
    click(page, '#quickFilters [data-clear]')
    assert page.locator('#sres .slabel').inner_text() == '3 risultati'
    click(page, '#quickFilters [data-kind="note"]')
    assert page.locator('#sres [data-note="a"]').count() == 1 and page.locator('#sres [data-id]').count() == 0
    click(page, '#quickFilters [data-kind="note"]')
    click(page, '#toggleFilters')
    page.select_option('#searchRange [data-pick="when"]', '1')
    assert page.locator('#sres [data-note="a"]').count() == 1 and page.locator('#sres [data-id]').count() == 0
    assert page.locator('#quickFilters [data-drop="range.date"]').inner_text().replace('\xa0', ' ') == 'Oggi'
    page.select_option('#searchRange [data-pick="when"]', '7')
    page.keyboard.press('Escape')
    assert page.locator('#filterForm').is_hidden() and page.locator('#search').is_visible()
    assert page.locator('#sres [data-note="a"]').count() == 1
    click(page, '#sx')
    page.wait_for_selector('#search', state='hidden')
    click(page, '[data-f2="folders"]')
    click(page, '#bFolder')
    click(page, '[data-kind="smart"]')
    page.fill('#fIn', 'File grandi')
    page.click('#smartAdvanced summary')
    page.select_option('#smartRange [data-pick="size"]', 'custom')
    page.fill('#smartRange [data-rule="min"]', '1')
    page.fill('#smartRange [data-rule="max"]', '0.5')
    click(page, '#fOk')
    assert page.locator('#smartError').is_visible()
    page.fill('#smartRange [data-rule="max"]', '2')
    page.select_option('#smartRange [data-pick="when"]', 'custom')
    page.fill('#smartRange [data-rule="to"]', '2025-03-30')
    click(page, '#fOk')
    page.wait_for_selector('[data-links]')
    assert page.locator('#list [data-id]').count() == 1
    assert page.locator('#list [data-id="b"]').count() == 1
    # Restoring a rule match clears the exclusion without pinning the file.
    click(page, '[data-links]')
    assert page.locator('#linkOptions label:has([data-link="b"]) small').inner_text() == 'Regola'
    click(page, '[data-link="b"]')
    click(page, '#linkSave')
    page.wait_for_selector('#list [data-id="b"]', state='detached')
    # Reopen before the browser delivers the previous asynchronous close event.
    page.evaluate('''()=>{
      document.querySelector('[data-links]').click();
      document.querySelector('#linksDlg').dispatchEvent(new Event('close'))
    }''')
    click(page, '[data-link="b"]')
    click(page, '#linkSave')
    page.wait_for_selector('#list [data-id="b"]')
    click(page, '[data-fedit]')
    page.wait_for_function(NAME_FOCUS)
    page.fill('#smartQuery', 'Altro')
    click(page, '#fOk')
    page.wait_for_selector('#list [data-id]', state='detached')
    click(page, '[data-fedit]')
    page.wait_for_function(NAME_FOCUS)
    page.fill('#smartQuery', '')
    # Simulate another tab writing before the storage event has arrived.
    page.evaluate("""()=>{
      const key='archivio.folders',data=JSON.parse(localStorage.getItem(key));
      data.push({id:'other',name:'Zeta',c:'sky'});
      localStorage.setItem(key,JSON.stringify(data))
    }""")
    click(page, '#fOk')
    assert page.evaluate("JSON.parse(localStorage.getItem('archivio.folders')).some(f=>f.id==='other')")
    page.reload()
    ready(page)
    click(page, '[data-f2="folders"]')
    click(page, '[data-fopen]')
    assert page.locator('#list [data-id]').count() == 1
    click(page, '[data-fedit]')
    page.wait_for_function(NAME_FOCUS)
    assert page.locator('#smartAdvanced').is_visible()
    page.check('#smartFav')
    page.fill('#fIn', 'Archivio')
    click(page, '#fOk')
    assert page.locator('#list [data-id]').count() == 1
    page.reload()
    ready(page)
    click(page, '[data-f2="folders"]')
    click(page, '[data-fopen]')
    assert 'Preferiti' in page.inner_text('.smart-info')
    click(page, '[data-fedit]')
    page.wait_for_function(NAME_FOCUS)
    assert page.is_checked('#smartFav')
    click(page, '#fNo')
    click(page, '#bSearch')
    assert page.locator('#searchTools').is_visible()


def check_words(page):
    """Cartelle per nome, singolare e plurale, refusi, punto in cui compare la parola e titolo prima del testo."""
    page.evaluate("""async()=>{
      const db=await new Promise(r=>{let q=indexedDB.open('archivio');q.onsuccess=()=>r(q.result)});
      const tx=db.transaction(['items'],'readwrite'),store=tx.objectStore('items'),now=Date.now();
      store.clear();
      const long='Parole qualsiasi è così. '.repeat(400);
      for(const row of [
        {id:'t',kind:'pdf',name:'Bolletta luce.pdf',addedAt:now-9e8,size:9,text:'Energia elettrica'},
        {id:'x',kind:'pdf',name:'Scansione.pdf',addedAt:now,size:9,text:long+'qui la bolletta <b>dell’acqua</b>'},
        {id:'n',kind:'note',body:'Riunione\\nPortare il preventivo della caldaia',addedAt:now},
        {id:'c',kind:'text',name:'Caso 12.txt',addedAt:now,size:9,text:'niente'},
        {id:'b',kind:'text',name:'Banca.txt',addedAt:now,size:9,text:'niente'},
        {id:'r',kind:'pdf',name:'Referto Mario.pdf',addedAt:now,size:9,text:'niente'},
        {id:'k',kind:'pdf',name:'ContrattoLavoro_2024.pdf',addedAt:now,size:9,text:'niente'},
        {id:'g',kind:'pdf',name:'Garanzia.pdf',addedAt:now,size:9,text:'niente'},
        {id:'s',kind:'text',name:'Elenco.txt',addedAt:now,size:9,text:'letto male: garanza'}
      ])store.put(row);
      await new Promise(ok=>tx.oncomplete=ok);db.close();
      localStorage.setItem('archivio.folders',JSON.stringify([{id:'v',name:'Vacanze',c:'sky',at:1,modAt:1}]))
    }""")
    page.reload()
    ready(page)
    click(page, '#bSearch')
    label = lambda: page.locator('#sres .slabel').inner_text()
    ids = lambda: page.locator('#sres .row').evaluate_all('l=>l.map(e=>e.dataset.id||e.dataset.note||e.dataset.fopen)')

    def ask(text):
        page.fill('#sq', text)
        return ids()

    assert ask('vacanze') == ['v'] and ask('vacanza') == ['v'] and label() == '1 risultato'
    # Titolo prima del testo, anche se più vecchio; il plurale vale come il singolare.
    assert ask('bolletta') == ['t', 'x'] and ask('bollette') == ['t', 'x'] and label() == '2 risultati'
    # L'estratto compare solo dove il titolo non basta e non esegue mai il contenuto.
    assert page.locator('#sres [data-id=t] mark').count() == 0
    assert page.inner_text('#sres [data-id=x] mark') == 'bolletta' and page.locator('#sres b b').count() == 0
    assert '<b>dell' in page.inner_text('#sres [data-id=x] .rfound')
    assert ask('caldaia') == ['n'] and page.inner_text('#sres mark') == 'caldaia'
    assert ask('banche') == ['b'] and ask('casa') == [] and ask('caso 12') == ['c']
    # Refusi: solo quando non c'è altro, e dichiarati.
    def fixed(text):
        ask(text)
        page.wait_for_function("document.querySelector('#sres .slabel').textContent.startsWith('Forse')")
        return ids()

    for wrong in ['boletta', 'bolletat', 'bollettta']:
        assert fixed(wrong) == ['t', 'x'] and label() == 'Forse cercavi «bolletta» · 2 risultati', (wrong, label())
    assert fixed('vacnze') == ['v'] and fixed('luce boletta') == ['t']
    # Nei titoli: parola non finita, prima lettera, parole attaccate, quattro lettere, due refusi insieme.
    for wrong, right in [('rferto', 'r'), ('refferto', 'r'), ('refer mrio', 'r'), ('teferto', 'r'), ('reffe', 'r'),
                         ('contrato', 'k'), ('lavro', 'k'), ('contrato lavro', 'k'), ('refrto mrio', 'r')]:
        assert fixed(wrong) == [right], (wrong, label())
    # La parola sbagliata sta in un testo: i risultati restano e il titolo simile si propone.
    assert ask('garanza') == ['s']
    page.wait_for_selector('#searchFix')
    assert ids() == ['s'] and 'garanzia' in page.inner_text('#searchFix')
    click(page, '#searchFix')
    assert ids() == ['g'] and page.input_value('#sq') == 'garanzia'
    ask('casa')
    page.wait_for_timeout(500)
    assert ids() == [] and label() == 'Nessun risultato'
    ask('zzzzzz')
    page.wait_for_timeout(500)
    assert ids() == [] and label() == 'Nessun risultato' and page.locator('#sres .shelp').is_visible()
    # I filtri che nascondono i risultati si tolgono da lì.
    ask('caldaia')
    click(page, '#quickFilters [data-kind="pdf"]')
    assert label() == 'Nessun risultato' and page.inner_text('#searchFree').split() == ['Cerca', 'senza', 'filtri', '1']
    click(page, '#searchFree')
    assert ids() == ['n'] and page.locator('#quickFilters .qf.on').count() == 0
    # Una cartella trovata per nome si apre.
    ask('vacanze')
    click(page, '#sres [data-fopen=v]')
    page.wait_for_selector('#search', state='hidden')
    assert page.locator('.ttl2').inner_text() == 'Vacanze'


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        context = browser.new_context(locale='it-IT', viewport={'width': 320, 'height': 655},
                                      timezone_id='Europe/Rome', has_touch=True)
        context.route('**/*', serve)
        tab = context.new_page()
        errors = []
        tab.on('pageerror', lambda e: errors.append(str(e)))
        tab.set_default_timeout(5000)
        tab.goto(URL)
        ready(tab)
        check_typing_scroll(tab)
        check_filters(tab)
        check_words(tab)
        # Fogli delle Impostazioni: angolo superiore = pulsante dell'intestazione + margine.
        tab.reload()
        ready(tab)
        click(tab, '#bSet')
        tab.wait_for_selector('#settings.on')
        tab.wait_for_function("!document.querySelector('#settings').getAnimations().length")
        dx, dy, outer = tab.evaluate('([sel,child,corner])=>(' + CORNERS + ')(sel).fit(child,corner)', ['#settings', '#setDone', 'tr'])
        radius = tab.evaluate("parseFloat(getComputedStyle(document.querySelector('#settings')).borderTopRightRadius)")
        assert abs(dx - dy) <= .5 and abs(outer - radius) <= .5, (dx, dy, outer, radius)
        assert not tab.locator('#settings').evaluate("el=>el.classList.contains('sqc')")
        browser.close()
        assert not errors, errors
        print('check_filters, check_words OK')
