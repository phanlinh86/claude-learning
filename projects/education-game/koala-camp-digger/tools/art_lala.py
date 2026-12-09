#!/usr/bin/env python3
"""Character art generator for Lala's Little Digger (character artist A). 100 % original vector art.

Writes (relative to game/assets/default/):
  characters/lala_{idle,blink,talk,happy,cheer,think,oops,wave,point,dig,full_wave}.svg
        0 0 300 300, FEET ANCHOR (150,292). Lala = a chubby baby koala (big round fluffy ears, big dark oval nose,
        soft grey fur, cream chest, teal-grey camp bandana), 3/4 view facing RIGHT, eyes on the viewer. Body, chest,
        feet and bandana are identical in every frame; only the eyes, mouth, arms, ears (small tilt) and (think / oops)
        a small head tilt change.
  characters/lala_jump.svg   0 0 300 300, the hop: legs tucked, paws up, ears flapping; bottom at (150,292)
  characters/lala_dive.svg   0 0 300 300, the RIDE pose (kept name): sitting, legs dangling forward, paws up, "beep beep!"
                              open mouth; her bottom sits on the anchor (150,292)
  characters/chipmunk.svg, chipmunk_happy.svg   0 0 160 140, bottom anchor (80,136): a chipmunk standing up in a burrow
  characters/robin.svg, robin_flap.svg          0 0 200 140, centre anchor (100,70), facing right (wings up / down)
  icon.svg                                    0 0 512 512, full bleed, opaque: Lala + the wooden toy digger lifting a red mug

Usage: python3 tools/art_lala.py [outDir]
Style (docs/DESIGN.md section 3): flat cartoon, ~4 px outline (at 256) in a darker tone (never black), one-step cel
shade (lower right) + one soft highlight (upper left); no <text>/fonts/scripts/external refs; one light blur in the
icon only. Deterministic: re-running gives byte-identical files.
"""
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'game', 'assets', 'default')
LW = 4.6  # outline width at viewBox 300 (= 4 px at 256)

C = {  # Lala palette (DESIGN.md section 3) — never an answer colour
    'fur': '#A7AAB4', 'furSh': '#8A8D99', 'line': '#575A66', 'cream': '#F4F1EA', 'creamSh': '#DEDAD2',
    'earIn': '#D9D3D6', 'blush': '#F0B9B6', 'paw': '#9295A1', 'nose': '#3E3A42',
    'dark': '#2F2C35', 'mouth': '#6E3A44', 'tongue': '#EE9A96', 'pad': '#6E7180',
    'band': '#6E9A9A', 'bandDk': '#4B7272', 'bandLt': '#9CC0BE',
}
SAND = {'fill': '#E9D8B4', 'sh': '#CDB68A', 'line': '#9C845C', 'hi': '#F7EEDA', 'rip': '#DCC89E',
        'hole': '#B9976A', 'holeDk': '#7E6244', 'peb': '#B9B2A6'}
WOOD = {'fill': '#E2BF8A', 'sh': '#C49A63', 'line': '#7E5A36', 'grain': '#B98C57', 'teal': '#6E9A9A', 'tealDk': '#4B7272',
        'wheel': '#5B4030', 'hub': '#F1E3C6', 'glass': '#CFE6EA'}
CONE = {'fill': '#9B6B43', 'tip': '#C79A6B', 'line': '#5E3E24'}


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


def ptsd(pts, close=True):
    """Smooth path through points (Catmull-Rom -> cubic Bezier)."""
    n = len(pts)
    d = f'M{f(pts[0][0])},{f(pts[0][1])}'
    rng = range(n) if close else range(n - 1)
    for i in rng:
        p0 = pts[(i - 1) % n] if (close or i > 0) else pts[0]
        p1, p2 = pts[i], pts[(i + 1) % n]
        p3 = pts[(i + 2) % n] if (close or i + 2 < n) else pts[-1]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += f' C{f(c1[0])},{f(c1[1])} {f(c2[0])},{f(c2[1])} {f(p2[0])},{f(p2[1])}'
    return d + (' Z' if close else '')


def fluffy_d(cx, cy, rx, ry, n=12, bulge=1.0, a0=0.0, skip=None):
    """A scalloped (fluffy) ellipse: n outward bumps. skip = (a_from, a_to) degrees of smooth (no bumps) edge."""
    pts = []
    for i in range(n):
        a = math.radians(a0 + i * 360 / n)
        pts.append((cx + math.cos(a) * rx, cy + math.sin(a) * ry))
    d = f'M{f(pts[0][0])},{f(pts[0][1])}'
    for i in range(n):
        p, q = pts[i], pts[(i + 1) % n]
        r = math.hypot(q[0] - p[0], q[1] - p[1]) * .62 / bulge
        deg = (a0 + (i + .5) * 360 / n) % 360
        if skip and skip[0] <= deg <= skip[1]:
            d += f' L{f(q[0])},{f(q[1])}'
        else:
            d += f' A{f(r)},{f(r)} 0 0 1 {f(q[0])},{f(q[1])}'
    return d + ' Z'


def sparkle(x, y, s, col='#FFE7A0'):
    return path(f'M{f(x)},{f(y - s)} Q{f(x + s * .16)},{f(y - s * .16)} {f(x + s)},{f(y)} Q{f(x + s * .16)},{f(y + s * .16)} '
                f'{f(x)},{f(y + s)} Q{f(x - s * .16)},{f(y + s * .16)} {f(x - s)},{f(y)} Q{f(x - s * .16)},{f(y - s * .16)} '
                f'{f(x)},{f(y - s)} Z', f'fill="{col}"')


def heart(x, y, s, col='#F2A7B4'):
    return path(f'M{f(x)},{f(y + s * .9)} C{f(x - s * 1.4)},{f(y)} {f(x - s * .8)},{f(y - s * 1.1)} {f(x)},{f(y - s * .35)} '
                f'C{f(x + s * .8)},{f(y - s * 1.1)} {f(x + s * 1.4)},{f(y)} {f(x)},{f(y + s * .9)} Z', f'fill="{col}"')


class Doc:
    """Collects <defs> with unique ids (the prefix keeps ids unique when drawings share one file)."""

    def __init__(self, prefix='s'):
        self.prefix, self.defs, self.n = prefix, [], 0

    def uid(self, k='g'):
        self.n += 1
        return f'{self.prefix}{k}{self.n}'

    def clip(self, inner):
        cid = self.uid('c')
        self.defs.append(f'<clipPath id="{cid}">{inner}</clipPath>')
        return cid

    def shaded(self, tpl, base, shade, line, dx=-10, dy=-9, w=LW, hi=None, extra=''):
        """One-step cel shade: shape in the shade colour, the base colour shifted up-left inside it, outline on top.
        tpl is an element string with '{a}' where the attributes go; extra = more art clipped inside the shape."""
        cid = self.clip(tpl.format(a=''))
        out = tpl.format(a=f'fill="{shade}"')
        out += (f'<g clip-path="url(#{cid})"><g transform="translate({f(dx)},{f(dy)})">'
                + tpl.format(a=f'fill="{base}"') + '</g>' + extra + (hi or '') + '</g>')
        out += tpl.format(a=f'fill="none" stroke="{line}" stroke-width="{f(w)}" stroke-linejoin="round"')
        return out

    def defs_str(self):
        return ''.join(self.defs)


