#!/usr/bin/env python3
"""Character art generator for Sora's Sky Nest (Cloud Kingdom memory match).

Writes every character / egg / emblem / shield / icon SVG into game/assets/default/.
100 % original, hand-written geometry. Python 3 stdlib only.

    python3 tools/art-characters/gen.py

Contract (docs/DESIGN.md, section 4):
  dragon_*.svg   viewBox 0 0 120 110, body centre (60,58), faces right, wing root (48,50)
  puffle_*.svg   viewBox 0 0 160 220, bottom-centre (80,220), nest bowl centre (80,25)
  egg_*.svg      viewBox 0 0 100 100, egg centre (50,52), ~62 wide x 82 tall
  card_emblem    0 0 64 64, shield 0 0 120 120 (centre 60,60), icon 0 0 256 256

Style: ~4 px outline at drawn size (a darker shade of the fill, never black),
flat base + one shadow shape + one highlight, transparent background.
"""
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "..", "game", "assets", "default"))


# ------------------------------------------------------------- helpers ----
def f(v):
    s = f"{v:.2f}".rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def pts(points):
    return " ".join(f"{f(x)},{f(y)}" for x, y in points)


def attrs(kw):
    out = []
    for k, v in kw.items():
        if v is None:
            continue
        k = k.rstrip("_").replace("_", "-")
        out.append(f'{k}="{f(v) if isinstance(v, (int, float)) else v}"')
    return " ".join(out)


def E(cx, cy, rx, ry, **kw):
    return f'<ellipse cx="{f(cx)}" cy="{f(cy)}" rx="{f(rx)}" ry="{f(ry)}" {attrs(kw)}/>'


def C(cx, cy, r, **kw):
    return f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}" {attrs(kw)}/>'


def P(d, **kw):
    return f'<path d="{d}" {attrs(kw)}/>'


def PG(points, **kw):
    return f'<polygon points="{pts(points)}" {attrs(kw)}/>'


def G(body, **kw):
    return f"<g {attrs(kw)}>{body}</g>"


def svg(vb_w, vb_h, body, defs=""):
    d = f"<defs>{defs}</defs>" if defs else ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{vb_w}" height="{vb_h}" '
            f'viewBox="0 0 {vb_w} {vb_h}">{d}{body}</svg>\n')


def write(name, content):
    with open(os.path.join(OUT, name), "w", encoding="utf-8") as fh:
        fh.write(content)


def blob(shapes, fill, ol, sw):
    """Union of shapes with ONE outer outline: thick outline pass, then fill pass.
    `shapes` are functions taking **kw and returning an element string."""
    under = "".join(s(fill=ol, stroke=ol, stroke_width=sw * 2, stroke_linejoin="round") for s in shapes)
    over = "".join(s(fill=fill) for s in shapes)
    return under + over


def stroke2(d, w, fill, ol, sw):
    """A thick rounded stroke with an outline (limb / tail / twig)."""
    return (P(d, fill="none", stroke=ol, stroke_width=w + 2 * sw, stroke_linecap="round", stroke_linejoin="round")
            + P(d, fill="none", stroke=fill, stroke_width=w, stroke_linecap="round", stroke_linejoin="round"))


def heart_d(cx, cy, s):
    """Heart with its point at the bottom, roughly 2.2s wide x 1.9s tall."""
    return (f"M{f(cx)},{f(cy + 0.95 * s)} "
            f"C{f(cx - 1.35 * s)},{f(cy + 0.05 * s)} {f(cx - 0.8 * s)},{f(cy - 1.05 * s)} {f(cx)},{f(cy - 0.38 * s)} "
            f"C{f(cx + 0.8 * s)},{f(cy - 1.05 * s)} {f(cx + 1.35 * s)},{f(cy + 0.05 * s)} {f(cx)},{f(cy + 0.95 * s)}Z")


def polar(c, deg, r):
    a = math.radians(deg)
    return (c[0] + r * math.cos(a), c[1] + r * math.sin(a))


def sparkle(x, y, s, col="#ffffff", op=1.0):
    p = []
    for k in range(8):
        a = -math.pi / 2 + k * math.pi / 4
        r = s if k % 2 == 0 else s * 0.28
        p.append((x + r * math.cos(a), y + r * math.sin(a)))
    return PG(p, fill=col, opacity=op, stroke_linejoin="round")


# ---------------------------------------------------------------- Sora ----
# lavender baby dragon, drawn 84x77 from 120x110 -> 0.7 px/unit; 5.6 u ~ 3.9 px
D = dict(
    body="#b59cf0", body_sh="#9a80e2", body_hi="#ddd0ff", ol="#5f45a8",
    belly="#ffd2b0", belly_sh="#f6b48f", belly_ln="#eaa27c",
    wing="#ff8f87", wing_sh="#f5807a", bone="#e8766f", wing_ol="#b9504b",
    horn="#fff1d2", horn_sh="#efd49e", horn_ol="#a5814a",
    eye="#35245e", white="#ffffff", blush="#ff9fb8", mouth="#5a2f6e", tongue="#ff7f96",
    heart="#ff7f8f", heart_ol="#b8435a",
)
SW_D = 2.8          # half-width of the outline pass in blob() -> 5.6 u total visible ~ 3.9 px
LW_D = 2.6          # outline added each side of stroke2 limbs


