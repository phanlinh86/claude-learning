#!/usr/bin/env python3
"""Character art generator for Kiki Paints the City (character artist A). 100 % original vector art.

Writes (relative to game/assets/default/):
  characters/kiki_{idle,blink,talk,happy,cheer,think,oops,wave,paint,point}.svg + kiki_full_wave.svg
        0 0 300 300, FEET ANCHOR (150,292). Kiki (a little grey baby koala in a cream painter's cap and cream apron)
        faces RIGHT (towards the easel) in 3/4 view, eyes on the child. Body / apron / feet are identical in every
        frame; only the eyes, mouth, brows, arms and (think / oops) a small head tilt around the neck change.
        The brush is NOT drawn here: docs/art/kiki_hand.json gives, per frame, the point where the near (right)
        paw grips the brush handle and a suggested brush angle.
  characters/pigeon.svg, pigeon_happy.svg  0 0 160 120, centre anchor (80,60), facing right, wings up
  characters/pot.svg, pot_open.svg         0 0 160 140, bottom anchor (80,136)
  characters/flower.svg                    0 0 64 64
  icon.svg                                 0 0 512 512, full bleed, opaque

Usage: python3 tools/art_kiki.py [outDir]
Style (docs/DESIGN.md section 3): flat cartoon, ~4 px outline (at 256) in a darker tone (never black), one-step cel
shade (lower right) + one soft highlight (upper left); no <text>/fonts/scripts/external refs, no filters.
Deterministic: re-running gives byte-identical files.
"""
import json
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'game', 'assets', 'default')
HAND_JSON = os.path.join(ROOT, 'docs', 'art', 'kiki_hand.json')
LW = 4.6  # outline width at viewBox 300 (= 4 px at 256)

