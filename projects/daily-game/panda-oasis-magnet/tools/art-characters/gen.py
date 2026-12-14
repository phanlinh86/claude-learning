#!/usr/bin/env python3
"""Character art generator for Dango's Lucky Oasis.

Writes every character / coin / pickup / HUD / icon SVG into game/assets/default/.
100 % original, hand-built geometry. Python 3 stdlib only.

    python3 tools/art-characters/gen.py

Contract (docs/DESIGN.md, section 4):
  dango_*.svg        viewBox 0 0 120 120, drawn 72x72, ground anchor (60,114),
                     body centre ~(60,64), faces right, no shadow
  tumble_body.svg    viewBox 0 0 100 100, drawn 56x56, centre (50,50), r ~44,
                     rotation-neutral (the renderer spins it), ground point (50,96)
  tumble_face*.svg   same frame, face only (centred ~(50,52)), never rotated
  coin_*.svg         viewBox 0 0 64 64, drawn 40x40, centre (32,32)
  melon.svg          viewBox 0 0 64 64, drawn 36x36, centre (32,32)
  magnet.svg         viewBox 0 0 64 64, drawn 40x40, centre (32,32)
  heart_*.svg        viewBox 0 0 40 36, drawn 26x24
  icon.svg           viewBox 0 0 256 256

Style: outline = darker shade of the fill (never pure black), ~3.5-4 px at
drawn size, one shadow shape + one highlight per part, round joins/caps.
"""
import math
import os
import random

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "..", "game", "assets", "default"))
OBSOLETE = ("tumble_1.svg", "tumble_2.svg", "tumble_dizzy.svg", "shield.svg",
            "coco_1.svg", "coco_2.svg")


# ------------------------------------------------------------------ helpers --
def f(v):
    s = f"{v:.2f}".rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def svg(w, h, body, defs=""):
    d = f"<defs>{defs}</defs>" if defs else ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" '
            f'width="{w}" height="{h}">{d}{body}</svg>\n')


def write(name, content):
    for bad in ("<text", "<script", "<image", "href=\"http", "font", "<filter", "#000\"", "#000000"):
        assert bad not in content, (name, bad)
    with open(os.path.join(OUT, name), "w", encoding="utf-8") as fh:
        fh.write(content)


def ell(cx, cy, rx, ry, fill, ol=None, sw=0, rot=0, extra=""):
    t = f' transform="rotate({f(rot)} {f(cx)} {f(cy)})"' if rot else ""
    s = f' stroke="{ol}" stroke-width="{f(sw)}"' if ol else ""
    return f'<ellipse cx="{f(cx)}" cy="{f(cy)}" rx="{f(rx)}" ry="{f(ry)}" fill="{fill}"{s}{t}{extra}/>'


def path(d, fill="none", ol=None, sw=0, extra=""):
    s = f' stroke="{ol}" stroke-width="{f(sw)}" stroke-linejoin="round" stroke-linecap="round"' if ol else ""
    return f'<path d="{d}" fill="{fill}"{s}{extra}/>'


def line(d, col, w, extra=""):
    return (f'<path d="{d}" fill="none" stroke="{col}" stroke-width="{f(w)}" '
            f'stroke-linecap="round" stroke-linejoin="round"{extra}/>')


def oline(d, col, ol, w, sw):
    """A stroked line with an outline: thick dark stroke under a thinner one."""
    return line(d, ol, w + 2 * sw) + line(d, col, w)


def g(body, tf="", extra=""):
    return f'<g transform="{tf}"{extra}>{body}</g>' if (tf or extra) else body


def clip(cid, shape, body):
    return f'<clipPath id="{cid}">{shape}</clipPath><g clip-path="url(#{cid})">{body}</g>'


def spiral(cx, cy, r, turns, col, w):
    p = []
    n = 28
    for i in range(n + 1):
        t = i / n
        a = t * turns * 2 * math.pi
        rr = r * (0.12 + 0.88 * t)
        p.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    d = "M" + " L".join(f"{f(x)},{f(y)}" for x, y in p)
    return line(d, col, w)


def polar(cx, cy, r, deg):
    a = math.radians(deg)
    return cx + r * math.cos(a), cy + r * math.sin(a)


def pts(ps):
    return " ".join(f"{f(x)},{f(y)}" for x, y in ps)


def poly_d(ps):
    return "M" + " L".join(f"{f(x)},{f(y)}" for x, y in ps) + " Z"