def wing(root, tips_deg, lens, near=True, uid="w"):
    """Bat-like wing: leading bone to tip 1, scalloped membrane between tips."""
    T = [polar(root, a, l) for a, l in zip(tips_deg, lens)]
    mem = D["wing"] if near else D["wing_sh"]
    sh = D["wing_sh"] if near else "#e66e69"
    ol = D["wing_ol"]

    def scallop(a, b, k=0.32):
        mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        return (mx + (root[0] - mx) * k, my + (root[1] - my) * k)

    d = f"M{f(root[0])},{f(root[1])} L{f(T[0][0])},{f(T[0][1])}"
    for i in range(1, len(T)):
        c = scallop(T[i - 1], T[i])
        d += f" Q{f(c[0])},{f(c[1])} {f(T[i][0])},{f(T[i][1])}"
    back = scallop(T[-1], root, 0.0)
    back = (back[0] + (T[-1][1] - root[1]) * 0.12, back[1] - (T[-1][0] - root[0]) * 0.12)
    d += f" Q{f(back[0])},{f(back[1])} {f(root[0])},{f(root[1])}Z"
    # shaded trailing sector (one-step shading)
    c2 = scallop(T[1], T[2])
    dsh = (f"M{f(root[0])},{f(root[1])} L{f(T[1][0])},{f(T[1][1])} "
           f"Q{f(c2[0])},{f(c2[1])} {f(T[2][0])},{f(T[2][1])} "
           f"Q{f(back[0])},{f(back[1])} {f(root[0])},{f(root[1])}Z")
    out = P(d, fill=mem, stroke=ol, stroke_width=SW_D * 2, stroke_linejoin="round")
    out += P(dsh, fill=sh)
    for t in T[1:]:
        out += P(f"M{f(root[0])},{f(root[1])} L{f(t[0])},{f(t[1])}", fill="none", stroke=D["bone"],
                 stroke_width=2.4, stroke_linecap="round")
    # leading bone, thicker, with a tiny claw bump at the tip
    out += P(f"M{f(root[0])},{f(root[1])} L{f(T[0][0])},{f(T[0][1])}", fill="none", stroke=D["bone"],
             stroke_width=4.2, stroke_linecap="round")
    out += C(T[0][0], T[0][1], 2.6, fill=D["horn"], stroke=D["horn_ol"], stroke_width=1.4)
    return out


WINGS = {
    # (near tips, near lens, far tips, far lens)
    "up": ((-112, -138, -164), (42, 39, 31), (-98, -122, -146), (35, 31, 24)),
    "down": ((158, 132, 108), (40, 36, 28), (166, 142, 118), (32, 29, 23)),
    "mid": ((-160, 178, 150), (36, 34, 26), (-150, -175, 160), (29, 27, 21)),
    "folded": ((-150, -168, 172), (24, 21, 16), (-140, -160, -178), (18, 16, 12)),
}
NEAR_ROOT = (48, 50)
FAR_ROOT = (56, 46)


def wings(kind, near_root=NEAR_ROOT, far_root=FAR_ROOT):
    nt, nl, ft, fl = WINGS[kind]
    return wing(far_root, ft, fl, near=False), wing(near_root, nt, nl, near=True)


def horns(dx=0, dy=0):
    out = ""
    for base_a, base_b, tip in (((58, 24), (67, 19), (52, 6)), ((71, 17), (80, 18), (73, 2))):
        a = (base_a[0] + dx, base_a[1] + dy)
        b = (base_b[0] + dx, base_b[1] + dy)
        t = (tip[0] + dx, tip[1] + dy)
        d = (f"M{f(a[0])},{f(a[1])} Q{f((a[0] + t[0]) / 2 - 1.5)},{f((a[1] + t[1]) / 2)} {f(t[0])},{f(t[1])} "
             f"Q{f((b[0] + t[0]) / 2 + 2.5)},{f((b[1] + t[1]) / 2 + 1)} {f(b[0])},{f(b[1])}Z")
        out += P(d, fill=D["horn"], stroke=D["horn_ol"], stroke_width=SW_D * 1.6, stroke_linejoin="round")
        # shade: back half of the horn
        ds = (f"M{f(a[0])},{f(a[1])} Q{f((a[0] + t[0]) / 2 - 1.5)},{f((a[1] + t[1]) / 2)} {f(t[0])},{f(t[1])} "
              f"L{f((a[0] + b[0]) / 2)},{f((a[1] + b[1]) / 2)}Z")
        out += P(ds, fill=D["horn_sh"])
    return out


