#!/usr/bin/env python3
"""Character art generator for Pudi's Peekaboo Bakery (character artist A). 100 % original vector art.

Writes (relative to game/assets/default/):
  characters/pudi_{idle,blink,talk,happy,cheer,think,oops,wave,point,dance,beat}.svg + pudi_full_wave.svg
        0 0 300 300, FEET ANCHOR (150,292). Pudi (a small round dove-grey puppy with long darker floppy ears, a cream
        muzzle, a tall puffy white chef's hat and a cream apron with slate piping + a heart pocket) sits facing RIGHT in
        3/4 view, eyes on the viewer, and holds a wooden spoon.
        Head, hat, body, apron and feet are IDENTICAL in every frame; only eyes, mouth, brows, the ear flop, the front
        paws + spoon and the tail change. beat = PEEKABOO (both paws over the eyes); full_wave = title pose beside a
        cream mixing bowl with a red cookie buddy peeking out.
        docs/art/pudi_hand.json gives per frame the spoon bowl, both paws, the hat top and the eye.
  characters/hedgehog.svg, hedgehog_ball.svg   0 0 160 120, bottom anchor (80,116), facing right
  characters/sparrow.svg, sparrow_sing.svg     0 0 120 100, feet anchor (60,96), facing LEFT
  icon.svg                                     0 0 512 512, full bleed, opaque, no text: Pudi + bowl + red cookie buddy

Usage: python3 tools/art_pudi.py [outDir]
Style (docs/DESIGN.md section 3): flat cartoon, ~4 px outline (at 256) in a darker tone (never black), one-step cel
shade (lower right) + one soft highlight (upper left); no <text>/fonts/scripts/external refs, no filters.
Deterministic: re-running gives byte-identical files.
"""
import json
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'game', 'assets', 'default')
HAND_JSON = os.path.join(ROOT, 'docs', 'art', 'pudi_hand.json')
LW = 4.6  # outline width at viewBox 300 (= 4 px at 256)

P = {  # Pudi palette (DESIGN.md section 0.6) — never an answer colour
    'fur': '#BDB7C9', 'sh': '#9E98AE', 'line': '#5F5A70', 'farFur': '#ADA7BB', 'farSh': '#938DA4',
    'ear': '#8E889E', 'earSh': '#787290', 'bean': '#E9B7B0',
    'cream': '#FBF3E6', 'creamSh': '#E6D9C4', 'creamLine': '#ADA28E',
    'cheek': '#F2A99A', 'pupil': '#2F2A3A', 'white': '#FFFFFF', 'mouth': '#7A3A3C', 'tongue': '#EE8F8A',
    'nose': '#3E2E26',
    'hat': '#FFFFFF', 'hatSh': '#E3E6EE', 'hatLine': '#A9AFC2',
    'apron': '#FFF8EC', 'apronSh': '#ECE1CD', 'slate': '#5B6478', 'slateD': '#434A5C',
    'wood': '#D9B48A', 'woodSh': '#BF9466', 'woodLine': '#9E7550',
}
BOWL = ('#FFF6E6', '#EADBC0', '#B89B72')            # cream mixing bowl (neutral)
RED = ('#E84A4A', '#A8282E', '#F7A0A0')             # the red cookie buddy's icing
DOUGH = ('#E2B27A', '#B9814A', '#8E5F3A')           # cookie rim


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


def rect(x, y, w, h, r=0, a=''):
    return f'<rect x="{f(x)}" y="{f(y)}" width="{f(w)}" height="{f(h)}" rx="{f(r)}" {a}/>'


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


class Doc:
    """Collects <defs> with unique ids (the prefix lets several drawings share one file, e.g. the icon)."""

    def __init__(self, prefix='k'):
        self.prefix, self.defs, self.n = prefix, [], 0

    def uid(self, k='g'):
        self.n += 1
        return f'{self.prefix}{k}{self.n}'

    def clip(self, inner):
        cid = self.uid('c')
        self.defs.append(f'<clipPath id="{cid}">{inner}</clipPath>')
        return cid

    def shaded(self, tpl, base, shade, line, dx=-10, dy=-9, w=LW, hi=None):
        """One-step cel shade: shape in shade colour, base colour shifted up-left inside it, outline on top.
        tpl is an element string with '{a}' where the attributes go."""
        cid = self.clip(tpl.format(a=''))
        out = tpl.format(a=f'fill="{shade}"')
        out += (f'<g clip-path="url(#{cid})"><g transform="translate({f(dx)},{f(dy)})">'
                f'{tpl.format(a=f"fill=\"{base}\"")}</g>')
        if hi:
            out += hi
        out += '</g>'
        out += tpl.format(a=f'fill="none" stroke="{line}" stroke-width="{f(w)}" stroke-linejoin="round"')
        return out


def ptsd(pts, close=True):
    """Smooth path through points (Catmull-Rom → cubic Bézier)."""
    n = len(pts)
    d = f'M{f(pts[0][0])},{f(pts[0][1])}'
    rng = range(n) if close else range(n - 1)
    for i in rng:
        p0 = pts[(i - 1) % n] if close or i > 0 else pts[0]
        p1 = pts[i]
        p2 = pts[(i + 1) % n]
        p3 = pts[(i + 2) % n] if close or i + 2 < n else pts[-1]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += f' C{f(c1[0])},{f(c1[1])} {f(c2[0])},{f(c2[1])} {f(p2[0])},{f(p2[1])}'
    return d + (' Z' if close else '')


def tube(d, wout, col_line, col_fill, lw=LW):
    """A round-capped tube along path d: outline stroke underneath, fill stroke on top."""
    return path(d, st(col_line, wout)) + path(d, st(col_fill, wout - 2 * lw))


def star4(x, y, s, fill='#FFF6C8', line='#E2C86A', w=1.6):
    return path(f'M{f(x)},{f(y - s)} L{f(x + s * 0.3)},{f(y - s * 0.3)} L{f(x + s)},{f(y)} L{f(x + s * 0.3)},{f(y + s * 0.3)} '
                f'L{f(x)},{f(y + s)} L{f(x - s * 0.3)},{f(y + s * 0.3)} L{f(x - s)},{f(y)} L{f(x - s * 0.3)},{f(y - s * 0.3)} Z',
                f'fill="{fill}" stroke="{line}" stroke-width="{f(w)}" stroke-linejoin="round"')


