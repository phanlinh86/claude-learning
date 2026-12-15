#!/usr/bin/env python3
"""Character art generator for Ziggy's Windy Wood (fairy-forest edition).

Writes every character / obstacle / HUD SVG listed in docs/DESIGN.md section 4
("Characters") into game/assets/default/. 100 % hand-written vector shapes:
no text, fonts, images, scripts, blur filters or external references.

Style (DESIGN.md section 3): 4 px outlines at drawn size in a darker shade of
the fill (never black), round joins, one-step shading (flat base + one darker
shadow shape + one small highlight), light from the top-left.

Ziggy is the only coral thing in the game; the forest obstacles use moss
greens, bark browns, plum, periwinkle and lilac.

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
    # Ziggy: rose-copper / coral robot pup (the only coral thing in the game)
    "pup": "#e8775a", "pup_sh": "#c85a42", "pup_ln": "#8a3428", "pup_hi": "#ffb69c",
    "ear": "#c95b4f", "ear_sh": "#a9463d", "ear_ln": "#76291f", "ear_hi": "#ec8c7c",
    "cream": "#fff1de", "cream_sh": "#f0d3b6", "cream_ln": "#b4785c",
    "visor": "#27455a", "visor_ln": "#152a3a",
    "led": "#5ff2df", "led_sh": "#22b9ad", "led_dim": "#5f9c9e", "led_hi": "#ffffff",
    "nose": "#5c2f35", "blush": "#ff9aa6",
    # maple-seed propeller + mast (golden samara)
    "gold": "#f4c650", "gold_sh": "#d9a232", "gold_ln": "#8f6417", "gold_hi": "#fff1b0",
    "seed": "#b98a3a", "seed_sh": "#93682a", "seed_ln": "#6a4614",
    # backpack: teal, echoing the LED eyes
    "pack": "#3fa9a0", "pack_sh": "#2b8880", "pack_ln": "#1b5c57", "pack_hi": "#a6e7df",
    # gems
    "pink": "#f565b4", "pink_sh": "#cf3f93", "pink_ln": "#8b1f60", "pink_hi": "#ffd4ec",
    "blue": "#48aef5", "blue_sh": "#2c80d2", "blue_ln": "#1a4c8c", "blue_hi": "#d3f0ff",
    "emer": "#3fdc85", "emer_sh": "#21b064", "emer_ln": "#11683a", "emer_hi": "#d4ffe4",
    "halo": "#fff8d6",
    # forest
    "vine": "#62b05a", "vine_sh": "#478f45", "vine_ln": "#2d6231", "vine_hi": "#b0e195",
    "moss": "#74c065", "moss_sh": "#55a04f", "moss_ln": "#346b36", "moss_hi": "#c3eba0",
    "bell": "#8a98f2", "bell_sh": "#6a74d6", "bell_ln": "#3d4399", "bell_hi": "#d7dcff",
    "twig": "#a7825e", "twig_sh": "#85623f", "twig_ln": "#583c22", "twig_hi": "#d6b58e",
    "chick": "#ffe17a", "chick_sh": "#f0c24a", "chick_ln": "#a07a1a",
    "beak": "#f2b846",
    "glass": "#e4f5f1", "glass_sh": "#c3e2df", "glass_ln": "#5f9a9c", "glass_hi": "#ffffff",
    "glow": "#fff3a0", "fly": "#ffe45c", "fly_ln": "#b08a10",
    "bark": "#9a7a62", "bark_sh": "#7c5e48", "bark_ln": "#4f3828", "bark_hi": "#c4a68a",
    "wood": "#ecd3a6", "wood_sh": "#d8b884", "wood_ln": "#8a6a44", "ring": "#c9a272",
    "plum": "#9c5bab", "plum_sh": "#7d418d", "plum_ln": "#4f2660", "plum_hi": "#dcaae4",
    "stem": "#fbefdc", "stem_sh": "#e7d1b8", "stem_ln": "#9c8064",
    "stone": "#aba9c6", "stone_sh": "#8b89ab", "stone_ln": "#58567a", "stone_hi": "#e0e0f2",
    "puff": "#f1e7f6", "puff_sh": "#d3c3e3", "puff_ln": "#8b77a8", "puff_hi": "#ffffff",
    "face": "#4a3550", "fblush": "#f7a1bf",
    # HUD battery
    "bat": "#6ee06a", "bat_sh": "#44b84a", "bat_ln": "#25702e", "bat_hi": "#dcffcf",
    "case": "#eef5f2", "case_ln": "#5c7d78", "case_e": "#d6e4e2",
    # fairy
    "skin": "#f7dcc8", "skin_sh": "#e6bfa6", "skin_ln": "#a5765c",
    "petal": "#f59ccc", "petal_sh": "#d977ad", "petal_ln": "#93406f", "petal_hi": "#ffd8ec",
    "dress": "#b9a3ee", "dress_sh": "#9a83d6", "dress_ln": "#5d4a99", "dress_hi": "#e5dbff",
    "wing": "#d9f0ff", "wing_ln": "#7ea6d4",
    "hair": "#7a5543",
    # icon badge
    "badge": "#93d28a", "badge_sh": "#73b56d", "rim": "#4f9f4c", "rim_sh": "#3c8239", "rim_ln": "#245626",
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


def spiral(cx, cy, r, turns=2.2, a0=0.0, n=60):
    pts = []
    for i in range(n + 1):
        t = i / n
        a = a0 + t * turns * 2 * math.pi
        rr = r * (0.08 + 0.92 * t)
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    return "M" + " L".join(f"{f(x)},{f(y)}" for x, y in pts)


def leaf_path(x0, y0, x1, y1, w):
    """Pointed leaf from (x0,y0) (stalk end) to (x1,y1) (tip), half-width w."""
    dx, dy = x1 - x0, y1 - y0
    L = math.hypot(dx, dy) or 1
    nx, ny = -dy / L * w, dx / L * w
    mx, my = x0 + dx * 0.45, y0 + dy * 0.45
    return (f"M{f(x0)},{f(y0)} Q{f(mx + nx * 1.6)},{f(my + ny * 1.6)} {f(x1)},{f(y1)} "
            f"Q{f(mx - nx * 1.6)},{f(my - ny * 1.6)} {f(x0)},{f(y0)} Z")


def leaf(x0, y0, x1, y1, w, fam="vine", sw=3, rib=True):
    d = leaf_path(x0, y0, x1, y1, w)
    g = [blob("path", f'd="{d}"', fam, sw=sw, off=(1, 1.5))]
    if rib:
        g.append(line(f"M{f(x0)},{f(y0)} L{f(x0 + (x1 - x0) * 0.8)},{f(y0 + (y1 - y0) * 0.8)}", P[fam + "_ln"], 1.4, 'opacity="0.6"'))
    return "\n".join(g)


def vine_stroke(d, w=7, fam="vine"):
    """A vine/stem: dark outline stroke, base stroke, thin highlight."""
    return "\n".join([line(d, P[fam + "_ln"], w + 4), line(d, P[fam], w),
                      line(d, P[fam + "_hi"], 1.6, 'opacity="0.7" transform="translate(-1.4 0)"')])


def sleepy_face(cx, cy, s=1.0, col=None, blush=True):
    col = col or P["face"]
    ex = 11 * s
    g = [line(f"M{f(cx - ex - 4 * s)},{f(cy)} Q{f(cx - ex)},{f(cy + 4 * s)} {f(cx - ex + 4 * s)},{f(cy)}", col, 2.6 * s),
         line(f"M{f(cx + ex - 4 * s)},{f(cy)} Q{f(cx + ex)},{f(cy + 4 * s)} {f(cx + ex + 4 * s)},{f(cy)}", col, 2.6 * s),
         line(f"M{f(cx - 4 * s)},{f(cy + 7 * s)} Q{f(cx)},{f(cy + 11 * s)} {f(cx + 4 * s)},{f(cy + 7 * s)}", col, 2.4 * s)]
    if blush:
        g.append(f'<ellipse cx="{f(cx - ex - 3 * s)}" cy="{f(cy + 7 * s)}" rx="{f(4 * s)}" ry="{f(2.4 * s)}" fill="{P["fblush"]}" opacity="0.8"/>')
        g.append(f'<ellipse cx="{f(cx + ex + 3 * s)}" cy="{f(cy + 7 * s)}" rx="{f(4 * s)}" ry="{f(2.4 * s)}" fill="{P["fblush"]}" opacity="0.8"/>')
    return "\n".join(g)


# ================================================================ Ziggy
# Body centre (60,64), hit r 28. Everything at y >= 26 is the body and is
# identical across pup_0/1/2; the propeller (blades + hub) lives in y < 26.

EAR_NEAR = "M64,34 C70,31 75,34 74.5,41 C74,50 72,57 67,61 C61,64 56,59 56.5,51 C57,43 59,36 64,34 Z"
EAR_FAR = "M75,35 C74,28 82,25.5 86,29 C88.5,31.5 85.5,35 80,35.5 Z"


def pup_ear_near(droop=False):
    g = blob("path", f'd="{EAR_NEAR}"', "ear", off=(1.5, 2.5),
             hi=f'<path d="M62,40 C60,45 60,50 60.5,55" fill="none" stroke="{P["ear_hi"]}" stroke-width="2.6" {ROUND}/>')
    g += "\n" + flat("circle", 'cx="67" cy="38" r="2.3"', P["gold"], P["gold_ln"], 1.6)
    if droop:
        g = f'<g transform="rotate(26 66 37)">{g}</g>'
    return g


def pup_eyes(kind):
    g = [blob("rect", 'x="73" y="39.5" width="24" height="13" rx="6.5"', "visor", sw=3, off=(0, 0),
              P_={"visor": P["visor"], "visor_sh": P["visor"], "visor_ln": P["visor_ln"]}),
         f'<path d="M76,42 L86,42" stroke="#4d6e86" stroke-width="1.6" {ROUND} opacity="0.8"/>']
    if kind == "open":
        for cx, cy, rx, ry in ((80, 46.3, 3.4, 4.2), (90.5, 46, 3.8, 4.6)):
            g.append(f'<ellipse cx="{f(cx)}" cy="{f(cy)}" rx="{f(rx + 1.3)}" ry="{f(ry + 1.3)}" fill="{P["led"]}" opacity="0.35"/>')
            g.append(f'<ellipse cx="{f(cx)}" cy="{f(cy)}" rx="{f(rx)}" ry="{f(ry)}" fill="{P["led"]}"/>')
            g.append(f'<ellipse cx="{f(cx + 0.6)}" cy="{f(cy + 1.4)}" rx="{f(rx * 0.7)}" ry="{f(ry * 0.45)}" fill="{P["led_sh"]}"/>')
            g.append(f'<circle cx="{f(cx - rx * 0.35)}" cy="{f(cy - ry * 0.4)}" r="{f(rx * 0.42)}" fill="{P["led_hi"]}"/>')
    elif kind == "closed":
        g.append(line("M77,46 Q80,49 83,46", P["led_dim"], 2.2))
        g.append(line("M87.5,45.6 Q90.5,48.8 93.5,45.6", P["led_dim"], 2.2))
    elif kind == "dizzy":
        g.append(line(spiral(80, 46.2, 4.2, 2.0, 0.0, 40), P["led"], 1.5))
        g.append(line(spiral(90.5, 46, 4.6, 2.0, 1.5, 40), P["led"], 1.5))
    else:
        raise ValueError(kind)
    return "\n".join(g)


def pup_head(eyes="open", ears="up", mouth="smile"):
    g = [blob("path", f'd="{EAR_FAR}"', "ear", off=(0, 0), P_={"ear": P["ear_sh"], "ear_sh": P["ear_sh"], "ear_ln": P["ear_ln"]})]
    # head: rounded robot block
    cheek = (f'<path d="M62,58 C72,66 86,68 100,62 L100,72 L62,72 Z" fill="{P["cream"]}"/>'
             f'<path d="M66,64 C76,69 88,69 98,65" fill="none" stroke="{P["cream_sh"]}" stroke-width="2.4"/>')
    g.append(blob("rect", 'x="61" y="33" width="37" height="34" rx="14"', "pup", off=(2.5, 3.5), inner=cheek,
                  hi=f'<path d="M68,37.5 C72,36 78,35.5 82,36" fill="none" stroke="{P["pup_hi"]}" stroke-width="3" {ROUND}/>'))
    # seam line on the forehead (robot panel)
    g.append(line("M84,34 L84,38", P["pup_ln"], 1.6, 'opacity="0.55"'))
    # muzzle
    g.append(blob("ellipse", 'cx="98" cy="58.5" rx="10.5" ry="8"', "cream", sw=3.4, off=(1, 1.6),
                  P_={"cream": P["cream"], "cream_sh": P["cream_sh"], "cream_ln": P["cream_ln"]}))
    g.append(f'<ellipse cx="106.2" cy="54.6" rx="3.9" ry="3.1" fill="{P["nose"]}"/>')
    g.append('<ellipse cx="105.2" cy="53.6" rx="1.4" ry="0.9" fill="#ffffff" opacity="0.85"/>')
    if mouth == "smile":
        g.append(line("M104.5,61 Q101,64.5 96.5,62", P["pup_ln"], 2.2))
    elif mouth == "o":
        g.append(f'<ellipse cx="100.5" cy="62.6" rx="2.4" ry="2.1" fill="{P["pup_ln"]}"/>')
    else:
        g.append(line("M103.5,62 Q101,63 98.5,62", P["pup_ln"], 2))
    g.append(f'<ellipse cx="85" cy="60" rx="3.6" ry="2.2" fill="{P["blush"]}" opacity="0.85"/>')
    g.append(pup_eyes(eyes))
    g.append(pup_ear_near(droop=(ears == "droop")))
    return "\n".join(g)


def pup_leg(x, y, rot, far=False):
    col = P["pup_sh"] if far else P["pup"]
    paw = P["cream_sh"] if far else P["cream"]
    return (f'<g transform="rotate({f(rot)} {f(x)} {f(y)})">'
            f'<rect x="{f(x - 4.5)}" y="{f(y - 3)}" width="9" height="13" rx="4.5" fill="{col}" stroke="{P["pup_ln"]}" stroke-width="3.4" {ROUND}/>'
            f'<ellipse cx="{f(x)}" cy="{f(y + 10)}" rx="5.6" ry="4" fill="{paw}" stroke="{P["cream_ln"]}" stroke-width="3" {ROUND}/>'
            f'</g>')


def pup_tail():
    d = "M29,68 C25,64 23,59 23.5,55 C24,51 28.5,51 30,54 C31.5,57 34,60 38,62 Z"
    g = blob("path", f'd="{d}"', "pup", off=(1, 2))
    g += "\n" + flat("circle", 'cx="25.6" cy="53" r="3.4"', P["led"], P["pack_ln"], 2.4)
    return g


def pup_body(eyes="open", ears="up", mouth="smile"):
    g = []
    # mast (gold stalk) from the backpack up to the hub at (60,14)
    g.append(blob("rect", 'x="57.5" y="15" width="5" height="30" rx="2.5"', "gold", sw=3, off=(1, 0)))
    # backpack
    band = (f'<rect x="40" y="47" width="32" height="5" fill="{P["gold"]}"/>'
            f'<rect x="40" y="51" width="32" height="1.4" fill="{P["gold_sh"]}"/>')
    g.append(blob("rect", 'x="44" y="38" width="24" height="21" rx="7"', "pack", off=(2, 3), inner=band,
                  hi=f'<rect x="47.5" y="41" width="8" height="3" rx="1.5" fill="{P["pack_hi"]}"/>'))
    g.append(pup_tail())
    # far legs
    g.append(pup_leg(37, 83, 50, far=True))
    g.append(pup_leg(68, 84, -35, far=True))
    # body
    belly = (f'<ellipse cx="55" cy="83" rx="19" ry="8" fill="{P["cream"]}"/>'
             f'<path d="M40,80 C48,84 62,85 72,81" fill="none" stroke="{P["cream_sh"]}" stroke-width="2"/>')
    g.append(blob("ellipse", 'cx="52" cy="70" rx="25" ry="17"', "pup", off=(2, 4), inner=belly,
                  hi=f'<path d="M34,62 C38,57 43,55 48,55" fill="none" stroke="{P["pup_hi"]}" stroke-width="3" {ROUND}/>'))
    # strap + rivets
    g.append(line("M64,58 C69,66 70,75 67,82", P["pack_ln"], 6.5))
    g.append(line("M64,58 C69,66 70,75 67,82", P["pack"], 3))
    g.append(flat("circle", 'cx="36" cy="72" r="1.6"', P["pup_ln"], extra='opacity="0.6"'))
    # near legs
    g.append(pup_leg(45, 85, 40))
    g.append(pup_leg(76, 84, -38))
    g.append(pup_head(eyes, ears, mouth))
    return "\n".join(g)


def samara(d, L, w, rot=0.0):
    """One golden maple-seed blade from the hub (60,14) to the side d (+1 right,
    -1 left): seed bulb near the hub, a veined wing that widens outwards."""
    X = lambda u: f(60 + d * u)
    path = (f"M{X(9)},11.5 C{X(18)},{f(14 - w)} {X(L - 9)},{f(14 - w - 1.5)} {X(L - 2)},{f(14 - w * 0.7)} "
            f"C{X(L + 2)},{f(14 - w * 0.2)} {X(L + 1)},{f(14 + w * 0.7)} {X(L - 6)},{f(14 + w * 0.8)} "
            f"C{X(L - 16)},{f(14 + w * 0.9)} {X(18)},17.5 {X(9)},16.5 Z")
    veins = "".join(
        f'<path d="M{X(12)},14 Q{X(L * 0.6)},{f(14 + k * w * 0.18)} {X(L - 3)},{f(14 + k * w * 0.5)}" fill="none" '
        f'stroke="{P["gold_sh"]}" stroke-width="1.2" {ROUND}/>' for k in (-1, 0.4, 1.4))
    hi = f'<path d="M{X(16)},{f(13 - w * 0.45)} Q{X(L * 0.55)},{f(13 - w * 0.95)} {X(L - 8)},{f(13 - w * 0.85)}" fill="none" stroke="{P["gold_hi"]}" stroke-width="1.8" {ROUND}/>'
    g = blob("path", f'd="{path}"', "gold", sw=3, off=(0.6, 1.4), inner=veins, hi=hi)
    g += "\n" + blob("ellipse", f'cx="{X(10)}" cy="14" rx="5.6" ry="4.4"', "seed", sw=2.6, off=(0.6, 1),
                     hi=f'<ellipse cx="{X(9)}" cy="12.6" rx="2" ry="1" fill="{P["gold_hi"]}" opacity="0.8"/>')
    if rot:
        g = f'<g transform="rotate({f(rot)} 60 14)">{g}</g>'
    return g


def propeller(frame, still=False):
    """Blades + hub around (60,14); stays inside y ~4..24."""
    g = []
    if frame == 0:
        g.append(samara(-1, 36, 7))
        g.append(samara(1, 36, 7))
    elif frame == 1:
        # three-quarter turn: far (left) blade foreshortened, near blade wider
        g.append(samara(-1, 22, 4.2, rot=-5))
        g.append(samara(1, 34, 8.4, rot=-5))
    else:
        # edge-on blur: a faint golden spin disc + a thin bright blade line
        g.append(f'<ellipse cx="60" cy="14" rx="37" ry="6.5" fill="{P["gold"]}" opacity="0.3"/>')
        g.append(f'<ellipse cx="60" cy="14" rx="37" ry="6.5" fill="none" stroke="{P["gold_ln"]}" stroke-width="1.6" opacity="0.4"/>')
        g.append(line("M28,11.6 Q42,9 52,9.8", P["gold_hi"], 1.8, 'opacity="0.95"'))
        g.append(line("M68,18.2 Q82,19 92,16.4", P["gold_sh"], 1.8, 'opacity="0.85"'))
        g.append(flat("rect", 'x="25" y="12" width="70" height="4" rx="2"', P["gold"], P["gold_ln"], 2.2))
    # hub cap
    g.append(blob("circle", 'cx="60" cy="14" r="4.6"', "seed", sw=2.6, off=(0.8, 1.2)))
    g.append(f'<circle cx="60" cy="14" r="1.8" fill="{P["led"]}"/>')
    out = "\n".join(g)
    if still:
        out = f'<g transform="rotate(-6 60 14)">{out}</g>'
    return out


def pup(frame, eyes="open", mouth="smile"):
    return svg(120, 110, pup_body(eyes=eyes, mouth=mouth) + "\n" + propeller(frame))


def pup_sleep():
    return svg(120, 110, pup_body(eyes="closed", ears="droop", mouth="rest") + "\n" + propeller(0, still=True))


# ================================================================ gems
# viewBox 64, drawn 44 px -> 4 px outline = 5.8 units. Centre (32,32), r 22.
AS = 5.2


def halo():
    return (f'<circle cx="32" cy="32" r="30" fill="{P["halo"]}" opacity="0.35"/>'
            f'<circle cx="32" cy="32" r="25.5" fill="{P["halo"]}" opacity="0.6"/>')


def sparkle(cx, cy, r, col="#ffffff"):
    k = r * 0.22
    return (f'<path d="M{f(cx)},{f(cy - r)} Q{f(cx + k)},{f(cy - k)} {f(cx + r)},{f(cy)} Q{f(cx + k)},{f(cy + k)} {f(cx)},{f(cy + r)} '
            f'Q{f(cx - k)},{f(cy + k)} {f(cx - r)},{f(cy)} Q{f(cx - k)},{f(cy - k)} {f(cx)},{f(cy - r)} Z" fill="{col}"/>')


def cut_gem(cx, cy, s, fam, sw=AS):
    """Brilliant-cut gem in profile: flat table, crown, girdle, pointed pavilion."""
    pt = lambda x, y: (cx + x * s, cy + y * s)
    outline = [pt(-10, -19), pt(10, -19), pt(22, -6), pt(0, 22), pt(-22, -6)]
    pts = f'points="{poly(outline)}"'
    c = P
    facets = [
        # pavilion right half in shadow
        f'<polygon points="{poly([pt(0, -6), pt(22, -6), pt(0, 22)])}" fill="{c[fam + "_sh"]}"/>',
        # crown left facet highlight
        f'<polygon points="{poly([pt(-10, -19), pt(-4, -6), pt(-22, -6)])}" fill="{c[fam + "_hi"]}" opacity="0.75"/>',
        # table
        f'<polygon points="{poly([pt(-10, -19), pt(10, -19), pt(4, -6), pt(-4, -6)])}" fill="{c[fam]}"/>',
    ]
    lines = [f"M{f(pt(-22, -6)[0])},{f(pt(-22, -6)[1])} L{f(pt(22, -6)[0])},{f(pt(22, -6)[1])}",
             f"M{f(pt(-10, -19)[0])},{f(pt(-10, -19)[1])} L{f(pt(-4, -6)[0])},{f(pt(-4, -6)[1])} L{f(pt(0, 22)[0])},{f(pt(0, 22)[1])}",
             f"M{f(pt(10, -19)[0])},{f(pt(10, -19)[1])} L{f(pt(4, -6)[0])},{f(pt(4, -6)[1])} L{f(pt(0, 22)[0])},{f(pt(0, 22)[1])}",
             f"M{f(pt(-13, -6)[0])},{f(pt(-13, -6)[1])} L{f(pt(0, 22)[0])},{f(pt(0, 22)[1])} L{f(pt(13, -6)[0])},{f(pt(13, -6)[1])}"]
    inner = "\n".join(facets) + "\n" + "\n".join(
        f'<path d="{d}" fill="none" stroke="{c[fam + "_ln"]}" stroke-width="{f(1.6 * s)}" opacity="0.55" {ROUND}/>' for d in lines)
    hi = f'<path d="M{f(pt(-15, -8)[0])},{f(pt(-15, -8)[1])} L{f(pt(-8, -16)[0])},{f(pt(-8, -16)[1])}" stroke="#ffffff" stroke-width="{f(2.6 * s)}" {ROUND}/>'
    return blob("polygon", pts, fam, sw=sw * min(1, s * 1.2), off=(1.5 * s, 2 * s), inner=inner, hi=hi)


def gem_round():
    g = [halo(), cut_gem(32, 31, 1.0, "pink"), sparkle(47, 14, 5.5)]
    return svg(64, 64, "\n".join(g))


def gem_long():
    # hexagonal crystal shard, pointed at both ends, tilted
    outline = [(32, 7), (42, 17), (42, 45), (32, 57), (22, 45), (22, 17)]
    pts = f'points="{poly(outline)}"'
    inner = "\n".join([
        f'<polygon points="{poly([(32, 7), (42, 17), (42, 45), (32, 57), (34, 45), (34, 17)])}" fill="{P["blue_sh"]}"/>',
        f'<polygon points="{poly([(32, 7), (22, 17), (22, 45), (26, 45), (26, 17)])}" fill="{P["blue_hi"]}" opacity="0.55"/>',
        line("M26,17 L26,45 M34,17 L34,45 M22,17 L26,17 L32,7 L34,17 L42,17 M22,45 L26,45 L32,57 L34,45 L42,45",
             P["blue_ln"], 1.5, 'opacity="0.5"'),
    ])
    hi = line("M24.6,21 L24.6,33", "#ffffff", 2.6)
    g = [halo(), f'<g transform="rotate(22 32 32)">' + blob("polygon", pts, "blue", sw=AS, off=(1.5, 2), inner=inner, hi=hi) + "</g>",
         sparkle(14, 16, 5)]
    return svg(64, 64, "\n".join(g))


def gem_twin():
    g = [halo()]
    # sprig: a little twig with a leaf, two short stalks
    g.append(vine_stroke("M10,14 C20,9 36,9 50,14", 3.4, "twig"))
    g.append(vine_stroke("M23,12 C21,18 21,22 22,26 M41,12 C44,20 44,24 43,30", 2.4, "vine"))
    g.append(leaf(33, 11, 50, 3, 4.6, "vine", sw=3))
    g.append(cut_gem(21, 39, 0.62, "emer", sw=4.8))
    g.append(cut_gem(43, 43, 0.62, "emer", sw=4.8))
    g.append(sparkle(53, 28, 4.2))
    return svg(64, 64, "\n".join(g))


# ================================================================ hangers
# viewBox 120x200. Hook (60,6), stem (60,6)->(60,150) r 8, head centre (60,150) r 42.

def hook_knot():
    """A little vine loop knotted round the big branch, with two leaves."""
    return "\n".join([
        f'<circle cx="60" cy="8" r="5" fill="none" stroke="{P["vine_ln"]}" stroke-width="7"/>',
        f'<circle cx="60" cy="8" r="5" fill="none" stroke="{P["vine"]}" stroke-width="3.4"/>',
        leaf(57, 12, 42, 18, 4, "vine", sw=2.6), leaf(63, 12, 78, 17, 4, "vine", sw=2.6)])


def hang_bell():
    g = [vine_stroke("M60,10 C67,40 52,72 60,112", 6), hook_knot()]
    d = ("M42,118 C50,106 70,106 78,118 C88,130 92,152 98,170 Q108,180 105,189 Q96,188 90,183 "
         "Q84,193 75,185 Q68,195 60,187 Q52,195 45,185 Q36,193 30,183 Q24,188 15,189 Q12,180 22,170 "
         "C28,152 32,130 42,118 Z")
    inner = "\n".join([
        # inside of the bell mouth, peeking between the petal tips
        f'<path d="M26,184 Q60,172 94,184 L94,196 L26,196 Z" fill="{P["bell_ln"]}" opacity="0.35"/>',
        # petal creases
        line("M45,185 C44,160 48,132 54,114", P["bell_sh"], 2.4, 'opacity="0.9"'),
        line("M75,185 C76,160 72,132 66,114", P["bell_sh"], 2.4, 'opacity="0.9"'),
    ])
    hi = f'<path d="M36,146 C38,132 42,124 48,118" fill="none" stroke="{P["bell_hi"]}" stroke-width="4" {ROUND}/>'
    g.append(blob("path", f'd="{d}"', "bell", off=(3, 4), inner=inner, hi=hi))
    # pistil
    g.append(line("M60,186 L60,194", P["vine_ln"], 4.6))
    g.append(line("M60,186 L60,194", P["vine"], 2))
    g.append(flat("circle", 'cx="60" cy="195" r="3.2"', P["glow"], P["chick_ln"], 2))
    # green sepal cap
    for x1, y1 in ((40, 124), (80, 124), (50, 128), (70, 128)):
        g.append(leaf(60, 110, x1, y1, 3.6, "vine", sw=2.6, rib=False))
    g.append(flat("ellipse", 'cx="60" cy="111" rx="9" ry="5"', P["vine"], P["vine_ln"], 3))
    g.append(sleepy_face(60, 152, 1.15))
    return svg(120, 200, "\n".join(g))


def hang_nest():
    g = [vine_stroke("M60,10 C66,40 54,72 60,100", 6), hook_knot()]
    g.append(vine_stroke("M60,100 C48,104 34,110 24,124", 4.4))
    g.append(vine_stroke("M60,100 C72,104 86,110 96,124", 4.4))
    g.append(leaf(42, 108, 34, 96, 4.2, "vine", sw=2.6))
    g.append(leaf(80, 109, 92, 99, 4.2, "vine", sw=2.6))
    # back rim (inside of the nest)
    g.append(flat("ellipse", 'cx="60" cy="126" rx="47" ry="11"', P["twig_sh"], P["twig_ln"], 4))
    g.append(flat("ellipse", 'cx="60" cy="128" rx="38" ry="7"', P["twig_ln"]))
    # sleeping baby bird peeking out
    g.append(blob("circle", 'cx="58" cy="118" r="15"', "chick", sw=3.6, off=(1.6, 2),
                  hi=f'<ellipse cx="52" cy="110" rx="4" ry="2.4" fill="#fff8d8" transform="rotate(-25 52 110)"/>'))
    g.append(line("M57,103 Q55,98 59,96 M60,103 Q62,98 66,99", P["chick_ln"], 2.2))
    g.append(line("M49,117 Q52,120 55,117", P["face"], 2.2))
    g.append(line("M62,117 Q65,120 68,117", P["face"], 2.2))
    g.append(flat("path", 'd="M71,119 L79,121.5 L71,124 Z"', P["beak"], P["chick_ln"], 2))
    g.append(f'<ellipse cx="49" cy="123" rx="3" ry="1.8" fill="{P["fblush"]}" opacity="0.9"/>')
    # woven bowl
    d = "M12,126 C12,168 34,192 60,192 C86,192 108,168 108,126 C90,136 30,136 12,126 Z"
    weave = []
    for i, y in enumerate((142, 156, 170, 182)):
        weave.append(line(f"M8,{y - 6} Q60,{y + 10} 112,{y - 6}", P["twig_sh"], 2.6))
        weave.append(line(f"M8,{y - 3} Q60,{y + 13} 112,{y - 3}", P["twig_hi"], 1.4, 'opacity="0.7"'))
    for x in (28, 44, 60, 76, 92):
        weave.append(line(f"M{x},132 Q{x + (x - 60) * 0.25 + 4},160 {x + (x - 60) * 0.1},192", P["twig_sh"], 1.8, 'opacity="0.7"'))
    hi = f'<path d="M22,140 C24,156 30,168 38,176" fill="none" stroke="{P["twig_hi"]}" stroke-width="3.4" {ROUND}/>'
    g.append(blob("path", f'd="{d}"', "twig", off=(3, 4), inner="\n".join(weave), hi=hi))
    # front rim
    g.append(line("M12,126 C30,136 90,136 108,126", P["twig_ln"], 8))
    g.append(line("M12,126 C30,136 90,136 108,126", P["twig"], 4))
    # stray twigs
    g.append(line("M14,130 L4,122 M106,131 L116,124", P["twig_ln"], 3))
    return svg(120, 200, "\n".join(g))


def hang_lantern():
    g = [vine_stroke("M60,10 C67,40 52,70 60,98", 6), hook_knot()]
    # twine handle
    g.append(line("M34,120 C36,96 84,96 86,120", P["twig_ln"], 5))
    g.append(line("M34,120 C36,96 84,96 86,120", P["twig"], 2.4))
    # jar
    d = "M30,122 L90,122 Q96,122 96,130 L96,172 Q96,192 76,192 L44,192 Q24,192 24,172 L24,130 Q24,122 30,122 Z"
    flies = []
    for x, y, r in ((44, 150, 2.6), (74, 140, 2.2), (66, 176, 2.6), (40, 176, 2), (82, 164, 2)):
        flies.append(f'<circle cx="{x}" cy="{y}" r="{f(r * 2.6)}" fill="{P["glow"]}" opacity="0.7"/>')
        flies.append(f'<ellipse cx="{f(x - r * 0.8)}" cy="{f(y - r * 1.1)}" rx="{f(r * 0.9)}" ry="{f(r * 0.55)}" fill="#ffffff" opacity="0.9"/>')
        flies.append(f'<circle cx="{x}" cy="{y}" r="{f(r)}" fill="{P["fly"]}" stroke="{P["fly_ln"]}" stroke-width="1"/>')
    inner = "\n".join([
        f'<ellipse cx="60" cy="160" rx="30" ry="28" fill="{P["glow"]}" opacity="0.85"/>',
        f'<ellipse cx="60" cy="162" rx="18" ry="16" fill="#fffbd8"/>',
        *flies,
        f'<path d="M86,128 L86,176 Q86,186 76,188" fill="none" stroke="{P["glass_sh"]}" stroke-width="5" {ROUND}/>',
    ])
    hi = f'<path d="M32,134 L32,170" stroke="{P["glass_hi"]}" stroke-width="5" {ROUND}/>'
    g.append(blob("path", f'd="{d}"', "glass", off=(2, 2), inner=inner, hi=hi))
    g.append(sleepy_face(60, 160, 0.95, col="#8a6a2a"))
    # twine neck band
    g.append(flat("rect", 'x="26" y="119" width="68" height="9" rx="4"', P["twig"], P["twig_ln"], 3.4))
    g.append(line("M34,123.5 L86,123.5", P["twig_hi"], 1.4, 'opacity="0.8"'))
    # leaf lid
    g.append(leaf(60, 116, 22, 120, 7, "vine", sw=3.4))
    g.append(leaf(60, 116, 98, 120, 7, "vine", sw=3.4))
    g.append(leaf(60, 117, 60, 103, 5, "vine", sw=3))
    return svg(120, 200, "\n".join(g))


# ================================================================ stacks (bottom-centred)
# Hit rect = viewBox inset 8 px left/right and 6 px top; flat tops at y 6.

def moss_top(x0, x1, y, drips):
    """Flat moss carpet along a top edge with a few rounded drips."""
    d = f"M{f(x0)},{f(y)} L{f(x1)},{f(y)} L{f(x1)},{f(y + 6)}"
    for (a, b, depth) in sorted(drips, reverse=True):
        d += f" L{f(b)},{f(y + 6)} Q{f((a + b) / 2)},{f(y + 6 + depth * 2)} {f(a)},{f(y + 6)}"
    d += f" L{f(x0)},{f(y + 6)} Z"
    return blob("path", f'd="{d}"', "moss", sw=3.4, off=(1, 1.4),
                hi=f'<path d="M{f(x0 + 6)},{f(y + 2.4)} L{f(x0 + (x1 - x0) * 0.35)},{f(y + 2.4)}" stroke="{P["moss_hi"]}" stroke-width="2.4" {ROUND}/>')


def stack_stump():
    d = "M14,6 L136,6 Q142,6 142,12 L142,74 Q143,84 148,88 L148,90 L2,90 L2,88 Q7,84 8,74 L8,12 Q8,6 14,6 Z"
    grooves = "\n".join(line(f"M{x},{y0} C{x + 3},{y0 + 20} {x - 3},{y0 + 40} {x + 1},88", P["bark_sh"], 2.6)
                        for x, y0 in ((26, 30), (48, 34), (72, 28), (98, 32), (122, 30)))
    hi = f'<path d="M16,30 L16,74" stroke="{P["bark_hi"]}" stroke-width="3.4" {ROUND}/>'
    g = [blob("path", f'd="{d}"', "bark", off=(3, 3), inner=grooves, hi=hi)]
    # top face with rings
    top = "M8,12 Q8,6 14,6 L136,6 Q142,6 142,12 L142,20 Q75,32 8,20 Z"
    cid = uid("k")
    g.append(f'<clipPath id="{cid}"><path d="{top}"/></clipPath>')
    g.append(f'<path d="{top}" fill="{P["wood"]}"/>')
    g.append(f'<g clip-path="url(#{cid})">'
             f'<ellipse cx="75" cy="15" rx="54" ry="8" fill="none" stroke="{P["ring"]}" stroke-width="2.2"/>'
             f'<ellipse cx="75" cy="15" rx="36" ry="5.4" fill="none" stroke="{P["ring"]}" stroke-width="2"/>'
             f'<ellipse cx="75" cy="15" rx="18" ry="3" fill="none" stroke="{P["ring"]}" stroke-width="2"/>'
             f'<path d="M8,20 Q75,32 142,20 L142,26 L8,26 Z" fill="{P["wood_sh"]}"/></g>')
    g.append(f'<path d="M8,20 Q75,32 142,20" fill="none" stroke="{P["bark_ln"]}" stroke-width="3" {ROUND}/>')
    g.append(f'<path d="{top}" fill="none" stroke="{P["bark_ln"]}" stroke-width="4" {ROUND}/>')
    # moss patch on the left rim, clover at the base
    g.append(blob("path", 'd="M8,12 Q8,6 14,6 L44,6 Q46,12 40,14 Q34,24 26,18 Q18,30 12,22 Q8,22 8,18 Z"', "moss", sw=3.4, off=(1, 1.4)))
    g.append(blob("path", 'd="M104,90 Q104,78 114,80 Q118,72 128,78 Q140,76 142,90 Z"', "moss", sw=3.4, off=(1, 1.4)))
    # a knot-hole
    g.append(flat("ellipse", 'cx="50" cy="58" rx="7" ry="9"', P["bark_ln"], P["bark_ln"], 2))
    g.append(flat("ellipse", 'cx="49" cy="56" rx="3.4" ry="4.4"', P["bark_sh"]))
    return svg(150, 90, "\n".join(g))


def stack_shroom():
    g = []
    stem = "M20,42 L90,42 Q90,70 100,84 L101,90 L9,90 L10,84 Q20,70 20,42 Z"
    g.append(blob("path", f'd="{stem}"', "stem", off=(3, 2), P_=P,
                  hi=f'<path d="M27,52 L24,80" stroke="#ffffff" stroke-width="4" {ROUND}/>'))
    g.append(line("M42,60 Q44,72 41,84 M70,60 Q68,72 72,84", P["stem_sh"], 2.4))
    # gills band under the cap
    g.append(flat("path", 'd="M14,44 Q55,58 96,44 L96,46 Q55,62 14,46 Z"', P["stem_sh"], P["stem_ln"], 3))
    cap = "M14,6 L96,6 Q106,6 106,14 Q108,36 98,45 Q55,54 12,45 Q2,36 4,14 Q4,6 14,6 Z"
    spots = "\n".join(f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{P["stem"]}" stroke="{P["plum_ln"]}" stroke-width="1.6" opacity="0.95"/>'
                      for x, y, rx, ry in ((24, 20, 7, 5.4), (52, 16, 9, 6), (82, 22, 7, 5.4), (38, 36, 5, 3.6), (70, 38, 5.4, 3.8), (98, 34, 3.4, 4)))
    hi = f'<path d="M12,14 Q20,9 34,9" fill="none" stroke="{P["plum_hi"]}" stroke-width="3.6" {ROUND}/>'
    g.append(blob("path", f'd="{cap}"', "plum", off=(3, 4), inner=spots, hi=hi))
    g.append(blob("path", 'd="M12,90 Q14,80 24,82 Q30,76 38,84 Q44,82 46,90 Z"', "moss", sw=3.4, off=(1, 1.4)))
    return svg(110, 90, "\n".join(g))


def stack_stone():
    d = "M16,6 L84,6 Q92,6 92,14 Q96,60 93,112 L96,120 L4,120 L7,112 Q4,60 8,14 Q8,6 16,6 Z"
    inner = "\n".join([
        line("M78,26 L84,34 L82,44", P["stone_sh"], 2.4),
        line("M20,92 L26,98 L24,106", P["stone_sh"], 2.4),
        f'<path d="{spiral(50, 62, 20, 2.1, 0.6, 70)}" fill="none" stroke="{P["stone_hi"]}" stroke-width="4" {ROUND} transform="translate(0.8 1.6)"/>',
        f'<path d="{spiral(50, 62, 20, 2.1, 0.6, 70)}" fill="none" stroke="{P["stone_ln"]}" stroke-width="4.4" {ROUND}/>',
    ])
    hi = f'<path d="M15,30 Q13,60 15,92" fill="none" stroke="{P["stone_hi"]}" stroke-width="4" {ROUND}/>'
    g = [blob("path", f'd="{d}"', "stone", off=(3, 3), inner=inner, hi=hi)]
    g.append(moss_top(8, 92, 6, [(12, 22, 4), (40, 54, 6), (72, 84, 3.5)]))
    # round the moss carpet's top corners into the stone's corners
    g.append(blob("path", 'd="M2,120 Q4,106 16,108 Q22,100 32,108 Q40,104 44,120 Z"', "moss", sw=3.4, off=(1, 1.4)))
    g.append(blob("path", 'd="M70,120 Q74,110 84,112 Q94,108 98,120 Z"', "moss", sw=3.4, off=(1, 1.4)))
    return svg(100, 120, "\n".join(g))


def stack_log():
    body = "M14,6 L128,6 L128,70 L14,70 Q8,70 8,64 L8,12 Q8,6 14,6 Z"
    grooves = "\n".join(line(f"M{x0},{y} C{x0 + 30},{y - 2} {x0 + 60},{y + 2} {x0 + 90},{y}", P["bark_sh"], 2.6)
                        for x0, y in ((14, 30), (30, 44), (12, 58)))
    hi = f'<path d="M16,24 L90,24" stroke="{P["bark_hi"]}" stroke-width="3" {ROUND}/>'
    g = [blob("path", f'd="{body}"', "bark", off=(2, 3), inner=grooves, hi=hi)]
    # ring end
    end = blob("ellipse", 'cx="128" cy="38" rx="16" ry="32"', "wood", off=(-2, 2), P_=P, ln=P["bark_ln"],
               inner=(f'<ellipse cx="128" cy="38" rx="10.5" ry="22" fill="none" stroke="{P["ring"]}" stroke-width="2"/>'
                      f'<ellipse cx="128" cy="38" rx="5.4" ry="12" fill="none" stroke="{P["ring"]}" stroke-width="2"/>'
                      f'<ellipse cx="128" cy="38" rx="1.6" ry="3.4" fill="{P["ring"]}"/>'))
    g.append(end)
    g.append(moss_top(8, 124, 6, [(18, 32, 4.5), (52, 70, 6.5), (96, 108, 3.6)]))
    g.append(blob("path", 'd="M20,70 Q22,60 32,62 Q38,56 46,64 Q52,62 54,70 Z"', "moss", sw=3.4, off=(1, 1.4)))
    # tiny white flower on the moss
    g.append(flat("circle", 'cx="82" cy="4.6" r="3.2"', "#ffffff", P["moss_ln"], 1.6))
    g.append(flat("circle", 'cx="82" cy="4.6" r="1.2"', P["glow"]))
    return svg(150, 70, "\n".join(g))


# ================================================================ vent
# viewBox 140x120, bottom-centre (70,120), hit inset 12. A puffball mushroom.

def vent():
    g = []
    dots = "\n".join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{P["puff_sh"]}"/>'
                     for x, y, r in ((36, 50, 2.6), (48, 38, 2), (98, 46, 2.4), (108, 62, 2), (30, 76, 2), (88, 36, 1.8), (110, 84, 2.2)))
    hi = f'<path d="M32,46 C38,36 48,30 58,28" fill="none" stroke="{P["puff_hi"]}" stroke-width="6" {ROUND}/>'
    g.append(blob("ellipse", 'cx="70" cy="66" rx="54" ry="44"', "puff", off=(4, 5), inner=dots, hi=hi))
    # soft ruffled opening on top
    g.append(flat("path", 'd="M54,26 Q58,16 64,22 Q70,14 76,22 Q82,16 86,26 Q70,34 54,26 Z"', P["puff"], P["puff_ln"], 3.4))
    g.append(flat("ellipse", 'cx="70" cy="25" rx="9" ry="3.4"', P["puff_ln"]))
    g.append(sleepy_face(70, 70, 1.4))
    # mossy base
    g.append(blob("path", 'd="M4,120 Q8,100 28,102 Q46,94 70,102 Q94,94 112,102 Q132,100 136,120 Z"', "moss", off=(1.5, 2),
                  hi=f'<path d="M14,108 Q22,104 30,106" fill="none" stroke="{P["moss_hi"]}" stroke-width="2.6" {ROUND}/>'))
    for x, y in ((26, 106), (118, 108)):
        g.append(flat("circle", f'cx="{x}" cy="{y}" r="3"', "#ffffff", P["moss_ln"], 1.6))
        g.append(flat("circle", f'cx="{x}" cy="{y}" r="1.1"', P["glow"]))
    return svg(140, 120, "\n".join(g))


# ================================================================ batteries
# viewBox 64x40, drawn 48x30 -> 4 px outline = 5.33 units.
BS = 5.2


def battery(full):
    g = [flat("rect", 'x="54" y="14" width="7" height="12" rx="2.5"', P["case_e"], P["case_ln"], BS * 0.8)]
    glass = f'<rect x="5" y="5" width="50" height="30" rx="8" fill="{P["case"] if full else P["case_e"]}"/>'
    g.append(glass)
    if full:
        d = leaf_path(10, 20, 50, 20, 6.4)
        g.append(f'<path d="{d}" fill="{P["bat_hi"]}" opacity="0.6" transform="translate(0 0) scale(1)"/>')
        g.append(blob("path", f'd="{d}"', "bat", sw=2.6, off=(0.8, 1.2),
                      hi=f'<path d="M16,16.6 Q26,12.8 36,13.6" fill="none" stroke="{P["bat_hi"]}" stroke-width="2.2" {ROUND}/>'))
        g.append(line("M12,20 L44,20", P["bat_ln"], 1.6, 'opacity="0.6"'))
    else:
        g.append(f'<path d="{leaf_path(10, 20, 50, 20, 6.4)}" fill="none" stroke="{P["case_ln"]}" stroke-width="1.6" stroke-dasharray="3 3" opacity="0.6"/>')
    g.append(line("M11,10 L22,10", "#ffffff", 2.6, 'opacity="0.95"'))
    g.append(f'<rect x="5" y="5" width="50" height="30" rx="8" fill="none" stroke="{P["case_ln"]}" stroke-width="{f(BS)}" {ROUND}/>')
    return svg(64, 40, "\n".join(g))


# ================================================================ fairy (decorative)
# viewBox 90x110, bottom-centre (45,110). Frame 0: arm down, frame 1: arm up waving.

def robot(frame):
    g = []
    # dragonfly wings (behind)
    for (x, y, rx, ry, rot) in ((28, 58, 18, 6.5, 30), (62, 58, 18, 6.5, -30), (31, 72, 13, 5, -12), (59, 72, 13, 5, 12)):
        g.append(f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" transform="rotate({rot} {x} {y})" fill="{P["wing"]}" opacity="0.88" '
                 f'stroke="{P["wing_ln"]}" stroke-width="2.4"/>')
        g.append(f'<path d="M{x - rx * 0.7},{y} L{x + rx * 0.7},{y}" transform="rotate({rot} {x} {y})" stroke="{P["wing_ln"]}" stroke-width="1.2" opacity="0.7"/>')
        g.append(f'<ellipse cx="{x - rx * 0.3}" cy="{y - ry * 0.35}" rx="{rx * 0.35}" ry="{ry * 0.25}" transform="rotate({rot} {x} {y})" fill="#ffffff" opacity="0.9"/>')
    # moss tuft
    g.append(blob("path", 'd="M14,110 Q16,98 28,100 Q36,94 45,99 Q54,94 62,100 Q74,98 76,110 Z"', "moss", sw=3.4, off=(1, 1.4)))
    # legs + leaf shoes
    for x in (40, 50):
        g.append(line(f"M{x},88 L{x},100", P["skin_ln"], 6))
        g.append(line(f"M{x},88 L{x},100", P["skin"], 2.8))
        g.append(flat("ellipse", f'cx="{x + 1.5}" cy="101" rx="5" ry="3"', P["vine"], P["vine_ln"], 2.4))
    # arms
    arm_l = "M37,70 Q30,78 30,86"
    arm_r = "M53,70 Q60,78 60,86" if frame == 0 else "M53,68 Q62,62 64,50"
    for a in (arm_l, arm_r):
        g.append(line(a, P["skin_ln"], 6.4))
        g.append(line(a, P["skin"], 3))
    hand_r = (60, 87) if frame == 0 else (64.5, 48.5)
    for hx, hy in ((30, 87), hand_r):
        g.append(flat("circle", f'cx="{hx}" cy="{hy}" r="3.4"', P["skin"], P["skin_ln"], 2.2))
    # petal dress
    d = "M38,64 L52,64 Q58,76 64,88 Q58,92 54,88 Q50,94 45,89 Q40,94 36,88 Q32,92 26,88 Q32,76 38,64 Z"
    g.append(blob("path", f'd="{d}"', "dress", sw=3.4, off=(1.5, 2),
                  hi=f'<path d="M37,72 L33,82" stroke="{P["dress_hi"]}" stroke-width="2.6" {ROUND}/>'))
    g.append(line("M45,68 L45,86", P["dress_sh"], 1.8))
    # head + hair
    g.append(flat("path", 'd="M31,50 Q30,66 38,64 L52,64 Q60,66 59,50 Z"', P["hair"], "#4e342a", 3))
    g.append(blob("circle", 'cx="45" cy="50" r="13"', "skin", sw=3.4, off=(1.5, 2), P_=P))
    g.append(flat("circle", 'cx="40" cy="51" r="1.9"', P["face"]))
    g.append(flat("circle", 'cx="50" cy="51" r="1.9"', P["face"]))
    g.append(flat("circle", 'cx="39.4" cy="50.3" r="0.6"', "#ffffff"))
    g.append(flat("circle", 'cx="49.4" cy="50.3" r="0.6"', "#ffffff"))
    g.append(line("M42,56 Q45,59 48,56", P["face"], 1.8))
    g.append(f'<ellipse cx="36.5" cy="55.5" rx="2.6" ry="1.6" fill="{P["fblush"]}"/>')
    g.append(f'<ellipse cx="53.5" cy="55.5" rx="2.6" ry="1.6" fill="{P["fblush"]}"/>')
    # flower-petal hat: petals pointing down round the head, curly stalk on top
    g.append(line("M45,32 Q46,24 52,24 Q56,26 53,29", P["vine_ln"], 4.6))
    g.append(line("M45,32 Q46,24 52,24 Q56,26 53,29", P["vine"], 2.2))
    for x1, y1 in ((28, 48), (62, 48), (35, 47), (55, 47)):
        g.append(blob("path", f'd="{leaf_path(45, 33, x1, y1, 5.4)}"', "petal", sw=2.8, off=(0.8, 1.2)))
    g.append(blob("path", f'd="{leaf_path(45, 33, 45, 47, 6)}"', "petal", sw=2.8, off=(0.8, 1.2),
                  hi=f'<path d="M43,36 L42,42" stroke="{P["petal_hi"]}" stroke-width="2" {ROUND}/>'))
    g.append(flat("ellipse", 'cx="45" cy="34" rx="7" ry="3.6"', P["vine"], P["vine_ln"], 2.6))
    # wave sparkle
    if frame == 1:
        g.append(sparkle(72, 42, 4.6, P["glow"]))
    return svg(90, 110, "\n".join(g))


# ================================================================ icon

def icon():
    g = []
    # leaf rim: a ring of overlapping leaves
    g.append(flat("circle", 'cx="128" cy="128" r="118"', P["rim"], P["rim_ln"], 6))
    n = 18
    for i in range(n):
        a = 2 * math.pi * i / n
        a2 = a + 2 * math.pi / n * 0.95
        r = 112
        x0, y0 = 128 + r * math.cos(a), 128 + r * math.sin(a)
        x1, y1 = 128 + r * math.cos(a2), 128 + r * math.sin(a2)
        g.append(blob("path", f'd="{leaf_path(x0, y0, x1, y1, 7.5)}"', "vine", sw=3.4, off=(0.6, 1.2)))
    g.append(flat("circle", 'cx="128" cy="128" r="98"', P["badge"], P["rim_ln"], 5))
    g.append(f'<path d="M44,174 A92,92 0 0 0 212,174 A98,98 0 0 1 44,174 Z" fill="{P["badge_sh"]}"/>')
    g.append(f'<path d="M58,92 A80,80 0 0 1 106,46" fill="none" stroke="#d7f3c9" stroke-width="7" {ROUND}/>')
    # sparkles
    g.append(sparkle(70, 120, 7, "#fffbe6"))
    g.append(sparkle(190, 92, 6, "#fffbe6"))
    # Ziggy's head scaled up, propeller on a short mast above it
    s = 2.85
    hx, hy = 84, 50            # head centre in pup units
    tx, ty = 128 - hx * s, 150 - hy * s
    ps = 1.95                  # propeller scale, hub at (124, 56)
    prop = (f'<g transform="translate({f(124 - 60 * ps)} {f(56 - 14 * ps)}) scale({ps})">'
            f'<rect x="57.5" y="14" width="5" height="26" rx="2.5" fill="{P["gold"]}" stroke="{P["gold_ln"]}" stroke-width="3"/>'
            + propeller(0) + "</g>")
    g.append(prop)
    g.append(f'<g transform="translate({f(tx)} {f(ty)}) scale({s})">' + pup_head("open", "up") + "</g>")
    return svg(256, 256, "\n".join(g))


# ================================================================ main
FILES = {
    "pup_0.svg": lambda: pup(0),
    "pup_1.svg": lambda: pup(1),
    "pup_2.svg": lambda: pup(2),
    "pup_hurt.svg": lambda: pup(1, eyes="dizzy", mouth="o"),
    "pup_sleep.svg": pup_sleep,
    "gem_round.svg": gem_round,
    "gem_long.svg": gem_long,
    "gem_twin.svg": gem_twin,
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
