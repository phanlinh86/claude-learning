#!/usr/bin/env python3
"""Environment art generator for Nimbi's Toybox Tunes (inside a giant toy chest).

Writes (into game/assets/default/):
  levels/<zone>/outside.svg   0 0 960 540, opaque, tileable  (what you see through the chest frame)
                              zones: shelf (Top Shelf), blocks (Block Bin), plush (Plushie Pile),
                              treasure (Treasure Bottom, starry indigo velvet)
  levels/palette.json         per-zone tint/bench/accent + pinwheel ("gears") spots in the wall tile
  room/wall.svg               0 0 1200 540, tileable toy-chest frame: three transparent openings (y 92-298),
                              a wooden rim on top, a calm cream-felt panel below y 300
  room/floor.svg              0 0 600 70, tileable toy train track on warm planks
  room/gear.svg               0 0 100 100 toy pinwheel (turned slowly by the renderer)
  particles/*.svg             mote, block, feather, fluff, star, note, sparkle, spark, confetti

100 % original geometry, Python stdlib only. Usage: python3 tools/art-environment/gen.py
Tileability: every wavy outline uses sine terms with whole cycles per tile, stripes use a period that
divides the tile width, and every object that crosses an edge is also drawn shifted by one tile (wrap()).
Outlines: shapes made of several sub-paths are drawn twice (a fat stroke in the line colour, then the
fill) so only the outer silhouette gets the darker outline.
The renderer draws the wall unscrolled (tile x = screen x), so the frame is laid out against the HUD:
posts at x 0/400/800, openings x 44-356, 444-756, 844-1156.
"""
import json
import math
import os
import random

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'game', 'assets', 'default'))

PREC = [2]   # decimals; 1 for the big layers (keeps the files small), 2 for small sprites


def f(v):
    s = (('%%.%df' % PREC[0]) % v).rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def svg(w, h, body, defs=''):
    d = '<defs>%s</defs>' % defs if defs else ''
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %s %s" width="%s" height="%s">'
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


def path(d, fill, extra=''):
    return '<path d="%s" fill="%s"%s/>' % (d, fill, extra)


def sk(col, w):
    return ' stroke="%s" stroke-width="%s" stroke-linejoin="round" stroke-linecap="round"' % (col, f(w))


def line(d, col, w, extra=''):
    return '<path d="%s" fill="none"%s%s/>' % (d, sk(col, w), extra)


def cd(x, y, r):
    return 'M%s %sa%s %s 0 1 1 %s 0a%s %s 0 1 1 %s 0Z' % (f(x - r), f(y), f(r), f(r), f(2 * r), f(r), f(r), f(-2 * r))


def ed(x, y, rx, ry):
    return 'M%s %sa%s %s 0 1 1 %s 0a%s %s 0 1 1 %s 0Z' % (f(x - rx), f(y), f(rx), f(ry), f(2 * rx), f(rx), f(ry), f(-2 * rx))


def rrect_d(x, y, w, h, r):
    r = min(r, w / 2, h / 2)
    return ('M%s %sH%sA%s %s 0 0 1 %s %sV%sA%s %s 0 0 1 %s %sH%sA%s %s 0 0 1 %s %sV%sA%s %s 0 0 1 %s %sZ' % (
        f(x + r), f(y), f(x + w - r), f(r), f(r), f(x + w), f(y + r), f(y + h - r), f(r), f(r),
        f(x + w - r), f(y + h), f(x + r), f(r), f(r), f(x), f(y + h - r), f(y + r), f(r), f(r), f(x + r), f(y)))


def blob(d, fill, ln, w, extra=''):
    """Filled union of sub-paths with an outline only on the outer silhouette (w px wide)."""
    o = ''
    if ln and w:
        o += '<path d="%s" fill="%s"%s/>' % (d, ln, sk(ln, 2 * w))
    return o + '<path d="%s" fill="%s"%s/>' % (d, fill, extra)


_clip_n = [0]


def clipped(d, inner):
    _clip_n[0] += 1
    cid = 'c%d' % _clip_n[0]
    return '<clipPath id="%s"><path d="%s"/></clipPath><g clip-path="url(#%s)">%s</g>' % (cid, d, cid, inner)


def star_d(cx, cy, R, r=None, n=5, rot=-90):
    r = R * 0.48 if r is None else r
    pts = []
    for i in range(2 * n):
        a = math.radians(rot + i * 180 / n)
        rr_ = R if i % 2 == 0 else r
        pts.append((cx + math.cos(a) * rr_, cy + math.sin(a) * rr_))
    return poly_d(pts)


def round_star_d(cx, cy, R, r, n=5, rot=-90):
    """A puffy star (rounded tips) built with quadratic curves through the inner points."""
    o = ''
    pts = []
    for i in range(2 * n):
        a = math.radians(rot + i * 180 / n)
        rr_ = R if i % 2 == 0 else r
        pts.append((cx + math.cos(a) * rr_, cy + math.sin(a) * rr_))
    m = [((pts[i][0] + pts[(i + 1) % len(pts)][0]) / 2, (pts[i][1] + pts[(i + 1) % len(pts)][1]) / 2) for i in range(len(pts))]
    o = 'M%s %s' % (f(m[-1][0]), f(m[-1][1]))
    for i in range(len(pts)):
        o += 'Q%s %s %s %s' % (f(pts[i][0]), f(pts[i][1]), f(m[i][0]), f(m[i][1]))
    return o + 'Z'


def heart_d(cx, cy, s):
    return ('M%s %sC%s %s %s %s %s %sC%s %s %s %s %s %sC%s %s %s %s %s %sC%s %s %s %s %s %sZ' % (
        f(cx), f(cy + s * 0.9),
        f(cx - s * 0.2), f(cy + s * 0.7), f(cx - s), f(cy + s * 0.2), f(cx - s), f(cy - s * 0.25),
        f(cx - s), f(cy - s * 0.75), f(cx - s * 0.3), f(cy - s * 0.95), f(cx), f(cy - s * 0.45),
        f(cx + s * 0.3), f(cy - s * 0.95), f(cx + s), f(cy - s * 0.75), f(cx + s), f(cy - s * 0.25),
        f(cx + s), f(cy + s * 0.2), f(cx + s * 0.2), f(cy + s * 0.7), f(cx), f(cy + s * 0.9)))


def moon_d(cx, cy, r):
    """A crescent opening to the right."""
    return 'M%s %sA%s %s 0 1 0 %s %sA%s %s 0 1 1 %s %sZ' % (
        f(cx + r * 0.35), f(cy - r * 0.94), f(r), f(r), f(cx + r * 0.35), f(cy + r * 0.94),
        f(r * 0.78), f(r * 0.78), f(cx + r * 0.35), f(cy - r * 0.94))


def shape_d(kind, cx, cy, r):
    if kind == 'circle':
        return cd(cx, cy, r * 0.8)
    if kind == 'triangle':
        return poly_d(
            [(cx, cy - r * 0.85), (cx + r * 0.9, cy + r * 0.7), (cx - r * 0.9, cy + r * 0.7)])
    if kind == 'star':
        return round_star_d(cx, cy + r * 0.05, r * 0.98, r * 0.46)
    if kind == 'heart':
        return heart_d(cx, cy, r * 0.82)
    if kind == 'diamond':
        return poly_d([(cx, cy - r * 0.9), (cx + r * 0.72, cy), (cx, cy + r * 0.9), (cx - r * 0.72, cy)])
    if kind == 'moon':
        return moon_d(cx - r * 0.1, cy, r * 0.82)
    if kind == 'plus':
        a, b = r * 0.28, r * 0.82
        return poly_d([(cx - a, cy - b), (cx + a, cy - b), (cx + a, cy - a), (cx + b, cy - a), (cx + b, cy + a), (cx + a, cy + a),
                       (cx + a, cy + b), (cx - a, cy + b), (cx - a, cy + a), (cx - b, cy + a), (cx - b, cy - a), (cx - a, cy - a)])
    return rrect_d(cx - r * 0.66, cy - r * 0.66, r * 1.32, r * 1.32, r * 0.2)


