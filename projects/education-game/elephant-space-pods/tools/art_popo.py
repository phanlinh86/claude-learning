#!/usr/bin/env python3
"""Character / UI art generator for Bao's Dino Stones (character artist A). 100 % original art.

Writes (relative to game/assets/default/):
  characters/popo_body_{sit,hop,hang}.svg   0 0 256 256
        Bao the little panda cub explorer, 3/4 view facing RIGHT, no head, no right arm, no tail (code draws arm + tail).
        The torso path is byte-identical in every frame (head / arm / tail anchors never jump).
        sit/hop: feet-seat (128,244), neck socket (128,118), shoulder (152,136), tail root (84,220).
        hang: hand point (128,18) (both paws on the rope), socket (128,118), tail root (84,200).
  characters/popo_head_{idle,blink,talk,happy,cheer,think,oops}.svg   0 0 192 192
        Same skull + panda ears + explorer hat in every mood; neck joint (96,172) sits just inside the round chin.
        Head box side in game = HEAD_SCALE * body h  (SP.PopoArt.ANCHORS.headScale).
  characters/popo_title.svg   0 0 320 480   Bao hanging from a rope with one paw, waving his brush
        (rope end at the top-left (38,14) = where render.js's _hangingBao joins its own rope / liana)
  characters/ptero.svg, ptero_flap.svg       0 0 256 192  carrier pterosaur, front-ish; wings up / down;
        a rope knot in its feet: FEET ANCHOR (128,158) = where the rope leaves the knot (straight down)
  characters/ptero_baby.svg, ptero_baby_flap.svg  0 0 128 128  baby pterosaur facing right, feet (64,124)
  characters/trike.svg, trike_hop.svg        0 0 192 128  baby triceratops facing right, feet on the bottom edge (y 124)
  characters/dragonfly.svg                   0 0 128 128  big shimmering dragonfly, centred (64,64), facing right
  ui/star.svg, ui/star_empty.svg            0 0 64 64
  icon.svg                                  0 0 512 512   Bao's face + a cracked-open geode with sparkles (full bleed)

Usage: python3 tools/art_popo.py [outDir]
Rules (docs/DESIGN.md §3): flat cartoon, ~4 px warm dark outline #3A2E2A (never black), one-step cel shading,
no <text>/fonts/scripts/external refs, no filters, width/height = viewBox. Deterministic output.
"""
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'game', 'assets', 'default')

