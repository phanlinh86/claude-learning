#!/usr/bin/env python3
"""Character / UI art generator for Bin's Jungle Blooms (character artist A). 100 % original art.

Writes (relative to game/assets/default/):
  characters/bin_body_{sit,hop,hang}.svg   0 0 256 256
        Bin the little baby turtle boy: warm caramel shell with honey hexagon plates and a cream rim, cream belly plate
        with soft segment lines, mint-olive skin, stubby legs with tiny cream toenails. 3/4 view facing RIGHT, no head,
        no right (pointing) front leg, no tail (code draws the pointing front leg + the tiny pointed tail).
        The torso path is byte-identical in every frame.
        sit/hop: feet-seat (128,244), neck socket (128,118), shoulder (152,136), tail root (84,220).
        hang: hand point (128,18) (both front feet on the liana; code draws the feet over the hat), socket (128,118),
        tail root (84,200).
  characters/bin_head_{idle,blink,talk,happy,cheer,think,oops}.svg   0 0 192 192
        Same round mint-olive turtle head + cream explorer hat (teal band, a small leaf tucked in) + the cream shell-
        opening rim round the neck in every mood; only the eyes / brows / mouth / cheeks change. Neck joint (96,172)
        sits inside the cream rim. Head box side in game = HEAD_SCALE * body h  (JB.BinArt.ANCHORS.headScale).
  characters/bin_title.svg   0 0 320 480   Bin holding the liana with one front foot, waving the other
        (vine end at the top-left (38,14) = where render.js's _hangingBao joins its own rope)
  characters/ptero.svg, ptero_flap.svg       0 0 256 192  friendly hornbill (wings down / wings up), front view, a liana
        vine held in its feet: FEET ANCHOR (128,158) = where the vine stub ends (straight down)
  characters/ptero_baby.svg, ptero_baby_flap.svg  0 0 128 128  little pale-mint tree frog on a leaf facing right,
        bottom centre (64,124); flap = throat balloon puffed ("ribbit", the tap reaction)
  characters/trike.svg, trike_hop.svg        0 0 192 128  little sand gecko facing right, feet on the bottom edge
        (96,122); hop = jumping, legs out, tail up
  characters/dragonfly.svg                   0 0 128 128  teal-lilac hummingbird hovering (wings a blur), centred (64,64)
  ui/star.svg, ui/star_empty.svg            0 0 64 64   gold star with a soft shine / empty pale star
  icon.svg                                  0 0 512 512   Bin peeking up beside a blooming jungle flower on jungle
        green (full bleed)

Usage: python3 tools/art_bin.py [outDir]
Rules (docs/DESIGN.md §3): flat cartoon, ~3-4 px forest-ink outline #2E3A2C (never black), one-step cel shading,
no <text>/fonts/scripts/external refs, no filters, width/height = viewBox. Deterministic output.
"""
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'game', 'assets', 'default')

# ---------------------------------------------------------------- palette (DESIGN.md §3)
G = {
    'ink': '#2E3A2C', 'eye': '#26302A', 'hi': '#FFFFFF',
    'skin': '#B5CF98', 'skinSh': '#98B67E', 'skinHi': '#D3E5BC', 'spot': '#A3C188',
    'shell': '#C08A55', 'shellSh': '#A37042', 'plate': '#DDB077', 'plateHi': '#EECB95', 'plateLn': '#A9763F',
    'rim': '#F2DDB4', 'rimSh': '#D9BF8E',
    'belly': '#F4E6C4', 'bellySh': '#E1CDA0', 'nail': '#F4E6C4',
    'cheek': '#F2A9A0', 'mouth': '#A04E58', 'tongue': '#EE949C',
    'hat': '#EFE2C2', 'hatSh': '#D8C79F', 'hatHi': '#FBF5E6',
    'band': '#6FB3A8', 'bandSh': '#559A8F', 'bandHi': '#9BD0C6',
    'leaf': '#7FA06E', 'leafSh': '#5F7F5A', 'leafHi': '#A9C29A',
    'vine': '#8A7A4E', 'vineDk': '#5C5034', 'vineHi': '#B3A274',
    'gold': '#FFE08A',
}
LW = 5.0                 # outline in body units (viewBox 256) = ~3 px at h 150
HEAD_SCALE = 0.52        # head box side / body h
HK = HEAD_SCALE * 256 / 192   # body units per head unit (0.693)
LWH = round(LW / HK, 2)  # head outline in head units so it matches the body outline on screen
FEET, SOCKET, SHOULDER, TAIL = (128, 244), (128, 118), (152, 136), (84, 220)
HAND, HANG_TAIL = (128, 18), (84, 200)
JOINT = (96, 172)
PTERO_FEET = (128, 158)
INK = G['ink']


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


def ell(cx, cy, rx, ry, extra=''):
    return f'<ellipse cx="{f(cx)}" cy="{f(cy)}" rx="{f(rx)}" ry="{f(ry)}" {extra}/>'


def circ(cx, cy, r, extra=''):
    return f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}" {extra}/>'


def path(d, extra=''):
    return f'<path d="{d}" {extra}/>'


def stroke(col, w, fill='none'):
    return f'fill="{fill}" stroke="{col}" stroke-width="{f(w)}" stroke-linecap="round" stroke-linejoin="round"'


def filled(fill, line=INK, w=LW):
    return f'fill="{fill}" stroke="{line}" stroke-width="{f(w)}" stroke-linejoin="round"'


def poly(pts, close=True):
    return 'M' + ' L'.join(f'{f(x)},{f(y)}' for x, y in pts) + (' Z' if close else '')


def smooth(pts, close=True):
    """Closed (or open) Catmull-Rom spline through pts as cubic Béziers."""
    n = len(pts)
    d = f'M{f(pts[0][0])},{f(pts[0][1])}'
    rng = range(n) if close else range(n - 1)
    for i in rng:
        p0 = pts[(i - 1) % n] if close or i > 0 else pts[0]
        p1 = pts[i]
        p2 = pts[(i + 1) % n]
        p3 = pts[(i + 2) % n] if close or i + 2 < n else pts[-1]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += f' C{f(c1[0])},{f(c1[1])} {f(c2[0])},{f(c2[1])} {f(p2[0])},{f(p2[1])}'
    return d + (' Z' if close else '')


def ell_d(cx, cy, rx, ry):
    return (f'M{f(cx - rx)},{f(cy)} A{f(rx)},{f(ry)} 0 1 0 {f(cx + rx)},{f(cy)} '
            f'A{f(rx)},{f(ry)} 0 1 0 {f(cx - rx)},{f(cy)} Z')


def rot(deg, cx, cy):
    return f'transform="rotate({f(deg)} {f(cx)} {f(cy)})"'


def qpt(pts, t):
    if len(pts) == 2:
        return (pts[0][0] + (pts[1][0] - pts[0][0]) * t, pts[0][1] + (pts[1][1] - pts[0][1]) * t)
    a, b, c = pts
    m = 1 - t
    return (m * m * a[0] + 2 * m * t * b[0] + t * t * c[0], m * m * a[1] + 2 * m * t * b[1] + t * t * c[1])


def rounded_star(cx, cy, ro, ri, rr=0.18, rot_=-90):
    pts = []
    for i in range(10):
        r = ro if i % 2 == 0 else ri
        a = math.radians(rot_ + i * 36)
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    d = ''
    for i in range(10):
        p = pts[i]
        if i % 2 == 0:
            a, b = pts[i - 1], pts[(i + 1) % 10]
            s = (p[0] + (a[0] - p[0]) * rr, p[1] + (a[1] - p[1]) * rr)
            e = (p[0] + (b[0] - p[0]) * rr, p[1] + (b[1] - p[1]) * rr)
            d += ('M' if not d else ' L') + f'{f(s[0])},{f(s[1])} Q{f(p[0])},{f(p[1])} {f(e[0])},{f(e[1])}'
        else:
            d += f' L{f(p[0])},{f(p[1])}'
    return d + ' Z'