def head(expr, uid, dx=0, dy=0):
    """Head + snout union, face looking right. Head centre (73,35)."""
    hx, hy = 73 + dx, 35 + dy
    sx, sy = 90 + dx, 43 + dy
    shapes = [lambda **k: E(hx, hy, 22, 19, **k), lambda **k: E(sx, sy, 9.5, 8, **k)]
    out = horns(dx, dy)
    out += blob(shapes, D["body"], D["ol"], SW_D)
    clip = f'<clipPath id="{uid}h">{E(hx, hy, 22, 19)}{E(sx, sy, 9.5, 8)}</clipPath>'
    out += G(E(hx - 2, hy + 24, 30, 12, fill=D["body_sh"]) + E(hx - 10, hy - 9, 7, 3.6, fill=D["body_hi"],
             transform=f"rotate(-24 {f(hx - 10)} {f(hy - 9)})"), clip_path=f"url(#{uid}h)")
    # little cheek fin (ear) on the back of the head
    out += P(f"M{f(hx - 19)},{f(hy - 1)} q-7,-2 -8,6 q4,1 8,3", fill=D["wing"], stroke=D["wing_ol"],
             stroke_width=1.6, stroke_linejoin="round")
    # face
    ne, fe = (hx + 5, hy - 2), (hx + 16.5, hy - 4)
    out += E(hx + 3, hy + 10, 4.6, 2.6, fill=D["blush"], opacity=0.75)
    out += C(sx + 6, sy - 2.5, 1.1, fill=D["ol"])                    # nostril
    if expr in ("normal", "oops"):
        if expr == "normal":
            for (x, y), rx, ry in ((ne, 4.8, 6.2), (fe, 3.6, 5.2)):
                out += E(x, y, rx, ry, fill=D["eye"])
                out += C(x + rx * 0.35, y - ry * 0.4, rx * 0.38, fill=D["white"])
                out += C(x - rx * 0.3, y + ry * 0.45, rx * 0.18, fill=D["white"])
            out += P(f"M{f(sx - 6)},{f(sy + 4)} Q{f(sx - 1)},{f(sy + 8.5)} {f(sx + 4.5)},{f(sy + 4.5)}",
                     fill="none", stroke=D["mouth"], stroke_width=1.8, stroke_linecap="round")
        else:
            for (x, y), r, pr in ((ne, 5.6, 2.7), (fe, 4.2, 2.1)):
                out += C(x, y, r, fill=D["white"], stroke=D["eye"], stroke_width=1.6)
                out += C(x + 0.6, y + 0.4, pr, fill=D["eye"])
                out += C(x + 1.4, y - 0.7, pr * 0.4, fill=D["white"])
            # raised brows (surprised, not sad)
            out += P(f"M{f(ne[0] - 4)},{f(ne[1] - 9)} q4,-3 8,-0.5", fill="none", stroke=D["ol"],
                     stroke_width=1.6, stroke_linecap="round")
            out += E(sx - 1, sy + 5.5, 2.4, 2.9, fill=D["mouth"])
    elif expr == "happy":
        for (x, y), w in ((ne, 4.8), (fe, 3.8)):
            out += P(f"M{f(x - w)},{f(y + 2)} Q{f(x)},{f(y - 5.5)} {f(x + w)},{f(y + 2)}", fill="none",
                     stroke=D["eye"], stroke_width=2.4, stroke_linecap="round")
        m = (f"M{f(sx - 7)},{f(sy + 3)} Q{f(sx)},{f(sy + 3.6)} {f(sx + 6)},{f(sy + 2.2)} "
             f"Q{f(sx + 4)},{f(sy + 11)} {f(sx - 1)},{f(sy + 10.5)} Q{f(sx - 6)},{f(sy + 9)} {f(sx - 7)},{f(sy + 3)}Z")
        out += P(m, fill=D["mouth"], stroke=D["mouth"], stroke_width=1, stroke_linejoin="round")
        out += E(sx - 0.5, sy + 8.4, 3.4, 1.9, fill=D["tongue"])
    elif expr == "sleep":
        for (x, y), w in ((ne, 4.6), (fe, 3.4)):
            out += P(f"M{f(x - w)},{f(y)} Q{f(x)},{f(y + 4.5)} {f(x + w)},{f(y)}", fill="none",
                     stroke=D["eye"], stroke_width=2.2, stroke_linecap="round")
        out += P(f"M{f(sx - 4)},{f(sy + 5)} Q{f(sx - 1)},{f(sy + 7)} {f(sx + 2)},{f(sy + 5)}",
                 fill="none", stroke=D["mouth"], stroke_width=1.6, stroke_linecap="round")
    return out, clip


def tail(d, tip, rot):
    out = stroke2(d, 8, D["body"], D["ol"], LW_D)
    out += P(heart_d(tip[0], tip[1], 6.5), fill=D["heart"], stroke=D["heart_ol"], stroke_width=2.6,
             stroke_linejoin="round", transform=f"rotate({rot} {f(tip[0])} {f(tip[1])})")
    out += E(tip[0] - 2.2, tip[1] - 2.2, 1.6, 1.1, fill="#ffd0d8",
             transform=f"rotate({rot} {f(tip[0])} {f(tip[1])})")
    return out


def body_parts(uid):
    shapes = [lambda **k: E(57, 65, 22, 20, **k)]
    out = blob(shapes, D["body"], D["ol"], SW_D)
    clip = f'<clipPath id="{uid}b">{E(57, 65, 22, 20)}</clipPath>'
    sh = E(54, 92, 32, 14, fill=D["body_sh"]) + E(44, 55, 6, 3.4, fill=D["body_hi"], transform="rotate(-30 44 55)")
    belly = E(65, 70, 12.5, 14, fill=D["belly"])
    belly += E(66, 79, 12, 6.5, fill=D["belly_sh"])
    for y in (62, 68.5, 75):
        belly += P(f"M{f(57.5)},{f(y)} Q65,{f(y + 2.4)} {f(72.5)},{f(y)}", fill="none", stroke=D["belly_ln"],
                   stroke_width=1.3, stroke_linecap="round")
    out += G(sh + G(belly, clip_path=f"url(#{uid}bb)"), clip_path=f"url(#{uid}b)")
    clip += f'<clipPath id="{uid}bb">{E(65, 70, 12.5, 14)}</clipPath>'
    out += E(65, 70, 12.5, 14, fill="none", stroke=D["belly_sh"], stroke_width=1.2)
    return out, clip


def feet():
    out = ""
    for x, y in ((47, 85), (66, 86.5)):
        out += E(x, y, 7.2, 5.2, fill=D["body"], stroke=D["ol"], stroke_width=SW_D * 1.7)
        out += E(x + 1.5, y + 1.4, 4, 2.4, fill=D["belly"])
    return out


def arm(d):
    return stroke2(d, 7, D["body"], D["ol"], LW_D)


