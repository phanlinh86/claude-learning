#!/usr/bin/env python3
"""Character / UI art generator for Mimo's Oasis Tower (character artist A). 100 % original art.

Writes (relative to game/assets/default/):
  characters/mimo_{idle,blink,talk,happy,cheer,think,oops,hold,blow}.svg   0 0 300 400
        Mimo, a round little monkey boy (warm cocoa fur, peach-cream face mask / ears / belly / hands, a long curly
        tail, a pale-straw sun hat with a sage-teal band and a tiny feather, a soft teal-sage vest), 3/4 view facing
        RIGHT (towards the tower). FEET anchor (150, 392) = the bottom of his feet. The body base (tail, feet,
        torso + vest) is the IDENTICAL string in every standing frame; only the head group (rotated around the neck
        pivot HEAD_PIVOT), the face and the two arms change.
          idle · blink · talk (mouth open) · happy (big smile) · cheer (both hands up, eyes-closed smile)
          think (head tilt, eyes up, hand on the chin) · oops ("hmm?" tilt, one brow up, hand at the head, never sad)
          hold (both hands forward-right, tips at ≈ (290, 190))
          blow (= MUNCHING: holds the golden mango in both hands at the mouth, cheeks puffed, eyes closed happy)
  characters/mimo_jump.svg        0 0 300 400   mid-air: both arms reaching up-right (hands ≈ (230, 40)), legs tucked,
                                                tail streaming, hat on; same feet anchor
  characters/mimo_full_wave.svg   0 0 300 400   title pose: the far hand raised high and waving, happy face
  characters/mango.svg            0 0 80 90     a chubby golden mango, stem + one sage leaf, bottom anchor (40, 86)
  characters/bird.svg             0 0 120 100   a little sandy sparrow sitting, facing LEFT, feet (60, 92)
  characters/bird_up.svg          0 0 120 100   the sparrow with both wings up mid-flap
  characters/flower.svg           0 0 48 48     a desert cactus flower on a round cactus pad, centre (24, 20), bottom (24, 46)
  characters/camel.svg            0 0 160 140   a round baby camel walking, facing RIGHT, feet (80, 134)
  icon.svg                        0 0 512 512   full bleed: Mimo beside a red/yellow/blue sandstone tower + golden mango,
                                                oasis sky, dunes and a date palm behind

Usage: python3 tools/art_mimo.py [outDir]
Rules (docs/DESIGN.md §3): original, flat cartoon, outline in a darker tone (never black), one-step cel shading + a
soft highlight upper-left, no <text>/fonts/scripts/external refs, no filters. width/height = viewBox.
Deterministic: re-running gives byte-identical files.
"""
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'game', 'assets', 'default')

# ---------------------------------------------------------------- palette (DESIGN.md §3)
P = {
    'fur': '#A9774F', 'furSh': '#8A5E3C', 'line': '#5E3E26', 'furHi': '#C99A70', 'furFar': '#946541', 'furFarSh': '#7A5134',
    'cream': '#F4DCC0', 'creamSh': '#E4C3A0', 'creamLn': '#B98E68', 'creamHi': '#FFF1E0',
    'rose': '#F2A5A0', 'nose': '#6E4630',
    'eye': '#3A2A22', 'iris': '#5A4236', 'white': '#FFFFFF',
    'mouth': '#7A3B33', 'tongue': '#EE8F8C',
    'hat': '#E9CF8E', 'hatSh': '#D5B672', 'hatLn': '#A88545', 'straw': '#C9A85E',
    'band': '#8FBFB0', 'bandLn': '#5F8C7E',
    'feather': '#FBF4E6', 'featherLn': '#B9A27A', 'featherTip': '#8FBFB0',
    'vest': '#9CC5B4', 'vestDk': '#6E9C8C', 'vestHi': '#B9DACB', 'button': '#F4DCC0',
}
LW = 4.5                  # outline width at viewBox 300×400 (≈ 4 px at 256)
FEET = (150, 392)
HEAD_PIVOT = (150, 228)   # head group rotates around the neck
HC = (150, 160)           # head centre (untransformed)
HRX, HRY = 76, 68

_ids = [0]


def uid(p):
    _ids[0] += 1
    return f'{p}{_ids[0]}'


def f(v):
    s = ('%.2f' % v).rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def svg(w, h, body):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">'
            f'{body}</svg>\n')


def write(rel, text):
    p = os.path.join(OUT, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'w') as fh:
        fh.write(text)


def ell(cx, cy, rx, ry, extra='', rot=0):
    t = f' transform="rotate({f(rot)} {f(cx)} {f(cy)})"' if rot else ''
    return f'<ellipse cx="{f(cx)}" cy="{f(cy)}" rx="{f(rx)}" ry="{f(ry)}"{t} {extra}/>'


def circ(cx, cy, r, extra=''):
    return f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}" {extra}/>'


def path(d, extra=''):
    return f'<path d="{d}" {extra}/>'


def stroke(col, w, fill='none'):
    return f'fill="{fill}" stroke="{col}" stroke-width="{f(w)}" stroke-linecap="round" stroke-linejoin="round"'


def smooth_d(pts, close=True):
    """Smooth path through pts (Catmull-Rom → cubic Bézier)."""
    n = len(pts)
    d = f'M{f(pts[0][0])},{f(pts[0][1])}'
    rng = range(n) if close else range(n - 1)
    for i in rng:
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        if not close:
            p0 = pts[max(0, i - 1)]
            p3 = pts[min(n - 1, i + 2)]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += f' C{f(c1[0])},{f(c1[1])} {f(c2[0])},{f(c2[1])} {f(p2[0])},{f(p2[1])}'
    return d + (' Z' if close else '')


def ell_d(cx, cy, rx, ry):
    return (f'M{f(cx - rx)},{f(cy)} a{f(rx)},{f(ry)} 0 1,0 {f(2 * rx)},0 '
            f'a{f(rx)},{f(ry)} 0 1,0 {f(-2 * rx)},0 Z')


def rot(p, a, o=(0, 0)):
    c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
    x, y = p[0] - o[0], p[1] - o[1]
    return (o[0] + x * c - y * s, o[1] + x * s + y * c)


