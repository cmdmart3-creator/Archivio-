"""Verifica i sorgenti e la pagina pubblicata senza aprire un browser."""
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = Counter()
        self.scripts = []

    def handle_starttag(self, tag, attrs):
        element_id = dict(attrs).get('id')
        if element_id:
            self.ids[element_id] += 1

    def handle_data(self, data):
        if self.lasttag == 'script' and data.strip():
            self.scripts.append(data)


def check_structure():
    subprocess.run([sys.executable, 'tools/build.py', '--check'], cwd=ROOT, check=True)
    page = Page()
    page.feed((ROOT / 'index.html').read_text(encoding='utf-8'))
    page.close()
    duplicates = [k for k, count in page.ids.items() if count > 1]
    assert not duplicates, duplicates
    assert page.scripts
    for script in page.scripts:
        subprocess.run(['node', '--check'], input=script, text=True, check=True)
    for path in [ROOT / 'sw.js', *sorted((ROOT / 'src').rglob('*.js'))]:
        subprocess.run(['node', '--check', str(path)], check=True)
    worker = (ROOT / 'sw.js').read_text(encoding='utf-8')
    paths = []
    for name in ('CORE', 'FIXED', 'ON_DEMAND'):
        group = re.search(r'const ' + name + r'\s*=\s*\[([^\]]+)\]', worker)
        assert group, name
        paths += re.findall(r"""['"]([^'"]+)['"]""", group[1])
    assert './index.html' in paths
    for path in paths:
        assert (ROOT / path).exists(), path


if __name__ == '__main__':
    check_structure()
    print('check_structure OK')
