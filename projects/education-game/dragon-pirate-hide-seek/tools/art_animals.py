#!/usr/bin/env python3
"""Kai's Pirate Island Hide & Seek - animal-friend stickers (character artist B).

Writes game/assets/default/items/animal_<name>.svg and animal_<name>_wave.svg for
name in cat, dog, pig, mouse, frog, monkey, parrot, goat  (16 files; PK.ANIMALS order) and deletes the
forked cow / sheep / lion stickers.  Each friend must read as itself from its TOP 40 % alone (ears / crest /
horns + eyes), because a hidden friend only shows its head top above the hiding place.

Every sticker: viewBox 0 0 128 128 (width/height = viewBox), a baby animal sitting, full body, facing
right (3/4 view), ~110 px tall, sitting on the line y = GROUND.  100 % original art built from simple
primitives:
  * each body part = outline (a stroke drawn UNDER the fill, so a group of shapes gets one merged outer
    outline) in a darker tone of the fill + shade fill + the base fill shifted up-left and clipped to the
    part (= one-step cel shade, a crescent lower-right) + one soft highlight upper-left;
  * a white sticker border (~6 px outside the outline) and a faint drop shadow (opacity .18, +3 y),
    both made from <use> of one merged silhouette group;
  * big eyes with a white catch-light, rosy cheeks.
The *_wave variant is the same body with the near front paw raised and waving.
No <text>, fonts, scripts, filters or external refs.

Usage: python3 tools/art_animals.py
"""
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'game', 'assets', 'default', 'items')

GROUND = 117          # y where paws/feet rest (sticker border reaches ~124, shadow ~127)
OUTLINE = 2.2         # visible outline width (px at 128)
STICKER = 7           # sticker reach beyond the shapes' geometry (~6 px beyond the outline)
EYE = '#2F2A3A'
CHEEK = '#F590A8'
SHADOW = '#26304F'


def f(v):
    s = ('%.2f' % v).rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def hexrgb(h):
    h = h.lstrip('#')
    return [int(h[i:i + 2], 16) for i in (0, 2, 4)]


def mix(a, b, t):
    ca, cb = hexrgb(a), hexrgb(b)
    return '#%02X%02X%02X' % tuple(round(ca[i] + (cb[i] - ca[i]) * t) for i in range(3))


# ---------- shapes: strings with an {A} slot for paint attributes ----------
def E(cx, cy, rx, ry, rot=0):
    tr = ' transform="rotate(%s %s %s)"' % (f(rot), f(cx), f(cy)) if rot else ''
    return '<ellipse cx="%s" cy="%s" rx="%s" ry="%s"%s {A}/>' % (f(cx), f(cy), f(rx), f(ry), tr)


def C(cx, cy, r):
    return '<circle cx="%s" cy="%s" r="%s" {A}/>' % (f(cx), f(cy), f(r))


def P(d):
    return '<path d="%s" {A}/>' % ' '.join(d.split())


def CAP(x1, y1, x2, y2, w):
    """Capsule (rounded limb) from (x1,y1) to (x2,y2) of width w."""
    import math
    L = math.hypot(x2 - x1, y2 - y1)
    a = math.degrees(math.atan2(y2 - y1, x2 - x1))
    return ('<rect x="%s" y="%s" width="%s" height="%s" rx="%s" transform="rotate(%s %s %s)" {A}/>'
            % (f(x1 - w / 2), f(y1 - w / 2), f(L + w), f(w), f(w / 2), f(a), f(x1), f(y1)))


def R4(x, y, w, h):
    """Little rounded rect (front teeth)."""
    return '<rect x="%s" y="%s" width="%s" height="%s" rx="1.2" {A}/>' % (f(x), f(y), f(w), f(h))


def paint(shape, attrs=''):
    return shape.replace(' {A}', (' ' + attrs) if attrs else '')


class Part:
    """A filled body part (one or more shapes merged), or a stroked part (tail/whisker-like)."""

    def __init__(self, shapes, base, line, shade=None, details=(), hl=None, over=(), sticker=True,
                 stroke=None, cel=True):
        self.shapes = shapes if isinstance(shapes, (list, tuple)) else [shapes]
        self.base, self.line = base, line
        self.shade = shade or mix(base, line, 0.32)
        self.details = list(details)   # svg drawn clipped to the part (stripes, spots, patches)
        self.hl = hl                   # (cx, cy, rx, ry[, rot]) soft highlight, clipped
        self.over = list(over)         # svg drawn after the part, unclipped (eyes, mouth ...)
        self.sticker = sticker
        self.stroke = stroke           # width -> the shapes are open paths drawn as strokes
        self.cel = cel