def scallop(cx, cy, rx, ry, n, bulge=0.62, a0=-90):
    """A puffy cloud / wool outline: n points on an ellipse joined by outward arcs."""
    pts = [(cx + rx * math.cos(math.radians(a0 + 360 * i / n)), cy + ry * math.sin(math.radians(a0 + 360 * i / n)))
           for i in range(n)]
    d = f'M{f(pts[0][0])},{f(pts[0][1])}'
    for i in range(n):
        x0, y0 = pts[i]
        x1, y1 = pts[(i + 1) % n]
        r = math.hypot(x1 - x0, y1 - y0) * bulge
        d += f' A{f(r)},{f(r)} 0 0 1 {f(x1)},{f(y1)}'
    return d + ' Z'


def poly(pts):
    return 'M' + ' L'.join(f'{f(x)},{f(y)}' for x, y in pts) + ' Z'



def blob(doc, d, base, shade, line, dx, dy, w=LW, hi=''):
    """Cel-shaded UNION of the sub-paths in d (e.g. several circles): fat outline stroke underneath, fills on top,
    so the inner overlaps never show a line."""
    cid = doc.clip(f'<path d="{d}"/>')
    o = path(d, f'fill="{line}" stroke="{line}" stroke-width="{f(2 * w)}" stroke-linejoin="round"')
    o += path(d, f'fill="{shade}"')
    o += (f'<g clip-path="url(#{cid})"><g transform="translate({f(dx)},{f(dy)})">{path(d, f"fill=\"{base}\"")}</g>'
          f'{hi}</g>')
    return o


def circs(lst):
    return ' '.join(f'M{f(cx - r)},{f(cy)} a{f(r)},{f(r)} 0 1 0 {f(2 * r)},0 a{f(r)},{f(r)} 0 1 0 {f(-2 * r)},0 Z'
                    for cx, cy, r in lst)


def heart(cx, cy, s):
    """Heart outline path centred at (cx, cy), about 2s wide."""
    return (f'M{f(cx)},{f(cy + s * 0.9)} C{f(cx - s * 1.3)},{f(cy + s * 0.1)} {f(cx - s * 0.9)},{f(cy - s * 0.95)} '
            f'{f(cx)},{f(cy - s * 0.35)} C{f(cx + s * 0.9)},{f(cy - s * 0.95)} {f(cx + s * 1.3)},{f(cy + s * 0.1)} '
            f'{f(cx)},{f(cy + s * 0.9)} Z')


# ======================================================================= PUDI
# head: a wide soft puppy head (cheeks fuller low), centre ≈ (150,128), y 62..198
HEAD = [(150, 62), (186, 66), (214, 82), (229, 108), (232, 138), (224, 166), (202, 189), (170, 199), (134, 198),
        (102, 188), (79, 166), (70, 136), (76, 106), (96, 80), (120, 66)]
MUZZLE = (181, 163, 35, 25)        # cream snout, x 146-216, y 138-188
NOSE = (193, 149)
MOUTH = (190, 168)
EYE_N = (136, 122, 17)             # near eye (viewer's left, bigger)
EYE_F = (199, 117, 13.5)           # far eye (towards the pots)
BODY = (148, 242, 48, 45)          # x 100-196, y 197-287
SH_F = (170, 216)                  # far shoulder (behind the body)
SH_N = (178, 220)                  # near shoulder (in front)
ARM_W = 23                         # arm tube outer width
PAW_R = 12.5
SPOON_L = 60                       # paw centre → spoon bowl centre
HAT_ROT = -5                       # the chef's hat leans back a touch
HAT_TOP = 7                        # visible top of the hat (outline incl.), viewBox px

# ear: local shape hanging DOWN from its root (0,0); rotated per pose (+ = clockwise on screen)
EAR = [(0, -2), (13, 2), (19, 20), (16, 46), (7, 72), (-8, 83), (-23, 77), (-29, 55), (-25, 27), (-14, 6)]
EAR_N = (96, 86)
EAR_F = (206, 78)

REST_F = [SH_F, (198, 236), (212, 252)]            # far paw resting on the lap, peeking past the apron
# per pose: far arm (pts, spoon angle | None, paw kind), near arm (pts, spoon angle | None, paw kind)
# paw kind: 'paw' (gripping / resting), 'open' (waving pad), 'cover' (back of the paw over an eye: peekaboo)
ARMS = {
    'idle':  (REST_F, None, 'paw',   [SH_N, (192, 244), (206, 252)], -62, 'paw'),
    'talk':  (REST_F, None, 'paw',   [SH_N, (204, 232), (222, 218)], -68, 'paw'),
    'happy': (REST_F, None, 'paw',   [SH_N, (198, 236), (214, 238)], -52, 'paw'),
    'cheer': ([(122, 214), (96, 186), (84, 150)], None, 'open', [SH_N, (212, 190), (226, 154)], -72, 'paw'),
    'think': (REST_F, None, 'paw',   [SH_N, (204, 240), (222, 238)], -122, 'paw'),
    'oops':  (REST_F, None, 'paw',   [SH_N, (210, 214), (230, 198)], -58, 'paw'),
    'wave':  ([SH_F, (200, 228), (218, 238)], -44, 'paw', [SH_N, (218, 194), (234, 150)], None, 'open'),
    'point': (REST_F, None, 'paw',   [SH_N, (210, 210), (228, 196)], -38, 'paw'),
    'dance': (REST_F, None, 'paw',   [SH_N, (214, 192), (224, 156)], -84, 'paw'),
    'beat':  ([(192, 212), (236, 182), (208, 122)], -46, 'cover', [(150, 214), (104, 186), (132, 126)], None, 'cover'),
    'full_wave': ([SH_F, (200, 232), (208, 240)], None, 'paw', [SH_N, (214, 192), (228, 152)], None, 'open'),
    'icon':  (REST_F, None, 'paw',   [SH_N, (212, 196), (226, 160)], -66, 'paw'),
}
ARMS['blink'] = ARMS['idle']

