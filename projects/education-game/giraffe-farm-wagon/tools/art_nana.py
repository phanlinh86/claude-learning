#!/usr/bin/env python3
"""Character art generator for Nana's Hay Wagon Puzzle (character artist A). 100 % original vector art.

Writes (relative to game/assets/default/):
  characters/nana_{idle,blink,talk,happy,cheer,think,oops,wave,point,ooh}.svg + nana_full_wave.svg
        0 0 300 300, FEET ANCHOR (150,292). Nana = a small, round, chubby chibi GIRAFFE CALF standing on the meadow,
        3/4 view facing RIGHT (towards the board), eyes on the viewer: pale buff coat with soft rounded caramel patches,
        a cream muzzle, two little ossicones with dark round tips, floppy ears, big lashed eyes, rosy cheeks, a short
        soft mane, a tufted tail, little dark hooves and a tiny straw sun hat with a sage ribbon tilted between the
        ossicones. Torso, back legs and tail are identical in every frame; only the head (position / tilt), the neck
        that joins it, the face, the front legs and the hat lift change.
        docs/art/nana_hand.json gives per frame the active hoof, the mouth, the head top, the near eye and where the
        leaf umbrella goes.
  characters/leaf_umbrella.svg              0 0 240 200, a big sage leaf on a stem, stem bottom anchor (120,196)
  characters/chick.svg, chick_flap.svg      0 0 160 140, bottom anchor (80,136), facing right; flap = both wings up,
                                            beak open "peep" (the body is in the same place)
  icon.svg                                  0 0 512 512, full bleed, opaque, no text

Usage: python3 tools/art_nana.py [outDir]   then  node tools/nana_sheet.js  (sheets + measured bboxes)
Style (docs/DESIGN.md §0.1 + §3): flat cartoon, ~4 px outline in a darker tone of the fill (never black), one-step cel
shade (lower right) + one soft highlight (upper left); no <text>/fonts/scripts/external refs, no filters.
Deterministic: re-running gives byte-identical files.
"""
import json
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'game', 'assets', 'default')
HAND_JSON = os.path.join(ROOT, 'docs', 'art', 'nana_hand.json')
LW = 4.2  # visible outline width at viewBox 300 (drawn as a 2×LW under-stroke, so only the outer half shows)

P = {  # Nana palette (DESIGN.md 0.1) — never an answer colour
    'coat': '#F3DDB0', 'coatSh': '#E2C48E', 'line': '#8A5E3A',
    'far': '#E6CB98', 'farSh': '#D4B47C',                 # far legs: one step darker so they sit behind
    'patch': '#C98B57', 'patchSh': '#AE7445',
    'muzzle': '#FBEEDB', 'muzzleSh': '#EEDCC0', 'muzzleLine': '#C9A47A',
    'oss': '#E9CF9E', 'ossTip': '#6E4A30', 'ossTipLine': '#4E3422',
    'ear': '#F6D2C4',
    'eye': '#2F2A3A', 'white': '#FFFFFF', 'cheek': '#F4B0A3',
    'mouth': '#7C3B33', 'tongue': '#F28F86', 'nostril': '#8A5E3A',
    'mane': '#C98B57', 'maneSh': '#AE7445',
    'hoof': '#6E4A30', 'hoofLine': '#4E3422',
    'hat': '#EBD49B', 'hatSh': '#D9BE7E', 'hatLine': '#B39A5C', 'ribbon': '#9CC59A', 'ribbonLine': '#6F9A6D',
    'paper': '#FBF5E8', 'paperSh': '#EFE3CC', 'paperLine': '#B9A27A',
}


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


def ellp(cx, cy, rx, ry, ang=0):
    """An ellipse as a path (so it can be rotated / translated inside clip paths without a transform attribute)."""
    pts = []
    for i in range(4):
        a = i * math.pi / 2
        x, y = rot(rx * math.cos(a), ry * math.sin(a), ang)
        pts.append((cx + x, cy + y))
    k = 0.5523
    d = f'M{f(pts[0][0])},{f(pts[0][1])}'
    for i in range(4):
        a0, a1 = i * math.pi / 2, (i + 1) * math.pi / 2
        p0 = (rx * math.cos(a0), ry * math.sin(a0))
        p1 = (rx * math.cos(a1), ry * math.sin(a1))
        c0 = (p0[0] - k * rx * math.sin(a0), p0[1] + k * ry * math.cos(a0))
        c1 = (p1[0] + k * rx * math.sin(a1), p1[1] - k * ry * math.cos(a1))
        c0, c1, e = (rot(*c0, ang), rot(*c1, ang), rot(*p1, ang))
        d += (f' C{f(cx + c0[0])},{f(cy + c0[1])} {f(cx + c1[0])},{f(cy + c1[1])} {f(cx + e[0])},{f(cy + e[1])}')
    return d + ' Z'


def blob(cx, cy, r, seed, n=6, ang=0, sq=1.0):
    """A soft rounded giraffe patch: an irregular n-gon smoothed with quadratic curves (deterministic)."""
    pts = []
    for i in range(n):
        j = math.sin(seed * 12.9898 + i * 78.233) * 43758.5453
        j = j - math.floor(j)
        a = 2 * math.pi * i / n + seed * 0.7
        rr = r * (0.8 + 0.34 * j)
        x, y = rot(rr * math.cos(a), rr * math.sin(a) * sq, ang)
        pts.append((cx + x, cy + y))
    mid = lambda p, q: ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
    m0 = mid(pts[0], pts[1])
    d = f'M{f(m0[0])},{f(m0[1])}'
    for i in range(n):
        p, q = pts[(i + 1) % n], pts[(i + 2) % n]
        m = mid(p, q)
        d += f' Q{f(p[0])},{f(p[1])} {f(m[0])},{f(m[1])}'
    return d + ' Z'


class Doc:
    """Collects <defs> with unique ids (the prefix lets several drawings share one file, e.g. the icon)."""

    def __init__(self, prefix='p'):
        self.prefix, self.defs, self.n = prefix, [], 0

    def uid(self, k='g'):
        self.n += 1
        return f'{self.prefix}{k}{self.n}'

    def clip(self, inner):
        cid = self.uid('c')
        self.defs.append(f'<clipPath id="{cid}">{inner}</clipPath>')
        return cid

    def solid(self, ds, base, shade, line, w=LW, dx=-9, dy=-8, lit='', dark='', hi=''):
        """Union of path data `ds` drawn as ONE flat-cartoon shape: an under-stroke outline (only its outer half shows,
        so overlapping parts merge without inner lines), a shade fill, the base colour on the part that is also inside
        the shape shifted by (dx,dy) (= one-step cel shade at the lower right), `dark` = details in their shade colour,
        `lit` = the same details in their lit colour, `hi` = highlight on top. All clipped to the shape."""
        if isinstance(ds, str):
            ds = [ds]
        o = ''.join(path(d, f'fill="{line}" stroke="{line}" stroke-width="{f(2 * w)}" stroke-linejoin="round"') for d in ds)
        o += ''.join(path(d, f'fill="{shade}"') for d in ds)
        c1 = self.clip(''.join(path(d) for d in ds))
        c2 = self.clip(''.join(path(d, f'transform="translate({f(dx)},{f(dy)})"') for d in ds))
        o += (f'<g clip-path="url(#{c1})">{dark}<g clip-path="url(#{c2})">'
              f'<rect x="-600" y="-600" width="1600" height="1600" fill="{base}"/>{lit}</g>{hi}</g>')
        return o


