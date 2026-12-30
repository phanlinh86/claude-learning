#!/usr/bin/env python3
"""Character / UI art generator for Kai's Pirate Island Hide & Seek (character artist A). DESIGN.md §0.1, §0.2, §3, §4.1.

Writes (relative to game/assets/default/):
  characters/kai_{idle,blink,talk,happy,cheer,think,oops,cover,peek}.svg   0 0 256 300
        Kai the tiny seafoam dragon in a little cocoa pirate tricorn, standing, facing the viewer turned slightly right.
        FEET anchor (128, 292) (bottom of the feet). The body (wings, tail, back spikes, legs, round body, belly plates)
        is IDENTICAL in every frame; the head is identical too (only rotated about the neck (128,178) in `oops`);
        eyes, brows, mouth and the two little arms ("wing-claws") change.
          idle · blink (eyes shut) · talk (mouth open) · happy (big smile) · cheer (both claws up) · think (claw to chin)
          oops (head tilt "hmm?", never sad) · cover (both claws over the eyes: counting)
          peek (one claw lowered, one eye peeks)
  characters/kai_full_wave.svg   0 0 256 300   title pose: waving, happy face (same body, feet (128,292))
  characters/critter.svg, characters/critter_pop.svg   0 0 128 128   a little coral crab rising out of a sand mound;
        claws down / both claws up (snapping). Sand bottom ≈ y 122, centre x 64
  icon.svg   0 0 512 512   full bleed: Kai peeking out from behind a palm-fern clump on a beach, the sea with a little
        ship, a friend's red tricorn hat peeking out of a barrel. No text.

Usage: python3 tools/art_kai.py [outDir]
Rules (DESIGN.md §0.2, §3): 100 % original (no famous movie dragon), friendly (no teeth, no fire), flat cartoon,
≈4 px outline in a darker tone of the fill (never black), one-step cel shading + one soft highlight upper-left, no
<text>/fonts/scripts/external refs, no filters. width/height = viewBox. Deterministic (byte-identical re-runs).
"""
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'game', 'assets', 'default')

# ---------------------------------------------------------------- palette (DESIGN.md §0.2)
P = {
    'skin': '#A8DCCB', 'shade': '#86C4B1', 'line': '#4E8C7C', 'hi': '#D4F1E7', 'muzzle': '#C4EADC',
    'belly': '#FFF1D6', 'bellySh': '#F2DDB6', 'bellyLn': '#C9A97C',
    'wing': '#CFC8E2', 'wingSh': '#9D94BE', 'wingLn': '#7C729F',
    'cream': '#FFF1D6', 'creamSh': '#EEDAB4', 'creamLn': '#BFA27A',
    'hat': '#6B4A34', 'hatDk': '#4A3324', 'hatLn': '#3A281C', 'hatHi': '#86624A', 'trim': '#FFF4DC',
    'gold': '#F2C14E', 'goldLn': '#B5862A',
    'eye': '#2F2A3A', 'cheek': '#F6B1A0', 'mouth': '#7A3A48', 'tongue': '#F29AA6', 'brow': '#5E9E8C',
}
CR = {'body': '#E8957A', 'shade': '#D27A61', 'line': '#A85A48', 'hi': '#F4B9A2', 'belly': '#FFF1DE', 'bellySh': '#F3DCC2'}
SAND = {'base': '#F6E3B4', 'shade': '#E9CF94', 'line': '#C9A86A', 'wet': '#D9BE84'}
LW = 4.2  # outline width at viewBox 256
NECK = (128, 178)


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


def ell(cx, cy, rx, ry, extra='', rot=0):
    t = f' transform="rotate({f(rot)} {f(cx)} {f(cy)})"' if rot else ''
    return f'<ellipse cx="{f(cx)}" cy="{f(cy)}" rx="{f(rx)}" ry="{f(ry)}"{t} {extra}/>'


def circ(cx, cy, r, extra=''):
    return f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}" {extra}/>'


def path(d, extra=''):
    return f'<path d="{d}" {extra}/>'


def stroke(col, w, fill='none'):
    return f'fill="{fill}" stroke="{col}" stroke-width="{f(w)}" stroke-linecap="round" stroke-linejoin="round"'


def filled(fill, line, w=LW):
    return f'fill="{fill}" stroke="{line}" stroke-width="{f(w)}" stroke-linejoin="round"'


def smooth_d(pts, close=True):
    """Smooth path through pts (Catmull-Rom → cubic Bézier). (x, y, 'c') = sharp corner."""
    n = len(pts)
    d = f'M{f(pts[0][0])},{f(pts[0][1])}'
    rng = range(n) if close else range(n - 1)
    for i in rng:
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        if not close:
            p0 = pts[max(0, i - 1)]
            p3 = pts[min(n - 1, i + 2)]
        k1 = 0 if len(p1) > 2 else 1 / 6
        k2 = 0 if len(p2) > 2 else 1 / 6
        c1 = (p1[0] + (p2[0] - p0[0]) * k1, p1[1] + (p2[1] - p0[1]) * k1)
        c2 = (p2[0] - (p3[0] - p1[0]) * k2, p2[1] - (p3[1] - p1[1]) * k2)
        d += f' C{f(c1[0])},{f(c1[1])} {f(c2[0])},{f(c2[1])} {f(p2[0])},{f(p2[1])}'
    return d + (' Z' if close else '')


