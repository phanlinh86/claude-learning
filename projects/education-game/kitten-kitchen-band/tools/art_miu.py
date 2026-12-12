#!/usr/bin/env python3
"""Character art generator for Miu's Kitchen Band (character artist A). 100 % original vector art.

Writes (relative to game/assets/default/):
  characters/miu_{idle,blink,talk,happy,cheer,think,oops,wave,point,dance,beat}.svg + miu_full_wave.svg
        0 0 300 300, FEET ANCHOR (150,292). Miu, a little grey-tabby kitten baker (soft grey fur, darker tabby stripes on
        the forehead and the long curly tail, white muzzle / chest / paws, pink inner ears and nose, big warm brown eyes
        with catch-lights, rosy cheeks, whiskers, a puffy white chef hat and a cream apron with brown trim) stands turned
        3/4 to the RIGHT, eyes on the viewer, and holds two wooden spoons as drumsticks.
        Head, hat, body, apron, tail and feet are IDENTICAL in every frame; only eyes, mouth, brows, the arms + spoons and
        the motion marks change (oops / think tilt the head a few degrees around the neck).
        beat = both spoons down mid-strike; full_wave = title pose waving a spoon beside a small red pot.
        docs/art/miu_hand.json gives per frame the near spoon bowl, the far spoon bowl, both paws, the hat top and the eye.
  characters/chick.svg, chick_flap.svg   0 0 160 120, bottom anchor (80,116), facing RIGHT (a fluffy yellow chick)
  characters/robin.svg, robin_sing.svg   0 0 120 100, feet anchor (60,96), facing LEFT (a little robin)
  icon.svg                               0 0 512 512, full bleed, opaque, no text: Miu drumming a red pot in a kitchen

Usage: python3 tools/art_miu.py [outDir]
Style (docs/DESIGN.md section 3 + K.5): flat cartoon, ~4 px outline (at 256) in a darker tone (never black), one-step
cel shade (lower right) + one soft highlight (upper left); no <text>/fonts/scripts/external refs, no filters.
Deterministic: re-running gives byte-identical files.
"""
import json
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'game', 'assets', 'default')
HAND_JSON = os.path.join(ROOT, 'docs', 'art', 'miu_hand.json')
LW = 4.6  # outline width at viewBox 300 (= 4 px at 256)

P = {  # Miu palette (DESIGN.md K.5) — never an answer colour as a big area
    'fur': '#B9B3AB', 'furSh': '#948D85', 'line': '#5E5852', 'stripe': '#8A837B', 'furHi': '#D6D1CA',
    'white': '#FBF8F3', 'whiteSh': '#E2DCD2', 'whiteLine': '#A79F94',
    'pink': '#EFA3A8', 'pinkSh': '#D9878D', 'cheek': '#F4A9B0',
    'iris': '#6B4A2E', 'irisLo': '#4A3220', 'pupil': '#2E1E14', 'irisHi': '#9A7350',
    'mouth': '#8C4A4E', 'tongue': '#F29AA6',
    'hat': '#FFFFFF', 'hatSh': '#DDE2EA', 'hatLine': '#9AA3B2',
    'apron': '#F3E6CF', 'apronSh': '#E0CDAE', 'trim': '#B08A5E',
    'wood': '#D9B48A', 'woodSh': '#C09468', 'woodLine': '#9E7550', 'woodHi': '#F0D6B4',
    'mark': '#8A6A50', 'markHalo': '#FFFFFF',
}
RED = ('#E84A4A', '#A8282E', '#F7A0A0')        # answer red (the pot in full_wave / icon only)
RIM = '#FFF6E6'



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
        if w > 0:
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


def star4(x, y, s, fill='#FFF6C8', line='#E2C86A', w=1.6):
    return path(f'M{f(x)},{f(y - s)} L{f(x + s * 0.3)},{f(y - s * 0.3)} L{f(x + s)},{f(y)} L{f(x + s * 0.3)},{f(y + s * 0.3)} '
                f'L{f(x)},{f(y + s)} L{f(x - s * 0.3)},{f(y + s * 0.3)} L{f(x - s)},{f(y)} L{f(x - s * 0.3)},{f(y - s * 0.3)} Z',
                f'fill="{fill}" stroke="{line}" stroke-width="{f(w)}" stroke-linejoin="round"')


def soft_marks(ex, col=None):
    """Motion marks with a white halo underneath so they read on snow, sea and grey rain."""
    if not ex:
        return ''
    col = col or P['mark']
    halo = (ex.replace(f'stroke="{col}"', f'stroke="{P["markHalo"]}"').replace(f'fill="{col}"', f'fill="{P["markHalo"]}"')
            .replace('stroke-width="2.6"', 'stroke-width="6.4"').replace('stroke-width="3.6"', 'stroke-width="7.6"')
            .replace('stroke-width="4"', 'stroke-width="8"'))
    return f'<g opacity=".6">{halo}</g>' + ex

def flipper_path(pts, w0=15, w1=7.5):
    """A tapered flipper along a quadratic curve shoulder → bend → tip; rounded tip."""
    (x0, y0), (x1, y1), (x2, y2) = pts
    left, right = [], []
    n = 10
    for i in range(n + 1):
        t = i / n
        x = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * x1 + t * t * x2
        y = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * y1 + t * t * y2
        dx = 2 * (1 - t) * (x1 - x0) + 2 * t * (x2 - x1)
        dy = 2 * (1 - t) * (y1 - y0) + 2 * t * (y2 - y1)
        ln = math.hypot(dx, dy) or 1
        nx, ny = -dy / ln, dx / ln
        w = w0 + (w1 - w0) * t ** 0.8
        left.append((x + nx * w, y + ny * w))
        right.append((x - nx * w, y - ny * w))
    # round cap at the tip
    dx, dy = x2 - x1, y2 - y1
    ln = math.hypot(dx, dy) or 1
    cap = (x2 + dx / ln * w1 * 1.1, y2 + dy / ln * w1 * 1.1)
    return ptsd(left[::2] + [left[-1], cap, right[-1]] + right[::-1][1::2])