def star_d(cx, cy, ro, ri, n=5, rot=-90):
    return poly_d([polar(cx, cy, ro if i % 2 == 0 else ri, rot + i * 180 / n) for i in range(2 * n)])


def heart_d(cx, cy, s):
    """Small heart centred on (cx, cy), roughly 2s wide."""
    return (f"M{f(cx)},{f(cy + s)} C{f(cx - 1.4 * s)},{f(cy)} {f(cx - 1.2 * s)},{f(cy - 1.2 * s)} "
            f"{f(cx)},{f(cy - 0.5 * s)} C{f(cx + 1.2 * s)},{f(cy - 1.2 * s)} {f(cx + 1.4 * s)},{f(cy)} "
            f"{f(cx)},{f(cy + s)} Z")


# -------------------------------------------------------------------- Dango --
P = dict(
    wht="#f7f5f0", wht_sh="#e2dbd0", wht_ol="#5f574f",
    blk="#2e2a33", blk_hl="#55505c", blk_ol="#1c1820",
    pad="#6a5f6e",
    eye_w="#ffffff", eye="#2a1d14",
    nose="#3a2c2a", mouth="#5a3a34", tongue="#ff8f9c", blush="#ff9a9a",
    kch="#ff8a2a", kch_sh="#e0621a", kch_hl="#ffc48a", kch_ol="#9a4210",
    tea="#1fa3a0", tea_sh="#16807e", tea_hl="#5fcfc8", tea_ol="#0d5856",
    gold="#f2c13a", gold_sh="#c8921e", gold_ol="#8c6110",
    rose="#e8667a",
)
SW = 6.0            # 0.6 px/unit -> 3.6 px drawn
SW_S = 3.6          # smaller parts
HEAD = (66, 42, 24)  # head cx, cy, r: y 18..66
BODY = (60, 76, 27, 22)  # body cx, cy, rx, ry: y 54..98


def carpet_wave(pose):
    """Vertical offset of the carpet's front edge along u in 0..1."""
    if pose == "walk1":
        return lambda u: -3.6 * math.sin(2.5 * math.pi * u)
    if pose == "walk2":
        return lambda u: 3.6 * math.sin(2.5 * math.pi * u)
    return lambda u: 0.0


def carpet(pose):
    """Teal flying carpet, seen at a slant, y ~92..112. Returns (behind, front-lip)."""
    w = carpet_wave(pose)
    yb, yf, th = 93.0, 105.0, 4.2

    def back(u):
        return 17 + 86 * u, yb + 0.5 * w(u)

    def front(u):
        return 7 + 106 * u, yf + w(u)

    def pt(u, v):
        (x0, y0), (x1, y1) = back(u), front(u)
        return x0 + (x1 - x0) * v, y0 + (y1 - y0) * v

    N = 24
    us = [i / N for i in range(N + 1)]
    top = [back(u) for u in us] + [front(u) for u in reversed(us)]
    o = ""
    # thickness: the front side band
    band = [front(u) for u in us] + [(x, y + th) for (x, y) in (front(u) for u in reversed(us))]
    o += path(poly_d(band), P["tea_sh"], P["tea_ol"], SW * 0.8)
    o += path(poly_d(top), P["tea"], P["tea_ol"], SW * 0.8)
    # gold border (inset loop)
    loop = ([pt(u, 0.2) for u in [0.05 + 0.9 * u for u in us]] +
            [pt(u, 0.78) for u in reversed([0.05 + 0.9 * u for u in us])])
    o += path(poly_d(loop), "none", P["gold"], 2.6)
    # little rose/gold diamonds on the corners of the field + one in the middle
    for (u, v) in ((0.12, 0.5), (0.88, 0.5)):
        x, y = pt(u, v)
        o += path(f"M{f(x - 3.6)},{f(y)} L{f(x)},{f(y - 2.6)} L{f(x + 3.6)},{f(y)} L{f(x)},{f(y + 2.6)} Z",
                  P["rose"], P["gold_sh"], 1.2)
    # sheen on the back edge
    o += line("M" + " L".join(f"{f(x)},{f(y + 1.8)}" for (x, y) in (back(u) for u in us[2:-2])),
              P["tea_hl"], 1.6, extra=' opacity="0.8"')
    # front lip: gold stripe along the band, re-stroked outline, tassels
    lip = line("M" + " L".join(f"{f(x)},{f(y + th * 0.5)}" for (x, y) in (front(u) for u in us[1:-1])),
               P["gold"], 1.8)
    swing = {"walk1": -3.2, "walk2": 3.2}.get(pose, 0.0)
    for u in (0.0, 1.0):
        x, y = front(u)
        bx, by = x + (-3.5 if u == 0 else 3.5) + swing, y + th + 4.2
        lip += oline(f"M{f(x)},{f(y + th * 0.5)} L{f(bx)},{f(by)}", P["gold"], P["gold_ol"], 1.8, 1.1)
        lip += ell(bx, by + 0.4, 2.6, 2.2, P["gold"], P["gold_ol"], 1.3)
    for u in (0.0, 1.0):          # back corners: short tassels peeking out
        x, y = back(u)
        bx = x + (-4.5 if u == 0 else 4.5)
        lip += oline(f"M{f(x)},{f(y)} L{f(bx)},{f(y + 1.5)}", P["gold"], P["gold_ol"], 1.6, 1.0)
        lip += ell(bx, y + 1.8, 2.1, 1.8, P["gold"], P["gold_ol"], 1.2)
    return o, lip


