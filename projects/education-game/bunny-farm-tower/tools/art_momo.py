#!/usr/bin/env python3
"""Character / UI art generator for Momo's Farm Tower (character artist A).

Writes (relative to game/assets/default/):
  characters/momo_{idle,blink,talk,happy,cheer,think,oops,hold,blow}.svg   0 0 300 400
        Momo, a round little bunny girl (oat-cream fur, straw sun hat with a sage band and a daisy, lilac-grey
        overalls), 3/4 view facing RIGHT (towards the tower). FEET anchor (150, 392) = the bottom of her feet.
        The body base (tail, feet, torso + overalls) is the IDENTICAL string in every frame; only the head group
        (rotated around the neck pivot HEAD_PIVOT), the face and the two arms change.
          idle · blink · talk (mouth open) · happy (big smile) · cheer (both paws up, eyes-closed smile, ears up)
          think (head tilt, eyes up, paw on the chin) · oops ("hmm?" tilt, one brow up, paw at the head, never sad)
          hold (both paws forward-right, tips at ≈ (290, 190))
          blow (= MUNCHING: holds the golden carrot in both paws at the mouth, cheeks puffed, eyes closed happy)
  characters/momo_jump.svg        0 0 300 400   mid-air stretch: arms reaching up-right (paws ≈ (230, 40)), legs tucked,
                                                ears streaming back; same feet anchor
  characters/momo_full_wave.svg   0 0 300 400   title pose: the far paw raised high and waving, happy face
  characters/carrot.svg           0 0 80 90     a chubby GOLDEN carrot standing upright, bottom anchor (40, 86)
  characters/bird.svg             0 0 120 100   a little robin sitting, facing LEFT, feet (60, 92)
  characters/bird_up.svg          0 0 120 100   the robin with both wings up mid-flap
  characters/flower.svg           0 0 48 48     a small pale sunflower, centre (24, 20), bottom anchor (24, 46)
  characters/hen.svg              0 0 120 110   a round cream hen facing RIGHT, feet (60, 104)
  icon.svg                        0 0 512 512   full bleed: Momo beside a red/yellow/blue crate tower + golden carrot

Usage: python3 tools/art_momo.py [outDir]
Rules (docs/DESIGN.md §3): 100 % original, flat cartoon, outline in a darker tone (never black), one-step cel
shading + a soft highlight upper-left, no <text>/fonts/scripts/external refs, no filters. width/height = viewBox.
Deterministic: re-running gives byte-identical files.
"""
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'game', 'assets', 'default')

# ---------------------------------------------------------------- palette (DESIGN.md §3)
P = {
    'fur': '#F3E6D3', 'furSh': '#DCC6AA', 'line': '#9C7B5C', 'furHi': '#FFF8EE',
    'rose': '#F2A5A0', 'roseSh': '#E38E8A', 'nose': '#EE8F94',
    'eye': '#3A2E2A', 'iris': '#5E4A42', 'white': '#FFFFFF',
    'mouth': '#7A3B3C', 'tongue': '#F08E98', 'tooth': '#FFFDF8',
    'tail': '#FFF8EC',
    'hat': '#E9CF8E', 'hatSh': '#D5B672', 'hatLn': '#A88545', 'straw': '#C9A85E',
    'band': '#8DB596', 'bandSh': '#77A082', 'bandLn': '#5E8668',
    'daisy': '#FFFDF6', 'daisyC': '#F4C542',
    'ovr': '#B6A7C9', 'ovrDk': '#8A7AA3', 'ovrSh': '#A495BB', 'ovrHi': '#CEC3DC', 'button': '#F6E9CF',
}
LW = 4.5                  # outline width at viewBox 300×400 (≈ 4 px at 256)
FEET = (150, 392)
HEAD_PIVOT = (150, 236)   # head group rotates around the neck
HC = (150, 166)           # head centre (untransformed)
HRX, HRY = 80, 66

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


def part(d, fill, shade, line, sh=(-6, -7), hi=None, w=LW, inner=''):
    """A filled shape with one-step cel shading (the lower-right band in `shade`), an optional soft highlight
    hi=(cx, cy, rx, ry, rot, colour, opacity) and optional extra clipped content `inner`, then the outline."""
    cid, mid = uid('c'), uid('m')
    s = path(d, f'fill="{fill}"')
    s += f'<clipPath id="{cid}"><path d="{d}"/></clipPath>'
    s += (f'<mask id="{mid}" maskUnits="userSpaceOnUse" x="-200" y="-200" width="1000" height="1000">'
          f'<rect x="-200" y="-200" width="1000" height="1000" fill="#fff"/>'
          f'<path d="{d}" transform="translate({f(sh[0])} {f(sh[1])})" fill="#000"/></mask>')
    s += f'<g clip-path="url(#{cid})">{inner}'
    s += f'<path d="{d}" fill="{shade}" mask="url(#{mid})"/>'
    if hi:
        cx, cy, rx, ry, r, col, op = hi
        s += ell(cx, cy, rx, ry, f'fill="{col}" opacity="{op}"', r)
    s += '</g>'
    if line:
        s += path(d, stroke(line, w))
    return s


def tube(pts, w, base, shade, line, cap=True):
    """A soft round tube (arm / leg) along a smooth open path: outline, shade, then a lighter core shifted up-left."""
    d = smooth_d(pts, close=False)
    s = path(d, stroke(line, w + 2 * LW))
    s += path(d, stroke(shade, w))
    s += f'<g transform="translate(-1.6 -2)">{path(d, stroke(base, w - 8))}</g>'
    return s