# ======================================================================= MIU
# geometry (viewBox 300, feet anchor 150,292). The head is big (toddler proportions) and the chef hat sits on top.
HAT_TOP = 31                       # top of the hat puff (speech bubble / stars go above this)
HEAD_PTS = [(150, 82), (192, 87), (216, 106), (225, 136), (219, 162), (229, 176), (207, 186), (180, 196), (150, 199),
            (121, 196), (93, 188), (71, 178), (82, 163), (76, 136), (85, 106), (109, 87)]
EAR_N = [(86, 128), (72, 58), (124, 92)]         # near ear: base, tip, base
EAR_F = [(178, 88), (232, 56), (220, 124)]       # far ear
EYE_N = (130, 146, 18.5)                         # near eye (viewer's left, bigger)
EYE_F = (187, 142, 15)                           # far eye (towards the pots, foreshortened)
NOSE = (172, 165)
BODY = [(150, 186), (192, 194), (214, 220), (222, 252), (214, 276), (188, 288), (150, 291), (112, 288), (86, 276),
        (78, 252), (86, 220), (108, 194)]
S_F = (200, 214)                   # far shoulder (right side, slightly behind)
S_N = (102, 216)                   # near shoulder (left side, in front)
SPOON_L = 62                       # paw centre → spoon bowl centre
NECK = (152, 192)

# arms: [shoulder, bend, paw] + spoon angle (deg, 0 = right, -90 = up)
#   kind: 'spoon' | 'open' (the far paw waves, the near paw holds both spoons) ; farFront = far arm in front of the head
ARMS = {
    'idle':  ([S_F, (226, 230), (234, 250)], -68, [S_N, (88, 234), (82, 254)], -106, 'spoon', False),
    'talk':  ([S_F, (230, 214), (246, 208)], -54, [S_N, (88, 234), (82, 254)], -106, 'spoon', False),
    'happy': ([S_F, (230, 216), (244, 222)], -60, [S_N, (82, 224), (68, 232)], -122, 'spoon', False),
    'cheer': ([S_F, (232, 190), (240, 160)], -78, [S_N, (80, 192), (70, 162)], -102, 'spoon', False),
    'think': ([S_F, (246, 248), (234, 222)], -174, [S_N, (88, 234), (82, 254)], -106, 'spoon', True),
    'oops':  ([S_F, (230, 216), (246, 214)], -56, [S_N, (88, 234), (82, 254)], -106, 'spoon', False),
    'wave':  ([S_F, (234, 190), (246, 158)], 0, [S_N, (88, 234), (82, 254)], -98, 'open', False),
    'point': ([S_F, (230, 206), (246, 196)], -58, [S_N, (88, 234), (82, 254)], -106, 'spoon', False),
    'dance': ([S_F, (234, 190), (244, 160)], -70, [S_N, (80, 232), (64, 240)], -128, 'spoon', False),
    'beat':  ([S_F, (230, 226), (240, 230)], 56, [S_N, (116, 252), (150, 252)], 32, 'spoon', False),
    'full_wave': ([S_F, (230, 206), (236, 194)], 70, [S_N, (80, 194), (72, 162)], -112, 'spoon', False),
    'icon':  ([S_F, (238, 196), (250, 168)], 36, [S_N, (150, 238), (204, 212)], 4, 'spoon', False),
}
ARMS['blink'] = ARMS['idle']

POSES = {
    #             eyes      mouth     brows    look      tilt  tail
    'idle':      ('open',   'smile',  None,    (1, 2),   0,    'rest'),
    'blink':     ('closed', 'smile',  None,    (1, 2),   0,    'rest'),
    'talk':      ('open',   'talk',   None,    (1, 2),   0,    'rest'),
    'happy':     ('wide',   'big',    None,    (0, 1),   0,    'rest'),
    'cheer':     ('happy',  'big',    None,    (0, 0),   0,    'wag'),
    'think':     ('look',   'hmm',    (0, 5),  (4, -5),  5,    'rest'),
    'oops':      ('wide',   'o',      (6, 0),  (-1, 1),  -7,   'rest'),
    'wave':      ('open',   'big',    None,    (1, 2),   0,    'rest'),
    'point':     ('look',   'talk',   (4, 4),  (5, -3),  0,    'rest'),
    'dance':     ('happy',  'big',    None,    (0, 0),   -5,   'wag'),
    'beat':      ('wide',   'smile',  (3, 3),  (4, 3),   0,    'rest'),
    'full_wave': ('wide',   'big',    None,    (1, 2),   0,    'rest'),
    'icon':      ('happy',  'big',    None,    (0, 0),   0,    'wag'),
}


def eye(cx, cy, r, mode='open', look=(0, 2), sx=1.0):
    """Big warm-brown kitten eye: iris with a lighter lower crescent, dark pupil, two catch-lights."""
    rx, ry = r * 0.9 * sx, r * 1.06
    o = ''
    if mode in ('open', 'wide', 'look'):
        o += ell(cx, cy, rx, ry, fl(P['iris'], P['line'], 2.8))
        o += ell(cx + look[0] * 0.3 * sx, cy + ry * 0.36, rx * 0.72, ry * 0.42, f'fill="{P["irisHi"]}" opacity=".75"')
        k = 0.56 if mode != 'wide' else 0.64
        px, py = cx + look[0] * 0.5 * sx, cy + look[1] * 0.45
        o += ell(px, py, rx * k, ry * k, f'fill="{P["pupil"]}"')
        o += ell(cx - rx * 0.32 + look[0] * 0.3, cy - ry * 0.36 + look[1] * 0.2, rx * 0.36, ry * 0.32, 'fill="#FFFFFF"')
        o += circ(cx + rx * 0.36 + look[0] * 0.3, cy + ry * 0.3 + look[1] * 0.2, r * 0.13, 'fill="#FFFFFF"')
    elif mode == 'closed':          # gentle U: blink
        o += path(f'M{f(cx - rx * 0.85)},{f(cy)} Q{f(cx)},{f(cy + r * 0.62)} {f(cx + rx * 0.85)},{f(cy)}', st(P['line'], 4.6))
    elif mode == 'happy':           # ^ arcs
        o += path(f'M{f(cx - rx * 0.8)},{f(cy + r * 0.32)} Q{f(cx)},{f(cy - r * 0.8)} {f(cx + rx * 0.8)},{f(cy + r * 0.32)}',
                  st(P['line'], 5))
    return o


