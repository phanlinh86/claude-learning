#!/usr/bin/env python3
"""Character / UI art generator for Toto's Barn Doors (character artist A). 100 % original art.

Writes (relative to game/assets/default/):
  characters/toto_body_{sit,hop,hang}.svg   0 0 256 256
        Toto the baby elephant boy: soft blue-grey skin, a paler belly, stumpy legs with round soles and little cream
        toenails. 3/4 view facing RIGHT, no head, no right (pointing) front leg, no tail and no neckerchief tips (code
        draws the pointing front leg, the tufted tail and the fluttering neckerchief tips). The torso path is
        byte-identical in every frame.
        sit/hop: feet-seat (128,244), neck socket (128,118), shoulder (152,136), tail root (84,220), neckerchief knot
        (106,122). hang: hand point (128,18) (both front feet on the rope swing; code draws the feet over the hat and the
        rope tail that the trunk holds), socket (128,118), tail root (84,200), knot (106,122).
  characters/toto_head_{idle,blink,talk,happy,cheer,think,oops}.svg   0 0 192 192
        Same round elephant head (skull path identical) + straw farmer hat with a sage band + sage neckerchief wrapped
        round the neck in every mood. idle/blink/talk/think/oops share the SAME resting trunk (J-curl forward-right, tip
        TRUNK_REST) and the same ears, so swapping these never jumps; happy / cheer raise the trunk high (tip TRUNK_UP /
        TRUNK_CHEER, trumpeting) and flap the ears out. Neck joint (96,172) sits inside the neckerchief wrap.
  characters/toto_title.svg   0 0 320 480   Toto hanging on the striped rope swing (one front foot), waving, trunk up
        (rope end at the top-left (38,14) = where render.js's _hangingBao joins its own rope)
  characters/ptero.svg, ptero_flap.svg       0 0 256 192  big friendly white stork (wings down / wings up), front view,
        a striped rope swing held in its feet: FEET ANCHOR (128,158) = where the rope stub ends (straight down)
  characters/ptero_baby.svg, ptero_baby_flap.svg  0 0 128 128  piglet peeking out of a round hay pile, bottom centre
        (64,124); flap = hopping up with the front trotters raised ("oink oink!", the tap reaction)
  characters/trike.svg, trike_hop.svg        0 0 192 128  lamb facing right, feet on the bottom edge (96,122);
        hop = mid-hop, legs stretched
  characters/dragonfly.svg                   0 0 128 128  ladybird flying (shell open, wings a blur), facing right,
        centred (64,64)
  ui/star.svg, ui/star_empty.svg            0 0 64 64   gold star with a soft shine / empty warm-cream star
  icon.svg                                  0 0 512 512   Toto peeking out of an open barn hatch (red barn wall, cream
        frame, doors swung open, warm hay nook), full bleed, no text

Usage: python3 tools/art_toto.py [outDir]
Rules (docs/DESIGN.md §3): flat cartoon, ~3-4 px warm deep-ink outline #3A3340 (never black), one-step cel shading,
no <text>/fonts/scripts/external refs, no filters, width/height = viewBox. Deterministic output.
"""
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'game', 'assets', 'default')

# ---------------------------------------------------------------- palette (DESIGN.md §3)
G = {
    'ink': '#3A3340', 'eye': '#2C2630', 'eyeHi': '#5A5068', 'hi': '#FFFFFF',
    'skin': '#B7C1CE', 'skinSh': '#9AA6B6', 'skinHi': '#D3DBE4', 'skinSh2': '#8794A6', 'belly': '#CBD3DE',
    'sole': '#CFC6C4', 'nail': '#FFF4E2', 'nailSh': '#E6D8C0',
    'ear': '#F4B6BE', 'earSh': '#E49AA4',
    'cheek': '#F2A7B0', 'mouth': '#9E4E5A', 'tongue': '#EE949C',
    'hat': '#E8C77A', 'hatSh': '#D3B063', 'hatHi': '#F4DDA0', 'weave': '#C9A55A',
    'band': '#8FBF8A', 'bandSh': '#6E9E6A', 'bandHi': '#B5D8AE', 'dot': '#F6F1E2',
    'rope': '#F4E6C8', 'ropeDk': '#8C6A48', 'ropeStripe': '#8FBF8A', 'ropeHi': '#FFF8E8',
    'gold': '#FFE08A', 'cream': '#FFF4E2', 'tuft': '#5E5866',
}
LW = 5.0                 # outline in body units (viewBox 256) = ~3 px at h 150
HEAD_SCALE = 0.52        # head box side / body h
HK = HEAD_SCALE * 256 / 192   # body units per head unit (0.693)
LWH = round(LW / HK, 2)  # head outline in head units so it matches the body outline on screen
FEET, SOCKET, SHOULDER, TAIL = (128, 244), (128, 118), (152, 136), (84, 220)
HAND, HANG_TAIL = (128, 18), (84, 200)
SCARF = (106, 122)       # neckerchief knot behind the neck (body units) — code-drawn tips start here
JOINT = (96, 172)
PTERO_FEET = (128, 158)
INK = G['ink']
HAT_TILT = -5
TRUNK_REST = (150, 122)  # head units: tip of the resting trunk (idle/blink/talk/think/oops)
TRUNK_UP = (172, 86)     # happy
TRUNK_CHEER = (174, 66)  # cheer (trumpeting)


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


def stroke(col, w, fill='none', cap='round'):
    return f'fill="{fill}" stroke="{col}" stroke-width="{f(w)}" stroke-linecap="{cap}" stroke-linejoin="round"'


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


def crpt(pts, t):
    """Point on an open Catmull-Rom spline through pts, t in 0..1."""
    n = len(pts) - 1
    u = min(n - 1e-9, max(0.0, t * n))
    i = int(u)
    s = u - i
    p0 = pts[max(0, i - 1)]
    p1, p2 = pts[i], pts[i + 1]
    p3 = pts[min(n, i + 2)]
    s2, s3 = s * s, s * s * s
    return tuple(0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * s + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * s2 +
                        (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * s3) for k in (0, 1))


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


def tuft_d(bx, by, ang, L, W):
    """A soft rounded feather: base centre (bx, by), pointing at ang (rad), length L, base width W."""
    ca, sa = math.cos(ang), math.sin(ang)
    nx, ny = -sa, ca
    p = lambda u, v: (bx + ca * u + nx * v, by + sa * u + ny * v)
    a, b = p(0, -W / 2), p(0, W / 2)
    c1, c2 = p(L * 0.55, -W * 0.48), p(L * 0.55, W * 0.42)
    t1, t2 = p(L * 0.92, -W * 0.2), p(L * 0.92, W * 0.16)
    tip = p(L, 0)
    return (f'M{f(a[0])},{f(a[1])} Q{f(c1[0])},{f(c1[1])} {f(t1[0])},{f(t1[1])} Q{f(tip[0])},{f(tip[1])} {f(t2[0])},{f(t2[1])} '
            f'Q{f(c2[0])},{f(c2[1])} {f(b[0])},{f(b[1])} Z')


# ======================================================================= limbs (body units)
def ribbon_d(C, w0, w1, bulge):
    """Closed blade along the sampled centre line C: width w0 at the root, bulging, w1 at the end."""
    n = len(C) - 1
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
    return poly(L + R[::-1]), L, R


def limb_d(pts, w0, w1, bulge):
    n = 18
    C = [qpt(pts, i / n) for i in range(n + 1)]
    d, L, R = ribbon_d(C, w0, w1, bulge)
    return d, C[-1], L, R


def toenails(x, y, ang, r, lw=2.2, n=3, spread=0.5):
    """Little cream toenails on the rim of a round foot (centre x, y, radius r) facing ang (rad)."""
    g = ''
    for k in range(n):
        a = ang + (k - (n - 1) / 2) * spread
        nx, ny = x + math.cos(a) * r * 0.8, y + math.sin(a) * r * 0.8
        g += circ(nx, ny, r * 0.26, filled(G['nail'], INK, lw))
    return g


