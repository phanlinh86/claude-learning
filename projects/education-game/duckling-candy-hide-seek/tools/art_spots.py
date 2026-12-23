#!/usr/bin/env python3
"""Kem's Candy Hide & Seek - hiding places (character artist B).

Writes game/assets/default/spots/<kind>.svg and <kind>_open.svg for
kind in gumdrop, cupcake, cake, marshmallow, chocolate, cookie, hut, floss  (16 files) + spots/spots.json.

Every file: viewBox 0 0 240 200 (width/height = viewBox), bottom-centre anchor (120, 196), transparent around.
The object's top over its central 50 % (x 60..180) is a fairly level line at PEEK[kind] (= spots.json peekY):
the renderer draws the hidden friend BEHIND the place and clips it at peekY, so everything of the friend below
that line must be covered by opaque object (else the friend looks sliced).  The *_open variant is the same object
"opened" in the same frame; any opening is backed by an opaque inside (shadow, sugar poof, crumb) so the two can be
swapped without a gap.  tools/art_spots_sheet.js measures the contours and runs the leak test.

Style (DESIGN.md section 0.2): pastel candy, lower saturation than every answer colour, chunky rounded cartoon,
~4 px outline in a darker tone of the fill (a stroke drawn UNDER the fill so a group of shapes gets one merged
outline), one-step cel shade (base fill shifted up-left and clipped -> crescent lower-right), glossy highlight
upper-left, sugar sparkle dots.  100 % original, built from primitives.  No <text>, fonts, scripts, filters or refs.

Usage: python3 tools/art_spots.py
"""
import json
import math
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'game', 'assets', 'default', 'spots')

W, H = 240, 200
BASE_Y = 196
OUTLINE = 3.8          # visible outline width (px at 240)
SHIFT = (-4, -5)       # cel shade: the base fill is shifted up-left by this much
KINDS = ['gumdrop', 'cupcake', 'cake', 'marshmallow', 'chocolate', 'cookie', 'hut', 'floss']
SEASON = {'gumdrop': 0, 'cupcake': 0, 'cake': 1, 'marshmallow': 1, 'chocolate': 2, 'cookie': 2, 'hut': 3, 'floss': 3}
# clip line (viewBox y) = the LOWEST point of the closed object's top contour over x 60..180 (measured by
# tools/art_spots_sheet.js, which prints a warning when the art and these numbers disagree)
PEEK = {'gumdrop': 55, 'cupcake': 50, 'cake': 46, 'marshmallow': 56, 'chocolate': 54, 'cookie': 52, 'hut': 42,
        'floss': 55}

# ---- palette (DESIGN 0.2) ----
VANILLA, VANILLA_L = '#FFF4DC', '#C9A57A'
CREAM = '#FBE7C6'
MINT, MINT2, MINT_L = '#BFE6D3', '#8CC7AE', '#5E9A80'
CARAMEL, CARAMEL2, CARAMEL_L = '#D9A46A', '#A8743F', '#875A2C'
COCOA, COCOA2, COCOA_L = '#8B5E3C', '#5C3B24', '#452B19'
BISCUIT, BISCUIT_L = '#E3B878', '#A07042'
PEACH, PEACH_L = '#F6CDB8', '#C48E78'
LAV, LAV_L = '#D9D2E6', '#958AAE'
SHADOW = '#5C3B24'
WHITE = '#FFFFFF'


def f(v):
    s = ('%.1f' % v).rstrip('0').rstrip('.')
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


def R(x, y, w, h, rx=0, rot=0):
    tr = ' transform="rotate(%s %s %s)"' % (f(rot), f(x + w / 2), f(y + h / 2)) if rot else ''
    return '<rect x="%s" y="%s" width="%s" height="%s" rx="%s"%s {A}/>' % (f(x), f(y), f(w), f(h), f(rx), tr)


def paint(shape, attrs=''):
    return shape.replace(' {A}', (' ' + attrs) if attrs else '')


def stroke(shape, col, w, op=1):
    return paint(shape, 'fill="none" stroke="%s" stroke-width="%s" stroke-linecap="round" stroke-linejoin="round"%s'
                 % (col, f(w), (' opacity="%s"' % f(op)) if op != 1 else ''))


def fill(shape, col, op=1):
    return paint(shape, 'fill="%s"%s' % (col, (' opacity="%s"' % f(op)) if op != 1 else ''))


class Rand:
    """Tiny deterministic LCG so the sugar dots are the same on every run."""

    def __init__(self, seed):
        self.s = seed

    def __call__(self):
        self.s = (self.s * 1103515245 + 12345) & 0x7FFFFFFF
        return self.s / 0x7FFFFFFF