# ======================================================================= MOMO PARTS
def ear_pts(base, angle, length, flop, hw=17):
    """Long bunny ear: spine from base going `angle` degrees from straight up (clockwise +), the last 45 % bending
    by `flop` degrees. Returns (outline points, inner points)."""
    n = 14
    spine = [base]
    for i in range(1, n + 1):
        s = i / n
        a = angle + flop * max(0, (s - 0.5) / 0.5) ** 1.4
        x, y = spine[-1]
        st = length / n
        spine.append((x + st * math.sin(math.radians(a)), y - st * math.cos(math.radians(a))))

    def side(k, wmul, s0=0.0, s1=1.0):
        L, R = [], []
        for i, p in enumerate(spine):
            s = i / n
            if s < s0 - 1e-6 or s > s1 + 1e-6:
                continue
            a, b = spine[max(0, i - 1)], spine[min(n, i + 1)]
            tx, ty = b[0] - a[0], b[1] - a[1]
            m = math.hypot(tx, ty) or 1
            nx, ny = -ty / m, tx / m
            u = (s - s0) / (s1 - s0)
            width = hw * wmul * (0.78 + 0.42 * math.sin(math.pi * min(1, u * 1.15))) * (1 - u ** 4) ** 0.45
            L.append((p[0] + nx * width, p[1] + ny * width))
            R.append((p[0] - nx * width, p[1] - ny * width))
        return L, R

    L, R = side(1, 1.0)
    tip = spine[-1]
    a, b = spine[-2], spine[-1]
    m = math.hypot(b[0] - a[0], b[1] - a[1])
    tipx = (b[0] + (b[0] - a[0]) / m * 6, b[1] + (b[1] - a[1]) / m * 6)
    outline = L[:-1] + [tipx] + R[:-1][::-1]
    Li, Ri = side(1, 0.52, 0.12, 0.9)
    inner = Li + Ri[::-1]
    return outline, inner


def ear(base, angle, length, flop, far=False):
    o, i = ear_pts(base, angle, length, flop)
    fill = P['furSh'] if far else P['fur']
    shade = '#CDB596' if far else P['furSh']
    s = part(smooth_d(o), fill, shade, P['line'], sh=(-5, -3))
    s += path(smooth_d(i), f'fill="{P["roseSh"] if far else P["rose"]}"')
    return s


def head_d(puff=0.0):
    pts = []
    for k in range(20):
        t = 2 * math.pi * k / 20
        c, s = math.cos(t), math.sin(t)
        bump = max(0.0, s) ** 1.6                 # wider, fluffier cheeks in the lower half
        wide = 1 + (0.07 + puff) * bump
        ry = HRY * (0.94 if s > 0 else 1.0)       # slightly flatter chin
        pts.append((HC[0] + HRX * c * wide + (puff * 10 * bump * (1 if c > 0 else 0.4)), HC[1] + ry * s + 3 * bump))
    return smooth_d(pts)


EYE_L = (136, 172)
EYE_R = (194, 170)
NOSE = (170, 193)


def eye(cx, cy, kind, look=(0, 0), sc=1.0, far=False):
    rx, ry = 12.5 * sc * (0.9 if far else 1), 16 * sc
    if kind == 'open':
        s = ell(cx, cy, rx, ry, f'fill="{P["eye"]}"')
        s += ell(cx + look[0] * 0.5, cy + 6 + look[1] * 0.3, rx * 0.62, ry * 0.42, f'fill="{P["iris"]}"')
        s += circ(cx - 4 + look[0], cy - 6 + look[1], 5.2 * sc, f'fill="{P["white"]}"')
        s += circ(cx + 4.5 + look[0] * 0.5, cy + 5 + look[1] * 0.5, 2.2 * sc, f'fill="{P["white"]}" opacity="0.9"')
        return s
    if kind == 'happy':   # ^
        return path(f'M{f(cx - 12)},{f(cy + 4)} Q{f(cx)},{f(cy - 12)} {f(cx + 12)},{f(cy + 4)}', stroke(P['eye'], 5))
    if kind == 'shut':    # soft closed ‿
        return path(f'M{f(cx - 12)},{f(cy)} Q{f(cx)},{f(cy + 9)} {f(cx + 12)},{f(cy)}', stroke(P['eye'], 4.6))
    if kind == 'squeeze':  # tight happy (munching) >-like soft arcs
        return path(f'M{f(cx - 12)},{f(cy + 2)} Q{f(cx)},{f(cy - 9)} {f(cx + 12)},{f(cy + 2)}', stroke(P['eye'], 5.2))
    return ''


def teeth(x, y, h=9):
    s = path(f'M{f(x - 6.5)},{f(y)} H{f(x + 6.5)} V{f(y + h - 2.5)} Q{f(x + 6.5)},{f(y + h)} {f(x + 4)},{f(y + h)} '
             f'H{f(x - 4)} Q{f(x - 6.5)},{f(y + h)} {f(x - 6.5)},{f(y + h - 2.5)} Z',
             f'fill="{P["tooth"]}" stroke="{P["line"]}" stroke-width="2" stroke-linejoin="round"')
    s += path(f'M{f(x)},{f(y + 1)} V{f(y + h - 1.5)}', stroke(P['line'], 1.6))
    return s


def cheeks(mood):
    big = mood in ('blow', 'cheer', 'happy', 'full_wave', 'jump')
    if mood == 'blow':
        return (ell(110, 204, 19, 12, f'fill="{P["rose"]}" opacity="0.9"') +
                ell(226, 202, 14, 11, f'fill="{P["rose"]}" opacity="0.9"'))
    return (ell(115, 200, 15 if big else 13, 9.5 if big else 8, f'fill="{P["rose"]}" opacity="0.85"') +
            ell(219, 198, 12 if big else 10.5, 8.5 if big else 7.5, f'fill="{P["rose"]}" opacity="0.85"'))