def front_leg(pts, w0=26, w1=23, bulge=3, foot_r=13, far=False, lw=LW, foot=True, cap=False):
    """Stumpy blue-grey front leg with a round foot and three cream toenails."""
    body, tip, L, R = limb_d(pts, w0, w1, bulge)
    col = G['skinSh'] if far else G['skin']
    g = path(body, f'fill="{INK}" stroke="{INK}" stroke-width="{f(2 * lw)}" stroke-linejoin="round"')
    g += path(body, f'fill="{col}"')
    if cap:   # drawn over the body: melt the shoulder root in (no cut edge)
        g += circ(pts[0][0], pts[0][1], w0 * 0.5 + lw * 0.7, f'fill="{col}"')
    if not far:
        g += path(poly(L[3:-3], close=False), stroke(G['skinHi'], 2.8 * lw / LW) + ' opacity="0.95"')
    # two little wrinkle lines at the "wrist"
    a = math.atan2(pts[-1][1] - pts[-2][1], pts[-1][0] - pts[-2][0])
    if foot:
        for k in (0.62, 0.72):
            m = qpt(pts, k)
            nx, ny = -math.sin(a), math.cos(a)
            hw = (w0 + (w1 - w0) * k) * 0.3
            g += path(f'M{f(m[0] - nx * hw)},{f(m[1] - ny * hw)} Q{f(m[0] + math.cos(a) * 2)},{f(m[1] + math.sin(a) * 2)} '
                      f'{f(m[0] + nx * hw)},{f(m[1] + ny * hw)}', stroke(G['skinSh2'], 2.2 * lw / LW) + ' opacity="0.8"')
        g += circ(tip[0], tip[1], foot_r, filled(col, INK, lw))
        g += toenails(tip[0], tip[1], a, foot_r, 2.0 * lw / LW)
    return g


def hind(hip, foot, far=False, w0=36, w1=30, sole=False, cap=False, ang_sole=None, bulge=4):
    """A stumpy hind leg from the hip to a round foot; sole=True shows the round sole pad (toenails on the rim)."""
    mid = ((hip[0] + foot[0]) / 2, (hip[1] + foot[1]) / 2 + 3)
    body, tip, L, R = limb_d([hip, mid, foot], w0, w1, bulge)
    col = G['skinSh'] if far else G['skin']
    g = path(body, f'fill="{INK}" stroke="{INK}" stroke-width="{f(2 * LW)}" stroke-linejoin="round"')
    g += path(body, f'fill="{col}"')
    if cap:   # drawn over the torso: melt the root into the body
        g += circ(hip[0], hip[1] - 2, w0 * 0.54, f'fill="{G["skin"] if not far else G["skinSh"]}"')
    a = math.atan2(foot[1] - mid[1], foot[0] - mid[0])
    r = w1 * 0.56
    if sole:
        sa = a if ang_sole is None else ang_sole
        g += ell(foot[0], foot[1], r * 0.86, r * 1.08, filled(col, INK, LW) + f' {rot(math.degrees(sa), foot[0], foot[1])}')
        g += ell(foot[0] + math.cos(sa) * 2, foot[1] + math.sin(sa) * 2, r * 0.58, r * 0.78,
                 f'fill="{G["sole"]}" {rot(math.degrees(sa), foot[0], foot[1])}')
        g += toenails(foot[0], foot[1], sa + math.pi / 2, r * 1.05, 2.0, 3, 0.55)
    else:
        g += ell(foot[0], foot[1], r * 1.18, r * 0.9, filled(col, INK, LW) + f' {rot(math.degrees(a) - 90, foot[0], foot[1])}')
        g += toenails(foot[0], foot[1], a, r * 1.1, 2.0)
    if not far:
        g += path(poly(L[3:-4], close=False), stroke(G['skinHi'], 2.8) + ' opacity="0.95"')
    return g


# ======================================================================= BODY (0 0 256 256)
TORSO_D = ('M128,110 C158,110 178,128 186,154 C196,186 198,222 188,240 C178,255 154,256 128,256 '
           'C102,256 74,255 64,240 C54,222 58,186 70,154 C80,128 98,110 128,110 Z')


def torso(uid):
    """Round baby-elephant torso: blue-grey skin, a soft shade down the back, a paler belly; identical in every frame."""
    defs = f'<clipPath id="{uid}t"><path d="{TORSO_D}"/></clipPath>'
    g = path(TORSO_D, filled(G['skin'], INK, LW))
    g += f'<g clip-path="url(#{uid}t)">'
    g += path('M60,140 C78,186 86,226 118,258 L50,258 Z', f'fill="{G["skinSh"]}"')                 # back shade
    g += path('M150,112 C180,130 198,200 188,258 L204,258 L204,100 Z', f'fill="{G["skinSh"]}" opacity="0.7"')
    g += ell(150, 206, 32, 42, f'fill="{G["belly"]}"')                                              # paler belly
    g += path('M132,174 Q148,168 164,176', stroke(G['skinHi'], 3) + ' opacity="0.9"')
    # soft skin creases
    for (x, y, dx, dy) in ((90, 172, -6, 10), (84, 202, -6, 9), (100, 232, -4, 9)):
        g += path(f'M{x},{y} q{dx},{dy * 0.4} {dx * 0.6},{dy}', stroke(G['skinSh2'], 2.6) + ' opacity="0.8"')
    g += '</g>'
    g += path(TORSO_D, f'fill="none" stroke="{INK}" stroke-width="{f(LW)}" stroke-linejoin="round"')
    g += path('M100,136 Q106,124 118,120', stroke(G['skinHi'], 4.4) + ' opacity="0.9"')
    return defs, g


def body_parts(pose, uid):
    defs, tg = torso(uid)
    g = ''
    if pose == 'sit':
        # toddler sit: both hind legs stretched forward (to the right), round soles toward the viewer
        g += hind((168, 220), (208, 218), far=True, w0=34, w1=30, sole=True, ang_sole=-0.1)
        g += front_leg([(176, 150), (198, 182), (196, 206)], 24, 22, 2, 12, far=True)
        g += tg
        g += ell(112, 222, 40, 28, f'fill="{G["skin"]}"')                                   # round near haunch
        g += path('M74,214 C80,196 104,188 126,194', stroke(INK, 4.4))
        g += path('M84,206 Q100,196 118,198', stroke(G['skinHi'], 4) + ' opacity="0.95"')
        g += hind((124, 226), (174, 234), w0=40, w1=38, sole=True, cap=True, ang_sole=0.05, bulge=12)
    elif pose == 'hop':
        g += front_leg([(110, 140), (76, 130), (62, 98)])                                    # near front leg up: whee!
        g += tg
        g += hind((156, 222), (168, 248), far=True, w0=30, w1=26, cap=True)
        g += hind((114, 222), (110, 249), w0=33, w1=28, cap=True)
    elif pose == 'hang':
        # both front legs up beside the hat (elbows out); the feet on the rope are drawn by code above the hat
        g += front_leg([(154, 142), (192, 76), (150, 6)], 20, 17, 2, foot=False, far=True)
        g += front_leg([(104, 146), (62, 80), (106, 6)], 20, 17, 2, foot=False)
        g += tg
        g += hind((150, 214), (164, 244), far=True, w0=30, w1=26, sole=True, cap=True, ang_sole=math.pi / 2 - 0.2)
        g += hind((112, 216), (104, 246), w0=33, w1=28, sole=True, cap=True, ang_sole=math.pi / 2 + 0.15)
    elif pose == 'title':
        g += tg
        g += hind((150, 214), (164, 244), far=True, w0=30, w1=26, sole=True, cap=True, ang_sole=math.pi / 2 - 0.2)
        g += hind((112, 216), (104, 246), w0=33, w1=28, sole=True, cap=True, ang_sole=math.pi / 2 + 0.15)
    return defs, g


def gen_body():
    for pose in ('sit', 'hop', 'hang'):
        d, g = body_parts(pose, 'b' + pose[:2])
        write(f'characters/toto_body_{pose}.svg', svg(256, 256, g, d))


# ======================================================================= HEAD (0 0 192 192)
# round baby-elephant head: x 36..158, y 40..162 (the big ears stick out at the sides, the hat sits on top)
SKULL_PTS = [(96, 34), (132, 38), (156, 58), (167, 90), (165, 120), (153, 144), (126, 161), (96, 165),
             (66, 161), (39, 146), (27, 120), (25, 90), (36, 58), (60, 38)]
SKULL_D = smooth(SKULL_PTS)
EYE_N = (70, 102, 13.5, 16)     # near eye (left on screen, a little bigger)
EYE_F = (122, 100, 12.5, 15)
MOUTH = (94, 140)
HAT = {'cx': 96, 'brimY': 62, 'brimRx': 70, 'top': 4, 'tilt': HAT_TILT}
EAR_L = [(46, 66), (24, 58), (6, 70), (2, 98), (6, 126), (20, 146), (40, 150), (46, 130)]
EAR_R = [(146, 66), (168, 58), (186, 70), (190, 98), (186, 124), (172, 144), (152, 148), (146, 128)]


def eye_open(e, look=(1.5, -1.0), wide=1.0):
    """Big shiny dark eye with two highlights."""
    cx, cy, rx, ry = e
    rx, ry = rx * wide, ry * wide
    px, py = cx + look[0] * 0.6, cy + look[1] * 0.6
    g = ell(cx, cy, rx, ry, filled(G['eye'], INK, 2.4))
    g += ell(px + rx * 0.08, py + ry * 0.3, rx * 0.6, ry * 0.42, f'fill="{G["eyeHi"]}" opacity="0.8"')
    g += ell(px - rx * 0.28, py - ry * 0.3, rx * 0.42, ry * 0.36, f'fill="{G["hi"]}"')
    g += circ(px + rx * 0.34, py + ry * 0.28, rx * 0.17, f'fill="{G["hi"]}" opacity="0.95"')
    return g