def sparkle(x, y, r, col='#FFFFFF', extra=''):
    return path(f'M{f(x)},{f(y - r)} Q{f(x)},{f(y)} {f(x + r)},{f(y)} Q{f(x)},{f(y)} {f(x)},{f(y + r)} '
                f'Q{f(x)},{f(y)} {f(x - r)},{f(y)} Q{f(x)},{f(y)} {f(x)},{f(y - r)} Z', f'fill="{col}" {extra}')


def union(ds, fill, line=INK, lw=LW):
    """Several closed shapes drawn as ONE outlined blob: all outlines (2·lw strokes) first, then all fills."""
    g = ''.join(path(d, f'fill="{line}" stroke="{line}" stroke-width="{f(2 * lw)}" stroke-linejoin="round"') for d in ds)
    g += ''.join(path(d, f'fill="{fill}"') for d in ds)
    return g


def spiral(cx, cy, R, turns=2.4, r0=1.5, phase=0.0, n=60):
    pts = []
    for i in range(n + 1):
        t = i / n
        a = phase + t * turns * 2 * math.pi
        r = r0 + (R - r0) * t
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return poly(pts, close=False)




def tuft_d(bx, by, ang, L, W):
    """A soft rounded spine tuft: base centre (bx, by), pointing at ang (rad), length L, base width W (never sharp)."""
    ca, sa = math.cos(ang), math.sin(ang)
    nx, ny = -sa, ca
    p = lambda u, v: (bx + ca * u + nx * v, by + sa * u + ny * v)
    a, b = p(0, -W / 2), p(0, W / 2)
    c1, c2 = p(L * 0.55, -W * 0.48), p(L * 0.55, W * 0.42)
    t1, t2 = p(L * 0.92, -W * 0.2), p(L * 0.92, W * 0.16)
    tip = p(L, 0)
    return (f'M{f(a[0])},{f(a[1])} Q{f(c1[0])},{f(c1[1])} {f(t1[0])},{f(t1[1])} Q{f(tip[0])},{f(tip[1])} {f(t2[0])},{f(t2[1])} '
            f'Q{f(c2[0])},{f(c2[1])} {f(b[0])},{f(b[1])} Z')


def tuft_tip_line(bx, by, ang, L, W, lw):
    ca, sa = math.cos(ang), math.sin(ang)
    nx, ny = -sa, ca
    s = (bx + ca * L * 0.45 - nx * W * 0.08, by + sa * L * 0.45 - ny * W * 0.08)
    e = (bx + ca * L * 0.82, by + sa * L * 0.82)
    return path(f'M{f(s[0])},{f(s[1])} L{f(e[0])},{f(e[1])}', stroke(G['spineTip'], lw) + ' opacity="0.9"')


# ======================================================================= limbs (body units)
def limb_d(pts, w0, w1, bulge):
    """Closed limb blade along the quadratic through pts: width w0 at the root, bulging, w1 at the end."""
    n = 18
    C = [qpt(pts, i / n) for i in range(n + 1)]
    L, R = [], []
    for i in range(n + 1):
        a, b = C[max(0, i - 1)], C[min(n, i + 1)]
        tx, ty = b[0] - a[0], b[1] - a[1]
        tl = math.hypot(tx, ty) or 1
        tx, ty = tx / tl, ty / tl
        t = i / n
        w = (w0 + (w1 - w0) * t + bulge * math.sin(math.pi * t)) / 2
        L.append((C[i][0] + ty * w, C[i][1] - tx * w))
        R.append((C[i][0] - ty * w, C[i][1] + tx * w))
    return poly(L + R[::-1]), C[-1], L, R


def leaf_d(x, y, a, L, wk=0.34):
    """A pointed leaf from its stem point (x, y) toward angle a (deg), length L."""
    ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
    nx, ny = -sa, ca
    tip = (x + ca * L, y + sa * L)
    c1 = (x + ca * L * 0.45 + nx * L * wk, y + sa * L * 0.45 + ny * L * wk)
    c2 = (x + ca * L * 0.45 - nx * L * wk, y + sa * L * 0.45 - ny * L * wk)
    return f'M{f(x)},{f(y)} Q{f(c1[0])},{f(c1[1])} {f(tip[0])},{f(tip[1])} Q{f(c2[0])},{f(c2[1])} {f(x)},{f(y)} Z'


def leaf(x, y, a, L, lw=2.4, col=None, line=INK, wk=0.34):
    ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
    g = path(leaf_d(x, y, a, L, wk), filled(col or G['leaf'], line, lw))
    g += path(f'M{f(x + ca * L * 0.12)},{f(y + sa * L * 0.12)} L{f(x + ca * L * 0.72)},{f(y + sa * L * 0.72)}',
              stroke(G['leafHi'], max(1.2, lw * 0.6)) + ' opacity="0.95"')
    return g


def nails(x, y, ang, r, lw=1.8):
    """Three tiny cream toenails round the front of a round foot (centre x, y, radius r) facing ang (rad)."""
    g = ''
    for da in (-0.62, 0, 0.62):
        a = ang + da
        g += ell(x + math.cos(a) * r * 0.78, y + math.sin(a) * r * 0.78, r * 0.26, r * 0.22,
                 f'fill="{G["nail"]}" stroke="{INK}" stroke-width="{f(lw)}"')
    return g


# ======================================================================= limbs (body units)
def arm(pts, w0=20, w1=16, bulge=3, paw_r=10, far=False, lw=LW, paw=True):
    """Stubby mint-olive front leg with a round foot and three tiny cream toenails."""
    body, tip, L, R = limb_d(pts, w0, w1, bulge)
    col = G['skinSh'] if far else G['skin']
    g = path(body, f'fill="{INK}" stroke="{INK}" stroke-width="{f(2 * lw)}" stroke-linejoin="round"')
    g += path(body, f'fill="{col}"')
    if not far:
        g += path(poly(L[3:-3], close=False), stroke(G['skinHi'], 2.8 * lw / LW) + ' opacity="0.9"')
    if paw:
        a = math.atan2(pts[-1][1] - pts[-2][1], pts[-1][0] - pts[-2][0])
        g += circ(tip[0], tip[1], paw_r, filled(col, INK, lw))
        g += nails(tip[0], tip[1], a, paw_r, 1.8 * lw / LW)
    return g


def leg(hip, foot, far=False, w0=30, w1=24):
    """A stubby hind leg from the hip to a round foot pad (sole + toenails facing the foot direction)."""
    mid = ((hip[0] + foot[0]) / 2, (hip[1] + foot[1]) / 2 + 3)
    body, tip, L, R = limb_d([hip, mid, foot], w0, w1, 4)
    col = G['skinSh'] if far else G['skin']
    g = path(body, f'fill="{INK}" stroke="{INK}" stroke-width="{f(2 * LW)}" stroke-linejoin="round"')
    g += path(body, f'fill="{col}"')
    a = math.atan2(foot[1] - mid[1], foot[0] - mid[0])
    r = w1 * 0.55
    g += ell(foot[0], foot[1], r * 1.05, r, filled(col, INK, LW) + f' {rot(math.degrees(a), foot[0], foot[1])}')
    if not far:
        g += path(poly(L[3:-4], close=False), stroke(G['skinHi'], 2.8) + ' opacity="0.9"')
        g += circ(foot[0] - math.cos(a) * r * 0.15, foot[1] - math.sin(a) * r * 0.1, r * 0.38, f'fill="{G["spot"]}" opacity="0.8"')
    g += nails(foot[0], foot[1], a, r * 1.02)
    return g


