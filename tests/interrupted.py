"""Copie e ripristini che si interrompono: cartelle, file eliminati e avvisi restano giusti."""
import io
import json
import os
import re
import sys
import zipfile

from overlaps import route, run, start
from regression import URL, ready, sync_playwright

LINK = """(async()=>{const s=new Uint8Array(16).fill(7);LS.set('archivio.tgKey',b64e(await deriveRaw('password1',s)));
  LS.set('archivio.tgSent','{}');LS.set('archivio.tgV','3');LS.set('archivio.tgXhr','0');
  LS.set('archivio.tg',JSON.stringify({token:'1:a',chat:1,bot:'b',salt:b64e(s)}))})()"""


def packed(index, files=(), name='copia.zip'):
    data = io.BytesIO()
    with zipfile.ZipFile(data, 'w') as z:
        z.writestr('_archivio/archivio.json', json.dumps(index))
        for path, body in dict(files).items():
            z.writestr(path, body)
    return dict(name=name, mimeType='application/zip', buffer=data.getvalue())


def restore(page, files, password=None):
    page.evaluate("()=>document.querySelector('#tm').textContent=''")
    page.set_input_files('#zin', files)
    if password:
        page.wait_for_selector('#pdlg.in')
        page.fill('#pIn', password)
        page.click('#pOk')
    page.wait_for_function("run('!IMPORTING')&&/import|mancant/i.test(document.querySelector('#tm').textContent)&&!document.querySelector('#toast').classList.contains('prog')")
    return page.inner_text('#tm')


def check_folders_when_full(page, net):
    # Lo spazio basta per il primo file: le cartelle, che pesano poco, restano comunque.
    records = [dict(id=f'f{n}', kind='text', name=f'{n}.txt', size=1, addedAt=1, modAt=1, zipPath=f'File/{n}.txt',
                    folderId='casa') for n in range(3)]
    folders = [dict(id='casa', name='Casa', c='sky', at=1, modAt=1, memo='nota'),
               dict(id='smart', name='Regola', c='sky', at=1, modAt=1, smart=dict(query='x'))]
    page.evaluate("""()=>{const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(v,k){
      const r=k===undefined?put.call(this,v):put.call(this,v,k),t=this.transaction;
      if(v instanceof Blob&&k!=='f0')r.addEventListener('success',()=>{t.failure=new DOMException('q','QuotaExceededError');t.abort()});
      return r}}""")
    message = restore(page, packed(dict(v=2, at=5, items=records, all=['f0', 'f1', 'f2'], folders=folders),
                                   {f'File/{n}.txt': 'x' for n in range(3)}))
    assert 'interrotta' in message, message
    page.goto(URL)
    ready(page)
    assert run(page, "[...FOLDERS.keys()].sort()") == ['casa', 'smart']
    assert run(page, "folderOf(items.get('f0'))?.id||folderOf(items.get('f0'))") == 'casa'
    assert run(page, "FOLDERS.get('casa').memo") == 'nota'


def check_dropped_video(page, net):
    # Il primo pezzo di un video poi eliminato non è un file mancante; uno ancora in elenco sì.
    note = dict(id='n', kind='note', body='x', addedAt=1, modAt=1)
    first = packed(dict(v=3, delta=True, at=5, part=1, final=False, items=[], deleted=[], folders=[]),
                   {'_archivio/pezzi/video/0': 'abc'}, '1.zip')
    last = dict(v=3, delta=True, at=9, part=1, final=True, items=[note], deleted=[], folders=[])
    assert 'mancant' not in restore(page, [first, packed({**last, 'all': ['n']}, name='2.zip')])
    assert '1 file mancante' in restore(page, [first, packed({**last, 'all': ['n', 'video']}, name='3.zip')])


def check_lost_answer(page, net):
    # Telegram riceve un file ma la risposta non arriva; eliminato, non deve tornare dal ripristino.
    run(page, LINK)
    run(page, "addFiles([new File(['tieni'],'tieni.txt')])")
    run(page, 'tgRun(true)')
    assert len(net.sent) == 1
    run(page, "addFiles([new File(['via'],'via.txt'),new File(['resta'],'resta.txt')])")
    net.lose = True
    start(page, 'tgRun(true)')
    page.wait_for_function("run('!!TGRUN')")
    while len(net.sent) < 2:
        page.wait_for_timeout(50)
    page.goto(URL)   # iOS chiude l'app prima della risposta
    ready(page)
    net.lose = False
    run(page, "removeItems([[...items.values()].find(i=>i.name==='via.txt').id])")
    run(page, 'tgRun(true)')
    files = net.sent
    page.evaluate("async()=>{localStorage.clear();const d=indexedDB.deleteDatabase('archivio');await new Promise(r=>d.onsuccess=d.onerror=r)}")
    page.goto(URL)
    ready(page)
    # Senza la copia rimasta a metà il file non confermato arriva lo stesso, intero, con l'invio dopo.
    restore(page, [files[0], *files[2:]], 'password1')
    assert run(page, "(async()=>(await get('blobs',[...items.values()].find(i=>i.name==='resta.txt').id)).text())()") == 'resta'
    restore(page, files, 'password1')
    assert run(page, 'liveItems().map(i=>i.name).sort()') == ['resta.txt', 'tieni.txt']