def eye_closed(e, kind):
    cx, cy, rx, ry = e
    w = rx * 1.0
    if kind == 'happy':   # ^ ^
        d = f'M{f(cx - w)},{f(cy + 5)} Q{f(cx)},{f(cy - 12)} {f(cx + w)},{f(cy + 5)}'
    else:
        d = f'M{f(cx - w)},{f(cy)} Q{f(cx)},{f(cy + 9)} {f(cx + w)},{f(cy)}'
    g = path(d, stroke(INK, 4.6))
    if kind != 'happy':   # tiny lashes
        g += path(f'M{f(cx - w)},{f(cy)} l-4,-3 M{f(cx + w)},{f(cy)} l4,-3', stroke(INK, 3))
    return g


def brow(e, up=0.0, tilt=0.0):
    cx, cy, rx, ry = e
    y = cy - ry - 7 - up
    hw = rx * 0.7
    return path(f'M{f(cx - hw)},{f(y + tilt)} Q{f(cx)},{f(y - 4)} {f(cx + hw)},{f(y - tilt)}', stroke(INK, 4))


def mouth(kind):
    """Mouth under the trunk root (drawn BEFORE the trunk, so a resting trunk covers its middle)."""
    mx, my = MOUTH
    if kind == 'smile':
        return path(f'M{mx - 18},{my - 4} Q{mx - 4},{my + 12} {mx + 14},{my}', stroke(INK, 3.8))
    if kind == 'hmm':
        return path(f'M{mx - 16},{my + 2} Q{mx - 8},{my - 2} {mx},{my + 2} Q{mx + 6},{my + 5} {mx + 12},{my + 1}', stroke(INK, 3.8))
    if kind == 'o':
        return ell(mx - 12, my + 4, 6, 7, filled(G['mouth'], INK, 3.2))
    o = {'talk': 7, 'big': 11, 'cheer': 15}[kind]
    x0 = mx - 20 if kind == 'talk' else mx - 16
    x1 = mx + 6 if kind == 'talk' else mx + 16
    top = my - 4
    xm = (x0 + x1) / 2
    d = (f'M{x0},{top} Q{xm},{top + 5} {x1},{top} C{x1 - 1},{top + o} {xm + 6},{top + o + 6} {xm},{top + o + 6} '
         f'C{xm - 6},{top + o + 6} {x0 + 1},{top + o} {x0},{top} Z')
    g = path(d, filled(G['mouth'], INK, 3.2))
    g += ell(xm, top + o * 0.62 + 3, 4 + o * 0.32, 1.8 + o * 0.22, f'fill="{G["tongue"]}"')
    return g


def cheeks(k=1.0):
    return (ell(48, 126, 11 * k, 7 * k, f'fill="{G["cheek"]}" opacity="0.9"') +
            ell(146, 124, 9 * k, 6 * k, f'fill="{G["cheek"]}" opacity="0.8"'))


def trunk_pts(kind):
    if kind == 'up':
        return [(98, 110), (112, 128), (136, 124), (156, 108), (166, 96), TRUNK_UP]
    if kind == 'cheer':
        return [(98, 110), (114, 128), (140, 120), (160, 98), (170, 82), TRUNK_CHEER]
    return [(98, 110), (102, 128), (114, 142), (132, 146), (146, 136), TRUNK_REST]


def trunk(kind):
    """The short baby trunk: a tapering tube from between the eyes with wrinkle rings and a curled tip with a
    nostril; the root melts into the face (no outline there)."""
    P = trunk_pts(kind)
    n = 24
    C = [crpt(P, i / n) for i in range(n + 1)]
    d, L, R = ribbon_d(C, 30, 17, 2)
    g = path(d, f'fill="{INK}" stroke="{INK}" stroke-width="{f(2 * 3.6)}" stroke-linejoin="round"')
    g += path(d, f'fill="{G["skin"]}"')
    g += ell(P[0][0], P[0][1] - 2, 15, 12, f'fill="{G["skin"]}"')            # melt the root into the face
    g += path(poly(L[5:-3], close=False), stroke(G['skinHi'], 3) + ' opacity="0.9"')
    g += path(poly(R[4:-3], close=False), stroke(G['skinSh'], 3.4) + ' opacity="0.9"')
    for i in (9, 12, 15, 18):   # wrinkle rings across the trunk
        a, b = L[i], R[i]
        mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        tx, ty = C[min(n, i + 1)][0] - C[i - 1][0], C[min(n, i + 1)][1] - C[i - 1][1]
        tl = math.hypot(tx, ty) or 1
        g += path(f'M{f(a[0] + (b[0] - a[0]) * 0.15)},{f(a[1] + (b[1] - a[1]) * 0.15)} Q{f(mx + tx / tl * 3)},{f(my + ty / tl * 3)} '
                  f'{f(a[0] + (b[0] - a[0]) * 0.85)},{f(a[1] + (b[1] - a[1]) * 0.85)}', stroke(G['skinSh2'], 2.2) + ' opacity="0.85"')
    # the curled tip: a rounded end with a little nostril opening
    tx, ty = C[-1]
    dx, dy = C[-1][0] - C[-3][0], C[-1][1] - C[-3][1]
    dl = math.hypot(dx, dy) or 1
    dx, dy = dx / dl, dy / dl
    g += ell(tx, ty, 9.5, 8, filled(G['skin'], INK, 3.4) + f' {rot(math.degrees(math.atan2(dy, dx)), tx, ty)}')
    g += ell(tx + dx * 3.5, ty + dy * 3.5, 3.2, 4.2, f'fill="{G["skinSh2"]}" {rot(math.degrees(math.atan2(dy, dx)), tx + dx * 3.5, ty + dy * 3.5)}')
    return g


def ear(pts, uid, side, flap):
    """A big round elephant ear: blue-grey outside, pink inside; flapped out = rotated up/outward a little."""
    piv = (46, 106) if side < 0 else (146, 106)
    tr = f' transform="rotate({f(-side * flap)} {piv[0]} {piv[1]})"' if flap else ''
    d = smooth(pts)
    cx_ = sum(p[0] for p in pts) / len(pts) + side * 2
    cy_ = sum(p[1] for p in pts) / len(pts)
    inner = smooth([(cx_ + (x - cx_) * 0.68 - side * 2, cy_ + (y - cy_) * 0.72) for (x, y) in pts])
    g = f'<g{tr}>' if flap else ''
    g += path(d, filled(G['skin'] if side < 0 else G['skinSh'], INK, LWH * 0.8))
    g += path(inner, f'fill="{G["ear"]}"')
    g += path(smooth([(cx_ + (x - cx_) * 0.5 - side * 5, cy_ + (y - cy_) * 0.5 + 4) for (x, y) in pts[2:6]], close=False),
              stroke(G['earSh'], 3) + ' opacity="0.8"')
    if flap:
        g += '</g>'
    return g


