#!/usr/bin/env python3
"""Character art generator for Mika's Garden Rocket (character artist A). 100 % original vector art, drawn from code.

Writes (relative to game/assets/default/):
  characters/mika_ride_{idle,blink,talk,happy,cheer,think,oops,wave,giggle,look}.svg
        0 0 200 200, WAIST ANCHOR (100,188). Mika = a little grey koala girl: a big round head, BIG round fluffy ears with
        cream fluff, a big dark oval nose, an upturned terracotta flower-pot helmet (thick rim band, a two-leaf sage sprout
        out of the drainage hole), round goggles pushed up on the pot, a dusty-teal scarf; 3/4 view facing RIGHT, upper
        body as she sits in the cockpit. Head + body identical in every frame (oops tilts the head a little); only the
        arms, eyes, mouth, goggles and scarf tails change. 'look' = goggles DOWN over the eyes, scarf blown back.
  characters/mika_{stand,dance,title}.svg      0 0 300 300, FEET ANCHOR (150,290), full body (short chubby legs, round feet).
  characters/rocket_back.svg, rocket_front.svg 0 0 160 280, NOZZLE ANCHOR (80,276), nose up. A zinc WATERING-CAN rocket:
        a riveted zinc can body with a porthole, an arched can handle on the back, the spout curving up the front like a
        little chimney, an open cockpit with a curved windshield; behind the seat the can rises into a swept-back cone
        capped by a round brass sprinkler rose (ring of tiny holes); three sage leaf fins. back = whole rocket incl. the
        dark cockpit inside; front = the hull below the rim (+ spout, front fin) + the rim's front lip + the windshield.
  characters/flame.svg                         0 0 60 100, anchor top-centre (30,0) = the nozzle (soft cream puff flame).
  characters/robin.svg, robin_call.svg         0 0 160 140, perch feet (80,136), facing LEFT. call = puffed chest, beak open, trill.
  characters/possum.svg, possum_swing.svg      0 0 180 200, hang point = raised paw (90,6). swing = tail curled round the line.
  icon.svg                                     0 0 512 512, full bleed, opaque, no text.
Also writes game/js/mika_points.js (KG.MIKA_POINTS, KG.ROCKET_POINTS).

Composite (render): rocket drawn at s = rocketH / 280 about the nozzle; then Mika's ride frame at s * mikaScale with its
waist (100,188) on ROCKET_POINTS.seat (same rotation); then rocket_front at s. mikaScale = 0.868 -> the 200 px frame is
0.62 * rocketH tall (= layout.mikaH).

Usage: python3 tools/art_mika.py   then   node tools/mika_sheet.js   and   node tools/render_icons.js
Style (docs/DESIGN.md sections 00 + 3): flat cartoon, ~4 px outline in a darker tone (never black), one-step cel shade +
one soft highlight upper-left; no <text>/fonts/scripts/external refs, no filters. Never an answer colour. Deterministic.
"""
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'game', 'assets', 'default')
JS_OUT = os.path.join(ROOT, 'game', 'js', 'mika_points.js')
LW = 4.0

P = {  # DESIGN.md section 00 (Mika never uses an answer colour)
    'fur': '#A9A5A8', 'furSh': '#8D898D', 'furLine': '#5C585C', 'furHi': '#C6C2C5', 'furFar': '#9A969A',
    'belly': '#E9E4DF', 'bellySh': '#D6D0CA', 'fluff': '#F6F1EC', 'fluffSh': '#E4DDD6',
    'eye': '#2A1E1A', 'cheek': '#E6A69A', 'nose': '#4A4045', 'noseLine': '#2F282C', 'noseHi': '#7A7076',
    'mouth': '#6E3A3C', 'tongue': '#E38A84', 'pad': '#6E686C',
    'pot': '#C98F72', 'potSh': '#B07A60', 'potLine': '#85573F', 'potHi': '#DDA98E', 'potIn': '#6E4634',
    'leaf': '#9DB78A', 'leafSh': '#86A273', 'leafLine': '#5E7A52',
    'gog': '#8A6A4E', 'gogLine': '#5E4836', 'lens': '#9CC7C2', 'lensHi': '#E4F3F1',
    'scarf': '#7FA8A2', 'scarfSh': '#6A928C', 'scarfLine': '#4F7470', 'scarfHi': '#A3C4BF',
    # zinc watering-can rocket
    'tin': '#C6CFCB', 'tinSh': '#A7B2AE', 'tinLine': '#687571', 'tinHi': '#E6ECEA', 'band': '#B3BDB9', 'rivet': '#8E9A96',
    'pit': '#4A4F4D', 'pitSh': '#393D3C',
    'glass': '#DDEFF2', 'glassLine': '#6F8E92',
    'brass': '#D8C29A', 'brassSh': '#C2AA7E', 'brassLine': '#9A8256', 'brassHi': '#F0E2C2', 'hole': '#8A7048',
    'fin': '#9DB78A', 'finSh': '#86A273', 'finLine': '#5E7A52', 'finHi': '#BCD1AC',
    'noz': '#8A7A66', 'nozLine': '#5A4E40',
    # robin
    'rb': '#9A7458', 'rbSh': '#80604A', 'rbLine': '#5A4030', 'rbHi': '#B48E70', 'rbWing': '#8A6850', 'rbWingEdge': '#B89A80',
    'rbBreast': '#D9906E', 'rbBreastSh': '#C47E5E', 'rbBelly': '#F1E6D6', 'rbBeak': '#5A4636', 'rbBeakLine': '#3E3026',
    'rbLeg': '#8E7264', 'rbLegLine': '#5E4A40',
    # possum
    'ps': '#9A8E86', 'psSh': '#82766F', 'psLine': '#5A504A', 'psHi': '#B5ABA4', 'psBelly': '#EFE4D6', 'psBellySh': '#DCCFBE',
    'psNose': '#C08A84', 'psNoseLine': '#8E5E5A', 'psEarIn': '#E3C2B8', 'psTip': '#F6F0E8', 'psDark': '#6E625C',
}

WAIST = (100, 188)            # ride frame anchor
FEET = (150, 290)             # stand frame anchor
STAND_WAIST = (150, 202)      # where the shared upper body sits in the 300 frame (feet at local y +88)
MIKA_SCALE = 0.868            # ride frame px : rocket px
ROCKET = {'nozzle': (80, 276), 'seat': (80, 163), 'com': (80, 196), 'w': 110,
          'rim': 146, 'cockpit': (80, 146, 48, 9)}


# ------------------------------------------------------------------ tiny SVG helpers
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


def ell(cx, cy, rx, ry, a=''):
    return f'<ellipse cx="{f(cx)}" cy="{f(cy)}" rx="{f(rx)}" ry="{f(ry)}" {a}/>'


def circ(cx, cy, r, a=''):
    return f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}" {a}/>'


def path(d, a=''):
    return f'<path d="{d}" {a}/>'


def st(col, w, fill='none'):
    return f'fill="{fill}" stroke="{col}" stroke-width="{f(w)}" stroke-linecap="round" stroke-linejoin="round"'


def fl(fill, line, w=LW):
    return f'fill="{fill}" stroke="{line}" stroke-width="{f(w)}" stroke-linejoin="round"'


def rot(x, y, ang, cx=0, cy=0):
    a = math.radians(ang)
    dx, dy = x - cx, y - cy
    return cx + dx * math.cos(a) - dy * math.sin(a), cy + dx * math.sin(a) + dy * math.cos(a)


def P2(p):
    return f'{f(p[0])},{f(p[1])}'


def smooth(pts, close=True):
    """Catmull-Rom spline through the points as cubic Beziers."""
    n = len(pts)
    d = f'M{P2(pts[0])}'
    for i in (range(n) if close else range(n - 1)):
        p0 = pts[(i - 1) % n] if (close or i > 0) else pts[0]
        p1, p2 = pts[i], pts[(i + 1) % n]
        p3 = pts[(i + 2) % n] if (close or i + 2 < n) else pts[-1]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += f' C{P2(c1)} {P2(c2)} {P2(p2)}'
    return d + (' Z' if close else '')


def ell_d(cx, cy, rx, ry, a=0.0, n=28):
    pts = [rot(cx + rx * math.cos(2 * math.pi * i / n), cy + ry * math.sin(2 * math.pi * i / n), a, cx, cy)
           for i in range(n)]
    return smooth(pts)