class Doc:
    def __init__(self):
        self.n = 0
        self.out = []

    def uid(self):
        self.n += 1
        return 'k%d' % self.n

    def part(self, shapes, base, line, shade=None, details=(), hl=None, over=(), cel=True, ow=OUTLINE):
        """Filled part: merged outline under the fill, cel shade, highlight; details clipped to the part."""
        shapes = shapes if isinstance(shapes, (list, tuple)) else [shapes]
        shade = shade or mix(base, line, 0.28)
        cid = self.uid()
        allp = ''.join(paint(s) for s in shapes)
        o = ['<clipPath id="%s">%s</clipPath>' % (cid, allp),
             '<g fill="%s" stroke="%s" stroke-width="%s" stroke-linejoin="round">%s</g>' % (line, line, f(2 * ow), allp)]
        inner = []
        if cel:
            o.append('<g fill="%s">%s</g>' % (shade, allp))
            inner.append('<g fill="%s" transform="translate(%s %s)">%s</g>' % (base, f(SHIFT[0]), f(SHIFT[1]), allp))
        else:
            inner.append('<g fill="%s">%s</g>' % (base, allp))
        inner.extend(details)
        if hl:
            for h in (hl if isinstance(hl[0], (list, tuple)) else [hl]):
                cx, cy, rx, ry = h[:4]
                rot = h[4] if len(h) > 4 else -20
                inner.append(paint(E(cx, cy, rx, ry, rot), 'fill="#FFFFFF" opacity=".34"'))
        o.append('<g clip-path="url(#%s)">%s</g>' % (cid, ''.join(inner)))
        o.extend(over)
        return '\n'.join(o)

    def add(self, *items):
        self.out.extend(items)

    def group(self, transform, items):
        return '<g transform="%s">%s</g>' % (transform, '\n'.join(items))

    def svg(self):
        return ('<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d">\n%s\n</svg>\n'
                % (W, H, W, H, '\n'.join(self.out)))


# ---------- candy decorations ----------
def ground_shadow(x0=14, x1=226, op=.16):
    return fill(E((x0 + x1) / 2, BASE_Y - 1, (x1 - x0) / 2, 7), SHADOW, op)


def sparkle(x, y, r, op=.95):
    """A 4-point sugar twinkle."""
    k = r * 0.18
    d = 'M%s %s Q%s %s %s %s Q%s %s %s %s Q%s %s %s %s Q%s %s %s %s Z' % (
        f(x), f(y - r), f(x + k), f(y - k), f(x + r), f(y), f(x + k), f(y + k), f(x), f(y + r),
        f(x - k), f(y + k), f(x - r), f(y), f(x - k), f(y - k), f(x), f(y - r))
    return fill(P(d), WHITE, op)


def sugar(seed, box, n, cols, rmin=1.3, rmax=2.4, op=.8):
    """Sugar-crystal dots scattered in box (x0, y0, x1, y1); meant as clipped details."""
    rnd = Rand(seed)
    x0, y0, x1, y1 = box
    out = []
    for i in range(n):
        x, y = x0 + rnd() * (x1 - x0), y0 + rnd() * (y1 - y0)
        out.append(fill(C(x, y, rmin + rnd() * (rmax - rmin)), cols[i % len(cols)], op))
    return out


def sprinkles(seed, box, n, cols, L=7, w=3.2):
    rnd = Rand(seed)
    x0, y0, x1, y1 = box
    out = []
    for i in range(n):
        x, y, a = x0 + rnd() * (x1 - x0), y0 + rnd() * (y1 - y0), rnd() * math.pi
        dx, dy = math.cos(a) * L / 2, math.sin(a) * L / 2
        out.append(stroke(P('M%s %s L%s %s' % (f(x - dx), f(y - dy), f(x + dx), f(y + dy))), cols[i % len(cols)], w))
    return out


def poof(d, cx, cy, sx=1.0, sy=1.0):
    """Opaque powdered-sugar poof (fills an opening so a hidden friend is never sliced)."""
    pts = [(-34, 10, 20), (-14, -6, 22), (12, -8, 22), (34, 8, 20), (0, 18, 26), (-24, 30, 18), (24, 30, 18)]
    shapes = [C(cx + x * sx, cy + y * sy, r * min(sx, sy) if sx < 1 else r * sy) for x, y, r in pts]
    return d.part(shapes, '#FFFAF0', LAV_L, shade='#EEE7F2', hl=(cx - 16 * sx, cy - 10 * sy, 14, 6, -15),
                  over=[sparkle(cx - 26 * sx, cy - 16 * sy, 6), sparkle(cx + 30 * sx, cy - 4 * sy, 5)])


def crumbs(d, pts, base, line):
    return [d.part(R(x - s / 2, y - s / 2, s, s * .8, s * .3, rot), base, line, ow=1.8, cel=False) for x, y, s, rot in pts]


# ======================================================================= GUMDROP (morning)
def gumdrop_shape():
    return P('M6 196 C6 168 12 118 26 84 C30 58 48 54 120 54 C192 54 210 58 214 84 C228 118 234 168 234 196 Z')


