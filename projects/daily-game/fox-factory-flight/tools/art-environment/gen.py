#!/usr/bin/env python3
"""Environment art generator for Rusty's Acorn Works (a friendly toy factory).

Writes 100 % original SVGs into game/assets/default/ (see docs/DESIGN.md §3-4):
  levels/<zone>/outside.svg  960x540, opaque, tileable  (hall, paint, garden, dock)
  levels/palette.json        tint / tintAlpha / sky / music / banner / title per zone
  room/wall.svg    1200x540  factory wall, two transparent windows + two empty fan housings per tile
  room/counter.svg  600x70   conveyor-belt floor
  room/fan.svg      120x120  fan blades + hub (the renderer spins it in each housing)
  room/curtain.svg  120x300  pennant streamer, pivot top-centre (60,0)
  room/frost.svg    300x220  frosted window corner (dock)
  particles/*.svg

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


def dark(c, f=0.3, base="#1c2a30"):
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


def ridge(y0, waves, W, bottom, step=8):
    """Closed path of a periodic hill line: y = y0 + sum(a*sin(2πkx/W + ph)); integer k => tiles."""
    d = ""
    for i in range(0, W + step, step):
        x = min(i, W)
        y = y0 + sum(a * math.sin(2 * math.pi * k * x / W + ph) for a, k, ph in waves)
        d += ("M" if i == 0 else "L") + "%s %s " % (f1(x), f1(y))
    return d + "L%d %d L0 %d Z" % (W, bottom, bottom)


def ridge_y(x, y0, waves, W):
    return y0 + sum(a * math.sin(2 * math.pi * k * x / W + ph) for a, k, ph in waves)


def gear_path(cx, cy, R, n, depth, rot=0.0):
    """A gear outline: n trapezoid teeth of height depth on a circle of radius R."""
    pts = []
    st = 2 * math.pi / n
    for i in range(n):
        a = rot + i * st
        for frac, r in ((0.0, R), (0.12, R + depth), (0.42, R + depth), (0.54, R)):
            aa = a + frac * st
            pts.append((cx + math.cos(aa) * r, cy + math.sin(aa) * r))
    return "M" + " L".join("%s %s" % (f1(x), f1(y)) for x, y in pts) + "Z"


def grad_v(id_, stops):
    s = "".join('<stop offset="%s" stop-color="%s"/>' % (o, c) for o, c in stops)
    return '<linearGradient id="%s" x1="0" y1="0" x2="0" y2="1">%s</linearGradient>' % (id_, s)


def glow(id_, col, a0=0.6):
    return ('<radialGradient id="%s"><stop offset="0" stop-color="%s" stop-opacity="%s"/>'
            '<stop offset="0.4" stop-color="%s" stop-opacity="%.2f"/>'
            '<stop offset="1" stop-color="%s" stop-opacity="0"/></radialGradient>' % (id_, col, a0, col, a0 * 0.45, col))


W_OUT, H_OUT = 960, 540
G = ' stroke-linejoin="round" stroke-linecap="round"'


def cloud(x, y, rx, ry, top, under, rng, op=1.0):
    g = '<g opacity="%.2f">' % op
    g += '<path d="%s" fill="%s"/>' % (blob_path(x, y + ry * 0.22, rx, ry * 0.85, 11, rng), under)
    g += '<path d="%s" fill="%s"/>' % (blob_path(x - rx * 0.06, y - ry * 0.05, rx * 0.9, ry * 0.75, 11, rng), top)
    return g + '</g>'


def oak(x, base, s, cols, rng, sw=3):
    """A round-topped oak: short sturdy trunk with two branch stubs and a lobed canopy."""
    leaf, sh, hi, trunk = cols
    to = dark(trunk, 0.35)
    th = 70 * s
    el = '<g%s>' % G
    el += '<path d="M%s %s Q%s %s %s %s L%s %s Q%s %s %s %sZ" fill="%s" stroke="%s" stroke-width="%s"/>' % (
        f1(x - 11 * s), f1(base), f1(x - 6 * s), f1(base - th * 0.5), f1(x - 7 * s), f1(base - th),
        f1(x + 7 * s), f1(base - th), f1(x + 6 * s), f1(base - th * 0.5), f1(x + 11 * s), f1(base), trunk, to, sw)
    el += '<path d="M%s %s q%s %s %s %s" fill="none" stroke="%s" stroke-width="%s"/>' % (
        f1(x), f1(base - th * 0.55), f1(-14 * s), f1(-6 * s), f1(-22 * s), f1(-22 * s), trunk, f1(6 * s))
    cx, cy = x, base - th - 34 * s
    rx, ry = 70 * s, 54 * s
    el += '<path d="%s" fill="%s" stroke="%s" stroke-width="%s"/>' % (blob_path(cx, cy, rx, ry, 12, rng, 0.12), leaf, sh, sw)
    el += '<path d="%s" fill="%s"/>' % (blob_path(cx + rx * 0.16, cy + ry * 0.3, rx * 0.72, ry * 0.5, 10, rng, 0.1), sh)
    el += '<path d="%s" fill="%s" opacity="0.85"/>' % (blob_path(cx - rx * 0.32, cy - ry * 0.36, rx * 0.34, ry * 0.24, 8, rng, 0.1), hi)
    return el + '</g>', rx + 6


# ---------------------------------------------------------------- hall: morning oak forest + sunrise
def gen_hall():
    rng = random.Random(101)
    W, H = W_OUT, H_OUT
    defs = grad_v("sky", [(0, "#79c6ec"), (0.42, "#b6e1f2"), (0.62, "#e8f2df"), (0.78, "#fff0c4"), (1, "#ffe7ad")])
    defs += glow("sun", "#fff2b8", 0.75)
    defs += glow("ray", "#fffbe6", 0.35)
    b = ['<rect width="%d" height="%d" fill="url(#sky)"/>' % (W, H)]
    sx, sy = 590, 292
    b.append(circle(sx, sy, 230, "url(#sun)"))
    # soft wide rays (wedges, very light)
    for i in range(9):
        a = -math.pi + (i + 0.5) * math.pi / 9
        a0, a1 = a - 0.05, a + 0.05
        b.append('<path d="M%d %d L%s %s L%s %sZ" fill="#fffbe6" opacity="0.12"/>' % (
            sx, sy, f1(sx + math.cos(a0) * 300), f1(sy + math.sin(a0) * 300), f1(sx + math.cos(a1) * 300), f1(sy + math.sin(a1) * 300)))
    b.append(circle(sx, sy, 50, "#ffe58c", ' stroke="#f2cf6a" stroke-width="4"'))
    b.append(circle(sx - 6, sy - 6, 40, "#fff3c2"))
    for x, y, rx in [(120, 150, 80), (360, 110, 64), (800, 140, 92), (960 - 20, 210, 50), (250, 225, 46)]:
        b.append(wrap(cloud(x, y, rx, rx * 0.4, "#fffdf6", "#f3dcd2", rng), x, rx * 1.3, W))
    far = [(10, 2, 0.4), (6, 5, 1.3), (3, 9, 2.0)]
    b.append('<path d="%s" fill="#b9dcc0"/>' % ridge(300, far, W, H))
    # far oak tops along the far hill (tiny lobed bumps)
    for i in range(24):
        x = i * 40 + rng.uniform(0, 20)
        y = ridge_y(x, 300, far, W) + 6
        r = rng.uniform(12, 18)
        b.append(wrap('<path d="%s" fill="#a3cfaa"/>' % blob_path(x, y - r * 0.6, r, r * 0.8, 8, rng, 0.1), x, r * 1.4, W))
    mid = [(9, 1, 2.2), (7, 3, 0.2), (4, 7, 1.0)]
    b.append('<path d="%s" fill="#8fc890"/>' % ridge(338, mid, W, H))
    b.append(rect(0, 322, W, 30, "#ffffff", ' opacity="0.22"'))  # morning mist
    cols = ("#5fae5c", "#468e4b", "#8acb74", "#8a6a4a")
    for x, s in [(70, 0.82), (250, 1.0), (430, 0.74), (610, 0.95), (800, 0.86)]:
        base = 410 + rng.uniform(-6, 6)
        el, half = oak(x, base, s, cols, rng)
        b.append(wrap(el, x, half, W))
    near = [(6, 2, 0.6), (4, 5, 2.1)]
    b.append('<path d="%s" fill="#9fd477"/>' % ridge(404, near, W, H))
    b.append('<path d="%s" fill="#86c062" opacity="0.6"/>' % ridge(430, [(4, 3, 1.0)], W, H))
    # winding dirt path (periodic)
    d = "M0 470 C160 450 320 500 480 470 C640 440 800 490 960 470 L960 484 C800 504 640 454 480 484 C320 514 160 464 0 484Z"
    b.append('<path d="%s" fill="#e8d3a2" stroke="#c9b07e" stroke-width="2.5"/>' % d)
    for i in range(30):
        x, y = rng.uniform(0, W), rng.uniform(420, 530)
        b.append(wrap('<path d="M%s %s l3 -9 l3 8 l3 -11 l3 12" fill="none" stroke="#6faa4c" stroke-width="2.4"%s/>' % (f1(x - 6), f1(y), G), x, 8, W))
    for i in range(16):
        x, y = rng.uniform(0, W), rng.uniform(424, 520)
        c = ["#ffffff", "#ffe066", "#f7b6cf"][i % 3]
        el = "".join(circle(x + math.cos(a * 1.2566) * 3.6, y + math.sin(a * 1.2566) * 3.6, 3, c) for a in range(5))
        el += circle(x, y, 2.2, "#e9b63a" if c != "#ffe066" else "#d9963a")
        b.append(wrap(el, x, 8, W))
    write("levels/hall/outside.svg", svg(W, H, "".join(b), defs))


# ---------------------------------------------------------------- paint: noon drizzle, rainbow, paint silos
def silo(x, base, w, h, col, cap, drip, ladder=True):
    o = dark(col, 0.38)
    el = '<g%s>' % G
    el += rect(x - w / 2, base - h, w, h, col, ' stroke="%s" stroke-width="3"' % o)
    el += rect(x + w * 0.16, base - h + 2, w * 0.3, h - 3, dark(col, 0.12))       # one-step shade
    el += rect(x - w * 0.36, base - h + 6, 5, h * 0.6, light(col, 0.35), ' rx="2.5" opacity="0.8"')
    for k in (0.33, 0.66):  # hoops
        el += '<path d="M%s %sH%s" stroke="%s" stroke-width="2.5"/>' % (f1(x - w / 2), f1(base - h * k), f1(x + w / 2), o)
    # dome cap
    el += '<path d="M%s %s Q%s %s %s %s Z" fill="%s" stroke="%s" stroke-width="3"/>' % (
        f1(x - w / 2 - 4), f1(base - h), f1(x), f1(base - h - w * 0.75), f1(x + w / 2 + 4), f1(base - h), cap, dark(cap, 0.38))
    # paint drips from the cap rim
    dd = "M%s %s" % (f1(x - w / 2 - 2), f1(base - h - 2))
    for i, (dx, ln) in enumerate([(0.12, 16), (0.34, 9), (0.55, 22), (0.8, 12)]):
        xx = x - w / 2 + w * dx
        dd += " L%s %s Q%s %s %s %s Q%s %s %s %s" % (f1(xx - 4), f1(base - h + 2), f1(xx - 4), f1(base - h + ln + 4),
                                                     f1(xx), f1(base - h + ln + 4), f1(xx + 4), f1(base - h + ln + 4), f1(xx + 4), f1(base - h + 2))
    dd += " L%s %s Z" % (f1(x + w / 2 + 2), f1(base - h - 2))
    el += '<path d="%s" fill="%s" stroke="%s" stroke-width="2"/>' % (dd, drip, dark(drip, 0.3))
    if ladder:
        lx = x - w / 2 + 8
        el += '<path d="M%s %sV%sM%s %sV%s" stroke="%s" stroke-width="2"/>' % (f1(lx), f1(base - h + 26), f1(base), f1(lx + 9), f1(base - h + 26), f1(base), o)
        for yy in range(int(base - h + 32), int(base), 10):
            el += '<path d="M%s %dH%s" stroke="%s" stroke-width="1.8"/>' % (f1(lx), yy, f1(lx + 9), o)
    return el + '</g>'


def gen_paint():
    rng = random.Random(202)
    W, H = W_OUT, H_OUT
    defs = grad_v("sky", [(0, "#8ea4ba"), (0.35, "#a9bccc"), (0.7, "#cbd8de"), (1, "#dfe7e4")])
    b = ['<rect width="%d" height="%d" fill="url(#sky)"/>' % (W, H)]
    # pastel rainbow (soft, translucent)
    bands = ["#f2a1a8", "#f4c7a0", "#f3e494", "#ade0a2", "#9ccbee", "#bba8e2"]
    for i, c in enumerate(bands):
        r = 330 - i * 13
        b.append('<path d="M%d 440 A%d %d 0 0 1 %d 440" fill="none" stroke="%s" stroke-width="13.5" opacity="0.62"/>' % (480 - r, r, r, 480 + r, c))
    # a soft cloud blanket across the top (periodic bumps) + loose clouds
    d = "M0 0 L0 74 "
    for i in range(12):
        x0 = i * 80
        d += "Q%d %d %d 74 " % (x0 + 40, 108 if i % 2 else 96, x0 + 80)
    d += "L960 0Z"
    b.append('<path d="%s" fill="#8796a8"/>' % d)
    b.append('<path d="%s" fill="#97a5b5" transform="translate(0 -12)"/>' % d)
    for x, y, rx in [(160, 150, 74), (560, 120, 60), (850, 168, 84)]:
        b.append(wrap(cloud(x, y, rx, rx * 0.42, "#e9eef2", "#b9c4cf", rng, 0.95), x, rx * 1.3, W))
    far = [(8, 2, 1.0), (5, 5, 0.4)]
    b.append('<path d="%s" fill="#a9c9a6"/>' % ridge(332, far, W, H))
    silos = [(90, 76, 150, "#5fb8ae", "#e9e3cf", "#f2a7bf"), (180, 60, 112, "#b39ad6", "#f3dc7a", "#7fb6e0"),
             (350, 84, 170, "#f2d36b", "#7fb6e0", "#b39ad6"), (445, 58, 120, "#7fb6e0", "#f2a7bf", "#9fd69a"),
             (640, 80, 160, "#f2a7bf", "#9fd69a", "#5fb8ae"), (735, 62, 116, "#9fd69a", "#b39ad6", "#f2d36b"),
             (885, 70, 138, "#e9e3cf", "#5fb8ae", "#f2a7bf")]
    # little catwalk bridges between silo pairs
    for (x0, w0, h0, *_), (x1, w1, h1, *__) in [(silos[0], silos[1]), (silos[2], silos[3]), (silos[4], silos[5])]:
        yb = 372 - min(h0, h1) + 24
        b.append('<rect x="%s" y="%s" width="%s" height="7" fill="#8f9fa8" stroke="#61727b" stroke-width="2.5"/>' % (f1(x0), f1(yb), f1(x1 - x0)))
        for xx in range(int(x0 + 10), int(x1), 10):
            b.append('<path d="M%d %sv-10" stroke="#61727b" stroke-width="1.8"/>' % (xx, f1(yb)))
        b.append('<path d="M%s %sH%s" stroke="#61727b" stroke-width="2"/>' % (f1(x0), f1(yb - 10), f1(x1)))
    for x, w, h, col, cap, drip in silos:
        b.append(wrap(silo(x, 372, w, h, col, cap, drip), x, w / 2 + 6, W))
    near = [(5, 2, 2.0), (3, 6, 0.8)]
    b.append('<path d="%s" fill="#93c47e"/>' % ridge(374, near, W, H))
    b.append('<path d="%s" fill="#80b56d"/>' % ridge(420, [(5, 3, 0.3), (3, 7, 1.7)], W, H))
    # puddles with sky reflections
    for x, y, rx in [(130, 444, 46), (420, 470, 60), (700, 440, 40), (905, 476, 52)]:
        el = '<ellipse cx="%d" cy="%d" rx="%d" ry="%s" fill="#b8c9d6" stroke="#8399ab" stroke-width="2.5"/>' % (x, y, rx, f1(rx * 0.2))
        el += '<ellipse cx="%s" cy="%d" rx="%s" ry="%s" fill="none" stroke="#e8f0f5" stroke-width="2" opacity="0.8"/>' % (f1(x - rx * 0.2), y - 1, f1(rx * 0.36), f1(rx * 0.06))
        b.append(wrap(el, x, rx + 3, W))
    for i in range(28):
        x, y = rng.uniform(0, W), rng.uniform(392, 530)
        b.append(wrap('<path d="M%s %s l3 -9 l3 8 l3 -11 l3 12" fill="none" stroke="#5f9a52" stroke-width="2.4"%s/>' % (f1(x - 6), f1(y), G), x, 8, W))
    for i in range(14):  # paint-dot flowers
        x, y = rng.uniform(0, W), rng.uniform(396, 520)
        c = ["#f2a7bf", "#f3dc7a", "#b39ad6", "#ffffff"][i % 4]
        b.append(wrap(circle(x, y, 4.5, c, ' stroke="%s" stroke-width="1.6"' % dark(c, 0.3)) + circle(x - 1.3, y - 1.3, 1.4, "#ffffff"), x, 7, W))
    write("levels/paint/outside.svg", svg(W, H, "".join(b), defs))


# ---------------------------------------------------------------- garden: sunset, gear trees, windmills
def gear_tree(x, base, s, col, trunk, rng, teeth=10, rot=0.2):
    o = dark(col, 0.38)
    el = '<g%s>' % G
    th = 64 * s
    el += rect(x - 6 * s, base - th, 12 * s, th, trunk, ' stroke="%s" stroke-width="3"' % dark(trunk, 0.38))
    R = 40 * s
    cy = base - th - R + 6 * s
    el += '<path d="%s" fill="%s" stroke="%s" stroke-width="3"/>' % (gear_path(x, cy, R, teeth, 9 * s, rot), col, o)
    el += circle(x + R * 0.15, cy + R * 0.18, R * 0.72, dark(col, 0.14))
    el += circle(x, cy, R * 0.62, light(col, 0.12), ' stroke="%s" stroke-width="2.5"' % o)
    el += circle(x, cy, R * 0.2, dark(col, 0.25), ' stroke="%s" stroke-width="2.5"' % o)
    el += '<path d="M%s %s a%s %s 0 0 1 %s %s" fill="none" stroke="%s" stroke-width="3" opacity="0.8"/>' % (
        f1(x - R * 0.45), f1(cy - R * 0.1), f1(R * 0.45), f1(R * 0.45), f1(R * 0.3), f1(-R * 0.35), light(col, 0.45))
    # a small companion gear meshing on one side
    r2 = R * 0.45
    side = 1 if rng.random() < 0.5 else -1
    gx, gy = x + side * (R + r2 + 4 * s), cy + R * 0.55
    el += '<path d="%s" fill="%s" stroke="%s" stroke-width="2.5"/>' % (gear_path(gx, gy, r2, 7, 6 * s, rot + 0.3), light(col, 0.18), o)
    el += circle(gx, gy, r2 * 0.35, dark(col, 0.2))
    return el + '</g>', R + 2 * r2 + 16 * s


def windmill(x, base, s, body, roof, sail, ang):
    o = dark(body, 0.4)
    el = '<g%s>' % G
    h, wb, wt = 120 * s, 46 * s, 26 * s
    el += '<path d="M%s %s L%s %s L%s %s L%s %sZ" fill="%s" stroke="%s" stroke-width="3"/>' % (
        f1(x - wb / 2), f1(base), f1(x - wt / 2), f1(base - h), f1(x + wt / 2), f1(base - h), f1(x + wb / 2), f1(base), body, o)
    el += '<path d="M%s %s L%s %s L%s %s L%s %sZ" fill="%s"/>' % (
        f1(x + wb * 0.1), f1(base - 2), f1(x + wt * 0.12), f1(base - h + 2), f1(x + wt / 2 - 2), f1(base - h + 2), f1(x + wb / 2 - 2), f1(base - 2), dark(body, 0.12))
    el += '<path d="M%s %s Q%s %s %s %s Z" fill="%s" stroke="%s" stroke-width="3"/>' % (
        f1(x - wt / 2 - 5), f1(base - h), f1(x), f1(base - h - 34 * s), f1(x + wt / 2 + 5), f1(base - h), roof, dark(roof, 0.38))
    el += '<path d="M%s %s v-%s a%s %s 0 0 1 %s 0 v%sZ" fill="%s" stroke="%s" stroke-width="2.5"/>' % (
        f1(x - 7 * s), f1(base), f1(18 * s), f1(7 * s), f1(7 * s), f1(14 * s), f1(18 * s), dark(body, 0.35), o)
    el += circle(x, base - h * 0.55, 6 * s, "#fbe7a0", ' stroke="%s" stroke-width="2.5"' % o)   # round window
    hx_, hy = x, base - h - 4 * s
    for i in range(4):
        a = ang + i * math.pi / 2
        L = 78 * s
        ca, sa = math.cos(a), math.sin(a)
        px, py = -sa, ca
        p1 = (hx_ + ca * 12 * s, hy + sa * 12 * s)
        p2 = (hx_ + ca * L, hy + sa * L)
        wdt = 15 * s
        poly = [p1, p2, (p2[0] + px * wdt, p2[1] + py * wdt), (p1[0] + px * wdt * 0.7, p1[1] + py * wdt * 0.7)]
        el += '<path d="M%s %s L%s %s" stroke="%s" stroke-width="%s"/>' % (f1(hx_), f1(hy), f1(p2[0]), f1(p2[1]), dark(sail, 0.5), f1(4 * s))
        el += '<path d="M%s Z" fill="%s" stroke="%s" stroke-width="2.5"/>' % (" L".join("%s %s" % (f1(a_), f1(b_)) for a_, b_ in poly), sail, dark(sail, 0.4))
        for t in (0.4, 0.65, 0.9):  # lattice
            qx, qy = hx_ + ca * L * t, hy + sa * L * t
            el += '<path d="M%s %s l%s %s" stroke="%s" stroke-width="1.6"/>' % (f1(qx), f1(qy), f1(px * wdt), f1(py * wdt), dark(sail, 0.3))
    el += circle(hx_, hy, 7 * s, "#d9b65a", ' stroke="#9a7a32" stroke-width="2.5"')
    return el + '</g>', 82 * s


def gen_garden():
    rng = random.Random(303)
    W, H = W_OUT, H_OUT
    defs = grad_v("sky", [(0, "#7468b3"), (0.3, "#b77fb8"), (0.55, "#e9a3b4"), (0.78, "#f7cfa4"), (1, "#fbe2b0")])
    defs += glow("sun", "#ffe6a6", 0.7)
    b = ['<rect width="%d" height="%d" fill="url(#sky)"/>' % (W, H)]
    for i in range(14):  # first evening stars high up
        x, y = rng.uniform(0, W), rng.uniform(12, 90)
        b.append(wrap(circle(x, y, rng.choice([1.2, 1.6]), "#fff4dc", ' opacity="0.7"'), x, 2, W))
    sx, sy = 330, 318
    b.append(circle(sx, sy, 210, "url(#sun)"))
    b.append(circle(sx, sy, 58, "#ffe39a", ' stroke="#f4c97a" stroke-width="4"'))
    b.append(circle(sx - 8, sy - 8, 46, "#fff1c4"))
    for x, y, rx in [(120, 196, 110), (520, 160, 90), (790, 210, 120)]:  # long thin sunset clouds
        b.append(wrap(cloud(x, y, rx, rx * 0.2, "#f9c4c4", "#c995b9", rng, 0.9), x, rx * 1.2, W))
    far = [(9, 2, 0.5), (5, 4, 2.0), (3, 9, 0.9)]
    b.append('<path d="%s" fill="#a98bb6"/>' % ridge(318, far, W, H))
    # windmills on the far hill
    for x, s, ang in [(140, 0.78, 0.3), (600, 0.92, 0.9), (820, 0.66, 0.1)]:
        base = ridge_y(x, 318, far, W) + 22
        el, half = windmill(x, base, s, "#f1e1cc", "#8e7fbf", "#fbf4e6", ang)
        b.append(wrap(el, x, half, W))
    mid = [(7, 3, 1.4), (4, 5, 0.2)]
    b.append('<path d="%s" fill="#97a576"/>' % ridge(352, mid, W, H))
    trees = [(60, 0.8, "#5aa38b"), (250, 1.0, "#c9b153"), (430, 0.75, "#62a7b9"), (700, 0.95, "#5aa38b"), (900, 0.7, "#b98fc9")]
    for x, s, col in trees:
        base = 410 + rng.uniform(-4, 4)
        el, half = gear_tree(x, base, s, col, "#8a6a52", rng, teeth=9 + int(s * 4), rot=rng.uniform(0, 1))
        b.append(wrap(el, x, half, W))
    near = [(5, 2, 0.7), (3, 6, 2.2)]
    b.append('<path d="%s" fill="#86a668"/>' % ridge(408, near, W, H))
    # flower beds (periodic stripes of round blooms) and little round topiaries
    for row, (y, cols) in enumerate([(440, ["#f6d6e6", "#f3e08a"]), (474, ["#c9b6ee", "#ffffff"]), (506, ["#f6d6e6", "#f3e08a"])]):
        b.append('<rect x="0" y="%d" width="960" height="14" rx="7" fill="#6f8f57"/>' % (y - 4))
        for i in range(32):
            x = i * 30 + (15 if row % 2 else 0) + 8
            c = cols[i % 2]
            b.append(wrap(circle(x, y, 5.5, c, ' stroke="%s" stroke-width="1.8"' % dark(c, 0.35)) + circle(x, y, 1.8, "#e9b63a"), x, 8, W))
    write("levels/garden/outside.svg", svg(W, H, "".join(b), defs))


# ---------------------------------------------------------------- dock: night, moon, snow, sleepy train yard
def snow_pine(x, base, s, rng):
    el = '<g%s>' % G
    el += rect(x - 4 * s, base - 16 * s, 8 * s, 18 * s, "#4a3a48")
    for j in range(3):
        yb = base - 12 * s - j * 26 * s
        wj = 34 * s * (1 - j * 0.24)
        el += '<path d="M%s %sL%s %sL%s %sZ" fill="#2f5d66" stroke="#244852" stroke-width="2.5"/>' % (
            f1(x - wj), f1(yb), f1(x), f1(yb - 40 * s), f1(x + wj), f1(yb), )
        el += '<path d="M%s %s Q%s %s %s %s Q%s %s %s %s" fill="none" stroke="#eef4fd" stroke-width="%s"/>' % (
            f1(x - wj + 3), f1(yb - 1), f1(x - wj / 2), f1(yb + 3), f1(x), f1(yb - 2), f1(x + wj / 2), f1(yb + 3), f1(x + wj - 3), f1(yb - 1), f1(4 * s))
    el += '<path d="M%s %sL%s %sL%s %sZ" fill="#eef4fd"/>' % (f1(x - 6 * s), f1(base - 92 * s), f1(x), f1(base - 104 * s), f1(x + 6 * s), f1(base - 92 * s))
    return el + '</g>'


def boxcar(x, base, w, col):
    o = dark(col, 0.4)
    h = 46
    el = '<g%s>' % G
    el += rect(x - w / 2, base - h - 10, w, h, col, ' rx="5" stroke="%s" stroke-width="3"' % o)
    el += rect(x + w * 0.2, base - h - 8, w * 0.28, h - 4, dark(col, 0.12))
    el += rect(x - w * 0.18, base - h - 2, w * 0.36, h - 16, dark(col, 0.18), ' rx="2" stroke="%s" stroke-width="2"' % o)
    el += '<path d="M%s %s l%s %s M%s %s l%s %s" stroke="%s" stroke-width="2"/>' % (
        f1(x - w * 0.18), f1(base - h - 2), f1(w * 0.36), f1(h - 16), f1(x + w * 0.18), f1(base - h - 2), f1(-w * 0.36), f1(h - 16), o)
    el += rect(x - w / 2 - 3, base - h - 16, w + 6, 9, "#f4f8ff", ' rx="4.5"')  # snow on the roof
    for wx in (x - w * 0.3, x + w * 0.3):
        el += circle(wx, base - 7, 8, "#3c4558", ' stroke="#262d3c" stroke-width="2.5"') + circle(wx, base - 7, 2.5, "#9aa6bf")
    return el + '</g>'


def loco(x, base):
    body, cab = "#4f86c0", "#3f6fa6"
    o = dark(body, 0.4)
    el = '<g%s>' % G
    # boiler (round nose at the right, facing right)
    el += '<path d="M%s %s H%s A26 26 0 0 1 %s %s H%sZ" fill="%s" stroke="%s" stroke-width="3"/>' % (
        f1(x - 30), f1(base - 66), f1(x + 46), f1(x + 46), f1(base - 14), f1(x - 30), body, o)
    el += rect(x - 30, base - 40, 80, 24, dark(body, 0.12))
    el += '<path d="M%s %sH%s" stroke="%s" stroke-width="4"/>' % (f1(x - 28), f1(base - 52), f1(x + 54), "#d9b65a")
    # cab
    el += rect(x - 78, base - 92, 52, 80, cab, ' rx="6" stroke="%s" stroke-width="3"' % dark(cab, 0.4))
    el += rect(x - 68, base - 82, 30, 24, "#ffd77a", ' rx="4" stroke="%s" stroke-width="2.5"' % dark(cab, 0.4))  # warm cab light
    el += rect(x - 84, base - 100, 64, 12, "#f4f8ff", ' rx="6"')
    # chimney with a snow cap and a tiny sleepy puff
    el += rect(x + 14, base - 90, 16, 26, "#3a4458", ' stroke="#262d3c" stroke-width="2.5"')
    el += rect(x + 10, base - 96, 24, 9, "#f4f8ff", ' rx="4.5"')
    el += circle(x + 32, base - 112, 7, "#dde6f4", ' opacity="0.7"') + circle(x + 44, base - 124, 9, "#dde6f4", ' opacity="0.55"')
    # face on the front: closed sleepy eyes, small smile, rosy cheek
    fx, fy = x + 58, base - 42
    el += circle(fx, fy, 19, "#dfe7f2", ' stroke="%s" stroke-width="2.5"' % o)
    el += '<path d="M%s %s q4 3 8 0 M%s %s q4 3 8 0" fill="none" stroke="#3a4458" stroke-width="2.4"/>' % (f1(fx - 11), f1(fy - 5), f1(fx + 2), f1(fy - 5))
    el += '<path d="M%s %s q4 4 8 0" fill="none" stroke="#3a4458" stroke-width="2.2"/>' % (f1(fx - 4), f1(fy + 6))
    el += circle(fx + 11, fy + 3, 3.4, "#f2a9b8", ' opacity="0.85"')
    # cow-catcher + wheels
    el += '<path d="M%s %s L%s %s L%s %sZ" fill="#8b97ad" stroke="#5a6478" stroke-width="2.5"/>' % (f1(x + 60), f1(base - 16), f1(x + 82), f1(base - 2), f1(x + 60), f1(base - 2))
    for wx, r in [(x - 60, 11), (x - 10, 13), (x + 26, 13)]:
        el += circle(wx, base - r + 2, r, "#3c4558", ' stroke="#262d3c" stroke-width="2.5"') + circle(wx, base - r + 2, 3, "#d9b65a")
    el += '<path d="M%s %sH%s" stroke="#9aa6bf" stroke-width="3"/>' % (f1(x - 10), f1(base - 11), f1(x + 26))
    return el + '</g>'


def gen_dock():
    rng = random.Random(404)
    W, H = W_OUT, H_OUT
    defs = grad_v("sky", [(0, "#101a44"), (0.45, "#203070"), (0.75, "#34478a"), (1, "#45599a")])
    defs += glow("moong", "#fff2c8", 0.42) + glow("lamp", "#ffd77a", 0.7)
    b = ['<rect width="%d" height="%d" fill="url(#sky)"/>' % (W, H)]
    for i in range(80):
        x, y = rng.uniform(0, W), rng.uniform(8, 290)
        r = rng.choice([1, 1, 1.3, 1.8])
        b.append(wrap(circle(x, y, r, "#fff6dc", ' opacity="%.2f"' % rng.uniform(0.45, 0.95)), x, r, W))
    for i in range(7):
        x, y = rng.uniform(30, W - 30), rng.uniform(30, 250)
        b.append('<path d="M%s %sq1 4 5 5q-4 1 -5 5q-1 -4 -5 -5q4 -1 5 -5z" fill="#fff6dc" opacity="0.85"/>' % (f1(x), f1(y - 5)))
    mx, my = 700, 150
    b.append(circle(mx, my, 130, "url(#moong)"))
    b.append(circle(mx, my, 40, "#fff1c2", ' stroke="#e6d39a" stroke-width="3"'))
    for dx, dy, r in [(12, -10, 7), (-13, 9, 5.5), (6, 17, 4), (-6, -18, 3.5)]:
        b.append(circle(mx + dx, my + dy, r, "#f0dfa6"))
    b.append(circle(mx - 15, my - 13, 10, "#fffbe8", ' opacity="0.6"'))
    for x, y, rx in [(160, 200, 70), (430, 150, 54), (880, 230, 66)]:
        b.append(wrap(cloud(x, y, rx, rx * 0.32, "#3d5091", "#2f3f78", rng, 0.8), x, rx * 1.3, W))
    far = [(12, 2, 0.8), (7, 3, 2.4), (3, 8, 0.4)]
    b.append('<path d="%s" fill="#b6c5e3"/>' % ridge(286, far, W, H))
    for i in range(10):
        x = i * 96 + rng.uniform(0, 40)
        b.append(wrap(snow_pine(x, ridge_y(x, 286, far, W) + 14, rng.uniform(0.45, 0.6), rng), x, 24, W))
    mid = [(8, 2, 2.6), (5, 5, 1.1)]
    b.append('<path d="%s" fill="#d5e0f2"/>' % ridge(312, mid, W, H))
    b.append('<path d="%s" fill="#c3d0ea" opacity="0.8"/>' % ridge(324, [(4, 4, 0.2)], W, H))
    # the train yard is lifted 40 px so it shows above the window sill (openings end at y 390)
    b.append(rect(0, 470, W, 70, "#e6eef9"))
    b.append('<g transform="translate(0 -40)">')
    # station shed with warm windows
    sx = 160
    el = '<g%s>' % G
    el += rect(sx - 70, 318, 140, 60, "#7a6a8e", ' stroke="#54496a" stroke-width="3"')
    el += '<path d="M%d 320 L%d 292 L%d 292 L%d 320Z" fill="#f4f8ff" stroke="#b8c6e0" stroke-width="3"/>' % (sx - 82, sx - 60, sx + 60, sx + 82)
    for wx in (sx - 48, sx - 14, sx + 20):
        el += circle(wx + 11, 344, 20, "url(#lamp)") + rect(wx, 334, 22, 20, "#ffd77a", ' rx="3" stroke="#54496a" stroke-width="2.5"')
    el += rect(sx + 48, 332, 14, 46, "#54496a", ' rx="2"')
    el += '</g>'
    b.append(el)
    # ground snow
    b.append('<path d="%s" fill="#e6eef9"/>' % ridge(376, [(3, 3, 0.4), (2, 7, 1.2)], W, H))
    # two tracks (ties on a 24 px period, rails full width)
    for ty in (410, 470):
        ties = "".join('<rect x="%d" y="%d" width="12" height="9" rx="2" fill="#8b7a8e"/>' % (i * 24 + 6, ty - 2) for i in range(40))
        b.append(ties)
        b.append(rect(0, ty - 1, W, 4, "#9aa6bf") + rect(0, ty + 5, W, 4, "#9aa6bf"))
        b.append(rect(0, ty + 9, W, 5, "#c7d3ea", ' opacity="0.8"'))
    # sleepy train on the back track + a parked car on the front track
    b.append(loco(470, 412))
    b.append(boxcar(340, 412, 92, "#8a6fa8"))
    b.append(boxcar(232, 412, 92, "#5c9f97"))
    b.append(boxcar(820, 472, 104, "#c9a855"))
    # lamp posts with a warm halo (periodic)
    for lx in (60, 600, 940):
        el = circle(lx, 330, 34, "url(#lamp)")
        el += rect(lx - 3, 334, 6, 64, "#3a4458")
        el += circle(lx, 330, 8, "#ffe39a", ' stroke="#3a4458" stroke-width="3"')
        el += rect(lx - 9, 318, 18, 6, "#f4f8ff", ' rx="3"')
        b.append(wrap(el, lx, 36, W))
    for i in range(24):  # soft snow mounds
        x, y = rng.uniform(0, W), rng.uniform(430, 530)
        if 404 < y < 418 or 464 < y < 480:
            continue
        b.append(wrap('<path d="M%s %s q14 -8 28 0" fill="none" stroke="#c3d0ea" stroke-width="3" stroke-linecap="round"/>' % (f1(x - 14), f1(y)), x, 16, W))
    b.append('</g>')
    write("levels/dock/outside.svg", svg(W, H, "".join(b), defs))


# ---------------------------------------------------------------- wall
WALL_W, WALL_H = 1200, 540
# Window openings (transparent) and fan housings in the 1200-wide tile.
# The old kitchen windows (110-490 / 710-1090) would cover the required fan centres
# (150 / 750), so the windows sit centred between the fans: 300-600 and 900-1200.
WIN_OPEN = [(300, 600), (900, 1200)]
WIN_Y = (120, 390)
FRAME = 16
CURTAIN_PIVOTS = [p for x0, x1 in WIN_OPEN for p in (x0 - 12, x1 + 12)]   # left, right, left, right; y = 98
FANS = [(150, 300), (750, 300)]
FAN_R = 54
LAMPS = [(150, 228), (750, 228)]
PANEL = "#e4efe2"     # pale mint-cream
PANEL_B = "#dbe8dc"
SEAM = "#b9cec3"
RIVET = "#b0c6bb"
TEAL = "#5aa69c"
TEALO = "#3f7f77"
STEEL = "#9fb2b4"
STEELO = "#687f83"


def rivets(x0, x1, y, step, W):
    out = ""
    x = x0
    while x <= x1:
        out += circle(x, y, 2.6, RIVET) + circle(x - 0.8, y - 0.8, 1, "#f4f9f4")
        x += step
    return out


def gen_wall():
    W, H = WALL_W, WALL_H
    defs = ('<linearGradient id="wallshade" x1="0" y1="0" x2="0" y2="1">'
            '<stop offset="0" stop-color="#2c4a48" stop-opacity="0.13"/><stop offset="0.22" stop-color="#2c4a48" stop-opacity="0"/>'
            '<stop offset="0.82" stop-color="#2c4a48" stop-opacity="0"/><stop offset="1" stop-color="#2c4a48" stop-opacity="0.1"/>'
            '</linearGradient>'
            + '<radialGradient id="hole" cx="0.5" cy="0.45" r="0.55"><stop offset="0" stop-color="#1f2a30"/>'
              '<stop offset="0.75" stop-color="#2c3a41"/><stop offset="1" stop-color="#3b4b52"/></radialGradient>'
            + '<pattern id="hz" x="0" y="0" width="24" height="12" patternUnits="userSpaceOnUse">'
              '<rect width="24" height="12" fill="#f2cf4a"/><path d="M0 12 L12 0 H24 L12 12Z" fill="#3b4548"/></pattern>'
            + '<pattern id="hz2" x="0" y="0" width="30" height="12" patternUnits="userSpaceOnUse">'
              '<rect width="30" height="12" fill="#e6cd6a"/><path d="M0 12 L12 0 H27 L15 12Z" fill="#6b7a7b"/></pattern>'
            + '<pattern id="truss" x="0" y="0" width="60" height="34" patternUnits="userSpaceOnUse">'
              '<rect width="60" height="34" fill="#a9c4bf"/><path d="M0 30 L30 4 L60 30" fill="none" stroke="#93b1ab" stroke-width="5"/>'
              '<rect y="0" width="60" height="5" fill="#93b1ab"/><rect y="28" width="60" height="6" fill="#93b1ab"/></pattern>')
    b = []
    holes = "".join("M%d %dH%dV%dH%dZ" % (x0, WIN_Y[0], x1, WIN_Y[1], x0) for x0, x1 in WIN_OPEN)
    wall_d = "M0 0H%dV%dH0Z" % (W, H) + holes
    b.append('<path d="%s" fill="%s" fill-rule="evenodd"/>' % (wall_d, PANEL))
    # alternate panels a touch darker (period 600, seams at x 250 / 850 and hidden under the frames at 0/600)
    for (px0, px1), (x0, x1) in zip([(250, 600), (850, 1200)], WIN_OPEN):
        hole = "M%d %dH%dV%dH%dZ" % (x0, WIN_Y[0], x1, WIN_Y[1], x0)
        b.append('<path d="M%d 104H%dV420H%dZ%s" fill="%s" fill-rule="evenodd"/>' % (px0, px1, px0, hole, PANEL_B))
    # ceiling truss band (y 0-34) and the header band (y 46-104)
    b.append('<rect x="0" y="0" width="%d" height="34" fill="url(#truss)"/>' % W)
    b.append(rect(0, 46, W, 58, "#d3e3d8"))
    b.append('<path d="M0 104H%d M0 420H%d M250 104V420 M850 104V420" stroke="%s" stroke-width="3"/>' % (W, W, SEAM))
    b.append('<path d="M0 105.5H%d M0 421.5H%d M251.5 106V420 M851.5 106V420" stroke="#f6fbf6" stroke-width="1.5"/>' % (W, W))
    for y in (110, 414):
        b.append(rivets(15, W - 15, y, 30, W))
    for x in (244, 256, 844, 856):
        for y in range(140, 400, 40):
            b.append(circle(x, y, 2.4, RIVET))
    # lower dado (y 420-540): a darker mint kick panel with a soft hazard band
    b.append(rect(0, 424, W, 116, "#c6dbd0"))
    b.append(rect(0, 438, W, 12, "#9fcabd"))
    b.append(rect(0, 440, W, 3, "#c9e6dc"))
    b.append('<path d="M0 438H%d M0 450H%d" stroke="#6fa597" stroke-width="2"/>' % (W, W))
    b.append(rivets(15, W - 15, 444, 60, W))
    b.append(rect(0, 452, W, 6, "#b3cbc0"))
    # vertical drain pipes in the dado only (keeps the play band calm)
    for px in (40, 640):
        b.append('<rect x="%d" y="452" width="14" height="88" fill="%s" stroke="%s" stroke-width="3"/>' % (px, "#8ccbbd", "#5c9a8c"))
        b.append(rect(px + 3, 452, 3, 88, "#c4ece2"))
    b.append('<path d="%s" fill="url(#wallshade)" fill-rule="evenodd"/>' % wall_d)

    # header pipe (y 70-82) with flanges, valves and gauges
    b.append('<rect x="-4" y="68" width="%d" height="14" fill="#7fbfb0" stroke="#4f8c80" stroke-width="3"/>' % (W + 8))
    b.append(rect(-4, 71, W + 8, 3, "#c4ece2"))
    b.append(rect(-4, 82, W + 8, 4, "#2c4a48", ' opacity="0.12"'))
    for fx in range(75, W, 150):
        b.append('<rect x="%d" y="64" width="10" height="22" rx="2" fill="#6fae9f" stroke="#4f8c80" stroke-width="3"/>' % (fx - 5))
    for gx in (225, 825):
        g = '<g%s>' % G
        g += rect(gx - 4, 78, 8, 8, STEEL, ' stroke="%s" stroke-width="2.5"' % STEELO)
        g += circle(gx, 74 + 22, 15, "#f7f4e6", ' stroke="#c9a54e" stroke-width="4"')
        g += '<path d="M%d %d a11 11 0 0 1 22 0" fill="none" stroke="#9fd3a2" stroke-width="4"/>' % (gx - 11, 96)
        g += '<path d="M%d 96 L%d 88" stroke="#4a5458" stroke-width="2.5"/>' % (gx, gx + 6)
        g += circle(gx, 96, 2.8, "#4a5458")
        g += '</g>'
        b.append(g)
    for vx in (60, 660):
        g = '<g%s>' % G
        g += rect(vx - 3, 54, 6, 14, STEEL, ' stroke="%s" stroke-width="2"' % STEELO)
        g += circle(vx, 52, 10, "none", ' stroke="#5aa69c" stroke-width="4"')
        g += '<path d="M%d 52h20M%d 42v20" stroke="#5aa69c" stroke-width="3"/>' % (vx - 10, vx)
        g += circle(vx, 52, 3.5, "#e2c15a")
        g += '</g>'
        b.append(g)

    # --- windows (frames may cross the tile seam -> wrap)
    for x0, x1 in WIN_OPEN:
        y0, y1 = WIN_Y
        fx0, fx1, fy0, fy1 = x0 - FRAME, x1 + FRAME, y0 - FRAME, y1 + 4
        cx = (x0 + x1) / 2
        g = ""
        g += '<path d="M%d %dH%dV%dH%dZM%d %dH%dV%dH%dZ" fill="#2c4a48" opacity="0.10" fill-rule="evenodd"/>' % (
            fx0 + 2, fy0 + 6, fx1 + 6, fy1 + 26, fx0 + 2, x0, y0, x1, y1, x0)
        ring = "M%d %dH%dV%dH%dZM%d %dH%dV%dH%dZ" % (fx0, fy0, fx1, fy1, fx0, x0, y0, x1, y1, x0)
        g += '<path d="%s" fill="%s" fill-rule="evenodd" stroke="%s" stroke-width="4" stroke-linejoin="round"/>' % (ring, TEAL, TEALO)
        g += rect(fx0 + 3, fy0 + 3, fx1 - fx0 - 6, 4, light(TEAL, 0.35))
        g += rect(x0, y0 - 1, x1 - x0, 5, dark(TEAL, 0.2))
        g += rect(x1 - 1, y0, 5, y1 - y0, dark(TEAL, 0.2))
        for rx_ in (fx0 + 8, fx1 - 8):
            for ry_ in (fy0 + 8, fy1 - 8):
                g += circle(rx_, ry_, 2.6, "#8fd0c4")
        # factory mullions: two verticals + one horizontal = six panes
        for mx in (x0 + (x1 - x0) / 3, x0 + 2 * (x1 - x0) / 3):
            g += '<rect x="%s" y="%d" width="8" height="%d" fill="%s" stroke="%s" stroke-width="2.5"/>' % (f1(mx - 4), y0, y1 - y0, TEAL, TEALO)
            g += rect(mx - 2, y0 + 2, 2.5, y1 - y0 - 4, light(TEAL, 0.35))
        my = (y0 + y1) / 2
        g += '<rect x="%d" y="%s" width="%d" height="8" fill="%s" stroke="%s" stroke-width="2.5"/>' % (x0, f1(my - 4), x1 - x0, TEAL, TEALO)
        # sill
        g += '<rect x="%d" y="%d" width="%d" height="9" rx="2" fill="%s" stroke="%s" stroke-width="3"/>' % (fx0 - 10, fy1 - 2, fx1 - fx0 + 20, STEEL, STEELO)
        g += rect(fx0 - 7, fy1, fx1 - fx0 + 14, 2.5, "#d6e2e3")
        # bunting hooks at the curtain pivots (y 98)
        for hx_ in (x0 - 12, x1 + 12):
            g += circle(hx_, 98, 5.5, "#e2c15a", ' stroke="#a88a32" stroke-width="2.5"')
        b.append(wrap(g, cx, (fx1 - fx0) / 2 + 14, W))

    # --- fan housings (empty dark circles; the renderer spins room/fan.svg inside) + OFF lamps
    for (cx, cy), (lx, ly) in zip(FANS, LAMPS):
        g = '<g%s>' % G
        g += circle(cx + 3, cy + 6, 70, "#2c4a48", ' opacity="0.12"')
        g += circle(cx, cy, 67, STEEL, ' stroke="%s" stroke-width="4"' % STEELO)
        g += '<path d="M%d %d a62 62 0 0 1 %d %d" fill="none" stroke="#d6e2e3" stroke-width="3" opacity="0.9"/>' % (cx - 50, cy - 36, 86, -26)
        for i in range(8):
            a = math.pi / 8 + i * math.pi / 4
            g += circle(cx + math.cos(a) * 61, cy + math.sin(a) * 61, 2.8, "#d6e2e3", ' stroke="%s" stroke-width="1.5"' % STEELO)
        g += circle(cx, cy, FAN_R + 2, "#566c71")
        g += circle(cx, cy, FAN_R, "url(#hole)")
        # lamp plate on the rim + grey glass (OFF)
        g += rect(lx - 16, ly - 13, 32, 24, STEEL, ' rx="7" stroke="%s" stroke-width="3"' % STEELO)
        g += circle(lx, ly, 10, "#b8c2c4", ' stroke="#6b7a7d" stroke-width="2.5"')
        g += circle(lx - 3, ly - 3, 3, "#eef3f3")
        g += '</g>'
        b.append(g)

    # --- crane rail I-beam (y 34-46) with yellow-black stripes, brackets every 300 px
    for bxp in (150, 450, 750, 1050):
        b.append('<path d="M%d 26 h18 v8 h-5 v12 h-8 v-12 h-5z" fill="%s" stroke="%s" stroke-width="2.5" stroke-linejoin="round"/>' % (bxp - 9, STEEL, STEELO))
    b.append(rect(-4, 46, W + 8, 5, "#2c4a48", ' opacity="0.16"'))
    b.append('<rect x="-4" y="37" width="%d" height="6" fill="url(#hz)"/>' % (W + 8))
    b.append(rect(-4, 34, W + 8, 3.5, "#7f9295") + rect(-4, 42.5, W + 8, 3.5, "#7f9295"))
    b.append('<path d="M-4 34H%dM-4 46H%d" stroke="#56686b" stroke-width="2"/>' % (W + 4, W + 4))
    b.append(rect(-4, 34.6, W + 8, 1.2, "#d6e2e3"))
    write("room/wall.svg", svg(W, H, "".join(b), defs))


# ---------------------------------------------------------------- conveyor floor
def gen_counter():
    W, H = 600, 70
    b = []
    b.append(rect(0, 0, W, H, "#3e4a4f"))
    # belt top: 10 px dark rubber lip with cleats every 30 px
    b.append(rect(-4, 0, W + 8, 11, "#4a565b"))
    b.append(rect(-4, 1, W + 8, 2, "#7b8a8f"))
    for i in range(20):
        b.append('<rect x="%d" y="3" width="4" height="7" rx="1.5" fill="#5d6b70"/>' % (i * 30 + 13))
    b.append('<path d="M-4 11H%d" stroke="#283236" stroke-width="2.5"/>' % (W + 4))
    # side frame with rollers (period 50)
    b.append(rect(-4, 12, W + 8, 32, "#8fa7a6"))
    b.append(rect(-4, 13, W + 8, 3, "#c4d6d4"))
    b.append(rect(-4, 40, W + 8, 4, "#6b8384"))
    for i in range(12):
        x = i * 50 + 25
        b.append(circle(x, 28, 11, "#5f7576", ' stroke="#455a5b" stroke-width="3"'))
        b.append(circle(x, 28, 4, "#c9d6d6", ' stroke="#455a5b" stroke-width="2"'))
        b.append('<path d="M%d 20 a9 9 0 0 1 8 5" fill="none" stroke="#a9bebe" stroke-width="2"/>' % (x - 4))
    for i in range(6):  # bolts between rollers
        b.append(circle(i * 100 + 50 + 25, 18, 2.2, "#6b8384") + circle(i * 100 + 50 + 25, 38, 2.2, "#6b8384"))
    # yellow safety stripe and dark base
    b.append('<path d="M-4 44H%d" stroke="#455a5b" stroke-width="2.5"/>' % (W + 4))
    stripes = rect(0, 46, W, 12, "#f2cf4a")
    for i in range(25):
        x = i * 24
        stripes += '<path d="M%d 58 L%d 46 H%d L%d 58Z" fill="#3b4548"/>' % (x, x + 12, x + 24, x + 12)
    b.append(stripes)
    b.append('<path d="M-4 46H%dM-4 58H%d" stroke="#2c3438" stroke-width="2"/>' % (W + 4, W + 4))
    b.append(rect(0, 59, W, 11, "#4a585c"))
    b.append(rect(0, 59, W, 2, "#6b7b80"))
    write("room/counter.svg", svg(W, H, "".join(b)))


# ---------------------------------------------------------------- fan blades
def gen_fan():
    W = H = 120
    c = 60
    blade, bo, bs = "#dcebe5", "#86a9a0", "#bfd5ce"
    b = ['<g%s>' % G]
    n = 5
    for i in range(n):
        a = i * 360 / n
        # one soft swept blade pointing up from the hub
        d = "M60 50 C48 40 42 22 50 10 C56 4 70 4 76 12 C80 22 72 40 64 50Z"
        sh = "M66 46 C72 36 76 22 72 14 C76 22 72 38 64 50Z"
        b.append('<g transform="rotate(%d 60 60)"><path d="%s" fill="%s" stroke="%s" stroke-width="3.5"/>'
                 '<path d="%s" fill="%s"/><path d="M53 16 C52 22 54 30 58 38" fill="none" stroke="#ffffff" stroke-width="2.5" opacity="0.8"/></g>'
                 % (a, d, blade, bo, sh, bs))
    b.append(circle(c, c, 15, "#e2c15a", ' stroke="#a88a32" stroke-width="3.5"'))
    b.append(circle(c + 2, c + 2, 9, "#c9a54a"))
    b.append(circle(c, c, 5.5, "#f6e3a0", ' stroke="#a88a32" stroke-width="2"'))
    b.append(circle(c - 5, c - 6, 2.6, "#fff6d4"))
    b.append('</g>')
    write("room/fan.svg", svg(W, H, "".join(b)))


# ---------------------------------------------------------------- pennant streamer ("curtain")
def gen_curtain():
    W, H = 120, 300
    cols = ["#7fd1c3", "#f6d65a", "#8cc0ec", "#c4a8e8", "#f4a9c0", "#a6dc8a"]
    b = ['<g%s>' % G]
    # cord: gentle S down from the pivot (60,0)
    pts = []
    for i in range(0, 61):
        t = i / 60
        y = 4 + t * 236
        x = 60 + math.sin(t * math.pi * 1.6) * 6 * t
        pts.append((x, y))
    d = "M" + " L".join("%s %s" % (f1(x), f1(y)) for x, y in pts)
    b.append('<path d="%s" fill="none" stroke="#7a8d8f" stroke-width="2.6"/>' % d)
    b.append(circle(60, 4, 4.5, "#e2c15a", ' stroke="#a88a32" stroke-width="2"'))
    # small pennants hang off the cord, pointing alternately left/right and slightly down
    for k in range(6):
        t = (k + 0.7) / 6.6
        x, y = pts[int(t * 60)]
        side = -1 if k % 2 == 0 else 1
        c = cols[k % len(cols)]
        o = dark(c, 0.4)
        tipx, tipy = x + side * 30, y + 18
        d = "M%s %s L%s %s L%s %sZ" % (f1(x), f1(y - 9), f1(x), f1(y + 10), f1(tipx), f1(tipy))
        b.append('<path d="%s" fill="%s" stroke="%s" stroke-width="2.6"/>' % (d, c, o))
        b.append('<path d="M%s %s L%s %s L%s %sZ" fill="%s"/>' % (f1(x + side * 2), f1(y + 3), f1(x + side * 2), f1(y + 8), f1(tipx - side * 5), f1(tipy - 1.5), dark(c, 0.14)))
        b.append(circle(x + side * 7, y - 2, 2.2, "#ffffff", ' opacity="0.75"'))
        b.append(circle(x, y, 2.4, "#7a8d8f"))
    # ribbon tail at the end
    ex, ey = pts[-1]
    b.append('<path d="M%s %s q-10 10 -4 20 q6 8 -2 16" fill="none" stroke="#f4a9c0" stroke-width="5"/>' % (f1(ex), f1(ey)))
    b.append('<path d="M%s %s q10 8 6 18 q-4 8 4 14" fill="none" stroke="#7fd1c3" stroke-width="5"/>' % (f1(ex), f1(ey)))
    b.append(circle(ex, ey, 4.5, "#e2c15a", ' stroke="#a88a32" stroke-width="2"'))
    b.append('</g>')
    write("room/curtain.svg", svg(W, H, "".join(b)))


# ---------------------------------------------------------------- frost
def gen_frost():
    """Frosted window corner: milky glow, a crust of soft rounded frost bubbles along the corner,
    small six-armed crystals and twinkle dots. Origin = the corner (0,0)."""
    W, H = 300, 220
    rng = random.Random(4242)
    defs = ('<radialGradient id="fr" cx="0" cy="0" r="1"><stop offset="0" stop-color="#ffffff" stop-opacity="0.72"/>'
            '<stop offset="0.5" stop-color="#e6f1ff" stop-opacity="0.28"/><stop offset="1" stop-color="#e6f1ff" stop-opacity="0"/></radialGradient>')
    b = ['<rect width="%d" height="%d" fill="url(#fr)"/>' % (W, H)]
    for rx, ry, op, n in [(176, 130, 0.22, 26), (118, 88, 0.34, 20), (66, 50, 0.5, 14)]:
        g = '<g fill="#ffffff" opacity="%.2f">' % op
        g += '<path d="M0 0 L%s 0 A%s %s 0 0 1 0 %sZ"/>' % (f1(rx), f1(rx), f1(ry), f1(ry))
        for i in range(n):
            t = (math.pi / 2) * (i + 0.5) / n
            r = rng.uniform(7, 13) * (rx / 120)
            g += circle(rx * math.cos(t), ry * math.sin(t), r, "#ffffff")
        b.append(g + '</g>')

    def crystal(cx, cy, r, op):
        g = '<g stroke="#ffffff" stroke-width="%s" stroke-linecap="round" opacity="%.2f">' % (f1(max(1.3, r / 6)), op)
        for i in range(6):
            a = i * math.pi / 3 + 0.5
            g += '<path d="M%s %sL%s %s"/>' % (f1(cx), f1(cy), f1(cx + math.cos(a) * r), f1(cy + math.sin(a) * r))
            px, py = cx + math.cos(a) * r * 0.6, cy + math.sin(a) * r * 0.6
            g += '<path d="M%s %sL%s %sL%s %s" fill="none"/>' % (
                f1(px + math.cos(a + 0.9) * r * 0.3), f1(py + math.sin(a + 0.9) * r * 0.3), f1(px), f1(py),
                f1(px + math.cos(a - 0.9) * r * 0.3), f1(py + math.sin(a - 0.9) * r * 0.3))
        return g + circle(cx, cy, r * 0.18, "#ffffff") + '</g>'
    for cx, cy, r in [(30, 34, 13), (92, 22, 9), (20, 92, 9), (66, 70, 7), (150, 30, 7), (36, 146, 7), (124, 84, 5.5), (196, 18, 5), (12, 184, 5)]:
        b.append(crystal(cx, cy, r, 0.9 if r > 8 else 0.65))
    for i in range(30):
        x, y = rng.uniform(0, 220), rng.uniform(0, 165)
        if (x / 220) ** 2 + (y / 165) ** 2 < 1:
            b.append(circle(x, y, rng.choice([1.1, 1.5, 2]), "#ffffff", ' opacity="0.8"'))
    write("room/frost.svg", svg(W, H, "".join(b), defs))


# ---------------------------------------------------------------- particles
def gen_particles():
    write("particles/dust.svg", svg(16, 16,
        '<circle cx="8" cy="8" r="8" fill="url(#g)"/><circle cx="8" cy="8" r="1.8" fill="#fffdf0"/>',
        '<radialGradient id="g"><stop offset="0" stop-color="#fffbea" stop-opacity="0.95"/>'
        '<stop offset="0.4" stop-color="#fff3c4" stop-opacity="0.55"/><stop offset="1" stop-color="#ffeeb0" stop-opacity="0"/></radialGradient>'))
    write("particles/raindrop.svg", svg(10, 30,
        '<path d="M7.5 2 L3 26" stroke="url(#g)" stroke-width="2.6" stroke-linecap="round"/>'
        '<ellipse cx="3" cy="26" rx="2.1" ry="2.5" fill="#f2f8ff"/>',
        '<linearGradient id="g" x1="7.5" y1="2" x2="3" y2="26" gradientUnits="userSpaceOnUse">'
        '<stop offset="0" stop-color="#e2eefa" stop-opacity="0"/><stop offset="1" stop-color="#f2f8ff" stop-opacity="0.95"/></linearGradient>'))
    arms = ""
    for i in range(6):
        a = i * math.pi / 3 - math.pi / 2
        arms += '<path d="M12 12L%s %s"/>' % (f1(12 + math.cos(a) * 10), f1(12 + math.sin(a) * 10))
        px, py = 12 + math.cos(a) * 6.2, 12 + math.sin(a) * 6.2
        arms += '<path d="M%s %sL%s %sL%s %s" fill="none"/>' % (
            f1(px + math.cos(a + 0.85) * 3.4), f1(py + math.sin(a + 0.85) * 3.4), f1(px), f1(py),
            f1(px + math.cos(a - 0.85) * 3.4), f1(py + math.sin(a - 0.85) * 3.4))
    write("particles/snowflake.svg", svg(24, 24,
        '<circle cx="12" cy="12" r="12" fill="url(#g)"/><g stroke="#ffffff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">%s</g>'
        '<circle cx="12" cy="12" r="2.3" fill="#ffffff"/>' % arms,
        '<radialGradient id="g"><stop offset="0" stop-color="#ffffff" stop-opacity="0.5"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>'))
    # air puff: pale blue-white cluster of soft round lobes with a faint cool rim
    write("particles/steam.svg", svg(64, 64,
        '<circle cx="32" cy="38" r="24" fill="url(#g)"/><circle cx="20" cy="30" r="15" fill="url(#g)"/>'
        '<circle cx="44" cy="28" r="15" fill="url(#g)"/><circle cx="32" cy="20" r="13" fill="url(#g)"/>'
        '<path d="M14 40 C10 28 22 18 32 20 C42 16 54 26 50 40" fill="none" stroke="#a9c8dc" stroke-opacity="0.5" stroke-width="2" stroke-linecap="round"/>'
        '<path d="M24 24 q4 -4 9 -3" fill="none" stroke="#ffffff" stroke-opacity="0.8" stroke-width="2.4" stroke-linecap="round"/>',
        '<radialGradient id="g"><stop offset="0" stop-color="#f4faff" stop-opacity="0.9"/>'
        '<stop offset="0.55" stop-color="#e2effa" stop-opacity="0.5"/><stop offset="1" stop-color="#d6e8f6" stop-opacity="0"/></radialGradient>'))
    write("particles/wind.svg", svg(120, 16,
        '<path d="M4 9 C28 3 56 13 84 7 C98 4 108 5 112 8 C116 11 111 14 106 11" fill="none" stroke="url(#g)" stroke-width="4" stroke-linecap="round"/>'
        '<path d="M22 13 C42 10 58 14 74 12" fill="none" stroke="url(#g)" stroke-width="1.8" stroke-linecap="round" opacity="0.7"/>',
        '<linearGradient id="g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5f9fb4" stop-opacity="0"/>'
        '<stop offset="0.5" stop-color="#5f9fb4" stop-opacity="0.9"/><stop offset="1" stop-color="#5f9fb4" stop-opacity="0.6"/></linearGradient>'))
    star = "M16 2 Q18.6 13.4 30 16 Q18.6 18.6 16 30 Q13.4 18.6 2 16 Q13.4 13.4 16 2Z"
    write("particles/sparkle.svg", svg(32, 32,
        '<circle cx="16" cy="16" r="15" fill="url(#g)"/><path d="%s" fill="#ffd94f" stroke="#d9a21c" stroke-width="2" stroke-linejoin="round"/>'
        '<path d="M16 8 Q17 15 22 16 Q17 17 16 22 Q15 17 10 16 Q15 15 16 8Z" fill="#fff6c0"/>' % star,
        '<radialGradient id="g"><stop offset="0" stop-color="#fff3ad" stop-opacity="0.6"/><stop offset="1" stop-color="#fff3ad" stop-opacity="0"/></radialGradient>'))
    # bit: a crumb of acorn cap (brown dome fragment with a cross-hatch texture)
    write("particles/bit.svg", svg(16, 16,
        '<path d="M2 11 C2 5 6 2 10 2.5 C13.5 3 15 6 14 10 C11 12.5 6 13 2 11Z" fill="#9a6a3e" stroke="#6b4526" stroke-width="1.5" stroke-linejoin="round"/>'
        '<path d="M5 6 L9 10 M8 4 L12 8 M4 9 L8 4.5 M7.5 11 L12 5" stroke="#7a5030" stroke-width="1" stroke-linecap="round"/>'
        '<circle cx="6" cy="5" r="1.2" fill="#c99a68"/>'))
    # outside_acorn: a blown autumn oak leaf (rounded lobes) with a vein
    lobes = [(10, 1.2), (13.5, 3.5), (16.5, 4.5), (15, 7.5), (18, 9.5), (15.5, 12), (17, 15), (12.5, 15.5), (10, 18.5),
             (7.5, 15.5), (3, 15), (4.5, 12), (2, 9.5), (5, 7.5), (3.5, 4.5), (6.5, 3.5)]
    d = "M%s %s" % lobes[0]
    for i in range(len(lobes)):
        p0, p1 = lobes[i], lobes[(i + 1) % len(lobes)]
        mx, my = (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2
        ox, oy = mx - 10, my - 10
        ln = math.hypot(ox, oy) or 1
        d += " Q%s %s %s %s" % (f1(mx + ox / ln * 1.6), f1(my + oy / ln * 1.6), f1(p1[0]), f1(p1[1]))
    write("particles/outside_acorn.svg", svg(20, 20,
        '<path d="%sZ" fill="#e8832f" stroke="#a9551c" stroke-width="1.4" stroke-linejoin="round"/>'
        '<path d="M10 3 L10 19.5 M10 8 L6 6 M10 8 L14 6 M10 12 L5.5 10.5 M10 12 L14.5 10.5" stroke="#f8c37c" stroke-width="1.1" stroke-linecap="round"/>' % d))


# ---------------------------------------------------------------- palette
PALETTE = {
    "hall": {"tint": "#ffe8b0", "tintAlpha": 0.06, "sky": "#a8dcf0", "music": "warm", "banner": "#e9b632", "title": "The Sorting Hall"},
    "paint": {"tint": "#8fa4ba", "tintAlpha": 0.12, "sky": "#a9bccc", "music": "soft", "banner": "#4f9fd0", "title": "The Paint Shop"},
    "garden": {"tint": "#f2a2b2", "tintAlpha": 0.15, "sky": "#e9a3b4", "music": "breezy", "banner": "#b86fb0", "title": "The Gear Garden"},
    "dock": {"tint": "#3a4e8c", "tintAlpha": 0.22, "sky": "#203070", "music": "lullaby", "banner": "#6f7fd6", "title": "The Moonlit Dock"},
}


def gen_palette():
    write("levels/palette.json", json.dumps(PALETTE, indent=2) + "\n")


if __name__ == "__main__":
    gen_hall()
    gen_paint()
    gen_garden()
    gen_dock()
    gen_wall()
    gen_counter()
    gen_fan()
    gen_curtain()
    gen_frost()
    gen_particles()
    gen_palette()
    print("window openings:", WIN_OPEN, "y", WIN_Y, "curtain pivots x:", CURTAIN_PIVOTS, "y 98")
    print("fan housings:", FANS, "r", FAN_R, "lamps:", LAMPS)
