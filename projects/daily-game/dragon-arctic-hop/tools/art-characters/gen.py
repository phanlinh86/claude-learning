#!/usr/bin/env python3
"""Character art for Ember's Aurora Hop.

Writes 100 % original, hand-authored SVG sprites into game/assets/default/.
Standard library only. Run:  python3 tools/art-characters/gen.py

Contract (docs/DESIGN.md section 4):
  dragon_*.svg  viewBox 0 0 120 120, feet line y 112 (centre x 60), body centre (60,72), faces right
  note_*.svg    viewBox 0 0 64 64, centre (32,32)
  heart_*.svg   viewBox 0 0 64 56
  beluga_*.svg  viewBox 0 0 90 80, waterline y 62
  icon.svg      viewBox 0 0 256 256 (opaque round badge)

Style: 4 px outline in a darker shade of the fill (never black), round joins,
flat base + one shadow shape + one small highlight.
"""
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'game', 'assets', 'default'))

# ---------------------------------------------------------------- palette
P = {
    # Ember's scales (coral-orange)
    'body': '#FF7A4D', 'bodySh': '#EC5E34', 'bodyLn': '#B8401C', 'bodyHi': '#FFB592',
    # belly (cream, warm glow)
    'belly': '#FFF0D2', 'bellySh': '#F8D7A6', 'bellyGlow': '#FFFBEF',
    # spikes + horns (peach)
    'spike': '#FFC89A', 'spikeLn': '#C9683C',
    # wings (lilac)
    'wing': '#C6ABF6', 'wingSh': '#A688E6', 'wingLn': '#7756C2', 'wingHi': '#EADFFF',
    # scarf (sunny yellow knit)
    'scarf': '#FFD23F', 'scarfSh': '#F0AE1E', 'scarfLn': '#C08310', 'scarfHi': '#FFF0A0',
    # face
    'eye': '#FFFFFF', 'pupil': '#3A2747', 'mouth': '#A2361A', 'cheek': '#FF8FB3', 'tongue': '#FF8BA6',
    # water / ice
    'drop': '#8FDBF5', 'dropLn': '#2E8FBF', 'ice': '#E6F7FF', 'iceLn': '#5AAFD8',
    # notes
    'pink': '#FF4FA0', 'pinkLn': '#B01E68', 'pinkHi': '#FFB8D8',
    'violet': '#9A5BEF', 'violetLn': '#5A2BA8', 'violetHi': '#D9C2FF',
    'mint': '#2ED3B0', 'mintLn': '#118672', 'mintHi': '#B6F6E5',
    # hearts
    'heart': '#FF5F6D', 'heartSh': '#E5414F', 'heartLn': '#A92634', 'heartHi': '#FFC2C6',
    'snow': '#FFFFFF', 'snowLn': '#A9C3DD',
    'heartE': '#EAF1FA', 'heartELn': '#9DB1CB',
    # beluga
    'bel': '#F4F8FC', 'belSh': '#D3E1F0', 'belLn': '#7E98B6', 'belEye': '#2B3550',
    # icon badge
    'navy': '#1C2A5E', 'navyLn': '#0E1738', 'navySh': '#16224D',
    'aurora': '#4FE3A2', 'aurora2': '#9AF7CF', 'star': '#FFF6C9',
}

SW = 4  # outline width


def svg(vb, body, defs=''):
    w, h = vb.split()[2], vb.split()[3]
    d = '<defs>%s</defs>\n' % defs if defs else ''
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="%s" width="%s" height="%s">\n%s%s\n</svg>\n'
            % (vb, w, h, d, body))


def g(content, transform=None, opacity=None, extra=''):
    a = ''
    if transform:
        a += ' transform="%s"' % transform
    if opacity is not None:
        a += ' opacity="%s"' % opacity
    return '<g%s%s>%s</g>' % (a, extra, content)


def st(fill, ln, sw=SW):
    s = 'fill="%s"' % fill
    if ln:
        s += ' stroke="%s" stroke-width="%s" stroke-linejoin="round" stroke-linecap="round"' % (ln, sw)
    return s


def path(d, fill, ln=None, sw=SW, extra=''):
    return '<path d="%s" %s%s/>' % (d, st(fill, ln, sw), extra)


def ell(cx, cy, rx, ry, fill, ln=None, sw=SW, extra=''):
    return '<ellipse cx="%g" cy="%g" rx="%g" ry="%g" %s%s/>' % (cx, cy, rx, ry, st(fill, ln, sw), extra)


def circ(cx, cy, r, fill, ln=None, sw=SW, extra=''):
    return '<circle cx="%g" cy="%g" r="%g" %s%s/>' % (cx, cy, r, st(fill, ln, sw), extra)


def line(d, color, sw=SW, extra=''):
    return ('<path d="%s" fill="none" stroke="%s" stroke-width="%s" stroke-linecap="round" '
            'stroke-linejoin="round"%s/>' % (d, color, sw, extra))


