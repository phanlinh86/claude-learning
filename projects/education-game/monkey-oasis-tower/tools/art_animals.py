#!/usr/bin/env python3
"""Mimo's Farm Tower - FARM-ANIMAL stickers for the wooden crates (character artist B, DESIGN 3 / 4.2).

Writes game/assets/default/items/animal_<name>.svg for name in
cow, pig, sheep, duck, hen, horse, goat, cat  (8 files) and removes any other animal_*.svg left over from the
reef game (fish, crab, ...).

Each sticker is a friendly, ORIGINAL flat-cartoon farm-animal face / bust with a thick white die-cut sticker
border and a faint warm drop shadow, big dark eyes with white catch-lights and rosy cheeks.  Every animal reads
by SILHOUETTE alone at 60 px (checked in the grey-scale row of docs/art/animals_sheet.png):
  cow    wide head, side ears, two cream horns, big pink muzzle, cocoa patches   (cream-white)
  pig    round head, floppy ears folding forward, big oval snout                (soft shell pink)
  sheep  fluffy wool cloud around a small cocoa face, side ears                 (cream wool)
  duck   round head with a curl on top, wide flat bill                          (pale butter)
  hen    comb of three bumps, small beak, wattle, feather ruff                  (honey brown)
  horse  long face, upright pointed ears, dark mane + forelock, white blaze      (bay brown)
  goat   swept-back horns, droopy side ears, little pointed beard               (soft grey-beige)
  cat    pointy ears, wide cheeks, white muzzle, whiskers, forehead stripes      (lavender grey)
Main colours are soft tints, never a pure answer colour (DESIGN 3 palette).

viewBox 0 0 128 128 (width/height = viewBox). Built from simple primitives:
  * each part = outline (stroke UNDER the fill -> one merged outline per part) in a darker tone of the fill +
    one-step cel shade (base shifted up-left, clipped) + one soft highlight upper-left;
  * thin bendy parts (horns, mane) are filled 'ribbons' (offset polygons) so they merge too.
No <text>, fonts, scripts, filters or external refs.

Usage: python3 tools/art_animals.py
"""
import math
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'game', 'assets', 'default', 'items')

OUTLINE = 2.6         # visible outline width (px at 128; reads at 60 px)
STICKER = 7           # sticker reach beyond the shapes' geometry
EYE = '#2F2A2A'
CHEEK = '#F58C8C'
SHADOW = '#5A4630'    # warm wood-brown drop shadow (sits on a crate label)
MOUTH = '#5A2E2A'


def f(v):
    s = ('%.2f' % v).rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def hexrgb(h):
    h = h.lstrip('#')
    return [int(h[i:i + 2], 16) for i in (0, 2, 4)]


def mix(a, b, t):
    ca, cb = hexrgb(a), hexrgb(b)
    return '#%02X%02X%02X' % tuple(round(ca[i] + (cb[i] - ca[i]) * t) for i in range(3))


# ---------- shapes: strings with an {A} slot for paint attributes ----------
def E(cx, cy, rx, ry, rot=0):
    tr = ' transform="rotate(%s %s %s)"' % (f(rot), f(cx), f(cy)) if rot else ''
    return '<ellipse cx="%s" cy="%s" rx="%s" ry="%s"%s {A}/>' % (f(cx), f(cy), f(rx), f(ry), tr)


def C(cx, cy, r):
    return '<circle cx="%s" cy="%s" r="%s" {A}/>' % (f(cx), f(cy), f(r))


def P(d):
    return '<path d="%s" {A}/>' % ' '.join(d.split())


def paint(shape, attrs=''):
    return shape.replace(' {A}', (' ' + attrs) if attrs else '')


def ribbon(pts, cap=True):
    """Filled tapering ribbon along pts = [(x, y, width), ...]; round end caps. Returns a list of shapes."""
    L, R = [], []
    n = len(pts)
    for i, (x, y, w) in enumerate(pts):
        xa, ya = pts[max(0, i - 1)][:2]
        xb, yb = pts[min(n - 1, i + 1)][:2]
        dx, dy = xb - xa, yb - ya
        d = math.hypot(dx, dy) or 1
        nx, ny = -dy / d, dx / d
        L.append((x + nx * w / 2, y + ny * w / 2))
        R.append((x - nx * w / 2, y - ny * w / 2))
    poly = L + R[::-1]
    d = 'M' + ' L'.join('%s %s' % (f(a), f(b)) for a, b in poly) + ' Z'
    out = [P(d)]
    if cap:
        out.append(C(pts[0][0], pts[0][1], pts[0][2] / 2))
        out.append(C(pts[-1][0], pts[-1][1], pts[-1][2] / 2))
    return out


