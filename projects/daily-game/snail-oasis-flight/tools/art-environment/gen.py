#!/usr/bin/env python3
"""Environment art generator for Nutmeg's Oasis Orbit (desert oases on four tiny planets).

Writes 100 % original SVGs into game/assets/default/ (see docs/DESIGN.md §3-4):
  levels/<zone>/outside.svg  960x540, opaque, tileable  (dune, mesa, ring, night)
  levels/palette.json        tint / tintAlpha / sky / music / banner / title per zone
  room/wall.svg    1200x540  oasis mid-layer: two sandstone piers with round windows (150,300)/(750,300) r 54
                             and glass lamps (150,228)/(750,228) r 10 (drawn OFF), sandstone arches over two
                             transparent openings (x 300-600, 900-1200), palm trunks at the opening edges,
                             a palm-frond canopy rope (the rail) at y 34-46
  room/counter.svg  600x70   sand floor (10 px lip, ripples, pebbles, shells, tufts, tiny cacti)
  room/fan.svg      120x120  windcatcher pinwheel (5 sail-cloth blades + brass hub), centre (60,60)
  room/curtain.svg  120x300  hanging palm frond with dates, pivot top-centre (60,0)
  room/frost.svg    300x220  glowing pale-gold star-crystals for an opening corner (night)
  particles/*.svg            dust, raindrop, snowflake, steam, wind, sparkle, bit, outside_leaf, seed

Colour rule: nothing teal/turquoise or purple/lavender in the play band (y 110-440) — that is Nutmeg's colours.
Run:  python3 tools/art-environment/gen.py      Deterministic (fixed seeds), no dependencies.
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


def dark(c, f=0.4, base="#3a2414"):
    """Darker shade of the fill for outlines (warm, never pure black)."""
    return mix(c, base, f)


def light(c, f=0.25):
    return mix(c, "#fffbea", f)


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


def ellipse(cx, cy, rx, ry, fill, extra=""):
    return '<ellipse cx="%s" cy="%s" rx="%s" ry="%s" fill="%s"%s/>' % (f1(cx), f1(cy), f1(rx), f1(ry), fill, extra)


def rect(x, y, w, h, fill, extra=""):
    return '<rect x="%s" y="%s" width="%s" height="%s" fill="%s"%s/>' % (f1(x), f1(y), f1(w), f1(h), fill, extra)


def path(d, fill="none", extra=""):
    return '<path d="%s" fill="%s"%s/>' % (d, fill, extra)


def stroke(col, w):
    return ' stroke="%s" stroke-width="%s" stroke-linejoin="round" stroke-linecap="round"' % (col, f1(w))


def ridge_y(x, y0, waves, W):
    return y0 + sum(a * math.sin(2 * math.pi * k * x / W + ph) for a, k, ph in waves)


def ridge(y0, waves, W, bottom, step=8):
    """Closed path of a periodic hill line: integer wave numbers k => tiles seamlessly."""
    d = ""
    xs = list(range(-2 * step, W + 3 * step, step))   # run past both tile edges so outlines never close on x=0/W
    for i, x in enumerate(xs):
        d += ("M" if i == 0 else "L") + "%s %s " % (f1(x), f1(ridge_y(x, y0, waves, W)))
    return d + "L%d %d L%d %d Z" % (xs[-1], bottom + 20, xs[0], bottom + 20)


def ridge_line(y0, waves, W, step=8):
    d = ""
    for i, x in enumerate(range(-2 * step, W + 3 * step, step)):
        d += ("M" if i == 0 else "L") + "%s %s " % (f1(x), f1(ridge_y(x, y0, waves, W)))
    return d


def smooth(pts, closed=False):
    """Catmull-Rom through pts as cubic Béziers."""
    n = len(pts)
    d = "M%s %s" % (f1(pts[0][0]), f1(pts[0][1]))
    for i in range(n if closed else n - 1):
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


def star4(x, y, r, col, op=1.0, extra=""):
    k = r * 0.26
    d = "M%s %s Q%s %s %s %s Q%s %s %s %s Q%s %s %s %s Q%s %s %s %sZ" % (
        f1(x), f1(y - r), f1(x + k), f1(y - k), f1(x + r), f1(y), f1(x + k), f1(y + k), f1(x), f1(y + r),
        f1(x - k), f1(y + k), f1(x - r), f1(y), f1(x - k), f1(y - k), f1(x), f1(y - r))
    return '<path d="%s" fill="%s" opacity="%.2f"%s/>' % (d, col, op, extra)


def star_n(x, y, r, n, inner, rot=0.0):
    """Rounded n-point star path."""
    pts = []
    for i in range(2 * n):
        a = math.radians(rot) + math.pi * i / n - math.pi / 2
        rr = r if i % 2 == 0 else r * inner
        pts.append((x + math.cos(a) * rr, y + math.sin(a) * rr))
    return smooth(pts, closed=True) if n > 8 else "M" + " L".join("%s %s" % (f1(px), f1(py)) for px, py in pts) + "Z"


def even_xs(n, W, rng, jitter=0.3, off=0.0):
    step = W / n
    return [(off + i * step + rng.uniform(-jitter, jitter) * step) % W for i in range(n)]


def blob_path(cx, cy, rx, ry, bumps, rng, jag=0.14):
    """A soft bumpy blob (cloud / bush) as a closed path of quadratic bumps."""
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


W_OUT, H_OUT = 960, 540


# ---------------------------------------------------------------- outside building blocks
def cloud(x, y, w, h, top, under, op=1.0):
    """A flat cartoon cloud: flat bottom, three round puffs, one darker under-band."""
    puffs = [(x - w * 0.28, y, h * 0.62), (x, y - h * 0.3, h * 0.85), (x + w * 0.3, y - h * 0.05, h * 0.6)]
    el = '<g opacity="%.2f">' % op
    el += rect(x - w / 2, y - h * 0.1, w, h * 0.55, under, ' rx="%s"' % f1(h * 0.27))
    for px, py, r in puffs:
        el += circle(px, py + 4, r, under)
    el += rect(x - w / 2 + 4, y - h * 0.18, w - 8, h * 0.42, top, ' rx="%s"' % f1(h * 0.2))
    for px, py, r in puffs:
        el += circle(px, py, r - 2, top)
    return el + "</g>"


def palm(x, base, h, s=1.0, lean=0.0, trunk="#9a7a52", trunk_o="#5e4630", fr="#7d9a3e", fr_sh="#627e30",
         fr_o="#4a6224", nuts=None, sw=3.0, flat=False):
    """A cartoon palm. flat=True gives a one-colour silhouette (far away)."""
    tx, ty = x + lean, base - h
    cx_, cy_ = x + lean * 0.15, base - h * 0.55
    trunk_d = "M%s %s Q%s %s %s %s" % (f1(x), f1(base), f1(cx_), f1(cy_), f1(tx), f1(ty))
    el = ""
    if flat:
        el += path(trunk_d, extra=stroke(trunk, 6 * s))
    else:
        el += path(trunk_d, extra=stroke(trunk_o, 9 * s + sw))
        el += path(trunk_d, extra=stroke(trunk, 9 * s))
        # trunk rings
        for i in range(1, 9):
            t = i / 9.5
            px = (1 - t) ** 2 * x + 2 * (1 - t) * t * cx_ + t * t * tx
            py = (1 - t) ** 2 * base + 2 * (1 - t) * t * cy_ + t * t * ty
            w2 = 4.2 * s
            el += path("M%s %s q%s %s %s 0" % (f1(px - w2), f1(py), f1(w2), f1(2.6 * s), f1(2 * w2)), extra=stroke(trunk_o, 1.6 * s))
    # fronds: drooping leaf shapes from the crown
    angs = [(-170, 1.0), (-140, 1.1), (-108, 0.85), (-72, 0.85), (-40, 1.1), (-10, 1.0), (-155, 0.7), (-25, 0.7)]
    fronds_back, fronds = "", ""
    for i, (a, k) in enumerate(angs):
        L = 42 * s * k
        ar = math.radians(a)
        ex, ey = tx + math.cos(ar) * L, ty + math.sin(ar) * L + L * 0.42   # droop
        mx, my = tx + math.cos(ar) * L * 0.55, ty + math.sin(ar) * L * 0.55 - L * 0.12
        nx, ny = -math.sin(ar), math.cos(ar)
        wdt = 7 * s * k
        d = "M%s %s Q%s %s %s %s Q%s %s %s %sZ" % (
            f1(tx), f1(ty), f1(mx + nx * wdt), f1(my + ny * wdt), f1(ex), f1(ey),
            f1(mx - nx * wdt * 0.6), f1(my - ny * wdt * 0.6), f1(tx), f1(ty))
        if flat:
            fronds += path(d, fr)
        elif i >= 6:
            fronds_back += path(d, fr_sh, stroke(fr_o, sw))
        else:
            fronds += path(d, fr if i % 2 == 0 else mix(fr, fr_sh, 0.35), stroke(fr_o, sw))
            fronds += path("M%s %s Q%s %s %s %s" % (f1(tx), f1(ty), f1(mx), f1(my), f1(ex), f1(ey)), extra=stroke(fr_sh, 1.4 * s))
    el = fronds_back + el + fronds
    if nuts and not flat:
        for dx, dy in ((-4, 5), (4, 6), (0, 9)):
            el += circle(tx + dx * s, ty + dy * s, 3.6 * s, nuts, stroke(dark(nuts, 0.4), 1.5 * s))
    return el


def dune_band(y0, waves, W, H, base, shade, out=None, sw=3, step=8):
    """A dune band with one-step shading: a lit crest band on top of a shadowed body."""
    sh_waves = [(a, k, ph + 0.55) for a, k, ph in waves]
    el = path(ridge(y0, waves, W, H, step), base, stroke(out, sw) if out else "")
    el += path(ridge(y0 + 16, sh_waves, W, H, step), shade)
    return el


def cactus(x, base, s, col="#7f9c3a", o="#4f6624"):
    d = "M%s %s L%s %s Q%s %s %s %s Q%s %s %s %s L%s %sZ" % (
        f1(x - 5 * s), f1(base), f1(x - 5 * s), f1(base - 26 * s), f1(x - 5 * s), f1(base - 33 * s), f1(x), f1(base - 33 * s),
        f1(x + 5 * s), f1(base - 33 * s), f1(x + 5 * s), f1(base - 26 * s), f1(x + 5 * s), f1(base))
    arm_l = "M%s %s Q%s %s %s %s" % (f1(x - 5 * s), f1(base - 14 * s), f1(x - 13 * s), f1(base - 14 * s), f1(x - 13 * s), f1(base - 24 * s))
    arm_r = "M%s %s Q%s %s %s %s" % (f1(x + 5 * s), f1(base - 18 * s), f1(x + 12 * s), f1(base - 18 * s), f1(x + 12 * s), f1(base - 28 * s))
    el = path(arm_l, extra=stroke(o, 7 * s + 2)) + path(arm_r, extra=stroke(o, 7 * s + 2))
    el += path(arm_l, extra=stroke(col, 7 * s)) + path(arm_r, extra=stroke(col, 7 * s))
    el += path(d, col, stroke(o, 2))
    el += path("M%s %s L%s %s" % (f1(x - 1.5 * s), f1(base - 4 * s), f1(x - 1.5 * s), f1(base - 28 * s)), extra=stroke(light(col, 0.3), 1.6 * s))
    return el


def hut(x, base, s, wall="#8a7d6a", wall_sh="#6b604f", o="#3f382c", lit=True):
    """A little domed adobe hut with a glowing round window and an arched door."""
    w, h = 54 * s, 20 * s
    el = ""
    if lit:
        el += circle(x + 12 * s, base - 22 * s, 30 * s, "url(#winglow)")
    el += path("M%s %s L%s %s A%s %s 0 0 1 %s %s L%s %sZ" % (
        f1(x - w / 2), f1(base), f1(x - w / 2), f1(base - h), f1(w / 2), f1(w * 0.46), f1(x + w / 2), f1(base - h), f1(x + w / 2), f1(base)),
        wall, stroke(o, 3))
    el += path("M%s %s L%s %s A%s %s 0 0 0 %s %s L%s %sZ" % (
        f1(x + w * 0.18), f1(base), f1(x + w * 0.18), f1(base - h), f1(w / 2), f1(w * 0.46), f1(x + w / 2 - 1.5), f1(base - h - 0.5),
        f1(x + w / 2 - 1.5), f1(base - 1.5)), wall_sh)
    el += circle(x, base - h - w * 0.46 - 2 * s, 3 * s, wall, stroke(o, 2))
    el += path("M%s %s L%s %s A%s %s 0 0 1 %s %s L%s %sZ" % (
        f1(x - 16 * s), f1(base), f1(x - 16 * s), f1(base - 12 * s), f1(6 * s), f1(6 * s), f1(x - 4 * s), f1(base - 12 * s), f1(x - 4 * s), f1(base)),
        "#ffcf6a" if lit else "#3f382c", stroke(o, 2))
    el += circle(x + 12 * s, base - 22 * s, 6 * s, "#ffd77a" if lit else "#3f382c", stroke(o, 2))
    if lit:
        el += circle(x + 10.5 * s, base - 23.5 * s, 2 * s, "#fff4c8")
    return el


def mesa(x, base, w, h):
    """Outline of a flat-topped mesa: steep cliffs on a sloping scree skirt, softly rounded top corners."""
    tw = w * 0.66
    L, R, T = x - tw / 2, x + tw / 2, base - h
    sk = base - h * 0.32
    return ("M%s %s Q%s %s %s %s L%s %s Q%s %s %s %s L%s %s Q%s %s %s %s L%s %s Q%s %s %s %s Z" % (
        f1(x - w / 2), f1(base), f1(L - 8), f1(base - 4), f1(L - 5), f1(sk),
        f1(L - 1), f1(T + 8), f1(L), f1(T), f1(L + 8), f1(T - 1),
        f1(R - 8), f1(T - 3), f1(R), f1(T - 2), f1(R + 1), f1(T + 8),
        f1(R + 5), f1(sk), f1(R + 8), f1(base - 4), f1(x + w / 2), f1(base)))


# ---------------------------------------------------------------- dune: Honey Dune Planet
def gen_dune():
    W, H = W_OUT, H_OUT
    rng = random.Random(11)
    defs = grad_v("sky", [(0, "#4f9fe3"), (0.2, "#86c3ef"), (0.42, "#c9e3ee"), (0.6, "#fbeccb"), (1, "#fde6b0")])
    defs += glow("pglow", "#fff7e0", 0.7) + glow("sun", "#fff6c8", 0.8)
    b = rect(0, 0, W, H, "url(#sky)")
    # a small sun high up, a big pale planet low in the sky
    b += circle(150, 70, 70, "url(#sun)") + circle(150, 70, 24, "#fff4c4", stroke("#f5d77a", 3))
    px, py = 690, 268
    b += circle(px, py, 150, "url(#pglow)")
    b += circle(px, py, 96, "#f8ebd6", stroke("#e6cfae", 4))
    b += path("M%s %s A96 96 0 0 0 %s %s A120 120 0 0 1 %s %sZ" % (f1(px + 40), f1(py - 87), f1(px + 40), f1(py + 87), f1(px + 40), f1(py - 87)), "#efdcc0")
    for cx, cy, r in ((-40, -30, 16), (-8, 26, 11), (-52, 30, 8), (18, -46, 7), (36, 10, 12)):
        b += circle(px + cx, py + cy, r, "#ecd7b9") + path("M%s %s a%s %s 0 0 1 %s 0" % (f1(px + cx - r * 0.7), f1(py + cy - r * 0.2), f1(r * 0.7), f1(r * 0.6), f1(r * 1.4)), extra=stroke("#fbf3e4", 2))
    b += path("M%s %s A80 80 0 0 1 %s %s" % (f1(px - 70), f1(py - 30), f1(px - 30), f1(py - 78)), extra=stroke("#fffaf0", 5) + ' opacity="0.8"')
    # clouds, all up high (above the play band)
    for x, y, w, h in ((380, 62, 120, 30), (820, 46, 100, 26), (40, 128, 80, 20), (560, 108, 70, 18)):
        b += wrap(cloud(x, y, w, h, "#ffffff", "#dcebf5", 0.95), x, w * 0.65, W)
    # far dunes (pale), the oasis pond on the horizon, distant palm silhouettes
    far = [(10, 2, 0.4), (6, 3, 2.1), (3, 7, 0.9)]
    b += dune_band(336, far, W, H, "#f6dea2", "#ecca86", "#e0b873", 2.5)
    pond_x = 300
    pond_y = ridge_y(pond_x, 336, far, W) + 22
    for dx, h, s, ln in ((-128, 52, 0.7, -8), (-104, 38, 0.55, 4), (96, 46, 0.65, 8), (120, 32, 0.5, -3), (-20, 26, 0.42, 3)):
        b += palm(pond_x + dx, pond_y - 2, h, s, ln, trunk="#a8915f", fr="#8ba250", flat=True)
    b += ellipse(pond_x, pond_y, 120, 13, "#3d78c2", stroke("#2f5f9c", 3))
    b += ellipse(pond_x - 10, pond_y - 3, 92, 5, "#6aa1dc")
    b += path("M%s %s l40 0 M%s %s l26 0" % (f1(pond_x - 70), f1(pond_y + 4), f1(pond_x + 20), f1(pond_y + 6)), extra=stroke("#b8d6f2", 2.4))
    for x in even_xs(5, W, rng, 0.2, 540):
        if abs(x - pond_x) < 200:
            continue
        y = ridge_y(x, 336, far, W) + 6
        b += wrap(palm(x, y, 32, 0.42, rng.uniform(-6, 6), trunk="#b59e6c", fr="#a3b468", flat=True), x, 30, W)
    # mid dunes (honey gold)
    mid = [(14, 2, 2.6), (7, 3, 0.3), (4, 5, 1.4)]
    b += dune_band(392, mid, W, H, "#f0c565", "#e1ad4e", "#c99641", 3)
    for x in (120, 860):
        y = ridge_y(x, 392, mid, W) + 14
        b += wrap(palm(x, y, 70, 0.8, 10 if x < 500 else -12, nuts="#9a6a32"), x, 50, W)
    # near dunes (deeper gold), ripples, little tufts
    near = [(9, 2, 1.1), (5, 4, 2.5)]
    b += dune_band(446, near, W, H, "#e8b04f", "#d89a3e", "#bd8434", 3)
    for x in even_xs(10, W, rng, 0.35, 40):
        y = ridge_y(x, 446, near, W) + 34 + rng.uniform(0, 40)
        b += wrap(path("M%s %s q20 -7 40 0 t40 0" % (f1(x - 40), f1(y)), extra=stroke("#f3c66a", 3)), x, 44, W)
    for x in even_xs(7, W, rng, 0.4, 80):
        y = ridge_y(x, 446, near, W) + 22
        b += wrap(path("M%s %s l-6 -14 M%s %s l0 -18 M%s %s l7 -13" % (f1(x), f1(y), f1(x + 2), f1(y), f1(x + 4), f1(y)), extra=stroke("#8a9a3c", 3)), x, 12, W)
    write("levels/dune/outside.svg", svg(W, H, b, defs))


# ---------------------------------------------------------------- mesa: Rosy Rock Planet
def gen_mesa():
    W, H = W_OUT, H_OUT
    rng = random.Random(22)
    defs = grad_v("sky", [(0, "#ffc08a"), (0.3, "#ffd8ad"), (0.62, "#fff0d8"), (1, "#fbe6c4")])
    mesas_far = [(90, 360, 230, 74), (420, 352, 300, 92), (760, 364, 220, 64)]
    mesas_mid = [(250, 404, 280, 126), (640, 410, 330, 148), (930, 404, 220, 104)]
    clips = ""
    for i, m in enumerate(mesas_far + mesas_mid):
        clips += '<clipPath id="m%d"><path d="%s"/></clipPath>' % (i, mesa(*m))
    defs += clips + glow("mglow", "#fff8ea", 0.6)
    b = rect(0, 0, W, H, "url(#sky)")
    # two small moons, a few flat apricot clouds
    b += circle(160, 82, 50, "url(#mglow)") + circle(160, 82, 26, "#fff4de", stroke("#efcfa4", 3))
    b += circle(152, 76, 6, "#f4e2c6") + circle(170, 92, 4, "#f4e2c6")
    b += circle(232, 128, 30, "url(#mglow)") + circle(232, 128, 15, "#f6d6c2", stroke("#e2b294", 3))
    b += circle(228, 125, 3.5, "#ecc4ac")
    for x, y, w, h in ((520, 70, 130, 26), (860, 110, 90, 20), (360, 150, 70, 16)):
        b += wrap(cloud(x, y, w, h, "#fff6e8", "#fde0c2", 0.9), x, w * 0.65, W)

    def draw_mesa(i, m, col, sh, o, stripe, sw):
        x, base, w, h = m
        d = mesa(x, base, w, h)
        el = path(d, col)
        g = '<g clip-path="url(#m%d)">' % i
        for k, yy in enumerate((0.22, 0.42, 0.66)):
            y = base - h + h * yy
            g += rect(x - w, y, 2 * w, 7 + 3 * k, stripe)
        g += path("M%s %s L%s %s L%s %s L%s %sZ" % (f1(x + w * 0.12), f1(base - h - 10), f1(x + w), f1(base - h - 10), f1(x + w), f1(base + 4), f1(x + w * 0.26), f1(base + 4)), sh)
        g += rect(x - w, base - h - 10, 2 * w, 14, light(col, 0.28))
        el += g + "</g>" + path(d, extra=stroke(o, sw))
        return el

    for i, m in enumerate(mesas_far):
        b += wrap(draw_mesa(i, m, "#f0c4b2", "#e4ae9e", "#d79e8e", "#eab6a4", 2.5), m[0], m[2] / 2 + 6, W)
    far = [(6, 2, 1.0), (3, 5, 2.2)]
    b += dune_band(372, far, W, H, "#f7dcae", "#efcc98", "#e2bb86", 2.5)
    for i, m in enumerate(mesas_mid):
        b += wrap(draw_mesa(i + 3, m, "#d99787", "#bf7d70", "#99594f", "#e5ad9c", 3.5), m[0], m[2] / 2 + 6, W)
        for dx, r in ((-0.42, 9), (-0.36, 6), (0.4, 11), (0.47, 7)):
            bx = m[0] + dx * m[2]
            b += wrap(ellipse(bx, m[1] - r * 0.5, r * 1.3, r, "#cf8c7c", stroke("#99594f", 2.5)) + ellipse(bx - r * 0.35, m[1] - r * 0.8, r * 0.45, r * 0.3, "#e5ad9c"), bx, r * 1.4 + 3, W)
    mid = [(8, 2, 0.2), (5, 3, 1.7), (3, 6, 0.8)]
    b += dune_band(418, mid, W, H, "#f2cc8c", "#e6b877", "#c99a5c", 3)
    for x, s in ((80, 1.0), (470, 1.25), (790, 0.9)):
        y = ridge_y(x, 418, mid, W) + 14
        b += wrap(cactus(x, y, s), x, 18, W)
    near = [(7, 2, 2.4), (4, 5, 0.6)]
    b += dune_band(462, near, W, H, "#ebbd78", "#dca866", "#c08c4f", 3)
    for x in even_xs(9, W, rng, 0.35, 20):
        y = ridge_y(x, 462, near, W) + 30 + rng.uniform(0, 30)
        b += wrap(path("M%s %s q18 -6 36 0 t36 0" % (f1(x - 36), f1(y)), extra=stroke("#f3cd8e", 3)), x, 40, W)
    for x in even_xs(6, W, rng, 0.3, 60):
        y = ridge_y(x, 462, near, W) + 22 + rng.uniform(0, 30)
        r = rng.uniform(5, 9)
        b += wrap(ellipse(x, y, r * 1.4, r, "#c99a86", stroke("#9c6f5e", 2.5)) + ellipse(x - r * 0.4, y - r * 0.3, r * 0.5, r * 0.3, "#e2b8a4"), x, r * 1.5 + 2, W)
    write("levels/mesa/outside.svg", svg(W, H, b, defs))


# ---------------------------------------------------------------- ring: Ringed Sand Planet
def gen_ring():
    W, H = W_OUT, H_OUT
    rng = random.Random(33)
    defs = grad_v("sky", [(0, "#ffe9a0"), (0.35, "#fff1bf"), (0.62, "#fff6d8"), (1, "#fdebb8")])
    defs += glow("rglow", "#fff8e2", 0.7)
    defs += '<clipPath id="pl"><circle cx="600" cy="196" r="108"/></clipPath>'
    b = rect(0, 0, W, H, "url(#sky)")
    # the giant ringed planet (back half of the rings, body, front half)
    cx, cy, r = 600, 196, 108
    rot = ' transform="rotate(-14 %d %d)"' % (cx, cy)
    def ring_arc(rx, ry, front):
        if front:
            return "M%s %s A%s %s 0 0 1 %s %s" % (f1(cx + rx), f1(cy), f1(rx), f1(ry), f1(cx - rx), f1(cy))
        return "M%s %s A%s %s 0 0 1 %s %s" % (f1(cx - rx), f1(cy), f1(rx), f1(ry), f1(cx + rx), f1(cy))
    rings = [(262, 58, 20, "#f6c99a", "#d9a171"), (226, 50, 12, "#9cc0ea", "#6f95c4"), (200, 44, 7, "#f9dcb6", "#e0b388")]
    b += circle(cx, cy, 230, "url(#rglow)")
    for front in (False,):
        g = "<g%s>" % rot
        for rx, ry, w, col, o in rings:
            g += path(ring_arc(rx, ry, front), extra=stroke(o, w + 4)) + path(ring_arc(rx, ry, front), extra=stroke(col, w))
        b += g + "</g>"
    pb = circle(cx, cy, r, "#f4bd8c")
    pg = '<g clip-path="url(#pl)">'
    for k, (yy, hh, col) in enumerate(((-70, 22, "#efae7c"), (-28, 14, "#f8cc9e"), (6, 28, "#eaa673"), (52, 18, "#f6c493"))):
        pg += '<path d="M%d %d Q%d %d %d %d L%d %d Q%d %d %d %dZ" fill="%s"%s/>' % (
            cx - r - 10, cy + yy, cx, cy + yy - 10, cx + r + 10, cy + yy, cx + r + 10, cy + yy + hh, cx, cy + yy + hh - 10, cx - r - 10, cy + yy + hh, col, rot)
    pg += path("M%s %s A%s %s 0 0 1 %s %s A%s %s 0 0 0 %s %sZ" % (f1(cx + 30), f1(cy - r), f1(r), f1(r), f1(cx + 30), f1(cy + r + 30), f1(r * 1.25), f1(r * 1.25), f1(cx + 30), f1(cy - r)), "#e39c6c", ' opacity="0.55"')
    pg += "</g>"
    b += pb + pg + circle(cx, cy, r, "none", stroke("#c98758", 4))
    b += path("M%s %s A%s %s 0 0 1 %s %s" % (f1(cx - 84), f1(cy - 30), f1(r * 0.86), f1(r * 0.86), f1(cx - 40), f1(cy - 86)), extra=stroke("#fde3c4", 6))
    g = "<g%s>" % rot
    for rx, ry, w, col, o in rings:
        g += path(ring_arc(rx, ry, True), extra=stroke(o, w + 4)) + path(ring_arc(rx, ry, True), extra=stroke(col, w))
    g += path(ring_arc(262, 58, True).replace("M", "M", 1), extra=stroke("#fde6c6", 3) + ' transform="translate(0 -6)" opacity="0.8"')
    b += g + "</g>"
    # a tiny far moon + a few twinkles in the butter sky
    b += circle(160, 96, 16, "#fff8e6", stroke("#ecd29e", 3)) + circle(156, 92, 4, "#f2e2c2")
    for x, y, s in ((90, 40, 6), (300, 70, 5), (880, 60, 7), (930, 170, 4), (260, 160, 4), (40, 200, 5)):
        b += star4(x, y, s, "#ffffff", 0.95)
    for x, y, w, h in ((180, 230, 110, 22), (900, 270, 90, 20)):
        b += wrap(cloud(x, y, w, h, "#fffaf0", "#fbe7bd", 0.9), x, w * 0.65, W)
    # low golden dunes, rock spires, palms
    far = [(8, 2, 0.6), (5, 3, 2.0), (2, 8, 1.1)]
    b += dune_band(364, far, W, H, "#f8dc98", "#f0cb80", "#e3b96e", 2.5)
    for x, h in ((80, 48), (98, 30), (820, 56), (842, 36)):
        y = ridge_y(x, 364, far, W) + 12
        b += wrap(path("M%s %s L%s %s Q%s %s %s %s L%s %sZ" % (f1(x - 9), f1(y), f1(x - 6), f1(y - h), f1(x), f1(y - h - 8), f1(x + 6), f1(y - h), f1(x + 9), f1(y)), "#ecc184", stroke("#d9a96a", 2.5)), x, 12, W)
    mid = [(10, 2, 2.2), (6, 3, 0.4), (3, 5, 1.6)]
    b += dune_band(410, mid, W, H, "#f0c56a", "#e2b057", "#c89746", 3)
    for x in (300, 380):
        y = ridge_y(x, 410, mid, W) + 14
        b += wrap(palm(x, y, 66 if x == 300 else 46, 0.75 if x == 300 else 0.6, 9, nuts="#9a6a32"), x, 46, W)
    near = [(8, 2, 0.9), (4, 4, 2.8)]
    b += dune_band(458, near, W, H, "#e8b456", "#d99f45", "#bd8836", 3)
    for x in even_xs(9, W, rng, 0.35, 50):
        y = ridge_y(x, 458, near, W) + 30 + rng.uniform(0, 34)
        b += wrap(path("M%s %s q20 -7 40 0 t40 0" % (f1(x - 40), f1(y)), extra=stroke("#f3c770", 3)), x, 44, W)
    write("levels/ring/outside.svg", svg(W, H, b, defs))


# ---------------------------------------------------------------- night: Twin-Moon Planet
def gen_night():
    W, H = W_OUT, H_OUT
    rng = random.Random(44)
    defs = grad_v("sky", [(0, "#0e1c3e"), (0.45, "#1a3262"), (0.7, "#25457a"), (1, "#2b4c80")])
    defs += glow("moon", "#fff3d0", 0.5) + glow("moon2", "#e4ecf6", 0.45) + glow("winglow", "#ffcf6a", 0.7)
    b = rect(0, 0, W, H, "url(#sky)")
    for i in range(80):
        x, y = rng.uniform(0, W), rng.uniform(8, 330)
        r = rng.choice([1.3, 1.6, 2.0, 2.0, 3.5, 5])
        col = rng.choice(["#fff6d8", "#ffffff", "#ffeeb8"])
        if r > 3:
            b += wrap(star4(x, y, r, col, rng.uniform(0.75, 1)), x, 6, W)
        else:
            b += wrap(circle(x, y, r * 0.75, col, ' opacity="%.2f"' % rng.uniform(0.5, 1)), x, 3, W)
    # twin moons: one big cream, one small silver
    mx, my = 250, 138
    b += circle(mx, my, 150, "url(#moon)") + circle(mx, my, 62, "#f6e9c4", stroke("#d8c597", 4))
    b += path("M%s %s A62 62 0 0 0 %s %s A74 74 0 0 1 %s %sZ" % (f1(mx + 26), f1(my - 56), f1(mx + 26), f1(my + 56), f1(mx + 26), f1(my - 56)), "#eadbb0")
    for cx, cy, r in ((-24, -16, 11), (8, 22, 8), (-30, 26, 6), (20, -30, 5)):
        b += circle(mx + cx, my + cy, r, "#ead9ae")
    b += path("M%s %s A50 50 0 0 1 %s %s" % (f1(mx - 46), f1(my - 12), f1(mx - 16), f1(my - 48)), extra=stroke("#fffaea", 4) + ' opacity="0.8"')
    sx, sy = 372, 74
    b += circle(sx, sy, 50, "url(#moon2)") + circle(sx, sy, 20, "#dfe6ef", stroke("#a9b6c8", 3))
    b += circle(sx - 5, sy - 4, 4, "#c9d3e0") + circle(sx + 6, sy + 6, 3, "#c9d3e0")
    for x, y, w, h in ((700, 90, 130, 24), (90, 250, 90, 18)):
        b += wrap(cloud(x, y, w, h, "#2f4f86", "#26426f", 0.85), x, w * 0.65, W)
    # dark blue dunes, huts with warm windows, palm silhouettes
    far = [(10, 2, 0.8), (6, 3, 2.3), (3, 7, 0.2)]
    b += dune_band(340, far, W, H, "#355a8f", "#2e5084", "#29497a", 2.5)
    for x in even_xs(6, W, rng, 0.25, 100):
        y = ridge_y(x, 340, far, W) + 6
        b += wrap(palm(x, y, 30, 0.4, rng.uniform(-5, 5), trunk="#28466f", fr="#28466f", flat=True), x, 28, W)
    mid = [(12, 2, 1.9), (6, 3, 0.2), (3, 6, 2.6)]
    b += dune_band(398, mid, W, H, "#284a7a", "#22416e", "#1a355c", 3)
    for x, s in ((160, 1.0), (560, 0.85), (810, 1.1)):
        y = ridge_y(x, 398, mid, W) + 14
        b += wrap(hut(x, y, s), x, 50 * s, W)
    for x, h, s, ln in ((110, 62, 0.75, -8), (620, 52, 0.65, 10), (880, 70, 0.8, 8)):
        y = ridge_y(x, 398, mid, W) + 16
        b += wrap(palm(x, y, h, s, ln, trunk="#1d3459", fr="#1d3459", flat=True), x, 44, W)
    near = [(8, 2, 2.9), (5, 4, 1.1)]
    b += dune_band(452, near, W, H, "#1f3c66", "#1a335a", "#132849", 3)
    for x in even_xs(8, W, rng, 0.35, 30):
        y = ridge_y(x, 452, near, W) + 30 + rng.uniform(0, 34)
        b += wrap(path("M%s %s q20 -7 40 0 t40 0" % (f1(x - 40), f1(y)), extra=stroke("#2a4a78", 3)), x, 44, W)
    write("levels/night/outside.svg", svg(W, H, b, defs))


# ---------------------------------------------------------------- wall (oasis mid-layer)
WALL_W, WALL_H = 1200, 540
OPENINGS = [(300, 600), (900, 1200)]
OPEN_C = [450, 1050]
PIERS = [150, 750]
WINDOWS = [(150, 300), (750, 300)]
WIN_R = 54
LAMPS = [(150, 228), (750, 228)]
CURTAIN_PIVOTS = [288, 612, 888, 1212]
PIER_HALF = 116          # pier body x 34-266 / 634-866
ARCH_CY, ARCH_RISE, ARCH_HALF = 196, 102, 188   # intrados: half-ellipse over each opening
STONE, STONE_SH, STONE_HI, STONE_O = "#c9a273", "#ad875d", "#dcbb8d", "#7d5c3e"
VOUS, VOUS_SH = "#d4ae7f", "#b8916a"
TRUNK, TRUNK_O = "#9a7a52", "#5e4630"
FROND, FROND_SH, FROND_HI, FROND_O = "#7f9b3e", "#647f30", "#9cb854", "#4a6224"
ROPE, ROPE_SH, ROPE_O = "#c99d5c", "#a07843", "#6e5030"


def intrados(x):
    """y of the arch's underside at x (None outside the arch)."""
    for c in OPEN_C:
        dx = min(abs(x - c), abs(x - c - WALL_W), abs(x - c + WALL_W))
        if dx <= ARCH_HALF:
            return ARCH_CY - ARCH_RISE * math.sqrt(max(0.0, 1 - (dx / ARCH_HALF) ** 2))
    return None