def mouth(mode):
    nx, ny = NOSE
    line = P['line']
    o = ''
    top = ny + 6
    if mode == 'smile':
        o += path(f'M{nx},{top} L{nx},{top + 4} M{nx - 9},{top + 5} Q{nx - 4.5},{top + 10} {nx},{top + 4} '
                  f'Q{nx + 4.5},{top + 10} {nx + 9},{top + 5}', st(line, 3))
    elif mode in ('talk', 'big'):
        w, d = (9, 14) if mode == 'talk' else (12, 20)
        cav = (f'M{nx - w},{top + 4} Q{nx},{top + 1} {nx + w},{top + 4} Q{nx + w - 1},{top + d} {nx},{top + d + 1} '
               f'Q{nx - w + 1},{top + d} {nx - w},{top + 4} Z')
        o += path(f'M{nx},{top} L{nx},{top + 3}', st(line, 3))
        o += path(cav, fl(P['mouth'], line, 3))
        o += ell(nx, top + d - 3.5, w * 0.55, 3.6, f'fill="{P["tongue"]}"')
    elif mode == 'o':
        o += path(f'M{nx},{top} L{nx},{top + 3}', st(line, 3))
        o += ell(nx, top + 10, 5, 6.5, fl(P['mouth'], line, 3))
    elif mode == 'hmm':
        o += path(f'M{nx},{top} L{nx},{top + 4}', st(line, 3))
        o += path(f'M{nx - 9},{top + 8} Q{nx - 4},{top + 4} {nx},{top + 7} Q{nx + 4},{top + 10} {nx + 9},{top + 6}', st(line, 3))
    return o


def ear(doc, pts, far=False):
    (b1x, b1y), (tx, ty), (b2x, b2y) = pts
    d = f'M{b1x},{b1y} L{tx},{ty} L{b2x},{b2y} Z'
    base, sh = (P['furSh'], '#7F786F') if far else (P['fur'], P['furSh'])
    o = doc.shaded(f'<path d="{d}" {{a}}/>', base, sh, P['line'], dx=-4, dy=-4)
    cx, cy = (b1x + tx + b2x) / 3, (b1y + ty + b2y) / 3 + 4
    k = 0.52
    q = [(cx + (x - cx) * k, cy + (y - cy) * k) for x, y in pts]
    o += path(f'M{f(q[0][0])},{f(q[0][1])} L{f(q[1][0])},{f(q[1][1])} L{f(q[2][0])},{f(q[2][1])} Z',
              f'fill="{P["pink"]}" stroke="{P["pink"]}" stroke-width="5" stroke-linejoin="round"')
    return o


HAT_PUFF = ('M98,92 C84,84 88,60 108,60 C110,40 134,28 152,36 C168,24 196,32 196,54 C216,56 218,84 204,92 Z')
HAT_BAND = 'M98,110 Q152,121 206,108 L206,86 Q152,96 98,86 Z'


def hat(doc):
    hi = ell(124, 50, 12, 6, 'fill="#FFFFFF" transform="rotate(-24 124 50)"')
    o = doc.shaded(f'<path d="{HAT_PUFF}" {{a}}/>', P['hat'], P['hatSh'], P['hatLine'], dx=-9, dy=-7, hi=hi)
    o += path('M128,60 Q134,72 130,86 M172,56 Q168,70 174,86', st(P['hatSh'], 3.4))
    o += doc.shaded(f'<path d="{HAT_BAND}" {{a}}/>', P['hat'], P['hatSh'], P['hatLine'], dx=-6, dy=-4)
    o += path('M122,92 L122,112 M150,95 L150,116 M178,94 L178,114', st(P['hatSh'], 3))
    return f'<g transform="rotate(5 152 100)">{o}</g>'


def head(doc, pose):
    eyes, mo, brows, look, tilt, _ = POSES[pose]
    o = ear(doc, EAR_F, far=True) + ear(doc, EAR_N)
    hd = ptsd(HEAD_PTS)
    hi = ell(104, 120, 9, 18, 'fill="#FFFFFF" opacity=".22" transform="rotate(24 104 120)"')
    o += doc.shaded(f'<path d="{hd}" {{a}}/>', P['fur'], P['furSh'], P['line'], dx=-12, dy=-10, hi=hi)
    # tabby stripes on the forehead (under the hat band)
    for (x0, y0, x1, y1) in ((144, 112, 146, 126), (158, 114, 158, 130), (172, 112, 170, 126)):
        o += path(f'M{x0},{y0} L{x1},{y1}', st(P['stripe'], 5))
    # side-cheek stripes
    o += path('M80,150 L94,152 M80,160 L92,160', st(P['stripe'], 4))
    o += path('M222,146 L212,148', st(P['stripe'], 4))
    # white muzzle + chin (3/4: shifted towards the pots)
    o += ell(160, 176, 16, 12, f'fill="{P["white"]}"') + ell(184, 174, 14, 11, f'fill="{P["white"]}"')
    o += ell(172, 186, 13, 8, f'fill="{P["white"]}"')
    o += path('M150,186 Q172,198 194,182', st(P['whiteSh'], 3))
    # cheeks
    o += ell(110, 172, 13, 8, f'fill="{P["cheek"]}" opacity=".9"')
    o += ell(208, 166, 8, 6, f'fill="{P["cheek"]}" opacity=".9"')
    o += eye(*EYE_N, mode=eyes, look=look)
    o += eye(*EYE_F, mode=eyes, look=(look[0] * 0.8, look[1] * 0.8), sx=0.84)
    if brows:
        for (cx, cy, r), lift in zip((EYE_N, EYE_F), brows):
            y = cy - r - 9 - lift
            o += path(f'M{f(cx - 7)},{f(y + 3)} Q{f(cx)},{f(y - 3)} {f(cx + 7)},{f(y + 3)}', st(P['line'], 3.4))
    o += mouth(mo)
    nx, ny = NOSE
    o += path(f'M{nx - 7},{ny - 3} Q{nx},{ny - 6} {nx + 7},{ny - 3} Q{nx + 5},{ny + 4} {nx},{ny + 6} Q{nx - 5},{ny + 4} {nx - 7},{ny - 3} Z',
              fl(P['pink'], P['line'], 2.4))
    o += ell(nx - 2, ny - 2, 2.4, 1.3, 'fill="#FFFFFF" opacity=".7"')
    # whiskers
    wk = st(P['line'], 2) + ' opacity=".55"'
    o += path('M144,174 Q120,168 98,170 M144,180 Q122,182 102,190', wk)
    o += path('M198,172 Q218,164 238,164 M198,178 Q218,178 236,184', wk)
    o += hat(doc)
    if tilt:
        o = f'<g transform="rotate({tilt} {NECK[0]} {NECK[1]})">{o}</g>'
    return o


