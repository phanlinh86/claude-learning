#!/usr/bin/env python3
"""Character / UI art generator for Kem's Candy Hide & Seek (character artist A). DESIGN.md §0.1, §0.2, §3, §4.1.

Writes (relative to game/assets/default/):
  characters/kem_{idle,blink,talk,happy,cheer,think,oops,cover,peek}.svg   0 0 256 300
        Kem the cream-white duckling with a teal knitted scarf, standing, facing the viewer turned slightly right.
        FEET anchor (128, 292) (bottom of the webbed feet). The body (tail tuft, legs, feet, round body, scarf) is
        IDENTICAL in every frame; the head is identical too (only rotated about the neck (128,176) in `oops`);
        eyes, brows, bill and wings change.
          idle · blink (eyes shut) · talk (bill open) · happy (big smile) · cheer (both wings up) · think (wing to chin)
          oops (head tilt "hmm?", never sad) · cover (both wings over the eyes: counting)
          peek (one wing lowered, one eye peeks)
  characters/kem_full_wave.svg   0 0 256 300   title pose: waving, happy face (same body, feet (128,292))
  characters/critter.svg, characters/critter_pop.svg   0 0 128 128   a little caramel hamster holding a lollipop;
        pop = arms up (lollipop held high). Feet bottom ≈ y 122, centre x ≈ 60
  icon.svg   0 0 512 512   full bleed: Kem peeking from behind a big gumdrop, gingerbread hut, lollipop lamp, candy sky

Usage: python3 tools/art_kem.py [outDir]
Rules (DESIGN.md §3): 100 % original (no famous cartoon duck: no sailor suit, no bow, no yellow), flat cartoon, ≈4 px
outline in a darker tone of the fill (never black), one-step cel shading + one soft highlight upper-left, no
<text>/fonts/scripts/external refs, no filters. width/height = viewBox. Deterministic (byte-identical re-runs).
"""
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'game', 'assets', 'default')

# ---------------------------------------------------------------- palette (DESIGN.md §0.2)
P = {
    'fur': '#FFF4D6', 'shade': '#F0DDA6', 'line': '#B38A4A', 'hi': '#FFFDF4', 'fluff': '#E6CC8E',
    'bill': '#F2B27E', 'billSh': '#E39A66', 'billLn': '#B9764A', 'billHi': '#FAD3AE',
    'eye': '#2F2A3A', 'white': '#FFFFFF', 'cheek': '#F6B1A0', 'mouth': '#8A3E4A', 'tongue': '#F29AA6',
    'brow': '#C79E5C',
    'teal': '#4FB8BE', 'tealDk': '#2C858C', 'tealLn': '#226C72', 'tealHi': '#8ED6D9',
}
HM = {'fur': '#D9A46A', 'shade': '#C28950', 'line': '#8E5F34', 'hi': '#EBC392', 'belly': '#FBE7C6', 'bellySh': '#EFD3A8',
      'inner': '#F3B9AA'}
POP = {'a': '#D9D2E6', 'b': '#BFE6D3', 'c': '#FFF4DC', 'ln': '#9C93B0', 'stick': '#FFFFFF', 'stickLn': '#BFAF98'}
LW = 4.2  # outline width at viewBox 256
NECK = (128, 176)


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


# ======================================================================= KEM
# ---------------------------------------------------------------- tail tuft (behind the body)
def tail(p):
    d = smooth_d([(168, 236), (190, 206), (206, 186, 'c'), (214, 200), (208, 226), (196, 250)])
    out = path(d, filled(P['fur'], P['line']))
    out += path('M196,212 Q204,204 208,194', stroke(P['shade'], 3.4))
    out += path('M190,236 Q202,226 208,214', stroke(P['shade'], 3.4))
    return '', out


# ---------------------------------------------------------------- legs / feet
def foot(x):
    d = (f'M{x - 21},286 Q{x - 22},278 {x - 9},276 L{x + 9},276 Q{x + 22},278 {x + 21},286 '
         f'Q{x + 14},293 {x + 7},287.5 Q{x},293 {x - 7},287.5 Q{x - 14},293 {x - 21},286 Z')
    out = path(d, filled(P['bill'], P['billLn'], 3.4))
    out += path(f'M{x + 4},279 Q{x + 14},279 {x + 18},284', stroke(P['billSh'], 3))
    out += ell(x - 9, 279.6, 6, 1.9, f'fill="{P["billHi"]}"')
    return out


