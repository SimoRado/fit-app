"""
Cubyfit design-handoff: assemble the single-file prototype.

    python design-handoff/build/build.py

Reads only from design-handoff/parts (the editable source) and the READ-ONLY
mobile project (fonts, images, palette, i18n dictionary, catalogs).
Writes: design-handoff/Cubyfit-Interactive-Prototype.html
"""
import base64, json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
HAND = os.path.abspath(os.path.join(HERE, '..'))
ROOT = os.path.abspath(os.path.join(HAND, '..'))
PARTS = os.path.join(HAND, 'parts')
ASSETS = os.path.join(HERE, 'assets')
OUT = os.path.join(HAND, 'Cubyfit-Interactive-Prototype.html')


def read(p):
    with open(p, encoding='utf-8') as f:
        return f.read()


def b64(p):
    with open(p, 'rb') as f:
        return base64.b64encode(f.read()).decode('ascii')


def run(cmd, **kw):
    r = subprocess.run(cmd, cwd=HERE, capture_output=True, text=True, encoding='utf-8', errors='replace', **kw)
    if r.returncode != 0:
        print(r.stdout, r.stderr)
        sys.exit('command failed: ' + ' '.join(cmd))
    return r.stdout


JS_PARTS = ['00-logo.generated.js', '05-data.js', '06-core.js', '07a-auth.js', '07b-home-habits.js', '07c-workouts.js', '07d-nutrition-progress.js', '07e-profile-pro-misc.js', '08-router.js', '09-handlers.js', '10-designer.js']

# 1. logo paths from the real CubyMark component
src = read(os.path.join(ROOT, 'src', 'ui', 'CubyMark.tsx'))
cat = re.search(r"export const CUBY_CAT_PATH = '([^']+)'", src).group(1)
eyes = re.search(r"export const CUBY_EYES_PATH = '([^']+)'", src).group(1)
with open(os.path.join(PARTS, '00-logo.generated.js'), 'w', encoding='utf-8') as f:
    f.write("/* GENERATED from src/ui/CubyMark.tsx (brand mark vector paths) */\nconst CUBY_CAT_PATH = '%s';\nconst CUBY_EYES_PATH = '%s';\n" % (cat, eyes))

# 2. palette tokens + catalogs (node, reads the app's TypeScript read-only)
run(['node', '--experimental-strip-types', '--no-warnings', 'gen_tokens.mts'])
run(['node', '--experimental-strip-types', '--no-warnings', 'gen_motivation.mts'])
run([sys.executable, 'gen_exercises.py'])
# 3. fonts / icons / images
run([sys.executable, 'make_assets.py'])
manifest = json.load(open(os.path.join(ASSETS, 'manifest.json')))
ext = manifest['flavor']
mime = 'font/woff2' if ext == 'woff2' else 'font/woff'

# 4. translations: every string literal in the JS parts that the app's own dictionary can translate
literals = set()
for fn in JS_PARTS:
    text = read(os.path.join(PARTS, fn))
    for m in re.finditer(r"'((?:[^'\\\n]|\\.){2,160})'|\"((?:[^\"\\\n]|\\.){2,160})\"|`([^`$\n]{2,160})`", text):
        s = next(g for g in m.groups() if g is not None)
        s = s.replace("\\'", "'").replace('\\"', '"').replace('\\n', '\n')
        if re.search(r'[A-Za-z]{2}', s) and not s.startswith(('<', '#', '.', 'var(', 'data-', 'M', 'rgba')):
            literals.add(s)
            literals.add(s.strip())
with open(os.path.join(HERE, 'tmp', 'literals.json'), 'w', encoding='utf-8') as f:
    json.dump(sorted(literals), f, ensure_ascii=False)
tr = json.loads(run(['node', '--experimental-strip-types', '--no-warnings', 'gen_translations.mts']))

# 5. CSS
faces = []
def face(family, weight, file):
    faces.append("@font-face { font-family: '%s'; font-weight: %s; font-style: normal; font-display: block; src: url(data:%s;base64,%s) format('%s'); }" % (family, weight, mime, b64(os.path.join(ASSETS, file)), ext))
face('Bricolage Grotesque', 700, f'bricolage-700.{ext}'); face('Bricolage Grotesque', 800, f'bricolage-800.{ext}')
for w in (400, 500, 600, 700): face('Figtree', w, f'figtree-{w}.{ext}')
face('IBM Plex Sans Arabic', 400, f'plexarabic-400.{ext}'); face('IBM Plex Sans Arabic', 700, f'plexarabic-700.{ext}')
face('Ionicons', 400, f'ionicons.{ext}')
graffiti = 'data:image/webp;base64,' + b64(os.path.join(ASSETS, 'graffiti.webp'))
asset_css = '\n'.join(faces) + "\n/* Volt page background art (the app's graffiti.webp, used as a CSS mask and tinted with --pattern) */\n#bg .bgart { -webkit-mask-image: url(%s); mask-image: url(%s); }\n" % (graffiti, graffiti)
tokens_css = read(os.path.join(PARTS, '02-tokens.css')) + '\n/* Palettes: Volt / Lotus x Light(Shore) / Dark(Abyss) */\n' + read(os.path.join(PARTS, '02-tokens.generated.css'))

# 6. JS
js = "'use strict';\n"
for fn in JS_PARTS:
    body = read(os.path.join(PARTS, fn)).replace("'use strict';\n", '')
    js += '\n' + body
ion = json.load(open(os.path.join(ASSETS, 'ionicons-map.json')))
pw = {k: 'data:image/webp;base64,' + b64(os.path.join(ASSETS, f'paywall-{k}.webp')) for k in ('volt-light', 'volt-dark', 'lotus-light', 'lotus-dark')}
def inject(name, literal, value):
    global js
    pat = re.compile(r'/\*\{\{%s\}\}\*/%s' % (name, re.escape(literal)))
    assert pat.search(js), name
    js = pat.sub(lambda m: json.dumps(value, ensure_ascii=False, separators=(',', ':')), js)
inject('EXERCISES_JSON', '[]', json.load(open(os.path.join(HERE, 'data', 'exercises.json'), encoding='utf-8')))
inject('MOTIVATION_JSON', '{categories:[],cards:[]}', json.load(open(os.path.join(HERE, 'data', 'motivation.json'), encoding='utf-8')))
inject('ION_MAP', '{}', ion)
inject('PAYWALL_IMAGES', '{}', pw)
inject('TRANSLATIONS', '{fr:{},ar:{}}', tr)

html = read(os.path.join(PARTS, '01-shell.html'))
html = html.replace('/*{{ASSET_CSS}}*/', asset_css).replace('/*{{TOKENS_CSS}}*/', '/* ==== 2. GLOBAL DESIGN TOKENS ==== */\n' + tokens_css)
html = html.replace('/*{{COMPONENT_CSS}}*/', read(os.path.join(PARTS, '03-components.css'))).replace('/*{{SCREEN_CSS}}*/', read(os.path.join(PARTS, '04-screens.css'))).replace('/*{{DESIGNER_CSS}}*/', read(os.path.join(PARTS, '10-designer.css')))
head, tail = html.split('/*{{SCRIPT}}*/')
html = head + js + tail
with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
    f.write(html)
print('wrote', OUT, round(os.path.getsize(OUT) / 1024), 'KB;', len(tr['fr']), 'fr /', len(tr['ar']), 'ar strings;', len(ion), 'icons')
