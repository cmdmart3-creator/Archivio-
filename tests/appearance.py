"""Preferenze della Home e del glow: migrazione, persistenza e funzionamento."""
import subprocess
import sys
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def check_logic():
    # Eseguibile anche senza un browser: gli stessi script di produzione e
    # un documentElement/localStorage minimo, senza modificare dati reali.
    code = r"""
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
let stored=null;
const classes=new Set(),props={};
const documentElement={dataset:{},style:{setProperty:(k,v)=>props[k]=v},classList:{toggle:(k,on)=>on?classes.add(k):classes.delete(k)}};
const ctx={document:{documentElement},localStorage:{getItem:()=>stored},matchMedia:()=>({matches:false})};
ctx.window=ctx;vm.createContext(ctx);
vm.runInContext(fs.readFileSync('src/settings/prepaint.js','utf8'),ctx);
function load(s){stored=JSON.stringify(s);return ctx.uiLoad()}
let ui=load({});
assert.equal(ui.layout,'classic');assert.equal(ui.glowStyle,'minimal');
assert.equal(ui.glowIntensity,100);assert.equal(ui.glowMotion,'normal');
assert.equal(ui.edgeWidth,'ultra');assert.equal(ui.numScan,false);assert.equal(ui.num,'outfit');
ui=load({glow:'soft',c:{media:'pink'},dash:{order:['note','file','media'],folder:false},home:{quick:true}});
assert.equal(ui.glowIntensity,50);assert.equal(ui.glowMotion,'slow');
assert.equal(ui.c.media,'pink');assert.equal(ui.dash.order.join(','),'note,file,media');
assert.equal(ui.dash.folder,false);assert.equal(ui.home.quick,true);
ui=load({glow:'still'});assert.equal(ui.glowIntensity,55);assert.equal(ui.glowMotion,'still');
for(const layout of ['aurora','mosaico','fasce']){
  ui=load({glow:'soft',layout,glowStyle:'edge',glowIntensity:0,glowMotion:'quick',c:{media:'pink'},num:'tiny',dash:{folder:false}});
  assert.equal(ui.layout,'fasce');assert.equal(ui.c.media,'pink');assert.equal(ui.num,'tiny');assert.equal(ui.dash.folder,false);
}
ctx.uiApply(ui);
assert.equal(documentElement.dataset.homeLayout,'fasce');
assert.equal(documentElement.dataset.glowStyle,'original');
assert.equal(props['--glow-intensity'],0);assert.equal(props['--glow-tempo'],.55);assert(classes.has('g-off'));assert(!classes.has('g-still'));
assert.equal(load({layout:'schedario'}).layout,'schedario');
assert.equal(load({layout:'invalid',glowStyle:'unknown',glowIntensity:-1,glowMotion:'invalid'}).layout,'classic');
assert.equal(load({glowIntensity:'55'}).glowIntensity,100);
assert.equal(load({glowStyle:'unknown'}).glowStyle,'minimal');
assert.equal(load({glowMotion:5}).glowMotion,'normal');
// Stili dei riquadri e scansione sono indipendenti e resistono alla serializzazione.
for(const style of ['free','minimal','original'])for(const scan of [false,true]){
  ui=load({glowStyle:style,numScan:scan,edgeWidth:'micro',glowIntensity:100,glowMotion:'still'});
  ui=load(ui);ctx.uiApply(ui);
  assert.equal(documentElement.dataset.glowStyle,style);
  assert.equal(documentElement.dataset.edgeWidth,'micro');
  assert(!classes.has('g-off'));
  assert.equal(classes.has('num-scan'),scan||style==='free');
  assert(classes.has('g-still'));
}
for(const legacy of ['nebula','wave','edge']){
  ui=load({glowStyle:legacy,num:'jer',glowIntensity:37});
  assert.equal(ui.glowStyle,'original');assert.equal(ui.numScan,true);
  assert.equal(ui.num,'jer');assert.equal(ui.glowIntensity,37);
  assert.equal(load({...ui,numScan:false}).numScan,false);
}
assert.equal(load({edgeWidth:'unknown',numScan:'true'}).edgeWidth,'ultra');
// v127: un solo materiale; la vecchia scelta delle superfici viene ignorata.
assert.equal(load({glass:'solid'}).glass,undefined);
// v108: Nebbia diventa Neon (v150) con colori, numeri e intensità invariati; la forma della nebbia sparisce.
ui=load({glowStyle:'fog',fogShape:'bar',meters:true,num:'round',numScan:false,glowIntensity:64,c:{note:'lime'}});ctx.uiApply(ui);
assert.equal(ui.glowStyle,'original');assert.equal(documentElement.dataset.glowStyle,'original');assert.equal('fogShape' in ui,false);
assert.equal(documentElement.dataset.fogShape,undefined);assert.equal('meters' in ui,false);assert.equal(ui.num,'round');
assert.equal(ui.numScan,false);assert.equal(ui.glowIntensity,64);assert.equal(ui.c.note,'lime');
assert.equal(load({glowStyle:'fog'}).numScan,false);
// Nessuno diventa Neon con il bagliore spento (intensità 0), una sola volta: poi vale l'intensità salvata.
ui=load({glowStyle:'none',glowIntensity:80,numScan:true});ctx.uiApply(ui);
assert.equal(ui.glowStyle,'original');assert.equal(ui.glowIntensity,0);assert(classes.has('g-off')&&classes.has('num-scan'));
assert.equal(load({...ui,glowIntensity:45}).glowIntensity,45);
// v136: Libero tiene sempre attivo il riflesso nei numeri, senza cambiare la preferenza salvata.
ui=load({glowStyle:'free',numScan:false});ctx.uiApply(ui);assert.equal(documentElement.dataset.glowStyle,'free');assert.equal(ui.numScan,false);assert(classes.has('num-scan'));
// v136: il nuovo ordine della Home arriva solo a chi non aveva mai cambiato quello iniziale.
const oldOrder=['due','cards','loose','resume','soon','quick','favorites','photos','recent'],newOrder='due,soon,cards,quick,loose,resume,favorites,photos,recent';
assert.equal(load({}).home.order.join(),newOrder);
assert.equal(load({home:{order:oldOrder}}).home.order.join(),newOrder);
assert.equal(load({home:{rev:136,order:oldOrder}}).home.order.join(),oldOrder.join());
const mine=[...oldOrder].reverse();assert.equal(load({home:{order:mine}}).home.order.join(),mine.join());
ui=load({glowStyle:'minimal'});ctx.uiApply(ui);assert.equal(documentElement.dataset.glowStyle,'minimal');assert(!classes.has('g-off'));
ui=load({});assert.equal('meters' in ui,false);
assert.equal(props['--note-fink'],undefined);
assert.equal(load({numScan:'true'}).numScan,false);
ctx.uiApply(load({glowStyle:'edge',numScan:true,glowIntensity:0}));
assert(classes.has('g-off')&&classes.has('num-scan'));
// I contorni interni seguono le dimensioni, non un fattore percentuale.
Object.assign(ctx,{ResizeObserver:class{observe(){}},MutationObserver:class{observe(){}},document:{...ctx.document,body:{nodeType:0}}});
vm.runInContext(fs.readFileSync('src/ui/corners.js','utf8'),ctx);
const rim=[30,30,30,30],clipProps={},glow={_dg:{style:{setProperty:(k,v)=>clipProps[k]=v}}};
for(const [width,inset] of [['micro',.8],['ultra',1.2],['thin',1.8]]){
  documentElement.dataset.edgeWidth=width;
  for(const [w,h] of [[350,90],[110,126]]){
    const d=ctx.sqPath(w,h,rim);ctx.sqGlowClip(glow,rim,d,w,h);
    assert.equal(glow._dg.style.clipPath,'path("'+d+'")');
    const inner=ctx.shiftPath(ctx.sqPath(w-2*inset,h-2*inset,rim.map(r=>r-inset/1.42)),inset);
    assert.equal(clipProps['--glow-ring'],'path(evenodd,"'+d+inner+'")');
    // Il contorno interno sta dentro quello esterno, alla stessa distanza sui quattro lati.
    const n=inner.match(/-?[\d.]+/g).map(Number),xs=n.filter((_,i)=>i%2===0),ys=n.filter((_,i)=>i%2);
    for(const [v,e] of [[Math.min(...xs),inset],[Math.max(...xs),w-inset],[Math.min(...ys),inset],[Math.max(...ys),h-inset]])assert(Math.abs(v-e)<.011);
  }
  ctx.sqGlowClip(glow,rim);
  assert.equal(clipProps['--glow-ring'],'inset(50%)');
}
const items=[...Array.from({length:5},()=>({kind:'image',size:10})),{kind:'pdf',size:20},{kind:'note',size:0},{kind:'image',archived:true,size:40},{kind:'pdf',note:'n',size:12}];
Object.assign(ctx,{UI:load({dash:{order:['file','note','media']}}),liveItems:()=>items,
  isMedia:i=>i.kind==='image',isFile:i=>i.kind==='pdf',fList:()=>[{},{}],
  backupAge:()=>null,BK:false,filter:'all',cSel:'file',isFView:()=>false,
  performance:{now:()=>2000},pad2:n=>String(n).padStart(2,'0'),fmtSize:n=>n+' B',
  ico:()=>'<svg></svg>',esc:s=>s,calDays:()=>0,folderOf:()=>null,linked:()=>false});
vm.runInContext(fs.readFileSync('src/home/dashboard.js','utf8'),ctx);
let markup=ctx.dash();
assert(markup.includes('data-small="3"'));assert(markup.includes('data-tiles="4"'));
assert(markup.includes('d-file d-cat'));assert(markup.includes('data-act="backup"'));
assert(markup.includes('data-f2="folders"'));assert(markup.includes('07</span>'));
assert(markup.includes('02</span>'));assert(markup.includes('--ph:-2.00s'));
assert(markup.indexOf('data-f2="file"')<markup.indexOf('data-f2="note"'));
assert(!markup.includes('class="meter"'));
// v112: niente più percentuali, anche se una preferenza vecchia le chiede.
ctx.UI.meters=true;
markup=ctx.dash();
assert(!markup.includes('del totale')&&!markup.includes('>foto e video</span>'));
// v124: sotto il numero un dato nuovo, non il titolo ripetuto.
assert(markup.includes('>50 B</span>')&&markup.includes('>20 B</span>')&&markup.includes('>nessuna nota</span>')&&markup.includes('>0 elementi</span>'));
assert(!markup.includes('del limite'));
delete ctx.UI.meters;
markup=ctx.dash(true);
assert(markup.includes('d-file d-cat sel'));assert(markup.includes('data-sec="folder"'));
assert(!markup.includes('data-f2=')&&!markup.includes('data-act='));
// v125: nelle cartelle contano anche note e cartelle Smart, ogni elemento una volta sola.
Object.assign(ctx,{fList:()=>[{id:'a'},{id:'s',smart:{}}],folderOf:i=>i.kind==='note',linked:i=>i.kind==='note'||i.kind==='pdf'});
assert(ctx.dash().includes('>2 elementi</span>'));
Object.assign(ctx,{fList:()=>[{},{}],folderOf:()=>null,linked:()=>false});
ctx.UI.dash.file=false;ctx.UI.dash.folder=false;
markup=ctx.dash();assert(markup.includes('data-small="2"'));assert(!markup.includes('data-f2="file"'));assert(!markup.includes('data-f2="folders"'));
ctx.UI.dash.media=ctx.UI.dash.note=ctx.UI.dash.all=false;
assert.equal(ctx.dash(),'');assert(ctx.dash(true).includes('data-sec="folder"'));
console.log('check_appearance_logic OK');
"""
    subprocess.run(['node', '-'], cwd=ROOT, input=code, text=True, check=True)