def limb(p0, c, p1, w, base, shade, line, hoof=True, ang_extra=0):
    """A raised leg as a thick rounded stroke with a little dark hoof at its end."""
    d = f'M{f(p0[0])},{f(p0[1])} Q{f(c[0])},{f(c[1])} {f(p1[0])},{f(p1[1])}'
    o = path(d, st(line, w + 2 * LW)) + path(d, st(shade, w))
    o += path(d, st(base, w - 7) + ' transform="translate(-2,-2)"')
    if hoof:
        a = math.degrees(math.atan2(p1[1] - c[1], p1[0] - c[0])) + ang_extra
        hx, hy = p1[0] + 3 * math.cos(math.radians(a)), p1[1] + 3 * math.sin(math.radians(a))
        hd = ellp(hx, hy, 8.5, w / 2 + 1.5, a)
        o += path(hd, fl(P['hoof'], P['hoofLine'], 3.2))
        o += path(ellp(hx - 2, hy - 2.5, 3, 2, a), 'fill="#FFFFFF" opacity=".25"')
    return o


def star4(x, y, s, fill='#FFF6C8', line='#E2C86A', w=1.6):
    return path(f'M{f(x)},{f(y - s)} L{f(x + s * 0.3)},{f(y - s * 0.3)} L{f(x + s)},{f(y)} L{f(x + s * 0.3)},{f(y + s * 0.3)} '
                f'L{f(x)},{f(y + s)} L{f(x - s * 0.3)},{f(y + s * 0.3)} L{f(x - s)},{f(y)} L{f(x - s * 0.3)},{f(y - s * 0.3)} Z',
                f'fill="{fill}" stroke="{line}" stroke-width="{f(w)}" stroke-linejoin="round"')


# ------------------------------------------------------------------ jigsaw piece outline
KNOB = [((0.36, 0), (0.41, 0), (0.43, 0.05), (0.40, 0.10)), (None, (0.36, 0.19), (0.42, 0.27), (0.5, 0.27)),
        (None, (0.58, 0.27), (0.64, 0.19), (0.60, 0.10)), (None, (0.57, 0.05), (0.59, 0), (0.64, 0))]


def piece_d(cx, cy, s, tabs=(1, 1, -1, 0), ang=0):
    """Classic jigsaw piece: square of side s around (cx,cy); tabs (top,right,bottom,left): 1 knob out, -1 in, 0 flat."""
    h = s / 2
    corners = [(-h, -h), (h, -h), (h, h), (-h, h)]
    outs = [(0, -1), (1, 0), (0, 1), (-1, 0)]

    def T(x, y):
        x, y = rot(x, y, ang)
        return f'{f(cx + x)},{f(cy + y)}'
    d = f'M{T(*corners[0])}'
    for e in range(4):
        a, b, o, sg = corners[e], corners[(e + 1) % 4], outs[e], tabs[e]

        def E(u, v):
            return (a[0] + (b[0] - a[0]) * u + o[0] * v * s * sg, a[1] + (b[1] - a[1]) * u + o[1] * v * s * sg)
        if sg:
            d += f' L{T(*E(0.36, 0))}'
            for seg in KNOB:
                pts = [E(*p) for p in seg[1:]]
                d += ' C' + ' '.join(T(*p) for p in pts)
        d += f' L{T(*b)}'
    return d + ' Z'


def pumpkin_piece(doc, cx, cy, s, ang=0, tabs=(1, 1, -1, 1), fill=None):
    """A puzzle piece with a little painted pumpkin (title). Neutral cream unless `fill` = (base, shade, line, light)."""
    dd = piece_d(cx, cy, s, tabs, ang)
    k = s / 60
    fx, fy = rot(-2 * k, 3 * k, ang)
    fx, fy = cx + fx, cy + fy
    fo = f'<g transform="translate({f(fx)},{f(fy)}) rotate({f(ang)}) scale({f(k)})">'
    fo += path('M0,-10 Q2,-17 7,-19', st('#7AA678', 3.2))
    fo += path('M2,-12 Q12,-20 16,-12 Q8,-8 2,-12 Z', fl('#9CC59A', '#7AA678', 1.4))
    fo += ell(-7, 1, 9, 11, fl('#F2A65A', '#C97F3E', 1.6)) + ell(7, 1, 9, 11, fl('#F2A65A', '#C97F3E', 1.6))
    fo += ell(0, 1, 8, 12, fl('#F6B46C', '#C97F3E', 1.6))
    fo += ell(-3, -4, 2.4, 4, 'fill="#FFFFFF" opacity=".45"')
    fo += '</g>'
    if fill:
        base, shade, line, light = fill
        hi = ell(cx - s * 0.2, cy - s * 0.2, s * 0.13, s * 0.07, f'fill="{light}" transform="rotate(-40 {f(cx - s * 0.2)} {f(cy - s * 0.2)})"')
        return doc.solid([dd], base, shade, line, w=2.6, dx=-4, dy=-4, hi=hi)
    hi = path(piece_d(cx - 3 * k, cy - 3 * k, s * 0.86, tabs, ang), 'fill="#FFFFFF" opacity=".35"')
    return doc.solid([dd], P['paper'], P['paperSh'], P['paperLine'], w=2.4, dx=-4, dy=-4, hi=hi + fo)


# ======================================================================= NANA
# Fixed body (identical in every frame)
TORSO = (124, 222, 58, 35)         # ellipse: x 66-182, y 187-257
HEAD0 = (176, 100)                 # head centre in the rest pose
HEAD_S = 1.1                       # head drawing scale (head-local units × HEAD_S = frame px)
NECK_B = ((136, 214), (180, 220))  # neck base left / right (inside the torso)
LEGS = {                           # standing legs: centre x, bottom y, width; far legs a step darker and higher
    'farBack': (122, 287, 22), 'farFront': (176, 287, 22),
    'nearBack': (96, 292, 25), 'nearFront': (154, 292, 25),
}
LEG_TOP = 232
SH_N = (156, 236)                  # near front shoulder (raised leg start)
SH_F = (180, 230)                  # far front shoulder

# Head-local geometry (origin = head centre, before the pose's tilt)
CRANIUM = (0, 0, 49, 44)
MUZZLE = (31, 24, 31, 22)
EYE_N = (-11, -4, 11.5, 14.5)
EYE_F = (22, -9, 9.5, 12.5)
MOUTH_L = (36, 35)
OSS = (((-24, -34), (-33, -64)), ((16, -40), (24, -70)))   # (base, tip)
HAT_L = (-4, -45)


