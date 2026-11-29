#!/usr/bin/env python3
"""Character art generator for Bizzy's Frosty Kitchen.

Writes every character / flake / pickup / HUD / icon SVG into game/assets/default/.
100 % original, hand-built geometry. Python 3 stdlib only.

    python3 tools/art-characters/gen.py

Contract (docs/DESIGN.md, section 4):
  bizzy_*.svg   viewBox 0 0 120 120, drawn 72x72, ground anchor (60,114), body
                centre ~(60,64), faces right, no shadow (the renderer draws it)
  jelly_*.svg   viewBox 0 0 100 80,  drawn 56x45, ground point (50,76), symmetric
  flake_*.svg   viewBox 0 0 64 64,   drawn 40x40, centre (32,32)
  honey.svg     viewBox 0 0 64 64,   drawn 36x36, centre (32,32)
  shield.svg    viewBox 0 0 120 120, drawn 92x92, centre (60,60)
  heart_*.svg   viewBox 0 0 40 36,   drawn 26x24
  icon.svg      viewBox 0 0 256 256

Style: outline = darker shade of the fill (never pure black), ~3.5-4 px at
drawn size, one shadow shape + one highlight per part, round joins/caps.
"""
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "..", "game", "assets", "default"))
OBSOLETE = ("coco_1.svg", "coco_2.svg")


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


# -------------------------------------------------------------------- Bizzy --
B = dict(
    yel="#ffc93c", yel_sh="#f0a21f", yel_hl="#fff0a6", yel_ol="#a8650f",
    brn="#5a3a22", brn_hl="#7d5636", brn_ol="#3a2414",
    red="#e8423f", red_sh="#b92f31", red_hl="#ff8a78", red_ol="#8c1d22",
    wing="#e8f6ff", wing_far="#cfe6f7", wing_ol="#6f9fc4", wing_vein="#a9cde6",
    eye="#3a2414", eye_w="#ffffff", blush="#ff8f86", mouth="#9c3a2a", tongue="#ff8f9c",
)
SW_B = 6.4                      # 0.6 px/unit -> 3.85 px drawn
ABD = (46, 76, 30, 24)          # abdomen cx, cy, rx, ry: x 16..76, y 52..100
HEAD = (74, 50, 27)             # head cx, cy, r:          x 47..101, y 23..77
HINGE = (44, 54)                # wing root (top of the abdomen, behind the head)
NECK = (66, 74)                 # head tilt pivot


def bz_wing(angle, near, scale=1.0):
    """Wing hinged at HINGE; angle in degrees from straight up (negative = back)."""
    hx, hy = HINGE
    if not near:
        hx, hy = hx + 8, hy - 3
        angle += 14
    L = 21 * scale
    fill = B["wing"] if near else B["wing_far"]
    o = ell(hx, hy - L, 12.5 * scale, L, fill, B["wing_ol"], SW_B * 0.75,
            extra=' fill-opacity="0.9"')
    o += line(f"M{f(hx)},{f(hy - 3)} Q{f(hx - 3 * scale)},{f(hy - L)} {f(hx)},{f(hy - 1.75 * L)}",
              B["wing_vein"], 2.2)
    if near:
        o += ell(hx + 4.5 * scale, hy - 1.35 * L, 3 * scale, 6.5 * scale, "#ffffff",
                 extra=' opacity="0.9"')
    return g(o, f"rotate({f(angle)} {f(hx)} {f(hy)})")


def bz_abdomen():
    cx, cy, rx, ry = ABD
    shape = f'<ellipse cx="{cx}" cy="{cy}" rx="{rx - 1}" ry="{ry - 1}"/>'
    o = ell(cx, cy, rx, ry, B["yel"], B["yel_ol"], SW_B)
    inner = ell(cx, cy, rx, ry, B["yel_sh"]) + ell(cx + 5, cy - 6, rx - 1, ry - 2, B["yel"])
    # two brown stripes (curved bands across the fuzzy abdomen)
    for x0 in (24, 41):
        inner += line(f"M{x0 + 5},{cy - ry - 4} Q{x0 - 4},{cy} {x0 + 4},{cy + ry + 4}", B["brn"], 9)
        inner += line(f"M{x0 + 3},{cy - ry + 6} Q{x0 - 2},{cy - 12} {x0 - 1},{cy - 6}", B["brn_hl"], 2.2)
    o += clip("abd", shape, inner)
    # re-stroke so the stripes do not eat into the outline
    o += ell(cx, cy, rx, ry, "none", B["yel_ol"], SW_B)
    # fuzzy highlight on the round (stinger-free) bottom
    o += ell(26, 63, 4.5, 2.6, B["yel_hl"], rot=-35)
    return o


