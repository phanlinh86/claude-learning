#!/usr/bin/env python3
"""Character art generator for Sasa's Oasis Dig (character artist A). 100 % original vector art.

Writes (relative to game/assets/default/):
  characters/sasa_{idle,blink,talk,happy,cheer,think,oops,wave,point,dig,full_wave}.svg
        0 0 300 300, FEET ANCHOR (150,292). Sasa = a chubby baby fennec fox with huge upright ears and a straw sun hat,
        3/4 view facing RIGHT, eyes on the viewer. Body, chest, feet and tail are identical in every frame; only the
        eyes, mouth, arms, ears (small tilt) and (think / oops) a small head tilt change.
  characters/sasa_jump.svg   0 0 300 300, the pounce leap to the right; body centre ~ (150,170)
  characters/sasa_dive.svg   0 0 300 300, head-first in the sand: hind half + tail up, sand ring, bottom anchor (150,292)
  characters/meerkat.svg, meerkat_happy.svg   0 0 160 140, bottom anchor (80,136): a meerkat standing up in a burrow
  characters/dove.svg, dove_flap.svg          0 0 200 140, centre anchor (100,70), facing right (wings up / down)
  icon.svg                                    0 0 512 512, full bleed, opaque

Usage: python3 tools/art_sasa.py [outDir]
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

C = {  # Sasa palette (DESIGN.md section 3) — never an answer colour
    'fur': '#E7C394', 'furSh': '#CFA474', 'line': '#8A633F', 'cream': '#FFF4E2', 'creamSh': '#EEDCC0',
    'earIn': '#F2C6B4', 'blush': '#F3BFB2', 'paw': '#D7AE7E', 'tip': '#6B4A33', 'tipLn': '#4E3524',
    'dark': '#3A2A24', 'mouth': '#7A3A36', 'tongue': '#EE8F86', 'pad': '#8A5E48',
    'hat': '#E8D5A3', 'hatDk': '#B59B62', 'hatLn': '#8E7444', 'band': '#8E5B3A', 'bandDk': '#6A4128',
}
SAND = {'fill': '#F0DCAE', 'sh': '#D9BD86', 'line': '#A88752', 'hi': '#FBEED0', 'rip': '#E2C892',
        'hole': '#C29A64', 'holeDk': '#8E6B42'}
SHELL = {'fill': '#F6DCC4', 'rid': '#D9AE8C', 'line': '#9A6E4E'}
WATER = {'lt': '#8FD6DF', 'mid': '#55B3C4', 'deep': '#2F8095', 'foam': '#F4FCFD'}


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


def sparkle(x, y, s, col='#FFE7A0'):
    return path(f'M{f(x)},{f(y - s)} Q{f(x + s * .16)},{f(y - s * .16)} {f(x + s)},{f(y)} Q{f(x + s * .16)},{f(y + s * .16)} '
                f'{f(x)},{f(y + s)} Q{f(x - s * .16)},{f(y + s * .16)} {f(x - s)},{f(y)} Q{f(x - s * .16)},{f(y - s * .16)} '
                f'{f(x)},{f(y - s)} Z', f'fill="{col}"')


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


# ------------------------------------------------------------------ fluffy tail (spine + widths)
def tube(spine, widths, tip_round=True):
    """Closed outline around a spine (list of points) with half-widths; rounded end."""
    left, right = [], []
    n = len(spine)
    for i, (x, y) in enumerate(spine):
        a = spine[max(i - 1, 0)]
        b = spine[min(i + 1, n - 1)]
        tx, ty = b[0] - a[0], b[1] - a[1]
        L = math.hypot(tx, ty) or 1
        nx, ny = -ty / L, tx / L
        w = widths[i]
        left.append((x + nx * w, y + ny * w))
        right.append((x - nx * w, y - ny * w))
    # rounded tip point beyond the last spine point
    ex, ey = spine[-1]
    px, py = spine[-2]
    L = math.hypot(ex - px, ey - py) or 1
    tip = (ex + (ex - px) / L * widths[-1] * .9, ey + (ey - py) / L * widths[-1] * .9)
    return ptsd(left + [tip] + right[::-1])


def tail(doc, spine, widths, tipk=0.34):
    """Big fluffy fox tail with a dark-brown tip (the last ~tipk of its length)."""
    d = tube(spine, widths)
    ex, ey = spine[-1]
    px, py = spine[-2]
    L = math.hypot(ex - px, ey - py) or 1
    # dark tip: a big circle centred past the end catches only the end of the tail
    r = max(widths) * 1.6 * tipk / .34
    # direction of the tail end
    ux, uy = (ex - px) / L, (ey - py) / L
    tipc = ell(ex + ux * r * .62, ey + uy * r * .62, r, r, f'fill="{C["tip"]}"')
    fluff = ''.join(path(f'M{f(x - 6)},{f(y - 2)} Q{f(x)},{f(y + 3)} {f(x + 6)},{f(y - 1)}', st(C['furSh'], 2.4) + ' opacity=".7"')
                    for (x, y) in spine[1:-2])
    return doc.shaded(f'<path d="{d}" {{a}}/>', C['fur'], C['furSh'], C['line'], dx=-5, dy=-6, extra=fluff + tipc,
                      hi=None) + path(d, st(C['line'], LW))


# ======================================================================= SASA (standing frames)
HC = (150, 142)                    # head centre
NECK = (152, 192)                  # head tilt pivot
EYE_N = (140, 142)                 # near eye
EYE_F = (183, 138)                 # far eye
MUZ = (204, 162, 26, 18)
NOSE = (226, 155)
SH_N = (188, 210)
SH_F = (114, 210)
EAR_N = ((96, 128), (142, 98), (64, 14))    # base a, base b, tip
EAR_F = ((156, 96), (204, 124), (228, 20))
HEAD_PTS = [(92, 140), (100, 108), (124, 92), (152, 88), (182, 92), (204, 108), (212, 134), (210, 162), (200, 182),
            (178, 194), (150, 197), (124, 193), (106, 186), (94, 176), (88, 160)]


def ear(doc, a, b, tip, ang=0):
    pv = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    mx, my = pv
    # outer ear: slightly bulging sides, rounded tip
    tx, ty = tip
    d = (f'M{f(a[0])},{f(a[1])} C{f(a[0] - 6)},{f(a[1] - 40)} {f(tx - 10)},{f(ty + 26)} {f(tx - 2)},{f(ty + 3)} '
         f'Q{f(tx + 2)},{f(ty - 3)} {f(tx + 6)},{f(ty + 4)} C{f(tx + 16)},{f(ty + 34)} {f(b[0] + 10)},{f(b[1] - 30)} '
         f'{f(b[0])},{f(b[1])} Z')
    # inner ear: towards the centre line
    k = .74
    ia = (mx + (a[0] - mx) * .62, my + (a[1] - my) * .62 - 4)
    ib = (mx + (b[0] - mx) * .62, my + (b[1] - my) * .62 - 4)
    it = (mx + (tx - mx) * .82, my + (ty - my) * .82)
    di = (f'M{f(ia[0])},{f(ia[1])} C{f(ia[0] - 2)},{f(ia[1] - 34)} {f(it[0] - 8)},{f(it[1] + 22)} {f(it[0])},{f(it[1])} '
          f'C{f(it[0] + 8)},{f(it[1] + 26)} {f(ib[0] + 6)},{f(ib[1] - 30)} {f(ib[0])},{f(ib[1])} Z')
    blush = path(f'M{f(mx)},{f(my - 6)} Q{f((mx + it[0]) / 2 - 2)},{f((my + it[1]) / 2)} {f(it[0])},{f(it[1] + 14)}',
                 st(C['earIn'], 9) + ' opacity=".9"')
    o = fur(doc, d, dx=-4, dy=-3)
    o += path(di, f'fill="{C["cream"]}"') + blush
    # fur tufts at the inner ear base
    o += path(f'M{f(ia[0] + 3)},{f(ia[1] - 2)} l6,-10 l2,9 l6,-11 l2,10', st(C['cream'], 2.6))
    if ang:
        o = f'<g transform="rotate({f(ang)} {f(mx)} {f(my)})">{o}</g>'
    return o


def eye(cx, cy, k=1.0, mode='open', look=(0, 0)):
    """Big dark cartoon eye with catch-lights. modes: open, wide, look, closed, happy."""
    rx, ry = 11 * k, 13.5 * k
    o = ''
    if mode in ('open', 'wide', 'look'):
        if mode == 'wide':
            rx, ry = rx * 1.08, ry * 1.1
        x, y = cx + look[0], cy + look[1]
        o += ell(x, y, rx, ry, f'fill="{C["dark"]}"')
        o += ell(x - rx * 0.3, y - ry * 0.36, rx * 0.44, ry * 0.38, 'fill="#FFFFFF"')
        o += circ(x + rx * 0.4, y + ry * 0.42, rx * 0.18, 'fill="#FFFFFF"')
    elif mode == 'closed':
        o += path(f'M{f(cx - rx)},{f(cy)} Q{f(cx)},{f(cy + ry * 0.8)} {f(cx + rx)},{f(cy)}', st(C['dark'], 4.8 * k))
    elif mode == 'happy':
        o += path(f'M{f(cx - rx)},{f(cy + ry * 0.3)} Q{f(cx)},{f(cy - ry * 0.95)} {f(cx + rx)},{f(cy + ry * 0.3)}',
                  st(C['dark'], 5.2 * k))
    return o


def nose(nx, ny, k=1.0):
    d = (f'M{f(nx - 8 * k)},{f(ny - 3 * k)} Q{f(nx)},{f(ny - 8 * k)} {f(nx + 7 * k)},{f(ny - 3 * k)} '
         f'Q{f(nx + 6 * k)},{f(ny + 4 * k)} {f(nx - 1 * k)},{f(ny + 6 * k)} Q{f(nx - 8 * k)},{f(ny + 4 * k)} {f(nx - 8 * k)},{f(ny - 3 * k)} Z')
    return path(d, f'fill="{C["dark"]}"') + ell(nx - 2.5 * k, ny - 3 * k, 2.8 * k, 1.5 * k, 'fill="#FFFFFF" opacity=".85"')


def mouth(mode):
    nx, ny = NOSE
    mx, my = nx - 9, ny + 15
    line = C['line']
    stem = path(f'M{nx - 1},{ny + 6} Q{nx - 3},{my - 6} {mx + 1},{my - 2}', st(line, 3))
    if mode == 'closed':
        return stem + path(f'M{mx - 12},{my - 5} Q{mx - 6},{my + 3} {mx + 1},{my - 2} Q{mx + 6},{my + 2} {mx + 9},{my - 5}',
                           st(line, 3.2))
    if mode in ('talk', 'smile', 'big'):
        w, h = {'talk': (8, 13), 'smile': (11, 11), 'big': (13, 16)}[mode]
        top = my - (3 if mode == 'talk' else 5)
        cx = mx - 2
        d = (f'M{f(cx - w)},{f(top)} Q{f(cx)},{f(top + 3)} {f(cx + w)},{f(top - 2)} '
             f'Q{f(cx + w * 0.85)},{f(top + h)} {f(cx)},{f(top + h)} Q{f(cx - w * 0.9)},{f(top + h)} {f(cx - w)},{f(top)} Z')
        return (stem + path(d, fl(C['mouth'], line, 2.8))
                + ell(cx, top + h - h * 0.3, w * 0.55, h * 0.24, f'fill="{C["tongue"]}"'))
    if mode == 'o':
        return stem + ell(mx - 2, my + 3, 5, 6, fl(C['mouth'], line, 2.8))
    if mode == 'hmm':
        return stem + path(f'M{mx - 11},{my + 1} Q{mx - 5},{my - 4} {mx},{my + 1} Q{mx + 4},{my + 4} {mx + 9},{my - 1}',
                           st(line, 3.2))
    return stem


def hat(doc, ang=-7):
    """Straw sun hat sitting on the crown, brown band; the ears come up through two slits in the brim."""
    cx, cy = 152, 103
    o = ''
    brim = ell(cx, cy, 74, 15)
    o += doc.shaded(f'<ellipse cx="{cx}" cy="{cy}" rx="74" ry="15" {{a}}/>', C['hat'], C['hatDk'], C['hatLn'], dx=-6, dy=-5,
                    w=4, extra=''.join(path(f'M{f(cx + math.cos(t) * 42)},{f(cy + math.sin(t) * 9)} '
                                            f'L{f(cx + math.cos(t) * 70)},{f(cy + math.sin(t) * 14)}',
                                            st(C['hatDk'], 1.8) + ' opacity=".55"')
                                       for t in [i * math.pi / 9 for i in range(18)]))
    crown = f'M{cx - 38},{cy + 2} C{cx - 40},{cy - 40} {cx + 40},{cy - 40} {cx + 38},{cy + 2} Q{cx},{cy + 9} {cx - 38},{cy + 2} Z'
    weave = ''.join(path(f'M{cx - 44},{y} Q{cx},{y + 5} {cx + 44},{y}', st(C['hatDk'], 1.8) + ' opacity=".5"')
                    for y in (cy - 26, cy - 18))
    o += doc.shaded(f'<path d="{crown}" {{a}}/>', C['hat'], C['hatDk'], C['hatLn'], dx=-7, dy=-5, w=4,
                    extra=weave + path(f'M{cx - 42},{cy - 8} Q{cx},{cy + 1} {cx + 42},{cy - 8} L{cx + 42},{cy + 2} '
                                       f'Q{cx},{cy + 11} {cx - 42},{cy + 2} Z', f'fill="{C["band"]}"')
                    + path(f'M{cx - 40},{cy - 5} Q{cx},{cy + 3} {cx + 40},{cy - 5}', st('#B07A52', 2) + ' opacity=".8"'),
                    hi=hi_ell(cx - 18, cy - 24, 10, 5, -20, .55))
    return f'<g transform="rotate({ang} {cx} {cy})">{o}</g>'


def head(doc, eyes='open', mo='closed', look=(0, 0), ears=(0, 0), brows=None):
    o = ear(doc, *EAR_F, ang=ears[1])
    o += ear(doc, *EAR_N, ang=ears[0])
    hd = ptsd(HEAD_PTS)
    tpl = f'<path d="{hd}" {{a}}/>'
    # cream face mask (lower face + round the eyes) and the snout, clipped inside the head
    mask = (path('M96,168 C112,150 134,156 150,164 C168,150 196,150 214,160 L214,210 L80,210 Z', f'fill="{C["cream"]}"')
            + ell(EYE_N[0] + 2, EYE_N[1] + 6, 21, 19, f'fill="{C["cream"]}" opacity=".7"')
            + ell(EYE_F[0] + 2, EYE_F[1] + 5, 16, 16, f'fill="{C["cream"]}" opacity=".7"'))
    o += doc.shaded(tpl, C['fur'], C['furSh'], C['line'], dx=-12, dy=-10, extra=mask, hi=hi_ell(112, 116, 16, 8, -40, .5))
    # cheek fluff tufts (back cheek)
    o += path('M95,172 L84,178 L94,182 L86,190 L102,188', fl(C['cream'], C['line'], 3.4))
    o += path('M97,174 L104,186', st(C['cream'], 5))
    # snout
    mx, my, mrx, mry = MUZ
    mt = (f'<path d="M184,148 C198,142 220,142 230,152 C236,160 232,172 220,176 C206,180 190,178 182,172 Z" {{a}}/>')
    o += doc.shaded(mt, C['cream'], C['creamSh'], C['line'], dx=-4, dy=-4, w=3.4)
    # cheeks
    o += ell(122, 168, 12, 7.5, f'fill="{C["blush"]}" opacity=".85"')
    o += ell(180, 166, 7, 5, f'fill="{C["blush"]}" opacity=".85"')
    # tiny tear streaks (a fennec mark), very soft
    o += eye(*EYE_N, k=1.0, mode=eyes, look=look)
    o += eye(*EYE_F, k=0.86, mode=eyes, look=(look[0] * .8, look[1] * .8))
    if brows:
        for (cx, cy), lift, k in ((EYE_N, brows[0], 1.0), (EYE_F, brows[1], 0.86)):
            y = cy - 13.5 * k - 8 - lift
            o += path(f'M{f(cx - 8 * k)},{f(y + 3)} Q{f(cx)},{f(y - 3)} {f(cx + 8 * k)},{f(y + 3)}', st(C['line'], 3.4))
    o += nose(*NOSE) + mouth(mo)
    for (x, y) in ((208, 164), (202, 168), (212, 170)):
        o += circ(x, y, 1.3, f'fill="{C["line"]}" opacity=".5"')
    o += hat(doc)
    return o


def arm_d(L):
    """Slim fox arm hanging down from the shoulder (0,0); a round paw (r 13) at the end, tip at y = L + 8."""
    return (f'M-11,-5 C-12,{f(L * .45)} -10,{f(L - 12)} -12,{f(L - 5)} A13,13 0 1 0 12,{f(L - 5)} '
            f'C10,{f(L - 12)} 12,{f(L * .45)} 11,-5 C6,-13 -6,-13 -11,-5 Z')


def arm(doc, sh, ang, L, palm=False, finger=False):
    """ang 0 = hanging down; > 0 swings the paw to the viewer's LEFT, < 0 to the RIGHT. palm = show the pads."""
    tf = f'translate({f(sh[0])},{f(sh[1])}) rotate({f(ang)})'
    o = ''
    if finger:
        o += f'<g transform="{tf}">' + rect(-5.5, L + 2, 11, 22, 5.5, fl(C['paw'], C['line'], 3.4)) + '</g>'
    tpl = f'<path d="{arm_d(L)}" transform="{tf}" {{a}}/>'
    pawc = f'<g transform="{tf}">' + ell(0, L + 1, 15, 12, f'fill="{C["paw"]}"') + '</g>'
    hi = f'<path d="M-5,0 C-7,{f(L * .35)} -7,{f(L * .6)} -6,{f(L - 10)}" transform="{tf}" {st("#FFFFFF", 3.6)} opacity=".45"/>'
    o += doc.shaded(tpl, C['fur'], C['furSh'], C['line'], dx=-5, dy=-4, hi=hi, extra=pawc)
    if palm:
        o += (f'<g transform="{tf}" fill="{C["pad"]}">' + ell(0, L + 2, 6, 5) + circ(-7, L - 6, 2.7)
              + circ(0, L - 8.5, 2.7) + circ(7, L - 6, 2.7) + '</g>')
    elif not finger:
        o += (f'<g transform="{tf}">' + path(f'M-4,{f(L + 7)} L-3.5,{f(L + 1)} M4,{f(L + 7)} L3.5,{f(L + 1)}',
                                              st(C['line'], 2.2) + ' opacity=".7"') + '</g>')
    return o