# Distanza tra l'angolo in alto a destra del bollino e la curva a superellisse del riquadro:
# deve essere uguale ai due margini (alto e destra) lungo tutto l'arco.
BADGE_GAP = r"""(sel)=>{
  const t=document.querySelector(sel),b=t.querySelector('.badge'),T=t.getBoundingClientRect(),B=b.getBoundingClientRect();
  const k=t.offsetWidth/T.width;   // anteprima rimpicciolita con zoom: misure in px CSS del riquadro
  const nums=sqPath(t.offsetWidth,t.offsetHeight,t._sr).match(/-?[0-9.]+/g).map(Number),pts=[];
  for(let i=0;i<nums.length;i+=2)pts.push([nums[i],nums[i+1]]);
  const seg=(p,a,c)=>{const dx=c[0]-a[0],dy=c[1]-a[1],l=dx*dx+dy*dy,k=l?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/l)):0;
    return Math.hypot(p[0]-a[0]-k*dx,p[1]-a[1]-k*dy)};
  const r=k*B.height/2,cx=k*(B.right-T.left)-r,cy=k*(B.top-T.top)+r,gaps=[];
  for(let i=0;i<=30;i++){const a=i*Math.PI/60,p=[cx+r*Math.cos(a),cy-r*Math.sin(a)];
    let m=Infinity;for(let j=1;j<pts.length;j++)m=Math.min(m,seg(p,pts[j-1],pts[j]));gaps.push(m)}
  return {top:k*(B.top-T.top),right:k*(T.right-B.right),min:Math.min(...gaps),max:Math.max(...gaps),
    ring:getComputedStyle(b).boxShadow,sqc:t.classList.contains('sqc')}
}"""


