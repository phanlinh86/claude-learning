#!/usr/bin/env python3
"""Character art generator for Nutmeg's Oasis Orbit (desert-oasis edition).

Writes every character / obstacle / HUD SVG listed in docs/DESIGN.md section 4
("Characters") into game/assets/default/. 100 % hand-written vector shapes:
no text, fonts, images, scripts, blur filters or external references.

Style (DESIGN.md section 3): 4 px outlines at drawn size in a darker shade of
the fill (never black), round joins, one-step shading (flat base + one darker
shadow shape + one small highlight), light from the top-left.

Nutmeg (mint-teal snail, lavender shell, silver jetpack) is the only teal /
purple thing in the game; obstacles use brass, sandstone, clay, dates and
rug reds/saffron, the fountain water is a deeper clear blue.

Run:  python3 tools/art-characters/gen.py
Then: node tools/art-characters/sheet.js   (contact sheets + pup frame diff)
"""
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "..", "game", "assets", "default"))

# ---------------------------------------------------------------- palette
# Each colour family: base, _sh (shadow), _ln (outline), _hi (highlight).
P = {
    # Nutmeg: mint-teal snail body
    "snail": "#5fd3c0", "snail_sh": "#3fb3a3", "snail_ln": "#237a70", "snail_hi": "#b8f3e8",
    "foot": "#c6f4ea", "foot_sh": "#9fe0d3",
    # lavender swirl shell
    "shell": "#9a7ce0", "shell_sh": "#7b5cc4", "shell_ln": "#4b3590", "shell_hi": "#dccffb",
    "stripe": "#c9b6f6",
    "eye": "#2a2340", "cheek": "#ff9db5", "mouth": "#1f5e56",
    # silver jetpack
    "jet": "#d7dee7", "jet_sh": "#a9b5c3", "jet_ln": "#5d6a7c", "jet_hi": "#ffffff",
    "nozzle": "#8d9aab",
    # jetpack flame + puff
    "flame": "#ffb340", "flame_in": "#fff2a6", "flame_ln": "#d0751a",
    "puff": "#f4f7fb", "puff_sh": "#d5dde8", "puff_ln": "#9aa7b8",
    "smoke": "#b9bfc8",
    # leaves
    "fresh": "#6fd24a", "fresh_sh": "#4cae32", "fresh_ln": "#2f7a22", "fresh_hi": "#d8ffc0",
    "gold_g": "#a9d63c", "gold_g_sh": "#84b42a", "gold_g_ln": "#4c6e14", "gold_g_hi": "#f4ffc4",
    "olive": "#8fc43e", "olive_sh": "#6f9e2e", "olive_ln": "#48631f", "olive_hi": "#e2f3b4",
    "twig": "#a57a4c", "twig_sh": "#84603a", "twig_ln": "#57391d", "twig_hi": "#d4ab7c",
    "halo": "#fff6d8",
    # brass lantern
    "brass": "#f0b83a", "brass_sh": "#cf8f22", "brass_ln": "#87560f", "brass_hi": "#fff0b0",
    "glow": "#fff3a6", "glow2": "#ffd65a",
    # dates
    "date": "#b8642c", "date_sh": "#8f4719", "date_ln": "#5a2a0c", "date_hi": "#f0aa6a",
    "stalk": "#e7b84e", "stalk_sh": "#c8952e", "stalk_ln": "#80571a", "stalk_hi": "#fde6a0",
    # water gourd + rope
    "gourd": "#e9a54e", "gourd_sh": "#c8822e", "gourd_ln": "#7e4b14", "gourd_hi": "#ffdc9e",
    "rope": "#f0dcb0", "rope_sh": "#d4bc88", "rope_ln": "#8f6c3a",
    "cork": "#c99a64", "cork_sh": "#a87a46", "cork_ln": "#6a4520",
    # sandstone
    "sand": "#e6a16a", "sand_sh": "#c57e48", "sand_ln": "#723e18", "sand_hi": "#ffdcb4",
    "layer": "#d38c56", "carve": "#9c5a2a",
    # clay pot + wooden lid
    "clay": "#d9825b", "clay_sh": "#b9643f", "clay_ln": "#7a3a20", "clay_hi": "#f7bc9b",
    "wood": "#a8743f", "wood_sh": "#86582c", "wood_ln": "#5a3818", "wood_hi": "#d6a46c",
    "cream": "#fff0d6",
    # rug
    "rug": "#d6505e", "rug_sh": "#b03644", "rug_ln": "#7a1f2c", "rug_hi": "#f79aa2",
    "saffron": "#f2b33d", "rug_olive": "#8aa83a",
    # fountain water (deeper, clearly bluer than Nutmeg)
    "water": "#3f8fdc", "water_sh": "#2c6fb8", "water_ln": "#1d4a86", "water_hi": "#d2eaff",
    # meerkat
    "mk": "#dca868", "mk_sh": "#bb8746", "mk_ln": "#75502a", "mk_hi": "#f5d8a8",
    "mk_belly": "#f7e3bd", "mk_patch": "#6a4424",
    # faces
    "face": "#4a3328", "fblush": "#f59aa4",
    # HUD heart-leaf
    "heart": "#5cd04e", "heart_sh": "#3aac36", "heart_ln": "#226a22", "heart_hi": "#d6ffc8",
    "empty": "#f4ecd8", "empty_ln": "#a49a82",
    # icon badge
    "badge": "#f6c85c", "badge_sh": "#e0a63e", "rim": "#d08e2c", "rim_ln": "#8a5a14",
    "icon_bg": "#fbe3a6", "planet": "#f7a684", "planet_sh": "#df8463", "planet_ln": "#9c4b30",
    "ringc": "#7fb2e8", "ringc_ln": "#3d6ea6",
}

ROUND = 'stroke-linejoin="round" stroke-linecap="round"'
_uid = [0]


def uid(p="c"):
    _uid[0] += 1
    return f"{p}{_uid[0]}"


def f(x):
    return f"{x:.2f}".rstrip("0").rstrip(".")


def svg(vb_w, vb_h, body):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {vb_w} {vb_h}" '
            f'width="{vb_w}" height="{vb_h}">\n{body}\n</svg>\n')


def line(d, col, sw=4, extra=""):
    return f'<path d="{d}" fill="none" stroke="{col}" stroke-width="{f(sw)}" {ROUND} {extra}/>'


def flat(tag, attrs, fill, ln=None, sw=4, extra=""):
    s = f'<{tag} {attrs} fill="{fill}"'
    if ln:
        s += f' stroke="{ln}" stroke-width="{f(sw)}" {ROUND}'
    return s + f" {extra}/>"