def shade_band(d, shade, sh, op=None):
    """The one-step cel shade: `d` minus `d` shifted by sh (the lower-right crescent), filled with `shade`."""
    mid = uid('m')
    o = f' opacity="{op}"' if op is not None else ''
    return (f'<mask id="{mid}" maskUnits="userSpaceOnUse" x="-200" y="-200" width="1000" height="1000">'
            f'<rect x="-200" y="-200" width="1000" height="1000" fill="#fff"/>'
            f'<path d="{d}" transform="translate({f(sh[0])} {f(sh[1])})" fill="#000"/></mask>'
            f'<path d="{d}" fill="{shade}" mask="url(#{mid})"{o}/>')


def part(d, fill, shade, line, sh=(-6, -7), hi=None, w=LW, inner='', top=''):
    """A filled shape with one-step cel shading (the lower-right band in `shade`), an optional soft highlight
    hi=(cx, cy, rx, ry, rot, colour, opacity), clipped content `inner` (under the shade) and `top` (over the shade),
    then the outline."""
    cid = uid('c')
    s = path(d, f'fill="{fill}"')
    s += f'<clipPath id="{cid}"><path d="{d}"/></clipPath>'
    s += f'<g clip-path="url(#{cid})">{inner}'
    s += shade_band(d, shade, sh)
    if hi:
        cx, cy, rx, ry, r, col, op = hi
        s += ell(cx, cy, rx, ry, f'fill="{col}" opacity="{op}"', r)
    s += top + '</g>'
    if line:
        s += path(d, stroke(line, w))
    return s


def tube(pts, w, base, shade, line):
    """A soft round tube (arm / leg / tail) along a smooth open path: outline, shade, then a lighter core shifted up-left."""
    d = smooth_d(pts, close=False)
    s = path(d, stroke(line, w + 2 * LW))
    s += path(d, stroke(shade, w))
    s += f'<g transform="translate(-1.6 -2)">{path(d, stroke(base, max(2, w - 8)))}</g>'
    return s


def spark(x, y, r, fill='#FFF4C8', line='#E4B544', lw=0.9):
    return path(f'M{f(x)},{f(y - r * 2)} Q{f(x)},{f(y)} {f(x + r * 2)},{f(y)} Q{f(x)},{f(y)} {f(x)},{f(y + r * 2)} '
                f'Q{f(x)},{f(y)} {f(x - r * 2)},{f(y)} Q{f(x)},{f(y)} {f(x)},{f(y - r * 2)} Z',
                f'fill="{fill}" stroke="{line}" stroke-width="{f(lw)}" stroke-linejoin="round"')


# ======================================================================= MIMO: HEAD
EYE_L = (140, 160)     # near eye
EYE_R = (192, 157)     # far eye
NOSE = (184, 186)
MOUTH = (182, 204)


def head_d():
    pts = []
    for k in range(24):
        t = 2 * math.pi * k / 24
        c, s = math.cos(t), math.sin(t)
        bump = max(0.0, s) ** 1.5                 # fuller cheeks in the lower half
        wide = 1 + 0.06 * bump
        ry = HRY * (0.95 if s > 0 else 1.0)
        pts.append((HC[0] + HRX * c * wide, HC[1] + ry * s + 3 * bump))
    return smooth_d(pts)


def mask_shapes(puff=0.0):
    """The peach-cream face mask: two eye lobes + the muzzle (a heart-ish monkey face), facing right."""
    return [ell_d(140, 158, 30, 31), ell_d(191, 155, 27, 29),
            ell_d(176 + puff * 4, 196 + puff * 2, 47 + puff * 12, 31 + puff * 6)]


def ear(cx, cy, r, far=False):
    fill = P['furFar'] if far else P['fur']
    shade = P['furFarSh'] if far else P['furSh']
    d = ell_d(cx, cy, r, r * 1.04)
    s = part(d, fill, shade, P['line'], sh=(-4, -4))
    ir = r * 0.6
    inner = ell_d(cx + (2 if far else -1), cy + 1, ir, ir * 1.08)
    s += part(inner, P['creamSh'] if far else P['cream'], '#D8B28E' if far else P['creamSh'], None, sh=(3, 3))
    s += path(f'M{f(cx - ir * 0.2)},{f(cy - ir * 0.5)} Q{f(cx + ir * 0.45)},{f(cy)} {f(cx - ir * 0.1)},{f(cy + ir * 0.55)}',
              stroke(P['creamLn'], 2.4) + ' opacity="0.7"')
    return s


def eye(cx, cy, kind, look=(0, 0), sc=1.0, far=False):
    rx, ry = 13 * sc * (0.88 if far else 1), 16.5 * sc
    if kind == 'open':
        s = ell(cx, cy, rx, ry, f'fill="{P["eye"]}"')
        s += ell(cx + look[0] * 0.5, cy + 6 + look[1] * 0.3, rx * 0.62, ry * 0.42, f'fill="{P["iris"]}"')
        s += circ(cx - 4 + look[0], cy - 6 + look[1], 5.6 * sc, f'fill="{P["white"]}"')
        s += circ(cx + 4.5 + look[0] * 0.5, cy + 5 + look[1] * 0.5, 2.3 * sc, f'fill="{P["white"]}" opacity="0.9"')
        return s
    if kind == 'happy':   # ^
        return path(f'M{f(cx - 12)},{f(cy + 4)} Q{f(cx)},{f(cy - 12)} {f(cx + 12)},{f(cy + 4)}', stroke(P['eye'], 5.2))
    if kind == 'shut':    # soft closed ‿
        return path(f'M{f(cx - 12)},{f(cy)} Q{f(cx)},{f(cy + 9)} {f(cx + 12)},{f(cy)}', stroke(P['eye'], 4.8))
    if kind == 'squeeze':  # tight happy (munching)
        return path(f'M{f(cx - 12)},{f(cy + 3)} Q{f(cx)},{f(cy - 9)} {f(cx + 12)},{f(cy + 3)}', stroke(P['eye'], 5.4))
    return ''


def mouth_open(w, dep, tongue=True, y0=None):
    mx, my = MOUTH
    y0 = my - 4 if y0 is None else y0
    mo = (f'M{f(mx - w)},{f(y0)} Q{f(mx)},{f(y0 + 5)} {f(mx + w)},{f(y0 - 2)} '
          f'Q{f(mx + w - 2)},{f(y0 + dep)} {f(mx)},{f(y0 + dep)} Q{f(mx - w + 2)},{f(y0 + dep)} {f(mx - w)},{f(y0)} Z')
    s = path(mo, f'fill="{P["mouth"]}"')
    if tongue:
        cid = uid('c')
        s += f'<clipPath id="{cid}"><path d="{mo}"/></clipPath>'
        s += f'<g clip-path="url(#{cid})">' + ell(mx + 2, y0 + dep - 1, w * 0.6, dep * 0.38, f'fill="{P["tongue"]}"') + '</g>'
    s += path(mo, stroke(P['line'], 3.2))
    return s