POSES = {
    #             eyes      mouth     brows    look      ears (near, far)  tail
    'idle':      ('open',   'smile',  None,    (1, 2),   (0, 0),           'rest'),
    'blink':     ('closed', 'smile',  None,    (1, 2),   (0, 0),           'rest'),
    'talk':      ('open',   'talk',   None,    (1, 2),   (4, -4),          'rest'),
    'happy':     ('wide',   'tongue', None,    (0, 1),   (14, -12),        'up'),
    'cheer':     ('happy',  'big',    None,    (0, 0),   (26, -24),        'up'),
    'think':     ('look',   'hmm',    (0, 6),  (4, -5),  (6, -2),          'rest'),
    'oops':      ('wide',   'o',      (7, 0),  (-1, 1),  (-4, -34),        'rest'),
    'wave':      ('open',   'big',    None,    (1, 2),   (10, -8),         'up'),
    'point':     ('look',   'talk',   (4, 4),  (5, -3),  (4, -6),          'rest'),
    'dance':     ('happy',  'tongue', None,    (0, 0),   (52, -50),        'wag'),
    'beat':      ('closed', 'big',    None,    (0, 0),   (16, -16),        'wag'),
    'full_wave': ('wide',   'big',    None,    (1, 2),   (12, -10),        'up'),
    'icon':      ('happy',  'big',    None,    (0, 0),   (10, -8),         'up'),
}


def eye(cx, cy, r, mode='open', look=(0, 2)):
    o = ''
    if mode in ('open', 'wide', 'look'):
        rr = r * (1.06 if mode == 'wide' else 1)
        o += ell(cx, cy, rr * 0.92, rr * 1.04, f'fill="{P["pupil"]}"')
        px, py = cx + look[0] * 0.5, cy + look[1] * 0.5
        o += circ(px - rr * 0.3, py - rr * 0.36, rr * 0.36, 'fill="#FFFFFF"')
        o += circ(px + rr * 0.34, py + rr * 0.34, rr * 0.15, 'fill="#FFFFFF"')
        o += ell(cx, cy + rr * 0.55, rr * 0.5, rr * 0.2, 'fill="#6C6488" opacity=".55"')
    elif mode == 'closed':          # gentle U: blink
        o += path(f'M{f(cx - r * 0.85)},{f(cy)} Q{f(cx)},{f(cy + r * 0.7)} {f(cx + r * 0.85)},{f(cy)}', st(P['pupil'], 4.8))
    elif mode == 'happy':           # ^ arcs
        o += path(f'M{f(cx - r * 0.85)},{f(cy + r * 0.34)} Q{f(cx)},{f(cy - r * 0.95)} {f(cx + r * 0.85)},{f(cy + r * 0.34)}',
                  st(P['pupil'], 5.4))
    return o


def mouth(mode):
    mx, my = MOUTH
    line = P['line']
    w = f'M{mx - 13},{my - 3} Q{mx - 7},{my + 5} {mx},{my - 2} Q{mx + 7},{my + 5} {mx + 13},{my - 4}'
    if mode == 'smile':     # the puppy "w"
        return path(w, st(line, 3.6))
    if mode == 'talk':
        o = path(f'M{mx - 11},{my - 3} Q{mx},{my - 5} {mx + 11},{my - 4} Q{mx + 10},{my + 12} {mx},{my + 13} '
                 f'Q{mx - 10},{my + 12} {mx - 11},{my - 3} Z', fl(P['mouth'], line, 3.2))
        o += ell(mx, my + 8, 6.4, 3.6, f'fill="{P["tongue"]}"')
        return o
    if mode in ('big', 'tongue'):
        ww, h = 16, 15
        o = path(f'M{f(mx - ww)},{f(my - 4)} Q{mx},{f(my - 1)} {f(mx + ww)},{f(my - 6)} '
                 f'Q{f(mx + ww * 0.8)},{f(my + h)} {mx},{f(my + h)} Q{f(mx - ww * 0.8)},{f(my + h)} {f(mx - ww)},{f(my - 4)} Z',
                 fl(P['mouth'], line, 3.2))
        if mode == 'tongue':
            o += path(f'M{mx - 8},{my + 6} Q{mx - 9},{my + 24} {mx},{my + 24} Q{mx + 9},{my + 24} {mx + 8},{my + 6} Z',
                      fl(P['tongue'], '#C9645A', 2.8))
            o += path(f'M{mx},{my + 9} L{mx},{my + 17}', st('#C9645A', 2.2))
        else:
            o += ell(mx, my + h - 5, 8, 4, f'fill="{P["tongue"]}"')
        return o
    if mode == 'o':
        return ell(mx + 1, my + 3, 5.8, 7, fl(P['mouth'], line, 3))
    if mode == 'hmm':
        return path(f'M{mx - 11},{my + 2} Q{mx - 5},{my - 3} {mx},{my + 1} Q{mx + 5},{my + 5} {mx + 11},{my}', st(line, 3.6))
    return ''


def ear(doc, root, ang, far=False):
    sx = -0.86 if far else 1      # the far ear is mirrored (hangs to the right) and a bit smaller
    pts = [rot(root[0] + x * sx, root[1] + y * abs(sx), ang, *root) for (x, y) in EAR]
    d = ptsd(pts)
    base, sh = (P['earSh'], '#6A6482') if far else (P['ear'], P['earSh'])
    return doc.shaded(f'<path d="{d}" {{a}}/>', base, sh, P['line'], dx=-5 * sx, dy=-4)


def chef_hat(doc):
    """Tall puffy white toque: a union of puffs over a pleated band, leaning back a touch."""
    puff = circs([(124, 50, 21), (151, 36, 25), (178, 48, 21), (138, 62, 16), (166, 62, 16)])
    o = blob(doc, puff, P['hat'], P['hatSh'], P['hatLine'], dx=-8, dy=-7, w=4)
    o += path('M139,60 Q134,46 141,31 M165,60 Q169,48 163,35', st(P['hatLine'], 2.6) + ' opacity=".7"')
    band = 'M113,62 Q152,54 191,62 L191,84 Q152,77 113,84 Z'
    o += doc.shaded(f'<path d="{band}" {{a}}/>', P['hat'], P['hatSh'], P['hatLine'], dx=-6, dy=-3, w=4)
    for x in (128, 143, 158, 174):
        o += path(f'M{x},{63 - (x - 152) * 0 - 2} L{x},{79}', st(P['hatSh'], 2.6))
    return f'<g transform="rotate({HAT_ROT} 152 80)">{o}</g>'