K = {  # Kiki palette (DESIGN.md section 3) — no answer colours anywhere on Kiki
    'fur': '#A9AFBA', 'furSh': '#8B92A0', 'furLine': '#5B6170', 'furHi': '#C3C8D1',
    'fluff': '#E8EBF0', 'fluffSh': '#CDD2DA', 'ear': '#F2C4C4',
    'nose': '#4B4652', 'noseHi': '#7D7787',
    'white': '#FFFFFF', 'pupil': '#2F2A3A', 'cheek': '#F6B1A0',
    'mouth': '#6E3B42', 'tongue': '#F28F86',
    'cap': '#F4EBDD', 'capSh': '#D9CBB6', 'capLine': '#8C7D69',
    'smudge': '#B9BEC8', 'brow': '#5B6170',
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
    """Collects <defs> with unique ids (prefix lets several drawings share one file, e.g. the icon)."""

    def __init__(self, prefix='k'):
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
        base_a = f'fill="{base}"'
        out += (f'<g clip-path="url(#{cid})"><g transform="translate({f(dx)},{f(dy)})">'
                f'{tpl.format(a=base_a)}</g>')
        if hi:
            out += hi
        out += '</g>'
        out += tpl.format(a=f'fill="none" stroke="{line}" stroke-width="{f(w)}" stroke-linejoin="round"')
        return out


# ======================================================================= KIKI
HEAD = (152, 110, 84, 70)          # x 68-236, y 40-180
NECK = (150, 182)                  # tilt pivot
BODY = (146, 236, 62, 52)          # x 84-208, y 184-288
EAR_B = (78, 62, 40)               # back ear (viewer's left), big and fluffy
EAR_F = (226, 54, 33)              # front ear (towards the board), partly behind the head
EYE_N = (122, 108, 20)             # eye on the viewer's left
EYE_F = (202, 102, 17)             # eye towards the board
NOSE = (166, 126, 19, 24)
MOUTH = (168, 164)
SH_F = (98, 206)                   # far arm shoulder (behind the body)
SH_N = (194, 204)                  # near (right) arm shoulder (in front)
# arm hanging straight down from the shoulder (0,0); length ~62, paw at the end
ARM = 'M-16,-4 C-19,20 -16,40 -12,52 C-8,66 9,68 13,56 C17,42 19,18 16,-4 C10,-16 -10,-16 -16,-4 Z'
GRIP = (1, 50)                     # where the brush handle sits in the paw (local)


def arm(doc, sh, ang, scale=1.0):
    """Arm; ang 0 = hanging down, > 0 swings the paw to the viewer's LEFT, < 0 to the RIGHT."""
    tf = f'translate({f(sh[0])},{f(sh[1])}) rotate({f(ang)}) scale({f(scale)})'
    tpl = f'<path d="{ARM}" transform="{tf}" {{a}}/>'
    hi = f'<path d="M-9,2 C-11,18 -10,32 -7,42" transform="{tf}" {st(K["furHi"], 5)} opacity=".9"/>'
    o = doc.shaded(tpl, K['fur'], K['furSh'], K['furLine'], dx=-6, dy=-5, hi=hi)
    # little claw/finger lines on the paw
    o += f'<path d="M-5,60 L-4,54 M2,63 L2,56 M8,59 L7,53" transform="{tf}" {st(K["furLine"], 2.4)} opacity=".7"/>'
    return o


def local_pt(sh, ang, scale, p):
    x, y = rot(p[0] * scale, p[1] * scale, ang)
    return sh[0] + x, sh[1] + y


def eye(cx, cy, r, mode='open', look=(-3, 3)):
    o = ''
    if mode in ('open', 'wide', 'look'):
        rr = r * (1.1 if mode == 'wide' else 1)
        o += circ(cx, cy, rr, fl(K['white'], K['furLine'], 3.6))
        px, py = cx + look[0], cy + look[1]
        pr = r * (0.66 if mode == 'wide' else 0.64)
        o += circ(px, py, pr, f'fill="{K["pupil"]}"')
        o += circ(px - pr * 0.34, py - pr * 0.38, pr * 0.4, 'fill="#FFFFFF"')
        o += circ(px + pr * 0.42, py + pr * 0.4, pr * 0.16, 'fill="#FFFFFF"')
    elif mode == 'closed':          # gentle U: blink
        o += path(f'M{f(cx - r * 0.82)},{f(cy - 1)} Q{f(cx)},{f(cy + r * 0.66)} {f(cx + r * 0.82)},{f(cy - 1)}',
                  st(K['pupil'], 5))
    elif mode == 'happy':           # ^ arcs
        o += path(f'M{f(cx - r * 0.8)},{f(cy + r * 0.34)} Q{f(cx)},{f(cy - r * 0.85)} {f(cx + r * 0.8)},{f(cy + r * 0.34)}',
                  st(K['pupil'], 5.6))
    return o


def mouth(mode):
    mx, my = MOUTH
    lc = K['furLine']
    if mode == 'closed':           # small koala "w" smile under the nose
        return path(f'M{mx - 13},{my - 3} Q{mx - 6},{my + 5} {mx},{my - 1} Q{mx + 6},{my + 5} {mx + 13},{my - 4}',
                    st(lc, 3.8))
    if mode == 'talk':
        o = path(f'M{mx - 12},{my - 4} Q{mx},{my - 1} {mx + 12},{my - 5} Q{mx + 10},{my + 12} {mx},{my + 13} '
                 f'Q{mx - 11},{my + 11} {mx - 12},{my - 4} Z', fl(K['mouth'], lc, 3.2))
        o += ell(mx - 1, my + 8, 6.5, 3.6, f'fill="{K["tongue"]}"')
        return o
    if mode in ('smile', 'big'):
        k = 1.3 if mode == 'big' else 1.0
        w, h = 14 * k, 13 * k
        o = path(f'M{f(mx - w)},{f(my - 5)} Q{mx},{f(my - 1)} {f(mx + w)},{f(my - 7)} '
                 f'Q{f(mx + w * 0.8)},{f(my + h)} {mx},{f(my + h)} Q{f(mx - w * 0.8)},{f(my + h)} {f(mx - w)},{f(my - 5)} Z',
                 fl(K['mouth'], lc, 3.2))
        o += ell(mx - 1, my + h - 4.4 * k, 7.6 * k, 4 * k, f'fill="{K["tongue"]}"')
        return o
    if mode == 'o':                 # curious "hmm?"
        return ell(mx + 1, my + 2, 5.5, 6.5, fl(K['mouth'], lc, 3))
    if mode == 'hmm':               # little wavy curious mouth
        return path(f'M{mx - 11},{my + 1} Q{mx - 5},{my - 4} {mx},{my + 1} Q{mx + 5},{my + 5} {mx + 11},{my - 1}',
                    st(lc, 3.8))
    return ''


def fluffy_circle(cx, cy, r, n=11, amp=0.12, phase=0.0):
    """A circle with soft scalloped fur tufts (path d)."""
    pts = []
    for i in range(n):
        a0 = phase + 2 * math.pi * i / n
        a1 = phase + 2 * math.pi * (i + 1) / n
        am = (a0 + a1) / 2
        p0 = (cx + r * math.cos(a0), cy + r * math.sin(a0))
        p1 = (cx + r * math.cos(a1), cy + r * math.sin(a1))
        c = (cx + r * (1 + amp) * math.cos(am) / math.cos(math.pi / n), cy + r * (1 + amp) * math.sin(am) / math.cos(math.pi / n))
        if i == 0:
            pts.append(f'M{f(p0[0])},{f(p0[1])}')
        pts.append(f'Q{f(c[0])},{f(c[1])} {f(p1[0])},{f(p1[1])}')
    return ' '.join(pts) + ' Z'


def ear(doc, cx, cy, r, inner_dx):
    d = fluffy_circle(cx, cy, r, 10, 0.1, 0.3)
    o = doc.shaded(f'<path d="{d}" {{a}}/>', K['fur'], K['furSh'], K['furLine'], dx=-6, dy=-6)
    ix, iy = cx + inner_dx, cy + 4
    o += ell(ix, iy, r * 0.56, r * 0.6, f'fill="{K["ear"]}"')
    # fluffy white tufts in the ear
    tuft = (f'M{f(ix - r * 0.52)},{f(iy + r * 0.1)} Q{f(ix - r * 0.3)},{f(iy - r * 0.2)} {f(ix - r * 0.12)},{f(iy - r * 0.02)} '
            f'Q{f(ix)},{f(iy - r * 0.42)} {f(ix + r * 0.16)},{f(iy - r * 0.08)} Q{f(ix + r * 0.34)},{f(iy - r * 0.34)} '
            f'{f(ix + r * 0.5)},{f(iy + r * 0.06)} Q{f(ix + r * 0.58)},{f(iy + r * 0.56)} {f(ix)},{f(iy + r * 0.62)} '
            f'Q{f(ix - r * 0.6)},{f(iy + r * 0.56)} {f(ix - r * 0.52)},{f(iy + r * 0.1)} Z')
    o += path(tuft, f'fill="{K["fluff"]}"')
    return o


def cap(doc):
    """Cream painter's cap: a soft dome between the ears with a short brim towards the board (right)."""
    dome = ('M96,70 C92,40 120,20 156,20 C192,20 216,36 218,62 C200,58 178,56 156,57 C134,58 112,64 96,70 Z')
    hi = ell(130, 32, 22, 7, 'fill="#FFFFFF" opacity=".65" transform="rotate(-12 130 32)"')
    o = doc.shaded(f'<path d="{dome}" {{a}}/>', K['cap'], K['capSh'], K['capLine'], dx=-6, dy=-8, hi=hi)
    # band
    band = 'M96,70 C112,62 134,57 156,56 C178,55 200,57 218,62 L219,72 C200,66 178,65 156,66 C134,67 114,72 98,79 Z'
    o += path(band, fl(K['capSh'], K['capLine'], 3.6))
    # brim towards the board
    brim = 'M206,62 C226,58 248,62 256,70 C248,78 226,78 208,73 Z'
    o += path(brim, fl(K['cap'], K['capLine'], 3.8))
    o += path('M212,72 C228,75 244,75 252,71', st(K['capSh'], 3))
    # seam + top button
    o += path('M156,22 C150,34 148,46 150,57', st(K['capSh'], 2.8))
    o += circ(156, 21, 4.4, fl(K['capSh'], K['capLine'], 2.6))
    return o


def head(doc, eyes='open', mo='closed', brows=None, look=(-3, 3)):
    hx, hy, hrx, hry = HEAD
    o = ''
    o += ear(doc, *EAR_F, inner_dx=3)
    o += ear(doc, *EAR_B, inner_dx=4)
    hi = ell(110, 80, 28, 14, 'fill="#FFFFFF" opacity=".22" transform="rotate(-32 110 80)"')
    # head with a few fur tufts at the back of the cheek (viewer's left)
    head_d = (f'M{hx - hrx},{hy} C{hx - hrx},{hy - hry * 0.56} {hx - hrx * 0.56},{hy - hry} {hx},{hy - hry} '
              f'C{hx + hrx * 0.56},{hy - hry} {hx + hrx},{hy - hry * 0.56} {hx + hrx},{hy} '
              f'C{hx + hrx},{hy + hry * 0.6} {hx + hrx * 0.55},{hy + hry} {hx},{hy + hry} '
              f'C{hx - hrx * 0.5},{hy + hry} {hx - hrx * 0.8},{hy + hry * 0.74} {hx - hrx + 2},{hy + hry * 0.36} '
              f'L{hx - hrx - 8},{hy + hry * 0.3} L{hx - hrx + 1},{hy + hry * 0.16} L{hx - hrx - 7},{hy + hry * 0.06} Z')
    o += doc.shaded(f'<path d="{head_d}" {{a}}/>', K['fur'], K['furSh'], K['furLine'], dx=-12, dy=-10, hi=hi)
    # muzzle / chin fluff
    o += ell(168, 160, 34, 18, f'fill="{K["fluff"]}"')
    # cheeks
    o += ell(100, 140, 14, 9, f'fill="{K["cheek"]}" opacity=".85"')
    o += ell(222, 136, 10, 7, f'fill="{K["cheek"]}" opacity=".85"')
    lf = (look[0] * 0.8, look[1] * 0.8)
    o += eye(*EYE_N, mode=eyes, look=look)
    o += eye(*EYE_F, mode=eyes, look=lf)
    if brows:
        for (cx, cy, r), lift in zip((EYE_N, EYE_F), brows):
            y = cy - r - 9 - lift
            o += path(f'M{f(cx - 9)},{f(y + 3)} Q{f(cx)},{f(y - 4)} {f(cx + 9)},{f(y + 3)}', st(K['brow'], 4))
    # big dark oval nose with a highlight
    nx, ny, nrx, nry = NOSE
    nose_d = (f'M{nx},{ny - nry} C{nx + nrx * 1.05},{ny - nry} {nx + nrx * 1.1},{ny + nry * 0.5} {nx + nrx * 0.6},{ny + nry * 0.85} '
              f'C{nx + nrx * 0.3},{ny + nry * 1.05} {nx - nrx * 0.3},{ny + nry * 1.05} {nx - nrx * 0.6},{ny + nry * 0.85} '
              f'C{nx - nrx * 1.1},{ny + nry * 0.5} {nx - nrx * 1.05},{ny - nry} {nx},{ny - nry} Z')
    o += path(nose_d, fl(K['nose'], '#34303A', 3.4))
    o += ell(nx - 7, ny - 11, 6, 8, f'fill="{K["noseHi"]}" transform="rotate(-18 {nx - 7} {ny - 11})"')
    o += ell(nx - 8, ny - 14, 2.6, 3.4, 'fill="#FFFFFF" opacity=".85"')
    o += mouth(mo)
    o += cap(doc)
    return o


def body(doc):
    o = ''
    bx, by, brx, bry = BODY
    body_t = f'<ellipse cx="{bx}" cy="{by}" rx="{brx}" ry="{bry}" {{a}}/>'
    o += doc.shaded(body_t, K['fur'], K['furSh'], K['furLine'], dx=-12, dy=-10)
    # cream apron on the front (towards the right), clipped to the body
    cid = doc.clip(body_t.format(a=''))
    apron = 'M140,196 L194,192 C200,206 204,214 212,222 C214,246 216,268 216,292 L124,292 C124,262 130,240 136,224 C140,214 140,206 140,196 Z'
    o += f'<g clip-path="url(#{cid})">'
    o += path(apron, f'fill="{K["capSh"]}"')
    o += f'<g transform="translate(-5,-4)">{path(apron, chr(102) + "ill=" + chr(34) + K["cap"] + chr(34))}</g>'
    # pocket
    o += rect(148, 240, 44, 26, 8, fl(K['cap'], K['capLine'], 3))
    o += path('M152,248 L188,248', st(K['capSh'], 2.4) + ' stroke-dasharray="2 5"')
    # soft grey smudges (never answer colours)
    o += ell(170, 214, 7, 4.5, f'fill="{K["smudge"]}" opacity=".75" transform="rotate(-20 170 214)"')
    o += circ(181, 207, 2.6, f'fill="{K["smudge"]}" opacity=".75"')
    o += ell(146, 278, 6, 4, f'fill="{K["smudge"]}" opacity=".6"')
    o += path(apron, f'fill="none" stroke="{K["capLine"]}" stroke-width="3.4" stroke-linejoin="round"')
    o += '</g>'
    o += body_t.format(a=f'fill="none" stroke="{K["furLine"]}" stroke-width="{f(LW)}"')
    # apron straps going up to the neck
    o += path('M144,198 L146,180 M190,194 L186,178', st(K['capLine'], 8))
    o += path('M144,198 L146,180 M190,194 L186,178', st(K['cap'], 4))
    # chest fluff above the bib
    o += path('M146,186 Q154,198 166,190 Q174,200 186,188 L184,182 L148,182 Z', f'fill="{K["fluff"]}"')
    # feet
    for cx, a in ((116, 4), (182, -4)):
        o += doc.shaded(f'<ellipse cx="{cx}" cy="282" rx="25" ry="10" transform="rotate({a} {cx} 282)" {{a}}/>',
                        K['fur'], K['furSh'], K['furLine'], dx=-4, dy=-4)
        o += path(f'M{cx + 8},{284} L{cx + 8},{279} M{cx + 16},{283} L{cx + 16},{278}', st(K['furSh'], 2.6))
    return o


F_REST, N_REST = (SH_F, 20, 1), (SH_N, -22, 1)
POSES = {
    #          eyes      mouth     far arm                 near (right) arm           tilt brows    look
    'idle':    ('open',  'closed', F_REST,                 N_REST,                    0, None,     (-3, 3)),
    'blink':   ('closed', 'closed', F_REST,                N_REST,                    0, None,     (-3, 3)),
    'talk':    ('open',  'talk',   (SH_F, 30, 1),          (SH_N, -36, 1),            0, None,     (-3, 3)),
    'happy':   ('wide',  'smile',  (SH_F, 52, 1),          (SH_N, -54, 1),            0, None,     (-3, 2)),
    'cheer':   ('happy', 'big',    ((100, 200), 138, 1),   ((198, 198), -136, 1),     0, None,     (0, 0)),
    'think':   ('look',  'hmm',    F_REST,                 ((206, 214), 156, 0.86),   7, (0, 6),   (5, -6)),
    'oops':    ('wide',  'o',      (SH_F, 40, 0.95),       ((196, 202), -74, 0.94),  -7, (9, 0),   (-2, 1)),
    'wave':    ('open',  'smile',  F_REST,                 ((200, 198), -140, 1),     0, None,     (-3, 3)),
    'paint':   ('open',  'smile',  F_REST,                 ((196, 202), -106, 1),     0, None,     (-1, 3)),
    'point':   ('look',  'talk',   F_REST,                 ((196, 200), -134, 1),     0, (4, 4),   (6, -5)),
    'full_wave': ('wide', 'smile', ((100, 204), 46, 1),    ((200, 198), -140, 1),     0, None,     (-3, 3)),
}
# suggested brush angle per frame: degrees, canvas convention (0 = pointing right, -90 = pointing up), the
# direction from the grip point towards the bristle tip.
BRUSH_ANG = {'idle': -62, 'blink': -62, 'talk': -58, 'happy': -50, 'cheer': -78, 'think': 28, 'oops': -55,
             'wave': -62, 'paint': -18, 'point': -40, 'full_wave': -62}


def paint_can(cx, cy, s=1.0):
    """A little silver tin with a wire handle and CREAM paint (title pose, held in the far paw)."""
    def P(x, y):
        return f'{f(cx + x * s)},{f(cy + y * s)}'
    o = path(f'M{P(-20, -14)} Q{P(0, -44)} {P(20, -14)}', st('#6B7380', 3.4 * s))
    o += path(f'M{P(-20, -10)} L{P(-18, 22)} Q{P(0, 28)} {P(18, 22)} L{P(20, -10)} Z', fl('#C9CED6', '#6B7380', 3.4 * s))
    o += path(f'M{P(-14, -4)} L{P(-13, 18)}', st('#E6E9EE', 4 * s))
    o += ell(cx, cy - 10 * s, 20 * s, 6 * s, fl('#F4EBDD', '#8C7D69', 3 * s))
    o += path(f'M{P(8, -6)} Q{P(12, 4)} {P(9, 10)}', st('#F4EBDD', 5 * s))
    return o


def kiki(doc, pose):
    eyes, mo, fF, fN, tilt, brows, look = POSES[pose]
    o = ''
    o += arm(doc, *fF)
    if pose == 'full_wave':
        tx, ty = local_pt(*fF, (0, 58))
        o += paint_can(tx + 2, ty + 12, 1.35)
        # paw wrapped over the handle
        o += ell(tx, ty - 2, 12, 9, fl(K['fur'], K['furLine'], 3.6))
    o += body(doc)
    hd = head(doc, eyes, mo, brows, look)
    if tilt:
        hd = f'<g transform="rotate({tilt} {NECK[0]} {NECK[1]})">{hd}</g>'
    o += hd
    if pose in ('wave', 'full_wave'):
        o += path('M268,92 Q282,104 284,122 M284,80 Q298,98 296,126', st(K['furSh'], 3.6) + ' opacity=".7"')
    if pose == 'cheer':
        for (x, y, s) in ((36, 118, 8), (266, 108, 8), (28, 82, 5), (276, 78, 5)):
            o += path(f'M{x},{y - s} L{x + s * 0.3},{y - s * 0.3} L{x + s},{y} L{x + s * 0.3},{y + s * 0.3} L{x},{y + s} '
                      f'L{x - s * 0.3},{y + s * 0.3} L{x - s},{y} L{x - s * 0.3},{y - s * 0.3} Z',
                      f'fill="#FFF3C8" stroke="{K["capLine"]}" stroke-width="1.6"')
    if pose == 'oops':
        o += path('M262,70 Q264,56 276,56 Q288,58 284,70 Q280,78 274,80 L274,86', st(K['furLine'], 4.4) + ' opacity=".75"')
        o += circ(274, 96, 3, f'fill="{K["furLine"]}" opacity=".75"')
    o += arm(doc, *fN)
    return o


def hand_table():
    out = {}
    for pose, p in POSES.items():
        sh, ang, sc = p[3]
        x, y = local_pt(sh, ang, sc, GRIP)
        out[pose] = {'hand': [round(x), round(y)], 'angle': BRUSH_ANG[pose]}
    return out


def write_kiki():
    for pose in POSES:
        d = Doc('k')
        b = kiki(d, pose)
        write(f'characters/kiki_{pose}.svg', svg(300, 300, b, ''.join(d.defs)))
    tbl = hand_table()
    os.makedirs(os.path.dirname(HAND_JSON), exist_ok=True)
    with open(HAND_JSON, 'w') as fh:
        json.dump({'_about': ('Kiki right (near) paw grip point per frame, in the 0 0 300 300 viewBox '
                              '(feet anchor 150,292). angle = suggested brush direction in degrees, canvas convention '
                              '(0 = pointing right, -90 = up), from the grip towards the bristle tip. The handle may '
                              'stick out ~16 px behind the grip; bristle tip ~60 px ahead at in-SVG scale.'),
                   **tbl}, fh, indent=1)
        fh.write('\n')
    return tbl


# ======================================================================= PIGEON
PG = {'fill': '#B9B4C8', 'shade': '#9C96AF', 'line': '#5E5874', 'light': '#D6D2E0', 'wing': '#A9A3BC',
      'bar': '#6F6987', 'neck': '#7FAFA8', 'neck2': '#B08DB0', 'beak': '#7A7486', 'cere': '#F1EEF4',
      'feet': '#F09AA6', 'feetLine': '#B5606E'}


def wing(d, sx, sy, ang, sc, base, shade):
    """Wing from shoulder (sx,sy); ang 0 = pointing straight up, negative = tips back (left).
    Rounded leading edge, three soft feather tips at the top that sweep back."""
    tf = f'translate({f(sx)},{f(sy)}) rotate({f(ang)}) scale({f(sc)})'
    w = ('M16,2 C20,-22 2,-44 -30,-54 C-24,-46 -26,-40 -20,-34 C-28,-30 -28,-22 -18,-18 '
         'C-24,-12 -22,-4 -12,-2 C-14,4 -10,10 -2,10 C8,10 14,8 16,2 Z')
    hi = f'<path d="M10,-6 C10,-22 0,-36 -18,-46" transform="{tf}" {st(PG["light"], 4)} opacity=".8"/>'
    o = d.shaded(f'<path d="{w}" transform="{tf}" {{a}}/>', base, shade, PG['line'], 3, -3, 3.4, hi)
    o += (f'<path d="M-20,-34 C-12,-30 -6,-28 0,-28 M-18,-18 C-10,-14 -4,-13 4,-14 M2,-36 C-2,-30 -4,-26 -4,-22 '
          f'M8,-20 C4,-14 2,-10 2,-6" transform="{tf}" {st(PG["bar"], 3)}/>')
    return o


def pigeon(happy=False):
    d = Doc('p')
    o = ''
    far_ang, near_ang = (34, -46) if happy else (14, 4)
    # far wing (behind)
    o += wing(d, 92, 56, far_ang, 0.8, PG['wing'], PG['shade'])
    # tail fan
    o += d.shaded('<path d="M46,66 C34,62 18,60 8,64 C10,72 12,78 10,86 C22,88 36,84 48,78 Z" {a}/>',
                  PG['wing'], PG['shade'], PG['line'], -3, -3, 3.4)
    o += path('M12,72 L42,72 M14,80 L42,77', st(PG['bar'], 2.6) + ' opacity=".7"')
    # feet (little pink, tucked under in flight)
    for x in (80, 94):
        o += path(f'M{x},90 L{x - 2},100 M{x - 2},100 L{x - 8},104 M{x - 2},100 L{x + 2},106 M{x - 2},100 L{x + 5},102',
                  st(PG['feetLine'], 5.2))
        o += path(f'M{x},90 L{x - 2},100 M{x - 2},100 L{x - 8},104 M{x - 2},100 L{x + 2},106 M{x - 2},100 L{x + 5},102',
                  st(PG['feet'], 2.6))
    # plump body
    body_t = '<path d="M40,70 C40,48 62,38 86,40 C108,42 124,54 124,70 C124,88 104,96 82,96 C58,96 40,88 40,70 Z" {a}/>'
    hi = ell(66, 52, 16, 6, 'fill="#FFFFFF" opacity=".4" transform="rotate(-14 66 52)"')
    o += d.shaded(body_t, PG['fill'], PG['shade'], PG['line'], -6, -6, 3.8, hi)
    # chest
    o += ell(108, 74, 14, 16, f'fill="{PG["light"]}" opacity=".7"')
    # iridescent neck
    neck = 'M98,56 C100,40 110,34 120,36 C132,40 134,56 130,70 C124,78 108,78 100,70 Z'
    o += path(neck, f'fill="{PG["neck"]}"')
    o += path('M104,66 C110,56 122,54 130,62 C128,72 112,76 104,66 Z', f'fill="{PG["neck2"]}" opacity=".8"')
    # head
    hd = '<circle cx="122" cy="34" r="17" {a}/>'
    o += d.shaded(hd, PG['fill'], PG['shade'], PG['line'], -4, -4, 3.6)
    o += path('M100,70 C100,60 104,52 108,46', st(PG['line'], 3) + ' opacity=".6"')
    # beak + cere
    o += path('M136,32 C144,32 150,36 152,40 C146,42 140,42 136,40 Z', fl(PG['beak'], PG['line'], 2.6))
    o += ell(138, 31, 4, 2.6, f'fill="{PG["cere"]}"')
    # cheek
    o += ell(130, 44, 4.5, 3, 'fill="#F6B1A0" opacity=".85"')
    # eye
    if happy:
        o += path('M118,32 Q124,22 130,32', st('#2F2A3A', 3.8))
    else:
        o += circ(125, 30, 7, fl('#FFFFFF', PG['line'], 2.6))
        o += circ(126.5, 31, 4.4, 'fill="#2F2A3A"') + circ(125, 29.2, 1.7, 'fill="#FFFFFF"')
    # near wing (in front)
    o += wing(d, 76, 64, near_ang, 0.92, PG['fill'], PG['shade'])
    if happy:
        o += path('M24,30 L28,38 M14,44 L22,46 M140,8 L136,16 M152,18 L144,22', st(PG['bar'], 2.6) + ' opacity=".6"')
    return svg(160, 120, o, ''.join(d.defs))


# ======================================================================= POT / FLOWER
PT = {'fill': '#D9845E', 'shade': '#B9653F', 'line': '#7E4128', 'light': '#EBA483', 'soil': '#6D4C3B',
      'leaf': '#8FA88A', 'leafSh': '#6E8A6A', 'leafLine': '#4F6650'}
FW = {'petal': '#FFF4E0', 'petalSh': '#F7D9BE', 'tip': '#FFC9A8', 'line': '#C08A6A', 'mid': '#F2B36B', 'midSh': '#D98E45',
      'midLine': '#9E6130'}


def leaf(d, x, y, ang, s=1.0):
    tf = f'translate({f(x)},{f(y)}) rotate({f(ang)}) scale({f(s)})'
    lp = 'M0,0 C-12,-10 -12,-30 0,-44 C12,-30 12,-10 0,0 Z'
    o = d.shaded(f'<path d="{lp}" transform="{tf}" {{a}}/>', PT['leaf'], PT['leafSh'], PT['leafLine'], -3, -2, 3.2)
    o += f'<path d="M0,-4 L0,-36" transform="{tf}" {st(PT["leafSh"], 2.4)}/>'
    return o


def daisy(cx, cy, r, d, petals=10):
    o = ''
    for i in range(petals):
        a = 360 * i / petals - 90
        tf = f'translate({f(cx)},{f(cy)}) rotate({f(a)})'
        pp = f'M{f(r * 0.2)},{f(-r * 0.2)} C{f(r * 0.6)},{f(-r * 0.36)} {f(r * 1.02)},{f(-r * 0.24)} {f(r)},0 ' \
             f'C{f(r * 1.02)},{f(r * 0.24)} {f(r * 0.6)},{f(r * 0.36)} {f(r * 0.2)},{f(r * 0.2)} Z'
        o += f'<path d="{pp}" transform="{tf}" {fl(FW["petal"], FW["line"], max(2, r * 0.09))}/>'
        o += f'<path d="M{f(r * 0.72)},0 L{f(r * 0.92)},0" transform="{tf}" {st(FW["tip"], r * 0.2)}/>'
    mid = f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r * 0.36)}" {{a}}/>'
    o += d.shaded(mid, FW['mid'], FW['midSh'], FW['midLine'], -r * 0.07, -r * 0.07, max(2, r * 0.08),
                  circ(cx - r * 0.12, cy - r * 0.12, r * 0.09, 'fill="#FFFFFF" opacity=".8"'))
    for i in range(5):
        a = math.radians(72 * i + 20)
        o += circ(cx + r * 0.17 * math.cos(a) + r * 0.03, cy + r * 0.17 * math.sin(a) + r * 0.03, r * 0.035,
                  f'fill="{FW["midLine"]}" opacity=".6"')
    return o


