#!/usr/bin/env python3
"""Environment art generator for Juni's Rooftop Serenade.

Writes (into game/assets/default/):
  levels/<season>/ground.svg    0 0 960 540, opaque top-down flat rooftop at night per season
                                (spring = blue-slate shingles, summer = honey wood deck,
                                 autumn = rust terracotta barrel tiles, winter = soft snow)
  levels/sea.svg                0 0 240 240, opaque, tiles in x and y (dark city roofs below)
  levels/palette.json           banner/accent/tint/tintAlpha/sea/hud per season
  props/maker.svg, props/maker_night.svg            0 0 240 200 (Grammo the sleepy gramophone)
  props/{jar,cube,bun}_<season>.svg
  particles/*.svg

100 % original geometry, Python stdlib only. Usage: python3 tools/art-environment/gen.py
The script checks the floor contract (floor covers ARENA + 20 px, flat surround at the
stage edges), the white-text contrast of banner/hud, and fails loudly if a change breaks it.
"""
import json
import math
import os
import random

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'game', 'assets', 'default'))

ZONES = ['spring', 'summer', 'autumn', 'winter']
SEA = '#2b2a45'          # shared surround colour: ground.svg edges == sea.svg base
SEA_SHADOW = '#222038'   # soft contact shadow of the roof slab on the surround
ARENA = (40, 92, 920, 512)          # x0, y0, x1, y1
MAKER_C = (480, 305)                # maker footprint circle centre
MAKER_R = 100
FLOOR = (18, 68, 942, 532)          # roof floor rect (ARENA + >= 20 px)
RIM = (6, 44, 954, 538)             # outer edge of the parapet (>= 2 px of flat surround left)
OLD_PARTICLES = ['mote', 'sandgrain', 'droplet', 'ripple', 'mist', 'steam', 'blossom', 'butterfly', 'sunmote']

# prop ground points (game/js/world.js LEVELS) - used to place soft light pools on the floor
PROP_POS = {
    'spring': [('jar', 170, 200), ('cube', 790, 190), ('bun', 230, 440)],
    'summer': [('jar', 150, 190), ('cube', 760, 196), ('jar', 820, 410), ('bun', 250, 430)],
    'autumn': [('jar', 130, 300), ('cube', 300, 190), ('cube', 820, 250), ('bun', 700, 440), ('bun', 260, 450)],
    'winter': [('cube', 180, 210), ('jar', 770, 200), ('bun', 150, 420), ('jar', 320, 440), ('cube', 800, 420)],
}


# ---------------------------------------------------------------- svg helpers
def f(v):
    s = ('%.1f' % v).rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def f2(v):
    s = ('%.2f' % v).rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def svg(w, h, body, defs=''):
    d = '<defs>%s</defs>' % defs if defs else ''
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" width="%d" height="%d">'
            '%s%s</svg>\n' % (w, h, w, h, d, ''.join(body)))


def write(rel, text):
    p = os.path.join(OUT, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'w', encoding='utf-8') as fh:
        fh.write(text)
    return len(text.encode('utf-8'))


def circle(x, y, r, fill, extra=''):
    return '<circle cx="%s" cy="%s" r="%s" fill="%s"%s/>' % (f2(x), f2(y), f2(r), fill, extra)


def ellipse(x, y, rx, ry, fill, extra=''):
    return '<ellipse cx="%s" cy="%s" rx="%s" ry="%s" fill="%s"%s/>' % (f2(x), f2(y), f2(rx), f2(ry), fill, extra)


def rect(x0, y0, x1, y1, r, fill, extra=''):
    return '<rect x="%s" y="%s" width="%s" height="%s" rx="%s" fill="%s"%s/>' % (
        f2(x0), f2(y0), f2(x1 - x0), f2(y1 - y0), f2(r), fill, extra)


def path(d, fill, extra=''):
    return '<path d="%s" fill="%s"%s/>' % (d, fill, extra)


def stroke(col, w, extra=''):
    return ' stroke="%s" stroke-width="%s" stroke-linejoin="round" stroke-linecap="round"%s' % (col, f2(w), extra)


def rad_grad(gid, stops, cx=0.5, cy=0.5, r=0.5):
    s = ''.join('<stop offset="%s" stop-color="%s" stop-opacity="%s"/>' % (f2(o), c, f2(a)) for o, c, a in stops)
    return '<radialGradient id="%s" cx="%s" cy="%s" r="%s">%s</radialGradient>' % (gid, f2(cx), f2(cy), f2(r), s)


def lin_grad(gid, stops, x1=0, y1=0, x2=0, y2=1):
    s = ''.join('<stop offset="%s" stop-color="%s" stop-opacity="%s"/>' % (f2(o), c, f2(a)) for o, c, a in stops)
    return '<linearGradient id="%s" x1="%s" y1="%s" x2="%s" y2="%s">%s</linearGradient>' % (
        gid, f2(x1), f2(y1), f2(x2), f2(y2), s)


def glow(gid, col, a0=0.8, a1=0.3):
    return rad_grad(gid, [(0, col, a0), (0.45, col, a1), (1, col, 0)])


def poly_d(pts, close=True):
    d = 'M' + 'L'.join('%s %s' % (f(x), f(y)) for x, y in pts)
    return d + ('Z' if close else '')


