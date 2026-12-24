#!/usr/bin/env python3
"""Environment art generator for Ember's Aurora Hop (four frosty little planets).

Writes 100 % original SVGs into game/assets/default/ (contract: docs/DESIGN.md §3-4):
  levels/<zone>/sky.svg    960x540  opaque, tileable        (moon, glacier, aurora, star)
  levels/<zone>/far.svg   1200x540  transparent, tileable   snow hills, glaciers, crystal spires, observatory
  levels/<zone>/mid.svg   1200x540  transparent, tileable   snowy pines, ice crystals, penguins, snowmen, snow bank
  levels/<zone>/water.svg  600x60   semi-transparent, tileable, surface line at y 8, floating ice bits
  levels/palette.json     tint / tintAlpha / banner / title / night (+ sky) per zone
  lantern.svg               60x150  ice lantern on a snowy post, glass centre (30,34), post bottom (30,150)
  platforms/*.svg          pad, stone, bed, bucket, mush, pot, potTall (walk line at topY, snowy rim)
  particles/*.svg          snow, drop, crystal, sparkle, glow, mist, star

Every layer is drawn in DAYLIGHT; the renderer darkens toward palette[zone].night and adds stars/sun/moon.
Run:  python3 tools/art-environment/gen.py      Deterministic (fixed seeds), standard library only.
"""
import json
import math
import os
import random
import shutil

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


def dark(c, f=0.32, base="#1c2a4a"):
    """Darker shade of the fill (outlines / shadows); a navy base, never pure black."""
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


def poly(pts, fill, extra=""):
    return path("M" + " L".join("%s %s" % (f1(x), f1(y)) for x, y in pts) + " Z", fill, extra)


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


def ridge_line(y0, waves, W, step=8):
    d = ""
    for i in range(0, W + step, step):
        x = min(i, W)
        d += ("M" if i == 0 else "L") + "%s %s " % (f1(x), f1(ridge_y(x, y0, waves, W)))
    return d


def ridge_y(x, y0, waves, W):
    return y0 + sum(a * math.sin(2 * math.pi * k * x / W + ph) for a, k, ph in waves)


def poly_ridge(pts, W, bottom):
    """Periodic piecewise-linear silhouette (jagged peaks); pts sorted by x in [0, W)."""
    x0, y0 = pts[0]
    xl, yl = pts[-1]
    t = (W - xl) / (W - xl + x0)
    ye = yl + (y0 - yl) * t          # y at x = 0 == y at x = W
    d = "M0 %s " % f1(ye) + "".join("L%s %s " % (f1(x), f1(y)) for x, y in pts)
    return d + "L%d %s L%d %d L0 %d Z" % (W, f1(ye), W, bottom, bottom)


def cloud(cx, cy, w, h, fill, rng, shade=None, op=1.0):
    """Puffy storybook cloud: a flat-bottom row of overlapping circles."""
    out = ""
    n = max(3, int(w / (h * 0.8)))
    o = ' opacity="%s"' % op if op < 1 else ""
    if shade:
        out += ellipse(cx, cy + h * 0.12, w * 0.55, h * 0.28, shade, o)
    g = ""
    for i in range(n):
        t = (i + 0.5) / n
        px = cx - w / 2 + t * w
        r = h * (0.45 + 0.55 * math.sin(math.pi * t)) * rng.uniform(0.85, 1.1)
        g += circle(px, cy - r * 0.45, r, fill)
    g += ellipse(cx, cy, w * 0.55, h * 0.3, fill)
    return out + ('<g%s>%s</g>' % (o, g))


def star4(x, y, s, fill, extra=""):
    return path("M%s %s Q%s %s %s %s Q%s %s %s %s Q%s %s %s %s Q%s %s %s %sZ" % (
        f1(x), f1(y - s), f1(x + s * 0.12), f1(y - s * 0.12), f1(x + s), f1(y), f1(x + s * 0.12), f1(y + s * 0.12),
        f1(x), f1(y + s), f1(x - s * 0.12), f1(y + s * 0.12), f1(x - s), f1(y), f1(x - s * 0.12), f1(y - s * 0.12),
        f1(x), f1(y - s)), fill, extra)


def snow_cap(x0, x1, ytop, depth, rng, bumps=6):
    """Path of a snow cap: flat-ish top at ytop between x0..x1, scalloped/dripping lower edge."""
    r = 5
    d = "M%s %s Q%s %s %s %s L%s %s Q%s %s %s %s " % (
        f1(x0), f1(ytop + r + 1), f1(x0), f1(ytop), f1(x0 + r + 2), f1(ytop),
        f1(x1 - r - 2), f1(ytop), f1(x1), f1(ytop), f1(x1), f1(ytop + r + 1))
    yb = ytop + depth
    d += "L%s %s " % (f1(x1), f1(yb))
    step = (x1 - x0) / bumps
    for i in range(bumps):
        xa = x1 - i * step
        xb = xa - step
        dip = depth * rng.uniform(0.35, 0.8)
        d += "Q%s %s %s %s " % (f1((xa + xb) / 2), f1(yb + dip), f1(xb), f1(yb - (0 if i == bumps - 1 else depth * 0.15)))
    return d + "Z"


# ---------------------------------------------------------------- zone palettes
SNOW, SNOW_SH, SNOW_OL = "#f6faff", "#d4e3f3", "#9db8d6"
Z = {
    "moon": dict(  # Snowball Moon: powder blue, round snow hills and craters
        sky=["#8dbbe2", "#b9d7ee", "#eaf4fb"], cloud="#f7fbff", cloudShade="#d5e5f3",
        hill1="#d4e4f2", hill2="#c4d8eb",
        far="#dce8f3", farDark="#c3d5e8", farLight="#eef5fb", crater="#b8cbe0",
        shore="#e6eff8", shoreDark="#d0dfee",
        pine="#4f8fa6", pineD="#2f6680", trunk="#7d6a66", crystal="#a9dff0", crystalD="#5a9fc0",
        bank="#f1f6fc", bankSh="#d2e1f0", bankDeep="#b7cde4",
        water="#4d93bf", waterDeep="#1f4a7e", glint="#f2fbff", ice="#eef8ff"),
    "glacier": dict(  # Glacier Planet: icy cyan, jagged blue glaciers, ringed planet
        sky=["#73c8dd", "#ace2ec", "#e6f8fa"], cloud="#f4fdff", cloudShade="#cdeef3",
        hill1="#bfe3ef", hill2="#a8d6e8",
        far="#c9e8f4", farDark="#9fcde4", farLight="#e8f7fc", crater="#8fc2dc",
        shore="#e2f3f9", shoreDark="#c6e4f0",
        pine="#3f8f98", pineD="#22646f", trunk="#76666a", crystal="#8fd8ee", crystalD="#3e8fb4",
        bank="#eff9fd", bankSh="#c9e5f1", bankDeep="#a9d3e6",
        water="#3a9db4", waterDeep="#144f72", glint="#effeff", ice="#e9fbff"),
    "aurora": dict(  # Aurora Planet: lilac-teal, crystal spires
        sky=["#a596d4", "#c3bce6", "#bfe8e1"], cloud="#f6f2ff", cloudShade="#ddd4f2",
        hill1="#cdc8ea", hill2="#bcc6e6",
        far="#cdc4ea", farDark="#ada3d8", farLight="#e6e0f7", crater="#a6dcd6",
        teal="#a9ddd8", tealDark="#86c3c2",
        shore="#ebe9f8", shoreDark="#d4d3ef",
        pine="#4a8a94", pineD="#2d5f6e", trunk="#7a6670", crystal="#c7b3ef", crystalD="#7d64b8",
        crystal2="#99e0d6", crystal2D="#3f9a9a",
        bank="#f5f3fd", bankSh="#dcd6f1", bankDeep="#c0bce4",
        water="#4a8fae", waterDeep="#2b3a78", glint="#f7f2ff", ice="#f3f0ff"),
    "star": dict(  # Starlight Planet: periwinkle -> pale-gold dawn, observatory, pines
        sky=["#8c98de", "#c3c2ec", "#f1e3c3"], cloud="#f6eef8", cloudShade="#e0d4ec",
        hill1="#cbc9ec", hill2="#b9bce6",
        far="#c2c7ec", farDark="#a3abdc", farLight="#dfe1f6", crater="#959fd4",
        shore="#e8e9f8", shoreDark="#d0d3f0",
        pine="#3f7f86", pineD="#245860", trunk="#786668", crystal="#b8cdf2", crystalD="#6a82c4",
        bank="#f4f5fd", bankSh="#d6daf1", bankDeep="#bcc2e6",
        water="#4a7fb0", waterDeep="#262f70", glint="#fbf7ff", ice="#f4f4ff"),
}
ZONES = ["moon", "glacier", "aurora", "star"]
PALETTE = {
    "moon": {"tint": "#d6e6f8", "tintAlpha": 0.06, "banner": "#4f8fd6", "title": "Snowball Moon",
             "night": "#1a2552", "sky": "#8dbbe2"},
    "glacier": {"tint": "#c2eaf2", "tintAlpha": 0.07, "banner": "#2a9fb8", "title": "Glacier Planet",
                "night": "#0f2a4e", "sky": "#73c8dd"},
    "aurora": {"tint": "#d9caf2", "tintAlpha": 0.08, "banner": "#8a6cd2", "title": "Aurora Planet",
               "night": "#22194c", "sky": "#a596d4"},
    "star": {"tint": "#e6dcf2", "tintAlpha": 0.07, "banner": "#636fd0", "title": "Starlight Planet",
             "night": "#191c52", "sky": "#8c98de"},
}


