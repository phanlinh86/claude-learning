#!/usr/bin/env python3
"""Character art generator for Coco's Coconut Rocket (character artist A). 100 % original vector art.

Writes (relative to game/assets/default/):
  characters/coco_ride_{idle,blink,talk,happy,cheer,think,oops,wave,giggle,look}.svg
        0 0 200 200, WAIST ANCHOR (100,188). Coco = a small round baby sea turtle in a slate captain's tricorne hat,
        3/4 view facing RIGHT, upper body as she sits in the cockpit. Head, hat, shell and body identical in every frame
        (oops tilts the head a little, look tips the hat back under the near flipper); only flippers + face change.
  characters/coco_{stand,dance,title}.svg      0 0 300 300, FEET ANCHOR (150,290), full body (title: waving beside
        the slingshot with the coconut rocket in its kelp band).
  characters/rocket_back.svg, rocket_front.svg 0 0 160 280, NOZZLE ANCHOR (80,276), nose up. back = whole rocket incl.
        the dark cockpit inside; front = the coconut body's outside + the cream rim lip + the curved windshield.
  characters/flame.svg                         0 0 60 100, anchor top-centre (30,0) = the nozzle (cream puffs + bubbles).
  characters/parrot.svg, parrot_call.svg       0 0 160 140, perch feet (80,136), facing LEFT.
  characters/dolphin.svg, dolphin_flip.svg     0 0 220 140, centre anchor (110,70), facing RIGHT (flip = curled).
  characters/fish.svg                          0 0 60 40, facing RIGHT.
  characters/flag.svg                          0 0 60 90, pole bottom (10,88), cream pennant with a turtle-shell mark.
  icon.svg                                     0 0 512 512, full bleed, opaque, no text.
Also writes game/js/coco_points.js (CR.COCO_POINTS, CR.ROCKET_POINTS, CR.BOBO_POINTS alias).

Composite (render): rocket drawn at s = rocketH / 280; then Coco's ride frame at s * boboScale with its waist (100,188) on
ROCKET_POINTS.seat (same rotation); then rocket_front at s.

Usage: python3 tools/art_coco.py   then   node tools/coco_sheet.js   and   node tools/render_icons.js
Style (docs/DESIGN.md section 3): flat cartoon, ~4 px outline in a darker tone (never black), one-step cel shade +
one soft highlight upper-left; no <text>/fonts/scripts/external refs, no filters. Deterministic output.
"""
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'game', 'assets', 'default')
JS_OUT = os.path.join(ROOT, 'game', 'js', 'coco_points.js')
LW = 4.0

P = {  # DESIGN.md section 3 (Coco never uses an answer colour)
    'skin': '#8FCDB8', 'skinSh': '#6FB09C', 'skinLine': '#3F7A6A', 'skinHi': '#B4E0D0', 'spot': '#7DBFA9',
    'shell': '#C99A5E', 'shellSh': '#B07E46', 'shellLine': '#7A5530', 'shellHi': '#DDB57E', 'scute': '#B07E46',
    'belly': '#F2E6C4', 'bellySh': '#E2D2A6', 'bellyLine': '#B79E6E',
    'eye': '#2A1E1A', 'cheek': '#F0A090', 'mouth': '#6A3A34', 'tongue': '#EE9A90',
    'hat': '#4A5568', 'hatSh': '#3C4556', 'hatLine': '#2E3644', 'hatHi': '#5E6A7E', 'trim': '#EFE4CF', 'trimSh': '#D8CBB0',
    # rocket
    'coco': '#9A6A48', 'cocoSh': '#7E5538', 'cocoLine': '#5A3C28', 'cocoHi': '#B48562', 'fibre': '#7E5538',
    'band': '#EFE2C6', 'bandSh': '#D9C8A4', 'meat': '#F6EFDC',
    'pit': '#4A3428', 'pitSh': '#3A281F',
    'glass': '#DDEFF2', 'glassLine': '#6F9A8E',
    'fin': '#9DB78A', 'finSh': '#86A273', 'finLine': '#5E7A52', 'finVein': '#7E9A6C',
    'noz': '#8A7A66', 'nozLine': '#5A4E40',
    # parrot
    'par': '#6FA89A', 'parSh': '#5A9284', 'parLine': '#3E6A60', 'parHi': '#8CC0B2', 'parFace': '#F4E8CE',
    'parBelly': '#F3B27A', 'parBellySh': '#E39C64', 'beak': '#E9DDC2', 'beakSh': '#CDBE9C', 'beakLine': '#8C7A58',
    'talon': '#8E8A9A', 'talonLine': '#5E5A6A',
    # dolphin
    'dol': '#8FA9BF', 'dolSh': '#7792AA', 'dolLine': '#4E6680', 'dolHi': '#B3C8DA', 'dolBelly': '#E4EDF3',
    # fish
    'fish': '#C9D3E0', 'fishSh': '#AEB9CA', 'fishLine': '#6E7A90', 'fishHi': '#EEF2F8', 'fishFin': '#B8B0D2',
    # flag
    'pole': '#B89470', 'poleLine': '#6E5236', 'cloth': '#F6EEDC', 'clothSh': '#E6D9BC', 'clothLine': '#A8916A',
}

WAIST = (100, 188)            # ride frame anchor
FEET = (150, 290)             # stand frame anchor
STAND_WAIST = (150, 196)      # where the shared upper body sits in the 300 frame (feet at local y +94)
BOBO_SCALE = 0.868            # ride frame px : rocket px
ROCKET = {'nozzle': (80, 276), 'seat': (80, 163), 'com': (80, 196), 'w': 116, 'rim': 146, 'cockpit': (80, 146, 42, 9),
          'bodyTop': 106}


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

    def __init__(self, prefix='c'):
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


def hexagon(cx, cy, r, ang=0):
    pts = [rot(cx + r * math.cos(math.radians(60 * i + 30)), cy + r * math.sin(math.radians(60 * i + 30)), ang, cx, cy)
           for i in range(6)]
    return 'M' + ' L'.join(P2(p) for p in pts) + ' Z'


def scallop(cx, cy, s, col, line, w=1.6):
    """A tiny scallop seashell (fan with ribs), hinge at the bottom."""
    d = (f'M{f(cx)},{f(cy + s * .55)} L{f(cx - s * .95)},{f(cy - s * .15)} Q{f(cx - s * .9)},{f(cy - s * .8)} {f(cx)},{f(cy - s * .85)} '
         f'Q{f(cx + s * .9)},{f(cy - s * .8)} {f(cx + s * .95)},{f(cy - s * .15)} Z')
    o = path(d, fl(col, line, w))
    for k in (-0.5, 0, 0.5):
        o += path(f'M{f(cx)},{f(cy + s * .45)} L{f(cx + k * s * 1.1)},{f(cy - s * .7)}', st(line, w * .7) + ' opacity=".7"')
    o += path(f'M{f(cx - s * .35)},{f(cy + s * .55)} L{f(cx + s * .35)},{f(cy + s * .55)}', st(line, w * 1.6))
    return o