def sparkle4_d(cx, cy, r):
    k = r * 0.16
    return 'M%s %sQ%s %s %s %sQ%s %s %s %sQ%s %s %s %sQ%s %s %s %sZ' % (
        f(cx), f(cy - r), f(cx + k), f(cy - k), f(cx + r), f(cy), f(cx + k), f(cy + k), f(cx), f(cy + r),
        f(cx - k), f(cy + k), f(cx - r), f(cy), f(cx - k), f(cy - k), f(cx), f(cy - r))


SOFT = tuple((1 - i * 0.12, 0.035) for i in range(7))


def glow(x, y, r, col, a=1.0, rings=SOFT):
    """A soft glow made of concentric low-opacity circles (no blur)."""
    return ''.join(circle(x, y, r * k, col, ' opacity="%s"' % f(op * a)) for k, op in rings)


# ================================================================ OUTSIDE
W_OUT = 960
TOY = dict(red='#e98a7a', yellow='#f3cd6b', mint='#8fd3b6', lilac='#b9a3dc', peach='#f4b184', teal='#86c7c9',
           wood='#e2bf8f', pink='#f2a9bf', lime='#bfdc88')


def dk(c, t=0.3):
    return mix(c, '#4a2a2a', t)


def lt(c, t=0.3):
    return mix(c, '#fffdf6', t)


# ---------------------------------------------------------------- shelf toys (soft, muted silhouettes)
def toy_bear(x, gy, s, col, fade):
    c, sh, ln = mix(col, fade, 0.3), mix(dk(col, 0.2), fade, 0.3), mix(dk(col, 0.45), fade, 0.3)
    d = (ed(x, gy - 22 * s, 20 * s, 22 * s) + cd(x, gy - 54 * s, 17 * s) + cd(x - 14 * s, gy - 67 * s, 7 * s) +
         cd(x + 14 * s, gy - 67 * s, 7 * s) + ed(x - 20 * s, gy - 30 * s, 7 * s, 11 * s) + ed(x + 20 * s, gy - 30 * s, 7 * s, 11 * s) +
         ed(x - 12 * s, gy - 5 * s, 10 * s, 6 * s) + ed(x + 12 * s, gy - 5 * s, 10 * s, 6 * s))
    o = blob(d, c, ln, 1.6)
    o += clipped(d, ellipse(x + 12 * s, gy - 10 * s, 26 * s, 30 * s, sh))
    o += ellipse(x, gy - 22 * s, 11 * s, 12 * s, mix(lt(col, 0.35), fade, 0.3))
    o += ellipse(x, gy - 49 * s, 7.5 * s, 5.5 * s, mix(lt(col, 0.35), fade, 0.3))
    o += circle(x - 6.5 * s, gy - 57 * s, 2 * s, ln) + circle(x + 6.5 * s, gy - 57 * s, 2 * s, ln)
    o += ellipse(x, gy - 51 * s, 2.6 * s, 1.8 * s, ln)
    return o


def toy_ball(x, gy, s, col, col2, fade):
    r = 22 * s
    c, c2, ln = mix(col, fade, 0.3), mix(col2, fade, 0.3), mix(dk(col, 0.45), fade, 0.3)
    d = cd(x, gy - r, r)
    o = blob(d, c, ln, 1.6)
    o += clipped(d, path('M%s %sQ%s %s %s %sL%s %sQ%s %s %s %sZ' % (
        f(x - r), f(gy - r - 6 * s), f(x), f(gy - r - 16 * s), f(x + r), f(gy - r - 6 * s), f(x + r), f(gy - r + 6 * s),
        f(x), f(gy - r - 4 * s), f(x - r), f(gy - r + 6 * s)), c2))
    o += clipped(d, ellipse(x + 8 * s, gy - 4 * s, r, r * 0.55, mix(dk(col, 0.15), fade, 0.3), ' opacity="0.7"'))
    o += ellipse(x - 8 * s, gy - r - 9 * s, 5 * s, 3.2 * s, '#fffdf6', ' opacity="0.7"')
    return o


def toy_rings(x, gy, s, fade):
    o = rect(x - 3 * s, gy - 70 * s, 6 * s, 66 * s, mix('#d4a873', fade, 0.3), rx=3 * s)
    cols = [TOY['red'], TOY['peach'], TOY['yellow'], TOY['mint'], TOY['lilac']]
    y = gy
    for i, c in enumerate(cols):
        rw = (22 - i * 3.4) * s
        h = 11 * s
        cc = mix(c, fade, 0.3)
        o += blob(ed(x, y - h / 2, rw, h / 2), cc, mix(dk(c, 0.45), fade, 0.3), 1.4)
        o += ellipse(x - rw * 0.35, y - h * 0.7, rw * 0.3, h * 0.16, '#fffdf6', ' opacity="0.55"')
        y -= h
    o += blob(cd(x, y - 5 * s, 6 * s), mix(TOY['red'], fade, 0.3), mix(dk(TOY['red'], 0.45), fade, 0.3), 1.4)
    return o


def toy_boat(x, gy, s, fade):
    hull = mix(TOY['red'], fade, 0.3)
    sail = mix('#f7e7c6', fade, 0.2)
    ln = mix('#7a4a3a', fade, 0.3)
    o = line('M%s %sV%s' % (f(x), f(gy - 12 * s), f(gy - 66 * s)), mix('#a67a4e', fade, 0.3), 3 * s)
    o += blob(poly_d([(x + 3 * s, gy - 62 * s), (x + 30 * s, gy - 20 * s), (x + 3 * s, gy - 20 * s)]), sail, ln, 1.4)
    o += blob(poly_d([(x - 3 * s, gy - 56 * s), (x - 24 * s, gy - 22 * s), (x - 3 * s, gy - 22 * s)]), mix(TOY['yellow'], fade, 0.3), ln, 1.4)
    hd = 'M%s %sH%sQ%s %s %s %sH%sQ%s %s %s %sZ' % (f(x - 36 * s), f(gy - 18 * s), f(x + 36 * s), f(x + 30 * s), f(gy), f(x + 22 * s),
                                                  f(gy), f(x - 22 * s), f(x - 30 * s), f(gy), f(x - 36 * s), f(gy - 18 * s))
    o += blob(hd, hull, ln, 1.6)
    o += clipped(hd, rect(x - 40 * s, gy - 8 * s, 80 * s, 10 * s, mix(dk(TOY['red'], 0.18), fade, 0.3)))
    for k in (-14, 0, 14):
        o += circle(x + k * s, gy - 11 * s, 2.6 * s, mix('#fffdf6', fade, 0.2))
    return o


def toy_house(x, gy, s, fade):
    wall_c, roof = mix(TOY['teal'], fade, 0.3), mix(TOY['red'], fade, 0.3)
    ln = mix('#5a4a48', fade, 0.35)
    o = blob(rrect_d(x - 22 * s, gy - 40 * s, 44 * s, 40 * s, 3 * s), wall_c, ln, 1.4)
    o += blob(poly_d([(x - 28 * s, gy - 38 * s), (x, gy - 64 * s), (x + 28 * s, gy - 38 * s)]), roof, ln, 1.4)
    o += rect(x - 6 * s, gy - 20 * s, 12 * s, 20 * s, mix(TOY['yellow'], fade, 0.3), rx=5 * s)
    o += rect(x - 17 * s, gy - 33 * s, 8 * s, 8 * s, mix('#fff6dc', fade, 0.25), rx=1.5 * s)
    o += rect(x + 9 * s, gy - 33 * s, 8 * s, 8 * s, mix('#fff6dc', fade, 0.25), rx=1.5 * s)
    return o


def toy_duck(x, gy, s, fade):
    c = mix('#f2c46a', fade, 0.3)
    ln = mix('#a2702c', fade, 0.3)
    d = ed(x, gy - 14 * s, 24 * s, 14 * s) + cd(x + 12 * s, gy - 34 * s, 12 * s) + poly_d(
        [(x - 24 * s, gy - 16 * s), (x - 34 * s, gy - 30 * s), (x - 16 * s, gy - 24 * s)])
    o = blob(d, c, ln, 1.6)
    o += clipped(d, ellipse(x + 2 * s, gy - 2 * s, 28 * s, 9 * s, mix('#d9a548', fade, 0.3)))
    o += blob(ed(x + 27 * s, gy - 32 * s, 7 * s, 3.6 * s), mix('#ee9c62', fade, 0.3), mix('#b0602e', fade, 0.3), 1.2)
    o += circle(x + 15 * s, gy - 37 * s, 2.2 * s, mix('#5a3a2a', fade, 0.3))
    o += ellipse(x - 6 * s, gy - 18 * s, 10 * s, 5 * s, mix('#e3b052', fade, 0.3))
    return o