def neckerchief():
    o = path("M47,62 Q66,72 86,61 L84,68 Q66,79 49,69 Z", P["kch"], P["kch_ol"], SW_S)
    tri = "M54,67 Q66,74 78,66 L67,84 Z"
    o += path(tri, P["kch"], P["kch_ol"], SW_S)
    o += path("M60,70 Q66,73 72,69 L67,79 Z", P["kch_sh"])
    o += ell(78, 66, 4, 3.4, P["kch"], P["kch_ol"], 2.4)  # knot at the front side
    o += ell(52, 66.5, 3, 1.3, P["kch_hl"], rot=10)
    return o


def ears(hx, hy, r):
    o = ""
    for (ex, ey) in ((hx - 0.72 * r, hy - 0.72 * r), (hx + 0.62 * r, hy - 0.85 * r)):
        o += ell(ex, ey, 0.36 * r, 0.36 * r, P["blk"], P["blk_ol"], SW_S)
        o += ell(ex + 0.5, ey + 0.8, 0.17 * r, 0.17 * r, P["pad"])
    return o


def head(expr):
    hx, hy, r = HEAD
    o = ears(hx, hy, r)
    o += ell(hx, hy, r, r * 0.93, P["wht"], P["wht_ol"], SW * 0.75)
    o += clip("hd", f'<ellipse cx="{hx}" cy="{hy}" rx="{r - 1}" ry="{f(r * 0.93 - 1)}"/>',
              ell(hx - 2, hy + 16, r * 0.9, r * 0.5, P["wht_sh"]) + ell(hx + 2, hy + 2, r * 1.05, r * 0.86, P["wht"]))
    o += ell(hx + 7, hy - 15, 6, 2.6, "#ffffff", rot=18)
    # eye patches (3/4 view: shifted to the right / front)
    eL, eR = (59, 42), (78, 41)
    o += ell(eL[0], eL[1] + 1, 6.8, 8.8, P["blk"], rot=28)
    o += ell(eR[0], eR[1] + 1, 6.4, 8.4, P["blk"], rot=-24)
    if expr == "open":
        for (x, y) in (eL, eR):
            o += ell(x + 0.6, y, 4.3, 4.8, P["eye_w"])
            o += ell(x + 1.4, y + 0.6, 2.9, 3.4, P["eye"])
            o += ell(x + 2.2, y - 0.9, 1.25, 1.25, P["eye_w"])
    elif expr == "happy":
        for (x, y) in (eL, eR):
            o += line(f"M{f(x - 3.6)},{f(y + 2)} Q{f(x + 0.5)},{f(y - 4.5)} {f(x + 4.4)},{f(y + 2)}",
                      P["eye_w"], 2.4)
    elif expr == "dizzy":
        for (x, y) in (eL, eR):
            o += ell(x + 0.6, y, 4.6, 4.8, P["eye_w"])
            o += spiral(x + 0.6, y, 3.8, 1.6, P["eye"], 1.4)
    else:  # sleep
        for (x, y) in (eL, eR):
            o += line(f"M{f(x - 3.6)},{f(y)} Q{f(x + 0.4)},{f(y + 3.6)} {f(x + 4.2)},{f(y)}",
                      P["eye_w"], 2.2)
    # muzzle, nose, mouth
    o += ell(72, 54, 9, 6.4, "#fffdf8")
    o += ell(73, 50.6, 3.6, 2.6, P["nose"])
    o += ell(72.2, 49.6, 1.2, 0.7, "#8a7a78")
    mx, my = 73, 54
    if expr == "happy":
        o += path(f"M{mx - 5},{my} Q{mx},{my + 1} {mx + 5},{my - 0.5} Q{mx + 4},{my + 6} {mx},{my + 6} "
                  f"Q{mx - 4},{my + 6} {mx - 5},{my} Z", P["mouth"], P["mouth"], 1.2)
        o += path(f"M{mx - 2.6},{my + 4.2} Q{mx},{my + 2.4} {mx + 2.6},{my + 4} Q{mx},{my + 6} {mx - 2.6},{my + 4.2} Z",
                  P["tongue"])
    elif expr == "dizzy":
        o += line(f"M{mx - 5},{my + 1.5} q1.7,-2 3.4,0 q1.7,2 3.4,0 q1.7,-2 3.4,0", P["mouth"], 1.6)
    elif expr == "sleep":
        o += ell(mx, my + 1.6, 1.6, 1.4, P["mouth"])
    else:
        o += line(f"M{mx},{my - 1.4} L{mx},{my + 0.4} M{mx - 4},{my} Q{mx - 2},{my + 3} {mx},{my + 0.4} "
                  f"Q{mx + 2},{my + 3} {mx + 4},{my}", P["mouth"], 1.6)
    o += ell(54, 54, 4.2, 2.6, P["blush"], extra=' opacity="0.6"')
    o += ell(86, 52, 3, 2.3, P["blush"], extra=' opacity="0.6"')
    return o


