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
assert(!('layout' in ui));assert.equal(ui.num,'outfit');
// v151: lo sfondo ha tre zone; una tinta sconosciuta torna a quella iniziale, '' vuol dire nessuna.
assert.deepEqual({...ui.bg},{top:'nero',mid:'grigio',low:'grafite',amount:'soft',kind:'glass',move:true});
ui=load({bg:{top:'sky',mid:'constructor',low:'',amount:'x'}});ctx.uiApply(ui);
assert.deepEqual({...ui.bg},{top:'sky',mid:'grigio',low:'',amount:'soft',kind:'glass',move:true});
assert.equal(load({bg:{move:false}}).bg.move,false);
// v154: chi non aveva toccato lo sfondo della v151 riceve quello nuovo; le scelte fatte restano.
assert.deepEqual({...load({bg:{top:'',mid:'',low:'rame',amount:'soft',kind:'glass',move:false}}).bg},{...ctx.UI0.bg});
assert.equal(load({bg:{top:'',mid:'',low:'rame',amount:'mid',move:false}}).bg.low,'rame');
assert(props['--bg-top'].startsWith('rgba('));assert.equal(props['--bg-low'],'transparent');
// v167: senza colori la pagina è nera; una zona Nero è nera anche accanto a un colore.
for(const [top,mid,low,kind,black] of [['','','','black',''],['nero','nero','nero','black','top mid low'],['nero','','','black','top'],['nero','silver','nero','glass','top low'],['','silver','','glass','']]){
  ctx.uiApply(load({bg:{top,mid,low}}));assert.equal(documentElement.dataset.bg,kind);assert.equal(documentElement.dataset.bgBlack,black);
  assert.equal(documentElement.dataset.bgMove,kind==='glass'?'on':'off');
}
// v200: con una tinta anche la base la segue; con i neutri, il nero o nessun colore restano i grigi del foglio di stile.
const steps=['--s1','--s2','--s3','--s4','--s5','--sb'],spread=h=>{const p=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));return Math.max(...p)-Math.min(...p)};
const hues=['ruby','fiamma','coral','rame','orange','yellow','lime','sand','sage','mint','teal','sky','blue','cobalto','indigo','violet','lavender','fucsia','pink'];
for(const amount of ['soft','mid','full'])for(const t of hues){
  ctx.uiApply(load({bg:{top:t,mid:t,low:t,amount}}));for(const k of steps)assert(spread(props[k])>=6,[t,amount,k,props[k]].join());
}
for(const bg of [{},{top:'silver',mid:'grigio',low:''},{top:'ruby',mid:'ruby',low:'ruby',kind:'black'},{top:'nero',mid:'',low:'nero'}]){
  ctx.uiApply(load({bg}));for(const k of steps)assert.equal(props[k],'',k);
}
ctx.uiApply(load({bg:{top:'ruby',mid:'',low:''}}));assert(props['--s1']&&props['--s2']);for(const k of ['--s3','--s4','--s5'])assert.equal(props[k],'',k);
ui=load({glow:'soft',c:{media:'pink'},dash:{order:['note','file','media'],note:false,folder:false},home:{loose:true,quick:true},shortcuts:['note'],limits:{quick:2,recent:4}});
assert.equal(ui.c.media,'pink');// v183: Preferiti è un riquadro al posto di Note; l'ordine scelto per gli altri resta.
assert.equal(ui.dash.order.join(','),'file,media,folder,fav');assert(!('note' in ui.dash)&&ui.dash.fav===true);
assert.equal(load({dash:{fav:false}}).dash.fav,false);
assert.equal(ui.dash.folder,false);assert.equal(ui.home.loose,true);
// v164: Accesso rapido non c'è più, le altre scelte restano.
assert(!('quick' in ui.home)&&!ui.home.order.includes('quick')&&!('shortcuts' in ui));assert.deepEqual({...ui.limits},{recent:4});
// v154: una sola disposizione. La vecchia scelta si scarta, le altre non cambiano.
for(const layout of ['aurora','fasce','classic','schedario','invalid']){
  ui=load({layout,c:{media:'pink'},num:'tiny',dash:{folder:false}});
  assert(!('layout' in ui));assert.equal(ui.c.media,'pink');assert.equal(ui.num,'tiny');assert.equal(ui.dash.folder,false);
}
ctx.uiApply(ui);
// v150: un solo stile dei riquadri. Tutte le vecchie preferenze di bagliore e contorno si scartano.
for(const style of ['free','minimal','original','edge','nebula','wave','fog','none']){
  ui=load({glowStyle:style,num:'jer',glowIntensity:0,edgeWidth:'thin',numScan:false,glow:'vivid',fogShape:'bar',meters:true,glowMotion:'normal',c:{note:'lime'}});ctx.uiApply(ui);
  for(const k of ['glow','glowStyle','glowIntensity','glowMotion','edgeWidth','numScan','fogShape','meters'])assert(!(k in ui),k);
  assert.equal(documentElement.dataset.glowStyle,undefined);
  assert.equal(ui.num,'jer');assert.equal(ui.c.note,'lime');
}
// v154: Movimenti ha tre scelte; il vecchio interruttore acceso resta Ridotti solo se non veniva dal dispositivo.
let sys=false;ctx.matchMedia=()=>({matches:sys});
for(const [saved,device,want,still] of [[true,false,'on',true],[true,true,'auto',true],[false,true,'auto',true],[false,false,'auto',false],['off',true,'off',false],['on',false,'on',true],['x',false,'auto',false]]){
  sys=device;ui=load({rm:saved});ctx.uiApply(ui);assert.equal(ui.rm,want);assert.equal(classes.has('rm'),still);
}
sys=false;
// v127: un solo materiale; la vecchia scelta delle superfici viene ignorata.
assert.equal(load({glass:'solid'}).glass,undefined);
// v163, v164 e v183: Promemoria, In scadenza, Accesso rapido e la sezione Preferiti non ci sono più, il resto dell'ordine salvato rimane.
const kept=list=>list.filter(k=>!['due','soon','quick','favorites'].includes(k)).join();
const oldOrder=['due','cards','loose','resume','soon','quick','favorites','photos','recent'],newOrder='cards,loose,resume,photos,recent';
assert.equal(load({}).home.order.join(),newOrder);
assert.equal(load({home:{order:oldOrder}}).home.order.join(),newOrder);
assert.equal(load({home:{rev:136,order:oldOrder}}).home.order.join(),kept(oldOrder));
const mine=[...oldOrder].reverse();assert.equal(load({home:{order:mine}}).home.order.join(),kept(mine));
const items=[...Array.from({length:5},()=>({kind:'image',size:10})),{kind:'pdf',size:20,fav:1},{kind:'note',size:0},{kind:'image',archived:true,size:40},{kind:'pdf',note:'n',size:12}];
Object.assign(ctx,{UI:load({dash:{order:['file','fav','media']}}),liveItems:()=>items,favItems:()=>items.filter(i=>i.fav),
  isMedia:i=>i.kind==='image',isFile:i=>i.kind==='pdf',fList:()=>[{},{}],
  backupAge:()=>null,BK:false,filter:'all',
  performance:{now:()=>2000},pad2:n=>String(n).padStart(2,'0'),fmtSize:n=>n+' B',
  ico:()=>'<svg></svg>',esc:s=>s,calDays:()=>0,folderOf:()=>null,linked:()=>false});