def straw_hat(uid):
    """Straw farmer hat: wide brim, round crown with a dent, sage band; weave lines."""
    cx, by = HAT['cx'], HAT['brimY']
    g = f'<g transform="rotate({HAT_TILT} {cx} {by})">'
    brim = ell_d(cx, by, 70, 13)
    g += path(brim, filled(G['hat'], INK, LWH * 0.72))
    g += f'<clipPath id="{uid}b"><path d="{brim}"/></clipPath><g clip-path="url(#{uid}b)">'
    g += ell(cx + 6, by + 8, 70, 8, f'fill="{G["hatSh"]}"')
    for i in range(-9, 10):   # radial straw weave on the brim
        a = i / 9 * 1.35
        x0, y0 = cx + math.sin(a) * 30, by + 1
        x1, y1 = cx + math.sin(a) * 74, by + math.cos(a) * 4
        g += path(f'M{f(x0)},{f(y0)} L{f(x1)},{f(y1)}', stroke(G['weave'], 1.6) + ' opacity="0.8"')
    g += '</g>'
    g += path(f'M{cx - 60},{by - 4} Q{cx},{by - 16} {cx + 60},{by - 4}', stroke(G['hatHi'], 3) + ' opacity="0.9"')
    crown = (f'M{cx - 42},{by - 2} C{cx - 46},{by - 30} {cx - 36},{by - 54} {cx - 14},{by - 57} '
             f'Q{cx},{by - 50} {cx + 14},{by - 57} C{cx + 36},{by - 54} {cx + 46},{by - 30} {cx + 42},{by - 2} '
             f'Q{cx},{by + 6} {cx - 42},{by - 2} Z')
    g += f'<clipPath id="{uid}d"><path d="{crown}"/></clipPath>'
    g += path(crown, filled(G['hat'], INK, LWH * 0.72))
    g += f'<g clip-path="url(#{uid}d)">'
    g += path(f'M{cx + 14},{by - 60} C{cx + 40},{by - 50} {cx + 50},{by - 26} {cx + 46},{by + 4} L{cx + 56},{by + 4} L{cx + 56},{by - 64} Z',
              f'fill="{G["hatSh"]}"')
    for row in range(5):   # basket weave rows
        y = by - 48 + row * 9
        for col in range(-5, 6):
            x = cx + col * 9 + (4.5 if row % 2 else 0)
            g += path(f'M{f(x - 3.5)},{f(y)} Q{f(x)},{f(y + 3)} {f(x + 3.5)},{f(y)}', stroke(G['weave'], 1.7) + ' opacity="0.85"')
    # sage band round the crown
    g += path(f'M{cx - 48},{by - 18} Q{cx},{by - 10} {cx + 48},{by - 18} L{cx + 48},{by - 4} Q{cx},{by + 4} {cx - 48},{by - 4} Z',
              f'fill="{G["band"]}"')
    g += path(f'M{cx - 48},{by - 15} Q{cx},{by - 7} {cx + 48},{by - 15}', stroke(G['bandHi'], 2.4))
    g += path(f'M{cx - 48},{by - 6} Q{cx},{by + 2} {cx + 48},{by - 6}', stroke(G['bandSh'], 2.4))
    g += '</g>'
    g += path(crown, f'fill="none" stroke="{INK}" stroke-width="{f(LWH * 0.72)}" stroke-linejoin="round"')
    g += path(f'M{cx - 48},{by - 18} Q{cx},{by - 10} {cx + 48},{by - 18}', stroke(INK, 2.2) + ' opacity="0.6"')
    g += path(f'M{cx - 30},{by - 30} C{cx - 30},{by - 42} {cx - 24},{by - 50} {cx - 14},{by - 53}', stroke(G['hatHi'], 4.4) + ' opacity="0.95"')
    # a tiny straw poking out + a daisy-free bow on the band
    g += path(f'M{cx + 30},{by - 11} l10,-4 l-8,6 Z', filled(G['bandSh'], INK, 2))
    g += '</g>'
    return g


def neckerchief():
    """The sage neckerchief wrapped round the neck (over the neck joint) with a little front point and cream dots."""
    band = 'M46,150 Q96,172 148,150 Q156,162 152,176 Q96,194 42,176 Q38,162 46,150 Z'
    g = path(band, filled(G['band'], INK, LWH * 0.8))
    g += path('M50,158 Q96,178 146,158', stroke(G['bandHi'], 3.4))
    g += path('M46,170 Q96,188 150,170', stroke(G['bandSh'], 2.4) + ' opacity="0.7"')
    tri = 'M76,174 Q98,182 124,172 Q114,184 100,190 Q86,186 76,174 Z'
    g += path(tri, filled(G['band'], INK, 3.2))
    g += path('M90,182 Q100,186 112,180', stroke(G['bandSh'], 2) + ' opacity="0.8"')
    for (x, y) in ((58, 164), (76, 171), (130, 170), (144, 162), (100, 183), (64, 174)):
        g += circ(x, y, 2.1, f'fill="{G["dot"]}"')
    return g


def head_parts(face, uid, cheek=1.0, brows='', mouth_kind='smile', tk='rest', flap=0):
    defs = f'<clipPath id="{uid}s"><path d="{SKULL_D}"/></clipPath>'
    g = ''
    # ears behind the head (flapped out in happy / cheer)
    g += ear(EAR_R, uid, 1, flap)
    g += ear(EAR_L, uid, -1, flap)
    # neck (behind the head) down into the neckerchief
    g += path('M64,146 C62,160 62,170 66,176 L128,176 C132,170 134,160 132,146 Z', filled(G['skin'], INK, LWH * 0.8))
    g += path(SKULL_D, filled(G['skin'], INK, LWH))
    g += f'<g clip-path="url(#{uid}s)">'
    g += path('M14,132 C44,172 124,182 178,130 L178,176 L14,176 Z', f'fill="{G["skinSh"]}" opacity="0.8"')
    g += ell(96, 72, 64, 12, f'fill="{G["skinSh"]}" opacity="0.7"')            # the hat's soft shadow
    g += ell(54, 84, 16, 9, f'fill="{G["skinHi"]}" opacity="0.8" {rot(-30, 54, 84)}')   # forehead shine
    g += '</g>'
    g += cheeks(cheek)
    g += brows
    g += face
    g += mouth(mouth_kind)
    g += trunk(tk)
    if tk == 'cheer':   # a little trumpet "toot": three short sound lines by the trunk tip
        tx, ty = TRUNK_CHEER
        for (dx, dy, l) in ((12, -8, 8), (14, 2, 8), (8, -16, 7)):
            a = math.atan2(dy, dx)
            g += path(f'M{f(tx + dx)},{f(ty + dy)} l{f(math.cos(a) * l)},{f(math.sin(a) * l)}', stroke(INK, 2.8))
    g += neckerchief()
    g += straw_hat(uid)
    return defs, g


HEAD_POSES = {   # face, cheek, brows, mouth, trunk, ear flap
    'idle':  (eye_open(EYE_N) + eye_open(EYE_F), 1.0, '', 'smile', 'rest', 0),
    'blink': (eye_closed(EYE_N, 'blink') + eye_closed(EYE_F, 'blink'), 1.0, '', 'smile', 'rest', 0),
    'talk':  (eye_open(EYE_N) + eye_open(EYE_F), 1.0, '', 'talk', 'rest', 0),
    'happy': (eye_open(EYE_N, (1.5, -1), 1.08) + eye_open(EYE_F, (1.5, -1), 1.08), 1.2, '', 'big', 'up', 18),
    'cheer': (eye_closed(EYE_N, 'happy') + eye_closed(EYE_F, 'happy'), 1.3, '', 'cheer', 'cheer', 30),
    'think': (eye_open(EYE_N, (3.5, -5)) + eye_open(EYE_F, (3.5, -5)), 1.0, brow(EYE_F, 1, 2.5), 'hmm', 'rest', 0),
    'oops':  (eye_open(EYE_N, (0.5, 0), 1.08) + eye_open(EYE_F, (0.5, 0), 1.08), 1.0,
              brow(EYE_N, 1, 3) + brow(EYE_F, 2, -3), 'o', 'rest', 0),
}


def gen_head():
    for name, (face, ck, br, mk, tk, fl) in HEAD_POSES.items():
        d, g = head_parts(face, 'h' + name[:2], ck, br, mk, tk, fl)
        write(f'characters/toto_head_{name}.svg', svg(192, 192, g, d))


# ======================================================================= STRIPED ROPE SWING
def rope_svg(d, w=7):
    g = path(d, stroke(G['ropeDk'], w + 4)) + path(d, stroke(G['rope'], w))
    g += path(d, stroke(G['ropeStripe'], w * 0.9, cap='butt') + f' stroke-dasharray="{f(w * 0.6)} {f(w * 1.9)}"')
    g += path(d, stroke(G['ropeHi'], w * 0.25) + f' stroke-dasharray="{f(w * 0.5)} {f(w * 0.9)}" opacity="0.9"')
    return g


# ======================================================================= TITLE (0 0 320 480)
def head_group(uid, cx, cy, scale, rot_=0.0, pose='happy'):
    face, ck, br, mk, tk, fl = HEAD_POSES[pose]
    d, g = head_parts(face, uid, ck, br, mk, tk, fl)
    return d, (f'<g transform="translate({f(cx)},{f(cy)}) rotate({f(rot_)}) scale({f(scale)}) '
               f'translate({-JOINT[0]},{-JOINT[1]})">{g}</g>')


def title_tail(x, y, s):
    """Static thin elephant tail with a dark tuft (same look as TotoArt.drawTail, hanging)."""
    d = f'M{f(x)},{f(y)} C{f(x - 18 * s)},{f(y + 12 * s)} {f(x - 34 * s)},{f(y + 30 * s)} {f(x - 28 * s)},{f(y + 50 * s)}'
    g = path(d, stroke(INK, 14 * s)) + path(d, stroke(G['skin'], 6 * s))
    ex, ey = x - 28 * s, y + 50 * s
    for da in (-0.5, 0, 0.5):
        a = math.pi / 2 + 0.3 + da
        g += path(f'M{f(ex)},{f(ey)} q{f(math.cos(a) * 6 * s)},{f(math.sin(a) * 4 * s)} {f(math.cos(a) * 11 * s)},{f(math.sin(a) * 11 * s)}',
                  stroke(G['tuft'], 4.4 * s))
    return g


