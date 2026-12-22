#!/usr/bin/env python3
"""Character art generator for Bibo's City Rocket (character artist A). 100 % original vector art.

Writes (relative to game/assets/default/):
  characters/bibo_ride_{idle,blink,talk,happy,cheer,think,oops,wave,giggle,look}.svg
        0 0 200 200, WAIST ANCHOR (100,188). Bibo = a little cream bunny (a girl) in a cream pilot helmet with a dusty-teal
        stripe and two ear holes her long ears poke through, goggles pushed up, a short caramel scarf; 3/4 view facing RIGHT,
        upper body as she sits in the cockpit. Head + body identical in every frame (oops tilts the head a little, look
        sweeps the ears back in the wind); only the arms, eyes, mouth, goggles and scarf tails change.
  characters/bibo_{stand,dance,title}.svg      0 0 300 300, FEET ANCHOR (150,290), full body (big bunny feet, tail puff).
  characters/rocket_back.svg, rocket_front.svg 0 0 160 280, NOZZLE ANCHOR (80,276), nose up. A cream-silver tin toy rocket:
        riveted bands, a porthole, dusty-teal fins, an open cockpit with a curved windshield; the hull behind the seat
        rises into a swept-back nose cone with a sage carrot-leaf tuft. back = whole rocket incl. the dark cockpit inside;
        front = the hull below the rim (+ the front fin) + the rim's front lip + the windshield (drawn over Bibo's waist).
  characters/flame.svg                         0 0 60 100, anchor top-centre (30,0) = the nozzle.
  characters/pigeon.svg, pigeon_call.svg       0 0 160 140, perch feet (80,136), facing LEFT. call = chest puffed, "coo".
  characters/squirrel.svg, squirrel_swing.svg  0 0 180 200, hang point = raised paw (90,6). swing = tail out, chatter.
  icon.svg                                     0 0 512 512, full bleed, opaque, no text.
Also writes game/js/bibo_points.js (BC.BIBO_POINTS, BC.ROCKET_POINTS).

Composite (render): rocket drawn at s = rocketH / 280 about the nozzle; then Bibo's ride frame at s * biboScale with its
waist (100,188) on ROCKET_POINTS.seat (same rotation); then rocket_front at s. biboScale = 0.868 -> the 200 px frame is
0.62 * rocketH tall (= layout.biboH), and Bibo's ear tips reach the top of the 280 box.

Usage: python3 tools/art_bibo.py   then   node tools/bibo_sheet.js   and   node tools/render_icons.js
Style (docs/DESIGN.md sections 0 + 3): flat cartoon, ~4 px outline in a darker tone (never black), one-step cel shade +
one soft highlight upper-left; no <text>/fonts/scripts/external refs, no filters. Deterministic output.
"""
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'game', 'assets', 'default')
JS_OUT = os.path.join(ROOT, 'game', 'js', 'bibo_points.js')
LW = 4.0

P = {  # DESIGN.md section 0 (Bibo never uses an answer colour)
    'fur': '#F3ECE3', 'furSh': '#DCCFC2', 'furLine': '#8C7A6E', 'furHi': '#FFFCF8', 'belly': '#FFF9F2',
    'earIn': '#E8B9AE', 'earInSh': '#D9A398', 'tail': '#E2C49E', 'tailSh': '#CDA97E', 'tailLine': '#9A7650',
    'eye': '#2A1E1A', 'cheek': '#EBA79A', 'nose': '#C98A80', 'noseLine': '#9A5E56', 'mouth': '#7A3E3A',
    'tongue': '#E98C86', 'tooth': '#FFFFFF', 'pad': '#EBC3BA',
    'cap': '#EFE4CF', 'capSh': '#DCCDAE', 'capLine': '#9C8A6C', 'capHi': '#FBF6EC', 'hole': '#6E5E48',
    'stripe': '#7FA8A2', 'stripeSh': '#6A928C', 'stripeLine': '#4F7470',
    'gog': '#8A6A4E', 'gogLine': '#5E4836', 'lens': '#9CC7C2', 'lensHi': '#E4F3F1',
    'scarf': '#C79A6B', 'scarfSh': '#B08558', 'scarfLine': '#8C6844',
    # tin rocket
    'tin': '#E6E1D8', 'tinSh': '#CBC4B8', 'tinLine': '#7C756B', 'tinHi': '#F8F6F1', 'band': '#B9B2A6', 'rivet': '#9A9388',
    'pit': '#4E463E', 'pitSh': '#3C352F',
    'glass': '#DDEFF2', 'glassLine': '#6F8E92',
    'fin': '#7FA8A2', 'finSh': '#6A928C', 'finLine': '#4F7470', 'finHi': '#A3C4BF',
    'leaf': '#9DB78A', 'leafSh': '#86A273', 'leafLine': '#5E7A52',
    'noz': '#8A7A66', 'nozLine': '#5A4E40',
    # pigeon
    'pg': '#9AA3AE', 'pgSh': '#858E9A', 'pgLine': '#5E6672', 'pgHi': '#B6BEC8', 'pgWing': '#8D96A2', 'pgBar': '#626B77',
    'pgNeck': '#A9A2B6', 'pgBelly': '#EEE7DB', 'pgTail': '#78818D', 'pgBeak': '#8E8784', 'pgBeakLine': '#5E5956',
    'pgCere': '#F4EFE8', 'pgFoot': '#D9A08A', 'pgFootLine': '#A06E5C', 'pgRing': '#EADFCF',
    # squirrel
    'sq': '#A86F4C', 'sqSh': '#8E5B3D', 'sqLine': '#6A4228', 'sqHi': '#C28C66', 'sqBelly': '#F1E0C6', 'sqBellySh': '#E0CAA8',
    'sqTail': '#B47B56', 'sqTailHi': '#CC9B74', 'sqNose': '#5A3624', 'sqEarIn': '#E3B7A6',
}

WAIST = (100, 188)            # ride frame anchor
FEET = (150, 290)             # stand frame anchor
STAND_WAIST = (150, 200)      # where the shared upper body sits in the 300 frame (feet at local y +90)
BIBO_SCALE = 0.868            # ride frame px : rocket px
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


# ======================================================================= BIBO (local coords: waist = (0,0))
# The head group (ears, head, face, helmet, goggles) is drawn in "head coords" and scaled by HEAD_S about NECK, so the
# long ears fit inside the 200 x 200 ride frame.
HEAD_S = 0.86
NECK = (8, -60)              # head pivot (tilt + scale)
HEAD = (6, -104, 52, 47)     # head ellipse cx, cy, rx, ry (head coords)
EYE_N = (-1, -107, 10.5)     # near eye
EYE_F = (38, -109, 9.0)      # far eye
NOSE = (45, -93)
SH_N = (-30, -44)            # near shoulder
SH_F = (36, -46)             # far shoulder
TORSO = (2, -18, 44, 46)     # torso ellipse (bottom +28: hidden by the cockpit in the ride frames)
HELMET_TOP = (-4, -159)
# ears: (base x, base y, angle deg (0 = straight up, - = leaning back/left), length, width)
EAR_N = (-21, -150, -13, 54, 25)
EAR_F = (13, -156, 7, 47, 22)


def head_pt(x, y, tilt=0):
    """head coords -> body (waist) coords"""
    nx, ny = NECK
    x, y = nx + (x - nx) * HEAD_S, ny + (y - ny) * HEAD_S
    return rot(x, y, tilt, nx, ny)


