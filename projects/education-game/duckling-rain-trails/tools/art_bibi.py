#!/usr/bin/env python3
"""Character art generator for Bibi's Rain Trails (character artist A). 100 % original vector art.

Writes (relative to game/assets/default/):
  characters/bibi_{idle,blink,talk,happy,cheer,think,oops,wave,point,splash}.svg + bibi_title.svg
        0 0 300 300, FEET ANCHOR (150,292). Bibi (a round, fluffy pale-butter baby duckling in a teal sou'wester rain
        hat and teal rain boots) faces RIGHT in 3/4 view, eyes on the child. Body / boots / tail are identical in every
        frame (except splash = a jump: the whole duckling 20 px higher, boots tucked, wings out; anchor stays 292);
        only the eyes, bill, wings and a small head tilt (think / oops) change.
        bibi_title: waving with the near wing, holding a small open teal + cream umbrella over her head (far wing).
        docs/art/bibi_hand.json: the near wing-tip point per frame ([x, y] in the 300 viewBox) for hints.
  characters/butterfly.svg, butterfly_flap.svg  0 0 120 100, centre anchor (60,50), facing right
  characters/molehill.svg                       0 0 160 90, bottom-centre anchor (80,88)
  characters/mole.svg, mole_happy.svg           0 0 120 120, bottom-centre anchor (60,118), front view, peeking up
  icon.svg                                      0 0 512 512, full bleed, opaque, no text

Usage: python3 tools/art_bibi.py [outDir]
Style (docs/DESIGN.md section 3): flat cartoon, ~4 px outline (at 256) in a darker tone (never black), one-step cel
shade (lower right) + one soft highlight (upper left); no <text>/fonts/scripts/external refs, no filters.
Bibi uses no answer colour (red/blue/yellow/green/orange/purple/pink of RT.PALETTE).
Deterministic: re-running gives byte-identical files.
"""
import json
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'game', 'assets', 'default')
HAND_JSON = os.path.join(ROOT, 'docs', 'art', 'bibi_hand.json')
LW = 4.6  # outline width at viewBox 300 (= 4 px at 256)

