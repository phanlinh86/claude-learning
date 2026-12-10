#!/usr/bin/env python3
"""Character / UI art generator for Popo's Star Pods (character artist A). 100 % original art.

Writes (relative to game/assets/default/):
  characters/popo_body_{sit,hop,hang}.svg   0 0 256 256
        Popo the baby elephant astronaut (white suit, mint collar + star badge, grey elephant feet), 3/4 view facing
        RIGHT, no head, no right arm, no tail (code draws the sleeve arm + the little tufted tail).
        The torso path is byte-identical in every frame (head / arm / tail anchors never jump).
        sit/hop: feet-seat (128,244), neck socket (128,118), shoulder (152,136), tail root (84,220).
        hang: hand point (128,18) (both hands on the tether), socket (128,118), tail root (84,200).
  characters/popo_head_{idle,blink,talk,happy,cheer,think,oops}.svg   0 0 192 192
        Same skull + big round ears (inside the box) + headband antenna in every mood; short curly trunk (lifted up in
        happy / cheer). Neck joint (96,172) sits just inside the round chin.
        Head box side in game = HEAD_SCALE * body h  (SP.PopoArt.ANCHORS.headScale).
  characters/popo_title.svg   0 0 320 480   Popo hanging from the tether with one hand, waving the other
        (tether end at the top-left (38,14) = where render.js's _hangingBao joins its own tether)
  characters/ptero.svg, ptero_flap.svg       0 0 256 192  little round rocket ship flying right, a hook under its belly:
        FEET ANCHOR (128,158) = where the tether leaves the hook (straight down). flap = flame flicker
  characters/ptero_baby.svg, ptero_baby_flap.svg  0 0 128 128  tiny satellite facing right, landing feet (64,124);
        flap = solar panels tilted + antenna bulb lit
  characters/trike.svg, trike_hop.svg        0 0 192 128  moon bunny facing right, feet on the bottom edge (y 124)
  characters/dragonfly.svg                   0 0 128 128  little comet, head right, sparkly tail left, centred (64,64)
  ui/star.svg, ui/star_empty.svg            0 0 64 64
  icon.svg                                  0 0 512 512   Popo holding a star pod on deep space (full bleed)

Usage: python3 tools/art_popo.py [outDir]
Rules (docs/DESIGN.md §3): flat cartoon, ~4 px deep plum-navy outline #2E2A44 (never black), one-step cel shading,
no <text>/fonts/scripts/external refs, no filters, width/height = viewBox. Deterministic output.
"""
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'game', 'assets', 'default')

# ---------------------------------------------------------------- palette (DESIGN.md §3)
G = {
    'skin': '#B7B4C4', 'skinSh': '#9C98AD', 'skinHi': '#CFCCDA', 'skinLn': '#7D7891', 'belly': '#D9D6E2',
    'earIn': '#F5B7C3', 'earInSh': '#E79AAA', 'nail': '#F6F1E6',
    'suit': '#F4F5FA', 'suitSh': '#D5D8E6', 'hi': '#FFFFFF',
    'mint': '#7FD1C7', 'mintDk': '#4FA79D', 'mintHi': '#B5E8E1',
    'line': '#2E2A44',
    'eye': '#26223A', 'cheek': '#F5A3B5', 'mouth': '#7A3046', 'tongue': '#F2899A',
    'bulb': '#FFF3C4', 'bulbGlow': '#FFE7A0', 'stalk': '#9AA3BC',
    'rope': '#EEF2FA', 'ropeDk': '#6E7898',
}
LW = 4.2                 # outline in body units (viewBox 256)
HEAD_SCALE = 0.52        # head box side / body h
HK = HEAD_SCALE * 256 / 192   # body units per head unit (0.693)
LWH = round(LW / HK, 2)  # head outline in head units so it matches the body outline on screen
FEET, SOCKET, SHOULDER, TAIL = (128, 244), (128, 118), (152, 136), (84, 220)
HAND, HANG_TAIL = (128, 18), (84, 200)
JOINT = (96, 172)
PTERO_FEET = (128, 158)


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


def filled(fill, line, w=LW):
    return f'fill="{fill}" stroke="{line}" stroke-width="{f(w)}" stroke-linejoin="round"'


def poly(pts, close=True):
    return 'M' + ' L'.join(f'{f(x)},{f(y)}' for x, y in pts) + (' Z' if close else '')


def ell_d(cx, cy, rx, ry):
    return (f'M{f(cx - rx)},{f(cy)} A{f(rx)},{f(ry)} 0 1 0 {f(cx + rx)},{f(cy)} '
            f'A{f(rx)},{f(ry)} 0 1 0 {f(cx - rx)},{f(cy)} Z')


def rot(deg, cx, cy):
    return f'transform="rotate({f(deg)} {f(cx)} {f(cy)})"'


def qd(pts):
    if len(pts) == 2:
        return f'M{f(pts[0][0])},{f(pts[0][1])} L{f(pts[1][0])},{f(pts[1][1])}'
    return f'M{f(pts[0][0])},{f(pts[0][1])} Q{f(pts[1][0])},{f(pts[1][1])} {f(pts[2][0])},{f(pts[2][1])}'


def qpt(pts, t):
    if len(pts) == 2:
        return (pts[0][0] + (pts[1][0] - pts[0][0]) * t, pts[0][1] + (pts[1][1] - pts[0][1]) * t)
    a, b, c = pts
    m = 1 - t
    return (m * m * a[0] + 2 * m * t * b[0] + t * t * c[0], m * m * a[1] + 2 * m * t * b[1] + t * t * c[1])


def limb(pts, w, fill, line=G['line'], lw=LW):
    """Chunky round-capped limb through pts (quadratic through the middle point): outline stroke + fill stroke."""
    d = qd(pts)
    return path(d, stroke(line, w + 2 * lw)) + path(d, stroke(fill, w))