# ---------------------------------------------------------------- sky (960x540, opaque)
def sky(zone):
    W, H = 960, 540
    P = Z[zone]
    rng = random.Random("sky" + zone)
    stops = [(0, P["sky"][0]), (0.55, P["sky"][1]), (0.78, P["sky"][2]), (1, P["sky"][2])]
    if zone == "star":
        stops = [(0, P["sky"][0]), (0.42, P["sky"][1]), (0.66, P["sky"][2]), (1, "#f5eacf")]
    defs = ('<linearGradient id="g" x1="0" y1="0" x2="0" y2="1">%s</linearGradient>'
            % "".join('<stop offset="%s" stop-color="%s"/>' % (o, c) for o, c in stops))
    b = rect(0, 0, W, H, "url(#g)")

    if zone == "moon":
        # big faint grey cratered moon-planet low in the right corner (fully inside the tile)
        mx, my, r = 790, 262, 118
        b += circle(mx, my, r + 14, "#ffffff", ' opacity="0.18"')
        b += circle(mx, my, r, "#dfe6ee", ' opacity="0.75"')
        b += path("M%s %s A%s %s 0 0 0 %s %s A%s %s 0 0 1 %s %s Z" % (
            f1(mx + 20), f1(my - r + 2), r, r, f1(mx + 20), f1(my + r - 2), r * 0.82, r, f1(mx + 20), f1(my - r + 2)),
            "#cbd5e2", ' opacity="0.6"')
        for dx, dy, cr in ((-50, -40, 22), (10, -70, 12), (40, 10, 28), (-30, 40, 14), (-74, 4, 9), (60, -36, 10)):
            b += ellipse(mx + dx, my + dy, cr, cr * 0.85, "#c6d0de", ' opacity="0.75"')
            b += path("M%s %s A%s %s 0 0 0 %s %s" % (f1(mx + dx - cr), f1(my + dy), cr, cr * 0.85, f1(mx + dx + cr), f1(my + dy)),
                      "none", stroke("#eef2f7", 2.5) + ' opacity="0.8"')
        for i in range(5):
            cx = (i + 0.5) * W / 5 + rng.uniform(-40, 40)
            cy = rng.uniform(60, 200)
            if 600 < cx < 960:
                cy = rng.uniform(40, 80)
            w, h = rng.uniform(170, 260), rng.uniform(28, 40)
            b += wrap(cloud(cx, cy, w, h, P["cloud"], rng, P["cloudShade"], 0.85), cx, w * 0.62, W)
        hills = [(16, 2, 0.3), (10, 5, 1.7)]
        b += path(ridge(332, hills, W, H), P["hill1"])
        b += path(ridge(362, [(9, 3, 2.1), (6, 7, 0.4)], W, H), P["hill2"])
    elif zone == "glacier":
        # big pale ringed planet low in the sky (ring back half, planet, ring front half)
        px, py, r = 270, 214, 78
        ring = '<g transform="rotate(-14 %d %d)">%%s</g>' % (px, py)
        b += circle(px, py, r + 16, "#ffffff", ' opacity="0.16"')
        b += ring % ('<ellipse cx="%d" cy="%d" rx="150" ry="26" fill="none" stroke="#e6f4fa" stroke-width="12" opacity="0.65"/>' % (px, py))
        b += circle(px, py, r, "#e4edf6", ' opacity="0.92"')
        for dy, hh, c in ((-40, 10, "#d6e3f1"), (-10, 14, "#d0e0f0"), (24, 9, "#d6e3f1"), (48, 8, "#dbe7f3")):
            hw = math.sqrt(max(0, r * r - dy * dy)) - 4
            b += ellipse(px, py + dy, hw, hh / 2, c, ' opacity="0.9"')
        b += path("M%s %s A%s %s 0 0 0 %s %s A%s %s 0 0 1 %s %s Z" % (
            f1(px + 18), f1(py - r + 2), r, r, f1(px + 18), f1(py + r - 2), r * 0.8, r, f1(px + 18), f1(py - r + 2)),
            "#c8d8ea", ' opacity="0.45"')
        b += ring % ('<path d="M%d %d A150 26 0 0 0 %d %d" fill="none" stroke="#eef8fc" stroke-width="12" opacity="0.85"/>'
                     % (px - 150, py, px + 150, py))
        for cx, cy, w, h in ((560, 90, 240, 30), (820, 170, 200, 26), (60, 60, 180, 24), (700, 250, 160, 20)):
            b += wrap(cloud(cx, cy, w, h, P["cloud"], rng, P["cloudShade"], 0.8), cx, w * 0.62, W)
        # distant jagged ice range
        pts, x = [], 10
        while x < W - 30:
            pts.append((x, 352 + rng.uniform(-6, 6)))
            pts.append((x + rng.uniform(30, 50), 300 + rng.uniform(-22, 16)))
            x += rng.uniform(80, 120)
        b += path(poly_ridge(pts, W, H), P["hill1"])
        b += path(ridge(372, [(7, 3, 0.9), (4, 8, 0.2)], W, H), P["hill2"])
    elif zone == "aurora":
        # soft streak clouds (long rounded bands)
        for i in range(9):
            cx = rng.uniform(0, W)
            cy = rng.uniform(50, 270)
            w, h = rng.uniform(220, 420), rng.uniform(8, 16)
            c = "#ffffff" if i % 2 else "#e6dcf8"
            el = '<rect x="%s" y="%s" width="%s" height="%s" rx="%s" fill="%s" opacity="%.2f"/>' % (
                f1(cx - w / 2), f1(cy), f1(w), f1(h), f1(h / 2), c, rng.uniform(0.35, 0.6))
            el += '<rect x="%s" y="%s" width="%s" height="%s" rx="%s" fill="%s" opacity="0.3"/>' % (
                f1(cx - w * 0.3), f1(cy + h + 4), f1(w * 0.5), f1(h * 0.6), f1(h * 0.3), c)
            b += wrap(el, cx, w / 2, W)
        b += path(ridge(338, [(14, 3, 1.1), (8, 7, 0.3)], W, H), P["hill1"])
        # distant faint spires on the horizon
        for i in range(10):
            x = i * W / 10 + rng.uniform(10, 70)
            h = rng.uniform(40, 90)
            base = ridge_y(x, 338, [(14, 3, 1.1), (8, 7, 0.3)], W) + 10
            el = poly([(x - 9, base), (x - 9, base - h), (x, base - h - 14), (x + 9, base - h), (x + 9, base)], "#d8d0f0", ' opacity="0.8"')
            b += wrap(el, x, 10, W)
        b += path(ridge(366, [(8, 2, 2.4), (5, 9, 1.0)], W, H), P["hill2"])
    else:  # star: periwinkle -> pale gold dawn, small pink-lilac clouds
        for i in range(6):
            cx = (i + 0.5) * W / 6 + rng.uniform(-40, 40)
            cy = rng.uniform(70, 230)
            w, h = rng.uniform(140, 220), rng.uniform(22, 32)
            b += wrap(cloud(cx, cy, w, h, P["cloud"], rng, P["cloudShade"], 0.8), cx, w * 0.62, W)
        b += rect(0, 300, W, 8, "#fbf2dc", ' opacity="0.35"') + rect(0, 316, W, 5, "#fbf2dc", ' opacity="0.25"')
        b += path(ridge(338, [(18, 2, 0.8), (9, 5, 2.3)], W, H), P["hill1"])
        b += path(ridge(368, [(10, 3, 0.2), (6, 6, 1.4)], W, H), P["hill2"])
    # misty horizon so the far layer sits in air
    b += rect(0, 350, W, 190, P["sky"][2], ' opacity="0.25"')
    return svg(W, H, b, defs)


