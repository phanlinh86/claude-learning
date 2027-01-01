#!/usr/bin/env python3
"""Character / UI art generator for Toto's Snow Globes (character artist A). 100 % original art.

Writes (relative to game/assets/default/):
  characters/toto_body_{sit,hop,hang}.svg   0 0 256 256
        Toto the little kitten girl: fluffy cream-white fur with a white chest bib and belly, an apricot patch on the near
        hind paw, soft pink toe beans. 3/4 view facing RIGHT, no head, no right (pointing) front leg, no tail and no long
        scarf ends (code draws the pointing front leg, the striped fluffy tail and the fluttering scarf ends).
        The torso path is byte-identical in every frame.
        sit/hop: feet-seat (128,244), neck socket (128,118), shoulder (152,136), tail root (84,220), scarf knot (106,122).
        hang: hand point (128,18) (both front paws on the scarf rope; code draws the paws over the pompom), socket (128,118),
        tail root (84,200), scarf knot (106,122).
  characters/toto_head_{idle,blink,talk,happy,cheer,think,oops}.svg   0 0 192 192
        Same round fluffy kitten head (cheek tufts) + apricot ears + teal-mint knitted beanie (cream rib band, fluffy
        cream pompom) + the knitted scarf wrapped round the neck in every mood; only the eyes / brows / mouth / cheeks
        change. Neck joint (96,172) sits inside the scarf wrap. Head box side in game = HEAD_SCALE * body h.
  characters/toto_title.svg   0 0 320 480   Toto holding the knitted scarf rope with one paw, waving the other
        (rope end at the top-left (38,14) = where render.js's _hangingBao joins its own rope)
  characters/ptero.svg, ptero_flap.svg       0 0 256 192  big friendly snow goose (wings down / wings up), front view, a
        knitted scarf rope held in its feet: FEET ANCHOR (128,158) = where the rope stub ends (straight down)
  characters/ptero_baby.svg, ptero_baby_flap.svg  0 0 128 128  baby seal peeking out of a round ice hole, bottom centre
        (64,124); flap = flippers up, clapping ("arf arf!", the tap reaction)
  characters/trike.svg, trike_hop.svg        0 0 192 128  arctic hare facing right, feet on the bottom edge (96,122);
        hop = mid-hop, legs stretched
  characters/dragonfly.svg                   0 0 128 128  puffin flying (wings a blur), facing right, centred (64,64)
  ui/star.svg, ui/star_empty.svg            0 0 64 64   gold star with a soft shine / empty icy star
  icon.svg                                  0 0 512 512   Toto peeking up beside a snow globe on a soft arctic sky
        (full bleed, no text)

Usage: python3 tools/art_toto.py [outDir]
Rules (docs/DESIGN.md §3): flat cartoon, ~3-4 px slate-ink outline #2E3A4A (never black), one-step cel shading,
no <text>/fonts/scripts/external refs, no filters, width/height = viewBox. Deterministic output.
"""
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'game', 'assets', 'default')

# ---------------------------------------------------------------- palette (DESIGN.md §3)
G = {
    'ink': '#2E3A4A', 'eye': '#26303C', 'iris': '#56728E', 'irisHi': '#8FB0CC', 'hi': '#FFFFFF',
    'fur': '#FBF3E8', 'furSh': '#EAD9C6', 'furSh2': '#DCC8B2', 'furHi': '#FFFFFF', 'bib': '#FFFDF8',
    'apri': '#F1C597', 'apriSh': '#DDA676', 'apriHi': '#F8DBB8',
    'pink': '#F4A7A6', 'pinkSh': '#E08C8E', 'bean': '#F4A7A6',
    'cheek': '#F6B0AE', 'mouth': '#A9505A', 'tongue': '#EE949C', 'nose': '#EE8E95',
    'hat': '#7FC4C0', 'hatSh': '#62A8A4', 'hatHi': '#A8DCD8', 'hatDk': '#4F918E',
    'rib': '#F4E9D6', 'ribSh': '#DCCDB4', 'pom': '#FFF8EC', 'pomSh': '#E9DCC6',
    'rope': '#6FB7B4', 'ropeDk': '#3F7E80', 'ropeHi': '#9FD3CF', 'ropeStripe': '#F4E9D6',
    'gold': '#FFE08A', 'snow': '#FBFDFF', 'snowSh': '#DCE9F2', 'ice': '#CFE6F2', 'glacier': '#A9CDE0',
    'deep': '#7FA8C2',
}
LW = 5.0                 # outline in body units (viewBox 256) = ~3 px at h 150
HEAD_SCALE = 0.52        # head box side / body h
HK = HEAD_SCALE * 256 / 192   # body units per head unit (0.693)
LWH = round(LW / HK, 2)  # head outline in head units so it matches the body outline on screen
FEET, SOCKET, SHOULDER, TAIL = (128, 244), (128, 118), (152, 136), (84, 220)
HAND, HANG_TAIL = (128, 18), (84, 200)
SCARF = (106, 122)       # scarf knot behind the neck (body units) — code-drawn scarf ends start here
JOINT = (96, 172)
PTERO_FEET = (128, 158)
INK = G['ink']
HAT_TILT = -5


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


def snowflake(x, y, r, col='#FFFFFF', lw=2.4, extra=''):
    d = ''
    for i in range(6):
        a = math.radians(90 + i * 60)
        ex, ey = x + math.cos(a) * r, y + math.sin(a) * r
        d += f'M{f(x)},{f(y)} L{f(ex)},{f(ey)} '
        for s in (-1, 1):
            b = a + s * 0.7
            mx, my = x + math.cos(a) * r * 0.58, y + math.sin(a) * r * 0.58
            d += f'M{f(mx)},{f(my)} L{f(mx + math.cos(b) * r * 0.3)},{f(my + math.sin(b) * r * 0.3)} '
    return path(d.strip(), stroke(col, lw) + extra)


def union(ds, fill, line=INK, lw=LW):
    """Several closed shapes drawn as ONE outlined blob: all outlines (2·lw strokes) first, then all fills."""
    g = ''.join(path(d, f'fill="{line}" stroke="{line}" stroke-width="{f(2 * lw)}" stroke-linejoin="round"') for d in ds)
    g += ''.join(path(d, f'fill="{fill}"') for d in ds)
    return g


def tuft_d(bx, by, ang, L, W):
    """A soft rounded feather / fur tuft: base centre (bx, by), pointing at ang (rad), length L, base width W."""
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


def toes(x, y, ang, r, lw=2.4):
    """Two little toe creases on the front of a round paw (centre x, y, radius r) facing ang (rad)."""
    g = ''
    for da in (-0.38, 0.38):
        a = ang + da
        x0, y0 = x + math.cos(a) * r * 0.45, y + math.sin(a) * r * 0.45
        x1, y1 = x + math.cos(a) * r * 0.98, y + math.sin(a) * r * 0.98
        g += path(f'M{f(x0)},{f(y0)} L{f(x1)},{f(y1)}', stroke(INK, lw))
    return g


def arm(pts, w0=21, w1=17, bulge=3, paw_r=11, far=False, lw=LW, paw=True, sock=False):
    """Fluffy cream front leg with a round paw and two toe creases (sock = apricot paw)."""
    body, tip, L, R = limb_d(pts, w0, w1, bulge)
    col = G['furSh'] if far else G['fur']
    g = path(body, f'fill="{INK}" stroke="{INK}" stroke-width="{f(2 * lw)}" stroke-linejoin="round"')
    g += path(body, f'fill="{col}"')
    if not far:
        g += path(poly(L[3:-3], close=False), stroke(G['furHi'], 2.8 * lw / LW) + ' opacity="0.95"')
    if paw:
        a = math.atan2(pts[-1][1] - pts[-2][1], pts[-1][0] - pts[-2][0])
        pc = (G['apriSh'] if far else G['apri']) if sock else col
        g += circ(tip[0], tip[1], paw_r, filled(pc, INK, lw))
        g += toes(tip[0], tip[1], a, paw_r, 2.2 * lw / LW)
    return g


