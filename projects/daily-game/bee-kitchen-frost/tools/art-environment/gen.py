#!/usr/bin/env python3
"""Environment art generator for Bizzy's Frosty Kitchen.

Writes (into game/assets/default/):
  levels/<zone>/ground.svg      0 0 960 540, opaque top-down kitchen floor per depth zone
  levels/sea.svg                0 0 240 240, opaque, tiles in x and y (muted kitchen floor tiles)
  levels/palette.json
  props/maker.svg, props/maker_frost.svg            0 0 240 200 (Frostie the ice-maker)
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

ZONES = ['counter', 'fridge', 'freezer', 'icebox']
SEA = '#7f8794'          # shared surround colour: ground.svg edges == sea.svg base
ARENA = (40, 92, 920, 512)          # x0, y0, x1, y1
MAKER_C = (480, 305)                # maker footprint circle centre
MAKER_R = 100
FLOOR = (18, 68, 942, 532)          # floor rect (ARENA + >= 20 px)
RIM = (6, 44, 954, 538)             # outer edge of the rim (>= 2 px of flat surround left)
OLD_PARTICLES = ['blossom', 'butterfly', 'leaf', 'sunmote']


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
    """Thin four-point twinkle (not a six-arm flake)."""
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
    """Soft plain disc under Frostie that hides floor texture (keeps the footprint calm)."""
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
    b.append(rect(rx0, ry0 + 2, rx1, ry1, 20, '#6f7784'))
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


def ground_counter():
    rnd = random.Random('bkf-counter')
    fx0, fy0, fx1, fy1 = FLOOR
    defs = floor_clip()
    b = frame('#ece0c8', '#b8a684', '#faf4e6', '#c9a476')
    # cream tile border on the rim: grout lines every 24 px
    rx0, ry0, rx1, ry1 = RIM
    g = []
    for x in range(rx0 + 24, rx1 - 10, 24):
        g.append('M%d %dV%d' % (x, ry0 + 2, fy0 - 1))
        g.append('M%d %dV%d' % (x, fy1 + 1, ry1 - 3))
    for y in range(ry0 + 24, ry1 - 10, 24):
        g.append('M%d %dH%d' % (rx0 + 1, y, fx0 - 1))
        g.append('M%d %dH%d' % (fx1 + 1, y, rx1 - 1))
    g.append('M%d %dH%d' % (rx0 + 12, ry0 + 12, rx1 - 12))
    b.append(path(''.join(g), 'none', stroke('#d6c6a6', 1.6)))
    b.append(rect(fx0 - 2, fy0 - 2, fx1 + 2, fy1 + 2, 11, 'none', stroke('#a88a62', 2.2)))
    # honey wood planks
    c = ['<g clip-path="url(#fl)">']
    tones = ['#c9a476', '#c49e6f', '#cea97c', '#c6a172']
    h = 42
    y = fy0
    row = 0
    seams = []
    grain = []
    knots = []
    while y < fy1:
        c.append(path('M%d %dH%dV%dH%dZ' % (fx0, y, fx1, y + h, fx0), tones[row % 4]))
        seams.append('M%d %dH%d' % (fx0, y, fx1))
        x = fx0 + rnd.uniform(-160, 0)
        while x < fx1:
            ln = rnd.uniform(180, 300)
            x += ln
            if fx0 + 20 < x < fx1 - 20:
                seams.append('M%s %dv%d' % (f(x), y + 1, h - 1))
        for _ in range(3):
            gy = y + rnd.uniform(8, h - 8)
            gx = rnd.uniform(fx0, fx1 - 140)
            gl = rnd.uniform(70, 170)
            if all(free(gx + t * gl, gy) for t in (0, 0.33, 0.66, 1)):
                grain.append('M%s %sq%s %s %s 0' % (f(gx), f(gy), f(gl / 2), f(rnd.uniform(-3, 3)), f(gl)))
        if rnd.random() < 0.5:
            kx, ky = rnd.uniform(fx0 + 30, fx1 - 30), y + h / 2
            if free(kx, ky, 10):
                knots.append((kx, ky))
        y += h
        row += 1
    c.append(path(''.join(grain), 'none', stroke('#b48d5f', 1.6, ' stroke-opacity="0.55"')))
    for kx, ky in knots:
        c.append(ellipse(kx, ky, 7, 3.6, 'none', stroke('#b08a5c', 1.6, ' stroke-opacity="0.6"')))
        c.append(ellipse(kx, ky, 2.6, 1.4, '#b08a5c', ' opacity="0.6"'))
    c.append(path(''.join(seams), 'none', stroke('#a9845a', 1.8, ' stroke-opacity="0.7"')))
    # a few flour dustings (very soft, cream)
    for x, y in scatter(rnd, 5, pad=40, minsep=150):
        c.append(path(blob_d(x, y, rnd.uniform(18, 30), rnd.uniform(8, 13), rnd, 11, 0.12), '#e3cfa8', ' opacity="0.3"'))
    pd, pc = footprint_patch('fp', '#c9a476')
    defs += pd
    c.append(pc)
    c.append(floor_inner_shadow('#8f6f48', 0.35))
    c.append('</g>')
    b += c
    return svg(960, 540, b, defs)


def ground_fridge():
    rnd = random.Random('bkf-fridge')
    fx0, fy0, fx1, fy1 = FLOOR
    defs = floor_clip() + lin_grad('gl', [(0, '#e6eef2', 1), (1, '#d2dde4', 1)])
    defs += lin_grad('lamp', [(0, '#ffffff', 0.55), (1, '#ffffff', 0)])
    b = frame('#f1f4f5', '#aebcc5', '#ffffff', 'url(#gl)')
    rx0, ry0, rx1, ry1 = RIM
    # plastic frame grooves
    b.append(rect(rx0 + 6, ry0 + 6, rx1 - 6, ry1 - 7, 15, 'none', stroke('#d5dee3', 1.6)))
    b.append(rect(fx0 - 2, fy0 - 2, fx1 + 2, fy1 + 2, 11, 'none', stroke('#9fb0bb', 2.2)))
    c = ['<g clip-path="url(#fl)">']
    # lamp glow from the back wall
    c.append(path('M%d %dH%dV%dH%dZ' % (fx0, fy0, fx1, fy0 + 90, fx0), 'url(#lamp)'))
    # faint shelf ribs (moulded glass ridges), front-to-back
    ribs_l, ribs_d = [], []
    for x in range(fx0 + 66, fx1 - 30, 88):
        ribs_d.append('M%d %dV%d' % (x, fy0 + 4, fy1 - 4))
        ribs_l.append('M%d %dV%d' % (x + 2, fy0 + 4, fy1 - 4))
    c.append(path(''.join(ribs_d), 'none', stroke('#c3d0d8', 2)))
    c.append(path(''.join(ribs_l), 'none', stroke('#f4f8fa', 1.6)))
    # diagonal frosted sheen bands
    for x in (120, 400, 700):
        c.append(path('M%d %dL%d %dL%d %dL%d %dZ' % (x, fy0, x + 70, fy0, x - 150, fy1, x - 220, fy1),
                      '#ffffff', ' opacity="0.16"'))
    # condensation dots
    dots = scatter(rnd, 70, pad=10)
    c.append('<g fill="#c2d0d9" opacity="0.7">' + ''.join(
        '<circle cx="%s" cy="%s" r="%s"/>' % (f(x), f(y), f(rnd.uniform(1.2, 2.4))) for x, y in dots) + '</g>')
    c.append('<g fill="#ffffff" opacity="0.8">' + ''.join(
        '<circle cx="%s" cy="%s" r="0.9"/>' % (f(x - 0.7), f(y - 0.7)) for x, y in dots) + '</g>')
    # front edge of the glass shelf: a slightly darker band
    c.append(path('M%d %dH%dV%dH%dZ' % (fx0, fy1 - 14, fx1, fy1, fx0), '#bccad3', ' opacity="0.55"'))
    pd, pc = footprint_patch('fp', '#dce5ea', 0.85)
    defs += pd
    c.append(pc)
    c.append(floor_inner_shadow('#8ea2ae', 0.3))
    c.append('</g>')
    b += c
    return svg(960, 540, b, defs)


def ground_freezer():
    rnd = random.Random('bkf-freezer')
    fx0, fy0, fx1, fy1 = FLOOR
    defs = floor_clip()
    b = frame('#a3b8c6', '#6f8799', '#d4e2ea', '#bcd2de')
    rx0, ry0, rx1, ry1 = RIM
    # drawer wall: inner lip shading
    b.append(rect(fx0 - 5, fy0 - 5, fx1 + 5, fy1 + 4, 13, 'none', stroke('#8ea5b5', 4)))
    b.append(rect(fx0 - 2, fy0 - 2, fx1 + 2, fy1 + 2, 11, 'none', stroke('#7d95a7', 2)))
    # frost crust along the rim top
    fr = []
    x = rx0 + 18
    while x < rx1 - 30:
        w = rnd.uniform(26, 60)
        if x + w > rx1 - 20:
            break
        fr.append('M%s %sq%s %s %s 0' % (f(x), f(ry0 + 4), f(w / 2), f(rnd.uniform(6, 12)), f(w)))
        x += w + rnd.uniform(8, 30)
    b.append(path(''.join(fr), 'none', stroke('#eef5f9', 3, ' stroke-opacity="0.8"')))
    c = ['<g clip-path="url(#fl)">']
    # mottled frost blobs
    for x, y in scatter(rnd, 22, pad=40, minsep=90):
        col = rnd.choice(['#c8dce6', '#b3cad8'])
        c.append(path(blob_d(x, y, rnd.uniform(45, 85), rnd.uniform(20, 36), rnd, 11, 0.12), col, ' opacity="0.55"'))
    # frost ridges: soft wavy scrape lines
    ridges = []
    for _ in range(60):
        x, y = rnd.uniform(fx0, fx1 - 100), rnd.uniform(fy0 + 10, fy1 - 10)
        ln = rnd.uniform(50, 120)
        if not all(free(x + t * ln, y) for t in (0, 0.5, 1)):
            continue
        ridges.append((x, y, ln))
        if len(ridges) >= 26:
            break
    # frost ridges = a raised crest: light line on top, faint shadow just below, gentle arc
    d1 = ''.join('M%s %sq%s %s %s 0' % (f(x), f(y), f(ln / 2), f(-6), f(ln)) for x, y, ln in ridges)
    d2 = ''.join('M%s %sq%s %s %s 0' % (f(x + 3), f(y + 2.5), f(ln / 2 - 3), f(-5), f(ln - 6)) for x, y, ln in ridges)
    c.append(path(d2, 'none', stroke('#9fb8c8', 2, ' stroke-opacity="0.55"')))
    c.append(path(d1, 'none', stroke('#e8f2f7', 2.4, ' stroke-opacity="0.75"')))
    # a few frozen peas (small, muted, in little clusters)
    for x, y in scatter(rnd, 7, pad=20, minsep=140):
        for _ in range(rnd.randint(1, 3)):
            px, py = x + rnd.uniform(-9, 9), y + rnd.uniform(-5, 5)
            c.append(circle(px, py, 4.2, '#a5bf93', stroke('#7f9a72', 1.4)))
            c.append(circle(px - 1.3, py - 1.4, 1.2, '#d9e8cf'))
            c.append(circle(px + 1, py - 3.2, 1.2, '#f2f8fb', ' opacity="0.9"'))
    pd, pc = footprint_patch('fp', '#bfd4df', 0.9)
    defs += pd
    c.append(pc)
    c.append(floor_inner_shadow('#6f8899', 0.35))
    c.append('</g>')
    b += c
    return svg(960, 540, b, defs)


def ground_icebox():
    rnd = random.Random('bkf-icebox')
    fx0, fy0, fx1, fy1 = FLOOR
    defs = floor_clip() + lin_grad('ig', [(0, '#525c8a', 1), (1, '#5d6896', 1)])
    b = frame('#4a5282', '#353b66', '#7a85b6', 'url(#ig)')
    rx0, ry0, rx1, ry1 = RIM
    # ice-brick wall: joints on the rim
    j = []
    for x in range(rx0 + 40, rx1 - 20, 56):
        j.append('M%d %dV%d' % (x, ry0 + 3, fy0 - 3))
        j.append('M%d %dV%d' % (x + 28, fy1 + 2, ry1 - 4))
    for y in range(ry0 + 52, ry1 - 30, 48):
        j.append('M%d %dH%d' % (rx0 + 1, y, fx0 - 2))
        j.append('M%d %dH%d' % (fx1 + 2, y, rx1 - 1))
    b.append(path(''.join(j), 'none', stroke('#3c4373', 1.8)))
    b.append(path(''.join(j), 'none', stroke('#6a75a8', 1, ' stroke-opacity="0.6" transform="translate(1.5 1.5)"')))
    b.append(rect(fx0 - 2, fy0 - 2, fx1 + 2, fy1 + 2, 11, 'none', stroke('#353b66', 2.4)))
    c = ['<g clip-path="url(#fl)">']
    # packed snow drifts (soft lighter and darker blobs)
    for x, y in scatter(rnd, 24, pad=40, minsep=85):
        col = rnd.choice(['#636e9e', '#535d89'])
        c.append(path(blob_d(x, y, rnd.uniform(50, 90), rnd.uniform(20, 34), rnd, 11, 0.12), col, ' opacity="0.5"'))
    # wind-carved snow ridges (sastrugi)
    rid = []
    for _ in range(80):
        x, y = rnd.uniform(fx0, fx1 - 90), rnd.uniform(fy0 + 10, fy1 - 10)
        ln = rnd.uniform(40, 100)
        if all(free(x + t * ln, y) for t in (0, 0.5, 1)):
            rid.append('M%s %sq%s %s %s %s' % (f(x), f(y), f(ln / 2), f(-7), f(ln), f(rnd.uniform(-2, 2))))
        if len(rid) >= 24:
            break
    c.append(path(''.join(rid), 'none', stroke('#7782b2', 2, ' stroke-opacity="0.6"')))
    # tiny glints: four-point twinkles + dots, low contrast
    gl = scatter(rnd, 22, pad=10, minsep=50)
    c.append('<g fill="#b9c3ec" opacity="0.75">' + ''.join(
        path(star4_d(x, y, rnd.uniform(3, 4.6), 0.8), 'inherit') for x, y in gl) + '</g>')
    dots = scatter(rnd, 80, pad=5)
    c.append('<g fill="#8b96c4" opacity="0.7">' + ''.join(
        '<circle cx="%s" cy="%s" r="%s"/>' % (f(x), f(y), f(rnd.uniform(0.9, 1.6))) for x, y in dots) + '</g>')
    pd, pc = footprint_patch('fp', '#58638f', 0.9)
    defs += pd
    c.append(pc)
    c.append(floor_inner_shadow('#262b52', 0.45))
    c.append('</g>')
    b += c
    return svg(960, 540, b, defs)


GROUNDS = {'counter': ground_counter, 'fridge': ground_fridge, 'freezer': ground_freezer, 'icebox': ground_icebox}


# ---------------------------------------------------------------- surround tile
def sea_svg():
    """Muted kitchen floor tiles: 4x4 soft checker of 60 px tiles, tiles in x and y."""
    rnd = random.Random('bkf-tiles')
    T = 240
    b = [path('M0 0H240V240H0Z', SEA)]
    alt = []
    for ty in range(4):
        for tx in range(4):
            if (tx + ty) % 2:
                alt.append('M%d %dh60v60h-60Z' % (tx * 60, ty * 60))
    b.append(path(''.join(alt), '#838b97'))
    # soft bevel highlight on each tile (top-left edges)
    hl = ''.join('M%d %dh56M%d %dv56' % (tx * 60 + 2, ty * 60 + 2.5, tx * 60 + 2.5, ty * 60 + 2)
                 for ty in range(4) for tx in range(4))
    b.append(path(hl, 'none', stroke('#8f97a3', 1.4, ' stroke-opacity="0.8"')))
    # grout: lines on every tile edge, including 0 and 240 (half on each side -> seamless)
    gr = ''.join('M%d -2V242' % x for x in range(0, 241, 60)) + ''.join('M-2 %dH242' % y for y in range(0, 241, 60))
    b.append(path(gr, 'none', ' stroke="#78808d" stroke-width="2.2"'))
    # speckles (wrapped)
    dots = []
    for _ in range(26):
        x, y = rnd.uniform(0, T), rnd.uniform(0, T)
        for dx in (-T, 0, T):
            for dy in (-T, 0, T):
                if -3 < x + dx < T + 3 and -3 < y + dy < T + 3:
                    dots.append((x + dx, y + dy))
    b.append('<g fill="#77808c" opacity="0.7">' + ''.join(
        '<circle cx="%s" cy="%s" r="1.3"/>' % (f(x), f(y)) for x, y in dots) + '</g>')
    return svg(T, T, b)


# ---------------------------------------------------------------- Frostie the ice-maker
def maker_svg(frost):
    sw = 4.4   # ~4 px at 0.9 scale
    ol = '#4f8a7a'
    body = '#a9dcc9'
    shade = '#8fcab5'
    hi = '#d4f0e5'
    chrome, chrome_dk, chrome_ol = '#dfe7ea', '#b5c3c9', '#75868f'
    # chubby retro fridge: rounded dome top, 180 wide, base at y 184
    body_d = 'M30 170Q30 184 46 184L194 184Q210 184 210 170L210 112Q210 66 160 64L80 64Q30 66 30 112Z'
    defs = ('<clipPath id="c"><path d="%s"/></clipPath>' % body_d
            + rad_grad('glow', [(0, '#eaf8ff', 0.95), (0.5, '#cdeefc', 0.5), (1, '#cdeefc', 0)])
            + rad_grad('mouth', [(0, '#ffffff', 1), (0.6, '#d9f3ff', 1), (1, '#9fd3ea', 1)], 0.5, 0.6, 0.6))
    b = [ellipse(120, 190, 100, 9, '#24304a', ' opacity="0.2"')]
    for x in (54, 162):
        b.append(rect(x, 176, x + 24, 192, 6, chrome_dk, stroke(chrome_ol, 3.4)))
    b.append(path(body_d, body, stroke(ol, sw)))
    cl = ['<g clip-path="url(#c)">']
    cl.append(path('M176 60Q214 80 214 130L214 190L192 190Q204 140 176 60Z', shade))
    cl.append(path('M44 118Q42 88 70 76Q54 94 54 120Z', hi, ' opacity="0.9"'))
    # door split between the little top freezer door and the main door
    cl.append(path('M0 98H240', 'none', stroke(ol, 3.4)))
    cl.append(path('M0 101.5H240', 'none', stroke(hi, 2, ' stroke-opacity="0.8"')))
    # chrome kick plate
    cl.append(path('M0 166H240V200H0Z', chrome, stroke(chrome_ol, 2.6)))
    cl.append(path('M60 174H180', 'none', stroke(chrome_dk, 2.2)))
    cl.append('</g>')
    b += cl
    b.append(path(body_d, 'none', stroke(ol, sw)))
    # top-door handle (short, horizontal, right) + little badge (left)
    b.append(rect(150, 80, 186, 88, 4, chrome, stroke(chrome_ol, 2.8)))
    b.append(path('M156 82.5H180', 'none', stroke('#ffffff', 1.6)))
    b.append(ellipse(64, 84, 9, 4, chrome, stroke(chrome_ol, 2.2)))
    # cream face panel on the main door
    b.append(rect(48, 108, 192, 160, 24, '#f6f0dc', stroke('#c4b88f', 3)))
    b.append(path('M62 115Q120 110 178 115', 'none', stroke('#ffffff', 2.4, ' stroke-opacity="0.9"')))
    # sleepy happy face
    face = '#3f2a24'
    for ex in (96, 144):
        b.append(path('M%s 128Q%s 137 %s 128' % (f(ex - 10), f(ex), f(ex + 10)), 'none', stroke(face, 4)))
        b.append(path('M%s 131l-3 3M%s 131l3 3' % (f(ex - 8), f(ex + 8)), 'none', stroke(face, 2.2)))
    for cx in (78, 162):
        b.append(ellipse(cx, 142, 10, 6, '#f4a3a0', ' opacity="0.8"'))
        b.append(circle(cx - 3, 140, 1.8, '#ffffff', ' opacity="0.7"'))
    b.append(path('M110 142Q120 152 130 142', '#c96b6b', stroke(face, 3.4)))
    # spout chimney on top + frosty glow
    b.append(ellipse(120, 66, 28, 7, chrome_dk, stroke(chrome_ol, 3)))
    b.append(path('M103 49V66Q120 72 137 66V49Z', chrome, stroke(chrome_ol, 3.4)))
    b.append(path('M108 54V64', 'none', stroke('#ffffff', 2.2)))
    b.append(path('M131 54V64', 'none', stroke(chrome_dk, 2.2)))
    b.append(ellipse(120, 49, 18, 6, chrome, stroke(chrome_ol, 3.4)))
    b.append(ellipse(120, 49.5, 12.5, 3.6, 'url(#mouth)'))
    b.append(ellipse(120, 40, 34, 16, 'url(#glow)'))
    if frost:
        fw, fo = '#f2f9fd', '#9dbccd'
        cap = ('M32 98Q34 68 80 64L160 64Q206 68 208 98Q202 90 196 93Q192 84 184 86Q178 78 168 80'
               'Q160 74 150 77L90 77Q80 74 72 80Q62 78 56 86Q48 84 44 93Q38 90 32 98Z')
        b.append(path(cap, fw, stroke(fo, 2.6)))
        b.append(path('M150 68Q194 70 204 90Q198 86 192 88Q180 74 150 68Z', '#d9e9f2'))
        b.append(rect(150, 80, 186, 88, 4, chrome, stroke(chrome_ol, 2.8)))
        b.append(path('M150 80Q168 76 186 80', 'none', stroke(fw, 3)))
        ic0 = ''.join('M%s 99L%d %dL%s 99Z' % (f(x - 3), x, 99 + ln, f(x + 3)) for x, ln in ((50, 7), (86, 5), (120, 6), (196, 8)))
        b.append(path(ic0, '#e3f2fa', stroke(fo, 1.6)))
        b.append(ellipse(120, 66, 28, 7, fw, stroke(fo, 2.4)))
        b.append(path('M104 50Q120 44 136 50', 'none', stroke(fw, 3.4)))
        # icicles hanging from the face panel and the kick plate edge
        ic = ''
        for x, ln in ((70, 9), (98, 6), (120, 10), (142, 6), (170, 9)):
            ic += 'M%s 160L%d %dL%s 160Z' % (f(x - 3.5), x, 160 + ln, f(x + 3.5))
        for x, ln in ((40, 11), (196, 12)):
            ic += 'M%d 166L%d %dL%d 166Z' % (x - 4, x, 166 + ln, x + 4)
        b.append(path(ic, '#e3f2fa', stroke(fo, 1.8)))
        # frost on the corners of the main door
        b.append(path('M32 160Q38 146 50 150Q46 160 52 166L32 166Z', fw, ' opacity="0.85"'))
        b.append(path('M208 160Q202 146 190 150Q194 160 188 166L208 166Z', fw, ' opacity="0.85"'))
        b.append(path('M38 132l4 -4M40 124l3 -3M202 132l-4 -4', 'none', stroke('#ffffff', 2)))
    return svg(240, 200, b, defs)


# ---------------------------------------------------------------- props
def shadow(cx, cy, rx, ry):
    return ellipse(cx, cy, rx, ry, '#24304a', ' opacity="0.2"')


def jar_counter():
    sw = 4.6
    ol = '#8c6a48'
    b = [shadow(60, 145, 38, 5)]
    body = 'M32 145Q20 145 20 130L20 74Q20 56 36 52L84 52Q100 56 100 74L100 130Q100 145 88 145Z'
    b.append(path(body, '#efe2c8', stroke(ol, sw)))
    b.append(path('M84 54Q98 58 98 76L98 130Q98 143 88 143L74 143Q88 120 84 54Z', '#dccaa8'))
    b.append(path('M28 72Q28 62 36 60', 'none', stroke('#fffaf0', 3.4)))
    b.append(path('M27 82V120', 'none', stroke('#fffaf0', 3.4)))
    # muted blue-grey band
    b.append(path('M21 126H99', 'none', stroke('#9fb0b8', 5)))
    # cookie motif
    b.append(circle(60, 96, 19, '#c99460', stroke('#8a5c34', 3.4)))
    b.append(path('M50 92Q60 84 70 92', 'none', stroke('#dcae7c', 2.4)))
    for x, y in ((52, 98), (64, 90), (68, 102), (57, 106), (60, 96)):
        b.append(circle(x, y, 2.4, '#6e4426'))
    # lid + knob
    b.append(path('M24 54Q28 36 60 34Q92 36 96 54Q60 60 24 54Z', '#d6b483', stroke(ol, sw)))
    b.append(path('M36 46Q48 40 60 40', 'none', stroke('#ead0a6', 2.6)))
    b.append(circle(60, 30, 8, '#d6b483', stroke(ol, sw)))
    b.append(circle(57, 27, 2.2, '#efdcb8'))
    return svg(120, 150, b)


def jar_fridge():
    sw = 4.6
    ol = '#8aa0ac'
    b = [shadow(60, 145, 34, 5)]
    body = ('M44 145Q30 145 30 130L30 84Q30 72 40 64Q48 58 48 46L48 32L72 32L72 46Q72 58 80 64'
            'Q90 72 90 84L90 130Q90 145 76 145Z')
    b.append(path(body, '#f8faf8', stroke(ol, sw)))
    b.append(path('M74 64Q88 74 88 86L88 130Q88 143 76 143L68 143Q80 110 74 64Z', '#e2e9ec'))
    b.append(path('M37 88V126', 'none', stroke('#ffffff', 3.6)))
    # label band (no text): pale blue with a little milk drop
    b.append(path('M31 98H89V120H31Z', '#cfe0e8', stroke('#9db6c3', 2.4)))
    b.append(path('M60 102Q66 110 66 113A6 6 0 0 1 54 113Q54 110 60 102Z', '#ffffff', stroke('#9db6c3', 2)))
    # cap
    b.append(rect(45, 20, 75, 34, 5, '#93b2c2', stroke('#5f8191', 3.6)))
    b.append(path('M50 25H66', 'none', stroke('#bdd3de', 2.2)))
    return svg(120, 150, b)


def jar_freezer():
    sw = 4.4
    b = [shadow(60, 145, 34, 5)]
    pops = [(-12, 40, 34, '#f1bfa8', '#c48a72'), (12, 80, 34, '#f2e3b6', '#bfa874'), (0, 60, 20, '#bfe0d0', '#7ea895')]
    for rot, cx, top, fill, ol in pops:
        g = '<g transform="rotate(%d %d 120)">' % (rot, cx)
        g += path('M%d 100V128' % cx, 'none', stroke('#c9a77a', 6))
        g += rect(cx - 13, top, cx + 13, 104, 13, fill, stroke(ol, sw))
        g += path('M%d %dV%d' % (cx - 6, top + 10, top + 44), 'none', stroke('#ffffff', 3, ' stroke-opacity="0.75"'))
        g += path('M%d %dq6 5 12 0q6 5 12 0' % (cx - 12, top + 8), 'none', stroke('#ffffff', 2.4, ' stroke-opacity="0.8"'))
        g += '</g>'
        b.append(g)
    cup = 'M26 96L94 96L86 145L34 145Z'
    b.append(path(cup, '#c6d7e1', stroke('#6f8a9c', sw)))
    b.append(path('M80 98L92 98L85 143L74 143Z', '#adc3d0'))
    b.append(path('M26 96L94 96', 'none', stroke('#eef5f9', 3)))
    b.append(path('M36 108L40 136', 'none', stroke('#ffffff', 3)))
    b.append(path('M30 120H90', 'none', stroke('#a5bccb', 2.4)))
    return svg(120, 150, b)


def jar_icebox():
    sw = 4.2
    ol = '#4e5898'
    b = [shadow(60, 145, 36, 5)]

    def prism(cx, w, top, rot, fill, fac):
        tip = top - w * 0.9
        d = 'M%s 144L%s %sL%s %sL%s %sL%s 144Z' % (f(cx - w), f(cx - w), f(top), f(cx), f(tip), f(cx + w), f(top), f(cx + w))
        fd = 'M%s 144L%s %sL%s %sL%s 144Z' % (f(cx + 1), f(cx + 1), f(tip + 4), f(cx + w - 2), f(top + 2), f(cx + w - 2))
        hl = 'M%s %sL%s %s' % (f(cx - w + 5), f(top + 8), f(cx - w + 5), f(140))
        return ('<g transform="rotate(%d %s 144)">' % (rot, f(cx)) + path(d, fill, stroke(ol, sw)) + path(fd, fac)
                + path(hl, 'none', stroke('#f1f3ff', 2.6, ' stroke-opacity="0.9"')) + path(d, 'none', stroke(ol, sw))
                + '</g>')
    b.append(prism(40, 12, 80, -16, '#aab6ec', '#8c99d8'))
    b.append(prism(82, 11, 88, 15, '#aab6ec', '#8c99d8'))
    b.append(prism(60, 16, 48, 0, '#bcc6f2', '#9aa6e0'))
    b.append(path(star4_d(52, 60, 6, 1.2), '#ffffff'))
    b.append(path('M24 145Q34 132 50 136Q60 128 72 136Q88 132 98 145Z', '#e4e8fb', stroke('#7c86c2', 2.6)))
    return svg(120, 150, b)


def iso_box(top, left, right, cols, ol, sw):
    tc, lc, rc = cols
    return (path(poly_d(left), lc, stroke(ol, sw)) + path(poly_d(right), rc, stroke(ol, sw))
            + path(poly_d(top), tc, stroke(ol, sw)))


def cube_counter():
    sw = 5
    b = [shadow(50, 75, 46, 5)]
    b.append(ellipse(50, 64, 47, 12, '#f2ede2', stroke('#a9a191', sw)))
    b.append(ellipse(50, 62, 34, 7, '#e6dfd0'))
    top = [(14, 36), (54, 22), (86, 34), (46, 48)]
    left = [(14, 36), (46, 48), (46, 66), (14, 54)]
    right = [(46, 48), (86, 34), (86, 52), (46, 66)]
    b.append(iso_box(top, left, right, ('#f7e4a4', '#ebcd7e', '#dcbb6a'), '#a8823e', 4.4))
    b.append(path('M46 32q8 -7 16 -2q5 5 -3 7', 'none', stroke('#fff6d6', 3)))
    b.append(path('M20 41L42 49', 'none', stroke('#fff4cc', 2.4)))
    return svg(100, 80, b)


def cube_fridge():
    b = [shadow(50, 74, 46, 5)]
    A, B, C = (6, 34), (44, 16), (95, 52)
    top = [A, B, C]
    front = [A, C, (95, 70), (6, 58)]
    ol = '#a27b2c'
    b.append(path(poly_d(front), '#e3bb57', stroke(ol, 4.6)))
    b.append(path(poly_d(top), '#f1d073', stroke(ol, 4.6)))
    for x, y, r in ((28, 50, 5.5), (56, 58, 4.2), (78, 64, 3), (16, 52, 2.6), (44, 62, 2.4)):
        b.append(ellipse(x, y, r, r * 0.8, '#c99c3c'))
    for x, y, r in ((36, 30, 4.4), (58, 40, 3.2), (24, 36, 2.6)):
        b.append(ellipse(x, y, r, r * 0.6, '#ddb555'))
    b.append(path('M16 34L40 23', 'none', stroke('#fbe6a6', 2.6)))
    return svg(100, 80, b)


def cube_freezer():
    b = [shadow(50, 75, 42, 5)]
    top = [(50, 6), (90, 22), (50, 38), (10, 22)]
    left = [(10, 22), (50, 38), (50, 74), (10, 58)]
    right = [(50, 38), (90, 22), (90, 58), (50, 74)]
    b.append(iso_box(top, left, right, ('#eef8fd', '#c7e2ef', '#a9cde0'), '#6c9cb5', 4.8))
    b.append(path('M18 34V56M25 38V45', 'none', stroke('#ffffff', 3.4)))
    b.append(path('M36 16L58 14', 'none', stroke('#ffffff', 3)))
    b.append(path('M36 40Q42 52 38 62', 'none', stroke('#e3f2f9', 2.2)))
    for x, y in ((66, 52), (76, 44), (70, 62)):
        b.append(circle(x, y, 2, '#e8f5fb'))
    return svg(100, 80, b)


def cube_icebox():
    b = [shadow(50, 75, 46, 5)]
    top = [(50, 12), (92, 30), (50, 46), (8, 30)]
    left = [(8, 30), (50, 46), (50, 72), (8, 56)]
    right = [(50, 46), (92, 30), (92, 56), (50, 72)]
    b.append(iso_box(top, left, right, ('#aeb9ea', '#8995d1', '#7682c2'), '#434c8e', 4.6))
    b.append(path('M8 30Q20 20 34 24Q44 14 58 18Q72 16 84 26Q74 30 64 28Q52 34 40 30Q26 36 8 30Z', '#e6eafb',
                  stroke('#7c86c2', 2.2)))
    b.append(path('M62 54L68 46L74 52L80 44M24 46L30 54', 'none', stroke('#c9d0f4', 2)))
    b.append(path('M14 38V50', 'none', stroke('#c9d0f4', 2.6)))
    return svg(100, 80, b)


def bun_counter():
    sw = 4.6
    ol = '#8a5a30'
    b = [shadow(50, 74, 42, 5)]
    b.append(ellipse(50, 54, 42, 20, '#c58a52', stroke(ol, sw)))
    b.append(ellipse(50, 46, 40, 18, '#dba86b', stroke(ol, sw)))
    # swirl
    pts = []
    for i in range(70):
        t = i / 69
        a = t * 3.3 * 2 * math.pi
        r = 3 + t * 33
        pts.append((50 + r * math.cos(a), 46 + 0.46 * r * math.sin(a)))
    b.append(path(poly_d(pts, False), 'none', stroke('#a66a38', 3.4)))
    b.append(path(poly_d([(x, y - 1.6) for x, y in pts[8:]], False), 'none', stroke('#e8bd84', 1.6, ' stroke-opacity="0.8"')))
    # icing drizzle
    b.append(path('M22 40Q30 50 36 38Q44 52 52 38Q58 52 66 40Q72 50 78 42', 'none', stroke('#f8efdc', 3.4)))
    b.append(path('M18 58Q50 70 82 58', 'none', stroke('#a96f3c', 2.2, ' stroke-opacity="0.8"')))
    b = [b[0], '<g transform="translate(0,-4)">'] + b[1:] + ['</g>']
    return svg(100, 80, b)


def bun_fridge():
    sw = 4.6
    ol = '#5c8a4c'
    lobes = [(30, 52, 19), (50, 44, 23), (70, 52, 19), (40, 60, 17), (60, 60, 17), (50, 64, 15)]
    b = [shadow(50, 75, 40, 5)]
    b.append('<g%s>' % stroke(ol, sw * 2) + ''.join(circle(x, y, r, ol) for x, y, r in lobes) + '</g>')
    b.append(''.join(circle(x, y, r, '#abd092') for x, y, r in lobes))
    clip = ''.join('<circle cx="%s" cy="%s" r="%s"/>' % (x, y, r) for x, y, r in lobes)
    defs = '<clipPath id="b">%s</clipPath>' % clip
    b.append('<g clip-path="url(#b)">')
    b.append(path('M0 60Q50 74 100 58L100 90L0 90Z', '#8fbb76'))
    b.append(circle(50, 44, 12, '#c6e3ad'))
    # leaf veins
    b.append(path('M50 30Q46 44 50 56M50 44Q40 46 32 42M50 46Q60 48 68 44M30 52Q34 60 40 64M70 52Q66 60 60 64',
                  'none', stroke('#7ea866', 2.2)))
    b.append(path('M24 46Q28 38 36 38M62 32Q70 34 74 42', 'none', stroke('#d7eec3', 2.4)))
    b.append('</g>')
    b = [b[0], '<g transform="translate(0,-6)">'] + b[1:] + ['</g>']
    return svg(100, 80, b, defs)


def bun_freezer():
    sw = 4.4
    ol = '#7a95a6'
    b = [shadow(50, 75, 42, 5)]
    bag = 'M16 30Q14 24 22 24L78 22Q86 22 85 30L90 64Q91 74 80 74L20 74Q9 74 11 64Z'
    b.append(path(bag, '#e2edf2', stroke(ol, sw)))
    b.append(path('M76 26Q86 28 87 40L90 64Q90 72 80 72L72 72Q84 50 76 26Z', '#cad9e2'))
    # muted green band + pea window
    b.append(path('M12 60Q50 64 90 58L90 66Q90 73 80 73L20 73Q11 73 11 66Z', '#a9c59b'))
    b.append(ellipse(50, 44, 24, 12, '#f4f9fb', stroke('#9db4c2', 2.4)))
    for x, y in ((38, 44), (46, 40), (54, 46), (62, 42), (46, 49), (56, 37)):
        b.append(circle(x, y, 4.4, '#9fc28a', stroke('#6f985e', 1.4)))
        b.append(circle(x - 1.3, y - 1.4, 1.2, '#d7ebc9'))
    # crimped top seal
    b.append(path('M16 30L84 28', 'none', stroke('#b9cbd6', 3)))
    b.append(path('M20 26l4 4l4 -4l4 4l4 -4l4 4l4 -4l4 4l4 -4l4 4l4 -4l4 4l4 -4l4 4l4 -4l4 4',
                  'none', stroke('#9db4c2', 1.4)))
    # frost
    b.append(path('M22 36Q26 32 30 34M70 62l4 -3M20 50l3 -2', 'none', stroke('#ffffff', 2.4)))
    b = [b[0], '<g transform="translate(0,-2)">'] + b[1:] + ['</g>']
    return svg(100, 80, b)


def bun_icebox():
    b = [shadow(50, 74, 46, 5)]
    mound = ('M5 72Q4 58 16 54Q18 40 32 40Q40 26 54 30Q66 22 76 34Q90 36 90 50Q98 56 95 72Z')
    b.append(path('M62 30L70 12M66 22L74 18', 'none', stroke('#7a6458', 3)))
    b.append(path(mound, '#e2e6fb', stroke('#6a73b2', 4.6)))
    b.append(path('M74 36Q88 38 88 52Q95 58 93 70L60 70Q86 58 74 36Z', '#bcc3ea'))
    b.append(path('M8 70Q30 62 50 66Q72 62 93 70Z', '#c6ccef'))
    b.append(path('M22 50Q26 44 32 44M42 36Q48 32 54 33', 'none', stroke('#ffffff', 3)))
    b.append(path('M50 46Q58 52 56 60M24 60Q30 58 34 62', 'none', stroke('#b6bde6', 2.2)))
    b.append(path(star4_d(38, 54, 4.6, 1.1), '#ffffff'))
    b.append(path(star4_d(72, 48, 3.4, 0.9), '#ffffff'))
    b.append(path('M5 72Q50 76 95 72', 'none', stroke('#6a73b2', 4.6)))
    return svg(100, 80, b)


PROPS = {
    'jar': {'counter': jar_counter, 'fridge': jar_fridge, 'freezer': jar_freezer, 'icebox': jar_icebox},
    'cube': {'counter': cube_counter, 'fridge': cube_fridge, 'freezer': cube_freezer, 'icebox': cube_icebox},
    'bun': {'counter': bun_counter, 'fridge': bun_fridge, 'freezer': bun_freezer, 'icebox': bun_icebox},
}


# ---------------------------------------------------------------- particles
def particles():
    out = {}
    out['mote'] = svg(16, 16, [circle(8, 8, 8, 'url(#s)'), circle(8, 8, 2, '#fffaf0')],
                      rad_grad('s', [(0, '#fff3d8', 0.95), (0.45, '#f6deb0', 0.5), (1, '#f6deb0', 0)]))
    wisp = 'M24 62C12 52 34 44 24 32C14 20 34 14 26 2'
    out['steam'] = svg(48, 64, [
        path(wisp, 'none', stroke('#ffffff', 14, ' stroke-opacity="0.18"')),
        path(wisp, 'none', stroke('#ffffff', 8, ' stroke-opacity="0.3"')),
        path(wisp, 'none', stroke('#ffffff', 3.4, ' stroke-opacity="0.55"'))])
    out['mist'] = svg(96, 48, [
        ellipse(48, 28, 46, 18, 'url(#m)'),
        ellipse(32, 28, 24, 11, '#f1f7fb', ' opacity="0.35"'), ellipse(60, 24, 26, 12, '#f4f9fc', ' opacity="0.35"'),
        ellipse(48, 32, 30, 9, '#e6f0f6', ' opacity="0.3"')],
        rad_grad('m', [(0, '#eef6fb', 0.55), (0.6, '#e4eff6', 0.3), (1, '#e4eff6', 0)]))
    arm = ''.join('M12 12L%s %s' % (f(12 + 8.5 * math.cos(a)), f(12 + 8.5 * math.sin(a)))
                  for a in [i * math.pi / 3 - math.pi / 2 for i in range(6)])
    out['snowflake'] = svg(24, 24, [circle(12, 12, 11, 'url(#w)'), path(arm, 'none', stroke('#ffffff', 2.2, ' stroke-opacity="0.9"')),
                                    circle(12, 12, 3.4, '#ffffff')],
                           rad_grad('w', [(0, '#ffffff', 0.7), (0.5, '#eef5ff', 0.3), (1, '#eef5ff', 0)]))
    out['glint'] = svg(24, 24, [circle(12, 12, 8, 'url(#g)'), path(star4_d(12, 12, 11.5, 1.4), '#ffffff'),
                                path(star4_d(12, 12, 5, 0.8), '#ffffff', ' transform="rotate(45 12 12)"'),
                                circle(12, 12, 1.8, '#ffffff')],
                        rad_grad('g', [(0, '#d6ecff', 0.9), (1, '#d6ecff', 0)]))
    out['smoke'] = svg(64, 64, [
        circle(32, 32, 30, 'url(#k)'),
        circle(24, 36, 14, '#eef7fc', ' opacity="0.75"'), circle(38, 30, 15, '#f4fafd', ' opacity="0.8"'),
        circle(32, 40, 12, '#dbeaf4', ' opacity="0.6"'), circle(36, 26, 7, '#ffffff', ' opacity="0.6"')],
        rad_grad('k', [(0, '#e4f1f9', 0.75), (0.6, '#d6e8f3', 0.4), (1, '#d6e8f3', 0)]))
    out['dust'] = svg(32, 32, [circle(16, 16, 15, 'url(#d)'), circle(12, 18, 6, '#ece6dc', ' opacity="0.6"'),
                               circle(19, 15, 6.5, '#f2ede6', ' opacity="0.6"')],
                      rad_grad('d', [(0, '#e2dbcf', 0.75), (0.6, '#e2dbcf', 0.35), (1, '#e2dbcf', 0)]))
    star = 'M16 1Q18 14 31 16Q18 18 16 31Q14 18 1 16Q14 14 16 1Z'
    out['sparkle'] = svg(32, 32, [circle(16, 16, 9, 'url(#p)'), path(star, '#fff6c4', stroke('#e8bf52', 1.4)),
                                  circle(16, 16, 3, '#ffffff')],
                         rad_grad('p', [(0, '#fff8d8', 0.9), (1, '#fff8d8', 0)]))
    out['spark'] = svg(12, 12, [circle(6, 6, 6, 'url(#q)'), circle(6, 6, 2.8, '#ffffff')],
                       rad_grad('q', [(0, '#e6f6ff', 1), (0.6, '#a9dcf5', 0.6), (1, '#a9dcf5', 0)]))
    out['ripple'] = svg(48, 24, [ellipse(24, 12, 21, 9, 'none', stroke('#ffffff', 2.6, ' stroke-opacity="0.8"')),
                                 ellipse(24, 12, 14, 5.5, 'none', stroke('#dff1fb', 1.4, ' stroke-opacity="0.55"'))])
    drop = 'M8 1.5Q14.5 10 14.5 13.5A6.5 6.5 0 0 1 1.5 13.5Q1.5 10 8 1.5Z'
    out['droplet'] = svg(16, 20, [path(drop, '#bfe4f6', stroke('#5f9dbf', 1.3)),
                                  path('M5 12Q5 9.5 7 8', 'none', stroke('#ffffff', 1.4)),
                                  circle(10.5, 15, 1.2, '#e6f6fd')])
    return out


# ---------------------------------------------------------------- palette
PALETTE = {
    'counter': {'banner': '#e9a94f', 'accent': '#c98a4b', 'tint': '#fff2da', 'tintAlpha': 0.06, 'sea': SEA, 'hud': '#7a5232'},
    'fridge': {'banner': '#86bcd8', 'accent': '#5aa2c2', 'tint': '#eef8ff', 'tintAlpha': 0.06, 'sea': SEA, 'hud': '#3f6478'},
    'freezer': {'banner': '#5ea6d6', 'accent': '#7fc6e4', 'tint': '#dcf1ff', 'tintAlpha': 0.08, 'sea': SEA, 'hud': '#2f5876'},
    'icebox': {'banner': '#7d80d8', 'accent': '#a5aaf0', 'tint': '#d6dbff', 'tintAlpha': 0.1, 'sea': SEA, 'hud': '#333a6e'},
}


def main():
    check_contract()
    sizes = {}
    for z in ZONES:
        sizes['levels/%s/ground.svg' % z] = write('levels/%s/ground.svg' % z, GROUNDS[z]())
        for k in ('jar', 'cube', 'bun'):
            sizes['props/%s_%s.svg' % (k, z)] = write('props/%s_%s.svg' % (k, z), PROPS[k][z]())
    sizes['levels/sea.svg'] = write('levels/sea.svg', sea_svg())
    sizes['props/maker.svg'] = write('props/maker.svg', maker_svg(False))
    sizes['props/maker_frost.svg'] = write('props/maker_frost.svg', maker_svg(True))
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
    for k in sizes:
        if k.endswith('ground.svg') and sizes[k] > 60000:
            raise SystemExit('ground too heavy: %s' % k)


if __name__ == '__main__':
    main()
