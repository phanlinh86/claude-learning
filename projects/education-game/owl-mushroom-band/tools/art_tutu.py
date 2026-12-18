#!/usr/bin/env python3
"""Character art generator for Tutu's Mushroom Band (character artist A). 100 % original vector art.

Writes (relative to game/assets/default/):
  characters/tutu_{idle,blink,talk,happy,cheer,think,oops,wave,point,dance,beat}.svg + tutu_full_wave.svg
        0 0 300 300, FEET ANCHOR (150,292). Tutu, a little round owlet (warm-taupe feathers, cream belly with tiny V
        feather marks, a pale heart-shaped facial disc, two small ear tufts, big round eyes with dark-brown irises and
        large catch-lights, rosy cheeks, a tiny peach beak, peach feet and a cream knitted scarf with taupe stripes) stands
        turned 3/4 to the RIGHT, eyes on the viewer; the wing tips work like hands and hold two twig drumsticks.
        Head, tufts, body, scarf, tail and feet are IDENTICAL in every frame; only eyes, beak, brows, the wings + sticks
        and the motion marks change (oops / think tilt the head a few degrees around the neck, dance tilts the whole owl
        and lifts one foot).
        beat = both sticks down mid-strike; full_wave = title pose waving a stick beside a small red spotted mushroom
        on a mossy stump.
        docs/art/tutu_hand.json gives per frame the near stick tip, the far stick tip, both wing tips, the head top and
        the near eye.
  characters/hedgehog.svg, hedgehog_ball.svg   0 0 160 120, bottom anchor (80,116), facing RIGHT (a little hedgehog;
        ball = curled up into a spiky ball, the nose peeking out)
  characters/robin.svg, robin_sing.svg         0 0 120 100, feet anchor (60,96), facing LEFT (a little robin; unchanged)
  icon.svg                                     0 0 512 512, full bleed, opaque, no text: Tutu drumming a red spotted
        mushroom on a mossy stump on a lawn, a bluebell vine above, a bright sky with a small rainbow.

Usage: python3 tools/art_tutu.py [outDir]
Style (docs/DESIGN.md section 3 + T.5): flat cartoon, ~4 px outline (at 256) in a darker tone (never black), one-step
cel shade (lower right) + one soft highlight (upper left); no <text>/fonts/scripts/external refs, no filters.
Deterministic: re-running gives byte-identical files.
"""
import json
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'game', 'assets', 'default')
HAND_JSON = os.path.join(ROOT, 'docs', 'art', 'tutu_hand.json')
LW = 4.6  # outline width at viewBox 300 (= 4 px at 256)

P = {  # Tutu palette (DESIGN.md T.5) — never an answer colour as a big area
    'body': '#B8977A', 'bodySh': '#8F7259', 'line': '#5A4636', 'bodyHi': '#D2B89F', 'farSh': '#7E634D',
    'belly': '#F6EBDA', 'bellySh': '#E3D3BC', 'vmark': '#B8977A',
    'disc': '#F1E4D0', 'discSh': '#E3D3BC', 'discLine': '#C9AE8E',
    'eyeW': '#FFFFFF', 'eyeRim': '#8F7259', 'iris': '#4A3426', 'irisHi': '#7A5A42', 'pupil': '#21150D',
    'cheek': '#F4A9B0', 'beak': '#F2B48A', 'beakD': '#C98A5E', 'mouth': '#7A3F3A', 'tongue': '#F29AA6',
    'foot': '#F2B48A', 'footD': '#C98A5E',
    'scarf': '#FBF1E2', 'scarfSh': '#E6D6BF', 'scarfLine': '#A88B6E', 'stripe': '#B8977A',
    'wood': '#B98A5A', 'woodLine': '#6E4E30', 'woodHi': '#D9B183', 'leaf': '#8CC063', 'leafLine': '#4F7A36',
    'mark': '#8A6A50', 'markHalo': '#FFFFFF',
}
RED = ('#E84A4A', '#A8282E', '#F7A0A0')        # answer red (the mushroom in full_wave / icon only)
SPOT = '#FFFDF6'
STALK = ('#FFF3DE', '#E3CFAE', '#B89B72')
STUMP = {'top': '#E7C894', 'ring': '#C49A62', 'bark': '#8A6A4A', 'barkD': '#6E5238', 'moss': '#8DBF6A',
         'mossD': '#6E9E50', 'line': '#5A4636'}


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




# ======================================================================= TUTU
# geometry (viewBox 300, feet anchor 150,292). Owlet proportions: a big round head (≈ half the height) on a round body,
# the facial disc and the eyes shifted a little to the right (3/4 view towards the mushrooms).
HEAD_TOP = 30                      # top of the ear tufts (speech bubble / stars go above this)
HEAD_PTS = [(152, 36), (196, 42), (228, 66), (244, 104), (240, 142), (222, 172), (190, 190), (152, 196),
            (114, 192), (82, 176), (64, 146), (62, 106), (78, 68), (110, 44)]
TUFT_N = [(84, 66), (88, 32), (116, 48)]          # near tuft: base, tip, base
TUFT_F = [(190, 44), (222, 30), (218, 62)]        # far tuft
DISC_PTS = [(164, 76), (186, 64), (214, 68), (234, 90), (240, 118), (232, 146), (210, 166), (168, 184),
            (126, 174), (96, 156), (82, 126), (88, 94), (110, 70), (140, 66)]
EYE_N = (128, 118, 29)                            # near eye (viewer's left, bigger)
EYE_F = (202, 114, 25)                            # far eye (towards the mushrooms, foreshortened)
BEAK = (166, 142)
BODY = [(152, 168), (196, 176), (222, 204), (230, 240), (220, 272), (192, 289), (152, 293), (112, 289), (86, 274),
        (74, 242), (82, 206), (108, 178)]
S_F = (212, 208)                   # far shoulder (right side, slightly behind)
S_N = (94, 212)                    # near shoulder (left side, in front)
STICK_L = 64                       # wing tip → stick tip
NECK = (152, 192)