def paw_pt(sh, ang, L, tip=0):
    x, y = rot(0, L + tip, ang)
    return sh[0] + x, sh[1] + y


TAIL_SPINE = [(114, 262), (86, 274), (58, 268), (40, 248), (36, 222), (46, 198)]
TAIL_W = [10, 18, 25, 27, 24, 16]


def body(doc):
    o = ''
    o += tail(doc, TAIL_SPINE, TAIL_W)
    # feet (toes to the right), paw colour
    for (cx, cy, rx, ry, a) in ((122, 281, 23, 11, 3), (178, 281, 27, 11.5, -2)):
        o += doc.shaded(f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" transform="rotate({a} {cx} {cy})" {{a}}/>',
                        C['paw'], C['furSh'], C['line'], dx=-4, dy=-5)
    bd = ptsd([(118, 184), (104, 208), (98, 238), (102, 266), (120, 285), (150, 289), (180, 285), (198, 266),
               (204, 238), (198, 208), (184, 184), (150, 176)])
    chest = (path('M136,192 C130,226 134,262 152,280 C176,280 192,258 192,232 C192,210 182,196 170,190 Z',
                  f'fill="{C["cream"]}"'))
    o += doc.shaded(f'<path d="{bd}" {{a}}/>', C['fur'], C['furSh'], C['line'], dx=-12, dy=-8, extra=chest,
                    hi=hi_ell(112, 226, 8, 15, 12, .45))
    for x in (194, 201):
        o += path(f'M{x},{278} Q{x + 3},{282} {x},{287}', st(C['line'], 2.2) + ' opacity=".7"')
    o += path('M148,264 Q152,278 149,287', st(C['furSh'], 3))
    # chest fluff under the chin
    o += path('M140,190 L146,202 L152,192 L158,204 L164,192 L170,203 L176,190', fl(C['cream'], C['cream'], 2))
    return o


