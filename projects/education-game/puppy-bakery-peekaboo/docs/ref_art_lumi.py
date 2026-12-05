#!/usr/bin/env python3
"""Character art generator for Pudi's Ice Band (character artist A). 100 % original vector art.

Writes (relative to game/assets/default/):
  characters/pudi_{idle,blink,talk,happy,cheer,think,oops,wave,point,dance,beat}.svg + pudi_full_wave.svg
        0 0 300 300, FEET ANCHOR (150,292). Pudi, a small round penguin (slate-navy back and head, white belly, big eyes
        in white Adelie-style eye rings, rosy cheeks, a small muted-peach beak and peach feet, a feather tuft on top and a
        pale lilac-grey knitted scarf with white stripes) stands turned 3/4 to the RIGHT, eyes on the viewer, and holds two
        birch drumsticks with cream ball tips in his flipper-wings.
        Head, body, scarf and feet are IDENTICAL in every frame; only eyes, beak, brows, the flippers + sticks, the tuft,
        the scarf tail and the motion marks change (oops / think tilt the head a few degrees around the neck).
        beat = both sticks down mid-strike; full_wave = title pose waving a stick beside a small ice drum on a floe.
        docs/art/pudi_hand.json gives per frame the near stick tip, the far stick tip, both flipper tips, the head top
        and the eye.
  characters/seal.svg, seal_clap.svg     0 0 160 120, bottom anchor (80,116), facing RIGHT (a baby seal pup)
  characters/puffin.svg, puffin_sing.svg 0 0 120 100, feet anchor (60,96), facing LEFT
  icon.svg                               0 0 512 512, full bleed, opaque, no text: Pudi drumming on a red ice drum

Usage: python3 tools/art_pudi.py [outDir]
Style (docs/DESIGN.md section 3 + 0.3): flat cartoon, ~4 px outline (at 256) in a darker tone (never black), one-step
cel shade (lower right) + one soft highlight (upper left); no <text>/fonts/scripts/external refs, no filters.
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

P = {  # Pudi palette (DESIGN.md section 0.3) — never an answer colour
    'navy': '#34405E', 'navySh': '#252E47', 'line': '#1C2338', 'navyHi': '#56648A',
    'belly': '#FBFCFF', 'bellySh': '#DDE5F0', 'bellyLine': '#AEBBD0',
    'cheek': '#F4A9B0', 'pupil': '#1C2338', 'ring': '#FFFFFF', 'ringLine': '#C9D3E3',
    'beak': '#F2B48A', 'beakSh': '#DE9A6E', 'beakLine': '#C98A5E', 'mouth': '#7A3F3A', 'tongue': '#EE9A9A',
    'scarf': '#CFC8E4', 'scarfSh': '#B6AED2', 'scarfLine': '#8A83AA', 'stripe': '#FFFFFF',
    'wood': '#D9B48A', 'woodSh': '#BF9466', 'woodLine': '#8E6640', 'tip': '#FFF6E6', 'tipLine': '#B89B72',
    'mark': '#56648A', 'markHalo': '#FFFFFF',
}
BIRCH = ('#D9B48A', '#9E7550', '#F0D6B4')      # neutral ice-drum body (DESIGN 0.1)
RED = ('#E84A4A', '#A8282E', '#F7A0A0')        # answer red (icon only)
FROST = ('#EEF6FC', '#9DB4C8', '#FFFFFF')      # frosty hoops
SKIN = ('#FFF6E6', '#EADBC0', '#B89B72')
FLOE = {'top': '#F4FAFF', 'topSh': '#CFE3F2', 'edge': '#8FB3CC', 'side': '#BFD9EC', 'sideD': '#9CC3DE'}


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


# ======================================================================= PUDI
# head: a big round toddler head (y 50..168), the feather tuft on top reaches y 43
HEAD = (150, 108, 66, 60)
TUFT_TOP = 34
EYE_N = (124, 106, 21)             # near eye ring (viewer's left, bigger)
EYE_F = (182, 101, 16.5)           # far eye ring (towards the drums, foreshortened)
BEAK = (168, 123)                  # beak root centre
BODY = [(150, 136), (192, 144), (218, 174), (229, 218), (222, 258), (198, 282), (150, 291), (104, 283), (80, 260),
        (72, 220), (82, 176), (108, 146)]
BELLY = [(166, 160), (200, 176), (212, 216), (206, 254), (184, 278), (152, 284), (124, 276), (108, 250), (106, 212),
         (118, 178)]
S_F = (208, 186)                   # far shoulder (right side, slightly behind)
S_N = (94, 190)                    # near shoulder (left side, in front)
STICK_L = 70                       # flipper tip → stick ball centre
STICK_BACK = 12
STICK_W = 9.5
TIP_R = 7.5

# flippers: [shoulder, bend, tip] + stick angle (deg, 0 = right, -90 = up)
#   kinds: 'stick' | 'open' (no stick, waving) | 'two' (both sticks)  ; farFront = far flipper drawn in front of the body
ARMS = {
    'idle':  ([S_F, (230, 200), (240, 224)], -64, [S_N, (78, 206), (72, 228)], -88, 'stick', False),
    'talk':  ([S_F, (232, 186), (246, 180)], -56, [S_N, (78, 206), (72, 228)], -88, 'stick', False),
    'happy': ([S_F, (232, 188), (244, 194)], -60, [S_N, (74, 196), (62, 204)], -118, 'stick', False),
    'cheer': ([S_F, (234, 162), (242, 128)], -76, [S_N, (74, 162), (66, 128)], -104, 'stick', False),
    'think': ([S_F, (236, 188), (240, 168)], -164, [S_N, (78, 206), (72, 228)], -88, 'stick', True),
    'oops':  ([S_F, (234, 192), (248, 188)], -58, [S_N, (78, 206), (72, 228)], -88, 'stick', False),
    'wave':  ([S_F, (236, 164), (248, 128)], 0, [S_N, (78, 206), (72, 228)], -88, 'open', False),
    'point': ([S_F, (232, 178), (244, 168)], -55, [S_N, (78, 206), (72, 228)], -88, 'stick', False),
    'dance': ([S_F, (236, 162), (246, 130)], -70, [S_N, (70, 204), (56, 214)], -120, 'stick', False),
    'beat':  ([S_F, (234, 208), (244, 222)], 56, [S_N, (106, 232), (146, 242)], 30, 'stick', False),
    'full_wave': ([S_F, (224, 182), (232, 186)], 66, [S_N, (70, 164), (64, 132)], -112, 'stick', False),
    'icon':  ([S_F, (234, 200), (248, 212)], 22, [S_N, (118, 228), (172, 232)], 8, 'stick', False),
}
ARMS['blink'] = ARMS['idle']

POSES = {
    #             eyes      beak      brows    look      tilt  tuft    scarf tail
    'idle':      ('open',   'smile',  None,    (1, 2),   0,    0,      'rest'),
    'blink':     ('closed', 'smile',  None,    (1, 2),   0,    0,      'rest'),
    'talk':      ('open',   'talk',   None,    (1, 2),   0,    4,      'rest'),
    'happy':     ('wide',   'big',    None,    (0, 1),   0,    10,     'rest'),
    'cheer':     ('happy',  'big',    None,    (0, 0),   0,    18,     'flip'),
    'think':     ('look',   'hmm',    (0, 5),  (4, -5),  5,    -6,     'rest'),
    'oops':      ('wide',   'o',      (6, 0),  (-1, 1),  -7,   -14,    'rest'),
    'wave':      ('open',   'big',    None,    (1, 2),   0,    8,      'rest'),
    'point':     ('look',   'talk',   (4, 4),  (5, -3),  0,    4,      'rest'),
    'dance':     ('happy',  'big',    None,    (0, 0),   -4,   26,     'fly'),
    'beat':      ('wide',   'smile',  (3, 3),  (4, 3),   0,    -4,     'rest'),
    'full_wave': ('wide',   'big',    None,    (1, 2),   0,    8,      'rest'),
    'icon':      ('happy',  'big',    None,    (0, 0),   0,    12,     'flip'),
}


def eye(cx, cy, r, mode='open', look=(0, 2), sx=1.0):
    """Adelie eye: a white ring (doubles as the sclera) with a big dark pupil + two catch-lights."""
    rx = r * sx
    o = ell(cx, cy, rx, r, fl(P['ring'], P['ringLine'], 2))
    if mode in ('open', 'wide', 'look'):
        k = 0.74 if mode != 'wide' else 0.78
        px, py = cx + look[0] * 0.55 * sx, cy + look[1] * 0.5
        o += ell(px, py, rx * k, r * k, f'fill="{P["pupil"]}"')
        o += ell(px - rx * k * 0.34, py - r * k * 0.38, rx * k * 0.36, r * k * 0.38, 'fill="#FFFFFF"')
        o += circ(px + rx * k * 0.38, py + r * k * 0.38, r * k * 0.15, 'fill="#FFFFFF"')
        o += ell(px, py + r * k * 0.55, rx * k * 0.48, r * k * 0.18, 'fill="#5A6A96" opacity=".7"')
    elif mode == 'closed':          # gentle U: blink
        o += path(f'M{f(cx - rx * 0.62)},{f(cy - 1)} Q{f(cx)},{f(cy + r * 0.6)} {f(cx + rx * 0.62)},{f(cy - 1)}', st(P['pupil'], 4.6))
    elif mode == 'happy':           # ^ arcs
        o += path(f'M{f(cx - rx * 0.62)},{f(cy + r * 0.3)} Q{f(cx)},{f(cy - r * 0.75)} {f(cx + rx * 0.62)},{f(cy + r * 0.3)}',
                  st(P['pupil'], 5))
    return o


def beak(mode):
    """Small rounded beak pointing right-down-ish from the face; open modes drop the lower mandible."""
    bx, by = BEAK
    line = P['beakLine']
    upper = (f'M{bx - 11},{by - 5} Q{bx + 2},{by - 11} {bx + 17},{by - 1} Q{bx + 21},{by + 2} {bx + 17},{by + 4} '
             f'Q{bx + 2},{by + 6} {bx - 10},{by + 4} Q{bx - 14},{by} {bx - 11},{by - 5} Z')
    o = ''
    if mode in ('talk', 'big', 'o'):
        drop = {'talk': 13, 'big': 16, 'o': 13}[mode]
        # mouth cavity + lower mandible
        drop = drop * 0.8
        o += path(f'M{f(bx - 9)},{f(by + 2)} Q{f(bx + 6)},{f(by + 5)} {f(bx + 16)},{f(by + 3)} Q{f(bx + 10)},{f(by + drop + 5)} {f(bx)},{f(by + drop + 4)} '
                  f'Q{f(bx - 9)},{f(by + drop + 1)} {f(bx - 9)},{f(by + 2)} Z', fl(P['mouth'], line, 3))
        o += ell(bx + 2, by + drop, 5, 2.6, f'fill="{P["tongue"]}"')
        o += path(f'M{f(bx - 8)},{f(by + drop - 1)} Q{f(bx + 2)},{f(by + drop + 8)} {f(bx + 12)},{f(by + drop - 2)} '
                  f'Q{f(bx + 3)},{f(by + drop + 2)} {f(bx - 8)},{f(by + drop - 1)} Z', fl(P['beak'], line, 2.6))
    o += path(upper, fl(P['beak'], line, 3.4))
    o += path(f'M{bx - 7},{by + 2} Q{bx + 6},{by + 3} {bx + 15},{by + 2}', st(P['beakSh'], 2.4))
    o += ell(bx - 3, by - 4, 5, 1.9, 'fill="#FFFFFF" opacity=".55" transform="rotate(-12 %d %d)"' % (bx - 4, by - 5))
    o += circ(bx + 5, by - 3, 1.3, f'fill="{line}"')    # nostril
    if mode == 'hmm':   # a little sideways squiggle under the beak
        o += path(f'M{bx - 8},{by + 10} Q{bx - 3},{by + 7} {bx + 2},{by + 10}', st('#AEBBD6', 2.8))
    return o


def tuft(doc, lean):
    """Three little feathers on top of the head; lean (deg) flops them (dance / cheer)."""
    o = ''
    for (x, h, a, w) in ((140, 16, -24, 6), (151, 21, -4, 7), (162, 14, 18, 5.5)):
        bx, by = x, 56
        tx, ty = rot(bx, by - h, a + lean, bx, by)
        mx, my = rot(bx + w, by - h * 0.5, a + lean, bx, by)
        nx, ny = rot(bx - w, by - h * 0.5, a + lean, bx, by)
        d = f'M{f(bx - w * 0.8)},{f(by)} Q{f(nx)},{f(ny)} {f(tx)},{f(ty)} Q{f(mx)},{f(my)} {f(bx + w * 0.8)},{f(by)} Z'
        o += path(d, fl(P['navy'], P['line'], 3.6))
    return o


def head(doc, pose):
    eyes, bk, brows, look, tilt, lean, _ = POSES[pose]
    hx, hy, hrx, hry = HEAD
    o = tuft(doc, lean)
    hi = ell(118, 74, 20, 9, 'fill="#FFFFFF" opacity=".16" transform="rotate(-36 118 74)"')
    o += doc.shaded(f'<ellipse cx="{hx}" cy="{hy}" rx="{hrx}" ry="{hry}" {{a}}/>', P['navy'], P['navySh'], P['line'],
                    dx=-13, dy=-11, hi=hi)
    # a soft lighter face mask around the eyes (gives the eye rings a friendly frame)
    o += ell(152, 112, 50, 34, f'fill="{P["navyHi"]}" opacity=".35"')
    # cheeks
    o += ell(108, 132, 13, 8, f'fill="{P["cheek"]}" opacity=".9"')
    o += ell(204, 124, 7, 6, f'fill="{P["cheek"]}" opacity=".9"')
    o += eye(*EYE_N, mode=eyes, look=look)
    o += eye(*EYE_F, mode=eyes, look=(look[0] * 0.8, look[1] * 0.8), sx=0.86)
    if brows:
        for (cx, cy, r), lift in zip((EYE_N, EYE_F), brows):
            y = cy - r - 7 - lift
            o += path(f'M{f(cx - 8)},{f(y + 3)} Q{f(cx)},{f(y - 3)} {f(cx + 8)},{f(y + 3)}', st('#AEBBD6', 3.8))
    o += beak(bk)
    if tilt:
        o = f'<g transform="rotate({tilt} 150 166)">{o}</g>'
    return o


def stick(px, py, ang):
    """A birch drumstick gripped at (px, py) pointing at ang. Returns svg and the tip centre."""
    a = math.radians(ang)
    tx, ty = math.cos(a), math.sin(a)
    bx, by = px - tx * STICK_BACK, py - ty * STICK_BACK
    ex, ey = px + tx * (STICK_L - TIP_R * 0.6), py + ty * (STICK_L - TIP_R * 0.6)
    d = f'M{f(bx)},{f(by)} L{f(ex)},{f(ey)}'
    o = path(d, st(P['woodLine'], STICK_W + 3.6)) + path(d, st(P['wood'], STICK_W - 0.6))
    nx, ny = ty, -tx
    if ny > 0:
        nx, ny = -nx, -ny
    o += path(f'M{f(bx + tx * 4 + nx * 1.8)},{f(by + ty * 4 + ny * 1.8)} L{f(ex - tx * 6 + nx * 1.8)},{f(ey - ty * 6 + ny * 1.8)}',
              st('#F1D9B6', 2.2))
    cx, cy = px + tx * STICK_L, py + ty * STICK_L
    o += circ(cx, cy, TIP_R, fl(P['tip'], P['tipLine'], 3)) + circ(cx - 2.2, cy - 2.4, 2.3, 'fill="#FFFFFF"')
    return o, (cx, cy)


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


def arm(doc, pts, ang, kind, far=False):
    """Flipper (+ stick under its tip). Returns svg and the tip used for the hand table."""
    d = flipper_path(pts, 14 if far else 15, 7 if far else 7.5)
    base, sh = (P['navySh'], '#1F2740') if far else (P['navy'], P['navySh'])
    flip = doc.shaded(f'<path d="{d}" {{a}}/>', base, sh, P['line'], dx=-5, dy=-5, w=4.2)
    hx, hy = pts[-1]
    ex, ey = pts[-2]
    ln = math.hypot(hx - ex, hy - ey) or 1
    tx, ty = (hx - ex) / ln, (hy - ey) / ln
    if kind == 'open':
        # waving: a lighter underside stripe on the flipper
        flip += path(f'M{f(pts[1][0] + 2)},{f(pts[1][1] + 6)} Q{f((pts[1][0] + hx) / 2 + 3)},{f((pts[1][1] + hy) / 2)} '
                     f'{f(hx + 1)},{f(hy + 4)}', st(P['navyHi'], 4) + ' opacity=".8"')
        return flip, (hx + tx * 9, hy + ty * 9)
    sk, tip = stick(hx, hy, ang)
    if kind == 'two':
        sk2, _ = stick(hx, hy, ang - 20)
        sk = sk2 + sk
    return sk + flip, tip


SCARF_BAND = 'M86,160 C112,180 184,182 214,156 C220,164 221,176 216,184 C186,206 112,206 84,184 C79,176 80,166 86,160 Z'
SCARF_TAILS = {   # the knitted end hanging from the knot (near side); 'fly' = blown out sideways while dancing
    'rest': [(104, 186), (90, 206), (86, 228), (92, 246)],
    'flip': [(104, 186), (84, 200), (70, 214), (62, 232)],
    'fly':  [(104, 186), (80, 190), (58, 186), (38, 176)],
}


def scarf(doc, kind):
    o = ''
    # hanging tail (drawn first so the band and knot cover its top)
    pts = SCARF_TAILS[kind]
    left, right = [], []
    for i, (x, y) in enumerate(pts):
        a = pts[min(i + 1, len(pts) - 1)]
        b = pts[max(i - 1, 0)]
        dx, dy = a[0] - b[0], a[1] - b[1]
        ln = math.hypot(dx, dy) or 1
        nx, ny = -dy / ln, dx / ln
        w = 12 - i * 0.6
        left.append((x + nx * w, y + ny * w))
        right.append((x - nx * w, y - ny * w))
    td = 'M' + ' L'.join(f'{f(x)},{f(y)}' for x, y in [left[0]]) + ptsd(left, close=False)[ptsd(left, close=False).find(' C'):]
    td += ' L' + f'{f(right[-1][0])},{f(right[-1][1])}' + ptsd(right[::-1], close=False)[ptsd(right[::-1], close=False).find(' C'):] + ' Z'
    cid = doc.clip(f'<path d="{td}"/>')
    o += path(td, f'fill="{P["scarf"]}"')
    o += f'<g clip-path="url(#{cid})">'
    # stripes across the tail
    for i in (1, 2):
        x0, y0 = pts[i]
        x1, y1 = pts[i + 1]
        mx, my = (x0 * 0.55 + x1 * 0.45), (y0 * 0.55 + y1 * 0.45)
        dx, dy = x1 - x0, y1 - y0
        ln = math.hypot(dx, dy) or 1
        nx, ny = -dy / ln, dx / ln
        o += path(f'M{f(mx - nx * 20)},{f(my - ny * 20)} L{f(mx + nx * 20)},{f(my + ny * 20)}', st(P['stripe'], 5))
    o += path(f'M{f(right[0][0])},{f(right[0][1])} ' + ptsd(right, close=False)[ptsd(right, close=False).find(' C'):],
              st(P['scarfSh'], 7))
    o += '</g>'
    o += path(td, f'fill="none" stroke="{P["scarfLine"]}" stroke-width="3.6" stroke-linejoin="round"')
    # fringe at the end
    ex, ey = pts[-1]
    px, py = pts[-2]
    dx, dy = ex - px, ey - py
    ln = math.hypot(dx, dy) or 1
    ux, uy = dx / ln, dy / ln
    nx, ny = -uy, ux
    for s in (-7, 0, 7):
        sx, sy = ex + nx * s + ux * 3, ey + ny * s + uy * 3
        o += path(f'M{f(sx)},{f(sy)} L{f(sx + ux * 8)},{f(sy + uy * 8)}', st(P['scarfLine'], 3.4))
    # the band around the neck
    cid = doc.clip(f'<path d="{SCARF_BAND}"/>')
    o += path(SCARF_BAND, f'fill="{P["scarfSh"]}"')
    o += f'<g clip-path="url(#{cid})"><g transform="translate(-3,-6)">{path(SCARF_BAND, "fill=\"" + P["scarf"] + "\"")}</g>'
    for x in range(92, 222, 22):   # white knitted stripes (slightly curved, following the wrap)
        o += path(f'M{x},150 Q{x + 3},176 {x - 1},210', st(P['stripe'], 6))
    o += path('M84,170 C112,192 186,194 216,168', st('#FFFFFF', 2.4) + ' opacity=".45"')
    o += '</g>'
    o += path(SCARF_BAND, f'fill="none" stroke="{P["scarfLine"]}" stroke-width="3.8" stroke-linejoin="round"')
    # knot
    o += doc.shaded('<ellipse cx="106" cy="188" rx="12" ry="10" {a}/>', P['scarf'], P['scarfSh'], P['scarfLine'],
                    dx=-3, dy=-3, w=3.4)
    o += path('M100,183 Q104,190 100,196 M110,182 Q114,189 111,196', st(P['stripe'], 3))
    return o


def feet(doc):
    """(far foot behind the body, near foot in front). Identical in every frame."""
    far = doc.shaded('<ellipse cx="182" cy="287" rx="19" ry="7.2" {a}/>', P['beak'], P['beakSh'], P['beakLine'], dx=-3,
                     dy=-2, w=3.6)
    near = doc.shaded('<ellipse cx="128" cy="287.5" rx="22" ry="7.6" {a}/>', P['beak'], P['beakSh'], P['beakLine'], dx=-3,
                      dy=-2, w=3.8)
    near += path('M136,284 L140,291 M144,284 L148,290', st(P['beakLine'], 2.4) + ' opacity=".85"')
    far += path('M190,283 L194,289', st(P['beakLine'], 2.2) + ' opacity=".85"')
    return far, near


def tail(kind):
    o = path('M84,262 L60,276 Q66,282 88,278 Z', fl(P['navySh'], P['line'], 3.6))
    if kind == 'wag':
        o += path('M52,262 Q46,270 50,280 M42,256 Q34,268 38,282', st(P['mark'], 3.6) + ' opacity=".75"')
    return o


def body(doc):
    bd = ptsd(BODY)
    hi = ell(100, 176, 10, 22, 'fill="#FFFFFF" opacity=".14" transform="rotate(24 100 176)"')
    o = doc.shaded(f'<path d="{bd}" {{a}}/>', P['navy'], P['navySh'], P['line'], dx=-12, dy=-8, hi=hi)
    be = ptsd(BELLY)
    bhi = ell(136, 206, 12, 22, 'fill="#FFFFFF" opacity=".9" transform="rotate(14 136 206)"')
    o += doc.shaded(f'<path d="{be}" {{a}}/>', P['belly'], P['bellySh'], P['bellyLine'], dx=-9, dy=-7, w=2.4, hi=bhi)
    return o


def floe(doc, cx, y, w, h=None):
    """A small ice floe seen in slight perspective (top ellipse at y, thick side face)."""
    h = h or w * 0.14
    ry = w * 0.16
    side = (f'M{f(cx - w / 2)},{f(y)} L{f(cx - w / 2 + 2)},{f(y + h)} A{f(w / 2 - 2)},{f(ry)} 0 0 0 {f(cx + w / 2 - 2)},{f(y + h)} '
            f'L{f(cx + w / 2)},{f(y)} Z')
    o = doc.shaded(f'<path d="{side}" {{a}}/>', FLOE['side'], FLOE['sideD'], FLOE['edge'], dx=-w * 0.1, dy=0, w=3)
    o += doc.shaded(f'<ellipse cx="{f(cx)}" cy="{f(y)}" rx="{f(w / 2)}" ry="{f(ry)}" {{a}}/>', FLOE['top'], FLOE['topSh'],
                    FLOE['edge'], dx=-w * 0.05, dy=-ry * 0.3, w=3)
    return o


def ice_drum(doc, cx, bottom, w, h, body_col=BIRCH, snow=True):
    """A small standing ice drum: barrel body, frosty hoops top + bottom, cream skin, cords, tiny snow caps."""
    base, dark, light = body_col
    ry = w * 0.2
    top = bottom - h
    o = ''
    shell = (f'M{f(cx - w / 2)},{f(top)} L{f(cx - w / 2 + 1)},{f(bottom - ry * 0.6)} '
             f'A{f(w / 2)},{f(ry)} 0 0 0 {f(cx + w / 2 - 1)},{f(bottom - ry * 0.6)} L{f(cx + w / 2)},{f(top)} Z')
    hi = path(f'M{f(cx - w * 0.34)},{f(top + h * 0.22)} L{f(cx - w * 0.34)},{f(bottom - h * 0.26)}', st(light, max(3, w * 0.05)) + ' opacity=".9"')
    o += doc.shaded(f'<path d="{shell}" {{a}}/>', base, dark, dark, dx=-w * 0.14, dy=0, w=max(3, w * 0.035), hi=hi)
    n = 6
    ys, ye = top + ry * 0.9, bottom - ry * 0.9
    d = ''
    for i in range(n + 1):
        a = math.pi * (0.08 + 0.84 * i / n)
        x = cx - math.cos(a) * w * 0.5
        yy = (ye if i % 2 else ys) + math.sin(a) * ry * 0.5
        d += ('M' if i == 0 else 'L') + f'{f(x)},{f(yy)} '
    o += path(d, st('#F6EBD3', max(2.2, w * 0.028)))
    bh = max(5, h * 0.12)
    o += path(f'M{f(cx - w / 2 - 1)},{f(bottom - bh - ry * 0.6)} A{f(w / 2 + 1)},{f(ry)} 0 0 0 {f(cx + w / 2 + 1)},{f(bottom - bh - ry * 0.6)} '
              f'L{f(cx + w / 2 + 1)},{f(bottom - ry * 0.6)} A{f(w / 2 + 1)},{f(ry)} 0 0 1 {f(cx - w / 2 - 1)},{f(bottom - ry * 0.6)} Z',
              fl(FROST[0], FROST[1], max(2.4, w * 0.03)))
    o += ell(cx, top, w / 2 + 2, ry + 2, fl(FROST[0], FROST[1], max(2.6, w * 0.032)))
    o += ell(cx, top - 1, w / 2 - w * 0.04, ry - w * 0.035, fl(SKIN[0], SKIN[2], max(1.6, w * 0.02)))
    o += ell(cx - w * 0.14, top - ry * 0.25, w * 0.14, ry * 0.3, 'fill="#FFFFFF" opacity=".75"')
    if snow:   # tiny snow caps sitting on the front of the top hoop
        for (fx, s) in ((-0.36, 0.09), (0.08, 0.07), (0.34, 0.08)):
            x = cx + fx * w
            yy = top + ry * math.sqrt(max(0, 1 - (2 * fx) ** 2))
            r = w * s
            o += path(f'M{f(x - r)},{f(yy + 1)} Q{f(x - r)},{f(yy - r * 1.1)} {f(x)},{f(yy - r)} Q{f(x + r)},{f(yy - r * 1.1)} '
                      f'{f(x + r)},{f(yy + 1)} Q{f(x)},{f(yy + r * 0.6)} {f(x - r)},{f(yy + 1)} Z', fl('#FFFFFF', FROST[1], max(1.6, w * 0.016)))
    return o


def pudi(doc, pose):
    eyes, bk, brows, look, tilt, lean, scarf_kind = POSES[pose]
    aF, angF, aN, angN, near_kind, far_front = ARMS[pose]
    far_kind = 'two' if near_kind == 'open' else 'stick'
    near_kind_ = 'two' if near_kind == 'open' else 'stick'
    o = tail('wag' if pose == 'dance' else 'rest')
    # far side: if waving, the FAR flipper waves (open) and the near one holds both sticks
    if near_kind == 'open':
        far_svg, far_tip = arm(doc, aF, angF, 'open', far=True)
        near_svg, near_tip = arm(doc, aN, angN, 'two')
    else:
        far_svg, far_tip = arm(doc, aF, angF, 'stick', far=True)
        near_svg, near_tip = arm(doc, aN, angN, 'stick')
    far_foot, near_foot = feet(doc)
    o += far_foot
    if not far_front:
        o += far_svg
    o += body(doc) + near_foot
    if pose == 'full_wave':   # the little ice drum on a floe beside him, the far stick resting on its skin
        o += floe(doc, 258, 276, 68, 8)
        o += ice_drum(doc, 258, 282, 56, 38)
        o += far_svg
    o += scarf(doc, scarf_kind)
    o += head(doc, pose)
    if far_front:
        o += far_svg
    soft = st(P['mark'], 3.6) + ' opacity=".8"'
    ring = f'fill="none" stroke="{P["mark"]}" stroke-width="2.6" opacity=".85"'
    ex = ''
    if pose in ('wave', 'full_wave'):
        hx, hy = (far_tip if pose == 'wave' else near_tip)
        ex += path(f'M{f(hx + 18)},{f(hy - 8)} Q{f(hx + 28)},{f(hy + 4)} {f(hx + 26)},{f(hy + 18)} '
                   f'M{f(hx + 28)},{f(hy - 24)} Q{f(hx + 42)},{f(hy - 6)} {f(hx + 38)},{f(hy + 14)}', soft)
    if pose == 'cheer':
        for (x, y, r) in ((34, 120, 5), (272, 104, 5), (26, 92, 3.4), (284, 76, 3.4)):
            ex += circ(x, y, r, ring)
    if pose == 'dance':
        ex += path('M270,156 Q284,168 282,184', soft)
        ex += circ(272, 120, 3.6, ring)
    if pose == 'oops':
        ex += path('M240,52 Q240,40 250,40 Q260,40 258,50 Q256,58 248,60 L248,66', st(P['mark'], 4) + ' opacity=".85"')
        ex += circ(248, 76, 2.8, f'fill="{P["mark"]}" opacity=".85"')
    if pose == 'think':
        for (x, y, r) in ((228, 66, 3.4), (244, 50, 5), (262, 34, 7)):
            ex += circ(x, y, r, ring)
    if pose == 'beat':
        for (x, y) in (far_tip, near_tip):
            ex += path(f'M{f(x - 4)},{f(y - 14)} L{f(x - 7)},{f(y - 24)} M{f(x + 6)},{f(y - 12)} L{f(x + 12)},{f(y - 20)}', soft)
    o += soft_marks(ex)
    o += near_svg
    paws = {'nearPaw': [round(aN[-1][0]), round(aN[-1][1])], 'farPaw': [round(aF[-1][0]), round(aF[-1][1])]}
    return o, near_tip, far_tip, paws


def write_pudi():
    out = {}
    for pose in POSES:
        if pose == 'icon':
            continue
        d = Doc('k')
        b, tip, ftip, paws = pudi(d, pose)
        write(f'characters/pudi_{pose}.svg', svg(300, 300, b, ''.join(d.defs)))
        out[pose] = {'hand': [round(tip[0]), round(tip[1])], 'farHand': [round(ftip[0]), round(ftip[1])],
                     'nearPaw': paws['nearPaw'], 'farPaw': paws['farPaw'],
                     'headTop': [151, TUFT_TOP], 'eye': [EYE_N[0], EYE_N[1]]}
    os.makedirs(os.path.dirname(HAND_JSON), exist_ok=True)
    with open(HAND_JSON, 'w') as fh:
        json.dump({'_about': ('Pudi the penguin per frame, in the 0 0 300 300 viewBox (feet anchor 150,292). hand = centre '
                              'of the NEAR drumstick ball tip (wave: the near flipper holds both sticks, hand = that stick '
                              'tip; point: the stick tip to aim the hint / sparkle from); farHand = centre of the FAR '
                              'drumstick tip (wave: the tip of the waving far flipper); nearPaw / farPaw = flipper tips; '
                              'headTop = [x, y] of the feather-tuft top (speech-bubble tail / stars over the head; the '
                              'round head itself starts at y 48; the feathers reach y 33); eye = near eye centre; bbox = measured opaque box '
                              '[x0, y0, x1, y1] (added by tools/pudi_sheet.js).'),
                   **out}, fh, indent=1)
        fh.write('\n')
    return out


# ======================================================================= SEAL PUP (faces RIGHT)
SL = {'fur': '#C9D2DE', 'sh': '#A7B3C4', 'line': '#5B6B85', 'belly': '#EEF2F7', 'spot': '#A3AFC1',
      'muzzle': '#F4F6FA', 'nose': '#3A4258', 'eye': '#1C2338', 'cheek': '#F4A9B0', 'mouth': '#7A3F3A'}


def seal(clap=False):
    d = Doc('s')
    o = ell(80, 114, 54, 3.2, f'fill="{SL["line"]}" opacity=".16"')
    # rear flippers (a little fan at the left end)
    o += d.shaded('<path d="M30,98 C18,86 6,84 4,92 C10,96 12,100 8,106 C16,110 26,108 34,104 Z" {a}/>', SL['sh'], '#909DB0',
                  SL['line'], dx=-2, dy=-2, w=3.2)
    # body: a plump teardrop lying on the ice, head end on the right
    bd = ptsd([(28, 100), (40, 80), (66, 66), (96, 60), (120, 62), (134, 80), (132, 104), (112, 113), (70, 114), (38, 110)])
    hi = ell(62, 72, 16, 6, 'fill="#FFFFFF" opacity=".5" transform="rotate(-14 62 72)"')
    o += d.shaded(f'<path d="{bd}" {{a}}/>', SL['fur'], SL['sh'], SL['line'], dx=-5, dy=-5, w=3.6, hi=hi)
    o += path('M46,108 C66,114 104,114 124,106 C106,110 70,111 46,108 Z', f'fill="{SL["belly"]}" opacity=".9"')
    for (x, y, r) in ((54, 84, 3), (70, 76, 2.4), (84, 88, 2.6), (44, 96, 2.2)):
        o += circ(x, y, r, f'fill="{SL["spot"]}"')
    # head (round, raised a little), facing the viewer and turned right
    hx, hy = (118, 50) if not clap else (118, 46)
    h = d.shaded(f'<circle cx="{hx}" cy="{hy}" r="30" {{a}}/>', SL['fur'], SL['sh'], SL['line'], dx=-5, dy=-5, w=3.6,
                 hi=ell(hx - 14, hy - 16, 10, 5, 'fill="#FFFFFF" opacity=".55" transform="rotate(-32 %s %s)"' % (hx - 14, hy - 16)))
    # puffy muzzle
    h += ell(hx + 8, hy + 12, 9, 7.5, fl(SL['muzzle'], '#B9C3D2', 2)) + ell(hx + 22, hy + 11, 8, 7, fl(SL['muzzle'], '#B9C3D2', 2))
    h += ell(hx + 15, hy + 6, 5.4, 4, f'fill="{SL["nose"]}"') + ell(hx + 13.5, hy + 4.8, 1.8, 1, 'fill="#FFFFFF" opacity=".7"')
    for (x, y) in ((hx + 5, hy + 12), (hx + 9, hy + 15), (hx + 21, hy + 11), (hx + 25, hy + 14)):
        h += circ(x, y, 1.1, f'fill="{SL["line"]}" opacity=".7"')
    h += path(f'M{hx - 4},{hy + 10} L{hx - 16},{hy + 7} M{hx - 4},{hy + 14} L{hx - 16},{hy + 15}', st(SL['line'], 1.6) + ' opacity=".6"')
    # cheeks
    h += ell(hx - 10, hy + 6, 6, 4, f'fill="{SL["cheek"]}" opacity=".85"')
    h += ell(hx + 29, hy + 2, 3.5, 3, f'fill="{SL["cheek"]}" opacity=".85"')
    if clap:   # happy ^^ eyes + open smiling mouth
        for (x, r) in ((hx - 3, 7), (hx + 22, 5.6)):
            h += path(f'M{f(x - r)},{f(hy - 4)} Q{f(x)},{f(hy - 4 - r * 1.3)} {f(x + r)},{f(hy - 4)}', st(SL['eye'], 3.6))
        h += path(f'M{hx + 8},{hy + 19} Q{hx + 15},{hy + 30} {hx + 22},{hy + 18} Z', fl(SL['mouth'], SL['line'], 2))
        h += ell(hx + 15, hy + 23, 3.4, 2, f'fill="{P["tongue"]}"')
    else:      # big round dark eyes with catch-lights
        for (x, r) in ((hx - 3, 8), (hx + 22, 6.4)):
            h += ell(x, hy - 4, r * 0.88, r, f'fill="{SL["eye"]}"')
            h += circ(x - r * 0.3, hy - 4 - r * 0.38, r * 0.36, 'fill="#FFFFFF"') + circ(x + r * 0.3, hy - 4 + r * 0.36, r * 0.14, 'fill="#FFFFFF"')
        h += path(f'M{hx + 10},{hy + 20} Q{hx + 15},{hy + 24} {hx + 20},{hy + 20}', st(SL['line'], 2))
    o += h
    # front flippers
    if clap:   # both flippers raised together in front of the chest — clap!
        o += d.shaded('<path d="M114,98 C120,86 134,80 144,84 C144,92 132,102 118,106 Z" {a}/>', SL['sh'], '#909DB0', SL['line'],
                      dx=-2, dy=-2, w=3.2)
        o += d.shaded('<path d="M100,102 C108,88 126,80 140,88 C136,98 122,108 104,110 Z" {a}/>', SL['fur'], SL['sh'], SL['line'],
                      dx=-2, dy=-2, w=3.2)
        ex = path('M148,80 L154,75 M150,90 L155,92 M144,72 L147,67', st(SL['line'], 2.6) + ' opacity=".8"')
        o += f'<g opacity=".6">{ex.replace(SL["line"], "#FFFFFF").replace("stroke-width=\"2.6\"", "stroke-width=\"6\"")}</g>' + ex
    else:
        o += d.shaded('<path d="M92,96 C100,98 112,104 118,112 C108,114 96,110 88,104 Z" {a}/>', SL['fur'], SL['sh'], SL['line'],
                      dx=-2, dy=-2, w=3.2)
    return svg(160, 120, o, ''.join(d.defs))


# ======================================================================= PUFFIN (faces LEFT)
PF = {'back': '#2F3650', 'sh': '#222839', 'line': '#161B2B', 'belly': '#FBFCFF', 'bellySh': '#DDE3EE', 'face': '#ECEFF4',
      'faceSh': '#CDD3DF', 'beakBase': '#7E8AA2', 'beak': '#E58F78', 'beakD': '#B5604A', 'beakBand': '#F6D7B8',
      'foot': '#EE9C80', 'footD': '#B9684E', 'eye': '#1C2338', 'patch': '#8E96A8', 'cheek': '#F4A9B0'}


def puffin(sing=False):
    d = Doc('p')
    o = ell(60, 95.5, 26, 2.6, f'fill="{PF["line"]}" opacity=".16"')
    # tail (right, behind)
    o += path('M86,70 L104,78 L88,82 Z', fl(PF['back'], PF['line'], 3))
    # feet
    for x in (50, 66):
        o += path(f'M{x},86 L{x},92', st(PF['footD'], 4))
        o += path(f'M{x - 9},95 Q{x},88 {x + 6},95 Z', fl(PF['foot'], PF['footD'], 2.4))
    # body: chubby upright oval, dark back, white belly in front (left)
    bt = '<ellipse cx="64" cy="66" rx="27" ry="25" {a}/>'
    o += d.shaded(bt, PF['back'], PF['sh'], PF['line'], dx=-4, dy=-4, w=3.4)
    o += d.shaded('<ellipse cx="54" cy="72" rx="18" ry="18" {a}/>', PF['belly'], PF['bellySh'], PF['bellySh'], dx=-3, dy=-3, w=0)
    # wing (dark, on the right side of the body)
    o += d.shaded('<path d="M66,56 C78,50 92,58 90,74 C86,84 74,86 66,78 C62,70 62,62 66,56 Z" {a}/>', PF['back'], PF['sh'],
                  PF['line'], dx=-3, dy=-3, w=3, hi=ell(72, 58, 6, 3, 'fill="#FFFFFF" opacity=".2"'))
    # head
    hx, hy = 46, 38
    h = d.shaded(f'<circle cx="{hx}" cy="{hy}" r="21" {{a}}/>', PF['back'], PF['sh'], PF['line'], dx=-4, dy=-4, w=3.4)
    # pale face disc (most of the front of the head)
    h += d.shaded(f'<ellipse cx="{hx - 4}" cy="{hy + 2}" rx="15.5" ry="15" {{a}}/>', PF['face'], PF['faceSh'], PF['faceSh'],
                  dx=-2, dy=-2, w=0)
    h += ell(hx + 3, hy + 11, 4.6, 3, f'fill="{PF["cheek"]}" opacity=".9"')
    # eye (with the little grey eye-line marking above / behind)
    ex_, ey_ = hx - 4, hy - 2
    if sing:
        h += path(f'M{ex_ - 5},{ey_ + 1} Q{ex_},{ey_ - 5} {ex_ + 5},{ey_ + 1}', st(PF['eye'], 2.8))
    else:
        h += path(f'M{ex_ - 1},{ey_ - 7} L{ex_ + 6},{ey_ - 10}', st(PF['patch'], 2.2))
        h += circ(ex_, ey_, 5.2, f'fill="{PF["eye"]}"') + circ(ex_ - 1.7, ey_ - 1.9, 2, 'fill="#FFFFFF"') + circ(ex_ + 1.6, ey_ + 1.8, 0.8, 'fill="#FFFFFF"')
    # beak: a chunky rounded triangle pointing LEFT — muted coral, a pale band, a thin slate root line
    bx, by = hx - 18, hy + 5
    if sing:
        h += path(f'M{bx + 2},{by - 1} L{bx - 10},{by + 1} L{bx + 2},{by + 4} Z', 'fill="#8A3F3A"')
        h += path(f'M{bx + 2},{by - 9} Q{bx - 8},{by - 8} {bx - 13},{by - 3} Q{bx - 6},{by - 1} {bx + 2},{by - 1} Z',
                  fl(PF['beak'], PF['beakD'], 2.2))
        h += path(f'M{bx + 2},{by + 3} Q{bx - 6},{by + 4} {bx - 10},{by + 9} Q{bx - 3},{by + 10} {bx + 2},{by + 9} Z',
                  fl(PF['beak'], PF['beakD'], 2.2))
        h += path(f'M{bx + 2},{by - 9} L{bx + 2},{by + 9}', st(PF['beakBase'], 2.6))
    else:
        h += path(f'M{bx + 2},{by - 9} Q{bx - 8},{by - 7} {bx - 13},{by + 1} Q{bx - 7},{by + 7} {bx + 2},{by + 8} Z',
                  fl(PF['beak'], PF['beakD'], 2.4))
        h += path(f'M{bx - 4},{by - 7} Q{bx - 6},{by} {bx - 4},{by + 6}', st(PF['beakBand'], 2.2))
        h += path(f'M{bx - 11},{by + 1.5} L{bx + 1},{by + 1.5}', st(PF['beakD'], 1.5) + ' opacity=".8"')
        h += path(f'M{bx + 2},{by - 9} L{bx + 2},{by + 8}', st(PF['beakBase'], 2.6))
    if sing:
        h = f'<g transform="rotate(16 58 60)">{h}</g>'
    o += h
    if sing:   # two tiny curved song lines in front of the open beak
        ex = path('M14,16 Q7,25 10,34 M23,9 Q14,20 17,30', st('#56648A', 2.6) + ' opacity=".85"')
        o += f'<g opacity=".6">{ex.replace("#56648A", "#FFFFFF").replace("stroke-width=\"2.6\"", "stroke-width=\"6\"")}</g>' + ex
    return svg(120, 100, o, ''.join(d.defs))


# ======================================================================= ICON
def icon():
    d = Doc('i')
    g = d.uid('s')
    d.defs.append(f'<linearGradient id="{g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8FD3F5"/>'
                  f'<stop offset="1" stop-color="#E6F7FF"/></linearGradient>')
    sea = d.uid('w')
    d.defs.append(f'<linearGradient id="{sea}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7CC0E4"/>'
                  f'<stop offset="1" stop-color="#4E97C8"/></linearGradient>')
    o = rect(0, 0, 512, 512, 0, f'fill="url(#{g})"')
    # sun + far icebergs on the horizon
    o += circ(424, 84, 56, 'fill="#FFFFFF" opacity=".45"') + circ(424, 84, 38, fl('#FFF3C4', '#F2D47A', 4))
    o += path('M0,300 L0,236 L40,210 L70,226 L118,180 L150,214 L190,232 L214,300 Z', fl('#F4FAFF', '#9DB4C8', 4))
    o += path('M118,180 L104,240 L136,226 L150,214 Z', 'fill="#CFE3F2"')
    o += path('M330,300 L362,254 L392,266 L430,226 L470,252 L512,240 L512,300 Z', fl('#F4FAFF', '#9DB4C8', 4))
    o += path('M430,226 L420,276 L450,262 L470,252 Z', 'fill="#CFE3F2"')
    # sea
    o += rect(0, 298, 512, 214, 0, f'fill="url(#{sea})"')
    o += path('M0,300 L512,300', st('#E6F7FF', 4))
    for (x, y, w) in ((60, 330, 70), (300, 344, 90), (420, 318, 50), (200, 322, 40)):
        o += path(f'M{x},{y} L{x + w},{y}', st('#BFE3F5', 4) + ' opacity=".8"')
    # the big floe Pudi and the drum stand on
    o += floe(d, 256, 438, 520, 46)
    o += path('M0,486 Q256,500 512,486 L512,512 L0,512 Z', 'fill="#4E97C8"')
    for (x, y) in ((70, 498), (440, 500), (250, 504)):
        o += path(f'M{x - 26},{y} L{x + 26},{y}', st('#BFE3F5', 4) + ' opacity=".8"')
    # Pudi (drumming), scaled up, standing on the floe on the left
    sc = 1.3
    tx, ty = 150 - 150 * sc, 448 - 292 * sc
    kd = Doc('ik')
    kb, tip, ftip, _ = pudi(kd, 'icon')
    d.defs.extend(kd.defs)

    def T(p):
        return tx + p[0] * sc, ty + p[1] * sc
    t1, t2 = T(tip), T(ftip)
    # the red ice drum: skin centred under the two stick tips
    dw, dh = 150, 96
    dcx = (t1[0] + t2[0]) / 2 + 12
    dtop = max(t1[1], t2[1]) + 6
    if dcx + dw / 2 > 500:
        dcx = 500 - dw / 2
    o += ell(dcx, dtop + dh - 4, dw * 0.56, 12, 'fill="#5E86A8" opacity=".25"')
    o += ice_drum(d, dcx, dtop + dh, dw, dh, body_col=RED)
    o += ell(150, 446, 96, 10, 'fill="#5E86A8" opacity=".25"')
    o += f'<g transform="translate({f(tx)},{f(ty)}) scale({sc})">{kb}</g>'
    # "boom" ticks round the struck skin + sparkles
    for ang in (-150, -122, -58, -30):
        a = math.radians(ang)
        x0, y0 = dcx + 88 * math.cos(a), dtop + 30 * math.sin(a) - 12
        x1, y1 = dcx + 110 * math.cos(a), dtop + 48 * math.sin(a) - 24
        o += path(f'M{f(x0)},{f(y0)} L{f(x1)},{f(y1)}', st('#FFFFFF', 10)) + path(f'M{f(x0)},{f(y0)} L{f(x1)},{f(y1)}', st('#F7A0A0', 4.4))
    o += star4(dcx + 84, dtop - 86, 14, w=2.4) + star4(dcx - 20, dtop - 110, 10, w=2.2) + star4(48, 120, 11, w=2.2)
    return svg(512, 512, o, ''.join(d.defs))


def main():
    tbl = write_pudi()
    write('characters/seal.svg', seal(False))
    write('characters/seal_clap.svg', seal(True))
    write('characters/puffin.svg', puffin(False))
    write('characters/puffin_sing.svg', puffin(True))
    write('icon.svg', icon())
    for k, v in tbl.items():
        print(f'{k:10s} {v}')


if __name__ == '__main__':
    main()
