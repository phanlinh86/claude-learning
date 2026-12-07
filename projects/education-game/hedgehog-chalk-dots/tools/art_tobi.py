#!/usr/bin/env python3
"""Character art generator for Tobi's Chalk Dots (character artist A). 100 % original vector art.

Writes (relative to game/assets/default/):
  characters/tobi_{idle,blink,talk,happy,cheer,think,oops,wave,paint,point}.svg
        0 0 300 300, FEET ANCHOR (150,292). Tobi, a round little baby hedgehog (cocoa spines with pale tips, cream
        face and belly, pink paws, a striped cream + teal-grey knitted scarf), in 3/4 view facing RIGHT (towards the
        chalkboard), eyes on the child. Spines / belly / feet / scarf are IDENTICAL in every frame; only the eyes,
        mouth, brows, arms and (think / oops) a small head tilt around the neck change.
        The chalk is NOT drawn here: docs/art/tobi_hand.json gives, per frame, the point where the near (right)
        paw grips the chalk, plus a suggested chalk direction.
  characters/tobi_full_wave.svg   0 0 300 300, title pose: right paw waving high, a chalk stick held across the
        chest in the other paw (this chalk IS in the SVG).
  characters/ladybug.svg, ladybug_fly.svg   0 0 120 100, centre anchor (60,50), facing right
  characters/pigeon.svg, pigeon_happy.svg   0 0 160 120, centre anchor (80,60), facing right (kept from Kiki)
  icon.svg                                  0 0 512 512, full bleed, opaque

Usage:
  python3 tools/art_tobi.py            write the SVGs + docs/art/tobi_hand.json
  python3 tools/art_tobi.py --sheets   also render docs/art/tobi_sheet.png, tobi_3x.png, tobi_extras.png
                                       (needs node + playwright; the script is written to a temp dir)
Style (docs/DESIGN.md section 3): flat cartoon, ~4 px outline (at 256) in a darker tone (never black), one-step cel
shade (lower right) + one soft highlight (upper left); no <text>/fonts/scripts/external refs, no filters.
Deterministic: re-running gives byte-identical files.
"""
import json
import math
import os
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]
OUT = ARGS[0] if ARGS else os.path.join(ROOT, 'game', 'assets', 'default')
HAND_JSON = os.path.join(ROOT, 'docs', 'art', 'tobi_hand.json')
LW = 4.6  # outline width at viewBox 300 (= 4 px at 256)

K = {  # Tobi palette (DESIGN.md section 3) — no answer colours anywhere on Tobi
    'spine': '#9A6A4A', 'spineSh': '#7A4E33', 'spineLine': '#553624', 'tip': '#C99B72', 'tipHi': '#DDB792',
    'face': '#F3E3C8', 'faceSh': '#DCC6A2', 'faceLine': '#8E6B4C',
    'arm': '#BC8C68', 'armSh': '#9A6C4C',
    'paw': '#F5B9AE', 'pawSh': '#E39A90', 'pawLine': '#9A5A50',
    'ear': '#F2B8AE',
    'nose': '#3A2A2A', 'eye': '#2E2230', 'cheek': '#F6B1A0',
    'mouth': '#6A3A36', 'tongue': '#F2928A', 'brow': '#6B4630',
    'scarfA': '#F4EBDB', 'scarfB': '#7FA6A3', 'scarfSh': '#5F8784', 'scarfLine': '#4A6866',
    'chalk': '#F4F1E8', 'chalkLine': '#A9A293',
}


# ------------------------------------------------------------------ tiny SVG helpers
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


def ell(cx, cy, rx, ry, a=''):
    return f'<ellipse cx="{f(cx)}" cy="{f(cy)}" rx="{f(rx)}" ry="{f(ry)}" {a}/>'


def circ(cx, cy, r, a=''):
    return f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}" {a}/>'


def rect(x, y, w, h, r=0, a=''):
    return f'<rect x="{f(x)}" y="{f(y)}" width="{f(w)}" height="{f(h)}" rx="{f(r)}" {a}/>'


def path(d, a=''):
    return f'<path d="{d}" {a}/>'


def st(col, w, fill='none'):
    return f'fill="{fill}" stroke="{col}" stroke-width="{f(w)}" stroke-linecap="round" stroke-linejoin="round"'


def fl(fill, line, w=LW):
    return f'fill="{fill}" stroke="{line}" stroke-width="{f(w)}" stroke-linejoin="round"'


def rot(x, y, ang, cx=0, cy=0):
    a = math.radians(ang)
    dx, dy = x - cx, y - cy
    return cx + dx * math.cos(a) - dy * math.sin(a), cy + dx * math.sin(a) + dy * math.cos(a)


class Doc:
    """Collects <defs> with unique ids (prefix lets several drawings share one file, e.g. the icon)."""

    def __init__(self, prefix='k'):
        self.prefix, self.defs, self.n = prefix, [], 0

    def uid(self, k='g'):
        self.n += 1
        return f'{self.prefix}{k}{self.n}'

    def clip(self, inner):
        cid = self.uid('c')
        self.defs.append(f'<clipPath id="{cid}">{inner}</clipPath>')
        return cid

    def shaded(self, tpl, base, shade, line, dx=-10, dy=-9, w=LW, hi=None):
        """One-step cel shade: shape in shade colour, base colour shifted up-left inside it, outline on top.
        tpl is an element string with '{a}' where the attributes go."""
        cid = self.clip(tpl.format(a=''))
        out = tpl.format(a=f'fill="{shade}"')
        base_a = f'fill="{base}"'
        out += (f'<g clip-path="url(#{cid})"><g transform="translate({f(dx)},{f(dy)})">'
                f'{tpl.format(a=base_a)}</g>')
        if hi:
            out += hi
        out += '</g>'
        out += tpl.format(a=f'fill="none" stroke="{line}" stroke-width="{f(w)}" stroke-linejoin="round"')
        return out