def blob(tag, attrs, fam, sw=4, off=(3, 4), hi=None, inner="", P_=None, ln=None):
    """Shaded shape: shadow-coloured base, the base colour shifted up-left
    (so a crescent of shadow remains bottom-right), optional highlight and
    extra inner detail, all clipped to the shape, then the outline on top."""
    c = P if P_ is None else P_
    base, shade = c[fam], c[fam + "_sh"]
    ln = ln or c[fam + "_ln"]
    cid = uid("k")
    dx, dy = off
    g = [f'<clipPath id="{cid}"><{tag} {attrs}/></clipPath>',
         f'<{tag} {attrs} fill="{shade}"/>',
         f'<g clip-path="url(#{cid})"><g transform="translate({f(-dx)} {f(-dy)})"><{tag} {attrs} fill="{base}"/></g>']
    if inner:
        g.append(inner)
    if hi:
        g.append(hi)
    g.append("</g>")
    g.append(f'<{tag} {attrs} fill="none" stroke="{ln}" stroke-width="{f(sw)}" {ROUND}/>')
    return "\n".join(g)


def poly(pts):
    return " ".join(f"{f(x)},{f(y)}" for x, y in pts)


def spiral(cx, cy, r, turns=2.2, a0=0.0, n=60, r0=0.08):
    pts = []
    for i in range(n + 1):
        t = i / n
        a = a0 + t * turns * 2 * math.pi
        rr = r * (r0 + (1 - r0) * t)
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    return "M" + " L".join(f"{f(x)},{f(y)}" for x, y in pts)


def star_pts(cx, cy, r, n=5, inner=0.48, rot=-90):
    pts = []
    for i in range(n * 2):
        rr = r if i % 2 == 0 else r * inner
        a = math.radians(rot + i * 180 / n)
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    return poly(pts)


def leaf_path(x0, y0, x1, y1, w):
    """Pointed leaf from (x0,y0) (stalk end) to (x1,y1) (tip), half-width ~1.6 w."""
    dx, dy = x1 - x0, y1 - y0
    L = math.hypot(dx, dy) or 1
    nx, ny = -dy / L * w, dx / L * w
    mx, my = x0 + dx * 0.45, y0 + dy * 0.45
    return (f"M{f(x0)},{f(y0)} Q{f(mx + nx * 1.6)},{f(my + ny * 1.6)} {f(x1)},{f(y1)} "
            f"Q{f(mx - nx * 1.6)},{f(my - ny * 1.6)} {f(x0)},{f(y0)} Z")


def leaf(x0, y0, x1, y1, w, fam="fresh", sw=3, rib=True, off=(1, 1.5)):
    d = leaf_path(x0, y0, x1, y1, w)
    g = [blob("path", f'd="{d}"', fam, sw=sw, off=off)]
    if rib:
        g.append(line(f"M{f(x0)},{f(y0)} L{f(x0 + (x1 - x0) * 0.8)},{f(y0 + (y1 - y0) * 0.8)}",
                      P[fam + "_ln"], max(1.2, sw * 0.45), 'opacity="0.7"'))
    return "\n".join(g)


def sleepy_face(cx, cy, s=1.0, col=None, blush=True):
    col = col or P["face"]
    ex = 11 * s
    g = [line(f"M{f(cx - ex - 4 * s)},{f(cy)} Q{f(cx - ex)},{f(cy + 4 * s)} {f(cx - ex + 4 * s)},{f(cy)}", col, 2.6 * s),
         line(f"M{f(cx + ex - 4 * s)},{f(cy)} Q{f(cx + ex)},{f(cy + 4 * s)} {f(cx + ex + 4 * s)},{f(cy)}", col, 2.6 * s),
         line(f"M{f(cx - 4 * s)},{f(cy + 7 * s)} Q{f(cx)},{f(cy + 11 * s)} {f(cx + 4 * s)},{f(cy + 7 * s)}", col, 2.4 * s)]
    if blush:
        g.append(f'<ellipse cx="{f(cx - ex - 3 * s)}" cy="{f(cy + 7 * s)}" rx="{f(4 * s)}" ry="{f(2.4 * s)}" fill="{P["fblush"]}" opacity="0.85"/>')
        g.append(f'<ellipse cx="{f(cx + ex + 3 * s)}" cy="{f(cy + 7 * s)}" rx="{f(4 * s)}" ry="{f(2.4 * s)}" fill="{P["fblush"]}" opacity="0.85"/>')
    return "\n".join(g)


def sparkle(cx, cy, r, col="#ffffff"):
    k = r * 0.22
    return (f'<path d="M{f(cx)},{f(cy - r)} Q{f(cx + k)},{f(cy - k)} {f(cx + r)},{f(cy)} Q{f(cx + k)},{f(cy + k)} {f(cx)},{f(cy + r)} '
            f'Q{f(cx - k)},{f(cy + k)} {f(cx - r)},{f(cy)} Q{f(cx - k)},{f(cy - k)} {f(cx)},{f(cy - r)} Z" fill="{col}"/>')


# ================================================================ Nutmeg
# viewBox 120x110. Body centre (60,64) = centre of the shell, hit r 28.
# Shell ellipse (60,62) rx 36 ry 38 -> top y 24, so the sprout anchors
# (44,30) (54,24) (66,24) (76,30) sit on / just inside its rim.
# Everything is identical across pup_0/1/2 except the flame, which lives in
# the box x < 42, y > 78 (behind/below the jetpack nozzles).

FOOT = ("M30,101 C33,95 40,93 50,93 L86,93 C88,84 88,74 91,64 C94,56 108,55 112,63 "
        "C116,72 115,90 113,98 C111,104 105,107 97,107 L40,107 C33,107 27,105 30,101 Z")
SHELL = 'cx="60" cy="62" rx="36" ry="38"'
NOZ = (17, 83)  # flame origin between the two nozzles


def snail_foot():
    inner = (f'<path d="M8,100 L120,100 L120,112 L8,112 Z" fill="{P["foot"]}"/>'
             f'<path d="M24,103 Q34,100 44,103 Q54,100 64,103 Q74,100 84,103 Q94,100 104,103" fill="none" '
             f'stroke="{P["foot_sh"]}" stroke-width="2" {ROUND}/>')
    hi = f'<path d="M95,64 C97,60 102,59 105,60" fill="none" stroke="{P["snail_hi"]}" stroke-width="3" {ROUND}/>'
    return blob("path", f'd="{FOOT}"', "snail", off=(2, 2.5), inner=inner, hi=hi)


def jetpack():
    g = []
    # two short rounded nozzles under the tank
    for x in (11, 23):
        g.append(flat("path", f'd="M{x - 4},76 L{x + 4},76 L{x + 5.5},84 Q{x},87 {x - 5.5},84 Z"',
                      P["nozzle"], P["jet_ln"], 3.4))
    # tank: a rounded capsule behind the shell
    hi = f'<path d="M11,46 L11,64" stroke="{P["jet_hi"]}" stroke-width="3.4" {ROUND}/>'
    band = f'<rect x="4" y="58" width="30" height="5" fill="{P["jet_sh"]}"/>'
    g.append(blob("rect", 'x="6" y="38" width="24" height="40" rx="11"', "jet", sw=4, off=(2, 2.5), inner=band, hi=hi))
    # rivet + a little strap tucked under the shell edge
    g.append(flat("circle", 'cx="18" cy="70" r="1.8"', P["jet_ln"]))
    g.append(flat("rect", 'x="22" y="45" width="12" height="7" rx="3"', P["jet_sh"], P["jet_ln"], 3))
    g.append(flat("rect", 'x="22" y="66" width="12" height="7" rx="3"', P["jet_sh"], P["jet_ln"], 3))
    return "\n".join(g)