# ======================================================================= BODY (0 0 256 256)
TORSO_D = ('M126,112 C156,110 176,130 180,158 C184,186 186,214 178,234 C170,250 150,252 126,252 '
           'C98,252 72,246 66,226 C58,202 56,166 70,142 C84,120 104,112 126,112 Z')


def hexagon_d(cx, cy, r, rr=0.28):
    pts = [(cx + r * math.cos(math.radians(60 * i)), cy + r * 0.92 * math.sin(math.radians(60 * i))) for i in range(6)]
    d = ''
    for i in range(6):
        p, a, b = pts[i], pts[i - 1], pts[(i + 1) % 6]
        s = (p[0] + (a[0] - p[0]) * rr, p[1] + (a[1] - p[1]) * rr)
        e = (p[0] + (b[0] - p[0]) * rr, p[1] + (b[1] - p[1]) * rr)
        d += ('M' if not d else ' L') + f'{f(s[0])},{f(s[1])} Q{f(p[0])},{f(p[1])} {f(e[0])},{f(e[1])}'
    return d + ' Z'


PLATES = [(96, 150, 19), (88, 190, 20), (100, 228, 16), (66, 170, 11), (66, 210, 10), (120, 126, 12), (120, 170, 12)]


def torso(uid):
    """Turtle torso: caramel shell (honey hex plates, cream rim) round the back, cream belly plate in front;
    identical in every frame."""
    defs = f'<clipPath id="{uid}t"><path d="{TORSO_D}"/></clipPath>'
    g = path(TORSO_D, filled(G['shell'], INK, LW))
    g += f'<g clip-path="url(#{uid}t)">'
    g += path('M60,150 C70,196 84,232 120,258 L50,258 Z', f'fill="{G["shellSh"]}" opacity="0.7"')        # back shade
    for (x, y, r) in PLATES:
        g += path(hexagon_d(x, y, r), f'fill="{G["plate"]}" stroke="{G["plateLn"]}" stroke-width="3"')
        g += path(f'M{f(x - r * 0.5)},{f(y - r * 0.45)} Q{f(x - r * 0.1)},{f(y - r * 0.72)} {f(x + r * 0.42)},{f(y - r * 0.5)}',
                  stroke(G['plateHi'], 3) + ' opacity="0.95"')
    # marginal rim along the shell's lower back edge (cream scutes)
    g += path('M54,190 C58,236 92,258 144,258', stroke(G['rim'], 20))
    for (x, y, dx, dy) in ((60, 216, -9, 6), (70, 234, -8, 8), (88, 246, -5, 10), (110, 251, -2, 10)):
        g += path(f'M{x},{y} l{dx},{dy}', stroke(G['rimSh'], 3))
    g += path('M57,188 C64,228 94,248 146,250', stroke(INK, 3.2))
    # belly plate: cream rim band, then the belly with segment lines
    g += ell(170, 190, 40, 82, filled(G['rim'], INK, 3.6))
    g += ell(176, 192, 32, 76, f'fill="{G["belly"]}"')
    g += path('M190,140 C200,180 198,228 180,256 L206,256 L206,130 Z', f'fill="{G["bellySh"]}"')
    for (y, k) in ((156, 0), (188, 2), (220, 4)):
        g += path(f'M{148 + k},{y} Q{168},{y + 6} {188},{y - 1}', stroke(G['bellySh'], 3.2))
    g += path('M146,132 Q152,124 162,124', stroke('#FFFFFF', 3.4) + ' opacity="0.7"')
    g += '</g>'
    g += path(TORSO_D, f'fill="none" stroke="{INK}" stroke-width="{f(LW)}" stroke-linejoin="round"')
    # shell shine on the dome
    g += path('M86,138 Q96,124 112,120', stroke(G['plateHi'], 4.4) + ' opacity="0.85"')
    return defs, g


def body_parts(pose, uid):
    defs, tg = torso(uid)
    g = ''
    if pose == 'sit':
        g += leg((160, 226), (196, 232), far=True)
        g += arm([(160, 146), (190, 164), (194, 196)], far=True)
        g += tg
        g += leg((128, 230), (166, 240))
    elif pose == 'hop':
        g += leg((152, 230), (172, 250), far=True, w0=28, w1=22)
        g += leg((118, 232), (128, 254), w0=28, w1=22)
        g += arm([(104, 140), (72, 130), (60, 100)])
        g += tg
    elif pose == 'hang':
        # both front legs up beside the hat (outside the brim, elbows up above the crown); the feet on the vine are drawn
        # by code over the head, meeting only over the very top of the crown so the hat stays visible
        g += arm([(152, 140), (252, 70), (166, 4)], 20, 16, 3, paw=False, far=True)
        g += arm([(106, 146), (10, 74), (90, 4)], 20, 16, 3, paw=False)
        g += leg((154, 228), (164, 252), far=True, w0=28, w1=22)
        g += leg((124, 232), (128, 254), w0=28, w1=22)
        g += tg
    elif pose == 'title':
        g += leg((154, 228), (164, 252), far=True, w0=28, w1=22)
        g += leg((124, 232), (130, 254), w0=28, w1=22)
        g += tg
    return defs, g


def gen_body():
    for pose in ('sit', 'hop', 'hang'):
        d, g = body_parts(pose, 'b' + pose[:2])
        write(f'characters/bin_body_{pose}.svg', svg(256, 256, g, d))


# ======================================================================= HEAD (0 0 192 192)
SKULL_D = ell_d(98, 112, 58, 50)            # round turtle head x 40..156, y 62..162
SNOUT = (140, 124, 26, 22)                  # x 114..166
EYE_N = (100, 108, 14, 17.5)
EYE_F = (137, 104, 11, 15)
HAT = {'cx': 96, 'brimY': 62, 'brimRx': 72, 'brimRy': 14, 'top': 8, 'tilt': -6}
RIM = (46, 166, 100, 22)                    # cream shell-opening rim round the neck: x, y, w, h


def eye_open(e, look=(1.5, -1.0), wide=1.0):
    cx, cy, rx, ry = e
    rx, ry = rx * wide, ry * wide
    g = ell(cx, cy, rx, ry, filled(G['hi'], INK, 3.4))
    px, py = cx + look[0] * 0.8, cy + look[1] * 0.8
    g += ell(px, py, rx * 0.8, ry * 0.82, f'fill="{G["eye"]}"')
    g += ell(px - rx * 0.26, py - ry * 0.3, rx * 0.38, ry * 0.32, f'fill="{G["hi"]}"')
    g += circ(px + rx * 0.3, py + ry * 0.38, rx * 0.16, f'fill="{G["hi"]}" opacity="0.9"')
    return g


def eye_closed(e, kind):
    cx, cy, rx, ry = e
    w = rx * 1.05
    if kind == 'happy':   # ^ ^
        d = f'M{f(cx - w)},{f(cy + 5)} Q{f(cx)},{f(cy - 12)} {f(cx + w)},{f(cy + 5)}'
    else:
        d = f'M{f(cx - w)},{f(cy)} Q{f(cx)},{f(cy + 8)} {f(cx + w)},{f(cy)}'
    return path(d, stroke(INK, 5))


def brow(e, up=0.0, tilt=0.0):
    cx, cy, rx, ry = e
    y = cy - ry - 6 - up
    hw = rx * 0.75
    return path(f'M{f(cx - hw)},{f(y + tilt)} Q{f(cx)},{f(y - 4)} {f(cx + hw)},{f(y - tilt)}', stroke(INK, 4.2))