def face(mood):
    nx, ny = NOSE
    s = ''
    # eyes
    kinds = {'idle': 'open', 'talk': 'open', 'happy': 'open', 'think': 'open', 'oops': 'open', 'hold': 'open',
             'blink': 'shut', 'cheer': 'happy', 'blow': 'squeeze', 'jump': 'open', 'full_wave': 'open'}
    k = kinds.get(mood, 'open')
    look = {'think': (3, -5), 'hold': (3, 0), 'jump': (3, -6), 'oops': (1, -2)}.get(mood, (0, 0))
    sc = 1.08 if mood in ('jump', 'oops') else 1.0
    s += eye(*EYE_L, k, look, sc)
    s += eye(*EYE_R, k, look, sc, far=True)
    # brows
    if mood == 'oops':
        s += path('M181,143 Q194,134 207,141', stroke(P['line'], 4))
        s += path('M124,153 Q136,150 148,153', stroke(P['line'], 4))
    elif mood == 'think':
        s += path('M124,149 Q136,143 148,148', stroke(P['line'], 3.6))
        s += path('M182,146 Q194,140 206,146', stroke(P['line'], 3.6))
    # nose (soft rounded triangle) + tiny highlight
    s += path(f'M{f(nx - 7)},{f(ny - 3)} Q{f(nx)},{f(ny - 6)} {f(nx + 7)},{f(ny - 3)} Q{f(nx + 6)},{f(ny + 3)} '
              f'{f(nx)},{f(ny + 5)} Q{f(nx - 6)},{f(ny + 3)} {f(nx - 7)},{f(ny - 3)} Z',
              f'fill="{P["nose"]}" stroke="{P["line"]}" stroke-width="2.4" stroke-linejoin="round"')
    s += ell(nx - 2.5, ny - 2.2, 2.4, 1.3, 'fill="#FFFFFF" opacity="0.75"')
    lw = 3.4
    ln = P['line']
    if mood in ('idle', 'blink', 'hold', 'full_wave'):
        s += teeth(nx, ny + 9, 8)
        s += path(f'M{f(nx)},{f(ny + 5)} V{f(ny + 9)} M{f(nx - 12)},{f(ny + 8)} Q{f(nx - 6)},{f(ny + 13)} {f(nx)},{f(ny + 9)} '
                  f'Q{f(nx + 6)},{f(ny + 13)} {f(nx + 12)},{f(ny + 8)}', stroke(ln, lw))
    elif mood == 'talk':
        mo = (f'M{f(nx - 11)},{f(ny + 9)} Q{f(nx)},{f(ny + 6)} {f(nx + 11)},{f(ny + 9)} '
              f'Q{f(nx + 11)},{f(ny + 27)} {f(nx)},{f(ny + 27)} Q{f(nx - 11)},{f(ny + 27)} {f(nx - 11)},{f(ny + 9)} Z')
        s += path(mo, f'fill="{P["mouth"]}"')
        s += ell(nx + 1, ny + 23, 7, 4.5, f'fill="{P["tongue"]}"')
        s += teeth(nx, ny + 7, 7)
        s += path(mo, stroke(ln, 3))
        s += path(f'M{f(nx)},{f(ny + 5)} V{f(ny + 7)}', stroke(ln, lw))
    elif mood in ('happy', 'cheer', 'jump'):
        wdt = 18 if mood != 'jump' else 14
        dep = 26 if mood != 'jump' else 22
        mo = (f'M{f(nx - wdt)},{f(ny + 8)} Q{f(nx)},{f(ny + 3)} {f(nx + wdt)},{f(ny + 8)} '
              f'Q{f(nx + wdt - 2)},{f(ny + dep + 4)} {f(nx)},{f(ny + dep + 4)} Q{f(nx - wdt + 2)},{f(ny + dep + 4)} {f(nx - wdt)},{f(ny + 8)} Z')
        s += path(mo, f'fill="{P["mouth"]}"')
        s += ell(nx + 1, ny + dep - 1, wdt * 0.55, 6, f'fill="{P["tongue"]}"')
        s += teeth(nx, ny + 6, 8)
        s += path(mo, stroke(ln, 3))
        s += path(f'M{f(nx)},{f(ny + 5)} V{f(ny + 6)}', stroke(ln, lw))
    elif mood == 'think':
        s += teeth(nx + 1, ny + 9, 7)
        s += path(f'M{f(nx)},{f(ny + 5)} V{f(ny + 9)} M{f(nx - 10)},{f(ny + 11)} Q{f(nx - 2)},{f(ny + 9)} {f(nx + 4)},{f(ny + 10)} '
                  f'Q{f(nx + 10)},{f(ny + 11)} {f(nx + 14)},{f(ny + 7)}', stroke(ln, lw))
    elif mood == 'oops':
        s += path(f'M{f(nx)},{f(ny + 5)} V{f(ny + 8)}', stroke(ln, lw))
        s += ell(nx + 1, ny + 15, 6, 7, f'fill="{P["mouth"]}" stroke="{ln}" stroke-width="3"')
        s += ell(nx + 1, ny + 18, 3.5, 2.5, f'fill="{P["tongue"]}"')
    elif mood == 'blow':
        # munching: a small mouth pushed full of carrot (the carrot tip covers its middle)
        s += path(f'M{f(nx)},{f(ny + 5)} V{f(ny + 8)}', stroke(ln, lw))
        s += ell(nx + 3, ny + 15, 9, 7, f'fill="{P["mouth"]}" stroke="{ln}" stroke-width="3"')
    return s


def hat(cheer=False):
    """Straw sun hat sitting on top of the head between the ears (head coordinates)."""
    s = ''
    cx, by = 150, 106
    # back of brim (behind the crown)
    brim = ell_d(cx, by, 66, 15)
    s += f'<g transform="rotate(-5 {cx} {by})">'
    s += part(brim, P['hat'], P['hatSh'], P['hatLn'], sh=(-4, -6),
              inner=''.join(path(f'M{f(cx + r * math.cos(math.radians(a)) * 66)},{f(by + r * math.sin(math.radians(a)) * 15)} '
                                 f'L{f(cx + (r + 0.22) * math.cos(math.radians(a)) * 66)},{f(by + (r + 0.22) * math.sin(math.radians(a)) * 15)}',
                                 stroke(P['straw'], 1.8))
                            for a in range(0, 360, 24) for r in (0.62,)))
    crown = (f'M{cx - 36},{by + 2} C{cx - 38},{by - 30} {cx - 20},{by - 40} {cx},{by - 40} '
             f'C{cx + 20},{by - 40} {cx + 38},{by - 30} {cx + 36},{by + 2} Q{cx},{by + 10} {cx - 36},{by + 2} Z')
    band = (f'M{cx - 37},{by - 12} Q{cx},{by - 4} {cx + 37},{by - 12} L{cx + 36},{by + 2} Q{cx},{by + 10} {cx - 36},{by + 2} Z')
    weave = ''.join(path(f'M{cx - 34},{y} Q{cx},{y + 6} {cx + 34},{y}', stroke(P['straw'], 1.6)) for y in (by - 30, by - 22))
    s += part(crown, P['hat'], P['hatSh'], P['hatLn'], sh=(-7, -5), hi=(cx - 16, by - 30, 10, 6, -20, '#FFF3D0', 0.7),
              inner=weave + path(band, f'fill="{P["band"]}"') + path(band, stroke(P['bandLn'], 2)))
    # little daisy on the band (front-right)
    dx, dy = cx + 22, by - 4
    for k in range(7):
        a = k * 360 / 7 + 10
        px, py = rot((dx, dy - 6.5), a, (dx, dy))
        s += ell(px, py, 3.4, 5.4, f'fill="{P["daisy"]}" stroke="{P["hatLn"]}" stroke-width="1.3"', a)
    s += circ(dx, dy, 3.8, f'fill="{P["daisyC"]}" stroke="#C99A2E" stroke-width="1.3"')
    s += '</g>'
    return s