def check_badge(page, selector='#list .d-all'):
    g = page.evaluate(BADGE_GAP, selector)
    assert g['sqc'] and abs(g['top'] - g['right']) <= .5, g
    assert g['max'] - g['min'] <= 1 and abs(g['min'] - g['top']) <= 1, g
    if 'warn' not in page.locator(selector + ' .badge').get_attribute('class'):
        assert g['ring'].startswith('rgba(255, 255, 255, 0.13) 0px 0px 0px 1px inset'), g


def check_browser():
    from playwright.sync_api import sync_playwright
    from regression import URL, ready, serve, click, open_custom_panel

    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        context = browser.new_context(viewport={'width': 390, 'height': 844},
                                      reduced_motion='no-preference')
        context.route('**/*', serve)
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(URL)
        ready(page)
        assert page.locator('html').get_attribute('data-home-layout') == 'classic'
        # Primo avvio: un invito al posto dei riquadri a zero; con preferenze salvate tornano i riquadri.
        assert page.locator('#list .hero button').count() == 3 and page.locator('#list .dcard').count() == 0
        page.evaluate("localStorage.setItem('archivio.ui','{}')")
        page.reload()
        ready(page)
        check_badge(page)
        page.evaluate("localStorage.setItem('archivio.ui',JSON.stringify({layout:'aurora',glow:'soft',c:{media:'pink'}}))")
        page.reload()
        ready(page)
        assert page.locator('html').get_attribute('data-home-layout') == 'fasce'
        check_badge(page)
        click(page, '#bSet')
        click(page, '#bCustom')
        assert page.locator('#custom details').count() == 0
        check_badge(page, '#cPrev .d-all')
        assert page.locator('#cPrev').is_visible()
        assert page.locator('#cTabs button[aria-pressed="true"]').inner_text() == 'Stile'
        open_custom_panel(page, 'layout')
        preview = page.locator('#cPrev [data-sec="media"]')
        assert page.locator('#glowIntensity').input_value() == '50'
        assert page.locator('.seg[data-k="glowMotion"] .on').get_attribute('data-v') == 'slow'
        assert page.locator('#cPrev [data-act]').count() == 0

        def choose(key, value):
            click(page, f'.seg[data-k="{key}"] [data-v="{value}"]')

        def pick_style(style):
            click(page, f'.cStyles [data-style="{style}"]')
            assert page.locator('html').get_attribute('data-glow-style') == style
            assert page.locator(f'.cStyles [data-style="{style}"]').get_attribute('aria-pressed') == 'true'

        def css(prop):
            preview.locator(':scope > .dglow').wait_for(state='attached')
            return preview.evaluate('(el,p)=>getComputedStyle(el.querySelector(":scope > .dglow"),"::before")[p]', prop)

        assert page.locator('.seg[data-k="layout"] button').all_text_contents() == ['Classico','Fasce','Schedario']
        for layout in ['classic', 'fasce']:
            choose('layout', layout)
            assert page.locator('html').get_attribute('data-home-layout') == layout
        # I cinque riquadri hanno la stessa larghezza, con numeri a destra e testo a sinistra.
        for selector in ['#list .dash', '#cPrev .dash']:
            dash = page.locator(selector)
            assert dash.locator(':scope > .dcard').count() == 5
            assert dash.evaluate("""el=>{
                const cards=[...el.querySelectorAll(':scope > .dcard')];
                return getComputedStyle(el).gridTemplateColumns.split(' ').length===1 &&
                  cards.every(c=>Math.abs(c.offsetWidth-el.clientWidth)<=1) &&
                  cards.slice(1).every(c=>{
                    const n=c.querySelector('.num').getBoundingClientRect();
                    const l=c.querySelector('.dhead').getBoundingClientRect();
                    const sub=c.querySelector('.sub').getBoundingClientRect();
                    return getComputedStyle(c).display==='grid' &&
                        n.left>=l.right-1 && sub.top>=l.bottom-1 &&
                        n.right<=c.getBoundingClientRect().right+1;
                  });
            }""")
        open_custom_panel(page, 'glow')
        assert page.locator('#cPrev').is_visible()
        open_custom_panel(page, 'colors')
        page.click('.cColorSections [data-sec="note"]')
        page.click('.sws [data-v="pink"]')
        assert page.evaluate("JSON.parse(localStorage.getItem('archivio.ui')).c.note") == 'pink'
        click(page, '#cPrev [data-sec="media"]')
        assert page.locator('#cSelN').inner_text() == 'Foto'
        open_custom_panel(page, 'glow')
        choose('glowMotion', 'normal')
        # Un solo controllo per lo stile: tre campioni, i vecchi temi e tipi di bagliore non ci sono più.
        assert page.locator('.cStyles button').all_text_contents() == ['Libero', 'Minimal', 'Neon']
        assert page.locator('[data-theme], .seg[data-k="glowStyle"], #row-fogShape').count() == 0
        assert page.locator('#cBody .cgt').first.inner_text().lower() == 'stile dei riquadri'
        number = preview.locator('.num')
        font_before = number.evaluate("el=>getComputedStyle(el).fontFamily")
        scan_before = page.locator('[data-k="numScan"]').is_checked()
        for style, name in [('original', 'air-glow'), ('minimal', 'edge-glow')]:
            pick_style(style)
            # Lo stile non cambia mai i numeri.
            assert number.evaluate("el=>getComputedStyle(el).fontFamily") == font_before
            assert page.locator('[data-k="numScan"]').is_checked() == scan_before
            assert css('animationName') == name
            # La maschera ferma deve seguire sia le pillole che le schede.
            page.wait_for_function("""()=>[...document.querySelectorAll('#cPrev .dcard')].every(el=>{
                const g=el.querySelector(':scope > .dglow');
                if(!g||g.getAttribute('aria-hidden')!=='true')return false;
                const c=getComputedStyle(g);
                return c.clipPath!=='none'&&c.overflow==='hidden'&&c.pointerEvents==='none'&&
                  (el.classList.contains('sqc')?g.style.clipPath===el.style.clipPath:g.style.clipPath.startsWith('inset('))
            })""")
        # Neon: nella Home ogni riquadro tiene il suo colore; nelle cartelle la tinta cambia.
        pick_style('original')
        light = '''el=>{const c=getComputedStyle(el.querySelector(':scope>.dglow'),'::before');return [c.animationName,c.backgroundImage]}'''
        home = page.locator('#list .dash .dcard').evaluate_all('els=>els.map(' + light + ')')
        assert len(home) == 5 and all(name == 'air-glow' for name, _ in home), home
        assert len({color for _, color in home}) == 5, home
        page.evaluate("()=>{const b=document.createElement('button');b.id='folProbe';b.className='dcard folcard';document.querySelector('#list').append(b)}")
        page.wait_for_selector('#folProbe > .dglow', state='attached')
        assert page.locator('#folProbe').evaluate(light)[0] == 'air-glow, aihue'
        page.evaluate("document.querySelector('#folProbe').remove()")
        # Libero: niente fondo, contorno o bagliore; Intensità e Spessore non servono.
        pick_style('free')
        for selector in ['#list .dash .dcard', '#cPrev .dash [data-sec="media"]']:
            free = page.locator(selector).first.evaluate('''el=>{const c=getComputedStyle(el);return [c.backgroundColor,c.backgroundImage,c.boxShadow,c.clipPath,
                getComputedStyle(el.querySelector(':scope>.dglow')).display]}''')
            assert free == ['rgba(0, 0, 0, 0)', 'none', 'none', 'none', 'none'], free
        assert 'card-number-scan' in number.evaluate("el=>getComputedStyle(el).animationName")
        assert page.locator('#cGlowIntensity').is_hidden() and page.locator('#row-edgeWidth').is_hidden()
        # Minimal: contorno animato in bianco e nero; i colori salvati non cambiano.
        pick_style('minimal')
        assert number.evaluate("el=>getComputedStyle(el).fontFamily") == font_before
        assert preview.locator(':scope > .dglow').evaluate("el=>getComputedStyle(el).display") != 'none'
        assert css('animationName') == 'edge-glow'
        grey = page.locator('#cPrev [data-sec="media"]').evaluate("el=>getComputedStyle(el).getPropertyValue('--g1').trim()")
        assert grey.replace(' ', '') == 'rgba(225,225,235,.75)', grey
        assert page.evaluate("JSON.parse(localStorage.getItem('archivio.ui')||'{}').c?.media") != 'silver'
        assert page.locator('#row-edgeWidth').is_visible()
        open_custom_panel(page, 'colors')
        assert page.locator('#cMinimalNote').is_visible()
        assert page.locator('#cPrev').is_visible()
        pick_style('original')
        assert page.locator('#cMinimalNote').is_hidden()
        pick_style('minimal')
        assert css('animationPlayState') == 'running'
        # Neon ha portato la sua palette: rimetti il rosa a Foto per le verifiche successive.
        # Toccare l'anteprima porta alla scheda Colori.
        click(page, '#cPrev [data-sec="media"]')
        assert page.locator('#cTabs button[aria-pressed="true"]').inner_text() == 'Colori'
        page.click('.sws [data-v="pink"]')
        open_custom_panel(page, 'glow')
        scan = page.locator('[data-k="numScan"]')
        wrapper = preview.locator(':scope > .dglow')
        assert not scan.is_checked()
        assert 'card-number-scan' not in number.evaluate("el=>getComputedStyle(el).animationName")
        # L'anello della luce cambia spessore e il centro resta trasparente: nessun pannello sotto.
        assert page.locator('.dglow-core').count() == 0
        rings = set()
        for width in ['micro', 'ultra', 'thin']:
            choose('edgeWidth', width)
            ring = wrapper.evaluate('el=>getComputedStyle(el).clipPath')
            assert ring.startswith('path(evenodd')
            rings.add(ring)
        assert len(rings) == 3
        open_custom_panel(page, 'numbers')
        scan.check()
        open_custom_panel(page, 'glow')
        assert 'card-number-scan' in number.evaluate("el=>getComputedStyle(el).animationName")
        pick_style('original')
        assert page.locator('#row-edgeWidth').is_hidden()
        assert page.locator('#cGlowIntensity').is_visible()
        # La scansione scelta resta attiva anche cambiando stile.
        assert scan.is_checked()
        assert 'card-number-scan' in number.evaluate("el=>getComputedStyle(el).animationName")
        open_custom_panel(page, 'numbers')
        scan.uncheck()
        open_custom_panel(page, 'glow')
        assert 'card-number-scan' not in number.evaluate("el=>getComputedStyle(el).animationName")
        pick_style('minimal')
        assert not scan.is_checked()
        # Toccare l'anteprima porta alla scheda Colori.
        click(page, '#cPrev [data-sec="media"]')
        assert page.locator('#cTabs button[aria-pressed="true"]').inner_text() == 'Colori'
        page.click('.sws [data-v="pink"]')
        open_custom_panel(page, 'glow')
        assert wrapper.evaluate("el=>getComputedStyle(el).visibility") == 'visible'
        assert page.locator('#row-edgeWidth').is_visible()
        open_custom_panel(page, 'numbers')
        scan.check()
        open_custom_panel(page, 'glow')
        families = []
        for font in ['dot','jer','sys','round','tiny','outfit']:
            choose('num', font)
            families.append(number.evaluate("el=>getComputedStyle(el).fontFamily"))
            assert 'card-number-scan' in number.evaluate("el=>getComputedStyle(el).animationName")
        assert len(set(families)) == 6
        duration = float(css('animationDuration').removesuffix('s'))
        choose('glowMotion', 'slow')
        assert float(css('animationDuration').removesuffix('s')) > duration
        choose('glowMotion', 'still')
        assert css('animationPlayState') == 'paused'
        # Fermo ferma anche la scansione dei numeri.
        assert number.evaluate('el=>getComputedStyle(el).animationPlayState') == 'paused'
        choose('glowMotion', 'quick')
        assert css('animationPlayState') == 'running'
        page.locator('#glowIntensity').evaluate("""el=>{
            el.value=0;el.dispatchEvent(new Event('input',{bubbles:true}));
            el.dispatchEvent(new Event('change',{bubbles:true}))
        }""")
        assert css('animationPlayState') == 'paused'
        assert number.evaluate('el=>getComputedStyle(el).animationPlayState') == 'running'
        page.locator('#glowIntensity').evaluate("""el=>{
            el.value=37;el.dispatchEvent(new Event('input',{bubbles:true}));
            el.dispatchEvent(new Event('change',{bubbles:true}))
        }""")
        assert page.locator('#glowIntensityValue').inner_text() == '37%'
        assert css('animationPlayState') == 'running'
        # Riduci movimenti sta in Info e accessibilità e vale anche per l'anteprima.
        def reduce_motion(on):
            click(page, '#cBack')
            click(page, '#bInfoSet')
            box = page.locator('#pInfo [data-k="rm"]')
            box.check() if on else box.uncheck()
            click(page, '#pInfo .subBack')
            click(page, '#bCustom')
        reduce_motion(True)
        assert css('animationPlayState') == 'paused'
        assert number.evaluate('el=>getComputedStyle(el).animationPlayState') == 'paused'
        reduce_motion(False)
        open_custom_panel(page, 'cards')
        assert page.locator('#cPrev').is_hidden()
        assert page.locator('[data-k="home.cards"]').count() == 1
        master = page.locator('#home-cards')
        master.uncheck()
        assert page.locator('#cCardsOff').is_visible()
        assert page.locator('#list .dash').count() == 0
        master.check()
        assert page.locator('#cCardsOff').is_hidden()
        click(page, '#dash-folder')
        assert page.locator('#list [data-f2="folders"]').count() == 0
        page.reload()
        ready(page)
        assert page.locator('html').get_attribute('data-home-layout') == 'fasce'
        assert page.locator('html').get_attribute('data-glow-style') == 'minimal'
        assert page.locator('html').get_attribute('data-edge-width') == 'thin'
        assert 'num-scan' in page.locator('html').get_attribute('class').split()
        assert page.locator('#list [data-f2="folders"]').count() == 0
        # Il riflesso ruota senza sfocatura: il filtro su un livello così grande costava metà della CPU.
        card = page.locator('#list .dash .dcard').first
        assert card.evaluate("el=>getComputedStyle(el.querySelector(':scope>.dglow'),'::before').filter") == 'none'
        play = """el=>[getComputedStyle(el.querySelector(':scope>.dglow'),'::before').animationPlayState,
          getComputedStyle(el.querySelector('.num')).animationPlayState]"""
        assert card.evaluate(play) == ['running', 'running']
        # Fuori dallo schermo bagliore e numeri si fermano, poi ripartono.
        page.evaluate("()=>{const d=document.createElement('div');d.id='spacer';d.style.height='4000px';document.querySelector('#list').append(d);scrollTo(0,3000)}")
        page.wait_for_selector('#list .dash.offview', state='attached')
        assert card.evaluate(play) == ['paused', 'paused']
        page.evaluate("scrollTo(0,0)")
        page.wait_for_selector('#list .dash:not(.offview)', state='attached')
        assert card.evaluate(play) == ['running', 'running']
        page.evaluate("document.querySelector('#spacer').remove()")
        # Anche l'anteprima in un pannello chiuso resta ferma: la scansione ridisegna a ogni fotogramma.
        click(page, '#bSet')
        click(page, '#bCustom')
        page.wait_for_selector('#cPrev .dcard > .dglow', state='attached')
        click(page, '#cBack')
        click(page, '#setDone')
        page.wait_for_timeout(400)
        assert page.locator('#cPrev .dcard > .dglow').first.evaluate("el=>getComputedStyle(el).visibility") == 'hidden'
        assert page.locator('#cPrev .num').first.evaluate('el=>getComputedStyle(el).animationPlayState') == 'paused'
        for width in [320, 390, 768]:
            page.set_viewport_size(dict(width=width, height=844))
            assert page.locator('#list .dash').evaluate('el=>el.scrollWidth<=el.clientWidth+1')
        click(page, '#bSet')
        click(page, '#bCustom')
        assert page.locator('#glowIntensity').input_value() == '37'
        assert page.locator('.seg[data-k="glowMotion"] .on').get_attribute('data-v') == 'quick'
        assert page.evaluate("JSON.parse(localStorage.getItem('archivio.ui')).c.media") == 'pink'
        click(page, '#cReset')
        click(page, '#dlgOk')
        page.wait_for_function("document.documentElement.dataset.homeLayout==='classic'")
        assert page.locator('html').get_attribute('data-glow-style') == 'minimal'
        assert page.locator('#glowIntensity').input_value() == '100'
        assert page.locator('html').get_attribute('data-edge-width') == 'ultra'
        assert not page.locator('[data-k="numScan"]').is_checked()
        assert not errors, errors
        context.close()
        browser.close()
    print('check_appearance_browser OK')


def check_keyframes():
    # Un'animazione senza @keyframes non dà errori, semplicemente non si muove.
    import re
    css = re.sub(r'/\*.*?\*/', '', '\n'.join(p.read_text() for p in (ROOT / 'src').rglob('*.css')), flags=re.S)
    frames = set(re.findall(r'@keyframes ([\w-]+)', css))
    names = {n for v in re.findall(r'animation(?:-name)?:([^;}]+)', css) for part in re.split(r',(?![^(]*\))', v)
             for n in re.findall(r'^\s*([a-z][\w-]*)', part)} - {'none', 'var'}
    assert names <= frames, names - frames
    print('check_keyframes OK')


if __name__ == '__main__':
    check_keyframes()
    check_logic()
    if '--logic-only' not in sys.argv:
        check_browser()
