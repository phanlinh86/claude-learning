"""Visual QA helpers for Sudoku Studio (PIL only).

  python3 tests/visual/sheets.py --make-pictures   # test PNGs for the Pictures screen (before capture.js pictures)
  python3 tests/visual/sheets.py                   # contact sheets + contrast / colour-blind report

Outputs go to tests/out/visual/ (sheets/*.png, readability.json).
"""
import glob, json, math, os, re, sys
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'tests', 'out', 'visual')
SHEETS = os.path.join(OUT, 'sheets')
os.makedirs(SHEETS, exist_ok=True)

try:
    FONT = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 18)
except Exception:
    FONT = ImageFont.load_default()


def make_pictures():
    d = os.path.join(OUT, 'pictures'); os.makedirs(d, exist_ok=True)
    # busy, saturated "photo": overlapping circles on a gradient
    w, h = 2400, 1600
    im = Image.new('RGB', (w, h)); px = ImageDraw.Draw(im)
    for y in range(h):
        px.line([(0, y), (w, y)], fill=(int(255 * y / h), 90, int(255 * (1 - y / h))))
    import random; rnd = random.Random(3)
    for _ in range(140):
        x, y, r = rnd.randrange(w), rnd.randrange(h), rnd.randrange(30, 220)
        px.ellipse([x - r, y - r, x + r, y + r], fill=(rnd.randrange(256), rnd.randrange(256), rnd.randrange(256)))
    im.save(os.path.join(d, 'busy.png'))
    # high-contrast stripes (worst case behind a translucent panel)
    im = Image.new('RGB', (1600, 1000), 'white'); px = ImageDraw.Draw(im)
    for x in range(0, 1600, 40):
        px.rectangle([x, 0, x + 19, 1000], fill='black')
    im.save(os.path.join(d, 'stripes.png'))
    # tall portrait photo (phone camera) — checks cover-cropping
    im = Image.new('RGB', (1200, 2600), (40, 120, 60)); px = ImageDraw.Draw(im)
    px.ellipse([200, 300, 1000, 1100], fill=(250, 220, 60))
    px.rectangle([0, 1900, 1200, 2600], fill=(30, 50, 140))
    px.text((40, 40), 'TOP', fill='white', font=FONT); px.text((40, 2540), 'BOTTOM', fill='white', font=FONT)
    im.save(os.path.join(d, 'portrait.png'))
    print('pictures written to', d)


def sheet(files, name, cols, cell_w, label=True, bg=(40, 40, 48)):
    files = [f for f in files if os.path.exists(f)]
    if not files:
        return
    ims = []
    for f in files:
        im = Image.open(f).convert('RGB')
        s = cell_w / im.width
        ims.append((os.path.basename(f), im.resize((cell_w, max(1, int(im.height * s))), Image.LANCZOS)))
    rows = math.ceil(len(ims) / cols)
    lh = 24 if label else 0
    rh = [max(im.height for _, im in ims[r * cols:(r + 1) * cols]) + lh + 8 for r in range(rows)]
    sh = Image.new('RGB', (cols * (cell_w + 8) + 8, sum(rh) + 8), bg)
    dr = ImageDraw.Draw(sh)
    y = 8
    for r in range(rows):
        for c, (n, im) in enumerate(ims[r * cols:(r + 1) * cols]):
            x = 8 + c * (cell_w + 8)
            if label:
                dr.text((x, y + 2), n.replace('.png', '')[:int(cell_w / 9)], fill=(230, 230, 230), font=FONT)
            sh.paste(im, (x, y + lh))
        y += rh[r]
    sh.save(os.path.join(SHEETS, name + '.png'))


# ---------- colour science ----------
def hex2rgb(h):
    h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def lin(c):
    c = c / 255; return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def lum(rgb):
    r, g, b = (lin(v) for v in rgb); return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a, b):
    la, lb = lum(a), lum(b); hi, lo = max(la, lb), min(la, lb); return (hi + 0.05) / (lo + 0.05)


# Machado et al. 2009, severity 1.0, applied in linear RGB
CVD = {
    'deutan': [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
    'protan': [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
}


def unlin(v):
    v = min(1, max(0, v)); return round(255 * (v * 12.92 if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055))


def simulate(rgb, kind):
    l = [lin(v) for v in rgb]; m = CVD[kind]
    return tuple(unlin(sum(m[i][j] * l[j] for j in range(3))) for i in range(3))


def to_lab(rgb):
    r, g, b = (lin(v) for v in rgb)
    x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047
    y = 0.2126 * r + 0.7152 * g + 0.0722 * b
    z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883
    f = lambda t: t ** (1 / 3) if t > 0.008856 else 7.787 * t + 16 / 116
    return 116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))


def de(a, b):
    return math.dist(to_lab(a), to_lab(b))


