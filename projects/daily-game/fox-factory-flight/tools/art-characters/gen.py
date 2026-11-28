#!/usr/bin/env python3
"""Character art generator for Rusty's Acorn Works.

Writes every character / obstacle / HUD SVG listed in docs/DESIGN.md section 4
("Characters") into game/assets/default/. 100 % hand-written vector shapes:
no text, fonts, images, scripts, blur filters or external references.

Style (DESIGN.md section 3): 4 px outlines at drawn size in a darker shade of
the fill (never black), round joins, one-step shading (flat base + one darker
shadow shape + one small highlight), light from the top-left.

Run:  python3 tools/art-characters/gen.py
Then: node tools/art-characters/sheet.js   (contact sheets + fox frame diff)
"""
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "..", "game", "assets", "default"))

# ---------------------------------------------------------------- palette
# Each colour family: base, _sh (shadow), _ln (outline), _hi (highlight).
P = {
    # Rusty (the only orange thing in the game)
    "fox": "#f28a38", "fox_sh": "#d66d22", "fox_ln": "#94460f", "fox_hi": "#ffc790",
    "cream": "#fff2d9", "cream_sh": "#f1d8ad", "cream_ln": "#b58a55",
    "sock": "#7b4326", "sock_sh": "#5f311a", "sock_ln": "#4a2614",
    "eye": "#3a2216", "eye_hi": "#ffffff", "nose": "#5a2f1c", "blush": "#ff9c8c",
    # propeller backpack
    "brass": "#e8b84e", "brass_sh": "#c8953a", "brass_ln": "#8a6420", "brass_hi": "#fbe6a8",
    "teal": "#36aca4", "teal_sh": "#278b84", "teal_ln": "#1a605b", "teal_hi": "#a2e6df",
    "blade": "#e9463c", "blade_sh": "#bd3129", "blade_ln": "#86221b", "blade_hi": "#ffa294",
    # acorns
    "nut": "#bb7236", "nut_sh": "#995721", "nut_ln": "#653611", "nut_hi": "#e8ad73",
    "cap": "#7d5433", "cap_sh": "#613f23", "cap_ln": "#422914", "cap_tx": "#a07650",
    "leaf": "#7cbc4a", "leaf_sh": "#5f9a35", "leaf_ln": "#3d6a1f",
    "halo": "#fff6d6",
    # machinery: mint / teal / grey / yellow, mid-value
    "mint": "#8fd3bf", "mint_sh": "#6db7a2", "mint_ln": "#3f7f6d", "mint_hi": "#d4f4ea",
    "steel": "#a9b7c1", "steel_sh": "#8796a2", "steel_ln": "#56646f", "steel_hi": "#e6eef3",
    "dark": "#5d6c78", "dark_sh": "#4a5762", "dark_ln": "#333e47",
    "yel": "#f6cf47", "yel_sh": "#dcae2c", "yel_ln": "#977318", "yel_hi": "#fff0a8",
    "sky": "#8cc8ea", "sky_sh": "#6aa9d0", "sky_ln": "#3d739a",
    "red": "#e2534c", "red_sh": "#bd3c36", "red_ln": "#862521", "red_hi": "#ffa8a0",
    # wood / cardboard (pale, desaturated so they never read as orange)
    "wood": "#d8b77f", "wood_sh": "#b99560", "wood_ln": "#7a5d36", "wood_hi": "#f2dcb0",
    "kraft": "#e3cb9c", "kraft_sh": "#c8ac78", "kraft_ln": "#8b7145",
    "tape": "#a9dcd2", "tape_ln": "#5f9c90",
    # faces on machines
    "face": "#2f3d4a", "face_hi": "#ffffff", "mblush": "#ff9fa0",
    # HUD
    "bat": "#5ccf6a", "bat_sh": "#3fae4e", "bat_ln": "#2c6e37", "bat_hi": "#c9f5c7",
    "case": "#f4f7f9", "case_ln": "#6f7d88", "case_e": "#dde3e8", "case_e_ln": "#8e99a3",
    # icon badge
    "badge": "#9edfcc", "badge_sh": "#7cc8b3", "rim": "#36aca4", "rim_sh": "#278b84", "rim_ln": "#1a605b",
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


def blob(tag, attrs, fam, sw=4, off=(3, 4), hi=None, inner="", P_=None):
    """Shaded shape: shadow-coloured base, the base colour shifted up-left
    (so a crescent of shadow remains bottom-right), optional highlight and
    extra inner detail, all clipped to the shape, then the outline on top."""
    c = P if P_ is None else P_
    base, shade, ln = c[fam], c[fam + "_sh"], c[fam + "_ln"]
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


def gear_pts(cx, cy, r_out, r_in, teeth, rot=0.0):
    pts = []
    n = teeth * 4
    for i in range(n):
        a = rot + 2 * math.pi * i / n
        r = r_out if (i % 4) in (1, 2) else r_in
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def eye_dot(cx, cy, rx, ry, sw=None):
    """Big glossy cartoon eye (dark oval + two highlights)."""
    g = [f'<ellipse cx="{f(cx)}" cy="{f(cy)}" rx="{f(rx)}" ry="{f(ry)}" fill="{P["face"]}"/>',
         f'<circle cx="{f(cx - rx * 0.32)}" cy="{f(cy - ry * 0.36)}" r="{f(rx * 0.42)}" fill="#fff"/>',
         f'<circle cx="{f(cx + rx * 0.35)}" cy="{f(cy + ry * 0.38)}" r="{f(rx * 0.18)}" fill="#fff"/>']
    return "\n".join(g)


# ================================================================ Rusty
# Body centre (60,64), hit r 28. Everything at y >= 26 is the body and is
# identical across fox_0/1/2; the propeller (blades + hub) lives in y < 24.

def fox_tail_fly():
    d = "M37,62 C29,50 17,43 10,48 C3,54 5,70 13,78 C20,85 31,82 39,76 Z"
    cid = uid("t")
    tip = (f'<clipPath id="{cid}"><path d="{d}"/></clipPath>'
           f'<g clip-path="url(#{cid})"><ellipse cx="8" cy="60" rx="12" ry="22" fill="{P["cream"]}"/>'
           f'<ellipse cx="12" cy="70" rx="6" ry="12" fill="{P["cream_sh"]}"/></g>')
    shaded = blob("path", f'd="{d}"', "fox", off=(2, 4),
                  hi=f'<path d="M31,56 C25,50 19,47 15,49" fill="none" stroke="{P["fox_hi"]}" stroke-width="3" {ROUND}/>')
    # drop blob's outline, add the cream tip, then outline on top
    g = [shaded.rsplit("\n", 1)[0], tip,
         f'<path d="M16,52 C14,58 15,66 19,72" fill="none" stroke="{P["cream_ln"]}" stroke-width="2" opacity="0.5" {ROUND}/>',
         f'<path d="{d}" fill="none" stroke="{P["fox_ln"]}" stroke-width="4" {ROUND}/>']
    return "\n".join(g)


def fox_tail_curl():
    d = "M36,70 C22,74 18,92 34,98 C50,103 74,100 88,92 C90,86 84,84 78,87 C66,92 50,93 42,88 C36,84 36,78 40,74 Z"
    cid = uid("t")
    return "\n".join([
        f'<clipPath id="{cid}"><path d="{d}"/></clipPath>',
        f'<path d="{d}" fill="{P["fox_sh"]}"/>',
        f'<g clip-path="url(#{cid})"><path d="{d}" fill="{P["fox"]}" transform="translate(-1 -3)"/>'
        f'<ellipse cx="88" cy="90" rx="13" ry="9" fill="{P["cream"]}"/></g>',
        f'<path d="{d}" fill="none" stroke="{P["fox_ln"]}" stroke-width="4" {ROUND}/>',
    ])


def fox_ear(tip, base_l, base_r, far=False, rot=0, pivot=(0, 0)):
    fam = "fox"
    d = f"M{f(base_l[0])},{f(base_l[1])} Q{f(tip[0] - 4)},{f(tip[1] + 4)} {f(tip[0])},{f(tip[1])} Q{f(tip[0] + 3)},{f(tip[1] + 6)} {f(base_r[0])},{f(base_r[1])} Z"
    cid = uid("e")
    ix = (base_l[0] + base_r[0]) / 2
    iy = (base_l[1] + base_r[1]) / 2
    inner = f"M{f(ix * .7 + base_l[0] * .3)},{f(iy * .7 + base_l[1] * .3 + 1)} L{f(tip[0] * .65 + ix * .35)},{f(tip[1] * .65 + iy * .35 + 1)} L{f(ix * .7 + base_r[0] * .3)},{f(iy * .7 + base_r[1] * .3 + 1)} Z"
    body = [f'<clipPath id="{cid}"><path d="{d}"/></clipPath>',
            f'<path d="{d}" fill="{P[fam + "_sh"] if far else P[fam]}"/>',
            f'<g clip-path="url(#{cid})">'
            f'<path d="{inner}" fill="{P["cream_sh"] if far else P["cream"]}" stroke="{P["cream_sh"]}" stroke-width="1.5" {ROUND}/>'
            f'<circle cx="{f(tip[0])}" cy="{f(tip[1])}" r="7" fill="{P["sock"]}"/></g>',
            f'<path d="{d}" fill="none" stroke="{P["fox_ln"]}" stroke-width="4" {ROUND}/>']
    g = "\n".join(body)
    if rot:
        g = f'<g transform="rotate({f(rot)} {f(pivot[0])} {f(pivot[1])})">{g}</g>'
    return g


def fox_eyes(kind, sw=4):
    if kind == "open":
        return eye_dot(80.5, 50, 4.6, 6.0) + "\n" + eye_dot(94.5, 49.5, 5.6, 7.2)
    if kind == "closed":
        return (line("M76,51 Q80.5,55 85,51", P["eye"], 2.8) + "\n" +
                line("M89.5,50.5 Q94.5,55.5 99.5,50.5", P["eye"], 3))
    if kind == "dizzy":
        out = []
        for cx, cy, r in ((80.5, 50, 5.2), (94.5, 49.5, 6.4)):
            pts = []
            out.append(f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r + 1.2)}" fill="#ffffff" stroke="{P["fox_ln"]}" stroke-width="1.6"/>')
            for i in range(0, 41):
                a = i * 0.32
                rr = r * (0.12 + 0.88 * i / 40)
                pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
            d = "M" + " L".join(f"{f(x)},{f(y)}" for x, y in pts)
            out.append(line(d, P["eye"], 1.7))
        return "\n".join(out)
    raise ValueError(kind)


