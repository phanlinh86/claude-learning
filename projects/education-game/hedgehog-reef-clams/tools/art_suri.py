#!/usr/bin/env python3
"""Character / UI art generator for Suri's Clam Pairs (character artist A). 100 % original art.

Writes (relative to game/assets/default/):
  characters/suri_body_{sit,hop,hang}.svg   0 0 256 256
        Suri the little hedgehog girl: hazel-brown back with soft rounded spine tufts, cream belly, sea-glass swim vest
        (quilted, a strap with a brass buckle, a cream star badge), teal flipper fins on her feet. 3/4 view facing RIGHT,
        no head, no right (pointing) arm, no tail (code draws the pointing arm + the tiny tail).
        The torso path is byte-identical in every frame.
        sit/hop: feet-seat (128,244), neck socket (128,118), shoulder (152,136), tail root (84,220).
        hang: hand point (128,18) (both paws on the kelp rope; code draws the paws over the helmet), socket (128,118),
        tail root (84,200).
  characters/suri_head_{idle,blink,talk,happy,cheer,think,oops}.svg   0 0 192 192
        Same cream face + spine crown + round glass bubble helmet (pale aqua tint, highlight arc, brass collar) in every
        mood; only the eyes / brows / mouth change. Neck joint (96,172) sits inside the brass collar ring.
        Head box side in game = HEAD_SCALE * body h  (SC.SuriArt.ANCHORS.headScale).
  characters/suri_title.svg   0 0 320 480   Suri holding the kelp rope with one paw, waving the other
        (rope end at the top-left (38,14) = where render.js's _hangingBao joins its own rope)
  characters/ptero.svg, ptero_flap.svg       0 0 256 192  friendly manta ray (wings down / wings up), front-top view,
        kelp rope tied to its tail: FEET ANCHOR (128,158) = where the kelp rope stub ends (straight down)
  characters/ptero_baby.svg, ptero_baby_flap.svg  0 0 128 128  little butter-yellow puffer fish facing right,
        bottom centre (64,124); flap = PUFFED UP round with soft spines out (the tap reaction)
  characters/trike.svg, trike_hop.svg        0 0 192 128  hermit crab in a cream-sand spiral shell facing right, feet on
        the bottom edge (96,122); hop = legs out, claws up, jumping
  characters/dragonfly.svg                   0 0 128 128  little sea-glass seahorse with a curly tail, centred (64,64)
  ui/star.svg, ui/star_empty.svg            0 0 64 64   gold star with a pearl shine / empty pale star
  icon.svg                                  0 0 512 512   Suri's head in her bubble helmet + an open clam with a pearl,
        underwater (full bleed)

Usage: python3 tools/art_suri.py [outDir]
Rules (docs/DESIGN.md §3): flat cartoon, ~3-4 px sea-ink outline #24384A (never black), one-step cel shading,
no <text>/fonts/scripts/external refs, no filters, width/height = viewBox. Deterministic output.
"""
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'game', 'assets', 'default')