def pot(open_=False):
    d = Doc('t')
    o = ell(80, 135, 50, 4.5, 'fill="#3A3540" opacity=".14"')
    if open_:
        o += path('M80,82 C78,66 82,52 80,40', st(PT['leafLine'], 7))
        o += path('M80,82 C78,66 82,52 80,40', st(PT['leaf'], 3.6))
    # leaves behind the rim
    o += leaf(d, 70, 80, -34, 1.0) + leaf(d, 92, 80, 30, 1.0) + leaf(d, 80, 82, 2, 1.12)
    o += leaf(d, 60, 82, -66, 0.8) + leaf(d, 102, 82, 64, 0.8)
    # pot body
    body_t = '<path d="M36,88 L124,88 L112,130 C110,134 106,136 100,136 L60,136 C54,136 50,134 48,130 Z" {a}/>'
    o += d.shaded(body_t, PT['fill'], PT['shade'], PT['line'], -8, -2, 4,
                  path('M48,96 L56,128', st(PT['light'], 5) + ' opacity=".8"'))
    rim_t = '<rect x="28" y="72" width="104" height="20" rx="7" {a}/>'
    o += d.shaded(rim_t, PT['fill'], PT['shade'], PT['line'], -6, -3, 4,
                  path('M36,78 L74,78', st(PT['light'], 4) + ' opacity=".85"'))
    o += ell(80, 73, 46, 3.6, f'fill="{PT["soil"]}" opacity=".9"')
    # a little painted heart-free decoration: two dots
    o += circ(70, 112, 3.4, f'fill="{PT["light"]}"') + circ(90, 112, 3.4, f'fill="{PT["light"]}"') + \
        circ(80, 118, 3.4, f'fill="{PT["light"]}"')
    if open_:
        o += leaf(d, 80, 60, -60, 0.5) + leaf(d, 80, 54, 58, 0.48)
        o += daisy(80, 34, 30, d, 11)
        for (x, y, s) in ((30, 30, 6), (132, 24, 5), (122, 56, 4)):
            o += path(f'M{x},{y - s} L{x + s * 0.3},{y - s * 0.3} L{x + s},{y} L{x + s * 0.3},{y + s * 0.3} L{x},{y + s} '
                      f'L{x - s * 0.3},{y + s * 0.3} L{x - s},{y} L{x - s * 0.3},{y - s * 0.3} Z',
                      'fill="#FFF3C8" stroke="#D2A85E" stroke-width="1.2"')
    return svg(160, 140, o, ''.join(d.defs))