# ======================================================================= COCO (local coords: waist = (0,0))
HEAD = (8, -100, 52, 45)     # head ellipse cx, cy, rx, ry
EYE_N = (0, -98, 12.5)       # near eye
EYE_F = (40, -101, 10.5)     # far eye
MOUTH = (34, -76)            # mouth centre
SH_N = (-28, -42)            # near shoulder
SH_F = (38, -44)             # far shoulder
NECK = (8, -58)              # head tilt pivot
TORSO = (4, -16, 44, 48)     # torso ellipse (the lower part is hidden by the cockpit in the ride frames)
SHELL = (-18, -30, 46, 54, -12)   # shell dome behind the body: cx, cy, rx, ry, rotation


def shell(doc, full=False):
    """The honey shell seen from the side-back: a dome behind the body with hexagon scutes and a marginal rim."""
    cx, cy, rx, ry, a = SHELL
    if full:
        cx, cy, rx, ry, a = (-24, 8, 52, 66, -6)
    d = ell_d(cx, cy, rx, ry, a)
    sc = ''
    for (hx, hy, r) in ((cx - 6, cy - 22, 15), (cx - 10, cy + 8, 15), (cx - 26, cy - 6, 12), (cx + 12, cy - 40, 12),
                        (cx - 26, cy - 34, 11), (cx + 6, cy + 32, 13), (cx - 28, cy + 26, 11)):
        sc += path(hexagon(hx, hy, r, a), fl(P['shellHi'], P['scute'], 3) + ' fill-opacity=".45"')
    rim = path(ell_d(cx, cy, rx - 2, ry - 2, a), st(P['shellHi'], 3) + ' opacity=".6"')
    hi = ell(cx - rx * .45, cy - ry * .45, 10, 16, f'fill="#F0D3A2" opacity=".55" transform="rotate(30 {f(cx - rx * .45)} {f(cy - ry * .45)})"')
    return doc.solid(d, P['shell'], P['shellSh'], P['shellLine'], dx=-7, dy=-7, hi=hi, inner=sc + rim)


def torso_d(full=False):
    cx, cy, rx, ry = TORSO
    if full:
        return ell_d(4, 6, 46, 64)
    return ell_d(cx, cy, rx, ry)


def torso(doc, full=False):
    hi = ell(-18, -46, 10, 14, f'fill="{P["skinHi"]}" opacity=".8" transform="rotate(30 -18 -46)"')
    # cream belly plate on the front (shifted right: 3/4 view) with segment lines
    if full:
        bp = smooth([(-8, -44), (20, -50), (40, -36), (44, 10), (36, 50), (14, 62), (-6, 50), (-14, 10), (-16, -26)])
        segs = 'M-12,-18 Q16,-12 43,-20 M-14,12 Q16,18 44,10 M-10,40 Q14,46 39,38'
    else:
        bp = smooth([(-8, -46), (20, -52), (40, -38), (44, -4), (40, 26), (-12, 26), (-16, -24)])
        segs = 'M-12,-20 Q16,-14 43,-22 M-15,8 Q16,14 44,6'
    belly = (path(bp, fl(P['belly'], P['bellyLine'], 2.6)) +
             path(segs, st(P['bellySh'], 2.6)) +
             path('M28,-44 Q42,-30 41,-2', st(P['bellySh'], 4) + ' opacity=".8"'))
    return doc.solid(torso_d(full), P['skin'], P['skinSh'], P['skinLine'], dx=-8, dy=-8, hi=hi, inner=belly)


def eye(cx, cy, r, mode, look=(0, 0)):
    if mode in ('open', 'wide', 'up'):
        rr = r * (1.12 if mode == 'wide' else 1.0)
        o = ell(cx, cy, rr * 0.9, rr * 1.1, f'fill="{P["eye"]}"')
        px, py = cx + look[0], cy + look[1]
        o += circ(px - rr * 0.28, py - rr * 0.40, rr * 0.42, 'fill="#FFFFFF"')
        o += circ(px + rr * 0.32, py + rr * 0.42, rr * 0.17, 'fill="#FFFFFF"')
        return o
    if mode == 'closed':
        return path(f'M{f(cx - r)},{f(cy - 1)} Q{f(cx)},{f(cy + r * 0.8)} {f(cx + r)},{f(cy - 1)}', st(P['eye'], 3.8))
    # happy ^ ^
    return path(f'M{f(cx - r)},{f(cy + r * 0.3)} Q{f(cx)},{f(cy - r * 1.1)} {f(cx + r)},{f(cy + r * 0.3)}', st(P['eye'], 4.2))


def mouth(mode):
    mx, my = MOUTH
    line = st(P['skinLine'], 3)
    if mode == 'smile':
        return path(f'M{f(mx - 14)},{f(my - 3)} Q{f(mx)},{f(my + 9)} {f(mx + 13)},{f(my - 5)}', line)
    if mode == 'hmm':
        return path(f'M{f(mx - 9)},{f(my + 2)} Q{f(mx)},{f(my - 1)} {f(mx + 9)},{f(my + 3)}', line)
    if mode == 'o':
        return ell(mx, my + 2, 5, 6, fl(P['mouth'], P['skinLine'], 2.6))
    if mode == 'talk':
        d = f'M{f(mx - 12)},{f(my - 3)} Q{f(mx)},{f(my)} {f(mx + 11)},{f(my - 5)} Q{f(mx + 8)},{f(my + 10)} {f(mx - 1)},{f(my + 10)} ' \
            f'Q{f(mx - 10)},{f(my + 9)} {f(mx - 12)},{f(my - 3)} Z'
        return path(d, fl(P['mouth'], P['skinLine'], 2.6)) + ell(mx - 1, my + 6, 5, 2.6, f'fill="{P["tongue"]}"')
    # big happy open mouth
    d = f'M{f(mx - 16)},{f(my - 4)} Q{f(mx)},{f(my)} {f(mx + 14)},{f(my - 6)} Q{f(mx + 11)},{f(my + 14)} {f(mx - 1)},{f(my + 14)} ' \
        f'Q{f(mx - 13)},{f(my + 13)} {f(mx - 16)},{f(my - 4)} Z'
    return path(d, fl(P['mouth'], P['skinLine'], 2.6)) + ell(mx - 1, my + 9, 6.5, 3.4, f'fill="{P["tongue"]}"')


def hat(doc):
    """Slate captain's tricorne: a round crown with the brim turned up into three corners (left, front, right), cream
    trim along the brim edge and a little cream scallop shell on the front. Local coords of the head."""
    crown = smooth([(-32, -138), (-34, -158), (-20, -176), (6, -183), (32, -176), (46, -158), (42, -138), (6, -134)])
    o = doc.solid(crown, P['hat'], P['hatSh'], P['hatLine'], dx=-6, dy=-6, w=3.8,
                  hi=ell(-12, -170, 11, 5, f'fill="{P["hatHi"]}" transform="rotate(-22 -12 -170)"'))
    # back brim corner peeking out behind the crown on the right
    # front brim (turned up): left corner, front corner (toward the viewer, a little right of centre), right corner
    brim = smooth([(-62, -170), (-50, -146), (-20, -132), (20, -120), (50, -134), (66, -172),
                   (54, -164), (38, -152), (20, -146), (-2, -156), (-26, -160), (-48, -168)])
    o += doc.solid(brim, P['hat'], P['hatSh'], P['hatLine'], dx=-4, dy=-5, w=3.8,
                   hi=path('M-50,-156 Q-34,-142 -6,-136', st(P['hatHi'], 3) + ' opacity=".9"'))
    # cream trim along the upturned top edge
    trim = 'M-60,-171 Q-46,-166 -26,-159 Q-4,-154 20,-145 Q38,-150 54,-163 L66,-173'
    o += path(trim, st(P['hatLine'], 7.4)) + path(trim, st(P['trim'], 4))
    # little cream shell emblem at the front corner
    o += scallop(20, -132, 8, P['trim'], P['hatLine'], 1.8)
    return o


