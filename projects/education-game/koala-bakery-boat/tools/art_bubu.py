#!/usr/bin/env python3
"""Character art generator for Bubu's Teacup Boat (character artist A). 100 % original vector art.

Writes (relative to game/assets/default/):
  characters/bubu_{idle,blink,talk,happy,cheer,think,oops,honk,spray,wave,giggle,hand}.svg   0 0 300 300
        Bubu, a baby koala baker, SEATED in her teacup boat (the cup's front wall hides her lower body), 3/4 view
        facing RIGHT. SEAT ANCHOR (150, 250) = the bottom of her bottom. Torso, chest patch and neckerchief are
        identical in every frame; only the head (face, tilt) and the arms change.
  characters/bubu_title.svg      0 0 300 360   standing, waving, holding a vanilla cupcake; feet (150, 350)
  characters/cart_back.svg, cart_front.svg  0 0 340 240  the teacup boat halves facing RIGHT, ground anchor (170, 232)
                                = the waterline centre, paddle wheels not drawn (back = the inside of the cup + the
                                back rim + the straw-mast clip; front = handle, cargo saucer, the cup's front wall with
                                its gold rim and sage-leaf band, the big saucer at the waterline)
  characters/wheel.svg           0 0 80 80     round shortbread paddle wheel with 6 paddles, centre (40, 40), r 38
  characters/mouse.svg, mouse_wave.svg       0 0 140 120   a tiny hamster peeking out of a sage tea tin, feet (70, 114)
  characters/bird.svg, bird_sing.svg         0 0 120 100   a round little sparrow on the sill, anchor (60, 94)
  icon.svg                       0 0 512 512   Bubu in her teacup boat on a milk canal + a cupcake house, full bleed
Also writes game/js/bubu_points.js (KB.RIN_POINTS).

Bubu is drawn at the SAME scale as the boat: 1 Bubu unit = 1 cart unit. Put Bubu's seat anchor (150, 250) on cart.seat,
i.e. translate the Bubu frame by (cart.seat - seat) in cart coordinates.

Usage: python3 tools/art_bubu.py   then   node tools/bubu_sheet.js
Style (docs/DESIGN.md sections 0.2 and 3): flat cartoon, ~4 px outline in a darker tone of the fill (never black),
one-step cel shade (lower right) + one soft highlight (upper left); no <text>/fonts/scripts/external refs, no filters.
Deterministic: re-running gives byte-identical files.
"""
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'game', 'assets', 'default')
JS_OUT = os.path.join(ROOT, 'game', 'js', 'bubu_points.js')
LW = 4.6  # outline width at viewBox 300 (= 4 px at 256)

P = {  # DESIGN.md section 0.2 (exact hex) — never an answer colour
    # Bubu (fur HSV saturation 0.08: grey, never blue / purple)
    'fur': '#A9ACB8', 'furSh': '#8C8F9E', 'furLine': '#5F6273', 'furHi': '#C2C5CF',
    'fluff': '#F4EFE8', 'fluffSh': '#DDD7CE', 'nose': '#4A4250', 'noseHi': '#8A8290',
    'eye': '#2E2836', 'white': '#FFFFFF', 'cheek': '#F2B3B0', 'mouth': '#6E3A48', 'tongue': '#F08E9A',
    'hat': '#FFFDF6', 'hatSh': '#ECE6DA', 'hatLine': '#BDB3A3',
    'kerch': '#DCE3C8', 'kerchSh': '#C5CEAD', 'kerchLine': '#8E9878',
    # teacup boat
    'cup': '#FBF8F2', 'cupSh': '#E4DED2', 'cupLine': '#8E857A', 'cupIn': '#EFE9DE', 'cupInSh': '#DCD4C6',
    'gold': '#D8B65E', 'goldSh': '#B8964A', 'leaf': '#B5C79A', 'leafSh': '#94A87A', 'vine': '#A3B489',
    'saucer': '#F3EEE4', 'saucerSh': '#DDD6C8',
    'straw': '#FFF4D6', 'caramel': '#C9925A', 'caramelLine': '#8E6238',
    # shortbread paddle wheel
    'bisc': '#E8C27E', 'biscSh': '#D3A863', 'biscLine': '#9A7444', 'biscHi': '#F3D69E',
    # vanilla cupcake (title) + sprinkle shaker
    'van': '#F3E2C2', 'vanSh': '#E2CBA2', 'vanLine': '#A88C62', 'liner': '#EAD3AE', 'linerSh': '#D3B68A',
    'linerLine': '#9A7650', 'sprA': '#F2C6C6', 'sprB': '#CFE3C2', 'sprC': '#F5E2A8', 'jar': '#F7F2E8',
    # hamster + tea tin
    'ham': '#E2B98A', 'hamSh': '#C99E6E', 'hamLine': '#8A6440', 'hamCream': '#FBF1E2', 'hamNose': '#D98C8C',
    'tin': '#A9BF92', 'tinSh': '#8FA67A', 'tinLine': '#5F7148', 'tinHi': '#C7D6B4',
    # sparrow
    'spar': '#B88E6A', 'sparSh': '#9C7556', 'sparLine': '#6A4C34', 'sparCream': '#F3E6D2', 'sparCap': '#8E6A4E',
    'beak': '#D9A866', 'beakLine': '#9A7444',
    # cupcake house (icon only)
    'frost': '#FFF3DC', 'frostSh': '#F0DDBB', 'frostLine': '#B79A70', 'cherry': '#C8475A', 'pier': '#C9A06E',
    'glow': '#FFE7A8',
}

# ------------------------------------------------------------------ geometry (Bubu frame 300 x 300)
SEAT = (150, 250)
TORSO = (150, 214, 54, 36)         # torso ellipse (bottom = 250 = seat)
HEAD = (162, 122, 68, 58)          # head ellipse
NECK = (160, 172)                  # head tilt pivot
EYE_N = (164, 116, 8.5, 10.5)
EYE_F = (214, 110, 7, 9)
NOSE = (192, 136, 14, 18)
MOUTH = (190, 165)
CHEEK_N = (144, 146, 12, 7.5)
CHEEK_F = (220, 137, 6, 4.5)
EARS = {'n': (102, 82, 37), 'f': (220, 70, 30)}   # centre, radius
SH_N = (186, 192)                  # near shoulder (front of the chest)
SH_F = (118, 194)                  # far shoulder (behind the body)

# ------------------------------------------------------------------ teacup boat (cart 340 x 240)
CUP = (180, 128, 102, 17)          # rim ellipse cx, cy, rx, ry
CUP_BOT = 220                      # bottom of the cup (foot)
CART_SEAT = (196, 174)
RIN_OFF = (CART_SEAT[0] - SEAT[0], CART_SEAT[1] - SEAT[1])     # (+46, -70)
GROUND = (170, 232)                                              # the waterline centre
SAUCER = (176, 223, 142, 11)
WHEELS = [(108, 204, 27), (256, 204, 27)]                        # centre x, y, radius in cart coords
TRAY = (44, 128)                                                 # bottom-centre of the cargo (the little cargo saucer)
ANTENNA = (98, 116)                                              # straw-mast root (in its clip on the back of the rim)
RIM_N = lambda x: CUP[1] + CUP[3] * math.sqrt(max(0.0, 1 - ((x - CUP[0]) / CUP[2]) ** 2))   # front rim y at x (cart)
PAW_REST = (229, 202)              # paws resting on the front rim (Bubu frame)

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


def poly_d(pts):
    return 'M' + ' L'.join(f'{f(x)},{f(y)}' for x, y in pts) + ' Z'


def ptsd(pts, close=True):
    """Smooth path through points (Catmull-Rom -> cubic Bezier)."""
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


