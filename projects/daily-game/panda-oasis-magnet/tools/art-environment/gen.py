#!/usr/bin/env python3
"""Environment art generator for Dango's Lucky Oasis.

Writes (into game/assets/default/):
  levels/<chapter>/ground.svg   0 0 960 540, opaque top-down oasis floor per chapter
                                (palms, bazaar, dunes, stars)
  levels/sea.svg                0 0 240 240, opaque, tiles in x and y (rippled dusky sand)
  levels/palette.json           banner/accent/tint/tintAlpha/sea/hud per chapter
  props/maker.svg, props/maker_night.svg            0 0 240 200 (Burble the tiled fountain)
  props/{jar,cube,bun}_<zone>.svg
  particles/*.svg

100 % original geometry, Python stdlib only. Usage: python3 tools/art-environment/gen.py
The script checks the floor contract (floor covers ARENA + 20 px, flat surround at the
stage edges) and fails loudly if a change breaks it.
"""
import json
import math
import os
import random

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'game', 'assets', 'default'))

ZONES = ['palms', 'bazaar', 'dunes', 'stars']
SEA = '#8e7e70'          # shared surround colour: ground.svg edges == sea.svg base
ARENA = (40, 92, 920, 512)          # x0, y0, x1, y1
MAKER_C = (480, 305)                # maker footprint circle centre
MAKER_R = 100
FLOOR = (18, 68, 942, 532)          # floor rect (ARENA + >= 20 px)
RIM = (6, 44, 954, 538)             # outer edge of the rim (>= 2 px of flat surround left)
OLD_PARTICLES = ['mist', 'steam', 'blossom', 'butterfly', 'leaf', 'sunmote']
SEA_SHADOW = '#7f6f62'     # soft contact shadow of the floor slab on the surround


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


def star4_d(cx, cy, r, w):
    """Thin four-point twinkle (not a six-arm coin)."""
    return ('M%s %sQ%s %s %s %sQ%s %s %s %sQ%s %s %s %sQ%s %s %s %sZ' % (
        f2(cx), f2(cy - r), f2(cx + w), f2(cy - w), f2(cx + r), f2(cy),
        f2(cx + w), f2(cy + w), f2(cx), f2(cy + r), f2(cx - w), f2(cy + w), f2(cx - r), f2(cy),
        f2(cx - w), f2(cy - w), f2(cx), f2(cy - r)))


# ---------------------------------------------------------------- floor helpers
def free(x, y, pad=0):
    """True when (x,y) is on the floor and clear of the maker footprint."""
    if math.hypot(x - MAKER_C[0], y - MAKER_C[1]) < MAKER_R + 14 + pad:
        return False
    return FLOOR[0] + 6 < x < FLOOR[2] - 6 and FLOOR[1] + 6 < y < FLOOR[3] - 6


def scatter(rnd, n, pad=0, tries=4000, x0=None, x1=None, y0=None, y1=None, minsep=0, pts=None):
    out = [] if pts is None else pts
    x0 = FLOOR[0] + 10 if x0 is None else x0
    x1 = FLOOR[2] - 10 if x1 is None else x1
    y0 = FLOOR[1] + 10 if y0 is None else y0
    y1 = FLOOR[3] - 10 if y1 is None else y1
    start = len(out)
    for _ in range(tries):
        if len(out) - start >= n:
            break
        x, y = rnd.uniform(x0, x1), rnd.uniform(y0, y1)
        if not free(x, y, pad):
            continue
        if minsep and any(math.hypot(x - a, y - b) < minsep for a, b in out):
            continue
        out.append((x, y))
    return out[start:]


def footprint_patch(gid, col, alpha=0.92):
    """Soft plain disc under Burble that hides floor texture (keeps the footprint calm)."""
    defs = rad_grad(gid, [(0, col, alpha), (0.72, col, alpha), (1, col, 0)])
    return defs, circle(MAKER_C[0], MAKER_C[1] + 6, MAKER_R + 30, 'url(#%s)' % gid)


def check_contract():
    fx0, fy0, fx1, fy1 = FLOOR
    ax0, ay0, ax1, ay1 = ARENA
    assert ax0 - fx0 >= 20 and ay0 - fy0 >= 20 and fx1 - ax1 >= 20 and fy1 - ay1 >= 20, 'floor too small'
    rx0, ry0, rx1, ry1 = RIM
    assert min(rx0, ry0, 960 - rx1, 540 - ry1) >= 2, 'rim touches the stage edge'
    assert rx0 < fx0 and ry0 < fy0 and rx1 > fx1 and ry1 > fy1, 'rim must surround the floor'


# ---------------------------------------------------------------- zone grounds
def frame(zone_rim, zone_rim_dk, zone_rim_lt, floor_fill):
    """Surround + rim + floor base. Returns body list."""
    rx0, ry0, rx1, ry1 = RIM
    fx0, fy0, fx1, fy1 = FLOOR
    b = [path('M0 0H960V540H0Z', SEA)]
    # soft contact shadow of the slab on the surround (stays inside RIM + 1)
    b.append(rect(rx0, ry0 + 2, rx1, ry1, 20, SEA_SHADOW))
    b.append(rect(rx0, ry0, rx1, ry1 - 2, 20, zone_rim, stroke(zone_rim_dk, 2)))
    # light top lip of the rim
    b.append(path('M%s %sQ%s %s %s %sL%s %sQ%s %s %s %s' % (
        f(rx0 + 20), f(ry0 + 3), f(rx0 + 4), f(ry0 + 3), f(rx0 + 3), f(ry0 + 18),
        f(rx1 - 3), f(ry0 + 18), f(rx1 - 4), f(ry0 + 3), f(rx1 - 20), f(ry0 + 3)),
        'none', stroke(zone_rim_lt, 2.5, ' stroke-opacity="0.8"')))
    b.append(rect(fx0, fy0, fx1, fy1, 10, floor_fill))
    return b


def floor_clip():
    fx0, fy0, fx1, fy1 = FLOOR
    return '<clipPath id="fl"><rect x="%d" y="%d" width="%d" height="%d" rx="10"/></clipPath>' % (
        fx0, fy0, fx1 - fx0, fy1 - fy0)


def floor_inner_shadow(col, op):
    fx0, fy0, fx1, fy1 = FLOOR
    return rect(fx0 + 1, fy0 + 1, fx1 - 1, fy1 - 1, 10, 'none', stroke(col, 5, ' stroke-opacity="%s"' % f2(op)))


# ---------------------------------------------------------------- floor decor helpers
def leaf_d(cx, cy, ang, L, W, droop=0.0):
    """One palm frond / leaf as a closed curved blade from (cx,cy) along ang (deg)."""
    a = math.radians(ang)
    ux, uy = math.cos(a), math.sin(a)
    px, py = -uy, ux
    tx, ty = cx + ux * L, cy + uy * L + droop
    mx, my = cx + ux * L * 0.5, cy + uy * L * 0.5 + droop * 0.35
    return 'M%s %sQ%s %s %s %sQ%s %s %s %sZ' % (
        f(cx), f(cy), f(mx + px * W), f(my + py * W), f(tx), f(ty),
        f(mx - px * W), f(my - py * W), f(cx), f(cy))