def face(mood):
    s = ''
    kinds = {'blink': 'shut', 'cheer': 'happy', 'blow': 'squeeze'}
    k = kinds.get(mood, 'open')
    look = {'think': (3, -6), 'hold': (4, 0), 'jump': (3, -6), 'oops': (1, -2)}.get(mood, (0, 0))
    sc = 1.08 if mood in ('jump', 'oops') else 1.0
    s += eye(*EYE_L, k, look, sc)
    s += eye(*EYE_R, k, look, sc, far=True)
    # brows (only for the curious moods)
    if mood == 'oops':
        s += path('M178,128 Q192,118 206,126', stroke(P['line'], 4.2))
        s += path('M126,136 Q140,133 152,137', stroke(P['line'], 4))
    elif mood == 'think':
        s += path('M126,133 Q140,126 153,131', stroke(P['line'], 3.8))
        s += path('M178,129 Q192,122 205,128', stroke(P['line'], 3.8))
    # nose: a little rounded cocoa nose with two tiny nostrils and a highlight
    nx, ny = NOSE
    s += ell(nx, ny, 9.5, 6.4, f'fill="{P["nose"]}" stroke="{P["line"]}" stroke-width="2.2"')
    s += ell(nx - 3, ny - 2.4, 3.2, 1.6, 'fill="#FFFFFF" opacity="0.55"')
    s += circ(nx - 3.6, ny + 2, 1.3, f'fill="{P["line"]}"') + circ(nx + 3.6, ny + 2, 1.3, f'fill="{P["line"]}"')
    mx, my = MOUTH
    ln, lw = P['line'], 3.6
    if mood in ('idle', 'blink', 'hold'):
        s += path(f'M{f(mx - 16)},{f(my - 3)} Q{f(mx - 1)},{f(my + 11)} {f(mx + 15)},{f(my - 5)}', stroke(ln, lw))
        s += path(f'M{f(mx - 18)},{f(my - 6)} Q{f(mx - 17)},{f(my - 2)} {f(mx - 14)},{f(my)}', stroke(ln, 2.6))
    elif mood == 'talk':
        s += mouth_open(12, 20)
    elif mood in ('happy', 'cheer', 'full_wave'):
        s += mouth_open(19, 24)
    elif mood == 'jump':
        s += mouth_open(13, 20)
    elif mood == 'think':
        s += path(f'M{f(mx - 10)},{f(my + 2)} Q{f(mx)},{f(my - 1)} {f(mx + 4)},{f(my + 1)} Q{f(mx + 9)},{f(my + 3)} {f(mx + 14)},{f(my - 3)}',
                  stroke(ln, lw))
    elif mood == 'oops':
        s += ell(mx + 1, my + 3, 6.5, 7.5, f'fill="{P["mouth"]}" stroke="{ln}" stroke-width="3"')
        s += ell(mx + 1, my + 6.5, 3.6, 2.4, f'fill="{P["tongue"]}"')
    elif mood == 'blow':
        s += ell(mx + 2, my + 2, 10, 7, f'fill="{P["mouth"]}" stroke="{ln}" stroke-width="3"')
    return s


def cheeks(mood):
    if mood == 'blow':
        return (ell(122, 194, 18, 12, f'fill="{P["rose"]}" opacity="0.95"') +
                ell(224, 190, 13, 11, f'fill="{P["rose"]}" opacity="0.95"'))
    big = mood in ('cheer', 'happy', 'full_wave', 'jump')
    return (ell(124, 192, 14 if big else 12.5, 8.5 if big else 7.5, f'fill="{P["rose"]}" opacity="0.9"') +
            ell(219, 187, 10.5 if big else 9.5, 7.5 if big else 6.8, f'fill="{P["rose"]}" opacity="0.9"'))


def hat():
    """Pale-straw sun hat on top of the head, a sage-teal band and a tiny feather tucked in at the back."""
    s = ''
    cx, by = 146, 98
    s += f'<g transform="rotate(-6 {cx} {by})">'
    # feather (behind the crown, sticking up-back)
    fd = smooth_d([(116, 88), (100, 70), (92, 48), (96, 40), (108, 56), (122, 82)])
    s += part(fd, P['feather'], '#EDE0C8', P['featherLn'], sh=(-2, -2), w=2.6,
              inner=ell(95, 44, 8, 10, f'fill="{P["featherTip"]}"', -30))
    s += path('M118,86 Q104,66 96,44', stroke(P['featherLn'], 1.8))
    # brim with straw weave ticks
    brim = ell_d(cx, by, 74, 16)
    ticks = ''.join(path(f'M{f(cx + 0.6 * math.cos(math.radians(a)) * 74)},{f(by + 0.6 * math.sin(math.radians(a)) * 16)} '
                         f'L{f(cx + 0.84 * math.cos(math.radians(a)) * 74)},{f(by + 0.84 * math.sin(math.radians(a)) * 16)}',
                         stroke(P['straw'], 1.8)) for a in range(0, 360, 22))
    s += part(brim, P['hat'], P['hatSh'], P['hatLn'], sh=(-4, -6), inner=ticks,
              hi=(cx - 40, by - 5, 18, 4, -4, '#FFF3D0', 0.8))
    crown = (f'M{cx - 38},{by + 2} C{cx - 40},{by - 30} {cx - 22},{by - 42} {cx},{by - 42} '
             f'C{cx + 22},{by - 42} {cx + 40},{by - 30} {cx + 38},{by + 2} Q{cx},{by + 10} {cx - 38},{by + 2} Z')
    band = (f'M{cx - 39},{by - 13} Q{cx},{by - 5} {cx + 39},{by - 13} L{cx + 38},{by + 2} Q{cx},{by + 10} {cx - 38},{by + 2} Z')
    weave = ''.join(path(f'M{cx - 36},{y} Q{cx},{y + 6} {cx + 36},{y}', stroke(P['straw'], 1.6)) for y in (by - 32, by - 24))
    s += part(crown, P['hat'], P['hatSh'], P['hatLn'], sh=(-7, -5), hi=(cx - 16, by - 31, 11, 6, -20, '#FFF3D0', 0.75),
              inner=weave + path(band, f'fill="{P["band"]}"') + path(band, stroke(P['bandLn'], 2.2)))
    s += '</g>'
    return s