def head(doc, eyes='open', mth='smile', look=(0, 0), tilt=0, hat_tilt=0):
    hx, hy, rx, ry = HEAD
    o = ''
    hd = smooth([(-44, -102), (-38, -126), (-16, -142), (14, -146), (40, -138), (58, -118), (62, -94), (54, -70),
                 (30, -56), (0, -56), (-30, -66), (-42, -82)])
    hi = ell(-22, -124, 13, 7, f'fill="{P["skinHi"]}" opacity=".85" transform="rotate(-30 -22 -124)"')
    spots = (ell(-30, -96, 4.5, 3.5, f'fill="{P["spot"]}"') + ell(-24, -84, 3, 2.4, f'fill="{P["spot"]}"') +
             ell(-36, -110, 3, 2.2, f'fill="{P["spot"]}"'))
    o += doc.solid(hd, P['skin'], P['skinSh'], P['skinLine'], dx=-7, dy=-7, hi=hi, inner=spots)
    # nostrils on the snout
    o += ell(56, -92, 1.6, 1.2, f'fill="{P["skinLine"]}"') + ell(50, -91, 1.4, 1.1, f'fill="{P["skinLine"]}" opacity=".7"')
    o += mouth(mth)
    # cheeks
    o += ell(-16, -78, 9, 6, f'fill="{P["cheek"]}" opacity=".85"')
    o += ell(54, -80, 5.5, 4.5, f'fill="{P["cheek"]}" opacity=".75"')
    # eyes
    o += eye(*EYE_N, mode=eyes, look=look)
    o += eye(*EYE_F, mode=eyes, look=(look[0] * .8, look[1] * .8))
    o += g(hat(doc), f'translate(0 {HAT_DY})' + (f' rotate({hat_tilt} -40 -140)' if hat_tilt else ''))
    return g(o, f'rotate({tilt} {NECK[0]} {NECK[1]})' if tilt else '')


def flipper(x, y, ang, col, length=17, width=9.5):
    """A paddle-shaped front flipper tip at (x, y), pointing along ang (deg, 0 = right, 90 = down)."""
    o = ell(x, y, length, width, fl(col, P['skinLine']) + f' transform="rotate({ang} {f(x)} {f(y)})"')
    # pale leading edge + one little claw dot
    ex, ey = rot(x + 2, y - width * .45, ang, x, y)
    o += ell(ex, ey, length * .55, 2.2, f'fill="{P["skinHi"]}" opacity=".8" transform="rotate({ang} {f(ex)} {f(ey)})"')
    cx_, cy_ = rot(x + length * .35, y - width * .2, ang, x, y)
    o += circ(cx_, cy_, 1.6, f'fill="{P["skinLine"]}" opacity=".5"')
    return o


#  arm spec: (tip x, tip y, ctrl x, ctrl y, flipper angle deg, motion lines?)
ARMS = {
    'rim':    {'n': (-38, -22, -50, -34, 160), 'f': (54, -24, 58, -40, 20)},
    'happy':  {'n': (-56, -36, -50, -42, 200), 'f': (64, -38, 56, -46, -20)},
    'cheer':  {'n': (-54, -138, -60, -92, -110), 'f': (70, -138, 72, -94, -70)},
    'think':  {'n': (24, -64, -14, -14, -40), 'f': (54, -24, 58, -40, 20)},
    'oops':   {'n': (-38, -22, -50, -34, 160), 'f': (74, -104, 72, -66, -60)},
    'wave':   {'n': (-38, -22, -50, -34, 160), 'f': (62, -122, 76, -84, -75, True)},
    'giggle': {'n': (22, -66, -16, -12, -30), 'f': (54, -24, 58, -40, 20)},
    'look':   {'n': (-40, -136, -60, -90, -80), 'f': (54, -24, 58, -40, 20)},
}

#            eyes      mouth    look       arms      tilt  hat tilt
RIDE = {
    'idle':   ('open',  'smile', (0, 0),   'rim',    0,    0),
    'blink':  ('closed', 'smile', (0, 0),  'rim',    0,    0),
    'talk':   ('open',  'talk',  (0, 0),   'rim',    0,    0),
    'happy':  ('wide',  'big',   (0, 0),   'happy',  0,    0),
    'cheer':  ('happy', 'big',   (0, 0),   'cheer',  0,    0),
    'think':  ('up',    'hmm',   (2, -3),  'think',  0,    0),
    'oops':   ('wide',  'o',     (1, 0),   'oops',   -7,   0),
    'wave':   ('open',  'big',   (0, 0),   'wave',   0,    0),
    'giggle': ('happy', 'big',   (0, 0),   'giggle', 0,    0),
    'look':   ('up',    'smile', (2, -2),  'look',   0,    -5),
}


def arm(doc, sh, spec, front):
    x, y, cx, cy, ang = spec[:5]
    col = P['skin'] if front else P['skinSh']
    o = limb(sh, (x, y), (cx, cy), 18, col, P['skinLine'])
    o += flipper(x, y, ang, col)
    if len(spec) > 5 and spec[5]:   # waving motion lines
        o += path(f'M{f(x + 18)},{f(y - 12)} Q{f(x + 25)},{f(y)} {f(x + 18)},{f(y + 12)} '
                  f'M{f(x + 27)},{f(y - 17)} Q{f(x + 36)},{f(y)} {f(x + 27)},{f(y + 17)}', st('#FFFFFF', 3.4) + ' opacity=".95"')
    return o


def upper_body(doc, pose, full=False, arms_override=None):
    eyes, mth, look, arms, tilt, htilt = RIDE[pose]
    A = dict(ARMS[arms])
    if arms_override:
        A.update(arms_override)
    o = arm(doc, SH_F, A['f'], False)          # far flipper behind
    o += shell(doc, full)
    o += torso(doc, full)
    o += head(doc, eyes, mth, look, tilt, htilt)
    o += arm(doc, SH_N, A['n'], True)           # near flipper in front
    return o


def ride_svg(pose):
    doc = Doc('c')
    body = g(upper_body(doc, pose), f'translate({WAIST[0]} {WAIST[1]})')
    return svg(200, 200, body, ''.join(doc.defs))


def leg(doc, hip, foot, toe_ang=0, front=True):
    """Short stumpy leg ending in a round rear flipper foot."""
    col = P['skin'] if front else P['skinSh']
    o = limb(hip, (foot[0], foot[1] - 8), ((hip[0] + foot[0]) / 2, (hip[1] + foot[1]) / 2), 22, col, P['skinLine'])
    o += path(ell_d(foot[0] + 6, foot[1], 18, 9, toe_ang), fl(col, P['skinLine']))
    o += ell(foot[0] + 8, foot[1] - 2, 9, 2.6, f'fill="{P["skinHi"]}" opacity=".7" transform="rotate({toe_ang} {f(foot[0] + 8)} {f(foot[1] - 2)})"')
    return o