def legs():
    out = ''
    for x in (108, 150):
        out += path(f'M{x},260 L{x},280', stroke(P['billLn'], 13)) + path(f'M{x},260 L{x},280', stroke(P['bill'], 6.6))
    out += foot(106) + foot(152)
    return out


# ---------------------------------------------------------------- body
BODY = smooth_d([(128, 162), (162, 168), (186, 192), (196, 226), (188, 256), (162, 274), (128, 278), (94, 274), (68, 256),
                 (60, 226), (70, 192), (94, 168)])


def body(p):
    cid = p + 'bod'
    defs = clip(cid, BODY)
    out = path(BODY, filled(P['fur'], P['line']))
    inner = ell(184, 250, 46, 52, f'fill="{P["shade"]}"')
    inner += ell(128, 286, 90, 22, f'fill="{P["shade"]}" opacity=".6"')
    inner += ell(96, 212, 16, 26, f'fill="{P["hi"]}"', 20)
    # soft feather marks on the chest
    for (x, y) in ((116, 236), (136, 244), (124, 256)):
        inner += path(f'M{x - 6},{y} q6,5 12,0', stroke(P['fluff'], 2.6))
    out += g_clip(cid, inner) + path(BODY, stroke(P['line'], LW))
    return defs, out


# ---------------------------------------------------------------- scarf (knitted, teal, little fringe)
BAND = 'M72,170 Q128,196 184,170 Q190,180 188,192 Q128,218 68,192 Q66,180 72,170 Z'
TAILS = 'M96,192 Q104,196 116,198 Q114,224 110,240 Q99,240 90,236 Q94,214 96,192 Z'


def scarf(p):
    defs = clip(p + 'sct', TAILS) + clip(p + 'scb', BAND)
    out = ''
    # hanging end (drawn first, the band overlaps its top)
    out += path(TAILS, filled(P['teal'], P['tealLn'], 3.6))
    inner = path('M104,190 L120,190 L116,244 L100,244 Z', f'fill="{P["tealDk"]}" opacity=".45"')
    for y in (206, 218, 230):
        inner += path(f'M90,{y} Q103,{y + 3} 116,{y + 1}', stroke(P['tealLn'], 1.8) + ' opacity=".55"')
    out += g_clip(p + 'sct', inner) + path(TAILS, stroke(P['tealLn'], 3.6))
    for k in range(5):   # fringe
        x0 = 92.5 + k * 4.6
        out += path(f'M{f(x0)},{f(237.5 + k * 0.6)} l{f(-0.6 + k * 0.2)},8', stroke(P['tealLn'], 4.4))
        out += path(f'M{f(x0)},{f(237.5 + k * 0.6)} l{f(-0.6 + k * 0.2)},8', stroke(P['teal'], 2))
    # band around the neck
    out += path(BAND, filled(P['teal'], P['tealLn'], 3.8))
    inner = path('M128,200 Q160,196 190,176 L196,220 L128,224 Z', f'fill="{P["tealDk"]}" opacity=".45"')
    # knit stitches: rows of little "v"s following the band's curve
    for row in range(2):
        for i in range(-6, 7):
            x = 128 + i * 9
            yc = 180 + row * 10 + 11 * (1 - (i / 7) ** 2) - 2
            inner += path(f'M{f(x - 3.4)},{f(yc - 3)} L{f(x)},{f(yc + 1)} L{f(x + 3.4)},{f(yc - 3)}',
                          stroke(P['tealLn'], 1.6) + ' opacity=".55"')
    inner += path('M76,176 Q100,188 122,190', stroke(P['tealHi'], 3) + ' opacity=".9"')
    out += g_clip(p + 'scb', inner) + path(BAND, stroke(P['tealLn'], 3.8))
    return defs, out


# ---------------------------------------------------------------- head
HEAD = smooth_d([(128, 44), (170, 50), (198, 80), (204, 114), (192, 150), (162, 172), (128, 178), (94, 172), (62, 150),
                 (52, 114), (60, 80), (88, 50)])
EYES = [(104, 110), (160, 110)]   # turned slightly right: features shifted +4 px
EYE_R = (12.5, 15.5)
BILL_C = (134, 140)