def wave_pts(x0, y0, x1, y1, w0, w1, amp, waves, n=18, phase=0.0):
    out = []
    dx, dy = x1 - x0, y1 - y0
    d = math.hypot(dx, dy) or 1
    nx, ny = -dy / d, dx / d
    for i in range(n + 1):
        t = i / n
        s = amp * math.sin(t * waves * 2 * math.pi + phase) * (0.4 + 0.6 * t)
        out.append((x0 + dx * t + nx * s, y0 + dy * t + ny * s, w0 + (w1 - w0) * t))
    return out


class Part:
    """A filled part (one or more shapes merged under one outline)."""

    def __init__(self, shapes, base, line, shade=None, details=(), hl=None, over=(), sticker=True, cel=True):
        self.shapes = shapes if isinstance(shapes, (list, tuple)) else [shapes]
        self.base, self.line = base, line
        self.shade = shade or mix(base, line, 0.3)
        self.details = list(details)   # svg drawn clipped to the part (patterns, belly)
        self.hl = hl                   # (cx, cy, rx, ry[, rot]) soft highlight, clipped
        self.over = list(over)         # svg drawn after the part, unclipped (eyes, mouth ...)
        self.sticker = sticker
        self.cel = cel


def render_part(p, uid):
    out = []
    cid = 'c%d' % uid
    out.append('<clipPath id="%s">%s</clipPath>' % (cid, ''.join(paint(s) for s in p.shapes)))
    out.append('<g fill="%s" stroke="%s" stroke-width="%s" stroke-linejoin="round">%s</g>'
               % (p.line, p.line, f(2 * OUTLINE), ''.join(paint(s) for s in p.shapes)))
    if p.cel:
        out.append('<g fill="%s">%s</g>' % (p.shade, ''.join(paint(s) for s in p.shapes)))
    inner = ['<g fill="%s"%s>%s</g>' % (p.base, ' transform="translate(-2.4 -2.8)"' if p.cel else '',
                                        ''.join(paint(s) for s in p.shapes))]
    inner.extend(p.details)
    if p.hl:
        cx, cy, rx, ry = p.hl[:4]
        rot = p.hl[4] if len(p.hl) > 4 else -25
        inner.append(paint(E(cx, cy, rx, ry, rot), 'fill="#FFFFFF" opacity=".34"'))
    out.append('<g clip-path="url(#%s)">%s</g>' % (cid, ''.join(inner)))
    out.extend(p.over)
    return '\n'.join(out)


def build(parts):
    sil = ''.join(paint(sh) for p in parts if p.sticker for sh in p.shapes)
    body = '\n'.join(render_part(p, i) for i, p in enumerate(parts))
    return ('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" '
            'width="128" height="128" viewBox="0 0 128 128">\n'
            '<defs><g id="sil">%s</g></defs>\n'
            '<use href="#sil" xlink:href="#sil" transform="translate(0 2.5)" fill="%s" stroke="%s" '
            'stroke-width="%d" stroke-linejoin="round" opacity=".22"/>\n'
            '<use href="#sil" xlink:href="#sil" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="%d" '
            'stroke-linejoin="round"/>\n%s\n</svg>\n' % (sil, SHADOW, SHADOW, 2 * STICKER, 2 * STICKER, body))


# ---------- paint helpers ----------
def stroke_path(d, col, w, op=1):
    return paint(P(d), 'fill="none" stroke="%s" stroke-width="%s" stroke-linecap="round" stroke-linejoin="round"%s'
                 % (col, f(w), (' opacity="%s"' % f(op)) if op != 1 else ''))


def fill_path(d, col, op=1):
    return paint(P(d), 'fill="%s"%s' % (col, (' opacity="%s"' % f(op)) if op != 1 else ''))


def fill(shape, col, op=1):
    return paint(shape, 'fill="%s"%s' % (col, (' opacity="%s"' % f(op)) if op != 1 else ''))


def eye(cx, cy, s=1.0):
    return (fill(E(cx, cy, 5.0 * s, 5.8 * s), EYE) +
            fill(C(cx - 1.6 * s, cy - 2.1 * s, 2.0 * s), '#FFFFFF') +
            fill(C(cx + 1.7 * s, cy + 2.2 * s, 0.9 * s), '#FFFFFF'))