def stand_body(doc, pose, held_back=''):
    """Full body in local coords (waist (0,0), feet bottom at y +94)."""
    if pose == 'dance':
        legs_b = leg(doc, (-18, 54), (-22, 84), 0, front=False)
        legs_f = leg(doc, (26, 54), (48, 66), -28, front=True)
        ub = upper_body(doc, 'cheer', full=True, arms_override={'n': (-62, -126, -66, -82, -120), 'f': (74, -96, 72, -64, -40)})
        return g(held_back + legs_b + legs_f + ub, 'rotate(-6 0 94)')
    legs = leg(doc, (-18, 54), (-22, 84), 0, front=False) + leg(doc, (24, 56), (24, 84), 0, front=True)
    if pose == 'title':
        ub = upper_body(doc, 'wave', full=True, arms_override={'n': (-50, -8, -54, -30, 120)})
        return held_back + legs + ub
    return legs + upper_body(doc, 'idle', full=True, arms_override={'n': (-44, 10, -54, -16, 110), 'f': (52, 8, 60, -16, 70)})


def slingshot(doc, k=1.0):
    """A small slingshot (local: pad = nozzle rest point (0,0)) with the rocket in the kelp band; for the title frame."""
    o = ''
    lx, rx, ty, by = -70, 70, -120, 30
    for x in (lx, rx):
        post = f'M{x - 9},{by} L{x - 8},{ty + 6} Q{x},{ty - 6} {x + 8},{ty + 6} L{x + 9},{by} Z'
        o += doc.solid(post, '#B89470', '#9A7856', '#6E5236', dx=-4, dy=0, w=3.6,
                       inner=path(f'M{x - 2},{ty + 30} L{x - 3},{by - 10}', st('#9A7856', 2)))
        for yy in (ty + 14, ty + 22):
            o += path(f'M{x - 10},{yy} L{x + 10},{yy + 3}', st('#6E5236', 6.4)) + path(f'M{x - 10},{yy} L{x + 10},{yy + 3}', st('#E6D3A8', 3.4))
    # band back strands to the pouch behind the rocket
    pouch = (0, -82)
    for x in (lx, rx):
        o += path(f'M{x},{ty + 4} Q{(x + pouch[0]) / 2},{pouch[1] - 14} {pouch[0]},{pouch[1]}', st('#55633A', 11)) + \
             path(f'M{x},{ty + 4} Q{(x + pouch[0]) / 2},{pouch[1] - 14} {pouch[0]},{pouch[1]}', st('#7C8E4E', 6))
    o += ell(0, -80, 30, 14, fl('#8A6A4E', '#5E4632', 3.4))
    return o


def stand_svg(pose):
    doc = Doc('s')
    held = ''
    if pose == 'title':
        # slingshot behind-left of Coco with the rocket resting in it
        k = 0.54
        rk = rocket_back_inner(doc) + rocket_front_inner(doc)
        held = g(slingshot(doc) + g(rk, 'translate(-80 -276)'), f'translate(-106 92) scale({k})')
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
    """A palm-leaf fin: leaf + midrib + leaflet notches."""
    d = leaf_d(base, tip, w, bend)
    o = doc.solid(d, P['fin'], P['finSh'], P['finLine'], dx=-3, dy=-4, w=3.6)
    mx, my = (base[0] + tip[0]) / 2 + bend * .3, (base[1] + tip[1]) / 2
    o += path(f'M{P2(base)} Q{f(mx)},{f(my)} {P2(tip)}', st(P['finVein'], 2.2))
    # leaflet strokes from the midrib out
    dx, dy = tip[0] - base[0], tip[1] - base[1]
    L = math.hypot(dx, dy)
    ux, uy = dx / L, dy / L
    nx, ny = -uy, ux
    for t in (0.3, 0.5, 0.7):
        px, py = base[0] + dx * t + bend * .3 * (1 - abs(0.5 - t) * 2) * nx, base[1] + dy * t
        ww = w * (1.0 - t * 0.45)
        for sgn in (1, -1):
            ex, ey = px + nx * ww * .8 * sgn + ux * 7, py + ny * ww * .8 * sgn + uy * 7
            o += path(f'M{f(px)},{f(py)} L{f(ex)},{f(ey)}', st(P['finVein'], 1.8) + ' opacity=".85"')
    return o


# coconut body: egg shape from the rim (y 146) down to the nozzle
BODY_D = smooth([(40, 144), (80, 150), (120, 144), (134, 168), (136, 198), (126, 228), (104, 250), (80, 257), (56, 250), (34, 228), (24, 198), (26, 168)])


def body_inner(hi_y=170):
    hi = ell(46, hi_y + 10, 8, 20, f'fill="{P["cocoHi"]}" opacity=".9" transform="rotate(-14 46 {hi_y + 10})"')
    fib = ''
    for (x, y, dx, dy) in ((60, 160, -4, 12), (98, 158, 4, 14), (112, 204, 2, 12), (70, 222, -3, 12), (94, 230, 3, 10),
                           (48, 212, -2, 10), (82, 166, 0, 10), (116, 166, 3, 8)):
        fib += path(f'M{x},{y} q{dx * .5},{dy * .5} {dx},{dy}', st(P['fibre'], 2.2) + ' opacity=".8"')
    band = path('M30,192 Q80,210 130,192', st(P['cocoLine'], 13)) + path('M30,192 Q80,210 130,192', st(P['band'], 8)) + \
        path('M32,191 Q80,208.5 128,191', st(P['bandSh'], 1.4))
    # the three coconut "eyes" near the bottom
    hatch = ''.join(path(f'M{x},{y} l-3,6 M{x + 5},{y + 1} l-3,6', st(P['cocoSh'], 1.6) + ' opacity=".7"')
                    for (x, y) in ((58, 176), (104, 178), (52, 234), (106, 232), (120, 196)))
    return hi + fib + band + hatch


def rocket_back_inner(doc, lit=True):
    o = ''
    # side fins (left / right palm leaves; the middle one is in front)
    o += fin(doc, (46, 212), (8, 270), 15, -6)
    o += fin(doc, (114, 212), (152, 270), 15, 6)
    # nozzle
    o += path('M62,248 L98,248 L94,276 L66,276 Z', fl(P['noz'], P['nozLine'], 3.4))
    o += path('M66,262 L94,262', st('#A8987F', 2.4))
    # coconut body
    o += doc.solid(BODY_D, P['coco'], P['cocoSh'], P['cocoLine'], dx=-9, dy=-4, w=3.8, inner=body_inner())
    # middle fin (front, slim, pointing down)
    o += fin(doc, (80, 226), (80, 274), 9, 0)
    # cockpit rim (cream coconut meat) + the dark inside
    cx, cy, rx, ry = ROCKET['cockpit']
    o += ell(cx, cy, rx + 4, ry + 3, fl(P['meat'], P['cocoLine'], 3.6))
    o += ell(cx, cy + 1, rx - 2, ry - 2, f'fill="{P["pit"]}"')
    o += ell(cx + 6, cy + 3, rx - 14, ry - 5, f'fill="{P["pitSh"]}"')
    return o