def clip(cid, d):
    return f'<clipPath id="{cid}"><path d="{d}"/></clipPath>'


def g_clip(cid, inner):
    return f'<g clip-path="url(#{cid})">{inner}</g>'


def bez(p0, p1, p2, p3, t):
    u = 1 - t
    return tuple(u ** 3 * a + 3 * u * u * t * b + 3 * u * t * t * c + t ** 3 * d for a, b, c, d in zip(p0, p1, p2, p3))


def tapered(p0, p1, p2, p3, w0, w1, n=14):
    """Closed outline of a cubic curve stroked with a width going w0 → w1 (round start cap)."""
    left, right = [], []
    for i in range(n + 1):
        t = i / n
        a = bez(p0, p1, p2, p3, max(0, t - 0.01))
        b = bez(p0, p1, p2, p3, min(1, t + 0.01))
        dx, dy = b[0] - a[0], b[1] - a[1]
        L = math.hypot(dx, dy) or 1
        nx, ny = -dy / L, dx / L
        c = bez(p0, p1, p2, p3, t)
        w = (w0 + (w1 - w0) * t) / 2
        left.append((c[0] + nx * w, c[1] + ny * w))
        right.append((c[0] - nx * w, c[1] - ny * w))
    pts = left + right[::-1]
    return smooth_d(pts)


# ======================================================================= KAI
# ---------------------------------------------------------------- wings (little bat wings behind the shoulders)
def wing_shape(side):
    """side -1 = viewer-left, +1 = viewer-right (mirrored about x 128)."""
    pts = [(92, 194), (78, 170), (58, 148), (30, 134, 'c'), (36, 152), (30, 170, 'c'), (46, 168), (48, 186, 'c'),
           (60, 182), (70, 198, 'c')]
    if side > 0:
        pts = [(256 - p[0], p[1]) + tuple(p[2:]) for p in pts]
    return smooth_d(pts)


def wings(p):
    defs, out = '', ''
    for side in (-1, 1):
        d = wing_shape(side)
        cid = f'{p}wg{side + 1}'
        defs += clip(cid, d)
        mx = (lambda x: x) if side < 0 else (lambda x: 256 - x)
        inner = ell(mx(70), 192, 34, 22, f'fill="{P["wingSh"]}" opacity=".55"')
        inner += ell(mx(60), 150, 16, 6, f'fill="#FFFFFF" opacity=".55"', -30 if side < 0 else 30)
        bones = ''
        for (x, y) in ((36, 152), (48, 186)):
            bones += path(f'M{f(mx(86))},{f(186)} Q{f(mx((86 + x) / 2 + 2))},{f((186 + y) / 2 - 6)} {f(mx(x + 4))},{f(y - 2)}',
                          stroke(P['wingSh'], 3))
        out += path(d, filled(P['wing'], P['wingLn'], 3.8)) + g_clip(cid, inner + bones) + path(d, stroke(P['wingLn'], 3.8))
    return defs, out


# ---------------------------------------------------------------- tail (spade tip) and back spikes
TAIL = ((176, 258), (214, 268), (236, 236), (222, 206))


def spade(x, y, s, ang, cid):
    """Spade tip pointing along `ang` (deg, 0 = up)."""
    d = ('M0,-22 C8,-14 15,-6 15,3 C15,11 8,13 3,9 C1.5,8 0.6,7 0,6 C-0.6,7 -1.5,8 -3,9 C-8,13 -15,11 -15,3 '
         'C-15,-6 -8,-14 0,-22 Z')
    inner = ell(5, 4, 12, 9, f'fill="{P["wingSh"]}" opacity=".6"') + ell(-5, -6, 3.5, 7, 'fill="#FFFFFF" opacity=".6"', 20)
    body_ = path(d, filled(P['wing'], P['wingLn'], 3.4 / s)) + g_clip(cid, inner) + path(d, stroke(P['wingLn'], 3.4 / s))
    return clip(cid, d), f'<g transform="translate({f(x)} {f(y)}) rotate({f(ang)}) scale({f(s)})">{body_}</g>'


def tail(p):
    defs, out = '', ''
    d = tapered(*TAIL, 30, 12)
    out += path(d, filled(P['skin'], P['line']))
    defs += clip(p + 'tl', d)
    out += g_clip(p + 'tl', path('M176,272 C214,282 246,246 232,210', stroke(P['shade'], 12)))
    out += path(d, stroke(P['line'], LW))
    sd, so = spade(221, 200, 1, -8, p + 'sp')
    defs += sd
    out += so
    return defs, out


def spike(x, y, ang, s=1.0):
    d = 'M-11,4 C-8,-6 -3,-15 2,-20 C5,-12 9,-4 11,4 Z'
    return (f'<g transform="translate({f(x)} {f(y)}) rotate({f(ang)}) scale({f(s)})">' +
            path(d, filled(P['cream'], P['creamLn'], 3.4)) + path('M4,-12 C6,-6 8,-2 9,2', stroke(P['creamSh'], 2.6)) + '</g>')


def spikes():
    # three soft cream spikes along the back (peeking out at the right edge, the back side as Kai turns right)
    return spike(182, 180, 52) + spike(194, 204, 72, 1.08) + spike(198, 232, 88, 1.0) + spike(210, 260, 120, 0.8)