def head(mood, puff=0.0):
    s = ''
    s += ear(230, 166, 20, far=True)
    s += ear(78, 170, 27)
    hd = head_d()
    cid = uid('c')
    s += path(hd, f'fill="{P["fur"]}"')
    s += f'<clipPath id="{cid}"><path d="{hd}"/></clipPath><g clip-path="url(#{cid})">'
    s += shade_band(hd, P['furSh'], (-9, -9))
    s += ell(112, 118, 26, 14, f'fill="{P["furHi"]}" opacity="0.7"', -28)
    # face mask: a slightly darker rim (the union outline), the fills, then its own soft shade and highlight
    ms = mask_shapes(puff)
    s += ''.join(path(d, f'fill="{P["creamLn"]}" stroke="{P["creamLn"]}" stroke-width="5"') for d in ms)
    s += ''.join(path(d, f'fill="{P["cream"]}"') for d in ms)
    mid = uid('c')
    s += f'<clipPath id="{mid}">' + ''.join(f'<path d="{d}"/>' for d in ms) + f'</clipPath><g clip-path="url(#{mid})">'
    s += ell(206 + puff * 6, 222, 44, 18, f'fill="{P["creamSh"]}"', -18)
    s += ell(128, 140, 14, 8, f'fill="{P["creamHi"]}" opacity="0.9"', -30)
    s += cheeks(mood)
    s += '</g></g>'
    s += path(hd, stroke(P['line'], LW))
    # a little curl of fur peeking from under the hat brim
    s += path('M150,104 Q140,118 154,120 Q164,120 160,110', stroke(P['line'], 9))
    s += path('M150,104 Q140,118 154,120 Q164,120 160,110', stroke(P['fur'], 4.5))
    s += face(mood)
    s += hat()
    return s


# ======================================================================= MIMO: BODY
def torso_d():
    return smooth_d([(150, 220), (188, 230), (210, 262), (218, 310), (208, 350), (182, 372), (150, 378),
                     (118, 372), (94, 350), (84, 310), (92, 262), (114, 230)])


def tail_standing():
    """Long curly tail from the back (left), swinging out and curling up into a spiral."""
    pts = [(98, 338), (70, 352), (44, 342), (30, 314), (34, 282), (56, 264), (80, 270), (88, 292), (74, 306), (60, 296), (64, 284)]
    return tube(pts, 14, P['fur'], P['furSh'], P['line'])


def foot(cx, cy, rx, far=False):
    d = smooth_d([(cx - rx, cy + 4), (cx - rx * 0.7, cy - 9), (cx, cy - 12), (cx + rx * 0.8, cy - 8), (cx + rx, cy + 3),
                  (cx + rx * 0.6, cy + 12), (cx - rx * 0.6, cy + 12)])
    fill = P['creamSh'] if far else P['cream']
    s = part(d, fill, '#D2AC86' if far else P['creamSh'], P['line'], sh=(-4, -5))
    if not far:
        s += path(f'M{f(cx + rx * 0.45)},{f(cy - 4)} V{f(cy + 6)} M{f(cx + rx * 0.72)},{f(cy - 3)} V{f(cy + 5)}', stroke(P['creamLn'], 2.4))
    return s


def torso():
    """Torso with the cream belly and the open teal-sage vest (one-step shade over everything)."""
    td = torso_d()
    v = ''
    v += ell(166, 318, 44, 54, f'fill="{P["cream"]}"')                    # belly
    v += ell(176, 336, 30, 30, f'fill="{P["creamSh"]}" opacity="0.6"')
    left = 'M40,200 H138 Q128,236 130,272 Q132,312 146,342 Q110,352 40,340 Z'
    right = 'M260,200 H180 Q196,240 198,280 Q200,318 192,340 Q222,344 260,336 Z'
    for d in (left, right):
        v += path(d, f'fill="{P["vest"]}"')
    v += path('M138,226 Q128,236 130,272 Q132,312 146,342', stroke(P['vestDk'], 3.2))
    v += path('M182,226 Q196,240 198,280 Q200,318 192,340', stroke(P['vestDk'], 3.2))
    v += path('M40,340 Q110,352 146,342 M192,340 Q222,344 260,336', stroke(P['vestDk'], 3.2))
    # vest trim stitching + a little round pocket + two buttons
    v += path('M126,262 Q126,302 138,332', f'fill="none" stroke="{P["vestHi"]}" stroke-width="2" stroke-dasharray="4 4" stroke-linecap="round"')
    v += path('M98,300 H122 V314 Q122,322 114,322 H106 Q98,322 98,314 Z',
              f'fill="{P["vestHi"]}" stroke="{P["vestDk"]}" stroke-width="2.6" stroke-linejoin="round"')
    v += circ(202, 274, 4.6, f'fill="{P["button"]}" stroke="{P["vestDk"]}" stroke-width="2"')
    v += circ(204, 300, 4.6, f'fill="{P["button"]}" stroke="{P["vestDk"]}" stroke-width="2"')
    # belly button (tiny)
    v += path('M166,344 q3,3 6,0', stroke(P['creamLn'], 2.2))
    cid = uid('c')
    s = path(td, f'fill="{P["fur"]}"')
    s += f'<clipPath id="{cid}"><path d="{td}"/></clipPath><g clip-path="url(#{cid})">{v}'
    s += shade_band(td, '#3E2A3A', (-9, -8), op=0.18)
    s += ell(118, 258, 14, 22, 'fill="#FFFFFF" opacity="0.2"', 20)
    s += '</g>'
    s += path(td, stroke(P['line'], LW))
    return s


def body_base():
    """Tail, legs/feet and torso — the identical body base of every standing frame."""
    s = tail_standing()
    s += foot(184, 380, 26, far=True)
    s += torso()
    s += foot(124, 380, 30)
    return s


SH_NEAR = (118, 258)   # near (left) shoulder
SH_FAR = (190, 252)    # far (right) shoulder, behind the torso


def arm(pts, far=False, r=14):
    base = P['furFar'] if far else P['fur']
    shade = P['furFarSh'] if far else P['furSh']
    s = tube(pts, 21, base, shade, P['line'])
    ex, ey = pts[-1]
    s += part(ell_d(ex, ey, r, r * 0.92), P['creamSh'] if far else P['cream'], '#D2AC86' if far else P['creamSh'],
              P['line'], sh=(-3, -4))
    return s