def palm_shadow(cx, cy, s, rot, n=7):
    """Flat top-down shadow of a palm crown: n fronds radiating (one combined path)."""
    d = ''
    for i in range(n):
        ang = rot + 360.0 * i / n
        d += leaf_d(cx, cy, ang, 62 * s, 13 * s, 0)
    d += 'M%s %sa%s %s 0 1 0 0.1 0Z' % (f(cx - 12 * s), f(cy), f(12 * s), f(12 * s))
    return d


def ripple_strokes(rnd, pts, L0, L1, amp):
    """Short soft sand-ripple arcs (one path) at the given points."""
    d = ''
    for x, y in pts:
        L = rnd.uniform(L0, L1)
        k = rnd.uniform(-0.12, 0.12)
        d += 'M%s %sq%s %s %s %st%s %s' % (f(x - L / 2), f(y), f(L / 4), f(-amp), f(L / 2), f(k * L / 2), f(L / 2), f(-k * L / 2))
    return d


def speckles(rnd, n, col, op, r0=0.9, r1=1.8, pad=0):
    pts = scatter(rnd, n, pad=pad)
    return '<g fill="%s" opacity="%s">%s</g>' % (col, f2(op), ''.join(
        '<circle cx="%s" cy="%s" r="%s"/>' % (f(x), f(y), f(rnd.uniform(r0, r1))) for x, y in pts))


# ---------------------------------------------------------------- chapter grounds
def ground_palms():
    """The Palm Spring: pale gold sand, sage palm shadows, a turquoise pool along the top."""
    rnd = random.Random('pom-palms')
    fx0, fy0, fx1, fy1 = FLOOR
    sand = '#e6d2a4'
    defs = floor_clip()
    b = frame('#d6c196', '#ad976e', '#efe3c6', sand)
    c = ['<g clip-path="url(#fl)">']
    # broad, very soft warm/cool sand patches (low contrast)
    for x, y, rx, ry, col in ((200, 330, 190, 120, '#ead8ad'), (760, 320, 200, 130, '#e1cc9c'),
                              (480, 500, 260, 60, '#e2ce9f'), (820, 470, 140, 70, '#ead8ad')):
        c.append(path(blob_d(x, y, rx, ry, rnd, 10, 0.15), col, ' opacity="0.8"'))
    # palm-crown shadows (sun from the top-left: shadows fall down-right of the palms)
    sh = palm_shadow(215, 252, 1.15, 8) + palm_shadow(905, 150, 0.9, 30) + palm_shadow(60, 505, 0.95, 18) \
        + palm_shadow(900, 520, 1.0, 2)
    c.append(path(sh, '#b5b78e', ' opacity="0.42"'))
    # sand ripples
    pts = scatter(rnd, 46, pad=6, minsep=46)
    c.append(path(ripple_strokes(rnd, pts, 26, 46, 3.2), 'none', stroke('#d4bd8c', 2, ' stroke-opacity="0.75"')))
    c.append(path(ripple_strokes(rnd, [(x + 3, y - 3) for x, y in pts], 20, 36, 2.6), 'none',
                  stroke('#f1e4c4', 1.6, ' stroke-opacity="0.7"')))
    # little sage grass tufts along the borders (outside the busy middle)
    tufts = ''
    for x, y in [(70, 110), (300, 104), (640, 102), (880, 112), (36, 300), (930, 290), (150, 520), (560, 522), (760, 520)]:
        for k in (-1, 0, 1):
            tufts += 'M%s %sq%s %s %s %s' % (f(x + k * 4), f(y), f(k * 2), -8, f(k * 6), -14 + abs(k) * 3)
    c.append(path(tufts, 'none', stroke('#9fa877', 2.4, ' stroke-opacity="0.8"')))
    c.append(speckles(rnd, 90, '#c9b083', 0.55))
    c.append(speckles(rnd, 50, '#f4ead0', 0.7))
    c.append('</g>')
    b += c
    d2, patch = footprint_patch('fp', sand)
    defs += d2
    b.append(patch)
    # the pool along the top border (outside ARENA: water y 50..80, lip to 86)
    lip = 'M24 46Q24 40 32 40H928Q936 40 936 46V78Q936 88 926 88H34Q24 88 24 78Z'
    b.append(path(lip, '#d9cbb0', stroke('#ab9877', 2.2)))
    water = 'M34 50Q34 47 38 47H922Q926 47 926 50V76Q926 80 920 80H40Q34 80 34 76Z'
    defs += lin_grad('pw', [(0, '#86b9b2', 1), (1, '#a3cbc3', 1)])
    b.append(path(water, 'url(#pw)', stroke('#7aa59f', 1.6)))
    wl = ''
    for x in range(70, 900, 70):
        y = 56 + (x * 7) % 16
        wl += 'M%s %sq7 -3 14 0t14 0' % (f(x + rnd.uniform(-10, 10)), f(y))
    b.append(path(wl, 'none', stroke('#d6ece6', 1.6, ' stroke-opacity="0.8"')))
    # a few muted lily pads with their notch + reeds at the ends
    pads = ''
    for x, y, r in ((120, 66, 8), (138, 58, 5.5), (520, 70, 7), (790, 60, 7.5), (808, 71, 5)):
        pads += 'M%s %sL%s %sA%s %s 0 1 0 %s %sZ' % (f(x), f(y), f(x + r), f(y - 1.5), f(r), f(r * 0.6), f(x + r), f(y + 1.5))
    b.append(path(pads, '#a3b585', stroke('#7f9465', 1.2)))
    reeds = 'M40 82q-2 -16 -6 -26M46 82q0 -18 4 -30M52 84q2 -12 8 -20M920 82q2 -16 6 -26M914 82q0 -18 -4 -30M908 84q-2 -12 -8 -20'
    b.append(path(reeds, 'none', stroke('#8c9a68', 2.4)))
    b.append(floor_inner_shadow('#b49e74', 0.35))
    return svg(960, 540, b, defs)


def rug(x0, y0, x1, y1, base, border, field, motif, fringe):
    """A faded flat rug rectangle: border band, field, one diamond medallion, fringe."""
    out = [rect(x0, y0, x1, y1, 4, base)]
    out.append(rect(x0 + 9, y0 + 9, x1 - 9, y1 - 9, 3, 'none', stroke(border, 6)))
    out.append(rect(x0 + 18, y0 + 18, x1 - 18, y1 - 18, 2, field))
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    w, h = (x1 - x0) * 0.22, (y1 - y0) * 0.26
    out.append(path(poly_d([(cx, cy - h), (cx + w, cy), (cx, cy + h), (cx - w, cy)]), motif))
    out.append(path(poly_d([(cx, cy - h * 0.45), (cx + w * 0.45, cy), (cx, cy + h * 0.45), (cx - w * 0.45, cy)]), border))
    # little corner triangles of the border pattern
    tri = ''
    for x in range(int(x0 + 22), int(x1 - 22), 18):
        tri += 'M%d %sl5 -4l5 4Z' % (x, f(y0 + 13))
        tri += 'M%d %sl5 4l5 -4Z' % (x, f(y1 - 13))
    out.append(path(tri, field))
    fr = ''.join('M%s %sh-7M%s %sh7' % (f(x0), f(y), f(x1), f(y)) for y in range(int(y0 + 6), int(y1 - 3), 7))
    out.append(path(fr, 'none', stroke(fringe, 1.8)))
    return out


