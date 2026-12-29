#!/usr/bin/env python3
"""Character art generator for Coco's Star Camp (character artist A). 100 % original vector art.

Writes (relative to game/assets/default/):
  characters/coco_{idle,blink,talk,happy,cheer,think,oops,wave,paint,point}.svg
        0 0 300 300, FEET ANCHOR (150,292). Coco, a baby fox (cinnamon-rust fur, cream muzzle / chest / tail tip,
        dark-brown ear tips and socks, a sage knitted beanie with a cream pom-pom, a big fluffy tail), in 3/4 view
        facing RIGHT (towards the star map), eyes on the child. Tail / body / feet are IDENTICAL in every frame; only
        the eyes, mouth, brows, arms and (think / oops) a small head tilt around the neck change.
        Glim the firefly is NOT drawn here: docs/art/coco_hand.json gives, per frame, the near (right) paw grip
        point where Glim hovers, plus a suggested direction.
  characters/coco_full_wave.svg   0 0 300 300, title pose: right paw waving high, a little camp lantern hanging
        from the other paw (the lantern IS in the SVG).
  characters/squirrel.svg, squirrel_jump.svg   0 0 120 100, centre anchor (60,50), facing right
  characters/owl.svg, owl_happy.svg            0 0 160 120, centre anchor (80,60), facing right
  icon.svg                                     0 0 512 512, full bleed, opaque

Usage:
  python3 tools/art_coco.py            write the SVGs + docs/art/coco_hand.json
  python3 tools/art_coco.py --sheets   also render docs/art/coco_sheet.png, coco_3x.png, coco_extras.png
                                       (needs node + playwright; the script is written to a temp dir)
Style (docs/DESIGN.md sections 0 + 3): flat cartoon, ~4 px outline (at 256) in a darker tone (never black), one-step
cel shade (lower right) + one soft highlight (upper left); no <text>/fonts/scripts/external refs, no filters.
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
HAND_JSON = os.path.join(ROOT, 'docs', 'art', 'coco_hand.json')
LW = 4.6  # outline width at viewBox 300 (= 4 px at 256)

K = {  # Coco palette (DESIGN.md section 0) — no answer colours anywhere on Coco
    'fur': '#B9653F', 'furSh': '#93492B', 'furLine': '#5E2E1D', 'furHi': '#D9906A',
    'cream': '#F7E8D2', 'creamSh': '#E2CDB0',
    'sock': '#5A3A2E', 'sockSh': '#45291F', 'sockLine': '#3A231A', 'toe': '#8C6656',
    'earIn': '#F3D3C2',
    'hat': '#6FA39A', 'hatSh': '#4F7F77', 'hatLine': '#38605A', 'hatHi': '#9CC6BE',
    'nose': '#3A2626', 'eye': '#2E2230', 'cheek': '#F4A9A0',
    'mouth': '#5E2E1D', 'tongue': '#F2928A', 'brow': '#5A3A2E',
    'lampFrame': '#8C5A30', 'lampLine': '#5A3618', 'lampGlass': '#FFE7A6', 'lampGlow': '#FFD98A',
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

    def shaded(self, tpl, base, shade, line, dx=-10, dy=-9, w=LW, hi=None, inner=''):
        """One-step cel shade: shape in shade colour, base colour shifted up-left inside it, extra clipped
        markings (inner), a highlight, outline on top. tpl is an element string with '{a}' for the attributes."""
        cid = self.clip(tpl.format(a=''))
        out = tpl.format(a=f'fill="{shade}"')
        base_a = f'fill="{base}"'
        out += (f'<g clip-path="url(#{cid})"><g transform="translate({f(dx)},{f(dy)})">'
                f'{tpl.format(a=base_a)}</g>{inner}')
        if hi:
            out += hi
        out += '</g>'
        out += tpl.format(a=f'fill="none" stroke="{line}" stroke-width="{f(w)}" stroke-linejoin="round"')
        return out


def two_tone(lo, hi, dx, dy):
    """A marking that also gets the cel step: the shade copy, then the light copy shifted up-left on top
    (only used inside a clip, so the shift never leaks)."""
    return lo + f'<g transform="translate({f(dx)},{f(dy)})">{hi}</g>'


# ======================================================================= COCO
NECK = (172, 184)                  # head tilt pivot
SH_N = (204, 210)                  # near (right) shoulder, in front of the chest
SH_F = (138, 212)                  # far shoulder
FACE = ('M110,136 C106,100 134,70 174,68 C206,66 230,84 242,104 C250,116 264,122 272,132 C277,140 270,150 260,152 '
        'C250,166 232,176 214,180 C200,190 182,194 168,192 Q158,199 150,191 Q139,193 135,183 '
        'Q122,181 117,168 C112,158 110,148 110,136 Z')
MUZZLE = ('M136,204 L140,176 C156,172 176,168 192,158 C208,146 232,140 254,141 C266,141 274,140 284,138 L284,204 Z')
EYE_N = (198, 134, 12.5, 15)
EYE_F = (237, 128, 8.8, 13)
NOSE = (266, 138)
MOUTH_D = (9, 7)                   # mouth shapes are drawn around (237,152) and moved by this

TORSO = ('M140,204 C152,188 204,186 218,204 C234,226 236,264 220,282 C204,294 160,294 144,282 '
         'C128,266 126,224 140,204 Z')
BIB = 'M172,190 C196,188 214,202 214,220 C214,244 202,266 186,276 C168,266 160,240 162,216 C162,202 166,194 172,190 Z'
TAIL = ('M152,256 C126,258 100,246 88,222 C80,204 84,180 78,160 C74,144 64,128 50,120 C40,116 30,120 26,130 '
        'C14,156 12,192 20,222 C28,258 62,288 106,290 C126,292 144,286 154,278 Z')
TAIL_TIP = 'M0,186 Q16,170 28,180 Q38,164 52,174 Q62,158 74,166 Q80,154 92,156 L92,90 L0,90 Z'


def arm_shape(L):
    """A soft sausage: round shoulder end, slightly narrower wrist."""
    return (f'M-11.5,0 C-11.5,-8 -6,-12.5 0,-12.5 C6,-12.5 11.5,-8 11.5,0 C11.5,{f(L * 0.45)} 10.5,{f(L - 10)} 9,{f(L - 4)} '
            f'L-9,{f(L - 4)} C-10.5,{f(L - 10)} -11.5,{f(L * 0.45)} -11.5,0 Z')


def arm(doc, sh, ang, L, open_paw=False):
    """Stubby arm from shoulder sh; ang 0 = hanging down, > 0 swings the paw to the viewer's LEFT, < 0 to the RIGHT.
    L = shoulder-to-paw-centre length. Rust fur with a dark-brown sock paw."""
    tf = f'translate({f(sh[0])},{f(sh[1])}) rotate({f(ang)})'
    o = doc.shaded(f'<path d="{arm_shape(L)}" transform="{tf}" {{a}}/>', K['fur'], K['furSh'], K['furLine'],
                   dx=-5, dy=-4)
    o += f'<g transform="{tf}">'
    paw = f'<ellipse cx="0" cy="{f(L)}" rx="{12.5 if open_paw else 11.8}" ry="{11.5 if open_paw else 11.8}" {{a}}/>'
    hi = ell(-4, L - 5, 4, 2.4, 'fill="#FFFFFF" opacity=".22"')
    o += doc.shaded(paw, K['sock'], K['sockSh'], K['sockLine'], dx=-3, dy=-3, w=3.8, hi=hi)
    if open_paw:   # little toe lines
        o += path(f'M-5,{f(L + 5)} L-5.5,{f(L + 9.5)} M0,{f(L + 6)} L0,{f(L + 10.5)} M5,{f(L + 5)} L5.5,{f(L + 9.5)}',
                  st(K['toe'], 2.4))
    else:
        o += path(f'M-4,{f(L + 6)} Q0,{f(L + 9)} 4,{f(L + 6)}', st(K['toe'], 2.4))
    return o + '</g>'


def arm_pt(sh, ang, L, d=1.0):
    x, y = rot(0, L + d, ang)
    return sh[0] + x, sh[1] + y


def eye(cx, cy, rx, ry, mode='open', look=(-2, 2)):
    o = ''
    if mode == 'open':
        o += ell(cx, cy, rx, ry, f'fill="{K["eye"]}"')
        o += ell(cx + look[0] * 0.3 - rx * 0.12, cy - ry * 0.34 + look[1] * 0.2, rx * 0.44, ry * 0.35, 'fill="#FFFFFF"')
        o += circ(cx + rx * 0.38 + look[0] * 0.2, cy + ry * 0.4, rx * 0.18, 'fill="#FFFFFF" opacity=".9"')
    elif mode == 'wide':   # "hmm?" - a little rounder, smaller catch-light
        o += ell(cx, cy, rx * 1.05, ry * 1.05, f'fill="{K["eye"]}"')
        o += ell(cx - rx * 0.2, cy - ry * 0.36, rx * 0.4, ry * 0.3, 'fill="#FFFFFF"')
        o += circ(cx + rx * 0.4, cy + ry * 0.42, rx * 0.15, 'fill="#FFFFFF" opacity=".9"')
    elif mode == 'closed':  # blink: soft downward arc (lashes line)
        o += path(f'M{f(cx - rx)},{f(cy + 1)} Q{f(cx)},{f(cy + ry * 0.75)} {f(cx + rx)},{f(cy + 1)}',
                  st(K['eye'], 4.4))
    elif mode == 'happy':   # ^^
        o += path(f'M{f(cx - rx)},{f(cy + 4)} Q{f(cx)},{f(cy - ry * 0.95)} {f(cx + rx)},{f(cy + 4)}',
                  st(K['eye'], 4.8))
    return o


def mouth(mode):
    lc = K['mouth']
    o = ''
    if mode == 'smile':
        o = path('M228,150 Q235,157 243,151', st(lc, 3.6))
    elif mode == 'talk':
        o = (path('M227,150 C229,163 241,164 245,150 C239,152 233,152 227,150 Z', fl(lc, lc, 2.6)) +
             path('M231,158 C234,162 240,162 242,157 C238,155 234,155 231,158 Z', f'fill="{K["tongue"]}"'))
    elif mode == 'big':
        o = (path('M224,148 C226,168 246,170 249,147 C240,151 232,151 224,148 Z', fl(lc, lc, 2.6)) +
             path('M229,161 C233,167 243,167 246,159 C240,156 234,156 229,161 Z', f'fill="{K["tongue"]}"'))
    elif mode == 'o':
        o = ell(237, 155, 4.6, 5.6, fl(lc, lc, 2.4))
    elif mode == 'hmm':
        o = path('M229,153 Q236,150 243,154', st(lc, 3.4))
    # the little fox "w" line from the nose down to the mouth
    o = path('M248,142 L246,149', st(lc, 2.6)) + o
    return f'<g transform="translate({MOUTH_D[0]},{MOUTH_D[1]})">{o}</g>'


def ear(doc, d, tip_cut, inner):
    """A pointed fox ear: rust, cream inner, dark-brown tip (clipped), outline."""
    cid = doc.clip(f'<path d="{d}"/>')
    o = path(d, f'fill="{K["furSh"]}"')
    o += f'<g clip-path="url(#{cid})"><g transform="translate(-4,-3)">{path(d, 'fill="' + K['fur'] + '"')}</g>'
    o += path(inner, f'fill="{K["earIn"]}"')
    o += path(tip_cut, f'fill="{K["sock"]}"') + '</g>'
    o += path(d, st(K['furLine'], LW))
    return o


def beanie(doc):
    """Sage knitted beanie: dome with knit V stitches, ribbed brim, cream pom-pom."""
    o = ''
    dome = 'M106,112 C102,74 134,46 178,46 C220,46 250,70 254,102 Z'
    knit = ''
    for row, y in enumerate((66, 82)):
        for x in range(122 + (row % 2) * 9, 250, 18):
            knit += f'M{x - 5},{y - 4} L{x},{y + 2} L{x + 5},{y - 4} '
    inner = path(knit, st(K['hatSh'], 2.2) + ' opacity=".55"')
    hi = ell(146, 62, 20, 9, 'fill="#FFFFFF" opacity=".25" transform="rotate(-28 146 62)"')
    o += doc.shaded(f'<path d="{dome}" {{a}}/>', K['hat'], K['hatSh'], K['hatLine'], dx=-8, dy=-8, hi=hi, inner=inner)
    brim = ('M103,110 C146,91 212,89 256,99 C260,106 259,113 254,117 C210,107 150,109 108,125 '
            'C102,121 101,115 103,110 Z')
    ribs = ''.join(f'M{x},86 L{x + 3},130 ' for x in range(110, 260, 8))
    inner = path(ribs, st(K['hatSh'], 2.4) + ' opacity=".6"')
    o += doc.shaded(f'<path d="{brim}" {{a}}/>', K['hat'], K['hatSh'], K['hatLine'], dx=-4, dy=-5, inner=inner)
    return o


def pompom(doc, cx, cy, r):
    n = 11
    d = []
    for i in range(n):
        a0 = math.radians(i * 360 / n)
        a1 = math.radians((i + 0.5) * 360 / n)
        a2 = math.radians((i + 1) * 360 / n)
        p0 = (cx + r * math.cos(a0), cy + r * math.sin(a0))
        pc = (cx + r * 1.22 * math.cos(a1), cy + r * 1.22 * math.sin(a1))
        p2 = (cx + r * math.cos(a2), cy + r * math.sin(a2))
        if i == 0:
            d.append(f'M{f(p0[0])},{f(p0[1])}')
        d.append(f'Q{f(pc[0])},{f(pc[1])} {f(p2[0])},{f(p2[1])}')
    d = ' '.join(d) + ' Z'
    hi = ell(cx - r * 0.35, cy - r * 0.35, r * 0.38, r * 0.24, 'fill="#FFFFFF" opacity=".7"')
    return doc.shaded(f'<path d="{d}" {{a}}/>', K['cream'], K['creamSh'], K['hatLine'], dx=-4, dy=-4, w=3.8, hi=hi)


def head(doc, eyes='open', mo='smile', brows=None, look=(-2, 2)):
    o = ''
    # the face (rust, cel shaded) with the cream muzzle / lower cheeks clipped inside
    hi = ell(150, 112, 22, 9, 'fill="#FFFFFF" opacity=".3" transform="rotate(-24 150 112)"')
    inner = two_tone(path(MUZZLE, f'fill="{K["creamSh"]}"'), path(MUZZLE, f'fill="{K["cream"]}"'), -6, -6)
    inner += path('M120,160 Q132,150 144,158', st(K['furSh'], 2.6) + ' opacity=".6"')   # fluff hint on the cheek
    o += doc.shaded(f'<path d="{FACE}" {{a}}/>', K['fur'], K['furSh'], K['furLine'], dx=-8, dy=-8, hi=hi, inner=inner)
    # beanie over the crown, pom-pom on top, ears poking out through it
    o += beanie(doc)
    o += pompom(doc, 180, 34, 13)
    o += ear(doc, 'M154,52 C142,40 128,28 112,22 C106,42 110,64 124,80 Z',
             'M98,10 L134,10 L132,30 C124,32 116,36 106,42 Z',
             'M144,54 C134,46 124,38 116,34 C114,48 118,62 126,72 Z')
    o += ear(doc, 'M194,58 C206,40 222,24 240,16 C246,36 244,58 234,78 Z',
             'M222,0 L262,0 L262,40 C254,38 244,38 234,34 C230,30 226,26 222,22 Z',
             'M204,58 C214,46 226,36 236,30 C240,46 238,60 232,70 Z')
    # little knit rims where the ears come through
    o += path('M120,76 Q136,70 152,56', st(K['hatLine'], 3.4))
    o += path('M196,60 Q214,70 233,76', st(K['hatLine'], 3.4))
    # cheeks
    o += ell(205, 158, 10.5, 6.5, f'fill="{K["cheek"]}" opacity=".9"')
    o += ell(254, 152, 5.6, 4.2, f'fill="{K["cheek"]}" opacity=".8"')
    # eyes + brows
    o += eye(*EYE_N, mode=eyes, look=look)
    o += eye(*EYE_F, mode=eyes, look=(look[0] * 0.8, look[1] * 0.8))
    if brows:
        for (cx, cy, rx, ry), lift in zip((EYE_N, EYE_F), brows):
            y = cy - ry - 4 - lift
            w = rx * 0.85
            o += path(f'M{f(cx - w)},{f(y + 3)} Q{f(cx)},{f(y - 3)} {f(cx + w)},{f(y + 2)}', st(K['brow'], 3.6))
    # nose with highlight
    nx, ny = NOSE
    o += ell(nx, ny, 8.6, 6.8, f'fill="{K["nose"]}"')
    o += ell(nx - 2.6, ny - 2.4, 2.8, 1.8, 'fill="#FFFFFF" opacity=".8"')
    o += mouth(mo)
    return o


def tail(doc):
    tip = two_tone(path(TAIL_TIP, f'fill="{K["creamSh"]}"'), path(TAIL_TIP, f'fill="{K["cream"]}"'), -5, -5)
    tip += path('M40,214 Q52,222 60,238 M54,198 Q64,206 70,218', st(K['furSh'], 2.8) + ' opacity=".7"')
    hi = ell(44, 196, 9, 22, 'fill="#FFFFFF" opacity=".22" transform="rotate(-10 44 196)"')
    o = doc.shaded(f'<path d="{TAIL}" {{a}}/>', K['fur'], K['furSh'], K['furLine'], dx=-7, dy=-6, hi=hi, inner=tip)
    return o


def body(doc):
    """Tail, torso with the cream bib, sock feet (identical in every frame)."""
    o = tail(doc)
    bib = two_tone(path(BIB, f'fill="{K["creamSh"]}"'), path(BIB, f'fill="{K["cream"]}"'), -5, -5)
    hi = ell(158, 218, 8, 14, 'fill="#FFFFFF" opacity=".2" transform="rotate(14 158 218)"')
    o += doc.shaded(f'<path d="{TORSO}" {{a}}/>', K['fur'], K['furSh'], K['furLine'], dx=-8, dy=-6, hi=hi, inner=bib)
    o += path('M150,272 Q162,282 176,282', st(K['furSh'], 2.6) + ' opacity=".6"')
    for (x, y) in ((130, 284), (192, 285)):
        hi = ell(x - 6, y - 3, 6, 2.2, 'fill="#FFFFFF" opacity=".2"')
        o += doc.shaded(ell(x, y, 20, 8.5, '{a}'), K['sock'], K['sockSh'], K['sockLine'], -3, -3, 3.8, hi)
        o += path(f'M{x + 6},{y + 2} L{x + 7},{y + 7} M{x + 12},{y + 1} L{x + 13},{y + 6}', st(K['toe'], 2.2))
    return o


# pose: near (ang, L, open), far (ang, L, open, in_front), eyes, mouth, brows, tilt, look, Glim angle (deg, canvas)
POSES = {
    'idle':  ((-22, 40, False), (16, 38, False, False), 'open', 'smile', None, 0, (-2, 2), -62),
    'blink': ((-22, 40, False), (16, 38, False, False), 'closed', 'smile', None, 0, (-2, 2), -62),
    'talk':  ((-32, 40, False), (18, 38, False, False), 'open', 'talk', None, 0, (-2, 2), -58),
    'happy': ((-50, 41, False), (30, 38, False, False), 'open', 'big', None, 0, (-2, 2), -48),
    'cheer': ((-142, 50, True), (144, 50, True, True), 'happy', 'big', None, 0, (0, 0), -35),
    'think': ((-152, 33, False), (16, 38, False, False), 'open', 'hmm', (3, 0), 7, (3, -3), 20),
    'oops':  ((-62, 42, True), (34, 38, False, False), 'wide', 'o', (7, 1), -6, (-2, 1), -55),
    'wave':  ((-122, 52, True), (16, 38, False, False), 'open', 'big', None, 0, (-2, 2), -28),
    'paint': ((-102, 46, False), (16, 38, False, False), 'open', 'smile', None, 0, (-2, 2), -24),
    'point': ((-128, 47, False), (16, 38, False, False), 'open', 'smile', None, 0, (-2, 2), -42),
}


def lantern(doc, x, y):
    """A small camp lantern hanging from (x, y) (the paw): wire handle, wooden cap + base, warm glass."""
    o = ell(x, y + 34, 26, 26, f'fill="{K["lampGlow"]}" opacity=".28"')
    o += path(f'M{x - 9},{y + 18} Q{x},{y - 6} {x + 9},{y + 18}', st(K['lampLine'], 3))
    o += rect(x - 12, y + 18, 24, 7, 3, fl(K['lampFrame'], K['lampLine'], 3))
    o += rect(x - 10, y + 25, 20, 22, 6, fl(K['lampGlass'], K['lampLine'], 3))
    o += ell(x, y + 37, 4.5, 6.5, 'fill="#FFB347"') + ell(x, y + 36, 2.2, 3.6, 'fill="#FFF6DC"')
    o += path(f'M{x - 5},{y + 29} L{x - 5},{y + 41}', st('#FFFFFF', 2) + ' opacity=".7"')
    o += rect(x - 12, y + 46, 24, 7, 3, fl(K['lampFrame'], K['lampLine'], 3))
    return o


def coco(doc, pose, full=False):
    near, far, eyes, mo, brows, tilt, look, _ = POSES[pose]
    o = ''
    if full:
        far = (-84, 34, False, True)
    far_arm = arm(doc, SH_F, far[0], far[1], far[2])
    if not far[3]:
        o += far_arm          # behind the body
    o += body(doc)
    hd = head(doc, eyes, mo, brows, look)
    if tilt:
        hd = f'<g transform="rotate({f(tilt)} {f(NECK[0])} {f(NECK[1])})">{hd}</g>'
    o += hd
    if full:   # title: a lantern hangs from the far paw, in front of the chest
        gx, gy = arm_pt(SH_F, far[0], far[1], 4)
        o += lantern(doc, gx, gy)
    if far[3]:
        o += far_arm
    o += arm(doc, SH_N, near[0], near[1], near[2])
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


def write_coco():
    for k in POSES:
        d = Doc('k')
        b = coco(d, k)
        write(f'characters/coco_{k}.svg', svg(300, 300, b, ''.join(d.defs)))
    d = Doc('k')
    write('characters/coco_full_wave.svg', svg(300, 300, coco(d, 'wave', full=True), ''.join(d.defs)))
    tbl = hand_table()
    js = {'_about': "Coco's right (near) paw grip point per frame, [x, y] in the 0 0 300 300 viewBox (feet anchor "
                    "150,292): where Glim the firefly hovers / is guided from. '_angle' = suggested direction in "
                    "degrees, canvas convention (0 = pointing right, -90 = up), from the grip outwards. full_wave "
                    "holds a lantern in the other paw (in the SVG); its entry is the waving paw."}
    for k, (pt, _) in tbl.items():
        js[k] = pt
    js['_angle'] = {k: a for k, (_, a) in tbl.items()}
    os.makedirs(os.path.dirname(HAND_JSON), exist_ok=True)
    with open(HAND_JSON, 'w') as fh:
        fh.write(json.dumps(js, indent=1) + '\n')
    return tbl


# ======================================================================= SQUIRREL
SQ = {'fur': '#9C7458', 'sh': '#7C5840', 'line': '#4E3424', 'hi': '#BC9676', 'belly': '#F5E6CF', 'bellySh': '#E0CBAE',
      'ear': '#F2C2B4', 'eye': '#2E2230', 'nose': '#4A2E2A'}


def squirrel(jump=False):
    d = Doc('s')
    o = ''
    lc = SQ['line']
    if not jump:
        # big curly tail behind, rising from the back and curling forward at the top
        tl = ('M44,76 C22,78 8,62 10,42 C12,20 30,6 50,8 C66,10 74,22 70,34 C66,44 54,46 48,38 '
              'C44,32 48,26 54,28 C50,20 38,20 32,28 C24,40 30,58 50,62 Z')
        tf = ''
        bodyd = 'M44,74 C40,56 52,44 68,44 C84,44 92,58 90,72 C88,84 76,90 64,90 C52,90 46,84 44,74 Z'
        bellyd = 'M66,56 C78,54 86,64 84,76 C82,86 72,88 66,84 C60,76 60,62 66,56 Z'
        hx, hy = 88, 42
        feet = [(54, 90, 0), (78, 91, 0)]
        armp = 'M84,64 Q92,70 90,76'
    else:
        # mid-leap: body stretched long and low, tail streaming back and up, paws reaching forward
        tl = ('M40,58 C22,62 6,54 4,38 C2,22 14,10 30,10 C44,10 50,20 46,30 C42,38 32,38 30,32 '
              'C28,26 34,22 38,26 C36,18 24,18 18,26 C12,36 20,50 40,48 Z')
        tf = ''
        bodyd = 'M34,58 C36,44 54,38 72,40 C88,42 98,50 96,60 C94,70 80,72 64,70 C50,70 34,70 34,58 Z'
        bellyd = 'M58,62 C70,58 86,58 92,62 C88,70 74,72 60,70 Z'
        hx, hy = 98, 44
        feet = [(30, 70, 34), (100, 66, -40)]
        armp = 'M90,60 Q102,62 108,58'
    hi = ell(26, 22, 8, 5, f'fill="#FFFFFF" opacity=".22" transform="rotate(-30 26 22)"')
    inner = path('M20,44 Q26,54 38,58 M18,30 Q20,24 26,20', st(SQ['hi'], 3) + ' opacity=".8"')
    o += d.shaded(f'<path d="{tl}" {tf}{{a}}/>', SQ['fur'], SQ['sh'], lc, -4, -4, 3.4, hi, inner)
    # back foot behind
    for (x, y, a) in feet[:1]:
        o += ell(x, y, 9, 4.5, fl(SQ['sh'], lc, 3) + f' transform="rotate({a} {x} {y})"')
    # body + cream belly
    inner = two_tone(path(bellyd, f'fill="{SQ["bellySh"]}"'), path(bellyd, f'fill="{SQ["belly"]}"'), -3, -3)
    o += d.shaded(f'<path d="{bodyd}" {{a}}/>', SQ['fur'], SQ['sh'], lc, -5, -5, 3.4, None, inner)
    for (x, y, a) in feet[1:]:
        o += ell(x, y, 9, 4.5, fl(SQ['fur'], lc, 3) + f' transform="rotate({a} {x} {y})"')
    # head: round, a pointed tufted ear, big eye, pink cheek, tiny nose
    o += path(f'M{hx - 10},{hy - 10} C{hx - 12},{hy - 22} {hx - 6},{hy - 30} {hx - 2},{hy - 32} '
              f'C{hx + 2},{hy - 24} {hx + 4},{hy - 18} {hx + 2},{hy - 10} Z', fl(SQ['fur'], lc, 3))
    o += path(f'M{hx - 7},{hy - 12} C{hx - 8},{hy - 20} {hx - 5},{hy - 24} {hx - 3},{hy - 26} '
              f'C{hx - 1},{hy - 20} {hx},{hy - 16} {hx - 1},{hy - 12} Z', f'fill="{SQ["ear"]}"')
    hd = (f'<path d="M{hx - 16},{hy + 2} C{hx - 16},{hy - 12} {hx - 4},{hy - 18} {hx + 6},{hy - 16} '
          f'C{hx + 16},{hy - 14} {hx + 22},{hy - 4} {hx + 22},{hy + 4} C{hx + 22},{hy + 12} {hx + 12},{hy + 16} {hx + 2},{hy + 16} '
          f'C{hx - 8},{hy + 16} {hx - 16},{hy + 12} {hx - 16},{hy + 2} Z" {{a}}/>')
    mz = f'M{hx + 2},{hy + 18} C{hx + 4},{hy + 6} {hx + 14},{hy + 2} {hx + 26},{hy + 4} L{hx + 26},{hy + 20} Z'
    inner = path(mz, f'fill="{SQ["belly"]}"')
    hi = ell(hx - 7, hy - 9, 6, 3, 'fill="#FFFFFF" opacity=".3" transform="rotate(-20 0 0)"')
    o += d.shaded(hd, SQ['fur'], SQ['sh'], lc, -4, -4, 3.4, None, inner)
    o += path(f'M{hx + 4},{hy - 20} C{hx + 6},{hy - 30} {hx + 12},{hy - 36} {hx + 16},{hy - 36} '
              f'C{hx + 18},{hy - 28} {hx + 16},{hy - 20} {hx + 12},{hy - 14} Z', fl(SQ['fur'], lc, 3))
    o += path(f'M{hx + 8},{hy - 19} C{hx + 9},{hy - 25} {hx + 12},{hy - 29} {hx + 14},{hy - 30} '
              f'C{hx + 15},{hy - 25} {hx + 14},{hy - 21} {hx + 12},{hy - 17} Z', f'fill="{SQ["ear"]}"')
    ex, ey = hx + 7, hy - 1
    o += ell(ex, ey, 4.8, 5.8, f'fill="{SQ["eye"]}"') + circ(ex - 1.2, ey - 2.2, 1.9, 'fill="#FFFFFF"')
    o += ell(hx + 6, hy + 9, 4, 2.6, 'fill="#F4A9A0" opacity=".9"')
    o += ell(hx + 22, hy + 4, 2.8, 2.3, f'fill="{SQ["nose"]}"')
    o += path(f'M{hx + 14},{hy + 10} Q{hx + 17},{hy + 13} {hx + 20},{hy + 10}', st(lc, 1.8))
    # little front paw
    o += path(armp, st(lc, 7)) + path(armp, st(SQ['fur'], 3.6))
    if jump:   # motion lines behind
        o += path('M2,72 L14,72 M6,82 L22,80 M14,90 L28,86', st('#FFFFFF', 2.6) + ' opacity=".8"')
    return svg(120, 100, o, ''.join(d.defs))


# ======================================================================= OWL
OW = {'fill': '#A88B6A', 'sh': '#87694C', 'line': '#55402C', 'hi': '#C4A886', 'wing': '#937554', 'face': '#F5E8D4',
      'faceSh': '#E2CFB4', 'eye': '#F0A93C', 'eyeLine': '#B9741E', 'pupil': '#2E2230', 'beak': '#E8A23E',
      'beakLine': '#9A6418', 'feet': '#E8A23E', 'spot': '#7A5E42'}


def owl_wing(d, sx, sy, ang, sc, base, shade):
    """A rounded wing from the shoulder (sx,sy); ang 0 = pointing back-left (horizontal), negative = raised."""
    tf = f'translate({f(sx)},{f(sy)}) rotate({f(ang)}) scale({f(sc)})'
    w = ('M6,-8 C-14,-20 -44,-22 -62,-10 C-56,-6 -58,-2 -54,2 C-58,6 -56,10 -50,12 C-52,18 -48,22 -40,22 '
         'C-24,26 -4,20 8,8 C12,2 12,-4 6,-8 Z')
    inner = (f'<path d="M-50,-2 C-38,-4 -24,-4 -10,0 M-42,14 C-30,12 -18,10 -6,8" transform="{tf}" '
             f'{st(OW["sh"], 2.6)} opacity=".8"/>')
    hi = f'<path d="M0,-8 C-16,-16 -36,-18 -52,-12" transform="{tf}" {st(OW["hi"], 3.4)} opacity=".8"/>'
    return d.shaded(f'<path d="{w}" transform="{tf}" {{a}}/>', base, shade, OW['line'], 3, -3, 3.2, hi, inner)


def owl(happy=False):
    d = Doc('o')
    o = ''
    raise_ = -26 if happy else -6
    # far wing behind (upper left)
    o += owl_wing(d, 66, 50, raise_ - 14, 0.85, OW['wing'], OW['sh'])
    # little talons
    for x in (74, 90):
        o += path(f'M{x},96 L{x - 2},104 M{x},96 L{x + 3},104 M{x},96 L{x + 7},102', st(OW['beakLine'], 4.4))
        o += path(f'M{x},96 L{x - 2},104 M{x},96 L{x + 3},104 M{x},96 L{x + 7},102', st(OW['feet'], 2.2))
    # round body
    bd = '<path d="M40,62 C40,34 62,20 86,20 C112,20 128,38 128,62 C128,86 110,100 84,100 C58,100 40,88 40,62 Z" {a}/>'
    spots = ''.join(path(f'M{x - 4},{y} Q{x},{y + 4} {x + 4},{y}', st(OW['spot'], 2.4)) for (x, y) in
                    ((70, 80), (82, 86), (94, 82), (76, 92), (90, 93), (102, 74)))
    belly = two_tone(ell(88, 80, 22, 18, f'fill="{OW["faceSh"]}" opacity=".7"'),
                     ell(88, 80, 22, 18, f'fill="{OW["face"]}" opacity=".55"'), -3, -3)
    hi = ell(58, 40, 13, 6, 'fill="#FFFFFF" opacity=".3" transform="rotate(-34 58 40)"')
    o += d.shaded(bd, OW['fill'], OW['sh'], OW['line'], -6, -6, 3.6, hi, belly + spots)
    # ear tufts
    o += path('M70,28 C66,18 64,10 66,4 C74,8 80,16 82,24 Z', fl(OW['fill'], OW['line'], 3.2))
    o += path('M104,24 C108,14 114,8 120,6 C120,14 118,22 114,30 Z', fl(OW['fill'], OW['line'], 3.2))
    # cream face disc (two lobes, turned a little to the right)
    fd = ('<path d="M70,46 C68,32 80,26 92,32 C98,26 114,26 120,36 C126,46 122,60 112,66 C104,70 96,68 92,64 '
          'C86,70 74,70 70,62 C66,56 68,50 70,46 Z" {a}/>')
    o += d.shaded(fd, OW['face'], OW['faceSh'], OW['line'], -3, -3, 2.8)
    # eyes
    for (cx, cy, r) in ((84, 47, 9.5), (108, 45, 8.5)):
        if happy:
            o += path(f'M{f(cx - r)},{f(cy + 3)} Q{f(cx)},{f(cy - r)} {f(cx + r)},{f(cy + 3)}', st(OW['pupil'], 3.8))
        else:
            o += circ(cx, cy, r, fl(OW['eye'], OW['eyeLine'], 2.4))
            o += circ(cx + 1.4, cy + 1, r * 0.55, f'fill="{OW["pupil"]}"')
            o += circ(cx - 0.6, cy - 1.6, r * 0.24, 'fill="#FFFFFF"')
            # sleepy lids
            o += path(f'M{f(cx - r)},{f(cy - 2)} Q{f(cx)},{f(cy - r - 2)} {f(cx + r)},{f(cy - 2)} '
                      f'Q{f(cx)},{f(cy - r * 0.55)} {f(cx - r)},{f(cy - 2)} Z', fl(OW['faceSh'], OW['eyeLine'], 1.8))
    # beak + cheeks
    o += path('M95,52 C99,52 102,56 98,64 C94,60 92,56 95,52 Z', fl(OW['beak'], OW['beakLine'], 2.2))
    o += ell(76, 60, 4.5, 3, 'fill="#F4A9A0" opacity=".85"') + ell(116, 58, 3.6, 2.6, 'fill="#F4A9A0" opacity=".8"')
    # near wing in front
    o += owl_wing(d, 62, 66, raise_, 0.95, OW['fill'], OW['sh'])
    if happy:
        o += path('M18,18 L24,26 M8,36 L18,38 M138,10 L132,18 M150,24 L140,28', st(OW['line'], 2.6) + ' opacity=".55"')
    return svg(160, 120, o, ''.join(d.defs))


# ======================================================================= ICON
def sparkle4(cx, cy, r, col, a=''):
    k = r * 0.28
    return path(f'M{f(cx)},{f(cy - r)} Q{f(cx + k)},{f(cy - k)} {f(cx + r)},{f(cy)} Q{f(cx + k)},{f(cy + k)} {f(cx)},{f(cy + r)} '
                f'Q{f(cx - k)},{f(cy + k)} {f(cx - r)},{f(cy)} Q{f(cx - k)},{f(cy - k)} {f(cx)},{f(cy - r)} Z', f'fill="{col}" {a}')


def glim(cx, cy, s=1.0):
    """Glim the firefly, small, glowing tail-light at (cx, cy), body up-left of it."""
    o = circ(cx, cy, 26 * s, 'fill="rgb(220,255,140)" opacity=".28"') + circ(cx, cy, 15 * s, 'fill="rgb(230,255,170)" opacity=".5"')
    o += f'<g transform="translate({f(cx)},{f(cy)}) scale({f(s)}) rotate(-30)">'
    o += ell(-6, -22, 9, 5, 'fill="#FFFFFF" opacity=".75" stroke="#B8C6D0" stroke-width="1.6" transform="rotate(-30 -6 -22)"')
    o += ell(4, -22, 9, 5, 'fill="#FFFFFF" opacity=".75" stroke="#B8C6D0" stroke-width="1.6" transform="rotate(30 4 -22)"')
    o += ell(0, 0, 9, 11, fl('#F3F0A0', '#B8A848', 2.6))
    o += circ(0, -16, 9, fl('#4A3550', '#2E1F36', 2.4))
    o += circ(3, -17, 3.4, 'fill="#FFFFFF"') + circ(3.8, -16.6, 1.8, 'fill="#2E2230"')
    o += path('M-3,-24 Q-8,-34 -12,-34 M3,-24 Q6,-34 10,-35', st('#4A3550', 1.8))
    return o + '</g>'


def icon():
    d = Doc('i')
    g = d.uid('s')
    d.defs.append(f'<linearGradient id="{g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B190C6"/>'
                  f'<stop offset=".45" stop-color="#F3A27E"/><stop offset=".8" stop-color="#FFE0AE"/></linearGradient>')
    o = rect(0, 0, 512, 512, 0, f'fill="url(#{g})"')
    # low sun + early stars
    o += circ(118, 250, 70, 'fill="#FFE9B8" opacity=".45"') + circ(118, 250, 46, 'fill="#FFF1C9"')
    for (x, y, r) in ((60, 60, 6), (176, 42, 4.6), (250, 84, 5), (30, 140, 4)):
        o += sparkle4(x, y, r, '#FFF6DC', 'opacity=".85"')
    # mountain ridges: far violet with a snowy peak, nearer blue-violet, mist band
    o += path('M0,300 L0,236 L70,170 L118,206 L196,112 L262,190 L300,160 L380,236 L512,180 L512,300 Z', 'fill="#8C7FB8"')
    o += path('M196,112 L226,148 L214,146 L204,158 L192,144 L178,150 L170,142 Z', 'fill="#F4F0FA"')
    o += path('M0,320 L0,270 L60,236 L130,268 L210,220 L300,262 L400,226 L512,262 L512,320 Z', 'fill="#6E6AA6"')
    o += rect(0, 268, 512, 22, 0, 'fill="#FFFFFF" opacity=".18"')
    # pines along the edge
    for (x, s) in ((20, 1.0), (52, 1.3), (86, 0.9), (452, 1.2), (486, 0.95)):
        o += path(f'M{x},{f(332 - 70 * s)} L{f(x + 20 * s)},332 L{f(x - 20 * s)},332 Z', 'fill="#3F6A5C"')
    # meadow
    o += path('M0,512 L0,328 C120,312 260,318 512,326 L512,512 Z', 'fill="#A9CF8A"')
    o += path('M0,360 C140,346 300,350 512,358 L512,512 L0,512 Z', 'fill="#9CC47D"')
    for (x, y) in ((40, 470), (210, 486), (300, 456), (470, 482), (120, 420)):
        o += circ(x, y, 4, 'fill="#F7F1DA"') + circ(x + 8, y + 4, 3, 'fill="#F7F1DA"')
    # star map banner on two poles (right side)
    bx, by, bw, bh = 266, 120, 226, 180
    for px in (bx - 8, bx + bw + 8):
        o += rect(px - 6, by - 30, 12, 380 - by + 30 + 30, 5, fl('#B9824F', '#6E4526', 4))
    for px in (bx + 20, bx + bw - 20):
        o += path(f'M{px - 8},{by - 4} Q{px},{by - 30} {px + 8},{by - 4}', st('#D9C9A0', 4))
    o += rect(bx, by, bw, bh, 8, fl('#28305C', '#151A38', 4))
    for (x, y) in ((bx + 40, by + 36), (bx + 120, by + 120), (bx + 190, by + 60), (bx + 70, by + 150)):
        o += circ(x, y, 3, 'fill="#FFFFFF" opacity=".08"')
    o += rect(bx + 10, by + 10, bw - 20, bh - 20, 4, 'fill="none" stroke="#EDE3C8" stroke-width="3" stroke-dasharray="9 7" opacity=".9"')
    for yy in (by - 2, by + bh + 2):
        o += rect(bx - 14, yy - 7, bw + 28, 14, 7, fl('#B9824F', '#6E4526', 3.4))
        o += rect(bx - 8, yy - 5, bw + 16, 4, 2, 'fill="#D9A574" opacity=".8"')
        o += circ(bx - 16, yy, 9, fl('#8C5A30', '#6E4526', 3)) + circ(bx + bw + 16, yy, 9, fl('#8C5A30', '#6E4526', 3))
    # star dots forming a tent, half joined by star-thread
    cx = bx + bw / 2
    pts = [(cx - 76, by + 146), (cx, by + 38), (cx + 76, by + 146), (cx + 26, by + 146), (cx - 26, by + 146)]
    done = 3
    seg = ' '.join(f'{"M" if i == 0 else "L"}{f(x)},{f(y)}' for i, (x, y) in enumerate(pts[:done]))
    o += path(seg, st('rgba(255,232,160,0.35)', 16)) + path(seg, st('#FFF0BE', 8) + ' opacity=".7"') + path(seg, st('#FFF8E4', 4))
    for (x, y) in ((cx - 50, by + 84), (cx + 50, by + 84)):
        o += sparkle4(x, y, 7, '#FFF8E4')
    for i, (x, y) in enumerate(pts):
        if i < done:
            o += sparkle4(x, y, 13, '#FFF6DC')
        else:
            o += circ(x, y, 15, 'fill="#3A4372" stroke="#FFF6DC" stroke-width="4"')
            for k in range(5):
                a = math.radians(-90 + k * 72)
                o += circ(x + 21 * math.cos(a), y + 21 * math.sin(a), 2.6, 'fill="#FFF6DC"')
    # Coco (paint pose) in front, left, guiding Glim towards the next star
    sc = 1.22
    tx, ty = 128 - 150 * sc, 508 - 292 * sc
    o += ell(tx + 150 * sc, 502, 110, 12, 'fill="#4E5A3A" opacity=".22"')
    kd = Doc('ik')
    kb = coco(kd, 'paint')
    d.defs.extend(kd.defs)
    o += f'<g transform="translate({f(tx)},{f(ty)}) scale({sc})">{kb}</g>'
    hx, hy = hand_table()['paint'][0]
    gx, gy = tx + hx * sc, ty + hy * sc
    o += glim(gx + 40, gy - 14, 1.25)
    for (x, y, r) in ((gx + 72, gy - 40, 6), (gx + 84, gy - 8, 4.4), (gx + 60, gy - 58, 3.6)):
        o += sparkle4(x, y, r, '#FFF6C8')
    return svg(512, 512, o, ''.join(d.defs))


# ======================================================================= CONTACT SHEETS
SHEET_JS = r"""
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const [dir, out] = process.argv.slice(2);
const rd = f => fs.readFileSync(path.join(dir, f), 'utf8');
const frames = ['idle','blink','talk','happy','cheer','think','oops','wave','paint','point','full_wave'];
const hand = JSON.parse(fs.readFileSync(path.join(out, 'coco_hand.json'), 'utf8'));
const b64 = s => 'data:image/svg+xml;base64,' + Buffer.from(s).toString('base64');
const img = (svg, h, w) => `<img style="height:${h}px;width:${w || h}px;display:block" src="${b64(svg)}">`;
function glimOver(f, h) {   // a stand-in Glim glow at the grip point, offset along the angle
  if (f === 'full_wave') return '';
  const s = h / 300, [x, y] = hand[f], a = hand._angle[f] * Math.PI / 180, d = 22 * s;
  const gx = x * s + Math.cos(a) * d, gy = y * s + Math.sin(a) * d, r = 7 * s;
  return `<div style="position:absolute;left:${x*s-2}px;top:${y*s-2}px;width:4px;height:4px;background:#f0f"></div>` +
    `<div style="position:absolute;left:${gx-r}px;top:${gy-r}px;width:${2*r}px;height:${2*r}px;border-radius:50%;background:#F3F0A0;box-shadow:0 0 ${10*s}px ${5*s}px rgba(220,255,140,.7)"></div>`;
}
function cell(f, h, bg) {
  return `<div style="position:relative;display:inline-block;margin:4px;background:${bg};padding:6px;border-radius:8px;vertical-align:top">
    <div style="position:relative">${img(rd('characters/coco_' + f + '.svg'), h)}${glimOver(f, h)}</div>
    <div style="font:11px sans-serif;color:#555;text-align:center;background:#fff8">${f}</div></div>`;
}
const BGS = [['linear-gradient(#CFE8EE,#FFF1D9)', 'light'], ['#A9CF8A', 'grass'], ['#1D2550', 'winter']];
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  async function shot(html, file, w) {
    await p.setViewportSize({ width: w, height: 400 });
    await p.setContent(`<html><body style="margin:0;background:#fff">${html}</body></html>`);
    await p.screenshot({ path: path.join(out, file), fullPage: true });
  }
  let h1 = '';
  for (const [bg] of BGS) {
    h1 += `<div style="white-space:nowrap">` + frames.map(f => cell(f, 200, bg)).join('') +
      `<div style="display:inline-block;width:240px;height:190px;margin:4px;background:#28305C;border:10px solid #B9824F;vertical-align:top"></div></div>`;
  }
  await shot(h1, 'coco_sheet.png', 2700);
  let h3 = '';
  for (const fs3 of [frames.slice(0, 4), frames.slice(4, 8), frames.slice(8)]) {
    h3 += `<div style="white-space:nowrap">` + fs3.map((f, i) => cell(f, 600, BGS[i % 3][0])).join('') + `</div>`;
  }
  await shot(h3, 'coco_3x.png', 2600);
  const sq = rd('characters/squirrel.svg'), sj = rd('characters/squirrel_jump.svg'), ic = rd('icon.svg');
  const ow = rd('characters/owl.svg'), oh = rd('characters/owl_happy.svg');
  const box = (s, h, w, bg) => `<div style="display:inline-block;margin:6px;padding:6px;background:${bg};vertical-align:top">${img(s, h, w)}</div>`;
  let he = '<div>' + ['#B9824F', '#28305C', '#A9CF8A'].map(bg => box(sq, 47, 56, bg) + box(sj, 47, 56, bg) + box(sq, 200, 240, bg) + box(sj, 200, 240, bg)).join('') + '</div>';
  he += '<div>' + ['#CFE8EE', '#F3A27E', '#1D2550'].map(bg => box(ow, 90, 120, bg) + box(oh, 90, 120, bg) + box(ow, 240, 320, bg) + box(oh, 240, 320, bg)).join('') + '</div>';
  he += `<div><div style="display:inline-block;margin:6px">${img(ic, 512)}</div><div style="display:inline-block;margin:6px;vertical-align:top">${img(ic, 180)}<br>${img(ic, 60)}</div></div>`;
  await shot(he, 'coco_extras.png', 2200);
  await b.close(); console.log('sheets written to', out);
})();
"""


def sheets():
    out = os.path.dirname(HAND_JSON)
    with tempfile.TemporaryDirectory() as tmp:
        js = os.path.join(tmp, 'coco_sheets.js')
        with open(js, 'w') as fh:
            fh.write(SHEET_JS)
        env = dict(os.environ)
        env['NODE_PATH'] = env.get('NODE_PATH', '') + os.pathsep + '/opt/npm-tools/node_modules'
        subprocess.run(['node', js, OUT, out], check=True, env=env)


def main():
    tbl = write_coco()
    write('characters/owl.svg', owl(False))
    write('characters/owl_happy.svg', owl(True))
    write('characters/squirrel.svg', squirrel(False))
    write('characters/squirrel_jump.svg', squirrel(True))
    write('icon.svg', icon())
    for k, (pt, a) in tbl.items():
        print(f'{k:10s} hand={pt} angle={a}')
    if '--sheets' in sys.argv:
        sheets()


if __name__ == '__main__':
    main()