def shell():
    cid = uid("s")
    sp = spiral(64, 66, 31, 2.15, 2.3, 80, r0=0.06)
    inner = "\n".join([
        f'<path d="{sp}" fill="none" stroke="{P["stripe"]}" stroke-width="8" {ROUND}/>',
        f'<path d="{sp}" fill="none" stroke="{P["shell_ln"]}" stroke-width="2.4" {ROUND} transform="translate(3.6 3.2)" opacity="0.55"/>',
    ])
    hi = f'<path d="M34,46 C38,36 46,30 54,28" fill="none" stroke="{P["shell_hi"]}" stroke-width="4" {ROUND}/>'
    _ = cid
    return blob("ellipse", SHELL, "shell", off=(3, 4), inner=inner, hi=hi)


def stalk(x0, y0, d, bx, by, eye, far=False):
    """Eye stalk from the head (x0,y0) along path d to a bulb at (bx,by)."""
    col = P["snail_sh"] if far else P["snail"]
    g = [line(d, P["snail_ln"], 9.5), line(d, col, 5)]
    g.append(blob("circle", f'cx="{f(bx)}" cy="{f(by)}" r="8.2"', "snail", sw=3.6, off=(1, 1.4),
                  P_={"snail": col, "snail_sh": P["snail_sh"] if not far else "#36a091", "snail_ln": P["snail_ln"]}))
    if eye == "open":
        g.append(f'<ellipse cx="{f(bx + 1.4)}" cy="{f(by + 0.6)}" rx="5" ry="5.8" fill="{P["eye"]}"/>')
        g.append(f'<circle cx="{f(bx + 2.8)}" cy="{f(by - 1.6)}" r="2.1" fill="#ffffff"/>')
        g.append(f'<circle cx="{f(bx - 0.2)}" cy="{f(by + 2.8)}" r="0.9" fill="#ffffff" opacity="0.8"/>')
    elif eye == "closed":
        g.append(line(f"M{f(bx - 4)},{f(by + 0.5)} Q{f(bx)},{f(by + 4.5)} {f(bx + 4)},{f(by + 0.5)}", P["eye"], 2.4))
    elif eye == "dizzy":
        g.append(f'<circle cx="{f(bx)}" cy="{f(by)}" r="5.6" fill="#ffffff"/>')
        g.append(line(spiral(bx, by, 4.8, 2.0, 0.0 if not far else 1.6, 40), P["eye"], 1.7))
    return "\n".join(g)


STALKS = {
    "up":    (("M98,44 C96,36 95,30 93,24", 93, 23), ("M106,44 C107,36 108,30 109,23", 109, 22)),
    "wobbly": (("M98,44 C92,38 99,32 90,25", 90, 25), ("M106,44 C112,38 104,32 112,25", 112, 25)),
    "droop": (("M98,44 C96,36 92,32 89,35", 89, 36), ("M106,44 C108,34 114,32 113,38", 112, 39)),
}


def head(eyes="open", stalks="up", mouth="smile"):
    (fd, fx, fy), (nd, nx, ny) = STALKS[stalks]
    g = [stalk(98, 44, fd, fx, fy, eyes, far=True)]
    hi = f'<path d="M93,48 C95,44 99,42 103,42" fill="none" stroke="{P["snail_hi"]}" stroke-width="3" {ROUND}/>'
    g.append(blob("circle", 'cx="102" cy="54" r="15"', "snail", off=(1.6, 2.4), hi=hi))
    if mouth == "smile":
        g.append(line("M103.5,59.5 Q108.5,65 113.5,58.5", P["mouth"], 2.8))
    elif mouth == "o":
        g.append(f'<ellipse cx="109" cy="61" rx="2.6" ry="3" fill="{P["mouth"]}"/>')
    else:
        g.append(line("M105,60 Q108.5,62 112,60", P["mouth"], 2.4))
    g.append(f'<ellipse cx="98" cy="61" rx="4.2" ry="2.6" fill="{P["cheek"]}" opacity="0.9"/>')
    g.append(stalk(106, 44, nd, nx, ny, eyes))
    return "\n".join(g)


def flame(frame):
    """Jetpack exhaust from the nozzles, tilted back-down (rotate 25)."""
    x, y = NOZ
    g = []
    if frame == "off":
        return ""
    if frame == "smoke":
        # a tiny grey smoke curl drifting up behind the cold nozzles
        for cx, cy, r in ((x - 3, y + 6, 2.6), (x - 8, y + 1, 3.4), (x - 11, y - 6, 2.4)):
            g.append(f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}" fill="{P["smoke"]}" stroke="#8d95a1" stroke-width="1.4"/>')
        return "\n".join(g)
    L = {0: 6, 1: 16, 2: 10}[frame]
    W = {0: 4, 1: 7, 2: 5.2}[frame]
    for nx in (-6, 6):
        cx = x + nx
        d = (f"M{f(cx - W)},{y + 1} Q{f(cx - W - 1)},{f(y + L * 0.55)} {f(cx)},{f(y + L + 3)} "
             f"Q{f(cx + W + 1)},{f(y + L * 0.55)} {f(cx + W)},{y + 1} Z")
        g.append(flat("path", f'd="{d}"', P["flame"], P["flame_ln"], 2.6))
        di = (f"M{f(cx - W * 0.5)},{y + 1} Q{f(cx - W * 0.5)},{f(y + L * 0.5)} {f(cx)},{f(y + L * 0.8 + 1)} "
              f"Q{f(cx + W * 0.5)},{f(y + L * 0.5)} {f(cx + W * 0.5)},{y + 1} Z")
        g.append(f'<path d="{di}" fill="{P["flame_in"]}"/>')
    if frame == 1:
        # puff cloud at the flame tips
        by = y + L + 3
        puffs = [(x - 6, by - 1, 5.2), (x + 2, by + 1, 6), (x + 10, by - 1.5, 4.8)]
        for px, py, r in puffs:
            g.append(f'<circle cx="{f(px)}" cy="{f(py)}" r="{f(r)}" fill="{P["puff_ln"]}"/>')
        for px, py, r in puffs:
            g.append(f'<circle cx="{f(px)}" cy="{f(py)}" r="{f(r - 2)}" fill="{P["puff"]}"/>')
        g.append(f'<circle cx="{f(x - 1)}" cy="{f(by + 1)}" r="2.4" fill="#ffffff"/>')
    elif frame == 0:
        g.append(f'<circle cx="{f(x)}" cy="{f(y + L + 5)}" r="3.6" fill="{P["puff_ln"]}" opacity="0.7"/>')
        g.append(f'<circle cx="{f(x)}" cy="{f(y + L + 5)}" r="2.2" fill="{P["puff"]}"/>')
    return f'<g transform="rotate(12 {x} {y})">' + "\n".join(g) + "</g>"