def fluff_d(cx, cy, r, n=11, amp=3.4, a0=0.0, ry=None):
    """A fluffy, tufted round edge: a circle whose radius ripples n times."""
    ry = ry or r
    pts = []
    for i in range(2 * n):
        a = a0 + math.pi * i / n
        k = 1.0 + (amp / r if i % 2 == 0 else -amp * 0.25 / r)
        pts.append((cx + r * k * math.cos(a), cy + ry * k * math.sin(a)))
    return smooth(pts)


def g(inner, tr):
    return f'<g transform="{tr}">{inner}</g>' if tr else inner


class Doc:
    """Collects <defs> with unique ids (a prefix keeps ids unique when drawings share one file)."""

    def __init__(self, prefix='b'):
        self.prefix, self.defs, self.n = prefix, [], 0

    def add(self, kind, inner, attrs=''):
        self.n += 1
        i = f'{self.prefix}{kind[0]}{self.n}'
        self.defs.append(f'<{kind} id="{i}" {attrs}>{inner}</{kind}>')
        return i

    def solid(self, d, base, shade, line, dx=-8, dy=-8, w=LW, hi='', inner=''):
        """Outlined cel-shaded shape: outline stroke underneath, shade fill, then the base fill shifted up-left inside a
        clip (the shade shows as a crescent lower-right), plus highlight / inner details clipped to the shape."""
        cid = self.add('clipPath', f'<path d="{d}"/>')
        o = path(d, f'fill="{line}" stroke="{line}" stroke-width="{f(2 * w)}" stroke-linejoin="round"') if w else ''
        o += path(d, f'fill="{shade}"')
        o += (f'<g clip-path="url(#{cid})"><path d="{d}" fill="{base}" transform="translate({f(dx)},{f(dy)})"/>'
              f'{hi}{inner}</g>')
        return o


def limb(p0, p1, ctrl, width, col, line, w=LW):
    """A chunky rounded limb (quadratic) as two strokes: outline then fill."""
    d = f'M{P2(p0)} Q{P2(ctrl)} {P2(p1)}'
    return path(d, st(line, width + 2 * w)) + path(d, st(col, width))


def sparkle(x, y, s, col='#FFFFFF', a=1.0):
    return path(f'M{f(x)},{f(y - s)} Q{f(x + s * .18)},{f(y - s * .18)} {f(x + s)},{f(y)} Q{f(x + s * .18)},{f(y + s * .18)} '
                f'{f(x)},{f(y + s)} Q{f(x - s * .18)},{f(y + s * .18)} {f(x - s)},{f(y)} Q{f(x - s * .18)},{f(y - s * .18)} '
                f'{f(x)},{f(y - s)} Z', f'fill="{col}" opacity="{f(a)}"')


def leaf(doc, x, y, ang, L, w, col=None, sh=None, line=None, lw=2.8):
    """A pointed leaf, base (x,y), pointing along ang (deg, 0 = up), with a midrib."""
    col, sh, line = col or P['leaf'], sh or P['leafSh'], line or P['leafLine']
    d = smooth([(0, 1), (-w * .55, -L * .22), (-w * .5, -L * .62), (0, -L), (w * .5, -L * .62), (w * .55, -L * .22)])
    o = doc.solid(d, col, sh, line, dx=-2, dy=-2, w=lw, inner=path(f'M0,-1 Q{f(w * .12)},{f(-L * .5)} 0,{f(-L * .85)}',
                                                                   st(sh, 1.6)))
    return g(o, f'translate({f(x)} {f(y)}) rotate({f(ang)})')


# ======================================================================= MIKA (local coords: waist = (0,0))
NECK = (10, -54)             # head pivot (tilt)
HEAD_C = (9, -92)
EYE_N = (1, -97, 8.6)        # near eye
EYE_F = (35, -99, 7.6)       # far eye
NOSE = (20, -80, 10.5, 13)   # big oval nose cx, cy, rx, ry
MOUTH = (21, -61)
SH_N = (-30, -42)            # near shoulder
SH_F = (38, -44)             # far shoulder
TORSO = (3, -16, 44, 46)     # torso ellipse (bottom +30: hidden by the cockpit in the ride frames)
EAR_N = (-46, -114, 26)      # near ear (left), cx, cy, r
EAR_F = (62, -118, 21)       # far ear (right, partly behind the head)
POT_TOP = (10, -160)         # centre of the pot's (upturned) bottom
SPROUT_TOP = -184


def torso_d(full=False):
    cx, cy, rx, ry = TORSO
    d = ell_d(cx, cy, rx, ry)
    if full:   # round belly + hips for the standing frames
        d += ' ' + ell_d(3, 24, 47, 42)
    return d


def torso(doc, full=False):
    hi = ell(-22, -40, 12, 17, f'fill="{P["furHi"]}" opacity=".8" transform="rotate(30 -22 -40)"')
    if full:   # one soft pear-shaped chest + tummy patch
        inner = path(smooth([(16, -44), (36, -34), (44, 0), (46, 34), (30, 56), (10, 58), (-10, 48), (-16, 20), (-10, -14), (0, -38)]),
                     f'fill="{P["belly"]}"')
    else:
        inner = ell(16, -18, 24, 28, f'fill="{P["belly"]}"')   # pale cream-grey chest / tummy
    return doc.solid(torso_d(full), P['fur'], P['furSh'], P['furLine'], dx=-9, dy=-9, hi=hi, inner=inner)


def ear(doc, spec, far):
    cx, cy, r = spec
    d = fluff_d(cx, cy, r, n=10, amp=3.2, a0=0.3)
    base = P['furFar'] if far else P['fur']
    # cream fluff inside, offset towards the outer edge (the inside of the ear faces the viewer)
    ox = -3 if not far else 3
    inner = path(fluff_d(cx + ox, cy - 1, r * .64, n=8, amp=3.6, a0=.2), f'fill="{P["fluffSh"] if far else P["fluff"]}"')
    inner += path(fluff_d(cx + ox * 1.6, cy - 2, r * .34, n=6, amp=2.4), f'fill="#FFFFFF" opacity=".55"')
    return doc.solid(d, base, P['furSh'], P['furLine'], dx=-4, dy=-4, w=3.8, inner=inner)


def eye(cx, cy, r, mode, look=(0, 0), side=-1):
    if mode in ('open', 'wide', 'up'):
        rr = r * (1.12 if mode == 'wide' else 1.0)
        o = ell(cx, cy, rr * 0.9, rr * 1.1, f'fill="{P["eye"]}"')
        px, py = cx + look[0], cy + look[1]
        o += circ(px - rr * 0.28, py - rr * 0.42, rr * 0.44, 'fill="#FFFFFF"')
        o += circ(px + rr * 0.32, py + rr * 0.42, rr * 0.17, 'fill="#FFFFFF"')
        # two tiny lashes on the outer corner (she is a girl)
        o += path(f'M{f(cx + side * rr * .72)},{f(cy - rr * .8)} l{f(side * rr * .34)},{f(-rr * .3)}', st(P['eye'], 2.2))
        return o
    if mode == 'closed':
        return (path(f'M{f(cx - r)},{f(cy - 1)} Q{f(cx)},{f(cy + r * 0.8)} {f(cx + r)},{f(cy - 1)}', st(P['eye'], 3.6)) +
                path(f'M{f(cx + side * r * .9)},{f(cy - 1)} l{f(side * r * .3)},{f(-r * .3)}', st(P['eye'], 2.2)))
    # happy ^ ^
    return path(f'M{f(cx - r)},{f(cy + r * 0.3)} Q{f(cx)},{f(cy - r * 1.1)} {f(cx + r)},{f(cy + r * 0.3)}', st(P['eye'], 4.0))


def mouth(mode):
    mx, my = MOUTH
    line = st(P['furLine'], 2.6)
    if mode == 'smile':
        return path(f'M{f(mx - 8)},{f(my - 2)} Q{f(mx)},{f(my + 5)} {f(mx + 8)},{f(my - 2.5)}', line)
    if mode == 'hmm':
        return path(f'M{f(mx - 7)},{f(my)} Q{f(mx)},{f(my - 2)} {f(mx + 7)},{f(my + .5)}', line)
    if mode == 'o':
        return ell(mx, my + 1, 4, 4.8, fl(P['mouth'], P['furLine'], 2.2))
    big = mode != 'talk'
    a, h = (10, 11) if big else (7, 8.5)
    d = (f'M{f(mx - a)},{f(my - 3)} Q{f(mx)},{f(my)} {f(mx + a)},{f(my - 3.5)} Q{f(mx + a - 1)},{f(my + h)} {f(mx)},{f(my + h)} '
         f'Q{f(mx - a + 1)},{f(my + h)} {f(mx - a)},{f(my - 3)} Z')
    return path(d, fl(P['mouth'], P['furLine'], 2.4)) + ell(mx, my + h - 3.2, a * .55, 3.2, f'fill="{P["tongue"]}"')