# ======================================================================= TOBI
NECK = (168, 178)                  # head tilt pivot
BALL = (142, 170, 98, 116)         # the one round spine ball (x 44-240, y 54-286; spine tips reach ~y 32)
SH_N = (198, 200)                  # near (right) shoulder, in front of the belly
SH_F = (122, 202)                  # far shoulder
FACE = ('M120,132 C116,100 138,74 170,70 C200,66 226,82 240,100 C247,109 256,114 259,124 '
        'C262,137 252,146 237,148 C226,166 204,180 178,180 C144,180 122,160 120,132 Z')
EYE_N = (190, 114, 12.5, 15.5)
EYE_F = (230, 109, 9, 13.5)
NOSE = (255, 121)


def spiky(cx, cy, rx, ry, n, amp, a0, a1, sweep=0.35, inner=1.0):
    """Closed path: an ellipse whose arc from a0 to a1 (degrees, SVG: 0 right, 90 down, going a0 -> a1 with a1 > a0)
    carries n soft spines that sweep backwards (towards smaller angles); the rest is a smooth arc."""
    def P(a, r):
        t = math.radians(a)
        return cx + rx * r * math.cos(t), cy + ry * r * math.sin(t)
    step = (a1 - a0) / n
    d = []
    x, y = P(a0, inner)
    d.append(f'M{f(x)},{f(y)}')
    for i in range(n):
        va, vb = a0 + i * step, a0 + (i + 1) * step
        ta = va + step * (0.5 - sweep)
        tx, ty = P(ta, inner + amp)
        cx1, cy1 = P(va + step * 0.15, inner + amp * 0.35)
        bx, by = P(vb, inner)
        cx2, cy2 = P(ta + step * 0.55, inner + amp * 0.75)
        d.append(f'Q{f(cx1)},{f(cy1)} {f(tx)},{f(ty)}')
        d.append(f'Q{f(cx2)},{f(cy2)} {f(bx)},{f(by)}')
    # smooth back to start
    rest = 360 - (a1 - a0)
    m = max(2, int(rest / 10))
    for i in range(1, m + 1):
        x, y = P(a1 + rest * i / m, inner)
        d.append(f'L{f(x)},{f(y)}')
    return ' '.join(d) + ' Z'


def spine_mass(doc, cx, cy, rx, ry, n, amp, a0, a1, marks):
    """Spine ball: outer spiky shape in the pale tip colour, a slightly smaller spiky shape in cocoa inside it (so
    every spine gets a pale tip), cel shade lower-right, a soft highlight, short spine strokes, outline."""
    outer = spiky(cx, cy, rx, ry, n, amp, a0, a1)
    inner = spiky(cx, cy, rx * 0.97, ry * 0.97, n, amp * 0.55, a0, a1)
    cid = doc.clip(f'<path d="{outer}"/>')
    o = path(outer, f'fill="{K["tip"]}"')
    o += f'<g clip-path="url(#{cid})">'
    o += path(inner, f'fill="{K["spineSh"]}"')
    o += f'<g transform="translate(-9,-9)">{path(inner, "fill=" + chr(34) + K["spine"] + chr(34))}</g>'
    # paint the shade back over the tips' lower-right too, so the tips also get the cel step
    o += ell(cx - rx * 0.42, cy - ry * 0.5, rx * 0.3, ry * 0.14,
             f'fill="#FFFFFF" opacity=".1" transform="rotate(-38 {f(cx - rx * 0.42)} {f(cy - ry * 0.5)})"')
    for (x, y, a, ln) in marks:
        x2, y2 = x + ln * math.cos(math.radians(a)), y + ln * math.sin(math.radians(a))
        o += path(f'M{f(x)},{f(y)} L{f(x2)},{f(y2)}', st(K['spineSh'], 3.4))
        o += circ(x2, y2, 2.2, f'fill="{K["tip"]}"')
    o += '</g>'
    o += path(outer, st(K['spineLine'], LW))
    return o


def ball_marks():
    """Short spine strokes on the ball, pointing outwards and swept back like the outline spines."""
    cx, cy, rx, ry = BALL
    out = []
    for r, a0, a1, n in ((0.8, 118, 300, 9), (0.6, 140, 270, 6)):
        for i in range(n):
            a = a0 + (a1 - a0) * (i + 0.5) / n + (6 if r < 0.7 else 0)
            t = math.radians(a)
            out.append((cx + rx * r * math.cos(t), cy + ry * r * math.sin(t), a - 18, 12))
    return out


BALL_MARKS = ball_marks()


def arm_shape(L):
    """A soft sausage: round shoulder end, slightly narrower wrist."""
    return (f'M-11,0 C-11,-8 -6,-12 0,-12 C6,-12 11,-8 11,0 C11,{f(L * 0.45)} 10,{f(L - 10)} 8.5,{f(L - 4)} '
            f'L-8.5,{f(L - 4)} C-10,{f(L - 10)} -11,{f(L * 0.45)} -11,0 Z')


