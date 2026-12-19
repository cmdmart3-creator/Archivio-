"""Verifica riordino, spazio disponibile e voci opzionali nelle Impostazioni."""
import os
import sys
from pathlib import Path
from html.parser import HTMLParser


def check_markup():
    class Settings(HTMLParser):
        def __init__(self):
            super().__init__()
            self.ids = {}
            self.heading = None
        def handle_starttag(self, tag, attrs):
            a = dict(attrs)
            if tag == "h3":
                self.heading = a.get("id")
            if "id" in a:
                assert a["id"] not in self.ids
                self.ids[a["id"]] = (tag, self.heading, a)
    root = Path(__file__).resolve().parents[1]
    parser = Settings()
    parser.feed((root / "src/settings/settings.html").read_text())
    ids = parser.ids
    groups = {
        "setAppearance": ["bCustom", "bFeatures"],
        "setBackup": ["bExport", "bkFileDownload", "bkStatus", "bImport", "vLast", "bTg", "tgP"],
        "setArchive": ["vSpace", "vCount", "openHealth", "openVault", "bTrash", "vTrash"],
        "setTools": ["ocrT", "vOcr", "openRecognition", "shareGuide"],
    }
    for heading, names in groups.items():
        for name in names:
            assert ids[name][1] == heading, (name, heading)
    for button in ["openHealth", "openVault", "openRecognition", "shareGuide"]:
        assert "hidden" in ids[button][2]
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
    assert page.locator('#settings .cgt').all_text_contents() == [
        'Aspetto e funzionalità', 'Backup e ripristino',
        'Gestione archivio', 'Ricerca e condivisione']
    assert page.locator('#setOptionalTools').is_hidden()
    assert page.locator('#vCount').inner_text() == '0'
    assert page.locator('#vLast').inner_text() == 'Mai'
    assert page.locator('#bExport').inner_text() == 'Crea backup'
    assert page.locator('#ocrT').is_visible()

    page.click('#bCustom')
    page.wait_for_selector('#custom.on')
    click(page, '#cBack')
    page.wait_for_selector('#custom:not(.on)')
    page.click('#bFeatures')
    for key in ['inbox', 'sharing', 'recognition', 'storage', 'vault']:
        page.locator('#feature-' + key).check()
    click(page, '#featureDone')
    for selector in ['#openHealth', '#openVault', '#openRecognition', '#shareGuide']:
        assert page.locator(selector).is_visible()

    for width, height in [(320, 650), (390, 844), (430, 932), (650, 320)]:
        page.set_viewport_size(dict(width=width, height=height))
        for zoom in [1, 1.2]:
            page.evaluate("z=>document.documentElement.style.setProperty('--tz',z)", zoom)
            page.wait_for_timeout(450)
            assert page.evaluate("""()=>{
                const body=document.querySelector('#settings .setBody');
                const bounds=body.getBoundingClientRect();
                const visible=[...body.querySelectorAll('.grp,.row,.setStats,.setInfo')].filter(el=>el.getClientRects().length);
                return body.scrollWidth<=body.clientWidth+1&&visible.every(el=>{
                    const r=el.getBoundingClientRect();
                    return r.left>=bounds.left-1&&r.right<=bounds.right+1&&el.scrollWidth<=el.clientWidth+1;
                })
            }"""), (width, height, zoom)
            page.evaluate("document.querySelector('#settings .setBody').scrollTop=1e6")
            assert page.locator('#vVer').evaluate("""el=>el.getBoundingClientRect().bottom<=
                document.querySelector('#settings .setBody').getBoundingClientRect().bottom+1""")
    page.set_viewport_size(dict(width=390, height=844))
    page.evaluate("document.documentElement.style.setProperty('--tz',1);document.querySelector('#settings .setBody').scrollTop=0")
    page.wait_for_timeout(450)
    if os.getenv('SETTINGS_SCREENSHOT'):
        page.screenshot(path=os.environ['SETTINGS_SCREENSHOT'])
    page.click('#bTg')
    assert page.locator('#tgP').is_visible()
    page.click('#bTg')
    assert page.locator('#tgP').is_hidden()
    assert not errors, errors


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
        browser.close()
        print('check_settings OK')