def f(v):
    return ('%.1f' % v).rstrip('0').rstrip('.')


def smooth(pts, closed=True, k=1.0):
    """Catmull-Rom spline through pts as a cubic Bezier path string."""
    n = len(pts)
    d = 'M%s,%s' % (f(pts[0][0]), f(pts[0][1]))
    rng = range(n) if closed else range(n - 1)
    for i in rng:
        p0 = pts[(i - 1) % n] if (closed or i > 0) else pts[0]
        p1 = pts[i]
        p2 = pts[(i + 1) % n]
        p3 = pts[(i + 2) % n] if (closed or i + 2 < n) else pts[-1]
        c1 = (p1[0] + (p2[0] - p0[0]) * k / 6, p1[1] + (p2[1] - p0[1]) * k / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) * k / 6, p2[1] - (p3[1] - p1[1]) * k / 6)
        d += ' C%s,%s %s,%s %s,%s' % (f(c1[0]), f(c1[1]), f(c2[0]), f(c2[1]), f(p2[0]), f(p2[1]))
    return d + (' Z' if closed else '')


def sample(pts, per=8):
    """Sample an open Catmull-Rom curve into a dense polyline."""
    out = []
    n = len(pts)
    for i in range(n - 1):
        p0 = pts[max(i - 1, 0)]
        p1, p2 = pts[i], pts[i + 1]
        p3 = pts[min(i + 2, n - 1)]
        for s in range(per):
            t = s / per
            t2, t3 = t * t, t * t * t
            x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2
                       + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3)
            y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2
                       + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
            out.append((x, y))
    out.append(pts[-1])
    return out


