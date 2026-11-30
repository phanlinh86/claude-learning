#!/usr/bin/env python3
"""Environment art generator for Sora's Sky Nest (Cloud Kingdom).

Writes (into game/assets/default/):
  levels/<season>/outside.svg   0 0 960 540, opaque, tileable  (open sky beyond the terrace)
  levels/palette.json           per-season tint/bench/accent + pinwheel ("gears") and cloudlet ("vents") spots
  room/wall.svg                 0 0 1200 540, tileable, three transparent arched openings
  room/floor.svg                0 0 600 70, tileable fluffy cloud floor
  room/gear.svg                 0 0 100 100 pastel pinwheel (spun by the renderer)
  particles/*.svg

100 % original geometry, Python stdlib only. Usage: python3 tools/art-environment/gen.py
Tileability: every wavy outline uses sine terms with whole cycles per tile, and every
object that crosses an edge is also drawn shifted by one tile width (wrap()).
Outlines: shapes made of many circles are drawn twice (a fat stroke in the line colour,
then the fill) so only the outer silhouette gets the ~4 px darker outline.
"""
import json
import math
import os
import random

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'game', 'assets', 'default'))


def f(v):
    """Compact number formatting."""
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


def puff_d(x, y, s):
    """A classic cumulus puff, as sub-paths, centred at (x, y), ~92*s wide."""
    return (ed(x, y + 4 * s, 44 * s, 12 * s) + cd(x - 24 * s, y, 15 * s) + cd(x - 3 * s, y - 9 * s, 21 * s) +
            cd(x + 20 * s, y - 1 * s, 16 * s) + cd(x + 34 * s, y + 6 * s, 9 * s))


def puff(x, y, s, fill, shade, line, lw=2.5, alpha=1.0):
    d = puff_d(x, y, s)
    body = blob(d, fill, line, lw) + clipped(d, ellipse(x + 4 * s, y + 18 * s, 56 * s, 14 * s, shade))
    body += circle(x - 8 * s, y - 16 * s, 5 * s, '#ffffff', ' opacity="0.7"')
    return '<g opacity="%s">%s</g>' % (f(alpha), body) if alpha < 1 else body


# ---------------------------------------------------------------- outside
W_OUT = 960

SEASONS = {
    'spring': dict(
        sky=[(0, '#86c4ec'), (0.32, '#b4def3'), (0.62, '#e3f1f7'), (1, '#fde3ee')],
        haze='#d6ecf6', sun=(160, 116),
        cloud='#ffffff', cloud_sh='#dde8f6', cloud_ln='#a9bedc',
        grass='#a3dc8e', grass_sh='#80c274', grass_ln='#5b9c5e',
        rock='#f4f6fb', rock_sh='#d3dcee', rock_ln='#9aaacb',
        roofs=['#f08aa4', '#8fb6ea', '#f4a96a'], tower='#fff6e8', tower_sh='#efdcc2', tower_ln='#b99a74',
        sea='#ffffff', sea_sh='#e6eef9', sea_ln='#b3c5e2'),
    'summer': dict(
        sky=[(0, '#3f9ee8'), (0.38, '#7cc6f3'), (0.72, '#bfe8fb'), (1, '#e8f8ff')],
        haze='#bde6fa', sun=(780, 104),
        cloud='#ffffff', cloud_sh='#d9e9f7', cloud_ln='#93b4d8',
        grass='#7fd06a', grass_sh='#5cb45a', grass_ln='#3c8c4a',
        rock='#f7f9fd', rock_sh='#d2def0', rock_ln='#8aa6cc',
        roofs=['#ef6f62', '#f6b23c', '#4f94dc'], tower='#fff7e4', tower_sh='#f0dcb8', tower_ln='#b8966a',
        sea='#ffffff', sea_sh='#dcebf8', sea_ln='#a3bfdf'),
    'autumn': dict(
        sky=[(0, '#94acd8'), (0.3, '#d9c2c6'), (0.58, '#f7cfa4'), (0.82, '#ffc38c'), (1, '#ffb27e')],
        haze='#f6d3b4', sun=(640, 196),
        cloud='#fff1e2', cloud_sh='#f6d0b2', cloud_ln='#d69a72',
        grass='#ecbd62', grass_sh='#d49a46', grass_ln='#a8702e',
        rock='#fff2e4', rock_sh='#f2d2b6', rock_ln='#c99874',
        roofs=['#d8634a', '#9a6aa6', '#5f86c0'], tower='#fff1dc', tower_sh='#efd3ae', tower_ln='#b08458',
        sea='#fff3e6', sea_sh='#f7d6bc', sea_ln='#d9a57e'),
    'winter': dict(
        sky=[(0, '#1c2754'), (0.34, '#2f4a86'), (0.66, '#5e86c0'), (1, '#9fbfe2')],
        haze='#7f9fcf', sun=(730, 92),
        cloud='#d9e3f4', cloud_sh='#aebfdf', cloud_ln='#7488b8',
        grass='#f4f8ff', grass_sh='#d3def2', grass_ln='#8aa0c8',
        rock='#c8d4ec', rock_sh='#a6b6d8', rock_ln='#6f84b2',
        roofs=['#6f7fc0', '#c27a8e', '#5aa0b4'], tower='#e6e8f4', tower_sh='#c4c8de', tower_ln='#7f86aa',
        sea='#d4def2', sea_sh='#b0c0e0', sea_ln='#7c90bd'),
}