def ell_d(cx, cy, rx, ry):
    """Ellipse as a clockwise (screen) path, the same winding as tube() so a nonzero union has no holes."""
    return (f'M{f(cx - rx)},{f(cy)} A{f(rx)},{f(ry)} 0 1 1 {f(cx + rx)},{f(cy)} '
            f'A{f(rx)},{f(ry)} 0 1 1 {f(cx - rx)},{f(cy)} Z')


def rrect_d(x0, y0, x1, y1, r):
    return (f'M{f(x0 + r)},{f(y0)} L{f(x1 - r)},{f(y0)} Q{f(x1)},{f(y0)} {f(x1)},{f(y0 + r)} L{f(x1)},{f(y1 - r)} '
            f'Q{f(x1)},{f(y1)} {f(x1 - r)},{f(y1)} L{f(x0 + r)},{f(y1)} Q{f(x0)},{f(y1)} {f(x0)},{f(y1 - r)} '
            f'L{f(x0)},{f(y0 + r)} Q{f(x0)},{f(y0)} {f(x0 + r)},{f(y0)} Z')


def catmull(pts, per=10):
    out = []
    n = len(pts)
    for i in range(n - 1):
        p0 = pts[max(i - 1, 0)]
        p1, p2 = pts[i], pts[i + 1]
        p3 = pts[min(i + 2, n - 1)]
        for k in range(per):
            t = k / per
            t2, t3 = t * t, t * t * t
            out.append(tuple(0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2
                                    + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3) for j in (0, 1)))
    out.append(pts[-1])
    return out


def area(pts):
    return sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts)))