def neck_tips(kx, ky, s=1.0):
    """Static neckerchief tips fluttering behind (title / icon)."""
    d1 = f'M{f(kx)},{f(ky)} Q{f(kx - 24 * s)},{f(ky - 6 * s)} {f(kx - 52 * s)},{f(ky + 4 * s)} Q{f(kx - 30 * s)},{f(ky + 12 * s)} {f(kx)},{f(ky + 14 * s)} Z'
    d2 = f'M{f(kx)},{f(ky + 6 * s)} Q{f(kx - 20 * s)},{f(ky + 18 * s)} {f(kx - 42 * s)},{f(ky + 34 * s)} Q{f(kx - 18 * s)},{f(ky + 30 * s)} {f(kx + 2 * s)},{f(ky + 18 * s)} Z'
    g = path(d2, filled(G['bandSh'], INK, 3.6 * s)) + path(d1, filled(G['band'], INK, 3.6 * s))
    g += ell(kx, ky + 6 * s, 9 * s, 8 * s, filled(G['band'], INK, 3.4 * s))
    return g


def gen_title():
    s = 1.1
    ox, oy = 150 - 128 * s, 262 - 118 * s
    W = lambda bx, by: (ox + bx * s, oy + by * s)
    defs, body = body_parts('title', 'tt')
    hd, head = head_group('th', 150, 262, HK * s, -4, 'happy')
    grip = W(44, 30)
    g = rope_svg(f'M38,14 Q{f(grip[0] - 18)},{f(grip[1] * 0.5)} {f(grip[0])},{f(grip[1])}', 7)
    tx, ty = W(84, 214)
    g += title_tail(tx, ty, s)
    kx, ky = W(*SCARF)
    g += neck_tips(kx, ky, 1.2)
    g += f'<g transform="translate({f(ox)},{f(oy)}) scale({f(s)})">{body}</g>'
    g += rope_svg(f'M{f(grip[0])},{f(grip[1])} Q{f(grip[0] + 8)},{f(grip[1] + 36)} {f(grip[0] - 2)},{f(grip[1] + 66)}', 6)
    g += circ(grip[0] - 2, grip[1] + 70, 7, filled(G['band'], INK, 3))     # a little sage tassel at the rope end
    g += head
    g += front_leg([W(106, 146), W(22, 96), grip], 26 * s, 23 * s, 3 * s, 13 * s, lw=LW * s, cap=True)
    wrap = f'M{f(grip[0] - 11)},{f(grip[1] - 7)} Q{f(grip[0])},{f(grip[1] + 2)} {f(grip[0] + 11)},{f(grip[1] - 6)}'
    g += path(wrap, stroke(G['ropeDk'], 7)) + path(wrap, stroke(G['rope'], 3.6))
    # far front leg waving
    sh = W(152, 136)
    ang = -0.62
    L = 84 * s
    hx, hy = sh[0] + math.cos(ang) * L, sh[1] + math.sin(ang) * L
    ex, ey = sh[0] + math.cos(ang) * L * 0.5 + 10, sh[1] + math.sin(ang) * L * 0.5 + 14
    g += front_leg([sh, (ex, ey), (hx, hy)], 26 * s, 23 * s, 3 * s, 13 * s, lw=LW * s, cap=True)
    g += path(f'M{f(hx + 20)},{f(hy - 10)} q8,6 4,16 M{f(hx + 28)},{f(hy - 20)} q12,10 6,26',
              stroke('#FFFFFF', 3.4) + ' opacity="0.9"')
    g += sparkle(hx - 20, hy - 32, 8, G['gold'], f'stroke="{INK}" stroke-width="1.4"') + sparkle(hx + 34, hy + 34, 6, G['hi'])
    g += sparkle(262, 330, 7, G['gold'], f'stroke="{INK}" stroke-width="1.4"')
    write('characters/toto_title.svg', svg(320, 480, g, defs + hd))


# ======================================================================= CRITTERS
DL = INK


def toon_eye(cx, cy, r, look=(0.6, -0.3), ring=True, lw=2.4):
    g = circ(cx, cy, r, filled(G['hi'], DL, lw)) if ring else ''
    px, py = cx + look[0] * r * 0.3, cy + look[1] * r * 0.3
    g += circ(px, py, r * 0.68, f'fill="{G["eye"]}"')
    g += circ(px - r * 0.25, py - r * 0.28, r * 0.28, f'fill="{G["hi"]}"')
    g += circ(px + r * 0.24, py + r * 0.26, r * 0.12, f'fill="{G["hi"]}"')
    return g


def dark_eye(cx, cy, rx, ry, extra_hi=True):
    """A big glossy dark eye."""
    g = ell(cx, cy, rx, ry, f'fill="{G["eye"]}"')
    g += ell(cx - rx * 0.3, cy - ry * 0.32, rx * 0.4, ry * 0.32, 'fill="#FFFFFF"')
    if extra_hi:
        g += circ(cx + rx * 0.32, cy + ry * 0.34, rx * 0.17, 'fill="#FFFFFF" opacity="0.9"')
    return g


# ---------------------------------------------------------------- stork (ptero)
SK = {'body': '#FDFCF8', 'bodySh': '#E4E1DA', 'bodyHi': '#FFFFFF', 'tip': '#35303A', 'tipHi': '#4C4654',
      'beak': '#F2A65A', 'beakSh': '#D98C46', 'beakHi': '#F8C894', 'legs': '#F2A65A', 'legsSh': '#D98C46'}


def wing(side, tip_y, up):
    """One broad stork wing (side +1 right, −1 left): white coverts in front, long dark primaries ("fingers") behind."""
    s = side
    X = lambda x: 128 + s * (x - 128)
    root, tip = (X(146), 88), (X(224 if up else 236), tip_y)
    L = math.hypot(tip[0] - root[0], tip[1] - root[1])
    dx, dy = (tip[0] - root[0]) / L, (tip[1] - root[1]) / L
    nx, ny = -dy * s, dx * s                   # toward the trailing edge
    P = lambda t, o: (root[0] + dx * L * t + nx * o, root[1] + dy * L * t + ny * o)
    pts = [root, P(0.35, -12), P(0.72, -9), P(0.92, 0), P(0.86, 16), P(0.62, 26), P(0.34, 30), (X(140), 118)]
    body = smooth(pts)
    fd = []
    for i, t in enumerate((0.98, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4)):
        bx, by = P(t * 0.95, 6 + (1 - t) * 30)
        a = math.atan2(dy * 0.45 + ny * 0.9, dx * 0.45 + nx * 0.9)
        fd.append(tuft_d(bx, by, a, (30 if up else 34) - i * 2, 14))
    return body, fd, P


def stork(up):
    tip_y = 30 if up else 120
    fx, fy = PTERO_FEET
    g = ''
    # short white tail behind
    tail = 'M112,118 C108,134 110,144 116,150 Q122,154 128,150 Q134,154 140,150 C146,144 148,134 144,118 Z'
    g += path(tail, filled(SK['bodySh'], DL, 3.4))
    for side in (-1, 1):
        body, fd, P = wing(side, tip_y, up)
        g += union(fd, SK['tip'], DL, 3.2)
        for d in fd[:4]:
            g += path(d, f'fill="{SK["tipHi"]}" opacity="0.5"')
        g += path(body, filled(SK['body'], DL, 4))
        a0, a1, a2 = P(0.2, 8), P(0.55, 4), P(0.82, 4)
        g += path(f'M{f(a0[0])},{f(a0[1])} Q{f(a1[0])},{f(a1[1] - 4)} {f(a2[0])},{f(a2[1])}', stroke('#FFFFFF', 5) + ' opacity="0.9"')
        for t in (0.4, 0.55, 0.7):
            q0, q1 = P(t, 14), P(t - 0.05, 25)
            g += path(f'M{f(q0[0])},{f(q0[1])} Q{f((q0[0] + q1[0]) / 2 + side * 3)},{f((q0[1] + q1[1]) / 2)} {f(q1[0])},{f(q1[1])}',
                      stroke(SK['bodySh'], 3))
    # long S-neck (behind the body)
    g += path('M116,86 C110,70 122,60 128,50 C132,42 130,36 128,30 L146,28 C150,38 148,50 142,60 C136,70 140,78 142,86 Z',
              filled(SK['body'], DL, 4))
    g += path('M122,74 C120,66 126,58 132,50', stroke(SK['bodySh'], 3))
    # plump body
    body = ell_d(128, 102, 32, 34)
    g += path(body, filled(SK['body'], DL, 4))
    cid = f'sk{"u" if up else "d"}'
    g += f'<clipPath id="{cid}"><path d="{body}"/></clipPath><g clip-path="url(#{cid})">'
    g += path('M92,102 C100,132 140,140 166,106 L166,140 L92,140 Z', f'fill="{SK["bodySh"]}"')
    for (y, w) in ((108, 12), (120, 16)):
        g += path(f'M{128 - w},{y} q{w / 2},4 {w},0 q{w / 2},4 {w},0', stroke(SK['bodySh'], 2.4))
    g += ell(116, 80, 10, 6, 'fill="#FFFFFF" opacity="0.9"')
    g += '</g>'
    g += path(body, f'fill="none" stroke="{DL}" stroke-width="4"')
    # long thin orange legs down to the feet round the rope swing
    for dx in (-8, 8):
        g += path(f'M{fx + dx},128 L{fx + dx * 0.5},142', stroke(DL, 7)) + path(f'M{fx + dx},128 L{fx + dx * 0.5},142', stroke(SK['legs'], 3.4))
    # striped rope swing stub straight down to the anchor (renderer's rope continues from FEET ANCHOR)
    g += path(f'M{fx},140 L{fx},{fy}', stroke(G['ropeDk'], 11)) + path(f'M{fx},146 L{fx},{fy}', stroke(G['rope'], 6.5))
    g += path(f'M{fx},140 L{fx},146', stroke(G['rope'], 6.5))
    g += path(f'M{fx},150 L{fx},153', stroke(G['ropeStripe'], 6, cap='butt'))
    g += path(f'M{fx},156 L{fx},{fy}', stroke(G['rope'], 6.5))
    # toes curled round the rope
    for dx in (-1, 1):
        x0 = fx + dx * 4
        g += path(f'M{x0},142 Q{fx + dx * 9},146 {fx + dx * 3},150', stroke(DL, 6)) + path(f'M{x0},142 Q{fx + dx * 9},146 {fx + dx * 3},150', stroke(SK['legs'], 2.8))
    # round head + long friendly beak pointing right
    g += circ(138, 26, 17, filled(SK['body'], DL, 4))
    g += ell(132, 18, 7, 4, 'fill="#FFFFFF"')
    upper = 'M150,20 C166,22 184,28 198,38 C184,38 166,36 151,32 Z'
    lower = 'M151,32 C166,36 182,38 196,39 C182,44 164,42 150,38 Z'
    g += path(lower, filled(SK['beakSh'], DL, 3))
    g += path(upper, filled(SK['beak'], DL, 3.2))
    g += path('M154,24 C166,26 178,30 186,34', stroke(SK['beakHi'], 2.4) + ' opacity="0.95"')
    g += path('M150,32 Q153,36 157,34', stroke(DL, 2.2))        # a little smile at the beak corner
    g += toon_eye(140, 22, 7.5, (0.7, 0.1), lw=2.6)
    g += path('M133,12 Q139,9 146,11', stroke(DL, 2.4))
    g += ell(134, 34, 5.5, 3.2, f'fill="{G["cheek"]}" opacity="0.9"')
    if up:
        for (x, y) in ((30, 118), (226, 120)):
            g += sparkle(x, y, 6, '#FFFFFF', f'stroke="{DL}" stroke-width="1" stroke-opacity="0.4"')
    return g


