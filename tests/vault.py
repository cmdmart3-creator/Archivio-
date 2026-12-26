"""Verifiche locali della cassaforte. Usa gli stessi percorsi di regression.py."""
import os

from playwright.sync_api import sync_playwright
from regression import URL, ready, serve, items, click


def open_vault(p):
    p.set_default_timeout(15000)
    p.goto(URL)
    ready(p)
    click(p, '#bSet')
    click(p, '#openVault')
    p.wait_for_selector('#vaultPass')


def unlock(p, password, create=False):
    p.fill('#vaultPass', password)
    if create:
        p.fill('#vaultConfirm', password)
    p.click('#vaultUnlock')


def run(browser):
    context = browser.new_context(locale='it-IT', viewport={'width': 375, 'height': 720})
    context.route('**/*', serve)
    errors = []
    context.on('page', lambda p: p.on('pageerror', lambda e: errors.append(str(e))))
    p = context.new_page()
    password = 'frase sintetica prova'
    # Una riga sola, senza interruttore; Backup nomina la Cassaforte solo dopo che è stata creata.
    def warned():
        click(p, '#wBackup')
        p.wait_for_timeout(300)
        shown = p.locator('#bkVault').is_visible()
        click(p, '#pBackup .subBack')
        return shown

    open_vault(p)
    p.click('#vaultClose')
    assert p.locator('#feature-vault').count() == 0 and not warned()
    click(p, '#openVault')
    p.wait_for_selector('#vaultPass')
    unlock(p, password, True)
    p.click('#vaultNote')
    p.fill('#vaultText', 'Promemoria privato\nSegreto di prova')
    p.click('#vaultSave')
    p.wait_for_selector('.vname')
    p.set_input_files('#vaultFiles', dict(name='riservato.txt', mimeType='text/plain', buffer=b'contenuto privato'))
    p.wait_for_selector('.vline:nth-child(2)')
    assert items(p) == []
    with p.expect_download() as result:
        p.click('#vaultExport')
    backup = result.value.path().read_bytes()
    assert backup.startswith(b'AV01')
    for value in (b'privato', b'riservato', b'Segreto', password.encode()):
        assert value not in backup
    p.click('#vaultClose')
    assert not p.locator('#vaultBody').inner_html()
    assert warned()
    # Chi l'aveva spenta con il vecchio interruttore la ritrova, con dentro tutto.
    p.evaluate("localStorage.setItem('archivio.features','{\"vault\":false}')")
    p.reload()
    ready(p)
    click(p, '#bSet')
    assert p.locator('#openVault').is_visible() and warned()
    click(p, '#openVault')
    p.wait_for_selector('#vaultPass')
    assert p.locator('#vaultConfirm').count() == 0
    unlock(p, 'password sbagliata')
    p.wait_for_selector('#vaultStatus:has-text("Password errata")')
    unlock(p, password)
    p.click('.vline:first-child .vname')
    assert 'Segreto di prova' in p.inner_text('#vaultContent')
    p.evaluate("window.dispatchEvent(new Event('pagehide'))")
    assert not p.locator('#vaultDlg').is_visible()
    assert not p.locator('#vaultBody').inner_html()
    p.reload()
    ready(p)
    click(p, '#bSet')
    click(p, '#openVault')
    unlock(p, password)
    p.wait_for_selector('.vname')
    p.once('dialog', lambda d: d.accept())
    p.click('.vline:first-child .vdel')
    p.wait_for_selector('.vline:nth-child(2)', state='detached')
    assert p.locator('.vline').count() == 1

    # Una nota non salvata sopravvive al blocco, cifrata, e torna allo sblocco.
    stored = """()=>new Promise(res=>{const q=indexedDB.open('archivio-cassaforte');q.onsuccess=()=>{
      const g=q.result.transaction('sealed').objectStore('sealed').get('draft');
      g.onsuccess=()=>{q.result.close();res(g.result?[...new Uint8Array(g.result.data)]:null)}}})"""

    def reopen():
        click(p, '#openVault')
        unlock(p, password)

    p.click('#vaultNote')
    # Blocco immediato, prima della scrittura ritardata.
    p.fill('#vaultText', 'Bozza segretissima')
    p.evaluate("window.dispatchEvent(new Event('pagehide'))")
    assert not p.locator('#vaultBody').inner_html()
    reopen()
    p.wait_for_selector('#vaultStatus:has-text("recuperata")')
    assert p.input_value('#vaultText') == 'Bozza segretissima'
    assert b'segretissima' not in bytes(p.evaluate(stored))
    # App terminata senza eventi: vale l'ultima scrittura durante la digitazione.
    p.fill('#vaultText', 'Bozza segretissima, seconda parte')
    p.wait_for_timeout(700)
    p.reload()
    ready(p)
    click(p, '#bSet')
    reopen()
    p.wait_for_selector('#vaultText')
    assert p.input_value('#vaultText') == 'Bozza segretissima, seconda parte'
    p.click('#vaultSave')
    p.wait_for_selector('.vline:nth-child(2)')
    assert p.evaluate(stored) is None
    p.click('#vaultNote')
    p.fill('#vaultText', 'da scartare')
    p.wait_for_timeout(500)
    p.click('#vaultBack')
    p.wait_for_selector('#vaultList')
    p.click('#vaultClose')
    reopen()
    p.wait_for_selector('.vline:nth-child(2)')
    assert p.locator('#vaultText').count() == 0 and p.evaluate(stored) is None
    assert not errors, errors
    context.close()

    fresh = browser.new_context(locale='it-IT')
    fresh.route('**/*', serve)
    other = fresh.new_page()
    other.on('pageerror', lambda e: errors.append(str(e)))
    open_vault(other)
    for damaged in (True, False):
        payload = backup[:-1] + bytes([backup[-1] ^ 1]) if damaged else backup
        other.set_input_files('#vaultRestore', dict(name='copia.avlt',
                              mimeType='application/octet-stream', buffer=payload))
        unlock(other, password)
        if damaged:
            other.wait_for_selector('#vaultStatus:has-text("danneggiata")')
            other.click('#vaultBack')
    other.click('.vline:nth-child(2) .vname')
    with other.expect_download() as result:
        other.click('#vaultDownload')
    assert result.value.path().read_bytes() == b'contenuto privato'
    assert items(other) == []
    fresh.close()
    assert not errors, errors


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        run(browser)
        print('check_vault OK')
        browser.close()