def head_base(p):
    cid = p + 'head'
    defs = clip(cid, HEAD)
    out = ''
    # one tiny curl of head fluff (behind the head outline so it grows out of it)
    curl = 'M122,50 C116,32 128,20 140,24 C150,28 148,42 138,42 C132,42 131,35 136,33'
    out += path(curl, stroke(P['line'], 10.5)) + path(curl, stroke(P['fur'], 5))
    out += path('M110,52 Q104,40 112,32', stroke(P['line'], 9)) + path('M110,52 Q104,40 112,32', stroke(P['fur'], 3.6))
    out += path(HEAD, filled(P['fur'], P['line']))
    inner = ell(206, 150, 56, 62, f'fill="{P["shade"]}"')
    inner += ell(128, 196, 90, 28, f'fill="{P["shade"]}" opacity=".7"')
    inner += ell(92, 70, 28, 13, f'fill="{P["hi"]}"', -22)
    out += g_clip(cid, inner) + path(HEAD, stroke(P['line'], LW))
    return defs, out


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
            out += circ(x + dx - 3.8, y + dy - 6, 5, 'fill="#FFFFFF"')
            out += circ(x + dx + 4.2, y + dy + 5.6, 2.2, 'fill="#FFFFFF" opacity=".85"')
        elif kind == 'closed':
            out += path(f'M{f(x - 12)},{f(y + 1)} Q{f(x)},{f(y + 10)} {f(x + 12)},{f(y + 1)}', stroke(P['eye'], 4.4))
            out += path(f'M{f(x + (-13 if i == 0 else 13))},{f(y + 1)} l{f(-4 if i == 0 else 4)},-3', stroke(P['eye'], 3))
        elif kind == 'happy':
            out += path(f'M{f(x - 12)},{f(y + 5)} Q{f(x)},{f(y - 12)} {f(x + 12)},{f(y + 5)}', stroke(P['eye'], 5.2))
    return out


def brows(kind):
    c = P['brow']
    if kind == 'up':      # "hmm?" — left brow raised high, right level
        return path('M90,86 Q102,74 116,82', stroke(c, 4)) + path('M148,90 Q160,87 172,90', stroke(c, 4))
    if kind == 'think':
        return path('M92,88 Q103,83 115,87', stroke(c, 4)) + path('M148,84 Q160,77 173,84', stroke(c, 4))
    if kind == 'happy':
        return path('M93,86 Q104,80 115,84', stroke(c, 3.6)) + path('M149,84 Q160,80 171,86', stroke(c, 3.6))
    return ''


def cheeks():
    return (ell(82, 138, 12, 7.4, f'fill="{P["cheek"]}" opacity=".9"') +
            ell(186, 138, 12, 7.4, f'fill="{P["cheek"]}" opacity=".9"'))


UPPER = 'M108,138 C108,125 120,121 134,121 C148,121 160,125 160,138 C160,145 149,148 134,148 C119,148 108,145 108,138 Z'


def bill(kind):
    """Upper bill (identical always) + lower bill / open mouth per kind."""
    out = ''
    ln, b, sh = P['billLn'], P['bill'], P['billSh']
    if kind in ('talk', 'open', 'big', 'o'):
        w, h = {'talk': (20, 13), 'open': (21, 17), 'big': (23, 22), 'o': (11, 11)}[kind]
        cx = 134
        lower = f'M{cx - w},144 C{cx - w + 2},{144 + h * 1.25} {cx + w - 2},{144 + h * 1.25} {cx + w},144 Z'
        out += path(lower, filled(b, ln, 3.4))
        mouth = f'M{cx - w + 4},144 C{cx - w + 6},{144 + h * 0.95} {cx + w - 6},{144 + h * 0.95} {cx + w - 4},144 Z'
        out += path(mouth, f'fill="{P["mouth"]}"')
        if kind != 'o':
            out += ell(cx + 1, 144 + h * 0.72, w * 0.45, h * 0.2, f'fill="{P["tongue"]}"')
        out += path(f'M{cx - w + 6},{144 + h * 0.98} Q{cx},{144 + h * 1.12} {cx + w - 6},{144 + h * 0.98}', stroke(sh, 2.4))
    else:
        lower = 'M114,145 Q134,158 154,145 Q134,152 114,145 Z'
        if kind == 'side':
            lower = 'M118,146 Q138,157 156,143 Q138,152 118,146 Z'
        out += path(lower, filled(sh, ln, 3))
    out += path(UPPER, filled(b, ln, 3.6))
    out += path('M134,147.5 C150,147 159,143 159.5,136 C152,142 142,143.5 134,143.8 Z', f'fill="{sh}" opacity=".7"')
    out += ell(122, 127.5, 9, 3.6, f'fill="{P["billHi"]}"', -8)
    out += ell(127, 133, 1.8, 1.3, f'fill="{ln}"') + ell(141, 133, 1.8, 1.3, f'fill="{ln}"')
    if kind in ('smile', 'side'):
        sm = 'M112,141 Q134,152 156,141' if kind == 'smile' else 'M116,142 Q136,151 157,139'
        out += path(sm, stroke(ln, 2.8))
        out += path('M110,138 q2,4 5,4.6', stroke(ln, 2.4)) + path('M158,138 q-2,4 -5,4.6', stroke(ln, 2.4)) if kind == 'smile' else ''
    return out