# ---------------------------------------------------------------- shared props
def pine(x, base, h, col, colD, snow=SNOW, snowD=SNOW_OL, trunk="#7d6a66", ow=3.5, tiers=3):
    """Snowy storybook pine: stacked tiers with snow caps; one-step shading on the right."""
    s = ""
    if ow:
        s += rect(x - 5, base - h * 0.16, 10, h * 0.16 + 2, trunk, stroke(dark(trunk, 0.3), ow * 0.8))
    tier_h = h * 0.84 / tiers * 1.35
    for i in range(tiers):
        yb = base - h * 0.14 - i * (h * 0.84 - tier_h) / max(1, tiers - 1)
        yt = yb - tier_h
        hw = h * (0.34 - i * 0.07)
        s += path("M%s %s Q%s %s %s %s L%s %s Z" % (f1(x - hw), f1(yb), f1(x), f1(yb + 7), f1(x + hw), f1(yb), f1(x), f1(yt)),
                  col, stroke(colD, ow) if ow else "")
        s += path("M%s %s L%s %s Q%s %s %s %s Z" % (f1(x + 1), f1(yt + 4), f1(x + hw - 2), f1(yb - 1),
                                                f1(x + hw * 0.5), f1(yb + 4), f1(x + 1), f1(yb + 5)), dark(col, 0.18))
        ys = yt + tier_h * 0.5
        sw = hw * 0.5
        sp = "M%s %s L%s %s " % (f1(x), f1(yt), f1(x - sw), f1(ys))
        for k in range(3):
            xa = x - sw + k * (2 * sw / 3)
            sp += "Q%s %s %s %s " % (f1(xa + sw / 3), f1(ys + 8), f1(xa + 2 * sw / 3), f1(ys - 1))
        s += path(sp + "Z", snow, stroke(snowD, ow * 0.7) if ow else "")
    return s


def snowman(x, base, nose="#a782cf", scarf="#4fb3a8", hat="#4a5888", s=1.0):
    """Friendly snowman. Nose is lilac or brown (never orange)."""
    o = SNOW_OL
    b = ""
    # stick arms
    b += line(x - 12 * s, base - 54 * s, x - 34 * s, base - 70 * s, "#7a6460", 3.5 * s)
    b += line(x - 28 * s, base - 66 * s, x - 32 * s, base - 76 * s, "#7a6460", 3 * s)
    b += line(x + 12 * s, base - 54 * s, x + 34 * s, base - 66 * s, "#7a6460", 3.5 * s)
    for cy, r in ((base - 22 * s, 23 * s), (base - 54 * s, 16 * s), (base - 79 * s, 12.5 * s)):
        b += circle(x, cy, r, SNOW, stroke(o, 3.5))
        b += path("M%s %s A%s %s 0 0 1 %s %s A%s %s 0 0 0 %s %s Z" % (
            f1(x + r * 0.2), f1(cy - r * 0.95), f1(r), f1(r), f1(x + r * 0.2), f1(cy + r * 0.95),
            f1(r * 0.75), f1(r), f1(x + r * 0.2), f1(cy - r * 0.95)), SNOW_SH)
    # buttons
    for dy in (-48, -58):
        b += circle(x + 2 * s, base + dy * s, 2.3 * s, "#4a5068")
    # face
    hy = base - 79 * s
    b += circle(x - 2 * s, hy - 3 * s, 2.2 * s, "#3c4058") + circle(x + 6 * s, hy - 3 * s, 2.2 * s, "#3c4058")
    b += path("M%s %s L%s %s L%s %s Z" % (f1(x + 2 * s), f1(hy), f1(x + 15 * s), f1(hy + 2.5 * s), f1(x + 2 * s), f1(hy + 4 * s)),
              nose, stroke(dark(nose, 0.3), 1.6))
    b += path("M%s %s Q%s %s %s %s" % (f1(x - 4 * s), f1(hy + 6 * s), f1(x + 2 * s), f1(hy + 10 * s), f1(x + 8 * s), f1(hy + 6 * s)),
              "none", stroke("#4a5068", 1.8))
    b += circle(x - 6 * s, hy + 4 * s, 2.4 * s, "#f3c2d6", ' opacity="0.8"')
    # scarf
    b += path("M%s %s Q%s %s %s %s L%s %s Q%s %s %s %s Z" % (
        f1(x - 12 * s), f1(base - 68 * s), f1(x), f1(base - 64 * s), f1(x + 12 * s), f1(base - 68 * s),
        f1(x + 12 * s), f1(base - 63 * s), f1(x), f1(base - 59 * s), f1(x - 12 * s), f1(base - 63 * s)), scarf, stroke(dark(scarf, 0.3), 2))
    b += path("M%s %s L%s %s L%s %s L%s %s Z" % (f1(x - 8 * s), f1(base - 63 * s), f1(x - 13 * s), f1(base - 48 * s),
                                           f1(x - 7 * s), f1(base - 47 * s), f1(x - 3 * s), f1(base - 61 * s)), scarf, stroke(dark(scarf, 0.3), 2))
    # little bucket hat
    b += path("M%s %s L%s %s L%s %s L%s %s Z" % (f1(x - 9 * s), f1(hy - 10 * s), f1(x - 7 * s), f1(hy - 24 * s),
                                           f1(x + 9 * s), f1(hy - 24 * s), f1(x + 11 * s), f1(hy - 10 * s)), hat, stroke(dark(hat, 0.3), 2.5))
    b += rect(x - 14 * s, hy - 12 * s, 28 * s, 4 * s, hat, stroke(dark(hat, 0.3), 2.5))
    return b


def penguin(x, base, h, chick=False):
    body, bodyD = ("#a7b2c8", "#76819c") if chick else ("#3e4c70", "#28324f")
    belly = "#f4f7fc"
    w = h * 0.34
    s = ellipse(x - w * 0.35, base - 1, w * 0.4, 3, "#8b87ab") + ellipse(x + w * 0.35, base - 1, w * 0.4, 3, "#8b87ab")
    s += path("M%s %s C%s %s %s %s %s %s C%s %s %s %s %s %s Z" % (
        f1(x), f1(base - h), f1(x + w * 1.2), f1(base - h), f1(x + w * 1.1), f1(base), f1(x), f1(base),
        f1(x - w * 1.1), f1(base), f1(x - w * 1.2), f1(base - h), f1(x), f1(base - h)), body, stroke(bodyD, 3))
    s += ellipse(x + w * 0.2, base - h * 0.4, w * 0.62, h * 0.36, belly)
    if chick:
        s += ellipse(x + w * 0.25, base - h * 0.75, w * 0.5, h * 0.17, belly)
    s += path("M%s %s Q%s %s %s %s" % (f1(x - w * 0.6), f1(base - h * 0.62), f1(x - w * 1.25), f1(base - h * 0.35),
                                     f1(x - w * 0.85), f1(base - h * 0.2)), "none", stroke(bodyD, 4))
    ey = base - h * 0.76
    s += circle(x + w * 0.35, ey, max(1.6, h * 0.045), "#22283c")
    s += circle(x + w * 0.38, ey - h * 0.015, max(0.7, h * 0.015), "#ffffff")
    s += path("M%s %s L%s %s L%s %s Z" % (f1(x + w * 0.62), f1(ey + h * 0.02), f1(x + w * 1.05), f1(ey + h * 0.06),
                                       f1(x + w * 0.62), f1(ey + h * 0.1)), "#7a6f92")
    s += circle(x + w * 0.5, ey + h * 0.13, h * 0.04, "#f3c2d6", ' opacity="0.8"')
    return s