def legpath(cx, bottom, w, top=LEG_TOP):
    x0, x1 = cx - w / 2, cx + w / 2
    return (f'M{f(x0)},{f(top)} L{f(x0)},{f(bottom - 7)} Q{f(x0)},{f(bottom)} {f(x0 + 7)},{f(bottom)} '
            f'L{f(x1 - 7)},{f(bottom)} Q{f(x1)},{f(bottom)} {f(x1)},{f(bottom - 7)} L{f(x1)},{f(top)} Z')


def hoofpath(cx, bottom, w):
    x0, x1 = cx - w / 2, cx + w / 2
    return (f'M{f(x0)},{f(bottom - 13)} Q{f(cx)},{f(bottom - 16)} {f(x1)},{f(bottom - 13)} L{f(x1)},{f(bottom - 6)} '
            f'Q{f(x1)},{f(bottom)} {f(x1 - 6)},{f(bottom)} L{f(x0 + 6)},{f(bottom)} Q{f(x0)},{f(bottom)} {f(x0)},{f(bottom - 6)} Z')


def standing_leg(doc, key):
    cx, b, w = LEGS[key]
    far = key.startswith('far')
    base, shade = (P['far'], P['farSh']) if far else (P['coat'], P['coatSh'])
    dark = lit = ''
    if not far:   # a small patch on the near legs, just under the tummy
        pd = blob(cx + 1, LEG_TOP + 26, 7, 3 + cx, n=5)
        dark, lit = path(pd, f'fill="{P["patchSh"]}"'), path(pd, f'fill="{P["patch"]}"')
    o = doc.solid([legpath(cx, b, w)], base, shade, P['line'], dx=-6, dy=0, dark=dark, lit=lit)
    o += doc.solid([hoofpath(cx, b, w)], P['hoof'], '#5A3B26', P['hoofLine'], w=3.2, dx=-4, dy=0,
                   hi=ell(cx - w * 0.18, b - 9, w * 0.16, 2, 'fill="#FFFFFF" opacity=".22"'))
    return o


def tail():
    d = 'M72,212 C58,214 52,226 50,244'
    o = path(d, st(P['line'], 7 + 2 * 3.2)) + path(d, st(P['coatSh'], 7))
    tuft = 'M50,236 C40,240 38,256 46,264 C50,268 56,268 58,262 C62,254 60,242 50,236 Z'
    o += path(tuft, fl(P['patchSh'], P['line'], 3.2))
    o += path('M48,246 Q46,254 49,261 M54,244 Q55,252 54,259', st(P['line'], 1.8) + ' opacity=".6"')
    return o


def bez(p0, c0, c1, p1, t):
    u = 1 - t
    return tuple(u * u * u * p0[i] + 3 * u * u * t * c0[i] + 3 * u * t * t * c1[i] + t * t * t * p1[i] for i in range(2))


class Pose:
    def __init__(self, hx=0, hy=0, hr=0, eyes='open', mouth='smile', brows=None, look=(0, 0), hat_lift=0, hat_ang=0,
                 near=None, far=None, ears=0, extra=None, cheek=1.0):
        self.hx, self.hy, self.hr = HEAD0[0] + hx, HEAD0[1] + hy, hr
        self.eyes, self.mouth, self.brows, self.look = eyes, mouth, brows, look
        self.hat_lift, self.hat_ang, self.near, self.far, self.ears = hat_lift, hat_ang, near, far, ears
        self.extra, self.cheek = extra or [], cheek

    def g(self, x, y):
        """head-local → frame coordinates"""
        x, y = rot(x * HEAD_S, y * HEAD_S, self.hr)
        return self.hx + x, self.hy + y


def neck_shape(p):
    BL, BR = NECK_B
    TL, TR = p.g(-30, 22), p.g(12, 38)
    c = ((BL[0] + 6, BL[1] - 26), (TL[0] - 8, TL[1] + 22), (TR[0] + 6, TR[1] + 20), (BR[0] + 6, BR[1] - 26))
    d = (f'M{f(BL[0])},{f(BL[1])} C{f(c[0][0])},{f(c[0][1])} {f(c[1][0])},{f(c[1][1])} {f(TL[0])},{f(TL[1])} '
         f'L{f(TR[0])},{f(TR[1])} C{f(c[2][0])},{f(c[2][1])} {f(c[3][0])},{f(c[3][1])} {f(BR[0])},{f(BR[1])} Z')
    left = (BL, c[0], c[1], TL)
    right = (BR, c[3], c[2], TR)
    return d, left, right


def mane(p, left):
    o = ''
    BL, c0, c1, TL = left
    for i, t in enumerate((0.42, 0.55, 0.68, 0.81, 0.93)):
        x, y = bez(BL, c0, c1, TL, t)
        o += circ(x - 4, y + 1, 8.5 - i * 0.4, fl(P['mane'], P['line'], 3.4))
    return o


def body_shapes(p):
    nd, left, right = neck_shape(p)
    tx, ty, rx, ry = TORSO
    return [ellp(tx, ty, rx, ry, -4), nd], left, right


def body_patches(p, left, right):
    pts = [(86, 208, 12, 1), (116, 200, 13, 2), (148, 207, 11, 3), (100, 236, 12, 4), (132, 232, 13, 5),
           (164, 236, 9, 6), (73, 230, 8, 7), (172, 216, 8, 8)]
    # neck patches: along the neck's middle line, alternating sides
    for i, (t, side, r) in enumerate(((0.3, -0.25, 10), (0.55, 0.28, 9.5), (0.8, -0.2, 8.5))):
        a = bez(*left, t)
        b = bez(*right, t)
        u = 0.5 + side
        pts.append((a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, r, 20 + i))
    dark = lit = ''
    for (x, y, r, s) in pts:
        d = blob(x, y, r * 1.18, s, n=6, sq=0.85)
        dark += path(d, f'fill="{P["patchSh"]}"')
        lit += path(d, f'fill="{P["patch"]}"')
    return dark, lit


def ear(doc, side, lift):
    """floppy ear, head-local. side -1 = left (back of the head), +1 = right."""
    if side < 0:
        bx, by, tx, ty = -38, -24, -76, -16 - lift
    else:
        bx, by, tx, ty = 36, -30, 72, -34 - lift
    ang = math.degrees(math.atan2(ty - by, tx - bx))
    L = math.hypot(tx - bx, ty - by)
    cx, cy = (bx + tx) / 2, (by + ty) / 2
    outer = ellp(cx, cy, L / 2 + 4, 11, ang)
    inner = ellp(cx + 2 * math.cos(math.radians(ang)), cy + 2 * math.sin(math.radians(ang)) + 1, L / 2 - 4, 5.6, ang)
    return doc.solid([outer], P['coat'], P['coatSh'], P['line'], dx=-3, dy=-4, lit=path(inner, f'fill="{P["ear"]}"'),
                     dark=path(inner, f'fill="#E9BBAA"'))