# ---------------------------------------------------------------- legs / feet
def legs():
    out = ''
    for x, sd in ((96, -1), (160, 1)):
        out += ell(x, 268, 24, 20, filled(P['skin'], P['line']))
        out += ell(x + 8, 274, 14, 10, f'fill="{P["shade"]}"')
        out += ell(x + sd * 2, 282, 23, 10.5, filled(P['skin'], P['line'], 3.8))
        out += ell(x + 4 + sd * 2, 286, 14, 4, f'fill="{P["shade"]}"')
        for k in (-1, 0, 1):   # three little cream toe claws
            out += ell(x + sd * 2 + k * 9.5, 289.2, 3.6, 2.6, filled(P['cream'], P['creamLn'], 1.6))
    return out


# ---------------------------------------------------------------- body + belly plates
BODY = smooth_d([(128, 166), (164, 172), (188, 196), (198, 230), (190, 260), (164, 278), (128, 282), (92, 278), (66, 260),
                 (58, 230), (68, 196), (92, 172)])
BELLY = smooth_d([(128, 184), (152, 192), (162, 222), (156, 254), (128, 270), (100, 254), (94, 222), (104, 192)])


def body(p):
    defs = clip(p + 'bod', BODY) + clip(p + 'bel', BELLY)
    out = path(BODY, filled(P['skin'], P['line']))
    inner = ell(188, 250, 44, 54, f'fill="{P["shade"]}"')
    inner += ell(128, 290, 90, 22, f'fill="{P["shade"]}" opacity=".6"')
    inner += ell(84, 208, 12, 22, f'fill="{P["hi"]}"', 20)
    out += g_clip(p + 'bod', inner) + path(BODY, stroke(P['line'], LW))
    # cream belly plates
    out += path(BELLY, filled(P['belly'], P['bellyLn'], 3.2))
    bi = ell(156, 248, 26, 34, f'fill="{P["bellySh"]}"')
    for y in (206, 226, 246):
        bi += path(f'M92,{y - 4} Q128,{y + 8} 164,{y - 4}', stroke(P['bellyLn'], 2.6))
    bi += ell(112, 198, 8, 4, 'fill="#FFFFFF" opacity=".8"', -16)
    out += g_clip(p + 'bel', bi) + path(BELLY, stroke(P['bellyLn'], 3.2))
    return defs, out


# ---------------------------------------------------------------- head
HEAD = smooth_d([(128, 52), (168, 56), (196, 80), (206, 114), (200, 148), (176, 172), (128, 182), (80, 172), (56, 148),
                 (50, 114), (60, 80), (88, 56)])
EYES = [(101, 116), (159, 116)]   # turned slightly right: features shifted +2 px
EYE_R = (14, 17)
MUZ = (131, 150)


def ear_fins():
    out = ''
    for side in (-1, 1):
        mx = (lambda x: x) if side < 0 else (lambda x: 256 - x)
        d = smooth_d([(mx(58), 98), (mx(36), 92, 'c'), (mx(40), 108), (mx(30), 120, 'c'), (mx(44), 124), (mx(40), 136, 'c'),
                      (mx(58), 136)])
        out += path(d, filled(P['wing'], P['wingLn'], 3.4))
        out += path(f'M{f(mx(54))},{112} Q{f(mx(46))},{114} {f(mx(40))},{110}', stroke(P['wingSh'], 2.4))
        out += path(f'M{f(mx(54))},{126} Q{f(mx(48))},{128} {f(mx(44))},{126}', stroke(P['wingSh'], 2.4))
    return out


def earring():
    # tiny gold hoop hanging from the viewer-right ear fin
    return (circ(214, 142, 6.4, stroke(P['goldLn'], 4.6)) + circ(214, 142, 6.4, stroke(P['gold'], 2.4)) +
            circ(211.6, 137.6, 1.1, 'fill="#FFF4C8"'))


def horns():
    out = ''
    for (x, y, a) in ((68, 84, -46), (190, 82, 46)):
        d = 'M-10,6 C-10,-6 -6,-18 2,-24 C6,-16 10,-6 10,6 Z'
        out += (f'<g transform="translate({x} {y}) rotate({a})">' + path(d, filled(P['cream'], P['creamLn'], 3.4)) +
                path('M4,-14 C6,-8 7,-3 7,2', stroke(P['creamSh'], 2.4)) + ell(-2, -10, 1.8, 4, 'fill="#FFFFFF" opacity=".8"') + '</g>')
    return out


def tricorn(cols, trim=True, dot=False):
    """Front-view pirate tricorn in head coords (sits on the head top around x 130, y 44…80)."""
    base, dk, ln, hi, tr = cols
    out = ''
    crown = 'M100,62 C98,38 112,28 131,28 C150,28 164,38 162,62 Z'
    out += path(crown, filled(base, ln, 3.8))
    out += path('M146,34 C158,42 160,52 160,62 L131,62 Z', f'fill="{dk}" opacity=".55"')
    out += path('M110,54 C110,42 116,35 126,33', stroke(hi, 4) + ' opacity=".9"')
    brim = ('M70,36 C84,50 104,58 118,64 C124,67 128,72 131,78 C134,72 138,67 144,64 C158,58 178,50 192,34 '
            'C198,46 194,60 182,68 C166,80 148,86 131,88 C114,86 96,80 80,68 C68,60 64,46 70,36 Z')
    out += path(brim, filled(base, ln, 3.8))
    out += path('M76,48 C80,62 98,74 120,80', stroke(hi, 3.4) + ' opacity=".7"')
    out += path('M186,48 C180,62 162,74 144,80', stroke(dk, 4) + ' opacity=".6"')
    if trim:   # cream trim along the upper brim edge
        out += path('M72,40 C86,53 105,61 119,67 C125,70 128,74 131,80 C134,74 137,70 143,67 C157,61 177,53 190,38',
                    stroke(tr, 4.6))
    if dot:
        out += circ(131, 80, 4.2, filled(tr, ln, 1.6))
    out += path(brim, stroke(ln, 3.8))
    return out


