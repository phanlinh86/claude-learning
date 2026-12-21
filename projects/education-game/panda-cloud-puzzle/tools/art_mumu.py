#!/usr/bin/env python3
"""Character art generator for Mumu's Cloud Puzzle (character artist A). 100 % original vector art.

Writes (relative to game/assets/default/):
  characters/mumu_{idle,blink,talk,happy,cheer,think,oops,wave,point,ooh}.svg + mumu_full_wave.svg
        0 0 300 300, FEET ANCHOR (150,292). Mumu = a small, round, chubby chibi BABY PANDA girl standing on the cloud
        meadow, 3/4 view facing RIGHT (towards the board), eyes on the viewer: cream-white fur, soft charcoal ears, arms,
        legs and tilted tear-drop eye patches with big shiny eyes, a tiny nose, rosy cheeks and a soft tan aviator cap
        with round cream goggles pushed up on it (a cloud explorer). Legs, tail and torso are identical in every frame;
        only the head (position / tilt), the face, the arms and the cap lift change.
        docs/art/mumu_hand.json gives per frame the active paw, the mouth, the head top, the near eye and where the
        leaf umbrella goes.
  characters/leaf_umbrella.svg              0 0 240 200, four long sage bamboo leaves fanned from a short bamboo stem,
                                            stem bottom anchor (120,196)
  characters/chick.svg, chick_flap.svg      0 0 160 140, bottom anchor (80,136), facing right: the CLOUD LAMB (internal
                                            name `chick`); flap = shaking its cloud wool happily, eyes ^^, sparkle
                                            droplets flying off (the body is in the same place)
  icon.svg                                  0 0 512 512, full bleed, opaque, no text

Usage: python3 tools/art_mumu.py [outDir]   then  node tools/mumu_sheet.js  (sheets + measured bboxes)
Style (docs/DESIGN.md §C.1 + §3): flat cartoon, ~4 px outline in a darker tone of the fill (never black), one-step cel
shade (lower right) + one soft highlight (upper left); no <text>/fonts/scripts/external refs, no filters.
Deterministic: re-running gives byte-identical files.
"""
import json
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'game', 'assets', 'default')
HAND_JSON = os.path.join(ROOT, 'docs', 'art', 'mumu_hand.json')
LW = 4.2  # visible outline width at viewBox 300 (drawn as a 2×LW under-stroke, so only the outer half shows)

