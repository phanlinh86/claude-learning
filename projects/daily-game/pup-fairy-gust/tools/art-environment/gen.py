#!/usr/bin/env python3
"""Environment art generator for Ziggy's Windy Wood (a friendly fairy forest).

Writes 100 % original SVGs into game/assets/default/ (see docs/DESIGN.md §3-4):
  levels/<zone>/outside.svg  960x540, opaque, tileable  (sunny, rainy, windy, snowy)
  levels/palette.json        tint / tintAlpha / sky / music / banner / title per zone
  room/wall.svg    1200x540  forest mid-layer: two big trunks with knothole hollows + glow-cap lamps,
                             two transparent openings (x 300-600, 900-1200) under arching branches,
                             a mossy branch (the rail) at y 34-46
  room/counter.svg  600x70   mossy forest floor
  room/fan.svg      120x120  pinwheel-flower petals (the renderer spins it in each hollow)
  room/curtain.svg  120x300  hanging flower vine, pivot top-centre (60,0)
  room/frost.svg    300x220  snow cap + icicles for an opening corner (snowy)
  particles/*.svg            dust, raindrop, snowflake, steam, wind, sparkle, bit, outside_gem, seed

Run:  python3 tools/art-environment/gen.py
Deterministic (fixed seeds), no dependencies.
"""
import json
import math
import os
import random

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "game", "assets", "default")


# ---------------------------------------------------------------- helpers
def hx(c):
    c = c.lstrip("#")
    return [int(c[i:i + 2], 16) for i in (0, 2, 4)]


def tohex(rgb):
    return "#" + "".join("%02x" % max(0, min(255, int(round(v)))) for v in rgb)


def mix(a, b, t):
    a, b = hx(a), hx(b)
    return tohex([a[i] + (b[i] - a[i]) * t for i in range(3)])


def dark(c, f=0.35, base="#1e2230"):
    """Darker shade of the fill for outlines (cool, never pure black)."""
    return mix(c, base, f)


def light(c, f=0.25):
    return mix(c, "#ffffff", f)


def f1(v):
    s = "%.1f" % v
    return "0" if s in ("-0.0", "0.0") else (s[:-2] if s.endswith(".0") else s)


def svg(w, h, body, defs=""):
    d = "<defs>%s</defs>" % defs if defs else ""
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" width="%d" height="%d">%s%s</svg>\n'
            % (w, h, w, h, d, body))