def ground_bazaar():
    """The Rug Bazaar: pale terracotta tiles with faded rugs."""
    rnd = random.Random('pom-bazaar')
    fx0, fy0, fx1, fy1 = FLOOR
    tile = '#dcb69a'
    defs = floor_clip()
    b = frame('#b98468', '#8f604b', '#d4a68c', tile)
    c = ['<g clip-path="url(#fl)">']
    T = 48
    alt = ''
    for ty in range(12):
        for tx in range(21):
            if (tx + ty) % 2 == 0:
                alt += 'M%d %dh%dv%dh-%dZ' % (fx0 + tx * T - 6, fy0 + ty * T - 10, T, T, T)
    c.append(path(alt, '#d7af92'))
    # small cream/clay star tiles at some grout crossings (very faint)
    st = ''
    for ty in range(1, 11):
        for tx in range(1, 21):
            if (tx * 3 + ty * 5) % 7 == 0:
                x, y = fx0 + tx * T - 6, fy0 + ty * T - 10
                st += poly_d([(x, y - 7), (x + 7, y), (x, y + 7), (x - 7, y)])
    c.append(path(st, '#e6c8b0'))
    gr = ''.join('M%d %dV%d' % (fx0 + tx * T - 6, fy0, fy1) for tx in range(21)) + \
        ''.join('M%d %dH%d' % (fx0, fy0 + ty * T - 10, fx1) for ty in range(12))
    c.append(path(gr, 'none', ' stroke="#c99e82" stroke-width="2"'))
    # faded rugs (dusty rose, indigo, saffron; all low saturation)
    c += rug(62, 238, 300, 372, '#c99d96', '#b9877f', '#d3aaa2', '#dcbab0', '#efe2d2')
    c += rug(640, 268, 880, 382, '#a3a1b8', '#8d8aa6', '#adabc0', '#bfbccd', '#efe2d2')
    c += rug(330, 432, 640, 506, '#d6be8f', '#c4a776', '#dcc79d', '#e6d6b2', '#efe2d2')
    c += rug(380, 100, 590, 150, '#c99d96', '#b9877f', '#d3aaa2', '#dcbab0', '#efe2d2')
    c.append(speckles(rnd, 70, '#c49a7e', 0.45))
    c.append('</g>')
    b += c
    d2, patch = footprint_patch('fp', tile)
    defs += d2
    b.append(patch)
    # a ring of tiles round Burble so the plain disc looks intended
    b.append(ellipse(MAKER_C[0], MAKER_C[1] + 6, 116, 106, 'none', stroke('#cfa588', 3, ' stroke-opacity="0.8"')))
    b.append(floor_inner_shadow('#a8765e', 0.35))
    return svg(960, 540, b, defs)


def ground_dunes():
    """The Windy Dunes: deeper amber-ochre sand, big soft dune bands and ripple lines."""
    rnd = random.Random('pom-dunes')
    fx0, fy0, fx1, fy1 = FLOOR
    sand = '#b98760'
    defs = floor_clip()
    b = frame('#a87a58', '#835c40', '#c69a74', sand)
    c = ['<g clip-path="url(#fl)">']
    # dune crests: lit slope above a crest line, shade below (wide, gentle, low contrast)
    for y0, amp, ph in ((150, 26, 0.4), (260, 30, 2.1), (380, 24, 4.0), (480, 22, 1.3)):
        top, bot = [], []
        for i in range(0, 25):
            x = fx0 - 20 + i * 42
            y = y0 + amp * math.sin(x / 150.0 + ph) + 8 * math.sin(x / 61.0 + ph * 2)
            top.append((x, y))
        lit = 'M' + 'L'.join('%s %s' % (f(x), f(y)) for x, y in top) + 'L%s %sL%s %sZ' % (
            f(top[-1][0]), f(top[-1][1] - 46), f(top[0][0]), f(top[0][1] - 46))
        c.append(path(lit, '#c39470', ' opacity="0.7"'))
        sh = 'M' + 'L'.join('%s %s' % (f(x), f(y)) for x, y in top) + 'L%s %sL%s %sZ' % (
            f(top[-1][0]), f(top[-1][1] + 28), f(top[0][0]), f(top[0][1] + 28))
        c.append(path(sh, '#ae7d58', ' opacity="0.7"'))
        c.append(path('M' + 'L'.join('%s %s' % (f(x), f(y)) for x, y in top), 'none',
                      stroke('#cfa27c', 2.2, ' stroke-opacity="0.7"')))
    # many fine wind ripples (parallel wavy dashes)
    pts = scatter(rnd, 80, pad=4, minsep=34)
    c.append(path(ripple_strokes(rnd, pts, 30, 54, 2.4), 'none', stroke('#a77755', 1.8, ' stroke-opacity="0.7"')))
    c.append(path(ripple_strokes(rnd, [(x, y - 4) for x, y in pts], 26, 44, 2.2), 'none',
                  stroke('#c99a74', 1.5, ' stroke-opacity="0.75"')))
    c.append(speckles(rnd, 90, '#a2734f', 0.5))
    c.append(speckles(rnd, 50, '#cfa47f', 0.6))
    c.append('</g>')
    b += c
    d2, patch = footprint_patch('fp', sand)
    defs += d2
    b.append(patch)
    b.append(floor_inner_shadow('#8e6446', 0.4))
    return svg(960, 540, b, defs)


def ground_stars():
    """The Starlit Well: deep blue-violet sand, soft warm lantern pools, a moonlit middle."""
    rnd = random.Random('pom-stars')
    fx0, fy0, fx1, fy1 = FLOOR
    sand = '#55547f'
    defs = floor_clip()
    defs += rad_grad('moon', [(0, '#6a6a96', 0.9), (0.6, '#62628f', 0.5), (1, '#62628f', 0)])
    defs += rad_grad('lamp', [(0, '#e9b878', 0.34), (0.45, '#c99a7a', 0.18), (1, '#9a7c84', 0)])
    b = frame('#45436b', '#302e52', '#5f5d8a', sand)
    c = ['<g clip-path="url(#fl)">']
    c.append(ellipse(480, 330, 470, 250, 'url(#moon)'))
    # lantern light pools around the lit props (jar = brass lantern stand) and the rim corners
    for x, y, r in ((770, 196, 120), (320, 436, 120), (48, 92, 120), (920, 520, 110)):
        c.append(ellipse(x, y, r, r * 0.7, 'url(#lamp)'))
    pts = scatter(rnd, 56, pad=6, minsep=42)
    c.append(path(ripple_strokes(rnd, pts, 26, 46, 3), 'none', stroke('#4a4972', 2, ' stroke-opacity="0.8"')))
    c.append(path(ripple_strokes(rnd, [(x + 2, y - 3) for x, y in pts], 20, 36, 2.4), 'none',
                  stroke('#6c6c9a', 1.5, ' stroke-opacity="0.75"')))
    c.append(speckles(rnd, 80, '#48476f', 0.6))
    c.append(speckles(rnd, 46, '#7d7cab', 0.55, 0.7, 1.3))
    c.append('</g>')
    b += c
    d2, patch = footprint_patch('fp', '#62628f', 0.7)
    defs += d2
    b.append(patch)
    b.append(floor_inner_shadow('#2c2a4a', 0.45))
    return svg(960, 540, b, defs)