FACES = {
    #        eyes      brows    bill
    'idle': ('open', '', 'smile'), 'blink': ('closed', '', 'smile'), 'talk': ('look', '', 'talk'),
    'happy': ('happy', 'happy', 'big'), 'cheer': ('happy', 'happy', 'big'), 'think': ('up', 'think', 'side'),
    'oops': ('wide', 'up', 'o'), 'cover': ('closed', '', 'open'), 'peek': ('open', 'up', 'smile'),
    'wave': ('open', 'happy', 'open'),
}


def kem_head(p, mood):
    d, h = head_base(p)
    ek, bk, mk = FACES[mood]
    face = cheeks()
    if mood == 'peek':
        face += eyes('look', (0,)) + eyes('closed', (1,))
    else:
        face += eyes(ek)
    face += brows(bk) + bill(mk)
    return d, h + face


# ---------------------------------------------------------------- wings
def wing_d(L, W):
    """Wing in local coords: rounded root at (0,0), tip at (L,0); three feather lobes on the +y edge near the tip."""
    def pt(a, b):
        return f'{f(a * L)},{f(b * W)}'
    return (f'M{pt(-0.1, 0)} C{pt(-0.1, -0.42)} {pt(0.3, -0.6)} {pt(0.56, -0.52)} '
            f'C{pt(0.86, -0.45)} {pt(1.04, -0.24)} {pt(1, 0.04)} '
            f'Q{pt(0.99, 0.3)} {pt(0.84, 0.24)} Q{pt(0.83, 0.5)} {pt(0.64, 0.42)} Q{pt(0.6, 0.64)} {pt(0.4, 0.52)} '
            f'C{pt(0.2, 0.5)} {pt(-0.1, 0.42)} {pt(-0.1, 0)} Z')


def wing(p, key, root, tip, W, flip=False):
    L = math.hypot(tip[0] - root[0], tip[1] - root[1])
    ang = math.degrees(math.atan2(tip[1] - root[1], tip[0] - root[0]))
    d = wing_d(L, W)
    cid = p + 'w' + key
    defs = clip(cid, d)
    inner = ell(L * 0.6, W * 0.62, L * 0.66, W * 0.42, f'fill="{P["shade"]}"')
    inner += ell(L * 0.38, -W * 0.28, L * 0.28, W * 0.12, f'fill="{P["hi"]}"')
    inner += path(f'M{f(L * 0.62)},{f(W * 0.3)} Q{f(L * 0.72)},{f(W * 0.12)} {f(L * 0.84)},{f(W * 0.1)}', stroke(P['fluff'], 2.2))
    inner += path(f'M{f(L * 0.44)},{f(W * 0.42)} Q{f(L * 0.52)},{f(W * 0.24)} {f(L * 0.64)},{f(W * 0.2)}', stroke(P['fluff'], 2.2))
    body_ = path(d, filled(P['fur'], P['line'], 3.8)) + g_clip(cid, inner) + path(d, stroke(P['line'], 3.8))
    sy = ' scale(1 -1)' if flip else ''
    return defs, f'<g transform="translate({f(root[0])} {f(root[1])}) rotate({f(ang)}){sy}">{body_}</g>'


SH_L, SH_R = (84, 200), (172, 200)
WINGS = {
    # (tip, width, flip) for viewer-left and viewer-right wings; None = shoulder stub at rest
    'rest':  [((70, 250), 32, False), ((186, 250), 32, True)],
    'cheer': [((26, 130), 36, True), ((230, 130), 36, False)],
    'think': [((70, 250), 32, False), ((140, 160), 34, False)],
    'cover': [((108, 102), 42, True), ((158, 102), 42, False)],
    'peek':  [((84, 152), 38, True), ((158, 102), 42, False)],
    'wave':  [((70, 250), 32, False), ((232, 116), 36, False)],
}
WINGS_OF = {'cheer': 'cheer', 'think': 'think', 'cover': 'cover', 'peek': 'peek', 'wave': 'wave'}