def write(rel, text):
    p = os.path.join(OUT, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w") as fh:
        fh.write(text)
    print("wrote", rel, len(text), "bytes")


def wrap(el, x, half, W):
    """el (absolute coords around x) plus copies shifted by ±W when it crosses a tile edge."""
    out = el
    if x + half > W:
        out += '<g transform="translate(%d 0)">%s</g>' % (-W, el)
    if x - half < 0:
        out += '<g transform="translate(%d 0)">%s</g>' % (W, el)
    return out


def circle(cx, cy, r, fill, extra=""):
    return '<circle cx="%s" cy="%s" r="%s" fill="%s"%s/>' % (f1(cx), f1(cy), f1(r), fill, extra)


def rect(x, y, w, h, fill, extra=""):
    return '<rect x="%s" y="%s" width="%s" height="%s" fill="%s"%s/>' % (f1(x), f1(y), f1(w), f1(h), fill, extra)


def stroke(col, w):
    return ' stroke="%s" stroke-width="%s" stroke-linejoin="round" stroke-linecap="round"' % (col, f1(w))


def blob_path(cx, cy, rx, ry, bumps, rng, jag=0.14):
    """A soft bumpy blob (cloud / canopy) as a closed path of quadratic bumps."""
    pts = []
    for i in range(bumps):
        a = 2 * math.pi * i / bumps
        k = 1 + rng.uniform(-jag, jag)
        pts.append((cx + math.cos(a) * rx * k, cy + math.sin(a) * ry * k))
    d = "M%s %s" % (f1(pts[0][0]), f1(pts[0][1]))
    for i in range(bumps):
        p0, p1 = pts[i], pts[(i + 1) % bumps]
        mx, my = (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2
        ox, oy = mx - cx, my - cy
        ln = math.hypot(ox, oy) or 1
        L = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
        d += " Q%s %s %s %s" % (f1(mx + ox / ln * 0.35 * L), f1(my + oy / ln * 0.35 * L), f1(p1[0]), f1(p1[1]))
    return d + "Z"


def ridge_y(x, y0, waves, W):
    return y0 + sum(a * math.sin(2 * math.pi * k * x / W + ph) for a, k, ph in waves)


def ridge(y0, waves, W, bottom, step=8):
    """Closed path of a periodic hill line: integer wave numbers k => tiles seamlessly."""
    d = ""
    xs = list(range(-2 * step, W + 3 * step, step))   # run past both tile edges so outlines never close on x=0/W
    for i, x in enumerate(xs):
        d += ("M" if i == 0 else "L") + "%s %s " % (f1(x), f1(ridge_y(x, y0, waves, W)))
    return d + "L%d %d L%d %d Z" % (xs[-1], bottom + 20, xs[0], bottom + 20)


def smooth(pts, closed=False):
    """Catmull-Rom through pts as cubic Béziers."""
    n = len(pts)
    d = "M%s %s" % (f1(pts[0][0]), f1(pts[0][1]))
    rng_ = range(n if closed else n - 1)
    for i in rng_:
        p0 = pts[(i - 1) % n] if closed else pts[max(i - 1, 0)]
        p1, p2 = pts[i], pts[(i + 1) % n]
        p3 = pts[(i + 2) % n] if closed else pts[min(i + 2, n - 1)]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += " C%s %s %s %s %s %s" % (f1(c1[0]), f1(c1[1]), f1(c2[0]), f1(c2[1]), f1(p2[0]), f1(p2[1]))
    return d + ("Z" if closed else "")


def grad_v(id_, stops):
    s = "".join('<stop offset="%s" stop-color="%s"/>' % (o, c) for o, c in stops)
    return '<linearGradient id="%s" x1="0" y1="0" x2="0" y2="1">%s</linearGradient>' % (id_, s)


def glow(id_, col, a0=0.6):
    return ('<radialGradient id="%s"><stop offset="0" stop-color="%s" stop-opacity="%s"/>'
            '<stop offset="0.4" stop-color="%s" stop-opacity="%.2f"/>'
            '<stop offset="1" stop-color="%s" stop-opacity="0"/></radialGradient>' % (id_, col, a0, col, a0 * 0.45, col))


def star4(x, y, r, col, op=1.0):
    k = r * 0.28
    d = "M%s %s Q%s %s %s %s Q%s %s %s %s Q%s %s %s %s Q%s %s %s %sZ" % (
        f1(x), f1(y - r), f1(x + k), f1(y - k), f1(x + r), f1(y), f1(x + k), f1(y + k), f1(x), f1(y + r),
        f1(x - k), f1(y + k), f1(x - r), f1(y), f1(x - k), f1(y - k), f1(x), f1(y - r))
    return '<path d="%s" fill="%s" opacity="%.2f"/>' % (d, col, op)


W_OUT, H_OUT = 960, 540


# ---------------------------------------------------------------- outside building blocks
def cloud(x, y, rx, ry, top, under, rng, op=1.0, stretch=1.0):
    g = '<g opacity="%.2f">' % op
    g += '<path d="%s" fill="%s"/>' % (blob_path(x, y + ry * 0.22, rx * stretch, ry * 0.85, 11, rng), under)
    g += '<path d="%s" fill="%s"/>' % (blob_path(x - rx * 0.06, y - ry * 0.05, rx * 0.9 * stretch, ry * 0.72, 11, rng), top)
    return g + '</g>'


def round_tree(x, base, s, leaf, trunk, rng, sw=3, lean=0.0, snow=None):
    """Distant friendly round tree; lean (px at the top) bends it with the wind."""
    to, lo = dark(trunk, 0.4), dark(leaf, 0.35)
    th = 46 * s
    tx = x + lean * 0.6
    el = '<path d="M%s %s Q%s %s %s %s L%s %s Q%s %s %s %sZ" fill="%s"%s/>' % (
        f1(x - 6 * s), f1(base), f1(x - 4 * s + lean * 0.2), f1(base - th * 0.5), f1(tx - 4 * s), f1(base - th),
        f1(tx + 4 * s), f1(base - th), f1(x + 4 * s + lean * 0.2), f1(base - th * 0.5), f1(x + 6 * s), f1(base),
        trunk, stroke(to, sw))
    cx, cy, rx, ry = x + lean, base - th - 26 * s, 40 * s, 34 * s
    if lean:
        rx *= 1.12
    el += '<path d="%s" fill="%s"%s/>' % (blob_path(cx, cy, rx, ry, 11, rng, 0.1), leaf, stroke(lo, sw))
    el += '<path d="%s" fill="%s"/>' % (blob_path(cx + rx * 0.18, cy + ry * 0.32, rx * 0.68, ry * 0.46, 9, rng, 0.08), mix(leaf, lo, 0.45))
    if snow:
        el += '<path d="%s" fill="%s"/>' % (blob_path(cx - rx * 0.05, cy - ry * 0.55, rx * 0.8, ry * 0.36, 9, rng, 0.08), snow)
    else:
        el += '<path d="%s" fill="%s" opacity="0.8"/>' % (blob_path(cx - rx * 0.3, cy - ry * 0.38, rx * 0.3, ry * 0.22, 7, rng, 0.1), light(leaf, 0.3))
    return el, rx + sw + abs(lean)


def pine(x, base, s, col, snow, sw=3):
    o = dark(col, 0.4)
    el = rect(x - 4 * s, base - 14 * s, 8 * s, 16 * s, "#5e4f52", stroke(dark("#5e4f52"), sw))
    for i, (w, y0, h) in enumerate(((34, 10, 34), (28, 34, 30), (20, 56, 28))):
        by, ty = base - y0 * s, base - (y0 + h) * s
        el += '<path d="M%s %s Q%s %s %s %s Q%s %s %s %sZ" fill="%s"%s/>' % (
            f1(x - w * s), f1(by), f1(x - w * 0.3 * s), f1(by - h * 0.55 * s), f1(x), f1(ty),
            f1(x + w * 0.3 * s), f1(by - h * 0.55 * s), f1(x + w * s), f1(by), col, stroke(o, sw))
        if snow:
            el += '<path d="M%s %s Q%s %s %s %s Q%s %s %s %s Q%s %s %s %sZ" fill="%s"/>' % (
                f1(x - w * 0.42 * s), f1(by - h * 0.5 * s), f1(x - w * 0.2 * s), f1(by - h * 0.75 * s), f1(x), f1(ty + 2 * s),
                f1(x + w * 0.2 * s), f1(by - h * 0.75 * s), f1(x + w * 0.42 * s), f1(by - h * 0.5 * s),
                f1(x), f1(by - h * 0.38 * s), f1(x - w * 0.42 * s), f1(by - h * 0.5 * s), snow)
    return el, 36 * s


def cottage(x, base, s, cap, body="#efe3cc", lit=False, snow=None, sw=3):
    """A tiny toadstool cottage: cream stem-house with a round door + window under a big spotted cap."""
    bo, co = dark(body, 0.4), dark(cap, 0.38)
    w, h = 22 * s, 30 * s
    el = '<path d="M%s %s L%s %s Q%s %s %s %s L%s %sZ" fill="%s"%s/>' % (
        f1(x - w), f1(base), f1(x - w * 0.85), f1(base - h), f1(x), f1(base - h - 4 * s), f1(x + w * 0.85), f1(base - h),
        f1(x + w), f1(base), body, stroke(bo, sw))
    el += '<path d="M%s %s L%s %s Q%s %s %s %s L%s %sZ" fill="%s"/>' % (
        f1(x + w * 0.35), f1(base - 1), f1(x + w * 0.4), f1(base - h + 2), f1(x + w * 0.7), f1(base - h + 1),
        f1(x + w * 0.82), f1(base - h + 2), f1(x + w * 0.92), f1(base - 1), mix(body, bo, 0.35))
    # door
    el += '<path d="M%s %s L%s %s A%s %s 0 0 1 %s %s L%s %sZ" fill="#7d6a8e"%s/>' % (
        f1(x - 13 * s), f1(base), f1(x - 13 * s), f1(base - 12 * s), f1(5 * s), f1(5 * s), f1(x - 3 * s), f1(base - 12 * s),
        f1(x - 3 * s), f1(base), stroke("#4f4362", sw * 0.7))
    win = "#ffe27a" if lit else "#a9c9dc"
    el += circle(x + 8 * s, base - 17 * s, 5 * s, win, stroke(bo, sw * 0.7))
    if lit:
        el = circle(x + 8 * s, base - 17 * s, 26 * s, "url(#winglow)") + circle(x - 8 * s, base - 8 * s, 18 * s, "url(#winglow)") + el
        el += '<path d="M%s %s L%s %s A%s %s 0 0 1 %s %s L%s %sZ" fill="#ffd96b"/>' % (
            f1(x - 11 * s), f1(base), f1(x - 11 * s), f1(base - 11 * s), f1(3 * s), f1(3 * s), f1(x - 5 * s), f1(base - 11 * s), f1(x - 5 * s), f1(base))
    # cap
    cw, ch, cy = 36 * s, 26 * s, base - h + 6 * s
    el += '<path d="M%s %s Q%s %s %s %s Q%s %s %s %s Q%s %s %s %sZ" fill="%s"%s/>' % (
        f1(x - cw), f1(cy), f1(x - cw * 0.95), f1(cy - ch * 1.25), f1(x), f1(cy - ch * 1.3),
        f1(x + cw * 0.95), f1(cy - ch * 1.25), f1(x + cw), f1(cy), f1(x), f1(cy + 7 * s), f1(x - cw), f1(cy),
        cap, stroke(co, sw))
    el += '<path d="M%s %s Q%s %s %s %s Q%s %s %s %s Q%s %s %s %sZ" fill="%s"/>' % (
        f1(x + cw * 0.15), f1(cy + 4 * s), f1(x + cw * 0.75), f1(cy - ch * 0.25), f1(x + cw * 0.55), f1(cy - ch * 1.0),
        f1(x + cw * 0.95), f1(cy - ch * 0.7), f1(x + cw * 0.97), f1(cy), f1(x + cw * 0.5), f1(cy + 5 * s), f1(x + cw * 0.15), f1(cy + 4 * s),
        mix(cap, co, 0.4))
    if snow:
        el += '<path d="M%s %s Q%s %s %s %s Q%s %s %s %s Q%s %s %s %sZ" fill="%s"%s/>' % (
            f1(x - cw * 0.78), f1(cy - ch * 0.55), f1(x - cw * 0.7), f1(cy - ch * 1.3), f1(x), f1(cy - ch * 1.33),
            f1(x + cw * 0.7), f1(cy - ch * 1.3), f1(x + cw * 0.8), f1(cy - ch * 0.55), f1(x), f1(cy - ch * 0.85),
            f1(x - cw * 0.78), f1(cy - ch * 0.55), snow, stroke(mix(snow, "#7f8ac0", 0.4), sw * 0.6))
    else:
        for dx, dy, r in ((-0.5, -0.55, 4.2), (0.05, -0.95, 4.8), (0.5, -0.5, 3.6), (-0.15, -0.35, 2.8)):
            el += circle(x + cw * dx, cy + ch * dy, r * s, "#fbf3e4")
    return el, cw + sw


def fern(x, base, s, col, lean=0.25, rng=None, op=1.0):
    """A fern frond: curved stem with alternating soft leaflets."""
    tipx, tipy = x + lean * 60 * s, base - 70 * s
    cx_, cy_ = x + lean * 10 * s, base - 50 * s
    el = '<path d="M%s %s Q%s %s %s %s" fill="none"%s/>' % (f1(x), f1(base), f1(cx_), f1(cy_), f1(tipx), f1(tipy), stroke(col, 3 * s))
    n = 8
    for i in range(1, n):
        t = i / n
        px = (1 - t) ** 2 * x + 2 * (1 - t) * t * cx_ + t * t * tipx
        py = (1 - t) ** 2 * base + 2 * (1 - t) * t * cy_ + t * t * tipy
        dx = 2 * (1 - t) * (cx_ - x) + 2 * t * (tipx - cx_)
        dy = 2 * (1 - t) * (cy_ - base) + 2 * t * (tipy - cy_)
        ang = math.degrees(math.atan2(dy, dx))
        L = (1 - t * 0.7) * 16 * s
        for side in (-1, 1):
            a = ang + side * 65
            ex, ey = px + math.cos(math.radians(a)) * L * 0.5, py + math.sin(math.radians(a)) * L * 0.5
            el += '<ellipse cx="%s" cy="%s" rx="%s" ry="%s" transform="rotate(%s %s %s)" fill="%s"/>' % (
                f1(ex), f1(ey), f1(L * 0.55), f1(L * 0.22), f1(a), f1(ex), f1(ey), col)
    return '<g opacity="%.2f">%s</g>' % (op, el), 60 * s


def dandelion(x, base, s, h, head="#ffffff", ring="#b9c2d6", stem="#6f9a5c", sw=2):
    tx, ty = x + 4 * s, base - h * s
    el = '<path d="M%s %s Q%s %s %s %s" fill="none"%s/>' % (f1(x), f1(base), f1(x - 3 * s), f1(base - h * 0.5 * s), f1(tx), f1(ty), stroke(stem, 2.2 * s))
    el += circle(tx, ty, 9 * s, head, stroke(ring, sw))
    for i in range(10):
        a = i * math.pi / 5
        el += '<path d="M%s %s L%s %s" %s/>' % (f1(tx), f1(ty), f1(tx + math.cos(a) * 7 * s), f1(ty + math.sin(a) * 7 * s), stroke(ring, 0.9 * s)[1:])
    el += circle(tx, ty, 2.2 * s, "#a89b7a")
    return el, 12 * s


def flower(x, y, r, petal, center="#f6d860"):
    el = ""
    for i in range(5):
        a = i * 2 * math.pi / 5 - math.pi / 2
        el += circle(x + math.cos(a) * r, y + math.sin(a) * r, r * 0.85, petal)
    return el + circle(x, y, r * 0.7, center)


def tuft(x, base, s, col):
    o = ""
    for dx, h, lean in ((-6, 14, -5), (0, 20, 1), (6, 13, 6)):
        o += '<path d="M%s %s Q%s %s %s %s" fill="none"%s/>' % (
            f1(x + dx * s), f1(base), f1(x + dx * s + lean * 0.3 * s), f1(base - h * 0.6 * s), f1(x + (dx + lean) * s), f1(base - h * s), stroke(col, 3 * s))
    return o


def scatter(rng, W, items, xs, fn):
    """Place fn(x, ...) at each x with wrap; fn returns (el, half)."""
    out = ""
    for x in xs:
        el, half = fn(x)
        out += wrap(el, x, half, W)
    return out


def even_xs(n, W, rng, jitter=0.3, off=0.0):
    step = W / n
    return [(off + i * step + rng.uniform(-jitter, jitter) * step) % W for i in range(n)]


# ---------------------------------------------------------------- sunny: morning meadow
def gen_sunny():
    W, H = W_OUT, H_OUT
    rng = random.Random(11)
    defs = grad_v("sky", [(0, "#8fd0ee"), (0.55, "#c8e9f1"), (0.78, "#f6f1cf"), (1, "#fbf3d6")])
    defs += glow("sun", "#fff6c8", 0.85) + glow("winglow", "#ffe27a", 0.5)
    b = rect(0, 0, W, H, "url(#sky)")
    # soft morning sun (pale gold, never orange), with a halo
    b += circle(760, 150, 150, "url(#sun)") + circle(760, 150, 46, "#fff4c4", stroke("#f1dc8e", 4)) + circle(748, 140, 16, "#fffbe6")
    for x, y, rx, ry, op in ((130, 90, 80, 28, 0.95), (430, 60, 60, 22, 0.9), (600, 200, 70, 22, 0.75), (930, 110, 64, 22, 0.9), (280, 190, 50, 16, 0.7)):
        b += wrap(cloud(x, y, rx, ry, "#ffffff", "#e4ecf4", rng, op), x, rx * 1.2, W)
    # far hills (blue-green), mid hills, near meadow
    far = [(14, 1, 0.4), (8, 3, 1.3), (4, 5, 2.0)]
    mid = [(12, 2, 2.2), (7, 4, 0.3), (3, 7, 1.0)]
    b += '<path d="%s" fill="#a9d2bf"%s/>' % (ridge(300, far, W, H), stroke("#8dbba8", 3))
    # distant round trees on the far ridge
    for x in even_xs(9, W, rng, 0.25, 30):
        b += wrap(round_tree(x, ridge_y(x, 300, far, W) + 8, 0.55, "#8fc4a3", "#9a8a80", rng, 2.5)[0], x, 30, W)
    b += '<path d="%s" fill="#8cc28e"%s/>' % (ridge(362, mid, W, H), stroke("#6ea477", 3))
    # mid trees + toadstool cottages
    for x in (90, 410, 560, 880):
        b += wrap(round_tree(x, ridge_y(x, 362, mid, W) + 10, 0.85, "#78b183", "#8e7c72", rng, 3)[0], x, 44, W)
    for x, cap, s in ((230, "#b56a9b", 0.95), (690, "#9a6aa8", 0.85), (330, "#a96585", 0.7)):
        b += wrap(cottage(x, ridge_y(x, 362, mid, W) + 12, s, cap)[0], x, 40, W)
    near = [(6, 2, 0.8), (4, 5, 2.4)]
    b += '<path d="%s" fill="#7bb174"%s/>' % (ridge(430, near, W, H), stroke("#5e9461", 3))
    b += '<path d="%s" fill="#6ea56a"/>' % ridge(470, [(5, 3, 1.1), (3, 6, 0.2)], W, H)
    for x in even_xs(22, W, rng, 0.4):
        b += wrap(tuft(x, ridge_y(x, 430, near, W) + 14 + rng.uniform(0, 30), 1.0, "#5e9461"), x, 12, W)
    for x in even_xs(26, W, rng, 0.45, 10):
        y = ridge_y(x, 430, near, W) + 22 + rng.uniform(0, 70)
        col = rng.choice(["#f7f2e6", "#c9b6e6", "#f6e27a", "#b8cdf0"])
        b += wrap(flower(x, y, 3.2, col, "#f0c94e" if col != "#f6e27a" else "#fffbe6"), x, 8, W)
    write("levels/sunny/outside.svg", svg(W, H, b, defs))


# ---------------------------------------------------------------- rainy: grey noon, pastel rainbow, misty hills, ferns
def gen_rainy():
    W, H = W_OUT, H_OUT
    rng = random.Random(22)
    defs = grad_v("sky", [(0, "#8d9fb3"), (0.6, "#b7c4cf"), (1, "#d3dad9")])
    defs += grad_v("mist", [(0, "#dfe6e6"), (1, "#dfe6e6")])
    b = rect(0, 0, W, H, "url(#sky)")
    # rainbow (rose-pink, butter, mint, sky, lavender — no orange), soft
    cols = ["#e8a9c4", "#f3df8c", "#a9dcb4", "#9fc8ea", "#b9a6de"]
    for i, c in enumerate(cols):
        r = 360 - i * 13
        b += '<path d="M%s 470 A%s %s 0 0 1 %s 470" fill="none" stroke="%s" stroke-width="14" opacity="0.62"/>' % (
            f1(480 - r), r, r, f1(480 + r), c)
    # rain clouds
    for x, y, rx, ry in ((90, 70, 120, 40), (330, 40, 110, 34), (560, 80, 130, 40), (820, 45, 120, 38), (980 - 960, 150, 70, 22), (700, 170, 80, 24)):
        b += wrap(cloud(x, y, rx, ry, "#d5dce4", "#a9b6c5", rng, 0.95), x, rx * 1.25, W)
    far = [(10, 2, 0.7), (6, 3, 2.0), (3, 7, 0.4)]
    b += '<path d="%s" fill="#a7bcbe"/>' % ridge(312, far, W, H)
    for x in even_xs(8, W, rng, 0.25, 50):
        b += wrap(pine(x, ridge_y(x, 312, far, W) + 6, 0.6, "#8fa9ad", None, 2.5)[0], x, 24, W)
    b += rect(0, 300, W, 80, "url(#mist)", ' opacity="0.45"')
    mid = [(12, 1, 1.4), (8, 3, 0.1), (3, 6, 2.2)]
    b += '<path d="%s" fill="#8aa99b"%s/>' % (ridge(370, mid, W, H), stroke("#6e8f82", 3))
    for x in (120, 470, 760):
        b += wrap(round_tree(x, ridge_y(x, 370, mid, W) + 10, 0.85, "#6f9a88", "#7e7371", rng, 3)[0], x, 44, W)
    for x, cap in ((300, "#8d6a9c"), (620, "#a06a8e")):
        b += wrap(cottage(x, ridge_y(x, 370, mid, W) + 12, 0.85, cap)[0], x, 36, W)
    b += rect(0, 360, W, 60, "url(#mist)", ' opacity="0.3"')
    near = [(6, 2, 2.6), (4, 4, 0.9)]
    b += '<path d="%s" fill="#6f9480"%s/>' % (ridge(438, near, W, H), stroke("#557a68", 3))
    # puddles
    for x, y in ((180, 500), (520, 492), (820, 506)):
        b += wrap('<ellipse cx="%s" cy="%s" rx="56" ry="9" fill="#a9bccb"%s/><ellipse cx="%s" cy="%s" rx="22" ry="3" fill="#d6e2ea"/>' % (
            x, y, stroke("#7f97a6", 3), x - 14, y - 2), x, 60, W)
    # fern silhouettes in front
    for x in even_xs(14, W, rng, 0.35, 20):
        base = ridge_y(x, 438, near, W) + 30 + rng.uniform(0, 40)
        b += wrap(fern(x, base, rng.uniform(0.8, 1.15), "#4f7a68", rng.uniform(-0.4, 0.5))[0], x, 64, W)
    write("levels/rainy/outside.svg", svg(W, H, b, defs))


# ---------------------------------------------------------------- windy: blustery afternoon, streaming clouds, bent trees, dandelions
def gen_windy():
    W, H = W_OUT, H_OUT
    rng = random.Random(33)
    defs = grad_v("sky", [(0, "#7cc4ea"), (0.6, "#b9e2f0"), (1, "#e8f4e6")])
    b = rect(0, 0, W, H, "url(#sky)")
    # streaming clouds with wind lines
    for x, y, rx, ry in ((110, 70, 90, 22), (420, 120, 110, 24), (720, 60, 100, 22), (300, 220, 70, 16), (860, 200, 80, 18)):
        b += wrap(cloud(x, y, rx, ry, "#ffffff", "#dbe8f2", rng, 0.95, 1.35), x, rx * 1.6, W)
        for k in range(2):
            yy = y - 6 + k * 14
            b += wrap('<path d="M%s %s q40 -6 80 0 t70 0" fill="none"%s opacity="0.7"/>' % (f1(x + rx * 1.25), f1(yy), stroke("#ffffff", 3)), x + rx * 1.25 + 75, 80, W)
    for x, y in ((560, 170), (200, 150), (40, 260), (640, 260)):
        b += wrap('<path d="M%s %s q30 -8 60 0 q20 6 30 -4 q4 -6 -3 -8" fill="none"%s opacity="0.65"/>' % (x, y, stroke("#f4fbff", 3)), x + 45, 50, W)
    far = [(16, 1, 2.1), (8, 2, 0.4), (4, 6, 1.6)]
    b += '<path d="%s" fill="#a9d4b9"%s/>' % (ridge(306, far, W, H), stroke("#8cbca1", 3))
    for x in even_xs(10, W, rng, 0.25, 15):
        b += wrap(round_tree(x, ridge_y(x, 306, far, W) + 6, 0.5, "#93c6a0", "#968a80", rng, 2.5, lean=14)[0], x, 36, W)
    mid = [(10, 3, 0.6), (6, 1, 2.0), (3, 5, 1.2)]
    b += '<path d="%s" fill="#94c27c"%s/>' % (ridge(372, mid, W, H), stroke("#76a564", 3))
    for x in (150, 520, 830):
        b += wrap(round_tree(x, ridge_y(x, 372, mid, W) + 10, 0.9, "#79ae76", "#8a7a70", rng, 3, lean=26)[0], x, 72, W)
    b += wrap(cottage(330, ridge_y(330, 372, mid, W) + 12, 0.85, "#9b6aa6")[0], 330, 36, W)
    near = [(7, 2, 1.0), (3, 5, 2.6)]
    b += '<path d="%s" fill="#86b96c"%s/>' % (ridge(436, near, W, H), stroke("#689a56", 3))
    b += '<path d="%s" fill="#7aad62"/>' % ridge(480, [(5, 3, 0.4)], W, H)
    # dandelion field: puffs and a few yellow heads, bent grass
    for x in even_xs(30, W, rng, 0.45):
        base = ridge_y(x, 436, near, W) + 18 + rng.uniform(0, 70)
        b += wrap(tuft(x + 8, base, 1.0, "#5f9550"), x + 8, 14, W)
    for x in even_xs(18, W, rng, 0.4, 12):
        base = ridge_y(x, 436, near, W) + 40 + rng.uniform(0, 50)
        if rng.random() < 0.72:
            b += wrap(dandelion(x, base, rng.uniform(0.8, 1.1), rng.uniform(26, 40))[0], x, 16, W)
        else:
            b += wrap('<path d="M%s %s l2 -22" fill="none"%s/>' % (f1(x), f1(base), stroke("#5f9550", 2.4)) + flower(x + 2, base - 24, 4.2, "#f5d64e", "#e9c23a"), x, 10, W)
    # loose seeds drifting
    for x, y in ((90, 250), (260, 300), (480, 230), (610, 330), (770, 280), (900, 340), (380, 380)):
        b += '<g opacity="0.85">%s</g>' % seed_shape(x, y, 0.8, -25)
    write("levels/windy/outside.svg", svg(W, H, b, defs))


# ---------------------------------------------------------------- snowy: night, moon, stars, snowy hills, glowing fairy houses
def gen_snowy():
    W, H = W_OUT, H_OUT
    rng = random.Random(44)
    defs = grad_v("sky", [(0, "#1a2656"), (0.55, "#2f4380"), (1, "#566aa6")])
    defs += glow("moon", "#e9ecff", 0.55) + glow("winglow", "#ffe07a", 0.6)
    b = rect(0, 0, W, H, "url(#sky)")
    for i in range(70):
        x, y = rng.uniform(0, W), rng.uniform(8, 300)
        r = rng.choice([1.4, 1.8, 2.2, 3.5, 5])
        b += wrap(star4(x, y, r, "#fff7dc", rng.uniform(0.6, 1)) if r > 3 else circle(x, y, r * 0.7, "#f2f2ff", ' opacity="%.2f"' % rng.uniform(0.5, 1)), x, 6, W)
    b += circle(250, 130, 140, "url(#moon)") + circle(250, 130, 52, "#e6dec0", stroke("#c4bc9c", 4))
    b += circle(243, 123, 43, "#f7f2dc")
    for cx, cy, r in ((228, 112, 8), (262, 150, 6), (236, 150, 4.5)):
        b += circle(cx, cy, r, "#e6dfc2")
    b += wrap(cloud(600, 110, 90, 20, "#4c5f98", "#3c4e86", rng, 0.8, 1.2), 600, 120, W)
    b += wrap(cloud(900, 200, 70, 16, "#4c5f98", "#3c4e86", rng, 0.7, 1.2), 900, 95, W)
    far = [(12, 2, 0.3), (7, 3, 1.7), (3, 7, 0.9)]
    b += '<path d="%s" fill="#8e9ccc"%s/>' % (ridge(310, far, W, H), stroke("#7484b8", 3))
    for x in even_xs(10, W, rng, 0.25, 40):
        b += wrap(pine(x, ridge_y(x, 310, far, W) + 6, 0.55, "#4f6c8c", "#c9d3ee", 2.5)[0], x, 22, W)
    mid = [(11, 1, 2.6), (7, 3, 0.5), (3, 6, 1.9)]
    b += '<path d="%s" fill="#b6c1e4"%s/>' % (ridge(372, mid, W, H), stroke("#8c98c8", 3))
    for x in (70, 430, 600, 900):
        b += wrap(pine(x, ridge_y(x, 372, mid, W) + 10, 0.95, "#3f6a78", "#e8eefa", 3)[0], x, 38, W)
    for x, cap, s in ((200, "#8a5f92", 1.0), (520, "#7d5a95", 0.85), (760, "#94608a", 1.05)):
        b += wrap(cottage(x, ridge_y(x, 372, mid, W) + 12, s, cap, "#e4dccb", lit=True, snow="#f2f5fd")[0], x, 46, W)
    near = [(6, 2, 0.2), (4, 5, 1.4)]
    b += '<path d="%s" fill="#d3dbf2"%s/>' % (ridge(438, near, W, H), stroke("#9ea9d4", 3))
    b += '<path d="%s" fill="#c3cdec"/>' % ridge(482, [(5, 3, 2.0)], W, H)
    for x in even_xs(16, W, rng, 0.4):
        y = ridge_y(x, 438, near, W) + 20 + rng.uniform(0, 70)
        b += wrap(star4(x, y, 3, "#ffffff", 0.9), x, 4, W)
    write("levels/snowy/outside.svg", svg(W, H, b, defs))


# ---------------------------------------------------------------- wall (forest mid-layer)
WALL_W, WALL_H = 1200, 540
OPENINGS = [(300, 600), (900, 1200)]
OPEN_C = [450, 1050]
ARCH_HALF = 168          # the arch spans the gap between trunk edges (~282-618)
TRUNKS = [150, 750]
HOLLOWS = [(150, 300), (750, 300)]
HOLLOW_R = 54
LAMPS = [(150, 228), (750, 228)]
CURTAIN_PIVOTS = [288, 612, 888, 1212]
BARK, BARK_SH, BARK_HI, BARK_O = "#867567", "#6f6058", "#a39384", "#4c4140"
LEAF, LEAF_SH, LEAF_HI, LEAF_O = "#5f8e6e", "#4b765d", "#7aa982", "#36574a"
MOSS, MOSS_O = "#7fac6a", "#557d4c"


def arch_y(x):
    """Bottom edge of the canopy: an arch over each opening, low over the trunks."""
    best = 200.0
    for c in OPEN_C:
        dx = min(abs(x - c), abs(x - c - WALL_W), abs(x - c + WALL_W))
        if dx < ARCH_HALF:
            best = min(best, 178 - 84 * math.sqrt(1 - (dx / ARCH_HALF) ** 2))
    return best


def canopy_path(off=0.0, step=24):
    """Canopy from y=0 down to the scalloped arch edge (shifted up by off)."""
    W = WALL_W
    d = "M%d -20 L%d -20 " % (-2 * step, W + 2 * step)
    xs = list(range(W + 2 * step, -2 * step - 1, -step))
    d += "L%d %s " % (xs[0], f1(arch_y(xs[0] % W) - off))
    for i in range(len(xs) - 1):
        x0, x1 = xs[i], xs[i + 1]
        y0, y1 = arch_y(x0 % W) - off, arch_y(x1 % W) - off
        mx = (x0 + x1) / 2
        d += "Q%s %s %s %s " % (f1(mx), f1(max(y0, y1) + 13), f1(x1), f1(y1))
    return d + "Z"


TRUNK_PROFILE = [(70, 108, 106), (150, 112, 110), (220, 116, 114), (300, 120, 118), (370, 126, 124),
                 (420, 138, 134), (455, 158, 152), (490, 178, 172), (545, 186, 180)]


def trunk_path(cx, k=1.0, dx=0.0):
    left = [(cx - hl * k + dx, y) for y, hl, hr in TRUNK_PROFILE]
    right = [(cx + hr * k + dx, y) for y, hl, hr in reversed(TRUNK_PROFILE)]
    # smooth each side, join with straight lines at top and bottom
    d = smooth(left)
    d += " L%s %s" % (f1(right[0][0]), f1(right[0][1]))
    d += smooth(right)[len("M%s %s" % (f1(right[0][0]), f1(right[0][1]))):]
    return d + "Z"


def gen_wall():
    W, H = WALL_W, WALL_H
    rng = random.Random(55)
    defs = ('<radialGradient id="hole" cx="0.5" cy="0.42" r="0.6"><stop offset="0" stop-color="#1f1b29"/>'
            '<stop offset="0.8" stop-color="#2b2535"/><stop offset="1" stop-color="#3a3242"/></radialGradient>')
    b = ""
    # --- undergrowth band behind everything at the bottom (low, calm): fills y ~410-540
    ug = [(8, 3, 0.5), (5, 7, 1.9), (3, 11, 0.2)]
    b += '<path d="%s" fill="#4e7a62"%s/>' % (ridge(418, ug, W, H + 10, 6), stroke("#3a5d4c", 4))
    for x in even_xs(16, W, rng, 0.3, 20):
        y = ridge_y(x, 418, ug, W) + 4
        b += wrap('<path d="%s" fill="#5d8b6e"/>' % blob_path(x, y + 8, 36, 16, 9, rng, 0.12), x, 44, W)
    for x in even_xs(10, W, rng, 0.35, 70):
        b += wrap(fern(x, 470 + rng.uniform(0, 20), rng.uniform(0.6, 0.8), "#456e58", rng.uniform(-0.4, 0.4))[0], x, 50, W)
    b += rect(0, 466, W, 80, "#4a6b55")

    # --- canopy (union outline: shadow shape with stroke, then base shifted up = one-step shading)
    b += '<path d="%s" fill="%s"%s/>' % (canopy_path(0), LEAF_SH, stroke(LEAF_O, 8))
    b += '<path d="%s" fill="%s"/>' % (canopy_path(0), LEAF_SH)
    b += '<path d="%s" fill="%s"/>' % (canopy_path(16), LEAF)
    # --- trunks
    for cx in TRUNKS:
        t = '<path d="%s" fill="%s"%s/>' % (trunk_path(cx), BARK, stroke(BARK_O, 4))
        # one-step shadow on the right third
        sh = [(cx + 40, 70), (cx + 52, 220), (cx + 60, 370), (cx + 80, 460), (cx + 110, 545)]
        rt = [(cx + hr - 1, y) for y, hl, hr in reversed(TRUNK_PROFILE)]
        t += '<path d="%s L%s %s %s Z" fill="%s"/>' % (smooth(sh), f1(rt[0][0]), f1(rt[0][1]), smooth(rt)[len("M%s %s" % (f1(rt[0][0]), f1(rt[0][1]))):].replace("C", "C", 1), BARK_SH)
        # bark grooves (soft), avoiding the hollow
        for gx, y0, y1 in ((-80, 130, 420), (-50, 380, 460), (70, 150, 230), (82, 370, 450), (-90, 160, 250), (20, 380, 450)):
            col = BARK_HI if gx < 30 else dark(BARK_SH, 0.2)
            t += '<path d="M%s %s Q%s %s %s %s" fill="none"%s/>' % (
                f1(cx + gx), y0, f1(cx + gx + 8), (y0 + y1) / 2, f1(cx + gx - 2), y1, stroke(col, 4))
        # moss: lumpy cushions on the root flare and up the left side (one-step shading)
        for mx, my, rx, ry in ((cx - 128, 446, 44, 18), (cx - 96, 192, 14, 34), (cx + 132, 458, 34, 14)):
            t += '<path d="%s" fill="%s"%s/>' % (blob_path(mx, my, rx, ry, 10, rng, 0.18), MOSS, stroke(MOSS_O, 3))
            t += '<path d="%s" fill="%s"/>' % (blob_path(mx - rx * 0.2, my - ry * 0.3, rx * 0.5, ry * 0.4, 8, rng, 0.1), light(MOSS, 0.22))
        # hollow (knothole) with a raised bark rim; dark inside — the renderer spins the petals here
        hy = 300
        t += circle(cx, hy, 64, BARK_HI, stroke(BARK_O, 4))
        t += '<path d="M%s %s A64 64 0 0 0 %s %s A58 58 0 0 1 %s %sZ" fill="%s"/>' % (
            f1(cx + 45), f1(hy + 45), f1(cx - 45), f1(hy + 45), f1(cx + 45), f1(hy + 45), mix(BARK_HI, BARK_SH, 0.5))
        t += circle(cx, hy, HOLLOW_R, "url(#hole)", stroke(BARK_O, 4))
        t += '<path d="M%s %s A50 50 0 0 1 %s %s" fill="none"%s opacity="0.6"/>' % (f1(cx - 40), f1(hy - 26), f1(cx + 40), f1(hy - 26), stroke("#151220", 6))
        # glow-cap mushroom lamp (OFF: pale grey-lilac glass) sitting on the rim
        lx, ly = cx, 228
        t += '<path d="M%s %s L%s %s Q%s %s %s %s L%s %sZ" fill="#ece3d2"%s/>' % (
            f1(lx - 4), f1(ly + 15), f1(lx - 3), f1(ly + 6), f1(lx), f1(ly + 4), f1(lx + 3), f1(ly + 6), f1(lx + 4), f1(ly + 15), stroke("#a49a8a", 2))
        t += circle(lx, ly, 10, "#cfc9d8", stroke("#8f879e", 2.5))
        t += circle(lx - 3.5, ly - 3.5, 2.6, "#f3f0f7")
        # little bracket fungi shelves (cream with lilac edges) beside the hollow
        for sx, sy, w in ((cx + 70, 360, 26), (cx + 62, 376, 18), (cx - 92, 330, 20)):
            t += '<path d="M%s %s Q%s %s %s %s Z" fill="#ece0cf"%s/>' % (
                f1(sx - w), f1(sy), f1(sx), f1(sy - 15), f1(sx + w), f1(sy), stroke("#9d8fa7", 3))
        if cx == 150:
            # a small round fairy door at the trunk foot (lavender wood, gold knob)
            dx_, dy_ = cx + 60, 462
            t += '<path d="M%s %s L%s %s A20 20 0 0 1 %s %s L%s %sZ" fill="#8d7ba6"%s/>' % (
                f1(dx_ - 20), dy_, f1(dx_ - 20), dy_ - 30, f1(dx_ + 20), dy_ - 30, f1(dx_ + 20), dy_, stroke("#574a6e", 4))
            t += '<path d="M%s %s L%s %s M%s %s L%s %s" fill="none"%s/>' % (dx_ - 7, dy_ - 2, dx_ - 7, dy_ - 40, dx_ + 7, dy_ - 2, dx_ + 7, dy_ - 40, stroke("#6e5f88", 3))
            t += circle(dx_ + 12, dy_ - 22, 3.5, "#f0d66e", stroke("#b49a3a", 1.5))
            t += '<path d="M%s %s Q%s %s %s %s" fill="none"%s/>' % (dx_ - 26, dy_ - 56, dx_, dy_ - 64, dx_ + 26, dy_ - 56, stroke(MOSS, 6))
        else:
            # a round knot window with a tiny leaf sill
            kx, ky = cx - 58, 418
            t += '<ellipse cx="%s" cy="%s" rx="16" ry="12" fill="%s"%s/>' % (kx, ky, BARK_SH, stroke(BARK_O, 4))
            t += '<ellipse cx="%s" cy="%s" rx="8" ry="5" fill="%s"/>' % (kx + 1, ky + 1, dark(BARK_SH, 0.3))
        b += wrap(t, cx, 190, W)

    # arching branches (over the trunk tops, so they grow out of the trunks) along the arch edge, over each opening
    for c in OPEN_C:
        pts = [(c + t * ARCH_HALF * 1.02, arch_y(c + t * ARCH_HALF * 0.98) - 26) for t in [-1, -0.75, -0.45, -0.15, 0.15, 0.45, 0.75, 1]]
        br = '<path d="%s" fill="none"%s/>' % (smooth(pts), stroke(BARK_O, 22))
        br += '<path d="%s" fill="none"%s/>' % (smooth(pts), stroke(BARK, 14))
        br += '<path d="%s" fill="none"%s/>' % (smooth([(x, y - 3) for x, y in pts[1:-1]]), stroke(BARK_HI, 3))
        b += wrap(br, c, ARCH_HALF + 20, W)
    # leaf clumps (lighter) in the canopy, a few over the branch
    for x in even_xs(18, W, rng, 0.3):
        y = rng.uniform(10, 70)
        b += wrap('<path d="%s" fill="%s"/>' % (blob_path(x, y, rng.uniform(30, 44), rng.uniform(14, 20), 9, rng, 0.14), LEAF_HI), x, 50, W)
    for c in OPEN_C:
        for t in (-0.8, -0.35, 0.3, 0.75):
            x = c + t * ARCH_HALF
            y = arch_y(x % W) - 34
            el = '<path d="%s" fill="%s"%s/>' % (blob_path(x, y, 26, 14, 8, rng, 0.12), LEAF, stroke(LEAF_O, 3))
            el += '<path d="%s" fill="%s"/>' % (blob_path(x - 6, y - 4, 13, 6, 7, rng, 0.1), LEAF_HI)
            b += wrap(el, x, 34, W)

    # leafy overhang hiding the trunk tops
    for cx in TRUNKS:
        el = ""
        for dx, dy, rx, ry in ((-120, 100, 40, 22), (-70, 112, 38, 20), (-20, 104, 42, 22), (32, 114, 40, 20), (84, 104, 40, 22), (126, 96, 34, 20)):
            el += '<path d="%s" fill="%s"%s/>' % (blob_path(cx + dx, dy, rx, ry, 9, rng, 0.14), LEAF_SH, stroke(LEAF_O, 4))
        for dx, dy, rx, ry in ((-120, 96, 34, 16), (-70, 106, 32, 14), (-20, 98, 36, 16), (32, 108, 34, 14), (84, 98, 34, 16), (126, 90, 28, 14)):
            el += '<path d="%s" fill="%s"/>' % (blob_path(cx + dx, dy - 2, rx, ry, 9, rng, 0.12), LEAF)
        el += rect(cx - 150, 60, 300, 36, LEAF)
        for dx in (-95, -10, 70):
            el += '<path d="%s" fill="%s"/>' % (blob_path(cx + dx, 74, 30, 12, 8, rng, 0.12), LEAF_HI)
        b += wrap(el, cx, 170, W)
    # --- the rail: a long mossy branch at y 34-46, full width
    b += rect(-5, 34, W + 10, 12, BARK) + rect(-5, 41, W + 10, 5, BARK_SH)
    b += '<path d="M-5 33 L%d 33 M-5 47 L%d 47" fill="none" stroke="%s" stroke-width="3"/>' % (W + 5, W + 5, BARK_O)
    moss = "M-5 35 "
    for x in range(0, W + 1, 20):
        moss += "Q%s %s %s 35 " % (f1(x - 10), f1(26 + 3 * math.sin(x * 2 * math.pi * 5 / W)), x)
    b += '<path d="%sL%d 37 L-5 37Z" fill="%s"%s/>' % (moss, W + 5, MOSS, stroke(MOSS_O, 2.5))
    for x in range(40, W, 160):
        b += '<ellipse cx="%s" cy="41" rx="6" ry="3" fill="%s"/>' % (x + (x * 37) % 50, BARK_O)
    write("room/wall.svg", svg(W, H, b, defs))


# ---------------------------------------------------------------- mossy forest floor
def gen_counter():
    W, H = 600, 70
    rng = random.Random(66)
    soil, soil_sh = "#7a6656", "#655447"
    b = rect(0, 0, W, H, soil)
    b += rect(0, 44, W, 30, soil_sh)
    # roots
    for x0, y, ln in ((40, 40, 140), (250, 52, 120), (430, 36, 150)):
        el = '<path d="M%s %s q%s %s %s %s" fill="none"%s/>' % (x0, y, ln / 2, 10, ln, -2, stroke("#5a4a3f", 9))
        el += '<path d="M%s %s q%s %s %s %s" fill="none"%s/>' % (x0, y, ln / 2, 10, ln, -2, stroke("#937e6a", 4))
        b += wrap(el, x0 + ln / 2, ln / 2 + 8, W)
    # pebbles
    for x in even_xs(12, W, rng, 0.35, 15):
        y = rng.uniform(30, 62)
        r = rng.uniform(4, 8)
        b += wrap('<ellipse cx="%s" cy="%s" rx="%s" ry="%s" fill="#a7a3ad"%s/><ellipse cx="%s" cy="%s" rx="%s" ry="%s" fill="#c9c6cf"/>' % (
            f1(x), f1(y), f1(r), f1(r * 0.7), stroke("#6f6b78", 2.5), f1(x - r * 0.3), f1(y - r * 0.25), f1(r * 0.35), f1(r * 0.2)), x, r + 3, W)
    # moss top with a 10 px lip (scalloped, darker shadow band under it)
    lip = "M-20 -4 L%d -4 L%d 14 " % (W + 20, W + 20)
    for x in range(W + 20, -21, -20):
        lip += "Q%s %s %s 14 " % (f1(x + 10), f1(22 if (x // 20) % 2 else 19), x)
    b += '<path d="%sZ" fill="#5f8f52"%s/>' % (lip, stroke("#43693c", 4))
    b += rect(-2, 0, W + 4, 10, "#7fb269") + rect(-2, 0, W + 4, 3, "#a2cf86")
    b += '<path d="M-2 10 L%d 10" stroke="#5f8f52" stroke-width="2"/>' % (W + 2)
    # clover + tiny flowers on the moss
    for x in even_xs(10, W, rng, 0.35, 30):
        y = rng.uniform(16, 26)
        el = "".join(circle(x + dx, y + dy, 3.6, "#6fa45c", stroke("#4c7a42", 1.5)) for dx, dy in ((-3, 0), (3, 0), (0, -4)))
        b += wrap(el, x, 8, W)
    for x in even_xs(8, W, rng, 0.4, 0):
        col = rng.choice(["#f7f2e6", "#c8b6e8", "#f3dc6c", "#b8cff0"])
        b += wrap(flower(x, rng.uniform(5, 9), 2.4, col, "#f0c94e" if col != "#f3dc6c" else "#fffbe6"), x, 6, W)
    write("room/counter.svg", svg(W, H, b))


# ---------------------------------------------------------------- pinwheel flower petals
def gen_fan():
    cx = cy = 60
    b = ""
    cols = ["#d9c8f0", "#f6eedc", "#c9b5ea", "#f6eedc", "#d2c0ee"]
    for i in range(5):
        a = i * 72
        # a soft rounded petal, swept like a pinwheel blade
        p = ('<path d="M60 60 C70 50 86 30 84 16 C82 6 66 4 58 12 C52 20 54 40 60 60Z" fill="%s"%s/>'
             % (cols[i], stroke(dark(cols[i], 0.42, "#3d3554"), 4)))
        p += '<path d="M60 56 C66 44 76 28 78 18" fill="none"%s opacity="0.9"/>' % stroke(dark(cols[i], 0.18, "#5e5480"), 3)
        p += '<path d="M64 14 C70 10 77 12 79 17" fill="none"%s/>' % stroke("#ffffff", 3)
        b += '<g transform="rotate(%d 60 60)">%s</g>' % (a, p)
    b += circle(cx, cy, 15, "#f5d55a", stroke("#b8962e", 4))
    b += circle(cx + 4, cy + 4, 8, "#e6bf3e") + circle(cx - 4, cy - 5, 4, "#fff4c0")
    write("room/fan.svg", svg(120, 120, b))


# ---------------------------------------------------------------- hanging flower vine ("curtain")
def gen_curtain():
    rng = random.Random(77)
    pts = [(60, 0), (64, 40), (55, 85), (65, 130), (56, 175), (62, 215), (58, 250)]
    b = '<path d="%s" fill="none"%s/>' % (smooth(pts), stroke("#3f6449", 8))
    b += '<path d="%s" fill="none"%s/>' % (smooth(pts), stroke("#67985f", 4))
    # leaves alternating along the vine
    for i, t in enumerate([0.08, 0.16, 0.25, 0.33, 0.42, 0.5, 0.58, 0.67, 0.76, 0.85]):
        seg = min(int(t * (len(pts) - 1)), len(pts) - 2)
        f = t * (len(pts) - 1) - seg
        x = pts[seg][0] + (pts[seg + 1][0] - pts[seg][0]) * f
        y = pts[seg][1] + (pts[seg + 1][1] - pts[seg][1]) * f
        side = 1 if i % 2 else -1
        a = 30 * side + (90 if side < 0 else 0) + rng.uniform(-10, 10)
        sz = 1.0 - t * 0.35
        b += ('<g transform="translate(%s %s) rotate(%s) scale(%s)"><path d="M0 0 C6 -10 20 -10 26 0 C20 10 6 10 0 0Z" fill="#7cb06e"%s/>'
              '<path d="M2 0 L20 0" fill="none"%s/><path d="M8 -4 C12 -6 16 -6 19 -4" fill="none"%s/></g>' % (
                  f1(x), f1(y), f1(a if side > 0 else 180 - a + 180), f1(sz), stroke("#4c7a48", 3), stroke("#5a8d52", 1.6), stroke("#a9d394", 1.6)))
    # little hanging bell flowers (lavender / white / pale blue)
    for (x, y), col in zip([(68, 62), (50, 110), (70, 158), (50, 200), (64, 262)], ["#c9b3ea", "#f6f0e4", "#a9c6ee", "#c9b3ea", "#f6f0e4"]):
        o = dark(col, 0.45, "#3a3456")
        b += '<path d="M%s %s L%s %s" fill="none"%s/>' % (x, y - 12, x, y - 4, stroke("#4c7a48", 2.5))
        b += ('<path d="M%s %s C%s %s %s %s %s %s Q%s %s %s %s Q%s %s %s %s Q%s %s %s %s C%s %s %s %s %s %sZ" fill="%s"%s/>' % (
            x - 9, y + 8, x - 9, y - 2, x - 6, y - 6, x, y - 6, x - 4, y + 12, x - 3, y + 8, x, y + 12, x + 3, y + 8, x + 4, y + 12, x + 9, y + 8,
            x + 9, y - 2, x + 6, y - 6, x, y - 6, col, stroke(o, 2.5)))
        b += '<path d="M%s %s Q%s %s %s %s" fill="none"%s/>' % (x - 4, y - 2, x - 5, y + 2, x - 5, y + 5, stroke("#ffffff", 2))
        b += '<path d="M%s %s L%s %s" fill="none"%s/>' % (x, y + 10, x, y + 15, stroke("#e9cf5a", 2))
    write("room/curtain.svg", svg(120, 300, b))


# ---------------------------------------------------------------- frost (opening corner, snowy)
def gen_frost():
    rng = random.Random(88)
    snow, snow_o, ice, ice_o = "#f4f7ff", "#a9b4d8", "#dceafc", "#93a9d2"
    # a soft snow clump hugging the corner: thick in the corner, tapering fast along the top and down the side
    top = [(-10, -12), (40, -6), (70, -14), (100, -4), (130, -12), (158, -2), (150, 6), (130, 12), (100, 22), (70, 34), (44, 52), (30, 80), (22, 120), (12, 150), (-10, 160)]
    b = '<path d="%s" fill="%s"%s/>' % (smooth(top, closed=True), snow, stroke(snow_o, 4))
    b += '<path d="%s" fill="%s"/>' % (smooth([(-10, 60), (14, 70), (20, 110), (12, 150), (-10, 160)]), "#dfe6f8")
    b += '<path d="M12 10 Q50 18 100 6" fill="none"%s opacity="0.9"/>' % stroke("#ffffff", 4)
    # a few short rounded icicles under the clump (still read when the renderer mirrors the corner)
    for x, y, ln in ((52, 46, 26), (78, 31, 20), (104, 20, 15), (132, 10, 10)):
        b += '<path d="M%s %s Q%s %s %s %s Q%s %s %s %sZ" fill="%s"%s/>' % (
            x - 6, y, x - 3, f1(y + ln * 0.6), x, y + ln, x + 3, f1(y + ln * 0.6), x + 6, y, ice, stroke(ice_o, 2.5))
        b += '<path d="M%s %s L%s %s" fill="none"%s/>' % (x - 2, y + 3, x - 2, f1(y + ln * 0.5), stroke("#ffffff", 1.6))
    # frost sparkles near the corner
    for x, y, r in ((60, 76, 6), (44, 112, 4), (110, 52, 4), (84, 96, 3)):
        b += star4(x, y, r, "#ffffff", 0.9)
    write("room/frost.svg", svg(300, 220, b))


# ---------------------------------------------------------------- particles
def seed_shape(x, y, s=1.0, rot=0.0):
    """A dandelion seed centred on its parachute hub at (x, y)."""
    el = '<g transform="translate(%s %s) rotate(%s) scale(%s)">' % (f1(x), f1(y), f1(rot), f1(s))
    rays = ""
    for i in range(9):
        a = math.radians(-160 + i * 17.5)
        ex, ey = math.cos(a) * 9, math.sin(a) * 9 - 1
        rays += "M0 0 L%s %s " % (f1(ex), f1(ey))
    dots = "".join('<circle cx="%s" cy="%s" r="2" fill="#ffffff" stroke="#b3afc6" stroke-width="0.6"/>' % (f1(math.cos(math.radians(-160 + i * 17.5)) * 9),
                                                                         f1(math.sin(math.radians(-160 + i * 17.5)) * 9 - 1)) for i in range(9))
    el += '<path d="%s" fill="none" stroke="#8f8ba6" stroke-width="2.6" stroke-linecap="round"/>' % rays
    el += '<path d="%s" fill="none" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round"/>' % rays
    el += '<path d="M0 0 L0 11" fill="none" stroke="#8f8ba6" stroke-width="2.4" stroke-linecap="round"/>'
    el += '<path d="M0 0 L0 11" fill="none" stroke="#f4f1e8" stroke-width="1" stroke-linecap="round"/>'
    el += '<ellipse cx="0" cy="13" rx="1.8" ry="3" fill="#a88f6e" stroke="#6f5d4a" stroke-width="1"/>'
    return el + dots + '</g>'


def gen_particles():
    # pollen glow dot (golden-green)
    write("particles/dust.svg", svg(16, 16,
        '<circle cx="8" cy="8" r="8" fill="url(#g)"/><circle cx="8" cy="8" r="2.2" fill="#fbffd8"/>',
        '<radialGradient id="g"><stop offset="0" stop-color="#f8ffc8" stop-opacity="0.95"/>'
        '<stop offset="0.4" stop-color="#e2f08e" stop-opacity="0.6"/><stop offset="1" stop-color="#cfe27a" stop-opacity="0"/></radialGradient>'))
    write("particles/raindrop.svg", svg(10, 30,
        '<path d="M7.5 2 L3 25" stroke="url(#g)" stroke-width="2.8" stroke-linecap="round"/>'
        '<ellipse cx="3" cy="25.5" rx="2.4" ry="2.9" fill="#eef6ff" stroke="#9fb8d6" stroke-width="0.9"/>',
        '<linearGradient id="g" x1="7.5" y1="2" x2="3" y2="25" gradientUnits="userSpaceOnUse">'
        '<stop offset="0" stop-color="#dbe9f8" stop-opacity="0"/><stop offset="1" stop-color="#eef6ff" stop-opacity="0.95"/></linearGradient>'))
    arms = ""
    for i in range(6):
        a = i * math.pi / 3 - math.pi / 2
        arms += '<path d="M12 12L%s %s"/>' % (f1(12 + math.cos(a) * 10), f1(12 + math.sin(a) * 10))
        px, py = 12 + math.cos(a) * 6.2, 12 + math.sin(a) * 6.2
        arms += '<path d="M%s %sL%s %sL%s %s" fill="none"/>' % (
            f1(px + math.cos(a + 0.85) * 3.4), f1(py + math.sin(a + 0.85) * 3.4), f1(px), f1(py),
            f1(px + math.cos(a - 0.85) * 3.4), f1(py + math.sin(a - 0.85) * 3.4))
    write("particles/snowflake.svg", svg(24, 24,
        '<circle cx="12" cy="12" r="12" fill="url(#g)"/>'
        '<g stroke="#b7c3e6" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" opacity="0.55">%s</g>'
        '<g stroke="#ffffff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">%s</g>'
        '<circle cx="12" cy="12" r="2.4" fill="#ffffff"/>' % (arms, arms),
        '<radialGradient id="g"><stop offset="0" stop-color="#ffffff" stop-opacity="0.5"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>'))
    # air puff: pale lilac-white lobes with a faint lavender rim
    write("particles/steam.svg", svg(64, 64,
        '<circle cx="32" cy="38" r="24" fill="url(#g)"/><circle cx="20" cy="30" r="15" fill="url(#g)"/>'
        '<circle cx="44" cy="28" r="15" fill="url(#g)"/><circle cx="32" cy="20" r="13" fill="url(#g)"/>'
        '<path d="M14 40 C10 28 22 18 32 20 C42 16 54 26 50 40" fill="none" stroke="#b9a9dc" stroke-opacity="0.55" stroke-width="2.2" stroke-linecap="round"/>'
        '<path d="M24 24 q4 -4 9 -3" fill="none" stroke="#ffffff" stroke-opacity="0.85" stroke-width="2.4" stroke-linecap="round"/>',
        '<radialGradient id="g"><stop offset="0" stop-color="#fbf8ff" stop-opacity="0.92"/>'
        '<stop offset="0.55" stop-color="#ece4fa" stop-opacity="0.55"/><stop offset="1" stop-color="#e2d8f6" stop-opacity="0"/></radialGradient>'))
    # wind streak: white swirl with a soft periwinkle under-stroke (reads on sky and on greens)
    path = "M4 9 C28 3 56 13 84 7 C98 4 108 5 112 8 C116 11 111 14 106 11"
    write("particles/wind.svg", svg(120, 16,
        '<path d="%s" fill="none" stroke="url(#b)" stroke-width="5.5" stroke-linecap="round"/>'
        '<path d="%s" fill="none" stroke="url(#g)" stroke-width="3" stroke-linecap="round"/>'
        '<path d="M22 13 C42 10 58 14 74 12" fill="none" stroke="url(#g)" stroke-width="1.8" stroke-linecap="round" opacity="0.8"/>' % (path, path),
        '<linearGradient id="g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffffff" stop-opacity="0"/>'
        '<stop offset="0.5" stop-color="#ffffff" stop-opacity="0.95"/><stop offset="1" stop-color="#ffffff" stop-opacity="0.8"/></linearGradient>'
        '<linearGradient id="b" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7f8fd0" stop-opacity="0"/>'
        '<stop offset="0.5" stop-color="#7f8fd0" stop-opacity="0.55"/><stop offset="1" stop-color="#7f8fd0" stop-opacity="0.45"/></linearGradient>'))
    star = "M16 2 Q18.6 13.4 30 16 Q18.6 18.6 16 30 Q13.4 18.6 2 16 Q13.4 13.4 16 2Z"
    write("particles/sparkle.svg", svg(32, 32,
        '<circle cx="16" cy="16" r="15" fill="url(#g)"/><path d="%s" fill="#fff0a0" stroke="#c9a640" stroke-width="2" stroke-linejoin="round"/>'
        '<path d="M16 8 Q17 15 22 16 Q17 17 16 22 Q15 17 10 16 Q15 15 16 8Z" fill="#fffdf0"/>'
        '<path d="M26 4 Q26.6 6.4 29 7 Q26.6 7.6 26 10 Q25.4 7.6 23 7 Q25.4 6.4 26 4Z" fill="#e6d6ff"/>' % star,
        '<radialGradient id="g"><stop offset="0" stop-color="#fff6c8" stop-opacity="0.65"/><stop offset="0.6" stop-color="#efe0ff" stop-opacity="0.25"/>'
        '<stop offset="1" stop-color="#efe0ff" stop-opacity="0"/></radialGradient>'))
    # gem shard crumb: a faceted pink-lilac sliver with a white glint
    write("particles/bit.svg", svg(16, 16,
        '<path d="M3 9 L7 2.5 L13.5 5 L12 12.5 L5.5 14Z" fill="#f29cc8" stroke="#a9578a" stroke-width="1.5" stroke-linejoin="round"/>'
        '<path d="M7 2.5 L8.5 8.5 L13.5 5 M8.5 8.5 L5.5 14 M8.5 8.5 L12 12.5" fill="none" stroke="#d27aab" stroke-width="1"/>'
        '<path d="M7 2.5 L8.5 8.5 L3 9Z" fill="#fbd3ea"/><circle cx="6.4" cy="6" r="1.1" fill="#ffffff"/>'))
    # blown leaf (green-gold)
    write("particles/outside_gem.svg", svg(20, 20,
        '<path d="M3 17 C2 9 7 3 17 2.5 C18 11 12 17 3 17Z" fill="#a9c75a" stroke="#5f8a36" stroke-width="1.6" stroke-linejoin="round"/>'
        '<path d="M10 9 C13 6 16 4 17 2.5 C17.6 9 14 14 9 15.6Z" fill="#8fb44a"/>'
        '<path d="M3 17 L14 6 M7 13 L6.5 9.5 M7 13 L10.5 13 M10 10 L9.8 6.8 M10 10 L13.2 10" fill="none" stroke="#e7e48c" stroke-width="1.1" stroke-linecap="round"/>'
        '<path d="M3 17 L1.2 18.8" stroke="#5f8a36" stroke-width="1.6" stroke-linecap="round"/>'))
    # dandelion seed: hub at (12,9), stalk down to the seed at y~22
    write("particles/seed.svg", svg(24, 24, seed_shape(12, 9, 1.0, 0)))


# ---------------------------------------------------------------- palette
PALETTE = {
    "sunny": {"tint": "#fff2c4", "tintAlpha": 0.06, "sky": "#a8dcf0", "music": "warm", "banner": "#e2b93b", "title": "Sunny Glade"},
    "rainy": {"tint": "#8ea6c0", "tintAlpha": 0.12, "sky": "#a3b4c5", "music": "soft", "banner": "#5b93c7", "title": "Rainy Hollow"},
    "windy": {"tint": "#dcf2f0", "tintAlpha": 0.08, "sky": "#8fd0ee", "music": "breezy", "banner": "#4fa88c", "title": "Windy Ridge"},
    "snowy": {"tint": "#2e3f80", "tintAlpha": 0.22, "sky": "#22306a", "music": "lullaby", "banner": "#7385dc", "title": "Snowy Moonwood"},
}


def gen_palette():
    write("levels/palette.json", json.dumps(PALETTE, indent=2) + "\n")


if __name__ == "__main__":
    gen_sunny()
    gen_rainy()
    gen_windy()
    gen_snowy()
    gen_wall()
    gen_counter()
    gen_fan()
    gen_curtain()
    gen_frost()
    gen_particles()
    gen_palette()
    print("openings:", OPENINGS, "vine pivots x:", CURTAIN_PIVOTS, "y 98")
    print("hollows:", HOLLOWS, "r", HOLLOW_R, "lamps:", LAMPS, "r 10")