A_F = (SH_F, 18, 30, False, False)
A_N = (SH_N, -8, 30, False, False)
UP_N = ((192, 206), -136, 70, True, False)      # raised near paw beside the snout (behind the head)
UP_F = ((114, 208), 140, 66, True, False)       # raised far paw left of the head
POSES = {
    #            eyes      mouth     far arm                         near arm                              tilt  ears       look     brows
    'idle':     ('open',  'closed', A_F,                            A_N,                                  0,  (0, 0),    (0, 1),  None),
    'blink':    ('closed', 'closed', A_F,                           A_N,                                  0,  (0, 0),    (0, 1),  None),
    'talk':     ('open',  'talk',   (SH_F, 28, 30, False, False),   (SH_N, -24, 30, False, False),        0,  (0, 0),    (0, 1),  None),
    'happy':    ('wide',  'big',    (SH_F, 48, 31, False, False),   (SH_N, -58, 31, True, False),         0,  (-4, 4),   (0, 0),  None),
    'cheer':    ('happy', 'big',    UP_F,                           UP_N,                                 0,  (-6, 6),   (0, 0),  None),
    'think':    ('look',  'hmm',    A_F,                            ((186, 214), -162, 34, False, False), 5,  (2, 8),    (4, -5), None),
    'oops':     ('wide',  'o',      ((114, 208), 146, 60, False, False), A_N,                             -6, (-14, 10), (-2, 0), (6, 2)),
    'wave':     ('open',  'smile',  A_F,                            UP_N,                                 0,  (0, 0),    (0, 1),  None),
    'point':    ('look',  'talk',   A_F,                            ((190, 212), -110, 38, False, True),  0,  (0, 4),    (4, -3), None),
    'dig':      ('wide',  'big',    A_F,                            ((190, 212), -102, 54, True, False),  0,  (-3, 5),   (3, -2), None),
    'full_wave': ('wide', 'smile',  UP_F,                           (SH_N, -56, 31, False, False),        0,  (0, 0),    (0, 0),  None),
}
BEHIND_HEAD = ('cheer', 'wave', 'oops', 'full_wave')