def rocket_front_inner(doc, windshield=True):
    """Only what sits IN FRONT of Coco: the coconut body below the rim + the rim's front lip + the windshield + front fin."""
    o = doc.solid(BODY_D, P['coco'], P['cocoSh'], P['cocoLine'], dx=-9, dy=-4, w=3.8, inner=body_inner())
    o += fin(doc, (80, 226), (80, 274), 9, 0)
    cx, cy, rx, ry = ROCKET['cockpit']
    lip = (f'M{f(cx - rx - 4)},{f(cy)} C{f(cx - rx - 4)},{f(cy + ry + 6)} {f(cx + rx + 4)},{f(cy + ry + 6)} {f(cx + rx + 4)},{f(cy)} '
           f'C{f(cx + rx)},{f(cy + ry + 10)} {f(cx - rx)},{f(cy + ry + 10)} {f(cx - rx - 4)},{f(cy)} Z')
    o += path(lip, fl(P['meat'], P['cocoLine'], 3))
    if windshield:
        ws = smooth([(98, 152), (120, 148), (134, 134), (140, 114), (136, 104), (124, 112), (108, 126), (100, 140)])
        o += path(ws, f'fill="{P["glass"]}" fill-opacity=".7" stroke="{P["glassLine"]}" stroke-width="3.4" stroke-linejoin="round"')
        o += path('M114,134 Q122,126 128,116', st('#FFFFFF', 3.2) + ' opacity=".9"')
        o += circ(131, 124, 1.8, 'fill="#FFFFFF" opacity=".9"')
    return o


def rocket_back_svg():
    doc = Doc('r')
    return svg(160, 280, rocket_back_inner(doc), ''.join(doc.defs))


def rocket_front_svg():
    doc = Doc('f')
    return svg(160, 280, rocket_front_inner(doc), ''.join(doc.defs))


def flame_inner(doc, cx=30, top=0, s=1.0):
    """Soft cream exhaust puffs + bubbles below the nozzle (top-centre = nozzle)."""
    gid = doc.add('linearGradient', '<stop offset="0" stop-color="#FFF6E6"/><stop offset=".6" stop-color="#FFF1DA" stop-opacity=".8"/>'
                  '<stop offset="1" stop-color="#FFF6E6" stop-opacity="0"/>', 'x1="0" y1="0" x2="0" y2="1"')
    o = path(f'M{f(cx - 10 * s)},{f(top)} C{f(cx - 13 * s)},{f(top + 36 * s)} {f(cx - 8 * s)},{f(top + 80 * s)} {f(cx)},{f(top + 96 * s)} '
             f'C{f(cx + 8 * s)},{f(top + 80 * s)} {f(cx + 13 * s)},{f(top + 36 * s)} {f(cx + 10 * s)},{f(top)} Z', f'fill="url(#{gid})" opacity=".8"')
    for (dx, dy, r, a) in ((0, 12, 14, .98), (-8, 30, 12, .92), (8, 46, 10, .82), (-4, 64, 7.5, .6), (3, 80, 5, .4)):
        o += circ(cx + dx * s, top + dy * s, r * s, f'fill="#FFF6E6" opacity="{a}"')
        o += circ(cx + dx * s - r * s * .3, top + dy * s - r * s * .3, r * s * .35, f'fill="#FFFFFF" opacity="{a}"')
    for (dx, dy, r) in ((-18, 40, 4.5), (17, 30, 3.8), (14, 70, 3.2), (-12, 82, 2.8)):
        o += circ(cx + dx * s, top + dy * s, r * s, 'fill="#DDF2F2" fill-opacity=".35" stroke="#FFFFFF" stroke-width="1.6" opacity=".95"')
        o += circ(cx + dx * s - r * s * .35, top + dy * s - r * s * .35, r * s * .28, 'fill="#FFFFFF"')
    return o


def flame_svg():
    doc = Doc('l')
    return svg(60, 100, flame_inner(doc), ''.join(doc.defs))


# ======================================================================= PARROT (0 0 160 140, feet (80,136), facing LEFT)
def parrot_svg(call):
    doc = Doc('p' if call else 'q')
    o = ''
    for x in (72, 90):   # grip feet
        o += path(f'M{x},116 L{x},132', st(P['talonLine'], 7)) + path(f'M{x},116 L{x},132', st(P['talon'], 3.4))
        o += path(f'M{x - 7},136 L{x + 7},136', st(P['talonLine'], 6)) + path(f'M{x - 7},136 L{x + 7},136', st(P['talon'], 2.6))
    # tail feathers (right, down)
    o += path(smooth([(108, 98), (134, 118), (146, 136), (132, 134), (104, 112)]), fl(P['parSh'], P['parLine'], 3.6))
    o += path(smooth([(104, 104), (124, 124), (128, 138), (116, 134), (98, 112)]), fl(P['par'], P['parLine'], 3.2))
    # body: round, with apricot belly
    body = smooth([(54, 74), (64, 52), (88, 44), (114, 54), (124, 80), (118, 104), (98, 122), (74, 122), (58, 104)])
    belly = ell(80, 98, 22, 22, f'fill="{P["parBelly"]}"') + ell(86, 104, 15, 14, f'fill="{P["parBellySh"]}" opacity=".5"')
    hi = ell(80, 58, 12, 6, f'fill="{P["parHi"]}" opacity=".9" transform="rotate(-25 80 58)"')
    o += doc.solid(body, P['par'], P['parSh'], P['parLine'], dx=-5, dy=-5, w=3.6, hi=hi, inner=belly)
    # wing (raised a little when calling)
    wing = smooth([(88, 66), (112, 62), (126, 86), (116, 108), (96, 98)]) if not call else \
        smooth([(90, 64), (116, 44), (138, 50), (130, 76), (104, 86)])
    o += doc.solid(wing, P['par'], P['parSh'], P['parLine'], dx=-3, dy=-3, w=3.2,
                   inner=path('M102,74 Q112,84 110,98 M96,72 Q104,82 102,94' if not call else 'M110,58 Q122,60 128,70 M104,66 Q116,68 122,78',
                              st(P['parLine'], 1.8) + ' opacity=".5"'))
    # head (tilts up when calling)
    h = ''
    hd = smooth([(46, 50), (52, 28), (72, 18), (94, 24), (100, 44), (92, 62), (70, 70), (52, 66)])
    face = ell(64, 44, 18, 16, f'fill="{P["parFace"]}"')
    h += doc.solid(hd, P['par'], P['parSh'], P['parLine'], dx=-4, dy=-4, w=3.6, inner=face,
                   hi=ell(72, 26, 9, 4, f'fill="{P["parHi"]}" opacity=".9" transform="rotate(-15 72 26)"'))
    # little crest feathers
    h += path('M76,20 Q74,8 82,4 Q82,14 84,20 M84,22 Q88,10 96,10 Q92,18 90,24', fl(P['par'], P['parLine'], 2.8))
    # eye
    if call:
        h += path('M62,39 Q68,32 74,39', st(P['eye'], 3.4))
    else:
        h += ell(67, 38, 5.6, 6.4, f'fill="{P["eye"]}"') + circ(65.4, 35.8, 2.2, 'fill="#FFFFFF"') + circ(69, 40.6, 1, 'fill="#FFFFFF"')
    # hooked beak to the LEFT
    if call:
        h += path('M50,48 Q38,52 34,60 Q44,58 52,54 Z', f'fill="{P["mouth"]}"')
        h += path(smooth([(52, 38), (40, 34), (28, 40), (26, 50), (32, 52), (36, 46), (50, 48)]), fl(P['beak'], P['beakLine'], 3))
        h += path(smooth([(50, 54), (40, 60), (34, 64), (38, 56), (50, 50)]), fl(P['beakSh'], P['beakLine'], 2.8))
    else:
        h += path(smooth([(52, 38), (40, 36), (28, 44), (28, 56), (34, 58), (38, 52), (52, 54)]), fl(P['beak'], P['beakLine'], 3))
        h += path('M52,50 Q44,50 40,54', st(P['beakLine'], 2))
    h += path('M48,40 Q40,40 34,44', st('#FFFFFF', 2.4) + ' opacity=".8"')
    h += ell(76, 52, 5, 3.4, f'fill="{P["cheek"]}" opacity=".75"')
    o += g(h, 'rotate(12 78 64)' if call else '')
    if call:
        o += path('M18,10 q-6,6 0,12 M8,4 q-9,10 0,22', st('#FFFFFF', 3.2) + ' opacity=".95"')
    return svg(160, 140, o, ''.join(doc.defs))


