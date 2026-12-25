"""Elenchi con migliaia di elementi: si aprono senza preparare ogni anteprima e senza salti nello scorrimento."""
import os

from overlaps import route, run
from regression import URL, ready, sync_playwright

SEED = """(async()=>{const c=document.createElement('canvas');c.width=c.height=40;c.getContext('2d').fillRect(0,0,40,40);
  const b=await new Promise(r=>c.toBlob(r)),now=Date.now();
  await tx(['items','blobs','thumbs'],'readwrite',t=>{for(let n=0;n<1500;n++){const id='p'+n,pic=n%3>0,at=now-n*4*36e5;
    t.objectStore('items').put({id,kind:pic?'image':'doc',name:pic?n+'.jpg':'Documento '+n+'.zip',size:b.size,addedAt:at,modAt:at,docIndex:9,ocr:'',exv:9,...(n%30?{}:{memo:'Nota '+n})});
    t.objectStore('blobs').put(b,id);if(pic)t.objectStore('thumbs').put(b,id)}})})()"""
# Altezza stimata dei blocchi saltati e altezza vera, dopo averli disegnati.
HEIGHTS = """()=>{const l=[...document.querySelectorAll('#list>section>:is(.media,.group)')],h=()=>l.map(e=>e.getBoundingClientRect().height);
  const a=h();l.forEach(e=>e.style.contentVisibility='visible');const b=h();l.forEach(e=>e.style.contentVisibility='');
  return [l.length,Math.max(...a.map((x,n)=>Math.abs(x-b[n])))]}"""


def check_urls(page):
    # L'apertura crea subito solo le prime anteprime; le altre arrivano da sole, nessuna resta vuota.
    made = page.evaluate("()=>{made=0;run(\"goView('every')\");return made}")
    assert 50 < made <= 100, made
    page.wait_for_function("!document.querySelector('#list img[data-th]')")
    assert page.evaluate("()=>[...document.querySelectorAll('#list .tile')].every(t=>t.querySelector('img')?.src.startsWith('blob:'))")
    assert page.locator('#list .tile').count() == 1000


def check_heights(page):
    for width, cols in ((390, 3), (390, 5), (700, 3)):
        page.set_viewport_size(dict(width=width, height=844))
        run(page, f"(UI.cols={cols},uiApply(UI),goView('all'),goView('every'),0)")
        page.wait_for_timeout(200)
        count, wrong = page.evaluate(HEIGHTS)
        assert count > 8 and wrong < 1, (width, cols, count, wrong)
    page.set_viewport_size(dict(width=390, height=844))


def check_selection_far(page):
    # Molto in basso la selezione mostra i cerchietti sugli elementi in vista.
    page.evaluate("()=>scrollTo(0,document.documentElement.scrollHeight*.6)")
    page.wait_for_timeout(200)
    near = run(page, "selNear().map(([e])=>selKey(e))")
    seen = page.evaluate("""()=>[...document.querySelectorAll('#list :is(.tile,.swr .row)')].filter(e=>{
      const r=(e.closest('.swr')||e).getBoundingClientRect();return r.bottom>0&&r.top<innerHeight}).length""")
    assert near and len(near) == seen, (len(near), seen)


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        page = browser.new_page(locale='it-IT', viewport={'width': 390, 'height': 844})
        page.route('**/*', route)
        page.goto(URL)
        ready(page)
        run(page, SEED)
        # Dopo la ricarica le anteprime non hanno ancora un indirizzo: si conta quante ne nascono.
        page.add_init_script("window.made=0;const f=URL.createObjectURL;URL.createObjectURL=b=>{made++;return f.call(URL,b)}")
        page.goto(URL)
        page.wait_for_function("window.run&&run('BOOTED')")
        for check in (check_urls, check_heights, check_selection_far):
            check(page)
            print(check.__name__, 'OK')
        browser.close()