HAT_COLS = (P['hat'], P['hatDk'], P['hatLn'], P['hatHi'], P['trim'])


def head_base(p):
    cid = p + 'head'
    defs = clip(cid, HEAD)
    out = ear_fins() + earring() + horns()
    out += path(HEAD, filled(P['skin'], P['line']))
    inner = ell(210, 152, 54, 62, f'fill="{P["shade"]}"')
    inner += ell(128, 200, 92, 30, f'fill="{P["shade"]}" opacity=".7"')
    inner += ell(78, 96, 14, 22, f'fill="{P["hi"]}"', 30)
    # muzzle: a lighter rounded snout patch with two nostrils
    inner += ell(MUZ[0], MUZ[1] + 2, 40, 23, f'fill="{P["muzzle"]}"')
    inner += path(f'M{MUZ[0] - 38},{MUZ[1] + 6} Q{MUZ[0]},{MUZ[1] + 34} {MUZ[0] + 40},{MUZ[1] + 4}', stroke(P['shade'], 3) + ' opacity=".5"')
    out += g_clip(cid, inner) + path(HEAD, stroke(P['line'], LW))
    out += ell(MUZ[0] - 9, MUZ[1] - 8, 2.6, 1.9, f'fill="{P["line"]}"') + ell(MUZ[0] + 9, MUZ[1] - 8, 2.6, 1.9, f'fill="{P["line"]}"')
    hat = f'<g transform="rotate(-7 131 60)">{tricorn(HAT_COLS)}</g>'
    return defs, out, hat


def eyes(kind, which=(0, 1)):
    out = ''
    rx, ry = EYE_R
    for i, (x, y) in enumerate(EYES):
        if i not in which:
            continue
        if kind in ('open', 'look', 'up', 'wide', 'side'):
            dx, dy = {'look': (2, 0), 'up': (4, -4), 'wide': (0, 0), 'side': (-2, 0)}.get(kind, (0, 0))
            k = 1.1 if kind == 'wide' else 1.0
            out += ell(x + dx, y + dy, rx * k, ry * k, f'fill="{P["eye"]}"')
            out += circ(x + dx - 4.2, y + dy - 6.4, 5.4, 'fill="#FFFFFF"')
            out += circ(x + dx + 4.6, y + dy + 6, 2.4, 'fill="#FFFFFF" opacity=".85"')
        elif kind == 'closed':
            out += path(f'M{f(x - 13)},{f(y + 1)} Q{f(x)},{f(y + 11)} {f(x + 13)},{f(y + 1)}', stroke(P['eye'], 4.6))
            out += path(f'M{f(x + (-14 if i == 0 else 14))},{f(y + 1)} l{f(-4 if i == 0 else 4)},-3', stroke(P['eye'], 3))
        elif kind == 'happy':
            out += path(f'M{f(x - 13)},{f(y + 5)} Q{f(x)},{f(y - 13)} {f(x + 13)},{f(y + 5)}', stroke(P['eye'], 5.4))
    return out


def brows(kind):
    c = P['brow']
    if kind == 'up':      # "hmm?" — left brow raised high, right level
        return path('M86,94 Q99,84 114,90', stroke(c, 4)) + path('M146,96 Q159,93 172,96', stroke(c, 4))
    if kind == 'think':
        return path('M88,96 Q100,91 113,95', stroke(c, 4)) + path('M146,92 Q159,85 173,92', stroke(c, 4))
    if kind == 'happy':
        return path('M90,95 Q101,90 113,93', stroke(c, 3.6)) + path('M147,93 Q158,89 170,95', stroke(c, 3.6))
    return ''


def cheeks():
    return (ell(74, 146, 12, 7.4, f'fill="{P["cheek"]}" opacity=".9"') +
            ell(186, 146, 12, 7.4, f'fill="{P["cheek"]}" opacity=".9"'))


def mouth(kind):
    x, y = MUZ[0], MUZ[1] + 7
    ln, m, tg = P['line'], P['mouth'], P['tongue']
    if kind in ('talk', 'open', 'big', 'o'):
        if kind == 'o':
            return ell(x, y + 5, 6.5, 7.5, filled(m, ln, 3))
        w, h = {'talk': (11, 10), 'open': (12, 12), 'big': (17, 15)}[kind]
        d = f'M{x - w},{y} Q{x},{y - 3} {x + w},{y} C{x + w},{y + h * 1.1} {x - w},{y + h * 1.1} {x - w},{y} Z'
        cid = 'mo' + kind
        return (f'<clipPath id="{cid}"><path d="{d}"/></clipPath>' + path(d, filled(m, ln, 3)) +
                g_clip(cid, ell(x + 1, y + h * 0.95, w * 0.62, h * 0.42, f'fill="{tg}"')) + path(d, stroke(ln, 3)))
    if kind == 'side':
        return path(f'M{x - 8},{y + 3} Q{x + 4},{y + 9} {x + 13},{y - 1}', stroke(ln, 3.2))
    # smile (W-ish dragon smile, no teeth)
    return path(f'M{x - 14},{y} Q{x - 7},{y + 9} {x},{y + 2} Q{x + 7},{y + 9} {x + 14},{y}', stroke(ln, 3.2))