def arch_path(c, k=1.0, off=0.0):
    """Half-ellipse path over opening c (left spring -> right spring)."""
    rx, ry = ARCH_HALF * k + off, ARCH_RISE * k + off
    return "M%s %s A%s %s 0 0 1 %s %s" % (f1(c - rx), f1(ARCH_CY), f1(rx), f1(ry), f1(c + rx), f1(ARCH_CY))


def gen_wall():
    W, H = WALL_W, WALL_H
    rng = random.Random(55)
    defs = ('<radialGradient id="hole" cx="0.5" cy="0.4" r="0.62"><stop offset="0" stop-color="#2a1e17"/>'
            '<stop offset="0.75" stop-color="#352619"/><stop offset="1" stop-color="#4a3522"/></radialGradient>')
    b = ""
    # --- low sand bank + olive shrubs at the bottom of the openings (calm, fills y ~412-540)
    bank = [(6, 3, 0.5), (4, 7, 1.9), (2, 11, 0.2)]
    b += path(ridge(420, bank, W, H + 10, 6), "#d2ad74", stroke("#9c7a4c", 4))
    b += path(ridge(436, [(a, k, ph + 0.6) for a, k, ph in bank], W, H + 10, 6), "#c39e67")
    for x in even_xs(12, W, rng, 0.3, 40):
        y = ridge_y(x, 420, bank, W) + 10
        el = ""
        for k, a in enumerate((-150, -125, -100, -80, -55, -30)):
            ar = math.radians(a + rng.uniform(-6, 6))
            L = rng.uniform(22, 32) * (0.8 if k in (0, 5) else 1)
            ex, ey = x + math.cos(ar) * L, y + math.sin(ar) * L
            nx, ny = -math.sin(ar) * 4, math.cos(ar) * 4
            el += path("M%s %s Q%s %s %s %s Q%s %s %s %sZ" % (f1(x - 3), f1(y), f1((x + ex) / 2 + nx), f1((y + ey) / 2 + ny), f1(ex), f1(ey),
                                                       f1((x + ex) / 2 - nx), f1((y + ey) / 2 - ny), f1(x + 3), f1(y)),
                       "#8a9446" if k % 2 else "#a0a954", stroke("#5c6a2c", 2.5))
        el += path(blob_path(x, y + 4, 20, 8, 8, rng, 0.1), "#7c873c", stroke("#5c6a2c", 2.5))
        b += wrap(el, x, 40, W)
    b += rect(0, 470, W, 80, "#c39e67")

    # --- top band: sandstone spandrel from the rail down to y 196 with half-ellipse arch holes (even-odd, no stroke:
    #     the arch rings below give the outline)
    top = "M-20 18 L%d 18 L%d %d L-20 %dZ " % (W + 20, W + 20, ARCH_CY, ARCH_CY)
    for c in [-150] + OPEN_C:
        top += "M%s %d A%s %s 0 0 1 %s %d Z " % (f1(c - ARCH_HALF), ARCH_CY, ARCH_HALF, ARCH_RISE, f1(c + ARCH_HALF), ARCH_CY)
    b += '<path d="%s" fill="%s" fill-rule="evenodd"/>' % (top, STONE)
    b += rect(-20, 18, W + 40, 34, STONE_SH)
    for cx in PIERS:
        el = ""
        for y in (84, 124, 164):
            el += path("M%s %d L%s %d" % (f1(cx - 66), y, f1(cx + 66), y), extra=stroke(dark(STONE, 0.2), 2.2) + ' opacity="0.6"')
        el += path("M%s 86 L%s 122 M%s 126 L%s 162" % (f1(cx - 20), f1(cx - 20), f1(cx + 30), f1(cx + 30)), extra=stroke(dark(STONE, 0.2), 2.2) + ' opacity="0.5"')
        b += wrap(el, cx, 80, W)
    # --- piers (columns) with a flared plinth, round window and the glass lamp
    for cx in PIERS:
        p = rect(cx - PIER_HALF, ARCH_CY, PIER_HALF * 2, 254, STONE, stroke(STONE_O, 4))
        p += rect(cx + PIER_HALF * 0.52, ARCH_CY + 2, PIER_HALF * 0.48 - 2, 250, STONE_SH)
        p += rect(cx - PIER_HALF + 2, ARCH_CY + 2, 8, 250, STONE_HI)
        for i, y in enumerate(range(240, 440, 44)):
            if abs(y - 300) < 70:
                ln = "M%s %d L%s %d M%s %d L%s %d" % (f1(cx - PIER_HALF + 4), y, f1(cx - 72), y, f1(cx + 72), y, f1(cx + PIER_HALF - 4), y)
            else:
                ln = "M%s %d L%s %d" % (f1(cx - PIER_HALF + 4), y, f1(cx + PIER_HALF - 4), y)
            p += path(ln, extra=stroke(dark(STONE, 0.22), 2.4) + ' opacity="0.7"')
            jx = cx + (-60 if i % 2 else 50)
            if abs(y + 22 - 300) > 80:
                p += path("M%s %d L%s %d" % (f1(jx), y + 3, f1(jx), y + 41), extra=stroke(dark(STONE, 0.22), 2.4) + ' opacity="0.6"')
        # plinth
        p += path("M%s 472 L%s 428 L%s 428 L%s 472Z" % (f1(cx - PIER_HALF - 26), f1(cx - PIER_HALF - 6), f1(cx + PIER_HALF + 6), f1(cx + PIER_HALF + 26)), VOUS, stroke(STONE_O, 4))
        p += path("M%s 470 L%s 432 L%s 432 L%s 470Z" % (f1(cx + PIER_HALF * 0.55), f1(cx + PIER_HALF * 0.5), f1(cx + PIER_HALF + 4), f1(cx + PIER_HALF + 22)), VOUS_SH)
        # round window: carved stone ring, dark hole (the renderer spins the windcatcher inside)
        wy = 300
        p += circle(cx, wy, 68, VOUS, stroke(STONE_O, 4))
        for a in range(0, 360, 30):
            ar = math.radians(a + 15)
            p += path("M%s %s L%s %s" % (f1(cx + math.cos(ar) * 56), f1(wy + math.sin(ar) * 56), f1(cx + math.cos(ar) * 66), f1(wy + math.sin(ar) * 66)), extra=stroke(VOUS_SH, 2.5))
        p += path("M%s %s A66 66 0 0 0 %s %s A60 60 0 0 1 %s %sZ" % (f1(cx + 47), f1(wy + 47), f1(cx - 47), f1(wy + 47), f1(cx + 47), f1(wy + 47)), VOUS_SH)
        p += circle(cx, wy, WIN_R, "url(#hole)", stroke(STONE_O, 4))
        p += path("M%s %s A50 50 0 0 1 %s %s" % (f1(cx - 40), f1(wy - 24), f1(cx + 40), f1(wy - 24)), extra=stroke("#1c140e", 6) + ' opacity="0.55"')
        # glass lamp (OFF: pale grey glass) on a little brass bracket above the window
        lx, ly = LAMPS[PIERS.index(cx)]
        arm = "M%s %s Q%s %s %s %s" % (f1(lx - 22), f1(ly + 20), f1(lx - 20), f1(ly - 4), f1(lx), f1(ly - 16))
        p += path(arm, extra=stroke("#7a5a26", 5)) + path(arm, extra=stroke("#d6aa4a", 2.5))
        p += path("M%s %s L%s %s L%s %s L%s %sZ" % (f1(lx - 6), f1(ly - 8), f1(lx - 4), f1(ly - 14), f1(lx + 4), f1(ly - 14), f1(lx + 6), f1(ly - 8)), "#d6aa4a", stroke("#7a5a26", 2))
        p += circle(lx, ly, 10, "#d6d3cc", stroke("#8e8a82", 2.5))
        p += circle(lx - 3.5, ly - 3.5, 2.8, "#f6f4ef")
        b += wrap(p, cx, PIER_HALF + 30, W)
    # --- arch rings (voussoirs + keystone with a tiny carved sun)
    butt = lambda col, w: ' stroke="%s" stroke-width="%s" stroke-linecap="butt"' % (col, f1(w))
    for c in OPEN_C + [-150]:
        el = path(arch_path(c, 1.0, 17), extra=butt(STONE_O, 38))
        el += path(arch_path(c, 1.0, 17), extra=butt(VOUS, 30))
        el += path(arch_path(c, 1.0, 29), extra=butt(light(VOUS, 0.3), 3))
        for i in range(1, 12):
            t = math.pi * i / 12
            ix, iy = c - math.cos(t) * (ARCH_HALF + 2), ARCH_CY - math.sin(t) * (ARCH_RISE + 2)
            ox, oy = c - math.cos(t) * (ARCH_HALF + 32), ARCH_CY - math.sin(t) * (ARCH_RISE + 32)
            el += path("M%s %s L%s %s" % (f1(ix), f1(iy), f1(ox), f1(oy)), extra=stroke(VOUS_SH, 2.5))
        kx, ky = c, ARCH_CY - ARCH_RISE
        el += path("M%s %s L%s %s L%s %s L%s %sZ" % (f1(kx - 12), f1(ky + 2), f1(kx - 17), f1(ky - 38), f1(kx + 17), f1(ky - 38), f1(kx + 12), f1(ky + 2)), VOUS, stroke(STONE_O, 3.5))
        el += circle(kx, ky - 19, 6, "#e0b24e", stroke("#9a7426", 2))
        b += wrap(el, c, ARCH_HALF + 40, W)
    # --- impost (capital) blocks where the arches spring, over the ring ends
    for cx in PIERS:
        p = rect(cx - PIER_HALF - 20, ARCH_CY - 8, PIER_HALF * 2 + 40, 20, VOUS, stroke(STONE_O, 4) + ' rx="4"')
        p += rect(cx - PIER_HALF - 18, ARCH_CY + 5, PIER_HALF * 2 + 36, 5, VOUS_SH)
        b += wrap(p, cx, PIER_HALF + 30, W)

    # --- palm trunks at the opening edges (behind the hanging fronds the renderer draws at these pivots)
    for i, px in enumerate(CURTAIN_PIVOTS):
        lean = -10 if i % 2 == 0 else 10
        x0 = px + (-15 if i % 2 == 0 else 15)
        el = ""
        tpath = "M%s 470 Q%s 300 %s 92" % (f1(x0 - lean * 0.6), f1(x0 + lean * 0.8), f1(px))
        el += path(tpath, extra=stroke(TRUNK_O, 26)) + path(tpath, extra=stroke(TRUNK, 21))
        el += path("M%s 466 Q%s 300 %s 96" % (f1(x0 - lean * 0.6 + 6 * (1 if i % 2 else -1)), f1(x0 + lean * 0.8 + 6 * (1 if i % 2 else -1)), f1(px + 5 * (1 if i % 2 else -1))), extra=stroke(dark(TRUNK, 0.2), 6))
        for k in range(1, 15):
            t = k / 15
            bx = (1 - t) ** 2 * (x0 - lean * 0.6) + 2 * (1 - t) * t * (x0 + lean * 0.8) + t * t * px
            by = (1 - t) ** 2 * 470 + 2 * (1 - t) * t * 300 + t * t * 92
            el += path("M%s %s q9 5 18 0" % (f1(bx - 9), f1(by)), extra=stroke(TRUNK_O, 2.4))
        # crown cap of short fronds where the trunk meets the canopy (the long frond is the curtain sprite)
        for a, L in ((-150, 50), (-30, 50), (-120, 38), (-60, 38), (180, 44), (0, 44)):
            ar = math.radians(a)
            ex, ey = px + math.cos(ar) * L, 94 + math.sin(ar) * L + L * 0.35
            mx, my = px + math.cos(ar) * L * 0.5, 94 + math.sin(ar) * L * 0.5 - 6
            nx, ny = -math.sin(ar), math.cos(ar)
            d = "M%s 94 Q%s %s %s %s Q%s %s %s 94Z" % (f1(px), f1(mx + nx * 9), f1(my + ny * 9), f1(ex), f1(ey), f1(mx - nx * 6), f1(my - ny * 6), f1(px))
            el += path(d, FROND if a in (-150, -30, 180, 0) else FROND_SH, stroke(FROND_O, 3))
        el += circle(px, 94, 9, TRUNK, stroke(TRUNK_O, 3))
        b += wrap(el, px, 60, W)

    # --- the rail: palm-frond canopy over a braided rope at y 34-46, full width
    can = ""
    for x in range(-40, W + 41, 34):
        k = (x // 34) % 3
        y = 8 + k * 3
        can += path(blob_path(x, y, 34, 16, 8, rng, 0.12), FROND_SH if k == 1 else FROND, stroke(FROND_O, 3))
    b += rect(-5, 0, W + 10, 30, FROND_SH) + can
    for x in range(-20, W + 21, 26):
        b += path("M%s 2 Q%s 14 %s 26" % (f1(x), f1(x + 8), f1(x + 4)), extra=stroke(FROND_HI, 2.4) + ' opacity="0.8"')
    b += rect(-5, 33, W + 10, 14, ROPE) + rect(-5, 41, W + 10, 6, ROPE_SH)
    b += path("M-5 33 L%d 33 M-5 47 L%d 47" % (W + 5, W + 5), extra=' stroke="%s" stroke-width="3"' % ROPE_O)
    twist = ""
    for x in range(0, W + 1, 12):
        twist += "M%d 35 L%d 45 " % (x, x + 7)
    b += path(twist, extra=stroke(ROPE_O, 2) + ' opacity="0.7"')
    # frond tips hanging a little over the rope (period 60 so they tile)
    tips = [(10, 26, -6), (52, 18, 4), (98, 32, -2), (150, 20, 8), (196, 28, -8), (240, 16, 2)]   # period 300 => tiles
    for base_x in range(0, W, 300):
        for tx, L, tilt in tips:
            x = base_x + tx
            d = "M%s 40 Q%s %s %s %s Q%s %s %s 40Z" % (f1(x - 7), f1(x - 5 + tilt * 0.4), f1(40 + L * 0.7), f1(x + tilt), f1(40 + L), f1(x + 9 + tilt * 0.4), f1(40 + L * 0.5), f1(x + 7))
            b += path(d, FROND if (tx // 40) % 2 else FROND_SH, stroke(FROND_O, 2.5))
            b += path("M%s 42 Q%s %s %s %s" % (f1(x), f1(x + tilt * 0.3), f1(40 + L * 0.5), f1(x + tilt * 0.8), f1(40 + L * 0.85)), extra=stroke(FROND_HI, 1.4))
    write("room/wall.svg", svg(W, H, b, defs))


# ---------------------------------------------------------------- sand floor
def gen_counter():
    W, H = 600, 70
    rng = random.Random(66)
    sand, sand_sh, lip, lip_hi, o = "#e2b874", "#cfa262", "#f0d394", "#f8e6b6", "#b08144"
    b = rect(0, 0, W, H, sand)
    b += path(ridge(46, [(3, 4, 0.3), (2, 7, 1.2)], W, H, 6), sand_sh)
    # ripples
    for y in (24, 36, 56):
        ph = rng.uniform(0, 6.28)
        b += path(ridge_line(y, [(2.2, 10, ph), (1.2, 6, ph * 2)], W, 6), extra=stroke("#f2cf8e", 2.6) + ' opacity="0.85"')
        b += path(ridge_line(y + 3, [(2.2, 10, ph), (1.2, 6, ph * 2)], W, 6), extra=stroke("#c8995a", 1.6) + ' opacity="0.6"')
    # pebbles
    for x in even_xs(9, W, rng, 0.35, 15):
        y = rng.uniform(30, 62)
        r = rng.uniform(4, 7.5)
        b += wrap(ellipse(x, y, r, r * 0.7, "#b9a48a", stroke("#7c6a54", 2.4)) + ellipse(x - r * 0.3, y - r * 0.25, r * 0.35, r * 0.2, "#d9c9b0"), x, r + 3, W)
    # little shells (cream-pink scallops)
    for x in even_xs(4, W, rng, 0.3, 70):
        y = rng.uniform(34, 58)
        el = path("M%s %s Q%s %s %s %s Q%s %s %s %sZ" % (f1(x - 7), f1(y + 3), f1(x - 7), f1(y - 8), f1(x), f1(y - 8), f1(x + 7), f1(y - 8), f1(x + 7), f1(y + 3)), "#f6dccb", stroke("#b98a72", 2))
        el += path("M%s %s L%s %s M%s %s L%s %s M%s %s L%s %s" % (f1(x), f1(y + 2), f1(x), f1(y - 6), f1(x - 3.5), f1(y + 2), f1(x - 4.5), f1(y - 5), f1(x + 3.5), f1(y + 2), f1(x + 4.5), f1(y - 5)), extra=stroke("#d6a892", 1.4))
        b += wrap(el, x, 10, W)
    # sand lip on top (10 px, scalloped lower edge)
    lp = "M-20 -4 L%d -4 L%d 10 " % (W + 20, W + 20)
    for x in range(W + 20, -21, -20):
        lp += "Q%s %s %s 10 " % (f1(x + 10), f1(15 if (x // 20) % 2 else 13), x)
    b += path(lp + "Z", lip, stroke(o, 3))
    b += rect(-2, 0, W + 4, 3, lip_hi)
    # tufts of grass and tiny cacti, sitting in the sand below the lip
    for x in even_xs(6, W, rng, 0.35, 30):
        y = rng.uniform(26, 34)
        b += wrap(path("M%s %s q-3 -9 -8 -12 M%s %s q0 -10 1 -15 M%s %s q4 -8 9 -11" % (f1(x), f1(y), f1(x + 1), f1(y), f1(x + 2), f1(y)), extra=stroke("#5f7426", 4.5)) +
                  path("M%s %s q-3 -9 -8 -12 M%s %s q0 -10 1 -15 M%s %s q4 -8 9 -11" % (f1(x), f1(y), f1(x + 1), f1(y), f1(x + 2), f1(y)), extra=stroke("#93a843", 2.4)), x, 12, W)
    for x in (140, 455):
        b += wrap(cactus(x, 50, 0.85), x, 14, W)
        b += wrap(ellipse(x, 51, 12, 3, "#c79a5a"), x, 14, W)
    write("room/counter.svg", svg(W, H, b))


# ---------------------------------------------------------------- windcatcher pinwheel
def gen_fan():
    b = ""
    cols = ["#f6ecd2", "#f2b838", "#cde29a", "#f6ecd2", "#f4c552"]
    for i in range(5):
        col = cols[i]
        o = dark(col, 0.5, "#5a3a14")
        # a rounded sail-cloth blade swept like a pinwheel, wooden spar along its leading edge
        p = path("M60 60 C66 48 80 30 86 14 C88 6 76 2 66 6 C56 10 52 30 56 50Z", col, stroke(o, 4))
        p += path("M58 54 C62 40 70 22 82 10", extra=stroke(mix(col, o, 0.35), 2) + ' stroke-dasharray="4 4"')
        p += path("M62 58 C68 46 80 28 85 15", extra=stroke("#8a5e2a", 3))
        p += path("M66 9 C72 7 78 8 81 10", extra=stroke("#fffbea", 2.6))
        b += '<g transform="rotate(%d 60 60)">%s</g>' % (i * 72, p)
    b += circle(60, 60, 15, "#d9a93a", stroke("#8e6a22", 4))
    b += circle(63, 63, 8, "#c2902a") + circle(56, 55, 4, "#fff0b8")
    for a in range(0, 360, 72):
        ar = math.radians(a + 36)
        b += circle(60 + math.cos(ar) * 10, 60 + math.sin(ar) * 10, 1.8, "#8e6a22")
    write("room/fan.svg", svg(120, 120, b))


# ---------------------------------------------------------------- hanging palm frond ("curtain")
def gen_curtain():
    pts = [(60, 0), (63, 40), (58, 90), (62, 140), (57, 190), (60, 236), (56, 276)]
    def at(t):
        seg = min(int(t * (len(pts) - 1)), len(pts) - 2)
        f = t * (len(pts) - 1) - seg
        return (pts[seg][0] + (pts[seg + 1][0] - pts[seg][0]) * f, pts[seg][1] + (pts[seg + 1][1] - pts[seg][1]) * f)
    back, front = "", ""
    n = 16
    for i in range(n):
        t = 0.1 + 0.86 * i / (n - 1)
        x, y = at(t)
        for side in (-1, 1):
            L = (44 - 22 * t) * (1 if (i + (side > 0)) % 2 else 0.9)
            ang = math.radians(90 - side * (62 - 24 * t))   # leaflets droop down and out
            ex, ey = x + math.cos(ang) * L, y + math.sin(ang) * L
            mx, my = x + math.cos(ang) * L * 0.5, y + math.sin(ang) * L * 0.5
            nx, ny = -math.sin(ang), math.cos(ang)
            w = 5.5 - 2 * t
            d = "M%s %s Q%s %s %s %s Q%s %s %s %sZ" % (f1(x), f1(y), f1(mx + nx * w), f1(my + ny * w), f1(ex), f1(ey), f1(mx - nx * w), f1(my - ny * w), f1(x), f1(y))
            col = FROND if (i % 2) == (side > 0) else mix(FROND, FROND_HI, 0.45)
            leaf = path(d, col, stroke(FROND_O, 2.4)) + path("M%s %s L%s %s" % (f1(x), f1(y), f1(mx + (ex - mx) * 0.7), f1(my + (ey - my) * 0.7)), extra=stroke(FROND_SH, 1.2))
            if side > 0:
                front += leaf
            else:
                back += leaf
    b = back + front
    b += path(smooth(pts), extra=stroke("#5e4a22", 6)) + path(smooth(pts), extra=stroke("#b09a4c", 3))
    # a few dates hanging near the top on golden strands
    for sx, sy, ln in ((66, 18, 26), (72, 22, 34), (60, 24, 30)):
        b += path("M%s %s q4 %s %s %s" % (f1(sx), f1(sy), f1(ln * 0.5), f1(ln * 0.1), f1(ln)), extra=stroke("#d9b24a", 2.4))
    for dx, dy in ((66, 46), (74, 52), (70, 58), (80, 50), (63, 54), (77, 60), (72, 44)):
        b += ellipse(dx, dy, 4.2, 5.4, "#b5702c", stroke("#6e4216", 1.8)) + ellipse(dx - 1.3, dy - 2, 1.3, 1.8, "#e0a05a")
    write("room/curtain.svg", svg(120, 300, b))


# ---------------------------------------------------------------- night star-crystals (opening corner)
def gen_frost():
    defs = glow("fg", "#ffe9a0", 0.55)
    b = ""
    crystals = [(30, 26, 24, 6), (78, 14, 14, 6), (118, 20, 10, 4), (156, 10, 7, 4), (16, 74, 15, 6), (22, 118, 10, 4), (12, 156, 7, 4), (60, 54, 9, 4)]
    for x, y, r, n in crystals:
        b += circle(x, y, r * 2.1, "url(#fg)")
    for i, (x, y, r, n) in enumerate(crystals):
        d = star_n(x, y, r, n, 0.42 if n == 6 else 0.34, rot=10 * i)
        b += path(d, "#fff1b8", stroke("#d2a944", 2.5))
        b += path(star_n(x - r * 0.12, y - r * 0.12, r * 0.45, n, 0.45, rot=10 * i), "#fffbe6")
    for x, y, r in ((50, 40, 3), (98, 34, 2.5), (40, 96, 2.5), (136, 34, 2), (34, 140, 2), (84, 70, 2), (186, 16, 2.5), (14, 186, 2.5)):
        b += circle(x, y, r, "#fff6cc", ' opacity="0.9"')
    write("room/frost.svg", svg(300, 220, b, defs))


# ---------------------------------------------------------------- particles
def gen_particles():
    # golden sand sparkle dot
    write("particles/dust.svg", svg(16, 16,
        '<circle cx="8" cy="8" r="8" fill="url(#g)"/>' + star4(8, 8, 5, "#fff6c8") + '<circle cx="8" cy="8" r="1.8" fill="#ffffff"/>',
        '<radialGradient id="g"><stop offset="0" stop-color="#fff2b0" stop-opacity="0.95"/>'
        '<stop offset="0.45" stop-color="#f6cf5a" stop-opacity="0.55"/><stop offset="1" stop-color="#e8b23a" stop-opacity="0"/></radialGradient>'))
    # water droplet (fountain spray)
    write("particles/raindrop.svg", svg(10, 30,
        '<path d="M5 3 C5 3 1.5 14 1.5 20 C1.5 25 3.2 27.5 5 27.5 C6.8 27.5 8.5 25 8.5 20 C8.5 14 5 3 5 3Z" fill="#dcefff" stroke="#6f9fd4" stroke-width="1.4" stroke-linejoin="round"/>'
        '<path d="M5 12 C4 16 3.4 19 3.6 22" fill="none" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round"/>'
        '<path d="M6.6 21 C6.8 23 6.4 24.8 5.4 25.6" fill="none" stroke="#a9cbf0" stroke-width="1.2" stroke-linecap="round"/>'))
    # twinkle star (night)
    write("particles/snowflake.svg", svg(24, 24,
        '<circle cx="12" cy="12" r="12" fill="url(#g)"/>' + star4(12, 12, 10, "#fff4c4", 1.0, ' stroke="#e2bd5a" stroke-width="1.2" stroke-linejoin="round"') +
        star4(12, 12, 5, "#ffffff") + '<circle cx="12" cy="12" r="1.8" fill="#ffffff"/>',
        '<radialGradient id="g"><stop offset="0" stop-color="#fff6d0" stop-opacity="0.7"/><stop offset="1" stop-color="#fff6d0" stop-opacity="0"/></radialGradient>'))
    # spray / jet puff: pale white-blue lobes
    write("particles/steam.svg", svg(64, 64,
        '<circle cx="32" cy="38" r="24" fill="url(#g)"/><circle cx="20" cy="30" r="15" fill="url(#g)"/>'
        '<circle cx="44" cy="28" r="15" fill="url(#g)"/><circle cx="32" cy="20" r="13" fill="url(#g)"/>'
        '<path d="M14 40 C10 28 22 18 32 20 C42 16 54 26 50 40" fill="none" stroke="#a9c8e8" stroke-opacity="0.55" stroke-width="2.2" stroke-linecap="round"/>'
        '<path d="M24 24 q4 -4 9 -3" fill="none" stroke="#ffffff" stroke-opacity="0.9" stroke-width="2.4" stroke-linecap="round"/>',
        '<radialGradient id="g"><stop offset="0" stop-color="#fbfdff" stop-opacity="0.92"/>'
        '<stop offset="0.55" stop-color="#e2eefa" stop-opacity="0.55"/><stop offset="1" stop-color="#d6e6f6" stop-opacity="0"/></radialGradient>'))
    # warp / speed streak: white with a soft gold under-stroke (reads on sky, sand and night)
    pth = "M4 9 C28 3 56 13 84 7 C98 4 108 5 112 8 C116 11 111 14 106 11"
    write("particles/wind.svg", svg(120, 16,
        '<path d="%s" fill="none" stroke="url(#b)" stroke-width="5.5" stroke-linecap="round"/>'
        '<path d="%s" fill="none" stroke="url(#g)" stroke-width="3" stroke-linecap="round"/>'
        '<path d="M22 13 C42 10 58 14 74 12" fill="none" stroke="url(#g)" stroke-width="1.8" stroke-linecap="round" opacity="0.8"/>' % (pth, pth),
        '<linearGradient id="g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffffff" stop-opacity="0"/>'
        '<stop offset="0.5" stop-color="#ffffff" stop-opacity="0.95"/><stop offset="1" stop-color="#fffbea" stop-opacity="0.85"/></linearGradient>'
        '<linearGradient id="b" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#d9a73a" stop-opacity="0"/>'
        '<stop offset="0.5" stop-color="#d9a73a" stop-opacity="0.5"/><stop offset="1" stop-color="#d9a73a" stop-opacity="0.4"/></linearGradient>'))
    star = "M16 2 Q18.6 13.4 30 16 Q18.6 18.6 16 30 Q13.4 18.6 2 16 Q13.4 13.4 16 2Z"
    write("particles/sparkle.svg", svg(32, 32,
        '<circle cx="16" cy="16" r="15" fill="url(#g)"/><path d="%s" fill="#fff0a0" stroke="#c9a640" stroke-width="2" stroke-linejoin="round"/>'
        '<path d="M16 8 Q17 15 22 16 Q17 17 16 22 Q15 17 10 16 Q15 15 16 8Z" fill="#fffdf0"/>'
        '<path d="M26 4 Q26.6 6.4 29 7 Q26.6 7.6 26 10 Q25.4 7.6 23 7 Q25.4 6.4 26 4Z" fill="#fff6d0"/>' % star,
        '<radialGradient id="g"><stop offset="0" stop-color="#fff6c8" stop-opacity="0.7"/><stop offset="0.6" stop-color="#ffe9a8" stop-opacity="0.25"/>'
        '<stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient>'))
    # tiny leaf crumb
    write("particles/bit.svg", svg(16, 16,
        '<path d="M2.5 13 C2 7 6 3 13.5 2.5 C14 9 9.5 13.5 2.5 13Z" fill="#8cc23e" stroke="#4f7a22" stroke-width="1.5" stroke-linejoin="round"/>'
        '<path d="M3 12.5 L11 5" fill="none" stroke="#c6e27a" stroke-width="1.2" stroke-linecap="round"/>'))
    # small blown palm leaf (green-gold leaflet with a stem)
    write("particles/outside_leaf.svg", svg(20, 20,
        '<path d="M2.5 18 C4 10 9 4 18 2 C16 10 10 16 2.5 18Z" fill="#a9b84a" stroke="#5f7426" stroke-width="1.5" stroke-linejoin="round"/>'
        '<path d="M10 10 C13 7 16 4 18 2 C17 8 14 12 9 15Z" fill="#8f9e38"/>'
        '<path d="M2.5 18 L15 5" fill="none" stroke="#e3e08a" stroke-width="1.1" stroke-linecap="round"/>'
        '<path d="M2.5 18 L0.8 19.6" stroke="#5f7426" stroke-width="1.6" stroke-linecap="round"/>'))
    # sand-glow mote / tiny shooting star: a glowing gold head with a short fading tail (head at 16,8)
    write("particles/seed.svg", svg(24, 24,
        '<path d="M16 8 L3 20" fill="none" stroke="url(#t)" stroke-width="3.2" stroke-linecap="round"/>'
        '<circle cx="16" cy="8" r="7.5" fill="url(#g)"/>' + star4(16, 8, 5.5, "#fff6cc") + '<circle cx="16" cy="8" r="2" fill="#ffffff"/>',
        '<radialGradient id="g"><stop offset="0" stop-color="#fff4c0" stop-opacity="0.95"/><stop offset="0.5" stop-color="#f7cf62" stop-opacity="0.5"/>'
        '<stop offset="1" stop-color="#f0b840" stop-opacity="0"/></radialGradient>'
        '<linearGradient id="t" x1="16" y1="8" x2="3" y2="20" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffe9a0" stop-opacity="0.9"/>'
        '<stop offset="1" stop-color="#ffe9a0" stop-opacity="0"/></linearGradient>'))


# ---------------------------------------------------------------- palette
# music: per-zone mood label (audio.js picks its tune by zone index; kept as the same strings)
PALETTE = {
    "dune": {"tint": "#fff1c8", "tintAlpha": 0.06, "sky": "#86c3ef", "music": "warm", "banner": "#d9961c", "title": "Honey Dune Planet"},
    "mesa": {"tint": "#ffd9c2", "tintAlpha": 0.08, "sky": "#ffd8ad", "music": "soft", "banner": "#c4675a", "title": "Rosy Rock Planet"},
    "ring": {"tint": "#fff2c6", "tintAlpha": 0.06, "sky": "#fff1bf", "music": "breezy", "banner": "#4a86c8", "title": "Ringed Sand Planet"},
    "night": {"tint": "#1a2d5a", "tintAlpha": 0.2, "sky": "#1a3262", "music": "lullaby", "banner": "#3a62b0", "title": "Twin-Moon Planet"},
}


def gen_palette():
    write("levels/palette.json", json.dumps(PALETTE, indent=2) + "\n")


if __name__ == "__main__":
    gen_dune()
    gen_mesa()
    gen_ring()
    gen_night()
    gen_wall()
    gen_counter()
    gen_fan()
    gen_curtain()
    gen_frost()
    gen_particles()
    gen_palette()
    print("openings:", OPENINGS, "frond pivots x:", CURTAIN_PIVOTS, "y 98")
    print("windows:", WINDOWS, "r", WIN_R, "lamps:", LAMPS, "r 10")