def torso_d(full=False):
    cx, cy, rx, ry = TORSO
    d = ell_d(cx, cy, rx, ry)
    if full:   # round belly + hips for the standing frames
        d += ' ' + ell_d(2, 22, 47, 44)
    return d


def torso(doc, full=False):
    hi = ell(-22, -42, 13, 18, f'fill="{P["furHi"]}" opacity=".9" transform="rotate(30 -22 -42)"')
    inner = ell(14, -22, 22, 26, f'fill="{P["belly"]}"')       # soft paler tummy
    if full:
        inner += ell(14, 26, 30, 30, f'fill="{P["belly"]}"')
    return doc.solid(torso_d(full), P['fur'], P['furSh'], P['furLine'], dx=-9, dy=-9, hi=hi, inner=inner)


def ear_d(L, w):
    """A long bunny ear in ear coords: base (0,0), tip at (0,-L)."""
    return smooth([(-w * .42, 6), (-w * .52, -L * .25), (-w * .5, -L * .62), (-w * .34, -L * .88), (0, -L),
                   (w * .36, -L * .9), (w * .52, -L * .62), (w * .5, -L * .25), (w * .42, 6)])


def ear(doc, spec, far, sweep=0):
    x, y, ang, L, w = spec
    ang += sweep
    d = ear_d(L, w)
    base = P['furSh'] if far else P['fur']
    inner = path(smooth([(-w * .2, -L * .1), (-w * .27, -L * .5), (-w * .14, -L * .84), (0, -L * .9), (w * .16, -L * .84),
                         (w * .25, -L * .5), (w * .18, -L * .1)]),
                 f'fill="{P["earInSh"] if far else P["earIn"]}"')
    hi = '' if far else ell(-w * .32, -L * .55, 2.6, L * .2, f'fill="{P["furHi"]}" opacity=".9"')
    o = doc.solid(d, base, P['furSh'] if not far else '#CDBFB1', P['furLine'], dx=-3, dy=-2, w=3.6, hi=hi, inner=inner)
    return g(o, f'translate({f(x)} {f(y)}) rotate({f(ang)})')


def ear_hole(x, y, ang, w, front):
    """the helmet's ear hole: dark back half (behind the ear) / cream front lip (over the ear's base)."""
    rx, ry = w * .62, 4.6
    if not front:
        return g(ell(0, 0, rx, ry, fl(P['hole'], P['capLine'], 2.6)), f'translate({f(x)} {f(y)}) rotate({f(ang * .6)})')
    lip = f'M{f(-rx - 1)},0 C{f(-rx)},{f(ry + 3)} {f(rx)},{f(ry + 3)} {f(rx + 1)},0 C{f(rx - 2)},{f(ry + 6)} {f(-rx + 2)},{f(ry + 6)} {f(-rx - 1)},0 Z'
    return g(path(lip, fl(P['cap'], P['capLine'], 2.4)), f'translate({f(x)} {f(y)}) rotate({f(ang * .6)})')


def eye(cx, cy, r, mode, look=(0, 0), side=-1):
    if mode in ('open', 'wide', 'up'):
        rr = r * (1.12 if mode == 'wide' else 1.0)
        o = ell(cx, cy, rr * 0.9, rr * 1.1, f'fill="{P["eye"]}"')
        px, py = cx + look[0], cy + look[1]
        o += circ(px - rr * 0.28, py - rr * 0.42, rr * 0.42, 'fill="#FFFFFF"')
        o += circ(px + rr * 0.32, py + rr * 0.42, rr * 0.17, 'fill="#FFFFFF"')
        # two tiny lashes on the outer corner (she is a girl)
        o += path(f'M{f(cx + side * rr * .7)},{f(cy - rr * .8)} l{f(side * rr * .32)},{f(-rr * .3)}', st(P['eye'], 2.2))
        return o
    if mode == 'closed':
        return (path(f'M{f(cx - r)},{f(cy - 1)} Q{f(cx)},{f(cy + r * 0.8)} {f(cx + r)},{f(cy - 1)}', st(P['eye'], 3.8)) +
                path(f'M{f(cx + side * r * .9)},{f(cy - 1)} l{f(side * r * .3)},{f(-r * .3)}', st(P['eye'], 2.2)))
    # happy ^ ^
    return path(f'M{f(cx - r)},{f(cy + r * 0.3)} Q{f(cx)},{f(cy - r * 1.1)} {f(cx + r)},{f(cy + r * 0.3)}', st(P['eye'], 4.2))


def teeth(x, y, s=1.0):
    w, h = 3.8 * s, 5.0 * s
    d = (f'M{f(x - w)},{f(y)} L{f(x - w)},{f(y + h - 1.4)} Q{f(x - w)},{f(y + h)} {f(x - w + 1.4)},{f(y + h)} '
         f'L{f(x + w - 1.4)},{f(y + h)} Q{f(x + w)},{f(y + h)} {f(x + w)},{f(y + h - 1.4)} L{f(x + w)},{f(y)} Z')
    return path(d, fl(P['tooth'], P['furLine'], 1.6)) + path(f'M{f(x)},{f(y + .5)} L{f(x)},{f(y + h - .6)}', st(P['furLine'], 1.2))


def mouth(mode):
    mx, my = NOSE[0] - 1, NOSE[1] + 7    # the split point under the nose
    line = st(P['noseLine'], 2.4)
    if mode in ('smile', 'hmm'):
        o = teeth(mx, my + 1.2)
        if mode == 'smile':
            o += path(f'M{f(mx)},{f(my - 4)} L{f(mx)},{f(my)} M{f(mx - 8)},{f(my - 1.5)} Q{f(mx - 4)},{f(my + 3.5)} {f(mx)},{f(my)} '
                      f'Q{f(mx + 4)},{f(my + 3.5)} {f(mx + 8)},{f(my - 1.5)}', line)
        else:
            o += path(f'M{f(mx)},{f(my - 4)} L{f(mx)},{f(my)} M{f(mx - 7)},{f(my + 1)} Q{f(mx)},{f(my - 1)} {f(mx + 7)},{f(my + .5)}', line)
        return o
    if mode == 'o':
        return path(f'M{f(mx)},{f(my - 4)} L{f(mx)},{f(my - 1)}', line) + ell(mx, my + 4, 4, 4.8, fl(P['mouth'], P['noseLine'], 2.2))
    big = mode != 'talk'
    a, b, h = (11, 10, 14) if big else (8, 8, 11)
    d = (f'M{f(mx - a)},{f(my - 1)} Q{f(mx)},{f(my + 1)} {f(mx + b)},{f(my - 1.5)} Q{f(mx + b - 2)},{f(my + h)} {f(mx)},{f(my + h)} '
         f'Q{f(mx - a + 2)},{f(my + h)} {f(mx - a)},{f(my - 1)} Z')
    return (path(d, fl(P['mouth'], P['noseLine'], 2.4)) + ell(mx, my + h - 3.6, a * .55, 3.4, f'fill="{P["tongue"]}"') +
            teeth(mx, my - .2, .9) + path(f'M{f(mx)},{f(my - 4)} L{f(mx)},{f(my - 1)}', line))