def gumdrop_body(d):
    det = sugar(11, (16, 60, 224, 194), 70, [WHITE, MINT2, WHITE], 1.3, 2.6, .75)
    det.append(fill(E(120, 204, 118, 26), MINT2, .45))                        # sugary foot ring
    det += [stroke(P('M%s 196 Q%s 176 %s 160' % (f(x), f(x + (x - 120) * .04), f(x + (x - 120) * .08))), MINT2, 4, .6)
            for x in (40, 70, 100, 140, 170, 200)]                          # soft moulded ridges at the foot
    det.append(stroke(P('M40 132 C42 108 52 88 70 76'), WHITE, 6, .55))         # gloss streak
    return d.part(gumdrop_shape(), MINT, MINT_L, mix(MINT, MINT2, .7), details=det,
                  hl=[(78, 84, 34, 14, -28), (54, 116, 6, 12, -10)],
                  over=[sparkle(70, 82, 9), sparkle(178, 96, 6), sparkle(60, 156, 5), sparkle(190, 160, 6)])


def gumdrop(open_):
    d = Doc()
    if not open_:
        d.add(ground_shadow(8, 232))
        d.add(gumdrop_body(d))
    else:
        d.add(ground_shadow(0, 240, .2))
        # squished down and wider (the top stays near the line; the sides bulge)
        d.add(d.group('translate(120 196) scale(1.1 .985) translate(-120 -196)', [gumdrop_body(d)]))
        # squash lines + sugar crystals jumping off
        d.add(stroke(P('M4 150 Q0 164 4 178 M236 150 Q240 164 236 178'), MINT_L, 3.2, .8))
        for x, y, r in ((26, 40, 6), (44, 22, 4.5), (212, 34, 6), (196, 16, 4.5), (230, 62, 4), (10, 64, 4)):
            d.add(d.part(C(x, y, r), MINT, MINT_L, ow=1.8, cel=False, over=[fill(C(x - r * .35, y - r * .35, r * .3), WHITE, .8)]))
        d.add(sparkle(120, 30, 8), sparkle(70, 40, 5), sparkle(170, 44, 5))
    return d.svg()


# ======================================================================= CUPCAKE (morning)
def cupcake_liner(d):
    liner = P('M28 116 L212 116 L196 190 Q194 196 188 196 L52 196 Q46 196 44 190 Z')
    det = []
    for i in range(9):
        xt, xb = 28 + i * 23 + 11, 46 + i * 18.7 + 9
        det.append(stroke(P('M%s 116 L%s 196' % (f(xt), f(xb))), CARAMEL2, 6, .55))
    det.append(fill(R(20, 112, 200, 9, 4), CARAMEL2, .6))
    return d.part(liner, CARAMEL, CARAMEL_L, details=det, hl=(56, 134, 12, 30, -8))


def cupcake_frosting(d):
    tiers = [P('M24 124 C8 124 8 98 28 96 L212 96 C232 98 232 124 216 124 Z')]
    tiers += [C(x, 120, 10) for x in range(34, 214, 24)]                      # scalloped drip edge
    tiers += [R(22, 76, 196, 32, 16), R(36, 54, 168, 32, 15)]
    det = [stroke(P('M36 98 Q120 106 206 98'), mix(VANILLA, VANILLA_L, .45), 3.4),
           stroke(P('M50 78 Q120 86 192 78'), mix(VANILLA, VANILLA_L, .45), 3.4),
           stroke(P('M96 70 C104 62 124 62 132 70'), mix(VANILLA, VANILLA_L, .4), 3)]
    det += sprinkles(5, (34, 60, 206, 120), 26, [MINT2, '#E9AE98', '#B5A9CF', CARAMEL])
    return d.part(tiers, VANILLA, VANILLA_L, mix(VANILLA, PEACH, .55), details=det,
                  hl=[(70, 64, 22, 6, -6), (44, 88, 10, 5, -10)],
                  over=[sparkle(64, 64, 7), sparkle(186, 84, 6), sparkle(112, 106, 5)])


def cupcake(open_):
    d = Doc()
    d.add(ground_shadow(30, 210))
    d.add(cupcake_liner(d))
    if not open_:
        d.add(cupcake_frosting(d))
    else:
        # the cake top under the frosting (opaque, flat at the line)
        top = P('M30 122 C28 76 36 58 66 58 L174 58 C204 58 212 76 210 122 Z')
        d.add(d.part(top, BISCUIT, BISCUIT_L, details=sugar(3, (34, 60, 206, 120), 30, ['#C9944F', '#F1D3A0'], 1.6, 3, .9),
                     hl=(70, 70, 24, 7, -8)))
        # frosting lifted like a lid, hinged at the left
        d.add(d.group('translate(0 -8) rotate(-14 24 112)', [cupcake_frosting(d)]))
        for p in crumbs(d, ((214, 150, 7, 20), (226, 176, 6, -30), (18, 168, 6, 40)), BISCUIT, BISCUIT_L):
            d.add(p)
    return d.svg()