# pose → (far arm points, near arm points)
ARMS = {
    'idle':  ([SH_FAR, (208, 288), (214, 318)], [SH_NEAR, (98, 288), (100, 320)]),
    'hold':  ([SH_FAR, (236, 236), (277, 186)], [SH_NEAR, (158, 282), (226, 254), (275, 204)]),
    'cheer': ([SH_FAR, (230, 206), (246, 146)], [SH_NEAR, (80, 214), (60, 156)]),
    'think': ([SH_FAR, (208, 288), (214, 318)], [SH_NEAR, (146, 272), (176, 236)]),
    'oops':  ([SH_FAR, (208, 288), (214, 318)], [SH_NEAR, (80, 238), (66, 196)]),
    'wave':  ([SH_FAR, (240, 222), (258, 144)], [SH_NEAR, (98, 288), (100, 320)]),
    'blow':  ([SH_FAR, (232, 252), (232, 228)], [SH_NEAR, (148, 282), (182, 248)]),
}


# ======================================================================= MANGO
def mango_g():
    """The golden mango in its own 0 0 80 90 frame (bottom anchor at (40, 86))."""
    s = ''
    ln = '#9E6612'
    # leaf (behind) + stem
    leaf = smooth_d([(42, 22), (52, 12), (66, 6), (74, 8), (68, 18), (54, 24)])
    s += part(leaf, '#9DB77E', '#7F9A64', '#55703F', sh=(-2, -2), w=2.4)
    s += path('M44,21 Q58,13 71,9', stroke('#617E4A', 1.6))
    s += path('M40,26 Q40,16 45,10', stroke('#6E4A2C', 6)) + path('M40,26 Q40,16 45,10', stroke('#8E6A3E', 3))
    body = smooth_d([(40, 23), (55, 25), (66, 36), (68, 54), (62, 72), (48, 85), (34, 86), (20, 78), (12, 62),
                     (13, 44), (22, 30)])
    blush = ell(56, 40, 13, 16, 'fill="#F59A76" opacity="0.55"', 20)
    s += part(body, '#F5B83D', '#DE9A27', ln, sh=(-6, -5), w=3,
              hi=(27, 40, 7, 13, 20, '#FFE29A', 0.95), inner=blush)
    s += ell(25, 36, 2.6, 4.4, 'fill="#FFFFFF" opacity="0.9"', 20)
    # tiny face
    s += circ(34, 56, 2.5, 'fill="#5A3412"') + circ(48, 56, 2.5, 'fill="#5A3412"')
    s += circ(33.3, 55.2, 0.85, 'fill="#FFFFFF"') + circ(47.3, 55.2, 0.85, 'fill="#FFFFFF"')
    s += path('M37.5,61 Q41,64.5 44.5,61', stroke('#5A3412', 1.8))
    s += ell(29, 61, 3, 2, 'fill="#F28C7A" opacity="0.75"') + ell(53, 61, 3, 2, 'fill="#F28C7A" opacity="0.75"')
    for (x, y, r) in ((8, 26, 3.2), (73, 46, 2.6), (10, 76, 2.2)):
        s += spark(x, y, r)
    return s


# ======================================================================= MIMO FRAMES
def mimo(mood):
    """Inner SVG for one Mimo frame (300×400 coordinates)."""
    if mood == 'jump':
        return mimo_jump()
    tilt = {'think': -7, 'oops': 8, 'cheer': -3, 'blow': 3}.get(mood, 0)
    pose = {'hold': 'hold', 'cheer': 'cheer', 'think': 'think', 'oops': 'oops', 'full_wave': 'wave', 'blow': 'blow'}.get(mood, 'idle')
    far, near = ARMS[pose]
    puff = 0.25 if mood == 'blow' else 0.0
    s = ''
    s += arm(far, far=True)
    s += BODY
    s += f'<g transform="rotate({f(tilt)} {HEAD_PIVOT[0]} {HEAD_PIVOT[1]})">' + head(mood, puff) + '</g>'
    if mood == 'blow':
        # golden mango held sideways in both hands, its tip at the mouth
        mx, my = rot((MOUTH[0] + 22, MOUTH[1] + 22), 3, HEAD_PIVOT)
        s += f'<g transform="translate({f(mx)} {f(my)}) rotate(-62) scale(0.95) translate(-40 -56)">{mango_g()}</g>'
        s += circ(mx - 30, my + 16, 2.8, 'fill="#F5B83D" stroke="#B67A16" stroke-width="1"')
        s += circ(mx - 22, my + 26, 2.1, 'fill="#F5B83D" stroke="#B67A16" stroke-width="1"')
        s += circ(mx - 38, my + 4, 1.8, 'fill="#F5B83D" stroke="#B67A16" stroke-width="1"')
    s += arm(near)
    if mood == 'full_wave':
        s += path('M282,122 Q292,136 288,154', stroke(P['line'], 3.4) + ' opacity="0.5"')
        s += path('M232,116 Q222,130 226,146', stroke(P['line'], 3.4) + ' opacity="0.5"')
    if mood == 'oops':
        s += path('M244,96 Q246,80 258,82 Q270,86 262,98 Q256,104 256,110', stroke(P['line'], 4) + ' opacity="0.55"')
        s += circ(256, 120, 2.8, f'fill="{P["line"]}" opacity="0.55"')
    return s


def mimo_jump():
    """Mid-air: torso lifted and stretched, both arms reaching up-right (hands ≈ (216, 52) and (240, 40)), legs tucked,
    tail streaming back-down, hat on. The feet float ≈ 30 px above the anchor."""
    s = ''
    s += arm([(200, 212), (262, 136), (250, 44)], far=True)
    # streaming tail (wavy, back-down to the left, little curl at the end)
    s += tube([(104, 300), (80, 318), (62, 340), (48, 360), (40, 376), (50, 386), (60, 376)], 14, P['fur'], P['furSh'], P['line'])
    # far foot tucked
    s += '<g transform="rotate(-18 170 350)">' + foot(170, 350, 24, far=True) + '</g>'
    s += '<g transform="translate(150 300) scale(0.95 1.05) translate(-150 -300) translate(4 -40)">' + TORSO + '</g>'
    s += '<g transform="rotate(-28 112 346)">' + foot(112, 346, 28) + '</g>'
    s += '<g transform="translate(-2 -6) rotate(-12 150 228)">' + head('jump') + '</g>'
    s += arm([(186, 222), (244, 156), (226, 50)])
    s += path('M84,386 H112 M128,394 H162 M182,384 H204', stroke(P['line'], 3.2) + ' opacity="0.4"')
    return s