def goggles(down):
    """Round goggles: on the helmet brow (up) or over the eyes (down)."""
    o = ''
    if down:
        a, b = (EYE_N[0], EYE_N[1] + 1, 15), (EYE_F[0] + 1, EYE_F[1], 12.5)
        o += path(f'M{f(a[0] + 12)},{f(a[1] - 2)} Q{f((a[0] + b[0]) / 2)},{f(a[1] - 6)} {f(b[0] - 10)},{f(b[1] - 2)}',
                  st(P['gogLine'], 5))
        strap = f'M{f(a[0] - 14)},{f(a[1] - 3)} Q{f(-34)},{f(-112)} {f(-50)},{f(-116)}'
    else:
        a, b = (6, -135, 10.5), (37, -138, 9)
        o += path(f'M{f(a[0] + 9)},{f(a[1] - 1)} Q{f((a[0] + b[0]) / 2)},{f(a[1] - 5)} {f(b[0] - 8)},{f(b[1])}', st(P['gogLine'], 4.6))
        strap = f'M{f(a[0] - 10)},{f(a[1])} Q{f(-24)},{f(-132)} {f(-48)},{f(-126)}'
    o = path(strap, st(P['gogLine'], 7)) + path(strap, st(P['gog'], 3.6)) + o
    for (x, y, r) in (b, a):
        o += circ(x, y, r, fl(P['gog'], P['gogLine'], 3.2))
        o += circ(x, y, r * 0.72, f'fill="{P["lens"]}" opacity="{".62" if down else "1"}"')
        o += path(f'M{f(x - r * .45)},{f(y - r * .1)} Q{f(x - r * .4)},{f(y - r * .45)} {f(x - r * .05)},{f(y - r * .5)}',
                  st(P['lensHi'], 2.6 if r > 11 else 2.2))
    return o


def helmet(doc):
    """Round cream pilot helmet over the top of the head, a dusty-teal stripe front-to-back, an ear flap with a buckle."""
    dome = smooth([(-50, -112), (-48, -134), (-30, -153), (-4, -159), (26, -157), (48, -147), (60, -130), (56, -124),
                   (40, -127), (18, -125), (-8, -121), (-30, -116)])
    hi = ell(-30, -140, 12, 5, f'fill="{P["capHi"]}" opacity=".95" transform="rotate(-40 -30 -140)"')
    stripe = (path('M-44,-120 Q-22,-160 22,-163 Q46,-160 58,-134', st(P['stripeLine'], 13)) +
              path('M-44,-120 Q-22,-160 22,-163 Q46,-160 58,-134', st(P['stripe'], 8.6)) +
              path('M-40,-126 Q-20,-158 18,-161', st(P['finHi'], 2.4) + ' opacity=".8"'))
    o = doc.solid(dome, P['cap'], P['capSh'], P['capLine'], dx=-5, dy=-6, w=3.6, hi=hi, inner=stripe)
    # brow rim
    o += path('M-46,-116 Q-8,-124 22,-127 Q44,-129 58,-128', st(P['capSh'], 2.6))
    # ear flap on the near side (over the back of the cheek) with a buckle
    flap = smooth([(-52, -120), (-36, -122), (-30, -108), (-34, -96), (-44, -92), (-52, -102)])
    o += doc.solid(flap, P['cap'], P['capSh'], P['capLine'], dx=-3, dy=-4, w=3.4)
    o += path('M-47,-114 Q-38,-108 -40,-98', st(P['capSh'], 2.2) + ' stroke-dasharray="3 4"')
    o += circ(-40, -97, 3, fl(P['gog'], P['gogLine'], 2))
    return o


def head(doc, eyes='open', mth='smile', look=(0, 0), gog_down=False, tilt=0, sweep=0):
    hx, hy, rx, ry = HEAD
    o = ''
    # helmet ear holes (back halves) + ears (drawn first: the head / helmet overlap their base)
    o += ear_hole(EAR_F[0], EAR_F[1], EAR_F[2], EAR_F[4], False) + ear(doc, EAR_F, True, sweep * .8)
    o += ear_hole(EAR_N[0], EAR_N[1], EAR_N[2], EAR_N[4], False) + ear(doc, EAR_N, False, sweep)
    hi = ell(-26, -112, 12, 7, f'fill="{P["furHi"]}" opacity=".9" transform="rotate(-30 -26 -112)"')
    hd = smooth([(-46, -104), (-40, -130), (-10, -150), (26, -148), (52, -130), (60, -104), (54, -80), (34, -62),
                 (6, -57), (-24, -64), (-42, -80)])
    o += doc.solid(hd, P['fur'], P['furSh'], P['furLine'], dx=-7, dy=-7, hi=hi)
    # cheek puffs around the mouth + nose
    mx, my = NOSE[0] - 1, NOSE[1] + 7
    o += ell(mx - 6.5, my - .5, 8.5, 6.5, f'fill="{P["furHi"]}"') + ell(mx + 6, my - 1, 7.5, 6, f'fill="{P["furHi"]}"')
    o += mouth(mth)
    nose = f'M{f(NOSE[0] - 5.5)},{f(NOSE[1] - 2.5)} Q{f(NOSE[0])},{f(NOSE[1] - 5)} {f(NOSE[0] + 5.5)},{f(NOSE[1] - 2.5)} ' \
           f'Q{f(NOSE[0] + 4)},{f(NOSE[1] + 2.5)} {f(NOSE[0])},{f(NOSE[1] + 3)} Q{f(NOSE[0] - 4)},{f(NOSE[1] + 2.5)} {f(NOSE[0] - 5.5)},{f(NOSE[1] - 2.5)} Z'
    o += path(nose, fl(P['nose'], P['noseLine'], 1.8)) + ell(NOSE[0] - 1.8, NOSE[1] - 2.2, 2, 1, 'fill="#FFFFFF" opacity=".7"')
    # whiskers (far cheek, soft)
    o += path(f'M{f(mx + 13)},{f(my - 4)} L{f(mx + 24)},{f(my - 8)} M{f(mx + 13)},{f(my)} L{f(mx + 24)},{f(my + 1)}',
              st(P['furLine'], 1.4) + ' opacity=".55"')
    # rosy cheeks
    o += ell(-14, -86, 9, 6, f'fill="{P["cheek"]}" opacity=".8"')
    o += ell(55, -92, 4.5, 4.5, f'fill="{P["cheek"]}" opacity=".7"')
    # eyes
    o += eye(*EYE_N, mode=eyes, look=look)
    o += eye(*EYE_F, mode=eyes, look=(look[0] * .8, look[1] * .8), side=1)
    o += helmet(doc)
    # front lips of the ear holes over the ear bases
    o += ear_hole(EAR_F[0], EAR_F[1], EAR_F[2], EAR_F[4], True) + ear_hole(EAR_N[0], EAR_N[1], EAR_N[2], EAR_N[4], True)
    o += goggles(gog_down)
    nx, ny = NECK
    tr = f'translate({nx} {ny}) ' + (f'rotate({tilt}) ' if tilt else '') + f'scale({HEAD_S}) translate({-nx} {-ny})'
    return g(o, tr)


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
    o = ell(x, y, r, r * 0.9, fl(col, P['furLine']) + f' transform="rotate({ang} {f(x)} {f(y)})"')
    for k in (-1, 0, 1):   # little toe marks
        a = math.radians(ang + k * 32)
        sx, sy = x + math.cos(a - math.pi / 2) * r * 0.62, y + math.sin(a - math.pi / 2) * r * 0.62
        o += circ(sx, sy, 1.5, f'fill="{P["furLine"]}" opacity=".45"')
    return o