# wings: [shoulder, bend, tip] + stick angle (deg, 0 = right, -90 = up)
#   kind: 'stick' | 'open' (the far wing waves, the near wing holds both sticks) | 'cover' (far wing over the beak)
#   farFront = far wing drawn in front of the head
ARMS = {
    'idle':  ([S_F, (238, 224), (244, 246)], -66, [S_N, (74, 230), (78, 252)], -110, 'stick', False),
    'talk':  ([S_F, (240, 214), (250, 202)], -62, [S_N, (74, 230), (78, 252)], -110, 'stick', False),
    'happy': ([S_F, (242, 216), (254, 220)], -58, [S_N, (70, 222), (62, 232)], -124, 'stick', False),
    'cheer': ([S_F, (240, 188), (246, 154)], -80, [S_N, (70, 190), (64, 156)], -100, 'stick', False),
    'think': ([S_F, (236, 232), (186, 178)], -28, [S_N, (74, 230), (78, 252)], -110, 'stick', True),
    'oops':  ([S_F, (238, 214), (178, 156)], -34, [S_N, (74, 230), (78, 252)], -110, 'cover', True),
    'wave':  ([S_F, (244, 186), (254, 150)], -80, [S_N, (74, 230), (78, 252)], -98, 'open', False),
    'point': ([S_F, (242, 206), (254, 196)], -58, [S_N, (74, 230), (78, 252)], -110, 'stick', False),
    'dance': ([S_F, (242, 188), (252, 158)], -66, [S_N, (70, 228), (60, 236)], -116, 'stick', False),
    'beat':  ([S_F, (236, 226), (246, 230)], 56, [S_N, (116, 252), (150, 254)], 30, 'stick', False),
    'full_wave': ([S_F, (234, 220), (236, 214)], 52, [S_N, (70, 192), (60, 158)], -112, 'stick', False),
    'icon':  ([S_F, (244, 196), (256, 168)], 30, [S_N, (150, 240), (204, 222)], 6, 'stick', False),
}
ARMS['blink'] = ARMS['idle']

POSES = {
    #             eyes      beak      brows    look      tilt  tail
    'idle':      ('open',   'closed', None,    (2, 3),   0,    'rest'),
    'blink':     ('closed', 'closed', None,    (2, 3),   0,    'rest'),
    'talk':      ('open',   'talk',   None,    (2, 3),   0,    'rest'),
    'happy':     ('happy',  'big',    None,    (0, 0),   0,    'rest'),
    'cheer':     ('happy',  'big',    None,    (0, 0),   0,    'wag'),
    'think':     ('look',   'closed', (2, 6),  (5, -9),  6,    'rest'),
    'oops':      ('wide',   None,     (7, 4),  (-1, 1),  -6,   'rest'),
    'wave':      ('open',   'big',    None,    (2, 3),   0,    'rest'),
    'point':     ('look',   'talk',   (4, 4),  (7, -2),  0,    'rest'),
    'dance':     ('happy',  'big',    None,    (0, 0),   0,    'wag'),
    'beat':      ('wide',   'closed', (3, 3),  (6, 4),   0,    'rest'),
    'full_wave': ('open',   'big',    None,    (2, 3),   0,    'rest'),
    'icon':      ('happy',  'big',    None,    (0, 0),   0,    'wag'),
}


def eye(cx, cy, r, mode='open', look=(0, 2), sx=1.0):
    """Big round owl eye: white with a thin taupe rim, a large dark-brown iris, a pupil and two catch-lights."""
    rx, ry = r * sx, r * 1.02
    o = ''
    if mode in ('open', 'wide', 'look'):
        o += ell(cx, cy, rx, ry, fl(P['eyeW'], P['eyeRim'], 3.2))
        k = 0.7 if mode != 'wide' else 0.62
        ix, iy = cx + look[0] * 0.55 * sx, cy + look[1] * 0.5
        o += ell(ix, iy, rx * k, ry * k, f'fill="{P["iris"]}"')
        o += ell(ix + rx * 0.06, iy + ry * k * 0.45, rx * k * 0.66, ry * k * 0.36, f'fill="{P["irisHi"]}" opacity=".8"')
        o += ell(ix, iy, rx * k * 0.5, ry * k * 0.5, f'fill="{P["pupil"]}"')
        o += ell(ix - rx * 0.24, iy - ry * 0.26, rx * 0.25, ry * 0.23, 'fill="#FFFFFF"')
        o += circ(ix + rx * 0.24, iy + ry * 0.24, r * 0.1, 'fill="#FFFFFF"')
    elif mode == 'closed':          # gentle closed lids (a down-curved arc with tiny lashes)
        o += path(f'M{f(cx - rx * 0.8)},{f(cy - r * 0.05)} Q{f(cx)},{f(cy + r * 0.55)} {f(cx + rx * 0.8)},{f(cy - r * 0.05)}',
                  st(P['line'], 4.6))
        o += path(f'M{f(cx - rx * 0.8)},{f(cy - r * 0.05)} L{f(cx - rx * 0.98)},{f(cy - r * 0.2)}', st(P['line'], 3))
    elif mode == 'happy':           # smiling ^ arcs
        o += path(f'M{f(cx - rx * 0.72)},{f(cy + r * 0.3)} Q{f(cx)},{f(cy - r * 0.72)} {f(cx + rx * 0.72)},{f(cy + r * 0.3)}',
                  st(P['line'], 5.2))
    return o


def beak(mode):
    bx, by = BEAK
    line = P['beakD']
    o = ''
    upper = f'M{bx - 9},{by - 6} Q{bx},{by - 11} {bx + 9},{by - 6} Q{bx + 5},{by + 6} {bx + 1},{by + 12} Q{bx - 4},{by + 6} {bx - 9},{by - 6} Z'
    if mode in ('talk', 'big'):
        w, d = (8, 13) if mode == 'talk' else (11, 18)
        cav = (f'M{bx - w},{by + 2} Q{bx},{by} {bx + w},{by + 2} Q{bx + w - 1},{by + d} {bx},{by + d + 1} '
               f'Q{bx - w + 1},{by + d} {bx - w},{by + 2} Z')
        o += path(cav, fl(P['mouth'], P['line'], 2.6))
        o += ell(bx, by + d - 3.5, w * 0.55, 3.4, f'fill="{P["tongue"]}"')
        o += path(f'M{bx - 6},{by + d - 1} Q{bx},{by + d + 5} {bx + 6},{by + d - 1}', fl(P['beak'], line, 2.2))
        upper = f'M{bx - 9},{by - 7} Q{bx},{by - 12} {bx + 9},{by - 7} Q{bx + 5},{by + 2} {bx + 1},{by + 6} Q{bx - 4},{by + 2} {bx - 9},{by - 7} Z'
    o += path(upper, fl(P['beak'], line, 2.4))
    o += ell(bx - 3, by - 6, 2.6, 1.4, 'fill="#FFFFFF" opacity=".65"')
    return o