def bz_legs(pose):
    o = ""
    if pose == "sleep":
        return o
    for (x, y, rot, near) in ((40, 98, 12, False), (56, 98, -8, True)):
        dx = {"walk1": 2, "walk2": -2}.get(pose, 0) * (1 if near else -1)
        col = B["brn"] if near else B["brn_ol"]
        o += oline(f"M{x},{y - 4} L{x + dx - 1},{y + 5}", col, B["brn_ol"], 4.2, 1.9)
        o += ell(x + dx - 1, y + 6.5, 3.6, 2.6, col, B["brn_ol"], 1.9)
    return o


def bz_arm(pose, near):
    """Little brown arm stub. Shoulders sit just under the head on the abdomen."""
    sx, sy = (80, 81) if near else (64, 85)
    rot = {"idle": -20, "walk1": -30, "walk2": -10, "happy": -125,
           "hurt": -75, "sleep": 30}[pose]
    if not near:
        rot = {"happy": 140, "hurt": 70}.get(pose, rot + 25)
    col = B["brn"] if near else B["brn_ol"]
    o = oline(f"M{sx},{sy} L{sx},{sy + 7}", col, B["brn_ol"], 5, 1.9)
    o += ell(sx, sy + 8.5, 4, 4, col, B["brn_ol"], 1.9)
    if near:
        o += ell(sx + 1, sy + 7.3, 1.4, 1.2, B["brn_hl"])
    return g(o, f"rotate({f(rot)} {sx} {sy})")


def bz_scarf(phase):
    """Red knitted scarf around the neck; the tail trails back and flutters."""
    o = ""
    kx, ky = 56, 72                       # knot on the back of the neck
    # two short scarf ends hanging back from the knot, swinging with `phase`
    for (ln, ang, col) in ((19, 52, B["red_sh"]), (16, 78, B["red"])):
        a = ang + 10 * phase
        ex, ey = polar(kx, ky, ln, 180 - a)
        nx, ny = polar(0, 0, 4.2, 90 - a)          # half-width normal
        d = (f"M{f(kx + nx)},{f(ky + ny)} L{f(ex + nx * 0.9)},{f(ey + ny * 0.9)} "
             f"L{f(ex - nx * 0.9)},{f(ey - ny * 0.9)} L{f(kx - nx)},{f(ky - ny)} Z")
        o += path(d, col, B["red_ol"], SW_B * 0.75)
        # fringe
        fx, fy = polar(ex, ey, 3.5, 180 - a)
        o += line(f"M{f(ex + nx * 0.5)},{f(ey + ny * 0.5)} L{f(fx + nx * 0.5)},{f(fy + ny * 0.5)} "
                  f"M{f(ex - nx * 0.5)},{f(ey - ny * 0.5)} L{f(fx - nx * 0.5)},{f(fy - ny * 0.5)}",
                  B["red_ol"], 1.8)
    return o


def bz_collar():
    """Front band of the scarf, drawn over the bottom of the head like a collar."""
    kx, ky = 56, 72
    band = "M51,69 Q74,89 98,70 L99,78 Q74,97 50,77 Z"
    o = ""
    o += path(band, B["red"], B["red_ol"], SW_B * 0.8)
    o += line("M56,80 Q74,93 95,79", B["red_sh"], 2.4)
    o += line("M78,82 Q88,80 94,74", B["red_hl"], 2)
    for x, y in ((63, 79), (73, 83), (84, 82), (93, 76)):        # knit ribs
        o += line(f"M{x},{y - 1} L{x + 0.6},{y + 4.5}", B["red_sh"], 1.5)
    o += ell(kx, ky + 1, 6.8, 6.2, B["red"], B["red_ol"], SW_B * 0.7)
    o += ell(kx + 1.5, ky - 1, 2.2, 1.6, B["red_hl"])
    return o


