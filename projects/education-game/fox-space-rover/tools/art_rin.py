#!/usr/bin/env python3
"""Character art generator for Rin's Moon Rover (character artist A). 100 % original vector art.

Writes (relative to game/assets/default/):
  characters/rin_{idle,blink,talk,happy,cheer,think,oops,honk,spray,wave,giggle,hand}.svg   0 0 300 300
        Rin, a baby fox astronaut, SEATED (she rides in the rover; its front hides her lower body), 3/4 view facing
        RIGHT. SEAT ANCHOR (150, 250) = the bottom of her bottom. Torso, tail, helmet and collar are identical in every
        frame; only the head (face, tilt, ears) and the arms change.
  characters/rin_title.svg      0 0 300 360   standing, waving, holding a little lilac moon gem; feet (150, 350)
  characters/cart_back.svg, cart_front.svg  0 0 340 240  the moon rover halves facing RIGHT, ground anchor (170, 232),
                                wheels not drawn (back = solar-panel seat back + tray inside; front = the tub that hides
                                Rin's lower body, steering, lamps, wheel wells)
  characters/wheel.svg           0 0 80 80     chunky wheel, centre (40, 40), r 38 (tread bumps included)
  characters/mouse.svg, mouse_wave.svg       0 0 140 120   a tiny round robot peeking out of a crater, feet (70, 114)
  characters/bird.svg, bird_sing.svg         0 0 120 100   a smiling soft-cream shooting star, anchor (60, 94)
  icon.svg                       0 0 512 512   Rin in her rover on a moon road + a dome, starry sky, full bleed
Also writes game/js/rin_points.js (MR.RIN_POINTS).

Rin is drawn at the SAME scale as the rover: 1 Rin unit = 1 cart unit. Put Rin's seat anchor (150, 250) on cart.seat,
i.e. translate the Rin frame by (cart.seat - seat) in cart coordinates.

Usage: python3 tools/art_rin.py   then   node tools/rin_sheet.js
Style (docs/DESIGN.md sections 0.2 and 3): flat cartoon, ~4 px outline in a darker tone of the fill (never black),
one-step cel shade (lower right) + one soft highlight (upper left); no <text>/fonts/scripts/external refs, no filters.
Deterministic: re-running gives byte-identical files.
"""
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'game', 'assets', 'default')
JS_OUT = os.path.join(ROOT, 'game', 'js', 'rin_points.js')
LW = 4.6  # outline width at viewBox 300 (= 4 px at 256)

P = {  # DESIGN.md section 0.2 (exact hex) — never an answer colour
    # Rin's fur (fawn, HSV saturation 0.35)
    'fur': '#D8B48C', 'furSh': '#B8936D', 'furLine': '#7A5C44', 'furHi': '#E8CCA8',
    'cream': '#FFF8EE', 'creamSh': '#EADFCF', 'tip': '#6A4E3E', 'tipLine': '#4A362B', 'inEar': '#F4D9CC',
    'eye': '#2E2836', 'white': '#FFFFFF', 'cheek': '#F2B3A8', 'nose': '#3E2F33',
    'mouth': '#6E3A48', 'tongue': '#F08E9A',
    # space suit
    'suit': '#F6F4EE', 'suitSh': '#D9D5E6', 'suitLine': '#8A86A6', 'trim': '#A9A3C4', 'trimSh': '#8F88AE',
    'trimLine': '#6E6990', 'glass': '#B9D6EA', 'glassIn': '#DDEFFA',
    # rover
    'body': '#EEF0F6', 'bodySh': '#C9CBDB', 'bodyLine': '#6E7090', 'inside': '#B5B7CB', 'insideSh': '#9EA0B8',
    'panel': '#3E4F7A', 'panelHi': '#8FA2CF', 'panelLine': '#2A3558',
    'wheel': '#6C6A80', 'wheelSh': '#56546A', 'wheelLine': '#3C3A50', 'hub': '#FFF4D6', 'hubSh': '#E6D9B4',
    'lamp': '#FFF4D6', 'lampLine': '#B39A64', 'well': '#4A4866',
    # moon gem (title; neutral lilac)
    'gem': '#B9B0E0', 'gemSh': '#9C92C8', 'gemLine': '#6E66A0', 'gemHi': '#E2DCF6',
    # robot
    'bot': '#D6D9E4', 'botSh': '#B5B9CB', 'botLine': '#6E7290', 'screen': '#34395E', 'screenHi': '#4A5180',
    'dot': '#FFF4D6', 'heart': '#F2B3A8', 'heartLine': '#C07C74',
    'dust': '#ECE6DA', 'dustSh': '#DCD4C6', 'dustLine': '#A59C8C', 'pebble': '#C9C2B6',
    # shooting star
    'star': '#FFF1C4', 'starSh': '#F2DC98', 'starLine': '#B8975A',
    'tailA': '#D6CDF2', 'tailB': '#CDEBE0', 'tailC': '#F8DCCB',
}

# ------------------------------------------------------------------ geometry (Rin frame 300 x 300)
SEAT = (150, 250)
TORSO = (150, 216, 54, 34)         # suit torso ellipse (bottom = 250 = seat)
HEAD = (158, 112, 50, 44)          # head ellipse
SNOUT = (199, 128, 24, 15)
HELM = (160, 104, 82)              # helmet bubble cx, cy, r
COLLAR = (160, 182, 46, 10)
NECK = (158, 118)                  # head tilt pivot
EYE_N = (150, 106, 9.5, 12)
EYE_F = (186, 102, 8, 10.5)
NOSE = (220, 121)
MOUTH = (205, 136)
SH_N = (184, 196)                  # near shoulder
SH_F = (120, 194)                  # far shoulder (behind the body)
EARS = {'n': ((128, 80), (118, 44), 21), 'f': ((184, 74), (196, 40), 17)}   # base centre, tip, half width

# ------------------------------------------------------------------ rover (cart 340 x 240)
CART_SEAT = (212, 160)
RIN_OFF = (CART_SEAT[0] - SEAT[0], CART_SEAT[1] - SEAT[1])     # (+62, -90)
GROUND = (170, 232)
WHEELS = [(84, 194, 38), (262, 194, 38)]                         # centre x, y, radius in cart coords (bottom y 232)
TRAY = (56, 130)                                                 # bottom-centre of the cargo (tray floor)
ANTENNA = (90, 26)                                              # antenna root (on top of the solar panel)
GRIP = (296, 100)                                                # the steering knob Rin's near paw rests on (cart)
GRIP_R = (GRIP[0] - RIN_OFF[0], GRIP[1] - RIN_OFF[1])            # ... in the Rin frame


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