def fox_head(eyes="open", ears="perky", mouth="smile"):
    g = []
    # ears first (their bases hide behind the head)
    if ears == "perky":
        g.append(fox_ear((69, 28), (68, 47), (82, 38), far=True))
        g.append(fox_ear((94, 27), (84, 38), (101, 46)))
    else:  # droopy: rotated back and down around their bases
        g.append(fox_ear((69, 28), (68, 47), (82, 38), far=True, rot=-26, pivot=(74, 43)))
        g.append(fox_ear((94, 27), (84, 38), (101, 46), rot=-30, pivot=(91, 42)))
    # head
    cheek = (f'<path d="M64,62 C72,74 92,78 104,66 L104,82 L64,82 Z" fill="{P["cream"]}"/>'
             f'<path d="M70,72 C80,78 94,77 104,70" fill="none" stroke="{P["cream_sh"]}" stroke-width="3"/>')
    g.append(blob("circle", 'cx="84" cy="56" r="19"', "fox", off=(2.5, 3.5), inner=cheek,
                  hi=f'<ellipse cx="76" cy="42" rx="6" ry="3" fill="{P["fox_hi"]}" transform="rotate(-28 76 42)"/>'))
    # snout
    d = "M90,55 C101,53 109,55 114,59 C111,65 102,68 90,68 Z"
    g.append(f'<path d="{d}" fill="{P["fox"]}"/>')
    g.append(f'<path d="M87,66.5 Q91,61.2 100,61.3 C107,61.2 111,60.6 113.5,60 C110,65 102,68 93,68.6 Q87,68.8 87,66.5 Z" fill="{P["cream"]}"/>')
    g.append(f'<path d="M98,66.6 C104,66 109,64 112.5,61.5 C110,65 104,67.6 98,67.8 Z" fill="{P["cream_sh"]}"/>')
    g.append(line("M98,54.3 C105,54.4 110,56.3 114,59 C111,65 102,68 94,67.6", P["cream_ln"], 3.2))
    g.append(f'<ellipse cx="112.2" cy="59" rx="3.8" ry="3.1" fill="{P["nose"]}"/>')
    g.append('<ellipse cx="111.2" cy="57.9" rx="1.4" ry="0.9" fill="#ffffff" opacity="0.85"/>')
    if mouth == "smile":
        g.append(line("M106,64.5 Q103,68 99,66", P["fox_ln"], 2.2))
    elif mouth == "o":
        g.append(f'<ellipse cx="102" cy="66" rx="2.4" ry="2" fill="{P["fox_ln"]}"/>')
    else:
        g.append(line("M105,65 Q103,66 101,65", P["fox_ln"], 2))
    g.append(f'<ellipse cx="85" cy="62" rx="5" ry="3" fill="{P["blush"]}" opacity="0.7"/>')
    g.append(fox_eyes(eyes))
    return "\n".join(g)