def bz_antennae(droop=False):
    o = ""
    for (bx, by, tx, ty, cx, cy) in ((64, 27, 58, 9, 56, 18), (84, 28, 92, 10, 92, 20)):
        if droop:
            tx, ty, cx, cy = tx - 8, ty + 10, cx - 4, cy + 2
        d = f"M{bx},{by} Q{cx},{cy} {tx},{ty}"
        o += oline(d, B["brn"], B["brn_ol"], 3.2, 1.8)
        o += ell(tx, ty, 4.6, 4.6, B["brn"], B["brn_ol"], 2.2)
        o += ell(tx + 1.2, ty - 1.3, 1.5, 1.3, B["brn_hl"])
    return o


def bz_head(expr, droop=False):
    hx, hy, r = HEAD
    o = bz_antennae(droop)
    o += ell(hx, hy, r, r, B["yel"], B["yel_ol"], SW_B)
    o += clip("hd", f'<circle cx="{hx}" cy="{hy}" r="{r - 1}"/>',
              ell(hx, hy, r, r, B["yel_sh"]) + ell(hx + 4, hy - 5, r - 1, r - 2, B["yel"]))
    o += ell(hx + 10, hy - 17, 7, 3.4, B["yel_hl"], rot=20)
    # fuzzy tuft on the crown
    o += path(f"M{hx - 6},{hy - r + 2} q2,-6 5,-1 q3,-6 6,0", B["yel"], B["yel_ol"], 2.4)
    # face (3/4 view: shifted towards the front, right)
    eL, eR = (71, 51), (89, 50)
    if expr == "open":
        for (x, y) in (eL, eR):
            o += ell(x, y, 5.2, 6.6, B["eye"])
            o += ell(x + 1.6, y - 2.4, 2.1, 2.3, B["eye_w"])
            o += ell(x - 1.5, y + 2.8, 1, 1, B["eye_w"], extra=' opacity="0.8"')
    elif expr == "happy":
        for (x, y) in (eL, eR):
            o += line(f"M{f(x - 5)},{f(y + 2.5)} Q{f(x)},{f(y - 6)} {f(x + 5)},{f(y + 2.5)}", B["eye"], 3.2)
    elif expr == "dizzy":
        o += spiral(eL[0], eL[1], 5.6, 1.7, B["eye"], 2.2)
        o += spiral(eR[0], eR[1], 5.4, 1.7, B["eye"], 2.2)
    else:  # sleep
        for (x, y) in (eL, eR):
            o += line(f"M{f(x - 5)},{f(y)} Q{f(x)},{f(y + 4.5)} {f(x + 5)},{f(y)}", B["eye"], 2.8)
    o += ell(63, 61, 5, 3.2, B["blush"], extra=' opacity="0.75"')
    o += ell(96, 60, 3.6, 3, B["blush"], extra=' opacity="0.75"')
    mx, my = 81, 62
    if expr == "happy":
        o += path(f"M{mx - 6},{my - 1} Q{mx},{my} {mx + 6},{my - 1.5} "
                  f"Q{mx + 5},{my + 7} {mx},{my + 7} Q{mx - 5},{my + 7} {mx - 6},{my - 1} Z",
                  B["mouth"], B["brn_ol"], 1.5)
        o += path(f"M{mx - 3},{my + 4.6} Q{mx},{my + 2.6} {mx + 3},{my + 4.4} "
                  f"Q{mx},{my + 6.6} {mx - 3},{my + 4.6} Z", B["tongue"])
    elif expr == "dizzy":
        o += line(f"M{mx - 6},{my + 1} q2,-2.5 4,0 q2,2.5 4,0 q2,-2.5 4,0", B["brn_ol"], 2)
    elif expr == "sleep":
        o += ell(mx, my + 1.5, 2.2, 2, B["mouth"], B["brn_ol"], 1.4)
    else:
        o += line(f"M{mx - 4.5},{my - 0.5} Q{mx},{my + 4.5} {mx + 4.5},{my - 0.5}", B["brn_ol"], 2.2)
    return o


WINGS = {"idle": -38, "walk1": -8, "walk2": -78, "happy": -20, "hurt": -55, "sleep": -82}
TAIL = {"idle": 0, "walk1": -1, "walk2": 1, "happy": -0.6, "hurt": 0.6, "sleep": 1}
EXPR = {"idle": "open", "walk1": "open", "walk2": "open", "happy": "happy",
        "hurt": "dizzy", "sleep": "sleep"}