# ======================================================================= Rin: face parts
def eyes(kind, look=(0, 0)):
    o = ''
    for (cx, cy, rx, ry) in (EYE_N, EYE_F):
        if kind == 'open':
            o += ell(cx, cy, rx, ry, f'fill="{P["eye"]}"')
            o += circ(cx - rx * 0.3 + look[0], cy - ry * 0.4 + look[1], rx * 0.45, f'fill="{P["white"]}"')
            o += circ(cx + rx * 0.38 + look[0] * 0.5, cy + ry * 0.38 + look[1] * 0.5, rx * 0.18, f'fill="{P["white"]}"')
        elif kind == 'shut':            # gentle closed arcs (blink)
            o += path(f'M{f(cx - rx)},{f(cy + 1)} Q{f(cx)},{f(cy + ry * 0.8)} {f(cx + rx)},{f(cy + 1)}', st(P['eye'], 4.2))
        elif kind == 'happy':           # ^^
            o += path(f'M{f(cx - rx)},{f(cy + 4)} Q{f(cx)},{f(cy - ry * 1.1)} {f(cx + rx)},{f(cy + 4)}', st(P['eye'], 4.6))
    return o


def brows(kind):
    if kind == 'up':          # curious / "hmm?"
        return (path('M139,86 Q149,78 160,83', st(P['furLine'], 3.4)) +
                path('M178,80 Q186,74 194,79', st(P['furLine'], 3)))
    if kind == 'think':
        return (path('M139,89 Q150,85 160,89', st(P['furLine'], 3.4)) +
                path('M177,79 Q186,72 195,78', st(P['furLine'], 3)))
    return ''


def mouth(kind):
    x, y = MOUTH
    nose = ell(NOSE[0], NOSE[1], 6.5, 5, f'fill="{P["nose"]}"') + ell(NOSE[0] - 2, NOSE[1] - 2, 2.2, 1.4, f'fill="{P["white"]}" opacity="0.8"')
    o = ''
    if kind == 'smile':
        o = path(f'M{f(x - 12)},{f(y - 4)} Q{f(x - 6)},{f(y + 4)} {f(x)},{f(y - 1)} Q{f(x + 6)},{f(y + 4)} {f(x + 11)},{f(y - 4)}',
                 st(P['mouth'], 3.2))
    elif kind == 'talk':
        o = (ell(x, y + 2, 8.5, 8.5, fl(P['mouth'], P['mouth'], 2)) + ell(x + 1, y + 6.5, 5, 3.4, f'fill="{P["tongue"]}"'))
    elif kind == 'big':
        d = (f'M{f(x - 14)},{f(y - 5)} Q{f(x)},{f(y - 1)} {f(x + 12)},{f(y - 6)} Q{f(x + 10)},{f(y + 13)} {f(x - 1)},{f(y + 13)} '
             f'Q{f(x - 12)},{f(y + 12)} {f(x - 14)},{f(y - 5)} Z')
        o = path(d, fl(P['mouth'], P['mouth'], 2.2)) + ell(x - 1, y + 7.5, 6.5, 4, f'fill="{P["tongue"]}"')
    elif kind == 'o':
        o = ell(x, y + 1, 5, 6, fl(P['mouth'], P['mouth'], 2))
    elif kind == 'howl':
        o = ell(x + 2, y, 8, 10, fl(P['mouth'], P['mouth'], 2)) + ell(x + 2, y + 5, 4.5, 3.4, f'fill="{P["tongue"]}"')
    elif kind == 'wavy':
        o = path(f'M{f(x - 10)},{f(y)} Q{f(x - 5)},{f(y - 4)} {f(x)},{f(y)} Q{f(x + 5)},{f(y + 4)} {f(x + 9)},{f(y - 1)}',
                 st(P['mouth'], 3.2))
    # the short line from the nose down to the mouth
    line = path(f'M{f(NOSE[0] - 1)},{f(NOSE[1] + 4)} Q{f(x + 2)},{f(y - 6)} {f(x)},{f(y - 2)}', st(P['mouth'], 2.6)) \
        if kind in ('smile', 'wavy') else ''
    return line + o + nose


def cheeks(big=False):
    k = 1.2 if big else 1.0
    return (ell(140, 128, 11 * k, 7 * k, f'fill="{P["cheek"]}" opacity="0.9"') +
            ell(184, 123, 6 * k, 4.4 * k, f'fill="{P["cheek"]}" opacity="0.85"'))


def ear(doc, key, back=0):
    (bx, by), (tx, ty), hw = EARS[key]
    if back:
        tx, ty = rot(tx, ty, back, bx, by)
    ang = math.atan2(ty - by, tx - bx)
    nx, ny = -math.sin(ang), math.cos(ang)
    a = (bx + nx * hw, by + ny * hw + 6)
    b = (bx - nx * hw, by - ny * hw + 6)
    tip = (tx, ty)
    # rounded triangle: control points bulge outwards a little
    def mid(p, q, bulge):
        mx, my = (p[0] + q[0]) / 2, (p[1] + q[1]) / 2
        vx, vy = q[0] - p[0], q[1] - p[1]
        L = math.hypot(vx, vy) or 1
        return mx - vy / L * bulge, my + vx / L * bulge
    c1 = mid(a, tip, -6)
    c2 = mid(tip, b, -6)
    d = (f'M{f(a[0])},{f(a[1])} Q{f(c1[0])},{f(c1[1])} {f(tip[0])},{f(tip[1])} Q{f(c2[0])},{f(c2[1])} {f(b[0])},{f(b[1])} '
         f'Q{f(bx)},{f(by + 14)} {f(a[0])},{f(a[1])} Z')
    # dark tip: everything beyond 62 % of the way to the tip (a band across the ear)
    ux, uy = (tx - bx), (ty - by)
    L = math.hypot(ux, uy)
    ux, uy = ux / L, uy / L
    cx, cy = bx + ux * L * 0.6, by + uy * L * 0.6
    band = poly_d([(cx + nx * 40, cy + ny * 40), (cx + nx * 40 + ux * 60, cy + ny * 40 + uy * 60),
                   (cx - nx * 40 + ux * 60, cy - ny * 40 + uy * 60), (cx - nx * 40, cy - ny * 40)])
    inner_pts = [(bx + nx * hw * 0.45 + ux * 8, by + ny * hw * 0.45 + uy * 8), (bx + ux * L * 0.62, by + uy * L * 0.62),
                 (bx - nx * hw * 0.45 + ux * 8, by - ny * hw * 0.45 + uy * 8)]
    inner = path(f'M{f(inner_pts[0][0])},{f(inner_pts[0][1])} Q{f(inner_pts[1][0] + nx * 5)},{f(inner_pts[1][1] + ny * 5)} '
                 f'{f(inner_pts[1][0])},{f(inner_pts[1][1])} Q{f(inner_pts[1][0] - nx * 5)},{f(inner_pts[1][1] - ny * 5)} '
                 f'{f(inner_pts[2][0])},{f(inner_pts[2][1])} Z', f'fill="{P["inEar"]}"')
    return doc.solid(d, P['fur'], P['furSh'], P['furLine'], dx=-5, dy=-4, w=LW * 0.85,
                     inner=inner + path(band, f'fill="{P["tip"]}"'))