def nose():
    cx, cy, rx, ry = NOSE
    d = smooth([(cx - rx * .92, cy - ry * .45), (cx - rx * .6, cy - ry * .92), (cx, cy - ry), (cx + rx * .62, cy - ry * .9),
                (cx + rx, cy - ry * .35), (cx + rx * .85, cy + ry * .45), (cx + rx * .4, cy + ry * .92), (cx - rx * .1, cy + ry),
                (cx - rx * .65, cy + ry * .8), (cx - rx, cy + ry * .2)])
    o = path(d, fl(P['nose'], P['noseLine'], 2.6))
    o += ell(cx + rx * .35, cy + ry * .35, rx * .45, ry * .45, f'fill="{P["noseLine"]}" opacity=".45"')
    o += ell(cx - rx * .35, cy - ry * .45, rx * .32, ry * .22, 'fill="#FFFFFF" opacity=".75" transform="rotate(-20 '
             f'{f(cx - rx * .35)} {f(cy - ry * .45)})"')
    o += ell(cx - rx * .05, cy + ry * .1, rx * .14, ry * .3, f'fill="{P["noseHi"]}" opacity=".7"')
    return o


def goggles(down):
    """Round goggles: strapped round the pot (up) or over the eyes (down)."""
    o = ''
    if down:
        a, b = (EYE_N[0] - 1, EYE_N[1], 13.5), (EYE_F[0] + 2, EYE_F[1] - 1, 11.5)
        bridge = f'M{f(a[0] + 12)},{f(a[1] - 3)} Q{f((a[0] + b[0]) / 2 + 1)},{f(a[1] - 8)} {f(b[0] - 10)},{f(b[1] - 3)}'
        strap = f'M{f(a[0] - 13)},{f(a[1] - 2)} Q{f(-34)},{f(-104)} {f(-44)},{f(-110)}'
        far_strap = f'M{f(b[0] + 10)},{f(b[1] - 4)} L{f(56)},{f(-106)}'
    else:
        a, b = (1, -142, 9.5), (29, -144, 8.5)
        bridge = f'M{f(a[0] + 8)},{f(a[1] - 1)} Q{f((a[0] + b[0]) / 2)},{f(a[1] - 5)} {f(b[0] - 7)},{f(b[1])}'
        strap = f'M{f(a[0] - 9)},{f(a[1] + 1)} Q{f(-18)},{f(-140)} {f(-24)},{f(-136)}'
        far_strap = f'M{f(b[0] + 8)},{f(b[1])} Q{f(42)},{f(-145)} {f(45)},{f(-141)}'
    for s in (strap, far_strap):
        o += path(s, st(P['gogLine'], 7)) + path(s, st(P['gog'], 3.6))
    o += path(bridge, st(P['gogLine'], 4.6))
    for (x, y, r) in (b, a):
        o += circ(x, y, r, fl(P['gog'], P['gogLine'], 3.2))
        o += circ(x, y, r * 0.7, f'fill="{P["lens"]}" opacity="{".62" if down else "1"}"')
        o += path(f'M{f(x - r * .45)},{f(y - r * .1)} Q{f(x - r * .4)},{f(y - r * .45)} {f(x - r * .05)},{f(y - r * .5)}',
                  st(P['lensHi'], 2.6 if r > 11 else 2.0))
    return o


def pot_helmet(doc):
    """An upturned terracotta flower pot: a wide rim band sitting on the head, the tapering pot body above it, the pot's
    flat bottom on top with the drainage hole a two-leaf sprout pokes out of."""
    o = ''
    # sprout (behind the pot top): a short stem and two sage leaves
    tx, ty = POT_TOP
    o += path(f'M{f(tx)},{f(ty + 2)} Q{f(tx - 1)},{f(ty - 5)} {f(tx + 1)},{f(ty - 9)}', st(P['leafLine'], 6.6))
    o += path(f'M{f(tx)},{f(ty + 2)} Q{f(tx - 1)},{f(ty - 5)} {f(tx + 1)},{f(ty - 9)}', st(P['leaf'], 3))
    o += leaf(doc, tx, ty - 7, -54, 19, 12)
    o += leaf(doc, tx + 1, ty - 8, 50, 21, 13)
    # pot body (tapering upwards), rim band at the bottom
    body = smooth([(-24, -128), (-20, -144), (-15, -158), (0, -162.5), (20, -163), (34, -159), (41, -145), (46, -129),
                   (12, -124)])
    hi = path('M-12,-131 Q-10,-146 -6,-156', st(P['potHi'], 5) + ' opacity=".9"')
    top = ell(tx + 1, ty - 1, 24, 4.6, fl(P['potSh'], P['potLine'], 2.6))
    top += ell(tx + 1, ty - 1, 4.6, 1.9, f'fill="{P["potIn"]}"')
    o += doc.solid(body, P['pot'], P['potSh'], P['potLine'], dx=-6, dy=-2, w=3.8, hi=hi)
    o += top
    rim = smooth([(-33, -118), (-32, -131), (-10, -134), (14, -134.5), (40, -134), (55, -131), (56, -118), (40, -114),
                  (12, -112.5), (-14, -113.5)])
    rhi = path('M-26,-128 Q0,-131 24,-131', st(P['potHi'], 3.4) + ' opacity=".9"')
    o += doc.solid(rim, P['pot'], P['potSh'], P['potLine'], dx=-6, dy=-3, w=3.8, hi=rhi,
                   inner=path('M-31,-118 Q10,-111 55,-118', st(P['potSh'], 4)))
    return o


def head(doc, eyes='open', mth='smile', look=(0, 0), gog_down=False, tilt=0):
    o = ''
    o += ear(doc, EAR_F, True)        # far ear peeks out behind the head
    o += ear(doc, EAR_N, False)
    hd = smooth([(-45, -90), (-40, -114), (-16, -131), (18, -133), (47, -121), (60, -95), (55, -70), (38, -54), (10, -49),
                 (-20, -53), (-39, -67)])
    hi = ell(-24, -106, 11, 7, f'fill="{P["furHi"]}" opacity=".8" transform="rotate(-35 -24 -106)"')
    chin = ell(18, -54, 24, 9, f'fill="{P["belly"]}"')
    o += doc.solid(hd, P['fur'], P['furSh'], P['furLine'], dx=-7, dy=-7, hi=hi, inner=chin)
    o += ell(-17, -76, 9, 6, f'fill="{P["cheek"]}" opacity=".8"')
    o += ell(50, -78, 5, 5, f'fill="{P["cheek"]}" opacity=".7"')
    o += eye(*EYE_N, mode=eyes, look=look)
    o += eye(*EYE_F, mode=eyes, look=(look[0] * .8, look[1] * .8), side=1)
    o += mouth(mth)
    o += nose()
    o += pot_helmet(doc)
    o += goggles(gog_down)
    nx, ny = NECK
    return g(o, f'rotate({tilt} {nx} {ny})' if tilt else '')


def scarf(doc, blown=False):
    """Neck wrap + two tails flowing back (left)."""
    wrap = smooth([(-34, -60), (-10, -53), (18, -51), (46, -58), (48, -48), (20, -40), (-10, -42), (-36, -50)])
    if blown:
        t1 = smooth([(-30, -54), (-52, -62), (-72, -56), (-90, -64), (-86, -50), (-70, -44), (-50, -46), (-32, -44)])
        t2 = smooth([(-30, -48), (-48, -42), (-66, -34), (-84, -38), (-76, -26), (-56, -26), (-36, -38)])
    else:
        t1 = smooth([(-30, -54), (-46, -52), (-60, -40), (-62, -24), (-50, -28), (-44, -40), (-30, -44)])
        t2 = smooth([(-26, -48), (-38, -40), (-42, -22), (-32, -26), (-24, -40)])
    o = doc.solid(t2, P['scarfSh'], P['scarfSh'], P['scarfLine'], dx=0, dy=0, w=3.2)
    o += doc.solid(t1, P['scarf'], P['scarfSh'], P['scarfLine'], dx=-3, dy=-3, w=3.2)
    o += path('M-46,-52 L-50,-42 M-56,-46 L-58,-36' if not blown else 'M-60,-58 L-62,-48 M-74,-56 L-76,-46',
              st(P['scarfLine'], 1.8) + ' opacity=".6"')
    o += doc.solid(wrap, P['scarf'], P['scarfSh'], P['scarfLine'], dx=-3, dy=-4, w=3.2,
                   hi=path('M-24,-55 Q4,-50 34,-55', st(P['scarfHi'], 2.4) + ' opacity=".9"'),
                   inner=path('M-24,-49 Q4,-44 38,-51', st(P['scarfSh'], 2.4)))
    return o


