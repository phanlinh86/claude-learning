#!/usr/bin/env python3
"""Character / UI art generator for Suri's Candy Cards (character artist A). 100 % original art.

Writes (relative to game/assets/default/):
  characters/suri_body_{sit,hop,hang}.svg   0 0 256 256
        Suri the little candy-maker penguin (navy-slate back, white belly, mint apron with a cream bow at the back and a
        lollipop pocket badge, peach-coral webbed feet), 3/4 view facing RIGHT, no head, no right flipper, no tail
        (code draws the pointing flipper + the little tail). The torso path is byte-identical in every frame.
        sit/hop: feet-seat (128,244), neck socket (128,118), shoulder (152,136), tail root (84,220).
        hang: flipper-tip point (128,18) (both flippers on the balloon string), socket (128,118), tail root (84,200).
  characters/suri_head_{idle,blink,talk,happy,cheer,think,oops}.svg   0 0 192 192
        Same round navy head + white heart-shaped face + cream chef's bandana (knot at the back) in every mood; the
        peach beak opens to talk / cheer. Neck joint (96,172) sits just inside the round chin.
        Head box side in game = HEAD_SCALE * body h  (SC.SuriArt.ANCHORS.headScale).
  characters/suri_title.svg   0 0 320 480   Suri hanging from the balloon string with one flipper, waving the other
        (string end at the top-left (38,14) = where render.js's _hangingBao joins its own string)
  characters/ptero.svg, ptero_flap.svg       0 0 256 192  a bunch of 5 cotton-candy balloons, ribbons gathered into one
        knot: FEET ANCHOR (128,158) = where the string leaves the knot (straight down). flap = the bunch swayed
  characters/ptero_baby.svg, ptero_baby_flap.svg  0 0 128 128  little bluebird facing right, feet (64,122);
        flap = wings up
  characters/trike.svg, trike_hop.svg        0 0 192 128  cotton-candy lamb facing right, feet on the bottom edge (y 123);
        hop = legs tucked, happy face
  characters/dragonfly.svg                   0 0 128 128  lollipop butterfly (swirl wings), centred (64,64)
  ui/star.svg, ui/star_empty.svg            0 0 64 64   candy-gold star / empty sugar star
  icon.svg                                  0 0 512 512   Suri's face + a candy card under a candy-shop awning (full bleed)

Usage: python3 tools/art_suri.py [outDir]
Rules (docs/DESIGN.md §3): flat cartoon, ~4 px warm cocoa outline #4A2E3A (never black), one-step cel shading,
no <text>/fonts/scripts/external refs, no filters, width/height = viewBox. Deterministic output.
"""
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'game', 'assets', 'default')

# ---------------------------------------------------------------- palette (DESIGN.md §3)
G = {
    'navy': '#3E4C6E', 'navySh': '#2F3A57', 'navyHi': '#5A6A90',
    'belly': '#FBFAF7', 'bellySh': '#E4E2EA',
    'beak': '#F5A97F', 'beakSh': '#E08A62', 'beakHi': '#FBCBAE',
    'cheek': '#F7B5B5',
    'mint': '#9ED9C8', 'mintSh': '#7CC2AF', 'mintHi': '#C9EDE2',
    'cream': '#FFF3DC', 'creamSh': '#EBD8B6', 'caramel': '#D9A066', 'caramelSh': '#B98048',
    'rose': '#F2B8B0', 'roseCr': '#F7D6D0',
    'line': '#4A2E3A', 'eye': '#2A2233', 'hi': '#FFFFFF',
    'mouth': '#A44A5A', 'tongue': '#F28C9A',
    'rope': '#FFF3DC', 'ropeDk': '#B98A7A',
}
LW = 4.2                 # outline in body units (viewBox 256)
HEAD_SCALE = 0.52        # head box side / body h
HK = HEAD_SCALE * 256 / 192   # body units per head unit (0.693)
LWH = round(LW / HK, 2)  # head outline in head units so it matches the body outline on screen
FEET, SOCKET, SHOULDER, TAIL = (128, 244), (128, 118), (152, 136), (84, 220)
HAND, HANG_TAIL = (128, 18), (84, 200)
JOINT = (96, 172)
PTERO_FEET = (128, 158)


def f(v):
    s = ('%.2f' % v).rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def svg(w, h, body, defs=''):
    d = f'<defs>{defs}</defs>' if defs else ''
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">'
            f'{d}{body}</svg>\n')


def write(rel, text):
    p = os.path.join(OUT, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'w') as fh:
        fh.write(text)


def ell(cx, cy, rx, ry, extra=''):
    return f'<ellipse cx="{f(cx)}" cy="{f(cy)}" rx="{f(rx)}" ry="{f(ry)}" {extra}/>'


def circ(cx, cy, r, extra=''):
    return f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}" {extra}/>'


def path(d, extra=''):
    return f'<path d="{d}" {extra}/>'


def stroke(col, w, fill='none'):
    return f'fill="{fill}" stroke="{col}" stroke-width="{f(w)}" stroke-linecap="round" stroke-linejoin="round"'


def filled(fill, line, w=LW):
    return f'fill="{fill}" stroke="{line}" stroke-width="{f(w)}" stroke-linejoin="round"'


def poly(pts, close=True):
    return 'M' + ' L'.join(f'{f(x)},{f(y)}' for x, y in pts) + (' Z' if close else '')


def ell_d(cx, cy, rx, ry):
    return (f'M{f(cx - rx)},{f(cy)} A{f(rx)},{f(ry)} 0 1 0 {f(cx + rx)},{f(cy)} '
            f'A{f(rx)},{f(ry)} 0 1 0 {f(cx - rx)},{f(cy)} Z')


def rot(deg, cx, cy):
    return f'transform="rotate({f(deg)} {f(cx)} {f(cy)})"'


def qpt(pts, t):
    if len(pts) == 2:
        return (pts[0][0] + (pts[1][0] - pts[0][0]) * t, pts[0][1] + (pts[1][1] - pts[0][1]) * t)
    a, b, c = pts
    m = 1 - t
    return (m * m * a[0] + 2 * m * t * b[0] + t * t * c[0], m * m * a[1] + 2 * m * t * b[1] + t * t * c[1])


def rounded_star(cx, cy, ro, ri, rr=0.18, rot_=-90):
    pts = []
    for i in range(10):
        r = ro if i % 2 == 0 else ri
        a = math.radians(rot_ + i * 36)
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    d = ''
    for i in range(10):
        p = pts[i]
        if i % 2 == 0:
            a, b = pts[i - 1], pts[(i + 1) % 10]
            s = (p[0] + (a[0] - p[0]) * rr, p[1] + (a[1] - p[1]) * rr)
            e = (p[0] + (b[0] - p[0]) * rr, p[1] + (b[1] - p[1]) * rr)
            d += ('M' if not d else ' L') + f'{f(s[0])},{f(s[1])} Q{f(p[0])},{f(p[1])} {f(e[0])},{f(e[1])}'
        else:
            d += f' L{f(p[0])},{f(p[1])}'
    return d + ' Z'