def arm(pose, near):
    """Black arm from the shoulder; paws rest on the knees, or are raised."""
    if near:
        sx, sy = 80, 66
        ex, ey = {"happy": (96, 40), "hurt": (90, 80)}.get(pose, (80, 86))
    else:
        sx, sy = 40, 66
        ex, ey = {"happy": (26, 42), "hurt": (36, 82)}.get(pose, (44, 86))
    d = f"M{sx},{sy} Q{f((sx + ex) / 2 + (6 if near else -6))},{f((sy + ey) / 2)} {ex},{ey}"
    col = P["blk"]
    o = oline(d, col, P["blk_ol"], 11, 2.6)
    if pose == "happy":
        o += ell(ex, ey, 4, 4, P["pad"])
        o += ell(ex - 2.4, ey - 4, 1.3, 1.3, P["pad"])
        o += ell(ex + 2.4, ey - 4, 1.3, 1.3, P["pad"])
    elif near:
        o += line(f"M{sx + 2},{sy + 4} Q{sx + 5},{sy + 10} {sx + 3},{sy + 14}", P["blk_hl"], 2)
    return o


def legs():
    o = ""
    # crossed legs: far foot pokes out on the right, near foot on the left
    o += ell(76, 95, 16, 8, P["blk"], P["blk_ol"], SW * 0.8, rot=8)
    o += ell(44, 95, 16, 8, P["blk"], P["blk_ol"], SW * 0.8, rot=-8)
    o += ell(30.5, 94.5, 4.6, 5, P["pad"], rot=-10)       # sole of the near foot
    o += ell(89.5, 95, 4.4, 4.6, P["pad"], rot=10)
    o += line("M50,90 Q58,88 64,91", P["blk_hl"], 1.8)
    return o


def body():
    cx, cy, rx, ry = BODY
    o = ell(cx, cy, rx, ry, P["wht"], P["wht_ol"], SW * 0.8)
    o += clip("bd", f'<ellipse cx="{cx}" cy="{cy}" rx="{rx - 1}" ry="{ry - 1}"/>',
              ell(cx - 8, cy + 8, rx, ry, P["wht_sh"]) + ell(cx + 4, cy - 3, rx - 1, ry - 1, P["wht"]))
    return o


def dango_sitting(pose):
    expr = {"idle": "open", "walk1": "open", "walk2": "open", "happy": "happy", "hurt": "dizzy"}[pose]
    back, lip = carpet(pose)
    o = back + lip
    o += arm(pose, False)
    o += body()
    o += legs()
    o += arm(pose, True)
    o += neckerchief()
    o += head(expr)
    return o


