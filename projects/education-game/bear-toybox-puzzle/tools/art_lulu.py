#!/usr/bin/env python3
"""Character art generator for Lulu's Toy Box Puzzle (character artist A). 100 % original vector art.

Writes (relative to game/assets/default/):
  characters/lulu_{idle,blink,talk,happy,cheer,think,oops,wave,point,ooh}.svg + lulu_full_wave.svg
        0 0 300 300, FEET ANCHOR (150,292). Lulu = a small, round, chubby chibi plush TEDDY BEAR girl (a toy who is alive),
        3/4 view facing RIGHT (towards the board), eyes on the child: caramel-beige plush fur, a cream muzzle and tummy patch
        with a little stitched seam, round ears with cream insides (cross-stitches on the near ear), a stitched dark-brown
        nose, big shiny eyes with 2 catch-lights, rosy cheeks, cream paw pads and a soft lilac-grey neck ribbon bow.
        Legs, tail, torso and bow are identical in every frame; only the head (position / tilt), the face and the arms change.
        full_wave = title pose: waving, holding a chunky cream wooden STAR puzzle piece with a wooden knob.
        docs/art/lulu_hand.json gives per frame the active paw, the mouth, the head top, the near eye and where the
        NIGHTCAP goes (night mood).
  characters/nightcap.svg                   0 0 200 180, a floppy striped nightcap (cream + dusty blue, cream pom-pom),
                                            band centre anchor (100,150)
  characters/chick.svg, chick_flap.svg      0 0 160 140, bottom anchor (80,136), facing right: the WIND-UP MOUSE (internal
                                            name `chick`); flap = spinning happily (eyes ^^, speed lines, key turned 90°,
                                            body in the same place)
  icon.svg                                  0 0 512 512, full bleed, opaque, no text: Lulu holding a wooden star piece in
                                            front of a wooden puzzle tray with one star-shaped hole, an open toy chest and
                                            the toy-room window

Usage: python3 tools/art_lulu.py [outDir]   then  node tools/lulu_sheet.js  (sheets + measured bboxes)
Style (docs/DESIGN.md §D.1 + §3): flat cartoon, ~4 px outline in a darker tone of the fill (never black), one-step cel
shade (lower right) + one soft highlight (upper left); no <text>/fonts/scripts/external refs, no filters.
Deterministic: re-running gives byte-identical files.
"""
import json
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'game', 'assets', 'default')
HAND_JSON = os.path.join(ROOT, 'docs', 'art', 'lulu_hand.json')
LW = 4.2  # visible outline width at viewBox 300 (drawn as a 2×LW under-stroke, so only the outer half shows)

