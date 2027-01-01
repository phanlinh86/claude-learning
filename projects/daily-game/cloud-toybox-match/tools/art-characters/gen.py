#!/usr/bin/env python3
"""Character art generator for Nimbi's Toybox Tunes (toy-chest memory match).

Writes every character / note / emblem / icon SVG into game/assets/default/.
100 % original, hand-written geometry. Python 3 stdlib only.

    python3 tools/art-characters/gen.py

Contract (docs/DESIGN.md, section 4):
  nimbi_*.svg    viewBox 0 0 120 110, body centre (60,62) in all five poses (identical body
                 geometry), faces right, bottom line y~100
  tinka_*.svg    viewBox 0 0 160 180, bottom-centre (80,180), lid mouth centre (80,47),
                 identical box geometry in all four states, wind-up key on the right
  note_*.svg     viewBox 0 0 100 100, centre (50,54), chunky music note ~66 tall,
                 12 kinds distinct by colour, motif and glyph (crotchet/quaver/beamed/semiquaver)
  card_emblem    0 0 64 64 (golden wind-up key crossing a white note), icon 0 0 256 256

Style: ~4 px outline at drawn size (a darker shade of the fill, never black), round joins,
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


def R(x, y, w, h, rx=0, **kw):
    return f'<rect x="{f(x)}" y="{f(y)}" width="{f(w)}" height="{f(h)}" rx="{f(rx)}" {attrs(kw)}/>'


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
    Each shape is a callable taking svg attributes."""
    o = "".join(s(fill=ol, stroke=ol, stroke_width=sw * 2, stroke_linejoin="round") for s in shapes)
    return o + "".join(s(fill=fill) for s in shapes)


def clip_of(uid, shapes):
    return f'<clipPath id="{uid}">' + "".join(s() for s in shapes) + "</clipPath>"


def line(d, w, col, **kw):
    return P(d, fill="none", stroke=col, stroke_width=w, stroke_linecap="round", stroke_linejoin="round", **kw)


def stroke2(d, w, fill, ol, sw):
    """A thick rounded stroke with an outline (stem / key shaft)."""
    return line(d, w + 2 * sw, ol) + line(d, w, fill)


def polar(c, deg, r):
    a = math.radians(deg)
    return (c[0] + r * math.cos(a), c[1] + r * math.sin(a))


def heart_d(cx, cy, s):
    return (f"M{f(cx)},{f(cy + 0.95 * s)} "
            f"C{f(cx - 1.35 * s)},{f(cy + 0.05 * s)} {f(cx - 0.8 * s)},{f(cy - 1.05 * s)} {f(cx)},{f(cy - 0.38 * s)} "
            f"C{f(cx + 0.8 * s)},{f(cy - 1.05 * s)} {f(cx + 1.35 * s)},{f(cy + 0.05 * s)} {f(cx)},{f(cy + 0.95 * s)}Z")


def star_pts(cx, cy, Ro, ri, n=5, rot=-90):
    p = []
    for k in range(n * 2):
        a = math.radians(rot + k * 180 / n)
        rr = Ro if k % 2 == 0 else ri
        p.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    return p


def ngon(cx, cy, r, n, rot=0):
    return [(cx + r * math.cos(math.radians(rot + 360 / n * k)), cy + r * math.sin(math.radians(rot + 360 / n * k)))
            for k in range(n)]


def drop_d(cx, cy, s):
    return (f"M{f(cx)},{f(cy - 1.3 * s)} C{f(cx + 0.35 * s)},{f(cy - 0.6 * s)} {f(cx + s)},{f(cy - 0.1 * s)} "
            f"{f(cx + s)},{f(cy + 0.4 * s)} A{f(s)},{f(s)} 0 0 1 {f(cx - s)},{f(cy + 0.4 * s)} "
            f"C{f(cx - s)},{f(cy - 0.1 * s)} {f(cx - 0.35 * s)},{f(cy - 0.6 * s)} {f(cx)},{f(cy - 1.3 * s)}Z")


def moon_d(cx, cy, r):
    k = 0.78
    top = (cx + r * 0.15, cy - r * 0.99)
    bot = (cx + r * 0.15, cy + r * 0.99)
    return (f"M{f(top[0])},{f(top[1])} A{f(r)},{f(r)} 0 1 0 {f(bot[0])},{f(bot[1])} "
            f"A{f(r * k)},{f(r * k)} 0 1 1 {f(top[0])},{f(top[1])}Z")


def sparkle(x, y, s, col="#ffe066", ol="#c9952a"):
    p = []
    for k in range(8):
        a = -math.pi / 2 + k * math.pi / 4
        r = s if k % 2 == 0 else s * 0.32
        p.append((x + r * math.cos(a), y + r * math.sin(a)))
    return PG(p, fill=col, stroke=ol, stroke_width=1.6, stroke_linejoin="round")