def gen_ptero():
    note = (f'<!-- big friendly white stork holding a striped rope swing in its feet (Toto\'s Barn Doors, artist A). '
            f'viewBox 256x192. FEET ANCHOR = ({PTERO_FEET[0]},{PTERO_FEET[1]}) px: the striped rope swing stub ends here, '
            f'hanging straight down; the renderer\'s rope continues from this point. ptero.svg = wings down, '
            f'ptero_flap.svg = wings up. -->')
    for name, up in (('ptero', False), ('ptero_flap', True)):
        s = svg(256, 192, stork(up))
        write(f'characters/{name}.svg', note + '\n' + s)


# ---------------------------------------------------------------- piglet in a hay pile (ptero_baby)
PG = {'body': '#F7C6C2', 'bodySh': '#E9A9A6', 'bodyHi': '#FCE0DC', 'snout': '#F2A9A6', 'nos': '#B86A6E',
      'ear': '#EFA5A3', 'hay': '#E9C978', 'haySh': '#C9A24E', 'hayHi': '#F6E0A0', 'hoof': '#C98E8C'}


def hay_strands(x0, x1, y0, y1, n, seed, col, w=2.2):
    g = ''
    for i in range(n):
        t = (i * 0.618 + seed * 0.37) % 1
        x = x0 + (x1 - x0) * t
        y = y0 + (y1 - y0) * ((i * 0.41 + seed * 0.13) % 1)
        a = -0.9 + ((i * 0.77 + seed) % 1) * 1.8
        L = 7 + (i % 3) * 3
        g += path(f'M{f(x)},{f(y)} l{f(math.sin(a) * L)},{f(-math.cos(a) * L)}', stroke(col, w))
    return g


def curly_tail(x, y, s=1.0):
    d = f'M{f(x)},{f(y)} c{f(6 * s)},{f(-2 * s)} {f(10 * s)},{f(-8 * s)} {f(6 * s)},{f(-12 * s)} c{f(-4 * s)},{f(-4 * s)} {f(-8 * s)},{f(2 * s)} {f(-4 * s)},{f(5 * s)} c{f(3 * s)},{f(3 * s)} {f(10 * s)},{f(0)} {f(12 * s)},{f(-5 * s)}'
    return path(d, stroke(DL, 6.4 * s)) + path(d, stroke(PG['body'], 3 * s))


def pig_head(cx, cy, happy):
    g = ''
    # floppy ears
    g += path(f'M{cx - 26},{cy - 14} L{cx - 30},{cy - 36} L{cx - 8},{cy - 24} Z', filled(PG['ear'], DL, 3))
    g += path(f'M{cx + 26},{cy - 14} L{cx + 30},{cy - 36} L{cx + 8},{cy - 24} Z', filled(PG['ear'], DL, 3))
    head = ell_d(cx, cy, 30, 26)
    g += path(head, filled(PG['body'], DL, 3.4))
    g += ell(cx - 10, cy - 14, 11, 5, f'fill="{PG["bodyHi"]}"')
    g += path(f'M{cx - 30},{cy - 5} L{cx - 18},{cy - 18} L{cx - 14},{cy - 26} L{cx - 32},{cy - 30} Z', filled(PG['ear'], DL, 2.8))
    g += path(f'M{cx + 30},{cy - 5} L{cx + 18},{cy - 18} L{cx + 14},{cy - 26} L{cx + 32},{cy - 30} Z', filled(PG['ear'], DL, 2.8))
    if happy:
        g += path(f'M{cx - 18},{cy - 4} Q{cx - 12},{cy - 12} {cx - 6},{cy - 4} M{cx + 6},{cy - 4} Q{cx + 12},{cy - 12} {cx + 18},{cy - 4}', stroke(DL, 3.2))
    else:
        g += dark_eye(cx - 12, cy - 5, 4.6, 5.4) + dark_eye(cx + 12, cy - 5, 4.6, 5.4)
    g += ell(cx - 20, cy + 8, 5.5, 3.4, f'fill="{G["cheek"]}" opacity="0.9"') + ell(cx + 20, cy + 8, 5.5, 3.4, f'fill="{G["cheek"]}" opacity="0.9"')
    g += ell(cx, cy + 7, 11, 8, filled(PG['snout'], DL, 2.8))
    g += ell(cx - 4, cy + 7, 2, 3, f'fill="{PG["nos"]}"') + ell(cx + 4, cy + 7, 2, 3, f'fill="{PG["nos"]}"')
    if happy:
        g += path(f'M{cx - 7},{cy + 16} Q{cx},{cy + 25} {cx + 7},{cy + 16} Z', filled(G['mouth'], DL, 2.2))
    else:
        g += path(f'M{cx - 6},{cy + 17} Q{cx},{cy + 21} {cx + 6},{cy + 17}', stroke(DL, 2.2))
    return g


def piglet(hop):
    g = ''
    # back of the round hay pile
    g += path('M8,118 C10,96 30,80 64,80 C98,80 118,96 120,118 Z', filled(PG['haySh'], DL, 3))
    g += hay_strands(18, 110, 86, 110, 10, 1, PG['hay'])
    if not hop:
        g += curly_tail(96, 90, 0.9)
        g += path('M38,104 C36,88 46,80 64,80 C82,80 92,88 90,104 Z', filled(PG['body'], DL, 3.2))   # shoulders
        g += pig_head(64, 62, False)
        # front trotters resting on the hay
        for x in (42, 86):
            g += ell(x, 100, 9, 7, filled(PG['body'], DL, 2.8))
            g += path(f'M{x},{96} L{x},{104}', stroke(PG['hoof'], 2.4))
    else:
        g += curly_tail(92, 64, 1.0)
        body = 'M40,100 C34,76 46,58 64,58 C82,58 94,76 88,100 Z'
        g += path(body, filled(PG['body'], DL, 3.2))
        g += ell(64, 86, 14, 10, f'fill="{PG["bodyHi"]}" opacity="0.8"')
        # front trotters raised
        for (x0, y0, x1, y1) in ((44, 70, 24, 48), (84, 70, 104, 48)):
            g += path(f'M{x0},{y0} L{x1},{y1}', stroke(DL, 14)) + path(f'M{x0},{y0} L{x1},{y1}', stroke(PG['body'], 8))
            g += circ(x1, y1, 6.5, filled(PG['body'], DL, 2.6))
            g += path(f'M{x1},{y1 - 5} L{x1},{y1 + 2}', stroke(PG['hoof'], 2.2))
        g += pig_head(64, 38, True)
        for (x, y, a) in ((16, 70, -0.6), (112, 74, 0.6), (24, 90, -1.0), (104, 92, 1.0), (62, 8, 0.2)):
            g += path(f'M{x},{y} l{f(math.sin(a) * 9)},{f(-math.cos(a) * 9)}', stroke(PG['haySh'], 3.6)) + \
                 path(f'M{x},{y} l{f(math.sin(a) * 9)},{f(-math.cos(a) * 9)}', stroke(PG['hay'], 2))
    # front of the hay pile over the body (the pile's front rim = bottom centre 64,124)
    front = 'M2,124 C4,106 20,98 34,102 C44,94 56,100 64,98 C74,94 86,100 94,98 C108,98 124,106 126,124 Z'
    g += path(front, filled(PG['hay'], DL, 3))
    g += path('M10,118 Q64,110 118,118', stroke(PG['haySh'], 2.6))
    g += hay_strands(10, 118, 104, 122, 16, 2, PG['haySh'], 2)
    g += hay_strands(14, 114, 106, 120, 8, 5, PG['hayHi'], 2)
    return g