def dango_sleep():
    """Curled up on the flat carpet (edges rolled up), eyes closed."""
    back, lip = carpet("idle")
    o = back + lip
    # rolled-up ends of the carpet
    for (x, y) in ((11, 102), (109, 102)):
        o += ell(x, y, 5.5, 7.5, P["tea"], P["tea_ol"], SW * 0.6)
        o += ell(x, y, 2.4, 3.6, P["tea_sh"])
        o += line(f"M{x - 4},{y - 5} Q{x},{y - 8} {x + 4},{y - 5}", P["gold"], 1.6)
    # round curled body, lying low on the carpet (back to the left, head on the right)
    cx, cy, rx, ry = 50, 88, 32, 17
    o += ell(22, 99, 9, 6, P["blk"], P["blk_ol"], SW * 0.7, rot=-15)        # back foot
    o += ell(cx, cy, rx, ry, P["wht"], P["wht_ol"], SW * 0.85)
    o += clip("sb", f'<ellipse cx="{cx}" cy="{cy}" rx="{rx - 1}" ry="{ry - 1}"/>',
              ell(cx - 4, cy + 10, rx, ry * 0.6, P["wht_sh"]) + ell(cx, cy - 1, rx, ry - 2, P["wht"]))
    o += ell(40, 102, 11, 5.5, P["blk"], P["blk_ol"], SW * 0.7)           # tucked front foot
    o += ell(32, 101.5, 3.2, 2.8, P["pad"])
    o += oline("M58,80 Q72,86 80,98", P["blk"], P["blk_ol"], 10, 2.4)     # arm curled to the front
    # head resting on the paw, tilted, overlapping the body's front end
    band = path("M47,62 Q66,72 86,61 L84,68 Q66,79 49,69 Z", P["kch"], P["kch_ol"], SW_S)
    o += g(band + head("sleep"), "translate(84 76) rotate(12) scale(0.9) translate(-66 -42)")
    o += ell(84, 101, 9, 5, P["blk"], P["blk_ol"], SW * 0.7)              # paw under the chin
    o += ell(88, 101, 3, 2.4, P["pad"])
    return o


def dango(pose):
    if pose == "sleep":
        return svg(120, 120, dango_sleep())
    return svg(120, 120, dango_sitting(pose))


# ---------------------------------------------------------------- tumbleweed --
T = dict(tan="#c9a06a", tan_sh="#a47b46", tan_hl="#ead1a0", tan_ol="#6e4d24",
         patch="#efdcb2", patch_ol="#b99360",
         eye_w="#ffffff", eye="#3b2614", brow="#5a3a1c", blush="#f0a08a")


def tumble_body():
    rnd = random.Random(7)
    cx = cy = 50
    R = 43
    back, front = [], []
    # soft fill so the ball reads on sand, but the gaps still show through
    o = f'<circle cx="50" cy="50" r="{R}" fill="{T["tan_sh"]}" fill-opacity="0.26"/>'
    # loops of twig spread evenly over the disc (rotation-neutral), clipped to the ball
    loops = []
    for (ring, n, rxr, ryr) in ((25, 8, (15, 19), (8, 12)), (11, 5, (13, 17), (7, 10)), (0, 1, (10, 10), (6, 6))):
        off = rnd.uniform(0, 360)
        for i in range(n):
            a = off + i * 360 / n + rnd.uniform(-10, 10)
            lx, ly = polar(cx, cy, ring + rnd.uniform(-2, 2), a)
            rot = rnd.uniform(0, 180)
            loops.append((lx, ly, rnd.uniform(*rxr), rnd.uniform(*ryr), rot, len(loops) % 3 == 0))
    lb = "".join(ell(lx, ly, rx, ry, "none", T["tan_ol"], 5.2, rot) for (lx, ly, rx, ry, rot, d) in loops)
    lf = "".join(ell(lx, ly, rx, ry, "none", T["tan_sh"] if d else T["tan"], 2.6, rot)
                 for (lx, ly, rx, ry, rot, d) in loops)
    o += clip("tb", f'<circle cx="50" cy="50" r="{R - 1}"/>', lb + lf)
    # outer rim: a rough ring of twig arcs
    rim_d = []
    for i in range(10):
        a0 = i * 36 + rnd.uniform(-4, 4)
        a1 = a0 + 44
        r0 = R - rnd.uniform(0, 2.5)
        x0, y0 = polar(cx, cy, r0, a0)
        x1, y1 = polar(cx, cy, r0, a1)
        rim_d.append(f"M{f(x0)},{f(y0)} A{f(r0)},{f(r0)} 0 0 1 {f(x1)},{f(y1)}")
    for d in rim_d:
        back.append(line(d, T["tan_ol"], 6.2))
    for d in rim_d:
        front.append(line(d, T["tan"], 3.4))
    # short twig spikes poking out
    spikes = []
    for i in range(12):
        a = i * 30 + 15 + rnd.uniform(-6, 6)
        x0, y0 = polar(cx, cy, R - 5, a)
        x1, y1 = polar(cx, cy, R + 2.5, a + rnd.choice((-14, 14)))
        spikes.append(f"M{f(x0)},{f(y0)} L{f(x1)},{f(y1)}")
    for d in spikes:
        back.append(line(d, T["tan_ol"], 4.6))
    for d in spikes:
        front.append(line(d, T["tan"], 2))
    o += "".join(back) + "".join(front)
    # a few small light flecks (symmetric around the ring, so rotation-neutral)
    for i in range(6):
        x, y = polar(cx, cy, 30 + (i % 2) * 6, i * 60 + 20)
        o += ell(x, y, 1.8, 1.8, T["tan_hl"])
    return svg(100, 100, o)