def zzz(x, y, s, ol, fill="#ffffff"):
    d = f"M{f(x)},{f(y)} h{f(s)} l{f(-s)},{f(s)} h{f(s)}"
    return line(d, s * 0.42 + 3, ol) + line(d, s * 0.42, fill)


# ---------------------------------------------------------------- Nimbi ----
# puffy white cloud sprite, drawn 84x77 from 120x110 -> 0.7 px/unit; 4 px outline = 5.7 u.
NB = dict(body="#ffffff", sh="#dfe6f7", ol="#8d9bc4", eye="#26305c", cheek="#ffb3c7",
          mouth="#3b4a7a", tongue="#ff8fab", star="#ffd84a", star_ol="#c9952a",
          cap="#a88be0", cap_ol="#6a52a8", cap_sh="#8c6fcc")
SW_N = 2.85
# identical body geometry for every pose; bbox x 11..111, y 15..98 (bottom line ~100 with outline)
NIMBI_BUMPS = [(27, 64, 16), (40, 46, 18), (61, 37, 21), (83, 44, 18), (97, 62, 15)]
NIMBI_BASE = (60, 76, 43, 22)


def nimbi_shapes():
    s = [lambda **kw: E(*NIMBI_BASE, **kw)]
    for (x, y, r) in NIMBI_BUMPS:
        s.append(lambda x=x, y=y, r=r, **kw: C(x, y, r, **kw))
    return s


def nimbi_body(uid):
    """Returns (svg, defs): outlined cloud + one-step shadow + bump seams."""
    shapes = nimbi_shapes()
    defs = clip_of(uid + "b", shapes)
    g = blob(shapes, NB["body"], NB["ol"], SW_N)
    shade = (E(64, 106, 56, 20, fill=NB["sh"])
             + C(106, 70, 13, fill=NB["sh"])
             + line("M24,52 C30,48 36,50 38,54", 2.6, NB["sh"])
             + line("M50,30 C54,25 60,24 64,26", 2.6, NB["sh"]))
    g += G(shade, clip_path=f"url(#{uid}b)")
    # highlight: a soft white gleam on the lower shade edge (keeps the cloud bright)
    g += E(44, 88, 10, 3, fill="#ffffff", transform="rotate(-6 44 88)")
    return g, defs


def nimbi_arm(cx, cy, rot, rx=9.5, ry=6.5):
    return [lambda **kw: E(cx, cy, rx, ry, transform=f"rotate({rot} {cx} {cy})", **kw)]


def star_clip():
    s = star_pts(86, 25, 9, 4.2, rot=-100)
    return (PG(s, fill=NB["star"], stroke=NB["star_ol"], stroke_width=3, stroke_linejoin="round")
            + C(84, 23, 1.8, fill="#fff6c8"))


def nimbi_eyes(kind):
    ex = ((71, 60), (91, 59))
    o = ""
    for (x, y) in ex:
        if kind == "open":
            o += E(x, y, 6.2, 8, fill=NB["eye"])
            o += C(x - 1.8, y - 3, 2.6, fill="#ffffff") + C(x + 2, y + 3, 1.2, fill="#ffffff")
        elif kind == "wide":  # hop: big, sparkly
            o += E(x, y, 6.8, 8.6, fill=NB["eye"])
            o += C(x - 2, y - 3.2, 3, fill="#ffffff") + C(x + 2.3, y + 3, 1.5, fill="#ffffff")
        elif kind == "round":  # oops: white round eyes, little pupils
            o += C(x, y, 7.2, fill="#ffffff", stroke=NB["eye"], stroke_width=2.2)
            o += C(x + 0.8, y + 0.5, 3.6, fill=NB["eye"]) + C(x - 0.2, y - 1, 1.2, fill="#ffffff")
        elif kind == "happy":  # ^^
            o += line(f"M{x - 6},{y + 2} Q{x},{y - 7} {x + 6},{y + 2}", 3.2, NB["eye"])
        elif kind == "closed":  # sleeping: soft curved lids with lashes
            o += line(f"M{x - 6},{y} Q{x},{y + 5.5} {x + 6},{y}", 3, NB["eye"])
            o += line(f"M{x - 5},{y + 2} l-2.2,2.2", 1.8, NB["eye"])
    return o


def nimbi_cheeks(a=1.0):
    return (E(60, 72, 6.5, 3.8, fill=NB["cheek"], opacity=a)
            + E(102, 70.5, 5.5, 3.6, fill=NB["cheek"], opacity=a))