def hind(hip, foot, far=False, w0=30, w1=22, sock=False, pad=False, cap=False):
    """A hind leg from the hip to an oval foot (toes toward the foot direction)."""
    mid = ((hip[0] + foot[0]) / 2, (hip[1] + foot[1]) / 2 + 3)
    body, tip, L, R = limb_d([hip, mid, foot], w0, w1, 4)
    col = G['furSh'] if far else G['fur']
    g = path(body, f'fill="{INK}" stroke="{INK}" stroke-width="{f(2 * LW)}" stroke-linejoin="round"')
    g += path(body, f'fill="{col}"')
    if cap:   # drawn over the torso: melt the root into the body (no flat outline at the hip)
        g += circ(hip[0], hip[1] - 2, w0 * 0.56, f'fill="{G["fur"]}"')
    a = math.atan2(foot[1] - mid[1], foot[0] - mid[0])
    r = w1 * 0.6
    fc = (G['apriSh'] if far else G['apri']) if sock else col
    g += ell(foot[0], foot[1], r * 1.15, r * 0.9, filled(fc, INK, LW) + f' {rot(math.degrees(a), foot[0], foot[1])}')
    if not far:
        g += path(poly(L[3:-4], close=False), stroke(G['furHi'], 2.8) + ' opacity="0.95"')
    if pad:   # pink toe beans on the sole (dangling feet show their soles)
        g += circ(foot[0], foot[1] + r * 0.15, r * 0.36, f'fill="{G["bean"]}"')
        for dx in (-0.55, 0, 0.55):
            g += circ(foot[0] + dx * r, foot[1] - r * 0.45 + abs(dx) * r * 0.25, r * 0.17, f'fill="{G["bean"]}"')
    else:
        g += toes(foot[0], foot[1], a, r * 1.1)
    return g


# ======================================================================= BODY (0 0 256 256)
TORSO_D = ('M128,108 C152,108 168,124 176,148 C186,178 192,216 184,238 C176,254 152,254 128,254 '
           'C102,254 78,252 70,236 C60,214 66,176 80,150 C90,126 104,108 128,108 Z')


def torso(uid):
    """Kitten torso: cream fur, warm shade down the back, white chest bib + belly; identical in every frame."""
    defs = f'<clipPath id="{uid}t"><path d="{TORSO_D}"/></clipPath>'
    g = path(TORSO_D, filled(G['fur'], INK, LW))
    g += f'<g clip-path="url(#{uid}t)">'
    g += path('M60,140 C78,186 86,226 118,258 L50,258 Z', f'fill="{G["furSh"]}"')                 # back shade
    g += path('M146,112 C176,130 196,200 186,258 L200,258 L200,100 Z', f'fill="{G["furSh"]}" opacity="0.8"')   # far side
    # white fluffy chest bib (soft scalloped lower edge) + belly
    g += path('M112,112 C120,140 130,150 140,156 Q148,150 152,160 Q160,150 166,156 C172,140 170,120 160,110 Z',
              f'fill="{G["bib"]}"')
    g += ell(150, 206, 24, 40, f'fill="{G["bib"]}" opacity="0.9"')
    # soft fur strokes
    for (x, y, dx, dy) in ((88, 170, -6, 10), (82, 200, -6, 9), (98, 232, -4, 10)):
        g += path(f'M{x},{y} q{dx},{dy * 0.4} {dx * 0.6},{dy}', stroke(G['furSh2'], 2.6))
    g += '</g>'
    g += path(TORSO_D, f'fill="none" stroke="{INK}" stroke-width="{f(LW)}" stroke-linejoin="round"')
    # fluffy chest tufts poking over the outline
    g += path('M168,142 q8,4 6,12 q-2,-6 -8,-6 Z', f'fill="{G["bib"]}" stroke="{INK}" stroke-width="3" stroke-linejoin="round"')
    g += path('M100,136 Q106,124 118,120', stroke(G['furHi'], 4.4) + ' opacity="0.9"')
    return defs, g


def body_parts(pose, uid):
    defs, tg = torso(uid)
    g = ''
    if pose == 'sit':
        g += hind((168, 228), (196, 244), far=True, w0=26, w1=20)
        g += arm([(172, 150), (194, 196), (196, 238)], 22, 18, 2, 12, far=True)
        g += tg
        # near haunch (round thigh) + foot forward with the apricot sock
        g += ell(110, 218, 38, 30, f'fill="{G["fur"]}"')
        g += path('M80,226 Q92,246 124,248 L120,250 Q84,250 74,232 Z', f'fill="{G["furSh"]}"')
        g += path('M76,206 C84,186 116,180 140,198 C150,208 150,222 144,234', stroke(INK, 4.4))
        g += path('M86,200 Q100,190 118,192', stroke(G['furHi'], 4) + ' opacity="0.95"')
        g += ell(146, 243, 24, 11, filled(G['apri'], INK, LW))
        g += path('M136,236 Q146,232 156,235', stroke(G['apriHi'], 3) + ' opacity="0.9"')
        g += toes(146, 243, 0, 24, 2.2)
    elif pose == 'hop':
        g += arm([(110, 140), (74, 132), (60, 100)])
        g += tg
        g += hind((156, 222), (170, 248), far=True, w0=26, w1=20, cap=True)
        g += hind((112, 222), (110, 250), w0=28, w1=21, sock=True, cap=True)
    elif pose == 'hang':
        # both front legs up beside the beanie (elbows out); the paws on the rope are drawn by code over the pompom
        g += arm([(152, 140), (200, 72), (166, 4)], 21, 17, 3, paw=False, far=True)
        g += arm([(106, 146), (54, 76), (90, 4)], 21, 17, 3, paw=False)
        g += tg
        g += hind((150, 214), (162, 244), far=True, w0=26, w1=20, pad=True, cap=True)
        g += hind((112, 216), (104, 246), w0=28, w1=21, sock=True, pad=True, cap=True)
    elif pose == 'title':
        g += tg
        g += hind((150, 214), (162, 244), far=True, w0=26, w1=20, pad=True, cap=True)
        g += hind((112, 216), (104, 246), w0=28, w1=21, sock=True, pad=True, cap=True)
    return defs, g


def gen_body():
    for pose in ('sit', 'hop', 'hang'):
        d, g = body_parts(pose, 'b' + pose[:2])
        write(f'characters/toto_body_{pose}.svg', svg(256, 256, g, d))


# ======================================================================= HEAD (0 0 192 192)
# round fluffy kitten head with soft cheek tufts: x 22..170, y ~40..166
SKULL_PTS = [(96, 42), (138, 50), (160, 82), (166, 108), (172, 122), (162, 128), (168, 140), (148, 158), (96, 168),
             (44, 158), (24, 140), (30, 128), (20, 122), (26, 108), (32, 82), (54, 50)]
SKULL_D = smooth(SKULL_PTS)
EYE_N = (70, 110, 15.5, 18.5)     # near eye (left on screen, a little bigger)
EYE_F = (124, 108, 14, 17)
NOSE = (101, 125)
HAT = {'cx': 96, 'brimY': 62, 'brimRx': 70, 'top': 4, 'tilt': HAT_TILT}


def eye_open(e, look=(1.5, -1.0), wide=1.0):
    cx, cy, rx, ry = e
    rx, ry = rx * wide, ry * wide
    g = ell(cx, cy, rx, ry, filled(G['hi'], INK, 3.4))
    px, py = cx + look[0] * 0.8, cy + look[1] * 0.8
    g += ell(px, py, rx * 0.82, ry * 0.84, f'fill="{G["iris"]}"')
    g += ell(px, py + ry * 0.2, rx * 0.62, ry * 0.5, f'fill="{G["irisHi"]}" opacity="0.55"')
    g += ell(px, py - ry * 0.04, rx * 0.5, ry * 0.6, f'fill="{G["eye"]}"')
    g += ell(px - rx * 0.28, py - ry * 0.32, rx * 0.36, ry * 0.3, f'fill="{G["hi"]}"')
    g += circ(px + rx * 0.3, py + ry * 0.36, rx * 0.15, f'fill="{G["hi"]}" opacity="0.95"')
    return g


def eye_closed(e, kind):
    cx, cy, rx, ry = e
    w = rx * 1.0
    if kind == 'happy':   # ^ ^
        d = f'M{f(cx - w)},{f(cy + 5)} Q{f(cx)},{f(cy - 13)} {f(cx + w)},{f(cy + 5)}'
    else:
        d = f'M{f(cx - w)},{f(cy)} Q{f(cx)},{f(cy + 9)} {f(cx + w)},{f(cy)}'
    g = path(d, stroke(INK, 5))
    if kind != 'happy':   # tiny lashes
        g += path(f'M{f(cx - w)},{f(cy)} l-5,-3 M{f(cx + w)},{f(cy)} l5,-3', stroke(INK, 3.4))
    return g


def brow(e, up=0.0, tilt=0.0):
    cx, cy, rx, ry = e
    y = cy - ry - 7 - up
    hw = rx * 0.7
    return path(f'M{f(cx - hw)},{f(y + tilt)} Q{f(cx)},{f(y - 4)} {f(cx + hw)},{f(y - tilt)}', stroke(INK, 4.2))