def cheek(x, y, r=5.0):
    return fill(E(x, y, r, r * .62), CHEEK, .8)


def smile(x1, y1, x2, y2, depth, col=MOUTH, w=2.3):
    mx = (x1 + x2) / 2
    return stroke_path('M%s %s Q%s %s %s %s' % (f(x1), f(y1), f(mx), f((y1 + y2) / 2 + depth), f(x2), f(y2)), col, w)


# =====================================================================================
# Faces centred near (64, 64); outer silhouette inside ~8..120 so the sticker border fits.

def pth(sx, cmds):
    """Path from [('M', x, y), ('C', x1, y1, x2, y2, x, y), ('L', x, y), ('Q', ...), ('Z',)] given for the LEFT
    side; sx = 1 mirrors it to the right side."""
    out = []
    for c in cmds:
        op, nums = c[0], list(c[1:])
        for i in range(0, len(nums), 2):
            if sx > 0:
                nums[i] = 128 - nums[i]
        out.append(op + ' '.join(f(v) for v in nums))
    return P(' '.join(out))


def eye_sclera(cx, cy, s=1.0, col='#FFFFFF'):
    return fill(E(cx, cy, 6.6 * s, 7.4 * s), col) + eye(cx, cy + 0.4 * s, s)


def nostril(x, y, col, rx=2.6, ry=3.6, rot=0):
    return fill(E(x, y, rx, ry, rot), col)


def cow():
    W, WL = '#F8F3EA', '#8E7B68'
    SPOT = '#6E574A'
    HORN, HORNL = '#F3E2BC', '#A88B57'
    MZ, MZL = '#F5C2B8', '#B9706A'
    INNER = '#F4B9B4'
    horns = [Part(ribbon([(x0, 40, 8.5), (x0 + sx * 6, 28, 7.5), (x0 + sx * 13, 19, 6), (x0 + sx * 17, 17, 4.6)]),
                  HORN, HORNL, cel=False, hl=(x0 + sx * 6, 27, 2, 5, 20 * sx)) for x0, sx in ((44, -1), (84, 1))]
    ears = [Part(E(64 + sx * 43, 52, 16, 8.5, -sx * 18), W, WL, cel=False,
                 details=[fill(E(64 + sx * 44, 53, 10, 4.6, -sx * 18), INNER)]) for sx in (-1, 1)]
    tuft = Part([C(56, 31, 7), C(64, 27, 8), C(72, 31, 7)], SPOT, mix(SPOT, '#000000', .25), cel=False)
    head = Part(P('M30 58 C30 38 44 30 64 30 C84 30 98 38 98 58 C98 74 92 84 64 86 C36 84 30 74 30 58 Z'),
                W, WL, hl=(44, 42, 10, 5, -20),
                details=[fill_path('M30 44 C36 34 46 32 54 36 C58 44 56 56 46 62 C38 64 32 60 30 54 Z', SPOT),
                         fill_path('M84 34 C92 36 98 44 98 52 C92 54 84 50 82 44 C81 40 82 36 84 34 Z', SPOT)],
                over=[eye_sclera(47, 56, 1.3), eye(81, 56, 1.3)])
    muzzle = Part(E(64, 89, 29, 19), MZ, MZL, hl=(52, 80, 8, 3.5, -10),
                  over=[nostril(53, 86, mix(MZL, MZ, .2), 3, 4.4, 15), nostril(75, 86, mix(MZL, MZ, .2), 3, 4.4, -15),
                        smile(56, 98, 72, 98, 4.5), cheek(36, 76, 5.4), cheek(92, 76, 5.4)])
    return ears + horns + [tuft, head, muzzle]