def head(mood, ears='normal', puff=0.0):
    s = ''
    # ears (behind the hat). angle from vertical, flop at the tip
    E = {
        'normal': ((122, 112, -12, 100, -42), (180, 110, 10, 98, 50)),
        'up':     ((122, 112, -8, 102, -14), (180, 110, 8, 100, 16)),
        'oops':   ((122, 112, -16, 98, -70), (180, 110, 14, 100, 30)),
        'think':  ((122, 112, -10, 100, -30), (180, 110, 14, 96, 70)),
        'back':   ((124, 114, -56, 94, -24), (172, 110, -46, 92, -30)),
        'munch':  ((122, 112, -14, 100, -48), (180, 110, 14, 98, 58)),
    }[ears]
    (lx, ly, la, ll, lf), (rx, ry, ra, rl, rf) = E
    s += ear((rx, ry), ra, rl, rf, far=True)
    s += ear((lx, ly), la, ll, lf)
    s += part(head_d(puff), P['fur'], P['furSh'], P['line'], sh=(-8, -9),
              hi=(116, 128, 26, 15, -25, P['furHi'], 0.8), inner=cheeks(mood))
    # little fur tuft on the forehead under the hat brim
    s += path('M134,118 Q140,128 146,119 Q151,129 157,119', stroke(P['line'], 3))
    s += face(mood)
    s += hat(cheer=(ears == 'up'))
    return s


def torso_d():
    return smooth_d([(150, 214), (190, 226), (212, 262), (219, 312), (208, 352), (182, 374), (150, 380),
                     (118, 374), (92, 352), (83, 312), (90, 262), (112, 226)])


def body_base():
    """Tail, feet, torso and overalls — the identical body base of every standing frame."""
    s = ''
    # fluffy tail (left / back), scalloped puff
    tp = []
    for k in range(16):
        a = 2 * math.pi * k / 16
        r = 21 + (3 if k % 2 == 0 else 0)
        tp.append((80 + r * math.cos(a), 334 + r * math.sin(a)))
    s += part(smooth_d(tp), P['tail'], '#EADCC6', P['line'], sh=(-5, -5))
    # back foot
    s += part(ell_d(186, 378, 27, 11.5), P['furSh'], '#CDB596', P['line'], sh=(-4, -5))
    # torso with overalls
    td = torso_d()
    ov = ''
    ov += path('M60,300 Q150,312 240,300 V400 H60 Z', f'fill="{P["ovr"]}"')
    ov += path('M121,252 Q121,246 127,246 H175 Q181,246 181,252 V304 H121 Z', f'fill="{P["ovr"]}"')
    ov += path('M60,300 Q150,312 240,300', stroke(P['ovrDk'], 3))
    ov += path('M121,304 V252 Q121,246 127,246 H175 Q181,246 181,252 V304', stroke(P['ovrDk'], 3))
    # straps over the shoulders
    ov += path('M124,248 L108,226', stroke(P['ovrDk'], 15))
    ov += path('M124,248 L108,226', stroke(P['ovr'], 9))
    ov += path('M178,248 L192,226', stroke(P['ovrDk'], 15))
    ov += path('M178,248 L192,226', stroke(P['ovr'], 9))
    # pocket with stitching + buttons
    ov += path('M137,266 H165 V282 Q165,290 157,290 H145 Q137,290 137,282 Z',
               f'fill="{P["ovrHi"]}" stroke="{P["ovrDk"]}" stroke-width="2.6" stroke-linejoin="round"')
    ov += path('M140,271 H162', f'fill="none" stroke="{P["ovrDk"]}" stroke-width="1.6" stroke-dasharray="3 3"')
    ov += circ(129, 255, 5, f'fill="{P["button"]}" stroke="{P["ovrDk"]}" stroke-width="2.2"')
    ov += circ(173, 255, 5, f'fill="{P["button"]}" stroke="{P["ovrDk"]}" stroke-width="2.2"')
    # leg split + little heart patch
    ov += path('M150,346 V380', stroke(P['ovrDk'], 3))
    ov += path('M184,326 c-4,-6 -12,-2 -8,4 l8,7 l8,-7 c4,-6 -4,-10 -8,-4 z',
               f'fill="{P["rose"]}" stroke="{P["ovrDk"]}" stroke-width="2" stroke-linejoin="round"')
    # cel shade over fur and denim alike (darkening band lower-right) + soft highlight
    cid, mid = uid('c'), uid('m')
    s += path(td, f'fill="{P["fur"]}"')
    s += f'<clipPath id="{cid}"><path d="{td}"/></clipPath>'
    s += (f'<mask id="{mid}" maskUnits="userSpaceOnUse" x="-200" y="-200" width="1000" height="1000">'
          f'<rect x="-200" y="-200" width="1000" height="1000" fill="#fff"/>'
          f'<path d="{td}" transform="translate(-9 -8)" fill="#000"/></mask>')
    s += f'<g clip-path="url(#{cid})">{ov}'
    s += f'<path d="{td}" fill="#6A4E6E" opacity="0.16" mask="url(#{mid})"/>'
    s += ell(118, 262, 16, 22, 'fill="#FFFFFF" opacity="0.22"', 20)
    s += '</g>'
    s += path(td, stroke(P['line'], LW))
    # front foot (on top), toe lines
    s += part(ell_d(124, 380, 30, 11.5), P['fur'], P['furSh'], P['line'], sh=(-4, -5))
    s += path('M140,374 V382 M147,373 V381', stroke(P['line'], 2.2))
    return s