def crystals(x, base, h, col, colD, ow=3.5, angles=(-26, -9, 8, 26), rng=None):
    """Cluster of hexagonal ice-crystal prisms, light left face / shaded right face."""
    s = ""
    hs = (0.62, 1.0, 0.82, 0.55)
    ws = (0.2, 0.26, 0.22, 0.18)
    order = sorted(range(len(angles)), key=lambda i: hs[i])
    for i in order:
        a, L, w = angles[i], h * hs[i], h * ws[i]
        tip = w * 0.7
        g = poly([(-w / 2, 4), (-w / 2, -L + tip), (0, -L), (w / 2, -L + tip), (w / 2, 4)], col, stroke(colD, ow) if ow else "")
        g += poly([(0, 4), (0, -L), (w / 2, -L + tip), (w / 2, 4)], dark(col, 0.16))
        g += poly([(-w / 2 + 3, 0), (-w / 2 + 3, -L + tip + 2), (-w * 0.12, -L + tip * 0.4 + 2), (-w * 0.12, 0)], light(col, 0.4), ' opacity="0.75"')
        if ow:
            g += poly([(-w / 2, 4), (-w / 2, -L + tip), (0, -L), (w / 2, -L + tip), (w / 2, 4)], "none", stroke(colD, ow))
        s += '<g transform="translate(%s %s) rotate(%d)">%s</g>' % (f1(x + (i - 1.5) * h * 0.1), f1(base), a, g)
    return s


def drift(x, base, w, h, P, ow=3):
    s = path("M%s %s Q%s %s %s %s Q%s %s %s %s Z" % (f1(x - w), f1(base), f1(x - w * 0.4), f1(base - h * 1.2), f1(x + w * 0.1), f1(base - h),
                                                f1(x + w * 0.8), f1(base - h * 0.8), f1(x + w), f1(base)), P["bank"], stroke(P["bankSh"] if not ow else SNOW_OL, ow) if ow else "")
    s += path("M%s %s Q%s %s %s %s Q%s %s %s %s Z" % (f1(x + w * 0.05), f1(base), f1(x + w * 0.4), f1(base - h * 0.6), f1(x + w * 0.62), f1(base - h * 0.75),
                                                f1(x + w * 0.85), f1(base - h * 0.4), f1(x + w * 0.95), f1(base)), P["bankSh"])
    s += path("M%s %s Q%s %s %s %s" % (f1(x - w * 0.6), f1(base - h * 0.75), f1(x - w * 0.35), f1(base - h * 1.05), f1(x - w * 0.05), f1(base - h * 0.95)),
              "none", stroke("#ffffff", 3))
    return s


def igloo(x, base, r, P, ow=3.5):
    col, colD = "#f1f6fd", SNOW_OL
    s = path("M%s %s A%s %s 0 0 1 %s %s Z" % (f1(x - r), f1(base), f1(r), f1(r * 0.86), f1(x + r), f1(base)), col, stroke(colD, ow) if ow else "")
    s += path("M%s %s A%s %s 0 0 1 %s %s L%s %s A%s %s 0 0 0 %s %s Z" % (
        f1(x + r * 0.15), f1(base - r * 0.85), f1(r), f1(r * 0.86), f1(x + r), f1(base), f1(x + r * 0.75), f1(base),
        f1(r * 0.7), f1(r * 0.8), f1(x + r * 0.15), f1(base - r * 0.85)), P["bankSh"])
    lc = mix(colD, col, 0.45)
    for k, yy in enumerate((0.3, 0.58)):
        yv = base - r * 0.86 * yy
        hw = r * math.sqrt(1 - yy * yy)
        s += line(x - hw + 2, yv, x + hw - 2, yv, lc, 2)
        for j in range(4):
            xv = x - hw + (j + 0.5 + 0.5 * (k % 2)) * hw * 2 / 4.5
            s += line(xv, yv, xv, yv + r * 0.25, lc, 2)
    ex, er = x + r * 0.45, r * 0.32
    s += path("M%s %s L%s %s A%s %s 0 0 1 %s %s L%s %s Z" % (f1(ex - er * 1.3), f1(base), f1(ex - er * 1.3), f1(base - er * 0.9),
                                                         f1(er * 1.3), f1(er * 1.2), f1(ex + er * 1.3), f1(base - er * 0.9), f1(ex + er * 1.3), f1(base)),
              col, stroke(colD, ow * 0.8) if ow else "")
    s += path("M%s %s L%s %s A%s %s 0 0 1 %s %s L%s %s Z" % (f1(ex - er * 0.8), f1(base), f1(ex - er * 0.8), f1(base - er * 0.7),
                                                         f1(er * 0.8), f1(er * 0.9), f1(ex + er * 0.8), f1(base - er * 0.7), f1(ex + er * 0.8), f1(base)),
              "#5a6e9c")
    return s