def bizzy_parts(pose):
    sleep = pose == "sleep"
    ws = 0.8 if sleep else 1.0
    o = bz_wing(WINGS[pose], False, ws)
    o += bz_arm(pose, False)
    o += bz_legs(pose)
    o += bz_abdomen()
    o += bz_wing(WINGS[pose], True, ws)
    o += bz_scarf(TAIL[pose])
    head = bz_head(EXPR[pose], droop=sleep) + bz_collar()
    o += g(head, f"rotate(10 {NECK[0]} {NECK[1]})") if sleep else head
    o += bz_arm(pose, True)
    return o


def bizzy(pose):
    """pose: idle | walk1 | walk2 | happy | hurt | sleep"""
    o = bizzy_parts(pose)
    if pose == "sleep":
        # same body, settled on the ground: abdomen bottom 100 -> 113.5
        o = g(o, "translate(0 13.5)")
    return svg(120, 120, o)


# -------------------------------------------------------------------- jelly --
J = dict(
    pink="#e8478a", pink_sh="#c02a6c", pink_core="#f77aae", pink_hl="#ffd0e4", pink_ol="#8e1b4f",
    cream="#fff4dc", cream_sh="#efd9ae", cream_ol="#b98c55",
    eye_w="#ffffff", eye="#4a1030", brow="#6e1240", blush="#ffb0c8",
)
SW_J = 6.6   # 0.56 px/unit -> 3.7 px drawn
GROUND_J = 76


def dome(w, h):
    L, R, Bt, T = 50 - w / 2, 50 + w / 2, GROUND_J - 1, GROUND_J - 1 - h
    return (f"M{f(L + 7)},{f(Bt)} Q{f(L)},{f(Bt)} {f(L)},{f(Bt - 8)} "
            f"C{f(L)},{f(T + h * 0.3)} {f(50 - w * 0.3)},{f(T)} 50,{f(T)} "
            f"C{f(50 + w * 0.3)},{f(T)} {f(R)},{f(T + h * 0.3)} {f(R)},{f(Bt - 8)} "
            f"Q{f(R)},{f(Bt)} {f(R - 7)},{f(Bt)} Z")


def jelly_body(w, h, face, tilt=0):
    T = GROUND_J - 1 - h
    d = dome(w, h)
    o = path(d, J["pink"], J["pink_ol"], SW_J)
    inner = ell(50, GROUND_J + h * 0.15, w * 0.62, h * 0.42, J["pink_sh"])      # bottom shade
    inner += ell(50, T + h * 0.5, w * 0.3, h * 0.3, J["pink_core"], extra=' opacity="0.8"')  # glow
    for s in (-1, 1):                                                          # mould ridges
        x = 50 + s * w * 0.27
        inner += line(f"M{f(x - s * 2)},{f(T + h * 0.3)} Q{f(x + s * 3)},{f(T + h * 0.65)} "
                      f"{f(x + s * 1)},{f(GROUND_J)}", J["pink_sh"], 2.4, extra=' opacity="0.7"')
    o += clip(f"jd", f'<path d="{d}"/>', inner)
    o += path(d, "none", J["pink_ol"], SW_J)
    # glossy highlight (upper left) + small sparkle
    o += line(f"M{f(50 - w * 0.36)},{f(T + h * 0.52)} Q{f(50 - w * 0.33)},{f(T + h * 0.2)} "
              f"{f(50 - w * 0.14)},{f(T + h * 0.1)}", J["pink_hl"], 4)
    o += ell(50 + w * 0.3, T + h * 0.3, 2, 2, J["pink_hl"])
    # cream dollop on top
    dx = tilt
    dol = (ell(50 + dx * 0.4, T + 1, 13, 5.5, J["cream"], J["cream_ol"], SW_J * 0.55) +
           ell(50 + dx * 0.7, T - 4, 9, 4.6, J["cream"], J["cream_ol"], SW_J * 0.55) +
           path(f"M{f(45 + dx)},{f(T - 6)} Q{f(50 + dx * 1.4)},{f(T - 14)} {f(53 + dx * 1.6)},{f(T - 11)} "
                f"Q{f(55 + dx)},{f(T - 6)} {f(45 + dx)},{f(T - 6)} Z", J["cream"], J["cream_ol"], SW_J * 0.5))
    dol += ell(50 + dx * 0.4, T + 2.8, 9, 2, J["cream_sh"])
    dol += ell(46 + dx * 0.7, T - 5, 3, 1.4, "#ffffff")
    o += dol
    # face
    ey = T + h * 0.5
    sp = max(11, w * 0.17)
    for s in (-1, 1):
        ex = 50 + s * sp
        o += ell(ex, ey, 6.4, 6.8, J["eye_w"], J["pink_ol"], 2)
        if face == "dizzy":
            o += spiral(ex, ey, 5, 1.6, J["eye"], 1.8)
        else:
            o += ell(ex + s * -1.4, ey + 1.2, 3.6, 4, J["eye"])
            o += ell(ex + s * -1.4 + 1.1, ey - 0.4, 1.3, 1.3, J["eye_w"])
            # grumpy brow: outer end high, inner end low
            o += line(f"M{f(ex + s * 7)},{f(ey - 10)} L{f(ex - s * 5)},{f(ey - 6.5)}", J["brow"], 3.2)
        o += ell(50 + s * (sp + 9), ey + 7, 4, 2.4, J["blush"], extra=' opacity="0.8"')
    my = ey + 9
    if face == "dizzy":
        o += line(f"M{f(43.5)},{f(my)} q2.2,-2.4 4.3,0 q2.2,2.4 4.3,0 q2.2,-2.4 4.3,0", J["brow"], 2.4)
    else:
        o += line(f"M45,{f(my + 1.5)} Q50,{f(my - 3)} 55,{f(my + 1.5)}", J["brow"], 2.6)  # pout
    return o