def mouth(kind):
    """A wide turtle smile on the snout."""
    if kind == 'smile':
        return path('M122,136 Q140,150 160,134', stroke(INK, 4.4))
    if kind == 'hmm':
        return path('M128,141 Q140,137 156,140', stroke(INK, 4.4))
    if kind == 'o':
        return ell(142, 142, 6, 7, filled(G['mouth'], INK, 3.6))
    open_ = {'talk': 7, 'big': 11, 'cheer': 15}[kind]
    d = (f'M120,135 Q140,{141:.0f} 162,133 C161,{141 + open_} 150,{147 + open_} 141,{147 + open_} '
         f'C130,{147 + open_} 121,{142 + open_ * 0.6} 120,135 Z')
    g = path(d, filled(G['mouth'], INK, 3.6))
    g += ell(142, 142 + open_ * 0.66, 7 + open_ * 0.25, 2.6 + open_ * 0.2, f'fill="{G["tongue"]}"')
    return g


def cheeks(k=1.0):
    return (ell(80, 134, 11 * k, 7 * k, f'fill="{G["cheek"]}" opacity="0.95"') +
            ell(150, 124, 6.5 * k, 4.5 * k, f'fill="{G["cheek"]}" opacity="0.9"'))


def rim():
    x, y, w, h = RIM
    g = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="11" {filled(G["rim"], INK, LWH * 0.8)}/>'
    g += path(f'M{x + 10},{y + 6} L{x + w - 10},{y + 6}', stroke('#FFFFFF', 3.2) + ' opacity="0.7"')
    for xx in (70, 96, 122):
        g += path(f'M{xx},{y + 9} L{xx},{y + h - 3}', stroke(G['rimSh'], 3))
    return g


def hat(uid):
    cx, by, rx, ry, top = HAT['cx'], HAT['brimY'], HAT['brimRx'], HAT['brimRy'], HAT['top']
    dome = (f'M{cx - 54},{by - 1} C{cx - 56},{by - 32} {cx - 32},{top} {cx},{top} '
            f'C{cx + 32},{top} {cx + 56},{by - 32} {cx + 54},{by - 1} Q{cx},{by + 6} {cx - 54},{by - 1} Z')
    g = f'<g transform="rotate({HAT["tilt"]} {cx} {by})">'
    g += ell(cx, by, rx, ry, filled(G['hat'], INK, LWH * 0.75))
    g += path(f'M{cx - rx + 10},{by + 5} Q{cx},{by + ry + 6} {cx + rx - 10},{by + 5}', stroke(G['hatSh'], 4))
    g += f'<clipPath id="{uid}d"><path d="{dome}"/></clipPath>'
    g += path(dome, f'fill="{G["hat"]}"')
    g += f'<g clip-path="url(#{uid}d)">'
    g += path(f'M{cx + 18},{top - 4} C{cx + 50},{top + 10} {cx + 60},{by - 20} {cx + 58},{by + 4} L{cx + 70},{by + 4} L{cx + 70},{top - 4} Z',
              f'fill="{G["hatSh"]}"')
    for dx in (-24, 24):   # soft seams
        g += path(f'M{cx},{top + 2} Q{cx + dx * 1.3},{(top + by) / 2} {cx + dx * 1.7},{by}', stroke(G['hatSh'], 2.4))
    # teal band
    g += path(f'M{cx - 60},{by - 14} Q{cx},{by - 24} {cx + 60},{by - 14} L{cx + 60},{by + 2} Q{cx},{by - 8} {cx - 60},{by + 2} Z',
              f'fill="{G["band"]}"')
    g += path(f'M{cx - 60},{by - 12} Q{cx},{by - 22} {cx + 60},{by - 12}', stroke(G['bandHi'], 2.6) + ' opacity="0.9"')
    g += path(f'M{cx - 60},{by - 1} Q{cx},{by - 11} {cx + 60},{by - 1}', stroke(G['bandSh'], 2.6))
    g += '</g>'
    g += path(dome, f'fill="none" stroke="{INK}" stroke-width="{f(LWH * 0.75)}" stroke-linejoin="round"')
    g += path(f'M{cx - 40},{by - 22} C{cx - 40},{by - 38} {cx - 28},{top + 10} {cx - 12},{top + 6}', stroke(G['hatHi'], 5) + ' opacity="0.95"')
    g += circ(cx, top + 1, 5, filled(G['hat'], INK, 3))
    # a small leaf tucked into the band (left side) + a tiny second one
    g += leaf(cx - 40, by - 12, -128, 34, 3, wk=0.3)
    g += leaf(cx - 36, by - 12, -100, 22, 2.6, G['leafHi'], wk=0.32)
    g += '</g>'
    return g


def head_parts(face, uid, cheek=1.0, brows='', mouth_kind='smile'):
    defs = f'<clipPath id="{uid}s"><path d="{SKULL_D}"/></clipPath>'
    # neck (behind the head) down into the cream shell rim
    g = path('M64,140 C62,160 62,176 66,184 L126,184 C130,176 132,160 130,140 Z', filled(G['skin'], INK, LWH * 0.8))
    g += path('M70,158 Q96,166 124,158 M72,172 Q96,178 122,172', stroke(G['skinSh'], 3))
    sx, sy, srx, sry = SNOUT
    g += union([SKULL_D, ell_d(sx, sy, srx, sry)], G['skin'], INK, LWH)
    g += f'<g clip-path="url(#{uid}s)">'
    g += path('M38,128 C54,162 110,172 160,142 L160,176 L30,176 Z', f'fill="{G["skinSh"]}" opacity="0.75"')
    g += ell(98, 80, 54, 10, f'fill="{G["skinSh"]}" opacity="0.6"')        # the hat brim's soft shadow
    for (x, y, r) in ((54, 112, 5), (62, 98, 3.6), (50, 128, 3.2)):         # a few soft turtle spots
        g += circ(x, y, r, f'fill="{G["spot"]}"')
    g += '</g>'
    g += ell(sx + 6, sy - 10, 9, 4, f'fill="{G["skinHi"]}" opacity="0.95"')   # snout shine
    g += circ(153, 115, 2.3, f'fill="{INK}"') + circ(161, 117, 2.1, f'fill="{INK}"')   # nostrils
    g += cheeks(cheek)
    g += brows
    g += face
    g += mouth(mouth_kind)
    g += rim()
    g += hat(uid)
    return defs, g


HEAD_POSES = {   # face, cheek, brows, mouth
    'idle':  (eye_open(EYE_N) + eye_open(EYE_F), 1.0, '', 'smile'),
    'blink': (eye_closed(EYE_N, 'blink') + eye_closed(EYE_F, 'blink'), 1.0, '', 'smile'),
    'talk':  (eye_open(EYE_N) + eye_open(EYE_F), 1.0, '', 'talk'),
    'happy': (eye_open(EYE_N, (1.5, -1), 1.1) + eye_open(EYE_F, (1.5, -1), 1.1), 1.2, '', 'big'),
    'cheer': (eye_closed(EYE_N, 'happy') + eye_closed(EYE_F, 'happy'), 1.3, '', 'cheer'),
    'think': (eye_open(EYE_N, (3.5, -5)) + eye_open(EYE_F, (3.5, -5)), 1.0, brow(EYE_F, 1, 2.5), 'hmm'),
    'oops':  (eye_open(EYE_N, (0.5, 0), 1.1) + eye_open(EYE_F, (0.5, 0), 1.1), 1.0,
              brow(EYE_N, 1, 3) + brow(EYE_F, 2, -3), 'o'),
}


def gen_head():
    for name, (face, ck, br, mk) in HEAD_POSES.items():
        d, g = head_parts(face, 'h' + name[:2], ck, br, mk)
        write(f'characters/bin_head_{name}.svg', svg(192, 192, g, d))