def hi_ell(cx, cy, rx, ry, ang=-30, op=.6):
    return ell(cx, cy, rx, ry, f'fill="#FFFFFF" opacity="{op}" transform="rotate({ang} {f(cx)} {f(cy)})"')


def fur(doc, d, dx=-6, dy=-6, w=LW, hi=None, extra=''):
    return doc.shaded(f'<path d="{d}" {{a}}/>', C['fur'], C['furSh'], C['line'], dx=dx, dy=dy, w=w, hi=hi, extra=extra)


# ======================================================================= LALA (standing frames)
NECK = (154, 194)                  # head tilt pivot
EYE_N = (124, 126)                 # near eye (viewer's left)
EYE_F = (190, 122)                 # far eye
NOSE = (160, 148)
SH_N = (186, 212)                  # near shoulder (viewer's right, towards the field)
SH_F = (114, 212)
EAR_N = (86, 84, 40, (108, 104))   # cx, cy, r, tilt pivot
EAR_F = (214, 80, 35, (196, 100))
HEAD_PTS = [(84, 130), (90, 102), (110, 82), (150, 73), (190, 78), (211, 96), (219, 124), (215, 152), (204, 172),
            (184, 187), (152, 193), (120, 189), (98, 177), (86, 156)]


def ear(doc, e, ang=0):
    cx, cy, r, pv = e
    d = fluffy_d(cx, cy, r, r * .96, n=13, a0=8)
    # inner: a deeper grey hollow + white fluff tufts, offset towards the head
    hx, hy = pv
    ix, iy = cx + (hx - cx) * .2, cy + (hy - cy) * .22
    hollow = ell(ix, iy, r * .6, r * .58, f'fill="{C["furSh"]}"')
    tuft = path(fluffy_d(ix + (hx - cx) * .04, iy + 3, r * .5, r * .48, n=9, a0=20, bulge=.85),
                f'fill="{C["cream"]}"')
    wisps = ''
    for k in (-.5, .5):
        a = math.atan2(cy - hy, cx - hx) + k * .7
        x0, y0 = ix + math.cos(a) * r * .36, iy + math.sin(a) * r * .36
        x1, y1 = ix + math.cos(a) * r * .62, iy + math.sin(a) * r * .62
        wisps += path(f'M{f(x0)},{f(y0)} Q{f((x0 + x1) / 2 + 3)},{f((y0 + y1) / 2 - 2)} {f(x1)},{f(y1)}', st(C['cream'], 3.4))
    o = fur(doc, d, dx=-5, dy=-5, extra=hollow + tuft + wisps,
            hi=hi_ell(cx - r * .45, cy - r * .5, r * .22, r * .12, -40, .45))
    if ang:
        o = f'<g transform="rotate({f(ang)} {f(hx)} {f(hy)})">{o}</g>'
    return o


def eye(cx, cy, k=1.0, mode='open', look=(0, 0)):
    """Small dark koala eye with catch-lights. modes: open, wide, look, closed, happy."""
    rx, ry = 9.5 * k, 11.5 * k
    o = ''
    if mode in ('open', 'wide', 'look'):
        if mode == 'wide':
            rx, ry = rx * 1.12, ry * 1.12
        x, y = cx + look[0], cy + look[1]
        o += ell(x, y, rx, ry, f'fill="{C["dark"]}"')
        o += ell(x - rx * 0.28, y - ry * 0.34, rx * 0.46, ry * 0.4, 'fill="#FFFFFF"')
        o += circ(x + rx * 0.38, y + ry * 0.4, rx * 0.2, 'fill="#FFFFFF"')
    elif mode == 'closed':
        o += path(f'M{f(cx - rx)},{f(cy)} Q{f(cx)},{f(cy + ry * 0.8)} {f(cx + rx)},{f(cy)}', st(C['dark'], 4.6 * k))
    elif mode == 'happy':
        o += path(f'M{f(cx - rx)},{f(cy + ry * 0.3)} Q{f(cx)},{f(cy - ry * 0.95)} {f(cx + rx)},{f(cy + ry * 0.3)}',
                  st(C['dark'], 5 * k))
    return o


def nose(nx, ny, k=1.0):
    """The big koala nose: a tall rounded spoon shape, darker grey-violet, glossy."""
    pts = [(nx, ny - 23 * k), (nx + 14 * k, ny - 18 * k), (nx + 19 * k, ny - 2 * k), (nx + 15 * k, ny + 14 * k),
           (nx, ny + 20 * k), (nx - 15 * k, ny + 14 * k), (nx - 19 * k, ny - 2 * k), (nx - 14 * k, ny - 18 * k)]
    d = ptsd(pts)
    o = path(d, fl(C['nose'], '#2A272E', 3.4 * k))
    o += ell(nx - 7 * k, ny - 10 * k, 5 * k, 7.5 * k, 'fill="#FFFFFF" opacity=".55" transform="rotate(18 %s %s)"'
             % (f(nx - 7 * k), f(ny - 10 * k)))
    o += circ(nx + 7 * k, ny + 8 * k, 2.2 * k, 'fill="#FFFFFF" opacity=".35"')
    return o


def mouth(mode):
    nx, ny = NOSE
    mx, my = nx, ny + 31
    line = C['line']
    if mode == 'closed':
        return path(f'M{mx - 11},{my - 3} Q{mx - 5},{my + 4} {mx},{my - 1} Q{mx + 5},{my + 4} {mx + 11},{my - 3}', st(line, 3.2))
    if mode in ('talk', 'smile', 'big', 'beep'):
        w, h = {'talk': (8, 11), 'smile': (11, 9), 'big': (13, 13), 'beep': (10, 14)}[mode]
        top = my - 4
        if mode == 'beep':
            d = ell(mx, top + h / 2, w, h / 2)
            return (path(f'M{f(mx - w)},{f(top + h / 2)} A{f(w)},{f(h / 2)} 0 1 0 {f(mx + w)},{f(top + h / 2)} '
                         f'A{f(w)},{f(h / 2)} 0 1 0 {f(mx - w)},{f(top + h / 2)} Z', fl(C['mouth'], line, 2.8))
                    + ell(mx, top + h * .72, w * .6, h * .2, f'fill="{C["tongue"]}"'))
        d = (f'M{f(mx - w)},{f(top)} Q{f(mx)},{f(top + 3)} {f(mx + w)},{f(top)} '
             f'Q{f(mx + w * 0.85)},{f(top + h)} {f(mx)},{f(top + h)} Q{f(mx - w * 0.85)},{f(top + h)} {f(mx - w)},{f(top)} Z')
        return path(d, fl(C['mouth'], line, 2.8)) + ell(mx, top + h - h * 0.28, w * 0.55, h * 0.24, f'fill="{C["tongue"]}"')
    if mode == 'o':
        return ell(mx, my + 1, 5, 6, fl(C['mouth'], line, 2.8))
    if mode == 'hmm':
        return path(f'M{mx - 10},{my + 1} Q{mx - 5},{my - 3} {mx},{my + 1} Q{mx + 4},{my + 4} {mx + 9},{my - 1}', st(line, 3.2))
    return ''