def render_part(p, uid):
    out = []
    if p.stroke:
        w = p.stroke
        for s in p.shapes:
            out.append(paint(s, 'fill="none" stroke="%s" stroke-width="%s" stroke-linecap="round" '
                                'stroke-linejoin="round"' % (p.line, f(w + 2 * OUTLINE))))
        for s in p.shapes:
            out.append(paint(s, 'fill="none" stroke="%s" stroke-width="%s" stroke-linecap="round" '
                                'stroke-linejoin="round"' % (p.base, f(w))))
        out.extend(p.over)
        return '\n'.join(out)
    cid = 'c%d' % uid
    out.append('<clipPath id="%s">%s</clipPath>' % (cid, ''.join(paint(s) for s in p.shapes)))
    out.append('<g fill="%s" stroke="%s" stroke-width="%s" stroke-linejoin="round">%s</g>'
               % (p.line, p.line, f(2 * OUTLINE), ''.join(paint(s) for s in p.shapes)))
    if p.cel:
        out.append('<g fill="%s">%s</g>' % (p.shade, ''.join(paint(s) for s in p.shapes)))
    inner = []
    inner.append('<g fill="%s"%s>%s</g>' % (p.base, ' transform="translate(-2.6 -3)"' if p.cel else '',
                                           ''.join(paint(s) for s in p.shapes)))
    inner.extend(p.details)
    if p.hl:
        cx, cy, rx, ry = p.hl[:4]
        rot = p.hl[4] if len(p.hl) > 4 else -25
        inner.append(paint(E(cx, cy, rx, ry, rot), 'fill="#FFFFFF" opacity=".26"'))
    out.append('<g clip-path="url(#%s)">%s</g>' % (cid, ''.join(inner)))
    out.extend(p.over)
    return '\n'.join(out)


def silhouette(parts):
    s = []
    for p in parts:
        if not p.sticker:
            continue
        for sh in p.shapes:
            if p.stroke:
                s.append(paint(sh, 'fill="none" stroke-width="%s" stroke-linecap="round"'
                                   % f(p.stroke + 2 * STICKER)))
            else:
                s.append(paint(sh))
    return ''.join(s)


def build(parts):
    sil = silhouette(parts)
    body = '\n'.join(render_part(p, i) for i, p in enumerate(parts))
    return ('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" '
            'width="128" height="128" viewBox="0 0 128 128">\n'
            '<defs><g id="sil">%s</g></defs>\n'
            '<use href="#sil" xlink:href="#sil" transform="translate(0 3)" fill="%s" stroke="%s" '
            'stroke-width="%d" stroke-linejoin="round" opacity=".18"/>\n'
            '<use href="#sil" xlink:href="#sil" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="%d" '
            'stroke-linejoin="round"/>\n%s\n</svg>\n' % (sil, SHADOW, SHADOW, 2 * STICKER, 2 * STICKER, body))


# ---------- shared face bits ----------
def eye(cx, cy, s=1.0):
    return (paint(E(cx, cy, 5.4 * s, 6.6 * s), 'fill="%s"' % EYE) +
            paint(C(cx - 1.7 * s, cy - 2.4 * s, 2.2 * s), 'fill="#FFFFFF"') +
            paint(C(cx + 1.9 * s, cy + 2.4 * s, 1 * s), 'fill="#FFFFFF"'))


def eyes(x1, x2, y, s=1.0):
    return [eye(x1, y, s), eye(x2, y, s * 1.04)]


def cheeks(x1, x2, y, col=CHEEK, r=5.2):
    return [paint(E(x1, y, r, r * .62), 'fill="%s" opacity=".75"' % col),
            paint(E(x2, y, r * .85, r * .58), 'fill="%s" opacity=".75"' % col)]


def mouth_w(cx, cy, col, w=4.2):
    """Kitten/lion style 'w' mouth under the nose."""
    return paint(P('M%s %s Q%s %s %s %s Q%s %s %s %s' % (
        f(cx - w), f(cy), f(cx - w / 2), f(cy + 3.6), f(cx), f(cy), f(cx + w / 2), f(cy + 3.6), f(cx + w), f(cy))),
        'fill="none" stroke="%s" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"' % col)