SH_NEAR = (120, 262)   # near (left) shoulder
SH_FAR = (190, 254)    # far (right) shoulder, behind the torso


def arm(pts, far=False, paw_r=13.5):
    base = P['furSh'] if far else P['fur']
    shade = '#CDB596' if far else P['furSh']
    s = tube(pts, 22, base, shade, P['line'])
    ex, ey = pts[-1]
    s += part(ell_d(ex, ey, paw_r, paw_r * 0.92), base, shade, P['line'], sh=(-3, -4))
    return s


# pose → (far arm points, near arm points, far arm drawn behind torso?, near arm drawn after head?)
ARMS = {
    'idle':  ([SH_FAR, (206, 288), (214, 314)], [SH_NEAR, (102, 292), (96, 316)]),
    'hold':  ([SH_FAR, (238, 236), (278, 186)], [SH_NEAR, (158, 280), (226, 252), (274, 204)]),
    'cheer': ([SH_FAR, (230, 210), (248, 152)], [SH_NEAR, (82, 216), (62, 160)]),
    'think': ([SH_FAR, (206, 288), (214, 314)], [SH_NEAR, (138, 258), (170, 232)]),
    'oops':  ([SH_FAR, (206, 288), (214, 314)], [SH_NEAR, (82, 240), (74, 200)]),
    'wave':  ([SH_FAR, (240, 224), (258, 150)], [SH_NEAR, (102, 292), (96, 316)]),
    'blow':  ([SH_FAR, (232, 250), (234, 222)], [SH_NEAR, (156, 270), (206, 230)]),
}


# ======================================================================= CARROT
def carrot_g():
    """The golden carrot in its own 0 0 80 90 frame (tip / bottom anchor at (40, 86))."""
    s = ''
    ln = '#9E6612'
    # leaves
    for (pts, col) in (([(40, 30), (26, 18), (18, 4), (30, 8), (40, 24)], '#8DBA6E'),
                       ([(40, 30), (56, 16), (66, 6), (60, 18), (44, 30)], '#8DBA6E'),
                       ([(40, 30), (34, 14), (40, 1), (47, 14), (42, 30)], '#A3CC82')):
        d = smooth_d(pts)
        s += part(d, col, '#6F9F55', '#4F7A42', sh=(-2, -2), w=2.6)
    s += path('M40,28 Q38,16 40,6 M40,29 Q30,20 22,8 M41,29 Q52,20 62,9', stroke('#5E8C4C', 1.6))
    body = smooth_d([(40, 87), (33, 76), (24, 58), (17, 42), (19, 32), (28, 25), (40, 24), (52, 25), (61, 32),
                     (63, 42), (56, 58), (47, 76)])
    ridges = ''.join(path(d, stroke('#C88A1F', 2.2)) for d in (
        'M22,46 Q27,48 31,46', 'M50,52 Q55,54 59,51', 'M27,62 Q31,64 35,62', 'M45,68 Q48,70 51,68', 'M35,78 Q38,79 41,78'))
    s += part(body, '#F5B83D', '#DE9A27', ln, sh=(-5, -4), w=3,
              hi=(29, 35, 6, 11, 25, '#FFE29A', 0.95), inner=ridges)
    s += ell(31, 33, 2.4, 4, 'fill="#FFFFFF" opacity="0.9"', 25)
    # tiny smile
    s += circ(34, 44, 2.4, 'fill="#5A3412"') + circ(47, 44, 2.4, 'fill="#5A3412"')
    s += circ(33.4, 43.2, 0.8, 'fill="#FFFFFF"') + circ(46.4, 43.2, 0.8, 'fill="#FFFFFF"')
    s += path('M37,49 Q40.5,52.5 44,49', stroke('#5A3412', 1.8))
    s += ell(29.5, 49, 3, 2, 'fill="#F28C7A" opacity="0.7"') + ell(51.5, 49, 3, 2, 'fill="#F28C7A" opacity="0.7"')
    # sparkle dots
    for (x, y, r) in ((11, 30, 3.4), (69, 40, 2.6), (14, 62, 2.2)):
        s += path(f'M{x},{y - r * 2} Q{x},{y} {x + r * 2},{y} Q{x},{y} {x},{y + r * 2} Q{x},{y} {x - r * 2},{y} Q{x},{y} {x},{y - r * 2} Z',
                  'fill="#FFF4C8" stroke="#E4B544" stroke-width="0.9" stroke-linejoin="round"')
    return s