GROUNDS = {'palms': ground_palms, 'bazaar': ground_bazaar, 'dunes': ground_dunes, 'stars': ground_stars}


# ---------------------------------------------------------------- surround tile
def sea_svg():
    """Rippled dusky sand, 240 px, tiles in x and y (every curve is periodic and wrapped)."""
    rnd = random.Random('pom-sea')
    T = 240
    b = [path('M0 0H240V240H0Z', SEA)]
    dk, lt = '#837466', '#9a8a7b'

    def ripple(y0, ph, a1, ph2):
        pts = []
        for i in range(0, 42):
            x = -6 + i * 6.3
            y = y0 + a1 * math.sin(2 * math.pi * x / 240 * 2 + ph) + 2.2 * math.sin(2 * math.pi * x / 80 + ph2)
            pts.append((x, y))
        return pts

    dd, ll = '', ''
    for k in range(8):
        y0 = 15 + k * 30 + rnd.uniform(-4, 4)
        pts = ripple(y0, rnd.uniform(0, 6.28), rnd.uniform(4, 7), rnd.uniform(0, 6.28))
        for dy in (-T, 0, T):
            if all(not (-8 < y + dy < T + 8) for x, y in pts):
                continue
            dd += 'M' + 'L'.join('%s %s' % (f(x), f(y + dy)) for x, y in pts)
            ll += 'M' + 'L'.join('%s %s' % (f(x), f(y + dy - 3)) for x, y in pts)
    b.append(path(ll, 'none', stroke(lt, 2, ' stroke-opacity="0.8"')))
    b.append(path(dd, 'none', stroke(dk, 2.2, ' stroke-opacity="0.8"')))
    dots = []
    for _ in range(40):
        x, y = rnd.uniform(0, T), rnd.uniform(0, T)
        for dx in (-T, 0, T):
            for dy in (-T, 0, T):
                if -3 < x + dx < T + 3 and -3 < y + dy < T + 3:
                    dots.append((x + dx, y + dy))
    b.append('<g fill="%s" opacity="0.6">' % dk + ''.join(
        '<circle cx="%s" cy="%s" r="1.2"/>' % (f(x), f(y)) for x, y in dots) + '</g>')
    return svg(T, T, b)


# ---------------------------------------------------------------- Burble the fountain
def lantern(cx, top, s, glass, frame_c, ol, glow=None):
    """Small Moroccan lantern: dome cap, faceted glass body, finial. top = finial tip y."""
    out = []
    if glow:
        out.append(circle(cx, top + 22 * s, 24 * s, glow))
    out.append(path('M%s %sv%s' % (f(cx), f(top), f(5 * s)), 'none', stroke(ol, 2.2 * s)))
    body = 'M%s %sL%s %sL%s %sL%s %sL%s %sL%s %sZ' % (
        f(cx - 6 * s), f(top + 10 * s), f(cx + 6 * s), f(top + 10 * s), f(cx + 9 * s), f(top + 20 * s),
        f(cx + 6 * s), f(top + 32 * s), f(cx - 6 * s), f(top + 32 * s), f(cx - 9 * s), f(top + 20 * s))
    out.append(path(body, glass, stroke(ol, 2.6 * s)))
    out.append(path('M%s %sV%sM%s %sL%s %s' % (f(cx), f(top + 11 * s), f(top + 31 * s),
                                                f(cx - 8.5 * s), f(top + 20 * s), f(cx + 8.5 * s), f(top + 20 * s)),
                    'none', stroke(frame_c, 1.6 * s)))
    out.append(path('M%s %sQ%s %s %s %sZ' % (f(cx - 8 * s), f(top + 10.5 * s), f(cx), f(top - 1 * s),
                                              f(cx + 8 * s), f(top + 10.5 * s)), frame_c, stroke(ol, 2.4 * s)))
    out.append(rect(cx - 7 * s, top + 31 * s, cx + 7 * s, top + 35 * s, 1.5 * s, frame_c, stroke(ol, 2 * s)))
    return out


