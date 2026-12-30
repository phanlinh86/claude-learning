#!/usr/bin/env python3
"""Kai's Pirate Island Hide & Seek - hiding places (character artist B).

Writes game/assets/default/spots/<kind>.svg and <kind>_open.svg for
kind in barrel, palm, shell, rock, boat, crates, hut, sandcastle  (16 files) + spots/spots.json.

Every file: viewBox 0 0 240 200 (width/height = viewBox), bottom-centre anchor (120, 196), transparent around.
The object's top over its central 50 % (x 60..180) is a fairly level line whose LOWEST point is PEEK[kind]
(= spots.json peekY): the renderer draws the hidden friend BEHIND the place and clips it at peekY, so everything
of the friend below that line must be covered by opaque object (else the friend looks sliced).  The *_open variant
is the same object "opened" in the same frame (tipped / parted / rolled / lifted / slid / swung / crumbled); every
opening is backed by something opaque (a sack, a sand heap, dark inner fronds, the boat's inside, straw, the hut's
dark doorway, the castle's back wall) so the two can be swapped without a gap.  tools/art_spots_sheet.js measures
the contours and runs the leak test.

Style (DESIGN.md section 0.2): calm island palette (sand, driftwood, sage-olive, rock grey, cream, coral-blush),
lower saturation than every answer colour, chunky rounded cartoon, ~4 px outline in a darker tone of the fill
(a stroke drawn UNDER the fill so a group of shapes gets one merged outline), one-step cel shade (base fill
shifted up-left and clipped -> crescent lower-right), soft highlight upper-left, a few wet glints.  100 % original,
built from primitives (shapes only loosely informed by generic flat-cartoon beach props).  No <text>, fonts,
scripts, filters or external refs.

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
KINDS = ['barrel', 'palm', 'shell', 'rock', 'boat', 'crates', 'hut', 'sandcastle']
SEASON = {'barrel': 0, 'palm': 0, 'shell': 1, 'rock': 1, 'boat': 2, 'crates': 2, 'hut': 3, 'sandcastle': 3}
# clip line (viewBox y) = the LOWEST point of the closed object's top contour over x 60..180 (measured by
# tools/art_spots_sheet.js, which prints a warning when the art and these numbers disagree)
PEEK = {'barrel': 49, 'palm': 55, 'shell': 55, 'rock': 50, 'boat': 45, 'crates': 54, 'hut': 38, 'sandcastle': 53}
OLD = ['gumdrop', 'cupcake', 'cake', 'marshmallow', 'chocolate', 'cookie', 'floss',          # candy places
       'bush', 'stump', 'tent', 'leaves', 'log', 'snowman', 'drift']                          # camp places

# ---- palette (DESIGN 0.2) ----
SAND, SAND2, SAND_W, SAND_L = '#F6E3B4', '#E9CF94', '#D9BE84', '#B39560'
WOOD, WOOD2, WOOD3, WOOD_L = '#D9A46A', '#A8743F', '#6E4A28', '#7E5530'
SAGE, SAGE2, SAGE_L = '#9CBF7A', '#6E9A57', '#4F7340'
MOSS = '#A9C08A'
ROCK, ROCK2, ROCK_L = '#B8B2A6', '#8E877A', '#6B655A'
CREAM, CREAM_L = '#FFF4DC', '#C9A57A'
CORAL, CORAL_L = '#F2B9A0', '#C4876E'
BRASS, BRASS_L = '#CDAE6E', '#8C7036'
ROPE, ROPE_L = '#E2CB98', '#A38654'
BAMBOO, BAMBOO_L = '#E1C88C', '#9E8448'
THATCH, THATCH_L = '#D3BC82', '#93783F'
BURLAP, BURLAP_L = '#CDB58C', '#8F7650'
SEAFOAM = '#9CC9C0'      # muted teal-grey trim (paler and greyer than answer blue/green)
SHADOW = '#6E4A28'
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
    """Tiny deterministic LCG so the sand grains are the same on every run."""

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
                inner.append(paint(E(cx, cy, rx, ry, rot), 'fill="#FFFFFF" opacity=".3"'))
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


# ---------- island decorations ----------
def ground_shadow(x0=14, x1=226, op=.16):
    return fill(E((x0 + x1) / 2, BASE_Y - 1, (x1 - x0) / 2, 7), SHADOW, op)


def glint(x, y, r, op=.9):
    """A small 4-point wet glint."""
    k = r * 0.2
    d = 'M%s %s Q%s %s %s %s Q%s %s %s %s Q%s %s %s %s Q%s %s %s %s Z' % (
        f(x), f(y - r), f(x + k), f(y - k), f(x + r), f(y), f(x + k), f(y + k), f(x), f(y + r),
        f(x - k), f(y + k), f(x - r), f(y), f(x - k), f(y - k), f(x), f(y - r))
    return fill(P(d), WHITE, op)


def grains(seed, box, n, cols, rmin=1.1, rmax=2.2, op=.7):
    """Sand grains / speckles scattered in box (x0, y0, x1, y1); meant as clipped details."""
    rnd = Rand(seed)
    x0, y0, x1, y1 = box
    return [fill(C(x0 + rnd() * (x1 - x0), y0 + rnd() * (y1 - y0), rmin + rnd() * (rmax - rmin)), cols[i % len(cols)], op)
            for i in range(n)]


def wood_grain(seed, box, n, col, op=.55):
    """Short wavy grain strokes inside box."""
    rnd = Rand(seed)
    x0, y0, x1, y1 = box
    out = []
    for _ in range(n):
        x, y, L = x0 + rnd() * (x1 - x0), y0 + rnd() * (y1 - y0), 10 + rnd() * 18
        out.append(stroke(P('M%s %s q%s -3 %s 0' % (f(x), f(y), f(L / 2), f(L))), col, 1.6, op))
    return out


def sand_heap(d, x0, x1, top, seed=1, base=SAND2, bot=196):
    """Opaque damp-sand heap from x0..x1 whose crest is at y=top (fills openings)."""
    cx, w = (x0 + x1) / 2, (x1 - x0) / 2
    # a mound: soft rounded shoulders, sides flaring out to the ground
    sh = P('M%s %s C%s %s %s %s %s %s Q%s %s %s %s C%s %s %s %s %s %s C%s %s %s %s %s %s Q%s %s %s %s C%s %s %s %s %s %s Z' % (
        f(x0 - 12), f(bot), f(x0 - 2), f(bot - 14), f(x0), f(top + 70), f(x0), f(top + 34),
        f(x0), f(top + 2), f(x0 + 34), f(top + 1),
        f(cx - w * .4), f(top), f(cx - w * .2), f(top), f(cx), f(top),
        f(cx + w * .2), f(top), f(cx + w * .4), f(top), f(x1 - 34), f(top + 1),
        f(x1), f(top + 2), f(x1), f(top + 34),
        f(x1), f(top + 70), f(x1 + 2), f(bot - 14), f(x1 + 12), f(bot)))
    det = grains(seed, (x0, top, x1, bot), int(w * .8), [SAND_L, SAND, WHITE], 1, 2.2, .6)
    det.append(stroke(P('M%s %s Q%s %s %s %s' % (f(cx - w * .5), f(top + 26), f(cx), f(top + 16), f(cx + w * .55), f(top + 30))),
                      SAND_L, 2.4, .5))
    return d.part(sh, base, SAND_L, details=det, hl=(cx - w * .3, top + 18, w * .25, 6, -10))


def smooth(pts):
    """Catmull-Rom through pts -> cubic path segments (starting with M at pts[0])."""
    o = 'M%s %s ' % (f(pts[0][0]), f(pts[0][1]))
    for i in range(len(pts) - 1):
        p0, p1, p2 = pts[max(0, i - 1)], pts[i], pts[i + 1]
        p3 = pts[min(len(pts) - 1, i + 2)]
        o += 'C%s %s %s %s %s %s ' % (f(p1[0] + (p2[0] - p0[0]) / 6), f(p1[1] + (p2[1] - p0[1]) / 6),
                                      f(p2[0] - (p3[0] - p1[0]) / 6), f(p2[1] - (p3[1] - p1[1]) / 6), f(p2[0]), f(p2[1]))
    return o


def mound_path(x0, x1, top, seed=1, drop=34, n=7, bot=196, bump=4, foot=28):
    """A low irregular mound: crest at y=top in the middle, soft bumps, dipping toward the edges, flaring feet."""
    rnd = Rand(seed)
    cx, w = (x0 + x1) / 2, (x1 - x0) / 2
    pts = [(x0 - foot, bot)]
    for i in range(n + 1):
        x = x0 + i * (x1 - x0) / n
        t = (x - cx) / w
        y = top + drop * t ** 4 + (rnd() * 2 - 1) * bump * (1 - t * t) + (bump if i % 2 else 0) * (1 - abs(t))
        pts.append((x, min(y, bot - 8)))
    pts.append((x1 + foot, bot))
    return smooth(pts) + 'Z'


def mound(d, x0, x1, top, seed=1, base=SAND2, drop=34, bot=196, tex=True):
    """Opaque damp-sand mound with a dug-hollow shadow on top (fills an opening)."""
    cx, w = (x0 + x1) / 2, (x1 - x0) / 2
    det = grains(seed, (x0, top, x1, bot), int(w * .7), [SAND_L, SAND, WHITE], 1, 2.2, .6) if tex else []
    det.append(fill(E(cx, top + 14, w * .55, 8), SAND_L, .35))                       # the scooped hollow
    det.append(stroke(P('M%s %s Q%s %s %s %s' % (f(cx - w * .55), f(top + 16), f(cx), f(top + 6), f(cx + w * .55), f(top + 16))),
                      WHITE, 2, .4))
    return d.part(P(mound_path(x0, x1, top, seed, drop, bot=bot)), base, SAND_L, details=det,
                  hl=(cx - w * .4, top + 26, w * .2, 5, -10))


def sand_bits(d, pts):
    """Little flying sand clumps (motion cue on the open art)."""
    return [d.part(C(x, y, r), SAND2, SAND_L, ow=1.6, cel=False) for x, y, r in pts]


def whoosh(pts, col=SAND_L):
    return [stroke(P(p), col, 3, .75) for p in pts]


# ======================================================================= BARREL (sunny)
B_TOP, B_RIM, B_BELLY, B_BOT = 47, 52, 58, 194


def barrel_parts(d, cx, seed, top=B_TOP):
    """A fat wooden barrel standing on its end: body + lid (lists of parts)."""
    rim, belly, bot = B_RIM, B_BELLY, B_BOT
    y1 = top + 9
    body = P('M%s %s C%s %s %s %s %s %s Q%s %s %s %s C%s %s %s %s %s %s Z' % (
        f(cx - rim), f(y1), f(cx - belly), f(y1 + 40), f(cx - belly), f(bot - 46), f(cx - rim + 5), f(bot - 6),
        f(cx), f(bot + 6), f(cx + rim - 5), f(bot - 6), f(cx + belly), f(bot - 46), f(cx + belly), f(y1 + 40),
        f(cx + rim), f(y1)))
    det = []
    for t in (-.72, -.42, -.14, .14, .42, .72):
        det.append(stroke(P('M%s %s C%s %s %s %s %s %s' % (f(cx + t * rim), f(y1 + 6), f(cx + t * belly), f(y1 + 40),
                                                         f(cx + t * belly), f(bot - 46), f(cx + t * (rim - 5)), f(bot - 2))),
                          WOOD2, 2.4, .7))
    det += wood_grain(seed, (cx - belly, y1 + 10, cx + belly, bot - 10), 12, WOOD2, .45)
    for yy in (y1 + 26, bot - 34):                           # brass hoops (follow the bulge: a soft smile)
        det.append(stroke(P('M%s %s Q%s %s %s %s' % (f(cx - belly - 8), f(yy - 2), f(cx), f(yy + 10), f(cx + belly + 8), f(yy - 2))),
                          BRASS_L, 13))
        det.append(stroke(P('M%s %s Q%s %s %s %s' % (f(cx - belly - 8), f(yy - 3), f(cx), f(yy + 9), f(cx + belly + 8), f(yy - 3))),
                          BRASS, 8))
        det.append(stroke(P('M%s %s Q%s %s %s %s' % (f(cx - belly * .7), f(yy - 2), f(cx - belly * .35), f(yy + 3.5), f(cx - belly * .05), f(yy + 4.5))),
                          '#E9D29C', 2.4, .9))
        for dx in (-.55, .55):
            det.append(fill(C(cx + dx * belly, yy + 3.5 - abs(dx) * 3, 2), BRASS_L))
    det.append(fill(R(cx - belly, bot - 10, 2 * belly, 12), WOOD2, .35))
    b = d.part(body, WOOD, WOOD_L, details=det, hl=(cx - rim * .55, y1 + 56, 9, 30, -4))
    lid_det = [stroke(E(cx, y1, rim - 7, 5.6), WOOD2, 2.2, .8)]
    lid_det += [stroke(P('M%s %s L%s %s' % (f(cx + dx - 3), f(y1 - 9), f(cx + dx + 3), f(y1 + 9))), WOOD2, 1.6, .55)
                for dx in (-26, -9, 8, 25)]
    lid_det.append(fill(C(cx + 16, y1 + 1, 3.4), WOOD3, .8))
    lid = d.part(E(cx, y1, rim, 9), '#E8BE88', WOOD_L, cel=False, details=lid_det, hl=(cx - 20, y1 - 3, 14, 2.6, 0))
    return [b, lid]


def sack(d, cx, top, w=92, bot=194):
    """A slumped burlap sack (opaque filler behind the tipped barrel)."""
    sh = P('M%s %s C%s %s %s %s %s %s C%s %s %s %s %s %s Q%s %s %s %s C%s %s %s %s %s %s Z' % (
        f(cx - w / 2), f(bot), f(cx - w / 2 - 6), f(top + 20), f(cx - w * .4), f(top + 4), f(cx - 8), f(top + 6),
        f(cx - 4), f(top - 6), f(cx + 6), f(top - 6), f(cx + 8), f(top + 6),
        f(cx + w * .2), f(top + 4), f(cx + w * .2), f(top + 4),
        f(cx + w * .48), f(top + 4), f(cx + w / 2 + 6), f(top + 40), f(cx + w / 2), f(bot)))
    det = [stroke(P('M%s %s Q%s %s %s %s' % (f(cx - w * .3), f(top + 30), f(cx), f(top + 22), f(cx + w * .3), f(top + 30))),
                  ROPE_L, 5),
           stroke(P('M%s %s Q%s %s %s %s' % (f(cx - w * .3), f(top + 29), f(cx), f(top + 21), f(cx + w * .3), f(top + 29))),
                  ROPE, 3)]
    for k in range(-5, 6):
        det.append(stroke(P('M%s %s L%s %s' % (f(cx + k * 8), f(top + 36), f(cx + k * 9), f(bot))), BURLAP_L, 1.1, .35))
    for k in range(5):
        y = top + 50 + k * 26
        det.append(stroke(P('M%s %s L%s %s' % (f(cx - w), f(y), f(cx + w), f(y + 4))), BURLAP_L, 1.1, .3))
    return d.part(sh, BURLAP, BURLAP_L, details=det, hl=(cx - w * .25, top + 50, 8, 20, -6))


def barrel(open_):
    d = Doc()
    d.add(ground_shadow(4, 236))
    if not open_:
        d.add(*barrel_parts(d, 70, 3))
        d.add(*barrel_parts(d, 170, 4))
        d.add(glint(44, 62, 5), glint(196, 150, 4))
    else:
        d.add(sack(d, 146, 46, 124))
        d.add(d.group('rotate(-4 70 194)', barrel_parts(d, 70, 3)))
        # the front barrel tipped onto its bottom-right edge and rolled a little aside
        d.add(d.group('rotate(11 226 194) translate(-8 0)', barrel_parts(d, 170, 4)))
        d.add(*whoosh(['M150 30 q8 -8 16 -4', 'M164 18 q10 -8 20 -2']))
        d.add(*sand_bits(d, ((214, 188, 3.4), (230, 180, 2.6), (122, 190, 2.8))))
        d.add(glint(150, 64, 5))
    return d.svg()


# ======================================================================= PALM with fern clump (sunny)
def leaf(bx, by, tx, ty, w, bend=0.0):
    """A pointed leaf from base (bx,by) to tip (tx,ty), half-width w; bend > 0 curves it clockwise."""
    dx, dy = tx - bx, ty - by
    L = math.hypot(dx, dy)
    nx, ny = -dy / L, dx / L
    mx, my = bx + dx * .45 + nx * bend * L, by + dy * .45 + ny * bend * L
    return P('M%s %s Q%s %s %s %s Q%s %s %s %s Z' % (
        f(bx), f(by), f(mx + nx * w * 1.9), f(my + ny * w * 1.9), f(tx), f(ty),
        f(mx - nx * w * 1.9), f(my - ny * w * 1.9), f(bx), f(by)))


def leaf_vein(bx, by, tx, ty, w, bend=0.0, col=SAGE_L, op=.55):
    """Midrib + leaflet notches for leaf(); clipped detail."""
    dx, dy = tx - bx, ty - by
    L = math.hypot(dx, dy)
    nx, ny = -dy / L, dx / L
    mx, my = bx + dx * .45 + nx * bend * L, by + dy * .45 + ny * bend * L
    out = [stroke(P('M%s %s Q%s %s %s %s' % (f(bx), f(by), f(mx), f(my), f(tx), f(ty))), col, 2, op)]
    for k in range(1, 7):
        t = k / 7.0
        # point on the midrib (quadratic)
        px = (1 - t) ** 2 * bx + 2 * (1 - t) * t * mx + t * t * tx
        py = (1 - t) ** 2 * by + 2 * (1 - t) * t * my + t * t * ty
        r = w * 2.2 * (1 - abs(t - .45))
        for s in (-1, 1):
            out.append(stroke(P('M%s %s L%s %s' % (f(px), f(py), f(px + s * nx * r + dx / L * r * .55),
                                                 f(py + s * ny * r + dy / L * r * .55))), col, 1.5, op * .8))
    return out


FERN, FERN2, FERN_L = '#A9B57A', '#7E8F55', '#5E6B3E'     # olive-khaki fern (a green #4CC26B hat must pop)


def frond_fan(tips, base_y=200, spread=.38):
    """Fronds radiating from the clump's foot: each tip (tx, ty, w) gets a base under it, pulled to the middle."""
    out = []
    for tx, ty, w in tips:
        bx = 120 + (tx - 120) * spread
        bend = .05 * (1 if tx > 120 else -1 if tx < 120 else 0)
        out.append((bx, base_y, tx, ty, w, bend))
    return out