def arm(doc, sh, ang, L, open_paw=False):
    """Stubby arm from shoulder sh; ang 0 = hanging down, > 0 swings the paw to the viewer's LEFT, < 0 to the RIGHT.
    L = shoulder-to-paw-centre length."""
    tf = f'translate({f(sh[0])},{f(sh[1])}) rotate({f(ang)})'
    o = doc.shaded(f'<path d="{arm_shape(L)}" transform="{tf}" {{a}}/>', K['arm'], K['armSh'], K['spineLine'],
                   dx=-5, dy=-4)
    o += f'<g transform="{tf}">'
    paw = f'<ellipse cx="0" cy="{f(L)}" rx="{12.5 if open_paw else 11.5}" ry="{11 if open_paw else 11.5}" {{a}}/>'
    o += doc.shaded(paw, K['paw'], K['pawSh'], K['pawLine'], dx=-3, dy=-3, w=3.8)
    if open_paw:   # little toe lines
        o += path(f'M-5,{f(L + 5)} L-5.5,{f(L + 10)} M0,{f(L + 6)} L0,{f(L + 11)} M5,{f(L + 5)} L5.5,{f(L + 10)}',
                  st(K['pawLine'], 2.4))
    else:
        o += path(f'M-4,{f(L + 6)} Q0,{f(L + 9)} 4,{f(L + 6)}', st(K['pawLine'], 2.4))
    return o + '</g>'


def arm_pt(sh, ang, L, d=1.0):
    x, y = rot(0, L + d, ang)
    return sh[0] + x, sh[1] + y


def eye(cx, cy, rx, ry, mode='open', look=(-2, 2)):
    o = ''
    if mode == 'open':
        o += ell(cx, cy, rx, ry, f'fill="{K["eye"]}"')
        o += ell(cx + look[0] * 0.3 - rx * 0.12, cy - ry * 0.34 + look[1] * 0.2, rx * 0.42, ry * 0.34, 'fill="#FFFFFF"')
        o += circ(cx + rx * 0.38 + look[0] * 0.2, cy + ry * 0.4, rx * 0.17, 'fill="#FFFFFF" opacity=".9"')
    elif mode == 'wide':   # "hmm?" - a little rounder, smaller catch-light
        o += ell(cx, cy, rx * 1.05, ry * 1.05, f'fill="{K["eye"]}"')
        o += ell(cx - rx * 0.2, cy - ry * 0.36, rx * 0.4, ry * 0.3, 'fill="#FFFFFF"')
        o += circ(cx + rx * 0.4, cy + ry * 0.42, rx * 0.15, 'fill="#FFFFFF" opacity=".9"')
    elif mode == 'closed':  # blink: soft downward arc (lashes line)
        o += path(f'M{f(cx - rx)},{f(cy + 1)} Q{f(cx)},{f(cy + ry * 0.75)} {f(cx + rx)},{f(cy + 1)}',
                  st(K['eye'], 4.2))
    elif mode == 'happy':   # ^^
        o += path(f'M{f(cx - rx)},{f(cy + 4)} Q{f(cx)},{f(cy - ry * 0.95)} {f(cx + rx)},{f(cy + 4)}',
                  st(K['eye'], 4.6))
    return o


def mouth(mode):
    lc = K['mouth']
    if mode == 'smile':
        return path('M228,150 Q235,157 243,151', st(lc, 3.6))
    if mode == 'talk':
        return (path('M227,150 C229,163 241,164 245,150 C239,152 233,152 227,150 Z', fl(lc, lc, 2.6)) +
                path('M231,158 C234,162 240,162 242,157 C238,155 234,155 231,158 Z', f'fill="{K["tongue"]}"'))
    if mode == 'big':
        return (path('M224,148 C226,168 246,170 249,147 C240,151 232,151 224,148 Z', fl(lc, lc, 2.6)) +
                path('M229,161 C233,167 243,167 246,159 C240,156 234,156 229,161 Z', f'fill="{K["tongue"]}"'))
    if mode == 'o':
        return ell(237, 155, 4.6, 5.6, fl(lc, lc, 2.4))
    if mode == 'hmm':
        return path('M229,153 Q236,150 243,154', st(lc, 3.4))
    return ''


def head(doc, eyes='open', mo='smile', brows=None, look=(-2, 2)):
    o = ''
    # ears: a small round one peeking over the forehead, the far one beside it
    o += circ(188, 72, 12.5, fl(K['face'], K['faceLine'])) + circ(188.5, 73.5, 6.5, f'fill="{K["ear"]}"')
    hi = ell(158, 92, 20, 9, 'fill="#FFFFFF" opacity=".45" transform="rotate(-20 158 92)"')
    o += doc.shaded(f'<path d="{FACE}" {{a}}/>', K['face'], K['faceSh'], K['faceLine'], dx=-8, dy=-8, hi=hi)
    o += circ(222, 78, 9, fl(K['face'], K['faceLine'], 4)) + circ(222.5, 79, 4.6, f'fill="{K["ear"]}"')
    # little spine fringe on the forehead (pale tips), pointing back
    fr = 'M128,110 Q132,90 150,80 Q148,88 156,90 Q160,78 176,72 Q172,82 182,84 Q178,74 194,68 C176,60 150,62 136,76 C128,86 124,98 128,110 Z'
    o += path(fr, fl(K['spine'], K['spineLine'], 3.8))
    o += path('M150,80 Q148,88 156,90 M176,72 Q172,82 182,84', st(K['tip'], 3))
    # cheeks
    o += ell(184, 141, 10.5, 6.5, f'fill="{K["cheek"]}" opacity=".9"')
    o += ell(242, 135, 6, 4.6, f'fill="{K["cheek"]}" opacity=".8"')
    # eyes + brows
    o += eye(*EYE_N, mode=eyes, look=look)
    o += eye(*EYE_F, mode=eyes, look=(look[0] * 0.8, look[1] * 0.8))
    if brows:
        for (cx, cy, rx, ry), lift in zip((EYE_N, EYE_F), brows):
            y = cy - ry - 8 - lift
            w = rx * 0.85
            o += path(f'M{f(cx - w)},{f(y + 3)} Q{f(cx)},{f(y - 3)} {f(cx + w)},{f(y + 2)}', st(K['brow'], 3.6))
    # snout nose with highlight
    nx, ny = NOSE
    o += ell(nx, ny, 8.5, 7.2, f'fill="{K["nose"]}"')
    o += ell(nx - 2.6, ny - 2.6, 2.8, 1.9, 'fill="#FFFFFF" opacity=".8"')
    o += mouth(mo)
    return o