def paw(x, y, r=11, ang=0, col=None):
    col = col or P['fur']
    o = ell(x, y, r, r * 0.9, fl(col, P['furLine']) + f' transform="rotate({ang} {f(x)} {f(y)})"')
    for k in (-1, 0, 1):   # little claw marks
        a = math.radians(ang + k * 32)
        sx, sy = x + math.cos(a - math.pi / 2) * r * 0.62, y + math.sin(a - math.pi / 2) * r * 0.62
        o += circ(sx, sy, 1.6, f'fill="{P["furLine"]}" opacity=".5"')
    return o


#  arm spec: (paw x, paw y, ctrl x, ctrl y, paw angle (deg), motion lines?)
ARMS = {
    'rim':    {'n': (-42, -19, -52, -34, -10), 'f': (52, -20, 58, -38, 10)},
    'happy':  {'n': (-54, -30, -52, -38, -40), 'f': (64, -32, 58, -42, 40)},
    'cheer':  {'n': (-70, -124, -66, -80, -20), 'f': (82, -136, 80, -84, 20)},
    'think':  {'n': (10, -46, -16, -14, 30), 'f': (52, -20, 58, -38, 10)},
    'oops':   {'n': (-42, -19, -52, -34, -10), 'f': (80, -98, 78, -60, 25)},
    'wave':   {'n': (-42, -19, -52, -34, -10), 'f': (80, -120, 82, -72, 20, True)},
    'giggle': {'n': (20, -56, -18, -12, 40), 'f': (52, -20, 58, -38, 10)},
}

#            eyes      mouth    look       arms      goggles  tilt  scarf blown
RIDE = {
    'idle':   ('open',  'smile', (0, 0),   'rim',    False,   0,    False),
    'blink':  ('closed', 'smile', (0, 0),  'rim',    False,   0,    False),
    'talk':   ('open',  'talk',  (0, 0),   'rim',    False,   0,    False),
    'happy':  ('wide',  'big',   (0, 0),   'happy',  False,   0,    False),
    'cheer':  ('happy', 'big',   (0, 0),   'cheer',  False,   0,    False),
    'think':  ('up',    'hmm',   (2, -3),  'think',  False,   0,    False),
    'oops':   ('wide',  'o',     (1, 0),   'oops',   False,   -6,   False),
    'wave':   ('open',  'big',   (0, 0),   'wave',   False,   0,    False),
    'giggle': ('happy', 'big',   (0, 0),   'giggle', False,   0,    False),
    'look':   ('up',    'smile', (2, -2),  'rim',    True,    0,    True),
    'icon':   ('open',  'big',   (2, -1),  'rim',    False,   0,    True),    # app icon only (not a frame file)
}


def arm(doc, sh, spec, front):
    x, y, cx, cy, ang = spec[:5]
    col = P['fur'] if front else P['furFar']
    o = limb(sh, (x, y), (cx, cy), 19, col, P['furLine'])
    o += paw(x, y, 11, ang, col)
    if len(spec) > 5 and spec[5]:   # waving motion lines
        o += path(f'M{f(x - 16)},{f(y - 16)} Q{f(x - 4)},{f(y - 25)} {f(x + 8)},{f(y - 18)} '
                  f'M{f(x - 20)},{f(y - 26)} Q{f(x - 4)},{f(y - 37)} {f(x + 12)},{f(y - 28)}', st('#FFFFFF', 3.4) + ' opacity=".95"')
    return o


def upper_body(doc, pose, full=False, arms_override=None):
    eyes, mth, look, arms, gd, tilt, blown = RIDE[pose]
    A = dict(ARMS[arms])
    if arms_override:
        A.update(arms_override)
    raised = A['f'][1] < -70          # a raised far arm goes in front of the head (else the ear would hide the paw)
    o = '' if raised else arm(doc, SH_F, A['f'], False)
    o += torso(doc, full)
    o += scarf(doc, blown)
    o += head(doc, eyes, mth, look, gd, tilt)
    if raised:
        o += arm(doc, SH_F, A['f'], False)
    o += arm(doc, SH_N, A['n'], True)           # near arm in front
    return o


def ride_svg(pose):
    doc = Doc('b')
    body = g(upper_body(doc, pose), f'translate({WAIST[0]} {WAIST[1]})')
    return svg(200, 200, body, ''.join(doc.defs))


def leg(doc, hip, foot, toe_ang=0, front=True):
    """a short chubby koala leg + a round foot with a soft dark sole pad."""
    col = P['fur'] if front else P['furFar']
    o = limb(hip, (foot[0], foot[1] - 8), ((hip[0] + foot[0]) / 2, (hip[1] + foot[1]) / 2), 26, col, P['furLine'])
    o += path(ell_d(foot[0] + 6, foot[1], 18, 10, toe_ang), fl(col, P['furLine']))
    o += path(ell_d(foot[0] + 8, foot[1] + 3, 10, 4.2, toe_ang), f'fill="{P["pad"]}" opacity=".55"')
    return o


def stand_body(doc, pose, held_back=''):
    """Full body in local coords (waist (0,0), feet bottom at y +88)."""
    if pose == 'dance':
        legs_b = leg(doc, (-18, 44), (-24, 78), 0, front=False)
        legs_f = leg(doc, (24, 44), (44, 58), -28, front=True)
        ub = upper_body(doc, 'cheer', full=True)
        return g(held_back + legs_b + legs_f + ub, 'rotate(-6 0 88)')
    legs = leg(doc, (-18, 44), (-24, 78), 0, front=False) + leg(doc, (24, 46), (20, 78), 0, front=True)
    if pose == 'title':
        ub = upper_body(doc, 'wave', full=True, arms_override={'n': (-60, -22, -56, -40, -70)})
        return held_back + legs + ub
    return legs + upper_body(doc, 'idle', full=True, arms_override={'n': (-46, 8, -54, -16, -10), 'f': (52, 6, 60, -16, 10)})


def stand_svg(pose):
    doc = Doc('s')
    held = ''
    if pose == 'title':
        # the watering-can rocket standing behind-left of Mika (local coords), nozzle on the ground
        k = 0.88
        held = g(rocket_back_inner(doc) + rocket_front_inner(doc),
                 f'translate(-94 88) scale({k}) translate(-80 -276)')
    body = stand_body(doc, pose, held)
    return svg(300, 300, g(body, f'translate({STAND_WAIST[0]} {STAND_WAIST[1]})'), ''.join(doc.defs))


# ======================================================================= ROCKET (0 0 160 280, nozzle (80,276))
# the zinc can body from the cockpit rim down to the nozzle (a fat, round-bottomed can)
HULL = smooth([(31, 146), (28, 172), (31, 206), (42, 236), (58, 254), (80, 260), (102, 254), (118, 236), (129, 206),
               (132, 172), (129, 146), (110, 154), (80, 157), (50, 154)])
ROSE = (141, 121, 15, 7.6, -14)   # the brass rose on the spout tip: cx, cy, rx, ry, rotation of its face


def rivets(y, x0, x1, n, bow):
    o = ''
    for i in range(n):
        t = i / (n - 1)
        x = x0 + (x1 - x0) * t
        yy = y + bow * (1 - (2 * t - 1) ** 2)
        o += circ(x, yy, 1.9, f'fill="{P["rivet"]}"') + circ(x - .6, yy - .6, .8, 'fill="#FFFFFF" opacity=".8"')
    return o