def head(doc, pose):
    eyes, mo, brows, look, (ean, eaf), _ = POSES[pose]
    o = ''
    hd = ptsd(HEAD)
    hi = ell(104, 104, 14, 7, 'fill="#FFFFFF" opacity=".32" transform="rotate(-42 104 104)"')
    o += doc.shaded(f'<path d="{hd}" {{a}}/>', P['fur'], P['sh'], P['line'], dx=-12, dy=-11, hi=hi)
    mx, my, mrx, mry = MUZZLE
    o += doc.shaded(f'<ellipse cx="{mx}" cy="{my}" rx="{mrx}" ry="{mry}" {{a}}/>', P['cream'], P['creamSh'], P['creamLine'],
                    dx=-6, dy=-6, w=3)
    o += ell(118, 152, 13, 8, f'fill="{P["cheek"]}" opacity=".85"')
    o += ell(222, 146, 6.5, 5.5, f'fill="{P["cheek"]}" opacity=".85"')
    nx, ny = NOSE
    o += path(f'M{nx - 11},{ny - 4} Q{nx},{ny - 10} {nx + 11},{ny - 4} Q{nx + 10},{ny + 7} {nx},{ny + 8} Q{nx - 10},{ny + 7} {nx - 11},{ny - 4} Z',
              f'fill="{P["nose"]}"')
    o += ell(nx - 3, ny - 3, 3.8, 2, 'fill="#FFFFFF" opacity=".6"')
    o += path(f'M{nx},{ny + 8} L{MOUTH[0]},{MOUTH[1] - 2}', st(P['line'], 3))
    o += mouth(mo)
    o += eye(*EYE_N, mode=eyes, look=look)
    o += eye(*EYE_F, mode=eyes, look=(look[0] * 0.8, look[1] * 0.8))
    if brows:
        for (cx, cy, r), lift in zip((EYE_N, EYE_F), brows):
            y = cy - r - 8 - lift
            o += path(f'M{f(cx - 7)},{f(y + 3)} Q{f(cx)},{f(y - 3)} {f(cx + 7)},{f(y + 3)}', st(P['line'], 3.6))
    o += chef_hat(doc)
    far_ear = ear(doc, EAR_F, eaf, far=True)
    near_ear = ear(doc, EAR_N, ean)
    return far_ear, o + near_ear


def spoon(px, py, ang):
    """A wooden spoon gripped at (px, py) pointing at ang. Returns svg and the bowl centre."""
    a = math.radians(ang)
    tx, ty = math.cos(a), math.sin(a)
    bx, by = px - tx * 12, py - ty * 12
    ex, ey = px + tx * (SPOON_L - 12), py + ty * (SPOON_L - 12)
    d = f'M{f(bx)},{f(by)} L{f(ex)},{f(ey)}'
    o = path(d, st(P['woodLine'], 11.5)) + path(d, st(P['wood'], 6.2))
    cx, cy = px + tx * SPOON_L, py + ty * SPOON_L
    tr = f'transform="rotate({f(ang)} {f(cx)} {f(cy)})"'
    o += ell(cx, cy, 14.5, 10.5, fl(P['wood'], P['woodLine'], 3.4) + ' ' + tr)
    o += ell(cx + tx * 1.5, cy + ty * 1.5, 9.5, 6.4, f'fill="{P["woodSh"]}" {tr}')
    o += ell(cx - tx * 3 - 2, cy - ty * 3 - 2, 3.4, 2, f'fill="#F6E3C8" {tr}')
    return o, (cx, cy)


def paw(hx, hy, tx, ty, far=False):
    fur = P['farFur'] if far else P['fur']
    o = circ(hx, hy, PAW_R, fl(fur, P['line'], 3.8))
    for s in (-1, 1):
        ox, oy = hx + tx * 5 + (-ty) * s * 3.2, hy + ty * 5 + tx * s * 3.2
        o += path(f'M{f(ox)},{f(oy)} L{f(ox + tx * 5)},{f(oy + ty * 5)}', st(P['line'], 2.4) + ' opacity=".8"')
    return o


def cover_paw(hx, hy, rx, ry, ang, far=False):
    """The back of a paw held flat over an eye (fingers pointing up)."""
    fur = P['farFur'] if far else P['fur']
    g = ell(0, 0, rx, ry, fl(fur, P['line'], 3.8))
    g += ell(-rx * 0.3, -ry * 0.35, rx * 0.4, ry * 0.22, 'fill="#FFFFFF" opacity=".28"')
    for x in (-rx * 0.38, 0, rx * 0.38):
        g += path(f'M{f(x)},{f(-ry + 1)} L{f(x)},{f(-ry + 8)}', st(P['line'], 2.6) + ' opacity=".85"')
    return f'<g transform="translate({f(hx)},{f(hy)}) rotate({f(ang)})">{g}</g>'


def arm(pts, sang, kind, far=False):
    """Front leg tube through pts + paw (+ spoon behind the paw). Returns svg and the spoon bowl centre (or None)."""
    d = ptsd(pts, close=False)
    fur = P['farFur'] if far else P['fur']
    o = tube(d, ARM_W + (4 if kind == 'cover' else 0), P['line'], fur)
    hx, hy = pts[-1]
    ex, ey = pts[-2]
    ln = math.hypot(hx - ex, hy - ey) or 1
    tx, ty = (hx - ex) / ln, (hy - ey) / ln
    tip = None
    if sang is not None:
        sk, tip = spoon(hx, hy, sang)
        o += sk
    if kind == 'open':
        o += circ(hx, hy, PAW_R + 2.5, fl(fur, P['line'], 3.8))
        o += ell(hx, hy + 2.5, 6.4, 5, f'fill="{P["bean"]}"')
        for a in (-40, 0, 40):
            c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
            dx, dy = tx * c - ty * s, tx * s + ty * c
            o += circ(hx + dx * 8.6, hy + dy * 8.6 + 1, 2.6, f'fill="{P["bean"]}"')
    elif kind == 'cover':
        o += cover_paw(hx, hy, 19.5 if far else 23, 17 if far else 20, 8 if far else -10, far)
    else:
        o += paw(hx, hy, tx, ty, far)
    return o, tip


TAILS = {
    'rest': [(104, 258), (86, 254), (74, 240), (74, 224)],
    'up':   [(104, 256), (88, 246), (82, 228), (88, 212)],
    'wag':  [(104, 256), (84, 238), (86, 218), (100, 206)],
}


def tail(kind):
    pts = TAILS[kind]
    o = tube(ptsd(pts, close=False), 19, P['line'], P['fur'])
    x, y = pts[-1]
    o += circ(x, y, 5.4, f'fill="{P["cream"]}"')
    if kind == 'wag':
        o += path('M70,206 Q64,218 68,232 M80,190 Q70,198 70,210', st(P['line'], 3.2) + ' opacity=".7"')
    return o