# ======================================================================= CAKE (noon)
def cake_slice(d):
    body = P('M14 184 L14 80 Q14 72 18 68 L26 60 L214 60 Q224 62 224 72 L224 184 Z')
    det = [fill(R(0, 92, 240, 12), VANILLA), fill(R(0, 104, 240, 4), CARAMEL),
           fill(R(0, 134, 240, 12), VANILLA), fill(R(0, 146, 240, 4), CARAMEL),
           fill(R(0, 172, 240, 12), mix(BISCUIT, CARAMEL, .4))]
    det += sugar(8, (16, 66, 204, 180), 40, ['#C9944F', '#F2D7A8'], 1.4, 2.4, .9)
    det.append(fill(R(206, 60, 20, 130), mix(BISCUIT, CARAMEL, .55)))         # baked outer side
    sl = d.part(body, BISCUIT, BISCUIT_L, details=det, hl=(40, 120, 10, 30, 0))
    # peach-blush frosting on top with drips
    fr = P('''M12 70 L12 62 Q12 50 26 50 L214 50 Q226 50 226 62 L226 86 C226 92 218 92 218 86 L218 76
              C214 74 208 74 206 78 L206 96 C206 104 196 104 196 96 L196 76 C170 76 150 76 140 78 L140 90
              C140 98 130 98 130 90 L130 78 C110 78 96 78 86 78 L86 86 C86 92 78 92 78 86 L78 78
              C50 78 30 80 22 80 C14 80 12 76 12 70 Z''')
    frost = d.part(fr, PEACH, PEACH_L, details=sprinkles(9, (60, 52, 214, 72), 14, [MINT2, VANILLA, '#B5A9CF', CARAMEL]),
                   hl=(90, 55, 30, 3.5, 0))
    dollop = d.part([C(194, 40, 13), C(208, 46, 10), C(182, 46, 9), C(196, 28, 7)], VANILLA, VANILLA_L,
                    hl=(188, 32, 6, 3, -20),
                    over=[d.part(P('M200 24 C206 14 218 14 220 20 C214 26 206 26 200 24 Z'), MINT, MINT_L, ow=2, cel=False)])
    return [sl, frost, dollop, sparkle(62, 58, 6), sparkle(36, 140, 5)]


def cake(open_):
    d = Doc()
    d.add(ground_shadow(4, 236))
    plate = d.part(E(120, 188, 116, 8.5), LAV, LAV_L, cel=False,
                   details=[fill(E(120, 185, 104, 4), '#ECE8F2')])
    d.add(plate)
    if not open_:
        d.add(*cake_slice(d))
    else:
        # tipped back onto its right edge: an opaque crumb heap fills the lifted gap
        d.add(d.part(P('M10 190 C14 170 30 162 60 164 C100 166 160 172 222 180 L224 190 Z'), mix(BISCUIT, CARAMEL, .3),
                     BISCUIT_L, cel=False, details=sugar(4, (12, 160, 220, 190), 20, ['#C9944F'], 1.6, 3)))
        d.add(d.group('rotate(5 224 184)', cake_slice(d)))
        for p in crumbs(d, ((20, 176, 8, 20), (34, 182, 6, -10), (230, 160, 6, 30)), BISCUIT, BISCUIT_L):
            d.add(p)
        d.add(sparkle(28, 120, 6), sparkle(120, 34, 6))
    return d.svg()


# ======================================================================= MARSHMALLOW (noon)
def pillow(d, x0, y0, x1, y1, base, line, rx=16, seed=1):
    w, h = x1 - x0, y1 - y0
    det = [fill(E((x0 + x1) / 2, y0 + 11, w / 2 - 8, 9), mix(base, WHITE, .55))]
    det += sugar(seed, (x0, y0 + 18, x1, y1), int(w / 9), [WHITE], 1.2, 2.2, .7)
    return d.part(R(x0, y0, w, h, rx), base, line, details=det, hl=(x0 + w * .22, y0 + 24, w * .12, 6, -10))


TOP_L = (28, 58, 124, 108)
TOP_R = (116, 58, 212, 108)


def marsh_base(d):
    return [pillow(d, 12, 146, 124, 196, VANILLA, VANILLA_L, seed=2),
            pillow(d, 116, 146, 228, 196, LAV, LAV_L, seed=3),
            pillow(d, 20, 102, 220, 152, PEACH, PEACH_L, seed=4)]


def marshmallow(open_):
    d = Doc()
    d.add(ground_shadow(6, 234))
    d.add(*marsh_base(d))
    if not open_:
        d.add(fill(R(110, 62, 20, 40), mix(MINT, VANILLA, .5)))           # seam filler between the top pillows
        d.add(pillow(d, *TOP_L, MINT, MINT_L, rx=12, seed=5))
        d.add(pillow(d, *TOP_R, VANILLA, VANILLA_L, rx=12, seed=6))
        d.add(sparkle(48, 70, 7), sparkle(196, 116, 6), sparkle(40, 164, 5))
    else:
        d.add(poof(d, 120, 82, 1.6, 1.05))
        d.add(d.group('translate(-18 -14) rotate(-16 76 108)', [pillow(d, *TOP_L, MINT, MINT_L, rx=12, seed=5)]))
        d.add(d.group('translate(18 -16) rotate(16 164 108)', [pillow(d, *TOP_R, VANILLA, VANILLA_L, rx=12, seed=6)]))
        d.add(stroke(P('M14 50 q-6 -10 2 -18 M226 46 q6 -10 -2 -18'), LAV_L, 3, .8))
    return d.svg()


# ======================================================================= CHOCOLATE (sunset)
CH_X0, CH_X1, CH_Y0, CH_ROW = 18, 222, 58, 46