def hull_details():
    o = ''
    # riveted bands (follow the can's curvature)
    o += path('M24,176 Q80,192 136,176', st(P['tinLine'], 10)) + path('M24,176 Q80,192 136,176', st(P['band'], 6.4))
    o += rivets(178.5, 34, 126, 7, 6.5)
    o += path('M36,228 Q80,242 124,228', st(P['tinLine'], 9)) + path('M36,228 Q80,242 124,228', st(P['band'], 5.6))
    o += rivets(230.5, 48, 112, 5, 5.5)
    # porthole
    o += circ(80, 205, 12.5, fl(P['band'], P['tinLine'], 3.2))
    o += circ(80, 205, 8.2, fl(P['glass'], P['glassLine'], 2))
    o += path('M75,202 Q76,198 81,198', st('#FFFFFF', 2.4))
    for a in range(0, 360, 60):
        x, y = 80 + 10.4 * math.cos(math.radians(a + 30)), 205 + 10.4 * math.sin(math.radians(a + 30))
        o += circ(x, y, 1.2, f'fill="{P["rivet"]}"')
    # galvanised zinc: a soft vertical highlight + two faint seam lines
    o += path('M40,160 Q38,196 52,230', st(P['tinHi'], 7) + ' opacity=".9"')
    o += path('M104,188 L110,222', st(P['tinSh'], 2) + ' opacity=".7"')
    return o


def leaf_fin_d(base_top, base_bot, tip, side):
    """A leaf-shaped fin: attached along base_top..base_bot, pointing out/down to tip."""
    mx, my = (base_top[0] + tip[0]) / 2, (base_top[1] + tip[1]) / 2
    bx, by = (base_bot[0] + tip[0]) / 2, (base_bot[1] + tip[1]) / 2
    return smooth([base_top, (mx + side * 6, my - 8), tip, (bx - side * 4, by + 8), base_bot])


def fins_back(doc):
    o = ''
    for side in (-1, 1):
        bt, bb = (80 + side * 40, 204), (80 + side * 24, 246)
        tip = (80 + side * 70, 268)
        d = leaf_fin_d(bt, bb, tip, side)
        vein = (path(f'M{f(80 + side * 32)},{f(222)} Q{f(80 + side * 52)},{f(236)} {f(80 + side * 66)},{f(265)}',
                     st(P['finSh'], 2.4)) +
                path(f'M{f(80 + side * 48)},{f(236)} l{f(side * 4)},{f(-10)} M{f(80 + side * 56)},{f(247)} l{f(side * 5)},{f(-9)}',
                     st(P['finSh'], 1.8)))
        o += doc.solid(d, P['fin'], P['finSh'], P['finLine'], dx=-3 if side < 0 else -2, dy=-3, w=3.6,
                       hi=path(f'M{f(80 + side * 44)},{f(212)} Q{f(80 + side * 56)},{f(230)} {f(80 + side * 62)},{f(246)}',
                               st(P['finHi'], 2.6) + ' opacity=".8"'), inner=vein)
    return o


def fin_front(doc):
    d = smooth([(80, 230), (88, 246), (88, 264), (80, 277), (72, 264), (72, 246)])
    return doc.solid(d, P['fin'], P['finSh'], P['finLine'], dx=-2, dy=-2, w=3.4,
                     hi=path('M77,242 L76,262', st(P['finHi'], 2.2)), inner=path('M81,236 L80,272', st(P['finSh'], 2)))


def can_handle():
    """the arched watering-can handle on the back (left) of the can."""
    d = 'M33,166 C6,168 2,210 38,222'
    return (path(d, st(P['tinLine'], 14)) + path(d, st(P['tin'], 7.5)) + path('M27,172 C12,178 10,200 22,210', st(P['tinHi'], 2.4)) +
            circ(33, 166, 4, fl(P['band'], P['tinLine'], 2.4)) + circ(38, 222, 4, fl(P['band'], P['tinLine'], 2.4)))


def spout():
    """the can's long spout curving up along the front (right) like a little chimney, a joint collar at the can."""
    d = 'M122,222 C142,212 146,178 142,132'
    o = path(d, st(P['tinLine'], 16)) + path(d, st(P['tin'], 9)) + path('M125,217 C139,208 142,182 138,140', st(P['tinHi'], 2.4))
    o += path('M121,208 L127,226', st(P['tinLine'], 7)) + path('M121,208 L127,226', st(P['band'], 3.4))
    return o


def rose(doc):
    """the round brass sprinkler rose on the spout tip: a short collar, then the face with a ring of tiny holes."""
    cx, cy, rx, ry, a = ROSE
    o = path(f'M{f(cx - 6)},{f(cy + 16)} L{f(cx - 11)},{f(cy + 3)} L{f(cx + 11)},{f(cy + 3)} L{f(cx + 6)},{f(cy + 16)} Z',
             fl(P['brassSh'], P['brassLine'], 3))
    face = ell_d(cx, cy, rx, ry, a)
    holes = ''
    for ring, n in ((.64, 10), (.28, 5)):
        for i in range(n):
            t = 2 * math.pi * i / n + .2
            hx, hy = rot(cx + rx * ring * math.cos(t), cy + ry * ring * math.sin(t), a, cx, cy)
            holes += circ(hx, hy, 1.4, f'fill="{P["hole"]}"')
    holes += circ(cx, cy, 1.4, f'fill="{P["hole"]}"')
    o += doc.solid(face, P['brass'], P['brassSh'], P['brassLine'], dx=-2, dy=-2.5, w=3.2,
                   hi=path(ell_d(cx - 4, cy - 2.2, rx * .5, ry * .32, a), f'fill="{P["brassHi"]}" opacity=".85"'), inner=holes)
    return o


def spout_all(doc):
    return spout() + rose(doc)


def rocket_back_inner(doc):
    o = ''
    o += fins_back(doc)
    # nozzle
    o += path('M64,252 L96,252 L93,276 L67,276 Z', fl(P['noz'], P['nozLine'], 3.4))
    o += path('M67,262 L93,262', st('#A8987F', 2.4))
    o += can_handle()
    # hull
    o += doc.solid(HULL, P['tin'], P['tinSh'], P['tinLine'], dx=-9, dy=-5, w=3.8, inner=hull_details())
    o += spout_all(doc)
    o += fin_front(doc)
    # the dark open cockpit inside + its back rim edge
    cx, cy, rx, ry = ROCKET['cockpit']
    o += ell(cx, cy, rx + 2, ry + 2, fl(P['tin'], P['tinLine'], 3.6))
    o += ell(cx, cy + 1, rx - 3, ry - 2, f'fill="{P["pit"]}"')
    o += ell(cx + 6, cy + 3, rx - 14, ry - 5, f'fill="{P["pitSh"]}"')
    return o


def rocket_front_inner(doc, windshield=True):
    """Only what sits IN FRONT of Mika: the hull below the rim (+ spout, front fin) + the rim's front lip + the windshield."""
    o = doc.solid(HULL, P['tin'], P['tinSh'], P['tinLine'], dx=-9, dy=-5, w=3.8, inner=hull_details())
    o += spout_all(doc)
    o += fin_front(doc)
    cx, cy, rx, ry = ROCKET['cockpit']
    lip = (f'M{f(cx - rx - 2)},{f(cy)} C{f(cx - rx - 2)},{f(cy + ry + 4)} {f(cx + rx + 2)},{f(cy + ry + 4)} {f(cx + rx + 2)},{f(cy)} '
           f'C{f(cx + rx - 2)},{f(cy + ry + 8)} {f(cx - rx + 2)},{f(cy + ry + 8)} {f(cx - rx - 2)},{f(cy)} Z')
    o += path(lip, fl(P['band'], P['tinLine'], 3))
    o += rivets(cy + ry + 2.6, cx - rx + 6, cx + rx - 6, 6, 1.6)
    if windshield:
        # curved windshield rising from the front-right of the rim, in a thin zinc frame
        ws = smooth([(96, 156), (118, 152), (130, 138), (134, 118), (130, 108), (120, 116), (106, 130), (98, 144)])
        o += path(ws, f'fill="{P["glass"]}" fill-opacity=".7" stroke="{P["tinLine"]}" stroke-width="3.6" stroke-linejoin="round"')
        o += path('M100,153 Q120,146 130,112', st(P['band'], 2.2) + ' opacity=".9"')
        o += path('M110,138 Q118,129 124,119', st('#FFFFFF', 3.2) + ' opacity=".9"')
    return o


def rocket_back_svg():
    doc = Doc('r')
    return svg(160, 280, rocket_back_inner(doc), ''.join(doc.defs))


def rocket_front_svg():
    doc = Doc('f')
    return svg(160, 280, rocket_front_inner(doc), ''.join(doc.defs))