def legs(doc):
    """(far foot behind the body, near haunch, near foot in front of the apron). Identical in every frame."""
    far = ell(196, 284, 16, 8, fl(P['farFur'], P['line'], 3.8))
    hi = ell(114, 250, 8, 4.5, 'fill="#FFFFFF" opacity=".22" transform="rotate(-36 114 250)"')
    haunch = doc.shaded('<ellipse cx="124" cy="262" rx="27" ry="25" {a}/>', P['fur'], P['sh'], P['line'], dx=-6, dy=-7, hi=hi)
    foot = ell(150, 284, 23, 8.4, fl(P['fur'], P['line'], 3.8))
    foot += path('M162,280 L164,287 M154,279 L155,287', st(P['line'], 2.4) + ' opacity=".8"')
    return far, haunch, foot


APRON = [(148, 203), (190, 199), (193, 236), (208, 274), (186, 285), (134, 286), (110, 276), (127, 236), (146, 236)]


def apron(doc):
    """Cream apron: bib + flared skirt, slate piping all round, slate waist tie, heart-shaped pocket (outline only)."""
    d = poly(APRON)
    cid = doc.clip(f'<path d="{d}"/>')
    o = path(d, f'fill="{P["apron"]}"')
    o += (f'<g clip-path="url(#{cid})"><path d="M180,190 L230,190 L230,300 L120,300 Z" fill="{P["apronSh"]}" opacity=".9"/>'
          f'<path d="M100,292 Q160,272 220,288 L220,300 L100,300 Z" fill="{P["apronSh"]}"/></g>')
    o += path(d, f'fill="none" stroke="{P["slate"]}" stroke-width="4.2" stroke-linejoin="round"')
    o += path('M128,240 Q160,236 193,240', st(P['slate'], 5.4))
    o += path('M126,240 Q114,246 108,256 M128,242 Q120,252 120,262', st(P['slate'], 3.4))   # tie ends at the back
    o += path(heart(162, 262, 9.5), f'fill="none" stroke="{P["slate"]}" stroke-width="3" stroke-linejoin="round"')
    return o


def body(doc):
    bx, by, brx, bry = BODY
    return doc.shaded(f'<ellipse cx="{bx}" cy="{by}" rx="{brx}" ry="{bry}" {{a}}/>', P['fur'], P['sh'], P['line'],
                      dx=-11, dy=-9)


# ---------------------------------------------------------------- bakery props (title pose + icon)
def cookie(doc, cx, cy, r, face='peek'):
    """A round iced cookie buddy: dough rim, red icing with a drippy edge, sprinkles, a cute face."""
    lw = max(2.4, r * 0.1)
    o = doc.shaded(f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}" {{a}}/>', DOUGH[0], DOUGH[1], DOUGH[2],
                   dx=-r * 0.12, dy=-r * 0.12, w=lw)
    ic = scallop(cx, cy - r * 0.03, r * 0.8, r * 0.8, 16, 0.52)
    hi = ell(cx - r * 0.34, cy - r * 0.42, r * 0.26, r * 0.13, f'fill="{RED[2]}" transform="rotate(-35 {f(cx - r * 0.34)} {f(cy - r * 0.42)})"')
    o += doc.shaded(f'<path d="{ic}" {{a}}/>', RED[0], '#CC3A3E', RED[1], dx=-r * 0.08, dy=-r * 0.1, w=lw * 0.8, hi=hi)
    for (ax, ay, ang) in ((0.42, -0.3, 30), (-0.05, -0.55, -20), (0.5, 0.28, -50), (-0.52, 0.12, 70)):
        x, y = cx + ax * r, cy + ay * r
        a = math.radians(ang)
        dx, dy = math.cos(a) * r * 0.07, math.sin(a) * r * 0.07
        o += path(f'M{f(x - dx)},{f(y - dy)} L{f(x + dx)},{f(y + dy)}', st('#FFF6E6', max(1.8, r * 0.06)))
    ey = cy - r * 0.08
    for sx in (-1, 1):
        ex = cx + sx * r * 0.28
        if face == 'happy':
            o += path(f'M{f(ex - r * 0.11)},{f(ey + r * 0.04)} Q{f(ex)},{f(ey - r * 0.14)} {f(ex + r * 0.11)},{f(ey + r * 0.04)}',
                      st(P['pupil'], max(2.4, r * 0.075)))
        else:
            o += ell(ex, ey, r * 0.1, r * 0.13, f'fill="{P["pupil"]}"')
            o += circ(ex - r * 0.035, ey - r * 0.05, r * 0.042, 'fill="#FFFFFF"')
        o += ell(cx + sx * r * 0.47, ey + r * 0.2, r * 0.1, r * 0.06, f'fill="{RED[2]}"')
    o += path(f'M{f(cx - r * 0.16)},{f(ey + r * 0.18)} Q{f(cx)},{f(ey + r * 0.36)} {f(cx + r * 0.16)},{f(ey + r * 0.18)}',
              st('#6E1E22', max(2, r * 0.07)))
    return o


def bowl_back(cx, rim, w):
    ry = w * 0.13
    return ell(cx, rim, w / 2, ry, fl(BOWL[1], BOWL[2], max(3, w * 0.04))) + ell(cx, rim + ry * 0.25, w / 2 - w * 0.07, ry * 0.62, 'fill="#DCC9A8"')


def bowl_front(doc, cx, rim, w, h):
    a, ry = w / 2, w * 0.13
    lw = max(3, w * 0.045)
    d = (f'M{f(cx - a)},{f(rim)} Q{f(cx - a * 0.96)},{f(rim + h)} {f(cx)},{f(rim + h)} '
         f'Q{f(cx + a * 0.96)},{f(rim + h)} {f(cx + a)},{f(rim)} A{f(a)},{f(ry)} 0 0 1 {f(cx - a)},{f(rim)} Z')
    cid = doc.clip(f'<path d="{d}"/>')
    hi = path(f'M{f(cx - a * 0.7)},{f(rim + h * 0.3)} Q{f(cx - a * 0.6)},{f(rim + h * 0.62)} {f(cx - a * 0.36)},{f(rim + h * 0.78)}',
              st('#FFFFFF', max(3, w * 0.04)) + ' opacity=".8"')
    o = path(d, f'fill="{BOWL[1]}"')
    o += (f'<g clip-path="url(#{cid})"><g transform="translate({f(-w * 0.1)},{f(-h * 0.06)})">{path(d, f"fill=\"{BOWL[0]}\"")}</g>'
          f'{path(f"M{f(cx - a - 4)},{f(rim + ry + h * 0.22)} Q{f(cx)},{f(rim + ry * 2.2 + h * 0.22)} {f(cx + a + 4)},{f(rim + ry + h * 0.22)}", st("#E7CDA2", max(4, h * 0.12)))}'
          f'{hi}</g>')
    o += path(d, f'fill="none" stroke="{BOWL[2]}" stroke-width="{f(lw)}" stroke-linejoin="round"')
    o += path(f'M{f(cx + a - 2)},{f(rim + 3)} A{f(a - 2)},{f(ry - 1)} 0 0 1 {f(cx - a + 2)},{f(rim + 3)}',
              st('#FFFFFF', max(2, w * 0.022)) + ' opacity=".9"')
    return o