def scarf(doc):
    o = ''
    tail = 'M136,186 L162,188 C162,208 160,226 158,244 L132,240 C134,222 136,204 136,186 Z'
    band = 'M118,166 C146,184 200,188 232,164 C238,170 240,180 236,188 C204,212 142,208 114,186 C112,178 114,170 118,166 Z'
    for shape, stripes in ((tail, [rect(120, y, 60, 7.5) for y in (196, 211, 226)]),
                           (band, [path(f'M{x},150 L{x + 11},150 L{x + 4},220 L{x - 7},220 Z') for x in range(126, 246, 22)])):
        cid = doc.clip(f'<path d="{shape}"/>')
        o += path(shape, f'fill="{K["scarfA"]}"')
        o += f'<g clip-path="url(#{cid})"><g fill="{K["scarfB"]}">{"".join(stripes)}</g>'
        o += f'<g transform="translate(6,7)"><path d="{shape}" fill="none" stroke="{K["scarfSh"]}" stroke-width="10" opacity=".35"/></g></g>'
        o += path(shape, st(K['scarfLine'], 4))
    # fringe on the tail end
    o += path('M136,241 L135,250 M143,242 L142,251 M150,243 L150,252 M157,244 L157,252', st(K['scarfLine'], 3.6))
    o += path('M136,241 L135,250 M143,242 L142,251 M150,243 L150,252 M157,244 L157,252', st(K['scarfA'], 1.6))
    # knit rib hint
    o += path('M128,182 Q150,194 176,195 M196,193 Q214,188 228,180', st(K['scarfLine'], 1.8) + ' opacity=".35"')
    return o


# pose: near (ang, L, open), far (ang, L, open, in_front), eyes, mouth, brows, tilt, look, chalk angle (deg, canvas)
POSES = {
    'idle':  ((-22, 40, False), (16, 38, False, False), 'open', 'smile', None, 0, (-2, 2), -62),
    'blink': ((-22, 40, False), (16, 38, False, False), 'closed', 'smile', None, 0, (-2, 2), -62),
    'talk':  ((-32, 40, False), (18, 38, False, False), 'open', 'talk', None, 0, (-2, 2), -58),
    'happy': ((-50, 41, False), (30, 38, False, False), 'open', 'big', None, 0, (-2, 2), -48),
    'cheer': ((-140, 44, True), (142, 46, True, True), 'happy', 'big', None, 0, (0, 0), -35),
    'think': ((-165, 30, False), (16, 38, False, False), 'open', 'hmm', (3, 0), 7, (3, -3), 20),
    'oops':  ((-62, 42, True), (34, 38, False, False), 'wide', 'o', (7, 1), -6, (-2, 1), -55),
    'wave':  ((-128, 46, True), (16, 38, False, False), 'open', 'big', None, 0, (-2, 2), -28),
    'paint': ((-102, 46, False), (16, 38, False, False), 'open', 'smile', None, 0, (-2, 2), -24),
    'point': ((-128, 47, False), (16, 38, False, False), 'open', 'smile', None, 0, (-2, 2), -42),
}


def chalk_stick(x, y, ang, length=40, w=12):
    """A fat chalk stick gripped at (x,y), pointing along ang (deg, canvas convention), worn tip at the far end."""
    o = f'<g transform="translate({f(x)},{f(y)}) rotate({f(ang)})">'
    o += path(f'M-12,{f(-w / 2)} L{f(length - 18)},{f(-w / 2)} C{f(length - 8)},{f(-w / 2)} {f(length)},-2 {f(length)},0 '
              f'C{f(length)},2 {f(length - 8)},{f(w / 2)} {f(length - 18)},{f(w / 2)} L-12,{f(w / 2)} '
              f'C-15,{f(w / 2)} -15,{f(-w / 2)} -12,{f(-w / 2)} Z', fl(K['chalk'], K['chalkLine'], 3))
    o += path(f'M-6,{f(-w / 2 + 3)} L{f(length - 20)},{f(-w / 2 + 3)}', st('#FFFFFF', 2.4))
    return o + '</g>'


def tobi(doc, pose, full=False):
    near, far, eyes, mo, brows, tilt, look, _ = POSES[pose]
    o = ''
    far_arm = arm(doc, SH_F, far[0], far[1], far[2])
    o += spine_mass(doc, *BALL, 21, 0.19, 122, 348, BALL_MARKS)
    if not far[3] and not full:
        o += far_arm          # behind the belly
    o += body_front(doc)
    hd = head(doc, eyes, mo, brows, look)
    if tilt:
        hd = f'<g transform="rotate({f(tilt)} {f(NECK[0])} {f(NECK[1])})">{hd}</g>'
    o += hd
    if far[3]:
        o += far_arm
    o += scarf(doc)
    if full:   # title: chalk held across the chest in the far paw (drawn in front)
        fa, fL, fs = -25, 40, (150, 206)
        gx, gy = arm_pt(fs, fa, fL, 0)
        o += chalk_stick(gx, gy, 20, 40, 13)      # stick first, the paw closes over its back end
        o += arm(doc, fs, fa, fL)
    o += arm(doc, SH_N, near[0], near[1], near[2])
    return o