FACES = {
    #        eyes      brows    mouth
    'idle': ('open', '', 'smile'), 'blink': ('closed', '', 'smile'), 'talk': ('look', '', 'talk'),
    'happy': ('happy', 'happy', 'big'), 'cheer': ('happy', 'happy', 'big'), 'think': ('up', 'think', 'side'),
    'oops': ('wide', 'up', 'o'), 'cover': ('closed', '', 'open'), 'peek': ('open', 'up', 'smile'),
    'wave': ('open', 'happy', 'open'),
}


def kai_head(p, mood, with_hat=True):
    d, h, hat = head_base(p)
    ek, bk, mk = FACES[mood]
    face = cheeks()
    if mood == 'peek':
        face += eyes('look', (0,)) + eyes('closed', (1,))
    else:
        face += eyes(ek)
    face += brows(bk) + mouth(mk)
    return d, h + face + (hat if with_hat else '')


# ---------------------------------------------------------------- arms ("wing-claws")
def arm(p, key, root, paw, W=21, R=14, bend=0.0):
    """Stubby tapered arm from shoulder `root` to paw centre `paw` (a soft curve, `bend` px bulging outward from the
    body centre); a round paw with three cream claw nubs pointing away from the shoulder."""
    dx, dy = paw[0] - root[0], paw[1] - root[1]
    L = math.hypot(dx, dy) or 1
    nx, ny = -dy / L, dx / L
    if (root[0] + nx - 128) ** 2 < (root[0] - nx - 128) ** 2:   # bulge away from the body centre line
        nx, ny = -nx, -ny
    c1 = (root[0] + dx * 0.33 + nx * bend, root[1] + dy * 0.33 + ny * bend)
    c2 = (root[0] + dx * 0.7 + nx * bend, root[1] + dy * 0.7 + ny * bend)
    d = tapered(root, c1, c2, paw, W, W * 0.72)
    cid = p + 'a' + key
    ang = math.degrees(math.atan2(paw[1] - c2[1], paw[0] - c2[0]))
    claws = ''
    for a in (-40, 0, 40):
        r = math.radians(ang + a)
        cx, cy = paw[0] + math.cos(r) * R * 0.98, paw[1] + math.sin(r) * R * 0.98
        claws += ell(cx, cy, 4.4, 3.4, filled(P['cream'], P['creamLn'], 1.8), ang + a)
    pawd = (f'M{f(paw[0] - R)},{f(paw[1])} a{f(R)},{f(R * 0.94)} 0 1,0 {f(2 * R)},0 '
            f'a{f(R)},{f(R * 0.94)} 0 1,0 {f(-2 * R)},0 Z')
    out = path(d, filled(P['skin'], P['line'], 3.8))
    defs = clip(cid, d) + clip(cid + 'p', pawd)
    out += g_clip(cid, path(tapered((root[0] + 6, root[1] + 6), (c1[0] + 6, c1[1] + 6), (c2[0] + 6, c2[1] + 6),
                                    (paw[0] + 6, paw[1] + 6), W * 0.8, W * 0.5), f'fill="{P["shade"]}"'))
    out += path(d, stroke(P['line'], 3.8))
    out += claws + path(pawd, filled(P['skin'], P['line'], 3.8))
    out += g_clip(cid + 'p', ell(paw[0] + R * 0.4, paw[1] + R * 0.5, R * 0.9, R * 0.6, f'fill="{P["shade"]}"') +
                  ell(paw[0] - R * 0.35, paw[1] - R * 0.4, R * 0.35, R * 0.2, f'fill="{P["hi"]}"', -30))
    out += path(pawd, stroke(P['line'], 3.8))
    return defs, out


SH_L, SH_R = (82, 204), (174, 204)
ARMS = {
    # (paw centre, paw radius, bend) for the viewer-left and viewer-right arms
    'rest':  [((76, 232), 13, 4), ((182, 232), 13, 4)],
    'cheer': [((38, 146), 15, 8), ((218, 146), 15, 8)],
    'think': [((76, 232), 13, 4), ((146, 176), 14, 14)],
    'cover': [((100, 116), 21, 16), ((160, 116), 21, 16)],
    'peek':  [((70, 168), 17, 10), ((160, 116), 21, 16)],
    'wave':  [((76, 232), 13, 4), ((222, 126), 15, 8)],
}
ARMS_OF = {'cheer': 'cheer', 'think': 'think', 'cover': 'cover', 'peek': 'peek', 'wave': 'wave'}


def arms(p, kind, over):
    defs, out = '', ''
    for idx, ((paw, R, bend), sh) in enumerate(zip(ARMS[kind], (SH_L, SH_R))):
        raised = paw[1] < 196
        if raised != over:
            continue
        d, w = arm(p, kind + str(idx), sh, paw, 22, R, bend)
        defs += d
        out += w
    return defs, out