def fox_body(eyes="open", ears="perky", tail="fly", mouth="smile"):
    g = []
    mast = blob("rect", 'x="57" y="15" width="6" height="30" rx="3"', "brass", sw=3, off=(1, 0))
    if tail == "fly":
        g.append(fox_tail_fly())
    # far legs (darker), then near legs, all tucked under the body
    g.append(flat("ellipse", 'cx="40" cy="88" rx="5" ry="8.5" transform="rotate(48 40 88)"', P["sock_sh"], P["sock_ln"], 3.5))
    g.append(flat("ellipse", 'cx="66" cy="90" rx="4.8" ry="8" transform="rotate(-38 66 90)"', P["sock_sh"], P["sock_ln"], 3.5))
    g.append(flat("ellipse", 'cx="48" cy="90" rx="5.2" ry="8.5" transform="rotate(42 48 90)"', P["sock"], P["sock_ln"], 3.5))
    g.append(flat("ellipse", 'cx="75" cy="88" rx="5.2" ry="8.5" transform="rotate(-42 75 88)"', P["sock"], P["sock_ln"], 3.5))
    # (the mast is drawn unshifted, before this group: see the return below)
    # body
    belly = f'<ellipse cx="60" cy="86" rx="20" ry="9" fill="{P["cream"]}"/>'
    g.append(blob("ellipse", 'cx="54" cy="70" rx="25" ry="18"', "fox", off=(2, 4), inner=belly,
                  hi=f'<path d="M38,60 C42,56 48,54 54,54" fill="none" stroke="{P["fox_hi"]}" stroke-width="3" {ROUND}/>'))
    # strap
    g.append(line("M64,60 C69,68 70,78 67,86", P["teal_ln"], 7))
    g.append(line("M64,60 C69,68 70,78 67,86", P["teal"], 3.5))
    # backpack: brass tank with a teal band and a little light
    band = (f'<rect x="40" y="49" width="34" height="6" fill="{P["teal"]}"/>'
            f'<rect x="40" y="54" width="34" height="1.6" fill="{P["teal_sh"]}"/>')
    g.append(blob("rect", 'x="43" y="39" width="26" height="23" rx="8"', "brass", off=(2, 3), inner=band,
                  hi=f'<rect x="47" y="42" width="9" height="3.2" rx="1.6" fill="{P["brass_hi"]}"/>'))
    g.append(flat("circle", 'cx="50" cy="58.4" r="1.6"', P["brass_ln"]))
    g.append(flat("circle", 'cx="62" cy="58.4" r="1.6"', P["brass_ln"]))
    if tail == "curl":
        g.append(fox_tail_curl())
    g.append(fox_head(eyes, ears, mouth))
    # Body art is authored 5 px right of its final place; shift it so the
    # head sits nearer the hit circle around (60,64). The mast stays at x 60.
    return mast + '\n<g transform="translate(-5 0)">\n' + "\n".join(g) + "\n</g>"


def propeller(frame, still=False):
    """Blades + hub around (60,14); stays inside y 6..23."""
    g = []
    if frame == 0:
        for cx in (42, 78):
            g.append(blob("ellipse", f'cx="{cx}" cy="14" rx="18" ry="5.5"', "blade", sw=3.5, off=(1, 2),
                          hi=f'<ellipse cx="{cx - 6}" cy="12" rx="5" ry="1.3" fill="{P["blade_hi"]}"/>'))
    elif frame == 1:
        # three-quarter turn: near blade swings toward the viewer (fatter, lower)
        g.append(blob("ellipse", 'cx="47" cy="12.5" rx="13" ry="3.6" transform="rotate(-7 60 14)"', "blade", sw=3.5, off=(1, 1.5)))
        g.append(blob("ellipse", 'cx="74" cy="15.5" rx="15" ry="6.5" transform="rotate(-7 60 14)"', "blade", sw=3.5, off=(1, 2),
                      hi=f'<ellipse cx="70" cy="13.5" rx="5" ry="1.4" fill="{P["blade_hi"]}" transform="rotate(-7 60 14)"/>'))
    else:
        # edge-on blur: a faint spinning disc + a thin bright blade line
        g.append(f'<ellipse cx="60" cy="14" rx="37" ry="6" fill="{P["blade"]}" opacity="0.22"/>')
        g.append(f'<ellipse cx="60" cy="14" rx="37" ry="6" fill="none" stroke="{P["blade_ln"]}" stroke-width="1.6" opacity="0.35"/>')
        g.append(line("M28,12.2 Q44,9.6 52,10.8", P["blade_hi"], 1.8, 'opacity="0.9"'))
        g.append(line("M68,17.4 Q80,18.6 92,16", P["blade_sh"], 1.8, 'opacity="0.8"'))
        g.append(flat("rect", 'x="26" y="12.2" width="68" height="3.6" rx="1.8"', P["blade"], P["blade_ln"], 2))
    # hub (brass with a teal cap)
    g.append(blob("circle", 'cx="60" cy="14" r="5.5"', "brass", sw=3, off=(1, 1.5)))
    g.append(f'<circle cx="60" cy="14" r="2.2" fill="{P["teal"]}"/>')
    out = "\n".join(g)
    if still:
        out = f'<g transform="rotate(-6 60 14)">{out}</g>'
    return out


