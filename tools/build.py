"""Assembla la pagina per GitHub Pages senza dipendenze esterne."""
import argparse
import json
from pathlib import Path
import re
import sys

import i18n

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'src'
INCLUDE = re.compile(r'^<!-- include ([a-z0-9_./-]+) -->\n', re.MULTILINE)


def assemble():
    template = SRC / 'index.template.html'
    sources = {p.relative_to(SRC).as_posix(): p for p in SRC.rglob('*')
               if p.suffix in {'.js', '.html', '.css'} and p != template}

    words = i18n.load(SRC / 'i18n' / 'en.json')
    pages = {t: words[0][t] for p in sorted(sources) if p.endswith('.html')
             for t in i18n.page_texts(sources[p].read_text(encoding='utf-8')) if t in words[0]}

    def include(match):
        name = match[1]
        if name not in sources:
            raise ValueError(f'Sorgente mancante o ripetuto: {name}')
        text = sources.pop(name).read_text(encoding='utf-8').removesuffix('\n') + '\n'
        if name == 'i18n/page.js':
            return text.replace('/* testi */', json.dumps(pages, ensure_ascii=False, separators=(',', ':'))[1:-1])
        return i18n.script(text, name.removesuffix('.js'), words) if name.endswith('.js') else text

    html = INCLUDE.sub(include, template.read_text(encoding='utf-8'))
    if sources or '<!-- include ' in html:
        raise ValueError(f'Controlla le inclusioni nel modello. File esclusi: {sorted(sources)}')
    version = re.findall(r'^const VERSION=(\d+);', html, re.MULTILINE)
    worker = (ROOT / 'sw.js').read_text(encoding='utf-8')
    if len(version) != 1 or f"const C = 'archivio-v{version[0]}';" not in worker:
        raise ValueError('Controlla VERSION e il nome della cache in sw.js')
    return html.encode('utf-8')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Verifica senza scrivere')
    args = parser.parse_args()
    output = ROOT / 'index.html'
    try:
        page = assemble()
    except (ValueError, OSError) as exc:
        sys.exit(str(exc))
    if args.check:
        if not output.exists() or output.read_bytes() != page:
            sys.exit('index.html non aggiornato. Esegui python3 tools/build.py')
    else:
        output.write_bytes(page)


if __name__ == '__main__':
    main()