def smile(x1, y1, x2, y2, depth, col, w=1.8):
    mx = (x1 + x2) / 2
    return paint(P('M%s %s Q%s %s %s %s' % (f(x1), f(y1), f(mx), f((y1 + y2) / 2 + depth), f(x2), f(y2))),
                 'fill="none" stroke="%s" stroke-width="%s" stroke-linecap="round"' % (col, f(w)))


def line(x1, y1, x2, y2, col, w=1.5, op=1):
    return paint(P('M%s %s L%s %s' % (f(x1), f(y1), f(x2), f(y2))),
                 'fill="none" stroke="%s" stroke-width="%s" stroke-linecap="round"%s'
                 % (col, f(w), (' opacity="%s"' % f(op)) if op != 1 else ''))


def toes(x, y, col, n=2, gap=4.2):
    return [line(x + (i - (n - 1) / 2) * gap, y - 4, x + (i - (n - 1) / 2) * gap, y - 0.5, col, 1.4)
            for i in range(n)]


# ---------- standard quadruped skeleton (sitting, facing right) ----------
HEAD = (70, 46)


def legs(base, line_c, wave, paw_pad=None, far=None, foot=None, paw_at=(105.5, 61), shoulder=(84, 88)):
    """Hind foot + far front leg + near front leg (or raised waving arm). Returns (before_head, after_head)."""
    far = far or mix(base, line_c, 0.18)
    foot = foot or base
    hind_foot = Part(E(47, GROUND - 5, 13, 6.2), foot, line_c, hl=(43, GROUND - 8, 6, 2.4, 0),
                     over=toes(56, GROUND - 0.5, line_c))
    far_leg = Part(CAP(71, 86, 72, GROUND - 6, 12.5), far, line_c)
    before, after = [hind_foot, far_leg], []
    if not wave:
        near = Part(CAP(85, 84, 86, GROUND - 6.5, 14), foot, line_c,
                    over=toes(87, GROUND - 0.5, line_c, 3, 3.6))
        before.append(near)
    else:
        px, py = paw_at
        arm = Part(CAP(shoulder[0], shoulder[1], px - 1.5, py + 5, 13.5), base, line_c)
        pc = paw_pad or '#F6A9B9'
        pad = [paint(E(px, py + 2.5, 3.6, 3.1), 'fill="%s"' % pc)] + [
            paint(C(px + dx, py + dy, 1.6), 'fill="%s"' % pc) for dx, dy in ((-4.5, -2.8), (0.1, -4.4), (4.5, -2.4))]
        paw = Part(C(px, py, 8.6), foot, line_c, hl=(px - 3, py - 3.5, 3, 2), over=pad)
        # motion arcs are left to the renderer (keeps the sticker silhouette clean)
        after += [arm, paw]
    return before, after


# =====================================================================================
def cat(wave):
    B, L = '#E0954F', '#98572A'
    S = mix(B, L, 0.55)          # tabby stripe tone
    CREAM = '#FCE6C8'
    tail = Part(P('M40 106 C20 108 12 92 16 76 C18 68 24 62 28 58'), B, L, stroke=8.5,
                over=[line(16.8, 84, 23, 85, S, 2.4), line(18.5, 72, 24.5, 75, S, 2.4)])
    tail_tip = Part(C(28.5, 57.5, 5.4), S, L)
    body = Part(E(58, 92, 29, 25), B, L, hl=(48, 78, 10, 6),
                details=[paint(P('M34 82 Q41 86 40 94'), 'fill="none" stroke="%s" stroke-width="3" stroke-linecap="round"' % S),
                         paint(P('M38 72 Q46 77 45 85'), 'fill="none" stroke="%s" stroke-width="3" stroke-linecap="round"' % S),
                         paint(P('M45 66 Q52 70 52 77'), 'fill="none" stroke="%s" stroke-width="3" stroke-linecap="round"' % S),
                         paint(E(76, 94, 11, 17), 'fill="%s"' % CREAM)])
    haunch = Part(E(46, 100, 17, 15, -15), B, L, hl=(42, 92, 7, 4),
                  details=[paint(P('M36 95 Q44 92 50 97'), 'fill="none" stroke="%s" stroke-width="2.8" stroke-linecap="round"' % S)])
    before, after = legs(B, L, wave, foot=mix(B, CREAM, .25))
    ear_l = Part(P('M45 34 L47.5 11 Q49 8 51.5 10 L66 21 Z'), B, L, over=[paint(P('M50 27 L50.8 15.5 L60 22 Z'), 'fill="#F6B2C0"')])
    ear_r = Part(P('M79 20 L96.5 11 Q99.5 9 100 12.5 L98 34 Z'), B, L, over=[paint(P('M84 21 L96 15.5 L95 28 Z'), 'fill="#F6B2C0"')])
    face = []
    face += eyes(62, 85, 46)
    face += cheeks(53, 96, 58)
    face += [paint(P('M78.5 54 L84.5 54 Q82.2 58.4 81.5 58.4 Q80.8 58.4 78.5 54 Z'), 'fill="#E8788F" stroke="%s" stroke-width=".8"' % mix('#E8788F', L, .4)),
             mouth_w(81.5, 59.2, L, 4)]
    wh = mix(L, '#FFFFFF', 0.15)
    face += [line(92, 57, 106, 54, wh, 1.2, .8), line(92, 60, 106, 61, wh, 1.2, .8),
             line(68, 57, 56.5, 54.5, wh, 1.2, .55)]
    head = Part(E(HEAD[0], HEAD[1], 31, 27), B, L, hl=(57, 30, 11, 6),
                details=[paint(E(81.5, 60, 13, 9.5), 'fill="%s"' % CREAM),
                         paint(P('M66 19 Q67 26 66.5 31'), 'fill="none" stroke="%s" stroke-width="3" stroke-linecap="round"' % S),
                         paint(P('M74 19 Q74.5 26 74 32'), 'fill="none" stroke="%s" stroke-width="3" stroke-linecap="round"' % S),
                         paint(P('M82 21 Q81 27 80.5 32'), 'fill="none" stroke="%s" stroke-width="3" stroke-linecap="round"' % S),
                         paint(P('M39 44 Q45 45 48 49'), 'fill="none" stroke="%s" stroke-width="2.8" stroke-linecap="round"' % S)],
                over=face)
    return [tail, tail_tip, body, haunch] + before + [ear_l, ear_r, head] + after