def spoon(px, py, ang, L=SPOON_L):
    """A wooden spoon gripped at (px, py) pointing at ang. Returns svg and the bowl centre."""
    a = math.radians(ang)
    tx, ty = math.cos(a), math.sin(a)
    bx, by = px - tx * 14, py - ty * 14
    ex, ey = px + tx * (L - 10), py + ty * (L - 10)
    d = f'M{f(bx)},{f(by)} L{f(ex)},{f(ey)}'
    o = path(d, st(P['woodLine'], 10.5)) + path(d, st(P['wood'], 5.4))
    cx, cy = px + tx * L, py + ty * L
    tr = f'transform="rotate({f(ang)} {f(cx)} {f(cy)})"'
    o += f'<ellipse cx="{f(cx)}" cy="{f(cy)}" rx="14" ry="10" {fl(P["wood"], P["woodLine"], 3.2)} {tr}/>'
    o += f'<ellipse cx="{f(cx + tx * 1.5)}" cy="{f(cy + ty * 1.5)}" rx="8.5" ry="5.6" fill="{P["woodSh"]}" {tr}/>'
    o += circ(cx - 3, cy - 3.5, 2.4, f'fill="{P["woodHi"]}"')
    return o, (cx, cy)


def paw(x, y, r=11, open_=False):
    o = circ(x, y, r, fl(P['white'], P['whiteLine'], 3.2))
    if open_:   # palm towards the viewer: pink beans
        o += ell(x, y + 2.5, r * 0.42, r * 0.32, f'fill="{P["pink"]}"')
        for (dx, dy) in ((-5.5, -4.5), (0, -7), (5.5, -4.5)):
            o += circ(x + dx, y + dy, r * 0.17, f'fill="{P["pink"]}"')
    else:
        o += path(f'M{f(x - 3)},{f(y - r + 2)} L{f(x - 3)},{f(y - r + 7)} M{f(x + 3)},{f(y - r + 2)} L{f(x + 3)},{f(y - r + 7)}',
                  st(P['whiteLine'], 2))
    return o


def arm(doc, pts, ang, kind, far=False):
    """Fur arm (tapered) + white paw + spoon(s). Returns svg and the bowl centre (or the open paw for 'open')."""
    d = flipper_path(pts, 13 if far else 14, 9.5)
    base, sh = (P['furSh'], '#7F786F') if far else (P['fur'], P['furSh'])
    o = doc.shaded(f'<path d="{d}" {{a}}/>', base, sh, P['line'], dx=-5, dy=-5, w=4.2)
    hx, hy = pts[-1]
    if kind == 'open':
        return o + paw(hx, hy, 13, True), (hx, hy)
    sk, tip = spoon(hx, hy, ang)
    if kind == 'two':
        sk2, _ = spoon(hx, hy, ang - 22, SPOON_L - 4)
        sk = sk2 + sk
    return o + sk + paw(hx, hy), tip


TAILS = {
    'rest': 'M92,268 C60,280 34,264 38,236 C41,212 66,204 74,220 C80,234 62,240 60,228',
    'wag':  'M92,266 C64,262 48,236 58,212 C66,192 90,192 90,210 C90,224 74,226 74,214',
}


def tail(kind):
    d = TAILS[kind]
    o = path(d, st(P['line'], 21)) + path(d, st(P['fur'], 13))
    o += path(d, st(P['stripe'], 13) + ' stroke-dasharray="7 11" stroke-dashoffset="-4"')
    if kind == 'wag':
        o += path('M38,206 Q30,218 34,232 M26,196 Q16,214 22,234', st(P['mark'], 3.6) + ' opacity=".75"')
    return o


APRON = ('M124,206 L184,204 L188,232 C204,242 213,260 211,276 Q196,290 152,291 Q108,290 93,276 '
         'C93,258 103,242 119,232 Z')


