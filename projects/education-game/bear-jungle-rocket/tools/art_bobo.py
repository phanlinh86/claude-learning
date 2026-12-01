#!/usr/bin/env python3
"""Character art generator for Bobo's Jungle Rocket (character artist A). 100 % original vector art.

Writes (relative to game/assets/default/):
  characters/bobo_ride_{idle,blink,talk,happy,cheer,think,oops,wave,giggle,look}.svg
        0 0 200 200, WAIST ANCHOR (100,188). Bobo = a small round sun-bear cub in a cream aviator cap with goggles and a
        dusty-teal scarf, 3/4 view facing RIGHT, upper body as he sits in the cockpit. Head + body identical in every
        frame (oops tilts the head a little); only the arms, eyes, mouth, goggles and scarf tails change.
  characters/bobo_{stand,dance,title}.svg      0 0 300 300, FEET ANCHOR (150,290), full body.
  characters/rocket_back.svg, rocket_front.svg 0 0 160 280, NOZZLE ANCHOR (80,276), nose up. back = whole rocket incl.
        the dark cockpit inside; front = the cockpit tub's front (coconut shell + rim lip) + the leaf windshield.
  characters/flame.svg                         0 0 60 100, anchor top-centre (30,0) = the nozzle.
  characters/toucan.svg, toucan_call.svg       0 0 160 140, perch feet (80,136), facing LEFT.
  characters/gibbon.svg, gibbon_swing.svg      0 0 180 200, hang point = raised hand (90,6).
  icon.svg                                     0 0 512 512, full bleed, opaque, no text.
Also writes game/js/bobo_points.js (BJ.BOBO_POINTS, BJ.ROCKET_POINTS).

Composite (render): rocket drawn at s = rocketH / 280 about the nozzle; then Bobo's ride frame at s * boboScale with its
waist (100,188) on ROCKET_POINTS.seat (same rotation); then rocket_front at s. boboScale = 0.868 -> the 200 px frame is
0.62 * rocketH tall (= layout.boboH), and Bobo's head top reaches the top of the 280 box.

Usage: python3 tools/art_bobo.py   then   node tools/bobo_sheet.js   and   node tools/render_icons.js
Style (docs/DESIGN.md section 3): flat cartoon, ~4 px outline in a darker tone (never black), one-step cel shade +
one soft highlight upper-left; no <text>/fonts/scripts/external refs, no filters. Deterministic output.
"""
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'game', 'assets', 'default')
JS_OUT = os.path.join(ROOT, 'game', 'js', 'bobo_points.js')
LW = 4.0

P = {  # DESIGN.md section 3 (Bobo never uses an answer colour)
    'fur': '#8A5E48', 'furSh': '#6E4836', 'furLine': '#4E3226', 'furHi': '#A57A62',
    'muz': '#F2DEC4', 'muzSh': '#E2C8A8', 'nose': '#3E2820', 'chest': '#F3DDB0', 'chestSh': '#E4C994',
    'eye': '#2A1E1A', 'cheek': '#E9A090', 'mouth': '#6A2E28', 'tongue': '#E98C86', 'earIn': '#EBCFB4',
    'cap': '#EFE4CF', 'capSh': '#DDCDAE', 'capLine': '#9C8A6C', 'capHi': '#FBF5EA',
    'gog': '#8A6A4E', 'gogLine': '#5E4836', 'lens': '#9CC7C2', 'lensHi': '#E4F3F1',
    'scarf': '#7FA8A2', 'scarfSh': '#668F89', 'scarfLine': '#4C6E69',
    # rocket
    'bam': '#D9C48A', 'bamSh': '#C4AC6E', 'bamNode': '#B39A5E', 'bamLine': '#7E6A3E', 'bamHi': '#EFE2B8',
    'coco': '#9A6A48', 'cocoSh': '#7E543A', 'cocoLine': '#5A3A26', 'cocoHi': '#B48562', 'band': '#F1E4C8',
    'pit': '#4A3428', 'pitSh': '#3A281F',
    'glass': '#DDEFF2', 'glassLine': '#6F9A8E',
    'fin': '#9DB78A', 'finSh': '#86A273', 'finLine': '#5E7A52', 'finVein': '#7E9A6C',
    'noz': '#8A7A66', 'nozLine': '#5A4E40', 'rope': '#B08A5A',
    # toucan
    'tou': '#3A3230', 'touSh': '#2C2624', 'touLine': '#1E1917', 'touHi': '#564B47', 'bib': '#F4E6C8', 'bibSh': '#E3D0AA',
    'billA': '#F3B27A', 'billB': '#E9C98A', 'billLine': '#A9744A', 'billTip': '#3E3430', 'touEye': '#9CC7C2',
    'talon': '#8E8A9A', 'talonLine': '#5E5A6A',
    # gibbon
    'gib': '#D9C2A0', 'gibSh': '#C2A982', 'gibLine': '#8A7252', 'gibHi': '#EEDDC2', 'gibFace': '#5A463C',
    'gibRing': '#F6ECDA', 'gibSkin': '#B89A7E',
}

