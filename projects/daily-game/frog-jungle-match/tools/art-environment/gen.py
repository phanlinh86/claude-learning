#!/usr/bin/env python3
"""Environment art generator for Mango's Firefly Match (jungle).

Writes (into game/assets/default/):
  levels/<season>/outside.svg   0 0 960 540, opaque, tileable  (the deep jungle beyond the canopy)
  levels/palette.json           per-season tint/bench/accent + hibiscus ("gears") spots in the wall tile
  room/wall.svg                 0 0 1200 540, tileable jungle canopy frame with three transparent openings
  room/floor.svg                0 0 600 70, tileable mossy bank over a teal stream
  room/gear.svg                 0 0 100 100 hibiscus flower (turned slowly by the renderer)
  particles/*.svg               petal, butterfly, raindrop, splash, leaf, mist, firefly, sparkle, spark

100 % original geometry, Python stdlib only. Usage: python3 tools/art-environment/gen.py
Everything is drawn in daylight colours (the renderer darkens the scene at night).
Tileability: every wavy outline uses sine terms with whole cycles per tile, and every
object that crosses an edge is also drawn shifted by one tile width (wrap()).
Outlines: shapes made of several sub-paths are drawn twice (a fat stroke in the line colour,
then the fill) so only the outer silhouette gets the ~4 px darker outline.
"""
import json
import math
import os
import random

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'game', 'assets', 'default'))


PREC = [2]   # decimals; 1 for the big layers (keeps the files small), 2 for small sprites


def f(v):
    """Compact number formatting."""
    s = (('%%.%df' % PREC[0]) % v).rstrip('0').rstrip('.')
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


# ---------------------------------------------------------------- colour helpers
def hx(c):
    c = c.lstrip('#')
    return [int(c[i:i + 2], 16) for i in (0, 2, 4)]


def mix(a, b, t):
    """a → b by t (0..1)."""
    A, B = hx(a), hx(b)
    return '#%02x%02x%02x' % tuple(int(round(A[i] + (B[i] - A[i]) * t)) for i in range(3))


def lum(c):
    def ch(v):
        v /= 255
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    r, g, b = hx(c)
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)