def maker_svg(night):
    sw = 4.2   # ~3.8 px at 0.9 scale
    stone, stone_dk, stone_lt, stone_ol = '#e2cba0', '#c3a77a', '#f3e5c6', '#8f7550'
    tile_w, tile_b, tile_b2, tile_ol = '#f4f1e8', '#5f86c4', '#86a8d8', '#3f5f94'
    if night:
        water, water_dk, water_lt = '#7fd2f2', '#4ea7d8', '#d8f6ff'
    else:
        water, water_dk, water_lt = '#9fd2ea', '#73b4d8', '#e6f6fd'
    face = '#3a2f4a'
    wall_d = 'M20 108Q20 128 22 168Q60 194 120 194Q180 194 218 168Q220 128 220 108Z'
    defs = ('<clipPath id="wall"><path d="%s"/></clipPath>' % wall_d
            + rad_grad('wglow', [(0, '#e8fbff', 0.95 if night else 0.7), (0.5, '#bfeaff', 0.45 if night else 0.25),
                                 (1, '#bfeaff', 0)])
            + rad_grad('pool', [(0, water_lt if night else water, 1), (0.55, water, 1), (1, water_dk, 1)], 0.5, 0.45, 0.6)
            + rad_grad('lglow', [(0, '#ffe2a0', 0.9), (0.5, '#ffcf7a', 0.35), (1, '#ffcf7a', 0)]))
    b = [ellipse(120, 186, 104, 12, '#2a2440', ' opacity="0.22"')]
    if night:
        b.append(ellipse(120, 104, 118, 62, 'url(#wglow)'))
    # basin wall (glazed tiles)
    b.append(path(wall_d, tile_w, stroke(tile_ol, sw)))
    cl = ['<g clip-path="url(#wall)">']
    # blue tile band along the foot and diamond tiles left/right of the face
    cl.append(path('M0 164Q60 188 120 188Q180 188 240 164V200H0Z', tile_b))
    cl.append(path('M0 160Q60 184 120 184Q180 184 240 160', 'none', stroke(tile_w, 2.4)))
    dia = ''
    for x, y in ((34, 140), (52, 160), (206, 140), (188, 160)):
        dia += poly_d([(x, y - 9), (x + 9, y), (x, y + 9), (x - 9, y)])
    cl.append(path(dia, tile_b2, stroke(tile_ol, 2)))
    cl.append(path(''.join('M%d 108V200' % x for x in (44, 196)), 'none', stroke('#dcd6c6', 1.6)))
    # one-step shading on the right of the round wall + a highlight on the left
    cl.append(path('M188 100Q226 110 226 140L226 200L180 200Q214 160 188 100Z', '#d9d3c4', ' opacity="0.8"'))
    cl.append(path('M30 120Q30 150 36 164', 'none', stroke('#ffffff', 3.4)))
    cl.append('</g>')
    b += cl
    b.append(path(wall_d, 'none', stroke(tile_ol, sw)))
    # sleepy happy face on the front
    for ex in (96, 144):
        b.append(path('M%s 148Q%s 157 %s 148' % (f(ex - 11), f(ex), f(ex + 11)), 'none', stroke(face, 4.2)))
        b.append(path('M%s 151l-3 3M%s 151l3 3' % (f(ex - 9), f(ex + 9)), 'none', stroke(face, 2.2)))
    for cx in (76, 164):
        b.append(ellipse(cx, 162, 11, 6.5, '#f2a0a6', ' opacity="0.9"'))
        b.append(circle(cx - 3, 160, 1.8, '#ffffff', ' opacity="0.8"'))
    b.append(path('M109 163Q120 175 131 163Z', '#d77b86', stroke(face, 3.4)))
    # sandstone rim (top of the basin, seen at a slant)
    b.append(ellipse(120, 106, 104, 30, stone, stroke(stone_ol, sw)))
    b.append(path('M30 112Q120 146 210 112', 'none', stroke(stone_dk, 3)))
    b.append(path('M40 92Q80 80 120 79', 'none', stroke(stone_lt, 3, ' stroke-opacity="0.9"')))
    # water inside
    b.append(ellipse(120, 106, 88, 21, 'url(#pool)', stroke(stone_dk, 2.6)))
    b.append(path('M62 104q10 -4 20 0M150 112q12 -4 24 0M92 118q8 -3 16 0', 'none',
                  stroke(water_lt, 2.2, ' stroke-opacity="0.9"')))
    # central tier: column + small bowl
    b.append(path('M112 108V82H128V108Q120 112 112 108Z', stone, stroke(stone_ol, 3.4)))
    b.append(path('M124 86V106', 'none', stroke(stone_dk, 2.4)))
    b.append(ellipse(120, 107, 16, 4.5, water_dk, ' opacity="0.5"'))
    b.append(path('M94 76Q96 88 120 90Q144 88 146 76Z', stone, stroke(stone_ol, 3.4)))
    b.append(ellipse(120, 76, 26, 6.5, stone_lt, stroke(stone_ol, 3.4)))
    b.append(ellipse(120, 76.5, 19, 3.8, water))
    # little falls from the bowl into the basin
    b.append(path('M96 78Q86 84 84 100M144 78Q154 84 156 100', 'none', stroke(water_lt, 3.2, ' stroke-opacity="0.9"')))
    b.append(path('M96 78Q86 84 84 100M144 78Q154 84 156 100', 'none', stroke(water_dk, 1.2, ' stroke-opacity="0.6"')))
    # the jet: tapered column from the bowl up to (120,49) with a soft crest
    b.append(ellipse(120, 52, 22, 14, 'url(#wglow)'))
    jet = 'M115.5 76Q116.5 62 116 54Q115 49.5 120 48.5Q125 49.5 124 54Q123.5 62 124.5 76Z'
    b.append(path(jet, water_lt, stroke(water_dk, 2.4)))
    b.append(path('M118.5 72V56', 'none', stroke('#ffffff', 1.8)))
    crest = 'M110 53Q113 46 120 46Q127 46 130 53Q125 50.5 120 51Q115 50.5 110 53Z'
    b.append(path(crest, water_lt, stroke(water_dk, 1.8)))
    for x, y in ((106, 50), (134, 50), (110, 44), (130, 44)):
        b.append(circle(x, y, 1.8, water_lt, stroke(water_dk, 1)))
    if night:
        # two little lit lanterns on the rim (left and right)
        for cx in (40, 200):
            b.append(circle(cx, 86, 26, 'url(#lglow)'))
            b += lantern(cx, 70, 0.95, '#ffd58a', '#a77c3c', '#5e4424')
        b.append(path('M30 112Q34 120 38 116M202 116Q206 120 210 112', 'none', stroke(stone_dk, 2)))
    return svg(240, 200, b, defs)


# ---------------------------------------------------------------- props
def shadow(cx, cy, rx, ry):
    return ellipse(cx, cy, rx, ry, '#2a2238', ' opacity="0.22"')


def jar_palms():
    """Palm tree."""
    sw = 4.4
    b = [shadow(60, 145, 30, 5)]
    b.append(path(blob_d(60, 143, 20, 5, random.Random('pm'), 8, 0.1), '#c9b487', stroke('#a08c64', 2)))
    trunk = 'M49 145Q47 100 53 70Q56 50 56 40L69 41Q68 54 67 72Q64 102 71 145Z'
    b.append(path(trunk, '#b08458', stroke('#6e4e30', sw)))
    b.append(path('M63 144Q59 104 62 74Q63 60 64 46L67 47Q66 62 65 74Q62 104 68 144Z', '#946a44'))
    rings = ''.join('M%s %sq6 3 %s 0' % (f(52 + (145 - y) * 0.06), y, f(14 - (145 - y) * 0.04))
                    for y in range(130, 52, -13))
    b.append(path(rings, 'none', stroke('#7a5636', 2.2)))
    cx, cy = 62, 40
    fronds = [(-165, 56, 12, 20), (-125, 48, 11, 6), (-62, 44, 11, 2), (-18, 54, 12, 12), (18, 54, 12, 24),
              (162, 54, 12, 26), (100, 38, 10, 16), (60, 40, 10, 18)]
    for ang, L, W, dr in fronds:
        d = leaf_d(cx, cy, ang, L, W, dr)
        b.append(path(d, '#7ca85c', stroke('#4c6e38', 3.4)))
        a = math.radians(ang)
        tx, ty = cx + math.cos(a) * L * 0.9, cy + math.sin(a) * L * 0.9 + dr * 0.9
        mx, my = cx + math.cos(a) * L * 0.5, cy + math.sin(a) * L * 0.5 + dr * 0.3
        b.append(path('M%s %sQ%s %s %s %s' % (f(cx), f(cy), f(mx), f(my), f(tx), f(ty)), 'none',
                      stroke('#5f8a46', 2)))
    b.append(path(leaf_d(cx, cy, -95, 34, 8, 0), '#98c072', stroke('#4c6e38', 3)))
    b.append(circle(cx, cy + 1, 7, '#8a6440', stroke('#6e4e30', 2.4)))
    return svg(120, 150, b)


def jar_bazaar():
    """Wooden lantern post with a hanging lantern."""
    sw = 4.4
    ol = '#5a3a26'
    b = [shadow(52, 145, 24, 5)]
    b.append(path('M38 146L40 132H64L66 146Z', '#b89a7a', stroke('#7a604a', 3.4)))
    b.append(rect(46, 24, 58, 134, 3, '#9a6a44', stroke(ol, sw)))
    b.append(path('M55 28V130', 'none', stroke('#7e5434', 2.4)))
    b.append(path('M49 30V128', 'none', stroke('#b7875c', 2)))
    # arm + bracket
    b.append(path('M52 26H100', 'none', stroke(ol, 9)))
    b.append(path('M52 26H100', 'none', stroke('#9a6a44', 4)))
    b.append(path('M56 44Q70 42 78 28', 'none', stroke(ol, 3.4)))
    b.append(circle(52, 21, 6, '#9a6a44', stroke(ol, 3)))
    b.append(path('M92 30V42', 'none', stroke('#6a5030', 2.2)))
    b.append(circle(92, 74, 26, '#ffd99a', ' opacity="0.25"'))
    b += lantern(92, 40, 1.7, '#f3c98a', '#b08a4c', '#5e4424')
    # a small striped awning cloth on the post (rug-like, muted)
    b.append(path('M46 70L30 76L30 96L46 90Z', '#c48a86', stroke('#8a5a56', 3)))
    b.append(path('M30 82L46 76M30 89L46 83', 'none', stroke('#e6cbb4', 2)))
    return svg(120, 150, b)