def choc_tiles(y0, rows, seed=0):
    out = []
    cw = (CH_X1 - CH_X0) / 4
    for r in range(rows):
        for c in range(4):
            x, y = CH_X0 + c * cw, y0 + r * CH_ROW
            out.append(fill(R(x + 6, y + 6, cw - 12, CH_ROW - 12, 7), '#9C6B46'))
            out.append(stroke(P('M%s %s L%s %s L%s %s' % (f(x + 9), f(y + CH_ROW - 9), f(x + 9), f(y + 9),
                                                        f(x + cw - 9), f(y + 9))), '#B98A60', 3.4))
            out.append(stroke(P('M%s %s L%s %s L%s %s' % (f(x + 9), f(y + CH_ROW - 7), f(x + cw - 8), f(y + CH_ROW - 7),
                                                        f(x + cw - 8), f(y + 10))), '#704829', 3))
    return out


def choc_wrapper(d):
    wrap = P('M10 196 L10 150 L24 142 L38 152 L52 142 L66 152 L80 142 L94 152 L108 142 L122 152 L136 142 L150 152 '
             'L164 142 L178 152 L192 142 L206 152 L220 142 L230 150 L230 196 Z')
    det = [fill(R(0, 162, 240, 26), MINT), stroke(P('M0 168 Q30 162 60 168 T120 168 T180 168 T240 168'), VANILLA, 3),
           stroke(P('M0 182 Q30 176 60 182 T120 182 T180 182 T240 182'), MINT2, 2.6),
           fill(C(120, 175, 9), VANILLA), stroke(C(120, 175, 9), MINT2, 2)]
    return d.part(wrap, LAV, LAV_L, details=det, hl=(40, 156, 18, 4, 0),
                  over=[sparkle(120, 175, 5), sparkle(200, 156, 5)])


def chocolate(open_):
    d = Doc()
    d.add(ground_shadow(4, 236))
    if not open_:
        wall = R(CH_X0, CH_Y0, CH_X1 - CH_X0, 140, 14)
        d.add(d.part(wall, COCOA, COCOA_L, details=choc_tiles(CH_Y0, 3), hl=(54, 74, 26, 8, -6)))
        d.add(choc_wrapper(d))
        d.add(sparkle(44, 70, 7), sparkle(186, 118, 5))
    else:
        y1 = CH_Y0 + CH_ROW
        # opaque broken inside, then the rest of the wall, then the top row snapped off and tilted
        d.add(d.part(P('M%s %s L%s 66 L54 54 L90 50 L120 48 L150 50 L186 54 L210 56 L%s 64 L%s %s Z' % (
            f(CH_X0), f(y1 + 4), f(CH_X0), f(CH_X1), f(CH_X1), f(y1 + 4))), COCOA2, COCOA_L, cel=False,
            details=[stroke(P('M30 80 L60 74 M100 82 L140 74 M170 84 L206 76'), '#7A5232', 3)]))
        wall = P('M%s %s L%s 190 Q%s 196 %s 196 L%s 196 Q%s 196 %s 190 L%s %s L200 %s L176 %s L150 %s L124 %s '
                 'L96 %s L70 %s L44 %s Z' % (f(CH_X0), f(y1), f(CH_X0), f(CH_X0), f(CH_X0 + 8), f(CH_X1 - 8), f(CH_X1),
                                            f(CH_X1), f(CH_X1), f(y1), f(y1 + 5), f(y1 - 2), f(y1 + 6), f(y1 - 1),
                                            f(y1 + 5), f(y1 - 2), f(y1 + 4)))
        d.add(d.part(wall, COCOA, COCOA_L, details=choc_tiles(y1, 2)))
        slab_l = d.part(P('M%s %s L%s %s Q%s %s %s %s L120 %s L114 %s L120 %s L112 %s Z' % (
            f(CH_X0), f(y1), f(CH_X0), f(CH_Y0 + 14), f(CH_X0), f(CH_Y0), f(CH_X0 + 14), f(CH_Y0), f(CH_Y0),
            f(CH_Y0 + 16), f(CH_Y0 + 30), f(y1))), COCOA, COCOA_L, details=choc_tiles(CH_Y0, 1), hl=(48, 70, 18, 6, -6))
        slab_r = d.part(P('M120 %s L%s %s Q%s %s %s %s L%s %s L112 %s L120 %s L114 %s Z' % (
            f(CH_Y0), f(CH_X1 - 14), f(CH_Y0), f(CH_X1), f(CH_Y0), f(CH_X1), f(CH_Y0 + 14), f(CH_X1), f(y1), f(y1),
            f(CH_Y0 + 30), f(CH_Y0 + 16))), COCOA, COCOA_L, details=choc_tiles(CH_Y0, 1))
        d.add(d.group('translate(-8 -14) rotate(-10 %s %s)' % (f(CH_X0), f(y1)), [slab_l]))
        d.add(d.group('translate(8 -10) rotate(9 %s %s)' % (f(CH_X1), f(y1)), [slab_r]))
        d.add(choc_wrapper(d))
        for p in crumbs(d, ((112, 30, 7, 20), (130, 22, 5, -30), (100, 16, 4, 10)), COCOA, COCOA_L):
            d.add(p)
        d.add(sparkle(36, 40, 6), sparkle(204, 36, 6))
    return d.svg()