def flower():
    d = Doc('w')
    return svg(64, 64, daisy(32, 32, 28, d, 11), ''.join(d.defs))


# ======================================================================= ICON
def brush(x, y, ang, length=96, color='#E84A4A', dark='#A8282E'):
    """Brush whose handle is gripped at (x,y), pointing along ang (degrees, canvas convention)."""
    o = f'<g transform="translate({f(x)},{f(y)}) rotate({f(ang)})">'
    o += rect(-24, -5.5, length - 20, 11, 5.5, fl('#C98F5A', '#6E4526', 3.4))
    o += rect(length - 48, -7.5, 18, 15, 3, fl('#C9CED6', '#6B7380', 3))
    o += path(f'M{length - 31},-8 C{length - 14},-10 {length - 4},-4 {length},0 C{length - 4},4 {length - 14},10 '
              f'{length - 31},8 Z', fl(color, dark, 3))
    return o + '</g>'


def icon():
    d = Doc('i')
    g = d.uid('s')
    d.defs.append(f'<linearGradient id="{g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B58FC4"/>'
                  f'<stop offset=".45" stop-color="#F7A97B"/><stop offset="1" stop-color="#FFE3B0"/></linearGradient>')
    o = rect(0, 0, 512, 512, 0, f'fill="url(#{g})"')
    # sun low over the city
    o += circ(392, 236, 62, 'fill="#FFE9B8" opacity=".55"') + circ(392, 236, 44, 'fill="#FFF1C9"')
    # far skyline
    sky = ('M0,330 L0,250 L34,250 L34,214 Q50,196 66,214 L66,260 L96,260 L96,196 L132,196 L132,268 L160,268 L160,226 '
           'Q176,204 192,226 L192,280 L226,280 L226,200 L238,186 L250,200 L250,284 L284,284 L284,236 L326,236 L326,290 '
           'L360,290 L360,214 Q380,196 400,214 L400,282 L432,282 L432,240 L472,240 L472,278 L512,278 L512,330 Z')
    o += path(sky, 'fill="#C88E9E" opacity=".75"')
    for (x, y) in ((44, 230), (106, 214), (106, 236), (120, 214), (236, 214), (236, 240), (296, 252), (312, 252),
                   (372, 230), (386, 252), (444, 256), (458, 256)):
        o += rect(x, y, 7, 9, 2, 'fill="#FFE0A6" opacity=".9"')
    # nearer townhouse row
    o += path('M0,400 L0,312 L60,312 L60,296 L120,296 L120,320 L190,320 L190,300 L250,300 L250,330 L512,330 L512,400 Z',
              'fill="#B48A7E"')
    o += path('M0,312 L60,312 M60,296 L120,296 M120,320 L190,320 M190,300 L250,300', st('#8E6A63', 4))
    for (x, y) in ((16, 330), (80, 316), (140, 340), (206, 320)):
        o += rect(x, y, 22, 28, 4, fl('#FFE0A6', '#8E6A63', 3))
    # sidewalk
    o += rect(0, 396, 512, 116, 0, 'fill="#D9D2C5"')
    o += path('M0,396 L512,396', st('#BDB5A8', 6))
    for x in (60, 190, 320, 450):
        o += path(f'M{x},400 L{x - 24},512', st('#C9C1B3', 3))
    # easel legs + board
    o += path('M290,420 L268,500 M452,420 L474,500 M372,420 L372,496', st('#9C7046', 12))
    o += path('M290,420 L268,500 M452,420 L474,500 M372,420 L372,496', st('#C89B6A', 6))
    o += rect(232, 136, 272, 290, 22, fl('#C89B6A', '#7A5432', 6))
    o += rect(250, 154, 236, 254, 12, fl('#FFF8EC', '#9C7046', 4))
    for x in (300, 436):
        o += rect(x - 12, 126, 24, 22, 5, fl('#E2B85C', '#9C7A2E', 3.4))
    # the bus on the board: body half painted red, windows, wheels
    bus = 'M266,236 C266,222 276,214 290,214 L452,214 C466,214 474,224 474,240 L474,336 C474,344 468,350 460,350 L280,350 C272,350 266,344 266,336 Z'
    cid = d.clip(f'<path d="{bus}"/>')
    o += path(bus, 'fill="#FFFFFF"')
    o += (f'<g clip-path="url(#{cid})"><path d="M250,200 L372,200 C356,232 384,258 364,290 C348,318 380,334 368,360 '
          f'L250,360 Z" fill="#E84A4A"/><path d="M250,200 L360,200 L360,228 L250,228 Z" fill="#F7A0A0" opacity=".55"/>'
          f'<path d="M250,330 L372,330 L372,360 L250,360 Z" fill="#A8282E" opacity=".55"/></g>')
    o += path(bus, st('#33405E', 6))
    for x in (284, 336, 388):
        o += rect(x, 232, 40, 40, 8, fl('#FFFFFF', '#33405E', 5))
    o += rect(438, 232, 26, 82, 6, fl('#FFFFFF', '#33405E', 5))
    o += path('M266,300 L430,300', st('#33405E', 4))
    for x in (312, 428):
        o += circ(x, 352, 24, fl('#FFFFFF', '#33405E', 6)) + circ(x, 352, 8, fl('#FFFFFF', '#33405E', 4))
    o += circ(372, 382, 7, 'fill="#E84A4A"') + circ(388, 392, 4, 'fill="#E84A4A"')
    # Kiki (paint pose), scaled
    sc = 1.08
    tx, ty = -14, 500 - 292 * sc
    o += ell(tx + 150 * sc, 500, 76, 9, 'fill="#5A4A44" opacity=".2"')
    kd = Doc('ik')
    kb = kiki(kd, 'paint')
    d.defs.extend(kd.defs)
    o += f'<g transform="translate({f(tx)},{f(ty)}) scale({sc})">{kb}</g>'
    hx, hy = hand_table()['paint']['hand']
    o += brush(tx + hx * sc, ty + hy * sc, -18, 104)
    # re-draw the near paw over the handle so it is gripped
    sh, ang, s2 = POSES['paint'][3]
    o += f'<g transform="translate({f(tx)},{f(ty)}) scale({sc})">'
    o += f'<g clip-path="url(#{d.clip(circ(*local_pt(sh, ang, s2, (1, 56)), 15))})">{arm(d, sh, ang, s2)}</g></g>'
    return svg(512, 512, o, ''.join(d.defs))


def main():
    tbl = write_kiki()
    write('characters/pigeon.svg', pigeon(False))
    write('characters/pigeon_happy.svg', pigeon(True))
    write('characters/pot.svg', pot(False))
    write('characters/pot_open.svg', pot(True))
    write('characters/flower.svg', flower())
    write('icon.svg', icon())
    for k, v in tbl.items():
        print(f'{k:10s} hand={v["hand"]} angle={v["angle"]}')


if __name__ == '__main__':
    main()