B = {  # Bibi palette (DESIGN.md section 3)
    'fur': '#FFF1C2', 'furSh': '#EBD397', 'furLine': '#B8925A', 'furHi': '#FFFBEA', 'belly': '#FFF8E0',
    'bill': '#F5A878', 'billSh': '#D9845A', 'billLine': '#A85E3A', 'billHi': '#FCCBA8',
    'mouth': '#8A4A3A', 'tongue': '#F09A8A',
    'cheek': '#F6B1A0', 'eye': '#3B2A24', 'iris': '#6B4A36', 'white': '#FFFFFF',
    'teal': '#4E9A9A', 'tealSh': '#367474', 'tealHi': '#7EC2BE', 'tealLine': '#2A5A5A',
    'cream': '#FFF6DC', 'creamLine': '#B8A27A',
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


def sparkle(x, y, s, fill='#FFFDF2', line='#7EC2BE'):
    return path(f'M{f(x)},{f(y - s)} Q{f(x + s * 0.18)},{f(y - s * 0.18)} {f(x + s)},{f(y)} '
                f'Q{f(x + s * 0.18)},{f(y + s * 0.18)} {f(x)},{f(y + s)} Q{f(x - s * 0.18)},{f(y + s * 0.18)} '
                f'{f(x - s)},{f(y)} Q{f(x - s * 0.18)},{f(y - s * 0.18)} {f(x)},{f(y - s)} Z',
                fl(fill, line, 1.8))


def droplet(x, y, s, fill='#BDE6FA', line='#2A7DB8', w=2.2):
    """A small raindrop, tip up, centred at (x, y), height ~2.4 s."""
    return path(f'M{f(x)},{f(y - s * 1.4)} C{f(x + s * 0.4)},{f(y - s * 0.6)} {f(x + s)},{f(y - s * 0.1)} '
                f'{f(x + s)},{f(y + s * 0.35)} C{f(x + s)},{f(y + s)} {f(x + s * 0.5)},{f(y + s * 1.05)} {f(x)},'
                f'{f(y + s * 1.05)} C{f(x - s * 0.5)},{f(y + s * 1.05)} {f(x - s)},{f(y + s)} {f(x - s)},'
                f'{f(y + s * 0.35)} C{f(x - s)},{f(y - s * 0.1)} {f(x - s * 0.4)},{f(y - s * 0.6)} {f(x)},'
                f'{f(y - s * 1.4)} Z', fl(fill, line, w))


def scallop(cx, cy, rx, ry, n, amp, a0=0.0, skip=None):
    """Closed fluffy outline: an ellipse whose rim bulges out in n soft bumps. skip(theta) -> True keeps that segment
    smooth (no bump)."""
    pts = []
    for i in range(n):
        t = a0 + 2 * math.pi * i / n
        pts.append((cx + rx * math.cos(t), cy + ry * math.sin(t), t))
    d = f'M{f(pts[0][0])},{f(pts[0][1])} '
    for i in range(n):
        x0, y0, t0 = pts[i]
        x1, y1, t1 = pts[(i + 1) % n]
        tm = t0 + math.pi / n
        k = 0.0 if (skip and skip(tm)) else amp
        qx = cx + (rx + k * 2.0) * math.cos(tm) * (1 + (0 if k else 0.02))
        qy = cy + (ry + k * 2.0) * math.sin(tm)
        if not k:  # keep an ellipse-ish curve
            qx = cx + rx * 1.02 * math.cos(tm) / math.cos(math.pi / n)
            qy = cy + ry * 1.02 * math.sin(tm) / math.cos(math.pi / n)
        d += f'Q{f(qx)},{f(qy)} {f(x1)},{f(y1)} '
    return d + 'Z'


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


# ======================================================================= BIBI geometry
HEAD = (156, 122, 70, 66)          # cx cy rx ry: x 86-226, y 56-188
NECK = (160, 186)                  # tilt pivot
BODY = (150, 216, 66, 50)          # x 84-216, y 166-266
EYE_N = (148, 124, 17)             # near eye (viewer's left, bigger)
EYE_F = (204, 118, 13)             # far eye (towards the bed)
BILL = (218, 148)                  # bill root-centre
SH_F = (102, 206)                  # far wing shoulder (behind the body)
SH_N = (198, 204)                  # near wing shoulder (in front)
# stubby wing hanging down from the shoulder (0,0); ~54 long, three soft feather scallops at the tip
WING = ('M-15,-6 C-21,10 -20,30 -12,44 C-9,52 -2,54 1,48 C3,55 10,55 12,47 C15,52 20,46 19,38 '
        'C21,24 19,8 15,-6 C8,-16 -9,-16 -15,-6 Z')
TIP = (4, 52)                      # wing tip (local)
BOOT_F = (110, 250, 36)            # far boot: x, top, width
BOOT_N = (160, 252, 40)            # near boot


def wing(doc, sh, ang, scale=1.0, far=False):
    """Fluffy wing; ang 0 = hanging down, > 0 swings the tip to the viewer's LEFT, < 0 to the RIGHT."""
    tf = f'translate({f(sh[0])},{f(sh[1])}) rotate({f(ang)}) scale({f(scale)})'
    tpl = f'<path d="{WING}" transform="{tf}" {{a}}/>'
    base, shade = (B['furSh'], '#DCC283') if far else (B['fur'], B['furSh'])
    hi = f'<path d="M-9,0 C-12,12 -12,24 -8,34" transform="{tf}" {st(B["furHi"], 5)} opacity=".9"/>'
    o = doc.shaded(tpl, base, shade, B['furLine'], dx=-4, dy=-4, w=4, hi=None if far else hi)
    o += f'<path d="M3,30 C4,38 3,42 1,46 M11,30 C12,36 12,40 11,45" transform="{tf}" {st(B["furSh"], 2.6)}/>'
    return o


def local_pt(sh, ang, scale, p):
    x, y = rot(p[0] * scale, p[1] * scale, ang)
    return sh[0] + x, sh[1] + y


def eye(cx, cy, r, mode='open', look=(-1, 1)):
    o = ''
    if mode in ('open', 'wide', 'look'):
        rr = r * (1.12 if mode == 'wide' else 1)
        ry = rr * 1.12
        o += ell(cx, cy, rr, ry, f'fill="{B["eye"]}"')
        px, py = cx + look[0], cy + look[1]
        o += ell(px, py + ry * 0.25, rr * 0.62, ry * 0.5, f'fill="{B["iris"]}" opacity=".9"')
        o += ell(px - rr * 0.32, py - ry * 0.36, rr * 0.38, ry * 0.36, 'fill="#FFFFFF"')
        o += circ(px + rr * 0.38, py + ry * 0.34, rr * 0.16, 'fill="#FFFFFF"')
    elif mode == 'closed':          # gentle U: blink
        o += path(f'M{f(cx - r * 0.9)},{f(cy - 1)} Q{f(cx)},{f(cy + r * 0.8)} {f(cx + r * 0.9)},{f(cy - 1)}',
                  st(B['eye'], 4.4))
        o += path(f'M{f(cx - r * 0.9)},{f(cy - 1)} L{f(cx - r * 1.15)},{f(cy - 5)}', st(B['eye'], 3))
    elif mode == 'happy':           # ^ arcs
        o += path(f'M{f(cx - r * 0.9)},{f(cy + r * 0.4)} Q{f(cx)},{f(cy - r * 0.95)} {f(cx + r * 0.9)},'
                  f'{f(cy + r * 0.4)}', st(B['eye'], 5.2))
    return o


def bill(doc, mode):
    """Rounded duck bill pointing right, root tucked into the face. modes: closed / talk / smile / big / o."""
    bx, by = BILL
    o = ''
    upper = (f'M{bx - 26},{by - 8} C{bx - 18},{by - 20} {bx + 18},{by - 22} {bx + 34},{by - 12} '
             f'C{bx + 42},{by - 7} {bx + 40},{by + 3} {bx + 30},{by + 5} C{bx + 12},{by + 8} {bx - 12},{by + 8} '
             f'{bx - 24},{by + 4} C{bx - 32},{by + 1} {bx - 31},{by - 4} {bx - 26},{by - 8} Z')
    if mode in ('talk', 'smile', 'big', 'o'):
        drop = {'talk': 13, 'smile': 11, 'big': 18, 'o': 9}[mode]
        lw = {'talk': 0, 'smile': 0, 'big': 4, 'o': -8}[mode]
        lower = (f'M{bx - 22},{by + 2} C{bx - 14},{by + drop + 6} {bx + 22 + lw},{by + drop + 8} {bx + 30 + lw},{by + 4} '
                 f'C{bx + 18},{by + 8} {bx - 10},{by + 7} {bx - 22},{by + 2} Z')
        mouth = (f'M{bx - 20},{by + 2} C{bx - 10},{by + drop + 2} {bx + 20 + lw},{by + drop + 4} {bx + 28 + lw},{by + 3} '
                 f'C{bx + 14},{by + 6} {bx - 8},{by + 6} {bx - 20},{by + 2} Z')
        o += path(lower, fl(B['bill'], B['billLine'], 3.6))
        o += path(mouth, f'fill="{B["mouth"]}"')
        if mode != 'o':
            o += ell(bx + 4 + lw / 2, by + drop * 0.55 + 4, 10, drop * 0.28 + 1.5, f'fill="{B["tongue"]}"')
        # the lower lip, drawn over the mouth
        o += path(f'M{bx - 21},{by + 4} C{bx - 12},{by + drop + 7} {bx + 22 + lw},{by + drop + 9} {bx + 30 + lw},{by + 4}',
                  st(B['billLine'], 3.6))
        o += path(f'M{bx - 14},{by + drop + 2} C{bx - 4},{by + drop + 6} {bx + 12},{by + drop + 6} {bx + 22},{by + drop + 2}',
                  st(B['billSh'], 3) + ' opacity=".8"')
    hi = ell(bx - 4, by - 12, 14, 3.6, f'fill="{B["billHi"]}" transform="rotate(-6 {bx - 4} {by - 12})"')
    o += doc.shaded(f'<path d="{upper}" {{a}}/>', B['bill'], B['billSh'], B['billLine'], dx=-3, dy=-4, w=4, hi=hi)
    # nostril + a soft smile crease
    o += ell(bx + 14, by - 9, 2.6, 1.5, f'fill="{B["billLine"]}" opacity=".75"')
    if mode == 'closed':
        o += path(f'M{bx - 22},{by + 2} C{bx - 6},{by + 6} {bx + 16},{by + 5} {bx + 30},{by + 1}',
                  st(B['billSh'], 2.6))
    return o


def tuft():
    """Three soft curled feathers springing from the forehead under the hat brim."""
    o = ''
    o = '<g transform="rotate(-6 156 80)">'
    for d in ('M152,36 C142,26 136,14 140,4 C148,10 154,22 156,34 Z',
              'M164,34 C168,22 178,14 190,14 C186,24 176,32 166,38 Z',
              'M156,34 C152,20 154,8 162,0 C168,10 166,24 161,35 Z'):
        o += path(d, fl(B['fur'], B['furLine'], 3.4))
    o += path('M159,28 C158,20 159,12 162,6', st(B['furHi'], 2.4))
    o += ell(158, 35, 12, 4.4, fl(B['tealSh'], B['tealLine'], 2.6))
    return o + '</g>'


def hat(doc, dy=0):
    """Teal sou'wester: a soft dome, a wide brim that dips low at the back (viewer's left), stitched rim, a button
    on top, tied on with a thin strap; tilted a touch back so the tuft peeks out at the front."""
    o = f'<g transform="translate(0,{f(dy)}) rotate(-6 156 80)">'
    crown = 'M102,84 C98,50 124,30 158,30 C192,30 214,50 212,84 C186,78 128,78 102,84 Z'
    hi = ell(124, 44, 16, 9, f'fill="{B["tealHi"]}" opacity=".95" transform="rotate(-30 124 44)"')
    o += doc.shaded(f'<path d="{crown}" {{a}}/>', B['teal'], B['tealSh'], B['tealLine'], dx=-8, dy=-6, hi=hi)
    # seams on the crown
    o += path('M158,34 C152,48 152,64 156,80 M130,40 C124,52 122,66 124,80', st(B['tealSh'], 3) + ' opacity=".9"')
    o += '</g>'
    return o


def brim(doc, dy=0):
    o = f'<g transform="translate(0,{f(dy)}) rotate(-6 156 80)">'
    b = ('M246,98 C240,104 230,102 218,98 C182,92 132,94 110,104 C100,110 96,122 96,138 C88,148 72,150 64,142 '
         'C54,124 60,98 82,86 C118,68 196,68 230,78 C244,82 252,90 246,98 Z')
    hi = path('M74,112 C80,96 98,86 126,80', st(B['tealHi'], 4.4) + ' opacity=".95"')
    o += doc.shaded(f'<path d="{b}" {{a}}/>', B['teal'], B['tealSh'], B['tealLine'], dx=-3, dy=-5, hi=hi)
    o += path('M70,136 C64,116 74,98 96,90 C130,80 196,80 240,90', st(B['tealSh'], 2) + ' stroke-dasharray="4 5"')
    o += '</g>'
    return o


def head(doc, eyes='open', mo='closed', brows=None, look=(-1, 1)):
    hx, hy, hrx, hry = HEAD
    o = ''
    # fluffy head: a few fluff tufts at the back of the head / cheek (viewer's left)
    o += path('M92,140 C80,140 76,150 82,156 C74,160 78,172 90,170 Z', fl(B['fur'], B['furLine'], 4))
    hd = scallop(hx, hy, hrx, hry, 22, 2.2, a0=0.1, skip=lambda t: -2.2 < math.atan2(math.sin(t), math.cos(t)) < 1.1)
    hi = ell(112, 98, 20, 12, f'fill="{B["furHi"]}" transform="rotate(-38 112 98)"')
    o += doc.shaded(f'<path d="{hd}" {{a}}/>', B['fur'], B['furSh'], B['furLine'], dx=-12, dy=-11, hi=hi)
    # hat crown + tuft + brim
    o += hat(doc)
    o += brim(doc)
    o += tuft()
    # strap from the brim to under the far cheek
    # cheeks
    o += ell(124, 156, 15, 9.5, f'fill="{B["cheek"]}" opacity=".95"')
    o += ell(214, 132, 8, 6, f'fill="{B["cheek"]}" opacity=".9"')
    o += eye(*EYE_N, mode=eyes, look=look)
    o += eye(*EYE_F, mode=eyes, look=(look[0] * 0.8, look[1] * 0.8))
    if brows:
        for (cx, cy, r), lift in zip((EYE_N, EYE_F), brows):
            y = cy - r - 11 - lift
            o += path(f'M{f(cx - 8)},{f(y + 3)} Q{f(cx)},{f(y - 3)} {f(cx + 8)},{f(y + 3)}', st(B['furLine'], 3.6))
    o += bill(doc, mo)
    return o


def boot(doc, x, top, w, far=False, ang=0, dx=0, dy=0):
    """Teal wellington: shaft with a lighter rolled cuff, rounded toe to the right, darker sole."""
    sole = 292
    d = (f'M{x},{top} L{x + w},{top} L{x + w + 1},{sole - 18} C{x + w + 14},{sole - 18} {x + w + 18},{sole - 10} '
         f'{x + w + 17},{sole - 2} C{x + w + 17},{sole} {x + w + 15},{sole} {x + w + 12},{sole} L{x + 2},{sole} '
         f'C{x - 2},{sole} {x - 3},{sole - 3} {x - 2},{sole - 8} Z')
    base, shade = (B['tealSh'], '#2E6464') if far else (B['teal'], B['tealSh'])
    o = f'<g transform="translate({f(dx)},{f(dy)}) rotate({f(ang)} {f(x + w / 2)} {f(top + 20)})">'
    hi = path(f'M{x + 7},{top + 14} L{x + 7},{sole - 10}', st(B['tealHi'], 4) + ' opacity=".9"') if not far else None
    o += doc.shaded(f'<path d="{d}" {{a}}/>', base, shade, B['tealLine'], dx=-4, dy=-3, w=4, hi=hi)
    o += path(f'M{x - 1},{sole - 5} L{x + w + 16},{sole - 5}', st(B['tealLine'], 3.2))
    o += rect(x - 3, top - 2, w + 6, 11, 5, fl(B['tealHi'] if not far else B['teal'], B['tealLine'], 3.6))
    return o + '</g>'


def body(doc, splash=False):
    o = ''
    # tail: a perky little upturned feather tuft at the back
    o += path('M92,206 C78,200 70,188 72,174 C80,180 86,182 92,180 C84,172 84,164 88,158 C96,168 104,176 108,190 Z',
              fl(B['fur'], B['furLine'], 4))
    if not splash:
        o += boot(doc, *BOOT_F, far=True)
    bx, by, brx, bry = BODY
    bd = scallop(bx, by, brx, bry, 24, 2.4, a0=0.05, skip=lambda t: -2.4 < math.atan2(math.sin(t), math.cos(t)) < -0.6)
    hi = ell(110, 192, 16, 9, f'fill="{B["furHi"]}" transform="rotate(-30 110 192)"')
    belly = ell(170, 230, 34, 28, f'fill="{B["belly"]}" opacity=".85"')
    o += doc.shaded(f'<path d="{bd}" {{a}}/>', B['fur'], B['furSh'], B['furLine'], dx=-10, dy=-9, hi=hi + belly)
    # a few fluffy chest feather flicks
    o += path('M176,214 q4,5 8,0 M160,240 q4,5 8,0 M186,236 q4,5 8,0', st(B['furSh'], 2.6))
    if splash:   # boots tucked up under the tummy
        o += boot(doc, *BOOT_F, far=True, ang=28, dx=-14, dy=-24)
        o += boot(doc, *BOOT_N, ang=22, dx=-6, dy=-22)
    else:
        o += boot(doc, *BOOT_N)
    return o


FIT = 0.9   # whole duckling scaled about the feet anchor so the tuft / umbrella / splash jump fit the viewBox
F_REST, N_REST = (SH_F, 22, 1), (SH_N, -18, 1)
POSES = {
    #          eyes      bill      far wing                near wing                tilt  brows   look
    'idle':    ('open',  'closed', F_REST,                 N_REST,                    0, None,     (-1, 1)),
    'blink':   ('closed', 'closed', F_REST,                N_REST,                    0, None,     (-1, 1)),
    'talk':    ('open',  'talk',   (SH_F, 32, 1),          (SH_N, -34, 1),            0, None,     (-1, 1)),
    'happy':   ('wide',  'smile',  (SH_F, 58, 1),          (SH_N, -62, 1),            0, None,     (-1, 0)),
    'cheer':   ('happy', 'big',    ((100, 200), 150, 1.05), ((200, 202), -88, 1.05),  0, None,     (0, 0)),
    'think':   ('look',  'closed', F_REST,                 ((200, 206), 170, 0.56),   6, (0, 5),   (3, -5)),
    'oops':    ('wide',  'o',      (SH_F, 40, 0.95),       ((198, 202), -78, 1),     -6, (7, 0),   (-2, 1)),
    'wave':    ('open',  'smile',  ((100, 200), 152, 1.05), ((198, 202), -40, 1),     0, None,     (-1, 1)),
    'point':   ('look',  'talk',   F_REST,                 ((200, 212), -112, 1.12),  0, (3, 3),   (3, -3)),
    'splash':  ('happy', 'big',    ((100, 186), 104, 1.05), ((200, 184), -104, 1.05), 0, None,     (0, 0)),
    'title':   ('wide',  'smile',  ((100, 200), 152, 1.05), ((198, 204), -40, 1),      0, None,     (-1, 1)),
}
SPLASH_UP = 20


UMB_TOP = (204, 8)                 # canopy centre (title pose), above and just behind the hat


def umbrella(doc, grip):
    """Small open umbrella, teal + cream stripes. The canopy sits above the hat (UMB_TOP); the wooden shaft runs
    down BEHIND the head to the near wing tip (grip), the crook hangs just below it."""
    gx, gy = grip
    vx, vy = UMB_TOP[0] - gx, UMB_TOP[1] - gy
    L = math.hypot(vx, vy)
    ang = math.degrees(math.atan2(vx, -vy))        # rotation that maps (0,-L) onto the shaft direction
    r = 76
    o = f'<g transform="translate({f(gx)},{f(gy)}) rotate({f(ang)}) translate(0,{f(-L)})">'
    # shaft (drawn first, the canopy covers its top) + crook below the grip
    o += path(f'M0,-6 L0,{f(L + 14)}', st('#7A5A3A', 6.4)) + path(f'M0,-6 L0,{f(L + 14)}', st('#B98A5A', 3))
    hk = f'M0,{f(L + 14)} C0,{f(L + 28)} -16,{f(L + 28)} -16,{f(L + 16)}'
    o += path(hk, st('#7A5A3A', 6.4)) + path(hk, st('#B98A5A', 3))
    # canopy: 6 scalloped panels, alternating teal and cream
    n = 6
    xs = [-r + 2 * r * i / n for i in range(n + 1)]
    ey = 26
    tip = lambda i: ey - (6 if 0 < i < n else 0)
    for i in range(n):
        x0, x1 = xs[i], xs[i + 1]
        col = B['teal'] if i % 2 == 0 else B['cream']
        o += path(f'M0,-34 Q{f(x0 / 2)},{f(-30 + abs(x0) * 0.05)} {f(x0)},{f(tip(i))} '
                  f'Q{f((x0 + x1) / 2)},{f(ey - 14)} {f(x1)},{f(tip(i + 1))} '
                  f'Q{f(x1 / 2)},{f(-30 + abs(x1) * 0.05)} 0,-34 Z', f'fill="{col}"')
    outline = f'M{f(-r)},{ey} Q{f(-r + 6)},-30 0,-34 Q{f(r - 6)},-30 {f(r)},{ey} '
    for i in range(n, 0, -1):
        outline += f'Q{f((xs[i - 1] + xs[i]) / 2)},{f(ey - 14)} {f(xs[i - 1])},{f(tip(i - 1))} '
    o += path(outline + 'Z', st(B['tealLine'], 4))
    o += path('M-60,-2 Q-46,-26 -20,-30', st('#FFFFFF', 4) + ' opacity=".6"')
    o += circ(0, -38, 5, fl(B['tealHi'], B['tealLine'], 3))
    for i, x in enumerate(xs):   # rib tips
        o += circ(x, tip(i), 2.6, f'fill="{B["tealLine"]}"')
    return o + '</g>'


def bibi(doc, pose):
    eyes, mo, aF, aN, tilt, brows, look = POSES[pose]
    o = ''
    if pose == 'title':
        o += umbrella(doc, local_pt(*aN, TIP))
    if pose not in ('cheer', 'title', 'wave'):
        o += wing(doc, *aF, far=True)
    o += body(doc, splash=(pose == 'splash'))
    if pose in ('cheer', 'wave', 'title'):     # raised far wing: above the shoulder, over the body but behind the head
        o += wing(doc, *aF, far=True)
    hd = head(doc, eyes, mo, brows, look)
    if tilt:
        hd = f'<g transform="rotate({tilt} {NECK[0]} {NECK[1]})">{hd}</g>'
    o += hd
    if pose in ('wave', 'title'):     # motion lines beside the waving (far) wing
        o += path('M58,168 Q46,150 52,130 M42,176 Q26,150 36,122', st(B['tealHi'], 4.4))
    if pose == 'cheer':
        o += sparkle(36, 118, 10) + sparkle(268, 92, 9) + sparkle(26, 76, 6) + sparkle(284, 60, 6)
    if pose == 'think':
        for (x, y, r) in ((240, 64, 4.5), (254, 46, 6.5), (270, 24, 9)):
            o += circ(x, y, r, fl('#FFFFFF', B['furLine'], 2.6))
    if pose == 'oops':   # a small friendly "?" drawn as a path
        q = 'M244,40 C244,24 270,22 270,38 C270,50 256,50 256,64'
        o += path(q, st(B['tealLine'], 8)) + path(q, st(B['tealHi'], 4))
        o += circ(256, 80, 5, fl(B['tealHi'], B['tealLine'], 2.6))
    o += wing(doc, *aN)
    o = f'<g transform="translate(150,292) scale({FIT}) translate(-150,-292)">{o}</g>'
    if pose == 'splash':
        o = f'<g transform="translate(0,{-SPLASH_UP})">{o}</g>'
        # little drops flicked up from the boots (the puddle splash itself is a particle effect)
        o += droplet(92, 262, 5) + droplet(214, 258, 5) + droplet(70, 240, 3.6) + droplet(236, 236, 3.6)
    return o


def hand_table():
    out = {}
    for pose, p in POSES.items():
        sh, ang, sc = p[2] if pose == 'wave' else p[3]   # wave: the far wing is the one up in the air
        x, y = local_pt(sh, ang, sc, TIP)
        x, y = 150 + (x - 150) * FIT, 292 + (y - 292) * FIT
        if pose == 'splash':
            y -= SPLASH_UP
        out[pose] = [round(x), round(y)]
    return out


def write_bibi():
    for pose in POSES:
        d = Doc('b')
        b = bibi(d, pose)
        write(f'characters/bibi_{pose}.svg', svg(300, 300, b, ''.join(d.defs)))
    tbl = hand_table()
    os.makedirs(os.path.dirname(HAND_JSON), exist_ok=True)
    with open(HAND_JSON, 'w') as fh:
        fh.write('{\n "_about": ' + json.dumps(
            'Bibi near (right) wing-tip point per frame, [x, y] in the 0 0 300 300 viewBox (feet anchor 150,292). '
            '"point" is the wing pointing up-right (use it for the hint); "wave" gives the waving FAR (left) wing tip; '
            '"title" gives the near wing tip holding the umbrella crook. '
            'Wing tip radius ~10 px at viewBox scale.')
                 + ',\n')
        items = list(tbl.items())
        for i, (k, v) in enumerate(items):
            fh.write(f' "{k}": [{v[0]}, {v[1]}]' + (',\n' if i < len(items) - 1 else '\n'))
        fh.write('}\n')
    return tbl


# ======================================================================= BUTTERFLY
BF = {'wing': '#9FB6F0', 'wingSh': '#839BDB', 'wingLine': '#5A6EA8', 'spot': '#F7B39B', 'spotLine': '#D98A74',
      'body': '#7A6A62', 'bodyLine': '#4E423C', 'hi': '#D6E0FA'}


def butterfly(flap=False):
    d = Doc('f')
    o = ''
    if not flap:
        # far wings (behind, a shade darker, peeking up-left)
        o += path('M58,48 C46,22 30,10 18,16 C8,24 14,44 30,52 Z', fl(BF['wingSh'], BF['wingLine'], 3.4))
        o += path('M56,56 C40,60 26,72 30,84 C38,92 52,82 58,64 Z', fl(BF['wingSh'], BF['wingLine'], 3.4))
        # near fore wing (big, round) and hind wing
        fw = 'M62,50 C58,20 40,2 22,6 C6,10 4,34 18,46 C30,56 48,56 62,50 Z'
        hw = 'M62,54 C46,56 28,66 28,82 C30,96 50,96 58,82 C64,72 64,62 62,54 Z'
        hi = ell(26, 20, 9, 5, f'fill="{BF["hi"]}" transform="rotate(-30 26 20)"')
        o += d.shaded(f'<path d="{hw}" {{a}}/>', BF['wing'], BF['wingSh'], BF['wingLine'], -3, -3, 3.6)
        o += d.shaded(f'<path d="{fw}" {{a}}/>', BF['wing'], BF['wingSh'], BF['wingLine'], -4, -4, 3.6, hi)
        o += circ(32, 30, 8, fl(BF['spot'], BF['spotLine'], 2.4)) + circ(18, 32, 4, f'fill="{BF["spot"]}"')
        o += circ(44, 78, 6.5, fl(BF['spot'], BF['spotLine'], 2.2)) + circ(36, 88, 3, f'fill="{BF["spot"]}"')
        o += path('M58,48 C46,40 32,30 24,20', st(BF['wingSh'], 2) + ' opacity=".8"')
    else:
        # wings folded up above the body (seen edge-on-ish): tall narrow pair
        o += path('M60,50 C56,30 52,10 60,2 C70,4 72,24 66,50 Z', fl(BF['wingSh'], BF['wingLine'], 3.4))
        fw = 'M60,52 C48,36 40,14 48,4 C60,0 70,20 68,50 Z'
        hi = ell(52, 14, 4, 6, f'fill="{BF["hi"]}"')
        o += d.shaded(f'<path d="{fw}" {{a}}/>', BF['wing'], BF['wingSh'], BF['wingLine'], -3, -3, 3.6, hi)
        o += circ(56, 22, 5, fl(BF['spot'], BF['spotLine'], 2.2))
        hw = 'M60,54 C50,48 40,44 38,54 C38,62 50,64 60,58 Z'
        o += d.shaded(f'<path d="{hw}" {{a}}/>', BF['wing'], BF['wingSh'], BF['wingLine'], -2, -2, 3.2)
    # body: round little segments + head facing right
    o += ell(64, 60, 17, 9, fl(BF['body'], BF['bodyLine'], 3.4) + ' transform="rotate(-18 64 60)"')
    o += path('M56,60 Q58,66 62,64 M64,58 Q66,64 70,62', st(BF['bodyLine'], 1.8) + ' opacity=".7"')
    o += circ(84, 50, 13, fl(BF['body'], BF['bodyLine'], 3.4))
    o += ell(80, 45, 4, 2.4, f'fill="{BF["hi"]}" opacity=".7"')
    # antennae
    o += path('M86,38 C88,26 94,18 100,16 M92,40 C98,30 106,26 112,26', st(BF['bodyLine'], 2.6))
    o += circ(100, 16, 3.6, f'fill="{BF["spot"]}"') + circ(112, 26, 3.6, f'fill="{BF["spot"]}"')
    # face: big eye, cheek, smile
    o += ell(89, 49, 3.8, 4.6, 'fill="#2B2438"') + circ(88, 47.4, 1.6, 'fill="#FFFFFF"')
    o += ell(90, 57, 3.6, 2.2, f'fill="{BF["spot"]}"')
    o += path('M92,55 Q95,58 97,54', st('#2B2438', 1.8))
    return svg(120, 100, o, ''.join(d.defs))


# ======================================================================= MOLEHILL / MOLE
SO = {'fill': '#8A6A4E', 'shade': '#6E523A', 'line': '#4E3A28', 'hi': '#A3846A', 'pebble': '#C9BBA8',
      'pebLine': '#8E8070', 'leaf': '#8DBE6A', 'leafLine': '#5C8A42'}


def molehill():
    d = Doc('h')
    o = ell(80, 86, 72, 5, 'fill="#3A2A1E" opacity=".18"')
    m = ('M8,88 C10,70 26,60 40,50 C50,30 68,22 82,24 C98,24 112,34 120,48 C136,56 150,70 152,88 Z')
    hi = path('M34,58 C44,46 54,36 66,30', st(SO['hi'], 5) + ' opacity=".9"')
    o += d.shaded(f'<path d="{m}" {{a}}/>', SO['fill'], SO['shade'], SO['line'], -8, -6, 4, hi)
    # crumbs / clods and pebbles
    for (x, y, r) in ((44, 72, 5), (70, 64, 4), (104, 70, 5.5), (126, 78, 4), (88, 46, 3.6), (58, 50, 3)):
        o += circ(x, y, r, f'fill="{SO["shade"]}"')
        o += circ(x - r * 0.3, y - r * 0.3, r * 0.4, f'fill="{SO["hi"]}" opacity=".8"')
    for (x, y, rx, ry) in ((30, 80, 7, 5), (118, 60, 6, 4.4), (140, 82, 5, 3.6)):
        o += ell(x, y, rx, ry, fl(SO['pebble'], SO['pebLine'], 2.4))
        o += ell(x - rx * 0.3, y - ry * 0.4, rx * 0.4, ry * 0.3, 'fill="#FFFFFF" opacity=".6"')
    # the dark opening at the top (where the mole peeks out)
    o += ell(80, 30, 24, 6, fl('#3E2C1E', SO['line'], 3))
    # sprout on the right shoulder
    o += path('M112,44 C112,36 114,30 118,26', st(SO['leafLine'], 3.4))
    o += path('M118,26 C110,18 100,20 100,26 C106,30 114,30 118,26 Z', fl(SO['leaf'], SO['leafLine'], 2.6))
    o += path('M118,26 C124,16 134,16 136,22 C130,28 122,28 118,26 Z', fl(SO['leaf'], SO['leafLine'], 2.6))
    return svg(160, 90, o, ''.join(d.defs))


MO = {'fill': '#7A6A66', 'shade': '#655652', 'line': '#433834', 'hi': '#968783', 'nose': '#F29AA6',
      'noseLine': '#C46A7A', 'paw': '#F6B8BE', 'pawLine': '#C47F88', 'belly': '#8E7E79'}


def mole(happy=False):
    d = Doc('u')
    o = ''
    # body + head: one velvety bean, peeking up (bottom is clipped by the molehill in game)
    bt = 'M14,120 C12,90 16,52 36,34 C46,24 74,24 84,34 C104,52 108,90 106,120 Z'
    hi = ell(40, 46, 12, 7, f'fill="{MO["hi"]}" transform="rotate(-35 40 46)"')
    o += d.shaded(f'<path d="{bt}" {{a}}/>', MO['fill'], MO['shade'], MO['line'], -7, -6, 4, hi)
    # velvet tuft on top
    o += path('M52,30 C50,24 52,20 55,18 M60,28 C59,22 61,18 64,16 M67,30 C68,25 70,22 73,21', st(MO['line'], 2.6))
    o += ell(60, 92, 30, 24, f'fill="{MO["belly"]}" opacity=".55"')
    # cheeks
    o += ell(32, 66, 8, 5, 'fill="#F6B1A0" opacity=".85"') + ell(88, 66, 8, 5, 'fill="#F6B1A0" opacity=".85"')
    # eyes: tiny round
    if happy:
        for cx in (44, 76):
            o += path(f'M{cx - 6},{54} Q{cx},{45} {cx + 6},{54}', st('#2B2224', 3.8))
    else:
        for cx in (44, 76):
            o += circ(cx, 52, 5, 'fill="#2B2224"') + circ(cx - 1.6, 50.4, 1.9, 'fill="#FFFFFF"')
    # big pink nose + mouth
    o += ell(60, 64, 12, 8.5, fl(MO['nose'], MO['noseLine'], 2.8))
    o += ell(56, 61, 4, 2.2, 'fill="#FFFFFF" opacity=".7"')
    if happy:
        o += path('M50,74 Q60,86 70,74 Q60,80 50,74 Z', fl('#7A3A3F', MO['line'], 2.4))
    else:
        o += path('M53,74 Q56,78 60,74 Q64,78 67,74', st(MO['line'], 2.4))
    # whiskers
    for s in (-1, 1):
        o += path(f'M{60 + s * 13},{64} L{60 + s * 30},{60} M{60 + s * 13},{68} L{60 + s * 30},{70}',
                  st(MO['hi'], 1.8))

    def paw(cx, cy, ang):
        g = f'<g transform="rotate({ang} {cx} {cy})">'
        g += ell(cx, cy, 15, 11, fl(MO['paw'], MO['pawLine'], 3))
        for k in (-8, -2.6, 2.6, 8):
            g += ell(cx + k, cy - 10, 3.4, 5, fl(MO['paw'], MO['pawLine'], 2.2))
        g += ell(cx, cy + 2, 6, 4, f'fill="#FFFFFF" opacity=".45"')
        return g + '</g>'
    if happy:
        o += paw(18, 52, -30) + paw(102, 52, 30)
    else:
        o += paw(34, 104, -8) + paw(86, 104, 8)
    if happy:
        o += sparkle(10, 22, 6, '#FFFDF2', '#C9BBA8') + sparkle(110, 18, 7, '#FFFDF2', '#C9BBA8')
    return svg(120, 120, o, ''.join(d.defs))


# ======================================================================= ICON
FLOWER = ('#E84A4A', '#A8282E', '#F7A0A0')


def flower(cx, cy, r):
    base, dark, light = FLOWER
    o = ''
    for i in range(5):
        a = -90 + i * 72
        px, py = cx + r * 0.62 * math.cos(math.radians(a)), cy + r * 0.62 * math.sin(math.radians(a))
        o += ell(px, py, r * 0.5, r * 0.42, fl(base, dark, 5) + f' transform="rotate({a} {f(px)} {f(py)})"')
    o += circ(cx, cy, r * 0.42, fl(light, dark, 4))
    o += circ(cx, cy, r * 0.3, fl('#E0A63A', '#9A6A1A', 3.4))
    # tiny happy face
    o += circ(cx - 6, cy - 2, 2.6, 'fill="#5A3A1A"') + circ(cx + 6, cy - 2, 2.6, 'fill="#5A3A1A"')
    o += path(f'M{cx - 6},{cy + 5} Q{cx},{cy + 11} {cx + 6},{cy + 5}', st('#5A3A1A', 2.4))
    return o


def icon():
    d = Doc('i')
    g = d.uid('s')
    d.defs.append(f'<linearGradient id="{g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B58FC4"/>'
                  f'<stop offset=".45" stop-color="#F6A982"/><stop offset="1" stop-color="#FFE3B6"/></linearGradient>')
    o = rect(0, 0, 512, 512, 0, f'fill="url(#{g})"')
    # soft pastel rainbow
    for i, col in enumerate(('#F7B8B0', '#FBD3A6', '#FBEDB0', '#C8E8C0', '#BCDDF2', '#D6C6EE')):
        r = 300 - i * 18
        o += path(f'M{256 - r + 120},{400} A{r},{r} 0 0 1 {256 + r + 120},{400}', st(col, 18) + ' opacity=".85"')
    # rain cloud remnants + falling drops
    o += path('M30,120 C20,96 50,80 70,92 C80,70 120,72 126,96 C150,94 156,124 134,130 L40,130 C26,130 22,124 30,120 Z',
              fl('#FFFFFF', '#C9B8D0', 4) + ' opacity=".9"')
    for (x, y) in ((60, 160), (96, 176), (440, 70), (470, 110)):
        o += droplet(x, y, 5)
    # garden: hedge band + lawn + sandy bed
    o += path('M0,330 C60,300 120,316 170,304 C230,292 290,318 350,302 C410,290 470,306 512,296 L512,512 L0,512 Z',
              fl('#6E9A62', '#557A4A', 0))
    o += path('M0,382 C120,366 380,366 512,378 L512,512 L0,512 Z', 'fill="#8DBE6A"')
    o += ell(330, 452, 200, 56, fl('#EFE2C6', '#B98A5A', 10))
    for (x, y) in ((220, 450), (300, 470), (400, 440), (460, 462), (260, 428)):
        o += circ(x, y, 3, 'fill="#E2D1AE"')
    # glowing raindrop path curving to the flower
    pts = [(170, 470), (214, 456), (256, 464), (298, 452), (338, 436), (372, 414)]
    o += path('M170,470 C230,440 260,480 300,452 C330,432 350,428 372,410', st('#FFF6D8', 34) + ' opacity=".55"')
    for (x, y) in pts:
        o += circ(x, y, 17, 'fill="#FFFFFF" opacity=".6"')
        o += droplet(x, y, 9, '#4FB3E8', '#2A7DB8', 3)
        o += circ(x - 3, y - 2, 2.4, 'fill="#FFFFFF"')
    # big flower at the end on a stem
    o += path('M420,440 C418,410 420,380 424,352', st('#2A8343', 9))
    o += path('M420,420 C440,410 456,414 462,400 C446,394 430,400 420,420 Z', fl('#4CC26B', '#2A8343', 3.4))
    o += flower(426, 330, 52)
    o += sparkle(486, 280, 12) + sparkle(372, 270, 9) + sparkle(490, 370, 8)
    # Bibi with her umbrella, bottom-left
    nd = Doc('ib')
    nb = bibi(nd, 'title')
    d.defs.extend(nd.defs)
    sc = 1.24
    tx, ty = -14, 508 - 292 * sc
    o += f'<g transform="translate({f(tx)},{f(ty)}) scale({sc})">{nb}</g>'
    return svg(512, 512, o, ''.join(d.defs))


OLD = ['bibi_pipe.svg', 'bird.svg', 'bird_flap.svg', 'sack.svg', 'mouse.svg', 'mouse_happy.svg']


def main():
    tbl = write_bibi()
    write('characters/butterfly.svg', butterfly(False))
    write('characters/butterfly_flap.svg', butterfly(True))
    write('characters/molehill.svg', molehill())
    write('characters/mole.svg', mole(False))
    write('characters/mole_happy.svg', mole(True))
    write('icon.svg', icon())
    for n in OLD:
        p = os.path.join(OUT, 'characters', n)
        if os.path.exists(p):
            os.remove(p)
    for k, v in tbl.items():
        print(f'{k:8s} wingTip={v}')


if __name__ == '__main__':
    main()