def snail_body(eyes="open", stalks="up", mouth="smile"):
    return "\n".join([snail_foot(), jetpack(), shell(), head(eyes, stalks, mouth)])


def pup(frame, eyes="open", stalks="up", mouth="smile"):
    return svg(120, 110, flame(frame) + "\n" + snail_body(eyes, stalks, mouth))


def pup_sleep():
    return svg(120, 110, snail_body("closed", "droop", "rest") + "\n" + flame("smoke"))


# ================================================================ sprout
# viewBox 40x40, drawn 28 px -> 4 px outline = 5.7 units; stem base (20,38).

def sprout():
    g = [line("M20,38 C20,32 19,27 20,21", P["fresh_ln"], 7.4), line("M20,38 C20,32 19,27 20,21", P["fresh"], 3.4)]
    g.append(leaf(20, 22, 3, 9, 4.6, "fresh", sw=4.2, off=(0.8, 1.2)))
    g.append(leaf(20, 21, 37, 6, 5, "fresh", sw=4.2, off=(0.8, 1.2)))
    g.append(f'<path d="M26,11 Q30,9 33,9" fill="none" stroke="{P["fresh_hi"]}" stroke-width="2.2" {ROUND}/>')
    return svg(40, 40, "\n".join(g))


# ================================================================ leaves
# viewBox 64, drawn 44 px -> 4 px outline = 5.8 units. Centre (32,32), r 22.
AS = 5.2


def halo():
    return (f'<circle cx="32" cy="32" r="30" fill="{P["halo"]}" opacity="0.4"/>'
            f'<circle cx="32" cy="32" r="25" fill="{P["halo"]}" opacity="0.65"/>')


def leaf_round():
    d = "M31,51 C17,52 9,41 11,28 C13,16 23,9 34,10 C46,11 55,21 53,34 C51,46 43,51 31,51 Z"
    veins = "\n".join([
        line("M31,49 C32,38 33,26 34,15", P["fresh_ln"], 2.4, 'opacity="0.75"'),
        line("M32,40 C26,36 21,35 16,36 M33,31 C27,26 22,24 17,24 M33,34 C39,29 44,27 49,28 M32,43 C38,40 43,40 47,41",
             P["fresh_sh"], 2, 'opacity="0.95"'),
    ])
    hi = f'<path d="M17,24 C19,18 24,14 30,13" fill="none" stroke="{P["fresh_hi"]}" stroke-width="3.4" {ROUND}/>'
    g = [halo(), line("M31,50 C29,54 26,57 22,58", P["twig_ln"], 6.4), line("M31,50 C29,54 26,57 22,58", P["twig"], 2.8),
         blob("path", f'd="{d}"', "fresh", sw=AS, off=(1.5, 2), inner=veins, hi=hi), sparkle(51, 13, 4.6)]
    return svg(64, 64, "\n".join(g))


def leaf_long():
    x0, y0, x1, y1 = 13, 53, 53, 9
    d = leaf_path(x0, y0, x1, y1, 8)
    veins = "\n".join(line(f"M{f(x0 + (x1 - x0) * t)},{f(y0 + (y1 - y0) * t)} l{f(s * 6)},{f(4 + s * 1)}",
                           P["gold_g_sh"], 1.8) for t, s in ((0.3, 1), (0.45, -1), (0.55, 1), (0.68, -1), (0.38, -1), (0.62, 1)))
    hi = f'<path d="M20,40 Q26,30 34,24" fill="none" stroke="{P["gold_g_hi"]}" stroke-width="3" {ROUND}/>'
    g = [halo(), line("M13,53 L8,58", P["gold_g_ln"], 6), line("M13,53 L8,58", P["gold_g"], 2.6),
         blob("path", f'd="{d}"', "gold_g", sw=AS, off=(1.5, 2), inner=veins, hi=hi),
         line(f"M{x0},{y0} L{f(x0 + (x1 - x0) * 0.86)},{f(y0 + (y1 - y0) * 0.86)}", P["gold_g_ln"], 2.2, 'opacity="0.8"'),
         sparkle(14, 15, 4.6)]
    return svg(64, 64, "\n".join(g))


def leaf_twin():
    g = [halo()]
    twig = "M14,53 C24,44 34,34 46,20"
    g.append(line(twig, P["twig_ln"], 7.4))
    g.append(line(twig, P["twig"], 3.6))
    g.append(leaf(28, 38, 6, 18, 7.4, "olive", sw=4.8, off=(1.2, 1.6)))
    g.append(leaf(36, 30, 59, 42, 7.4, "olive", sw=4.8, off=(1.2, 1.6)))
    # bud at the tip
    g.append(flat("ellipse", 'cx="47" cy="17" rx="4" ry="5.4" transform="rotate(40 47 17)"', P["olive_hi"], P["olive_ln"], 3))
    g.append(f'<path d="M13,26 Q15,23 18,22" fill="none" stroke="{P["olive_hi"]}" stroke-width="2.4" {ROUND}/>')
    g.append(sparkle(52, 52, 4.2))
    return svg(64, 64, "\n".join(g))


# ================================================================ hangers
# viewBox 120x200. Hook (60,6), rope (60,6)->(60,150) r 8, head centre (60,150) r 42.

def rope(y1):
    d = f"M60,10 L60,{y1}"
    twists = "\n".join(line(f"M57.6,{y} L62.4,{y + 4}", P["rope_ln"], 1.4, 'opacity="0.7"') for y in range(16, y1 - 2, 8))
    ring = (f'<circle cx="60" cy="8" r="5.2" fill="none" stroke="{P["brass_ln"]}" stroke-width="6.4"/>'
            f'<circle cx="60" cy="8" r="5.2" fill="none" stroke="{P["brass"]}" stroke-width="2.8"/>')
    return "\n".join([line(d, P["rope_ln"], 9), line(d, P["rope"], 5), twists, ring])