def head(doc, face, tilt=0, ear_back=0):
    """Ears + head (head, snout and cheek ruff in one outline) + white muzzle + face."""
    cx, cy, rx, ry = HEAD
    o = ear(doc, 'f', ear_back) + ear(doc, 'n', ear_back)
    ruff = ptsd([(118, 114), (106, 136), (116, 142), (114, 152), (132, 152), (148, 156), (152, 138)])
    d = ell_d(cx, cy, rx, ry) + ' ' + ell_d(*SNOUT) + ' ' + ruff
    white = (ptsd([(100, 140), (124, 132), (150, 138), (174, 130), (192, 118), (214, 114), (232, 124), (226, 146),
                   (196, 160), (160, 164), (110, 162)]))
    hi = ell(134, 84, 18, 10, f'fill="{P["furHi"]}" opacity="0.8" transform="rotate(-30 134 84)"')
    # a little forehead tuft line + the muzzle
    inner = path(white, f'fill="{P["cream"]}"') + \
        path('M196,150 Q210,148 220,140', st(P['creamSh'], 4) + ' opacity="0.9"') + \
        path('M156,70 Q160,62 168,64', st(P['furSh'], 3))
    o += doc.solid(d, P['fur'], P['furSh'], P['furLine'], dx=-8, dy=-8, hi=hi, inner=inner)
    o += cheeks(face.get('cheeks', False))
    o += eyes(face.get('eyes', 'open'), face.get('look', (0, 0)))
    o += brows(face.get('brows', ''))
    o += mouth(face.get('mouth', 'smile'))
    if tilt:
        o = g(o, f'rotate({f(tilt)} {NECK[0]} {NECK[1]})')
    return o


def helmet_back():
    """The glass: a faint tint behind the face + a soft inner rim shadow (so it reads on light ground)."""
    cx, cy, r = HELM
    return circ(cx, cy, r, f'fill="{P["glassIn"]}" opacity="0.22"')


def helmet_front():
    cx, cy, r = HELM
    o = circ(cx, cy, r - 3.2, st('#7FA3C2', 1.6) + ' opacity="0.45"')
    o += circ(cx, cy, r, st(P['glass'], 3.4) + ' opacity="0.8"')
    # the big highlight arc upper-left + a small one
    a0, a1, rr = math.radians(196), math.radians(252), r - 11
    p0 = (cx + rr * math.cos(a0), cy + rr * math.sin(a0))
    p1 = (cx + rr * math.cos(a1), cy + rr * math.sin(a1))
    o += path(f'M{f(p0[0])},{f(p0[1])} A{f(rr)},{f(rr)} 0 0 1 {f(p1[0])},{f(p1[1])}', st(P['white'], 8) + ' opacity="0.85"')
    a2 = math.radians(262)
    p2 = (cx + rr * math.cos(a2), cy + rr * math.sin(a2))
    o += circ(p2[0], p2[1], 4.2, f'fill="{P["white"]}" opacity="0.85"')
    a3, a4, r2 = math.radians(18), math.radians(48), r - 9
    o += path(f'M{f(cx + r2 * math.cos(a3))},{f(cy + r2 * math.sin(a3))} A{f(r2)},{f(r2)} 0 0 1 '
              f'{f(cx + r2 * math.cos(a4))},{f(cy + r2 * math.sin(a4))}', st(P['white'], 4.4) + ' opacity="0.55"')
    return o


def collar(doc):
    cx, cy, rx, ry = COLLAR
    return doc.solid(ell_d(cx, cy, rx, ry), P['trim'], P['trimSh'], P['trimLine'], dx=-3, dy=-4, w=LW * 0.8,
                     inner=path(f'M{f(cx - rx + 12)},{f(cy - 3)} Q{f(cx)},{f(cy - 9)} {f(cx + rx - 14)},{f(cy - 4)}',
                                st(P['white'], 3) + ' opacity="0.6"'))


def tail(doc, pts=None):
    pts = pts or [(118, 236), (90, 222), (72, 198), (66, 170), (72, 148)]
    prof = lambda t: 22 + 34 * math.sin(math.pi * min(1.0, t * 1.15)) ** 0.8
    d = tube_d(pts, 0, 0, prof)
    tip = ell_d(pts[-1][0] + 2, pts[-1][1] + 4, 21, 19)
    cid = doc.clip(f'<path d="{d}"/>')
    o = path(d, fl(P['furLine'], P['furLine'], 2 * LW))
    o += path(d, f'fill="{P["furSh"]}"')
    o += (f'<g clip-path="url(#{cid})"><path d="{d}" fill="{P["fur"]}" transform="translate(-6,-4)"/>'
          f'{path(tip, fl(P["cream"], "none", 0))}'
          f'{path(ptsd([(74, 214), (68, 196), (70, 182)], False), st(P["furSh"], 3) + " opacity='0.7'")}</g>')
    return o


def torso(doc):
    cx, cy, rx, ry = TORSO
    d = ell_d(cx, cy, rx, ry)
    badge = (circ(150, 204, 11, fl(P['trim'], P['trimLine'], 2.6)) +
             path('M154,196 A9,9 0 1 0 154,212 A6.5,6.5 0 1 1 154,196 Z', f'fill="{P["hub"]}"'))
    stripe = path('M98,214 Q150,226 204,212', st(P['trim'], 5))
    return doc.solid(d, P['suit'], P['suitSh'], P['suitLine'], dx=-8, dy=-6, inner=stripe + badge)


def chest_fluff():
    return path(ptsd([(132, 176), (142, 160), (150, 168), (160, 156), (168, 168), (178, 160), (186, 176), (160, 186)]),
                f'fill="{P["cream"]}" stroke="{P["creamSh"]}" stroke-width="2"')