# ---------------------------------------------------------------- far layer (1200x540, low contrast)
def far(zone):
    W, H = 1200, 540
    P = Z[zone]
    rng = random.Random("far" + zone)
    b = ""
    soft = mix(P["farDark"], P["far"], 0.3)
    if zone == "moon":
        hills = [(26, 2, 0.6), (14, 5, 2.2)]
        b += path(ridge(350, hills, W, H), P["far"])
        # shading on the hills (soft lower-right crescents) and craters
        b += path(ridge(388, [(18, 3, 1.4), (8, 7, 0.2)], W, H), P["farDark"], ' opacity="0.55"')
        for x in (90, 260, 455, 640, 830, 1010, 1150):
            x += rng.uniform(-20, 20)
            y = ridge_y(x, 350, hills, W) + rng.uniform(22, 40)
            rx = rng.uniform(22, 40)
            el = ellipse(x, y, rx, rx * 0.3, P["crater"])
            el += path("M%s %s A%s %s 0 0 0 %s %s" % (f1(x - rx), f1(y), f1(rx), f1(rx * 0.3), f1(x + rx), f1(y)), "none", stroke(P["farLight"], 3))
            el += ellipse(x - rx * 0.2, y - rx * 0.06, rx * 0.55, rx * 0.12, mix(P["crater"], P["farDark"], 0.4))
            b += wrap(el, x, rx + 3, W)
        b += path(ridge_line(350, hills, W), "none", stroke(P["farLight"], 3) + ' opacity="0.8"')
        # round snowball boulders + a far igloo pair
        for x, r in ((170, 18), (198, 11), (720, 22), (1080, 15)):
            y = ridge_y(x, 414, [(5, 3, 0.4), (3, 8, 1.3)], W) + 2
            ball = circle(x, y - r * 0.8, r, P["farDark"]) + circle(x - r * 0.18, y - r * 0.9, r * 0.84, P["farLight"])
            b += wrap(ball, x, r, W)
        for x, r in ((540, 34), (600, 22)):
            b += igloo(x, ridge_y(x, 414, [(5, 3, 0.4), (3, 8, 1.3)], W) + 4, r, dict(bankSh=P["farDark"]), ow=0)
    elif zone == "glacier":
        # jagged faceted glaciers: each peak a triangle with a light and a shaded face
        peaks = []
        x = 40
        while x < W:
            peaks.append((x + rng.uniform(-15, 15), rng.uniform(250, 315), rng.uniform(70, 120)))
            x += rng.uniform(140, 190)
        for px, ay, hw in sorted(peaks, key=lambda p: p[1]):
            base = 430
            mx = px + rng.uniform(-0.2, 0.25) * hw
            el = poly([(px - hw, base), (mx, ay), (px + hw, base)], P["far"], stroke(soft, 2))
            el += poly([(mx, ay), (px + hw, base), (mx + hw * 0.15, base)], P["farDark"])
            el += poly([(mx, ay), (mx - hw * 0.28, ay + (base - ay) * 0.35), (mx - hw * 0.05, ay + (base - ay) * 0.3),
                        (mx + hw * 0.1, ay + (base - ay) * 0.42), (mx + hw * 0.22, ay + (base - ay) * 0.26)], P["farLight"])
            el += line(mx - hw * 0.35, ay + (base - ay) * 0.55, mx - hw * 0.15, base - 10, P["farLight"], 2, ' opacity="0.7"')
            b += wrap(el, px, hw + 30, W)
        b += path(ridge(392, [(6, 4, 0.4), (4, 9, 1.8)], W, H), mix(P["far"], P["farDark"], 0.4))
        # icebergs at the shore
        for x, w, h in ((140, 46, 34), (470, 30, 22), (780, 54, 40), (1040, 34, 26)):
            y = ridge_y(x, 418, [(4, 3, 0.4), (3, 8, 1.3)], W) + 6
            el = poly([(x - w, y), (x - w * 0.6, y - h * 0.7), (x - w * 0.1, y - h), (x + w * 0.5, y - h * 0.8), (x + w, y)], P["farLight"], stroke(soft, 2))
            el += poly([(x - w * 0.1, y - h), (x + w * 0.5, y - h * 0.8), (x + w, y), (x + w * 0.1, y)], P["far"])
            b += wrap(el, x, w + 2, W)
    elif zone == "aurora":
        b += path(ridge(372, [(16, 2, 1.0), (9, 5, 0.1)], W, H), P["far"])
        # crystal spires: tall hexagonal prisms with pointed tips, lilac and teal, in clusters
        groups = [(110, 1.0), (380, 0.75), (640, 1.15), (900, 0.85), (1120, 0.7)]
        for gx, sc in groups:
            gx += rng.uniform(-20, 20)
            items = []
            for k in range(rng.choice((3, 4))):
                items.append((gx + (k - 1.5) * rng.uniform(22, 30), rng.uniform(70, 160) * sc, rng.uniform(16, 26) * sc, k % 2))
            items.sort(key=lambda it: -it[1])
            el = ""
            for x, hh, w, teal in items:
                base = 430
                top = base - hh
                c1, c2 = (P["teal"], P["tealDark"]) if teal else (P["far"], P["farDark"])
                el += poly([(x - w / 2, base), (x - w / 2, top + w * 0.6), (x, top - w * 0.25), (x + w / 2, top + w * 0.6), (x + w / 2, base)], c1, stroke(mix(c2, c1, 0.2), 2))
                el += poly([(x, top - w * 0.25), (x + w / 2, top + w * 0.6), (x + w / 2, base), (x, base)], c2)
                el += line(x - w * 0.25, top + w * 0.8, x - w * 0.25, base - 8, P["farLight"], 2, ' opacity="0.8"')
            b += wrap(el, gx, 90 * sc, W)
        b += path(ridge(400, [(7, 3, 2.2), (4, 8, 0.6)], W, H), mix(P["far"], P["shore"], 0.4))
    else:  # star: rounded hills, an observatory dome, pine silhouettes
        hills = [(30, 2, 2.6), (12, 5, 0.9)]
        b += path(ridge(356, hills, W, H), P["far"])
        b += path(ridge_line(356, hills, W), "none", stroke(P["farLight"], 3) + ' opacity="0.8"')
        # observatory on the highest hill
        ox = min(range(0, 1200, 10), key=lambda xx: ridge_y(xx, 356, hills, W))
        oy = ridge_y(ox, 356, hills, W) + 6
        wall, dome, slit = "#dfe2f5", "#eef0fb", "#8f98cf"
        ob = rect(ox - 30, oy - 34, 60, 36, wall, stroke(soft, 2))
        ob += rect(ox + 6, oy - 34, 24, 36, P["farDark"], ' opacity="0.45"')
        ob += path("M%s %s A32 30 0 0 1 %s %s Z" % (f1(ox - 33), f1(oy - 33), f1(ox + 33), f1(oy - 33)), dome, stroke(soft, 2))
        ob += path("M%s %s A32 30 0 0 1 %s %s L%s %s A22 26 0 0 0 %s %s Z" % (f1(ox + 2), f1(oy - 63), f1(ox + 33), f1(oy - 33),
                                                                         f1(ox + 22), f1(oy - 33), f1(ox + 2), f1(oy - 62)), P["farDark"], ' opacity="0.45"')
        ob += path("M%s %s L%s %s L%s %s L%s %s Z" % (f1(ox - 6), f1(oy - 62), f1(ox + 4), f1(oy - 62), f1(ox + 5), f1(oy - 36), f1(ox - 7), f1(oy - 36)), slit)
        ob += line(ox + 1, oy - 56, ox + 22, oy - 78, slit, 5)
        ob += rect(ox - 8, oy - 18, 12, 20, slit)
        b += wrap(ob, ox, 40, W)
        # pine silhouettes in clumps
        for cx, n in ((120, 4), (430, 3), (760, 5), (1060, 3)):
            cx += rng.uniform(-30, 30)
            if abs(cx - ox) < 120:
                cx += 180
            for k in range(n):
                x = cx + (k - n / 2) * 26 + rng.uniform(-6, 6)
                h = rng.uniform(46, 80)
                base = ridge_y(x, 410, [(5, 3, 0.4), (3, 8, 1.3)], W) + 10
                col = P["farDark"] if k % 2 else mix(P["farDark"], P["crater"], 0.35)
                el = pine(x, base, h, col, col, snow=P["farLight"], ow=0, tiers=3)
                b += wrap(el, x, h * 0.36, W)
    # far snowy shore (y ~410-540, filled)
    b += path(ridge(414, [(5, 3, 0.4), (3, 8, 1.3)], W, H), P["shore"])
    b += path(ridge(440, [(4, 5, 1.0), (3, 11, 0.2)], W, H), P["shoreDark"])
    b += path(ridge_line(414, [(5, 3, 0.4), (3, 8, 1.3)], W), "none", stroke("#ffffff", 2.5) + ' opacity="0.7"')
    return svg(W, H, b)