def nimbi_mouth(kind):
    if kind == "smile":
        return line("M76,69.5 Q81.5,75 87,69.5", 2.5, NB["mouth"])
    if kind == "open":
        return (P("M75,68.5 Q81.5,81 88,68.5 Z", fill=NB["mouth"], stroke=NB["mouth"], stroke_width=2, stroke_linejoin="round")
                + E(81.5, 74.5, 3.6, 2.2, fill=NB["tongue"]))
    if kind == "hop":
        return E(81.5, 72, 3.6, 3.2, fill=NB["mouth"]) + E(81.5, 73.6, 2.2, 1.3, fill=NB["tongue"])
    if kind == "o":
        return E(82, 73, 3, 3.6, fill=NB["mouth"]) + E(82, 74.5, 1.7, 1.2, fill=NB["tongue"])
    if kind == "sleep":
        return E(82, 72, 2.2, 1.8, fill=NB["mouth"])
    return ""


def nightcap():
    # a droopy lilac cap sitting on the big top bump, tip falling back (left) with a pompom
    d = "M46,30 C48,14 62,8 74,12 C82,15 86,22 84,31 C72,25 58,25 46,30Z"
    tip = "M50,22 C40,14 28,14 20,22 C30,20 38,22 46,28Z"
    o = P(tip, fill=NB["cap"], stroke=NB["cap_ol"], stroke_width=3, stroke_linejoin="round")
    o += P(d, fill=NB["cap"], stroke=NB["cap_ol"], stroke_width=3, stroke_linejoin="round")
    o += P("M62,13 C72,11 80,16 82,26 C76,24 72,22 66,22Z", fill=NB["cap_sh"])
    o += P("M44,31 C56,24 74,24 86,31", fill="none", stroke=NB["cap_ol"], stroke_width=8.5, stroke_linecap="round")
    o += P("M44,31 C56,24 74,24 86,31", fill="none", stroke="#ffffff", stroke_width=5, stroke_linecap="round")
    o += C(19, 23, 5.5, fill="#ffffff", stroke=NB["cap_ol"], stroke_width=2.6)
    return o


def nimbi(pose, uid=None, bare=False):
    uid = uid or f"n{pose}"
    defs = ""
    back, front = "", ""
    ol, sw = NB["ol"], SW_N
    if pose == "sit":
        back += blob(nimbi_arm(20, 82, 25) + nimbi_arm(103, 84, -25), NB["body"], ol, sw)
    elif pose == "hop":
        # wind-swirl tail puff behind-down (left)
        back += blob([lambda **kw: C(15, 95, 7.5, **kw)], NB["body"], ol, 2.4)
        back += blob([lambda **kw: C(6.5, 102, 4.2, **kw)], NB["body"], ol, 2.2)
        back += blob(nimbi_arm(14, 50, -40) + nimbi_arm(106, 45, 40), NB["body"], ol, sw)
    elif pose == "happy":
        back += blob(nimbi_arm(17, 36, -62) + nimbi_arm(104, 30, 62), NB["body"], ol, sw)
    elif pose == "oops":
        back += blob(nimbi_arm(20, 82, 25), NB["body"], ol, sw)
    elif pose == "sleep":
        back += blob(nimbi_arm(22, 88, 10, 9, 5.5) + nimbi_arm(100, 90, -10, 9, 5.5), NB["body"], ol, sw)
    body, d = nimbi_body(uid)
    defs += d
    face = ""
    if pose == "sit":
        face = nimbi_eyes("open") + nimbi_cheeks() + nimbi_mouth("smile")
    elif pose == "hop":
        face = nimbi_eyes("wide") + nimbi_cheeks() + nimbi_mouth("hop")
        front += line("M30,99 C20,106 9,96 17,89", 2.4, ol)
    elif pose == "happy":
        face = nimbi_eyes("happy") + nimbi_cheeks() + nimbi_mouth("open")
        front += sparkle(9, 18, 7) + sparkle(114, 14, 5.5) + sparkle(112, 98, 4.5)
    elif pose == "oops":
        face = nimbi_eyes("round") + nimbi_cheeks() + nimbi_mouth("o")
        # one little hand raised to the cheek (drawn over the body)
        front += blob(nimbi_arm(106, 69, -70, 8, 6.2), NB["body"], ol, 2.4)
        front += line("M103,66 l5,-1.5", 1.6, NB["sh"])
    elif pose == "sleep":
        face = nimbi_eyes("closed") + nimbi_cheeks(0.8) + nimbi_mouth("sleep")
    if pose == "sleep":
        front += nightcap() + zzz(99, 8, 7, ol) + zzz(110, 0.5, 4.5, ol)
    else:
        front += star_clip()
    g = back + body + face + front
    if bare:
        return g, defs
    return svg(120, 110, g, defs)


# ---------------------------------------------------------------- Tinka ----
# wind-up music box, drawn 128x144 from 160x180 -> 0.8 px/unit; 4 px outline = 5 u.
TK = dict(wood="#e3a95c", sh="#b97b3a", ol="#7a4a22", top="#f0c07e", hi="#f7d7a3",
          brass="#f2c94c", brass_sh="#d4a62c", brass_ol="#9a6f16", velvet="#d9546a", velvet_sh="#b43a52",
          mouth="#6b2a35", eye="#4a2812", cheek="#ff9fb0", glow="#ffd76a", glow_hi="#fff3b8")