def hang_bell():
    """Round brass lantern with star cut-outs, warm glow and a sleepy smile."""
    g = [rope(104)]
    g.append(f'<circle cx="60" cy="152" r="47" fill="{P["glow2"]}" opacity="0.28"/>')
    # chain stub + finial + dome cap
    g.append(blob("circle", 'cx="60" cy="102" r="5"', "brass", sw=3.4, off=(0.8, 1)))
    stars = []
    for x, y, r in ((36, 146, 7), (84, 146, 7), (60, 126, 6.4), (44, 176, 5.4), (76, 176, 5.4), (24, 160, 4), (96, 160, 4)):
        stars.append(f'<polygon points="{star_pts(x, y, r + 2)}" fill="{P["brass_ln"]}" opacity="0.55"/>')
        stars.append(f'<polygon points="{star_pts(x, y, r)}" fill="{P["glow"]}"/>')
    bands = (f'<path d="M14,134 Q60,124 106,134" fill="none" stroke="{P["brass_sh"]}" stroke-width="3"/>'
             f'<path d="M16,174 Q60,184 104,174" fill="none" stroke="{P["brass_sh"]}" stroke-width="3"/>')
    hi = f'<path d="M26,132 C30,124 38,118 46,115" fill="none" stroke="{P["brass_hi"]}" stroke-width="4.4" {ROUND}/>'
    g.append(blob("circle", 'cx="60" cy="152" r="40"', "brass", off=(3, 4), inner=bands + "\n".join(stars), hi=hi))
    g.append(blob("path", 'd="M36,118 Q38,104 60,104 Q82,104 84,118 Z"', "brass", sw=4, off=(1.5, 2),
                  hi=f'<path d="M44,112 Q50,108 56,108" fill="none" stroke="{P["brass_hi"]}" stroke-width="2.6" {ROUND}/>'))
    g.append(flat("rect", 'x="32" y="116" width="56" height="7" rx="3.5"', P["brass_sh"], P["brass_ln"], 3.4))
    # bottom tip + tassel
    g.append(blob("path", 'd="M48,189 L72,189 Q68,197 60,198 Q52,197 48,189 Z"', "brass", sw=3.4, off=(1, 1)))
    g.append(sleepy_face(60, 154, 1.1, col=P["brass_ln"]))
    return svg(120, 200, "\n".join(g))


def hang_nest():
    """A big bunch of dates on a golden stalk, a little leaf on top."""
    g = [rope(102)]
    # golden stalk strands fanning out into the cluster
    for d in ("M60,100 C56,116 44,124 34,134", "M60,100 C64,116 76,124 86,134",
              "M60,100 C59,118 56,130 52,142", "M60,100 C61,118 66,130 70,142"):
        g.append(line(d, P["stalk_ln"], 7))
        g.append(line(d, P["stalk"], 3.4))
    # leaves on top
    g.append(leaf(60, 104, 30, 96, 6, "olive", sw=3.4))
    g.append(leaf(60, 104, 90, 94, 6, "olive", sw=3.4))
    g.append(blob("rect", 'x="52" y="98" width="16" height="12" rx="5"', "stalk", sw=3.6, off=(1, 1.4)))
    # dark backing so no gaps show between the dates
    g.append(flat("path", 'd="M30,128 Q60,116 90,128 Q104,150 94,176 Q78,196 60,196 Q42,196 26,176 Q16,150 30,128 Z"',
                  P["date_sh"], P["date_ln"], 4))
    dates = [  # back row first
        (34, 136, -30), (52, 128, -10), (70, 128, 10), (88, 138, 30),
        (24, 158, -20), (42, 148, -8), (60, 146, 0), (78, 148, 8), (96, 160, 20),
        (32, 174, -14), (50, 166, -4), (70, 166, 6), (88, 176, 14),
        (44, 186, -6), (60, 182, 0), (76, 186, 6),
    ]
    for x, y, rot in dates:
        hi = f'<ellipse cx="{f(x - 3)}" cy="{f(y - 5)}" rx="2.4" ry="4" fill="{P["date_hi"]}" opacity="0.9" transform="rotate({rot} {x} {y})"/>'
        g.append(blob("ellipse", f'cx="{x}" cy="{y}" rx="9.5" ry="12.5" transform="rotate({rot} {x} {y})"', "date",
                      sw=3.4, off=(1.4, 2), hi=hi))
    return svg(120, 200, "\n".join(g))


GOURD = ("M53,110 L67,110 C71,115 75,119 75,125 C75,129 71,130 72,133 C91,137 98,151 96,165 "
         "C94,183 79,195 60,195 C41,195 26,183 24,165 C22,151 29,137 48,133 C49,130 45,129 45,125 "
         "C45,119 49,115 53,110 Z")


def hang_lantern():
    """A round water gourd in a rope net with a cork and a sleepy smile."""
    g = [rope(100)]
    # net cords from the cork collar down over the gourd
    net = []
    for k in range(-2, 3):
        net.append(line(f"M{60 + k * 7},128 Q{60 + k * 26},150 {60 + k * 17},196", P["rope_ln"], 4.6))
        net.append(line(f"M{60 + k * 7},128 Q{60 + k * 26},150 {60 + k * 17},196", P["rope"], 2))
    for y, w in ((142, 38), (184, 32)):
        net.append(line(f"M{60 - w},{y} Q60,{y + 7} {60 + w},{y}", P["rope_ln"], 4.6))
        net.append(line(f"M{60 - w},{y} Q60,{y + 7} {60 + w},{y}", P["rope"], 2))
    for x, y in ((40, 145), (60, 146), (80, 145)):
        net.append(f'<circle cx="{x}" cy="{y}" r="2.4" fill="{P["rope_sh"]}" stroke="{P["rope_ln"]}" stroke-width="1.2"/>')
    hi = f'<path d="M34,150 C35,142 40,138 46,137" fill="none" stroke="{P["gourd_hi"]}" stroke-width="4.4" {ROUND}/>'
    g.append(blob("path", f'd="{GOURD}"', "gourd", off=(3, 4), inner="\n".join(net), hi=hi))
    g.append(f'<path d="{GOURD}" fill="none" stroke="{P["gourd_ln"]}" stroke-width="4" {ROUND}/>')
    # face on a clear patch between cords
    g.append(f'<ellipse cx="60" cy="163" rx="25" ry="14" fill="{P["gourd"]}"/>')
    g.append(sleepy_face(60, 157, 1.0, col=P["gourd_ln"]))
    # rope collar + cork
    g.append(flat("rect", 'x="44" y="122" width="32" height="8" rx="4"', P["rope"], P["rope_ln"], 3.4))
    g.append(blob("path", 'd="M51,98 L69,98 Q70,104 67,111 L53,111 Q50,104 51,98 Z"', "cork", sw=3.6, off=(1, 1.4),
                  inner=f'<circle cx="57" cy="104" r="1.4" fill="{P["cork_sh"]}"/><circle cx="63" cy="107" r="1.2" fill="{P["cork_sh"]}"/>'))
    return svg(120, 200, "\n".join(g))


# ================================================================ stacks (bottom-centred)
# Hit rect = viewBox inset 8 px left/right and 6 px top; flat tops at y 6.