def head(doc, eyes='open', mo='closed', look=(0, 0), ears=(0, 0), brows=None):
    o = ear(doc, EAR_F, ang=ears[1])
    o += ear(doc, EAR_N, ang=ears[0])
    hd = ptsd(HEAD_PTS)
    tpl = f'<path d="{hd}" {{a}}/>'
    # cream chin / mouth patch, clipped inside the head
    mask = ell(158, 188, 40, 20, f'fill="{C["cream"]}"')
    o += doc.shaded(tpl, C['fur'], C['furSh'], C['line'], dx=-12, dy=-10, extra=mask, hi=hi_ell(112, 106, 16, 8, -35, .45))
    # fluffy cheek tufts on both sides
    o += path('M89,140 L76,146 L86,152 L77,160 L90,162 L84,170 L97,170', fl(C['fur'], C['line'], 3.4))
    o += path('M92,146 L96,166', st(C['fur'], 7))
    o += path('M214,140 L225,146 L217,152 L224,159 L212,161', fl(C['furSh'], C['line'], 3.2))
    o += path('M211,145 L209,158', st(C['furSh'], 6))
    # cheeks
    o += ell(108, 154, 12, 7.5, f'fill="{C["blush"]}" opacity=".85"')
    o += ell(204, 148, 7.5, 5, f'fill="{C["blush"]}" opacity=".85"')
    o += eye(*EYE_N, k=1.0, mode=eyes, look=look)
    o += eye(*EYE_F, k=0.88, mode=eyes, look=(look[0] * .8, look[1] * .8))
    if brows:
        for (cx, cy), lift, k in ((EYE_N, brows[0], 1.0), (EYE_F, brows[1], 0.88)):
            y = cy - 11.5 * k - 8 - lift
            o += path(f'M{f(cx - 7 * k)},{f(y + 3)} Q{f(cx)},{f(y - 3)} {f(cx + 7 * k)},{f(y + 3)}', st(C['line'], 3.2))
    o += mouth(mo) + nose(*NOSE)
    return o


def arm_d(L):
    """Chubby koala arm hanging down from the shoulder (0,0); a round paw (r 14) at the end, tip at y = L + 9."""
    return (f'M-13,-6 C-14,{f(L * .45)} -12,{f(L - 12)} -13,{f(L - 5)} A14,14 0 1 0 13,{f(L - 5)} '
            f'C12,{f(L - 12)} 14,{f(L * .45)} 13,-6 C7,-15 -7,-15 -13,-6 Z')


def arm(doc, sh, ang, L, palm=False, finger=False):
    """ang 0 = hanging down; > 0 swings the paw to the viewer's LEFT, < 0 to the RIGHT. palm = show the pads."""
    tf = f'translate({f(sh[0])},{f(sh[1])}) rotate({f(ang)})'
    o = ''
    if finger:
        o += f'<g transform="{tf}">' + rect(-6, L + 2, 12, 22, 6, fl(C['paw'], C['line'], 3.4)) + '</g>'
    tpl = f'<path d="{arm_d(L)}" transform="{tf}" {{a}}/>'
    pawc = f'<g transform="{tf}">' + ell(0, L + 1, 16, 13, f'fill="{C["paw"]}"') + '</g>'
    hi = f'<path d="M-6,0 C-8,{f(L * .35)} -8,{f(L * .6)} -7,{f(L - 10)}" transform="{tf}" {st("#FFFFFF", 3.6)} opacity=".35"/>'
    o += doc.shaded(tpl, C['fur'], C['furSh'], C['line'], dx=-5, dy=-4, hi=hi, extra=pawc)
    if palm:
        o += (f'<g transform="{tf}" fill="{C["pad"]}">' + ell(0, L + 3, 6.5, 5) + circ(-7.5, L - 5, 2.8)
              + circ(0, L - 8, 2.8) + circ(7.5, L - 5, 2.8) + '</g>')
    elif not finger:
        o += (f'<g transform="{tf}">' + path(f'M-5,{f(L + 8)} L-4.5,{f(L + 2)} M5,{f(L + 8)} L4.5,{f(L + 2)}',
                                              st(C['line'], 2.2) + ' opacity=".7"') + '</g>')
    return o


def paw_pt(sh, ang, L, tip=0):
    x, y = rot(0, L + tip, ang)
    return sh[0] + x, sh[1] + y


BODY_PTS = [(118, 186), (103, 210), (97, 240), (101, 267), (119, 285), (150, 290), (181, 285), (199, 267),
            (203, 240), (197, 210), (182, 186), (150, 180)]


def torso(doc):
    bd = ptsd(BODY_PTS)
    chest = ell(158, 244, 31, 38, f'fill="{C["cream"]}"')
    o = doc.shaded(f'<path d="{bd}" {{a}}/>', C['fur'], C['furSh'], C['line'], dx=-12, dy=-8, extra=chest,
                   hi=hi_ell(112, 228, 8, 15, 12, .4))
    # tummy fluff
    o += path('M146,226 l5,-6 l4,6 l5,-6 l4,6', st(C['creamSh'], 2.4))
    return o


def bandana(doc):
    """Teal-grey camp bandana: a triangle on the chest, knot + two tails at her left side."""
    tri = 'M114,186 Q152,203 194,184 Q184,208 160,230 Q140,208 114,186 Z'
    dots = ''.join(circ(x, y, 2.2, f'fill="{C["cream"]}" opacity=".75"')
                   for (x, y) in ((136, 200), (152, 204), (168, 201), (182, 196), (146, 214), (162, 214), (155, 224)))
    o = doc.shaded(f'<path d="{tri}" {{a}}/>', C['band'], C['bandDk'], C['bandDk'], dx=-5, dy=-5, w=3.6,
                   extra=dots + path('M120,190 Q152,206 190,188', st(C['bandLt'], 2.6) + ' opacity=".8"'))
    # knot + tails
    o += path('M110,194 L96,214 L106,214 Z', fl(C['band'], C['bandDk'], 3))
    o += path('M112,196 L104,220 L114,216 Z', fl(C['bandDk'], C['bandDk'], 2.6))
    o += circ(113, 191, 7, fl(C['band'], C['bandDk'], 3))
    return o