vm.runInContext(fs.readFileSync('src/home/dashboard.js','utf8'),ctx);
let markup=ctx.dash();
assert(markup.includes('data-tiles="4"'));
assert(markup.includes('d-file d-cat'));assert(!markup.includes('data-act="backup"'));
assert(markup.includes('data-f2="folders"'));assert(markup.includes('07</span>'));
assert(markup.includes('02</span>'));assert(!markup.includes('--ph'));
assert(markup.indexOf('data-f2="file"')<markup.indexOf('data-f2="fav"'));assert(!markup.includes('data-f2="note"'));
assert(!markup.includes('class="meter"'));
// v112: niente più percentuali, anche se una preferenza vecchia le chiede.
ctx.UI.meters=true;
markup=ctx.dash();
assert(!markup.includes('del totale')&&!markup.includes('>foto e video</span>'));
// v124: sotto il numero un dato nuovo, non il titolo ripetuto.
assert(markup.includes('>50 B</span>')&&markup.includes('>20 B</span>')&&markup.split('>20 B</span>').length===3&&markup.includes('>0 elementi</span>'));
assert(!markup.includes('del limite'));
delete ctx.UI.meters;
markup=ctx.dash(true);
assert(markup.includes('d-file d-cat"'));assert(markup.includes('d-folder d-cat"'));
assert(!markup.includes('data-f2=')&&!markup.includes('data-act='));
// v125: nelle cartelle contano anche note e cartelle Smart, ogni elemento una volta sola.
Object.assign(ctx,{fList:()=>[{id:'a'},{id:'s',smart:{}}],folderOf:i=>i.kind==='note',linked:i=>i.kind==='note'||i.kind==='pdf'});
assert(ctx.dash().includes('>2 elementi</span>'));
Object.assign(ctx,{fList:()=>[{},{}],folderOf:()=>null,linked:()=>false});
ctx.UI.dash.file=false;ctx.UI.dash.folder=false;
markup=ctx.dash();assert(markup.includes('data-tiles="2"'));assert(!markup.includes('data-f2="file"'));assert(!markup.includes('data-f2="folders"'));
ctx.UI.dash.media=ctx.UI.dash.fav=ctx.UI.dash.all=false;
assert.equal(ctx.dash(),'');assert(ctx.dash(true).includes('d-folder d-cat"'));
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
        assert page.locator('[data-home-layout]').count() == 0
        # Primo avvio: un invito al posto dei riquadri a zero; con preferenze salvate tornano i riquadri.
        assert page.locator('#list .hero button').count() == 2 and page.locator('#list .dcard').count() == 0
        page.evaluate("localStorage.setItem('archivio.ui','{}')")
        page.reload()
        ready(page)
        page.evaluate("localStorage.setItem('archivio.ui',JSON.stringify({layout:'fasce',glowStyle:'original',c:{media:'pink'}}))")
        page.reload()
        ready(page)
        # v150: chi usava Fasce e Neon ritrova lo Schedario con il solo stile rimasto.
        assert page.locator('[data-home-layout]').count() == 0
        assert page.locator('html').get_attribute('data-glow-style') is None
        click(page, '#bSet')
        click(page, '#bCustom')
        assert page.locator('#custom details').count() == 0
        assert page.locator('#cPrev').is_visible()
        assert page.locator('#cTabs button[aria-pressed="true"]').inner_text() == 'Sfondo'
        open_custom_panel(page, 'colors')
        preview = page.locator('#cPrev .d-media')
        open_custom_panel(page, 'colors')
        assert page.locator('#cPrev [data-act]').count() == 0

        def choose(key, value):
            click(page, f'.seg[data-k="{key}"] [data-v="{value}"]')

        assert page.locator('.seg[data-k="layout"]').count() == 0
        open_custom_panel(page, 'colors')
        # La scheda Sfondo: ogni zona ha la sua tinta e la pagina cambia subito.
        backdrop = "getComputedStyle(document.querySelector('.bg')).backgroundImage"
        page.click('.sw[data-k="bg.move"]')      # acceso all'inizio: fermo, le tinte si confrontano
        before = page.evaluate(backdrop)
        for zone, tint in [('top', 'sky'), ('mid', 'violet'), ('low', '')]:
            page.click(f'.cColorSections [data-zone="{zone}"]')
            page.click(f'.sws [data-v="{tint}"]')
            assert page.locator('.sws button[aria-pressed="true"]').get_attribute('data-v') == tint
        soft = page.evaluate(backdrop)
        choose('bg.amount', 'full')
        assert len({before, soft, page.evaluate(backdrop)}) == 3
        assert page.locator('#cPreviewDock').evaluate('el=>getComputedStyle(el).backgroundImage') == page.evaluate(backdrop)
        # Nero: pagina piena senza effetti, le tinte scelte tornano con Satinato.
        tinted = page.evaluate(backdrop)
        choose('bg.kind', 'black')
        assert page.evaluate("(()=>{const c=getComputedStyle(document.querySelector('.bg'));return [c.backgroundImage,c.backgroundColor]})()") == ['none, none', 'rgb(0, 0, 0)']
        assert page.locator('#cTints').is_hidden()
        choose('bg.kind', 'glass')
        assert page.evaluate(backdrop) == tinted and page.locator('#cTints').is_visible()
        # v167: tolti tutti i colori la pagina è nera piena, e le tinte restano a portata di mano.
        for zone in ['top', 'mid', 'low']:
            page.click(f'.cColorSections [data-zone="{zone}"]')
            page.click('.sws [data-v=""]')
        assert page.evaluate("(()=>{const c=getComputedStyle(document.querySelector('.bg'));return [c.backgroundImage,c.backgroundColor]})()") == ['none, none', 'rgb(0, 0, 0)']
        assert page.locator('#cTints').is_visible()
        for zone, tint in [('top', 'sky'), ('mid', 'violet')]:
            page.click(f'.cColorSections [data-zone="{zone}"]')
            page.click(f'.sws [data-v="{tint}"]')
        assert page.evaluate(backdrop) == tinted
        # v200: una combinazione sceglie le tre tinte insieme e la base sotto le macchie non resta grigia.
        kept = page.evaluate("localStorage['archivio.ui']")
        page.click('.cSets button:has-text("Rossi")')
        assert page.locator('.cSets button[aria-pressed="true"]').inner_text() == 'Rossi'
        assert page.evaluate("(b=>[b.top,b.mid,b.low].join())(JSON.parse(localStorage['archivio.ui']).bg)") == 'ruby,fiamma,coral'
        assert page.evaluate("getComputedStyle(document.querySelector('.bg')).backgroundImage.includes('rgb(31, 32, 36)')") is False
        page.click('.cColorSections [data-zone="mid"]')
        assert page.locator('#cColorName').inner_text() == 'Al centro: Fiamma'
        page.evaluate("u=>{localStorage['archivio.ui']=u;dispatchEvent(new StorageEvent('storage',{key:'archivio.ui'}))}", kept)
        assert page.evaluate(backdrop) == tinted and page.locator('.cSets button[aria-pressed="true"]').count() == 0
        # Sfondo animato: si spegne e si accende da qui, si ferma con Nero e con i movimenti ridotti.
        drift = "['::before','::after'].map(x=>getComputedStyle(document.querySelector('.bg'),x).animationName)"
        assert page.evaluate(drift) == ['none', 'none']
        page.click('.sw[data-k="bg.move"]')
        assert page.evaluate(drift) == ['bgDrift', 'bgDrift']
        place = "getComputedStyle(document.querySelector('.bg'),'::before').transform"
        start = page.evaluate(place)
        page.wait_for_function('s=>' + place + '!==s', arg=start)
        choose('bg.kind', 'black')
        assert page.evaluate(drift) == ['none', 'none']
        choose('bg.kind', 'glass')
        reduce = "on=>{const u=JSON.parse(localStorage['archivio.ui']);u.rm=on;localStorage['archivio.ui']=JSON.stringify(u);dispatchEvent(new StorageEvent('storage',{key:'archivio.ui'}))}"
        page.evaluate(reduce, 'on')
        assert page.evaluate(drift) == ['none', 'none'] and page.locator('#cMoveNote').is_visible()
        page.evaluate(reduce, 'auto')
        assert page.evaluate(drift) == ['bgDrift', 'bgDrift'] and page.locator('#cMoveNote').is_hidden()
        # Sistema segue il dispositivo anche ad app aperta; Completi vince sul dispositivo.
        page.emulate_media(reduced_motion='reduce')
        page.wait_for_function("document.documentElement.classList.contains('rm')")
        assert page.evaluate(drift) == ['none', 'none']
        page.evaluate(reduce, 'off')
        assert page.evaluate(drift) == ['bgDrift', 'bgDrift']
        assert page.locator('body>.bg').evaluate("e=>getComputedStyle(e,'::before').animationDuration") == '13s'
        page.emulate_media(reduced_motion='no-preference')
        page.evaluate(reduce, 'auto')
        # Un solo stile, senza schede: niente scelta, bagliore o contorno animato.
        assert page.locator('.cStyles, [data-style], #glowIntensity, [data-k="edgeWidth"], [data-k="numScan"], [data-k="glowMotion"], .dglow').count() == 0
        glass = page.locator('#list .dash .dcard').first.evaluate('''el=>{const c=getComputedStyle(el);return [c.backgroundColor,c.boxShadow,c.clipPath]}''')
        assert glass == ['rgba(0, 0, 0, 0)', 'none', 'none'], glass
        # I numeri sono fermi e bianchi con ogni font.
        open_custom_panel(page, 'numbers')
        number = preview.locator('.num')
        families = []
        for font in ['dot','jer','sys','round','tiny','outfit']:
            choose('num', font)
            css = number.evaluate("el=>{const c=getComputedStyle(el);return [c.fontFamily,c.animationName,c.backgroundImage,c.webkitTextFillColor]}")
            families.append(css[0])
            assert css[1:] == ['none', 'none', 'rgb(255, 255, 255)'], css
        assert len(set(families)) == 6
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
        assert page.locator('[data-home-layout]').count() == 0
        assert page.locator('#list [data-f2="folders"]').count() == 0
        # Il bagliore si accende solo mentre l'app lavora: invio al bot, backup, testo nelle foto, ricerca.
        air = "s=>{const e=document.querySelector(s+'>.air'),c=getComputedStyle(e);return [c.visibility,getComputedStyle(e,'::before').animationPlayState]}"
        click(page, '#bSet')
        for group in ['#tgGrp', '#bkGrp', '#ocrGrp']:
            assert page.evaluate(air, group)[0] == 'hidden', group
            page.evaluate("s=>{const g=document.querySelector(s);g.closest('.sheet').classList.add('on');g.classList.add('ai-on')}", group)
            assert page.evaluate(air, group) == ['visible', 'running'], group
            page.evaluate("s=>{const g=document.querySelector(s),p=g.closest('.sheet');if(p.id!=='settings')p.classList.remove('on');g.classList.remove('ai-on')}", group)
        click(page, '#setDone')
        page.wait_for_timeout(300)
        click(page, '#bSearch')
        page.fill('#sq', 'nota')
        assert page.evaluate(air, '#search .ss') == ['visible', 'running']
        # Ogni accensione ha colori e posizione nuovi; riaccendendosi mentre sfuma resta com'è.
        look = "s=>{const e=document.querySelector(s+'>.air');return ['--h1','--x1','--y1','--h2','--x2','--y2'].map(k=>e.style.getPropertyValue(k))}"
        first = page.evaluate(look, '#search .ss')
        page.fill('#sq', 'not')
        assert page.evaluate(look, '#search .ss') == first and all(first), first
        page.wait_for_function("(b=>!b.classList.contains('ai-on')&&getComputedStyle(b.querySelector('.air')).opacity==='0')(document.querySelector('#search .ss'))")
        page.fill('#sq', 'nota')
        second = page.evaluate(look, '#search .ss')
        assert abs(int(first[0]) - int(second[0])) >= 59 and first[1:3] != second[1:3], (first, second)
        for group, cls in [('#bkGrp', 'ai-on'), ('#tgGrp', 'ai-on'), ('#ocrGrp', 'ai-on'), ('#toast', 'prog')]:
            looks = page.evaluate("([s,c,look])=>{look=eval(look);const b=document.querySelector(s);b.querySelector(':scope>.air').style.transition='none';return [0,1,2].map(()=>{airOn(b,false,c);airOn(b,true,c);const l=look(s);airOn(b,false,c);return l})}", [group, cls, look])
            assert all(abs(int(a[0]) - int(b[0])) >= 59 for a, b in zip(looks, looks[1:])), (group, looks)
        page.keyboard.press('Escape')
        page.wait_for_selector('#search', state='hidden')
        for width in [320, 390, 768]:
            page.set_viewport_size(dict(width=width, height=844))
            assert page.locator('#list .dash').evaluate('el=>el.scrollWidth<=el.clientWidth+1')
        click(page, '#bSet')
        click(page, '#bCustom')
        assert page.evaluate("JSON.parse(localStorage.getItem('archivio.ui')).bg") == dict(top='sky', mid='violet', low='', amount='full', kind='glass', move=True)
        click(page, '#cReset')
        click(page, '#dlgOk')
        page.wait_for_function("document.documentElement.dataset.bg==='glass'&&JSON.parse(localStorage.getItem('archivio.ui')).bg.top==='nero'")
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
    # «:has()» sulla pagina intera ricalcola tutti gli stili a ogni elemento inserito: rallenta ogni movimento.
    assert not re.findall(r'(?:body|html)[^\s{},>+~]*:has\(', css)
    print('check_keyframes OK')


if __name__ == '__main__':
    check_keyframes()
    check_logic()
    if '--logic-only' not in sys.argv:
        check_browser()