def kai(mood, p='k'):
    kind = ARMS_OF.get(mood, 'rest')
    defs, out = '', ''
    d, t = wings(p)
    defs += d
    out += t
    d, t = tail(p)
    defs += d
    out += t
    out += spikes()
    d, t = body(p)
    defs += d
    out += t
    out += legs()
    d, t = arms(p, kind, False)
    defs += d
    out += t
    d, h = kai_head(p, mood)
    defs += d
    if mood == 'oops':
        h = f'<g transform="rotate(-10 {NECK[0]} {NECK[1]})">{h}</g>'
    out += h
    d, t = arms(p, kind, True)
    defs += d
    out += t
    if mood == 'wave':
        out += path('M238,92 q9,8 7,20', stroke(P['line'], 3) + ' opacity=".55"')
        out += path('M246,80 q10,12 6,28', stroke(P['line'], 3) + ' opacity=".4"')
    return defs, out


# ======================================================================= CRAB (128 × 128)
def crab_claw(x, y, ang, s, open_):
    """A pincer centred at (x, y) pointing along ang (deg, 0 = up)."""
    lower = 'M-9,6 C-14,-4 -10,-16 -2,-20 C0,-12 -2,-4 2,2 C4,6 0,10 -9,6 Z'
    upper = 'M-2,4 C-4,-8 4,-20 12,-18 C14,-10 10,-2 6,4 C4,8 0,8 -2,4 Z'
    rot_u = -26 if open_ else -6
    out = (path(lower, filled(CR['body'], CR['line'], 2.6 / s)) +
           f'<g transform="rotate({rot_u} 2 4)">' + path(upper, filled(CR['body'], CR['line'], 2.6 / s)) +
           ell(6, -10, 2.4, 4.4, f'fill="{CR["hi"]}"', 20) + '</g>')
    out += ell(-6, -4, 2.2, 5, f'fill="{CR["hi"]}"', -10)
    return f'<g transform="translate({f(x)} {f(y)}) rotate({f(ang)}) scale({f(s)})">{out}</g>'


def critter(pop):
    p = 'c' + ('p' if pop else 'd')
    defs, out = '', ''
    # arms (behind the body) + pincers
    if pop:
        for sd in (-1, 1):
            out += path(f'M{64 + sd * 26},86 Q{64 + sd * 40},74 {64 + sd * 44},52', stroke(CR['line'], 9.4))
            out += path(f'M{64 + sd * 26},86 Q{64 + sd * 40},74 {64 + sd * 44},52', stroke(CR['body'], 4.6))
        out += crab_claw(20, 40, -18, 1.18, True)
        out += f'<g transform="translate(128 0) scale(-1 1)">{crab_claw(20, 40, -18, 1.18, True)}</g>'
    # little legs poking into the sand
    for sd in (-1, 1):
        for k in range(2):
            x0 = 64 + sd * (24 + k * 6)
            out += path(f'M{x0},{100 + k * 3} q{sd * 10},-2 {sd * 14},{10 - k * 2}', stroke(CR['line'], 6.4))
            out += path(f'M{x0},{100 + k * 3} q{sd * 10},-2 {sd * 14},{10 - k * 2}', stroke(CR['body'], 2.8))
    # eye stalks
    for x in (52, 76):
        tx = x + (-3 if x < 64 else 3)
        out += path(f'M{x},78 Q{x},64 {tx},54', stroke(CR['line'], 7.6)) + path(f'M{x},78 Q{x},64 {tx},54', stroke(CR['body'], 3.6))
    # body (a wide round shell)
    bd = smooth_d([(64, 70), (90, 74), (102, 90), (96, 108), (64, 116), (32, 108), (26, 90), (38, 74)])
    defs += clip(p + 'b', bd)
    out += path(bd, filled(CR['body'], CR['line'], 3.2))
    inner = ell(92, 108, 30, 22, f'fill="{CR["shade"]}"')
    inner += ell(64, 112, 30, 12, f'fill="{CR["belly"]}"') + ell(76, 116, 18, 6, f'fill="{CR["bellySh"]}"')
    inner += ell(46, 80, 11, 4.4, f'fill="{CR["hi"]}"', -14)
    for x in (54, 64, 74):
        inner += circ(x, 76 + abs(x - 64) * 0.2, 1.8, f'fill="{CR["hi"]}"')
    out += g_clip(p + 'b', inner) + path(bd, stroke(CR['line'], 3.2))
    # eyes on the stalks
    for x in (49, 79):
        out += circ(x, 50, 9.2, filled('#FFFFFF', CR['line'], 2.6))
        if pop:
            out += path(f'M{x - 5},52 Q{x},44 {x + 5},52', stroke('#2F2A3A', 3.2))
        else:
            out += circ(x + 1, 51, 5, 'fill="#2F2A3A"') + circ(x - 1, 48.6, 1.9, 'fill="#FFFFFF"')
    out += ell(44, 96, 6, 3.6, 'fill="#F6B1A0" opacity=".9"') + ell(84, 96, 6, 3.6, 'fill="#F6B1A0" opacity=".9"')
    if pop:
        out += path('M56,92 Q64,104 72,92 Q64,95 56,92 Z', filled('#8A3E4A', CR['line'], 2))
    else:
        out += path('M57,93 Q64,100 71,93', stroke(CR['line'], 2.6))
    # claws resting (down) in front of the body
    if not pop:
        out += crab_claw(22, 98, -64, 1.0, False)
        out += f'<g transform="translate(128 0) scale(-1 1)">{crab_claw(22, 98, -64, 1.0, False)}</g>'
    # sand mound it is rising out of
    sand = 'M4,124 C10,112 30,108 46,112 C56,114 72,114 82,112 C98,108 118,112 124,124 Z'
    out += path(sand, filled(SAND['base'], SAND['line'], 2.8))
    out += path('M20,118 Q30,114 40,116', stroke(SAND['shade'], 2.4)) + path('M86,116 Q98,113 108,118', stroke(SAND['shade'], 2.4))
    for (x, y) in ((30, 120), (60, 119), (96, 121), (74, 121)):
        out += circ(x, y, 1.4, f'fill="{SAND["line"]}"')
    if pop:
        out += path('M10,30 l-6,-4 M14,22 l-3,-6 M118,30 l6,-4 M114,22 l3,-6', stroke(CR['line'], 2.4) + ' opacity=".6"')
    return defs, out


