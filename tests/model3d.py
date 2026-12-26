"""Modelli 3D, contenuto degli ZIP e nuovi file di testo."""
import io
import json
import os
import re
import struct
import zipfile
from PIL import Image, ImageChops
from regression import DB, HTML, URL, items, ready, serve, sync_playwright

LIB = 'vendor/three-0.170.0-archivio-3.min.js'
STEP_LIB = 'vendor/occt-import-js-0.0.23'
P = [(0, 0, 0), (40, 0, 0), (40, 20, 0), (0, 20, 0), (0, 0, 10), (40, 0, 10), (40, 20, 10), (0, 20, 10)]
F = [(0, 2, 1), (0, 3, 2), (4, 5, 6), (4, 6, 7), (0, 1, 5), (0, 5, 4), (1, 2, 6), (1, 6, 5),
     (2, 3, 7), (2, 7, 6), (3, 0, 4), (3, 4, 7)]


def stl():
    # Normali a zero, come nei file di molti programmi.
    return bytes(80) + struct.pack('<I', len(F)) + b''.join(
        struct.pack('<12fH', 0, 0, 0, *P[a], *P[b], *P[c], 0) for a, b, c in F)


def obj():
    return ('\n'.join('v %g %g %g' % p for p in P) + '\n' +
            '\n'.join('f %d %d %d' % tuple(n + 1 for n in f) for f in F)).encode()


def step(unit='.MILLI.', red=False):
    """Parallelepipedo 40 × 20 × 10 con facce piane, scritto secondo AP214."""
    out = []

    def e(text):
        out.append(f'#{len(out) + 1}={text};')
        return f'#{len(out)}'

    def refs(values):
        return '(' + ','.join(values) + ')'
    point = lambda v: e("CARTESIAN_POINT('',(%s))" % ','.join('%.1f' % n for n in v))
    direction = lambda v: e("DIRECTION('',(%s))" % ','.join('%.6f' % n for n in v))
    points = [point(p) for p in P]
    corners = [e(f"VERTEX_POINT('',{p})") for p in points]
    edges = {}

    def edge(a, b):
        if (b, a) in edges:
            return e(f"ORIENTED_EDGE('',*,*,{edges[b, a]},.F.)")
        d = [y - x for x, y in zip(P[a], P[b])]
        size = sum(abs(n) for n in d)
        vector = e(f"VECTOR('',{direction([n / size for n in d])},1.)")
        line = e(f"LINE('',{points[a]},{vector})")
        edges[a, b] = e(f"EDGE_CURVE('',{corners[a]},{corners[b]},{line},.T.)")
        return e(f"ORIENTED_EDGE('',*,*,{edges[a, b]},.T.)")
    faces = []
    for loop, normal, side in [((0, 3, 2, 1), (0, 0, -1), (1, 0, 0)), ((4, 5, 6, 7), (0, 0, 1), (1, 0, 0)),
                               ((0, 1, 5, 4), (0, -1, 0), (1, 0, 0)), ((2, 3, 7, 6), (0, 1, 0), (1, 0, 0)),
                               ((1, 2, 6, 5), (1, 0, 0), (0, 1, 0)), ((3, 0, 4, 7), (-1, 0, 0), (0, 1, 0))]:
        ring = e(f"EDGE_LOOP('',{refs([edge(loop[n], loop[(n + 1) % 4]) for n in range(4)])})")
        axis = e(f"AXIS2_PLACEMENT_3D('',{points[loop[0]]},{direction(normal)},{direction(side)})")
        plane = e(f"PLANE('',{axis})")
        bound = e(f"FACE_OUTER_BOUND('',{ring},.T.)")
        faces.append(e(f"ADVANCED_FACE('',({bound}),{plane},.T.)"))
    shell = e(f"CLOSED_SHELL('',{refs(faces)})")
    solid = e(f"MANIFOLD_SOLID_BREP('',{shell})")
    length = e(f'(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT({unit},.METRE.))')
    angle = e('(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))')
    solid_angle = e('(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT())')
    close_to = e(f"UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-07),{length},'','')")
    context = e(f"(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT(({close_to}))"
                f"GLOBAL_UNIT_ASSIGNED_CONTEXT(({length},{angle},{solid_angle}))REPRESENTATION_CONTEXT('',''))")
    shape = e(f"ADVANCED_BREP_SHAPE_REPRESENTATION('',({solid}),{context})")
    app_context = e("APPLICATION_CONTEXT('automotive design')")
    product_context = e(f"PRODUCT_CONTEXT('',{app_context},'mechanical')")
    product = e(f"PRODUCT('pezzo','pezzo','',({product_context}))")
    formation = e(f"PRODUCT_DEFINITION_FORMATION('','',{product})")
    design = e(f"PRODUCT_DEFINITION_CONTEXT('part definition',{app_context},'design')")
    definition = e(f"PRODUCT_DEFINITION('design','',{formation},{design})")
    definition_shape = e(f"PRODUCT_DEFINITION_SHAPE('','',{definition})")
    e(f"SHAPE_DEFINITION_REPRESENTATION({definition_shape},{shape})")
    if red:
        colour = e("COLOUR_RGB('',1.,0.,0.)")
        area = e(f"FILL_AREA_STYLE_COLOUR('',{colour})")
        fill = e(f"FILL_AREA_STYLE('',({area}))")
        fill_area = e(f'SURFACE_STYLE_FILL_AREA({fill})')
        side_style = e(f"SURFACE_SIDE_STYLE('',({fill_area}))")
        surface = e(f'SURFACE_STYLE_USAGE(.BOTH.,{side_style})')
        assignment = e(f'PRESENTATION_STYLE_ASSIGNMENT(({surface}))')
        styled = e(f"STYLED_ITEM('',({assignment}),{solid})")
        e(f"MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION_REPRESENTATION('',({styled}),{context})")
    return ("ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION((''),'2;1');\nFILE_NAME('','',(''),(''),'','','');\n"
            "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));\nENDSEC;\nDATA;\n" +
            '\n'.join(out) + '\nENDSEC;\nEND-ISO-10303-21;\n').encode()