def tuft(doc, pts, far=False):
    (b1x, b1y), (tx, ty), (b2x, b2y) = pts
    mx, my = (b1x + b2x) / 2, (b1y + b2y) / 2
    # a soft feather tuft: main point + a smaller second point on the inner side
    sx_, sy_ = tx + (b2x - tx) * 0.45 + (mx - tx) * 0.12, ty + (b2y - ty) * 0.45 + (my - ty) * 0.12
    s2x, s2y = tx + (b2x - tx) * 0.62 + (tx - mx) * 0.18, ty + (b2y - ty) * 0.62 + (ty - my) * 0.18
    d = (f'M{b1x},{b1y} Q{f((b1x + tx) / 2 - 3)},{f((b1y + ty) / 2 + 2)} {tx},{ty} '
         f'Q{f(sx_ + 2)},{f(sy_ - 6)} {f(sx_)},{f(sy_)} L{f(s2x)},{f(s2y)} '
         f'Q{f((s2x + b2x) / 2 + 3)},{f((s2y + b2y) / 2)} {b2x},{b2y} Q{f(mx)},{f(my + 10)} {b1x},{b1y} Z')
    base, sh = (P['bodySh'], P['farSh']) if far else (P['body'], P['bodySh'])
    o = doc.shaded(f'<path d="{d}" {{a}}/>', base, sh, P['line'], dx=-4, dy=-4)
    # two feather lines inside the tuft
    o += path(f'M{f(mx + (tx - mx) * 0.2)},{f(my + (ty - my) * 0.2 + 4)} L{f(mx + (tx - mx) * 0.62)},{f(my + (ty - my) * 0.62)}',
              st(P['farSh'] if far else P['bodySh'], 2.6))
    return o


def head(doc, pose):
    eyes, bk, brows, look, tilt, _ = POSES[pose]
    o = tuft(doc, TUFT_F, far=True) + tuft(doc, TUFT_N)
    hd = ptsd(HEAD_PTS)
    hi = ell(92, 92, 10, 20, 'fill="#FFFFFF" opacity=".22" transform="rotate(30 92 92)"')
    o += doc.shaded(f'<path d="{hd}" {{a}}/>', P['body'], P['bodySh'], P['line'], dx=-12, dy=-10, hi=hi)
    # little feather scallops on the crown
    o += path('M120,52 q6,6 12,0 q6,6 12,0 M146,44 q6,6 12,0 q6,6 12,0 q6,6 12,0', st(P['bodySh'], 2.6))
    # heart-shaped facial disc (a soft lighter rim inside, so it reads as feathers)
    dd = ptsd(DISC_PTS)
    o += doc.shaded(f'<path d="{dd}" {{a}}/>', P['disc'], P['discSh'], P['discLine'], dx=-6, dy=-6, w=3)
    o += path('M164,80 L164,100', st(P['discSh'], 3))
    # cheeks
    o += ell(106, 152, 12, 7, f'fill="{P["cheek"]}" opacity=".9"')
    o += ell(222, 144, 7, 6, f'fill="{P["cheek"]}" opacity=".9"')
    lk = look if pose not in ('think',) else look
    o += eye(*EYE_N, mode=eyes, look=lk)
    o += eye(*EYE_F, mode=eyes, look=(lk[0] * 0.8, lk[1] * 0.8), sx=0.86)
    if brows:
        for (cx, cy, r), lift in zip((EYE_N, EYE_F), brows):
            y = cy - r - 8 - lift
            o += path(f'M{f(cx - 9)},{f(y + 4)} Q{f(cx)},{f(y - 3)} {f(cx + 9)},{f(y + 4)}', st(P['line'], 3.6))
    if bk:
        o += beak(bk)
    if tilt:
        o = f'<g transform="rotate({tilt} {NECK[0]} {NECK[1]})">{o}</g>'
    return o


def twig(gx, gy, ang, L=STICK_L, leaf=True):
    """A twig drumstick gripped at (gx, gy) pointing at ang: a slightly bent stick with a knobbly striking tip and a tiny
    green leaf at the butt end. Returns svg and the striking tip."""
    a = math.radians(ang)
    tx, ty = math.cos(a), math.sin(a)
    nx, ny = -ty, tx
    bx, by = gx - tx * 9, gy - ty * 9
    ex, ey = gx + tx * L, gy + ty * L
    mx, my = (bx + ex) / 2 + nx * 2.5, (by + ey) / 2 + ny * 2.5
    d = f'M{f(bx)},{f(by)} Q{f(mx)},{f(my)} {f(ex)},{f(ey)}'
    o = ''
    if leaf:   # tiny leaf on a stub just below the knobbly tip
        sx, sy = gx + tx * L * 0.74, gy + ty * L * 0.74
        lx, ly = sx - nx * 8 + tx * 3, sy - ny * 8 + ty * 3
        la = math.degrees(math.atan2(ly - sy, lx - sx))
        o += path(f'M{f(sx)},{f(sy)} L{f(lx)},{f(ly)}', st(P['woodLine'], 2.4))
        o += (f'<ellipse cx="{f(lx + math.cos(math.radians(la)) * 5)}" cy="{f(ly + math.sin(math.radians(la)) * 5)}" '
              f'rx="7" ry="3.8" {fl(P["leaf"], P["leafLine"], 1.8)} '
              f'transform="rotate({f(la)} {f(lx + math.cos(math.radians(la)) * 5)} {f(ly + math.sin(math.radians(la)) * 5)})"/>')
    o += path(d, st(P['woodLine'], 11.5)) + path(d, st(P['wood'], 6.4))
    # a little side nub halfway
    qx, qy = gx + tx * L * 0.45, gy + ty * L * 0.45
    o += path(f'M{f(qx)},{f(qy)} L{f(qx + nx * 7 + tx * 4)},{f(qy + ny * 7 + ty * 4)}', st(P['woodLine'], 5.6))
    o += path(f'M{f(qx)},{f(qy)} L{f(qx + nx * 6 + tx * 3.4)},{f(qy + ny * 6 + ty * 3.4)}', st(P['wood'], 2.4))
    # knobbly striking tip
    o += circ(ex, ey, 7.4, fl(P['wood'], P['woodLine'], 3.2))
    o += circ(ex - 1.8, ey - 2, 2, f'fill="{P["woodHi"]}"')
    return o, (ex, ey)