# ======================================================================= ICON (512 × 512)
def palm_frond(x, y, ang, L, col, ln):
    """A palm leaf with a few leaflet notches, local root (0,0), tip (L,0)."""
    pts = [(0, 0)]
    n = 6
    up, dn = [], []
    for i in range(1, n + 1):
        t = i / n
        w = math.sin(t * math.pi) * L * 0.16 + 2
        sag = t * t * L * 0.2
        up.append((t * L, sag - w, 'c'))
        up.append((t * L - L / n * 0.4, sag - w * 0.45))
        dn.append((t * L - L / n * 0.4, sag + w * 0.45))
        dn.append((t * L, sag + w, 'c'))
    pts += up + [(L * 1.02, L * 0.21, 'c')] + dn[::-1]
    d = smooth_d(pts)
    rib = f'M0,0 Q{f(L * 0.5)},{f(L * 0.04)} {f(L)},{f(L * 0.2)}'
    return (f'<g transform="translate({f(x)} {f(y)}) rotate({f(ang)})">' + path(d, filled(col, ln, 3.4)) +
            path(rib, stroke(ln, 2.4) + ' opacity=".7"') + '</g>')


def icon():
    defs = ('<linearGradient id="isky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7CC8F2"/>'
            '<stop offset="1" stop-color="#E4F6FF"/></linearGradient>'
            '<linearGradient id="isea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8FD3E0"/>'
            '<stop offset="1" stop-color="#5FB3C9"/></linearGradient>')
    out = '<rect width="512" height="512" fill="url(#isky)"/>'
    out += circ(92, 92, 46, 'fill="#FFF1B8" opacity=".6"') + circ(92, 92, 32, 'fill="#FFE27A" stroke="#F2C14E" stroke-width="4"')
    for (cx, cy, s) in ((300, 82, 1), (448, 140, 0.7)):
        cd = smooth_d([(cx - 60 * s, cy + 16 * s), (cx - 50 * s, cy - 8 * s), (cx - 22 * s, cy - 22 * s), (cx + 8 * s, cy - 30 * s),
                       (cx + 40 * s, cy - 18 * s), (cx + 62 * s, cy + 2 * s), (cx + 58 * s, cy + 18 * s)])
        out += path(cd, filled('#FFFFFF', '#C6DDEA', 3))
    # sea + far island
    out += path('M300,238 Q352,196 404,236 Z', filled('#9CBF7A', '#6E9A57', 3))
    out += path('M-10,236 L522,236 L522,350 L-10,350 Z', 'fill="url(#isea)"')
    for (x, y, w) in ((40, 262, 40), (160, 280, 30), (300, 268, 36), (60, 310, 26)):
        out += path(f'M{x},{y} q{w / 2},-6 {w},0', stroke('#E6F7FA', 3.4) + ' opacity=".8"')
    # little ship (right, on the sea)
    sx, sy = 400, 282
    out += path(f'M{sx - 6},{sy - 2} L{sx - 6},{sy - 116}', stroke('#6E4A28', 6))
    out += path(f'M{sx - 4},{sy - 108} Q{sx + 46},{sy - 82} {sx + 4},{sy - 24} L{sx - 4},{sy - 24} Z', filled('#FFF4DC', '#B39A78', 3.4))
    out += path(f'M{sx - 8},{sy - 100} Q{sx - 52},{sy - 72} {sx - 12},{sy - 28} L{sx - 8},{sy - 28} Z', filled('#F6EBD2', '#B39A78', 3.4))
    out += path(f'M{sx + 10},{sy - 62} l10,0 l0,10 l-10,0 Z', 'fill="#EADBB8"')
    out += path(f'M{sx - 6},{sy - 116} l22,6 l-22,6 Z', filled('#7FA8A8', '#557C7C', 2.4))
    hull = f'M{sx - 70},{sy - 20} L{sx + 64},{sy - 20} Q{sx + 58},{sy + 10} {sx + 36},{sy + 14} L{sx - 46},{sy + 14} Q{sx - 64},{sy + 8} {sx - 70},{sy - 20} Z'
    out += path(hull, filled('#C98E58', '#6E4A28', 4))
    out += path(f'M{sx - 66},{sy - 8} L{sx + 60},{sy - 8}', stroke('#8E6038', 3))
    for k in range(4):
        out += circ(sx - 40 + k * 26, sy + 2, 4.2, filled('#5B3A2E', '#3E271C', 1.6))
    # beach
    out += path('M-10,338 Q140,318 300,334 Q420,344 522,326 L522,512 L-10,512 Z', filled('#F6E3B4', '#D9BE84', 4))
    out += path('M-10,350 Q140,332 300,346 Q420,356 522,338', stroke('#E9CF94', 5) + ' opacity=".7"')
    # palm trunk behind the fern clump
    out += path('M150,440 C140,360 150,260 176,190', stroke('#6E4A28', 30) + '') + path('M150,440 C140,360 150,260 176,190', stroke('#A8743F', 22))
    for k in range(6):
        y = 420 - k * 38
        out += path(f'M{138 + k * 3},{y} q12,-6 24,0', stroke('#6E4A28', 3))
    for (a, L) in ((-170, 120), (-140, 120), (-100, 104), (-40, 116), (-8, 120), (24, 100)):
        out += palm_frond(178, 186, a, L, '#9CBF7A', '#5E8A4A')
    circles = ''.join(circ(x, y, 9, filled('#8E6038', '#5B3A2E', 2.4)) for (x, y) in ((170, 196), (186, 198), (178, 208)))
    out += circles
    # the barrel (right) with the friend's red tricorn peeking out
    bx, by = 418, 456
    out += ell(bx, by - 120, 58, 14, filled('#5B3A2E', '#3E271C', 4))
    out += (f'<g transform="translate({f(bx - 131 * 0.9)} {f(by - 110 - 88 * 0.9)}) scale(.9) rotate(8 131 60)">'
            + tricorn(('#E84A4A', '#A8282E', '#7E1C22', '#F27E7E', '#FFF4DC'), True, True) + '</g>')
    barrel = f'M{bx - 58},{by - 120} Q{bx - 72},{by - 54} {bx - 56},{by + 6} L{bx + 56},{by + 6} Q{bx + 72},{by - 54} {bx + 58},{by - 120} Z'
    defs += clip('ibr', barrel)
    out += path(barrel, filled('#C98E58', '#6E4A28', 5))
    bi = ell(bx + 50, by - 50, 30, 90, 'fill="#B07644"')
    for k in range(-2, 3):
        bi += path(f'M{bx + k * 24},{by - 120} Q{bx + k * 30},{by - 54} {bx + k * 24},{by + 6}', stroke('#8E6038', 2.6))
    for y in (by - 98, by - 20):
        bi += path(f'M{bx - 80},{y} Q{bx},{y + 10} {bx + 80},{y}', stroke('#B5862A', 12)) + path(f'M{bx - 80},{y - 2} Q{bx},{y + 8} {bx + 80},{y - 2}', stroke('#F2C14E', 6))
    out += g_clip('ibr', bi) + path(barrel, stroke('#6E4A28', 5))
    out += ell(bx, by - 120, 58, 14, stroke('#6E4A28', 4))
    # Kai's head peeking over the fern clump
    d, h = kai_head('i', 'idle')
    defs += d
    out += f'<g transform="translate(250 312) rotate(-6) scale(1.5) translate(-128 -122)">{h}</g>'
    # big sage palm-fern clump in front
    for (x, y, a, L) in ((120, 520, -150, 140), (150, 520, -118, 150), (210, 520, -96, 140), (250, 520, -70, 150),
                         (300, 520, -50, 150), (330, 520, -24, 136), (90, 520, -168, 110), (360, 520, -8, 110)):
        out += palm_frond(x, y, a, L, '#9CBF7A', '#5E8A4A')
    for (x, y, a, L) in ((190, 528, -128, 130), (270, 528, -60, 130), (232, 528, -88, 120)):
        out += palm_frond(x, y, a, L, '#86AF66', '#4F7A3C')
    # Kai's claws holding the fronds
    for (x, y, a) in ((178, 384, -20), (318, 380, 24)):
        g = ell(0, 0, 20, 16, filled(P['skin'], P['line'], 4.4)) + ell(4, 6, 12, 7, f'fill="{P["shade"]}"')
        for k in (-1, 0, 1):
            g += ell(k * 10, -15, 4.6, 3.8, filled(P['cream'], P['creamLn'], 2))
        out += f'<g transform="translate({x} {y}) rotate({a})">{g}</g>'
    # sparkles
    for (x, y, s) in ((206, 44, 11), (470, 214, 9), (60, 250, 7)):
        out += path(f'M{x},{y - s} Q{x + s * 0.15},{y - s * 0.15} {x + s},{y} Q{x + s * 0.15},{y + s * 0.15} {x},{y + s} '
                    f'Q{x - s * 0.15},{y + s * 0.15} {x - s},{y} Q{x - s * 0.15},{y - s * 0.15} {x},{y - s} Z', 'fill="#FFFFFF"')
    return defs, out


MOODS = ['idle', 'blink', 'talk', 'happy', 'cheer', 'think', 'oops', 'cover', 'peek']


def main():
    for mood in MOODS:
        d, b = kai(mood)
        write(f'characters/kai_{mood}.svg', svg(256, 300, b, d))
    d, b = kai('wave')
    write('characters/kai_full_wave.svg', svg(256, 300, b, d))
    d, b = critter(False)
    write('characters/critter.svg', svg(128, 128, b, d))
    d, b = critter(True)
    write('characters/critter_pop.svg', svg(128, 128, b, d))
    d, b = icon()
    write('icon.svg', svg(512, 512, b, d))
    print('wrote Kai ×10 / crab ×2 / icon to', OUT)


if __name__ == '__main__':
    main()