def fox(frame, eyes="open", mouth="smile"):
    return svg(120, 110, fox_body(eyes=eyes, mouth=mouth) + "\n" + propeller(frame))


def fox_sleep():
    return svg(120, 110, fox_body(eyes="closed", ears="droopy", tail="curl", mouth="rest") + "\n" + propeller(0, still=True))


# ================================================================ acorns
# viewBox 64, drawn 44 px -> 4 px outline = 5.8 units. Centre (32,32), r 22.
AS = 4 * 64 / 44


def halo(cid):
    return (f'<radialGradient id="{cid}"><stop offset="0.45" stop-color="{P["halo"]}" stop-opacity="0.8"/>'
            f'<stop offset="0.75" stop-color="{P["halo"]}" stop-opacity="0.45"/>'
            f'<stop offset="1" stop-color="{P["halo"]}" stop-opacity="0"/></radialGradient>'
            f'<circle cx="32" cy="32" r="32" fill="url(#{cid})"/>')


def cap_texture(cx, cy, rx, ry, step=5.0):
    g = []
    y = cy - ry
    row = 0
    while y < cy + ry:
        x = cx - rx + (step / 2 if row % 2 else 0)
        while x < cx + rx:
            g.append(f'<path d="M{f(x - 1.8)},{f(y + 1.2)} Q{f(x)},{f(y + 3)} {f(x + 1.8)},{f(y + 1.2)}" fill="none" '
                     f'stroke="{P["cap_tx"]}" stroke-width="1.4" stroke-linecap="round"/>')
            x += step
        y += step * 0.8
        row += 1
    return "".join(g)


def acorn_shape(cx, cy, s=1.0, slim=False, sw=AS):
    """One acorn centred at (cx,cy); size 1.0 = ~38 units tall."""
    nrx, nry = (10.5 if slim else 15.5) * s, (16.5 if slim else 14) * s
    ny = cy + 5 * s
    tipy = ny + nry + (5 if slim else 3.5) * s
    nut = (f"M{f(cx - nrx)},{f(ny - 2 * s)} C{f(cx - nrx)},{f(ny + nry * 0.8)} {f(cx - 3 * s)},{f(tipy - 2 * s)} {f(cx)},{f(tipy)} "
           f"C{f(cx + 3 * s)},{f(tipy - 2 * s)} {f(cx + nrx)},{f(ny + nry * 0.8)} {f(cx + nrx)},{f(ny - 2 * s)} Z")
    g = [blob("path", f'd="{nut}"', "nut", sw=sw, off=(2.5 * s, 3 * s),
              hi=f'<ellipse cx="{f(cx - nrx * 0.45)}" cy="{f(ny + 3 * s)}" rx="{f(2.4 * s)}" ry="{f(5 * s)}" fill="{P["nut_hi"]}" transform="rotate(14 {f(cx - nrx * 0.45)} {f(ny + 3 * s)})"/>')]
    # cap: a dome slightly wider than the nut
    crx = nrx + 3 * s
    ctop = cy - (14 if slim else 13) * s
    cbot = ny + (1 if slim else 0.5) * s
    cap = (f"M{f(cx - crx)},{f(cbot - 2 * s)} C{f(cx - crx)},{f(ctop)} {f(cx + crx)},{f(ctop)} {f(cx + crx)},{f(cbot - 2 * s)} "
           f"Q{f(cx)},{f(cbot + 4 * s)} {f(cx - crx)},{f(cbot - 2 * s)} Z")
    stem = f"M{f(cx)},{f(ctop + 6 * s)} Q{f(cx + 1 * s)},{f(ctop + 1 * s)} {f(cx + 4.5 * s)},{f(ctop - 1.5 * s)}"
    g.append(line(stem, P["cap_ln"], 7 * s))
    g.append(line(stem, P["cap"], 3 * s))
    g.append(blob("path", f'd="{cap}"', "cap", sw=sw, off=(2 * s, 2.5 * s),
                  inner=cap_texture(cx, (ctop + cbot) / 2 + 1 * s, crx, (cbot - ctop) / 2, 5 * s)))
    return "\n".join(g)


def acorn_round():
    return svg(64, 64, halo("hr") + "\n" + acorn_shape(32, 27, 1.28))


def acorn_long():
    return svg(64, 64, halo("hl") + "\n" + acorn_shape(32, 27, 1.15, slim=True))


def acorn_twin():
    g = [halo("ht")]
    # twig
    g.append(line("M9,15 Q30,6 55,12", P["cap_ln"], 8))
    g.append(line("M9,15 Q30,6 55,12", P["cap"], 3.6))
    # leaf (oak-ish, rounded lobes) on the twig
    leaf = "M30,13 C34,4 44,2 52,4 C50,8 54,10 50,14 C48,16 44,16 40,15 C36,14 32,15 30,13 Z"
    g.append(blob("path", f'd="{leaf}"', "leaf", sw=3.5, off=(1, 2)))
    g.append(line("M32,13 C38,10 44,8 50,6", P["leaf_ln"], 1.6))
    # little stems down from the twig
    g.append(line("M20,22 L19,11", P["cap_ln"], 3.5))
    g.append(line("M44,26 L44,11", P["cap_ln"], 3.5))
    g.append(acorn_shape(20, 31, 0.82, sw=5))
    g.append(acorn_shape(44, 35, 0.82, sw=5))
    return svg(64, 64, "\n".join(g))


# ================================================================ hangers
# viewBox 120x200. Hook (60,6), arm (60,6)->(60,150) r 8, head centre (60,150) r 42.