def catmull(pts, k=8):
    out = []
    for i in range(len(pts) - 1):
        p0, p1, p2 = pts[max(0, i - 1)], pts[i], pts[i + 1]
        p3 = pts[min(len(pts) - 1, i + 2)]
        for j in range(k):
            t = j / k
            t2, t3 = t * t, t * t * t
            out.append(tuple(0.5 * ((2 * p1[c]) + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 +
                                    (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3) for c in (0, 1)))
    out.append(pts[-1])
    return out


def ribbon(pts, w0, w1):
    """Closed tapered ribbon polygon along pts; returns (d, left, right, widths)."""
    n = len(pts)
    L, R, W = [], [], []
    for i in range(n):
        a = pts[max(0, i - 1)]
        b = pts[min(n - 1, i + 1)]
        tx, ty = b[0] - a[0], b[1] - a[1]
        tl = math.hypot(tx, ty) or 1
        tx, ty = tx / tl, ty / tl
        w = (w0 + (w1 - w0) * (i / (n - 1)) ** 0.9) / 2
        W.append(w)
        L.append((pts[i][0] + ty * w, pts[i][1] - tx * w))
        R.append((pts[i][0] - ty * w, pts[i][1] + tx * w))
    return poly(L + R[::-1]), L, R, W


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


# ======================================================================= suit parts (body units)
def sleeve(pts, w, far=False, lw=LW):
    """White suit sleeve through pts with a mint cuff ring just before the end (the hand is drawn on top)."""
    g = limb(pts, w, G['suitSh'] if far else G['suit'], G['line'], lw)
    c = qpt(pts, 0.86)
    g += circ(c[0], c[1], w * 0.56, filled(G['mintDk'] if far else G['mint'], G['line'], lw * 0.8))
    return g


def hand(x, y, r, ang=0.0, far=False, grip=False, lw=LW, open_=False):
    """Round grey elephant hand at (x, y), radius r, fingers toward ang (deg); a pink palm pad + finger creases."""
    fill = G['skinSh'] if far else G['skin']
    g = ''
    a = math.radians(ang)
    ca, sa = math.cos(a), math.sin(a)
    if open_:   # three little round fingers fanned out (a wave)
        for k in (-0.75, 0, 0.75):
            fa = a + k * 0.55
            fx, fy = x + math.cos(fa) * r * 1.05, y + math.sin(fa) * r * 1.05
            g += circ(fx, fy, r * 0.42, filled(fill, G['line'], lw * 0.8))
    g += circ(x, y, r, filled(fill, G['line'], lw))
    if not far:
        g += ell(x - ca * r * 0.12, y - sa * r * 0.12, r * 0.42, r * 0.34, f'fill="{G["earIn"]}" opacity="0.85"')
    for o in (-0.3, 0.3):
        px, py = x + ca * r * 0.5 - sa * r * o, y + sa * r * 0.5 + ca * r * o
        qx, qy = x + ca * r * 0.95 - sa * r * o * 1.05, y + sa * r * 0.95 + ca * r * o * 1.05
        g += path(f'M{f(px)},{f(py)} L{f(qx)},{f(qy)}', stroke(G['skinLn'], 2.2 * lw / LW) + ' opacity="0.8"')
    if grip:
        g += path(f'M{f(x - r * 0.7)},{f(y + r * 0.2)} Q{f(x)},{f(y + r * 0.75)} {f(x + r * 0.7)},{f(y + r * 0.2)}',
                  stroke(G['skinLn'], 2.2 * lw / LW) + ' opacity="0.8"')
    return g


def foot(x, y, rx, ry, rot_, far=False):
    """Round grey elephant foot (seen from the side-front) with three cream toenails along the front."""
    g = f'<g {rot(rot_, x, y)}>'
    g += ell(x, y, rx, ry, filled(G['skinSh'] if far else G['skin'], G['line'], LW))
    if not far:
        g += ell(x - rx * 0.15, y - ry * 0.3, rx * 0.55, ry * 0.28, f'fill="{G["skinHi"]}" opacity="0.8"')
    for k in (-1, 0, 1):
        nx, ny = x + rx * 0.82, y + k * ry * 0.5
        g += ell(nx, ny, rx * 0.17, ry * 0.22, filled(G['nail'], G['skinLn'], 1.6))
    g += '</g>'
    return g


def leg(pts, w, far=False):
    """White suit leg with a mint ankle cuff at its end (the foot is drawn over the end)."""
    g = limb(pts, w, G['suitSh'] if far else G['suit'])
    c = qpt(pts, 0.88)
    g += circ(c[0], c[1], w * 0.55, filled(G['mintDk'] if far else G['mint'], G['line'], LW * 0.8))
    return g


# ======================================================================= BODY (0 0 256 256)
TORSO_D = ('M128,110 C150,110 162,124 165,142 C169,162 184,180 184,206 C184,234 162,248 128,248 '
           'C94,248 72,234 72,206 C72,180 87,162 91,142 C94,124 106,110 128,110 Z')


def badge(cx, cy, r):
    g = circ(cx, cy, r, filled(G['mint'], G['line'], 3))
    g += path(rounded_star(cx, cy + 0.6, r * 0.68, r * 0.32, 0.25), f'fill="{G["hi"]}"')
    return g


def torso(uid):
    """Suit torso: cel shade, a soft seam, a little chest panel, mint collar + star badge; identical in every frame."""
    defs = f'<clipPath id="{uid}t"><path d="{TORSO_D}"/></clipPath>'
    g = path(TORSO_D, filled(G['suit'], G['line'], LW))
    g += f'<g clip-path="url(#{uid}t)">'
    g += path('M166,122 C176,164 190,204 176,236 C164,252 120,258 96,254 C142,244 168,220 164,182 Z', f'fill="{G["suitSh"]}"')
    g += path('M60,150 C78,170 82,210 104,250 L60,250 Z', f'fill="{G["suitSh"]}" opacity="0.55"')
    g += ell(140, 214, 26, 28, f'fill="{G["hi"]}" opacity="0.7"')
    # waist band (mint, a gentle smile curve) + little buckle
    g += path('M60,206 Q128,226 196,204', stroke(G['line'], 13.5))
    g += path('M60,206 Q128,226 196,204', stroke(G['mint'], 7.5))
    g += path('M60,203 Q128,222 196,201', stroke(G['mintHi'], 2) + ' opacity="0.9"')
    g += '</g>'
    g += path(TORSO_D, f'fill="none" stroke="{G["line"]}" stroke-width="{f(LW)}" stroke-linejoin="round"')
    g += path('M118,134 C114,160 112,186 113,206', stroke(G['suitSh'], 2.6))     # soft front seam
    g += ell(124, 215, 9, 6, filled(G['stalk'], G['line'], 2.6))                     # buckle
    g += ell(122, 213, 3.6, 1.8, f'fill="{G["hi"]}" opacity="0.8"')
    # mint collar ring around the neck (its ends show beside the chin)
    g += path('M96,124 Q128,142 162,122', stroke(G['line'], 17))
    g += path('M96,124 Q128,142 162,122', stroke(G['mint'], 10))
    g += path('M100,121 Q128,136 158,120', stroke(G['mintHi'], 2.4))
    g += badge(146, 166, 11.5)
    return defs, g


def body_parts(pose, uid):
    defs, tg = torso(uid)
    g = ''
    if pose == 'sit':
        g += leg([(150, 226), (190, 204), (204, 230)], 27, far=True)
        g += foot(210, 232, 14, 11, 76, far=True)
        g += tg
        g += leg([(110, 230), (176, 222), (190, 236)], 31)
        g += foot(200, 236, 16, 13, -6)
        g += sleeve([(96, 146), (88, 196), (126, 212)], 22)
        g += hand(132, 214, 12, 15, grip=True)
    elif pose == 'hop':
        g += leg([(150, 224), (186, 194), (184, 226)], 27, far=True)
        g += foot(190, 232, 13, 10.5, 60, far=True)
        g += tg
        g += leg([(112, 228), (172, 202), (166, 234)], 31)
        g += foot(172, 240, 15, 12, -20)
        g += sleeve([(98, 144), (66, 134), (50, 108)], 22)
        g += hand(46, 100, 12, -115, open_=True)
    elif pose == 'hang':
        g += sleeve([(150, 138), (200, 72), (136, 14)], 20, far=True)
        g += sleeve([(100, 144), (50, 76), (122, 32)], 22)
        g += leg([(146, 226), (160, 238), (168, 246)], 25, far=True)
        g += foot(174, 249, 13, 10, 40, far=True)
        g += tg
        g += leg([(116, 230), (140, 238), (150, 244)], 28)
        g += foot(156, 247, 15, 11.5, 36)
        g += hand(131, 8, 11, -10, far=True, grip=True)
        g += hand(125, 26, 11.5, -10, grip=True)
    elif pose == 'title':
        g += leg([(146, 226), (160, 240), (168, 248)], 25, far=True)
        g += foot(174, 251, 13, 10, 40, far=True)
        g += tg
        g += leg([(116, 230), (140, 240), (148, 248)], 28)
        g += foot(154, 250, 15, 11.5, 36)
    return defs, g


def gen_body():
    for pose in ('sit', 'hop', 'hang'):
        d, g = body_parts(pose, 'b' + pose[:2])
        write(f'characters/popo_body_{pose}.svg', svg(256, 256, g, d))


# ======================================================================= HEAD (0 0 192 192)
SKULL_D = ell_d(100, 112, 64, 62)          # x 36..164, y 50..174 (the joint (96,172) sits just inside the chin)
EYE_N = (88, 106, 11.5, 13)
EYE_F = (136, 102, 9.5, 12)
TRUNK = {   # centre-line control points (catmull) from the root between the eyes to the curl tip
    'down': [(116, 120), (120, 142), (130, 158), (146, 164), (157, 156), (155, 146)],
    'up':   [(116, 120), (132, 138), (156, 134), (172, 116), (175, 96), (166, 88)],
    'think': [(116, 120), (122, 144), (136, 158), (154, 156), (160, 142), (150, 136)],
    'oops': [(116, 120), (118, 144), (122, 162), (130, 172), (140, 172)],
}


def near_ear(flap=0.0):
    """Big round near ear on the left side of the head (x ≥ 3, inside the box), pink inner, soft fold line."""
    cx, cy = 38 - flap * 2, 110
    g = f'<g {rot(-8 - flap * 6, 66, 104)}>'
    g += ell(cx, cy, 34, 43, filled(G['skin'], G['line'], LWH))
    g += ell(cx + 2, cy + 3, 23, 31, f'fill="{G["earIn"]}"')
    g += ell(cx + 8, cy + 10, 12, 18, f'fill="{G["earInSh"]}" opacity="0.6"')
    g += path(f'M{f(cx - 22)},{f(cy - 20)} Q{f(cx - 30)},{f(cy + 4)} {f(cx - 20)},{f(cy + 26)}', stroke(G['skinHi'], 3.2) + ' opacity="0.9"')
    g += '</g>'
    return g


def far_ear():
    g = f'<g {rot(14, 164, 96)}>'
    g += ell(166, 96, 21, 33, filled(G['skinSh'], G['line'], LWH))
    g += ell(169, 98, 12, 22, f'fill="{G["earInSh"]}"')
    g += '</g>'
    return g


def antenna():
    """Mint headband over the crown + a little stalk leaning back with a glowing warm bulb."""
    g = path('M60,78 Q104,40 158,70', stroke(G['line'], 13 + 2 * 2.6))
    g += path('M60,78 Q104,40 158,70', stroke(G['mint'], 13))
    g += path('M66,72 Q104,42 150,64', stroke(G['mintHi'], 2.6))
    g += path('M88,56 Q82,38 72,24', stroke(G['line'], 8.6)) + path('M88,56 Q82,38 72,24', stroke(G['stalk'], 4))
    g += circ(88, 57, 6, filled(G['mintDk'], G['line'], 2.6))
    g += circ(70, 20, 15, f'fill="{G["bulbGlow"]}" opacity="0.35"')
    g += circ(70, 20, 9.5, filled(G['bulb'], G['line'], 3))
    g += ell(67, 17, 3.2, 2.2, f'fill="{G["hi"]}"')
    return g


def eye_open(e, look=(1.5, -1.0), wide=1.0):
    """Big shiny eye: white with a thin outline, a dark pupil looking a little right, two catch-lights."""
    cx, cy, rx, ry = e
    rx, ry = rx * wide, ry * wide
    g = ell(cx, cy, rx, ry, filled(G['hi'], G['line'], 2.8))
    px, py = cx + look[0] * 0.7, cy + look[1] * 0.7
    g += ell(px, py, rx * 0.74, ry * 0.78, f'fill="{G["eye"]}"')
    g += ell(px - rx * 0.26, py - ry * 0.3, rx * 0.34, ry * 0.28, f'fill="{G["hi"]}"')
    g += circ(px + rx * 0.28, py + ry * 0.34, rx * 0.14, f'fill="{G["hi"]}" opacity="0.9"')
    return g


def eye_closed(e, kind):
    cx, cy, rx, ry = e
    w = rx * 1.05
    if kind == 'happy':   # ^ ^
        d = f'M{f(cx - w)},{f(cy + 5)} Q{f(cx)},{f(cy - 12)} {f(cx + w)},{f(cy + 5)}'
    else:
        d = f'M{f(cx - w)},{f(cy)} Q{f(cx)},{f(cy + 8)} {f(cx + w)},{f(cy)}'
    return path(d, stroke(G['line'], 4.4))


def brow(e, up=0.0, tilt=0.0):
    cx, cy, rx, ry = e
    y = cy - ry - 7 - up
    hw = rx * 0.8
    return path(f'M{f(cx - hw)},{f(y + tilt)} Q{f(cx)},{f(y - 4)} {f(cx + hw)},{f(y - tilt)}', stroke(G['skinLn'], 4.4))


def trunk(kind):
    pts = catmull(TRUNK[kind], 8)
    d, L, R, W = ribbon(pts, 32, 15)
    g = path(d, filled(G['skin'], G['line'], LWH * 0.85))
    # under-side shade along one edge
    g += path(poly(R[2:], close=False), stroke(G['skinSh'], 5) + ' opacity="0.8"')
    # wrinkle creases across the trunk
    n = len(pts)
    for i in range(int(n * 0.25), n - 4, 9):
        a, b = L[i], R[i]
        mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        tx, ty = pts[i + 1][0] - pts[i - 1][0], pts[i + 1][1] - pts[i - 1][1]
        tl = math.hypot(tx, ty) or 1
        bx, by = mx + tx / tl * 3, my + ty / tl * 3
        g += path(f'M{f(a[0] + (mx - a[0]) * 0.3)},{f(a[1] + (my - a[1]) * 0.3)} Q{f(bx)},{f(by)} '
                  f'{f(b[0] + (mx - b[0]) * 0.3)},{f(b[1] + (my - b[1]) * 0.3)}', stroke(G['skinLn'], 2) + ' opacity="0.7"')
    # hide the flat outline at the root so the trunk grows out of the face
    rx_, ry_ = pts[0]
    g += ell(rx_, ry_ + 1, W[0] - 1.2, 7, f'fill="{G["skin"]}"')
    # round tip with a pink nostril
    tx, ty = pts[-1]
    g += circ(tx, ty, W[-1] + 0.6, filled(G['skin'], G['line'], LWH * 0.85))
    g += circ(tx, ty, W[-1] - 0.6, f'fill="{G["skin"]}"')
    g += ell(tx, ty, W[-1] * 0.45, W[-1] * 0.32, f'fill="{G["earInSh"]}"')
    return g


def mouth(kind):
    ln = G['line']
    if kind == 'smile':
        return path('M94,150 Q102,158 111,151', stroke(ln, 3.4))
    if kind == 'talk':
        return ell(102, 155, 8, 8.5, filled(G['mouth'], ln, 3.2)) + ell(102, 159, 5, 3, f'fill="{G["tongue"]}"')
    if kind == 'big':
        d = 'M90,144 C92,166 118,168 122,146 C112,150 100,149 90,144 Z'
        return (path(d, filled(G['mouth'], ln, 3.4)) +
                path('M97,159 C101,154 111,154 115,158 C110,164 101,164 97,159 Z', f'fill="{G["tongue"]}"'))
    if kind == 'cheer':
        d = 'M88,142 C88,172 124,172 126,142 C114,148 100,148 88,142 Z'
        return (path(d, filled(G['mouth'], ln, 3.4)) +
                path('M95,162 C100,154 114,154 119,160 C113,168 101,168 95,162 Z', f'fill="{G["tongue"]}"'))
    if kind == 'hmm':
        return path('M92,154 Q100,156 108,150', stroke(ln, 3.4))
    if kind == 'o':
        return ell(100, 156, 5, 6, filled(G['mouth'], ln, 3))
    return ''


def cheeks(k=1.0):
    return (ell(76, 136, 10 * k, 6.5 * k, f'fill="{G["cheek"]}" opacity="0.9"') +
            ell(150, 130, 6.5 * k, 4.6 * k, f'fill="{G["cheek"]}" opacity="0.85"'))


def head_parts(face, uid, cheek=1.0, brows='', tr='down', mouth_kind='smile', ear_flap=0.0):
    defs = f'<clipPath id="{uid}s"><path d="{SKULL_D}"/></clipPath>'
    g = far_ear()
    g += path(SKULL_D, filled(G['skin'], G['line'], LWH))
    g += f'<g clip-path="url(#{uid}s)">'
    g += path('M168,96 C170,150 132,186 60,180 L60,196 L196,196 L196,96 Z', f'fill="{G["skinSh"]}" opacity="0.7"')
    g += ell(110, 128, 34, 30, f'fill="{G["belly"]}" opacity="0.55"')                 # soft light muzzle
    g += ell(84, 70, 22, 12, f'fill="{G["skinHi"]}" opacity="0.9" {rot(-18, 84, 70)}')
    g += '</g>'
    g += path(SKULL_D, f'fill="none" stroke="{G["line"]}" stroke-width="{f(LWH)}"')
    g += antenna()
    g += near_ear(ear_flap)
    g += cheeks(cheek)
    g += brows
    g += face
    up = tr == 'up'
    if up:   # trunk lifted: the mouth shows fully under it
        g += trunk(tr) + mouth(mouth_kind)
    else:
        g += mouth(mouth_kind) + trunk(tr)
    return defs, g


HEAD_POSES = {   # face, cheek, brows, trunk, mouth, ear flap
    'idle':  (eye_open(EYE_N) + eye_open(EYE_F), 1.0, '', 'down', 'smile', 0),
    'blink': (eye_closed(EYE_N, 'blink') + eye_closed(EYE_F, 'blink'), 1.0, '', 'down', 'smile', 0),
    'talk':  (eye_open(EYE_N) + eye_open(EYE_F), 1.0, '', 'down', 'talk', 0),
    'happy': (eye_open(EYE_N, (1.5, -1), 1.1) + eye_open(EYE_F, (1.5, -1), 1.1), 1.2, '', 'up', 'big', 1),
    'cheer': (eye_closed(EYE_N, 'happy') + eye_closed(EYE_F, 'happy'), 1.3, '', 'up', 'cheer', 1.5),
    'think': (eye_open(EYE_N, (3.5, -5)) + eye_open(EYE_F, (3.5, -5)), 1.0, brow(EYE_F, 3, 2.5), 'think', 'hmm', 0),
    'oops':  (eye_open(EYE_N, (0.5, 0), 1.1) + eye_open(EYE_F, (0.5, 0), 1.1), 1.0,
              brow(EYE_N, 3, 3) + brow(EYE_F, 4, -3), 'oops', 'o', -0.5),
}


def gen_head():
    for name, (face, ck, br, tr, mk, fl) in HEAD_POSES.items():
        d, g = head_parts(face, 'h' + name[:2], ck, br, tr, mk, fl)
        write(f'characters/popo_head_{name}.svg', svg(192, 192, g, d))


# ======================================================================= ARM (python port of popo_art.js)
def arm_svg(sx, sy, ang, ln, s, open_=False):
    dx, dy = math.cos(ang), math.sin(ang)
    nx, ny = -dy, dx
    if ny < -0.3:
        nx, ny = -nx, -ny
    up = max(0.0, min(1.0, (-dy - 0.45) / 0.5))
    bend = 0.14 * ln * (1 + 1.3 * up)
    ex, ey = sx + dx * ln * 0.5 + nx * bend * 2, sy + dy * ln * 0.5 + ny * bend * 2
    hx, hy = sx + dx * ln, sy + dy * ln
    g = sleeve([(sx, sy), (ex, ey), (hx, hy)], 21 * s, lw=LW * s)
    g += hand(hx, hy, 11.5 * s, math.degrees(ang), lw=LW * s, open_=open_)
    return g


# ======================================================================= TITLE (0 0 320 480)
def rope_svg(d, w=7):
    return (path(d, stroke(G['ropeDk'], w + 4)) + path(d, stroke(G['rope'], w)) +
            path(d, stroke(G['mint'], w * 0.34) + f' stroke-dasharray="{f(w * 0.9)} {f(w * 1.4)}" opacity="0.9"'))


def head_group(face, uid, cx, cy, scale, rot_=0.0, cheek=1.0, brows='', tr='down', mk='smile', fl=0.0):
    d, g = head_parts(face, uid, cheek, brows, tr, mk, fl)
    return d, (f'<g transform="translate({f(cx)},{f(cy)}) rotate({f(rot_)}) scale({f(scale)}) '
               f'translate({-JOINT[0]},{-JOINT[1]})">{g}</g>')


def gen_title():
    s = 1.1
    ox, oy = 150 - 128 * s, 262 - 118 * s
    W = lambda bx, by: (ox + bx * s, oy + by * s)
    defs, body = body_parts('title', 'tt')
    hd, head = head_group(eye_open(EYE_N, (1.5, -1), 1.1) + eye_open(EYE_F, (1.5, -1), 1.1),
                          'th', 150, 262, HK * s, -4, 1.2, '', 'up', 'big', 1)
    grip = W(74, 22)
    g = rope_svg(f'M38,14 Q{f(grip[0] - 30)},{f(grip[1] * 0.45)} {f(grip[0])},{f(grip[1])}')
    g += f'<g transform="translate({f(ox)},{f(oy)}) scale({f(s)})">{body}</g>'
    g += rope_svg(f'M{f(grip[0])},{f(grip[1])} Q{f(grip[0] + 4)},{f(grip[1] + 30)} {f(grip[0] - 6)},{f(grip[1] + 52)}', 6)
    g += sleeve([W(98, 144), W(60, 84), grip], 22 * s, lw=LW * s)
    g += hand(grip[0], grip[1], 12 * s, -80, grip=True, lw=LW * s)
    g += head
    # far (right) arm waving
    sh = W(152, 136)
    ang = -0.75
    hx, hy = sh[0] + math.cos(ang) * 92 * s, sh[1] + math.sin(ang) * 92 * s
    g += arm_svg(sh[0], sh[1], ang, 92 * s, s, open_=True)
    g += path(f'M{f(hx + 22)},{f(hy - 10)} q8,6 4,16 M{f(hx + 30)},{f(hy - 18)} q12,10 6,26',
              stroke('#FFFFFF', 3.4) + ' opacity="0.9"')
    g += sparkle(hx - 18, hy - 30, 9, G['bulb']) + sparkle(hx + 34, hy + 30, 6, G['hi'])
    write('characters/popo_title.svg', svg(320, 480, g, defs + hd))


# ======================================================================= CRITTERS
D = {'cream': '#FFF7EA', 'creamSh': '#E8DCCB', 'creamHi': '#FFFFFF',
     'fin': '#F4A58A', 'finSh': '#DC876C', 'glass': '#A9DDF0', 'glassSh': '#7DBFD9',
     'flameO': '#FFB054', 'flameM': '#FFD66B', 'flameI': '#FFF4C9',
     'sat': '#D9D5EB', 'satSh': '#B3AECB', 'satHi': '#F2F0FA', 'panel': '#7FD1C7', 'panelDk': '#4FA79D', 'panelLn': '#3E8A82',
     'bun': '#ECE6F6', 'bunSh': '#CFC6E3', 'bunHi': '#FFFFFF',
     'comet': '#FFE9A8', 'cometSh': '#F5D07A', 'cometHi': '#FFF8DD'}
DL = G['line']


def toon_eye(cx, cy, r, look=(0.6, -0.3)):
    g = circ(cx, cy, r, filled(G['hi'], DL, 2.4))
    g += circ(cx + look[0] * r * 0.35, cy + look[1] * r * 0.35, r * 0.68, f'fill="{G["eye"]}"')
    g += circ(cx + look[0] * r * 0.35 - r * 0.25, cy + look[1] * r * 0.35 - r * 0.28, r * 0.26, f'fill="{G["hi"]}"')
    g += circ(cx + look[0] * r * 0.35 + r * 0.24, cy + look[1] * r * 0.35 + r * 0.26, r * 0.11, f'fill="{G["hi"]}"')
    return g


def flame(x, y, L, H, flick):
    """Flame pointing LEFT from the nozzle at (x, y): three nested teardrops; flick (0/1) changes the shape."""
    g = ''
    for (k, col, op) in ((1.0, D['flameO'], 1), (0.72, D['flameM'], 1), (0.42, D['flameI'], 1)):
        l = L * k * (1.18 if flick else 0.9)
        h = H * k * (0.86 if flick else 1.05)
        wob = (6 if flick else -4) * k
        d = (f'M{f(x)},{f(y - h)} C{f(x - l * 0.45)},{f(y - h * 1.05)} {f(x - l * 0.85)},{f(y - h * 0.3 + wob)} '
             f'{f(x - l)},{f(y + wob * 0.6)} C{f(x - l * 0.8)},{f(y + h * 0.4 + wob)} {f(x - l * 0.4)},{f(y + h * 1.05)} '
             f'{f(x)},{f(y + h)} Z')
        g += path(d, filled(col, '#E07A3E', 2.6) if k == 1.0 else f'fill="{col}" opacity="{op}"')
    return g


def rocket(flick):
    lw = 3.8
    g = ''
    cx, cy = 128, 100
    fx, fy = PTERO_FEET
    # flame out of the back (left), behind everything
    g += flame(62, cy, 52, 17, flick)
    # hook strut under the belly: a little grey arm down to a round clip; the tether leaves the clip at (128,158)
    g += limb([(cx, cy + 34), (cx, fy - 12)], 7, '#9AA3BC', DL, 3)
    g += circ(fx, fy - 8, 7.5, filled('#C3C9DA', DL, 3))
    g += circ(fx, fy - 8, 3, f'fill="{DL}"')
    g += path(f'M{fx},{fy - 2} L{fx},{fy}', stroke(G['ropeDk'], 6)) + path(f'M{fx},{fy - 2} L{fx},{fy}', stroke(G['rope'], 3))
    # back fins (far one first, peeking above)
    g += path(f'M86,{cy - 24} C80,{cy - 48} 66,{cy - 58} 56,{cy - 56} C62,{cy - 40} 66,{cy - 24} 74,{cy - 10} Z', filled(D['finSh'], DL, lw))
    g += path(f'M86,{cy + 24} C80,{cy + 48} 66,{cy + 58} 56,{cy + 56} C62,{cy + 40} 66,{cy + 24} 74,{cy + 10} Z', filled(D['fin'], DL, lw))
    # nozzle
    g += path(f'M74,{cy - 16} L62,{cy - 20} L62,{cy + 20} L74,{cy + 16} Z', filled('#9AA3BC', DL, lw))
    # round body (an egg, nose right) + nose cone
    body = (f'M70,{cy} C70,{cy - 40} 104,{cy - 46} 136,{cy - 44} C176,{cy - 42} 204,{cy - 22} 206,{cy} '
            f'C204,{cy + 22} 176,{cy + 42} 136,{cy + 44} C104,{cy + 46} 70,{cy + 40} 70,{cy} Z')
    g += f'<clipPath id="rk{int(flick)}"><path d="{body}"/></clipPath>'
    g += path(body, filled(D['cream'], DL, lw))
    g += f'<g clip-path="url(#rk{int(flick)})">'
    g += path(f'M60,{cy + 18} C110,{cy + 34} 170,{cy + 30} 212,{cy + 6} L212,{cy + 60} L60,{cy + 60} Z', f'fill="{D["creamSh"]}"')
    g += path(f'M180,{cy - 60} C188,{cy - 20} 188,{cy + 20} 180,{cy + 60} L220,{cy + 60} L220,{cy - 60} Z', f'fill="{D["fin"]}"')
    g += path(f'M180,{cy - 60} C188,{cy - 20} 188,{cy + 20} 180,{cy + 60}', stroke(DL, lw))
    for x in (96, 110):   # mint stripes
        g += path(f'M{x},{cy - 60} C{x + 8},{cy - 20} {x + 8},{cy + 20} {x},{cy + 60}', stroke(G['mint'], 7))
    g += ell(116, cy - 28, 26, 7, f'fill="{D["creamHi"]}" opacity="0.9" {rot(-6, 116, cy - 28)}')
    g += '</g>'
    g += path(body, f'fill="none" stroke="{DL}" stroke-width="{f(lw)}" stroke-linejoin="round"')
    # porthole with a friendly face
    px, py = 148, cy - 4
    g += circ(px, py, 20, filled('#C3C9DA', DL, lw))
    g += circ(px, py, 14, filled(D['glass'], DL, 2.6))
    g += path(f'M{px - 10},{py + 6} A14,14 0 0 0 {px + 12},{py + 7}', stroke(D['glassSh'], 4))
    g += path(f'M{px - 9},{py - 6} A10,10 0 0 1 {px + 1},{py - 11}', stroke(G['hi'], 3))
    for k in (-1, 1):
        a = math.radians(-90 + k * 70)
        g += circ(px + math.cos(a) * 17, py + math.sin(a) * 17, 1.7, f'fill="{DL}"')
    # rocket's own face on the nose (eyes + smile) so it reads as a friendly character
    g += toon_eye(184, cy - 8, 6.2, (0.8, 0.2))
    g += path(f'M182,{cy + 6} q6,6 12,0', stroke(DL, 2.6))
    g += ell(192, cy + 2, 4, 2.6, f'fill="{G["cheek"]}"')
    # speed lines behind
    if flick:
        for (y, x0, x1) in ((cy - 34, 24, 46), (cy + 36, 18, 44)):
            g += path(f'M{x0},{y} L{x1},{y}', stroke('#FFFFFF', 3) + ' opacity="0.8"')
    return g


def gen_ptero():
    note = (f'<!-- little round rocket ship (Popo\'s Star Pods, artist A). viewBox 256x192, flying right. FEET ANCHOR = '
            f'({PTERO_FEET[0]},{PTERO_FEET[1]}) px: the tether leaves the round clip of the hook under its belly here, '
            f'straight down. Same in ptero_flap.svg (flame flicker). -->')
    for name, flick in (('ptero', False), ('ptero_flap', True)):
        s = svg(256, 192, rocket(flick))
        write(f'characters/{name}.svg', note + '\n' + s)


def satellite(flap):
    lw = 3.2
    g = ''
    cx, cy = 62, 72
    # landing legs to the feet (64,124)
    for (x0, x1) in ((50, 42), (74, 86)):
        g += limb([(x0, cy + 18), (x1, 120)], 5, D['satSh'], DL, 2.6)
        g += ell(x1, 121, 7, 3, filled('#9AA3BC', DL, 2.4))
    g += limb([(62, cy + 22), (64, 120)], 5, D['satSh'], DL, 2.6)
    g += ell(64, 121, 7, 3, filled('#9AA3BC', DL, 2.4))
    # antenna
    g += path(f'M{cx + 6},{cy - 22} Q{cx + 10},{cy - 34} {cx + 16},{cy - 42}', stroke(DL, 6.2)) + \
        path(f'M{cx + 6},{cy - 22} Q{cx + 10},{cy - 34} {cx + 16},{cy - 42}', stroke('#9AA3BC', 2.6))
    if flap:
        g += circ(cx + 17, cy - 44, 11, f'fill="{G["bulbGlow"]}" opacity="0.55"')
    g += circ(cx + 17, cy - 44, 6, filled('#FFF07A' if flap else '#EFE2BC', DL, 2.6))
    g += circ(cx + 15.5, cy - 45.5, 1.8, f'fill="{G["hi"]}"')
    # solar panels on struts
    for sg in (-1, 1):
        x_in = cx + sg * 24
        g += path(f'M{x_in},{cy} L{x_in + sg * 10},{cy}', stroke(DL, 7)) + path(f'M{x_in},{cy} L{x_in + sg * 10},{cy}', stroke('#9AA3BC', 3))
        x0 = x_in + sg * 10
        x1 = x0 + sg * 30
        skew = (8 if flap else 0) * sg
        hh = 13 if not flap else 9
        pts = [(x0, cy - hh + (skew * 0.3)), (x1, cy - hh - skew), (x1, cy + hh - skew), (x0, cy + hh + skew * 0.3)]
        g += path(poly(pts), filled(D['panel'], DL, lw))
        # grid
        for t in (1 / 3, 2 / 3):
            a = (pts[0][0] + (pts[1][0] - pts[0][0]) * t, pts[0][1] + (pts[1][1] - pts[0][1]) * t)
            b = (pts[3][0] + (pts[2][0] - pts[3][0]) * t, pts[3][1] + (pts[2][1] - pts[3][1]) * t)
            g += path(f'M{f(a[0])},{f(a[1])} L{f(b[0])},{f(b[1])}', stroke(D['panelLn'], 1.8))
        ma = ((pts[0][0] + pts[3][0]) / 2, (pts[0][1] + pts[3][1]) / 2)
        mb = ((pts[1][0] + pts[2][0]) / 2, (pts[1][1] + pts[2][1]) / 2)
        g += path(f'M{f(ma[0])},{f(ma[1])} L{f(mb[0])},{f(mb[1])}', stroke(D['panelLn'], 1.8))
        g += path(f'M{f(pts[0][0] + sg * 3)},{f(pts[0][1] + 3)} L{f(pts[1][0] - sg * 8)},{f(pts[1][1] + 3)}',
                  stroke('#D6F3EE', 2) + ' opacity="0.9"')
    # round body
    g += circ(cx, cy, 25, filled(D['sat'], DL, lw))
    g += path(f'M{cx + 18},{cy - 16} C{cx + 28},{cy} {cx + 22},{cy + 20} {cx + 4},{cy + 25} C{cx + 18},{cy + 14} {cx + 22},{cy} {cx + 14},{cy - 18} Z',
              f'fill="{D["satSh"]}"')
    g += ell(cx - 11, cy - 12, 7, 4.4, f'fill="{D["satHi"]}" {rot(-35, cx - 11, cy - 12)}')
    g += path(f'M{cx - 24},{cy + 6} Q{cx},{cy + 14} {cx + 24},{cy + 6}', stroke(G['mint'], 3.2))
    # face (looking right)
    g += toon_eye(cx + 4, cy - 3, 6.4, (0.8, -0.1))
    g += toon_eye(cx + 17, cy - 4, 5.2, (0.8, -0.1))
    g += path(f'M{cx + 6},{cy + 8} q5,5 10,0' if not flap else f'M{cx + 5},{cy + 7} q6,8 12,0 z',
              stroke(DL, 2.4) if not flap else filled(G['mouth'], DL, 2.2))
    g += ell(cx - 4, cy + 6, 3.6, 2.4, f'fill="{G["cheek"]}"')
    return g


def gen_ptero_baby():
    write('characters/ptero_baby.svg', svg(128, 128, satellite(False)))
    write('characters/ptero_baby_flap.svg', svg(128, 128, satellite(True)))


def bunny(hop):
    lw = 3.6
    g = ''
    r_ = -12 if hop else 0
    # back ear (behind)
    ears = ((136, 30, 9, 26, -14 if not hop else -50), (152, 28, 9.5, 27, 10 if not hop else -38))
    g += f'<g {rot(r_, 96, 92)}>'
    ex, ey, erx, ery, ea = ears[0]
    g += f'<g {rot(ea, ex, ey + ery)}>' + ell(ex, ey, erx, ery, filled(D['bunSh'], DL, lw)) + \
        ell(ex, ey + 3, erx * 0.5, ery * 0.72, f'fill="{G["earInSh"]}"') + '</g>'
    # far legs
    if hop:
        g += limb([(70, 100), (48, 108)], 11, D['bunSh'], DL, lw)
        g += ell(40, 110, 12, 5, filled(D['bunSh'], DL, lw))
        g += limb([(118, 104), (138, 116)], 9, D['bunSh'], DL, lw)
    else:
        g += ell(80, 118, 18, 7, filled(D['bunSh'], DL, lw))
        g += ell(126, 118, 9, 6, filled(D['bunSh'], DL, lw))
    # tail puff
    g += circ(46, 84, 12, filled(D['bunHi'], DL, lw))
    # body
    g += ell(88, 92, 44, 28, filled(D['bun'], DL, lw))
    g += path('M112,72 C134,88 128,112 96,118 C118,108 124,92 110,74 Z', f'fill="{D["bunSh"]}" opacity="0.8"')
    g += ell(72, 80, 14, 7, f'fill="{D["bunHi"]}" {rot(-15, 72, 80)}')
    # head
    g += circ(144, 70, 27, filled(D['bun'], DL, lw))
    g += path('M160,54 C176,70 168,92 148,96 C164,86 168,70 156,56 Z', f'fill="{D["bunSh"]}" opacity="0.8"')
    # near ear
    ex, ey, erx, ery, ea = ears[1]
    g += f'<g {rot(ea, ex, ey + ery)}>' + ell(ex, ey, erx, ery, filled(D['bun'], DL, lw)) + \
        ell(ex, ey + 3, erx * 0.52, ery * 0.74, f'fill="{G["earIn"]}"') + '</g>'
    # mint spacesuit collar with a tiny white star
    g += path('M118,84 Q132,104 152,98', stroke(DL, 12)) + path('M118,84 Q132,104 152,98', stroke(G['mint'], 6))
    g += path(rounded_star(134, 97, 5, 2.4, 0.25), f'fill="{G["hi"]}" stroke="{DL}" stroke-width="1.2"')
    # face
    g += toon_eye(152, 64, 8, (0.7, -0.1))
    g += ell(166, 76, 4, 3, filled(G['earIn'], DL, 2))
    g += ell(146, 80, 6, 4, f'fill="{G["cheek"]}" opacity="0.9"')
    if hop:
        g += path('M158,82 C160,92 170,92 172,82 C166,84 162,84 158,82 Z', filled(G['mouth'], DL, 2.4))
    else:
        g += path('M160,82 q3,4 6,0 q3,4 6,0', stroke(DL, 2.4))
    for k in (-1, 1):   # whiskers
        g += path(f'M170,{78 + k * 2} L182,{76 + k * 6}', stroke(D['bunSh'], 1.8))
    g += '</g>'
    # near legs (outside the rotation so the feet stay on the bottom edge)
    if hop:
        g += ell(76, 102, 17, 13, filled(D['bun'], DL, lw) + ' ' + rot(-25, 76, 102))
        g += limb([(66, 110), (44, 117)], 10, D['bun'], DL, lw)
        g += ell(36, 117, 14, 5.5, filled(D['bunHi'], DL, lw))
        g += limb([(124, 102), (148, 110)], 10, D['bun'], DL, lw)
        g += ell(152, 110, 6.5, 5, filled(D['bunHi'], DL, lw))
    else:
        g += ell(70, 118, 22, 8, filled(D['bunHi'], DL, lw))
        g += ell(116, 118, 11, 7, filled(D['bunHi'], DL, lw))
        g += path('M60,118 L62,113 M68,119 L69,113', stroke(D['bunSh'], 1.8))
    return g


def gen_trike():
    write('characters/trike.svg', svg(192, 128, bunny(False)))
    write('characters/trike_hop.svg', svg(192, 128, bunny(True)))


def comet():
    defs = ('<linearGradient id="ctl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFE9A8" stop-opacity="0"/>'
            '<stop offset="0.6" stop-color="#FFE9A8" stop-opacity="0.65"/><stop offset="1" stop-color="#FFF3C9" stop-opacity="0.95"/>'
            '</linearGradient>'
            '<linearGradient id="ctm" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#B5E8E1" stop-opacity="0"/>'
            '<stop offset="1" stop-color="#B5E8E1" stop-opacity="0.85"/></linearGradient>')
    g = ''
    hx, hy, r = 88, 64, 19
    # three tail streaks fanning left
    for (dy, L, w, grad) in ((-12, 70, 9, 'ctm'), (12, 66, 9, 'ctm'), (0, 84, 15, 'ctl')):
        d = (f'M{hx - 4},{hy + dy * 0.3 - w} C{hx - L * 0.4},{hy + dy * 0.6 - w} {hx - L * 0.8},{hy + dy - w * 0.3} {hx - L},{hy + dy} '
             f'C{hx - L * 0.8},{hy + dy + w * 0.3} {hx - L * 0.4},{hy + dy * 0.6 + w} {hx - 4},{hy + dy * 0.3 + w} Z')
        g += path(d, f'fill="url(#{grad})"')
    for (x, y, s) in ((40, 58, 6), (24, 70, 4.5), (56, 74, 4), (14, 56, 3.4), (62, 50, 3.6)):
        g += sparkle(x, y, s, '#FFFFFF')
    g += circ(hx, hy, r + 7, 'fill="#FFF6D6" opacity="0.28"')
    g += circ(hx, hy, r, filled(D['comet'], DL, 3.4))
    g += path(f'M{hx + 12},{hy - 13} C{hx + 22},{hy} {hx + 14},{hy + 16} {hx},{hy + 19} C{hx + 12},{hy + 10} {hx + 16},{hy} {hx + 9},{hy - 14} Z',
              f'fill="{D["cometSh"]}"')
    g += ell(hx - 7, hy - 9, 6, 3.6, f'fill="{D["cometHi"]}" {rot(-35, hx - 7, hy - 9)}')
    g += path(f'M{hx - 1},{hy - 2} q3,-4 6,0 M{hx + 8},{hy - 3} q3,-4 6,0', stroke(DL, 2.6))   # happy closed eyes
    g += path(f'M{hx + 1},{hy + 5} q5,6 11,0', stroke(DL, 2.6))
    g += ell(hx - 4, hy + 5, 3.4, 2.2, f'fill="{G["cheek"]}"')
    return g, defs


def gen_dragonfly():
    g, d = comet()
    write('characters/dragonfly.svg', svg(128, 128, g, d))


# ======================================================================= STARS (0 0 64 64)
def gen_stars():
    d = rounded_star(32, 34, 28, 13.5, 0.22)
    g = path(d, filled('#FFD23F', '#B9861A', 4))
    g += path(rounded_star(32, 34, 28, 13.5, 0.22), 'fill="#F2B82A" clip-path="url(#sh)"')
    g += path(rounded_star(29, 31, 13, 6.5, 0.3), 'fill="#FFE98A" opacity="0.9"')
    g += ell(22, 22, 4, 2.4, f'fill="#FFFFFF" opacity="0.85" {rot(-35, 22, 22)}')
    g += sparkle(52, 12, 5, '#FFFFFF')
    defs = '<clipPath id="sh"><path d="M32,40 L64,22 L64,64 L0,64 L0,52 Z"/></clipPath>'
    write('ui/star.svg', svg(64, 64, g, defs))
    g = path(d, filled('#E6E4F0', '#8F8AA8', 4))
    g += path(rounded_star(32, 34, 17, 8, 0.3), 'fill="none" stroke="#C9C5DB" stroke-width="2.4" stroke-linejoin="round"')
    write('ui/star_empty.svg', svg(64, 64, g))


# ======================================================================= ICON (0 0 512 512)
def pod(cx, cy, R):
    """A pearl-white star pod with a mint trim ring and an open cream porthole (as in DESIGN §3)."""
    g = circ(cx, cy, R + 34, 'fill="url(#ig)"')
    for sg in (-1, 1):   # tiny side thrusters
        g += ell(cx + sg * (R + 4), cy + R * 0.25, R * 0.14, R * 0.2, filled('#9AA3BC', DL, 6))
    g += path(f'M{cx},{f(cy - R)} L{cx + 6},{f(cy - R - 30)}', stroke(DL, 9)) + path(f'M{cx},{f(cy - R)} L{cx + 6},{f(cy - R - 30)}', stroke('#9AA3BC', 4))
    g += circ(cx + 6, cy - R - 34, 10, filled('#FFF3C4', DL, 5))
    g += circ(cx, cy, R, filled('#EEF0F7', DL, 8))
    g += path(f'M{f(cx + R * 0.2)},{f(cy + R)} A{R},{R} 0 0 0 {f(cx + R)},{f(cy - R * 0.1)} '
              f'A{R * 1.1},{R * 1.1} 0 0 1 {f(cx + R * 0.2)},{f(cy + R)} Z', 'fill="#BAC1D8"')
    g += circ(cx, cy, R * 0.8, filled('#7FD1C7', DL, 5))
    g += circ(cx, cy, R * 0.68, filled('#FFF6E4', DL, 4))
    g += path(f'M{f(cx - R * 0.5)},{f(cy - R * 0.2)} A{R * 0.55},{R * 0.55} 0 0 1 {f(cx - R * 0.05)},{f(cy - R * 0.55)}',
              stroke('#FFFFFF', 7))
    return g


def gen_icon():
    defs = ('<linearGradient id="ib" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1D2149"/>'
            '<stop offset="1" stop-color="#3B3F78"/></linearGradient>'
            '<radialGradient id="in" cx="0.72" cy="0.3" r="0.5"><stop offset="0" stop-color="#9B6BE0" stop-opacity="0.35"/>'
            '<stop offset="1" stop-color="#9B6BE0" stop-opacity="0"/></radialGradient>'
            '<radialGradient id="ig" cx="0.5" cy="0.5" r="0.5"><stop offset="0.7" stop-color="#FFD86B" stop-opacity="0.55"/>'
            '<stop offset="1" stop-color="#FFD86B" stop-opacity="0"/></radialGradient>')
    g = '<rect x="0" y="0" width="512" height="512" fill="url(#ib)"/>'
    g += '<rect x="0" y="0" width="512" height="512" fill="url(#in)"/>'
    # a little ringed planet (top-left) + stars
    g += ell(96, 92, 58, 14, f'fill="none" stroke="#F4A58A" stroke-width="7" {rot(-18, 96, 92)} opacity="0.85"')
    g += circ(96, 92, 34, filled('#F6C9D9', '#2E2A44', 5))
    g += path('M70,80 C84,72 108,72 124,84', stroke('#E7A6BF', 5))
    g += path('M154,74 A58,14 0 0 1 40,112', stroke('#F4A58A', 7) + f' {rot(-18, 96, 92)}')
    for (x, y, r) in ((200, 40, 3), (300, 70, 2.4), (460, 60, 3), (40, 220, 2.5), (250, 150, 2), (480, 300, 2.6),
                      (170, 190, 2.2), (60, 330, 2), (420, 180, 2.2)):
        g += circ(x, y, r, 'fill="#FFFFFF" opacity="0.85"')
    # planet ground curve at the bottom
    g += path('M0,452 Q256,400 512,452 L512,512 L0,512 Z', 'fill="#C9E7B8"')
    g += path('M0,452 Q256,400 512,452', stroke('#2E2A44', 6))
    g += ell(380, 470, 30, 8, 'fill="#A9CF95"') + ell(120, 480, 22, 6, 'fill="#A9CF95"')
    # the pod on the right with a red star in its porthole
    g += '<g transform="translate(256,256) scale(0.92) translate(-256,-256)">'
    g += pod(366, 300, 108)
    g += path(rounded_star(366, 302, 48, 22, 0.22), filled('#E84A4A', '#A8282E', 5))
    g += ell(352, 282, 9, 4.5, f'fill="#FFFFFF" opacity="0.7" {rot(-35, 352, 282)}')
    # Popo's head, big and happy, trunk up
    hd, head = head_group(eye_open(EYE_N, (3, -1), 1.12) + eye_open(EYE_F, (3, -1), 1.12),
                          'ic', 162, 528, 1.6, -6, 1.25, '', 'up', 'big', 1)
    defs += hd
    g += head
    g += hand(270, 318, 24, -10, lw=6)
    g += hand(304, 398, 24, 20, lw=6)
    g += '</g>'
    for (x, y, r) in ((480, 150, 20), (448, 108, 10), (230, 120, 12), (36, 160, 9)):
        g += sparkle(x, y, r, '#FFFFFF')
    g += sparkle(480, 150, 8, '#FFE98A')
    write('icon.svg', svg(512, 512, g, defs))


def main():
    for rel in ('characters/pigeon.svg', 'characters/pigeon_flap.svg', 'characters/popo_body_stand.svg',
                'characters/popo_body_walk_a.svg', 'characters/popo_body_walk_b.svg', 'characters/toucan.svg',
                'characters/toucan_flap.svg', 'characters/frog.svg', 'characters/frog_jump.svg'):
        p = os.path.join(OUT, rel)
        if os.path.exists(p):
            os.remove(p)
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