def tube_pts(cl_pts, w0, w1, prof=None):
    """Closed outline of a tube along a Catmull-Rom centreline with a round cap at the tip; clockwise.
    prof(t) -> width multiplier (default linear w0 -> w1)."""
    c = catmull(cl_pts)
    L = [0.0]
    for i in range(1, len(c)):
        L.append(L[-1] + math.dist(c[i], c[i - 1]))
    tot = L[-1] or 1
    left, right = [], []
    for i, p in enumerate(c):
        a = c[max(i - 1, 0)]
        b = c[min(i + 1, len(c) - 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        dl = math.hypot(dx, dy) or 1
        nx, ny = -dy / dl, dx / dl
        t = L[i] / tot
        w = prof(t) if prof else (w0 + (w1 - w0) * t)
        left.append((p[0] + nx * w / 2, p[1] + ny * w / 2))
        right.append((p[0] - nx * w / 2, p[1] - ny * w / 2))
    tip, a = c[-1], c[-2]
    ang0 = math.atan2(left[-1][1] - tip[1], left[-1][0] - tip[0])
    rr = math.dist(left[-1], tip)
    fw = math.atan2(tip[1] - a[1], tip[0] - a[0])
    s = 1 if math.sin(fw - ang0) > 0 else -1
    cap = [(tip[0] + rr * math.cos(ang0 + s * math.pi * k / 12), tip[1] + rr * math.sin(ang0 + s * math.pi * k / 12))
           for k in range(1, 12)]
    pts = left + cap + right[::-1]
    if area(pts) < 0:
        pts = pts[::-1]
    return pts, c


def tube_d(cl_pts, w0, w1, prof=None):
    return poly_d(tube_pts(cl_pts, w0, w1, prof)[0])


def star_pts(cx, cy, ro, ri, rot0=-90, n=5):
    out = []
    for k in range(2 * n):
        a = math.radians(rot0 + k * 180 / n)
        r = ro if k % 2 == 0 else ri
        out.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return out


def round_star_d(cx, cy, ro, ri, rot0=-90, n=5, k=0.42):
    """A chubby star: every corner rounded with a quadratic curve (k = how much of each edge the rounding eats)."""
    pts = star_pts(cx, cy, ro, ri, rot0, n)
    m = len(pts)
    d = ''
    for i in range(m):
        p0, p1, p2 = pts[i - 1], pts[i], pts[(i + 1) % m]
        a = (p1[0] + (p0[0] - p1[0]) * k * 0.5, p1[1] + (p0[1] - p1[1]) * k * 0.5)
        b = (p1[0] + (p2[0] - p1[0]) * k * 0.5, p1[1] + (p2[1] - p1[1]) * k * 0.5)
        d += (f'M{f(a[0])},{f(a[1])}' if i == 0 else f' L{f(a[0])},{f(a[1])}') + f' Q{f(p1[0])},{f(p1[1])} {f(b[0])},{f(b[1])}'
    return d + ' Z'


def twinkle_d(cx, cy, r):
    """Four-point twinkle."""
    q = r * 0.28
    return (f'M{f(cx)},{f(cy - r)} Q{f(cx + q)},{f(cy - q)} {f(cx + r)},{f(cy)} Q{f(cx + q)},{f(cy + q)} {f(cx)},{f(cy + r)} '
            f'Q{f(cx - q)},{f(cy + q)} {f(cx - r)},{f(cy)} Q{f(cx - q)},{f(cy - q)} {f(cx)},{f(cy - r)} Z')


class Doc:
    """Collects <defs> with unique ids (the prefix lets several drawings share one file, e.g. the icon)."""

    def __init__(self, prefix='t'):
        self.prefix, self.defs, self.n = prefix, [], 0

    def uid(self, k='g'):
        self.n += 1
        return f'{self.prefix}{k}{self.n}'

    def add(self, kind, inner, attrs=''):
        i = self.uid(kind[0])
        self.defs.append(f'<{kind} id="{i}" {attrs}>{inner}</{kind}>')
        return i

    def clip(self, inner):
        return self.add('clipPath', inner)

    def solid(self, d, base, shade, line, dx=-10, dy=-9, w=LW, hi='', inner=''):
        """Union-outlined cel-shaded shape: a thick stroke underneath (only the silhouette shows), then the shade
        colour, then the base colour shifted up-left inside a clip (+ highlight / inner details in the clip)."""
        cid = self.clip(f'<path d="{d}"/>')
        o = path(d, f'fill="{line}" stroke="{line}" stroke-width="{f(2 * w)}" stroke-linejoin="round"') if w else ''
        o += path(d, f'fill="{shade}"')
        o += (f'<g clip-path="url(#{cid})"><path d="{d}" fill="{base}" transform="translate({f(dx)},{f(dy)})"/>'
              f'{hi}{inner}</g>')
        return o

    def text(self):
        return ''.join(self.defs)


def g(inner, tr):
    return f'<g transform="{tr}">{inner}</g>' if tr else inner




def fluff_pts(cx, cy, rx, ry, n=12, amp=0.07, rot0=0, lo=None):
    """Points of a softly scalloped ellipse (fur / frosting). lo=(a0, a1) in degrees: only bump inside that arc."""
    pts = []
    for k in range(2 * n):
        a = rot0 + k * 180 / n
        aa = a % 360
        bump = lo is None or (lo[0] <= aa <= lo[1])
        m = (1 + amp if k % 2 == 0 else 1 - amp * 0.25) if bump else 1
        pts.append((cx + rx * m * math.cos(math.radians(a)), cy + ry * m * math.sin(math.radians(a))))
    return pts


def fluff_d(*a, **k):
    pts = fluff_pts(*a, **k)
    if area(pts) < 0:
        pts = pts[::-1]
    return ptsd(pts)


# ======================================================================= Bubu: face parts
def eyes(kind, look=(0, 0)):
    o = ''
    for (cx, cy, rx, ry) in (EYE_N, EYE_F):
        if kind == 'open':
            o += ell(cx, cy, rx, ry, f'fill="{P["eye"]}"')
            o += circ(cx - rx * 0.28 + look[0], cy - ry * 0.38 + look[1], rx * 0.46, f'fill="{P["white"]}"')
            o += circ(cx + rx * 0.36 + look[0] * 0.5, cy + ry * 0.4 + look[1] * 0.5, rx * 0.2, f'fill="{P["white"]}"')
        elif kind == 'shut':            # gentle closed arcs (blink)
            o += path(f'M{f(cx - rx)},{f(cy + 1)} Q{f(cx)},{f(cy + ry * 0.8)} {f(cx + rx)},{f(cy + 1)}', st(P['eye'], 4))
        elif kind == 'happy':           # ^^
            o += path(f'M{f(cx - rx)},{f(cy + 4)} Q{f(cx)},{f(cy - ry * 1.05)} {f(cx + rx)},{f(cy + 4)}', st(P['eye'], 4.4))
    return o


def brows(kind):
    if kind == 'up':          # curious / "hmm?"
        return (path('M152,96 Q163,87 175,93', st(P['furLine'], 3.4)) +
                path('M205,90 Q214,84 223,89', st(P['furLine'], 3)))
    if kind == 'think':
        return (path('M153,99 Q164,95 175,99', st(P['furLine'], 3.4)) +
                path('M205,89 Q214,82 223,88', st(P['furLine'], 3)))
    return ''


def nose():
    x, y, rx, ry = NOSE
    d = (f'M{f(x)},{f(y - ry)} C{f(x + rx * 1.1)},{f(y - ry)} {f(x + rx * 1.05)},{f(y + ry * 0.55)} {f(x)},{f(y + ry)} '
         f'C{f(x - rx * 1.05)},{f(y + ry * 0.55)} {f(x - rx * 1.1)},{f(y - ry)} {f(x)},{f(y - ry)} Z')
    return (path(d, fl(P['nose'], '#3A3340', 2.6)) +
            ell(x - 4.5, y - 8, 3.6, 5.2, f'fill="{P["noseHi"]}" opacity="0.85" transform="rotate(-14 {f(x - 4.5)} {f(y - 8)})"') +
            circ(x - 5, y - 10, 1.6, f'fill="{P["white"]}" opacity="0.9"'))


def mouth(kind):
    x, y = MOUTH
    o = ''
    if kind == 'smile':
        o = path(f'M{f(x - 10)},{f(y - 3)} Q{f(x - 5)},{f(y + 4)} {f(x)},{f(y - 1)} Q{f(x + 5)},{f(y + 4)} {f(x + 10)},{f(y - 3)}',
                 st(P['mouth'], 3))
    elif kind == 'talk':
        o = ell(x, y + 2, 7, 7.5, fl(P['mouth'], P['mouth'], 2)) + ell(x + 0.5, y + 6, 4.2, 2.8, f'fill="{P["tongue"]}"')
    elif kind == 'big':
        d = (f'M{f(x - 12)},{f(y - 3)} Q{f(x)},{f(y + 1)} {f(x + 12)},{f(y - 3)} Q{f(x + 10)},{f(y + 13)} {f(x)},{f(y + 13)} '
             f'Q{f(x - 10)},{f(y + 13)} {f(x - 12)},{f(y - 3)} Z')
        o = path(d, fl(P['mouth'], P['mouth'], 2.2)) + ell(x, y + 8, 5.5, 3.4, f'fill="{P["tongue"]}"')
    elif kind == 'o':
        o = ell(x, y + 2, 4.5, 5.5, fl(P['mouth'], P['mouth'], 2))
    elif kind == 'honk':
        o = ell(x + 1, y + 2, 7.5, 9, fl(P['mouth'], P['mouth'], 2)) + ell(x + 1, y + 7, 4.2, 3, f'fill="{P["tongue"]}"')
    elif kind == 'wavy':
        o = path(f'M{f(x - 10)},{f(y + 1)} Q{f(x - 5)},{f(y - 3)} {f(x)},{f(y + 1)} Q{f(x + 5)},{f(y + 5)} {f(x + 10)},{f(y)}',
                 st(P['mouth'], 3))
    return o


def cheeks(big=False):
    k = 1.2 if big else 1.0
    return (ell(CHEEK_N[0], CHEEK_N[1], CHEEK_N[2] * k, CHEEK_N[3] * k, f'fill="{P["cheek"]}" opacity="0.9"') +
            ell(CHEEK_F[0], CHEEK_F[1], CHEEK_F[2] * k, CHEEK_F[3] * k, f'fill="{P["cheek"]}" opacity="0.85"'))


def ear(doc, key):
    cx, cy, r = EARS[key]
    d = fluff_d(cx, cy, r, r * 0.94, n=9, amp=0.075, rot0=10)
    tw = 1 if key == 'n' else -1      # the fluff leans toward the outside of the head
    inner = path(fluff_d(cx - tw * r * 0.1, cy + r * 0.06, r * 0.62, r * 0.6, n=8, amp=0.12, rot0=0), f'fill="{P["fluff"]}"')
    inner += path(fluff_d(cx - tw * r * 0.04, cy + r * 0.18, r * 0.34, r * 0.3, n=6, amp=0.1), f'fill="{P["fluffSh"]}" opacity="0.7"')
    # a few fluffy tufts sticking out of the rim
    for a in ((200, 235, 270) if key == 'n' else (250, 290, 325)):
        x0, y0 = cx + r * 0.55 * math.cos(math.radians(a)), cy + r * 0.55 * math.sin(math.radians(a))
        x1, y1 = cx + r * 0.9 * math.cos(math.radians(a)), cy + r * 0.9 * math.sin(math.radians(a))
        inner += path(f'M{f(x0)},{f(y0)} L{f(x1)},{f(y1)}', st(P['fluff'], 5))
    return doc.solid(d, P['fur'], P['furSh'], P['furLine'], dx=-6, dy=-5, w=LW * 0.9, inner=inner)


def hat(doc):
    """A tiny white baker's toque sitting jauntily on the crown."""
    band = rrect_d(146, 52, 184, 66, 4)
    puff = ell_d(152, 45, 11, 10) + ' ' + ell_d(166, 39, 13, 12) + ' ' + ell_d(180, 45, 11, 10)
    o = doc.solid(puff, P['hat'], P['hatSh'], P['hatLine'], dx=-3, dy=-3, w=3.4,
                  inner=path('M158,40 Q164,32 172,33', st(P['white'], 3)))
    o += doc.solid(band, P['hat'], P['hatSh'], P['hatLine'], dx=-2, dy=-2, w=3.4,
                   inner=path('M156,54 L156,64 M166,54 L166,64 M176,54 L176,64', st(P['hatSh'], 2)))
    return g(o, 'rotate(9 165 62)')


def head(doc, face, tilt=0):
    """Ears + head (cheek fluff in one outline) + chin fluff + face + hat."""
    cx, cy, rx, ry = HEAD
    o = ear(doc, 'f') + ear(doc, 'n')
    d = fluff_d(cx, cy, rx, ry, n=16, amp=0.03, rot0=0, lo=(25, 165))
    hi = ell(130, 90, 26, 14, f'fill="{P["furHi"]}" opacity="0.85" transform="rotate(-28 130 90)"')
    inner = (path(fluff_d(190, 168, 26, 13, n=7, amp=0.12, rot0=0, lo=(10, 170)), f'fill="{P["fluff"]}" opacity="0.95"') +
             path('M150,72 Q156,64 165,66', st(P['furSh'], 3)))
    o += doc.solid(d, P['fur'], P['furSh'], P['furLine'], dx=-9, dy=-8, hi=hi, inner=inner)
    o += cheeks(face.get('cheeks', False))
    o += eyes(face.get('eyes', 'open'), face.get('look', (0, 0)))
    o += brows(face.get('brows', ''))
    o += mouth(face.get('mouth', 'smile'))
    o += nose()
    o += hat(doc)
    if tilt:
        o = g(o, f'rotate({f(tilt)} {NECK[0]} {NECK[1]})')
    return o


def torso(doc, cx=TORSO[0], cy=TORSO[1], rx=TORSO[2], ry=TORSO[3]):
    d = ell_d(cx, cy, rx, ry)
    chest = path(fluff_d(cx + 22, cy - 12, rx * 0.36, ry * 0.6, n=7, amp=0.08), f'fill="{P["fluff"]}"')
    chest += path(f'M{f(cx + 12)},{f(cy - 2)} Q{f(cx + 22)},{f(cy + 3)} {f(cx + 32)},{f(cy - 2)}',
                  st(P['fluffSh'], 2.4))
    hi = ell(cx - rx * 0.45, cy - ry * 0.45, rx * 0.3, ry * 0.18, f'fill="{P["furHi"]}" opacity="0.7"')
    return doc.solid(d, P['fur'], P['furSh'], P['furLine'], dx=-8, dy=-6, hi=hi, inner=chest)


def kerchief(doc, dx=0, dy=0):
    """The sage-cream neckerchief: a soft band round the neck + a little triangle at the front."""
    band = 'M112,176 Q160,194 210,170 L212,183 Q162,210 114,190 Z'
    knot = 'M178,186 Q194,182 206,180 Q204,198 192,212 Q186,200 178,186 Z'
    o = doc.solid(knot, P['kerch'], P['kerchSh'], P['kerchLine'], dx=-2, dy=-3, w=3.2,
                  inner=path('M186,190 Q194,190 200,186', st(P['white'], 2) + ' opacity="0.6"'))
    o += doc.solid(band, P['kerch'], P['kerchSh'], P['kerchLine'], dx=-2, dy=-3, w=3.2,
                   inner=''.join(circ(x, y, 1.8, f'fill="{P["white"]}" opacity="0.8"')
                                 for x, y in ((128, 186), (146, 192), (164, 194), (182, 190), (198, 182))))
    return g(o, f'translate({f(dx)} {f(dy)})' if dx or dy else '')


def paw(doc, x, y, r=11.5, far=False):
    base, sh = (P['furSh'], P['furLine']) if far else (P['fur'], P['furSh'])
    return doc.solid(ell_d(x, y, r, r * 0.92), base, sh, P['furLine'], dx=-3, dy=-3, w=3.6,
                     inner=ell(x + 2, y + 2, r * 0.42, r * 0.32, f'fill="{P["fluff"]}" opacity="0.55"'))


def arm(doc, sh, hand, r=11.5, w=22, bend=6, far=False):
    """A chubby furry arm (tube with a soft elbow bend) + a round paw."""
    mx, my = (sh[0] + hand[0]) / 2, (sh[1] + hand[1]) / 2
    dx, dy = hand[0] - sh[0], hand[1] - sh[1]
    dl = math.hypot(dx, dy) or 1
    nx, ny = dy / dl, -dx / dl
    if ny < 0:
        nx, ny = -nx, -ny
    ux, uy = dx / dl, dy / dl
    end = (hand[0] - ux * r * 0.7, hand[1] - uy * r * 0.7)
    d = tube_d([sh, (mx + nx * bend, my + ny * bend), end], w, w * 0.88)
    base, sh_c = (P['furSh'], P['furLine']) if far else (P['fur'], P['furSh'])
    o = doc.solid(d, base, sh_c, P['furLine'], dx=-4, dy=-4)
    o += paw(doc, hand[0], hand[1], r, far)
    return o


def shaker(doc, hand, ang=20):
    """A little glass sprinkle shaker with a gold cap, held upright in the paw, tilted forward by ang degrees."""
    x, y = hand
    o = doc.solid(rrect_d(x - 12, y - 40, x + 12, y + 4, 7), P['jar'], P['cupSh'], P['cupLine'], dx=-2, dy=-2, w=3.4,
                  inner=''.join(path(f'M{f(x + a)},{f(y + b)} l{f(c)},{f(e)}', st(col, 3.2))
                                for a, b, c, e, col in ((-6, -18, 4, -2, P['sprA']), (2, -12, 4, 2, P['sprB']),
                                                        (-4, -6, 3, 3, P['sprC']), (4, -24, 3, -3, P['sprC']),
                                                        (-5, -28, 4, 1, P['sprB']), (3, -3, 3, -2, P['sprA']))) +
                  path(f'M{f(x - 7)},{f(y - 34)} L{f(x - 7)},{f(y - 12)}', st(P['white'], 3) + ' opacity="0.8"'))
    o += doc.solid(rrect_d(x - 13, y - 52, x + 13, y - 38, 5), P['gold'], P['goldSh'], P['caramelLine'], dx=-2, dy=-2, w=3)
    o += ''.join(circ(x + a, y - 49, 1.7, f'fill="{P["caramelLine"]}"') for a in (-6, 0, 6))
    return g(o, f'rotate({f(ang)} {f(x)} {f(y)})')


FRAMES = {
    #        face                                                       near paw     far paw      tilt
    'idle':   ({'eyes': 'open', 'mouth': 'smile'},                      PAW_REST,    None,        0),
    'blink':  ({'eyes': 'shut', 'mouth': 'smile'},                      PAW_REST,    None,        0),
    'talk':   ({'eyes': 'open', 'mouth': 'talk'},                       PAW_REST,    None,        0),
    'happy':  ({'eyes': 'open', 'mouth': 'big', 'cheeks': True},        PAW_REST,    None,        0),
    'cheer':  ({'eyes': 'happy', 'mouth': 'big', 'cheeks': True},       (256, 104),  (62, 112),   0),
    'think':  ({'eyes': 'open', 'mouth': 'o', 'brows': 'think', 'look': (2, -3)}, (204, 178), None, 6),
    'oops':   ({'eyes': 'open', 'mouth': 'wavy', 'brows': 'up'},        (252, 128),  None,        -7),
    'honk':   ({'eyes': 'happy', 'mouth': 'honk', 'cheeks': True},      (210, 172),  (226, 150),  -6),
    'spray':  ({'eyes': 'happy', 'mouth': 'big', 'cheeks': True},       (244, 116),  None,        0),
    'wave':   ({'eyes': 'open', 'mouth': 'big', 'cheeks': True},        (258, 100),  None,        0),
    'giggle': ({'eyes': 'happy', 'mouth': 'big', 'cheeks': True},       (200, 168),  None,        4),
    'hand':   ({'eyes': 'open', 'mouth': 'big'},                        (244, 194),  (264, 186),  0),
}
SHAKE_ANG = 22
_tip = rot(FRAMES['spray'][1][0], FRAMES['spray'][1][1] - 52, SHAKE_ANG, *FRAMES['spray'][1])
SHAKER_TIP = (round(_tip[0]), round(_tip[1]))      # the shaker's holes in bubu_spray
HOLD = (254, 182)        # bottom-centre of the held treat in bubu_hand (just above the paws)


def bubu_body(doc, name):
    face, hand_n, hand_f, tilt = FRAMES[name]
    o = ''
    if hand_f and name == 'cheer':          # far arm up behind the body
        o += arm(doc, SH_F, hand_f, bend=-6, far=True)
    if name == 'hand':                      # far arm reaches forward behind the body
        o += arm(doc, (196, 190), hand_f, bend=-3, far=True)
    o += torso(doc)
    o += kerchief(doc)
    o += head(doc, face, tilt)
    if name == 'wave':   # motion ticks
        o += path('M278,82 Q290,96 284,114', st(P['furLine'], 3) + ' opacity="0.5"')
        o += path('M266,72 Q278,68 286,74', st(P['furLine'], 3) + ' opacity="0.5"')
    if name == 'honk':   # "toot toot" sound arcs in front of the cupped paws
        for i, rr in enumerate((12, 21, 30)):
            cx, cy = 236, 150
            o += path(f'M{f(cx + rr * 0.55)},{f(cy - rr * 0.8)} A{f(rr)},{f(rr)} 0 0 1 {f(cx + rr * 0.55)},{f(cy + rr * 0.8)}',
                      st(P['furLine'], 3.6 - i * 0.6) + f' opacity="{f(0.8 - i * 0.18)}"')
        o += arm(doc, (204, 188), hand_f, r=10.5, w=20, bend=-4, far=True)
        o += arm(doc, SH_N, hand_n, bend=4)
        return o
    if name == 'spray':
        o += arm(doc, SH_N, hand_n)
        o += shaker(doc, (hand_n[0], hand_n[1] - 4), SHAKE_ANG)
        o += paw(doc, hand_n[0] - 1, hand_n[1] + 2, 11)              # paw wrapped round the jar
        # shake ticks + a few falling sprinkles
        o += path('M226,62 Q232,54 240,52 M282,74 Q288,82 288,92', st(P['furLine'], 3) + ' opacity="0.5"')
        for x, y, c, a in ((262, 46, P['sprA'], 30), (276, 54, P['sprB'], -20), (252, 34, P['sprC'], 70), (282, 38, P['sprA'], 10)):
            o += path(f'M{x},{y} l5,0', st(c, 4) + f' transform="rotate({a} {x + 2} {y})"')
        return o
    o += arm(doc, SH_N, hand_n)
    if name == 'hand':
        pass
    return o


def bubu_svg(name):
    doc = Doc('t')
    body = bubu_body(doc, name)
    return svg(300, 300, body, doc.text())


# ======================================================================= vanilla cupcake + title
def cupcake(doc, cx, by, s=1.0):
    """A little vanilla cupcake (neutral, never an answer colour), bottom-centre (cx, by), ~60*s tall."""
    T = lambda x, y: (cx + x * s, by + y * s)
    liner = [T(-18, 0), T(-22, -24), T(22, -24), T(18, 0)]
    flutes = ''.join(path(f'M{f(T(x, -22)[0])},{f(T(x, -22)[1])} L{f(T(x * 0.82, -2)[0])},{f(T(x * 0.82, -2)[1])}',
                          st(P['linerSh'], 2.4 * s)) for x in (-12, -4, 4, 12))
    o = doc.solid(poly_d(liner), P['liner'], P['linerSh'], P['linerLine'], dx=-2 * s, dy=-2 * s, w=3.2 * s, inner=flutes)
    sw = ell_d(*T(0, -30), 25 * s, 10 * s) + ' ' + ell_d(*T(0, -42), 19 * s, 9 * s) + ' ' + ell_d(*T(1, -52), 11 * s, 7 * s)
    sp = ''.join(path(f'M{f(T(x, y)[0])},{f(T(x, y)[1])} l{f(3 * s)},{f(-1.5 * s)}', st(c, 2.6 * s))
                 for x, y, c in ((-12, -32, P['sprA']), (8, -30, P['sprB']), (-2, -44, P['sprC']), (10, -42, P['sprA']),
                                 (-14, -40, P['sprB'])))
    o += doc.solid(sw, P['van'], P['vanSh'], P['vanLine'], dx=-3 * s, dy=-3 * s, w=3.2 * s,
                   inner=path(f'M{f(T(-14, -34)[0])},{f(T(-14, -34)[1])} Q{f(T(0, -28)[0])},{f(T(0, -28)[1])} '
                              f'{f(T(16, -35)[0])},{f(T(16, -35)[1])}', st(P['vanSh'], 2.4 * s)) + sp)
    o += path(twinkle_d(*T(-6, -56), 4 * s), f'fill="{P["white"]}"')
    return o


def title_svg():
    doc = Doc('ti')
    o = ell(150, 350, 70, 7, 'fill="#5F6273" opacity="0.18"')
    # feet + legs
    for x, w in ((124, 23), (178, 25)):
        o += doc.solid(ell_d(x, 340, w, 11), P['fur'], P['furSh'], P['furLine'], dx=-3, dy=-3,
                       inner=ell(x + 4, 340, w * 0.5, 5, f'fill="{P["fluff"]}" opacity="0.55"'))
    o += torso(doc, 150, 278, 56, 56)
    # near arm waving (drawn behind the head? no: in front, raised)
    o += kerchief(doc, -6, 50)
    o += g(head(doc, {'eyes': 'happy', 'mouth': 'big', 'cheeks': True}, -4), 'translate(-8 52)')
    o += path('M268,96 Q282,112 276,132 M254,84 Q268,80 278,86', st(P['furLine'], 3) + ' opacity="0.5"')
    o += arm(doc, (196, 256), (262, 168), bend=-8)
    # far paw + near paw holding the cupcake in front of the tummy
    o += cupcake(doc, 160, 312, 1.0)
    o += paw(doc, 136, 302, 11.5) + paw(doc, 184, 302, 11.5)
    return svg(300, 360, o, doc.text())


# ======================================================================= the teacup boat
def wheel_body(doc, cx=40, cy=40, r=38):
    """A round shortbread biscuit paddle wheel: 6 short biscuit paddles, scalloped edge, docker holes."""
    o = ''
    for k in range(6):
        a = k * 60 + 30
        pd = rrect_d(cx - 8, cy - r + 1, cx + 8, cy - r + 17, 7)
        o += g(doc.solid(pd, P['biscSh'], P['biscLine'], P['biscLine'], dx=-1.5, dy=-1.5, w=3.2,
                         inner=path(f'M{f(cx)},{f(cy - r + 4)} L{f(cx)},{f(cy - r + 12)}', st(P['bisc'], 2.4))),
               f'rotate({a} {cx} {cy})')
    body = fluff_d(cx, cy, r - 9, r - 9, n=14, amp=0.035)
    holes = ''.join(circ(cx + 14 * math.cos(math.radians(k * 60)), cy + 14 * math.sin(math.radians(k * 60)), 2.2,
                         f'fill="{P["biscLine"]}" opacity="0.75"') for k in range(6))
    o += doc.solid(body, P['bisc'], P['biscSh'], P['biscLine'], dx=-3, dy=-3, w=3.6,
                   hi=path(f'M{f(cx - 18)},{f(cy - 6)} Q{f(cx - 14)},{f(cy - 16)} {f(cx - 4)},{f(cy - 20)}', st(P['biscHi'], 4)),
                   inner=holes + circ(cx, cy, 6, fl(P['biscSh'], P['biscLine'], 2.4)) + circ(cx - 1, cy - 1, 2.4, f'fill="{P["biscHi"]}"'))
    return o


def wheel_svg():
    d = Doc('w')
    b = wheel_body(d)
    return svg(80, 80, b, d.text())


def _cart_back(doc):
    """The inside of the cup (seen over the front rim) + the back rim + the straw-mast clip."""
    cx, cy, rx, ry = CUP
    o = ell(cx, cy, rx, ry, fl(P['cupIn'], P['cupLine'], LW))
    o += path(f'M{f(cx - rx + 8)},{f(cy + 2)} A{f(rx - 8)},{f(ry - 4)} 0 0 1 {f(cx + rx - 8)},{f(cy + 2)}',
              st(P['cupInSh'], 8) + ' opacity="0.9"')
    o += path(f'M{f(cx - rx)},{f(cy)} A{f(rx)},{f(ry)} 0 0 1 {f(cx + rx)},{f(cy)}', st(P['gold'], 5))
    o += path(f'M{f(cx - rx + 22)},{f(cy - ry + 3)} Q{f(cx - 40)},{f(cy - ry - 1)} {f(cx)},{f(cy - ry)}', st('#F3E2A8', 2) + ' opacity="0.9"')
    # straw-mast clip (the renderer draws the straw + paper flag from ANTENNA upwards)
    ax, ay = ANTENNA
    o += doc.solid(rrect_d(ax - 7, ay - 4, ax + 7, ay + 9, 4), P['caramel'], P['caramelLine'], P['caramelLine'], dx=-1.5,
                   dy=-1.5, w=2.6)
    return o


def _cart_front(doc):
    cx, cy, rx, ry = CUP
    o = ''
    # the big saucer at the waterline
    sx, sy, srx, sry = SAUCER
    o += doc.solid(ell_d(sx, sy, srx, sry), P['saucer'], P['saucerSh'], P['cupLine'], dx=0, dy=-3, w=LW * 0.85,
                   inner=ell(sx, sy - 2, srx - 30, sry - 5, f'fill="{P["saucerSh"]}" opacity="0.8"') +
                   path(f'M{f(sx - srx + 6)},{f(sy + 2)} A{f(srx - 6)},{f(sry - 3)} 0 0 0 {f(sx + srx - 6)},{f(sy + 2)}',
                        st(P['gold'], 3)))
    # the handle at the back (a loop) + the little cargo saucer perched on it
    hd = tube_d([(cx - rx + 10, 146), (52, 140), (36, 162), (50, 186), (cx - rx + 26, 196)], 15, 13)
    o += doc.solid(hd, P['cup'], P['cupSh'], P['cupLine'], dx=-3, dy=-3,
                   inner=path('M60,146 Q44,152 44,166', st(P['white'], 3)))
    tx, ty = TRAY
    o += path(f'M{tx + 4},{ty + 4} L{tx + 10},{ty + 14}', st(P['cupLine'], 8)) + path(f'M{tx + 4},{ty + 4} L{tx + 10},{ty + 14}', st(P['cup'], 3.6))
    o += doc.solid(ell_d(tx, ty, 30, 7.5), P['saucer'], P['saucerSh'], P['cupLine'], dx=0, dy=-2, w=3.4,
                   inner=ell(tx, ty - 1.5, 18, 3.5, f'fill="{P["saucerSh"]}"'))
    o += path(f'M{tx - 28},{ty + 1} A30,7.5 0 0 0 {tx + 28},{ty + 1}', st(P['gold'], 2.6))
    # the cup's front wall (top edge = the front half of the rim ellipse)
    d = (f'M{f(cx - rx)},{f(cy)} A{f(rx)},{f(ry)} 0 0 0 {f(cx + rx)},{f(cy)} '
         f'C{f(cx + rx)},{f(cy + 52)} {f(cx + 62)},{f(CUP_BOT - 2)} {f(cx + 30)},{f(CUP_BOT)} '
         f'L{f(cx - 30)},{f(CUP_BOT)} C{f(cx - 62)},{f(CUP_BOT - 2)} {f(cx - rx)},{f(cy + 52)} {f(cx - rx)},{f(cy)} Z')
    band = ''
    pts = []
    for i in range(15):
        x = cx - rx + 22 + i * (2 * rx - 44) / 14
        pts.append((x, RIM_N(x) + 24 - 4 * ((x - cx) / rx) ** 2))
    band += path(ptsd(pts, False), st(P['vine'], 2.4))
    for i, (x, y) in enumerate(pts):
        if i in (0, len(pts) - 1):
            continue
        a = -35 if i % 2 else 35
        oy = -5 if i % 2 else 5
        band += ell(x, y + oy, 6.5, 3.4, f'fill="{P["leaf"]}" stroke="{P["leafSh"]}" stroke-width="1.4" '
                    f'transform="rotate({a} {f(x)} {f(y + oy)})"')
    band += path(ptsd([(p[0], p[1] + 16) for p in pts[2:-2]], False), st(P['gold'], 2) + ' opacity="0.8"')
    hi = path(f'M{f(cx - rx + 16)},{f(cy + 30)} Q{f(cx - rx + 22)},{f(cy + 62)} {f(cx - 44)},{f(CUP_BOT - 14)}', st(P['white'], 7))
    o += doc.solid(d, P['cup'], P['cupSh'], P['cupLine'], dx=-12, dy=-6, hi=hi, inner=band)
    # gold rim (front half)
    o += path(f'M{f(cx - rx)},{f(cy)} A{f(rx)},{f(ry)} 0 0 0 {f(cx + rx)},{f(cy)}', st(P['gold'], 6))
    o += path(f'M{f(cx - rx + 30)},{f(cy + ry - 4)} Q{f(cx - 30)},{f(cy + ry + 1)} {f(cx + 10)},{f(cy + ry + 0.5)}',
              st('#F3E2A8', 2.2))
    # the foot ring
    o += path(f'M{f(cx - 32)},{f(CUP_BOT - 1)} Q{f(cx)},{f(CUP_BOT + 7)} {f(cx + 32)},{f(CUP_BOT - 1)}', st(P['cupLine'], 3) + ' opacity="0.6"')
    return o


# ======================================================================= hamster in a tea tin + sparrow
def mouse_svg(wave):
    doc = Doc('m')
    o = ell(70, 114, 50, 5, 'fill="#6A4C34" opacity="0.18"')
    # tin back rim (inside)
    o += ell(70, 70, 42, 10, fl(P['tinSh'], P['tinLine'], 3.4))
    o += ell(70, 72, 36, 7, 'fill="#5F7148"')
    cx, cy = 70, 52
    # hamster: ears, head
    for ex, ey in ((48, 30), (90, 28)):
        o += doc.solid(ell_d(ex, ey, 10, 9), P['ham'], P['hamSh'], P['hamLine'], dx=-1.5, dy=-1.5, w=3.2,
                       inner=ell(ex + 0.5, ey + 1, 5.5, 5, f'fill="{P["cheek"]}"'))
    hd = fluff_d(cx, cy, 30, 25, n=12, amp=0.05, lo=(10, 170))
    inner = (path(fluff_d(cx + 2, cy + 12, 19, 12, n=7, amp=0.1, lo=(0, 180)), f'fill="{P["hamCream"]}"') +
             ell(cx - 10, cy - 14, 9, 5, f'fill="{P["hamCream"]}" opacity="0.5" transform="rotate(-20 {cx - 10} {cy - 14})"'))
    o += doc.solid(hd, P['ham'], P['hamSh'], P['hamLine'], dx=-4, dy=-4, w=3.6, inner=inner)
    k = 1.25 if wave else 1.0      # cheeks puffed when waving
    o += ell(cx - 18, cy + 8, 7.5 * k, 5 * k, f'fill="{P["cheek"]}" opacity="0.85"') + ell(cx + 20, cy + 8, 7.5 * k, 5 * k, f'fill="{P["cheek"]}" opacity="0.85"')
    for ex in (cx - 11, cx + 12):
        if wave:
            o += path(f'M{ex - 5},{cy + 1} Q{ex},{cy - 7} {ex + 5},{cy + 1}', st(P['eye'], 3.2))
        else:
            o += ell(ex, cy - 1, 4.4, 5.2, f'fill="{P["eye"]}"') + circ(ex - 1.4, cy - 3, 1.8, f'fill="{P["white"]}"')
    o += ell(cx + 1, cy + 7, 3.4, 2.6, f'fill="{P["hamNose"]}"')
    o += path(f'M{cx - 5},{cy + 12} Q{cx - 2},{cy + 15} {cx + 1},{cy + 11} Q{cx + 4},{cy + 15} {cx + 7},{cy + 12}', st(P['mouth'], 2.2))
    if wave:
        o += path(f'M{cx - 4},{cy + 13} Q{cx + 1},{cy + 20} {cx + 6},{cy + 13}', fl(P['mouth'], P['mouth'], 1.4))
    # the tin's front: a round sage tea tin with a lighter band + a little gold label (picture only)
    d = 'M28,70 A42,10 0 0 0 112,70 L112,106 Q112,116 70,116 Q28,116 28,106 Z'
    lab = (ell(70, 94, 13, 9, fl(P['gold'], P['goldSh'], 2)) +
           path('M64,96 Q70,86 76,94', st(P['tinLine'], 2)) + circ(70, 92, 2, f'fill="{P["tinLine"]}"'))
    o += doc.solid(d, P['tin'], P['tinSh'], P['tinLine'], dx=-5, dy=-2, w=3.6,
                   hi=path('M36,80 L36,104', st(P['tinHi'], 5)),
                   inner=path('M28,80 Q70,92 112,80', st(P['tinHi'], 4)) + path('M28,108 Q70,118 112,108', st(P['tinSh'], 3)) + lab)
    o += path('M28,70 A42,10 0 0 0 112,70', st(P['tinHi'], 3.4))
    # paws on the rim
    o += doc.solid(ell_d(52, 73, 8, 6), P['ham'], P['hamSh'], P['hamLine'], dx=-1, dy=-1, w=2.8)
    if wave:
        o += path('M90,68 Q102,56 104,38', st(P['hamLine'], 11)) + path('M90,68 Q102,56 104,38', st(P['ham'], 6))
        o += doc.solid(ell_d(105, 34, 8, 8), P['ham'], P['hamSh'], P['hamLine'], dx=-1, dy=-1, w=2.8)
        o += path('M114,24 Q120,30 118,38 M108,18 Q116,16 120,20', st(P['hamLine'], 2.4) + ' opacity="0.55"')
    else:
        o += doc.solid(ell_d(88, 73, 8, 6), P['ham'], P['hamSh'], P['hamLine'], dx=-1, dy=-1, w=2.8)
    return svg(140, 120, o, doc.text())


def bird_svg(sing):
    doc = Doc('b')
    lift = -5 if sing else 0
    o = ell(60, 94, 24, 3.5, 'fill="#6A4C34" opacity="0.2"')
    o += path('M52,82 L50,93 M50,93 L45,94 M50,93 L55,94 M66,82 L66,93 M66,93 L61,94 M66,93 L71,94', st(P['beakLine'], 2.6))
    b = ''
    # tail
    b += doc.solid('M30,64 L8,52 Q6,62 12,68 L30,74 Z', P['sparSh'], P['sparLine'], P['sparLine'], dx=-1, dy=-1, w=3.2)
    body = ell_d(56, 64, 30, 22) + ' ' + ell_d(80, 42, 17, 16)
    inner = (path(fluff_d(64, 72, 20, 13, n=7, amp=0.08), f'fill="{P["sparCream"]}"') +
             ell(86, 48, 9, 6, f'fill="{P["sparCream"]}"') +
             path('M66,28 Q80,22 94,32 Q86,34 76,34 Q68,34 66,28 Z', f'fill="{P["sparCap"]}"'))
    b += doc.solid(body, P['spar'], P['sparSh'], P['sparLine'], dx=-4, dy=-3, w=3.6, inner=inner)
    # wing
    b += doc.solid('M34,58 Q46,46 62,56 Q62,72 46,76 Q34,72 34,58 Z', P['sparSh'], P['sparLine'], P['sparLine'], dx=-1.5, dy=-1.5, w=3,
                   inner=path('M40,62 Q48,58 56,62 M40,68 Q48,64 54,68', st(P['sparCream'], 2) + ' opacity="0.7"'))
    b += ell(78, 48, 4.4, 3, f'fill="{P["cheek"]}" opacity="0.85"')
    if sing:
        b += path('M80,38 Q84,33 88,38', st(P['eye'], 3))
        b += path('M95,40 L106,34 L97,44 Z', fl(P['beak'], P['beakLine'], 1.8)) + path('M95,44 L105,48 L96,47 Z', fl(P['beak'], P['beakLine'], 1.8))
        # a little music note (shape only)
        b += ell(104, 22, 4.6, 3.6, f'fill="{P["sparCap"]}" transform="rotate(-20 104 22)"') + path('M108,21 L108,6 Q113,8 115,12', st(P['sparCap'], 2.4))
    else:
        b += ell(85, 38, 3.4, 4, f'fill="{P["eye"]}"') + circ(84, 36.6, 1.3, f'fill="{P["white"]}"')
        b += path('M95,40 L105,43 L95,46 Z', fl(P['beak'], P['beakLine'], 1.8))
    o += g(b, f'translate(0 {lift})' if lift else '')
    return svg(120, 100, o, doc.text())


# ======================================================================= icon
def boat_with_bubu(doc, frame='happy', cargo=True):
    gg = _cart_back(doc)
    ax, ay = ANTENNA        # the straw mast with its little paper flag (as the renderer will draw it)
    gg += path(f'M{ax},{ay} L{ax},{ay - 70}', st(P['caramelLine'], 7)) + path(f'M{ax},{ay} L{ax},{ay - 70}', st(P['straw'], 4))
    gg += path(f'M{ax},{ay - 16} L{ax},{ay - 30} M{ax},{ay - 44} L{ax},{ay - 58}', st(P['caramel'], 4))
    gg += path(f'M{ax + 2},{ay - 70} L{ax + 34},{ay - 62} L{ax + 2},{ay - 52} Z', fl(P['straw'], P['caramelLine'], 2.4))
    gg += f'<g transform="translate({RIN_OFF[0]} {RIN_OFF[1]})">{bubu_body(doc, frame)}</g>'
    gg += _cart_front(doc)
    if cargo:
        gg += cupcake(doc, TRAY[0], TRAY[1] - 2, 0.9)
    for x, y, r in WHEELS:
        gg += f'<g transform="translate({f(x - 40 * r / 38)} {f(y - 40 * r / 38)}) scale({f(r / 38)})">{wheel_body(doc)}</g>'
    return gg


def cupcake_house(doc, cx, by, s=1.0):
    T = lambda x, y: (cx + x * s, by + y * s)
    o = path(rrect_d(*T(-58, -6), *T(58, 10), 4 * s), fl(P['pier'], '#8E6A44', 3))
    for x in (-40, -12, 16, 44):
        o += path(f'M{f(T(x, -6)[0])},{f(T(x, -6)[1])} L{f(T(x, 10)[0])},{f(T(x, 10)[1])}', st('#A9824F', 2))
    liner = [T(-36, 0), T(-44, -56), T(44, -56), T(36, 0)]
    fl_ = ''.join(path(f'M{f(T(x, -54)[0])},{f(T(x, -54)[1])} L{f(T(x * 0.82, -2)[0])},{f(T(x * 0.82, -2)[1])}', st(P['linerSh'], 3))
                  for x in (-30, -15, 15, 30))
    o += doc.solid(poly_d(liner), P['liner'], P['linerSh'], P['linerLine'], dx=-3, dy=-2, w=3.6, inner=fl_)
    o += path(rrect_d(*T(-9, -30), *T(9, 0), 8 * s), fl(P['pier'], '#8E6A44', 2.6)) + circ(*T(5, -15), 2, 'fill="#8E6A44"')
    for x in (-25, 25):
        o += circ(*T(x, -32), 7.5 * s, fl(P['glow'], P['linerLine'], 2.6))
    sw = (ell_d(*T(0, -62), 54 * s, 16 * s) + ' ' + ell_d(*T(0, -82), 42 * s, 15 * s) + ' ' + ell_d(*T(2, -100), 26 * s, 12 * s)
          + ' ' + ell_d(*T(4, -112), 12 * s, 8 * s))
    o += doc.solid(sw, P['frost'], P['frostSh'], P['frostLine'], dx=-4, dy=-4, w=3.6,
                   inner=path(f'M{f(T(-34, -68)[0])},{f(T(-34, -68)[1])} Q{f(T(0, -58)[0])},{f(T(0, -58)[1])} {f(T(36, -70)[0])},{f(T(36, -70)[1])}',
                              st(P['frostSh'], 3)))
    o += circ(*T(4, -124), 8 * s, fl(P['cherry'], '#8E2E3C', 2.6)) + circ(*T(1, -127), 2.4 * s, f'fill="{P["white"]}" opacity="0.8"')
    o += path(f'M{f(T(4, -131)[0])},{f(T(4, -131)[1])} Q{f(T(8, -142)[0])},{f(T(8, -142)[1])} {f(T(16, -144)[0])},{f(T(16, -144)[1])}', st('#7FA86A', 2.6))
    return o


def icon_svg():
    doc = Doc('i')
    o = '<rect width="512" height="512" fill="#E9C99A"/>'
    for y in (60, 150, 240, 330, 420):
        o += path(f'M0,{y} L512,{y}', st('#DDB886', 4))
    for (x, y, w) in ((40, 30, 120), (300, 110, 160), (80, 200, 90), (360, 280, 120), (30, 380, 140), (320, 470, 120)):
        o += path(f'M{x},{y} q{w / 2},6 {w},0', st('#E2BE8D', 3))
    for (x, y, r) in ((70, 110, 18), (452, 380, 14), (120, 470, 12)):
        o += circ(x, y, r, 'fill="#FBF4E6" opacity="0.5"')
    # the milk canal: a carved channel sweeping across, ending at the cupcake house's pier (top right)
    rp = [(-60, 470), (120, 462), (260, 440), (370, 384), (430, 310), (446, 262)]
    rd = ptsd(rp, False)
    o += path(rd, st('#C79E6B', 168)) + path(rd, st('#B48A5A', 150)) + path(rd, st('#FFF8EC', 136))
    o += path(rd, st('#EEF1F2', 46) + ' opacity="0.9"')
    o += path(rd, st('#F1E6D3', 4) + ' stroke-dasharray="26 34" transform="translate(0 34)"')
    o += path(rd, st('#F1E6D3', 4) + ' stroke-dasharray="20 40" transform="translate(-14 -36)"')
    o += cupcake_house(doc, 440, 246, 0.95)
    # wake ripples behind the boat
    for (x, y, rx, ry, a) in ((70, 452, 34, 9, 0.7), (26, 458, 22, 6, 0.5)):
        o += ell(x, y, rx, ry, st('#E8DCC8', 3.4) + f' opacity="{a}"')
    # sparkles
    for (x, y, r) in ((300, 60, 11), (210, 120, 8), (470, 300, 9)):
        o += path(twinkle_d(x, y, r), 'fill="#FFFDF6"')
    # Bubu in her teacup boat, big and central, on the milk
    k = 1.16
    gx, gy = 212, 466
    tx, ty = gx - GROUND[0] * k, gy - GROUND[1] * k
    o += ell(gx + 8, gy - 2, 170, 14, 'fill="#B48A5A" opacity="0.35"')
    o += f'<g transform="translate({f(tx)} {f(ty)}) scale({k})">{boat_with_bubu(doc)}</g>'
    return svg(512, 512, o, doc.text())


# ======================================================================= points
def write_points():
    js = f"""/* Bubu's Teacup Boat — KB.RIN_POINTS (written by tools/art_bubu.py; do not edit by hand).
 * Bubu frames: 300x300 viewBox, Bubu (baby koala baker) seated facing RIGHT. Teacup boat (cart): 340x240 viewBox facing RIGHT.
 * Bubu is drawn at the SAME scale as the boat (1 unit = 1 unit): put Bubu's seat anchor on cart.seat, i.e. draw the
 * Bubu frame at cart offset (cart.seat - seat) = ({RIN_OFF[0]}, {RIN_OFF[1]}). Compose: cart_back -> mast -> Bubu -> cart_front -> wheels -> cargo.
 *   seat       Bubu's seat anchor (bottom of her bottom) in the Bubu frame
 *   trunkTip   the holes of the sprinkle shaker in bubu_spray (emit the sprinkle fountain here, direction up-forward ~ -70 deg)
 *   trunkHold  bubu_hand: bottom-centre of the held treat (just above the paws held out)
 *   mouth      mouth centre; box = union of all seated frames' opaque pixels [x0, y0, x1, y1] (Bubu frame)
 *   cart.ground  the waterline centre; cart.seat where Bubu's seat anchor goes (inside the cup); cart.wheels [cx, cy, r]
 *              (wheel.svg = the biscuit paddle wheel, 80x80 with r 38 -> scale r / 38, its centre (40, 40) on [cx, cy]);
 *              cart.tray bottom-centre of the cargo (the little cargo saucer on the cup handle, at the back);
 *              cart.antenna = the straw-mast root (in its caramel clip on the back of the cup rim; draw the straw
 *              ~70 units straight up from here with the paper flag at the top, pointing forward);
 *              cart.box = the composed Bubu + boat + wheels (idle frame, no mast) bounding box in CART coords
 *              (y0 < 0: Bubu's ears and hat rise above the cart viewBox). */
(function (KB) {{
  'use strict';
  KB.RIN_POINTS = {{ seat: [{SEAT[0]}, {SEAT[1]}], trunkTip: [{SHAKER_TIP[0]}, {SHAKER_TIP[1]}], trunkHold: [{HOLD[0]}, {HOLD[1]}],
    mouth: [{MOUTH[0]}, {MOUTH[1]}], box: {BOX},
    cart: {{ ground: [{GROUND[0]}, {GROUND[1]}], seat: [{CART_SEAT[0]}, {CART_SEAT[1]}],
      wheels: [{', '.join(f'[{x}, {y}, {r}]' for x, y, r in WHEELS)}], tray: [{TRAY[0]}, {TRAY[1]}],
      antenna: [{ANTENNA[0]}, {ANTENNA[1]}], box: {CART_BOX} }} }};
}})(typeof window !== 'undefined' ? (window.KB = window.KB || {{}}) : (globalThis.KB = globalThis.KB || {{}}));
"""
    with open(JS_OUT, 'w') as fh:
        fh.write(js)


# measured with tools/bubu_sheet.js (union of opaque pixels); update if the art changes
BOX = [46, 23, 290, 255]
CART_BOX = [10, -52, 322, 238]


def main():
    for name in FRAMES:
        write(f'characters/bubu_{name}.svg', bubu_svg(name))
    write('characters/bubu_title.svg', title_svg())
    d = Doc('cb')
    write('characters/cart_back.svg', svg(340, 240, _cart_back(d), d.text()))
    d = Doc('cf')
    write('characters/cart_front.svg', svg(340, 240, _cart_front(d), d.text()))
    write('characters/wheel.svg', wheel_svg())
    write('characters/mouse.svg', mouse_svg(False))
    write('characters/mouse_wave.svg', mouse_svg(True))
    write('characters/bird.svg', bird_svg(False))
    write('characters/bird_sing.svg', bird_svg(True))
    write('icon.svg', icon_svg())
    write_points()
    print('wrote', len(FRAMES) + 9, 'svg files +', os.path.relpath(JS_OUT, ROOT))


if __name__ == '__main__':
    main()