def sparkle(x, y, r, col='#FFFFFF', extra=''):
    return path(f'M{f(x)},{f(y - r)} Q{f(x)},{f(y)} {f(x + r)},{f(y)} Q{f(x)},{f(y)} {f(x)},{f(y + r)} '
                f'Q{f(x)},{f(y)} {f(x - r)},{f(y)} Q{f(x)},{f(y)} {f(x)},{f(y - r)} Z', f'fill="{col}" {extra}')


def union(ds, fill, line=G['line'], lw=LW):
    """Several closed shapes drawn as ONE outlined blob: all outlines (2·lw strokes) first, then all fills."""
    g = ''.join(path(d, f'fill="{line}" stroke="{line}" stroke-width="{f(2 * lw)}" stroke-linejoin="round"') for d in ds)
    g += ''.join(path(d, f'fill="{fill}"') for d in ds)
    return g


def spiral(cx, cy, R, turns=2.4, r0=1.5, phase=0.0, n=60):
    pts = []
    for i in range(n + 1):
        t = i / n
        a = phase + t * turns * 2 * math.pi
        r = r0 + (R - r0) * t
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return poly(pts, close=False)


# ======================================================================= penguin parts (body units)
def flipper_d(pts, w0, w1, bulge):
    """Closed flipper blade along the quadratic through pts: width w0 at the root, bulging, w1 at the tip
    (plus the round tip circle returned separately)."""
    n = 18
    C = [qpt(pts, i / n) for i in range(n + 1)]
    L, R = [], []
    for i in range(n + 1):
        a, b = C[max(0, i - 1)], C[min(n, i + 1)]
        tx, ty = b[0] - a[0], b[1] - a[1]
        tl = math.hypot(tx, ty) or 1
        tx, ty = tx / tl, ty / tl
        t = i / n
        w = (w0 + (w1 - w0) * t + bulge * math.sin(math.pi * t)) / 2
        L.append((C[i][0] + ty * w, C[i][1] - tx * w))
        R.append((C[i][0] - ty * w, C[i][1] + tx * w))
    tip = C[-1]
    return poly(L + R[::-1]), ell_d(tip[0], tip[1], w1 / 2, w1 / 2), L, R


def flipper(pts, w0=24, w1=14, bulge=9, far=False, lw=LW):
    """Navy flipper with a soft light edge along one side and a darker underside line."""
    body, tip, L, R = flipper_d(pts, w0, w1, bulge)
    g = union([body, tip], G['navySh'] if far else G['navy'], G['line'], lw)
    if not far:
        g += path(poly(L[3:-2], close=False), stroke(G['navyHi'], 3.2 * lw / LW) + ' opacity="0.9"')
    return g


def tip_point(pts):
    return pts[-1]


def webfoot(x, y, L, ang, far=False):
    """Peach-coral webbed foot, heel at (x, y), toes toward ang (deg), length L; three round toes + web creases."""
    k = L / 36
    d = (f'M0,{f(-7 * k)} C{f(10 * k)},{f(-12 * k)} {f(22 * k)},{f(-13 * k)} {f(30 * k)},{f(-11 * k)} '
         f'Q{f(37 * k)},{f(-9 * k)} {f(34 * k)},{f(-3 * k)} Q{f(40 * k)},{f(0)} {f(35 * k)},{f(4 * k)} '
         f'Q{f(39 * k)},{f(9 * k)} {f(32 * k)},{f(11 * k)} Q{f(24 * k)},{f(13 * k)} {f(16 * k)},{f(11 * k)} '
         f'C{f(8 * k)},{f(10 * k)} {f(2 * k)},{f(9 * k)} 0,{f(7 * k)} Z')
    g = f'<g transform="translate({f(x)},{f(y)}) rotate({f(ang)})">'
    g += path(d, filled(G['beakSh'] if far else G['beak'], G['line'], LW))
    if not far:
        g += path(f'M{f(6 * k)},{f(-4 * k)} Q{f(16 * k)},{f(-8 * k)} {f(26 * k)},{f(-7 * k)}', stroke(G['beakHi'], 3) + ' opacity="0.9"')
    for yy in (-4, 4):
        g += path(f'M{f(18 * k)},{f(yy * 0.4 * k)} L{f(30 * k)},{f(yy * k)}', stroke(G['beakSh'] if not far else G['line'], 2) + ' opacity="0.7"')
    g += '</g>'
    return g


# ======================================================================= BODY (0 0 256 256)
TORSO_D = ('M128,106 C160,106 176,124 180,150 C184,176 194,196 193,220 C192,243 166,250 128,250 '
           'C90,250 64,243 63,220 C62,196 72,176 76,150 C80,124 96,106 128,106 Z')


def bow(cx, cy, s=1.0):
    """Cream apron bow (two loops, a knot, two short tails) tied at the back."""
    ln = G['line']
    g = ''
    g += path(f'M{f(cx)},{f(cy)} L{f(cx - 10 * s)},{f(cy + 22 * s)} L{f(cx - 2 * s)},{f(cy + 18 * s)} Z', filled(G['creamSh'], ln, 3))
    g += path(f'M{f(cx)},{f(cy)} L{f(cx + 6 * s)},{f(cy + 24 * s)} L{f(cx + 12 * s)},{f(cy + 18 * s)} Z', filled(G['creamSh'], ln, 3))
    g += path(f'M{f(cx)},{f(cy)} C{f(cx - 10 * s)},{f(cy - 18 * s)} {f(cx - 26 * s)},{f(cy - 12 * s)} {f(cx - 22 * s)},{f(cy)} '
              f'C{f(cx - 26 * s)},{f(cy + 12 * s)} {f(cx - 10 * s)},{f(cy + 14 * s)} {f(cx)},{f(cy)} Z', filled(G['cream'], ln, 3))
    g += path(f'M{f(cx)},{f(cy)} C{f(cx + 6 * s)},{f(cy - 18 * s)} {f(cx + 22 * s)},{f(cy - 16 * s)} {f(cx + 20 * s)},{f(cy - 4 * s)} '
              f'C{f(cx + 20 * s)},{f(cy + 8 * s)} {f(cx + 6 * s)},{f(cy + 10 * s)} {f(cx)},{f(cy)} Z', filled(G['cream'], ln, 3))
    g += path(f'M{f(cx - 6 * s)},{f(cy - 3 * s)} Q{f(cx - 14 * s)},{f(cy - 6 * s)} {f(cx - 17 * s)},{f(cy)}', stroke(G['creamSh'], 2.2))
    g += ell(cx, cy, 5.5 * s, 6 * s, filled(G['cream'], ln, 3))
    return g