SW_T = 2.5
BOX = (22, 58, 116, 106, 11)            # x, y, w, h, rx -> x 22..138, y 58..164
TOPFACE = [(22, 60), (138, 60), (131, 36), (29, 36)]
OPENING = [(37, 40), (123, 40), (126.5, 54), (33.5, 54)]   # centre (80,47) = BASKET


def tinka_lid(state):
    """Lid hinged at the back. Returns svg drawn behind the box (open) or in front (closed)."""
    ol = TK["ol"]
    if state == "sleep":
        return ""
    top = {"idle": 26, "happy": 10, "eat": 4}[state]
    spread = {"idle": 6, "happy": 9, "eat": 11}[state]
    outer = [(29, 40), (131, 40), (131 + spread, top), (29 - spread, top)]
    o = PG(outer, fill=TK["wood"], stroke=ol, stroke_width=SW_T * 2, stroke_linejoin="round")
    # velvet lining on the lid's inner face
    h = 40 - top
    inner = [(36, 38), (124, 38), (124 + spread * 0.8, top + h * 0.2), (36 - spread * 0.8, top + h * 0.2)]
    o += PG(inner, fill=TK["velvet"], stroke=TK["velvet_sh"], stroke_width=2, stroke_linejoin="round")
    o += PG([(36, 38), (124, 38), (124 + spread * 0.3, 38 - h * 0.25), (36 - spread * 0.3, 38 - h * 0.25)], fill=TK["velvet_sh"])
    return o


def tinka_closed_lid():
    ol = TK["ol"]
    o = R(16, 32, 128, 30, 9, fill=TK["wood"], stroke=ol, stroke_width=SW_T * 2, stroke_linejoin="round")
    o += R(19, 50, 122, 9, 4, fill=TK["sh"])
    o += R(28, 36, 86, 4.5, 2.2, fill=TK["hi"])
    # little brass clasp
    o += R(73, 52, 14, 13, 3, fill=TK["brass"], stroke=TK["brass_ol"], stroke_width=2.4)
    o += C(80, 58.5, 2.2, fill=TK["brass_ol"])
    return o


def tinka_feet(kicked):
    o = ""
    for (x, s) in ((46, -1), (114, 1)):
        if kicked:
            cx, cy, rot = x + s * 9, 168, s * -24
        else:
            cx, cy, rot = x, 171.5, 0
        o += E(cx, cy, 12, 6, fill=TK["brass"], stroke=TK["brass_ol"], stroke_width=SW_T * 2, transform=f"rotate({rot} {cx} {cy})")
        o += E(cx, cy + 2, 9, 2.2, fill=TK["brass_sh"], transform=f"rotate({rot} {cx} {cy})")
    if kicked:
        o += line("M18,160 l-7,-4", 2.6, TK["ol"]) + line("M16,168 l-8,0", 2.6, TK["ol"]) \
            + line("M142,160 l7,-4", 2.6, TK["ol"]) + line("M144,168 l8,0", 2.6, TK["ol"])
    return o


def tinka_key():
    bo, b, bs = TK["brass_ol"], TK["brass"], TK["brass_sh"]
    o = R(134, 104, 14, 9, 2, fill=b, stroke=bo, stroke_width=SW_T * 2)
    lobes = [lambda **kw: E(151.5, 95.5, 5.6, 9, **kw), lambda **kw: E(151.5, 121.5, 5.6, 9, **kw),
             lambda **kw: C(149.5, 108.5, 5.5, **kw)]
    o += blob(lobes, b, bo, SW_T)
    o += E(153, 97, 2.2, 5, fill=bs) + E(153, 123, 2.2, 5, fill=bs)
    o += C(149.5, 108.5, 2, fill=bo)
    return o


def tinka_box(uid):
    ol = TK["ol"]
    x, y, w, h, rx = BOX
    body = lambda **kw: R(x, y, w, h, rx, **kw)
    defs = clip_of(uid + "b", [body])
    o = body(fill=TK["wood"], stroke=ol, stroke_width=SW_T * 2, stroke_linejoin="round")
    shade = R(0, 146, 160, 30, 0, fill=TK["sh"]) + R(127, 0, 20, 200, 0, fill=TK["sh"])
    o += G(shade, clip_path=f"url(#{uid}b)")
    o += R(28, 63, 92, 4.5, 2.2, fill=TK["hi"])
    # carved front panel
    o += R(33, 72, 90, 64, 9, fill="none", stroke=TK["sh"], stroke_width=2.4)
    # brass band with rivets
    o += R(x, 139, w, 8, 0, fill=TK["brass"], stroke=TK["brass_ol"], stroke_width=2)
    for rxp in (36, 58, 80, 102, 124):
        o += C(rxp, 143, 1.6, fill=TK["brass_ol"])
    # brass corner plates
    for (cx, cy, sx, sy) in ((x, y, 1, 1), (x + w, y, -1, 1), (x, y + h, 1, -1), (x + w, y + h, -1, -1)):
        pth = (f"M{f(cx + sx * 2)},{f(cy + sy * 16)} L{f(cx + sx * 2)},{f(cy + sy * 8)} "
               f"Q{f(cx + sx * 2)},{f(cy + sy * 2)} {f(cx + sx * 8)},{f(cy + sy * 2)} L{f(cx + sx * 16)},{f(cy + sy * 2)} "
               f"L{f(cx + sx * 16)},{f(cy + sy * 6)} L{f(cx + sx * 6)},{f(cy + sy * 6)} L{f(cx + sx * 6)},{f(cy + sy * 16)}Z")
        o += P(pth, fill=TK["brass"], stroke=TK["brass_ol"], stroke_width=2, stroke_linejoin="round")
    return o, defs