def cookie_hands(cx, y, dxs, r):
    return ''.join(circ(cx + dx, y, r, fl(DOUGH[0], DOUGH[2], max(2.2, r * 0.36))) + circ(cx + dx - r * 0.3, y - r * 0.3, r * 0.3, 'fill="#F6D7AE"')
                   for dx in dxs)


def pudi(doc, pose):
    eyes, mo, brows, look, ears_, tail_kind = POSES[pose]
    aF, sF, kF, aN, sN, kN = ARMS[pose]
    peek = pose == 'beat'
    o = tail(tail_kind)
    far_ear, head_svg = head(doc, pose)
    far_arm, far_tip = arm(aF, sF, kF, far=True)
    far_leg, haunch, foot = legs(doc)
    o += far_ear + far_leg
    if not peek:
        o += far_arm
    o += body(doc) + haunch + apron(doc) + foot
    if pose == 'full_wave':   # cream mixing bowl, a red cookie buddy peeking over the rim, the far paw on the rim
        cx, rim, w = 248, 236, 96
        o += bowl_back(cx, rim, w)
        sp, _ = spoon(cx + 30, rim - 44, 104)       # a spoon standing in the batter, handle up behind the cookie
        o += sp
        o += cookie(doc, cx + 2, rim - 4, 29)
        o += bowl_front(doc, cx, rim, w, 52)
        o += cookie_hands(cx + 2, rim + w * 0.13 - 2, (-24, 27), 6.5)
        o += far_arm
    o += head_svg
    if peek:
        o += far_arm
    near_arm, near_tip = arm(aN, sN, kN)
    soft = st(P['line'], 3.6) + ' opacity=".75"'
    ex = ''
    if pose in ('wave', 'full_wave'):
        hx, hy = aN[-1]
        ex += path(f'M{f(hx + 22)},{f(hy - 14)} Q{f(hx + 32)},{f(hy - 2)} {f(hx + 30)},{f(hy + 14)} '
                   f'M{f(hx + 32)},{f(hy - 30)} Q{f(hx + 46)},{f(hy - 12)} {f(hx + 42)},{f(hy + 10)}', soft)
    if pose == 'cheer':
        for (x, y, r) in ((40, 116, 5), (272, 100, 5), (34, 88, 3.4), (282, 72, 3.4)):
            ex += circ(x, y, r, f'fill="none" stroke="{P["line"]}" stroke-width="2.6" opacity=".8"')
    if pose == 'dance':
        ex += path('M264,150 Q278,162 276,178', soft)
        ex += circ(268, 132, 3.6, f'fill="none" stroke="{P["line"]}" stroke-width="2.6" opacity=".8"')
    if pose == 'oops':
        ex += path('M246,58 Q246,46 256,46 Q266,46 264,56 Q262,64 254,66 L254,72', st(P['line'], 4) + ' opacity=".8"')
        ex += circ(254, 82, 2.8, f'fill="{P["line"]}" opacity=".8"')
    if pose == 'think':
        for (x, y, r) in ((236, 96, 3.4), (250, 78, 5), (266, 58, 7)):
            ex += circ(x, y, r, f'fill="none" stroke="{P["line"]}" stroke-width="2.6" opacity=".75"')
    if peek:   # giggle marks on both sides of the covered face
        ex += path('M62,112 Q54,122 58,134 M50,100 Q40,116 46,134', soft)
        ex += path('M244,128 Q254,138 250,150', soft)
    if ex:   # a soft cream halo under the motion marks so they also read on a dark wall
        halo = (ex.replace(f'stroke="{P["line"]}"', 'stroke="#FFF4E0"').replace(f'fill="{P["line"]}"', 'fill="#FFF4E0"')
                .replace('stroke-width="2.6"', 'stroke-width="6"').replace('stroke-width="3.6"', 'stroke-width="7"')
                .replace('stroke-width="4"', 'stroke-width="7.4"'))
        o += f'<g opacity=".55">{halo}</g>' + ex
    o += near_arm
    tip = near_tip or far_tip or aN[-1]
    return o, tip, {'nearPaw': list(aN[-1]), 'farPaw': list(aF[-1])}


def write_pudi():
    out = {}
    for pose in POSES:
        if pose == 'icon':
            continue
        d = Doc('k')
        b, tip, paws = pudi(d, pose)
        write(f'characters/pudi_{pose}.svg', svg(300, 300, b, ''.join(d.defs)))
        out[pose] = {'hand': [round(tip[0]), round(tip[1])], 'farHand': [round(paws['farPaw'][0]), round(paws['farPaw'][1])],
                     'nearPaw': paws['nearPaw'], 'farPaw': paws['farPaw'],
                     'headTop': [148, HAT_TOP], 'eye': [EYE_N[0], EYE_N[1]]}
    os.makedirs(os.path.dirname(HAND_JSON), exist_ok=True)
    with open(HAND_JSON, 'w') as fh:
        json.dump({'_about': ('Pudi per frame, in the 0 0 300 300 viewBox (feet anchor 150,292). hand = centre of the '
                              'wooden SPOON bowl (in whichever paw holds it; aim hints / sparkles from here); farHand = '
                              'far paw centre; nearPaw / farPaw = paw centres (beat: the paws over the eyes); headTop = '
                              '[x, y] of the chef-hat top (speech-bubble tail / stars over the head; the round head itself '
                              'starts at y 62, the hat band at y ~58); eye = near eye centre; bbox = measured opaque box '
                              '[x0, y0, x1, y1] (added by tools/pudi_sheet.js).'),
                   **out}, fh, indent=1)
        fh.write('\n')
    return out


# ======================================================================= HEDGEHOG (faces RIGHT)
HG = {'sp': '#9A7656', 'spSh': '#6E5038', 'spLine': '#4E3826', 'spMark': '#5E442E',
      'face': '#F3E3CC', 'faceSh': '#DCC6A6', 'faceLine': '#A0805E', 'nose': '#3A2A22', 'cheek': '#F2A99A',
      'ear': '#E7C9A6'}