def feet(doc, tucked=False):
    o = ''
    spots = ((118, 280, 20, 12, -24), (184, 278, 22, 12.5, 20)) if tucked else \
        ((124, 282, 22, 11, 3), (180, 282, 25, 11.5, -2))
    for (cx, cy, rx, ry, a) in spots:
        o += doc.shaded(f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" transform="rotate({a} {cx} {cy})" {{a}}/>',
                        C['paw'], C['furSh'], C['line'], dx=-4, dy=-5)
        if tucked:
            o += (f'<g transform="rotate({a} {cx} {cy})" fill="{C["pad"]}">' + ell(cx, cy + 1, 7, 5)
                  + circ(cx - 11, cy - 3, 2.6) + circ(cx + 11, cy - 3, 2.6) + '</g>')
    if not tucked:
        for x in (196, 203):
            o += path(f'M{x},{276} Q{x + 3},{281} {x},{287}', st(C['line'], 2.2) + ' opacity=".7"')
    return o


def body(doc):
    return feet(doc) + torso(doc) + bandana(doc)


A_F = (SH_F, 20, 30, False, False)
A_N = (SH_N, -14, 30, False, False)
UP_N = ((188, 208), -140, 64, True, False)      # raised near paw beside the face
UP_F = ((112, 208), 140, 64, True, False)       # raised far paw
POSES = {
    #            eyes      mouth     far arm                              near arm                              tilt  ears       look     brows
    'idle':     ('open',  'closed', A_F,                                 A_N,                                  0,  (0, 0),    (0, 1),  None),
    'blink':    ('closed', 'closed', A_F,                                A_N,                                  0,  (0, 0),    (0, 1),  None),
    'talk':     ('open',  'talk',   (SH_F, 28, 30, False, False),        (SH_N, -24, 30, False, False),        0,  (0, 0),    (0, 1),  None),
    'happy':    ('wide',  'big',    (SH_F, 48, 31, False, False),        (SH_N, -58, 31, True, False),         0,  (-5, 5),   (0, 0),  None),
    'cheer':    ('happy', 'big',    UP_F,                                UP_N,                                 0,  (-8, 8),   (0, 0),  None),
    'think':    ('look',  'hmm',    A_F,                                 ((184, 214), -170, 26, False, False), 5,  (2, 7),    (4, -5), None),
    'oops':     ('wide',  'o',      ((112, 208), 150, 62, True, False),  A_N,                                  -6, (-12, 9),  (-2, 0), (6, 2)),
    'wave':     ('open',  'smile',  A_F,                                 ((188, 208), -150, 64, True, False),  0,  (0, 3),    (0, 1),  None),
    'point':    ('look',  'talk',   A_F,                                 ((190, 214), -100, 38, False, True),  0,  (0, 4),    (4, -3), None),
    'dig':      ('wide',  'big',    A_F,                                 ((190, 214), -124, 50, False, False), 0,  (-4, 6),   (3, -2), None),
    'full_wave': ('wide', 'smile',  UP_F,                                (SH_N, -52, 31, False, False),        0,  (0, 0),    (0, 0),  None),
}
BEHIND_HEAD = ('cheer', 'wave', 'oops', 'full_wave')


def pinecone(cx, cy, s, ang=0):
    """A small warm-brown pinecone, bottom centre (cx, cy), height s."""
    w = s * .62
    o = ''
    o += ell(cx, cy - s * .48, w / 2, s * .5, fl(CONE['fill'], CONE['line'], 3))
    for r in range(5):
        y = cy - s * (.14 + r * .18)
        k = math.sin(math.pi * (.15 + r * .17)) * .9
        for j in (-1, 0, 1):
            x = cx + j * w * .26 * k + (w * .12 if r % 2 else 0) * (1 if j == 0 else 0)
            o += path(f'M{f(x - w * .13)},{f(y - s * .04)} Q{f(x)},{f(y + s * .07)} {f(x + w * .13)},{f(y - s * .04)}',
                      st(CONE['tip'], 2.6))
    o += path(f'M{f(cx)},{f(cy - s * .98)} l{f(-s * .04)},{f(-s * .14)}', st(CONE['line'], 3.4))
    o += ell(cx - w * .18, cy - s * .7, w * .08, s * .1, 'fill="#FFFFFF" opacity=".35"')
    if ang:
        o = f'<g transform="rotate({ang} {f(cx)} {f(cy)})">{o}</g>'
    return o


def remote(cx, cy, ang=12):
    """A tiny wooden toy remote (bottom centre cx, cy) with a teal-grey button and a little antenna."""
    o = path(f'M{cx + 6},{cy - 30} L{cx + 12},{cy - 52}', st(WOOD['line'], 3.6))
    o += circ(cx + 12.5, cy - 54, 4.4, fl(WOOD['teal'], WOOD['tealDk'], 2.4))
    o += rect(cx - 13, cy - 34, 26, 36, 7, fl(WOOD['fill'], WOOD['line'], 3.4))
    o += path(f'M{cx - 8},{cy - 24} q4,3 2,9 M{cx + 4},{cy - 12} q3,4 0,10', st(WOOD['grain'], 1.8))
    o += circ(cx, cy - 22, 6, fl(WOOD['teal'], WOOD['tealDk'], 2.4))
    o += circ(cx - 2, cy - 24, 2, 'fill="#FFFFFF" opacity=".6"')
    return f'<g transform="rotate({ang} {cx} {cy})">{o}</g>'


def motion(cx, cy, r, col='#8FA9A9'):
    o = ''
    for k, op in ((1.0, .9), (1.4, .6)):
        rr = r * k
        o += path(f'M{f(cx + rr * .3)},{f(cy - rr)} A{f(rr)},{f(rr)} 0 0 1 {f(cx + rr)},{f(cy + rr * .2)}',
                  st(col, 3.6) + f' opacity="{op}"')
    return o