def ossicone(doc, base, tip):
    d = f'M{f(base[0])},{f(base[1])} L{f(tip[0])},{f(tip[1])}'
    o = path(d, st(P['line'], 11 + 2 * LW)) + path(d, st(P['oss'], 11))
    o += doc.solid([ellp(tip[0], tip[1], 8.5, 8)], P['ossTip'], '#5A3B26', P['ossTipLine'], w=3.4, dx=-3, dy=-3,
                   hi=circ(tip[0] - 2.6, tip[1] - 2.8, 2.4, 'fill="#FFFFFF" opacity=".35"'))
    return o


def eye(cx, cy, rx, ry, mode, look, near=True):
    lx, ly = look
    o = ''
    if mode in ('open', 'wide', 'up'):
        if mode == 'wide':
            rx, ry = rx * 1.08, ry * 1.1
        if mode == 'up':
            ry *= 0.92
        o += ell(cx, cy, rx, ry, f'fill="{P["eye"]}"')
        o += ell(cx + lx * 0.25, cy + ry * 0.45, rx * 0.55, ry * 0.25, 'fill="#4A4258"')   # soft lower glow
        o += circ(cx - rx * 0.32 + lx, cy - ry * 0.38 + ly, rx * 0.4, 'fill="#FFFFFF"')
        o += circ(cx + rx * 0.35 + lx * 0.6, cy + ry * 0.3 + ly * 0.6, rx * 0.17, 'fill="#FFFFFF"')
        # lashes on the outer upper rim
        sgn = -1 if near else 1
        for i, a in enumerate((-150, -128) if near else (-30, -52)):
            ax, ay = cx + rx * math.cos(math.radians(a)), cy + ry * math.sin(math.radians(a))
            ex, ey = ax + sgn * (6 - i) * 0.9, ay - (5 - i)
            o += path(f'M{f(ax)},{f(ay)} Q{f(ax + sgn * 2)},{f(ay - 3)} {f(ex)},{f(ey)}', st(P['eye'], 2.6))
    elif mode == 'blink':   # calm closed eye ‿ with lashes
        o += path(f'M{f(cx - rx)},{f(cy)} Q{f(cx)},{f(cy + ry * 0.7)} {f(cx + rx)},{f(cy)}', st(P['eye'], 3.4))
        sgn = -1 if near else 1
        x0 = cx - rx if near else cx + rx
        o += path(f'M{f(x0)},{f(cy)} L{f(x0 + sgn * 5)},{f(cy - 3)}', st(P['eye'], 2.6))
    elif mode == 'happy':   # ^^
        o += path(f'M{f(cx - rx)},{f(cy + 3)} Q{f(cx)},{f(cy - ry * 0.9)} {f(cx + rx)},{f(cy + 3)}', st(P['eye'], 3.8))
        sgn = -1 if near else 1
        x0 = cx - rx if near else cx + rx
        o += path(f'M{f(x0)},{f(cy + 3)} L{f(x0 + sgn * 5)},{f(cy)}', st(P['eye'], 2.6))
    return o


def mouth(mode):
    mx, my = MOUTH_L
    m, t, ln = P['mouth'], P['tongue'], P['line']
    if mode == 'smile':
        return path(f'M{f(mx - 11)},{f(my - 3)} Q{f(mx)},{f(my + 6)} {f(mx + 11)},{f(my - 4)}', st(m, 3.2))
    if mode == 'big':
        d = f'M{f(mx - 13)},{f(my - 4)} Q{f(mx)},{f(my - 1)} {f(mx + 13)},{f(my - 5)} Q{f(mx + 11)},{f(my + 12)} {f(mx)},{f(my + 12)} Q{f(mx - 12)},{f(my + 11)} {f(mx - 13)},{f(my - 4)} Z'
        return (path(d, fl(m, m, 2.4)) + ell(mx, my + 8, 6.5, 3.4, f'fill="{t}"'))
    if mode == 'talk':
        return (ell(mx, my + 2, 7.5, 6.5, fl(m, m, 2.2)) + ell(mx, my + 5.4, 4.6, 2.4, f'fill="{t}"'))
    if mode == 'o':
        return ell(mx, my + 1, 4.6, 5.6, fl(m, m, 2.2)) + ell(mx, my + 3.4, 2.4, 1.6, f'fill="{t}"')
    if mode == 'hmm':
        return path(f'M{f(mx - 8)},{f(my + 1)} Q{f(mx - 3)},{f(my - 3)} {f(mx + 1)},{f(my + 1)} Q{f(mx + 5)},{f(my + 4)} {f(mx + 9)},{f(my - 1)}', st(m, 3))
    if mode == 'side':
        return path(f'M{f(mx - 6)},{f(my + 1)} Q{f(mx + 3)},{f(my + 4)} {f(mx + 11)},{f(my - 4)}', st(m, 3.2))
    return ''


def hat(doc, lift, ang):
    """tiny straw sun hat with a sage ribbon, head-local, tilted"""
    hx, hy = HAT_L
    o = f'<g transform="translate({f(hx)},{f(hy - lift)}) rotate({f(-12 + ang)})">'
    brim = ellp(0, 0, 31, 9.5)
    o += doc.solid([brim], P['hat'], P['hatSh'], P['hatLine'], w=3.4, dx=-4, dy=-3,
                   lit=''.join(path(f'M{f(x)},{f(-4 + abs(x) * 0.08)} L{f(x * 1.12)},{f(5 - abs(x) * 0.08)}', st(P['hatSh'], 1.4)) for x in (-24, -14, 14, 24)))
    crown = 'M-16,1 C-17,-10 -12,-21 0,-21 C12,-21 17,-10 16,1 Q0,6 -16,1 Z'
    o += doc.solid([crown], P['hat'], P['hatSh'], P['hatLine'], w=3.4, dx=-4, dy=-3,
                   hi=ell(-6, -14, 4, 2.4, 'fill="#FFFFFF" opacity=".4" transform="rotate(-25 -6 -14)"'))
    band = 'M-16.5,-6 Q0,-2 16.5,-6 L16.2,0.5 Q0,5.5 -16.2,0.5 Z'
    o += path(band, fl(P['ribbon'], P['ribbonLine'], 2.2))
    # little bow at the back (left)
    o += path('M-14,-3 Q-24,-10 -26,-2 Q-22,3 -14,-1 Z', fl(P['ribbon'], P['ribbonLine'], 2))
    o += path('M-14,-1 Q-22,6 -20,11 Q-15,8 -12,1 Z', fl(P['ribbon'], P['ribbonLine'], 2))
    o += circ(-14, -2, 3, fl('#8DB78B', P['ribbonLine'], 1.8))
    o += '</g>'
    return o