def mouth(kind):
    """The tiny kitten "ω" smile under the nose, or an open mouth."""
    nx, ny = NOSE
    if kind == 'smile':
        return path(f'M{nx},{ny + 5} L{nx},{ny + 9} M{nx - 11},{ny + 8} Q{nx - 6},{ny + 15} {nx},{ny + 9} '
                    f'Q{nx + 6},{ny + 15} {nx + 11},{ny + 8}', stroke(INK, 3.8))
    if kind == 'hmm':
        return path(f'M{nx},{ny + 5} L{nx},{ny + 9} M{nx - 8},{ny + 12} Q{nx - 3},{ny + 9} {nx + 1},{ny + 11} '
                    f'Q{nx + 5},{ny + 13} {nx + 9},{ny + 10}', stroke(INK, 3.8))
    if kind == 'o':
        return (path(f'M{nx},{ny + 5} L{nx},{ny + 8}', stroke(INK, 3.6)) +
                ell(nx, ny + 15, 6, 7, filled(G['mouth'], INK, 3.4)))
    o = {'talk': 6, 'big': 10, 'cheer': 14}[kind]
    top = ny + 9
    d = (f'M{nx - 13},{top - 1} Q{nx - 6},{top + 4} {nx},{top} Q{nx + 6},{top + 4} {nx + 13},{top - 1} '
         f'C{nx + 12},{top + o} {nx + 6},{top + o + 5} {nx},{top + o + 5} C{nx - 6},{top + o + 5} {nx - 12},{top + o} {nx - 13},{top - 1} Z')
    g = path(f'M{nx},{ny + 5} L{nx},{top}', stroke(INK, 3.6))
    g += path(d, filled(G['mouth'], INK, 3.4))
    g += ell(nx, top + o * 0.62 + 2.4, 5 + o * 0.3, 1.8 + o * 0.22, f'fill="{G["tongue"]}"')
    return g


def cheeks(k=1.0):
    return (ell(48, 132, 12 * k, 7.5 * k, f'fill="{G["cheek"]}" opacity="0.9"') +
            ell(146, 130, 10 * k, 6.5 * k, f'fill="{G["cheek"]}" opacity="0.85"'))


def whiskers():
    g = ''
    for (x0, y0, x1, y1) in ((44, 124, 12, 116), (44, 131, 10, 132), (46, 138, 16, 146)):
        g += path(f'M{x0},{y0} Q{(x0 + x1) / 2},{(y0 + y1) / 2 - 2} {x1},{y1}', stroke(INK, 2.4) + ' opacity="0.75"')
    for (x0, y0, x1, y1) in ((150, 122, 180, 114), (150, 129, 182, 130), (148, 136, 176, 144)):
        g += path(f'M{x0},{y0} Q{(x0 + x1) / 2},{(y0 + y1) / 2 - 2} {x1},{y1}', stroke(INK, 2.4) + ' opacity="0.75"')
    return g


def scarf_wrap():
    """The knitted scarf wrapped round the neck (over the neck joint) with a little knot and two short ends in front."""
    band = 'M42,158 Q96,178 152,156 Q158,168 154,182 Q96,198 40,182 Q36,170 42,158 Z'
    g = path(band, filled(G['rope'], INK, LWH * 0.8))
    g += path('M46,166 Q96,184 150,164', stroke(G['ropeStripe'], 4.4))
    g += path('M44,175 Q96,192 152,174', stroke(G['ropeDk'], 2.4) + ' opacity="0.5"')
    for x in range(52, 150, 10):   # knit rib ticks
        y = 168 + 6 * math.sin((x - 40) / 112 * math.pi)
        g += path(f'M{x},{f(y - 7)} l2,4 l2,-4', stroke(G['ropeHi'], 1.8) + ' opacity="0.9"')
    # knot + two short ends hanging in front (right side)
    g += path('M124,180 Q118,186 116,190 L134,191 Q134,186 136,180 Z', filled(G['rope'], INK, 3.2))
    g += path('M136,180 Q144,184 150,190 L160,186 Q154,178 146,174 Z', filled(G['ropeHi'], INK, 3.2))
    g += path('M119,188 L133,188 M147,185 L156,182', stroke(G['ropeStripe'], 2.6))
    g += ell(134, 174, 10, 8, filled(G['rope'], INK, 3.4))
    g += path('M128,172 Q134,168 140,172', stroke(G['ropeHi'], 2.4))
    return g