def smooth_d(pts):
    """Closed Catmull-Rom spline through pts as cubic beziers (compact, soft)."""
    n = len(pts)
    out = ['M%s %s' % (f(pts[0][0]), f(pts[0][1]))]
    for i in range(n):
        p0, p1, p2, p3 = pts[(i - 1) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        out.append('C%s %s %s %s %s %s' % (f(c1[0]), f(c1[1]), f(c2[0]), f(c2[1]), f(p2[0]), f(p2[1])))
    return ''.join(out) + 'Z'


def blob_d(cx, cy, rx, ry, rnd, n=9, jit=0.18):
    pts = []
    for i in range(n):
        a = 2 * math.pi * i / n
        k = 1 + rnd.uniform(-jit, jit)
        pts.append((cx + rx * k * math.cos(a), cy + ry * k * math.sin(a)))
    return smooth_d(pts)


def lumpy_d(cx, cy, rx, ry, n, bulge):
    """Scalloped closed outline (bush / leaf heap / flower-horn rim): n outward bumps."""
    pts = [(cx + rx * math.cos(2 * math.pi * i / n - math.pi / 2), cy + ry * math.sin(2 * math.pi * i / n - math.pi / 2))
           for i in range(n)]
    d = 'M%s %s' % (f(pts[0][0]), f(pts[0][1]))
    for i in range(n):
        a = 2 * math.pi * (i + 0.5) / n - math.pi / 2
        q = (cx + rx * (1 + bulge) * math.cos(a), cy + ry * (1 + bulge) * math.sin(a))
        p = pts[(i + 1) % n]
        d += 'Q%s %s %s %s' % (f(q[0]), f(q[1]), f(p[0]), f(p[1]))
    return d + 'Z'


def star4_d(cx, cy, r, w):
    """Thin four-point twinkle."""
    return ('M%s %sQ%s %s %s %sQ%s %s %s %sQ%s %s %s %sQ%s %s %s %sZ' % (
        f2(cx), f2(cy - r), f2(cx + w), f2(cy - w), f2(cx + r), f2(cy),
        f2(cx + w), f2(cy + w), f2(cx), f2(cy + r), f2(cx - w), f2(cy + w), f2(cx - r), f2(cy),
        f2(cx - w), f2(cy - w), f2(cx), f2(cy - r)))


def leaf_shape(cx, cy, ang, L, W):
    """Small pointed leaf (closed) from its stem point (cx,cy) along ang (deg)."""
    a = math.radians(ang)
    ux, uy = math.cos(a), math.sin(a)
    px, py = -uy, ux
    tx, ty = cx + ux * L, cy + uy * L
    m1 = (cx + ux * L * 0.45 + px * W, cy + uy * L * 0.45 + py * W)
    m2 = (cx + ux * L * 0.45 - px * W, cy + uy * L * 0.45 - py * W)
    return 'M%s %sQ%s %s %s %sQ%s %s %s %sZ' % (f(cx), f(cy), f(m1[0]), f(m1[1]), f(tx), f(ty),
                                               f(m2[0]), f(m2[1]), f(cx), f(cy))


# ---------------------------------------------------------------- floor helpers
def free(x, y, pad=0):
    """True when (x,y) is on the floor and clear of the maker footprint."""
    if math.hypot(x - MAKER_C[0], y - MAKER_C[1]) < MAKER_R + 22 + pad:
        return False
    return FLOOR[0] + 6 < x < FLOOR[2] - 6 and FLOOR[1] + 6 < y < FLOOR[3] - 6


def scatter(rnd, n, pad=0, tries=4000, x0=None, x1=None, y0=None, y1=None, minsep=0, avoid=()):
    out = []
    x0 = FLOOR[0] + 10 if x0 is None else x0
    x1 = FLOOR[2] - 10 if x1 is None else x1
    y0 = FLOOR[1] + 10 if y0 is None else y0
    y1 = FLOOR[3] - 10 if y1 is None else y1
    for _ in range(tries):
        if len(out) >= n:
            break
        x, y = rnd.uniform(x0, x1), rnd.uniform(y0, y1)
        if not free(x, y, pad):
            continue
        if any(math.hypot(x - a, y - b) < r for a, b, r in avoid):
            continue
        if minsep and any(math.hypot(x - a, y - b) < minsep for a, b in out):
            continue
        out.append((x, y))
    return out


def check_contract():
    fx0, fy0, fx1, fy1 = FLOOR
    ax0, ay0, ax1, ay1 = ARENA
    assert ax0 - fx0 >= 20 and ay0 - fy0 >= 20 and fx1 - ax1 >= 20 and fy1 - ay1 >= 20, 'floor too small'
    rx0, ry0, rx1, ry1 = RIM
    assert min(rx0, ry0, 960 - rx1, 540 - ry1) >= 2, 'rim touches the stage edge'
    assert rx0 < fx0 and ry0 < fy0 and rx1 > fx1 and ry1 > fy1, 'rim must surround the floor'


def floor_clip():
    fx0, fy0, fx1, fy1 = FLOOR
    return '<clipPath id="fl"><rect x="%d" y="%d" width="%d" height="%d" rx="8"/></clipPath>' % (
        fx0, fy0, fx1 - fx0, fy1 - fy0)


def frame(rim, rim_dk, rim_lt, inner, floor_fill, snow=False):
    """Surround + parapet (top surface, coping joints, inner face of the far wall) + floor base."""
    rx0, ry0, rx1, ry1 = RIM
    fx0, fy0, fx1, fy1 = FLOOR
    b = [path('M0 0H960V540H0Z', SEA)]
    b.append(rect(rx0, ry0 + 2, rx1, ry1, 10, SEA_SHADOW))
    b.append(rect(rx0 + 1, ry0, rx1 - 1, ry1 - 2, 10, rim, stroke(rim_dk, 2)))
    # coping joints on the parapet top
    j = ''.join('M%d %dV%d' % (x, ry0 + 3, 56) for x in range(54, 940, 64))
    j += ''.join('M%d %dH%d' % (rx0 + 2, y, fx0 - 2) for y in range(110, 520, 64))
    j += ''.join('M%d %dH%d' % (fx1 + 2, y, rx1 - 2) for y in range(110, 520, 64))
    b.append(path(j, 'none', stroke(rim_dk, 1.6, ' stroke-opacity="0.7"')))
    # light lip along the outer top edge
    b.append(path('M%d %dH%d' % (rx0 + 12, ry0 + 3, rx1 - 12), 'none', stroke(rim_lt, 2.4, ' stroke-opacity="0.85"')))
    if snow:
        x0s, x1s = rx0 + 4, rx1 - 4
        n = 24
        step = (x1s - x0s) / float(n)
        sn = 'M%d %d' % (x0s, ry0 + 9)
        for i in range(n):
            x = x0s + i * step
            sn += 'Q%s %d %s %d' % (f(x + step / 2), ry0 + (2 if i % 2 else 4), f(x + step), ry0 + 9)
        sn += 'L%d %dQ%d %d %d %dZ' % (x1s, 56, 480, 53, x0s, 56)
        b.append(path(sn, '#dfe6f2'))
        b.append(path('M%d %dH%d' % (x0s + 6, ry0 + 8, x1s - 6), 'none', stroke('#f6f9fd', 2.2)))
        side = ''
        for xa in (rx0 + 3, fx1 + 1):
            side += 'M%d %d' % (xa, ry0 + 10)
            for y in range(ry0 + 10, ry1 - 14, 30):
                side += 'Q%d %d %d %d' % (xa + (5 if (y // 30) % 2 else 2), y + 15, xa, y + 30)
            side += 'H%dV%dZ' % (xa + 8, ry0 + 10)
        b.append(path(side, '#cfd8e8', ' opacity="0.9"'))
    # inner face of the far parapet (we look at it from the top-front)
    b.append(rect(rx0 + 9, 56, rx1 - 9, fy0 + 6, 3, inner))
    b.append(path('M%d %dH%d' % (rx0 + 12, 57, rx1 - 12), 'none', stroke(rim_dk, 1.6, ' stroke-opacity="0.8"')))
    b.append(rect(fx0, fy0, fx1, fy1, 8, floor_fill))
    return b


def floor_inner_shadow(col, op):
    fx0, fy0, fx1, fy1 = FLOOR
    out = [rect(fx0 + 1, fy0 + 1, fx1 - 1, fy1 - 1, 8, 'none', stroke(col, 4, ' stroke-opacity="%s"' % f2(op)))]
    # the far wall throws a soft band of shade onto the floor
    out.append(rect(fx0 + 2, fy0, fx1 - 2, fy0 + 10, 4, col, ' opacity="%s"' % f2(op * 0.6)))
    return out


def moon_wash(gid, col, a):
    return (rad_grad(gid, [(0, col, a), (0.6, col, a * 0.5), (1, col, 0)]),
            ellipse(480, 300, 500, 270, 'url(#%s)' % gid))


def pad_disc(fill, ring, ring_lt, r=MAKER_R + 14):
    """Plain round pad under Grammo (flat, no texture) so the footprint looks intended."""
    cx, cy = MAKER_C[0], MAKER_C[1] + 6
    return [circle(cx, cy, r + 5, ring, ' opacity="0.8"'),
            circle(cx, cy, r, fill),
            path('M%s %sA%s %s 0 0 1 %s %s' % (f(cx - r + 4), f(cy - 6), f(r - 4), f(r - 4), f(cx + r - 4), f(cy - 6)),
                 'none', stroke(ring_lt, 2, ' stroke-opacity="0.6"'))]


def light_pool(gid, col, a=0.22):
    return rad_grad(gid, [(0, col, a), (0.5, col, a * 0.45), (1, col, 0)])


# ---------------------------------------------------------------- season grounds
def ground_spring():
    """Blossom Rooftops: cool blue-slate shingles, moss along seams, a few fallen petals."""
    rnd = random.Random('frn-spring')
    fx0, fy0, fx1, fy1 = FLOOR
    base = '#4e5a73'
    defs = floor_clip()
    b = frame('#3b4357', '#282e3f', '#5d6780', '#343b4e', base)
    c = ['<g clip-path="url(#fl)">']
    # shingle rows: alternating tone shingles, row lines and staggered seams
    H, W = 26, 52
    alt_l, alt_d, seams, rows, lips = '', '', '', '', ''
    for r in range(0, 19):
        y = fy0 + r * H
        off = (W // 2) * (r % 2)
        for k in range(-1, 20):
            x = fx0 + k * W - off
            v = rnd.random()
            if v < 0.16:
                alt_l += 'M%d %dh%dv%dh-%dZ' % (x, y, W, H, W)
            elif v < 0.32:
                alt_d += 'M%d %dh%dv%dh-%dZ' % (x, y, W, H, W)
            seams += 'M%d %dv%d' % (x, y + 2, H - 4)
        rows += 'M%d %dH%d' % (fx0, y + H, fx1)
        lips += 'M%d %dH%d' % (fx0, y + H + 2, fx1)
    c.append(path(alt_l, '#53607a'))
    c.append(path(alt_d, '#4a556d'))
    c.append(path(rows, 'none', ' stroke="#434d64" stroke-width="2.2"'))
    c.append(path(lips, 'none', ' stroke="#57647e" stroke-width="1.2" stroke-opacity="0.8"'))
    c.append(path(seams, 'none', ' stroke="#454f66" stroke-width="1.8"'))
    d1, wash = moon_wash('mw', '#6a7896', 0.32)
    defs += d1
    c.append(wash)
    # soft moss patches hugging the parapet and corners (sage, low contrast)
    moss = ''
    for x, y, rx, ry in ((60, 80, 40, 9), (300, 78, 50, 8), (690, 79, 44, 8), (930, 160, 10, 30),
                         (28, 330, 10, 36), (932, 400, 10, 30), (110, 524, 56, 8), (560, 525, 64, 7),
                         (850, 522, 50, 8), (360, 210, 18, 6), (640, 470, 22, 6), (740, 300, 16, 5)):
        moss += blob_d(x, y, rx, ry, rnd, 9, 0.25)
    c.append(path(moss, '#55665c', ' opacity="0.7"'))
    dots = ''.join('M%s %sa1.6 1.6 0 1 0 0.1 0Z' % (f(x), f(y))
                   for x, y in scatter(rnd, 40, x0=30, x1=930, y0=80, y1=525))
    c.append(path(dots, '#627361', ' opacity="0.7"'))
    # a few fallen blossom petals (small, dusty pink, never note-shaped)
    pet = ''
    for x, y in scatter(rnd, 26, pad=10, minsep=40):
        a = rnd.uniform(0, 360)
        pet += leaf_shape(x, y, a, 7, 3)
    c.append(path(pet, '#b896a8', ' opacity="0.75"'))
    c.append('</g>')
    b += c
    b += pad_disc('#55627a', '#434d64', '#6a7894')
    b += floor_inner_shadow('#2c3344', 0.4)
    return svg(960, 540, b, defs)


def ground_summer():
    """Lantern Terrace: warm honey-brown deck boards, a faded round rug under Grammo, lamp glow."""
    rnd = random.Random('frn-summer')
    fx0, fy0, fx1, fy1 = FLOOR
    base = '#7b5d43'
    defs = floor_clip()
    b = frame('#5c432f', '#3c2b1d', '#7c5f45', '#4a3524', base)
    c = ['<g clip-path="url(#fl)">']
    BH = 22
    alt, seams, lines, hl, nails = '', '', '', '', ''
    for r in range(0, 22):
        y = fy0 + r * BH
        if r % 2:
            alt += 'M%d %dH%dv%dH%dZ' % (fx0, y, fx1, BH, fx0)
        x = fx0 + rnd.uniform(-120, 0)
        while x < fx1:
            L = rnd.uniform(150, 260)
            x += L
            if fx0 < x < fx1:
                seams += 'M%s %dv%d' % (f(x), y + 1, BH - 2)
                nails += 'M%s %sa1.3 1.3 0 1 0 0.1 0ZM%s %sa1.3 1.3 0 1 0 0.1 0Z' % (
                    f(x - 5), f(y + 6), f(x - 5), f(y + BH - 6))
        lines += 'M%d %dH%d' % (fx0, y + BH, fx1)
        hl += 'M%d %dH%d' % (fx0, y + 2, fx1)
    c.append(path(alt, '#77593f'))
    c.append(path(hl, 'none', ' stroke="#86684c" stroke-width="1.4" stroke-opacity="0.7"'))
    c.append(path(lines, 'none', ' stroke="#5f4631" stroke-width="2.4"'))
    c.append(path(seams, 'none', ' stroke="#634934" stroke-width="2"'))
    c.append(path(nails, '#5a4230', ' opacity="0.8"'))
    # faint wood grain streaks
    grain = ''
    for x, y in scatter(rnd, 60, x0=24, x1=936, y0=74, y1=528):
        y = fy0 + int((y - fy0) / BH) * BH + rnd.uniform(7, 15)
        grain += 'M%s %sq%s %s %s 0' % (f(x), f(y), f(rnd.uniform(15, 30)), f(rnd.uniform(-2, 2)), f(rnd.uniform(40, 70)))
    c.append(path(grain, 'none', stroke('#6e523a', 1.4, ' stroke-opacity="0.7"')))
    d1, wash = moon_wash('mw', '#8f7256', 0.35)
    defs += d1
    c.append(wash)
    # warm light pools under the string-light posts (jar) and the crate lantern (cube)
    defs += light_pool('lp', '#f0c27a', 0.24)
    for k, x, y in PROP_POS['summer']:
        if k in ('jar', 'cube'):
            c.append(ellipse(x, y - 4, 130, 84, 'url(#lp)'))
    c.append('</g>')
    b += c
    # the faded round rug Grammo stands on (flat, plain middle)
    cx, cy = MAKER_C[0], MAKER_C[1] + 8
    b.append(ellipse(cx, cy + 3, 168, 126, '#4e3a2c', ' opacity="0.35"'))
    b.append(ellipse(cx, cy, 166, 124, '#6b5458'))
    b.append(ellipse(cx, cy, 152, 111, 'none', stroke('#806468', 7)))
    b.append(ellipse(cx, cy, 136, 98, '#71595c'))
    b.append(ellipse(cx, cy, 136, 98, 'none', stroke('#5f4a4d', 2)))
    fr = ''
    for a in [math.radians(d) for d in range(-28, 30, 7)] + [math.radians(d) for d in range(152, 210, 7)]:
        x, y = cx + 166 * math.cos(a), cy + 124 * math.sin(a)
        fr += 'M%s %sl%s 0' % (f(x), f(y), f(7 if math.cos(a) > 0 else -7))
    b.append(path(fr, 'none', stroke('#7e6660', 2, ' stroke-opacity="0.8"')))
    b += floor_inner_shadow('#3a2a1c', 0.42)
    return svg(960, 540, b, defs)


def ground_autumn():
    """Windy Chimneys: muted rust terracotta barrel tiles, a few scattered leaves."""
    rnd = random.Random('frn-autumn')
    fx0, fy0, fx1, fy1 = FLOOR
    base = '#84503f'
    defs = floor_clip()
    b = frame('#62382d', '#43231b', '#83503f', '#512d24', base)
    c = ['<g clip-path="url(#fl)">']
    RH, TW = 24, 38
    dk, lt, sh = '', '', ''
    for r in range(0, 20):
        y = fy0 + 4 + r * RH
        off = (TW // 2) * (r % 2)
        x = fx0 - TW - off
        dk += 'M%d %d' % (x, y + RH)
        lt += 'M%d %d' % (x, y + RH - 3)
        while x < fx1 + TW:
            dk += 'q%d %d %d 0' % (TW // 2, -14, TW)
            lt += 'q%d %d %d 0' % (TW // 2, -13, TW)
            sh += 'M%d %dq%d %d %d 0v4q%d %d %d 0Z' % (x + TW // 2, y + RH - 7, TW // 4, -6, TW // 2,
                                                      -TW // 4, 4, -TW // 2)
            x += TW
    c.append(path(sh, '#7a4838', ' opacity="0.8"'))
    c.append(path(lt, 'none', stroke('#93604b', 1.6, ' stroke-opacity="0.75"')))
    c.append(path(dk, 'none', stroke('#6c3f31', 2.2)))
    d1, wash = moon_wash('mw', '#9a6a58', 0.3)
    defs += d1
    c.append(wash)
    # scattered fallen leaves (muted amber/brown, small)
    for col, n in (('#a46a3c', 14), ('#93583a', 12), ('#ad7d4a', 8)):
        lf = ''
        for x, y in scatter(rnd, n, pad=8, minsep=30):
            lf += leaf_shape(x, y, rnd.uniform(0, 360), 11, 4.2)
        c.append(path(lf, col, ' opacity="0.8"'))
    # wind streaks (very faint) - it is the windy season
    ws = ''
    for x, y in scatter(rnd, 10, pad=20, minsep=120):
        ws += 'M%s %sq30 -6 60 0t60 0' % (f(x - 60), f(y))
    c.append(path(ws, 'none', stroke('#9a6652', 2, ' stroke-opacity="0.45"')))
    c.append('</g>')
    b += c
    b += pad_disc('#8a5542', '#6c3f31', '#a06a55')
    b += floor_inner_shadow('#3e2018', 0.42)
    return svg(960, 540, b, defs)


def ground_winter():
    """Snowy Skyline: soft pale snow at night, gentle drifts, warm window glow spilling near the rim."""
    rnd = random.Random('frn-winter')
    fx0, fy0, fx1, fy1 = FLOOR
    base = '#a9b6cd'
    defs = floor_clip()
    b = frame('#626a86', '#444a62', '#8a92ac', '#565d78', base, snow=True)
    c = ['<g clip-path="url(#fl)">']
    d1, wash = moon_wash('mw', '#bcc7dc', 0.7)
    defs += d1
    c.append(wash)
    # gentle drifts: lit crest + soft blue shade below, wide and low contrast
    for y0, amp, ph, x0, x1 in ((120, 10, 0.4, 0, 960), (205, 8, 2.1, 0, 300), (215, 8, 1.0, 660, 960),
                                (470, 10, 4.0, 0, 360), (480, 9, 1.3, 610, 960), (390, 7, 3.0, 0, 200),
                                (380, 7, 0.7, 790, 960)):
        pts = []
        x = x0
        while x <= x1:
            pts.append((x, y0 + amp * math.sin(x / 90.0 + ph) + 4 * math.sin(x / 37.0 + ph * 2)))
            x += 30
        line = 'M' + 'L'.join('%s %s' % (f(x), f(y)) for x, y in pts)
        shade = line + 'L%s %sL%s %sZ' % (f(pts[-1][0]), f(pts[-1][1] + 16), f(pts[0][0]), f(pts[0][1] + 16))
        c.append(path(shade, '#97a5c0', ' opacity="0.75"'))
        c.append(path(line, 'none', stroke('#c8d2e4', 3.4, ' stroke-opacity="0.95"')))
    # warm window-glow patches spilling up past the parapet
    defs += light_pool('wg', '#f2c880', 0.45)
    for x, y, rx in ((130, 84, 90), (420, 80, 70), (760, 82, 96), (30, 300, 60), (930, 250, 60), (250, 524, 90),
                     (690, 526, 80)):
        c.append(ellipse(x, y, rx, rx * 0.55, 'url(#wg)'))
    # skylight glow around the glowing skylights (cube)
    defs += light_pool('sk', '#f4d49a', 0.3)
    for k, x, y in PROP_POS['winter']:
        if k == 'cube':
            c.append(ellipse(x, y - 14, 92, 58, 'url(#sk)'))
    # footprints-free snow sparkle specks (tiny, sparse)
    sp = ''.join('M%s %sa1.2 1.2 0 1 0 0.1 0Z' % (f(x), f(y)) for x, y in scatter(rnd, 70, pad=4, minsep=20))
    c.append(path(sp, '#eef3fb', ' opacity="0.85"'))
    sp = ''.join('M%s %sa1.4 1.4 0 1 0 0.1 0Z' % (f(x), f(y)) for x, y in scatter(rnd, 40, pad=4, minsep=26))
    c.append(path(sp, '#94a2bc', ' opacity="0.7"'))
    # a few soft footprint-free mounds (flat ovals, shade only)
    md = ''
    for x, y in scatter(rnd, 9, pad=30, minsep=150):
        md += blob_d(x, y, rnd.uniform(26, 44), rnd.uniform(9, 14), rnd, 8, 0.15)
    c.append(path(md, '#bac5d9', ' opacity="0.6"'))
    c.append('</g>')
    b += c
    b += pad_disc('#b2bed3', '#a2afc6', '#c8d2e4')
    b += floor_inner_shadow('#7d88a4', 0.45)
    return svg(960, 540, b, defs)


GROUNDS = {'spring': ground_spring, 'summer': ground_summer, 'autumn': ground_autumn, 'winter': ground_winter}


# ---------------------------------------------------------------- surround tile
def sea_svg():
    """Dark blue-violet city roofs far below, a few tiny warm windows. 240 px, tiles in x and y:
    every shape is drawn at all 9 wrap offsets, so whatever crosses an edge re-enters opposite."""
    rnd = random.Random('frn-sea')
    T = 240
    shapes = []
    # (x, y, w, h, tone) roof blocks laid on a loose grid; front face band below each block
    tones = ['#31304d', '#2e2d49', '#343251', '#2f2e4b']
    grid = [(0, 0), (80, 0), (160, 0), (40, 80), (120, 80), (200, 80), (0, 160), (80, 160), (160, 160)]
    for gx, gy in grid:
        w = rnd.uniform(44, 70)
        h = rnd.uniform(34, 56)
        x = gx + rnd.uniform(2, 76 - w) if w < 72 else gx + 2
        y = gy + rnd.uniform(2, 64 - h)
        tone = rnd.choice(tones)
        sh = []
        # front wall (darker) with tiny windows
        sh.append(rect(x, y + h, x + w, y + h + 14, 1.5, '#262540'))
        for wx in range(int(x + 5), int(x + w - 6), 9):
            for wy in (y + h + 3, y + h + 8.5):
                if rnd.random() < 0.18:
                    sh.append(rect(wx, wy, wx + 4, wy + 3.4, 0.6, '#e8b968', ' opacity="0.8"'))
                elif rnd.random() < 0.5:
                    sh.append(rect(wx, wy, wx + 4, wy + 3.4, 0.6, '#3a3858'))
        # roof top + one-step shade + rim highlight
        sh.append(rect(x, y, x + w, y + h, 2, tone, stroke('#262540', 1.4)))
        sh.append(rect(x + w - 8, y + 2, x + w - 1.5, y + h - 1.5, 1.5, '#2a2942'))
        sh.append(path('M%s %sH%s' % (f(x + 3), f(y + 2.5), f(x + w - 10)), 'none', stroke('#3d3b5e', 1.4)))
        v = rnd.random()
        if v < 0.4:   # little chimney
            cx, cy = x + rnd.uniform(10, w - 22), y + rnd.uniform(8, h - 20)
            sh.append(rect(cx, cy, cx + 9, cy + 11, 1, '#3d3a5c', stroke('#24233a', 1.2)))
            sh.append(rect(cx + 1.5, cy + 1.5, cx + 7.5, cy + 4, 0.8, '#1f1e33'))
        elif v < 0.7:  # water tank / round vent
            sh.append(circle(x + w * 0.35, y + h * 0.45, 6, '#3b3958', stroke('#24233a', 1.2)))
        else:          # skylight with a dim warm glow
            sx, sy = x + w * 0.25, y + h * 0.3
            sh.append(rect(sx, sy, sx + 14, sy + 9, 1, '#4a4252', stroke('#24233a', 1.2)))
            sh.append(rect(sx + 2, sy + 2, sx + 12, sy + 7, 0.5, '#b88e5a', ' opacity="0.55"'))
        shapes.append((x - 2, y - 2, x + w + 2, y + h + 16, ''.join(sh)))
    body = [path('M0 0H240V240H0Z', SEA)]
    # faint street lights glinting in the gaps
    lamps = [(rnd.uniform(0, T), rnd.uniform(0, T)) for _ in range(5)]
    shapes += [(x - 2, y - 2, x + 2, y + 2, circle(x, y, 1.3, '#d9a95e', ' opacity="0.6"')) for x, y in lamps]
    for x0, y0, x1, y1, content in shapes:
        for dy in (-T, 0, T):
            for dx in (-T, 0, T):
                if x1 + dx < 0 or x0 + dx > T or y1 + dy < 0 or y0 + dy > T:
                    continue
                body.append(content if dx == 0 and dy == 0 else
                            '<g transform="translate(%d %d)">%s</g>' % (dx, dy, content))
    return svg(T, T, body)


# ---------------------------------------------------------------- Grammo the gramophone
BRASS, BRASS_DK, BRASS_LT, BRASS_OL = '#c39a55', '#a17a3e', '#e6c88a', '#6e4e24'
WOOD, WOOD_DK, WOOD_LT, WOOD_OL = '#8c5a3a', '#734528', '#ab7652', '#4a2a18'


def horn_parts(sw):
    """Brass flower horn rising from the back of the box; mouth ellipse centred at (120,49)."""
    out = []
    cx, my, rx, ry = 120, 49, 64, 18
    body = ('M115 112C115 86 114 74 104 66C94 58 74 54 %s %s L%s %s C166 54 146 58 136 66C126 74 125 86 125 112Z' % (
        f(cx - rx + 2), f(my + 2), f(cx + rx - 2), f(my + 2)))
    out.append(path(body, BRASS, stroke(BRASS_OL, sw)))
    out.append(path('M121 112C121 86 122 76 130 68C140 60 160 56 %s %s L%s %s C150 62 132 74 124 112Z' % (
        f(cx + rx - 4), f(my + 4), f(cx + 40), f(my + 12)), BRASS_DK))
    out.append(path('M118 104C118 84 116 74 106 68C98 62 86 60 74 58', 'none', stroke(BRASS_LT, 3, ' stroke-opacity="0.9"')))
    # petal seams on the front of the bell
    seams = ''
    for k in (-0.62, -0.25, 0.25, 0.62):
        x = cx + rx * k
        y = my + ry * math.sqrt(1 - k * k)
        seams += 'M%s %sQ%s %s %s %s' % (f(x), f(y), f(cx + rx * k * 0.3), f(my + 18), f(cx + k * 6), f(84))
    out.append(path(seams, 'none', stroke(BRASS_OL, 2, ' stroke-opacity="0.55"')))
    # scalloped flower rim + dark inside
    out.append(path(lumpy_d(cx, my, rx, ry, 10, 0.07), BRASS_LT, stroke(BRASS_OL, sw)))
    out.append(ellipse(cx, my + 1.5, rx - 11, ry - 6, '#5c3c20', stroke(BRASS_DK, 2.4)))
    out.append(ellipse(cx, my + 4, 24, 6.5, '#3e2614'))
    out.append(ellipse(cx, my + 5, 8, 2.4, '#2a180c'))
    out.append(path('M%s %sQ%s %s %s %s' % (f(cx - rx + 12), f(my - 6), f(cx - 30), f(my - ry + 2), f(cx + 4), f(my - ry)),
                    'none', stroke('#f6e2b4', 2.4, ' stroke-opacity="0.9"')))
    return out


def maker_svg(night):
    sw = 4.2   # ~3.8 px at the 0.9 drawn scale
    face = '#3a2218'
    defs = glow('fl', '#ffe0a0', 0.85, 0.3)
    b = []
    # little rug (muted plum, fringe) + soft contact shadow
    b.append(ellipse(120, 184, 106, 15, '#2a2236', ' opacity="0.28"'))
    b.append(ellipse(120, 181, 102, 14, '#5d4868', stroke('#3e2e48', 3)))
    b.append(ellipse(120, 181, 86, 10, 'none', stroke('#7d6688', 2.6)))
    b.append(ellipse(120, 181, 64, 6.5, '#665070'))
    b.append(path('M18 177l-7 -1M17 182h-8M18 187l-7 1M222 177l7 -1M223 182h8M222 187l7 1', 'none',
                  stroke('#8e7a90', 2)))
    # the horn sits behind the box top (drawn first)
    b += horn_parts(sw)
    # wooden box: top face (y 100..122) + front face (y 122..172) + feet
    for x in (64, 176):
        b.append(ellipse(x, 174, 9, 5, WOOD_DK, stroke(WOOD_OL, 3)))
    b.append(path('M52 122H188V166Q188 174 180 174H60Q52 174 52 166Z', WOOD, stroke(WOOD_OL, sw)))
    b.append(path('M168 124H185V166Q185 171 180 171H168Z', WOOD_DK))
    b.append(rect(64, 132, 176, 166, 5, 'none', stroke(WOOD_DK, 2.4)))
    b.append(path('M58 128V160', 'none', stroke(WOOD_LT, 2.6, ' stroke-opacity="0.9"')))
    # brass corner caps
    for x, y in ((56, 126), (184, 126), (56, 170), (184, 170)):
        b.append(circle(x, y, 3.2, BRASS, stroke(BRASS_OL, 1.6)))
    b.append(rect(48, 98, 192, 124, 7, WOOD_LT, stroke(WOOD_OL, sw)))
    b.append(path('M56 103H184', 'none', stroke('#c48e68', 2.2, ' stroke-opacity="0.9"')))
    # horn neck collar entering the box, then the record on top
    b.append(ellipse(120, 107, 10, 4, BRASS, stroke(BRASS_OL, 2.4)))
    b.append(ellipse(114, 113, 46, 8.5, '#2e2633', stroke('#1c1620', 2.4)))
    b.append(ellipse(114, 113, 34, 6, 'none', stroke('#463c4e', 1.6)))
    b.append(ellipse(114, 113, 12, 2.8, '#b05a4e', stroke('#7a3a32', 1.2)))
    b.append(path('M88 110q12 -4 26 -4', 'none', stroke('#5a5066', 1.6)))
    # tone arm
    b.append(path('M172 104Q166 112 146 114', 'none', stroke(BRASS_OL, 5)))
    b.append(path('M172 104Q166 112 146 114', 'none', stroke(BRASS, 2.4)))
    b.append(circle(172, 104, 4.2, BRASS, stroke(BRASS_OL, 2)))
    b.append(rect(140, 111, 149, 117, 1.5, BRASS_LT, stroke(BRASS_OL, 1.6)))
    # crank on the right side
    b.append(path('M188 146H200V134', 'none', stroke(WOOD_OL, 6)))
    b.append(path('M188 146H200V134', 'none', stroke(BRASS, 2.6)))
    b.append(ellipse(200, 130, 4, 6, WOOD_DK, stroke(WOOD_OL, 2.2)))
    # sleepy happy face on the front
    for ex in (96, 144):
        b.append(path('M%s 145Q%s 154 %s 145' % (f(ex - 11), f(ex), f(ex + 11)), 'none', stroke(face, 4.2)))
        b.append(path('M%s 147l-3 2.5M%s 147l3 2.5' % (f(ex - 10), f(ex + 10)), 'none', stroke(face, 2)))
    for cx in (78, 162):
        b.append(ellipse(cx, 157, 10, 6, '#e48f8a', ' opacity="0.85"'))
        b.append(circle(cx - 3, 155, 1.7, '#ffffff', ' opacity="0.7"'))
    b.append(path('M110 157Q120 166 130 157', 'none', stroke(face, 3.6)))
    if night:
        # snow caps: box top corners (with drips on the front edge) + the horn rim
        snow, snow_dk, snow_ol = '#f4f7fc', '#cdd8ea', '#8a9ab8'
        b.append(path('M46 106Q46 96 58 95Q70 92 80 96Q88 96 90 102Q88 110 80 108Q76 116 70 112Q66 122 60 116'
                      'Q54 124 50 116Q44 114 46 106Z', snow, stroke(snow_ol, 2.6)))
        b.append(path('M150 102Q154 94 168 94Q182 92 192 98Q196 106 192 114Q186 124 182 116Q176 122 172 112'
                      'Q164 116 160 110Q150 112 150 102Z', snow, stroke(snow_ol, 2.6)))
        b.append(path('M54 110Q60 114 66 110M162 108Q170 112 178 108', 'none', stroke(snow_dk, 2)))
        rim = ('M58 44Q60 30 84 30Q100 24 120 27Q142 24 158 30Q182 30 182 44Q172 38 160 40Q150 34 138 38'
               'Q128 32 120 36Q110 32 100 38Q90 34 80 40Q68 38 58 44Z')
        b.append(path(rim, snow, stroke(snow_ol, 2.4)))
        b.append(path('M56 58Q64 66 74 62Q80 70 88 64', snow, stroke(snow_ol, 2.2)))
        b.append(path('M152 64Q160 70 166 62Q176 66 184 58', snow, stroke(snow_ol, 2.2)))
        # fairy lights draped across the box front and up the horn
        wire = 'M50 124Q85 140 120 132Q155 140 190 124'
        b.append(path(wire, 'none', stroke('#3e4a3a', 1.6)))
        wire2 = 'M114 106C114 88 112 76 103 68C95 62 84 60 72 58'
        b.append(path(wire2, 'none', stroke('#3e4a3a', 1.4)))
        bulbs = [(60, 129, '#ffe08a'), (78, 134.5, '#ffb8a0'), (98, 135, '#bfe0ff'), (120, 132, '#ffe08a'),
                 (142, 135, '#ffb8a0'), (162, 134.5, '#bfe0ff'), (180, 129, '#ffe08a'),
                 (113.5, 88, '#ffb8a0'), (106, 70, '#ffe08a'), (90, 61, '#bfe0ff')]
        for x, y, col in bulbs:
            b.append(circle(x, y + 2.5, 8, 'url(#fl)'))
        for x, y, col in bulbs:
            b.append(ellipse(x, y + 2.6, 2.6, 3.4, col, stroke('#7a5a3a', 1.2)))
            b.append(circle(x - 0.8, y + 1.6, 0.9, '#ffffff'))
    return svg(240, 200, b, defs)


# ---------------------------------------------------------------- props
def shadow(cx, cy, rx, ry):
    return ellipse(cx, cy, rx, ry, '#1a1628', ' opacity="0.28"')


def box(x0, x1, ytop, yfront, ybot, top, front, side_dk, ol, sw, r=6):
    """3/4 block: top face (ytop..yfront) + front face (yfront..ybot)."""
    out = [path('M%s %sH%sV%sQ%s %s %s %sH%sQ%s %s %s %sZ' % (
        f(x0), f(yfront), f(x1), f(ybot - r), f(x1), f(ybot), f(x1 - r), f(ybot), f(x0 + r), f(x0), f(ybot),
        f(x0), f(ybot - r)), front, stroke(ol, sw))]
    out.append(path('M%s %sH%sV%sQ%s %s %s %sZ' % (f(x1 - 14), f(yfront + 2), f(x1 - 2), f(ybot - r), f(x1 - 2),
                                                   f(ybot - 2), f(x1 - r - 2), f(ybot - 2)), side_dk))
    out.append(rect(x0, ytop, x1, yfront, r, top, stroke(ol, sw)))
    return out


def chimney(snowy):
    sw = 4.6
    brick, brick_dk, mortar, ol = ('#7e4c44', '#683c36', '#9a6a5e', '#3e2220') if snowy else \
        ('#6e4038', '#5a322c', '#8c5e52', '#36201c')
    stone, stone_dk, stone_ol = '#8f8a8c', '#76717a', '#45404a'
    b = []
    b.append(path('M34 36H86V140Q86 146 80 146H40Q34 146 34 140Z', brick, stroke(ol, sw)))
    b.append(path('M72 38H84V140Q84 143 80 143H72Z', brick_dk))
    m = ''.join('M36 %dH84' % y for y in range(50, 144, 12))
    for i, y in enumerate(range(38, 140, 12)):
        for x in ((48, 72) if i % 2 else (40, 60, 80)):
            m += 'M%d %dv12' % (x, y)
    b.append(path(m, 'none', stroke(mortar, 1.8, ' stroke-opacity="0.85"')))
    b.append(path('M39 44V136', 'none', stroke('#9c6a5c' if snowy else '#8a584c', 2.4)))
    # stone cap (top face + lip) with the dark flue
    b.append(rect(28, 26, 92, 40, 3, stone_dk, stroke(stone_ol, 3.6)))
    b.append(rect(28, 14, 92, 30, 4, stone, stroke(stone_ol, 3.6)))
    b.append(rect(40, 17.5, 80, 26.5, 2, '#2a2226', stroke('#1c1618', 1.6)))
    b.append(path('M32 17H58', 'none', stroke('#b4aeb2', 2)))
    if snowy:
        snow, snow_ol, snow_dk = '#f4f7fc', '#8a9ab8', '#cdd8ea'
        b.append(path('M24 22Q24 8 40 9Q50 4 62 8Q76 3 88 9Q98 12 96 24Q96 30 90 30Q88 38 82 34Q78 40 72 34'
                      'H46Q42 40 38 33Q30 36 28 30Q22 28 24 22Z', snow, stroke(snow_ol, 2.8)))
        b.append(path('M42 14Q50 11 58 14', 'none', stroke('#ffffff', 2.2)))
        b.append(path('M30 28Q40 30 50 28M70 30Q80 31 90 27', 'none', stroke(snow_dk, 1.8)))
        # snow drift at the foot
        b.append(path('M20 148Q22 134 36 136Q44 130 54 136Q66 130 76 136Q90 132 100 148Z', snow, stroke(snow_ol, 2.6)))
        b.append(path('M34 144Q50 140 66 143', 'none', stroke(snow_dk, 1.8)))
    else:
        # cosy leaf pile at the foot
        rnd = random.Random('pile')
        b.append(path(lumpy_d(60, 141, 44, 9, 11, 0.25), '#94583a', stroke('#5a301c', 3)))
        for col in ('#b27240', '#c08a48', '#9a5a36'):
            lf = ''
            for _ in range(6):
                x, y = rnd.uniform(22, 98), rnd.uniform(134, 146)
                lf += leaf_shape(x, y, rnd.uniform(-160, -20), 12, 4.4)
            b.append(path(lf, col, stroke('#5a301c', 1.2)))
    return b


def jar_spring():
    """Cherry blossom tree in a big pot."""
    rnd = random.Random('cherry')
    b = [shadow(60, 146, 30, 5)]
    pot, pot_dk, pot_ol = '#8e6a62', '#74544e', '#4a302c'
    b.append(path('M38 112H82L76 144Q60 148 44 144Z', pot, stroke(pot_ol, 4.4)))
    b.append(path('M68 114H80L75 142Q70 144 66 144Z', pot_dk))
    b.append(rect(34, 104, 86, 116, 4, '#9e7a70', stroke(pot_ol, 4)))
    b.append(ellipse(60, 106, 22, 3, '#4a3a32'))
    # trunk + branches
    tr = '#6a4a3e'
    b.append(path('M56 108Q58 88 54 72Q52 62 46 54M60 90Q66 76 76 64M58 78Q60 64 62 52', 'none', stroke('#3e2a22', 9)))
    b.append(path('M56 108Q58 88 54 72Q52 62 46 54M60 90Q66 76 76 64M58 78Q60 64 62 52', 'none', stroke(tr, 5)))
    # blossom crown: three lumpy clouds, one-step shade, highlights + tiny flowers
    pink, pink_dk, pink_lt, pink_ol = '#e6b4c6', '#cf96ad', '#f6d8e4', '#9a6680'
    crown = [blob_d(40, 52, 30, 24, rnd, 9, 0.12), blob_d(80, 50, 30, 25, rnd, 9, 0.12), blob_d(60, 32, 34, 26, rnd, 9, 0.12)]
    for d in crown:
        b.append(path(d, pink, stroke(pink_ol, 4)))
    b.append(path('M30 66Q46 78 64 70Q84 78 100 60Q96 74 80 76Q60 82 40 76Q30 72 30 66Z', pink_dk))
    for d in crown[2:]:
        pass
    b.append(path('M40 26Q48 14 62 14', 'none', stroke(pink_lt, 3.4)))
    b.append(path('M22 46Q24 38 32 34M92 36Q98 40 100 46', 'none', stroke(pink_lt, 2.6)))
    fl = ''
    for _ in range(18):
        x, y = rnd.uniform(24, 96), rnd.uniform(18, 70)
        fl += 'M%s %sa2 2 0 1 0 0.1 0Z' % (f(x), f(y))
    b.append(path(fl, '#fbe8ef'))
    dk = ''
    for _ in range(10):
        x, y = rnd.uniform(26, 94), rnd.uniform(24, 70)
        dk += 'M%s %sa1.5 1.5 0 1 0 0.1 0Z' % (f(x), f(y))
    b.append(path(dk, '#b8738e'))
    # a couple of fallen petals on the pot rim
    b.append(path(leaf_shape(46, 106, 20, 6, 2.4) + leaf_shape(74, 108, 160, 6, 2.4), pink, stroke(pink_ol, 1)))
    return svg(120, 150, b)


def jar_summer():
    """Iron lamp post with a warm lantern head and draped string lights."""
    iron, iron_lt, ol = '#3e3a4c', '#5c5670', '#221f2c'
    defs = glow('lg', '#ffd88e', 0.85, 0.35) + glow('bg', '#ffe2a0', 0.9, 0.3)
    b = [shadow(60, 146, 22, 5)]
    b.append(ellipse(60, 30, 40, 34, 'url(#lg)'))
    # string lights first (behind the post)
    lines = 'M60 32Q30 58 4 44M60 32Q92 62 116 50'
    b.append(path(lines, 'none', stroke('#2e2a34', 1.6)))
    bulbs = []
    for t in (0.22, 0.45, 0.68, 0.9):
        for (x0, y0), (cx, cy), (x1, y1) in (((60, 32), (30, 58), (4, 44)), ((60, 32), (92, 62), (116, 50))):
            x = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x1
            y = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t * t * y1
            bulbs.append((x, y))
    for x, y in bulbs:
        b.append(circle(x, y + 3, 7, 'url(#bg)'))
    for i, (x, y) in enumerate(bulbs):
        b.append(ellipse(x, y + 3.4, 2.8, 3.6, '#ffe39a' if i % 3 else '#ffc8a0', stroke('#8a6030', 1.2)))
    # post: foot, pole, collar
    b.append(path('M46 146L49 134H71L74 146Z', iron, stroke(ol, 3.6)))
    b.append(rect(55, 40, 65, 136, 3, iron, stroke(ol, 3.6)))
    b.append(path('M58 44V132', 'none', stroke(iron_lt, 2)))
    b.append(rect(51, 92, 69, 98, 2, iron, stroke(ol, 2.6)))
    # lantern head (cap, warm glass, base)
    b.append(path('M46 18L60 6L74 18Z', iron, stroke(ol, 3.4)))
    b.append(path('M48 18H72L69 38H51Z', '#ffd98e', stroke(ol, 3.4)))
    b.append(path('M60 19V37', 'none', stroke('#b88a40', 1.8)))
    b.append(path('M52 22Q53 30 54 35', 'none', stroke('#fff6d8', 2.2)))
    b.append(rect(49, 37, 71, 43, 2, iron, stroke(ol, 2.8)))
    b.append(circle(60, 5, 2.6, iron, stroke(ol, 1.8)))
    return svg(120, 150, b, defs)


def jar_autumn():
    """Brick chimney with a leaf pile."""
    b = [shadow(60, 146, 34, 5)]
    b += chimney(False)
    return svg(120, 150, b)


def jar_winter():
    """Brick chimney with a snow cap."""
    b = [shadow(60, 146, 34, 5)]
    b += chimney(True)
    return svg(120, 150, b)


def tulip(x, y, h, col, col_dk, ol, lean=0):
    out = [path('M%s %sQ%s %s %s %s' % (f(x), f(y), f(x + lean * 0.4), f(y - h * 0.5), f(x + lean), f(y - h)),
                'none', stroke('#4e6a3e', 2.4))]
    hx, hy = x + lean, y - h
    out.append(path('M%s %sQ%s %s %s %sQ%s %s %s %sL%s %sL%s %sL%s %sZ' % (
        f(hx - 6), f(hy - 6), f(hx - 6), f(hy + 4), f(hx), f(hy + 4),
        f(hx + 6), f(hy + 4), f(hx + 6), f(hy - 6),
        f(hx + 3), f(hy - 3), f(hx), f(hy - 8), f(hx - 3), f(hy - 3)), col, stroke(ol, 2)))
    out.append(path('M%s %sQ%s %s %s %s' % (f(hx + 2), f(hy + 3), f(hx + 5), f(hy), f(hx + 5), f(hy - 5)),
                    'none', stroke(col_dk, 1.6)))
    return out


def cube_spring():
    """Wooden planter with tulips."""
    sw = 4.6
    ol = '#4e3424'
    b = [shadow(50, 77, 44, 5)]
    # leaves behind the front edge
    lv = ''
    for x, a in ((22, -110), (30, -60), (46, -120), (58, -70), (70, -115), (80, -64)):
        lv += leaf_shape(x, 40, a, 18, 4)
    b.append(path(lv, '#6f9060', stroke('#46623a', 2)))
    for x, h, col, dk, lean in ((20, 28, '#c48ab4', '#a06a92', -3), (34, 34, '#e2c886', '#c0a460', 2),
                                (50, 30, '#dc9a9a', '#b87878', -1), (64, 36, '#c48ab4', '#a06a92', 3),
                                (79, 28, '#e2c886', '#c0a460', 2)):
        b += tulip(x, 40, h, col, dk, '#6a4058' if col == '#c48ab4' else '#7a5a3a', lean)
    b += box(10, 90, 32, 44, 76, '#8a6648', '#9a7452', '#86623f', ol, sw, 4)
    b.append(rect(14, 35, 86, 41, 2, '#4a3628'))
    b.append(path('M12 56H88M12 66H88', 'none', stroke('#7e5c40', 2.2)))
    b.append(path('M30 46V74M70 46V74', 'none', stroke('#7e5c40', 2)))
    b.append(path('M14 48V72', 'none', stroke('#b38c68', 2.4)))
    return svg(100, 80, b)


def cube_summer():
    """Stack of wooden crates with a small lantern."""
    sw = 4.4
    ol = '#4e3420'
    wood, wood_top, wood_dk = '#a07650', '#b48a62', '#8a6240'
    defs = glow('lg', '#ffd88e', 0.85, 0.35)
    b = [shadow(50, 77, 44, 5)]
    b.append(ellipse(74, 30, 26, 22, 'url(#lg)'))
    b += box(6, 94, 36, 48, 76, wood_top, wood, wood_dk, ol, sw, 3)
    b.append(path('M8 58H92M8 67H92M20 50V74M80 50V74', 'none', stroke('#7e5838', 2.2)))
    b.append(path('M22 52L78 72', 'none', stroke('#8a6442', 2.6)))
    b += box(12, 58, 10, 22, 44, wood_top, wood, wood_dk, ol, sw, 3)
    b.append(path('M14 30H56M14 37H56M24 24V42', 'none', stroke('#7e5838', 2)))
    b.append(path('M16 13H40', 'none', stroke('#d2aa80', 2)))
    # little lantern on the lower crate
    b.append(path('M74 14V20', 'none', stroke('#3a2a20', 1.8)))
    b.append(path('M68 22L74 16L80 22Z', '#4a3e4c', stroke('#2a2230', 2.2)))
    b.append(rect(67.5, 22, 80.5, 38, 2, '#ffd98e', stroke('#2a2230', 2.4)))
    b.append(path('M74 23V37', 'none', stroke('#b88a40', 1.4)))
    b.append(rect(66, 37, 82, 41, 1.5, '#4a3e4c', stroke('#2a2230', 2)))
    b.append(path('M70 25V33', 'none', stroke('#fff6d8', 1.6)))
    return svg(100, 80, b, defs)


def cube_autumn():
    """Rooftop vent box (grey-blue metal) with leaves on top."""
    sw = 4.6
    ol = '#3a3d48'
    b = [shadow(50, 77, 44, 5)]
    b += box(10, 90, 14, 38, 76, '#8a909e', '#767c8c', '#686e7e', ol, sw, 4)
    # louvre slats on the front
    sl = ''.join('M18 %dH80' % y for y in range(46, 72, 6))
    b.append(rect(16, 42, 82, 72, 3, '#5e6474', stroke('#454a58', 2)))
    b.append(path(sl, 'none', stroke('#9aa0ae', 2.2)))
    # round fan grille on the top face
    b.append(ellipse(50, 26, 22, 8, '#656b7a', stroke('#454a58', 2.4)))
    b.append(path('M30 26H70M40 21V31M50 19V33M60 21V31', 'none', stroke('#7c8292', 1.6)))
    b.append(path('M14 18H40', 'none', stroke('#b0b6c2', 2.2)))
    # leaves resting on top
    lf = leaf_shape(20, 22, -20, 14, 5) + leaf_shape(70, 30, 200, 13, 5) + leaf_shape(78, 18, 150, 12, 4.5)
    b.append(path(lf, '#b27240', stroke('#5a301c', 1.6)))
    b.append(path(leaf_shape(30, 32, 30, 12, 4.4), '#c08a48', stroke('#5a301c', 1.6)))
    return svg(100, 80, b)


def cube_winter():
    """Snowy skylight glowing warm."""
    sw = 4.4
    ol = '#3e4258'
    defs = glow('sg', '#ffe2a6', 0.75, 0.3) + lin_grad('gl', [(0, '#f8e2b2', 1), (1, '#eec88a', 1)])
    b = [shadow(50, 77, 44, 5)]
    b.append(ellipse(50, 36, 50, 38, 'url(#sg)'))
    # frame: front face + glass top
    b.append(path('M10 52H90V70Q90 76 84 76H16Q10 76 10 70Z', '#6a7088', stroke(ol, sw)))
    b.append(path('M76 54H88V70Q88 73 84 73H76Z', '#5a6078'))
    b.append(rect(10, 16, 90, 54, 5, '#6a7088', stroke(ol, sw)))
    b.append(rect(17, 21, 83, 49, 2, 'url(#gl)', stroke('#4a4f66', 2)))
    b.append(path('M50 21V49M17 35H83', 'none', stroke('#6a7088', 3.4)))
    b.append(path('M22 26L30 26M54 26L62 26', 'none', stroke('#fffaf0', 2.2)))
    # snow on the frame edges / corners
    snow, snow_ol = '#f4f7fc', '#8a9ab8'
    b.append(path('M6 22Q6 12 18 12Q28 8 36 13Q30 20 22 18Q16 26 10 26Q6 26 6 22Z', snow, stroke(snow_ol, 2.2)))
    b.append(path('M60 13Q72 8 84 12Q94 14 94 24Q90 30 86 24Q80 20 74 18Q64 20 60 13Z', snow, stroke(snow_ol, 2.2)))
    b.append(path('M8 50Q14 46 24 50Q34 47 42 52Q36 58 24 56Q12 58 8 50Z', snow, stroke(snow_ol, 2)))
    b.append(path('M64 52Q74 47 84 49Q94 50 92 56Q84 58 74 56Q66 58 64 52Z', snow, stroke(snow_ol, 2)))
    b.append(path('M8 72Q30 66 50 72Q70 66 92 72Q92 80 50 80Q8 80 8 72Z', snow, stroke(snow_ol, 2.2)))
    return svg(100, 80, b, defs)


def potted_bush(rnd, leaf, leaf_dk, leaf_lt, leaf_ol, pot, pot_dk, pot_ol, flowers=None):
    b = [shadow(50, 77, 36, 5)]
    b.append(path('M32 56H68L64 76Q50 79 36 76Z', pot, stroke(pot_ol, 4.2)))
    b.append(path('M58 58H66L63 74Q60 76 56 76Z', pot_dk))
    b.append(rect(28, 52, 72, 61, 3.5, pot, stroke(pot_ol, 3.8)))
    bush = lumpy_d(50, 32, 36, 26, 11, 0.12)
    b.append(path(bush, leaf, stroke(leaf_ol, 4.2)))
    b.append(path('M18 40Q30 58 50 56Q72 58 84 38Q82 54 66 58Q50 62 34 58Q20 52 18 40Z', leaf_dk))
    b.append(path('M28 20Q36 10 50 9', 'none', stroke(leaf_lt, 3.2)))
    b.append(path('M38 34q5 -4 10 0M56 26q5 -4 10 0M30 46q5 -3 10 0M60 44q5 -3 10 0', 'none', stroke(leaf_ol, 1.8, ' stroke-opacity="0.6"')))
    if flowers:
        col, ol, mid = flowers
        fl, ctr = '', ''
        for x, y in ((30, 26), (52, 16), (70, 28), (42, 40), (62, 44), (24, 40), (78, 42)):
            for i in range(5):
                a = i * 2 * math.pi / 5
                fl += 'M%s %sa2.4 2.4 0 1 0 0.1 0Z' % (f(x + 3 * math.cos(a) - 2.4), f(y + 3 * math.sin(a)))
            ctr += 'M%s %sa1.6 1.6 0 1 0 0.1 0Z' % (f(x - 1.6), f(y))
        b.append(path(fl, col, stroke(ol, 1)))
        b.append(path(ctr, mid))
    return b


def bun_spring():
    """Round flower bush in a pot."""
    b = potted_bush(random.Random('b1'), '#6c8e5e', '#5a7a4e', '#94b482', '#3e5a34',
                    '#8e6a62', '#74544e', '#4a302c', flowers=('#f2c6d6', '#a8708a', '#fff2c8'))
    return svg(100, 80, b)


def bun_summer():
    """Round potted shrub (topiary) in a glazed slate-blue pot."""
    b = potted_bush(random.Random('b2'), '#5e8452', '#4c6e44', '#86ac74', '#34502c',
                    '#5c6680', '#4a5268', '#2e3448')
    b.append(path('M32 56H68', 'none', stroke('#8a94ae', 2)))
    return svg(100, 80, b)


def bun_autumn():
    """Round heap of leaves with a small pumpkin."""
    rnd = random.Random('heap')
    b = [shadow(50, 77, 44, 5)]
    b.append(path(lumpy_d(50, 54, 42, 22, 12, 0.14), '#94583a', stroke('#5a301c', 4.2)))
    b.append(path('M12 60Q30 74 50 74Q74 74 90 58Q86 72 70 76Q50 79 30 76Q14 70 12 60Z', '#7e4a30'))
    for col in ('#b27240', '#c08a48', '#9a5a36', '#a8803e'):
        lf = ''
        for _ in range(5):
            x, y = rnd.uniform(16, 84), rnd.uniform(40, 70)
            lf += leaf_shape(x, y, rnd.uniform(0, 360), 12, 4.4)
        b.append(path(lf, col, stroke('#5a301c', 1.2)))
    # pumpkin (muted, small) sitting on the heap
    pk, pk_dk, pk_ol = '#c47a40', '#a8622e', '#6a3818'
    b.append(path('M48 30Q48 18 62 18Q76 18 76 30Q76 44 62 44Q48 44 48 30Z', pk, stroke(pk_ol, 3.6)))
    b.append(path('M56 20Q52 31 57 43M68 20Q72 31 67 43', 'none', stroke(pk_dk, 2.2)))
    b.append(path('M70 22Q75 30 70 41Q76 38 75 30Q75 24 70 22Z', pk_dk))
    b.append(path('M53 25Q54 21 58 20', 'none', stroke('#e0a066', 2.2)))
    b.append(path('M62 19Q62 13 66 10', 'none', stroke('#4e5a2e', 3.4)))
    b.append(path(leaf_shape(64, 14, -20, 10, 3.6), '#6e7e3e', stroke('#3e4a22', 1.4)))
    return svg(100, 80, b)


def bun_winter():
    """Round snowbank with a little snowman hat on it (no face)."""
    snow, snow_dk, snow_lt, snow_ol = '#eef3fa', '#c6d2e6', '#ffffff', '#7e8eae'
    b = [shadow(50, 77, 44, 5)]
    b.append(path('M8 72Q4 54 18 46Q22 30 40 30Q52 22 66 30Q84 32 88 48Q98 58 92 72Q72 78 50 78Q26 78 8 72Z',
                  snow, stroke(snow_ol, 4.2)))
    b.append(path('M12 64Q34 72 52 70Q74 72 92 60Q94 72 80 76Q50 80 22 76Q12 72 12 64Z', snow_dk))
    b.append(path('M22 46Q28 36 40 35', 'none', stroke(snow_lt, 3.2)))
    b.append(path('M30 58q8 -3 16 0M58 52q8 -3 14 0', 'none', stroke(snow_dk, 2)))
    # top hat (tipped a little)
    hat, hat_lt, hat_ol, band = '#3a3548', '#544e66', '#1e1a28', '#a24c52'
    b.append('<g transform="rotate(-8 54 30)">')
    b.append(ellipse(54, 30, 18, 5, hat, stroke(hat_ol, 3)))
    b.append(path('M43 30V12Q43 8 47 8H61Q65 8 65 12V30Q54 34 43 30Z', hat, stroke(hat_ol, 3.2)))
    b.append(path('M43.5 23H64.5V28Q54 31 43.5 28Z', band))
    b.append(path('M47 12V22', 'none', stroke(hat_lt, 2.2)))
    b.append(ellipse(54, 9, 9, 2, hat_lt))
    b.append('</g>')
    return svg(100, 80, b)


PROPS = {
    'jar': {'spring': jar_spring, 'summer': jar_summer, 'autumn': jar_autumn, 'winter': jar_winter},
    'cube': {'spring': cube_spring, 'summer': cube_summer, 'autumn': cube_autumn, 'winter': cube_winter},
    'bun': {'spring': bun_spring, 'summer': bun_summer, 'autumn': bun_autumn, 'winter': bun_winter},
}


# ---------------------------------------------------------------- particles
def particles():
    out = {}
    out['petal'] = svg(20, 20, [
        path('M10 1.5Q17.5 5 16 12Q14 18 10 15.5Q6 18 4 12Q2.5 5 10 1.5Z', '#f3c4d4', stroke('#c07892', 1.2)),
        path('M10 15Q10.5 9 9 4', 'none', stroke('#dc9cb2', 1)),
        path('M6 7Q7 4.5 9 4', 'none', stroke('#ffeef4', 1.2))])
    out['leaf'] = svg(24, 24, [
        path('M3 21Q2 9 12 4Q19 1 21.5 2.5Q23 5 20 12Q15 21 3 21Z', '#d08a3c', stroke('#8a4e1e', 1.4)),
        path('M3.5 20.5Q10 14 19 5', 'none', stroke('#a8662a', 1.3)),
        path('M9 15l-1 -5M13 11.5l-0.5 -5M12 15.5l5 -1', 'none', stroke('#a8662a', 0.9)),
        path('M8 9Q11 6 14 5', 'none', stroke('#f0b870', 1.2))])
    out['snow'] = svg(16, 16, [circle(8, 8, 8, 'url(#s)'), circle(8, 8, 3.6, '#ffffff'),
                               circle(7, 7, 1.2, '#ffffff')],
                      rad_grad('s', [(0, '#ffffff', 0.95), (0.5, '#eef4ff', 0.55), (1, '#dfe8ff', 0)]))
    wisp = 'M24 62C12 52 34 44 24 32C14 20 34 14 26 2'
    out['wisp'] = svg(48, 64, [
        path(wisp, 'none', stroke('#e8e4f2', 14, ' stroke-opacity="0.16"')),
        path(wisp, 'none', stroke('#efecf6', 8, ' stroke-opacity="0.28"')),
        path(wisp, 'none', stroke('#f8f6fc', 3.2, ' stroke-opacity="0.55"')),
        path('M26 2C30 8 22 12 28 18', 'none', stroke('#ffffff', 2, ' stroke-opacity="0.4"'))])
    out['glint'] = svg(24, 24, [circle(12, 12, 8, 'url(#g)'), path(star4_d(12, 12, 11.5, 1.4), '#fffdf4'),
                                path(star4_d(12, 12, 5, 0.8), '#fffdf4', ' transform="rotate(45 12 12)"'),
                                circle(12, 12, 1.8, '#ffffff')],
                       rad_grad('g', [(0, '#fff4d6', 0.9), (1, '#fff4d6', 0)]))
    out['firefly'] = svg(24, 24, [circle(12, 12, 12, 'url(#ff)'), circle(12, 12, 3.4, '#f2ff9e'),
                                  circle(11.2, 11.2, 1.4, '#ffffff')],
                         rad_grad('ff', [(0, '#e6f58a', 0.85), (0.35, '#d4ec6a', 0.45), (1, '#c8e05a', 0)]))
    out['smoke'] = svg(64, 64, [
        circle(32, 32, 30, 'url(#k)'),
        circle(24, 36, 14, '#fff6e6', ' opacity="0.75"'), circle(38, 30, 15, '#fffaf0', ' opacity="0.8"'),
        circle(32, 40, 12, '#f4e4c8', ' opacity="0.6"'), circle(36, 26, 7, '#ffffff', ' opacity="0.65"'),
        circle(18, 24, 2.2, '#ffffff', ' opacity="0.8"'), circle(48, 44, 1.8, '#ffffff', ' opacity="0.8"')],
        rad_grad('k', [(0, '#fbeed6', 0.75), (0.6, '#f2e0c0', 0.4), (1, '#f2e0c0', 0)]))
    out['dust'] = svg(32, 32, [circle(16, 16, 15, 'url(#d)'), circle(12, 18, 6, '#c8c0d4', ' opacity="0.65"'),
                               circle(19, 15, 6.5, '#d6d0e0', ' opacity="0.65"'), circle(17, 20, 4, '#a89eb6', ' opacity="0.5"')],
                      rad_grad('d', [(0, '#b8aec6', 0.85), (0.6, '#b8aec6', 0.4), (1, '#b8aec6', 0)]))
    star = 'M16 1Q18 14 31 16Q18 18 16 31Q14 18 1 16Q14 14 16 1Z'
    out['sparkle'] = svg(32, 32, [circle(16, 16, 9, 'url(#p)'), path(star, '#fff6c4', stroke('#e0b44a', 1.4)),
                                  circle(16, 16, 3, '#ffffff')],
                         rad_grad('p', [(0, '#fff8d8', 0.9), (1, '#fff8d8', 0)]))
    out['spark'] = svg(12, 12, [circle(6, 6, 6, 'url(#q)'), circle(6, 6, 2.8, '#ffffff')],
                       rad_grad('q', [(0, '#fffbe8', 1), (0.6, '#ffe6a8', 0.6), (1, '#ffe6a8', 0)]))
    vane = 'M12 2.5Q17 5.5 16.6 11.5L14.6 12.6L16.2 14.2Q15.4 18.6 12 19.6Q8.6 18.6 7.8 14.8L9.6 13.6L7.6 12.4Q7 5.5 12 2.5Z'
    out['feather'] = svg(24, 24, ['<g transform="rotate(38 12 12)">',
        path(vane, '#c98b4f', stroke('#7e5228', 1.2)),
        path('M12 3.5Q16 6 15.6 11.4L14 12.4L15.2 14.2Q14.6 17.8 12 18.8Z', '#ad723c'),
        path('M12 23V4', 'none', stroke('#fff0d8', 1.2)),
        path('M12 23v-3.2', 'none', stroke('#7e5228', 1.4)),
        path('M9.2 7.4Q10.2 5 12 4', 'none', stroke('#e8b884', 1)),
        path('M8.6 16.6l3.4 -2.2M15.4 8.6L12 10.6', 'none', stroke('#8e5c2e', 0.9)),
        '</g>'])
    return out


# ---------------------------------------------------------------- palette
PALETTE = {
    'spring': {'banner': '#4a5c8c', 'accent': '#f0b0c6', 'tint': '#c8d4ff', 'tintAlpha': 0.05, 'sea': SEA, 'hud': '#2e3650'},
    'summer': {'banner': '#8a5a2c', 'accent': '#f4c870', 'tint': '#ffe2b8', 'tintAlpha': 0.05, 'sea': SEA, 'hud': '#45301e'},
    'autumn': {'banner': '#963f2a', 'accent': '#eaa45a', 'tint': '#ffd8b8', 'tintAlpha': 0.05, 'sea': SEA, 'hud': '#4a261c'},
    'winter': {'banner': '#4a5694', 'accent': '#ffd27a', 'tint': '#d0dcff', 'tintAlpha': 0.06, 'sea': SEA, 'hud': '#283050'},
}


def contrast_white(hexc):
    def lin(v):
        v /= 255.0
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    r, g, bb = (int(hexc[i:i + 2], 16) for i in (1, 3, 5))
    L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(bb)
    return 1.05 / (L + 0.05)


def main():
    check_contract()
    for z, p in PALETTE.items():
        for k in ('banner', 'hud'):
            cr = contrast_white(p[k])
            assert cr >= 4.5, 'white text on %s.%s only %.2f:1' % (z, k, cr)
            print('contrast %-6s %-6s %s %.1f:1' % (z, k, p[k], cr))
    sizes = {}
    for z in ZONES:
        sizes['levels/%s/ground.svg' % z] = write('levels/%s/ground.svg' % z, GROUNDS[z]())
        for k in ('jar', 'cube', 'bun'):
            sizes['props/%s_%s.svg' % (k, z)] = write('props/%s_%s.svg' % (k, z), PROPS[k][z]())
    sizes['levels/sea.svg'] = write('levels/sea.svg', sea_svg())
    sizes['props/maker.svg'] = write('props/maker.svg', maker_svg(False))
    sizes['props/maker_night.svg'] = write('props/maker_night.svg', maker_svg(True))
    for k, v in particles().items():
        sizes['particles/%s.svg' % k] = write('particles/%s.svg' % k, v)
    write('levels/palette.json', json.dumps(PALETTE, indent=2) + '\n')
    for k in OLD_PARTICLES:
        p = os.path.join(OUT, 'particles', k + '.svg')
        if os.path.exists(p):
            os.remove(p)
            print('removed  particles/%s.svg' % k)
    for k in sorted(sizes):
        print('%7d  %s' % (sizes[k], k))
    for k, v in sizes.items():
        txt = open(os.path.join(OUT, k)).read()
        for bad in ('<text', '<script', '<image', 'href=', 'font'):
            assert bad not in txt, '%s contains %s' % (k, bad)
        if k.endswith('ground.svg') and v > 60000:
            raise SystemExit('ground too heavy: %s (%d bytes)' % (k, v))


if __name__ == '__main__':
    main()