def readability():
    pal = json.load(open(os.path.join(ROOT, 'docs', 'art', 'palette.json')))
    rep = {}
    for t, p in pal.items():
        c = {k: hex2rgb(v) for k, v in p.items()}
        r = {}
        for fg in ['given', 'ink', 'conflict', 'uiMuted']:
            for bgk in ['board', 'peer', 'same', 'select', 'conflictTint', 'hint']:
                r[f'{fg}/{bgk}'] = round(contrast(c[fg], c[bgk]), 2)
        r['padText/padBg'] = round(contrast(c['padText'], c['padBg']), 2)
        r['padDone/board'] = round(contrast(c['padDone'], c['board']), 2)
        r['uiMuted/padBg(cnt)'] = round(contrast(c['uiMuted'], c['padBg']), 2)
        r['box/board'] = round(contrast(c['box'], c['board']), 2)
        r['grid/board'] = round(contrast(c['grid'], c['board']), 2)
        r['accent(sel ring)/select'] = round(contrast(c['accent'], c['select']), 2)
        r['padActiveText/accent(note hl)'] = round(contrast(c['padActiveText'], c['accent']), 2)
        # tint separation (CIE76 ΔE) normal and simulated
        pairs = [('select', 'peer'), ('select', 'same'), ('same', 'peer'), ('peer', 'board'), ('same', 'board'), ('conflictTint', 'peer'), ('conflictTint', 'same'), ('hint', 'board')]
        for vis in ['normal', 'deutan', 'protan']:
            for a, b in pairs:
                ca, cb = c[a], c[b]
                if vis != 'normal':
                    ca, cb = simulate(ca, vis), simulate(cb, vis)
                r[f'dE_{vis}_{a}-{b}'] = round(de(ca, cb), 1)
            if vis != 'normal':
                r[f'{vis}_conflict/board'] = round(contrast(simulate(c['conflict'], vis), simulate(c['board'], vis)), 2)
                r[f'{vis}_dE_conflict-given'] = round(de(simulate(c['conflict'], vis), simulate(c['given'], vis)), 1)
                r[f'{vis}_dE_conflict-ink'] = round(de(simulate(c['conflict'], vis), simulate(c['ink'], vis)), 1)
        rep[t] = r
    json.dump(rep, open(os.path.join(OUT, 'readability.json'), 'w'), indent=1)
    return rep


def cvd_image(src, dst, kind):
    im = Image.open(src).convert('RGB')
    if im.width > 900:
        im = im.resize((900, int(im.height * 900 / im.width)), Image.LANCZOS)
    m = CVD[kind]
    lut = [lin(v) for v in range(256)]
    inv = [0] * 4097
    for i in range(4097):
        inv[i] = unlin(i / 4096)
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            l = [lut[v] for v in px[x, y]]
            px[x, y] = tuple(inv[int(min(1, max(0, sum(m[i][j] * l[j] for j in range(3)))) * 4096)] for i in range(3))
    im.save(dst)


def main():
    B = os.path.join(OUT, 'boards'); S = os.path.join(OUT, 'screens'); A = os.path.join(OUT, 'anim'); P = os.path.join(OUT, 'pictures')
    vps = ['phone', 'phoneLand', 'ipad', 'ipadPro', 'desk720', 'desk1080']
    for vk in vps:
        sheet(sorted(glob.glob(f'{S}/{vk}_*.png')), f'screens_{vk}', 4 if vk in ('phone',) else 3, 300 if vk == 'phone' else 420)
    sizes = ['4_2x2', '6_3x2', '6_2x3', '8_4x2', '9_3x3', '10_5x2', '12_4x3', '15_5x3', '16_4x4']
    for vk in vps:
        for t in ['paper', 'sea', 'forest', 'night']:
            fs = [f'{B}/{vk}_{s}_{t}.png' for s in sizes]
            sheet(fs, f'boards_{vk}_{t}', 5 if vk == 'phone' else 3, 300 if vk == 'phone' else 460)
        sheet([f'{B}/{vk}_{s}_hint.png' for s in sizes], f'hint_{vk}', 5 if vk == 'phone' else 3, 300 if vk == 'phone' else 460)
    for vk in ['phone', 'ipad']:
        for s in sizes:
            sheet([f'{B}/crop_{vk}_{s}_{t}.png' for t in ['paper', 'sea', 'forest', 'night']], f'crop_{vk}_{s}', 4, 520, bg=(128, 128, 128))
    sheet(sorted(glob.glob(f'{B}/*_zoom.png')) + sorted(glob.glob(f'{B}/*_letters.png')), 'zoom_letters', 3, 420)
    for k in ['pop', 'shimmer', 'ripple']:
        sheet(sorted(glob.glob(f'{A}/{k}_*.png')), f'anim_{k}', 5, 300)
    sheet(sorted(glob.glob(f'{A}/confetti_*.png')), 'anim_confetti', 4, 400)
    sheet(sorted(glob.glob(f'{A}/xfade_*.png')), 'anim_xfade', 3, 400)
    sheet(sorted(glob.glob(f'{P}/*_slots.png')) + sorted(glob.glob(f'{P}/*_play_*.png')) + sorted(glob.glob(f'{P}/*_title_custom.png')), 'pictures', 4, 360)
    # colour-blind simulation of the decorated 9×9 and 16×16 crops (all themes)
    cv = []
    for s in ['9_3x3', '16_4x4']:
        for t in ['paper', 'night', 'forest']:
            src = f'{B}/crop_ipad_{s}_{t}.png'
            if not os.path.exists(src):
                continue
            for kind in ['deutan', 'protan']:
                dst = f'{OUT}/misc/cvd_{s}_{t}_{kind}.png'; cvd_image(src, dst, kind); cv.append(dst)
            cv.insert(len(cv) - 2, src)
    sheet(cv, 'cvd', 3, 420, bg=(128, 128, 128))
    rep = readability()
    print(json.dumps(rep, indent=1)[:200], '…')
    print('sheets in', SHEETS)


if __name__ == '__main__':
    if '--make-pictures' in sys.argv:
        make_pictures()
    else:
        main()