def threemf():
    vertices = ''.join('<vertex x="%g" y="%g" z="%g"/>' % p for p in P)
    triangles = ''.join('<triangle v1="%d" v2="%d" v3="%d"/>' % f for f in F)
    out = io.BytesIO()
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('_rels/.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                   '<Relationship Target="/3D/3dmodel.model" Id="r0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>')
        z.writestr('3D/3dmodel.model', '<?xml version="1.0"?><model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">'
                   f'<resources><object id="1" type="model"><mesh><vertices>{vertices}</vertices><triangles>{triangles}</triangles></mesh></object></resources>'
                   '<build><item objectid="1"/></build></model>')
    return out.getvalue()


def glb(**extra):
    points = b''.join(struct.pack('<3f', *p) for p in P)
    index = b''.join(struct.pack('<3H', *f) for f in F)
    doc = dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=[0])], nodes=[dict(mesh=0)],
               meshes=[dict(primitives=[dict(attributes=dict(POSITION=0), indices=1, material=0)])],
               materials=[dict(pbrMetallicRoughness=dict(baseColorTexture=dict(index=0)))],
               textures=[dict(source=0)], images=[dict(uri='https://esempio.invalid/traccia.png')],
               accessors=[dict(bufferView=0, componentType=5126, count=8, type='VEC3', min=[0, 0, 0], max=[40, 20, 10]),
                          dict(bufferView=1, componentType=5123, count=36, type='SCALAR')],
               bufferViews=[dict(buffer=0, byteLength=len(points)),
                            dict(buffer=0, byteOffset=len(points), byteLength=len(index))],
               buffers=[dict(byteLength=len(points + index))], **extra)
    text = json.dumps(doc).encode()
    text += b' ' * (-len(text) % 4)
    data = points + index
    return (struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(data)) +
            struct.pack('<I4s', len(text), b'JSON') + text + struct.pack('<I4s', len(data), b'BIN\0') + data)


def packed():
    out = io.BytesIO()
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('cartella/perché <b>.txt', 'x' * 5000)
        z.writestr('a.txt', 'ciao')
        z.writestr('__MACOSX/._a.txt', 'x')
    return out.getvalue()


def site(route):
    """Solo nel test: una valutazione nello spazio privato dell'app, per leggerne lo stato."""
    if route.request.url != URL:
        return serve(route)
    route.fulfill(body=re.sub(r'^(const VERSION=\d+;)', r'\1window.app=code=>eval(code);',
                              HTML.read_text(encoding='utf-8'), count=1, flags=re.M), content_type='text/html')


def app(page, code, arg=None):
    return page.evaluate('([code,arg])=>{const f=window.app("("+code+")");return typeof f==="function"?f(arg):f}', [code, arg])


def app_wait(page, code, arg=None):
    page.wait_for_function('([code,arg])=>window.app("("+code+")")(arg)', arg=[code, arg])


def add(page, files):
    page.set_input_files('#fin', [dict(name=n, mimeType=t, buffer=b) for n, t, b in files])
    page.wait_for_function("n=>document.querySelectorAll('#list [data-id]').length&&!document.querySelector('#toast').classList.contains('prog')", timeout=60000)
    return {i['name']: i for i in items(page)}


def show(page, item):
    app(page, 'id=>openViewer(id)', item['id'])
    page.wait_for_function("t=>!document.querySelector('#viewer').hidden&&document.querySelector('#vTitle').textContent===t", arg=item['name'])


def close(page):
    page.click('#vClose')
    page.wait_for_selector('#viewer', state='hidden')


# Quota di pixel diversi dal fondo e numero di tonalità nella miniatura: il modello si vede ed è illuminato.
SHADES = """async id=>{const b=await createImageBitmap(await get('thumbs',id)),c=document.createElement('canvas');
  c.width=c.height=360;const x=c.getContext('2d');x.drawImage(b,0,0);const d=x.getImageData(0,0,360,360).data,t=new Set();let n=0;
  for(let i=0;i<d.length;i+=4)if(Math.abs(d[i]-44)>24){n++;t.add(d[i]>>4)}return [n/129600,t.size]}"""