def shell(cx, cy, s, ang=0):
    """A cream-peach scallop shell standing up, bottom centre (cx, cy), height s."""
    w = s * 1.05
    d = (f'M{f(cx - w * .12)},{f(cy)} L{f(cx - w * .5)},{f(cy - s * .55)} C{f(cx - w * .5)},{f(cy - s * 1.05)} '
         f'{f(cx + w * .5)},{f(cy - s * 1.05)} {f(cx + w * .5)},{f(cy - s * .55)} L{f(cx + w * .12)},{f(cy)} Z')
    o = path(d, fl(SHELL['fill'], SHELL['line'], 3))
    for i in range(-2, 3):
        o += path(f'M{f(cx + i * w * .04)},{f(cy - 2)} L{f(cx + i * w * .2)},{f(cy - s * .86)}', st(SHELL['rid'], 2.4))
    o += rect(cx - w * .2, cy - s * .12, w * .4, s * .14, 2, fl(SHELL['fill'], SHELL['line'], 2.4))
    o += ell(cx - w * .2, cy - s * .7, w * .08, s * .05, 'fill="#FFFFFF" opacity=".7"')
    if ang:
        o = f'<g transform="rotate({ang} {f(cx)} {f(cy)})">{o}</g>'
    return o


def swirl(cx, cy, r):
    """Motion swirl lines round a circling paw (sandy cream, not an answer colour)."""
    o = ''
    for k, op in ((1.0, .9), (1.35, .6)):
        rr = r * k
        o += path(f'M{f(cx - rr)},{f(cy)} A{f(rr)},{f(rr * .8)} 0 1 1 {f(cx + rr * .2)},{f(cy + rr * .78)}',
                  st('#C9A46A', 3.6) + f' opacity="{op}"')
    o += path(f'M{f(cx + r * .2)},{f(cy + r * .78)} l-9,-2 m9,2 l-4,8', st('#C9A46A', 3.6))
    for (x, y, rr) in ((cx + r * 1.3, cy - r * .9, 3.2), (cx + r * 1.6, cy + r * .2, 2.4), (cx - r * .6, cy - r * 1.3, 2.6)):
        o += circ(x, y, rr, fl(SAND['fill'], SAND['line'], 1.6))
    return o