WAIST = (100, 188)            # ride frame anchor
FEET = (150, 290)             # stand frame anchor
STAND_WAIST = (150, 200)      # where the shared upper body sits in the 300 frame (feet at local y +90)
BOBO_SCALE = 0.868            # ride frame px : rocket px
ROCKET = {'nozzle': (80, 276), 'seat': (80, 163), 'nose': (80, 16), 'com': (80, 196), 'w': 110,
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


# ======================================================================= BOBO (local coords: waist = (0,0))
HEAD = (6, -104, 54, 48)     # head ellipse cx, cy, rx, ry
EYE_N = (-2, -106, 10.5)     # near eye
EYE_F = (40, -108, 9.0)      # far eye
MUZ = (30, -82, 25, 18)      # muzzle ellipse
NOSE = (40, -93)
SH_N = (-30, -44)            # near shoulder
SH_F = (36, -46)             # far shoulder
NECK = (8, -60)              # head tilt pivot
TORSO = (2, -18, 45, 46)     # torso ellipse (bottom +28: hidden by the cockpit in the ride frames)


def torso_d(full=False):
    cx, cy, rx, ry = TORSO
    d = ell_d(cx, cy, rx, ry)
    if full:   # round belly + hips for the standing frames
        d += ' ' + ell_d(2, 22, 49, 44)
    return d


def chest_mark():
    """The sun-bear chest crescent (a broad U just under the scarf)."""
    pts = [(-16, -48), (-8, -30), (12, -22), (32, -28), (42, -48), (32, -40), (14, -34), (-4, -38)]
    return path(smooth(pts), fl(P['chest'], P['chestSh'], 2.2))


def torso(doc, full=False):
    hi = ell(-22, -42, 14, 20, f'fill="{P["furHi"]}" opacity=".8" transform="rotate(30 -22 -42)"')
    inner = chest_mark()
    if full:   # cream belly patch? (sun bears don't have one) - a soft lighter tummy instead
        inner += ell(12, 34, 26, 22, f'fill="{P["furHi"]}" opacity=".35"')
    return doc.solid(torso_d(full), P['fur'], P['furSh'], P['furLine'], dx=-9, dy=-9, hi=hi, inner=inner)


def ear(x, y, r, ang):
    o = ell(x, y, r, r * 0.92, fl(P['fur'], P['furLine']) + f' transform="rotate({ang} {f(x)} {f(y)})"')
    o += ell(x + 1, y + 1.5, r * 0.52, r * 0.46, f'fill="{P["earIn"]}" transform="rotate({ang} {f(x)} {f(y)})"')
    return o


def eye(cx, cy, r, mode, look=(0, 0)):
    if mode in ('open', 'wide', 'up'):
        rr = r * (1.12 if mode == 'wide' else 1.0)
        o = ell(cx, cy, rr * 0.92, rr * 1.08, f'fill="{P["eye"]}"')
        px, py = cx + look[0], cy + look[1]
        o += circ(px - rr * 0.30, py - rr * 0.40, rr * 0.40, 'fill="#FFFFFF"')
        o += circ(px + rr * 0.32, py + rr * 0.40, rr * 0.17, 'fill="#FFFFFF"')
        return o
    if mode == 'closed':
        return path(f'M{f(cx - r)},{f(cy - 1)} Q{f(cx)},{f(cy + r * 0.8)} {f(cx + r)},{f(cy - 1)}', st(P['eye'], 3.8))
    # happy ^ ^
    return path(f'M{f(cx - r)},{f(cy + r * 0.3)} Q{f(cx)},{f(cy - r * 1.1)} {f(cx + r)},{f(cy + r * 0.3)}', st(P['eye'], 4.2))


def mouth(mode):
    mx, my = NOSE[0] - 2, NOSE[1] + 9    # mouth centre point under the nose
    line = st(P['furLine'], 2.8)
    if mode == 'smile':
        return path(f'M{f(mx)},{f(my - 4)} L{f(mx)},{f(my)} M{f(mx - 11)},{f(my - 1)} Q{f(mx - 5)},{f(my + 6)} {f(mx)},{f(my)} '
                    f'Q{f(mx + 5)},{f(my + 6)} {f(mx + 9)},{f(my - 2)}', line)
    if mode == 'hmm':
        return path(f'M{f(mx)},{f(my - 4)} L{f(mx)},{f(my)} M{f(mx - 8)},{f(my + 3)} Q{f(mx)},{f(my + 1)} {f(mx + 7)},{f(my + 4)}',
                    line)
    if mode == 'o':
        return path(f'M{f(mx)},{f(my - 4)} L{f(mx)},{f(my - 1)}', line) + ell(mx, my + 4, 4.2, 5, fl(P['mouth'], P['furLine'], 2.4))
    if mode == 'talk':
        d = f'M{f(mx - 10)},{f(my)} Q{f(mx)},{f(my - 3)} {f(mx + 9)},{f(my - 1)} Q{f(mx + 6)},{f(my + 12)} {f(mx - 1)},{f(my + 12)} ' \
            f'Q{f(mx - 8)},{f(my + 11)} {f(mx - 10)},{f(my)} Z'
        return (path(d, fl(P['mouth'], P['furLine'], 2.6)) + ell(mx - 1, my + 8.5, 5, 3, f'fill="{P["tongue"]}"') +
                path(f'M{f(mx)},{f(my - 4)} L{f(mx)},{f(my - 1.5)}', line))
    # big happy open mouth
    d = f'M{f(mx - 13)},{f(my - 2)} Q{f(mx)},{f(my + 1)} {f(mx + 11)},{f(my - 3)} Q{f(mx + 9)},{f(my + 15)} {f(mx - 1)},{f(my + 15)} ' \
        f'Q{f(mx - 11)},{f(my + 14)} {f(mx - 13)},{f(my - 2)} Z'
    return (path(d, fl(P['mouth'], P['furLine'], 2.6)) + ell(mx - 1, my + 10.5, 6.5, 3.6, f'fill="{P["tongue"]}"') +
            path(f'M{f(mx)},{f(my - 5)} L{f(mx)},{f(my - 2)}', line))


def goggles(doc, down):
    """Round goggles: on the cap (up) or over the eyes (down)."""
    o = ''
    if down:
        a, b = (EYE_N[0], EYE_N[1] + 1, 15), (EYE_F[0] + 1, EYE_F[1], 12.5)
        o += path(f'M{f(a[0] + 12)},{f(a[1] - 2)} Q{f((a[0] + b[0]) / 2)},{f(a[1] - 6)} {f(b[0] - 10)},{f(b[1] - 2)}',
                  st(P['gogLine'], 5))
        strap = f'M{f(a[0] - 14)},{f(a[1] - 3)} Q{f(-34)},{f(-112)} {f(-50)},{f(-116)}'
    else:
        a, b = (4, -138, 10.5), (36, -142, 9)
        o += path(f'M{f(a[0] + 9)},{f(a[1] - 1)} Q{f((a[0] + b[0]) / 2)},{f(a[1] - 5)} {f(b[0] - 8)},{f(b[1])}', st(P['gogLine'], 4.6))
        strap = f'M{f(a[0] - 10)},{f(a[1])} Q{f(-26)},{f(-134)} {f(-48)},{f(-128)}'
    o = path(strap, st(P['gogLine'], 7)) + path(strap, st(P['gog'], 3.6)) + o
    for (x, y, r) in (b, a):
        o += circ(x, y, r, fl(P['gog'], P['gogLine'], 3.2))
        o += circ(x, y, r * 0.72, f'fill="{P["lens"]}" opacity="{".62" if down else "1"}"')
        o += path(f'M{f(x - r * .45)},{f(y - r * .1)} Q{f(x - r * .4)},{f(y - r * .45)} {f(x - r * .05)},{f(y - r * .5)}',
                  st(P['lensHi'], 2.6 if r > 11 else 2.2))
    return o


def cap(doc):
    """Cream aviator cap: dome over the top of the head, brow edge higher at the front, a flap on the near side."""
    hx, hy, rx, ry = HEAD
    dome = smooth([(-50, -112), (-48, -134), (-30, -152), (-4, -158), (26, -156), (48, -146), (60, -130), (56, -124),
                   (40, -128), (18, -126), (-8, -122), (-30, -116)])
    hi = ell(-18, -146, 16, 6, f'fill="{P["capHi"]}" opacity=".95" transform="rotate(-14 -18 -146)"')
    o = doc.solid(dome, P['cap'], P['capSh'], P['capLine'], dx=-5, dy=-6, w=3.6, hi=hi)
    o += path('M8,-157 Q12,-142 10,-125', st(P['capSh'], 2.6))
    # ear flap on the near side (over the back of the cheek) with a button
    flap = smooth([(-52, -120), (-36, -122), (-30, -108), (-34, -96), (-44, -92), (-52, -102)])
    o += doc.solid(flap, P['cap'], P['capSh'], P['capLine'], dx=-3, dy=-4, w=3.4)
    o += path('M-47,-114 Q-38,-108 -40,-98', st(P['capSh'], 2.2) + ' stroke-dasharray="3 4"')
    o += circ(-40, -97, 3, fl(P['gog'], P['gogLine'], 2))
    return o


def head(doc, eyes='open', mth='smile', look=(0, 0), gog_down=False, tilt=0):
    hx, hy, rx, ry = HEAD
    o = ''
    # ears poke out of the cap (drawn first so the cap overlaps their base)
    o += ear(-30, -148, 14, -20) + ear(34, -154, 12, 18)
    hi = ell(-26, -116, 12, 7, f'fill="{P["furHi"]}" opacity=".7" transform="rotate(-30 -26 -116)"')
    o += doc.solid(ell_d(hx, hy, rx, ry), P['fur'], P['furSh'], P['furLine'], dx=-7, dy=-7, hi=hi)
    # muzzle + nose
    mx, my, mrx, mry = MUZ
    o += doc.solid(ell_d(mx, my, mrx, mry, -6), P['muz'], P['muzSh'], P['furLine'], dx=-4, dy=-4, w=3.0)
    o += ell(NOSE[0], NOSE[1], 8.5, 6, f'fill="{P["nose"]}" transform="rotate(-6 {NOSE[0]} {NOSE[1]})"')
    o += ell(NOSE[0] - 2.5, NOSE[1] - 2.2, 3, 1.6, 'fill="#FFFFFF" opacity=".55"')
    o += mouth(mth)
    # cheeks
    o += ell(-14, -86, 9, 6, f'fill="{P["cheek"]}" opacity=".85"')
    o += ell(56, -90, 5.5, 5, f'fill="{P["cheek"]}" opacity=".7"')
    # eyes
    o += eye(*EYE_N, mode=eyes, look=look)
    o += eye(*EYE_F, mode=eyes, look=(look[0] * .8, look[1] * .8))
    o += cap(doc)
    o += goggles(doc, gog_down)
    return g(o, f'rotate({tilt} {NECK[0]} {NECK[1]})' if tilt else '')


def scarf(doc, blown=False):
    """Neck wrap + two tails flowing back (left)."""
    wrap = smooth([(-34, -64), (-10, -57), (18, -55), (44, -62), (46, -53), (20, -45), (-10, -47), (-36, -54)])
    if blown:
        t1 = smooth([(-30, -58), (-52, -66), (-72, -60), (-88, -68), (-84, -54), (-68, -48), (-50, -50), (-32, -48)])
        t2 = smooth([(-30, -52), (-48, -46), (-66, -38), (-82, -42), (-74, -30), (-56, -30), (-36, -42)])
    else:
        t1 = smooth([(-30, -58), (-46, -56), (-60, -44), (-62, -28), (-50, -32), (-44, -44), (-30, -48)])
        t2 = smooth([(-26, -52), (-38, -44), (-42, -26), (-32, -30), (-24, -44)])
    o = doc.solid(t2, P['scarfSh'], P['scarfSh'], P['scarfLine'], dx=0, dy=0, w=3.2)
    o += doc.solid(t1, P['scarf'], P['scarfSh'], P['scarfLine'], dx=-3, dy=-3, w=3.2)
    o += path('M-46,-56 L-50,-46 M-56,-50 L-58,-40' if not blown else 'M-60,-62 L-62,-52 M-74,-60 L-76,-50', st(P['scarfLine'], 1.8) + ' opacity=".6"')
    o += doc.solid(wrap, P['scarf'], P['scarfSh'], P['scarfLine'], dx=-3, dy=-4, w=3.2,
                   inner=path('M-24,-55 Q4,-49 36,-56', st(P['scarfSh'], 2.4)))
    return o


def paw(x, y, r=11, ang=0, col=None):
    col = col or P['fur']
    o = ell(x, y, r, r * 0.88, fl(col, P['furLine']) + f' transform="rotate({ang} {f(x)} {f(y)})"')
    for k in (-1, 0, 1):   # little toe marks
        a = math.radians(ang + k * 32)
        sx, sy = x + math.cos(a - math.pi / 2) * r * 0.62, y + math.sin(a - math.pi / 2) * r * 0.62
        o += circ(sx, sy, 1.6, f'fill="{P["furLine"]}" opacity=".5"')
    return o


#  arm spec: (paw x, paw y, ctrl x, ctrl y, paw angle (deg, toes direction measured from up), motion lines?)
ARMS = {
    'rim':    {'n': (-42, -21, -52, -36, -10), 'f': (50, -22, 56, -40, 10)},
    'happy':  {'n': (-52, -32, -50, -40, -40), 'f': (60, -34, 54, -44, 40)},
    'cheer':  {'n': (-54, -138, -60, -90, -15), 'f': (66, -140, 70, -92, 15)},
    'think':  {'n': (16, -66, -16, -16, 30), 'f': (50, -22, 56, -40, 10)},
    'oops':   {'n': (-42, -21, -52, -36, -10), 'f': (72, -104, 70, -66, 25)},
    'wave':   {'n': (-42, -21, -52, -36, -10), 'f': (58, -126, 72, -84, 20, True)},
    'giggle': {'n': (20, -68, -18, -14, 40), 'f': (50, -22, 56, -40, 10)},
}

#            eyes      mouth    look       arms      goggles  tilt  scarf blown
RIDE = {
    'idle':   ('open',  'smile', (0, 0),   'rim',    False,   0,    False),
    'blink':  ('closed', 'smile', (0, 0),  'rim',    False,   0,    False),
    'talk':   ('open',  'talk',  (0, 0),   'rim',    False,   0,    False),
    'happy':  ('wide',  'big',   (0, 0),   'happy',  False,   0,    False),
    'cheer':  ('happy', 'big',   (0, 0),   'cheer',  False,   0,    False),
    'think':  ('up',    'hmm',   (2, -3),  'think',  False,   0,    False),
    'oops':   ('wide',  'o',     (1, 0),   'oops',   False,   -7,   False),
    'wave':   ('open',  'big',   (0, 0),   'wave',   False,   0,    False),
    'giggle': ('happy', 'big',   (0, 0),   'giggle', False,   0,    False),
    'look':   ('up',    'smile', (2, -2),  'rim',    True,    0,    True),
}


def arm(doc, sh, spec, front):
    x, y, cx, cy, ang = spec[:5]
    col = P['fur'] if front else P['furSh']
    o = limb(sh, (x, y), (cx, cy), 20, col, P['furLine'])
    o += paw(x, y, 11.5, ang, col)
    if len(spec) > 5 and spec[5]:   # waving motion lines
        o += path(f'M{f(x + 14)},{f(y - 12)} Q{f(x + 21)},{f(y)} {f(x + 14)},{f(y + 12)} '
                  f'M{f(x + 23)},{f(y - 17)} Q{f(x + 32)},{f(y)} {f(x + 23)},{f(y + 17)}', st('#FFFFFF', 3.4) + ' opacity=".95"')
    return o


def upper_body(doc, pose, full=False, arms_override=None):
    eyes, mth, look, arms, gd, tilt, blown = RIDE[pose]
    A = dict(ARMS[arms])
    if arms_override:
        A.update(arms_override)
    o = arm(doc, SH_F, A['f'], False)          # far arm behind
    o += torso(doc, full)
    o += scarf(doc, blown)
    o += head(doc, eyes, mth, look, gd, tilt)
    o += arm(doc, SH_N, A['n'], True)           # near arm in front
    return o


def ride_svg(pose):
    doc = Doc('b')
    body = g(upper_body(doc, pose), f'translate({WAIST[0]} {WAIST[1]})')
    return svg(200, 200, body, ''.join(doc.defs))


def leg(doc, hip, foot, toe_ang=0, front=True):
    col = P['fur'] if front else P['furSh']
    o = limb(hip, (foot[0], foot[1] - 8), ((hip[0] + foot[0]) / 2, (hip[1] + foot[1]) / 2), 24, col, P['furLine'])
    fd = ell_d(foot[0] + 6, foot[1], 18, 10, toe_ang)
    o += path(fd, fl(col, P['furLine']))
    # pale sole pad hint
    o += ell(foot[0] + 4, foot[1] + 2, 10, 4.5, f'fill="{P["muzSh"]}" opacity=".55" transform="rotate({toe_ang} {f(foot[0] + 4)} {f(foot[1] + 2)})"')
    return o


def stand_body(doc, pose, held_back=''):
    """Full body in local coords (waist (0,0), feet bottom at y +90)."""
    if pose == 'dance':
        legs_b = leg(doc, (-20, 46), (-24, 80), 0, front=False)
        legs_f = leg(doc, (24, 46), (46, 62), -28, front=True)
        ub = upper_body(doc, 'cheer', full=True, arms_override={'n': (-62, -128, -66, -82, -25), 'f': (70, -96, 70, -64, 30)})
        return g(held_back + legs_b + legs_f + ub, 'rotate(-6 0 90)')
    legs = leg(doc, (-20, 46), (-24, 80), 0, front=False) + leg(doc, (24, 48), (24, 80), 0, front=True)
    if pose == 'title':
        ub = upper_body(doc, 'wave', full=True, arms_override={'n': (-56, -26, -54, -44, -70)})
        return held_back + legs + ub
    return legs + upper_body(doc, 'idle', full=True, arms_override={'n': (-46, 6, -54, -18, -10), 'f': (50, 4, 58, -18, 10)})


def stand_svg(pose):
    doc = Doc('s')
    held = ''
    if pose == 'title':
        # the bamboo rocket standing behind-left of Bobo (local coords), nozzle on the ground
        k = 0.92
        held = g(rocket_back_inner(doc, lit=False) + rocket_front_inner(doc, windshield=True),
                 f'translate(-96 90) scale({k}) translate(-80 -276)')
    body = stand_body(doc, pose, held)
    return svg(300, 300, g(body, f'translate({STAND_WAIST[0]} {STAND_WAIST[1]})'), ''.join(doc.defs))


# ======================================================================= ROCKET (0 0 160 280, nozzle (80,276))
def leaf_d(base, tip, w, bend=0.0):
    """A leaf from base to tip, half-width w (bend pushes the tip curve sideways)."""
    bx, by = base
    tx, ty = tip
    dx, dy = tx - bx, ty - by
    L = math.hypot(dx, dy)
    nx, ny = -dy / L, dx / L
    m1 = (bx + dx * .35 + nx * w + nx * bend, by + dy * .35 + ny * w + ny * bend)
    m2 = (bx + dx * .35 - nx * w + nx * bend, by + dy * .35 - ny * w + ny * bend)
    q1 = (bx + dx * .75 + nx * w * .6 + nx * bend * 1.6, by + dy * .75 + ny * w * .6 + ny * bend * 1.6)
    q2 = (bx + dx * .75 - nx * w * .6 + nx * bend * 1.6, by + dy * .75 - ny * w * .6 + ny * bend * 1.6)
    return smooth([base, m1, q1, tip, q2, m2])


def fin(doc, base, tip, w, bend, back=False):
    d = leaf_d(base, tip, w, bend)
    if back:
        o = path(d, fl(P['finSh'], P['finLine'], 3.6))
    else:
        o = doc.solid(d, P['fin'], P['finSh'], P['finLine'], dx=-3, dy=-4, w=3.6)
    mx, my = (base[0] + tip[0]) / 2 + bend * .3, (base[1] + tip[1]) / 2
    o += path(f'M{P2(base)} Q{f(mx)},{f(my)} {P2(tip)}', st(P['finVein'], 2.2))
    return o


BAMBOO = (50, 110, 182, 260)     # x0, x1, y0, y1 of the bamboo tube
COCO_D = ('M30,146 C30,176 50,196 80,198 C110,196 130,176 130,146 '
          'C130,154 108,158 80,158 C52,158 30,154 30,146 Z')   # the coconut tub's outside (front of the rim down)


def rocket_back_inner(doc, lit=True):
    o = ''
    x0, x1, y0, y1 = BAMBOO
    # back fins (left / right big leaves; the middle one is in front)
    o += fin(doc, (58, 206), (16, 272), 17, -8)
    o += fin(doc, (102, 206), (144, 272), 17, 8)
    # nozzle
    o += path('M64,256 L96,256 L92,276 L68,276 Z', fl(P['noz'], P['nozLine'], 3.4))
    o += path('M68,264 L92,264', st('#A8987F', 2.4))
    # bamboo tube: 3 segments with nodes
    tube = f'M{x0},{y0} L{x1},{y0} L{x1},{y1} Q80,{y1 + 6} {x0},{y1} Z'
    hi = path(f'M{x0 + 10},{y0 + 6} L{x0 + 10},{y1 - 6}', st(P['bamHi'], 6) + ' opacity=".9"')
    nodes = ''
    for ny in (208, 236):
        nodes += path(f'M{x0 - 4},{ny} Q80,{ny + 5} {x1 + 4},{ny}', st(P['bamLine'], 7.6))
        nodes += path(f'M{x0 - 2},{ny} Q80,{ny + 5} {x1 + 2},{ny}', st(P['bamNode'], 4))
    o += doc.solid(tube, P['bam'], P['bamSh'], P['bamLine'], dx=-12, dy=0, w=3.8, hi=hi)
    o += nodes
    o += path('M92,190 L92,202 M96,216 L96,228 M90,244 L90,252', st(P['bamSh'], 2.4))
    # rope lashing where the tub sits on the tube
    o += path('M54,190 Q80,196 106,190 M54,184 Q80,190 106,184', st(P['rope'], 3.2))
    # middle fin (front, slim, pointing down)
    o += fin(doc, (80, 220), (80, 270), 10, 0)
    # coconut tub (outside) + the dark open cockpit inside + the back rim edge
    hi2 = ell(46, 160, 7, 14, f'fill="{P["cocoHi"]}" opacity=".9" transform="rotate(-30 46 160)"')
    band = path('M36,174 Q80,190 124,174', st(P['band'], 7))
    o += doc.solid(COCO_D, P['coco'], P['cocoSh'], P['cocoLine'], dx=-8, dy=-4, w=3.8, hi=hi2, inner=band)
    cx, cy, rx, ry = ROCKET['cockpit']
    o += ell(cx, cy, rx + 2, ry + 2, fl(P['coco'], P['cocoLine'], 3.6))
    o += ell(cx, cy + 1, rx - 3, ry - 2, f'fill="{P["pit"]}"')
    o += ell(cx + 6, cy + 3, rx - 14, ry - 5, f'fill="{P["pitSh"]}"')
    return o


def rocket_front_inner(doc, windshield=True):
    """Only what sits IN FRONT of Bobo: the tub's outside below the rim line + the rim's front lip + the windshield."""
    o = ''
    hi2 = ell(46, 162, 7, 13, f'fill="{P["cocoHi"]}" opacity=".9" transform="rotate(-30 46 162)"')
    band = path('M36,174 Q80,190 124,174', st(P['band'], 7)) + \
        path('M36,170.5 Q80,186.5 124,170.5 M36,177.5 Q80,193.5 124,177.5', st('#D8C6A0', 1.4))
    dots = ''.join(circ(52 + i * 14, 179 + (3.2 if 0 < i < 4 else 0.8), 1.8, f'fill="{P["cocoSh"]}"') for i in range(6))
    o += doc.solid(COCO_D, P['coco'], P['cocoSh'], P['cocoLine'], dx=-8, dy=-4, w=3.8, hi=hi2, inner=band + dots)
    # front lip of the rim (lower half of the rim ellipse, thick)
    cx, cy, rx, ry = ROCKET['cockpit']
    lip = (f'M{f(cx - rx - 2)},{f(cy)} C{f(cx - rx - 2)},{f(cy + ry + 4)} {f(cx + rx + 2)},{f(cy + ry + 4)} {f(cx + rx + 2)},{f(cy)} '
           f'C{f(cx + rx - 2)},{f(cy + ry + 8)} {f(cx - rx + 2)},{f(cy + ry + 8)} {f(cx - rx - 2)},{f(cy)} Z')
    o += path(lip, fl(P['band'], P['cocoLine'], 3))
    if windshield:
        # curved leaf-shaped windshield rising from the front-right of the rim
        ws = smooth([(96, 156), (120, 152), (134, 138), (140, 118), (136, 108), (124, 116), (108, 130), (98, 144)])
        o += path(ws, f'fill="{P["glass"]}" fill-opacity=".7" stroke="{P["glassLine"]}" stroke-width="3.4" stroke-linejoin="round"')
        o += path('M100,152 Q124,140 136,112', st(P['glassLine'], 1.8) + ' opacity=".7"')   # leaf midrib
        o += path('M114,136 Q122,128 128,118', st('#FFFFFF', 3.2) + ' opacity=".9"')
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
    return o


def flame_svg():
    doc = Doc('l')
    return svg(60, 100, flame_inner(doc), ''.join(doc.defs))


# ======================================================================= TOUCAN (0 0 160 140, feet (80,136), facing LEFT)
def toucan_svg(call):
    doc = Doc('t' if call else 'u')
    bid = doc.add('linearGradient', f'<stop offset="0" stop-color="{P["billA"]}"/><stop offset="1" stop-color="{P["billB"]}"/>',
                  'x1="0" y1="0" x2="1" y2="0"')
    o = ''
    # branch-grip feet
    for x in (72, 90):
        o += path(f'M{x},118 L{x},134', st(P['talonLine'], 7)) + path(f'M{x},118 L{x},134', st(P['talon'], 3.4))
        o += path(f'M{x - 7},136 L{x + 7},136', st(P['talonLine'], 6)) + path(f'M{x - 7},136 L{x + 7},136', st(P['talon'], 2.6))
    # tail (right, down)
    o += path(smooth([(112, 96), (136, 118), (140, 132), (128, 130), (104, 110)]), fl(P['touSh'], P['touLine'], 3.6))
    # body
    body = smooth([(56, 70), (66, 50), (90, 42), (114, 52), (124, 78), (118, 104), (98, 122), (76, 122), (60, 106)])
    hi = ell(80, 58, 12, 6, f'fill="{P["touHi"]}" opacity=".9" transform="rotate(-25 80 58)"')
    o += doc.solid(body, P['tou'], P['touSh'], P['touLine'], dx=-5, dy=-5, w=3.6, hi=hi)
    # wing
    o += path(smooth([(86, 70), (110, 66), (122, 88), (112, 108), (94, 98)]), fl(P['touSh'], P['touLine'], 3.2))
    o += path('M100,82 Q108,90 106,102 M94,78 Q102,86 100,96', st(P['touHi'], 2) + ' opacity=".8"')
    # head group (tilts up when calling)
    h = ''
    head = smooth([(48, 50), (54, 30), (72, 20), (92, 26), (98, 44), (90, 62), (70, 70), (54, 66)])
    bib = ell(64, 60, 20, 16, f'fill="{P["bib"]}"') + ell(70, 64, 14, 10, f'fill="{P["bibSh"]}" opacity=".6"')
    h += doc.solid(head, P['tou'], P['touSh'], P['touLine'], dx=-4, dy=-4, w=3.6, inner=bib,
                   hi=ell(66, 28, 9, 4, f'fill="{P["touHi"]}" opacity=".9" transform="rotate(-20 66 28)"'))
    # eye ring + eye
    h += circ(72, 38, 9, fl(P['touEye'], '#6E9A94', 2.4))
    if call:
        h += path('M66,39 Q72,32 78,39', st(P['eye'], 3.4))
    else:
        h += ell(71, 38, 4.8, 5.4, f'fill="{P["eye"]}"') + circ(69.6, 36.2, 1.9, 'fill="#FFFFFF"')
    # bill (big, curved, to the LEFT)
    if call:
        up = smooth([(56, 30), (32, 26), (8, 34), (2, 42), (12, 40), (34, 40), (56, 44)])
        lo = smooth([(56, 46), (36, 54), (14, 64), (8, 60), (30, 48), (54, 42)])
        h += path(smooth([(54, 40), (30, 44), (14, 54), (34, 50), (54, 46)]), f'fill="{P["mouth"]}"')
        h += path(lo, fl(f'url(#{bid})', P['billLine'], 3))
        h += path(up, fl(f'url(#{bid})', P['billLine'], 3))
        h += ell(6, 41, 4, 3, f'fill="{P["billTip"]}"')
        h += path('M50,32 Q32,30 16,36', st('#FFF2DA', 2.6) + ' opacity=".9"')
    else:
        up = smooth([(56, 30), (32, 28), (8, 38), (2, 50), (10, 54), (30, 50), (56, 52)])
        h += path(up, fl(f'url(#{bid})', P['billLine'], 3))
        h += path('M54,44 Q30,46 8,50', st(P['billLine'], 2.2))
        h += ell(5, 50, 4, 3.4, f'fill="{P["billTip"]}"')
        h += path('M50,34 Q32,32 16,40', st('#FFF2DA', 2.6) + ' opacity=".9"')
    h += ell(84, 50, 5, 3.4, f'fill="{P["cheek"]}" opacity=".7"')
    o += g(h, 'rotate(14 80 64)' if call else '')
    if call:
        o += path('M18,8 q-6,6 0,12 M8,2 q-9,10 0,22', st('#FFFFFF', 3.2) + ' opacity=".95"')
    return svg(160, 140, o, ''.join(doc.defs))


# ======================================================================= GIBBON (0 0 180 200, hang hand (90,6))
def gibbon_svg(swing):
    doc = Doc('g' if swing else 'h')
    o = ''
    G = P
    def arm_(p0, p1, c, front=True):
        col = G['gib'] if front else G['gibSh']
        return limb(p0, p1, c, 15, col, G['gibLine'], 3.6) + ell(p1[0], p1[1], 8, 7, fl(G['gibSkin'], G['gibLine'], 3))
    # the raised (hanging) hand at (90,6), arm down to the shoulder
    o += arm_((108, 84), (90, 8), (122, 40))
    if swing:
        # legs tucked up
        o += limb((84, 126), (60, 128), (66, 146), 16, G['gibSh'], G['gibLine'], 3.6)
        o += limb((104, 126), (124, 124), (122, 146), 16, G['gib'], G['gibLine'], 3.6)
        o += ell(58, 126, 9, 7, fl(G['gibSkin'], G['gibLine'], 3)) + ell(126, 122, 9, 7, fl(G['gibSkin'], G['gibLine'], 3))
    else:
        o += limb((82, 132), (76, 178), (72, 156), 16, G['gibSh'], G['gibLine'], 3.6)
        o += limb((102, 132), (106, 180), (110, 156), 16, G['gib'], G['gibLine'], 3.6)
        o += ell(74, 184, 10, 7, fl(G['gibSkin'], G['gibLine'], 3)) + ell(108, 186, 10, 7, fl(G['gibSkin'], G['gibLine'], 3))
    # fluffy body
    body = smooth([(70, 84), (90, 72), (114, 82), (120, 108), (112, 134), (92, 142), (72, 134), (64, 108)])
    o += doc.solid(body, G['gib'], G['gibSh'], G['gibLine'], dx=-5, dy=-5, w=3.6,
                   hi=ell(80, 92, 8, 12, f'fill="{G["gibHi"]}" opacity=".9" transform="rotate(20 80 92)"'))
    # the other arm: hanging down (idle) / flung out (swing)
    if swing:
        o += arm_((72, 92), (16, 72), (40, 70))
    else:
        o += arm_((72, 94), (52, 160), (54, 126))
    # head: round fluffy cream head, dark face with a pale ring
    hd = smooth([(58, 60), (62, 40), (80, 30), (100, 32), (114, 46), (114, 66), (100, 80), (78, 82), (62, 74)])
    o += doc.solid(hd, G['gib'], G['gibSh'], G['gibLine'], dx=-4, dy=-4, w=3.6,
                   hi=ell(72, 42, 8, 5, f'fill="{G["gibHi"]}" opacity=".9" transform="rotate(-25 72 42)"'))
    o += ell(86, 58, 21, 19, f'fill="{G["gibRing"]}"')
    o += ell(86, 59, 16, 15, f'fill="{G["gibFace"]}"')
    o += ell(86, 66, 9, 6, f'fill="#6A574C"')
    # eyes + smile
    if swing:
        o += path('M76,54 Q80,48 84,54 M88,54 Q92,48 96,54', st('#FFFFFF', 3))
        o += path('M80,64 Q86,72 92,64 Z', fl('#E98C86', '#F6ECDA', 2))
    else:
        for x in (78, 94):
            o += ell(x, 54, 5.2, 5.8, 'fill="#FFFFFF"') + ell(x + .5, 54.8, 3.8, 4.3, f'fill="{G["eye"]}"')
            o += circ(x - .8, 53, 1.5, 'fill="#FFFFFF"')
        o += path('M81,66 Q86,70 91,66', st('#F6ECDA', 2.4))
    o += ell(70, 66, 4.5, 3, f'fill="{G["cheek"]}" opacity=".8"') + ell(102, 66, 4.5, 3, f'fill="{G["cheek"]}" opacity=".8"')
    if swing:
        o += path('M150,40 q8,10 2,22 M160,30 q12,16 2,34', st('#FFFFFF', 3.2) + ' opacity=".95"')
    return svg(180, 200, o, ''.join(doc.defs))


# ======================================================================= ICON
def icon_svg():
    doc = Doc('i')
    sky = doc.add('linearGradient', '<stop offset="0" stop-color="#9FD0EC"/><stop offset=".62" stop-color="#F6D9C0"/>'
                  '<stop offset="1" stop-color="#F8E6C8"/>', 'x1="0" y1="0" x2="0" y2="1"')
    o = f'<rect width="512" height="512" fill="url(#{sky})"/>'
    # soft sun
    o += circ(92, 92, 60, 'fill="#FFF4DC" opacity=".7"') + circ(92, 92, 40, 'fill="#FFEFC6"')
    # clouds
    for (x, y, s) in ((300, 70, 1.0), (460, 300, .7)):
        o += g(ell(0, 0, 44, 18, 'fill="#FFFFFF" opacity=".9"') + circ(-14, -10, 20, 'fill="#FFFFFF" opacity=".9"') +
               circ(14, -14, 24, 'fill="#FFFFFF" opacity=".9"'), f'translate({x} {y}) scale({s})')
    # far misty jungle hills + emergent trees
    o += path('M0,330 Q60,290 120,310 Q190,270 260,300 Q330,268 400,296 Q460,276 512,300 L512,400 L0,400 Z', 'fill="#A9C2A4"')
    for (x, y, r) in ((70, 300, 26), (230, 286, 30), (440, 290, 24)):
        o += path(f'M{x},{y + 60} L{x},{y}', st('#8A7A6A', 6)) + ell(x, y - 6, r * 1.4, r * .8, 'fill="#93B08E"')
    # floating sky-isle (target) upper right
    ix, iy = 418, 158
    o += path(f'M{ix - 70},{iy} Q{ix - 50},{iy + 54} {ix},{iy + 92} Q{ix + 46},{iy + 50} {ix + 70},{iy} Z',
              fl('#9C7A5A', '#6E5038', 4))
    o += path(f'M{ix + 10},{iy + 10} Q{ix + 40},{iy + 30} {ix + 6},{iy + 80} L{ix},{iy + 92} Q{ix + 46},{iy + 50} {ix + 70},{iy} Z',
              'fill="#7E5E44"')
    o += path(f'M{ix - 30},{iy + 40} q-4,30 6,52 M{ix + 26},{iy + 44} q8,26 -2,48', st('#7FA06C', 4))
    o += ell(ix, iy, 72, 24, fl('#8FAE78', '#5E7A52', 4))
    o += ell(ix, iy - 2, 46, 14, fl('#EFE2C6', '#9C8763', 3))
    o += ell(ix, iy - 2, 30, 8, 'fill="none" stroke="#CDB68E" stroke-width="4"')
    o += ell(ix, iy - 2, 56, 19, 'fill="none" stroke="#FFFFFF" stroke-width="4" stroke-dasharray="10 9" opacity=".95"')
    for (x, y) in ((ix - 60, iy - 4), (ix + 58, iy + 2), (ix - 40, iy + 14)):
        o += circ(x, y, 4.5, 'fill="#FFE2CC"') + circ(x, y, 1.8, 'fill="#F4D27A"')
    # canopy foreground: lumpy crowns
    crowns = [(-10, 452, 70, '#5E8A5E'), (100, 440, 66, '#6F9A6A'), (210, 462, 70, '#5E8A5E'), (330, 448, 72, '#6F9A6A'),
              (450, 440, 70, '#5E8A5E'), (540, 470, 60, '#6F9A6A')]
    for (x, y, r, c) in crowns:
        o += circ(x, y, r, f'fill="{c}" stroke="#4E7556" stroke-width="4"')
    for (x, y, r, c) in crowns:
        o += circ(x - r * .3, y - r * .35, r * .35, f'fill="#88AE80" opacity=".6"')
    o += f'<rect x="0" y="470" width="512" height="42" fill="#4E7556"/>'
    for (x, y, r, c) in ((50, 500, 50, '#5E8A5E'), (180, 506, 52, '#6F9A6A'), (310, 500, 50, '#5E8A5E'), (440, 506, 52, '#6F9A6A')):
        o += circ(x, y, r, f'fill="{c}" stroke="#4E7556" stroke-width="4"')
    # sparkly dotted trail from the lower left up to the rocket's nozzle
    rx, ry, rr = 170, 400, 40           # nozzle point, rocket rotation (deg, clockwise)
    tr = [(14, 500), (44, 474), (76, 452), (110, 432), (144, 414)]
    for i, (x, y) in enumerate(tr):
        o += circ(x, y, 11, 'fill="#FFF1C4" opacity=".55"') + circ(x, y, 6, 'fill="#FFF8E2"')
    for (x, y, s) in ((60, 446, 9), (128, 404, 8), (24, 470, 7)):
        o += sparkle(x, y, s, '#FFFFFF')
    o += path(f'M{ix - 120},{iy + 70} Q{ix - 80},{iy - 10} {ix - 30},{iy - 18}', 'fill="none" stroke="#FFFFFF" stroke-width="6" '
              'stroke-linecap="round" stroke-dasharray="0.1 18" opacity=".85"')
    # exhaust puffs behind the nozzle (down-left)
    for (dx, dy, r) in ((-4, 18, 16), (-20, 40, 13), (-40, 58, 10)):
        x, y = rot(rx + dx, ry + dy, rr, rx, ry)
        o += circ(x, y, r, 'fill="#FFF6E6" opacity=".9"')
    # rocket + Bobo, banking right
    k = 0.9
    fl_ = g(flame_inner(doc, 30, 0, 0.9), f'translate({ROCKET["nozzle"][0] - 30} {ROCKET["nozzle"][1] - 6})')
    bob = g(upper_body(doc, 'look'), f'translate({ROCKET["seat"][0]} {ROCKET["seat"][1]}) scale({BOBO_SCALE})')
    inner = fl_ + rocket_back_inner(doc) + bob + rocket_front_inner(doc)
    o += g(inner, f'translate({rx} {ry}) rotate({rr}) scale({k}) translate({-ROCKET["nozzle"][0]} {-ROCKET["nozzle"][1]})')
    # sparkles
    for (x, y, s) in ((486, 110, 12), (330, 150, 9), (40, 210, 8), (300, 250, 7)):
        o += sparkle(x, y, s, '#FFFFFF', .95)
    return svg(512, 512, o, ''.join(doc.defs))


# ======================================================================= main
FRAMES = ['idle', 'blink', 'talk', 'happy', 'cheer', 'think', 'oops', 'wave', 'giggle', 'look']


def main():
    for pose in FRAMES:
        write(f'characters/bobo_ride_{pose}.svg', ride_svg(pose))
    for pose in ('stand', 'dance', 'title'):
        write(f'characters/bobo_{pose}.svg', stand_svg(pose))
    write('characters/rocket_back.svg', rocket_back_svg())
    write('characters/rocket_front.svg', rocket_front_svg())
    write('characters/flame.svg', flame_svg())
    write('characters/toucan.svg', toucan_svg(False))
    write('characters/toucan_call.svg', toucan_svg(True))
    write('characters/gibbon.svg', gibbon_svg(False))
    write('characters/gibbon_swing.svg', gibbon_svg(True))
    write('icon.svg', icon_svg())

    R = ROCKET
    sw = STAND_WAIST
    hx, hy, hrx, hry = HEAD
    js = ("/* Bobo's Jungle Rocket - BJ.BOBO_POINTS + BJ.ROCKET_POINTS (written by tools/art_bobo.py; do not edit by hand).\n"
          " * BOBO_POINTS: points in Bobo's frames.\n"
          " *   waist    anchor of the 200x200 ride frames (characters/bobo_ride_*.svg) = where it goes on ROCKET_POINTS.seat\n"
          " *   box      hit box [x0, y0, x1, y1] of the ride frames (cap/ears to the rim, scarf to the windshield side)\n"
          " *   head     head centre in the ride frames; hatTop = top of the cap (ride frames)\n"
          " *   stand    the 300x300 standing frames (bobo_stand / bobo_dance / bobo_title): feet anchor + hit box\n"
          " * ROCKET_POINTS: points in the rocket's 160x280 viewBox (rocket_back.svg / rocket_front.svg, nose UP).\n"
          " *   nozzle   anchor = nozzle bottom (the flame's top-centre (30,0) goes here)\n"
          " *   seat     where Bobo's waist anchor sits; draw: back -> Bobo frame -> front, all with the same rotation\n"
          " *   boboScale  draw the 200x200 ride frame at boboScale x the rocket's px scale (s = rocketH / 280):\n"
          " *            frame px = 200 * s * boboScale = 0.62 * rocketH = layout.boboH; Bobo's cap top is at y 26, his ears at y 16\n"
          " *   nose     top of the whole rocket incl. seated Bobo (his ears); bodyTop = y of the rocket's own top (windshield tip)\n"
          " *   rim      y of the cockpit rim line; com = centre of mass (rotate about it in flight); w = width incl. fins */\n"
          "(function (BJ) {\n  'use strict';\n"
          f"  BJ.BOBO_POINTS = {{ waist: [{WAIST[0]}, {WAIST[1]}], box: [24, 18, 178, 196], head: [{WAIST[0] + hx}, {WAIST[1] + hy}], "
          f"hatTop: [{WAIST[0] - 4}, {WAIST[1] - 158}],\n"
          f"    stand: {{ feet: [{FEET[0]}, {FEET[1]}], box: [84, 28, 230, 292] }} }};\n"
          f"  BJ.ROCKET_POINTS = {{ nozzle: [{R['nozzle'][0]}, {R['nozzle'][1]}], seat: [{R['seat'][0]}, {R['seat'][1]}], "
          f"nose: [{R['nose'][0]}, {R['nose'][1]}], bodyTop: 108, com: [{R['com'][0]}, {R['com'][1]}],\n"
          f"    rim: {R['rim']}, w: {R['w']}, boboScale: {BOBO_SCALE} }};\n"
          "})(typeof window !== 'undefined' ? (window.BJ = window.BJ || {}) : (globalThis.BJ = globalThis.BJ || {}));\n")
    with open(JS_OUT, 'w') as fh:
        fh.write(js)
    print('wrote', len(FRAMES), 'ride frames, 3 stand frames, rocket back/front, flame, toucan x2, gibbon x2, icon, bobo_points.js')


if __name__ == '__main__':
    main()