def check_models(page, requests):
    db = add(page, [('pezzo.stl', '', stl()), ('pezzo.obj', '', obj()), ('pezzo.3mf', '', threemf()),
                    ('pezzo.glb', 'model/gltf-binary', glb()), ('rotto.stl', '', b'non un modello'),
                    ('rotto.3mf', '', b'PK'), ('draco.glb', '', glb(extensionsRequired=['KHR_draco_mesh_compression'],
                                                                 extensionsUsed=['KHR_draco_mesh_compression']))])
    assert all(i['kind'] == 'doc' for i in db.values())
    thumbs = app(page, "[...thumbs.keys()]")
    for name in ['pezzo.stl', 'pezzo.obj', 'pezzo.3mf', 'pezzo.glb']:
        assert db[name]['id'] in thumbs, name
        show(page, db[name])
        app_wait(page, '()=>!!m3dNow')
        info = page.inner_text('#vInfo')
        assert 'Modello 3D' in info and '12 triangoli' in info, info
        assert ('40 × 20 × 10' in info) == (name in ('pezzo.stl', 'pezzo.3mf')), info
        area, tones = app(page, SHADES, db[name]['id'])
        assert .1 < area < .9 and tones > 1, (name, area, tones)
        close(page)
        assert app(page, 'm3dNow') is None
    for name in ['rotto.stl', 'rotto.3mf']:
        assert db[name]['id'] not in thumbs
        show(page, db[name])
        page.wait_for_selector('#vBody:has-text("Non riesco ad aprire")')
        close(page)
    assert not [u for u in requests if 'esempio.invalid' in u]


def same_view(a, b):
    # I bordi possono cambiare di poche sfumature: conta solo una differenza evidente.
    diff = ImageChops.difference(*(Image.open(io.BytesIO(x)).convert('L') for x in (a, b)))
    return sum(diff.histogram()[60:]) < 200


def check_gestures(page):
    db = {i['name']: i for i in items(page)}
    app(page, '([a,b])=>openViewer(a,[a,b])', [db['pezzo.stl']['id'], db['pezzo.obj']['id']])
    app_wait(page, '()=>!!m3dNow')
    page.wait_for_timeout(400)
    before = page.screenshot()
    # Il trascinamento ruota il modello, senza cambiare file né chiudere il visore.
    page.mouse.move(195, 420)
    page.mouse.down()
    page.mouse.move(60, 520, steps=6)
    page.mouse.up()
    page.wait_for_timeout(700)
    assert page.inner_text('#vTitle') == 'pezzo.stl' and not same_view(page.screenshot(), before)
    # Il modello sta a tutto schermo e le barre si comportano come nei PDF.
    assert page.locator('.v3d canvas').bounding_box() == dict(x=0, y=0, width=390, height=844)
    bare = lambda: page.evaluate("document.querySelector('#viewer').classList.contains('bare')")
    assert bare()
    page.mouse.click(195, 420)
    assert not bare()
    page.wait_for_timeout(400)
    page.mouse.click(195, 420)
    assert bare()
    page.wait_for_timeout(400)
    page.mouse.dblclick(195, 420)
    page.wait_for_timeout(700)
    assert not bare()
    assert same_view(page.screenshot(), before)
    # Passaggio e chiusura durante il caricamento non lasciano contesti aperti.
    page.keyboard.press('ArrowRight')
    app_wait(page, "()=>$('#vTitle').textContent==='pezzo.obj'&&!!m3dNow")
    page.keyboard.press('ArrowLeft')
    page.wait_for_function("document.querySelector('#vTitle').textContent==='pezzo.stl'")
    close(page)
    page.wait_for_timeout(600)
    assert app(page, 'm3dNow') is None


def check_missing_thumb(page):
    # Un modello salvato da una versione precedente riceve la miniatura quando si apre.
    item = next(i for i in items(page) if i['name'] == 'pezzo.obj')
    page.evaluate(DB, ['thumbs', 'delete', item['id']])
    app(page, 'id=>{thumbs.delete(id)}', item['id'])
    show(page, item)
    app_wait(page, 'id=>thumbs.has(id)', item['id'])
    close(page)
    # Oltre il limite il modello non viene letto.
    app(page, "M3D_MAX.obj=0")
    show(page, item)
    page.wait_for_selector('#vBody:has-text("supera")')
    assert not page.locator('.v3d').count()
    close(page)
    app(page, "M3D_MAX.obj=120")


