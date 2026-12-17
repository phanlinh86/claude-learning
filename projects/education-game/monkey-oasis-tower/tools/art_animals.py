#!/usr/bin/env python3
"""Mimo's Oasis Tower - OASIS-ANIMAL stickers for the sandstone blocks (character artist B, DESIGN 3 / 4.2).

Writes game/assets/default/items/animal_<name>.svg for name in
camel, donkey, owl, goat, frog, duck, fox, tortoise  (8 files) and removes any other animal_*.svg left over from the
farm game (cow, pig, sheep, hen, horse, cat).

Each sticker is a friendly, ORIGINAL flat-cartoon animal face / bust with a thick white die-cut sticker border and a
faint warm drop shadow, big dark eyes with white catch-lights and rosy cheeks.  Every animal reads by SILHOUETTE alone
at 60 px (checked in the grey-scale row of docs/art/animals_sheet.png):
  camel     long head, wide droopy split muzzle, small round side ears, fluffy top tuft, long lashes  (pale caramel)
  donkey    very long upright ears with dark tips, pale muzzle, short dark mane tuft             (soft grey)
  owl       round body with two ear tufts, huge eyes in pale facial discs, little hooked beak       (warm taupe)
  goat      swept-back horns, droopy side ears, little pointed beard                               (soft grey-beige)
  frog      wide flat head with two bulging eyes on top, big smile                                 (soft sage-mint)
  duck      round head with a curl on top, wide flat bill                                          (pale butter)
  fox       fennec fox: HUGE wide ears, small pointed face, white muzzle, tiny dark nose           (cream sand)
  tortoise  domed patterned shell behind a round friendly head                                     (olive tan / khaki)
Main colours are soft tints, never a pure answer colour (DESIGN 3 palette).

viewBox 0 0 128 128 (width/height = viewBox). Built from simple primitives:
  * each part = outline (stroke UNDER the fill -> one merged outline per part) in a darker tone of the fill +
    one-step cel shade (base shifted up-left, clipped) + one soft highlight upper-left;
  * thin bendy parts (horns) are filled 'ribbons' (offset polygons) so they merge too.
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
SHADOW = '#6A4A2A'    # warm sandstone-brown drop shadow (sits on a block panel)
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


def lash(x, y, sx, col='#3A2A22'):
    """three little eyelashes on the outer top of an eye at (x, y); sx = -1 left eye, 1 right eye."""
    return ''.join(stroke_path('M%s %s l%s %s' % (f(x + sx * dx), f(y + dy), f(sx * lx), f(ly)), col, 1.8)
                   for dx, dy, lx, ly in ((3.2, -6.2, 2.6, -3.4), (5.6, -4.4, 3.6, -2.2), (6.8, -1.6, 3.8, -0.6)))


def camel():
    B, BL = '#E2C08E', '#9A7144'
    MZ, MZL = '#F3DDB6', '#A47A4A'
    TUFT, TUFTL = '#C79A62', '#86603A'
    INNER = '#EBB5A2'
    BLANKET, BLANKETL = '#E4AFA6', '#A86E66'
    # the round hump + back peeking out behind the head (right) with a little woven blanket
    hump = Part(P('M60 116 C60 92 72 62 94 60 C112 58 120 80 120 98 C120 108 118 114 116 116 Z'), B, BL,
                hl=(96, 68, 8, 4, -20),
                details=[fill_path('M74 100 C80 88 96 84 120 90 L120 116 L70 116 Z', BLANKET),
                         stroke_path('M76 104 C84 94 100 92 120 96', BLANKETL, 2),
                         stroke_path('M74 110 C84 102 102 100 120 104', mix(BLANKET, '#FFFFFF', .5), 2)])
    ears = [Part(E(x, 32, 8, 5.5, r), B, BL, cel=False, details=[fill(E(x, 33, 4.4, 2.6, r), INNER)])
            for x, r in ((22, -30), (74, 30))]
    tuft = Part([C(40, 20, 7), C(48, 15, 8), C(56, 20, 7)], TUFT, TUFTL, cel=False, hl=(45, 12, 3.4, 2, -20))
    head = Part(P('M26 44 C26 26 36 18 48 18 C60 18 70 26 70 44 C70 54 68 60 66 66 L30 66 C28 60 26 54 26 44 Z'),
                B, BL, hl=(36, 30, 6, 3.4, -25),
                over=[eye(39, 44, 1.15), eye(58, 44, 1.15), lash(39, 44.5, -1), lash(58, 44.5, 1),
                      stroke_path('M32 37 Q39 33 45 36 M52 36 Q58 33 64 37', mix(B, BL, .6), 1.8)])
    # a long, soft, droopy muzzle
    muzzle = Part(P('M20 84 C20 66 32 58 48 58 C64 58 76 66 76 84 C76 100 64 108 48 108 C32 108 20 100 20 84 Z'),
                  MZ, MZL, hl=(34, 66, 8, 3, -10),
                  over=[nostril(37, 74, '#8A5E3A', 2.2, 3.6, -35), nostril(59, 74, '#8A5E3A', 2.2, 3.6, 35),
                        stroke_path('M48 84 L48 90', MZL, 2),
                        stroke_path('M37 90 Q42 98 48 90 Q54 98 59 90', MOUTH, 2.3),
                        cheek(24, 76, 5), cheek(72, 76, 5)])
    return [hump] + ears + [tuft, head, muzzle]


def donkey():
    B, BL = '#B4ADB2', '#625A64'
    MZ, MZL = '#ECE6DE', '#8A8088'
    INNER = '#EDC2C4'
    TIP = '#5C5360'
    ears = [Part(pth(sx, [('M', 44, 44), ('C', 34, 30, 28, 14, 30, 4), ('C', 42, 6, 52, 24, 56, 38), ('Z',)]), B, BL, cel=False,
                 details=[fill(pth(sx, [('M', 45, 38), ('C', 39, 28, 35, 18, 35, 10), ('C', 42, 14, 49, 26, 51, 36), ('Z',)]), INNER),
                          fill(pth(sx, [('M', 26, 0), ('L', 46, 0), ('C', 44, 10, 36, 14, 28, 12), ('Z',)]), TIP)])
            for sx in (-1, 1)]
    head = Part(P('M36 58 C36 40 48 32 64 32 C80 32 92 40 92 58 C92 68 90 74 88 82 L40 82 C38 74 36 68 36 58 Z'),
                B, BL, hl=(48, 42, 8, 4, -25),
                over=[eye(51, 58, 1.3), eye(77, 58, 1.3)])
    mane = Part([E(58, 34, 6, 7, -20), E(64, 30, 6, 8, 0), E(70, 34, 6, 7, 20)], TIP, mix(TIP, '#000000', .3), cel=False,
                sticker=False)
    muzzle = Part(P('M38 92 C38 78 48 72 64 72 C80 72 90 78 90 92 C90 106 80 114 64 114 C48 114 38 106 38 92 Z'),
                  MZ, MZL, hl=(50, 80, 8, 3, -10),
                  over=[nostril(54, 88, '#7A6E78', 2.8, 4, 20), nostril(74, 88, '#7A6E78', 2.8, 4, -20),
                        smile(55, 101, 73, 101, 4.4), cheek(38, 78, 5), cheek(90, 78, 5)])
    return ears + [head, muzzle, mane]


def owl():
    B, BL = '#C6A47E', '#7A5A3A'
    DISC, DISCL = '#F6E8CE', '#B4936A'
    BELLY = '#EAD3AE'
    BEAK, BEAKL = '#E9A75A', '#A8662A'
    IRIS = '#E9B95E'
    body = Part([P('M22 70 C22 40 30 22 38 14 C44 20 48 24 52 26 C58 24 70 24 76 26 C80 24 84 20 90 14 C98 22 106 40 106 70 '
                   'C106 98 88 118 64 118 C40 118 22 98 22 70 Z')], B, BL, hl=(36, 40, 8, 5, -25),
                details=[fill(E(64, 100, 24, 18), BELLY),
                         stroke_path('M54 96 l4 4 l4 -4 M66 96 l4 4 l4 -4 M60 106 l4 4 l4 -4', mix(BELLY, BL, .5), 1.8),
                         fill_path('M22 70 C26 86 34 100 44 108 C36 96 32 82 32 70 Z', mix(B, BL, .3))])
    face = []
    for sx in (-1, 1):
        cx = 64 + sx * 17
        face.append(Part(C(cx, 56, 16), DISC, DISCL, cel=False, sticker=False,
                         over=[fill(C(cx, 56, 10), IRIS),
                               paint(C(cx, 56, 10), 'fill="none" stroke="%s" stroke-width="1.6"' % mix(IRIS, BL, .6)),
                               eye(cx, 56.5, 1.25)]))
    beak = Part(P('M58 66 C60 63 68 63 70 66 C69 72 66 77 64 80 C62 77 59 72 58 66 Z'), BEAK, BEAKL, cel=False, sticker=False,
                over=[cheek(36, 76, 5), cheek(92, 76, 5)])
    beak.over.append(stroke_path('M36 34 Q47 27 58 34 M70 34 Q81 27 92 34', BL, 2.6))   # soft happy brows
    return [body] + face + [beak]


def frog():
    B, BL = '#A9D38E', '#557E45'
    BELLY = '#E8F2C8'
    INNER = '#F6F1E2'
    bumps = [Part(C(64 + sx * 24, 40, 18), B, BL, cel=False, hl=(64 + sx * 24 - 7, 30, 5, 3, -25),
                  over=[fill(C(64 + sx * 24, 41, 12.5), INNER), eye(64 + sx * 24, 42, 1.55)]) for sx in (-1, 1)]
    head = Part(P('M14 78 C14 58 34 48 64 48 C94 48 114 58 114 78 C114 98 94 110 64 110 C34 110 14 98 14 78 Z'),
                B, BL, hl=(30, 64, 9, 4, -20),
                details=[fill(E(64, 104, 36, 12), BELLY)],
                over=[fill(C(56, 70, 1.8), mix(BL, B, .2)), fill(C(72, 70, 1.8), mix(BL, B, .2)),
                      stroke_path('M34 82 Q64 104 94 82', '#3E5E34', 3),
                      fill_path('M56 92 Q64 100 72 92 Q64 96 56 92 Z', '#E98A9C'),
                      cheek(28, 84, 6), cheek(100, 84, 6)])
    return [head] + bumps


def fox():
    B, BL = '#F0D0A0', '#A8743E'
    INNER, INNERL = '#F8E4D2', '#D9A88A'
    WHITE = '#FFF8EC'
    NOSE = '#3A2A22'
    ears = [Part(pth(sx, [('M', 50, 54), ('C', 36, 46, 18, 28, 11, 11), ('C', 28, 10, 48, 20, 62, 38), ('Z',)]), B, BL, cel=False,
                 details=[fill(pth(sx, [('M', 50, 48), ('C', 39, 40, 25, 28, 19, 17), ('C', 31, 17, 46, 26, 56, 38), ('Z',)]), INNER),
                          stroke_path(pth(sx, [('M', 22, 22), ('Q', 30, 28, 40, 34)]).split('"')[1], INNERL, 1.6, .8)])
            for sx in (-1, 1)]
    head = Part(P('M30 68 C30 50 44 40 64 40 C84 40 98 50 98 68 C98 82 90 92 80 100 C74 106 70 112 64 114 '
                  'C58 112 54 106 48 100 C38 92 30 82 30 68 Z'), B, BL, hl=(44, 50, 9, 4, -25),
                details=[fill_path('M64 74 C56 70 44 74 40 84 C46 96 56 106 64 112 C72 106 82 96 88 84 C84 74 72 70 64 74 Z', WHITE),
                         fill_path('M58 42 L64 54 L70 42 Z', mix(B, BL, .3))],
                over=[eye(50, 66, 1.35), eye(78, 66, 1.35), cheek(40, 82, 4.8), cheek(88, 82, 4.8),
                      fill_path('M58 86 C58 82 70 82 70 86 C70 90 66 92 64 92 C62 92 58 90 58 86 Z', NOSE),
                      fill(E(61.5, 85, 2, 1.2), '#FFFFFF', .7),
                      stroke_path('M64 92 L64 96 M58 96 Q61 99 64 96 Q67 99 70 96', MOUTH, 2)])
    return ears + [head]


def tortoise():
    SH, SHL = '#BDA56C', '#6E5A2E'
    PLATE, PLATEL = '#D4BF86', '#8A7440'
    RIM = '#A48A52'
    SK, SKL = '#C8C690', '#6F6E3E'
    shell = Part(P('M12 84 C12 46 34 22 64 22 C94 22 116 46 116 84 Z'), SH, SHL, hl=(38, 40, 10, 5, -30),
                 details=[fill_path('M12 84 C12 78 13 74 14 72 L114 72 C115 74 116 78 116 84 Z', RIM),
                          fill_path('M52 34 L76 34 L84 50 L76 64 L52 64 L44 50 Z', PLATE),
                          fill_path('M24 54 L38 40 L44 50 L40 66 L24 68 Z', PLATE),
                          fill_path('M104 54 L90 40 L84 50 L88 66 L104 68 Z', PLATE),
                          stroke_path('M52 34 L76 34 L84 50 L76 64 L52 64 L44 50 Z M38 40 L52 34 M90 40 L76 34 '
                                      'M24 54 L38 40 L44 50 L40 66 L24 68 M104 54 L90 40 L84 50 L88 66 L104 68 '
                                      'M14 72 L114 72', PLATEL, 2)])
    feet = [Part(E(64 + sx * 40, 92, 11, 8, sx * 15), SK, SKL, cel=False) for sx in (-1, 1)]
    head = Part(P('M40 86 C40 68 50 60 64 60 C78 60 88 68 88 86 C88 104 78 114 64 114 C50 114 40 104 40 86 Z'), SK, SKL,
                hl=(52, 70, 7, 3.4, -25),
                details=[fill(C(58, 70, 2.2), mix(SK, SKL, .3)), fill(C(70, 68, 1.8), mix(SK, SKL, .3))],
                over=[eye(54, 84, 1.2), eye(74, 84, 1.2), cheek(47, 96, 4.4), cheek(81, 96, 4.4),
                      smile(56, 100, 72, 100, 5)])
    return [shell] + feet + [head]


ANIMALS = {'camel': camel, 'donkey': donkey, 'owl': owl, 'goat': goat,
           'frog': frog, 'duck': duck, 'fox': fox, 'tortoise': tortoise}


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