def jar_dunes():
    """Tall saguaro cactus with a pink flower."""
    sw = 4.4
    g, gd, gl, ol = '#7fa866', '#668e50', '#a2c784', '#46663a'
    b = [shadow(60, 145, 28, 5)]
    b.append(path('M36 146Q46 136 60 136Q74 136 84 146Z', '#cf9f74', stroke('#9c714e', 2.4)))
    col = 'M48 144V46Q48 28 60 28Q72 28 72 46V144Z'
    arm_l = 'M50 102H34Q24 102 24 90V66Q24 58 31 58Q38 58 38 66V88H50Z'
    arm_r = 'M70 86H84V54Q84 46 91 46Q98 46 98 54V82Q98 98 86 98H70Z'
    for d in (arm_l, arm_r, col):
        b.append(path(d, g, stroke(ol, sw)))
    b.append(path('M66 34Q70 40 70 50V142H64Z', gd))
    b.append(path('M92 52Q96 54 96 60V82Q96 94 88 96H84Z', gd))
    b.append(path('M34 62Q36 64 36 70V88H30Z', gd))
    b.append(path('M54 40V140M60 32V140', 'none', stroke(gl, 2)))
    b.append(path('M88 52V90M30 66V96', 'none', stroke(gl, 1.8)))
    sp = ''.join('M%d %dl-3 -2M%d %dl3 -2' % (48, y, 72, y) for y in range(54, 140, 14))
    b.append(path(sp, 'none', stroke('#f1e6c8', 1.6)))
    # pink flower on top
    fl = ''
    for i in range(5):
        a = -math.pi / 2 + i * 2 * math.pi / 5
        fl += 'M60 24m%s %sa6 6 0 1 0 0.1 0Z' % (f(7 * math.cos(a) - 6), f(7 * math.sin(a)))
    b.append(path(fl, '#f093b8', stroke('#b2557e', 2.4)))
    b.append(circle(60, 24, 4.4, '#f8d878', stroke('#b2557e', 1.8)))
    return svg(120, 150, b)


def jar_stars():
    """Brass lantern stand, lit."""
    brass, brass_dk, ol = '#b48a4a', '#8a6634', '#5a4022'
    defs = rad_grad('lg', [(0, '#ffe6a8', 0.95), (0.35, '#ffd27e', 0.5), (1, '#ffc46a', 0)])
    b = [shadow(60, 145, 30, 5)]
    b.append(ellipse(60, 50, 50, 46, 'url(#lg)'))
    b.append(path('M60 132L40 146M60 132L80 146M60 132V146', 'none', stroke(ol, 6)))
    b.append(path('M60 132L40 146M60 132L80 146M60 132V146', 'none', stroke(brass, 3)))
    b.append(rect(56, 70, 64, 134, 3, brass, stroke(ol, 3.6)))
    b.append(path('M61.5 74V130', 'none', stroke(brass_dk, 2)))
    b.append(ellipse(60, 100, 9, 4, brass, stroke(ol, 3)))
    b.append(ellipse(60, 70, 14, 5, brass, stroke(ol, 3.4)))
    b += lantern(60, 14, 1.65, '#ffe2a0', brass, ol)
    b.append(path('M53 40Q54 52 56 60', 'none', stroke('#fff6d8', 2.4)))
    return svg(120, 150, b, defs)


def box(x0, x1, ytop, yfront, ybot, top, front, side_dk, ol, sw, r=6):
    """3/4 block: top face (ytop..yfront) + front face (yfront..ybot)."""
    out = [path('M%s %sH%sV%sQ%s %s %s %sH%sQ%s %s %s %sZ' % (
        f(x0), f(yfront), f(x1), f(ybot - r), f(x1), f(ybot), f(x1 - r), f(ybot), f(x0 + r), f(x0), f(ybot),
        f(x0), f(ybot - r)), front, stroke(ol, sw))]
    out.append(path('M%s %sH%sV%sQ%s %s %s %sZ' % (f(x1 - 14), f(yfront + 2), f(x1 - 2), f(ybot - r), f(x1 - 2),
                                                   f(ybot - 2), f(x1 - r - 2), f(ybot - 2)), side_dk))
    out.append(rect(x0, ytop, x1, yfront, r, top, stroke(ol, sw)))
    return out


def cube_palms():
    """Mossy stone block."""
    sw = 5
    ol = '#6e6a5c'
    b = [shadow(50, 76, 44, 5)]
    b += box(10, 90, 14, 40, 76, '#cfc7b2', '#b3aa94', '#9f977f', ol, sw)
    b.append(path('M30 48l6 10l-2 8M70 44l-4 12', 'none', stroke('#8f8770', 2.2)))
    b.append(path('M16 20Q18 17 24 18', 'none', stroke('#e6e0d0', 2.6)))
    moss = 'M12 40Q12 28 28 30Q38 22 52 30Q60 26 66 34Q58 40 46 38Q36 42 24 40Q20 54 16 52Q12 50 12 40Z'
    b.append(path(moss, '#8fae6a', stroke('#5f7e46', 2.6)))
    b.append(path('M70 22Q80 18 86 24Q82 30 74 28Z', '#8fae6a', stroke('#5f7e46', 2.2)))
    b.append(path('M24 32q6 -3 12 0M44 32q5 -2 10 0', 'none', stroke('#b4cf8e', 2)))
    return svg(100, 80, b)