def dragon(state):
    uid = "s" + state[:2]
    defs = ""
    wk = {"fly0": "up", "fly1": "down", "happy": "up", "oops": "mid"}[state]
    far_w, near_w = wings(wk)
    out = far_w
    if state == "happy":   # far arm up, behind the body
        out += arm("M52,56 Q47,50 45,42")
    out += near_w
    out += tail("M41,74 C28,86 13,84 13,70", (13, 63), -8)
    out += feet()
    b, c = body_parts(uid)
    out += b
    defs += c
    if state == "happy":
        out += arm("M71,60 Q78,54 81,45")
    elif state != "oops":
        out += arm("M71,62 Q77,66 79,71")
    h, c = head({"fly0": "normal", "fly1": "normal", "happy": "happy", "oops": "oops"}[state], uid)
    out += h
    defs += c
    if state == "oops":   # paw at the cheek, drawn over the head
        out += arm("M70,62 Q78,58 77,48")
        out += C(77, 47, 1.6, fill=D["belly"])
    if state == "happy":
        out += sparkle(104, 14, 6, "#ffe066") + sparkle(26, 92, 4, "#ffe066")
    return svg(120, 110, out, defs)


def dragon_sleep():
    uid = "ssl"
    defs = ""
    # curled up low (lands on the cloud floor). Body centre shifted down, head resting on front.
    out = ""
    far_w = wing((54, 64), (-140, -160, -178), (18, 16, 12), near=False)
    out += far_w
    shapes = [lambda **k: E(56, 76, 27, 18, **k)]
    out += blob(shapes, D["body"], D["ol"], SW_D)
    defs += f'<clipPath id="{uid}b">{E(56, 76, 27, 18)}</clipPath>'
    out += G(E(56, 100, 36, 14, fill=D["body_sh"]) + E(42, 66, 7, 3.2, fill=D["body_hi"],
             transform="rotate(-18 42 66)"), clip_path=f"url(#{uid}b)")
    out += wing((50, 68), (-150, -168, 174), (24, 21, 16), near=True)
    # tail wraps round the front
    out += tail("M30,82 C28,100 62,102 84,96", (93, 93), 72)
    h, c = head("sleep", uid, dx=6, dy=30)
    out += h
    defs += c
    return svg(120, 110, out, defs)


# -------------------------------------------------------------- Puffle ----
# white-pink cloud, drawn 128x176 from 160x220 -> 0.8 px/unit; 5 u = 4 px
PF = dict(
    fill="#fff6fa", sh="#e6d8f1", hi="#ffffff", ol="#a090c8",
    eye="#4a3a6e", cheek="#ffb3c8", cheek2="#ff8fb2", mouth="#6a3f78", tongue="#ff8fa6",
    nest="#c99245", nest_sh="#a06c2c", nest_in="#7a4f22", nest_hi="#e8bb6a", nest_ol="#6b431b",
    glow="#ffe066",
)
SW_P = 2.6


CLOUD = [(80, 70, 41), (44, 88, 30), (116, 88, 30), (25, 124, 21), (135, 124, 21),
         (24, 162, 20), (136, 162, 20), (36, 194, 23), (80, 195, 23), (124, 194, 23)]


def cloud_shapes():
    sh = [lambda c=c, **k: C(c[0], c[1], c[2], **k) for c in CLOUD]
    sh.append(lambda **k: E(80, 145, 56, 66, **k))
    return sh


def nest(glow=False):
    out = ""
    if glow:
        out += C(80, 24, 50, fill="url(#pglow)")
    # back rim (inside of the bowl)
    out += E(80, 18, 44, 9.5, fill=PF["nest_in"], stroke=PF["nest_ol"], stroke_width=SW_P * 1.8)
    # bowl body
    bowl = "M34,18 Q36,44 80,45 Q124,44 126,18 Q103,29 80,29 Q57,29 34,18Z"
    out += P(bowl, fill=PF["nest"], stroke=PF["nest_ol"], stroke_width=SW_P * 2, stroke_linejoin="round")
    out += '<clipPath id="pbowl"><path d="' + bowl + '"/></clipPath>'
    weave = P("M30,40 Q80,52 130,40 L130,52 L30,52Z", fill=PF["nest_sh"])
    for i, y in enumerate((25, 31, 37)):
        weave += P(f"M30,{y} Q80,{y + 9 + i} 130,{y}", fill="none", stroke=PF["nest_sh"], stroke_width=1.8)
        weave += P(f"M30,{y - 2.4} Q80,{y + 6.5 + i} 130,{y - 2.4}", fill="none", stroke=PF["nest_hi"],
                   stroke_width=1.3, stroke_dasharray="7 5", stroke_linecap="round")
    for x in range(40, 125, 11):
        weave += P(f"M{x},20 q2,12 -1,26", fill="none", stroke=PF["nest_sh"], stroke_width=1.2, opacity=0.8)
    out += G(weave, clip_path="url(#pbowl)")
    # front rim: a fat woven rope
    rim = "M36,19 Q57,30 80,30 Q103,30 124,19"
    out += P(rim, fill="none", stroke=PF["nest_ol"], stroke_width=8.5, stroke_linecap="round")
    out += P(rim, fill="none", stroke=PF["nest_hi"], stroke_width=4.6, stroke_linecap="round")
    out += P(rim, fill="none", stroke=PF["nest"], stroke_width=4.6, stroke_dasharray="5 4", stroke_linecap="round")
    # stray twigs
    for d in ("M38,17 l-9,-6", "M122,16 l10,-7", "M126,22 l8,2", "M33,23 l-7,3", "M100,41 l6,5"):
        out += P(d, fill="none", stroke=PF["nest_ol"], stroke_width=3.4, stroke_linecap="round")
        out += P(d, fill="none", stroke=PF["nest"], stroke_width=1.6, stroke_linecap="round")
    return out