def tumble_face(dizzy):
    o = ell(50, 53, 24, 18, T["patch"], T["patch_ol"], 3, extra=' fill-opacity="0.96"')
    o += ell(54, 48, 15, 7, "#f8ebcc", extra=' opacity="0.8"')
    ey = 50
    for s in (-1, 1):
        ex = 50 + s * 10
        o += ell(ex, ey, 6, 6.4, T["eye_w"], T["tan_ol"], 1.8)
        if dizzy:
            o += spiral(ex, ey, 4.6, 1.6, T["eye"], 1.7)
        else:
            o += ell(ex - s * 1.2, ey + 1.2, 3.3, 3.7, T["eye"])
            o += ell(ex - s * 1.2 + 1.1, ey - 0.3, 1.2, 1.2, T["eye_w"])
            # grumpy brow: outer end high, inner end low
            o += line(f"M{f(ex + s * 6.5)},{f(ey - 10)} L{f(ex - s * 4.5)},{f(ey - 6.4)}", T["brow"], 3)
        o += ell(50 + s * 18, ey + 8, 3.6, 2.2, T["blush"], extra=' opacity="0.85"')
    my = 62
    if dizzy:
        o += line(f"M43.6,{my} q1.6,-2.4 3.2,0 q1.6,2.4 3.2,0 q1.6,-2.4 3.2,0 q1.6,2.4 3.2,0", T["brow"], 2.2)
    else:
        o += line(f"M45.5,{my + 1.5} Q50,{my - 2.6} 54.5,{my + 1.5}", T["brow"], 2.6)  # pout
    return svg(100, 100, o)


# ------------------------------------------------------------------- coins --
HALO_C = "#fff6dc"
HALO = ('<radialGradient id="halo" cx="0.5" cy="0.5" r="0.5">'
        f'<stop offset="0" stop-color="{HALO_C}" stop-opacity="0.95"/>'
        f'<stop offset="0.72" stop-color="{HALO_C}" stop-opacity="0.85"/>'
        f'<stop offset="1" stop-color="{HALO_C}" stop-opacity="0"/></radialGradient>')
COINS = [  # fill, shade, highlight, outline
    ("#ffc928", "#e29a12", "#fff1a0", "#9a6406"),   # 0 gold, round, star
    ("#a9c9ec", "#7aa2cf", "#e6f2ff", "#3d6590"),   # 1 silver-blue, octagon, square hole
    ("#ec6a2c", "#c24a18", "#ffb98a", "#82300c"),   # 2 copper, scalloped, heart
    ("#44d1b0", "#2a9e88", "#b8f4e6", "#136a5c"),   # 3 jade (light blue-green: clear of copper for colour-blind kids), hexagon, ring
]
SW_C = 5.4   # 0.625 px/unit -> 3.4 px drawn


def coin_shape(kind, cx=32, cy=32):
    if kind == 0:
        return f"M{cx - 22},{cy} A22,22 0 1 0 {cx + 22},{cy} A22,22 0 1 0 {cx - 22},{cy} Z"
    if kind == 1:
        return poly_d([polar(cx, cy, 23, 22.5 + i * 45) for i in range(8)])
    if kind == 2:
        n, R, b = 10, 19.5, 4.6
        d = ""
        for i in range(n):
            a0 = i * 360 / n
            a1 = (i + 1) * 360 / n
            x0, y0 = polar(cx, cy, R, a0)
            x1, y1 = polar(cx, cy, R, a1)
            if i == 0:
                d = f"M{f(x0)},{f(y0)}"
            d += f" A{f(b)},{f(b)} 0 0 1 {f(x1)},{f(y1)}"
        return d + " Z"
    return poly_d([polar(cx, cy, 24, -90 + i * 60) for i in range(6)])