# ======================================================================= COOKIE fence (sunset)
PICKETS = [(50, 86), (86, 120), (120, 154), (154, 190)]   # central wafer pickets (x0, x1)
PICKET_TOP = 56


def wafer(d, x0, x1, top, seed=0, base=BISCUIT):
    w = x1 - x0
    det = []
    for k in range(-4, 14):
        y = top + k * 12
        det.append(stroke(P('M%s %s L%s %s' % (f(x0 - 4), f(y), f(x1 + 4), f(y + w * .8))), '#C9944F', 2.2, .8))
        det.append(stroke(P('M%s %s L%s %s' % (f(x1 + 4), f(y), f(x0 - 4), f(y + w * .8))), '#C9944F', 2.2, .8))
    det.append(fill(R(x0, 186, w, 10), '#C9944F', .5))
    return d.part(R(x0, top, w, BASE_Y - top, 7), base, BISCUIT_L, details=det, hl=(x0 + w * .3, top + 16, 5, 12, 0))


def cookie_round(d, cx, cy, r, seed):
    det = sugar(seed, (cx - r, cy - r, cx + r, cy + r), 8, [COCOA2], 2.4, 3.6, 1)
    return d.part(C(cx, cy, r), CARAMEL, CARAMEL_L, mix(CARAMEL, CARAMEL2, .5), details=det,
                  hl=(cx - r * .35, cy - r * .4, r * .35, r * .18, -30))


def cookie_posts(d):
    out = []
    for x0, x1, seed in ((12, 50, 1), (190, 228, 2)):
        out.append(wafer(d, x0, x1, 54, base=mix(BISCUIT, CARAMEL, .35)))
        out.append(cookie_round(d, (x0 + x1) / 2, 46, 22, seed))
    return out


def icing_rail(y):
    return [stroke(P('M10 %s Q65 %s 120 %s T230 %s' % (f(y), f(y + 8), f(y), f(y))), VANILLA_L, 9),
            stroke(P('M10 %s Q65 %s 120 %s T230 %s' % (f(y), f(y + 8), f(y), f(y))), VANILLA, 5)] + \
           [fill(C(x, y + 3 + 3 * math.sin(x / 18), 3.2), c) for x, c in
            zip(range(30, 220, 24), [MINT2, '#E9AE98', '#B5A9CF', CARAMEL] * 3)]


def cookie(open_):
    d = Doc()
    d.add(ground_shadow(6, 234))
    # back wafer board: fills the seams between the pickets (and an opened gate) right up to the line
    d.add(d.part(R(40, 56, 160, 140, 6), mix(BISCUIT, CARAMEL2, .45), CARAMEL_L, cel=False,
                 details=[stroke(P('M40 96 L200 96 M40 140 L200 140'), mix(BISCUIT, COCOA, .5), 4)]))
    if not open_:
        for i, (x0, x1) in enumerate(PICKETS):
            d.add(wafer(d, x0, x1, PICKET_TOP, i))
        d.add(*icing_rail(128))
    else:
        d.add(fill(R(86, 56, 68, 140, 4), '#7E5638'))                        # shadowy gateway
        d.add(wafer(d, *PICKETS[0], PICKET_TOP, 0), wafer(d, *PICKETS[3], PICKET_TOP, 3))
        d.add(d.group('rotate(-13 86 196)', [wafer(d, *PICKETS[1], PICKET_TOP, 1)]))
        d.add(d.group('rotate(13 154 196)', [wafer(d, *PICKETS[2], PICKET_TOP, 2)]))
        d.add(*icing_rail(128))
        d.add(sparkle(120, 46, 7), sparkle(96, 36, 4), sparkle(146, 34, 4))
    d.add(*cookie_posts(d))
    d.add(sparkle(24, 36, 6), sparkle(214, 58, 5))
    return d.svg()


# ======================================================================= HUT (night)
def hut_walls(d):
    walls = P('M30 196 L30 76 L58 48 L182 48 L210 76 L210 196 Z')
    det = [stroke(P('M30 112 L210 112'), '#C08A50', 3),
           stroke(P('M36 120 l10 8 l10 -8 l10 8 l10 -8 l10 8 l10 -8 l10 8 l10 -8 l10 8 l10 -8 l10 8 l10 -8 l10 8 '
                    'l10 -8 l10 8 l10 -8 l10 8'), VANILLA, 4.4)]
    det += sugar(21, (32, 120, 208, 194), 24, ['#C08A50'], 1.4, 2.4, .8)
    det.append(d.part(C(120, 80, 10), LAV, VANILLA_L, ow=2, cel=False, details=[fill(C(116, 76, 3.5), WHITE, .7)]))
    return d.part(walls, CARAMEL, CARAMEL_L, details=det, hl=(54, 140, 10, 30, 0))