# ======================================================================= MOMO FRAMES
def momo(mood):
    """Inner SVG for one Momo frame (300×400 coordinates)."""
    if mood == 'jump':
        return momo_jump()
    tilt = {'think': -7, 'oops': 8, 'cheer': -3, 'blow': 3}.get(mood, 0)
    ears = {'cheer': 'up', 'oops': 'oops', 'think': 'think', 'blow': 'munch', 'full_wave': 'up'}.get(mood, 'normal')
    pose = {'hold': 'hold', 'cheer': 'cheer', 'think': 'think', 'oops': 'oops', 'full_wave': 'wave', 'blow': 'blow'}.get(mood, 'idle')
    far, near = ARMS[pose]
    puff = 0.12 if mood == 'blow' else 0.0
    s = ''
    s += arm(far, far=True)
    s += BODY
    s += f'<g transform="rotate({f(tilt)} {HEAD_PIVOT[0]} {HEAD_PIVOT[1]})">' + head(face_key(mood), ears, puff) + '</g>'
    if mood == 'blow':
        # golden carrot held sideways, its tip in the mouth, leaves pointing right
        mx, my = rot((NOSE[0] + 4, NOSE[1] + 16), tilt, HEAD_PIVOT)
        s += f'<g transform="translate({f(mx)} {f(my)}) rotate(98) scale(1.2) translate(-40 -86)">{carrot_g()}</g>'
        # crumbs
        s += circ(mx - 16, my + 12, 2.6, 'fill="#F5B83D" stroke="#B67A16" stroke-width="1"')
        s += circ(mx - 8, my + 20, 2, 'fill="#F5B83D" stroke="#B67A16" stroke-width="1"')
    s += arm(near)
    if mood == 'full_wave':
        # little motion arcs beside the waving paw
        s += path('M276,128 Q286,140 284,156', stroke(P['line'], 3.2) + ' opacity="0.55"')
        s += path('M234,124 Q226,136 230,150', stroke(P['line'], 3.2) + ' opacity="0.55"')
    return s


def face_key(mood):
    return {'full_wave': 'happy'}.get(mood, mood)


def momo_jump():
    """Mid-air stretch: same feet anchor (the tucked feet float ≈ 30 px above it), body stretched up, both arms
    reaching up-right to paws ≈ (218, 52) and (244, 40), ears streaming back."""
    s = ''
    # far arm behind (the higher paw)
    s += arm([(194, 204), (226, 130), (244, 42)], far=True)
    # tail
    tp = []
    for k in range(16):
        a = 2 * math.pi * k / 16
        r = 20 + (3 if k % 2 == 0 else 0)
        tp.append((82 + r * math.cos(a), 300 + r * math.sin(a)))
    s += part(smooth_d(tp), P['tail'], '#EADCC6', P['line'], sh=(-5, -5))
    # back foot tucked under
    s += '<g transform="rotate(-18 168 352)">' + part(ell_d(168, 352, 26, 11.5), P['furSh'], '#CDB596', P['line'], sh=(-4, -5)) + '</g>'
    # stretched torso (the standing torso + overalls), lifted
    s += '<g transform="translate(150 300) scale(0.95 1.06) translate(-150 -300) translate(4 -40)">' + TORSO + '</g>'
    # front foot kicked back
    s += '<g transform="rotate(-32 110 350)">' + part(ell_d(110, 350, 30, 11.5), P['fur'], P['furSh'], P['line'], sh=(-4, -5)) + \
        path('M126,344 V352 M133,343 V351', stroke(P['line'], 2.2)) + '</g>'
    # head tilted back, looking up at the carrot; ears streaming back
    s += '<g transform="translate(2 -36) rotate(-12 150 236)">' + head('jump', 'back') + '</g>'
    # near arm in front
    s += arm([(178, 214), (206, 136), (218, 54)])
    # whoosh lines under the feet
    s += path('M84,384 H112 M128,392 H162 M182,382 H204', stroke(P['line'], 3.2) + ' opacity="0.4"')
    return s


def icon():
    s = ''
    gid = uid('g')
    s += (f'<defs><linearGradient id="{gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8CCBF0"/>'
          f'<stop offset="0.72" stop-color="#E6F5FB"/><stop offset="1" stop-color="#FCEFD8"/></linearGradient></defs>')
    s += f'<rect width="512" height="512" fill="url(#{gid})"/>'
    # sun
    s += circ(84, 86, 58, 'fill="#FFF1B8" opacity="0.6"') + circ(84, 86, 40, 'fill="#FFE58A" stroke="#F2C95A" stroke-width="4"')
    # clouds
    for (cx, cy, k) in ((250, 74, 1.0), (430, 120, 0.8)):
        s += path(f'M{cx - 50 * k},{cy + 14 * k} Q{cx - 56 * k},{cy - 8 * k} {cx - 30 * k},{cy - 8 * k} Q{cx - 22 * k},{cy - 34 * k} {cx + 4 * k},{cy - 22 * k} '
                  f'Q{cx + 28 * k},{cy - 38 * k} {cx + 40 * k},{cy - 8 * k} Q{cx + 62 * k},{cy - 4 * k} {cx + 52 * k},{cy + 14 * k} Z',
                  'fill="#FFFFFF" stroke="#C9DDEA" stroke-width="3" stroke-linejoin="round"')
    # hills
    s += path('M0,330 Q110,272 230,312 T512,292 V512 H0 Z', 'fill="#CFE0B0" stroke="#A9C28A" stroke-width="3"')
    # barn (muted brick-rose, cream trim) at the right, half behind the tower
    bx, by, bw = 392, 236, 170
    s += path(f'M{bx},{by + 40} L{bx + bw / 2},{by - 22} L{bx + bw},{by + 40} V{by + 150} H{bx} Z',
              'fill="#C98F80" stroke="#94604F" stroke-width="4" stroke-linejoin="round"')
    s += path(f'M{bx - 8},{by + 44} L{bx + bw / 2},{by - 30} L{bx + bw + 8},{by + 44}', stroke('#94604F', 14))
    s += path(f'M{bx - 8},{by + 44} L{bx + bw / 2},{by - 30} L{bx + bw + 8},{by + 44}', stroke('#FFF3DF', 8))
    s += path(f'M{bx + bw / 2 - 16},{by + 16} h32 v24 h-32 z', 'fill="#FFE3A8" stroke="#94604F" stroke-width="3"')
    dx0, dy0 = bx + 60, by + 74
    s += path(f'M{dx0},{dy0} h58 v76 h-58 z M{dx0},{dy0} l58,76 M{dx0 + 58},{dy0} l-58,76',
              'fill="#B87C6E" stroke="#FFF3DF" stroke-width="5" stroke-linejoin="round"')
    # fence + ground
    s += path('M0,380 Q256,356 512,372 V512 H0 Z', 'fill="#B9D39A" stroke="#93B477" stroke-width="3"')
    s += path('M0,474 Q256,462 512,470 V512 H0 Z', 'fill="#A3C283"')
    for (x, y) in ((40, 452), (210, 490), (470, 486), (120, 494)):
        s += circ(x, y, 5, 'fill="#FFFDF6" stroke="#D9C9A8" stroke-width="1.5"') + circ(x, y, 2, 'fill="#F4C542"')
    # crate tower (red bottom, yellow, blue top)
    cw, ch = 150, 96
    tx, base = 352, 470
    cols = [('#E84A4A', '#A8282E', '#F7A0A0'), ('#FFD23F', '#C99A12', '#FFEB9C'), ('#3C8DE8', '#1F5BA8', '#A6CCF5')]
    offs = [0, 6, -4]
    for i, (c0, c1, c2) in enumerate(cols):
        x = tx - cw / 2 + offs[i]
        y = base - (i + 1) * ch
        s += crate(x, y, cw, ch, c0, c1, c2)
    # golden carrot on top
    s += f'<g transform="translate({tx - 4 - 40 * 1.2} {base - 3 * ch - 86 * 1.2 + 4}) scale(1.2)">{carrot_g()}</g>'
    # Momo, waving, beside the tower
    s += f'<g transform="translate(-14 78) scale(1)">{momo("full_wave")}</g>'
    return s