# ---------------------------------------------------------------- mid layer (1200x540)
def mid(zone):
    W, H = 1200, 540
    P = Z[zone]
    rng = random.Random("mid" + zone)
    b = ""
    bankY = 470
    bw = [(5, 4, 0.2), (3, 9, 1.3)]
    by = lambda x: ridge_y(x, bankY, bw, W)
    items = []  # (order, x, half, element)
    if zone == "moon":
        for x, h in ((80, 150), (128, 110), (640, 160), (1010, 130)):
            items.append((1, x, h * 0.36, pine(x, by(x) + 8, h, P["pine"], P["pineD"], trunk=P["trunk"])))
        for x, w, h in ((300, 70, 40), (520, 50, 28), (860, 80, 44), (1150, 60, 32)):
            items.append((2, x, w, drift(x, by(x) + 6, w, h, P)))
        items.append((3, 400, 40, snowman(400, by(400) + 6, nose="#8a6a5a", scarf="#5a9fd6")))
        fam = penguin(760, by(760) + 6, 58) + penguin(800, by(800) + 6, 50) + penguin(784, by(784) + 8, 28, chick=True)
        items.append((3, 780, 40, fam))
    elif zone == "glacier":
        for x, h in ((150, 140), (560, 120), (980, 160)):
            items.append((1, x, h * 0.5, crystals(x, by(x) + 8, h, mix(P["crystal"], P["bank"], 0.25), mix(P["crystalD"], P["bank"], 0.15))))
        for x, h in ((330, 130), (370, 96), (1120, 140)):
            items.append((1, x, h * 0.36, pine(x, by(x) + 8, h, P["pine"], P["pineD"], trunk=P["trunk"])))
        for x, w, h in ((60, 60, 30), (700, 70, 36), (1060, 40, 22)):
            items.append((2, x, w, drift(x, by(x) + 6, w, h, P)))
        fam = penguin(760, by(760) + 6, 60) + penguin(806, by(806) + 6, 52) + penguin(838, by(838) + 7, 30, chick=True) + penguin(786, by(786) + 8, 26, chick=True)
        items.append((3, 800, 50, fam))
    elif zone == "aurora":
        for x, h, k in ((90, 150, 0), (470, 120, 1), (760, 165, 0), (1080, 120, 1)):
            c, cd = (P["crystal"], P["crystalD"]) if k == 0 else (P["crystal2"], P["crystal2D"])
            c, cd = mix(c, P["bank"], 0.2), mix(cd, P["bank"], 0.12)
            items.append((1, x, h * 0.5, crystals(x, by(x) + 8, h, c, cd, angles=(-20, -6, 12, 30) if k else (-28, -10, 6, 22))))
        for x, h in ((280, 130), (940, 110)):
            items.append((1, x, h * 0.36, pine(x, by(x) + 8, h, P["pine"], P["pineD"], snow="#f7f4ff", snowD="#a9a0d2", trunk=P["trunk"])))
        for x, w, h in ((360, 50, 26), (620, 70, 34), (1180, 56, 30)):
            items.append((2, x, w, drift(x, by(x) + 6, w, h, P)))
        items.append((3, 600, 40, snowman(600, by(600) + 6, nose="#a782cf", scarf="#4fb3a8", hat="#5a4a8a")))
    else:  # star
        for x, h in ((40, 150), (82, 118), (330, 170), (372, 128), (700, 140), (1000, 160), (1046, 120)):
            items.append((1, x, h * 0.36, pine(x, by(x) + 8, h, P["pine"], P["pineD"], trunk=P["trunk"])))
        items.append((2, 540, 60, igloo(540, by(540) + 8, 58, P)))
        for x, w, h in ((200, 60, 30), (860, 70, 34)):
            items.append((2, x, w, drift(x, by(x) + 6, w, h, P)))
        items.append((3, 1140, 40, snowman(1140, by(1140) + 6, nose="#8a6a5a", scarf="#7d8ee0", hat="#3e4a7a", s=0.9)))
        fam = penguin(800, by(800) + 6, 52) + penguin(830, by(830) + 7, 28, chick=True)
        items.append((3, 812, 30, fam))
    for _, x, half, el in sorted(items, key=lambda it: it[0]):
        b += wrap(el, x, half + 12, W)
    # snowy bank (y 460-540, filled): top snow, soft shadow band, icy blue under the waterline
    b += path(ridge(bankY, bw, W, H), P["bank"])
    b += path(ridge(bankY + 12, [(4, 5, 1.0), (3, 11, 0.4)], W, H), P["bankSh"])
    b += path(ridge(492, [(2, 6, 0.3)], W, H), P["bankDeep"])
    b += path(ridge_line(bankY, bw, W), "none", stroke(SNOW_OL, 3))
    b += path(ridge_line(bankY + 3, bw, W), "none", stroke("#ffffff", 2.5) + ' opacity="0.9"')
    # little snow lumps / sparkles on the bank
    for i in range(0, 1200, 80):
        x = i + 30
        y = by(x) + 14
        el = ellipse(x, y, 9, 4, "#ffffff", ' opacity="0.85"') + ellipse(x + 3, y + 2, 7, 2.5, P["bankSh"])
        b += wrap(el, x, 10, W)
    return svg(W, H, b)


# ---------------------------------------------------------------- water (600x60)
def water(zone):
    W, H = 600, 60
    P = Z[zone]
    rng = random.Random("water" + zone)
    defs = ('<linearGradient id="w" x1="0" y1="0" x2="0" y2="1">'
            '<stop offset="0" stop-color="%s" stop-opacity="0.50"/>'
            '<stop offset="0.45" stop-color="%s" stop-opacity="0.78"/>'
            '<stop offset="1" stop-color="%s" stop-opacity="0.94"/></linearGradient>' % (P["water"], mix(P["water"], P["waterDeep"], 0.4), P["waterDeep"]))
    surf = [(1.4, 3, 0.0), (0.7, 7, 1.0)]
    b = path(ridge(8, surf, W, H, step=6), "url(#w)")
    d = ""
    for i in range(0, W + 6, 6):
        x = min(i, W)
        d += ("M" if i == 0 else "L") + "%s %s " % (f1(x), f1(ridge_y(x, 8, surf, W)))
    b += '<path d="%s" fill="none" stroke="%s" stroke-width="2.5" opacity="0.95"/>' % (d, P["glint"])
    for i in range(10):
        x = i * W / 10 + rng.uniform(0, 30)
        y = rng.uniform(20, 50)
        w = rng.uniform(16, 36)
        el = '<path d="M%s %s Q%s %s %s %s" fill="none" stroke="%s" stroke-width="2" stroke-linecap="round" opacity="%.2f"/>' % (
            f1(x - w / 2), f1(y), f1(x), f1(y - 3), f1(x + w / 2), f1(y), P["glint"], 0.5 - y / 150)
        b += wrap(el, x, w / 2 + 2, W)
    # small floating ice bits on the surface
    for x, w in ((60, 18), (210, 12), (330, 22), (470, 10), (560, 15)):
        x += rng.uniform(-10, 10)
        y = ridge_y(x, 8, surf, W)
        el = path("M%s %s L%s %s L%s %s L%s %s L%s %s Z" % (f1(x - w), f1(y + 1), f1(x - w * 0.7), f1(y - 2.5), f1(x + w * 0.4), f1(y - 3),
                                                         f1(x + w), f1(y + 0.5), f1(x + w * 0.6), f1(y + 3)), P["ice"], stroke(mix(P["ice"], P["water"], 0.5), 1.5))
        el += path("M%s %s L%s %s L%s %s Z" % (f1(x - w * 0.6), f1(y + 2.5), f1(x + w * 0.6), f1(y + 3), f1(x), f1(y + 7)), P["ice"], ' opacity="0.35"')
        b += wrap(el, x, w + 2, W)
    return svg(W, H, b, defs)


# ---------------------------------------------------------------- platforms
O = 4  # outline width
ICE, ICE_D, ICE_L, ICE_S = "#7cc3ea", "#2e6c9e", "#d4f1fc", "#5ba6d6"


def snow_top(x0, x1, ytop, depth, seed, bumps=6):
    rng = random.Random(seed)
    d = snow_cap(x0, x1, ytop, depth, rng, bumps)
    b = path(d, SNOW, stroke(SNOW_OL, O))
    # one-step shade on the lower half of the cap + highlight
    b += path("M%s %s Q%s %s %s %s" % (f1(x0 + 8), f1(ytop + depth * 0.75), f1((x0 + x1) / 2), f1(ytop + depth * 1.05), f1(x1 - 8), f1(ytop + depth * 0.75)),
              "none", stroke(SNOW_SH, 3))
    b += path("M%s %s Q%s %s %s %s" % (f1(x0 + 10), f1(ytop + 4), f1(x0 + (x1 - x0) * 0.2), f1(ytop + 2.5), f1(x0 + (x1 - x0) * 0.38), f1(ytop + 3.5)),
              "none", stroke("#ffffff", 3))
    return b


def icicles(xs, y, lens, col=ICE_L, colD="#6aa8cc"):
    b = ""
    for x, L in zip(xs, lens):
        b += path("M%s %s L%s %s L%s %s Z" % (f1(x - 4), f1(y), f1(x), f1(y + L), f1(x + 4), f1(y)), col, stroke(colD, 2.5))
    return b


def plat_pad():
    W, H = 150, 40
    b = path("M6 18 Q6 34 40 36 L110 36 Q144 34 144 18 Z", ICE, stroke(ICE_D, O))
    b += path("M100 22 L142 20 Q140 33 110 35 L98 35 Z", ICE_S)
    b += line(30, 30, 44, 26, "#d8f4fc", 2) + line(120, 26, 128, 30, "#d8f4fc", 2)
    top_face = "M8 17 Q6 12 20 12 L130 12 Q144 12 142 17 Q140 25 110 26 L40 26 Q10 25 8 17 Z"
    b += path(top_face, SNOW, stroke(SNOW_OL, O))
    b += path("M16 21 Q30 25 50 25 L100 25 Q124 25 134 21 Q110 23 75 23 Q40 23 16 21 Z", SNOW_SH)
    b += path("M20 15.5 Q34 14 54 14.5", "none", stroke("#ffffff", 3))
    b += ellipse(104, 16, 8, 2.2, SNOW_SH, ' opacity="0.8"')
    return svg(W, H, b)