def puffle(state):
    defs = ('<radialGradient id="pglow"><stop offset="0" stop-color="#fff3a8" stop-opacity="0.95"/>'
            '<stop offset="0.55" stop-color="#ffe066" stop-opacity="0.55"/>'
            '<stop offset="1" stop-color="#ffe066" stop-opacity="0"/></radialGradient>')
    defs += '<clipPath id="pcloud">' + "".join(s() for s in cloud_shapes()) + "</clipPath>"
    out = ""
    # puff arms (behind the body)
    if state == "happy":
        arms = [(13, 74, 11), (20, 92, 9), (147, 74, 11), (140, 92, 9)]
    else:
        arms = []
    if arms:
        out += blob([lambda a=a, **k: C(a[0], a[1], a[2], **k) for a in arms], PF["fill"], PF["ol"], SW_P)
    out += blob(cloud_shapes(), PF["fill"], PF["ol"], SW_P)
    # one-step shading: lilac underside + contact shadow under the nest + one highlight
    shade = E(80, 240, 104, 56, fill=PF["sh"])
    shade += C(22, 176, 12, fill=PF["sh"]) + C(138, 176, 12, fill=PF["sh"])
    shade += E(80, 44, 42, 9, fill=PF["sh"])
    shade += E(52, 78, 15, 8, fill=PF["hi"], transform="rotate(-28 52 78)")
    shade += E(34, 122, 5, 8, fill=PF["hi"], transform="rotate(-10 34 122)")
    out += G(shade, clip_path="url(#pcloud)")
    # inner puff seams (soft lilac arcs to read as fluffy)
    for d in ("M58,206 q11,-9 22,-1", "M102,207 q11,-9 22,-1", "M14,142 q8,-6 16,0", "M130,142 q8,-6 16,0"):
        out += P(d, fill="none", stroke=PF["ol"], stroke_width=2, stroke_linecap="round", opacity=0.55)
    # face (looks right, towards the board)
    le, re = (92, 118), (126, 116)
    mouth = (110, 138)
    ck = PF["cheek2"] if state == "eat" else PF["cheek"]
    out += E(80, 134, 9.5, 5.6, fill=ck, opacity=0.85) + E(139, 131, 7.5, 5, fill=ck, opacity=0.85)
    if state == "idle":
        for x, y in (le, re):
            out += E(x, y, 5.6, 7.4, fill=PF["eye"]) + C(x + 2, y - 3, 2.3, fill="#fff") + C(x - 1.6, y + 3.2, 1, fill="#fff")
        out += P(f"M{mouth[0] - 7},{mouth[1]} Q{mouth[0]},{mouth[1] + 7} {mouth[0] + 7},{mouth[1] - 1}",
                 fill="none", stroke=PF["mouth"], stroke_width=3.2, stroke_linecap="round")
    elif state == "eat":
        for x, y in (le, re):
            out += E(x, y, 6.2, 8.4, fill=PF["eye"]) + C(x + 2.2, y - 3.2, 2.5, fill="#fff") + C(x - 1.8, y + 3.4, 1.1, fill="#fff")
        out += E(mouth[0], mouth[1] + 3, 6.5, 7.5, fill=PF["mouth"])
        out += E(mouth[0], mouth[1] + 7, 4, 2.6, fill=PF["tongue"])
    elif state == "happy":
        for x, y in (le, re):
            out += P(f"M{x - 6.5},{y + 2.5} Q{x},{y - 8} {x + 6.5},{y + 2.5}", fill="none", stroke=PF["eye"],
                     stroke_width=3.6, stroke_linecap="round")
        m = f"M{mouth[0] - 9},{mouth[1] - 2} Q{mouth[0]},{mouth[1]} {mouth[0] + 9},{mouth[1] - 3} Q{mouth[0] + 6},{mouth[1] + 10} {mouth[0]},{mouth[1] + 10} Q{mouth[0] - 7},{mouth[1] + 9} {mouth[0] - 9},{mouth[1] - 2}Z"
        out += P(m, fill=PF["mouth"], stroke=PF["mouth"], stroke_width=1, stroke_linejoin="round")
        out += E(mouth[0], mouth[1] + 6.5, 4.5, 2.4, fill=PF["tongue"])
    elif state == "sleep":
        for x, y in (le, re):
            out += P(f"M{x - 6.5},{y} Q{x},{y + 6.5} {x + 6.5},{y}", fill="none", stroke=PF["eye"],
                     stroke_width=3.4, stroke_linecap="round")
        out += E(mouth[0], mouth[1] + 2, 3, 2.2, fill=PF["mouth"])
        # 'z' puffs drawn as shapes (no text)
        for x, y, s in ((134, 48, 11), (148, 30, 7.5)):
            d = f"M{x},{y} h{s} l{-s},{s} h{s}"
            out += P(d, fill="none", stroke=PF["ol"], stroke_width=s * 0.5 + 3.2, stroke_linecap="round", stroke_linejoin="round")
            out += P(d, fill="none", stroke="#ffffff", stroke_width=s * 0.5, stroke_linecap="round", stroke_linejoin="round")
    out += nest(glow=(state == "eat"))
    if state == "eat":
        out += sparkle(30, 6, 5, "#ffe066") + sparkle(132, 4, 4, "#ffe066")
    if state == "happy":
        out += sparkle(150, 52, 6, "#ffe066") + sparkle(8, 50, 4.5, "#ffe066")
    return svg(160, 220, out, defs)