def coin(kind, with_defs=True):
    fill, sh, hl, ol = COINS[kind]
    cx = cy = 32
    d = coin_shape(kind)
    o = '<circle cx="32" cy="32" r="31.5" fill="url(#halo)"/>'
    if kind == 1:   # square hole: cut it out of the coin with evenodd
        hole = poly_d([(25.5, 25.5), (38.5, 25.5), (38.5, 38.5), (25.5, 38.5)])
        dd = d + " " + hole
        o += path(dd, fill, ol, SW_C, extra=' fill-rule="evenodd"')
        o += clip(f"c{kind}", f'<path d="{dd}" fill-rule="evenodd"/>',
                  ell(28, 40, 26, 22, sh) + ell(34, 28, 24, 20, fill))
        o += path(dd, "none", ol, SW_C)
        inner = poly_d([polar(cx, cy, 16.5, 22.5 + i * 45) for i in range(8)])
        o += path(inner, "none", hl, 1.8, extra=' opacity="0.9"')
        o += path(hole, "none", ol, 2)
    else:
        o += path(d, fill, ol, SW_C)
        o += clip(f"c{kind}", f'<path d="{d}"/>', ell(28, 40, 26, 22, sh) + ell(34, 28, 24, 20, fill))
        o += path(d, "none", ol, SW_C)
    if kind == 0:
        o += f'<circle cx="32" cy="32" r="16.5" fill="none" stroke="{sh}" stroke-width="1.8"/>'
        o += path(star_d(32, 33, 11.5, 5, 5), hl, ol, 2.2)
    elif kind == 2:
        o += f'<circle cx="32" cy="32" r="13" fill="none" stroke="{sh}" stroke-width="1.8"/>'
        o += path(heart_d(32, 32.5, 7.2), "#ffd8c2", ol, 2.2)
    elif kind == 3:
        inner = poly_d([polar(cx, cy, 15.5, -90 + i * 60) for i in range(6)])
        o += path(inner, "none", sh, 1.8)
        o += f'<circle cx="32" cy="32" r="7.6" fill="none" stroke="{ol}" stroke-width="6.4"/>'
        o += f'<circle cx="32" cy="32" r="7.6" fill="none" stroke="{hl}" stroke-width="3.2"/>'
    # glint on the upper left
    o += line("M17.5,25 Q20,18.5 26,16", "#ffffff", 2.8, extra=' opacity="0.85"')
    return svg(64, 64, o, HALO if with_defs else "")


# ------------------------------------------------------------------- melon --
def melon():
    M = dict(rind="#4fb548", rind_sh="#2f8a34", rind_ol="#1f5e24", pith="#effad6",
             flesh="#ff5b6e", flesh_sh="#e23d55", flesh_hl="#ffa3ad", flesh_ol="#a3243a",
             seed="#4a2a2e")
    o = ""
    # slice: a wedge, point up, rind arc at the bottom
    rind = "M32,6 L57,40 A30,22 0 0 1 7,40 Z"
    o += path(rind, M["rind"], M["rind_ol"], 5.4)
    o += clip("mr", f'<path d="{rind}"/>', ell(32, 62, 30, 12, M["rind_sh"]))
    pith = "M32,8 L54,38.5 A27,18 0 0 1 10,38.5 Z"
    o += path(pith, M["pith"])
    flesh = "M32,9 L51,35.5 A24,14.5 0 0 1 13,35.5 Z"
    o += path(flesh, M["flesh"], M["flesh_ol"], 2.6)
    o += clip("mf", f'<path d="{flesh}"/>', ell(38, 50, 22, 14, M["flesh_sh"]))
    for (x, y, r) in ((26, 31, -20), (38, 31, 20), (32, 23, 0), (32, 38, 0), (22, 39, -30), (42, 39, 30)):
        o += ell(x, y, 1.6, 2.6, M["seed"], rot=r)
    o += ell(31, 22.5, 0.5, 0.9, "#ffffff", extra=' opacity="0.6"')
    o += path(heart_d(26.5, 18.5, 3.1), "#ffffff", extra=' opacity="0.9"')   # tiny heart shine
    o += line("M14,44 Q22,50 32,51", "#a8e39a", 2.2, extra=' opacity="0.9"')  # rind highlight
    return svg(64, 64, o)