def toy_top(x, gy, s, fade):
    ln = mix('#6a4a5a', fade, 0.3)
    d = 'M%s %sL%s %sQ%s %s %s %sQ%s %s %s %sL%s %sZ' % (f(x - 2 * s), f(gy), f(x - 28 * s), f(gy - 28 * s),
                                                       f(x - 28 * s), f(gy - 40 * s), f(x), f(gy - 42 * s),
                                                       f(x + 28 * s), f(gy - 40 * s), f(x + 28 * s), f(gy - 28 * s), f(x + 2 * s), f(gy))
    o = line('M%s %sV%s' % (f(x), f(gy - 40 * s), f(gy - 54 * s)), mix('#a67a4e', fade, 0.3), 4 * s)
    o += blob(d, mix(TOY['lilac'], fade, 0.3), ln, 1.6)
    o += clipped(d, rect(x - 30 * s, gy - 34 * s, 60 * s, 7 * s, mix(TOY['yellow'], fade, 0.3)) +
                 rect(x - 30 * s, gy - 22 * s, 60 * s, 5 * s, mix(TOY['pink'], fade, 0.3)))
    return o


def shelf_plank(y, P, b):
    W = W_OUT
    b.append(rect(0, y + 14, W, 16, P['shadow'], extra=' opacity="0.35"'))
    b.append(rect(0, y, W, 14, P['plank']))
    b.append(rect(0, y, W, 3, lt(P['plank'], 0.35)))
    b.append(rect(0, y + 11, W, 3, dk(P['plank'], 0.15)))
    # brackets every 240 px
    for i in range(4):
        bx = i * 240 + 120
        b.append(path('M%s %sH%sQ%s %s %s %sZ' % (f(bx - 8), f(y + 14), f(bx + 8), f(bx + 8), f(y + 34), f(bx - 8), f(y + 34)),
                      dk(P['plank'], 0.12)))


def outside_shelf():
    W, H = W_OUT, 540
    rnd = random.Random('shelf')
    P = dict(paper='#f2cfa6', paper2='#efc597', plank='#cf9d69', shadow='#a8754a', fade='#f2cfa6')
    defs = lin_grad('sky', [(0, '#f6d8b2'), (0.6, P['paper']), (1, '#e9bc8e')])
    b = [rect(0, 0, W, H, 'url(#sky)')]
    # wallpaper: soft vertical stripes (period 48 divides 960) + tiny flower dots
    d = ''
    for i in range(20):
        d += 'M%s 0h22V%sh-22Z' % (f(i * 48 + 13), f(H))
    b.append(path(d, P['paper2'], ' opacity="0.45"'))
    d = ''
    for i in range(20):
        for j in range(12):
            x = i * 48 + 48 - (24 if j % 2 else 0)
            y = j * 46 + 20
            d += cd(x % W, y, 3.2)
            if x % W == 0:
                d += cd(W, y, 3.2)
    b.append(path(d, '#fbe6c8', ' opacity="0.8"'))
    # sunbeams: translucent warm wedges from top-left
    for bx, w_, a in ((160, 150, 0.22), (340, 70, 0.16), (640, 110, 0.18)):
        wrap(W, bx, 420, lambda xx, w_=w_, a=a: poly([(xx, 0), (xx + w_, 0), (xx + w_ + 260, H), (xx + 260, H)], '#fff6dc',
                                                      ' opacity="%s"' % f(a)), b)
    # pennant garland across the wallpaper (2 swags per 480 px => tileable)
    sag = lambda x: 58 + 26 * math.sin(math.pi * ((x % 240) / 240)) ** 1.2
    d = 'M0 %s' % f(sag(0)) + ''.join('L%s %s' % (f(x), f(sag(x))) for x in range(8, W + 1, 8))
    b.append(line(d, '#b98a62', 1.8))
    pc = [TOY['red'], TOY['yellow'], TOY['mint'], TOY['lilac'], TOY['peach'], TOY['teal']]
    for i in range(40):
        x = i * 24 + 12
        if abs((x % 240) - 0) < 10 or abs((x % 240) - 240) < 10:
            continue
        y = sag(x)
        c = mix(pc[i % len(pc)], P['fade'], 0.25)
        b.append(blob(poly_d([(x - 8, y), (x + 8, y), (x, y + 18)]), c, mix(dk(c, 0.4), P['fade'], 0.2), 1))
    for i in range(4):
        b.append(circle(i * 240, sag(0), 4, '#b98a62'))
    b.append(circle(W, sag(0), 4, '#b98a62'))
    # shelves + toys
    shelves = (172, 296)
    kinds = ['bear', 'ball', 'rings', 'boat', 'house', 'duck', 'top', 'ball2']
    for si, gy in enumerate(shelves):
        shelf_plank(gy, P, b)
        n = 6
        order = kinds[si * 3:] + kinds[:si * 3]
        for i in range(n):
            x = (i + 0.5 + rnd.uniform(-0.18, 0.18)) * W / n
            s = rnd.uniform(0.9, 1.08) * (1.0 if si == 0 else 1.12)
            k = order[i % len(order)]
            fn = {
                'bear': lambda xx, s=s: toy_bear(xx, gy, s, '#c99466', P['fade']),
                'ball': lambda xx, s=s: toy_ball(xx, gy, s, TOY['red'], TOY['yellow'], P['fade']),
                'ball2': lambda xx, s=s: toy_ball(xx, gy, s * 0.8, TOY['mint'], '#fff2d8', P['fade']),
                'rings': lambda xx, s=s: toy_rings(xx, gy, s, P['fade']),
                'boat': lambda xx, s=s: toy_boat(xx, gy, s, P['fade']),
                'house': lambda xx, s=s: toy_house(xx, gy, s, P['fade']),
                'duck': lambda xx, s=s: toy_duck(xx, gy, s, P['fade']),
                'top': lambda xx, s=s: toy_top(xx, gy, s, P['fade']),
            }[k]
            wrap(W, x, 50, fn, b)
    # wainscot below (seen only in the letterbox / drift)
    b.append(rect(0, 420, W, 120, '#dcae80'))
    b.append(rect(0, 420, W, 6, '#c8935f'))
    return svg(W, H, b, defs)


# ---------------------------------------------------------------- blocks
def cube(x, gy, s, col, shape, rot=0, fade=None, fa=0.0):
    """A wooden toy block, front face s×s with its bottom-left at (x, gy), a top and a right side face."""
    if fade:
        col = mix(col, fade, fa)
    dd = s * 0.3
    top_c, side_c, ln = lt(col, 0.3), dk(col, 0.16), dk(col, 0.42)
    fr = rrect_d(x, gy - s, s, s, s * 0.08)
    tp = poly_d([(x + s * 0.03, gy - s), (x + dd, gy - s - dd * 0.75), (x + s + dd, gy - s - dd * 0.75), (x + s, gy - s)])
    sd = poly_d([(x + s, gy - s + s * 0.02), (x + s + dd, gy - s - dd * 0.75), (x + s + dd, gy - dd * 0.75), (x + s, gy - s * 0.02)])
    o = blob(fr + tp + sd, col, ln, max(1.2, s * 0.022))
    o += path(tp, top_c) + path(sd, side_c)
    # inset border + shape
    ins = s * 0.11
    o += path(rrect_d(x + ins, gy - s + ins, s - 2 * ins, s - 2 * ins, s * 0.06), 'none',
              sk(lt(col, 0.28), max(1.2, s * 0.035)))
    sc = dk(col, 0.22) if shape in ('star', 'heart', 'moon') else lt(col, 0.42)
    o += path(shape_d(shape, x + s / 2, gy - s / 2, s * 0.27), sc)
    o += ellipse(x + s * 0.2, gy - s * 0.86, s * 0.08, s * 0.035, '#fffdf6', ' opacity="0.6"')
    if rot:
        o = '<g transform="rotate(%s %s %s)">%s</g>' % (f(rot), f(x + s / 2), f(gy), o)
    return o