def lala(doc, pose):
    eyes, mo, aF, aN, tilt, ears, look, brows = POSES[pose]
    o = ''
    behind = pose in BEHIND_HEAD
    if behind and aF[1] > 90:
        o += arm(doc, *aF)
    if behind and aN[1] < -90:
        o += arm(doc, *aN)
    if not (behind and aF[1] > 90):
        o += arm(doc, *aF)
    o += body(doc)
    h = head(doc, eyes, mo, look, ears, brows)
    if tilt:
        h = f'<g transform="rotate({tilt} {NECK[0]} {NECK[1]})">{h}</g>'
    o += h
    if pose == 'dig':
        px, py = paw_pt(*aN[:3])
        o += remote(px + 2, py + 2)
        o += motion(px + 4, py - 34, 22)
    if not (behind and aN[1] < -90):
        o += arm(doc, *aN)
    if pose == 'full_wave':
        px, py = paw_pt(*aN[:3])
        o += pinecone(px + 4, py + 6, 44, 10)
        o += path(f'M{f(px - 8)},{f(py + 2)} q8,6 16,0', st(C['line'], 3))
    if pose == 'oops':
        o += path('M246,46 C246,32 268,32 268,46 C268,56 257,56 257,66', st(C['line'], 5))
        o += circ(257, 77, 3.6, f'fill="{C["line"]}"')
    if pose in ('wave',):
        px, py = paw_pt(*aN[:3])
        o += path(f'M{f(px + 22)},{f(py - 20)} q8,10 2,22 M{f(px + 30)},{f(py - 30)} q12,14 3,32', st(C['line'], 3) + ' opacity=".5"')
    if pose in ('cheer', 'happy'):
        for (x, y, s) in ((268, 104, 9), (26, 110, 8), (250, 34, 6)):
            o += sparkle(x, y, s)
    return o


# ======================================================================= JUMP (the hop)
def jump(doc):
    o = ''
    o += arm(doc, (112, 208), 150, 62, True)
    o += arm(doc, (188, 208), -150, 62, True)
    o += torso(doc) + bandana(doc)
    o += feet(doc, tucked=True)
    o += head(doc, 'happy', 'big', (0, 0), (-18, 16))
    # ear flap lines + hop arcs
    o += path('M40,70 q-10,8 -6,20 M50,52 q-14,8 -12,22', st(C['line'], 3) + ' opacity=".45"')
    o += path('M258,64 q10,8 6,20 M250,46 q14,8 12,22', st(C['line'], 3) + ' opacity=".45"')
    for (x, y) in ((96, 296), (204, 296)):
        o += path(f'M{x - 10},{y} q10,-6 20,0', st('#B8AE98', 3) + ' opacity=".7"')
    return o


# ======================================================================= DIVE = the RIDE pose (sitting on the digger roof)
def ride(doc):
    o = ''
    o += arm(doc, (112, 208), 142, 64, True)
    o += arm(doc, (188, 208), -142, 64, True)
    o += torso(doc)
    # both legs stick out forward (to the right) from the bottom, a little down: dangling over the roof edge
    for (hx, hy, a, L, near) in ((138, 252, -90, 36, False), (166, 270, -78, 32, True)):
        tf = f'translate({hx},{hy}) rotate({a})'
        d = f'M-15,0 A15,15 0 0 1 15,0 C16,{L * .5} 12,{L - 8} 13,{L} A14,14 0 1 1 -13,{L} C-12,{L - 8} -16,{L * .5} -15,0 Z'
        col = C['fur'] if near else C['furSh']
        o += doc.shaded(f'<path d="{d}" transform="{tf}" {{a}}/>', col, C['furSh'] if near else '#7B7E8A', C['line'],
                        dx=-4, dy=-4, extra=f'<g transform="{tf}">' + ell(0, L + 4, 16, 13, f'fill="{C["paw"]}"') + '</g>')
        o += (f'<g transform="{tf}" fill="{C["pad"]}">' + ell(0, L + 6, 6.5, 5) + circ(-7.5, L - 2, 2.6)
              + circ(0, L - 5, 2.6) + circ(7.5, L - 2, 2.6) + '</g>')
    o += bandana(doc)
    o += head(doc, 'wide', 'beep', (0, 0), (-8, 8))
    # "beep beep" sound arcs from the mouth
    o += path('M236,170 q8,8 0,18 M248,162 q14,14 0,32', st(C['bandDk'], 3.6) + ' opacity=".75"')
    for (x, y, s) in ((30, 120, 8), (272, 112, 7)):
        o += sparkle(x, y, s)
    return o


# ======================================================================= CHIPMUNK (160 x 140)
M = {'fur': '#B07A4C', 'sh': '#8E5E38', 'line': '#5E3E24', 'belly': '#F3E2C4', 'stripe': '#4E3320', 'eye': '#2A2220',
     'nose': '#3E2A22', 'blush': '#EDB0A0'}