def wing_tip(x, y, ang, far=False, open_=False):
    """The feathered wing tip that grips the stick (a rounded mitten with three primary notches); open_ = fanned out."""
    base, sh = (P['bodySh'], P['farSh']) if far else (P['body'], P['bodySh'])
    a = math.radians(ang)
    o = ''
    if open_:
        for k, da in enumerate((-50, -18, 14, 46)):
            b = ang + da
            cx, cy = x + math.cos(math.radians(b)) * 14, y + math.sin(math.radians(b)) * 14
            o += (f'<ellipse cx="{f(cx)}" cy="{f(cy)}" rx="14" ry="6.6" {fl(sh if k % 2 else base, P["line"], 3)} '
                  f'transform="rotate({f(b)} {f(cx)} {f(cy)})"/>')
        o += circ(x, y, 11, f'fill="{base}"')
        return o
    cx, cy = x + math.cos(a) * 2, y + math.sin(a) * 2
    o += f'<ellipse cx="{f(cx)}" cy="{f(cy)}" rx="13.5" ry="11.5" {fl(base, P["line"], 3.4)} transform="rotate({f(ang)} {f(cx)} {f(cy)})"/>'
    nx, ny = -math.sin(a), math.cos(a)
    for k in (-0.45, 0.45):   # primary notches at the tip
        px, py = cx + math.cos(a) * 12 + nx * k * 11, cy + math.sin(a) * 12 + ny * k * 11
        o += path(f'M{f(px)},{f(py)} L{f(px - math.cos(a) * 6)},{f(py - math.sin(a) * 6)}', st(P['line'], 2.4))
    o += circ(cx - math.cos(a) * 3 - nx * 3, cy - math.sin(a) * 3 - ny * 3, 3, 'fill="#FFFFFF" opacity=".22"')
    return o


def wing(doc, pts, ang, kind, far=False):
    """Feathered wing (tapered limb with two covert lines) + wing tip + twig(s). Returns svg and the stick tip (the
    wing-tip centre for 'open' / 'cover')."""
    d = flipper_path(pts, 17 if far else 18, 11)
    base, sh = (P['bodySh'], P['farSh']) if far else (P['body'], P['bodySh'])
    o = doc.shaded(f'<path d="{d}" {{a}}/>', base, sh, P['line'], dx=-5, dy=-5, w=4.2)
    (x0, y0), (x1, y1), (x2, y2) = pts
    for t in (0.34, 0.58):   # covert feather scallops across the wing
        x = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * x1 + t * t * x2
        y = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * y1 + t * t * y2
        dx = 2 * (1 - t) * (x1 - x0) + 2 * t * (x2 - x1)
        dy = 2 * (1 - t) * (y1 - y0) + 2 * t * (y2 - y1)
        ln = math.hypot(dx, dy) or 1
        nx, ny = -dy / ln * 9, dx / ln * 9
        o += path(f'M{f(x + nx)},{f(y + ny)} Q{f(x + dx / ln * 6)},{f(y + dy / ln * 6)} {f(x - nx)},{f(y - ny)}',
                  st(P['farSh'] if far else P['bodySh'], 2.4))
    hx, hy = x2, y2
    wang = math.degrees(math.atan2(y2 - y1, x2 - x1))
    if kind == 'open':
        return o + wing_tip(hx, hy, wang, far, True), (hx, hy)
    if kind == 'cover':     # wing tip over the beak, the stick pointing up-right behind it
        sk, tip = twig(hx + 10, hy - 4, ang, STICK_L - 6)
        return sk + o + wing_tip(hx, hy, wang, far), tip
    sk, tip = twig(hx, hy, ang)
    if kind == 'two':
        sk2, _ = twig(hx, hy, ang - 24, STICK_L - 4, leaf=False)
        sk = sk2 + sk
    return o + sk + wing_tip(hx, hy, wang, far), tip


def tail(kind):
    if kind == 'wag':
        d = 'M92,264 Q72,254 62,262 Q60,270 68,272 Q62,280 70,284 Q78,288 96,282 Z'
    else:
        d = 'M92,270 Q74,266 66,274 Q64,282 72,283 Q70,290 80,290 L98,286 Z'
    o = path(d, fl(P['bodySh'], P['line'], 4))
    if kind == 'wag':
        o += path('M40,244 Q32,256 36,270 M30,232 Q18,252 24,274', st(P['mark'], 3.6) + ' opacity=".75"')
    return o


SCARF = 'M80,180 Q152,212 228,176 L230,196 Q152,234 80,200 Z'
SCARF_END = 'M98,196 L124,204 L118,246 L92,242 Z'


def scarf(doc):
    est = path('M90,214 L130,221 M88,229 L128,236', st(P['stripe'], 6))
    o = doc.shaded(f'<path d="{SCARF_END}" {{a}}/>', P['scarf'], P['scarfSh'], P['scarfLine'], dx=-6, dy=-3, w=3.6, hi=est)
    for x in (95, 102, 109, 116):   # fringe
        o += path(f'M{x},{243 + (x - 92) * 0.1} L{x - 1},{252 + (x - 92) * 0.1}', st(P['scarfLine'], 3))
    sst = path('M112,180 L114,230 M152,186 L152,236 M192,180 L190,230', st(P['stripe'], 9))
    sst += path('M84,191 Q152,224 226,187', st(P['scarfSh'], 2) + ' stroke-dasharray="2 5"')
    o += doc.shaded(f'<path d="{SCARF}" {{a}}/>', P['scarf'], P['scarfSh'], P['scarfLine'], dx=-8, dy=-4, w=3.8, hi=sst)
    return o


def body(doc):
    bd = ptsd(BODY)
    hi = ell(96, 236, 8, 18, 'fill="#FFFFFF" opacity=".2" transform="rotate(20 96 236)"')
    o = doc.shaded(f'<path d="{bd}" {{a}}/>', P['body'], P['bodySh'], P['line'], dx=-12, dy=-8, hi=hi)
    bel = doc.shaded('<ellipse cx="162" cy="246" rx="46" ry="42" {a}/>', P['belly'], P['bellySh'], P['bellySh'],
                     dx=-6, dy=-5, w=0)
    o += bel
    for (x, y) in ((140, 230), (162, 226), (184, 230), (150, 250), (174, 250), (162, 270)):
        o += path(f'M{x - 5},{y - 3} L{x},{y + 2} L{x + 5},{y - 3}', st(P['vmark'], 2.6))
    return o


def foot(x, y, lift=False):
    o = ''
    for dx in (-8, 0, 8):
        o += ell(x + dx, y - (2 if dx == 0 else 0), 5.8, 6.4, fl(P['foot'], P['footD'], 2.8))
    o += ell(x - 2, y - 4, 2.2, 1.4, 'fill="#FFFFFF" opacity=".6"')
    return o


def feet(lift_near=False):
    far = foot(180, 286)
    near = foot(104, 268) if lift_near else foot(128, 287)
    return far + near