def arm(doc, sh, hand, r=12, w=22, bend=6):
    """A puffy suit sleeve (tube with a soft elbow bend) + lilac cuff + a dark-brown round paw."""
    mx, my = (sh[0] + hand[0]) / 2, (sh[1] + hand[1]) / 2
    dx, dy = hand[0] - sh[0], hand[1] - sh[1]
    dl = math.hypot(dx, dy) or 1
    nx, ny = dy / dl, -dx / dl
    if ny < 0:
        nx, ny = -nx, -ny
    ux, uy = dx / dl, dy / dl
    end = (hand[0] - ux * r * 0.9, hand[1] - uy * r * 0.9)
    d = tube_d([sh, (mx + nx * bend, my + ny * bend), end], w, w * 0.9)
    o = doc.solid(d, P['suit'], P['suitSh'], P['suitLine'], dx=-4, dy=-4)
    cuff = (end[0] - ux * 2, end[1] - uy * 2)
    o += ell(cuff[0], cuff[1], w * 0.52, 5, fl(P['trim'], P['trimLine'], 2.6) +
             f' transform="rotate({f(math.degrees(math.atan2(uy, ux)) + 90)} {f(cuff[0])} {f(cuff[1])})"')
    o += doc.solid(ell_d(hand[0], hand[1], r, r), P['tip'], P['tipLine'], P['tipLine'], dx=-3, dy=-3, w=3.2,
                   inner=ell(hand[0] - 3, hand[1] - 4, r * 0.42, r * 0.28, f'fill="#8E705E" opacity="0.9"'))
    return o


def wand(doc, hand, tipc):
    o = path(f'M{f(hand[0])},{f(hand[1])} L{f(tipc[0])},{f(tipc[1])}', st(P['trimLine'], 7))
    o += path(f'M{f(hand[0])},{f(hand[1])} L{f(tipc[0])},{f(tipc[1])}', st(P['hub'], 3.4))
    o += doc.solid(round_star_d(tipc[0], tipc[1], 17, 8.5, -80), P['lamp'], P['hubSh'], P['lampLine'], dx=-2, dy=-2, w=3)
    for (x, y, r) in ((tipc[0] + 17, tipc[1] - 15, 6), (tipc[0] - 18, tipc[1] - 16, 5), (tipc[0] + 18, tipc[1] + 13, 4.5)):
        o += path(twinkle_d(x, y, r), f'fill="{P["lamp"]}" stroke="{P["lampLine"]}" stroke-width="1.4"')
    return o


FRAMES = {
    #        face                                                          near paw         far paw     tilt  earBack
    'idle':   ({'eyes': 'open', 'mouth': 'smile'},                         GRIP_R,          None,       0,    0),
    'blink':  ({'eyes': 'shut', 'mouth': 'smile'},                         GRIP_R,          None,       0,    0),
    'talk':   ({'eyes': 'open', 'mouth': 'talk'},                          GRIP_R,          None,       0,    0),
    'happy':  ({'eyes': 'open', 'mouth': 'big', 'cheeks': True},           GRIP_R,          None,       0,    0),
    'cheer':  ({'eyes': 'happy', 'mouth': 'big', 'cheeks': True},          (256, 112),      (70, 118),  0,    0),
    'think':  ({'eyes': 'open', 'mouth': 'o', 'brows': 'think', 'look': (2, -3)}, (214, 168), None,     5,    0),
    'oops':   ({'eyes': 'open', 'mouth': 'wavy', 'brows': 'up'},           (252, 126),      None,       -6,   0),
    'honk':   ({'eyes': 'happy', 'mouth': 'howl', 'cheeks': True},         GRIP_R,          None,       -14,  -8),
    'spray':  ({'eyes': 'happy', 'mouth': 'big', 'cheeks': True},          (246, 124),      None,       0,    0),
    'wave':   ({'eyes': 'open', 'mouth': 'big', 'cheeks': True},           (258, 102),      None,       0,    0),
    'giggle': ({'eyes': 'happy', 'mouth': 'big', 'cheeks': True},          (214, 150),      None,       0,    0),
    'hand':   ({'eyes': 'open', 'mouth': 'big'},                           (250, 184),      None,       0,    0),
}
WAND_TIP = (274, 60)
HOLD = (265, 166)        # bottom-centre of the held parcel in rin_hand (between the paws)


def rin_body(doc, name):
    face, hand_n, hand_f, tilt, eb = FRAMES[name]
    o = tail(doc)
    if name == 'hand':   # the far paw reaches forward behind the body, a little higher than the near one
        o += arm(doc, (186, 200), (280, 174), bend=-3)
    if hand_f:
        o += arm(doc, SH_F, hand_f, bend=-6)
    o += torso(doc)
    o += helmet_back()
    o += chest_fluff()
    o += head(doc, face, tilt, eb)
    o += helmet_front()
    o += collar(doc)
    if name == 'wave':   # motion ticks
        o += path('M278,82 Q288,94 284,110', st(P['suitLine'], 3) + ' opacity="0.55"')
        o += path('M266,74 Q276,72 282,76', st(P['suitLine'], 3) + ' opacity="0.55"')
    if name == 'honk':   # "awoo" sound arcs above the helmet
        for i, rr in enumerate((14, 24, 34)):
            cx, cy = 246, 44
            o += path(f'M{f(cx - rr * 0.6)},{f(cy - rr * 0.2)} A{f(rr)},{f(rr)} 0 0 1 {f(cx + rr * 0.5)},{f(cy + rr * 0.55)}',
                      st(P['suitLine'], 3.6 - i * 0.6) + f' opacity="{f(0.85 - i * 0.2)}"')
    if name == 'spray':
        o += arm(doc, SH_N, hand_n)
        o += wand(doc, (hand_n[0] + 4, hand_n[1] - 6), WAND_TIP)
        o += circ(hand_n[0], hand_n[1], 12, fl(P['tip'], P['tipLine'], 3.2))   # paw wrapped over the stick
        return o
    o += arm(doc, SH_N, hand_n)
    return o


def rin_svg(name):
    doc = Doc('t')
    body = rin_body(doc, name)
    return svg(300, 300, body, doc.text())


# ======================================================================= moon gem + title
def moon_gem(doc, cx, by, s=1.0):
    """A chunky faceted lilac moon crystal, bottom-centre (cx, by), ~54*s tall."""
    T = lambda x, y: (cx + x * s, by + y * s)
    out = [T(0, 0), T(-22, -22), T(-14, -44), T(0, -54), T(14, -44), T(22, -22)]
    o = doc.solid(poly_d(out), P['gem'], P['gemSh'], P['gemLine'], dx=-4 * s, dy=-3 * s, w=LW * 0.75 * s,
                  inner=path(poly_d([T(-14, -44), T(0, -54), T(14, -44), T(0, -34)]), f'fill="{P["gemHi"]}"') +
                  path(poly_d([T(-22, -22), T(-14, -44), T(0, -34), T(0, 0)]), f'fill="{P["gem"]}"') +
                  path(f'M{f(T(0, -34)[0])},{f(T(0, -34)[1])} L{f(T(0, 0)[0])},{f(T(0, 0)[1])}', st(P['gemLine'], 1.8 * s) + ' opacity="0.5"') +
                  path(f'M{f(T(-22, -22)[0])},{f(T(-22, -22)[1])} L{f(T(0, -34)[0])},{f(T(0, -34)[1])} L{f(T(22, -22)[0])},{f(T(22, -22)[1])}',
                       st(P['gemLine'], 1.8 * s) + ' opacity="0.5"'))
    o += path(twinkle_d(*T(16, -50), 7 * s), f'fill="{P["white"]}"')
    return o