def carved_sun(cx, cy, r, rays=10):
    g = []
    for i in range(rays):
        a = 2 * math.pi * i / rays
        x0, y0 = cx + (r + 3) * math.cos(a), cy + (r + 3) * math.sin(a)
        x1, y1 = cx + (r + 8) * math.cos(a), cy + (r + 8) * math.sin(a)
        g.append(line(f"M{f(x0 + 0.8)},{f(y0 + 1)} L{f(x1 + 0.8)},{f(y1 + 1)}", P["sand_hi"], 3.4, 'opacity="0.7"'))
        g.append(line(f"M{f(x0)},{f(y0)} L{f(x1)},{f(y1)}", P["carve"], 3.4))
    g.append(f'<circle cx="{f(cx + 0.8)}" cy="{f(cy + 1)}" r="{f(r)}" fill="none" stroke="{P["sand_hi"]}" stroke-width="3" opacity="0.7"/>')
    g.append(f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}" fill="{P["sand_sh"]}" stroke="{P["carve"]}" stroke-width="3"/>')
    return "\n".join(g)


def stack_stump():
    """Sandstone block: layered stripes and a little carved sun."""
    d = "M10,6 L140,6 Q144,6 144,10 L144,90 L6,90 L6,10 Q6,6 10,6 Z"
    layers = "\n".join(line(f"M0,{y} Q40,{y - 3} 75,{y} T150,{y}", P["layer"], 5) +
                       line(f"M0,{y + 3} Q40,{y} 75,{y + 3} T150,{y + 3}", P["sand_sh"], 1.8, 'opacity="0.8"')
                       for y in (32, 56, 76))
    top = f'<rect x="0" y="0" width="150" height="15" fill="{P["sand_hi"]}" opacity="0.8"/>' \
          f'<path d="M6,15 L144,15" stroke="{P["sand_sh"]}" stroke-width="2"/>'
    hi = f'<path d="M14,22 L14,48" stroke="{P["sand_hi"]}" stroke-width="3.4" {ROUND}/>'
    g = [blob("path", f'd="{d}"', "sand", off=(3, 3), inner=top + layers + carved_sun(108, 48, 9), hi=hi)]
    # chips / pebbles
    g.append(flat("path", 'd="M30,64 L36,60 L40,66 Z"', P["sand_sh"], P["carve"], 1.8))
    g.append(flat("circle", 'cx="54" cy="42" r="2"', P["carve"]))
    return svg(150, 90, "\n".join(g))


def stack_shroom():
    """Squat clay pot with a flat wooden lid and a painted zig-zag band."""
    g = []
    pot = "M14,17 L96,17 C103,28 106,46 104,62 C103,76 99,86 92,90 L18,90 C11,86 7,76 6,62 C4,46 7,28 14,17 Z"
    zz = "M0,46 " + " ".join(f"L{x},{40 if i % 2 else 52}" for i, x in enumerate(range(6, 112, 8)))
    band = (f'<rect x="0" y="36" width="110" height="20" fill="{P["cream"]}"/>'
            f'{line(zz, P["saffron"], 4)}'
            f'<path d="M0,36 L110,36 M0,56 L110,56" stroke="{P["clay_ln"]}" stroke-width="2.4"/>')
    hi = f'<path d="M14,30 C12,38 11,46 12,52" fill="none" stroke="{P["clay_hi"]}" stroke-width="4" {ROUND}/>'
    g.append(blob("path", f'd="{pot}"', "clay", off=(3, 4), inner=band, hi=hi))
    g.append(sleepy_face(55, 68, 0.95, col=P["clay_ln"]))
    # flat wooden lid (top y 6, fills the hit rect width)
    grain = (f'<path d="M14,10 L50,10 M60,14 L96,14" stroke="{P["wood_sh"]}" stroke-width="1.8" {ROUND}/>'
             f'<path d="M10,9 L30,9" stroke="{P["wood_hi"]}" stroke-width="2.2" {ROUND}/>')
    g.append(blob("rect", 'x="4" y="6" width="102" height="13" rx="4"', "wood", off=(1.5, 2), inner=grain))
    return svg(110, 90, "\n".join(g))


def stack_stone():
    """Tall sandstone pillar with a carved spiral sun."""
    g = []
    shaft = "M13,18 L87,18 L88,108 L12,108 Z"
    flutes = "\n".join(line(f"M{x},26 L{x},100", P["layer"], 3) for x in (24, 76))
    sun = carved_sun(50, 62, 15, 12) + "\n" + \
        f'<path d="{spiral(50, 62, 11, 1.8, 0.4, 50)}" fill="none" stroke="{P["carve"]}" stroke-width="3" {ROUND}/>'
    hi = f'<path d="M18,26 L18,98" stroke="{P["sand_hi"]}" stroke-width="3.4" {ROUND}/>'
    g.append(blob("path", f'd="{shaft}"', "sand", off=(3, 2), inner=flutes + sun, hi=hi))
    # capital (flat top at y 6) and base
    g.append(blob("rect", 'x="4" y="6" width="92" height="14" rx="3"', "sand", off=(1.5, 2),
                  inner=f'<path d="M4,13 L96,13" stroke="{P["layer"]}" stroke-width="3"/>',
                  hi=f'<path d="M10,9.5 L40,9.5" stroke="{P["sand_hi"]}" stroke-width="2.4" {ROUND}/>'))
    g.append(blob("rect", 'x="5" y="106" width="90" height="14" rx="3"', "sand", off=(1.5, 2),
                  inner=f'<path d="M5,112 L95,112" stroke="{P["layer"]}" stroke-width="3"/>'))
    return svg(100, 120, "\n".join(g))


def stack_log():
    """Rolled-up striped rug lying on its side, spiral end visible, flat top."""
    body = "M10,6 L132,6 L132,70 L10,70 Q6,70 6,66 L6,10 Q6,6 10,6 Z"
    stripes = []
    for x, col, w in ((22, P["cream"], 8), (34, P["saffron"], 5), (60, P["rug_olive"], 7), (76, P["cream"], 4),
                      (100, P["saffron"], 6), (114, P["cream"], 8)):
        stripes.append(f'<rect x="{x}" y="0" width="{w}" height="70" fill="{col}"/>')
    # diamonds on the olive stripe
    for y in (18, 38, 58):
        stripes.append(f'<polygon points="{poly([(63.5, y - 5), (68, y), (63.5, y + 5), (59, y)])}" fill="{P["cream"]}"/>')
    stripes.append(f'<rect x="0" y="52" width="150" height="18" fill="{P["rug_ln"]}" opacity="0.22"/>')
    hi = f'<path d="M12,13 L120,13" stroke="{P["rug_hi"]}" stroke-width="3.4" {ROUND} opacity="0.85"/>'
    g = [blob("path", f'd="{body}"', "rug", off=(0, 3), inner="\n".join(stripes), hi=hi)]
    # fringe on the left end
    for y in range(14, 66, 8):
        g.append(line(f"M6,{y} L1,{y + 2}", P["rug_ln"], 4))
        g.append(line(f"M6,{y} L1,{y + 2}", P["cream"], 1.8))
    # spiral end
    end_inner = (f'<path d="{spiral(133, 38, 26, 3.0, 0.3, 90, r0=0.05)}" fill="none" stroke="{P["cream"]}" stroke-width="4.6" '
                 f'transform="translate(133 38) scale(0.52 1.1) translate(-133 -38)"/>'
                 f'<path d="{spiral(133, 38, 26, 3.0, 0.3, 90, r0=0.05)}" fill="none" stroke="{P["rug_ln"]}" stroke-width="2" '
                 f'transform="translate(133 38) scale(0.52 1.1) translate(-133 -38) translate(2.6 0)" opacity="0.7"/>')
    g.append(blob("ellipse", 'cx="132" cy="38" rx="14.5" ry="31.5"', "rug", off=(-1.5, 2), inner=end_inner))
    return svg(150, 70, "\n".join(g))