def pig():
    B, BL = '#F7B9C4', '#B8687A'
    SN, SNL = '#FBD3DB', '#B8687A'
    INNER = '#EE97A9'
    ears_back = [Part(pth(sx, [('M', 34, 50), ('C', 26, 36, 18, 22, 14, 14), ('C', 28, 14, 46, 22, 56, 34), ('Z',)]),
                      B, BL, cel=False, details=[fill(pth(sx, [('M', 32, 44), ('C', 26, 34, 22, 26, 19, 20),
                                                                ('C', 30, 22, 40, 28, 48, 36), ('Z',)]), INNER),
                                                  stroke_path(pth(sx, [('M', 17, 25), ('Q', 26, 26, 30, 21)]).split('"')[1],
                                                              BL, 2, .8)])
                 for sx in (-1, 1)]
    head = Part(E(64, 70, 42, 36), B, BL, hl=(42, 50, 12, 6, -25),
                over=[eye(46, 60, 1.35), eye(82, 60, 1.35), cheek(32, 80, 5.6), cheek(96, 80, 5.6)])
    snout = Part(E(64, 80, 19, 13.5), SN, SNL, hl=(56, 74, 6, 2.6, -10),
                 over=[nostril(57, 80, '#A85467', 2.8, 4.4), nostril(71, 80, '#A85467', 2.8, 4.4),
                       smile(57, 98, 71, 98, 4.2)])
    return ears_back + [head, snout]


def sheep():
    WOOL, WOOLL = '#FBF7EE', '#A8987E'
    FACE, FACEL = '#A3826F', '#5E4436'
    MZ = '#C8A795'
    ears = [Part(E(64 + sx * 36, 70, 15, 7, sx * 22), FACE, FACEL, cel=False,
                 details=[fill(E(64 + sx * 37, 71, 9, 3.4, sx * 22), '#E7A9A2')]) for sx in (-1, 1)]
    ring = []
    for i in range(12):
        a = math.radians(-90 + i * 30)
        ring.append(C(64 + 34 * math.cos(a), 62 + 32 * math.sin(a), 15 if i % 2 else 16.5))
    wool = Part(ring + [C(64, 62, 32)], WOOL, WOOLL, hl=(44, 34, 12, 6, -25),
                details=[stroke_path('M40 36 q4 -4 8 0 M84 34 q4 -4 8 0 M28 62 q3 -4 7 -1 M94 64 q3 -4 7 -1 '
                                     'M38 92 q4 -3 8 0 M82 92 q4 -3 8 0', mix(WOOL, WOOLL, .45), 1.8)])
    face = Part(P('M44 64 C44 50 52 44 64 44 C76 44 84 50 84 64 C84 82 76 98 64 98 C52 98 44 82 44 64 Z'),
                FACE, FACEL, hl=(54, 56, 5, 3, -20),
                details=[fill(E(64, 90, 13, 9), MZ)],
                over=[eye_sclera(55, 68, 1.12), eye_sclera(73, 68, 1.12),
                      fill_path('M60 84 L68 84 C68 88 64 90 64 90 C64 90 60 88 60 84 Z', '#5E3A36'),
                      smile(58, 93, 70, 93, 3.2, '#4A2E28', 2), cheek(49, 82, 3.6), cheek(79, 82, 3.6)])
    fringe = Part([C(52, 48, 9.5), C(64, 44, 11), C(76, 48, 9.5)], WOOL, WOOLL, sticker=False,
                  hl=(58, 40, 4, 2.4, -20))
    return ears + [wool, face, fringe]


def duck():
    B, BL = '#FCE7A2', '#BE9A43'
    BILL, BILLL = '#F6A85C', '#B8692C'
    chest = Part([E(64, 100, 28, 16), E(40, 98, 10, 7, 30), E(88, 98, 10, 7, -30)], B, BL, cel=False)
    tuft = Part([E(58, 27, 4, 9, -25), E(65, 24, 4.4, 10, 0), E(72, 27, 4, 9, 25)], B, BL, cel=False)
    head = Part(C(64, 62, 34), B, BL, hl=(46, 42, 11, 6, -25),
                over=[eye(49, 56, 1.4), eye(79, 56, 1.4), cheek(36, 74, 5.4), cheek(92, 74, 5.4)])
    bill = Part(P('M38 82 C38 72 50 74 64 74 C78 74 90 72 90 82 C90 92 78 96 64 95 C50 96 38 92 38 82 Z'),
                BILL, BILLL, hl=(52, 78, 9, 2.4, -6),
                details=[stroke_path('M44 85 Q64 90 84 85', BILLL, 2.2, .85)],
                over=[nostril(57, 79, BILLL, 1.6, 1.2), nostril(71, 79, BILLL, 1.6, 1.2)])
    return [chest, tuft, head, bill]