def hook_and_rod(rod_to, fam="steel"):
    g = [f'<circle cx="60" cy="13" r="7" fill="none" stroke="{P["dark_ln"]}" stroke-width="7"/>',
         f'<circle cx="60" cy="13" r="7" fill="none" stroke="{P["steel"]}" stroke-width="3"/>',
         blob("rect", f'x="54" y="19" width="12" height="{rod_to - 19}" rx="5"', fam, sw=4, off=(2, 0),
              hi=f'<rect x="56.5" y="22" width="2.5" height="{rod_to - 26}" rx="1.2" fill="{P[fam + "_hi"]}"/>')]
    return "\n".join(g)


def hang_claw():
    g = [hook_and_rod(112)]
    # fingers (behind the housing), curling inward
    for sgn in (-1, 1):
        x0 = 60 + sgn * 18
        d = (f"M{x0},140 C{60 + sgn * 40},150 {60 + sgn * 40},176 {60 + sgn * 16},190 "
             f"C{60 + sgn * 12},192 {60 + sgn * 10},188 {60 + sgn * 13},184 "
             f"C{60 + sgn * 26},174 {60 + sgn * 26},158 {60 + sgn * 8},150 Z")
        g.append(blob("path", f'd="{d}"', "steel", off=(sgn * 2, 3)))
        g.append(flat("circle", f'cx="{60 + sgn * 26}" cy="150" r="4"', P["yel"], P["yel_ln"], 2.5))
    # housing: friendly round dome with eyes
    stripes = "".join(f'<path d="M{x},138 l8,-8 l6,0 l-8,8 Z" fill="{P["dark"]}"/>' for x in range(20, 100, 12))
    g.append(blob("path", 'd="M24,138 C24,112 96,112 96,138 L96,142 C96,148 24,148 24,142 Z"', "mint", off=(3, 4),
                  inner=f'<rect x="20" y="130" width="80" height="20" fill="{P["yel"]}"/>{stripes}'
                        f'<rect x="20" y="130" width="80" height="2" fill="{P["yel_ln"]}" opacity="0.5"/>',
                  hi=f'<ellipse cx="42" cy="118" rx="8" ry="3" fill="{P["mint_hi"]}" transform="rotate(-18 42 118)"/>'))
    g.append(eye_dot(50, 123, 4, 5))
    g.append(eye_dot(70, 123, 4, 5))
    g.append(line("M55,128.5 Q60,132 65,128.5", P["face"], 2.2))
    g.append(f'<ellipse cx="42" cy="129" rx="3.5" ry="2" fill="{P["mblush"]}" opacity="0.65"/>')
    g.append(f'<ellipse cx="78" cy="129" rx="3.5" ry="2" fill="{P["mblush"]}" opacity="0.65"/>')
    # little antenna light
    g.append(flat("circle", 'cx="60" cy="110" r="4"', P["yel"], P["yel_ln"], 2.5))
    return svg(120, 200, "\n".join(g))


def hang_magnet():
    g = [hook_and_rod(112)]
    # bracket
    g.append(blob("rect", 'x="44" y="106" width="32" height="12" rx="4"', "dark", off=(2, 2)))
    # horseshoe: outer arch r 40, inner arch r 17, legs down to y 188, opening down
    d = ("M20,152 A40,40 0 0 1 100,152 L100,188 L77,188 L77,152 A17,17 0 0 0 43,152 L43,188 L20,188 Z")
    tips = (f'<rect x="14" y="170" width="34" height="24" fill="{P["steel"]}"/>'
            f'<rect x="72" y="170" width="34" height="24" fill="{P["steel"]}"/>'
            f'<rect x="14" y="184" width="34" height="8" fill="{P["steel_sh"]}"/>'
            f'<rect x="72" y="184" width="34" height="8" fill="{P["steel_sh"]}"/>'
            f'<rect x="14" y="169" width="96" height="2.5" fill="{P["red_ln"]}" opacity="0.6"/>')
    g.append(blob("path", f'd="{d}"', "red", off=(3, 4), inner=tips,
                  hi=f'<path d="M28,140 A33,33 0 0 1 50,118" fill="none" stroke="{P["red_hi"]}" stroke-width="4" {ROUND}/>'
                     f'<rect x="21" y="173" width="3" height="10" rx="1.5" fill="{P["steel_hi"]}"/>'
                     f'<rect x="79" y="173" width="3" height="10" rx="1.5" fill="{P["steel_hi"]}"/>'))
    g.append(line("M20,170 L43,170 M77,170 L100,170", P["red_ln"], 3))
    return svg(120, 200, "\n".join(g))


def hang_bucket():
    g = [hook_and_rod(100)]
    # handle arc
    g.append(line("M22,128 C22,96 98,96 98,128", P["dark_ln"], 7))
    g.append(line("M22,128 C22,96 98,96 98,128", P["steel"], 3))
    # acorns poking out of the top (drawn before the front of the bucket)
    for (x, y, s) in ((36, 118, 0.62), (84, 118, 0.62), (60, 110, 0.7), (48, 124, 0.6), (72, 124, 0.6)):
        g.append(acorn_shape(x, y, s, sw=3.2))
    # bucket body (trapezoid, round bottom corners)
    d = "M16,128 L104,128 L92,184 C91,189 88,191 84,191 L36,191 C32,191 29,189 28,184 Z"
    stripes = (f'<rect x="10" y="150" width="100" height="10" fill="{P["yel"]}"/>'
               + "".join(f'<path d="M{x},160 l8,-10 l6,0 l-8,10 Z" fill="{P["dark"]}"/>' for x in range(14, 110, 14)))
    g.append(blob("path", f'd="{d}"', "teal", off=(3, 4), inner=stripes,
                  hi=f'<path d="M26,136 L32,170" fill="none" stroke="{P["teal_hi"]}" stroke-width="4" {ROUND}/>'))
    # rim
    g.append(blob("rect", 'x="12" y="124" width="96" height="10" rx="5"', "steel", off=(0, 2)))
    for x in (22, 98):
        g.append(flat("circle", f'cx="{x}" cy="129" r="3"', P["steel_hi"], P["steel_ln"], 2))
    return svg(120, 200, "\n".join(g))