def sasa(doc, pose):
    eyes, mo, aF, aN, tilt, ears, look, brows = POSES[pose]
    o = ''
    behind = pose in BEHIND_HEAD
    if not behind or aF[1] <= 90:
        o += arm(doc, *aF)
    if behind and aF[1] > 90:
        o += arm(doc, *aF)
    if behind and aN[1] < -90:
        o += arm(doc, *aN)
    o += body(doc)
    h = head(doc, eyes, mo, look, ears, brows)
    if tilt:
        h = f'<g transform="rotate({tilt} {NECK[0]} {NECK[1]})">{h}</g>'
    o += h
    if not (behind and aN[1] < -90):
        o += arm(doc, *aN)
    if pose == 'dig':
        px, py = paw_pt(*aN[:3])
        o += swirl(px + 14, py - 30, 20)
    if pose == 'full_wave':
        px, py = paw_pt(*aN[:3])
        o += shell(px + 4, py - 8, 40, 8)
    if pose == 'oops':
        o += path('M250,64 C250,52 270,52 270,64 C270,72 260,72 260,80', st(C['line'], 5))
        o += circ(260, 90, 3.6, f'fill="{C["line"]}"')
    if pose in ('cheer', 'happy'):
        for (x, y, s) in ((262, 96, 9), (22, 120, 8), (248, 40, 6)):
            o += sparkle(x, y, s)
    return o


# ======================================================================= JUMP (pounce leap)
def jump(doc):
    o = ''
    # tail streaming back (left, a little up)
    o += tail(doc, [(92, 168), (66, 152), (42, 140), (22, 134), (8, 126)], [13, 18, 20, 18, 13], tipk=.4)
    # hind legs trailing (left-down), soles showing
    for (sx, sy, a, L) in ((104, 186, 62, 50), (116, 192, 74, 46)):
        tf = f'translate({sx},{sy}) rotate({a})'
        d = f'M-13,-6 C-14,{L * .5} -10,{L - 8} -11,{L} A12,14 0 1 0 11,{L} C10,{L - 8} 14,{L * .5} 13,-6 Z'
        o += doc.shaded(f'<path d="{d}" transform="{tf}" {{a}}/>', C['fur'], C['furSh'], C['line'], dx=-4, dy=-4,
                        extra=f'<g transform="{tf}">' + ell(0, L + 4, 14, 12, f'fill="{C["paw"]}"') + '</g>')
        o += (f'<g transform="{tf}" fill="{C["pad"]}">' + ell(0, L + 6, 5.5, 4.5) + circ(-6, L - 2, 2.4)
              + circ(0, L - 4, 2.4) + circ(6, L - 2, 2.4) + '</g>')
    # body stretched in an arc (back up, belly down), cream belly
    bd = ptsd([(84, 172), (100, 150), (140, 138), (180, 142), (206, 158), (212, 180), (196, 196), (150, 200), (108, 194)])
    belly = path('M104,196 C130,186 168,184 210,174 L216,210 L96,210 Z', f'fill="{C["cream"]}"')
    o += doc.shaded(f'<path d="{bd}" {{a}}/>', C['fur'], C['furSh'], C['line'], dx=-8, dy=-10, extra=belly,
                    hi=hi_ell(130, 152, 22, 6, -8, .5))
    # far front leg (behind the near one), both reaching forward-down to the right, paws together
    for (sx, sy, a, L) in ((196, 178, -58, 52), (206, 184, -50, 54)):
        o += arm(doc, (sx, sy), a, L)
    # head: the standing head, smaller, tipped forward, ears swept back
    h = head(doc, 'happy', 'big', (0, 0), (-38, -30))
    o += f'<g transform="translate(214,130) rotate(12) scale(.82) translate(-152,-150)">{h}</g>'
    # speed lines behind
    for (x, y, L) in ((48, 176, 28), (40, 196, 20), (60, 112, 22)):
        o += path(f'M{x},{y} l-{L},0', st('#C9A46A', 3.6) + ' opacity=".7"')
    return o


# ======================================================================= DIVE (head-first in the sand)
def dive(doc):
    o = ''
    cx, cy = 150, 274
    # back of the sand ring + the dark hole
    o += ell(cx, cy, 80, 18, fl(SAND['fill'], SAND['line'], 4))
    o += ell(cx, cy - 1, 50, 10, f'fill="{SAND["holeDk"]}"')
    # tail high, a fluffy S-curve, dark tip
    o += tail(doc, [(150, 212), (162, 180), (178, 150), (182, 118), (170, 88), (150, 70)], [14, 24, 30, 30, 26, 17], tipk=.34)
    # hind legs kicking up and out (soles up, pads showing)
    for (sx, sy, a, L) in ((122, 232, 132, 46), (178, 232, -132, 46)):
        tf = f'translate({sx},{sy}) rotate({a})'
        d = f'M-15,-6 C-16,{L * .5} -11,{L - 8} -12,{L} A13,15 0 1 0 12,{L} C11,{L - 8} 16,{L * .5} 15,-6 Z'
        o += doc.shaded(f'<path d="{d}" transform="{tf}" {{a}}/>', C['fur'], C['furSh'], C['line'], dx=-4, dy=-4,
                        extra=f'<g transform="{tf}">' + ell(0, L + 5, 15, 13, f'fill="{C["paw"]}"') + '</g>')
        o += (f'<g transform="{tf}" fill="{C["pad"]}">' + ell(0, L + 7, 6, 5) + circ(-7, L - 2, 2.6)
              + circ(0, L - 4.5, 2.6) + circ(7, L - 2, 2.6) + '</g>')
    # the hind half: a round rump sticking up out of the hole
    bd = ptsd([(104, 280), (100, 248), (110, 218), (132, 200), (168, 200), (190, 218), (200, 248), (196, 280)])
    thighs = (ell(122, 262, 13, 22, f'fill="{C["cream"]}" opacity=".85"')
              + ell(178, 262, 13, 22, f'fill="{C["cream"]}" opacity=".85"'))
    o += doc.shaded(f'<path d="{bd}" {{a}}/>', C['fur'], C['furSh'], C['line'], dx=-8, dy=-8, extra=thighs,
                    hi=hi_ell(126, 222, 14, 7, -30, .5))
    # front lip of the sand ring over her middle
    lip = f'M{cx - 80},{cy} C{cx - 78},{cy + 22} {cx + 78},{cy + 22} {cx + 80},{cy} C{cx + 60},{cy + 2} {cx + 40},{cy - 4} {cx + 30},{cy - 2} ' \
          f'C{cx + 20},{cy + 8} {cx - 20},{cy + 8} {cx - 30},{cy - 2} C{cx - 40},{cy - 4} {cx - 60},{cy + 2} {cx - 80},{cy} Z'
    o += doc.shaded(f'<path d="{lip}" {{a}}/>', SAND['fill'], SAND['sh'], SAND['line'], dx=-6, dy=-3, w=4,
                    hi=path(f'M{cx - 64},{cy + 6} Q{cx - 40},{cy + 12} {cx - 20},{cy + 10}', st(SAND['hi'], 3.4)))
    for (x, y) in ((cx - 50, cy + 12), (cx + 46, cy + 11)):
        o += path(f'M{x - 8},{y} q8,-3 16,0', st(SAND['rip'], 2.4))
    # flying sand bits
    for (x, y, r) in ((66, 232, 6), (52, 210, 4), (238, 228, 6), (252, 204, 4.5), (90, 196, 3.5), (214, 186, 3.5)):
        o += circ(x, y, r, fl(SAND['fill'], SAND['line'], 2))
    # her straw hat fell off onto the sand (left)
    hd = Doc(doc.prefix + 'h')
    hh = hat(hd, 0)
    doc.defs.extend(hd.defs)
    o += f'<g transform="translate(46,262) rotate(-14) scale(.42) translate(-152,-100)">{hh}</g>'
    return o


