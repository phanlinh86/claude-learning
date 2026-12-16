#!/usr/bin/env python3
"""Character art generator for Mango's Firefly Match (jungle memory match).

Writes every character / apple / emblem / icon SVG into game/assets/default/.
100 % original, hand-written geometry. Python 3 stdlib only.

    python3 tools/art-characters/gen.py

Contract (docs/DESIGN.md, section 4):
  frog_*.svg     viewBox 0 0 120 110, body centre (60,62) in all five poses, faces right,
                 feet line y~100 when sitting
  lulu_*.svg     viewBox 0 0 160 220, bottom-centre (80,220), basket bowl centre (80,25), basket ~90 wide
  apple_*.svg    viewBox 0 0 100 100, apple centre (50,54), ~72 wide x 72 tall + stem and leaf
  card_emblem    0 0 64 64 (monstera leaf + golden apple), icon 0 0 256 256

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


def outline_pass(shapes, ol, sw):
    return "".join(s(fill=ol, stroke=ol, stroke_width=sw * 2, stroke_linejoin="round") for s in shapes)


def fill_pass(shapes, fill):
    return "".join(s(fill=fill) for s in shapes)


def blob(shapes, fill, ol, sw):
    """Union of shapes with ONE outer outline: thick outline pass, then fill pass."""
    return outline_pass(shapes, ol, sw) + fill_pass(shapes, fill)


def clip_of(uid, shapes):
    return f'<clipPath id="{uid}">' + "".join(s() for s in shapes) + "</clipPath>"


def stroke2(d, w, fill, ol, sw):
    """A thick rounded stroke with an outline (limb / trunk / stem)."""
    return (P(d, fill="none", stroke=ol, stroke_width=w + 2 * sw, stroke_linecap="round", stroke_linejoin="round")
            + P(d, fill="none", stroke=fill, stroke_width=w, stroke_linecap="round", stroke_linejoin="round"))


def polar(c, deg, r):
    a = math.radians(deg)
    return (c[0] + r * math.cos(a), c[1] + r * math.sin(a))


def heart_d(cx, cy, s):
    return (f"M{f(cx)},{f(cy + 0.95 * s)} "
            f"C{f(cx - 1.35 * s)},{f(cy + 0.05 * s)} {f(cx - 0.8 * s)},{f(cy - 1.05 * s)} {f(cx)},{f(cy - 0.38 * s)} "
            f"C{f(cx + 0.8 * s)},{f(cy - 1.05 * s)} {f(cx + 1.35 * s)},{f(cy + 0.05 * s)} {f(cx)},{f(cy + 0.95 * s)}Z")


def sparkle(x, y, s, col="#ffe066", ol="#c9952a"):
    p = []
    for k in range(8):
        a = -math.pi / 2 + k * math.pi / 4
        r = s if k % 2 == 0 else s * 0.32
        p.append((x + r * math.cos(a), y + r * math.sin(a)))
    return PG(p, fill=col, stroke=ol, stroke_width=1.2, stroke_linejoin="round")


def zzz(x, y, s, ol, fill="#ffffff"):
    d = f"M{f(x)},{f(y)} h{f(s)} l{f(-s)},{f(s)} h{f(s)}"
    return (P(d, fill="none", stroke=ol, stroke_width=s * 0.45 + 3, stroke_linecap="round", stroke_linejoin="round")
            + P(d, fill="none", stroke=fill, stroke_width=s * 0.45, stroke_linecap="round", stroke_linejoin="round"))


# ---------------------------------------------------------------- Mango ----
# lime tree frog, drawn 84x77 from 120x110 -> 0.7 px/unit. Outline visible 5 u ~ 3.5 px.
FR = dict(
    body="#86d65a", sh="#5aa83a", ol="#3e7d28", hi="#c6f29c",
    belly="#fff3c4", belly_sh="#f3dc94",
    toe="#ff9a3c", toe_ol="#c4621a", toe_hi="#ffd09a",
    white="#ffffff", pupil="#3b2414", cheek="#ff9db0", mouth="#6a3518", tongue="#ff7f96",
)
SW_F = 2.6        # half outline width of the body blob (-> 5.2 u = 3.6 px)
LW_F = 2.4        # outline on each side of limbs
BODY = (56, 70, 29, 25)          # body ellipse
HEAD = (70, 47, 30, 19.5)        # head ellipse
EYE_N = (82, 30, 11.5)           # near eye bump
EYE_F = (60, 28.5, 10)           # far eye bump


def frog_shapes(hdy=0):
    bx, by, brx, bry = BODY
    hx, hy, hrx, hry = HEAD
    return [lambda **k: E(bx, by, brx, bry, **k),
            lambda **k: E(hx, hy + hdy, hrx, hry, **k),
            lambda **k: C(EYE_N[0], EYE_N[1] + hdy, EYE_N[2], **k),
            lambda **k: C(EYE_F[0], EYE_F[1] + hdy, EYE_F[2], **k)]


def limb(d, w=7.5, far=False):
    return stroke2(d, w, FR["sh"] if far else FR["body"], FR["ol"], LW_F)


def toes(end, angles, length=7.5, far=False, pad=2.7):
    """Spread fingers/toes from `end`, each with a round orange toe pad."""
    out = ""
    for a in angles:
        t = polar(end, a, length)
        out += stroke2(f"M{f(end[0])},{f(end[1])} L{f(t[0])},{f(t[1])}", 3.2,
                       FR["sh"] if far else FR["body"], FR["ol"], 1.8)
    for a in angles:
        t = polar(end, a, length + pad * 0.3)
        out += C(t[0], t[1], pad, fill="#e88a34" if far else FR["toe"], stroke=FR["toe_ol"], stroke_width=1.7)
        out += C(t[0] - pad * 0.3, t[1] - pad * 0.3, pad * 0.33, fill=FR["toe_hi"])
    return out


def frog_face(expr, dy=0):
    out = ""
    ne = (EYE_N[0], EYE_N[1] + dy)
    fe = (EYE_F[0], EYE_F[1] + dy)
    # cheek
    out += E(90, 46.5 + dy, 5.4, 3.2, fill=FR["cheek"], opacity=0.85)
    out += C(97, 38.5 + dy, 1.1, fill=FR["ol"])                       # nostril
    if expr in ("normal", "oops"):
        big = expr == "oops"
        for (x, y), rw, rp, ox in ((ne, 8.2, 4.6, 2.4), (fe, 6.8, 3.9, 2.0)):
            if big:
                rw, rp, ox = rw + 0.9, rp * 0.6, 0.6
            out += C(x, y, rw, fill=FR["white"])
            out += C(x + ox, y + 0.8, rp, fill=FR["pupil"])
            out += C(x + ox + rp * 0.4, y + 0.8 - rp * 0.45, max(1.2, rp * 0.4), fill=FR["white"])
        if big:
            for (x, y), r in ((ne, 11.5), (fe, 10)):
                out += P(f"M{f(x - 5)},{f(y - r - 3.5)} Q{f(x)},{f(y - r - 7)} {f(x + 5)},{f(y - r - 3.5)}",
                         fill="none", stroke=FR["ol"], stroke_width=2, stroke_linecap="round")
            out += E(85, 56 + dy, 3, 3.6, fill=FR["mouth"])
        else:
            out += P(f"M79,{f(54 + dy)} Q89,{f(60.5 + dy)} 98,{f(52.5 + dy)}", fill="none", stroke=FR["mouth"],
                     stroke_width=2.2, stroke_linecap="round")
    elif expr == "happy":
        for (x, y), w in ((ne, 6.2), (fe, 5.2)):
            out += P(f"M{f(x - w)},{f(y + 2.5)} Q{f(x)},{f(y - 5.5)} {f(x + w)},{f(y + 2.5)}", fill="none",
                     stroke=FR["pupil"], stroke_width=2.6, stroke_linecap="round")
        m = (f"M78,{f(52.5 + dy)} Q89,{f(56 + dy)} 99,{f(50.5 + dy)} Q97,{f(63 + dy)} 89,{f(64 + dy)} "
             f"Q81,{f(63.5 + dy)} 78,{f(52.5 + dy)}Z")
        out += P(m, fill=FR["mouth"], stroke=FR["mouth"], stroke_width=1.2, stroke_linejoin="round")
        out += E(89, 61 + dy, 4.6, 2.4, fill=FR["tongue"])
    elif expr == "sleep":
        for (x, y), w in ((ne, 6), (fe, 5)):
            out += P(f"M{f(x - w)},{f(y)} Q{f(x)},{f(y + 4.8)} {f(x + w)},{f(y)}", fill="none",
                     stroke=FR["pupil"], stroke_width=2.4, stroke_linecap="round")
        out += P(f"M84,{f(55 + dy)} Q89,{f(58 + dy)} 94,{f(55 + dy)}", fill="none", stroke=FR["mouth"],
                 stroke_width=2, stroke_linecap="round")
    return out


def frog_body(uid, hdy=0):
    shapes = frog_shapes(hdy)
    out = blob(shapes, FR["body"], FR["ol"], SW_F)
    clip = clip_of(uid + "b", shapes)
    bx, by, brx, bry = BODY
    # one shadow shape (lower-left of the body + under the head) and one highlight on the head
    shade = E(48, 100, 40, 22, fill=FR["sh"])
    belly = E(70, 76, 18, 16, fill=FR["belly"]) + E(72, 88, 18, 6, fill=FR["belly_sh"])
    hi = E(50, 38 + hdy, 8, 3.6, fill=FR["hi"], transform=f"rotate(-22 50 {f(38 + hdy)})")
    hi += E(76, 21 + hdy, 3, 1.8, fill=FR["hi"])
    out += G(shade + belly + hi, clip_path=f"url(#{uid}b)")
    return out, clip


def frog_sit_legs():
    """Folded back leg (near) with the foot on the feet line y~100."""
    out = limb("M34,99 L52,99", 7.5)
    out += toes((53, 99), (-40, -5, 30), 7)
    th = [lambda **k: E(41, 84, 16, 12.5, transform="rotate(-18 41 84)", **k)]
    out += blob(th, FR["body"], FR["ol"], 2.3)
    out += G(E(40, 98, 18, 8, fill=FR["sh"]) + E(36, 78, 5, 2.2, fill=FR["hi"], transform="rotate(-25 36 78)"),
             clip_path="url(#fth)")
    return out, clip_of("fth", th)


def frog(pose):
    uid = "f" + pose[:2]
    defs = ""
    out = ""
    hdy = 3 if pose == "sleep" else 0
    expr = {"sit": "normal", "hop": "normal", "happy": "happy", "oops": "oops", "sleep": "sleep"}[pose]
    # ---- behind the body
    if pose == "hop":
        out += limb("M48,78 Q32,74 17,77", 8.5, far=True) + toes((16, 77), (150, 185, 220), 6.5, far=True)
        out += limb("M86,64 Q98,60 107,57", 7, far=True) + toes((106, 57), (-55, -15, 25), 6.5, far=True)
    elif pose == "happy":
        out += limb("M52,56 Q40,46 36,30", 7, far=True) + toes((36, 30), (-160, -115, -70), 6.5, far=True)
    elif pose in ("sit", "oops"):
        out += limb("M88,72 Q92,84 92,96", 7, far=True) + toes((92, 97), (-25, 15, 55), 6.5, far=True)
    # ---- body + head
    b, c = frog_body(uid, hdy)
    out += b
    defs += c
    # ---- legs in front
    if pose == "hop":
        th = [lambda **k: E(40, 84, 16, 10, transform="rotate(22 40 84)", **k)]
        out += limb("M36,90 Q24,96 13,98", 8.5)
        out += toes((12, 98), (135, 170, 205), 7)
        out += blob(th, FR["body"], FR["ol"], 2.3)
        out += G(E(42, 96, 18, 8, fill=FR["sh"]), clip_path=f"url(#{uid}t)")
        defs += clip_of(uid + "t", th)
    else:
        lg, c = frog_sit_legs()
        out += lg
        if "fth" not in defs:
            defs += c
    # ---- near arm
    if pose == "sit":
        out += limb("M76,74 Q81,86 80,96") + toes((80, 97), (-15, 30, 75), 7)
    elif pose == "hop":
        out += limb("M78,74 Q93,77 104,72") + toes((103, 72), (-45, 0, 45), 7)
    elif pose == "happy":
        out += limb("M78,70 Q94,64 98,45") + toes((98, 45), (-135, -90, -45), 7)
    elif pose == "oops":
        out += limb("M80,74 Q99,72 99,56") + toes((99, 55), (-120, -80, -40), 6)
    elif pose == "sleep":
        out += limb("M72,76 Q86,76 95,67") + toes((95, 67), (-55, -12, 30), 6.5)
    # ---- face
    out += frog_face(expr, hdy)
    if pose == "happy":
        out += sparkle(108, 18, 6) + sparkle(16, 42, 4.5)
    if pose == "sleep":
        out += zzz(98, 9, 7, FR["ol"]) + zzz(109, 3, 5, FR["ol"])
    return svg(120, 110, out, defs)


# ----------------------------------------------------------------- Lulu ----
# grey-lilac baby elephant with a woven basket, drawn 128x176 from 160x220 -> 0.8 px/unit.
LU = dict(
    body="#b9b3d6", sh="#9d95c6", hi="#dedaf0", ol="#6f6896",
    ear_in="#f7b9c8", ear_in_sh="#eb9fb4", nail="#fff4e8",
    eye="#3c3560", cheek="#ff9fb8", mouth="#6b3f68", tongue="#ff8fa6",
    bk="#d9a35a", bk_sh="#a8743a", bk_hi="#f2c985", bk_in="#8a5a26", bk_ol="#6e4618",
    pad="#7cc46a", pad_ol="#3f7d33",
)
SW_L = 2.6     # half outline (5.2 u = 4.2 px)
TRUNK_UP = "M116,104 C144,110 152,78 143,56 C139,46 133,40 128,34"
TRUNK_DOWN = "M116,106 C138,114 142,136 133,149 C128,156 120,153 122,146"


def basket(glow=False):
    out = ""
    if glow:
        out += C(80, 26, 56, fill="url(#lglow)")
    # cloth head-ring the basket sits on
    out += E(86, 51, 22, 5.5, fill=LU["pad"], stroke=LU["pad_ol"], stroke_width=3)
    out += E(80, 49.5, 6, 1.6, fill="#b6e6a4")
    # back rim (inside of the bowl)
    out += E(80, 12, 45, 8.5, fill=LU["bk_in"], stroke=LU["bk_ol"], stroke_width=4.4)
    bowl = "M35,12 Q36,46 80,47 Q124,46 125,12 Q103,23 80,23 Q57,23 35,12Z"
    out += P(bowl, fill=LU["bk"], stroke=LU["bk_ol"], stroke_width=5, stroke_linejoin="round")
    weave = P("M30,38 Q80,52 130,38 L130,52 L30,52Z", fill=LU["bk_sh"])
    for i, y in enumerate((22, 29, 36)):
        weave += P(f"M30,{y} Q80,{y + 12 + i} 130,{y}", fill="none", stroke=LU["bk_sh"], stroke_width=2)
        weave += P(f"M30,{y - 2.6} Q80,{y + 9 + i} 130,{y - 2.6}", fill="none", stroke=LU["bk_hi"],
                   stroke_width=1.5, stroke_dasharray="6 5", stroke_linecap="round")
    for x in range(42, 124, 10):
        weave += P(f"M{x},18 q{(x - 80) * 0.04},14 {(x - 80) * -0.06},30", fill="none", stroke=LU["bk_sh"],
                   stroke_width=1.3, opacity=0.8)
    weave += E(50, 28, 6, 2.4, fill=LU["bk_hi"], transform="rotate(20 50 28)")
    out += G(weave, clip_path="url(#lbowl)")
    out += P(bowl, fill="none", stroke=LU["bk_ol"], stroke_width=5, stroke_linejoin="round")
    # front rim: a fat woven rope
    rim = "M36,13 Q58,24 80,24 Q102,24 124,13"
    out += P(rim, fill="none", stroke=LU["bk_ol"], stroke_width=9, stroke_linecap="round")
    out += P(rim, fill="none", stroke=LU["bk_hi"], stroke_width=4.8, stroke_linecap="round")
    out += P(rim, fill="none", stroke=LU["bk"], stroke_width=4.8, stroke_dasharray="5 4", stroke_linecap="round")
    return out


def lulu(state):
    defs = ('<radialGradient id="lglow"><stop offset="0" stop-color="#fff3a8" stop-opacity="0.95"/>'
            '<stop offset="0.55" stop-color="#ffe066" stop-opacity="0.5"/>'
            '<stop offset="1" stop-color="#ffe066" stop-opacity="0"/></radialGradient>')
    defs += '<clipPath id="lbowl"><path d="M35,12 Q36,46 80,47 Q124,46 125,12 Q103,23 80,23 Q57,23 35,12Z"/></clipPath>'
    trunk = TRUNK_DOWN if state == "sleep" else TRUNK_UP
    out = ""
    # far front leg (behind)
    far_leg = [lambda **k: E(126, 197, 12, 17, **k)]
    out += blob(far_leg, LU["sh"], LU["ol"], SW_L)
    out += E(127, 211, 7, 3, fill=LU["nail"])
    # tail
    out += stroke2("M26,186 Q12,190 12,200", 4, LU["body"], LU["ol"], 2.2)
    out += E(11, 203, 4, 5, fill=LU["sh"], stroke=LU["ol"], stroke_width=2.4)
    # body + head + trunk in one outline
    body = [lambda **k: E(72, 170, 50, 46, **k), lambda **k: C(92, 92, 40, **k)]
    out += outline_pass(body, LU["ol"], SW_L)
    out += P(trunk, fill="none", stroke=LU["ol"], stroke_width=15 + 2 * SW_L * 2 * 0.5 * 2, stroke_linecap="round")
    out += fill_pass(body, LU["body"])
    out += P(trunk, fill="none", stroke=LU["body"], stroke_width=15, stroke_linecap="round")
    defs += clip_of("lbody", body)
    shade = E(70, 228, 66, 34, fill=LU["sh"]) + E(78, 138, 34, 10, fill=LU["sh"])
    shade += E(84, 66, 12, 5, fill=LU["hi"], transform="rotate(-25 84 66)")
    out += G(shade, clip_path="url(#lbody)")
    # trunk wrinkles + tip
    nums = [float(v) for v in trunk.replace("M", " ").replace("C", " ").replace(",", " ").split()]
    seg = [(nums[i], nums[i + 1]) for i in range(0, 8, 2)]   # first cubic segment of the trunk
    for t in (0.55, 0.68, 0.81):
        u = 1 - t
        x = u ** 3 * seg[0][0] + 3 * u * u * t * seg[1][0] + 3 * u * t * t * seg[2][0] + t ** 3 * seg[3][0]
        y = u ** 3 * seg[0][1] + 3 * u * u * t * seg[1][1] + 3 * u * t * t * seg[2][1] + t ** 3 * seg[3][1]
        dx = 3 * u * u * (seg[1][0] - seg[0][0]) + 6 * u * t * (seg[2][0] - seg[1][0]) + 3 * t * t * (seg[3][0] - seg[2][0])
        dy = 3 * u * u * (seg[1][1] - seg[0][1]) + 6 * u * t * (seg[2][1] - seg[1][1]) + 3 * t * t * (seg[3][1] - seg[2][1])
        a = math.degrees(math.atan2(dy, dx)) + 90
        p1, p2 = polar((x, y), a, 4.5), polar((x, y), a + 180, 4.5)
        out += P(f"M{f(p1[0])},{f(p1[1])} L{f(p2[0])},{f(p2[1])}", stroke=LU["sh"], stroke_width=2,
                 stroke_linecap="round")
    # back leg (thigh + foot) over the body
    thigh = [lambda **k: E(44, 188, 25, 24, **k)]
    out += blob(thigh, LU["body"], LU["ol"], SW_L)
    out += G(E(40, 214, 30, 12, fill=LU["sh"]), clip_path="url(#lthigh)")
    defs += clip_of("lthigh", thigh)
    for x in (54, 62, 68):
        out += E(x, 208 - (x - 54) * 0.3, 3.4, 2.6, fill=LU["nail"], stroke=LU["ol"], stroke_width=1.2)
    # near front leg
    leg = [lambda **k: E(103, 196, 15, 20, **k)]
    out += blob(leg, LU["body"], LU["ol"], SW_L)
    out += G(E(96, 214, 18, 6, fill=LU["sh"]), clip_path="url(#lleg)")
    defs += clip_of("lleg", leg)
    for x in (98, 106, 113):
        out += E(x, 212, 3.4, 2.6, fill=LU["nail"], stroke=LU["ol"], stroke_width=1.2)
    # ear (on the side of the head)
    if state == "happy":
        ear = (50, 90, 33, 35, -28)
    else:
        ear = (62, 98, 27, 32, -8)
    ex, ey, erx, ery, ea = ear
    out += E(ex, ey, erx, ery, fill=LU["body"], stroke=LU["ol"], stroke_width=SW_L * 2,
             transform=f"rotate({ea} {ex} {ey})")
    out += E(ex - 2, ey + 2, erx * 0.7, ery * 0.72, fill=LU["ear_in"], transform=f"rotate({ea} {ex} {ey})")
    out += E(ex - 4, ey + 10, erx * 0.5, ery * 0.35, fill=LU["ear_in_sh"], transform=f"rotate({ea} {ex} {ey})")
    # face (looks right)
    eye = (108, 86)
    ck = "#ff7fa6" if state == "eat" else LU["cheek"]
    out += E(104, 106, 8, 5, fill=ck, opacity=0.85)
    if state in ("idle", "eat"):
        r = 1.12 if state == "eat" else 1.0
        out += E(eye[0], eye[1], 5.4 * r, 7 * r, fill=LU["eye"])
        out += C(eye[0] + 1.8, eye[1] - 2.8, 2.2 * r, fill="#fff") + C(eye[0] - 1.6, eye[1] + 3, 1, fill="#fff")
        if state == "idle":   # sleepy-sweet: soft upper lid
            out += P(f"M{eye[0] - 7},{eye[1] - 5} Q{eye[0]},{eye[1] - 10} {eye[0] + 7},{eye[1] - 5}", fill="none",
                     stroke=LU["ol"], stroke_width=2.2, stroke_linecap="round")
    elif state == "happy":
        out += P(f"M{eye[0] - 6.5},{eye[1] + 2.5} Q{eye[0]},{eye[1] - 8} {eye[0] + 6.5},{eye[1] + 2.5}", fill="none",
                 stroke=LU["eye"], stroke_width=3.4, stroke_linecap="round")
    else:
        out += P(f"M{eye[0] - 6.5},{eye[1]} Q{eye[0]},{eye[1] + 6.5} {eye[0] + 6.5},{eye[1]}", fill="none",
                 stroke=LU["eye"], stroke_width=3.2, stroke_linecap="round")
    m = (112, 120)
    if state == "idle":
        out += P(f"M{m[0] - 6},{m[1]} Q{m[0]},{m[1] + 6} {m[0] + 6},{m[1] - 1}", fill="none", stroke=LU["mouth"],
                 stroke_width=2.8, stroke_linecap="round")
    elif state == "eat":
        out += E(m[0], m[1] + 2, 5, 6, fill=LU["mouth"]) + E(m[0], m[1] + 5.5, 3.2, 2, fill=LU["tongue"])
    elif state == "happy":
        mp = (f"M{m[0] - 8},{m[1] - 2} Q{m[0]},{m[1]} {m[0] + 8},{m[1] - 3} Q{m[0] + 6},{m[1] + 9} {m[0]},{m[1] + 9} "
              f"Q{m[0] - 7},{m[1] + 8} {m[0] - 8},{m[1] - 2}Z")
        out += P(mp, fill=LU["mouth"], stroke=LU["mouth"], stroke_width=1, stroke_linejoin="round")
        out += E(m[0], m[1] + 5.5, 4, 2.2, fill=LU["tongue"])
    else:
        out += E(m[0], m[1] + 1, 2.6, 2, fill=LU["mouth"])
    # basket on top
    out += basket(glow=(state == "eat"))
    # trunk tip curls over the basket side (drawn after the basket so it holds it)
    if state != "sleep":
        out += stroke2("M136,44 C132,38 128,34 126,30", 12, LU["body"], LU["ol"], SW_L)
        out += E(126.5, 30, 4.6, 3.6, fill=LU["sh"], transform="rotate(-40 126.5 30)")
    if state == "eat":
        out += sparkle(26, 6, 5) + sparkle(138, 4, 4)
    if state == "happy":
        out += sparkle(150, 60, 6) + sparkle(10, 48, 5)
    if state == "sleep":
        out += zzz(140, 64, 11, LU["ol"]) + zzz(150, 48, 7, LU["ol"])
    return svg(160, 220, out, defs)


# --------------------------------------------------------------- Apples ----
APPLE_D = ("M50,25 C60,14 87,14 87,45 C87,72 71,92 59,91 C55,90.5 53,88 50,88 C47,88 45,90.5 41,91 "
           "C29,92 13,72 13,45 C13,14 40,14 50,25Z")   # x 13..87 (74 w), y ~18..91, centre (50,54)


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
    k = 0.78
    top = (cx + r * 0.15, cy - r * 0.99)
    bot = (cx + r * 0.15, cy + r * 0.99)
    return (f"M{f(top[0])},{f(top[1])} A{f(r)},{f(r)} 0 1 0 {f(bot[0])},{f(bot[1])} "
            f"A{f(r * k)},{f(r * k)} 0 1 1 {f(top[0])},{f(top[1])}Z")


# kind: (base, shade, outline, motif colour, motif accent)
APPLES = {
    "heart":    ("#ec4852", "#c63240", "#8e1f2c", "#fff1e8", None),
    "drop":     ("#5b9cf0", "#4580dc", "#1f4a96", "#ffffff", "#2a5cb0"),
    "square":   ("#43b35e", "#2f9449", "#1d5f2e", "#f4ffe8", None),
    "star":     ("#ffd43f", "#f0b42a", "#a8740e", "#e8711c", None),
    "diamond":  ("#8c55d6", "#7140b8", "#45237d", "#fff0ff", None),
    "hexagon":  ("#ff9a3c", "#ec7d22", "#a04e0e", "#ffe6b8", "#8a3f08"),
    "round":    ("#ff90c4", "#f070aa", "#b03c75", "#ffffff", None),
    "triangle": ("#1ea89e", "#13897f", "#0b5852", "#e6fffb", None),
    "moon":     ("#fff2a6", "#f2dc78", "#b09a2e", "#4b4aa8", None),
    "clover":   ("#b2e04a", "#96c834", "#5c8a12", "#2f7d2a", None),
    "octagon":  ("#b5732f", "#97591e", "#5e3510", "#ffe2b0", "#6a3c12"),
    "bolt":     ("#5fd8f2", "#3fbcdc", "#1d6f88", "#ffe23d", "#1f3f86"),
}
SW_A = 3.0     # half-width -> 6 u total; apples drawn ~72 px -> ~4.3 px


def apple_motif(kind, mc, mo):
    o = ""
    if kind == "heart":
        for x, y, s, r in ((50, 58, 14, 0), (34, 34, 5.5, -15), (66, 34, 5, 15), (28, 70, 5, -10), (72, 72, 5.5, 12),
                           (50, 84, 4, 0)):
            o += P(heart_d(x, y, s), fill=mc, transform=f"rotate({r} {x} {y})")
    elif kind == "drop":
        for x, y, s in ((36, 38, 6.5), (60, 52, 9), (34, 68, 7), (62, 80, 6), (70, 32, 5)):
            o += P(drop_d(x, y, s), fill=mc, stroke=mo, stroke_width=1.6)
    elif kind == "square":
        s = 9
        for row in range(3):
            for col in range(-1, 10):
                if (row + col) % 2 == 0:
                    o += f'<rect x="{col * s + 5}" y="{46 + row * s}" width="{s}" height="{s}" fill="{mc}"/>'
        o += P("M8,46 H92 M8,73 H92", stroke="#1d5f2e", stroke_width=2.4, fill="none")
        o += f'<rect x="30" y="26" width="9" height="9" rx="1.5" fill="{mc}" transform="rotate(10 34 30)"/>'
        o += f'<rect x="60" y="28" width="8" height="8" rx="1.5" fill="{mc}" transform="rotate(-8 64 32)"/>'
        o += f'<rect x="46" y="80" width="8" height="8" rx="1.5" fill="{mc}"/>'
    elif kind == "star":
        o += PG(star_pts(50, 56, 18, 8), fill=mc, stroke="#b8520c", stroke_width=2.2, stroke_linejoin="round")
        for x, y, R in ((32, 32, 6), (69, 33, 5.5), (28, 72, 5.5), (71, 76, 6)):
            o += PG(star_pts(x, y, R, R * 0.45), fill=mc, stroke_linejoin="round")
    elif kind == "diamond":
        o += '<rect x="8" y="46" width="84" height="20" fill="#5e2fa0"/>'
        for x in range(14, 92, 14):
            o += PG([(x, 48), (x + 6.5, 56), (x, 64), (x - 6.5, 56)], fill=mc)
        for y in (46, 66):
            o += P(f"M8,{y} H92", stroke=mc, stroke_width=1.8)
        o += PG([(50, 26), (55, 33), (50, 40), (45, 33)], fill=mc)
        o += PG([(50, 74), (55, 81), (50, 88), (45, 81)], fill=mc)
    elif kind == "hexagon":
        r = 10.5
        for row in range(-1, 8):
            for col in range(-1, 6):
                cx = 10 + col * r * 3 + (row % 2) * r * 1.5
                cy = 12 + row * r * 0.866 * 2
                o += PG(hex_pts(cx, cy, r * 0.78), fill="none", stroke=mo, stroke_width=3.2)
    elif kind == "round":
        for x, y, r in ((36, 32, 4.5), (60, 28, 4), (28, 50, 5.5), (50, 46, 6.5), (72, 46, 5), (40, 66, 6.5),
                        (64, 66, 6), (28, 78, 4), (50, 84, 5), (74, 80, 4)):
            o += C(x, y, r, fill=mc)
    elif kind == "triangle":
        zig = "M8,50 " + " ".join(f"L{8 + 8 * (i + 1)},{42 if i % 2 == 0 else 50}" for i in range(11))
        o += P(zig + " L96,62 " + " ".join(f"L{96 - 8 * (i + 1)},{54 if i % 2 == 0 else 62}" for i in range(11)) + "Z",
               fill=mc)
        zig2 = "M8,72 " + " ".join(f"L{8 + 8 * (i + 1)},{64 if i % 2 == 0 else 72}" for i in range(11))
        o += P(zig2, fill="none", stroke=mc, stroke_width=4, stroke_linejoin="round")
        o += PG([(50, 24), (57, 35), (43, 35)], fill=mc, stroke=mc, stroke_width=2, stroke_linejoin="round")
        o += PG([(50, 88), (56, 79), (44, 79)], fill=mc, stroke=mc, stroke_width=2, stroke_linejoin="round")
    elif kind == "moon":
        o += P(moon_d(47, 57, 19), fill=mc, transform="rotate(-20 47 57)")
        for x, y, s in ((68, 36, 5), (70, 76, 4), (32, 32, 3.5)):
            o += PG(star_pts(x, y, s, s * 0.45, 4, -90), fill=mc, stroke=mc, stroke_width=1, stroke_linejoin="round")
    elif kind == "clover":
        o += G(clover_d(50, 54, 16), fill=mc)
        o += P("M50,60 Q53,74 46,82", fill="none", stroke=mc, stroke_width=3.8, stroke_linecap="round")
        for x, y in ((30, 34), (72, 78), (70, 32), (27, 74)):
            o += G(clover_d(x, y, 6), fill=mc)
        o += C(50, 54, 2.6, fill="#e8ffb8")
    elif kind == "octagon":
        for x, y, r in ((36, 30, 3), (56, 26, 2.4), (68, 38, 3.6), (28, 46, 2.8), (48, 42, 4.2), (74, 56, 2.8),
                        (38, 60, 3.6), (58, 66, 4.4), (26, 70, 2.4), (74, 74, 3.4), (44, 80, 3.6), (60, 86, 2.4),
                        (64, 50, 1.8)):
            o += C(x, y, r, fill=mc)
        for x, y, r in ((44, 32, 1.8), (58, 40, 1.4), (28, 58, 1.6), (50, 72, 2), (68, 82, 1.6), (80, 64, 1.6)):
            o += C(x, y, r, fill=mo)
    elif kind == "bolt":
        b = [(57, 24), (34, 59), (48, 59), (40, 90), (68, 49), (53, 49), (63, 24)]
        o += PG(b, fill=mc, stroke=mo, stroke_width=4, stroke_linejoin="round")
        o += C(28, 38, 2.5, fill="#ffffff") + C(74, 72, 2.2, fill="#ffffff") + C(26, 72, 1.8, fill="#ffffff")
    return o


def stem_leaf():
    out = stroke2("M50,27 C49,19 50,13 54,7", 4.4, "#8a5a2b", "#5a3814", 2)
    leaf = "M53,16 C57,6 70,3 79,7 C74,16 63,20 53,16Z"
    out += P(leaf, fill="#5cb84a", stroke="#2f7a2a", stroke_width=3, stroke_linejoin="round")
    out += P("M55,15 Q66,10 76,8", fill="none", stroke="#2f7a2a", stroke_width=1.4, stroke_linecap="round")
    out += P("M58,8 Q66,5 72,6", fill="none", stroke="#a6e08c", stroke_width=1.6, stroke_linecap="round")
    return out


def apple(kind, uid=None, plain=False):
    uid = uid or "a" + kind
    base, sh, ol, mc, mo = APPLES[kind]
    defs = f'<clipPath id="{uid}c"><path d="{APPLE_D}"/></clipPath>'
    body = P(APPLE_D, fill=base)
    shade = (f'<path d="M80,26 C98,56 84,98 50,96 C26,96 10,82 12,66 C26,90 74,92 80,26Z" '
             f'fill="{sh}" opacity="0.9"/>')
    hi = E(31, 36, 5.2, 9.5, fill="#ffffff", opacity=0.85, transform="rotate(24 31 36)")
    hi += C(25, 52, 2.4, fill="#ffffff", opacity=0.85)
    body += G(("" if plain else apple_motif(kind, mc, mo)) + shade + hi, clip_path=f"url(#{uid}c)")
    body += P(APPLE_D, fill="none", stroke=ol, stroke_width=SW_A * 2, stroke_linejoin="round")
    body += stem_leaf()
    return body, defs


# ------------------------------------------------------------ emblem/icon --
LEAF_D = "M32,13 C38,4 58,6 60,26 C62,44 46,57 32,62 C18,57 2,44 4,26 C6,6 26,4 32,13Z"


def card_emblem():
    # monstera leaf (slits cut with a mask) + a little golden apple
    slits = []
    for side in (-1, 1):
        for y0, w in ((19, 3.6), (31, 4.2), (43, 3.6)):
            x0 = 32 + side * 5
            slits.append([(x0, y0 + 1), (32 + side * 34, y0 + 7 - w), (32 + side * 34, y0 + 7 + w)])
    mask = ('<mask id="cem" maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">'
            '<rect width="64" height="64" fill="#fff"/>' + "".join(PG(s, fill="#000") for s in slits) + "</mask>")
    defs = mask + f'<clipPath id="cel"><path d="{LEAF_D}"/></clipPath>'
    leaf = P(LEAF_D, fill="#3fae5a")
    leaf += G(P("M60,26 C62,44 46,57 32,62 L32,20Z", fill="#2f9149") +
              E(18, 16, 6, 2.6, fill="#8fd98a", transform="rotate(-30 18 16)"), clip_path="url(#cel)")
    leaf += P("M32,14 Q33,38 32,60", fill="none", stroke="#a8e07a", stroke_width=2.4, stroke_linecap="round")
    leaf += G("".join(PG(s, fill="none", stroke="#1f6634", stroke_width=3.4, stroke_linejoin="round") for s in slits),
              clip_path="url(#cel)")
    leaf += P(LEAF_D, fill="none", stroke="#1f6634", stroke_width=3.4, stroke_linejoin="round")
    out = stroke2("M32,13 Q33,6 38,2", 2.6, "#5c9a3a", "#1f6634", 1.4)
    out += G(leaf, mask="url(#cem)")
    # golden apple sitting on the leaf, lower right
    ab, ad = apple("star", "cea", plain=True)
    ab = ab.replace("#ffd43f", "#ffc93c").replace("#f0b42a", "#f0a92a")
    out = G(out, transform="rotate(-14 32 34) translate(32 34) scale(0.9) translate(-32 -34)")
    out += G(ab, transform="translate(37 36) scale(0.27)")
    return svg(64, 64, out, ad + defs)


def icon():
    defs = ('<radialGradient id="iglow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#fff6b0" stop-opacity="1"/>'
            '<stop offset="0.35" stop-color="#ffe066" stop-opacity="0.6"/>'
            '<stop offset="1" stop-color="#ffe066" stop-opacity="0"/></radialGradient>')
    out = C(128, 128, 120, fill="#6cc35a", stroke="#2f7a2a", stroke_width=10)
    defs += '<clipPath id="ibg"><circle cx="128" cy="128" r="115"/></clipPath>'
    # background: a lighter round leaf and the firefly glow
    bg = E(128, 250, 140, 60, fill="#57ad48")
    bg += P("M30,90 C40,40 90,20 120,30 C100,60 70,90 30,90Z", fill="#86d070", opacity=0.8)
    bg += C(206, 62, 40, fill="url(#iglow)")
    # firefly
    bg += E(198, 56, 7, 4.5, fill="#fffbe8", stroke="#c9952a", stroke_width=1.5, transform="rotate(-25 198 56)")
    bg += C(207, 64, 6.5, fill="#ffe94d", stroke="#c9952a", stroke_width=1.8)
    bg += C(200, 60, 4.5, fill="#7a4a1a")
    # Mango (head + body, happy), big and cut off by the badge
    frog_g, c = frog_body("ic")
    defs += c
    frog_g += frog_face("happy")
    bg += G(frog_g, transform="translate(-58 18) scale(2.35)")
    out += G(bg, clip_path="url(#ibg)")
    # red apple held in front
    ab, ad = apple("heart", "ia", plain=True)
    defs += ad
    out += G(ab, transform="translate(150 140) scale(0.85)")
    return svg(256, 256, out, defs)


OBSOLETE_PREFIX = ("dragon_", "puffle_", "egg_")


def main():
    os.makedirs(OUT, exist_ok=True)
    for name in os.listdir(OUT):
        if (name.startswith(OBSOLETE_PREFIX) and name.endswith(".svg")) or name == "shield.svg":
            os.remove(os.path.join(OUT, name))
    for pose in ("sit", "hop", "happy", "oops", "sleep"):
        write(f"frog_{pose}.svg", frog(pose))
    for st in ("idle", "eat", "happy", "sleep"):
        write(f"lulu_{st}.svg", lulu(st))
    for k in APPLES:
        b, d = apple(k)
        write(f"apple_{k}.svg", svg(100, 100, b, d))
    write("card_emblem.svg", card_emblem())
    write("icon.svg", icon())
    print("wrote", OUT)


if __name__ == "__main__":
    main()