def jelly(frame):
    """frame: 1 (squashed wide) | 2 (stretched tall) | dizzy (slumped)"""
    if frame == 1:
        o = jelly_body(84, 42, "grump")
    elif frame == 2:
        o = jelly_body(66, 54, "grump")
    else:
        o = jelly_body(90, 36, "dizzy", tilt=-5)
    return svg(100, 80, o)


# ------------------------------------------------------------------- flakes --
N = [("#ff8a1e", "#a84a08", "#ffd7a3"),   # 0 orange six-arm star
     ("#2f7de0", "#174f9a", "#a8d2ff"),   # 1 blue hexagon plate
     ("#2fae4a", "#17702c", "#a6ecb0"),   # 2 green fern / dendrite
     ("#9b4fd6", "#5e2590", "#dcb6ff")]   # 3 purple ring (hollow centre)
SW_N = 3.0   # outline half-width in units (0.625 px/unit) -> ~3.3-3.8 px total edge
HALO_C = "#fff6dc"
HALO = ('<radialGradient id="halo" cx="0.5" cy="0.5" r="0.5">'
        f'<stop offset="0" stop-color="{HALO_C}" stop-opacity="0.95"/>'
        f'<stop offset="0.7" stop-color="{HALO_C}" stop-opacity="0.85"/>'
        f'<stop offset="1" stop-color="{HALO_C}" stop-opacity="0"/></radialGradient>')


def strokes(ds, fill, ol, w):
    """Several stroke paths outlined as a union (all dark strokes, then all fills)."""
    return ("".join(line(d, ol, w + 2 * SW_N) for d in ds) +
            "".join(line(d, fill, w) for d in ds))