def stump(doc, cx, bottom, w, h=None):
    """A low mossy tree stump (log slice in slight perspective). Returns svg and the top centre y."""
    h = h or w * 0.34
    ry = w * 0.16
    top = bottom - h
    side = (f'M{f(cx - w / 2)},{f(top)} L{f(cx - w / 2 + 2)},{f(bottom - ry * 0.5)} Q{f(cx)},{f(bottom + ry * 0.9)} '
            f'{f(cx + w / 2 - 2)},{f(bottom - ry * 0.5)} L{f(cx + w / 2)},{f(top)} Z')
    lw = max(2.4, w * 0.04)
    o = doc.shaded(f'<path d="{side}" {{a}}/>', STUMP['bark'], STUMP['barkD'], STUMP['line'], dx=-w * 0.14, dy=0, w=lw)
    for k in (-0.22, 0.06, 0.3):
        x = cx + k * w
        o += path(f'M{f(x)},{f(top + ry + 2)} L{f(x + 1)},{f(bottom - ry * 0.2)}', st(STUMP['barkD'], lw * 0.8))
    o += ell(cx, top, w / 2, ry, fl(STUMP['top'], STUMP['line'], lw))
    o += ell(cx, top, w * 0.3, ry * 0.58, st(STUMP['ring'], lw * 0.6))
    o += ell(cx, top, w * 0.14, ry * 0.28, st(STUMP['ring'], lw * 0.6))
    # moss tufts on the rim
    for (k, s) in ((-0.42, 1.0), (-0.2, 0.8), (0.32, 0.9), (0.46, 0.7)):
        x, y = cx + k * w, top + ry * (0.55 if k < 0 else 0.5)
        o += path(f'M{f(x - 9 * s)},{f(y + 3)} Q{f(x - 8 * s)},{f(y - 6 * s)} {f(x)},{f(y - 5 * s)} Q{f(x + 8 * s)},{f(y - 7 * s)} '
                  f'{f(x + 9 * s)},{f(y + 3)} Z', fl(STUMP['moss'], STUMP['mossD'], lw * 0.7))
    return o, top


def mushroom(doc, cx, bottom, w, col=RED, squash=0.0, lw=None):
    """A red spotted mushroom (rounded cap + chunky cream stalk with a skirt ring), standing at (cx, bottom)."""
    base, dark, light = col
    lw = lw or max(2.6, w * 0.045)
    sh = w * 0.34
    sw = w * 0.38
    sy = 1 - squash
    o = ''
    stk = (f'M{f(cx - sw * 0.42)},{f(bottom - sh)} Q{f(cx - sw * 0.5)},{f(bottom - sh * 0.3)} {f(cx - sw * 0.56)},{f(bottom - 2)} '
           f'Q{f(cx)},{f(bottom + 4)} {f(cx + sw * 0.56)},{f(bottom - 2)} Q{f(cx + sw * 0.5)},{f(bottom - sh * 0.3)} '
           f'{f(cx + sw * 0.42)},{f(bottom - sh)} Z')
    o += doc.shaded(f'<path d="{stk}" {{a}}/>', STALK[0], STALK[1], P['line'], dx=-sw * 0.25, dy=0, w=lw)
    o += path(f'M{f(cx - sw * 0.46)},{f(bottom - sh * 0.62)} Q{f(cx)},{f(bottom - sh * 0.45)} {f(cx + sw * 0.46)},{f(bottom - sh * 0.62)}',
              st(STALK[2], lw * 0.8))
    ch = w * 0.56 * sy
    cb = bottom - sh + w * 0.06
    cap = (f'M{f(cx - w / 2)},{f(cb)} C{f(cx - w / 2)},{f(cb - ch * 1.25)} {f(cx + w / 2)},{f(cb - ch * 1.25)} {f(cx + w / 2)},{f(cb)} '
           f'Q{f(cx)},{f(cb + w * 0.1)} {f(cx - w / 2)},{f(cb)} Z')
    hi = ell(cx - w * 0.22, cb - ch * 0.62, w * 0.1, w * 0.05, f'fill="{light}" opacity=".9" transform="rotate(-30 {f(cx - w * 0.22)} {f(cb - ch * 0.62)})"')
    spots = ''
    for (kx, ky, kr) in ((-0.28, 0.42, 0.075), (0.0, 0.7, 0.09), (0.28, 0.4, 0.08), (0.12, 0.25, 0.05), (-0.12, 0.22, 0.05),
                         (0.38, 0.16, 0.045), (-0.4, 0.16, 0.045)):
        spots += ell(cx + kx * w, cb - ch * ky, w * kr, w * kr * 0.86 * sy, f'fill="{SPOT}"')
    o += doc.shaded(f'<path d="{cap}" {{a}}/>', base, dark, dark, dx=-w * 0.1, dy=-w * 0.06, w=lw, hi=hi + spots)
    o += path(f'M{f(cx - w * 0.42)},{f(cb + w * 0.02)} Q{f(cx)},{f(cb + w * 0.1)} {f(cx + w * 0.42)},{f(cb + w * 0.02)}',
              st(STALK[1], lw * 0.7))
    return o, cb - ch * 0.94