def cylinder(x, gy, s, col, fade, fa):
    col = mix(col, fade, fa)
    w, h, e = s * 0.7, s * 1.2, s * 0.14
    ln = dk(col, 0.42)
    d = 'M%s %sV%sA%s %s 0 0 0 %s %sV%sZ' % (f(x), f(gy - h), f(gy - e), f(w / 2), f(e), f(x + w), f(gy - e), f(gy - h)) + ed(x + w / 2, gy - h, w / 2, e)
    o = blob(d, col, ln, max(1.2, s * 0.022))
    o += clipped(d, rect(x + w * 0.62, gy - h - e * 2, w, h + 3 * e, dk(col, 0.14)))
    o += path(ed(x + w / 2, gy - h, w / 2, e), lt(col, 0.3))
    o += rect(x + w * 0.16, gy - h * 0.82, w * 0.1, h * 0.55, '#fffdf6', rx=w * 0.05, extra=' opacity="0.45"')
    return o


def arch(x, gy, s, col, fade, fa):
    col = mix(col, fade, fa)
    w, h = s * 1.5, s * 0.75
    ln = dk(col, 0.42)
    r = w * 0.26
    d = 'M%s %sV%sH%sV%sH%sA%s %s 0 0 0 %s %sZ' % (f(x), f(gy), f(gy - h), f(x + w), f(gy), f(x + w / 2 + r), f(r), f(r),
                                                f(x + w / 2 - r), f(gy))
    o = blob(d, col, ln, max(1.2, s * 0.022))
    o += clipped(d, rect(x, gy - h, w, h * 0.18, lt(col, 0.3)))
    return o


def outside_blocks():
    W, H = W_OUT, 540
    rnd = random.Random('blocks')
    fade = '#d9a97f'
    defs = lin_grad('sky', [(0, '#f0cfa8'), (0.45, '#e5b88e'), (1, '#c99770')])
    b = [rect(0, 0, W, H, 'url(#sky)')]
    # soft wood-grain of the bin's back wall (horizontal, full width => tileable)
    for i in range(9):
        y = 30 + i * 46
        b.append(path(Wave(W, y, [(3, 2, i * 0.7), (1.5, 5, i)]).path(y + 3, 12), '#e9c29a', ' opacity="0.5"'))
    cols = [TOY['red'], TOY['yellow'], TOY['mint'], TOY['lilac'], TOY['peach'], TOY['teal'], TOY['wood'], TOY['pink'], TOY['lime']]
    shapes = ['circle', 'triangle', 'star', 'heart', 'diamond', 'moon', 'plus', 'square']
    rows = [  # (ground y, size, count, fade amount)
        (178, 58, 12, 0.5),
        (250, 74, 10, 0.34),
        (330, 92, 8, 0.18),
        (430, 112, 7, 0.08),
    ]
    k = 0
    for gy, s, n, fa in rows:
        # heap mound behind each row (keeps gaps filled with shadowed blocks)
        b.append(path(Wave(W, gy - s * 0.35, [(s * 0.2, 3, gy), (s * 0.1, 7, gy * 0.3)]).path(H), mix('#b98a62', fade, fa * 0.6)))
        for i in range(n):
            x = (i + rnd.uniform(0.0, 0.3)) * W / n
            ss = s * rnd.uniform(0.86, 1.1)
            yy = gy + rnd.uniform(-10, 10) * s / 80
            c = cols[k % len(cols)]
            sh = shapes[(k * 3) % len(shapes)]
            kind = rnd.random()
            rot = rnd.uniform(-10, 10) if kind < 0.55 else 0
            k += 1
            if kind < 0.78:
                fn = lambda xx, yy=yy, ss=ss, c=c, sh=sh, rot=rot: cube(xx, yy, ss, c, sh, rot, fade, fa)
            elif kind < 0.9:
                fn = lambda xx, yy=yy, ss=ss, c=c: cylinder(xx, yy, ss, c, fade, fa)
            else:
                fn = lambda xx, yy=yy, ss=ss, c=c: arch(xx, yy, ss, c, fade, fa)
            wrap(W, x, s * 1.6, fn, b)
        # soft shade band between rows (depth)
        b.append(path(Wave(W, gy + 4, [(4, 3, gy), (2, 8, 0.5)]).path(gy + 24), '#7a5238', ' opacity="0.12"'))
    return svg(W, H, b, defs)


# ---------------------------------------------------------------- plush
def pillow(x, y, w, h, col, fade, fa, rot=0, tufts=True):
    col = mix(col, fade, fa)
    ln = dk(col, 0.35)
    # puffy rectangle: edges bow out, corners pinched
    k = 0.12
    d = ('M%s %sQ%s %s %s %sQ%s %s %s %sQ%s %s %s %sQ%s %s %s %sZ' % (
        f(x), f(y), f(x + w / 2), f(y - h * k), f(x + w), f(y), f(x + w + w * k * 0.6), f(y + h / 2), f(x + w), f(y + h),
        f(x + w / 2), f(y + h + h * k), f(x), f(y + h), f(x - w * k * 0.6), f(y + h / 2), f(x), f(y)))
    o = blob(d, col, ln, 1.8)
    o += clipped(d, ellipse(x + w * 0.6, y + h * 1.0, w * 0.7, h * 0.38, dk(col, 0.1)))
    o += path('M%s %sQ%s %s %s %s' % (f(x + w * 0.15), f(y + h * 0.16), f(x + w / 2), f(y + h * 0.02), f(x + w * 0.85), f(y + h * 0.16)),
              'none', sk(lt(col, 0.4), 2.2) + ' opacity="0.8"')
    # stitched seam inset
    o += path(rrect_d(x + w * 0.1, y + h * 0.14, w * 0.8, h * 0.72, h * 0.2), 'none',
              sk(dk(col, 0.18), 1.4) + ' stroke-dasharray="4 4" opacity="0.6"')
    if tufts:
        o += circle(x + w / 2, y + h / 2, min(w, h) * 0.055, dk(col, 0.2))
    if rot:
        o = '<g transform="rotate(%s %s %s)">%s</g>' % (f(rot), f(x + w / 2), f(y + h / 2), o)
    return o


def plush_bear(x, y, s, col, fade, fa):
    col = mix(col, fade, fa)
    ln = dk(col, 0.38)
    d = cd(x, y, 34 * s) + cd(x - 28 * s, y - 26 * s, 13 * s) + cd(x + 28 * s, y - 26 * s, 13 * s)
    o = blob(d, col, ln, 1.8)
    o += clipped(d, ellipse(x + 14 * s, y + 24 * s, 40 * s, 18 * s, dk(col, 0.1)))
    o += circle(x - 28 * s, y - 26 * s, 6.5 * s, lt(col, 0.35)) + circle(x + 28 * s, y - 26 * s, 6.5 * s, lt(col, 0.35))
    o += ellipse(x, y + 10 * s, 14 * s, 10.5 * s, lt(col, 0.4))
    eye = mix('#5a3a3a', fade, fa * 0.6)
    o += circle(x - 12 * s, y - 5 * s, 3.2 * s, eye) + circle(x + 12 * s, y - 5 * s, 3.2 * s, eye)
    o += ellipse(x, y + 5 * s, 4.2 * s, 3 * s, eye)
    o += line('M%s %sQ%s %s %s %s' % (f(x - 5 * s), f(y + 12 * s), f(x), f(y + 16 * s), f(x + 5 * s), f(y + 12 * s)), eye, 1.6 * s)
    o += circle(x - 20 * s, y + 6 * s, 4.5 * s, mix('#f4a0b0', fade, fa), ' opacity="0.7"')
    o += circle(x + 20 * s, y + 6 * s, 4.5 * s, mix('#f4a0b0', fade, fa), ' opacity="0.7"')
    return o


