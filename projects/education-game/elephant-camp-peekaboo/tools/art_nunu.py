#!/usr/bin/env python3
"""Character art generator for Nunu's Camp Peekaboo (character artist A). 100 % original vector art.

Writes (relative to game/assets/default/):
  characters/nunu_{idle,blink,talk,happy,cheer,think,oops,wave,point,dance,beat}.svg + nunu_full_wave.svg
        0 0 300 300, FEET ANCHOR (150,292). Nunu (a small round warm-grey baby elephant with big round ears with pink
        insides, a short curly trunk, a khaki bucket hat and a cream neckerchief with a wooden woggle) sits facing RIGHT
        in 3/4 view, eyes on the viewer.
        Body, hind legs, neckerchief, head and hat are IDENTICAL in every frame; only eyes, mouth, brows, the ears, the
        trunk and the front feet change (oops tilts the whole head). beat = PEEKABOO (both big ears folded forward over the
        eyes, the far eye peeking); full_wave = title pose waving the trunk beside a grassy burrow with a mole in a red
        beanie peeking out.
        docs/art/nunu_hand.json gives per frame the trunk tip, both front feet, the hat top and the eye.
  characters/chipmunk.svg, chipmunk_cheeks.svg   0 0 160 120, bottom anchor (80,116), facing right
  characters/bluebird.svg, bluebird_sing.svg     0 0 120 100, feet anchor (60,96), facing LEFT
  icon.svg                                       0 0 512 512, full bleed, opaque, no text: Nunu + burrow + red-beanie mole

Usage: python3 tools/art_nunu.py [outDir]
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
HAND_JSON = os.path.join(ROOT, 'docs', 'art', 'nunu_hand.json')
LW = 4.6  # outline width at viewBox 300 (= 4 px at 256)

P = {  # Nunu palette (DESIGN.md section 0.6) — never an answer colour
    'fur': '#A9A2A8', 'sh': '#8B848C', 'line': '#5A5460', 'farFur': '#9C959C', 'farSh': '#827B84',
    'hi': '#C9C3C8', 'belly': '#BDB7BC',
    'earIn': '#F2B8C0', 'earInSh': '#E39DA8',
    'nail': '#F6EEDF', 'nailLine': '#B5A99A', 'sole': '#C8BFBF',
    'cheek': '#F2A99A', 'pupil': '#2F2A3A', 'white': '#FFFFFF', 'mouth': '#7A3A3C', 'tongue': '#EE8F8A',
    'hat': '#D8C49A', 'hatSh': '#B8A274', 'hatLine': '#8A774E',
    'scarf': '#F3E9D6', 'scarfSh': '#DDD0B8', 'scarfLine': '#A8987C', 'woggle': '#9B6E46', 'woggleD': '#6E4A2C',
}
RED = ('#E84A4A', '#A8282E', '#F7A0A0')             # the red beanie (title pose + icon only — on the mole, never Nunu)
MOLE = {'fur': '#7A6A62', 'dark': '#4E423D', 'light': '#A3948B', 'nose': '#F29AA8', 'paw': '#F6B9BF'}
EARTH = {'rim': '#8A6A4A', 'rimD': '#5E4630', 'in0': '#3A2C22', 'in1': '#1F1712',
         'grass': '#7FB069', 'grassD': '#5E9150', 'grassL': '#A6CC8A', 'line': '#4F6E3C'}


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


def poly(pts, close=True):
    return 'M' + ' L'.join(f'{f(x)},{f(y)}' for x, y in pts) + (' Z' if close else '')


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


def catmull(pts, k=8):
    out = []
    for i in range(len(pts) - 1):
        p0, p1, p2 = pts[max(0, i - 1)], pts[i], pts[i + 1]
        p3 = pts[min(len(pts) - 1, i + 2)]
        for j in range(k):
            t = j / k
            t2, t3 = t * t, t * t * t
            out.append(tuple(0.5 * ((2 * p1[c]) + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 +
                                    (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3) for c in (0, 1)))
    out.append(pts[-1])
    return out


def ribbon(pts, w0, w1):
    """Closed tapered ribbon polygon along pts; returns (d, left, right, widths)."""
    n = len(pts)
    L, R, W = [], [], []
    for i in range(n):
        a = pts[max(0, i - 1)]
        b = pts[min(n - 1, i + 1)]
        tx, ty = b[0] - a[0], b[1] - a[1]
        tl = math.hypot(tx, ty) or 1
        tx, ty = tx / tl, ty / tl
        w = (w0 + (w1 - w0) * (i / (n - 1)) ** 0.8) / 2
        W.append(w)
        L.append((pts[i][0] + ty * w, pts[i][1] - tx * w))
        R.append((pts[i][0] - ty * w, pts[i][1] + tx * w))
    return poly(L + R[::-1]), L, R, W


# ======================================================================= NUNU
# head: a big round baby-elephant head, centre ≈ (150,128), x 84..216, y 70..190
HEAD_C = (150, 130, 66, 60)
NECK = (150, 190)                  # head rotation pivot (oops)
EYE_N = (146, 124, 15.5)           # near eye (viewer's left, bigger)
EYE_F = (196, 119, 12.5)           # far eye (towards the holes)
MOUTH = (158, 168)
CHEEK_N = (118, 152, 14, 9)
CHEEK_F = (214, 146, 6, 5)
BODY = (146, 238, 50, 48)          # x 96-196, y 190-286
SH_F = (184, 212)                  # far shoulder (behind the body)
SH_N = (164, 218)                  # near shoulder (in front)
LEG_W = 27                         # front leg tube outer width
FOOT_R = 14
HAT_TOP = 37                       # visible top of the bucket hat (outline incl.), viewBox px (set after measuring)
TRUNK_ROOT = (178, 146)

# ear: local outline around its root (0,0) at the head edge, extending LEFT (near ear); rotated per pose
EAR = [(0, -34), (-26, -46), (-54, -42), (-72, -20), (-76, 8), (-68, 36), (-48, 56), (-22, 58), (-6, 42), (2, 14)]
EAR_N = (102, 118)
EAR_F = (210, 106)
BEAT_N = (70, 120)                 # peekaboo: near ear root (folded over the near eye, extends RIGHT)
BEAT_F = (244, 104)                # peekaboo: far ear root (folded over the far eye, extends LEFT)
PEEK_EYE = (205, 140, 10)
EAR_F_K = 0.6                      # far ear scale (it is mostly behind the head)

TRUNKS = {   # centre line from the root (between the eyes) to the curl tip
    'down':  [TRUNK_ROOT, (184, 162), (194, 176), (208, 182), (220, 176), (222, 164)],
    'up':    [TRUNK_ROOT, (198, 162), (222, 160), (240, 146), (244, 128), (234, 118)],
    'cheer': [TRUNK_ROOT, (202, 148), (222, 128), (234, 102), (240, 78), (244, 56)],
    'think': [TRUNK_ROOT, (188, 164), (184, 182), (170, 192), (158, 188)],
    'point': [TRUNK_ROOT, (202, 152), (228, 140), (252, 120), (270, 100)],
    'droop': [TRUNK_ROOT, (184, 164), (188, 182), (198, 194), (210, 194)],
    'wave':  [TRUNK_ROOT, (202, 158), (228, 148), (242, 124), (240, 100), (252, 82)],
}
TRUMPET = ('cheer', 'point', 'wave')   # trunk tip flared open (a trumpet bell) instead of curled

# front legs per pose: far (pts, kind), near (pts, kind); kind 'rest' (foot on the lap) or 'up' (sole to the viewer)
REST_F = [SH_F, (204, 240), (214, 262)]
REST_N = [SH_N, (182, 246), (190, 266)]
ARMS = {
    'idle':  (REST_F, 'rest', REST_N, 'rest'),
    'talk':  (REST_F, 'rest', [SH_N, (196, 236), (214, 226)], 'rest'),
    'happy': (REST_F, 'rest', REST_N, 'rest'),
    'cheer': ([(130, 208), (100, 186), (86, 156)], 'up', [SH_N, (206, 196), (222, 160)], 'up'),
    'think': (REST_F, 'rest', REST_N, 'rest'),
    'oops':  (REST_F, 'rest', REST_N, 'rest'),
    'wave':  (REST_F, 'rest', [SH_N, (214, 198), (234, 154)], 'up'),
    'point': (REST_F, 'rest', REST_N, 'rest'),
    'dance': (REST_F, 'rest', [SH_N, (210, 200), (226, 166)], 'up'),
    'beat':  (REST_F, 'rest', REST_N, 'rest'),
    'full_wave': ([SH_F, (200, 242), (204, 264)], 'rest', [SH_N, (174, 248), (180, 268)], 'rest'),
    'icon':  (REST_F, 'rest', REST_N, 'rest'),
}
ARMS['blink'] = ARMS['idle']

POSES = {
    #             eyes      mouth     brows    look      ears (near, far)  trunk    head tilt
    'idle':      ('open',   'smile',  None,    (1, 2),   (0, 0),           'down',  0),
    'blink':     ('closed', 'smile',  None,    (1, 2),   (0, 0),           'down',  0),
    'talk':      ('open',   'talk',   None,    (1, 2),   (-4, 4),          'down',  0),
    'happy':     ('wide',   'big',    None,    (0, 1),   (-8, 8),          'up',    0),
    'cheer':     ('happy',  'big',    None,    (0, 0),   (-18, 18),        'cheer', 0),
    'think':     ('look',   'hmm',    (0, 6),  (4, -5),  (-2, 2),          'think', 0),
    'oops':      ('wide',   'o',      (7, 0),  (-1, 1),  (6, -6),          'droop', -9),
    'wave':      ('open',   'big',    None,    (1, 2),   (-6, 6),          'up',    0),
    'point':     ('look',   'talk',   (4, 4),  (5, -3),  (-4, 4),          'point', 0),
    'dance':     ('happy',  'big',    None,    (0, 0),   (-30, 30),        'up',    0),
    'beat':      ('peek',   'big',    None,    (0, 0),   (0, 0),           'down',  0),
    'full_wave': ('wide',   'big',    None,    (1, 2),   (-6, 6),          'wave',  0),
    'icon':      ('wide',   'big',    None,    (1, 1),   (-8, 8),          'up',    0),
}


def eye(cx, cy, r, mode='open', look=(0, 2)):
    o = ''
    if mode in ('open', 'wide', 'look'):
        rr = r * (1.08 if mode == 'wide' else 1)
        o += ell(cx, cy, rr * 0.9, rr * 1.04, f'fill="{P["pupil"]}"')
        px, py = cx + look[0] * 0.5, cy + look[1] * 0.5
        o += circ(px - rr * 0.3, py - rr * 0.38, rr * 0.36, 'fill="#FFFFFF"')
        o += circ(px + rr * 0.34, py + rr * 0.34, rr * 0.15, 'fill="#FFFFFF"')
        o += ell(cx, cy + rr * 0.56, rr * 0.5, rr * 0.2, 'fill="#6C6488" opacity=".55"')
    elif mode == 'closed':          # gentle U: blink
        o += path(f'M{f(cx - r * 0.85)},{f(cy)} Q{f(cx)},{f(cy + r * 0.7)} {f(cx + r * 0.85)},{f(cy)}', st(P['pupil'], 4.8))
    elif mode == 'happy':           # ^ arcs
        o += path(f'M{f(cx - r * 0.85)},{f(cy + r * 0.34)} Q{f(cx)},{f(cy - r * 0.95)} {f(cx + r * 0.85)},{f(cy + r * 0.34)}',
                  st(P['pupil'], 5.4))
    return o


def mouth(mode):
    mx, my = MOUTH
    line = P['line']
    if mode == 'smile':
        return path(f'M{mx - 10},{my - 2} Q{mx - 1},{my + 8} {mx + 8},{my - 3}', st(line, 3.6))
    if mode == 'talk':
        o = path(f'M{mx - 10},{my - 3} Q{mx},{my - 5} {mx + 9},{my - 4} Q{mx + 8},{my + 11} {mx},{my + 12} '
                 f'Q{mx - 9},{my + 11} {mx - 10},{my - 3} Z', fl(P['mouth'], line, 3.2))
        o += ell(mx, my + 7, 5.6, 3.2, f'fill="{P["tongue"]}"')
        return o
    if mode == 'big':
        ww, h = 14, 14
        o = path(f'M{f(mx - ww)},{f(my - 4)} Q{mx},{f(my - 1)} {f(mx + ww - 2)},{f(my - 6)} '
                 f'Q{f(mx + ww * 0.7)},{f(my + h)} {mx - 1},{f(my + h)} Q{f(mx - ww * 0.8)},{f(my + h)} {f(mx - ww)},{f(my - 4)} Z',
                 fl(P['mouth'], line, 3.2))
        o += ell(mx - 1, my + h - 5, 7, 3.6, f'fill="{P["tongue"]}"')
        return o
    if mode == 'o':
        return ell(mx, my + 2, 5.4, 6.6, fl(P['mouth'], line, 3))
    if mode == 'hmm':
        return path(f'M{mx - 10},{my + 2} Q{mx - 5},{my - 3} {mx},{my + 1} Q{mx + 5},{my + 5} {mx + 9},{my}', st(line, 3.6))
    return ''


def ear_pts(root, ang, k=1.0, mirror=False):
    sx = -k if mirror else k
    return [rot(root[0] + x * sx, root[1] + y * k, ang, *root) for (x, y) in EAR]


def ear_shape(doc, pts, root, far=False, peek=False):
    """A big round elephant ear: grey rim, pink inside, a soft fold near the root."""
    d = ptsd(pts)
    base, sh = (P['farFur'], P['farSh']) if far else (P['fur'], P['sh'])
    cx = sum(p[0] for p in pts) / len(pts)
    cy = sum(p[1] for p in pts) / len(pts)
    inner = [(cx + (x - cx) * 0.72 + (root[0] - cx) * 0.1, cy + (y - cy) * 0.72 + 2) for (x, y) in pts]
    deep = [(cx + (x - cx) * 0.42 + (root[0] - cx) * 0.3, cy + (y - cy) * 0.5 + 6) for (x, y) in pts]
    hi = path(ptsd(inner), f'fill="{P["earIn"]}"') + path(ptsd(deep), f'fill="{P["earInSh"]}" opacity=".55"')
    if peek:   # a soft shine on the pink so the folded-over ear reads as a separate flap
        hi += ell(cx - 6, cy - 8, 10, 5, f'fill="#FFFFFF" opacity=".35" transform="rotate(-25 {f(cx - 6)} {f(cy - 8)})"')
    sdx = 5 if (far and not peek) else -7
    return doc.shaded(f'<path d="{d}" {{a}}/>', base, sh, P['line'], dx=sdx, dy=-6, hi=hi)


def ear(doc, root, ang, far=False):
    k = EAR_F_K if far else 1.0
    return ear_shape(doc, ear_pts(root, ang, k, mirror=far), root, far)


def cover_ear(doc, root, kx, ky, ang, mirror, far=False):
    """Peekaboo: a big ear pulled forward across the face over an eye (pink side showing so it reads instantly as an
    ear at 150 px); a fold crease at the root."""
    sx = -kx if mirror else kx
    pts = [rot(root[0] + x * sx, root[1] + y * ky, ang, *root) for (x, y) in EAR]
    o = ear_shape(doc, pts, root, far, peek=True)
    rx_, ry_ = root
    dx = 7 if mirror else -7
    o += path(f'M{f(rx_ + dx)},{f(ry_ - 22 * ky)} Q{f(rx_ + dx * 2)},{f(ry_)} {f(rx_ + dx)},{f(ry_ + 24 * ky)}',
              st(P['line'], 3) + ' opacity=".55"')
    return o


def bucket_hat(doc):
    """Khaki bucket hat: a soft round crown with a darker band, a wide drooping brim, two little air-hole grommets."""
    o = ''
    brim = 'M72,100 Q80,76 150,70 Q220,76 230,100 Q190,112 150,110 Q110,112 72,100 Z'
    o += doc.shaded(f'<path d="{brim}" {{a}}/>', P['hat'], P['hatSh'], P['hatLine'], dx=-6, dy=-5, w=4.2)
    crown = 'M104,82 Q100,56 116,46 Q150,34 186,46 Q202,56 198,82 Q150,92 104,82 Z'
    hi = ell(124, 52, 12, 5, 'fill="#FFFFFF" opacity=".3" transform="rotate(-24 124 52)"')
    o += doc.shaded(f'<path d="{crown}" {{a}}/>', P['hat'], P['hatSh'], P['hatLine'], dx=-9, dy=-6, w=4.2, hi=hi)
    band = 'M102,68 Q150,76 200,68 L199,82 Q150,92 103,82 Z'
    o += path(band, fl(P['hatSh'], P['hatLine'], 3.4))
    o += path('M86,100 Q150,112 216,100', st(P['hatLine'], 2.2) + ' opacity=".55" stroke-dasharray="4 5"')   # brim stitching
    o += path('M151,40 Q148,56 150,70', st(P['hatLine'], 2.2) + ' opacity=".5"')                          # crown seam
    for x, y in ((124, 60), (178, 60)):
        o += circ(x, y, 3, fl('#EDE2C8', P['hatLine'], 1.8))
    return f'<g transform="rotate(-4 150 84)">{o}</g>'


def trunk(kind):
    pts = catmull(TRUNKS[kind], 8)
    d, L, R, W = ribbon(pts, 36, 17)
    o = path(d, fl(P['fur'], P['line'], LW))
    o += path(poly(R[2:-1], close=False), st(P['sh'], 5) + ' opacity=".85"')
    n = len(pts)
    for i in range(int(n * 0.3), n - 4, 8):   # wrinkle creases across the trunk
        a, b = L[i], R[i]
        mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        tx, ty = pts[i + 1][0] - pts[i - 1][0], pts[i + 1][1] - pts[i - 1][1]
        tl = math.hypot(tx, ty) or 1
        bx, by = mx + tx / tl * 3, my + ty / tl * 3
        o += path(f'M{f(a[0] + (mx - a[0]) * 0.3)},{f(a[1] + (my - a[1]) * 0.3)} Q{f(bx)},{f(by)} '
                  f'{f(b[0] + (mx - b[0]) * 0.3)},{f(b[1] + (my - b[1]) * 0.3)}', st(P['line'], 2) + ' opacity=".55"')
    rx_, ry_ = pts[0]   # hide the flat end at the root so the trunk grows out of the face
    o += ell(rx_, ry_ + 1, W[0] - 1.5, 9, f'fill="{P["fur"]}"')
    tx, ty = pts[-1]
    if kind in TRUMPET:   # flared open tip
        a = math.atan2(pts[-1][1] - pts[-3][1], pts[-1][0] - pts[-3][0])
        deg = math.degrees(a)
        o += ell(tx, ty, 6, W[-1] + 3.5, fl(P['fur'], P['line'], 3.6) + f' transform="rotate({f(deg)} {f(tx)} {f(ty)})"')
        o += ell(tx + math.cos(a) * 1.5, ty + math.sin(a) * 1.5, 3, W[-1] * 0.6,
                 f'fill="{P["earInSh"]}" transform="rotate({f(deg)} {f(tx)} {f(ty)})"')
    else:
        o += circ(tx, ty, W[-1] + 0.8, fl(P['fur'], P['line'], 3.6))
        o += ell(tx, ty, W[-1] * 0.45, W[-1] * 0.32, f'fill="{P["earInSh"]}"')
    return o, (round(tx), round(ty))


def head(doc, pose):
    eyes, mo, brows, look, (ean, eaf), tk, _ = POSES[pose]
    peek = pose == 'beat'
    hx, hy, hrx, hry = HEAD_C
    back = ''
    if not peek:
        back += ear(doc, EAR_F, eaf, far=True)
    o = ''
    hi = ell(110, 96, 16, 8, 'fill="#FFFFFF" opacity=".28" transform="rotate(-40 110 96)"')
    hi += ell(162, 150, 40, 28, f'fill="{P["belly"]}" opacity=".45"')     # soft light muzzle
    o += doc.shaded(f'<ellipse cx="{hx}" cy="{hy}" rx="{hrx}" ry="{hry}" {{a}}/>', P['fur'], P['sh'], P['line'],
                    dx=-12, dy=-10, hi=hi)
    cx, cy, crx, cry = CHEEK_N
    o += ell(cx, cy, crx, cry, f'fill="{P["cheek"]}" opacity=".85"')
    cx, cy, crx, cry = CHEEK_F
    o += ell(cx, cy, crx, cry, f'fill="{P["cheek"]}" opacity=".85"')
    o += mouth(mo)
    tr_up = tk in ('up', 'cheer', 'point', 'wave')
    if peek:
        o += eye(PEEK_EYE[0], PEEK_EYE[1], PEEK_EYE[2], mode='open', look=(-2, 2))   # the far eye peeks out under its ear
    else:
        o += eye(*EYE_N, mode=eyes, look=look)
        o += eye(*EYE_F, mode=eyes, look=(look[0] * 0.8, look[1] * 0.8))
    if brows:
        for (ex, ey, r), lift in zip((EYE_N, EYE_F), brows):
            y = ey - r - 8 - lift
            o += path(f'M{f(ex - 7)},{f(y + 3)} Q{f(ex)},{f(y - 3)} {f(ex + 7)},{f(y + 3)}', st(P['line'], 3.6))
    tsvg, tip = trunk(tk)
    o += tsvg
    if not peek:
        o = ear(doc, EAR_N, ean) + o
    else:   # both ears folded forward over the eyes; the far one sits a little high so one eye peeks
        o += cover_ear(doc, BEAT_F, 0.7, 0.58, -8, False, far=True)
        o += cover_ear(doc, BEAT_N, 1.1, 0.76, 2, True)
    o += bucket_hat(doc)
    return back, o, tip, tr_up


def foot(hx, hy, tx, ty, kind, far=False):
    """Round elephant foot at the end of a front leg. rest: three cream toenails along the end; up: the sole faces the
    viewer (a soft pad ringed by toenails)."""
    fur = P['farFur'] if far else P['fur']
    o = circ(hx, hy, FOOT_R, fl(fur, P['line'], 3.8))
    if kind == 'up':
        o += circ(hx, hy, FOOT_R + 1.5, fl(fur, P['line'], 3.8))
        o += ell(hx, hy + 2, 8.5, 7.5, f'fill="{P["sole"]}" stroke="{P["nailLine"]}" stroke-width="1.6"')
        for a in (-50, 0, 50):
            c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
            dx, dy = tx * c - ty * s, tx * s + ty * c
            o += ell(hx + dx * 11.5, hy + dy * 11.5, 3.6, 3, fl(P['nail'], P['nailLine'], 1.4))
    else:
        nx, ny = -ty, tx
        for s in (-1, 0, 1):
            x, y = hx + tx * 9 + nx * s * 6.5, hy + ty * 9 + ny * s * 6.5
            o += ell(x, y, 3.8, 3.2, fl(P['nail'], P['nailLine'], 1.4))
    return o


def front_leg(pts, kind, far=False):
    d = ptsd(pts, close=False)
    fur = P['farFur'] if far else P['fur']
    o = tube(d, LEG_W, P['line'], fur)
    hx, hy = pts[-1]
    ex, ey = pts[-2]
    ln = math.hypot(hx - ex, hy - ey) or 1
    tx, ty = (hx - ex) / ln, (hy - ey) / ln
    o += foot(hx, hy, tx, ty, kind, far)
    return o


def hind_legs(doc):
    """(far hind foot behind the body, near haunch + near hind foot in front). Identical in every frame."""
    far = tube('M170,258 Q190,270 198,280', 30, P['line'], P['farFur'])
    far += ell(200, 283, 18, 10, fl(P['farFur'], P['line'], 3.8))
    for s in (-1, 0, 1):
        far += ell(214, 283 + s * 4.5, 2.8, 2.4, fl(P['nail'], P['nailLine'], 1.2))
    hi = ell(106, 246, 9, 5, 'fill="#FFFFFF" opacity=".22" transform="rotate(-36 106 246)"')
    haunch = doc.shaded('<ellipse cx="118" cy="258" rx="30" ry="28" {a}/>', P['fur'], P['sh'], P['line'], dx=-7, dy=-7, hi=hi)
    ft = doc.shaded('<ellipse cx="146" cy="280" rx="27" ry="12" {a}/>', P['fur'], P['sh'], P['line'], dx=-5, dy=-4, w=3.8)
    for s in (-1, 0, 1):   # cream toenails along the front of the foot
        ft += ell(164 + s * 2, 282 + s * 5.2, 3.6, 3, fl(P['nail'], P['nailLine'], 1.4))
    return far, haunch, ft


def tail():
    o = path('M98,262 Q80,264 76,250 Q74,240 80,236', st(P['line'], 9)) + path('M98,262 Q80,264 76,250 Q74,240 80,236', st(P['fur'], 3.6))
    o += path('M80,236 L75,228 M80,236 L82,227 M80,236 L87,230', st(P['line'], 3.4))
    return o


def body(doc):
    bx, by, brx, bry = BODY
    hi = ell(166, 246, 26, 30, f'fill="{P["belly"]}" opacity=".7"')
    return doc.shaded(f'<ellipse cx="{bx}" cy="{by}" rx="{brx}" ry="{bry}" {{a}}/>', P['fur'], P['sh'], P['line'],
                      dx=-11, dy=-9, hi=hi)


def neckerchief(doc):
    """Cream neckerchief knotted under the chin: a scarf band + a triangle point on the chest, a brown wooden woggle."""
    o = ''
    band = 'M104,180 Q150,200 200,176 L204,190 Q152,214 104,194 Z'
    o += doc.shaded(f'<path d="{band}" {{a}}/>', P['scarf'], P['scarfSh'], P['scarfLine'], dx=-4, dy=-4, w=3.4)
    tri = 'M140,196 Q160,200 184,192 Q176,214 164,230 Q158,236 154,228 Q146,212 140,196 Z'
    o += doc.shaded(f'<path d="{tri}" {{a}}/>', P['scarf'], P['scarfSh'], P['scarfLine'], dx=-5, dy=-5, w=3.4)
    o += path('M150,204 Q160,206 176,200', st(P['scarfSh'], 2.4))
    o += ell(162, 200, 9.5, 7.5, fl(P['woggle'], P['woggleD'], 3))
    o += path('M156,197 L168,197 M156,203 L168,203', st(P['woggleD'], 1.6) + ' opacity=".7"')
    o += ell(159, 197.5, 2.6, 1.6, 'fill="#FFFFFF" opacity=".45"')
    return o


# ---------------------------------------------------------------- camp props (title pose + icon)
def burrow_back(cx, rim, w):
    """The dark opening of a burrow (its rim's back half) — origin = opening centre."""
    ry = w * 0.13
    lw = max(3, w * 0.035)
    o = ell(cx, rim, w / 2, ry + w * 0.03, fl(EARTH['rim'], EARTH['rimD'], lw))
    o += ell(cx, rim + ry * 0.12, w / 2 - w * 0.07, ry * 0.8, f'fill="{EARTH["in1"]}"')
    o += ell(cx, rim - ry * 0.12, w / 2 - w * 0.1, ry * 0.55, f'fill="{EARTH["in0"]}"')
    return o


def grass_tuft(x, y, s, col=EARTH['grassD']):
    return path(f'M{f(x - s)},{f(y)} Q{f(x - s * 0.8)},{f(y - s * 1.2)} {f(x - s * 1.2)},{f(y - s * 2)} '
                f'Q{f(x - s * 0.2)},{f(y - s * 1.2)} {f(x)},{f(y - s * 0.5)} Q{f(x + s * 0.2)},{f(y - s * 1.6)} '
                f'{f(x + s * 0.4)},{f(y - s * 2.4)} Q{f(x + s * 0.7)},{f(y - s * 1.2)} {f(x + s)},{f(y)} Z', f'fill="{col}"')


def daisy(x, y, r):
    o = ''
    for i in range(6):
        a = math.radians(i * 60)
        o += circ(x + math.cos(a) * r * 0.75, y + math.sin(a) * r * 0.75, r * 0.5, 'fill="#FFFFFF" stroke="#C9CDB8" stroke-width="0.8"')
    return o + circ(x, y, r * 0.42, 'fill="#F6C945"')


def burrow_front(doc, cx, rim, w, h):
    """A grassy mound in front of the opening: earthy front rim, grass, tufts, two daisies."""
    a, ry = w / 2, w * 0.13
    lw = max(3, w * 0.04)
    d = (f'M{f(cx - a)},{f(rim)} A{f(a)},{f(ry)} 0 0 0 {f(cx + a)},{f(rim)} '
         f'Q{f(cx + a * 1.3)},{f(rim + h * 0.25)} {f(cx + a * 1.32)},{f(rim + h * 0.8)} '
         f'Q{f(cx + a * 1.32)},{f(rim + h)} {f(cx + a * 1.05)},{f(rim + h)} L{f(cx - a * 1.05)},{f(rim + h)} '
         f'Q{f(cx - a * 1.32)},{f(rim + h)} {f(cx - a * 1.32)},{f(rim + h * 0.8)} '
         f'Q{f(cx - a * 1.3)},{f(rim + h * 0.25)} {f(cx - a)},{f(rim)} Z')
    hi = path(f'M{f(cx - a * 1.1)},{f(rim + h * 0.5)} Q{f(cx - a * 0.6)},{f(rim + h * 0.3)} {f(cx - a * 0.2)},{f(rim + h * 0.42)}',
              st(EARTH['grassL'], max(3, w * 0.035)) + ' opacity=".8"')
    o = doc.shaded(f'<path d="{d}" {{a}}/>', EARTH['grass'], EARTH['grassD'], EARTH['line'], dx=-w * 0.06, dy=-h * 0.08,
                   w=lw, hi=hi)
    # earthy lip just in front of the hole
    o += path(f'M{f(cx - a + 2)},{f(rim)} A{f(a - 2)},{f(ry)} 0 0 0 {f(cx + a - 2)},{f(rim)}',
              st(EARTH['rim'], max(5, w * 0.08)))
    o += path(f'M{f(cx - a + 2)},{f(rim + ry * 0.4)} A{f(a - 2)},{f(ry * 0.9)} 0 0 0 {f(cx + a - 2)},{f(rim + ry * 0.4)}',
              st(EARTH['rimD'], max(2, w * 0.02)) + ' opacity=".6"')
    s = w * 0.06
    for k, col in ((-0.9, EARTH['grassD']), (0.95, EARTH['grassD']), (0.35, EARTH['line'])):
        o += grass_tuft(cx + a * k, rim + h * (0.55 if abs(k) > 0.5 else 0.8), s, col)
    o += daisy(cx - a * 0.45, rim + h * 0.62, w * 0.05) + daisy(cx + a * 0.7, rim + h * 0.4, w * 0.04)
    return o


def mole(doc, cx, rim, r, face='peek'):
    """A round velvety mole in a big RED knit beanie peeking over a rim at y=rim; head centre (cx, rim - r*0.55)."""
    hy = rim - r * 0.55
    lw = max(2.4, r * 0.08)
    hi = ell(cx - r * 0.35, hy - r * 0.05, r * 0.22, r * 0.12, 'fill="#FFFFFF" opacity=".2"')
    o = doc.shaded(f'<ellipse cx="{f(cx)}" cy="{f(hy)}" rx="{f(r)}" ry="{f(r * 0.95)}" {{a}}/>', MOLE['fur'], MOLE['dark'],
                   MOLE['dark'], dx=-r * 0.12, dy=-r * 0.1, w=lw, hi=hi)
    o += ell(cx, hy + r * 0.38, r * 0.5, r * 0.32, f'fill="{MOLE["light"]}" opacity=".8"')
    # beanie: dome over the top 45 %, ribbed brim, pom-pom
    by = hy - r * 0.12
    dome = (f'M{f(cx - r * 1.02)},{f(by)} Q{f(cx - r * 1.02)},{f(hy - r * 1.3)} {f(cx)},{f(hy - r * 1.32)} '
            f'Q{f(cx + r * 1.02)},{f(hy - r * 1.3)} {f(cx + r * 1.02)},{f(by)} Z')
    hi2 = ell(cx - r * 0.45, hy - r * 0.8, r * 0.22, r * 0.12, f'fill="{RED[2]}" transform="rotate(-30 {f(cx - r * 0.45)} {f(hy - r * 0.8)})"')
    o += doc.shaded(f'<path d="{dome}" {{a}}/>', RED[0], '#CC3A3E', RED[1], dx=-r * 0.12, dy=-r * 0.08, w=lw, hi=hi2)
    for k in (-0.5, 0, 0.5):
        o += path(f'M{f(cx + k * r)},{f(by - r * 0.15)} Q{f(cx + k * r * 1.1)},{f(hy - r * 0.8)} {f(cx + k * r * 0.6)},{f(hy - r * 1.2)}',
                  st(RED[1], max(1.6, r * 0.05)) + ' opacity=".55"')
    o += rect(cx - r * 1.1, by - r * 0.08, r * 2.2, r * 0.32, r * 0.14, fl(RED[1], '#7E1C21', lw * 0.8))
    for i in range(9):
        x = cx - r * 0.95 + i * r * 0.2375
        o += path(f'M{f(x)},{f(by - r * 0.02)} L{f(x)},{f(by + r * 0.18)}', st('#C2353A', max(1.4, r * 0.04)))
    o += blob(doc, circs([(cx + r * 0.15, hy - r * 1.42, r * 0.3), (cx + r * 0.32, hy - r * 1.3, r * 0.2),
                          (cx - r * 0.05, hy - r * 1.3, r * 0.2)]), RED[2], '#E98989', RED[1], dx=-r * 0.04, dy=-r * 0.04, w=lw * 0.6)
    # face
    ey = hy + r * 0.1
    for sx in (-1, 1):
        ex = cx + sx * r * 0.36
        if face == 'happy':
            o += path(f'M{f(ex - r * 0.13)},{f(ey + r * 0.05)} Q{f(ex)},{f(ey - r * 0.16)} {f(ex + r * 0.13)},{f(ey + r * 0.05)}',
                      st(P['pupil'], max(2.4, r * 0.08)))
        else:
            o += ell(ex, ey, r * 0.12, r * 0.15, f'fill="{P["pupil"]}"')
            o += circ(ex - r * 0.04, ey - r * 0.06, r * 0.05, 'fill="#FFFFFF"')
        o += ell(cx + sx * r * 0.62, ey + r * 0.26, r * 0.13, r * 0.08, 'fill="#F2A99A" opacity=".9"')
    o += ell(cx, ey + r * 0.22, r * 0.15, r * 0.11, fl(MOLE['nose'], '#C66C7C', max(1.4, r * 0.04)))
    o += path(f'M{f(cx - r * 0.13)},{f(ey + r * 0.4)} Q{f(cx)},{f(ey + r * 0.52)} {f(cx + r * 0.13)},{f(ey + r * 0.4)}',
              st(MOLE['dark'], max(1.8, r * 0.06)))
    return o


def mole_paws(cx, y, r):
    o = ''
    for sx in (-1, 1):
        x = cx + sx * r * 0.62
        o += ell(x, y, r * 0.24, r * 0.15, fl(MOLE['paw'], '#C9858E', max(1.6, r * 0.05)))
        for k in (-1, 0, 1):
            o += path(f'M{f(x + k * r * 0.1)},{f(y + r * 0.02)} L{f(x + k * r * 0.1)},{f(y + r * 0.12)}', st('#C9858E', max(1.2, r * 0.035)))
    return o


def nunu(doc, pose):
    eyes, mo, brows, look, ears_, tk, tilt = POSES[pose]
    aF, kF, aN, kN = ARMS[pose]
    o = tail()
    back, head_svg, tip, _ = head(doc, pose)
    far_leg, haunch, foot_n = hind_legs(doc)
    o += far_leg
    o += front_leg(aF, kF, far=True)
    o += body(doc) + haunch + foot_n
    if pose == 'full_wave':   # a grassy burrow with a red-beanie mole peeking out (near the right edge)
        cx, rim, w = 246, 252, 76
        o += burrow_back(cx, rim, w)
        o += mole(doc, cx, rim - 6, 24)
        o += mole_paws(cx, rim + 2, 24)
        o += burrow_front(doc, cx, rim, w, 36)
    o += neckerchief(doc)
    hd = back + head_svg
    if tilt:
        hd = f'<g transform="rotate({f(tilt)} {NECK[0]} {NECK[1]})">{hd}</g>'
        tip = tuple(round(v) for v in rot(tip[0], tip[1], tilt, *NECK))
    o += hd
    near = front_leg(aN, kN)
    soft = st(P['line'], 3.6) + ' opacity=".75"'
    ex = ''
    if pose == 'wave':
        hx, hy = aN[-1]
        ex += path(f'M{f(hx + 22)},{f(hy - 14)} Q{f(hx + 32)},{f(hy - 2)} {f(hx + 30)},{f(hy + 14)} '
                   f'M{f(hx + 32)},{f(hy - 30)} Q{f(hx + 46)},{f(hy - 12)} {f(hx + 42)},{f(hy + 10)}', soft)
    if pose == 'full_wave':
        hx, hy = tip
        ex += path(f'M{f(hx - 22)},{f(hy - 8)} Q{f(hx - 18)},{f(hy - 26)} {f(hx - 2)},{f(hy - 32)} '
                   f'M{f(hx + 16)},{f(hy - 18)} Q{f(hx + 28)},{f(hy - 6)} {f(hx + 26)},{f(hy + 10)}', soft)
    if pose == 'cheer':   # trumpet notes out of the trunk + joy circles
        for (x, y, r) in ((40, 116, 5), (34, 88, 3.4)):
            ex += circ(x, y, r, f'fill="none" stroke="{P["line"]}" stroke-width="2.6" opacity=".8"')
        ex += path('M254,40 L272,30 M258,54 L280,54 M252,26 L262,12', st(P['line'], 4) + ' opacity=".8"')
    if pose == 'point':
        ex += path('M280,82 L289,72 M283,100 L293,100 M268,74 L271,64', st(P['line'], 3.6) + ' opacity=".7"')
    if pose == 'dance':
        ex += path('M42,132 Q32,148 38,164 M264,96 Q278,108 276,124', soft)
        ex += circ(268, 150, 3.6, f'fill="none" stroke="{P["line"]}" stroke-width="2.6" opacity=".8"')
    if pose == 'oops':
        ex += path('M240,50 Q240,38 250,38 Q260,38 258,48 Q256,56 248,58 L248,64', st(P['line'], 4) + ' opacity=".8"')
        ex += circ(248, 74, 2.8, f'fill="{P["line"]}" opacity=".8"')
    if pose == 'think':
        for (x, y, r) in ((232, 92, 3.4), (246, 74, 5), (262, 54, 7)):
            ex += circ(x, y, r, f'fill="none" stroke="{P["line"]}" stroke-width="2.6" opacity=".75"')
    if pose == 'beat':   # giggle marks on both sides of the covered face
        ex += path('M84,110 Q76,120 80,132 M72,98 Q62,114 68,132', soft)
        ex += path('M246,118 Q256,128 252,140', soft)
    if ex:   # a soft cream halo under the motion marks so they also read on a dark background
        halo = (ex.replace(f'stroke="{P["line"]}"', 'stroke="#FFF4E0"').replace(f'fill="{P["line"]}"', 'fill="#FFF4E0"')
                .replace('stroke-width="2.6"', 'stroke-width="6"').replace('stroke-width="3.6"', 'stroke-width="7"')
                .replace('stroke-width="4"', 'stroke-width="7.4"'))
        o += f'<g opacity=".55">{halo}</g>' + ex
    o += near
    return o, tip, {'nearPaw': list(aN[-1]), 'farPaw': list(aF[-1])}


def write_nunu():
    out = {}
    for pose in POSES:
        if pose == 'icon':
            continue
        d = Doc('k')
        b, tip, paws = nunu(d, pose)
        write(f'characters/nunu_{pose}.svg', svg(300, 300, b, ''.join(d.defs)))
        out[pose] = {'hand': [tip[0], tip[1]], 'farHand': paws['farPaw'],
                     'nearPaw': paws['nearPaw'], 'farPaw': paws['farPaw'],
                     'headTop': [150, HAT_TOP], 'eye': [EYE_N[0], EYE_N[1]]}
    os.makedirs(os.path.dirname(HAND_JSON), exist_ok=True)
    with open(HAND_JSON, 'w') as fh:
        json.dump({'_about': ('Nunu (baby elephant camper) per frame, in the 0 0 300 300 viewBox (feet anchor 150,292). '
                              'hand = TRUNK TIP (aim hints / sparkles / the triangle strike from here; point = trunk '
                              'pointing up-right); farHand = far front-foot centre; nearPaw / farPaw = front-foot centres; '
                              'headTop = [x, y] of the bucket-hat top (speech-bubble tail / stars over the head; the round '
                              'head itself starts at y 70, the hat brim at y ~66-104); eye = near eye centre (beat: covered '
                              'by the near ear); bbox = measured opaque box [x0, y0, x1, y1] (added by tools/nunu_sheet.js).'),
                   **out}, fh, indent=1)
        fh.write('\n')
    return out


# ======================================================================= CHIPMUNK (faces RIGHT)
CH = {'fur': '#B9824E', 'sh': '#9A673A', 'dark': '#7A5232', 'line': '#5E3E24', 'belly': '#F3E3CC', 'bellySh': '#DFC9A8',
      'stripe': '#4E3420', 'cream': '#F6EAD3', 'nose': '#4A3226', 'ear': '#E8B9A0',
      'acornCap': '#8A5A34', 'acornNut': '#C9893F', 'acornHi': '#E6B272'}


def acorn(cx, cy, s):
    o = ell(cx, cy + s * 0.25, s * 0.62, s * 0.72, fl(CH['acornNut'], CH['line'], 2.4))
    o += ell(cx - s * 0.2, cy + s * 0.1, s * 0.16, s * 0.28, f'fill="{CH["acornHi"]}"')
    o += path(f'M{f(cx - s * 0.78)},{f(cy - s * 0.05)} Q{f(cx)},{f(cy - s * 0.9)} {f(cx + s * 0.78)},{f(cy - s * 0.05)} '
              f'Q{f(cx)},{f(cy + s * 0.2)} {f(cx - s * 0.78)},{f(cy - s * 0.05)} Z', fl(CH['acornCap'], CH['line'], 2.4))
    o += path(f'M{f(cx - s * 0.3)},{f(cy - s * 0.4)} L{f(cx + s * 0.2)},{f(cy - s * 0.05)} M{f(cx + s * 0.3)},{f(cy - s * 0.4)} '
              f'L{f(cx - s * 0.2)},{f(cy - s * 0.05)}', st(CH['line'], 1.4) + ' opacity=".6"')
    o += path(f'M{f(cx)},{f(cy - s * 0.48)} L{f(cx + s * 0.1)},{f(cy - s * 0.75)}', st(CH['line'], 2.4))
    return o


def chip_eye(x, y, r, closed=False):
    o = ell(x, y, r * 1.9, r * 1.35, f'fill="{CH["cream"]}"')    # cream eye ring
    if closed:
        return o + path(f'M{f(x - r)},{f(y + r * 0.2)} Q{f(x)},{f(y - r * 0.9)} {f(x + r)},{f(y + r * 0.2)}', st(P['pupil'], 2.6))
    o += ell(x, y, r, r * 1.15, f'fill="{P["pupil"]}"')
    o += circ(x - r * 0.35, y - r * 0.4, r * 0.4, 'fill="#FFFFFF"') + circ(x + r * 0.35, y + r * 0.4, r * 0.16, 'fill="#FFFFFF"')
    return o


def chipmunk(cheeks=False):
    d = Doc('m')
    o = ''
    if not cheeks:   # scurrying on all fours, tail up behind
        o += ell(80, 114, 50, 3, f'fill="{CH["line"]}" opacity=".15"')
        tail = [(46, 88), (28, 80), (16, 60), (20, 36), (34, 22), (44, 30), (38, 48), (40, 66), (54, 80)]
        o += d.shaded(f'<path d="{ptsd(tail)}" {{a}}/>', CH['fur'], CH['dark'], CH['line'], dx=-4, dy=-4, w=3.2)
        o += path('M44,80 Q30,66 30,46 Q32,34 38,28', st(CH['dark'], 3) + ' opacity=".6"')
        for x, far in ((58, True), (100, True), (48, False), (92, False)):
            o += ell(x, 108, 7.5, 6, fl(CH['dark'] if far else CH['sh'], CH['line'], 2.4))
        bd = 'M44,92 Q40,66 66,60 Q96,54 114,66 Q124,82 112,98 Q96,108 70,106 Q50,104 44,92 Z'
        hi = ell(64, 66, 12, 5, 'fill="#FFFFFF" opacity=".22" transform="rotate(-15 64 66)"')
        o += d.shaded(f'<path d="{bd}" {{a}}/>', CH['fur'], CH['sh'], CH['line'], dx=-5, dy=-5, w=3.2, hi=hi)
        o += path('M56,100 Q82,110 108,98 Q98,90 80,92 Q64,94 56,100 Z', f'fill="{CH["belly"]}"')
        # back stripes: dark, cream, dark
        o += path('M50,80 Q80,62 112,70', st(CH['stripe'], 4.4))
        o += path('M52,86 Q82,70 114,78', st(CH['cream'], 3.4))
        o += path('M54,92 Q84,78 114,86', st(CH['stripe'], 3.6))
        hx, hy = 122, 66
        o += ell(110, 46, 7, 7.5, fl(CH['fur'], CH['line'], 2.6)) + ell(110, 47, 3.4, 3.8, f'fill="{CH["ear"]}"')
        hd = f'M100,62 Q100,44 118,42 Q134,42 144,56 Q152,64 150,72 Q144,84 124,84 Q104,82 100,62 Z'
        o += d.shaded(f'<path d="{hd}" {{a}}/>', CH['fur'], CH['sh'], CH['line'], dx=-4, dy=-4, w=3.2)
        o += path('M108,76 Q128,90 148,72 Q130,78 108,76 Z', f'fill="{CH["belly"]}"')
        o += path('M106,58 Q122,54 146,62', st(CH['stripe'], 2.8) + ' opacity=".8"')      # face stripe through the eye
        o += chip_eye(126, 59, 4.6)
        o += circ(150, 67, 3.6, f'fill="{CH["nose"]}"')
        o += ell(132, 72, 5, 3, 'fill="#F2A99A" opacity=".9"')
        o += path('M138,76 Q142,79 146,75', st(CH['line'], 2))
        o += path('M150,70 L160,68 M150,72 L159,74', st(CH['line'], 1.2) + ' opacity=".6"')
    else:            # sitting up, holding an acorn, cheeks puffed round
        o += ell(80, 114, 36, 3, f'fill="{CH["line"]}" opacity=".15"')
        tail = [(62, 104), (40, 100), (26, 80), (26, 52), (36, 30), (50, 24), (52, 38), (44, 58), (48, 82), (66, 92)]
        o += d.shaded(f'<path d="{ptsd(tail)}" {{a}}/>', CH['fur'], CH['dark'], CH['line'], dx=-4, dy=-4, w=3.2)
        o += path('M50,90 Q34,74 36,50 Q40,36 48,30', st(CH['dark'], 3) + ' opacity=".6"')
        bd = 'M56,108 Q50,80 62,64 Q80,52 98,64 Q110,80 104,108 Z'
        o += d.shaded(f'<path d="{bd}" {{a}}/>', CH['fur'], CH['sh'], CH['line'], dx=-4, dy=-4, w=3.2)
        o += path('M70,106 Q66,84 80,72 Q98,80 96,106 Z', f'fill="{CH["belly"]}"')
        o += path('M62,96 Q58,80 66,68', st(CH['stripe'], 3.6)) + path('M66,98 Q63,84 70,72', st(CH['cream'], 2.6))
        for x in (64, 96):
            o += ell(x, 110, 10, 5.5, fl(CH['sh'], CH['line'], 2.4))
        o += ell(66, 24, 6.5, 7, fl(CH['fur'], CH['line'], 2.6)) + ell(66, 25, 3, 3.6, f'fill="{CH["ear"]}"')
        hd = 'M60,44 Q60,22 82,20 Q102,20 106,38 Q110,46 108,52 Z'
        hd = 'M58,46 Q56,24 80,20 Q100,18 106,34 Q112,44 108,54 Q100,64 82,64 Q62,62 58,46 Z'
        o += d.shaded(f'<path d="{hd}" {{a}}/>', CH['fur'], CH['sh'], CH['line'], dx=-4, dy=-4, w=3.2)
        # puffed cheeks: two round pouches bulging past the head outline
        # puffed cheeks: two round fur pouches bulging past the jaw line, cream underneath
        for (cx, cy, r, a0, a1) in ((104, 52, 11, -50, 130), (74, 56, 14, 50, 230)):
            cid = d.clip(f'<circle cx="{cx}" cy="{cy}" r="{r}"/>')
            o += circ(cx, cy, r, f'fill="{CH["fur"]}"')
            o += (f'<g clip-path="url(#{cid})">' + ell(cx, cy + r * 0.55, r * 0.9, r * 0.6, f'fill="{CH["belly"]}"') +
                  ell(cx - r * 0.3, cy - r * 0.45, r * 0.32, r * 0.16, 'fill="#FFFFFF" opacity=".3"') + '</g>')
            x0, y0 = cx + r * math.cos(math.radians(a0)), cy + r * math.sin(math.radians(a0))
            x1, y1 = cx + r * math.cos(math.radians(a1)), cy + r * math.sin(math.radians(a1))
            o += path(f'M{f(x0)},{f(y0)} A{r},{r} 0 0 1 {f(x1)},{f(y1)}', st(CH['line'], 3))
        o += ell(72, 56, 6.5, 3.8, 'fill="#F2A99A" opacity=".9"') + ell(106, 52, 4.4, 2.8, 'fill="#F2A99A" opacity=".8"')
        o += path('M64,30 Q80,26 104,32', st(CH['stripe'], 2.6) + ' opacity=".8"')
        o += chip_eye(90, 32, 4.8)
        o += circ(110, 40, 3.4, f'fill="{CH["nose"]}"')
        o += path('M88,58 Q92,62 96,57', st(CH['line'], 2.2))
        o += acorn(84, 80, 11)
        for x in (74, 94):   # little paws holding it
            o += ell(x, 82, 5, 4.4, fl(CH['fur'], CH['line'], 2.2))
    return svg(160, 120, o, ''.join(d.defs))


# ======================================================================= BLUEBIRD (faces LEFT)
BB = {'back': '#6F92C4', 'sh': '#5677A8', 'line': '#3E4F72', 'chest': '#E7A27A', 'chestSh': '#CF8A63',
      'belly': '#F6EEE0', 'wing': '#5F84BA', 'wingSh': '#4D6E9E', 'bar': '#A9C2E2',
      'beak': '#4A4450', 'beakD': '#2F2A36', 'leg': '#8C7F86'}


def bluebird(sing=False):
    d = Doc('b')
    o = ''
    o += d.shaded('<path d="M84,62 L110,44 C115,48 114,54 110,58 L92,74 Z" {a}/>', BB['wing'], BB['wingSh'], BB['line'],
                  dx=-3, dy=-3, w=3.2)
    for x in (54, 66):
        o += path(f'M{x},84 L{x},94', st(BB['leg'], 3.2))
        o += path(f'M{x - 6},95 L{x + 4},95 M{x},95 L{x - 3},91', st(BB['leg'], 3))
    o += d.shaded('<ellipse cx="64" cy="64" rx="30" ry="25" {a}/>', BB['back'], BB['sh'], BB['line'], dx=-5, dy=-5, w=3.6)
    o += path('M38,66 C42,88 72,94 88,80 C78,88 52,86 38,66 Z', f'fill="{BB["chestSh"]}"')
    o += ell(54, 70, 19, 15, f'fill="{BB["chest"]}"')
    o += ell(62, 82, 14, 7, f'fill="{BB["belly"]}"')
    h = ''
    hc = '<circle cx="44" cy="44" r="20" {a}/>'
    cid = d.clip(hc.format(a=''))
    h += hc.format(a=f'fill="{BB["sh"]}"')
    h += (f'<g clip-path="url(#{cid})"><circle cx="40" cy="40" r="20" fill="{BB["back"]}"/>'
          f'<path d="M22,54 C28,66 46,68 60,58 L60,72 L18,72 Z" fill="{BB["chest"]}"/>'
          f'<ellipse cx="36" cy="30" rx="7" ry="3.6" fill="#FFFFFF" opacity=".35" transform="rotate(-30 36 30)"/></g>')
    h += hc.format(a=f'fill="none" stroke="{BB["line"]}" stroke-width="3.6"')
    if sing:
        h += path('M27,40 L13,34 L28,46 Z', fl(BB['beak'], BB['beakD'], 2.2))
        h += path('M28,48 L14,52 L27,52 Z', fl(BB['beak'], BB['beakD'], 2.2))
        h += path('M27,44 L18,44 L28,49 Z', 'fill="#B5615A"')
        h += path('M35,40 Q40,35 45,40', st(P['pupil'], 2.8))
    else:
        h += path('M27,42 L15,46 L27,50 Z', fl(BB['beak'], BB['beakD'], 2.2))
        h += circ(30 + 7, 41, 6.6, 'fill="#FFFFFF" opacity=".55"')          # pale eye ring
        h += circ(37, 41, 5, f'fill="{P["pupil"]}"') + circ(35.6, 39.4, 1.9, 'fill="#FFFFFF"') + circ(39, 43, 0.8, 'fill="#FFFFFF"')
    h += ell(41, 53, 4.4, 2.8, 'fill="#F2A99A" opacity=".85"')
    if sing:
        h = f'<g transform="rotate(14 54 58)">{h}</g>'
    o += h
    o += d.shaded('<path d="M58,60 C66,50 86,52 92,62 C94,72 84,82 70,80 C62,78 56,70 58,60 Z" {a}/>', BB['wing'], BB['wingSh'],
                  BB['line'], dx=-3, dy=-3, w=3.2)
    o += path('M66,66 C72,70 80,70 86,66 M68,73 C74,76 80,76 84,73', st(BB['bar'], 2.6))
    if sing:
        o += path('M8,24 Q2,32 6,42 M16,14 Q6,26 10,38', st(BB['line'], 2.6) + ' opacity=".75"')
    return svg(120, 100, o, ''.join(d.defs))


# ======================================================================= ICON
def pine(x, y, h, col, colD):
    w = h * 0.42
    o = rect(x - h * 0.04, y - h * 0.12, h * 0.08, h * 0.14, 2, f'fill="{colD}"')
    for k in range(3):
        top = y - h + k * h * 0.28
        bw = w * (0.55 + k * 0.25)
        o += path(f'M{f(x)},{f(top)} L{f(x + bw)},{f(top + h * 0.42)} Q{f(x)},{f(top + h * 0.48)} {f(x - bw)},{f(top + h * 0.42)} Z',
                  f'fill="{col}" stroke="{colD}" stroke-width="2.4" stroke-linejoin="round"')
    return o


def icon():
    d = Doc('i')
    sky = d.uid('s')
    d.defs.append(f'<linearGradient id="{sky}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8FD0F4"/>'
                  f'<stop offset="1" stop-color="#E6F6EC"/></linearGradient>')
    o = rect(0, 0, 512, 512, 0, f'fill="url(#{sky})"')
    o += circ(420, 88, 40, 'fill="#FFF1B8" opacity=".55"') + circ(420, 88, 28, fl('#FFE58A', '#F2C65A', 4))
    # mountains
    o += path('M-20,300 L90,150 L150,210 L250,96 L360,230 L420,170 L540,300 Z', fl('#A9B8CF', '#8798B4', 4))
    o += path('M250,96 L284,138 L266,134 L252,148 L236,130 L220,134 Z', 'fill="#F7FAFF"')
    o += path('M90,150 L114,182 L100,178 L88,190 L76,174 Z', 'fill="#F7FAFF"')
    o += path('M-20,330 Q120,250 260,300 Q400,250 540,320 L540,400 L-20,400 Z', fl('#9DBB7A', '#7A9A5C', 4))
    for (x, y, h) in ((40, 330, 120), (92, 320, 90), (330, 300, 100), (380, 312, 120), (470, 318, 110)):
        o += pine(x, y, h, '#5E8F5A', '#3F6B45')
    # meadow
    o += path('M-20,380 Q256,330 540,370 L540,540 L-20,540 Z', fl('#8FBF6A', '#6E9C52', 4))
    o += grass_tuft(60, 470, 10) + grass_tuft(240, 490, 9) + grass_tuft(470, 492, 10)
    o += daisy(200, 470, 7) + daisy(30, 420, 6)
    # burrow + mole (right)
    cx, rim, w = 384, 380, 170
    o += burrow_back(cx, rim, w)
    o += mole(d, cx, rim - 14, 54, face='happy')
    o += mole_paws(cx, rim + 4, 54)
    o += burrow_front(d, cx, rim, w, 84)
    for (x, y, s) in ((cx - 80, rim - 120, 14), (cx + 76, rim - 110, 11), (cx + 10, rim - 160, 9)):
        o += star4(x, y, s, fill='#FFF6C8', line='#E2B44A', w=2.4)
    # Nunu (big, left)
    sc = 1.34
    tx, ty = 172 - 150 * sc, 488 - 292 * sc
    kd = Doc('ik')
    kb, _, _ = nunu(kd, 'icon')
    d.defs.extend(kd.defs)
    o += ell(172, 488, 110, 10, 'fill="#3F6B45" opacity=".25"')
    o += f'<g transform="translate({f(tx)},{f(ty)}) scale({sc})">{kb}</g>'
    return svg(512, 512, o, ''.join(d.defs))


def main():
    tbl = write_nunu()
    write('characters/chipmunk.svg', chipmunk(False))
    write('characters/chipmunk_cheeks.svg', chipmunk(True))
    write('characters/bluebird.svg', bluebird(False))
    write('characters/bluebird_sing.svg', bluebird(True))
    write('icon.svg', icon())
    chars = os.path.join(OUT, 'characters')
    for fn in sorted(os.listdir(chars)):   # retired surprise animals from the forks
        if fn.split('_')[0].split('.')[0] in ('seal', 'puffin', 'lamb', 'bird', 'hedgehog', 'sparrow'):
            os.remove(os.path.join(chars, fn))
    for k, v in tbl.items():
        print(f'{k:10s} {v}')


if __name__ == '__main__':
    main()