def lollipop_badge(cx, cy):
    """A tiny cream pocket on the apron with a lollipop (caramel stick, rose-and-cream swirl) peeking out."""
    ln = G['line']
    g = path(f'M{cx + 5},{cy - 4} L{cx + 7},{cy - 22}', stroke(ln, 6.4)) + path(f'M{cx + 5},{cy - 4} L{cx + 7},{cy - 22}', stroke(G['cream'], 3))
    g += circ(cx + 7, cy - 27, 8.5, filled(G['rose'], ln, 3))
    g += path(spiral(cx + 7, cy - 27, 6.2, 1.7, 0.6, 0.4, 30), stroke(G['cream'], 2.4))
    g += circ(cx + 4.5, cy - 30, 1.8, f'fill="{G["hi"]}"')
    pocket = f'M{cx - 13},{cy - 6} L{cx + 13},{cy - 6} L{cx + 12},{cy + 10} Q{cx},{cy + 16} {cx - 12},{cy + 10} Z'
    g += path(pocket, filled(G['cream'], ln, 3))
    g += path(f'M{cx - 10},{cy - 2} L{cx + 10},{cy - 2}', stroke(G['caramel'], 1.8) + ' stroke-dasharray="3 3"')
    return g


def torso(uid):
    """Penguin torso: navy back, white belly, mint apron (bib, scalloped hem, pocket with a lollipop), cream bow at the
    back; identical in every frame."""
    defs = f'<clipPath id="{uid}t"><path d="{TORSO_D}"/></clipPath>'
    ln = G['line']
    g = bow(70, 196)
    g += path(TORSO_D, filled(G['navy'], ln, LW))
    g += f'<g clip-path="url(#{uid}t)">'
    g += path('M60,140 C76,176 80,214 106,256 L50,256 Z', f'fill="{G["navySh"]}" opacity="0.8"')            # back shade
    g += ell(102, 132, 16, 10, f'fill="{G["navyHi"]}" opacity="0.7" {rot(-30, 102, 132)}')                   # shoulder light
    g += ell(146, 192, 46, 62, f'fill="{G["belly"]}"')                                                         # white belly
    g += path('M184,160 C196,200 190,240 160,256 L200,256 L200,150 Z', f'fill="{G["bellySh"]}"')
    # apron: neck straps, bib, skirt with a scalloped hem
    g += path('M124,152 L116,112 M166,148 L164,112', stroke(ln, 9.5)) + path('M124,152 L116,112 M166,148 L164,112', stroke(G['mint'], 5))
    bib = 'M118,150 Q144,144 168,146 L172,186 L116,190 Z'
    skirt = ('M104,186 Q146,178 192,184 L200,236 Q192,244 184,236 Q176,246 166,238 Q156,248 146,240 Q136,250 126,241 '
             'Q116,250 106,240 Q98,246 92,238 L96,210 Z')
    g += path(skirt, filled(G['mint'], ln, 3.4))
    g += path('M182,190 L190,236 Q184,242 176,236 Z', f'fill="{G["mintSh"]}" opacity="0.8"')
    g += path(bib, filled(G['mint'], ln, 3.4))
    g += path('M122,155 Q144,150 164,151', stroke(G['mintHi'], 2.4))
    # waist tie running round to the bow at the back
    g += path('M60,196 Q100,182 196,186', stroke(ln, 10)) + path('M60,196 Q100,182 196,186', stroke(G['mintSh'], 5.4))
    g += '</g>'
    g += path(TORSO_D, f'fill="none" stroke="{ln}" stroke-width="{f(LW)}" stroke-linejoin="round"')
    g += lollipop_badge(156, 216)
    return defs, g


def body_parts(pose, uid):
    defs, tg = torso(uid)
    g = ''
    if pose == 'sit':
        g += tg
        g += webfoot(166, 236, 34, -18, far=True)
        g += webfoot(136, 244, 40, 2)
        g += flipper([(92, 150), (68, 182), (78, 212)], 18, 11, 6)
    elif pose == 'hop':
        g += webfoot(144, 236, 30, 44, far=True)
        g += webfoot(112, 238, 32, 30)
        g += tg
        g += flipper([(98, 146), (64, 136), (44, 104)], 22, 13, 8)
    elif pose == 'hang':
        g += flipper([(150, 140), (196, 76), (136, 18)], 20, 13, 7, far=True)
        g += flipper([(100, 146), (56, 82), (120, 28)], 22, 13, 8)
        g += webfoot(140, 240, 30, 70, far=True)
        g += webfoot(112, 242, 32, 62)
        g += tg
    elif pose == 'title':
        g += webfoot(140, 240, 30, 70, far=True)
        g += webfoot(112, 242, 32, 62)
        g += tg
    return defs, g


def gen_body():
    for pose in ('sit', 'hop', 'hang'):
        d, g = body_parts(pose, 'b' + pose[:2])
        write(f'characters/suri_body_{pose}.svg', svg(256, 256, g, d))


# ======================================================================= HEAD (0 0 192 192)
SKULL_D = ell_d(98, 106, 74, 68)           # x 24..172, y 38..174 (the joint (96,172) sits just inside the chin)
MASK_D = ('M60,126 C52,98 68,78 93,80 C104,81 112,88 117,94 C124,84 138,78 155,82 C178,90 180,120 170,142 '
          'C158,166 128,177 102,176 C76,175 62,154 60,126 Z')
EYE_N = (93, 114, 14, 16)
EYE_F = (141, 110, 12, 15)


def bandana():
    """Cream chef's bandana over the crown, caramel dots, a hem, and a knot with two tails at the back (left)."""
    ln = G['line']
    cap = 'M26,90 C26,54 60,36 99,36 C138,36 170,54 172,86 C142,70 58,70 26,90 Z'
    g = path(cap, filled(G['cream'], ln, LWH))
    g += path('M36,80 C72,62 132,60 164,78', stroke(G['creamSh'], 5) + ' opacity="0.9"')
    for (x, y) in ((62, 54), (94, 46), (126, 48), (152, 60), (78, 64), (112, 60), (142, 70)):
        g += circ(x, y, 3.2, f'fill="{G["caramel"]}" opacity="0.75"')
    g += ell(74, 50, 14, 6, f'fill="{G["hi"]}" opacity="0.7" {rot(-18, 80, 54)}')
    # knot at the back (left) + two tails
    g += path('M30,80 C16,74 6,84 5,96 C14,96 22,90 28,86 Z', filled(G['creamSh'], ln, LWH * 0.8))
    g += path('M32,86 C22,92 16,106 18,116 C26,110 32,100 36,90 Z', filled(G['cream'], ln, LWH * 0.8))
    g += ell(32, 82, 9, 8, filled(G['cream'], ln, LWH * 0.8))
    return g


def eye_open(e, look=(1.5, -1.0), wide=1.0):
    cx, cy, rx, ry = e
    rx, ry = rx * wide, ry * wide
    g = ell(cx, cy, rx, ry, filled(G['hi'], G['line'], 2.8))
    px, py = cx + look[0] * 0.7, cy + look[1] * 0.7
    g += ell(px, py, rx * 0.76, ry * 0.8, f'fill="{G["eye"]}"')
    g += ell(px - rx * 0.26, py - ry * 0.3, rx * 0.36, ry * 0.3, f'fill="{G["hi"]}"')
    g += circ(px + rx * 0.28, py + ry * 0.36, rx * 0.15, f'fill="{G["hi"]}" opacity="0.9"')
    return g