def head(doc, p):
    o = f'<g transform="translate({f(p.hx)},{f(p.hy)}) rotate({f(p.hr)}) scale({f(HEAD_S)})">'
    for (b, t) in OSS:
        o += ossicone(doc, b, t)
    o += ear(doc, -1, p.ears)
    o += ear(doc, 1, p.ears)
    cr = ellp(*CRANIUM)
    mz = ellp(*MUZZLE)
    pd = [blob(-30, -21, 9, 41, n=5, sq=0.9)]
    dark = ''.join(path(d, f'fill="{P["patchSh"]}"') for d in pd)
    lit = ''.join(path(d, f'fill="{P["patch"]}"') for d in pd)
    hi = ell(-22, -26, 14, 7, 'fill="#FFFFFF" opacity=".28" transform="rotate(-30 -22 -26)"')
    o += doc.solid([cr, mz], P['coat'], P['coatSh'], P['line'], dx=-8, dy=-7, dark=dark, lit=lit, hi=hi)
    # muzzle (cream) on top, a thin seam on its upper-left side
    mx, my, mrx, mry = MUZZLE
    o += doc.solid([mz], P['muzzle'], P['muzzleSh'], P['line'], w=0.01, dx=-5, dy=-5,
                   hi=ell(mx - 8, my - 10, 9, 4, 'fill="#FFFFFF" opacity=".5" transform="rotate(-15 23 14)"'))
    o += path(f'M{f(mx - mrx + 1)},{f(my + 8)} Q{f(mx - mrx - 1)},{f(my - mry + 2)} {f(mx + 2)},{f(my - mry + 0.5)}', st(P['muzzleLine'], 2.2))
    # nostrils
    o += ell(mx + 12, my - 8, 2.6, 3.4, f'fill="{P["nostril"]}" transform="rotate(20 {f(mx + 12)} {f(my - 8)})"')
    o += ell(mx + 25, my - 9, 2.2, 3.2, f'fill="{P["nostril"]}" transform="rotate(20 {f(mx + 25)} {f(my - 9)})"')
    # cheeks
    o += ell(-24, 14, 10 * p.cheek, 6.4 * p.cheek, f'fill="{P["cheek"]}" opacity=".85"')
    o += ell(-27, 12, 2.6, 1.6, 'fill="#FFFFFF" opacity=".5"')
    o += mouth(p.mouth)
    # eyes
    o += eye(*EYE_F, p.eyes, p.look, near=False)
    o += eye(*EYE_N, p.eyes, p.look, near=True)
    if p.brows:
        r = p.brows
        o += path(f'M{f(EYE_N[0] - 9)},{f(EYE_N[1] - 22 - r)} Q{f(EYE_N[0])},{f(EYE_N[1] - 27 - r)} {f(EYE_N[0] + 8)},{f(EYE_N[1] - 22 - r)}', st(P['line'], 3))
        o += path(f'M{f(EYE_F[0] - 6)},{f(EYE_F[1] - 19 - r)} Q{f(EYE_F[0] + 1)},{f(EYE_F[1] - 23 - r)} {f(EYE_F[0] + 8)},{f(EYE_F[1] - 18 - r)}', st(P['line'], 3))
    # tiny forelock under the hat
    o += path('M-12,-40 Q-18,-50 -8,-52 Q-6,-44 -2,-42', fl(P['mane'], P['line'], 2.6))
    o += hat(doc, p.hat_lift, p.hat_ang)
    o += '</g>'
    return o


def motion(x, y, r, a0, a1, n=2):
    o = ''
    for i in range(n):
        rr = r + i * 7
        s = (x + rr * math.cos(math.radians(a0)), y + rr * math.sin(math.radians(a0)))
        e = (x + rr * math.cos(math.radians(a1)), y + rr * math.sin(math.radians(a1)))
        o += path(f'M{f(s[0])},{f(s[1])} A{f(rr)},{f(rr)} 0 0 1 {f(e[0])},{f(e[1])}', st('#FFFFFF', 3.4) + ' opacity=".9"')
        o += path(f'M{f(s[0])},{f(s[1])} A{f(rr)},{f(rr)} 0 0 1 {f(e[0])},{f(e[1])}', st(P['line'], 1.6) + ' opacity=".55"')
    return o


def nana(doc, p, hold=None):
    """returns (svg body, active hoof point)"""
    o = ''
    raised_near = p.near is not None
    raised_far = p.far is not None
    # far legs (behind everything)
    o += standing_leg(doc, 'farBack')
    if raised_far:
        c, e = p.far
        o += limb(SH_F, c, e, 21, P['far'], P['farSh'], P['line'])
    else:
        o += standing_leg(doc, 'farFront')
    o += tail()
    shapes, left, right = body_shapes(p)
    o += mane(p, left)
    o += standing_leg(doc, 'nearBack')
    if not raised_near:
        o += standing_leg(doc, 'nearFront')
    dark, lit = body_patches(p, left, right)
    hi = ell(96, 202, 24, 8, 'fill="#FFFFFF" opacity=".28" transform="rotate(-12 96 202)"')
    o += doc.solid(shapes, P['coat'], P['coatSh'], P['line'], dx=-10, dy=-8, dark=dark, lit=lit, hi=hi)
    o += head(doc, p)
    hoof = (LEGS['nearFront'][0], LEGS['nearFront'][1] - 6)
    if raised_far:
        hoof = p.far[1]
    if raised_near:
        c, e = p.near
        o += limb(SH_N, c, e, 23, P['coat'], P['coatSh'], P['line'])
        if not (raised_far and hold):
            hoof = e
    if hold:
        o += hold(doc, p.near[1] if raised_near else hoof)
    for x in p.extra:
        o += x
    return o, hoof


def poses():
    return {
        'idle': Pose(),
        'blink': Pose(eyes='blink'),
        'talk': Pose(mouth='talk'),
        'happy': Pose(hy=-2, mouth='big', look=(0, -0.5), cheek=1.15, ears=4),
        'cheer': Pose(hy=-6, hr=-4, eyes='happy', mouth='big', hat_lift=12, hat_ang=-8, ears=10, cheek=1.2,
                      near=((190, 232), (210, 190)), far=((214, 222), (234, 194)),
                      extra=[motion(210, 190, 18, -150, -90), motion(236, 192, 16, -60, 0)]),
        'think': Pose(hx=-3, hy=2, hr=-11, eyes='up', look=(1.5, -3.5), mouth='side', brows=2, ears=-4,
                      near=((194, 226), (204, 168))),
        'oops': Pose(hx=-6, hy=1, hr=7, eyes='wide', mouth='o', brows=5, hat_lift=4, hat_ang=6, ears=8, look=(0, -1)),
        'wave': Pose(mouth='big', look=(0.5, 0), near=((206, 232), (228, 170)), ears=3,
                     extra=[motion(228, 170, 20, -160, -100), motion(228, 170, 20, -40, 20)]),
        'point': Pose(hx=16, hy=-10, hr=9, look=(3, -1.5), mouth='smile', ears=2, near=((204, 236), (238, 212))),
        'ooh': Pose(hx=2, hy=-4, hr=-5, eyes='happy', mouth='o', hat_lift=6, hat_ang=-4, ears=6, cheek=1.2),
        'full_wave': Pose(mouth='big', look=(0.5, 0), far=((216, 214), (236, 170)), near=((194, 242), (204, 228)), ears=3,
                          extra=[motion(236, 170, 18, -150, -95), motion(236, 170, 18, -40, 10)]),
    }