# ======================================================================= MEERKAT (160 x 140)
M = {'fur': '#C9B08E', 'sh': '#A58D6C', 'line': '#6E5B43', 'belly': '#E8D9BE', 'patch': '#5A4632', 'eye': '#2A2220',
     'nose': '#3E302A', 'blush': '#EDB9A6'}


def meerkat(happy=False):
    d = Doc('m' if not happy else 'k')
    o = ''
    # burrow: sand ring with a dark hole
    o += ell(80, 120, 72, 17, fl(SAND['fill'], SAND['line'], 3.6))
    o += ell(80, 117, 44, 9, f'fill="{SAND["holeDk"]}"')
    o += ell(80, 115, 40, 5, f'fill="{SAND["hole"]}" opacity=".6"')
    # body (slim, upright) clipped to above the hole lip
    cid = d.clip(rect(0, 0, 160, 117) + ell(80, 117, 44, 9))
    bd = ptsd([(58, 120), (56, 88), (62, 62), (80, 54), (98, 62), (104, 88), (102, 120)])
    belly = ell(84, 96, 13, 26, f'fill="{M["belly"]}"')
    o += f'<g clip-path="url(#{cid})">'
    o += d.shaded(f'<path d="{bd}" {{a}}/>', M['fur'], M['sh'], M['line'], dx=-5, dy=-4, w=3.4, extra=belly,
                  hi=hi_ell(66, 80, 4, 10, 6, .45))
    o += '</g>'
    # head (rounded, slightly pointed snout to the front)
    hd = ptsd([(56, 36), (64, 20), (80, 15), (96, 20), (104, 36), (98, 50), (86, 58), (74, 58), (62, 50)])
    o += d.shaded(f'<path d="{hd}" {{a}}/>', M['fur'], M['sh'], M['line'], dx=-4, dy=-4, w=3.4,
                  extra=ell(80, 48, 15, 11, f'fill="{M["belly"]}"'), hi=hi_ell(66, 24, 7, 3.5, -30, .5))
    # small round dark ears
    for x in (56, 104):
        o += circ(x, 28, 6.5, fl(M['patch'], M['line'], 2.6))
    # dark eye patches + eyes
    for x in (69, 91):
        o += ell(x, 34, 8.5, 9.5, f'fill="{M["patch"]}" transform="rotate({-12 if x < 80 else 12} {x} 34)"')
        if happy:
            o += path(f'M{x - 6},{37} Q{x},{28} {x + 6},{37}', st('#FFF4E2', 3.6))
        else:
            o += circ(x, 34, 5.4, f'fill="{M["eye"]}"') + circ(x - 1.8, 32, 2.2, 'fill="#FFFFFF"') + circ(x + 2, 36.5, 1, 'fill="#FFFFFF"')
    o += ell(64, 46, 5, 3, f'fill="{M["blush"]}" opacity=".85"') + ell(96, 46, 5, 3, f'fill="{M["blush"]}" opacity=".85"')
    # nose + mouth
    o += path('M75,44 Q80,41 85,44 Q83,49 80,49 Q77,49 75,44 Z', f'fill="{M["nose"]}"')
    if happy:
        o += path('M74,51 Q80,59 86,51 Z', fl('#7A3A36', M['line'], 1.8))
    else:
        o += path('M76,52 Q80,55 84,52', st(M['line'], 2))
    # paws: held in front of the chest (or one waving)
    if happy:
        o += path('M65,66 C63,74 70,80 75,86', st(M['line'], 9.4)) + path('M65,66 C63,74 70,80 75,86', st(M['fur'], 5.2))
        o += circ(75, 87, 3.4, fl(M['patch'], M['line'], 1.6))
        o += d.shaded('<path d="M98,74 C108,66 116,54 120,42 C124,40 128,44 126,48 C122,60 112,72 104,80 Z" {a}/>',
                      M['fur'], M['sh'], M['line'], dx=-1, dy=-1, w=2.8)
        for (x, y, s) in ((134, 34, 6), (26, 50, 5)):
            o += sparkle(x, y, s)
        o += path('M130,46 q6,4 6,10 M132,36 q8,0 12,6', st(M['line'], 2) + ' opacity=".55"')
    else:
        for sgn in (-1, 1):
            x0 = 80 + sgn * 15
            o += path(f'M{x0},66 C{x0 + sgn * 2},74 {80 + sgn * 9},80 {80 + sgn * 5},86', st(M['line'], 9.4))
            o += path(f'M{x0},66 C{x0 + sgn * 2},74 {80 + sgn * 9},80 {80 + sgn * 5},86', st(M['fur'], 5.2))
            o += circ(80 + sgn * 5, 87, 3.4, fl(M['patch'], M['line'], 1.6))
    # front lip of the burrow
    o += path('M36,120 Q80,134 124,120', st(SAND['line'], 3.2))
    o += path('M42,124 Q80,136 118,124', st(SAND['sh'], 3) + ' opacity=".8"')
    for (x, y, r) in ((20, 112, 3.2), (140, 110, 2.8), (128, 128, 2.4)):
        o += circ(x, y, r, fl(SAND['fill'], SAND['line'], 1.6))
    return svg(160, 140, o, d.defs_str())


