#!/usr/bin/env python3
"""Character art generator for Bon's Treasure Trails (character artist A). 100 % original vector art.

Writes (relative to game/assets/default/):
  characters/bon_{idle,blink,talk,happy,cheer,think,oops,wave,point,splash,title}.svg
        0 0 300 300, FEET ANCHOR (150,292). Bon = a tiny, chubby sea-foam-mint baby dragon with a cream muzzle and
        belly, cream-gold horn nubs + 3 soft back spikes, small pale-mint wings, a curly tail with a heart tip and a
        navy polka-dot pirate bandana. 3/4 view facing RIGHT, eyes on the child. Body / feet / tail / spikes are
        identical in every standing frame; only the face, arms, wings and a small head tilt change.
        splash = the loop-the-loop pose: airborne (whole dragon raised, feet tucked), wings spread, joyful.
        title  = waving (far arm) and holding a small rolled treasure map (near paw), a gold star twinkle.
  characters/bon_fly.svg, bon_fly2.svg
        0 0 300 300, CENTRE ANCHOR (150,150): flying, body leaning forward-down, tail streaming behind, mouth a little
        open (breath point in bon_hand.json "mouth"); fly = wings up, fly2 = wings down.
        docs/art/bon_hand.json: the paw (claw) tip per frame ([x, y] in the 300 viewBox) for hints, + mouth, flyAnchor.
  characters/seagull.svg, seagull_flap.svg   0 0 140 100, centre anchor (70,50), facing right (flap = wings down)
  characters/sandhole.svg                    0 0 160 90, bottom-centre anchor (80,88); hole mouth at y 30
  characters/crab.svg, crab_happy.svg        0 0 120 120, bottom-centre anchor (60,118), front view, peeking up
  icon.svg                                   0 0 512 512, full bleed, opaque, no text

Usage: python3 tools/art_bon.py [outDir]
Style (docs/DESIGN.md section 0.3): flat cartoon, ~4 px outline (at 256) in a darker tone (never black), one-step cel
shade (lower right) + one soft highlight (upper left); no <text>/fonts/scripts/external refs, no filters.
Bon uses no answer colour. Deterministic: re-running gives byte-identical files.
"""
import json
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'game', 'assets', 'default')
HAND_JSON = os.path.join(ROOT, 'docs', 'art', 'bon_hand.json')
LW = 4.6  # outline width at viewBox 300 (= 4 px at 256)

