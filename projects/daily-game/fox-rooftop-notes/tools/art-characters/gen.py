#!/usr/bin/env python3
"""Character art generator for Juni's Rooftop Serenade.

Writes every character / note / pickup / HUD / icon SVG into game/assets/default/.
100 % original, hand-built geometry. Python 3 stdlib only.

    python3 tools/art-characters/gen.py

Contract (docs/DESIGN.md, section 4):
  juni_*.svg        viewBox 0 0 120 120, drawn 72x72, ground anchor (60,114)
                    (paws' lowest point ~y 112), body centre ~(60,70), faces right
  soot_body.svg     viewBox 0 0 100 100, drawn 56x56, centre (50,50), r ~44,
                    rotation-neutral (the renderer spins it), ground point (50,96)
  soot_face*.svg    same frame, face only (centred ~(50,52)), never rotated
  note_0..3.svg     viewBox 0 0 64 64, drawn 40x40, visual centre (32,32)
  cocoa.svg         viewBox 0 0 64 64, drawn 36x36, centre (32,32)
  hoot_*.svg        viewBox 0 0 100 100, drawn 64x64, body centre (50,52), faces right
  heart_*.svg       viewBox 0 0 40 36, drawn 26x24
  icon.svg          viewBox 0 0 256 256

Style: outline = darker shade of the fill (never pure black), ~3.5-4 px
stroke width at drawn size, one shadow shape + one highlight per part,
round joins/caps. Must read on dark night roofs and on pale snow.
"""
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "..", "game", "assets", "default"))
OBSOLETE = ("magnet.svg", "soot_1.svg", "soot_2.svg", "soot_dizzy.svg", "shield.svg",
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
    for bad in ("<text", "<script", "<image", "href=", "font", "<filter", "#000\"", "#000000"):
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


_cid = [0]


def clip(shape, body):
    _cid[0] += 1
    cid = f"k{_cid[0]}"
    return f'<clipPath id="{cid}">{shape}</clipPath><g clip-path="url(#{cid})">{body}</g>'


def spiral(cx, cy, r, turns, col, w):
    p = []
    n = 28
    for i in range(n + 1):
        t = i / n
        a = t * turns * 2 * math.pi
        rr = r * (0.12 + 0.88 * t)
        p.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    return line("M" + " L".join(f"{f(x)},{f(y)}" for x, y in p), col, w)


def polar(cx, cy, r, deg):
    a = math.radians(deg)
    return cx + r * math.cos(a), cy + r * math.sin(a)


def poly_d(ps):
    return "M" + " L".join(f"{f(x)},{f(y)}" for x, y in ps) + " Z"


def star_d(cx, cy, ro, ri, n=5, rot=-90):
    return poly_d([polar(cx, cy, ro if i % 2 == 0 else ri, rot + i * 180 / n) for i in range(2 * n)])


def heart_d(cx, cy, s):
    """Small heart centred on (cx, cy), roughly 2s wide."""
    return (f"M{f(cx)},{f(cy + s)} C{f(cx - 1.4 * s)},{f(cy)} {f(cx - 1.2 * s)},{f(cy - 1.2 * s)} "
            f"{f(cx)},{f(cy - 0.5 * s)} C{f(cx + 1.2 * s)},{f(cy - 1.2 * s)} {f(cx + 1.4 * s)},{f(cy)} "
            f"{f(cx)},{f(cy + s)} Z")


def scallop_d(cx, cy, R, n, br, off=0.0):
    """Closed cloud/puff outline: n outward arcs between points on a ring."""
    ps = [polar(cx, cy, R, off + i * 360 / n) for i in range(n)]
    d = f"M{f(ps[0][0])},{f(ps[0][1])}"
    for i in range(n):
        x, y = ps[(i + 1) % n]
        d += f" A{f(br)},{f(br)} 0 0 1 {f(x)},{f(y)}"
    return d + " Z"


# -------------------------------------------------------------------- Juni --
F = dict(
    fox="#e8823a", fox_sh="#c8632c", fox_hl="#f9ae6c", fox_ol="#86391a",
    cr="#fbefdc", cr_sh="#ecd5b6", cr_ol="#a8744c",
    br="#5a3426", br_far="#4a2a1f", br_hl="#86563f", br_ol="#341a12",
    ear_in="#f7c7b0",
    sc="#f2c14e", sc_sh="#d39a2c", sc_hl="#fde39a", sc_ol="#8e5e10",
    eye="#2b1a14", nose="#3b2320", mouth="#6e3424", tongue="#ff8f9c",
    blush="#ff8f7a", soot="#6c6676",
)
SW = 6.2            # 0.6 px/unit -> ~3.7 px drawn
LEG_W, LEG_S = 11.0, 3.2

HEAD_D = ("M63,45 C62,33 72,27 83,27 C95,27 102,34 103,43 "
          "C107,46 112,50 113,54 C114,59 110,62 104,62 "
          "C99,66 93,68 86,68 L80,71 L78,66.5 L72,69.5 L71.5,64.5 L65,65.5 L66.5,60.5 "
          "C63,57 63,51 63,45 Z")
BODY_D = "M34,77 C34,65 46,60 60,61 C72,62 82,63 85,72 C87,83 78,94 61,95 C45,96 34,89 34,77 Z"
TAIL_D = ("M40,81 C22,83 7,69 8,51 C9,35 16,23 27,21 C33,20 37,24 36,29 "
          "C31,35 28,43 30,52 C32,62 39,68 47,68 Z")


def ear(bl, br, tip, c1, c2, sleep=False):
    d = (f"M{f(bl[0])},{f(bl[1])} Q{f(c1[0])},{f(c1[1])} {f(tip[0])},{f(tip[1])} "
         f"Q{f(c2[0])},{f(c2[1])} {f(br[0])},{f(br[1])} Z")
    mx, my = (bl[0] + br[0]) / 2, (bl[1] + br[1]) / 2
    ix, iy = mx + (tip[0] - mx) * 0.72, my + (tip[1] - my) * 0.72
    inner = (f"M{f(mx + (bl[0] - mx) * 0.55)},{f(my + (bl[1] - my) * 0.55 - 1)} "
             f"Q{f((mx + ix) / 2 - 1)},{f((my + iy) / 2)} {f(ix)},{f(iy)} "
             f"Q{f((mx + ix) / 2 + 2)},{f((my + iy) / 2 + 1)} {f(mx + (br[0] - mx) * 0.55)},{f(my + (br[1] - my) * 0.55 - 1)} Z")
    o = path(d, F["fox"], F["fox_ol"], SW * 0.85)
    tx, ty = tip
    o += clip(f'<path d="{d}"/>',
              path(inner, F["ear_in"]) + ell(tx, ty, 8.5, 8.5, F["br"]))
    o += path(d, "none", F["fox_ol"], SW * 0.85)
    return o


def ears(pose):
    far = dict(bl=(66, 37), br=(79, 29.5), tip=(63, 11), c1=(61, 24), c2=(74, 17))
    near = dict(bl=(86, 28.5), br=(100, 37), tip=(102, 10), c1=(89, 15), c2=(104, 22))
    if pose == "happy":
        far.update(tip=(62, 7), c1=(60, 21), c2=(74, 14))
        near.update(tip=(103, 6), c1=(89, 12), c2=(105, 19))
    elif pose == "hurt":
        far.update(tip=(54, 17), c1=(56, 27), c2=(70, 18))
        near.update(tip=(110, 16), c1=(96, 15), c2=(108, 26))
    elif pose == "sleep":
        far.update(tip=(52, 28), c1=(56, 32), c2=(68, 22))
        near.update(tip=(76, 14), c1=(80, 22), c2=(92, 18))
    return ear(**far) + ear(**near)


def head(pose):
    expr = {"idle": "open", "walk1": "open", "walk2": "open", "happy": "happy",
            "hurt": "dizzy", "sleep": "sleep"}[pose]
    o = ears(pose)
    o += path(HEAD_D, F["fox"], F["fox_ol"], SW)
    mask = "M58,59 C70,61 78,57 87,56 C95,55 100,52 104,49.5 L118,49 L118,74 L58,74 Z"
    o += clip(f'<path d="{HEAD_D}"/>',
              ell(62, 48, 9, 16, F["fox_sh"]) +              # back-of-head shadow
              path(mask, F["cr"]) +
              ell(84, 69, 16, 5, F["cr_sh"]))                # chin shadow
    o += path(HEAD_D, "none", F["fox_ol"], SW)
    o += ell(80, 33, 8, 3.2, F["fox_hl"], rot=-10)          # forehead highlight
    nE, fE = (95, 44), (80.5, 43)
    if expr == "open":
        o += ell(nE[0], nE[1], 4.6, 5.8, F["eye"])
        o += ell(fE[0], fE[1], 3.9, 5.2, F["eye"])
        for (x, y), k in ((nE, 1.0), (fE, 0.85)):
            o += ell(x + 1.5 * k, y - 2.2 * k, 1.9 * k, 1.9 * k, "#ffffff")
            o += ell(x - 1.2 * k, y + 2.2 * k, 0.9 * k, 0.9 * k, "#ffffff")
    elif expr == "happy":
        for (x, y), k in ((nE, 1.0), (fE, 0.85)):
            o += line(f"M{f(x - 4.4 * k)},{f(y + 1.8)} Q{f(x)},{f(y - 5.5 * k)} {f(x + 4.4 * k)},{f(y + 1.8)}",
                      F["eye"], 3)
    elif expr == "dizzy":
        for (x, y), k in ((nE, 1.0), (fE, 0.85)):
            o += ell(x, y, 5.2 * k, 5.6 * k, "#ffffff", F["eye"], 1.4)
            o += spiral(x, y, 4.2 * k, 1.7, F["eye"], 1.6)
    else:  # sleep: closed, curved down
        for (x, y), k in ((nE, 1.0), (fE, 0.85)):
            o += line(f"M{f(x - 4.4 * k)},{f(y)} Q{f(x)},{f(y + 4 * k)} {f(x + 4.4 * k)},{f(y)}",
                      F["eye"], 2.6)
    # nose + mouth
    o += ell(110.5, 53.6, 3.6, 2.8, F["nose"], rot=10)
    o += ell(109.6, 52.6, 1.3, 0.8, "#8c6a62")
    if expr == "happy":
        m = "M109,58.5 Q107,68 99.5,63.5 Q103.5,61.5 109,58.5 Z"
        o += path(m, F["mouth"], F["mouth"], 1.6)
        o += clip(f'<path d="{m}"/>', ell(103.5, 65, 4, 2.8, F["tongue"]))
    elif expr == "dizzy":
        o += line("M108.5,59 q-1.6,2.2 -3.2,0 q-1.6,-2.2 -3.2,0 q-1.6,2.2 -3.2,0", F["mouth"], 1.7)
    elif expr == "sleep":
        o += line("M108.5,59 Q105.5,61.5 103,60.5", F["mouth"], 1.6)
    else:
        o += line("M110,57 L108.6,59.4 Q105.6,62.6 101.8,60.6", F["mouth"], 1.7)
    o += ell(89, 56, 4.4, 2.6, F["blush"], extra=' opacity="0.65"')
    if expr == "dizzy":   # sooty smudge on the far cheek (never sad, no tears)
        o += ell(73, 59, 5.5, 3.6, F["soot"], rot=-12, extra=' opacity="0.75"')
        o += ell(78.5, 61.5, 2.4, 1.8, F["soot"], extra=' opacity="0.7"')
        o += ell(70, 55, 1.6, 1.3, F["soot"], extra=' opacity="0.6"')
    return o


def tail(rot):
    o = path(TAIL_D, F["fox"], F["fox_ol"], SW)
    o += clip(f'<path d="{TAIL_D}"/>',
              ell(32, 66, 9, 14, F["fox_sh"], rot=-30) +
              ell(24, 25, 12, 9.5, F["cr"], rot=-20) +
              ell(22, 31, 10, 2.5, F["cr_sh"], rot=-20))
    o += path(TAIL_D, "none", F["fox_ol"], SW)
    o += line("M14,52 C14,42 17,35 21,31", F["fox_hl"], 2.4, extra=' opacity="0.9"')
    return g(o, f"rotate({f(rot)} 40 75)") if rot else o


def leg(hx, hy, px, py, far, swing):
    """Hip (hx,hy) to paw (px,py). Orange upper leg, dark brown sock + paw."""
    col = F["fox_sh"] if far else F["fox"]
    sock = F["br_far"] if far else F["br"]
    mx, my = (hx + px) / 2 + (2.5 if swing else 0), (hy + py) / 2
    d = f"M{f(hx)},{f(hy)} Q{f(mx)},{f(my)} {f(px)},{f(py)}"
    kx, ky = hx + (px - hx) * 0.52 + (1.2 if swing else 0), hy + (py - hy) * 0.52
    o = line(d, F["fox_ol"], LEG_W + 2 * LEG_S)
    o += line(f"M{f(hx)},{f(hy)} Q{f((hx + kx) / 2 + (1 if swing else 0))},{f((hy + ky) / 2)} {f(kx)},{f(ky)}",
              col, LEG_W)
    o += line(f"M{f(kx)},{f(ky)} L{f(px)},{f(py)}", sock, LEG_W)
    o += ell(px + 2, py + 1.4, 6.4, 3.6, sock, F["br_ol"], 2.4)
    if not far:
        o += line(f"M{f(kx - 2.5)},{f(ky + 2)} L{f(px - 2.6)},{f(py - 2)}", F["br_hl"], 1.6)
    return o


# hip x, hip y, paw y for the four legs
LEGS = dict(far_back=(52, 82, 101), far_front=(81, 82, 101),
            near_back=(44, 86, 106.5), near_front=(74, 86, 106.5))


def legs(pose, layer):
    fwd = {"walk1": ("near_front", "far_back"), "walk2": ("near_back", "far_front")}.get(pose, ())
    o = ""
    for name in (("far_back", "far_front") if layer == "far" else ("near_back", "near_front")):
        hx, hy, py = LEGS[name]
        px, swing = hx, False
        if fwd:
            if name in fwd:
                px, py, swing = hx + 7, py - 3.5, True
            else:
                px = hx - 5
        o += leg(hx, hy, px, py, layer == "far", swing)
    return o


def body():
    o = path(BODY_D, F["fox"], F["fox_ol"], SW)
    o += clip(f'<path d="{BODY_D}"/>',
              ell(54, 95, 30, 10, F["fox_sh"]) +
              ell(79, 82, 10, 13, F["cr"]) +
              ell(77, 92, 10, 3, F["cr_sh"]))
    o += path(BODY_D, "none", F["fox_ol"], SW)
    o += ell(50, 66.5, 10, 2.8, F["fox_hl"], rot=-4)
    return o


def scarf_end(d):
    """Short scarf end fluttering back from the knot, above the shoulders."""
    e = (f"M67,70 C60,67 54,65.5 46.5,{f(63 + d)} L50.5,{f(69 + d)} L45,{f(74 + d)} "
         f"C53.5,75.5 60.5,77 67,78 Z")
    o = path(e, F["sc"], F["sc_ol"], 4.4)
    o += clip(f'<path d="{e}"/>', ell(57, 77.5 + d * 0.5, 14, 3.4, F["sc_sh"]))
    o += path(e, "none", F["sc_ol"], 4.4)
    return o


def scarf_band():
    b = "M63.5,65 Q79,74 95,66 L96,76.5 Q79,86 62.5,76 Z"
    o = path(b, F["sc"], F["sc_ol"], 4.4)
    o += clip(f'<path d="{b}"/>', ell(80, 86, 20, 5, F["sc_sh"]))
    o += path(b, "none", F["sc_ol"], 4.4)
    o += line("M68.5,71 Q79,76.5 90.5,71", F["sc_hl"], 2)
    o += ell(66.5, 74, 6, 5.2, F["sc"], F["sc_ol"], 3.2)   # knot
    o += ell(65.4, 72.6, 2, 1.3, F["sc_hl"])
    return o


def juni_standing(pose):
    trot = {"walk1": (-5, -3), "walk2": (5, 3), "happy": (10, -4)}.get(pose, (0, 0))
    o = tail(trot[0])
    o += legs(pose, "far")
    o += body()
    o += legs(pose, "near")
    o += scarf_end(trot[1])
    o += scarf_band()
    o += head(pose)
    return o


def juni_sleep():
    """Curled up on the roof, tail wrapped round the front over her nose."""
    o = ""
    mound = "M20,98 C16,80 32,68 54,68 C76,68 92,78 94,94 C95,106 84,111 58,111 C34,111 22,108 20,98 Z"
    o += path(mound, F["fox"], F["fox_ol"], SW)
    o += clip(f'<path d="{mound}"/>', ell(52, 112, 38, 12, F["fox_sh"]))
    o += path(mound, "none", F["fox_ol"], SW)
    o += ell(46, 74, 14, 3.4, F["fox_hl"], rot=-6)
    # tucked back paw peeking out at the rear
    o += ell(26, 106, 7, 4, F["br"], F["br_ol"], 2.6, rot=-10)
    # scarf band under the head
    o += path("M66,80 Q76,86 88,81 L89,88 Q76,93 65,87 Z", F["sc"], F["sc_ol"], 4)
    # head resting low on the right, tilted down
    o += g(head("sleep"), "translate(80 83) rotate(12) scale(0.82) translate(-86 -48)")
    # front paw under the chin
    o += ell(92, 106, 8, 4, F["br"], F["br_ol"], 2.6)
    # tail wrapped round the front, its cream tip over the nose
    t = ("M22,94 C18,108 38,113 62,112 C82,111 98,108 109,100 C116,95 115,86 108,86 "
         "C100,91 90,99 72,101 C52,103 34,101 30,92 Z")
    o += path(t, F["fox"], F["fox_ol"], SW)
    o += clip(f'<path d="{t}"/>',
              ell(60, 113, 40, 6, F["fox_sh"]) +
              ell(108, 94, 12, 11, F["cr"]) + ell(106, 103, 10, 3, F["cr_sh"]))
    o += path(t, "none", F["fox_ol"], SW)
    o += line("M38,103 C52,106 72,105 86,101", F["fox_hl"], 2.2, extra=' opacity="0.85"')
    return o


def juni(pose):
    _cid[0] = 0
    if pose == "sleep":
        return svg(120, 120, juni_sleep())
    return svg(120, 120, juni_standing(pose))


# ---------------------------------------------------------------- soot puff --
T = dict(base="#9a90a8", sh="#83789a", tuft="#c4bccf", ol="#544a66",
         patch="#ddd6e6", patch_ol="#7d7192",
         eye_w="#ffffff", eye="#2e2638", brow="#463c58", blush="#f2a2b4")


def soot_body():
    _cid[0] = 0
    outer = scallop_d(50, 50, 39, 13, 10.5)
    o = path(outer, T["sh"], T["ol"], 6.4)
    o += path(scallop_d(50, 50, 33.5, 12, 9.2, 15), T["base"])      # one-step shade: darker rim ring
    for a in (30, 150, 270):                                        # 3-fold symmetric light tufts
        x, y = polar(50, 50, 22, a)
        o += path(scallop_d(x, y, 6.5, 5, 4.2, a), T["tuft"])
    for a in (90, 210, 330):
        x, y = polar(50, 50, 33, a)
        o += line(f"M{f(polar(x, y, 4, a - 100)[0])},{f(polar(x, y, 4, a - 100)[1])} "
                  f"Q{f(polar(x, y, 3, a)[0])},{f(polar(x, y, 3, a)[1])} "
                  f"{f(polar(x, y, 4, a + 100)[0])},{f(polar(x, y, 4, a + 100)[1])}",
                  T["ol"], 1.8, extra=' opacity="0.55"')
    o += ell(50, 50, 4, 4, T["tuft"])
    return svg(100, 100, o)


def soot_face(dizzy):
    o = ell(50, 54, 25, 18, T["patch"], T["patch_ol"], 2.6, extra=' fill-opacity="0.96"')
    o += ell(52, 46, 14, 5.5, "#f1edf6", extra=' opacity="0.8"')
    ey = 51
    for s in (-1, 1):
        ex = 50 + s * 10
        o += ell(ex, ey, 6.6, 7, T["eye_w"], T["brow"], 2)
        if dizzy:
            o += spiral(ex, ey, 5, 1.6, T["eye"], 1.8)
        else:
            o += ell(ex - s * 1.2, ey + 1.4, 3.6, 4, T["eye"])
            o += ell(ex - s * 1.2 + 1.2, ey - 0.4, 1.3, 1.3, T["eye_w"])
            o += line(f"M{f(ex + s * 7)},{f(ey - 11)} L{f(ex - s * 5)},{f(ey - 7)}", T["brow"], 3.4)
        o += ell(50 + s * 19, ey + 9, 4, 2.4, T["blush"], extra=' opacity="0.9"')
    my = 63
    if dizzy:
        o += line(f"M43.6,{my} q1.6,-2.4 3.2,0 q1.6,2.4 3.2,0 q1.6,-2.4 3.2,0 q1.6,2.4 3.2,0", T["brow"], 2.4)
    else:
        o += line(f"M45,{my + 1.6} Q50,{my - 3} 55,{my + 1.6}", T["brow"], 2.8)  # pout
    return svg(100, 100, o)


# ------------------------------------------------------------------- notes --
HALO_C = "#fff6e0"
HALO = ('<radialGradient id="halo" cx="0.5" cy="0.5" r="0.5">'
        f'<stop offset="0" stop-color="{HALO_C}" stop-opacity="0.34"/>'
        f'<stop offset="0.7" stop-color="{HALO_C}" stop-opacity="0.26"/>'
        f'<stop offset="0.86" stop-color="{HALO_C}" stop-opacity="0.5"/>'
        f'<stop offset="1" stop-color="{HALO_C}" stop-opacity="0"/></radialGradient>')
NOTES = [  # fill, shade, highlight, outline
    ("#ffc531", "#e0961a", "#fff0a6", "#8f5a05"),   # 0 gold quarter note
    ("#4fb8f0", "#2f8fcc", "#c8ecff", "#17557f"),   # 1 sky-blue eighth note
    ("#ff6f86", "#de4a62", "#ffd2da", "#932238"),   # 2 coral-pink beamed pair
    ("#4fdc9e", "#2eae76", "#cffbe5", "#11694a"),   # 3 mint-green treble clef
]
NS = 2.9      # outline per side (= 5.8 stroke width -> ~3.6 px at 40 px)


def head_e(cx, cy, rx=10.2, ry=7.6, rot=-24):
    return ("e", cx, cy, rx, ry, rot)


def note_glyph(kind):
    """Parts: ('e', cx,cy,rx,ry,rot) filled ellipse, ('s', d, w) stroke, ('p', d) filled path."""
    if kind == 0:
        return [head_e(27, 45), ("s", "M36.4,43 L36.4,11", 5.4)]
    if kind == 1:
        return [head_e(25, 46), ("s", "M34.4,44 L34.4,11", 5.4),
                ("s", "M34.4,12 C36,21 47,22 46.5,35", 5.2)]
    if kind == 2:
        return [head_e(16, 48, 8.8, 6.6), head_e(43, 42, 8.8, 6.6),
                ("s", "M23.4,46.5 L23.4,16", 4.8), ("s", "M50.4,40.5 L50.4,10", 4.8),
                ("p", "M21,12.5 L52.8,6 L52.8,14.5 L21,21 Z")]
    # treble clef: one continuous thick stroke + a dot at the tail
    d = ("M33,56 Q34,61 28.5,60 "            # tail curl (into the dot)
         "M33,56 L30,13 Q30,5.5 36,7 Q41,9 37.5,17 Q32,25 25,32 Q18,40 23,47 "
         "Q29,53 38,49 Q45,45 41.5,38.5 Q38,33 31,35.5 Q26,38 28.5,43")
    return [("s", d, 4.6), ("e", 27.2, 58.6, 3.6, 3.6, 0)]


def note_body(kind):
    fill, sh, hl, ol = NOTES[kind]
    parts = note_glyph(kind)
    under, top, shade = "", "", ""
    for p in parts:
        if p[0] == "e":
            _, cx, cy, rx, ry, rot = p
            under += ell(cx, cy, rx, ry, ol, ol, 2 * NS, rot)
            top += ell(cx, cy, rx, ry, fill, rot=rot)
            shape = ell(cx, cy, rx, ry, "#fff", rot=rot)
            shade += clip(shape, ell(cx - 2.6, cy + 4.6, rx * 1.05, ry * 0.85, sh, rot=rot))
            if rx > 5:
                shade += ell(cx + rx * 0.3, cy - ry * 0.4, rx * 0.36, ry * 0.26, hl, rot=rot)
        elif p[0] == "s":
            _, d, w = p
            under += line(d, ol, w + 2 * NS)
            top += line(d, fill, w)
        else:
            under += path(p[1], ol, ol, 2 * NS)
            top += path(p[1], fill)
            shade += path("M23.5,17.6 L50.5,12.2", fill="none", ol=hl, sw=1.8)
    if kind == 3:
        shade += line("M31.4,15 Q31.3,9 35.5,9", hl, 1.6)
        shade += line("M25.4,35 Q21.2,40 24,44.5", sh, 1.8)
    return under + top + shade


# visual-centre offsets (bbox centre -> (32,32)), measured from the glyph geometry
NOTE_SHIFT = {0: (3.2, 0.6), 1: (-0.4, 0.6), 2: (1.2, 2.0), 3: (0.0, -0.8)}


def note(kind, with_defs=True):
    _cid[0] = 10 * kind
    dx, dy = NOTE_SHIFT[kind]
    o = '<circle cx="32" cy="32" r="31.5" fill="url(#halo)"/>'
    o += f'<circle cx="32" cy="32" r="28" fill="none" stroke="{HALO_C}" stroke-width="3.2" opacity="0.9"/>'
    o += g(note_body(kind), f"translate({f(dx)} {f(dy)})")
    return svg(64, 64, o, HALO if with_defs else "")


# ------------------------------------------------------------------- cocoa --
def cocoa():
    _cid[0] = 0
    C = dict(red="#e5484f", red_sh="#bd2f3a", red_hl="#ff9a96", red_ol="#7a1a22",
             co="#8a5434", co_ol="#4e2a18", mm="#fff3f5", mm_ol="#c2818f",
             steam="#fff4e2")
    o = ""
    o += oline("M45,29 C57,29 57,47 43,47", C["red"], C["red_ol"], 5.4, 3)   # handle
    mug = "M12,24 L48,24 L45,53 Q44.5,59 38,59 L22,59 Q15.5,59 15,53 Z"
    o += path(mug, C["red"], C["red_ol"], 5.8)
    o += clip(f'<path d="{mug}"/>', ell(22, 50, 14, 18, C["red_sh"]) + ell(34, 45, 15, 20, C["red"]))
    o += path(mug, "none", C["red_ol"], 5.8)
    o += line("M19,31 L20.5,50", C["red_hl"], 2.6, extra=' opacity="0.9"')
    o += path(heart_d(35, 41, 4.2), "#ffe1e1", C["red_sh"], 1.2)
    o += ell(30, 24, 18, 4.8, C["co"], C["co_ol"], 2.8)                       # cocoa surface
    o += path(heart_d(30, 21.5, 5.2), C["mm"], C["mm_ol"], 1.8)              # heart marshmallow
    o += ell(28, 19.5, 1.8, 1.1, "#ffffff")
    o += line("M33,14 C28,10.5 38,8 33,3.5", "#d8b89a", 5.2, extra=' opacity="0.55"')
    o += line("M33,14 C28,10.5 38,8 33,3.5", C["steam"], 3, extra=' opacity="0.95"')
    return svg(64, 64, g(o, "translate(2 1.5)"))


# -------------------------------------------------------------------- Hoot --
H = dict(car="#c98b4f", car_sh="#a76b34", car_hl="#e3ad74", car_ol="#663c1a",
         face="#fff4e2", face_sh="#f0dcc0", face_ol="#a8784a",
         belly="#f2d6ad", eye="#3a2418", beak="#f39a3a", beak_ol="#a2551a",
         bow="#4aa3e8", bow_sh="#2f7fc2", bow_ol="#1d4f80", foot="#f0a040")
HSW = 5.8   # 0.64 px/unit -> ~3.7 px drawn

WING_D = ("M2,-9 C-12,-16 -30,-13 -42,-3 C-41,1 -38,4 -35,3.5 Q-33,9 -27.5,6 "
          "Q-24,12 -18.5,7.5 Q-14,13 -9,7.5 Q-4,11 1,7 Z")


def wing(side, ang):
    sx = 31 if side < 0 else 69
    tf = f"translate({sx} 50) rotate({f(ang)})" if side < 0 else f"translate({sx} 50) scale(-1 1) rotate({f(ang)})"
    w = path(WING_D, H["car"], H["car_ol"], HSW)
    w += clip(f'<path d="{WING_D}"/>', ell(-20, 8, 26, 6, H["car_sh"]))
    w += path(WING_D, "none", H["car_ol"], HSW)
    w += line("M-6,-6 C-16,-9 -26,-8 -34,-2", H["car_hl"], 2.2)
    return g(w, tf)


def hoot(frame):
    _cid[0] = 0
    ang = {"fly1": 42, "fly2": -38, "catch": 4}[frame]
    o = wing(-1, ang) + wing(1, ang)
    bd = "M50,26 C66,26 76,38 76,54 C76,70 65,80 50,80 C35,80 24,70 24,54 C24,38 34,26 50,26 Z"
    o += path(bd, H["car"], H["car_ol"], HSW)
    o += clip(f'<path d="{bd}"/>',
              ell(46, 82, 30, 12, H["car_sh"]) +
              ell(53, 68, 14, 11, H["belly"]))
    o += path(bd, "none", H["car_ol"], HSW)
    for (x, y) in ((48, 66), (57, 64), (52, 71)):                  # belly speckles
        o += path(f"M{x - 1.6},{y} Q{x},{y + 2.2} {x + 1.6},{y}", "none", H["car_sh"], 1.4)
    o += ell(40, 33, 7, 2.6, H["car_hl"], rot=-24)
    # heart-shaped face, a little to the right (she faces right)
    fd = ("M56,59 C49,55 37,51 37,41.5 C37,35 42,31.5 47,32 C51,32.4 54.5,35 56,38 "
          "C57.5,35 61,32.4 65,32 C70,31.5 75,35 75,41.5 C75,51 63,55 56,59 Z")
    o += path(fd, H["face"], H["face_ol"], 3.2)
    o += clip(f'<path d="{fd}"/>', ell(56, 60, 16, 5, H["face_sh"]))
    happy = frame == "catch"
    for (x, y) in ((48, 43), (64, 43)):
        if happy:
            o += line(f"M{x - 4.6},{y + 1.5} Q{x},{y - 4.5} {x + 4.6},{y + 1.5}", H["eye"], 2.8)
        else:
            o += ell(x, y, 5, 5.4, H["eye"])
            o += ell(x + 1.6, y - 1.8, 1.9, 1.9, "#ffffff")
            o += ell(x - 1.4, y + 2, 0.9, 0.9, "#ffffff")
    o += ell(43, 50, 3, 1.8, "#ffa8a0", extra=' opacity="0.7"')
    o += ell(69, 50, 3, 1.8, "#ffa8a0", extra=' opacity="0.7"')
    o += path("M53.5,47.5 L58.5,47.5 L56,53 Z", H["beak"], H["beak_ol"], 1.8)
    # blue bow-tie under the face
    for s in (-1, 1):
        o += path(f"M56,64.5 L{56 + s * 8},{60.5} L{56 + s * 8},{68.5} Z", H["bow"], H["bow_ol"], 2.4)
    o += ell(56, 64.5, 2.4, 2.6, H["bow_sh"], H["bow_ol"], 1.8)
    # feet
    if happy:   # feet forward to grab
        for (x, y) in ((61, 81), (69, 79)):
            o += oline(f"M{x - 5},{y - 4} L{x},{y}", H["foot"], H["beak_ol"], 2.6, 1.4)
            o += line(f"M{x},{y} l3.6,-1.2 M{x},{y} l3,2.4 M{x},{y} l0.4,3.6", H["beak_ol"], 4.2)
            o += line(f"M{x},{y} l3.6,-1.2 M{x},{y} l3,2.4 M{x},{y} l0.4,3.6", H["foot"], 2)
    else:       # tucked
        for x in (45, 55):
            o += ell(x, 81, 3.6, 2.4, H["foot"], H["beak_ol"], 1.8)
    return svg(100, 100, o)


# ------------------------------------------------------------------ hearts --
HEART = "M20,32 C9,25 3,18 3,11.5 C3,6 7,3 11.5,3 C15.5,3 18.5,5.5 20,9 C21.5,5.5 24.5,3 28.5,3 C33,3 37,6 37,11.5 C37,18 31,25 20,32 Z"


def heart(full):
    _cid[0] = 0
    if full:
        o = path(HEART, "#ff4d6a", "#a8213b", 5.4)
        o += clip(f'<path d="{HEART}"/>', ell(14, 24, 18, 14, "#d9344f") + ell(18, 16, 19, 14, "#ff4d6a"))
        o += ell(11.5, 10, 4, 2.6, "#ffb3c1", rot=-30)
    else:
        o = path(HEART, "#e9dfe8", "#8e7c8c", 5.4, extra=' fill-opacity="0.8"')
        o += path("M20,26 C13,21 9,17 9,12.5", fill="none", ol="#c9b8c6", sw=2.2)
    return svg(40, 36, o)


# -------------------------------------------------------------------- icon --
def icon():
    _cid[0] = 100
    bg, bg_ol, bg2 = "#22306e", "#131b48", "#2c3d86"
    o = f'<circle cx="128" cy="128" r="120" fill="{bg}" stroke="{bg_ol}" stroke-width="9"/>'
    o += f'<circle cx="128" cy="128" r="104" fill="{bg2}" opacity="0.55"/>'
    for (x, y, r) in ((58, 132, 2.6), (190, 40, 2.2), (214, 160, 2.8), (100, 40, 2), (40, 170, 2), (150, 30, 1.8)):
        o += f'<circle cx="{x}" cy="{y}" r="{r}" fill="#fff3d2" opacity="0.9"/>'
    o += path(star_d(124, 46, 6, 2.2, 4), "#fff3d2")
    # crescent moon (top-left)
    moon = "M88,46 A30,30 0 1 0 108,98 A24,24 0 1 1 88,46 Z"
    o += path(moon, "#ffe7a0", "#c9a24a", 4)
    # Juni's head + scarf (shares Juni's geometry)
    hd = scarf_band() + head("idle")
    o += g(hd, "translate(-96 50) scale(2.35)")
    # a gold note at the top-right
    c = note(0, with_defs=False).split(">", 1)[1].rsplit("</svg>", 1)[0]
    o += g(c, "translate(150 52) scale(1.25)")
    return svg(256, 256, o, HALO)


# -------------------------------------------------------------------- main --
def main():
    os.makedirs(OUT, exist_ok=True)
    for p in ("idle", "walk1", "walk2", "happy", "hurt", "sleep"):
        write(f"juni_{p}.svg", juni(p))
    write("soot_body.svg", soot_body())
    write("soot_face.svg", soot_face(False))
    write("soot_face_dizzy.svg", soot_face(True))
    for k in range(4):
        write(f"note_{k}.svg", note(k))
    write("cocoa.svg", cocoa())
    for fr in ("fly1", "fly2", "catch"):
        write(f"hoot_{fr}.svg", hoot(fr))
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