# ======================================================================= DOLPHIN (0 0 220 140, centre (110,70), facing RIGHT)
def spine_pts(curl, n=24):
    """Spine from the tail (t 0) to the nose (t 1). curl 0 = a gentle arch, 1 = a C curl (flip)."""
    pts = []
    if curl:
        cx, cy, R = 110, 70, 42
        for i in range(n):
            t = i / (n - 1)
            a = math.radians(210 - 262 * t)
            pts.append((cx + R * math.cos(a) * 1.05, cy + 6 - R * math.sin(a) * .95))
        return pts
    for i in range(n):
        t = i / (n - 1)
        x = 36 + 156 * t
        y = 76 - 14 * math.sin(math.pi * t) + 4 * t
        pts.append((x, y))
    return pts


def width_at(t):
    if t < 0.06:
        return 5 + 30 * t
    if t < 0.6:
        return 6.8 + 26 * ((t - 0.06) / 0.54) ** 0.6
    if t < 0.8:
        return 32.8 - 6 * ((t - 0.6) / 0.2)
    if t < 0.9:   # round forehead (melon) sloping down to the beak
        k = (t - 0.8) / 0.1
        return 26.8 - 15 * k ** 1.6
    k = (t - 0.9) / 0.1   # a short distinct beak
    return 11.8 - 3 * k