# ======================================================================= ARM (python port of bin_art.js)
def arm_svg(sx, sy, ang, ln, s):
    dx, dy = math.cos(ang), math.sin(ang)
    nx, ny = -dy, dx
    if ny < -0.3:
        nx, ny = -nx, -ny
    up = max(0.0, min(1.0, (-dy - 0.45) / 0.5))
    bend = 0.14 * ln * (1 + 1.3 * up)
    ex, ey = sx + dx * ln * 0.5 + nx * bend * 2, sy + dy * ln * 0.5 + ny * bend * 2
    hx, hy = sx + dx * ln, sy + dy * ln
    return arm([(sx, sy), (ex, ey), (hx, hy)], 20 * s, 16 * s, 3 * s, 10 * s, lw=LW * s)


# ======================================================================= LIANA VINE
def vine_svg(d, w=6, leaves=()):
    g = path(d, stroke(G['vineDk'], w + 4)) + path(d, stroke(G['vine'], w))
    g += path(d, stroke(G['vineHi'], w * 0.3) + f' stroke-dasharray="{f(w * 1.4)} {f(w * 1.8)}" opacity="0.9"')
    for (x, y, a, L) in leaves:
        g += leaf(x, y, a, L, 2.2, line=G['leafSh'])
    return g


# ======================================================================= TITLE (0 0 320 480)
def head_group(face, uid, cx, cy, scale, rot_=0.0, cheek=1.0, brows='', mk='smile'):
    d, g = head_parts(face, uid, cheek, brows, mk)
    return d, (f'<g transform="translate({f(cx)},{f(cy)}) rotate({f(rot_)}) scale({f(scale)}) '
               f'translate({-JOINT[0]},{-JOINT[1]})">{g}</g>')


def gen_title():
    s = 1.1
    ox, oy = 150 - 128 * s, 262 - 118 * s
    W = lambda bx, by: (ox + bx * s, oy + by * s)
    defs, body = body_parts('title', 'tt')
    hd, head = head_group(eye_open(EYE_N, (1.5, -1), 1.1) + eye_open(EYE_F, (1.5, -1), 1.1),
                          'th', 150, 262, HK * s, -4, 1.2, '', 'big')
    grip = W(44, 30)
    g = vine_svg(f'M38,14 Q{f(grip[0] - 18)},{f(grip[1] * 0.5)} {f(grip[0])},{f(grip[1])}', 6,
                 [(44, 52, -24, 18), (50, 96, 200, 16)])
    g += f'<g transform="translate({f(ox)},{f(oy)}) scale({f(s)})">{body}</g>'
    g += vine_svg(f'M{f(grip[0])},{f(grip[1])} Q{f(grip[0] + 8)},{f(grip[1] + 36)} {f(grip[0] - 2)},{f(grip[1] + 66)}', 5,
                  [(grip[0] + 4, grip[1] + 42, 24, 15)])
    g += head
    g += arm([W(106, 146), W(22, 96), grip], 20 * s, 16 * s, 3 * s, 10 * s, lw=LW * s)
    wrap = f'M{f(grip[0] - 9)},{f(grip[1] - 6)} Q{f(grip[0])},{f(grip[1] + 2)} {f(grip[0] + 9)},{f(grip[1] - 5)}'
    g += path(wrap, stroke(G['vineDk'], 6)) + path(wrap, stroke(G['vine'], 3))
    # far front leg waving
    sh = W(152, 136)
    ang = -0.62
    L = 80 * s
    hx, hy = sh[0] + math.cos(ang) * L, sh[1] + math.sin(ang) * L
    g += arm_svg(sh[0], sh[1], ang, L, s)
    g += path(f'M{f(hx + 18)},{f(hy - 10)} q8,6 4,16 M{f(hx + 26)},{f(hy - 20)} q12,10 6,26',
              stroke('#FFFFFF', 3.4) + ' opacity="0.9"')
    for (x, y, a, Lf, c) in ((250, 122, -30, 20, G['leafHi']), (270, 330, 160, 16, G['leaf'])):
        g += leaf(x, y, a, Lf, 2.2, c)
    g += sparkle(hx - 18, hy - 30, 8, G['gold']) + sparkle(hx + 32, hy + 30, 6, G['hi'])
    write('characters/bin_title.svg', svg(320, 480, g, defs + hd))


# ======================================================================= CRITTERS
DL = INK


def toon_eye(cx, cy, r, look=(0.6, -0.3), ring=True, lw=2.4):
    g = circ(cx, cy, r, filled(G['hi'], DL, lw)) if ring else ''
    px, py = cx + look[0] * r * 0.3, cy + look[1] * r * 0.3
    g += circ(px, py, r * 0.68, f'fill="{G["eye"]}"')
    g += circ(px - r * 0.25, py - r * 0.28, r * 0.28, f'fill="{G["hi"]}"')
    g += circ(px + r * 0.24, py + r * 0.26, r * 0.12, f'fill="{G["hi"]}"')
    return g


# ---------------------------------------------------------------- hornbill (ptero)
HB = {'body': '#6F7F92', 'bodySh': '#5A697B', 'bodyHi': '#8E9CAD', 'chest': '#F3EAD8', 'chestSh': '#DFD2B8',
      'beak': '#E8B65A', 'beakSh': '#C9953F', 'casque': '#F2CF82', 'feet': '#9C8F72', 'tip': '#F3EAD8',
      'wingDk': '#56657A'}


def wing(side, tip_y, up):
    """One broad rounded wing (side +1 right, −1 left): smooth body + rounded fingered primaries (darker) behind it."""
    s = side
    X = lambda x: 128 + s * (x - 128)
    root, tip = (X(146), 86), (X(222 if up else 232), tip_y)
    L = math.hypot(tip[0] - root[0], tip[1] - root[1])
    dx, dy = (tip[0] - root[0]) / L, (tip[1] - root[1]) / L
    nx, ny = -dy * s, dx * s                   # toward the trailing edge
    P = lambda t, o: (root[0] + dx * L * t + nx * o, root[1] + dy * L * t + ny * o)
    pts = [root, P(0.35, -12), P(0.72, -9), P(1.0, 0), P(0.96, 16), P(0.7, 28), P(0.38, 32), (X(140), 118)]
    body = smooth(pts)
    fd = []
    for i, t in enumerate((0.98, 0.86, 0.73, 0.6, 0.47)):
        bx, by = P(t, 10 + (1 - t) * 34)
        a = math.atan2(dy * 0.5 + ny * 0.86, dx * 0.5 + nx * 0.86)
        fd.append(tuft_d(bx, by, a, (20 if up else 24) - i * 1.5, 17))
    return body, fd, P