def plush_bunny(x, y, s, col, fade, fa):
    col = mix(col, fade, fa)
    ln = dk(col, 0.38)
    d = ed(x, y, 32 * s, 29 * s) + ed(x - 13 * s, y - 44 * s, 9 * s, 26 * s) + ed(x + 14 * s, y - 42 * s, 9 * s, 25 * s)
    o = blob(d, col, ln, 1.8)
    o += clipped(d, ellipse(x + 14 * s, y + 20 * s, 38 * s, 15 * s, dk(col, 0.1)))
    o += ellipse(x - 13 * s, y - 42 * s, 4 * s, 17 * s, mix('#f4b6c2', fade, fa))
    o += ellipse(x + 14 * s, y - 40 * s, 4 * s, 16 * s, mix('#f4b6c2', fade, fa))
    eye = mix('#5a3a4a', fade, fa * 0.6)
    o += line('M%s %sq%s %s %s 0M%s %sq%s %s %s 0' % (f(x - 16 * s), f(y - 2 * s), f(4 * s), f(-4 * s), f(8 * s),
                                                     f(x + 8 * s), f(y - 2 * s), f(4 * s), f(-4 * s), f(8 * s)), eye, 2 * s)
    o += ellipse(x, y + 7 * s, 3.4 * s, 2.5 * s, mix('#e98aa0', fade, fa))
    o += circle(x - 20 * s, y + 9 * s, 4.5 * s, mix('#f4a0b0', fade, fa), ' opacity="0.7"')
    o += circle(x + 20 * s, y + 9 * s, 4.5 * s, mix('#f4a0b0', fade, fa), ' opacity="0.7"')
    return o


def star_pillow(x, y, s, col, fade, fa):
    col = mix(col, fade, fa)
    d = round_star_d(x, y, 40 * s, 22 * s)
    o = blob(d, col, dk(col, 0.36), 1.8)
    o += clipped(d, ellipse(x + 12 * s, y + 26 * s, 40 * s, 16 * s, dk(col, 0.1)))
    o += path(round_star_d(x, y, 30 * s, 16 * s), 'none', sk(dk(col, 0.18), 1.4) + ' stroke-dasharray="4 4" opacity="0.6"')
    return o


def heart_pillow(x, y, s, col, fade, fa):
    col = mix(col, fade, fa)
    d = heart_d(x, y, 38 * s)
    o = blob(d, col, dk(col, 0.36), 1.8)
    o += clipped(d, ellipse(x + 12 * s, y + 28 * s, 38 * s, 14 * s, dk(col, 0.1)))
    o += path(heart_d(x, y + 1 * s, 29 * s), 'none', sk(dk(col, 0.18), 1.4) + ' stroke-dasharray="4 4" opacity="0.6"')
    return o


def pom(x, y, r, col, fade, fa):
    col = mix(col, fade, fa)
    d = ''
    for i in range(9):
        a = i * 2 * math.pi / 9
        d += cd(x + math.cos(a) * r * 0.55, y + math.sin(a) * r * 0.55, r * 0.5)
    d += cd(x, y, r * 0.6)
    o = blob(d, col, dk(col, 0.3), 1.4)
    o += clipped(d, ellipse(x + r * 0.3, y + r * 0.6, r, r * 0.4, dk(col, 0.1)))
    return o


def outside_plush():
    W, H = W_OUT, 540
    rnd = random.Random('plush')
    fade = '#e2c2d6'
    defs = lin_grad('sky', [(0, '#ecd3e2'), (0.5, '#e2c2d6'), (1, '#cfa9c4')])
    b = [rect(0, 0, W, H, 'url(#sky)')]
    # quilted back wall: soft diamond stitch lines (period 80 divides 960)
    d = ''
    for i in range(-7, 13):
        x0 = i * 80
        d += 'M%s 0L%s 540M%s 0L%s 540' % (f(x0), f(x0 + 540), f(x0 + 540), f(x0))
    b.append(path(d, 'none', sk('#f3e0ea', 1.6) + ' stroke-dasharray="5 6" opacity="0.7"'))
    for i in range(12):
        for j in range(7):
            x = i * 80 + (40 if j % 2 else 0)
            y = j * 40
            wrap(W, x, 4, lambda xx, y=y: circle(xx, y, 2.6, '#d2adc4'), b)
    cols = ['#f2bfc8', '#f5e1a4', '#bfe3cf', '#cdbde8', '#f6c9a8', '#b7dcdc', '#e7c9a4']
    rows = [(140, 0.72, 9, 0.42), (215, 0.88, 8, 0.28), (300, 1.0, 7, 0.14), (420, 1.2, 6, 0.06)]
    k = 0
    for gy, s, n, fa in rows:
        b.append(path(Wave(W, gy + 6 * s, [(10 * s, 3, gy), (6 * s, 7, 1.0)]).path(H), mix('#c79bb8', fade, fa * 0.5)))
        for i in range(n):   # poms tucked in between (drawn first, so they sit behind the toys)
            x = (i + rnd.uniform(0.0, 1.0)) * W / n
            wrap(W, x, 20, lambda xx, y=gy - 20 * s, s=s, c=cols[(k + i + 3) % len(cols)]: pom(xx, y, 13 * s, c, fade, fa), b)
        for i in range(n):
            x = (i + 0.5 + rnd.uniform(-0.22, 0.22)) * W / n
            y = gy + rnd.uniform(-8, 8) * s
            c = cols[k % len(cols)]
            t = (k + 2 * rows.index((gy, s, n, fa))) % 6
            k += 1
            rot = rnd.uniform(-14, 14)
            if t in (0, 3):
                fn = lambda xx, y=y, s=s, c=c, rot=rot: pillow(xx - 60 * s, y - 34 * s, 120 * s, 76 * s, c, fade, fa, rot)
            elif t == 1:
                fn = lambda xx, y=y, s=s, c=c: plush_bear(xx, y - 4 * s, s, c, fade, fa)
            elif t == 2:
                fn = lambda xx, y=y, s=s, c=c: star_pillow(xx, y - 6 * s, s, c, fade, fa)
            elif t == 4:
                fn = lambda xx, y=y, s=s, c=c: plush_bunny(xx, y, s, c, fade, fa)
            else:
                fn = lambda xx, y=y, s=s, c=c: heart_pillow(xx, y - 4 * s, s, c, fade, fa)
            wrap(W, x, 80 * s, fn, b)
    return svg(W, H, b, defs)


# ---------------------------------------------------------------- treasure
def marble(x, y, r, col):
    ln = mix(col, '#1c1640', 0.5)
    o = circle(x, y, r, col, sk(ln, 1.6))
    o += clipped(cd(x, y, r), ellipse(x + r * 0.3, y + r * 0.6, r * 1.1, r * 0.6, mix(col, '#1c1640', 0.25)))
    o += path('M%s %sQ%s %s %s %s' % (f(x - r * 0.55), f(y + r * 0.2), f(x), f(y - r * 0.6), f(x + r * 0.6), f(y + r * 0.05)),
              'none', sk(lt(col, 0.5), r * 0.22) + ' opacity="0.8"')
    o += ellipse(x - r * 0.38, y - r * 0.42, r * 0.26, r * 0.18, '#ffffff', ' opacity="0.85"')
    return o


def coin(x, y, r, tilt=0.45):
    gold, sh, ln = '#f2c65a', '#d49a32', '#9a6a20'
    o = ellipse(x, y + r * 0.12, r, r * tilt, sh, sk(ln, 1.4))
    o += ellipse(x, y, r, r * tilt, gold, sk(ln, 1.4))
    o += ellipse(x, y, r * 0.66, r * tilt * 0.66, 'none', sk('#ffe49a', 1.4))
    o += ellipse(x - r * 0.35, y - r * tilt * 0.35, r * 0.2, r * tilt * 0.14, '#fff6d6', ' opacity="0.9"')
    return o


def glow_star(x, y, R, col='#ffe7a0'):
    o = glow(x, y, R * 2.4, col, 2.2)
    d = round_star_d(x, y, R, R * 0.5)
    o += blob(d, col, '#d9a845', 1.2)
    o += clipped(d, ellipse(x + R * 0.4, y + R * 0.6, R, R * 0.5, '#f4c86a'))
    o += circle(x - R * 0.2, y - R * 0.25, R * 0.16, '#fffbe8')
    return o