# ================================================================ stacks (bottom-centred)

def acorn_stamp(cx, cy, s=1.0, col=None):
    col = col or P["teal_sh"]
    return (f'<path d="M{f(cx - 7 * s)},{f(cy - 1 * s)} C{f(cx - 7 * s)},{f(cy + 7 * s)} {f(cx - 1 * s)},{f(cy + 9 * s)} {f(cx)},{f(cy + 10 * s)} '
            f'C{f(cx + 1 * s)},{f(cy + 9 * s)} {f(cx + 7 * s)},{f(cy + 7 * s)} {f(cx + 7 * s)},{f(cy - 1 * s)} Z" fill="{col}"/>'
            f'<path d="M{f(cx - 9 * s)},{f(cy - 1 * s)} C{f(cx - 9 * s)},{f(cy - 9 * s)} {f(cx + 9 * s)},{f(cy - 9 * s)} {f(cx + 9 * s)},{f(cy - 1 * s)} Z" fill="{col}"/>'
            f'<path d="M{f(cx)},{f(cy - 6.5 * s)} l{f(2 * s)},{f(-4 * s)}" stroke="{col}" stroke-width="{f(2.4 * s)}" stroke-linecap="round"/>')


def stack_crate():
    g = []
    planks = "".join(f'<path d="M10,{y} L140,{y}" stroke="{P["wood_sh"]}" stroke-width="2.5"/>' for y in (30, 50, 70))
    grain = "".join(line(d, P["wood_sh"], 1.5, 'opacity="0.6"') for d in
                    ("M40,22 q8,-2 16,0", "M96,42 q8,-2 16,0", "M30,62 q8,-2 16,0", "M100,80 q6,-2 12,0"))
    g.append(blob("rect", 'x="10" y="10" width="130" height="78" rx="6"', "wood", off=(3, 4), inner=planks + grain))
    # frame boards
    for x in (10, 120):
        g.append(blob("rect", f'x="{x}" y="10" width="20" height="78" rx="5"', "wood", off=(2, 3),
                      hi=f'<rect x="{x + 4}" y="14" width="3" height="20" rx="1.5" fill="{P["wood_hi"]}"/>'))
    g.append(blob("rect", 'x="10" y="10" width="130" height="14" rx="5"', "wood", off=(2, 3),
                  hi=f'<rect x="34" y="13" width="40" height="3" rx="1.5" fill="{P["wood_hi"]}"/>'))
    g.append(blob("rect", 'x="10" y="74" width="130" height="14" rx="5"', "wood", off=(2, 3)))
    # stencilled acorn (teal paint) in the centre panel
    g.append(f'<circle cx="75" cy="49" r="17" fill="{P["mint"]}" opacity="0.55"/>')
    g.append(acorn_stamp(75, 49, 1.15))
    for x, y in ((20, 17), (130, 17), (20, 81), (130, 81)):
        g.append(flat("circle", f'cx="{x}" cy="{y}" r="2.4"', P["wood_ln"]))
    return svg(150, 90, "\n".join(g))


def stack_gear():
    g = []
    g.append(blob("rect", 'x="10" y="10" width="90" height="78" rx="10"', "steel", off=(3, 4),
                  hi=f'<rect x="16" y="14" width="26" height="4" rx="2" fill="{P["steel_hi"]}"/>'))
    # recessed window
    g.append(flat("circle", 'cx="55" cy="50" r="33"', P["dark"], P["dark_ln"], 3))
    # gear
    pts = gear_pts(55, 50, 30, 24, 10, rot=0.15)
    g.append(blob("polygon", f'points="{poly(pts)}"', "yel", off=(2, 3)))
    g.append(flat("circle", 'cx="55" cy="50" r="12"', P["yel_sh"], P["yel_ln"], 3))
    for i in range(5):
        a = 2 * math.pi * i / 5 - 0.3
        g.append(flat("circle", f'cx="{f(55 + 18 * math.cos(a))}" cy="{f(50 + 18 * math.sin(a))}" r="3.2"', P["yel_sh"], P["yel_ln"], 2))
    g.append(flat("circle", 'cx="55" cy="50" r="5"', P["teal"], P["teal_ln"], 2.5))
    g.append('<ellipse cx="46" cy="36" rx="5" ry="2" fill="#fff8d0" transform="rotate(-30 46 36)"/>')
    for x, y in ((17, 17), (93, 17), (17, 81), (93, 81)):
        g.append(flat("circle", f'cx="{x}" cy="{y}" r="3"', P["steel_hi"], P["steel_ln"], 2))
    return svg(110, 90, "\n".join(g))


def stack_can():
    g = []
    label = (f'<rect x="6" y="52" width="88" height="30" fill="{P["yel"]}"/>'
             f'<rect x="6" y="78" width="88" height="4" fill="{P["yel_sh"]}"/>'
             + acorn_stamp(50, 66, 0.9, P["yel_ln"]))
    body = "M12,22 L88,22 L88,110 C88,116 82,118 76,118 L24,118 C18,118 12,116 12,110 Z"
    g.append(blob("path", f'd="{body}"', "mint", off=(4, 3), inner=label,
                  hi=f'<rect x="19" y="30" width="5" height="18" rx="2.5" fill="{P["mint_hi"]}"/>'
                     f'<rect x="19" y="88" width="5" height="18" rx="2.5" fill="{P["mint_hi"]}"/>'))
    g.append(line("M12,52 L88,52 M12,82 L88,82", P["mint_ln"], 2.5))
    # lid
    g.append(blob("ellipse", 'cx="50" cy="20" rx="40" ry="10"', "steel", off=(0, 2)))
    g.append(f'<ellipse cx="50" cy="18" rx="30" ry="5.5" fill="{P["steel_sh"]}"/>')
    # sky-blue paint drip from the lid
    g.append(flat("path", 'd="M24,27 L48,28 C48,32 46,33 45,36 C44,40 40,40 40,36 C40,33 38,32 36,32 C34,32 34,34 34,40 '
                  'C34,46 28,46 28,40 C28,34 24,32 24,27 Z"', P["sky"], P["sky_ln"], 2.5))
    g.append('<ellipse cx="30" cy="40" rx="1.2" ry="2.4" fill="#e3f4fd"/>')
    # handle
    g.append(line("M18,16 C22,2 78,2 82,16", P["steel_ln"], 6))
    g.append(line("M18,16 C22,2 78,2 82,16", P["steel"], 2.5))
    return svg(100, 120, "\n".join(g))