def crate(x, y, w, h, c0, c1, c2):
    r = 0.16 * h
    s = ''
    d = f'M{f(x + r)},{f(y)} H{f(x + w - r)} Q{f(x + w)},{f(y)} {f(x + w)},{f(y + r)} V{f(y + h - r)} Q{f(x + w)},{f(y + h)} {f(x + w - r)},{f(y + h)} H{f(x + r)} Q{f(x)},{f(y + h)} {f(x)},{f(y + h - r)} V{f(y + r)} Q{f(x)},{f(y)} {f(x + r)},{f(y)} Z'
    inner = f'<rect x="{f(x)}" y="{f(y)}" width="{f(w)}" height="{f(h * 0.15)}" fill="{c2}"/>'
    for k in (1, 2):
        yy = y + h * 0.15 + (h * 0.85) * k / 3
        inner += path(f'M{f(x)},{f(yy)} H{f(x + w)}', stroke(c1, 3) + ' opacity="0.55"')
    inner += path(f'M{f(x + 14)},{f(y + h * 0.15)} V{f(y + h)} M{f(x + w - 14)},{f(y + h * 0.15)} V{f(y + h)}', stroke(c1, 3) + ' opacity="0.45"')
    for (nx, ny) in ((x + 7, y + h * 0.27), (x + w - 7, y + h * 0.27), (x + 7, y + h - 9), (x + w - 7, y + h - 9)):
        inner += circ(nx, ny, 3, f'fill="{c1}"')
    inner += path(f'M{f(x + 22)},{f(y + h * 0.15 + 8)} H{f(x + w * 0.5)}', stroke('#FFFFFF', 4) + ' opacity="0.45"')
    s += part(d, c0, c1, c1, sh=(-6, -6), w=5, inner=inner)
    return s


# ======================================================================= ROBIN / FLOWER / HEN
def robin(up=False):
    s = ''
    ln = '#6E5644'
    back, backSh = '#A88B73', '#957760'
    # tail
    s += part(smooth_d([(86, 60), (104, 34), (114, 30), (112, 40), (98, 66)]), back, backSh, ln, sh=(-2, -2), w=3.2)
    # wings up: the far wing behind the body
    if up:
        s += part(smooth_d([(66, 46), (78, 18), (96, 4), (100, 14), (90, 40), (76, 54)]), backSh, '#82664F', ln, sh=(-2, -2), w=3.2)
    # legs + toes
    for x in (54, 68):
        s += path(f'M{x},82 V91 M{x},91 l-5,2 M{x},91 l3,2.5 M{x},91 l-1.5,3', stroke('#C08455', 3))
    # body + head union (outline first, then the fills)
    body = ell_d(64, 60, 33, 26)
    headd = ell_d(40, 42, 22, 21)
    s += path(body, stroke(ln, 2 * 3.2)) + path(headd, stroke(ln, 2 * 3.2))
    cid = uid('c')
    s += f'<clipPath id="{cid}"><path d="{body}"/><path d="{headd}"/></clipPath>'
    s += path(body, f'fill="{back}"') + path(headd, f'fill="{back}"')
    s += f'<g clip-path="url(#{cid})">'
    s += ell(44, 64, 22, 20, 'fill="#F5C3A0"')        # peach breast
    s += ell(60, 84, 22, 9, 'fill="#FFF3E2"')         # cream belly
    s += ell(90, 72, 16, 14, f'fill="{backSh}"')      # shade lower-right
    s += ell(32, 30, 10, 6, 'fill="#FFFFFF" opacity="0.3"', -30)
    s += '</g>'
    # near wing
    if up:
        s += part(smooth_d([(58, 52), (64, 22), (80, 2), (88, 8), (84, 34), (72, 56)]), back, backSh, ln, sh=(-2, -3), w=3.2)
        s += path('M68,40 L78,16 M74,44 L84,22', stroke(ln, 1.8) + ' opacity="0.7"')
    else:
        s += part(smooth_d([(58, 56), (76, 46), (96, 52), (100, 64), (84, 70), (64, 68)]), back, backSh, ln, sh=(-2, -3), w=3.2)
        s += path('M78,60 L94,62 M74,64 L90,67', stroke(ln, 1.8) + ' opacity="0.7"')
    # beak (pointing left)
    if up:
        s += path('M22,38 L8,40 L20,44 Z', 'fill="#F0B65A" stroke="#A8743A" stroke-width="2" stroke-linejoin="round"')
        s += path('M20,46 L10,49 L22,50 Z', 'fill="#E89E4A" stroke="#A8743A" stroke-width="2" stroke-linejoin="round"')
    else:
        s += path('M22,38 L8,43 L22,48 Z', 'fill="#F0B65A" stroke="#A8743A" stroke-width="2" stroke-linejoin="round"')
    # eye + cheek
    if up:
        s += path('M28,38 Q33,32 38,38', stroke('#3A2E2A', 3))
    else:
        s += circ(33, 37, 4.6, 'fill="#3A2E2A"') + circ(31.6, 35.4, 1.6, 'fill="#FFFFFF"')
    s += ell(32, 48, 4, 2.6, 'fill="#F29A92" opacity="0.8"')
    return s