def hum_lines(p):
    """happy giraffe hum: three little curved puff lines near the mouth (no music notes)"""
    mx, my = p.g(*MOUTH_L)
    o = ''
    for i, (dx, dy, r) in enumerate(((16, -2, 8), (26, -10, 11), (36, -20, 14))):
        o += path(f'M{f(mx + dx)},{f(my + dy + r)} A{f(r)},{f(r)} 0 0 0 {f(mx + dx)},{f(my + dy - r)}'.replace('A', 'A'),
                  st('#FFFFFF', 4) + ' opacity=".9"')
        o += path(f'M{f(mx + dx)},{f(my + dy + r)} A{f(r)},{f(r)} 0 0 0 {f(mx + dx)},{f(my + dy - r)}', st(P['line'], 1.8) + ' opacity=".6"')
    return o


# leaf umbrella placement (same for every frame — render uses ONE placement): the stem bottom sits at Nana's mouth,
# the leaf is drawn BEHIND Nana and spreads over her head + hat. umbrella stem bottom (120,196) → Nana point (x, y),
# scaled by scale, rotated rot deg about the stem bottom.
LEAF_C = (120, 62)       # canopy centre in the leaf sprite


def umbrella_place(p):
    ax, ay = p.g(MOUTH_L[0] + 6, MOUTH_L[1] - 2)
    cx, cy = p.hx - 6, p.hy - 96               # canopy centre: above the head, over the hat
    vx, vy = cx - ax, cy - ay
    L = math.hypot(vx, vy)
    scale = L / (196 - LEAF_C[1])
    r = math.degrees(math.atan2(vx, -vy))
    return {'x': round(ax, 1), 'y': round(ay, 1), 'scale': round(scale, 3), 'rot': round(r, 1), 'behind': True}


def head_top(p):
    ys = [p.g(t[0], t[1] - 8.5)[1] for (_, t) in OSS]
    ys.append(p.g(HAT_L[0], HAT_L[1] - 21 - p.hat_lift)[1])
    return round(min(ys))


def write_nana():
    PS = poses()
    PS['ooh'].extra.append(hum_lines(PS['ooh']))
    umb = umbrella_place(PS['idle'])
    tbl = {}
    for name, p in PS.items():
        d = Doc('p')
        hold = None
        if name == 'full_wave':
            def hold(doc, hp):
                return pumpkin_piece(doc, hp[0] + 4, hp[1] - 24, 50, -10)
        b, hoof = nana(d, p, hold)
        write(f'characters/nana_{name}.svg', svg(300, 300, b, ''.join(d.defs)))
        mx, my = p.g(*MOUTH_L)
        ex, ey = p.g(EYE_N[0], EYE_N[1])
        tbl[name] = {'paw': [round(hoof[0]), round(hoof[1])], 'mouth': [round(mx), round(my)], 'hatTop': head_top(p),
                     'eye': [round(ex), round(ey)], 'umbrella': umb}
    old = {}
    if os.path.exists(HAND_JSON):
        try:
            with open(HAND_JSON) as fh:
                old = json.load(fh)
        except ValueError:
            old = {}
    for k in tbl:   # keep the measured bbox (tools/nana_sheet.js refreshes it)
        if k in old and 'bbox' in old[k]:
            tbl[k]['bbox'] = old[k]['bbox']
    os.makedirs(os.path.dirname(HAND_JSON), exist_ok=True)
    with open(HAND_JSON, 'w') as fh:
        json.dump({'_about': ('Nana (giraffe calf) per frame, in the 0 0 300 300 viewBox (feet anchor 150,292). paw = the '
                              'active front hoof (cheer / think / wave / point: the raised near hoof; full_wave: the waving '
                              'far hoof; else the standing near front hoof); mouth = mouth centre (hum lines start here); '
                              'hatTop = y of the top of the head (ossicone tips / hat; speech-bubble tail / stars over the '
                              'head); eye = near eye centre; umbrella = where characters/leaf_umbrella.svg goes in the rain '
                              'mood: its stem bottom (120,196) at (x,y) (= her mouth: she holds the stem), scaled by scale, '
                              'rotated rot deg about the stem bottom, drawn behind Nana; the leaf covers the head + hat. '
                              'Same for every frame. bbox = measured opaque box (added by tools/nana_sheet.js).'),
                   **tbl}, fh, indent=1)
        fh.write('\n')
    return tbl


# ======================================================================= LEAF UMBRELLA
def leaf_umbrella():
    d = Doc('u')
    sage, sageSh, sageLn, sageHi = '#9CC59A', '#7AA678', '#567E55', '#C3DEBE'
    stem = 'M120,196 C124,170 114,130 120,100'
    o = path(stem, st(sageLn, 9 + 2 * 3.4)) + path(stem, st(sageSh, 9)) + path(stem, st(sageHi, 2.6) + ' opacity=".6" transform="translate(-2,0)"')
    blade = ('M8,96 C8,46 58,10 120,10 C182,10 232,46 232,96 '
             'Q216,84 198,94 Q178,78 154,90 Q138,80 120,92 Q102,80 86,90 Q62,78 42,94 Q24,84 8,96 Z')
    hi = path('M38,68 C52,44 80,26 110,20', st('#FFFFFF', 6) + ' opacity=".35"')
    veins = path('M120,92 L120,16', st(sageHi, 3) + ' opacity=".8"')
    for (x, y) in ((22, 88), (52, 50), (88, 26), (152, 26), (188, 50), (218, 88)):
        veins += path(f'M120,{f(60 + (y - 50) * 0.5)} Q{f((120 + x) / 2)},{f((60 + y) / 2 - 8)} {x},{y}', st(sageHi, 2.4) + ' opacity=".75"')
    o += d.solid([blade], sage, sageSh, sageLn, w=3.6, dx=-12, dy=-6, lit=veins, dark=veins, hi=hi)
    o += circ(120, 92, 4, fl(sageSh, sageLn, 2.4))
    for (x, y, r) in ((70, 46, 4), (166, 38, 3.4), (194, 66, 3)):
        o += ell(x, y, r, r * 1.2, 'fill="#FFFFFF" opacity=".6"')
    return svg(240, 200, o, ''.join(d.defs))


# ======================================================================= CHICK
CK = {'body': '#FFF1B0', 'sh': '#F2DC86', 'line': '#B8984A', 'beak': '#F2A86B', 'beakLine': '#C47A3E',
      'eye': '#3A3040', 'cheek': '#F6B9A0'}