# back layer (darker, fills the notches of the front layer) and front layer: tips on a low dome,
# the lowest ones fanning out flat over the sand at the foot
CLUMP_BACK = frond_fan([(-4, 150, 13), (244, 150, 13), (8, 112, 15), (232, 112, 15), (22, 82, 16), (218, 82, 16),
                        (44, 60, 16), (196, 60, 16), (70, 50, 16), (170, 50, 16), (96, 45, 15), (144, 45, 15)], spread=.3)
CLUMP_FRONT = frond_fan([(-6, 186, 10), (246, 186, 10), (0, 130, 14), (240, 130, 14), (12, 96, 15), (228, 96, 15),
                         (30, 70, 16), (210, 70, 16), (56, 54, 16), (184, 54, 16), (82, 46, 16), (158, 46, 16),
                         (108, 42, 15), (132, 42, 15)], spread=.4)
CLUMP_MID = [(120, 200, 120, 40, 15, 0)]


def clump_part(d, back, front, core=True):
    """A dome-shaped fern clump built from overlapping frond silhouettes (jagged outline, merged outer stroke)."""
    fr_all = back + front
    shapes = [leaf(*fr[:6]) for fr in fr_all]
    if core:   # a hidden core so the notches between frond tips never open below the peek line
        shapes.insert(0, P('M4 200 C0 96 16 52 120 52 C224 52 240 96 236 200 Z'))
    det = []
    for fr in back:
        det.append(stroke(leaf(*fr[:6]), FERN_L, 3.4))
        det.append(fill(leaf(*fr[:6]), mix(FERN, FERN2, .55)))
        det += leaf_vein(*fr[:6], col=FERN_L, op=.5)
    for fr in sorted(front, key=lambda q: abs(q[2] - 120), reverse=True):
        det.append(stroke(leaf(*fr[:6]), FERN_L, 3.4))
        det.append(fill(leaf(*fr[:6]), FERN if (int(fr[2]) // 10) % 2 else mix(FERN, '#C2C48E', .35)))
        det += leaf_vein(*fr[:6], col=FERN_L, op=.55)
    det.append(fill(E(120, 198, 112, 12), FERN2, .5))
    return d.part(shapes, FERN2, FERN_L, cel=False, details=det, hl=[(76, 70, 6, 16, -35), (116, 58, 4, 12, 0)])


CROWN = [(197, 30, 150, 42, 8, .14), (197, 30, 154, 14, 8, -.1), (197, 30, 180, 4, 7, -.1), (197, 30, 214, 6, 7, .1),
         (197, 30, 232, 22, 8, .1), (197, 30, 230, 48, 8, -.14), (197, 30, 170, 50, 7, -.1)]


def palm_tree(d):
    """A short palm standing behind the clump on the right: trunk + crown kept inside the box (x 150..232, y 4..50)."""
    trunk = P('M186 176 C190 130 200 90 192 34 L203 33 C212 90 204 130 204 176 Z')
    rings = [stroke(P('M%s %s q8 3 14 0' % (f(190 + (2 if 60 < y < 130 else 0)), f(y))), WOOD2, 2.2, .8)
             for y in range(44, 176, 11)]
    out = [d.part(trunk, mix(WOOD, SAND2, .35), WOOD_L, details=rings, hl=(195, 80, 2, 24, 0))]
    det = []
    for fr in CROWN:
        det += leaf_vein(*fr, col=SAGE_L, op=.5)
    out.append(d.part([leaf(*fr) for fr in CROWN], SAGE, SAGE_L, shade=SAGE2, details=det))
    out.append(d.part([C(191, 37, 6), C(203, 37, 6), C(197, 43, 5.6)], '#9C7552', '#5E4328', ow=2,
                      over=[fill(C(189, 35, 1.8), WHITE, .5)]))
    return out


def palm(open_):
    d = Doc()
    d.add(ground_shadow(2, 238))
    d.add(*palm_tree(d))
    if not open_:
        d.add(clump_part(d, CLUMP_BACK, CLUMP_FRONT + CLUMP_MID))
        d.add(glint(100, 60, 4), glint(170, 80, 4))
    else:
        # fronds parted to the sides; a scuffed sand hollow where the friend crouched
        d.add(mound(d, 40, 200, 54, 21, drop=18))
        left = [fr for fr in CLUMP_BACK + CLUMP_FRONT if fr[2] < 120]
        right = [fr for fr in CLUMP_BACK + CLUMP_FRONT if fr[2] > 120]
        d.add(d.group('rotate(-15 60 200)', [clump_part(d, [fr for fr in left if fr in CLUMP_BACK],
                                                        [fr for fr in left if fr in CLUMP_FRONT], core=False)]))
        d.add(d.group('rotate(15 180 200)', [clump_part(d, [fr for fr in right if fr in CLUMP_BACK],
                                                        [fr for fr in right if fr in CLUMP_FRONT], core=False)]))
        d.add(*whoosh(['M70 40 q-8 -4 -14 2', 'M150 60 q8 -4 14 2'], FERN_L))
    return d.svg()


# ======================================================================= SHELL giant conch (breezy)
def conch_parts(d):
    body = P('''M16 164 C10 130 14 88 36 70 C52 58 80 58 110 58 L176 58 C206 58 226 74 232 98
                C238 122 236 148 228 166 C220 182 206 190 186 192 L56 194 C32 192 20 180 16 164 Z''')
    spire = P('M30 96 C20 100 8 108 2 116 C8 124 20 132 30 136 Z')
    knobs = [C(x, y, r) for x, y, r in ((46, 64, 9), (74, 56, 10), (104, 53, 10.5), (134, 52, 10.5), (164, 53, 10.5),
                                        (194, 62, 9.5))]
    knobs = [spire] + knobs
    det = []
    # soft peach bands following the whorl
    for k, y in enumerate((88, 112, 136, 160)):
        det.append(stroke(P('M24 %s C70 %s 150 %s 236 %s' % (f(y + 20), f(y - 6), f(y - 10), f(y + 4))),
                          mix(CORAL, CREAM, .45), 9, .8))
    # spire whorl lines (left end)
    det += [stroke(P('M10 110 Q16 116 10 122'), CORAL_L, 2.2, .7), stroke(P('M20 104 Q28 116 20 128'), CORAL_L, 2.4, .7),
            stroke(P('M32 96 Q44 116 32 138'), CORAL_L, 2.6, .7),
            stroke(P('M40 160 C34 130 44 96 70 80'), mix(CORAL, CORAL_L, .5), 2.2, .5)]
    det += grains(17, (14, 60, 230, 190), 26, [mix(CORAL, CORAL_L, .4)], 1, 2, .5)
    shell = d.part([body] + knobs, '#FBE6D0', CORAL_L, shade=mix('#FBE6D0', CORAL, .7), details=det,
                   hl=[(70, 84, 22, 8, -25), (112, 50, 5, 3, 0), (140, 49, 5, 3, 0)])
    # the aperture (opening) facing us at the lower right: flared coral lip with a deeper pink inside
    ap = P('M112 186 C120 150 150 120 196 112 C220 110 232 126 230 150 C228 172 210 188 186 192 Z')
    inner = P('M134 182 C142 156 164 136 196 130 C212 130 220 142 218 158 C214 174 200 184 180 186 Z')
    lip = d.part(ap, CORAL, CORAL_L, cel=False,
                 details=[fill(inner, mix(CORAL, '#D98E7A', .6)),
                          stroke(P('M150 178 C158 160 176 146 200 142'), mix(CORAL, CREAM, .5), 3, .7)],
                 hl=(190, 120, 16, 4, -10))
    return [shell, lip]


def shell(open_):
    d = Doc()
    d.add(ground_shadow(6, 236))
    if not open_:
        d.add(*conch_parts(d))
        d.add(glint(66, 80, 6), glint(208, 128, 4))
    else:
        d.add(mound(d, 30, 210, 50, 5, drop=14))
        # the conch rolled back onto its spire end: tipped up on the right
        d.add(d.group('translate(-10 -8) rotate(-15 14 160) scale(.94)', conch_parts(d)))
        d.add(*sand_bits(d, ((210, 186, 3.6), (226, 172, 2.8), (196, 192, 2.4))))
        d.add(*whoosh(['M200 74 q12 -2 18 8', 'M212 58 q12 0 16 10']))
        d.add(glint(60, 56, 6))
    return d.svg()


# ======================================================================= ROCK mossy boulder (breezy)
def boulder_parts(d, seed=1):
    rock_ = P('''M6 190 C0 150 2 86 22 68 C34 56 58 52 88 51 C116 50 150 50 174 52 C212 54 228 76 234 110
                 C240 142 238 172 230 190 Q228 196 218 196 L20 196 Q8 196 6 190 Z''')
    det = [fill(P('M30 150 C60 140 90 158 120 150 C150 142 180 160 230 150 L240 200 L0 200 Z'), ROCK2, .35),
           stroke(P('M60 110 C70 118 78 116 86 126'), ROCK_L, 2.6, .6),
           stroke(P('M168 96 C176 106 186 108 190 118'), ROCK_L, 2.6, .6),
           stroke(P('M118 132 l10 8 l-4 10'), ROCK_L, 2.4, .55)]
    det += grains(seed, (10, 60, 230, 194), 40, [ROCK2, '#CFCABF'], 1.2, 2.6, .6)
    out = [d.part(rock_, ROCK, ROCK_L, details=det, hl=[(56, 82, 22, 9, -30), (40, 120, 5, 12, -10)])]
    # moss cap on top (gives the level line) with soft drips
    moss = P('''M30 74 C34 62 46 56 60 54 C76 50 96 48 120 48 C150 48 182 50 202 66 C210 74 206 84 198 82 C192 92 182 92 178 82
                C170 90 160 90 156 80 C146 88 134 88 130 78 C120 88 106 88 102 78 C94 86 82 86 78 78
                C70 86 56 86 54 78 C48 86 38 86 36 80 C30 86 24 80 30 74 Z''')
    out.append(d.part(moss, MOSS, mix(SAGE_L, ROCK_L, .3), details=grains(seed + 3, (26, 48, 208, 90), 30, [SAGE2, '#C6D6AA'], 1, 2.2, .7),
                      hl=(96, 56, 26, 4, 0)))
    return out


def seagrass(d, x, s=1.0, flip=1):
    blades = [P('M%s 196 C%s %s %s %s %s %s C%s %s %s %s %s 196 Z' % (
        f(x + dx * s), f(x + dx * s + flip * 2), f(196 - h * s * .5), f(x + (dx + lean) * s), f(196 - h * s * .8),
        f(x + (dx + lean * 1.4) * s), f(196 - h * s), f(x + (dx + lean) * s + 3), f(196 - h * s * .7),
        f(x + dx * s + 6), f(196 - h * s * .4), f(x + dx * s + 5))) for dx, h, lean in ((0, 40, -10 * flip), (6, 52, 4 * flip), (12, 36, 12 * flip))]
    return d.part(blades, mix(SAGE, MOSS, .5), SAGE_L, cel=False, ow=2.6)


def rock(open_):
    d = Doc()
    d.add(ground_shadow(2, 238))
    if not open_:
        d.add(*boulder_parts(d))
        d.add(seagrass(d, 14, .9, -1), seagrass(d, 206, 1))
        d.add(glint(58, 98, 5))
    else:
        # a smaller back rock + sand heap the friend was tucked against
        d.add(mound(d, 30, 210, 48, 9, drop=14))
        d.add(d.part(P('M6 196 C0 130 8 64 64 54 C108 48 144 70 150 120 C154 160 150 196 150 196 Z'), mix(ROCK, ROCK2, .3),
                     ROCK_L, details=grains(4, (10, 56, 150, 196), 24, [ROCK2], 1.2, 2.4, .6) +
                     [fill(P('M20 92 C40 66 70 58 100 60 C90 70 60 72 40 96 Z'), MOSS, .9)], hl=(50, 90, 14, 6, -30)))
        # the boulder rolled aside to the right and tilted
        d.add(d.group('translate(46 22) rotate(16 228 196) scale(.82)', boulder_parts(d)))
        d.add(seagrass(d, 14, .9, -1))
        d.add(*whoosh(['M84 36 q-10 2 -14 12', 'M70 52 q-10 2 -12 10'], ROCK_L))
        d.add(*sand_bits(d, ((34, 186, 3.2), (20, 176, 2.4))))
    return d.svg()


# ======================================================================= BOAT upside-down rowboat (rain)
def hull_outer(d):
    """The upside-down hull: gunwale at the bottom, flat keel line on top."""
    hull = P('M12 168 L18 68 Q20 57 32 56 L196 49 C226 50 238 80 238 132 Q238 146 228 148 C170 160 90 168 22 172 Q12 172 12 168 Z')
    det = []
    for k, y in enumerate((80, 104, 128)):               # planks (strakes) sweep up into the bow
        det.append(stroke(P('M8 %s L150 %s C%s %s %s %s %s %s' % (f(y + 2), f(y - 4 - k * 2), f(190 + k * 4), f(y - 6 - k * 4),
                                                                f(218 + k * 4), f(y - 2 - k * 6), f(236), f(y + 14 - k * 10))),
                          WOOD2, 2.6, .75))
    det += wood_grain(7, (20, 60, 220, 160), 20, WOOD2, .4)
    gun = 'C170 150 90 158 0 162'
    det.append(fill(P('M240 132 ' + gun + ' L0 180 L240 180 Z'), SEAFOAM))                 # painted gunwale stripe
    det.append(stroke(P('M240 132 ' + gun), mix(SEAFOAM, '#5E8A84', .6), 2.2))
    det.append(stroke(P('M226 60 C236 80 238 110 236 146'), WOOD3, 3, .5))                  # the bow stem
    det += [fill(C(x, 74 + (x - 20) * -.02, 1.8), WOOD3, .7) for x in range(34, 170, 22)]  # rivets on a strake
    hl = [(60, 76, 34, 5, -2), (28, 110, 3, 24, 0)]
    keel = d.part(P('M22 62 Q24 50 34 50 L196 44 C210 44 220 50 226 60 L216 62 C210 56 204 54 194 54 L34 60 Z'),
                  mix(WOOD, WOOD2, .55), WOOD_L, cel=False)
    return [d.part(hull, WOOD, WOOD_L, details=det, hl=hl), keel]


def blocks(d):
    out = []
    for x0 in (34, 156):
        out.append(d.part(R(x0, 164, 50, 32, 4), mix(WOOD2, WOOD3, .25), WOOD3, cel=False,
                          details=wood_grain(x0, (x0, 166, x0 + 50, 194), 3, WOOD3, .5) +
                          [stroke(P('M%s 180 L%s 180' % (f(x0), f(x0 + 50))), WOOD3, 2, .5)]))
    return out


def boat(open_):
    d = Doc()
    d.add(ground_shadow(4, 236))
    # the shadowy gap under the gunwale, between the blocks (opaque)
    d.add(d.part(P('M28 166 L226 144 L226 196 L28 196 Z'), mix(SAND_W, WOOD3, .55), WOOD3, cel=False, ow=2,
                 details=[fill(E(122, 196, 84, 14), WOOD3, .35)]))
    d.add(*blocks(d))
    if not open_:
        d.add(*hull_outer(d))
        d.add(stroke(P('M228 146 C232 160 226 176 214 180 C204 184 200 176 206 170'), ROPE_L, 4.6),
              stroke(P('M228 146 C232 160 226 176 214 180 C204 184 200 176 206 170'), ROPE, 2.6))  # bow line
        d.add(glint(54, 72, 5), glint(190, 70, 4))
    else:
        # the hull lifted and tipped up like a lid (hinged on the left block): we see its dark inside
        d.add(mound(d, 34, 210, 50, 13, drop=16))
        d.add(d.group('rotate(-18 16 170)', hull_outer(d)))
        d.add(*whoosh(['M216 20 q10 4 12 14', 'M200 12 q12 2 16 12'], WOOD_L))
    return d.svg()


# ======================================================================= CRATES cargo stack (rain)
def crate(d, x, y, w, h, seed=1, lid=True):
    """A wooden cargo crate with a frame, planks and a diagonal brace."""
    t = max(8, min(w, h) * .13)
    det = [stroke(P('M%s %s L%s %s' % (f(x), f(y + k * h / 3), f(x + w), f(y + k * h / 3))), WOOD2, 2, .6) for k in (1, 2)]
    det += wood_grain(seed, (x, y, x + w, y + h), int(w * h / 900) + 2, WOOD2, .45)
    frame = P('M%s %s h%s v%s h%s Z M%s %s v%s h%s v%s Z' % (f(x), f(y), f(w), f(h), f(-w), f(x + t), f(y + t), f(h - 2 * t),
                                                           f(w - 2 * t), f(-(h - 2 * t))))
    det.append(paint(frame, 'fill="%s" fill-rule="evenodd"' % mix(WOOD, WOOD2, .45)))
    det.append(stroke(P('M%s %s L%s %s' % (f(x + t + 2), f(y + h - t - 2), f(x + w - t - 2), f(y + t + 2))), mix(WOOD, WOOD2, .45), t * .9))
    det.append(stroke(P('M%s %s L%s %s' % (f(x + t + 2), f(y + h - t - 2), f(x + w - t - 2), f(y + t + 2))), WOOD2, 1.4, .6))
    det += [fill(C(cx, cy, 1.9), WOOD3, .8) for cx in (x + t / 2, x + w - t / 2) for cy in (y + t / 2, y + h - t / 2)]
    return d.part(R(x, y, w, h, 3), WOOD, WOOD_L, details=det, hl=(x + w * .22, y + h * .3, w * .12, 5, -10))


def rope_band(x, y0, y1):
    return [stroke(P('M%s %s L%s %s' % (f(x), f(y0), f(x), f(y1))), ROPE_L, 8),
            stroke(P('M%s %s L%s %s' % (f(x), f(y0), f(x), f(y1))), ROPE, 5)] + \
           [stroke(P('M%s %s l5 -4' % (f(x - 2.5), f(y))), ROPE_L, 1.3) for y in range(int(y0) + 6, int(y1), 7)]


def straw(d, x0, x1, top, bot):
    cx = (x0 + x1) / 2
    sh = P(mound_path(x0, x1, top, 31, drop=18, n=9, bot=bot, bump=5))
    rnd = Rand(77)
    det = []
    for _ in range(40):
        x, y, a = x0 + rnd() * (x1 - x0), top + rnd() * (bot - top), rnd() * math.pi
        det.append(stroke(P('M%s %s l%s %s' % (f(x), f(y), f(math.cos(a) * 12), f(math.sin(a) * 6))), THATCH_L, 1.6, .7))
    over = [stroke(P('M%s %s l%s %s' % (f(x), f(y), f(dx), f(dy))), THATCH, 2.4) for x, y, dx, dy in
            ((cx - 30, top + 4, -8, -10), (cx + 10, top + 1, 4, -12), (cx + 34, top + 6, 10, -8))]
    return d.part(sh, THATCH, THATCH_L, details=det, over=over)


CR_BOT = (16, 126, 208, 70)   # x, y, w, h  (bottom wide crate)
CR_TOP = (26, 58, 190, 70)    # upper wide crate
CR_SMALL = (14, 16, 50, 44)   # little crate on top, left edge (keeps clear of the hidden face)


def crates(open_):
    d = Doc()
    d.add(ground_shadow(6, 234))
    d.add(crate(d, *CR_BOT, seed=2))
    d.add(*rope_band(176, 126, 196))
    if not open_:
        d.add(crate(d, *CR_TOP, seed=3))
        d.add(*rope_band(64, 58, 128))
        d.add(d.group('rotate(-4 39 60)', [crate(d, *CR_SMALL, seed=4)]))
        d.add(glint(48, 72, 4))
    else:
        # the open bottom crate overflowing with packing straw (opaque, up to the peek line)
        d.add(straw(d, 30, 210, 50, 134))
        # the upper crate slid off sideways to the right and tilted; the small one tumbled down to the sand
        d.add(d.group('translate(38 46) rotate(14 216 128) scale(.8)', [crate(d, *CR_TOP, seed=3), *rope_band(64, 58, 128)]))
        d.add(d.group('translate(-8 146) rotate(-18 39 22)', [crate(d, *CR_SMALL, seed=4)]))
        d.add(*whoosh(['M214 70 q10 6 10 16', 'M226 60 q8 6 8 14'], WOOD_L))
    return d.svg()


# ======================================================================= HUT bamboo beach hut (rainbow)
def hut_walls(d):
    walls = P('M32 196 L32 86 L208 86 L208 196 Z')
    det = []
    for x in range(32, 212, 16):                     # vertical bamboo poles with node rings
        det.append(fill(R(x + 1, 80, 14, 120, 6), mix(BAMBOO, SAND, .3) if (x // 16) % 2 else BAMBOO))
        det.append(stroke(P('M%s 80 L%s 200' % (f(x + 15), f(x + 15))), BAMBOO_L, 1.6, .8))
        for y in (106 + (x % 3) * 6, 148 + (x % 2) * 8):
            det.append(stroke(P('M%s %s L%s %s' % (f(x + 2), f(y), f(x + 14), f(y))), BAMBOO_L, 2, .8))
    det.append(stroke(P('M32 120 L208 120'), ROPE_L, 4.5))           # lashing rail
    det.append(stroke(P('M32 120 L208 120'), ROPE, 2.6))
    return d.part(walls, BAMBOO, BAMBOO_L, details=det, hl=(52, 140, 8, 34, 0))


def hut_roof(d):
    roof = P('M4 118 Q0 112 6 106 L38 48 Q42 42 50 42 L190 42 Q198 42 202 48 L234 106 Q240 112 236 118 Z')
    det = []
    for row, y in enumerate((56, 76, 96, 114)):      # overlapping rows of dried palm-leaf fringes
        x0 = 30 - row * 9
        x1 = 210 + row * 9
        n = int((x1 - x0) / 12)
        d_ = 'M%s %s ' % (f(x0), f(y - 14))
        for i in range(n):
            xa = x0 + i * (x1 - x0) / n
            xb = x0 + (i + 1) * (x1 - x0) / n
            d_ += 'L%s %s L%s %s ' % (f((xa + xb) / 2), f(y + 2 + (i % 2) * 3), f(xb), f(y - 4))
        d_ += 'L%s %s Z' % (f(x1), f(y - 14))
        det.append(fill(P(d_), mix(THATCH, THATCH_L, .18 * (row % 2))))
        det.append(stroke(P(d_), THATCH_L, 1.4, .7))
    det += [stroke(P('M%s %s l%s 10' % (f(x), f(y), f(dx))), THATCH_L, 1.2, .55)
            for x, y, dx in ((60, 50, -2), (100, 66, 1), (150, 70, 2), (184, 88, 3), (40, 92, -3), (120, 102, 0))]
    out = [d.part(roof, THATCH, THATCH_L, details=det, hl=(80, 52, 40, 4, 0))]
    # fresh sage leaves along the ridge
    ridge = [leaf(60, 44, 20, 40, 5, -.1), leaf(180, 44, 220, 40, 5, .1), leaf(120, 44, 80, 36, 5, -.08), leaf(120, 44, 160, 36, 5, .08)]
    out.append(d.part(ridge, SAGE, SAGE_L, cel=False, ow=2.2,
                      details=[stroke(P('M60 44 L22 40 M180 44 L218 40 M120 44 L82 37 M120 44 L158 37'), SAGE_L, 1.4, .6)]))
    return out


def hut_window(d):
    return d.part(R(52, 136, 34, 30, 4), mix(WOOD3, '#3E2A18', .3), WOOD_L, cel=False,
                  details=[fill(R(52, 136, 34, 30), '#F4D9A2', .25)],
                  over=[stroke(P('M69 136 L69 166 M52 151 L86 151'), BAMBOO_L, 5), stroke(P('M69 136 L69 166 M52 151 L86 151'), BAMBOO, 3),
                        stroke(R(52, 136, 34, 30, 4), BAMBOO_L, 5)])


DOOR = 'M122 196 L122 140 Q122 128 134 128 L162 128 Q174 128 174 140 L174 196 Z'


def hut(open_):
    d = Doc()
    d.add(ground_shadow(14, 226))
    d.add(hut_walls(d))
    d.add(hut_window(d))
    if not open_:
        det = [stroke(P('M%s 128 L%s 196' % (f(x), f(x))), WOOD2, 2, .6) for x in (135, 148, 161)]
        det += [stroke(P('M122 %s L174 %s' % (f(y), f(y))), ROPE, 3.6) for y in (146, 178)]
        d.add(d.part(P(DOOR), WOOD, WOOD_L, details=det, over=[d.part(C(166, 164, 3.4), BRASS, BRASS_L, ow=1.4, cel=False)]))
        d.add(*hut_roof(d))
        d.add(glint(40, 66, 5))
    else:
        d.add(d.part(P(DOOR), '#4A3422', WOOD3, cel=False, details=[fill(E(148, 198, 22, 26), '#3A2818')]))
        # the woven door swung wide on its right hinge
        det = [stroke(P('M%s 124 L%s 194' % (f(x), f(x))), WOOD2, 2, .6) for x in (180, 188)]
        d.add(d.part(P('M174 196 L174 132 C178 124 192 120 196 126 L196 190 Z'), WOOD, WOOD_L, details=det,
                     over=[d.part(C(190, 162, 3), BRASS, BRASS_L, ow=1.2, cel=False)]))
        # the shady attic inside, seen under the lifted roof (opaque up to the peek line)
        d.add(d.part(P('M24 112 L50 40 L190 40 L216 112 Z'), mix(WOOD3, BAMBOO_L, .35), WOOD3, cel=False,
                     details=[stroke(P('M50 40 L80 112 M120 40 L120 112 M190 40 L160 112'), mix(BAMBOO_L, WOOD3, .3), 4)]))
        # the thatch roof lifted off the left eave and tipped up
        d.add(d.group('translate(0 -12) rotate(-9 4 116)', hut_roof(d)))
        d.add(*whoosh(['M22 70 q-8 -6 -6 -16', 'M10 84 q-8 -4 -6 -14'], THATCH_L))
    return d.svg()


# ======================================================================= SANDCASTLE (rainbow)
def merlons(x0, x1, top, h=10, n=None, gap=None):
    """Battlement path: notched top from x0 to x1 (teeth up to y=top, notches h deep)."""
    n = n or max(3, int((x1 - x0) / 20))
    wseg = (x1 - x0) / (2 * n - 1)
    d = 'M%s %s ' % (f(x0), f(top + 4))
    for i in range(2 * n - 1):
        xa, xb = x0 + i * wseg, x0 + (i + 1) * wseg
        if i % 2 == 0:
            d += 'Q%s %s %s %s L%s %s Q%s %s %s %s ' % (f(xa), f(top), f(xa + 4), f(top), f(xb - 4), f(top), f(xb), f(top), f(xb), f(top + 4))
        else:
            d += 'L%s %s Q%s %s %s %s ' % (f(xa), f(top + h), f((xa + xb) / 2), f(top + h + 2), f(xb), f(top + h))
    return d


def sand_details(seed, box, n=40):
    return grains(seed, box, n, [SAND_L, WHITE, SAND_W], 1, 2.2, .55)


def castle_wall(d, top=50, bot=196, x0=30, x1=210, seed=1, base=SAND):
    d_ = merlons(x0, x1, top, 6, 6) + 'L%s %s L%s %s Z' % (f(x1), f(bot), f(x0), f(bot))
    det = sand_details(seed, (x0, top, x1, bot), 50)
    det += [stroke(P('M%s %s Q%s %s %s %s' % (f(x0), f(y), f((x0 + x1) / 2), f(y + 4), f(x1), f(y))), SAND_L, 2, .45)
            for y in (100, 140)]                                    # bucket ridges
    det.append(fill(P('M100 196 L100 168 Q100 150 120 150 Q140 150 140 168 L140 196 Z'), mix(SAND_W, SAND_L, .5)))  # gate
    for x, y, c in ((76, 120, CORAL), (166, 124, CREAM), (120, 110, mix(CORAL, CREAM, .5))):   # pressed-in shells
        det.append(fill(P('M%s %s q6 -10 12 0 Z' % (f(x - 6), f(y))), c))
        det.append(stroke(P('M%s %s q6 -10 12 0 Z M%s %s l0 -6' % (f(x - 6), f(y), f(x), f(y))), CORAL_L, 1.2, .8))
    return d.part(P(d_), base, SAND_L, shade=SAND2, details=det, hl=(70, 80, 16, 6, -10))


def tower(d, cx, top, w=40, bot=196, seed=1, stick=False):
    x0, x1 = cx - w / 2, cx + w / 2
    body = merlons(x0 - 4, x1 + 4, top, 7, 2) + 'L%s %s L%s %s L%s %s L%s %s Z' % (
        f(x1 + 4), f(top + 16), f(x1), f(bot), f(x0), f(bot), f(x0 - 4), f(top + 16))
    det = sand_details(seed, (x0, top, x1, bot), 30)
    det.append(fill(R(x0 - 6, top + 14, w + 12, 6), SAND2))                      # the bucket rim
    det += [stroke(P('M%s %s L%s %s' % (f(x0), f(y), f(x1), f(y))), SAND_L, 2, .45) for y in (top + 60, top + 100)]
    det.append(fill(P('M%s %s q6 -12 12 0 Z' % (f(cx - 6), f(top + 46))), mix(SAND_W, SAND_L, .5)))   # arrow-slit window
    out = []
    if stick:                                                    # a tiny driftwood stick on top (no flag)
        out.append(d.part(R(cx - 2, top - 20, 4.5, 24, 2, 8), WOOD2, WOOD3, cel=False, ow=1.6))
    out.append(d.part(P(body), SAND, SAND_L, shade=SAND2, details=det, hl=(cx - w * .25, top + 40, 5, 18, 0)))
    return out


def sandcastle(open_):
    d = Doc()
    d.add(ground_shadow(2, 238))
    mound = P('M2 196 C8 178 30 172 60 172 L180 172 C210 172 232 178 238 196 Z')
    mound_p = d.part(mound, SAND2, SAND_L, cel=False, details=grains(8, (2, 172, 238, 196), 30, [SAND_L, WHITE], 1, 2, .5))
    if not open_:
        d.add(castle_wall(d))
        d.add(*tower(d, 24, 24, seed=2, stick=True))
        d.add(*tower(d, 216, 28, seed=3))
        d.add(mound_p)
        d.add(glint(30, 70, 4))
    else:
        # the shady back wall (inside of the castle) stays; the front wall crumbled into a heap; towers tipped apart
        d.add(castle_wall(d, top=48, x0=30, x1=210, seed=5, base=SAND_W))
        d.add(d.group('rotate(-6 2 196)', tower(d, 24, 24, seed=2, stick=True)))
        d.add(d.group('rotate(6 238 196)', tower(d, 216, 28, seed=3)))
        rub = P('M24 196 C30 168 50 150 70 154 C78 136 96 132 106 144 C116 130 136 130 144 144 C156 134 176 140 178 156 '
                'C196 152 212 168 216 196 Z')
        d.add(d.part(rub, SAND, SAND_L, shade=SAND2, details=sand_details(12, (24, 130, 216, 196), 40), hl=(80, 158, 14, 5, -10)))
        d.add(*sand_bits(d, ((62, 130, 6), (172, 126, 5.4), (120, 118, 4.4), (92, 112, 3), (150, 108, 3.2))))
        d.add(d.part(mound, SAND2, SAND_L, cel=False, details=grains(8, (2, 172, 238, 196), 30, [SAND_L, WHITE], 1, 2, .5)))
    return d.svg()


BUILDERS = {'barrel': barrel, 'palm': palm, 'shell': shell, 'rock': rock, 'boat': boat, 'crates': crates,
            'hut': hut, 'sandcastle': sandcastle}


def main():
    os.makedirs(OUT, exist_ok=True)
    for k in OLD:                       # the forked candy / camp places are gone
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
