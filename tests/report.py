"""Segnala un problema: chiavi, invio cifrato, errori di rete, ripresa e lettura. Nessuna richiesta esterna."""
import json
import os
from pathlib import Path

from playwright.sync_api import expect
from regression import HTML, URL, ready, serve, click, sync_playwright

TOOLS = HTML.parent / 'segnalazioni'
WORKER = 'https://segnalazioni.test/'
PASS = 'password di prova'
SECRET = 'Il video "vacanze" si blocca 🐞'


def run(browser):
    context = browser.new_context(viewport=dict(width=375, height=812), is_mobile=True, has_touch=True)
    context.grant_permissions(['clipboard-read', 'clipboard-write'], origin='http://localhost')
    state = dict(status=200, key='', posts=[])

    def handle(route):
        url = route.request.url
        if url == URL:
            html = HTML.read_text(encoding='utf-8')
            assert html.count("const REPORT={url:") == 1
            if state['key']:
                start = html.index('const REPORT={')
                end = html.index('\n', start)
                html = html[:start] + f"const REPORT={{url:'{WORKER}',key:'{state['key']}'}};" + html[end:]
            return route.fulfill(body=html, content_type='text/html')
        if url.startswith(URL + 'segnalazioni/'):
            path = TOOLS / (url.removeprefix(URL + 'segnalazioni/') or 'index.html')
            return route.fulfill(path=path, content_type='text/html' if path.suffix == '.html' else 'application/javascript')
        if url == URL + 'icon-192.png':
            return route.fulfill(path=HTML.parent / 'icon-192.png')
        if url == WORKER:
            if state['status'] == 0:
                return route.abort()
            if route.request.method == 'POST':
                state['posts'].append(route.request.post_data)
            return route.fulfill(status=state['status'], body='', headers={
                'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type'})
        if url.startswith('https://api.telegram.org/bot') and url.endswith('/getUpdates'):
            return route.fulfill(json=dict(ok=True, result=[dict(message=dict(chat=dict(id=4242, type='private', first_name='<b>Prova</b>')))]),
                                 headers={'Access-Control-Allow-Origin': '*'})
        serve(route)

    context.route('**/*', handle)
    errors = []
    tools = context.new_page()
    tools.on('pageerror', lambda e: errors.append(str(e)))
    tools.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    tools.goto(URL + 'segnalazioni/')
    tools.fill('#new1', 'corta')
    tools.click('#make')
    expect(tools.locator('#makeMsg')).to_contain_text('12 caratteri')
    tools.fill('#new1', PASS)
    tools.fill('#new2', PASS)
    tools.click('#make')
    tools.wait_for_selector('#keys:not([hidden])')
    state['key'], locked = tools.inner_text('#keyPublic'), tools.inner_text('#keyLocked')
    assert len(state['key']) == 87 and locked.startswith('ARK1.')
    tools.click('text=2. Trova il numero della chat')
    tools.fill('#token', '123456789:' + 'A' * 35)
    tools.click('#find')
    expect(tools.locator('#chats')).to_contain_text('4242')
    assert tools.locator('#chats b').count() == 0
    tools.click('text=3. Codice del Worker')
    expect(tools.locator('#workerCode')).to_contain_text('export default')

    # Senza configurazione la voce non esiste; con la chiave compare.
    page = context.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    key, state['key'] = state['key'], ''
    page.goto(URL)
    ready(page)
    configured = "const REPORT={url:''" not in HTML.read_text(encoding='utf-8')
    click(page, '#bSet')
    assert page.locator('#bReport').is_visible() == configured
    state['key'] = key
    page.reload()
    ready(page)

    # Il registro degli errori non raccoglie testo dell'utente.
    page.evaluate("""()=>{
      logErr('prova',new SyntaxError('Unexpected token, "segreto della nota"'));
      logErr('prova',new TypeError('x is not a function in "foto privata.jpg" blob:http://localhost/123'));
      logErr('prova',Error('documento.pdf illeggibile'));logErr('prova',new DOMException('x','AbortError'));
      for(let i=0;i<3;i++)logErr('ripetuto',null);
    }""")
    log = page.evaluate("localStorage.getItem('archivio.errori')")
    assert not any(x in log for x in ['segreto', 'privata', 'documento', 'blob:', 'AbortError']), log
    assert 'x is not a function' in log and log.count('ripetuto') == 1, log

    click(page, '#bSet')
    click(page, '#bReport')
    page.wait_for_selector('#pReport.on')
    page.wait_for_function("repData.textContent.includes('Spazio usato')")
    assert page.locator('#repSend').is_disabled()
    page.fill('#repText', SECRET)
    page.fill('#repContact', 'io@example.test')
    shown = page.inner_text('#repData')
    assert page.evaluate("document.querySelector('#pReport .sh-b').scrollWidth<=document.querySelector('#pReport .sh-b').clientWidth")
    page.wait_for_timeout(500)
    if os.getenv('SHOTS'):
        page.screenshot(path=os.path.join(os.environ['SHOTS'], 'segnala.png'))

    # Rete assente e limite raggiunto: il testo resta, anche dopo la riapertura, e non parte da solo.
    for status, text in [(0, 'non confermato'), (429, 'Troppe'), (502, 'non è disponibile')]:
        state['status'] = status
        page.click('#repSend')
        page.wait_for_function('t=>repMsg.textContent.includes(t)', arg=text)
        assert page.input_value('#repText') == SECRET
    state['posts'].clear()
    state['status'] = 200
    page.reload()
    ready(page)
    page.wait_for_function("document.querySelector('#tm').textContent.includes('da inviare')", timeout=9000)
    assert not state['posts']
    page.click('#tu')
    page.wait_for_selector('#pReport.on')
    assert page.input_value('#repText') == SECRET
    page.wait_for_function("repData.textContent.includes('Spazio usato')")
    page.wait_for_timeout(500)
    page.click('#repSend')
    page.wait_for_selector('#pReport:not(.on)', state='attached')
    assert page.evaluate("localStorage.getItem('archivio.segnalazione')") == ''
    assert len(state['posts']) == 1
    body = json.loads(state['posts'][0])
    assert set(body) == {'v', 'r'} and 'vacanze' not in state['posts'][0] and 'example' not in state['posts'][0]

    # Il blocco si legge solo con la chiave giusta; la prima lettura riuscita la conserva, protetta.
    tools.reload()
    tools.fill('#block', '🐞 Nuova segnalazione, Archivio v171\n' + body['r'])
    tools.fill('#locked', locked)
    tools.fill('#pass', 'sbagliata')
    tools.click('#open')
    expect(tools.locator('#openMsg')).to_contain_text('Password sbagliata')
    assert tools.evaluate("localStorage.getItem('archivio.segnalazioni.chiave')") is None
    tools.fill('#pass', PASS)
    tools.click('#open')
    tools.wait_for_selector('#out:not([hidden])')
    assert tools.inner_text('#outText') == SECRET and tools.inner_text('#outContact') == 'io@example.test'
    assert 'Archivio v' in tools.inner_text('#outData') and 'Spazio usato' in shown
    if os.getenv('SHOTS'):
        tools.screenshot(path=os.path.join(os.environ['SHOTS'], 'leggi.png'))
    changed = body['r'][:-3] + ('AAA' if body['r'][-3:] != 'AAA' else 'BBB')
    tools.fill('#block', changed)
    tools.fill('#pass', PASS)
    tools.click('#open')
    expect(tools.locator('#openMsg')).to_contain_text('Non si apre')
    assert tools.locator('#out').is_hidden() and tools.locator('#locked').is_hidden()

    # La segnalazione più lunga rispetta il limite del Worker; se non ci sta l'app lo dice e non invia.
    state['posts'].clear()
    click(page, '#bReport')
    page.evaluate("()=>{for(let i=0;i<8;i++)logErr('p'+'ù'.repeat(200)+i,null)}")
    page.fill('#repText', 'è' * 1200)
    click(page, '#pReport .subBack')
    click(page, '#bReport')
    page.wait_for_function("repData.textContent.includes('Spazio usato')")
    page.wait_for_timeout(500)
    page.fill('#repContact', 'a' * 100)
    with page.expect_request(lambda r: r.url == WORKER and r.method == 'POST'):
        page.click('#repSend')
    page.wait_for_function("localStorage.getItem('archivio.segnalazione')===''")
    size = len(json.loads(state['posts'][0])['r'])
    assert 3300 < size <= 3955, size
    page.wait_for_selector('#pReport:not(.on)', state='attached')
    click(page, '#bReport')
    page.fill('#repText', '漢' * 1200)
    page.wait_for_timeout(500)
    page.click('#repSend')
    page.wait_for_function("repMsg.textContent.includes('troppo lunga')")
    assert len(state['posts']) == 1
    assert not errors, errors
    context.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        run(browser)
        browser.close()
    print('check_report OK')