def stack_box():
    g = []
    g.append(blob("rect", 'x="10" y="10" width="130" height="58" rx="5"', "kraft", off=(3, 4),
                  inner=f'<path d="M10,26 L140,26" stroke="{P["kraft_sh"]}" stroke-width="2.5"/>',
                  hi=f'<rect x="16" y="14" width="30" height="3" rx="1.5" fill="#fff3d8"/>'))
    # tape across the top and down the middle
    g.append(flat("rect", 'x="62" y="10" width="26" height="58"', P["tape"], P["tape_ln"], 2.5, 'opacity="0.95"'))
    g.append(f'<rect x="66" y="14" width="3" height="50" fill="#e9fbf6" opacity="0.8"/>')
    # "this way up" arrows (pictograms, no text)
    for x in (30, 112):
        g.append(flat("path", f'd="M{x},52 L{x},38 M{x - 6},44 L{x},36 L{x + 6},44"', "none", P["kraft_ln"], 3.5))
    return svg(150, 70, "\n".join(g))


# ================================================================ vent
# viewBox 140x120, bottom-centre (70,120), hit inset 12.

def vent():
    g = []
    # feet
    for x in (30, 110):
        g.append(blob("rect", f'x="{x - 12}" y="104" width="24" height="14" rx="6"', "dark", off=(2, 2)))
    body = "M16,40 C16,30 22,26 32,26 L108,26 C118,26 124,30 124,40 L124,100 C124,108 118,110 110,110 L30,110 C22,110 16,108 16,100 Z"
    g.append(blob("path", f'd="{body}"', "mint", off=(4, 4),
                  inner=f'<rect x="10" y="92" width="120" height="20" fill="{P["yel"]}"/>'
                        + "".join(f'<path d="M{x},112 l10,-20 l7,0 l-10,20 Z" fill="{P["dark"]}"/>' for x in range(8, 132, 16)),
                  hi=f'<rect x="24" y="34" width="22" height="4" rx="2" fill="{P["mint_hi"]}"/>'))
    g.append(line("M16,92 L124,92", P["mint_ln"], 2.5))
    # grille on top
    g.append(blob("rect", 'x="12" y="12" width="116" height="20" rx="8"', "steel", off=(0, 3)))
    for x in range(26, 120, 12):
        g.append(line(f"M{x},18 L{x},26", P["steel_ln"], 3.5))
    # friendly face
    g.append(eye_dot(54, 58, 6.5, 8))
    g.append(eye_dot(86, 58, 6.5, 8))
    g.append(line("M62,74 Q70,82 78,74", P["face"], 3))
    g.append(f'<ellipse cx="40" cy="72" rx="6" ry="3.5" fill="{P["mblush"]}" opacity="0.65"/>')
    g.append(f'<ellipse cx="100" cy="72" rx="6" ry="3.5" fill="{P["mblush"]}" opacity="0.65"/>')
    return svg(140, 120, "\n".join(g))


# ================================================================ batteries
# viewBox 64x40, drawn 48x30 -> 4 px outline = 5.33 units.
BS = 4 * 64 / 48


def battery(full):
    g = []
    if full:
        g.append(flat("rect", 'x="52" y="13" width="9" height="14" rx="3"', P["steel"], P["steel_ln"], BS))
        g.append(flat("rect", 'x="4" y="5" width="50" height="30" rx="7"', P["case"], P["case_ln"], BS))
        g.append(blob("rect", 'x="9.5" y="10.5" width="39" height="19" rx="3"', "bat", sw=0.01, off=(0, 3),
                      hi=f'<rect x="12" y="12.5" width="14" height="3" rx="1.5" fill="{P["bat_hi"]}"/>'))
        g.append(flat("path", 'd="M32,11 L23,21.5 L29,21.5 L26,29 L35,18.5 L29,18.5 Z"', P["yel"], P["yel_ln"], 1.8))
    else:
        g.append(flat("rect", 'x="52" y="13" width="9" height="14" rx="3"', P["case_e"], P["case_e_ln"], BS))
        g.append(flat("rect", 'x="4" y="5" width="50" height="30" rx="7"', P["case_e"], P["case_e_ln"], BS))
        g.append(f'<rect x="9.5" y="10.5" width="39" height="19" rx="3" fill="none" stroke="{P["case_e_ln"]}" '
                 f'stroke-width="1.6" stroke-dasharray="3 3" opacity="0.7"/>')
    return svg(64, 40, "\n".join(g))


# ================================================================ robots (decorative)
# viewBox 90x110, bottom-centre (45,110). Frame 0: arm down, frame 1: arm up waving.

