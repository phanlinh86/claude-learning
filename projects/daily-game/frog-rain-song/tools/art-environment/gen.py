#!/usr/bin/env python3
"""Environment art generator for Plink's Rain Song (a rainy cottage garden).

Writes 100 % original SVGs into game/assets/default/ (contract: docs/DESIGN.md §3-4):
  levels/<zone>/sky.svg    960x540  opaque, tileable        (gate, pond, patch, night)
  levels/<zone>/far.svg   1200x540  transparent, tileable   fences, hedges, shed, trees, washing line
  levels/<zone>/mid.svg   1200x540  transparent, tileable   tall flowers, reeds, ferns, wet bank
  levels/<zone>/water.svg  600x60   semi-transparent, tileable, surface line at y 8
  levels/palette.json     tint / tintAlpha / banner / title / music / sky per zone
  windsock.svg             160x64   hoop pivot (10,32), points to +x
  platforms/*.svg          pad, stone, bed, bucket, mush, pot, potTall (walk line at topY)
  particles/*.svg          raindrop, drop, leaf, petal, sparkle, firefly, wind, mist

Run:  python3 tools/art-environment/gen.py
Deterministic (fixed seeds), standard library only.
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


def dark(c, f=0.32, base="#1d2b2a"):
    """Darker shade of the fill (outlines / shadows); never pure black."""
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
    print("wrote %-32s %6d bytes" % (rel, len(text)))


def wrap(el, x, half, W):
    """el (drawn around x) plus copies shifted by ±W when it crosses a tile edge -> seamless tiling."""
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


def path(d, fill, extra=""):
    return '<path d="%s" fill="%s"%s/>' % (d, fill, extra)


def stroke(c, w=4):
    return ' stroke="%s" stroke-width="%s" stroke-linejoin="round" stroke-linecap="round"' % (c, f1(w))


def line(x1, y1, x2, y2, c, w, extra=""):
    return '<path d="M%s %s L%s %s" fill="none"%s%s/>' % (f1(x1), f1(y1), f1(x2), f1(y2), stroke(c, w), extra)


def ridge(y0, waves, W, bottom, step=8):
    """Closed path of a periodic hill line; integer wave counts k => tiles horizontally."""
    d = ""
    for i in range(0, W + step, step):
        x = min(i, W)
        y = y0 + sum(a * math.sin(2 * math.pi * k * x / W + ph) for a, k, ph in waves)
        d += ("M" if i == 0 else "L") + "%s %s " % (f1(x), f1(y))
    return d + "L%d %d L0 %d Z" % (W, bottom, bottom)


def ridge_y(x, y0, waves, W):
    return y0 + sum(a * math.sin(2 * math.pi * k * x / W + ph) for a, k, ph in waves)


def cloud(cx, cy, w, h, fill, rng, shade=None):
    """Puffy storybook cloud: a flat-bottom row of overlapping circles."""
    out = ""
    n = max(3, int(w / (h * 0.8)))
    puffs = []
    for i in range(n):
        t = (i + 0.5) / n
        px = cx - w / 2 + t * w
        r = h * (0.45 + 0.55 * math.sin(math.pi * t)) * rng.uniform(0.85, 1.1)
        puffs.append((px, cy - r * 0.45, r))
    if shade:
        out += ellipse(cx, cy + h * 0.12, w * 0.55, h * 0.28, shade)
    for px, py, r in puffs:
        out += circle(px, py, r, fill)
    out += ellipse(cx, cy, w * 0.55, h * 0.3, fill)
    return out


# ---------------------------------------------------------------- zone palettes
Z = {
    "gate": dict(
        sky=["#8c9fb5", "#aebdcc", "#cdd6de"], cloud="#e3e8ee", cloudShade="#bcc6d2",
        hill1="#9fb2b3", hill2="#8ea69f", far="#86a091", farDark="#728c80", farLight="#a3b8aa",
        fence="#b9c0bd", wood="#9d9a92", bank="#7c9c7c", midG="#6c946f", midG2="#5d8462",
        midBank="#5d8a62", flower="#b49cc9", flower2="#d0aac4", water="#5fb7bf", waterDeep="#3f8f9f",
        glint="#e9fbfb"),
    "pond": dict(
        sky=["#98c1dc", "#bad8e9", "#e0eef3"], cloud="#f3f8fa", cloudShade="#cfe0ea",
        hill1="#a6c4bd", hill2="#93b7a6", far="#83aa92", farDark="#6c9580", farLight="#a6c7b1",
        fence="#c3ccc8", wood="#a29f96", bank="#78a07a", midG="#679a6b", midG2="#578a5f",
        midBank="#5a8e62", flower="#a9b8e0", flower2="#e0b3cf", water="#4fb9bd", waterDeep="#2f93a0",
        glint="#f0ffff"),
    "patch": dict(
        sky=["#a690b8", "#d8a6b8", "#f3c9ad"], cloud="#f7d6cc", cloudShade="#e4adb3",
        hill1="#b7a2a8", hill2="#a3979a", far="#8f9690", farDark="#7b8480", farLight="#aaaea4",
        fence="#c8bab5", wood="#a8948a", bank="#7f9277", midG="#6f8f6c", midG2="#5f7f60",
        midBank="#62805f", flower="#c4a0c8", flower2="#d9b2bd", water="#6fb0b4", waterDeep="#4d8a98",
        glint="#fff0e6", pumpkin="#b9998a", pumpkinDark="#9c8076", sunPetal="#cdb98c", sunCore="#8d7462"),
    "night": dict(
        sky=["#18204a", "#26346a", "#3b4c86"], cloud="#4a5a92", cloudShade="#36457a",
        hill1="#2c3d6a", hill2="#26385c", far="#28425a", farDark="#1f364c", farLight="#355571",
        fence="#43567a", wood="#3e4c6c", bank="#25405a", midG="#2f5466", midG2="#284a5a",
        midBank="#24435a", flower="#6f6fae", flower2="#8a74a8", water="#2c4f86", waterDeep="#1d3668",
        glint="#dfe8ff", window="#ffd98a", windowGlow="#ffe7b0"),
}
ZONES = ["gate", "pond", "patch", "night"]


# ---------------------------------------------------------------- sky (960x540, opaque)
def sky(zone):
    W, H = 960, 540
    P = Z[zone]
    rng = random.Random("sky" + zone)
    defs = ('<linearGradient id="g" x1="0" y1="0" x2="0" y2="1">'
            '<stop offset="0" stop-color="%s"/><stop offset="0.55" stop-color="%s"/>'
            '<stop offset="1" stop-color="%s"/></linearGradient>' % tuple(P["sky"]))
    b = rect(0, 0, W, H, "url(#g)")

    if zone == "night":
        # stars (small 4-point twinkles + dots), upper sky only
        for i in range(46):
            x, y = rng.uniform(0, W), rng.uniform(12, 250)
            r = rng.uniform(1.0, 2.2)
            if i % 6 == 0:
                s = r * 2.6
                el = path("M%s %s Q%s %s %s %s Q%s %s %s %s Q%s %s %s %s Q%s %s %s %sZ" % (
                    f1(x), f1(y - s), f1(x), f1(y), f1(x + s), f1(y), f1(x), f1(y), f1(x), f1(y + s),
                    f1(x), f1(y), f1(x - s), f1(y), f1(x), f1(y), f1(x), f1(y - s)), "#fff6d8", ' opacity="0.9"')
                b += wrap(el, x, s, W)
            else:
                b += wrap(circle(x, y, r, "#e8ecff", ' opacity="%.2f"' % rng.uniform(0.45, 0.9)), x, r, W)
        # moon with soft halo rings (no blur filter needed)
        mx, my = 700, 110
        for r, a in ((110, 0.06), (80, 0.09), (58, 0.13)):
            b += circle(mx, my, r, "#c9d4ff", ' opacity="%s"' % a)
        b += circle(mx, my, 38, "#f6f0d6")
        b += circle(mx - 10, my - 8, 7, "#e6dfc2") + circle(mx + 12, my + 10, 5, "#e6dfc2") + circle(mx + 6, my - 16, 4, "#e6dfc2")
        # thin clouds passing in front of the moon
        b += cloud(mx + 40, my + 34, 190, 26, P["cloud"], rng) .replace('fill="%s"' % P["cloud"], 'fill="%s" opacity="0.75"' % P["cloud"])
        for cx, cy, w, h in ((180, 150, 240, 34), (430, 70, 170, 24), (900, 200, 220, 30)):
            b += wrap(cloud(cx, cy, w, h, P["cloud"], rng).replace('fill="%s"' % P["cloud"], 'fill="%s" opacity="0.55"' % P["cloud"]), cx, w * 0.6, W)
    elif zone == "patch":
        # low warm sun glow (soft, pinkish, well above the play band) + streaky sunset clouds
        sx, sy = 300, 300
        for r, a in ((230, 0.10), (160, 0.14), (105, 0.2)):
            b += ellipse(sx, sy, r * 1.3, r, "#ffe6c8", ' opacity="%s"' % a)
        b += circle(sx, sy, 46, "#ffe8cf", ' opacity="0.85"')
        for cx, cy, w, h in ((120, 90, 300, 40), (560, 150, 360, 46), (860, 70, 260, 34), (420, 230, 260, 26), (760, 250, 300, 30)):
            b += wrap(cloud(cx, cy, w, h, P["cloud"], rng, P["cloudShade"]), cx, w * 0.62, W)
        # streaks of light along the horizon
        for y, a in ((282, 0.25), (300, 0.18)):
            b += rect(0, y, W, 6, "#ffd9c0", ' opacity="%s"' % a)
    else:
        if zone == "pond":
            # faint rainbow (concentric arcs, low opacity, fully inside the tile)
            cx, cy = 520, 420
            cols = ["#f3a6a6", "#f6c99a", "#f2e6a0", "#a9dca6", "#9cc6ec", "#b9a6e0"]
            for i, c in enumerate(cols):
                r = 330 - i * 11
                b += '<path d="M%s %s A%s %s 0 0 1 %s %s" fill="none" stroke="%s" stroke-width="12" opacity="0.28"/>' % (
                    f1(cx - r), cy, r, r, f1(cx + r), cy, c)
        n = 5 if zone == "gate" else 6
        for i in range(n):
            cx = (i + 0.5) * W / n + rng.uniform(-40, 40)
            cy = rng.uniform(50, 230)
            w, h = rng.uniform(200, 320), rng.uniform(34, 52)
            b += wrap(cloud(cx, cy, w, h, P["cloud"], rng, P["cloudShade"]), cx, w * 0.62, W)
        if zone == "gate":
            # a heavier grey drizzle bank across the top
            b += path(ridge(26, [(8, 3, 0.4), (5, 7, 1.1)], W, 0), P["cloudShade"], ' opacity="0.55"')

    # distant hills (tileable ridges)
    b += path(ridge(318, [(14, 2, 0.3), (8, 5, 1.7)], W, H), P["hill1"])
    if zone in ("gate", "night"):
        # far-away cottage on the hill: roof, chimney (night: glowing windows)
        cx, base = 620, ridge_y(620, 318, [(14, 2, 0.3), (8, 5, 1.7)], W) + 6
        wall = mix(P["hill2"], "#ffffff", 0.18) if zone == "gate" else "#34446e"
        roof = mix(P["hill2"], "#5b6170", 0.35) if zone == "gate" else "#222c52"
        c = rect(cx - 46, base - 40, 92, 42, wall)
        c += rect(cx + 18, base - 84, 14, 30, roof)
        c += path("M%s %s L%s %s L%s %s Z" % (f1(cx - 58), f1(base - 38), f1(cx), f1(base - 78), f1(cx + 58), f1(base - 38)), roof)
        if zone == "night":
            for wx in (cx - 30, cx + 12):
                c += circle(wx + 9, base - 20, 22, P["windowGlow"], ' opacity="0.22"')
                c += rect(wx, base - 30, 18, 16, P["window"])
                c += rect(wx + 8, base - 30, 2, 16, "#c99a5a")
            c += rect(cx - 8, base - 26, 14, 26, "#1d2648")
            # a second, smaller cottage further away
            c2x = 120
            b2 = ridge_y(c2x, 318, [(14, 2, 0.3), (8, 5, 1.7)], W) + 4
            c += rect(c2x - 26, b2 - 22, 52, 24, "#2f3e66")
            c += path("M%s %s L%s %s L%s %s Z" % (f1(c2x - 32), f1(b2 - 20), f1(c2x), f1(b2 - 44), f1(c2x + 32), f1(b2 - 20)), "#202a50")
            c += circle(c2x, b2 - 11, 13, P["windowGlow"], ' opacity="0.22"') + rect(c2x - 6, b2 - 16, 12, 10, P["window"])
        else:
            c += rect(cx - 30, base - 30, 16, 14, mix(wall, "#6a7a88", 0.3))
            c += rect(cx + 14, base - 30, 16, 14, mix(wall, "#6a7a88", 0.3))
            c += rect(cx - 7, base - 26, 14, 26, mix(roof, wall, 0.3))
            # chimney smoke puffs
            for i, (dx, dy, r) in enumerate(((2, -94, 8), (10, -108, 10), (22, -124, 12))):
                c += circle(cx + 25 + dx, base + dy, r, P["cloud"], ' opacity="%.2f"' % (0.7 - i * 0.15))
        b += c
    b += path(ridge(352, [(10, 3, 2.1), (6, 7, 0.4)], W, H), P["hill2"])
    # misty horizon band so the far layer sits in air
    b += rect(0, 340, W, 200, P["sky"][2], ' opacity="0.25"')
    if zone == "gate":
        # drizzle hatch in the sky (very faint, tileable as it is a pattern of short strokes)
        for i in range(70):
            x, y = rng.uniform(0, W), rng.uniform(0, 300)
            b += wrap(line(x, y, x - 3, y + 14, "#ffffff", 1.2, ' opacity="0.25"'), x, 4, W)
    return svg(W, H, b, defs)


# ---------------------------------------------------------------- far layer (1200x540)
def tree(x, base, h, P, rng, kind="round"):
    trunk = mix(P["wood"], P["farDark"], 0.4)
    s = rect(x - 6, base - h * 0.45, 12, h * 0.45 + 4, trunk)
    if kind == "round":
        for dx, dy, r in ((-h * 0.18, -h * 0.55, h * 0.26), (h * 0.18, -h * 0.58, h * 0.24), (0, -h * 0.78, h * 0.27)):
            s += circle(x + dx, base + dy + 6, r, P["farDark"])
        for dx, dy, r in ((-h * 0.16, -h * 0.6, h * 0.22), (h * 0.16, -h * 0.62, h * 0.2), (0, -h * 0.82, h * 0.23)):
            s += circle(x + dx, base + dy, r, P["far"])
        s += circle(x - h * 0.08, base - h * 0.9, h * 0.08, P["farLight"])
    else:  # weeping willow (pond): domed crown + drooping curved fronds
        top = base - h
        s += circle(x, top + h * 0.3, h * 0.3, P["farDark"])
        s += circle(x - h * 0.2, top + h * 0.38, h * 0.22, P["farDark"])
        s += circle(x + h * 0.2, top + h * 0.38, h * 0.22, P["farDark"])
        for i in range(13):
            t = i / 12
            ax = x - h * 0.4 + t * h * 0.8
            ay = top + h * 0.3 + h * 0.18 * math.sin(math.pi * t) * -0.6
            L = h * (0.45 + 0.25 * math.sin(math.pi * t)) * rng.uniform(0.85, 1.05)
            bend = (t - 0.5) * 26
            col = P["farDark"] if i % 2 else P["far"]
            s += path("M%s %s Q%s %s %s %s Q%s %s %s %s Z" % (
                f1(ax - 9), f1(ay), f1(ax - 8 + bend), f1(ay + L * 0.6), f1(ax + bend * 1.3), f1(ay + L),
                f1(ax + 9 + bend), f1(ay + L * 0.6), f1(ax + 9), f1(ay)), col)
        s += circle(x, top + h * 0.26, h * 0.24, P["far"])
        s += ellipse(x - h * 0.08, top + h * 0.14, h * 0.12, h * 0.05, P["farLight"])
    return s


def far(zone):
    W, H = 1200, 540
    P = Z[zone]
    rng = random.Random("far" + zone)
    b = ""
    # back trees
    tree_kind = "willow" if zone == "pond" else "round"
    for x, h in ((140, 190), (520, 170), (930, 210)):
        x += rng.uniform(-20, 20)
        b += wrap(tree(x, 410, h, P, rng, tree_kind if x > 400 else "round"), x, h * 0.5, W)

    # building: shed (gate, patch), greenhouse (pond), cottage-wall shed with lit window (night)
    sx = 700
    if zone == "pond":
        gl = mix(P["farLight"], "#ffffff", 0.35)
        frame = mix(P["fence"], "#ffffff", 0.2)
        s = rect(sx - 80, 330, 160, 80, gl, ' opacity="0.85"')
        s += path("M%d 330 L%d 290 L%d 290 L%d 330 Z" % (sx - 80, sx - 40, sx + 40, sx + 80), gl, ' opacity="0.85"')
        for i in range(5):
            s += rect(sx - 80 + i * 40 - 2, 330, 4, 80, frame)
        s += rect(sx - 80, 328, 160, 4, frame) + rect(sx - 80, 368, 160, 3, frame)
        s += path("M%d 330 L%d 290 L%d 290 L%d 330" % (sx - 80, sx - 40, sx + 40, sx + 80), "none", stroke(frame, 4))
        b += s
    else:
        wall = mix(P["wood"], P["far"], 0.35)
        roof = dark(P["farDark"], 0.25)
        s = rect(sx - 60, 320, 120, 90, wall)
        for i in range(1, 6):
            s += rect(sx - 60 + i * 20, 320, 2, 90, dark(wall, 0.12))
        s += path("M%d 324 L%d 282 L%d 324 Z" % (sx - 72, sx, sx + 72), roof)
        s += rect(sx - 18, 352, 30, 58, dark(wall, 0.2))
        if zone == "night":
            s += circle(sx + 38, 350, 26, P["windowGlow"], ' opacity="0.25"')
            s += rect(sx + 28, 338, 22, 20, P["window"]) + rect(sx + 38, 338, 2, 20, dark(wall, 0.2))
        else:
            s += rect(sx + 26, 338, 22, 20, mix(P["sky"][2], wall, 0.4))
        b += s

    # washing line (gate/patch): posts + cloths in soft pastels (no yellow / red-orange)
    if zone in ("gate", "patch"):
        x0, x1 = 860, 1080
        post = mix(P["wood"], P["far"], 0.2)
        b += rect(x0 - 3, 290, 6, 120, post) + rect(x1 - 3, 290, 6, 120, post)
        b += '<path d="M%d 296 Q%d 320 %d 296" fill="none" stroke="%s" stroke-width="2"/>' % (x0, (x0 + x1) // 2, x1, light(P["fence"], 0.2))
        cloths = ["#c9d6e6", "#d8c4dc", "#bcd8cc", "#e6dcd0"]
        for i, c in enumerate(cloths):
            t = (i + 0.7) / 4.6
            cx = x0 + t * (x1 - x0)
            cy = 296 + 24 * 4 * t * (1 - t) * 0.95
            c = mix(c, P["far"], 0.3)
            w, h = (34, 40) if i % 2 == 0 else (26, 30)
            b += path("M%s %s L%s %s L%s %s L%s %s Z" % (f1(cx - w / 2), f1(cy), f1(cx + w / 2), f1(cy),
                                                     f1(cx + w / 2 - 2), f1(cy + h), f1(cx - w / 2 + 2), f1(cy + h)), c)
            b += rect(cx - 4, cy - 3, 3, 7, dark(c, 0.3)) + rect(cx + 2, cy - 3, 3, 7, dark(c, 0.3))

    # hedge band (periodic circles, step divides 1200)
    hy = 392
    for i in range(0, 1200, 40):
        r = 30 + 8 * math.sin(i / 1200 * 2 * math.pi * 4) + 5 * math.sin(i / 1200 * 2 * math.pi * 9 + 1)
        b += wrap(circle(i + 20, hy - r * 0.2, r, P["farDark"]), i + 20, r, W)
    for i in range(0, 1200, 40):
        r = 22 + 6 * math.sin(i / 1200 * 2 * math.pi * 6 + 2)
        b += wrap(circle(i + 4, hy - r * 0.1 + 8, r, P["far"]), i + 4, r, W)

    # picket fence (gate, patch, night); low post-and-rail fence (pond)
    fence = mix(P["fence"], P["far"], 0.35)
    if zone == "pond":
        b += rect(0, 382, W, 5, fence) + rect(0, 398, W, 5, fence)
        for i in range(0, 1200, 100):
            b += rect(i + 46, 372, 8, 46, dark(fence, 0.12))
    else:
        b += rect(0, 378, W, 6, dark(fence, 0.12)) + rect(0, 400, W, 6, dark(fence, 0.12))
        for i in range(0, 1200, 30):
            x = i + 15
            b += path("M%d 412 L%d 370 L%d 362 L%d 370 L%d 412 Z" % (x - 6, x - 6, x, x + 6, x + 6), fence)

    # pumpkins (patch only, far layer, desaturated and small, sitting on the bank)
    if zone == "patch":
        for x in (90, 300, 470, 640, 1010, 1130):
            r = rng.uniform(12, 18)
            pk = path("M%s %s C%s %s %s %s %s %s C%s %s %s %s %s %s Z" % (
                f1(x), f1(424 - r * 1.5), f1(x + r * 1.6), f1(424 - r * 1.6), f1(x + r * 1.6), f1(424), f1(x), f1(424),
                f1(x - r * 1.6), f1(424), f1(x - r * 1.6), f1(424 - r * 1.6), f1(x), f1(424 - r * 1.5)), P["pumpkin"])
            pk += path("M%s %s Q%s %s %s %s" % (f1(x), f1(424 - r * 1.45), f1(x - r * 0.4), f1(424 - r * 0.7), f1(x), f1(424)),
                       "none", stroke(P["pumpkinDark"], 2))
            pk += rect(x - 1.5, 424 - r * 1.5 - 6, 3, 7, "#7d8a6a")
            b += wrap(pk, x, r * 1.6, W)

    # grassy bank (y 410-540, filled)
    b += path(ridge(414, [(6, 3, 0.5), (4, 8, 2.0)], W, H), P["bank"])
    b += path(ridge(436, [(4, 5, 1.0), (3, 11, 0.2)], W, H), dark(P["bank"], 0.08))
    return svg(W, H, b)


# ---------------------------------------------------------------- mid layer (1200x540)
def foxglove(x, base, h, P, rng):
    stem = P["midG2"]
    s = line(x, base, x + 3, base - h, stem, 4)
    s += path("M%s %s Q%s %s %s %s Q%s %s %s %s Z" % (f1(x), f1(base), f1(x - 26), f1(base - 18), f1(x - 18), f1(base - 34),
                                                f1(x - 6), f1(base - 24), f1(x), f1(base)), P["midG"])
    s += path("M%s %s Q%s %s %s %s Q%s %s %s %s Z" % (f1(x), f1(base), f1(x + 24), f1(base - 14), f1(x + 20), f1(base - 30),
                                                f1(x + 6), f1(base - 22), f1(x), f1(base)), P["midG"])
    n = int(h / 15)
    for i in range(n):
        t = i / n
        by = base - h * 0.35 - t * h * 0.62
        bx = x + 3 * t + (5 if i % 2 else -5)
        r = 8.5 * (1 - t * 0.55)
        col = P["flower"] if i % 3 else P["flower2"]
        s += ellipse(bx, by, r * 0.85, r, col)
        s += circle(bx + (2 if i % 2 else -2), by + r * 0.4, r * 0.3, dark(col, 0.25))
    return s


def fern(x, base, size, P, rng, col=None):
    col = col or P["midG"]
    s = ""
    for a in (-70, -45, -20, 5, 30, 55, 80):
        ang = math.radians(a - 90)
        L = size * (1 - abs(a) / 160)
        ex, ey = x + math.cos(ang) * L, base + math.sin(ang) * L
        cx, cy = x + math.cos(ang) * L * 0.5 - a * 0.25, base + math.sin(ang) * L * 0.5 - 10
        s += path("M%s %s Q%s %s %s %s" % (f1(x), f1(base), f1(cx), f1(cy), f1(ex), f1(ey)), "none", stroke(col, 7))
        s += path("M%s %s Q%s %s %s %s" % (f1(x), f1(base), f1(cx), f1(cy), f1(ex), f1(ey)), "none", stroke(light(col, 0.12), 2.5))
    return s


def reed(x, base, h, P, rng, cattail=True):
    s = ""
    for dx, lean, hh in ((-8, -18, 0.75), (6, 14, 0.85), (0, rng.uniform(-6, 6), 1.0)):
        tx = x + dx + lean
        s += path("M%s %s Q%s %s %s %s L%s %s Q%s %s %s %s Z" % (
            f1(x + dx - 4), f1(base), f1(x + dx - 2), f1(base - h * hh * 0.5), f1(tx), f1(base - h * hh),
            f1(tx + 1), f1(base - h * hh + 2), f1(x + dx + 2), f1(base - h * hh * 0.5), f1(x + dx + 4), f1(base)),
            P["midG2"] if dx else P["midG"])
    if cattail:
        cx = x + 2
        s += line(cx, base, cx + 4, base - h * 1.08, dark(P["midG2"], 0.15), 3)
        ct = mix("#8a6a52", P["midG2"], 0.25)
        s += '<rect x="%s" y="%s" width="12" height="38" rx="6" fill="%s"/>' % (f1(cx - 3), f1(base - h * 0.95), ct)
        s += rect(cx - 2, base - h * 0.95 + 6, 3, 22, light(ct, 0.15))
    return s


def sunflower(x, base, h, P, rng):
    """Dusty, desaturated sunflower; head well above the play band."""
    s = line(x, base, x - 4, base - h, P["midG2"], 6)
    for sy, sd in ((base - h * 0.35, 1), (base - h * 0.6, -1)):
        s += path("M%s %s Q%s %s %s %s Q%s %s %s %s Z" % (f1(x - 2), f1(sy), f1(x + sd * 30), f1(sy - 20),
                                                    f1(x + sd * 40), f1(sy - 4), f1(x + sd * 20), f1(sy + 6), f1(x - 2), f1(sy)), P["midG"])
    hx_, hy = x - 4, base - h
    for i in range(14):
        a = 2 * math.pi * i / 14
        px, py = hx_ + math.cos(a) * 20, hy + math.sin(a) * 20
        s += ellipse(px, py, 9, 4.5, P["sunPetal"], ' transform="rotate(%s %s %s)"' % (f1(math.degrees(a)), f1(px), f1(py)))
    s += circle(hx_, hy, 14, P["sunCore"])
    s += circle(hx_ - 4, hy - 4, 4, light(P["sunCore"], 0.2))
    return s


def tuft(x, base, P, col, h=22):
    s = ""
    for dx, lean in ((-6, -8), (-2, -3), (2, 4), (6, 9)):
        s += path("M%s %s Q%s %s %s %s L%s %s Q%s %s %s %s Z" % (
            f1(x + dx - 2.5), f1(base), f1(x + dx), f1(base - h * 0.5), f1(x + dx + lean), f1(base - h),
            f1(x + dx + lean + 1), f1(base - h + 1), f1(x + dx + 1), f1(base - h * 0.5), f1(x + dx + 2.5), f1(base)), col)
    return s


def mid(zone):
    W, H = 1200, 540
    P = Z[zone]
    rng = random.Random("mid" + zone)
    b = ""
    bankY = 466
    plants = []
    if zone == "gate":
        for x in (60, 330, 610, 870, 1110):
            plants.append(("fox", x + rng.uniform(-20, 20), rng.uniform(140, 175)))
        for x in (190, 470, 740, 1000):
            plants.append(("fern", x + rng.uniform(-20, 20), rng.uniform(70, 90)))
    elif zone == "pond":
        for x in (40, 150, 420, 520, 790, 900, 1150):
            plants.append(("reed", x + rng.uniform(-15, 15), rng.uniform(120, 160)))
        for x in (270, 650, 1030):
            plants.append(("fern", x, rng.uniform(60, 80)))
    elif zone == "patch":
        for x in (110, 560, 960):
            plants.append(("sun", x + rng.uniform(-20, 20), rng.uniform(230, 260)))
        for x in (300, 760, 1140):
            plants.append(("fox", x, rng.uniform(120, 150)))
        for x in (20, 430, 680, 850):
            plants.append(("fern", x, rng.uniform(60, 80)))
    else:
        for x in (90, 520, 930):
            plants.append(("fox", x, rng.uniform(130, 160)))
        for x in (300, 700, 1090):
            plants.append(("reed", x, rng.uniform(120, 150)))
        for x in (200, 410, 810, 1010):
            plants.append(("fern", x, rng.uniform(60, 80)))
    order = {"sun": 0, "reed": 1, "fox": 2, "fern": 3}
    plants.sort(key=lambda p: order[p[0]])
    for kind, x, h in plants:
        if kind == "fox":
            el, half = foxglove(x, bankY + 6, h, P, rng), 34
        elif kind == "fern":
            el, half = fern(x, bankY + 8, h, P, rng), h
        elif kind == "reed":
            el, half = reed(x, bankY + 8, h, P, rng, cattail=True), 40
        else:
            el, half = sunflower(x, bankY + 8, h, P, rng), 50
        b += wrap(el, x, half, W)
    # wet grass bank
    b += path(ridge(bankY, [(5, 4, 0.2), (3, 9, 1.3)], W, H), P["midBank"])
    b += path(ridge(bankY + 3, [(5, 4, 0.2), (3, 9, 1.3)], W, bankY + 9), light(P["midBank"], 0.12), ' opacity="0.6"')
    for i in range(0, 1200, 60):
        x = i + 30 + 12 * math.sin(i)
        b += wrap(tuft(x, ridge_y(x, bankY, [(5, 4, 0.2), (3, 9, 1.3)], W) + 4, P, P["midG"], 18 + 6 * math.sin(i * 0.37)), x, 16, W)
    # little pebbles / wildflower dots on the bank (soft, no yellow)
    for i in range(0, 1200, 75):
        x = i + 20
        y = ridge_y(x, bankY, [(5, 4, 0.2), (3, 9, 1.3)], W) + 14
        b += wrap(ellipse(x, y, 7, 4, mix(P["midBank"], "#d8d8d0", 0.35)), x, 8, W)
    return svg(W, H, b)


# ---------------------------------------------------------------- water (600x60)
def water(zone):
    W, H = 600, 60
    P = Z[zone]
    rng = random.Random("water" + zone)
    defs = ('<linearGradient id="w" x1="0" y1="0" x2="0" y2="1">'
            '<stop offset="0" stop-color="%s" stop-opacity="0.40"/>'
            '<stop offset="0.45" stop-color="%s" stop-opacity="0.72"/>'
            '<stop offset="1" stop-color="%s" stop-opacity="0.92"/></linearGradient>' % (P["water"], P["water"], P["waterDeep"]))
    surf = [(1.6, 3, 0.0), (0.8, 7, 1.0)]
    b = path(ridge(8, surf, W, H, step=6), "url(#w)")
    # surface glint line (tileable wavy stroke)
    d = ""
    for i in range(0, W + 6, 6):
        x = min(i, W)
        d += ("M" if i == 0 else "L") + "%s %s " % (f1(x), f1(ridge_y(x, 8, surf, W)))
    b += '<path d="%s" fill="none" stroke="%s" stroke-width="2.5" opacity="0.9"/>' % (d, P["glint"])
    # ripple dashes (wrapped)
    for i in range(11):
        x = i * W / 11 + rng.uniform(0, 30)
        y = rng.uniform(18, 50)
        w = rng.uniform(18, 40)
        el = '<path d="M%s %s Q%s %s %s %s" fill="none" stroke="%s" stroke-width="2" stroke-linecap="round" opacity="%.2f"/>' % (
            f1(x - w / 2), f1(y), f1(x), f1(y - 3), f1(x + w / 2), f1(y), P["glint"], 0.5 - y / 150)
        b += wrap(el, x, w / 2 + 2, W)
    if zone == "night":
        for x, y, w in ((90, 20, 26), (130, 28, 14), (390, 22, 30), (430, 32, 12)):
            b += wrap(rect(x - w / 2, y, w, 2.5, "#f6f0d6", ' opacity="0.75" rx="1.2"'), x, w / 2, W)
    if zone == "patch":
        b += rect(0, 10, W, 8, "#ffd2b8", ' opacity="0.18"')
    return svg(W, H, b, defs)


# ---------------------------------------------------------------- platforms
O = 4  # outline width


def plat_pad():
    W, H, top = 150, 40, 12
    g, gd, gl = "#5fae4e", "#3f7f39", "#86c96a"
    # side lip under the top face (pad seen slightly from the side), then the top face
    b = path("M5 17 Q4 30 40 31 L110 31 Q146 30 145 17 Z", gd)
    # submerged stem + shadow under the pad
    b += path("M70 30 Q72 38 74 40 L80 40 Q78 36 80 30 Z", dark(gd, 0.2))
    top_face = ("M6 16 Q4 12 16 12 L126 12 L133 18 L138 12.5 Q146 13 144 16 "
                "Q142 25 112 26 L38 26 Q8 25 6 16 Z")
    b += path(top_face, g, stroke(gd, O))
    # veins
    for x2 in (24, 46, 104, 126):
        b += line(75, 21, x2, 15 if x2 < 60 or x2 > 90 else 14, gl, 2, ' opacity="0.7"')
    b += line(75, 21, 75, 25, gl, 2, ' opacity="0.7"')
    b += path("M18 16 Q30 14 44 14.5", "none", stroke(light(g, 0.45), 3))
    # small pink water-lily at the back edge
    fx, fy = 112, 12
    pk, pkd = "#f4a7c8", "#c9729a"
    for dx, h, w in ((-8, 9, 5), (8, 9, 5), (0, 12, 5)):
        b += path("M%s %s Q%s %s %s %s Q%s %s %s %s Z" % (f1(fx + dx * 0.4), fy + 1, f1(fx + dx - w), f1(fy - h * 0.6),
                                                    f1(fx + dx), f1(fy - h), f1(fx + dx + w), f1(fy - h * 0.6), f1(fx + dx * 0.4), fy + 1), pk, stroke(pkd, 2))
    b += circle(fx, fy - 3, 2.5, "#ffe9a8")
    return svg(W, H, b)


def plat_stone():
    W, H, top = 130, 80, 14
    c, cd, cs, cl = "#e7dcc2", "#a99b7f", "#cfc2a4", "#f7f0de"
    moss, mossd = "#7fae5a", "#5b8a40"
    body = "M13 14 L117 14 Q126 14 126 26 L124 62 Q122 78 65 79 Q8 78 6 62 L4 26 Q4 14 13 14 Z"
    b = path(body, cs, stroke(cd, O))
    # top face lighter
    b += path("M13 14 L117 14 Q125 14 124 24 Q100 32 65 32 Q30 32 6 24 Q5 14 13 14 Z", c)
    b += path("M18 18 Q40 16 56 17", "none", stroke(cl, 3.5))
    # shading on the right side
    b += path("M124 30 L122 62 Q120 74 96 77 Q110 56 112 34 Z", dark(cs, 0.12))
    # moss on the edge and near the waterline
    b += path("M6 30 Q14 36 24 33 Q34 40 44 35 L44 42 Q30 46 6 40 Z", moss)
    b += path("M88 36 Q100 40 112 34 Q118 38 124 33 L123 42 Q104 48 88 42 Z", moss)
    b += path("M6 30 Q14 36 24 33 Q34 40 44 35", "none", stroke(mossd, 2))
    b += path("M88 36 Q100 40 112 34 Q118 38 124 33", "none", stroke(mossd, 2))
    b += path(body, "none", stroke(cd, O))
    b += circle(40, 52, 3, dark(cs, 0.15)) + circle(78, 58, 2.5, dark(cs, 0.15)) + circle(98, 50, 2, dark(cs, 0.15))
    return svg(W, H, b)


def plat_bed():
    W, H, top = 320, 120, 22
    wd, wdd, wdl = "#b07a4c", "#7a5232", "#cf9c6c"
    soil, soild = "#6b4a36", "#4e3426"
    leaf, leafd, leafl = "#7cc35a", "#4f8a3a", "#a5dc7f"
    b = ""
    # seedlings / lettuce on the back half of the soil (bases at y 24, tops >= y 6)
    for x in (34, 74, 118, 160, 204, 248, 288):
        hgt = 12 + (x * 7 % 5)
        b += path("M%d 26 Q%d %d %d %d Q%d %d %d 26 Z" % (x - 1, x - 10, 26 - hgt, x - 4, 26 - hgt - 2, x - 2, 26 - hgt * 0.4, x), leaf, stroke(leafd, 2))
        b += path("M%d 26 Q%d %d %d %d Q%d %d %d 26 Z" % (x + 1, x + 10, 26 - hgt, x + 4, 26 - hgt - 2, x + 2, 26 - hgt * 0.4, x), leafl, stroke(leafd, 2))
    # soil top face (walk line y 22)
    b += path("M10 22 L310 22 L310 34 L10 34 Z", soil, stroke(soild, O))
    for x in range(26, 300, 22):
        b += ellipse(x, 28 + (x % 3), 4, 1.8, soild)
    # front planks
    b += rect(6, 32, 308, 88, wd, stroke(wdd, O))
    for y in (60, 90):
        b += line(10, y, 310, y, wdd, 3)
    b += rect(10, 36, 300, 4, wdl, ' opacity="0.8"')
    for y in (64, 94):
        b += rect(10, y, 300, 3, wdl, ' opacity="0.5"')
    # wood grain
    for x, y, w in ((40, 48, 60), (180, 76, 70), (100, 104, 50), (250, 48, 40), (230, 104, 50)):
        b += path("M%d %d Q%d %d %d %d" % (x, y, x + w // 2, y - 3, x + w, y), "none", stroke(dark(wd, 0.2), 2))
    # corner posts
    for x in (6, 296):
        b += rect(x, 26, 18, 94, dark(wd, 0.1), stroke(wdd, O))
        b += rect(x + 4, 30, 4, 86, wdl, ' opacity="0.6"')
        b += circle(x + 9, 46, 2.5, wdd) + circle(x + 9, 76, 2.5, wdd)
    return svg(W, H, b)


def plat_bucket():
    W, H, top = 110, 120, 10
    bl, bld, bll = "#5b8fd0", "#335e96", "#9cc2ee"
    body = "M10 10 L100 10 L107 104 L3 104 Z"
    b = path(body, bl, stroke(bld, O))
    # top (the upturned bottom) face
    b += path("M10 10 L100 10 L101 18 Q55 23 9 18 Z", light(bl, 0.18))
    # ribs
    for y in (40, 70):
        b += path("M%s %d Q55 %d %s %d" % (f1(10 - (y - 10) * 0.07 + 1), y, y + 5, f1(100 + (y - 10) * 0.07 - 1), y), "none", stroke(bld, 3))
    # shine and shade
    b += path("M22 22 L18 96 L28 96 L31 22 Z", bll, ' opacity="0.7"')
    b += path("M86 22 L98 22 L104 98 L92 98 Z", dark(bl, 0.12))
    # rim band at the open end (now at the bottom)
    b += '<rect x="0" y="100" width="110" height="14" rx="5" fill="%s"%s/>' % (light(bl, 0.08), stroke(bld, O))
    # handle hanging at the side
    b += '<path d="M8 30 Q-4 64 20 86" fill="none"%s/>' % stroke("#6d7f92", 3.5)
    b += circle(8, 30, 4, "#8ea0b2", stroke("#55687a", 2))
    return svg(W, H, b)


def plat_mush():
    W, H, top = 130, 150, 22
    cap, capd, capl = "#b99be0", "#7d5fae", "#d8c4f2"
    cream, creamd = "#f4ead2", "#b8a888"
    # stem
    b = path("M48 60 Q44 110 38 148 L92 148 Q86 110 82 60 Z", cream, stroke(creamd, O))
    b += path("M76 66 Q80 110 84 146 L92 148 Q86 110 82 60 Z", dark(cream, 0.1))
    # gills / underside
    b += ellipse(65, 62, 56, 9, mix(cream, cap, 0.3), stroke(dark(mix(cream, cap, 0.3), 0.3), 3))
    # cap, flat-ish top at y 22
    capd_ = "M5 60 C3 38 8 24 26 22 L104 22 C122 24 127 38 125 60 Q65 72 5 60 Z"
    b += path(capd_, cap, stroke(capd, O))
    b += path("M100 26 C118 30 122 44 121 58 Q108 63 96 64 Q108 44 100 26 Z", dark(cap, 0.12))
    b += path("M24 30 Q40 26 60 27", "none", stroke(capl, 4))
    for x, y, r in ((28, 44, 7), (58, 38, 9), (92, 44, 7), (76, 55, 5), (40, 57, 4.5), (110, 52, 4)):
        b += ellipse(x, y, r, r * 0.8, cream, stroke(creamd, 2))
    return svg(W, H, b)


def pot_shape(x0, x1, ytop, ybot, inset, c, cd, cl, rim=True, upside=False):
    """Terracotta pot (rim band + tapered body). upside=True = upturned (wide at the bottom)."""
    b = ""
    if not upside:
        b += path("M%s %s L%s %s L%s %s L%s %s Z" % (f1(x0 + 8), f1(ytop + 22), f1(x1 - 8), f1(ytop + 22),
                                               f1(x1 - 8 - inset), f1(ybot), f1(x0 + 8 + inset), f1(ybot)), c, stroke(cd, O))
        b += path("M%s %s L%s %s L%s %s L%s %s Z" % (f1(x1 - 28), f1(ytop + 24), f1(x1 - 10), f1(ytop + 24),
                                               f1(x1 - 10 - inset), f1(ybot - 2), f1(x1 - 28 - inset * 0.6), f1(ybot - 2)), dark(c, 0.12))
        b += rect(x0 + 18, ytop + 30, 6, (ybot - ytop) - 40, cl, ' opacity="0.6"')
        if rim:
            b += '<rect x="%s" y="%s" width="%s" height="24" rx="4" fill="%s"%s/>' % (f1(x0), f1(ytop), f1(x1 - x0), light(c, 0.06), stroke(cd, O))
            b += rect(x0 + 6, ytop + 5, x1 - x0 - 30, 4, cl, ' opacity="0.65"')
    else:
        b += path("M%s %s L%s %s L%s %s L%s %s Z" % (f1(x0 + 8 + inset), f1(ytop), f1(x1 - 8 - inset), f1(ytop),
                                               f1(x1 - 8), f1(ybot - 22), f1(x0 + 8), f1(ybot - 22)), c, stroke(cd, O))
        b += path("M%s %s L%s %s L%s %s L%s %s Z" % (f1(x1 - 26 - inset * 0.6), f1(ytop + 2), f1(x1 - 10 - inset), f1(ytop + 2),
                                               f1(x1 - 10), f1(ybot - 24), f1(x1 - 26), f1(ybot - 24)), dark(c, 0.12))
        b += '<rect x="%s" y="%s" width="%s" height="24" rx="4" fill="%s"%s/>' % (f1(x0), f1(ybot - 24), f1(x1 - x0), light(c, 0.06), stroke(cd, O))
        b += rect(x0 + 6, ybot - 19, x1 - x0 - 30, 4, cl, ' opacity="0.6"')
    return b


def sprout(x, y):
    g, gd = "#7cc35a", "#4f8a3a"
    b = line(x, y + 2, x, y - 8, gd, 3)
    b += path("M%d %d Q%d %d %d %d Q%d %d %d %d Z" % (x, y - 8, x - 12, y - 18, x - 14, y - 10, x - 8, y - 5, x, y - 8), g, stroke(gd, 2))
    b += path("M%d %d Q%d %d %d %d Q%d %d %d %d Z" % (x, y - 8, x + 12, y - 16, x + 13, y - 9, x + 7, y - 5, x, y - 8), g, stroke(gd, 2))
    return b


def plat_pot():
    W, H, top = 120, 156, 12
    c, cd, cl = "#d9825a", "#9a5234", "#f0a880"
    b = sprout(84, 13)
    b += pot_shape(6, 114, 12, 154, 12, c, cd, cl)
    # soil inside the rim
    b += ellipse(60, 15.5, 47, 3.8, "#6b4a36")
    return svg(W, H, b)


def plat_pot_tall():
    W, H, top = 120, 210, 12
    c, cd, cl = "#d9825a", "#9a5234", "#f0a880"
    c2, cd2, cl2 = "#c66f52", "#8c4630", "#e3977a"
    b = pot_shape(4, 116, 104, 208, 14, c2, cd2, cl2, upside=True)
    b += sprout(84, 13)
    b += pot_shape(6, 114, 12, 112, 10, c, cd, cl)
    b += ellipse(60, 15.5, 47, 3.8, "#6b4a36")
    return svg(W, H, b)


# ---------------------------------------------------------------- windsock (160x64)
def windsock():
    W, H = 160, 64
    sock = "M10 10 L150 24 Q157 32 150 40 L10 54 Z"
    defs = '<clipPath id="s"><path d="%s"/></clipPath>' % sock
    cols = ["#fbfbf6", "#f08a78", "#fbfbf6", "#3fb6ad", "#fbfbf6", "#f08a78", "#fbfbf6"]
    b = '<g clip-path="url(#s)">'
    for i, c in enumerate(cols):
        b += rect(10 + i * 21, 0, 21, 64, c)
    b += path("M10 40 L150 34 L150 40 L10 54 Z", "#1d3a3a", ' opacity="0.12"')
    b += "</g>"
    b += path(sock, "none", stroke("#6a7a80", 3))
    b += ellipse(10, 32, 6, 23, "none", stroke("#55656c", 4.5))
    b += circle(10, 32, 3, "#55656c")
    return svg(W, H, b, defs)


# ---------------------------------------------------------------- particles
def particles():
    P = {}
    P["raindrop"] = svg(10, 30, path("M5 1 Q8 14 7.5 24 Q7 29 5 29 Q3 29 2.5 24 Q2 14 5 1 Z", "#d6eef8", ' opacity="0.85"')
                        + path("M5 6 Q6 14 6 20", "none", stroke("#ffffff", 1.5)))
    P["drop"] = svg(16, 16, path("M8 1 Q14 8 13.5 11 Q13 15 8 15 Q3 15 2.5 11 Q2 8 8 1 Z", "#9ad8e6", stroke("#4f9fb5", 1.5))
                    + ellipse(6, 10, 1.6, 2.4, "#ffffff", ' opacity="0.85"'))
    P["leaf"] = svg(24, 24, path("M3 21 Q2 8 12 4 Q20 2 22 3 Q22 14 14 19 Q8 22 3 21 Z", "#8cbf4e", stroke("#5b8a32", 1.8))
                    + path("M4 20 Q12 12 20 5", "none", stroke("#5b8a32", 1.5))
                    + path("M14 9 Q19 9 21 6", "none", stroke("#d98a3a", 2.2)))
    P["petal"] = svg(16, 16, path("M8 2 Q14 5 13 10 Q11 15 8 14 Q5 15 3 10 Q2 5 8 2 Z", "#f6b0cc", stroke("#d37ea2", 1.3))
                     + ellipse(7, 7, 1.8, 3, "#ffe0ec", ' opacity="0.9"'))
    sp = "M16 2 Q18 14 30 16 Q18 18 16 30 Q14 18 2 16 Q14 14 16 2 Z"
    P["sparkle"] = svg(32, 32, circle(16, 16, 10, "#fffbe0", ' opacity="0.35"') + path(sp, "#fff6c0", stroke("#f2c94c", 1.5))
                       + circle(16, 16, 3, "#ffffff"))
    P["firefly"] = svg(16, 16, circle(8, 8, 7.8, "#f4ff8a", ' opacity="0.35"') + circle(8, 8, 5.2, "#eaff6a", ' opacity="0.7"')
                       + circle(8, 8, 3, "#fdffd8"))
    P["wind"] = svg(120, 16, '<path d="M4 10 Q30 2 60 8 Q90 14 116 5" fill="none" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" opacity="0.85"/>'
                    + '<path d="M30 13 Q50 10 66 12" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.55"/>')
    P["mist"] = svg(64, 64, circle(32, 34, 26, "#ffffff", ' opacity="0.18"') + circle(24, 32, 16, "#ffffff", ' opacity="0.22"')
                    + circle(40, 30, 14, "#ffffff", ' opacity="0.22"') + circle(32, 36, 10, "#ffffff", ' opacity="0.25"'))
    for k, v in P.items():
        write("particles/%s.svg" % k, v)


# ---------------------------------------------------------------- main
def main():
    for z in ZONES:
        write("levels/%s/sky.svg" % z, sky(z))
        write("levels/%s/far.svg" % z, far(z))
        write("levels/%s/mid.svg" % z, mid(z))
        write("levels/%s/water.svg" % z, water(z))
    palette = {
        "gate": {"tint": "#c8d4e0", "tintAlpha": 0.08, "banner": "#5aa6a0", "title": "The Garden Gate",
                 "music": "drizzle", "sky": "#aebdcc"},
        "pond": {"tint": "#bfe4e6", "tintAlpha": 0.06, "banner": "#3f9fc4", "title": "The Lily Pond",
                 "music": "pond", "sky": "#bad8e9"},
        "patch": {"tint": "#f6c0b0", "tintAlpha": 0.12, "banner": "#b672a8", "title": "The Pumpkin Patch",
                  "music": "sunset", "sky": "#d8a6b8"},
        "night": {"tint": "#3a4a8c", "tintAlpha": 0.18, "banner": "#6f7fd6", "title": "The Firefly Night",
                  "music": "lullaby", "sky": "#26346a"},
    }
    write("levels/palette.json", json.dumps(palette, indent=2) + "\n")
    write("windsock.svg", windsock())
    write("platforms/pad.svg", plat_pad())
    write("platforms/stone.svg", plat_stone())
    write("platforms/bed.svg", plat_bed())
    write("platforms/bucket.svg", plat_bucket())
    write("platforms/mush.svg", plat_mush())
    write("platforms/pot.svg", plat_pot())
    write("platforms/potTall.svg", plat_pot_tall())
    particles()


if __name__ == "__main__":
    main()