def dog(wave):
    B, L = '#C99A6B', '#86603C'
    EAR = '#8E6440'
    CREAM = '#F6E3C7'
    tail = Part(P('M36 100 C26 96 21 84 24 72'), B, L, stroke=9)
    body = Part(E(58, 92, 29, 25), B, L, hl=(48, 78, 10, 6), details=[paint(E(77, 95, 11, 17), 'fill="%s"' % CREAM)])
    haunch = Part(E(46, 100, 17, 15, -15), B, L, hl=(42, 92, 7, 4))
    before, after = legs(B, L, wave, paw_pad='#8B5E3C', foot=CREAM, paw_at=(106, 72), shoulder=(80, 100))
    face = eyes(63, 85, 44)
    face += cheeks(54, 97, 58)
    face += [paint(E(92, 51.5, 6.4, 4.8), 'fill="#4A3328"'), paint(E(90.4, 50, 2.2, 1.3), 'fill="#FFFFFF" opacity=".7"'),
             smile(81, 58, 95, 59, 5.5, '#5A3E2C', 1.8),
             paint(P('M86 61.5 Q88.5 69 92 61.5 Z'), 'fill="#F07C8E" stroke="#B9505F" stroke-width="1"')]
    head = Part(E(HEAD[0], HEAD[1] + 1, 30, 27), B, L, hl=(57, 30, 11, 6),
                details=[paint(C(63, 44, 10.5), 'fill="%s"' % mix(B, EAR, .55))],
                over=face)
    snout = Part(E(91, 56, 13, 10, -8), CREAM, L)
    snout.over = face[-4:]
    head.over = face[:-4]
    # floppy ears hang down both sides of the head (drawn over the head)
    ear_l = Part(P('M50 24 C40 22 33 34 35 50 C36 60 41 66 46 63 C51 58 52 44 56 30 Z'), EAR, mix(EAR, '#3A2414', .35),
                 hl=(41, 36, 3, 8, 15))
    ear_r = Part(P('M84 21 C96 16 107 26 108 42 C109 52 105 58 100 56 C95 52 94 42 88 32 Z'), EAR, mix(EAR, '#3A2414', .35))
    return [tail, body, haunch] + before + [ear_r, head, snout, ear_l] + after