def chipmunk(happy=False):
    d = Doc('m' if not happy else 'k')
    o = ''
    # burrow: sand ring with a dark hole (back part)
    o += ell(80, 121, 72, 15, fl(SAND['fill'], SAND['line'], 3.6))
    o += ell(80, 118, 42, 8.5, f'fill="{SAND["holeDk"]}"')
    o += ell(80, 116, 38, 4.5, f'fill="{SAND["hole"]}" opacity=".6"')
    # bushy tail curling up behind (right)
    tail = ptsd([(96, 112), (114, 98), (124, 74), (122, 50), (112, 36), (102, 40), (108, 56), (108, 78), (94, 100)])
    o += d.shaded(f'<path d="{tail}" {{a}}/>', M['fur'], M['sh'], M['line'], dx=-3, dy=-3, w=3.2,
                  extra=path('M104,96 C116,80 118,60 110,44', st(M['stripe'], 3) + ' opacity=".6"'))
    # body clipped to above the hole lip
    cid = d.clip(rect(0, 0, 160, 118) + ell(80, 118, 42, 8.5))
    bd = ptsd([(58, 122), (56, 90), (62, 64), (80, 56), (98, 64), (104, 90), (102, 122)])
    belly = ell(80, 98, 13, 26, f'fill="{M["belly"]}"')
    stripes = (path('M62,74 C60,88 60,104 62,118', st(M['stripe'], 2.4)) + path('M66,74 C64,88 64,104 66,118', st(M['belly'], 1.8))
               + path('M98,74 C100,88 100,104 98,118', st(M['stripe'], 2.4)) + path('M94,74 C96,88 96,104 94,118', st(M['belly'], 1.8)))
    o += f'<g clip-path="url(#{cid})">'
    o += d.shaded(f'<path d="{bd}" {{a}}/>', M['fur'], M['sh'], M['line'], dx=-5, dy=-4, w=3.4, extra=belly + stripes,
                  hi=hi_ell(66, 80, 3, 8, 6, .35))
    o += '</g>'
    # small round ears
    for x in (60, 100):
        o += circ(x, 22, 8, fl(M['fur'], M['line'], 2.8)) + circ(x, 23, 4, f'fill="{M["blush"]}"')
    # head with puffy cheek pouches
    hd = ptsd([(54, 38), (60, 22), (80, 15), (100, 22), (106, 38), (104, 50), (92, 60), (68, 60), (56, 50)])
    face = (path('M80,16 L80,28', st(M['stripe'], 3))  # crown stripe
            + ell(80, 50, 18, 11, f'fill="{M["belly"]}"'))
    o += d.shaded(f'<path d="{hd}" {{a}}/>', M['fur'], M['sh'], M['line'], dx=-4, dy=-4, w=3.4, extra=face,
                  hi=hi_ell(66, 26, 6, 3, -30, .45))
    # cheek pouches
    for x in (62, 98):
        o += ell(x, 48, 9, 8, fl(M['belly'], M['line'], 2.4))
    # face stripes: cream above, dark through the eye
    for x, s in ((70, -1), (90, 1)):
        o += path(f'M{x + s * 4},{27} Q{x + s * 10},{26} {x + s * 15},{30}', st(M['belly'], 2.6))
        o += path(f'M{x + s * 3},{35} L{x + s * 16},{37}', st(M['stripe'], 2.4))
        if happy:
            o += path(f'M{x - 5},{36} Q{x},{28} {x + 5},{36}', st(M['eye'], 3.4))
        else:
            o += circ(x, 34, 5, f'fill="{M["eye"]}"') + circ(x - 1.6, 32.2, 2, 'fill="#FFFFFF"') + circ(x + 1.8, 36.2, .9, 'fill="#FFFFFF"')
    o += ell(64, 46, 4.5, 2.6, f'fill="{M["blush"]}" opacity=".9"') + ell(96, 46, 4.5, 2.6, f'fill="{M["blush"]}" opacity=".9"')
    # nose + mouth + teeth
    o += path('M76,44 Q80,41 84,44 Q83,48 80,48 Q77,48 76,44 Z', f'fill="{M["nose"]}"')
    if happy:
        o += path('M73,51 Q80,60 87,51 Z', fl('#7A3A36', M['line'], 1.8)) + rect(78, 51, 4, 3.4, 1, 'fill="#FFFFFF"')
    else:
        o += path('M75,51 Q80,55 85,51', st(M['line'], 2)) + rect(78.2, 52.4, 3.6, 3.4, 1, 'fill="#FFFFFF" stroke="#5E3E24" stroke-width="1"')
    # paws
    if happy:
        o += path('M66,68 C64,76 70,82 75,86', st(M['line'], 9.4)) + path('M66,68 C64,76 70,82 75,86', st(M['fur'], 5.2))
        o += circ(75, 87, 3.6, fl(M['sh'], M['line'], 1.6))
        o += d.shaded('<path d="M96,74 C104,66 108,56 110,44 C114,40 120,42 118,48 C116,60 110,72 102,80 Z" {a}/>',
                      M['fur'], M['sh'], M['line'], dx=-1, dy=-1, w=2.8)
        o += path('M124,40 q6,4 6,10 M126,30 q8,0 12,6', st(M['line'], 2) + ' opacity=".55"')
        for (x, y, s) in ((140, 22, 6), (24, 46, 5)):
            o += sparkle(x, y, s)
    else:
        for sgn in (-1, 1):
            x0 = 80 + sgn * 14
            o += path(f'M{x0},68 C{x0 + sgn * 2},76 {80 + sgn * 9},82 {80 + sgn * 5},88', st(M['line'], 9.4))
            o += path(f'M{x0},68 C{x0 + sgn * 2},76 {80 + sgn * 9},82 {80 + sgn * 5},88', st(M['fur'], 5.2))
            o += circ(80 + sgn * 5, 89, 3.6, fl(M['sh'], M['line'], 1.6))
    # front lip of the burrow
    lip = 'M8,121 C10,134 150,134 152,121 C130,124 112,124 114,126 C100,130 60,130 46,126 C48,124 30,124 8,121 Z'
    o += path(lip, fl(SAND['fill'], SAND['line'], 3))
    o += path('M24,128 Q50,133 70,131', st(SAND['hi'], 2.6))
    for (x, y, r, c) in ((18, 112, 3.2, SAND['peb']), (142, 110, 2.8, SAND['peb']), (130, 130, 2.4, SAND['fill'])):
        o += circ(x, y, r, fl(c, SAND['line'], 1.6))
    return svg(160, 140, o, d.defs_str())


# ======================================================================= ROBIN (200 x 140)
T = {'back': '#8C7B6E', 'sh': '#6F6055', 'line': '#4E4238', 'breast': '#E3A07A', 'breastSh': '#C98462', 'belly': '#F4EADB',
     'beak': '#C9963E', 'beakLn': '#7E5A2A', 'eye': '#2A2426', 'edge': '#B5A698'}


def robin_wing(d, up, far):
    if up:
        pts = [(102, 64), (98, 42), (86, 22), (66, 8), (54, 10), (52, 20), (58, 36), (68, 50), (80, 62)]
    else:
        pts = [(104, 70), (98, 90), (88, 106), (72, 120), (58, 122), (56, 110), (64, 96), (74, 82), (84, 72)]
    if far:
        pts = [(x * .55 + 58, y * .8 + (8 if up else 14)) for (x, y) in pts]
    dd = ptsd(pts)
    feathers = ''
    if not far:
        fp = ([(60, 18, 74, 30), (66, 32, 80, 42), (74, 46, 88, 54)] if up else [(64, 112, 76, 100), (72, 98, 84, 88), (80, 84, 92, 76)])
        feathers = ''.join(path(f'M{x0},{y0} L{x1},{y1}', st(T['edge'], 2.4)) for (x0, y0, x1, y1) in fp)
    col = T['back'] if not far else T['sh']
    return d.shaded(f'<path d="{dd}" {{a}}/>', col, T['sh'] if not far else '#5C4F46', T['line'], dx=-2, dy=-2, w=3,
                    extra=feathers)


def robin(flap=False):
    d = Doc('d' if not flap else 'e')
    up = not flap
    o = robin_wing(d, up, True)
    # tail (left), slightly cocked up
    o += d.shaded('<path d="M60,74 L24,62 C20,70 22,80 26,86 L60,82 Z" {a}/>', T['back'], T['sh'], T['line'], dx=-2, dy=-2, w=3,
                  extra=path('M30,66 L56,76 M28,80 L56,80', st(T['sh'], 2)))
    # round body: brown-grey back, rusty-peach breast, cream belly
    bd = 'M52,78 C60,58 96,50 126,54 C148,58 158,70 154,84 C148,98 124,102 100,100 C78,98 58,92 52,78 Z'
    breast = (path('M118,56 C142,58 160,72 152,88 C146,98 126,100 110,98 C112,84 112,68 118,56 Z', f'fill="{T["breast"]}"')
              + path('M84,96 C100,100 120,100 132,97 C124,90 100,88 84,96 Z', f'fill="{T["belly"]}"'))
    o += d.shaded(f'<path d="{bd}" {{a}}/>', T['back'], T['sh'], T['line'], dx=-3, dy=-5, w=3.4, extra=breast)
    # head (brown-grey cap, peach face)
    o += d.shaded('<circle cx="146" cy="54" r="20" {a}/>', T['back'], T['sh'], T['line'], dx=-3, dy=-3, w=3.4,
                  extra=path('M138,62 C146,58 160,58 168,62 C166,74 150,78 140,72 Z', f'fill="{T["breast"]}"'),
                  hi=hi_ell(138, 42, 6, 3.5, -30, .45))
    o += path('M164,50 L178,56 L164,61 Z', fl(T['beak'], T['beakLn'], 2.2))
    o += circ(153, 50, 5, f'fill="{T["eye"]}"') + circ(151.4, 48.2, 1.9, 'fill="#FFFFFF"')
    o += path('M146,44 q7,-3 12,0', st(T['belly'], 2) + ' opacity=".8"')
    o += ell(152, 62, 4.6, 2.6, 'fill="#F3BFB2" opacity=".8"')
    o += path('M100,100 l-4,9 M108,100 l-3,9', st(T['beakLn'], 3))
    o += robin_wing(d, up, False)
    return svg(200, 140, o, d.defs_str())