def outside_treasure():
    W, H = W_OUT, 540
    rnd = random.Random('treasure')
    defs = lin_grad('sky', [(0, '#2a2b63'), (0.5, '#35306f'), (1, '#4a3474')])
    b = [rect(0, 0, W, H, 'url(#sky)')]
    # velvet folds: soft vertical drapes (period 120 divides 960), lighter ridges, darker valleys
    d1, d2 = '', ''
    for i in range(8):
        x0 = i * 120
        d1 += 'M%s 0C%s 180 %s 360 %s 540H%sC%s 360 %s 180 %sZ' % (f(x0 + 30), f(x0 + 40), f(x0 + 20), f(x0 + 30),
                                                                  f(x0 + 74), f(x0 + 64), f(x0 + 84), f(x0 + 74))
        d2 += 'M%s 0C%s 180 %s 360 %s 540H%sC%s 360 %s 180 %sZ' % (f(x0 + 92), f(x0 + 100), f(x0 + 86), f(x0 + 94),
                                                                  f(x0 + 112), f(x0 + 104), f(x0 + 118), f(x0 + 112))
    b.append(path(d1, '#4a4288', ' opacity="0.45"'))
    b.append(path(d2, '#1f1f50', ' opacity="0.35"'))
    # warm glow pools (so it reads cozy, not cold)
    for x, y, r in ((200, 210, 170), (560, 150, 140), (820, 240, 160)):
        wrap(W, x, r, lambda xx, y=y, r=r: glow(xx, y, r, '#8a5fb0', 1.5), b)
    # tiny twinkle dots
    d = ''
    for i in range(110):
        x, y = rnd.uniform(0, W), rnd.uniform(6, 420)
        r = rnd.uniform(0.9, 2.0)
        for xx in (x - W, x, x + W):
            if -4 < xx < W + 4:
                d += cd(xx, y, r)
    b.append(path(d, '#fff2c8', ' opacity="0.75"'))
    # sparkle crosses
    for i in range(14):
        x, y = rnd.uniform(0, W), rnd.uniform(20, 380)
        r = rnd.uniform(5, 9)
        wrap(W, x, r, lambda xx, y=y, r=r: path(sparkle4_d(xx, y, r), '#fff0c0', ' opacity="0.85"'), b)
    # glow-stars (the painted-on glow-in-the-dark stickers)
    for i in range(9):
        x = (i + rnd.uniform(0.15, 0.85)) * W / 9
        y = rnd.uniform(110, 300) if i % 2 else rnd.uniform(40, 200)
        R = rnd.uniform(9, 15)
        wrap(W, x, R * 2.4, lambda xx, y=y, R=R: glow_star(xx, y, R), b)
    # a little smiling crescent-moon sticker (friendly, once per tile)
    def moon(xx):
        d = moon_d(xx, 120, 24)
        o = glow(xx, 120, 56, '#ffe7a0', 0.8)
        o += blob(d, '#ffe9a8', '#d9a845', 1.4)
        o += circle(xx - 12, 114, 2.2, '#8a6a3a') + line('M%s 126q4 4 8 0' % f(xx - 16), '#8a6a3a', 1.6)
        o += circle(xx - 14, 130, 3.5, '#f6b3a8', ' opacity="0.7"')
        return o
    wrap(W, 700, 60, moon, b)
    # velvet floor mound with coins and marbles
    mound = Wave(W, 330, [(14, 2, 0.5), (8, 5, 1.7)])
    b.append(path(mound.path(H), '#3c2f72'))
    b.append(path(Wave(W, 338, [(10, 3, 2.0), (5, 7, 0.4)]).path(H), '#46367d', ' opacity="0.8"'))
    # coin piles
    for i in range(5):
        x = (i + rnd.uniform(0.2, 0.8)) * W / 5
        gy = mound.y(x % W) + 14
        def pile(xx, gy=gy, seed=i):
            r_ = random.Random(seed)
            o = glow(xx, gy - 10, 64, '#f6c65a', 1.5)
            for j in range(9):
                o += coin(xx + r_.uniform(-34, 34), gy - r_.uniform(0, 14) - j * 0.8, r_.uniform(9, 12))
            o += coin(xx, gy - 22, 11)
            o += path(sparkle4_d(xx + 14, gy - 32, 9), '#fff8dc')
            return o
        wrap(W, x, 80, pile, b)
    mcols = ['#e98a9a', '#7fd0c0', '#f3cd6b', '#b9a3ec', '#f4a97a', '#9fd8ef']
    for i in range(12):
        x = (i + rnd.uniform(0.1, 0.9)) * W / 12
        r = rnd.uniform(8, 13)
        y = mound.y(x % W) + rnd.uniform(4, 20)
        c = mcols[i % len(mcols)]
        wrap(W, x, r, lambda xx, y=y, r=r, c=c: marble(xx, y, r, c), b)
    return svg(W, H, b, defs)


# ================================================================ WALL (toy-chest frame)
W_WALL = 1200
POSTS = [0, 400, 800]
OPEN = [(44, 92, 312, 206)]   # x, y, w, h (per 400-px section, relative to the post at the section's left)
GEARS = [
    {'x': 228, 'y': 42, 'r': 18},     # rim, between the score pill and the wind-up timer
    {'x': 588, 'y': 40, 'r': 16},     # rim, between the timer and the note counter
    {'x': 940, 'y': 342, 'r': 15},    # felt panel right of the board (beside the bench)
    {'x': 1010, 'y': 44, 'r': 20},    # rim (letterbox, right of the 960 stage)
    {'x': 1112, 'y': 44, 'r': 18},    # rim (letterbox, left side on wide screens)
]
WD = dict(base='#c68d58', shade='#a87142', line='#6e4325', light='#dcab74', grain='#b27a48',
          brass='#ddb04e', brass_sh='#b8872e', brass_ln='#7e5a1c',
          felt='#efe3cb', felt2='#e8dac0', stitch='#cbb08a')


def openings():
    out = []
    for px in POSTS:
        for ox, oy, ow, oh in OPEN:
            out.append((px + ox, oy, ow, oh))
    return out


def bracket(x, y, sx, sy):
    """An L-shaped brass corner bracket at (x, y) pointing into +sx/+sy."""
    L, T = 34, 11
    d = poly_d([(x, y), (x + sx * L, y), (x + sx * L, y + sy * T), (x + sx * T, y + sy * T), (x + sx * T, y + sy * L), (x, y + sy * L)])
    o = blob(d, WD['brass'], WD['brass_ln'], 1.5)
    o += clipped(d, poly([(x + sx * T * 0.5, y + sy * T), (x + sx * L, y + sy * T), (x + sx * L, y + sy * T * 0.6), (x + sx * T * 0.5, y + sy * T * 0.6)],
                         WD['brass_sh']) + poly([(x + sx * T, y + sy * T * 0.5), (x + sx * T, y + sy * L), (x + sx * T * 0.6, y + sy * L), (x + sx * T * 0.6, y + sy * T * 0.5)], WD['brass_sh']))
    for rx_, ry_ in ((x + sx * 5.5, y + sy * 5.5), (x + sx * 26, y + sy * 5.5), (x + sx * 5.5, y + sy * 26)):
        o += circle(rx_, ry_, 2.4, WD['brass_sh']) + circle(rx_ - 0.7, ry_ - 0.7, 1, '#fff2c2')
    return o