def wings(p, kind, over):
    defs, out = '', ''
    for idx, ((tip, W, fl), sh) in enumerate(zip(WINGS[kind], (SH_L, SH_R))):
        raised = tip[1] < 200
        if raised != over:
            continue
        d, w = wing(p, kind + str(idx), sh, tip, W, fl)
        defs += d
        out += w
    return defs, out


def kem(mood, p='k'):
    kind = WINGS_OF.get(mood, 'rest')
    defs, out = '', ''
    for part in (tail, None, body):
        if part is None:
            out += legs()
            continue
        d, t = part(p)
        defs += d
        out += t
    d, t = scarf(p)
    defs += d
    out += t
    d, t = wings(p, kind, False)
    defs += d
    out += t
    d, h = kem_head(p, mood)
    defs += d
    if mood == 'oops':
        h = f'<g transform="rotate(-10 {NECK[0]} {NECK[1]})">{h}</g>'
    out += h
    d, t = wings(p, kind, True)
    defs += d
    out += t
    if mood == 'wave':
        out += path('M234,82 q9,8 7,20', stroke(P['line'], 3) + ' opacity=".55"')
        out += path('M244,72 q12,12 8,30', stroke(P['line'], 3) + ' opacity=".4"')
    return defs, out


# ======================================================================= HAMSTER (128 × 128)
def lollipop(cx, cy, r, sx, sy, p):
    """Lollipop disc at (cx, cy) radius r with a pastel swirl; stick from the disc to (sx, sy)."""
    out = path(f'M{f(cx)},{f(cy)} L{f(sx)},{f(sy)}', stroke(POP['stickLn'], 6)) + \
        path(f'M{f(cx)},{f(cy)} L{f(sx)},{f(sy)}', stroke(POP['stick'], 3.2))
    out += circ(cx, cy, r, filled(POP['c'], POP['ln'], 2.6))
    sw = ''
    for k in range(3):
        a0 = k * 2 * math.pi / 3
        pts = []
        for j in range(14):
            tt = j / 13
            a = a0 + tt * 3.4
            rr = r * (0.08 + 0.92 * tt)
            pts.append(f'{f(cx + math.cos(a) * rr)},{f(cy + math.sin(a) * rr)}')
        sw += path('M' + ' L'.join(pts), stroke(POP['a'] if k != 1 else POP['b'], r * 0.36))
    out += f'<clipPath id="{p}lp"><circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}"/></clipPath>' + g_clip(p + 'lp', sw)
    out += circ(cx, cy, r, stroke(POP['ln'], 2.6))
    out += ell(cx - r * 0.4, cy - r * 0.45, r * 0.32, r * 0.16, 'fill="#FFFFFF" opacity=".9"', -35)
    return out