def title_svg():
    doc = Doc('ti')
    dx, dy = -8, 22     # the seated head/helmet set moved onto the standing body
    o = ''
    # tail (behind)
    o += tail(doc, [(118, 316), (86, 304), (64, 278), (58, 248), (66, 226)])
    # far arm waving up behind (+ motion ticks)
    o += arm(doc, (108, 238), (50, 160), bend=-8)
    o += path('M30,146 Q22,160 28,176', st(P['suitLine'], 3) + ' opacity="0.55"')
    o += path('M44,132 Q56,130 62,138', st(P['suitLine'], 3) + ' opacity="0.55"')
    # legs + boots
    for x in (128, 172):
        o += doc.solid(rrect_d(x - 18, 288, x + 18, 334, 14), P['suit'], P['suitSh'], P['suitLine'], dx=-4, dy=-4)
        o += doc.solid(rrect_d(x - 21, 326, x + 25, 350, 11), P['trim'], P['trimSh'], P['trimLine'], dx=-3, dy=-3,
                       inner=path(f'M{x - 14},331 L{x + 16},331', st(P['white'], 2.6) + ' opacity="0.5"'))
    # body
    d = ell_d(150, 258, 56, 50)
    badge = (circ(180, 238, 12, fl(P['trim'], P['trimLine'], 2.6)) +
             path('M184,229 A10,10 0 1 0 184,247 A7,7 0 1 1 184,229 Z', f'fill="{P["hub"]}"'))
    belt = path('M96,270 Q150,284 205,268', st(P['trim'], 6))
    o += doc.solid(d, P['suit'], P['suitSh'], P['suitLine'], dx=-9, dy=-8, inner=belt + badge)
    # head inside the helmet (shared with the seated frames)
    hd = helmet_back() + chest_fluff() + head(doc, {'eyes': 'open', 'mouth': 'big', 'cheeks': True}) + helmet_front() + collar(doc)
    o += g(hd, f'translate({dx} {dy})')
    # near arm holds the moon gem out in front
    o += arm(doc, (182, 230), (212, 262), bend=-4)
    o += moon_gem(doc, 224, 270, 1.0)
    o += circ(214, 266, 12, fl(P['tip'], P['tipLine'], 3.2)) + ell(211, 262, 5, 3.4, 'fill="#8E705E"')
    return svg(300, 360, o, doc.text())


# ======================================================================= the rover
def wheel_body(doc, cx=40, cy=40, r=38):
    o = ''
    # tread bumps (round knobs on the rim) + the tyre
    for k in range(12):
        a = math.radians(k * 30)
        o += circ(cx + (r - 7.5) * math.cos(a), cy + (r - 7.5) * math.sin(a), 5.8, fl(P['wheelSh'], P['wheelLine'], 3))
    o += circ(cx, cy, r - 7, fl(P['wheel'], P['wheelLine'], 3.6))
    o += path(f'M{f(cx - (r - 13) * 0.82)},{f(cy - (r - 13) * 0.57)} A{f(r - 13)},{f(r - 13)} 0 0 1 '
              f'{f(cx - (r - 13) * 0.1)},{f(cy - (r - 13))}', st('#8C8AA2', 4))
    # cream hub with 5 lilac bolts + a lilac cap
    o += circ(cx, cy, 17, fl(P['hub'], P['wheelLine'], 3))
    o += circ(cx + 2, cy + 2, 12, f'fill="{P["hubSh"]}"') + circ(cx - 1, cy - 1, 11, f'fill="{P["hub"]}"')
    for k in range(5):
        a = math.radians(k * 72 - 90)
        o += circ(cx + 11 * math.cos(a), cy + 11 * math.sin(a), 2.4, f'fill="{P["trimLine"]}"')
    o += circ(cx, cy, 5.5, fl(P['trim'], P['trimLine'], 2))
    return o


def wheel_svg():
    return svg(80, 80, wheel_body(Doc('w')))


def solar_panel(doc):
    """The seat back: a tilted solar panel on a lilac frame, with a little antenna mount on top."""
    c = [(84, 30), (128, 38), (146, 150), (104, 146)]          # tl, tr, br, bl
    o = path('M124,146 L134,104', st(P['bodyLine'], 9)) + path('M124,146 L134,104', st(P['trim'], 4.5))
    o += doc.solid(poly_d(c), P['trim'], P['trimSh'], P['trimLine'], dx=-3, dy=-3, w=LW * 0.85)
    inset = [(89, 38), (123, 45), (139, 140), (108, 137)]
    lines = ''
    for t in (1 / 3, 2 / 3):
        a = (inset[0][0] + (inset[1][0] - inset[0][0]) * t, inset[0][1] + (inset[1][1] - inset[0][1]) * t)
        b = (inset[3][0] + (inset[2][0] - inset[3][0]) * t, inset[3][1] + (inset[2][1] - inset[3][1]) * t)
        lines += path(f'M{f(a[0])},{f(a[1])} L{f(b[0])},{f(b[1])}', st(P['panelHi'], 1.8) + ' opacity="0.75"')
    for t in (0.2, 0.4, 0.6, 0.8):
        a = (inset[0][0] + (inset[3][0] - inset[0][0]) * t, inset[0][1] + (inset[3][1] - inset[0][1]) * t)
        b = (inset[1][0] + (inset[2][0] - inset[1][0]) * t, inset[1][1] + (inset[2][1] - inset[1][1]) * t)
        lines += path(f'M{f(a[0])},{f(a[1])} L{f(b[0])},{f(b[1])}', st(P['panelHi'], 1.8) + ' opacity="0.75"')
    o += path(poly_d(inset), fl(P['panel'], P['panelLine'], 2.2)) + lines
    o += path(poly_d([(91, 41), (106, 44), (95, 70)]), f'fill="{P["white"]}" opacity="0.28"')
    # antenna mount (the renderer draws the springy antenna from ANTENNA upwards)
    o += doc.solid(rrect_d(ANTENNA[0] - 7, ANTENNA[1] - 2, ANTENNA[0] + 7, ANTENNA[1] + 10, 4), P['trim'], P['trimSh'],
                   P['trimLine'], dx=-2, dy=-2, w=2.6)
    return o