def tower(x, gy, w, h, P, roof, snow, glow, rnd, haze=0.0, hz='#ffffff'):
    """A tiny round cloud-castle tower standing on ground y=gy."""
    m = (lambda c: mix(c, hz, haze)) if haze else (lambda c: c)
    o = []
    x0, top = x - w / 2, gy - h
    lw = 2.2 if haze else 2.8
    body = rrect_d(x0, top, w, h + 4, w * 0.18)
    o.append(blob(body, m(P['tower']), m(P['tower_ln']), lw / 2))
    o.append(clipped(body, rect(x + w * 0.18, top, w, h + 4, m(P['tower_sh']))))
    # crenel ring
    o.append(rect(x0 - 2, top - 3, w + 4, 6, m(P['tower']), rx=3, extra=sk(m(P['tower_ln']), lw * 0.6)))
    # cone or dome roof
    if rnd.random() < 0.6:
        rp = [(x0 - 4, top - 2), (x, top - h * 0.9), (x0 + w + 4, top - 2)]
        o.append(poly(rp, m(roof), sk(m(mix(roof, '#3a2a40', 0.35)), lw * 0.7)))
        o.append(poly([(x, top - h * 0.9), (x + w * 0.08, top - 2), (x0 + w + 4, top - 2)], m(mix(roof, '#3a2a40', 0.18))))
        tip = top - h * 0.9
        if snow:
            o.append(poly([(x - w * 0.26, top - h * 0.55), (x, tip), (x + w * 0.26, top - h * 0.55), (x, top - h * 0.62)], '#f6f9ff'))
    else:
        dd = 'M%s %sA%s %s 0 0 1 %s %sZ' % (f(x0 - 3), f(top - 1), f(w / 2 + 3), f(w * 0.62), f(x0 + w + 3), f(top - 1))
        o.append('<path d="%s" fill="%s"%s/>' % (dd, m(roof), sk(m(mix(roof, '#3a2a40', 0.35)), lw * 0.7)))
        tip = top - w * 0.62 - 1
        if snow:
            o.append(ellipse(x, top - w * 0.5, w * 0.36, w * 0.14, '#f6f9ff'))
    # flag
    o.append('<path d="M%s %sV%s" stroke="%s" stroke-width="1.4" stroke-linecap="round"/>' % (f(x), f(tip), f(tip - 9), m('#8a6a4a')))
    o.append(poly([(x, tip - 9), (x + 8, tip - 6.5), (x, tip - 4)], m(rnd.choice(('#ff8f87', '#ffd25e', '#c7a8f0')))))
    # window
    wc = '#ffd77a' if glow else m('#8fb8e6')
    if glow:
        o.append(circle(x, top + h * 0.4, w * 0.55, '#ffd77a', ' opacity="0.28"'))
    o.append(rect(x - w * 0.14, top + h * 0.26, w * 0.28, h * 0.3, wc, rx=w * 0.14))
    return ''.join(o)


def tree(kind, x, gy, s, rnd, haze=0.0, hz='#ffffff'):
    m = (lambda c: mix(c, hz, haze)) if haze else (lambda c: c)
    lw = 1.6 if haze else 2.2
    o = []
    if kind == 'pine':  # snowy pine
        o.append(rect(x - 2 * s, gy - 8 * s, 4 * s, 10 * s, m('#7a6a86')))
        d = ''
        for yy, ww in ((-8, 12), (-17, 9.5), (-25, 6.5)):
            d += poly_d([(x - ww * s, gy + yy * s), (x, gy + (yy - 14) * s), (x + ww * s, gy + yy * s)])
        o.append(blob(d, m('#5f86a8'), m('#3f5f82'), lw / 2))
        for yy, ww in ((-8, 12), (-17, 9.5), (-25, 6.5)):
            o.append(poly([(x - ww * 0.6 * s, gy + (yy - 5) * s), (x, gy + (yy - 14) * s), (x + ww * 0.6 * s, gy + (yy - 5) * s),
                           (x, gy + (yy - 8) * s)], '#f4f8ff'))
        return ''.join(o)
    leaf, sh, ln = {
        'blossom': ('#f7b8cf', '#ec9ab8', '#c66f92'),
        'summer': ('#5cbf5e', '#46a24e', '#2f7a3c'),
        'autumn': rnd.choice((('#f08a3c', '#d86c2c', '#a84e22'), ('#f2b23e', '#d8922c', '#a86a1e'),
                              ('#e0603e', '#c44a30', '#943622'))),
    }[kind]
    o.append(rect(x - 2.2 * s, gy - 14 * s, 4.4 * s, 16 * s, m('#8a6450'), rx=1.5 * s))
    d = cd(x, gy - 24 * s, 12 * s) + cd(x - 9 * s, gy - 18 * s, 8.5 * s) + cd(x + 9 * s, gy - 18 * s, 8.5 * s)
    o.append(blob(d, m(leaf), m(ln), lw / 2))
    o.append(clipped(d, ellipse(x + 3 * s, gy - 10 * s, 18 * s, 8 * s, m(sh))))
    o.append(circle(x - 4 * s, gy - 28 * s, 4.5 * s, m(mix(leaf, '#ffffff', 0.45))))
    if kind == 'blossom':
        for dx, dy in ((-7, -20), (6, -26), (9, -16), (-1, -31)):
            o.append(circle(x + dx * s, gy + dy * s, 1.5 * s, '#ffffff', ' opacity="0.85"'))
    return ''.join(o)