def plat_stone():
    W, H = 130, 80
    body = "M10 16 L120 16 Q126 16 126 24 L123 66 Q121 78 65 79 Q9 78 7 66 L4 24 Q4 16 10 16 Z"
    b = path(body, ICE, stroke(ICE_D, O))
    b += path("M92 20 L125 22 L122 66 Q120 77 98 78 Z", ICE_S)
    b += path("M8 46 L40 40 L60 52 L92 44 L124 50 L123 58 L92 52 L60 60 L40 48 L7 54 Z", light(ICE, 0.18), ' opacity="0.7"')
    b += line(22, 30, 18, 66, ICE_L, 3, ' opacity="0.85"') + line(32, 34, 30, 50, ICE_L, 2, ' opacity="0.7"')
    b += path(body, "none", stroke(ICE_D, O))
    b += snow_top(4, 126, 14, 12, "stone", 6)
    return svg(W, H, b)


def plat_bed():
    W, H = 320, 120
    b = ""
    # tiny wooden sled (left back) and mini snowman (right back): behind the walk line, never above y 6
    wood, woodD = "#9c7c62", "#6a5242"
    b += path("M36 20 Q34 13 42 13 L80 13 Q86 13 86 17", "none", stroke("#6c7a9a", 2.5))
    b += rect(44, 12, 36, 5, wood, stroke(woodD, 2))
    b += line(50, 17, 50, 22, woodD, 2) + line(74, 17, 74, 22, woodD, 2)
    sx = 266
    b += circle(sx, 16.5, 5.5, SNOW, stroke(SNOW_OL, 1.6))
    b += circle(sx, 9.6, 3.6, SNOW, stroke(SNOW_OL, 1.6))
    b += circle(sx - 1.2, 9, 0.8, "#3c4058") + circle(sx + 1.4, 9, 0.8, "#3c4058")
    b += path("M%s 10 L%s 10.8 L%s 11.6 Z" % (f1(sx + 1.5), f1(sx + 5), f1(sx + 1.5)), "#8a6a5a")
    b += rect(sx - 4, 12.4, 8, 1.8, "#4fb3a8")
    # ice shelf body with facets
    shelf = "M8 30 L312 30 L314 112 Q260 120 160 119 Q60 120 6 112 Z"
    b += path(shelf, ICE, stroke(ICE_D, O))
    for x0, x1, c in ((60, 110, ICE_S), (170, 200, light(ICE, 0.18)), (250, 312, ICE_S)):
        b += poly([(x0, 32), (x1, 32), (x1 - 12, 116), (x0 - 6, 116)], c)
    b += line(40, 50, 34, 100, ICE_L, 3, ' opacity="0.8"') + line(140, 60, 136, 96, ICE_L, 2.5, ' opacity="0.7"')
    b += line(222, 44, 220, 74, ICE_L, 2.5, ' opacity="0.7"')
    b += path(shelf, "none", stroke(ICE_D, O))
    # snowbank top (walk line y 22)
    b += snow_top(6, 314, 22, 20, "bed", 10)
    b += icicles((30, 112, 196, 286), 44, (12, 16, 10, 14))
    return svg(W, H, b)


def plat_bucket():
    W, H = 110, 120
    t, tD, tL = "#4aa3aa", "#25646e", "#86d2d2"
    b = rect(7, 14, 96, 104, dark(t, 0.5), stroke(tD, O))          # dark inside, seen through the plank gaps
    for k, y in enumerate((16, 50, 84)):
        b += '<rect x="9" y="%d" width="92" height="31" rx="3" fill="%s"%s/>' % (y, t, stroke(tD, 3))
        b += rect(12, y + 3, 86, 4, tL, ' opacity="0.75" rx="2"')
        b += rect(12, y + 24, 86, 4, dark(t, 0.15), ' rx="2"')
        b += path("M%d %d Q%d %d %d %d" % (24 + k * 10, y + 15, 44 + k * 10, y + 12, 64 + k * 10, y + 15), "none", stroke(dark(t, 0.22), 2))
        for x in (16, 94):
            b += circle(x, y + 15, 2.2, "#2f4f58")
    # painted white fish on the middle plank + a silvery tail peeking out of the gap
    b += path("M36 66 Q50 56 64 66 Q50 76 36 66 Z", "#f2f8fb", ' opacity="0.9"')
    b += path("M64 66 L74 59 L72 66 L74 73 Z", "#f2f8fb", ' opacity="0.9"')
    b += circle(43, 65, 1.6, t)
    b += path("M100 47 L110 40 L108 48 L110 56 Z", "#b4c8de", stroke("#6b82a6", 2))
    # rope handle on the side
    b += path("M7 34 Q-1 42 7 50", "none", stroke("#8a7a6e", 3))
    b += snow_top(3, 107, 10, 12, "bucket", 5)
    return svg(W, H, b)


def plat_mush():
    W, H = 130, 150
    # little floe under the seal (goes down into the water)
    b = path("M12 104 L118 104 L117 148 L13 148 Z", ICE, stroke(ICE_D, O))
    b += path("M90 112 L117 108 L117 148 L96 148 Z", ICE_S)
    b += path("M8 102 Q8 92 22 92 L108 92 Q122 92 122 102 Q120 112 98 112 L32 112 Q10 112 8 102 Z", SNOW, stroke(SNOW_OL, O))
    fur, furD, furS, belly = "#d8dcea", "#7a74a4", "#b6aed6", "#f7f8fd"
    # fanned tail flippers (right) and a front flipper (front, low)
    b += path("M116 52 Q132 40 129 56 Q133 66 118 70 Z", furS, stroke(furD, 3.5))
    b += path("M116 66 Q131 66 127 80 Q120 84 114 76 Z", furS, stroke(furD, 3.5))
    body = "M6 66 C2 30 7 22 24 22 L106 22 C123 22 128 30 124 60 C120 84 98 96 66 96 C34 96 9 88 6 66 Z"
    b += path(body, fur, stroke(furD, O))
    b += path("M50 94 C92 96 116 84 122 60 C124 50 123 40 120 34 Q114 80 50 90 Z", furS)
    for x, y, r in ((92, 80, 3.2), (104, 72, 2.4), (80, 86, 2.2), (110, 60, 2)):
        b += circle(x, y, r, dark(furS, 0.12))
    # round pale belly on top (the bouncy part)
    b += path("M30 30 Q36 25 56 25 L100 25 Q116 27 117 40 Q112 58 76 60 Q44 60 34 46 Z", belly)
    b += path("M40 30 Q54 27 72 28", "none", stroke("#ffffff", 4))
    b += path("M30 30 Q36 25 56 25 L100 25 Q116 27 117 40 Q112 58 76 60 Q44 60 34 46 Z", "none", stroke(mix(belly, furS, 0.6), 2))
    # face on the left end: big closed sleepy eyes, whisker pads, nose, smile, rosy cheeks
    b += path("M10 52 Q15 47 20 52", "none", stroke("#3e3858", 3))
    b += path("M30 52 Q35 47 40 52", "none", stroke("#3e3858", 3))
    b += ellipse(19, 66, 7, 5.5, "#fbfbfe", stroke(mix(fur, furD, 0.4), 1.5))
    b += ellipse(31, 66, 7, 5.5, "#fbfbfe", stroke(mix(fur, furD, 0.4), 1.5))
    b += path("M21 59 Q25 56 29 59 Q27 63 25 63 Q23 63 21 59 Z", "#5a4a62")
    b += path("M20 72 Q25 76 30 72", "none", stroke("#3e3858", 2.2))
    for dx, dy in ((15, 64), (13, 68), (35, 64), (37, 68)):
        b += circle(dx, dy, 1.1, "#8a84b0")
    b += ellipse(9, 60, 4, 3, "#f3b4c8", ' opacity="0.9"') + ellipse(42, 60, 4, 3, "#f3b4c8", ' opacity="0.9"')
    # front flipper folded on the side
    b += path("M50 84 Q58 100 74 96 Q70 88 58 82 Z", furS, stroke(furD, 3))
    return svg(W, H, b)