def check_heavy(page):
    """Avvisi in base a ciò che è già riuscito o fallito su questo dispositivo."""
    item = next(i for i in items(page) if i['name'] == 'pezzo.stl')
    memo = lambda: page.evaluate("JSON.parse(localStorage.getItem('archivio.m3d')||'{}')")
    page.evaluate("localStorage.removeItem('archivio.m3d')")
    app(page, "M3D_EASY.stl=0")
    show(page, item)
    page.wait_for_selector('#vBody:has-text("modello pesante")')
    assert app(page, 'm3dNow') is None and not page.locator('.v3d').count()
    page.click('#vBody .vunzip')
    app_wait(page, '()=>!!m3dNow')
    page.wait_for_function("JSON.parse(localStorage.getItem('archivio.m3d'))?.ok.stl>0")
    close(page)
    # Riuscito una volta: da qui in poi non chiede più.
    show(page, item)
    app_wait(page, '()=>!!m3dNow')
    close(page)
    # La pagina si interrompe durante l'apertura: al riavvio lo segnala e la volta dopo avvisa.
    page.evaluate("s=>localStorage.setItem('archivio.m3d',JSON.stringify({ok:{stl:s},bad:{},run:{k:'stl',size:s,name:'pezzo.stl',id:'x'}}))", item['size'])
    page.add_init_script("if(sessionStorage.crash){localStorage.setItem('archivio.m3d',sessionStorage.crash);sessionStorage.removeItem('crash')}")
    page.evaluate("sessionStorage.crash=localStorage.getItem('archivio.m3d')")
    page.reload()
    ready(page)
    page.wait_for_selector('#toast:has-text("si è ricaricata aprendo «pezzo.stl»")')
    assert memo()['run'] is None and memo()['bad'] == {'stl': item['size']} and not memo()['ok']
    show(page, item)
    page.wait_for_selector('#vBody:has-text("si è già fermata")')
    page.click('#vBody .vunzip')
    page.wait_for_function("!JSON.parse(localStorage.getItem('archivio.m3d')).bad.stl")
    close(page)
    # Memoria insufficiente: messaggio chiaro e misura ricordata. Un file piccolo e guasto non conta.
    app(page, "()=>{m3dParse=async()=>{throw RangeError('Array buffer allocation failed')}}")
    show(page, item)
    page.wait_for_selector('#vBody:has-text("Non riesco ad aprire")')
    close(page)
    assert not memo()['bad']
    big = add(page, [('grande.stl', '', bytes(6 * 1048576))])['grande.stl']
    show(page, big)
    page.wait_for_selector('#vBody:has-text("memoria disponibile non basta")')
    close(page)
    assert memo()['bad']['stl'] == big['size'] and memo()['run'] is None
    page.evaluate("localStorage.removeItem('archivio.m3d')")
    page.reload()
    ready(page)


