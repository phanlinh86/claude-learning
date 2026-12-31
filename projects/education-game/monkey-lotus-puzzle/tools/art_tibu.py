#!/usr/bin/env python3
"""Character art generator for Tibu's Lotus Pond Puzzle (character artist A). 100 % original vector art.

Writes (relative to game/assets/default/):
  characters/tibu_{idle,blink,talk,happy,cheer,think,oops,wave,point,ooh}.svg + tibu_full_wave.svg
        0 0 300 300, FEET ANCHOR (150,292). Tibu = a small round chibi LITTLE MONKEY BOY (big head, long curly tail),
        3/4 view facing RIGHT (towards the board), eyes on the child: chestnut-taupe fur, a heart-shaped cream face and
        tummy, big round ears with pink-cream insides, big shiny eyes with 2 catch-lights, rosy cheeks, cream hands and
        feet, and a small woven NON LA (Vietnamese conical straw hat) with a dusty-teal chin ribbon.
        Legs, torso and hat are identical in every frame; only the head (position / tilt), the face, the arms and the tail
        curl change (ooh = tail curled up high, cheer = tail swishing).
        full_wave = title pose: waving, holding a chunky wooden puzzle piece shaped like a LOTUS LEAF.
        docs/art/tibu_hand.json gives per frame the active hand, the mouth, the hat top, the near eye and where the winter
        SCARF goes (`scarf`, the neck point, same for every frame).
  characters/scarf.svg                      0 0 200 120, a chunky knitted winter scarf (cream + dusty-rose stripes, a
                                            fringed end hanging down the front), neck band centre anchor (100,50)
  characters/chick.svg, chick_flap.svg      0 0 160 140, bottom anchor (80,136), facing right: the TREE FROG (internal
                                            name `chick`); flap = mid-hop, legs stretched, happy ^^ face (body in place)
  icon.svg                                  0 0 512 512, full bleed, opaque, no text: Tibu in his non la holding a lotus
                                            leaf puzzle piece by a lotus pond, beside a teak puzzle frame with one
                                            lotus-leaf-shaped hole

Usage: python3 tools/art_tibu.py [outDir]   then  node tools/tibu_sheet.js  (sheets + measured bboxes)
Style (docs/DESIGN.md §E.1 + §3): flat cartoon, ~4 px outline in a darker tone of the fill (never black), one-step cel
shade (lower right) + one soft highlight (upper left); no <text>/fonts/scripts/external refs, no filters.
Deterministic: re-running gives byte-identical files.
"""
import json
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'game', 'assets', 'default')
HAND_JSON = os.path.join(ROOT, 'docs', 'art', 'tibu_hand.json')
LW = 4.2  # visible outline width at viewBox 300 (drawn as a 2×LW under-stroke, so only the outer half shows)

