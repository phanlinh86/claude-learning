# Builds JPEG contact boards from tests/visual/out → docs/reports/visual (called by capture.js).
# usage: python3 -I boards.py OUT REP
import sys, json, os
from PIL import Image, ImageDraw, ImageChops
out, rep = sys.argv[1], sys.argv[2]
def save(im, name, maxw=1200, q=72):
    if im.width > maxw: im = im.resize((maxw, int(im.height * maxw / im.width)), Image.LANCZOS)
    im.convert('RGB').save(os.path.join(rep, name + '.jpg'), quality=q, optimize=True)
def board(items, name, tw, cols, maxw=1200):
    if not items: return
    w0, h0 = items[0][1].size; th = int(tw * h0 / w0); rows = (len(items) + cols - 1) // cols
    s = Image.new('RGB', (cols * (tw + 6) + 6, rows * (th + 18) + 6), (20, 20, 28)); d = ImageDraw.Draw(s)
    for i, (n, im) in enumerate(items):
        x = 6 + (i % cols) * (tw + 6); y = 6 + (i // cols) * (th + 18)
        s.paste(im.resize((tw, th), Image.LANCZOS), (x, y + 14)); d.text((x, y), n, fill=(255, 255, 255))
    save(s, name, maxw)
def ld(n):
    f = os.path.join(out, n + '.png')
    return Image.open(f).convert('RGB') if os.path.exists(f) else None
meta = json.load(open(os.path.join(out, 'sheets.json'))) if os.path.exists(os.path.join(out, 'sheets.json')) else {'sheets': [], 'onion': []}
for s in meta['sheets']:
    ims = [Image.open(f).convert('RGB') for f in s['frames']]
    w, h = ims[0].size; tw = min(w, 200 if s['cols'] >= 6 else 300)
    board([(f"{s['name']} {int(i*s['dt']*1000)}ms", im) for i, im in enumerate(ims)], s['name'], tw, s['cols'], 1400)
# onion skin: per pixel keep the frame value farthest from the median background → one image of the whole path
for o in meta['onion']:
    ims = [Image.open(f).convert('RGB') for f in o['frames']]
    W, H = ims[0].size; px = [im.load() for im in ims]
    base = Image.new('RGB', (W, H)); bp = base.load()
    import statistics
    res = ims[0].copy(); rp = res.load()
    for y in range(0, H):
        for x in range(0, W):
            vals = [p[x, y] for p in px]
            med = tuple(sorted(v[c] for v in vals)[len(vals) // 2] for c in range(3))
            best, bd = med, 40
            for v in vals:
                dd = abs(v[0] - med[0]) + abs(v[1] - med[1]) + abs(v[2] - med[2])
                if dd > bd: best, bd = v, dd
            rp[x, y] = best
    res.save(os.path.join(out, o['name'] + '.png')); save(res, o['name'], 900, 80)
for v in ['d960', 'l844', 'p390', 'ipad']:
    names = ['title', 'how', 'settings', 'custom', 'start', 'play', 'pause', 'over']
    ims = [(f'{v} {n}', ld(f'{v}_{n}')) for n in names if ld(f'{v}_{n}')]
    if ims:
        land = ims[0][1].width > ims[0][1].height
        board(ims, f'screens_{v}', 360 if land else 220, 3 if land else 4, 1300)
    for z in range(4):
        lv = [(f'{v} level{z} {n}', ld(f'{v}_level{z}_{n}')) for n in ['banner', 'play', 'lineup'] if ld(f'{v}_level{z}_{n}')]
        if lv:
            land = lv[0][1].width > lv[0][1].height
            board(lv, f'floor{z}_{v}', 420 if land else 260, 3, 1400)
    ex = [(f'{v} {n}', ld(f'{v}_{n}')) for n in ['reel_gold_deep', 'reel_gold_shallow', 'banner_over_claw', 'custom_screen', 'custom_play', 'custom_toss', 'custom_reel', 'safe_play'] if ld(f'{v}_{n}')]
    if ex:
        land = ex[0][1].width > ex[0][1].height
        board(ex, f'extra_{v}', 420 if land else 240, 3 if land else 4, 1400)
    cl = [(f'{v} level{z} close', ld(f'{v}_level{z}_close')) for z in range(4) if ld(f'{v}_level{z}_close')]
    if cl: board(cl, f'close_{v}', 400, 2, 1000)
for z in range(4):
    cb = [(f'level{z} {k}', ld(f'd960_level{z}_lineup' + s)) for k, s in [('normal', ''), ('deutan', '_deutan'), ('protan', '_protan')] if ld(f'd960_level{z}_lineup' + s)]
    if cb: board(cb, f'cb_level{z}', 480, 3, 1500)