def gen_ptero_baby():
    write('characters/ptero_baby.svg', svg(128, 128, piglet(False)))
    write('characters/ptero_baby_flap.svg', svg(128, 128, piglet(True)))


# ---------------------------------------------------------------- lamb (trike)
LB = {'wool': '#FBF6EC', 'woolSh': '#E6DDCB', 'woolHi': '#FFFFFF', 'face': '#5A4E4A', 'faceHi': '#73655F',
      'ear': '#5A4E4A', 'inner': '#F0B4B4', 'hoof': '#3E3536'}


def wool_blob(cx, cy, rx, ry, n=12, bump=0.16):
    pts = []
    for i in range(2 * n):
        a = 2 * math.pi * i / (2 * n)
        k = 1 + (bump if i % 2 == 0 else -bump * 0.2)
        pts.append((cx + rx * k * math.cos(a), cy + ry * k * math.sin(a)))
    return smooth(pts)


def lamb(hop):
    g = ''
    dy = -10 if hop else 0
    bx, by = 86, 74 + dy
    hx, hy = 146, 58 + dy
    legs_far = [((116, 90 + dy), (124, 120)), ((62, 90 + dy), (56, 120))] if not hop else \
               [((118, 86 + dy), (142, 106)), ((60, 88 + dy), (34, 104))]
    legs_near = [((106, 92 + dy), (110, 122)), ((70, 92 + dy), (72, 122))] if not hop else \
                [((108, 88 + dy), (134, 112)), ((70, 90 + dy), (46, 110))]
    for (a, b) in legs_far:
        g += path(f'M{a[0]},{a[1]} L{b[0]},{b[1]}', stroke(DL, 13)) + path(f'M{a[0]},{a[1]} L{b[0]},{b[1]}', stroke(LB['faceHi'], 7))
        g += ell(b[0], b[1] + 1, 6, 4, filled(LB['hoof'], DL, 2.2))
    # little wool tail
    g += path(wool_blob(bx - 50, by - 8, 10, 9, 6, 0.2), filled(LB['woolSh'], DL, 2.8))
    body = wool_blob(bx, by, 50, 28, 12, 0.14)
    g += path(body, filled(LB['wool'], DL, 3.4))
    cid = f'lb{"h" if hop else "n"}'
    g += f'<clipPath id="{cid}"><path d="{body}"/></clipPath><g clip-path="url(#{cid})">'
    g += ell(bx + 6, by + 24, 54, 12, f'fill="{LB["woolSh"]}"')
    g += '</g>'
    for (x, y) in ((64, by - 8), (84, by - 14), (104, by - 6), (74, by + 6), (96, by + 8)):   # wool curls
        g += path(f'M{x - 5},{y} q2,-5 5,-2 q3,-3 5,2', stroke(LB['woolSh'], 2.4))
    for (a, b) in legs_near:
        g += path(f'M{a[0]},{a[1]} L{b[0]},{b[1]}', stroke(DL, 14)) + path(f'M{a[0]},{a[1]} L{b[0]},{b[1]}', stroke(LB['face'], 8))
        g += ell(b[0], b[1] + 1, 6.5, 4, filled(LB['hoof'], DL, 2.2))
    # head: dark face, cream wool tuft on top, sideways ears
    g += path(f'M{hx - 14},{hy - 6} Q{hx - 30},{hy - 10} {hx - 34},{hy + 2} Q{hx - 24},{hy + 6} {hx - 12},{hy + 2} Z', filled(LB['ear'], DL, 2.6))
    g += path(f'M{hx - 16},{hy - 4} Q{hx - 26},{hy - 5} {hx - 29},{hy + 1}', stroke(LB['inner'], 3))
    head = f'M{hx - 16},{hy - 8} C{hx - 14},{hy - 22} {hx + 10},{hy - 24} {hx + 18},{hy - 8} C{hx + 24},{hy + 4} {hx + 20},{hy + 20} {hx + 6},{hy + 22} C{hx - 8},{hy + 22} {hx - 18},{hy + 8} {hx - 16},{hy - 8} Z'
    g += path(head, filled(LB['face'], DL, 3.2))
    g += ell(hx + 4, hy - 12, 8, 4, f'fill="{LB["faceHi"]}"')
    g += path(wool_blob(hx - 2, hy - 18, 14, 9, 6, 0.24), filled(LB['wool'], DL, 2.8))
    g += path(f'M{hx + 14},{hy - 6} Q{hx + 30},{hy - 12} {hx + 34},{hy - 2} Q{hx + 26},{hy + 4} {hx + 14},{hy + 2} Z', filled(LB['ear'], DL, 2.6))
    g += path(f'M{hx + 17},{hy - 3} Q{hx + 27},{hy - 7} {hx + 30},{hy - 2}', stroke(LB['inner'], 3))
    # eyes: white with a dark pupil (reads on the dark face)
    g += toon_eye(hx - 4, hy + 2, 5.4, (0.8, 0), lw=1.8) + toon_eye(hx + 10, hy + 2, 5, (0.8, 0), lw=1.8)
    g += path(f'M{hx},{hy + 14} Q{hx + 3},{hy + 12} {hx + 6},{hy + 14}', stroke(LB['inner'], 3))
    if hop:
        g += path(f'M{hx - 2},{hy + 16} Q{hx + 3},{hy + 21} {hx + 8},{hy + 16}', stroke(G['cream'], 2.4))
    else:
        g += path(f'M{hx},{hy + 17} Q{hx + 3},{hy + 19} {hx + 6},{hy + 17}', stroke(G['cream'], 2))
    g += ell(hx - 10, hy + 10, 3.6, 2.2, f'fill="{G["cheek"]}" opacity="0.85"') + ell(hx + 15, hy + 10, 3.4, 2.2, f'fill="{G["cheek"]}" opacity="0.85"')
    if hop:
        for (x, y) in ((24, 122), (40, 124), (12, 124)):
            g += path(f'M{x},{y} l-8,-3', stroke('#FFFFFF', 2.6) + ' opacity="0.95"')
            g += path(f'M{x},{y} l-8,-3', stroke(DL, 1) + ' opacity="0.3"')
    return g


def gen_trike():
    write('characters/trike.svg', svg(192, 128, lamb(False)))
    write('characters/trike_hop.svg', svg(192, 128, lamb(True)))


# ---------------------------------------------------------------- ladybird (dragonfly)
LD = {'shell': '#D9534A', 'shellSh': '#B8413A', 'shellHi': '#EE8A80', 'spot': '#35303A', 'body': '#35303A',
      'wing': '#E8EEF2', 'head': '#35303A'}


