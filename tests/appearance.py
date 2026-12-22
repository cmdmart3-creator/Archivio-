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
assert.equal(ui.layout,'classic');assert.equal(ui.glowMotion,'slow');assert.equal(ui.num,'outfit');
ui=load({glow:'soft',c:{media:'pink'},dash:{order:['note','file','media'],folder:false},home:{quick:true}});
assert.equal(ui.glowMotion,'slow');
assert.equal(ui.c.media,'pink');assert.equal(ui.dash.order.join(','),'note,file,media');
assert.equal(ui.dash.folder,false);assert.equal(ui.home.quick,true);
assert.equal(load({glow:'still'}).glowMotion,'still');
// v150: Fasce, Aurora e Mosaico tornano a Classico; Schedario resta. Le altre scelte non cambiano.
for(const layout of ['aurora','mosaico','fasce','invalid']){
  ui=load({layout,glowMotion:'quick',c:{media:'pink'},num:'tiny',dash:{folder:false}});
  assert.equal(ui.layout,'classic');assert.equal(ui.c.media,'pink');assert.equal(ui.num,'tiny');assert.equal(ui.dash.folder,false);
}
ctx.uiApply(ui);
assert.equal(documentElement.dataset.homeLayout,'classic');assert.equal(props['--glow-tempo'],.55);assert(!classes.has('g-still'));
assert.equal(load({layout:'schedario'}).layout,'schedario');
assert.equal(load({glowMotion:5}).glowMotion,'slow');
ctx.uiApply(load({glowMotion:'still'}));assert(classes.has('g-still'));
// v150: un solo stile dei riquadri. Tutte le vecchie preferenze di bagliore e contorno si scartano.
for(const style of ['free','minimal','original','edge','nebula','wave','fog','none']){
  ui=load({glowStyle:style,num:'jer',glowIntensity:0,edgeWidth:'thin',numScan:false,glow:'vivid',fogShape:'bar',meters:true,glowMotion:'normal',c:{note:'lime'}});ctx.uiApply(ui);
  for(const k of ['glow','glowStyle','glowIntensity','edgeWidth','numScan','fogShape','meters'])assert(!(k in ui),k);
  assert.equal(documentElement.dataset.glowStyle,undefined);
  assert.equal(ui.num,'jer');assert.equal(ui.glowMotion,'normal');assert.equal(ui.c.note,'lime');
}
// v127: un solo materiale; la vecchia scelta delle superfici viene ignorata.
assert.equal(load({glass:'solid'}).glass,undefined);
// v136: il nuovo ordine della Home arriva solo a chi non aveva mai cambiato quello iniziale.
const oldOrder=['due','cards','loose','resume','soon','quick','favorites','photos','recent'],newOrder='due,soon,cards,quick,loose,resume,favorites,photos,recent';
assert.equal(load({}).home.order.join(),newOrder);
assert.equal(load({home:{order:oldOrder}}).home.order.join(),newOrder);
assert.equal(load({home:{rev:136,order:oldOrder}}).home.order.join(),oldOrder.join());
const mine=[...oldOrder].reverse();assert.equal(load({home:{order:mine}}).home.order.join(),mine.join());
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
        page.evaluate("localStorage.setItem('archivio.ui',JSON.stringify({layout:'fasce',glowStyle:'original',glowMotion:'normal',c:{media:'pink'}}))")
        page.reload()
        ready(page)
        # v150: chi usava Fasce e Neon ritrova Classico con il solo stile rimasto.
        assert page.locator('html').get_attribute('data-home-layout') == 'classic'
        assert page.locator('html').get_attribute('data-glow-style') is None
        click(page, '#bSet')
        click(page, '#bCustom')
        assert page.locator('#custom details').count() == 0
        assert page.locator('#cPrev').is_visible()
        assert page.locator('#cTabs button[aria-pressed="true"]').inner_text() == 'Stile'
        open_custom_panel(page, 'layout')
        preview = page.locator('#cPrev [data-sec="media"]')
        open_custom_panel(page, 'numbers')
        assert page.locator('.seg[data-k="glowMotion"] .on').get_attribute('data-v') == 'normal'
        open_custom_panel(page, 'layout')
        assert page.locator('#cPrev [data-act]').count() == 0

        def choose(key, value):
            click(page, f'.seg[data-k="{key}"] [data-v="{value}"]')

        assert page.locator('.seg[data-k="layout"] button').all_text_contents() == ['Classico','Schedario']
        for layout in ['schedario', 'classic']:
            choose('layout', layout)
            assert page.locator('html').get_attribute('data-home-layout') == layout
        open_custom_panel(page, 'colors')
        page.click('.cColorSections [data-sec="note"]')
        page.click('.sws [data-v="pink"]')
        assert page.evaluate("JSON.parse(localStorage.getItem('archivio.ui')).c.note") == 'pink'
        click(page, '#cPrev [data-sec="media"]')
        assert page.locator('#cSelN').inner_text() == 'Foto'
        # Un solo stile: niente scelta, bagliore o contorno, in ogni disposizione.
        assert page.locator('.cStyles, [data-style], #glowIntensity, [data-k="edgeWidth"], [data-k="numScan"], .dglow').count() == 0
        for selector in ['#list .dash .dcard', '#cPrev .dash [data-sec="media"]']:
            plain = page.locator(selector).first.evaluate('''el=>{const c=getComputedStyle(el);return [c.backgroundColor,c.backgroundImage,c.boxShadow,c.clipPath]}''')
            assert plain == ['rgba(0, 0, 0, 0)', 'none', 'none', 'none'], plain
        # Gruppi e finestre invece tengono il fondo pieno.
        assert page.locator('#cBody .cgrp:visible').first.evaluate('el=>getComputedStyle(el).backgroundColor') != 'rgba(0, 0, 0, 0)'
        page.click('.sws [data-v="pink"]')
        # Il riflesso nei numeri c'è con ogni font e segue il Movimento.
        open_custom_panel(page, 'numbers')
        number = preview.locator('.num')
        style = lambda prop: number.evaluate('(el,p)=>getComputedStyle(el)[p]', prop)
        families = []
        for font in ['dot','jer','sys','round','tiny','outfit']:
            choose('num', font)
            families.append(style('fontFamily'))
            assert 'card-number-scan' in style('animationName')
        assert len(set(families)) == 6
        duration = float(style('animationDuration').removesuffix('s'))
        choose('glowMotion', 'slow')
        assert float(style('animationDuration').removesuffix('s')) > duration
        choose('glowMotion', 'still')
        assert style('animationPlayState') == 'paused'
        choose('glowMotion', 'quick')
        assert style('animationPlayState') == 'running'
        # Riduci movimenti sta in Info e accessibilità e vale anche per l'anteprima.
        def reduce_motion(on):
            click(page, '#cBack')
            click(page, '#bInfoSet')
            box = page.locator('#pInfo [data-k="rm"]')
            box.check() if on else box.uncheck()
            click(page, '#pInfo .subBack')
            click(page, '#bCustom')
        reduce_motion(True)
        assert style('animationPlayState') == 'paused'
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
        assert page.locator('html').get_attribute('data-home-layout') == 'classic'
        assert page.locator('#list [data-f2="folders"]').count() == 0
        card = page.locator('#list .dash .dcard').first
        play = "el=>getComputedStyle(el.querySelector('.num')).animationPlayState"
        assert card.evaluate(play) == 'running'
        # Fuori dallo schermo i numeri si fermano, poi ripartono.
        page.evaluate("()=>{const d=document.createElement('div');d.id='spacer';d.style.height='4000px';document.querySelector('#list').append(d);scrollTo(0,3000)}")
        page.wait_for_selector('#list .dash.offview', state='attached')
        assert card.evaluate(play) == 'paused'
        page.evaluate("scrollTo(0,0)")
        page.wait_for_selector('#list .dash:not(.offview)', state='attached')
        assert card.evaluate(play) == 'running'
        page.evaluate("document.querySelector('#spacer').remove()")
        # Anche l'anteprima in un pannello chiuso resta ferma: la scansione ridisegna a ogni fotogramma.
        click(page, '#bSet')
        click(page, '#bCustom')
        page.wait_for_selector('#cPrev .num', state='attached')
        click(page, '#cBack')
        click(page, '#setDone')
        page.wait_for_timeout(400)
        assert page.locator('#cPrev .num').first.evaluate('el=>getComputedStyle(el).animationPlayState') == 'paused'
        for width in [320, 390, 768]:
            page.set_viewport_size(dict(width=width, height=844))
            assert page.locator('#list .dash').evaluate('el=>el.scrollWidth<=el.clientWidth+1')
        click(page, '#bSet')
        click(page, '#bCustom')
        open_custom_panel(page, 'numbers')
        assert page.locator('.seg[data-k="glowMotion"] .on').get_attribute('data-v') == 'quick'
        assert page.evaluate("JSON.parse(localStorage.getItem('archivio.ui')).c.media") == 'pink'
        click(page, '#cReset')
        click(page, '#dlgOk')
        page.wait_for_function("document.documentElement.dataset.homeLayout==='classic'")
        assert page.locator('.seg[data-k="glowMotion"] .on').get_attribute('data-v') == 'slow'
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