# ---------------------------------------------------------------- palette (DESIGN.md §3)
G = {
    'ink': '#24384A', 'eye': '#1E2C3A', 'hi': '#FFFFFF',
    'cream': '#F6E3C8', 'creamSh': '#E6CBA9', 'creamHi': '#FFF4E4',
    'spine': '#9C6B4A', 'spineSh': '#7A5038', 'spineTip': '#C79A72',
    'fur': '#A8775A', 'furSh': '#8A5E45', 'furHi': '#C79A72',
    'paw': '#F6E3C8', 'pad': '#F2C1B4',
    'nose': '#7A4A48', 'noseHi': '#B07C78', 'cheek': '#F4AFA8', 'earIn': '#F2C1B4',
    'mouth': '#8E3F4C', 'tongue': '#F28C9A',
    'vest': '#A9D8CF', 'vestSh': '#86BFB4', 'vestHi': '#D4EEE8',
    'fin': '#5FA39A', 'finSh': '#4A8A82', 'finHi': '#8CC7BE',
    'brass': '#D8B26A', 'brassSh': '#B08A48', 'brassHi': '#F2D89A',
    'glass': '#BEEBF0',
    'kelp': '#7FA88A', 'kelpDk': '#36574C', 'kelpHi': '#A9CBA9',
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


def bubble(x, y, r, lw=2.0):
    return (circ(x, y, r, f'fill="{G["glass"]}" fill-opacity="0.35" stroke="{G["hi"]}" stroke-width="{f(lw)}" opacity="0.9"') +
            circ(x - r * 0.35, y - r * 0.35, r * 0.22, f'fill="{G["hi"]}" opacity="0.9"'))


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


def arm(pts, w0=18, w1=13, bulge=3, paw_r=8.5, far=False, lw=LW, paw=True):
    """Furry hazel arm with a round cream paw (pink pad dots)."""
    body, tip, L, R = limb_d(pts, w0, w1, bulge)
    col = G['furSh'] if far else G['fur']
    g = path(body, f'fill="{INK}" stroke="{INK}" stroke-width="{f(2 * lw)}" stroke-linejoin="round"')
    g += path(body, f'fill="{col}"')
    if not far:
        g += path(poly(L[3:-3], close=False), stroke(G['furHi'], 2.8 * lw / LW) + ' opacity="0.9"')
    if paw:
        g += circ(tip[0], tip[1], paw_r, filled(G['creamSh'] if far else G['paw'], INK, lw))
        g += circ(tip[0] + paw_r * 0.2, tip[1] + paw_r * 0.15, paw_r * 0.34, f'fill="{G["pad"]}"')
    return g


def fin(x, y, L, ang, far=False):
    """Teal swim fin on a little cream foot: ankle at (x, y), blade toward ang (deg), length L; ribs + a scalloped tip."""
    k = L / 40
    d = (f'M0,{f(-7 * k)} C{f(10 * k)},{f(-10 * k)} {f(22 * k)},{f(-16 * k)} {f(34 * k)},{f(-15 * k)} '
         f'Q{f(41 * k)},{f(-13 * k)} {f(38 * k)},{f(-6 * k)} Q{f(43 * k)},{f(0)} {f(38 * k)},{f(5 * k)} '
         f'Q{f(42 * k)},{f(12 * k)} {f(34 * k)},{f(14 * k)} C{f(22 * k)},{f(15 * k)} {f(10 * k)},{f(10 * k)} '
         f'0,{f(7 * k)} Z')
    g = f'<g transform="translate({f(x)},{f(y)}) rotate({f(ang)})">'
    g += path(d, filled(G['finSh'] if far else G['fin'], INK, LW))
    for yy in (-7, 0, 7):
        g += path(f'M{f(12 * k)},{f(yy * 0.35 * k)} L{f(32 * k)},{f(yy * 1.2 * k)}',
                  stroke(G['finHi'] if not far else G['fin'], 2.2) + ' opacity="0.85"')
    g += ell(0, 0, 9 * k, 9 * k, filled(G['creamSh'] if far else G['cream'], INK, LW * 0.9))   # the little foot / ankle
    g += '</g>'
    return g


# ======================================================================= BODY (0 0 256 256)
TORSO_D = ('M128,110 C156,110 170,128 173,152 C176,178 186,198 184,222 C182,244 160,250 128,250 '
           'C96,250 74,244 72,222 C70,198 80,178 83,152 C86,128 100,110 128,110 Z')

# soft back spines: base on the torso's back edge, pointing out to the upper-left (bx, by, angle deg, length, width)
BACK_TUFTS = [(112, 116, -128, 26, 26), (98, 126, -146, 30, 28), (88, 142, -160, 30, 28), (83, 162, -172, 30, 28),
              (79, 182, 178, 28, 26), (77, 200, 168, 24, 24), (106, 114, -110, 22, 22)]


def back_spines():
    ds = [tuft_d(x, y, math.radians(a), L, W) for (x, y, a, L, W) in BACK_TUFTS]
    g = union(ds, G['spine'], INK, LW)
    for (x, y, a, L, W) in BACK_TUFTS:
        g += tuft_tip_line(x, y, math.radians(a), L, W, 3.2)
    return g


def star_badge(cx, cy, r):
    g = circ(cx, cy, r + 3, filled(G['creamHi'], INK, 3.2))
    g += path(rounded_star(cx, cy + 0.6, r * 0.82, r * 0.4, 0.25), filled(G['brass'], INK, 2.4))
    g += circ(cx - r * 0.25, cy - r * 0.25, r * 0.12, f'fill="{G["hi"]}"')
    return g


def torso(uid):
    """Hedgehog torso: hazel back, cream belly, sea-glass swim vest (quilted, strap + brass buckle, star badge);
    identical in every frame."""
    defs = f'<clipPath id="{uid}t"><path d="{TORSO_D}"/></clipPath>'
    g = back_spines()
    g += path(TORSO_D, filled(G['spine'], INK, LW))
    g += f'<g clip-path="url(#{uid}t)">'
    g += path('M66,140 C80,176 84,214 106,256 L56,256 Z', f'fill="{G["spineSh"]}" opacity="0.6"')          # back shade
    g += ell(150, 198, 42, 64, f'fill="{G["cream"]}"')                                                         # cream belly
    g += path('M178,160 C188,200 184,240 158,256 L196,256 L196,150 Z', f'fill="{G["creamSh"]}"')
    # swim vest: two puffy quilted panels (side/back + front) open over the cream belly
    side = 'M50,138 Q100,128 140,130 Q134,170 140,206 Q92,212 50,208 Z'
    front = 'M164,130 Q184,132 200,136 L200,204 Q184,206 168,204 Q160,168 164,130 Z'
    for d in (side, front):
        g += path(d, filled(G['vest'], INK, 3.6))
    g += path('M50,192 Q96,198 139,194 L140,206 Q92,212 50,208 Z', f'fill="{G["vestSh"]}"')
    g += path('M167,192 L200,192 L200,204 Q184,206 168,204 Z', f'fill="{G["vestSh"]}"')
    g += path('M60,142 Q100,134 134,136', stroke(G['vestHi'], 4) + ' opacity="0.9"')
    g += path('M169,138 Q184,138 196,141', stroke(G['vestHi'], 4) + ' opacity="0.9"')
    g += path('M108,134 Q112,170 108,208', stroke(G['vestSh'], 2.6))
    for d in (side, front):
        g += path(d, f'fill="none" stroke="{INK}" stroke-width="3.6" stroke-linejoin="round"')
    # strap across the opening with a brass buckle
    g += path('M136,182 Q152,186 168,182', stroke(INK, 10)) + path('M136,182 Q152,186 168,182', stroke(G['finSh'], 5))
    g += '</g>'
    g += path(TORSO_D, f'fill="none" stroke="{INK}" stroke-width="{f(LW)}" stroke-linejoin="round"')
    g += f'<rect x="145" y="177" width="16" height="13" rx="3" {filled(G["brass"], INK, 3)}/>'
    g += f'<rect x="150" y="181.5" width="6" height="4" rx="1" fill="{G["brassSh"]}"/>'
    g += star_badge(122, 160, 10)
    return defs, g


def body_parts(pose, uid):
    defs, tg = torso(uid)
    g = ''
    if pose == 'sit':
        g += tg
        g += fin(166, 238, 36, -14, far=True)
        g += fin(134, 244, 42, 4)
        g += arm([(100, 150), (82, 176), (100, 200)], 18, 13, 3)
    elif pose == 'hop':
        g += fin(146, 234, 32, 46, far=True)
        g += fin(114, 238, 34, 32)
        g += tg
        g += arm([(102, 146), (72, 136), (58, 108)], 18, 13, 3)
    elif pose == 'hang':
        # both arms up round the outside of the helmet; the paws on the rope are drawn by code over the head
        g += arm([(152, 140), (250, 58), (178, 34)], 18, 14, 3, paw=False, far=True)
        g += arm([(106, 146), (24, 64), (78, 38)], 18, 14, 3, paw=False)
        g += fin(142, 238, 32, 74, far=True)
        g += fin(112, 240, 34, 64)
        g += tg
    elif pose == 'title':
        g += fin(142, 238, 32, 74, far=True)
        g += fin(112, 240, 34, 64)
        g += tg
    return defs, g


def gen_body():
    for pose in ('sit', 'hop', 'hang'):
        d, g = body_parts(pose, 'b' + pose[:2])
        write(f'characters/suri_body_{pose}.svg', svg(256, 256, g, d))


# ======================================================================= HEAD (0 0 192 192)
HELM = (96, 92, 82)                         # glass bubble: centre + radius (y 10..174; the collar hides the bottom)
SKULL_D = ell_d(94, 110, 52, 46)            # cream face x 42..146, y 64..156
SNOUT = (142, 124, 20, 15)
NOSE = (160, 118, 7.5, 6.5)
EYE_N = (92, 106, 13, 16)
EYE_F = (127, 102, 10.5, 14)
# crown tufts: base on the skull rim, angle (deg), length, width — they stay inside the glass bubble
HEAD_TUFTS = [(50, 128, 172, 22, 26), (46, 104, -170, 26, 28), (52, 82, -146, 28, 30), (68, 66, -122, 28, 30),
              (90, 60, -98, 28, 30), (112, 62, -76, 24, 28), (128, 70, -56, 18, 24)]


def head_spines():
    """Soft crown/back tufts behind the face (one outlined blob)."""
    ds = [tuft_d(x, y, math.radians(a), L, W) for (x, y, a, L, W) in HEAD_TUFTS]
    g = union(ds, G['spine'], INK, LWH)
    for (x, y, a, L, W) in HEAD_TUFTS:
        g += tuft_tip_line(x, y, math.radians(a), L, W, 4.2)
    return g


# hairline of the spiny hood over the crown / back of the head: soft scallops bulging into the face
HAIRLINE = [(152, 72), (130, 76), (108, 74), (86, 78), (66, 88), (52, 106), (46, 132)]


def hood_d():
    d = f'M{HAIRLINE[0][0]},{HAIRLINE[0][1]}'
    for (a, b) in zip(HAIRLINE, HAIRLINE[1:]):
        mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        tx, ty = b[0] - a[0], b[1] - a[1]
        tl = math.hypot(tx, ty) or 1
        nx, ny = ty / tl, -tx / tl          # normal of the (right → left) walk pointing down / into the face
        k = 0.34 * tl
        d += f' Q{f(mx + nx * k)},{f(my + ny * k)} {b[0]},{b[1]}'
    return d


def eye_open(e, look=(1.5, -1.0), wide=1.0):
    cx, cy, rx, ry = e
    rx, ry = rx * wide, ry * wide
    g = ell(cx, cy, rx, ry, filled(G['hi'], INK, 3.2))
    px, py = cx + look[0] * 0.8, cy + look[1] * 0.8
    g += ell(px, py, rx * 0.78, ry * 0.8, f'fill="{G["eye"]}"')
    g += ell(px - rx * 0.26, py - ry * 0.3, rx * 0.36, ry * 0.3, f'fill="{G["hi"]}"')
    g += circ(px + rx * 0.28, py + ry * 0.36, rx * 0.15, f'fill="{G["hi"]}" opacity="0.9"')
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
    y = cy - ry - 7 - up
    hw = rx * 0.75
    return path(f'M{f(cx - hw)},{f(y + tilt)} Q{f(cx)},{f(y - 4)} {f(cx + hw)},{f(y - tilt)}', stroke(INK, 4.2))


def mouth(kind):
    """Under the snout; smiles, talks, cheers."""
    if kind == 'smile':
        return path('M124,141 Q133,150 144,142', stroke(INK, 4.2))
    if kind == 'hmm':
        return path('M126,145 Q134,141 144,144', stroke(INK, 4.2))
    if kind == 'o':
        return ell(134, 146, 5.5, 6.5, filled(G['mouth'], INK, 3.6))
    open_ = {'talk': 7, 'big': 11, 'cheer': 15}[kind]
    d = f'M121,140 Q133,{143:.0f} 147,139 C146,{146 + open_} 138,{150 + open_} 133,{150 + open_} C126,{150 + open_} 121,{145 + open_ * 0.6} 121,140 Z'
    g = path(d, filled(G['mouth'], INK, 3.6))
    g += ell(134, 146 + open_ * 0.62, 6 + open_ * 0.25, 2.5 + open_ * 0.18, f'fill="{G["tongue"]}"')
    return g


def cheeks(k=1.0):
    return (ell(74, 132, 11 * k, 7 * k, f'fill="{G["cheek"]}" opacity="0.95"') +
            ell(124, 130, 7 * k, 5 * k, f'fill="{G["cheek"]}" opacity="0.9"'))


def helmet_back():
    cx, cy, r = HELM
    return circ(cx, cy, r, f'fill="{G["glass"]}" fill-opacity="0.25"')


def helmet_front():
    cx, cy, r = HELM
    g = circ(cx, cy, r, f'fill="{G["glass"]}" fill-opacity="0.07" stroke="{INK}" stroke-width="{f(LWH * 0.8)}"')
    g += circ(cx, cy, r - 5, f'fill="none" stroke="{G["hi"]}" stroke-width="2.4" opacity="0.45"')
    # big highlight arc (upper left) + a small one + a dot; soft rim reflection lower right
    def arc(a0, a1, rr):
        p0 = (cx + rr * math.cos(math.radians(a0)), cy + rr * math.sin(math.radians(a0)))
        p1 = (cx + rr * math.cos(math.radians(a1)), cy + rr * math.sin(math.radians(a1)))
        return f'M{f(p0[0])},{f(p0[1])} A{f(rr)},{f(rr)} 0 0 1 {f(p1[0])},{f(p1[1])}'
    g += path(arc(196, 246, r - 14), stroke(G['hi'], 10) + ' opacity="0.85"')
    g += path(arc(256, 270, r - 14), stroke(G['hi'], 10) + ' opacity="0.85"')
    g += circ(cx + 38, cy - 54, 4.5, f'fill="{G["hi"]}" opacity="0.8"')
    g += path(arc(20, 62, r - 10), stroke(G['hi'], 4) + ' opacity="0.4"')
    return g


def collar():
    g = f'<rect x="46" y="158" width="100" height="24" rx="12" {filled(G["brass"], INK, LWH * 0.8)}/>'
    g += path('M56,164 L136,164', stroke(G['brassHi'], 3.4) + ' opacity="0.9"')
    g += path('M54,176 L138,176', stroke(G['brassSh'], 3))
    for x in (62, 96, 130):
        g += circ(x, 170, 3.4, filled(G['brassHi'], G['brassSh'], 1.6))
    return g


def head_parts(face, uid, cheek=1.0, brows='', mouth_kind='smile'):
    defs = (f'<clipPath id="{uid}s"><path d="{SKULL_D}"/></clipPath>')
    g = helmet_back()
    g += head_spines()
    # face + snout (one outlined blob)
    sx, sy, srx, sry = SNOUT
    ears = [ell_d(70, 70, 10, 10), ell_d(110, 64, 9, 9)]
    g += union(ears, G['cream'], INK, LWH * 0.8)
    g += circ(70, 70, 5.2, f'fill="{G["earIn"]}"') + circ(110, 64, 4.6, f'fill="{G["earIn"]}"')
    g += union([SKULL_D, ell_d(sx, sy, srx, sry)], G['cream'], INK, LWH)
    g += f'<g clip-path="url(#{uid}s)">'
    g += path('M44,130 C60,160 110,170 150,140 L150,170 L40,170 Z', f'fill="{G["creamSh"]}" opacity="0.7"')
    g += '</g>'
    hd = hood_d()
    g += f'<g clip-path="url(#{uid}s)">'
    g += path(hd + ' L30,170 L20,170 L20,20 L170,20 L170,74 Z', f'fill="{G["spine"]}"')
    g += path('M54,90 Q66,74 88,70', stroke(G['spineTip'], 4) + ' opacity="0.8"')
    g += '</g>'
    g += path(hd, stroke(INK, 3.4))
    g += ell(sx + 2, sy - 6, 8, 3.6, f'fill="{G["creamHi"]}" opacity="0.9"')
    nx, ny, nrx, nry = NOSE
    g += ell(nx, ny, nrx, nry, filled(G['nose'], INK, 3))
    g += ell(nx - 2.4, ny - 2.2, 2.6, 1.7, f'fill="{G["noseHi"]}"')
    g += cheeks(cheek)
    g += brows
    g += face
    g += mouth(mouth_kind)
    g += collar()
    g += helmet_front()
    return defs, g


HEAD_POSES = {   # face, cheek, brows, mouth
    'idle':  (eye_open(EYE_N) + eye_open(EYE_F), 1.0, '', 'smile'),
    'blink': (eye_closed(EYE_N, 'blink') + eye_closed(EYE_F, 'blink'), 1.0, '', 'smile'),
    'talk':  (eye_open(EYE_N) + eye_open(EYE_F), 1.0, '', 'talk'),
    'happy': (eye_open(EYE_N, (1.5, -1), 1.1) + eye_open(EYE_F, (1.5, -1), 1.1), 1.2, '', 'big'),
    'cheer': (eye_closed(EYE_N, 'happy') + eye_closed(EYE_F, 'happy'), 1.3, '', 'cheer'),
    'think': (eye_open(EYE_N, (3.5, -5)) + eye_open(EYE_F, (3.5, -5)), 1.0, brow(EYE_F, 2, 2.5), 'hmm'),
    'oops':  (eye_open(EYE_N, (0.5, 0), 1.1) + eye_open(EYE_F, (0.5, 0), 1.1), 1.0,
              brow(EYE_N, 2, 3) + brow(EYE_F, 3, -3), 'o'),
}


def gen_head():
    for name, (face, ck, br, mk) in HEAD_POSES.items():
        d, g = head_parts(face, 'h' + name[:2], ck, br, mk)
        write(f'characters/suri_head_{name}.svg', svg(192, 192, g, d))


# ======================================================================= ARM (python port of suri_art.js)
def arm_svg(sx, sy, ang, ln, s):
    dx, dy = math.cos(ang), math.sin(ang)
    nx, ny = -dy, dx
    if ny < -0.3:
        nx, ny = -nx, -ny
    up = max(0.0, min(1.0, (-dy - 0.45) / 0.5))
    bend = 0.14 * ln * (1 + 1.3 * up)
    ex, ey = sx + dx * ln * 0.5 + nx * bend * 2, sy + dy * ln * 0.5 + ny * bend * 2
    hx, hy = sx + dx * ln, sy + dy * ln
    return arm([(sx, sy), (ex, ey), (hx, hy)], 20 * s, 14 * s, 3 * s, 9.5 * s, lw=LW * s)


# ======================================================================= KELP ROPE
def kelp_svg(d, w=6, leaves=()):
    g = path(d, stroke(G['kelpDk'], w + 4)) + path(d, stroke(G['kelp'], w))
    g += path(d, stroke(G['kelpHi'], w * 0.3) + f' stroke-dasharray="{f(w * 1.2)} {f(w * 1.6)}" opacity="0.9"')
    for (x, y, a, L) in leaves:
        g += kelp_leaf(x, y, a, L)
    return g


def kelp_leaf(x, y, a, L):
    ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
    nx, ny = -sa, ca
    tip = (x + ca * L, y + sa * L)
    c1 = (x + ca * L * 0.5 + nx * L * 0.32, y + sa * L * 0.5 + ny * L * 0.32)
    c2 = (x + ca * L * 0.5 - nx * L * 0.32, y + sa * L * 0.5 - ny * L * 0.32)
    d = f'M{f(x)},{f(y)} Q{f(c1[0])},{f(c1[1])} {f(tip[0])},{f(tip[1])} Q{f(c2[0])},{f(c2[1])} {f(x)},{f(y)} Z'
    return path(d, filled(G['kelp'], G['kelpDk'], 2.2)) + path(f'M{f(x)},{f(y)} L{f(x + ca * L * 0.7)},{f(y + sa * L * 0.7)}', stroke(G['kelpHi'], 1.6))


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
    grip = W(50, 40)
    g = kelp_svg(f'M38,14 Q{f(grip[0] - 20)},{f(grip[1] * 0.5)} {f(grip[0])},{f(grip[1])}', 6,
                 [(46, 60, -20, 16), (58, 110, 200, 15)])
    g += f'<g transform="translate({f(ox)},{f(oy)}) scale({f(s)})">{body}</g>'
    g += kelp_svg(f'M{f(grip[0])},{f(grip[1])} Q{f(grip[0] + 6)},{f(grip[1] + 34)} {f(grip[0] - 4)},{f(grip[1] + 60)}', 5,
                  [(grip[0] + 3, grip[1] + 40, 20, 13)])
    g += head
    g += arm([W(106, 146), W(30, 100), grip], 18 * s, 14 * s, 3 * s, 8.5 * s, lw=LW * s)
    # kelp wrap over the paw
    g += path(f'M{f(grip[0] - 8)},{f(grip[1] - 4)} Q{f(grip[0])},{f(grip[1] + 3)} {f(grip[0] + 8)},{f(grip[1] - 3)}',
              stroke(G['kelpDk'], 6)) + path(f'M{f(grip[0] - 8)},{f(grip[1] - 4)} Q{f(grip[0])},{f(grip[1] + 3)} {f(grip[0] + 8)},{f(grip[1] - 3)}', stroke(G['kelp'], 3))
    # far (right) arm waving
    sh = W(152, 136)
    ang = -0.6
    L = 80 * s
    hx, hy = sh[0] + math.cos(ang) * L, sh[1] + math.sin(ang) * L
    g += arm_svg(sh[0], sh[1], ang, L, s)
    g += path(f'M{f(hx + 16)},{f(hy - 10)} q8,6 4,16 M{f(hx + 24)},{f(hy - 20)} q12,10 6,26',
              stroke('#FFFFFF', 3.4) + ' opacity="0.9"')
    for (x, y, r) in ((160, 120, 7), (172, 96, 5), (166, 76, 3.6)):
        g += bubble(x, y, r)
    g += sparkle(hx - 16, hy - 28, 8, G['brassHi']) + sparkle(hx + 30, hy + 30, 6, G['hi'])
    write('characters/suri_title.svg', svg(320, 480, g, defs + hd))


# ======================================================================= CRITTERS
DL = INK


def toon_eye(cx, cy, r, look=(0.6, -0.3), ring=True, lw=2.4):
    g = circ(cx, cy, r, filled(G['hi'], DL, lw)) if ring else ''
    px, py = cx + look[0] * r * 0.3, cy + look[1] * r * 0.3
    g += circ(px, py, r * 0.68, f'fill="{G["eye"]}"')
    g += circ(px - r * 0.25, py - r * 0.28, r * 0.28, f'fill="{G["hi"]}"')
    g += circ(px + r * 0.24, py + r * 0.26, r * 0.12, f'fill="{G["hi"]}"')
    return g


MT = {'back': '#5E8C9A', 'backSh': '#4C7684', 'backHi': '#86AFBA', 'belly': '#F3EAD8', 'bellySh': '#DCCFB6', 'spot': '#A3C6CE'}


def manta_half(tip_y, side):
    """Right (side 1) or left (side −1) half outline points of the manta, from the head front to the tail root."""
    s = side
    X = lambda x: 128 + s * (x - 128)
    tx = 238
    return [(X(128), 62), (X(146), 60), (X(166), 66), (X(196), 78 + (tip_y - 100) * 0.35), (X(222), 90 + (tip_y - 100) * 0.75),
            (X(tx), tip_y), (X(232), tip_y + 10), (X(206), 106 + (tip_y - 100) * 0.3), (X(172), 116), (X(146), 122), (X(128), 128)]


def manta(up):
    tip_y = 46 if up else 104
    R = manta_half(tip_y, 1)
    Lh = manta_half(tip_y, -1)
    pts = R[:-1] + Lh[::-1][:-1]          # head front → right wing → tail root → left wing → back to front
    body = smooth(pts)
    g = ''
    fx, fy = PTERO_FEET
    # tail: slim, curving down to the kelp tie
    tail = 'M122,124 Q120,138 126,148 L130,148 Q136,138 134,124 Z'
    g += path(tail, filled(MT['backSh'], DL, 3.2))
    # kelp rope stub straight down to the anchor (renderer's rope continues from FEET ANCHOR)
    g += path(f'M{fx},146 L{fx},{fy}', stroke(G['kelpDk'], 10)) + path(f'M{fx},146 L{fx},{fy}', stroke(G['kelp'], 5.5))
    g += path(f'M{fx},156 L{fx},{fy}', stroke(G['kelp'], 5.5))
    g += kelp_leaf(fx, 148, 200, 14) + kelp_leaf(fx, 148, -20, 14)
    g += circ(fx, 147, 5, filled(G['kelp'], G['kelpDk'], 2.4))
    # wings + body
    cid = 'mt' + ('u' if up else 'd')
    g += f'<clipPath id="{cid}"><path d="{body}"/></clipPath>'
    g += path(body, filled(MT['back'], DL, 4))
    g += f'<g clip-path="url(#{cid})">'
    # cream belly edge along the wings' trailing edge (wings up show more of the underside)
    for half in (R, Lh):
        tr = half[5:]
        g += path(smooth([(p[0], p[1] - (12 if up else 7)) for p in tr] + [(p[0], p[1] + 30) for p in tr[::-1]]), f'fill="{MT["belly"]}"')
    g += ell(128, 84, 40, 22, f'fill="{MT["backHi"]}" opacity="0.55"')
    for (x, y, r) in ((92, 84, 5), (164, 84, 5), (80, 94, 3.4), (176, 94, 3.4)):
        g += circ(x, y + (-6 if up else 4), r, f'fill="{MT["spot"]}" opacity="0.8"')
    g += '</g>'
    g += path(body, f'fill="none" stroke="{DL}" stroke-width="4" stroke-linejoin="round"')
    # cephalic lobes (little rounded horns at the front)
    for s in (-1, 1):
        x0 = 128 + s * 14
        d = (f'M{f(x0 - s * 7)},{f(64)} C{f(x0 - s * 8)},{f(54)} {f(x0 + s * 2)},{f(48)} {f(x0 + s * 9)},{f(52)} '
             f'C{f(x0 + s * 6)},{f(56)} {f(x0 + s * 5)},{f(60)} {f(x0 + s * 8)},{f(65)} Z')
        g += path(d, filled(MT['backSh'], DL, 3.4))
    # face
    g += toon_eye(110, 76, 9, (0.2, 0.2), lw=3) + toon_eye(146, 76, 9, (0.2, 0.2), lw=3)
    g += path('M118,92 Q128,101 138,92', stroke(DL, 3.4))
    g += ell(100, 92, 6, 3.6, f'fill="{G["cheek"]}" opacity="0.9"') + ell(156, 92, 6, 3.6, f'fill="{G["cheek"]}" opacity="0.9"')
    if up:
        for (x, y) in ((30, 30), (226, 24)):
            g += sparkle(x, y, 6, '#FFFFFF')
        g += bubble(40, 120, 6) + bubble(222, 128, 4.5)
    return g


def gen_ptero():
    note = (f'<!-- friendly manta ray with a kelp rope tied to its tail (Suri\'s Clam Pairs, artist A). viewBox 256x192. '
            f'FEET ANCHOR = ({PTERO_FEET[0]},{PTERO_FEET[1]}) px: the kelp rope stub ends here, hanging straight down; '
            f'the renderer\'s rope continues from this point. ptero.svg = wings down, ptero_flap.svg = wings up. -->')
    for name, up in (('ptero', False), ('ptero_flap', True)):
        s = svg(256, 192, manta(up))
        write(f'characters/{name}.svg', note + '\n' + s)


PF = {'body': '#F4DE9A', 'bodySh': '#E3C77A', 'bodyHi': '#FBEFC6', 'belly': '#FFF6E0', 'spot': '#D9B984', 'fin': '#F0C987',
      'finSh': '#DDB06C', 'spine': '#EAD08C'}


def puffer(puffed):
    g = ''
    if not puffed:
        cx, cy, rx, ry = 62, 80, 36, 30
        # tail fin (left)
        g += path('M30,80 C18,66 8,64 6,70 C10,76 10,84 6,90 C8,96 18,94 30,80 Z', filled(PF['fin'], DL, 3.4))
        g += path('M12,72 L24,79 M12,88 L24,81', stroke(PF['finSh'], 2))
        # dorsal fin
        g += path('M52,52 C54,40 66,38 72,48 Z', filled(PF['fin'], DL, 3.2))
        g += ell(cx, cy, rx, ry, filled(PF['body'], DL, 3.6))
        g += f'<clipPath id="pfb"><ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}"/></clipPath><g clip-path="url(#pfb)">'
        g += ell(70, 100, 34, 16, f'fill="{PF["belly"]}"')
        g += ell(48, 62, 14, 8, f'fill="{PF["bodyHi"]}" {rot(-25, 48, 62)}')
        for (x, y, r) in ((40, 76, 3.4), (52, 68, 2.6), (34, 88, 2.4), (60, 58, 2.2), (46, 90, 2)):
            g += circ(x, y, r, f'fill="{PF["spot"]}"')
        g += '</g>'
        # tiny soft spine nubs on top/back
        for a in (200, 222, 244):
            x, y = cx + (rx + 1) * math.cos(math.radians(a)), cy + (ry + 1) * math.sin(math.radians(a))
            g += circ(x, y, 2.6, filled(PF['spine'], DL, 1.8))
        g += toon_eye(76, 72, 9.5, (0.6, -0.1), lw=2.8)
        g += path('M90,88 Q95,92 99,87', stroke(DL, 2.8))
        g += ell(82, 88, 4.4, 2.8, f'fill="{G["cheek"]}"')
        # pectoral fin
        g += path('M60,86 C50,80 42,86 46,96 C52,98 58,94 60,86 Z', filled(PF['fin'], DL, 3))
        g += bubble(108, 60, 5) + bubble(114, 44, 3.4)
    else:
        cx, cy, r = 64, 70, 44
        # soft spines all round (rounded nubs)
        for i in range(16):
            a = math.radians(i * 22.5 + 6)
            if 160 < (i * 22.5 + 6) < 200:
                continue   # the tail goes there
            bx, by = cx + r * 0.92 * math.cos(a), cy + r * 0.92 * math.sin(a)
            g += path(tuft_d(bx, by, a, 15, 11), filled(PF['spine'], DL, 2.6))
        g += path('M22,70 C12,58 4,58 4,64 C8,68 8,74 4,78 C4,84 12,82 22,70 Z', filled(PF['fin'], DL, 3.2))
        g += circ(cx, cy, r, filled(PF['body'], DL, 3.6))
        g += f'<clipPath id="pfp"><circle cx="{cx}" cy="{cy}" r="{r}"/></clipPath><g clip-path="url(#pfp)">'
        g += ell(68, 104, 42, 22, f'fill="{PF["belly"]}"')
        g += ell(44, 46, 16, 9, f'fill="{PF["bodyHi"]}" {rot(-35, 44, 46)}')
        for (x, y, rr) in ((36, 66, 3.6), (48, 54, 2.8), (32, 82, 2.6), (64, 40, 2.4), (84, 46, 2.6)):
            g += circ(x, y, rr, f'fill="{PF["spot"]}"')
        g += '</g>'
        g += toon_eye(58, 62, 10.5, (0.5, -0.2), lw=2.8) + toon_eye(86, 60, 9.5, (0.4, -0.2), lw=2.8)
        g += ell(76, 84, 6.5, 7.5, filled(G['mouth'], DL, 2.8))
        g += ell(48, 80, 6, 3.6, f'fill="{G["cheek"]}"') + ell(98, 76, 5.4, 3.4, f'fill="{G["cheek"]}"')
        g += path('M104,92 C110,90 112,96 106,98 Z', filled(PF['fin'], DL, 2.4))
        for (x, y, s) in ((16, 22, 6), (114, 18, 5)):
            g += sparkle(x, y, s, '#FFFFFF')
    return g


def gen_ptero_baby():
    write('characters/ptero_baby.svg', svg(128, 128, puffer(False)))
    write('characters/ptero_baby_flap.svg', svg(128, 128, puffer(True)))


HC = {'body': '#E9A58F', 'bodySh': '#D4877A', 'bodyHi': '#F5C6B4', 'shell': '#F3E2CC', 'shellSh': '#DCC3A0',
      'shellBand': '#E6CDA6', 'shellHi': '#FFF6EA', 'leg': '#E39A86'}


def hermit(hop):
    g = ''
    lw = 3.6
    leg_y = 120

    def leg(x0, y0, x1, y1, kx, ky, far=False):
        col = HC['bodySh'] if far else HC['leg']
        d = f'M{x0},{y0} Q{kx},{ky} {x1},{y1}'
        return path(d, stroke(DL, 8 + 2 * lw)) + path(d, stroke(col, 8))
    if hop:
        legs_far = [(112, 102, 92, 116, 98, 102)]
        legs_near = [(124, 104, 146, 120, 144, 100), (132, 100, 166, 110, 158, 92)]
    else:
        legs_far = [(112, 104, 100, leg_y, 102, 108)]
        legs_near = [(124, 106, 134, leg_y, 134, 106), (134, 102, 156, leg_y, 154, 100)]
    for L in legs_far:
        g += leg(*L, far=True)
    r_ = -10 if hop else 0
    g += f'<g {rot(r_, 96, 90)}>'
    # spiral shell (cream-sand)
    sx, sy, R = 78, 70, 44
    g += circ(sx, sy, R, filled(HC['shell'], DL, lw))
    g += f'<clipPath id="hcs{int(hop)}"><circle cx="{sx}" cy="{sy}" r="{R}"/></clipPath><g clip-path="url(#hcs{int(hop)})">'
    g += ell(sx + 18, sy + 30, 46, 26, f'fill="{HC["shellSh"]}" opacity="0.8"')
    g += path(spiral(sx + 4, sy - 2, R * 0.95, 2.3, 2, 0.6, 80), stroke(HC['shellBand'], 9))
    g += path(spiral(sx + 4, sy - 2, R * 0.95, 2.3, 2, 0.6, 80), stroke(DL, 3))
    g += ell(sx - 18, sy - 22, 12, 6, f'fill="{HC["shellHi"]}" {rot(-35, sx - 18, sy - 22)}')
    g += '</g>'
    g += circ(sx, sy, R, f'fill="none" stroke="{DL}" stroke-width="{lw}"')
    # body peeking out of the shell mouth (right)
    g += path('M108,74 C126,70 140,80 140,96 C140,108 126,112 112,110 C104,104 102,84 108,74 Z', filled(HC['body'], DL, lw))
    g += path('M114,104 C124,106 134,102 138,96', stroke(HC['bodySh'], 3))
    # eye stalks + eyes
    ey = 44 if hop else 48
    for (bx, ex, eyy, r) in ((118, 116, ey + 4, 8), (128, 136, ey, 8.5)):
        g += path(f'M{bx},78 L{ex},{eyy + 6}', stroke(DL, 4 + 2 * 2.4)) + path(f'M{bx},78 L{ex},{eyy + 6}', stroke(HC['body'], 4))
        g += toon_eye(ex, eyy, r, (0.5, -0.1), lw=2.6)
    # mouth + cheek
    if hop:
        g += path('M128,92 C129,99 137,99 138,92 Z', filled(G['mouth'], DL, 2.4))
    else:
        g += path('M128,93 q5,4 10,0', stroke(DL, 2.6))
    g += ell(122, 98, 4.4, 2.8, f'fill="{G["cheek"]}"')
    g += '</g>'
    for L in legs_near:
        g += leg(*L)
    # claws (big one near, small one far)
    if hop:
        g += path('M136,84 Q150,70 158,58', stroke(DL, 7 + 2 * lw)) + path('M136,84 Q150,70 158,58', stroke(HC['leg'], 7))
        g += claw(160, 50, 16, -60)
        g += claw(118, 72, 11, -110, far=True)
    else:
        g += path('M136,96 Q152,96 160,90', stroke(DL, 7 + 2 * lw)) + path('M136,96 Q152,96 160,90', stroke(HC['leg'], 7))
        g += claw(168, 86, 16, -20)
    if hop:
        g += path('M84,124 L76,128 M176,112 L184,116 M100,126 L100,128', stroke('#FFFFFF', 3) + ' opacity="0.9"')
    return g


def claw(x, y, r, ang, far=False):
    """A rounded pincer, centre (x, y), opening toward ang (deg)."""
    col = HC['bodySh'] if far else HC['body']
    g = f'<g transform="translate({f(x)},{f(y)}) rotate({f(ang)})">'
    g += path(f'M{f(-r)},0 C{f(-r)},{f(-r * 1.1)} {f(r * 0.9)},{f(-r * 1.2)} {f(r * 1.2)},{f(-r * 0.3)} '
              f'L{f(r * 0.2)},{f(-r * 0.05)} L{f(r * 1.05)},{f(r * 0.4)} C{f(r * 0.6)},{f(r * 1.1)} {f(-r)},{f(r * 1.0)} {f(-r)},0 Z',
              filled(col, DL, 3.2))
    g += ell(-r * 0.3, -r * 0.45, r * 0.34, r * 0.2, f'fill="{HC["bodyHi"]}"')
    g += '</g>'
    return g


def gen_trike():
    write('characters/trike.svg', svg(192, 128, hermit(False)))
    write('characters/trike_hop.svg', svg(192, 128, hermit(True)))


SH = {'body': '#9ED3C6', 'bodySh': '#7DBAAD', 'bodyHi': '#C6E8E0', 'belly': '#F3EAD8', 'fin': '#CDEBE4'}


def ribbon_d(pts, widths):
    """Closed shape around the polyline pts (smoothed) with half-widths per point."""
    n = len(pts)
    L, R = [], []
    for i in range(n):
        a, b = pts[max(0, i - 1)], pts[min(n - 1, i + 1)]
        tx, ty = b[0] - a[0], b[1] - a[1]
        tl = math.hypot(tx, ty) or 1
        tx, ty = tx / tl, ty / tl
        w = widths[i]
        L.append((pts[i][0] + ty * w, pts[i][1] - tx * w))
        R.append((pts[i][0] - ty * w, pts[i][1] + tx * w))
    return smooth(L + R[::-1]), L, R


def seahorse():
    g = ''
    lw = 3.4
    # centreline: neck → belly → tail, then a curl (spiral) at the bottom-left
    core = [(64, 40), (60, 52), (60, 64), (63, 76), (62, 88), (56, 98), (48, 104)]
    curl = []
    cx, cy = 46, 110
    for i in range(1, 12):
        t = i / 11
        a = math.radians(-60 + t * 300)
        rr = 8 * (1 - 0.55 * t)
        curl.append((cx + rr * math.cos(a) * 1.0 + 2, cy + rr * math.sin(a) - 2))
    pts = core + curl
    wid = [11, 12, 15, 15, 12, 8.5, 6.5] + [6 - 3.2 * i / 11 for i in range(1, 12)]
    body, L, R = ribbon_d(pts, wid)
    # dorsal fin on the back (left)
    g += path('M50,58 C34,56 30,70 36,80 C42,78 48,74 52,72 Z', filled(SH['fin'], DL, 3))
    g += path('M36,66 L48,64 M36,74 L48,70', stroke(SH['bodySh'], 1.8))
    g += path(body, filled(SH['body'], DL, lw))
    # cream belly (front = right side) with soft ridges
    g += f'<clipPath id="shb"><path d="{body}"/></clipPath><g clip-path="url(#shb)">'
    g += ell(76, 70, 11, 26, f'fill="{SH["belly"]}" {rot(-6, 76, 70)}')
    for y in (54, 62, 70, 78, 86):
        g += path(f'M66,{y} Q72,{y + 3} 82,{y}', stroke(SH['bodySh'], 1.8) + ' opacity="0.7"')
    g += ell(52, 70, 5, 18, f'fill="{SH["bodySh"]}" opacity="0.5"')
    g += '</g>'
    g += path(body, f'fill="none" stroke="{DL}" stroke-width="{lw}" stroke-linejoin="round"')
    # head: rounded, snout to the right
    g += path('M76,34 L92,33 Q98,34 97,38 Q96,42 91,41 L76,46 Z', filled(SH['body'], DL, lw))
    g += ell(68, 32, 16, 14, filled(SH['body'], DL, lw))
    g += ell(62, 26, 7, 4, f'fill="{SH["bodyHi"]}" {rot(-25, 62, 26)}')
    # crown bumps
    for (x, y, r) in ((58, 18, 4.4), (66, 15, 4.8), (74, 18, 4.2)):
        g += circ(x, y, r, filled(SH['fin'], DL, 2.6))
    g += ell(68, 32, 16, 14, f'fill="{SH["body"]}" stroke="none"')
    g += ell(62, 26, 7, 4, f'fill="{SH["bodyHi"]}" {rot(-25, 62, 26)}')
    g += path('M54,22 A16,14 0 0 1 84,30', stroke(DL, lw))
    g += toon_eye(72, 30, 7, (0.6, -0.1), lw=2.4)
    g += ell(70, 40, 3.6, 2.4, f'fill="{G["cheek"]}"')
    g += path('M82,41 q3,2 6,0', stroke(DL, 2.2))
    for (x, y, r) in ((104, 18, 5), (112, 6, 3.4), (96, 60, 2.6)):
        if y - r >= 0:
            g += bubble(x, y, r, 1.6)
    g += sparkle(20, 30, 5, '#FFFFFF') + sparkle(104, 100, 4, '#FFFFFF')
    return g


def gen_dragonfly():
    write('characters/dragonfly.svg', svg(128, 128, seahorse()))


# ======================================================================= STARS (0 0 64 64)
def gen_stars():
    d = rounded_star(32, 34, 28, 13.5, 0.22)
    g = path(d, filled('#FFD86B', INK, 3.6))
    g += path(rounded_star(32, 34, 28, 13.5, 0.22), 'fill="#F2B84A" clip-path="url(#sh)"')
    g += path(rounded_star(29, 31, 13, 6.5, 0.3), 'fill="#FFEBA6" opacity="0.95"')
    g += path(d, f'fill="none" stroke="{INK}" stroke-width="3.6" stroke-linejoin="round"')
    g += ell(22, 22, 4, 2.4, f'fill="#FFFFFF" opacity="0.9" {rot(-35, 22, 22)}')
    g += circ(38, 40, 3, 'fill="#FBF7F0" stroke="#E3CFA0" stroke-width="1"')   # a tiny pearl
    g += circ(37.2, 39.2, 0.9, 'fill="#FFFFFF"')
    g += sparkle(52, 12, 5, '#FFFFFF')
    defs = '<clipPath id="sh"><path d="M32,40 L64,22 L64,64 L0,64 L0,52 Z"/></clipPath>'
    write('ui/star.svg', svg(64, 64, g, defs))
    g = path(d, filled('#EEF4F0', '#8FA7B0', 3.6))
    g += path(rounded_star(32, 34, 17, 8, 0.3), 'fill="none" stroke="#CFDDD8" stroke-width="2.4" stroke-linejoin="round" stroke-dasharray="3 3"')
    write('ui/star_empty.svg', svg(64, 64, g))


# ======================================================================= ICON (0 0 512 512)
def icon_clam(cx, by, W):
    """An open scallop clam (lid up showing the pearly inside, a pearl in the bowl) — for the icon only."""
    g = ''
    h = W * 0.5
    # lid (inner pearly side visible), hinged at the back
    lid = f'M{f(cx - W * 0.46)},{f(by - h * 0.55)} C{f(cx - W * 0.5)},{f(by - h * 1.9)} {f(cx + W * 0.5)},{f(by - h * 1.9)} {f(cx + W * 0.46)},{f(by - h * 0.55)} Z'
    g += path(lid, filled('#FFF6EC', INK, 7))
    for i in range(1, 8):   # faint fan ribs on the pearly inside of the lid
        a = math.pi * (0.1 + 0.8 * i / 8)
        g += path(f'M{f(cx)},{f(by - h * 0.6)} L{f(cx - math.cos(a) * W * 0.42)},{f(by - h * 0.6 - math.sin(a) * h * 1.05)}',
                  stroke('#F0DCE0', 4) + ' opacity="0.9"')
    g += path(f'M{f(cx - W * 0.34)},{f(by - h * 0.75)} C{f(cx - W * 0.34)},{f(by - h * 1.55)} {f(cx + W * 0.34)},{f(by - h * 1.55)} {f(cx + W * 0.34)},{f(by - h * 0.75)}',
              stroke('#E8D8F0', 10) + ' opacity="0.8"')
    g += path(f'M{f(cx - W * 0.24)},{f(by - h * 0.8)} C{f(cx - W * 0.22)},{f(by - h * 1.3)} {f(cx + W * 0.22)},{f(by - h * 1.3)} {f(cx + W * 0.24)},{f(by - h * 0.8)}',
              stroke('#D6F0E6', 8) + ' opacity="0.8"')
    # inner bowl + pearl
    g += ell(cx, by - h * 0.55, W * 0.44, h * 0.22, filled('#F7E6EE', INK, 6))
    g += circ(cx, by - h * 0.78, W * 0.22, 'fill="url(#ip)"')
    g += circ(cx, by - h * 0.78, W * 0.1, filled('#FBF7F0', INK, 5))
    g += ell(cx + W * 0.03, by - h * 0.72, W * 0.06, W * 0.035, 'fill="#EADFD0"')
    g += circ(cx - W * 0.035, by - h * 0.84, W * 0.028, 'fill="#FFFFFF"')
    # bottom shell: ridged bowl
    bowl = (f'M{f(cx - W * 0.5)},{f(by - h * 0.55)} C{f(cx - W * 0.5)},{f(by + h * 0.1)} {f(cx - W * 0.2)},{f(by + h * 0.12)} {f(cx)},{f(by + h * 0.12)} '
            f'C{f(cx + W * 0.2)},{f(by + h * 0.12)} {f(cx + W * 0.5)},{f(by + h * 0.1)} {f(cx + W * 0.5)},{f(by - h * 0.55)} '
            f'Q{f(cx)},{f(by - h * 0.25)} {f(cx - W * 0.5)},{f(by - h * 0.55)} Z')
    g += path(bowl, filled('#F3E2CC', INK, 7))
    for i in range(1, 8):
        t = i / 8
        x = cx - W * 0.5 + W * t
        g += path(f'M{f(cx)},{f(by + h * 0.08)} Q{f(cx + (x - cx) * 0.6)},{f(by - h * 0.1)} {f(x)},{f(by - h * 0.5 + h * 0.18 * math.sin(math.pi * t))}',
                  stroke('#E7B9A6', 5))
    g += path(bowl, f'fill="none" stroke="{INK}" stroke-width="7" stroke-linejoin="round"')
    return g


def gen_icon():
    defs = ('<linearGradient id="ib" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#A8E6E6"/>'
            '<stop offset="0.6" stop-color="#6FC1CC"/><stop offset="1" stop-color="#4FA2B4"/></linearGradient>'
            '<radialGradient id="ip" cx="0.5" cy="0.5" r="0.5"><stop offset="0.3" stop-color="#FFE08A" stop-opacity="0.9"/>'
            '<stop offset="1" stop-color="#FFE08A" stop-opacity="0"/></radialGradient>')
    g = '<rect x="0" y="0" width="512" height="512" fill="url(#ib)"/>'
    # light shafts from the surface
    for (x0, w, op) in ((40, 60, 0.18), (180, 44, 0.14), (330, 70, 0.16), (450, 40, 0.12)):
        g += path(f'M{x0},0 L{x0 + w},0 L{x0 + w + 120},512 L{x0 + 60},512 Z', f'fill="#FFFFFF" opacity="{op}"')
    # wavy surface glints
    g += path('M0,26 Q32,14 64,26 T128,26 T192,26 T256,26 T320,26 T384,26 T448,26 T512,26', stroke('#FFFFFF', 5) + ' opacity="0.6"')
    # far reef silhouettes
    g += path('M0,420 C40,380 90,392 120,410 C150,370 200,372 230,404 L230,512 L0,512 Z', 'fill="#5DA7B1" opacity="0.7"')
    g += path('M300,400 C340,360 400,366 430,396 C460,376 500,380 512,392 L512,512 L300,512 Z', 'fill="#5DA7B1" opacity="0.7"')
    # sand
    g += path('M0,452 C120,432 260,440 360,446 C430,450 480,444 512,440 L512,512 L0,512 Z', filled('#EADBB8', INK, 6))
    g += path('M30,478 q20,-6 40,0 M140,486 q24,-6 48,0 M420,484 q20,-6 40,0', stroke('#D6C39A', 4))
    # clam with pearl (right)
    g += icon_clam(404, 462, 180)
    # Suri's head in the bubble helmet (left), big and happy
    hd, head = head_group(eye_open(EYE_N, (3, -1), 1.12) + eye_open(EYE_F, (3, -1), 1.12),
                          'ic', 196, 474, 1.75, -6, 1.25, '', 'big')
    defs += hd
    g += head
    for (x, y, r) in ((300, 150, 16), (322, 104, 11), (308, 66, 7), (470, 250, 9), (446, 210, 6)):
        g += bubble(x, y, r, 3)
    g += sparkle(468, 120, 18, '#FFFFFF') + sparkle(404, 318, 12, '#FFFFFF')
    write('icon.svg', svg(512, 512, g, defs))


def main():
    for rel in ('characters/pigeon.svg', 'characters/pigeon_flap.svg', 'characters/suri_body_stand.svg',
                'characters/suri_body_walk_a.svg', 'characters/suri_body_walk_b.svg', 'characters/toucan.svg',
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