def critter(pop):
    p = 'h'
    defs, out = '', ''
    # feet
    for x in (48, 72):
        out += ell(x, 119, 9.5, 4.6, filled(HM['inner'], HM['line'], 2.4))
    # one round body+head blob (hamsters are round)
    bd = smooth_d([(60, 30), (82, 36), (94, 58), (96, 86), (90, 108), (72, 121), (48, 121), (30, 108), (24, 86), (26, 58), (38, 36)])
    # ears
    for (ex, ey) in ((38, 36), (82, 36)):
        out += circ(ex, ey, 10, filled(HM['fur'], HM['line'], 2.8))
        out += circ(ex, ey + 1, 5.6, f'fill="{HM["inner"]}"')
    defs += clip(p + 'b', bd)
    out += path(bd, filled(HM['fur'], HM['line'], 3.2))
    inner = ell(98, 104, 28, 34, f'fill="{HM["shade"]}"')
    inner += ell(60, 100, 25, 24, f'fill="{HM["belly"]}"')
    inner += ell(60, 72, 22, 14, f'fill="{HM["belly"]}"')
    inner += ell(68, 110, 14, 10, f'fill="{HM["bellySh"]}"')
    inner += ell(44, 44, 11, 6, f'fill="{HM["hi"]}"', -25)
    out += g_clip(p + 'b', inner) + path(bd, stroke(HM['line'], 3.2))
    # fur tuft on top
    out += path('M56,32 q3,-7 7,-2', stroke(HM['line'], 2.4))
    # face
    for x in (48, 72):
        if pop:
            out += path(f'M{x - 6},58 Q{x},49 {x + 6},58', stroke('#2F2A3A', 3.4))
        else:
            out += ell(x, 56, 5.4, 6.4, 'fill="#2F2A3A"') + circ(x - 1.8, 53.6, 2.2, 'fill="#FFFFFF"') + circ(x + 2, 59, 1, 'fill="#FFFFFF"')
    out += ell(39, 67, 6, 3.8, 'fill="#F6B1A0" opacity=".9"') + ell(81, 67, 6, 3.8, 'fill="#F6B1A0" opacity=".9"')
    out += path('M57,63 Q60,61 63,63 Q60,67 57,63 Z', filled('#C97B7B', '#A35E5E', 1.4))
    if pop:
        out += path('M53,68 Q60,80 67,68 Q60,71 53,68 Z', filled('#8A3E4A', HM['line'], 2))
        out += '<rect x="57.4" y="68" width="5.2" height="3.6" rx="1" fill="#FFFFFF"/>'
    else:
        out += path('M54,68 Q57,71 60,68 Q63,71 66,68', stroke(HM['line'], 2))
        out += f'<rect x="57.6" y="68.6" width="4.8" height="4" rx="1" fill="#FFFFFF" stroke="{HM["line"]}" stroke-width="1"/>'

    def harm(sx, sy, hx, hy):
        d = f'M{sx},{sy} Q{(sx + hx) / 2 + (5 if hx < 60 else -5)},{(sy + hy) / 2} {hx},{hy}'
        return path(d, stroke(HM['line'], 10)) + path(d, stroke(HM['fur'], 5.4)) + circ(hx, hy, 4.8, filled(HM['inner'], HM['line'], 2.2))

    if pop:
        out += lollipop(104, 22, 13, 98, 50, p)
        out += harm(36, 88, 18, 60) + harm(82, 88, 98, 50)
        out += path('M10,50 l-6,-5 M14,43 l-2,-8', stroke(HM['line'], 2.4) + ' opacity=".6"')
    else:
        out += lollipop(96, 52, 14, 66, 94, p)
        out += harm(38, 84, 56, 96) + harm(82, 84, 68, 92)
    return defs, out