# ======================================================================= DOVE (200 x 140)
T = {'body': '#FFFFFF', 'sh': '#E6E9EE', 'line': '#8A94A0', 'tipw': '#C3C8D0', 'beak': '#E6A98C', 'beakLn': '#B07A62',
     'eye': '#2F2A30'}


def dove_wing(d, up, far):
    if up:
        pts = [(102, 64), (98, 42), (86, 22), (66, 8), (54, 10), (52, 20), (58, 36), (68, 50), (80, 62)]
    else:
        pts = [(104, 70), (98, 90), (88, 106), (72, 120), (58, 122), (56, 110), (64, 96), (74, 82), (84, 72)]
    if far:
        pts = [(x * .55 + 58, y * .8 + (8 if up else 14)) for (x, y) in pts]
    dd = ptsd(pts)
    tipc = T['tipw']
    tx, ty = pts[4]
    tip = ell(tx, ty, 18 if not far else 11, 16 if not far else 11, f'fill="{tipc}"')
    feathers = ''
    if not far:
        fp = ([(66, 26, 78, 34), (70, 40, 84, 46)] if up else [(70, 104, 82, 98), (78, 88, 90, 84)])
        feathers = ''.join(path(f'M{x0},{y0} L{x1},{y1}', st(T['line'], 1.8) + ' opacity=".5"') for (x0, y0, x1, y1) in fp)
    col = T['body'] if not far else T['sh']
    return d.shaded(f'<path d="{dd}" {{a}}/>', col, T['sh'] if not far else '#D2D7DE', T['line'], dx=-2, dy=-2, w=3,
                    extra=tip + feathers)


def dove(flap=False):
    d = Doc('d' if not flap else 'e')
    up = not flap
    o = dove_wing(d, up, True)
    # fan tail (left)
    o += d.shaded('<path d="M58,72 L22,58 C18,66 18,80 22,88 L58,80 Z" {a}/>', T['body'], T['sh'], T['line'], dx=-2, dy=-2, w=3,
                  extra=path('M22,58 C18,66 18,80 22,88 L30,86 C27,78 27,68 30,60 Z', f'fill="{T["tipw"]}"'))
    # body: plump teardrop
    bd = 'M50,76 C62,58 100,50 128,54 C146,56 156,66 154,78 C150,92 126,96 104,94 C80,92 60,88 50,76 Z'
    o += d.shaded(f'<path d="{bd}" {{a}}/>', T['body'], T['sh'], T['line'], dx=-3, dy=-5, w=3.4)
    # head
    o += d.shaded('<circle cx="146" cy="54" r="19" {a}/>', T['body'], T['sh'], T['line'], dx=-3, dy=-3, w=3.4,
                  hi=hi_ell(140, 44, 6, 3.5, -30, .9))
    o += path('M162,52 L180,57 L162,62 Z', fl(T['beak'], T['beakLn'], 2.2))
    o += circ(152, 50, 4.8, f'fill="{T["eye"]}"') + circ(150.4, 48.4, 1.8, 'fill="#FFFFFF"')
    o += ell(150, 63, 5, 3, 'fill="#F3BFB2" opacity=".8"')
    o += path('M100,94 l-4,8 M108,94 l-3,8', st(T['beak'], 3.4))
    o += dove_wing(d, up, False)
    return svg(200, 140, o, d.defs_str())


# ======================================================================= ICON (512, full bleed)
def bucket(cx, cy, s):
    """A red sand bucket, bottom centre (cx, cy), height s. Answer red base/dark/light."""
    r, dk, lt = '#E84A4A', '#A8282E', '#F7A0A0'
    tw, bw = s * .92, s * .66
    o = ''
    # handle arching over the top
    o += path(f'M{f(cx - tw * .46)},{f(cy - s * .9)} C{f(cx - tw * .46)},{f(cy - s * 1.6)} {f(cx + tw * .46)},{f(cy - s * 1.6)} '
              f'{f(cx + tw * .46)},{f(cy - s * .9)}', st(dk, s * .07))
    body = (f'M{f(cx - tw / 2)},{f(cy - s * .9)} L{f(cx + tw / 2)},{f(cy - s * .9)} L{f(cx + bw / 2)},{f(cy)} '
            f'Q{f(cx)},{f(cy + s * .06)} {f(cx - bw / 2)},{f(cy)} Z')
    o += path(body, fl(r, dk, 5))
    o += path(f'M{f(cx + tw * .18)},{f(cy - s * .86)} L{f(cx + bw * .2)},{f(cy - 2)} L{f(cx + bw / 2)},{f(cy - 2)} '
              f'L{f(cx + tw / 2)},{f(cy - s * .86)} Z', f'fill="{dk}" opacity=".35"')
    o += path(f'M{f(cx - tw * .34)},{f(cy - s * .78)} L{f(cx - bw * .3)},{f(cy - s * .12)}', st('#FFFFFF', s * .06) + ' opacity=".45"')
    # embossed star
    sx, sy, sr = cx + s * .02, cy - s * .45, s * .16
    pts = []
    for i in range(10):
        a = -math.pi / 2 + i * math.pi / 5
        rr = sr if i % 2 == 0 else sr * .45
        pts.append(f'{f(sx + math.cos(a) * rr)},{f(sy + math.sin(a) * rr)}')
    o += f'<polygon points="{" ".join(pts)}" fill="{lt}" stroke="{dk}" stroke-width="2.4" stroke-linejoin="round"/>'
    # rolled rim
    o += rect(cx - tw * .54, cy - s * 1.0, tw * 1.08, s * .16, s * .08, fl(r, dk, 5))
    o += path(f'M{f(cx - tw * .44)},{f(cy - s * .95)} L{f(cx + tw * .3)},{f(cy - s * .95)}', st(lt, s * .04))
    return o