def _cart_back(doc):
    o = solar_panel(doc)
    # the tray's inside (back wall + floor), seen over the tub's lip
    o += doc.solid(rrect_d(16, 104, 116, 134, 10), P['inside'], P['insideSh'], P['bodyLine'], dx=-3, dy=-3, w=LW * 0.85,
                   inner=path('M24,116 L108,116', st(P['insideSh'], 2.2)))
    return o


BODY_D = ('M22,118 L114,118 Q122,118 124,126 L126,134 L284,134 Q290,134 292,128 L296,118 Q300,112 306,116 '
          'Q322,130 328,156 Q331,176 328,190 Q324,200 314,200 L26,200 Q12,200 10,186 L8,136 Q8,118 22,118 Z')


def _cart_front(doc):
    o = ''
    # steering column + knob (Rin's near paw rests on the knob)
    o += path(f'M282,134 L{GRIP[0]},{GRIP[1] + 6}', st(P['bodyLine'], 10)) + path(f'M282,134 L{GRIP[0]},{GRIP[1] + 6}', st(P['trim'], 5))
    o += ell(GRIP[0] + 2, GRIP[1] + 4, 13, 5, fl(P['trim'], P['trimLine'], 3))
    inner = (path('M14,150 L332,150', st(P['trim'], 9)) +
             path('M14,150 L332,150', st(P['trimSh'], 2) + ' opacity="0.6" transform="translate(0 3)"') +
             path('M20,128 L112,128', st(P['white'], 4) + ' opacity="0.9"') +
             path('M134,142 L280,142', st(P['white'], 4) + ' opacity="0.9"') +
             ''.join(circ(x, 172, 2.6, f'fill="{P["bodySh"]}"') for x in (140, 156, 172, 188, 204)))
    o += doc.solid(BODY_D, P['body'], P['bodySh'], P['bodyLine'], dx=-7, dy=-7, inner=inner)
    # the moon badge decal
    o += circ(172, 176, 13, fl(P['trim'], P['trimLine'], 2.6))
    o += path('M176,166 A11,11 0 1 0 176,186 A8,8 0 1 1 176,166 Z', f'fill="{P["hub"]}"')
    # wheel wells (the wheels are drawn on top by the renderer)
    for x, y, r in WHEELS:
        o += path(f'M{f(x - r - 7)},200 A{f(r + 7)},{f(r + 7)} 0 0 1 {f(x + r + 7)},200 Z', fl(P['bodySh'], P['bodyLine'], LW))
        o += path(f'M{f(x - r - 1)},200 A{f(r + 1)},{f(r + 1)} 0 0 1 {f(x + r + 1)},200 Z', f'fill="{P["well"]}"')
    # headlight (front) + tail light (back)
    o += doc.solid(ell_d(320, 152, 7.5, 10.5), P['lamp'], P['hubSh'], P['lampLine'], dx=-2, dy=-2, w=3) + \
        ell(318, 148, 2.4, 3.2, f'fill="{P["white"]}"')
    o += doc.solid(rrect_d(4, 132, 14, 150, 4), P['trim'], P['trimSh'], P['trimLine'], dx=-1, dy=-1, w=2.6)
    # front bumper
    o += doc.solid(rrect_d(314, 182, 332, 196, 6), P['trim'], P['trimSh'], P['trimLine'], dx=-2, dy=-2, w=3)
    return o


# ======================================================================= robot + shooting star
def crater_back(doc):
    return (ell(70, 98, 60, 18, fl(P['dustSh'], P['dustLine'], 3)) +
            ell(70, 100, 48, 12, f'fill="#C9C0B0"'))


def crater_front(doc):
    d = 'M10,98 Q12,116 70,116 Q128,116 130,98 Q120,108 70,108 Q20,108 10,98 Z'
    o = doc.solid(d, P['dust'], P['dustSh'], P['dustLine'], dx=-2, dy=-3, w=3)
    o += circ(14, 110, 4, fl(P['pebble'], P['dustLine'], 1.6)) + circ(126, 112, 3.2, fl(P['pebble'], P['dustLine'], 1.6))
    return o


def mouse_svg(wave):
    doc = Doc('m')
    o = crater_back(doc)
    cx, cy = 70, 72
    # antenna
    o += path(f'M{cx + 4},{cy - 26} Q{cx + 8},{cy - 38} {cx + 14},{cy - 44}', st(P['botLine'], 5)) + \
        path(f'M{cx + 4},{cy - 26} Q{cx + 8},{cy - 38} {cx + 14},{cy - 44}', st(P['botSh'], 2.2))
    o += circ(cx + 15, cy - 45, 5.5, fl(P['dot'], P['lampLine'], 2.4))
    if wave:   # a little claw arm waving up
        o += path(f'M{cx + 22},{cy + 6} Q{cx + 40},{cy} {cx + 44},{cy - 22}', st(P['botLine'], 9)) + \
            path(f'M{cx + 22},{cy + 6} Q{cx + 40},{cy} {cx + 44},{cy - 22}', st(P['botSh'], 4.5))
        o += path(f'M{cx + 38},{cy - 22} Q{cx + 38},{cy - 34} {cx + 44},{cy - 34} M{cx + 50},{cy - 22} Q{cx + 52},{cy - 34} {cx + 46},{cy - 35}',
                  st(P['botLine'], 4))
        o += path(f'M{cx + 56},{cy - 40} Q{cx + 62},{cy - 30} {cx + 58},{cy - 20}', st(P['botLine'], 2.4) + ' opacity="0.55"')
    # side bolts (ears)
    for s in (-1, 1):
        o += doc.solid(rrect_d(cx + s * 27 - 5, cy - 8, cx + s * 27 + 5, cy + 8, 4), P['trim'], P['trimSh'], P['trimLine'],
                       dx=-1, dy=-1, w=2.4)
    o += doc.solid(ell_d(cx, cy, 27, 26), P['bot'], P['botSh'], P['botLine'], dx=-5, dy=-5, w=3.2,
                   hi=ell(cx - 12, cy - 15, 7, 4, f'fill="{P["white"]}" opacity="0.8" transform="rotate(-30 {cx - 12} {cy - 15})"'))
    # eye-screen
    o += circ(cx + 1, cy - 1, 16, fl(P['screen'], P['botLine'], 2.6))
    o += path(f'M{cx - 10},{cy - 9} A14,14 0 0 1 {cx + 2},{cy - 15}', st(P['screenHi'], 3))
    if wave:   # a heart on the screen
        hx, hy = cx + 1, cy + 1
        o += path(f'M{hx},{hy + 8} C{hx - 14},{hy - 1} {hx - 9},{hy - 13} {hx},{hy - 6} C{hx + 9},{hy - 13} {hx + 14},{hy - 1} {hx},{hy + 8} Z',
                  fl(P['heart'], P['heartLine'], 1.8))
    else:      # two happy dots + a tiny smile
        o += circ(cx - 5, cy - 3, 3.3, f'fill="{P["dot"]}"') + circ(cx + 7, cy - 3, 3.3, f'fill="{P["dot"]}"')
        o += path(f'M{cx - 4},{cy + 5} Q{cx + 1},{cy + 9} {cx + 6},{cy + 5}', st(P['dot'], 2.2))
    o += ell(cx - 15, cy + 10, 4.5, 2.8, f'fill="{P["cheek"]}" opacity="0.85"') + ell(cx + 17, cy + 10, 4.5, 2.8, f'fill="{P["cheek"]}" opacity="0.85"')
    o += crater_front(doc)
    # claws resting on the rim
    for x in ((50,) if wave else (50, 90)):
        o += ell(x, 100, 8, 5.5, fl(P['botSh'], P['botLine'], 2.4)) + path(f'M{x},{98} L{x},{104}', st(P['botLine'], 1.8))
    return svg(140, 120, o, doc.text())


