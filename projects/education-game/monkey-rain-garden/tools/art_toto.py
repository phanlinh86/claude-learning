#!/usr/bin/env python3
"""Character art generator for Toto's Rainy Garden Puzzle (character artist A). 100 % original vector art.

Writes (relative to game/assets/default/):
  characters/toto_{idle,blink,talk,happy,cheer,think,oops,wave,point,ooh}.svg + toto_full_wave.svg
        0 0 300 300, FEET ANCHOR (150,292). Toto = a small round chubby garden monkey sitting on the lawn, 3/4 view facing
        RIGHT (towards the board), eyes on the viewer: warm brown fur, a big heart-shaped peach face, big round ears with
        peach inside, a curly tail and a little cream bucket rain hat with a tiny brown leaf. Body, legs and feet are
        identical in every frame; only the face, the arms, the tail curl, the head tilt and the hat lift change.
        docs/art/toto_hand.json gives per frame the active hand point, the mouth, the hat top, the near eye and where the
        leaf umbrella goes.
  characters/leaf_umbrella.svg              0 0 240 200, a sage taro leaf held by its stem, stem bottom anchor (120,196)
  characters/snail.svg, snail_flap.svg      0 0 160 140, bottom anchor (80,136), facing right; flap = tucked into the
                                            shell with only the eyes peeking out (the shell is in the same place)
  icon.svg                                  0 0 512 512, full bleed, opaque, no text

Usage: python3 tools/art_toto.py [outDir]
Style (docs/DESIGN.md §0.1 + §3): flat cartoon, ~4 px outline (at 256) in a darker tone (never black), one-step cel
shade (lower right) + one soft highlight (upper left); no <text>/fonts/scripts/external refs, no filters.
Deterministic: re-running gives byte-identical files.
"""
import json
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'game', 'assets', 'default')
HAND_JSON = os.path.join(ROOT, 'docs', 'art', 'toto_hand.json')
LW = 4.6  # outline width at viewBox 300 (= 4 px at 256)