def pig(wave):
    B, L = '#F7B3B8', '#C46A78'
    SN = '#F28E9C'
    tail = Part(P('M34 100 C24 102 22 92 28 90 C33 89 33 96 28 97 C21 98 18 92 19 86'), B, L, stroke=4.4)
    body = Part(E(58, 92, 30, 25), B, L, hl=(48, 78, 10, 6))
    haunch = Part(E(46, 100, 17, 15, -15), B, L, hl=(42, 92, 7, 4))
    before, after = legs(B, L, wave, paw_pad='#D9788A', paw_at=(106, 72), shoulder=(80, 100))
    before[0].over = [line(56, GROUND - 9, 56, GROUND - 1, L, 1.5)]
    if not wave:
        before[2].over = [line(86, GROUND - 7, 86, GROUND - 1, L, 1.5)]
    else:
        after[1].over = [line(106, 65.5, 106, 72, L, 1.5)]
    # floppy ears: rise from the head top then fold forward, tips pointing down-right
    ear_l = Part(P('M44 30 C42 20 46 12 52 12 C60 12 66 18 66 30 C62 28 57 30 54 34 Z'), B, L, hl=(50, 17, 4, 2))
    ear_r = Part(P('M76 21 C80 11 90 8 98 10 C104 12 106 22 104 34 C100 30 94 29 90 31 Z'), B, L, hl=(88, 14, 4, 2))
    face = eyes(60, 81, 42)
    face += cheeks(50, 79, 57, '#EE7F96', 5.6)
    face += [smile(66, 62, 76, 61, 4, mix(L, '#7A3040', .3), 1.8)]
    head = Part(E(HEAD[0], HEAD[1] + 3, 33, 26), B, L, hl=(57, 32, 11, 6), over=face)
    snout = Part(E(94, 53, 11, 12.5, 8), SN, L, hl=(91, 47, 3.4, 2.4),
                 over=[paint(E(90.8, 53, 2.2, 3.8, 8), 'fill="%s"' % mix(L, '#7A3040', .2)),
                       paint(E(97.6, 54, 2.2, 3.8, 8), 'fill="%s"' % mix(L, '#7A3040', .2))])
    return [tail, body, haunch] + before + [head, ear_l, ear_r, snout] + after


def mouse(wave):
    B, L = '#B3A496', '#6F6157'           # soft grey-brown (never an answer colour)
    CREAM = '#EFE6DA'
    INNER = '#EBC3B4'                     # pale peach inner ear
    tail = Part(P('M36 106 C18 112 8 100 12 86 C15 76 25 74 28 82'), mix(B, INNER, .45), L, stroke=3.8)
    body = Part(E(58, 92, 28, 25), B, L, hl=(48, 78, 10, 6), details=[paint(E(76, 95, 11, 17), 'fill="%s"' % CREAM)])
    haunch = Part(E(46, 100, 17, 15, -15), B, L, hl=(42, 92, 7, 4))
    before, after = legs(B, L, wave, paw_pad=INNER, foot=mix(B, INNER, .35))
    # big round ears: the far one behind the head, the near one in front of the head's left edge
    ear_l = Part(C(46, 25, 15), B, L, hl=(41, 18, 5, 3), over=[paint(C(46.5, 26, 9.6), 'fill="%s"' % INNER)])
    ear_r = Part(C(93, 22, 14), B, L, hl=(88, 15, 5, 3), over=[paint(C(93.5, 23, 8.8), 'fill="%s"' % INNER)])
    face = eyes(63, 84, 45)
    face += cheeks(54, 96, 57, '#F2A99A', 4.8)
    wh = mix(L, '#FFFFFF', 0.2)
    face += [line(97, 55, 111, 51, wh, 1.1, .85), line(97, 58, 112, 59, wh, 1.1, .85), line(96, 61, 109, 66, wh, 1.1, .7)]
    head = Part(E(HEAD[0], HEAD[1] + 1, 27, 24), B, L, hl=(58, 33, 10, 5), over=face,
                details=[paint(P('M64 23 Q70 30 76 23'), 'fill="none" stroke="%s" stroke-width="2.2" stroke-linecap="round" opacity=".55"' % L)])
    snout = Part(E(92, 56, 12.5, 9.5, -12), CREAM, L, hl=(88, 51, 4, 2, -12),
                 over=[paint(C(104, 52.5, 3.8), 'fill="#9E6E66"'), paint(C(102.8, 51.3, 1.2), 'fill="#FFFFFF" opacity=".7"'),
                       smile(88, 60, 99, 59, 3.4, L, 1.6),
                       paint(R4(93.2, 60.6, 4.4, 4.6), 'fill="#FFFFFF" stroke="%s" stroke-width="1"' % L)])
    return [tail, body, haunch] + before + [ear_l, head, snout, ear_r] + after