def bird_svg(sing):
    doc = Doc('b')
    o = ''
    cx, cy = 66, 58
    spin = -8 if sing else 0
    # pastel tail: three soft streamers behind (to the left)
    for col, y0, y1, w in ((P['tailA'], -12, -26, 11), (P['tailB'], 0, 2, 12), (P['tailC'], 12, 26, 10)):
        d = tube_d([(cx - 12, cy + y0 * 0.6), (cx - 30, cy + y0 * 0.9 + 2), (cx - 48, cy + y1 * 0.8), (cx - 60, cy + y1)],
                   0, 0, lambda t, w=w: w * (1 - 0.75 * t))
        o += path(d, fl(col, P['starLine'], 1.6) + ' opacity="0.95"')
    star = round_star_d(cx, cy, 40, 23, -90 + spin, 5, 0.5)
    o += doc.solid(star, P['star'], P['starSh'], P['starLine'], dx=-4, dy=-4, w=3.2,
                   hi=ell(cx - 14, cy - 16, 7, 4, f'fill="{P["white"]}" opacity="0.9" transform="rotate(-35 {cx - 14} {cy - 16})"'))
    ex, ey = cx, cy + 2
    if sing:
        for s in (-1, 1):
            x = ex + s * 9
            o += path(f'M{x - 5},{ey + 1} Q{x},{ey - 6} {x + 5},{ey + 1}', st(P['eye'], 2.8))
        o += ell(ex, ey + 11, 5, 6, fl(P['mouth'], P['mouth'], 1.6)) + ell(ex, ey + 14, 3, 2, f'fill="{P["tongue"]}"')
        for (x, y, r) in ((cx + 42, cy - 30, 6), (cx + 34, cy - 44, 4.2), (cx + 50, cy - 12, 3.6)):
            o += path(twinkle_d(x, y, r), f'fill="{P["star"]}" stroke="{P["starLine"]}" stroke-width="1.4"')
    else:
        for s in (-1, 1):
            x = ex + s * 9
            o += ell(x, ey, 3.6, 4.6, f'fill="{P["eye"]}"') + circ(x - 1.2, ey - 1.8, 1.5, f'fill="{P["white"]}"')
        o += path(f'M{ex - 6},{ey + 9} Q{ex},{ey + 14} {ex + 6},{ey + 9}', st(P['mouth'], 2.4))
    o += ell(ex - 16, ey + 8, 4.5, 3, f'fill="{P["cheek"]}" opacity="0.9"') + ell(ex + 16, ey + 8, 4.5, 3, f'fill="{P["cheek"]}" opacity="0.9"')
    return svg(120, 100, o, doc.text())


# ======================================================================= icon
def rover_with_rin(doc, frame='happy', cargo=True):
    gg = _cart_back(doc)
    gg += f'<g transform="translate({RIN_OFF[0]} {RIN_OFF[1]})">{rin_body(doc, frame)}</g>'
    if cargo:
        gg += moon_gem(doc, TRAY[0], TRAY[1] - 6, 1.05)
    gg += _cart_front(doc)
    for x, y, r in WHEELS:
        gg += f'<g transform="translate({x - 40} {y - 40}) scale({f(r / 38)})">{wheel_body(doc)}</g>'
    # antenna as the renderer draws it
    ax, ay = ANTENNA
    gg += path(f'M{ax},{ay} Q{ax - 6},{ay - 36} {ax - 4},{ay - 66}', st(P['suitLine'], 3.4))
    gg += circ(ax - 4, ay - 70, 12, f'fill="{P["lamp"]}" opacity="0.35"') + circ(ax - 4, ay - 70, 7, fl(P['lamp'], P['lampLine'], 2.4))
    return gg