def wall():
    W, H = W_WALL, 540
    rnd = random.Random('wall')
    defs = lin_grad('felt', [(0, WD['felt']), (1, WD['felt2'])])
    b = []
    # --- felt panel (behind the board): calm, soft, low contrast
    b.append(rect(0, 300, W, H - 300, 'url(#felt)'))
    d = ''
    for i in range(160):
        x, y = rnd.uniform(0, W), rnd.uniform(330, 470)
        for xx in (x - W, x, x + W):
            if -3 < xx < W + 3:
                d += cd(xx, y, rnd.uniform(0.8, 1.6))
    b.append(path(d, '#e3d2b4', ' opacity="0.55"'))
    for px in POSTS:
        def panel(xx):
            return path(rrect_d(xx + 20, 336, 360, 122, 18), 'none', sk(WD['stitch'], 1.6) + ' stroke-dasharray="6 5" opacity="0.7"')
        wrap(W, px, 400, panel, b)
    # shadow under the sill onto the felt
    b.append(rect(0, 316, W, 10, '#a88b63', extra=' opacity="0.18"'))
    b.append(rect(0, 316, W, 4, '#a88b63', extra=' opacity="0.18"'))
    # --- the frame: one wooden slab with three rounded openings per tile (evenodd)
    frame = 'M0 0H%sV316H0Z' % f(W) + ''.join(rrect_d(x, y, w, h, 26) for x, y, w, h in openings())
    b.append('<path d="%s" fill="%s" fill-rule="evenodd"/>' % (frame, WD['base']))
    # plank seams + grain in the rim (y 0-80) and posts
    b.append(rect(0, 0, W, 8, WD['shade']))
    b.append(rect(0, 40, W, 2.5, WD['shade'], extra=' opacity="0.7"'))
    b.append(rect(0, 42.5, W, 1.5, WD['light'], extra=' opacity="0.6"'))
    gd = ''
    for i in range(8):
        y = 12 + i * 9 + (4 if i > 3 else 0)
        if abs(y - 41) < 4:
            continue
        wv = Wave(W, y, [(1.6, 3, i * 1.3), (0.8, 7, i)])
        gd += 'M0 %s' % f(wv.y(0)) + ''.join('L%s %s' % (f(x), f(wv.y(x))) for x in range(12, W + 1, 12))
    b.append(line(gd, WD['grain'], 1.4, ' opacity="0.55"'))
    # knots
    for x, y in ((140, 24), (700, 60), (1040, 20)):
        wrap(W, x, 10, lambda xx, y=y: ellipse(xx, y, 7, 3.2, 'none', sk(WD['grain'], 1.4)) + ellipse(xx, y, 2.6, 1.2, WD['grain']), b)
    # moulding under the rim
    b.append(rect(0, 78, W, 6, WD['light'], extra=' opacity="0.75"'))
    b.append(rect(0, 84, W, 3, WD['shade'], extra=' opacity="0.8"'))
    # posts: vertical grain between the openings
    for px in POSTS:
        def post(xx):
            o = ''
            for dx in (-24, -10, 6, 20):
                o += line('M%s 96Q%s 200 %s 296' % (f(xx + dx), f(xx + dx + 3), f(xx + dx - 1)), WD['grain'], 1.4, ' opacity="0.55"')
            o += rect(xx - 30, 96, 4, 200, WD['light'], extra=' opacity="0.45"')
            return o
        wrap(W, px, 50, post, b)
    # openings: bevelled inner edge (dark ring), light lip at the bottom
    for x, y, w, h in openings():
        def edge(xx, y=y, w=w, h=h):
            o = path(rrect_d(xx - 2, y - 2, w + 4, h + 4, 28), 'none', sk(WD['line'], 4))
            o += path(rrect_d(xx - 7, y - 7, w + 14, h + 14, 32), 'none', sk(WD['shade'], 5) + ' opacity="0.6"')
            o += path('M%s %sH%s' % (f(xx + 28), f(y + h + 5), f(xx + w - 28)), 'none', sk(WD['light'], 3) + ' opacity="0.8"')
            return o
        wrap(W, x + w / 2, w / 2 + 12, lambda xx, e=edge, w=w: e(xx - w / 2), b)
    # sill (ledge along the bottom of the frame)
    b.append(rect(0, 298, W, 18, WD['base']))
    b.append(rect(0, 298, W, 4, WD['light']))
    b.append(rect(0, 312, W, 4, WD['shade']))
    b.append(rect(0, 316, W, 2, WD['line'], extra=' opacity="0.7"'))
    # brass corner brackets at every opening corner
    for x, y, w, h in openings():
        cx = x + w / 2
        def br(xx, w=w, y=y, h=h):
            x0 = xx - w / 2
            return (bracket(x0 + 4, y + 4, 1, 1) + bracket(x0 + w - 4, y + 4, -1, 1) +
                    bracket(x0 + 4, y + h - 4, 1, -1) + bracket(x0 + w - 4, y + h - 4, -1, -1))
        wrap(W, cx, w / 2 + 10, br, b)
    # brass studs along the rim top and a nail-head row on the sill
    d = ''
    for i in range(30):
        x = i * 40 + 20
        d += cd(x, 20, 3.2)
    b.append(path(d, WD['brass_sh']))
    d = ''
    for i in range(30):
        x = i * 40 + 20
        d += cd(x - 0.8, 19.2, 1.4)
    b.append(path(d, '#ffe9a8', ' opacity="0.8"'))
    # top edge line
    b.append(rect(0, 0, W, 2, WD['line'], extra=' opacity="0.6"'))
    return svg(W, H, b, defs)


# ================================================================ FLOOR (toy train track)
def floor():
    W, H = 600, 70
    b = []
    # planks (y 20-70): two rows, seams offset
    b.append(rect(0, 18, W, H - 18, '#d29c62'))
    b.append(rect(0, 44, W, 26, '#c98f55'))
    b.append(rect(0, 43, W, 2, '#9a6536', extra=' opacity="0.8"'))
    d = ''
    for i in range(4):
        d += 'M%s 20V43M%s 45V70' % (f(i * 150 + 40), f(i * 150 + 115))
    b.append(line(d, '#9a6536', 2))
    gd = ''
    for i, y in enumerate((27, 34, 39, 52, 59, 65)):
        wv = Wave(W, y, [(1.2, 2, i * 1.1), (0.6, 5, i)])
        gd += 'M0 %s' % f(wv.y(0)) + ''.join('L%s %s' % (f(x), f(wv.y(x))) for x in range(10, W + 1, 10))
    b.append(line(gd, '#b57a44', 1.2, ' opacity="0.55"'))
    b.append(rect(0, 20, W, 2, '#e6b67c', extra=' opacity="0.8"'))
    # track bed shadow
    b.append(rect(0, 18, W, 4, '#7e4f2a', extra=' opacity="0.35"'))
    # sleepers every 30 px (20 per tile)
    d = ''
    for i in range(20):
        x = i * 30 + 15
        d += rrect_d(x - 6, 2, 12, 18, 3)
    b.append(blob(d, '#c8644a', '#7e3426', 1.2))
    d = ''
    for i in range(20):
        x = i * 30 + 15
        d += rrect_d(x - 4, 3.5, 3, 15, 1.5)
    b.append(path(d, '#e08a6e', ' opacity="0.8"'))
    # two rails
    for y in (5, 14):
        b.append(rect(0, y, W, 4.5, '#aab4c6'))
        b.append(rect(0, y, W, 1.4, '#e8eef8'))
        b.append(rect(0, y + 3.6, W, 1.2, '#5e6880'))
    # rail joints every 150 px
    d = ''
    for i in range(4):
        x = i * 150 + 75
        d += rrect_d(x - 3, 3.5, 6, 17, 1.5)
    b.append(path(d, '#8c96aa'))
    return svg(W, H, b)