def frog(wave):
    B, L = '#8CCB5E', '#4C862B'
    BELLY = '#E2F4B8'
    D = mix(B, L, 0.25)
    thigh = Part(E(40, 100, 20, 14, -20), B, L, hl=(34, 93, 7, 3),
                 details=[paint(C(34, 102, 3), 'fill="%s"' % D), paint(C(45, 94, 2.4), 'fill="%s"' % D)])
    foot_back = Part(P('M30 116 C34 108 50 108 60 112 L66 109 L67 114 L68 117 L30 117 Z'), D, L, cel=False)
    body = Part(E(64, 88, 30, 27), B, L, hl=(52, 76, 10, 5), details=[paint(E(76, 96, 15, 18), 'fill="%s"' % BELLY)])
    arm_far = Part(CAP(70, 92, 72, GROUND - 4, 9.5), D, L)
    hand_far = Part(P('M64 117 C64 112 68 110 72 110 C76 110 80 112 80 117 Z'), D, L, cel=False,
                    over=[paint(C(x, 116.5, 2.2), 'fill="%s"' % D) for x in (65, 72, 79)])
    parts = [foot_back, thigh, body, arm_far, hand_far]
    after = []
    if not wave:
        parts.append(Part(CAP(86, 90, 88, GROUND - 4, 10), B, L, hl=(85, 98, 2, 6, 0)))
        parts.append(Part(P('M80 117 C80 112 84 110 88 110 C92 110 97 112 97 117 Z'), B, L, cel=False,
                          over=[paint(C(x, 116.6, 2.4), 'fill="%s"' % B) for x in (81, 88.5, 96)] +
                          [paint(C(x, 116.6, 2.4), 'fill="none" stroke="%s" stroke-width="1.2"' % L) for x in (81, 88.5, 96)]))
    else:
        after.append(Part(CAP(86, 86, 103, 66, 10), B, L, hl=(93, 77, 2, 6, 40)))
        fingers = [(97, 54), (104, 51), (111, 55), (113, 63)]
        after.append(Part([C(104, 62, 7)] + [C(x, y, 3.6) for x, y in fingers], B, L, hl=(101, 59, 2.4, 1.6)))
    face = eyes(57, 82, 30, 1.0)
    face += cheeks(49, 93, 54, '#F59AA8', 5.2)
    face += [smile(56, 54, 94, 51, 9, '#3E6E22', 2),
             paint(C(83, 43, 1.2), 'fill="%s"' % L), paint(C(88, 42.5, 1.2), 'fill="%s"' % L)]
    head = Part([E(70, 48, 32, 19), C(57, 31, 13), C(82, 30, 13)], B, L, hl=(50, 24, 5, 3), over=face,
                details=[paint(E(73, 59, 22, 8), 'fill="%s"' % mix(BELLY, B, .3))])
    return parts + [head] + after


def monkey(wave):
    B, L = '#A87452', '#6B4528'
    FACE, FACE_L = '#F2CBA8', '#B98A66'
    tail = Part(P('M36 108 C18 114 6 106 8 96 C10 86 24 86 24 95 C24 101 16 101 16 96'), B, L, stroke=5.2)
    body = Part(E(58, 92, 28, 25), B, L, hl=(48, 78, 10, 6), details=[paint(E(76, 96, 11, 16), 'fill="%s"' % FACE)])
    haunch = Part(E(46, 100, 17, 15, -15), B, L, hl=(42, 92, 7, 4))
    hand = mix(FACE, B, .3)
    before, after = legs(B, L, wave, paw_pad=mix(FACE, '#E8A58A', .4), foot=hand)
    # big round ears on the sides of the head (peach inside), drawn behind the head
    ear_l = Part(C(41, 40, 12), B, L, over=[paint(C(40.5, 40.5, 7.4), 'fill="%s"' % FACE)])
    ear_r = Part(C(100, 37, 11), B, L, over=[paint(C(100.5, 37.5, 6.6), 'fill="%s"' % FACE)])
    face = eyes(63, 84, 44)
    face += cheeks(55, 94, 58, '#EE9A86', 4.4)
    face += [paint(C(81.5, 55, 1.4), 'fill="%s"' % L), paint(C(86.5, 54.6, 1.4), 'fill="%s"' % L),
             smile(75, 60, 92, 59, 5, L, 1.8)]
    head = Part(E(HEAD[0], HEAD[1], 28, 25.5), B, L, hl=(56, 30, 9, 5),
                details=[paint(C(63, 45, 11.5), 'fill="%s"' % FACE), paint(C(84, 44, 11.5), 'fill="%s"' % FACE),
                         paint(E(81, 57, 16, 11.5), 'fill="%s"' % FACE),
                         paint(P('M70 44 Q73.5 36 77 44 Z'), 'fill="%s"' % FACE)],
                over=face)
    tuft = Part(P('M58 26 Q58 12 68 18 Q72 6 80 17 Q90 12 87 26 Z'), B, L, cel=False)
    return [tail, body, haunch] + before + [ear_l, ear_r, tuft, head] + after