def body(doc):
    bd = ptsd(BODY)
    hi = ell(98, 238, 8, 18, 'fill="#FFFFFF" opacity=".2" transform="rotate(20 98 238)"')
    o = doc.shaded(f'<path d="{bd}" {{a}}/>', P['fur'], P['furSh'], P['line'], dx=-12, dy=-8, hi=hi)
    o += ell(156, 204, 30, 15, f'fill="{P["white"]}"')
    # apron (straps, bib + skirt, waist tie, pocket)
    o += path('M130,208 L140,192 M178,206 L170,192', st(P['trim'], 4.5))
    ahi = ell(128, 252, 7, 16, 'fill="#FFFFFF" opacity=".5" transform="rotate(14 128 252)"')
    o += doc.shaded(f'<path d="{APRON}" {{a}}/>', P['apron'], P['apronSh'], P['trim'], dx=-8, dy=-5, w=4, hi=ahi)
    o += path('M88,232 Q152,244 216,228', st(P['trim'], 5.5))
    o += path('M140,254 L178,252 L179,272 Q160,277 141,274 Z', fl(P['apron'], P['trim'], 3))
    o += path('M144,259 L175,257', st(P['trim'], 2) + ' stroke-dasharray="3 3"')
    return o


def feet(doc):
    near = doc.shaded('<ellipse cx="126" cy="285" rx="23" ry="10.5" {a}/>', P['white'], P['whiteSh'], P['whiteLine'],
                      dx=-3, dy=-3, w=3.6)
    near += path('M134,280 L135,287 M142,280 L143,287', st(P['whiteLine'], 2.2))
    far = doc.shaded('<ellipse cx="182" cy="284" rx="19" ry="9.5" {a}/>', P['white'], P['whiteSh'], P['whiteLine'],
                     dx=-3, dy=-3, w=3.4)
    far += path('M188,280 L189,286 M194,280 L195,286', st(P['whiteLine'], 2))
    return far + near


def pot(doc, cx, bottom, w, col=RED, lift=0.0, tilt=0.0, line_w=None):
    """A small enamel cooking pot (cream rim, two side handles, a domed lid with a cream knob)."""
    base, dark, light = col
    lw = line_w or max(3, w * 0.045)
    h = 0.62 * w
    top = bottom - h
    r = w * 0.14
    o = ''
    for s in (-1, 1):   # side handles
        hx = cx + s * (w / 2 + w * 0.05)
        o += rect(hx - w * 0.09, top + h * 0.16, w * 0.18, h * 0.17, h * 0.08, fl(dark, dark, lw * 0.8))
    x0, x1 = cx - w / 2, cx + w / 2
    shell = (f'M{f(x0)},{f(top)} L{f(x0 + 1)},{f(bottom - r)} Q{f(x0 + 1)},{f(bottom)} {f(x0 + r)},{f(bottom)} '
             f'L{f(x1 - r)},{f(bottom)} Q{f(x1 - 1)},{f(bottom)} {f(x1 - 1)},{f(bottom - r)} L{f(x1)},{f(top)} Z')
    hi = path(f'M{f(cx - w * 0.32)},{f(top + h * 0.24)} L{f(cx - w * 0.32)},{f(bottom - h * 0.24)}',
              st(light, max(3, w * 0.06)) + ' opacity=".9"')
    o += doc.shaded(f'<path d="{shell}" {{a}}/>', base, dark, dark, dx=-w * 0.16, dy=0, w=lw, hi=hi)
    o += rect(x0 - 3, top - lw, w + 6, lw * 2.4, lw * 1.2, fl(RIM, dark, lw * 0.8))
    lh = 0.22 * w
    lid = (f'M{f(x0 + 2)},{f(top - lw * 0.6)} C{f(x0 + 4)},{f(top - lh * 1.3)} {f(x1 - 4)},{f(top - lh * 1.3)} '
           f'{f(x1 - 2)},{f(top - lw * 0.6)} Z')
    lg = doc.shaded(f'<path d="{lid}" {{a}}/>', light, base, dark, dx=-w * 0.08, dy=-2, w=lw)
    lg += rect(x0, top - lw * 1.5, w, lw * 1.6, lw * 0.8, fl(base, dark, lw * 0.7))
    lg += circ(cx, top - lh - w * 0.04, w * 0.07, fl(RIM, dark, lw * 0.8))
    tr = []
    if lift:
        tr.append(f'translate(0,{f(-lift)})')
    if tilt:
        tr.append(f'rotate({f(tilt)} {f(cx)} {f(top)})')
    o += f'<g transform="{" ".join(tr)}">{lg}</g>' if tr else lg
    return o


def miu(doc, pose):
    eyes, mo, brows, look, tilt, tail_kind = POSES[pose]
    aF, angF, aN, angN, kind, far_front = ARMS[pose]
    if kind == 'open':
        far_svg, far_tip = arm(doc, aF, angF, 'open', far=True)
        near_svg, near_tip = arm(doc, aN, angN, 'two')
    else:
        far_svg, far_tip = arm(doc, aF, angF, 'spoon', far=True)
        near_svg, near_tip = arm(doc, aN, angN, 'spoon')
    o = tail(tail_kind)
    if not far_front and pose != 'full_wave':
        o += far_svg
    o += body(doc) + feet(doc)
    if pose == 'full_wave':   # the small red pot beside her, the far spoon resting on its lid
        o += ell(256, 291, 32, 4, 'fill="#5E5852" opacity=".18"')
        o += pot(doc, 256, 291, 50)
        o += far_svg
    o += head(doc, pose)
    if far_front:
        o += far_svg
    soft = st(P['mark'], 3.6) + ' opacity=".8"'
    ring = f'fill="none" stroke="{P["mark"]}" stroke-width="2.6" opacity=".85"'
    ex = ''
    if pose in ('wave', 'full_wave'):
        hx, hy = (far_tip if pose == 'wave' else near_tip)
        s = 1 if pose == 'wave' else -1
        ex += path(f'M{f(hx + s * 20)},{f(hy - 8)} Q{f(hx + s * 30)},{f(hy + 4)} {f(hx + s * 28)},{f(hy + 18)} '
                   f'M{f(hx + s * 30)},{f(hy - 24)} Q{f(hx + s * 44)},{f(hy - 6)} {f(hx + s * 40)},{f(hy + 14)}', soft)
    if pose == 'cheer':
        for (x, y, r) in ((30, 140, 5), (276, 120, 5), (22, 110, 3.4), (286, 92, 3.4)):
            ex += circ(x, y, r, ring)
    if pose == 'dance':
        ex += path('M276,176 Q290,188 288,204', soft)
        ex += circ(282, 132, 3.6, ring)
    if pose == 'oops':
        ex += path('M244,40 Q244,28 254,28 Q264,28 262,38 Q260,46 252,48 L252,54', st(P['mark'], 4) + ' opacity=".85"')
        ex += circ(252, 64, 2.8, f'fill="{P["mark"]}" opacity=".85"')
    if pose == 'think':
        for (x, y, r) in ((234, 62, 3.4), (250, 46, 5), (268, 30, 7)):
            ex += circ(x, y, r, ring)
    if pose == 'beat':
        for (x, y) in (far_tip, near_tip):
            ex += path(f'M{f(x - 6)},{f(y - 16)} L{f(x - 9)},{f(y - 26)} M{f(x + 6)},{f(y - 14)} L{f(x + 12)},{f(y - 22)}', soft)
    o += soft_marks(ex)
    o += near_svg
    paws = {'nearPaw': [round(aN[-1][0]), round(aN[-1][1])], 'farPaw': [round(aF[-1][0]), round(aF[-1][1])]}
    return o, near_tip, far_tip, paws


