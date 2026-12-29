#!/usr/bin/env python3
"""Character art generator for Coco's Oasis Dots (character artist A). 100 % original vector art.

Writes (relative to game/assets/default/):
  characters/coco_{idle,blink,talk,happy,cheer,think,oops,wave,paint,point}.svg
        0 0 300 300, FEET ANCHOR (150,292). Coco, a little puppy (cream fur, soft cocoa patches over the near eye and on
        the back, a long floppy cocoa ear, a round black-brown nose, big eyes with catch-lights, pink cheeks, a wide-brim
        straw sun hat with a dusty-teal band, a matching little collar), 3/4 view facing RIGHT (towards the tile wall),
        eyes on the child. Tail / body / feet are IDENTICAL in every frame; only the eyes, mouth, brows, arms and
        (think / oops) a small head tilt around the neck change. happy / cheer show a little pink tongue + wag marks.
        Zip the dragonfly is NOT drawn here: docs/art/coco_hand.json gives, per frame, the near (right) paw grip point
        where Zip hovers, plus a suggested direction. The arm rig (shoulders, angles, lengths) is the one Kiko used, so
        the grip table is unchanged and render.js's HAND constant stays valid.
  characters/coco_full_wave.svg   0 0 300 300, title pose: right paw waving high, a little clay water jug (teal wavy
        band) hanging from the other paw (the jug IS in the SVG).
  characters/jerboa.svg, jerboa_jump.svg   0 0 120 100, centre anchor (60,50), facing right
  characters/hoopoe.svg, hoopoe_happy.svg  0 0 160 120, centre anchor (80,60), facing right (crest folded / fanned)
  icon.svg                                  0 0 512 512, full bleed, opaque

Usage:
  python3 tools/art_coco.py            write the SVGs + docs/art/coco_hand.json
  python3 tools/art_coco.py --sheets   also render docs/art/coco_sheet.png, coco_3x.png, coco_extras.png and
                                       pebble_dots.png (SandArt dots / stream / Zip / droplets; needs node + playwright)
Style (docs/DESIGN.md sections 00 + 3): flat cartoon, ~4 px outline (at 256) in a darker tone (never black), one-step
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

K = {  # Coco palette (DESIGN.md section 00) — no answer colours anywhere on Coco
    'fur': '#FFF1DC', 'furSh': '#E8D2B0', 'furLine': '#6B4630', 'furHi': '#FFFFFF', 'muzzle': '#FFF9EE',
    'patch': '#8A5A3C', 'patchSh': '#6E4329', 'patchHi': '#A6754F',
    'bean': '#F2B3AA', 'toe': '#B08A68',
    'hat': '#D9B26A', 'hatSh': '#B58C46', 'hatLine': '#7E5A26', 'weave': '#C49A52', 'hatHi': '#F0D594',
    'band': '#5E9C96', 'bandSh': '#467A75', 'bandLine': '#305653',
    'nose': '#3A2A26', 'eye': '#2E2230', 'cheek': '#F4A9A0',
    'mouth': '#6B4630', 'tongue': '#F2928A', 'tongueSh': '#D9736C', 'brow': '#6E4329',
    'tag': '#E3C08C', 'tagLine': '#9C7440',
    'jug': '#C9774A', 'jugSh': '#A85E36', 'jugLine': '#6E3A1E', 'jugHi': '#E59C6E',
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
# a big round puppy head, a short soft muzzle on the right (the nose sits on its tip)
FACE = ('M118,140 C114,100 146,68 188,68 C222,68 244,86 250,102 C264,106 278,118 278,134 '
        'C278,150 266,162 248,166 C236,182 210,194 182,194 C150,194 122,174 118,140 Z')
MUZZLE = 'M232,146 C230,130 242,120 256,120 C270,120 280,130 279,142 C278,156 266,166 252,166 C240,166 233,158 232,146 Z'
PATCH = ('M182,114 C182,96 200,86 216,90 C232,94 238,112 234,128 C230,144 216,152 202,150 C188,148 182,132 182,114 Z')
EYE_N = (208, 124, 12.5, 15)
EYE_F = (243, 117, 8.6, 12.6)
NOSE = (266, 132)
EAR = ('M146,90 C120,88 98,112 96,144 C94,170 104,190 120,190 C136,190 144,174 144,156 '
       'C144,134 150,112 160,98 Z')
EAR_IN = 'M136,104 C120,110 110,130 110,152 C110,166 114,176 120,178'   # the soft inner fold line

TORSO = ('M140,204 C152,188 204,186 218,204 C234,226 236,264 220,282 C204,294 160,294 144,282 '
         'C128,266 126,224 140,204 Z')
BIB = 'M176,196 C198,194 214,208 214,226 C214,250 200,270 186,278 C168,268 160,244 162,222 C162,206 168,198 176,196 Z'
BACK_PATCH = 'M126,214 C138,206 156,208 162,222 C168,238 162,256 148,262 C136,266 126,256 124,240 Z'
TAIL = ('M150,262 C130,266 108,258 98,238 C90,222 92,202 100,190 C106,182 116,184 116,194 '
        'C116,204 110,214 114,228 C118,240 132,246 150,244 Z')
TAIL_TIP = 'M80,170 L130,170 L130,206 C122,204 112,200 104,206 L80,214 Z'


def arm_shape(L):
    """A soft sausage: round shoulder end, slightly narrower wrist."""
    return (f'M-11.5,0 C-11.5,-8 -6,-12.5 0,-12.5 C6,-12.5 11.5,-8 11.5,0 C11.5,{f(L * 0.45)} 10.5,{f(L - 10)} 9,{f(L - 4)} '
            f'L-9,{f(L - 4)} C-10.5,{f(L - 10)} -11.5,{f(L * 0.45)} -11.5,0 Z')


def arm(doc, sh, ang, L, open_paw=False):
    """Stubby arm from shoulder sh; ang 0 = hanging down, > 0 swings the paw to the viewer's LEFT, < 0 to the RIGHT.
    L = shoulder-to-paw-centre length. Cream fur, a round cream paw (pink toe beans when it is open)."""
    tf = f'translate({f(sh[0])},{f(sh[1])}) rotate({f(ang)})'
    o = doc.shaded(f'<path d="{arm_shape(L)}" transform="{tf}" {{a}}/>', K['fur'], K['furSh'], K['furLine'],
                   dx=-5, dy=-4)
    o += f'<g transform="{tf}">'
    paw = f'<ellipse cx="0" cy="{f(L)}" rx="{13 if open_paw else 12.4}" ry="{12 if open_paw else 12.2}" {{a}}/>'
    hi = ell(-4, L - 5, 4, 2.4, 'fill="#FFFFFF" opacity=".55"')
    o += doc.shaded(paw, K['fur'], K['furSh'], K['furLine'], dx=-3, dy=-3, w=4, hi=hi)
    if open_paw:   # the palm faces us: a pad + three toe beans
        o += ell(0, L + 1.5, 5.2, 4.2, f'fill="{K["bean"]}"')
        for (bx, by) in ((-6.5, L + 7), (0, L + 8.5), (6.5, L + 7)):
            o += ell(bx, by, 2.4, 2.1, f'fill="{K["bean"]}"')
    else:
        o += path(f'M-4.5,{f(L + 6.5)} L-4.8,{f(L + 10)} M1.5,{f(L + 7.5)} L1.6,{f(L + 11)}', st(K['toe'], 2.2))
    return o + '</g>'


def arm_pt(sh, ang, L, d=1.0):
    x, y = rot(0, L + d, ang)
    return sh[0] + x, sh[1] + y


def eye(cx, cy, rx, ry, mode='open', look=(-2, 2)):
    o = ''
    if mode == 'open':
        o += ell(cx, cy, rx, ry, f'fill="{K["eye"]}"')
        o += ell(cx + look[0] * 0.3 - rx * 0.12, cy - ry * 0.34 + look[1] * 0.2, rx * 0.46, ry * 0.36, 'fill="#FFFFFF"')
        o += circ(cx + rx * 0.38 + look[0] * 0.2, cy + ry * 0.4, rx * 0.19, 'fill="#FFFFFF" opacity=".9"')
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
    """Puppy mouth under the nose: a little philtrum line + a soft 'w', open shapes below it."""
    lc = K['mouth']
    o = path('M265,140 L264,147', st(lc, 2.8))
    w_line = path('M250,149 Q257,155 264,147 Q270,155 276,148', st(lc, 3.2))
    if mode == 'smile':
        o += w_line
    elif mode == 'talk':
        o += (path('M252,151 C253,162 269,163 271,151 C264,154 258,154 252,151 Z', fl(lc, lc, 2.6)) +
              path('M256,157.5 C259,161.5 266,161.5 268,156.5 C264,155 259,155 256,157.5 Z', f'fill="{K["tongue"]}"'))
        o += w_line
    elif mode == 'big':   # a happy open grin with a little pink tongue peeking out
        o += path('M248,150 C249,166 271,167 274,150 C265,154 256,154 248,150 Z', fl(lc, lc, 2.6))
        o += path('M254,158 C255,171 268,172 270,158 C265,155 259,155 254,158 Z',
                  fl(K['tongue'], K['tongueSh'], 2))
        o += path('M262,159 L262.4,166', st(K['tongueSh'], 1.8))
        o += w_line
    elif mode == 'o':
        o += ell(262, 156, 4.8, 5.8, fl(lc, lc, 2.4))
    elif mode == 'hmm':
        o += path('M252,154 Q259,150 270,153', st(lc, 3.2))
    return o


def straw_hat(doc):
    """Wide-brim straw sun hat (weave rings on the brim, crossed weave on the crown) with a dusty-teal band."""
    o = ''
    # brim: a wide, slightly tilted ellipse with an underside shade on its front edge
    bt = 'rotate(-6 184 86)'
    brim = f'<ellipse cx="184" cy="86" rx="98" ry="23" transform="{bt}" {{a}}/>'
    rings = ''.join(ell(184, 86, 98 * k, 23 * k, f'fill="none" stroke="{K["weave"]}" stroke-width="1.8" '
                        f'stroke-dasharray="7 5" transform="{bt}"') for k in (0.62, 0.76, 0.9))
    hi = ell(146, 78, 34, 7, f'fill="{K["hatHi"]}" opacity=".7" transform="rotate(-8 146 78)"')
    o += doc.shaded(brim, K['hat'], K['hatSh'], K['hatLine'], dx=-2, dy=-6, hi=hi, inner=rings)
    # crown: a soft dome sitting on the brim
    crown = '<path d="M140,86 C136,60 154,38 184,38 C214,38 232,58 228,82 C214,90 156,92 140,86 Z" {a}/>'
    weave = ''
    for i in range(-6, 8):
        x = 140 + i * 9
        weave += f'M{x},40 L{x + 30},92 M{x + 30},40 L{x},92 '
    inner = path(weave, st(K['weave'], 1.6) + ' opacity=".75"')
    band = path('M136,74 C156,82 212,80 232,70 L232,90 L136,92 Z', f'fill="{K["band"]}"')
    band += path('M136,86 C156,94 212,92 232,82 L232,96 L136,96 Z', f'fill="{K["bandSh"]}"')
    band += path('M140,75 C160,82 208,80 228,72', st('#FFFFFF', 1.6) + ' opacity=".35"')
    inner += band
    hi = ell(164, 52, 14, 7, 'fill="#FFFFFF" opacity=".35" transform="rotate(-32 164 52)"')
    o += doc.shaded(crown, K['hat'], K['hatSh'], K['hatLine'], dx=-7, dy=-6, hi=hi, inner=inner)
    # a little bow / knot on the band at the back (left)
    o += path('M140,80 C130,74 124,78 126,86 C128,92 136,90 142,86 Z', fl(K['band'], K['bandLine'], 2.6))
    o += path('M142,84 C134,90 130,98 136,102 C142,104 146,96 146,88 Z', fl(K['bandSh'], K['bandLine'], 2.6))
    return o


def head(doc, eyes='open', mo='smile', brows=None, look=(-2, 2)):
    o = ''
    # the face (cream, cel shaded) with the lighter muzzle and the cocoa patch over the near eye clipped inside
    hi = ell(158, 104, 22, 10, 'fill="#FFFFFF" opacity=".55" transform="rotate(-24 158 104)"')
    inner = path(MUZZLE, f'fill="{K["muzzle"]}"')
    inner += two_tone(path(PATCH, f'fill="{K["patchSh"]}"'), path(PATCH, f'fill="{K["patch"]}"'), -3, -3)
    inner += path('M126,162 Q138,152 150,160', st(K['furSh'], 2.6))            # fluff hint on the cheek
    o += doc.shaded(f'<path d="{FACE}" {{a}}/>', K['fur'], K['furSh'], K['furLine'], dx=-8, dy=-8, hi=hi, inner=inner)
    o += path('M234,150 C236,160 244,166 252,166', st(K['furSh'], 2.4))        # the muzzle's lower edge
    # cheeks
    o += ell(214, 156, 11, 6.8, f'fill="{K["cheek"]}" opacity=".85"')
    o += ell(246, 150, 5, 3.6, f'fill="{K["cheek"]}" opacity=".7"')
    # eyes + brows
    o += eye(*EYE_N, mode=eyes, look=look)
    o += eye(*EYE_F, mode=eyes, look=(look[0] * 0.8, look[1] * 0.8))
    if brows:
        for (cx, cy, rx, ry), lift, col in zip((EYE_N, EYE_F), brows, (K['fur'], K['brow'])):
            y = cy - ry - 5 - lift
            w = rx * 0.85
            o += path(f'M{f(cx - w)},{f(y + 3)} Q{f(cx)},{f(y - 3)} {f(cx + w)},{f(y + 2)}', st(col, 3.6))
    # nose with highlight
    nx, ny = NOSE
    o += path(f'M{nx - 11},{ny - 4} C{nx - 11},{ny - 10} {nx + 11},{ny - 10} {nx + 11},{ny - 4} '
              f'C{nx + 11},{ny + 4} {nx + 4},{ny + 8} {nx},{ny + 8} C{nx - 4},{ny + 8} {nx - 11},{ny + 4} {nx - 11},{ny - 4} Z',
              f'fill="{K["nose"]}"')
    o += ell(nx - 4, ny - 4, 3.6, 2.2, 'fill="#FFFFFF" opacity=".85"')
    o += mouth(mo)
    # the long floppy near ear, hanging from under the hat on the back of the head
    eh = ell(112, 128, 6, 16, 'fill="#FFFFFF" opacity=".2" transform="rotate(18 112 128)"')
    o += doc.shaded(f'<path d="{EAR}" {{a}}/>', K['patch'], K['patchSh'], K['patchSh'], dx=-6, dy=-4, hi=eh)
    o += path(EAR, st(K['furLine'], LW))
    o += path(EAR_IN, st(K['patchSh'], 2.6))
    # the straw sun hat on top
    o += straw_hat(doc)
    return o


def tail(doc):
    tip = two_tone(path(TAIL_TIP, f'fill="{K["patchSh"]}"'), path(TAIL_TIP, f'fill="{K["patch"]}"'), -3, -3)
    hi = ell(104, 222, 4, 12, 'fill="#FFFFFF" opacity=".5" transform="rotate(-14 104 222)"')
    return doc.shaded(f'<path d="{TAIL}" {{a}}/>', K['fur'], K['furSh'], K['furLine'], dx=-5, dy=-4, hi=hi, inner=tip)


def body(doc):
    """Tail, torso with the cocoa back patch and a lighter bib, collar, feet (identical in every frame)."""
    o = tail(doc)
    inner = path(BIB, f'fill="{K["muzzle"]}"')
    inner += two_tone(path(BACK_PATCH, f'fill="{K["patchSh"]}"'), path(BACK_PATCH, f'fill="{K["patch"]}"'), -3, -3)
    hi = ell(166, 222, 7, 14, 'fill="#FFFFFF" opacity=".5" transform="rotate(14 166 222)"')
    o += doc.shaded(f'<path d="{TORSO}" {{a}}/>', K['fur'], K['furSh'], K['furLine'], dx=-8, dy=-6, hi=hi, inner=inner)
    o += path('M152,274 Q164,284 178,284', st(K['furSh'], 2.6))
    for (x, y) in ((130, 284), (192, 285)):
        hi = ell(x - 6, y - 3, 6, 2.2, 'fill="#FFFFFF" opacity=".6"')
        o += doc.shaded(ell(x, y, 20, 8.5, '{a}'), K['fur'], K['furSh'], K['furLine'], -3, -3, 4, hi)
        o += path(f'M{x + 6},{y + 2} L{x + 7},{y + 7} M{x + 12},{y + 1} L{x + 13},{y + 6}', st(K['toe'], 2.2))
    # a dusty-teal collar with a little sandstone tag
    o += path('M146,198 C164,210 200,210 218,196', st(K['bandLine'], 10))
    o += path('M146,198 C164,210 200,210 218,196', st(K['band'], 6))
    o += circ(186, 214, 6.4, fl(K['tag'], K['tagLine'], 2.4)) + circ(184.4, 212.4, 1.8, 'fill="#FFFFFF" opacity=".8"')
    return o


# pose: near (ang, L, open), far (ang, L, open, in_front), eyes, mouth, brows, tilt, look, Zip angle (deg, canvas)
# (the arm rig + grip angles are Kiko's: render.js HAND = these grip points)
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
WAG = ('happy', 'cheer', 'wave')


def jug(doc, x, y):
    """A little round clay water jug hanging from (x, y) (the paw): handle loop, neck, a dusty-teal wavy band."""
    o = path(f'M{x - 7},{y + 10} C{x - 14},{y - 2} {x + 14},{y - 2} {x + 7},{y + 10}', st(K['jugLine'], 6))
    o += path(f'M{x - 7},{y + 10} C{x - 14},{y - 2} {x + 14},{y - 2} {x + 7},{y + 10}', st(K['jug'], 2.6))
    body_ = (f'<path d="M{x - 7},{y + 10} L{x + 7},{y + 10} L{x + 8},{y + 18} C{x + 20},{y + 22} {x + 24},{y + 34} {x + 22},{y + 42} '
             f'C{x + 20},{y + 52} {x + 10},{y + 56} {x},{y + 56} C{x - 10},{y + 56} {x - 20},{y + 52} {x - 22},{y + 42} '
             f'C{x - 24},{y + 34} {x - 20},{y + 22} {x - 8},{y + 18} Z" {{a}}/>')
    wave = ''.join(f'{"M" if i == 0 else "L"}{f(x - 22 + i * 4)},{f(y + 36 + (2.6 if i % 2 else -2.6))} ' for i in range(12))
    inner = path(wave, st(K['band'], 4.4))
    hi = ell(x - 10, y + 30, 4, 8, 'fill="#FFFFFF" opacity=".35" transform="rotate(16 0 0)"')
    o += doc.shaded(body_, K['jug'], K['jugSh'], K['jugLine'], dx=-4, dy=-4, w=3.4, hi=hi, inner=inner)
    o += rect(x - 9, y + 7, 18, 5, 2.5, fl(K['jugHi'], K['jugLine'], 2.6))
    return o


def coco(doc, pose, full=False):
    near, far, eyes, mo, brows, tilt, look, _ = POSES[pose]
    o = ''
    if full:
        far = (-84, 34, False, True)
    far_arm = arm(doc, SH_F, far[0], far[1], far[2])
    if not far[3]:
        o += far_arm          # behind the body
    if pose in WAG or full:   # wag marks beside the tail (outside the body silhouette)
        o += path('M84,196 Q78,206 82,216 M74,186 Q66,200 72,214', st(K['furLine'], 2.6) + ' opacity=".55"')
    o += body(doc)
    hd = head(doc, eyes, mo, brows, look)
    if tilt:
        hd = f'<g transform="rotate({f(tilt)} {f(NECK[0])} {f(NECK[1])})">{hd}</g>'
    o += hd
    if full:   # title: a clay water jug hangs from the far paw, in front of the chest
        gx, gy = arm_pt(SH_F, far[0], far[1], 4)
        o += jug(doc, gx, gy)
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
                    "150,292): where Zip the dragonfly hovers / is guided from. '_angle' = suggested direction in "
                    "degrees, canvas convention (0 = pointing right, -90 = up), from the grip outwards. full_wave "
                    "holds a clay water jug in the other paw (in the SVG); its entry is the waving paw."}
    for k, (pt, _) in tbl.items():
        js[k] = pt
    js['_angle'] = {k: a for k, (_, a) in tbl.items()}
    os.makedirs(os.path.dirname(HAND_JSON), exist_ok=True)
    with open(HAND_JSON, 'w') as fh:
        fh.write(json.dumps(js, indent=1) + '\n')
    return tbl


# ======================================================================= JERBOA
JB = {'fur': '#D2B48C', 'sh': '#B08F66', 'line': '#6E5236', 'hi': '#E6CDA8', 'belly': '#FBF0DC', 'bellySh': '#EADBBF',
      'ear': '#F4B9B0', 'eye': '#2E2230', 'nose': '#C9837A', 'band': '#5A4636', 'tuft': '#FFFFFF'}


def jerboa(jump=False):
    """A tiny desert jumping mouse: huge round ears, huge eyes, long kangaroo feet, a long tail with a white tuft.
    Normal = sitting tall on its big hind feet; jump = stretched mid-boing (legs back, tail streaming)."""
    d = Doc('j')
    o = ''
    lc = JB['line']
    if not jump:
        tail_d = 'M46,82 C30,92 14,90 8,76 C4,66 6,56 12,50'
        tuft = (12, 46, -20)
        bodyd = 'M42,76 C38,58 50,46 64,46 C78,46 86,58 84,72 C82,86 72,94 60,94 C50,94 44,86 42,76 Z'
        bellyd = 'M62,58 C74,56 82,66 80,78 C78,88 70,92 64,88 C58,80 58,66 62,58 Z'
        hx, hy, ha = 80, 47, 0
        thigh = (54, 80, 14, 12, -10)
        feet = [(58, 94, 18, 4.6, 0)]
        armp = 'M78,62 Q86,66 86,72'
    else:
        tail_d = 'M36,62 C24,62 14,58 8,50 C4,44 4,36 6,30'
        tuft = (6, 26, -40)
        bodyd = 'M34,64 C30,50 44,38 62,36 C78,34 90,42 88,54 C86,66 74,72 60,72 C48,72 36,72 34,64 Z'
        bellyd = 'M56,60 C68,54 82,52 86,56 C84,66 72,70 60,70 Z'
        hx, hy, ha = 92, 42, -6
        thigh = (42, 64, 13, 11, 30)
        feet = [(22, 80, 15, 4.4, 38)]
        armp = 'M84,56 Q96,58 102,52'
    # tail (behind): a thin line in fur with a dark band and a white tuft
    o += path(tail_d, st(lc, 6.6)) + path(tail_d, st(JB['fur'], 3.4))
    tx, ty, ta = tuft
    o += ell(tx, ty + 6, 4.6, 5, fl(JB['band'], lc, 2.2) + f' transform="rotate({ta} {tx} {ty})"')
    o += ell(tx, ty - 2, 6, 8.5, fl(JB['tuft'], lc, 2.4) + f' transform="rotate({ta} {tx} {ty})"')
    # the long hind foot (on the ground / stretched back)
    if jump:   # the stretched hind leg down to the long foot
        o += path('M40,68 L26,78', st(lc, 10)) + path('M40,68 L26,78', st(JB['fur'], 5.6))
    for (x, y, rx, ry, a) in feet:
        o += ell(x, y, rx, ry, fl(JB['hi'], lc, 2.8) + f' transform="rotate({a} {x} {y})"')
    # body + cream belly + the big thigh
    inner = two_tone(path(bellyd, f'fill="{JB["bellySh"]}"'), path(bellyd, f'fill="{JB["belly"]}"'), -3, -3)
    hi = ell(52, 54, 6, 4, 'fill="#FFFFFF" opacity=".35" transform="rotate(-30 52 54)"')
    o += d.shaded(f'<path d="{bodyd}" {{a}}/>', JB['fur'], JB['sh'], lc, -4, -4, 3.2, hi, inner)
    x, y, rx, ry, a = thigh
    o += d.shaded(f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" transform="rotate({a} {x} {y})" {{a}}/>',
                  JB['fur'], JB['sh'], lc, -3, -3, 3)
    # head group (tilted a little in the jump)
    g = ''
    # far ear (behind), near ear (front): huge, round, pink inside
    g += ell(-6, -20, 8.5, 13.5, fl(JB['sh'], lc, 3) + ' transform="rotate(-26 -6 -22)"')
    g += ell(-5, -19, 4.6, 9, f'fill="{JB["ear"]}" opacity=".8" transform="rotate(-26 -5 -21)"')
    hd = '<path d="M-16,4 C-18,-10 -8,-18 4,-18 C16,-18 24,-8 24,2 C24,12 14,18 4,18 C-6,18 -15,14 -16,4 Z" {a}/>'
    mz = 'M6,18 C6,8 14,2 26,4 L26,20 Z'
    hi = ell(-6, -10, 6, 3.4, 'fill="#FFFFFF" opacity=".4" transform="rotate(-24 -6 -10)"')
    g += d.shaded(hd, JB['fur'], JB['sh'], lc, -4, -4, 3.2, hi, path(mz, f'fill="{JB["belly"]}"'))
    g += ell(8, -24, 10, 15.5, fl(JB['fur'], lc, 3) + ' transform="rotate(14 8 -24)"')
    g += ell(8.5, -23, 6, 11, f'fill="{JB["ear"]}" transform="rotate(14 8.5 -25)"')
    # a huge eye with two catch-lights, a pink cheek, a tiny nose + whiskers
    if jump:
        g += path('M3,-1 Q9,-8 15,-1', st(JB['eye'], 3.4))      # squeezed-shut happy eye mid-boing
    else:
        g += ell(9, -1, 6.4, 7.4, f'fill="{JB["eye"]}"') + ell(7.4, -3.8, 2.6, 2.8, 'fill="#FFFFFF"')
        g += circ(11.6, 2.4, 1.2, 'fill="#FFFFFF" opacity=".9"')
    g += ell(9, 9, 4, 2.4, 'fill="#F4A9A0" opacity=".9"')
    g += ell(24.5, 3, 2.6, 2.2, f'fill="{JB["nose"]}"')
    g += path('M20,8 Q22,10 24,8', st(lc, 1.6))
    g += path('M22,4 L33,1 M22,6 L33,7', st(lc, 1.1) + ' opacity=".7"')
    o += f'<g transform="translate({hx},{hy}) rotate({ha})">{g}</g>'
    # tiny front paw
    o += path(armp, st(lc, 6.6)) + path(armp, st(JB['fur'], 3.2))
    if jump:   # motion arcs under / behind
        o += path('M16,96 Q30,90 40,94 M50,92 Q60,86 70,90', st(JB['line'], 2.4) + ' opacity=".45"')
    return svg(120, 100, o, ''.join(d.defs))


# ======================================================================= HOOPOE
HP = {'fill': '#E2A77A', 'sh': '#C2865A', 'line': '#7A4A2A', 'hi': '#F2C49E', 'belly': '#F2C8A4',
      'black': '#2E2622', 'white': '#FFF6E8', 'beak': '#5A4636', 'eye': '#2E2230', 'feet': '#8C6E66'}


def crest(open_):
    """The fan crest: peach feathers with a white band and black tips. Folded = swept back along the head; open =
    a fan standing up from the crown."""
    o = ''
    if open_:
        base, angs, lens = (110, 32), (-160, -136, -112, -88, -64, -42), (24, 30, 33, 33, 30, 24)
    else:
        base, angs, lens = (114, 30), (-178, -172, -166, -160, -154), (30, 34, 36, 33, 28)
    for a, L in zip(angs, lens):
        r = math.radians(a)
        ux, uy = math.cos(r), math.sin(r)
        nx, ny = -uy, ux
        w = 5.4
        bx, by = base
        tx, ty = bx + ux * L, by + uy * L
        def p(t, s):
            return f'{f(bx + ux * L * t + nx * w * s)},{f(by + uy * L * t + ny * w * s)}'
        feather = f'M{p(0, -0.5)} C{p(0.4, -1.1)} {p(0.85, -1.1)} {f(tx)},{f(ty)} C{p(0.85, 1.1)} {p(0.4, 1.1)} {p(0, 0.5)} Z'
        o += path(feather, fl(HP['fill'], HP['line'], 2.4))
        # white band, black tip
        o += path(f'M{p(0.66, -0.98)} L{p(0.66, 0.98)}', st(HP['white'], 3.2))
        tip = f'M{p(0.76, -0.92)} C{p(0.88, -0.8)} {p(0.96, -0.4)} {f(tx)},{f(ty)} C{p(0.96, 0.4)} {p(0.88, 0.8)} {p(0.76, 0.92)} Z'
        o += path(tip, f'fill="{HP["black"]}"')
    return o


def hoopoe(happy=False):
    d = Doc('h')
    o = ''
    # tail (behind): black with a white band
    tl = '<path d="M50,74 C40,72 26,72 14,78 C12,84 16,90 22,90 C32,90 44,86 54,82 Z" {a}/>'
    inner = path('M24,74 L28,92', st(HP['white'], 4.6))
    o += d.shaded(tl, HP['black'], '#1E1816', HP['black'], 0, 0, 2.6, None, inner)
    # little legs + toes
    for x in (80, 94):
        o += path(f'M{x},96 L{x - 1},106 M{x - 1},106 L{x - 7},108 M{x - 1},106 L{x + 6},108', st(HP['feet'], 3))
    # round body
    bd = '<path d="M46,72 C46,50 64,38 86,38 C110,38 124,54 122,74 C120,92 104,102 84,102 C62,102 46,92 46,72 Z" {a}/>'
    belly = ell(96, 84, 22, 14, f'fill="{HP["belly"]}" opacity=".9"')
    hi = ell(66, 52, 12, 6, 'fill="#FFFFFF" opacity=".35" transform="rotate(-30 66 52)"')
    o += d.shaded(bd, HP['fill'], HP['sh'], HP['line'], -6, -6, 3.4, hi, belly)
    # crest behind the head
    o += crest(happy)
    # head
    hd = '<circle cx="112" cy="46" r="17" {a}/>'
    hi = ell(106, 38, 6, 3.4, 'fill="#FFFFFF" opacity=".4" transform="rotate(-24 106 38)"')
    o += d.shaded(hd, HP['fill'], HP['sh'], HP['line'], -4, -4, 3.2, hi)
    # long thin curved beak
    bk = 'M125,44 C136,44 148,50 156,62 C146,56 136,52 126,52 Z'
    o += path(bk, fl(HP['beak'], '#3A2C22', 2.2))
    # eye + cheek
    if happy:
        o += path('M109,46 Q115,38 121,46', st(HP['eye'], 3.4))
    else:
        o += circ(115, 44, 5.2, f'fill="{HP["eye"]}"') + circ(113.6, 42.2, 2, 'fill="#FFFFFF"')
        o += circ(116.8, 46.2, 0.9, 'fill="#FFFFFF" opacity=".9"')
    o += ell(110, 54, 4.2, 2.6, 'fill="#F4A9A0" opacity=".9"')
    # the barred wing in front (raised a little when happy)
    ang = -16 if happy else 0
    wt = f'rotate({ang} 98 62)'
    wing = f'<path d="M100,58 C88,52 66,54 50,66 C46,72 48,78 56,80 C72,82 92,80 104,72 C108,68 106,61 100,58 Z" transform="{wt}" {{a}}/>'
    bars = path('M96,52 C84,58 84,74 96,82 L112,82 L112,52 Z', f'fill="{HP["sh"]}"' + f' transform="{wt}"')
    for x in (60, 73):
        bars += path(f'M{x + 4},54 Q{x - 4},68 {x + 2},84', st(HP['white'], 5.6) + f' transform="{wt}"')
    bars += path('M86,54 Q80,68 86,84', st(HP['white'], 4) + f' transform="{wt}"')
    o += d.shaded(wing, HP['black'], '#1E1816', HP['black'], 0, 0, 2.4, None, bars)
    o += path('M100,58 C88,52 66,54 50,66', st(HP['line'], 2) + f' transform="{wt}" opacity=".4"')
    if happy:   # little joy marks
        o += path('M128,14 L124,22 M142,22 L134,27 M96,12 L100,20', st(HP['line'], 2.6) + ' opacity=".55"')
    return svg(160, 120, o, ''.join(d.defs))


# ======================================================================= ZIP (icon only; the game draws Zip in SandArt)
def zip_fly(cx, cy, s=1.0, ang=-20):
    """Zip the dragonfly, side view, head at (cx, cy), body trailing to the left."""
    o = f'<g transform="translate({f(cx)},{f(cy)}) rotate({f(ang)}) scale({f(s)})">'
    wing = 'fill="rgb(220,215,255)" fill-opacity=".6" stroke="rgb(120,110,170)" stroke-opacity=".7" stroke-width="1.6"'
    for (a, rx) in ((-120, 19), (-150, 17)):
        o += ell(-14, -14, rx, 5.4, wing + f' transform="rotate({a + 180} -10 -4)"')
    o += path('M-6,0 L-46,6', st('#1F6670', 8.4)) + path('M-6,0 L-46,6', st('#36B8C4', 5.6))
    for k in (-16, -24, -32, -40):
        o += path(f'M{k},{f(-2.4 + k * -0.15)} L{k},{f(3.6 + k * -0.15)}', st('#FFF3DA', 1.6))
    o += ell(-8, 0, 7.5, 6.5, fl('#2C8C9A', '#1F6670', 2))
    for (a, rx) in ((-60, 19), (-30, 17)):
        o += ell(-14, -14, rx, 5.4, wing + f' transform="rotate({a} -10 -4)"')
    o += circ(3, -1, 8.5, fl('#36B8C4', '#1F6670', 2))
    o += circ(5, -3, 4.6, 'fill="#FFFFFF"') + circ(6, -2.6, 2.6, 'fill="#2E2230"') + circ(5.2, -3.8, 1, 'fill="#FFFFFF"')
    o += path('M4,4 Q7,6.5 9.5,4', st('#1F6670', 1.6))
    return o + '</g>'


# ======================================================================= ICON
def sparkle4(cx, cy, r, col, a=''):
    k = r * 0.28
    return path(f'M{f(cx)},{f(cy - r)} Q{f(cx + k)},{f(cy - k)} {f(cx + r)},{f(cy)} Q{f(cx + k)},{f(cy + k)} {f(cx)},{f(cy + r)} '
                f'Q{f(cx - k)},{f(cy + k)} {f(cx - r)},{f(cy)} Q{f(cx - k)},{f(cy - k)} {f(cx)},{f(cy - r)} Z', f'fill="{col}" {a}')


def palm(x, y, s):
    """A date palm whose trunk base is at (x, y): curved segmented trunk, 5 fronds, a date cluster."""
    o = f'<g transform="translate({f(x)},{f(y)}) scale({f(s)})">'
    o += path('M0,0 C4,-40 -2,-90 18,-140', st('#6E4B2E', 16)) + path('M0,0 C4,-40 -2,-90 18,-140', st('#9C7044', 11))
    for k in range(6):
        t = k / 6
        yy = -t * 136
        o += path(f'M{f(-5 + t * 18)},{f(yy)} l10,-3', st('#6E4B2E', 2.2))
    for (a, L) in ((-170, 70), (-135, 64), (-95, 52), (-50, 66), (-10, 72)):
        r = math.radians(a)
        ex, ey = 18 + math.cos(r) * L, -140 + math.sin(r) * L + 20
        mx, my = 18 + math.cos(r) * L * 0.5, -140 + math.sin(r) * L * 0.5 - 10
        o += path(f'M18,-140 Q{f(mx)},{f(my)} {f(ex)},{f(ey)}', st('#3F7A4E', 13))
        o += path(f'M18,-140 Q{f(mx)},{f(my)} {f(ex)},{f(ey)}', st('#5E9E62', 6))
    for (dx, dy) in ((10, -128), (18, -124), (26, -128), (14, -118), (22, -116)):
        o += circ(dx, dy, 4.2, 'fill="#C46A2E"')
    return o + '</g>'


def icon():
    d = Doc('i')
    g = d.uid('s')
    d.defs.append(f'<linearGradient id="{g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C6A0C8"/>'
                  f'<stop offset=".42" stop-color="#F2B27E"/><stop offset=".78" stop-color="#FFE6B8"/></linearGradient>')
    o = rect(0, 0, 512, 512, 0, f'fill="url(#{g})"')
    # low sun
    o += circ(132, 236, 74, 'fill="#FFF0C8" opacity=".45"') + circ(132, 236, 48, 'fill="#FFF4D2"')
    # far dunes + a flat-topped mesa
    o += path('M300,250 L322,196 L410,196 L432,250 Z', 'fill="#D99A72"')
    o += path('M0,300 L0,250 C80,214 160,236 240,248 C320,260 420,214 512,236 L512,300 Z', 'fill="#E8B57E"')
    o += path('M0,330 C90,278 210,290 300,300 C380,308 450,284 512,280 L512,340 L0,340 Z', 'fill="#EFC48C"')
    # palms on the left behind Coco
    o += palm(36, 372, 1.25) + palm(92, 360, 0.9)
    # sand ground
    o += path('M0,512 L0,350 C120,334 300,340 512,348 L512,512 Z', 'fill="#EBD3A2"')
    o += path('M0,410 C150,396 330,402 512,410 L512,512 L0,512 Z', 'fill="#E4C892"')
    for (x, y, w_) in ((40, 448, 60), (300, 470, 80), (380, 430, 50), (180, 494, 70)):
        o += path(f'M{x},{y} q{w_ / 2},-8 {w_},0', st('#D4B47C', 3))
    # the tile wall: sandstone frame, deep-teal tiles, two short pillars + clay pots
    bx, by, bw, bh = 270, 118, 222, 180
    for px in (bx + 18, bx + bw - 18):
        o += rect(px - 14, by + bh, 28, 380 - by - bh, 4, fl('#E3C08C', '#9C7440', 4))
        o += rect(px - 10, by + bh + 6, 6, 380 - by - bh - 12, 3, 'fill="#F2DCB0" opacity=".8"')
        o += path(f'M{px - 20},366 L{px + 20},366 L{px + 15},396 L{px - 15},396 Z', fl('#C9774A', '#7A3E1E', 3.4))
        o += path(f'M{px - 6},366 C{px - 18},346 {px - 14},336 {px - 4},344 M{px + 4},366 C{px + 14},344 {px + 20},340 {px + 8},360',
                  st('#5E9E62', 4.4))
    o += rect(bx - 16, by - 16, bw + 32, bh + 32, 14, fl('#E3C08C', '#9C7440', 4))
    o += rect(bx - 10, by - 10, bw + 20, 6, 3, 'fill="#F2DCB0" opacity=".9"')
    o += path(f'M{bx + bw / 2 - 34},{by - 14} Q{bx + bw / 2},{by - 52} {bx + bw / 2 + 34},{by - 14} Z', fl('#E3C08C', '#9C7440', 4))
    o += sparkle4(bx + bw / 2, by - 28, 8, '#5E9C96')
    o += rect(bx, by, bw, bh, 6, fl('#1F4F5B', '#123540', 3.4))
    grid = ''.join(f'M{bx + i * 44.4},{by} L{bx + i * 44.4},{by + bh} ' for i in range(1, 5))
    grid += ''.join(f'M{bx},{by + j * 45} L{bx + bw},{by + j * 45} ' for j in range(1, 4))
    o += path(grid, st('#FFFFFF', 1.6) + ' opacity=".08"')
    o += path(f'M{bx + 10},{by + 40} L{bx + 60},{by + 10} M{bx + 10},{by + 80} L{bx + 110},{by + 14}', st('#FFFFFF', 8) + ' opacity=".05"')
    # pebble dots forming a star, half joined by a water stream
    cx, cy = bx + bw / 2, by + bh / 2 + 8
    pts = []
    for i in range(5):
        a = math.radians(-90 + i * 144)
        pts.append((cx + 66 * math.cos(a), cy + 66 * math.sin(a)))
    done = 3
    seg = ' '.join(f'{"M" if i == 0 else "L"}{f(x)},{f(y)}' for i, (x, y) in enumerate(pts[:done]))
    o += path(seg, st('rgb(110,205,230)', 16) + ' opacity=".35"') + path(seg, st('rgb(160,228,245)', 8) + ' opacity=".85"')
    o += path(seg, st('#F0FCFF', 3.6))
    for (x, y) in pts[:done]:
        o += circ(x, y, 10, fl('#BFEFF5', '#FFFFFF', 2.4)) + circ(x - 3, y - 3, 2.6, 'fill="#FFFFFF"')
    for i, (x, y) in enumerate(pts[done:]):
        col = ('#E84A4A', '#FFD23F')[i]
        o += circ(x, y + 2, 17, 'fill="#0E2A32" opacity=".4"')
        o += circ(x, y, 16, f'fill="{col}" stroke="#FFF3DA" stroke-width="4.4"')
        o += ell(x - 5.5, y - 6, 4.6, 2.6, 'fill="#FFFFFF" opacity=".6" transform="rotate(-30 0 0)"')
    # Coco (paint pose) in front, left, guiding Zip towards the next pebble
    sc = 1.12
    tx, ty = 150 - 150 * sc, 506 - 292 * sc
    o += ell(tx + 150 * sc, 500, 112, 12, 'fill="#8C6A40" opacity=".22"')
    kd = Doc('ik')
    kb = coco(kd, 'paint')
    d.defs.extend(kd.defs)
    o += f'<g transform="translate({f(tx)},{f(ty)}) scale({sc})">{kb}</g>'
    hx, hy = hand_table()['paint'][0]
    gx, gy = tx + hx * sc, ty + hy * sc
    o += zip_fly(gx + 132, gy - 58, 1.4, -14)
    for (x, y, r) in ((gx + 156, gy - 92, 6), (gx + 168, gy - 40, 4.4)):
        o += sparkle4(x, y, r, '#F0FCFF')
    return svg(512, 512, o, ''.join(d.defs))


# ======================================================================= CONTACT SHEETS
SHEET_JS = r"""
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const [dir, out, js] = process.argv.slice(2);
const rd = f => fs.readFileSync(path.join(dir, f), 'utf8');
const frames = ['idle','blink','talk','happy','cheer','think','oops','wave','paint','point','full_wave'];
const hand = JSON.parse(fs.readFileSync(path.join(out, 'coco_hand.json'), 'utf8'));
const b64 = s => 'data:image/svg+xml;base64,' + Buffer.from(s).toString('base64');
const img = (svg, h, w) => `<img style="height:${h}px;width:${w || h}px;display:block" src="${b64(svg)}">`;
function gripMark(f, h) {   // the grip point (magenta) + a direction tick
  if (f === 'full_wave') return '';
  const s = h / 300, [x, y] = hand[f], a = hand._angle[f] * Math.PI / 180, d = 22 * s;
  return `<div style="position:absolute;left:${x*s-2}px;top:${y*s-2}px;width:4px;height:4px;background:#f0f"></div>` +
    `<div style="position:absolute;left:${x*s+Math.cos(a)*d-3}px;top:${y*s+Math.sin(a)*d-3}px;width:6px;height:6px;border-radius:50%;background:#36B8C4"></div>`;
}
function cell(f, h, bg) {
  return `<div style="position:relative;display:inline-block;margin:4px;background:${bg};padding:6px;border-radius:8px;vertical-align:top">
    <div style="position:relative">${img(rd('characters/coco_' + f + '.svg'), h)}${gripMark(f, h)}</div>
    <div style="font:11px sans-serif;color:#555;text-align:center;background:#fff8">${f}</div></div>`;
}
const BGS = [['linear-gradient(#F2B27E,#EBD3A2)', 'sand'], ['#1F4F5B', 'tile'], ['#24305E', 'winter']];
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  async function shot(html, file, w) {
    await p.setViewportSize({ width: w, height: 400 });
    await p.setContent(`<html><body style="margin:0;background:#fff">${html}</body></html>`);
    await p.screenshot({ path: path.join(out, file), fullPage: true });
  }
  let h1 = '';
  for (const [bg] of BGS) h1 += `<div style="white-space:nowrap">` + frames.map(f => cell(f, 150, bg)).join('') + `</div>`;
  await shot(h1, 'coco_sheet.png', 1900);
  let h3 = '';
  for (const fs3 of [frames.slice(0, 4), frames.slice(4, 8), frames.slice(8)]) {
    h3 += `<div style="white-space:nowrap">` + fs3.map((f, i) => cell(f, 450, BGS[i % 3][0])).join('') + `</div>`;
  }
  await shot(h3, 'coco_3x.png', 1950);
  const jb = rd('characters/jerboa.svg'), jj = rd('characters/jerboa_jump.svg'), ic = rd('icon.svg');
  const hp = rd('characters/hoopoe.svg'), hh = rd('characters/hoopoe_happy.svg');
  const box = (s, h, w, bg) => `<div style="display:inline-block;margin:6px;padding:6px;background:${bg};vertical-align:top">${img(s, h, w)}</div>`;
  let he = '<div>' + ['#E3C08C', '#1F4F5B', '#24305E'].map(bg => box(jb, 47, 56, bg) + box(jj, 47, 56, bg) + box(jb, 150, 180, bg) + box(jj, 150, 180, bg)).join('') + '</div>';
  he += '<div>' + ['#CDEBF0', '#F2B27E', '#24305E'].map(bg => box(hp, 90, 120, bg) + box(hh, 90, 120, bg) + box(hp, 180, 240, bg) + box(hh, 180, 240, bg)).join('') + '</div>';
  he += `<div><div style="display:inline-block;margin:6px">${img(ic, 512)}</div><div style="display:inline-block;margin:6px;vertical-align:top">${img(ic, 180)}<br>${img(ic, 60)}</div></div>`;
  await shot(he, 'coco_extras.png', 2000);
  // pebble dots / water stream / Zip / droplet sparkles straight from game/js/sand_art.js
  const srcs = ['content.js', 'pictures.js', 'paint_art.js', 'sand_art.js'].map(f => fs.readFileSync(path.join(js, f), 'utf8'));
  await p.setViewportSize({ width: 1500, height: 1200 });
  await p.setContent('<html><body style="margin:0"><canvas id="c" width="1500" height="1200"></canvas></body></html>');
  for (const s of srcs) await p.addScriptTag({ content: s });
  await p.evaluate(() => {
    const C = OD.SandArt, cv = document.getElementById('c'), g = cv.getContext('2d');
    g.fillStyle = '#EBD3A2'; g.fillRect(0, 0, 1500, 1200);
    const panel = (x, y, w, h) => { g.fillStyle = '#1F4F5B'; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(255,255,255,0.06)'; g.lineWidth = 2;
      for (let i = x + 64; i < x + w; i += 64) { g.beginPath(); g.moveTo(i, y); g.lineTo(i, y + h); g.stroke(); }
      for (let j = y + 64; j < y + h; j += 64) { g.beginPath(); g.moveTo(x, j); g.lineTo(x + w, j); g.stroke(); } };
    panel(10, 10, 1480, 760);
    const L = [null, { kind: 'color', value: 'red' }, { kind: 'color', value: 'blue' }, { kind: 'color', value: 'yellow' },
      { kind: 'color', value: 'green' }, { kind: 'color', value: 'orange' }, { kind: 'color', value: 'purple' }, { kind: 'color', value: 'pink' },
      { kind: 'shape', value: 'circle' }, { kind: 'shape', value: 'triangle' }, { kind: 'shape', value: 'star', color: 'red' }, { kind: 'shape', value: 'square', size: 'small' },
      { kind: 'number', value: 3, pips: true }, { kind: 'number', value: 12 }, { kind: 'letter', value: 'B' }, { kind: 'letter', value: 'a' },
      { kind: 'animal', value: 'frog' }, { kind: 'animal', value: 'duck' }, { kind: 'sum', a: 2, b: 3, op: '+' }];
    L.forEach((l, i) => C.drawDot(g, 60 + (i % 10) * 90, 60 + Math.floor(i / 10) * 92, l, 'active', { time: 0.3 + i, glow: i === 3 ? 1 : 0 }));
    [['future', { mode: 'pick' }], ['future', { mode: 'seq' }], ['done', {}], ['pen', {}], ['decoy', {}]].forEach((s, j) =>
      C.drawDot(g, 60 + j * 90, 250, j === 1 ? { kind: 'number', value: 4 } : { kind: 'color', value: 'green' }, s[0], Object.assign({ time: 0.4 }, s[1])));
    // a 3x zoom of a few
    g.save(); g.translate(960, 40); g.scale(3, 3);
    C.drawDot(g, 40, 40, { kind: 'color', value: 'purple' }, 'active', { time: 0.2 });
    C.drawDot(g, 120, 40, { kind: 'number', value: 7 }, 'active', { time: 0.2 });
    C.drawDot(g, 40, 110, null, 'done', { time: 0.2 }); C.drawDot(g, 120, 110, null, 'pen', { time: 0.3 });
    g.restore();
    // streams: grown, growing, live
    const pts = [[80, 420], [300, 340], [520, 450], [740, 360]];
    for (let k = 0; k < 3; k++) C.drawChalkLine(g, pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], k === 2 ? 0.55 : 1, { seed: k + 3, time: 0.7 + k });
    pts.forEach((p, k) => C.drawDot(g, p[0], p[1], k === 3 ? { kind: 'color', value: 'blue' } : null, k < 2 ? 'done' : k === 2 ? 'pen' : 'active', { time: 0.5 }));
    C.drawLiveLine(g, 120, 600, 560, 540, { time: 0.4 });
    C.drawChalk(g, 560, 540, -0.3, { press: 0.4, time: 0.13 });
    [[0, {}], [-0.6, {}], [0.6, {}], [Math.PI, {}], [0, { press: 1 }], [Math.PI * 1.25, {}]].forEach((q, i) => C.drawChalk(g, 700 + i * 120, 640, q[0], Object.assign({ time: 0.31 + i * 0.07 }, q[1])));
    [14, 24, 36].forEach((r, i) => C.drawDust(g, 900 + i * 110, 470, r, 1));
    // on light sand + dark
    g.fillStyle = '#24305E'; g.fillRect(760, 790, 730, 400);
    [[40, 800], [800, 800]].forEach(([ox, oy]) => {
      C.drawChalkLine(g, ox + 40, oy + 120, ox + 360, oy + 60, 1, { seed: 9, time: 1.2 });
      C.drawChalk(g, ox + 420, oy + 120, 0, { time: 0.2, len: 84 });
      C.drawDot(g, ox + 120, oy + 260, { kind: 'color', value: 'yellow' }, 'active', { time: 0.1 });
      C.drawDot(g, ox + 220, oy + 260, { kind: 'animal', value: 'bird' }, 'active', { time: 0.1 });
      C.drawDot(g, ox + 320, oy + 260, null, 'done', { time: 0.1 });
      C.drawDust(g, ox + 480, oy + 260, 30, 1);
      C.drawLiveLine(g, ox + 60, oy + 340, ox + 600, oy + 320, { time: 0.9 });
    });
  });
  await p.screenshot({ path: path.join(out, 'pebble_dots.png') });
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
        subprocess.run(['node', js, OUT, out, os.path.join(ROOT, 'game', 'js')], check=True, env=env)


def main():
    tbl = write_coco()
    write('characters/hoopoe.svg', hoopoe(False))
    write('characters/hoopoe_happy.svg', hoopoe(True))
    write('characters/jerboa.svg', jerboa(False))
    write('characters/jerboa_jump.svg', jerboa(True))
    write('icon.svg', icon())
    for k, (pt, a) in tbl.items():
        print(f'{k:10s} hand={pt} angle={a}')
    if '--sheets' in sys.argv:
        sheets()


if __name__ == '__main__':
    main()