def flame_inner(doc, cx=30, top=0, s=1.0):
    gid = doc.add('linearGradient', '<stop offset="0" stop-color="#FFE8B0"/><stop offset=".55" stop-color="#FFD9B0"/>'
                  '<stop offset="1" stop-color="#FFF6E6" stop-opacity=".0"/>', 'x1="0" y1="0" x2="0" y2="1"')

    def tear(w, h, dy=0):
        return (f'M{f(cx - w)},{f(top + dy)} C{f(cx - w)},{f(top + dy + h * .45)} {f(cx - w * .3)},{f(top + dy + h * .8)} '
                f'{f(cx)},{f(top + dy + h)} C{f(cx + w * .3)},{f(top + dy + h * .8)} {f(cx + w)},{f(top + dy + h * .45)} '
                f'{f(cx + w)},{f(top + dy)} Z')
    o = path(tear(17 * s, 96 * s), f'fill="url(#{gid})"')
    o += path(tear(14 * s, 70 * s), 'fill="#FFE2BE" opacity=".95"')
    o += path(tear(9 * s, 46 * s), 'fill="#FFE8A6"')
    o += path(tear(4.5 * s, 24 * s), 'fill="#FFF8E8"')
    # a few tiny water droplets in the exhaust (the watering can!)
    for (x, y, r) in ((cx - 11 * s, top + 52 * s, 3.2 * s), (cx + 12 * s, top + 64 * s, 2.6 * s), (cx - 4 * s, top + 80 * s, 2.4 * s)):
        o += path(f'M{f(x)},{f(y - r * 1.8)} Q{f(x + r)},{f(y - r * .2)} {f(x)},{f(y + r)} Q{f(x - r)},{f(y - r * .2)} {f(x)},{f(y - r * 1.8)} Z',
                  'fill="#CFE6EE" stroke="#9FC3CF" stroke-width="1" opacity=".95"')
    return o


def flame_svg():
    doc = Doc('l')
    return svg(60, 100, flame_inner(doc), ''.join(doc.defs))


# ======================================================================= ROBIN (0 0 160 140, feet (80,136), facing LEFT)
def robin_svg(call):
    doc = Doc('t' if call else 'u')
    o = ''
    # thin legs gripping the perch
    for x in (72, 90):
        o += path(f'M{x},114 L{x - 1},133', st(P['rbLegLine'], 6.4)) + path(f'M{x},114 L{x - 1},133', st(P['rbLeg'], 3))
        o += path(f'M{x - 10},136 L{x + 5},136 M{x - 1},133 L{x - 8},136', st(P['rbLegLine'], 5.6)) + \
            path(f'M{x - 10},136 L{x + 5},136 M{x - 1},133 L{x - 8},136', st(P['rbLeg'], 2.4))
    # tail (right, up a little: a perky robin tail)
    tail = smooth([(106, 96), (128, 90), (150, 82), (154, 92), (138, 106), (110, 114)])
    o += doc.solid(tail, P['rbWing'], P['rbLine'], P['rbLine'], dx=-1, dy=-2, w=3.4,
                   inner=path('M118,102 Q134,96 148,88', st(P['rbSh'], 2)))
    # round body (puffed chest when calling)
    if call:
        body = smooth([(42, 80), (50, 52), (82, 38), (114, 50), (126, 78), (118, 106), (96, 122), (68, 122), (46, 106)])
        bx, by, brx, bry = 66, 84, 30, 30
    else:
        body = smooth([(50, 76), (60, 50), (88, 42), (114, 52), (126, 78), (118, 106), (96, 122), (70, 122), (54, 104)])
        bx, by, brx, bry = 72, 84, 26, 27
    breast = ell(bx, by, brx, bry, f'fill="{P["rbBreast"]}"') + ell(bx + 8, by + 8, brx * .7, bry * .6, f'fill="{P["rbBreastSh"]}" opacity=".5"')
    belly = ell(84, 114, 24, 12, f'fill="{P["rbBelly"]}"')
    hi = ell(90, 52, 13, 5, f'fill="{P["rbHi"]}" opacity=".9" transform="rotate(-15 90 52)"')
    o += doc.solid(body, P['rb'], P['rbSh'], P['rbLine'], dx=-5, dy=-5, w=3.6, hi=hi, inner=breast + belly)
    # folded wing with pale feather edges
    wing = smooth([(88, 66), (112, 62), (128, 86), (118, 108), (96, 100)])
    o += doc.solid(wing, P['rbWing'], P['rbSh'], P['rbLine'], dx=-2, dy=-2, w=3.0,
                   inner=path('M100,78 Q112,82 120,94 M102,90 Q110,94 114,104', st(P['rbWingEdge'], 2.4)))
    # head (tilts up when calling); the rust-peach face patch
    h = ''
    hd = smooth([(40, 46), (46, 28), (62, 18), (80, 20), (90, 34), (86, 54), (68, 62), (48, 60)])
    face = ell(50, 48, 18, 17, f'fill="{P["rbBreast"]}"')
    h += doc.solid(hd, P['rb'], P['rbSh'], P['rbLine'], dx=-4, dy=-4, w=3.6,
                   hi=ell(66, 25, 10, 4, f'fill="{P["rbHi"]}" opacity=".9" transform="rotate(-20 66 25)"'), inner=face)
    if call:
        h += path('M54,35 Q60,28 66,35', st(P['eye'], 3.4))
    else:
        h += ell(60, 35, 5.4, 6, f'fill="{P["eye"]}"') + circ(58.4, 33, 2.1, 'fill="#FFFFFF"') + circ(61.8, 37.4, .9, 'fill="#FFFFFF"')
    h += ell(66, 48, 5, 3.2, f'fill="{P["cheek"]}" opacity=".55"')
    # short thin dark beak to the LEFT
    if call:
        h += path(smooth([(42, 34), (30, 33), (24, 35), (31, 38), (42, 39)]), fl(P['rbBeak'], P['rbBeakLine'], 2.2))
        h += path(smooth([(42, 43), (32, 45), (26, 48), (34, 48), (42, 46)]), fl(P['rbBeak'], P['rbBeakLine'], 2.2))
        h += path('M42,39 L31,41 L42,43 Z', f'fill="{P["mouth"]}"')
    else:
        h += path(smooth([(42, 35), (32, 37), (25, 40), (32, 43), (42, 44)]), fl(P['rbBeak'], P['rbBeakLine'], 2.2))
    o += g(h, 'rotate(12 70 60)' if call else '')
    if call:   # a little trill: three tiny notes-as-dots and two soft arcs
        o += path('M16,22 q-6,7 0,14 M7,14 q-10,12 0,30', st('#FFFFFF', 3.2) + ' opacity=".95"')
        for (x, y, r) in ((28, 6, 3), (18, 50, 2.6), (8, 60, 2.2)):
            o += circ(x, y, r, 'fill="#FFFFFF" opacity=".9"')
    return svg(160, 140, o, ''.join(doc.defs))