def spiky(cx, cy, rx, ry, a0, a1, n, spike):
    pts = []
    for i in range(2 * n + 1):
        a = math.radians(a0 + (a1 - a0) * i / (2 * n))
        k = spike if i % 2 else 0
        pts.append((cx + (rx + k) * math.cos(a), cy + (ry + k) * math.sin(a)))
    return pts


def hedgehog(ball=False):
    d = Doc('h')
    o = ''
    if not ball:
        o += ell(80, 113.5, 52, 3, f'fill="{HG["spLine"]}" opacity=".15"')
        for x, far in ((62, True), (104, True), (50, False), (92, False)):
            o += ell(x, 108, 8.5, 6, fl(HG['faceSh'] if far else HG['face'], HG['faceLine'], 2.4))
        o += ell(80, 99, 44, 11, fl(HG['faceSh'], HG['faceLine'], 2.6))
        pts = spiky(66, 80, 50, 40, 168, 338, 9, 11) + [(112, 92), (58, 102), (20, 96)]
        hi = ell(48, 58, 14, 6, 'fill="#FFFFFF" opacity=".22" transform="rotate(-35 48 58)"')
        o += d.shaded(f'<path d="{poly(pts)}" {{a}}/>', HG['sp'], HG['spSh'], HG['spLine'], dx=-6, dy=-6, w=3.4, hi=hi)
        for (x, y) in ((44, 74), (64, 60), (84, 72), (54, 88), (76, 88), (94, 58)):
            o += path(f'M{x - 5},{y + 4} L{x},{y - 3} L{x + 5},{y + 4}', st(HG['spMark'], 2.4) + ' opacity=".8"')
        o += ell(104, 52, 7, 6.5, fl(HG['ear'], HG['faceLine'], 2.4)) + ell(104, 53, 3.4, 3, f'fill="{HG["cheek"]}"')
        face = 'M96,56 C110,48 126,58 134,68 C140,75 148,76 151,83 C152,92 142,96 130,98 C116,102 98,100 92,90 C86,78 86,62 96,56 Z'
        o += d.shaded(f'<path d="{face}" {{a}}/>', HG['face'], HG['faceSh'], HG['faceLine'], dx=-4, dy=-4, w=3)
        o += circ(149, 82, 5.6, f'fill="{HG["nose"]}"') + circ(147.4, 80.2, 1.8, 'fill="#FFFFFF" opacity=".7"')
        o += ell(118, 72, 4.6, 5.4, f'fill="{P["pupil"]}"') + circ(116.6, 70.2, 1.9, 'fill="#FFFFFF"')
        o += ell(119, 86, 6.5, 3.8, f'fill="{HG["cheek"]}" opacity=".9"')
        o += path('M131,90 Q137,94 142,89', st(HG['spLine'], 2.4))
    else:
        o += ell(80, 114, 40, 3, f'fill="{HG["spLine"]}" opacity=".16"')
        pts = spiky(80, 72, 35, 35, -90, 270, 14, 8)
        hi = ell(62, 50, 13, 6, 'fill="#FFFFFF" opacity=".22" transform="rotate(-35 62 50)"')
        o += d.shaded(f'<path d="{poly(pts)}" {{a}}/>', HG['sp'], HG['spSh'], HG['spLine'], dx=-6, dy=-6, w=3.4, hi=hi)
        for (x, y) in ((64, 66), (82, 52), (96, 70), (70, 88), (56, 80), (86, 86)):
            o += path(f'M{x - 5},{y + 4} L{x},{y - 3} L{x + 5},{y + 4}', st(HG['spMark'], 2.4) + ' opacity=".8"')
        # the tucked-in face peeking out at the front-bottom
        o += d.shaded('<ellipse cx="104" cy="92" rx="15" ry="11" transform="rotate(-20 104 92)" {a}/>', HG['face'],
                      HG['faceSh'], HG['faceLine'], dx=-2, dy=-2, w=2.8)
        o += circ(116, 88, 4.4, f'fill="{HG["nose"]}"') + circ(114.8, 86.8, 1.4, 'fill="#FFFFFF" opacity=".7"')
        o += path('M97,88 Q101,91 105,87', st(P['pupil'], 2.4))
        o += ell(101, 96, 4, 2.4, f'fill="{HG["cheek"]}" opacity=".9"')
    return svg(160, 120, o, ''.join(d.defs))


# ======================================================================= SPARROW (faces LEFT)
SP = {'back': '#A57A55', 'sh': '#86603F', 'line': '#5A3E28', 'belly': '#F1E4CF', 'bellySh': '#DFCDB0',
      'wing': '#94693F', 'wingSh': '#7A5332', 'bar': '#F6ECD8', 'cap': '#A3A0AA', 'stripe': '#7A5236',
      'beak': '#6E5A4E', 'beakD': '#4A3A30', 'leg': '#B08A70'}