P = {  # Lulu palette (DESIGN.md D.1) — never an answer colour
    'fur': '#D2A577', 'furSh': '#B78A5E', 'line': '#7A5636', 'furHi': '#E6C49C',
    'farFur': '#C49768', 'farFurSh': '#A87D53',             # far limbs: one step darker so they sit behind
    'cream': '#F5E6CC', 'creamSh': '#E5CFAE', 'creamLine': '#B8936A', 'stitch': '#9E7650',
    'eye': '#2B2230', 'white': '#FFFFFF', 'cheek': '#F2ABA0',
    'mouth': '#6B3A2E', 'tongue': '#EE9A98', 'nose': '#5A3B28', 'noseHi': '#8A6650',
    'bow': '#B9AFCF', 'bowSh': '#A096BA', 'bowLine': '#857BA0', 'bowHi': '#D8D1E6',
    'wood': '#E8CFA0', 'woodLine': '#A47E4E', 'woodSh': '#D2B280',
    'pc': '#F4E7CE', 'pcSh': '#E2CDA8', 'pcEdge': '#CDAE7E', 'pcLine': '#A47E4E',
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



def rect_d(x, y, w, h):
    return f'M{f(x)},{f(y)} L{f(x + w)},{f(y)} L{f(x + w)},{f(y + h)} L{f(x)},{f(y + h)} Z'


def rpoly(pts, rr):
    """closed polygon with rounded corners (quadratic through each vertex, cut back rr px along both edges)"""
    n = len(pts)
    d = ''
    for i in range(n):
        v, a, b = pts[i], pts[i - 1], pts[(i + 1) % n]
        la, lb = math.hypot(a[0] - v[0], a[1] - v[1]), math.hypot(b[0] - v[0], b[1] - v[1])
        ta, tb = min(rr / la, 0.45), min(rr / lb, 0.45)
        p0 = (v[0] + (a[0] - v[0]) * ta, v[1] + (a[1] - v[1]) * ta)
        p1 = (v[0] + (b[0] - v[0]) * tb, v[1] + (b[1] - v[1]) * tb)
        d += (f'M{f(p0[0])},{f(p0[1])}' if i == 0 else f' L{f(p0[0])},{f(p0[1])}')
        d += f' Q{f(v[0])},{f(v[1])} {f(p1[0])},{f(p1[1])}'
    return d + ' Z'


def star_pts(cx, cy, R, r, ang=0):
    pts = []
    for i in range(10):
        a = math.radians(-90 + ang + i * 36)
        rad = R if i % 2 == 0 else r
        pts.append((cx + rad * math.cos(a), cy + rad * math.sin(a)))
    return pts


def star_d(cx, cy, R, ang=0):
    return rpoly(star_pts(cx, cy, R, R * 0.52, ang), R * 0.17)


def wood_star(doc, cx, cy, R, ang=0, face=None):
    """a chunky wooden star puzzle piece: a darker wooden thickness edge (down-right), the painted face, a wooden knob.
    face = (base, shade, line, edge, light); default = neutral cream wood."""
    base, shade, line, edge, light = face or (P['pc'], P['pcSh'], P['pcLine'], P['pcEdge'], '#FFF8EA')
    w = max(2.4, R * 0.075)
    ex, ey = R * 0.07, R * 0.1
    o = path(star_d(cx + ex, cy + ey, R, ang), fl(edge, line, w))
    d = star_d(cx, cy, R, ang)
    hi = ell(cx - R * 0.3, cy - R * 0.28, R * 0.2, R * 0.08, f'fill="{light}" opacity=".85" '
             f'transform="rotate(-35 {f(cx - R * 0.3)} {f(cy - R * 0.28)})"')
    grain = ''.join(path(f'M{f(cx - R)},{f(cy + k * R)} Q{f(cx)},{f(cy + k * R - R * 0.12)} {f(cx + R)},{f(cy + k * R + R * 0.04)}',
                         st(shade, max(1, R * 0.03)) + ' opacity=".55"') for k in (-0.35, 0.05, 0.45))
    o += doc.solid([d], base, shade, line, w=w * 0.5, dx=-R * 0.09, dy=-R * 0.09, lit=grain, dark=grain, hi=hi)
    kr = R * 0.16
    o += circ(cx + kr * 0.18, cy + kr * 0.3, kr, f'fill="{line}" opacity=".35"')
    o += circ(cx, cy, kr, fl(P['wood'], P['woodLine'], max(1.6, R * 0.04)))
    o += circ(cx - kr * 0.3, cy - kr * 0.32, kr * 0.38, 'fill="#FFF4DE" opacity=".9"')
    return o


# ======================================================================= LULU (teddy bear)
# Fixed body (identical in every frame)
TORSO = (150, 232, 58, 50)         # ellipse: x 92-208, y 182-282
TUMMY = (161, 241, 33, 31)
HEAD0 = (156, 114)                 # head centre in the rest pose
HEAD = (82, 70)                    # head radii (local)
LEGS = {'far': (178, 290, 40), 'near': (124, 292, 44)}   # centre x, bottom y, width
LEG_TOP = 246
SH_N = (118, 200)                  # near shoulder (left)
SH_F = (186, 198)                  # far shoulder (right, towards the board)
ARM_W = 28
BOW = (171, 193)                   # neck ribbon knot

# Head-local geometry (origin = head centre, before the pose's tilt)
MUZZLE = (27, 30, 31, 22)
NOSE = (31, 17)
MOUTH_L = (31, 36)
EYE_N = (-18, 2, 11.5, 13.5)
EYE_F = (57, -1, 8.6, 12.6)
EAR_N = (-62, -46, 24)
EAR_F = (58, -54, 20)
# nightcap: band centre (100,150) of nightcap.svg sits at head-local CAP_BAND, the 200-wide sprite drawn CAP_W wide,
# rotated with the head
CAP_BAND = (4, -42)
CAP_W = 150


class Pose:
    def __init__(self, hx=0, hy=0, hr=0, eyes='open', mouth='smile', brows=None, look=(0, 0), bow_ang=0,
                 near=None, far=None, extra=None, cheek=1.0):
        self.hx, self.hy, self.hr = HEAD0[0] + hx, HEAD0[1] + hy, hr
        self.eyes, self.mouth, self.brows, self.look = eyes, mouth, brows, look
        self.bow_ang, self.near, self.far = bow_ang, near, far
        self.extra, self.cheek = extra or [], cheek

    def g(self, x, y):
        """head-local → frame coordinates"""
        x, y = rot(x, y, self.hr)
        return self.hx + x, self.hy + y


def leg(doc, key):
    cx, b, w = LEGS[key]
    far = key == 'far'
    base, shade = (P['farFur'], P['farFurSh']) if far else (P['fur'], P['furSh'])
    x0, x1 = cx - w / 2, cx + w / 2
    d = (f'M{f(x0)},{f(LEG_TOP)} L{f(x0)},{f(b - 14)} C{f(x0)},{f(b - 2)} {f(x0 + 8)},{f(b)} {f(cx + 2)},{f(b)} '
         f'C{f(x1 + 8)},{f(b)} {f(x1 + 8)},{f(b - 16)} {f(x1)},{f(b - 20)} L{f(x1)},{f(LEG_TOP)} Z')
    pad = ell(cx + 6, b - 8, w * 0.3, 5.5, fl(P['cream'], P['creamLine'], 1.6))
    hi = '' if far else ell(x0 + w * 0.3, b - 26, w * 0.12, 8, f'fill="{P["furHi"]}" opacity=".8"')
    return doc.solid([d], base, shade, P['line'], dx=-7, dy=-3, hi=hi + pad)


def tail(doc):
    return doc.solid(puffs([(90, 254, 13)]), P['fur'], P['furSh'], P['line'], dx=-4, dy=-4)


def arm_d(p0, c, p1):
    return f'M{f(p0[0])},{f(p0[1])} Q{f(c[0])},{f(c[1])} {f(p1[0])},{f(p1[1])}'


def arm(doc, sh, spec, far=False, pads=False, point=False):
    """a stubby plush arm: a thick rounded stroke + a round paw at its end. spec = (ctrl, end)."""
    c, e = spec
    base, shade = (P['farFur'], P['farFurSh']) if far else (P['fur'], P['furSh'])
    d = arm_d(sh, c, e)
    o = path(d, st(P['line'], ARM_W + 2 * LW)) + path(d, st(shade, ARM_W))
    o += path(d, st(base, ARM_W - 9) + ' transform="translate(-2.5,-2.5)"')
    a = math.atan2(e[1] - c[1], e[0] - c[0])
    px, py = e[0] + 4 * math.cos(a), e[1] + 4 * math.sin(a)
    paw = [ellp(px, py, 16, 15, math.degrees(a))]
    if point:   # a stubby thumb-bump towards the board
        tx, ty = px + 14 * math.cos(a - 0.35), py + 14 * math.sin(a - 0.35)
        paw.append(ellp(tx, ty, 9, 7, math.degrees(a)))
    hi = circ(px - 6, py - 6, 4.5, f'fill="{P["furHi"]}" opacity=".9"')
    if pads:    # palm facing the viewer: one soft cream oval pad + three little toe pads
        hi = ell(px, py + 3, 8.5, 7, fl(P['cream'], P['creamLine'], 1.4)) + ''.join(
            circ(px + dx, py + dy, 2.9, fl(P['cream'], P['creamLine'], 1.1)) for (dx, dy) in ((-8, -6), (0, -9.5), (8, -6)))
    o += doc.solid(paw, base, shade, P['line'], dx=-4, dy=-4, hi=hi)
    return o, (round(px, 1), round(py, 1))


ARM_REST_N = ((112, 224), (132, 242))   # paws resting on the tummy
ARM_REST_F = ((198, 222), (182, 240))


def eye(cx, cy, rx, ry, mode, look):
    lx, ly = look
    o = ''
    if mode in ('open', 'wide', 'up'):
        if mode == 'wide':
            rx, ry = rx * 1.1, ry * 1.1
        if mode == 'up':
            ry *= 0.94
        o += ell(cx, cy, rx, ry, f'fill="{P["eye"]}"')
        o += ell(cx + lx * 0.25, cy + ry * 0.5, rx * 0.62, ry * 0.26, 'fill="#54486A"')   # soft lower glow
        o += circ(cx - rx * 0.28 + lx, cy - ry * 0.36 + ly, rx * 0.44, 'fill="#FFFFFF"')
        o += circ(cx + rx * 0.36 + lx * 0.6, cy + ry * 0.32 + ly * 0.6, rx * 0.19, 'fill="#FFFFFF"')
    elif mode == 'blink':   # calm closed eye ‿
        o += path(f'M{f(cx - rx)},{f(cy)} Q{f(cx)},{f(cy + ry * 0.8)} {f(cx + rx)},{f(cy)}', st(P['eye'], 3.6))
    elif mode == 'happy':   # ^^
        o += path(f'M{f(cx - rx)},{f(cy + 4)} Q{f(cx)},{f(cy - ry * 0.95)} {f(cx + rx)},{f(cy + 4)}', st(P['eye'], 4))
    return o


def mouth(mode):
    mx, my = MOUTH_L
    m, t = P['mouth'], P['tongue']
    o = path(f'M{f(NOSE[0])},{f(NOSE[1] + 6)} L{f(mx)},{f(my - 3)}', st(P['nose'], 2.4))   # stitched philtrum
    if mode == 'smile':
        return o + path(f'M{f(mx - 11)},{f(my - 4)} Q{f(mx - 5.5)},{f(my + 3)} {f(mx)},{f(my - 3)} '
                        f'Q{f(mx + 5.5)},{f(my + 3)} {f(mx + 11)},{f(my - 4)}', st(m, 3))
    if mode == 'big':
        d = (f'M{f(mx - 13)},{f(my - 4)} Q{f(mx)},{f(my)} {f(mx + 13)},{f(my - 5)} '
             f'Q{f(mx + 11)},{f(my + 13)} {f(mx)},{f(my + 13)} Q{f(mx - 12)},{f(my + 12)} {f(mx - 13)},{f(my - 4)} Z')
        return o + path(d, fl(m, m, 2.4)) + ell(mx, my + 8.5, 6.5, 3.4, f'fill="{t}"')
    if mode == 'talk':
        return o + ell(mx, my + 3, 7.5, 7, fl(m, m, 2.2)) + ell(mx, my + 6.6, 4.6, 2.4, f'fill="{t}"')
    if mode == 'o':
        return o + ell(mx, my + 2, 5, 6, fl(m, m, 2.2)) + ell(mx, my + 4.6, 2.6, 1.6, f'fill="{t}"')
    if mode == 'hooray':
        return o + ell(mx, my + 4, 8.5, 9.5, fl(m, m, 2.4)) + ell(mx, my + 9, 5, 3, f'fill="{t}"')
    if mode == 'hmm':
        return o + path(f'M{f(mx - 9)},{f(my + 1)} Q{f(mx - 4)},{f(my - 3)} {f(mx)},{f(my + 1)} '
                        f'Q{f(mx + 5)},{f(my + 4)} {f(mx + 9)},{f(my - 1)}', st(m, 3))
    if mode == 'side':
        return o + path(f'M{f(mx - 7)},{f(my)} Q{f(mx + 3)},{f(my + 4)} {f(mx + 12)},{f(my - 5)}', st(m, 3.2))
    return o


def xstitch(x, y, s, col, w=1.8):
    return path(f'M{f(x - s)},{f(y - s)} L{f(x + s)},{f(y + s)} M{f(x + s)},{f(y - s)} L{f(x - s)},{f(y + s)}', st(col, w))


def head(doc, p):
    o = f'<g transform="translate({f(p.hx)},{f(p.hy)}) rotate({f(p.hr)})">'
    for (x, y, r), far in ((EAR_F, True), (EAR_N, False)):
        ix, iy = x * 0.88, y * 0.9 + 3
        inner = ell(ix, iy, r * 0.56, r * 0.52, fl(P['cream'] if not far else P['creamSh'], P['creamLine'], 1.6))
        if not far:   # little cross-stitches on the near ear (a mended plush seam)
            inner += xstitch(x - 13, y - 10, 2.8, P['stitch']) + xstitch(x - 6, y - 17, 2.8, P['stitch'])
        o += doc.solid([ellp(x, y, r, r)], P['farFur'] if far else P['fur'], P['furSh'], P['line'], dx=-4, dy=-4, hi=inner)
    hd = ellp(0, 0, *HEAD)
    cheekfluff = ellp(-52, 26, 28, 24)       # chubby cheek on the near side
    seam = path('M2,-70 Q8,-46 12,-20', st(P['furSh'], 2.2) + ' stroke-dasharray="5 4.5" opacity=".9"')
    hi = ell(-38, -32, 22, 10, f'fill="{P["furHi"]}" transform="rotate(-30 -38 -32)"')
    o += doc.solid([hd, cheekfluff], P['fur'], P['furSh'], P['line'], dx=-10, dy=-8, hi=hi + seam)
    # cheeks
    k = p.cheek
    o += ell(-46, 30, 13 * k, 8 * k, f'fill="{P["cheek"]}" opacity=".9"')
    o += ell(-49, 27.5, 3.2, 1.9, 'fill="#FFFFFF" opacity=".6"')
    o += ell(67, 26, 5.5 * k, 5.5 * k, f'fill="{P["cheek"]}" opacity=".85"')
    # cream muzzle (projects towards the board), nose, mouth
    mx, my, mrx, mry = MUZZLE
    o += doc.solid([ellp(mx, my, mrx, mry, -4)], P['cream'], P['creamSh'], P['creamLine'], w=2.4, dx=-6, dy=-5,
                   hi=ell(mx - 9, my - 9, 10, 5, 'fill="#FFFFFF" opacity=".6" transform="rotate(-15 18 21)"'))
    nx, ny = NOSE
    o += path(f'M{f(nx - 10)},{f(ny - 4)} Q{f(nx)},{f(ny - 8.5)} {f(nx + 10)},{f(ny - 4)} '
              f'Q{f(nx + 7)},{f(ny + 5.5)} {f(nx)},{f(ny + 6.5)} Q{f(nx - 7)},{f(ny + 5.5)} {f(nx - 10)},{f(ny - 4)} Z',
              fl(P['nose'], P['nose'], 1.6))
    o += ell(nx - 3, ny - 3, 3.2, 1.6, f'fill="{P["noseHi"]}"')
    o += mouth(p.mouth)
    # eyes
    o += eye(*EYE_F, p.eyes, p.look)
    o += eye(*EYE_N, p.eyes, p.look)
    if p.brows:
        r = p.brows
        o += path(f'M{f(-30)},{f(-20 - r)} Q{f(-20)},{f(-26 - r)} {f(-8)},{f(-22 - r)}', st(P['line'], 3.4))
        o += path(f'M{f(48)},{f(-22 - r)} Q{f(56)},{f(-27 - r)} {f(65)},{f(-22 - r)}', st(P['line'], 3.2))
    o += '</g>'
    return o


def bow(doc, ang=0):
    """soft lilac-grey neck ribbon bow, knot at BOW"""
    bx, by = BOW
    o = f'<g transform="rotate({f(ang)} {bx} {by})">'
    tails = [f'M{bx - 3},{by + 2} L{bx - 13},{by + 19} L{bx - 6},{by + 17} L{bx - 3},{by + 23} L{bx + 3},{by + 3} Z',
             f'M{bx + 2},{by + 2} L{bx + 9},{by + 22} L{bx + 13},{by + 15} L{bx + 19},{by + 17} L{bx + 5},{by} Z']
    loops = [f'M{bx},{by} C{bx - 10},{by - 15} {bx - 24},{by - 14} {bx - 24},{by - 3} C{bx - 24},{by + 8} {bx - 10},{by + 9} {bx},{by} Z',
             f'M{bx},{by} C{bx + 10},{by - 16} {bx + 25},{by - 15} {bx + 25},{by - 3} C{bx + 25},{by + 8} {bx + 10},{by + 9} {bx},{by} Z']
    folds = (path(f'M{bx - 6},{by - 1} Q{bx - 14},{by - 6} {bx - 19},{by - 3}', st(P['bowSh'], 2))
             + path(f'M{bx + 6},{by - 1} Q{bx + 14},{by - 7} {bx + 20},{by - 3}', st(P['bowSh'], 2)))
    o += doc.solid(tails, P['bow'], P['bowSh'], P['bowLine'], w=3, dx=-2, dy=-3)
    o += doc.solid(loops, P['bow'], P['bowSh'], P['bowLine'], w=3.2, dx=-3, dy=-4, lit=folds, dark=folds,
                   hi=ell(bx - 15, by - 8, 4.5, 2.2, f'fill="{P["bowHi"]}" transform="rotate(-25 {bx - 15} {by - 8})"'))
    o += doc.solid([ellp(bx, by, 6.5, 6)], P['bow'], P['bowSh'], P['bowLine'], w=3, dx=-2, dy=-2,
                   hi=circ(bx - 2, by - 2, 1.8, f'fill="{P["bowHi"]}"'))
    return o + '</g>'


def motion(x, y, r, a0, a1, n=2):
    o = ''
    for i in range(n):
        rr = r + i * 7
        s = (x + rr * math.cos(math.radians(a0)), y + rr * math.sin(math.radians(a0)))
        e = (x + rr * math.cos(math.radians(a1)), y + rr * math.sin(math.radians(a1)))
        dd = f'M{f(s[0])},{f(s[1])} A{f(rr)},{f(rr)} 0 0 1 {f(e[0])},{f(e[1])}'
        o += path(dd, st('#FFFFFF', 4) + ' opacity=".9"') + path(dd, st(P['line'], 1.8) + ' opacity=".6"')
    return o


def lulu(doc, p, hold=None):
    """returns (svg body, active paw point)"""
    o = ''
    o += leg(doc, 'far')
    o += tail(doc)
    o += leg(doc, 'near')
    hi = ell(120, 208, 22, 9, f'fill="{P["furHi"]}" transform="rotate(-18 120 208)"')
    o += doc.solid([ellp(*TORSO)], P['fur'], P['furSh'], P['line'], dx=-10, dy=-9, hi=hi)
    seam = path(f'M{TUMMY[0]},{TUMMY[1] - 26} Q{TUMMY[0] + 3},{TUMMY[1]} {TUMMY[0]},{TUMMY[1] + 27}',
                st(P['stitch'], 1.8) + ' stroke-dasharray="4 3.5"')
    o += doc.solid([ellp(*TUMMY)], P['cream'], P['creamSh'], P['creamLine'], w=2.2, dx=-6, dy=-6, hi=seam)
    paw = None
    # resting arms (on the tummy) go under the head; raised arms are drawn after the head
    if p.far is None:
        a, pw = arm(doc, SH_F, ARM_REST_F, far=True)
        o += a
    if p.near is None:
        a, pw = arm(doc, SH_N, ARM_REST_N)
        o += a
        paw = pw
    if p.far is not None:   # the raised far arm is on the far side: behind the head and the bow
        spec, opts = p.far[:2], p.far[2] if len(p.far) > 2 else {}
        a, pw = arm(doc, SH_F, spec, far=True, **opts)
        o += a
        paw = pw
    o += head(doc, p)
    o += bow(doc, p.bow_ang)
    if p.far is not None and hold and p.near is None:   # holding with the raised far paw (icon)
        o += hold(doc, paw)
    if p.near is not None:
        spec, opts = p.near[:2], p.near[2] if len(p.near) > 2 else {}
        a, pw = arm(doc, SH_N, spec, **opts)
        if hold:
            o += hold(doc, pw) + a
        else:
            o += a
            paw = pw
    for x in p.extra:
        o += x(p) if callable(x) else x
    return o, paw


def hooray_lines(p):
    """happy 'hooray': three little curved puff lines by the mouth + two sparkles (no text, no notes)"""
    mx, my = p.g(*MOUTH_L)
    o = ''
    for (dx, dy, r) in ((56, 6, 6), (66, -2, 9), (76, -12, 12)):
        dd = f'M{f(mx + dx)},{f(my + dy + r)} A{f(r)},{f(r)} 0 0 0 {f(mx + dx)},{f(my + dy - r)}'
        o += path(dd, st('#FFFFFF', 4.4) + ' opacity=".9"') + path(dd, st(P['line'], 1.8) + ' opacity=".6"')
    o += star4(mx + 70, my - 50, 8, w=1.8) + star4(p.hx - 92, p.hy - 66, 7, w=1.6)
    return o


def bow_bounce(p):
    bx, by = BOW
    return (path(f'M{bx - 32},{by - 8} L{bx - 38},{by - 12} M{bx - 31},{by + 2} L{bx - 38},{by + 3}', st(P['bowLine'], 2.4))
            + path(f'M{bx + 32},{by - 9} L{bx + 38},{by - 13} M{bx + 32},{by + 1} L{bx + 39},{by + 2}', st(P['bowLine'], 2.4)))


def poses():
    return {
        'idle': Pose(),
        'blink': Pose(eyes='blink'),
        'talk': Pose(mouth='talk'),
        'happy': Pose(hy=-3, hr=-3, mouth='big', look=(0, -0.5), cheek=1.15),
        'cheer': Pose(hy=-3, hr=-3, eyes='happy', mouth='big', cheek=1.2, bow_ang=-9,
                      near=((86, 188), (74, 148), {'pads': True}), far=((228, 192), (248, 152), {'pads': True}),
                      extra=[motion(72, 148, 22, -170, -110), motion(250, 152, 22, -70, -10)]),
        'think': Pose(hx=-4, hy=2, hr=-10, eyes='up', look=(1.5, -3.5), mouth='side', brows=3,
                      near=((154, 224), (176, 184))),
        'oops': Pose(hx=-4, hy=1, hr=8, eyes='wide', mouth='o', brows=6, look=(0, -1),
                     far=((234, 212), (242, 180), {'pads': True})),
        'wave': Pose(hr=-2, mouth='big', look=(0.5, 0), far=((234, 186), (252, 130), {'pads': True}),
                     extra=[motion(252, 128, 24, -160, -100), motion(252, 128, 24, -45, 15)]),
        'point': Pose(hx=8, hy=-4, hr=6, look=(3, -1.5), mouth='smile', far=((224, 192), (254, 162), {'point': True})),
        'ooh': Pose(hy=-3, hr=-4, eyes='happy', mouth='hooray', cheek=1.25, bow_ang=6,
                    near=((96, 202), (78, 180), {'pads': True}), far=((216, 208), (240, 190), {'pads': True}),
                    extra=[hooray_lines]),
        'full_wave': Pose(hr=-2, mouth='big', look=(0.5, 0), far=((234, 186), (252, 130), {'pads': True}),
                          near=((100, 240), (84, 248)),
                          extra=[motion(252, 128, 24, -160, -100), motion(252, 128, 24, -45, 15)]),
    }


def head_top(p):
    ys = [p.g(EAR_N[0], EAR_N[1] - EAR_N[2])[1], p.g(EAR_F[0], EAR_F[1] - EAR_F[2])[1], p.g(0, -HEAD[1])[1]]
    return round(min(ys))


def nightcap_anchor(p):
    x, y = p.g(*CAP_BAND)
    return {'x': round(x, 1), 'y': round(y, 1), 'w': CAP_W, 'rot': p.hr}


def write_lulu():
    PS = poses()
    tbl = {}
    for name, p in PS.items():
        d = Doc('p')
        hold = None
        if name == 'full_wave':
            def hold(doc, hp):
                return wood_star(doc, hp[0] - 18, hp[1] - 30, 44, -10)
        b, paw = lulu(d, p, hold)
        if paw is None:
            paw = (132, 242)
        write(f'characters/lulu_{name}.svg', svg(300, 300, b, ''.join(d.defs)))
        mx, my = p.g(*MOUTH_L)
        ex, ey = p.g(EYE_N[0], EYE_N[1])
        tbl[name] = {'paw': [round(paw[0]), round(paw[1])], 'mouth': [round(mx), round(my)], 'hatTop': head_top(p),
                     'eye': [round(ex), round(ey)], 'nightcap': nightcap_anchor(p)}
    old = {}
    if os.path.exists(HAND_JSON):
        try:
            with open(HAND_JSON) as fh:
                old = json.load(fh)
        except ValueError:
            old = {}
    for k in tbl:   # keep the measured bbox (tools/lulu_sheet.js refreshes it)
        if k in old and 'bbox' in old[k]:
            tbl[k]['bbox'] = old[k]['bbox']
    os.makedirs(os.path.dirname(HAND_JSON), exist_ok=True)
    with open(HAND_JSON, 'w') as fh:
        json.dump({'_about': ('Lulu (teddy bear girl) per frame, in the 0 0 300 300 viewBox (feet anchor 150,292). paw = the '
                              'active paw (cheer / ooh: the raised near paw; wave / point / oops / full_wave: the raised far '
                              'paw; think: the paw on the chin; else the near paw resting on the tummy); mouth = mouth centre '
                              '(hooray lines start here); hatTop = y of the top of the head (ears / crown; speech-bubble tail / '
                              'stars over the head); eye = near eye centre; nightcap = where characters/nightcap.svg (200 x 180, '
                              'band centre anchor (100,150)) goes in the night mood: put its band centre at (x, y), draw the '
                              'whole 200-wide sprite w px wide (scale w/200), rotated rot DEGREES about the band centre, drawn '
                              'IN FRONT of Lulu. It follows the head, so x / y / rot differ a little per frame (idle values are '
                              'the default). bbox = measured opaque box (added by tools/lulu_sheet.js).'),
                   **tbl}, fh, indent=1)
        fh.write('\n')
    return tbl


# ======================================================================= NIGHTCAP
NC = {'cream': '#F7EFE0', 'creamSh': '#E6DACA', 'blue': '#AFC3DB', 'blueSh': '#97ADC9', 'line': '#7F8CA6', 'hi': '#FFFFFF'}


def nightcap():
    d = Doc('n')
    o = ''
    body = ('M36,142 C32,110 52,78 94,66 C126,58 158,70 166,96 C170,112 168,128 166,142 Z')
    flop = ('M104,66 C86,42 54,40 36,58 C24,70 18,88 20,104 C30,98 40,88 54,84 C72,80 88,78 106,80 Z')
    stripes = ''.join(path(dd, st(c, 13)) for dd, c in (
        ('M30,128 Q100,114 176,128', NC['blue']), ('M40,102 Q100,84 172,100', NC['blue']),
        ('M66,76 Q110,62 160,76', NC['blue']), ('M24,80 Q36,64 56,62', NC['blue'])))
    stripes_d = stripes.replace(NC['blue'], NC['blueSh'])
    hi = ell(70, 92, 14, 6, f'fill="{NC["hi"]}" opacity=".75" transform="rotate(-30 70 92)"')
    o += d.solid([flop], NC['cream'], NC['creamSh'], NC['line'], w=3.6, dx=-5, dy=-5, lit=stripes, dark=stripes_d)
    o += d.solid([body], NC['cream'], NC['creamSh'], NC['line'], w=3.8, dx=-8, dy=-6, lit=stripes, dark=stripes_d, hi=hi)
    # ribbed cream band (smile-curved: it wraps round the head), centre (100,150)
    band = 'M28,135 Q100,145 172,135 L172,155 Q100,165 28,155 Z'
    ribs = ''.join(path(f'M{x},{f(138 + 5 * (1 - ((x - 100) / 72) ** 2))} L{x},{f(152 + 5 * (1 - ((x - 100) / 72) ** 2))}',
                        st(NC['creamSh'], 2.2)) for x in range(38, 168, 12))
    o += d.solid([band], NC['cream'], NC['creamSh'], NC['line'], w=3.6, dx=-4, dy=-4, lit=ribs, dark=ribs,
                 hi=path('M40,142 Q70,146 96,146', st('#FFFFFF', 2.4) + ' opacity=".8"'))
    # fluffy pom-pom on the floppy tip
    pom = puffs([(24, 110, 14), (14, 104, 8), (34, 102, 8), (16, 118, 8), (32, 119, 8), (24, 97, 7)])
    o += d.solid(pom, NC['cream'], NC['creamSh'], NC['line'], w=3.2, dx=-4, dy=-4,
                 hi=circ(19, 104, 4, 'fill="#FFFFFF"'))
    return svg(200, 180, o, ''.join(d.defs))


# ======================================================================= WIND-UP MOUSE (internal name: chick)
MS = {'fur': '#B9B3C6', 'furSh': '#9A93AA', 'line': '#6E6680', 'hi': '#D6D1E0', 'pink': '#F2C7C7', 'pinkSh': '#DFA9AE',
      'eye': '#2E2A36', 'cheek': '#F2B0B4', 'brass': '#D8B56A', 'brassSh': '#BF9A4E', 'brassLine': '#9C7B38',
      'brassHi': '#F2DDA6', 'wheel': '#6E6680', 'hub': '#C9C3D4', 'base': '#8E87A0'}


def chick(flap=False):
    d = Doc('g')
    o = ''
    # wheels peeking under the base plate
    for x in (50, 106):
        o += circ(x, 126, 10, fl(MS['wheel'], '#4E4860', 3)) + circ(x, 126, 4, f'fill="{MS["hub"]}"')
    # curly string tail from the back
    tl = 'M24,104 C10,104 4,92 10,84 C16,77 26,82 22,90 C18,97 8,98 6,110 C5,116 9,121 14,121'
    o += path(tl, st(MS['line'], 7.5)) + path(tl, st(MS['pink'], 3.6))
    # far ear (behind the body)
    o += d.solid([ellp(84, 50, 15, 17, -12)], MS['furSh'], MS['furSh'], MS['line'], w=3.2, dx=-2, dy=-2,
                 hi=ell(85, 52, 8, 10, f'fill="{MS["pinkSh"]}" transform="rotate(-12 85 52)"'))
    # the key: upright (face-on butterfly) or turned 90° (seen edge-on)
    kx = 62
    o += rect(kx - 4, 34, 8, 22, 2, fl(MS['brassSh'], MS['brassLine'], 2.6))
    if flap:
        key = [f'M{kx - 5},12 Q{kx},4 {kx + 5},12 L{kx + 5},40 Q{kx},46 {kx - 5},40 Z']
    else:
        key = [ellp(kx - 15, 24, 13, 10, -12), ellp(kx + 15, 24, 13, 10, 12), ellp(kx, 30, 7, 7)]
    khi = ell(kx - 18, 20, 4.5, 2.2, f'fill="{MS["brassHi"]}" transform="rotate(-20 {kx - 18} 20)"') if not flap else \
        rect(kx - 3, 13, 2.2, 18, 1, f'fill="{MS["brassHi"]}"')
    holes = '' if flap else (ell(kx - 15, 24, 5, 3.6, f'fill="{MS["brassSh"]}"') + ell(kx + 15, 24, 5, 3.6, f'fill="{MS["brassSh"]}"'))
    o += d.solid(key, MS['brass'], MS['brassSh'], MS['brassLine'], w=2.8, dx=-3, dy=-3, lit=holes, dark=holes, hi=khi)
    # body: a round tear-drop, nose to the right, a flat base plate
    body = 'M22,112 C14,82 38,50 78,48 C110,47 132,70 146,94 C151,103 148,113 138,115 L30,118 C25,118 23,116 22,112 Z'
    seam = path('M46,62 Q60,86 58,116', st(MS['furSh'], 2) + ' stroke-dasharray="4 3.5"')
    hi = ell(56, 64, 15, 7, f'fill="{MS["hi"]}" transform="rotate(-25 56 64)"')
    o += d.solid([body], MS['fur'], MS['furSh'], MS['line'], w=3.4, dx=-7, dy=-6, lit=seam, dark=seam, hi=hi)
    o += path('M28,114 L140,112 Q144,112 143,117 Q142,121 137,121 L30,122 Q25,122 25,118 Q25,114 28,114 Z',
              fl(MS['base'], MS['line'], 2.6))
    # near ear
    o += d.solid([ellp(104, 46, 17, 19, 10)], MS['fur'], MS['furSh'], MS['line'], w=3.4, dx=-3, dy=-3,
                 hi=ell(104, 48, 9.5, 12, f'fill="{MS["pink"]}" transform="rotate(10 104 48)"'))
    # face
    ex, ey = 120, 80
    if flap:
        o += path(f'M{ex - 6},{ey + 2} Q{ex},{ey - 6} {ex + 6},{ey + 2}', st(MS['eye'], 3.2))
        o += path('M128,102 Q134,108 140,102', st(MS['eye'], 2.2))
    else:
        o += circ(ex, ey, 5, f'fill="{MS["eye"]}"') + circ(ex - 1.6, ey - 1.8, 1.8, 'fill="#FFFFFF"') + \
            circ(ex + 1.6, ey + 1.6, 0.8, 'fill="#FFFFFF"')
        o += path('M130,103 Q134,106 138,103', st(MS['eye'], 2))
    o += ell(124, 94, 6, 3.6, f'fill="{MS["cheek"]}"')
    o += circ(147, 99, 5.2, fl(MS['pink'], MS['pinkSh'], 2))
    for (y0, y1) in ((96, 90), (100, 100), (104, 109)):
        o += path(f'M140,{y0} L157,{y1}', st(MS['line'], 1.4) + ' opacity=".7"')
    if flap:   # spinning happily: speed arcs round the body + little sparkles
        for (cx, cy, r, a0, a1) in ((80, 86, 66, 200, 250), (80, 86, 66, -40, 10), (80, 86, 66, 150, 172)):
            s = (cx + r * math.cos(math.radians(a0)), cy + r * math.sin(math.radians(a0)))
            e = (cx + r * math.cos(math.radians(a1)), cy + r * math.sin(math.radians(a1)))
            dd = f'M{f(s[0])},{f(s[1])} A{r},{r} 0 0 1 {f(e[0])},{f(e[1])}'
            o += path(dd, st('#FFFFFF', 5) + ' opacity=".9"') + path(dd, st(MS['line'], 2.2))
        o += star4(140, 30, 7, w=1.6) + star4(16, 46, 6, w=1.4) + star4(150, 62, 4.5, w=1.2)
    return svg(160, 140, o, ''.join(d.defs))


# ======================================================================= ICON
def icon():
    d = Doc('i')
    o = rect(0, 0, 512, 512, 0, 'fill="#F6EBDC"')
    for j in range(9):     # faded wallpaper: tiny dots + little stars
        for i in range(10):
            x, y = 26 + i * 54 + (27 if j % 2 else 0), 24 + j * 46
            o += (star4(x, y, 5, fill='#EEDCC4', line='#EEDCC4', w=0.5) if (i + j) % 3 == 0 else circ(x, y, 3.2, 'fill="#EEDCC4"'))
    # bunting across the top right
    o += path('M224,30 Q368,66 512,40', st('#C9B79C', 2.4))
    for k, col in enumerate(['#E3C2C0', '#C6D6BC', '#C9D8E6', '#F1E1B0', '#E3C2C0', '#C6D6BC']):
        t = (k + 0.5) / 6
        x = 224 + 288 * t
        y = (1 - t) ** 2 * 30 + 2 * (1 - t) * t * 66 + t * t * 40
        o += path(f'M{f(x - 16)},{f(y - 2)} L{f(x + 16)},{f(y + 1)} L{f(x)},{f(y + 30)} Z', fl(col, '#B9A68A', 2))
    # the window (noon sky) with sage gingham curtains
    wx, wy, ww, wh = 30, 34, 172, 160
    g = d.uid('s')
    d.defs.append(f'<linearGradient id="{g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#79C3EE"/>'
                  f'<stop offset="1" stop-color="#DDF1FB"/></linearGradient>')
    o += rect(wx - 12, wy - 12, ww + 24, wh + 24, 10, fl('#FFF8EE', '#C9B79C', 4))
    cid = d.clip(rect(wx, wy, ww, wh, 4))
    o += f'<g clip-path="url(#{cid})">' + rect(wx, wy, ww, wh, 0, f'fill="url(#{g})"')
    o += circ(wx + 126, wy + 40, 20, 'fill="#FFF3C4"') + circ(wx + 126, wy + 40, 28, 'fill="#FFF3C4" opacity=".35"')
    for (cx, cy, k) in ((wx + 50, wy + 70, 1.0), (wx + 140, wy + 112, 0.7)):
        for (dx, dy, r) in ((-22, 4, 14), (-6, -6, 18), (14, -4, 16), (26, 6, 11), (2, 8, 14)):
            o += circ(cx + dx * k, cy + dy * k, r * k, 'fill="#FFFFFF"')
    o += '</g>'
    o += rect(wx + ww / 2 - 5, wy, 10, wh, 2, fl('#FFF8EE', '#C9B79C', 2.4)) + rect(wx, wy + wh / 2 - 5, ww, 10, 2, fl('#FFF8EE', '#C9B79C', 2.4))
    for side in (-1, 1):
        x0 = wx - 18 if side < 0 else wx + ww + 18
        cd = (f'M{x0},{wy - 18} L{x0 + side * -40},{wy - 18} C{x0 + side * -30},{wy + 50} {x0 + side * -6},{wy + 80} '
              f'{x0 + side * -14},{wy + 110} C{x0 + side * -20},{wy + 140} {x0 + side * -30},{wy + 170} {x0 + side * -26},{wy + wh + 20} '
              f'L{x0},{wy + wh + 20} Z')
        ging = ''.join(path(f'M{x0 - 60},{y} L{x0 + 60},{y}', st('#DDE8D6', 4)) for y in range(wy - 10, wy + wh + 20, 12)) + \
            ''.join(path(f'M{x},{wy - 20} L{x},{wy + wh + 24}', st('#A9C29F', 3) + ' opacity=".5"') for x in range(x0 - 60, x0 + 60, 12))
        o += d.solid([cd], '#BFD3B6', '#A9C29F', '#8AA582', w=2.8, dx=3 * side, dy=-3, lit=ging)
        o += rect(x0 + side * -30 - 7 + (0 if side < 0 else 0), wy + 100, 14, 9, 4, fl('#F7EFE0', '#B9A68A', 2))
    o += rect(wx - 20, wy + wh + 10, ww + 40, 12, 4, fl('#FFF8EE', '#C9B79C', 3))
    # skirting + honey floorboards
    o += rect(0, 372, 512, 18, 0, fl('#FFFDF8', '#D9CBB4', 2))
    o += rect(0, 390, 512, 122, 0, 'fill="#E2BE8C"')
    for y in (414, 442, 474):
        o += path(f'M0,{y} L512,{y}', st('#B98F60', 2.4))
    for (x, y0, y1) in ((80, 390, 414), (300, 390, 414), (190, 414, 442), (420, 414, 442), (120, 442, 474), (360, 442, 474), (250, 474, 512)):
        o += path(f'M{x},{y0} L{x},{y1}', st('#B98F60', 2.4))
    o += ell(300, 488, 250, 34, fl('#F4EADB', '#E3C2C0', 6)) + ell(300, 488, 232, 26, 'fill="none" stroke="#C9D8E6" stroke-width="3" stroke-dasharray="10 8"')
    # easel legs + the wooden puzzle tray with ONE star-shaped hole
    bx, by, bw, bh = 236, 116, 258, 236
    o += path(f'M{bx + 50},{by + bh - 10} L{bx + 28},404 M{bx + bw - 50},{by + bh - 10} L{bx + bw - 26},404', st('#8E6A42', 16))
    o += path(f'M{bx + 50},{by + bh - 10} L{bx + 28},404 M{bx + bw - 50},{by + bh - 10} L{bx + bw - 26},404', st('#C99A68', 10))
    o += rect(bx + 8, by + 12, bw, bh, 22, 'fill="#5A3A1E" opacity=".16"')
    frame = rect_d(bx, by, bw, bh)
    o += d.solid([f'M{bx + 22},{by} L{bx + bw - 22},{by} Q{bx + bw},{by} {bx + bw},{by + 22} L{bx + bw},{by + bh - 22} '
                  f'Q{bx + bw},{by + bh} {bx + bw - 22},{by + bh} L{bx + 22},{by + bh} Q{bx},{by + bh} {bx},{by + bh - 22} '
                  f'L{bx},{by + 22} Q{bx},{by} {bx + 22},{by} Z'], '#E2C08F', '#C9A26E', '#A9804F', w=3.6, dx=-5, dy=-5,
                 hi=path(f'M{bx + 26},{by + 8} L{bx + bw - 40},{by + 8}', st('#F3DDB5', 4)))
    void = frame
    ix, iy, iw, ih = bx + 20, by + 20, bw - 40, bh - 40
    cid = d.clip(rect(ix, iy, iw, ih, 8))
    o += f'<g clip-path="url(#{cid})">' + rect(ix, iy, iw, ih, 0, 'fill="#FBF5E8"')
    o += rect(ix, iy, iw, 96, 0, 'fill="#DCEBF2" opacity=".9"') + circ(ix + 40, iy + 34, 16, 'fill="#FBE8B4"')
    o += path(f'M{ix},{iy + 120} C{ix + 70},{iy + 90} {ix + 140},{iy + 104} {ix + iw},{iy + 92} L{ix + iw},{iy + ih} L{ix},{iy + ih} Z', 'fill="#D8E7C8"')
    tx0 = ix + 22   # a little painted block tower
    for (x, y, w, h, c) in ((tx0, iy + 140, 34, 30, '#E3C2C0'), (tx0 + 4, iy + 112, 28, 28, '#C9D8E6'), (tx0 + 8, iy + 88, 22, 24, '#F1E1B0')):
        o += rect(x, y, w, h, 4, fl(c, '#C2AE94', 2))
    o += '</g>' + rect(ix, iy, iw, ih, 8, 'fill="none" stroke="#A9804F" stroke-width="3"')
    for (x, y) in ((bx + 10, by + 10), (bx + bw - 10, by + 10), (bx + 10, by + bh - 10), (bx + bw - 10, by + bh - 10)):
        o += circ(x, y, 6, fl('#F3DDB5', '#A9804F', 2)) + circ(x - 1.5, y - 1.5, 2, 'fill="#FFFFFF" opacity=".7"')
    sx, sy, sR = ix + 140, iy + 96, 54
    hole = star_d(sx, sy, sR, 0)
    hcid = d.clip(path(hole))
    o += path(hole, 'fill="rgba(90,58,30,0.34)"')
    o += f'<g clip-path="url(#{hcid})">' + path(hole, 'fill="none" stroke="rgba(70,44,22,0.5)" stroke-width="10" stroke-linejoin="round"') + '</g>'
    o += path(hole, 'fill="none" stroke="rgba(255,255,255,0.8)" stroke-width="3" stroke-dasharray="10 8" stroke-linejoin="round"')
    # the open toy chest, bottom right on the rug
    cx0, cy0, cw, chh = 376, 404, 126, 84
    lid = f'M{cx0 + 4},{cy0} L{cx0 + 18},{cy0 - 54} L{cx0 + cw + 2},{cy0 - 54} L{cx0 + cw - 4},{cy0} Z'
    o += d.solid([lid], '#A9BFD6', '#93AAC4', '#6F86A3', w=3.4, dx=-4, dy=4,
                 hi=path(f'M{cx0 + 14},{cy0 - 36} L{cx0 + cw - 4},{cy0 - 36}', st('#F7EFE0', 6)))
    o += path(f'M{cx0 + 6},{cy0 - 2} L{cx0 + cw - 6},{cy0 - 2} L{cx0 + cw - 10},{cy0 + 12} L{cx0 + 10},{cy0 + 12} Z', fl('#4A3E52', '#6F86A3', 2.4))
    o += circ(cx0 + 40, cy0 - 6, 16, fl('#E3C2C0', '#B9968F', 2.6)) + path(f'M{cx0 + 26},{cy0 - 10} Q{cx0 + 40},{cy0 - 16} {cx0 + 54},{cy0 - 10}', st('#F7EFE0', 4))
    o += rect(cx0 + 66, cy0 - 26, 26, 26, 4, fl('#F1E1B0', '#C2AE94', 2.4))
    box = rect_d(cx0, cy0 + 8, cw, chh - 8)
    trim = rect(cx0 - 10, cy0 + 8, cw + 20, 12, 0, 'fill="#F7EFE0"') + rect(cx0 - 10, cy0 + chh - 14, cw + 20, 10, 0, 'fill="#F7EFE0"')
    o += d.solid([box], '#A9BFD6', '#93AAC4', '#6F86A3', w=3.4, dx=-6, dy=-5, lit=trim, dark=trim)
    o += star4(cx0 + cw / 2, cy0 + 46, 13, fill='#F7EFE0', line='#C9BFA8', w=2)
    for (x, y) in ((cx0 + 2, cy0 + 10), (cx0 + cw - 12, cy0 + 10), (cx0 + 2, cy0 + chh - 12), (cx0 + cw - 12, cy0 + chh - 12)):
        o += rect(x, y, 10, 10, 2, fl('#D8B56A', '#9C7B38', 1.8))
    # Lulu bottom-left, holding up a blue wooden star piece towards the hole
    sc = 1.36
    tx, ty = 120 - 150 * sc, 512 - 292 * sc + 8
    pd = Doc('ip')
    held = {}

    def hold(doc, hp):
        px, py = hp[0] + 16, hp[1] - 24
        held['p'] = (px, py)
        return wood_star(doc, px, py, sR / sc, -12, face=('#3C8DE8', '#2F77CC', '#1F5BA8', '#1F5BA8', '#A6CCF5'))
    p = Pose(hx=0, hy=-2, hr=3, mouth='big', look=(1.5, -0.5), cheek=1.15, far=((232, 198), (252, 168)))
    pb, _ = lulu(pd, p, hold)
    d.defs.extend(pd.defs)
    o += ell(128, 506, 96, 10, 'fill="#7A5636" opacity=".22"')
    o += f'<g transform="translate({f(tx)},{f(ty)}) scale({sc})">{pb}</g>'
    px, py = tx + held['p'][0] * sc, ty + held['p'][1] * sc
    o += star4(px - 60, py - 30, 12, w=2.2) + star4(px + 44, py - 58, 10, w=2) + star4(sx + 70, sy - 70, 10, w=2)
    del void
    return svg(512, 512, o, ''.join(d.defs))


def main():
    tbl = write_lulu()
    write('characters/nightcap.svg', nightcap())
    write('characters/chick.svg', chick(False))
    write('characters/chick_flap.svg', chick(True))
    write('icon.svg', icon())
    old = os.path.join(OUT, 'characters', 'leaf_umbrella.svg')
    if os.path.exists(old):
        os.remove(old)
    for k, v in tbl.items():
        print(f'{k:10s} paw {v["paw"]} mouth {v["mouth"]} hatTop {v["hatTop"]} eye {v["eye"]} nightcap {v["nightcap"]}')


if __name__ == '__main__':
    main()