def flake(kind):
    fill, ol, hl = N[kind]
    cx = cy = 32
    o = f'<circle cx="32" cy="32" r="31" fill="url(#halo)"/>'
    if kind == 0:          # bold six-point stellar star with etched rays
        star = []
        for i in range(12):
            star.append(polar(cx, cy, 23.5 if i % 2 == 0 else 13, -90 + i * 30))
        o += (f'<polygon points="{pts(star)}" fill="{fill}" stroke="{ol}" '
              f'stroke-width="{f(1.5 * SW_N)}" stroke-linejoin="round"/>')
        for i in range(6):
            x1, y1 = polar(cx, cy, 17, -90 + i * 60)
            o += line(f"M{cx},{cy} L{f(x1)},{f(y1)}", hl, 1.8)
            bx, by = polar(cx, cy, 11.5, -90 + i * 60)
            for sgn in (-1, 1):
                tx, ty = polar(bx, by, 3.6, -90 + i * 60 + sgn * 60)
                o += line(f"M{f(bx)},{f(by)} L{f(tx)},{f(ty)}", hl, 1.5)
        o += ell(cx, cy, 4.2, 4.2, fill, hl, 2)
    elif kind == 1:        # solid hexagon plate with an etched inner hexagon
        outer = [polar(cx, cy, 21, -90 + i * 60) for i in range(6)]
        o += (f'<polygon points="{pts(outer)}" fill="{fill}" stroke="{ol}" '
              f'stroke-width="{f(2 * SW_N + 0.6)}" stroke-linejoin="round"/>')
        for (x, y) in outer:   # little rounded nubs on the corners
            o += ell(x, y, 4.2, 4.2, fill, ol, 2.4)
        o += (f'<polygon points="{pts(outer)}" fill="{fill}"/>')
        inner = [polar(cx, cy, 11, -90 + i * 60) for i in range(6)]
        o += f'<polygon points="{pts(inner)}" fill="none" stroke="{hl}" stroke-width="2.4" stroke-linejoin="round"/>'
        for i in range(6):
            x0, y0 = polar(cx, cy, 11, -90 + i * 60)
            x1, y1 = polar(cx, cy, 17, -90 + i * 60)
            o += line(f"M{f(x0)},{f(y0)} L{f(x1)},{f(y1)}", hl, 2)
        o += path(f"M{f(outer[5][0] + 3)},{f(outer[5][1] + 2)} L{f(outer[0][0])},{f(outer[0][1] + 4)}",
                  ol="#ffffff", sw=2.4, extra=' opacity="0.85"')
    elif kind == 2:        # fern / dendrite: thinner arms with three branch pairs
        ds = []
        for i in range(6):
            a = -60 + i * 60    # rotated 30 deg vs the star so silhouettes differ
            x1, y1 = polar(cx, cy, 24, a)
            ds.append(f"M{cx},{cy} L{f(x1)},{f(y1)}")
            for (r0, ln) in ((10, 5), (15.5, 5), (20.5, 3.6)):
                bx, by = polar(cx, cy, r0, a)
                for s in (-1, 1):
                    tx, ty = polar(bx, by, ln, a + s * 42)
                    ds.append(f"M{f(bx)},{f(by)} L{f(tx)},{f(ty)}")
        o += strokes(ds, fill, ol, 2.8)
        o += ell(cx, cy, 5, 5, fill, ol, 2)
        o += ell(cx, cy, 2.2, 2.2, hl)
    else:                  # ring flake: thick ring, hollow centre, six knobbed spikes
        ds = []
        for i in range(6):
            a = -90 + i * 60
            x0, y0 = polar(cx, cy, 15, a)
            x1, y1 = polar(cx, cy, 22, a)
            ds.append(f"M{f(x0)},{f(y0)} L{f(x1)},{f(y1)}")
        o += strokes(ds, fill, ol, 5)
        for i in range(6):
            x1, y1 = polar(cx, cy, 23, -90 + i * 60)
            o += ell(x1, y1, 4.2, 4.2, fill, ol, 2.2)
        o += f'<circle cx="32" cy="32" r="12.5" fill="none" stroke="{ol}" stroke-width="{f(9 + 2 * SW_N)}"/>'
        o += f'<circle cx="32" cy="32" r="12.5" fill="none" stroke="{fill}" stroke-width="9"/>'
        o += f'<circle cx="32" cy="32" r="5.6" fill="{HALO_C}"/>'
        o += path("M22.5,26 A11,11 0 0 1 30,20.8", ol=hl, sw=2.4)
    return svg(64, 64, o, HALO)