def eye_closed(e, kind):
    cx, cy, rx, ry = e
    w = rx * 1.05
    if kind == 'happy':   # ^ ^
        d = f'M{f(cx - w)},{f(cy + 5)} Q{f(cx)},{f(cy - 12)} {f(cx + w)},{f(cy + 5)}'
    else:
        d = f'M{f(cx - w)},{f(cy)} Q{f(cx)},{f(cy + 8)} {f(cx + w)},{f(cy)}'
    return path(d, stroke(G['line'], 4.4))


def brow(e, up=0.0, tilt=0.0):
    cx, cy, rx, ry = e
    y = cy - ry - 6 - up
    hw = rx * 0.75
    return path(f'M{f(cx - hw)},{f(y + tilt)} Q{f(cx)},{f(y - 4)} {f(cx + hw)},{f(y - tilt)}', stroke(G['line'], 3.6))


def beak(kind):
    """Peach-coral beak between the eyes, pointing right; it opens for talk / big / cheer / o."""
    ln, B, Bs, Bh = G['line'], G['beak'], G['beakSh'], G['beakHi']
    w = LWH * 0.8
    if kind in ('smile', 'hmm'):
        tilt = -3 if kind == 'hmm' else 0
        d = (f'M114,{129 + tilt} C119,120 134,120 146,{129 + tilt * 0.3} C139,137 124,140 114,{135 + tilt} Z')
        g = path(d, filled(B, ln, w))
        g += path(f'M116,{132.5 + tilt} Q130,{133.5 + tilt * 0.5} 144,{130 + tilt * 0.3}', stroke(Bs, 2.2))
        g += path(f'M121,{125 + tilt} Q129,{122 + tilt} 137,{124 + tilt}', stroke(Bh, 2.6))
        if kind == 'smile':
            g += path('M110,138 Q114,142 119,140', stroke(ln, 2.6))
        return g
    open_ = {'talk': 7, 'o': 5, 'big': 12, 'cheer': 16}[kind]
    up = f'M113,126 C118,117 134,117 146,124 C138,128 123,129 113,130 Z'
    lo = (f'M112,132 C122,{132 + open_ * 0.3} 134,{132 + open_ * 0.6} 144,{134 + open_ * 0.7} '
          f'C136,{140 + open_} 118,{142 + open_} 112,{136 + open_ * 0.4} Z')
    g = path(f'M112,129 C124,128 138,127 146,{128 + open_ * 0.4} C140,{136 + open_ * 0.9} 120,{138 + open_} 112,{134 + open_ * 0.5} Z',
             filled(G['mouth'], ln, w))
    if open_ >= 7:
        g += ell(126, 132 + open_ * 0.75, 8 + open_ * 0.3, 3 + open_ * 0.2, f'fill="{G["tongue"]}"')
    g += path(lo, filled(Bs, ln, w))
    g += path(up, filled(B, ln, w))
    g += path('M120,122 Q128,119 136,121', stroke(Bh, 2.6))
    return g


def cheeks(k=1.0):
    return (ell(72, 142, 12 * k, 7.5 * k, f'fill="{G["cheek"]}" opacity="0.95"') +
            ell(162, 134, 6.5 * k, 4.8 * k, f'fill="{G["cheek"]}" opacity="0.9"'))


def head_parts(face, uid, cheek=1.0, brows='', mouth_kind='smile'):
    defs = (f'<clipPath id="{uid}s"><path d="{SKULL_D}"/></clipPath>')
    g = path(SKULL_D, filled(G['navy'], G['line'], LWH))
    g += f'<g clip-path="url(#{uid}s)">'
    g += path('M176,90 C178,150 140,188 60,184 L60,196 L196,196 L196,90 Z', f'fill="{G["navySh"]}" opacity="0.75"')
    g += path(MASK_D, f'fill="{G["belly"]}"')
    g += path('M174,120 C166,152 140,172 108,176 L176,182 Z', f'fill="{G["bellySh"]}"')
    g += '</g>'
    g += path(MASK_D, f'fill="none" stroke="{G["navySh"]}" stroke-width="1.6" opacity="0.5"')
    g += path(SKULL_D, f'fill="none" stroke="{G["line"]}" stroke-width="{f(LWH)}"')
    g += bandana()
    g += cheeks(cheek)
    g += brows
    g += face
    g += beak(mouth_kind)
    return defs, g


HEAD_POSES = {   # face, cheek, brows, mouth
    'idle':  (eye_open(EYE_N) + eye_open(EYE_F), 1.0, '', 'smile'),
    'blink': (eye_closed(EYE_N, 'blink') + eye_closed(EYE_F, 'blink'), 1.0, '', 'smile'),
    'talk':  (eye_open(EYE_N) + eye_open(EYE_F), 1.0, '', 'talk'),
    'happy': (eye_open(EYE_N, (1.5, -1), 1.1) + eye_open(EYE_F, (1.5, -1), 1.1), 1.2, '', 'big'),
    'cheer': (eye_closed(EYE_N, 'happy') + eye_closed(EYE_F, 'happy'), 1.3, '', 'cheer'),
    'think': (eye_open(EYE_N, (3.5, -5)) + eye_open(EYE_F, (3.5, -5)), 1.0, brow(EYE_F, 2, 2.5), 'hmm'),
    'oops':  (eye_open(EYE_N, (0.5, 0), 1.1) + eye_open(EYE_F, (0.5, 0), 1.1), 1.0,
              brow(EYE_N, 2, 3) + brow(EYE_F, 3, -3), 'o'),
}


def gen_head():
    for name, (face, ck, br, mk) in HEAD_POSES.items():
        d, g = head_parts(face, 'h' + name[:2], ck, br, mk)
        write(f'characters/suri_head_{name}.svg', svg(192, 192, g, d))


# ======================================================================= ARM (python port of suri_art.js)
def arm_svg(sx, sy, ang, ln, s):
    dx, dy = math.cos(ang), math.sin(ang)
    nx, ny = -dy, dx
    if ny < -0.3:
        nx, ny = -nx, -ny
    up = max(0.0, min(1.0, (-dy - 0.45) / 0.5))
    bend = 0.14 * ln * (1 + 1.3 * up)
    ex, ey = sx + dx * ln * 0.5 + nx * bend * 2, sy + dy * ln * 0.5 + ny * bend * 2
    hx, hy = sx + dx * ln, sy + dy * ln
    return flipper([(sx, sy), (ex, ey), (hx, hy)], 22 * s, 14 * s, 9 * s, lw=LW * s)


# ======================================================================= TITLE (0 0 320 480)
def rope_svg(d, w=6):
    return (path(d, stroke(G['ropeDk'], w + 4)) + path(d, stroke(G['rope'], w)) +
            path(d, stroke(G['rose'], w * 0.4) + f' stroke-dasharray="{f(w * 0.9)} {f(w * 1.4)}" opacity="0.9"'))


def head_group(face, uid, cx, cy, scale, rot_=0.0, cheek=1.0, brows='', mk='smile'):
    d, g = head_parts(face, uid, cheek, brows, mk)
    return d, (f'<g transform="translate({f(cx)},{f(cy)}) rotate({f(rot_)}) scale({f(scale)}) '
               f'translate({-JOINT[0]},{-JOINT[1]})">{g}</g>')