def icon_svg():
    doc = Doc('i')
    sky = doc.add('linearGradient', '<stop offset="0" stop-color="#1F2550"/><stop offset="1" stop-color="#3B4280"/>',
                  'x1="0" y1="0" x2="0" y2="1"')
    o = f'<rect width="512" height="512" fill="url(#{sky})"/>'
    # stars (deterministic)
    s = 7
    for i in range(46):
        s = (s * 1103515245 + 12345) % 2147483648
        x = s % 512
        s = (s * 1103515245 + 12345) % 2147483648
        y = s % 250
        s = (s * 1103515245 + 12345) % 2147483648
        r = 1.2 + (s % 100) / 100 * 1.8
        o += circ(x, y, r, f'fill="#FFF4D6" opacity="{f(0.55 + (s % 7) / 16)}"')
    for (x, y, r) in ((70, 60, 11), (452, 120, 9), (250, 40, 7)):
        o += path(twinkle_d(x, y, r), 'fill="#FFF4D6"')
    # ringed planet (top right)
    o += ell(410, 70, 54, 13, st('#C9C1E8', 7) + ' transform="rotate(-16 410 70)" opacity="0.9"')
    o += circ(410, 70, 34, fl('#B9B0E0', '#8C83B8', 3.4))
    o += path('M384,58 Q400,44 420,42', st('#E2DCF6', 5) + ' opacity="0.8"')
    o += path('M360,86 Q410,92 460,54', st('#C9C1E8', 6))
    # ground
    o += path('M0,250 Q128,226 256,240 Q384,254 512,232 L512,512 L0,512 Z', f'fill="{P["dust"]}"')
    o += path('M0,250 Q128,226 256,240 Q384,254 512,232', st('#FFFFFF', 5) + ' opacity="0.5"')
    for (x, y, rx, ry) in ((70, 300, 34, 9), (300, 282, 26, 7), (440, 496, 40, 9), (60, 506, 30, 6)):
        o += ell(x, y, rx, ry, f'fill="{P["dustSh"]}"') + path(f'M{x - rx},{y} A{rx},{ry} 0 0 0 {x + rx},{y}', st('#FFFFFF', 3) + ' opacity="0.6"')
    # dome (right)
    dx_, dy_ = 438, 300
    o += ell(dx_, dy_ + 4, 76, 14, f'fill="#AEABC4"')
    o += path(f'M{dx_ - 64},{dy_} A64,64 0 0 1 {dx_ + 64},{dy_} Z', fl('#D8ECF7', '#7C8FB0', 4) + ' fill-opacity="0.9"')
    o += path(f'M{dx_ - 46},{dy_ - 26} A52,52 0 0 1 {dx_ - 10},{dy_ - 56}', st('#FFFFFF', 6) + ' opacity="0.9"')
    o += ell(dx_ + 10, dy_ - 18, 20, 14, 'fill="#FFE7A8" opacity="0.8"')
    o += path(f'M{dx_},{dy_ - 64} L{dx_},{dy_ - 88}', st('#6E6B8E', 4)) + circ(dx_, dy_ - 92, 7, fl('#FFF4D6', '#B39A64', 2.4))
    o += path(rrect_d(dx_ - 76, dy_ - 4, dx_ + 76, dy_ + 14, 8), fl('#D4D2E0', '#6E6B8E', 3.4))
    o += path(rrect_d(dx_ - 14, dy_ - 30, dx_ + 14, dy_ + 4, 10), fl('#BDBAD2', '#6E6B8E', 3))
    # moon road: a gentle curve across the foreground, lamps along both edges, a crater bump
    rp = [(-60, 470), (100, 462), (260, 452), (400, 432), (580, 404)]
    rd = ptsd(rp, False)
    o += path(rd, st('#38365A', 116)) + path(rd, st('#5F5C82', 104))
    o += path(rd, st('#4A4770', 30) + ' opacity="0.35" transform="translate(0 30)"')
    o += path(rd, st('#D9D6EE', 5) + ' stroke-dasharray="22 20"')
    c = catmull(rp, 40)
    acc, nxt = 0.0, 0.0
    for q in range(1, len(c)):
        acc += math.dist(c[q], c[q - 1])
        if acc >= nxt:
            nxt += 44
            dx_, dy_ = c[q][0] - c[q - 1][0], c[q][1] - c[q - 1][1]
            L = math.hypot(dx_, dy_) or 1
            for sgn in (-1, 1):
                x, y = c[q][0] - dy_ / L * 49 * sgn, c[q][1] + dx_ / L * 49 * sgn
                o += circ(x, y, 10, 'fill="#FFF4D6" opacity="0.28"') + circ(x, y, 4.8, fl('#FFF4D6', '#B39A64', 1.4))
    o += ell(470, 432, 22, 7, 'fill="#4A4770"') + path('M448,432 A22,7 0 0 0 492,432', st('#8C89B0', 2.4))
    # Rin in her rover, big and central, wheels on the road
    k = 1.14
    tx, ty = 214 - GROUND[0] * k, 462 - GROUND[1] * k
    o += ell(214, 460, 176, 15, 'fill="#262446" opacity="0.4"')
    o += f'<g transform="translate({f(tx)} {f(ty)}) scale({k})">{rover_with_rin(doc)}</g>'
    return svg(512, 512, o, doc.text())


# ======================================================================= points
def write_points():
    js = f"""/* Rin's Moon Rover — MR.RIN_POINTS (written by tools/art_rin.py; do not edit by hand).
 * Rin frames: 300x300 viewBox, Rin (baby fox astronaut) seated facing RIGHT. Rover (cart): 340x240 viewBox facing RIGHT.
 * Rin is drawn at the SAME scale as the rover (1 unit = 1 unit): put Rin's seat anchor on cart.seat, i.e. draw the
 * Rin frame at cart offset (cart.seat - seat) = ({RIN_OFF[0]}, {RIN_OFF[1]}). Compose: cart_back -> Rin -> cargo -> cart_front -> wheels.
 *   seat       Rin's seat anchor (bottom of her bottom) in the Rin frame
 *   trunkTip   the star of the sparkler wand in rin_spray (emit the sparkle fountain here, direction up-forward ~ -70 deg)
 *   trunkHold  rin_hand: bottom-centre of the held parcel (just above the cupped paws)
 *   mouth      mouth centre; box = union of all seated frames' opaque pixels [x0, y0, x1, y1] (Rin frame)
 *   cart.ground  wheel contact point; cart.seat where Rin's seat anchor goes; cart.wheels [cx, cy, r] (wheel.svg is
 *              80x80 with r 38 -> scale r / 38, its centre (40, 40) on [cx, cy]); cart.tray bottom-centre of the cargo
 *              (the tub's lip in cart_front covers the bottom ~10 units); cart.antenna = the antenna root (top of the
 *              solar panel; draw the springy line ~70 units straight up from here, ball at the tip);
 *              cart.box = the composed Rin + rover + wheels (idle frame, no antenna) bounding box in CART coords
 *              (y0 < 0: Rin's helmet rises above the cart viewBox). */
(function (MR) {{
  'use strict';
  MR.RIN_POINTS = {{ seat: [{SEAT[0]}, {SEAT[1]}], trunkTip: [{WAND_TIP[0]}, {WAND_TIP[1]}], trunkHold: [{HOLD[0]}, {HOLD[1]}],
    mouth: [{MOUTH[0]}, {MOUTH[1]}], box: {BOX},
    cart: {{ ground: [{GROUND[0]}, {GROUND[1]}], seat: [{CART_SEAT[0]}, {CART_SEAT[1]}],
      wheels: [{', '.join(f'[{x}, {y}, {r}]' for x, y, r in WHEELS)}], tray: [{TRAY[0]}, {TRAY[1]}],
      antenna: [{ANTENNA[0]}, {ANTENNA[1]}], box: {CART_BOX} }} }};
}})(typeof window !== 'undefined' ? (window.MR = window.MR || {{}}) : (globalThis.MR = globalThis.MR || {{}}));
"""
    with open(JS_OUT, 'w') as fh:
        fh.write(js)


# measured with tools/rin_sheet.js (union of opaque pixels); update if the art changes
BOX = [40, 20, 299, 255]
CART_BOX = [1, -70, 335, 232]


def main():
    for name in FRAMES:
        write(f'characters/rin_{name}.svg', rin_svg(name))
    write('characters/rin_title.svg', title_svg())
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