# ======================================================================= ICON (512, full bleed)
def mug(cx, cy, s):
    """A red enamel camping mug, bottom centre (cx, cy), height s (answer red base/dark/light)."""
    r, dk, lt = '#E84A4A', '#A8282E', '#F7A0A0'
    w = s * .86
    o = ''
    o += path(f'M{f(cx + w * .42)},{f(cy - s * .78)} C{f(cx + w * .95)},{f(cy - s * .82)} {f(cx + w * .95)},{f(cy - s * .2)} '
              f'{f(cx + w * .42)},{f(cy - s * .26)}', st(dk, s * .2))
    o += path(f'M{f(cx + w * .42)},{f(cy - s * .78)} C{f(cx + w * .95)},{f(cy - s * .82)} {f(cx + w * .95)},{f(cy - s * .2)} '
              f'{f(cx + w * .42)},{f(cy - s * .26)}', st(r, s * .1))
    o += rect(cx - w / 2, cy - s * .92, w, s * .92, s * .1, fl(r, dk, 5))
    o += rect(cx + w * .16, cy - s * .86, w * .28, s * .8, s * .06, f'fill="{dk}" opacity=".35"')
    o += path(f'M{f(cx - w * .32)},{f(cy - s * .74)} L{f(cx - w * .32)},{f(cy - s * .2)}', st('#FFFFFF', s * .07) + ' opacity=".45"')
    for (x, y) in ((-.1, .5), (.12, .32), (-.22, .24), (.2, .62)):
        o += circ(cx + w * x, cy - s * y, s * .025, 'fill="#FFFFFF" opacity=".8"')
    o += ell(cx, cy - s * .92, w * .52, s * .09, fl(lt, dk, 4.4))
    o += ell(cx, cy - s * .91, w * .4, s * .05, f'fill="{dk}"')
    return o


def pine(x, y, h, col='#3F6B45', lt='#5F8A5A', line='#2E5034'):
    w = h * .5
    o = rect(x - h * .04, y - h * .12, h * .08, h * .14, 2, f'fill="#8A6143"')
    for i, k in enumerate((1.0, .78, .56)):
        ty = y - h * (.1 + i * .27)
        o += path(f'M{f(x - w * k / 2)},{f(ty)} L{f(x)},{f(ty - h * .42 * (k * .7 + .3))} L{f(x + w * k / 2)},{f(ty)} '
                  f'Q{f(x)},{f(ty + h * .05)} {f(x - w * k / 2)},{f(ty)} Z', fl(col, line, 3.4))
        o += path(f'M{f(x - w * k * .28)},{f(ty - h * .04)} L{f(x - w * k * .05)},{f(ty - h * .3 * (k * .7 + .3))}',
                  st(lt, 3.4) + ' opacity=".8"')
    return o


def wheel(cx, cy, r, back=False):
    o = circ(cx, cy, r, fl('#4A3326' if back else WOOD['wheel'], '#33231A', 5))
    o += circ(cx, cy, r * .82, f'fill="none" stroke="#6E5240" stroke-width="3" stroke-dasharray="6 7" opacity=".9"')
    o += circ(cx, cy, r * .42, fl(WOOD['hub'], WOOD['line'], 3.6))
    o += circ(cx - r * .1, cy - r * .1, r * .14, f'fill="{WOOD["teal"]}"')
    o += path(f'M{f(cx - r * .7)},{f(cy - r * .45)} A{f(r * .82)},{f(r * .82)} 0 0 1 {f(cx - r * .1)},{f(cy - r * .82)}',
              st('#FFFFFF', 3) + ' opacity=".3"')
    return o


