"""
Cubyfit design-handoff: asset preparation (run once; output goes to build/assets/).
Reads fonts/images from the READ-ONLY mobile project and writes subsetted copies
into design-handoff/build/assets. Nothing in the mobile project is modified.
"""
import json, os, re, sys, base64, io
from fontTools import subset
from fontTools.ttLib import TTFont
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
HAND = os.path.join(ROOT, 'design-handoff')
OUT = os.path.join(HAND, 'build', 'assets')
os.makedirs(OUT, exist_ok=True)
FONTS = os.path.join(ROOT, 'assets', 'fonts')
ION_TTF = os.path.join(ROOT, 'node_modules', '@expo', 'vector-icons', 'build', 'vendor', 'react-native-vector-icons', 'Fonts', 'Ionicons.ttf')
ION_MAP = os.path.join(ROOT, 'node_modules', '@expo', 'vector-icons', 'build', 'vendor', 'react-native-vector-icons', 'glyphmaps', 'Ionicons.json')

LATIN = list(range(0x20, 0x7F)) + list(range(0xA0, 0x180)) + [0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2026, 0x2190, 0x2192, 0x2212, 0x00D7, 0x2713, 0x25CB, 0x2715, 0x00B7, 0x20AC]
ARABIC = list(range(0x600, 0x700)) + list(range(0x750, 0x780)) + list(range(0xFB50, 0xFE00)) + list(range(0xFE70, 0xFF00)) + [0x200C, 0x200D, 0x200E, 0x200F]


def subset_font(src, unicodes, dst, flavor='woff2'):
    opts = subset.Options()
    opts.flavor = flavor
    opts.layout_features = ['*']
    opts.name_IDs = [1, 2]
    opts.notdef_outline = True
    opts.glyph_names = False
    font = TTFont(src)
    sub = subset.Subsetter(opts)
    sub.populate(unicodes=unicodes)
    sub.subset(font)
    font.flavor = flavor
    font.save(dst)
    return os.path.getsize(dst)


def used_icons():
    names = set(json.load(open(ION_MAP)).keys())
    used = set()
    parts = os.path.join(HAND, 'parts')
    for fn in os.listdir(parts):
        if not fn.endswith(('.js', '.html', '.css')):
            continue
        text = open(os.path.join(parts, fn), encoding='utf-8').read()
        for m in re.finditer(r"['\"`]([a-z][a-z0-9-]{1,40})['\"`]", text):
            if m.group(1) in names:
                used.add(m.group(1))
    return sorted(used)


def main():
    flavor = 'woff2'
    try:
        import brotli  # noqa
    except Exception:
        flavor = 'woff'
    ext = flavor
    sizes = {}
    sizes['bricolage-700'] = subset_font(os.path.join(FONTS, 'BricolageGrotesque-700.ttf'), LATIN, os.path.join(OUT, f'bricolage-700.{ext}'), flavor)
    sizes['bricolage-800'] = subset_font(os.path.join(FONTS, 'BricolageGrotesque-800.ttf'), LATIN, os.path.join(OUT, f'bricolage-800.{ext}'), flavor)
    for w in (400, 500, 600, 700):
        sizes[f'figtree-{w}'] = subset_font(os.path.join(FONTS, f'Figtree-{w}.ttf'), LATIN, os.path.join(OUT, f'figtree-{w}.{ext}'), flavor)
    sizes['plexarabic-400'] = subset_font(os.path.join(FONTS, 'IBMPlexSansArabic-Regular.ttf'), ARABIC + LATIN[:95], os.path.join(OUT, f'plexarabic-400.{ext}'), flavor)
    sizes['plexarabic-700'] = subset_font(os.path.join(FONTS, 'IBMPlexSansArabic-Bold.ttf'), ARABIC + LATIN[:95], os.path.join(OUT, f'plexarabic-700.{ext}'), flavor)

    # Ionicons: keep only the glyphs referenced by the prototype source.
    gmap = json.load(open(ION_MAP))
    icons = used_icons()
    cps = [gmap[n] for n in icons]
    sizes['ionicons'] = subset_font(ION_TTF, cps, os.path.join(OUT, f'ionicons.{ext}'), flavor)
    json.dump({n: gmap[n] for n in icons}, open(os.path.join(OUT, 'ionicons-map.json'), 'w'))

    # Images (read-only source assets, re-encoded smaller)
    def webp(src, dst, width=None, q=82):
        im = Image.open(src).convert('RGBA')
        if width and im.width > width:
            im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
        im.save(dst, 'WEBP', quality=q, method=6)
        return os.path.getsize(dst)
    sizes['graffiti'] = webp(os.path.join(ROOT, 'assets', 'graffiti.webp'), os.path.join(OUT, 'graffiti.webp'), None, 90)
    for k in ('volt-light', 'volt-dark', 'lotus-light', 'lotus-dark'):
        sizes['paywall-' + k] = webp(os.path.join(ROOT, 'assets', 'paywall', f'paywall-{k}.png'), os.path.join(OUT, f'paywall-{k}.webp'), 660, 80)
    json.dump({'flavor': flavor, 'sizes': sizes, 'icons': icons}, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1)
    print(flavor, sum(sizes.values()) // 1024, 'KB total;', len(icons), 'icons')
    for k, v in sizes.items():
        print(f'  {k}: {v//1024} KB')


if __name__ == '__main__':
    main()