def body_front(doc):
    """Feet + belly (the part of the body drawn over the far arm)."""
    o = ''
    for (x, y) in ((122, 282), (186, 283)):
        o += doc.shaded(ell(x, y, 19, 8, '{a}'), K['paw'], K['pawSh'], K['pawLine'], -3, -3, 3.8)
    bel = 'M150,204 C176,190 214,196 226,224 C236,250 226,280 196,286 C170,290 148,282 142,262 C136,240 136,214 150,204 Z'
    hi = ell(176, 222, 14, 8, 'fill="#FFFFFF" opacity=".4" transform="rotate(-20 176 222)"')
    o += doc.shaded(f'<path d="{bel}" {{a}}/>', K['face'], K['faceSh'], K['faceLine'], dx=-8, dy=-8, hi=hi)
    return o


def hand_table():
    out = {}
    for k, p in POSES.items():
        near = p[0]
        x, y = arm_pt(SH_N, near[0], near[1])
        out[k] = ([round(x), round(y)], p[7])
    x, y = arm_pt(SH_N, POSES['wave'][0][0], POSES['wave'][0][1])
    out['full_wave'] = ([round(x), round(y)], POSES['wave'][7])
    return out


def write_tobi():
    for k in POSES:
        d = Doc('t')
        b = tobi(d, k)
        write(f'characters/tobi_{k}.svg', svg(300, 300, b, ''.join(d.defs)))
    d = Doc('t')
    write('characters/tobi_full_wave.svg', svg(300, 300, tobi(d, 'wave', full=True), ''.join(d.defs)))
    tbl = hand_table()
    js = {'_about': "Tobi's right (near) paw grip point per frame, [x, y] in the 0 0 300 300 viewBox (feet anchor "
                    "150,292). '_angle' = suggested chalk direction in degrees, canvas convention (0 = pointing right, "
                    "-90 = up), from the grip towards the chalk tip. full_wave already has its own chalk (held in the "
                    "other paw across the chest); its entry is the waving paw."}
    for k, (pt, _) in tbl.items():
        js[k] = pt
    js['_angle'] = {k: a for k, (_, a) in tbl.items()}
    os.makedirs(os.path.dirname(HAND_JSON), exist_ok=True)
    with open(HAND_JSON, 'w') as fh:
        fh.write(json.dumps(js, indent=1) + '\n')
    return tbl


# ======================================================================= LADYBUG
LB = {'shell': '#D9443C', 'shellSh': '#B0322B', 'shellLine': '#7A2420', 'shellHi': '#F08A80', 'spot': '#3A2A2A',
      'head': '#3A2A2A', 'headLine': '#241818', 'wing': '#EAF4FA', 'wingLine': '#9FB4C4'}


def ladybug(fly=False):
    d = Doc('l')
    o = ''
    lc = LB['headLine']
    # little dark legs
    for x in ((34, 50, 66) if not fly else (40, 54, 68)):
        o += path(f'M{x},{74 if not fly else 72} Q{x - 4},84 {x - 9},86', st(lc, 3.4))
    # clear wings (fly): fanned up and back behind the shell
    if fly:
        for tf in ('rotate(18 60 52)', 'rotate(48 60 52)'):
            o += ell(34, 44, 34, 13, f'fill="{LB["wing"]}" fill-opacity=".8" stroke="{LB["wingLine"]}" stroke-width="2.4" transform="{tf}"')
            o += path('M60,52 Q40,46 14,44', st(LB['wingLine'], 1.6) + f' transform="{tf}" opacity=".7"')
    # shell (or the two lifted halves)
    shell = 'M14,62 C14,36 32,22 54,22 C74,22 88,36 88,56 C88,72 72,80 50,80 C28,80 14,76 14,62 Z'
    if not fly:
        hi = ell(36, 36, 11, 5, f'fill="{LB["shellHi"]}" opacity=".85" transform="rotate(-24 36 36)"')
        o += d.shaded(f'<path d="{shell}" {{a}}/>', LB['shell'], LB['shellSh'], LB['shellLine'], -5, -5, 3.6, hi)
        o += path('M82,36 C64,48 44,62 20,72', st(LB['shellLine'], 3))
        for (x, y, r) in ((42, 40, 6.5), (66, 34, 5.2), (32, 64, 5.6), (58, 58, 6.4), (76, 54, 4.2)):
            o += circ(x, y, r, f'fill="{LB["spot"]}"')
    else:
        o += ell(52, 64, 30, 14, f'fill="{LB["head"]}"')   # little body under the shell
        left = 'M16,64 C10,44 20,28 36,22 C42,36 44,52 42,68 C34,72 22,72 16,64 Z'
        right = 'M52,16 C74,12 92,24 94,44 C82,48 66,46 54,40 C50,32 50,24 52,16 Z'
        for sh, spots, hx in ((left, ((28, 42, 5.4), (32, 58, 4.6)), (24, 34)), (right, ((68, 26, 5), (82, 36, 4.4)), (62, 22))):
            hi = ell(hx[0], hx[1], 6, 3, f'fill="{LB["shellHi"]}" opacity=".85"')
            o += d.shaded(f'<path d="{sh}" {{a}}/>', LB['shell'], LB['shellSh'], LB['shellLine'], -4, -4, 3.4, hi)
            for (x, y, r) in spots:
                o += circ(x, y, r, f'fill="{LB["spot"]}"')
        o += path('M8,26 L2,22 M5,40 L-1,40', st('#FFFFFF', 2.6) + ' opacity=".85"')
    # antennae + head in front, big friendly eye, pink cheek, smile
    o += path('M94,44 Q98,28 106,22 M100,48 Q110,36 116,36', st(lc, 2.8))
    o += circ(106, 22, 3.4, f'fill="{LB["head"]}"') + circ(116, 36, 3.4, f'fill="{LB["head"]}"')
    o += d.shaded(circ(92, 60, 17, '{a}'), LB['head'], '#2A1E1E', lc, -3, -3, 3)
    o += circ(97, 54, 7.5, 'fill="#FFFFFF"') + circ(98.5, 55.5, 4.4, f'fill="{LB["head"]}"') + circ(97, 53.6, 1.7, 'fill="#FFFFFF"')
    o += ell(101, 67, 4, 2.6, f'fill="{K["cheek"]}" opacity=".95"')
    o += path('M94,70 Q99,74 104,71', st('#F6D2C8', 2.2))
    return svg(120, 100, o, ''.join(d.defs))