# ======================================================================= ICON
def block(x, y, w, h, c0, c1, c2):
    """Painted sandstone block (front + thin top face, inset carved border, two carved corner dots)."""
    r = 0.16 * h
    d = (f'M{f(x + r)},{f(y)} H{f(x + w - r)} Q{f(x + w)},{f(y)} {f(x + w)},{f(y + r)} V{f(y + h - r)} '
         f'Q{f(x + w)},{f(y + h)} {f(x + w - r)},{f(y + h)} H{f(x + r)} Q{f(x)},{f(y + h)} {f(x)},{f(y + h - r)} '
         f'V{f(y + r)} Q{f(x)},{f(y)} {f(x + r)},{f(y)} Z')
    top = h * 0.14
    inner = f'<rect x="{f(x)}" y="{f(y)}" width="{f(w)}" height="{f(top)}" fill="{c2}"/>'
    inner += path(f'M{f(x)},{f(y + top)} H{f(x + w)}', stroke(c1, 2.4) + ' opacity="0.6"')
    i = 0.08 * h
    inner += (f'<rect x="{f(x + i)}" y="{f(y + top + i * 0.6)}" width="{f(w - 2 * i)}" height="{f(h - top - i * 1.6)}" '
              f'rx="{f(r * 0.6)}" fill="none" stroke="{c1}" stroke-width="3" opacity="0.55"/>')
    for dx in (x + i * 2.2, x + w - i * 2.2):
        inner += circ(dx, y + top + i * 2.2, 3.2, f'fill="{c1}" opacity="0.6"')
    for k, (sx, sy) in enumerate(((0.3, 0.5), (0.62, 0.68), (0.45, 0.82), (0.78, 0.45), (0.2, 0.75))):
        inner += circ(x + w * sx, y + h * sy, 2.2, f'fill="{c1}" opacity="0.25"')
    inner += path(f'M{f(x + 22)},{f(y + top + 10)} H{f(x + w * 0.45)}', stroke('#FFFFFF', 4) + ' opacity="0.5"')
    return part(d, c0, c1, c1, sh=(-6, -6), w=5, inner=inner)


def palm(x, y, h, lean):
    """A date palm (icon only): curved ringed trunk, sage-olive fronds, three coconuts."""
    tx, ty = x + lean, y - h
    trunk = [(x, y), (x + lean * 0.15, y - h * 0.35), (x + lean * 0.5, y - h * 0.72), (tx, ty)]
    s = path(smooth_d(trunk, False), stroke('#6E4A2C', 30)) + path(smooth_d(trunk, False), stroke('#B98A5A', 22))
    for k in range(1, 9):
        t = k / 9
        px = x + lean * (0.15 * 3 * t * (1 - t) ** 2 + 0.5 * 3 * t * t * (1 - t) + t ** 3)
        py = y - h * t
        s += path(f'M{f(px - 10)},{f(py + 3)} Q{f(px)},{f(py - 4)} {f(px + 10)},{f(py + 3)}', stroke('#946A42', 3))
    for (a, L, col) in ((-170, 112, '#7F9A64'), (-10, 112, '#7F9A64'), (200, 96, '#9DB77E'), (20, 96, '#9DB77E'),
                        (-135, 100, '#9DB77E'), (-45, 100, '#9DB77E'), (-100, 84, '#AFC78F'), (-75, 84, '#AFC78F')):
        ex, ey = tx + L * math.cos(math.radians(a)), ty + L * math.sin(math.radians(a)) + L * 0.35
        mx, my = tx + L * 0.5 * math.cos(math.radians(a)), ty + L * 0.5 * math.sin(math.radians(a)) - 18
        nx, ny = -(ey - ty), (ex - tx)
        m = math.hypot(nx, ny) or 1
        nx, ny = nx / m * 24, ny / m * 24
        d = (f'M{f(tx)},{f(ty)} Q{f(mx + nx)},{f(my + ny)} {f(ex)},{f(ey)} Q{f(mx - nx * 0.4)},{f(my - ny * 0.4 + 10)} {f(tx)},{f(ty)} Z')
        s += path(d, f'fill="{col}" stroke="#5E7A48" stroke-width="3" stroke-linejoin="round"')
        s += path(f'M{f(tx)},{f(ty)} Q{f(mx)},{f(my)} {f(ex)},{f(ey)}', stroke('#5E7A48', 2) + ' opacity="0.7"')
    for (dx, dy) in ((-12, 10), (8, 14), (-2, 24)):
        s += circ(tx + dx, ty + dy, 11, 'fill="#8A5A34" stroke="#5E3C22" stroke-width="2.6"')
        s += circ(tx + dx - 4, ty + dy - 4, 3, 'fill="#B88660"')
    return s