def tutu(doc, pose):
    eyes, bk, brows, look, tilt, tail_kind = POSES[pose]
    aF, angF, aN, angN, kind, far_front = ARMS[pose]
    if kind == 'open':
        far_svg, far_tip = wing(doc, aF, angF, 'open', far=True)
        near_svg, near_tip = wing(doc, aN, angN, 'two')
    elif kind == 'cover':
        far_svg, far_tip = wing(doc, aF, angF, 'cover', far=True)
        near_svg, near_tip = wing(doc, aN, angN, 'stick')
    else:
        far_svg, far_tip = wing(doc, aF, angF, 'stick', far=True)
        near_svg, near_tip = wing(doc, aN, angN, 'stick')
    o = tail(tail_kind)
    if not far_front and pose != 'full_wave':
        o += far_svg
    o += body(doc) + feet(pose == 'dance')
    if pose == 'full_wave':   # the small red mushroom on a stump beside him, the far stick resting on its cap
        o += ell(264, 292, 34, 4, f'fill="{P["line"]}" opacity=".18"')
        so, top = stump(doc, 264, 292, 56, 18)
        mo, _ = mushroom(doc, 264, top + 4, 56)
        o += so + mo
        o += far_svg
    o += scarf(doc)
    o += head(doc, pose)
    if far_front:
        o += far_svg
    soft = st(P['mark'], 3.6) + ' opacity=".8"'
    ring = f'fill="none" stroke="{P["mark"]}" stroke-width="2.6" opacity=".85"'
    ex = ''
    if pose in ('wave', 'full_wave'):
        hx, hy = (far_tip if pose == 'wave' else near_tip)
        s = 1 if pose == 'wave' else -1
        ex += path(f'M{f(hx + s * 18)},{f(hy - 8)} Q{f(hx + s * 26)},{f(hy + 4)} {f(hx + s * 24)},{f(hy + 18)} '
                   f'M{f(hx + s * 26)},{f(hy - 22)} Q{f(hx + s * 36)},{f(hy - 6)} {f(hx + s * 33)},{f(hy + 14)}', soft)
    if pose == 'cheer':
        for (x, y, r) in ((26, 150, 5), (282, 128, 5), (20, 118, 3.4), (290, 98, 3.4)):
            ex += circ(x, y, r, ring)
    if pose == 'dance':
        ex += path('M94,262 Q86,250 92,240 M156,266 Q164,254 158,244', soft)
        ex += circ(282, 132, 3.6, ring) + circ(24, 196, 3.2, ring)
    if pose == 'oops':
        ex += path('M250,44 Q250,32 260,32 Q270,32 268,42 Q266,50 258,52 L258,58', st(P['mark'], 4) + ' opacity=".85"')
        ex += circ(258, 68, 2.8, f'fill="{P["mark"]}" opacity=".85"')
    if pose == 'think':
        for (x, y, r) in ((240, 58, 3.4), (256, 42, 5), (274, 26, 7)):
            ex += circ(x, y, r, ring)
    if pose == 'beat':
        for (x, y) in (far_tip, near_tip):
            ex += path(f'M{f(x - 6)},{f(y - 16)} L{f(x - 9)},{f(y - 26)} M{f(x + 6)},{f(y - 14)} L{f(x + 12)},{f(y - 22)}', soft)
    o += soft_marks(ex)
    o += near_svg
    if pose == 'dance':   # the whole owl leans into the beat, pivoting on the standing (far) foot
        o = f'<g transform="translate(0,-6) rotate(-7 180 290)">{o}</g>'
        rot_ = lambda p: (rot(p[0], p[1], -7, 180, 290)[0], rot(p[0], p[1], -7, 180, 290)[1] - 6)
        near_tip, far_tip = rot_(near_tip), rot_(far_tip)
        aN = [*aN[:-1], rot_(aN[-1])]
        aF = [*aF[:-1], rot_(aF[-1])]
    paws = {'nearPaw': [round(aN[-1][0]), round(aN[-1][1])], 'farPaw': [round(aF[-1][0]), round(aF[-1][1])]}
    return o, near_tip, far_tip, paws


def write_tutu():
    out = {}
    for pose in POSES:
        if pose == 'icon':
            continue
        d = Doc('k')
        b, tip, ftip, paws = tutu(d, pose)
        write(f'characters/tutu_{pose}.svg', svg(300, 300, b, ''.join(d.defs)))
        out[pose] = {'hand': [round(tip[0]), round(tip[1])], 'farHand': [round(ftip[0]), round(ftip[1])],
                     'nearPaw': paws['nearPaw'], 'farPaw': paws['farPaw'],
                     'headTop': [152, HEAD_TOP], 'eye': [EYE_N[0], EYE_N[1]]}
    os.makedirs(os.path.dirname(HAND_JSON), exist_ok=True)
    with open(HAND_JSON, 'w') as fh:
        json.dump({'_about': ('Tutu the little owlet per frame, in the 0 0 300 300 viewBox (feet anchor 150,292). hand = '
                              'the knobbly striking tip of the NEAR twig drumstick (wave: the near wing holds both sticks, '
                              'hand = that tip; point: the tip to aim the hint / sparkle from); farHand = the tip of the FAR '
                              'twig (wave: the centre of the waving far wing tip; oops: the far stick held up behind the '
                              'wing that covers the beak); nearPaw / farPaw = wing-tip centres; headTop = [x, y] of the '
                              'ear-tuft tops (speech-bubble tail / stars over the head; the round head itself starts at '
                              'y 36); eye = near eye centre; bbox = measured opaque box [x0, y0, x1, y1] (added by '
                              'tools/tutu_sheet.js).'),
                   **out}, fh, indent=1)
        fh.write('\n')
    return out


# ======================================================================= HEDGEHOG (faces RIGHT)
HG = {'sp': '#8C6A4E', 'spD': '#6E523A', 'spHi': '#B08C6C', 'spTip': '#D9C2A4', 'line': '#5A4636',
      'face': '#F1DFC4', 'faceSh': '#DCC5A4', 'nose': '#3A2A20', 'eye': '#2E1E14', 'cheek': '#F4A9B0',
      'foot': '#C99E84', 'footD': '#8C6A4E', 'mark': '#8A6A50'}


def spiky(cx, cy, rx, ry, a0, a1, n, out=1.2, inner=1.0):
    """Points of a spiky fringe on an ellipse from angle a0 to a1 (deg, SVG y-down), n spikes."""
    pts = []
    for i in range(n * 2 + 1):
        t = a0 + (a1 - a0) * i / (n * 2)
        k = out if i % 2 else inner
        a = math.radians(t)
        pts.append((cx + math.cos(a) * rx * k, cy + math.sin(a) * ry * k))
    return pts