P = {  # Toto palette (DESIGN.md 0.1) — never an answer colour
    'fur': '#9A6B4B', 'sh': '#7E5539', 'line': '#5A3A26', 'furHi': '#B4876A',
    'face': '#F2D2B3', 'faceSh': '#E0B794', 'faceLt': '#F8E3CD', 'faceLine': '#B98A66',
    'pupil': '#2F2A3A', 'white': '#FFFFFF', 'cheek': '#F4B0A3',
    'mouth': '#7C3B33', 'tongue': '#F28F86', 'nostril': '#7A4E36',
    'hat': '#F4ECD8', 'hatSh': '#E2D5B5', 'hatLine': '#B9A27A', 'hatBand': '#E9DDBF',
    'leaf': '#9C6B45', 'leafLine': '#6A4528', 'leafVein': '#C79A70',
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

    def shaded(self, tpl, base, shade, line, dx=-10, dy=-9, w=LW, hi=None):
        """One-step cel shade: shape in shade colour, base colour shifted up-left inside it, outline on top.
        tpl is an element string with '{a}' where the attributes go."""
        cid = self.clip(tpl.format(a=''))
        out = tpl.format(a=f'fill="{shade}"')
        out += (f'<g clip-path="url(#{cid})"><g transform="translate({f(dx)},{f(dy)})">'
                f'{tpl.format(a=f"fill=\"{base}\"")}</g>')
        if hi:
            out += hi
        out += '</g>'
        out += tpl.format(a=f'fill="none" stroke="{line}" stroke-width="{f(w)}" stroke-linejoin="round"')
        return out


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


def flower_piece(doc, cx, cy, s, ang=0, tabs=(1, 1, -1, 1)):
    """A neutral cream puzzle piece with a little painted flower (title / held piece)."""
    dd = piece_d(cx, cy, s, tabs, ang)
    k = s / 60
    fx, fy = rot(-2 * k, 2 * k, ang)
    fx, fy = cx + fx, cy + fy
    fo = f'<g transform="translate({f(fx)},{f(fy)}) rotate({f(ang)}) scale({f(k)})">'
    fo += path('M0,6 Q-2,16 1,24', st('#7AA678', 3.4))
    fo += path('M0,18 Q-12,12 -14,20 Q-6,24 0,20 Z', fl('#9CC59A', '#7AA678', 1.6))
    for i in range(5):
        px, py = rot(0, -8, i * 72)
        fo += circ(px, py - 2, 6.4, 'fill="#F4A98E"')
    fo += circ(0, -2, 5, fl('#F6D98B', '#D9B36A', 1.6))
    fo += '</g>'
    hi = path(piece_d(cx - 3 * k, cy - 3 * k, s * 0.86, tabs, ang), 'fill="#FFFFFF" opacity=".35"')
    return doc.shaded(f'<path d="{dd}" {{a}}/>', P['paper'], P['paperSh'], P['paperLine'], dx=-4, dy=-4, w=3.6, hi=hi + fo)


# ======================================================================= TOTO
HEAD = (150, 128, 72, 63)           # x 78-222, y 65-191
NECK = (150, 194)                   # tilt pivot
EYE_N = (134, 124, 16.5)            # near eye (viewer's left)
EYE_F = (188, 121, 13.5)            # far eye
NOSE = (172, 147)
MOUTH = (172, 164)
SH_N = (118, 210)                   # near shoulder
SH_F = (190, 208)                   # far shoulder
HAT_TOP = 28
HAT_RAISE = 8


def limb(pts, w, far=False):
    """A chunky rounded fur arm along a quadratic (shoulder, elbow-control, hand)."""
    (x0, y0), (cx, cy), (x1, y1) = pts
    d = f'M{f(x0)},{f(y0)} Q{f(cx)},{f(cy)} {f(x1)},{f(y1)}'
    base = P['sh'] if far else P['fur']
    o = path(d, st(P['line'], w + 2 * LW)) + path(d, st(base, w))
    if not far:  # a soft highlight on the upper-left side
        o += path(d, st(P['furHi'], w * 0.28) + f' opacity=".55" transform="translate({f(-w * 0.22)},{f(-w * 0.18)})"')
    return o


def hand(x, y, kind='fist', ang=0, far=False):
    """Peach monkey hand at (x,y). kind: fist (resting), open (palm with 3 finger bumps), point (index finger out),
    chin (fingers curled, for think). ang turns the fingers (0 = fingers point up)."""
    fill = P['faceSh'] if far else P['face']
    tf = f'translate({f(x)},{f(y)}) rotate({f(ang)})'
    o = f'<g transform="{tf}">'
    if kind == 'open':
        d = ('M-11,4 C-14,-4 -12,-12 -9,-15 C-7,-19 -3,-19 -2,-15 C-1,-21 4,-21 5,-15 C7,-19 12,-18 12,-12 '
             'C16,-10 17,-2 13,6 C9,13 -7,13 -11,4 Z')
        o += path(d, fl(fill, P['line'], 3.6))
        o += path('M-4,-8 L-4,-3 M3,-8 L3,-3', st(P['faceLine'], 2))
    elif kind == 'point':
        o += path('M-3,-8 C-4,-20 -3,-27 1,-27 C5,-27 6,-20 5,-8 Z', fl(fill, P['line'], 3.4))
        o += ell(0, 0, 11, 10.5, fl(fill, P['line'], 3.6))
        o += path('M-7,-3 Q0,1 7,-3', st(P['faceLine'], 2))
    else:
        o += ell(0, 0, 11.5, 10.5, fl(fill, P['line'], 3.6))
        o += path('M-6,-6 Q-1,-3 -2,3 M2,-7 Q7,-4 6,2', st(P['faceLine'], 2))
    return o + '</g>'


def tail(doc, kind='rest'):
    """Curly tail behind the body: rest = a curl down on the lawn at the back, up = curled high (ooh / cheer / title)."""
    if kind == 'up':
        d = 'M108,254 C78,252 48,234 44,206 C40,180 60,166 74,174 C86,182 80,198 68,196 C60,195 58,188 62,184'
    else:
        d = 'M108,262 C80,272 52,262 46,238 C40,214 58,198 74,204 C88,210 88,228 76,230 C68,231 64,224 68,219'
    o = path(d, st(P['line'], 13 + 2 * LW)) + path(d, st(P['fur'], 13))
    o += path(d, st(P['furHi'], 3.4) + ' opacity=".5" transform="translate(-2,-2.5)"')
    return o


def body(doc):
    # sitting pear body
    tpl = '<path d="M104,212 C92,244 96,280 122,290 C140,295 164,295 182,290 C208,280 210,244 198,212 C188,186 114,186 104,212 Z" {a}/>'
    hi = ell(114, 226, 9, 18, 'fill="#FFFFFF" opacity=".22" transform="rotate(16 114 226)"')
    o = doc.shaded(tpl, P['fur'], P['sh'], P['line'], dx=-9, dy=-6, hi=hi)
    # peach tummy (heart-ish, matches the face)
    o += ell(158, 244, 32, 36, f'fill="{P["face"]}" stroke="{P["faceSh"]}" stroke-width="2.4"')
    o += ell(146, 230, 7, 10, 'fill="#FFFFFF" opacity=".35" transform="rotate(-20 146 230)"')
    # knees (sitting, legs forward) + peach feet
    for (kx, ky, kr, far) in ((192, 264, 17, True), (112, 264, 21, False)):
        o += doc.shaded(f'<circle cx="{kx}" cy="{ky}" r="{kr}" {{a}}/>', P['sh'] if far else P['fur'],
                        '#6A4630' if far else P['sh'], P['line'], dx=-4, dy=-4)
    for (fx, fy, rx, ry, far) in ((198, 284, 19, 9, True), (124, 283, 24, 10, False)):
        tpl = f'<ellipse cx="{fx}" cy="{fy}" rx="{rx}" ry="{ry}" {{a}}/>'
        o += doc.shaded(tpl, P['faceSh'] if far else P['face'], '#CFA27D' if far else P['faceSh'], P['line'], dx=-3, dy=-3, w=3.8)
        for t in (-0.25, 0.15):  # little toe lines
            x = fx + rx * 0.62
            o += path(f'M{f(x + t * 10)},{f(fy - ry * 0.55)} L{f(x + t * 10 + 2)},{f(fy - ry * 0.1)}', st(P['faceLine'], 2))
    return o


def ear(doc, cx, cy, r, far=False):
    tpl = f'<circle cx="{cx}" cy="{cy}" r="{r}" {{a}}/>'
    o = doc.shaded(tpl, P['sh'] if far else P['fur'], '#6A4630' if far else P['sh'], P['line'], dx=-4, dy=-4)
    ix = cx + (3 if far else 2)
    o += ell(ix, cy + 1, r * 0.6, r * 0.66, f'fill="{P["faceSh"] if far else P["face"]}"')
    if not far:
        o += ell(ix + 2, cy + 4, r * 0.32, r * 0.36, f'fill="{P["faceSh"]}"')
    return o


FACE_D = ('M162,108 C150,84 110,82 101,112 C94,138 118,166 148,182 Q162,190 176,182 '
          'C200,168 220,140 214,114 C208,88 174,86 162,108 Z')


def eye(cx, cy, r, mode='open', look=(1, 1.5)):
    o = ''
    if mode in ('open', 'wide', 'look'):
        rr = r * (1.08 if mode == 'wide' else 1)
        o += ell(cx, cy, rr * 0.86, rr, fl(P['white'], P['line'], 3))
        px, py = cx + look[0], cy + look[1]
        pr = r * (0.66 if mode == 'wide' else 0.7)
        o += ell(px, py, pr * 0.9, pr, f'fill="{P["pupil"]}"')
        o += circ(px - pr * 0.34, py - pr * 0.42, pr * 0.42, 'fill="#FFFFFF"')
        o += circ(px + pr * 0.42, py + pr * 0.42, pr * 0.17, 'fill="#FFFFFF"')
    elif mode == 'closed':
        o += path(f'M{f(cx - r * 0.8)},{f(cy)} Q{f(cx)},{f(cy + r * 0.65)} {f(cx + r * 0.8)},{f(cy)}', st(P['pupil'], 4.6))
    elif mode == 'happy':
        o += path(f'M{f(cx - r * 0.8)},{f(cy + r * 0.32)} Q{f(cx)},{f(cy - r * 0.9)} {f(cx + r * 0.8)},{f(cy + r * 0.32)}',
                  st(P['pupil'], 5.2))
    return o


def mouth(mode):
    mx, my = MOUTH
    ln = P['line']
    if mode == 'closed':   # soft smile
        return path(f'M{mx - 12},{my - 3} Q{mx},{my + 8} {mx + 11},{my - 4}', st(ln, 3.6))
    if mode == 'talk':
        o = path(f'M{mx - 11},{my - 4} Q{mx},{my - 1} {mx + 11},{my - 5} Q{mx + 10},{my + 12} {mx},{my + 12} '
                 f'Q{mx - 10},{my + 12} {mx - 11},{my - 4} Z', fl(P['mouth'], ln, 3))
        return o + ell(mx, my + 7, 6, 3.4, f'fill="{P["tongue"]}"')
    if mode in ('smile', 'big'):
        k = {'smile': 0.9, 'big': 1.1}[mode]
        w, h = 14 * k, 15 * k
        o = path(f'M{f(mx - w)},{f(my - 5)} Q{mx},{f(my)} {f(mx + w)},{f(my - 7)} '
                 f'Q{f(mx + w * 0.9)},{f(my + h)} {mx},{f(my + h)} Q{f(mx - w * 0.9)},{f(my + h)} {f(mx - w)},{f(my - 5)} Z',
                 fl(P['mouth'], ln, 3))
        return o + ell(mx, my + h - 5 * k, 7.5 * k, 4.2 * k, f'fill="{P["tongue"]}"')
    if mode == 'ooh':   # round "ooh" mouth, pushed forward
        return ell(mx + 1, my + 3, 8.5, 10.5, fl(P['mouth'], ln, 3.2)) + ell(mx + 1, my + 8, 4.6, 3, f'fill="{P["tongue"]}"')
    if mode == 'o':
        return ell(mx, my + 1, 5, 6, fl(P['mouth'], ln, 3))
    if mode == 'hmm':
        return path(f'M{mx - 11},{my} Q{mx - 5},{my - 5} {mx},{my - 1} Q{mx + 5},{my + 3} {mx + 10},{my - 3}', st(ln, 3.6))
    return ''


def hat(doc, lift=0, ang=-5):
    """Cream bucket rain hat with stitched brim and a tiny brown leaf."""
    crown = 'M110,84 C108,56 126,38 154,38 C182,38 198,54 196,80 Z'
    brim = ('M86,90 C108,70 196,62 222,78 C230,84 228,94 218,96 C190,84 118,88 96,102 C86,104 82,96 86,90 Z')
    o = doc.shaded(f'<path d="{crown}" {{a}}/>', P['hat'], P['hatSh'], P['hatLine'], dx=-8, dy=-3, w=4,
                   hi=path('M124,58 C132,48 142,44 152,43', st('#FFFFFF', 4) + ' opacity=".8"'))
    # band
    o += path('M111,74 C140,64 172,62 196,68 L196,78 C170,72 140,74 111,84 Z', f'fill="{P["hatBand"]}" stroke="{P["hatLine"]}" stroke-width="2"')
    # tiny brown leaf tucked in the band
    o += path('M186,70 Q190,60 196,56', st(P['leafLine'], 2.4))
    o += path('M192,60 C194,46 206,38 218,40 C218,54 206,62 192,60 Z', fl(P['leaf'], P['leafLine'], 2.6))
    o += path('M194,58 Q204,50 214,43', st(P['leafVein'], 1.8))
    o += doc.shaded(f'<path d="{brim}" {{a}}/>', P['hat'], P['hatSh'], P['hatLine'], dx=0, dy=-4, w=4)
    o += path('M96,94 C122,80 190,74 216,86', st(P['hatLine'], 1.8) + ' stroke-dasharray="4 5" opacity=".8"')
    return f'<g transform="translate(0,{f(-lift - HAT_RAISE)}) rotate({f(ang)} 154 84)">{o}</g>'


def head(doc, eyes='open', mo='closed', brows=None, look=(1, 1.5), hat_lift=0, hat_ang=-5):
    hx, hy, hrx, hry = HEAD
    o = ear(doc, 220, 124, 20, far=True)
    tpl = f'<ellipse cx="{hx}" cy="{hy}" rx="{hrx}" ry="{hry}" {{a}}/>'
    hi = ell(104, 102, 12, 20, 'fill="#FFFFFF" opacity=".22" transform="rotate(28 104 102)"')
    o += doc.shaded(tpl, P['fur'], P['sh'], P['line'], dx=-10, dy=-8, hi=hi)
    o += ear(doc, 80, 132, 25)
    # heart-shaped peach face, one cel step + lighter muzzle
    o += doc.shaded(f'<path d="{FACE_D}" {{a}}/>', P['face'], P['faceSh'], P['faceLine'], dx=-6, dy=-5, w=2.6)
    o += ell(170, 160, 30, 20, f'fill="{P["faceLt"]}"')
    # cheeks
    o += ell(114, 152, 12, 7.5, f'fill="{P["cheek"]}" opacity=".9"')
    o += ell(204, 148, 7.5, 5.5, f'fill="{P["cheek"]}" opacity=".85"')
    # nostrils
    nx, ny = NOSE
    o += ell(nx - 5, ny, 2.8, 2, f'fill="{P["nostril"]}"') + ell(nx + 5, ny - 1, 2.6, 1.9, f'fill="{P["nostril"]}"')
    o += mouth(mo)
    o += eye(*EYE_N, mode=eyes, look=look)
    o += eye(*EYE_F, mode=eyes, look=(look[0] * 0.8, look[1] * 0.8))
    if brows:
        for (cx, cy, r), lift in zip((EYE_N, EYE_F), brows):
            y = cy - r - 6 - lift
            o += path(f'M{f(cx - 8)},{f(y + 3)} Q{f(cx)},{f(y - 3)} {f(cx + 8)},{f(y + 3)}', st(P['faceLine'], 3.4))
    o += hat(doc, hat_lift, hat_ang)
    return o


# arms: (shoulder, elbow control, hand point, hand kind, hand angle)
REST_N = (SH_N, (106, 246), (134, 246), 'fist', 0)
REST_F = (SH_F, (206, 240), (180, 246), 'fist', 0)
POSES = {
    #             eyes      mouth     near arm  far arm                                          tilt brows    look       hat(lift, ang) tail
    'idle':      ('open',   'closed', REST_N, REST_F,                                             0, None,     (1, 1.5),  (0, -5),  'rest'),
    'blink':     ('closed', 'closed', REST_N, REST_F,                                             0, None,     (1, 1.5),  (0, -5),  'rest'),
    'talk':      ('open',   'talk',   REST_N, REST_F,                                             0, None,     (1, 1.5),  (0, -5),  'rest'),
    'happy':     ('wide',   'big',    REST_N, REST_F,                                             0, None,     (1, 1),    (2, -5),  'rest'),
    'cheer':     ('happy',  'big',    (SH_N, (72, 208), (44, 152), 'open', -24), (SH_F, (222, 192), (226, 146), 'open', 14),
                  0, None, (0, 0), (14, -12), 'rest'),
    'think':     ('look',   'hmm',    REST_N, (SH_F, (224, 214), (198, 188), 'fist', -30),        7, (0, 6),   (4, -5),   (0, -5),  'rest'),
    'oops':      ('wide',   'o',      REST_N, REST_F,                                            -6, (8, 0),   (1, 1),    (0, -2),  'rest'),
    'wave':      ('open',   'smile',  REST_N, (SH_F, (228, 196), (238, 140), 'open', 18),         0, None,     (1, 1.5),  (0, -5),  'rest'),
    'point':     ('look',   'talk',   REST_N, (SH_F, (220, 196), (250, 162), 'point', 52),        0, (4, 4),   (4, -3),   (0, -5),  'rest'),
    'ooh':       ('happy',  'ooh',    (SH_N, (96, 216), (90, 176), 'open', -16), (SH_F, (228, 206), (236, 168), 'open', 24),
                  0, None, (0, 0), (6, -9), 'up'),
    'full_wave': ('wide',   'smile',  (SH_N, (104, 246), (132, 240), 'fist', 0), (SH_F, (228, 196), (238, 140), 'open', 18),
                  0, None, (1, 1.5), (0, -5), 'up'),
}
RAISED_F = ('cheer', 'think', 'wave', 'point', 'ooh', 'full_wave', 'icon')   # far arm drawn in front of the body
ACTIVE_FAR = ('cheer', 'think', 'wave', 'point', 'full_wave', 'icon')       # the far hand is the "active" one


def arm(doc, spec, far):
    sh, el, hd, kind, ang = spec
    return limb((sh, el, hd), 15 if far else 17, far) + hand(hd[0], hd[1], kind, ang, far=False)


def toto(doc, pose, hold=None):
    """hold(doc, hand_point) -> svg drawn just before the active hand's arm (a held puzzle piece)."""
    eyes, mo, aN, aF, tilt, brows, look, (hl, ha), tk = POSES[pose]
    o = tail(doc, tk)
    if pose not in RAISED_F:
        o += limb((aF[0], aF[1], aF[2]), 15, True)
    o += body(doc)
    hd = head(doc, eyes, mo, brows, look, hl, ha)
    if tilt:
        hd = f'<g transform="rotate({tilt} {NECK[0]} {NECK[1]})">{hd}</g>'
    o += hd
    if pose not in RAISED_F:
        o += hand(aF[2][0], aF[2][1], aF[3], aF[4], far=True)
    active = aF[2] if pose in ACTIVE_FAR else aN[2]
    if pose == 'full_wave':   # a cream puzzle piece with a painted flower held on the tummy by the near hand
        o += flower_piece(doc, 156, 232, 62, -8)
    o += arm(doc, aN, far=False)
    if hold:
        o += hold(doc, aF[2])
    if pose in RAISED_F:
        o += arm(doc, aF, far=True)
    ln = f'{st(P["line"], 3.6)} opacity=".7"'
    if pose in ('wave', 'full_wave'):     # motion lines beside the waving hand
        x, y = aF[2]
        o += path(f'M{f(x + 18)},{f(y - 20)} Q{f(x + 27)},{f(y - 6)} {f(x + 24)},{f(y + 8)} '
                  f'M{f(x - 16)},{f(y - 26)} Q{f(x - 2)},{f(y - 38)} {f(x + 12)},{f(y - 32)}', ln)
    if pose == 'ooh':                    # happy call lines out of the mouth
        mx, my = MOUTH
        for (dx, dy, ex, ey) in ((16, -6, 34, -16), (18, 4, 38, 6), (14, 14, 30, 26)):
            o += path(f'M{mx + dx},{my + dy} L{mx + ex},{my + ey}', st(P['line'], 4) + ' opacity=".7"')
    if pose == 'cheer':
        for (x, y, s) in ((40, 112, 9), (268, 100, 9), (34, 70, 6), (276, 60, 6)):
            o += star4(x, y, s, w=1.8)
    if pose == 'oops':
        o += path('M246,48 Q246,34 258,34 Q270,34 268,46 Q266,54 258,56 L258,64', st(P['line'], 4.4) + ' opacity=".8"')
        o += circ(258, 76, 3, f'fill="{P["line"]}" opacity=".8"')
    if pose == 'think':
        for (x, y, r) in ((238, 90, 3.4), (250, 72, 5), (266, 52, 7)):
            o += circ(x, y, r, f'fill="none" stroke="{P["line"]}" stroke-width="2.6" opacity=".75"')
    if pose == 'point':                   # a tiny spark at the fingertip
        x, y = aF[2]
        o += star4(x + 26, y - 20, 7, w=1.6)
    return o, active


# leaf umbrella placement (same for every frame; drawn BEHIND Toto so the body hides the stem bottom and the near hand
# seems to hold it): umbrella stem bottom → Toto point (x, y), umbrella scale (Toto px per umbrella px), rotation (deg)
UMBRELLA = {'x': 130, 'y': 240, 'scale': 1.25, 'rot': 8, 'behind': True}


def hand_table(hands):
    out = {}
    for pose, p in POSES.items():
        hl = p[7][0]
        out[pose] = {'paw': [round(hands[pose][0]), round(hands[pose][1])], 'mouth': list(MOUTH),
                     'hatTop': HAT_TOP - hl + (2 if p[4] else 0), 'eye': [EYE_N[0], EYE_N[1]],
                     'umbrella': UMBRELLA}
    return out


def write_toto():
    hands = {}
    for pose in POSES:
        d = Doc('p')
        b, hp = toto(d, pose)
        hands[pose] = hp
        write(f'characters/toto_{pose}.svg', svg(300, 300, b, ''.join(d.defs)))
    tbl = hand_table(hands)
    os.makedirs(os.path.dirname(HAND_JSON), exist_ok=True)
    with open(HAND_JSON, 'w') as fh:
        json.dump({'_about': ('Toto per frame, in the 0 0 300 300 viewBox (feet anchor 150,292). paw = the active hand '
                              '(point / wave / cheer / think / full_wave: the raised far hand, else the near hand on the '
                              'tummy); mouth = mouth centre (ooh lines start here); hatTop = y of the bucket hat top '
                              '(speech-bubble tail / stars over the head); eye = near eye centre; umbrella = where '
                              'characters/leaf_umbrella.svg goes in the rain mood: its stem bottom (120,196) at (x,y), '
                              'scaled by scale, rotated rot deg about the stem bottom, drawn behind Toto; bbox = measured '
                              'opaque box (added by tools/toto_sheet.js).'),
                   **tbl}, fh, indent=1)
        fh.write('\n')
    return tbl


# ======================================================================= LEAF UMBRELLA
def leaf_umbrella():
    d = Doc('u')
    sage, sageSh, sageLn, sageHi = '#9CC59A', '#7AA678', '#567E55', '#C3DEBE'
    stem = 'M120,196 C122,170 116,130 120,96'
    o = path(stem, st(sageLn, 10 + 2 * 3.4)) + path(stem, st(sageSh, 10)) + path(stem, st(sageHi, 2.6) + ' opacity=".6" transform="translate(-2,0)"')
    blade = ('M10,104 C14,52 62,12 120,12 C178,12 226,52 230,104 '
             'Q214,90 196,100 Q176,82 152,94 Q136,84 120,94 Q104,84 88,94 Q64,82 44,100 Q26,90 10,104 Z')
    hi = path('M40,74 C54,48 82,30 112,24', st('#FFFFFF', 6) + ' opacity=".35"')
    veins = ''
    for (x, y) in ((24, 96), (60, 54), (120, 18), (180, 54), (216, 96), (88, 30), (152, 30)):
        veins += path(f'M120,94 Q{f((120 + x) / 2)},{f((94 + y) / 2 - 6)} {x},{y}', st(sageHi, 2.6) + ' opacity=".75"')
    o += d.shaded(f'<path d="{blade}" {{a}}/>', sage, sageSh, sageLn, dx=-14, dy=-6, w=4, hi=veins + hi)
    # the little tip at the top where the stem pokes through
    o += circ(120, 94, 4, fl(sageSh, sageLn, 2.4))
    # a few rain drops resting on the leaf
    for (x, y, r) in ((70, 48, 4), (164, 40, 3.4), (190, 70, 3)):
        o += ell(x, y, r, r * 1.2, 'fill="#FFFFFF" opacity=".6"')
    return svg(240, 200, o, ''.join(d.defs))


# ======================================================================= SNAIL
SN = {'shell': '#D9CBE6', 'shellSh': '#B9A6CC', 'shellLn': '#7E6A94', 'shellHi': '#EEE6F5',
      'body': '#EADBC2', 'bodySh': '#D5C2A2', 'bodyLn': '#A88E6A', 'cheek': '#F2B4A8', 'mouth': '#8A5A4A'}
SHELL_C = (66, 78, 42)


def snail(flap=False):
    d = Doc('g')
    o = ''
    cx, cy, r = SHELL_C
    if not flap:
        # foot: long soft body creeping right, head rising at the front
        foot = ('M18,128 C18,118 40,116 70,116 L110,116 C114,98 112,80 120,70 C128,60 146,62 150,76 '
                'C154,92 150,112 144,124 C140,132 128,134 112,134 L30,134 C22,134 18,132 18,128 Z')
        stalk_hi = ''
        for (x0, y0, x1, y1) in ((126, 68, 118, 32), (140, 68, 146, 36)):
            dd = f'M{x0},{y0} Q{(x0 + x1) / 2 - 2},{(y0 + y1) / 2} {x1},{y1}'
            o += path(dd, st(SN['bodyLn'], 7 + 2 * 3.2)) + path(dd, st(SN['body'], 7))
            stalk_hi += ''
        o += d.shaded(f'<path d="{foot}" {{a}}/>', SN['body'], SN['bodySh'], SN['bodyLn'], dx=-4, dy=-5, w=3.6,
                      hi=ell(126, 80, 4, 8, 'fill="#FFFFFF" opacity=".45"'))
        # face
        o += path('M128,98 Q137,106 146,97', st(SN['mouth'], 3))
        o += ell(124, 94, 5.5, 3.6, f'fill="{SN["cheek"]}" opacity=".9"') + ell(150, 92, 3.6, 3, f'fill="{SN["cheek"]}" opacity=".8"')
        eyes = ((118, 30, 9), (146, 34, 8))
    else:
        # tucked in: only a little lip of foot under the shell + the dark opening with peeking eyes
        o += path('M34,134 C30,126 40,120 66,120 C92,120 104,126 100,134 Z', fl(SN['body'], SN['bodyLn'], 3.2))
        eyes = ()
    # shell
    tpl = f'<circle cx="{cx}" cy="{cy}" r="{r}" {{a}}/>'
    sp = []
    for i in range(0, 61):
        t = i / 60
        a = math.radians(-90 + t * 560)
        rr = r * (0.78 - 0.66 * t)
        sp.append((cx + 4 * t + rr * math.cos(a), cy + 2 * t + rr * math.sin(a)))
    spiral = 'M' + ' L'.join(f'{f(x)},{f(y)}' for x, y in sp)
    hi = ell(48, 56, 12, 7, 'fill="#FFFFFF" opacity=".55" transform="rotate(-36 48 56)"')
    o += d.shaded(tpl, SN['shell'], SN['shellSh'], SN['shellLn'], dx=-7, dy=-7, w=3.8, hi=hi + path(spiral, st(SN['shellSh'], 5)))
    o += path(spiral, st(SN['shellLn'], 2.2) + ' opacity=".55"')
    if flap:
        # dark opening at the front-bottom of the shell, two eyes peeking out
        o += path('M90,104 C104,96 116,104 114,118 C112,128 96,130 88,122 C84,116 84,108 90,104 Z', fl('#5E4E70', SN['shellLn'], 3))
        for (x, y, rr) in ((96, 112, 5.6), (108, 110, 5)):
            o += circ(x, y, rr, '#FFFFFF' and 'fill="#FFFFFF"') + circ(x + 1, y + 0.6, rr * 0.58, 'fill="#2F2A3A"')
            o += circ(x - 0.4, y - 1.2, rr * 0.22, 'fill="#FFFFFF"')
        # tiny "peekaboo" marks
        o += path('M120,92 L128,86 M124,102 L134,100', st(SN['shellLn'], 2.6) + ' opacity=".7"')
    for (x, y, rr) in eyes:
        o += circ(x, y, rr, fl('#FFFFFF', SN['bodyLn'], 3))
        o += circ(x + 1.4, y + 1.2, rr * 0.6, 'fill="#2F2A3A"')
        o += circ(x - 0.4, y - 1.2, rr * 0.24, 'fill="#FFFFFF"')
    return svg(160, 140, o, ''.join(d.defs))


# ======================================================================= ICON
def icon():
    d = Doc('i')
    g = d.uid('s')
    d.defs.append(f'<linearGradient id="{g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#86CDF0"/>'
                  f'<stop offset="1" stop-color="#E2F4FB"/></linearGradient>')
    o = rect(0, 0, 512, 512, 0, f'fill="url(#{g})"')
    # soft rainbow + clouds
    for i, c in enumerate(('#F6C7C0', '#F8DDB0', '#F4EBB4', '#CFE6C0', '#C6DDF0')):
        o += path(f'M{-40 + i * 12},300 A{300 - i * 12},{260 - i * 12} 0 0 1 {552 - i * 12},300', st(c, 12) + ' opacity=".75"')
    for (x, y, k) in ((96, 70, 1.0), (360, 52, 0.8)):
        o += (ell(x, y, 50 * k, 18 * k, 'fill="#FFFFFF" opacity=".95"') + circ(x - 16 * k, y - 12 * k, 22 * k, 'fill="#FFFFFF" opacity=".95"')
              + circ(x + 14 * k, y - 18 * k, 26 * k, 'fill="#FFFFFF" opacity=".95"'))
    # hills, hedge, fence, lawn
    o += path('M0,300 C90,250 190,268 280,286 C370,256 450,246 512,268 L512,512 L0,512 Z', 'fill="#BFDDA6"')
    o += path('M0,326 C60,306 120,312 170,322 C240,306 330,310 400,320 C450,308 490,310 512,316 L512,512 L0,512 Z', 'fill="#9FCB84"')
    for x in range(8, 512, 34):   # picket fence
        o += path(f'M{x},354 L{x},322 L{x + 9},312 L{x + 18},322 L{x + 18},354 Z', fl('#EFE3CC', '#C9B898', 2.4))
    o += rect(0, 330, 512, 7, 2, fl('#EFE3CC', '#C9B898', 2))
    o += path('M0,350 C140,340 300,352 512,344 L512,512 L0,512 Z', 'fill="#A9CF86"')
    o += path('M0,430 C160,416 330,446 512,428 L512,512 L0,512 Z', 'fill="#8DB86C" opacity=".55"')
    # washing line with two pegged pastel pieces
    o += path('M-4,156 Q200,186 516,150', st('#B8A88E', 7)) + path('M-4,156 Q200,186 516,150', st('#F3EBDD', 3.6))
    for (x, y, c, cl, a) in ((38, 196, '#F4D9C6', '#C9A68E', 6), (110, 206, '#D7E6CF', '#9DB894', -5)):
        o += path(piece_d(x, y, 44, (1, 0, 1, 1), a), fl(c, cl, 3))
        o += rect(x - 4, y - 46, 8, 20, 3, fl('#D8B48A', '#9C7A54', 2))
    # easel with a watercolour painting and one piece-shaped shadow
    o += path('M300,420 L330,190 M470,420 L440,190 M385,186 L385,430', st('#8E5A2C', 14)) + \
        path('M300,420 L330,190 M470,420 L440,190 M385,186 L385,430', st('#C98D52', 8))
    bx, by, bw, bh = 262, 120, 244, 216
    o += rect(bx + 6, by + 10, bw, bh, 14, 'fill="#5E4A3A" opacity=".18"')
    o += d.shaded(f'<rect x="{bx}" y="{by}" width="{bw}" height="{bh}" rx="14" {{a}}/>', '#E6B47E', '#C98D52', '#8E5A2C', dx=-6, dy=-6, w=5)
    ix, iy, iw, ih = bx + 16, by + 16, bw - 32, bh - 32
    cid = d.clip(rect(ix, iy, iw, ih, 6))
    o += f'<g clip-path="url(#{cid})">' + rect(ix, iy, iw, ih, 0, 'fill="#FBF5E8"')
    o += rect(ix, iy, iw, 90, 0, 'fill="#D5EAF3" opacity=".9"')
    o += path(f'M{ix},{iy + 110} C{ix + 60},{iy + 80} {ix + 140},{iy + 96} {ix + iw},{iy + 86} L{ix + iw},{iy + ih} L{ix},{iy + ih} Z', 'fill="#CFE3BC"')
    o += circ(ix + 40, iy + 34, 16, 'fill="#FBE8B4"')
    for (x, y, c) in ((ix + 30, iy + 150, '#F3C4B8'), (ix + 64, iy + 160, '#F4DDA8'), (ix + 176, iy + 154, '#E3CDEB')):
        o += path(f'M{x},{y + 22} L{x},{y}', st('#9CC59A', 3)) + circ(x, y, 9, f'fill="{c}"') + circ(x, y, 3.4, 'fill="#FBF0C8"')
    o += '</g>' + rect(ix, iy, iw, ih, 6, 'fill="none" stroke="#B98A5E" stroke-width="2.4"')
    sx, sy, ss = ix + 118, iy + 104, 76
    slot = piece_d(sx, sy, ss, (1, 1, -1, 1))
    o += path(slot, 'fill="rgba(40,36,60,0.34)" stroke="rgba(40,36,60,0.5)" stroke-width="6" stroke-linejoin="round"')
    o += path(slot, 'fill="none" stroke="rgba(255,255,255,0.8)" stroke-width="3" stroke-dasharray="10 8" stroke-linejoin="round"')
    for (x, y) in ((bx + 18, by + 18), (bx + bw - 18, by + 18), (bx + 18, by + bh - 18), (bx + bw - 18, by + bh - 18)):
        o += circ(x, y, 4, fl('#E6D7B6', '#8E5A2C', 1.6))
    # Toto (happy) bottom-left, holding the red piece up with the raised far hand
    sc = 1.22
    tx, ty = 150 - 150 * sc, 506 - 292 * sc
    pd = Doc('ip')
    held = {}

    def hold(doc, hp):
        px, py = hp[0] + 14, hp[1] - 40
        held['p'] = (px, py)
        dd = piece_d(px, py, ss / sc, (1, 1, -1, 1), -8)
        return doc.shaded(f'<path d="{dd}" {{a}}/>', '#E84A4A', '#C23A3D', '#A8282E', dx=-5, dy=-5, w=4,
                          hi=ell(px - 11, py - 11, 9, 4.6, f'fill="#F7A0A0" transform="rotate(-40 {f(px - 11)} {f(py - 11)})"'))
    pb, _ = toto(pd, 'icon', hold)
    d.defs.extend(pd.defs)
    o += ell(150, 504, 110, 12, 'fill="#5E7A4A" opacity=".25"')
    o += f'<g transform="translate({f(tx)},{f(ty)}) scale({sc})">{pb}</g>'
    px, py = tx + held['p'][0] * sc, ty + held['p'][1] * sc
    o += star4(px - 56, py - 20, 14, w=2.4) + star4(px + 54, py - 44, 10, w=2) + star4(sx + 80, sy - 100, 12, w=2)
    return svg(512, 512, o, ''.join(d.defs))


POSES['icon'] = ('wide', 'big', REST_N, (SH_F, (230, 190), (232, 128), 'open', 10), 0, None, (1, 1), (2, -5), 'up')


def main():
    poses = [p for p in POSES if p != 'icon']
    icon_spec = POSES.pop('icon')
    tbl = write_toto()
    POSES['icon'] = icon_spec
    write('characters/leaf_umbrella.svg', leaf_umbrella())
    write('characters/snail.svg', snail(False))
    write('characters/snail_flap.svg', snail(True))
    write('icon.svg', icon())
    old = os.path.join(OUT, 'characters', 'toto_woof.svg')
    if os.path.exists(old):
        os.remove(old)
    for k in poses:
        print(f'{k:10s} {tbl[k]["paw"]} hatTop {tbl[k]["hatTop"]}')


if __name__ == '__main__':
    main()