def write_miu():
    out = {}
    for pose in POSES:
        if pose == 'icon':
            continue
        d = Doc('k')
        b, tip, ftip, paws = miu(d, pose)
        write(f'characters/miu_{pose}.svg', svg(300, 300, b, ''.join(d.defs)))
        out[pose] = {'hand': [round(tip[0]), round(tip[1])], 'farHand': [round(ftip[0]), round(ftip[1])],
                     'nearPaw': paws['nearPaw'], 'farPaw': paws['farPaw'],
                     'headTop': [152, HAT_TOP], 'eye': [EYE_N[0], EYE_N[1]]}
    os.makedirs(os.path.dirname(HAND_JSON), exist_ok=True)
    with open(HAND_JSON, 'w') as fh:
        json.dump({'_about': ('Miu the kitten baker per frame, in the 0 0 300 300 viewBox (feet anchor 150,292). hand = '
                              'centre of the NEAR wooden-spoon bowl (the striking end; wave: the near paw holds both '
                              'spoons, hand = that spoon bowl; point: the bowl to aim the hint / sparkle from); farHand = '
                              'centre of the FAR spoon bowl (wave: the centre of the waving far paw); nearPaw / farPaw = '
                              'paw centres; headTop = [x, y] of the chef-hat top (speech-bubble tail / stars over the '
                              'head; the round head itself starts at y 82, the ears reach y 60, the hat y 31); eye = near '
                              'eye centre; bbox = measured opaque box [x0, y0, x1, y1] (added by tools/miu_sheet.js).'),
                   **out}, fh, indent=1)
        fh.write('\n')
    return out


# ======================================================================= CHICK (faces RIGHT)
CK = {'fur': '#FFE07A', 'sh': '#F0C65C', 'line': '#B98A3A', 'hi': '#FFF4C4', 'beak': '#F2A65A', 'beakD': '#C47A34',
      'eye': '#3A2616', 'cheek': '#F6A8A0', 'mouth': '#9A4A3A'}
CHICK_PTS = [(40, 98), (34, 80), (40, 62), (56, 50), (72, 40), (88, 28), (106, 24), (122, 30), (131, 46), (130, 62),
             (126, 80), (118, 98), (102, 109), (80, 112), (56, 110)]


def chick(flap=False):
    d = Doc('c')
    o = ell(80, 115, 40, 3.2, f'fill="{CK["line"]}" opacity=".2"')
    # legs + three-toed feet
    for x in (72, 92):
        o += path(f'M{x},104 L{x},112', st(CK['beakD'], 4))
        o += path(f'M{x - 8},116 L{x},112 L{x + 8},116 M{x},112 L{x + 2},117', st(CK['beakD'], 4))
        o += path(f'M{x - 8},116 L{x},112 L{x + 8},116 M{x},112 L{x + 2},117', st(CK['beak'], 1.8))
    far_wing = ('M86,58 C82,36 66,22 52,26 C50,34 58,52 70,64 Z' if flap else '')
    if flap:   # far wing raised behind the body
        o += d.shaded(f'<path d="{far_wing}" {{a}}/>', CK['sh'], '#E2B04A', CK['line'], dx=-2, dy=-2, w=3.2)
    # tail fluff (left)
    o += path('M42,78 L26,70 L34,82 L22,86 L40,92 Z', fl(CK['fur'], CK['line'], 3.4))
    bd = ptsd(CHICK_PTS)
    hi = ell(98, 36, 10, 6, f'fill="{CK["hi"]}" transform="rotate(-24 98 36)"')
    o += d.shaded(f'<path d="{bd}" {{a}}/>', CK['fur'], CK['sh'], CK['line'], dx=-7, dy=-6, w=3.8, hi=hi)
    # fluffy chest tufts
    o += path('M104,96 Q110,90 106,84 M96,102 Q102,98 99,92', st(CK['sh'], 2.6))
    # head tuft (three little feathers)
    o += path('M104,26 Q98,10 104,8 Q108,14 108,24 Q112,8 118,10 Q118,18 112,26', fl(CK['fur'], CK['line'], 3))
    # eyes (3/4: near bigger)
    if flap:
        for (x, y, r) in ((106, 46, 6.5), (122, 44, 5)):
            o += path(f'M{f(x - r)},{f(y + 2)} Q{f(x)},{f(y - r * 1.3)} {f(x + r)},{f(y + 2)}', st(CK['eye'], 3.4))
    else:
        for (x, y, r) in ((106, 46, 7), (122, 44, 5.4)):
            o += ell(x, y, r * 0.86, r, f'fill="{CK["eye"]}"')
            o += circ(x - r * 0.3, y - r * 0.36, r * 0.38, 'fill="#FFFFFF"') + circ(x + r * 0.3, y + r * 0.4, r * 0.15, 'fill="#FFFFFF"')
    o += ell(100, 60, 6.5, 4, f'fill="{CK["cheek"]}" opacity=".9"')
    # beak pointing right
    if flap:
        o += path('M126,50 L142,47 L128,54 Z', fl(CK['beak'], CK['beakD'], 2.4))
        o += path('M126,56 L140,60 L127,61 Z', fl(CK['beak'], CK['beakD'], 2.4))
        o += path('M127,54 L134,57 L127,57 Z', f'fill="{CK["mouth"]}"')
    else:
        o += path('M125,50 Q134,49 141,53 Q134,58 125,57 Z', fl(CK['beak'], CK['beakD'], 2.4))
    # near wing
    if flap:
        wing = 'M74,80 C64,62 44,50 26,52 C24,60 30,66 34,68 C28,72 32,80 40,80 C42,90 56,94 70,90 Z'
    else:
        wing = 'M96,76 C84,66 62,68 52,84 C56,90 62,90 66,88 C70,96 88,96 98,86 Z'
    o += d.shaded(f'<path d="{wing}" {{a}}/>', CK['fur'], CK['sh'], CK['line'], dx=-3, dy=-3, w=3.2)
    if flap:
        ex = path('M18,58 Q10,66 12,78 M28,30 Q18,36 16,46 M138,22 L146,14 M144,34 L154,32', st('#A07A3A', 2.6) + ' opacity=".85"')
        o += f'<g opacity=".6">{ex.replace("#A07A3A", "#FFFFFF").replace("stroke-width=\"2.6\"", "stroke-width=\"6\"")}</g>' + ex
        o += path('M150,60 q-4,-6 0,-10 q4,4 0,10 Z', fl(CK['fur'], CK['line'], 1.6))
    return svg(160, 120, o, ''.join(d.defs))