def hedgehog(ball=False):
    d = Doc('h')
    o = ell(80, 115, 44 if not ball else 38, 3.2, f'fill="{HG["line"]}" opacity=".2"')
    if ball:
        cx, cy, r = 80, 69, 38
        pts = spiky(cx, cy, r, r, -180, 180, 15, 1.2, 0.98)
        dd = 'M' + ' L'.join(f'{f(x)},{f(y)}' for x, y in pts) + ' Z'
        hi = ell(cx - 14, cy - 16, 12, 7, f'fill="{HG["spHi"]}" opacity=".8" transform="rotate(-35 {cx - 14} {cy - 16})"')
        o += d.shaded(f'<path d="{dd}" {{a}}/>', HG['sp'], HG['spD'], HG['line'], dx=-7, dy=-7, w=3.4, hi=hi)
        # spine texture: short strokes radiating
        for i in range(18):
            a = math.radians(i * 20 + 7)
            for rr in (0.45, 0.78):
                x, y = cx + math.cos(a + rr) * r * rr, cy + math.sin(a + rr) * r * rr
                o += path(f'M{f(x)},{f(y)} L{f(x + math.cos(a + rr) * 8)},{f(y + math.sin(a + rr) * 8)}', st(HG['spTip'], 2.2) + ' opacity=".8"')
        # the snout peeking out of the ball (lower right) with a sleepy closed eye
        o += path('M98,88 Q118,84 130,96 Q132,104 124,106 Q110,110 96,104 Z', fl(HG['face'], HG['line'], 3))
        o += circ(130, 99, 5.2, f'fill="{HG["nose"]}"') + circ(128.5, 97.2, 1.6, 'fill="#FFFFFF"')
        o += path('M104,94 Q108,97 112,94', st(HG['eye'], 2.4))
        o += ell(112, 101, 4, 2.4, f'fill="{HG["cheek"]}" opacity=".9"')
        # two tiny feet tucked under
        o += ell(64, 111, 7, 4, fl(HG['foot'], HG['footD'], 2.2)) + ell(92, 112, 7, 4, fl(HG['foot'], HG['footD'], 2.2))
        return svg(160, 120, o, ''.join(d.defs))
    # legs (behind the body)
    for x in (54, 98):
        o += path(f'M{x},100 L{x},110', st(HG['footD'], 9)) + path(f'M{x},100 L{x},110', st(HG['foot'], 5))
        o += ell(x + 3, 112, 7, 4, fl(HG['foot'], HG['footD'], 2.4))
    # spine coat: a dome of soft spikes from the tail over the back to the forehead
    pts = [(24, 100)] + spiky(72, 80, 54, 52, 172, 322, 11, 1.18, 0.98)[1:] + [(122, 74), (108, 96), (70, 104)]
    dd = 'M' + ' L'.join(f'{f(x)},{f(y)}' for x, y in pts) + ' Z'
    hi = ell(52, 44, 14, 7, f'fill="{HG["spHi"]}" opacity=".85" transform="rotate(-28 52 44)"')
    o += d.shaded(f'<path d="{dd}" {{a}}/>', HG['sp'], HG['spD'], HG['line'], dx=-7, dy=-7, w=3.4, hi=hi)
    for (x, y, a) in ((40, 70, -140), (58, 54, -115), (78, 46, -90), (96, 50, -62), (48, 88, -160), (66, 72, -120),
                      (84, 64, -88), (102, 66, -55)):
        r = math.radians(a)
        o += path(f'M{f(x)},{f(y)} L{f(x + math.cos(r) * 9)},{f(y + math.sin(r) * 9)}', st(HG['spTip'], 2.4) + ' opacity=".8"')
    # cream face + belly (in front of the coat), pointed snout to the right
    face = ptsd([(104, 54), (120, 60), (134, 72), (146, 82), (150, 88), (142, 96), (124, 102), (104, 106), (78, 108),
                 (50, 106), (34, 100), (56, 98), (84, 92), (98, 78)])
    o += d.shaded(f'<path d="{face}" {{a}}/>', HG['face'], HG['faceSh'], HG['line'], dx=-4, dy=-5, w=3.2)
    # ear
    o += ell(106, 54, 7.5, 8, fl(HG['face'], HG['line'], 2.8)) + ell(106, 55, 3.6, 4.4, f'fill="{HG["cheek"]}"')
    # eye, nose, cheek, smile
    o += ell(124, 72, 5, 6, f'fill="{HG["eye"]}"') + circ(122.6, 69.8, 2, 'fill="#FFFFFF"') + circ(125.6, 74.4, 0.9, 'fill="#FFFFFF"')
    o += circ(150, 87, 5.6, f'fill="{HG["nose"]}"') + circ(148.4, 85.2, 1.8, 'fill="#FFFFFF"')
    o += ell(124, 86, 6, 3.6, f'fill="{HG["cheek"]}" opacity=".9"')
    o += path('M134,93 Q139,96 143,93', st(HG['line'], 2.2))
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
BELL = ('#9FB3EC', '#5E6FB8', '#D6DFFB')   # bluebells in the icon (a soft periwinkle, art only)


def bluebell(x, y, s=1.0, open_=False):
    """A hanging bluebell: a short green stalk from (x, y), a bell with 5 flared petal tips."""
    o = path(f'M{f(x)},{f(y)} Q{f(x + 6 * s)},{f(y + 8 * s)} {f(x + 2 * s)},{f(y + 16 * s)}', st('#4F8A3E', 3.4 * s))
    bx, by = x + 2 * s, y + 16 * s
    o += path(f'M{f(bx - 7 * s)},{f(by + 2 * s)} Q{f(bx)},{f(by - 6 * s)} {f(bx + 7 * s)},{f(by + 2 * s)} Z', fl('#7DB35E', '#4F8A3E', 2 * s))
    if open_:
        o += circ(bx, by + 18 * s, 26 * s, 'fill="#FFF3B0" opacity=".45"')
        bell = (f'M{f(bx - 11 * s)},{f(by + 2 * s)} Q{f(bx - 13 * s)},{f(by + 20 * s)} {f(bx - 20 * s)},{f(by + 28 * s)} '
                f'L{f(bx - 10 * s)},{f(by + 26 * s)} L{f(bx - 6 * s)},{f(by + 32 * s)} L{f(bx)},{f(by + 27 * s)} '
                f'L{f(bx + 6 * s)},{f(by + 32 * s)} L{f(bx + 10 * s)},{f(by + 26 * s)} L{f(bx + 20 * s)},{f(by + 28 * s)} '
                f'Q{f(bx + 13 * s)},{f(by + 20 * s)} {f(bx + 11 * s)},{f(by + 2 * s)} Z')
        o += path(bell, fl('#FFE27A', '#C9A22E', 2.6 * s))
        o += path(f'M{f(bx - 4 * s)},{f(by + 8 * s)} L{f(bx - 5 * s)},{f(by + 20 * s)}', st('#FFF6CC', 3 * s))
    else:
        bell = (f'M{f(bx - 10 * s)},{f(by + 2 * s)} Q{f(bx - 13 * s)},{f(by + 22 * s)} {f(bx - 11 * s)},{f(by + 26 * s)} '
                f'L{f(bx - 6 * s)},{f(by + 23 * s)} L{f(bx - 2 * s)},{f(by + 28 * s)} L{f(bx + 3 * s)},{f(by + 23 * s)} '
                f'L{f(bx + 8 * s)},{f(by + 27 * s)} L{f(bx + 11 * s)},{f(by + 22 * s)} Q{f(bx + 13 * s)},{f(by + 10 * s)} '
                f'{f(bx + 10 * s)},{f(by + 2 * s)} Z')
        o += path(bell, fl(BELL[0], BELL[1], 2.6 * s))
        o += path(f'M{f(bx - 5 * s)},{f(by + 7 * s)} L{f(bx - 6 * s)},{f(by + 19 * s)}', st(BELL[2], 3 * s))
    return o