def icon():
    s = ''
    gid = uid('g')
    s += (f'<defs><linearGradient id="{gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8CCBF0"/>'
          f'<stop offset="0.62" stop-color="#E9F6FA"/><stop offset="1" stop-color="#FCE9D2"/></linearGradient></defs>')
    s += f'<rect width="512" height="512" fill="url(#{gid})"/>'
    s += circ(92, 92, 62, 'fill="#FFF1B8" opacity="0.6"') + circ(92, 92, 42, 'fill="#FFE58A" stroke="#F2C95A" stroke-width="4"')
    cx, cy, k = 262, 70, 0.9
    s += path(f'M{cx - 50 * k},{cy + 14 * k} Q{cx - 56 * k},{cy - 8 * k} {cx - 30 * k},{cy - 8 * k} Q{cx - 22 * k},{cy - 34 * k} {cx + 4 * k},{cy - 22 * k} '
              f'Q{cx + 28 * k},{cy - 38 * k} {cx + 40 * k},{cy - 8 * k} Q{cx + 62 * k},{cy - 4 * k} {cx + 52 * k},{cy + 14 * k} Z',
              'fill="#FFFFFF" stroke="#C9DDEA" stroke-width="3" stroke-linejoin="round"')
    # far mesa + dunes
    s += path('M0,300 L40,300 L60,270 L150,270 L170,300 L250,304 Q380,268 512,290 V512 H0 Z', 'fill="#E8C9A8" stroke="#CFA985" stroke-width="3" stroke-linejoin="round"')
    s += path('M0,340 Q120,300 260,332 T512,318 V512 H0 Z', 'fill="#F0DFBA" stroke="#D9C090" stroke-width="3"')
    # palm behind the tower (right)
    s += palm(300, 420, 236, -40)
    # oasis pool glimpse
    s += ell(250, 404, 90, 14, 'fill="#A9D9D2" stroke="#86BEB6" stroke-width="3"')
    # foreground sand + rug band
    s += path('M0,392 Q256,372 512,388 V512 H0 Z', 'fill="#E3CB98" stroke="#CDAF78" stroke-width="3"')
    s += path('M0,470 Q256,458 512,466 V512 H0 Z', 'fill="#E8C9B0"')
    s += path('M0,484 Q256,472 512,480', stroke('#D9B69A', 6))
    # tower (red bottom, yellow, blue top)
    cw, ch = 140, 88
    tx, base = 410, 482
    cols = [('#E84A4A', '#A8282E', '#F7A0A0'), ('#FFD23F', '#C99A12', '#FFEB9C'), ('#3C8DE8', '#1F5BA8', '#A6CCF5')]
    offs = [0, 6, -4]
    for i, (c0, c1, c2) in enumerate(cols):
        s += block(tx - cw / 2 + offs[i], base - (i + 1) * ch, cw, ch, c0, c1, c2)
    s += f'<g transform="translate({f(tx - 4 - 40 * 1.25)} {f(base - 3 * ch - 86 * 1.25 + 6)}) scale(1.25)">{mango_g()}</g>'
    # Mimo, waving, beside the tower
    s += f'<g transform="translate(-40 34) scale(1.16)">{mimo("full_wave")}</g>'
    return s


# ======================================================================= SPARROW / FLOWER / CAMEL
def sparrow(up=False):
    s = ''
    ln = '#6B5643'
    back, backSh, cap = '#B39A7E', '#9C8268', '#8E6E52'
    # tail (right, tilted up)
    s += part(smooth_d([(86, 62), (106, 40), (116, 38), (112, 48), (96, 70)]), backSh, '#866C55', ln, sh=(-2, -2), w=3.2)
    if up:
        s += part(smooth_d([(66, 46), (78, 18), (96, 4), (100, 14), (90, 40), (76, 54)]), backSh, '#866C55', ln, sh=(-2, -2), w=3.2)
    for x in (54, 68):
        s += path(f'M{x},82 V91 M{x},91 l-5,2 M{x},91 l3,2.5 M{x},91 l-1.5,3', stroke('#C08455', 3))
    body = ell_d(64, 60, 33, 26)
    headd = ell_d(40, 42, 22, 21)
    s += path(body, stroke(ln, 2 * 3.2)) + path(headd, stroke(ln, 2 * 3.2))
    cid = uid('c')
    s += f'<clipPath id="{cid}"><path d="{body}"/><path d="{headd}"/></clipPath>'
    s += path(body, f'fill="{back}"') + path(headd, f'fill="{back}"')
    s += f'<g clip-path="url(#{cid})">'
    s += ell(46, 22, 22, 12, f'fill="{cap}"', -10)              # brown cap
    s += ell(42, 68, 24, 22, 'fill="#F3E7D2"')                  # cream breast / belly
    s += ell(90, 74, 16, 14, f'fill="{backSh}"')
    s += ell(30, 30, 9, 5, 'fill="#FFFFFF" opacity="0.3"', -30)
    s += '</g>'
    if up:
        s += part(smooth_d([(58, 52), (64, 22), (80, 2), (88, 8), (84, 34), (72, 56)]), back, backSh, ln, sh=(-2, -3), w=3.2)
        s += path('M68,40 L78,16 M74,44 L84,22', stroke(cap, 2.6))
    else:
        s += part(smooth_d([(56, 56), (76, 46), (96, 52), (100, 64), (84, 70), (62, 68)]), back, backSh, ln, sh=(-2, -3), w=3.2)
        s += path('M72,56 L84,52 M76,62 L94,60 M70,66 L88,67', stroke(cap, 2.6))
        s += circ(66, 56, 2.2, 'fill="#F3E7D2"') + circ(72, 51, 2, 'fill="#F3E7D2"')
    if up:
        s += path('M22,38 L9,40 L20,44 Z', 'fill="#E2B272" stroke="#A8743A" stroke-width="2" stroke-linejoin="round"')
        s += path('M20,46 L11,49 L22,50 Z', 'fill="#D49C5C" stroke="#A8743A" stroke-width="2" stroke-linejoin="round"')
        s += path('M28,38 Q33,32 38,38', stroke('#3A2E2A', 3))
    else:
        s += path('M22,37 L9,42 L22,47 Z', 'fill="#E2B272" stroke="#A8743A" stroke-width="2" stroke-linejoin="round"')
        s += circ(33, 37, 4.8, 'fill="#3A2E2A"') + circ(31.6, 35.3, 1.7, 'fill="#FFFFFF"')
    s += ell(34, 49, 6, 4, 'fill="#F7C9B4"')                    # pale peach cheek patch
    s += ell(33, 49, 3.2, 2, 'fill="#F29A92" opacity="0.7"')
    return s


def flower():
    s = ''
    # round cactus pad with tiny spine dots
    pad = ell_d(24, 36, 11.5, 10)
    sp = ''.join(path(f'M{f(x)},{f(y)} l-1.6,-1.6 M{f(x)},{f(y)} l1.6,-1.6', stroke('#F6F0DC', 1)) for (x, y) in
                 ((17, 33), (24, 40), (30, 34), (20, 42), (29, 42)))
    s += part(pad, '#9DB77E', '#7F9A64', '#55703F', sh=(-2, -2), w=1.6, top=sp)
    s += path('M24,27 V45', stroke('#7F9A64', 1.2) + ' opacity="0.7"')
    cx, cy = 24, 20
    for k in range(6):
        a = k * 60 + 30
        px, py = rot((cx, cy - 8.5), a, (cx, cy))
        s += ell(px, py, 5.2, 8.2, 'fill="#F6C2B0" stroke="#C98A7A" stroke-width="1.2"', a)
    for k in range(6):
        a = k * 60
        px, py = rot((cx, cy - 7), a, (cx, cy))
        s += ell(px, py, 3.6, 6.2, 'fill="#FAD6C8" stroke="#C98A7A" stroke-width="1"', a)
    s += circ(cx, cy, 4.6, 'fill="#E9B64C" stroke="#B88A2E" stroke-width="1.2"')
    for (dx, dy) in ((-1.6, -1.2), (1.6, -1), (0, 1.6)):
        s += circ(cx + dx, cy + dy, 0.8, 'fill="#B88A2E"')
    s += circ(cx - 1.8, cy - 2, 1.2, 'fill="#FFFFFF" opacity="0.6"')
    return s