def hornbill(up):
    tip_y = 34 if up else 118
    fx, fy = PTERO_FEET
    g = ''
    # fanned tail behind the feet (slate with cream tips)
    tail = 'M110,118 C104,136 100,150 102,160 Q112,166 120,158 Q128,168 136,158 Q144,166 154,160 C156,150 152,136 146,118 Z'
    g += path(tail, filled(HB['bodySh'], DL, 3.4))
    g += path('M103,152 Q112,160 120,153 Q128,162 136,153 Q144,160 153,152 L154,160 Q144,166 136,158 Q128,168 120,158 Q112,166 102,160 Z',
              f'fill="{HB["tip"]}"')
    g += path(tail, f'fill="none" stroke="{DL}" stroke-width="3.4" stroke-linejoin="round"')
    # wings
    for side in (-1, 1):
        body, fd, P = wing(side, tip_y, up)
        g += union(fd, HB['wingDk'], DL, 3.4)
        g += path(body, filled(HB['body'], DL, 4))
        a0, a1, a2 = P(0.2, 8), P(0.55, 4), P(0.85, 4)
        g += path(f'M{f(a0[0])},{f(a0[1])} Q{f(a1[0])},{f(a1[1] - 4)} {f(a2[0])},{f(a2[1])}', stroke(HB['bodyHi'], 5) + ' opacity="0.9"')
        for t in (0.5, 0.68, 0.84):
            q0, q1 = P(t, 14), P(t - 0.06, 26)
            g += path(f'M{f(q0[0])},{f(q0[1])} L{f(q1[0])},{f(q1[1])}', stroke(HB['bodySh'], 3))
    # body
    body = ell_d(128, 98, 30, 34)
    g += path(body, filled(HB['body'], DL, 4))
    g += f'<clipPath id="hb{"u" if up else "d"}"><path d="{body}"/></clipPath><g clip-path="url(#hb{"u" if up else "d"})">'
    g += ell(130, 108, 20, 26, f'fill="{HB["chest"]}"')
    g += path('M112,120 Q130,134 148,118', stroke(HB['chestSh'], 3))
    g += ell(116, 76, 10, 6, f'fill="{HB["bodyHi"]}" opacity="0.8"')
    g += '</g>'
    g += path(body, f'fill="none" stroke="{DL}" stroke-width="4"')
    # vine stub straight down to the anchor (renderer's vine continues from FEET ANCHOR)
    g += path(f'M{fx},140 L{fx},{fy}', stroke(G['vineDk'], 10)) + path(f'M{fx},146 L{fx},{fy}', stroke(G['vine'], 5.5))
    g += path(f'M{fx},140 L{fx},146', stroke(G['vine'], 5.5))
    g += path(f'M{fx},156 L{fx},{fy}', stroke(G['vine'], 5.5))
    g += leaf(fx + 2, 150, 20, 14, 2, line=G['leafSh']) + leaf(fx - 2, 154, 160, 12, 2, line=G['leafSh'])
    # feet curled round the vine
    for dx in (-7, 7):
        g += path(f'M{fx + dx},128 L{fx + dx * 0.6},140', stroke(DL, 7)) + path(f'M{fx + dx},128 L{fx + dx * 0.6},140', stroke(HB['feet'], 3.4))
        g += ell(fx + dx * 0.7, 142, 6.5, 4.5, filled(HB['feet'], DL, 2.6))
    # head + big curved beak with a casque
    g += circ(132, 58, 24, filled(HB['body'], DL, 4))
    g += ell(124, 70, 12, 8, f'fill="{HB["chest"]}"')
    casque = 'M140,42 C150,30 176,30 190,40 C186,44 176,46 160,48 Z'
    upper = 'M144,46 C170,40 198,48 210,70 C200,64 178,60 150,62 Z'
    lower = 'M150,62 C176,62 196,66 208,72 C192,78 168,76 148,70 Z'
    g += path(lower, filled(HB['beakSh'], DL, 3.4))
    g += path(upper, filled(HB['beak'], DL, 3.6))
    g += path(casque, filled(HB['casque'], DL, 3.2))
    g += path('M150,50 C168,46 186,50 198,58', stroke('#F8DEA4', 3) + ' opacity="0.95"')
    g += path('M150,40 C160,35 172,35 180,38', stroke('#FFF0C8', 2.4) + ' opacity="0.9"')
    g += toon_eye(130, 54, 9, (0.5, 0.1), lw=3)
    g += path('M122,44 Q128,41 134,43', stroke(DL, 2.6))                     # a soft eyelash brow
    g += ell(118, 66, 6, 3.6, f'fill="{G["cheek"]}" opacity="0.9"')
    if up:
        for (x, y) in ((30, 116), (226, 118)):
            g += sparkle(x, y, 6, '#FFFFFF')
    return g


def gen_ptero():
    note = (f'<!-- friendly hornbill holding a liana vine in its feet (Bin\'s Jungle Blooms, artist A). viewBox 256x192. '
            f'FEET ANCHOR = ({PTERO_FEET[0]},{PTERO_FEET[1]}) px: the liana vine stub ends here, hanging straight down; '
            f'the renderer\'s vine continues from this point. ptero.svg = wings down, ptero_flap.svg = wings up. -->')
    for name, up in (('ptero', False), ('ptero_flap', True)):
        s = svg(256, 192, hornbill(up))
        write(f'characters/{name}.svg', note + '\n' + s)


# ---------------------------------------------------------------- tree frog (ptero_baby)
TF = {'body': '#BFE0B0', 'bodySh': '#9FC992', 'bodyHi': '#DDF0D2', 'belly': '#FBF3DE', 'pad': '#F4C2A6',
      'sac': '#F8E6D2', 'sacSh': '#EBCDB4', 'leaf': '#7FA06E', 'leafSh': '#5F7F5A'}


def tree_frog(puffed):
    g = ''
    # the leaf he sits on
    g += path('M8,118 C30,100 92,100 122,114 C100,128 34,130 8,118 Z', filled(TF['leaf'], DL, 3))
    g += path('M14,118 C46,112 86,112 118,115', stroke(G['leafHi'], 2.2))
    for x in (40, 64, 88):
        g += path(f'M{x},115 l8,-6 M{x},116 l8,5', stroke(G['leafHi'], 1.6))
    # back leg (folded) + body + head
    g += ell(40, 100, 20, 13, filled(TF['bodySh'], DL, 3.2))
    g += ell(26, 110, 10, 5, filled(TF['body'], DL, 2.6))
    for dx in (-6, 0, 6):
        g += circ(18 + dx, 112 + abs(dx) * 0.2, 3, filled(TF['pad'], DL, 1.6))
    g += ell(58, 92, 30, 22, filled(TF['body'], DL, 3.4))
    g += ell(64, 102, 20, 12, f'fill="{TF["belly"]}"')
    head = ell_d(76, 70, 32, 22)
    g += path(head, filled(TF['body'], DL, 3.4))
    g += f'<clipPath id="tf{"p" if puffed else "n"}"><path d="{head}"/></clipPath><g clip-path="url(#tf{"p" if puffed else "n"})">'
    g += ell(84, 88, 30, 10, f'fill="{TF["belly"]}"')
    g += ell(64, 60, 14, 6, f'fill="{TF["bodyHi"]}" opacity="0.9"')
    g += '</g>'
    # big bulging eyes on top
    for (ex, ey, r) in ((62, 50, 12.5), (92, 48, 11.5)):
        g += circ(ex, ey, r + 3, filled(TF['body'], DL, 3))
        g += toon_eye(ex + 1, ey, r * 0.82, (0.6, -0.1) if not puffed else (0.3, -0.4), lw=2.4)
    if puffed:
        # throat balloon puffed out under the chin
        g += circ(92, 88, 19, filled(TF['sac'], DL, 3))
        g += ell(86, 81, 7, 4, f'fill="#FFFFFF" opacity="0.85" {rot(-30, 86, 81)}')
        g += path('M80,100 Q92,106 104,98', stroke(TF['sacSh'], 2.4))
        g += path('M90,70 Q98,72 104,68', stroke(DL, 3))
        g += ell(66, 76, 5.5, 3.4, f'fill="{G["cheek"]}"')
        for (x, y, s) in ((112, 60, 5), (116, 84, 4)):
            g += path(f'M{x},{y} q5,4 2,10', stroke('#FFFFFF', 2.4) + ' opacity="0.95"')
    else:
        g += path('M66,76 Q86,88 104,72', stroke(DL, 3))
        g += ell(64, 78, 5.5, 3.4, f'fill="{G["cheek"]}"')
        g += circ(102, 64, 1.6, f'fill="{DL}"') + circ(96, 63, 1.6, f'fill="{DL}"')
    # front legs with peach toe pads
    for (x0, y0, x1, y1, col) in ((54, 98, 52, 112, TF['bodySh']), (78, 96, 84, 112, TF['body'])):
        g += path(f'M{x0},{y0} L{x1},{y1}', stroke(DL, 11)) + path(f'M{x0},{y0} L{x1},{y1}', stroke(col, 5.5))
        for dx in (-5, 0, 5):
            g += circ(x1 + dx, y1 + 1 + abs(dx) * 0.15, 3.2, filled(TF['pad'], DL, 1.6))
    return g