def hut_roof(d):
    roof = P('M8 112 Q2 106 8 100 L38 50 Q42 46 48 46 L192 46 Q198 46 202 50 L232 100 Q238 106 232 112 Z')
    icing = P('''M12 104 L40 54 Q43 50 48 50 L192 50 Q197 50 200 54 L228 104 C228 112 220 114 218 106
                 C214 116 204 116 202 106 C196 116 186 114 184 104 L176 96 C172 106 160 106 158 96 L150 92
                 C146 102 134 102 132 92 C126 104 112 104 108 92 C102 102 90 102 88 92 L80 96 C76 106 64 106 62 96
                 L56 104 C52 114 40 114 38 104 C34 116 22 114 22 106 C18 114 10 112 12 104 Z''')
    out = [d.part(roof, COCOA, COCOA_L, hl=(70, 60, 30, 5, 0)),
           d.part(icing, VANILLA, VANILLA_L, mix(VANILLA, LAV, .5), hl=(80, 58, 34, 4, 0))]
    for x, y, c, l in ((44, 86, MINT, MINT_L), (78, 70, PEACH, PEACH_L), (120, 68, LAV, LAV_L), (162, 70, MINT, MINT_L),
                       (196, 86, PEACH, PEACH_L)):
        out.append(d.part(P('M%s %s C%s %s %s %s %s %s Z' % (f(x - 7), f(y + 4), f(x - 7), f(y - 8), f(x + 7), f(y - 8),
                                                          f(x + 7), f(y + 4))), c, l, ow=2,
                          over=[fill(C(x - 2.5, y - 2.5, 1.6), WHITE, .8)]))
    # chimney (icing cap), at the right edge so it never hides a face
    out.insert(0, d.part(R(186, 20, 22, 44, 4), CARAMEL, CARAMEL_L,
                         over=[d.part(R(182, 14, 30, 10, 5), VANILLA, VANILLA_L, cel=False)]))
    return out


def hut_window(d):
    return d.part(C(74, 146, 18), VANILLA, VANILLA_L, cel=False,
                  over=[d.part(C(74, 146, 12), LAV, LAV_L, cel=False,
                               details=[stroke(P('M74 132 L74 160 M60 146 L88 146'), VANILLA, 3.6),
                                        fill(E(69, 141, 4, 2.5, -30), WHITE, .7)])])


def hut(open_):
    d = Doc()
    d.add(ground_shadow(18, 222))
    d.add(hut_walls(d))
    d.add(hut_window(d))
    door = P('M118 196 L118 146 C118 122 164 122 164 146 L164 196 Z')
    if not open_:
        d.add(d.part(door, COCOA, COCOA_L, details=[stroke(P('M141 128 L141 196'), COCOA2, 2.6, .7)],
                     over=[stroke(P('M118 196 L118 146 C118 122 164 122 164 146 L164 196'), VANILLA, 3),
                           d.part(C(154, 166, 4), MINT, MINT_L, ow=1.6, cel=False)]))
        d.add(*hut_roof(d))
        d.add(sparkle(36, 64, 6), sparkle(200, 150, 5))
    else:
        d.add(d.part(door, '#4E3220', COCOA_L, cel=False,
                     details=[fill(E(141, 196, 18, 22), '#3A2416')],
                     over=[stroke(P('M118 196 L118 146 C118 122 164 122 164 146 L164 196'), VANILLA, 3)]))
        # the door swung wide on its right hinge
        d.add(d.part(P('M164 196 L164 138 C170 128 180 126 184 132 L184 190 Z'), COCOA, COCOA_L,
                     over=[d.part(C(178, 164, 3.4), MINT, MINT_L, ow=1.4, cel=False)]))
        # roof lifted on the left eave, tipped up on the right
        d.add(d.group('translate(0 -10) rotate(-9 6 110)', hut_roof(d)))
        d.add(sparkle(120, 40, 6), sparkle(216, 40, 5))
    return d.svg()


# ======================================================================= FLOSS cotton-candy tree (night)
CROWN_TOP = [(60, 86, 30), (90, 84, 30), (120, 84, 30), (150, 84, 30), (180, 86, 30)]
CROWN_REST = [(36, 96, 28), (204, 96, 28), (42, 86, 26), (198, 86, 26), (30, 112, 28), (210, 112, 28),
              (60, 152, 17), (88, 156, 14), (152, 156, 14), (180, 152, 17), (24, 140, 26), (216, 140, 26)]


def crown_shapes(side=None):
    pts = CROWN_TOP + CROWN_REST
    sh = [E(120, 124, 108, 44)]
    if side == 'L':
        sh = [P('M14 128 C14 96 60 82 120 82 L120 168 C60 168 14 156 14 128 Z')]
        pts = [p for p in pts if p[0] <= 120]
    elif side == 'R':
        sh = [P('M226 128 C226 96 180 82 120 82 L120 168 C180 168 226 156 226 128 Z')]
        pts = [p for p in pts if p[0] >= 120]
    return sh + [C(x, y, r) for x, y, r in pts]