def island(x, y, w, P, season, rnd, haze=0.0, hz='#ffffff', towers=0, trees=0, lw=3.0):
    """A floating cloud island: grassy (or snowy) hill cap over a fluffy cloud underside. y = ground line."""
    m = (lambda c: mix(c, hz, haze)) if haze else (lambda c: c)
    o = []
    hw = w / 2
    # underside: fluffy cloud hanging below the ground line
    d = ed(x, y + w * 0.05, hw, w * 0.11)
    n = max(3, int(w / 34))
    for i in range(n):
        t = (i + 0.5) / n
        px = x - hw * 0.86 + t * hw * 1.72
        depth = math.sin(t * math.pi)
        d += cd(px, y + w * 0.08 + depth * w * 0.07, w * (0.07 + 0.05 * depth))
    o.append(blob(d, m(P['rock']), m(P['rock_ln']), lw / 2))
    o.append(clipped(d, ellipse(x + hw * 0.1, y + w * 0.26, hw * 1.1, w * 0.12, m(P['rock_sh']))))
    # grass cap: a gentle hill
    hh = w * rnd.uniform(0.12, 0.2)
    cap = ('M%s %sQ%s %s %s %sQ%s %s %s %sQ%s %s %s %sZ' % (
        f(x - hw), f(y + 2), f(x - hw * 0.7), f(y - hh * 0.9), f(x - hw * 0.1), f(y - hh),
        f(x + hw * 0.55), f(y - hh * 1.05), f(x + hw), f(y + 2), f(x), f(y + w * 0.06), f(x - hw), f(y + 2)))
    o.append(blob(cap, m(P['grass']), m(P['grass_ln']), lw / 2))
    o.append(clipped(cap, ellipse(x + hw * 0.35, y + 4, hw * 0.9, hh * 0.55, m(P['grass_sh']))))
    o.append(ellipse(x - hw * 0.35, y - hh * 0.62, hw * 0.22, hh * 0.18, m(mix(P['grass'], '#ffffff', 0.45))))
    # contents: towers and trees standing on the cap
    gy_at = lambda px: y - hh * 0.92 * max(0.0, 1 - ((px - x) / hw) ** 2) + 3
    spots = []
    for i in range(towers):
        tx = x + (i - (towers - 1) / 2) * w * 0.22 + rnd.uniform(-4, 4)
        spots.append(('t', tx))
    for i in range(trees):
        for _ in range(8):
            tx = x + rnd.uniform(-hw * 0.7, hw * 0.7)
            if all(abs(tx - s[1]) > w * 0.1 for s in spots):
                break
        spots.append(('r', tx))
    for kind, tx in sorted(spots, key=lambda s: s[0] == 't'):
        if kind == 't':
            tw = max(9, w * 0.085)
            o.append(tower(tx, gy_at(tx), tw, tw * rnd.uniform(1.7, 2.4), P, rnd.choice(P['roofs']),
                           season == 'winter', season == 'winter', rnd, haze, hz))
        else:
            tk = {'spring': 'blossom', 'summer': 'summer', 'autumn': 'autumn', 'winter': 'pine'}[season]
            o.append(tree(tk, tx, gy_at(tx), max(0.5, w / 160) * rnd.uniform(0.85, 1.1), rnd, haze, hz))
    return ''.join(o)


def kite(x, y, s, body, stripe, line, ang):
    o = ['<g transform="rotate(%s %s %s)">' % (f(ang), f(x), f(y))]
    pts = [(x, y - 14 * s), (x + 10 * s, y - 2 * s), (x, y + 18 * s), (x - 10 * s, y - 2 * s)]
    o.append(poly(pts, body, sk(line, 2.2)))
    o.append(poly([(x, y - 14 * s), (x + 10 * s, y - 2 * s), (x, y - 2 * s)], stripe))
    o.append(poly([(x, y - 2 * s), (x - 10 * s, y - 2 * s), (x, y + 18 * s)], stripe))
    o.append('<path d="M%s %sV%sM%s %sH%s" stroke="%s" stroke-width="1.2"/>' % (
        f(x), f(y - 14 * s), f(y + 18 * s), f(x - 10 * s), f(y - 2 * s), f(x + 10 * s), line))
    o.append('</g>')
    # tail
    tx, ty = x + math.sin(math.radians(-ang)) * 18 * s, y + math.cos(math.radians(ang)) * 18 * s
    d = 'M%s %s' % (f(tx), f(ty))
    pts = []
    for i in range(1, 7):
        px, py = tx - i * 5 * s, ty + i * 6 * s + math.sin(i * 1.3) * 4 * s
        d += 'L%s %s' % (f(px), f(py))
        pts.append((px, py))
    o.append('<path d="%s" stroke="%s" stroke-width="1.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' % (d, line))
    for i, (px, py) in enumerate(pts[1::2]):
        c = ('#ff8f87', '#ffd25e', '#9ad0f4')[i % 3]
        o.append(poly([(px - 4 * s, py - 2.5 * s), (px + 4 * s, py + 2.5 * s), (px + 4 * s, py - 2.5 * s), (px - 4 * s, py + 2.5 * s)], c, sk(line, 1)))
    return ''.join(o)