def gen_ptero_baby():
    write('characters/ptero_baby.svg', svg(128, 128, tree_frog(False)))
    write('characters/ptero_baby_flap.svg', svg(128, 128, tree_frog(True)))


# ---------------------------------------------------------------- gecko (trike)
GK = {'body': '#D9B98A', 'bodySh': '#C29E6E', 'bodyHi': '#EBD4AE', 'spot': '#A8835A', 'belly': '#F2E3C8',
      'pad': '#EFC9A8'}


def gecko_leg(hx, hy, kx, ky, fx, fy, far=False):
    col = GK['bodySh'] if far else GK['body']
    d = f'M{f(hx)},{f(hy)} Q{f(kx)},{f(ky)} {f(fx)},{f(fy)}'
    g = path(d, stroke(DL, 13)) + path(d, stroke(col, 6.5))
    a = math.atan2(fy - ky, fx - kx)
    for da in (-0.9, 0, 0.9):   # three round toe pads splayed
        b = a + da
        tx, ty = fx + math.cos(b) * 7, fy + math.sin(b) * 7
        g += path(f'M{f(fx)},{f(fy)} L{f(tx)},{f(ty)}', stroke(DL, 6)) + path(f'M{f(fx)},{f(fy)} L{f(tx)},{f(ty)}', stroke(col, 2.6))
        g += circ(tx, ty, 3.4, filled(GK['pad'], DL, 1.8))
    return g


def gecko(hop):
    g = ''
    if not hop:
        tail = 'M62,96 C40,100 18,98 14,80 C10,64 30,58 36,70 C40,78 30,84 26,78'
        legs = [((126, 98, 140, 108, 146, 118), True), ((70, 98, 56, 108, 50, 118), True),
                ((120, 102, 128, 114, 122, 120), False), ((76, 102, 84, 114, 78, 120), False)]
        bodyc, rot_ = (96, 94), 0
    else:
        tail = 'M62,90 C40,88 20,74 18,54 C16,38 34,36 38,48 C40,56 30,60 26,54'
        legs = [((126, 92, 150, 92, 168, 100), True), ((70, 94, 50, 104, 34, 112), True),
                ((120, 98, 140, 108, 150, 120), False), ((76, 98, 64, 112, 56, 122), False)]
        bodyc, rot_ = (96, 86), -6
    # far legs, tail, body, near legs, head
    for (p, far) in legs:
        if far:
            g += gecko_leg(*p, far=True)
    g += path(tail, stroke(DL, 17)) + path(tail, stroke(GK['body'], 10))
    g += path(tail, stroke(GK['bodyHi'], 3) + ' stroke-dasharray="6 9" opacity="0.9"')
    bx, by = bodyc
    body = ell_d(bx, by, 46, 17)
    g += f'<g transform="rotate({rot_} {bx} {by})">'
    g += path(body, filled(GK['body'], DL, 3.4))
    g += f'<clipPath id="gk{"h" if hop else "n"}"><path d="{body}"/></clipPath><g clip-path="url(#gk{"h" if hop else "n"})">'
    g += ell(bx + 4, by + 14, 40, 8, f'fill="{GK["belly"]}"')
    g += ell(bx - 6, by - 10, 30, 5, f'fill="{GK["bodyHi"]}" opacity="0.9"')
    for (dx, dy, r) in ((-28, -2, 4), (-12, -6, 4.6), (6, -4, 4.2), (22, -7, 3.6), (-20, 6, 3), (12, 5, 3.2)):
        g += circ(bx + dx, by + dy, r, f'fill="{GK["spot"]}" opacity="0.55"')
    g += '</g></g>'
    for (p, far) in legs:
        if not far:
            g += gecko_leg(*p)
    # head (big, round, friendly)
    hx, hy = (150, 82) if not hop else (152, 70)
    head = ell_d(hx, hy, 24, 17)
    g += path(head, filled(GK['body'], DL, 3.4))
    g += ell(hx + 4, hy + 9, 17, 6, f'fill="{GK["belly"]}"')
    g += ell(hx - 6, hy - 8, 9, 4, f'fill="{GK["bodyHi"]}" opacity="0.9"')
    g += circ(hx - 12, hy - 2, 3, f'fill="{GK["spot"]}" opacity="0.55"')
    g += toon_eye(hx + 4, hy - 4, 9, (0.6, -0.2), lw=2.6)
    g += path(f'M{hx + 8},{hy + 8} Q{hx + 16},{hy + 13} {hx + 22},{hy + 5}', stroke(DL, 2.8))
    g += ell(hx - 2, hy + 7, 4.4, 2.8, f'fill="{G["cheek"]}"')
    g += circ(hx + 21, hy - 3, 1.4, f'fill="{DL}"')
    if hop:
        for (x, y) in ((92, 122), (106, 124), (80, 124)):
            g += path(f'M{x},{y} l-6,-4', stroke('#FFFFFF', 2.4) + ' opacity="0.9"')
    return g


def gen_trike():
    write('characters/trike.svg', svg(192, 128, gecko(False)))
    write('characters/trike_hop.svg', svg(192, 128, gecko(True)))


# ---------------------------------------------------------------- hummingbird (dragonfly)
HM = {'body': '#8FB8C8', 'bodySh': '#739FB1', 'bodyHi': '#B7D4DE', 'throat': '#B9A4D4', 'throatHi': '#D3C4E6',
      'belly': '#F3EEE2', 'beak': '#6A6A58', 'wing': '#EAF4F6'}


def hummingbird():
    g = ''
    # back wing blur
    g += ell(52, 30, 30, 13, f'fill="{HM["wing"]}" fill-opacity="0.55" stroke="{DL}" stroke-width="2" stroke-opacity="0.45" {rot(-28, 52, 30)}')
    # forked tail
    g += path('M44,78 L22,104 Q30,104 34,98 L30,112 Q40,106 44,96 L56,84 Z', filled(HM['bodySh'], DL, 3))
    # body (teardrop, tilted)
    body = 'M40,80 C38,62 54,48 72,50 C88,52 92,66 86,78 C78,92 52,98 40,80 Z'
    g += path(body, filled(HM['body'], DL, 3.4))
    g += '<clipPath id="hmb"><path d="' + body + '"/></clipPath><g clip-path="url(#hmb)">'
    g += ell(64, 86, 22, 12, f'fill="{HM["belly"]}"')
    g += ell(56, 60, 12, 5, f'fill="{HM["bodyHi"]}" opacity="0.9" {rot(-30, 56, 60)}')
    g += '</g>'
    # head + lilac throat + long thin beak
    g += path('M92,50 L122,44 L92,56 Z', filled(HM['beak'], DL, 2))
    g += circ(80, 50, 15, filled(HM['body'], DL, 3.2))
    g += path('M70,58 Q80,68 92,56 Q88,64 78,66 Q70,64 70,58 Z', f'fill="{HM["throat"]}"')
    g += path('M74,60 Q80,64 86,60', stroke(HM['throatHi'], 2) + ' opacity="0.9"')
    g += toon_eye(84, 46, 6.5, (0.6, -0.1), lw=2.2)
    g += ell(76, 56, 3.4, 2, f'fill="{G["cheek"]}"')
    # front wing blur + motion lines
    g += ell(48, 40, 32, 13, f'fill="{HM["wing"]}" fill-opacity="0.75" stroke="{DL}" stroke-width="2.4" stroke-opacity="0.7" {rot(-40, 48, 40)}')
    g += ell(44, 46, 26, 9, f'fill="{HM["wing"]}" fill-opacity="0.4" {rot(-14, 44, 46)}')
    for (x0, y0, x1, y1) in ((22, 18, 14, 30), (32, 10, 24, 20), (12, 40, 6, 50)):
        g += path(f'M{x0},{y0} L{x1},{y1}', stroke('#FFFFFF', 2.6) + ' opacity="0.9"')
    g += sparkle(108, 22, 5, '#FFFFFF')
    return g