# ======================================================================= PIGEON (kept from Kiki, unchanged)
PG = {'fill': '#B9B4C8', 'shade': '#9C96AF', 'line': '#5E5874', 'light': '#D6D2E0', 'wing': '#A9A3BC',
      'bar': '#6F6987', 'neck': '#7FAFA8', 'neck2': '#B08DB0', 'beak': '#7A7486', 'cere': '#F1EEF4',
      'feet': '#F09AA6', 'feetLine': '#B5606E'}


def wing(d, sx, sy, ang, sc, base, shade):
    """Wing from shoulder (sx,sy); ang 0 = pointing straight up, negative = tips back (left).
    Rounded leading edge, three soft feather tips at the top that sweep back."""
    tf = f'translate({f(sx)},{f(sy)}) rotate({f(ang)}) scale({f(sc)})'
    w = ('M16,2 C20,-22 2,-44 -30,-54 C-24,-46 -26,-40 -20,-34 C-28,-30 -28,-22 -18,-18 '
         'C-24,-12 -22,-4 -12,-2 C-14,4 -10,10 -2,10 C8,10 14,8 16,2 Z')
    hi = f'<path d="M10,-6 C10,-22 0,-36 -18,-46" transform="{tf}" {st(PG["light"], 4)} opacity=".8"/>'
    o = d.shaded(f'<path d="{w}" transform="{tf}" {{a}}/>', base, shade, PG['line'], 3, -3, 3.4, hi)
    o += (f'<path d="M-20,-34 C-12,-30 -6,-28 0,-28 M-18,-18 C-10,-14 -4,-13 4,-14 M2,-36 C-2,-30 -4,-26 -4,-22 '
          f'M8,-20 C4,-14 2,-10 2,-6" transform="{tf}" {st(PG["bar"], 3)}/>')
    return o


def pigeon(happy=False):
    d = Doc('p')
    o = ''
    far_ang, near_ang = (34, -46) if happy else (14, 4)
    # far wing (behind)
    o += wing(d, 92, 56, far_ang, 0.8, PG['wing'], PG['shade'])
    # tail fan
    o += d.shaded('<path d="M46,66 C34,62 18,60 8,64 C10,72 12,78 10,86 C22,88 36,84 48,78 Z" {a}/>',
                  PG['wing'], PG['shade'], PG['line'], -3, -3, 3.4)
    o += path('M12,72 L42,72 M14,80 L42,77', st(PG['bar'], 2.6) + ' opacity=".7"')
    # feet (little pink, tucked under in flight)
    for x in (80, 94):
        o += path(f'M{x},90 L{x - 2},100 M{x - 2},100 L{x - 8},104 M{x - 2},100 L{x + 2},106 M{x - 2},100 L{x + 5},102',
                  st(PG['feetLine'], 5.2))
        o += path(f'M{x},90 L{x - 2},100 M{x - 2},100 L{x - 8},104 M{x - 2},100 L{x + 2},106 M{x - 2},100 L{x + 5},102',
                  st(PG['feet'], 2.6))
    # plump body
    body_t = '<path d="M40,70 C40,48 62,38 86,40 C108,42 124,54 124,70 C124,88 104,96 82,96 C58,96 40,88 40,70 Z" {a}/>'
    hi = ell(66, 52, 16, 6, 'fill="#FFFFFF" opacity=".4" transform="rotate(-14 66 52)"')
    o += d.shaded(body_t, PG['fill'], PG['shade'], PG['line'], -6, -6, 3.8, hi)
    # chest
    o += ell(108, 74, 14, 16, f'fill="{PG["light"]}" opacity=".7"')
    # iridescent neck
    neck = 'M98,56 C100,40 110,34 120,36 C132,40 134,56 130,70 C124,78 108,78 100,70 Z'
    o += path(neck, f'fill="{PG["neck"]}"')
    o += path('M104,66 C110,56 122,54 130,62 C128,72 112,76 104,66 Z', f'fill="{PG["neck2"]}" opacity=".8"')
    # head
    hd = '<circle cx="122" cy="34" r="17" {a}/>'
    o += d.shaded(hd, PG['fill'], PG['shade'], PG['line'], -4, -4, 3.6)
    o += path('M100,70 C100,60 104,52 108,46', st(PG['line'], 3) + ' opacity=".6"')
    # beak + cere
    o += path('M136,32 C144,32 150,36 152,40 C146,42 140,42 136,40 Z', fl(PG['beak'], PG['line'], 2.6))
    o += ell(138, 31, 4, 2.6, f'fill="{PG["cere"]}"')
    # cheek
    o += ell(130, 44, 4.5, 3, 'fill="#F6B1A0" opacity=".85"')
    # eye
    if happy:
        o += path('M118,32 Q124,22 130,32', st('#2F2A3A', 3.8))
    else:
        o += circ(125, 30, 7, fl('#FFFFFF', PG['line'], 2.6))
        o += circ(126.5, 31, 4.4, 'fill="#2F2A3A"') + circ(125, 29.2, 1.7, 'fill="#FFFFFF"')
    # near wing (in front)
    o += wing(d, 76, 64, near_ang, 0.92, PG['fill'], PG['shade'])
    if happy:
        o += path('M24,30 L28,38 M14,44 L22,46 M140,8 L136,16 M152,18 L144,22', st(PG['bar'], 2.6) + ' opacity=".6"')
    return svg(160, 120, o, ''.join(d.defs))