# ======================================================================= ROBIN (faces LEFT)
RB = {'back': '#9C6B4A', 'sh': '#7E5338', 'line': '#5A3B26', 'breast': '#E0855A', 'breastSh': '#C96C44',
      'belly': '#F6EADB', 'beak': '#6E5A4A', 'beakD': '#4A3A2E', 'eye': '#2E1E14', 'leg': '#8A6A50', 'cheek': '#F4A9B0',
      'mark': '#8A6A50'}
ROBIN_PTS = [(26, 42), (30, 26), (44, 17), (58, 20), (68, 32), (84, 40), (95, 54), (96, 72), (86, 86), (66, 92),
             (46, 88), (32, 76), (26, 60)]


def robin(sing=False):
    d = Doc('r')
    o = ell(60, 96, 24, 2.6, f'fill="{RB["line"]}" opacity=".18"')
    # tail (right, tipped up)
    o += path('M86,64 L110,46 Q116,50 113,58 L94,76 Z', fl(RB['sh'], RB['line'], 3.2))
    for x in (54, 68):
        o += path(f'M{x},86 L{x},93', st(RB['leg'], 3.4))
        o += path(f'M{x - 7},96 L{x},93 L{x + 5},96', st(RB['leg'], 3))
    bd = ptsd(ROBIN_PTS)
    tpl = f'<path d="{bd}" {{a}}/>'
    cid = d.clip(tpl.format(a=''))
    back_fill = 'fill="%s"' % RB['back']
    hi = ell(40, 24, 8, 4, 'fill="#FFFFFF" opacity=".3" transform="rotate(-24 40 24)"')
    o += tpl.format(a=f'fill="{RB["sh"]}"')
    o += f'<g clip-path="url(#{cid})"><g transform="translate(-5,-5)">{tpl.format(a=back_fill)}</g>'
    o += ell(60, 96, 30, 14, f'fill="{RB["belly"]}"')
    o += ell(36, 62, 22, 27, f'fill="{RB["breastSh"]}"') + ell(33, 58, 19, 24, f'fill="{RB["breast"]}"')
    o += hi + '</g>'
    o += tpl.format(a=f'fill="none" stroke="{RB["line"]}" stroke-width="3.4" stroke-linejoin="round"')
    # wing
    o += d.shaded('<path d="M58,52 C72,46 90,54 90,70 C84,80 68,80 58,72 C54,64 54,58 58,52 Z" {a}/>', RB['back'], RB['sh'],
                  RB['line'], dx=-3, dy=-3, w=3)
    o += path('M66,70 Q76,72 84,66 M64,62 Q74,64 82,58', st(RB['sh'], 2))
    h = ''
    ex_, ey_ = 40, 32
    if sing:
        h += path(f'M{ex_ - 5},{ey_ + 1} Q{ex_},{ey_ - 5} {ex_ + 5},{ey_ + 1}', st(RB['eye'], 2.8))
        h += path('M27,34 L12,30 L27,39 Z', fl(RB['beak'], RB['beakD'], 2))
        h += path('M27,41 L14,47 L28,44 Z', fl(RB['beak'], RB['beakD'], 2))
        h += path('M27,39 L18,42 L27,41 Z', 'fill="#8A3F3A"')
    else:
        h += circ(ex_, ey_, 5.2, f'fill="{RB["eye"]}"') + circ(ex_ - 1.7, ey_ - 1.9, 2, 'fill="#FFFFFF"') + \
            circ(ex_ + 1.6, ey_ + 1.8, 0.8, 'fill="#FFFFFF"')
        h += path('M28,35 Q18,37 13,40 Q19,43 28,43 Z', fl(RB['beak'], RB['beakD'], 2))
    h += ell(42, 44, 4.5, 3, f'fill="{RB["cheek"]}" opacity=".8"')
    if sing:
        o += f'<g transform="rotate(-12 52 56)">{h}</g>'
        notes = ('M10,20 L10,6 L16,4 M10,20 m-4,0 a4,3 0 1,0 8,0 a4,3 0 1,0 -8,0 '
                 'M24,12 L24,0 M24,12 m-3.4,0 a3.4,2.6 0 1,0 6.8,0 a3.4,2.6 0 1,0 -6.8,0')
        o += path(notes, st('#FFFFFF', 5.5) + ' opacity=".6"') + path(notes, st(RB['mark'], 2.4))
    else:
        o += h
    return svg(120, 100, o, ''.join(d.defs))