def outside(season):
    P = SEASONS[season]
    W = W_OUT
    rnd = random.Random('sky-' + season)
    _clip_n[0] = 0
    defs = lin_grad('sky', P['sky'])
    o = [rect(0, 0, W, 540, 'url(#sky)')]
    sx, sy = P['sun']

    # ---- sun / moon / stars / rainbow
    if season == 'winter':
        for i in range(46):
            x, y = rnd.uniform(0, W), rnd.uniform(6, 200)
            r = rnd.choice((0.9, 1.1, 1.4, 1.4, 2.0, 2.4))
            if abs(x - sx) < 60 and abs(y - sy) < 60:
                continue
            def star(xx, y=y, r=r):
                if r >= 2.0:
                    q = r * 2.2
                    return poly([(xx, y - q), (xx + r * 0.5, y - r * 0.5), (xx + q, y), (xx + r * 0.5, y + r * 0.5),
                                 (xx, y + q), (xx - r * 0.5, y + r * 0.5), (xx - q, y), (xx - r * 0.5, y - r * 0.5)], '#fff4cf')
                return circle(xx, y, r, '#fff4cf', ' opacity="%s"' % f(0.55 + 0.15 * r))
            wrap(W, x, 6, star, o)
        o.append(circle(sx, sy, 44, '#fff2c4', ' opacity="0.12"'))
        o.append(circle(sx, sy, 32, '#fff2c4', ' opacity="0.18"'))
        moon = cd(sx, sy, 22)
        o.append('<path d="%s" fill="#fff4cc"%s/>' % (moon, sk('#e0c98a', 3)))
        o.append(clipped(moon, circle(sx + 12, sy - 8, 19, '#253366')))
        o.append(circle(sx - 10, sy + 6, 3, '#f0dea4'))
    elif season == 'summer':
        # rainbow behind everything else
        cx, cy = 300, 330
        cols = ['#ff8f8f', '#ffbb6a', '#ffe47a', '#a8e48e', '#8ccaf6', '#b8a2f2']
        for i, c in enumerate(cols):
            r = 250 - i * 13
            o.append('<path d="M%s %sA%s %s 0 0 1 %s %s" fill="none" stroke="%s" stroke-width="13.5" opacity="0.7"/>' % (
                f(cx - r), f(cy), f(r), f(r), f(cx + r), f(cy), c))
        o.append(circle(sx, sy, 74, '#fff5b0', ' opacity="0.28"'))
        o.append(circle(sx, sy, 56, '#fff5b0', ' opacity="0.35"'))
        for i in range(12):
            a = i * math.pi / 6
            o.append(poly([(sx + math.cos(a - 0.12) * 46, sy + math.sin(a - 0.12) * 46),
                           (sx + math.cos(a) * 64, sy + math.sin(a) * 64),
                           (sx + math.cos(a + 0.12) * 46, sy + math.sin(a + 0.12) * 46)], '#ffe25e', ' opacity="0.8"'))
        o.append(circle(sx, sy, 40, '#ffd84a', sk('#f0b02c', 4)))
        o.append(circle(sx - 12, sy - 12, 11, '#fff3b0'))
    elif season == 'autumn':
        o.append(circle(sx, sy, 96, '#ffe2b0', ' opacity="0.3"'))
        o.append(circle(sx, sy, 70, '#ffd79a', ' opacity="0.45"'))
        o.append(circle(sx, sy, 46, '#ffb85e', sk('#f0944a', 4)))
        o.append(circle(sx - 14, sy - 14, 12, '#ffd9a0'))
    else:
        o.append(circle(sx, sy, 60, '#fff8d8', ' opacity="0.45"'))
        o.append(circle(sx, sy, 34, '#fff0b0', sk('#f4d27a', 4)))
        o.append(circle(sx - 10, sy - 10, 9, '#fffbe2'))

    # ---- high wispy clouds (far, soft)
    ncl = {'spring': 6, 'summer': 5, 'autumn': 5, 'winter': 4}[season]
    for i in range(ncl):
        cx = (i + rnd.uniform(0.15, 0.85)) * W / ncl
        cy = rnd.uniform(70, 130)
        if abs(cx - sx) < 120 and abs(cy - sy) < 90:
            cx = (cx + 220) % W
        s = rnd.uniform(0.55, 0.85)
        a = 0.55 if season == 'winter' else 0.8
        wrap(W, cx, 60 * s, lambda xx, cy=cy, s=s, a=a: puff(xx, cy, s, P['cloud'], P['cloud_sh'], P['cloud_ln'], 1.6, a), o)

    # ---- far islands (hazy, small, high)
    nfar = 5
    for i in range(nfar):
        x = (i + rnd.uniform(0.2, 0.8)) * W / nfar
        y = rnd.uniform(172, 206)
        w = rnd.uniform(70, 110)
        if abs(x - sx) < 90 and y - 40 < sy + 60:   # keep the sun / moon clear
            x = sx + (100 if x >= sx else -100)
        seed = rnd.random()
        wrap(W, x, w * 0.6, lambda xx, y=y, w=w, seed=seed: island(
            xx, y, w, P, season, random.Random(seed), haze=0.5, hz=P['haze'],
            towers=1 + int(seed * 2), trees=1, lw=2.2), o)

    # ---- kites (autumn), between far and mid layers
    if season == 'autumn':
        for x, y, s, ang, c in ((150, 112, 1.0, -14, ('#ff8f87', '#ffd25e')), (452, 92, 0.85, 10, ('#9ad0f4', '#fff3e0')),
                                (850, 128, 0.95, -6, ('#c7a8f0', '#ffd25e'))):
            wrap(W, x, 40, lambda xx, y=y, s=s, ang=ang, c=c: kite(xx, y, s, c[0], c[1], '#8a5a3a', ang), o)

    # ---- mid floating hills (bigger, clearer)
    nmid = 3
    for i in range(nmid):
        x = (i + rnd.uniform(0.3, 0.7)) * W / nmid
        y = rnd.uniform(236, 252)
        w = rnd.uniform(190, 240)
        seed = rnd.random()
        tw = 1 if i != 1 else 2
        wrap(W, x, w * 0.6, lambda xx, y=y, w=w, seed=seed, tw=tw: island(
            xx, y, w, P, season, random.Random(seed), haze=0.12, hz=P['haze'], towers=tw, trees=3, lw=3.2), o)

    # ---- cloud sea (fills the bottom; mostly hidden behind the terrace)
    sea = Wave(W, 292, [(6, 4, 0.7), (4, 9, 1.9), (2, 15, 0.3)])
    d = sea.path(540)
    for i in range(24):
        x = i * W / 24 + 20
        r = 16 + 6 * math.sin(i * 1.7) ** 2
        for dx in (-W, 0, W):
            if -r <= x + dx <= W + r:
                d += cd(x + dx, sea.y(x) + 6, r)
    o.append(blob(d, P['sea'], P['sea_ln'], 1.6))
    o.append(clipped(d, '<path d="%s" fill="%s"/>' % (Wave(W, 330, [(5, 3, 0.2), (3, 7, 1.1)]).path(540), P['sea_sh'])))
    return svg(W, 540, o, defs)


# ---------------------------------------------------------------- wall (Cloud Palace terrace)
W_WALL = 1200
# Arched openings (x0, x1): spring line SPRING_Y, apex 96, bottom 300. Columns between them;
# the seam column (centre x=0/1200) is the one that shows left of the board on a 16:9 screen.
OPENINGS = [(86, 330), (470, 730), (870, 1114)]
OPEN_TOP, OPEN_BOT, SPRING_Y = 96, 300, 172
COL_CENTRES = [0, 400, 800]
GEARS = [{'x': 44, 'y': 126, 'r': 25}, {'x': 1156, 'y': 126, 'r': 25}]
VENTS = [{'x': 18, 'y': 292}, {'x': 932, 'y': 296}]