# ---------------------------------------------------------------- Eggs ----
EGG_C = (50, 52)


def egg_points(cx=50, cy=52, hw=31, hh=41, n=72):
    raw = []
    for i in range(n):
        t = 2 * math.pi * i / n
        y = -math.cos(t)
        x = math.sin(t) * (1 + 0.16 * y) * math.sqrt(1 - 0.06 * (1 - y))  # narrower top, round base
        raw.append((x, y))
    mx = max(abs(x) for x, _ in raw)
    return [(cx + hw * x / mx, cy + hh * y) for x, y in raw]


def egg_d():
    p = egg_points()
    return "M" + " L".join(f"{f(x)},{f(y)}" for x, y in p) + "Z"


def star_pts(cx, cy, R, r, n=5, rot=-90):
    p = []
    for k in range(n * 2):
        a = math.radians(rot + k * 180 / n)
        rr = R if k % 2 == 0 else r
        p.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    return p


def hex_pts(cx, cy, r, rot=0):
    return [(cx + r * math.cos(math.radians(rot + 60 * k)), cy + r * math.sin(math.radians(rot + 60 * k))) for k in range(6)]


def drop_d(cx, cy, s):
    return (f"M{f(cx)},{f(cy - 1.3 * s)} C{f(cx + 0.35 * s)},{f(cy - 0.6 * s)} {f(cx + s)},{f(cy - 0.1 * s)} "
            f"{f(cx + s)},{f(cy + 0.4 * s)} A{f(s)},{f(s)} 0 0 1 {f(cx - s)},{f(cy + 0.4 * s)} "
            f"C{f(cx - s)},{f(cy - 0.1 * s)} {f(cx - 0.35 * s)},{f(cy - 0.6 * s)} {f(cx)},{f(cy - 1.3 * s)}Z")


def clover_d(cx, cy, s):
    out = ""
    for a in (-90, 30, 150):
        x, y = polar((cx, cy), a, s * 0.62)
        out += C(x, y, s * 0.55)
    return out


def moon_d(cx, cy, r):
    # crescent: outer circle minus offset circle, via two arcs
    k = 0.78
    top = (cx + r * 0.15, cy - r * 0.99)
    bot = (cx + r * 0.15, cy + r * 0.99)
    return (f"M{f(top[0])},{f(top[1])} A{f(r)},{f(r)} 0 1 0 {f(bot[0])},{f(bot[1])} "
            f"A{f(r * k)},{f(r * k)} 0 1 1 {f(top[0])},{f(top[1])}Z")


# kind: (base, shade, outline, motif colour, motif outline-or-None)
EGGS = {
    "heart":    ("#ec4852", "#c63240", "#8e1f2c", "#fff1e8", None),
    "drop":     ("#5b9cf0", "#4580dc", "#1f4a96", "#ffffff", "#2a5cb0"),
    "square":   ("#43b35e", "#2f9449", "#1d5f2e", "#f4ffe8", None),
    "star":     ("#ffd43f", "#f0b42a", "#a8740e", "#e8711c", None),
    "diamond":  ("#8c55d6", "#7140b8", "#45237d", "#fff0ff", None),
    "hexagon":  ("#ff9a3c", "#ec7d22", "#a04e0e", "#ffe6b8", "#b85d12"),
    "round":    ("#ff90c4", "#f070aa", "#b03c75", "#ffffff", None),
    "triangle": ("#1ea89e", "#13897f", "#0b5852", "#e6fffb", None),
    "moon":     ("#fff2a6", "#f2dc78", "#b09a2e", "#4b4aa8", None),
    "clover":   ("#b2e04a", "#96c834", "#5c8a12", "#2f7d2a", None),
    "octagon":  ("#b5732f", "#97591e", "#5e3510", "#ffe2b0", "#6a3c12"),
    "bolt":     ("#5fd8f2", "#3fbcdc", "#1d6f88", "#ffe23d", "#1f3f86"),
}
SW_E = 3.0   # half-width -> 6 u total; eggs drawn 64 px -> ~3.8 px