def chick(flap=False):
    d = Doc('g')
    o = ''
    # feet
    for x in (66, 90):
        o += path(f'M{x},118 L{x},133 M{x - 6},134 L{x + 6},134 M{x},133 L{x + 7},128', st(CK['beakLine'], 6.4))
        o += path(f'M{x},118 L{x},133 M{x - 6},134 L{x + 6},134 M{x},133 L{x + 7},128', st(CK['beak'], 3.2))
    bodyd = ellp(76, 90, 44, 38)
    headd = ellp(104, 58, 28, 26)
    tuftd = 'M100,34 C96,22 102,14 106,22 C108,12 116,14 113,26 C120,20 124,28 115,34 Z'
    taild = 'M36,82 L22,72 L28,86 L18,88 L34,96 Z'
    wing_far = ''
    if flap:   # far wing up behind the body
        wing_far = d.solid(['M70,70 C66,50 70,34 80,26 C84,38 88,52 86,66 C84,74 76,76 70,70 Z'],
                           CK['body'], CK['sh'], CK['line'], w=3.2, dx=-4, dy=-4)
    o += wing_far
    hi = ell(62, 70, 14, 8, 'fill="#FFFFFF" opacity=".5" transform="rotate(-30 62 70)"') + \
        ell(96, 44, 8, 5, 'fill="#FFFFFF" opacity=".55" transform="rotate(-30 96 44)"')
    fluff = ''.join(path(f'M{x},{y} q3,-4 6,0', st(CK['sh'], 2)) for (x, y) in ((56, 110), (74, 116), (92, 112)))
    o += d.solid([bodyd, headd, tuftd, taild], CK['body'], CK['sh'], CK['line'], w=3.2, dx=-7, dy=-7, lit=fluff, dark=fluff, hi=hi)
    # wing (near)
    if flap:
        wing = 'M68,88 C58,70 48,52 34,42 C32,58 36,74 44,84 C50,92 60,96 68,94 Z'
    else:
        wing = 'M50,86 C56,74 76,74 84,86 C86,98 74,108 62,106 C54,104 48,96 50,86 Z'
    o += d.solid([wing], CK['body'], CK['sh'], CK['line'], w=2.6, dx=-4, dy=-4)
    o += path('M58,96 q6,4 14,2' if not flap else 'M42,58 q6,10 10,20', st(CK['line'], 1.8) + ' opacity=".6"')
    # beak
    if flap:   # open beak: "peep!"
        o += path('M126,54 L142,50 L128,60 Z', fl(CK['beak'], CK['beakLine'], 2.4))
        o += path('M127,62 L140,66 L126,66 Z', fl(CK['beak'], CK['beakLine'], 2.4))
        o += path('M127,60 L138,61 L127,64 Z', 'fill="#C9614E"')
        o += path('M148,42 l8,-6 M150,54 l10,0 M148,66 l8,5', st(CK['line'], 2.6) + ' opacity=".7"')
    else:
        o += path('M126,54 C134,54 142,58 144,61 C140,64 132,66 126,64 Z', fl(CK['beak'], CK['beakLine'], 2.4))
        o += path('M128,61 L142,61', st(CK['beakLine'], 1.4))
    # eye + cheek
    if flap:
        o += path('M106,52 Q111,45 116,52', st(CK['eye'], 3))
    else:
        o += ell(111, 50, 4.6, 5.4, f'fill="{CK["eye"]}"') + circ(109.6, 48.2, 1.8, 'fill="#FFFFFF"')
    o += ell(114, 64, 6, 3.8, f'fill="{CK["cheek"]}" opacity=".8"')
    return svg(160, 140, o, ''.join(d.defs))


# ======================================================================= ICON
def tractor(x, y, s=1.0):
    """little sage-green tractor facing LEFT (pulling to the left), origin = ground under the back wheel centre"""
    g = f'<g transform="translate({f(x)},{f(y)}) scale({f(s)})">'
    sage, sageSh, sageLn = '#8FBF8A', '#76A672', '#4F7A4C'
    g += path('M-60,-30 L-60,-52 Q-60,-58 -54,-58 L-10,-58 L-6,-30 Z', fl(sage, sageLn, 3.4))   # hood
    g += path('M-12,-30 L-12,-92 L30,-92 L30,-30 Z', fl(sage, sageLn, 3.4))                    # cab
    g += path('M-20,-96 Q9,-112 38,-96 L38,-90 L-20,-90 Z', fl('#F4EAD2', '#B9A27A', 3))       # roof
    g += rect(-6, -84, 28, 26, 4, fl('#DDEFF3', '#7E9AA3', 2.4))                                # window
    g += path('M-48,-58 L-48,-74', st('#6F6A66', 6)) + ell(-48, -84, 8, 6, 'fill="#FFFFFF" opacity=".85"')
    g += circ(-58, -42, 5, fl('#FFF6C8', '#B9A27A', 2)) + path('M-54,-36 Q-48,-32 -42,-36', st(sageLn, 2.4))
    for (cx, r) in ((8, 30), (-46, 16)):
        g += circ(cx, -r, r, fl('#5E5A5A', '#3E3A3A', 3.4)) + circ(cx, -r, r * 0.45, fl('#F4EAD2', '#8A8070', 2.4))
    return g + '</g>'


def wagon(x, y, w):
    o = ''
    for cx in (x + 16, x + w - 16):
        o += circ(cx, y - 14, 14, fl('#6F5A44', '#4E3E2E', 3)) + circ(cx, y - 14, 5, fl('#EBCB7A', '#8A6440', 2))
    o += path(f'M{x - 6},{y - 52} Q{x + w / 2},{y - 96} {x + w + 6},{y - 52} Z', fl('#EBCB7A', '#B99442', 3))
    for i in range(7):
        sx = x + 6 + i * (w - 12) / 6
        o += path(f'M{f(sx)},{y - 54} l{f(4 - i % 3 * 3)},-10', st('#D2AE58', 2.4))
    o += rect(x, y - 52, w, 22, 4, fl('#C79A64', '#8A6440', 3))
    o += path(f'M{x + 4},{y - 41} L{x + w - 4},{y - 41}', st('#A87C4C', 2))
    return o