# ======================================================================= POSSUM (0 0 180 200, hang paw (90,6))
def possum_svg(swing):
    doc = Doc('g' if swing else 'h')
    o = ''

    def arm_(p0, p1, c, front=True):
        col = P['ps'] if front else P['psSh']
        return limb(p0, p1, c, 14, col, P['psLine'], 3.6) + ell(p1[0], p1[1], 7.5, 6.5, fl(P['psHi'], P['psLine'], 3))

    def tail_(d, tip_d):
        return (path(d, st(P['psLine'], 19)) + path(d, st(P['ps'], 12)) + path(d, st(P['psHi'], 3) + ' opacity=".6"') +
                path(tip_d, st(P['psLine'], 19)) + path(tip_d, st(P['psTip'], 12)))
    # long ringtail: thin, curling, with a cream-white tip
    if swing:   # curled up and round the line at the top right
        o += tail_('M104,132 C150,130 160,90 150,50 C144,26 140,14 150,8', 'M150,8 C160,2 170,10 162,18 C156,22 150,16 154,12')
    else:       # hanging down in a curl
        o += tail_('M102,136 C128,146 132,170 118,184 C106,194 92,188 94,176', 'M94,176 C96,166 110,166 110,176')
    # legs + long feet
    if swing:
        o += limb((82, 128), (62, 134), (66, 150), 15, P['psSh'], P['psLine'], 3.6)
        o += limb((100, 130), (120, 146), (116, 152), 15, P['ps'], P['psLine'], 3.6)
        o += ell(58, 132, 10, 6.5, fl(P['psHi'], P['psLine'], 3)) + ell(124, 146, 10, 6.5, fl(P['psHi'], P['psLine'], 3))
    else:
        o += limb((80, 132), (76, 176), (72, 156), 15, P['psSh'], P['psLine'], 3.6)
        o += limb((100, 132), (102, 178), (106, 156), 15, P['ps'], P['psLine'], 3.6)
        o += ell(72, 182, 11, 6.5, fl(P['psHi'], P['psLine'], 3)) + ell(104, 184, 11, 6.5, fl(P['psHi'], P['psLine'], 3))
    # body + cream belly
    body = smooth([(70, 86), (90, 74), (112, 84), (118, 108), (112, 134), (92, 144), (72, 134), (64, 108)])
    o += doc.solid(body, P['ps'], P['psSh'], P['psLine'], dx=-5, dy=-5, w=3.6,
                   hi=ell(76, 94, 6, 10, f'fill="{P["psHi"]}" opacity=".9" transform="rotate(20 76 94)"'),
                   inner=ell(92, 114, 15, 22, f'fill="{P["psBelly"]}"'))
    # the other arm: hanging down (idle) / flung out (swing)
    if swing:
        o += arm_((72, 92), (18, 70), (40, 70))
    else:
        o += arm_((72, 94), (58, 154), (56, 124))
    # head with round ears (pale inside, a cream patch behind), big dark eyes, pink-brown nose
    h = ''
    for (ex, ey) in ((64, 36), (110, 34)):
        h += circ(ex, ey, 12, fl(P['ps'], P['psLine'], 3.4)) + circ(ex, ey + 1, 7, f'fill="{P["psEarIn"]}"')
    hd = smooth([(60, 60), (64, 40), (80, 30), (100, 30), (116, 44), (118, 64), (104, 80), (80, 82), (64, 74)])
    h += doc.solid(hd, P['ps'], P['psSh'], P['psLine'], dx=-4, dy=-4, w=3.6,
                   hi=ell(72, 42, 8, 4.5, f'fill="{P["psHi"]}" opacity=".95" transform="rotate(-25 72 42)"'),
                   inner=ell(90, 70, 21, 13, f'fill="{P["psBelly"]}"') + path('M90,34 L90,52', st(P['psDark'], 5) + ' opacity=".7"'))
    h += ell(90, 62, 4.8, 3.6, fl(P['psNose'], P['psNoseLine'], 1.6)) + ell(88.6, 60.8, 1.5, .9, 'fill="#FFFFFF" opacity=".7"')
    if swing:
        h += path('M72,52 Q78,44 84,52 M96,52 Q102,44 108,52', st(P['eye'], 3.6))
        h += path('M83,67 Q90,78 97,67 Z', fl(P['tongue'], P['psLine'], 2))
    else:
        for x in (78, 102):
            h += ell(x, 51, 6.6, 7.4, f'fill="{P["eye"]}"')
            h += circ(x - 2, 48.4, 2.6, 'fill="#FFFFFF"') + circ(x + 2, 53.8, 1.1, 'fill="#FFFFFF"')
        h += path('M90,66 L90,68 M84,68 Q87,71 90,68 Q93,71 96,68', st(P['psLine'], 2.2))
    h += ell(70, 67, 5, 3.4, f'fill="{P["cheek"]}" opacity=".75"') + ell(110, 67, 5, 3.4, f'fill="{P["cheek"]}" opacity=".75"')
    o += g(h, 'translate(-14 4) rotate(-6 90 56)')
    # the raised (hanging) arm in front, beside the head: right shoulder up to the paw at (90,6)
    o += arm_((110, 84), (90, 9), (118, 34))
    if swing:   # happy chatter lines
        o += path('M34,30 q-8,8 -2,18 M22,22 q-12,14 -2,30', st('#FFFFFF', 3.2) + ' opacity=".95"')
    return svg(180, 200, o, ''.join(doc.defs))


# ======================================================================= ICON
def daisy(doc, cx, cy, S):
    """the giant cream garden flower seen from slightly above (the isle look): petals round a honey-cream disc."""
    o = ''
    n = 13
    order = sorted(range(n), key=lambda i: math.sin(2 * math.pi * i / n))   # back petals first
    for i in order:
        a = 2 * math.pi * i / n
        px, py = cx + math.cos(a) * S * .5, cy + math.sin(a) * S * .19
        ang = math.degrees(math.atan2(math.sin(a) * .38, math.cos(a))) + 90
        tint = ('#FBF5EA', '#F6E2D8', '#FBF5EA', '#F8EFD0')[i % 4]
        d = ell_d(0, 0, S * .12, S * .27)
        o += g(path(d, fl(tint, '#C9B89A', 3.4)) + path(f'M0,{f(S * .17)} L0,{f(-S * .15)}', st('#E6D8C0', 2)),
               f'translate({f(px)} {f(py)}) rotate({f(ang)}) scale(1 {f(.6 + .4 * abs(math.cos(a)))})')
    o += ell(cx, cy, S * .4, S * .15, fl('#F2E3B8', '#A98F5A', 4))
    o += ell(cx, cy - 1, S * .26, S * .09, 'fill="none" stroke="#D9C58E" stroke-width="5" stroke-dasharray="1 7" stroke-linecap="round"')
    o += ell(cx - S * .12, cy - S * .05, S * .11, S * .03, 'fill="#FBF1D2" opacity=".9"')
    return o