P = {  # Mumu palette (DESIGN.md C.1) — never an answer colour
    'fur': '#FBF9F4', 'furSh': '#E7E2DA', 'line': '#4A4652',
    'blk': '#3B3946', 'blkSh': '#2C2A35', 'blkLine': '#24222C', 'blkHi': '#5A5766',
    'farBlk': '#33313D', 'farBlkSh': '#27252F',           # far limbs: one step darker so they sit behind
    'eye': '#22202A', 'white': '#FFFFFF', 'cheek': '#F6B3B0',
    'mouth': '#6E3B44', 'tongue': '#EE9A98', 'nose': '#2C2A35',
    'pad': '#6C6878',
    'cap': '#D9B48A', 'capSh': '#C49C70', 'capLine': '#9C7650', 'capHi': '#EBD0AE',
    'gog': '#F3E9D6', 'gogSh': '#E2D4BA', 'glass': '#DDEAEE', 'glassSh': '#C3D6DC',
    'paper': '#FBF5E8', 'paperSh': '#EFE3CC', 'paperLine': '#B9A27A',
    'leaf': '#9CC98A', 'leafSh': '#7DAE6C', 'leafLine': '#557F48', 'leafHi': '#C9E4BC',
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
    """An ellipse as a path (usable in unions / clip paths without a transform attribute)."""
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


def tear(cx, cy, w, h, ang=0):
    """A soft tear drop centred at (cx,cy): rounded narrow top, wide round bottom; rotated ang deg (clockwise)."""
    hw, hh = w / 2, h / 2
    pts = [(0, -hh), (hw * 0.55, -hh * 0.55), (hw, hh * 0.25), (0, hh), (-hw, hh * 0.25), (-hw * 0.55, -hh * 0.55)]
    ctl = [((hw * 0.22, -hh * 1.02), (hw * 0.45, -hh * 0.7)), ((hw * 0.72, -hh * 0.36), (hw * 1.02, -hh * 0.1)),
           ((hw * 0.98, hh * 0.72), (hw * 0.55, hh * 1.0)), ((-hw * 0.55, hh * 1.0), (-hw * 0.98, hh * 0.72)),
           ((-hw * 1.02, -hh * 0.1), (-hw * 0.72, -hh * 0.36)), ((-hw * 0.45, -hh * 0.7), (-hw * 0.22, -hh * 1.02))]
    T = lambda p: (lambda q: f'{f(cx + q[0])},{f(cy + q[1])}')(rot(p[0], p[1], ang))
    d = f'M{T(pts[0])}'
    for i in range(6):
        d += f' C{T(ctl[i][0])} {T(ctl[i][1])} {T(pts[(i + 1) % 6])}'
    return d + ' Z'


def puffs(circles):
    """union of circles (cloud / wool) as a list of path data"""
    return [ellp(x, y, r, r) for (x, y, r) in circles]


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


def star4(x, y, s, fill='#FFF6C8', line='#D9BE6A', w=1.6):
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


def bamboo_leaf_d(x0, y0, ang, L, W):
    """a long pointed bamboo leaf from its base (x0,y0) along angle ang (deg, 0 = right, -90 = up)"""
    a = math.radians(ang)
    ux, uy, nx, ny = math.cos(a), math.sin(a), -math.sin(a), math.cos(a)
    P_ = lambda t, s: (x0 + ux * L * t + nx * W * s, y0 + uy * L * t + ny * W * s)
    pts = [P_(0, 0), P_(0.08, 0.32), P_(0.35, 0.52), P_(0.72, 0.34), P_(1, 0), P_(0.72, -0.34), P_(0.35, -0.52), P_(0.08, -0.32)]
    q = lambda p: f'{f(p[0])},{f(p[1])}'
    return (f'M{q(pts[0])} Q{q(pts[1])} {q(P_(0.2, 0.47))} Q{q(pts[2])} {q(P_(0.55, 0.47))} Q{q(pts[3])} {q(pts[4])} '
            f'Q{q(pts[5])} {q(P_(0.55, -0.47))} Q{q(pts[6])} {q(P_(0.2, -0.47))} Q{q(pts[7])} {q(pts[0])} Z')


def bamboo_piece(doc, cx, cy, s, ang=0, tabs=(1, 1, -1, 1), fill=None):
    """A puzzle piece with a little painted green bamboo leaf sprig. Neutral cream unless `fill` = (base, shade, line, light)."""
    dd = piece_d(cx, cy, s, tabs, ang)
    k = s / 60
    fo = f'<g transform="translate({f(cx)},{f(cy + 2 * k)}) rotate({f(ang)}) scale({f(k)})">'
    fo += path('M-14,16 Q-4,0 10,-16', st('#6E9E5E', 3.6))
    fo += path('M-11,13 L-7,9 M-3,4 L1,0 M4,-5 L8,-9', st('#557F48', 2))
    fo += path(bamboo_leaf_d(-4, 4, -150, 22, 9), fl('#9CC98A', '#557F48', 1.6))
    fo += path(bamboo_leaf_d(2, -4, -40, 22, 9), fl('#8CBF79', '#557F48', 1.6))
    fo += path(bamboo_leaf_d(6, -9, -100, 16, 7.5), fl('#A9D497', '#557F48', 1.6))
    fo += '</g>'
    if fill:
        base, shade, line, light = fill
        hi = ell(cx - s * 0.2, cy - s * 0.2, s * 0.13, s * 0.07, f'fill="{light}" transform="rotate(-40 {f(cx - s * 0.2)} {f(cy - s * 0.2)})"')
        return doc.solid([dd], base, shade, line, w=2.8, dx=-4, dy=-4, hi=hi + fo)
    hi = path(piece_d(cx - 3 * k, cy - 3 * k, s * 0.86, tabs, ang), 'fill="#FFFFFF" opacity=".35"')
    return doc.solid([dd], P['paper'], P['paperSh'], P['paperLine'], w=2.6, dx=-4, dy=-4, hi=hi + fo)


# ======================================================================= MUMU
# Fixed body (identical in every frame)
TORSO = (150, 230, 60, 50)         # ellipse: x 90-210, y 180-280
HEAD0 = (156, 113)                 # head centre in the rest pose
HEAD = (84, 72)                    # head radii (local)
LEGS = {'far': (178, 290, 40), 'near': (124, 292, 44)}   # centre x, bottom y, width
LEG_TOP = 246
SH_N = (118, 198)                  # near shoulder (left)
SH_F = (184, 196)                  # far shoulder (right, towards the board)
ARM_W = 27

# Head-local geometry (origin = head centre, before the pose's tilt)
NOSE = (24, 26)
MOUTH_L = (24, 40)
PATCH_N = (-18, 6, 40, 52, 28)     # cx, cy, w, h, tilt (the narrow top leans towards the nose)
PATCH_F = (46, 3, 29, 46, -22)
EYE_N = (-15, 9, 12.5, 14.5)
EYE_F = (45, 6, 9.5, 13)
EAR_N = (-60, -58, 25)
EAR_F = (58, -64, 21)


class Pose:
    def __init__(self, hx=0, hy=0, hr=0, eyes='open', mouth='smile', brows=None, look=(0, 0), hat_lift=0, hat_ang=0,
                 near=None, far=None, extra=None, cheek=1.0, near_front=False):
        self.hx, self.hy, self.hr = HEAD0[0] + hx, HEAD0[1] + hy, hr
        self.eyes, self.mouth, self.brows, self.look = eyes, mouth, brows, look
        self.hat_lift, self.hat_ang, self.near, self.far = hat_lift, hat_ang, near, far
        self.extra, self.cheek, self.near_front = extra or [], cheek, near_front

    def g(self, x, y):
        """head-local → frame coordinates"""
        x, y = rot(x, y, self.hr)
        return self.hx + x, self.hy + y


def leg(doc, key):
    cx, b, w = LEGS[key]
    far = key == 'far'
    base, shade = (P['farBlk'], P['farBlkSh']) if far else (P['blk'], P['blkSh'])
    x0, x1 = cx - w / 2, cx + w / 2
    d = (f'M{f(x0)},{f(LEG_TOP)} L{f(x0)},{f(b - 14)} C{f(x0)},{f(b - 2)} {f(x0 + 8)},{f(b)} {f(cx + 2)},{f(b)} '
         f'C{f(x1 + 6)},{f(b)} {f(x1 + 6)},{f(b - 16)} {f(x1)},{f(b - 20)} L{f(x1)},{f(LEG_TOP)} Z')
    hi = ell(x0 + w * 0.3, b - 22, w * 0.12, 8, f'fill="{P["blkHi"]}" opacity=".7"') if not far else ''
    return doc.solid([d], base, shade, P['blkLine'], dx=-7, dy=-3, hi=hi)


def tail(doc):
    return doc.solid(puffs([(88, 254, 13), (82, 246, 8)]), P['fur'], P['furSh'], P['line'], dx=-4, dy=-4)


def arm_d(p0, c, p1):
    return f'M{f(p0[0])},{f(p0[1])} Q{f(c[0])},{f(c[1])} {f(p1[0])},{f(p1[1])}'


def arm(doc, sh, spec, far=False, pads=False, point=False):
    """a stubby charcoal arm: a thick rounded stroke + a round paw at its end. spec = (ctrl, end)."""
    c, e = spec
    base, shade = (P['farBlk'], P['farBlkSh']) if far else (P['blk'], P['blkSh'])
    d = arm_d(sh, c, e)
    o = path(d, st(P['blkLine'], ARM_W + 2 * LW)) + path(d, st(shade, ARM_W))
    o += path(d, st(base, ARM_W - 9) + ' transform="translate(-2.5,-2.5)"')
    a = math.atan2(e[1] - c[1], e[0] - c[0])
    px, py = e[0] + 4 * math.cos(a), e[1] + 4 * math.sin(a)
    paw = [ellp(px, py, 16, 15, math.degrees(a))]
    if point:   # a stubby pointing toe-bump towards the board
        tx, ty = px + 15 * math.cos(a), py + 15 * math.sin(a)
        paw.append(ellp(tx, ty, 10, 7.5, math.degrees(a)))
    hi = circ(px - 6, py - 6, 4.5, f'fill="{P["blkHi"]}" opacity=".8"')
    if pads:    # palm facing the viewer: soft grey pads
        hi = ell(px, py + 3, 7, 5.5, f'fill="{P["pad"]}"') + ''.join(
            circ(px + dx, py + dy, 2.8, f'fill="{P["pad"]}"') for (dx, dy) in ((-8, -5), (-2.5, -9), (4, -9), (9, -4)))
    o += doc.solid(paw, base, shade, P['blkLine'], dx=-4, dy=-4, hi=hi)
    return o, (round(px, 1), round(py, 1))


ARM_REST_N = ((112, 222), (130, 240))   # paws resting on the tummy
ARM_REST_F = ((196, 220), (180, 238))


def eye(cx, cy, rx, ry, mode, look, near=True):
    lx, ly = look
    o = ''
    if mode in ('open', 'wide', 'up'):
        if mode == 'wide':
            rx, ry = rx * 1.1, ry * 1.1
        if mode == 'up':
            ry *= 0.94
        o += ell(cx, cy, rx + 2.2, ry + 2.2, f'fill="#FFFFFF" opacity=".9"')           # thin bright rim → reads on the patch
        o += ell(cx, cy, rx, ry, f'fill="{P["eye"]}"')
        o += ell(cx + lx * 0.25, cy + ry * 0.48, rx * 0.6, ry * 0.26, 'fill="#4A4660"')   # soft lower glow
        o += circ(cx - rx * 0.3 + lx, cy - ry * 0.36 + ly, rx * 0.42, 'fill="#FFFFFF"')
        o += circ(cx + rx * 0.36 + lx * 0.6, cy + ry * 0.32 + ly * 0.6, rx * 0.18, 'fill="#FFFFFF"')
    elif mode == 'blink':   # calm closed eye ‿ (light, on the dark patch)
        o += path(f'M{f(cx - rx)},{f(cy + 1)} Q{f(cx)},{f(cy + ry * 0.75)} {f(cx + rx)},{f(cy + 1)}', st('#F4F1EA', 3.6))
    elif mode == 'happy':   # ^^
        o += path(f'M{f(cx - rx)},{f(cy + 4)} Q{f(cx)},{f(cy - ry * 0.95)} {f(cx + rx)},{f(cy + 4)}', st('#F4F1EA', 4))
    return o


def mouth(mode):
    mx, my = MOUTH_L
    m, t = P['mouth'], P['tongue']
    o = path(f'M{f(NOSE[0])},{f(NOSE[1] + 5)} L{f(mx)},{f(my - 3)}', st(P['line'], 2.4))   # philtrum
    if mode == 'smile':
        return o + path(f'M{f(mx - 11)},{f(my - 4)} Q{f(mx - 5.5)},{f(my + 3)} {f(mx)},{f(my - 3)} '
                        f'Q{f(mx + 5.5)},{f(my + 3)} {f(mx + 11)},{f(my - 4)}', st(m, 3))
    if mode == 'big':
        d = (f'M{f(mx - 13)},{f(my - 4)} Q{f(mx)},{f(my)} {f(mx + 13)},{f(my - 5)} '
             f'Q{f(mx + 11)},{f(my + 14)} {f(mx)},{f(my + 14)} Q{f(mx - 12)},{f(my + 13)} {f(mx - 13)},{f(my - 4)} Z')
        return o + path(d, fl(m, m, 2.4)) + ell(mx, my + 9.5, 6.5, 3.6, f'fill="{t}"')
    if mode == 'talk':
        return o + ell(mx, my + 3, 7.5, 7, fl(m, m, 2.2)) + ell(mx, my + 6.6, 4.6, 2.4, f'fill="{t}"')
    if mode == 'o':
        return o + ell(mx, my + 2, 5, 6, fl(m, m, 2.2)) + ell(mx, my + 4.6, 2.6, 1.6, f'fill="{t}"')
    if mode == 'wheee':
        return o + ell(mx, my + 4, 8.5, 9.5, fl(m, m, 2.4)) + ell(mx, my + 9, 5, 3, f'fill="{t}"')
    if mode == 'hmm':
        return o + path(f'M{f(mx - 9)},{f(my + 1)} Q{f(mx - 4)},{f(my - 3)} {f(mx)},{f(my + 1)} '
                        f'Q{f(mx + 5)},{f(my + 4)} {f(mx + 9)},{f(my - 1)}', st(m, 3))
    if mode == 'side':
        return o + path(f'M{f(mx - 7)},{f(my)} Q{f(mx + 3)},{f(my + 4)} {f(mx + 12)},{f(my - 5)}', st(m, 3.2))
    return o


def cap(doc, lift, ang):
    """soft tan aviator cap with round cream goggles pushed up on it, head-local"""
    o = f'<g transform="translate(4,{f(-6 - lift)}) rotate({f(ang)} 4 -40) scale(.94)">'
    dome = 'M-66,-26 C-70,-72 -34,-94 4,-94 C44,-94 76,-70 70,-30 C40,-44 -34,-44 -66,-26 Z'
    flap = 'M-66,-34 C-76,-24 -78,-8 -73,0 C-69,6 -61,4 -59,-4 C-57,-14 -56,-22 -54,-32 Z'
    seams = (path('M8,-93 C12,-74 14,-56 12,-40', st(P['capSh'], 2.4))
             + path('M-62,-30 C-30,-44 38,-48 68,-34', st(P['capSh'], 2)))
    hi = ell(-28, -74, 18, 8, f'fill="{P["capHi"]}" opacity=".8" transform="rotate(-24 -28 -74)"')
    o += doc.solid([flap], P['cap'], P['capSh'], P['capLine'], w=3.6, dx=-3, dy=-4,
                   hi=circ(-67, -6, 3, fl(P['gog'], P['capLine'], 1.6)))
    o += doc.solid([dome], P['cap'], P['capSh'], P['capLine'], w=3.8, dx=-7, dy=-6, lit=seams, dark=seams, hi=hi)
    # brim band along the lower edge
    band = 'M-67,-24 C-34,-42 40,-42 71,-28 L70,-36 C40,-50 -34,-50 -66,-33 Z'
    o += path(band, fl(P['capSh'], P['capLine'], 2.6))
    o += circ(8, -95, 5, fl(P['capSh'], P['capLine'], 2.4))   # top button
    # goggles strap + two round lenses
    o += path('M-64,-56 C-36,-66 40,-70 70,-56', st(P['capLine'], 7)) + path('M-64,-56 C-36,-66 40,-70 70,-56', st('#B78F64', 4))
    for (x, y, r) in ((-12, -64, 15), (26, -66, 13)):
        o += circ(x, y, r, fl(P['gog'], P['capLine'], 3))
        o += circ(x, y, r - 5.5, fl(P['glass'], P['gogSh'], 2))
        o += path(f'M{f(x - r * 0.45)},{f(y - r * 0.05)} Q{f(x - r * 0.4)},{f(y - r * 0.42)} {f(x - r * 0.02)},{f(y - r * 0.46)}',
                  st('#FFFFFF', 2.6) + ' opacity=".95"')
    o += path('M3,-66 Q7,-70 13,-67', st(P['capLine'], 4.4)) + path('M3,-66 Q7,-70 13,-67', st(P['gog'], 2))
    o += '</g>'
    return o


def head(doc, p):
    o = f'<g transform="translate({f(p.hx)},{f(p.hy)}) rotate({f(p.hr)})">'
    for (x, y, r), far in ((EAR_F, True), (EAR_N, False)):
        inner = circ(x + (2 if far else -1), y + 3, r * 0.5, f'fill="{P["blkHi"]}" opacity=".55"')
        o += doc.solid([ellp(x, y, r, r)], P['farBlk'] if far else P['blk'], P['blkSh'], P['blkLine'], dx=-4, dy=-4, hi=inner)
    hd = ellp(0, 0, *HEAD)
    cheekfluff = ellp(-54, 28, 26, 22)       # chubby cheek on the near side
    hi = ell(-36, -30, 22, 10, 'fill="#FFFFFF" transform="rotate(-30 -36 -30)"')
    o += doc.solid([hd, cheekfluff], P['fur'], P['furSh'], P['line'], dx=-10, dy=-8, hi=hi)
    # eye patches
    for (cx, cy, w, h, a) in (PATCH_F, PATCH_N):
        o += doc.solid([tear(cx, cy, w, h, a)], P['blk'], P['blkSh'], P['blkLine'], w=0.01, dx=-4, dy=-4)
    # cheeks
    k = p.cheek
    o += ell(-44, 36, 12 * k, 7.5 * k, f'fill="{P["cheek"]}" opacity=".9"')
    o += ell(-47, 33.5, 3, 1.8, 'fill="#FFFFFF" opacity=".6"')
    o += ell(70, 30, 6.5 * k, 6 * k, f'fill="{P["cheek"]}" opacity=".85"')
    # muzzle highlight + nose + mouth
    o += ell(26, 36, 20, 13, 'fill="#FFFFFF" opacity=".7"')
    o += path(f'M{f(NOSE[0] - 8)},{f(NOSE[1] - 3)} Q{f(NOSE[0])},{f(NOSE[1] - 6.5)} {f(NOSE[0] + 8)},{f(NOSE[1] - 3)} '
              f'Q{f(NOSE[0] + 5)},{f(NOSE[1] + 5)} {f(NOSE[0])},{f(NOSE[1] + 5.5)} Q{f(NOSE[0] - 5)},{f(NOSE[1] + 5)} {f(NOSE[0] - 8)},{f(NOSE[1] - 3)} Z',
              fl(P['nose'], P['nose'], 1.6))
    o += ell(NOSE[0] - 2.5, NOSE[1] - 2, 2.6, 1.4, 'fill="#FFFFFF" opacity=".55"')
    o += mouth(p.mouth)
    # eyes
    o += eye(*EYE_F, p.eyes, p.look, near=False)
    o += eye(*EYE_N, p.eyes, p.look, near=True)
    if p.brows:
        r = p.brows
        o += path(f'M{f(-30)},{f(-26 - r)} Q{f(-20)},{f(-32 - r)} {f(-9)},{f(-28 - r)}', st(P['blk'], 3.6))
        o += path(f'M{f(38)},{f(-27 - r)} Q{f(46)},{f(-32 - r)} {f(55)},{f(-27 - r)}', st(P['blk'], 3.4))
    o += cap(doc, p.hat_lift, p.hat_ang)
    o += '</g>'
    return o


def motion(x, y, r, a0, a1, n=2):
    o = ''
    for i in range(n):
        rr = r + i * 7
        s = (x + rr * math.cos(math.radians(a0)), y + rr * math.sin(math.radians(a0)))
        e = (x + rr * math.cos(math.radians(a1)), y + rr * math.sin(math.radians(a1)))
        dd = f'M{f(s[0])},{f(s[1])} A{f(rr)},{f(rr)} 0 0 1 {f(e[0])},{f(e[1])}'
        o += path(dd, st('#FFFFFF', 4) + ' opacity=".9"') + path(dd, st(P['line'], 1.8) + ' opacity=".6"')
    return o


def mumu(doc, p, hold=None):
    """returns (svg body, active paw point)"""
    o = ''
    o += leg(doc, 'far')
    o += tail(doc)
    o += leg(doc, 'near')
    hi = ell(122, 206, 24, 10, 'fill="#FFFFFF" transform="rotate(-18 122 206)"')
    belly = ell(158, 240, 34, 28, f'fill="#FFFFFF" opacity=".55"')
    o += doc.solid([ellp(*TORSO)], P['fur'], P['furSh'], P['line'], dx=-10, dy=-9, lit=belly, hi=hi)
    paw = None
    # resting arms (on the tummy) go under the head; raised arms are drawn after the head
    if p.far is None:
        a, pw = arm(doc, SH_F, ARM_REST_F, far=True)
        o += a
    if p.near is None:
        a, pw = arm(doc, SH_N, ARM_REST_N)
        o += a
        paw = pw
    o += head(doc, p)
    if p.far is not None:
        spec, opts = p.far[:2], p.far[2] if len(p.far) > 2 else {}
        a, pw = arm(doc, SH_F, spec, far=True, **opts)
        o += a
        paw = pw
    if p.far is not None and hold and p.near is None:   # holding with the raised far paw (icon)
        o += hold(doc, paw)
    if p.near is not None:
        spec, opts = p.near[:2], p.near[2] if len(p.near) > 2 else {}
        a, pw = arm(doc, SH_N, spec, **opts)
        if hold:
            o += a + hold(doc, pw)
        else:
            o += a
            paw = pw
    for x in p.extra:
        o += x(p) if callable(x) else x
    return o, paw


def wheee_lines(p):
    """happy 'wheee': three little curved puff lines by the mouth + two sparkles (no text, no notes)"""
    mx, my = p.g(*MOUTH_L)
    o = ''
    for (dx, dy, r) in ((60, 6, 6), (70, -2, 9), (80, -12, 12)):
        dd = f'M{f(mx + dx)},{f(my + dy + r)} A{f(r)},{f(r)} 0 0 0 {f(mx + dx)},{f(my + dy - r)}'
        o += path(dd, st('#FFFFFF', 4.4) + ' opacity=".9"') + path(dd, st(P['line'], 1.8) + ' opacity=".6"')
    o += star4(mx + 74, my - 50, 8, w=1.8) + star4(p.hx - 92, p.hy - 70, 7, w=1.6)
    return o


def poses():
    return {
        'idle': Pose(),
        'blink': Pose(eyes='blink'),
        'talk': Pose(mouth='talk'),
        'happy': Pose(hy=-3, hr=-3, mouth='big', look=(0, -0.5), cheek=1.15),
        'cheer': Pose(hy=-3, hr=-3, eyes='happy', mouth='big', hat_lift=4, hat_ang=-9, cheek=1.2,
                      near=((86, 186), (74, 146), {'pads': True}), far=((226, 190), (246, 150), {'pads': True}),
                      extra=[motion(72, 146, 22, -170, -110), motion(248, 150, 22, -70, -10)]),
        'think': Pose(hx=-4, hy=2, hr=-10, eyes='up', look=(1.5, -3.5), mouth='side', brows=3,
                      near=((154, 222), (174, 182))),
        'oops': Pose(hx=-4, hy=1, hr=8, eyes='wide', mouth='o', brows=6, hat_lift=4, hat_ang=7, look=(0, -1),
                     far=((232, 210), (240, 178), {'pads': True})),
        'wave': Pose(hr=-2, mouth='big', look=(0.5, 0), far=((232, 184), (250, 128), {'pads': True}),
                     extra=[motion(250, 126, 24, -160, -100), motion(250, 126, 24, -45, 15)]),
        'point': Pose(hx=8, hy=-4, hr=6, look=(3, -1.5), mouth='smile', far=((222, 190), (252, 160), {'point': True})),
        'ooh': Pose(hy=-3, hr=-4, eyes='happy', mouth='wheee', hat_lift=3, hat_ang=-5, cheek=1.25,
                    near=((96, 200), (78, 178), {'pads': True}), far=((214, 206), (238, 188), {'pads': True}),
                    extra=[wheee_lines]),
        'full_wave': Pose(hr=-2, mouth='big', look=(0.5, 0), far=((232, 184), (250, 128), {'pads': True}),
                          near=((132, 236), (150, 232)),
                          extra=[motion(250, 126, 24, -160, -100), motion(250, 126, 24, -45, 15)]),
    }


# leaf umbrella placement (same for every frame — render.js UMB uses ONE placement): the stem bottom sits behind Mumu's
# head on the far side, the canopy spreads over her head + cap, drawn BEHIND Mumu. umbrella stem bottom (120,196) →
# Mumu point (x, y), scaled by scale, rotated rot deg about the stem bottom. Kept equal to render.js UMB.
UMBRELLA = {'x': 222.2, 'y': 136.3, 'scale': 1.061, 'rot': -21.5, 'behind': True}


def head_top(p):
    ys = [p.g(EAR_N[0], EAR_N[1] - EAR_N[2])[1], p.g(EAR_F[0], EAR_F[1] - EAR_F[2])[1],
          p.g(8, -106 - p.hat_lift)[1]]
    return round(min(ys))


def write_mumu():
    PS = poses()
    tbl = {}
    for name, p in PS.items():
        d = Doc('p')
        hold = None
        if name == 'full_wave':
            def hold(doc, hp):
                return bamboo_piece(doc, hp[0] - 2, hp[1] - 6, 58, -8)
        b, paw = mumu(d, p, hold)
        if paw is None:
            paw = (130, 240)
        write(f'characters/mumu_{name}.svg', svg(300, 300, b, ''.join(d.defs)))
        mx, my = p.g(*MOUTH_L)
        ex, ey = p.g(EYE_N[0], EYE_N[1])
        tbl[name] = {'paw': [round(paw[0]), round(paw[1])], 'mouth': [round(mx), round(my)], 'hatTop': head_top(p),
                     'eye': [round(ex), round(ey)], 'umbrella': dict(UMBRELLA)}
    old = {}
    if os.path.exists(HAND_JSON):
        try:
            with open(HAND_JSON) as fh:
                old = json.load(fh)
        except ValueError:
            old = {}
    for k in tbl:   # keep the measured bbox (tools/mumu_sheet.js refreshes it)
        if k in old and 'bbox' in old[k]:
            tbl[k]['bbox'] = old[k]['bbox']
    os.makedirs(os.path.dirname(HAND_JSON), exist_ok=True)
    with open(HAND_JSON, 'w') as fh:
        json.dump({'_about': ('Mumu (baby panda) per frame, in the 0 0 300 300 viewBox (feet anchor 150,292). paw = the '
                              'active paw (cheer / ooh: the raised near paw; wave / point / oops / full_wave: the raised far '
                              'paw; think: the paw on the chin; else the near paw resting on the tummy); mouth = mouth centre '
                              '(wheee lines start here); hatTop = y of the top of the head (cap button / ears; speech-bubble '
                              'tail / stars over the head); eye = near eye centre; umbrella = where '
                              'characters/leaf_umbrella.svg goes in the rain mood: its stem bottom (120,196) at (x,y) (behind '
                              'her head on the far side), scaled by scale, rotated rot deg about the stem bottom, drawn behind '
                              'Mumu; the bamboo leaves cover the head + cap. Same for every frame. bbox = measured opaque box '
                              '(added by tools/mumu_sheet.js).'),
                   **tbl}, fh, indent=1)
        fh.write('\n')
    return tbl


# ======================================================================= LEAF UMBRELLA (bamboo leaves)
def leaf_umbrella():
    d = Doc('u')
    o = ''
    top = (120, 56)
    # short bamboo stem with nodes
    stem = f'M120,196 L{top[0]},{top[1]}'
    o += path(stem, st(P['leafLine'], 10 + 2 * 3.4)) + path(stem, st('#B9D69A', 10))
    o += path('M117,194 L117,64', st('#D7E7B0', 3) + ' opacity=".9"')
    for y in (176, 140, 104, 70):
        o += path(f'M113,{y} L127,{y}', st(P['leafLine'], 3.4))
    # four long leaves fanned from the stem top + one short centre leaf (back to front)
    leaves = [(132, 100, 34, P['leafSh']), (48, 100, 34, P['leafSh']), (156, 108, 38, P['leaf']), (24, 108, 38, P['leaf']),
              (178, 100, 38, '#A9D497'), (2, 100, 38, '#A9D497'), (-128, 44, 28, P['leaf']), (-52, 44, 28, P['leaf']),
              (-90, 38, 26, '#A9D497')]
    o += f'<g transform="rotate({f(-UMBRELLA["rot"])} {top[0]} {top[1]})">'   # level canopy once render applies rot
    for (a, L, W, col) in leaves:
        ld = bamboo_leaf_d(top[0], top[1], a, L, W)
        ar = math.radians(a)
        ex, ey = top[0] + math.cos(ar) * L * 0.9, top[1] + math.sin(ar) * L * 0.9
        vein = path(f'M{top[0]},{top[1]} L{f(ex)},{f(ey)}', st(P['leafHi'], 2.6) + ' opacity=".85"')
        nx, ny = -math.sin(ar), math.cos(ar)
        for t in (0.35, 0.6):
            vx, vy = top[0] + math.cos(ar) * L * t, top[1] + math.sin(ar) * L * t
            vein += path(f'M{f(vx + nx * W * 0.28)},{f(vy + ny * W * 0.28)} L{f(vx + math.cos(ar) * 10)},{f(vy + math.sin(ar) * 10)} '
                         f'L{f(vx - nx * W * 0.28)},{f(vy - ny * W * 0.28)}', st(P['leafHi'], 1.6) + ' opacity=".6"')
        sh = '#6E9E5E' if col == P['leafSh'] else P['leafSh']
        hi = ell(top[0] + math.cos(ar) * L * 0.4 - 4, top[1] + math.sin(ar) * L * 0.4 - 4, 10, 4,
                 f'fill="#FFFFFF" opacity=".3" transform="rotate({f(a)} {f(top[0] + math.cos(ar) * L * 0.4 - 4)} {f(top[1] + math.sin(ar) * L * 0.4 - 4)})"')
        o += d.solid([ld], col, sh, P['leafLine'], w=3.4, dx=-4, dy=-5, lit=vein, dark=vein, hi=hi)
    o += circ(top[0], top[1], 6, fl('#B9D69A', P['leafLine'], 2.6))
    o += '</g>'
    for (x, y, r) in ((48, 60, 3.4), (190, 58, 3), (104, 14, 2.4)):
        o += ell(x, y, r, r * 1.25, 'fill="#FFFFFF" opacity=".7"')
    return svg(240, 200, o, ''.join(d.defs))


# ======================================================================= CLOUD LAMB (internal name: chick)
LB = {'wool': '#FFFDF8', 'woolSh': '#E8E2EC', 'woolLine': '#A89DB4', 'face': '#9C93A8', 'faceSh': '#867D93',
      'faceLine': '#6E6680', 'eye': '#2E2A36', 'cheek': '#F2B6BE', 'hoof': '#6E6680', 'inner': '#E9C3CB'}
WOOL = [(40, 84, 20), (54, 64, 22), (78, 56, 24), (102, 64, 20), (110, 86, 18), (94, 104, 20), (66, 106, 22), (44, 100, 16),
        (76, 82, 32)]


def chick(flap=False):
    d = Doc('g')
    o = ''
    j = 3 if flap else 0      # wool shaken: puffs jitter sideways
    # legs (behind the wool)
    for (x, far) in ((52, True), (98, True), (62, False), (106, False)):
        bx = x + (2 if far else 0)
        by = 130 if far else 135
        lg = f'M{bx - 6},104 L{bx - 6},{by - 4} Q{bx - 6},{by} {bx - 2},{by} L{bx + 3},{by} Q{bx + 7},{by} {bx + 7},{by - 4} L{bx + 7},104 Z'
        col = LB['faceSh'] if far else LB['face']
        o += d.solid([lg], col, LB['faceSh'], LB['faceLine'], w=3, dx=-3, dy=0,
                     lit=rect(bx - 7, by - 8, 15, 9, 0, f'fill="{LB["hoof"]}"'), dark=rect(bx - 7, by - 8, 15, 9, 0, f'fill="{LB["hoof"]}"'))
    # cloud wool body
    wool = [(x + (j if i % 2 else -j), y + (-1.5 if flap and i % 3 == 0 else 0), r) for i, (x, y, r) in enumerate(WOOL)]
    curls = ''.join(path(f'M{f(x - 6)},{f(y + 2)} q6,-7 12,0', st(LB['woolSh'], 2.4)) for (x, y) in ((60, 78), (84, 70), (72, 96), (96, 88)))
    hi = ell(58, 58, 14, 7, 'fill="#FFFFFF" transform="rotate(-28 58 58)"')
    o += d.solid(puffs(wool), LB['wool'], LB['woolSh'], LB['woolLine'], w=3.4, dx=-6, dy=-6, lit=curls, dark=curls, hi=hi)
    # head (dove-grey face) on the right, ears, a wool tuft on top
    hx, hy = 120, 66
    for (ex, ey, a, far) in ((hx - 22, hy - 6, 200, True), (hx + 20, hy - 8, -20, False)):
        ed = ellp(ex, ey, 13, 6.5, a + (8 if flap else 0))
        o += d.solid([ed], LB['face'] if not far else LB['faceSh'], LB['faceSh'], LB['faceLine'], w=3, dx=-2, dy=-2,
                     hi=ell(ex, ey + 1, 7, 2.6, f'fill="{LB["inner"]}" opacity=".9" transform="rotate({f(a)} {f(ex)} {f(ey + 1)})"'))
    face = ellp(hx, hy + 6, 20, 23)
    o += d.solid([face], LB['face'], LB['faceSh'], LB['faceLine'], w=3.2, dx=-4, dy=-4,
                 hi=ell(hx - 7, hy - 4, 5, 3, 'fill="#FFFFFF" opacity=".35" transform="rotate(-30 117 62)"'))
    o += d.solid(puffs([(hx - 10, hy - 14, 9), (hx + 1, hy - 18, 10), (hx + 11, hy - 13, 8)]), LB['wool'], LB['woolSh'], LB['woolLine'],
                 w=3, dx=-3, dy=-3)
    # face details
    if flap:
        o += path(f'M{hx - 10},{hy + 6} Q{hx - 6},{hy - 1} {hx - 2},{hy + 6}', st('#FFFFFF', 3))
        o += path(f'M{hx + 6},{hy + 5} Q{hx + 10},{hy - 2} {hx + 14},{hy + 5}', st('#FFFFFF', 3))
        o += ell(hx + 3, hy + 19, 4.5, 4, fl('#6E3B44', '#6E3B44', 1.4))   # "Baa!"
    else:
        for (x, r) in ((hx - 6, 3.8), (hx + 10, 3.4)):
            o += circ(x, hy + 4, r, f'fill="{LB["eye"]}"') + circ(x - 1.2, hy + 2.6, 1.3, 'fill="#FFFFFF"')
        o += path(f'M{hx},{hy + 17} Q{hx + 3},{hy + 20} {hx + 6},{hy + 17}', st(LB['eye'], 2))
    o += path(f'M{hx + 1},{hy + 12} L{hx + 5},{hy + 12} L{hx + 3},{hy + 14.5} Z', fl('#5E5670', '#5E5670', 1.4))
    o += ell(hx - 13, hy + 14, 5, 3.2, f'fill="{LB["cheek"]}"') + ell(hx + 17, hy + 13, 4, 3, f'fill="{LB["cheek"]}"')
    if flap:   # shake lines + sparkle droplets flying off the wool
        for (x0, y0, x1, y1) in ((18, 66, 11, 61), (16, 92, 9, 95), (40, 40, 34, 32), (106, 40, 112, 33)):
            o += path(f'M{x0},{y0} L{x1},{y1}', st(LB['woolLine'], 2.6))
        for (x, y, s) in ((22, 48, 6), (136, 30, 5.5), (12, 112, 4.5)):
            o += star4(x, y, s, fill='#FFFFFF', line='#B3A9C4', w=1.4)
        for (x, y) in ((30, 30), (146, 100), (9, 76)):
            o += path(f'M{x},{y - 5} Q{x + 4},{y + 1} {x},{y + 3} Q{x - 4},{y + 1} {x},{y - 5} Z', fl('#E6F3FA', '#9FB8CC', 1.4))
    return svg(160, 140, o, ''.join(d.defs))


# ======================================================================= ICON
def cloud(x, y, k, col='#FFFFFF', op='1'):
    o = ''
    for (dx, dy, r) in ((-34, 6, 20), (-12, -10, 26), (18, -14, 30), (42, 2, 20), (4, 8, 24)):
        o += circ(x + dx * k, y + dy * k, r * k, f'fill="{col}" opacity="{op}"')
    return o


def balloon(x, y, s):
    """tiny hot-air balloon (muted peach + cream stripes, wicker basket), origin = envelope centre"""
    g = f'<g transform="translate({f(x)},{f(y)}) scale({f(s)})">'
    env = 'M0,-40 C26,-40 38,-20 34,0 C30,18 14,30 8,38 L-8,38 C-14,30 -30,18 -34,0 C-38,-20 -26,-40 0,-40 Z'
    g += path(env, fl('#F4C7A6', '#B98466', 3))
    g += path('M0,-40 C-12,-26 -14,10 -6,38 L6,38 C14,10 12,-26 0,-40 Z', 'fill="#FBF1E0"')
    g += path(env, 'fill="none" stroke="#B98466" stroke-width="3"')
    g += path('M-7,38 L-8,48 M7,38 L8,48', st('#8E6A4E', 1.8))
    g += rect(-10, 47, 20, 13, 3, fl('#C9A273', '#8E6A4E', 2.4))
    g += circ(-12, -10, 2.4, 'fill="#5A4A52"') + circ(12, -10, 2.4, 'fill="#5A4A52"')
    g += path('M-7,0 Q0,6 7,0', st('#5A4A52', 2.2))
    g += ell(-18, -22, 6, 3, 'fill="#FFFFFF" opacity=".5" transform="rotate(-40 -18 -22)"')
    return g + '</g>'


def icon():
    d = Doc('i')
    g = d.uid('s')
    d.defs.append(f'<linearGradient id="{g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9FD6F2"/>'
                  f'<stop offset=".6" stop-color="#DDF0F8"/><stop offset="1" stop-color="#FBEBE4"/></linearGradient>')
    o = rect(0, 0, 512, 512, 0, f'fill="url(#{g})"')
    # far cloud mountains (pastel tints) + clouds + tiny balloon
    o += path('M0,330 C40,250 110,250 150,300 C180,230 270,230 300,300 C340,250 430,240 512,300 L512,512 L0,512 Z', 'fill="#F3E6F2"')
    o += path('M0,360 C60,320 120,330 170,350 C230,320 330,320 380,350 C430,330 480,330 512,345 L512,512 L0,512 Z', 'fill="#FBEFE6"')
    o += cloud(92, 62, 1.1, op='.95') + cloud(330, 44, 0.7, op='.9')
    o += balloon(194, 84, 0.74) + cloud(214, 132, 0.42, op='.9')
    # cloud meadow floor
    o += path('M0,430 C60,410 120,418 180,428 C250,410 330,412 400,426 C450,414 490,414 512,420 L512,512 L0,512 Z', 'fill="#E9E1EE"')
    o += path('M0,444 C70,428 140,436 200,444 C270,430 350,432 420,442 C460,434 490,434 512,438 L512,512 L0,512 Z', 'fill="#FBF7F0"')
    for x in (40, 214, 300, 470):
        o += path(f'M{x},446 q-4,-12 -8,-14 M{x},446 q0,-14 2,-18 M{x},446 q4,-10 10,-12', st('#A9CC9C', 3))
    # picture board: cream paper in a fluffy cloud frame, on a cloud pillar, ONE piece-shaped shadow
    bx, by, bw, bh = 238, 92, 250, 222
    o += cloud(bx + bw / 2, by + bh + 70, 1.1, col='#FFFFFF') + cloud(bx + bw / 2 - 8, by + bh + 108, 1.2, col='#FFFFFF')
    rim = [(bx + i * bw / 7, by, 20) for i in range(8)] + [(bx + i * bw / 7, by + bh, 20) for i in range(8)] + \
          [(bx, by + i * bh / 6, 20) for i in range(1, 6)] + [(bx + bw, by + i * bh / 6, 20) for i in range(1, 6)]
    o += rect(bx + 8, by + 12, bw, bh, 18, 'fill="#6A5E86" opacity=".16"')
    o += d.solid(puffs(rim) + [rect_d(bx, by, bw, bh)], '#FFFFFF', '#DCD3E8', '#B7AECB', w=3.4, dx=-5, dy=-5)
    ix, iy, iw, ih = bx + 14, by + 14, bw - 28, bh - 28
    cid = d.clip(rect(ix, iy, iw, ih, 8))
    o += f'<g clip-path="url(#{cid})">' + rect(ix, iy, iw, ih, 0, 'fill="#FBF5E8"')
    o += rect(ix, iy, iw, 90, 0, 'fill="#D8ECF5" opacity=".9"')
    o += circ(ix + 40, iy + 34, 15, 'fill="#FBE8B4"')
    o += path(f'M{ix},{iy + 112} C{ix + 60},{iy + 86} {ix + 150},{iy + 100} {ix + iw},{iy + 86} L{ix + iw},{iy + ih} L{ix},{iy + ih} Z', 'fill="#D4E8C2"')
    # a little watercolour cloud castle in the picture
    cx0 = ix + 30
    o += rect(cx0, iy + 92, 26, 60, 4, 'fill="#F1E6EE"') + path(f'M{cx0 - 4},{iy + 94} L{cx0 + 13},{iy + 70} L{cx0 + 30},{iy + 94} Z', 'fill="#C9C0DA"')
    o += rect(cx0 + 22, iy + 112, 40, 40, 4, 'fill="#F6EDF2"') + circ(cx0 + 13, iy + 110, 5, 'fill="#E2C9A6"')
    o += rect(cx0 + 36, iy + 128, 12, 24, 6, 'fill="#D7C2B8"')
    o += '</g>' + rect(ix, iy, iw, ih, 8, 'fill="none" stroke="#C9B89A" stroke-width="2.4"')
    sx, sy, ss = ix + 150, iy + 110, 70
    slot = piece_d(sx, sy, ss, (1, 1, -1, 1))
    o += path(slot, 'fill="rgba(40,36,60,0.32)" stroke="rgba(40,36,60,0.48)" stroke-width="6" stroke-linejoin="round"')
    o += path(slot, 'fill="none" stroke="rgba(255,255,255,0.85)" stroke-width="3" stroke-dasharray="10 8" stroke-linejoin="round"')
    # Mumu bottom-left, holding up a yellow piece with the raised far paw towards the board
    sc = 1.36
    tx, ty = 128 - 150 * sc, 512 - 292 * sc + 6
    pd = Doc('ip')
    held = {}

    def hold(doc, hp):
        px, py = hp[0] + 10, hp[1] - 22
        held['p'] = (px, py)
        return bamboo_piece(doc, px, py, ss / sc, -10, (1, 1, -1, 1), fill=('#FFD23F', '#E9B92A', '#C99A12', '#FFEB9C'))
    p = Pose(hx=0, hy=-2, hr=3, mouth='big', look=(1.5, -0.5), cheek=1.15, far=((230, 196), (252, 166)))
    pb, _ = mumu(pd, p, hold)
    d.defs.extend(pd.defs)
    o += ell(130, 506, 96, 10, 'fill="#8A7AA0" opacity=".22"')
    o += f'<g transform="translate({f(tx)},{f(ty)}) scale({sc})">{pb}</g>'
    px, py = tx + held['p'][0] * sc, ty + held['p'][1] * sc
    o += star4(px - 56, py - 28, 13, w=2.4) + star4(px + 40, py - 56, 10, w=2) + star4(sx + 84, sy - 96, 11, w=2)
    return svg(512, 512, o, ''.join(d.defs))


def rect_d(x, y, w, h):
    return f'M{f(x)},{f(y)} L{f(x + w)},{f(y)} L{f(x + w)},{f(y + h)} L{f(x)},{f(y + h)} Z'


def main():
    tbl = write_mumu()
    write('characters/leaf_umbrella.svg', leaf_umbrella())
    write('characters/chick.svg', chick(False))
    write('characters/chick_flap.svg', chick(True))
    write('icon.svg', icon())
    for k, v in tbl.items():
        print(f'{k:10s} paw {v["paw"]} mouth {v["mouth"]} hatTop {v["hatTop"]} eye {v["eye"]}')
    print('umbrella', tbl['idle']['umbrella'])


if __name__ == '__main__':
    main()