# ================================================================ GEAR (toy pinwheel)
def gear():
    b = []
    cx = cy = 50
    vanes = [('#ef7b6a', '#c9574a'), ('#f6cf5c', '#d8a83a'), ('#6fc7b0', '#4aa18c'), ('#b79ae0', '#8f72bd')]
    ln = '#6a4a3a'
    allv = ''
    parts = []
    for i, (c, sh) in enumerate(vanes):
        a = math.radians(-90 + i * 90)
        a2 = a + math.radians(90)
        tip = (cx + math.cos(a) * 44, cy + math.sin(a) * 44)
        side = (cx + math.cos(a2) * 30, cy + math.sin(a2) * 30)
        # the curled vane: centre -> tip -> curve back to the side point
        mid = (cx + math.cos(a + 0.9) * 40, cy + math.sin(a + 0.9) * 40)
        d = 'M%s %sL%s %sQ%s %s %s %sZ' % (f(cx), f(cy), f(tip[0]), f(tip[1]), f(mid[0]), f(mid[1]), f(side[0]), f(side[1]))
        fold = 'M%s %sL%s %sL%s %sZ' % (f(cx), f(cy), f(tip[0]), f(tip[1]), f(cx + math.cos(a + 0.5) * 20), f(cy + math.sin(a + 0.5) * 20))
        allv += d
        parts.append((d, fold, c, sh))
    b.append('<path d="%s" fill="%s"%s/>' % (allv, ln, sk(ln, 6)))
    for d, fold, c, sh in parts:
        b.append(path(d, c))
        b.append(path(fold, sh))
    for d, fold, c, sh in parts:
        b.append(path(d, 'none', sk(mix(c, ln, 0.5), 1.2) + ' opacity="0.6"'))
    b.append(circle(cx, cy, 8, '#ddb04e', sk('#7e5a1c', 2)))
    b.append(circle(cx - 2, cy - 2, 2.6, '#fff2c2'))
    return svg(100, 100, b)


# ================================================================ PARTICLES
def particles():
    out = {}
    # mote: warm sunbeam dust mote (soft rings + bright core)
    out['mote'] = svg(12, 12, [circle(6, 6, 5.8, '#fff1c4', ' opacity="0.25"'), circle(6, 6, 4.2, '#fff1c4', ' opacity="0.4"'),
                               circle(6, 6, 2.4, '#fff8e0'), circle(5.4, 5.4, 1, '#ffffff')])
    # block: a tiny wooden toy block (front face with a star, top + side faces)
    fr = rrect_d(1.5, 5, 13, 13.5, 1.5)
    tp = poly_d([(1.8, 5), (5.2, 1.5), (18.5, 1.5), (14.5, 5)])
    sd = poly_d([(14.5, 5), (18.5, 1.5), (18.5, 15), (14.5, 18.5)])
    out['block'] = svg(20, 20, [blob(fr + tp + sd, '#ef8e7a', '#9a4a3a', 0.9), path(tp, '#f8b8a6'), path(sd, '#d2735f'),
                                path(rrect_d(3.2, 6.7, 9.6, 10.1, 1), 'none', sk('#f8b8a6', 0.8)),
                                path(round_star_d(8, 11.9, 3.8, 1.9), '#ffe08a')])
    # feather: a soft pastel pink feather, quill along the long axis (tip right), two notches in the vane
    d = ('M2.5 6.4Q5 2.6 10 2Q11 3.4 11.6 3.6Q12.6 1.8 15 1.6Q20.4 1.6 23 5.8Q20.6 9.8 16 10.2Q14.8 9.2 13.6 8.9'
         'Q12.2 10.4 9.6 10.4Q5 10 2.5 6.4Z')
    out['feather'] = svg(24, 12, [blob(d, '#f8cfe0', '#d08fab', 0.6), clipped(d, rect(0, 6.6, 24, 6, '#f0b2cb')),
                                  line('M4 7.2Q11 5.2 17 5.6Q20.5 5.8 22.6 5.8', '#fff4f8', 0.6),
                                  line('M0.4 7.8Q2.2 7.4 4 7.2', '#c27e9c', 0.9),
                                  line('M8 6.2l-2 -2.6M12 5.7l-1.4 -2.6M17 5.6l-1 -2.8M7.5 6.8l-1.8 2.4M15 5.9l-1 3', '#e8a4c0', 0.5, ' opacity="0.8"')])
    # fluff: plush fluff puff (concentric low-opacity circles, no blur)
    out['fluff'] = svg(16, 16, [circle(8, 8, 7.6, '#fde7f0', ' opacity="0.22"'), circle(8, 8, 6, '#fde7f0', ' opacity="0.3"'),
                                circle(8, 8, 4.4, '#fff1f6', ' opacity="0.45"'), circle(8, 8, 2.8, '#fff8fb', ' opacity="0.7"'),
                                circle(7, 7, 1.2, '#ffffff', ' opacity="0.9"')])
    # star: a small glowing 5-point star
    d = round_star_d(8, 8.4, 6.2, 3)
    out['star'] = svg(16, 16, [circle(8, 8, 7.8, '#ffe7a0', ' opacity="0.22"'), blob(d, '#ffe48a', '#d9a23a', 0.7),
                               clipped(d, ellipse(10, 11.5, 6, 3, '#f5c45a')), circle(6.8, 6.8, 1, '#fffbe8')])
    # note: a small generic music note (quaver)
    out['note'] = svg(16, 20, [
        blob(ed(5.5, 15.5, 4.4, 3.4) + 'M8.6 15.5V2.5H10.6V15.5Z' + 'M10 2.2Q15.5 4 14.6 9.5Q13.6 6.6 10 6.2Z',
             '#ffd45e', '#b27d22', 0.8),
        ellipse(4.4, 14.4, 1.4, 0.9, '#fff6d4', ' opacity="0.9" transform="rotate(-20 4.4 14.4)"')])
    # sparkle: four-point star
    d = 'M16 1Q18 14 31 16Q18 18 16 31Q14 18 1 16Q14 14 16 1Z'
    out['sparkle'] = svg(32, 32, [blob(d, '#ffe680', '#e3a92a', 1.4), clipped(d, poly([(16, 16), (31, 16), (16, 31), (1, 16)], '#ffd24d')),
                                  circle(16, 16, 3.2, '#fffbe6'), ellipse(14.6, 9, 1, 3, '#fffbe6', ' opacity="0.9"')])
    # spark: a round bit
    out['spark'] = svg(12, 12, [circle(6, 6, 5.2, '#ffe680', ' stroke="#e3a92a" stroke-width="1.2"'), circle(6.8, 7, 2.6, '#ffd24d'),
                                circle(4.6, 4.4, 1.6, '#ffffff', ' opacity="0.9"')])
    # confetti: a little paper strip with a fold
    out['confetti'] = svg(10, 6, [path('M0.6 1.2Q5 0 9.4 1.2V4.8Q5 6 0.6 4.8Z', '#ff8fa8'),
                                  path('M5 0.7Q7.4 0.7 9.4 1.2V4.8Q7.4 5.3 5 5.3Z', '#ec6f8c'),
                                  rect(1.2, 1.6, 3, 0.8, '#ffd0dc', extra=' opacity="0.9"')])
    return out


# bench: mid-tone warm wood (contrasts both the sky-blue backs #4f8fe0 and the cream faces #fffaf0)
PALETTE = {
    'shelf':    {'tint': '#fff0c8', 'tintAlpha': 0.05, 'bench': '#dcae7e', 'accent': '#b86f3c'},
    'blocks':   {'tint': '#ffe2c4', 'tintAlpha': 0.04, 'bench': '#dfad84', 'accent': '#cf6650'},
    'plush':    {'tint': '#ffdcec', 'tintAlpha': 0.05, 'bench': '#d8a98a', 'accent': '#b86c8a'},
    'treasure': {'tint': '#6a5aa8', 'tintAlpha': 0.03, 'bench': '#d9ad74', 'accent': '#c9962e'},
}
ZONES = ('shelf', 'blocks', 'plush', 'treasure')
OUTSIDE = {'shelf': outside_shelf, 'blocks': outside_blocks, 'plush': outside_plush, 'treasure': outside_treasure}


def main():
    PREC[0] = 1
    for z in ZONES:
        write('levels/%s/outside.svg' % z, OUTSIDE[z]())
    write('room/wall.svg', wall())
    write('room/floor.svg', floor())
    PREC[0] = 2
    write('room/gear.svg', gear())
    for k, v in particles().items():
        write('particles/%s.svg' % k, v)
    pal = dict(PALETTE)
    pal['gears'] = GEARS
    write('levels/palette.json', json.dumps(pal, indent=2) + '\n')
    for z, p in PALETTE.items():
        print('%-8s bench %s  vs card back %.2f  vs card face %.2f' % (
            z, p['bench'], contrast(p['bench'], '#4f8fe0'), contrast(p['bench'], '#fffaf0')))
    print('written to', OUT)


if __name__ == '__main__':
    main()