def dolphin_svg(flip):
    doc = Doc('d' if flip else 'e')
    sp = spine_pts(flip)
    n = len(sp)
    nor = []
    for i in range(n):
        a, b = sp[max(i - 1, 0)], sp[min(i + 1, n - 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        L = math.hypot(dx, dy)
        nor.append((dy / L, -dx / L))     # left of the direction tail->nose = "up" for the straight body
    W = [width_at(i / (n - 1)) for i in range(n)]
    # bulge the melon (forehead) on the top side
    top = [(sp[i][0] + nor[i][0] * (W[i] + (4 * math.sin(math.pi * (i / (n - 1) - .66) / .26) if .66 < i / (n - 1) < .92 else 0)),
            sp[i][1] + nor[i][1] * (W[i] + (4 * math.sin(math.pi * (i / (n - 1) - .66) / .26) if .66 < i / (n - 1) < .92 else 0)))
           for i in range(n)]
    bot = [(sp[i][0] - nor[i][0] * W[i], sp[i][1] - nor[i][1] * W[i]) for i in range(n)]
    outline = top[1:-1] + [(sp[-1][0] + (sp[-1][0] - sp[-2][0]) * .6, sp[-1][1] + (sp[-1][1] - sp[-2][1]) * .6)] + bot[::-1][1:-1]
    body = smooth(outline)
    # belly: a thick stroke along the lower side, clipped to the body
    bl = [(sp[i][0] - nor[i][0] * W[i] * .75, sp[i][1] - nor[i][1] * W[i] * .75) for i in range(4, n - 1)]
    belly = path(smooth(bl, close=False), st(P['dolBelly'], 18) + ' opacity=".95"')
    i_eye = int(.76 * (n - 1))
    hi_i = int(.5 * (n - 1))
    hx, hy = sp[hi_i][0] + nor[hi_i][0] * W[hi_i] * .55, sp[hi_i][1] + nor[hi_i][1] * W[hi_i] * .55
    hi = circ(hx, hy, 6, f'fill="{P["dolHi"]}" opacity=".8"')
    o = ''
    # tail flukes at the tail end, perpendicular to the spine
    tx, ty = sp[0]
    ux, uy = sp[0][0] - sp[2][0], sp[0][1] - sp[2][1]
    L = math.hypot(ux, uy)
    ux, uy = ux / L, uy / L
    nx, ny = nor[0]
    f1 = smooth([(tx, ty), (tx + nx * 10 + ux * 6, ty + ny * 10 + uy * 6), (tx + nx * 22 + ux * 16, ty + ny * 22 + uy * 16),
                 (tx + nx * 6 + ux * 12, ty + ny * 6 + uy * 12), (tx + ux * 8, ty + uy * 8),
                 (tx - nx * 6 + ux * 12, ty - ny * 6 + uy * 12), (tx - nx * 22 + ux * 16, ty - ny * 22 + uy * 16),
                 (tx - nx * 10 + ux * 6, ty - ny * 10 + uy * 6)])
    o += doc.solid(f1, P['dol'], P['dolSh'], P['dolLine'], dx=-3, dy=-3, w=3.4)
    # dorsal fin on the top side
    di = int(.5 * (n - 1))
    dx_, dy_ = sp[di][0] + nor[di][0] * W[di], sp[di][1] + nor[di][1] * W[di]
    tdx, tdy = sp[di + 1][0] - sp[di - 1][0], sp[di + 1][1] - sp[di - 1][1]
    L = math.hypot(tdx, tdy)
    tdx, tdy = tdx / L, tdy / L
    dn = nor[di]
    dfin = smooth([(dx_ + tdx * 12 - dn[0] * 2, dy_ + tdy * 12 - dn[1] * 2), (dx_ + tdx * 2 + dn[0] * 10, dy_ + tdy * 2 + dn[1] * 10),
                   (dx_ - tdx * 12 + dn[0] * 16, dy_ - tdy * 12 + dn[1] * 16), (dx_ - tdx * 7 + dn[0] * 6, dy_ - tdy * 7 + dn[1] * 6),
                   (dx_ - tdx * 12 - dn[0] * 2, dy_ - tdy * 12 - dn[1] * 2)])
    o += doc.solid(dfin, P['dol'], P['dolSh'], P['dolLine'], dx=-3, dy=-3, w=3.4)
    # far pectoral fin (behind)
    pi_ = int(.64 * (n - 1))
    px, py = sp[pi_][0] - nor[pi_][0] * W[pi_] * .5, sp[pi_][1] - nor[pi_][1] * W[pi_] * .5
    pf = smooth([(px + tdx * 8, py + tdy * 8), (px - nor[pi_][0] * 18 - tdx * 10, py - nor[pi_][1] * 18 - tdy * 10),
                 (px - nor[pi_][0] * 10 - tdx * 2, py - nor[pi_][1] * 10 - tdy * 2), (px - tdx * 6, py - tdy * 6)])
    o += doc.solid(body, P['dol'], P['dolSh'], P['dolLine'], dx=-5, dy=-6, w=3.8, hi=hi, inner=belly)
    o += doc.solid(pf, P['dol'], P['dolSh'], P['dolLine'], dx=-2, dy=-2, w=3.2)
    # eye, cheek, smile
    ex, ey = sp[i_eye][0] + nor[i_eye][0] * W[i_eye] * .3, sp[i_eye][1] + nor[i_eye][1] * W[i_eye] * .3
    if flip:
        o += path(f'M{f(ex - 5)},{f(ey + 1)} Q{f(ex)},{f(ey - 6)} {f(ex + 5)},{f(ey + 1)}', st(P['eye'], 3.2))
    else:
        o += ell(ex, ey, 5, 5.8, f'fill="{P["eye"]}"') + circ(ex - 1.6, ey - 2.2, 2, 'fill="#FFFFFF"') + circ(ex + 1.8, ey + 2, .9, 'fill="#FFFFFF"')
    mi = int(.92 * (n - 1))
    mx, my = sp[mi][0] - nor[mi][0] * 2, sp[mi][1] - nor[mi][1] * 2
    ma = sp[int(.84 * (n - 1))]
    o += path(f'M{f(ma[0] - nor[int(.84 * (n - 1))][0] * 4)},{f(ma[1] - nor[int(.84 * (n - 1))][1] * 4)} Q{f(mx - nor[mi][0] * 4)},{f(my - nor[mi][1] * 4)} '
              f'{f(sp[-1][0])},{f(sp[-1][1])}', st(P['dolLine'], 2.4))
    ci = int(.72 * (n - 1))
    o += ell(sp[ci][0] - nor[ci][0] * W[ci] * .3, sp[ci][1] - nor[ci][1] * W[ci] * .3, 5, 3.4, f'fill="{P["cheek"]}" opacity=".7"')
    if flip:
        o += sparkle(190, 22, 8, '#FFFFFF', .95) + sparkle(34, 26, 6, '#FFFFFF', .9)
    return svg(220, 140, o, ''.join(doc.defs))


# ======================================================================= FISH (0 0 60 40, facing RIGHT)
def fish_svg():
    doc = Doc('h')
    o = path('M16,20 L3,9 Q1,20 3,31 Z', fl(P['fishFin'], P['fishLine'], 2.4))
    body = smooth([(12, 20), (24, 9), (42, 8), (55, 17), (55, 23), (42, 32), (24, 31)])
    inner = path('M22,15 Q36,12 48,16', st(P['fishHi'], 2.4)) + path('M30,10 Q28,20 30,30', st(P['fishFin'], 2.2) + ' opacity=".8"')
    o += doc.solid(body, P['fish'], P['fishSh'], P['fishLine'], dx=-2, dy=-2, w=2.4, inner=inner)
    o += path('M32,9 Q38,2 44,9', fl(P['fishFin'], P['fishLine'], 2))
    o += circ(46, 18, 3.4, f'fill="{P["eye"]}"') + circ(45, 17, 1.3, 'fill="#FFFFFF"')
    o += path('M52,23 Q50,25 48,24', st(P['fishLine'], 1.4))
    return svg(60, 40, o, ''.join(doc.defs))


# ======================================================================= FLAG (0 0 60 90, pole bottom (10,88))
def flag_svg():
    doc = Doc('k')
    o = path('M10,88 L10,8', st(P['poleLine'], 7)) + path('M10,88 L10,8', st(P['pole'], 3.6))
    cloth = 'M12,10 Q28,12 54,22 Q48,27 52,32 Q30,36 12,44 Z'
    mark = path(hexagon(28, 27, 6.4), fl('#C99A5E', '#7A5530', 1.6)) + ''.join(
        path(hexagon(28 + 10 * math.cos(math.radians(a)), 27 + 10 * math.sin(math.radians(a)), 3.6), fl('#DDB57E', '#7A5530', 1.3))
        for a in (-150, -90, -30, 90, 30, 150) if a not in (30, -30))
    o += doc.solid(cloth, P['cloth'], P['clothSh'], P['clothLine'], dx=-2, dy=-3, w=2.6, inner=mark)
    o += circ(10, 7, 4.4, fl('#E6D3A8', P['poleLine'], 2.2))
    return svg(60, 90, o, ''.join(doc.defs))


# ======================================================================= ICON
def icon_svg():
    doc = Doc('i')
    sky = doc.add('linearGradient', '<stop offset="0" stop-color="#9FD3F0"/><stop offset="1" stop-color="#E6F4F7"/>',
                  'x1="0" y1="0" x2="0" y2="1"')
    sea = doc.add('linearGradient', '<stop offset="0" stop-color="#5FB0BC"/><stop offset="1" stop-color="#8FD3D1"/>',
                  'x1="0" y1="0" x2="0" y2="1"')
    hz = 250
    o = f'<rect width="512" height="512" fill="url(#{sky})"/>'
    o += circ(420, 80, 54, 'fill="#FFF4DC" opacity=".75"') + circ(420, 80, 36, 'fill="#FFEFC6"')
    for (x, y, s) in ((120, 70, 1.0), (300, 140, .7)):
        o += g(ell(0, 0, 44, 18, 'fill="#FFFFFF" opacity=".92"') + circ(-14, -10, 20, 'fill="#FFFFFF" opacity=".92"') +
               circ(14, -14, 24, 'fill="#FFFFFF" opacity=".92"'), f'translate({x} {y}) scale({s})')
    o += f'<rect x="0" y="{hz}" width="512" height="{512 - hz}" fill="url(#{sea})"/>'
    # distant island silhouette on the horizon
    o += path(f'M300,{hz} Q330,{hz - 22} 370,{hz - 18} Q400,{hz - 30} 440,{hz} Z', 'fill="#86B7AE"')
    o += path(f'M392,{hz - 26} q4,-20 -2,-36', st('#7E9E86', 4)) + path(f'M390,{hz - 62} q-14,-2 -22,8 M390,{hz - 62} q12,-6 22,4', st('#7E9E86', 5))
    # wave lines
    for (x, y) in ((40, 300), (180, 330), (320, 300), (80, 370), (440, 350)):
        o += path(f'M{x},{y} q12,-8 24,0 q12,8 24,0', st('#E6F6F4', 4) + ' opacity=".7"')
    # target island on the right
    ix, iy = 410, 410
    o += ell(ix, iy + 18, 92, 30, 'fill="#4E9AA6" opacity=".5"')
    o += ell(ix, iy + 10, 86, 28, 'fill="#FFFFFF" opacity=".85"')
    o += ell(ix, iy, 78, 26, fl('#EED9A8', '#A88B58', 4))
    o += ell(ix + 6, iy + 6, 60, 14, 'fill="#D9BE86" opacity=".5"')
    o += ell(ix - 6, iy - 3, 40, 12, 'fill="#F6EBCF"')
    o += ell(ix - 6, iy - 3, 52, 17, 'fill="none" stroke="#FFFFFF" stroke-width="4" stroke-dasharray="10 9" opacity=".95"')
    # little palm on the island's back edge
    o += path(f'M{ix + 44},{iy - 8} Q{ix + 50},{iy - 50} {ix + 40},{iy - 84}', st('#6E5236', 11)) + \
        path(f'M{ix + 44},{iy - 8} Q{ix + 50},{iy - 50} {ix + 40},{iy - 84}', st('#A9845E', 6))
    for (dx, dy) in ((-40, -4), (36, -2), (-26, 22), (28, 24), (0, -30)):
        o += path(f'M{ix + 40},{iy - 84} q{dx * .5},{dy * .5 - 14} {dx},{dy}', st('#55704A', 11)) + \
            path(f'M{ix + 40},{iy - 84} q{dx * .5},{dy * .5 - 14} {dx},{dy}', st('#7FA06C', 6))
    # a starfish waiting on the landing circle
    sx, sy = ix - 6, iy - 6
    star = [(sx + (12 if i % 2 == 0 else 5) * math.cos(math.radians(-90 + 36 * i)),
             sy + (12 if i % 2 == 0 else 5) * math.sin(math.radians(-90 + 36 * i)) * .6) for i in range(10)]
    o += path('M' + ' L'.join(P2(p) for p in star) + ' Z', fl('#E9B99A', '#C98E6E', 2.6))
    # slingshot on the beach lower-left
    o += path('M0,470 Q120,440 240,476 L240,512 L0,512 Z', fl('#EBD7AE', '#C9AE7A', 0))
    o += path('M0,470 Q120,440 240,476', st('#FFFFFF', 6) + ' opacity=".8"')
    o += g(slingshot(doc), 'translate(92 470) scale(.62)')
    # dotted flight arc from the slingshot to the island
    pts = []
    for i in range(9):
        t = i / 8
        x = 150 + (ix - 6 - 150) * t
        y = (1 - t) ** 2 * 300 + 2 * (1 - t) * t * 140 + t * t * 380
        pts.append((x, y))
    for (x, y) in pts[3:]:
        o += circ(x, y, 7, 'fill="#FFFFFF" opacity=".92"')
    # rocket + Coco, banking right on the arc
    rx, ry, rr = 214, 300, 52
    for (dx, dy, r) in ((-4, 18, 16), (-20, 40, 13), (-40, 58, 10)):
        x, y = rot(rx + dx, ry + dy, rr, rx, ry)
        o += circ(x, y, r, 'fill="#FFF6E6" opacity=".9"')
    k = 0.9
    fl_ = g(flame_inner(doc, 30, 0, 0.9), f'translate({ROCKET["nozzle"][0] - 30} {ROCKET["nozzle"][1] - 6})')
    coco = g(upper_body(doc, 'look'), f'translate({ROCKET["seat"][0]} {ROCKET["seat"][1]}) scale({BOBO_SCALE})')
    inner = fl_ + rocket_back_inner(doc) + coco + rocket_front_inner(doc)
    o += g(inner, f'translate({rx} {ry}) rotate({rr}) scale({k}) translate({-ROCKET["nozzle"][0]} {-ROCKET["nozzle"][1]})')
    for (x, y, s) in ((470, 170, 11), (60, 200, 9), (300, 230, 7), (470, 460, 8)):
        o += sparkle(x, y, s, '#FFFFFF', .95)
    return svg(512, 512, o, ''.join(doc.defs))


# ======================================================================= main
FRAMES = ['idle', 'blink', 'talk', 'happy', 'cheer', 'think', 'oops', 'wave', 'giggle', 'look']


def main():
    for pose in FRAMES:
        write(f'characters/coco_ride_{pose}.svg', ride_svg(pose))
    for pose in ('stand', 'dance', 'title'):
        write(f'characters/coco_{pose}.svg', stand_svg(pose))
    write('characters/rocket_back.svg', rocket_back_svg())
    write('characters/rocket_front.svg', rocket_front_svg())
    write('characters/flame.svg', flame_svg())
    write('characters/parrot.svg', parrot_svg(False))
    write('characters/parrot_call.svg', parrot_svg(True))
    write('characters/dolphin.svg', dolphin_svg(False))
    write('characters/dolphin_flip.svg', dolphin_svg(True))
    write('characters/fish.svg', fish_svg())
    write('characters/flag.svg', flag_svg())
    write('icon.svg', icon_svg())

    R = ROCKET
    hx, hy, hrx, hry = HEAD
    seat_y = R['seat'][1]
    nose_y = round(seat_y + (HAT_TOP_Y + WAIST[1] - WAIST[1]) * BOBO_SCALE) if False else round(seat_y + HAT_TOP_Y * BOBO_SCALE)
    js = ("/* Coco's Coconut Rocket - CR.COCO_POINTS + CR.ROCKET_POINTS (written by tools/art_coco.py; do not edit by hand).\n"
          " * COCO_POINTS: points in Coco's frames (CR.BOBO_POINTS is an alias: the world/render code keeps that name).\n"
          " *   waist    anchor of the 200x200 ride frames (characters/coco_ride_*.svg) = where it goes on ROCKET_POINTS.seat\n"
          " *   box      hit box [x0, y0, x1, y1] of the ride frames (hat to the rim, shell to the snout)\n"
          " *   head     head centre in the ride frames; hatTop = top of the tricorne (ride frames)\n"
          " *   stand    the 300x300 standing frames (coco_stand / coco_dance / coco_title): feet anchor + hit box\n"
          " * ROCKET_POINTS: points in the rocket's 160x280 viewBox (rocket_back.svg / rocket_front.svg, nose UP).\n"
          " *   nozzle   anchor = nozzle bottom (the flame's top-centre (30,0) goes here)\n"
          " *   seat     where Coco's waist anchor sits; draw: back -> Coco frame -> front, all with the same rotation\n"
          " *   boboScale  draw the 200x200 ride frame at boboScale x the rocket's px scale (s = rocketH / 280):\n"
          " *            frame px = 200 * s * boboScale = 0.62 * rocketH = layout.boboH\n"
          " *   nose     top of the whole rocket incl. seated Coco (her hat); bodyTop = y of the rocket's own top (windshield tip)\n"
          " *   rim      y of the cockpit rim line; com = centre of mass (rotate about it in flight); w = width incl. fins */\n"
          "(function (CR) {\n  'use strict';\n"
          f"  CR.COCO_POINTS = {{ waist: [{WAIST[0]}, {WAIST[1]}], box: {BOX}, head: [{WAIST[0] + hx}, {WAIST[1] + hy}], "
          f"hatTop: [{WAIST[0] + 6}, {WAIST[1] + HAT_TOP_Y}],\n"
          f"    stand: {{ feet: [{FEET[0]}, {FEET[1]}], box: {STAND_BOX} }} }};\n"
          "  CR.BOBO_POINTS = CR.COCO_POINTS;\n"
          f"  CR.ROCKET_POINTS = {{ nozzle: [{R['nozzle'][0]}, {R['nozzle'][1]}], seat: [{R['seat'][0]}, {R['seat'][1]}], "
          f"nose: [80, {nose_y}], bodyTop: {R['bodyTop']}, com: [{R['com'][0]}, {R['com'][1]}],\n"
          f"    rim: {R['rim']}, w: {R['w']}, boboScale: {BOBO_SCALE} }};\n"
          "})(typeof window !== 'undefined' ? (window.CR = window.CR || {}) : (globalThis.CR = globalThis.CR || {}));\n")
    with open(JS_OUT, 'w') as fh:
        fh.write(js)
    print('wrote', len(FRAMES), 'ride frames, 3 stand frames, rocket back/front, flame, parrot x2, dolphin x2, fish, flag, icon, coco_points.js')


HAT_DY = 5                    # the whole hat sits this much lower than drawn in hat()
HAT_TOP_Y = -183 + HAT_DY              # crown top (local ride coords)
BOX = '[24, 6, 182, 196]'    # hit box of the ride frames (measured from the rendered bboxes, coco_sheet.js prints them)
STAND_BOX = '[72, 16, 236, 292]'

if __name__ == '__main__':
    main()