P = {  # Tibu palette (DESIGN.md E.1) — never an answer colour
    'fur': '#A47E66', 'furSh': '#88654F', 'line': '#5C4030', 'furHi': '#BE9C86',
    'farFur': '#977260', 'farFurSh': '#7E5D4A',             # far limbs: one step darker so they sit behind
    'cream': '#F3DFC6', 'creamSh': '#E0C6A6', 'creamLine': '#A98667',
    'ear': '#F2C9B8', 'earSh': '#E2B3A2',
    'eye': '#2B2230', 'white': '#FFFFFF', 'cheek': '#F2ABA0',
    'mouth': '#6B3A2E', 'tongue': '#EE9A98', 'nose': '#7A5544',
    'straw': '#E8D3A0', 'strawSh': '#CDB27A', 'strawLine': '#9C8150', 'strawHi': '#F6E9C6', 'strawIn': '#B99B62',
    'rib': '#9DBFB8', 'ribSh': '#86AAA3', 'ribLine': '#6F9690',
    'wood': '#E8CFA0', 'woodLine': '#A47E4E', 'woodSh': '#D2B280',
    'leaf': '#9FC48F', 'leafSh': '#88AF7A', 'leafLine': '#6F8F62', 'leafVein': '#C9DDBB', 'leafEdge': '#C9A27A',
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


def puffs(circles):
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


def motion(x, y, r, a0, a1, n=2, col=None):
    o = ''
    for i in range(n):
        rr = r + i * 7
        s = (x + rr * math.cos(math.radians(a0)), y + rr * math.sin(math.radians(a0)))
        e = (x + rr * math.cos(math.radians(a1)), y + rr * math.sin(math.radians(a1)))
        dd = f'M{f(s[0])},{f(s[1])} A{f(rr)},{f(rr)} 0 0 1 {f(e[0])},{f(e[1])}'
        o += path(dd, st('#FFFFFF', 4) + ' opacity=".9"') + path(dd, st(col or P['line'], 1.8) + ' opacity=".6"')
    return o


# ------------------------------------------------------------------ the lotus-leaf puzzle piece
def leaf_d(cx, cy, R, ang=0, notch=22, depth=0.62):
    """a round lotus leaf with a V notch towards angle `ang` (deg, 0 = right, clockwise) cut to depth×R from the rim"""
    a0, a1 = math.radians(ang + notch), math.radians(ang - notch + 360)
    p0 = (cx + R * math.cos(a0), cy + R * math.sin(a0))
    p1 = (cx + R * math.cos(a1), cy + R * math.sin(a1))
    ai = math.radians(ang)
    pi = (cx + R * (1 - depth) * math.cos(ai), cy + R * (1 - depth) * math.sin(ai))
    return (f'M{f(pi[0])},{f(pi[1])} L{f(p0[0])},{f(p0[1])} A{f(R)},{f(R)} 0 1 1 {f(p1[0])},{f(p1[1])} Z')


def leaf_piece(doc, cx, cy, R, ang=60):
    """a chunky wooden lotus-leaf puzzle piece: wooden thickness edge (down-right), sage painted face with veins, knob."""
    w = max(2.4, R * 0.075)
    ex, ey = R * 0.07, R * 0.11
    o = path(leaf_d(cx + ex, cy + ey, R, ang), fl(P['leafEdge'], P['woodLine'], w))
    d = leaf_d(cx, cy, R, ang)
    veins = ''
    for k in range(7):
        a = math.radians(ang + 50 + k * 43)
        e = (cx + R * 0.86 * math.cos(a), cy + R * 0.86 * math.sin(a))
        c = (cx + R * 0.5 * math.cos(a + 0.22), cy + R * 0.5 * math.sin(a + 0.22))
        veins += path(f'M{f(cx)},{f(cy)} Q{f(c[0])},{f(c[1])} {f(e[0])},{f(e[1])}',
                      st(P['leafVein'], max(1.2, R * 0.035)) + ' opacity=".9"')
    veins += path(leaf_d(cx, cy, R * 0.86, ang, 26, 0.5), st('#8FAF80', max(1.2, R * 0.03)) + ' opacity=".6"')
    hi = ell(cx - R * 0.36, cy - R * 0.34, R * 0.22, R * 0.09, f'fill="#E6F0DC" opacity=".85" '
             f'transform="rotate(-38 {f(cx - R * 0.36)} {f(cy - R * 0.34)})"')
    o += doc.solid([d], P['leaf'], P['leafSh'], P['leafLine'], w=w * 0.55, dx=-R * 0.1, dy=-R * 0.1, lit=veins,
                   dark=veins.replace(P['leafVein'], '#B3CDA4'), hi=hi)
    kr = R * 0.12
    o += circ(cx + kr * 0.18, cy + kr * 0.3, kr, f'fill="{P["woodLine"]}" opacity=".35"')
    o += circ(cx, cy, kr, fl(P['wood'], P['woodLine'], max(1.6, R * 0.04)))
    o += circ(cx - kr * 0.3, cy - kr * 0.32, kr * 0.38, 'fill="#FFF4DE" opacity=".9"')
    return o


# ======================================================================= TIBU (little monkey boy in a non la)
# Fixed body (identical in every frame)
TORSO = (150, 242, 50, 42)          # ellipse: x 100-200, y 200-284
TUMMY = (157, 249, 29, 29)
HEAD0 = (154, 138)                  # head centre in the rest pose
HEAD = (72, 62)                     # head radii (local)
LEGS = {'far': (176, 290, 34), 'near': (126, 292, 38)}   # centre x, bottom y, width
LEG_TOP = 256
SH_N = (118, 218)                   # near shoulder (left)
SH_F = (184, 216)                   # far shoulder (right, towards the board)
ARM_W = 21
NECK = (152, 201)                   # scarf anchor (frame space)
SCARF_W = 112

# Head-local geometry (origin = head centre, before the pose's tilt)
EAR_N = (-71, 10, 21)
EAR_F = (69, 4, 16)
FACE = [(-15, 6, 25, 26), (36, 4, 21, 24), (12, 34, 35, 24)]   # heart-shaped cream mask: two eye lobes + muzzle
EYE_N = (-14, 6, 11.5, 13.5)
EYE_F = (36, 4, 9.6, 13)
NOSE = (13, 26)
MOUTH_L = (14, 40)
# the non la, head-local, with its own small tilt (front brim up a little so the face stays clear)
HAT_C = (2, -36)                    # rim ellipse centre
HAT_RX, HAT_RY = 100, 15
HAT_H = 70                          # rim → apex
HAT_TILT = -4


class Pose:
    def __init__(self, hx=0, hy=0, hr=0, eyes='open', mouth='smile', brows=None, look=(0, 0), tail='rest',
                 near=None, far=None, extra=None, cheek=1.0):
        self.hx, self.hy, self.hr = HEAD0[0] + hx, HEAD0[1] + hy, hr
        self.eyes, self.mouth, self.brows, self.look, self.tail = eyes, mouth, brows, look, tail
        self.near, self.far = near, far
        self.extra, self.cheek = extra or [], cheek

    def g(self, x, y):
        """head-local → frame coordinates"""
        x, y = rot(x, y, self.hr)
        return self.hx + x, self.hy + y


def hat_pt(x, y):
    """hat-local (rim centre origin, before HAT_TILT) → head-local"""
    x, y = rot(x, y, HAT_TILT)
    return HAT_C[0] + x, HAT_C[1] + y


def leg(doc, key):
    cx, b, w = LEGS[key]
    far = key == 'far'
    base, shade = (P['farFur'], P['farFurSh']) if far else (P['fur'], P['furSh'])
    x0, x1 = cx - w / 2, cx + w / 2
    d = (f'M{f(x0)},{f(LEG_TOP)} L{f(x0)},{f(b - 16)} L{f(x1)},{f(b - 16)} L{f(x1)},{f(LEG_TOP)} Z')
    o = doc.solid([d], base, shade, P['line'], dx=-6, dy=-3,
                  hi='' if far else ell(x0 + w * 0.3, b - 30, w * 0.12, 7, f'fill="{P["furHi"]}" opacity=".8"'))
    # a cream monkey foot pointing right (towards the board), with two little toe lines
    foot = (f'M{f(x0 - 2)},{f(b - 18)} C{f(x0 - 4)},{f(b - 4)} {f(x0 + 4)},{f(b)} {f(cx + 4)},{f(b)} '
            f'C{f(x1 + 12)},{f(b)} {f(x1 + 14)},{f(b - 14)} {f(x1 + 2)},{f(b - 18)} Z')
    toes = (path(f'M{f(x1 + 2)},{f(b - 1)} L{f(x1 + 1)},{f(b - 7)} M{f(x1 - 6)},{f(b)} L{f(x1 - 7)},{f(b - 6)}',
                 st(P['creamLine'], 1.6)))
    fb, fs = (P['creamSh'], '#CFB392') if far else (P['cream'], P['creamSh'])
    o += doc.solid([foot], fb, fs, P['creamLine'] if not far else '#9A7A5C', w=3, dx=-4, dy=-3, hi=toes)
    return o


TAILS = {   # long curly monkey tail from behind the near hip, out to the left, ending in a spiral curl
    'rest': 'M106,262 C80,278 44,272 34,244 C25,218 42,192 66,194 C86,196 90,218 76,226 C66,231 57,223 61,213',
    'up': 'M106,262 C74,272 40,252 38,214 C36,176 62,156 82,168 C100,180 94,204 79,203 C68,202 65,190 73,184',
    'swish': 'M106,262 C78,284 36,288 22,258 C10,232 22,204 46,203 C66,202 72,224 58,231 C48,236 40,226 46,217',
}


def tail(doc, kind):
    d = TAILS[kind]
    o = path(d, st(P['line'], 13 + 2 * LW)) + path(d, st(P['furSh'], 13))
    o += path(d, st(P['fur'], 7.5) + ' transform="translate(-1.6,-1.8)"')
    o += path(d, st(P['furHi'], 2.2) + ' transform="translate(-3,-3.4)" opacity=".7"')
    if kind == 'swish':
        o += motion(34, 238, 40, 150, 200) + motion(56, 210, 46, 205, 245, 1)
    return o


def arm_d(p0, c, p1):
    return f'M{f(p0[0])},{f(p0[1])} Q{f(c[0])},{f(c[1])} {f(p1[0])},{f(p1[1])}'


def arm(doc, sh, spec, far=False, pads=False, point=False):
    """a slim furry monkey arm: a thick rounded stroke + a cream hand at its end. spec = (ctrl, end)."""
    c, e = spec
    base, shade = (P['farFur'], P['farFurSh']) if far else (P['fur'], P['furSh'])
    d = arm_d(sh, c, e)
    o = path(d, st(P['line'], ARM_W + 2 * LW)) + path(d, st(shade, ARM_W))
    o += path(d, st(base, ARM_W - 8) + ' transform="translate(-2.2,-2.2)"')
    a = math.atan2(e[1] - c[1], e[0] - c[0])
    px, py = e[0] + 5 * math.cos(a), e[1] + 5 * math.sin(a)
    hb, hs = (P['creamSh'], '#CFB392') if far else (P['cream'], P['creamSh'])
    hr = 12.5 if (pads or point) else 11
    hand = [ellp(px, py, hr, hr * 0.9, math.degrees(a))]
    if point:   # one finger pointing along the arm (towards the board)
        tx, ty = px + 15 * math.cos(a), py + 15 * math.sin(a)
        hand.append(ellp(tx, ty, 9.5, 5, math.degrees(a)))
    hi = circ(px - 5, py - 5, 3.6, 'fill="#FFF6EA" opacity=".9"')
    if pads:    # palm facing the viewer: three little finger bumps
        hi += ''.join(path(f'M{f(px + dx)},{f(py + dy)} l{f(-1.8 * math.cos(a))},{f(-1.8 * math.sin(a))}',
                           st(P['creamLine'], 1.4)) for (dx, dy) in ((-6, -4), (0, -6), (6, -4)))
    o += doc.solid(hand, hb, hs, P['creamLine'], w=3, dx=-4, dy=-4, hi=hi)
    return o, (round(px, 1), round(py, 1))


ARM_REST_N = ((110, 242), (130, 254))   # hands resting on the tummy
ARM_REST_F = ((198, 240), (184, 254))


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
    if mode == 'smile':
        return path(f'M{f(mx - 12)},{f(my - 4)} Q{f(mx)},{f(my + 8)} {f(mx + 13)},{f(my - 5)}', st(m, 3.2))
    if mode == 'big':
        d = (f'M{f(mx - 14)},{f(my - 5)} Q{f(mx)},{f(my - 1)} {f(mx + 14)},{f(my - 6)} '
             f'Q{f(mx + 12)},{f(my + 13)} {f(mx)},{f(my + 13)} Q{f(mx - 13)},{f(my + 12)} {f(mx - 14)},{f(my - 5)} Z')
        return path(d, fl(m, m, 2.4)) + ell(mx, my + 8, 6.5, 3.4, f'fill="{t}"')
    if mode == 'talk':
        return ell(mx, my + 2, 7.5, 7, fl(m, m, 2.2)) + ell(mx, my + 5.6, 4.6, 2.4, f'fill="{t}"')
    if mode == 'o':
        return ell(mx, my + 1, 5, 6, fl(m, m, 2.2)) + ell(mx, my + 3.6, 2.6, 1.6, f'fill="{t}"')
    if mode == 'ooh':   # big round "ooh-ooh-aah"
        return ell(mx + 1, my + 2, 8.5, 10, fl(m, m, 2.4)) + ell(mx + 1, my + 7.4, 5, 3, f'fill="{t}"')
    if mode == 'hmm':
        return path(f'M{f(mx - 9)},{f(my + 1)} Q{f(mx - 4)},{f(my - 3)} {f(mx)},{f(my + 1)} '
                    f'Q{f(mx + 5)},{f(my + 4)} {f(mx + 9)},{f(my - 1)}', st(m, 3))
    if mode == 'side':
        return path(f'M{f(mx - 7)},{f(my)} Q{f(mx + 3)},{f(my + 4)} {f(mx + 12)},{f(my - 5)}', st(m, 3.2))
    return ''


def hat_back():
    """the dark inside of the cone, seen under the rim (drawn behind the head)"""
    cx, cy = HAT_C
    return path(ellp(cx, cy + 2, HAT_RX - 2, HAT_RY + 3, HAT_TILT), fl(P['strawIn'], P['strawLine'], 3.4))


def hat_front(doc):
    """the woven cone: rim front arc (convex down), straight sides to the apex; woven rings, faint ribs, highlight"""
    rx, ry, h = HAT_RX, HAT_RY * 0.62, HAT_H
    L, R, A = hat_pt(-rx, 0), hat_pt(rx, 0), hat_pt(-3, -h)
    B = hat_pt(0, ry)
    k = 0.5523
    c1, c2 = hat_pt(-rx, ry * k * 1.2), hat_pt(-rx * k, ry)
    c3, c4 = hat_pt(rx * k, ry), hat_pt(rx, ry * k * 1.2)
    # slightly bowed sides (a real non la is a pure cone; a hint of curve reads friendlier)
    sl, sr = hat_pt(-rx * 0.42, -h * 0.58), hat_pt(rx * 0.40, -h * 0.60)
    d = (f'M{f(A[0])},{f(A[1])} Q{f(sl[0])},{f(sl[1])} {f(L[0])},{f(L[1])} '
         f'C{f(c1[0])},{f(c1[1])} {f(c2[0])},{f(c2[1])} {f(B[0])},{f(B[1])} '
         f'C{f(c3[0])},{f(c3[1])} {f(c4[0])},{f(c4[1])} {f(R[0])},{f(R[1])} '
         f'Q{f(sr[0])},{f(sr[1])} {f(A[0])},{f(A[1])} Z')
    rings = ''
    for t in (0.17, 0.36, 0.55, 0.74):
        rr, yy = rx * (1 - t), -h * t
        p0, p1 = hat_pt(-rr - 3 * t, yy), hat_pt(rr - 3 * t, yy)
        q = hat_pt(-3 * t, yy + ry * (1 - t) * 2.0)
        rings += path(f'M{f(p0[0])},{f(p0[1])} Q{f(q[0])},{f(q[1])} {f(p1[0])},{f(p1[1])}', st(P['strawSh'], 2.2))
    ribs = ''
    for u in (-0.72, -0.4, -0.1, 0.2, 0.5, 0.8):
        e = hat_pt(rx * u, ry * (1 - u * u) ** 0.5)
        ribs += path(f'M{f(A[0])},{f(A[1])} L{f(e[0])},{f(e[1])}', st(P['strawSh'], 1.3) + ' opacity=".55"')
    hl0, hl1 = hat_pt(-rx * 0.34, -h * 0.62), hat_pt(-rx * 0.72, -h * 0.12)
    hi = path(f'M{f(hl0[0])},{f(hl0[1])} L{f(hl1[0])},{f(hl1[1])}', st(P['strawHi'], 7) + ' opacity=".85"')
    rim = path(f'M{f(L[0])},{f(L[1])} C{f(c1[0])},{f(c1[1])} {f(c2[0])},{f(c2[1])} {f(B[0])},{f(B[1])} '
               f'C{f(c3[0])},{f(c3[1])} {f(c4[0])},{f(c4[1])} {f(R[0])},{f(R[1])}', st(P['strawSh'], 5) + ' opacity=".9"')
    o = doc.solid([d], P['straw'], P['strawSh'], P['strawLine'], w=3.8, dx=-9, dy=-4,
                  lit=rings + ribs, dark=rings.replace(P['strawSh'], '#B79B66') + ribs, hi=hi + rim)
    o += circ(A[0], A[1] + 1, 4.2, fl(P['strawSh'], P['strawLine'], 2.4))
    return o


def ribbon(doc):
    """dusty-teal chin ribbon from inside the rim down both sides of the face to a little bow under the chin"""
    da, db = 'M-66,22 C-60,44 -36,60 -4,64 L8,66', 'M64,20 C60,42 46,56 22,63 L8,66'
    a = path(da, st(P['ribLine'], 6)) + path(da, st(P['rib'], 3))
    b = path(db, st(P['ribLine'], 5.6) + ' opacity=".9"') + path(db, st(P['ribSh'], 2.8))
    bx, by = 8, 66
    loops = [f'M{bx},{by} C{bx - 6},{by - 10} {bx - 16},{by - 8} {bx - 15},{by} C{bx - 15},{by + 6} {bx - 6},{by + 6} {bx},{by} Z',
             f'M{bx},{by} C{bx + 6},{by - 11} {bx + 17},{by - 9} {bx + 16},{by} C{bx + 16},{by + 6} {bx + 6},{by + 6} {bx},{by} Z',
             f'M{bx - 2},{by + 2} L{bx - 7},{by + 13} L{bx - 2},{by + 11} Z', f'M{bx + 2},{by + 2} L{bx + 8},{by + 13} L{bx + 3},{by + 12} Z']
    bow = doc.solid(loops, P['rib'], P['ribSh'], P['ribLine'], w=2.4, dx=-2, dy=-2,
                    hi=circ(bx, by, 3.2, fl(P['ribSh'], P['ribLine'], 1.6)))
    return b + a + bow


def head(doc, p):
    o = f'<g transform="translate({f(p.hx)},{f(p.hy)}) rotate({f(p.hr)})">'
    o += hat_back()
    for (x, y, r), far in ((EAR_F, True), (EAR_N, False)):
        ix = x * 1.04
        inner = ell(ix, y + 1, r * 0.6, r * 0.66, fl(P['ear'] if not far else P['earSh'], P['creamLine'], 1.6))
        o += doc.solid([ellp(x, y, r, r)], P['farFur'] if far else P['fur'], P['furSh'], P['line'], dx=-4, dy=-4, hi=inner)
    hd = ellp(0, 0, *HEAD)
    hi = ell(-40, -14, 14, 7, f'fill="{P["furHi"]}" transform="rotate(-40 -40 -14)"')
    o += doc.solid([hd], P['fur'], P['furSh'], P['line'], dx=-10, dy=-8, hi=hi)
    # heart-shaped cream face
    o += doc.solid([ellp(*c) for c in FACE], P['cream'], P['creamSh'], P['creamLine'], w=2.2, dx=-6, dy=-5,
                   hi=ell(-4, 30, 9, 4.5, 'fill="#FFF8EE" opacity=".7" transform="rotate(-15 -4 30)"'))
    # cheeks
    k = p.cheek
    o += ell(-36, 32, 11 * k, 7 * k, f'fill="{P["cheek"]}" opacity=".85"')
    o += ell(-39, 30, 3, 1.8, 'fill="#FFFFFF" opacity=".6"')
    o += ell(52, 30, 6 * k, 5 * k, f'fill="{P["cheek"]}" opacity=".8"')
    # little nose (two nostrils) + mouth
    nx, ny = NOSE
    o += ell(nx, ny, 9, 5, f'fill="{P["creamSh"]}"')
    o += ell(nx - 3.6, ny, 1.9, 2.4, f'fill="{P["nose"]}"') + ell(nx + 3.6, ny - 0.4, 1.9, 2.4, f'fill="{P["nose"]}"')
    o += mouth(p.mouth)
    # eyes
    o += eye(*EYE_F, p.eyes, p.look)
    o += eye(*EYE_N, p.eyes, p.look)
    if p.brows:
        r = p.brows
        o += path(f'M{f(-25)},{f(-12 - r)} Q{f(-15)},{f(-17 - r)} {f(-4)},{f(-13 - r)}', st(P['line'], 3.2))
        o += path(f'M{f(28)},{f(-14 - r)} Q{f(36)},{f(-18 - r)} {f(45)},{f(-13 - r)}', st(P['line'], 3))
    o += ribbon(doc)
    o += hat_front(doc)
    o += '</g>'
    return o


def tibu(doc, p, hold=None):
    """returns (svg body, active hand point)"""
    o = ''
    o += leg(doc, 'far')
    o += tail(doc, p.tail)
    o += leg(doc, 'near')
    hi = ell(122, 220, 20, 8, f'fill="{P["furHi"]}" transform="rotate(-18 122 220)"')
    o += doc.solid([ellp(*TORSO)], P['fur'], P['furSh'], P['line'], dx=-10, dy=-9, hi=hi)
    tx, ty, trx, try_ = TUMMY
    tummy = (f'M{tx},{ty - try_ + 6} C{tx + 12},{ty - try_ - 4} {tx + trx + 4},{ty - 14} {tx + trx},{ty + 4} '
             f'C{tx + trx - 2},{ty + try_} {tx - trx + 2},{ty + try_} {tx - trx},{ty + 4} '
             f'C{tx - trx - 4},{ty - 14} {tx - 12},{ty - try_ - 4} {tx},{ty - try_ + 6} Z')
    o += doc.solid([tummy], P['cream'], P['creamSh'], P['creamLine'], w=2.2, dx=-6, dy=-6,
                   hi=path(f'M{tx - 4},{ty + 6} q3,4 6,0', st(P['creamLine'], 1.8)))   # tiny belly button
    paw = None
    if p.far is None:
        a, pw = arm(doc, SH_F, ARM_REST_F, far=True)
        o += a
    if p.near is None:
        a, pw = arm(doc, SH_N, ARM_REST_N)
        o += a
        paw = pw
    if p.far is not None:   # the raised far arm is on the far side: behind the head
        spec, opts = p.far[:2], p.far[2] if len(p.far) > 2 else {}
        a, pw = arm(doc, SH_F, spec, far=True, **opts)
        o += a
        paw = pw
    o += head(doc, p)
    if p.far is not None and hold and p.near is None:   # holding with the raised far hand (icon)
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


def ooh_lines(p):
    """happy 'ooh-ooh-aah': three little curved puff lines by the mouth + two sparkles (no text, no notes)"""
    mx, my = p.g(*MOUTH_L)
    o = ''
    for (dx, dy, r) in ((46, 4, 6), (56, -4, 9), (66, -14, 12)):
        dd = f'M{f(mx + dx)},{f(my + dy + r)} A{f(r)},{f(r)} 0 0 0 {f(mx + dx)},{f(my + dy - r)}'
        o += path(dd, st('#FFFFFF', 4.4) + ' opacity=".9"') + path(dd, st(P['line'], 1.8) + ' opacity=".6"')
    o += star4(mx + 76, my - 34, 8, w=1.8) + star4(36, 150, 7, w=1.6)
    return o


def hop_lines(p):
    """a little hop: two short ground puffs under the feet"""
    return (path('M98,290 q-10,-2 -16,-8', st(P['line'], 2) + ' opacity=".45"')
            + path('M206,290 q10,-2 16,-8', st(P['line'], 2) + ' opacity=".45"'))


def poses():
    wave_far = ((232, 196), (250, 134), {'pads': True})
    return {
        'idle': Pose(),
        'blink': Pose(eyes='blink'),
        'talk': Pose(mouth='talk'),
        'happy': Pose(hy=-3, hr=-3, mouth='big', look=(0, -0.5), cheek=1.15),
        'cheer': Pose(hy=-3, hr=-3, eyes='happy', mouth='big', cheek=1.2, tail='swish',
                      near=((90, 200), (76, 160), {'pads': True}), far=((226, 200), (248, 160), {'pads': True}),
                      extra=[motion(72, 160, 22, -175, -115), motion(252, 160, 22, -65, -5)]),
        'think': Pose(hx=-4, hy=2, hr=-9, eyes='up', look=(1.5, -3.5), mouth='side', brows=3,
                      near=((150, 238), (168, 204))),
        'oops': Pose(hx=-4, hy=1, hr=7, eyes='wide', mouth='o', brows=5, look=(0, -1),
                     far=((232, 222), (240, 190), {'pads': True})),
        'wave': Pose(hr=-2, mouth='big', look=(0.5, 0), far=wave_far,
                     extra=[motion(250, 132, 24, -175, -115), motion(250, 132, 24, -30, 25)]),
        'point': Pose(hx=6, hy=-3, hr=5, look=(3, -1.5), mouth='smile', far=((226, 200), (254, 170), {'point': True})),
        'ooh': Pose(hy=-4, hr=-4, eyes='happy', mouth='ooh', cheek=1.25, tail='up',
                    near=((98, 210), (82, 186), {'pads': True}), far=((216, 214), (238, 196), {'pads': True}),
                    extra=[ooh_lines, hop_lines]),
        'full_wave': Pose(hr=-2, mouth='big', look=(0.5, 0), far=wave_far, near=((96, 240), (82, 222)),
                          extra=[motion(250, 132, 24, -175, -115), motion(250, 132, 24, -30, 25)]),
    }


def hat_top(p):
    ax, ay = hat_pt(-3, -HAT_H)
    return round(p.g(ax, ay)[1] - 5)


def write_tibu():
    PS = poses()
    tbl = {}
    for name, p in PS.items():
        d = Doc('p')
        hold = None
        if name == 'full_wave':
            def hold(doc, hp):
                return leaf_piece(doc, hp[0] - 16, hp[1] - 22, 40, -135)
        b, paw = tibu(d, p, hold)
        if paw is None:
            paw = ARM_REST_N[1]
        write(f'characters/tibu_{name}.svg', svg(300, 300, b, ''.join(d.defs)))
        mx, my = p.g(*MOUTH_L)
        ex, ey = p.g(EYE_N[0], EYE_N[1])
        ax, ay = p.g(*hat_pt(0, -HAT_H * 0.35))
        tbl[name] = {'paw': [round(paw[0]), round(paw[1])], 'mouth': [round(mx), round(my)], 'hatTop': hat_top(p),
                     'eye': [round(ex), round(ey)],
                     'nightcap': {'x': round(ax, 1), 'y': round(ay, 1), 'w': 150, 'rot': p.hr + HAT_TILT},
                     'scarf': {'x': NECK[0], 'y': NECK[1], 'w': SCARF_W, 'rot': 0}}
    old = {}
    if os.path.exists(HAND_JSON):
        try:
            with open(HAND_JSON) as fh:
                old = json.load(fh)
        except ValueError:
            old = {}
    for k in tbl:   # keep the measured bbox (tools/tibu_sheet.js refreshes it)
        if k in old and 'bbox' in old[k]:
            tbl[k]['bbox'] = old[k]['bbox']
    os.makedirs(os.path.dirname(HAND_JSON), exist_ok=True)
    with open(HAND_JSON, 'w') as fh:
        json.dump({'_about': ('Tibu (little monkey boy in a non la) per frame, in the 0 0 300 300 viewBox (feet anchor 150,292). '
                              'paw = the active hand (cheer / ooh: the raised near hand; wave / point / oops / full_wave: the '
                              'raised far hand; think: the hand on the chin; else the near hand resting on the tummy); mouth = '
                              'mouth centre (ooh lines start here); hatTop = y of the tip of the non la (speech-bubble tail / '
                              'stars over the head); eye = near eye centre; scarf = where characters/scarf.svg (200 x 120, '
                              'neck band centre anchor (100,50)) goes in winter: put its anchor at (x, y), draw the whole '
                              '200-wide sprite w px wide (scale w/200, height w*120/200), rotated rot DEGREES about the anchor, '
                              'drawn IN FRONT of Tibu; the body is identical in every frame, so scarf is the same everywhere. '
                              'nightcap = LEGACY (nightcap.svg is deleted): the middle of the hat cone, kept only so old '
                              'readers do not break. bbox = measured opaque box (added by tools/tibu_sheet.js).'),
                   **tbl}, fh, indent=1)
        fh.write('\n')
    return tbl


# ======================================================================= SCARF (winter)
SC = {'cream': '#F4EBDD', 'creamSh': '#E2D5C2', 'rose': '#D9B3B0', 'roseSh': '#C49C99', 'line': '#9C8077', 'hi': '#FFFFFF'}


def scarf():
    """chunky knitted scarf, neck band centre anchor (100,50); a knot at the near-front and a fringed end hanging down"""
    d = Doc('s')
    o = ''
    band = 'M18,30 Q100,54 182,30 Q190,44 182,58 Q100,84 18,58 Q10,44 18,30 Z'
    stripes = ''.join(path(f'M{x},20 Q{x + 3},50 {x},90', st(SC['rose'], 11)) for x in (40, 84, 128, 168))
    knit = ''.join(path(f'M{x},{f(40 + 10 * (1 - ((x - 100) / 80) ** 2))} l3,6 l3,-6', st(SC['creamSh'], 1.4))
                   for x in range(26, 178, 9))
    o += d.solid([band], SC['cream'], SC['creamSh'], SC['line'], w=3.4, dx=-6, dy=-6, lit=stripes + knit,
                 dark=stripes.replace(SC['rose'], SC['roseSh']) + knit,
                 hi=path('M28,40 Q60,50 86,52', st(SC['hi'], 3) + ' opacity=".7"'))
    # hanging end (from the knot, down the front), horizontal rose stripes, fringe
    end = 'M54,56 L84,58 Q90,82 92,104 L60,108 Q56,82 54,56 Z'
    est = ''.join(path(f'M48,{y} L98,{y - 2}', st(SC['rose'], 7)) for y in (72, 92))
    o += d.solid([end], SC['cream'], SC['creamSh'], SC['line'], w=3.2, dx=-5, dy=-4, lit=est,
                 dark=est.replace(SC['rose'], SC['roseSh']))
    o += ''.join(path(f'M{x},{f(106 - (x - 60) * 0.12)} l{f(-1 + (x % 3))},10', st(SC['line'], 5.4) + '') + path(
        f'M{x},{f(106 - (x - 60) * 0.12)} l{f(-1 + (x % 3))},10', st(SC['cream'], 3)) for x in range(63, 92, 6))
    # the knot
    o += d.solid([ellp(70, 56, 17, 13, -8)], SC['cream'], SC['creamSh'], SC['line'], w=3.2, dx=-4, dy=-4,
                 lit=path('M64,44 Q68,56 64,68', st(SC['rose'], 7)), dark=path('M64,44 Q68,56 64,68', st(SC['roseSh'], 7)),
                 hi=ell(64, 51, 5, 2.6, f'fill="{SC["hi"]}" opacity=".7"'))
    return svg(200, 120, o, ''.join(d.defs))


# ======================================================================= TREE FROG (internal name: chick)
FR = {'skin': '#A9CDA2', 'sh': '#88B083', 'line': '#5C7F58', 'hi': '#C9E2C2', 'belly': '#F4EEDC', 'bellySh': '#E3DAC2',
      'toe': '#F3D2A8', 'toeLine': '#C49A6C', 'eye': '#2B2A30', 'cheek': '#F2B0A8', 'mouth': '#4E6A4B'}


def toes(cx, cy, n=3, spread=7, r=4.2, ang=0):
    o = ''
    for i in range(n):
        a = math.radians(ang + (i - (n - 1) / 2) * 28)
        o += circ(cx + spread * math.sin(a), cy - 1 + spread * 0.25 * abs(i - (n - 1) / 2), r, fl(FR['toe'], FR['toeLine'], 1.6))
    return o


def chick(flap=False):
    d = Doc('g')
    o = ''
    if not flap:
        # far back leg (folded, behind) + far front arm
        o += d.solid([ellp(96, 126, 14, 9)], FR['sh'], FR['sh'], FR['line'], w=3, dx=-2, dy=-2)
        o += toes(104, 132, 3, 6, 3.6)
    else:
        # far legs stretched back (behind the body)
        o += path('M50,112 Q34,122 20,126', st(FR['line'], 14)) + path('M50,112 Q34,122 20,126', st(FR['sh'], 8))
        o += toes(19, 126, 3, 6, 3.6, -70)
    # body + head: one round pear shape, facing right
    body = 'M30,124 C18,104 26,74 56,64 C76,56 112,56 132,70 C150,82 150,108 136,122 C124,134 46,138 30,124 Z'
    eyes_d = [ellp(88, 58, 18, 17), ellp(122, 62, 14, 14)]
    hi = ell(56, 78, 15, 7, f'fill="{FR["hi"]}" transform="rotate(-25 56 78)"')
    spots = ''.join(circ(x, y, r, f'fill="{FR["sh"]}" opacity=".55"') for (x, y, r) in ((48, 96, 4.5), (60, 84, 3), (40, 110, 3)))
    o += d.solid([body] + eyes_d, FR['skin'], FR['sh'], FR['line'], w=3.4, dx=-7, dy=-6, lit=spots, dark=spots, hi=hi)
    # cream belly
    o += d.solid([ellp(104, 112, 30, 18, -6)], FR['belly'], FR['bellySh'], '#B9B094', w=2, dx=-4, dy=-4)
    # eyes on top
    for (cx, cy, r) in ((88, 57, 12.5), (122, 61, 9.6)):
        if flap:
            o += path(f'M{f(cx - r * 0.8)},{f(cy + 3)} Q{cx},{f(cy - r * 0.9)} {f(cx + r * 0.8)},{f(cy + 3)}', st(FR['eye'], 3.6))
        else:
            o += circ(cx, cy, r, f'fill="{FR["eye"]}"') + circ(cx - r * 0.3, cy - r * 0.34, r * 0.42, 'fill="#FFFFFF"') + \
                circ(cx + r * 0.36, cy + r * 0.34, r * 0.18, 'fill="#FFFFFF"')
    # smile, nostrils, cheek
    if flap:
        o += path('M98,86 Q118,104 140,84 Q120,96 98,86 Z', fl(FR['mouth'], FR['mouth'], 2.4))
        o += ell(119, 93, 6, 2.6, 'fill="#EE9A98"')
    else:
        o += path('M98,86 Q120,100 140,84', st(FR['mouth'], 3))
    o += circ(136, 74, 1.6, f'fill="{FR["mouth"]}"') + circ(142, 76, 1.6, f'fill="{FR["mouth"]}"')
    o += ell(102, 94, 7, 4, f'fill="{FR["cheek"]}" opacity=".8"') + ell(140, 92, 4, 3, f'fill="{FR["cheek"]}" opacity=".7"')
    if not flap:
        # near back leg folded (big thigh) + near front arm
        o += d.solid([ellp(52, 116, 24, 17, -15)], FR['skin'], FR['sh'], FR['line'], w=3.2, dx=-4, dy=-4,
                     hi=ell(46, 110, 8, 4, f'fill="{FR["hi"]}" transform="rotate(-20 46 110)"'))
        o += d.solid(['M40,130 Q54,124 78,128 Q84,133 78,136 L44,136 Q36,135 40,130 Z'], FR['skin'], FR['sh'], FR['line'],
                     w=3, dx=-2, dy=-2)
        o += toes(80, 133, 3, 7, 4.2)
        o += path('M116,122 Q122,128 121,132', st(FR['line'], 12)) + path('M116,122 Q122,128 121,132', st(FR['skin'], 6.5))
        o += toes(122, 134, 3, 7, 4.2)
    else:
        # near legs stretched long (back) + arms reaching forward: mid-hop
        o += path('M52,114 Q32,128 14,132', st(FR['line'], 17)) + path('M52,114 Q32,128 14,132', st(FR['skin'], 10))
        o += d.solid([ellp(54, 112, 20, 14, -20)], FR['skin'], FR['sh'], FR['line'], w=3.2, dx=-4, dy=-4)
        o += toes(13, 131, 3, 7, 4.2, -80)
        o += path('M126,116 Q140,124 146,131', st(FR['line'], 11)) + path('M126,116 Q140,124 146,131', st(FR['skin'], 6))
        o += toes(147, 132, 3, 7, 4.2, 60)
        # happy hop: little motion lines + sparkles
        for (x, y) in ((22, 76), (14, 92), (26, 60)):
            o += path(f'M{x},{y} l-10,4', st('#FFFFFF', 4.4) + ' opacity=".9"') + path(f'M{x},{y} l-10,4', st(FR['line'], 1.8))
        o += star4(146, 34, 7, w=1.6) + star4(60, 30, 5.5, w=1.4)
    return svg(160, 140, o, ''.join(d.defs))


# ======================================================================= ICON
def icon():
    d = Doc('i')
    g = d.uid('s')
    d.defs.append(f'<linearGradient id="{g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#CFEBE4"/>'
                  f'<stop offset="1" stop-color="#F5F1DC"/></linearGradient>')
    wg = d.uid('w')
    d.defs.append(f'<linearGradient id="{wg}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9FCFC4"/>'
                  f'<stop offset="1" stop-color="#7DB8B0"/></linearGradient>')
    o = rect(0, 0, 512, 512, 0, f'fill="url(#{g})"')
    o += circ(392, 70, 34, 'fill="#FFF3C4"') + circ(392, 70, 50, 'fill="#FFF3C4" opacity=".35"')
    # far hazy jungle hills + a thin waterfall
    o += path('M0,250 C60,196 120,214 170,190 C230,160 290,200 340,178 C400,150 460,186 512,170 L512,360 L0,360 Z', 'fill="#B9D8C2"')
    o += rect(300, 186, 12, 150, 6, 'fill="#E9F5F1" opacity=".9"')
    o += path('M0,300 C80,262 150,290 230,270 C320,248 420,280 512,262 L512,360 L0,360 Z', 'fill="#9FC7A8"')
    # palm / banana leaves at the corners
    for (x, y, a, s) in ((-8, 40, 30, 1.0), (-14, 150, 10, 0.9), (520, 120, 160, 0.95)):
        lf = f'M0,0 C40,-30 120,-26 170,6 C120,20 50,26 0,0 Z'
        o += (f'<g transform="translate({x},{y}) rotate({a}) scale({s})">' + path(lf, fl('#8DBA92', '#5F8F68', 3)) +
              path('M4,1 C60,-4 120,0 166,6', st('#6E9F77', 2.4)) + '</g>')
    # the pond
    o += rect(0, 352, 512, 160, 0, f'fill="url(#{wg})"')
    o += path('M0,352 C120,344 380,360 512,348', st('#7FA98A', 8))
    for (x, y, w) in ((40, 392, 70), (180, 452, 90), (330, 486, 80), (420, 410, 60), (90, 486, 60)):
        o += path(f'M{x},{y} q{w / 2},-6 {w},0', st('#D4EDE7', 3) + ' opacity=".9"')
    # a few lotus leaves + a pink-blush lotus on the water
    for (cx, cy, rx, ry) in ((470, 470, 46, 13), (60, 430, 40, 11), (250, 500, 50, 12)):
        o += ell(cx, cy, rx, ry, fl('#A9C79A', '#6F8F62', 3))
        o += path(f'M{cx},{cy} L{cx + rx},{cy - 2} L{cx + rx * 0.85},{cy + ry * 0.6} Z', 'fill="url(#' + wg + ')"')
    lx, ly = 468, 446
    for (a, s) in ((-50, 0.8), (50, 0.8), (-22, 1.0), (22, 1.0), (0, 1.1)):
        o += (f'<g transform="translate({lx},{ly}) rotate({a})">' +
              path(f'M0,0 C-11,-12 -9,-34 0,-{f(42 * s)} C9,-34 11,-12 0,0 Z', fl('#EBC3C8', '#B98E95', 2.4)) + '</g>')
    o += ell(lx, ly + 2, 10, 4, 'fill="#F3E3A6"')
    # bamboo poles + the teak puzzle frame with ONE lotus-leaf-shaped hole
    bx, by, bw, bh = 236, 104, 258, 236
    for x0, x1 in ((bx + 56, bx + 40), (bx + bw - 56, bx + bw - 40)):
        o += path(f'M{x0},{by + bh - 10} L{x1},420', st('#8E8A58', 18)) + path(f'M{x0},{by + bh - 10} L{x1},420', st('#C9C68E', 11))
        for t in (0.3, 0.7):
            nx, ny = x0 + (x1 - x0) * t, by + bh - 10 + (420 - by - bh + 10) * t
            o += path(f'M{f(nx - 8)},{f(ny)} L{f(nx + 8)},{f(ny)}', st('#8E8A58', 3.4))
    o += rect(bx + 8, by + 12, bw, bh, 22, 'fill="#3E3420" opacity=".16"')
    o += d.solid([f'M{bx + 22},{by} L{bx + bw - 22},{by} Q{bx + bw},{by} {bx + bw},{by + 22} L{bx + bw},{by + bh - 22} '
                  f'Q{bx + bw},{by + bh} {bx + bw - 22},{by + bh} L{bx + 22},{by + bh} Q{bx},{by + bh} {bx},{by + bh - 22} '
                  f'L{bx},{by + 22} Q{bx},{by} {bx + 22},{by} Z'], '#C99A68', '#B0855A', '#8E6A43', w=3.6, dx=-5, dy=-5,
                 hi=path(f'M{bx + 26},{by + 8} L{bx + bw - 40},{by + 8}', st('#E8C79A', 4)))
    ix, iy, iw, ih = bx + 20, by + 20, bw - 40, bh - 40
    cid = d.clip(rect(ix, iy, iw, ih, 8))
    o += f'<g clip-path="url(#{cid})">' + rect(ix, iy, iw, ih, 0, 'fill="#FBF5E8"')
    o += rect(ix, iy, iw, 90, 0, 'fill="#DCEEEA" opacity=".9"') + circ(ix + 38, iy + 32, 15, 'fill="#FBE8B4"')
    o += path(f'M{ix},{iy + 104} C{ix + 70},{iy + 84} {ix + 140},{iy + 98} {ix + iw},{iy + 88} L{ix + iw},{iy + ih} L{ix},{iy + ih} Z', 'fill="#D8E7C8"')
    o += path(f'M{ix},{iy + 150} C{ix + 80},{iy + 140} {ix + 150},{iy + 156} {ix + iw},{iy + 146} L{ix + iw},{iy + ih} L{ix},{iy + ih} Z', 'fill="#CBE6E0"')
    for (x, y) in ((ix + 30, iy + 170), (ix + 190, iy + 178)):
        o += ell(x, y, 18, 5, 'fill="#B9D3AE"')
    o += '</g>' + rect(ix, iy, iw, ih, 8, 'fill="none" stroke="#8E6A43" stroke-width="3"')
    for (x, y) in ((bx + 10, by + 10), (bx + bw - 10, by + 10), (bx + 10, by + bh - 10), (bx + bw - 10, by + bh - 10)):
        o += ell(x, y, 5, 7, fl('#EBC3C8', '#B98E95', 2)) + path(f'M{x},{y + 7} l0,3', st('#6F8F62', 2))   # lotus-bud pegs
    for (x, y, a) in ((bx + 4, by + 30, 200), (bx + bw - 4, by + bh - 30, 20)):
        o += f'<g transform="translate({x},{y}) rotate({a})">' + path('M0,0 C8,-8 20,-6 24,0 C18,6 8,8 0,0 Z', fl('#9CC08E', '#6F8F62', 1.8)) + '</g>'
    sx, sy, sR = ix + 130, iy + 92, 52
    hole = leaf_d(sx, sy, sR, -135)
    hcid = d.clip(path(hole))
    o += path(hole, 'fill="rgba(40,36,60,0.30)"')
    o += f'<g clip-path="url(#{hcid})">' + path(hole, 'fill="none" stroke="rgba(40,36,60,0.45)" stroke-width="10" stroke-linejoin="round"') + '</g>'
    o += path(hole, 'fill="none" stroke="rgba(255,255,255,0.8)" stroke-width="3" stroke-dasharray="10 8" stroke-linejoin="round"')
    # Tibu bottom-left, holding up the matching lotus-leaf piece towards the hole
    sc = 1.3
    tx, ty = 150 - 150 * sc, 512 - 292 * sc + 24
    pd = Doc('ip')
    held = {}

    def hold(doc, hp):
        px, py = hp[0] + 14, hp[1] - 26
        held['p'] = (px, py)
        return leaf_piece(doc, px, py, sR / sc, -135)
    p = Pose(hx=0, hy=-2, hr=3, mouth='big', look=(1.5, -0.5), cheek=1.15, far=((230, 200), (250, 176)))
    pb, _ = tibu(pd, p, hold)
    d.defs.extend(pd.defs)
    o += ell(126, 516, 100, 12, 'fill="#3E5A52" opacity=".22"')
    o += f'<g transform="translate({f(tx)},{f(ty)}) scale({sc})">{pb}</g>'
    px, py = tx + held['p'][0] * sc, ty + held['p'][1] * sc
    o += star4(px - 64, py - 30, 12, w=2.2) + star4(px + 46, py - 64, 10, w=2) + star4(sx + 76, sy - 70, 10, w=2)
    return svg(512, 512, o, ''.join(d.defs))


def main():
    tbl = write_tibu()
    write('characters/scarf.svg', scarf())
    write('characters/chick.svg', chick(False))
    write('characters/chick_flap.svg', chick(True))
    write('icon.svg', icon())
    for old in ('nightcap.svg', 'leaf_umbrella.svg'):
        p = os.path.join(OUT, 'characters', old)
        if os.path.exists(p):
            os.remove(p)
    for k, v in tbl.items():
        print(f'{k:10s} paw {v["paw"]} mouth {v["mouth"]} hatTop {v["hatTop"]} eye {v["eye"]} scarf {v["scarf"]}')


if __name__ == '__main__':
    main()