def digger_icon(doc):
    """The wooden toy digger facing LEFT, its arm lifting the red mug high (for the icon)."""
    o = ''
    gy = 468
    o += ell(392, gy + 6, 112, 12, 'fill="#5A4A3A" opacity=".25"')
    o += wheel(352, gy - 30, 30, True) + wheel(446, gy - 30, 30, True)
    # body
    body = f'M300,{gy - 104} L486,{gy - 104} Q498,{gy - 104} 498,{gy - 92} L498,{gy - 48} Q498,{gy - 36} 486,{gy - 36} ' \
           f'L300,{gy - 36} Q288,{gy - 36} 288,{gy - 48} L288,{gy - 92} Q288,{gy - 104} 300,{gy - 104} Z'
    grain = ''.join(path(f'M{x},{gy - 96} q10,14 0,26 q-8,12 2,24', st(WOOD['grain'], 2.2) + ' opacity=".8"')
                    for x in (318, 360, 452))
    o += doc.shaded(f'<path d="{body}" {{a}}/>', WOOD['fill'], WOOD['sh'], WOOD['line'], dx=-10, dy=-8, w=5, extra=grain,
                    hi=path(f'M304,{gy - 92} L380,{gy - 92}', st('#FFFFFF', 5) + ' opacity=".4"'))
    o += rect(288, gy - 66, 210, 12, 4, fl(WOOD['teal'], WOOD['tealDk'], 3.6))
    o += circ(296, gy - 84, 9, fl('#FFF6D6', WOOD['line'], 3.4)) + circ(294, gy - 86, 3, 'fill="#FFFFFF"')
    # cab (right) with window, teal roof
    cab = f'M404,{gy - 104} L404,{gy - 172} Q404,{gy - 182} 414,{gy - 182} L478,{gy - 182} Q488,{gy - 182} 488,{gy - 172} L488,{gy - 104} Z'
    o += doc.shaded(f'<path d="{cab}" {{a}}/>', WOOD['fill'], WOOD['sh'], WOOD['line'], dx=-8, dy=-6, w=5,
                    extra=path(f'M470,{gy - 170} q8,16 0,30 q-6,12 2,26', st(WOOD['grain'], 2.2) + ' opacity=".8"'))
    o += rect(416, gy - 168, 48, 40, 9, fl(WOOD['glass'], WOOD['line'], 4))
    o += path(f'M424,{gy - 136} L446,{gy - 162}', st('#FFFFFF', 5) + ' opacity=".7"')
    o += rect(396, gy - 198, 102, 22, 11, fl(WOOD['teal'], WOOD['tealDk'], 4.4))
    o += path(f'M406,{gy - 192} L450,{gy - 192}', st('#9CC0BE', 4))
    # antenna + flag
    o += path(f'M486,{gy - 198} L486,{gy - 246}', st(WOOD['line'], 3.4))
    o += path(f'M486,{gy - 246} L508,{gy - 238} L486,{gy - 230} Z', fl('#C98E8E', '#9C6666', 2.6))
    # front wheels
    o += wheel(340, gy - 28, 34) + wheel(456, gy - 28, 34)
    # arm: boom from the cab top-left pivot up-left, stick down-left to the bucket
    pv, el, tp = (420, gy - 150), (380, 168), (306, 168)
    for (a, b, wd) in ((pv, el, 30), (el, tp, 24)):
        o += path(f'M{a[0]},{a[1]} L{b[0]},{b[1]}', st(WOOD['line'], wd + 9))
        o += path(f'M{a[0]},{a[1]} L{b[0]},{b[1]}', st(WOOD['fill'], wd))
        mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        o += path(f'M{f(a[0] + (b[0] - a[0]) * .3)},{f(a[1] + (b[1] - a[1]) * .3)} L{f(mx)},{f(my)}', st(WOOD['teal'], wd * .32))
    for (x, y) in (pv, el):
        o += circ(x, y, 10, fl(WOOD['teal'], WOOD['tealDk'], 3.4))
    # bucket (open upwards, carrying) with the mug
    o += mug(tp[0] - 4, tp[1] + 2, 92)
    bk = f'M{tp[0] - 54},{tp[1] - 18} Q{tp[0] - 56},{tp[1] + 36} {tp[0] - 4},{tp[1] + 40} Q{tp[0] + 46},{tp[1] + 38} {tp[0] + 50},{tp[1] - 18} ' \
         f'Q{tp[0] + 30},{tp[1] + 6} {tp[0]},{tp[1] + 6} Q{tp[0] - 30},{tp[1] + 6} {tp[0] - 54},{tp[1] - 18} Z'
    o += doc.shaded(f'<path d="{bk}" {{a}}/>', WOOD['fill'], WOOD['sh'], WOOD['line'], dx=-6, dy=-5, w=5)
    for i in range(4):
        x = tp[0] - 36 + i * 24
        o += path(f'M{x - 7},{tp[1] + 36} Q{x},{tp[1] + 54} {x + 7},{tp[1] + 36}', fl(WOOD['sh'], WOOD['line'], 3.6))
    o += circ(tp[0] + 40, tp[1] - 6, 9, fl(WOOD['teal'], WOOD['tealDk'], 3.4))
    return o


def icon():
    d = Doc('i')
    d.defs.append('<linearGradient id="isky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8FC3E6"/>'
                  '<stop offset=".55" stop-color="#F4D9BC"/><stop offset="1" stop-color="#F6C99A"/></linearGradient>')
    d.defs.append('<filter id="iglow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="14"/></filter>')
    o = rect(0, 0, 512, 512, 0, 'fill="url(#isky)"')
    o += circ(112, 92, 62, 'fill="#FFF1C8" opacity=".9" filter="url(#iglow)"')
    o += circ(112, 92, 34, 'fill="#FFE9B0"')
    # mountains with snowy caps
    o += path('M-10,330 L90,190 L150,250 L240,140 L340,262 L410,200 L530,320 L530,400 L-10,400 Z', fl('#8E9DB8', '#6C7A96', 4))
    o += path('M240,140 L214,172 L230,168 L242,180 L254,166 L268,174 Z', 'fill="#F4F4F8"')
    o += path('M90,190 L72,214 L86,210 L94,220 L104,208 L110,212 Z', 'fill="#F4F4F8"')
    o += path('M410,200 L392,222 L406,218 L414,226 L424,216 L430,220 Z', 'fill="#F4F4F8"')
    o += path('M-10,350 L60,290 L130,330 L200,286 L290,336 L380,292 L530,350 L530,420 L-10,420 Z', 'fill="#A9B6C9"')
    # lake band
    o += rect(-10, 356, 532, 40, 0, 'fill="#9CC6D8"')
    o += path('M40,372 l60,0 M200,382 l80,0 M360,370 l70,0', st('#E3F1F5', 4) + ' opacity=".8"')
    # pines
    for (x, y, h) in ((30, 410, 150), (476, 380, 110), (70, 420, 110), (506, 410, 130)):
        o += pine(x, y, h)
    # sandy shore
    shore = 'M-10,412 C80,396 200,400 280,410 C360,402 450,396 530,404 L530,530 L-10,530 Z'
    o += d.shaded(f'<path d="{shore}" {{a}}/>', SAND['fill'], SAND['sh'], SAND['line'], dx=-14, dy=-12, w=5,
                  hi=path('M30,420 C80,410 140,408 190,414', st(SAND['hi'], 7) + ' opacity=".9"'))
    for (x, y) in ((40, 486), (230, 494), (500, 480)):
        o += ell(x, y, 7, 4.5, fl(SAND['peb'], SAND['line'], 2))
    o += digger_icon(d)
    for (x, y, sz) in ((236, 92, 12), (372, 70, 14), (226, 196, 9)):
        o += sparkle(x, y, sz)
    # Lala cheering on the left
    n = Doc('j')
    K, X, Y = 1.1, 132, 502
    g = lala(n, 'cheer')
    d.defs.extend(n.defs)
    o += f'<g transform="translate({X},{Y}) scale({K}) translate(-150,-292)">{g}</g>'
    return svg(512, 512, o, d.defs_str())


def write_lala():
    for p in POSES:
        d = Doc('s')
        write(f'characters/lala_{p}.svg', svg(300, 300, lala(d, p), d.defs_str()))
    d = Doc('s')
    write('characters/lala_jump.svg', svg(300, 300, jump(d), d.defs_str()))
    d = Doc('s')
    write('characters/lala_dive.svg', svg(300, 300, ride(d), d.defs_str()))


def main():
    write_lala()
    write('characters/chipmunk.svg', chipmunk(False))
    write('characters/chipmunk_happy.svg', chipmunk(True))
    write('characters/robin.svg', robin(False))
    write('characters/robin_flap.svg', robin(True))
    write('icon.svg', icon())
    print('lala art written to', OUT)


if __name__ == '__main__':
    main()