# ======================================================================= ICON
def icon():
    d = Doc('i')
    wall = d.uid('w')
    d.defs.append(f'<linearGradient id="{wall}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FBEFD9"/>'
                  f'<stop offset="1" stop-color="#F0D9B4"/></linearGradient>')
    sky = d.uid('s')
    d.defs.append(f'<linearGradient id="{sky}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8FCDF2"/>'
                  f'<stop offset="1" stop-color="#E4F5FC"/></linearGradient>')
    o = rect(0, 0, 512, 512, 0, f'fill="url(#{wall})"')
    # arched window (centre-right, behind)
    wx0, wx1, wy0, wy1 = 196, 452, 40, 330
    arch = (f'M{wx0},{wy1} L{wx0},{wy0 + 128} A128,128 0 0 1 {wx1},{wy0 + 128} L{wx1},{wy1} Z')
    o += path(arch, fl('#FFF8EA', '#B08A5E', 6))
    inner = f'M{wx0 + 16},{wy1 - 12} L{wx0 + 16},{wy0 + 128} A112,112 0 0 1 {wx1 - 16},{wy0 + 128} L{wx1 - 16},{wy1 - 12} Z'
    cid = d.clip(f'<path d="{inner}"/>')
    o += path(inner, f'fill="url(#{sky})"')
    o += f'<g clip-path="url(#{cid})">'
    o += circ(386, 116, 50, 'fill="#FFFFFF" opacity=".45"') + circ(386, 116, 32, fl('#FFF3C4', '#F2D47A', 4))
    o += path('M220,230 C220,210 248,204 258,216 C266,198 300,200 302,222 C320,220 326,240 312,246 L222,246 Z', 'fill="#FFFFFF"')
    o += path('M196,330 C240,280 300,296 340,270 C380,248 430,262 460,250 L460,330 Z', 'fill="#BFE3A8"')
    o += '</g>'
    o += path(inner, 'fill="none" stroke="#B08A5E" stroke-width="5"')
    o += path(f'M324,{wy0 + 18} L324,{wy1 - 12} M{wx0 + 16},214 L{wx1 - 16},214', st('#FFF8EA', 12))
    o += path(f'M324,{wy0 + 18} L324,{wy1 - 12} M{wx0 + 16},214 L{wx1 - 16},214', st('#B08A5E', 3) + ' opacity=".5"')
    o += rect(wx0 - 16, wy1 - 6, wx1 - wx0 + 32, 18, 8, fl('#E9C29A', '#9C6A3E', 5))
    # a little herb pot on the sill
    o += path('M400,318 L432,318 L428,340 L404,340 Z', fl('#D98E6A', '#9C5A3E', 4))
    o += path('M416,318 C404,300 400,290 408,284 M416,318 C418,298 424,288 432,288 M416,318 C412,296 416,280 420,276',
              st('#6FA35A', 6))
    # counter
    o += rect(0, 418, 512, 94, 0, fl('#C9935F', '#8E5F3A', 0))
    o += rect(-6, 404, 524, 24, 10, fl('#E2B07A', '#8E5F3A', 6))
    for x in (120, 290, 440):
        o += path(f'M{x},430 L{x},512', st('#A97546', 5))
    o += path('M0,470 L512,470', st('#B98352', 4) + ' opacity=".8"')
    # Miu (drumming), scaled up, standing on the counter on the left
    sc = 1.34
    tx, ty = 172 - 150 * sc, 418 - 292 * sc
    kd = Doc('ik')
    kb, tip, ftip, _ = miu(kd, 'icon')
    d.defs.extend(kd.defs)

    def T(p):
        return tx + p[0] * sc, ty + p[1] * sc
    t1, t2 = T(tip), T(ftip)
    pw = 140
    pcx = round((t1[0] + t2[0]) / 2 + 22)       # the spoons land on the lid
    o += ell(pcx, 418, pw * 0.58, 9, 'fill="#5E4030" opacity=".25"')
    o += pot(d, pcx, 418, pw, RED, lift=8, tilt=4)
    o += ell(172, 418, 92, 9, 'fill="#5E4030" opacity=".25"')
    o += f'<g transform="translate({f(tx)},{f(ty)}) scale({sc})">{kb}</g>'
    # bong! rings round the lid + sparkles
    top = 418 - 0.62 * pw
    for ang in (-160, -128, -52, -20):
        a = math.radians(ang)
        x0, y0 = pcx + 92 * math.cos(a), top - 26 + 34 * math.sin(a)
        x1, y1 = pcx + 116 * math.cos(a), top - 26 + 56 * math.sin(a)
        o += path(f'M{f(x0)},{f(y0)} L{f(x1)},{f(y1)}', st('#FFFFFF', 11)) + path(f'M{f(x0)},{f(y0)} L{f(x1)},{f(y1)}', st('#E8A04A', 4.6))
    o += star4(pcx + 70, top - 120, 14, w=2.4) + star4(pcx - 40, top - 140, 10, w=2.2) + star4(52, 96, 12, w=2.2)
    return svg(512, 512, o, ''.join(d.defs))


def main():
    tbl = write_miu()
    write('characters/chick.svg', chick(False))
    write('characters/chick_flap.svg', chick(True))
    write('characters/robin.svg', robin(False))
    write('characters/robin_sing.svg', robin(True))
    write('icon.svg', icon())
    for old in ('seal', 'seal_clap', 'puffin', 'puffin_sing'):
        p = os.path.join(OUT, 'characters', old + '.svg')
        if os.path.exists(p):
            os.remove(p)
    for k, v in tbl.items():
        print(f'{k:10s} {v}')


if __name__ == '__main__':
    main()