def check_glow(page):
    # Durante l'apertura c'è il bagliore della ricerca; con i movimenti ridotti resta fermo dal primo istante.
    # Si legge appena il riquadro diventa visibile, prima di ogni fotogramma: più tardi un'animazione brevissima
    # può essere già finita oppure no, secondo il carico del dispositivo.
    item = next(i for i in items(page) if i['name'] == 'pezzo.stl')
    app(page, "()=>{window.go=null;const old=m3dParse;m3dParse=async(...a)=>{await new Promise(r=>window.go=r);return old(...a)}}")
    page.evaluate("""()=>{window.glow=null;new MutationObserver(()=>{
        const e=document.querySelector('.v3d.ai-on>.air');if(!e?.offsetWidth||window.glow)return;
        window.glow={states:e.getAnimations({subtree:true}).map(a=>a.playState),
          rest:['::before','::after'].every(p=>{const s=getComputedStyle(e,p);return s.transform==='none'&&s.opacity==='1'})}
      }).observe(document.querySelector('#viewer'),{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']})}""")
    for still in [False, True]:
        page.evaluate("()=>{window.glow=null}")
        page.evaluate("on=>document.documentElement.classList.toggle('rm',on)", still)
        show(page, item)
        page.wait_for_function("!!window.go")
        moving = page.evaluate("document.querySelector('.v3d.ai-on>.air').getAnimations({subtree:true}).filter(a=>a.playState==='running').length")
        first = page.evaluate("window.glow")
        assert first == dict(states=[], rest=True) if still else first['states'].count('running') >= 3, (still, first)
        glow = page.evaluate("(e=>[e.offsetWidth,e.offsetHeight])(document.querySelector('.v3d.ai-on>.air'))")
        assert glow == [390, 844] and (moving == 0 if still else moving >= 3), (still, moving, glow)
        # La sfumatura finisce prima del bordo del livello, che durante il movimento entra nello schermo.
        for part in ['::before', '::after']:
            image = page.evaluate("p=>getComputedStyle(document.querySelector('.v3d.ai-on>.air'),p).backgroundImage", part)
            radii = re.search(r'radial-gradient\(([\d.]+)% ([\d.]+)%', image)
            end = float(re.search(r'([\d.]+)%\)$', image)[1])
            assert all(float(r) * end / 100 < 50 for r in radii.groups()), (part, image)
        page.evaluate("()=>{const f=window.go;window.go=null;f()}")
        app_wait(page, '()=>!!m3dNow')
        page.wait_for_selector('.v3d .air', state='detached')
        close(page)
    page.evaluate("document.documentElement.classList.remove('rm')")
    # Ogni apertura ha colori, lato e movimento suoi: sempre diversi dalla precedente, sparsi su tutti i lati, mai dietro la scritta.
    show(page, item)
    page.wait_for_function("!!window.go")
    looks = app(page, """()=>Array.from({length:60},()=>{const e=document.querySelector('.v3d>.air');airMix(e,'v3d',true);
      return ['::before','::after'].map(p=>{const s=getComputedStyle(e,p),n=k=>parseFloat(s.getPropertyValue(k));
        return {hue:n('--h'),x:n('--x'),y:n('--y'),left:parseFloat(s.left),top:parseFloat(s.top),image:s.backgroundImage,move:[s.rotate,s.scale,s.animationDuration,s.animationDelay].join()}})})""")
    apart = lambda a, b: min((a - b) % 360, (b - a) % 360)
    for old, new in zip(looks, looks[1:]):
        assert apart(old[0]['hue'], new[0]['hue']) >= 58 and abs(old[0]['left'] - new[0]['left']) + abs(old[0]['top'] - new[0]['top']) > 40, (old, new)
    for a, b in looks:
        assert apart(a['hue'], b['hue']) >= 48 and a['image'] != b['image'] and a['move'] != b['move'], (a, b)
        assert all(((g['x'] - 50) / 68) ** 2 + ((g['y'] - 50) / 45) ** 2 > .98 for g in (a, b)), (a, b)
    first = [a for a, _ in looks]
    assert len({int(g['hue'] % 360 // 60) for g in first}) == 6 and len({(g['x'] > 50, g['y'] > 50) for g in first}) == 4, first
    page.evaluate("()=>{const f=window.go;window.go=null;f()}")
    app_wait(page, '()=>!!m3dNow')
    close(page)
    page.reload()
    ready(page)


def check_step(page, context, requests):
    engine = lambda: [u for u in requests if 'occt-import-js' in u]
    db = add(page, [('pezzo.step', '', step(red=True)), ('metri.stp', '', step('$')), ('rotto.step', '', b'non uno STEP')])
    # Aggiungere un file non scarica il convertitore; senza rete l'apertura spiega che cosa manca.
    assert not engine() and all(i['kind'] == 'doc' for i in db.values())
    context.route('**/' + STEP_LIB + '*', lambda r: r.abort())
    show(page, db['pezzo.step'])
    page.wait_for_selector('#vBody:has-text("serve la connessione")')
    close(page)
    context.route('**/' + STEP_LIB + '*', lambda r: r.fulfill(path=HTML.parent / r.request.url[len(URL):]))
    for name, size in [('pezzo.step', '40 × 20 × 10 mm'), ('metri.stp', '40.000 × 20.000 × 10.000 mm')]:
        show(page, db[name])
        app_wait(page, '()=>!!m3dNow')
        info = page.inner_text('#vInfo')
        assert '12 triangoli' in info and size in info, info
        app_wait(page, 'id=>thumbs.has(id)', db[name]['id'])
        close(page)
    red, green = app(page, """async id=>{const b=await createImageBitmap(await get('thumbs',id)),c=document.createElement('canvas');
        c.width=c.height=360;const x=c.getContext('2d');x.drawImage(b,0,0);return [...x.getImageData(180,180,1,1).data].slice(0,2)}""", db['pezzo.step']['id'])
    assert red > green * 2, (red, green)
    show(page, db['rotto.step'])
    page.wait_for_selector('#vBody:has-text("Non riesco ad aprire")')
    close(page)
    # Chiudere durante la conversione la annulla.
    show(page, db['pezzo.step'])
    close(page)
    page.wait_for_timeout(900)
    assert app(page, 'm3dNow') is None


def picture(colour, kind='PNG'):
    out = io.BytesIO()
    Image.new('RGB', (8, 8), colour).save(out, kind)
    return out.getvalue()


def dressed(mtl='mtllib pezzo rosso.mtl\n'):
    uv = 'vt 0 0\nvt 1 0\nvt 1 1\n'
    return (mtl + '\n'.join('v %g %g %g' % p for p in P) + '\n' + uv + 'usemtl vernice\n' +
            '\n'.join('f %d/1 %d/2 %d/3' % tuple(n + 1 for n in f) for f in F) + '\n').encode()


# Kd nero con un'immagine, opzioni prima del nome, percorso di Windows e spazi: casi comuni nei file esportati.
MTL = b'# prova\r\nnewmtl vernice\r\nKd 0 0 0\r\nKs 0.5 0.5 0.5\r\nNs 250\r\nd 1\r\nTr 1\r\nmap_Kd -s 1 1 1 C:\\lavoro\\Texture\\colore uno.png\r\n'


def zipped(files):
    out = io.BytesIO()
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        for name, data in files.items():
            z.writestr(name, data)
    return out.getvalue()


def gltf(image='textures/a%20b.png'):
    data = glb()
    size = struct.unpack('<I', data[12:16])[0]
    doc = json.loads(data[20:20 + size])
    body = data[28 + size:] + struct.pack('<16f', *[.5] * 16)
    doc['images'] = [dict(uri=image)]
    doc['buffers'] = [dict(uri='scene.bin', byteLength=len(body))]
    doc['bufferViews'].append(dict(buffer=0, byteOffset=len(body) - 64, byteLength=64))
    doc['accessors'].append(dict(bufferView=2, componentType=5126, count=8, type='VEC2'))
    doc['meshes'][0]['primitives'][0]['attributes']['TEXCOORD_0'] = 2
    doc['materials'][0]['pbrMetallicRoughness']['metallicFactor'] = 0
    return json.dumps(doc).encode(), body


def dae():
    points = ' '.join('%g %g %g' % p for p in P)
    index = ' '.join('%d 0' % n for f in F for n in f)
    source = lambda name, data, count, axes: (
        f'<source id="{name}"><float_array id="{name}a" count="{count * len(axes)}">{data}</float_array><technique_common>'
        f'<accessor source="#{name}a" count="{count}" stride="{len(axes)}">' + ''.join(f'<param name="{a}" type="float"/>' for a in axes) +
        '</accessor></technique_common></source>')
    return ('<?xml version="1.0"?><COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1"><asset><up_axis>Y_UP</up_axis></asset>'
            '<library_images><image id="i"><init_from>img/foto &amp; co.tga</init_from></image></library_images>'
            '<library_effects><effect id="e"><profile_COMMON><newparam sid="s"><surface type="2D"><init_from>i</init_from></surface></newparam>'
            '<newparam sid="t"><sampler2D><source>s</source></sampler2D></newparam><technique sid="c"><lambert><diffuse><texture texture="t" texcoord="UV"/></diffuse></lambert></technique>'
            '</profile_COMMON></effect></library_effects><library_materials><material id="m"><instance_effect url="#e"/></material></library_materials>'
            '<library_geometries><geometry id="g"><mesh>' + source('p', points, 8, 'XYZ') + source('u', '0.5 0.5', 1, 'ST') +
            f'<vertices id="v"><input semantic="POSITION" source="#p"/></vertices><triangles count="{len(F)}" material="x"><input semantic="VERTEX" source="#v" offset="0"/>'
            f'<input semantic="TEXCOORD" source="#u" offset="1"/><p>{index}</p></triangles></mesh></geometry></library_geometries>'
            '<library_visual_scenes><visual_scene id="w"><node><instance_geometry url="#g"><bind_material><technique_common><instance_material symbol="x" target="#m"/>'
            '</technique_common></bind_material></instance_geometry></node></visual_scene></library_visual_scenes><scene><instance_visual_scene url="#w"/></scene></COLLADA>').encode()


def fbx():
    points = ','.join('%g,%g,%g' % p for p in P)
    index = ','.join('%d,%d,%d' % (a, b, -c - 1) for a, b, c in F)
    return f"""; FBX 7.4.0 project file
FBXHeaderExtension:  {{
	FBXVersion: 7400
}}
GlobalSettings:  {{
	Version: 1000
}}
Objects:  {{
	Geometry: 10, "Geometry::", "Mesh" {{
		Vertices: *24 {{
			a: {points}
		}}
		PolygonVertexIndex: *36 {{
			a: {index}
		}}
		LayerElementUV: 0 {{
			Version: 101
			Name: "UVMap"
			MappingInformationType: "ByPolygonVertex"
			ReferenceInformationType: "IndexToDirect"
			UV: *2 {{
				a: 0.5,0.5
			}}
			UVIndex: *36 {{
				a: {','.join('0' * 36)}
			}}
		}}
	}}
	Model: 20, "Model::pezzo", "Mesh" {{
		Version: 232
	}}
	Material: 30, "Material::vernice", "" {{
		Version: 102
		ShadingModel: "phong"
	}}
	Video: 40, "Video::foto", "Clip" {{
		Type: "Clip"
		Filename: "D:\\lavoro\\foto.png"
		RelativeFilename: "..\\lavoro\\foto.png"
	}}
	Texture: 50, "Texture::foto", "" {{
		Type: "TextureVideoClip"
		FileName: "D:\\lavoro\\foto.png"
		RelativeFilename: "..\\lavoro\\foto.png"
	}}
}}
Connections:  {{
	C: "OO",20,0
	C: "OO",10,20
	C: "OO",30,20
	C: "OP",50,30, "DiffuseColor"
	C: "OO",40,50
}}
""".encode()


# Colore al centro della miniatura.
TINT = """async id=>{const b=await createImageBitmap(await get('thumbs',id)),c=document.createElement('canvas');
  c.width=c.height=360;const x=c.getContext('2d');x.drawImage(b,0,0);return [...x.getImageData(180,180,1,1).data].slice(0,3)}"""


def is_red(rgb):
    return rgb[0] > 90 and rgb[0] > 2 * max(rgb[1:])


def centre(page):
    page.wait_for_timeout(350)
    return Image.open(io.BytesIO(page.screenshot())).convert('RGB').getpixel((195, 422))


def check_materials(page, context):
    red = picture((230, 10, 10))
    doc, body = gltf()
    # Aggiunti insieme: la miniatura nasce già con i materiali.
    db = add(page, [('vestito.obj', '', dressed()), ('pezzo rosso.mtl', '', MTL), ('colore uno.png', 'image/png', red)])
    assert is_red(app(page, TINT, db['vestito.obj']['id'])), app(page, TINT, db['vestito.obj']['id'])
    show(page, db['vestito.obj'])
    app_wait(page, '()=>!!m3dNow')
    assert 'manca' not in page.inner_text('#vInfo') and is_red(centre(page))
    close(page)
    # Senza MTL si vede la forma e si dice che cosa manca; quando arriva, l'apertura successiva aggiorna la miniatura.
    db = add(page, [('solo.obj', '', dressed('mtllib tinta.mtl\n') + b'# solo\n')])
    assert not is_red(app(page, TINT, db['solo.obj']['id']))
    show(page, db['solo.obj'])
    app_wait(page, '()=>!!m3dNow')
    assert 'manca tinta.mtl' in page.inner_text('#vInfo')
    close(page)
    add(page, [('tinta.mtl', '', b'newmtl vernice\nKd 1 0 0\nmap_Kd assente.png\n')])
    show(page, db['solo.obj'])
    app_wait(page, '()=>!!m3dNow')
    # L'immagine manca: resta il colore, non una superficie nera.
    assert 'manca assente.png' in page.inner_text('#vInfo') and is_red(centre(page))
    page.wait_for_function("""async([code,id])=>{const c=await window.app('('+code+')')(id);return c[0]>90&&c[0]>2*c[1]}""", arg=[TINT, db['solo.obj']['id']])
    close(page)
    # Dentro uno ZIP: file con lo stesso nome in cartelle diverse, senza salvare nulla nell'archivio.
    kits = {
        'obj.zip': {'blu/a.obj': dressed('mtllib a.mtl\n'), 'blu/a.mtl': b'newmtl vernice\nmap_Kd t.png\n', 'blu/t.png': picture((10, 10, 230)),
                    'rosso/a.obj': dressed('mtllib a.mtl\n'), 'rosso/a.mtl': b'newmtl vernice\nmap_Kd t.png\n', 'rosso/t.png': red},
        'gltf.zip': {'scene.gltf': doc, 'scene.bin': body, 'textures/a b.png': red},
        'dae.zip': {'pezzo.dae': dae(), 'img/foto & co.tga': picture((230, 10, 10), 'TGA')},
        'fbx.zip': {'source/pezzo.fbx': fbx(), 'textures/foto.png': red}}
    db = add(page, [(n, 'application/zip', zipped(f)) for n, f in kits.items()])
    count = len(items(page))
    for name in kits:
        show(page, db[name])
        page.wait_for_selector('.vzip .vunzip')
        buttons = page.locator('.vzip .vunzip').all_inner_texts()
        assert buttons == (['Apri blu/a.obj', 'Apri rosso/a.obj'] if name == 'obj.zip' else ['Apri il modello 3D']) + ['Estrai in una cartella'], buttons
        for n in range(len(buttons) - 1):
            page.locator('.vzip .vunzip').nth(n).click()
            app_wait(page, '()=>!!m3dNow')
            info, tone = page.inner_text('#vInfo'), centre(page)
            assert '12 triangoli' in info and 'manca' not in info, (name, info)
            assert is_red(tone) if name != 'obj.zip' or n else tone[2] > 2 * tone[0], (name, n, tone)
            page.click('.vback')
            page.wait_for_selector('.vzip .vunzip')
            assert app(page, 'm3dNow') is None and page.inner_text('#vInfo').startswith('File'), page.inner_text('#vInfo')
        close(page)
    assert len(items(page)) == count and db['obj.zip']['id'] not in app(page, '[...thumbs.keys()]')
    # GLTF senza la geometria: si spiega che cosa fare.
    db = add(page, [('orfano.gltf', '', gltf('altro.png')[0])])
    show(page, db['orfano.gltf'])
    page.wait_for_selector('#vBody:has-text("altri file che non trovo")')
    close(page)
    # Draco: serve la rete solo la prima volta.
    cube = (HTML.parent / 'tests/fixtures/cubo-draco.glb').read_bytes()
    context.route('**/vendor/draco-*', lambda r: r.abort())
    db = add(page, [('compresso.glb', '', cube)])
    show(page, db['compresso.glb'])
    page.wait_for_selector('#vBody:has-text("compressione Draco serve la connessione")')
    close(page)
    context.route('**/vendor/draco-*', lambda r: r.fulfill(path=HTML.parent / r.request.url[len(URL):]))
    show(page, db['compresso.glb'])
    app_wait(page, '()=>!!m3dNow')
    assert '12 triangoli' in page.inner_text('#vInfo') and is_red(centre(page))
    close(page)


def check_zip_text(page):
    db = add(page, [('dati.zip', 'application/zip', packed()), ('finto.zip', 'application/zip', b'niente'),
                    ('config.yaml', '', b'chiave: valore'), ('vecchio.py', '', b'print(1)')])
    show(page, db['dati.zip'])
    page.wait_for_selector('.vzip div')
    assert page.locator('.vzip div span').all_inner_texts() == ['a.txt', 'cartella/perché <b>.txt']
    assert '2 file' in page.inner_text('.vzip p')
    close(page)
    show(page, db['finto.zip'])
    page.wait_for_selector('#vBody:has-text("Contenuto non leggibile")')
    close(page)
    assert db['config.yaml']['kind'] == 'text' and db['config.yaml']['text'] == 'chiave: valore'
    # Salvato come generico da una versione precedente: si legge comunque.
    app(page, "id=>{items.get(id).kind='doc'}", db['vecchio.py']['id'])
    show(page, db['vecchio.py'])
    page.wait_for_selector('#vBody pre:has-text("print(1)")')
    close(page)


def check_unzip(page):
    out = io.BytesIO()
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('pezzi/cubo.stl', stl() + b'\0')
        z.writestr('pezzi/cubo.step', step() + b'\n')
        z.writestr('note/perché.txt', 'contenuto estratto')
        z.writestr(zipfile.ZipInfo('intero.csv'), 'a;b')  # non compresso
        z.writestr('.DS_Store', 'x')
        z.writestr('guasto.txt', 'GUASTO' * 50)
        broken = z.getinfo('guasto.txt')
    data = bytearray(out.getvalue())
    data[broken.header_offset + 30 + len('guasto.txt') + 2] ^= 0xff
    db = add(page, [('kit.zip', 'application/zip', bytes(data))])
    before = set(i['id'] for i in db.values())
    for folder in ['kit', 'kit 2']:
        show(page, db['kit.zip'])
        page.click('.vunzip:has-text("Estrai in")')
        page.wait_for_selector('#viewer', state='hidden')
        if folder == 'kit 2':  # gli stessi file: l'avviso sui duplicati vale anche qui
            for _ in range(4):
                page.wait_for_selector('#duplicatePrompt[open]')
                page.evaluate("document.querySelector('#duplicatePrompt').close('keep')")
        page.wait_for_selector('#toast:has-text("1 file dell\'archivio era danneggiato")')
        assert app(page, "FOLDERS.get(filter.slice(2)).name") == folder
        new = [i for i in items(page) if i['id'] not in before]
        before |= {i['id'] for i in new}
        assert sorted(i['name'] for i in new) == ['cubo.step', 'cubo.stl', 'intero.csv', 'perché.txt'], new
        assert len({i['folderId'] for i in new}) == 1
        note = next(i for i in new if i['name'] == 'perché.txt')
        assert note['kind'] == 'text' and note['text'] == 'contenuto estratto'
        assert app(page, "async id=>(await get('blobs',id)).text()", note['id']) == 'contenuto estratto'
        page.wait_for_timeout(1000)
    app(page, "()=>goView('all')")


def check_unzip_many(page):
    def pack(**files):
        out = io.BytesIO()
        with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
            for name, text in files.items():
                z.writestr(name + '.txt', text)
        return out.getvalue()
    locked = bytearray(pack(segreto='chiuso'))
    locked[locked.index(b'PK\x01\x02') + 8] |= 1
    db = add(page, [('uno.zip', 'application/zip', pack(a='primo', b='secondo')),
                    ('due.zip', 'application/zip', pack(c='terzo')),
                    ('chiuso.zip', 'application/zip', bytes(locked)), ('sciolto.txt', 'text/plain', b'sciolto')])
    before = {i['id'] for i in items(page)}

    def select(*names):
        app(page, 'ids=>{goView("file");startSel(ids[0]);ids.slice(1).forEach(toggleSel)}', [db[n]['id'] for n in names])
        page.click('#sMore')
    # Con altri file nella selezione la voce non c'è.
    select('uno.zip', 'sciolto.txt')
    assert page.locator('#sArc').is_visible() and not page.locator('#sZip').is_visible()
    app(page, '()=>endSel()')
    select('uno.zip', 'chiuso.zip', 'due.zip')
    page.click('#sZip')
    page.wait_for_selector('#toast:has-text("3 file estratti in 2 cartelle")')
    text = page.inner_text('#tm')
    assert '«chiuso.zip» non estratto' in text and 'password' in text, text
    assert app(page, 'filter') == 'file' and not app(page, 'SEL.on') and not app(page, 'UNZIPPING')
    where = {i['name']: app(page, 'id=>FOLDERS.get(id).name', i['folderId']) for i in items(page) if i['id'] not in before}
    assert where == {'a.txt': 'uno', 'b.txt': 'uno', 'c.txt': 'due'}, where
    assert {'uno.zip', 'due.zip', 'chiuso.zip'} <= {i['name'] for i in items(page) if not i.get('trashedAt')}
    page.click('#tu')
    assert app(page, 'filter') == 'folders'
    # Uno solo: l'avviso porta nella sua cartella.
    select('due.zip')
    page.click('#sZip')
    page.wait_for_selector('#duplicatePrompt[open]')
    page.evaluate("document.querySelector('#duplicatePrompt').close('keep')")
    page.wait_for_selector('#toast:has-text("1 file estratto in una cartella")')
    page.click('#tu')
    assert app(page, 'FOLDERS.get(filter.slice(2)).name') == 'due 2'
    app(page, "()=>goView('all')")


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        context = browser.new_context(locale='it-IT', viewport={'width': 390, 'height': 844})
        requests, errors = [], []
        context.route('**/*', site)
        context.route('**/' + LIB, lambda r: r.fulfill(path=HTML.parent / LIB, content_type='application/javascript',
                                                       headers={'Access-Control-Allow-Origin': '*'}))
        page = context.new_page()
        page.set_default_timeout(20000)
        page.on('request', lambda r: requests.append(r.url))
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(URL)
        ready(page)
        for check in (lambda p: check_models(p, requests), check_gestures, check_missing_thumb, check_heavy, check_glow,
                      lambda p: check_step(p, context, requests), check_zip_text, check_unzip, check_unzip_many,
                      lambda p: check_materials(p, context)):
            check(page)
        assert not errors, errors
        browser.close()
    print('check_model3d OK')