def check_wrong_password(page, net):
    # Password sbagliata: la finestra resta aperta, il campo trema e si può riprovare subito.
    note = dict(id='n', kind='note', body='x', addedAt=1, modAt=1)
    page.evaluate('b=>{window.plain=new Uint8Array(b)}', list(packed(dict(v=2, at=5, items=[note], all=['n'], folders=[]))['buffer']))
    locked = run(page, """(async()=>{const s=new Uint8Array(16).fill(7),key=await aesKey(await deriveRaw('giusta',s));
      return [...new Uint8Array(await (await encBuf(plain.buffer,key,s)).arrayBuffer())]})()""")
    copy = dict(name='copia.arc', mimeType='application/octet-stream', buffer=bytes(locked))
    page.evaluate("""()=>{window.shakes=0;window.closed=0;const go=Element.prototype.animate;
      Element.prototype.animate=function(k,o){if(this.id==='pIn')shakes++;return go.call(this,k,o)};
      new MutationObserver(()=>{if(!document.querySelector('#pdlg').classList.contains('in'))closed++}).observe(document.querySelector('#pdlg'),{attributes:true})}""")
    look = """()=>{const i=document.querySelector('#pIn');return [document.querySelector('#pM').textContent,i.getAttribute('aria-invalid'),i.value,shakes,closed,document.activeElement===i]}"""

    def ask():
        page.set_input_files('#zin', [copy])
        page.wait_for_selector('#pdlg.in')
        page.wait_for_timeout(100)
        page.evaluate('()=>{shakes=closed=0}')

    def wrong(n, enter=False):
        page.fill('#pIn', 'errata')
        page.press('#pIn', 'Enter') if enter else page.click('#pOk')
        page.wait_for_function('n=>shakes===n', arg=n)
        assert page.evaluate(look) == ['Password sbagliata: riprova.', 'true', '', n, 0, True], page.evaluate(look)

    def ended():
        page.evaluate("""async()=>{while(await run('IMPORTING')||!document.querySelector('#pdlg').hidden)await new Promise(r=>setTimeout(r,30))}""")

    ask()
    assert page.evaluate(look)[:2] == ['I backup sono cifrati: scrivi la password.', 'false']
    wrong(1)
    wrong(2, True)
    # Riscrivendo il segno rosso sparisce; quella giusta apre la copia.
    page.fill('#pIn', 'giusta')
    assert page.evaluate(look)[1] == 'false'
    page.click('#pOk')
    ended()
    assert run(page, 'liveItems().map(i=>i.id)') == ['n']
    # Al terzo errore la finestra si chiude e il file viene saltato.
    ask()
    wrong(1)
    wrong(2)
    page.fill('#pIn', 'errata')
    page.click('#pOk')
    ended()
    assert page.evaluate('shakes') == 2
    # Annulla durante la verifica chiude subito e interrompe; con i movimenti ridotti niente tremito.
    page.evaluate("document.documentElement.classList.add('rm')")
    ask()
    page.fill('#pIn', 'errata')
    page.click('#pOk')
    page.wait_for_function("document.querySelector('#pIn').getAttribute('aria-invalid')==='true'")
    assert page.evaluate('shakes') == 0
    page.fill('#pIn', 'giusta')
    page.evaluate("()=>{document.querySelector('#pOk').click();document.querySelector('#pNo').click()}")
    ended()
    assert page.inner_text('#tm') == 'Importazione annullata', page.inner_text('#tm')


class Telegram:
    """Riceve le copie; con lose la copia arriva ma la risposta si perde."""
    def __init__(self):
        self.sent, self.lose = [], False

    def __call__(self, r):
        if 'api.telegram.org' not in r.request.url:
            return route(r)
        if 'sendDocument' in r.request.url:
            body = r.request.post_data_buffer
            head = body.index(b'ARCV1')
            self.sent.append(dict(name=f'{len(self.sent)}-' + re.search(rb'filename="([^"]+)"', body)[1].decode(),
                                  mimeType='application/octet-stream', buffer=body[head:body.rindex(b'\r\n--', head)]))
            if self.lose:
                return r.abort()
        r.fulfill(json={'ok': True}, headers={'Access-Control-Allow-Origin': '*'})


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        failed = []
        for check in (check_folders_when_full, check_dropped_video, check_lost_answer, check_wrong_password):
            context = browser.new_context(locale='it-IT', viewport={'width': 390, 'height': 800})
            net = Telegram()
            context.route('**/*', net)
            page = context.new_page()
            page.set_default_timeout(8000)
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            try:
                page.goto(URL)
                ready(page)
                check(page, net)
                assert not errors, errors
                print(check.__name__, 'OK')
            except Exception as e:
                failed.append(check.__name__)
                print(check.__name__, 'ERRORE', repr(e)[:400], 'riga', e.__traceback__.tb_next and e.__traceback__.tb_next.tb_lineno)
            context.close()
        browser.close()
    sys.exit(f'Falliti: {failed}' if failed else 0)