#  arm spec: (paw x, paw y, ctrl x, ctrl y, paw angle (deg, toes direction measured from up), motion lines?)
ARMS = {
    'rim':    {'n': (-42, -21, -52, -36, -10), 'f': (50, -22, 56, -40, 10)},
    'happy':  {'n': (-52, -32, -50, -40, -40), 'f': (60, -34, 54, -44, 40)},
    'cheer':  {'n': (-54, -128, -60, -86, -15), 'f': (66, -130, 70, -88, 15)},
    'think':  {'n': (18, -64, -16, -16, 30), 'f': (50, -22, 56, -40, 10)},
    'oops':   {'n': (-42, -21, -52, -36, -10), 'f': (72, -100, 70, -64, 25)},
    'wave':   {'n': (-42, -21, -52, -36, -10), 'f': (60, -118, 72, -80, 20, True)},
    'giggle': {'n': (22, -66, -18, -14, 40), 'f': (50, -22, 56, -40, 10)},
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
    col = P['fur'] if front else P['furSh']
    o = limb(sh, (x, y), (cx, cy), 19, col, P['furLine'])
    o += paw(x, y, 11, ang, col)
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
    o += head(doc, eyes, mth, look, gd, tilt, sweep=-16 if blown else 0)
    o += arm(doc, SH_N, A['n'], True)           # near arm in front
    return o


def ride_svg(pose):
    doc = Doc('b')
    body = g(upper_body(doc, pose), f'translate({WAIST[0]} {WAIST[1]})')
    return svg(200, 200, body, ''.join(doc.defs))


def leg(doc, hip, foot, toe_ang=0, front=True):
    """chunky bunny leg + a long foot pointing right (toes forward), pink sole pads hint."""
    col = P['fur'] if front else P['furSh']
    o = limb(hip, (foot[0], foot[1] - 8), ((hip[0] + foot[0]) / 2, (hip[1] + foot[1]) / 2), 24, col, P['furLine'])
    fd = ell_d(foot[0] + 9, foot[1], 22, 10, toe_ang)
    o += path(fd, fl(col, P['furLine']))
    for k in (0, 1, 2):
        tx, ty = rot(foot[0] + 22 + 0 * k, foot[1] - 4 + k * 4, toe_ang, foot[0] + 9, foot[1])
        o += circ(tx, ty, 1.4, f'fill="{P["furLine"]}" opacity=".4"')
    return o


def tail_puff(doc, x, y):
    d = smooth([(x - 16, y), (x - 12, y - 12), (x, y - 16), (x + 12, y - 12), (x + 15, y), (x + 10, y + 12), (x, y + 15),
                (x - 12, y + 11)])
    return doc.solid(d, P['tail'], P['tailSh'], P['tailLine'], dx=-4, dy=-4, w=3.4,
                     hi=ell(x - 5, y - 6, 5, 3.4, f'fill="#F2E0C6" opacity=".9"'))


def stand_body(doc, pose, held_back=''):
    """Full body in local coords (waist (0,0), feet bottom at y +90)."""
    tail = tail_puff(doc, -46, 34)
    if pose == 'dance':
        legs_b = leg(doc, (-20, 46), (-26, 80), 0, front=False)
        legs_f = leg(doc, (24, 46), (42, 60), -28, front=True)
        ub = upper_body(doc, 'cheer', full=True, arms_override={'n': (-62, -122, -66, -80, -25), 'f': (70, -92, 70, -62, 30)})
        return g(held_back + tail + legs_b + legs_f + ub, 'rotate(-6 0 90)')
    legs = leg(doc, (-20, 46), (-26, 80), 0, front=False) + leg(doc, (24, 48), (20, 80), 0, front=True)
    if pose == 'title':
        ub = upper_body(doc, 'wave', full=True, arms_override={'n': (-56, -26, -54, -44, -70)})
        return held_back + tail + legs + ub
    return tail + legs + upper_body(doc, 'idle', full=True, arms_override={'n': (-46, 6, -54, -18, -10), 'f': (50, 4, 58, -18, 10)})


def stand_svg(pose):
    doc = Doc('s')
    held = ''
    if pose == 'title':
        # the tin rocket standing behind-left of Bibo (local coords), nozzle on the ground
        k = 0.9
        held = g(rocket_back_inner(doc) + rocket_front_inner(doc),
                 f'translate(-92 90) scale({k}) translate(-80 -276)')
    body = stand_body(doc, pose, held)
    return svg(300, 300, g(body, f'translate({STAND_WAIST[0]} {STAND_WAIST[1]})'), ''.join(doc.defs))


# ======================================================================= ROCKET (0 0 160 280, nozzle (80,276))
# one tin hull from the cockpit rim down to the nozzle (a fat teardrop)
HULL = smooth([(32, 146), (27, 170), (36, 206), (52, 240), (66, 257), (80, 260), (94, 257), (108, 240), (124, 206),
               (133, 170), (128, 146), (110, 154), (80, 157), (50, 154)])
# the swept-back nose cone rising behind the seat (back-left), with the carrot-leaf tuft at its tip
CONE = smooth([(30, 152), (16, 128), (12, 104), (17, 84), (26, 76), (38, 86), (52, 108), (64, 130), (72, 152)])
CONE_TIP = (24, 74)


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
    # riveted bands (follow the hull's curvature)
    o += path('M24,176 Q80,192 136,176', st(P['tinLine'], 10)) + path('M24,176 Q80,192 136,176', st(P['band'], 6.4))
    o += rivets(178.5, 34, 126, 7, 6.5)
    o += path('M40,226 Q80,238 120,226', st(P['tinLine'], 9)) + path('M40,226 Q80,238 120,226', st(P['band'], 5.6))
    o += rivets(228, 50, 110, 5, 5)
    # porthole
    o += circ(84, 204, 12.5, fl(P['band'], P['tinLine'], 3.2))
    o += circ(84, 204, 8.2, fl(P['glass'], P['glassLine'], 2))
    o += path('M79,201 Q80,197 85,197', st('#FFFFFF', 2.4))
    for a in range(0, 360, 60):
        x, y = 84 + 10.4 * math.cos(math.radians(a + 30)), 204 + 10.4 * math.sin(math.radians(a + 30))
        o += circ(x, y, 1.2, f'fill="{P["rivet"]}"')
    # a soft vertical highlight on the left of the hull
    o += path('M40,160 Q38,196 54,228', st(P['tinHi'], 7) + ' opacity=".9"')
    return o


def fin_d(base_top, base_bot, tip, tip2):
    return smooth([base_top, ((base_top[0] + tip[0]) / 2 + (8 if tip[0] < 80 else -8), (base_top[1] + tip[1]) / 2 - 4),
                   tip, tip2, base_bot])


def fins_back(doc):
    o = ''
    for side in (-1, 1):
        bt, bb = (80 + side * 38, 204), (80 + side * 22, 248)
        tip, tip2 = (80 + side * 66, 262), (80 + side * 58, 274)
        d = fin_d(bt, bb, tip, tip2)
        o += doc.solid(d, P['fin'], P['finSh'], P['finLine'], dx=-3 * side if side < 0 else -2, dy=-3, w=3.6,
                       hi=path(f'M{f(80 + side * 44)},{f(214)} Q{f(80 + side * 54)},{f(236)} {f(80 + side * 60)},{f(258)}',
                               st(P['finHi'], 3) + ' opacity=".8"'))
    return o


def fin_front(doc):
    d = smooth([(80, 232), (86, 246), (87, 266), (80, 276), (73, 266), (74, 246)])
    return doc.solid(d, P['fin'], P['finSh'], P['finLine'], dx=-2, dy=-2, w=3.4,
                     hi=path('M78,240 L77,262', st(P['finHi'], 2.4)))


def leaf_tuft(doc, x, y):
    o = ''
    for (ang, L, w) in ((-38, 20, 7), (30, 18, 6.5), (-4, 25, 8)):
        d = smooth([(0, 2), (-w, -L * .4), (-w * .55, -L * .8), (0, -L), (w * .55, -L * .8), (w, -L * .4)])
        o += g(doc.solid(d, P['leaf'], P['leafSh'], P['leafLine'], dx=-2, dy=-2, w=2.8,
                         inner=path(f'M0,0 L0,{f(-L * .75)}', st(P['leafSh'], 1.6))), f'translate({f(x)} {f(y)}) rotate({ang})')
    return o


def rocket_back_inner(doc):
    o = ''
    o += fins_back(doc)
    # nozzle
    o += path('M64,252 L96,252 L93,276 L67,276 Z', fl(P['noz'], P['nozLine'], 3.4))
    o += path('M67,262 L93,262', st('#A8987F', 2.4))
    # nose cone behind the seat + carrot-leaf tuft
    o += leaf_tuft(doc, CONE_TIP[0] + 1, CONE_TIP[1] + 3)
    o += doc.solid(CONE, P['tin'], P['tinSh'], P['tinLine'], dx=-5, dy=-4, w=3.8,
                   hi=path('M20,128 Q14,104 22,86', st(P['tinHi'], 4.4)),
                   inner=path('M10,112 Q30,100 52,114', st(P['tinLine'], 7.6)) + path('M10,112 Q30,100 52,114', st(P['band'], 4)))
    o += rivets(107, 16, 46, 4, -3.5)
    # hull
    o += doc.solid(HULL, P['tin'], P['tinSh'], P['tinLine'], dx=-9, dy=-5, w=3.8, inner=hull_details())
    o += fin_front(doc)
    # the dark open cockpit inside + its back rim edge
    cx, cy, rx, ry = ROCKET['cockpit']
    o += ell(cx, cy, rx + 2, ry + 2, fl(P['tin'], P['tinLine'], 3.6))
    o += ell(cx, cy + 1, rx - 3, ry - 2, f'fill="{P["pit"]}"')
    o += ell(cx + 6, cy + 3, rx - 14, ry - 5, f'fill="{P["pitSh"]}"')
    return o


def rocket_front_inner(doc, windshield=True):
    """Only what sits IN FRONT of Bibo: the hull below the rim (+ the front fin) + the rim's front lip + the windshield."""
    o = doc.solid(HULL, P['tin'], P['tinSh'], P['tinLine'], dx=-9, dy=-5, w=3.8, inner=hull_details())
    o += fin_front(doc)
    cx, cy, rx, ry = ROCKET['cockpit']
    lip = (f'M{f(cx - rx - 2)},{f(cy)} C{f(cx - rx - 2)},{f(cy + ry + 4)} {f(cx + rx + 2)},{f(cy + ry + 4)} {f(cx + rx + 2)},{f(cy)} '
           f'C{f(cx + rx - 2)},{f(cy + ry + 8)} {f(cx - rx + 2)},{f(cy + ry + 8)} {f(cx - rx - 2)},{f(cy)} Z')
    o += path(lip, fl(P['band'], P['tinLine'], 3))
    o += rivets(cy + ry + 2.6, cx - rx + 6, cx + rx - 6, 6, 1.6)
    if windshield:
        # curved windshield rising from the front-right of the rim, in a thin tin frame
        ws = smooth([(96, 156), (120, 152), (134, 138), (140, 118), (136, 108), (124, 116), (108, 130), (98, 144)])
        o += path(ws, f'fill="{P["glass"]}" fill-opacity=".7" stroke="{P["tinLine"]}" stroke-width="3.6" stroke-linejoin="round"')
        o += path('M100,153 Q124,146 136,112', st(P['band'], 2.2) + ' opacity=".9"')
        o += path('M112,138 Q121,129 128,118', st('#FFFFFF', 3.2) + ' opacity=".9"')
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


# ======================================================================= PIGEON (0 0 160 140, feet (80,136), facing LEFT)
def pigeon_svg(call):
    doc = Doc('t' if call else 'u')
    o = ''
    # coral-beige feet gripping the roof edge
    for x in (72, 90):
        o += path(f'M{x},116 L{x - 1},133', st(P['pgFootLine'], 7.4)) + path(f'M{x},116 L{x - 1},133', st(P['pgFoot'], 3.6))
        o += path(f'M{x - 10},136 L{x + 5},136 M{x - 1},133 L{x - 8},136', st(P['pgFootLine'], 6)) + \
            path(f'M{x - 10},136 L{x + 5},136 M{x - 1},133 L{x - 8},136', st(P['pgFoot'], 2.6))
    # tail (right, down) with a dark band
    tail = smooth([(108, 98), (132, 112), (148, 124), (146, 132), (128, 128), (104, 114)])
    o += doc.solid(tail, P['pgTail'], P['pgLine'], P['pgLine'], dx=-1, dy=-2, w=3.4,
                   inner=path('M136,116 Q142,124 138,132', st(P['pgBar'], 6)))
    # body (puffed chest when calling)
    if call:
        body = smooth([(44, 78), (52, 52), (84, 40), (114, 52), (124, 80), (116, 106), (96, 122), (70, 122), (48, 104)])
    else:
        body = smooth([(54, 74), (64, 52), (88, 44), (114, 54), (124, 80), (116, 106), (96, 122), (72, 122), (56, 104)])
    belly = ell(74 if not call else 70, 104, 24 if not call else 28, 16, f'fill="{P["pgBelly"]}"')
    sheen = ell(64 if not call else 58, 70, 15 if not call else 20, 13 if not call else 17, f'fill="{P["pgNeck"]}" opacity=".95"')
    hi = ell(84, 56, 12, 5, f'fill="{P["pgHi"]}" opacity=".9" transform="rotate(-20 84 56)"')
    o += doc.solid(body, P['pg'], P['pgSh'], P['pgLine'], dx=-5, dy=-5, w=3.6, hi=hi, inner=sheen + belly)
    # folded wing with two dark bars
    wing = smooth([(86, 68), (110, 64), (124, 86), (116, 108), (94, 100)])
    o += doc.solid(wing, P['pgWing'], P['pgSh'], P['pgLine'], dx=-2, dy=-2, w=3.0,
                   inner=path('M98,80 Q108,84 114,94', st(P['pgBar'], 4.4)) + path('M100,92 Q108,96 112,104', st(P['pgBar'], 4.4)))
    # head (tilts up when calling)
    h = ''
    hd = smooth([(40, 48), (44, 30), (60, 20), (78, 22), (86, 36), (82, 54), (66, 62), (48, 60)])
    h += doc.solid(hd, P['pg'], P['pgSh'], P['pgLine'], dx=-4, dy=-4, w=3.6,
                   hi=ell(58, 27, 9, 4, f'fill="{P["pgHi"]}" opacity=".9" transform="rotate(-20 58 27)"'))
    # eye
    h += circ(60, 37, 8, fl(P['pgRing'], '#B8AC9A', 2))
    if call:
        h += path('M54,38 Q60,31 66,38', st(P['eye'], 3.4))
    else:
        h += ell(59.5, 37, 5, 5.6, f'fill="{P["eye"]}"') + circ(58, 35, 2, 'fill="#FFFFFF"') + circ(61.4, 39, .9, 'fill="#FFFFFF"')
    h += ell(72, 48, 5, 3.4, f'fill="{P["cheek"]}" opacity=".6"')
    # short beak to the LEFT with a pale cere
    if call:
        h += path(smooth([(44, 36), (30, 34), (22, 37), (32, 40), (44, 41)]), fl(P['pgBeak'], P['pgBeakLine'], 2.6))
        h += path(smooth([(44, 44), (32, 46), (24, 50), (34, 50), (44, 48)]), fl(P['pgBeak'], P['pgBeakLine'], 2.6))
        h += path('M44,41 L30,43 L44,45 Z', f'fill="{P["mouth"]}"')
    else:
        h += path(smooth([(44, 36), (30, 37), (22, 42), (30, 45), (44, 45)]), fl(P['pgBeak'], P['pgBeakLine'], 2.6))
        h += path('M42,41.5 L28,42', st(P['pgBeakLine'], 1.6))
    h += ell(42, 35.5, 4.4, 3, fl(P['pgCere'], '#C9C0B4', 1.4))
    o += g(h, 'rotate(12 70 60)' if call else '')
    if call:   # soft "coo" rings
        o += path('M14,22 q-6,7 0,14 M6,14 q-10,12 0,30', st('#FFFFFF', 3.2) + ' opacity=".95"')
        o += path('M86,70 q4,4 0,8', st(P['pgHi'], 2) + ' opacity=".8"')
    return svg(160, 140, o, ''.join(doc.defs))


# ======================================================================= SQUIRREL (0 0 180 200, hang paw (90,6))
def squirrel_svg(swing):
    doc = Doc('g' if swing else 'h')
    o = ''

    def arm_(p0, p1, c, front=True):
        col = P['sq'] if front else P['sqSh']
        return limb(p0, p1, c, 14, col, P['sqLine'], 3.6) + ell(p1[0], p1[1], 7.5, 6.5, fl(P['sqHi'], P['sqLine'], 3))
    # big fluffy plume tail behind (scalloped outer edge)
    if swing:   # flung out to the left
        tail = smooth([(74, 126), (50, 146), (22, 150), (4, 132), (4, 104), (16, 84), (36, 78), (44, 92), (30, 102),
                       (28, 120), (46, 124), (70, 112)])
        tail_hi = path('M62,128 Q34,142 18,128 Q10,108 22,94', st(P['sqTailHi'], 7) + ' opacity=".85"')
    else:       # curled up behind the back
        tail = smooth([(104, 136), (132, 150), (160, 140), (176, 110), (174, 76), (160, 52), (138, 44), (124, 56), (132, 76),
                       (140, 100), (130, 118), (112, 120)])
        tail_hi = path('M116,132 Q150,140 164,110 Q168,80 152,62', st(P['sqTailHi'], 7) + ' opacity=".85"')
    o += doc.solid(tail, P['sqTail'], P['sqSh'], P['sqLine'], dx=-6, dy=-6, w=3.6, hi=tail_hi)
    # legs + long feet
    if swing:
        o += limb((82, 128), (62, 132), (66, 148), 15, P['sqSh'], P['sqLine'], 3.6)
        o += limb((102, 128), (124, 126), (122, 148), 15, P['sq'], P['sqLine'], 3.6)
        o += ell(58, 130, 10, 6.5, fl(P['sqHi'], P['sqLine'], 3)) + ell(128, 124, 10, 6.5, fl(P['sqHi'], P['sqLine'], 3))
    else:
        o += limb((80, 132), (76, 176), (72, 156), 15, P['sqSh'], P['sqLine'], 3.6)
        o += limb((102, 132), (106, 178), (110, 156), 15, P['sq'], P['sqLine'], 3.6)
        o += ell(72, 182, 11, 6.5, fl(P['sqHi'], P['sqLine'], 3)) + ell(110, 184, 11, 6.5, fl(P['sqHi'], P['sqLine'], 3))
    # body + cream belly
    body = smooth([(70, 86), (90, 74), (112, 84), (118, 108), (112, 134), (92, 144), (72, 134), (64, 108)])
    o += doc.solid(body, P['sq'], P['sqSh'], P['sqLine'], dx=-5, dy=-5, w=3.6,
                   hi=ell(76, 94, 6, 10, f'fill="{P["sqHi"]}" opacity=".9" transform="rotate(20 76 94)"'),
                   inner=ell(92, 114, 15, 22, f'fill="{P["sqBelly"]}"'))
    # the other arm: hanging down (idle) / flung out (swing)
    if swing:
        o += arm_((72, 92), (18, 66), (40, 68))
    else:
        o += arm_((72, 94), (58, 154), (56, 124))
    # head (shifted left of the hanging arm) with pointy tufted ears
    h = ''
    for (ex, ey, a) in ((68, 34, -20), (106, 32, 18)):
        ed = smooth([(-9, 8), (-8, -6), (-2, -18), (2, -18), (8, -6), (9, 8)])
        h += g(path(ed, fl(P['sq'], P['sqLine'], 3.4)) + path(smooth([(-4, 4), (-3, -6), (0, -12), (3, -6), (4, 4)]),
                                                               f'fill="{P["sqEarIn"]}"') +
               path('M0,-17 L-2,-24 M0,-17 L3,-23', st(P['sqLine'], 2.2)), f'translate({ex} {ey}) rotate({a})')
    hd = smooth([(60, 60), (64, 40), (80, 30), (100, 30), (116, 44), (118, 64), (104, 80), (80, 82), (64, 74)])
    h += doc.solid(hd, P['sq'], P['sqSh'], P['sqLine'], dx=-4, dy=-4, w=3.6,
                   hi=ell(72, 42, 8, 4.5, f'fill="{P["sqHi"]}" opacity=".95" transform="rotate(-25 72 42)"'),
                   inner=ell(90, 69, 20, 13, f'fill="{P["sqBelly"]}"'))
    h += ell(90, 61, 4.2, 3.2, f'fill="{P["sqNose"]}"') + ell(88.6, 60, 1.4, .8, 'fill="#FFFFFF" opacity=".7"')
    if swing:
        h += path('M73,52 Q78,45 83,52 M97,52 Q102,45 107,52', st(P['eye'], 3.4))
        h += path('M83,66 Q90,76 97,66 Z', fl(P['tongue'], P['sqLine'], 2))
    else:
        for x in (78, 102):
            h += ell(x, 51, 6, 6.8, f'fill="{P["eye"]}"')
            h += circ(x - 1.8, 48.6, 2.4, 'fill="#FFFFFF"') + circ(x + 1.8, 53.4, 1, 'fill="#FFFFFF"')
        h += path('M90,64 L90,67 M84,67 Q87,70 90,67 Q93,70 96,67', st(P['sqLine'], 2.2))
    h += ell(70, 66, 5, 3.4, f'fill="{P["cheek"]}" opacity=".8"') + ell(110, 66, 5, 3.4, f'fill="{P["cheek"]}" opacity=".8"')
    o += g(h, 'translate(-14 4) rotate(-6 90 56)')
    # the raised (hanging) arm in front, beside the head: right shoulder up to the paw at (90,6)
    o += arm_((110, 84), (90, 9), (118, 34))
    if swing:   # chatter lines
        o += path('M128,40 q8,8 2,18 M140,32 q12,14 2,30', st('#FFFFFF', 3.2) + ' opacity=".95"')
    return svg(180, 200, o, ''.join(doc.defs))


# ======================================================================= ICON
def icon_svg():
    doc = Doc('i')
    sky = doc.add('linearGradient', '<stop offset="0" stop-color="#A6D3EE"/><stop offset=".6" stop-color="#F4DCC8"/>'
                  '<stop offset="1" stop-color="#F8E8D0"/>', 'x1="0" y1="0" x2="0" y2="1"')
    o = f'<rect width="512" height="512" fill="url(#{sky})"/>'
    o += circ(84, 88, 58, 'fill="#FFF4DC" opacity=".7"') + circ(84, 88, 38, 'fill="#FFEFC6"')
    for (x, y, s) in ((268, 64, 1.0), (470, 300, .7)):
        o += g(ell(0, 0, 44, 18, 'fill="#FFFFFF" opacity=".9"') + circ(-14, -10, 20, 'fill="#FFFFFF" opacity=".9"') +
               circ(14, -14, 24, 'fill="#FFFFFF" opacity=".9"'), f'translate({x} {y}) scale({s})')
    # far hazy skyline: towers, a clock tower, a TV tower
    far = '#BCCAD6'
    o += path('M0,350 L0,300 L28,300 L28,270 L60,270 L60,310 L84,310 L84,250 L96,238 L108,250 L108,312 L140,312 L140,282 '
              'L172,282 L172,320 L200,320 L200,262 L230,262 L230,316 L262,316 L262,290 L300,290 L300,322 L330,322 L330,276 '
              'L352,276 L352,312 L380,312 L380,296 L420,296 L420,326 L452,326 L452,280 L486,280 L486,318 L512,318 L512,350 Z',
              f'fill="{far}"')
    o += path('M398,296 L404,180 L408,180 L414,296 Z', f'fill="{far}"') + circ(406, 196, 10, f'fill="{far}"')
    o += path('M398,170 L414,170 M406,150 L406,180', st(far, 4))
    o += circ(96, 262, 8, 'fill="#E6ECF1"') + path('M96,262 L96,256 M96,262 L100,264', st('#9EAFBF', 1.8))
    for (x, y) in ((36, 280), (46, 280), (112 + 36, 292), (210, 274), (210, 290), (340, 288), (460, 292), (470, 304)):
        o += f'<rect x="{x}" y="{y}" width="5" height="7" fill="#D4DDE6"/>'
    # mid townhouses
    houses = [(-10, 336, 70, '#E3D3BE'), (60, 318, 64, '#D9C7B0'), (124, 342, 58, '#E8DAC6'), (182, 324, 70, '#DCCAB4'),
              (252, 338, 62, '#E6D6C0'), (314, 316, 66, '#D8C6AE'), (380, 334, 64, '#E4D4BE'), (444, 322, 76, '#DACAB4')]
    for (x, y, w, c) in houses:
        o += f'<rect x="{x}" y="{y}" width="{w}" height="{440 - y}" fill="{c}" stroke="#B8A690" stroke-width="3"/>'
        o += path(f'M{x - 4},{y} L{x + w + 4},{y}', st('#B88A78', 5))
        for r in range(2):
            for cc in range(2):
                wx, wy = x + 12 + cc * (w - 34), y + 16 + r * 30
                o += f'<rect x="{wx}" y="{wy}" width="12" height="16" rx="5" fill="#A9C3CE" stroke="#9C8A78" stroke-width="2"/>'
    o += f'<rect x="100" y="296" width="18" height="22" fill="#C9B8A2" stroke="#A8957E" stroke-width="2.5"/>'
    # overhead street wire with bunting (top left)
    o += path('M-10,150 Q90,196 210,150', st('#7C756B', 2.6))
    for i, t in enumerate((.18, .34, .5, .66, .82)):
        x = -10 + 220 * t
        y = 150 + 46 * 4 * t * (1 - t) * .5 + 2
        c = '#7FA8A2' if i % 2 else '#F3E6CC'
        o += path(f'M{f(x - 9)},{f(y)} L{f(x + 9)},{f(y)} L{f(x)},{f(y + 16)} Z', fl(c, '#8C7A6E', 2))
    # floating rooftop isle, upper right
    ix, iy = 424, 150
    o += path(f'M{ix - 66},{iy + 4} Q{ix - 56},{iy + 56} {ix},{iy + 98} Q{ix + 56},{iy + 56} {ix + 66},{iy + 4} Z',
              fl('#E9DCC8', '#A8957E', 4))
    o += path(f'M{ix + 14},{iy + 14} Q{ix + 44},{iy + 34} {ix + 6},{iy + 88} L{ix},{iy + 98} Q{ix + 56},{iy + 56} {ix + 66},{iy + 4} Z',
              'fill="#CDBFA9"')
    o += path(f'M{ix - 26},{iy + 62} L{ix - 26},{iy + 42} Q{ix - 18},{iy + 32} {ix - 10},{iy + 42} L{ix - 10},{iy + 62} Z',
              fl('#FFE3A6', '#A8957E', 3))
    o += path(f'M{ix - 42},{iy + 30} q-6,30 4,52 M{ix + 36},{iy + 30} q8,26 -2,44', st('#8FAE78', 4.4))
    o += path(f'M{ix - 56},{iy + 22} Q{ix - 4},{iy + 46} {ix + 52},{iy + 22}', st('#8C7A6E', 1.8))
    for k in range(6):
        t = (k + .5) / 6
        bx = ix - 56 + 108 * t
        by = iy + 22 + 24 * 4 * t * (1 - t) * .5 + 3
        o += circ(bx, by, 4, 'fill="#FFE8B0" stroke="#C9A870" stroke-width="1.4"')
    o += ell(ix, iy + 6, 72, 24, fl('#B88A78', '#7E5A4E', 4))
    o += ell(ix, iy, 68, 21, fl('#CFC6B8', '#9C9286', 3))
    o += ell(ix, iy - 1, 42, 13, fl('#EFE2C6', '#9C8763', 3))
    o += ell(ix, iy - 1, 27, 7.5, 'fill="none" stroke="#CDB68E" stroke-width="4"')
    o += ell(ix, iy - 1, 54, 17, 'fill="none" stroke="#FFFFFF" stroke-width="4" stroke-dasharray="10 9" opacity=".95"')
    o += f'<rect x="{ix + 44}" y="{iy - 26}" width="12" height="22" fill="#C9A08A" stroke="#7E5A4E" stroke-width="2.6"/>'
    o += circ(ix - 52, iy - 6, 8, fl('#8FAE78', '#5E7A52', 2.4)) + path(f'M{ix - 58},{iy - 2} L{ix - 46},{iy - 2} L{ix - 48},{iy + 6} L{ix - 56},{iy + 6} Z', fl('#C9A08A', '#7E5A4E', 2))
    # street foreground: shop fronts with awnings
    shops = [(-6, 112, '#EFE2CC', '#7FA8A2'), (106, 104, '#E8D6BE', '#C79A6B'), (210, 108, '#EFE2CC', '#9DB78A'),
             (318, 96, '#E6D2BA', '#7FA8A2'), (414, 104, '#EFE2CC', '#C79A6B')]
    for (x, w, wall, aw) in shops:
        o += f'<rect x="{x}" y="420" width="{w}" height="70" fill="{wall}" stroke="#A8957E" stroke-width="3.4"/>'
        o += f'<rect x="{x + 14}" y="452" width="{w - 50}" height="38" rx="4" fill="#BFD6DC" stroke="#8C7A6E" stroke-width="2.6"/>'
        o += f'<rect x="{x + w - 30}" y="448" width="18" height="42" rx="3" fill="#B88A78" stroke="#7E5A4E" stroke-width="2.6"/>'
        n = 5
        sw = (w + 8) / n
        for i in range(n):
            c = aw if i % 2 == 0 else '#F7EEDF'
            sx = x - 4 + i * sw
            o += path(f'M{f(sx)},420 L{f(sx + sw)},420 L{f(sx + sw)},438 Q{f(sx + sw / 2)},446 {f(sx)},438 Z',
                      f'fill="{c}" stroke="#8C7A6E" stroke-width="2.4" stroke-linejoin="round"')
    o += f'<rect x="0" y="488" width="512" height="24" fill="#CFC6B8"/>' + path('M0,489 L512,489', st('#A8A096', 3))
    o += path('M300,488 L300,392', st('#6E6A64', 7)) + path('M300,392 Q300,378 312,378', st('#6E6A64', 6))
    o += ell(316, 384, 10, 7, 'fill="#FFF0C8" stroke="#6E6A64" stroke-width="3"')
    # sparkly dotted trail from the lower left up to the nozzle
    rx, ry, rr = 136, 446, 30
    for (x, y) in ((-2, 506), (24, 490), (52, 476), (82, 464)):
        o += circ(x, y, 11, 'fill="#FFF1C4" opacity=".6"') + circ(x, y, 6, 'fill="#FFF8E2"')
    for (x, y, s) in ((40, 462, 9), (92, 440, 8), (12, 482, 7)):
        o += sparkle(x, y, s, '#FFFFFF')
    o += path(f'M{ix - 100},{iy + 6} Q{ix - 76},{iy - 34} {ix - 40},{iy - 26}', 'fill="none" stroke="#FFFFFF" stroke-width="6" '
              'stroke-linecap="round" stroke-dasharray="0.1 18" opacity=".9"')
    for (dx, dy, r) in ((-4, 18, 16), (-20, 40, 13), (-40, 58, 10)):
        x, y = rot(rx + dx, ry + dy, rr, rx, ry)
        o += circ(x, y, r, 'fill="#FFF6E6" opacity=".92"')
    k = 1.14
    fl_ = g(flame_inner(doc, 30, 0, 0.9), f'translate({ROCKET["nozzle"][0] - 30} {ROCKET["nozzle"][1] - 6})')
    bib = g(upper_body(doc, 'icon'), f'translate({ROCKET["seat"][0]} {ROCKET["seat"][1]}) scale({BIBO_SCALE})')
    inner = fl_ + rocket_back_inner(doc) + bib + rocket_front_inner(doc)
    o += g(inner, f'translate({rx} {ry}) rotate({rr}) scale({k}) translate({-ROCKET["nozzle"][0]} {-ROCKET["nozzle"][1]})')
    for (x, y, s) in ((490, 60, 12), (340, 60, 9), (40, 226, 8), (380, 250, 8)):
        o += sparkle(x, y, s, '#FFFFFF', .95)
    return svg(512, 512, o, ''.join(doc.defs))


# ======================================================================= main
FRAMES = ['idle', 'blink', 'talk', 'happy', 'cheer', 'think', 'oops', 'wave', 'giggle', 'look']
# measured with node tools/bibo_sheet.js (union of the ride-frame bboxes, a few px of slack)
RIDE_BOX = [26, 2, 178, 196]
STAND_BOX = [84, 14, 230, 292]
NOSE_Y = 2          # top of the rocket incl. seated Bibo's ear tips (rocket coords)
BODY_TOP = 50       # the rocket's own top (the nose-cone leaf tuft)


def main():
    for pose in FRAMES:
        write(f'characters/bibo_ride_{pose}.svg', ride_svg(pose))
    for pose in ('stand', 'dance', 'title'):
        write(f'characters/bibo_{pose}.svg', stand_svg(pose))
    write('characters/rocket_back.svg', rocket_back_svg())
    write('characters/rocket_front.svg', rocket_front_svg())
    write('characters/flame.svg', flame_svg())
    write('characters/pigeon.svg', pigeon_svg(False))
    write('characters/pigeon_call.svg', pigeon_svg(True))
    write('characters/squirrel.svg', squirrel_svg(False))
    write('characters/squirrel_swing.svg', squirrel_svg(True))
    write('icon.svg', icon_svg())

    R = ROCKET
    hx, hy = head_pt(HEAD[0], HEAD[1])
    tx, ty = head_pt(*HELMET_TOP)
    hd = [round(WAIST[0] + hx), round(WAIST[1] + hy)]
    ht = [round(WAIST[0] + tx), round(WAIST[1] + ty)]
    js = ("/* Bibo's City Rocket - BC.BIBO_POINTS + BC.ROCKET_POINTS (written by tools/art_bibo.py; do not edit by hand).\n"
          " * BIBO_POINTS: points in Bibo's frames.\n"
          " *   waist    anchor of the 200x200 ride frames (characters/bibo_ride_*.svg) = where it goes on ROCKET_POINTS.seat\n"
          " *   box      hit box [x0, y0, x1, y1] of the ride frames (ear tips to the rim, scarf to the windshield side)\n"
          " *   head     head centre in the ride frames; hatTop = top of the pilot helmet (ride frames)\n"
          " *   stand    the 300x300 standing frames (bibo_stand / bibo_dance / bibo_title): feet anchor + hit box\n"
          " * ROCKET_POINTS: points in the rocket's 160x280 viewBox (rocket_back.svg / rocket_front.svg, nose UP).\n"
          " *   nozzle   anchor = nozzle bottom (the flame's top-centre (30,0) goes here)\n"
          " *   seat     where Bibo's waist anchor sits; draw: back -> Bibo frame -> front, all with the same rotation\n"
          " *   biboScale  draw the 200x200 ride frame at biboScale x the rocket's px scale (s = rocketH / 280):\n"
          f" *            frame px = 200 * s * biboScale = 0.62 * rocketH = layout.biboH; her helmet top is at y {ht[1]}, her ear tips at y {RIDE_BOX[1]}\n"
          " *   nose     top of the whole rocket incl. seated Bibo (her ears); bodyTop = y of the rocket's own top (the nose-cone tuft)\n"
          " *   rim      y of the cockpit rim line; com = centre of mass (rotate about it in flight); w = width incl. fins */\n"
          "(function (BC) {\n  'use strict';\n"
          f"  BC.BIBO_POINTS = {{ waist: [{WAIST[0]}, {WAIST[1]}], box: {RIDE_BOX}, head: {hd}, hatTop: {ht},\n"
          f"    stand: {{ feet: [{FEET[0]}, {FEET[1]}], box: {STAND_BOX} }} }};\n"
          f"  BC.ROCKET_POINTS = {{ nozzle: [{R['nozzle'][0]}, {R['nozzle'][1]}], seat: [{R['seat'][0]}, {R['seat'][1]}], "
          f"nose: [80, {NOSE_Y}], bodyTop: {BODY_TOP}, com: [{R['com'][0]}, {R['com'][1]}],\n"
          f"    rim: {R['rim']}, w: {R['w']}, biboScale: {BIBO_SCALE} }};\n"
          "})(typeof window !== 'undefined' ? (window.BC = window.BC || {}) : (globalThis.BC = globalThis.BC || {}));\n")
    with open(JS_OUT, 'w') as fh:
        fh.write(js)
    print('wrote', len(FRAMES), 'ride frames, 3 stand frames, rocket back/front, flame, pigeon x2, squirrel x2, icon, bibo_points.js')


if __name__ == '__main__':
    main()