def egg_motif(kind, mc, mo):
    o = ""
    if kind == "heart":
        for x, y, s, r in ((50, 56, 13, 0), (38, 28, 5, -15), (64, 30, 4, 15), (30, 80, 4.5, -10), (70, 82, 5, 12)):
            o += P(heart_d(x, y, s), fill=mc, transform=f"rotate({r} {x} {y})")
    elif kind == "drop":
        for x, y, s in ((40, 34, 6), (62, 50, 8.5), (36, 66, 7), (60, 80, 6)):
            o += P(drop_d(x, y, s), fill=mc, stroke=mo, stroke_width=1.6)
    elif kind == "square":
        band = ""
        s = 9
        for row in range(3):
            for col in range(-1, 10):
                if (row + col) % 2 == 0:
                    band += f'<rect x="{col * s + 5}" y="{43 + row * s}" width="{s}" height="{s}" fill="{mc}"/>'
        o += band
        o += P("M10,43 H90 M10,70 H90", stroke="#1d5f2e", stroke_width=2.4, fill="none")
        o += f'<rect x="30" y="20" width="9" height="9" rx="1.5" fill="{mc}" transform="rotate(10 34 24)"/>'
        o += f'<rect x="60" y="82" width="8" height="8" rx="1.5" fill="{mc}"/>'
    elif kind == "star":
        o += PG(star_pts(50, 54, 17, 7.5), fill=mc, stroke="#b8520c", stroke_width=2.2, stroke_linejoin="round")
        for x, y, R in ((40, 28, 6.5), (68, 34, 5), (32, 76, 5.5), (68, 80, 6)):
            o += PG(star_pts(x, y, R, R * 0.45), fill=mc, stroke_linejoin="round")
    elif kind == "diamond":
        o += f'<rect x="10" y="44" width="80" height="20" fill="#5e2fa0"/>'
        for x in range(14, 92, 14):
            o += PG([(x, 46), (x + 6.5, 54), (x, 62), (x - 6.5, 54)], fill=mc)
        for y in (44, 64):
            o += P(f"M10,{y} H90", stroke=mc, stroke_width=1.8)
        o += PG([(50, 22), (55, 29), (50, 36), (45, 29)], fill=mc)
        o += PG([(50, 74), (55, 81), (50, 88), (45, 81)], fill=mc)
    elif kind == "hexagon":
        # dark outlined honeycomb (QA: filled light hexes read like polka dots in greyscale)
        r = 10.5
        for row in range(-1, 7):
            for col in range(-1, 6):
                cx = 10 + col * r * 1.5 * 2 + (row % 2) * r * 1.5
                cy = 8 + row * r * 0.866 * 2
                o += PG(hex_pts(cx, cy, r * 0.78), fill="none", stroke="#8a3f08", stroke_width=3.2)
    elif kind == "round":
        for x, y, r in ((40, 28, 4.5), (58, 24, 3), (34, 46, 5.5), (56, 42, 6.5), (74, 50, 4.5), (44, 64, 6.5),
                        (66, 68, 5.5), (32, 78, 4), (52, 84, 5), (74, 82, 3.5), (48, 52, 2.5)):
            o += C(x, y, r, fill=mc)
    elif kind == "triangle":
        zig = "M8,46 " + " ".join(f"L{8 + 8 * (i + 1)},{38 if i % 2 == 0 else 46}" for i in range(11))
        zig2 = "M8,66 " + " ".join(f"L{8 + 8 * (i + 1)},{58 if i % 2 == 0 else 66}" for i in range(11))
        o += P(zig + " L96,58 " + " ".join(f"L{96 - 8 * (i + 1)},{50 if i % 2 == 0 else 58}" for i in range(11)) + "Z",
               fill=mc)
        o += P(zig2, fill="none", stroke=mc, stroke_width=4, stroke_linejoin="round")
        o += P(zig2.replace("M8,66", "M8,80").replace(",66", ",80").replace(",58", ",72"), fill="none", stroke=mc,
               stroke_width=3, stroke_linejoin="round")
        o += PG([(50, 20), (57, 31), (43, 31)], fill=mc, stroke=mc, stroke_width=2, stroke_linejoin="round")
    elif kind == "moon":
        o += P(moon_d(48, 54, 17), fill=mc, transform="rotate(-20 48 54)")
        for x, y, s in ((66, 34, 4.5), (68, 74, 3.5), (34, 32, 3)):
            o += PG(star_pts(x, y, s, s * 0.45, 4, -90), fill=mc, stroke=mc, stroke_width=1, stroke_linejoin="round")
    elif kind == "clover":
        o += G(clover_d(50, 52, 14), fill=mc)
        o += P("M50,56 Q52,70 46,78", fill="none", stroke=mc, stroke_width=3.6, stroke_linecap="round")
        for x, y in ((34, 28), (70, 76), (68, 28)):
            o += G(clover_d(x, y, 5.5), fill=mc)
        o += C(50, 52, 2.4, fill="#e8ffb8")
    elif kind == "octagon":
        for x, y, r in ((36, 26, 3), (56, 22, 2.2), (66, 36, 3.6), (30, 44, 2.6), (48, 40, 4.2), (72, 54, 2.6),
                        (40, 58, 3.4), (58, 64, 4.4), (28, 70, 2.4), (74, 74, 3.4), (44, 80, 3.6), (60, 88, 2.4),
                        (64, 48, 1.8), (36, 92, 1.8)):
            o += C(x, y, r, fill=mc)
        for x, y, r in ((44, 30, 1.8), (58, 38, 1.4), (28, 58, 1.6), (50, 70, 2), (68, 82, 1.6), (78, 62, 1.6)):
            o += C(x, y, r, fill=mo)
    elif kind == "bolt":
        b = [(56, 20), (34, 56), (48, 56), (40, 88), (68, 46), (53, 46), (62, 20)]
        o += PG(b, fill=mc, stroke=mo, stroke_width=4, stroke_linejoin="round")
        o += C(30, 32, 2.5, fill="#ffffff") + C(72, 70, 2, fill="#ffffff") + C(26, 72, 1.6, fill="#ffffff")
    return o


def egg(kind, uid=None):
    uid = uid or "e" + kind
    base, sh, ol, mc, mo = EGGS[kind]
    d = egg_d()
    defs = f'<clipPath id="{uid}c"><path d="{d}"/></clipPath>'
    body = P(d, fill=base, stroke=ol, stroke_width=SW_E * 2, stroke_linejoin="round")
    # one-step shade on the lower right + one shine highlight
    shade = (f'<path d="M84,24 C98,52 88,96 50,95 C22,95 12,80 14,70 C26,88 70,92 84,24Z" '
             f'fill="{sh}" opacity="0.85"/>')
    hi = E(36, 30, 6, 10, fill="#ffffff", opacity=0.85, transform="rotate(28 36 30)")
    hi += C(29, 45, 2.4, fill="#ffffff", opacity=0.85)
    body += G(egg_motif(kind, mc, mo) + shade + hi, clip_path=f"url(#{uid}c)")
    body += P(d, fill="none", stroke=ol, stroke_width=SW_E * 2, stroke_linejoin="round")
    return body, defs