# ------------------------------------------------------------------- honey --
def honey():
    H = dict(pot="#f2a41c", pot_sh="#d9800f", pot_hl="#ffd98a", pot_ol="#97540a",
             rim="#c9741a", rim_ol="#7a3f08", hon="#ffcf3f", hon_ol="#b5770c",
             label="#fff3d8", label_ol="#c49a5e", heart="#ff4d6a", heart_ol="#a8213b")
    body = "M14,30 C10,38 11,50 20,55 C26,58 38,58 44,55 C53,50 54,38 50,30 Z"
    o = path(body, H["pot"], H["pot_ol"], 5.6)
    o += clip("hp", f'<path d="{body}"/>',
              ell(25, 50, 22, 12, H["pot_sh"]) + ell(36, 40, 22, 14, H["pot"]))
    o += ell(43, 37, 2.8, 6, H["pot_hl"], rot=12)
    # rim / neck
    o += f'<rect x="11" y="22" width="42" height="10" rx="5" fill="{H["rim"]}" stroke="{H["rim_ol"]}" stroke-width="4.4"/>'
    o += line("M16,25 L47,25", "#e99a3c", 2)
    # golden honey overflowing the rim with a drip
    drip = ("M12,22 C12,15 22,12 32,12 C42,12 52,15 52,22 C52,26 49,27 47,25 "
            "C45,24 43,26 42,29 C41,35 36,35 36,30 C36,26 33,25 30,27 C27,29 22,28 20,25 "
            "C18,23 14,26 12,22 Z")
    o += path(drip, H["hon"], H["hon_ol"], 3.8)
    o += ell(26, 16, 6, 2, "#fff4b8", rot=-6)
    o += ell(39, 36, 1.6, 1.6, "#fff4b8")
    # label with a tiny heart
    o += ell(30, 45, 9.5, 7.5, H["label"], H["label_ol"], 2.4)
    hx, hy = 30, 45
    o += path(f"M{hx},{hy + 4} C{hx - 6},{hy} {hx - 5},{hy - 5} {hx},{hy - 2.2} "
              f"C{hx + 5},{hy - 5} {hx + 6},{hy} {hx},{hy + 4} Z", H["heart"], H["heart_ol"], 1.2)
    return svg(64, 64, o)


# ------------------------------------------------------------------ shield --
def shield():
    defs = ('<linearGradient id="rim" x1="0.1" y1="0" x2="0.9" y2="1">'
            '<stop offset="0" stop-color="#ffa8d4"/><stop offset="0.5" stop-color="#8fc4ff"/>'
            '<stop offset="1" stop-color="#8ef0c8"/></linearGradient>'
            '<radialGradient id="film" cx="0.42" cy="0.38" r="0.62">'
            '<stop offset="0" stop-color="#ffffff" stop-opacity="0.04"/>'
            '<stop offset="0.75" stop-color="#d8f0ff" stop-opacity="0.12"/>'
            '<stop offset="1" stop-color="#c6b8ff" stop-opacity="0.3"/></radialGradient>')
    o = '<circle cx="60" cy="60" r="54" fill="url(#film)"/>'
    o += '<circle cx="60" cy="60" r="54" fill="none" stroke="#5f86b8" stroke-width="1.6" opacity="0.55"/>'
    o += '<circle cx="60" cy="60" r="52.4" fill="none" stroke="url(#rim)" stroke-width="4.6" opacity="0.95"/>'
    o += line("M22,44 A42,42 0 0 1 48,19", "#ffffff", 5, extra=' opacity="0.9"')
    o += line("M95,78 A40,40 0 0 1 82,94", "#ffffff", 3.4, extra=' opacity="0.65"')
    o += ell(54, 16.5, 2.6, 2.6, "#ffffff", extra=' opacity="0.9"')
    return svg(120, 120, o, defs)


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
    o = '<circle cx="128" cy="128" r="120" fill="#8fd3f4" stroke="#3b8fc0" stroke-width="10"/>'
    o += '<circle cx="128" cy="128" r="100" fill="none" stroke="#c8ecff" stroke-width="6" opacity="0.85"/>'
    o += ell(92, 66, 36, 16, "#bfe7fb", rot=-30, extra=' opacity="0.8"')
    # Bizzy's head + scarf + near wing, scaled up (the parts share Bizzy's geometry)
    bee = bz_wing(-30, False) + bz_wing(-30, True) + bz_head("open") + bz_collar()
    o += g(bee, "translate(-6 50) scale(1.95)")
    # an orange star flake at the top-right
    fl = flake(0).split("</defs>", 1)[1].rsplit("</svg>", 1)[0]
    o += g(fl, "translate(150 26) scale(1.35)")
    return svg(256, 256, o, HALO)


# -------------------------------------------------------------------- main --
def main():
    os.makedirs(OUT, exist_ok=True)
    for p in ("idle", "walk1", "walk2", "happy", "hurt", "sleep"):
        write(f"bizzy_{p}.svg", bizzy(p))
    write("jelly_1.svg", jelly(1))
    write("jelly_2.svg", jelly(2))
    write("jelly_dizzy.svg", jelly("dizzy"))
    for k in range(4):
        write(f"flake_{k}.svg", flake(k))
    write("honey.svg", honey())
    write("shield.svg", shield())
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