def crown_details(seed):
    det = [stroke(P('M40 120 C60 104 84 132 106 116 C126 102 150 130 172 114 C186 106 200 118 210 124'), CREAM, 7, .9),
           stroke(P('M30 146 C56 134 82 156 110 144 C136 132 162 156 196 140'), mix(PEACH, LAV, .4), 6, .7),
           stroke(P('M56 96 C70 90 84 100 100 94'), WHITE, 4, .6),
           ]
    # fluffy curls (cotton-candy wisps) in a lighter and a darker tone
    for x, y in ((70, 100), (120, 92), (170, 100), (50, 132), (96, 138), (146, 134), (192, 132), (120, 158), (74, 160),
                 (168, 158)):
        det.append(stroke(P('M%s %s q8 -9 16 0 q4 -6 9 -1' % (f(x - 12), f(y))), mix(LAV, LAV_L, .3), 2.6, .8))
    for x, y in ((92, 76), (148, 76), (30, 110), (210, 110)):
        det.append(stroke(P('M%s %s q7 -8 14 0' % (f(x - 7), f(y))), WHITE, 3.4, .7))
    det += sugar(seed, (14, 56, 226, 172), 30, [WHITE], 1.3, 2.4, .7)
    return det


def floss_trunk(d):
    stripes = [stroke(P('M100 %s L140 %s' % (f(y), f(y - 14))), '#E2A3A0', 5.5) for y in range(140, 210, 12)]
    return d.part(R(106, 132, 28, 64, 8), VANILLA, VANILLA_L, cel=False, details=stripes,
                  hl=(114, 160, 2.5, 20, 0),
                  over=[d.part(P('M96 196 C98 190 106 188 120 188 C134 188 142 190 144 196 Z'), MINT, MINT_L,
                               details=sugar(51, (96, 188, 144, 196), 6, [WHITE], 1.2, 2, .8))])


BASE_PUFFS = [(40, 180, 18), (66, 176, 20), (92, 184, 16), (148, 184, 16), (174, 176, 20), (200, 180, 18)]


def floss_base(d, pts=BASE_PUFFS):
    return d.part([C(x, y, r) for x, y, r in pts], mix(LAV, CREAM, .35), LAV_L,
                  details=sugar(31, (20, 160, 220, 196), 14, [WHITE], 1.2, 2, .7), hl=(60, 168, 10, 4, -10))


def floss(open_):
    d = Doc()
    d.add(ground_shadow(14, 226))
    if not open_:
        d.add(floss_trunk(d))
        d.add(d.part(crown_shapes(), LAV, LAV_L, details=crown_details(41),
                     hl=[(70, 72, 30, 9, -12), (34, 112, 8, 12, -20)],
                     over=[sparkle(64, 70, 8), sparkle(176, 74, 6), sparkle(40, 136, 5), sparkle(200, 132, 5)]))
    else:
        # parted crown: a deep fluffy inside (opaque) with the candy-cane trunk in front of it
        d.add(d.part([P('M84 156 L84 76 C90 58 150 58 156 76 L156 156 C140 166 100 166 84 156 Z'), C(98, 70, 18), C(142, 70, 18), C(120, 62, 18)], '#BCB2CE', LAV_L, cel=False,
                     details=[stroke(P('M92 100 q12 -10 24 0 M122 126 q12 -10 24 0 M96 150 q10 -8 20 0'), '#A79CBD', 3.6)]))
        d.add(floss_trunk(d))
        left = d.part(crown_shapes('L'), LAV, LAV_L, details=crown_details(41), hl=(60, 74, 24, 8, -12))
        right = d.part(crown_shapes('R'), LAV, LAV_L, details=crown_details(42), hl=(150, 78, 18, 6, -12))
        d.add(d.group('translate(14 176) rotate(-10) scale(.84 1) translate(-14 -176)', [left]))
        d.add(d.group('translate(226 176) rotate(10) scale(.84 1) translate(-226 -176)', [right]))
        for x, y, r in ((30, 40, 9), (52, 24, 6), (206, 34, 9), (188, 18, 6)):
            d.add(d.part(C(x, y, r), mix(LAV, WHITE, .4), LAV_L, ow=1.6, cel=False))
        d.add(sparkle(120, 40, 7))
    return d.svg()


BUILDERS = {'gumdrop': gumdrop, 'cupcake': cupcake, 'cake': cake, 'marshmallow': marshmallow,
            'chocolate': chocolate, 'cookie': cookie, 'hut': hut, 'floss': floss}
OLD = ['bush', 'stump', 'tent', 'rock', 'leaves', 'log', 'snowman', 'drift']


def main():
    os.makedirs(OUT, exist_ok=True)
    for k in OLD:                       # the forked camp places are gone
        for sfx in ('', '_open'):
            p = os.path.join(OUT, k + sfx + '.svg')
            if os.path.exists(p):
                os.remove(p)
    meta = {}
    for k in KINDS:
        for open_ in (False, True):
            name = k + ('_open' if open_ else '') + '.svg'
            with open(os.path.join(OUT, name), 'w') as fh:
                fh.write(BUILDERS[k](open_))
        meta[k] = {'peekY': PEEK[k], 'season': SEASON[k]}
    with open(os.path.join(OUT, 'spots.json'), 'w') as fh:
        json.dump(meta, fh, indent=2)
        fh.write('\n')
    print('wrote %d files to %s' % (2 * len(KINDS) + 1, OUT))


if __name__ == '__main__':
    main()