# ------------------------------------------------------ emblem/shield/icon --
def card_emblem():
    # golden egg peeking over a cream cloud; ~0.55 x card width
    e = egg_points(32, 22, 12, 16)
    ed = "M" + " L".join(f"{f(x)},{f(y)}" for x, y in e) + "Z"
    out = P(ed, fill="#ffd34d", stroke="#a8740e", stroke_width=3.4, stroke_linejoin="round")
    out += '<clipPath id="cee"><path d="' + ed + '"/></clipPath>'
    out += G(P("M44,14 C48,30 42,42 30,42 L46,42Z", fill="#f0b42a") +
             E(27, 13, 2.6, 4.4, fill="#fff8d8", transform="rotate(25 27 13)") +
             P("M18,24 l4,-4 4,4 4,-4 4,4 4,-4 4,4 4,-4 4,4", fill="none", stroke="#e8711c", stroke_width=2.2,
               stroke_linejoin="round"), clip_path="url(#cee)")
    puffs = [(18, 45, 10), (32, 41, 12), (46, 45, 10), (10, 51, 6.5), (54, 51, 6.5)]
    shapes = [lambda c=c, **k: C(c[0], c[1], c[2], **k) for c in puffs]
    shapes.append(lambda **k: f'<rect x="8" y="45" width="48" height="12" rx="6" {attrs(k)}/>')
    out += blob(shapes, "#fff6e4", "#b98a55", 1.8)
    out += '<clipPath id="cec">' + "".join(s() for s in shapes) + "</clipPath>"
    out += G(E(32, 62, 30, 8, fill="#f3dfbe") + E(24, 36, 5, 2.6, fill="#ffffff", transform="rotate(-20 24 36)"),
             clip_path="url(#cec)")
    out += sparkle(10, 20, 4.5, "#ffe9a8") + sparkle(54, 16, 3.5, "#ffe9a8")
    return svg(64, 64, out)


def shield():
    defs = ('<radialGradient id="shf" cx="0.5" cy="0.5" r="0.5">'
            '<stop offset="0.62" stop-color="#ffffff" stop-opacity="0"/>'
            '<stop offset="0.9" stop-color="#e9f4ff" stop-opacity="0.22"/>'
            '<stop offset="1" stop-color="#d6ecff" stop-opacity="0.42"/></radialGradient>'
            '<linearGradient id="shr" x1="0" y1="0" x2="1" y2="1">'
            '<stop offset="0" stop-color="#ff9ccf"/><stop offset="0.35" stop-color="#ffd860"/>'
            '<stop offset="0.65" stop-color="#7ef0c0"/><stop offset="1" stop-color="#7cc4ff"/></linearGradient>')
    out = C(60, 60, 54, fill="url(#shf)")
    out += C(60, 60, 54, fill="none", stroke="#ffffff", stroke_width=5, opacity=0.35)
    out += C(60, 60, 54, fill="none", stroke="url(#shr)", stroke_width=3.2, opacity=0.95)
    out += C(60, 60, 50.5, fill="none", stroke="url(#shr)", stroke_width=1.2, opacity=0.45)
    out += P("M22,42 A42,42 0 0 1 48,17", fill="none", stroke="#ffffff", stroke_width=6, stroke_linecap="round",
             opacity=0.9)
    out += C(27, 56, 3.2, fill="#ffffff", opacity=0.9)
    out += P("M86,96 A42,42 0 0 1 72,102", fill="none", stroke="#ffffff", stroke_width=3, stroke_linecap="round",
             opacity=0.55)
    return svg(120, 120, out, defs)


def icon():
    defs = ""
    out = C(128, 128, 120, fill="#a9d6ff", stroke="#5f8fd0", stroke_width=10)
    out += '<clipPath id="ibg"><circle cx="128" cy="128" r="115"/></clipPath>'
    cloud = [(60, 210, 44), (120, 196, 50), (186, 206, 44), (232, 190, 30), (20, 190, 28)]
    cl = blob([lambda c=c, **k: C(c[0], c[1], c[2], **k) for c in cloud], "#fff8fb", "#a090c8", 3.5)
    out += G(sparkle(206, 52, 10, "#ffffff", 0.9) + sparkle(46, 70, 7, "#ffffff", 0.8) + cl,
             clip_path="url(#ibg)")
    # egg on the right (star egg)
    # Sora's head (from the dragon geometry), big on the left
    h, c = head("happy", "ic")
    defs += c
    out += G(h, transform="translate(-66 46) scale(2.3)")
    eb, ed = egg("star", "ie")
    defs += ed
    out += G(eb, transform="translate(165 118) scale(0.75)")
    return svg(256, 256, out, defs)


def main():
    os.makedirs(OUT, exist_ok=True)
    write("dragon_0.svg", dragon("fly0"))
    write("dragon_1.svg", dragon("fly1"))
    write("dragon_happy.svg", dragon("happy"))
    write("dragon_oops.svg", dragon("oops"))
    write("dragon_sleep.svg", dragon_sleep())
    for st in ("idle", "eat", "happy", "sleep"):
        write(f"puffle_{st}.svg", puffle(st))
    for k in EGGS:
        b, d = egg(k)
        write(f"egg_{k}.svg", svg(100, 100, b, d))
    write("card_emblem.svg", card_emblem())
    write("shield.svg", shield())
    write("icon.svg", icon())
    print("wrote", OUT)


if __name__ == "__main__":
    main()