def palm_leaf(x, y, ang, L, col='#5E8C4A', lt='#8DB26B'):
    o = f'<g transform="translate({x},{y}) rotate({ang})">'
    o += path(f'M0,0 C{L * .3},-{L * .16} {L * .7},-{L * .14} {L},{L * .08} C{L * .7},{L * .02} {L * .3},{L * .06} 0,0 Z', fl(col, '#3F6634', 4))
    for i in range(1, 8):
        t = i / 8
        bx, by = L * t, -L * .12 * math.sin(t * math.pi) + L * .08 * t * t
        o += path(f'M{f(bx)},{f(by)} l{f(L * .09)},{f(L * (.2 - .1 * t))}', st(col, L * .07))
        o += path(f'M{f(bx)},{f(by)} l{f(L * .1)},-{f(L * (.16 - .08 * t))}', st(lt, L * .06))
    o += path(f'M0,0 C{L * .3},-{L * .16} {L * .7},-{L * .14} {L},{L * .08}', st('#3F6634', 3))
    return o + '</g>'


def icon():
    d = Doc('i')
    d.defs.append('<linearGradient id="isky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7FC9EE"/>'
                  '<stop offset=".7" stop-color="#F7E9C4"/><stop offset="1" stop-color="#F7E2B4"/></linearGradient>')
    d.defs.append('<filter id="iglow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="14"/></filter>')
    o = rect(0, 0, 512, 512, 0, 'fill="url(#isky)"')
    # sun glow
    o += circ(300, 70, 60, 'fill="#FFF1B8" opacity=".9" filter="url(#iglow)"')
    o += circ(300, 70, 36, 'fill="#FFE9A0"')
    # far dunes
    o += path('M-10,360 C80,316 170,320 260,350 C340,312 440,306 530,336 L530,530 L-10,530 Z', 'fill="#E9CC93"')
    # palm leaves from the top-left corner
    for (a, L) in ((4, 200), (32, 180), (60, 140), (-16, 170)):
        o += palm_leaf(-24, -14, a, L)
    # the water spring (right) behind the dune: a jet with a splashing crown
    jx, jy, jh = 392, 448, 168
    o += path(f'M{jx - 22},{jy} C{jx - 16},{jy - 60} {jx - 14},{jy - 110} {jx - 12},{jy - jh} L{jx + 12},{jy - jh} '
              f'C{jx + 14},{jy - 110} {jx + 16},{jy - 60} {jx + 22},{jy} Z', fl(WATER['lt'], WATER['deep'], 4))
    o += path(f'M{jx - 4},{jy - 14} C{jx - 5},{jy - 70} {jx - 5},{jy - 110} {jx - 3},{jy - jh + 6}', st(WATER['foam'], 6) + ' opacity=".9"')
    crown = ptsd([(jx - 34, jy - jh + 6), (jx - 30, jy - jh - 14), (jx - 14, jy - jh - 26), (jx, jy - jh - 34),
                  (jx + 14, jy - jh - 26), (jx + 30, jy - jh - 14), (jx + 34, jy - jh + 6), (jx, jy - jh + 2)])
    o += path(crown, fl(WATER['lt'], WATER['deep'], 4))
    o += path(f'M{jx - 18},{jy - jh - 16} Q{jx - 6},{jy - jh - 28} {jx + 8},{jy - jh - 24}', st(WATER['foam'], 5))
    for (x, y, r) in ((jx - 48, jy - jh + 6, 7), (jx + 48, jy - jh + 8, 7), (jx - 54, jy - jh + 40, 5.5),
                      (jx + 54, jy - jh + 42, 5.5), (jx - 24, jy - jh - 52, 5), (jx + 26, jy - jh - 50, 5)):
        o += path(f'M{f(x)},{f(y - r * 1.5)} Q{f(x + r)},{f(y - r * .2)} {f(x)},{f(y + r)} Q{f(x - r)},{f(y - r * .2)} {f(x)},{f(y - r * 1.5)} Z',
                  fl(WATER['lt'], WATER['deep'], 2.6))
    # the found red bucket riding on top of the jet
    o += bucket(jx, jy - jh - 14, 104)
    for (x, y, sz) in ((jx - 76, jy - jh - 110, 13), (jx + 80, jy - jh - 70, 16), (jx + 52, jy - jh - 190, 10)):
        o += sparkle(x, y, sz)
    # Sasa cheering beside it (the cheer frame, feet hidden in the dune)
    n = Doc('j')
    K, X, Y = 1.36, 170, 502
    d.defs.extend([])
    g = sasa(n, 'cheer')
    d.defs.extend(n.defs)
    o += f'<g transform="translate({X},{Y}) scale({K}) translate(-150,-292)">{g}</g>'
    # sand dune in front
    dune = 'M-10,450 C60,412 150,408 230,434 C300,418 380,404 440,418 C480,428 506,440 530,436 L530,530 L-10,530 Z'
    o += d.shaded(f'<path d="{dune}" {{a}}/>', SAND['fill'], SAND['sh'], SAND['line'], dx=-14, dy=-12, w=5,
                  hi=path('M30,444 C80,424 140,422 190,434', st(SAND['hi'], 8) + ' opacity=".9"'))
    o += ell(jx, jy + 10, 44, 11, fl(WATER['mid'], WATER['deep'], 4))
    o += ell(jx - 8, jy + 7, 22, 4, f'fill="{WATER["lt"]}"')
    for (x, y) in ((90, 486), (300, 474), (440, 492)):
        o += path(f'M{x - 18},{y} q18,-7 36,0', st(SAND['rip'], 4))
    return svg(512, 512, o, d.defs_str())


def write_sasa():
    for p in POSES:
        d = Doc('s')
        write(f'characters/sasa_{p}.svg', svg(300, 300, sasa(d, p), d.defs_str()))
    d = Doc('s')
    write('characters/sasa_jump.svg', svg(300, 300, jump(d), d.defs_str()))
    d = Doc('s')
    write('characters/sasa_dive.svg', svg(300, 300, dive(d), d.defs_str()))
    old = os.path.join(OUT, 'characters', 'sasa_slide.svg')
    if os.path.exists(old):
        os.remove(old)


def main():
    write_sasa()
    write('characters/meerkat.svg', meerkat(False))
    write('characters/meerkat_happy.svg', meerkat(True))
    write('characters/dove.svg', dove(False))
    write('characters/dove_flap.svg', dove(True))
    write('icon.svg', icon())
    print('sasa art written to', OUT)


if __name__ == '__main__':
    main()