def gen_title():
    s = 1.1
    ox, oy = 150 - 128 * s, 262 - 118 * s
    W = lambda bx, by: (ox + bx * s, oy + by * s)
    defs, body = body_parts('title', 'tt')
    hd, head = head_group(eye_open(EYE_N, (1.5, -1), 1.1) + eye_open(EYE_F, (1.5, -1), 1.1),
                          'th', 150, 262, HK * s, -4, 1.2, '', 'big')
    grip = W(74, 22)
    g = rope_svg(f'M38,14 Q{f(grip[0] - 30)},{f(grip[1] * 0.45)} {f(grip[0])},{f(grip[1])}')
    g += f'<g transform="translate({f(ox)},{f(oy)}) scale({f(s)})">{body}</g>'
    g += rope_svg(f'M{f(grip[0])},{f(grip[1])} Q{f(grip[0] + 4)},{f(grip[1] + 30)} {f(grip[0] - 6)},{f(grip[1] + 52)}', 5)
    g += flipper([W(100, 146), W(58, 86), grip], 22 * s, 14 * s, 8 * s, lw=LW * s)
    g += head
    # wrap of the string over the flipper tip
    g += path(f'M{f(grip[0] - 9)},{f(grip[1] - 3)} Q{f(grip[0])},{f(grip[1] + 4)} {f(grip[0] + 9)},{f(grip[1] - 2)}',
              stroke(G['ropeDk'], 6)) + path(f'M{f(grip[0] - 9)},{f(grip[1] - 3)} Q{f(grip[0])},{f(grip[1] + 4)} {f(grip[0] + 9)},{f(grip[1] - 2)}', stroke(G['rope'], 3))
    # far (right) flipper waving
    sh = W(152, 136)
    ang = -0.75
    L = 86 * s
    hx, hy = sh[0] + math.cos(ang) * L, sh[1] + math.sin(ang) * L
    g += arm_svg(sh[0], sh[1], ang, L, s)
    g += path(f'M{f(hx + 18)},{f(hy - 12)} q8,6 4,16 M{f(hx + 26)},{f(hy - 22)} q12,10 6,26',
              stroke('#FFFFFF', 3.4) + ' opacity="0.9"')
    g += sparkle(hx - 18, hy - 30, 9, '#FFD86B') + sparkle(hx + 34, hy + 30, 6, G['hi'])
    write('characters/suri_title.svg', svg(320, 480, g, defs + hd))


# ======================================================================= CRITTERS
DL = G['line']


def toon_eye(cx, cy, r, look=(0.6, -0.3), ring=True):
    g = circ(cx, cy, r, filled(G['hi'], DL, 2.2)) if ring else ''
    px, py = cx + look[0] * r * 0.35, cy + look[1] * r * 0.35
    g += circ(px, py, r * 0.7, f'fill="{G["eye"]}"')
    g += circ(px - r * 0.25, py - r * 0.28, r * 0.28, f'fill="{G["hi"]}"')
    g += circ(px + r * 0.24, py + r * 0.26, r * 0.12, f'fill="{G["hi"]}"')
    return g


def puff_ds(cx, cy, r, n, br, ph=0.0, sq=1.0):
    """A cotton-candy cloud puff: a main circle + n bumps round it (list of closed path ds)."""
    ds = [ell_d(cx, cy, r, r * sq)]
    for i in range(n):
        a = ph + i * 2 * math.pi / n
        ds.append(ell_d(cx + math.cos(a) * r * 0.86, cy + math.sin(a) * r * 0.86 * sq, br, br))
    return ds


BAL = [  # cx, cy, r, colour, shade, phase   (back row first)
    (86, 64, 26, '#DCCBF0', '#C3AEE2', 0.3),     # lilac-cream
    (170, 64, 26, '#C4EBDD', '#A3D9C6', 0.9),    # mint-cream
    (128, 48, 28, '#FBE7A6', '#EFD07C', 0.0),    # butter-cream
    (102, 104, 25, '#F9CCD6', '#EDAABB', 0.5),   # rose-cream
    (156, 104, 25, '#CDE6F6', '#A9D0EA', 1.2),   # sky-cream
]
KNOT = (128, 150)


def balloons(sway):
    lw = 3.6
    g = ''
    kx, ky = KNOT
    fx, fy = PTERO_FEET
    off = []
    for i, (cx, cy, r, c, sh, ph) in enumerate(BAL):
        dx = sway * (6 + (cy < 80) * 4) * (1 if i % 2 == 0 else 0.7)
        dy = -sway * 3 * (i % 2)
        off.append((cx + dx, cy + dy))
    # ribbons from each balloon's nub to the knot (behind the balloons)
    for i, (cx, cy, r, c, sh, ph) in enumerate(BAL):
        bx, by = off[i]
        nx, ny = bx, by + r + 6
        mx = (nx + kx) / 2 + (8 if bx < kx else -8) * (1 - sway * 0.5)
        d = f'M{f(nx)},{f(ny)} Q{f(mx)},{f((ny + ky) / 2)} {f(kx)},{f(ky)}'
        g += path(d, stroke(DL, 4.4)) + path(d, stroke(G['rope'], 2))
    for i, (cx, cy, r, c, sh, ph) in enumerate(BAL):
        bx, by = off[i]
        ds = puff_ds(bx, by, r, 7, r * 0.42, ph)
        cid = f'bl{i}{int(sway * 10)}'
        g += f'<clipPath id="{cid}">' + ''.join(path(d) for d in ds) + '</clipPath>'
        g += union(ds, c, DL, lw * 0.5 + 0.9)
        g += f'<g clip-path="url(#{cid})">'
        g += ell(bx + r * 0.45, by + r * 0.55, r * 1.05, r * 0.7, f'fill="{sh}" opacity="0.9"')
        g += ell(bx - r * 0.38, by - r * 0.42, r * 0.36, r * 0.24, f'fill="#FFFFFF" opacity="0.85" {rot(-35, bx - r * 0.38, by - r * 0.42)}')
        g += circ(bx - r * 0.66, by - r * 0.02, r * 0.1, 'fill="#FFFFFF" opacity="0.8"')
        g += '</g>'
        # little tie nub
        g += path(f'M{f(bx - 4)},{f(by + r + 7)} L{f(bx)},{f(by + r + 1)} L{f(bx + 4)},{f(by + r + 7)} Z', filled(sh, DL, 2.2))
    # the front balloon smiles
    bx, by = off[3]
    g += path(f'M{f(bx - 8)},{f(by - 2)} q3,-4 6,0 M{f(bx + 4)},{f(by - 2)} q3,-4 6,0', stroke(DL, 2.6))
    g += path(f'M{f(bx - 5)},{f(by + 6)} q5,6 11,0', stroke(DL, 2.6))
    g += ell(bx - 12, by + 4, 3.6, 2.4, f'fill="{G["cheek"]}"') + ell(bx + 14, by + 4, 3.6, 2.4, f'fill="{G["cheek"]}"')
    # ribbon bow at the knot + the string stub straight down to the anchor
    g += path(f'M{kx},{ky} C{kx - 6},{ky - 12} {kx - 20},{ky - 6} {kx - 14},{ky + 2} C{kx - 10},{ky + 6} {kx - 4},{ky + 2} {kx},{ky} Z',
              filled(G['rose'], DL, 2.4))
    g += path(f'M{kx},{ky} C{kx + 6},{ky - 12} {kx + 20},{ky - 6} {kx + 14},{ky + 2} C{kx + 10},{ky + 6} {kx + 4},{ky + 2} {kx},{ky} Z',
              filled(G['rose'], DL, 2.4))
    g += path(f'M{kx - 2},{ky + 2} L{kx - 8},{ky + 12} M{kx + 2},{ky + 2} L{kx + 7},{ky + 11}', stroke(G['rose'], 2.4))
    g += path(f'M{fx},{ky + 2} L{fx},{fy}', stroke(G['ropeDk'], 6)) + path(f'M{fx},{fy - 2} L{fx},{fy}', stroke(G['rope'], 3))
    g += circ(kx, ky, 4, filled(G['rose'], DL, 2.2))
    if sway:
        for (x, y) in ((36, 40), (222, 92)):
            g += sparkle(x, y, 6, '#FFFFFF')
    return g