def icon():
    d = Doc('i')
    sky = d.uid('s')
    d.defs.append(f'<linearGradient id="{sky}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7CC8F4"/>'
                  f'<stop offset=".7" stop-color="#CDEEFD"/><stop offset="1" stop-color="#EAF8FF"/></linearGradient>')
    o = rect(0, 0, 512, 512, 0, f'fill="url(#{sky})"')
    # small rainbow over the hills (right)
    for i, c in enumerate(('#F28B8B', '#FFB870', '#FFE07A', '#8FD69E', '#86B8F0', '#B79BE0')):
        r = 132 - i * 11
        o += path(f'M{410 - r},330 A{r},{r} 0 0 1 {410 + r},330', st(c, 11.5) + ' opacity=".85"')
    # sun + clouds
    o += circ(92, 196, 40, 'fill="#FFFFFF" opacity=".35"') + circ(92, 196, 26, fl('#FFF1A8', '#F2CF5A', 4))
    o += path('M286,206 C284,186 312,178 324,192 C332,174 366,176 368,198 C386,196 392,216 378,222 L290,222 Z',
              fl('#FFFFFF', '#D6E8F4', 3))
    # hills + hedge line
    o += path('M0,346 C70,300 150,312 220,336 C290,300 380,296 512,330 L512,420 L0,420 Z', 'fill="#B7DC94"')
    o += path('M0,372 C90,350 170,364 256,372 C350,350 430,356 512,368 L512,430 L0,430 Z', 'fill="#9ACC78"')
    # lawn
    o += path('M0,400 C120,388 380,388 512,398 L512,512 L0,512 Z', fl('#86C266', '#6AA94F', 0))
    for (x, y) in ((40, 470), (110, 494), (300, 480), (470, 462), (420, 500), (240, 500)):
        o += path(f'M{x - 6},{y} L{x - 3},{y - 10} M{x},{y} L{x},{y - 13} M{x + 6},{y} L{x + 3},{y - 10}', st('#5E9E46', 3.4))
    for (x, y) in ((70, 440), (452, 486), (210, 470)):   # tiny daisies
        for k in range(5):
            a = math.radians(k * 72 - 90)
            o += circ(x + math.cos(a) * 5, y + math.sin(a) * 5, 3.6, 'fill="#FFFFFF"')
        o += circ(x, y, 2.8, 'fill="#FFD86A"')
    # bluebell vine between two bean poles across the top
    for x in (18, 494):
        o += path(f'M{x},40 L{x},150', st('#A88B55', 12)) + path(f'M{x},40 L{x},150', st('#D9C08A', 6))
    vine = 'M18,52 Q256,138 494,52'
    o += path(vine, st('#3E7A34', 8)) + path(vine, st('#5E9A4E', 4.4))
    for t in (0.1, 0.24, 0.4, 0.6, 0.76, 0.9):
        x = (1 - t) ** 2 * 18 + 2 * (1 - t) * t * 256 + t * t * 494
        y = (1 - t) ** 2 * 52 + 2 * (1 - t) * t * 138 + t * t * 52
        o += f'<ellipse cx="{f(x + 8)}" cy="{f(y - 6)}" rx="10" ry="5" {fl("#7DB35E", "#3E7A34", 2.4)} transform="rotate(-30 {f(x + 8)} {f(y - 6)})"/>'
    for i, t in enumerate((0.16, 0.32, 0.5, 0.68, 0.84)):
        x = (1 - t) ** 2 * 18 + 2 * (1 - t) * t * 256 + t * t * 494
        y = (1 - t) ** 2 * 52 + 2 * (1 - t) * t * 138 + t * t * 52
        o += bluebell(x, y, 1.15, open_=(i in (1, 3)))
    # Tutu (drumming), scaled up, standing on the lawn on the left
    sc = 1.12
    fx, fy = 162, 466
    tx, ty = fx - 150 * sc, fy - 292 * sc
    kd = Doc('ik')
    kb, tip, ftip, _ = tutu(kd, 'icon')
    d.defs.extend(kd.defs)

    def T(p):
        return tx + p[0] * sc, ty + p[1] * sc
    t1, t2 = T(tip), T(ftip)
    # the red spotted mushroom on a mossy stump: cap top right under the striking sticks
    mcx = 368
    mw = 150
    o += ell(mcx, 470, 92, 10, 'fill="#3E5A2E" opacity=".25"')
    so, top = stump(d, mcx, 474, 170, 36)
    mo, ctop = mushroom(d, mcx, top + 6, mw, RED, squash=0.08)
    o += so + mo
    o += ell(fx, fy + 2, 96, 10, 'fill="#3E5A2E" opacity=".25"')
    o += f'<g transform="translate({f(tx)},{f(ty)}) scale({sc})">{kb}</g>'
    # boing! rings round the cap + sparkles + dew drops
    for ang in (-160, -128, -52, -20):
        a = math.radians(ang)
        x0, y0 = mcx + 86 * math.cos(a), ctop + 40 + 40 * math.sin(a)
        x1, y1 = mcx + 108 * math.cos(a), ctop + 40 + 62 * math.sin(a)
        o += path(f'M{f(x0)},{f(y0)} L{f(x1)},{f(y1)}', st('#FFFFFF', 11)) + path(f'M{f(x0)},{f(y0)} L{f(x1)},{f(y1)}', st('#E8A04A', 4.6))
    for (x, y) in ((mcx + 96, ctop + 10), (mcx - 30, ctop - 30), (mcx + 60, ctop - 34)):
        o += path(f'M{x},{y - 9} Q{x + 7},{y + 2} {x},{y + 6} Q{x - 7},{y + 2} {x},{y - 9} Z', fl('#CFEAF7', '#7FB4CF', 2.4))
        o += circ(x - 2, y, 1.8, 'fill="#FFFFFF"')
    o += star4(mcx + 70, ctop - 70, 13, w=2.4) + star4(250, 186, 10, w=2.2)
    return svg(512, 512, o, ''.join(d.defs)), (t1, t2)


def main():
    tbl = write_tutu()
    write('characters/hedgehog.svg', hedgehog(False))
    write('characters/hedgehog_ball.svg', hedgehog(True))
    write('characters/robin.svg', robin(False))
    write('characters/robin_sing.svg', robin(True))
    ic, tips = icon()
    write('icon.svg', ic)
    for k, v in tbl.items():
        print(f'{k:10s} {v}')
    print('icon stick tips', [(round(x), round(y)) for x, y in tips])


if __name__ == '__main__':
    main()