# ---------------------------------------------------------------- palette (DESIGN.md §3)
G = {
    'white': '#FAF7F2', 'whiteSh': '#E3DACD', 'hi': '#FFFFFF',
    'dark': '#2E2A2B', 'darkHi': '#4E4648', 'darkLn': '#1F1A1B',
    'line': '#3A2E2A',
    'paw': '#FBEFDC', 'pawSh': '#E8D5B8', 'pawLn': '#B59C7E', 'pad': '#EDB9B0',
    'eye': '#241E1F', 'cheek': '#F5AFB4', 'mouth': '#7A2E2A', 'tongue': '#F2899A',
    'hat': '#D9B27A', 'hatSh': '#BE9459', 'hatLn': '#7E5C33', 'hatHi': '#EFD6A6',
    'band': '#3FA7A3', 'bandDk': '#2A7C79',
    'wood': '#B5773E', 'woodDk': '#7E5028', 'metal': '#C7CDD6', 'bristle': '#F3E2BC', 'bristleSh': '#D9BE88',
    'rope': '#CFA968', 'ropeDk': '#8A6A3E',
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


def mix(a, b, t):
    pa = [int(a[i:i + 2], 16) for i in (1, 3, 5)]
    pb = [int(b[i:i + 2], 16) for i in (1, 3, 5)]
    return '#' + ''.join('%02X' % round(pa[i] + (pb[i] - pa[i]) * t) for i in range(3))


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


def union(shapes, fill, line, lw=LW):
    """Outline of the union of several shapes: thick strokes behind, fills on top."""
    g = ''.join(path(d, f'fill="{line}" stroke="{line}" stroke-width="{f(lw * 2)}" stroke-linejoin="round"') for d in shapes)
    g += ''.join(path(d, f'fill="{fill}"') for d in shapes)
    return g


def ell_d(cx, cy, rx, ry):
    return (f'M{f(cx - rx)},{f(cy)} A{f(rx)},{f(ry)} 0 1 0 {f(cx + rx)},{f(cy)} '
            f'A{f(rx)},{f(ry)} 0 1 0 {f(cx - rx)},{f(cy)} Z')


def limb(pts, w, fill, line=G['line'], lw=LW):
    """Chunky round-capped limb through pts (quadratic through the middle points): outline stroke + fill stroke."""
    if len(pts) == 2:
        d = f'M{f(pts[0][0])},{f(pts[0][1])} L{f(pts[1][0])},{f(pts[1][1])}'
    else:
        d = f'M{f(pts[0][0])},{f(pts[0][1])} Q{f(pts[1][0])},{f(pts[1][1])} {f(pts[2][0])},{f(pts[2][1])}'
    return path(d, stroke(line, w + 2 * lw)) + path(d, stroke(fill, w))


def tapered(pts, w0, w1, fill, line, lw, cap_tip=True):
    """Tapered ribbon along a polyline (closed polygon) with a round tip, filled + outlined."""
    n = len(pts)
    L, R = [], []
    for i in range(n):
        a = pts[max(0, i - 1)]
        b = pts[min(n - 1, i + 1)]
        tx, ty = b[0] - a[0], b[1] - a[1]
        tl = math.hypot(tx, ty) or 1
        tx, ty = tx / tl, ty / tl
        w = (w0 + (w1 - w0) * i / (n - 1)) / 2
        L.append((pts[i][0] + ty * w, pts[i][1] - tx * w))
        R.append((pts[i][0] - ty * w, pts[i][1] + tx * w))
    d = poly(L + R[::-1])
    g = path(d, filled(fill, line, lw))
    if cap_tip:
        g += circ(pts[-1][0], pts[-1][1], w1 / 2, filled(fill, line, lw))
        g += circ(pts[-1][0], pts[-1][1], w1 / 2 - lw * 0.5, f'fill="{fill}"')
    return g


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


def rounded_star(cx, cy, ro, ri, rr=0.18, rot=-90):
    pts = []
    for i in range(10):
        r = ro if i % 2 == 0 else ri
        a = math.radians(rot + i * 36)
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



def dlimb(pts, w, far=False, lw=LW):
    """Black-brown panda limb (far one a touch lighter so it separates from the near one)."""
    return limb(pts, w, G['darkHi'] if far else G['dark'], G['darkLn'], lw)


def paw(x, y, r, ang=0.0, far=False, grip=False, lw=LW):
    """Cream mitten paw at (x, y), radius r, toes toward ang (deg)."""
    fill = G['pawSh'] if far else G['paw']
    g = circ(x, y, r, filled(fill, G['line'], lw))
    a = math.radians(ang)
    ca, sa = math.cos(a), math.sin(a)
    for o in (-0.32, 0.32):
        px, py = x + ca * r * 0.4 - sa * r * o, y + sa * r * 0.4 + ca * r * o
        qx, qy = x + ca * r * 0.95 - sa * r * o * 1.05, y + sa * r * 0.95 + ca * r * o * 1.05
        g += path(f'M{f(px)},{f(py)} L{f(qx)},{f(qy)}', stroke(G['pawLn'], 2.2 * lw / LW) + ' opacity="0.8"')
    if grip:
        g += path(f'M{f(x - r * 0.7)},{f(y + r * 0.2)} Q{f(x)},{f(y + r * 0.75)} {f(x + r * 0.7)},{f(y + r * 0.2)}',
                  stroke(G['pawLn'], 2.2 * lw / LW) + ' opacity="0.8"')
    return g


def foot(x, y, rx, ry, rot, far=False):
    """Black-brown foot seen a little from below: cream sole pad + three toe beans."""
    g = f'<g transform="rotate({f(rot)} {f(x)} {f(y)})">'
    g += ell(x, y, rx, ry, filled(G['darkHi'] if far else G['dark'], G['darkLn'], LW))
    if not far:
        g += ell(x + rx * 0.12, y + ry * 0.05, rx * 0.5, ry * 0.48, f'fill="{G["pad"]}"')
        for k in (-1, 0, 1):
            g += circ(x + rx * 0.68, y + k * ry * 0.48, ry * 0.2, f'fill="{G["pad"]}"')
    g += '</g>'
    return g


def brush(x, y, ang, L=34, s=1.0):
    """Tiny dig brush held at (x, y): wooden handle toward ang (deg), metal ferrule, cream bristles at the end."""
    a = math.radians(ang)
    ca, sa = math.cos(a), math.sin(a)
    p = lambda t: (x + ca * L * t * s, y + sa * L * t * s)
    g = ''
    h0, h1 = p(-0.25), p(0.62)
    g += path(f'M{f(h0[0])},{f(h0[1])} L{f(h1[0])},{f(h1[1])}', stroke(G['woodDk'], 9.5 * s))
    g += path(f'M{f(h0[0])},{f(h0[1])} L{f(h1[0])},{f(h1[1])}', stroke(G['wood'], 5 * s))
    f0, f1 = p(0.62), p(0.78)
    g += path(f'M{f(f0[0])},{f(f0[1])} L{f(f1[0])},{f(f1[1])}', stroke(G['line'], 12 * s))
    g += path(f'M{f(f0[0])},{f(f0[1])} L{f(f1[0])},{f(f1[1])}', stroke(G['metal'], 7.6 * s))
    # bristle fan
    nx, ny = -sa, ca
    b0, b1 = p(0.78), p(1.08)
    w0, w1 = 4.6 * s, 7.4 * s
    d = (f'M{f(b0[0] + nx * w0)},{f(b0[1] + ny * w0)} L{f(b1[0] + nx * w1)},{f(b1[1] + ny * w1)} '
         f'Q{f(b1[0] + ca * 3 * s)},{f(b1[1] + sa * 3 * s)} {f(b1[0] - nx * w1)},{f(b1[1] - ny * w1)} '
         f'L{f(b0[0] - nx * w0)},{f(b0[1] - ny * w0)} Z')
    g += path(d, filled(G['bristle'], G['line'], 3 * s))
    for k in (-0.45, 0.45):
        q0, q1 = (b0[0] + nx * w0 * k, b0[1] + ny * w0 * k), (b1[0] + nx * w1 * k * 0.9, b1[1] + ny * w1 * k * 0.9)
        g += path(f'M{f(q0[0])},{f(q0[1])} L{f(q1[0])},{f(q1[1])}', stroke(G['bristleSh'], 1.8 * s))
    return g


# ======================================================================= BODY (0 0 256 256)
# chubby round panda torso, neck top under the head (socket 128,118), right shoulder (152,136) inside the right edge
TORSO_D = ('M128,110 C150,110 162,124 165,142 C169,162 184,180 184,206 C184,234 162,248 128,248 '
           'C94,248 72,234 72,206 C72,180 87,162 91,142 C94,124 106,110 128,110 Z')
# black-brown shoulder saddle: on the LEFT (back) side, joining the near arm; the right shoulder stays white
SADDLE_D = 'M56,112 L124,108 C118,128 110,142 104,160 C98,178 88,188 60,196 Z'


def torso(uid):
    """Torso with saddle, cel shade, belly; identical in every frame (clipPath id = uid + 't')."""
    defs = f'<clipPath id="{uid}t"><path d="{TORSO_D}"/></clipPath>'
    g = path(TORSO_D, filled(G['white'], G['line'], LW))
    g += f'<g clip-path="url(#{uid}t)">'
    g += path('M166,122 C176,164 190,204 176,236 C164,252 120,258 96,254 C142,244 168,220 164,182 Z', f'fill="{G["whiteSh"]}"')
    g += path(SADDLE_D, f'fill="{G["dark"]}"')
    g += ell(84, 140, 6, 13, f'fill="{G["darkHi"]}" opacity="0.8" transform="rotate(22 84 140)"')
    g += ell(146, 208, 24, 30, f'fill="{G["hi"]}" opacity="0.55"')
    g += '</g>'
    g += path(TORSO_D, f'fill="none" stroke="{G["line"]}" stroke-width="{f(LW)}" stroke-linejoin="round"')
    g += path('M142,214 q3,3 6,0', stroke(G['pawLn'], 2.2) + ' opacity="0.6"')
    return defs, g


def body_parts(pose, uid):
    defs, tg = torso(uid)
    g = ''
    if pose == 'sit':
        # far leg (behind), torso, near leg, near (left) arm resting on the knee holding the brush
        g += dlimb([(150, 226), (190, 204), (204, 232)], 27, far=True)
        g += foot(210, 233, 13, 10, 76, far=True)
        g += tg
        g += dlimb([(110, 230), (176, 222), (192, 238)], 31)
        g += foot(200, 236, 15, 12, -6)
        g += dlimb([(96, 146), (88, 196), (126, 214)], 21)
        g += brush(132, 213, -58, 36)
        g += paw(132, 214, 11.5, 15, grip=True)
    elif pose == 'hop':
        # crouched jump: knees tucked up, feet under, near arm up and out with the brush ("wheee")
        g += dlimb([(150, 224), (186, 194), (184, 228)], 27, far=True)
        g += foot(190, 232, 12, 9.5, 60, far=True)
        g += tg
        g += dlimb([(112, 228), (172, 202), (166, 236)], 31)
        g += foot(172, 240, 14, 11, -20)
        g += dlimb([(98, 144), (66, 134), (48, 104)], 21)
        g += brush(44, 98, -110, 36)
        g += paw(44, 99, 11.5, -125, grip=True)
    elif pose == 'hang':
        # both arms up to the rope (paws stacked on the rope at the hand point), legs dangling
        g += dlimb([(150, 138), (200, 72), (136, 10)], 19, far=True)
        g += dlimb([(100, 144), (50, 76), (122, 28)], 21)
        g += dlimb([(146, 228), (160, 240), (170, 248)], 25, far=True)
        g += foot(174, 249, 12, 9, 40, far=True)
        g += tg
        g += dlimb([(116, 232), (140, 240), (152, 246)], 28)
        g += foot(156, 247, 14, 10.5, 36)
        g += paw(131, 8, 11, -10, far=True, grip=True)
        g += paw(125, 26, 11.5, -10, grip=True)
    elif pose == 'title':
        # hanging below the near paw (drawn separately), legs dangling
        g += dlimb([(146, 228), (160, 242), (170, 250)], 25, far=True)
        g += foot(174, 251, 12, 9, 40, far=True)
        g += tg
        g += dlimb([(116, 232), (140, 242), (150, 250)], 28)
        g += foot(154, 250, 14, 10.5, 36)
    return defs, g


def gen_body():
    for pose in ('sit', 'hop', 'hang'):
        d, g = body_parts(pose, 'b' + pose[:2])
        write(f'characters/popo_body_{pose}.svg', svg(256, 256, g, d))


# ======================================================================= HEAD (0 0 192 192)
SKULL_D = ell_d(98, 112, 70, 62)
PATCH_N = (82, 114, 20, 25, 30)      # cx, cy, rx, ry, rotation (deg): teardrop slanting down-outward
PATCH_F = (136, 109, 15.5, 22, -24)
EYE_N = (85, 111, 10.5, 11.5)
EYE_F = (135, 107, 8.5, 10.5)


def ear(cx, cy, r, far=False):
    g = circ(cx, cy, r, filled(G['darkHi'] if far else G['dark'], G['darkLn'], LWH))
    if not far:
        g += circ(cx - r * 0.18, cy - r * 0.2, r * 0.42, f'fill="{G["darkHi"]}" opacity="0.9"')
    return g


def patch(p):
    cx, cy, rx, ry, rot = p
    # teardrop: an egg with the narrow end pointing down-outward (rotated)
    d = (f'M{f(cx)},{f(cy - ry)} C{f(cx + rx * 1.15)},{f(cy - ry)} {f(cx + rx * 1.05)},{f(cy + ry * 0.55)} {f(cx)},{f(cy + ry)} '
         f'C{f(cx - rx * 1.05)},{f(cy + ry * 0.55)} {f(cx - rx * 1.15)},{f(cy - ry)} {f(cx)},{f(cy - ry)} Z')
    return path(d, f'fill="{G["dark"]}" transform="rotate({f(rot)} {f(cx)} {f(cy)})"')


def hat(uid):
    """Sand explorer hat with a teal band, tipped back a little; sits on the crown between the ears."""
    dome = 'M58,62 C56,30 78,16 102,16 C128,16 148,30 146,60 C130,66 74,68 58,62 Z'
    g = f'<g transform="rotate(-7 102 60)">'
    g += ell(102, 62, 60, 12, filled(G['hatSh'], G['hatLn'], LWH * 0.85))           # brim
    g += ell(104, 60, 50, 7, f'fill="{G["hat"]}"')
    g += path(dome, filled(G['hat'], G['hatLn'], LWH * 0.85))
    g += f'<clipPath id="{uid}d"><path d="{dome}"/></clipPath>'
    g += f'<g clip-path="url(#{uid}d)">'
    g += path('M140,20 C152,40 150,56 146,64 L120,70 C134,56 138,38 132,20 Z', f'fill="{G["hatSh"]}"')
    g += path('M50,46 C80,54 124,54 156,44 L156,66 L50,66 Z', f'fill="{G["band"]}"')
    g += path('M50,46 C80,54 124,54 156,44', stroke(G['bandDk'], 2.6))
    g += ell(80, 30, 11, 6, f'fill="{G["hatHi"]}" opacity="0.9" transform="rotate(-30 80 30)"')
    g += '</g>'
    g += path(dome, f'fill="none" stroke="{G["hatLn"]}" stroke-width="{f(LWH * 0.85)}" stroke-linejoin="round"')
    g += circ(102, 17, 4.6, filled(G['hatSh'], G['hatLn'], 2.6))          # little top button
    g += '</g>'
    return g


def eye_open(e, look=(1.5, -1.0), wide=1.0):
    """Big shiny eye inside the dark patch: a cream ring so it reads, dark pupil, two catch-lights."""
    cx, cy, rx, ry = e
    rx, ry = rx * wide, ry * wide
    px, py = cx + look[0] * 0.5, cy + look[1] * 0.5
    g = ell(px, py, rx, ry, f'fill="{G["hi"]}"')
    g += ell(px + look[0] * 0.55, py + look[1] * 0.55, rx * 0.8, ry * 0.82, f'fill="{G["eye"]}"')
    g += ell(px + look[0] * 0.55 - rx * 0.28, py + look[1] * 0.55 - ry * 0.32, rx * 0.36, ry * 0.3, f'fill="{G["hi"]}"')
    g += circ(px + look[0] * 0.55 + rx * 0.3, py + look[1] * 0.55 + ry * 0.36, rx * 0.15, f'fill="{G["hi"]}" opacity="0.9"')
    return g


def eye_closed(e, kind):
    cx, cy, rx, ry = e
    w = rx * 1.05
    if kind == 'happy':   # ^ ^
        d = f'M{f(cx - w)},{f(cy + 5)} Q{f(cx)},{f(cy - 12)} {f(cx + w)},{f(cy + 5)}'
    else:                 # closed lids (gentle down curve)
        d = f'M{f(cx - w)},{f(cy)} Q{f(cx)},{f(cy + 8)} {f(cx + w)},{f(cy)}'
    return path(d, stroke(G['hi'], 4.6))


def brow(p, up=0.0, tilt=0.0):
    cx, cy, rx, ry, rot = p
    y = cy - ry - 8 - up
    hw = rx * 0.75
    return path(f'M{f(cx - hw)},{f(y + tilt)} Q{f(cx)},{f(y - 4)} {f(cx + hw)},{f(y - tilt)}', stroke(G['dark'], 5.6))


def nose():
    d = 'M114,128 C114,123 132,122 132,127 C132,132 126,136 123,136 C120,136 114,132 114,128 Z'
    return path(d, filled(G['dark'], G['darkLn'], 2.2)) + ell(119, 127, 3.2, 1.6, f'fill="{G["darkHi"]}"')


def mouth(kind):
    ln = G['line']
    if kind == 'smile':   # little panda "w"
        return path('M111,143 Q117,150 123,142 Q129,150 136,142', stroke(ln, 3.4)) + path('M123,136 L123,142', stroke(ln, 3))
    if kind == 'talk':
        return (path('M123,136 L123,140', stroke(ln, 3)) + ell(123, 149, 8, 8.5, filled(G['mouth'], ln, 3.2)) +
                ell(123, 153, 5, 3, f'fill="{G["tongue"]}"'))
    if kind == 'big':     # happy: open D smile
        d = 'M106,141 C109,162 137,162 140,140 C129,144 117,144 106,141 Z'
        return (path(d, filled(G['mouth'], ln, 3.4)) +
                path('M113,154 C117,149 129,149 134,153 C128,159 118,159 113,154 Z', f'fill="{G["tongue"]}"'))
    if kind == 'cheer':   # wide open laugh
        d = 'M103,139 C103,170 143,170 144,137 C130,143 116,143 103,139 Z'
        return (path(d, filled(G['mouth'], ln, 3.4)) +
                path('M111,158 C116,150 130,150 136,156 C129,164 117,165 111,158 Z', f'fill="{G["tongue"]}"'))
    if kind == 'hmm':     # mouth pushed to one side
        return path('M120,148 Q130,150 138,143', stroke(ln, 3.4))
    if kind == 'o':
        return ell(124, 149, 5, 6, filled(G['mouth'], ln, 3))
    return ''


def cheeks(k=1.0):
    return (ell(70, 141, 10 * k, 6.5 * k, f'fill="{G["cheek"]}" opacity="0.9"') +
            ell(152, 134, 7 * k, 5 * k, f'fill="{G["cheek"]}" opacity="0.85"'))


def head_parts(face, uid, cheek=1.0, brows=''):
    defs = f'<clipPath id="{uid}s"><path d="{SKULL_D}"/></clipPath>'
    g = ''
    g += ear(160, 60, 19, far=True)
    g += ear(40, 70, 22)
    g += path(SKULL_D, filled(G['white'], G['line'], LWH))
    g += f'<g clip-path="url(#{uid}s)">'
    g += path('M170,96 C172,150 132,186 60,180 L60,196 L196,196 L196,96 Z', f'fill="{G["whiteSh"]}"')
    g += ell(118, 142, 30, 21, f'fill="{G["hi"]}"')                               # muzzle
    g += '</g>'
    g += path(SKULL_D, f'fill="none" stroke="{G["line"]}" stroke-width="{f(LWH)}"')
    g += patch(PATCH_N) + patch(PATCH_F)
    g += hat(uid)
    g += cheeks(cheek)
    g += nose()
    g += brows
    g += face
    return defs, g


HEAD_POSES = {
    'idle':  (eye_open(EYE_N) + eye_open(EYE_F) + mouth('smile'), 1.0, ''),
    'blink': (eye_closed(EYE_N, 'blink') + eye_closed(EYE_F, 'blink') + mouth('smile'), 1.0, ''),
    'talk':  (eye_open(EYE_N) + eye_open(EYE_F) + mouth('talk'), 1.0, ''),
    'happy': (eye_open(EYE_N, (1.5, -1), 1.1) + eye_open(EYE_F, (1.5, -1), 1.1) + mouth('big'), 1.2, ''),
    'cheer': (eye_closed(EYE_N, 'happy') + eye_closed(EYE_F, 'happy') + mouth('cheer'), 1.3, ''),
    'think': (eye_open(EYE_N, (4, -5)) + eye_open(EYE_F, (4, -5)) + mouth('hmm'), 1.0, brow(PATCH_F, 3, 2.5)),
    'oops':  (eye_open(EYE_N, (0.5, 0), 1.12) + eye_open(EYE_F, (0.5, 0), 1.12) + mouth('o'), 1.0,
              brow(PATCH_N, 2, 3) + brow(PATCH_F, 4, -3)),
}


def gen_head():
    for name, (face, ck, br) in HEAD_POSES.items():
        d, g = head_parts(face, 'h' + name[:2], ck, br)
        write(f'characters/popo_head_{name}.svg', svg(192, 192, g, d))


# ======================================================================= ARM (python port of popo_art.js)
def arm_svg(sx, sy, ang, ln, s, point=False):
    """Code arm (as SP.PopoArt.drawArm) in body units × s."""
    dx, dy = math.cos(ang), math.sin(ang)
    nx, ny = -dy, dx
    if ny < -0.3:
        nx, ny = -nx, -ny
    up = max(0.0, min(1.0, (-dy - 0.45) / 0.5))
    bend = 0.14 * ln * (1 + 1.3 * up)
    ex, ey = sx + dx * ln * 0.5 + nx * bend * 2, sy + dy * ln * 0.5 + ny * bend * 2
    hx, hy = sx + dx * ln, sy + dy * ln
    g = dlimb([(sx, sy), (ex, ey), (hx, hy)], 20 * s, lw=LW * s)
    g += paw(hx, hy, 11 * s, math.degrees(ang), lw=LW * s)
    return g


# ======================================================================= TITLE (0 0 320 480)
def rope_svg(d, w=7):
    return (path(d, stroke(G['ropeDk'], w + 4)) + path(d, stroke(G['rope'], w)) +
            path(d, stroke(G['ropeDk'], w * 0.3) + f' stroke-dasharray="{f(w * 0.6)} {f(w * 1.1)}" opacity="0.7"'))


def head_group(face, uid, cx, cy, scale, rot=0.0, cheek=1.0, brows=''):
    """Head svg content placed with its joint at (cx, cy), scale = px per head unit."""
    d, g = head_parts(face, uid, cheek, brows)
    return d, (f'<g transform="translate({f(cx)},{f(cy)}) rotate({f(rot)}) scale({f(scale)}) '
               f'translate({-JOINT[0]},{-JOINT[1]})">{g}</g>')


def gen_title():
    s = 1.1                                # px per body unit
    ox, oy = 150 - 128 * s, 262 - 118 * s  # body box origin (socket at 150,262)
    W = lambda bx, by: (ox + bx * s, oy + by * s)
    defs, body = body_parts('title', 'tt')
    hd, head = head_group(eye_open(EYE_N, (1.5, -1), 1.1) + eye_open(EYE_F, (1.5, -1), 1.1) + mouth('big'),
                          'th', 150, 262, HK * s, -4, 1.2)
    grip = W(74, 18)
    # rope from the top-left join point down to the near paw, a short loose end below the paw
    g = rope_svg(f'M38,14 Q{f(grip[0] - 30)},{f(grip[1] * 0.45)} {f(grip[0])},{f(grip[1])}')
    g += f'<g transform="translate({f(ox)},{f(oy)}) scale({f(s)})">{body}</g>'
    g += rope_svg(f'M{f(grip[0])},{f(grip[1])} Q{f(grip[0] + 4)},{f(grip[1] + 30)} {f(grip[0] - 6)},{f(grip[1] + 52)}', 6)
    # near arm up to the rope (behind the head)
    g += dlimb([W(98, 144), W(60, 80), grip], 21 * s, lw=LW * s)
    g += paw(grip[0], grip[1], 11.5 * s, -80, grip=True, lw=LW * s)
    g += head
    # far (right) arm waving the brush
    sh = W(152, 136)
    ang = -0.75
    hx, hy = sh[0] + math.cos(ang) * 92 * s, sh[1] + math.sin(ang) * 92 * s
    g += brush(hx, hy, -70, 40)
    g += arm_svg(sh[0], sh[1], ang, 92 * s, s)
    g += path(f'M{f(hx + 22)},{f(hy - 10)} q8,6 4,16 M{f(hx + 30)},{f(hy - 18)} q12,10 6,26',
              stroke('#FFFFFF', 3.4) + ' opacity="0.9"')
    write('characters/popo_title.svg', svg(320, 480, g, defs + hd))


# ======================================================================= DINOS
D = {'teal': '#5BB8B0', 'tealSh': '#4398A0', 'tealHi': '#8FD6CF', 'belly': '#CFEFE6',
     'wing': '#F4B98A', 'wingSh': '#E59A6C', 'wingVein': '#D98758',
     'beak': '#F7CF6E', 'beakSh': '#E2AE48', 'crest': '#F29A8C', 'crestSh': '#D9786B',
     'orange': '#F2A25C', 'orangeSh': '#DB8640', 'orangeHi': '#F8C089', 'cream': '#FCEBCB', 'creamSh': '#EED3A3',
     'spot': '#E58E47', 'horn': '#FFF6E2', 'frillDot': '#9ED9CF',
     'fly': '#4FA9D9', 'flySh': '#3586B5', 'flyHi': '#9ED6F2', 'flyWing': '#E3F5FF', 'flyWingLn': '#7DBEDF', 'flyEye': '#2E6C9A'}
DL = G['line']


def toon_eye(cx, cy, r, look=(0.6, -0.3)):
    g = circ(cx, cy, r, filled(G['hi'], DL, 2.4))
    g += circ(cx + look[0] * r * 0.35, cy + look[1] * r * 0.35, r * 0.68, f'fill="{G["eye"]}"')
    g += circ(cx + look[0] * r * 0.35 - r * 0.25, cy + look[1] * r * 0.35 - r * 0.28, r * 0.26, f'fill="{G["hi"]}"')
    g += circ(cx + look[0] * r * 0.35 + r * 0.24, cy + look[1] * r * 0.35 + r * 0.26, r * 0.11, f'fill="{G["hi"]}"')
    return g


def wing(sx, sy, wx, wy, tx, ty, back, up, lw):
    """Pterosaur wing: teal arm bone shoulder→wrist→tip as the leading edge, peach membrane scalloped back to the body."""
    bx, by = back
    # trailing edge: tip → scallops → body
    mx1, my1 = tx + (bx - tx) * 0.33, ty + (by - ty) * 0.33
    mx2, my2 = tx + (bx - tx) * 0.66, ty + (by - ty) * 0.66
    sg = 1 if up else -1
    bow = 15          # trailing edge always bulges down: a full, soft membrane
    d = (f'M{f(sx)},{f(sy)} Q{f(wx)},{f(wy - 4 * sg)} {f(wx)},{f(wy)} L{f(tx)},{f(ty)} '
         f'Q{f((tx + mx1) / 2 + bow * 0.4)},{f((ty + my1) / 2 + bow)} {f(mx1)},{f(my1)} '
         f'Q{f((mx1 + mx2) / 2 + bow * 0.4)},{f((my1 + my2) / 2 + bow)} {f(mx2)},{f(my2)} '
         f'Q{f((mx2 + bx) / 2 + bow * 0.4)},{f((my2 + by) / 2 + bow)} {f(bx)},{f(by)} Z')
    g = path(d, filled(D['wing'], DL, lw))
    # veins: from the wrist fanning into the membrane
    for t in (0.3, 0.62):
        vx, vy = tx + (bx - tx) * t, ty + (by - ty) * t
        g += path(f'M{f(wx)},{f(wy)} Q{f((wx + vx) / 2)},{f((wy + vy) / 2 + 3 * sg)} {f(vx)},{f(vy - 3 * sg)}',
                  stroke(D['wingVein'], 2) + ' opacity="0.6"')
    # leading-edge arm
    g += path(f'M{f(sx)},{f(sy)} Q{f((sx + wx) / 2)},{f((sy + wy) / 2 - 6 * sg)} {f(wx)},{f(wy)} L{f(tx)},{f(ty)}',
              stroke(DL, 9 + 2 * lw)) + \
        path(f'M{f(sx)},{f(sy)} Q{f((sx + wx) / 2)},{f((sy + wy) / 2 - 6 * sg)} {f(wx)},{f(wy)} L{f(tx)},{f(ty)}',
             stroke(D['teal'], 9))
    # tiny 3-finger thumb claw nub at the wrist (rounded, harmless)
    g += circ(wx, wy, 5.5, filled(D['tealHi'], DL, 2.4))
    return g


def ptero_head(cx, cy, r, lw, flap=False, rot=0.0):
    """Round head facing right, long smooth toothless beak, soft backward crest."""
    g = f'<g transform="rotate({f(rot)} {f(cx)} {f(cy)})">'
    crest = (f'M{f(cx - r * 0.2)},{f(cy - r * 0.85)} C{f(cx - r * 1.2)},{f(cy - r * 1.6)} {f(cx - r * 2.1)},{f(cy - r * 1.5)} '
             f'{f(cx - r * 2.0)},{f(cy - r * 1.05)} C{f(cx - r * 1.5)},{f(cy - r * 0.8)} {f(cx - r * 0.9)},{f(cy - r * 0.4)} '
             f'{f(cx - r * 0.6)},{f(cy - r * 0.2)} Z')
    g += path(crest, filled(D['crest'], DL, lw))
    g += path(f'M{f(cx - r * 1.85)},{f(cy - r * 1.2)} C{f(cx - r * 1.4)},{f(cy - r * 1.1)} {f(cx - r * 0.9)},{f(cy - r * 0.7)} '
              f'{f(cx - r * 0.6)},{f(cy - r * 0.45)}', stroke(D['crestSh'], 2.2) + ' opacity="0.8"')
    beak = (f'M{f(cx + r * 0.55)},{f(cy - r * 0.35)} C{f(cx + r * 1.3)},{f(cy - r * 0.45)} {f(cx + r * 2.05)},{f(cy - r * 0.05)} '
            f'{f(cx + r * 2.1)},{f(cy + r * 0.2)} C{f(cx + r * 2.12)},{f(cy + r * 0.42)} {f(cx + r * 1.9)},{f(cy + r * 0.5)} '
            f'{f(cx + r * 1.55)},{f(cy + r * 0.48)} C{f(cx + r * 1.1)},{f(cy + r * 0.46)} {f(cx + r * 0.7)},{f(cy + r * 0.5)} '
            f'{f(cx + r * 0.45)},{f(cy + r * 0.45)} Z')
    g += path(beak, filled(D['beak'], DL, lw))
    g += path(f'M{f(cx + r * 0.6)},{f(cy + r * 0.2)} C{f(cx + r * 1.2)},{f(cy + r * 0.18)} {f(cx + r * 1.7)},{f(cy + r * 0.22)} '
              f'{f(cx + r * 2.0)},{f(cy + r * 0.3)}', stroke(D['beakSh'], 2.2))
    g += circ(cx, cy, r, filled(D['teal'], DL, lw))
    g += ell(cx - r * 0.35, cy - r * 0.45, r * 0.34, r * 0.2, f'fill="{D["tealHi"]}" opacity="0.8" '
             f'transform="rotate(-30 {f(cx - r * 0.35)} {f(cy - r * 0.45)})"')
    g += toon_eye(cx + r * 0.22, cy - r * 0.1, r * 0.36)
    g += ell(cx + r * 0.1, cy + r * 0.45, r * 0.24, r * 0.15, f'fill="{G["cheek"]}" opacity="0.9"')
    # smile along the beak root
    g += path(f'M{f(cx + r * 0.42)},{f(cy + r * 0.36)} q{f(r * 0.14)},{f(r * 0.16)} {f(r * 0.3)},{f(r * 0.04)}',
              stroke(DL, 2.2))
    g += '</g>'
    return g


def ptero(flap):
    lw = 3.6
    g = ''
    cx, cy = 128, 104
    fx, fy = PTERO_FEET
    # wings (behind the body)
    for sgn in (-1, 1):
        X = lambda x: cx + sgn * x
        if not flap:
            g += wing(X(18), cy - 14, X(64), cy - 60, X(122), cy - 46, (X(22), cy + 24), True, lw)
        else:
            g += wing(X(18), cy - 12, X(70), cy + 2, X(118), cy + 44, (X(22), cy + 26), False, lw)
    # little tail
    g += path(f'M{cx - 4},{cy + 30} Q{cx - 2},{cy + 48} {cx + 6},{cy + 50} Q{cx + 8},{cy + 40} {cx + 6},{cy + 30} Z',
              filled(D['tealSh'], DL, lw))
    # legs down to the knot
    for lx in (-1, 1):
        g += limb([(cx + lx * 11, cy + 28), (cx + lx * 12, cy + 40), (fx + lx * 7, fy - 12)], 8, D['tealSh'], DL, 3)
    # rope knot: a little rope coil held by both feet; the rope leaves its bottom at the feet anchor
    g += ell(fx, fy - 7, 9, 7.5, filled(G['rope'], G['ropeDk'], 3))
    g += path(f'M{fx - 7},{fy - 9} Q{fx},{fy - 4} {fx + 7},{fy - 9} M{fx - 6},{fy - 4} Q{fx},{fy + 1} {fx + 6},{fy - 4}',
              stroke(G['ropeDk'], 1.8) + ' opacity="0.8"')
    g += path(f'M{fx},{fy - 2} L{fx},{fy}', stroke(G['ropeDk'], 6)) + path(f'M{fx},{fy - 2} L{fx},{fy}', stroke(G['rope'], 3))
    for lx in (-1, 1):   # toes wrapped round the knot
        x0 = fx + lx * 7
        g += path(f'M{f(x0 - 5)},{fy - 14} Q{f(x0)},{fy - 6} {f(x0 + 5)},{fy - 13}', stroke(DL, 6)) + \
            path(f'M{f(x0 - 5)},{fy - 14} Q{f(x0)},{fy - 6} {f(x0 + 5)},{fy - 13}', stroke(D['beak'], 3))
    # round body
    g += ell(cx, cy, 30, 34, filled(D['teal'], DL, lw))
    g += ell(cx + 4, cy + 8, 18, 22, f'fill="{D["belly"]}"')
    g += path(f'M{cx + 22},{cy - 18} C{cx + 30},{cy} {cx + 26},{cy + 22} {cx + 10},{cy + 32} C{cx + 20},{cy + 18} {cx + 22},{cy} {cx + 18},{cy - 18} Z',
              f'fill="{D["tealSh"]}" opacity="0.6"')
    g += ell(cx - 14, cy - 18, 6, 9, f'fill="{D["tealHi"]}" opacity="0.8" transform="rotate(25 {cx - 14} {cy - 18})"')
    # head above, looking down-right at its passenger (a friendly tilt)
    g += ptero_head(cx + 8, cy - 48, 22, lw, flap, 8 if flap else 4)
    return g


def gen_ptero():
    note = (f'<!-- carrier pterosaur (Bao\'s Dino Stones, artist A). viewBox 256x192. FEET ANCHOR = ({PTERO_FEET[0]},'
            f'{PTERO_FEET[1]}) px: the rope leaves the knot in its feet here, straight down. Same in ptero_flap.svg. -->')
    for name, flap in (('ptero', False), ('ptero_flap', True)):
        s = svg(256, 192, ptero(flap))
        write(f'characters/{name}.svg', note + '\n' + s)


def ptero_baby(flap):
    lw = 3.2
    g = ''
    cx, cy = 60, 88
    if flap:   # both wings raised, spread behind
        g += wing(cx - 8, cy - 10, cx - 30, cy - 46, cx - 56, cy - 44, (cx - 12, cy + 6), True, lw)
        g += wing(cx + 6, cy - 12, cx + 26, cy - 52, cx + 50, cy - 56, (cx + 12, cy + 2), True, lw)
    # legs + feet at (64,124)
    for lx in (-6, 8):
        g += limb([(cx + lx, cy + 18), (cx + lx + 2, cy + 28), (64 + lx, 118)], 6.5, D['tealSh'], DL, 2.8)
        g += path(f'M{60 + lx},123 L{64 + lx},118 L{69 + lx},123', stroke(DL, 5.5)) + \
            path(f'M{60 + lx},123 L{64 + lx},118 L{69 + lx},123', stroke(D['beak'], 2.6))
    g += path(f'M{cx - 20},{cy + 10} Q{cx - 36},{cy + 20} {cx - 40},{cy + 26} Q{cx - 28},{cy + 26} {cx - 16},{cy + 20} Z',
              filled(D['tealSh'], DL, lw))
    g += ell(cx, cy, 24, 26, filled(D['teal'], DL, lw))
    g += ell(cx + 6, cy + 6, 13, 16, f'fill="{D["belly"]}"')
    if not flap:   # folded wing on the side
        g += path(f'M{cx - 18},{cy - 12} C{cx - 4},{cy - 20} {cx + 8},{cy - 4} {cx + 2},{cy + 14} C{cx - 6},{cy + 20} {cx - 18},{cy + 14} {cx - 20},{cy + 2} Z',
                  filled(D['wing'], DL, lw))
        g += path(f'M{cx - 14},{cy - 10} C{cx - 4},{cy - 14} {cx + 4},{cy - 4} {cx + 1},{cy + 10}', stroke(D['teal'], 5))
    g += ptero_head(cx + 10, cy - 34, 18, lw, flap, -4 if flap else 0)
    return g


def gen_ptero_baby():
    write('characters/ptero_baby.svg', svg(128, 128, ptero_baby(False)))
    write('characters/ptero_baby_flap.svg', svg(128, 128, ptero_baby(True)))


def trike(hop):
    lw = 3.6
    g = ''
    rot = -9 if hop else 0
    if not hop:
        legs = [((60, 96), (60, 124), True), ((126, 96), (128, 124), True), ((48, 100), (44, 124), False), ((112, 100), (112, 124), False)]
    else:   # mid-hop: front legs reach forward, back legs push back
        legs = [((62, 96), (50, 118), True), ((124, 94), (140, 112), True), ((48, 100), (30, 116), False), ((112, 98), (124, 118), False)]
    # far legs
    for (a, b, far) in legs:
        if far:
            g += limb([a, b], 18, D['orangeSh'], DL, lw) + ell(b[0], b[1] - 3, 10, 5, f'fill="{D["creamSh"]}" stroke="{DL}" stroke-width="2.4"')
    g += f'<g transform="rotate({rot} 96 90)">'
    # tail
    g += path('M50,72 C34,74 18,82 8,92 C20,96 36,96 54,92 Z', filled(D['orange'], DL, lw))
    # body
    g += ell(88, 82, 50, 32, filled(D['orange'], DL, lw))
    g += path('M60,96 C76,112 112,114 128,98 C118,104 80,106 60,96 Z', f'fill="{D["orangeHi"]}"')
    g += path('M130,70 C140,96 120,112 92,114 C118,104 130,90 124,70 Z', f'fill="{D["orangeSh"]}" opacity="0.7"')
    for (x, y, r) in ((70, 62, 6), (88, 56, 7.5), (106, 60, 5.5), (60, 76, 4)):
        g += circ(x, y, r, f'fill="{D["spot"]}"')
    g += ell(66, 64, 10, 5, f'fill="{D["orangeHi"]}" opacity="0.8" transform="rotate(-20 66 64)"')
    # frill: a cream scalloped fan behind the head
    fcx, fcy = 134, 58
    pts = []
    for i in range(9):
        a = math.radians(150 + i * 22.5)
        pts.append((fcx + 38 * math.cos(a), fcy + 38 * math.sin(a)))
    d = f'M{f(fcx)},{f(fcy + 26)} L{f(pts[0][0])},{f(pts[0][1])}'
    for i in range(1, len(pts)):
        mx, my = (pts[i - 1][0] + pts[i][0]) / 2, (pts[i - 1][1] + pts[i][1]) / 2
        ox, oy = mx - fcx, my - fcy
        ol = math.hypot(ox, oy)
        d += f' Q{f(mx + ox / ol * 9)},{f(my + oy / ol * 9)} {f(pts[i][0])},{f(pts[i][1])}'
    d += ' Z'
    g += path(d, filled(D['cream'], DL, lw))
    for i in range(1, 8):
        a = math.radians(150 + i * 22.5)
        g += circ(fcx + 28 * math.cos(a), fcy + 28 * math.sin(a), 3.6, f'fill="{D["frillDot"]}"')
    # head + snout
    g += ell(150, 72, 28, 24, filled(D['orange'], DL, lw))
    g += ell(170, 80, 18, 14, filled(D['orange'], DL, lw))
    g += ell(150, 74, 25, 21, f'fill="{D["orange"]}"')
    g += ell(166, 86, 12, 7, f'fill="{D["orangeHi"]}"')
    # three blunt little horns (soft cream nubs)
    g += path('M180,70 C182,60 186,56 190,56 C189,62 188,68 186,74 Z', filled(D['horn'], DL, 3))
    g += path('M144,52 C142,40 146,32 152,30 C153,38 154,46 154,52 Z', filled(D['horn'], DL, 3))
    g += path('M160,52 C162,40 168,34 174,34 C172,42 170,48 168,56 Z', filled(D['horn'], DL, 3))
    g += toon_eye(158, 66, 8.5, (0.7, -0.1))
    g += ell(150, 82, 6, 4, f'fill="{G["cheek"]}" opacity="0.9"')
    g += circ(184, 79, 1.6, f'fill="{DL}"')
    if hop:
        g += path('M164,88 C168,100 182,98 184,88 C176,91 170,91 164,88 Z', filled(G['mouth'], DL, 2.6))
    else:
        g += path('M164,89 Q174,96 184,88', stroke(DL, 3))
    g += '</g>'
    for (a, b, far) in legs:
        if not far:
            g += limb([a, b], 20, D['orange'], DL, lw) + ell(b[0], b[1] - 3, 11, 5.5, f'fill="{D["cream"]}" stroke="{DL}" stroke-width="2.4"')
    return g


def gen_trike():
    write('characters/trike.svg', svg(192, 128, trike(False)))
    write('characters/trike_hop.svg', svg(192, 128, trike(True)))


def dragonfly():
    g = ''
    # four long wings (two up-back, two down-back), translucent with a vein
    for (ang, L, cx) in ((-122, 46, 64), (-58, 48, 76), (122, 46, 64), (58, 48, 76)):
        a = math.radians(ang)
        ex, ey = cx + math.cos(a) * L, 64 + math.sin(a) * L
        mx, my = (cx + ex) / 2, (64 + ey) / 2
        g += (f'<ellipse cx="{f(mx)}" cy="{f(my)}" rx="{f(L / 2)}" ry="9" transform="rotate({f(ang)} {f(mx)} {f(my)})" '
              f'fill="{D["flyWing"]}" fill-opacity="0.82" stroke="{D["flyWingLn"]}" stroke-width="2.6"/>')
        g += path(f'M{f(cx)},64 L{f(ex - math.cos(a) * 6)},{f(ey - math.sin(a) * 6)}', stroke(D['flyWingLn'], 1.6) + ' opacity="0.7"')
        g += circ(ex - math.cos(a) * 9, ey - math.sin(a) * 9, 2.6, f'fill="{D["flyHi"]}"')
    # abdomen: segmented tapering tail to the left
    for i in range(6):
        x = 50 - i * 8
        r = 6.4 - i * 0.55
        g += circ(x, 64, r, filled(D['fly'] if i % 2 == 0 else D['flySh'], DL, 2.6))
    g += ell(70, 64, 12, 10, filled(D['fly'], DL, 3))                                  # thorax
    g += ell(67, 60, 5, 3, f'fill="{D["flyHi"]}" opacity="0.9"')
    g += circ(90, 64, 13, filled(D['fly'], DL, 3))                                     # head
    for (ex, ey) in ((94, 54), (96, 72)):                                              # big round compound eyes
        g += circ(ex, ey, 8, filled(D['flyEye'], DL, 2.4))
        g += circ(ex - 2.4, ey - 2.6, 2.8, f'fill="{G["hi"]}"')
    g += path('M98,61 Q103,64 98,67', stroke(DL, 2.4))                                  # smile
    g += ell(90, 70, 3, 2, f'fill="{G["cheek"]}"')
    return g


def gen_dragonfly():
    write('characters/dragonfly.svg', svg(128, 128, dragonfly()))


# ======================================================================= STARS (0 0 64 64)
def gen_stars():
    d = rounded_star(32, 34, 28, 13.5, 0.22)
    g = path(d, filled('#FFD23F', '#C99A12', 4))
    g += path(rounded_star(32, 34, 28, 13.5, 0.22), 'fill="#F2B82A" clip-path="url(#sh)"')
    g += path(rounded_star(29, 31, 13, 6.5, 0.3), 'fill="#FFE98A" opacity="0.9"')
    g += ell(22, 22, 4, 2.4, 'fill="#FFFFFF" opacity="0.8" transform="rotate(-35 22 22)"')
    defs = '<clipPath id="sh"><path d="M32,40 L64,22 L64,64 L0,64 L0,52 Z"/></clipPath>'
    write('ui/star.svg', svg(64, 64, g, defs))
    g = path(d, filled('#E9E6DE', '#A39C90', 4))
    g += path(rounded_star(32, 34, 17, 8, 0.3), 'fill="none" stroke="#CFC9BD" stroke-width="2.4" stroke-linejoin="round"')
    write('ui/star_empty.svg', svg(64, 64, g))


# ======================================================================= ICON (0 0 512 512)
def sparkle(x, y, r, col='#FFFFFF'):
    return path(f'M{f(x)},{f(y - r)} Q{f(x)},{f(y)} {f(x + r)},{f(y)} Q{f(x)},{f(y)} {f(x)},{f(y + r)} '
                f'Q{f(x)},{f(y)} {f(x - r)},{f(y)} Q{f(x)},{f(y)} {f(x)},{f(y - r)} Z', f'fill="{col}"')


def geode(cx, cy, R):
    """A round stone cracked open: sand-grey rim, lilac crystal ring, cream centre."""
    g = ell(cx, cy, R, R * 0.92, filled('#B8A893', '#6F6252', 8))
    g += path(f'M{f(cx + R * 0.2)},{f(cy + R * 0.92)} C{f(cx + R * 0.9)},{f(cy + R * 0.7)} {f(cx + R * 1.02)},{f(cy)} '
              f'{f(cx + R * 0.86)},{f(cy - R * 0.45)} C{f(cx + R * 0.8)},{f(cy + R * 0.3)} {f(cx + R * 0.4)},{f(cy + R * 0.74)} '
              f'{f(cx + R * 0.2)},{f(cy + R * 0.92)} Z', 'fill="#8E7F6C"')
    ri = R * 0.78
    g += ell(cx, cy, ri, ri * 0.92, 'fill="#9F8AD0" stroke="#6F5BA6" stroke-width="5"')
    n = 18
    for i in range(n):   # crystal teeth pointing inward
        a0 = 2 * math.pi * i / n
        a1 = 2 * math.pi * (i + 0.5) / n
        a2 = 2 * math.pi * (i + 1) / n
        p0 = (cx + ri * math.cos(a0), cy + ri * 0.92 * math.sin(a0))
        p2 = (cx + ri * math.cos(a2), cy + ri * 0.92 * math.sin(a2))
        rt = ri * (0.6 if i % 2 else 0.66)
        p1 = (cx + rt * math.cos(a1), cy + rt * 0.92 * math.sin(a1))
        col = '#C9B6E8' if i % 3 else '#DCCDF3'
        g += path(poly([p0, p1, p2]), f'fill="{col}" stroke="#8C77C2" stroke-width="2" stroke-linejoin="round"')
    g += ell(cx, cy, ri * 0.6, ri * 0.55, 'fill="#FFF6E4" stroke="#C9B6E8" stroke-width="4"')
    g += ell(cx - R * 0.45, cy - R * 0.55, R * 0.16, R * 0.08, 'fill="#D9CCB8" transform="rotate(-35 {} {})"'.format(
        f(cx - R * 0.45), f(cy - R * 0.55)))
    return g


def gen_icon():
    defs = ('<linearGradient id="ib" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8FD3D0"/>'
            '<stop offset="0.62" stop-color="#CDEBD9"/><stop offset="0.63" stop-color="#E9CF98"/>'
            '<stop offset="1" stop-color="#D7B477"/></linearGradient>')
    g = '<rect x="0" y="0" width="512" height="512" fill="url(#ib)"/>'
    # far mesas + a fern, calm
    g += path('M0,318 L0,250 Q40,236 80,250 L120,232 Q170,226 196,244 L250,240 L250,318 Z', 'fill="#A8C9B4"')
    g += path('M300,318 L320,236 Q380,220 430,238 L512,226 L512,318 Z', 'fill="#B5D2BE"')
    g += ell(256, 470, 300, 60, 'fill="#C9A466" opacity="0.5"')
    g += '<g transform="translate(256,256) scale(0.9) translate(-256,-256)">'
    # the geode, right, held up
    g += geode(372, 338, 128)
    # a red star inside the geode (an answer face)
    g += path(rounded_star(372, 336, 44, 21, 0.22), filled('#E84A4A', '#A8282E', 5))
    g += ell(359, 318, 9, 4.5, 'fill="#FFFFFF" opacity="0.7" transform="rotate(-35 359 318)"')
    # Bao's head (left), big and happy
    hd, head = head_group(eye_open(EYE_N, (3, -1), 1.12) + eye_open(EYE_F, (3, -1), 1.12) + mouth('big'),
                          'ic', 150, 500, 1.86, -8, 1.25)
    defs += hd
    g += head
    # Bao's paws holding the geode edge
    g += paw(258, 352, 25, -10, lw=6)
    g += paw(268, 418, 25, 10, lw=6)
    g += '</g>'
    for (x, y, r) in ((470, 168, 22), (430, 120, 11), (292, 186, 14), (490, 236, 9), (210, 74, 10)):
        g += sparkle(x, y, r, '#FFFFFF')
    g += sparkle(470, 168, 9, '#FFE98A')
    write('icon.svg', svg(512, 512, g, defs))


def main():
    # remove leftovers of the monkey / giraffe games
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