def robot(frame):
    g = []
    # antenna
    g.append(line("M45,22 L45,10", P["steel_ln"], 6))
    g.append(line("M45,22 L45,10", P["steel"], 2.4))
    g.append(blob("circle", 'cx="45" cy="9" r="5"', "yel", sw=3, off=(1, 1.5)))
    # left arm (always down, behind body)
    g.append(line("M24,62 C14,68 12,78 15,86", P["steel_ln"], 9))
    g.append(line("M24,62 C14,68 12,78 15,86", P["steel"], 4.5))
    g.append(blob("circle", 'cx="15" cy="88" r="5.5"', "yel", sw=3, off=(1, 1.5)))
    # right arm
    if frame == 0:
        arm = "M66,62 C76,68 78,78 75,86"
        hand = (75, 88)
    else:
        arm = "M66,60 C76,54 80,42 78,30"
        hand = (78, 26)
    g.append(line(arm, P["steel_ln"], 9))
    g.append(line(arm, P["steel"], 4.5))
    if frame == 0:
        g.append(blob("circle", f'cx="{hand[0]}" cy="{hand[1]}" r="5.5"', "yel", sw=3, off=(1, 1.5)))
    else:
        # open waving hand: palm + three little fingers
        for dx, dy in ((-5, -6), (0, -8), (5, -6)):
            g.append(line(f"M{hand[0]},{hand[1]} l{dx},{dy}", P["yel_ln"], 5.5))
            g.append(line(f"M{hand[0]},{hand[1]} l{dx},{dy}", P["yel"], 2.4))
        g.append(blob("circle", f'cx="{hand[0]}" cy="{hand[1]}" r="5.5"', "yel", sw=3, off=(1, 1.5)))
        g.append(line("M86,20 Q89,26 86,32", P["sky_ln"], 2, 'opacity="0.7"'))
        g.append(line("M70,18 Q67,24 70,30", P["sky_ln"], 2, 'opacity="0.7"'))
    # wheels
    for x in (28, 62):
        g.append(blob("circle", f'cx="{x}" cy="100" r="9"', "dark", off=(1.5, 2)))
        g.append(flat("circle", f'cx="{x}" cy="100" r="3"', P["steel"], P["steel_ln"], 2))
    # body
    g.append(blob("rect", 'x="22" y="52" width="46" height="44" rx="12"', "mint", off=(3, 4),
                  hi=f'<rect x="27" y="56" width="12" height="3.5" rx="1.75" fill="{P["mint_hi"]}"/>'))
    # chest panel with an acorn sorting light
    g.append(flat("rect", 'x="32" y="66" width="26" height="18" rx="5"', P["steel"], P["steel_ln"], 2.5))
    g.append(flat("circle", 'cx="39" cy="75" r="3.6"', P["yel"], P["yel_ln"], 1.8))
    g.append(flat("circle", 'cx="51" cy="75" r="3.6"', P["sky"], P["sky_ln"], 1.8))
    # head
    g.append(blob("rect", 'x="18" y="20" width="54" height="36" rx="16"', "steel", off=(3, 4),
                  hi=f'<ellipse cx="30" cy="25.5" rx="6" ry="2.4" fill="{P["steel_hi"]}" transform="rotate(-12 30 25.5)"/>'))
    g.append(flat("rect", 'x="25" y="28" width="40" height="22" rx="10"', P["teal_sh"], P["teal_ln"], 2.5))
    g.append(eye_dot(37, 38, 4.5, 5.5).replace(P["face"], "#e9fffb").replace('fill="#fff"', f'fill="{P["teal_sh"]}"', 1))
    g.append(eye_dot(53, 38, 4.5, 5.5).replace(P["face"], "#e9fffb").replace('fill="#fff"', f'fill="{P["teal_sh"]}"', 1))
    g.append(line("M41,45 Q45,48 49,45", "#e9fffb", 2))
    # ear bolts
    for x in (16, 74):
        g.append(flat("rect", f'x="{x - 3}" y="32" width="6" height="12" rx="3"', P["yel"], P["yel_ln"], 2.5))
    return svg(90, 110, "\n".join(g))


# ================================================================ icon

def icon():
    g = []
    # gear rim
    pts = gear_pts(128, 128, 124, 110, 14, rot=0.1)
    g.append(blob("polygon", f'points="{poly(pts)}"', "rim", sw=6, off=(4, 6), P_={
        "rim": P["rim"], "rim_sh": P["rim_sh"], "rim_ln": P["rim_ln"]}))
    g.append(flat("circle", 'cx="128" cy="128" r="98"', P["badge"], P["rim_ln"], 5))
    g.append(f'<path d="M48,170 A92,92 0 0 0 208,170 A98,98 0 0 1 48,170 Z" fill="{P["badge_sh"]}"/>')
    g.append(f'<path d="M60,90 A80,80 0 0 1 110,44" fill="none" stroke="#dbf6ee" stroke-width="7" {ROUND}/>')
    # Rusty's head: reuse the fox head (ears, head, snout, eyes) scaled up,
    # with the propeller on a short mast between the ears.
    s = 3.0
    hx, hy = 84, 56            # head centre in fox units
    tx, ty = 116 - hx * s, 150 - hy * s
    ps = 2.2                   # propeller scale, hub at (124, 44)
    prop = (f'<g transform="translate({f(124 - 60 * ps)} {f(44 - 14 * ps)}) scale({ps})">'
            f'<rect x="56.5" y="14" width="7" height="40" rx="3.5" fill="{P["brass"]}" stroke="{P["brass_ln"]}" stroke-width="3"/>'
            + propeller(0) + "</g>")
    g.append(prop)
    g.append(f'<g transform="translate({f(tx)} {f(ty)}) scale({s})">' + fox_head("open", "perky") + "</g>")
    return svg(256, 256, "\n".join(g))


# ================================================================ main
FILES = {
    "fox_0.svg": lambda: fox(0),
    "fox_1.svg": lambda: fox(1),
    "fox_2.svg": lambda: fox(2),
    "fox_hurt.svg": lambda: fox(1, eyes="dizzy", mouth="o"),
    "fox_sleep.svg": fox_sleep,
    "acorn_round.svg": acorn_round,
    "acorn_long.svg": acorn_long,
    "acorn_twin.svg": acorn_twin,
    "hang_claw.svg": hang_claw,
    "hang_magnet.svg": hang_magnet,
    "hang_bucket.svg": hang_bucket,
    "stack_crate.svg": stack_crate,
    "stack_gear.svg": stack_gear,
    "stack_can.svg": stack_can,
    "stack_box.svg": stack_box,
    "vent.svg": vent,
    "battery_full.svg": lambda: battery(True),
    "battery_empty.svg": lambda: battery(False),
    "robot_0.svg": lambda: robot(0),
    "robot_1.svg": lambda: robot(1),
    "icon.svg": icon,
}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for name, fn in FILES.items():
        _uid[0] = 0  # identical ids per file keeps fox frames byte-comparable
        with open(os.path.join(OUT, name), "w", encoding="utf-8") as fh:
            fh.write(fn())
    print(f"wrote {len(FILES)} files to {OUT}")