def flower():
    s = ''
    s += path('M24,26 Q23,36 24,46', stroke('#4F7A42', 5.4)) + path('M24,26 Q23,36 24,46', stroke('#7FB069', 2.6))
    s += part(smooth_d([(24, 40), (30, 34), (38, 33), (34, 40), (26, 42)]), '#8DBA6E', '#6F9F55', '#4F7A42', sh=(-1, -1), w=1.4)
    cx, cy = 24, 20
    for k in range(12):
        a = k * 30
        px, py = rot((cx, cy - 10.5), a, (cx, cy))
        s += ell(px, py, 3.8, 7, 'fill="#F7D774" stroke="#C99A36" stroke-width="1.2"', a)
    s += circ(cx, cy, 7.4, 'fill="#8A5A2E" stroke="#5E3B1C" stroke-width="1.4"')
    for (dx, dy) in ((-2.5, -2), (2, -2.5), (0, 1), (-3, 2.5), (3, 2)):
        s += circ(cx + dx, cy + dy, 0.9, 'fill="#5E3B1C"')
    s += circ(cx - 2.6, cy - 2.8, 1.8, 'fill="#FFFFFF" opacity="0.45"')
    return s


def hen():
    s = ''
    ln = '#B08F68'
    fur, sh = '#FFF6E6', '#EADBC0'
    # tail feathers (left)
    for (a, L) in ((-62, 30), (-38, 34), (-14, 28)):
        tip = rot((34, 62 - L), a, (34, 62))
        mid = rot((34, 62 - L * 0.55), a, (34, 62))
        l1, r1 = rot(mid, -14, (34, 62)), rot(mid, 14, (34, 62))
        s += part(smooth_d([(34, 64), l1, tip, r1]), fur, sh, ln, sh=(-2, -2), w=3.2)
    # legs
    for x in (50, 66):
        s += path(f'M{x},92 V103 M{x},103 l7,1.5 M{x},103 l-4,2', stroke('#E2A54C', 3.6))
    # comb (behind head)
    s += part(smooth_d([(80, 22), (80, 12), (87, 8), (91, 12), (95, 6), (102, 12), (101, 20), (92, 24)]),
              '#E58C8C', '#D27474', '#B05A5A', sh=(-2, -2), w=2.6)
    # body + head union
    body = ell_d(58, 68, 40, 30)
    headd = ell_d(90, 38, 18, 18)
    neck = smooth_d([(76, 40), (102, 46), (96, 70), (70, 74)])
    for d in (body, headd, neck):
        s += path(d, stroke(ln, 6.8))
    cid = uid('c')
    s += f'<clipPath id="{cid}"><path d="{body}"/><path d="{headd}"/><path d="{neck}"/></clipPath>'
    for d in (body, headd, neck):
        s += path(d, f'fill="{fur}"')
    s += f'<g clip-path="url(#{cid})">' + ell(72, 92, 46, 16, f'fill="{sh}"') + ell(42, 52, 14, 8, 'fill="#FFFFFF" opacity="0.8"', -20) + '</g>'
    # wing
    s += part(smooth_d([(36, 64), (56, 56), (74, 64), (68, 80), (48, 82)]), fur, sh, ln, sh=(-2, -3), w=3)
    s += path('M50,70 Q58,74 66,70 M48,76 Q56,79 63,76', stroke(ln, 1.8) + ' opacity="0.7"')
    # beak, wattle
    s += path('M105,34 L116,39 L105,44 Z', 'fill="#F2B44E" stroke="#B67A2A" stroke-width="2.2" stroke-linejoin="round"')
    s += part(smooth_d([(102, 45), (108, 47), (106, 56), (101, 53)]), '#E58C8C', '#D27474', '#B05A5A', sh=(-1, -1), w=2)
    # eye + cheek
    s += circ(95, 34, 4, 'fill="#3A2E2A"') + circ(93.8, 32.6, 1.4, 'fill="#FFFFFF"')
    s += ell(92, 44, 4.2, 2.6, 'fill="#F2A5A0" opacity="0.85"')
    return s


# ======================================================================= MAIN
def reset():
    _ids[0] = 0


def main():
    global BODY, TORSO
    MOODS = ['idle', 'blink', 'talk', 'happy', 'cheer', 'think', 'oops', 'hold', 'blow', 'jump', 'full_wave']
    for m in MOODS:
        reset()
        _ids[0] = 1000                      # body ids fixed so the body base string is identical in every frame
        BODY = body_base()
        TORSO = torso_group()
        _ids[0] = 0
        write(f'characters/momo_{m}.svg', svg(300, 400, momo(m)))
    reset()
    write('characters/carrot.svg', svg(80, 90, carrot_g()))
    reset()
    write('characters/bird.svg', svg(120, 100, robin(False)))
    reset()
    write('characters/bird_up.svg', svg(120, 100, robin(True)))
    reset()
    write('characters/flower.svg', svg(48, 48, flower()))
    reset()
    write('characters/hen.svg', svg(120, 110, hen()))
    reset()
    _ids[0] = 1000
    BODY = body_base()
    TORSO = torso_group()
    _ids[0] = 0
    write('icon.svg', svg(512, 512, icon()))
    print('art written to', OUT)


def torso_group():
    """Torso + overalls only (for the jump frame, which re-uses it stretched)."""
    keep = _ids[0]
    _ids[0] = 2000
    full = body_base()
    _ids[0] = keep
    # the body base = tail part, back foot part, torso block, front foot part; pick out the torso block
    a = full.index('<path d="' + torso_d() + '" fill="' + P['fur'] + '"/>')
    b = full.rindex(path(torso_d(), stroke(P['line'], LW))) + len(path(torso_d(), stroke(P['line'], LW)))
    return full[a:b]


BODY = ''
TORSO = ''

if __name__ == '__main__':
    main()