# ======================================================================= ICON
def star_pts(cx, cy, R, r, n=5):
    pts = []
    for i in range(n * 2):
        a = math.radians(-90 + i * 180 / n)
        rr = R if i % 2 == 0 else r
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    return pts


def icon():
    d = Doc('i')
    g = d.uid('s')
    d.defs.append(f'<linearGradient id="{g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B58FC4"/>'
                  f'<stop offset=".42" stop-color="#F7A97B"/><stop offset=".78" stop-color="#FFE3B0"/></linearGradient>')
    o = rect(0, 0, 512, 512, 0, f'fill="url(#{g})"')
    # low sun
    o += circ(150, 250, 74, 'fill="#FFE9B8" opacity=".5"') + circ(150, 250, 50, 'fill="#FFF1C9"')
    # far skyline (soft lilac-rose) with lit windows
    sky = ('M0,340 L0,232 L40,232 L40,200 Q56,184 72,200 L72,250 L104,250 L104,186 L140,186 L140,262 L170,262 L170,222 '
           'Q186,202 202,222 L202,272 L236,272 L236,196 L248,182 L260,196 L260,276 L292,276 L292,230 L334,230 L334,282 '
           'L366,282 L366,206 Q386,188 406,206 L406,276 L438,276 L438,236 L478,236 L478,270 L512,270 L512,340 Z')
    o += path(sky, 'fill="#C88E9E" opacity=".7"')
    for (x, y) in ((50, 214), (114, 204), (114, 228), (128, 204), (246, 210), (246, 236), (304, 246), (320, 246),
                   (378, 222), (392, 246), (450, 252), (464, 252)):
        o += rect(x, y, 7, 9, 2, 'fill="#FFE0A6" opacity=".9"')
    # café awning row
    o += path('M0,410 L0,320 L512,320 L512,410 Z', 'fill="#B98C82"')
    for i, x in enumerate(range(0, 512, 32)):
        col = '#F4EBDB' if i % 2 == 0 else '#C98A8A'
        o += path(f'M{x},300 L{x + 32},300 L{x + 32},326 Q{x + 16},336 {x},326 Z', f'fill="{col}"')
    o += path('M0,300 L512,300', st('#8E6A63', 4))
    for x in (8, 150):
        o += rect(x, 344, 60, 50, 6, fl('#FFE0A6', '#8E6A63', 3))
    # cobbled sidewalk
    o += rect(0, 404, 512, 108, 0, 'fill="#D6CFC2"')
    o += path('M0,404 L512,404', st('#BDB5A8', 6))
    for row, y in enumerate((424, 448, 474, 500)):
        for x in range(-20 + (row % 2) * 22, 530, 44):
            o += ell(x, y, 18, 8, 'fill="#C9C1B3" opacity=".8"')
    # chalkboard on an A-frame, right side
    bx, by, bw, bh = 268, 132, 232, 196
    o += path(f'M{bx + 26},{by + bh} L{bx + 6},492 M{bx + bw - 26},{by + bh} L{bx + bw - 6},492', st('#8C5A30', 14))
    o += path(f'M{bx + 26},{by + bh} L{bx + 6},492 M{bx + bw - 26},{by + bh} L{bx + bw - 6},492', st('#B9824F', 7))
    o += rect(bx, by, bw, bh, 14, fl('#B9824F', '#6E4526', 5))
    o += rect(bx + 6, by + 4, bw - 12, 8, 4, 'fill="#D9A574" opacity=".8"')
    o += rect(bx + 16, by + 16, bw - 32, bh - 32, 6, 'fill="#2B3236"')
    o += ell(bx + 70, by + 60, 40, 18, 'fill="#FFFFFF" opacity=".05"')
    o += ell(bx + 170, by + 140, 36, 14, 'fill="#FFFFFF" opacity=".05"')
    # chalk tray
    o += rect(bx - 6, by + bh - 6, bw + 12, 14, 6, fl('#B9824F', '#6E4526', 4))
    for (x, col) in ((bx + 150, '#F4F1E8'), (bx + 176, '#F5C6D6'), (bx + 198, '#F6E7A1')):
        o += rect(x, by + bh - 14, 18, 9, 4, fl(col, '#8C7D69', 2))
    # connect-the-dots star, half drawn
    pts = star_pts(bx + bw / 2, by + bh / 2 + 4, 66, 28)
    done = 6
    seg = ' '.join(f'{"M" if i == 0 else "L"}{f(x)},{f(y)}' for i, (x, y) in enumerate(pts[:done]))
    o += path(seg, st('#F4F1E8', 8) + ' opacity=".92"')
    for i, (x, y) in enumerate(pts):
        if i < done:
            o += circ(x, y, 7, 'fill="#F4F1E8"')
        else:
            o += circ(x, y, 9, 'fill="none" stroke="#F4F1E8" stroke-width="4"') + circ(x, y, 3.4, 'fill="#F4F1E8"')
    # Tobi drawing on the board (paint pose), scaled; chalk tip on the next dot
    sc = 1.2
    tx, ty = 150 - 150 * sc, 500 - 292 * sc
    o += ell(tx + 150 * sc, 498, 100, 11, 'fill="#5A4A44" opacity=".22"')
    kd = Doc('ik')
    kb = tobi(kd, 'paint')
    d.defs.extend(kd.defs)
    o += f'<g transform="translate({f(tx)},{f(ty)}) scale({sc})">{kb}</g>'
    hx, hy = hand_table()['paint'][0]
    gx, gy = tx + hx * sc, ty + hy * sc
    lx, ly = pts[done - 1]
    ang = math.degrees(math.atan2(ly - gy, lx - gx))
    o += chalk_stick(gx, gy, ang, 46, 15)
    # paw over the chalk so it is gripped
    near = POSES['paint'][0]
    o += f'<g transform="translate({f(tx)},{f(ty)}) scale({sc})">'
    px, py = arm_pt(SH_N, near[0], near[1], 0)
    o += f'<g clip-path="url(#{d.clip(circ(px, py, 14))})">{arm(d, SH_N, near[0], near[1])}</g></g>'
    # a puff of chalk dust at the tip
    for (x, y, r) in ((lx - 4, ly - 14, 5), (lx + 12, ly - 8, 4), (lx + 8, ly + 10, 3.4)):
        o += circ(x, y, r, 'fill="#FFFFFF" opacity=".55"')
    return svg(512, 512, o, ''.join(d.defs))