C = dict(
    cream='#fbf5ea', cream_sh='#eee2cc', cream_ln='#c8b08a', cream_hi='#ffffff',
    gold='#f0c75e', gold_sh='#d6a63e', gold_ln='#a87c2a', gold_hi='#fff0b8',
    lilac='#c7b0ec', lilac_sh='#a98fd8', lilac_ln='#7c62b0',
    band='#e4dcf2', band_sh='#d2c6ea', band_ln='#a99bcc',
    tuft='#ffffff', tuft_sh='#e2def4', tuft_ln='#aea4d4',
    bank1='#b6cbec', bank2='#a7bfe6', bank3='#c4d6f1', bank_ln='#869fcf', bank_hi='#d6e3f6',
)


def arch_d(x0, x1):
    """Opening: straight jambs from OPEN_BOT up to SPRING_Y, elliptical arch to the apex OPEN_TOP."""
    rx, ry = (x1 - x0) / 2, SPRING_Y - OPEN_TOP
    return 'M%s %sV%sA%s %s 0 0 1 %s %sV%sZ' % (f(x0), f(OPEN_BOT), f(SPRING_Y), f(rx), f(ry), f(x1), f(SPRING_Y), f(OPEN_BOT))


def arch_ring_d(x0, x1, t):
    """The archivolt band around an opening, t px wide (outer arch path; caller subtracts the opening)."""
    rx, ry = (x1 - x0) / 2 + t, SPRING_Y - OPEN_TOP + t
    return 'M%s %sV%sA%s %s 0 0 1 %s %sV%sZ' % (f(x0 - t), f(OPEN_BOT), f(SPRING_Y), f(rx), f(ry), f(x1 + t), f(SPRING_Y), f(OPEN_BOT))


def pennant(x, y, w, h):
    """Lilac swallow-tail banner hanging from a gold rod at y."""
    o = []
    d = poly_d([(x - w / 2, y), (x + w / 2, y), (x + w / 2, y + h), (x, y + h - w * 0.45), (x - w / 2, y + h)])
    o.append(blob(d, C['lilac'], C['lilac_ln'], 2))
    o.append(clipped(d, rect(x + w * 0.14, y, w, h, C['lilac_sh'])))
    o.append(rect(x - w / 2 + 4, y + 8, w - 8, 3, C['gold'], rx=1.5))
    o.append(rect(x - w / 2 + 4, y + h - w * 0.62, w - 8, 3, C['gold'], rx=1.5))
    # a little cloud emblem
    cy = y + h * 0.42
    ce = cd(x - 6, cy + 2, 5) + cd(x + 1, cy - 2, 7) + cd(x + 7, cy + 2, 5) + ed(x, cy + 4, 11, 3.6)
    o.append(blob(ce, '#ffffff', C['lilac_ln'], 1.2))
    # rod with gold knobs
    o.append(rect(x - w / 2 - 7, y - 4, w + 14, 6, C['gold'], rx=3, extra=sk(C['gold_ln'], 1.6)))
    o.append(circle(x - w / 2 - 8, y - 1, 4, C['gold'], sk(C['gold_ln'], 1.6)) + circle(x + w / 2 + 8, y - 1, 4, C['gold'], sk(C['gold_ln'], 1.6)))
    return ''.join(o)


def column(cx, hw):
    """A cream cloud-colonnade column from the tuft rail (y 90) to the balustrade (y 300)."""
    o = []
    top, bot = 92, OPEN_BOT
    shaft = rrect_d(cx - hw, top + 18, hw * 2, bot - top - 30, 6)
    o.append(blob(shaft, C['cream'], C['cream_ln'], 2))
    o.append(clipped(shaft, rect(cx + hw * 0.45, top, hw, bot - top, C['cream_sh'])))
    # soft flutes
    for k in (-0.5, 0, 0.5):
        o.append(rect(cx + k * hw * 1.2 - 2, top + 30, 4, bot - top - 56, C['cream_sh'], rx=2, extra=' opacity="0.75"'))
    o.append(rect(cx - hw * 0.72, top + 30, 3, bot - top - 56, C['cream_hi'], rx=1.5, extra=' opacity="0.9"'))
    # gold capital and base
    cap = rrect_d(cx - hw - 10, top + 6, (hw + 10) * 2, 16, 6)
    o.append(blob(cap, C['gold'], C['gold_ln'], 2))
    o.append(rect(cx - hw - 6, top + 9, (hw + 6) * 2, 3, C['gold_hi'], rx=1.5))
    base = rrect_d(cx - hw - 10, bot - 14, (hw + 10) * 2, 14, 5)
    o.append(blob(base, C['gold'], C['gold_ln'], 2))
    o.append(rect(cx - hw - 6, bot - 11, (hw + 6) * 2, 3, C['gold_hi'], rx=1.5))
    return ''.join(o)