def icon_svg():
    doc = Doc('i')
    sky = doc.add('linearGradient', '<stop offset="0" stop-color="#A9D2EE"/><stop offset=".62" stop-color="#F2DDD0"/>'
                  '<stop offset="1" stop-color="#F7E6D2"/>', 'x1="0" y1="0" x2="0" y2="1"')
    o = f'<rect width="512" height="512" fill="url(#{sky})"/>'
    # soft clouds + a shower cloud
    for (x, y, s) in ((108, 70, 1.1), (300, 52, .8), (476, 250, .7)):
        o += g(ell(0, 0, 46, 18, 'fill="#FFFFFF" opacity=".92"') + circ(-14, -10, 20, 'fill="#FFFFFF" opacity=".92"') +
               circ(16, -14, 24, 'fill="#FFFFFF" opacity=".92"'), f'translate({x} {y}) scale({s})')
    # a few raindrops (thin, pale)
    for (x, y) in ((70, 110), (112, 128), (150, 104), (300, 96), (328, 122), (40, 170), (230, 150), (186, 196)):
        o += path(f'M{x},{y} l-4,14', st('#E8F2FA', 3.4) + ' opacity=".9"')
    # far rolling hills + patchwork fields
    o += path('M0,352 Q70,300 150,326 Q240,288 330,320 Q420,290 512,314 L512,420 L0,420 Z', 'fill="#B9CDB8"')
    o += path('M0,372 Q90,340 190,360 Q300,330 400,356 Q460,344 512,350 L512,430 L0,430 Z', 'fill="#A6BFA3"')
    o += path('M60,356 L140,344 M210,352 L300,336 M360,346 L450,336', st('#C6D6C0', 3))
    o += path('M228,331 L246,318 L264,331 Z', fl('#C9A08A', '#9C7A66', 2)) + '<rect x="232" y="331" width="28" height="14" fill="#E9DCC8"/>'
    for (x, y, r) in ((100, 332, 14), (380, 326, 12), (430, 334, 10)):
        o += circ(x, y, r, 'fill="#93AE8E"') + path(f'M{x},{y + r} l0,8', st('#8E7A66', 3))
    # the giant garden flower on its stem, upper right (rising from behind the hedge)
    fx, fy, S = 394, 180, 150
    o += path(f'M{fx + 4},{fy + 20} C{fx + 18},{fy + 120} {fx - 14},{fy + 190} {fx + 6},{fy + 280}', st('#5E7A52', 16))
    o += path(f'M{fx + 4},{fy + 20} C{fx + 18},{fy + 120} {fx - 14},{fy + 190} {fx + 6},{fy + 280}', st('#8FAE78', 10))
    o += leaf(doc, fx + 6, fy + 150, 58, 56, 26, '#8FAE78', '#7E9C6A', '#5E7A52', 3.4)
    o += leaf(doc, fx + 1, fy + 112, -62, 48, 22, '#8FAE78', '#7E9C6A', '#5E7A52', 3.4)
    o += path(f'M{fx - 30},{fy + 22} Q{fx},{fy + 46} {fx + 32},{fy + 22} Q{fx},{fy + 30} {fx - 30},{fy + 22} Z', fl('#8FAE78', '#5E7A52', 3))
    o += daisy(doc, fx, fy, S)
    o += ell(fx, fy - 1, S * .32, S * .11, 'fill="none" stroke="#FFFFFF" stroke-width="4" stroke-dasharray="10 9" opacity=".95"')
    for (x, y) in ((fx - 52, fy - 6), (fx + 40, fy + 10)):   # glossy raindrops on the petals
        o += ell(x, y, 3.4, 4.4, 'fill="#E8F4FA" stroke="#A9C6D2" stroke-width="1.4"')
    # garden foreground: a rounded trimmed hedge, a cream picket fence, a terracotta pot and the lawn
    hedge = 'M0,430 Q30,398 70,414 Q110,392 150,412 Q196,394 236,414 Q280,396 320,414 Q366,394 406,412 Q450,396 480,414 Q500,404 512,410 L512,512 L0,512 Z'
    o += path(hedge, fl('#7E9C72', '#5E7A56', 4))
    o += path('M0,452 Q60,436 130,448 Q220,432 300,448 Q390,434 512,446 L512,512 L0,512 Z', 'fill="#6E8C66"')
    for (x, y) in ((40, 424), (120, 420), (210, 424), (300, 420), (388, 422), (462, 424)):
        o += ell(x, y, 18, 6, 'fill="#93B086" opacity=".8"')
    for i in range(9):   # picket fence in front, lower right
        x = 300 + i * 24
        o += path(f'M{x},512 L{x},466 L{x + 8},456 L{x + 16},466 L{x + 16},512 Z', fl('#EFE8DA', '#B5AA96', 3))
    o += path('M292,480 L512,480 M292,500 L512,500', st('#B5AA96', 9)) + path('M292,480 L512,480 M292,500 L512,500', st('#EFE8DA', 5))
    o += '<rect x="0" y="496" width="290" height="16" fill="#9DB88C"/>'
    o += path('M236,498 L272,498 L266,470 L242,470 Z', fl('#C98F72', '#85573F', 3.4)) + path('M238,476 L270,476', st('#85573F', 3))
    o += leaf(doc, 252, 470, -30, 22, 12) + leaf(doc, 256, 470, 34, 20, 11)
    for (x, y) in ((60, 470), (94, 480), (150, 466), (196, 482)):   # small pale flowers in the bed
        o += circ(x, y, 7, fl('#F6E2D8', '#C9B89A', 2)) + circ(x, y, 2.6, 'fill="#F2E3B8"')
    # sparkly dotted trail from the lower left up to the nozzle
    rx, ry, rr = 116, 432, 38
    for (x, y) in ((-4, 500), (18, 486), (42, 472), (66, 460)):
        o += circ(x, y, 11, 'fill="#FFF1C4" opacity=".6"') + circ(x, y, 6, 'fill="#FFF8E2"')
    for (x, y, s) in ((30, 450, 9), (76, 432, 7), (8, 470, 7)):
        o += sparkle(x, y, s, '#FFFFFF')
    o += path(f'M{fx - 96},{fy + 52} Q{fx - 86},{fy + 14} {fx - 62},{fy + 6}', 'fill="none" stroke="#FFFFFF" stroke-width="6" '
              'stroke-linecap="round" stroke-dasharray="0.1 18" opacity=".9"')
    for (dx, dy, r) in ((-4, 18, 16), (-20, 40, 13), (-40, 58, 10)):
        x, y = rot(rx + dx, ry + dy, rr, rx, ry)
        o += circ(x, y, r, 'fill="#FFF6E6" opacity=".92"')
    k = 0.96
    fl_ = g(flame_inner(doc, 30, 0, 0.9), f'translate({ROCKET["nozzle"][0] - 30} {ROCKET["nozzle"][1] - 6})')
    mk = g(upper_body(doc, 'icon'), f'translate({ROCKET["seat"][0]} {ROCKET["seat"][1]}) scale({MIKA_SCALE})')
    inner = fl_ + rocket_back_inner(doc) + mk + rocket_front_inner(doc)
    o += g(inner, f'translate({rx} {ry}) rotate({rr}) scale({k}) translate({-ROCKET["nozzle"][0]} {-ROCKET["nozzle"][1]})')
    for (x, y, s) in ((490, 60, 12), (220, 100, 9), (30, 250, 8), (318, 176, 7)):
        o += sparkle(x, y, s, '#FFFFFF', .95)
    return svg(512, 512, o, ''.join(doc.defs))


# ======================================================================= main
FRAMES = ['idle', 'blink', 'talk', 'happy', 'cheer', 'think', 'oops', 'wave', 'giggle', 'look']
# measured with node tools/mika_sheet.js (union of the ride-frame bboxes, a few px of slack)
RIDE_BOX = [14, 1, 194, 198]
STAND_BOX = [48, 14, 240, 294]


def main():
    for pose in FRAMES:
        write(f'characters/mika_ride_{pose}.svg', ride_svg(pose))
    for pose in ('stand', 'dance', 'title'):
        write(f'characters/mika_{pose}.svg', stand_svg(pose))
    write('characters/rocket_back.svg', rocket_back_svg())
    write('characters/rocket_front.svg', rocket_front_svg())
    write('characters/flame.svg', flame_svg())
    write('characters/robin.svg', robin_svg(False))
    write('characters/robin_call.svg', robin_svg(True))
    write('characters/possum.svg', possum_svg(False))
    write('characters/possum_swing.svg', possum_svg(True))
    write('icon.svg', icon_svg())

    R = ROCKET
    hd = [round(WAIST[0] + HEAD_C[0]), round(WAIST[1] + HEAD_C[1])]
    ht = [round(WAIST[0] + POT_TOP[0]), round(WAIST[1] + POT_TOP[1])]
    # top of the whole rocket = the sprout tip of seated Mika (ride frame y -> rocket y)
    nose_y = round(R['seat'][1] + (WAIST[1] + SPROUT_TOP - WAIST[1]) * MIKA_SCALE)
    body_top = round(ROSE[1] - ROSE[3] - 4)
    js = ("/* Mika's Garden Rocket - KG.MIKA_POINTS + KG.ROCKET_POINTS (written by tools/art_mika.py; do not edit by hand).\n"
          " * MIKA_POINTS: points in Mika's frames.\n"
          " *   waist    anchor of the 200x200 ride frames (characters/mika_ride_*.svg) = where it goes on ROCKET_POINTS.seat\n"
          " *   box      hit box [x0, y0, x1, y1] of the ride frames (sprout tip to the rim, scarf tails to the raised paws)\n"
          " *   head     head centre in the ride frames; hatTop = top of the flower-pot helmet (ride frames)\n"
          " *   stand    the 300x300 standing frames (mika_stand / mika_dance / mika_title): feet anchor + hit box\n"
          " * ROCKET_POINTS: points in the rocket's 160x280 viewBox (rocket_back.svg / rocket_front.svg, nose UP).\n"
          " *   nozzle   anchor = nozzle bottom (the flame's top-centre (30,0) goes here)\n"
          " *   seat     where Mika's waist anchor sits; draw: back -> Mika frame -> front, all with the same rotation\n"
          " *   mikaScale  draw the 200x200 ride frame at mikaScale x the rocket's px scale (s = rocketH / 280):\n"
          " *            frame px = 200 * s * mikaScale = 0.62 * rocketH = layout.mikaH\n"
          " *   nose     top of the whole rocket incl. seated Mika (her pot's sprout); bodyTop = y of the rocket's own top (the brass rose)\n"
          " *   rim      y of the cockpit rim line; com = centre of mass (rotate about it in flight); w = width incl. fins */\n"
          "(function (KG) {\n  'use strict';\n"
          f"  KG.MIKA_POINTS = {{ waist: [{WAIST[0]}, {WAIST[1]}], box: {RIDE_BOX}, head: {hd}, hatTop: {ht},\n"
          f"    stand: {{ feet: [{FEET[0]}, {FEET[1]}], box: {STAND_BOX} }} }};\n"
          f"  KG.ROCKET_POINTS = {{ nozzle: [{R['nozzle'][0]}, {R['nozzle'][1]}], seat: [{R['seat'][0]}, {R['seat'][1]}], "
          f"nose: [80, {nose_y}], bodyTop: {body_top}, com: [{R['com'][0]}, {R['com'][1]}],\n"
          f"    rim: {R['rim']}, w: {R['w']}, mikaScale: {MIKA_SCALE} }};\n"
          "})(typeof window !== 'undefined' ? (window.KG = window.KG || {}) : (globalThis.KG = globalThis.KG || {}));\n")
    with open(JS_OUT, 'w') as fh:
        fh.write(js)
    print('wrote', len(FRAMES), 'ride frames, 3 stand frames, rocket back/front, flame, robin x2, possum x2, icon, mika_points.js')


if __name__ == '__main__':
    main()