# ------------------------------------------------------------------ magnet --
def magnet():
    R = dict(red="#e53a3a", red_sh="#b82526", red_hl="#ff8a80", red_ol="#7e1518",
             sil="#e4ebf1", sil_sh="#b4c2cf", sil_ol="#5c6f80")
    o = '<circle cx="32" cy="32" r="31.5" fill="url(#halo)"/>'
    ro, ri, cx, cy, top = 19, 8.5, 31, 34, 11
    shape = (f"M{cx - ro},{top} L{cx - ro},{cy} A{ro},{ro} 0 0 0 {cx + ro},{cy} L{cx + ro},{top} "
             f"L{cx + ri},{top} L{cx + ri},{cy} A{ri},{ri} 0 0 1 {cx - ri},{cy} L{cx - ri},{top} Z")
    o += path(shape, R["red"], R["red_ol"], SW_C)
    o += clip("mg", f'<path d="{shape}"/>',
              ell(cx + 8, cy + 16, 22, 12, R["red_sh"]) +
              f'<rect x="{cx - ro - 2}" y="{top - 2}" width="{2 * ro + 4}" height="11" fill="{R["sil"]}"/>' +
              f'<rect x="{cx - ro - 2}" y="{top + 6}" width="{2 * ro + 4}" height="3" fill="{R["sil_sh"]}"/>')
    o += path(shape, "none", R["red_ol"], SW_C)
    o += line(f"M{cx - ro},{top + 9} L{cx - ri},{top + 9} M{cx + ri},{top + 9} L{cx + ro},{top + 9}",
              R["sil_ol"], 2)
    o += line(f"M{cx - ro + 3.5},{top + 13} L{cx - ro + 3.5},{cy + 1} Q{cx - ro + 5},{cy + 10} {cx - 7},{cy + 14}",
              R["red_hl"], 2.6)
    # sparkle
    o += path(star_d(53, 12, 8, 2.4, 4, -90), "#fff4b8", "#d9a520", 1.4)
    o += ell(46.5, 21.5, 1.6, 1.6, "#ffe27a")
    return svg(64, 64, o, HALO)


# ------------------------------------------------------------------ hearts --
HEART = "M20,32 C9,25 3,18 3,11.5 C3,6 7,3 11.5,3 C15.5,3 18.5,5.5 20,9 C21.5,5.5 24.5,3 28.5,3 C33,3 37,6 37,11.5 C37,18 31,25 20,32 Z"


def heart(full):
    if full:
        o = path(HEART, "#ff4d6a", "#a8213b", 5.4)
        o += clip("ht", f'<path d="{HEART}"/>', ell(14, 24, 18, 14, "#d9344f") + ell(18, 16, 19, 14, "#ff4d6a"))
        o += ell(11.5, 10, 4, 2.6, "#ffb3c1", rot=-30)
    else:
        o = path(HEART, "#efe2e6", "#9e8890", 5.4, extra=' fill-opacity="0.85"')
        o += path("M20,26 C13,21 9,17 9,12.5", fill="none", ol="#d2c0c6", sw=2.2)
    return svg(40, 36, o)


# -------------------------------------------------------------------- icon --
def icon():
    o = f'<circle cx="128" cy="128" r="120" fill="{P["tea"]}" stroke="{P["tea_ol"]}" stroke-width="10"/>'
    o += f'<circle cx="128" cy="128" r="104" fill="none" stroke="{P["gold"]}" stroke-width="6"/>'
    o += ell(84, 70, 34, 14, P["tea_hl"], rot=-32, extra=' opacity="0.6"')
    # Dango's head + kerchief, scaled up (shares Dango's geometry)
    hd = neckerchief() + head("open")
    o += g(hd, "translate(-30 22) scale(2.3)")
    # a gold star coin at the top-right
    c = coin(0, with_defs=False).split(">", 1)[1].rsplit("</svg>", 1)[0]
    o += g(c, "translate(150 120) scale(1.4)")
    return svg(256, 256, o, HALO)


# -------------------------------------------------------------------- main --
def main():
    os.makedirs(OUT, exist_ok=True)
    for p in ("idle", "walk1", "walk2", "happy", "hurt", "sleep"):
        write(f"dango_{p}.svg", dango(p))
    write("tumble_body.svg", tumble_body())
    write("tumble_face.svg", tumble_face(False))
    write("tumble_face_dizzy.svg", tumble_face(True))
    for k in range(4):
        write(f"coin_{k}.svg", coin(k))
    write("melon.svg", melon())
    write("magnet.svg", magnet())
    write("heart_full.svg", heart(True))
    write("heart_empty.svg", heart(False))
    write("icon.svg", icon())
    for n in OBSOLETE:
        p = os.path.join(OUT, n)
        if os.path.exists(p):
            os.remove(p)
    print("wrote character SVGs to", OUT)


if __name__ == "__main__":
    main()