def contrast(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


# ---------------------------------------------------------------- shape helpers
class Wave:
    """Periodic outline y(x) = base + sum a*sin(2pi k x / W + ph), k whole numbers."""

    def __init__(self, W, base, terms):
        self.W, self.base, self.terms = W, base, terms

    def y(self, x):
        return self.base + sum(a * math.sin(2 * math.pi * k * x / self.W + ph) for a, k, ph in self.terms)

    def path(self, bottom, step=8):
        pts = ['M0 %s' % f(bottom)]
        n = int(self.W / step)
        for i in range(n + 1):
            x = i * self.W / n
            pts.append('L%s %s' % (f(x), f(self.y(x))))
        pts.append('L%s %s Z' % (f(self.W), f(bottom)))
        return ''.join(pts)


def wrap(W, x, ext, fn, out):
    """Call fn(x') for every copy of x (x-W, x, x+W) that touches [0, W]."""
    for dx in (-W, 0, W):
        xx = x + dx
        if xx + ext >= 0 and xx - ext <= W:
            out.append(fn(xx))


def lin_grad(gid, stops, x1=0, y1=0, x2=0, y2=1, units=''):
    s = ''.join('<stop offset="%s" stop-color="%s"%s/>' % (
        f(o), c, (' stop-opacity="%s"' % f(a)) if a is not None else '')
        for o, c, a in [(t + (None,))[:3] for t in stops])
    u = ' gradientUnits="%s"' % units if units else ''
    return ('<linearGradient id="%s" x1="%s" y1="%s" x2="%s" y2="%s"%s>%s</linearGradient>'
            % (gid, f(x1), f(y1), f(x2), f(y2), u, s))


def rad_grad(gid, stops):
    s = ''.join('<stop offset="%s" stop-color="%s" stop-opacity="%s"/>' % (f(o), c, f(a)) for o, c, a in stops)
    return '<radialGradient id="%s" cx="0.5" cy="0.5" r="0.5">%s</radialGradient>' % (gid, s)


def circle(x, y, r, fill, extra=''):
    return '<circle cx="%s" cy="%s" r="%s" fill="%s"%s/>' % (f(x), f(y), f(r), fill, extra)


def ellipse(x, y, rx, ry, fill, extra=''):
    return '<ellipse cx="%s" cy="%s" rx="%s" ry="%s" fill="%s"%s/>' % (f(x), f(y), f(rx), f(ry), fill, extra)


def rect(x, y, w, h, fill, rx=0, extra=''):
    r = (' rx="%s"' % f(rx)) if rx else ''
    return '<rect x="%s" y="%s" width="%s" height="%s"%s fill="%s"%s/>' % (f(x), f(y), f(w), f(h), r, fill, extra)


def poly_d(pts):
    return 'M%sZ' % 'L'.join('%s %s' % (f(a), f(b)) for a, b in pts)


def poly(pts, fill, extra=''):
    return '<path d="%s" fill="%s"%s/>' % (poly_d(pts), fill, extra)


def sk(col, w):
    return ' stroke="%s" stroke-width="%s" stroke-linejoin="round" stroke-linecap="round"' % (col, f(w))


def cd(x, y, r):
    """Circle as a path sub-path (clockwise)."""
    return 'M%s %sa%s %s 0 1 1 %s 0a%s %s 0 1 1 %s 0Z' % (f(x - r), f(y), f(r), f(r), f(2 * r), f(r), f(r), f(-2 * r))


def ed(x, y, rx, ry):
    return 'M%s %sa%s %s 0 1 1 %s 0a%s %s 0 1 1 %s 0Z' % (f(x - rx), f(y), f(rx), f(ry), f(2 * rx), f(rx), f(ry), f(-2 * rx))


def rrect_d(x, y, w, h, r):
    return ('M%s %sH%sA%s %s 0 0 1 %s %sV%sA%s %s 0 0 1 %s %sH%sA%s %s 0 0 1 %s %sV%sA%s %s 0 0 1 %s %sZ' % (
        f(x + r), f(y), f(x + w - r), f(r), f(r), f(x + w), f(y + r), f(y + h - r), f(r), f(r),
        f(x + w - r), f(y + h), f(x + r), f(r), f(r), f(x), f(y + h - r), f(y + r), f(r), f(r), f(x + r), f(y)))


def blob(d, fill, line, w, extra=''):
    """Filled union of sub-paths with an outline only on the outer silhouette (w px wide)."""
    o = ''
    if line and w:
        o += '<path d="%s" fill="%s"%s/>' % (d, line, sk(line, 2 * w))
    return o + '<path d="%s" fill="%s"%s/>' % (d, fill, extra)


_clip_n = [0]


def clipped(d, inner):
    """Draw `inner` clipped to path d (for one-step shading / highlights)."""
    _clip_n[0] += 1
    cid = 'c%d' % _clip_n[0]
    return ('<clipPath id="%s"><path d="%s"/></clipPath><g clip-path="url(#%s)">%s</g>' % (cid, d, cid, inner))



def leaf_d(x, y, L, W, a):
    """A pointed leaf from base (x, y), length L, max width ~W, angle a (radians, 0 = right)."""
    dx, dy = math.cos(a), math.sin(a)
    px, py = -dy, dx
    tx, ty = x + dx * L, y + dy * L
    mx, my = x + dx * L * 0.45, y + dy * L * 0.45
    return 'M%s %sQ%s %s %s %sQ%s %s %s %sZ' % (
        f(x), f(y), f(mx + px * W), f(my + py * W), f(tx), f(ty),
        f(mx - px * W), f(my - py * W), f(x), f(y))


def frond_d(x, y, L, w, a, g):
    """A drooping palm frond: a ribbon along base + dir*L*t + (0, g*L*t^2), width w*sin(pi t)."""
    dx, dy = math.cos(a), math.sin(a)
    n = 10
    left, right = [], []
    for i in range(n + 1):
        t = i / n
        px, py = x + dx * L * t, y + dy * L * t + g * L * t * t
        tx_, ty_ = dx, dy + 2 * g * t
        m = math.hypot(tx_, ty_)
        nx, ny = -ty_ / m, tx_ / m
        ww = w * math.sin(math.pi * min(1, t * 1.15)) if t > 0 else 0
        left.append((px + nx * ww, py + ny * ww))
        right.append((px - nx * ww, py - ny * ww))
    return poly_d(left + right[::-1])


def rib(x, y, L, a, col, w):
    dx, dy = math.cos(a), math.sin(a)
    return '<path d="M%s %sL%s %s" fill="none"%s/>' % (f(x), f(y), f(x + dx * L * 0.85), f(y + dy * L * 0.85), sk(col, w))


def puff_d(x, y, s):
    """A classic cumulus puff, as sub-paths, centred at (x, y), ~92*s wide."""
    return (ed(x, y + 4 * s, 44 * s, 12 * s) + cd(x - 24 * s, y, 15 * s) + cd(x - 3 * s, y - 9 * s, 21 * s) +
            cd(x + 20 * s, y - 1 * s, 16 * s) + cd(x + 34 * s, y + 6 * s, 9 * s))


def soft_cloud(x, y, s, fill, shade, alpha=1.0):
    d = puff_d(x, y, s)
    a = (' opacity="%s"' % f(alpha)) if alpha < 1 else ''
    return '<g%s>%s%s</g>' % (a, '<path d="%s" fill="%s"/>' % (d, fill),
                             clipped(d, ellipse(x + 4 * s, y + 18 * s, 56 * s, 14 * s, shade)))


# ================================================================ OUTSIDE (deep jungle)
W_OUT = 960

SEASONS = {
    # Blossom Season: clear soft sky, pink orchid trees among the green
    'spring': dict(
        sky=[(0, '#97c9e0'), (0.55, '#c9e4e6'), (1, '#e8f1e2')], sun=('#fff6d8', 0.55), sunxy=(170, 92),
        cloud='#ffffff', cloud_sh='#dbe9f0', clouds=4, cloud_a=0.9,
        far='#a9c8bd', mid='#8fb6a0', near='#76a08a', ground='#6c967f',
        cliff='#9db3a6', cliff_sh='#879e92', water='#eef8f8', water_sh='#cfe6ea', fall_w=26,
        trees=['#76a483', '#6a9a7c', '#e7a7c3', '#7aa889'], tree_sh=['#5f8c6c', '#56846a', '#cf88a8', '#62907a'],
        trunk='#7b6a5c', blossom='#fbe3ee', mist=0.18, rain=0, amber=0),
    # Monsoon Rains: grey-blue rain sky, heavy clouds, a full waterfall, deep greens
    'summer': dict(
        sky=[(0, '#7f95a8'), (0.5, '#a8b9c0'), (1, '#c5d1cf')], sun=None, sunxy=(0, 0),
        cloud='#b9c5cc', cloud_sh='#98a7b2', clouds=7, cloud_a=1.0,
        far='#8ea7a4', mid='#72948a', near='#5d8274', ground='#557a6c',
        cliff='#8a9c98', cliff_sh='#74878a', water='#e4f1f4', water_sh='#bcd4dc', fall_w=44,
        trees=['#5d8a6c', '#52805f', '#64916f', '#4f7c62'], tree_sh=['#4a7458', '#416b4f', '#507c5c', '#3f6650'],
        trunk='#6a5d54', blossom=None, mist=0.22, rain=1, amber=0),
    # Falling Leaves: warm golden haze, ochre/amber crowns among the green
    'autumn': dict(
        sky=[(0, '#a9ccd6'), (0.5, '#e6dcbc'), (1, '#f3d9aa')], sun=('#fff0c4', 0.6), sunxy=(760, 120),
        cloud='#fff6e6', cloud_sh='#f0dcc0', clouds=3, cloud_a=0.85,
        far='#bcc3a2', mid='#a3ae86', near='#8b9a72', ground='#80906a',
        cliff='#b0ab92', cliff_sh='#99957e', water='#f4f6ee', water_sh='#dde3d6', fall_w=24,
        trees=['#d6a556', '#86a06c', '#c98945', '#97a86e'], tree_sh=['#b8873e', '#6d8856', '#a96f34', '#7e8f58'],
        trunk='#7d6450', blossom=None, mist=0.14, rain=0, amber=1),
    # Misty Season: pale cool mist, soft hills, low contrast
    'winter': dict(
        sky=[(0, '#bccfd6'), (0.55, '#dbe5e4'), (1, '#edf1ec')], sun=('#fbfbf2', 0.5), sunxy=(560, 100),
        cloud='#f4f7f6', cloud_sh='#dbe4e6', clouds=5, cloud_a=0.8,
        far='#c3d3d1', mid='#a9c1bc', near='#93b0a8', ground='#8aa89f',
        cliff='#b6c6c3', cliff_sh='#a3b4b2', water='#f6fafa', water_sh='#dfe9ea', fall_w=22,
        trees=['#8fad9f', '#86a698', '#98b5a6', '#7f9f92'], tree_sh=['#7a9a8c', '#729385', '#83a294', '#6c8c80'],
        trunk='#8a8a80', blossom=None, mist=0.42, rain=0, amber=0),
}


def jtree(x, gy, h, s, kind, crown, shade, trunk, rnd, line=None, lw=0.0, blossom=None):
    """A jungle tree: 'kapok' (tall trunk, broad layered crown), 'round' (tall trunk, big round crown)
    or 'palm' (leaning trunk, drooping fronds)."""
    o = ''
    top = gy - h
    if kind == 'palm':
        lean = rnd.choice((-1, 1)) * 22 * s
        tx, ty = x + lean, top
        d = 'M%s %sQ%s %s %s %sL%s %sQ%s %s %s %sZ' % (
            f(x - 5 * s), f(gy), f(x - 4 * s + lean * 0.1), f(gy - h * 0.6), f(tx - 2.4 * s), f(ty),
            f(tx + 2.4 * s), f(ty), f(x + 4 * s + lean * 0.1), f(gy - h * 0.6), f(x + 5 * s), f(gy))
        o += blob(d, trunk, line, lw * 0.7 if line else 0)
        fr = ''
        for a, L, g in ((-150, 50, 0.9), (-118, 44, 0.6), (-62, 44, 0.6), (-30, 50, 0.9), (-175, 46, 1.3), (-5, 46, 1.3),
                        (150, 34, 0.6), (30, 34, 0.6), (-90, 34, 0.3)):
            fr += frond_d(tx, ty, L * s, 7 * s, math.radians(a + rnd.uniform(-5, 5)), g)
        o += blob(fr, crown, line, lw)
        o += clipped(fr, ellipse(tx, ty + 14 * s, 50 * s, 9 * s, shade))
        o += circle(tx, ty + 2 * s, 4 * s, shade)
        return o
    tw = 5 * s
    td = 'M%s %sC%s %s %s %s %s %sL%s %sC%s %s %s %s %s %sZ' % (
        f(x - tw * 1.8), f(gy), f(x - tw), f(gy - h * 0.4), f(x - tw * 0.6), f(top + 20 * s), f(x - tw * 0.4), f(top + 8 * s),
        f(x + tw * 0.4), f(top + 8 * s), f(x + tw * 0.6), f(top + 20 * s), f(x + tw), f(gy - h * 0.4), f(x + tw * 1.8), f(gy))
    o += blob(td, trunk, line, lw * 0.7 if line else 0)
    cs = s * 1.45
    if kind == 'kapok':
        for sd in (-1, 1):
            o += '<path d="M%s %sQ%s %s %s %s" fill="none"%s/>' % (
                f(x), f(top + 34 * s), f(x + sd * 18 * s), f(top + 22 * s), f(x + sd * 34 * s), f(top + 12 * s), sk(trunk, 3.2 * s))
        cl = [(-30, 6, 15), (-14, -3, 18), (6, -7, 19), (24, -1, 16), (38, 7, 12), (-42, 10, 10), (0, 8, 17),
              (-22, 12, 12), (22, 12, 12)]
    else:
        cl = [(-16, 4, 17), (0, -10, 21), (16, 2, 18), (-8, 16, 16), (12, 16, 15), (-24, 16, 10), (26, 14, 10)]
    d = ''
    for cx, cy, r in cl:
        r *= cs * rnd.uniform(0.92, 1.08)
        d += cd(x + cx * cs, top + cy * cs, r)
    o += blob(d, crown, line, lw)
    o += clipped(d, ellipse(x + 6 * cs, top + 28 * cs, 56 * cs, 15 * cs, shade))
    o += clipped(d, ellipse(x - 12 * cs, top - 8 * cs, 14 * cs, 5 * cs, mix(crown, '#ffffff', 0.18)))
    if blossom:
        for _ in range(10):
            o += circle(x + rnd.uniform(-38, 38) * cs, top + rnd.uniform(-14, 16) * cs, rnd.uniform(1.6, 2.6) * s, blossom)
    return o


def waterfall(x, top, bot, w, P):
    """A far cliff with a waterfall falling into a misty pool."""
    o = ''
    cl = poly([(x - 70, bot + 30), (x - 58, top + 30), (x - 40, top + 4), (x - 12, top - 6), (x + 14, top - 2),
               (x + 46, top + 10), (x + 64, top + 40), (x + 76, bot + 30)], P['cliff'])
    o += cl
    o += poly([(x + 18, top + 4), (x + 46, top + 12), (x + 64, top + 42), (x + 76, bot + 30), (x + 30, bot + 30)], P['cliff_sh'])
    # moss caps on the cliff
    o += ellipse(x - 30, top + 6, 22, 7, P['mid'])
    o += ellipse(x + 40, top + 12, 20, 6, P['mid'])
    # water
    hw = w / 2
    o += '<path d="M%s %sQ%s %s %s %sL%s %sQ%s %s %s %sZ" fill="%s"/>' % (
        f(x - hw), f(top + 2), f(x - hw - 4), f(top + 8), f(x - hw - 2), f(top + 16), f(x - hw - 6), f(bot),
        f(x + hw + 6), f(bot), f(x + hw + 2), f(top + 16), P['water'])
    o += rect(x - hw - 2, top + 2, w + 4, bot - top, P['water'])
    for i in range(5):
        sx = x - hw + (i + 0.5) * w / 5
        o += rect(sx - 1.4, top + 12 + (i % 2) * 14, 2.8, bot - top - 26 - (i % 3) * 10, P['water_sh'], rx=1.4)
    # plunge foam
    for i, (dx, r) in enumerate([(-hw - 10, 9), (-hw * 0.3, 12), (hw * 0.4, 11), (hw + 10, 9)]):
        o += circle(x + dx, bot + 2, r, '#ffffff', ' opacity="0.85"')
    o += ellipse(x, bot + 8, hw + 34, 10, '#ffffff', ' opacity="0.55"')
    return o


def outside(season):
    P = SEASONS[season]
    W, H = W_OUT, 540
    rnd = random.Random('out-' + season)
    defs = lin_grad('sky', P['sky'])
    b = [rect(0, 0, W, H, 'url(#sky)')]
    # sun: concentric soft rings (no blur)
    if P['sun']:
        col, a = P['sun']
        sx, sy = P['sunxy']
        def sun(xx):
            o = ''
            for r, op in ((90, 0.10), (66, 0.14), (46, 0.22)):
                o += circle(xx, sy, r, col, ' opacity="%s"' % f(op * a / 0.55))
            return o + circle(xx, sy, 30, col, ' opacity="%s"' % f(min(1, a + 0.35)))
        wrap(W, sx, 95, sun, b)
    # clouds
    for i in range(P['clouds']):
        cx = (i + rnd.uniform(0.1, 0.9)) * W / P['clouds']
        cy = rnd.uniform(40, 150) if not P['rain'] else rnd.uniform(10, 110)
        s = rnd.uniform(0.8, 1.4) if not P['rain'] else rnd.uniform(1.4, 2.1)
        wrap(W, cx, 60 * s, lambda xx, cy=cy, s=s: soft_cloud(xx, cy, s, P['cloud'], P['cloud_sh'], P['cloud_a']), b)
    if P['rain']:
        # a low grey rain-cloud band across the top
        b.append('<path d="%s" fill="%s"/>' % (Wave(W, 40, [(10, 3, 0.4), (6, 7, 1.3)]).path(0), P['cloud_sh']))
        b.append('<path d="%s" fill="%s"/>' % (Wave(W, 22, [(8, 4, 1.0), (5, 9, 0.2)]).path(0), P['cloud']))
    # far hills
    far = Wave(W, 268, [(22, 2, 0.6), (12, 5, 2.1), (5, 11, 0.3)])
    b.append('<path d="%s" fill="%s"/>' % (far.path(H), P['far']))
    # far tree line on the far hills (tiny crowns)
    d = ''
    for i in range(48):
        x = i * W / 48 + rnd.uniform(-6, 6)
        r = rnd.uniform(8, 13)
        for xx in (x - W, x, x + W):
            if -20 < xx < W + 20:
                d += cd(xx, far.y(x % W) - 2, r)
    b.append('<path d="%s" fill="%s"/>' % (d, mix(P['far'], P['mid'], 0.45)))
    # the waterfall (one per tile)
    wf_x = 620
    wrap(W, wf_x, 90, lambda xx: waterfall(xx, 150, 300, P['fall_w'], P), b)
    # mist band over the far layer
    if P['mist']:
        for i in range(6):
            mx = i * W / 6 + rnd.uniform(0, 80)
            wrap(W, mx, 150, lambda xx, my=rnd.uniform(280, 310): ellipse(xx, my, 150, 18, '#ffffff', ' opacity="%s"' % f(P['mist'])), b)
    # mid hills + mid trees
    mid = Wave(W, 336, [(16, 3, 1.7), (9, 7, 0.2)])
    b.append('<path d="%s" fill="%s"/>' % (mid.path(H), P['mid']))
    n = 9
    for i in range(n):
        x = (i + rnd.uniform(0.15, 0.85)) * W / n
        k = rnd.randrange(4)
        s = rnd.uniform(0.7, 0.9)
        h = rnd.uniform(120, 165) * s
        kind = ('kapok', 'palm', 'round')[i % 3]
        if kind == 'palm':
            k = 1
        crown = mix(P['trees'][k], P['mid'], 0.35)
        shade = mix(P['tree_sh'][k], P['mid'], 0.35)
        gy = mid.y(x % W) + 6
        bl = P['blossom'] if (P['blossom'] and k == 2) else None
        wrap(W, x, 90, lambda xx, gy=gy, h=h, s=s, kind=kind, crown=crown, shade=shade, bl=bl, seed=i:
             jtree(xx, gy, h, s, kind, crown, shade, mix(P['trunk'], P['mid'], 0.4), random.Random(seed), blossom=bl), b)
    # undergrowth: a lush band of round foliage along the mid hills
    ug = Wave(W, 318, [(10, 4, 0.8), (6, 9, 2.2)])
    d = ''
    for i in range(40):
        x = i * W / 40
        r = 16 + 6 * math.sin(i * 1.7) ** 2
        for xx in (x - W, x, x + W):
            if -30 < xx < W + 30:
                d += cd(xx, ug.y(x) + 8, r)
    ugc = mix(P['trees'][1], P['mid'], 0.3)
    b.append('<path d="%s" fill="%s"/>' % (d + ug.path(H), ugc))
    b.append('<path d="%s" fill="%s"/>' % (Wave(W, 336, [(6, 5, 0.3), (4, 13, 1.5)]).path(H), mix(P['tree_sh'][1], P['mid'], 0.3)))
    if P['mist']:
        for i in range(5):
            mx = i * W / 5 + rnd.uniform(0, 100)
            wrap(W, mx, 170, lambda xx, my=rnd.uniform(345, 370): ellipse(xx, my, 170, 16, '#ffffff', ' opacity="%s"' % f(P['mist'] * 0.8)), b)
    # near ground + big near trees (outlined softly)
    near = Wave(W, 420, [(14, 2, 0.9), (7, 6, 2.4)])
    b.append('<path d="%s" fill="%s"/>' % (near.path(H), P['near']))
    n = 6
    for i in range(n):
        x = (i + rnd.uniform(0.2, 0.8)) * W / n
        k = (i * 3 + 1) % 4 if not P['amber'] else (0, 1, 2, 3, 0, 2)[i]
        if P['blossom']:
            k = (2, 0, 2, 1, 3, 2)[i]
        s = rnd.uniform(0.95, 1.15)
        h = rnd.uniform(250, 320)
        gy = near.y(x % W) + 10
        kind = ('round', 'kapok', 'palm', 'kapok', 'round', 'palm')[i]
        if kind == 'palm':
            k = 1
        crown, shade = P['trees'][k], P['tree_sh'][k]
        line = mix(shade, '#203028', 0.25)
        bl = P['blossom'] if (P['blossom'] and k == 2) else None
        wrap(W, x, 110, lambda xx, gy=gy, h=h, s=s, kind=kind, crown=crown, shade=shade, line=line, bl=bl, seed=100 + i:
             jtree(xx, gy, h, s, kind, crown, shade, P['trunk'], random.Random(seed), line=line, lw=1.5, blossom=bl), b)
    # bottom ferns band
    gnd = Wave(W, 470, [(8, 4, 0.3), (5, 10, 1.1)])
    b.append('<path d="%s" fill="%s"/>' % (gnd.path(H), P['ground']))
    # rain veil (monsoon): faint slanted streaks
    if P['rain']:
        d = ''
        for i in range(140):
            x = rnd.uniform(0, W)
            y = rnd.uniform(60, 520)
            L = rnd.uniform(18, 34)
            for xx in (x - W, x, x + W):
                if -40 < xx < W + 40:
                    d += 'M%s %sl%s %s' % (f(xx), f(y), f(-L * 0.25), f(L))
        b.append('<path d="%s" fill="none" stroke="#e8f0f4" stroke-width="1.6" stroke-linecap="round" opacity="0.35"/>' % d)
    return svg(W, H, b, defs)


# ================================================================ WALL (jungle canopy frame)
W_WALL = 1200
TRUNKS = [0, 400, 800]          # trunk centres; the three openings sit between them (x ≈ 60–340, 460–740, 860–1140)
GEARS = [
    {'x': 228, 'y': 44, 'r': 18},     # top fringe, between the score pill and the sun-clock
    {'x': 588, 'y': 40, 'r': 16},     # top fringe, between the sun-clock and the apple counter
    {'x': 820, 'y': 34, 'r': 16},     # top fringe, right of the apple counter
    {'x': 52, 'y': 104, 'r': 22},     # left frame, where the canopy meets the left trunk
    {'x': 940, 'y': 372, 'r': 15},    # right frame, fern bank beside the board
    {'x': 1086, 'y': 104, 'r': 24},   # right frame (seen in the letterbox on wide screens)
    {'x': 1130, 'y': 400, 'r': 26},   # fern bank (letterbox)
]
C = dict(
    canopy='#3f6d57', canopy_sh='#335c49', leafA='#5a9167', leafB='#4a7f5d', leafC='#6fa676', leafL='#2c5040',
    trunk='#7c6656', trunk_sh='#65513f', trunk_l='#4a3a2e', moss='#6f9a6c',
    vine='#4b7a55', bank='#8db398', bank2='#7ea78b', fernA='#9cc0a5', fernB='#7aa488', fern_l='#668f77',
)


def trunk(cx):
    """A jungle tree trunk centred at cx: slightly curved, buttress roots at the bottom."""
    pts_l = [(cx - 30, 0), (cx - 33, 120), (cx - 31, 220), (cx - 40, 300), (cx - 62, 360), (cx - 90, 420), (cx - 96, 540)]
    pts_r = [(cx + 96, 540), (cx + 86, 420), (cx + 58, 360), (cx + 38, 300), (cx + 30, 220), (cx + 32, 120), (cx + 29, 0)]
    def sm(pts):
        o = ''
        for i in range(1, len(pts)):
            (x0, y0), (x1, y1) = pts[i - 1], pts[i]
            o += 'Q%s %s %s %s' % (f(x0), f(y0), f((x0 + x1) / 2), f((y0 + y1) / 2))
        x, y = pts[-1]
        return o + 'L%s %s' % (f(x), f(y))
    d = 'M%s %s' % (f(pts_l[0][0]), f(-4)) + sm(pts_l) + 'L%s %s' % (f(pts_r[0][0]), f(pts_r[0][1])) + sm(pts_r) + 'Z'
    o = blob(d, C['trunk'], C['trunk_l'], 2)
    sh = 'M%s 0L%s 0L%s 540L%s 540Z' % (f(cx + 8), f(cx + 40), f(cx + 100), f(cx + 30))
    o += clipped(d, '<path d="%s" fill="%s"/>' % (sh, C['trunk_sh']))
    # bark lines and a highlight
    for i, (dx, y0, y1) in enumerate([(-16, 30, 150), (-4, 170, 280), (-20, 240, 330), (12, 60, 190), (16, 230, 300)]):
        o += '<path d="M%s %sQ%s %s %s %s" fill="none"%s opacity="0.55"/>' % (
            f(cx + dx), f(y0), f(cx + dx + 4), f((y0 + y1) / 2), f(cx + dx - 1), f(y1), sk(C['trunk_l'], 2.2))
    o += '<path d="M%s 20L%s 260" fill="none"%s opacity="0.35"/>' % (f(cx - 22), f(cx - 23), sk('#a48c76', 4))
    # moss patches
    o += blob(ed(cx - 18, 210, 14, 6) + ed(cx - 8, 206, 10, 6), C['moss'], '#567f56', 1.5)
    o += blob(ed(cx + 14, 140, 11, 5), C['moss'], '#567f56', 1.5)
    return o


def hanging_leaves(x, y, n, rnd, cols, lw=2):
    """A clump of leaves hanging down from (x, y)."""
    o = ''
    for i in range(n):
        a = math.pi / 2 + rnd.uniform(-0.9, 0.9)
        L = rnd.uniform(30, 48)
        W = L * rnd.uniform(0.32, 0.42)
        bx, by = x + rnd.uniform(-22, 22), y + rnd.uniform(-8, 6)
        c = cols[i % len(cols)]
        o += blob(leaf_d(bx, by, L, W, a), c, C['leafL'], lw)
        o += rib(bx, by, L, a, mix(c, C['leafL'], 0.45), 1.6)
    return o


def vine(x, y0, y1, sway, rnd):
    o = '<path d="M%s %sQ%s %s %s %s" fill="none"%s/>' % (
        f(x), f(y0), f(x + sway), f((y0 + y1) / 2), f(x + sway * 0.4), f(y1), sk(C['vine'], 3.5))
    for i in range(4):
        t = (i + 1) / 5
        # point on the quadratic
        px = (1 - t) ** 2 * x + 2 * (1 - t) * t * (x + sway) + t * t * (x + sway * 0.4)
        py = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * (y0 + y1) / 2 + t * t * y1
        a = math.pi / 2 + (0.9 if i % 2 else -0.9)
        o += blob(leaf_d(px, py, 16, 6, a), C['leafC'], C['leafL'], 1.5)
    o += blob(leaf_d(x + sway * 0.4, y1 - 2, 18, 7, math.pi / 2), C['leafC'], C['leafL'], 1.5)
    return o


def monstera(x, y, s, a, col, sh):
    """A big split jungle leaf (simplified monstera) from base (x, y) pointing at angle a."""
    L, Wd = 80 * s, 34 * s
    d = leaf_d(x, y, L, Wd, a)
    o = blob(d, col, C['leafL'], 2.2)
    dx, dy = math.cos(a), math.sin(a)
    px, py = -dy, dx
    # one-step shade on one half
    hx_, hy_ = x + dx * L * 0.5, y + dy * L * 0.5
    o += clipped(d, ellipse(hx_ - px * Wd * 0.45, hy_ - py * Wd * 0.45, L * 0.6, Wd * 0.4, sh,
                            ' transform="rotate(%s %s %s)"' % (f(math.degrees(a)), f(hx_ - px * Wd * 0.45), f(hy_ - py * Wd * 0.45))))
    o += rib(x, y, L, a, C['leafL'], 2)
    # slits (in the canopy colour, read as holes)
    for t in (0.35, 0.55, 0.72):
        for sd in (-1, 1):
            mx, my = x + dx * L * t, y + dy * L * t
            ex, ey = mx + sd * px * Wd * 0.62 + dx * 6 * s, my + sd * py * Wd * 0.62 + dy * 6 * s
            o += '<path d="M%s %sL%s %s" fill="none"%s/>' % (
                f(mx + sd * px * Wd * 0.22), f(my + sd * py * Wd * 0.22), f(ex), f(ey), sk(C['leafL'], 2.4))
    return o


def fern(x, y, L, a0, curl, col, line, lw=1.6):
    """An arching fern frond from (x, y)."""
    o = ''
    d = ''
    pts = []
    n = 7
    for i in range(n + 1):
        t = i / n
        a = a0 + curl * t
        if i == 0:
            px, py = x, y
        else:
            px, py = pts[-1][0] + math.cos(a) * L / n, pts[-1][1] + math.sin(a) * L / n
        pts.append((px, py, a))
    for i, (px, py, a) in enumerate(pts[1:], 1):
        ll = (1 - i / (n + 1)) * L * 0.28 + 4
        for sd in (-1, 1):
            d += leaf_d(px, py, ll, ll * 0.32, a + sd * 1.1)
    d += 'M%s %s' % (f(x), f(y)) + ''.join('L%s %s' % (f(p[0]), f(p[1])) for p in pts[1:]) + \
         ''.join('L%s %s' % (f(p[0] + 1.5), f(p[1] + 1.5)) for p in reversed(pts)) + 'Z'
    if col is None:
        return d
    o += blob(d, col, line, lw)
    return o


def wall():
    W, H = W_WALL, 540
    rnd = random.Random('wall')
    defs = lin_grad('bank', [(0, C['bank']), (1, C['bank2'])])
    b = []
    # --- lower fern bank (behind the board): calm, soft, low contrast
    bank = Wave(W, 304, [(7, 3, 0.4), (4, 8, 1.9)])
    # back fronds poking up over the bank top (behind the bank fill)
    fd = []      # all back fronds in one path (one outline around the silhouette)
    for i in range(24):
        x = i * W / 24 + rnd.uniform(-8, 8)
        a0 = -math.pi / 2 + rnd.uniform(-0.7, 0.7)
        L = rnd.uniform(40, 62)
        wrap(W, x, 110, lambda xx, x0=x, a0=a0, L=L: fern(xx, bank.y(x0 % W) + 14, L, a0, 0.5 if a0 < -math.pi / 2 else -0.5,
                                                      None, None), fd)
    b.append(blob(''.join(fd), C['fernB'], C['fern_l'], 1.6))
    b.append('<path d="%s" fill="url(#bank)"/>' % bank.path(H))
    # soft leaf shapes inside the bank (very low contrast)
    for i in range(22):
        x = rnd.uniform(0, W)
        y = rnd.uniform(340, 520)
        a = -math.pi / 2 + rnd.uniform(-1.2, 1.2)
        L = rnd.uniform(40, 70)
        c = mix(C['bank'], C['bank2'], rnd.uniform(0.4, 1.0))
        c = mix(c, '#ffffff' if i % 2 else '#4f7c62', 0.07)
        wrap(W, x, 90, lambda xx, y=y, a=a, L=L, c=c: '<path d="%s" fill="%s"/>' % (leaf_d(xx, y, L, L * 0.34, a), c), b)
    # front fronds along the bank top
    fd = []
    for i in range(15):
        x = i * W / 15 + rnd.uniform(-10, 10)
        a0 = -math.pi / 2 + rnd.choice((-1, 1)) * rnd.uniform(0.3, 0.9)
        L = rnd.uniform(46, 70)
        wrap(W, x, 110, lambda xx, x0=x, a0=a0, L=L: fern(xx, bank.y(x0 % W) + 26, L, a0, 0.6 if a0 < -math.pi / 2 else -0.6,
                                                      None, None), fd)
    b.append(blob(''.join(fd), C['fernA'], C['fern_l'], 1.6))
    # --- trunks
    for cx in TRUNKS:
        wrap(W, cx, 100, trunk, b)
    # vines hanging into the openings, near the trunks
    for cx in TRUNKS:
        for sd, y1, sw in ((1, 236, 10), (-1, 196, -8)):
            x = cx + sd * 50 + rnd.uniform(-4, 4)
            wrap(W, x, 30, lambda xx, y1=y1, sw=sw, seed=cx: vine(xx, 70, y1, sw, random.Random(seed)), b)
    # big monstera leaves at the trunk feet (overlap the opening bottoms)
    for cx in TRUNKS:
        def leaves(xx):
            o = monstera(xx - 36, 316, 0.9, math.radians(-150), C['leafA'], C['leafB'])
            o += monstera(xx + 34, 322, 0.85, math.radians(-28), C['leafB'], C['canopy'])
            o += monstera(xx - 6, 330, 0.7, math.radians(-95), C['leafC'], C['leafA'])
            return o
        wrap(W, cx, 120, leaves, b)
    # --- canopy band with a leafy fringe (top y 0–~95)
    can = Wave(W, 62, [(10, 3, 1.2), (6, 9, 0.4), (3, 17, 2.0)])
    b.append(blob(can.path(-10), C['canopy'], C['leafL'], 2))
    b.append('<path d="%s" fill="%s"/>' % (Wave(W, 26, [(8, 5, 0.1), (4, 11, 1.4)]).path(-10), C['canopy_sh']))
    # thicker canopy above each trunk (frames the openings' top corners)
    for cx in TRUNKS:
        def corner(xx):
            d = cd(xx - 44, 70, 34) + cd(xx + 44, 72, 34) + cd(xx, 58, 46)
            return blob(d, C['canopy'], C['leafL'], 2)
        wrap(W, cx, 90, corner, b)
    # hanging leaf clumps along the canopy edge
    for i in range(26):
        x = i * W / 26 + rnd.uniform(-10, 10)
        near_trunk = min(abs(((x - t + 600) % 1200) - 600) for t in TRUNKS) < 80
        y = can.y(x % W) + (26 if near_trunk else 4)
        n = 5 if near_trunk else 3
        seed = 'h%d' % i
        wrap(W, x, 90, lambda xx, y=y, n=n, seed=seed: hanging_leaves(xx, y, n, random.Random(seed),
                                                                    [C['leafA'], C['leafB'], C['leafC']]), b)
    # light leaf tops (highlights) along the top
    for i in range(34):
        x = i * W / 34 + rnd.uniform(-8, 8)
        y = rnd.uniform(8, 30)
        a = rnd.uniform(0, 2 * math.pi)
        wrap(W, x, 50, lambda xx, y=y, a=a: blob(leaf_d(xx, y, 30, 11, a), C['leafC'], C['leafL'], 1.6), b)
    return svg(W, H, b, defs)


# ================================================================ FLOOR (mossy bank over a stream)
def floor():
    W, H = 600, 70
    rnd = random.Random('floor')
    defs = lin_grad('water', [(0, '#3f8f93'), (0.35, '#57aaa8'), (1, '#4a9a9e')])
    b = []
    # water
    b.append(rect(0, 14, W, H - 14, 'url(#water)'))
    # bank shadow on the water
    b.append('<path d="%s" fill="#357b80" opacity="0.6"/>' % Wave(W, 27, [(2.5, 4, 0.2), (1.5, 9, 1.0)]).path(0))
    # ripples
    d = ''
    for i in range(30):
        x = rnd.uniform(0, W)
        y = rnd.uniform(34, 66)
        L = rnd.uniform(10, 26)
        for xx in (x - W, x, x + W):
            if -30 < xx < W + 30:
                d += 'M%s %sq%s %s %s 0' % (f(xx), f(y), f(L / 2), f(-2.5), f(L))
    b.append('<path d="%s" fill="none" stroke="#bfe8e2" stroke-width="2.2" stroke-linecap="round" opacity="0.75"/>' % d)
    d = ''
    for i in range(14):
        x = rnd.uniform(0, W)
        y = rnd.uniform(38, 64)
        r = rnd.uniform(1.0, 1.8)
        for xx in (x - W, x, x + W):
            if -10 < xx < W + 10:
                d += cd(xx, y, r)
    b.append('<path d="%s" fill="#e6fbf6" opacity="0.8"/>' % d)
    # mossy bank (y 0–~20): wavy top, wavy lower lip
    top = Wave(W, 7, [(2.5, 3, 0.7), (1.5, 8, 2.0)])
    lip = Wave(W, 21, [(3, 5, 1.1), (2, 11, 0.3)])
    pts = ['M0 %s' % f(top.y(0))]
    for i in range(1, 101):
        x = i * W / 100
        pts.append('L%s %s' % (f(x), f(top.y(x))))
    for i in range(100, -1, -1):
        x = i * W / 100
        pts.append('L%s %s' % (f(x), f(lip.y(x))))
    dbank = ''.join(pts) + 'Z'
    b.append('<path d="%s" fill="#6e9a5e"%s/>' % (dbank, sk('#4c7444', 3)))
    # one-step shade on the lower half of the bank + light moss on top
    sh = Wave(W, 15, [(2, 6, 0.5), (1.5, 13, 1.2)]).path(30)
    b.append(clipped(dbank, '<path d="%s" fill="#5d8a52"/>' % sh))
    d = ''
    for i in range(40):
        x = i * W / 40 + rnd.uniform(-4, 4)
        for xx in (x - W, x, x + W):
            if -10 < xx < W + 10:
                d += ed(xx, top.y(x % W) + 3, rnd.uniform(5, 9), 2.4)
    b.append(clipped(dbank, '<path d="%s" fill="#86b072"/>' % d))
    # pebbles along the lip
    for i in range(16):
        x = (i + rnd.uniform(0.1, 0.9)) * W / 16
        rx = rnd.uniform(5, 9)
        ry = rx * rnd.uniform(0.55, 0.7)
        c = rnd.choice(['#c9bfae', '#b8b0a2', '#d6ccb8', '#a9a597'])
        y = lip.y(x) - ry * 0.4
        def peb(xx, y=y, rx=rx, ry=ry, c=c):
            dd = ed(xx, y, rx, ry)
            return (blob(dd, c, mix(c, '#3a3a34', 0.45), 1.5) + clipped(dd, ellipse(xx + rx * 0.2, y + ry * 0.7, rx, ry * 0.6, mix(c, '#3a3a34', 0.18)))
                    + ellipse(xx - rx * 0.35, y - ry * 0.35, rx * 0.3, ry * 0.22, '#ffffff', ' opacity="0.6"'))
        wrap(W, x, 12, peb, b)
    # grass tufts on the bank top
    d = ''
    for i in range(22):
        x = rnd.uniform(0, W)
        for xx in (x - W, x, x + W):
            if -10 < xx < W + 10:
                y = top.y(x % W) + 2
                d += 'M%s %sl-3 -7M%s %sl0 -8M%s %sl3 -6' % (f(xx - 2), f(y), f(xx), f(y), f(xx + 2), f(y))
    b.append('<path d="%s" fill="none"%s/>' % (d, sk('#5f8c50', 2)))
    return svg(W, H, b, defs)


# ================================================================ GEAR (hibiscus flower)
def gear():
    b = []
    cx = cy = 50
    d = ''
    for i in range(5):
        a = math.radians(-90 + i * 72)
        px, py = cx + math.cos(a) * 21, cy + math.sin(a) * 21
        # rounded fan petal: an ellipse oriented along the radius
        d += '<ellipse cx="%s" cy="%s" rx="23" ry="19" transform="rotate(%s %s %s)"/>' % (f(px), f(py), f(math.degrees(a)), f(px), f(py))
    line, fill, shade = '#c2455e', '#ff7f8e', '#ef5f76'
    b.append('<g fill="%s"%s>%s</g>' % (line, sk(line, 8), d))
    b.append('<g fill="%s">%s</g>' % (fill, d))
    # one-step shade: a darker inner star + veins
    for i in range(5):
        a = math.radians(-90 + i * 72)
        px, py = cx + math.cos(a) * 14, cy + math.sin(a) * 14
        b.append('<ellipse cx="%s" cy="%s" rx="14" ry="9" fill="%s" transform="rotate(%s %s %s)"/>' % (
            f(px), f(py), shade, f(math.degrees(a)), f(px), f(py)))
        for dv in (-0.28, 0, 0.28):
            ex, ey = cx + math.cos(a + dv) * 34, cy + math.sin(a + dv) * 34
            b.append('<path d="M%s %sL%s %s" fill="none"%s opacity="0.6"/>' % (f(cx), f(cy), f(ex), f(ey), sk('#d94e68', 1.6)))
        hx_, hy_ = cx + math.cos(a + 0.35) * 32, cy + math.sin(a + 0.35) * 32
        b.append(ellipse(hx_, hy_, 4.5, 2.6, '#ffd2d8', ' opacity="0.9" transform="rotate(%s %s %s)"' % (f(math.degrees(a) + 90), f(hx_), f(hy_))))
    # dark eye + yellow stamen column
    b.append(circle(cx, cy, 10, '#b0284a'))
    b.append(circle(cx, cy, 5.5, '#8a1d3a'))
    sx, sy = cx + 22, cy - 15
    b.append('<path d="M%s %sQ%s %s %s %s" fill="none"%s/>' % (f(cx), f(cy), f(cx + 12), f(cy - 4), f(sx), f(sy), sk('#e8a33a', 3.4)))
    for dx, dy in ((0, 0), (-4, 2), (3, 3), (-1, -4), (4, -3)):
        b.append(circle(sx + dx, sy + dy, 2.6, '#ffd84a', ' stroke="#c98a1e" stroke-width="1"'))
    return svg(100, 100, b)


# ================================================================ PARTICLES
def particles():
    out = {}
    # petal: a pink orchid petal
    d = 'M10 18.6C5.2 15.4 3.2 9.6 4.6 5.6C5.8 2.2 8.4 1.2 10 1.4C11.8 1.2 14.4 2.4 15.4 5.8C16.6 9.8 14.6 15.4 10 18.6Z'
    out['petal'] = svg(20, 20, [blob(d, '#f6b4cf', '#c46f96', 1.2), clipped(d, ellipse(12.5, 13, 5, 6, '#e894b8')),
                                '<path d="M10 16.5Q9.4 10 10 4.5" fill="none"%s opacity="0.6"/>' % sk('#d07aa0', 0.9),
                                ellipse(7.2, 7, 1.6, 2.4, '#fff1f6', ' opacity="0.9"')])
    # butterfly: blue-morpho-ish, wings open, seen from above (head up)
    wings = ('M12 9C8 2 2 1 1.5 4.5C1 8 5 10 11 10Z' + 'M12 9C16 2 22 1 22.5 4.5C23 8 19 10 13 10Z' +
             'M11.5 10.5C7 11 3.5 14 5 17C6.5 19 10 16 11.8 12Z' + 'M12.5 10.5C17 11 20.5 14 19 17C17.5 19 14 16 12.2 12Z')
    out['butterfly'] = svg(24, 20, [
        blob(wings, '#4ea6e6', '#1d5a92', 1.1),
        clipped(wings, ellipse(12, 6, 13, 3.2, '#7cc6f4') + ellipse(12, 18, 13, 3, '#2f7fc0')),
        circle(4.6, 5, 0.9, '#ffffff'), circle(19.4, 5, 0.9, '#ffffff'),
        ellipse(12, 11, 1.4, 5.2, '#3a2a3a'), circle(12, 5.6, 1.4, '#3a2a3a'),
        '<path d="M11.6 4.6Q10.5 2 9.2 1.4M12.4 4.6Q13.5 2 14.8 1.4" fill="none"%s/>' % sk('#3a2a3a', 0.7)])
    # raindrop: a soft streak, falling down (+y)
    defs = lin_grad('rd', [(0, '#dceffa', 0), (0.6, '#cfe8f7', 0.7), (1, '#eaf6ff', 1)])
    out['raindrop'] = svg(8, 24, ['<path d="M4 1C5 8 6.6 15 6.6 19A2.6 2.6 0 0 1 1.4 19C1.4 15 3 8 4 1Z" fill="url(#rd)"/>',
                                  ellipse(3.4, 19, 0.9, 1.6, '#ffffff', ' opacity="0.9"')], defs)
    # splash: a little crown splash (base at the bottom)
    d = ('M2 11Q6 9 8 4Q9 8 10 9Q11 3 12 1Q13 3 14 9Q15 8 16 4Q18 9 22 11Z')
    out['splash'] = svg(24, 12, [blob(d, '#cbe9f6', '#6fa6c4', 1), ellipse(12, 11, 9, 1.2, '#e8f7fd'),
                                 circle(4, 4, 1.2, '#cbe9f6', ' stroke="#6fa6c4" stroke-width="0.8"'),
                                 circle(20, 3, 1.2, '#cbe9f6', ' stroke="#6fa6c4" stroke-width="0.8"')])
    # leaf: an amber jungle leaf
    d = leaf_d(3, 17, 19, 7.5, math.radians(-45))
    out['leaf'] = svg(20, 20, [blob(d, '#e4a543', '#a3631d', 1.2), clipped(d, poly([(3, 17), (18, 2), (20, 20)], '#cc8a2e')),
                               rib(3, 17, 19, math.radians(-45), '#a3631d', 1), ellipse(8, 9.5, 1.6, 2.6, '#fbd98c', ' opacity="0.85" transform="rotate(45 8 9.5)"')])
    # mist: concentric low-opacity circles (no blur)
    b = []
    for r, op in ((31, 0.07), (27, 0.08), (23, 0.1), (19, 0.12), (15, 0.14), (11, 0.16)):
        b.append(circle(32, 32, r, '#ffffff', ' opacity="%s"' % f(op)))
    out['mist'] = svg(64, 64, b)
    # firefly: glowing tail at the bottom, head up
    out['firefly'] = svg(16, 16, [
        circle(8, 11, 6.5, '#fff27a', ' opacity="0.28"'), circle(8, 11, 4.6, '#fff27a', ' opacity="0.45"'),
        ellipse(8, 11, 2.8, 3, '#ffe45c', ' stroke="#e0a91c" stroke-width="0.8"'),
        ellipse(8, 7, 2.2, 2.8, '#8a5a1e', ' stroke="#5e3c14" stroke-width="0.8"'),
        circle(8, 3.6, 1.6, '#5e3c14'),
        ellipse(4.6, 6, 3, 1.7, '#fff6dc', ' opacity="0.9" stroke="#d9c79a" stroke-width="0.6" transform="rotate(-25 4.6 6)"'),
        ellipse(11.4, 6, 3, 1.7, '#fff6dc', ' opacity="0.9" stroke="#d9c79a" stroke-width="0.6" transform="rotate(25 11.4 6)"'),
        circle(7.2, 10.2, 0.9, '#ffffff', ' opacity="0.9"')])
    # sparkle: four-point star
    d = 'M16 1Q18 14 31 16Q18 18 16 31Q14 18 1 16Q14 14 16 1Z'
    out['sparkle'] = svg(32, 32, [blob(d, '#ffe680', '#e3a92a', 1.4), clipped(d, poly([(16, 16), (31, 16), (16, 31), (1, 16)], '#ffd24d')),
                                  circle(16, 16, 3.2, '#fffbe6'), ellipse(14.6, 9, 1, 3, '#fffbe6', ' opacity="0.9"')])
    # spark: a round bit
    out['spark'] = svg(12, 12, [circle(6, 6, 5.2, '#ffe680', ' stroke="#e3a92a" stroke-width="1.2"'), circle(6.8, 7, 2.6, '#ffd24d'),
                                circle(4.6, 4.4, 1.6, '#ffffff', ' opacity="0.9"')])
    return out


# bench: warm light wood / cream (contrast orchid card backs #7a4fb5 and cream faces #fffaf0)
PALETTE = {
    'spring': {'tint': '#ffe4ef', 'tintAlpha': 0.05, 'bench': '#eccfa6', 'accent': '#e27aa3'},
    'summer': {'tint': '#cfe3ea', 'tintAlpha': 0.07, 'bench': '#e2c79a', 'accent': '#3f9aa0'},
    'autumn': {'tint': '#ffd59c', 'tintAlpha': 0.08, 'bench': '#e8c591', 'accent': '#d9822e'},
    'winter': {'tint': '#e2ecf2', 'tintAlpha': 0.08, 'bench': '#e6d6bb', 'accent': '#7fa8bd'},
}
OBSOLETE = ['blossom', 'sunmote', 'snowflake', 'steam', 'bubble']


def main():
    PREC[0] = 1
    for s in SEASONS:
        write('levels/%s/outside.svg' % s, outside(s))
    write('room/wall.svg', wall())
    write('room/floor.svg', floor())
    PREC[0] = 2
    write('room/gear.svg', gear())
    for k, v in particles().items():
        write('particles/%s.svg' % k, v)
    for k in OBSOLETE:
        p = os.path.join(OUT, 'particles', k + '.svg')
        if os.path.exists(p):
            os.remove(p)
    pal = dict(PALETTE)
    pal['gears'] = GEARS
    write('levels/palette.json', json.dumps(pal, indent=2) + '\n')
    for s, p in PALETTE.items():
        print('%-7s bench %s  vs card back %.2f  vs card face %.2f' % (
            s, p['bench'], contrast(p['bench'], '#7a4fb5'), contrast(p['bench'], '#fffaf0')))
    print('written to', OUT)


if __name__ == '__main__':
    main()