def parrot(wave):
    B, L = '#B9BEC6', '#727884'           # MUTED grey parrot (never an answer colour)
    WING = '#A2A8B2'
    TIP, TIP_L = '#E8957A', '#A85A48'     # coral tail tip
    PATCH = '#EEF0F2'
    BEAK, BEAK_L = '#5E5A66', '#3C3944'
    tail = Part(P('M44 98 C34 104 20 108 8 106 L9 116 C22 118 36 114 50 108 Z'), B, L, cel=False,
                details=[paint(P('M0 100 L22 100 L24 124 L0 124 Z'), 'fill="%s"' % TIP),
                         paint(P('M20 104 L34 106 M20 112 L36 110'), 'fill="none" stroke="%s" stroke-width="1.2" opacity=".6"' % TIP_L)])
    tail.line = mix(L, TIP_L, .2)
    feet = Part([E(56, GROUND - 3, 7, 4), E(74, GROUND - 3, 7, 4)], '#C9B4B0', '#8E7470', cel=False,
                over=[line(x, GROUND - 5, x, GROUND - 1, '#8E7470', 1.2) for x in (53, 59, 71, 77)])
    scal = []
    for y in (80, 90, 100):
        for x in range(56, 96, 8):
            scal.append(paint(P('M%s %s q4 4 8 0' % (f(x + (y % 20) / 5), f(y))), 'fill="none" stroke="%s" stroke-width="1.2" opacity=".45"' % L))
    body = Part(E(66, 86, 26, 31, 6), B, L, hl=(56, 70, 8, 10, -10),
                details=[paint(E(78, 92, 14, 22, 6), 'fill="%s"' % mix(B, '#FFFFFF', .35))] + scal)
    wing_det = [paint(P('M%s %s q6 5 12 2' % (f(46), f(y))), 'fill="none" stroke="%s" stroke-width="1.4" opacity=".6"' % L)
                for y in (78, 88, 98)]
    parts = [tail, feet, body]
    after = []
    if not wave:
        parts.append(Part(P('M50 62 C40 76 40 100 50 112 C58 114 64 104 64 90 C64 76 60 66 50 62 Z'), WING, L,
                          details=wing_det + [paint(P('M44 104 L58 112 L56 100 Z'), 'fill="%s" opacity=".6"' % mix(WING, L, .4))],
                          hl=(48, 74, 3, 8, 10)))
    else:
        parts.append(Part(P('M50 66 C42 80 44 100 52 108 C58 104 60 92 58 80 Z'), WING, L, details=wing_det[:2]))
        after.append(Part(P('M80 82 C92 74 104 66 116 60 C121 59 124 63 121 67 C114 78 102 88 88 94 Z'), WING, L,
                          details=[paint(P('M92 80 L114 64 M96 86 L117 70'), 'fill="none" stroke="%s" stroke-width="1.4" opacity=".6"' % L)],
                          hl=(100, 70, 6, 2, -35)))
    # head crest: three soft feathers
    crest = Part([E(60, 16, 4.5, 10, -30), E(68, 12, 4.5, 11, -8), E(77, 14, 4, 9.5, 20)], mix(B, '#FFFFFF', .2), L, cel=False)
    face = [eye(79, 40, 1.05)]
    face += [paint(E(70, 53, 4.6, 3, 0), 'fill="%s" opacity=".7"' % CHEEK)]
    head = Part(C(70, 42, 22), B, L, hl=(60, 30, 8, 5),
                details=[paint(E(80, 41, 12.5, 11.5), 'fill="%s"' % PATCH)], over=face)
    beak = Part(P('M89 34 C98 32 106 38 106 48 C106 54 102 58 98 58 C100 52 98 48 92 48 Z'), BEAK, BEAK_L,
                hl=(97, 37, 4, 2, 20),
                over=[paint(P('M89 47 C94 47 97 50 96 55 C92 55 89 52 89 47 Z'), 'fill="%s" stroke="%s" stroke-width="1"' % (mix(BEAK, '#FFFFFF', .25), BEAK_L))])
    return parts + [crest, head, beak] + after