def gen_ptero():
    note = (f'<!-- a bunch of 5 cotton-candy balloons (Suri\'s Candy Cards, artist A). viewBox 256x192. FEET ANCHOR = '
            f'({PTERO_FEET[0]},{PTERO_FEET[1]}) px: the string leaves the ribbon knot here, straight down. '
            f'Same in ptero_flap.svg (the bunch swayed). -->')
    for name, sway in (('ptero', 0.0), ('ptero_flap', 1.0)):
        s = svg(256, 192, balloons(sway))
        write(f'characters/{name}.svg', note + '\n' + s)


BB = {'blue': '#8CC4E8', 'blueSh': '#6FA8D2', 'blueHi': '#B9DDF3', 'belly': '#FFF3DC', 'leg': '#E8927A'}


def bluebird(flap):
    lw = 3.2
    g = ''
    cx, cy = 62, 80
    # legs + little toes to the feet (64,122)
    for (x0, x1) in ((56, 54), (70, 72)):
        g += path(f'M{x0},104 L{x1},121', stroke(DL, 6.2)) + path(f'M{x0},104 L{x1},121', stroke(BB['leg'], 2.6))
        g += path(f'M{x1 - 6},122 L{x1 + 7},122', stroke(DL, 5.4)) + path(f'M{x1 - 6},122 L{x1 + 7},122', stroke(BB['leg'], 2.2))
    # far wing (up when flapping)
    if flap:
        g += path(f'M58,66 C50,40 60,22 76,18 C78,34 74,52 66,68 Z', filled(BB['blueSh'], DL, lw))
    # tail feathers (left)
    g += path('M38,86 C22,80 12,70 10,62 C20,64 28,66 36,72 C28,62 26,54 28,48 C38,56 44,66 46,76 Z', filled(BB['blueSh'], DL, lw))
    # round body+head blob
    g += circ(cx, cy, 30, filled(BB['blue'], DL, lw))
    g += '<clipPath id="bbc"><circle cx="62" cy="80" r="30"/></clipPath><g clip-path="url(#bbc)">'
    g += ell(72, 96, 24, 20, f'fill="{BB["belly"]}"')
    g += path('M84,60 C98,84 90,110 60,114 L100,114 L100,60 Z', f'fill="{BB["blueSh"]}" opacity="0.45"')
    g += ell(50, 62, 12, 7, f'fill="{BB["blueHi"]}" {rot(-30, 50, 62)}')
    g += '</g>'
    # head tuft
    g += path('M58,51 C56,42 62,36 68,38 C64,42 64,46 66,51', filled(BB['blue'], DL, 2.6))
    # beak
    g += path('M88,72 L102,76 L88,82 Z', filled('#F5B87F', DL, 2.6))
    g += path('M89,77 L98,76.5', stroke('#D9915A', 1.6))
    # eye + cheek
    g += toon_eye(76, 70, 6.2, (0.7, -0.2))
    g += ell(80, 84, 4.2, 2.8, f'fill="{G["cheek"]}"')
    # near wing
    if flap:
        g += path('M52,74 C38,52 42,28 58,22 C64,38 66,58 62,78 Z', filled(BB['blue'], DL, lw))
        g += path('M52,44 L58,58 M47,52 L55,66', stroke(BB['blueSh'], 2))
        for (x, y) in ((22, 34), (104, 46)):
            g += sparkle(x, y, 5, '#FFFFFF')
    else:
        g += path('M34,88 C38,78 54,76 64,86 C62,98 50,104 40,102 C35,98 33,93 34,88 Z', filled(BB['blueSh'], DL, lw))
        g += path('M42,92 L54,88 M42,98 L52,96', stroke(BB['blue'], 2))
    return g


def gen_ptero_baby():
    write('characters/ptero_baby.svg', svg(128, 128, bluebird(False)))
    write('characters/ptero_baby_flap.svg', svg(128, 128, bluebird(True)))


LM = {'wool': '#F8E1EA', 'woolSh': '#EBC3D3', 'woolHi': '#FFFFFF', 'face': '#7A4E3A', 'faceHi': '#9A6A52',
      'hoof': '#55352A', 'earIn': '#F2B8B0'}