def tapered(pts, w0, w1):
    """Closed outline of a tube along pts whose width goes from w0 to w1 (round tip)."""
    c = sample(pts)
    n = len(c)
    L, R = [], []
    for i in range(n):
        a = c[max(i - 1, 0)]
        b = c[min(i + 1, n - 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        ln = math.hypot(dx, dy) or 1
        nx, ny = -dy / ln, dx / ln
        w = (w0 + (w1 - w0) * i / (n - 1)) / 2
        L.append((c[i][0] + nx * w, c[i][1] + ny * w))
        R.append((c[i][0] - nx * w, c[i][1] - ny * w))
    d = 'M' + ' L'.join('%s,%s' % (f(x), f(y)) for x, y in L)
    # round tip
    tx, ty = c[-1]
    r = w1 / 2
    d += ' A%s,%s 0 0 1 %s,%s' % (f(r), f(r), f(R[-1][0]), f(R[-1][1]))
    d += ' L' + ' L'.join('%s,%s' % (f(x), f(y)) for x, y in reversed(R))
    d += ' A%s,%s 0 0 1 %s,%s Z' % (f(w0 / 2), f(w0 / 2), f(L[0][0]), f(L[0][1]))
    return d


class Ids:
    """Unique clipPath ids per file."""
    def __init__(self):
        self.n = 0
        self.defs = ''

    def clip(self, d):
        self.n += 1
        i = 'c%d' % self.n
        self.defs += '<clipPath id="%s"><path d="%s"/></clipPath>' % (i, d)
        return i


def shaded(d, fill, sh, ln, shade_d, ids, hi=None):
    """Shape with flat fill, a clipped shadow shape, optional highlight, then the outline on top."""
    cid = ids.clip(d)
    out = path(d, fill)
    out += g(path(shade_d, sh) + (hi or ''), extra=' clip-path="url(#%s)"' % cid)
    out += path(d, 'none', ln)
    return out


# ================================================================ EMBER
# Shared geometry (all poses): the same torso, the same head shape, the same
# body centre. Only feet, arms, wings, tail, scarf ends and the face change.

HEAD = [(58, 19), (76, 21), (90, 31), (98, 43), (104, 53), (101, 63), (88, 70), (68, 74),
        (46, 71), (34, 61), (31, 45), (38, 29)]
TORSO_C = (58, 91)
TORSO_R = (24, 19)          # torso bottom (outer) at 110 + 2


def head_d(dy=0, rot=0):
    pts = HEAD
    if rot:
        a = math.radians(rot)
        cx, cy = 66, 48
        pts = [(cx + (x - cx) * math.cos(a) - (y - cy) * math.sin(a),
                cy + (x - cx) * math.sin(a) + (y - cy) * math.cos(a)) for x, y in pts]
    return smooth([(x, y + dy) for x, y in pts])


def horns(dy=0):
    out = ''
    for (x, y, a) in ((50, 21, -24), (66, 18, -8)):
        out += ell(x, y + dy, 5, 8.5, P['spike'], P['spikeLn'], 3.5, ' transform="rotate(%g %g %g)"' % (a, x, y + dy))
    return out


def spikes(dy_head=0):
    """Rounded back spikes along the head's back and the torso's back (drawn behind)."""
    out = ''
    for (x, y, a, s) in ((37, 28, -50, 1.0), (30, 40, -75, 1.0), (29, 53, -95, 0.95)):
        out += ell(x, y + dy_head, 5.5 * s, 7.5 * s, P['spike'], P['spikeLn'], 3.5,
                   ' transform="rotate(%g %g %g)"' % (a + 90, x, y + dy_head))
    for (x, y, a) in ((35, 82, -110), (33, 95, -150)):
        out += ell(x, y, 5, 6.5, P['spike'], P['spikeLn'], 3.5, ' transform="rotate(%g %g %g)"' % (a + 90, x, y))
    return out


def torso(ids):
    cx, cy = TORSO_C
    rx, ry = TORSO_R
    d = 'M%g,%g A%g,%g 0 1 1 %g,%g A%g,%g 0 1 1 %g,%g Z' % (cx - rx, cy, rx, ry, cx + rx, cy, rx, ry, cx - rx, cy)
    out = shaded(d, P['body'], P['bodySh'], P['bodyLn'],
                 'M20,80 C30,96 46,108 70,112 L20,120 Z', ids)
    # cream belly with a warm glow
    out += ell(66, 93, 13.5, 14.5, P['belly'])
    out += path('M54,99 C58,106 68,109 76,104 C74,108 70,109 66,109 C60,109 55,105 54,99 Z', P['bellySh'])
    out += ell(66, 90, 7.5, 8, P['bellyGlow'], extra=' opacity="0.9"')
    for yy in (85, 93, 101):  # soft belly plate lines
        out += line('M%g,%g Q66,%g %g,%g' % (57, yy, yy + 2.5, 75, yy), P['bellySh'], 2)
    return out


def head(ids, dy=0, rot=0):
    d = head_d(dy, rot)
    out = shaded(d, P['body'], P['bodySh'], P['bodyLn'],
                 'M20,%g C36,%g 62,%g 108,%g L108,90 L20,90 Z' % (56 + dy, 70 + dy, 74 + dy, 58 + dy), ids,
                 hi=ell(50, 30 + dy, 9, 5, P['bodyHi'], extra=' transform="rotate(-25 50 %g)"' % (30 + dy)))
    # snout nostril
    out += ell(97, 50 + dy, 2, 1.5, P['bodyLn'], extra=' transform="rotate(-20 97 %g)"' % (50 + dy))
    return out


def eyes(kind, dy=0):
    out = ''
    E = ((60, 44 + dy, 10.5), (83, 42 + dy, 8.5))
    if kind in ('open', 'wide', 'puff'):
        for (x, y, r) in E:
            rr = r + (0.8 if kind == 'wide' else 0)
            out += ell(x, y, rr, rr * 1.12, P['eye'], P['bodyLn'], 3.5)
            pr = rr * 0.66
            px, py = x + rr * 0.22, y + 1
            out += ell(px, py, pr, pr * 1.12, P['pupil'])
            out += circ(px + pr * 0.35, py - pr * 0.45, pr * 0.42, '#FFFFFF')
            out += circ(px - pr * 0.35, py + pr * 0.5, pr * 0.2, '#FFFFFF')
    elif kind == 'happy':
        for (x, y, r) in E:
            out += line('M%g,%g Q%g,%g %g,%g' % (x - r * 0.7, y + 2, x, y - r * 0.8, x + r * 0.7, y + 2), P['pupil'], 4)
    elif kind == 'dizzy':
        for (x, y, r) in E:
            out += ell(x, y, r, r * 1.1, P['eye'], P['bodyLn'], 3.5)
            s = r / 10.5
            out += line('M%g,%g A%g,%g 0 1 1 %g,%g A%g,%g 0 1 1 %g,%g A%g,%g 0 1 1 %g,%g'
                        % (x - 6 * s, y, 6 * s, 6 * s, x + 6 * s, y, 3.6 * s, 3.6 * s, x - 1.2 * s, y,
                           1.6 * s, 1.6 * s, x + 2 * s, y), P['pupil'], 2.4)
    elif kind == 'sleep':
        for (x, y, r) in E:
            out += line('M%g,%g Q%g,%g %g,%g' % (x - r * 0.75, y, x, y + r * 0.7, x + r * 0.75, y), P['pupil'], 3.5)
            out += line('M%g,%g L%g,%g' % (x - r * 0.8, y - 0.5, x - r * 1.05, y - 2), P['pupil'], 2.5)
    return out


def brows(dy=0):
    return (line('M%g,%g Q%g,%g %g,%g' % (53, 29 + dy, 59, 26 + dy, 65, 28 + dy), P['bodyLn'], 2.5)
            + line('M%g,%g Q%g,%g %g,%g' % (79, 29 + dy, 84, 27 + dy, 88, 29 + dy), P['bodyLn'], 2.5))


def mouth(kind, dy=0):
    if kind == 'smile':
        return line('M%g,%g Q%g,%g %g,%g' % (82, 60 + dy, 89, 66 + dy, 97, 59 + dy), P['mouth'], 3)
    if kind == 'open':
        o = path('M%g,%g Q%g,%g %g,%g Q%g,%g %g,%g Z' % (81, 59 + dy, 90, 61 + dy, 98, 57 + dy,
                                                     92, 72 + dy, 81, 59 + dy), P['mouth'], P['mouth'], 2.5)
        o += path('M%g,%g Q%g,%g %g,%g Q%g,%g %g,%g Z' % (85, 65 + dy, 90, 62 + dy, 95, 63 + dy,
                                                      91, 70 + dy, 85, 65 + dy), P['tongue'])
        return o
    if kind == 'puff':
        return ell(91, 61 + dy, 3, 2.6, P['mouth'])
    if kind == 'wobble':
        return line('M%g,%g q2.5,-3 5,0 t5,0 t5,0' % (82, 62 + dy), P['mouth'], 2.8)
    if kind == 'sleep':
        return line('M%g,%g Q%g,%g %g,%g' % (85, 61 + dy, 90, 64 + dy, 95, 60 + dy), P['mouth'], 2.8)
    return ''


def cheeks(dy=0, big=False):
    s = 1.35 if big else 1.0
    return (ell(50, 57 + dy, 6 * s, 4 * s, P['cheek'], extra=' opacity="0.85"')
            + ell(79, 57 + dy, 4.5 * s, 3.2 * s, P['cheek'], extra=' opacity="0.8"'))


def foot(x, y, rot=0, w=11):
    """A round little foot whose bottom outer edge touches y (when rot=0). Three cream toe beans."""
    cy = y - 2 - 5.5
    out = ell(x, cy, w, 5.5, P['body'], P['bodyLn'])
    out += path('M%g,%g Q%g,%g %g,%g' % (x - w + 2, cy + 1, x, cy + 6, x + w - 2, cy + 1), 'none', P['bodySh'], 2.5)
    for dx in (-0.45, 0, 0.45):
        out += ell(x + w * 0.62 + dx * 4, cy + 1 + abs(dx) * 2, 1.8, 1.4, P['belly'])
    if rot:
        return g(out, 'rotate(%g %g %g)' % (rot, x, cy))
    return out


def leg(hip, foot_xy):
    return (line('M%g,%g L%g,%g' % (hip + foot_xy), P['bodyLn'], 14)
            + line('M%g,%g L%g,%g' % (hip + foot_xy), P['body'], 6.5))


def arm(sx, sy, hx, hy, hand=True):
    out = line('M%g,%g L%g,%g' % (sx, sy, hx, hy), P['bodyLn'], 13)
    out += line('M%g,%g L%g,%g' % (sx, sy, hx, hy), P['body'], 5.5)
    if hand:
        out += circ(hx, hy, 5, P['body'], P['bodyLn'], 3.5)
    return out


def wing(bx, by, ang, L, far=False):
    """A tiny bat-like wing from base (bx,by) pointing at angle ang (deg, screen), length L.
    Rounded leading-edge bone, two soft finger points on the trailing edge."""
    s = L / 30.0
    d = ('M0,-4 C%g,%g %g,%g %g,%g '                      # leading edge to the tip
         'Q%g,%g %g,%g Q%g,%g %g,%g Q%g,%g %g,%g Z'          # concave scallops -> finger points -> base
         % (7 * s, -13 * s, 22 * s, -17 * s, 31 * s, -11 * s,
            21 * s, -3 * s, 23 * s, 6 * s,
            16 * s, 1 * s, 12 * s, 9 * s,
            6 * s, 3 * s, 0, 5))
    fill = P['wingSh'] if far else P['wing']
    out = path(d, fill, P['wingLn'], 3.5)
    if not far:
        out += line('M2,0 L%g,%g M2,1 L%g,%g' % (21 * s, 2 * s, 11 * s, 6 * s), P['wingSh'], 2.2)
        out += line('M3,-4 C%g,%g %g,%g %g,%g' % (9 * s, -10 * s, 18 * s, -12 * s, 26 * s, -10 * s), P['wingHi'], 2.2)
    else:
        out += line('M2,0 L%g,%g M2,1 L%g,%g' % (21 * s, 2 * s, 11 * s, 6 * s), P['wingLn'], 1.8, ' opacity="0.5"')
    return g(out, 'translate(%g %g) rotate(%g)' % (bx, by, ang))


def tail(kind='sit'):
    if kind == 'sit':
        pts = [(42, 100), (28, 106), (14, 100), (9, 86), (16, 76), (24, 80)]
    elif kind == 'air':
        pts = [(40, 98), (26, 102), (13, 96), (8, 84), (12, 72), (20, 70)]
    elif kind == 'fall':
        pts = [(40, 96), (26, 92), (14, 84), (10, 72), (15, 62), (22, 64)]
    else:  # sleep: wraps round the front of the feet
        pts = [(38, 100), (40, 111), (60, 113), (84, 110), (98, 102), (104, 92)]
    d = tapered(pts, 15, 6)
    out = path(d, P['body'], P['bodyLn'])
    # peach tip tuft
    tx, ty = pts[-1]
    px, py = pts[-2]
    a = math.degrees(math.atan2(ty - py, tx - px))
    tip = 'M0,0 C2,-7 9,-8 12,-2 C9,-1 9,3 12,4 C8,9 1,7 0,0 Z'
    out += g(path(tip, P['spike'], P['spikeLn'], 3), 'translate(%g %g) rotate(%g)' % (tx - 1, ty, a))
    return out


def scarf_band(ids, dy=0):
    d = ('M%g,%g C%g,%g %g,%g %g,%g C%g,%g %g,%g %g,%g C%g,%g %g,%g %g,%g C%g,%g %g,%g %g,%g Z'
         % (36, 66 + dy, 50, 71 + dy, 72, 73 + dy, 86, 68 + dy,
            90, 70 + dy, 90, 75 + dy, 86, 77 + dy,
            72, 82 + dy, 50, 81 + dy, 35, 75 + dy,
            32, 72 + dy, 33, 68 + dy, 36, 66 + dy))
    out = shaded(d, P['scarf'], P['scarfSh'], P['scarfLn'],
                 'M20,%g C45,%g 70,%g 100,%g L100,100 L20,100 Z' % (77 + dy, 83 + dy, 82 + dy, 74 + dy), ids)
    for x in (44, 52, 60, 68, 76, 83):  # knit ribs
        y0 = 70 + dy + (0 if x < 80 else -1)
        out += line('M%g,%g L%g,%g' % (x, y0 + (2 if 48 < x < 80 else 0), x - 1, y0 + 6.5), P['scarfSh'], 2)
    out += line('M%g,%g C%g,%g %g,%g %g,%g' % (42, 68 + dy, 54, 72 + dy, 66, 74 + dy, 78, 72 + dy), P['scarfHi'], 2)
    return out


def scarf_end(pts, w=7.5):
    d = tapered(pts, w, w * 0.85)
    out = path(d, P['scarf'], P['scarfLn'], 3.5)
    # fringe stripe near the tip
    tx, ty = pts[-1]
    px, py = pts[-2]
    a = math.degrees(math.atan2(ty - py, tx - px))
    out += g(line('M-4,-3.5 L-4,3.5', P['scarfSh'], 2.5), 'translate(%g %g) rotate(%g)' % (tx, ty, a))
    return out


SCARF_ENDS = {
    'sit': ([(40, 76), (37, 87), (37, 98)], [(38, 75), (31, 84), (28, 94)]),
    'jump': ([(39, 77), (28, 88), (16, 95)], [(38, 76), (25, 82), (12, 86)]),
    'flap': ([(39, 77), (27, 88), (15, 96)], [(38, 76), (24, 82), (10, 86)]),
    'fall': ([(38, 74), (28, 66), (22, 54)], [(37, 72), (31, 60), (31, 48)]),
}


def upper(ids, eye='open', mth='smile', big_cheek=False, dy=0, brow=False):
    out = horns(dy) + head(ids, dy)
    out += cheeks(dy, big_cheek) + eyes(eye, dy) + mouth(mth, dy)
    if brow:
        out += brows(dy)
    return out


def dragon(pose):
    ids = Ids()
    out = ''
    if pose in ('sit', 'crouch', 'splash'):
        e1, e2 = SCARF_ENDS['sit']
        body = tail('sit')
        body += wing(50, 76, -118, 24, far=True)
        body += spikes()
        body += foot(44, 112, w=10)
        body += arm(44, 82, 38, 94, hand=False)
        body += torso(ids)
        body += wing(42, 82, -142, 30)
        body += scarf_end(e2) + scarf_end(e1)
        face = ('dizzy', 'wobble') if pose == 'splash' else ('open', 'smile')
        body += upper(ids, *face)
        body += scarf_band(ids)
        body += arm(74, 82, 79, 93)
        body += foot(70, 112)
        if pose == 'splash':
            body += splash_bits()
        if pose == 'crouch':
            out = g(body, 'translate(60 112) scale(1.08 0.88) translate(-60 -112)')
        else:
            out = body
    elif pose == 'jump':
        e1, e2 = SCARF_ENDS['jump']
        out += tail('air')
        out += wing(48, 74, -118, 36, far=True)
        out += spikes()
        out += leg((48, 102), (38, 108)) + foot(36, 113, rot=40, w=9)
        out += arm(46, 82, 32, 72)
        out += torso(ids)
        out += leg((66, 104), (58, 110)) + foot(56, 115, rot=30, w=9)
        out += wing(42, 80, -140, 34)
        out += scarf_end(e2) + scarf_end(e1)
        out += upper(ids, 'wide', 'open', brow=True)
        out += scarf_band(ids)
        out += arm(74, 80, 90, 70)
    elif pose == 'flap':
        e1, e2 = SCARF_ENDS['flap']
        out += tail('air')
        out += wing(50, 72, -98, 48, far=True)
        out += spikes()
        out += leg((48, 102), (40, 109)) + foot(38, 114, rot=30, w=9)
        out += arm(46, 82, 32, 76)
        out += torso(ids)
        out += leg((66, 104), (62, 111)) + foot(60, 115, rot=20, w=9)
        out += wing(42, 78, -126, 44)
        out += scarf_end(e2) + scarf_end(e1)
        out += upper(ids, 'happy', 'open')
        out += scarf_band(ids)
        out += arm(74, 80, 90, 72)
    elif pose == 'fall':
        e1, e2 = SCARF_ENDS['fall']
        out += tail('fall')
        out += wing(48, 76, -128, 32, far=True)
        out += spikes()
        out += leg((46, 104), (40, 112)) + foot(40, 118, w=9)
        out += arm(46, 82, 28, 76)
        out += torso(ids)
        out += leg((68, 104), (76, 112)) + foot(78, 118, w=9)
        out += wing(40, 84, -172, 34)
        out += scarf_end(e2) + scarf_end(e1)
        out += upper(ids, 'puff', 'puff', big_cheek=True)
        out += scarf_band(ids)
        out += arm(74, 82, 92, 76)
    elif pose == 'sleep':
        dy, rot = 7, 9
        out += wing(50, 78, -140, 20, far=True)
        out += spikes(dy)
        out += torso(ids)
        out += wing(42, 86, -160, 26)
        hd = horns() + head(ids) + cheeks() + eyes('sleep') + mouth('sleep')
        out += g(hd, 'translate(0 %g) rotate(%g 60 74)' % (dy, rot))
        # scarf as a blanket over the torso
        bl = smooth([(34, 82), (52, 78), (74, 79), (86, 86), (88, 98), (80, 106), (58, 108), (38, 104), (30, 94)])
        out += shaded(bl, P['scarf'], P['scarfSh'], P['scarfLn'], 'M20,98 C40,108 70,108 100,96 L100,120 L20,120 Z', ids)
        for x in (42, 50, 58, 66, 74, 81):
            out += line('M%g,84 L%g,102' % (x, x - 1), P['scarfSh'], 2)
        out += line('M40,85 C52,81 66,81 78,84', P['scarfHi'], 2)
        out += tail('sleep')
        out += arm(70, 90, 82, 88)
    return svg('0 0 120 120', out, ids.defs)


def drop(x, y, s=1.0):
    d = 'M%g,%g C%g,%g %g,%g %g,%g A%g,%g 0 1 1 %g,%g C%g,%g %g,%g %g,%g Z' % (
        x, y - 7 * s, x + 1 * s, y - 4 * s, x + 4 * s, y - 1 * s, x + 4 * s, y + 1.5 * s,
        4 * s, 4 * s, x - 4 * s, y + 1.5 * s, x - 4 * s, y - 1 * s, x - 1 * s, y - 4 * s, x, y - 7 * s)
    return path(d, P['drop'], P['dropLn'], 2) + circ(x - 1.4 * s, y + 0.5 * s, 1.2 * s, '#FFFFFF')


def splash_bits():
    out = drop(44, 12) + drop(76, 9, 0.9) + drop(22, 40, 0.85) + drop(112, 34, 0.8) + drop(16, 66, 0.7)
    # wet sheen streaks on the head
    out += line('M46,36 L46,44', P['drop'], 2.5) + line('M70,28 L70,34', P['drop'], 2.5)
    # tiny icicle on the nose tip
    out += path('M100,60 L106,60 L103,71 Z', P['ice'], P['iceLn'], 2)
    # shiver lines
    out += line('M110,72 q3,3 0,6 q-3,3 0,6', P['iceLn'], 2.2) + line('M8,96 q3,3 0,6 q-3,3 0,6', P['iceLn'], 2.2)
    return out


# ================================================================ NOTES
def halo(tint):
    return circ(32, 32, 30, tint, extra=' opacity="0.30"') + circ(32, 32, 25, '#FFFFFF', extra=' opacity="0.32"')


def rimmed(shape_fn, fill, ln):
    """White rim (wide white stroke) underneath the coloured outline."""
    return shape_fn('#FFFFFF', '#FFFFFF', 11) + shape_fn(fill, ln, SW)


def eighth_shape(fl, l, w):
    head_ = ell(24, 45, 10.5, 8, fl, l, w, ' transform="rotate(-20 24 45)"')
    stem = path('M30,43 L30,13 Q30,9 34,10 C43,13 50,20 48,32 C46,27 42,24 37,23 L37,43 Z', fl, l, w)
    return stem + head_


def beamed_shape(fl, l, w):
    beam = path('M18,17 L49,10 L49,40 L42,40 L42,19 L25,23 L25,46 L18,46 Z', fl, l, w)
    heads = (ell(15, 47, 9, 7, fl, l, w, ' transform="rotate(-20 15 47)"')
             + ell(39, 41, 9, 7, fl, l, w, ' transform="rotate(-20 39 41)"'))
    return beam + heads


def note_eighth():
    out = halo(P['pinkHi']) + rimmed(eighth_shape, P['pink'], P['pinkLn'])
    out += ell(20, 42, 3.5, 2.2, P['pinkHi'], extra=' transform="rotate(-20 20 42)"')
    out += line('M33.5,16 L33.5,30', P['pinkHi'], 2.2)
    return svg('0 0 64 64', out)


def note_beamed():
    out = halo(P['violetHi']) + rimmed(beamed_shape, P['violet'], P['violetLn'])
    out += path('M24,16 L44,12 L44,14 L24,18 Z', P['violetHi'])
    out += ell(12, 45, 3, 2, P['violetHi'], extra=' transform="rotate(-20 12 45)"')
    out += ell(36, 39, 3, 2, P['violetHi'], extra=' transform="rotate(-20 36 39)"')
    return svg('0 0 64 64', out)


def note_quarter():
    def shp(fl, l, w):
        stem = path('M34,44 L34,10 L41,10 L41,44 Z', fl, l, w)
        head_ = ell(29, 45, 12, 9, fl, l, w, ' transform="rotate(-20 29 45)"')
        return stem + head_
    out = halo(P['mintHi']) + rimmed(shp, P['mint'], P['mintLn'])
    out += ell(25, 42, 4, 2.5, P['mintHi'], extra=' transform="rotate(-20 25 42)"')
    out += line('M37.5,15 L37.5,30', P['mintHi'], 2.5)
    return svg('0 0 64 64', out)


# ================================================================ HEARTS (warm knitted hearts with a snow rim)
HEART = 'M32,52 C20,44 6,34 6,20 C6,10 13,4 21,4 C26,4 30,7 32,11 C34,7 38,4 43,4 C51,4 58,10 58,20 C58,34 44,44 32,52 Z'


def heart_full():
    ids = Ids()
    sh = 'M0,30 C14,44 50,44 64,26 L64,60 L0,60 Z'
    knit = ''
    for (x, y) in ((22, 24), (32, 30), (42, 24), (27, 36), (37, 36), (32, 42)):  # knit "V" stitches
        knit += line('M%g,%g L%g,%g L%g,%g' % (x - 3.5, y - 3, x, y + 1, x + 3.5, y - 3), P['heartSh'], 2.2)
    out = shaded(HEART, P['heart'], P['heartSh'], P['heartLn'], sh, ids, hi=knit)
    # snow rim on the two bumps
    snow = ('M8,17 C8,8 15,4 21,4 C26,4 30,7 32,11 C34,7 38,4 43,4 C50,4 56,8 56,16 '
            'C53,19 50,15 47,18 C44,21 41,16 38,19 C35,22 33,18 32,17 C30,20 27,21 25,18 '
            'C22,15 19,20 16,18 C13,16 11,20 8,17 Z')
    out += path(snow, P['snow'], P['snowLn'], 2.5)
    out += ell(19, 9, 4, 2.2, '#EAF6FF', extra=' transform="rotate(-20 19 9)"')
    out += ell(14, 26, 3, 4.5, P['heartHi'], extra=' transform="rotate(25 14 26)" opacity="0.9"')
    return svg('0 0 64 56', out, ids.defs)


def heart_empty():
    out = path(HEART, P['heartE'], P['heartELn'], extra=' opacity="0.9"')
    out += line('M10,17 C14,14 18,19 22,16 C26,13 30,19 32,16 C35,19 38,13 42,16 C46,19 50,14 54,16',
                P['heartELn'], 2)
    return svg('0 0 64 56', out)


# ================================================================ BELUGA
def beluga(frame):
    ids = Ids()
    bob = 0 if frame == 0 else -2
    # back (left) rising into a big round melon head with a short beak (right); continues below the waterline
    body = smooth([(2, 72), (6, 58), (16, 50), (30, 48), (42, 44), (50, 32), (60, 20), (74, 16), (85, 24),
                   (87, 36), (84, 44), (88, 50), (86, 58), (76, 66), (60, 76), (30, 80)])
    out = shaded(body, P['bel'], P['belSh'], P['belLn'],
                 'M0,60 C24,66 60,70 92,58 L92,90 L0,90 Z', ids,
                 hi=ell(66, 24, 8, 4.5, '#FFFFFF', extra=' transform="rotate(-25 66 24)"'))
    # beak crease + smile
    out += line('M83,45 Q78,48 74,51', P['belLn'], 2.4)
    out += line('M86,52 Q80,58 72,55', P['belLn'], 2.4)
    # eye + cheek
    out += circ(72, 38, 3.8, P['belEye']) + circ(73.3, 36.6, 1.4, '#FFFFFF')
    out += ell(68, 47, 4.2, 2.8, P['cheek'], extra=' opacity="0.8"')
    # little flipper at the waterline
    # back ridge
    out += line('M14,54 C20,51 26,50 32,50', P['belSh'], 3)
    # blowhole
    out += ell(57, 24, 2.6, 1.3, P['belLn'], extra=' transform="rotate(-30 57 24)"')
    if frame == 1:  # little spout
        out += path('M57,21 C53,14 51,9 47,7 C53,9 55,12 57,16 C59,12 61,9 67,7 C63,9 61,14 57,21 Z',
                    P['drop'], P['dropLn'], 2)
        out += drop(46, 9, 0.6) + drop(68, 8, 0.6) + drop(57, 4, 0.55)
    out = g(out, 'translate(0 %g)' % bob)
    # ripples at the waterline y 62
    out += line('M2,62 q6,-3 12,0 M74,64 q6,-3 12,0', '#FFFFFF', 2.5, ' opacity="0.9"')
    return svg('0 0 90 80', out, ids.defs)


# ================================================================ ICON
def star4(x, y, r, color):
    return path('M%g,%g Q%g,%g %g,%g Q%g,%g %g,%g Q%g,%g %g,%g Q%g,%g %g,%g Z'
                % (x, y - r, x + r * 0.18, y - r * 0.18, x + r, y, x + r * 0.18, y + r * 0.18, x, y + r,
                   x - r * 0.18, y + r * 0.18, x - r, y, x - r * 0.18, y - r * 0.18, x, y - r), color)


def icon():
    ids = Ids()
    cid = ids.clip('M128,10 A118,118 0 1 1 127.9,10 Z')
    out = circ(128, 128, 118, P['navy'])
    inner = ''
    # aurora band (two soft green ribbons)
    inner += path('M-10,120 C40,70 90,110 140,80 C190,50 230,80 270,50 L270,96 C230,124 190,96 140,124 '
                  'C90,152 40,112 -10,160 Z', P['aurora'], extra=' opacity="0.55"')
    inner += path('M-10,118 C40,78 90,112 140,88 C190,62 230,86 270,62 L270,74 C230,98 190,76 140,100 '
                  'C90,124 40,92 -10,132 Z', P['aurora2'], extra=' opacity="0.7"')
    inner += path('M0,236 C60,206 196,206 256,236 L256,256 L0,256 Z', P['navySh'])
    for (x, y, r) in ((48, 60, 6), (82, 34, 4), (206, 150, 5), (40, 168, 4), (222, 98, 3.5), (120, 30, 3)):
        inner += star4(x, y, r, P['star'])
    out += g(inner, extra=' clip-path="url(#%s)"' % cid)
    out += circ(128, 128, 118, 'none', P['navyLn'], 8)
    out += circ(128, 128, 104, 'none', P['aurora2'], 2.5, ' opacity="0.35"')
    # Ember's head + scarf, scaled up from the sprite (local sprite coords)
    hd = spikes() + horns() + head(ids) + cheeks() + eyes('open') + mouth('open')
    hd = hd + scarf_band(ids)
    # only the head part of the sprite (no torso spikes below the scarf): clip to y < 88
    hcid = ids.clip('M0,0 L120,0 L120,90 L0,90 Z')
    out += g(g(hd, extra=' clip-path="url(#%s)"' % hcid), 'translate(124 134) scale(2.1) translate(-66 -50)')
    # pink note top-right
    out += g(rimmed(beamed_shape, P['pink'], P['pinkLn']) + path('M24,16 L44,12 L44,14 L24,18 Z', P['pinkHi']),
             'translate(170 132) scale(1.05)')
    return svg('0 0 256 256', out, ids.defs)


def main():
    os.makedirs(OUT, exist_ok=True)
    files = {}
    for k in ('sit', 'crouch', 'jump', 'flap', 'fall', 'splash', 'sleep'):
        files['dragon_%s.svg' % k] = dragon(k)
    files['note_eighth.svg'] = note_eighth()
    files['note_beamed.svg'] = note_beamed()
    files['note_quarter.svg'] = note_quarter()
    files['heart_full.svg'] = heart_full()
    files['heart_empty.svg'] = heart_empty()
    files['beluga_0.svg'] = beluga(0)
    files['beluga_1.svg'] = beluga(1)
    files['icon.svg'] = icon()
    for name, data in files.items():
        with open(os.path.join(OUT, name), 'w') as fh:
            fh.write(data)
    print('wrote %d files to %s' % (len(files), OUT))


if __name__ == '__main__':
    main()