def hen():
    B, BL = '#E8B67C', '#9C6634'
    BELLY = '#F6DDB6'
    COMB, COMBL = '#E46F6F', '#A13E46'
    BEAK, BEAKL = '#F6C651', '#B5822A'
    comb = Part([C(52, 30, 8.5), C(64, 22, 10), C(76, 30, 8.5)], COMB, COMBL, hl=(60, 17, 3, 2, -20))
    ruff = Part([C(64 + 30 * math.cos(math.radians(a)), 96 + 14 * math.sin(math.radians(a)), 10)
                 for a in (150, 120, 90, 60, 30)], B, BL, cel=False,
                details=[stroke_path('M38 102 q5 4 10 0 M58 108 q6 4 12 0 M80 102 q5 4 10 0', mix(B, BL, .45), 1.8)])
    head = Part(P('M30 66 C30 44 44 32 64 32 C84 32 98 44 98 66 C98 86 84 98 64 98 C44 98 30 86 30 66 Z'),
                B, BL, hl=(44, 46, 10, 5, -25),
                details=[fill(E(64, 92, 24, 10), BELLY, .8)],
                over=[eye(49, 60, 1.35), eye(79, 60, 1.35), cheek(38, 76, 5), cheek(90, 76, 5)])
    wattle = Part([E(60, 86, 4.4, 6), E(68, 86, 4.4, 6)], COMB, COMBL, cel=False, sticker=False)
    beak = Part(P('M54 70 C58 66 70 66 74 70 C72 76 68 80 64 82 C60 80 56 76 54 70 Z'), BEAK, BEAKL, cel=False,
                over=[stroke_path('M56 72 Q64 75 72 72', BEAKL, 1.4, .8)])
    return [comb, ruff, head, wattle, beak]


def horse():
    B, BL = '#C08A5E', '#6E4428'
    MZ = '#E4BE98'
    MANE, MANEL = '#5A3E2E', '#2E2018'
    BLAZE = '#FBF4E8'
    ears = [Part(pth(sx, [('M', 42, 38), ('C', 38, 26, 38, 16, 42, 8), ('C', 50, 14, 56, 24, 56, 34), ('Z',)]),
                 B, BL, cel=False, details=[fill(pth(sx, [('M', 45, 34), ('C', 43, 26, 43, 20, 45, 15),
                                                          ('C', 50, 20, 52, 26, 52, 32), ('Z',)]), '#E8A9A0')])
            for sx in (-1, 1)]
    mane = Part(ribbon([(86, 30, 14), (96, 46, 15), (101, 66, 13), (102, 86, 10), (98, 100, 7)]), MANE, MANEL,
                cel=False, details=[stroke_path('M90 40 Q98 56 100 74', mix(MANE, '#FFFFFF', .2), 2, .8)])
    head = Part(P('M40 52 C40 34 50 26 64 26 C78 26 88 34 88 52 C88 66 86 76 84 84 L44 84 C42 76 40 66 40 52 Z'),
                B, BL, hl=(50, 38, 6, 4, -20),
                details=[fill_path('M60 30 C62 28 66 28 68 30 L68 72 C68 76 60 76 60 72 Z', BLAZE)],
                over=[eye(51, 56, 1.3), eye(77, 56, 1.3)])
    muzzle = Part(P('M42 86 C42 76 50 72 64 72 C78 72 86 76 86 86 C86 100 78 110 64 110 C50 110 42 100 42 86 Z'),
                  MZ, mix(MZ, BL, .65), hl=(52, 80, 6, 2.6, -10),
                  over=[nostril(55, 88, '#7A4E36', 2.8, 4, 20), nostril(73, 88, '#7A4E36', 2.8, 4, -20),
                        smile(57, 100, 71, 100, 3.6), cheek(42, 74, 4.6), cheek(86, 74, 4.6)])
    forelock = Part([E(56, 30, 8, 6, -30), E(66, 26, 8, 7, 10), E(73, 32, 6, 5, 40)], MANE, MANEL, cel=False,
                    sticker=False)
    return ears + [mane, head, muzzle, forelock]