def ladybird():
    g = ''
    # see-through flying wings (a blur)
    g += ell(46, 36, 30, 13, f'fill="{LD["wing"]}" fill-opacity="0.55" stroke="{DL}" stroke-width="2" stroke-opacity="0.45" {rot(-35, 46, 36)}')
    g += ell(40, 52, 30, 12, f'fill="{LD["wing"]}" fill-opacity="0.45" stroke="{DL}" stroke-width="2" stroke-opacity="0.35" {rot(-10, 40, 52)}')
    # little legs
    for (x0, y0, x1, y1) in ((58, 84, 52, 96), (70, 86, 68, 98), (82, 84, 86, 96)):
        g += path(f'M{x0},{y0} L{x1},{y1}', stroke(DL, 3))
    # round body
    g += ell(64, 70, 30, 20, filled(LD['body'], DL, 3))
    # the back shell half (lifted, behind)
    back = 'M40,66 C34,46 48,30 66,32 C72,40 70,56 64,70 Z'
    g += path(back, filled(LD['shellSh'], DL, 3))
    # the front shell half (open, tipped up)
    front = 'M38,74 C30,56 40,40 60,40 C72,48 76,64 70,78 C60,86 46,84 38,74 Z'
    g += path(front, filled(LD['shell'], DL, 3.2))
    g += f'<clipPath id="ldf"><path d="{front}"/></clipPath><g clip-path="url(#ldf)">'
    g += path('M36,80 C52,82 66,78 74,70 L80,90 L30,90 Z', f'fill="{LD["shellSh"]}"')
    g += '</g>'
    for (x, y, r) in ((48, 56, 5.2), (62, 52, 4.2), (52, 70, 4.4), (64, 66, 3.6)):
        g += circ(x, y, r, f'fill="{LD["spot"]}"')
    g += path('M44,50 Q50,44 58,44', stroke(LD['shellHi'], 3.4) + ' opacity="0.95"')
    g += circ(56, 36, 3.2, f'fill="{LD["spot"]}"')
    # head to the right with a happy face
    g += circ(92, 70, 14, filled(LD['head'], DL, 3))
    g += ell(92, 62, 8, 3.2, 'fill="#5A5068" opacity="0.9"')
    g += toon_eye(90, 68, 4.6, (0.8, 0), lw=1.6) + toon_eye(100, 67, 4.2, (0.8, 0), lw=1.6)
    g += path('M92,76 Q97,80 102,75', stroke('#FFFFFF', 2))
    g += ell(86, 76, 3, 1.8, f'fill="{G["cheek"]}"')
    # antennae
    g += path('M96,58 Q100,46 108,42 M102,60 Q110,52 116,52', stroke(DL, 2.4))
    g += circ(108, 42, 2.6, f'fill="{DL}"') + circ(116, 52, 2.6, f'fill="{DL}"')
    # motion lines
    for (x0, y0, x1, y1) in ((16, 30, 6, 36), (14, 60, 4, 62), (20, 84, 10, 88)):
        g += path(f'M{x0},{y0} L{x1},{y1}', stroke('#FFFFFF', 2.8) + ' opacity="0.95"')
        g += path(f'M{x0},{y0} L{x1},{y1}', stroke(DL, 1) + ' opacity="0.3"')
    g += sparkle(112, 24, 5, '#FFFFFF', f'stroke="{DL}" stroke-width="0.8" stroke-opacity="0.4"')
    return g


def gen_dragonfly():
    write('characters/dragonfly.svg', svg(128, 128, ladybird()))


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
    g = path(d, filled('#FFF4E2', '#BFA07A', 3.6))
    g += path(rounded_star(32, 34, 17, 8, 0.3), 'fill="none" stroke="#E6D3AE" stroke-width="2.4" stroke-linejoin="round" stroke-dasharray="3 3"')
    write('ui/star_empty.svg', svg(64, 64, g))


# ======================================================================= ICON (0 0 512 512)
def gen_icon():
    defs = ('<linearGradient id="inook" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF6DE"/>'
            '<stop offset="1" stop-color="#F3DFAE"/></linearGradient>'
            '<radialGradient id="ilamp" cx="0.5" cy="0.1" r="0.6"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.8"/>'
            '<stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient>')
    g = '<rect x="0" y="0" width="512" height="512" fill="#C25A4C"/>'
    # barn wall planks
    for i in range(9):
        x = i * 64
        g += f'<rect x="{x + 4}" y="0" width="10" height="512" fill="#D4715F" opacity="0.7"/>'
        g += path(f'M{x},0 L{x},512', stroke('#A34A3F', 5))
    # roof edge band at the top: dark shingles + cream fascia
    g += '<rect x="0" y="0" width="512" height="58" fill="#6E5A52"/>'
    for i in range(12):
        g += path(f'M{i * 46 - 10},34 q23,18 46,0', stroke('#584842', 4))
    g += f'<rect x="0" y="54" width="512" height="16" {filled("#F3EAD6", INK, 5)}/>'
    # the hatch: cream frame + drip cap
    X0, Y0, X1, Y1 = 118, 132, 394, 404
    g += path(f'M{X0 - 24},{Y0 - 6} L256,{Y0 - 46} L{X1 + 24},{Y0 - 6} Z', filled('#F6EEDC', INK, 7))
    g += path(f'M{X0 - 8},{Y0 - 14} L256,{Y0 - 40}', stroke('#DCCFB4', 5))
    g += f'<rect x="{X0 - 22}" y="{Y0 - 14}" width="{X1 - X0 + 44}" height="{Y1 - Y0 + 28}" rx="26" {filled("#F6EEDC", INK, 8)}/>'
    g += f'<rect x="{X0 - 10}" y="{Y0 + Y1 - Y0 - 2}" width="{X1 - X0 + 20}" height="14" fill="#DCCFB4"/>'
    # hay nook inside
    g += f'<rect x="{X0}" y="{Y0}" width="{X1 - X0}" height="{Y1 - Y0}" rx="12" fill="url(#inook)" stroke="{INK}" stroke-width="5"/>'
    g += f'<rect x="{X0}" y="{Y0}" width="{X1 - X0}" height="{(Y1 - Y0) * 0.6}" rx="12" fill="url(#ilamp)"/>'
    # straw strands along the bottom of the nook
    for i in range(14):
        x = X0 + 10 + i * 19
        a = -0.6 + (i * 0.37 % 1) * 1.2
        g += path(f'M{x},{Y1 - 2} l{f(math.sin(a) * 20)},{f(-math.cos(a) * 20)}', stroke('#C9A24E', 6)) + \
             path(f'M{x},{Y1 - 2} l{f(math.sin(a) * 20)},{f(-math.cos(a) * 20)}', stroke('#E9C978', 3))
    # Toto peeking out, big and happy (head over the sill)
    hd, head = head_group('ic', 256, 428, 1.6, -4, 'happy')
    defs += hd
    g += f'<clipPath id="inc"><rect x="{X0 - 40}" y="{Y0 - 60}" width="{X1 - X0 + 80}" height="{Y1 - Y0 + 60}"/></clipPath>'
    g += f'<g clip-path="url(#inc)">{head}</g>'
    # the two red doors swung open, foreshortened against the frame sides
    for side in (-1, 1):
        hx = X0 - 22 if side < 0 else X1 + 22
        ox = hx + side * 78
        d = f'M{hx},{Y0 - 8} L{ox},{Y0 + 14} L{ox},{Y1 - 14} L{hx},{Y1 + 8} Z'
        g += path(d, filled('#C8574A', INK, 7))
        for k in (0.33, 0.66):
            px = hx + side * 78 * k
            g += path(f'M{f(px)},{f(Y0 - 8 + 22 * k)} L{f(px)},{f(Y1 + 8 - 22 * k)}', stroke('#A9463C', 4))
        g += path(f'M{hx + side * 8},{Y0 + 6} L{ox - side * 8},{Y1 - 24} M{hx + side * 8},{Y1 - 6} L{ox - side * 8},{Y0 + 24}',
                  stroke('#F6EEDC', 10))
        g += path(f'M{hx},{Y0 - 8} L{ox},{Y0 + 14} L{ox},{Y1 - 14} L{hx},{Y1 + 8} Z', f'fill="none" stroke="{INK}" stroke-width="7" stroke-linejoin="round"')
        g += circ(ox - side * 14, (Y0 + Y1) / 2, 8, filled('#E2B45A', INK, 4))
    # the sill + Toto's front feet on it
    g += f'<rect x="{X0 - 40}" y="{Y1 + 6}" width="{X1 - X0 + 80}" height="30" rx="8" {filled("#F3EAD6", INK, 7)}/>'
    g += f'<rect x="{X0 - 36}" y="{Y1 + 36}" width="{X1 - X0 + 72}" height="12" fill="#8C5A44"/>'
    for fx in (168, 344):
        g += path(f'M{fx},{Y1 - 30} L{fx},{Y1 + 8}', stroke(INK, 46)) + path(f'M{fx},{Y1 - 30} L{fx},{Y1 + 8}', stroke(G['skin'], 34))
        g += ell(fx, Y1 + 12, 24, 16, filled(G['skin'], INK, 6))
        g += toenails(fx, Y1 + 12, math.pi / 2, 20, 4, 3, 0.6)
    # a sunflower in the flower box + sparkles
    g += path('M460,512 Q456,470 462,440', stroke(INK, 12)) + path('M460,512 Q456,470 462,440', stroke('#6FA85A', 6))
    for k in range(10):
        a = 2 * math.pi * k / 10
        g += ell(462 + math.cos(a) * 24, 430 + math.sin(a) * 24, 14, 8, filled('#F6C445', INK, 4) + f' {rot(math.degrees(a), 462 + math.cos(a) * 24, 430 + math.sin(a) * 24)}')
    g += circ(462, 430, 17, filled('#8A5A3A', INK, 5))
    g += sparkle(70, 120, 16, '#FFF4E2') + sparkle(446, 140, 12, '#FFF4E2')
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