# ======================================================================= ICON (512 × 512)
def icon():
    defs = ('<linearGradient id="isky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F7CFDC"/>'
            '<stop offset=".7" stop-color="#FFF1DA"/></linearGradient>')
    out = '<rect width="512" height="512" fill="url(#isky)"/>'
    out += circ(96, 96, 38, 'fill="#FFE9B8"') + circ(96, 96, 28, 'fill="#FFF6DA"')
    # cotton-candy clouds
    for (cx, cy, s, col) in ((300, 86, 1, '#FFFFFF'), (440, 150, 0.8, '#FBE3EC')):
        cd = smooth_d([(cx - 60 * s, cy + 16 * s), (cx - 50 * s, cy - 8 * s), (cx - 22 * s, cy - 22 * s), (cx + 8 * s, cy - 30 * s),
                       (cx + 40 * s, cy - 18 * s), (cx + 62 * s, cy + 2 * s), (cx + 58 * s, cy + 18 * s)])
        out += path(cd, filled(col, '#E6C6D4', 3))
    # rolling mint hills
    out += path('M-10,330 Q120,270 260,312 Q380,262 522,300 L522,512 L-10,512 Z', filled('#CDEBDC', '#9FCDB5', 4))
    # gingerbread hut (right)
    out += path('M330,382 L330,268 L462,268 L462,382 Z', filled('#C98E58', '#8B5E3C', 5))
    out += path('M400,268 L462,268 L462,382 L410,382 Z', 'fill="#B57C48" opacity=".8"')
    out += path('M312,276 L396,196 L480,276 Q470,290 456,280 Q442,294 428,280 Q414,294 400,280 Q386,294 372,280 '
                'Q358,294 344,280 Q330,294 316,280 Z', filled('#FFF8EE', '#D8C4AE', 5))
    out += path('M396,196 L480,276 Q470,290 456,280 Q442,294 428,280 L410,260 Z', 'fill="#F1E4D4"')
    out += circ(360, 316, 18, filled('#FFE9B0', '#8B5E3C', 4)) + path('M342,316 L378,316 M360,298 L360,334', stroke('#8B5E3C', 3))
    out += path('M402,382 L402,334 Q420,312 438,334 L438,382 Z', filled('#8B5E3C', '#5C3B24', 4))
    for (x, y) in ((340, 352), (446, 300), (452, 352), (386, 300)):
        out += circ(x, y, 5, 'fill="#BFE6D3" stroke="#8CC7AE" stroke-width="2"')
    out += path('M330,268 q10,8 20,0 q10,8 20,0', stroke('#FFFFFF', 4))
    # lollipop lamp (left)
    out += path('M70,392 L70,226', stroke('#BFAF98', 15)) + path('M70,392 L70,226', stroke('#FFFFFF', 10))
    for y in range(236, 392, 22):
        out += path(f'M65,{y + 10} L75,{y}', stroke('#D98A8A', 4))
    out += circ(70, 196, 50, 'fill="#FFF3C8" opacity=".55"')
    lp = lollipop(70, 196, 34, 70, 226, 'il')
    out += lp
    # ground strip
    out += path('M-10,400 Q256,372 522,400 L522,512 L-10,512 Z', filled('#BFE6D3', '#8CC7AE', 4))
    # Kem's head peeking over the gumdrop
    d, h = kem_head('i', 'peek' if False else 'idle')
    defs += d
    out += f'<g transform="translate(244 330) rotate(-6) scale(1.6) translate(-128 -120)">{h}</g>'
    # big mint gumdrop in front
    gd = smooth_d([(70, 520), (78, 450), (120, 380), (190, 344), (256, 336), (322, 344), (392, 380), (434, 450), (442, 520)])
    defs += clip('igd', gd)
    out += path(gd, filled('#8CC7AE', '#5E9C84', 6))
    gin = ell(420, 520, 150, 120, 'fill="#76B39A"') + ell(170, 384, 60, 20, 'fill="#C8EADB"', -24)
    for i in range(46):
        x = 90 + (i * 73) % 340
        y = 360 + (i * 37) % 150
        gin += f'<rect x="{x}" y="{y}" width="5" height="5" rx="1.4" fill="#E9F7F0" opacity=".9" transform="rotate({(i * 29) % 90} {x + 2.5} {y + 2.5})"/>'
    out += g_clip('igd', gin) + path(gd, stroke('#5E9C84', 6))
    # wing tips holding the gumdrop's top
    for (x, y, a) in ((166, 360, -30), (330, 358, 30)):
        wd = smooth_d([(x - 26, y + 10), (x - 20, y - 14), (x, y - 22), (x + 20, y - 14), (x + 26, y + 10), (x + 12, y + 4, 'c'),
                       (x + 6, y + 14), (x - 2, y + 6, 'c'), (x - 10, y + 14), (x - 16, y + 4, 'c')])
        out += f'<g transform="rotate({a} {x} {y})">' + path(wd, filled(P['fur'], P['line'], 5)) + \
            ell(x - 8, y - 10, 9, 4, f'fill="{P["hi"]}"') + '</g>'
    # sparkles
    for (x, y, s) in ((230, 228, 12), (456, 210, 9), (160, 256, 7)):
        out += path(f'M{x},{y - s} Q{x + s * 0.15},{y - s * 0.15} {x + s},{y} Q{x + s * 0.15},{y + s * 0.15} {x},{y + s} '
                    f'Q{x - s * 0.15},{y + s * 0.15} {x - s},{y} Q{x - s * 0.15},{y - s * 0.15} {x},{y - s} Z', 'fill="#FFFFFF"')
    return defs, out


MOODS = ['idle', 'blink', 'talk', 'happy', 'cheer', 'think', 'oops', 'cover', 'peek']


def main():
    for mood in MOODS:
        d, b = kem(mood)
        write(f'characters/kem_{mood}.svg', svg(256, 300, b, d))
    d, b = kem('wave')
    write('characters/kem_full_wave.svg', svg(256, 300, b, d))
    d, b = critter(False)
    write('characters/critter.svg', svg(128, 128, b, d))
    d, b = critter(True)
    write('characters/critter_pop.svg', svg(128, 128, b, d))
    d, b = icon()
    write('icon.svg', svg(512, 512, b, d))
    print('wrote Kem ×10 / hamster ×2 / icon to', OUT)


if __name__ == '__main__':
    main()