def lamb(hop):
    lw = 3.4
    g = ''
    r_ = -8 if hop else 0
    # legs (outside the rotation so the hooves stay on the bottom edge)
    def leg(x0, y0, x1, y1, far):
        col = LM['hoof'] if far else LM['face']
        s = path(f'M{x0},{y0} L{x1},{y1}', stroke(DL, 7.5 + 2 * lw)) + path(f'M{x0},{y0} L{x1},{y1}', stroke(col, 7.5))
        s += ell(x1, y1 + 1, 5.5, 3.6, filled(LM['hoof'], DL, 2.4))
        return s
    if hop:
        legs_far = [(70, 94, 58, 104), (120, 94, 134, 102)]
        legs_near = [(80, 98, 68, 108), (128, 98, 144, 104)]
    else:
        legs_far = [(70, 96, 66, 119), (120, 96, 124, 119)]
        legs_near = [(82, 98, 80, 120), (130, 98, 134, 120)]
    for L in legs_far:
        g += leg(*L, True)
    g += f'<g {rot(r_, 100, 80)}>'
    # tail puff
    g += union(puff_ds(38, 70, 9, 5, 5, 0.4), LM['wool'], DL, lw * 0.5 + 0.8)
    # wool body (cotton-candy cloud)
    ds = puff_ds(92, 76, 32, 10, 15, 0.2, 0.72)
    g += '<clipPath id="lmb' + str(int(hop)) + '">' + ''.join(path(d) for d in ds) + '</clipPath>'
    g += union(ds, LM['wool'], DL, lw * 0.5 + 0.9)
    g += f'<g clip-path="url(#lmb{int(hop)})">'
    g += ell(104, 104, 54, 20, f'fill="{LM["woolSh"]}"')
    for (x, y, r) in ((70, 62, 8), (96, 56, 9), (120, 64, 7), (84, 80, 6), (110, 82, 6)):
        g += circ(x, y, r, f'fill="{LM["woolHi"]}" opacity="0.6"')
    for (x, y, c) in ((64, 76, '#BDE6D8'), (102, 70, '#FBE7A6'), (124, 84, '#DCCBF0'), (82, 94, '#BDE6D8')):
        g += circ(x, y, 2.4, f'fill="{c}"')       # sugar sprinkles in the floss
    g += '</g>'
    # mint neck bow
    g += path('M128,82 C122,72 114,76 116,84 C118,92 124,88 128,82 Z', filled(G['mint'], DL, 2.4))
    g += path('M128,82 C134,74 142,78 140,86 C138,92 132,88 128,82 Z', filled(G['mint'], DL, 2.4))
    g += circ(128, 83, 3.6, filled(G['mintSh'], DL, 2))
    # head (cocoa), facing right
    hx, hy = 148, 60
    g += path(f'M{hx - 18},{hy - 2} C{hx - 30},{hy + 2} {hx - 32},{hy + 14} {hx - 22},{hy + 18} C{hx - 16},{hy + 16} {hx - 14},{hy + 8} {hx - 14},{hy + 2} Z',
              filled(LM['face'], DL, lw))     # back ear
    g += ell(hx, hy + 4, 21, 18, filled(LM['face'], DL, lw) + ' ' + rot(12, hx, hy + 4))
    g += ell(hx + 10, hy + 12, 11, 8, f'fill="{LM["faceHi"]}" {rot(12, hx + 10, hy + 12)}')
    # wool tuft on top
    g += union(puff_ds(hx - 4, hy - 14, 10, 6, 5.5, 0.6), LM['wool'], DL, lw * 0.5 + 0.8)
    g += circ(hx - 8, hy - 18, 3.4, f'fill="{LM["woolHi"]}" opacity="0.8"')
    # front ear (droopy) with pink inside
    g += path(f'M{hx - 8},{hy - 2} C{hx - 20},{hy - 4} {hx - 28},{hy + 8} {hx - 24},{hy + 14} C{hx - 16},{hy + 14} {hx - 10},{hy + 6} {hx - 6},{hy + 2} Z',
              filled(LM['face'], DL, lw))
    g += path(f'M{hx - 10},{hy + 1} C{hx - 18},{hy} {hx - 22},{hy + 8} {hx - 21},{hy + 10} C{hx - 16},{hy + 10} {hx - 12},{hy + 5} {hx - 9},{hy + 3} Z',
              f'fill="{LM["earIn"]}"')
    # face: big eye with a white ring (reads on cocoa), nose, smile, cheek
    g += toon_eye(hx + 6, hy + 1, 6.4, (0.7, -0.1))
    g += ell(hx + 17, hy + 10, 3, 2.2, filled(LM['hoof'], DL, 1.6))
    if hop:
        g += path(f'M{hx + 9},{hy + 15} C{hx + 10},{hy + 23} {hx + 18},{hy + 23} {hx + 19},{hy + 15} Z', filled(G['mouth'], DL, 2.2))
    else:
        g += path(f'M{hx + 10},{hy + 16} q4,4 8,0', stroke(DL, 2.4))
    g += ell(hx - 2, hy + 12, 4.6, 3, f'fill="{G["cheek"]}" opacity="0.95"')
    g += '</g>'
    for L in legs_near:
        g += leg(*L, False)
    if hop:
        g += path('M60,116 L52,122 M100,118 L100,126 M140,116 L148,122', stroke('#FFFFFF', 3) + ' opacity="0.9"')
    return g


def gen_trike():
    write('characters/trike.svg', svg(192, 128, lamb(False)))
    write('characters/trike_hop.svg', svg(192, 128, lamb(True)))


def butterfly():
    g = ''
    lw = 3.0
    wings = [  # cx, cy, r, fill, swirl colour, spiral phase
        (37, 46, 22, '#F7C6D2', '#FFF3DC', 0.0), (91, 46, 22, '#F7C6D2', '#FFF3DC', math.pi),
        (44, 86, 15, '#BDE6D8', '#FFF3DC', 0.6), (84, 86, 15, '#BDE6D8', '#FFF3DC', math.pi + 0.6),
    ]
    for (cx, cy, r, c, sw, ph) in wings[2:] + wings[:2]:
        g += circ(cx, cy, r, filled(c, DL, lw))
        g += path(spiral(cx, cy, r * 0.82, 2.0, 1.0, ph, 50), stroke(sw, r * 0.16))
        g += ell(cx - r * 0.35, cy - r * 0.45, r * 0.22, r * 0.14, f'fill="#FFFFFF" opacity="0.8" {rot(-35, cx - r * 0.35, cy - r * 0.45)}')
    # antennae with candy balls
    for (sx, ex, ey, col) in ((60, 48, 10, '#F7C6D2'), (68, 80, 10, '#BDE6D8')):
        d = f'M{sx},28 Q{(sx + ex) / 2},{14} {ex},{ey}'
        g += path(d, stroke(DL, 2.4))
        g += circ(ex, ey, 4.4, filled(col, DL, 2))
    # cocoa body
    g += path('M64,40 C71,40 72,60 70,80 C69,94 66,100 64,100 C62,100 59,94 58,80 C56,60 57,40 64,40 Z', filled(G['line'], DL, 2))
    g += path('M64,40 C70,40 71,60 69,80 C68,92 66,97 64,97 C62,97 60,92 59,80 C57,60 58,40 64,40 Z', 'fill="#7A4E3A"')
    for y in (58, 68, 78, 88):
        g += path(f'M59.5,{y} Q64,{y + 3} 68.5,{y}', stroke('#9A6A52', 1.8))
    g += circ(64, 34, 11, filled('#7A4E3A', DL, lw))
    g += toon_eye(60, 33, 3.4, (0.3, 0)) + toon_eye(68.5, 33, 3.4, (0.3, 0))
    g += path('M60.5,39.5 q3.5,3 7,0', stroke('#FFF3DC', 1.8))
    g += ell(56, 39, 2.4, 1.6, f'fill="{G["cheek"]}"') + ell(72, 39, 2.4, 1.6, f'fill="{G["cheek"]}"')
    for (x, y, s) in ((14, 18, 5), (114, 20, 4.5), (110, 108, 4), (16, 108, 3.6)):
        g += sparkle(x, y, s, '#FFFFFF')
    return g


def gen_dragonfly():
    write('characters/dragonfly.svg', svg(128, 128, butterfly()))