def ear(base_a, base_b, tip, uid, side):
    """A rounded kitten ear: apricot outside, pink inside."""
    (ax, ay), (bx, by), (tx, ty) = base_a, base_b, tip
    cx_, cy_ = (ax + bx + tx) / 3, (ay + by + ty) / 3

    def tri(k, bulge):
        P = [(cx_ + (x - cx_) * k, cy_ + (y - cy_) * k) for (x, y) in ((ax, ay), (tx, ty), (bx, by))]
        pts = []
        for i in range(3):
            p, q = P[i], P[(i + 1) % 3]
            mx, my = (p[0] + q[0]) / 2, (p[1] + q[1]) / 2
            ox, oy = mx - cx_, my - cy_
            ol = math.hypot(ox, oy) or 1
            pts += [p, (mx + ox / ol * bulge, my + oy / ol * bulge)]
        # soften the tip only a little: pull it toward the centre
        pts[2] = (pts[2][0] + (cx_ - pts[2][0]) * 0.06, pts[2][1] + (cy_ - pts[2][1]) * 0.06)
        return smooth(pts)
    g = path(tri(1.0, 3), filled(G['apri'], INK, LWH * 0.8))
    # inner ear (pink, shifted toward the base so a rim of apricot shows round it)
    icx, icy = cx_ + ((ax + bx) / 2 - cx_) * 0.18, cy_ + ((ay + by) / 2 - cy_) * 0.18
    P = [(icx + (x - cx_) * 0.6, icy + (y - cy_) * 0.6) for (x, y) in ((ax, ay), (tx, ty), (bx, by))]
    g += path(smooth([P[0], ((P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2), P[1],
                      ((P[1][0] + P[2][0]) / 2, (P[1][1] + P[2][1]) / 2), P[2]]), f'fill="{G["pink"]}"')
    # fluffy white tufts inside
    bxm, bym = (ax + bx) / 2, (ay + by) / 2
    for dx in (-5, 3):
        g += path(f'M{f(bxm + dx)},{f(bym - 4)} q{f(side * 1 + (tx - bxm) * 0.08)},{f(-10)} {f((tx - bxm) * 0.2)},{f(-18)}', stroke(G['furHi'], 2.4))
    return g


def beanie(uid):
    """Teal-mint knitted beanie with a cream rib band and a fluffy cream pompom; kitten ears poke out at the sides."""
    cx, by = HAT['cx'], HAT['brimY']
    g = f'<g transform="rotate({HAT_TILT} {cx} {by})">'
    # ears first (they poke out from under the beanie's sides)
    g += ear((30, 72), (70, 44), (24, 8), uid, -1)
    g += ear((122, 44), (162, 72), (168, 8), uid, 1)
    dome = (f'M{cx - 66},{by + 4} C{cx - 70},{by - 30} {cx - 40},{by - 50} {cx},{by - 50} '
            f'C{cx + 40},{by - 50} {cx + 70},{by - 30} {cx + 66},{by + 4} Q{cx},{by - 8} {cx - 66},{by + 4} Z')
    g += f'<clipPath id="{uid}d"><path d="{dome}"/></clipPath>'
    g += path(dome, filled(G['hat'], INK, LWH * 0.75))
    g += f'<g clip-path="url(#{uid}d)">'
    g += path(f'M{cx + 22},{by - 54} C{cx + 56},{by - 44} {cx + 72},{by - 18} {cx + 70},{by + 6} L{cx + 80},{by + 6} L{cx + 80},{by - 60} Z',
              f'fill="{G["hatSh"]}"')
    # knit texture: columns of little V stitches
    for col in range(-5, 6):
        x = cx + col * 12
        for row in range(4):
            y = by - 40 + row * 11 + abs(col) * 1.2
            g += path(f'M{f(x - 4)},{f(y)} L{f(x)},{f(y + 5)} L{f(x + 4)},{f(y)}', stroke(G['hatHi'] if col < 2 else G['hatDk'], 1.9) + ' opacity="0.75"')
    g += '</g>'
    g += path(dome, f'fill="none" stroke="{INK}" stroke-width="{f(LWH * 0.75)}" stroke-linejoin="round"')
    g += path(f'M{cx - 46},{by - 18} C{cx - 44},{by - 34} {cx - 30},{by - 44} {cx - 12},{by - 46}', stroke(G['hatHi'], 5) + ' opacity="0.95"')
    # cream rib band (curved, folded-up cuff)
    band = (f'M{cx - 70},{by - 4} Q{cx},{by - 22} {cx + 70},{by - 4} Q{cx + 73},{by + 6} {cx + 68},{by + 14} '
            f'Q{cx},{by - 2} {cx - 68},{by + 14} Q{cx - 73},{by + 6} {cx - 70},{by - 4} Z')
    g += path(band, filled(G['rib'], INK, LWH * 0.75))
    for i in range(-6, 7):
        x = cx + i * 10.5
        t = i / 7
        y0 = by - 13 + 9 * t * t
        g += path(f'M{f(x)},{f(y0 + 3)} L{f(x + t * 2)},{f(y0 + 13)}', stroke(G['ribSh'], 2.6))
    g += path(f'M{cx - 58},{by - 6} Q{cx},{by - 20} {cx + 58},{by - 6}', stroke('#FFFFFF', 2.6) + ' opacity="0.8"')
    # fluffy pompom
    pc, pr, nb = (cx, by - 49), 13.5, 11
    P = [(pc[0] + pr * math.cos(2 * math.pi * i / nb - 1.4), pc[1] + pr * math.sin(2 * math.pi * i / nb - 1.4)) for i in range(nb)]
    br = 2 * pr * math.sin(math.pi / nb) * 0.62
    pom = f'M{f(P[0][0])},{f(P[0][1])} ' + ' '.join(f'A{f(br)},{f(br)} 0 0 1 {f(P[(i + 1) % nb][0])},{f(P[(i + 1) % nb][1])}' for i in range(nb)) + ' Z'
    g += path(pom, filled(G['pom'], INK, LWH * 0.7))
    g += path(f'M{cx + 2},{by - 40} Q{cx + 12},{by - 42} {cx + 13},{by - 52}', stroke(G['pomSh'], 2.8))
    g += path(f'M{cx - 8},{by - 56} q4,-4 9,-3', stroke('#FFFFFF', 3) + ' opacity="0.95"')
    g += '</g>'
    return g


def head_parts(face, uid, cheek=1.0, brows='', mouth_kind='smile'):
    defs = f'<clipPath id="{uid}s"><path d="{SKULL_D}"/></clipPath>'
    # neck (behind the head) down into the scarf
    g = path('M66,146 C64,164 64,178 68,186 L126,186 C130,178 132,164 130,146 Z', filled(G['fur'], INK, LWH * 0.8))
    g += path(SKULL_D, filled(G['fur'], INK, LWH))
    g += f'<g clip-path="url(#{uid}s)">'
    g += path('M14,134 C40,166 120,180 176,130 L176,176 L14,176 Z', f'fill="{G["furSh"]}" opacity="0.85"')
    g += ell(96, 72, 66, 12, f'fill="{G["furSh"]}" opacity="0.7"')            # the beanie's soft shadow
    # apricot forehead patch peeking under the beanie (soft, not an answer orange)
    g += path('M62,62 Q74,82 90,72 Q96,86 104,72 Q118,82 128,62 Z', f'fill="{G["apri"]}" opacity="0.9"')
    g += '</g>'
    # white muzzle puffs + nose
    nx, ny = NOSE
    g += ell(nx - 10, ny + 8, 13, 10, f'fill="{G["bib"]}"') + ell(nx + 10, ny + 8, 13, 10, f'fill="{G["bib"]}"')
    g += cheeks(cheek)
    g += whiskers()
    g += path(f'M{nx - 7},{ny - 4} Q{nx},{ny - 7} {nx + 7},{ny - 4} Q{nx + 6},{ny + 3} {nx},{ny + 5} Q{nx - 6},{ny + 3} {nx - 7},{ny - 4} Z',
              filled(G['nose'], INK, 2.8))
    g += ell(nx - 2, ny - 3, 2.6, 1.4, 'fill="#FFFFFF" opacity="0.9"')
    g += brows
    g += face
    g += mouth(mouth_kind)
    g += scarf_wrap()
    g += beanie(uid)
    return defs, g


HEAD_POSES = {   # face, cheek, brows, mouth
    'idle':  (eye_open(EYE_N) + eye_open(EYE_F), 1.0, '', 'smile'),
    'blink': (eye_closed(EYE_N, 'blink') + eye_closed(EYE_F, 'blink'), 1.0, '', 'smile'),
    'talk':  (eye_open(EYE_N) + eye_open(EYE_F), 1.0, '', 'talk'),
    'happy': (eye_open(EYE_N, (1.5, -1), 1.08) + eye_open(EYE_F, (1.5, -1), 1.08), 1.2, '', 'big'),
    'cheer': (eye_closed(EYE_N, 'happy') + eye_closed(EYE_F, 'happy'), 1.3, '', 'cheer'),
    'think': (eye_open(EYE_N, (3.5, -5)) + eye_open(EYE_F, (3.5, -5)), 1.0, brow(EYE_F, 1, 2.5), 'hmm'),
    'oops':  (eye_open(EYE_N, (0.5, 0), 1.08) + eye_open(EYE_F, (0.5, 0), 1.08), 1.0,
              brow(EYE_N, 1, 3) + brow(EYE_F, 2, -3), 'o'),
}


def gen_head():
    for name, (face, ck, br, mk) in HEAD_POSES.items():
        d, g = head_parts(face, 'h' + name[:2], ck, br, mk)
        write(f'characters/toto_head_{name}.svg', svg(192, 192, g, d))


# ======================================================================= ARM (python port of toto_art.js)
def arm_svg(sx, sy, ang, ln, s):
    dx, dy = math.cos(ang), math.sin(ang)
    nx, ny = -dy, dx
    if ny < -0.3:
        nx, ny = -nx, -ny
    up = max(0.0, min(1.0, (-dy - 0.45) / 0.5))
    bend = 0.14 * ln * (1 + 1.3 * up)
    ex, ey = sx + dx * ln * 0.5 + nx * bend * 2, sy + dy * ln * 0.5 + ny * bend * 2
    hx, hy = sx + dx * ln, sy + dy * ln
    return arm([(sx, sy), (ex, ey), (hx, hy)], 21 * s, 17 * s, 3 * s, 11 * s, lw=LW * s)


# ======================================================================= KNITTED SCARF ROPE
def rope_svg(d, w=7):
    g = path(d, stroke(G['ropeDk'], w + 4)) + path(d, stroke(G['rope'], w))
    g += path(d, stroke(G['ropeStripe'], w * 0.9, cap='butt') + f' stroke-dasharray="{f(w * 0.6)} {f(w * 1.9)}"')
    g += path(d, stroke(G['ropeHi'], w * 0.25) + f' stroke-dasharray="{f(w * 0.5)} {f(w * 0.9)}" opacity="0.9"')
    return g


# ======================================================================= TITLE (0 0 320 480)
def head_group(face, uid, cx, cy, scale, rot_=0.0, cheek=1.0, brows='', mk='smile'):
    d, g = head_parts(face, uid, cheek, brows, mk)
    return d, (f'<g transform="translate({f(cx)},{f(cy)}) rotate({f(rot_)}) scale({f(scale)}) '
               f'translate({-JOINT[0]},{-JOINT[1]})">{g}</g>')


def title_tail(x, y, s):
    """Static fluffy striped tail for the title sprite (same look as TotoArt.drawTail)."""
    d = f'M{f(x)},{f(y)} C{f(x - 30 * s)},{f(y + 16 * s)} {f(x - 54 * s)},{f(y + 8 * s)} {f(x - 52 * s)},{f(y - 22 * s)}'
    g = path(d, stroke(INK, 26 * s)) + path(d, stroke(G['fur'], 16 * s))
    g += path(d, stroke(G['apri'], 16 * s, cap='butt') + f' stroke-dasharray="{f(9 * s)} {f(13 * s)}" stroke-dashoffset="-{f(22 * s)}"')
    g += circ(x - 52 * s, y - 22 * s, 8 * s, f'fill="{G["apri"]}"')
    return g


def gen_title():
    s = 1.1
    ox, oy = 150 - 128 * s, 262 - 118 * s
    W = lambda bx, by: (ox + bx * s, oy + by * s)
    defs, body = body_parts('title', 'tt')
    hd, head = head_group(eye_open(EYE_N, (1.5, -1), 1.08) + eye_open(EYE_F, (1.5, -1), 1.08),
                          'th', 150, 262, HK * s, -4, 1.2, '', 'big')
    grip = W(44, 30)
    g = rope_svg(f'M38,14 Q{f(grip[0] - 18)},{f(grip[1] * 0.5)} {f(grip[0])},{f(grip[1])}', 7)
    tx, ty = W(84, 214)
    g += title_tail(tx, ty, s)
    # scarf ends fluttering behind
    kx, ky = W(*SCARF)
    sd = (f'M{f(kx)},{f(ky)} C{f(kx - 30)},{f(ky + 10)} {f(kx - 50)},{f(ky - 6)} {f(kx - 78)},{f(ky + 6)} '
          f'L{f(kx - 74)},{f(ky + 26)} C{f(kx - 50)},{f(ky + 14)} {f(kx - 28)},{f(ky + 30)} {f(kx)},{f(ky + 16)} Z')
    g += path(sd, filled(G['rope'], INK, 4))
    g += path(f'M{f(kx - 34)},{f(ky + 6)} L{f(kx - 34)},{f(ky + 24)} M{f(kx - 54)},{f(ky + 2)} L{f(kx - 54)},{f(ky + 20)}', stroke(G['ropeStripe'], 4.4))
    for i in range(4):
        fx = kx - 78 + i * 1 + 0.5
        g += path(f'M{f(fx + i * 0.6)},{f(ky + 7 + i * 5.2)} l-8,-1', stroke(G['ropeDk'], 3))
    g += f'<g transform="translate({f(ox)},{f(oy)}) scale({f(s)})">{body}</g>'
    g += rope_svg(f'M{f(grip[0])},{f(grip[1])} Q{f(grip[0] + 8)},{f(grip[1] + 36)} {f(grip[0] - 2)},{f(grip[1] + 66)}', 6)
    g += circ(grip[0] - 2, grip[1] + 70, 7, filled(G['rib'], INK, 3))     # a little tassel at the rope end
    g += head
    g += arm([W(106, 146), W(22, 96), grip], 21 * s, 17 * s, 3 * s, 11 * s, lw=LW * s)
    wrap = f'M{f(grip[0] - 10)},{f(grip[1] - 6)} Q{f(grip[0])},{f(grip[1] + 2)} {f(grip[0] + 10)},{f(grip[1] - 5)}'
    g += path(wrap, stroke(G['ropeDk'], 7)) + path(wrap, stroke(G['rope'], 3.6))
    # far front leg waving
    sh = W(152, 136)
    ang = -0.62
    L = 80 * s
    hx, hy = sh[0] + math.cos(ang) * L, sh[1] + math.sin(ang) * L
    g += arm_svg(sh[0], sh[1], ang, L, s)
    g += path(f'M{f(hx + 18)},{f(hy - 10)} q8,6 4,16 M{f(hx + 26)},{f(hy - 20)} q12,10 6,26',
              stroke('#FFFFFF', 3.4) + ' opacity="0.9"')
    g += snowflake(252, 120, 11, '#FFFFFF', 3) + snowflake(272, 330, 8, '#FFFFFF', 2.6)
    g += sparkle(hx - 18, hy - 30, 8, G['gold']) + sparkle(hx + 32, hy + 30, 6, G['hi'])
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
    """A big glossy dark eye (seal / hare / puffin)."""
    g = ell(cx, cy, rx, ry, f'fill="{G["eye"]}"')
    g += ell(cx - rx * 0.3, cy - ry * 0.32, rx * 0.4, ry * 0.32, 'fill="#FFFFFF"')
    if extra_hi:
        g += circ(cx + rx * 0.32, cy + ry * 0.34, rx * 0.17, 'fill="#FFFFFF" opacity="0.9"')
    return g


# ---------------------------------------------------------------- snow goose (ptero)
SG = {'body': '#FBFCFD', 'bodySh': '#DDE5EC', 'bodyHi': '#FFFFFF', 'tip': '#C9D3DC', 'tipSh': '#AEBBC7',
      'beak': '#F2A65A', 'beakSh': '#D98C46', 'beakHi': '#F8C894', 'feet': '#F2A65A', 'feetSh': '#D98C46'}


def wing(side, tip_y, up):
    """One broad rounded wing (side +1 right, −1 left): smooth white body + rounded grey-tipped primaries behind it."""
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
        fd.append(tuft_d(bx, by, a, (22 if up else 26) - i * 1.5, 17))
    return body, fd, P


def snow_goose(up):
    tip_y = 34 if up else 118
    fx, fy = PTERO_FEET
    g = ''
    # short rounded tail behind the feet
    tail = 'M108,118 C104,134 104,146 110,152 Q120,158 128,152 Q136,158 146,152 C152,146 152,134 148,118 Z'
    g += path(tail, filled(SG['bodySh'], DL, 3.4))
    g += path('M114,146 Q120,150 126,146 M130,146 Q136,150 142,146', stroke(SG['tipSh'], 2.4))
    # wings: grey-tipped primaries, then the white wing
    for side in (-1, 1):
        body, fd, P = wing(side, tip_y, up)
        g += union(fd, SG['tip'], DL, 3.4)
        for d in fd[:3]:
            g += path(d, f'fill="{SG["tipSh"]}" opacity="0.35"')
        g += path(body, filled(SG['body'], DL, 4))
        a0, a1, a2 = P(0.2, 8), P(0.55, 4), P(0.85, 4)
        g += path(f'M{f(a0[0])},{f(a0[1])} Q{f(a1[0])},{f(a1[1] - 4)} {f(a2[0])},{f(a2[1])}', stroke('#FFFFFF', 5) + ' opacity="0.9"')
        for t in (0.42, 0.58, 0.72, 0.86):   # soft covert-feather scallops
            q0, q1 = P(t, 16), P(t - 0.05, 27)
            g += path(f'M{f(q0[0])},{f(q0[1])} Q{f((q0[0] + q1[0]) / 2 + side * 3)},{f((q0[1] + q1[1]) / 2)} {f(q1[0])},{f(q1[1])}',
                      stroke(SG['bodySh'], 3))
    # short thick neck (behind the body, so no seam shows)
    g += path('M114,84 C112,66 118,54 126,46 L146,50 C142,60 142,72 144,84 Z', filled(SG['body'], DL, 4))
    g += path('M120,76 C119,66 122,58 128,54', stroke(SG['bodySh'], 3))
    # plump body
    body = ell_d(128, 100, 34, 36)
    g += path(body, filled(SG['body'], DL, 4))
    cid = f'sg{"u" if up else "d"}'
    g += f'<clipPath id="{cid}"><path d="{body}"/></clipPath><g clip-path="url(#{cid})">'
    g += path('M92,100 C100,130 140,140 166,104 L166,140 L92,140 Z', f'fill="{SG["bodySh"]}"')
    for (y, w) in ((104, 12), (116, 16), (126, 12)):
        g += path(f'M{128 - w},{y} q{w / 2},4 {w},0 q{w / 2},4 {w},0', stroke(SG['bodySh'], 2.4))
    g += ell(116, 76, 10, 6, 'fill="#FFFFFF" opacity="0.9"')
    g += '</g>'
    g += path(body, f'fill="none" stroke="{DL}" stroke-width="4"')
    # knitted scarf rope stub straight down to the anchor (renderer's rope continues from FEET ANCHOR)
    g += path(f'M{fx},140 L{fx},{fy}', stroke(G['ropeDk'], 11)) + path(f'M{fx},146 L{fx},{fy}', stroke(G['rope'], 6.5))
    g += path(f'M{fx},140 L{fx},146', stroke(G['rope'], 6.5))
    g += path(f'M{fx},150 L{fx},153', stroke(G['ropeStripe'], 6, cap='butt'))
    g += path(f'M{fx},156 L{fx},{fy}', stroke(G['rope'], 6.5))
    # orange-peach webbed feet curled round the rope
    for dx in (-7, 7):
        g += path(f'M{fx + dx},126 L{fx + dx * 0.6},140', stroke(DL, 7.5)) + path(f'M{fx + dx},126 L{fx + dx * 0.6},140', stroke(SG['feet'], 3.6))
        g += path(f'M{f(fx + dx * 0.6 - 7)},{140} Q{f(fx + dx * 0.6)},{150} {f(fx + dx * 0.6 + 7)},{140} Z', filled(SG['feet'], DL, 2.6))
    # round head + friendly beak (the neck is drawn behind the body)
    g += circ(134, 44, 22, filled(SG['body'], DL, 4))
    g += ell(126, 36, 8, 5, 'fill="#FFFFFF"')
    upper = 'M150,36 C160,35 170,41 174,50 C166,52 158,52 150,50 Z'
    lower = 'M150,50 C158,52 166,52 173,51 C166,58 156,58 150,55 Z'
    g += path(lower, filled(SG['beakSh'], DL, 3.2))
    g += path(upper, filled(SG['beak'], DL, 3.4))
    g += path('M153,40 C160,39 166,42 169,46', stroke(SG['beakHi'], 2.6) + ' opacity="0.95"')
    g += circ(165, 42, 1.5, f'fill="{DL}"')       # a little smile line
    g += toon_eye(138, 38, 8, (0.6, 0.1), lw=2.8)
    g += path('M131,28 Q137,25 144,27', stroke(DL, 2.6))
    g += ell(128, 52, 6, 3.6, f'fill="{G["cheek"]}" opacity="0.9"')
    if up:
        for (x, y) in ((30, 116), (226, 118)):
            g += sparkle(x, y, 6, '#FFFFFF')
    return g


def gen_ptero():
    note = (f'<!-- big friendly snow goose holding a knitted scarf rope in its feet (Toto\'s Snow Globes, artist A). '
            f'viewBox 256x192. FEET ANCHOR = ({PTERO_FEET[0]},{PTERO_FEET[1]}) px: the knitted scarf rope stub ends here, '
            f'hanging straight down; the renderer\'s rope continues from this point. ptero.svg = wings down, '
            f'ptero_flap.svg = wings up. -->')
    for name, up in (('ptero', False), ('ptero_flap', True)):
        s = svg(256, 192, snow_goose(up))
        write(f'characters/{name}.svg', note + '\n' + s)


# ---------------------------------------------------------------- baby seal in an ice hole (ptero_baby)
SL = {'body': '#E6E2DA', 'bodySh': '#CFC9BE', 'bodyHi': '#F6F4EF', 'muzzle': '#F6F4EF', 'flip': '#D6D0C5',
      'water': '#5F93B0', 'waterHi': '#8FB9CF', 'rim': '#FBFDFF', 'rimSh': '#CFE6F2', 'rimDk': '#A9CDE0'}


def baby_seal(clap):
    g = ''
    # the round ice hole: back half of the snowy rim, the water
    g += ell(64, 106, 58, 18, filled(SL['rim'], DL, 3))
    g += ell(64, 106, 46, 12, f'fill="{SL["water"]}"')
    g += path('M24,106 Q64,94 104,106', stroke(SL['waterHi'], 2.4) + ' opacity="0.9"')
    # the seal: round body rising out of the water + big round head
    bd = 'M30,108 C28,84 40,70 64,70 C88,70 100,84 98,108 Z'
    g += path(bd, filled(SL['body'], DL, 3.4))
    g += path('M36,104 C36,90 44,82 52,80', stroke(SL['bodyHi'], 3.4))
    g += path('M88,104 C90,92 86,84 80,80', stroke(SL['bodySh'], 3))
    head = ell_d(64, 54, 32, 28)
    g += path(head, filled(SL['body'], DL, 3.4))
    cid = 'slc' if clap else 'sln'
    g += f'<clipPath id="{cid}"><path d="{head}"/></clipPath><g clip-path="url(#{cid})">'
    g += ell(70, 80, 34, 10, f'fill="{SL["bodySh"]}" opacity="0.8"')
    g += ell(54, 36, 14, 6, f'fill="{SL["bodyHi"]}"')
    g += '</g>'
    # big dark eyes, muzzle, nose, whiskers
    look = (0.0, -0.1) if clap else (0.4, 0.0)
    if clap:   # happy closed eyes while clapping
        g += path('M42,54 Q50,45 58,54 M70,54 Q78,45 86,54', stroke(DL, 3.6))
    else:
        g += dark_eye(50 + look[0] * 2, 52, 8, 9.5) + dark_eye(78 + look[0] * 2, 52, 8, 9.5)
    g += ell(57, 66, 9, 6.5, f'fill="{SL["muzzle"]}"') + ell(71, 66, 9, 6.5, f'fill="{SL["muzzle"]}"')
    for x in (52, 56, 60, 68, 72, 76):
        g += circ(x, 66 + (1 if x in (56, 72) else -1), 0.9, f'fill="{DL}" opacity="0.6"')
    g += path('M60,60 Q64,58 68,60 Q66,64 64,64 Q62,64 60,60 Z', filled(G['eye'], DL, 1.6))
    if clap:
        g += path('M58,70 Q64,80 70,70 Z', filled(G['mouth'], DL, 2.2))
        g += ell(64, 75, 3, 1.6, f'fill="{G["tongue"]}"')
    else:
        g += path('M58,70 Q61,73 64,70 Q67,73 70,70', stroke(DL, 2.2))
    for (x0, y0, x1, y1) in ((48, 64, 24, 58), (48, 68, 24, 70), (80, 64, 104, 58), (80, 68, 104, 70)):
        g += path(f'M{x0},{y0} L{x1},{y1}', stroke(DL, 1.6) + ' opacity="0.65"')
    g += ell(40, 64, 6, 3.6, f'fill="{G["cheek"]}" opacity="0.9"') + ell(88, 64, 6, 3.6, f'fill="{G["cheek"]}" opacity="0.9"')
    # flippers
    if clap:
        # both flippers up in front of the chest, tips touching = clap!
        g += path('M34,102 C32,92 44,84 62,84 C62,92 54,98 44,104 Z', filled(SL['flip'], DL, 3))
        g += path('M94,102 C96,92 84,84 66,84 C66,92 74,98 84,104 Z', filled(SL['flip'], DL, 3))
        for (x0, y0, x1, y1) in ((30, 72, 22, 66), (32, 82, 22, 82), (98, 72, 106, 66), (96, 82, 106, 82)):
            g += path(f'M{x0},{y0} L{x1},{y1}', stroke('#FFFFFF', 3) + ' opacity="0.95"')
            g += path(f'M{x0},{y0} L{x1},{y1}', stroke(DL, 1.4) + ' opacity="0.35"')
        g += sparkle(64, 18, 6, G['gold'], f'stroke="{DL}" stroke-width="1.2"')
    else:
        # flippers resting on the ice rim
        g += path('M28,104 C20,100 18,94 24,92 C30,92 36,98 38,104 Z', filled(SL['flip'], DL, 3))
        g += path('M100,104 C108,100 110,94 104,92 C98,92 92,98 90,104 Z', filled(SL['flip'], DL, 3))
    # front half of the snowy rim over the body
    front = 'M6,106 Q8,124 64,124 Q120,124 122,106 Q110,118 64,118 Q18,118 6,106 Z'
    g += path(front, filled(SL['rim'], DL, 3))
    g += path('M14,112 Q64,124 114,112', stroke(SL['rimSh'], 3))
    g += path('M20,110 Q30,114 40,114', stroke('#FFFFFF', 2.4))
    # water ripple + droplets
    g += path('M30,109 q6,-3 12,0 M86,109 q6,-3 12,0', stroke(SL['waterHi'], 2))
    if clap:
        for (x, y, r) in ((20, 84, 3), (108, 86, 2.6), (14, 96, 2)):
            g += circ(x, y, r, filled(SL['waterHi'], DL, 1.2))
    return g


def gen_ptero_baby():
    write('characters/ptero_baby.svg', svg(128, 128, baby_seal(False)))
    write('characters/ptero_baby_flap.svg', svg(128, 128, baby_seal(True)))


# ---------------------------------------------------------------- arctic hare (trike)
HR = {'body': '#FBFCFD', 'bodySh': '#DCE5EC', 'bodyHi': '#FFFFFF', 'tip': '#8E9AA6', 'inner': '#F4C8C6',
      'pad': '#F4A7A6'}


def hare_ear(bx, by, tx, ty, w, far=False):
    col = HR['bodySh'] if far else HR['body']
    ang = math.atan2(ty - by, tx - bx)
    nx, ny = -math.sin(ang), math.cos(ang)
    a = (bx + nx * w / 2, by + ny * w / 2)
    b = (bx - nx * w / 2, by - ny * w / 2)
    m = ((bx + tx) / 2, (by + ty) / 2)
    c1 = (m[0] + nx * w * 0.75, m[1] + ny * w * 0.75)
    c2 = (m[0] - nx * w * 0.75, m[1] - ny * w * 0.75)
    d = f'M{f(a[0])},{f(a[1])} Q{f(c1[0])},{f(c1[1])} {f(tx)},{f(ty)} Q{f(c2[0])},{f(c2[1])} {f(b[0])},{f(b[1])} Z'
    g = path(d, filled(col, DL, 3))
    # grey ear tip
    t0 = (bx + (tx - bx) * 0.72, by + (ty - by) * 0.72)
    g += path(f'M{f(t0[0] + nx * w * 0.42)},{f(t0[1] + ny * w * 0.42)} Q{f(tx + nx * w * 0.2)},{f(ty + ny * w * 0.2)} {f(tx)},{f(ty)} '
              f'Q{f(tx - nx * w * 0.2)},{f(ty - ny * w * 0.2)} {f(t0[0] - nx * w * 0.42)},{f(t0[1] - ny * w * 0.42)} Z',
              f'fill="{HR["tip"]}" stroke="{DL}" stroke-width="2.4" stroke-linejoin="round"')
    if not far:
        i0 = (bx + (tx - bx) * 0.12, by + (ty - by) * 0.12)
        i1 = (bx + (tx - bx) * 0.66, by + (ty - by) * 0.66)
        g += path(f'M{f(i0[0])},{f(i0[1])} L{f(i1[0])},{f(i1[1])}', stroke(HR['inner'], w * 0.32))
    return g


def arctic_hare(hop):
    g = ''
    if not hop:
        bx, by, rot_ = 86, 92, 0
        hx, hy = 138, 70
        ears = ((128, 56, 106, 14, 15, True), (138, 54, 124, 10, 16, False))
    else:
        bx, by, rot_ = 92, 76, -12
        hx, hy = 146, 54
        ears = ((136, 42, 96, 16, 15, True), (146, 40, 108, 8, 16, False))
    # far ear, far legs
    g += hare_ear(*ears[0])
    if not hop:
        g += ell(128, 118, 8, 5, filled(HR['bodySh'], DL, 2.6))                        # far front paw
    else:
        g += path('M64,88 L22,104', stroke(DL, 15)) + path('M64,88 L22,104', stroke(HR['bodySh'], 8))   # far hind leg stretched
        g += ell(20, 104, 12, 6, filled(HR['bodySh'], DL, 2.6) + f' {rot(20, 20, 104)}')
        g += path('M130,74 L166,96', stroke(DL, 15)) + path('M130,74 L166,96', stroke(HR['bodySh'], 9))   # far front leg forward
        g += ell(168, 97, 7, 5, filled(HR['bodySh'], DL, 2.4))
    # fluffy round tail
    tx, ty = (bx - 42, by - 8) if not hop else (bx - 44, by - 2)
    puff = smooth([(tx + 11 * math.cos(math.radians(a)) * (1.0 if i % 2 else 1.16), ty + 11 * math.sin(math.radians(a)) * (1.0 if i % 2 else 1.16))
                   for i, a in enumerate(range(0, 360, 36))])
    g += path(puff, filled(HR['bodyHi'], DL, 3))
    # body
    body = ell_d(bx, by, 44, 28)
    g += f'<g transform="rotate({rot_} {bx} {by})">'
    g += path(body, filled(HR['body'], DL, 3.4))
    cid = f'hr{"h" if hop else "n"}'
    g += f'<clipPath id="{cid}"><path d="{body}"/></clipPath><g clip-path="url(#{cid})">'
    g += ell(bx + 4, by + 22, 44, 10, f'fill="{HR["bodySh"]}"')
    g += ell(bx - 8, by - 16, 26, 6, f'fill="{HR["bodyHi"]}"')
    g += '</g>'
    # big hind thigh
    if not hop:
        g += ell(bx - 18, by + 6, 22, 18, filled(HR['body'], DL, 3))
        g += path(f'M{bx - 30},{by - 2} Q{bx - 20},{by - 10} {bx - 8},{by - 6}', stroke(HR['bodySh'], 2.6))
    g += '</g>'
    if not hop:
        g += ell(bx - 4, 118, 26, 6.5, filled(HR['body'], DL, 3))        # long hind foot on the ground
        g += path(f'M{bx + 14},116 l4,4 M{bx + 8},116 l4,4', stroke(DL, 1.8))
        g += path('M134,86 L140,114', stroke(DL, 15)) + path('M134,86 L140,114', stroke(HR['body'], 9))
        g += ell(142, 118, 9, 5.5, filled(HR['body'], DL, 2.6))
    else:
        g += path('M80,90 L36,116', stroke(DL, 16)) + path('M80,90 L36,116', stroke(HR['body'], 9))   # near hind leg stretched back
        g += ell(32, 117, 14, 6.5, filled(HR['body'], DL, 2.8) + f' {rot(24, 32, 117)}')
        g += ell(28, 120, 4, 2.4, f'fill="{HR["pad"]}" {rot(24, 28, 120)}')
        g += path('M134,78 L174,90', stroke(DL, 15)) + path('M134,78 L174,90', stroke(HR['body'], 9))   # near front leg reaching
        g += ell(176, 90, 8, 5.5, filled(HR['body'], DL, 2.6))
    # head
    head = ell_d(hx, hy, 23, 20)
    g += path(head, filled(HR['body'], DL, 3.4))
    g += ell(hx + 8, hy + 10, 12, 7, f'fill="{HR["bodyHi"]}"')
    g += ell(hx - 4, hy + 12, 14, 5, f'fill="{HR["bodySh"]}" opacity="0.7"')
    g += hare_ear(*ears[1])
    g += dark_eye(hx + 4, hy - 3, 6.2, 7.4)
    g += path(f'M{hx + 18},{hy + 4} Q{hx + 21},{hy + 2} {hx + 23},{hy + 5} Q{hx + 21},{hy + 8} {hx + 18},{hy + 4} Z', filled(HR['pad'], DL, 1.6))
    g += path(f'M{hx + 20},{hy + 8} Q{hx + 18},{hy + 13} {hx + 14},{hy + 12}', stroke(DL, 2.2))
    g += ell(hx - 4, hy + 8, 5, 3, f'fill="{G["cheek"]}"')
    for (x1, y1) in ((hx + 36, hy - 2), (hx + 36, hy + 8)):
        g += path(f'M{hx + 22},{hy + 6} L{x1},{y1}', stroke(DL, 1.4) + ' opacity="0.6"')
    if hop:
        for (x, y) in ((60, 124), (76, 126), (46, 126)):
            g += path(f'M{x},{y} l-8,-3', stroke('#FFFFFF', 2.6) + ' opacity="0.95"')
            g += path(f'M{x},{y} l-8,-3', stroke(DL, 1) + ' opacity="0.3"')
    return g


def gen_trike():
    write('characters/trike.svg', svg(192, 128, arctic_hare(False)))
    write('characters/trike_hop.svg', svg(192, 128, arctic_hare(True)))


# ---------------------------------------------------------------- puffin (dragonfly)
PF = {'back': '#3A4656', 'backHi': '#556378', 'face': '#FBFCFD', 'faceSh': '#DCE5EC', 'belly': '#FBFCFD',
      'beak': '#F2A65A', 'beakTip': '#E8875E', 'beakBase': '#8E9AA6', 'feet': '#F2A65A', 'wing': '#4A586C',
      'eyeMk': '#8E9AA6'}


def puffin():
    g = ''
    # back wing blur
    g += ell(54, 34, 30, 12, f'fill="{PF["wing"]}" fill-opacity="0.35" stroke="{DL}" stroke-width="2" stroke-opacity="0.35" {rot(-30, 54, 34)}')
    # feet tucked back
    g += path('M36,88 L22,94 L26,98 L38,94 Z', filled(PF['feet'], DL, 2.4))
    g += path('M42,92 L30,102 L35,104 L46,96 Z', filled(PF['feet'], DL, 2.4))
    # short tail
    g += path('M36,76 L18,80 L22,86 L38,86 Z', filled(PF['back'], DL, 2.8))
    # round body: dark back, white belly
    body = 'M32,80 C30,58 48,42 72,44 C92,46 100,62 96,78 C90,96 52,102 32,80 Z'
    g += path(body, filled(PF['back'], DL, 3.4))
    g += '<clipPath id="pfb"><path d="' + body + '"/></clipPath><g clip-path="url(#pfb)">'
    g += ell(66, 90, 30, 16, f'fill="{PF["belly"]}"')
    g += ell(66, 96, 28, 8, f'fill="{PF["faceSh"]}"')
    g += ell(52, 56, 14, 5, f'fill="{PF["backHi"]}" opacity="0.9" {rot(-30, 52, 56)}')
    g += '</g>'
    # head: dark cap, white face disc
    g += circ(84, 50, 18, filled(PF['back'], DL, 3.2))
    g += path('M76,46 C80,38 92,36 98,44 C102,52 100,62 92,66 C82,68 74,60 76,46 Z', f'fill="{PF["face"]}"')
    g += path('M80,62 Q88,66 94,62', stroke(PF['faceSh'], 2.2))
    # chunky triangle beak, banded
    g += path('M98,44 C108,42 118,48 120,56 C114,60 104,62 98,60 Z', filled(PF['beak'], DL, 2.8))
    g += path('M110,46 C116,49 119,53 120,56 C116,58 112,59 109,59 Z', f'fill="{PF["beakTip"]}"')
    g += path('M104,45 L104,60', stroke(G['gold'], 2) + ' opacity="0.9"')
    g += path('M98,44 L98,60', stroke(PF['beakBase'], 3.4))
    g += path('M98,44 C108,42 118,48 120,56 C114,60 104,62 98,60 Z', f'fill="none" stroke="{DL}" stroke-width="2.8" stroke-linejoin="round"')
    g += path('M100,53 L118,55', stroke(DL, 1.6) + ' opacity="0.7"')
    # eye with its little grey eye-mark
    g += path('M84,46 L80,42 M90,47 L95,44', stroke(PF['eyeMk'], 1.8))
    g += dark_eye(88, 48, 3.8, 4.4)
    g += ell(86, 58, 3.6, 2.2, f'fill="{G["cheek"]}"')
    # front wing blur + motion lines
    g += ell(48, 44, 32, 13, f'fill="{PF["wing"]}" fill-opacity="0.62" stroke="{DL}" stroke-width="2.4" stroke-opacity="0.7" {rot(-40, 48, 44)}')
    g += ell(44, 50, 26, 9, f'fill="{PF["backHi"]}" fill-opacity="0.35" {rot(-14, 44, 50)}')
    for (x0, y0, x1, y1) in ((22, 20, 14, 32), (32, 12, 24, 22), (12, 44, 6, 54)):
        g += path(f'M{x0},{y0} L{x1},{y1}', stroke('#FFFFFF', 2.8) + ' opacity="0.95"')
        g += path(f'M{x0},{y0} L{x1},{y1}', stroke(DL, 1) + ' opacity="0.3"')
    g += sparkle(110, 24, 5, '#FFFFFF', f'stroke="{DL}" stroke-width="0.8" stroke-opacity="0.4"')
    return g


def gen_dragonfly():
    write('characters/dragonfly.svg', svg(128, 128, puffin()))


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
    g = path(d, filled('#EEF5FA', '#9DB4C6', 3.6))
    g += path(rounded_star(32, 34, 17, 8, 0.3), 'fill="none" stroke="#CFE0EC" stroke-width="2.4" stroke-linejoin="round" stroke-dasharray="3 3"')
    write('ui/star_empty.svg', svg(64, 64, g))


# ======================================================================= ICON (0 0 512 512)
def icon_globe(cx, cy, R):
    """A snow globe: clear glass dome (soft blue inside, a little snowy pine + flakes, drift), honey-wood base with a
    cream knitted band."""
    g = ''
    by = cy + R * 0.78
    # base
    base = (f'M{f(cx - R * 0.98)},{f(by)} L{f(cx + R * 0.98)},{f(by)} Q{f(cx + R * 1.04)},{f(by + R * 0.5)} {f(cx + R * 0.86)},{f(by + R * 0.56)} '
            f'L{f(cx - R * 0.86)},{f(by + R * 0.56)} Q{f(cx - R * 1.04)},{f(by + R * 0.5)} {f(cx - R * 0.98)},{f(by)} Z')
    g += path(base, filled('#C9925E', INK, 8))
    g += path(f'M{f(cx + R * 0.4)},{f(by + R * 0.06)} L{f(cx + R * 0.94)},{f(by + R * 0.06)} L{f(cx + R * 0.86)},{f(by + R * 0.5)} L{f(cx + R * 0.3)},{f(by + R * 0.5)} Z',
              'fill="#A8744A" opacity="0.7"')
    band_y = by + R * 0.2
    g += f'<rect x="{f(cx - R * 0.96)}" y="{f(band_y)}" width="{f(R * 1.92)}" height="{f(R * 0.18)}" rx="{f(R * 0.06)}" {filled("#F4E9D6", INK, 5)}/>'
    for i in range(12):
        x = cx - R * 0.86 + i * R * 0.156
        g += path(f'M{f(x)},{f(band_y + R * 0.05)} l{f(R * 0.04)},{f(R * 0.06)} l{f(R * 0.04)},{f(-R * 0.06)}', stroke('#DCCDB4', 3))
    g += path(f'M{f(cx - R * 0.8)},{f(by + R * 0.08)} L{f(cx - R * 0.2)},{f(by + R * 0.08)}', stroke('#E2B47E', 5))
    # dome
    defs = (f'<radialGradient id="igl" cx="0.45" cy="0.38" r="0.7"><stop offset="0" stop-color="#F4FAFE"/>'
            f'<stop offset="1" stop-color="#DCEBF5"/></radialGradient>'
            f'<clipPath id="igc"><circle cx="{f(cx)}" cy="{f(cy)}" r="{f(R)}"/></clipPath>')
    g += circ(cx, cy, R, f'fill="url(#igl)"')
    g += '<g clip-path="url(#igc)">'
    # little snowy pine inside
    px, py = cx + R * 0.05, cy + R * 0.55
    for i, (w, y0) in enumerate(((0.42, 0.0), (0.33, -0.26), (0.23, -0.5))):
        d = (f'M{f(px - R * w)},{f(py + y0 * R)} L{f(px)},{f(py + (y0 - 0.38) * R)} L{f(px + R * w)},{f(py + y0 * R)} Z')
        g += path(d, filled('#6FA89A', INK, 6))
        g += path(f'M{f(px - R * w * 0.8)},{f(py + y0 * R - 2)} Q{f(px)},{f(py + (y0 - 0.1) * R)} {f(px + R * w * 0.8)},{f(py + y0 * R - 2)}', stroke('#FFFFFF', 7))
    g += circ(px, py + (-0.5 - 0.4) * R, R * 0.06, filled('#FFE08A', INK, 4))
    # snow drift at the bottom
    g += path(f'M{f(cx - R)},{f(cy + R * 0.62)} Q{f(cx - R * 0.4)},{f(cy + R * 0.44)} {f(cx)},{f(cy + R * 0.6)} '
              f'Q{f(cx + R * 0.5)},{f(cy + R * 0.48)} {f(cx + R)},{f(cy + R * 0.6)} L{f(cx + R)},{f(cy + R)} L{f(cx - R)},{f(cy + R)} Z',
              'fill="#FFFFFF"')
    g += path(f'M{f(cx - R * 0.7)},{f(cy + R * 0.7)} Q{f(cx - R * 0.3)},{f(cy + R * 0.64)} {f(cx)},{f(cy + R * 0.72)}', stroke('#DCE9F2', 6))
    # flakes inside
    for (dx, dy, r) in ((-0.55, -0.4, 0.07), (-0.2, -0.65, 0.05), (0.5, -0.5, 0.06), (0.62, 0.05, 0.05), (-0.62, 0.1, 0.05),
                        (0.3, -0.1, 0.035), (-0.35, -0.12, 0.04)):
        g += snowflake(cx + dx * R, cy + dy * R, r * R, '#FFFFFF', 5)
        g += circ(cx + dx * R, cy + dy * R, r * R * 0.3, 'fill="#A9CDE0"')
    g += '</g>'
    g += circ(cx, cy, R, f'fill="none" stroke="{INK}" stroke-width="8"')
    # glass shine
    g += path(f'M{f(cx - R * 0.72)},{f(cy - R * 0.2)} A{f(R * 0.78)},{f(R * 0.78)} 0 0 1 {f(cx - R * 0.2)},{f(cy - R * 0.74)}',
              stroke('#FFFFFF', 14) + ' opacity="0.95"')
    g += circ(cx + R * 0.52, cy - R * 0.55, R * 0.06, 'fill="#FFFFFF" opacity="0.95"')
    return defs, g


def gen_icon():
    defs = ('<linearGradient id="ib" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9FD4F2"/>'
            '<stop offset="0.6" stop-color="#CBEAF8"/><stop offset="1" stop-color="#E4F4FB"/></linearGradient>'
            '<radialGradient id="ig" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#FFF4E2" stop-opacity="0.85"/>'
            '<stop offset="1" stop-color="#FFF4E2" stop-opacity="0"/></radialGradient>')
    g = '<rect x="0" y="0" width="512" height="512" fill="url(#ib)"/>'
    # soft far ice hills
    g += path('M0,330 C70,280 130,300 190,270 C250,240 300,290 360,262 C420,236 470,260 512,250 L512,512 L0,512 Z', 'fill="#CFE6F2"')
    g += path('M0,370 C90,340 170,360 260,345 C350,330 430,350 512,336 L512,512 L0,512 Z', 'fill="#DCE9F2"')
    # snow field
    g += path('M0,430 C110,410 250,420 340,428 C420,434 470,424 512,420 L512,512 L0,512 Z', filled('#FBFDFF', INK, 7))
    g += path('M24,470 q18,-8 36,0 M410,476 q20,-8 40,0', stroke('#DCE9F2', 6))
    # the snow globe (right)
    g += circ(368, 250, 170, 'fill="url(#ig)"')
    gd, gg = icon_globe(368, 246, 112)
    defs += gd
    g += gg
    # falling snow
    for (x, y, r) in ((60, 70, 10), (180, 40, 7), (250, 120, 9), (470, 70, 8), (40, 220, 7), (140, 170, 6), (488, 400, 6)):
        g += snowflake(x, y, r, '#FFFFFF', 3.4)
    # Toto peeking up from the bottom-left, big and happy
    hd, head = head_group(eye_open(EYE_N, (3, -1), 1.1) + eye_open(EYE_F, (3, -1), 1.1),
                          'ic', 170, 534, 1.86, -6, 1.25, '', 'big')
    defs += hd
    g += head
    g += arm([(240, 540), (272, 520), (300, 496)], 36, 30, 4, 19, lw=7)    # a paw on the snow
    g += sparkle(470, 150, 16, '#FFFFFF') + sparkle(250, 200, 10, '#FFF4E2')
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