B = {  # Bon palette (DESIGN.md section 0.3)
    'mint': '#9FDCC8', 'mintSh': '#72BBA6', 'line': '#3F7F70', 'mintHi': '#CDEFE3', 'farMint': '#86CBB5',
    'cream': '#FFF1D0', 'creamSh': '#EAD3A6', 'creamLine': '#B39A6A',
    'horn': '#F3DCA0', 'hornSh': '#E0C27E', 'hornLine': '#B8945A',
    'memb': '#D6F3EA', 'membSh': '#B9E3D6',
    'navy': '#2F4A6E', 'navySh': '#243A57', 'navyLine': '#1C2D45', 'dot': '#F6EBD2', 'navyHi': '#4A6A92',
    'cheek': '#F6B1A0', 'eye': '#2E2420', 'iris': '#7A5236', 'white': '#FFFFFF',
    'mouth': '#7A3A3A', 'tongue': '#F2958A',
    'gold': '#F7B733', 'goldDk': '#C4841A', 'goldLt': '#FFE59A',
    'paper': '#F4E7C6', 'paperSh': '#E6D3A8', 'paperLine': '#A9844E',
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


def star4(x, y, s, fill=None, line=None, w=1.8):
    """A soft 4-point twinkle."""
    fill = fill or B['goldLt']
    line = line or B['goldDk']
    return path(f'M{f(x)},{f(y - s)} Q{f(x + s * 0.18)},{f(y - s * 0.18)} {f(x + s)},{f(y)} '
                f'Q{f(x + s * 0.18)},{f(y + s * 0.18)} {f(x)},{f(y + s)} Q{f(x - s * 0.18)},{f(y + s * 0.18)} '
                f'{f(x - s)},{f(y)} Q{f(x - s * 0.18)},{f(y - s * 0.18)} {f(x)},{f(y - s)} Z', fl(fill, line, w))


def star5(cx, cy, r, fill, line, w=3, rot=0.0):
    pts = []
    for i in range(10):
        a = math.radians(-90 + rot + i * 36)
        rr = r if i % 2 == 0 else r * 0.5
        pts.append(f'{f(cx + rr * math.cos(a))},{f(cy + rr * math.sin(a))}')
    return f'<polygon points="{" ".join(pts)}" {fl(fill, line, w)}/>'


# ------------------------------------------------------------------ affine maths (SVG matrix order a b c d e f)
def m_mul(m1, m2):
    a1, b1, c1, d1, e1, f1 = m1
    a2, b2, c2, d2, e2, f2 = m2
    return (a1 * a2 + c1 * b2, b1 * a2 + d1 * b2, a1 * c2 + c1 * d2, b1 * c2 + d1 * d2,
            a1 * e2 + c1 * f2 + e1, b1 * e2 + d1 * f2 + f1)


def m_t(x, y):
    return (1, 0, 0, 1, x, y)


def m_r(deg, cx=0.0, cy=0.0):
    a = math.radians(deg)
    r = (math.cos(a), math.sin(a), -math.sin(a), math.cos(a), 0, 0)
    return m_mul(m_t(cx, cy), m_mul(r, m_t(-cx, -cy)))


def m_s(s, cx=0.0, cy=0.0):
    return m_mul(m_t(cx, cy), m_mul((s, 0, 0, s, 0, 0), m_t(-cx, -cy)))


def m_ap(m, p):
    a, b, c, d, e, f_ = m
    return a * p[0] + c * p[1] + e, b * p[0] + d * p[1] + f_


def m_str(m):
    return 'matrix(' + ' '.join(f(v) for v in m) + ')'


ID = (1, 0, 0, 1, 0, 0)


class Doc:
    """Collects <defs> with unique ids (prefix lets several drawings share one file, e.g. the icon)."""

    def __init__(self, prefix='b'):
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


# ======================================================================= BON geometry (standing, feet at y 292)
HEAD = (158, 114, 72, 63)          # cx cy rx ry  -> x 86-230, y 51-177
NECK = (160, 178)                  # head tilt pivot
BODY = (150, 226, 58, 54)          # x 92-208, y 172-280
MUZZLE = (216, 145, 27, 21)        # cream snout, x 182-246
EYE_N = (150, 112, 19)             # near eye (big)
EYE_F = (199, 106, 14)             # far eye (towards the map)
MOUTH = (220, 158)                 # mouth centre (on the muzzle)
SH_N = (170, 204)                  # near arm shoulder (in front of the body)
SH_F = (202, 198)                  # far arm shoulder (behind the body, right edge)
ARM_L = 34                         # shoulder -> paw centre
WR_N = (112, 196)                  # near wing root (on the back)
WR_F = (126, 186)                  # far wing root (behind)

# small rounded dragon wing, root at (0,0), tip pointing up-left; 3 rounded membrane lobes between 3 finger ribs
WING = ('M4,4 C-2,-22 -12,-48 -30,-64 C-40,-70 -48,-66 -46,-56 C-58,-58 -66,-48 -60,-38 C-70,-34 -72,-20 -62,-14 '
        'C-70,-4 -62,8 -50,6 C-34,8 -16,10 4,4 Z')
WING_RIBS = 'M2,0 C-8,-24 -20,-46 -36,-60 M0,2 C-18,-12 -36,-26 -52,-40 M0,4 C-20,-2 -40,-6 -56,-10'
WING_HI = 'M-40,-58 C-44,-52 -50,-46 -54,-42'


def wing(doc, m, far=False):
    tf = m_str(m)
    tpl = f'<path d="{WING}" transform="{tf}" {{a}}/>'
    base, shade = (B['membSh'], '#A6D6C7') if far else (B['memb'], B['membSh'])
    o = doc.shaded(tpl, base, shade, B['line'], dx=-4, dy=-4, w=4.2)
    o += f'<path d="{WING_RIBS}" transform="{tf}" {st(B["mintSh"] if not far else "#6AAE99", 4.2)}/>'
    # leading-edge "arm" (mint bone) with a tiny claw-knuckle at the top
    o += f'<path d="M3,2 C-3,-22 -14,-46 -30,-62" transform="{tf}" {st(B["line"], 9.5)}/>'
    o += f'<path d="M3,2 C-3,-22 -14,-46 -30,-62" transform="{tf}" {st(B["mint"] if not far else B["farMint"], 5.5)}/>'
    if not far:
        o += f'<path d="{WING_HI}" transform="{tf}" {st("#F2FCF8", 3)} opacity=".9"/>'
    return o


def wing_m(root, ang, sc):
    return m_mul(m_t(*root), m_mul(m_r(ang), m_s(sc)))


def arm(doc, m, far=False, claws='paw', item=None):
    """Stubby arm, shoulder at (0,0), hanging down (+y) in local space; paw centre (0, ARM_L)."""
    tf = m_str(m)
    L = ARM_L
    shape = (f'M-9,-8 C-11,8 -11,{L - 14} -12,{L - 4} C-16,{L + 8} -8,{L + 15} 0,{L + 15} C8,{L + 15} 16,{L + 8} 12,{L - 4} '
             f'C11,{L - 14} 11,8 9,-8 C6,-14 -6,-14 -9,-8 Z')
    tpl = f'<path d="{shape}" transform="{tf}" {{a}}/>'
    base, shade = (B['farMint'], B['mintSh']) if far else (B['mint'], B['mintSh'])
    o = doc.shaded(tpl, base, shade, B['line'], dx=-4, dy=-2, w=4.2)
    if claws == 'point':   # one claw stretched out
        o += f'<path d="M0,{L + 12} C0,{L + 17} 0,{L + 21} 0,{L + 25}" transform="{tf}" {st(B["hornLine"], 8)}/>'
        o += f'<path d="M0,{L + 12} C0,{L + 17} 0,{L + 21} 0,{L + 25}" transform="{tf}" {st(B["horn"], 4.4)}/>'
    else:
        for x in (-6, 0, 6):
            o += f'<ellipse cx="{x}" cy="{L + 12}" rx="2.8" ry="3.2" transform="{tf}" {fl(B["horn"], B["hornLine"], 1.8)}/>'
    if not far:
        o += f'<path d="M-6,4 C-7,14 -7,22 -6,{L - 10}" transform="{tf}" {st(B["mintHi"], 3.4)} opacity=".9"/>'
    return o


def arm_m(sh, ang):
    """ang 0 = paw hanging down; negative swings the paw forward / to the RIGHT, -180 = straight up."""
    return m_mul(m_t(*sh), m_r(ang))


def arm_tip(m, claws='paw'):
    return m_ap(m, (0, ARM_L + (25 if claws == 'point' else 14)))


# ------------------------------------------------------------------ body parts
def tail(doc, mode='curl'):
    if mode == 'curl':   # curls out behind (left) and up, heart tip
        t = ('M112,236 C88,240 66,252 52,246 C38,240 36,222 46,212 C50,208 56,210 56,216 C54,224 58,232 68,230 '
             'C82,228 96,220 110,214 Z')
        tip, ta = (48, 204), -20
    else:                # streaming straight back (flight)
        t = ('M110,232 C88,238 62,246 40,240 C28,237 20,234 14,236 C18,226 28,222 40,224 C62,228 86,222 108,212 Z')
        tip, ta = (8, 232), -100
    hi = path('M100,222 C86,226 72,232 60,232', st(B['mintHi'], 3.4) + ' opacity=".8"')
    o = doc.shaded(f'<path d="{t}" {{a}}/>', B['mint'], B['mintSh'], B['line'], -3, -5, 4.4, hi if mode == 'curl' else None)
    hx, hy = tip
    heart = ('M0,10 C-10,2 -16,-4 -14,-11 C-12,-17 -4,-18 0,-11 C4,-18 12,-17 14,-11 C16,-4 10,2 0,10 Z')
    o += (f'<path d="{heart}" transform="translate({f(hx)},{f(hy)}) rotate({ta})" {fl(B["horn"], B["hornLine"], 3.8)}/>'
          f'<ellipse cx="-6" cy="-9" rx="3.4" ry="2.2" transform="translate({f(hx)},{f(hy)}) rotate({ta})" fill="#FFF8E2"/>')
    return o


def spikes():
    o = ''
    sp = 'M-10,6 C-12,-4 -6,-14 2,-18 C6,-10 10,-2 10,6 Z'
    for (x, y, a, s) in ((104, 186, -62, 1.0), (96, 210, -78, 1.05), (98, 236, -96, 0.9)):
        o += f'<path d="{sp}" transform="translate({x},{y}) rotate({a}) scale({s})" {fl(B["horn"], B["hornLine"], 3.8)}/>'
    return o


def feet(doc, tuck=False):
    o = ''
    if tuck:
        spec = ((130, 266, 17, 10, -25, True), (176, 268, 20, 11, -18, False))
    else:
        spec = ((124, 281, 19, 11, 0, True), (174, 280, 23, 12, 0, False))
    for (x, y, rx, ry, a, far) in spec:
        base = B['farMint'] if far else B['mint']
        tpl = f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" transform="rotate({a} {x} {y})" {{a}}/>'
        o += doc.shaded(tpl, base, B['mintSh'], B['line'], -3, -4, 4.2)
        if not far:   # two little toe creases at the front of the near foot
            for k in (-4, 4):
                tx, ty = m_ap(m_r(a, x, y), (x + rx - 9, y + k))
                o += circ(tx, ty, 2.6, fl(B['horn'], B['hornLine'], 1.6))
    return o


def body(doc):
    tpl = f'<ellipse cx="{BODY[0]}" cy="{BODY[1]}" rx="{BODY[2]}" ry="{BODY[3]}" {{a}}/>'
    hi = ell(118, 200, 14, 9, f'fill="{B["mintHi"]}" transform="rotate(-40 118 200)" opacity=".9"')
    o = doc.shaded(tpl, B['mint'], B['mintSh'], B['line'], -12, -10, LW, hi)
    # cream belly with soft scale stripes (front-right of the body)
    bt = 'M160,180 C188,182 206,204 206,232 C206,258 192,276 170,278 C152,276 142,256 142,230 C142,204 146,182 160,180 Z'
    cid = doc.clip(f'<path d="{bt}"/>')
    o += path(bt, f'fill="{B["cream"]}"')
    o += f'<g clip-path="url(#{cid})">'
    o += ell(190, 246, 26, 40, f'fill="{B["creamSh"]}" opacity=".8"')
    for y in (200, 218, 236, 254, 270):
        o += path(f'M138,{y} Q172,{y + 8} 210,{y - 2}', st(B['creamSh'], 2.6))
    o += '</g>'
    o += path(bt, st(B['creamLine'], 3))
    return o


def eye(cx, cy, r, mode='open', look=(-1.5, 1.5)):
    o = ''
    if mode in ('open', 'wide', 'up'):
        rr = r * (1.1 if mode == 'wide' else 1)
        ry = rr * 1.14
        lx, ly = look if mode != 'up' else (1.5, -4)
        o += ell(cx, cy, rr, ry, f'fill="{B["eye"]}"')
        o += ell(cx + lx, cy + ly + ry * 0.3, rr * 0.66, ry * 0.5, f'fill="{B["iris"]}"')
        o += circ(cx + lx - rr * 0.32, cy + ly - ry * 0.36, rr * 0.38, f'fill="{B["white"]}"')
        o += circ(cx + lx + rr * 0.34, cy + ly + ry * 0.36, rr * 0.16, f'fill="{B["white"]}" opacity=".9"')
    elif mode == 'closed':   # blink: soft downward arcs + lashes-free
        o += path(f'M{f(cx - r)},{f(cy + 1)} Q{f(cx)},{f(cy + r * 0.75)} {f(cx + r)},{f(cy + 1)}', st(B['eye'], 4.6))
    elif mode == 'happy':    # ^^
        o += path(f'M{f(cx - r)},{f(cy + 4)} Q{f(cx)},{f(cy - r * 0.95)} {f(cx + r)},{f(cy + 4)}', st(B['eye'], 5))
    return o


def mouth(mo):
    x, y = MOUTH
    if mo == 'closed':
        return path(f'M{x - 16},{y - 2} Q{x - 6},{y + 8} {x + 4},{y + 1} Q{x + 10},{y + 5} {x + 14},{y - 3}', st(B['mouth'], 3.6))
    if mo == 'small':     # oops "hm?" little o
        return ell(x - 2, y + 2, 5.5, 6, fl(B['mouth'], B['mouth'], 2.4)) + ell(x - 2, y + 5, 3.4, 2.4, f'fill="{B["tongue"]}"')
    if mo == 'talk':
        d = f'M{x - 15},{y - 3} Q{x},{y - 1} {x + 14},{y - 5} Q{x + 12},{y + 13} {x - 1},{y + 14} Q{x - 13},{y + 12} {x - 15},{y - 3} Z'
        return path(d, fl(B['mouth'], B['mouth'], 3)) + ell(x, y + 9, 8, 4.4, f'fill="{B["tongue"]}"')
    if mo in ('open', 'big'):
        k = 1.25 if mo == 'big' else 1.0
        d = (f'M{x - 18 * k},{y - 4} Q{x},{y + 1} {x + 16 * k},{y - 7} Q{x + 13 * k},{y + 16 * k} {x - 1},{y + 17 * k} '
             f'Q{x - 15 * k},{y + 15 * k} {x - 18 * k},{y - 4} Z')
        return (path(d, fl(B['mouth'], B['mouth'], 3)) + ell(x - 1, y + 11 * k, 9 * k, 5 * k, f'fill="{B["tongue"]}"')
                + path(f'M{x - 12 * k},{y - 1} L{x - 9 * k},{y + 4} L{x - 6 * k},{y - 0.5} Z', 'fill="#FFFFFF"'))
    if mo == 'fly':       # a little open "ooh" breathing out
        return (ell(x + 2, y + 1, 8, 7.5, fl(B['mouth'], B['mouth'], 2.6)) + ell(x + 2, y + 5, 5, 2.8, f'fill="{B["tongue"]}"'))
    return ''


def bandana(doc):
    o = ''
    bd = ('M84,112 C76,70 112,38 160,40 C200,42 230,62 234,96 C214,86 186,82 156,86 C128,90 104,98 84,112 Z')
    cid = doc.clip(f'<path d="{bd}"/>')
    o += path(bd, f'fill="{B["navy"]}"')
    o += f'<g clip-path="url(#{cid})">'
    o += path('M120,100 C150,86 196,82 240,92 L240,110 L100,120 Z', f'fill="{B["navySh"]}"')
    o += path('M108,58 C122,46 140,42 156,42', st(B['navyHi'], 5) + ' opacity=".9"')
    for (x, y, r) in ((112, 70, 5.5), (140, 56, 5.5), (172, 52, 5.5), (204, 62, 5.5), (128, 84, 5), (160, 74, 5.5),
                      (192, 78, 5), (222, 84, 4.5), (98, 96, 4.5), (90, 76, 4)):
        o += circ(x, y, r, f'fill="{B["dot"]}"')
    o += '</g>'
    o += path(bd, f'fill="none" stroke="{B["navyLine"]}" stroke-width="4.4" stroke-linejoin="round"')
    # knot on the back-left + two little tails flying back
    o += path('M86,104 C70,104 54,112 46,124 C56,126 66,122 74,116 C72,126 70,136 72,146 C80,138 86,126 90,112 Z',
              fl(B['navy'], B['navyLine'], 4))
    o += circ(58, 120, 3.4, f'fill="{B["dot"]}"') + circ(78, 134, 3.2, f'fill="{B["dot"]}"')
    o += ell(88, 104, 12, 10, fl(B['navy'], B['navyLine'], 4))
    o += circ(86, 101, 3.4, f'fill="{B["dot"]}"')
    return o


def horns():
    o = ''
    hn = 'M-9,6 C-9,-6 -4,-16 4,-20 C9,-12 11,-2 9,6 Z'
    for (x, y, a, s) in ((182, 46, 14, 0.95), (128, 48, -16, 1.1)):
        o += f'<path d="{hn}" transform="translate({x},{y}) rotate({a}) scale({s})" {fl(B["horn"], B["hornLine"], 3.8)}/>'
        o += f'<path d="M-3,0 C-3,-6 -1,-10 2,-13" transform="translate({x},{y}) rotate({a}) scale({s})" {st("#FFF8E2", 2.6)}/>'
    return o


def head(doc, eyes='open', mo='closed', brows=None, look=(-1.5, 1.5)):
    o = horns()
    tpl = f'<ellipse cx="{HEAD[0]}" cy="{HEAD[1]}" rx="{HEAD[2]}" ry="{HEAD[3]}" {{a}}/>'
    o += doc.shaded(tpl, B['mint'], B['mintSh'], B['line'], -12, -10, LW)
    # cream muzzle
    mt = f'<ellipse cx="{MUZZLE[0]}" cy="{MUZZLE[1]}" rx="{MUZZLE[2]}" ry="{MUZZLE[3]}" transform="rotate(-8 {MUZZLE[0]} {MUZZLE[1]})" {{a}}/>'
    o += doc.shaded(mt, B['cream'], B['creamSh'], B['line'], -6, -6, 4.2,
                    ell(208, 135, 8, 4, 'fill="#FFFBEE" transform="rotate(-12 208 135)"'))
    o += ell(230, 136, 2.4, 3.2, f'fill="{B["line"]}"') + ell(238, 137, 2, 2.8, f'fill="{B["line"]}"')
    o += bandana(doc)
    # cheeks
    o += ell(128, 146, 14, 9, f'fill="{B["cheek"]}" opacity=".9"')
    o += ell(186, 136, 7, 6, f'fill="{B["cheek"]}" opacity=".75"')
    o += eye(EYE_N[0], EYE_N[1], EYE_N[2], eyes, look)
    o += eye(EYE_F[0], EYE_F[1], EYE_F[2], eyes, look)
    if brows == 'up':
        o += path('M136,82 Q150,74 164,80', st(B['line'], 3.6)) + path('M190,78 Q200,72 210,76', st(B['line'], 3.2))
    elif brows == 'think':
        o += path('M136,84 Q150,80 164,84', st(B['line'], 3.6)) + path('M190,76 Q200,70 210,78', st(B['line'], 3.2))
    o += mouth(mo)
    return o


def scroll(doc, cx, cy, ang):
    """A small rolled treasure map, centre (cx,cy)."""
    tf = f'translate({cx},{cy}) rotate({ang})'
    o = f'<g transform="{tf}">'
    o += rect(-26, -9, 52, 18, 9, fl(B['paper'], B['paperLine'], 3.6))
    o += path('M-20,3 L20,3', st(B['paperSh'], 3))
    o += ell(-26, 0, 6, 10, fl(B['paperSh'], B['paperLine'], 3.2)) + ell(26, 0, 6, 10, fl(B['paperSh'], B['paperLine'], 3.2))
    o += ell(-26, 0, 2.4, 4.4, f'fill="{B["paperLine"]}"') + ell(26, 0, 2.4, 4.4, f'fill="{B["paperLine"]}"')
    o += path('M-6,-9 L-6,9 M2,-9 L2,9', st('#C2542F', 3))   # a little red ribbon tie
    o += '</g>'
    return o


# pose: eyes, mouth, tilt, near arm (ang, claws), far arm ang, near wing (ang, sc), far wing (ang, sc), brows, look
POSES = {
    'idle':   dict(eyes='open', mo='closed', tilt=0, an=(-28, 'paw'), af=-22, wn=(-8, 0.82), wf=(10, 0.78)),
    'blink':  dict(eyes='closed', mo='closed', tilt=0, an=(-28, 'paw'), af=-22, wn=(-8, 0.82), wf=(10, 0.78)),
    'talk':   dict(eyes='open', mo='talk', tilt=0, an=(-44, 'paw'), af=-22, wn=(-8, 0.82), wf=(10, 0.78)),
    'happy':  dict(eyes='open', mo='big', tilt=-3, an=(-62, 'paw'), af=-48, wn=(4, 0.92), wf=(18, 0.86)),
    'cheer':  dict(eyes='happy', mo='big', tilt=-4, an=(140, 'paw'), af=-100, wn=(14, 1.08), wf=(28, 1.0)),
    'think':  dict(eyes='up', mo='closed', tilt=7, an=(-128, 'paw'), af=-20, wn=(-8, 0.82), wf=(10, 0.78), brows='think'),
    'oops':   dict(eyes='wide', mo='small', tilt=-6, an=(-70, 'paw'), af=-60, wn=(0, 0.86), wf=(14, 0.8), brows='up'),
    'wave':   dict(eyes='open', mo='open', tilt=-4, an=(-36, 'paw'), af=-112, wn=(2, 0.9), wf=(18, 0.84)),
    'point':  dict(eyes='open', mo='closed', tilt=-2, an=(-110, 'point'), af=-26, wn=(-4, 0.86), wf=(12, 0.8)),
    'splash': dict(eyes='happy', mo='big', tilt=-4, an=(-108, 'paw'), af=-130, wn=(-22, 1.1), wf=(30, 1.08), up=22, tuck=True),
    'title':  dict(eyes='open', mo='open', tilt=-4, an=(-58, 'paw'), af=-112, wn=(2, 0.9), wf=(18, 0.84)),
}


def bon_parts(doc, p, tail_mode='curl'):
    """Bon in standing space (feet at 292). Returns (svg, near paw tip, far paw tip)."""
    o = tail(doc, tail_mode)
    o += wing(doc, wing_m(WR_F, *p['wf']), far=True)
    mf = arm_m(SH_F, p['af'])
    if p['af'] > -90:
        o += arm(doc, mf, far=True)
    o += spikes()
    o += feet(doc, p.get('tuck', False)) if not p.get('tuck') else ''
    o += body(doc)
    if p.get('tuck'):
        o += feet(doc, True)
    o += wing(doc, wing_m(WR_N, *p['wn']))
    hd = head(doc, p['eyes'], p['mo'], p.get('brows'), p.get('look', (-1.5, 1.5)))
    if p['tilt']:
        hd = f'<g transform="rotate({p["tilt"]} {NECK[0]} {NECK[1]})">{hd}</g>'
    o += hd
    if p['af'] <= -90:   # raised far arm shows beside the head (over the head's far edge)
        o += arm(doc, mf, far=True)
    ang, claws = p['an']
    mn = arm_m(SH_N, ang)
    o += arm(doc, mn, claws=claws)
    return o, arm_tip(mn, claws), arm_tip(mf)


def bon(doc, pose):
    p = POSES[pose]
    o, tip_n, tip_f = bon_parts(doc, p)
    if pose in ('wave', 'title'):
        x, y = tip_f
        o += path(f'M{f(x + 16)},{f(y - 20)} Q{f(x + 26)},{f(y - 6)} {f(x + 22)},{f(y + 10)} '
                  f'M{f(x + 28)},{f(y - 30)} Q{f(x + 42)},{f(y - 8)} {f(x + 36)},{f(y + 14)}', st(B['mintSh'], 4.2))
    if pose == 'title':
        x, y = tip_n
        o += scroll(doc, x + 2, y - 6, -24)
        o += star4(248, 50, 13) + star4(270, 84, 7)
    if pose == 'cheer':
        o += star4(36, 110, 11) + star4(270, 40, 10) + star4(24, 64, 6) + star4(280, 84, 6)
    if pose == 'think':
        for (x, y, r) in ((248, 56, 4.5), (262, 38, 6.5), (278, 18, 9)):
            o += circ(x, y, r, fl('#FFFFFF', B['line'], 2.6))
    if pose == 'oops':   # a small friendly "?" drawn as a path
        q = 'M250,30 C250,14 276,12 276,28 C276,40 262,40 262,54'
        o += path(q, st(B['line'], 8)) + path(q, st(B['mintHi'], 4))
        o += circ(262, 70, 5, fl(B['mintHi'], B['line'], 2.6))
    up = p.get('up', 0)
    if up:
        o = f'<g transform="translate(0,{-up})">{o}</g>'
        tip_n, tip_f = (tip_n[0], tip_n[1] - up), (tip_f[0], tip_f[1] - up)
        o += star4(56, 274, 9) + star4(246, 268, 8) + star4(150, 290, 6)
    hand = tip_f if pose == 'wave' else tip_n
    return o, hand


# ------------------------------------------------------------------ flying frames
FLY_TILT = 40              # body leans forward-down (clockwise)
FLY_C = (150, 174)         # standing-space point that lands on (150,150)
FLY_S = 0.88
FLY_POSE = {
    'fly':  dict(eyes='open', mo='fly', tilt=-26, an=(-112, 'paw'), af=-100, wn=(-34, 1.35), wf=(-12, 1.25), tuck=True,
                 look=(2.5, 3)),
    'fly2': dict(eyes='open', mo='fly', tilt=-26, an=(-112, 'paw'), af=-100, wn=(-104, 1.15), wf=(-76, 1.05), tuck=True,
                 look=(2.5, 3)),
}


def fly_matrix():
    return m_mul(m_t(150, 150), m_mul(m_s(FLY_S), m_mul(m_r(FLY_TILT), m_t(-FLY_C[0], -FLY_C[1]))))


def bon_fly(doc, name):
    p = FLY_POSE[name]
    o, tip_n, _ = bon_parts(doc, p, tail_mode='stream')
    m = fly_matrix()
    # the mouth point in standing space, then through the tilt of the head and the flight transform
    mx, my = m_ap(m_r(p['tilt'], *NECK), (MOUTH[0] + 4, MOUTH[1] + 2))
    mouth_pt = m_ap(m, (mx, my))
    hand = m_ap(m, tip_n)
    o = f'<g transform="{m_str(m)}">{o}</g>'
    return o, hand, mouth_pt


def write_bon():
    tbl, mouths = {}, {}
    for pose in POSES:
        d = Doc('b')
        b, hand = bon(d, pose)
        write(f'characters/bon_{pose}.svg', svg(300, 300, b, ''.join(d.defs)))
        tbl[pose] = [round(hand[0]), round(hand[1])]
    for name in FLY_POSE:
        d = Doc('b')
        b, hand, mp = bon_fly(d, name)
        write(f'characters/bon_{name}.svg', svg(300, 300, b, ''.join(d.defs)))
        tbl[name] = [round(hand[0]), round(hand[1])]
        mouths[name] = [round(mp[0]), round(mp[1])]
    os.makedirs(os.path.dirname(HAND_JSON), exist_ok=True)
    with open(HAND_JSON, 'w') as fh:
        fh.write('{\n "_about": ' + json.dumps(
            'Bon near paw (claw) tip per frame, [x, y] in the 0 0 300 300 viewBox. Standing frames: feet anchor (150,292). '
            '"point" is the near paw pointing up-right with one claw out (use it for the hint); "wave" gives the waving '
            'FAR paw; "title" gives the near paw holding the rolled map. fly / fly2: CENTRE anchor = flyAnchor (150,150); '
            '"mouth" = where the sparkle breath leaves his mouth in the fly frames (breathe forward-down from there). '
            'Paw radius ~11 px at viewBox scale.') + ',\n')
        for k, v in tbl.items():
            fh.write(f' "{k}": [{v[0]}, {v[1]}],\n')
        fh.write(' "mouth": {' + ', '.join(f'"{k}": [{v[0]}, {v[1]}]' for k, v in mouths.items()) + '},\n')
        fh.write(' "flyAnchor": [150, 150]\n}\n')
    return tbl, mouths


# ======================================================================= SEAGULL (140 x 100, centre (70,50), facing right)
SG = {'white': '#FFFFFF', 'whiteSh': '#E3EAF0', 'line': '#7C8C99', 'grey': '#AEBDC9', 'greySh': '#94A5B3',
      'tip': '#5E6E7C', 'beak': '#F5B26B', 'beakLine': '#B97A3A', 'eye': '#2B2A33'}


def seagull(flap=False):
    d = Doc('s')
    o = ''
    if not flap:   # gliding: wings up in a soft "M"
        fw = 'M74,46 C72,30 66,16 58,6 C54,2 48,4 50,10 C50,20 48,30 50,40 C52,46 58,50 64,50 Z'
        nw = ('M80,50 C76,34 62,18 42,8 C34,4 26,8 30,14 C30,18 34,20 36,22 C36,26 40,30 42,32 '
              'C42,38 48,42 50,44 C52,50 56,54 62,54 Z')
    else:          # down-stroke: wings swept down
        fw = 'M70,52 C66,64 62,76 60,88 C60,94 66,94 68,90 C72,80 76,68 78,56 Z'
        nw = ('M80,50 C74,62 60,76 40,88 C32,92 26,88 30,82 C32,80 34,78 36,78 C36,74 40,70 42,70 '
              'C42,66 46,62 50,62 C54,56 58,52 62,50 Z')
    o += d.shaded(f'<path d="{fw}" {{a}}/>', SG['greySh'], '#8495A3', SG['line'], -3, -3, 3.6)
    # tail
    o += path('M34,52 L18,46 L20,58 L34,60 Z', fl(SG['whiteSh'], SG['line'], 3.4))
    o += path('M18,46 L24,48 L26,58 L20,58 Z', f'fill="{SG["tip"]}"')
    # body
    bt = 'M30,54 C34,42 58,38 82,42 C96,44 104,52 102,60 C98,68 78,70 56,68 C40,66 28,62 30,54 Z'
    o += d.shaded(f'<path d="{bt}" {{a}}/>', SG['white'], SG['whiteSh'], SG['line'], -4, -4, 3.6)
    # head
    o += d.shaded('<circle cx="100" cy="44" r="15" {a}/>', SG['white'], SG['whiteSh'], SG['line'], -3, -3, 3.6)
    # beak
    o += path('M112,44 C120,42 128,44 132,48 C126,52 118,52 112,51 Z', fl(SG['beak'], SG['beakLine'], 3))
    o += path('M113,48 L128,48', st(SG['beakLine'], 1.8))
    o += circ(104, 40, 4, f'fill="{SG["eye"]}"') + circ(103, 38.6, 1.5, 'fill="#FFFFFF"')
    o += ell(99, 50, 4.4, 2.8, 'fill="#F6B1A0" opacity=".8"')
    # near wing on top of the body (the head stays in front)
    o += d.shaded(f'<path d="{nw}" {{a}}/>', SG['grey'], SG['greySh'], SG['line'], -3, -3, 3.6)
    tipd = ('M42,8 C34,4 26,8 30,14 C30,18 34,20 36,22 C40,18 44,14 48,12 Z' if not flap else
            'M40,88 C32,92 26,88 30,82 C32,80 34,78 36,78 C40,80 44,82 46,84 Z')
    o += path(tipd, fl(SG['tip'], SG['line'], 2.4))
    if not flap:
        o += path('M72,44 C66,34 58,26 50,20', st('#C9D5DE', 3) + ' opacity=".9"')
    else:
        o += path('M72,56 C66,64 58,70 50,74', st('#C9D5DE', 3) + ' opacity=".9"')
    # tucked feet
    o += path('M62,68 L58,74 M70,68 L68,75', st(SG['beakLine'], 3))
    return svg(140, 100, o, ''.join(d.defs))


# ======================================================================= SAND HOLE (160 x 90, bottom (80,88), mouth y 30)
SD = {'fill': '#EBCB92', 'shade': '#D6AE6E', 'line': '#A57C45', 'hi': '#F7E2B6', 'hole': '#6E4E2E',
      'holeLine': '#5A3E22', 'shell': '#FBD9CC', 'shellLine': '#C98E7A'}


def sandhole():
    d = Doc('h')
    o = ell(80, 86, 72, 5, 'fill="#7A5A30" opacity=".16"')
    m = 'M8,88 C12,72 28,60 42,50 C52,34 66,26 80,26 C96,26 110,34 118,48 C134,58 150,72 152,88 Z'
    hi = path('M34,60 C44,48 54,40 64,34', st(SD['hi'], 5) + ' opacity=".9"')
    o += d.shaded(f'<path d="{m}" {{a}}/>', SD['fill'], SD['shade'], SD['line'], -8, -6, 4, hi)
    for (x, y, r) in ((44, 74, 2.4), (70, 64, 2), (104, 70, 2.6), (124, 80, 2), (92, 52, 2), (58, 56, 1.8), (136, 74, 1.6)):
        o += circ(x, y, r, f'fill="{SD["shade"]}"')
    # the hole (the crab peeks out of it)
    o += ell(80, 30, 25, 7, fl(SD['hole'], SD['holeLine'], 3))
    o += path('M56,32 Q80,40 104,32', st(SD['fill'], 3.4))
    # a little fan shell and a pebble
    o += f'<g transform="translate(30,78) rotate(-14)">'
    o += path('M-10,4 C-12,-6 -6,-12 0,-12 C6,-12 12,-6 10,4 Z', fl(SD['shell'], SD['shellLine'], 2.4))
    o += path('M0,3 L0,-10 M-5,3 L-6,-8 M5,3 L6,-8', st(SD['shellLine'], 1.6))
    o += '</g>'
    o += ell(130, 66, 6, 4.4, fl('#CFC6BA', '#8E8578', 2.2)) + ell(128, 64.5, 2.4, 1.4, 'fill="#FFFFFF" opacity=".6"')
    return svg(160, 90, o, ''.join(d.defs))


# ======================================================================= CRAB (120 x 120, bottom (60,118))
CR = {'fill': '#F49A7C', 'shade': '#DB7C60', 'line': '#A9503A', 'hi': '#FBC2AE', 'belly': '#FFE6CF',
      'eye': '#2B2224', 'cheek': '#F6B1A0'}


def crab(happy=False):
    d = Doc('k')
    o = ''

    def leg(x, y, ang):
        return path(f'M0,0 C6,-2 12,2 14,10', f'transform="translate({x},{y}) rotate({ang})" ' + st(CR['line'], 8.5)) + \
            path(f'M0,0 C6,-2 12,2 14,10', f'transform="translate({x},{y}) rotate({ang})" ' + st(CR['fill'], 4.5))

    for (x, y, a) in ((96, 96, 0), (98, 106, 14), (96, 114, 28)):
        o += leg(x, y, a)
    for (x, y, a) in ((24, 96, 180), (22, 106, 166), (24, 114, 152)):
        o += f'<g transform="translate(120,0) scale(-1,1)">{leg(120 - x, y, 180 - a)}</g>'

    def claw(cx, cy, ang, side):
        g = f'<g transform="translate({cx},{cy}) rotate({ang}) scale({side},1)">'
        tpl = '<path d="M-4,10 C-16,6 -20,-12 -10,-22 C-4,-28 6,-26 10,-18 L0,-12 L10,-6 C8,4 4,10 -4,10 Z" {a}/>'
        g += d.shaded(tpl, CR['fill'], CR['shade'], CR['line'], -3, -3, 3.6)
        g += ell(-9, -14, 3, 4.4, f'fill="{CR["hi"]}"')
        return g + '</g>'

    def armline(x0, y0, x1, y1):
        dd = f'M{x0},{y0} Q{(x0 + x1) / 2 + (0 if x1 > 60 else 0)},{max(y0, y1) + 4} {x1},{y1}'
        return path(dd, st(CR['line'], 10)) + path(dd, st(CR['fill'], 5.5))

    if happy:
        o += armline(28, 78, 16, 40) + armline(92, 78, 104, 40)
        cl = claw(14, 32, -18, -1) + claw(106, 32, 18, 1)
    else:
        o += armline(26, 84, 14, 70) + armline(94, 84, 106, 70)
        cl = claw(12, 62, -30, -1) + claw(108, 62, 30, 1)
    # eye stalks
    ey = 30 if happy else 34
    for x in (46, 74):
        o += path(f'M{x},64 L{x + (-2 if x < 60 else 2)},{ey + 8}', st(CR['line'], 8)) + \
            path(f'M{x},64 L{x + (-2 if x < 60 else 2)},{ey + 8}', st(CR['fill'], 4))
    # body
    bt = 'M14,96 C14,70 34,56 60,56 C86,56 106,70 106,96 C106,112 88,122 60,122 C32,122 14,112 14,96 Z'
    o += d.shaded(f'<path d="{bt}" {{a}}/>', CR['fill'], CR['shade'], CR['line'], -7, -6, 4,
                  ell(36, 70, 10, 5, f'fill="{CR["hi"]}" transform="rotate(-24 36 70)"'))
    o += path('M28,104 C40,114 80,114 92,104 C88,118 32,118 28,104 Z', f'fill="{CR["belly"]}"')
    o += ell(34, 92, 7, 4.4, f'fill="{CR["cheek"]}" opacity=".9"') + ell(86, 92, 7, 4.4, f'fill="{CR["cheek"]}" opacity=".9"')
    for x in (44, 76):
        ex = x + (-2 if x < 60 else 2)
        o += circ(ex, ey, 11, fl('#FFFFFF', CR['line'], 3.2))
        if happy:
            o += path(f'M{ex - 6},{ey + 3} Q{ex},{ey - 6} {ex + 6},{ey + 3}', st(CR['eye'], 3.6))
        else:
            o += circ(ex + (1 if x < 60 else -1), ey + 1, 5.4, f'fill="{CR["eye"]}"') + circ(ex - 1, ey - 1.4, 2, 'fill="#FFFFFF"')
    if happy:
        o += path('M48,88 Q60,104 72,88 Q60,94 48,88 Z', fl('#7A3A3A', CR['line'], 2.4))
        o += ell(60, 95, 5, 2.4, 'fill="#F2958A"')
    else:
        o += path('M50,90 Q55,96 60,91 Q65,96 70,90', st(CR['line'], 3))
    o += cl
    if happy:
        o += star4(8, 10, 6, '#FFFDF2', '#C98E7A') + star4(112, 8, 7, '#FFFDF2', '#C98E7A')
    return svg(120, 120, o, ''.join(d.defs))


# ======================================================================= ICON (512, full bleed)
def icon():
    d = Doc('i')
    sky, sea = d.uid('s'), d.uid('s')
    d.defs.append(f'<linearGradient id="{sky}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7EC8F0"/>'
                  f'<stop offset="1" stop-color="#E9F7FF"/></linearGradient>')
    d.defs.append(f'<linearGradient id="{sea}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4FB0D8"/>'
                  f'<stop offset="1" stop-color="#2E86B8"/></linearGradient>')
    o = rect(0, 0, 512, 512, 0, f'fill="url(#{sky})"')
    # sun + clouds
    o += circ(440, 70, 40, 'fill="#FFF3C4"') + circ(440, 70, 30, fl('#FFE08A', '#F2C04E', 4))
    o += path('M40,96 C30,74 58,60 78,70 C88,48 128,50 134,74 C158,72 164,100 142,106 L50,106 C34,106 30,100 40,96 Z',
              fl('#FFFFFF', '#BFD9EA', 4))
    o += path('M300,150 C294,136 312,126 326,134 C334,120 360,122 362,138 C378,138 380,156 366,158 L306,158 C296,158 294,154 300,150 Z',
              fl('#FFFFFF', '#BFD9EA', 3.4))
    # sea
    o += rect(0, 228, 512, 284, 0, f'fill="url(#{sea})"')
    for (x, y, w) in ((30, 250, 60), (380, 246, 80), (200, 262, 50), (460, 276, 40)):
        o += path(f'M{x},{y} q{w / 4},-6 {w / 2},0 t{w / 2},0', st('#BDE6FA', 4) + ' opacity=".8"')
    # little island far right
    o += path('M400,232 C420,214 470,214 492,232 Z', fl('#F3DDB0', '#C9A46A', 3))
    o += path('M446,222 C446,206 448,194 452,184', st('#8A5A34', 4))
    o += path('M452,184 C440,176 428,180 426,188 M452,184 C462,174 476,176 478,186 M452,184 C452,172 444,166 438,168',
              st('#4C9A5A', 6))
    # parchment map, slightly tilted, torn wavy edge
    mp = ('M44,300 C70,292 92,306 118,296 C150,286 176,300 210,292 C250,284 290,298 330,288 C370,280 410,292 470,282 '
          'C478,330 466,380 480,430 C484,452 478,476 482,500 C430,508 380,494 330,504 C280,512 230,498 180,506 '
          'C130,512 90,500 34,506 C40,470 28,430 38,390 C44,360 34,330 44,300 Z')
    hi = ell(130, 340, 60, 18, f'fill="#FBF3DC" opacity=".7"')
    o += d.shaded(f'<path d="{mp}" {{a}}/>', B['paper'], B['paperSh'], '#CDAE78', -10, -10, 6, hi)
    o += path('M60,470 C90,480 120,470 150,480', st('#CFE6E8', 10) + ' opacity=".9"')
    # compass rose (no letters)
    o += f'<g transform="translate(92,450)">'
    o += circ(0, 0, 24, st('#8A5A34', 3))
    o += path('M0,-30 L6,-6 L30,0 L6,6 L0,30 L-6,6 L-30,0 L-6,-6 Z', fl('#E6D3A8', '#8A5A34', 3))
    o += path('M0,-30 L6,-6 L0,0 Z M30,0 L6,6 L0,0 Z M0,30 L-6,6 L0,0 Z M-30,0 L-6,-6 L0,0 Z', 'fill="#8A5A34"')
    o += '</g>'
    # dashed route + golden sparkle trail along the first part
    route = 'M120,396 C170,350 220,420 270,392 C320,364 340,420 390,404 C420,394 432,372 430,350'
    o += path(route, st('#5E3A1E', 11) + ' stroke-dasharray="1 28" opacity=".25"')
    o += path(route, st('#8A5A34', 9) + ' stroke-dasharray="14 16"')
    trail = 'M120,396 C170,350 220,420 270,392'
    o += path(trail, st('#FFE59A', 36) + ' opacity=".6"')
    o += path(trail, st('#F7B733', 20))
    o += path(trail, st('#FFF6D8', 6))
    # gold star-coin at the start
    o += circ(120, 396, 26, fl('#F7B733', '#C4841A', 5)) + star5(120, 396, 15, '#FFE59A', '#C4841A', 2.6)
    # breath cone from Bon's mouth to the trail end + twinkles
    # red flag on a little sand island
    o += ell(432, 360, 38, 12, fl('#F3DDB0', '#C9A46A', 4))
    o += path('M432,360 L432,290', st('#7A4A2A', 7))
    o += path('M434,292 C450,286 462,300 482,292 L478,322 C462,330 450,316 434,322 Z', fl('#E84A4A', '#A8282E', 4.6))
    o += star5(456, 307, 8, '#FFFFFF', '#FFFFFF', 1)
    o += circ(432, 288, 6, fl('#F7B733', '#C4841A', 3))
    # Bon flying above the trail end
    nd = Doc('ib')
    nb, _, mp_ = bon_fly(nd, 'fly')
    d.defs.extend(nd.defs)
    sc, tx, ty = 1.2, 112, 38
    bx, by = tx + mp_[0] * sc, ty + mp_[1] * sc
    ex, ey = 270, 392
    cone = (f'M{f(bx)},{f(by)} L{f(ex - 26)},{f(ey - 8)} Q{f(ex)},{f(ey + 22)} {f(ex + 22)},{f(ey - 14)} Z')
    o += path(cone, 'fill="#FFE59A" opacity=".55"')
    for (t, s) in ((0.25, 7), (0.5, 9), (0.75, 6)):
        o += star4(bx + (ex - bx) * t + (8 if t == 0.5 else -6), by + (ey - by) * t, s, '#FFFDF2', '#C4841A')
    o += star4(300, 372, 11, '#FFFDF2', '#C4841A') + star4(244, 420, 8, '#FFFDF2', '#C4841A') + star4(196, 376, 7, '#FFFDF2', '#C4841A')
    o += f'<g transform="translate({tx},{ty}) scale({sc})">{nb}</g>'
    return svg(512, 512, o, ''.join(d.defs))


OLD = ['butterfly.svg', 'butterfly_flap.svg', 'mole.svg', 'mole_happy.svg', 'molehill.svg']


def main():
    tbl, mouths = write_bon()
    write('characters/seagull.svg', seagull(False))
    write('characters/seagull_flap.svg', seagull(True))
    write('characters/sandhole.svg', sandhole())
    write('characters/crab.svg', crab(False))
    write('characters/crab_happy.svg', crab(True))
    write('icon.svg', icon())
    for n in OLD:
        p = os.path.join(OUT, 'characters', n)
        if os.path.exists(p):
            os.remove(p)
    for k, v in tbl.items():
        print(f'{k:8s} paw={v}')
    print('mouth', mouths)


if __name__ == '__main__':
    main()