def wall():
    W = W_WALL
    _clip_n[0] = 0
    o = []

    # ---- terrace wall plane (cream), the three openings cut out (even-odd)
    holes = ''.join(arch_d(a, b) for a, b in OPENINGS)
    o.append('<path d="M0 0H%dV%dH0Z%s" fill="%s" fill-rule="evenodd"/>' % (W, OPEN_BOT + 2, holes, C['cream_sh']))

    # ---- archivolts: cream band + gold bead around each opening (drawn as rings with the hole cut)
    for a, b in OPENINGS:
        o.append('<path d="%s%s" fill="%s" fill-rule="evenodd"%s/>' % (arch_ring_d(a, b, 16), arch_d(a, b), C['cream'], sk(C['cream_ln'], 2.5)))
        o.append('<path d="%s" fill="none"%s/>' % (arch_d(a, b), sk(C['gold'], 5)))
        o.append('<path d="%s" fill="none"%s/>' % (arch_d(a, b), sk(C['gold_ln'], 1.4)))
        # keystone
        mx = (a + b) / 2
        ks = poly_d([(mx - 13, OPEN_TOP - 16), (mx + 13, OPEN_TOP - 16), (mx + 9, OPEN_TOP + 6), (mx - 9, OPEN_TOP + 6)])
        o.append(blob(ks, C['gold'], C['gold_ln'], 2))
        o.append(rect(mx - 7, OPEN_TOP - 12, 5, 12, C['gold_hi'], rx=2))

    # ---- columns (seam column wrapped) + banners / pinwheel mounts on them
    for cx in COL_CENTRES:
        hw = 34 if cx == 0 else 26
        wrap(W, cx, hw + 12, lambda xx, hw=hw: column(xx, hw), o)
    # pinwheel mounts: a gold disc and a short stick, the renderer spins the pinwheel on top
    for g in GEARS:
        x, y, r = g['x'], g['y'], g['r']
        wrap(W, x, r + 6, lambda xx, y=y, r=r: (
            '<path d="M%s %sV%s" fill="none"%s/>' % (f(xx), f(y), f(y + r + 26), sk(C['gold_ln'], 7)) +
            '<path d="M%s %sV%s" fill="none"%s/>' % (f(xx), f(y), f(y + r + 26), sk(C['gold'], 4)) +
            circle(xx, y + r + 27, 5, C['gold'], sk(C['gold_ln'], 2))), o)
    # lilac pennants hang below the pinwheels on the seam column, centred banners on the hidden columns
    for x in (44, 1156):
        wrap(W, x, 30, lambda xx: pennant(xx, 186, 34, 92), o)
    for x in (400, 800):
        o.append(pennant(x, 132, 36, 120))

    # ---- top band (behind the HUD) y 0..64: lilac-cream frieze with gold trim
    o.append(rect(0, 0, W, 64, C['band']))
    for i in range(10):
        x = i * 120
        o.append(rect(x + 8, 10, 104, 38, C['band_sh'], rx=19))
        o.append(rect(x + 8, 10, 104, 38, 'none', rx=19, extra=sk(C['band_ln'], 1.6) + ' opacity="0.6"'))
        o.append(circle(x + 60, 29, 6, C['gold'], sk(C['gold_ln'], 1.6)))
        o.append(circle(x + 58, 27, 2, C['gold_hi']))
    o.append(rect(0, 52, W, 12, C['gold']))
    o.append(rect(0, 53, W, 3, C['gold_hi']))
    o.append(rect(0, 62, W, 2, C['gold_ln']))

    # ---- cloud-tuft rail y 64..90 (30 tufts per tile, period 40)
    tufts = ''
    for i in range(31):
        x = i * 40
        r = 13 if i % 2 == 0 else 11
        tufts += cd(x, 77 + (0 if i % 2 == 0 else 2), r)
    tufts += 'M0 78H%dV90H0Z' % W
    o.append('<path d="%s" fill="%s"%s/>' % (tufts, C['tuft_ln'], sk(C['tuft_ln'], 3)))
    o.append('<path d="%s" fill="%s"/>' % (tufts, C['tuft']))
    o.append(clipped(tufts, rect(0, 82, W, 10, C['tuft_sh'])))
    for i in range(0, 31, 2):
        o.append(circle(i * 40 - 4, 72, 3.2, '#ffffff'))
    o.append(rect(0, 89, W, 5, C['gold']))
    o.append(rect(0, 93, W, 1.6, C['gold_ln']))

    # ---- balustrade cap y 298..320
    o.append(rect(0, 298, W, 22, C['cream']))
    o.append(rect(0, 298, W, 5, C['cream_hi']))
    o.append(rect(0, 314, W, 6, C['cream_sh']))
    o.append(rect(0, 296, W, 3, C['cream_ln']))
    o.append(rect(0, 319, W, 3, C['gold_ln']))
    o.append(rect(0, 316, W, 3, C['gold']))
    # cloud urns that puff the little cloudlets (renderer: palette "vents")
    for v in VENTS:
        x, y = v['x'], v['y']
        u = ('M%s %sQ%s %s %s %sH%sQ%s %s %s %sZ' % (f(x - 13), f(y - 10), f(x - 16), f(y + 12), f(x - 7), f(y + 14),
                                                     f(x + 7), f(x + 16), f(y + 12), f(x + 13), f(y - 10)))
        o.append(blob(u, C['gold'], C['gold_ln'], 2))
        o.append(clipped(u, rect(x + 3, y - 12, 16, 30, C['gold_sh'])))
        o.append(rect(x - 16, y - 13, 32, 5, C['gold'], rx=2.5, extra=sk(C['gold_ln'], 1.6)))
        o.append(rect(x - 9, y - 6, 4, 12, C['gold_hi'], rx=2))

    # ---- calm cloud banks y 320..470 (behind the board and Puffle): mid powder blue, low contrast
    o.append(rect(0, 320, W, 220, C['bank2']))
    rows = [(352, C['bank3'], 30, 0.0), (398, C['bank1'], 40, 1.3), (446, C['bank3'], 30, 2.1)]
    for base, col, per, ph in rows:
        n = int(W / per)
        d = 'M0 %sH%sV540H0Z' % (f(base + 6), W)
        for i in range(n + 1):
            x = i * per + (per / 2 if ph > 1 else 0)
            # periodic radius pattern: depends on i mod n so the tile wraps
            r = per * (0.6 + 0.16 * math.sin(2 * math.pi * 3 * (i % n) / n + ph))
            for dx in (-W, 0, W):
                if -r <= x + dx <= W + r:
                    d += cd(x + dx, base + 4, r)
        o.append('<path d="%s" fill="%s"%s/>' % (d, C['bank_ln'], sk(C['bank_ln'], 2) + ' opacity="0.4"'))
        o.append('<path d="%s" fill="%s"/>' % (d, col))
    o.append(rect(0, 320, W, 8, C['bank_ln'], extra=' opacity="0.18"'))
    return svg(W, 540, o)