# ================================================================ vent
# viewBox 140x120, bottom-centre (70,120), hit inset 12. An oasis fountain.

def vent():
    g = []
    # pedestal
    g.append(blob("path", 'd="M46,96 L94,96 L100,112 Q102,118 96,118 L44,118 Q38,118 40,112 Z"', "sand", off=(2, 2),
                  hi=f'<path d="M50,102 L47,112" stroke="{P["sand_hi"]}" stroke-width="3" {ROUND}/>'))
    g.append(flat("rect", 'x="30" y="113" width="80" height="7" rx="3"', P["sand_sh"], P["sand_ln"], 3.4))
    # central spout column with a small cup on top
    g.append(blob("rect", 'x="62" y="22" width="16" height="40" rx="4"', "sand", sw=3.6, off=(1.5, 1),
                  hi=f'<path d="M66,28 L66,52" stroke="{P["sand_hi"]}" stroke-width="2.4" {ROUND}/>'))
    g.append(blob("path", 'd="M52,14 L88,14 Q86,26 70,26 Q54,26 52,14 Z"', "sand", sw=3.6, off=(1, 1.4)))
    g.append(flat("ellipse", 'cx="70" cy="14" rx="17" ry="4"', P["water"], P["water_ln"], 3))
    # a little water dome bubbling out of the cup (the game draws the spray above)
    g.append(blob("path", 'd="M60,14 Q62,5 70,4 Q78,5 80,14 Z"', "water", sw=3, off=(1, 1),
                  hi=f'<path d="M64,10 Q66,7 69,6.5" fill="none" stroke="{P["water_hi"]}" stroke-width="2" {ROUND}/>'))
    # bowl
    bowl = "M10,52 L130,52 Q128,78 108,92 Q92,102 70,102 Q48,102 32,92 Q12,78 10,52 Z"
    band = f'<path d="M14,64 Q70,76 126,64" fill="none" stroke="{P["layer"]}" stroke-width="4"/>'
    hi = f'<path d="M20,62 Q24,76 34,84" fill="none" stroke="{P["sand_hi"]}" stroke-width="4" {ROUND}/>'
    g.append(blob("path", f'd="{bowl}"', "sand", off=(3, 4), inner=band, hi=hi))
    # water surface (blue, darker than Nutmeg)
    g.append(blob("ellipse", 'cx="70" cy="52" rx="58" ry="9"', "water", sw=4, off=(0, -2),
                  inner=f'<path d="M30,52 Q40,48 50,52 M84,51 Q94,47 104,51" fill="none" stroke="{P["water_hi"]}" stroke-width="2.4" {ROUND}/>'))
    # column foot standing in the water, with ripples round it
    g.append(blob("rect", 'x="62" y="40" width="16" height="13" rx="2"', "sand", sw=3.6, off=(1.5, 0)))
    g.append(f'<path d="M50,55 Q70,61 90,55" fill="none" stroke="{P["water_hi"]}" stroke-width="2.4" {ROUND}/>')
    g.append(sleepy_face(70, 74, 1.35, col=P["sand_ln"]))
    return svg(140, 120, "\n".join(g))


# ================================================================ HUD hearts
# viewBox 64x40, drawn 48x30 -> 4 px outline = 5.33 units.
BS = 5.2
HEART = ("M32,36 C24,31 8,23 8,14.5 C8,8 13,4.5 19,4.5 C25,4.5 29,8 32,12.5 "
         "C35,8 39,4.5 45,4.5 C51,4.5 56,8 56,14.5 C56,23 40,31 32,36 Z")


def battery(full):
    g = []
    if full:
        veins = (line("M32,13 L32,32", P["heart_ln"], 2.2, 'opacity="0.7"') +
                 line("M32,20 L22,14 M32,20 L42,14 M32,27 L24,23 M32,27 L40,23", P["heart_sh"], 1.8))
        hi = f'<path d="M13,13 Q14,8.5 19,8.5" fill="none" stroke="{P["heart_hi"]}" stroke-width="3" {ROUND}/>'
        g.append(blob("path", f'd="{HEART}"', "heart", sw=BS, off=(1.4, 2), inner=veins, hi=hi))
        g.append(line("M32,12 Q33,6 37,3", P["heart_ln"], 4.4))
        g.append(line("M32,12 Q33,6 37,3", P["heart"], 1.8))
    else:
        g.append(f'<path d="{HEART}" fill="{P["empty"]}" opacity="0.55"/>')
        g.append(f'<path d="{HEART}" fill="none" stroke="{P["empty_ln"]}" stroke-width="{f(BS * 0.8)}" {ROUND}/>')
        g.append(line("M32,14 L32,30", P["empty_ln"], 1.8, 'opacity="0.6"'))
        g.append(line("M32,12 Q33,6 37,3", P["empty_ln"], 3))
    return svg(64, 40, "\n".join(g))


# ================================================================ meerkat (decorative)
# viewBox 90x110, bottom-centre (45,110). Frame 0: arm down, frame 1: arm up waving.