def tinka_top(state):
    ol = TK["ol"]
    o = PG(TOPFACE, fill=TK["top"], stroke=ol, stroke_width=SW_T * 2, stroke_linejoin="round")
    if state == "eat":
        o += PG(OPENING, fill=TK["glow"], stroke=TK["sh"], stroke_width=2.2, stroke_linejoin="round")
        o += E(80, 47, 30, 4.5, fill=TK["glow_hi"])
    else:
        o += PG(OPENING, fill=TK["mouth"], stroke=TK["sh"], stroke_width=2.2, stroke_linejoin="round")
        o += PG([(37, 40), (123, 40), (124, 44.5), (36, 44.5)], fill="#4f1d27")
        # a tiny brass comb/cylinder peeking inside
        o += R(54, 48, 52, 4, 2, fill=TK["brass_sh"])
    return o


def tinka_glow():
    o = ""
    for r, a in ((46, 0.18), (34, 0.24), (22, 0.32)):
        o += E(80, 34, r, r * 0.72, fill=TK["glow"], opacity=a)
    o += sparkle(58, 20, 5, "#fff6c8", "#d9a82e") + sparkle(104, 16, 4, "#fff6c8", "#d9a82e")
    # a little note floating up
    o += E(86, 24, 4.2, 3.2, fill="#fff6c8", stroke="#d9a82e", stroke_width=1.6, transform="rotate(-20 86 24)")
    o += line("M89.5,23 L89.5,12", 2, "#d9a82e")
    return o


def tinka_face(state):
    e, o = TK["eye"], ""
    for x in (62, 98):
        if state in ("idle", "eat"):
            ry = 8.5 if state == "eat" else 7.5
            o += E(x, 98, 6.2, ry, fill=e) + C(x - 1.8, 95, 2.5, fill="#ffffff") + C(x + 2, 101.5, 1.1, fill="#ffffff")
        elif state == "happy":
            o += line(f"M{x - 6.5},{100} Q{x},{91} {x + 6.5},{100}", 3.2, e)
        else:
            o += line(f"M{x - 6.5},{97} Q{x},{103} {x + 6.5},{97}", 3, e)
    ca = {"idle": 0.8, "eat": 1, "happy": 1, "sleep": 0.6}[state]
    cc = "#ff7f9a" if state == "eat" else TK["cheek"]
    o += E(47, 112, 7.5, 4.2, fill=cc, opacity=ca) + E(113, 112, 7.5, 4.2, fill=cc, opacity=ca)
    if state == "idle":
        o += line("M70,111 Q80,120 90,111", 3, e)
    elif state == "eat":
        o += E(80, 116, 6, 5.5, fill=e) + E(80, 118.5, 3.6, 2.2, fill="#ff8fab")
    elif state == "happy":
        o += P("M68,109 Q80,127 92,109 Z", fill=e, stroke=e, stroke_width=2, stroke_linejoin="round")
        o += E(80, 117, 5, 2.6, fill="#ff8fab")
    else:
        o += line("M75,114 Q80,117 85,114", 2.6, e)
    return o


def tinka(state):
    uid = f"t{state}"
    o = tinka_feet(state == "happy")
    if state == "eat":
        o += tinka_glow()
    o += tinka_lid(state)
    box, defs = tinka_box(uid)
    o += box + tinka_key() + tinka_top(state)
    if state == "sleep":
        o += tinka_closed_lid() + zzz(112, 13, 9, TK["ol"]) + zzz(128, 4, 6, TK["ol"])
    if state == "happy":
        o += sparkle(14, 30, 6) + sparkle(150, 40, 5)
    o += tinka_face(state)
    return svg(160, 180, o, defs)