# ---------------------------------------------------------------- floor
def floor():
    W = 600
    _clip_n[0] = 0
    o = []
    # soft cloud base
    o.append(rect(0, 18, W, 52, '#e6edf9'))
    # back row of puffs (shadowy) + front row (bright): 20 / 15 per tile, radii periodic
    back = ''
    for i in range(16):
        x = i * 40 + 20
        r = 17 + 3 * math.sin(2 * math.pi * 2 * i / 15)
        for dx in (-W, 0, W):
            if -r <= x + dx <= W + r:
                back += cd(x + dx, 24, r)
    back += 'M0 24H%dV70H0Z' % W
    o.append(blob(back, '#d5dff2', '#93a7d0', 2))
    front = ''
    for i in range(21):
        x = i * 30
        r = 14 + 3 * math.sin(2 * math.pi * 3 * i / 20 + 0.8)
        for dx in (-W, 0, W):
            if -r <= x + dx <= W + r:
                front += cd(x + dx, 28, r)
    front += 'M0 30H%dV70H0Z' % W
    o.append(blob(front, '#f0f4fd', '#97abd6', 2))
    o.append(clipped(front, rect(0, 48, W, 30, '#dfe7f6')))
    # little highlights on the front puffs
    for i in range(0, 20, 2):
        o.append(ellipse(i * 30 - 4, 20, 5, 2.6, '#ffffff'))
    # gentle lower ripples
    for k, (yy, col) in enumerate(((56, '#d4ddf1'), (64, '#c9d4ec'))):
        o.append('<path d="%s" fill="%s" opacity="0.8"/>' % (Wave(W, yy, [(2.5, 6 + k * 2, k), (1.5, 15, 0.5 + k)]).path(70), col))
    return svg(W, 70, o)


# ---------------------------------------------------------------- pinwheel (gear.svg)
def gear():
    cx = cy = 50
    cols = [('#f7a8c4', '#e886aa', '#c4688c'), ('#a8dcc8', '#86c4ae', '#5a9c86'),
            ('#fbe08a', '#ecc45e', '#b8923a'), ('#a9cdf2', '#86b2e2', '#5a86bc')]
    o = []
    R = 44
    for i, (fill, sh, ln) in enumerate(cols):
        a = math.radians(i * 90 - 90)
        b = a + math.radians(82)
        tip = (cx + math.cos(a) * R, cy + math.sin(a) * R)
        side = (cx + math.cos(b) * R * 0.7, cy + math.sin(b) * R * 0.7)
        bulge = (cx + math.cos(a + 0.55) * R * 1.02, cy + math.sin(a + 0.55) * R * 1.02)
        d = 'M%s %sL%s %sQ%s %s %s %sZ' % (f(cx), f(cy), f(tip[0]), f(tip[1]), f(bulge[0]), f(bulge[1]), f(side[0]), f(side[1]))
        o.append('<path d="%s" fill="%s"%s/>' % (d, fill, sk(ln, 4.5)))
        # the folded-over half of the vane (one-step shade) and a crease
        mid = (cx + math.cos(a + 0.62) * R * 0.5, cy + math.sin(a + 0.62) * R * 0.5)
        o.append(poly([(cx, cy), tip, mid], sh))
        o.append('<path d="M%s %sL%s %s" stroke="%s" stroke-width="1.8" stroke-linecap="round"/>' % (
            f(cx), f(cy), f(tip[0]), f(tip[1]), ln))
        o.append(circle(cx + math.cos(a + 0.9) * R * 0.5, cy + math.sin(a + 0.9) * R * 0.5, 3.2, '#ffffff', ' opacity="0.6"'))
    o.append(circle(cx, cy, 9, '#f0c75e', sk('#a87c2a', 4)))
    o.append(circle(cx - 2.5, cy - 2.5, 2.4, '#fff0b8'))
    return svg(100, 100, o)