# ======================================================================= CONTACT SHEETS
SHEET_JS = r"""
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const [dir, out] = process.argv.slice(2);
const rd = f => fs.readFileSync(path.join(dir, f), 'utf8');
const frames = ['idle','blink','talk','happy','cheer','think','oops','wave','paint','point','full_wave'];
const hand = JSON.parse(fs.readFileSync(path.join(out, 'tobi_hand.json'), 'utf8'));
const img = (svg, h) => `<img style="height:${h}px;width:${h}px;display:block" src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}">`;
function chalkOver(f, h) {   // a stand-in chalk at the hand point so the grip can be checked
  if (f === 'full_wave') return '';
  const s = h / 300, [x, y] = hand[f], a = hand._angle[f];
  return `<div style="position:absolute;left:${x*s}px;top:${y*s-5*s}px;width:${40*s}px;height:${10*s}px;background:#F4F1E8;border:1px solid #999;border-radius:${4*s}px;transform-origin:0 50%;transform:rotate(${a}deg)"></div>`;
}
function cell(f, h, bg) {
  return `<div style="position:relative;display:inline-block;margin:4px;background:${bg};padding:6px;border-radius:8px;vertical-align:top">
    <div style="position:relative">${img(rd('characters/tobi_' + f + '.svg'), h)}${chalkOver(f, h)}</div>
    <div style="font:11px sans-serif;color:#555;text-align:center;background:#fff8">${f}</div></div>`;
}
const BGS = [['linear-gradient(#BFE3F2,#FFF0D6)', 'sky'], ['#D6CFC2', 'cobble'], ['#1F2A52', 'night']];
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  async function shot(html, file, w) {
    await p.setViewportSize({ width: w, height: 400 });
    await p.setContent(`<html><body style="margin:0;background:#fff">${html}</body></html>`);
    await p.screenshot({ path: path.join(out, file), fullPage: true });
  }
  let h1 = '';
  for (const [bg] of BGS) {
    h1 += `<div style="white-space:nowrap">` + frames.map(f => cell(f, 210, bg)).join('') +
      `<div style="display:inline-block;width:240px;height:200px;margin:4px;background:#2B3236;border:10px solid #B9824F;vertical-align:top"></div></div>`;
  }
  await shot(h1, 'tobi_sheet.png', 2900);
  let h3 = '';
  for (const fs3 of [frames.slice(0, 4), frames.slice(4, 8), frames.slice(8)]) {
    h3 += `<div style="white-space:nowrap">` + fs3.map((f, i) => cell(f, 600, BGS[i % 3][0])).join('') + `</div>`;
  }
  await shot(h3, 'tobi_3x.png', 2600);
  const lb = rd('characters/ladybug.svg'), lf = rd('characters/ladybug_fly.svg'), ic = rd('icon.svg');
  const bug = (s, h, bg) => `<div style="display:inline-block;margin:6px;padding:6px;background:${bg};vertical-align:top"><img style="height:${h}px;width:${h*1.2}px" src="data:image/svg+xml;base64,${Buffer.from(s).toString('base64')}"></div>`;
  let he = '<div>' + [['#B9824F'], ['#2B3236'], ['#D6CFC2']].map(([bg]) => bug(lb, 50, bg) + bug(lf, 50, bg) + bug(lb, 200, bg) + bug(lf, 200, bg)).join('') + '</div>';
  he += `<div><div style="display:inline-block;margin:6px">${img(ic, 512)}</div><div style="display:inline-block;margin:6px;vertical-align:top">${img(ic, 180)}<br>${img(ic, 60)}</div>` +
    `<div style="display:inline-block;margin:6px;vertical-align:top">${img(rd('characters/pigeon.svg'), 120)}</div></div>`;
  await shot(he, 'tobi_extras.png', 1700);
  await b.close(); console.log('sheets written to', out);
})();
"""


def sheets():
    out = os.path.dirname(HAND_JSON)
    with tempfile.TemporaryDirectory() as tmp:
        js = os.path.join(tmp, 'tobi_sheets.js')
        with open(js, 'w') as fh:
            fh.write(SHEET_JS)
        env = dict(os.environ)
        env['NODE_PATH'] = env.get('NODE_PATH', '') + os.pathsep + '/opt/npm-tools/node_modules'
        subprocess.run(['node', js, OUT, out], check=True, env=env)


def main():
    tbl = write_tobi()
    write('characters/pigeon.svg', pigeon(False))
    write('characters/pigeon_happy.svg', pigeon(True))
    write('characters/ladybug.svg', ladybug(False))
    write('characters/ladybug_fly.svg', ladybug(True))
    write('icon.svg', icon())
    for k, (pt, a) in tbl.items():
        print(f'{k:10s} hand={pt} angle={a}')
    if '--sheets' in sys.argv:
        sheets()


if __name__ == '__main__':
    main()