def gen_dragonfly():
    write('characters/dragonfly.svg', svg(128, 128, hummingbird()))


# ======================================================================= STARS (0 0 64 64)
def gen_stars():
    d = rounded_star(32, 34, 28, 13.5, 0.22)
    g = path(d, filled('#FFD86B', INK, 3.6))
    g += path(rounded_star(32, 34, 28, 13.5, 0.22), 'fill="#F2B84A" clip-path="url(#sh)"')
    g += path(rounded_star(29, 31, 13, 6.5, 0.3), 'fill="#FFEBA6" opacity="0.95"')
    g += path(d, f'fill="none" stroke="{INK}" stroke-width="3.6" stroke-linejoin="round"')
    g += ell(22, 22, 4, 2.4, f'fill="#FFFFFF" opacity="0.9" {rot(-35, 22, 22)}')
    g += sparkle(52, 12, 5, '#FFFFFF')
    defs = '<clipPath id="sh"><path d="M32,40 L64,22 L64,64 L0,64 L0,52 Z"/></clipPath>'
    write('ui/star.svg', svg(64, 64, g, defs))
    g = path(d, filled('#F2F5EC', '#9AAE94', 3.6))
    g += path(rounded_star(32, 34, 17, 8, 0.3), 'fill="none" stroke="#D3DEC9" stroke-width="2.4" stroke-linejoin="round" stroke-dasharray="3 3"')
    write('ui/star_empty.svg', svg(64, 64, g))


# ======================================================================= ICON (0 0 512 512)
def icon_flower(cx, cy, R):
    """A blooming jungle flower (6 cream-peach petals with blush tips, cream centre disc with golden stamens)."""
    g = ''
    for i in range(6):
        a = -90 + i * 60 + 30
        ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
        px, py = cx + ca * R * 0.55, cy + sa * R * 0.55
        g += f'<g transform="rotate({f(a + 90)} {f(px)} {f(py)})">'
        pd = (f'M{f(px)},{f(py + R * 0.55)} C{f(px - R * 0.42)},{f(py + R * 0.3)} {f(px - R * 0.4)},{f(py - R * 0.42)} '
              f'{f(px)},{f(py - R * 0.5)} C{f(px + R * 0.4)},{f(py - R * 0.42)} {f(px + R * 0.42)},{f(py + R * 0.3)} {f(px)},{f(py + R * 0.55)} Z')
        g += path(pd, filled('#F7E3CF', INK, 7))
        g += path(f'M{f(px - R * 0.26)},{f(py - R * 0.26)} Q{f(px)},{f(py - R * 0.5)} {f(px + R * 0.26)},{f(py - R * 0.26)} '
                  f'Q{f(px)},{f(py - R * 0.38)} {f(px - R * 0.26)},{f(py - R * 0.26)} Z', 'fill="#EBC0B3"')
        g += path(f'M{f(px)},{f(py + R * 0.4)} L{f(px)},{f(py - R * 0.3)}', stroke('#D9A894', 4))
        g += path(f'M{f(px - R * 0.16)},{f(py + R * 0.2)} Q{f(px - R * 0.22)},{f(py - R * 0.1)} {f(px - R * 0.18)},{f(py - R * 0.3)}',
                  stroke('#FFF1E2', 5) + ' opacity="0.9"')
        g += '</g>'
    g += circ(cx, cy, R * 0.34, filled('#FFF6E4', INK, 7))
    for i in range(12):
        a = math.radians(i * 30)
        g += circ(cx + math.cos(a) * R * 0.25, cy + math.sin(a) * R * 0.25, R * 0.035, 'fill="#E9C46A"')
    g += circ(cx, cy, R * 0.12, 'fill="#F3D98E"')
    g += ell(cx - R * 0.12, cy - R * 0.14, R * 0.08, R * 0.05, 'fill="#FFFFFF" opacity="0.9"')
    return g


def gen_icon():
    defs = ('<linearGradient id="ib" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9FC08C"/>'
            '<stop offset="0.55" stop-color="#7FA06E"/><stop offset="1" stop-color="#5F7F5A"/></linearGradient>'
            '<radialGradient id="ig" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#FFF3C4" stop-opacity="0.75"/>'
            '<stop offset="1" stop-color="#FFF3C4" stop-opacity="0"/></radialGradient>')
    g = '<rect x="0" y="0" width="512" height="512" fill="url(#ib)"/>'
    # soft sunbeams through the canopy
    for (x0, w, op) in ((60, 50, 0.14), (210, 40, 0.12), (360, 60, 0.13)):
        g += path(f'M{x0},0 L{x0 + w},0 L{x0 + w + 110},512 L{x0 + 50},512 Z', f'fill="#FFFFFF" opacity="{op}"')
    # big background leaves in the corners (calm greens)
    for (x, y, a, L, c) in ((-10, 40, 20, 220, '#6E9160'), (520, 20, 160, 230, '#6E9160'), (-20, 300, -20, 180, '#8FAE7E'),
                            (530, 250, 200, 170, '#A9C29A'), (420, -20, 110, 150, '#8FAE7E'), (60, -30, 70, 140, '#A9C29A')):
        g += path(leaf_d(x, y, a, L, 0.3), f'fill="{c}" stroke="#5F7F5A" stroke-width="4"')
        ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
        g += path(f'M{f(x)},{f(y)} L{f(x + ca * L * 0.8)},{f(y + sa * L * 0.8)}', stroke('#C3D6B4', 4) + ' opacity="0.7"')
    # mossy ground
    g += path('M0,440 C110,418 250,428 340,436 C420,442 470,432 512,428 L512,512 L0,512 Z', filled('#9DB683', INK, 7))
    g += path('M24,470 q18,-8 36,0 M410,476 q20,-8 40,0', stroke('#8AA470', 5))
    # the flower on its stem (right)
    g += path('M376,440 C372,380 380,330 372,270', stroke(INK, 18)) + path('M376,440 C372,380 380,330 372,270', stroke('#7FAF6A', 10))
    g += leaf(376, 400, -30, 80, 6, '#7FAF6A', wk=0.32) + leaf(374, 360, 210, 70, 6, '#5E8E50', wk=0.32)
    g += circ(372, 262, 150, 'fill="url(#ig)"')
    g += icon_flower(372, 236, 118)
    # Bin peeking up from the bottom-left, big and happy
    hd, head = head_group(eye_open(EYE_N, (3, -1), 1.12) + eye_open(EYE_F, (3, -1), 1.12),
                          'ic', 168, 520, 1.9, -6, 1.25, '', 'big')
    defs += hd
    g += head
    g += arm([(236, 540), (276, 520), (306, 498)], 34, 28, 4, 18, lw=7)    # a front foot on the moss
    g += sparkle(470, 96, 18, '#FFFFFF') + sparkle(256, 120, 12, '#FFF3C4') + sparkle(478, 400, 10, '#FFFFFF')
    write('icon.svg', svg(512, 512, g, defs))


def main():
    gen_body()
    gen_head()
    gen_title()
    gen_ptero()
    gen_ptero_baby()
    gen_trike()
    gen_dragonfly()
    gen_stars()
    gen_icon()


if __name__ == '__main__':
    main()