# ---------------------------------------------------------------- particles
def particles():
    P = {}
    P['blossom'] = svg(20, 20, [
        '<g transform="rotate(-28 10 10)">'
        '<path d="M10 18.6C6.4 16.4 5.2 11 5.7 6.6C6.1 3.6 7.6 1.8 8.8 1.8L10 3.5L11.2 1.8C12.4 1.8 13.9 3.6 14.3 6.6C14.8 11 13.6 16.4 10 18.6Z" fill="#f9b8cd" stroke="#e086a6" stroke-width="1.3" stroke-linejoin="round"/>'
        '<path d="M8.4 14.6C7.5 11.8 7.4 8.6 8.1 6.2" stroke="#fde3ec" stroke-width="1.6" fill="none" stroke-linecap="round"/>'
        '<path d="M10 17V12" stroke="#ec9cb7" stroke-width="0.9" fill="none" stroke-linecap="round"/></g>'])
    P['sunmote'] = svg(16, 16, [circle(8, 8, 8, 'url(#g)'), circle(8, 8, 2.4, '#fffbe6')],
                       rad_grad('g', [(0, '#fff6c0', 0.95), (0.35, '#ffe68a', 0.6), (1, '#ffd65a', 0)]))
    P['butterfly'] = svg(24, 20, [
        '<path d="M12 9C9 2 3 0.8 1.8 4C0.8 7 4 10 11 10Z" fill="#ffc06a" stroke="#d6803a" stroke-width="1.3" stroke-linejoin="round"/>',
        '<path d="M12 9C15 2 21 0.8 22.2 4C23.2 7 20 10 13 10Z" fill="#ffc06a" stroke="#d6803a" stroke-width="1.3" stroke-linejoin="round"/>',
        '<path d="M11.5 10.5C7 11 3.5 13.5 4.8 16.5C6 18.8 9.5 16.5 11.5 12.5Z" fill="#ff9a8a" stroke="#d6803a" stroke-width="1.3" stroke-linejoin="round"/>',
        '<path d="M12.5 10.5C17 11 20.5 13.5 19.2 16.5C18 18.8 14.5 16.5 12.5 12.5Z" fill="#ff9a8a" stroke="#d6803a" stroke-width="1.3" stroke-linejoin="round"/>',
        circle(6, 5, 1.7, '#fff6e0') + circle(18, 5, 1.7, '#fff6e0'),
        ellipse(12, 11, 1.5, 5.5, '#6a4a3a'),
        '<path d="M11.4 6C10.5 4 9.5 3 8.6 2.6M12.6 6C13.5 4 14.5 3 15.4 2.6" stroke="#6a4a3a" stroke-width="1" fill="none" stroke-linecap="round"/>'])
    lp = []
    for ang, r in ((-90, 9), (-55, 5.5), (-30, 8.5), (5, 5), (35, 7), (70, 3.5),
                   (110, 3.5), (145, 7), (175, 5), (210, 8.5), (235, 5.5)):
        a = math.radians(ang)
        lp.append((10 + r * math.cos(a), 10.5 + r * math.sin(a)))
    P['leaf'] = svg(20, 20, [
        poly(lp, '#ef8c36', ' stroke="#bc5a22" stroke-width="1.3" stroke-linejoin="round"'),
        '<path d="M10 18.5V10.5M10 10.5L5 6.5M10 10.5L15 6.5M10 10.5V3" stroke="#bc5a22" stroke-width="1" fill="none" stroke-linecap="round"/>',
        circle(7.5, 8.5, 1.3, '#f8b45c')])
    arms = []
    for i in range(6):
        a = math.radians(i * 60 - 90)
        ca, sa = math.cos(a), math.sin(a)
        arms.append('M12 12L%s %s' % (f(12 + 10 * ca), f(12 + 10 * sa)))
        for dd, ln in ((5.5, 3.2), (8, 2.2)):
            bx, by = 12 + dd * ca, 12 + dd * sa
            for s in (-1, 1):
                b = a + s * math.radians(50)
                arms.append('M%s %sL%s %s' % (f(bx), f(by), f(bx + ln * math.cos(b)), f(by + ln * math.sin(b))))
    d = ''.join(arms)
    P['snowflake'] = svg(24, 24, [
        '<path d="%s" stroke="#9fbbe6" stroke-width="3.2" fill="none" stroke-linecap="round"/>' % d,
        '<path d="%s" stroke="#ffffff" stroke-width="1.6" fill="none" stroke-linecap="round"/>' % d,
        circle(12, 12, 2, '#ffffff')])
    # a small soft cloud puff (drifting cloudlet)
    _clip_n[0] = 0
    cdp = cd(20, 38, 11) + cd(32, 30, 15) + cd(45, 37, 11) + ed(32, 42, 24, 9)
    P['steam'] = svg(64, 64, [
        blob(cdp, '#ffffff', '#b8c6e2', 1.5),
        clipped(cdp, ellipse(34, 50, 28, 8, '#e3eaf7')),
        circle(27, 25, 4.5, '#ffffff'), circle(26, 24, 2.2, '#ffffff')])
    P['sparkle'] = svg(32, 32, [
        circle(16, 16, 9, 'url(#k)'),
        '<path d="M16 1.5Q17.6 14.4 30.5 16Q17.6 17.6 16 30.5Q14.4 17.6 1.5 16Q14.4 14.4 16 1.5Z" fill="#ffe066" stroke="#f2b632" stroke-width="1.4" stroke-linejoin="round"/>',
        '<path d="M16 8Q16.8 15.2 24 16Q16.8 16.8 16 24Q15.2 16.8 8 16Q15.2 15.2 16 8Z" fill="#fffbe0"/>'],
        rad_grad('k', [(0, '#fff6c0', 0.9), (1, '#ffe066', 0)]))
    P['spark'] = svg(12, 12, [circle(6, 6, 5, '#ffc93c', ' stroke="#e8902a" stroke-width="1.2"'),
                              circle(4.6, 4.6, 1.7, '#fff6d0')])
    # tiny soap bubble: faint fill, rainbow-sheen rim, highlight arc + dot
    P['bubble'] = svg(24, 24, [
        circle(12, 12, 10, '#dff3ff', ' opacity="0.28"'),
        circle(12, 12, 10, 'none', ' stroke="url(#rim)" stroke-width="1.8"'),
        circle(12, 12, 10.9, 'none', ' stroke="#7fa6d6" stroke-width="0.7" opacity="0.6"'),
        '<path d="M6.2 9.2A6.6 6.6 0 0 1 10.4 5.6" stroke="#ffffff" stroke-width="2" fill="none" stroke-linecap="round"/>',
        circle(15.8, 16.4, 1.2, '#ffffff', ' opacity="0.9"')],
        lin_grad('rim', [(0, '#ff9ec4'), (0.35, '#ffd86a'), (0.65, '#8ee0c0'), (1, '#8ac6ff')], 0, 0, 1, 1))
    for k, v in P.items():
        write('particles/%s.svg' % k, v)


# ---------------------------------------------------------------- palette
CARD_BACK, CARD_FACE = '#5a63c8', '#fffaf0'
PALETTE = {
    'spring': {'tint': '#ffe0ec', 'tintAlpha': 0.06, 'bench': '#94c6af', 'accent': '#ff7aa8'},
    'summer': {'tint': '#fff0a8', 'tintAlpha': 0.06, 'bench': '#dcb47e', 'accent': '#ffaa22'},
    'autumn': {'tint': '#ffbe7a', 'tintAlpha': 0.10, 'bench': '#dca77e', 'accent': '#f07a3a'},
    'winter': {'tint': '#4f62b8', 'tintAlpha': 0.14, 'bench': '#8bbcc9', 'accent': '#7fc8ff'},
    'gears': GEARS,
    'vents': VENTS,
}


def main():
    for s in SEASONS:
        write('levels/%s/outside.svg' % s, outside(s))
    write('room/wall.svg', wall())
    write('room/floor.svg', floor())
    write('room/gear.svg', gear())
    particles()
    with open(os.path.join(OUT, 'levels', 'palette.json'), 'w', encoding='utf-8') as fh:
        json.dump(PALETTE, fh, indent=2)
        fh.write('\n')
    for s in ('spring', 'summer', 'autumn', 'winter'):
        b = PALETTE[s]['bench']
        print('%-7s bench %s  vs back %.2f  vs face %.2f' % (s, b, contrast(b, CARD_BACK), contrast(b, CARD_FACE)))
    print('wrote environment art to', OUT)


if __name__ == '__main__':
    main()