# ---------------------------------------------------------------- notes ----
# drawn <= 72 px from 100 -> 0.72 px/unit; 4 px outline = 5.6 u.
SW_NT = 2.8
# kind: (base, shade, outline, motif, glyph)   glyph C=crotchet Q=quaver B=beamed pair S=semiquaver
NOTES = {
    "heart":    ("#ef4b4b", "#c43232", "#8e1f26", "#fff4e0", "C"),
    "drop":     ("#3f7fe6", "#2d60bb", "#1d3f85", "#ffffff", "Q"),
    "square":   ("#3cb56a", "#2a8c4f", "#1b6237", "#f4ffe8", "B"),
    "star":     ("#ffcf2e", "#e8ac12", "#9a6a08", "#8a5406", "S"),
    "diamond":  ("#9b5ad9", "#7a3fb5", "#4f2380", "#ffffff", "Q"),
    "hexagon":  ("#ff8f2e", "#dc6d14", "#984408", "#fff1dc", "C"),
    "round":    ("#ff7fb6", "#e05a96", "#a3336a", "#ffffff", "B"),
    "triangle": ("#1fb5a8", "#14897f", "#0b5c55", "#e8fffb", "C"),
    "moon":     ("#fff08a", "#e6d253", "#9c8a1c", "#5e5206", "Q"),
    "clover":   ("#9fdc3a", "#7cb51f", "#4d7a0c", "#2f5a06", "C"),
    "octagon":  ("#c9822f", "#a0631c", "#6a3d0c", "#fff0d8", "B"),
    "bolt":     ("#35d0f0", "#1aa6cc", "#0f6a8a", "#0e3f66", "S"),
}
HEAD_ROT = -20


def head_geom(glyph):
    """Heads [(cx, cy, rx, ry)], stems [(x, y_top, y_bottom)], flags [path], beam polygon or None."""
    if glyph == "B":
        heads = [(29, 74, 18, 14), (68, 68, 18, 14)]
        stems = [(43.5, 24, 70), (82.5, 18, 64)]
        beam = [(39, 19), (87, 12), (87, 26), (39, 33)]
        return heads, stems, [], beam
    heads = [(39, 70, 24, 18.5)]
    stems = [(58.5, 17, 66)]
    flags = []
    if glyph == "Q":
        flags = ["M55,14 C58,28 81,30 81,50 C81,58 78,63 73,68 C75,59 75,51 68,45 C64,42 59,41 55,41Z"]
    elif glyph == "S":
        flags = ["M55,14 C58,24 79,25 79,40 C79,45 77,49 74,52 C74,45 72,41 66,38 C62,36 58,35 55,35Z",
                 "M55,30 C58,40 81,41 81,56 C81,62 78,66 74,70 C75,62 74,57 68,53 C64,51 59,50 55,50Z"]
    return heads, stems, flags, None


def note_motif(kind, hx, hy, s, mc, ol, uid, base="#ffffff"):
    """Motif painted on a note head of radius-ish s (ry). Returns svg (already clipped by caller)."""
    sw = dict(stroke=ol, stroke_width=1.6, stroke_linejoin="round")
    dark = mc.lower() not in ("#ffffff", "#fff4e0", "#f4ffe8", "#fff1dc", "#e8fffb", "#fff0d8")
    if dark:
        sw = {}
    if kind == "heart":
        return P(heart_d(hx, hy + 1, s * 0.62), fill=mc, **sw)
    if kind == "drop":
        return P(drop_d(hx, hy + 1, s * 0.48), fill=mc, **sw)
    if kind == "square":
        o, q = "", s * 0.56
        for i in range(-3, 4):
            for j in range(-3, 4):
                if (i + j) % 2 == 0:
                    o += R(hx + i * q - q / 2, hy + j * q - q / 2, q, q, 0, fill=mc)
        return o
    if kind == "star":
        return PG(star_pts(hx, hy + 1, s * 0.78, s * 0.34), fill=mc)
    if kind == "diamond":
        return PG([(hx, hy - s * 0.72), (hx + s * 0.55, hy), (hx, hy + s * 0.72), (hx - s * 0.55, hy)], fill=mc, **sw)
    if kind == "hexagon":
        o, r = "", s * 0.36
        dx, dy = r * 1.75, r * 1.52
        for (i, j) in ((0, 0), (-1, 0), (1, 0), (-0.5, -1), (0.5, -1), (-0.5, 1), (0.5, 1)):
            o += PG(ngon(hx + i * dx, hy + j * dy, r * 0.82, 6, 30), fill=mc)
        return o
    if kind == "round":
        o = ""
        for (i, j, r) in ((0, 0, 0.3), (-0.9, -0.45, 0.2), (0.85, -0.5, 0.22), (-0.75, 0.6, 0.22), (0.8, 0.62, 0.18),
                          (0, -0.95, 0.16), (0.05, 0.95, 0.15), (-1.35, 0.15, 0.15), (1.4, 0.1, 0.16)):
            o += C(hx + i * s, hy + j * s, r * s, fill=mc)
        return o
    if kind == "triangle":
        o = ""
        for yy in (-0.45, 0.4):
            dpts = []
            for k in range(-4, 5):
                dpts.append((hx + k * s * 0.42, hy + yy * s + (-0.22 if k % 2 == 0 else 0.22) * s))
            o += P("M" + " L".join(f"{f(a)},{f(b)}" for a, b in dpts), fill="none", stroke=mc, stroke_width=s * 0.24,
                   stroke_linejoin="round", stroke_linecap="round")
        return o
    if kind == "moon":
        # bold crescent: a dark disc bitten by a disc of the note colour
        return C(hx - 1, hy + 1, s * 0.7, fill=mc) + C(hx + s * 0.34, hy - s * 0.2, s * 0.58, fill=base)
    if kind == "clover":
        o = ""
        for a in (-90, 30, 150):
            x, y = polar((hx, hy + 1), a, s * 0.36)
            o += C(x, y, s * 0.34, fill=mc)
        o += line(f"M{f(hx)},{f(hy + 1)} q{f(s * 0.2)},{f(s * 0.5)} {f(s * 0.5)},{f(s * 0.7)}", s * 0.13, mc)
        return o
    if kind == "octagon":
        o = PG(ngon(hx, hy + 1, s * 0.56, 8, 22.5), fill=mc, **sw)
        for (i, j) in ((-1.2, -0.5), (1.15, -0.55), (-1.1, 0.6), (1.2, 0.55), (0, -1.0), (-0.1, 1.05)):
            o += C(hx + i * s, hy + j * s, s * 0.11, fill=mc)
        return o
    if kind == "bolt":
        k = s * 1.0
        return PG([(hx + 0.2 * k, hy - 0.95 * k), (hx - 0.5 * k, hy + 0.15 * k), (hx - 0.02 * k, hy + 0.12 * k),
                   (hx - 0.22 * k, hy + 0.98 * k), (hx + 0.52 * k, hy - 0.18 * k), (hx + 0.04 * k, hy - 0.15 * k)], fill=mc)
    return ""