def goat(wave):
    B, L = '#F3EBDD', '#9C8E78'           # cream-white
    HORN, HORN_L = '#CDBB98', '#8C7A58'
    HOOF = '#7D7468'
    INNER = '#F2B9B4'
    tail = Part(P('M32 88 C26 82 26 76 30 72 C34 74 36 80 34 88 Z'), B, L, cel=False)
    body = Part(E(58, 92, 29, 25), B, L, hl=(48, 78, 10, 6),
                details=[paint(E(46, 74, 14, 6, -20), 'fill="%s" opacity=".45"' % mix(B, L, .25))])
    haunch = Part(E(46, 100, 17, 15, -15), B, L, hl=(42, 92, 7, 4))
    before, after = legs(B, L, wave, paw_pad=HOOF, paw_at=(106, 72), shoulder=(80, 100))
    if not wave:
        before[2].details.append(paint(E(86, GROUND - 3, 9, 5), 'fill="%s"' % HOOF))
        before[2].over = []
    before[1].details.append(paint(E(72, GROUND - 3, 8, 5), 'fill="%s"' % HOOF))
    before[0].details.append(paint(E(55, GROUND - 5, 6, 7), 'fill="%s"' % HOOF))
    before[0].over = []
    if wave:
        after[1].over = [paint(C(106, 72, 6), 'fill="%s"' % HOOF)]
        after[1].details = []
    # small curved horns sweeping back, ridged
    horn_l = Part(P('M54 28 C50 18 44 12 36 12 C34 16 38 18 42 20 C46 24 48 30 50 34 Z'), HORN, HORN_L, cel=False,
                  details=[line(40, 14, 41, 19, HORN_L, 1.1, .7), line(45, 17, 45, 23, HORN_L, 1.1, .7)])
    horn_r = Part(P('M74 24 C74 14 70 6 62 4 C60 8 63 10 66 13 C68 18 68 24 68 28 Z'), HORN, HORN_L, cel=False,
                  details=[line(64, 7, 66, 11, HORN_L, 1.1, .7), line(68, 12, 69.5, 17, HORN_L, 1.1, .7)])
    # ears sticking out sideways (goat style)
    ear_l = Part(E(37, 42, 13, 5.6, -12), B, L, over=[paint(E(36, 42.5, 8, 2.6, -12), 'fill="%s"' % INNER)])
    ear_r = Part(E(103, 38, 11, 5, 14), B, L, over=[paint(E(104, 38.5, 6.6, 2.3, 14), 'fill="%s"' % INNER)])
    face = eyes(62, 83, 44)
    face += cheeks(54, 95, 57, '#F4A9B0', 4.8)
    beard = Part(P('M80 66 C80 74 82 82 86 86 C88 80 90 74 90 66 Z'), mix(B, L, .18), L, cel=False)
    head = Part(E(HEAD[0], HEAD[1], 26, 24), B, L, hl=(58, 32, 9, 5), over=face,
                details=[paint(P('M62 24 Q68 30 74 24'), 'fill="none" stroke="%s" stroke-width="2" stroke-linecap="round" opacity=".5"' % L)])
    muzzle = Part(E(87, 57, 13, 10, -8), '#EADCCB', L, hl=(82, 52, 4, 2, -8),
                  over=[paint(E(90, 53.5, 2, 1.5), 'fill="%s"' % mix(L, '#5A4E40', .4)),
                        paint(E(96, 52.5, 1.8, 1.4), 'fill="%s"' % mix(L, '#5A4E40', .4)),
                        smile(83, 60, 93, 59.5, 3.4, L, 1.6)])
    return [tail, body, haunch] + before + [horn_r, ear_l, ear_r, beard, head, horn_l, muzzle] + after


ANIMALS = {'cat': cat, 'dog': dog, 'pig': pig, 'mouse': mouse, 'frog': frog, 'monkey': monkey, 'parrot': parrot, 'goat': goat}
REMOVED = ['cow', 'sheep', 'lion']


def main():
    os.makedirs(OUT, exist_ok=True)
    for name in REMOVED:                # the farm friends of the fork are gone
        for sfx in ('', '_wave'):
            p = os.path.join(OUT, 'animal_%s%s.svg' % (name, sfx))
            if os.path.exists(p):
                os.remove(p)
    for name, fn in ANIMALS.items():
        for wave in (False, True):
            fn_out = os.path.join(OUT, 'animal_%s%s.svg' % (name, '_wave' if wave else ''))
            with open(fn_out, 'w') as fh:
                fh.write(build(fn(wave)))
    print('wrote %d stickers to %s' % (2 * len(ANIMALS), OUT))


if __name__ == '__main__':
    main()