def goat():
    B, BL = '#E4DDCF', '#857A66'
    HORN, HORNL = '#B8A27E', '#6E5C3E'
    BEARD = '#F7F2E8'
    horns = [Part(ribbon([(64 + sx * 12, 36, 8), (64 + sx * 15, 24, 7), (64 + sx * 22, 14, 5.4), (64 + sx * 30, 12, 3.8)]),
                  HORN, HORNL, cel=False,
                  details=[stroke_path('M%s 30 l%s -1 M%s 22 l%s -2' % (f(64 + sx * 10), f(sx * 8), f(64 + sx * 14), f(sx * 7)),
                                       HORNL, 1.4, .7)]) for sx in (-1, 1)]
    ears = [Part(E(64 + sx * 38, 58, 17, 7, -sx * 28 * -1), B, BL, cel=False,
                 details=[fill(E(64 + sx * 39, 59, 10, 3.2, sx * 28), '#E6B8AE')]) for sx in (-1, 1)]
    beard = Part(P('M54 92 C54 104 60 114 64 122 C68 114 74 104 74 92 Z'), BEARD, mix(BL, BEARD, .2), cel=False,
                 details=[stroke_path('M62 98 L63 112 M67 98 L65.5 110', mix(BEARD, BL, .35), 1.4)])
    head = Part(P('M38 54 C38 38 50 32 64 32 C78 32 90 38 90 54 C90 66 84 76 80 86 C76 98 70 100 64 100 '
                  'C58 100 52 98 48 86 C44 76 38 66 38 54 Z'), B, BL, hl=(48, 42, 8, 4, -25),
                details=[fill(E(64, 90, 13, 10), mix(B, '#FFFFFF', .45))],
                over=[eye(51, 58, 1.3), eye(77, 58, 1.3),
                      fill_path('M60 84 L68 84 C68 88 64 90 64 90 C64 90 60 88 60 84 Z', '#8E5A52'),
                      smile(59, 94, 69, 94, 2.6), cheek(44, 72, 4.6), cheek(84, 72, 4.6)])
    return horns + ears + [beard, head]


def cat():
    B, BL = '#ABA6BB', '#625C76'
    WHITE = '#FBF8F4'
    INNER = '#F2B3BE'
    WH = '#4E4860'
    ears = [Part(pth(sx, [('M', 30, 56), ('L', 28, 14), ('C', 40, 18, 52, 28, 60, 38), ('Z',)]), B, BL, cel=False,
                 details=[fill(pth(sx, [('M', 34, 48), ('L', 33, 23), ('C', 41, 26, 48, 32, 53, 38), ('Z',)]), INNER)])
            for sx in (-1, 1)]
    whisk = []
    for sx in (-1, 1):
        for dy, ang in ((-3, -10), (3, 2), (9, 14)):
            x0, y0 = 64 + sx * 16, 84 + dy * 0.6
            x1 = 64 + sx * 47
            y1 = y0 + math.tan(math.radians(ang)) * 36
            whisk.append(stroke_path('M%s %s Q%s %s %s %s' % (f(x0), f(y0), f((x0 + x1) / 2), f(y0 + (y1 - y0) * 0.3 - 2),
                                                              f(x1), f(y1)), WH, 1.8))
    head = Part(P('M24 70 C24 46 42 34 64 34 C86 34 104 46 104 70 C104 92 86 104 64 104 C42 104 24 92 24 70 Z'),
                B, BL, hl=(40, 48, 10, 5, -25),
                details=[stroke_path('M58 38 L60 48 M64 37 L64 49 M70 38 L68 48', mix(B, BL, .55), 2.6),
                         fill_path('M64 76 C56 72 44 74 42 84 C42 94 52 98 64 96 C76 98 86 94 86 84 C84 74 72 72 64 76 Z',
                                   WHITE)],
                over=[eye(49, 66, 1.5), eye(79, 66, 1.5), cheek(38, 84, 4.6), cheek(90, 84, 4.6),
                      fill_path('M59 78 L69 78 C69 82 64 85 64 85 C64 85 59 82 59 78 Z', '#E98A9C'),
                      stroke_path('M64 85 L64 88 M57 88 Q60.5 92 64 88 Q67.5 92 71 88', MOUTH, 2)] + whisk)
    return ears + [head]


ANIMALS = {'cow': cow, 'pig': pig, 'sheep': sheep, 'duck': duck, 'hen': hen,
           'horse': horse, 'goat': goat, 'cat': cat}


def main():
    os.makedirs(OUT, exist_ok=True)
    keep = ['animal_%s.svg' % n for n in ANIMALS]
    for fn_ in os.listdir(OUT):
        if fn_.startswith('animal_') and fn_.endswith('.svg') and fn_ not in keep:
            os.remove(os.path.join(OUT, fn_))
    for name, fn in ANIMALS.items():
        with open(os.path.join(OUT, 'animal_%s.svg' % name), 'w') as fh:
            fh.write(build(fn()))
    print('wrote %d stickers to %s' % (len(ANIMALS), OUT))


if __name__ == '__main__':
    main()