def ice_block(x0, x1, y0, y1, inset, seed, c=ICE, cd=ICE_D):
    rng = random.Random(seed)
    body = "M%s %s L%s %s L%s %s L%s %s Z" % (f1(x0), f1(y0), f1(x1), f1(y0), f1(x1 - inset), f1(y1), f1(x0 + inset), f1(y1))
    b = path(body, c, stroke(cd, O))
    w = x1 - x0
    b += poly([(x1 - w * 0.28, y0 + 2), (x1 - 2, y0 + 2), (x1 - inset - 2, y1 - 2), (x1 - w * 0.28 - inset * 0.7, y1 - 2)], ICE_S)
    b += line(x0 + 14, y0 + 12, x0 + 14 + inset * 0.3, y1 - 12, ICE_L, 4, ' opacity="0.8"')
    b += line(x0 + 24, y0 + 18, x0 + 24 + inset * 0.2, y0 + (y1 - y0) * 0.5, ICE_L, 2.5, ' opacity="0.65"')
    # a frosty crack
    cx = x0 + w * rng.uniform(0.45, 0.6)
    cy = y0 + (y1 - y0) * rng.uniform(0.45, 0.6)
    b += path("M%s %s L%s %s L%s %s" % (f1(cx - 10), f1(cy - 6), f1(cx), f1(cy), f1(cx + 6), f1(cy + 12)), "none", stroke(light(c, 0.45), 2))
    b += path(body, "none", stroke(cd, O))
    return b


def plat_pot():
    W, H = 120, 156
    b = ice_block(14, 106, 18, 154, 4, "pot")
    b += snow_top(8, 112, 12, 12, "pot", 5)
    b += icicles((22, 36, 86, 100), 26, (14, 9, 12, 16))
    return svg(W, H, b)


def plat_pot_tall():
    W, H = 120, 210
    b = ice_block(6, 114, 112, 208, 2, "potT2", c="#94d0ea", cd="#4689b2")
    b += snow_top(10, 110, 104, 10, "potTmid", 5)
    b += ice_block(14, 106, 18, 106, 3, "potT1")
    b += snow_top(8, 112, 12, 12, "potTall", 5)
    b += icicles((22, 34, 88, 100), 26, (13, 8, 10, 15))
    b += icicles((20, 98), 116, (12, 9))
    return svg(W, H, b)


# ---------------------------------------------------------------- lantern (60x150)
def lantern():
    W, H = 60, 150
    wood, woodD = "#8a6e5c", "#5c4a40"
    b = rect(25, 58, 10, 96, wood, stroke(woodD, O))
    b += rect(28, 62, 3, 84, light(wood, 0.25), ' opacity="0.7"')
    b += ellipse(30, 147, 20, 5, SNOW, stroke(SNOW_OL, 3))
    b += rect(14, 54, 32, 7, wood, stroke(woodD, 3))
    # ice lantern: frosted glass block with a warm glow at (30,34)
    b += '<rect x="11" y="15" width="38" height="40" rx="7" fill="#cfeef8"%s/>' % stroke("#6aa8cc", O)
    for r, a in ((15, 0.45), (11, 0.6), (7.5, 0.85)):
        b += circle(30, 34, r, "#fff3c4", ' opacity="%s"' % a)
    b += circle(30, 34, 4, "#fffbe8")
    b += rect(15, 19, 4, 28, "#ffffff", ' opacity="0.75" rx="2"')
    b += rect(41, 19, 4, 32, "#9fd0e8", ' opacity="0.6" rx="2"')
    # snow cap on top + a little hanging icicle
    b += path("M8 18 Q8 9 16 9 L44 9 Q52 9 52 18 Q46 22 40 18 Q34 23 28 18 Q22 23 16 18 Q11 22 8 18 Z", SNOW, stroke(SNOW_OL, 3))
    b += path("M14 13 Q20 11 26 12", "none", stroke("#ffffff", 2.5))
    b += path("M30 9 Q30 2 35 2", "none", stroke("#6aa8cc", 2.5))
    b += icicles((40,), 57, (7,))
    return svg(W, H, b)


# ---------------------------------------------------------------- particles
def particles():
    P = {}
    arms = ""
    for k in range(6):
        a = math.pi / 3 * k - math.pi / 2
        ex, ey = 8 + math.cos(a) * 6.6, 8 + math.sin(a) * 6.6
        mx, my = 8 + math.cos(a) * 4.2, 8 + math.sin(a) * 4.2
        arms += "M8 8 L%s %s " % (f1(ex), f1(ey))
        for s in (-1, 1):
            bx, by = mx + math.cos(a + s * 0.9) * 2.2, my + math.sin(a + s * 0.9) * 2.2
            arms += "M%s %s L%s %s " % (f1(mx), f1(my), f1(bx), f1(by))
    P["snow"] = svg(16, 16, '<path d="%s" fill="none"%s/>' % (arms, stroke("#a9c6e4", 3.2))
                    + '<path d="%s" fill="none"%s/>' % (arms, stroke("#ffffff", 1.6)) + circle(8, 8, 1.8, "#ffffff"))
    P["drop"] = svg(16, 16, path("M8 1 Q14 8 13.5 11 Q13 15 8 15 Q3 15 2.5 11 Q2 8 8 1 Z", "#aee3f2", stroke("#4f9cc0", 1.5))
                    + ellipse(6, 10, 1.6, 2.4, "#ffffff", ' opacity="0.9"'))
    P["crystal"] = svg(24, 24, '<g transform="rotate(-18 12 12)">'
                       + poly([(12, 1), (17, 6.5), (17, 17.5), (12, 23), (7, 17.5), (7, 6.5)], "#bfeaf8", stroke("#4f9cc0", 1.5))
                       + poly([(12, 1), (17, 6.5), (17, 17.5), (12, 23)], "#93d4ec")
                       + line(9.5, 7.5, 9.5, 16, "#ffffff", 1.6) + "</g>")
    sp = "M16 2 Q18 14 30 16 Q18 18 16 30 Q14 18 2 16 Q14 14 16 2 Z"
    P["sparkle"] = svg(32, 32, circle(16, 16, 11, "#e8f8ff", ' opacity="0.4"') + path(sp, "#ffffff", stroke("#8fcfea", 1.5))
                       + circle(16, 16, 3.2, "#fffbe8"))
    P["glow"] = svg(16, 16, circle(8, 8, 7.8, "#fff3c4", ' opacity="0.3"') + circle(8, 8, 5.4, "#fff0b8", ' opacity="0.6"')
                    + circle(8, 8, 3, "#fffbea"))
    P["mist"] = svg(64, 64, circle(32, 34, 26, "#ffffff", ' opacity="0.18"') + circle(24, 32, 16, "#ffffff", ' opacity="0.22"')
                    + circle(40, 30, 14, "#ffffff", ' opacity="0.22"') + circle(32, 36, 10, "#ffffff", ' opacity="0.25"'))
    P["star"] = svg(12, 12, circle(6, 6, 5, "#fffbe8", ' opacity="0.3"') + star4(6, 6, 5.6, "#fffdf0") + circle(6, 6, 1.4, "#ffffff"))
    for k, v in P.items():
        write("particles/%s.svg" % k, v)


# ---------------------------------------------------------------- main
OLD = ["levels/gate", "levels/pond", "levels/patch", "levels/night", "windsock.svg",
       "particles/raindrop.svg", "particles/leaf.svg", "particles/petal.svg", "particles/firefly.svg", "particles/wind.svg"]


def main():
    for z in ZONES:
        write("levels/%s/sky.svg" % z, sky(z))
        write("levels/%s/far.svg" % z, far(z))
        write("levels/%s/mid.svg" % z, mid(z))
        write("levels/%s/water.svg" % z, water(z))
    write("levels/palette.json", json.dumps(PALETTE, indent=2) + "\n")
    write("lantern.svg", lantern())
    write("platforms/pad.svg", plat_pad())
    write("platforms/stone.svg", plat_stone())
    write("platforms/bed.svg", plat_bed())
    write("platforms/bucket.svg", plat_bucket())
    write("platforms/mush.svg", plat_mush())
    write("platforms/pot.svg", plat_pot())
    write("platforms/potTall.svg", plat_pot_tall())
    particles()
    # remove the forked garden's art (replaced by the files above)
    for rel in OLD:
        p = os.path.join(OUT, rel)
        if os.path.isdir(p):
            shutil.rmtree(p)
            print("removed", rel)
        elif os.path.isfile(p):
            os.remove(p)
            print("removed", rel)


if __name__ == "__main__":
    main()