def cube_bazaar():
    """Crate of dates."""
    sw = 5
    ol = '#5e3c24'
    b = [shadow(50, 76, 44, 5)]
    b += box(10, 90, 16, 38, 76, '#8a5a36', '#b27e4c', '#9a6a3e', ol, sw, 4)
    b.append(path('M12 50H88M12 63H88', 'none', stroke('#8f6038', 2.4)))
    b.append(path('M22 40V74M78 40V74', 'none', stroke('#8f6038', 2.4)))
    # heap of dates (dark brown ovals) inside the crate
    rnd = random.Random('dates')
    heap = ''
    hl = ''
    for i in range(16):
        x = 20 + (i % 6) * 12 + rnd.uniform(-2, 2) + (6 if (i // 6) % 2 else 0)
        y = 30 - (i // 6) * 6 + rnd.uniform(-1.5, 1.5)
        if x > 82:
            continue
        heap += 'M%s %sa6 3.8 0 1 0 12 0a6 3.8 0 1 0 -12 0Z' % (f(x - 6), f(y))
        hl += 'M%s %sq3 -2 6 -1' % (f(x - 3), f(y - 1.5))
    b.append(path(heap, '#7a3e2a', stroke('#4a2418', 1.8)))
    b.append(path(hl, 'none', stroke('#b0684a', 1.6)))
    return svg(100, 80, b)


def cube_dunes():
    """Sandstone ruin block with a carved arch and a chipped corner."""
    sw = 5
    ol = '#8a6444'
    b = [shadow(50, 76, 44, 5)]
    b += box(10, 90, 16, 38, 76, '#ecd0a4', '#d9b386', '#c69f74', ol, sw, 4)
    b.append(path('M74 16L90 16L90 30Q82 28 78 24Z', '#c69f74', stroke(ol, 3)))
    b.append(path('M36 74V58Q36 48 50 48Q64 48 64 58V74', '#c39a6e', stroke('#9a7452', 3)))
    b.append(path('M14 46H30M70 46H86M14 60H28M72 60H86', 'none', stroke('#c39a6e', 2.4)))
    b.append(path('M18 22Q30 20 44 21', 'none', stroke('#f8e8c8', 2.6)))
    return svg(100, 80, b)


def cube_stars():
    """Stack of three cushions with tassels."""
    sw = 4.6
    b = [shadow(50, 76, 44, 5)]
    cushions = [(8, 92, 52, 76, '#6a74b0', '#4a528a', '#3a3f6c'),
                (12, 88, 32, 56, '#b0708a', '#8c5068', '#5e3446'),
                (18, 82, 14, 36, '#d6b070', '#b48c50', '#6e5228')]
    for x0, x1, y0, y1, c0, c1, ol in cushions:
        d = 'M%s %sQ%s %s %s %sQ%s %s %s %sQ%s %s %s %sQ%s %s %s %sZ' % (
            f(x0 + 6), f(y0 + 2), f((x0 + x1) / 2), f(y0 - 4), f(x1 - 6), f(y0 + 2),
            f(x1 + 3), f((y0 + y1) / 2), f(x1 - 6), f(y1 - 2), f((x0 + x1) / 2), f(y1 + 3), f(x0 + 6), f(y1 - 2),
            f(x0 - 3), f((y0 + y1) / 2), f(x0 + 6), f(y0 + 2))
        b.append(path(d, c0, stroke(ol, sw)))
        b.append(path('M%s %sQ%s %s %s %s' % (f(x0 + 10), f(y1 - 5), f((x0 + x1) / 2), f(y1 - 1), f(x1 - 10), f(y1 - 5)),
                      'none', stroke(c1, 3)))
        b.append(path('M%s %sQ%s %s %s %s' % (f(x0 + 12), f(y0 + 5), f((x0 + x1) / 2), f(y0 + 1), f(x1 - 14), f(y0 + 5)),
                      'none', stroke('#ffffff', 2, ' stroke-opacity="0.45"')))
        for tx, s in ((x0 + 5, -1), (x1 - 5, 1)):
            b.append(path('M%s %sl%s 5' % (f(tx), f(y1 - 3), f(s * 3)), 'none', stroke('#e8c47a', 3)))
    return svg(100, 80, b)


def bun_palms():
    """Round flowering bush."""
    rnd = random.Random('bush')
    b = [shadow(50, 76, 40, 5)]
    b.append(path(blob_d(50, 50, 42, 26, rnd, 11, 0.12), '#7fa85e', stroke('#4c6e38', 4.4)))
    b.append(path('M18 58Q30 72 50 72Q74 72 86 56Q80 76 50 76Q24 76 18 58Z', '#6a9250'))
    b.append(path('M24 40Q30 30 44 28', 'none', stroke('#a7cc84', 3)))
    b.append(path('M40 50q6 -4 10 0M58 42q6 -4 12 0M30 60q5 -3 10 0M64 60q5 -3 10 0', 'none', stroke('#5f8a46', 2)))
    fl = ''
    for x, y in ((32, 38), (56, 32), (72, 46), (44, 58), (62, 62), (24, 52), (80, 58)):
        for i in range(5):
            a = i * 2 * math.pi / 5
            fl += 'M%s %sa2.6 2.6 0 1 0 0.1 0Z' % (f(x + 3.4 * math.cos(a) - 2.6), f(y + 3.4 * math.sin(a)))
    b.append(path(fl, '#f4b2c8', stroke('#b8607e', 1.2)))
    for x, y in ((32, 38), (56, 32), (72, 46), (44, 58), (62, 62), (24, 52), (80, 58)):
        b.append(circle(x, y, 1.8, '#fff1c8'))
    return svg(100, 80, b)


def bun_bazaar():
    """Big clay pot."""
    ol = '#7a4430'
    b = [shadow(50, 76, 34, 5)]
    body = 'M34 18Q16 30 16 50Q16 74 50 76Q84 74 84 50Q84 30 66 18Z'
    b.append(path(body, '#bf7a58', stroke(ol, 4.4)))
    b.append(path('M70 24Q82 34 82 50Q82 70 56 74Q76 62 70 24Z', '#a86448'))
    b.append(path('M22 44Q50 54 78 44', 'none', stroke('#e2c3a4', 3.4)))
    b.append(path('M24 52Q50 62 76 52', 'none', stroke('#7f97b8', 3)))
    b.append(path('M24 36Q24 28 32 24', 'none', stroke('#e0a284', 3)))
    b.append(ellipse(50, 18, 19, 5.5, '#a86448', stroke(ol, 4)))
    b.append(ellipse(50, 18, 12, 2.8, '#5e3424'))
    return svg(100, 80, b)


def bun_dunes():
    """Round sandstone rock (greyer and flatter than a tumbleweed)."""
    ol = '#7a6458'
    rnd = random.Random('rock')
    b = [shadow(50, 76, 44, 5)]
    d = 'M10 70Q6 52 18 40Q26 22 48 22Q70 20 82 36Q94 50 90 70Q70 76 50 76Q28 76 10 70Z'
    b.append(path(d, '#c9ad9a', stroke(ol, 4.4)))
    b.append(path('M70 30Q90 46 88 68Q70 74 52 75Q78 62 70 30Z', '#b2968a'))
    b.append(path('M14 56Q40 50 62 54Q76 56 88 52M16 64Q42 60 86 62', 'none', stroke('#ae9384', 2.4)))
    b.append(path('M26 36Q38 28 52 28', 'none', stroke('#e6d2c2', 3)))
    b.append(path('M66 70l3 -6l5 2', 'none', stroke('#9a8070', 2)))
    _ = rnd
    return svg(100, 80, b)


def bun_stars():
    """Clay pot with glowing lilac flowers."""
    ol = '#4a2e30'
    defs = rad_grad('fg', [(0, '#fbe0ff', 0.85), (0.5, '#e7b6f2', 0.35), (1, '#e7b6f2', 0)])
    b = [shadow(50, 76, 30, 5)]
    b.append(ellipse(50, 26, 46, 26, 'url(#fg)'))
    b.append(path('M38 42Q34 26 28 16M50 42V12M62 42Q66 26 74 18M44 42Q40 30 40 22', 'none', stroke('#5f8a52', 3)))
    for x, y in ((28, 16), (50, 12), (74, 18), (40, 24), (62, 26)):
        p = ''
        for i in range(5):
            a = i * 2 * math.pi / 5 - math.pi / 2
            p += 'M%s %sa3.4 3.4 0 1 0 0.1 0Z' % (f(x + 4.4 * math.cos(a) - 3.4), f(y + 4.4 * math.sin(a)))
        b.append(path(p, '#f2cdf6', stroke('#9a62a8', 1.4)))
        b.append(circle(x, y, 2.4, '#fff8ff'))
    b.append(path('M28 42H72L66 74Q50 78 34 74Z', '#9a6458', stroke(ol, 4.4)))
    b.append(path('M60 44H70L64 72Q58 74 54 74Z', '#82504a'))
    b.append(rect(24, 38, 76, 48, 4, '#ab7468', stroke(ol, 4)))
    b.append(path('M36 58Q50 62 64 58', 'none', stroke('#d9b0a0', 2.4)))
    return svg(100, 80, b, defs)


PROPS = {
    'jar': {'palms': jar_palms, 'bazaar': jar_bazaar, 'dunes': jar_dunes, 'stars': jar_stars},
    'cube': {'palms': cube_palms, 'bazaar': cube_bazaar, 'dunes': cube_dunes, 'stars': cube_stars},
    'bun': {'palms': bun_palms, 'bazaar': bun_bazaar, 'dunes': bun_dunes, 'stars': bun_stars},
}


# ---------------------------------------------------------------- particles
def particles():
    out = {}
    out['mote'] = svg(16, 16, [circle(8, 8, 8, 'url(#s)'), circle(8, 8, 2, '#fffbe6')],
                      rad_grad('s', [(0, '#fff2c0', 0.95), (0.45, '#f4d888', 0.5), (1, '#f4d888', 0)]))
    wisp = 'M24 62C12 52 34 44 24 32C14 20 34 14 26 2'
    out['wisp'] = svg(48, 64, [
        path(wisp, 'none', stroke('#f2e8f2', 14, ' stroke-opacity="0.16"')),
        path(wisp, 'none', stroke('#f4ecf4', 8, ' stroke-opacity="0.28"')),
        path(wisp, 'none', stroke('#fbf6fb', 3.2, ' stroke-opacity="0.55"')),
        path('M26 2C30 8 22 12 28 18', 'none', stroke('#ffffff', 2, ' stroke-opacity="0.4"'))])
    out['sandgrain'] = svg(24, 24, [
        path('M1 12.5Q10 10.5 20 11.4L20 13.2Q10 13.8 1 12.5Z', 'url(#sg)'),
        circle(20.2, 12.3, 1.9, '#f6e4bc', ' opacity="0.95"'),
        circle(14, 10.4, 0.9, '#f0d9aa', ' opacity="0.7"'), circle(9, 14, 0.8, '#f0d9aa', ' opacity="0.6"')],
        lin_grad('sg', [(0, '#f2dcae', 0), (1, '#f6e4bc', 0.9)], 0, 0, 1, 0))
    out['glint'] = svg(24, 24, [circle(12, 12, 8, 'url(#g)'), path(star4_d(12, 12, 11.5, 1.4), '#fffdf4'),
                                path(star4_d(12, 12, 5, 0.8), '#fffdf4', ' transform="rotate(45 12 12)"'),
                                circle(12, 12, 1.8, '#ffffff')],
                        rad_grad('g', [(0, '#fff4d6', 0.9), (1, '#fff4d6', 0)]))
    out['firefly'] = svg(24, 24, [circle(12, 12, 12, 'url(#ff)'), circle(12, 12, 3.4, '#f2ff9e'),
                                  circle(11.2, 11.2, 1.4, '#ffffff')],
                         rad_grad('ff', [(0, '#e6f58a', 0.85), (0.35, '#d4ec6a', 0.45), (1, '#c8e05a', 0)]))
    out['smoke'] = svg(64, 64, [
        circle(32, 32, 30, 'url(#k)'),
        circle(24, 36, 14, '#eef8fd', ' opacity="0.75"'), circle(38, 30, 15, '#f4fbfe', ' opacity="0.8"'),
        circle(32, 40, 12, '#d6ecf8', ' opacity="0.6"'), circle(36, 26, 7, '#ffffff', ' opacity="0.65"'),
        circle(18, 24, 2.2, '#ffffff', ' opacity="0.8"'), circle(48, 44, 1.8, '#ffffff', ' opacity="0.8"')],
        rad_grad('k', [(0, '#e2f2fb', 0.75), (0.6, '#cfe6f4', 0.4), (1, '#cfe6f4', 0)]))
    out['dust'] = svg(32, 32, [circle(16, 16, 15, 'url(#d)'), circle(12, 18, 6, '#efdfc2', ' opacity="0.6"'),
                               circle(19, 15, 6.5, '#f4e8d2', ' opacity="0.6"')],
                      rad_grad('d', [(0, '#e6d2ae', 0.8), (0.6, '#e6d2ae', 0.35), (1, '#e6d2ae', 0)]))
    star = 'M16 1Q18 14 31 16Q18 18 16 31Q14 18 1 16Q14 14 16 1Z'
    out['sparkle'] = svg(32, 32, [circle(16, 16, 9, 'url(#p)'), path(star, '#fff6c4', stroke('#e0b44a', 1.4)),
                                  circle(16, 16, 3, '#ffffff')],
                         rad_grad('p', [(0, '#fff8d8', 0.9), (1, '#fff8d8', 0)]))
    out['spark'] = svg(12, 12, [circle(6, 6, 6, 'url(#q)'), circle(6, 6, 2.8, '#ffffff')],
                       rad_grad('q', [(0, '#fffbe8', 1), (0.6, '#ffe6a8', 0.6), (1, '#ffe6a8', 0)]))
    out['ripple'] = svg(48, 24, [ellipse(24, 12, 21, 9, 'none', stroke('#ffffff', 2.6, ' stroke-opacity="0.8"')),
                                 ellipse(24, 12, 14, 5.5, 'none', stroke('#dff1fb', 1.4, ' stroke-opacity="0.55"'))])
    drop = 'M8 1.5Q14.5 10 14.5 13.5A6.5 6.5 0 0 1 1.5 13.5Q1.5 10 8 1.5Z'
    out['droplet'] = svg(16, 20, [path(drop, '#bfe4f6', stroke('#5f9dbf', 1.3)),
                                  path('M5 12Q5 9.5 7 8', 'none', stroke('#ffffff', 1.4)),
                                  circle(10.5, 15, 1.2, '#e6f6fd')])
    return out


# ---------------------------------------------------------------- palette
PALETTE = {
    'palms': {'banner': '#3f7d52', 'accent': '#e0a63e', 'tint': '#fff3d6', 'tintAlpha': 0.05, 'sea': SEA, 'hud': '#5e4630'},
    'bazaar': {'banner': '#a2465a', 'accent': '#e0a85e', 'tint': '#ffe6d6', 'tintAlpha': 0.05, 'sea': SEA, 'hud': '#5e3440'},
    'dunes': {'banner': '#a44e24', 'accent': '#f0bc6a', 'tint': '#ffe2c0', 'tintAlpha': 0.06, 'sea': SEA, 'hud': '#5c3620'},
    'stars': {'banner': '#5848a8', 'accent': '#f2c46a', 'tint': '#c8ccff', 'tintAlpha': 0.06, 'sea': SEA, 'hud': '#2a2856'},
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
        assert '<text' not in open(os.path.join(OUT, k)).read(), k
        if k.endswith('ground.svg') and v > 60000:
            raise SystemExit('ground too heavy: %s' % k)


if __name__ == '__main__':
    main()