def robot(frame):
    g = []
    # sand mound
    g.append(blob("path", 'd="M10,110 Q14,100 28,101 Q45,96 62,101 Q76,100 80,110 Z"', "sand", sw=3.4, off=(1, 1.4)))
    # tail curling on the sand behind
    g.append(line("M52,96 C64,100 72,102 78,96", P["mk_ln"], 7))
    g.append(line("M52,96 C64,100 72,102 78,96", P["mk"], 3.4))
    g.append(f'<circle cx="78" cy="96" r="2.4" fill="{P["mk_patch"]}"/>')
    # feet
    for x in (37, 53):
        g.append(flat("ellipse", f'cx="{x}" cy="103" rx="7" ry="4"', P["mk_sh"], P["mk_ln"], 3))
    # body
    belly = f'<ellipse cx="45" cy="80" rx="8.5" ry="16" fill="{P["mk_belly"]}"/>'
    g.append(blob("path", 'd="M45,52 C58,52 61,72 60,86 C59,98 53,103 45,103 C37,103 31,98 30,86 C29,72 32,52 45,52 Z"',
                  "mk", sw=3.8, off=(1.6, 2), inner=belly,
                  hi=f'<path d="M35,66 C35,62 37,59 40,57" fill="none" stroke="{P["mk_hi"]}" stroke-width="2.6" {ROUND}/>'))
    # arms: left holds its tummy; right waves on frame 1
    arm_l = "M36,62 Q32,72 40,76"
    arm_r = "M54,62 Q58,72 50,76" if frame == 0 else "M54,60 Q64,52 66,40"
    for a in (arm_l, arm_r):
        g.append(line(a, P["mk_ln"], 7.4))
        g.append(line(a, P["mk"], 3.6))
    hand_r = (50, 76) if frame == 0 else (66.4, 38.4)
    for hx, hy in ((40, 76), hand_r):
        g.append(flat("circle", f'cx="{hx}" cy="{hy}" r="3.4"', P["mk"], P["mk_ln"], 2.4))
    # head
    for ex in (32, 58):
        g.append(flat("circle", f'cx="{ex}" cy="34" r="4.4"', P["mk_sh"], P["mk_ln"], 2.8))
        g.append(f'<circle cx="{ex}" cy="34" r="1.8" fill="{P["mk_patch"]}"/>')
    g.append(blob("path", 'd="M45,24 C55,24 59,32 59,39 C59,47 52,52 45,52 C38,52 31,47 31,39 C31,32 35,24 45,24 Z"',
                  "mk", sw=3.8, off=(1.4, 2),
                  inner=f'<ellipse cx="45" cy="45" rx="7.5" ry="6" fill="{P["mk_belly"]}"/>',
                  hi=f'<path d="M37,30 Q40,27 44,27" fill="none" stroke="{P["mk_hi"]}" stroke-width="2.4" {ROUND}/>'))
    for ex in (39, 51):
        g.append(f'<ellipse cx="{ex}" cy="38" rx="4.4" ry="3.8" fill="{P["mk_patch"]}"/>')
        g.append(f'<circle cx="{ex + 0.4}" cy="38" r="2.2" fill="{P["eye"]}"/>')
        g.append(f'<circle cx="{ex + 1.2}" cy="37" r="0.9" fill="#ffffff"/>')
    g.append(f'<ellipse cx="45" cy="44" rx="2.4" ry="1.7" fill="{P["mk_patch"]}"/>')
    g.append(line("M42,47 Q45,49.5 48,47", P["mk_ln"], 1.8))
    g.append(f'<ellipse cx="35.5" cy="45" rx="2.4" ry="1.5" fill="{P["fblush"]}"/>')
    g.append(f'<ellipse cx="54.5" cy="45" rx="2.4" ry="1.5" fill="{P["fblush"]}"/>')
    if frame == 1:
        g.append(line("M71,34 Q74,38 73,43 M72,28 Q77,30 79,35", P["mk_ln"], 2, 'opacity="0.7"'))
    return svg(90, 110, "\n".join(g))


# ================================================================ icon

def icon():
    g = [f'<rect x="0" y="0" width="256" height="256" fill="{P["icon_bg"]}"/>']
    g.append(flat("circle", 'cx="128" cy="128" r="118"', P["rim"], P["rim_ln"], 6))
    g.append(flat("circle", 'cx="128" cy="128" r="104"', P["badge"], P["rim_ln"], 4))
    g.append(f'<path d="M36,170 A100,100 0 0 0 220,170 A104,104 0 0 1 36,170 Z" fill="{P["badge_sh"]}"/>')
    g.append(f'<path d="M50,96 A84,84 0 0 1 100,42" fill="none" stroke="#fff3c8" stroke-width="7" {ROUND}/>')
    # little ringed planet (top-left)
    ring = 'cx="70" cy="66" rx="31" ry="8.5" transform="rotate(-18 70 66)"'
    g.append(f'<ellipse {ring} fill="none" stroke="{P["ringc_ln"]}" stroke-width="7.4"/>')
    g.append(f'<ellipse {ring} fill="none" stroke="{P["ringc"]}" stroke-width="3.4"/>')
    g.append(blob("circle", 'cx="70" cy="66" r="18"', "planet", sw=4, off=(2, 2.5)))
    # front half of the ring over the planet
    cid_r = uid("rg")
    g.append(f'<clipPath id="{cid_r}"><rect x="30" y="66" width="80" height="30" transform="rotate(-18 70 66)"/></clipPath>')
    g.append(f'<g clip-path="url(#{cid_r})"><ellipse {ring} fill="none" stroke="{P["ringc_ln"]}" stroke-width="7.4"/>'
             f'<ellipse {ring} fill="none" stroke="{P["ringc"]}" stroke-width="3.4"/></g>')
    g.append(sparkle(196, 70, 7, "#fffbe6"))
    g.append(sparkle(48, 150, 5.5, "#fffbe6"))
    # Nutmeg with a big jetpack puff
    s = 1.55
    tx, ty = 128 - 60 * s, 140 - 64 * s
    cid = uid("ic")
    g.append(f'<clipPath id="{cid}"><circle cx="128" cy="128" r="104"/></clipPath>')
    g.append(f'<g clip-path="url(#{cid})"><g transform="translate({f(tx)} {f(ty)}) scale({s})">'
             + flame(1) + snail_body() + "</g></g>")
    return svg(256, 256, "\n".join(g))


# ================================================================ main
FILES = {
    "pup_0.svg": lambda: pup(0),
    "pup_1.svg": lambda: pup(1),
    "pup_2.svg": lambda: pup(2),
    "pup_hurt.svg": lambda: pup(2, eyes="dizzy", stalks="wobbly", mouth="o"),
    "pup_sleep.svg": pup_sleep,
    "sprout.svg": sprout,
    "leaf_round.svg": leaf_round,
    "leaf_long.svg": leaf_long,
    "leaf_twin.svg": leaf_twin,
    "hang_bell.svg": hang_bell,
    "hang_nest.svg": hang_nest,
    "hang_lantern.svg": hang_lantern,
    "stack_stump.svg": stack_stump,
    "stack_shroom.svg": stack_shroom,
    "stack_stone.svg": stack_stone,
    "stack_log.svg": stack_log,
    "vent.svg": vent,
    "battery_full.svg": lambda: battery(True),
    "battery_empty.svg": lambda: battery(False),
    "robot_0.svg": lambda: robot(0),
    "robot_1.svg": lambda: robot(1),
    "icon.svg": icon,
}

# Old outputs from the forks (none are expected today) are removed if found.
STALE = ["fox_0.svg", "fox_1.svg", "fox_2.svg", "fox_hurt.svg", "fox_sleep.svg",
         "acorn.svg", "acorn_round.svg", "acorn_long.svg", "acorn_twin.svg",
         "hang_claw.svg", "hang_magnet.svg", "hang_bucket.svg",
         "stack_crate.svg", "stack_gear.svg", "stack_can.svg", "stack_box.svg"]

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for name in STALE:
        p = os.path.join(OUT, name)
        if os.path.exists(p):
            os.remove(p)
            print("removed stale", name)
    for name, fn in FILES.items():
        _uid[0] = 0  # identical ids per file keeps pup frames byte-comparable
        with open(os.path.join(OUT, name), "w", encoding="utf-8") as fh:
            fh.write(fn())
    print(f"wrote {len(FILES)} files to {OUT}")