def camel():
    """A round BABY camel (big head, short chunky legs, one soft hump, woven rose blanket), walking, facing RIGHT."""
    s = ''
    ln = '#9A7348'
    fur, sh, dk, dkSh = '#E2C08E', '#CFA874', '#CDA877', '#B8915E'
    # tail tuft (left)
    s += path('M30,76 Q20,86 21,100', stroke(ln, 6.5)) + path('M30,76 Q20,86 21,100', stroke(sh, 2.8))
    s += part(smooth_d([(21, 96), (15, 106), (21, 113), (28, 106)]), '#B8915E', '#A07C4C', ln, sh=(-1, -1), w=2.2)

    def leg(top, foot_, far):
        col, csh = (dk, dkSh) if far else (fur, sh)
        o = tube([top, ((top[0] + foot_[0]) / 2, (top[1] + foot_[1]) / 2 - 1), foot_], 13, col, csh, ln).replace(
            f'stroke-width="{f(13 + 2 * LW)}"', 'stroke-width="18"')
        o += part(ell_d(foot_[0] + 2, foot_[1] + 2, 10, 5.5), '#C9A070', '#B08656', ln, sh=(-1, -2), w=2.6)
        return o
    s += leg((50, 96), (40, 126), True)
    s += leg((94, 96), (106, 126), True)
    # neck (behind the body front and the head)
    neck = smooth_d([(92, 70), (104, 56), (112, 44), (126, 40), (132, 54), (122, 66), (114, 84), (98, 90)])
    s += part(neck, fur, sh, ln, sh=(-4, -3), w=3.6)
    body = smooth_d([(26, 84), (32, 64), (48, 50), (64, 36), (80, 40), (96, 56), (110, 70), (114, 88), (102, 106),
                     (70, 112), (38, 106)])
    blanket = smooth_d([(42, 62), (64, 52), (88, 58), (98, 86), (72, 96), (40, 90)])
    stripes = ''.join(path(f'M36,{y} Q70,{y - 8} 104,{y}', stroke(c, 3.4)) for (y, c) in
                      ((68, '#D3A096'), (76, '#F6E6D8'), (84, '#D3A096')))
    cidb = uid('c')
    bl = path(blanket, 'fill="#E4B5AA"') + f'<clipPath id="{cidb}"><path d="{blanket}"/></clipPath>'
    bl += f'<g clip-path="url(#{cidb})">{stripes}</g>' + path(blanket, stroke('#B98478', 2.4))
    for k in range(7):
        x = 46 + k * 8
        bl += path(f'M{f(x)},{f(93 - abs(k - 3) * 0.9)} l0,6', stroke('#B98478', 2.2))
    s += part(body, fur, sh, ln, sh=(-6, -6), w=3.8, hi=(50, 56, 14, 7, -35, '#F4DDB8', 0.9), top=bl)
    s += leg((40, 98), (28, 128), False)
    s += leg((100, 98), (92, 128), False)
    # big round baby head + soft muzzle
    s += part(ell_d(116, 22, 6, 9), dk, dkSh, ln, sh=(-1, -1), w=2.6)            # ear (back)
    hd = ell_d(128, 34, 22, 20)
    mz = ell_d(145, 44, 14, 12)
    s += path(hd, stroke(ln, 7.4)) + path(mz, stroke(ln, 7.4))
    cid = uid('c')
    s += f'<clipPath id="{cid}"><path d="{hd}"/><path d="{mz}"/></clipPath>'
    s += path(hd, f'fill="{fur}"') + path(mz, f'fill="#EFD5AC"')
    s += f'<g clip-path="url(#{cid})">' + ell(140, 58, 30, 8, f'fill="{sh}"') + \
        ell(120, 22, 9, 5, 'fill="#F7E6C8" opacity="0.9"', -20) + '</g>'
    s += path('M120,15 Q122,8 128,12 Q131,6 136,13', stroke(ln, 2.6, fill='#D8B27E'))   # fluffy tuft
    # eye with three soft lashes on the outer side
    s += ell(134, 31, 5, 5.6, 'fill="#3A2A22"') + circ(132.4, 29, 1.9, 'fill="#FFFFFF"')
    s += path('M129,27.5 l-3.5,-2.5 M129.8,25.2 l-2.6,-3.6 M132.2,24.4 l-1,-4', stroke('#3A2A22', 1.7))
    s += ell(133, 42, 5, 3.2, 'fill="#F2A5A0" opacity="0.85"')
    s += path('M151,38 q2.4,1 1.6,3.6', stroke(ln, 2.2))
    s += path('M141,49 Q146,53 152,49', stroke(ln, 2.2))
    return s


# ======================================================================= MAIN
def reset():
    _ids[0] = 0


def main():
    global BODY, TORSO
    MOODS = ['idle', 'blink', 'talk', 'happy', 'cheer', 'think', 'oops', 'hold', 'blow', 'jump', 'full_wave']

    def fixed_body():
        global BODY, TORSO
        _ids[0] = 1000                      # body ids fixed so the body base string is identical in every frame
        BODY = body_base()
        _ids[0] = 2000
        TORSO = torso()
        _ids[0] = 0
    for m in MOODS:
        fixed_body()
        write(f'characters/mimo_{m}.svg', svg(300, 400, mimo(m)))
    reset()
    write('characters/mango.svg', svg(80, 90, mango_g()))
    reset()
    write('characters/bird.svg', svg(120, 100, sparrow(False)))
    reset()
    write('characters/bird_up.svg', svg(120, 100, sparrow(True)))
    reset()
    write('characters/flower.svg', svg(48, 48, flower()))
    reset()
    write('characters/camel.svg', svg(160, 140, f'<g transform="translate(80 134) scale(0.94) translate(-87 -134)">{camel()}</g>'))
    hen = os.path.join(OUT, 'characters', 'hen.svg')
    if os.path.exists(hen):
        os.remove(hen)
    fixed_body()
    write('icon.svg', svg(512, 512, icon()))
    print('art written to', OUT)


BODY = ''
TORSO = ''

if __name__ == '__main__':
    main()
