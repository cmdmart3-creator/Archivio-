"""Inglese: i sorgenti restano in italiano e la build affianca a ogni testo la sua traduzione (src/i18n/en.json)."""
import json
import re

# Dopo questi segni una barra apre un'espressione regolare, non una divisione.
BEFORE_REGEX = re.compile(r'(?:^|[=(,:;!&|?{}\[+\-*%<>~^]|\b(?:return|typeof|case|in|of|do|else|void|delete|throw|new))\s*$')


def tokens(code):
    """Divide il JavaScript in (tipo, testo, inizio): 'str' per i testi tra apici, 'tpl' per i pezzi fissi dei modelli, 'code' per il resto."""
    out, i, start, n = [], 0, 0, len(code)
    stack = []          # graffe aperte dentro ${…}

    def flush(end):
        if end > start:
            out.append(('code', code[start:end], start))

    def template(i):
        """Legge un pezzo di modello da i (dopo ` o }); torna la posizione dopo la fine."""
        j = i
        while code[j] != '`' and code[j:j + 2] != '${':
            j += 2 if code[j] == '\\' else 1
        out.append(('tpl', code[i:j], i))
        return (j + 1, False) if code[j] == '`' else (j + 2, True)

    while i < n:
        c = code[i]
        if code.startswith('//', i):
            i = code.find('\n', i)
            i = n if i < 0 else i
        elif code.startswith('/*', i):
            i = code.index('*/', i) + 2
        elif c in '\'"':
            j = i + 1
            while code[j] != c:
                if code[j] == '\n':
                    raise ValueError('Testo senza chiusura: ' + code[i:i + 60])
                j += 2 if code[j] == '\\' else 1
            flush(i)
            out.append(('str', code[i:j + 1], i))
            i = start = j + 1
        elif c == '`' or c == '}' and stack and stack[-1] == 0:
            if c == '}':
                stack.pop()
            flush(i + 1)
            i, more = template(i + 1)
            start = i if more else i - 1
            if more:
                stack.append(0)
                start = i - 2
        elif c == '/' and BEFORE_REGEX.search(re.sub(r'/\*.*?\*/|//[^\n]*', '', code[max(0, i - 80):i], flags=re.S)):
            j, group = i + 1, False
            while code[j] != '/' or group:
                group = code[j] == '[' or group and code[j] != ']'
                j += 2 if code[j] == '\\' else 1
            i = j + 1
        else:
            if stack:
                stack[-1] += (c == '{') - (c == '}')
            i += 1
    flush(n)
    return out


TAG = re.compile(r'<[^<>]*>|<[^<>]*$|^[^<>]*>')
SPOKEN = re.compile(r'(?:aria-label|placeholder|title|alt|label)=\\?"([^"]*)"?')


def segments(text):
    """(inizio, fine) dei testi da tradurre dentro un pezzo di HTML o di testo, senza gli spazi ai bordi."""
    spans, last = [], 0
    for tag in TAG.finditer(text):
        spans.append((last, tag.start()))
        spans += [(tag.start() + m.start(1), tag.start() + m.end(1)) for m in SPOKEN.finditer(tag[0])]
        last = tag.end()
    spans.append((last, len(text)))
    for a, b in list(spans):        # un attributo di un tag che si apre o si chiude altrove
        inside = list(SPOKEN.finditer(text, a, b))
        if inside and (a, b) not in [(m.start(1), m.end(1)) for m in inside]:
            spans.remove((a, b))
            spans += [(m.start(1), m.end(1)) for m in inside]
    for a, b in spans:
        body = text[a:b]
        if re.search(r'[A-Za-zÀ-ù]', re.sub(r'\\u[0-9a-fA-F]{4}|&\w+;|\\n', '', body)):
            yield a + len(body) - len(body.lstrip()), b - len(body) + len(body.rstrip())


def load(path):
    """Dizionario: 'text' per i testi, 'exact' per i pezzi brevi con i loro spazi (o 'file:testo' se vale solo lì), 'same' per ciò che resta uguale."""
    words = json.loads(path.read_text(encoding='utf-8'))
    return words['text'], words['exact'], set(words['same'])


def english(body, name, words):
    """La traduzione di un pezzo fisso, oppure il pezzo com'è."""
    text, exact, _ = words
    plain = body.replace("\\'", "'")
    for key in (f'{name}:{plain}', plain):
        if key in exact:
            return exact[key]
    out, last = [], 0
    for a, b in sorted(set(segments(body))):
        found = text.get(body[a:b].replace("\\'", "'"))
        if found is not None:
            out += [body[last:a], found]
            last = b
    return ''.join(out) + body[last:]


def script(code, name, words):
    """Il JavaScript con le due lingue: 'Salva' diventa (EN?'Save':'Salva')."""
    out, last = [], ''
    parts = tokens(code)
    for n, (kind, body, _) in enumerate(parts):
        after = parts[n + 1][1] if n + 1 < len(parts) else ''
        if kind == 'code':
            out.append(body)
        elif kind == 'tpl':
            new = english(body, name, words)
            out.append(body if new == body else '${EN?`' + new + '`:`' + body + '`}')
        else:
            new = english(body[1:-1], name, words)
            key = re.match(r'\s*:', after) and re.search(r'[{,]\s*$', last)
            if new == body[1:-1] or key:
                out.append(body)
            else:
                quoted = body[0] + re.sub(r'(?<!\\)' + body[0], '\\\\' + body[0], new) + body[0]
                out.append(f'(EN?{quoted}:{body})')
        last = body if kind == 'code' else 'x'
    return ''.join(out)


def page_texts(html):
    """I testi scritti nelle pagine, con gli spazi ridotti a uno."""
    html = re.sub(r'<!--.*?-->|<svg.*?</svg>', '', html, flags=re.S)
    return [re.sub(r'\s+', ' ', html[a:b]) for a, b in segments(html)]