def sparrow(sing=False):
    d = Doc('b')
    o = ''
    o += d.shaded('<path d="M84,62 L110,42 C115,46 114,52 110,56 L92,74 Z" {a}/>', SP['wing'], SP['wingSh'], SP['line'],
                  dx=-3, dy=-3, w=3.2)
    for x in (54, 66):
        o += path(f'M{x},84 L{x},94', st(SP['leg'], 3.2))
        o += path(f'M{x - 6},95 L{x + 4},95 M{x},95 L{x - 3},91', st(SP['leg'], 3))
    o += d.shaded('<ellipse cx="64" cy="64" rx="30" ry="25" {a}/>', SP['back'], SP['sh'], SP['line'], dx=-5, dy=-5, w=3.6)
    o += path('M40,70 C46,88 74,94 88,78 C80,86 54,86 40,70 Z', f'fill="{SP["bellySh"]}"')
    o += ell(56, 72, 20, 14, f'fill="{SP["belly"]}"')
    h = ''
    hc = '<circle cx="44" cy="44" r="20" {a}/>'
    cid = d.clip(hc.format(a=''))
    h += hc.format(a=f'fill="{SP["sh"]}"')
    h += (f'<g clip-path="url(#{cid})"><circle cx="40" cy="40" r="20" fill="{SP["back"]}"/>'
          f'<ellipse cx="48" cy="26" rx="22" ry="12" fill="{SP["cap"]}"/>'
          f'<path d="M34,44 Q46,38 64,44 L64,50 Q48,46 36,50 Z" fill="{SP["stripe"]}"/>'
          f'<path d="M24,52 C30,64 48,66 60,56 L60,70 L20,70 Z" fill="{SP["belly"]}"/>'
          f'<ellipse cx="36" cy="30" rx="7" ry="3.6" fill="#FFFFFF" opacity=".35" transform="rotate(-30 36 30)"/></g>')
    h += hc.format(a=f'fill="none" stroke="{SP["line"]}" stroke-width="3.6"')
    if sing:
        h += path('M27,40 L12,34 L28,46 Z', fl(SP['beak'], SP['beakD'], 2.2))
        h += path('M28,48 L13,52 L27,52 Z', fl(SP['beak'], SP['beakD'], 2.2))
        h += path('M27,44 L18,44 L28,49 Z', 'fill="#B5615A"')
        h += path('M36,40 Q40,35 45,40', st(P['pupil'], 2.8))
    else:
        h += path('M27,42 L14,46 L27,51 Z', fl(SP['beak'], SP['beakD'], 2.2))
        h += circ(38, 42, 5, f'fill="{P["pupil"]}"') + circ(36.6, 40.4, 1.9, 'fill="#FFFFFF"') + circ(40, 44, 0.8, 'fill="#FFFFFF"')
    h += ell(41, 54, 4.4, 2.8, 'fill="#F2A99A" opacity=".85"')
    if sing:
        h = f'<g transform="rotate(14 54 58)">{h}</g>'
    o += h
    o += d.shaded('<path d="M58,60 C66,50 86,52 92,62 C94,72 84,82 70,80 C62,78 56,70 58,60 Z" {a}/>', SP['wing'], SP['wingSh'],
                  SP['line'], dx=-3, dy=-3, w=3.2)
    o += path('M66,66 C72,70 80,70 86,66 M68,73 C74,76 80,76 84,73', st(SP['bar'], 2.6))
    if sing:
        o += path('M8,24 Q2,32 6,42 M16,14 Q6,26 10,38', st(SP['line'], 2.6) + ' opacity=".75"')
    return svg(120, 100, o, ''.join(d.defs))


# ======================================================================= ICON
def icon():
    d = Doc('i')
    g = d.uid('w')
    d.defs.append(f'<linearGradient id="{g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F8E8CF"/>'
                  f'<stop offset="1" stop-color="#EFD2AC"/></linearGradient>')
    sky = d.uid('s')
    d.defs.append(f'<linearGradient id="{sky}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8FD0F4"/>'
                  f'<stop offset="1" stop-color="#E2F5FD"/></linearGradient>')
    o = rect(0, 0, 512, 512, 0, f'fill="url(#{g})"')
    # a soft tile dado on the wall
    for x in range(0, 512, 64):
        o += rect(x + 3, 300, 58, 58, 8, 'fill="#F6DFC0" stroke="#E2C39C" stroke-width="3"')
    # arched window, top right
    wx0, wx1, wy0, wy1 = 300, 470, 40, 236
    win = f'M{wx0},{wy1} L{wx0},{wy0 + 85} A85,85 0 0 1 {wx1},{wy0 + 85} L{wx1},{wy1} Z'
    o += path(win, f'fill="url(#{sky})"')
    o += circ(420, 112, 26, fl('#FFE58A', '#F2C65A', 4))
    o += path(scallop(350, 186, 36, 14, 6, 0.6), fl('#FFFFFF', '#C9DDEB', 3))
    o += path(f'M385,{wy0 + 4} L385,{wy1} M{wx0},150 L{wx1},150', st('#B98A5E', 9))
    o += path(win, f'fill="none" stroke="#9E7550" stroke-width="14" stroke-linejoin="round"')
    o += path(win, f'fill="none" stroke="#D9B48A" stroke-width="7" stroke-linejoin="round"')
    o += rect(288, 232, 194, 18, 6, fl('#D9B48A', '#9E7550', 4))
    # counter
    o += rect(-10, 448, 532, 80, 0, fl('#C99466', '#8E5F3A', 5))
    o += rect(-10, 440, 532, 18, 8, fl('#E9C29A', '#8E5F3A', 5))
    o += path('M40,478 L120,478 M200,492 L300,492 M380,476 L470,476', st('#B07E52', 4))
    # Pudi (big, left)
    sc = 1.36
    tx, ty = 166 - 150 * sc, 458 - 292 * sc
    kd = Doc('ik')
    kb, _, _ = pudi(kd, 'icon')
    d.defs.extend(kd.defs)
    o += ell(166, 458, 106, 9, 'fill="#8E5F3A" opacity=".22"')
    o += f'<g transform="translate({f(tx)},{f(ty)}) scale({sc})">{kb}</g>'
    # mixing bowl (right) with the red cookie buddy popping out
    cx, rim, w = 404, 368, 176
    o += ell(cx, 458, 76, 8, 'fill="#8E5F3A" opacity=".22"')
    o += bowl_back(cx, rim, w)
    o += cookie(d, cx + 4, rim - 46, 62, face='happy')
    o += bowl_front(d, cx, rim, w, 88)
    o += cookie_hands(cx + 4, rim + w * 0.13 - 6, (-50, 56), 13)
    for (x, y, s) in ((cx - 74, rim - 108, 14), (cx + 78, rim - 96, 11), (cx + 6, rim - 140, 9)):
        o += star4(x, y, s, fill='#FFF6C8', line='#E2B44A', w=2.4)
    o += path(f'M{cx - 88},{rim - 40} L{cx - 102},{rim - 52} M{cx + 92},{rim - 36} L{cx + 108},{rim - 46}', st('#FFFFFF', 9))
    o += path(f'M{cx - 88},{rim - 40} L{cx - 102},{rim - 52} M{cx + 92},{rim - 36} L{cx + 108},{rim - 46}', st(RED[2], 4.5))
    return svg(512, 512, o, ''.join(d.defs))


def main():
    tbl = write_pudi()
    write('characters/hedgehog.svg', hedgehog(False))
    write('characters/hedgehog_ball.svg', hedgehog(True))
    write('characters/sparrow.svg', sparrow(False))
    write('characters/sparrow_sing.svg', sparrow(True))
    write('icon.svg', icon())
    chars = os.path.join(OUT, 'characters')
    for fn in sorted(os.listdir(chars)):   # retired surprise animals from the forks
        if fn.split('_')[0].split('.')[0] in ('seal', 'puffin', 'lamb', 'bird'):
            os.remove(os.path.join(chars, fn))
    for k, v in tbl.items():
        print(f'{k:10s} {v}')


if __name__ == '__main__':
    main()