def note(kind, uid=None):
    """Returns (svg body, defs) for one note in 100x100 space, centre (50,54)."""
    uid = uid or f"k{kind}"
    base, sh, ol, mc, glyph = NOTES[kind]
    heads, stems, flags, beam = head_geom(glyph)
    shapes = []
    stem_w = 9
    for (cx, cy, rx, ry) in heads:
        shapes.append(lambda cx=cx, cy=cy, rx=rx, ry=ry, **kw: E(cx, cy, rx, ry, transform=f"rotate({HEAD_ROT} {cx} {cy})", **kw))
    for (x, y0, y1) in stems:
        shapes.append(lambda x=x, y0=y0, y1=y1, **kw: R(x - stem_w / 2, y0, stem_w, y1 - y0, stem_w / 2, **kw))
    for d in flags:
        shapes.append(lambda d=d, **kw: P(d, **kw))
    if beam:
        shapes.append(lambda **kw: PG(beam, **kw))
    o = blob(shapes, base, ol, SW_NT)
    defs = ""
    for n, (cx, cy, rx, ry) in enumerate(heads):
        hid = f"{uid}h{n}"
        defs += clip_of(hid, [shapes[n]])
        # one-step shadow crescent on the lower right of the head, motif painted over it
        inner = E(cx + rx * 0.35, cy + ry * 0.8, rx * 1.05, ry * 0.45, fill=sh,
                  transform=f"rotate({HEAD_ROT} {cx} {cy})")
        inner += note_motif(kind, cx, cy, ry, mc, ol, hid, base)
        o += G(inner, clip_path=f"url(#{hid})")
        # shine highlight
        o += E(cx - rx * 0.5, cy - ry * 0.55, rx * 0.24, ry * 0.15, fill="#ffffff", opacity=0.9,
               transform=f"rotate({HEAD_ROT - 10} {cx - rx * 0.5} {cy - ry * 0.55})")
    for (x, y0, y1) in stems:
        o += R(x + 0.6, y0 + 6, 2.2, (y1 - y0) - 14, 1.1, fill=sh)
        o += R(x - 2.6, y0 + 4, 1.8, 10, 0.9, fill="#ffffff", opacity=0.75)
    return o, defs