# ======================================================================= STARS (0 0 64 64)
def gen_stars():
    d = rounded_star(32, 34, 28, 13.5, 0.22)
    g = path(d, filled('#FFD86B', '#B9822E', 4))
    g += path(rounded_star(32, 34, 28, 13.5, 0.22), 'fill="#F2B84A" clip-path="url(#sh)"')
    g += path(rounded_star(29, 31, 13, 6.5, 0.3), 'fill="#FFEBA6" opacity="0.95"')
    g += ell(22, 22, 4, 2.4, f'fill="#FFFFFF" opacity="0.9" {rot(-35, 22, 22)}')
    for (x, y) in ((40, 40), (26, 44), (37, 28)):
        g += circ(x, y, 1.5, 'fill="#FFFFFF" opacity="0.8"')     # sugar crystals
    g += sparkle(52, 12, 5, '#FFFFFF')
    defs = '<clipPath id="sh"><path d="M32,40 L64,22 L64,64 L0,64 L0,52 Z"/></clipPath>'
    write('ui/star.svg', svg(64, 64, g, defs))
    g = path(d, filled('#F6EBDA', '#C2A487', 4))
    g += path(rounded_star(32, 34, 17, 8, 0.3), 'fill="none" stroke="#E3CFB3" stroke-width="2.4" stroke-linejoin="round" stroke-dasharray="3 3"')
    write('ui/star_empty.svg', svg(64, 64, g))


# ======================================================================= ICON (0 0 512 512)
def heart_d(cx, cy, s):
    return (f'M{f(cx)},{f(cy + 0.9 * s)} C{f(cx - 1.4 * s)},{f(cy - 0.1 * s)} {f(cx - 1.0 * s)},{f(cy - 1.1 * s)} '
            f'{f(cx - 0.45 * s)},{f(cy - 1.0 * s)} C{f(cx - 0.15 * s)},{f(cy - 0.95 * s)} {f(cx)},{f(cy - 0.7 * s)} {f(cx)},{f(cy - 0.5 * s)} '
            f'C{f(cx)},{f(cy - 0.7 * s)} {f(cx + 0.15 * s)},{f(cy - 0.95 * s)} {f(cx + 0.45 * s)},{f(cy - 1.0 * s)} '
            f'C{f(cx + 1.0 * s)},{f(cy - 1.1 * s)} {f(cx + 1.4 * s)},{f(cy - 0.1 * s)} {f(cx)},{f(cy + 0.9 * s)} Z')


def candy_card(cx, cy, S, ang):
    """A square sugar-cookie card (caramel rim, cream panel) with a red heart, as in DESIGN §3."""
    ln = G['line']
    r = 0.14 * S
    g = f'<g {rot(ang, cx, cy)}>'
    g += f'<rect x="{f(cx - S / 2 + 6)}" y="{f(cy - S / 2 + 12)}" width="{f(S)}" height="{f(S)}" rx="{f(r)}" fill="#8A5A44" opacity="0.25"/>'
    g += f'<rect x="{f(cx - S / 2)}" y="{f(cy - S / 2)}" width="{f(S)}" height="{f(S)}" rx="{f(r)}" {filled(G["caramel"], ln, 8)}/>'
    g += f'<rect x="{f(cx - S / 2 + 10)}" y="{f(cy - S / 2 + 10)}" width="{f(S - 20)}" height="{f(S * 0.2)}" rx="{f(r * 0.8)}" fill="#EFC48E" opacity="0.8"/>'
    for (u, v) in ((-0.42, -0.42), (0.42, -0.42), (-0.42, 0.42), (0.42, 0.42), (0, -0.44), (0, 0.44), (-0.44, 0), (0.44, 0)):
        g += circ(cx + u * S, cy + v * S, 3.2, f'fill="{G["caramelSh"]}"')
    P = S * 0.78
    g += f'<rect x="{f(cx - P / 2)}" y="{f(cy - P / 2)}" width="{f(P)}" height="{f(P)}" rx="{f(r * 0.7)}" {filled("#FFF6E4", ln, 5)}/>'
    g += path(heart_d(cx, cy + 4, S * 0.26), filled('#E84A4A', '#A8282E', 6))
    g += ell(cx - S * 0.14, cy - S * 0.1, S * 0.05, S * 0.03, f'fill="#FFFFFF" opacity="0.75" {rot(-35, cx - S * 0.14, cy - S * 0.1)}')
    g += '</g>'
    return g


def gen_icon():
    defs = ('<linearGradient id="ib" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#BFE3F2"/>'
            '<stop offset="1" stop-color="#F7E3EA"/></linearGradient>'
            '<radialGradient id="ig" cx="0.5" cy="0.5" r="0.5"><stop offset="0.55" stop-color="#FFD86B" stop-opacity="0.6"/>'
            '<stop offset="1" stop-color="#FFD86B" stop-opacity="0"/></radialGradient>')
    g = '<rect x="0" y="0" width="512" height="512" fill="url(#ib)"/>'
    # mint-and-cream striped awning with a scalloped edge
    for i in range(8):
        g += f'<rect x="{i * 64}" y="0" width="64" height="74" fill="{G["mint"] if i % 2 == 0 else G["cream"]}"/>'
    for i in range(8):
        x0 = i * 64
        g += path(f'M{x0},72 A32,24 0 0 0 {x0 + 64},72 Z', f'{filled(G["mint"] if i % 2 == 0 else G["cream"], G["line"], 6)}')
    g += path('M0,72 L512,72', stroke(G['line'], 6))
    # cream counter at the bottom
    g += path('M0,456 L512,456 L512,512 L0,512 Z', filled(G['roseCr'], G['line'], 6))
    g += path('M0,470 L512,470', stroke('#FFFFFF', 4) + ' opacity="0.6"')
    # the card with a glow
    g += circ(360, 250, 140, 'fill="url(#ig)"')
    g += candy_card(360, 244, 180, 9)
    # Suri's head, big and happy, beak open
    hd, head = head_group(eye_open(EYE_N, (3, -1), 1.12) + eye_open(EYE_F, (3, -1), 1.12),
                          'ic', 190, 506, 1.8, -8, 1.25, '', 'big')
    defs += hd
    g += head
    # one flipper waving up beside the card
    g += flipper([(336, 540), (392, 488), (424, 420)], 46, 26, 12, lw=7)
    for (x, y, r) in ((470, 140, 20), (448, 108, 10), (60, 130, 14), (250, 120, 9)):
        g += sparkle(x, y, r, '#FFFFFF')
    g += sparkle(470, 140, 8, '#FFD86B')
    write('icon.svg', svg(512, 512, g, defs))


def main():
    for rel in ('characters/pigeon.svg', 'characters/pigeon_flap.svg', 'characters/suri_body_stand.svg',
                'characters/suri_body_walk_a.svg', 'characters/suri_body_walk_b.svg', 'characters/toucan.svg',
                'characters/toucan_flap.svg', 'characters/frog.svg', 'characters/frog_jump.svg'):
        p = os.path.join(OUT, rel)
        if os.path.exists(p):
            os.remove(p)
    gen_body()
    gen_head()
    gen_title()
    gen_ptero()
    gen_ptero_baby()
    gen_trike()
    gen_dragonfly()
    gen_stars()
    gen_icon()


if __name__ == '__main__':
    main()