def icon():
    d = Doc('i')
    g = d.uid('s')
    d.defs.append(f'<linearGradient id="{g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#86CDF0"/>'
                  f'<stop offset="1" stop-color="#E2F4FB"/></linearGradient>')
    o = rect(0, 0, 512, 512, 0, f'fill="url(#{g})"')
    o += circ(70, 64, 34, 'fill="#FFF3C4"') + circ(70, 64, 46, 'fill="#FFF3C4" opacity=".35"')
    for (x, y, k) in ((200, 64, 0.9), (420, 40, 0.7)):
        o += (ell(x, y, 50 * k, 18 * k, 'fill="#FFFFFF" opacity=".95"') + circ(x - 16 * k, y - 12 * k, 22 * k, 'fill="#FFFFFF" opacity=".95"')
              + circ(x + 14 * k, y - 18 * k, 26 * k, 'fill="#FFFFFF" opacity=".95"'))
    # farm hills with a patchwork of fields, a far barn + silo
    o += path('M0,250 C90,206 190,220 290,240 C380,212 450,206 512,222 L512,512 L0,512 Z', 'fill="#C9DFA0"')
    o += path('M0,262 C60,244 130,248 190,262 L190,300 L0,300 Z', 'fill="#E2D59A" opacity=".8"')
    o += path('M290,240 C360,222 440,216 512,230 L512,290 L300,290 Z', 'fill="#B5D48E" opacity=".9"')
    o += path('M0,300 C80,284 170,292 260,300 C340,290 440,288 512,296 L512,512 L0,512 Z', 'fill="#A9CF86"')
    # fence
    for x in range(-4, 512, 40):
        o += rect(x, 272, 10, 40, 3, fl('#D9B98C', '#A88A5E', 2.2))
    o += rect(0, 280, 512, 8, 3, fl('#D9B98C', '#A88A5E', 2)) + rect(0, 296, 512, 8, 3, fl('#D9B98C', '#A88A5E', 2))
    o += path('M0,316 C140,306 300,318 512,310 L512,512 L0,512 Z', 'fill="#A9CF86"')
    # farm sign board (picture board) on two posts, one piece-shaped shadow
    bx, by, bw, bh = 262, 108, 236, 206
    o += path(f'M{bx + 46},{by + bh} L{bx + 46},{430} M{bx + bw - 46},{by + bh} L{bx + bw - 46},{430}', st('#8A6440', 18)) + \
        path(f'M{bx + 46},{by + bh} L{bx + 46},{430} M{bx + bw - 46},{by + bh} L{bx + bw - 46},{430}', st('#B98A5E', 11))
    o += rect(bx + 6, by + 10, bw, bh, 14, 'fill="#5E4A3A" opacity=".18"')
    o += d.solid([f'M{bx + 14},{by} L{bx + bw - 14},{by} Q{bx + bw},{by} {bx + bw},{by + 14} L{bx + bw},{by + bh - 14} Q{bx + bw},{by + bh} {bx + bw - 14},{by + bh} L{bx + 14},{by + bh} Q{bx},{by + bh} {bx},{by + bh - 14} L{bx},{by + 14} Q{bx},{by} {bx + 14},{by} Z'],
                 '#C79A64', '#B98A5E', '#8A6440', w=3.4, dx=-6, dy=-6,
                 lit=''.join(path(f'M{bx},{by + k}  L{bx + bw},{by + k}', st('#A87C4C', 2) + ' opacity=".6"') for k in (68, 138)))
    ix, iy, iw, ih = bx + 16, by + 16, bw - 32, bh - 32
    cid = d.clip(rect(ix, iy, iw, ih, 6))
    o += f'<g clip-path="url(#{cid})">' + rect(ix, iy, iw, ih, 0, 'fill="#FBF5E8"')
    o += rect(ix, iy, iw, 80, 0, 'fill="#D5EAF3" opacity=".9"')
    o += path(f'M{ix},{iy + 100} C{ix + 60},{iy + 74} {ix + 140},{iy + 90} {ix + iw},{iy + 78} L{ix + iw},{iy + ih} L{ix},{iy + ih} Z', 'fill="#CFE3BC"')
    o += circ(ix + 34, iy + 30, 14, 'fill="#FBE8B4"')
    # a little watercolour hen house in the picture
    o += path(f'M{ix + 24},{iy + 150} L{ix + 24},{iy + 112} L{ix + 54},{iy + 92} L{ix + 84},{iy + 112} L{ix + 84},{iy + 150} Z', 'fill="#E9C9B4"')
    o += rect(ix + 44, iy + 124, 18, 26, 8, 'fill="#B98A72" opacity=".7"')
    o += '</g>' + rect(ix, iy, iw, ih, 6, 'fill="none" stroke="#A87C4C" stroke-width="2.4"')
    sx, sy, ss = ix + 136, iy + 100, 72
    slot = piece_d(sx, sy, ss, (1, 1, -1, 1))
    o += path(slot, 'fill="rgba(40,36,60,0.34)" stroke="rgba(40,36,60,0.5)" stroke-width="6" stroke-linejoin="round"')
    o += path(slot, 'fill="none" stroke="rgba(255,255,255,0.8)" stroke-width="3" stroke-dasharray="10 8" stroke-linejoin="round"')
    for (x, y) in ((bx + 10, by + 10), (bx + bw - 10, by + 10)):
        o += circ(x, y, 4, fl('#D8D2C4', '#6F6A66', 1.6))
    # farm track + hay wagon + tractor
    o += path('M0,452 C160,444 330,458 512,448 L512,512 L0,512 Z', 'fill="#D8C29A"')
    o += path('M0,452 C160,444 330,458 512,448', st('#C2AA80', 3))
    o += wagon(264, 470, 118)
    o += path('M384,452 L410,452', st('#6F5A44', 5))
    o += tractor(440, 474, 0.78)
    o += path('M0,500 C150,494 330,506 512,498 L512,512 L0,512 Z', 'fill="#8DB86C" opacity=".6"')
    # Nana bottom-left, holding up a red piece with the raised near hoof
    sc = 1.24
    tx, ty = 132 - 150 * sc, 512 - 292 * sc + 4
    pd = Doc('ip')
    held = {}

    def hold(doc, hp):
        px, py = hp[0] + 18, hp[1] - 14
        held['p'] = (px, py)
        return pumpkin_piece(doc, px, py, ss / sc, -8, (1, 1, -1, 1), fill=('#E84A4A', '#C23A3D', '#A8282E', '#F7A0A0'))
    p = Pose(mouth='big', look=(1.5, -0.5), hy=-2, cheek=1.15, ears=4, near=((226, 236), (258, 204)))
    pb, _ = nana(pd, p, hold)
    d.defs.extend(pd.defs)
    o += ell(116, 506, 100, 10, 'fill="#5E7A4A" opacity=".25"')
    o += f'<g transform="translate({f(tx)},{f(ty)}) scale({sc})">{pb}</g>'
    px, py = tx + held['p'][0] * sc, ty + held['p'][1] * sc
    o += star4(px - 50, py - 30, 13, w=2.4) + star4(px + 50, py - 40, 10, w=2) + star4(sx + 80, sy - 92, 11, w=2)
    return svg(512, 512, o, ''.join(d.defs))


def main():
    tbl = write_nana()
    write('characters/leaf_umbrella.svg', leaf_umbrella())
    write('characters/chick.svg', chick(False))
    write('characters/chick_flap.svg', chick(True))
    write('icon.svg', icon())
    for k, v in tbl.items():
        print(f'{k:10s} paw {v["paw"]} mouth {v["mouth"]} hatTop {v["hatTop"]} eye {v["eye"]}')
    print('umbrella', tbl['idle']['umbrella'])


if __name__ == '__main__':
    main()