# ----------------------------------------------------------- card emblem ----
def key_shape(x0, y0, x1, y1, s, gold, gsh, gol, sw):
    """Wind-up key from bit end (x0,y0) to bow end (x1,y1)."""
    dx, dy = x1 - x0, y1 - y0
    L = math.hypot(dx, dy)
    ux, uy = dx / L, dy / L
    px, py = -uy, ux
    lob = [(x1 + ux * 2 * s + px * 7 * s, y1 + uy * 2 * s + py * 7 * s), (x1 + ux * 2 * s - px * 7 * s, y1 + uy * 2 * s - py * 7 * s)]
    ang = math.degrees(math.atan2(dy, dx))
    o = line(f"M{f(x0)},{f(y0)} L{f(x1)},{f(y1)}", 4.6 * s + 2 * sw, gol)
    # bit teeth
    tx, ty = x0 + ux * 4 * s, y0 + uy * 4 * s
    teeth = [lambda **kw: R(tx - 3 * s, ty, 6 * s, 7 * s, 1, transform=f"rotate({f(ang - 90)} {f(tx)} {f(ty)})", **kw)]
    lobes = [lambda lx=lx, ly=ly, **kw: E(lx, ly, 5.4 * s, 8 * s, transform=f"rotate({f(ang)} {f(lx)} {f(ly)})", **kw) for (lx, ly) in lob]
    lobes.append(lambda **kw: C(x1, y1, 4.2 * s, **kw))
    o += blob(teeth + lobes, gold, gol, sw)
    o += line(f"M{f(x0)},{f(y0)} L{f(x1)},{f(y1)}", 4.6 * s, gold)
    o += line(f"M{f(x0 + px * 1.1 * s)},{f(y0 + py * 1.1 * s)} L{f(x1 + px * 1.1 * s)},{f(y1 + py * 1.1 * s)}", 1.5 * s, gsh)
    for (lx, ly) in lob:
        o += C(lx + ux * 0.8 * s, ly + uy * 0.8 * s, 1.8 * s, fill=gsh)
    o += C(x1, y1, 1.6 * s, fill=gol)
    return o


def card_emblem():
    wh, wsh, wol = "#ffffff", "#dfe6f7", "#25498c"
    sw = 2.4
    shapes = [lambda **kw: E(24, 45, 11.5, 8.6, transform="rotate(-20 24 45)", **kw),
              lambda **kw: R(32, 11, 5.5, 34, 2.75, **kw),
              lambda **kw: P("M32.5,9 C34.5,17 46,18 46,29 C46,33 44.5,36 42,38.5 C43,33.5 42.5,29.5 38,26.5 C36,25.5 34,25 32.5,25Z", **kw)]
    o = blob(shapes, wh, wol, sw)
    defs = clip_of("eh", [shapes[0]])
    o += G(E(28, 51, 13, 5, fill=wsh, transform="rotate(-20 24 45)"), clip_path="url(#eh)")
    o += E(19.5, 41, 3, 1.8, fill="#cfe0ff", transform="rotate(-30 19.5 41)")
    o += key_shape(12, 14, 45, 47, 1.0, "#ffd76a", "#e0a92e", "#9a6a12", sw)
    return svg(64, 64, o, defs)


# ----------------------------------------------------------------- icon ----
def icon():
    defs = ""
    o = C(128, 128, 124, fill="#c98a45", stroke="#7a4a22", stroke_width=6)
    o += C(128, 128, 112, fill="none", stroke="#a86c30", stroke_width=5)
    for a in range(0, 360, 45):
        x, y = polar((128, 128), a + 22.5, 117)
        o += C(x, y, 3.2, fill="#f2c94c", stroke="#9a6f16", stroke_width=1.5)
    o += C(128, 128, 104, fill="#5aa0ec", stroke="#7a4a22", stroke_width=5)
    defs += '<clipPath id="ibg"><circle cx="128" cy="128" r="101.5"/></clipPath>'
    bg = E(128, 228, 130, 60, fill="#4f8fe0")
    bg += E(88, 62, 46, 20, fill="#7eb8f4")
    bg += sparkle(58, 100, 6, "#ffffff", "#9cc4f2") + sparkle(200, 70, 7, "#fff6c8", "#d9a82e")
    o += G(bg, clip_path="url(#ibg)")
    nb, nd = nimbi("happy", uid="ic", bare=True)
    defs += nd
    o += G(nb, transform="translate(36 38) scale(1.44)")
    kb, kd = note("heart", uid="ik")
    defs += kd
    o += G(kb, transform="translate(138 120) scale(0.9) rotate(12 50 54)")
    return svg(256, 256, o, defs)


OBSOLETE_PREFIX = ("frog_", "lulu_", "apple_")


def main():
    os.makedirs(OUT, exist_ok=True)
    for name in os.listdir(OUT):
        if name.startswith(OBSOLETE_PREFIX) and name.endswith(".svg"):
            os.remove(os.path.join(OUT, name))
    for pose in ("sit", "hop", "happy", "oops", "sleep"):
        write(f"nimbi_{pose}.svg", nimbi(pose))
    for st in ("idle", "eat", "happy", "sleep"):
        write(f"tinka_{st}.svg", tinka(st))
    for k in NOTES:
        b, d = note(k)
        write(f"note_{k}.svg", svg(100, 100, b, d))
    write("card_emblem.svg", card_emblem())
    write("icon.svg", icon())
    print("wrote", OUT)


if __name__ == "__main__":
    main()
