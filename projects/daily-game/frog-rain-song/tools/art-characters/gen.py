#!/usr/bin/env python3
"""Character art for Plink's Rain Song.

Writes 100 % original, hand-authored SVG sprites into game/assets/default/.
Standard library only. Run:  python3 tools/art-characters/gen.py

Contract (docs/DESIGN.md section 4):
  frog_*.svg   viewBox 0 0 120 120, feet line y 112 (centre x 60), body centre (60,72), faces right
  note_*.svg   viewBox 0 0 64 64, centre (32,32)
  heart_*.svg  viewBox 0 0 64 56
  duck_*.svg   viewBox 0 0 90 80, waterline y 62
  icon.svg     viewBox 0 0 256 256
"""
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'game', 'assets', 'default'))

# ---------------------------------------------------------------- palette
P = {
    # Plink's skin
    'skin': '#8CD650', 'skinSh': '#6DB83A', 'skinLn': '#3F7F1F', 'skinHi': '#C9F08E',
    # raincoat
    'coat': '#FFD233', 'coatSh': '#F0AE14', 'coatLn': '#B87A08', 'coatHi': '#FFF0A0',
    # boots
    'boot': '#FF6236', 'bootSh': '#DE4620', 'bootLn': '#A8361A', 'bootHi': '#FFB08F',
    # face
    'eye': '#FFFFFF', 'pupil': '#24364A', 'mouth': '#356B17', 'cheek': '#FF8FB0', 'tongue': '#FF7A93',
    # water
    'drop': '#7FD3F2', 'dropLn': '#2E8FBF',
    # leaf umbrella
    'leaf': '#4FB35A', 'leafSh': '#3A9446', 'leafLn': '#24662E', 'stem': '#7A5A2E',
    # notes
    'blue': '#35A8F2', 'blueLn': '#1667A8', 'blueHi': '#A9DDFF',
    'pink': '#FF4FA0', 'pinkLn': '#B01E68', 'pinkHi': '#FFB3D6',
    'violet': '#9A5BEF', 'violetLn': '#5A2BA8', 'violetHi': '#D5BCFF',
    # hearts
    'pad': '#5CC24A', 'padSh': '#43A336', 'padLn': '#2B7424', 'padHi': '#C8F2A6',
    'padE': '#E9F2E2', 'padELn': '#A7BC9C',
    # duck
    'duck': '#FFD84D', 'duckSh': '#F2B925', 'duckLn': '#C08A10', 'beak': '#FF9A3C', 'beakLn': '#C0631A',
    # icon badge
    'badge': '#5AAAE6', 'badgeSh': '#418CCC', 'badgeLn': '#2A64A0', 'badgeHi': '#BFE3FF',
}

SW = 4  # outline width


def svg(vb, body):
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="%s" width="%s" height="%s">\n%s\n</svg>\n'
            % (vb, vb.split()[2], vb.split()[3], body))


def g(content, transform=None, opacity=None):
    a = ''
    if transform:
        a += ' transform="%s"' % transform
    if opacity is not None:
        a += ' opacity="%s"' % opacity
    return '<g%s>%s</g>' % (a, content)


def st(fill, line, sw=SW):
    s = 'fill="%s"' % fill
    if line:
        s += ' stroke="%s" stroke-width="%s" stroke-linejoin="round" stroke-linecap="round"' % (line, sw)
    return s


def path(d, fill, line=None, sw=SW, extra=''):
    return '<path d="%s" %s%s/>' % (d, st(fill, line, sw), extra)


def ell(cx, cy, rx, ry, fill, line=None, sw=SW, extra=''):
    return '<ellipse cx="%g" cy="%g" rx="%g" ry="%g" %s%s/>' % (cx, cy, rx, ry, st(fill, line, sw), extra)


def circ(cx, cy, r, fill, line=None, sw=SW, extra=''):
    return '<circle cx="%g" cy="%g" r="%g" %s%s/>' % (cx, cy, r, st(fill, line, sw), extra)


def line(d, color, sw=SW):
    return '<path d="%s" fill="none" stroke="%s" stroke-width="%s" stroke-linecap="round" stroke-linejoin="round"/>' % (d, color, sw)


# ================================================================ PLINK
# Shared geometry (all poses): coat torso, head in hood. Only legs, arms,
# face and hood details change between poses.

def boot(x, y, flip=False, angle=0):
    """A rain boot whose sole bottom (outer edge) sits at y, heel at x, toe to the right."""
    s = y - SW / 2  # stroke centre of the sole
    d = ('M%g,%g L%g,%g Q%g,%g %g,%g L%g,%g Q%g,%g %g,%g Q%g,%g %g,%g L%g,%g Z'
         % (x, s - 18, x, s - 3, x, s, x + 3, s, x + 25, s, x + 29, s, x + 28, s - 5,
            x + 27, s - 10, x + 17, s - 11, x + 16, s - 18))
    out = path(d, P['boot'], P['bootLn'])
    out += path('M%g,%g L%g,%g Q%g,%g %g,%g L%g,%g Z' % (x + 2, s - 2, x + 26, s - 2, x + 27, s - 4, x + 26, s - 5, x + 2, s - 5), P['bootSh'])
    out += line('M%g,%g L%g,%g' % (x + 4, s - 14, x + 4, s - 9), P['bootHi'], 3)
    # cuff
    out += path('M%g,%g L%g,%g L%g,%g L%g,%g Z' % (x - 2, s - 21, x + 18, s - 21, x + 18, s - 15, x - 2, s - 15), P['boot'], P['bootLn'])
    tr = []
    if angle:
        tr.append('rotate(%g %g %g)' % (angle, x + 8, s - 10))
    if flip:
        tr.append('translate(%g 0) scale(-1 1)' % (2 * x + 14))
    return g(out, ' '.join(tr) if tr else None)


def coat(squash=1.0):
    """A-line raincoat torso. Bottom hem y 102 (before squash)."""
    out = path('M47,54 C40,68 35,82 33,93 Q32,98 38,98 L84,98 Q90,98 89,93 C87,82 83,68 77,54 Z',
               P['coat'], P['coatLn'])
    # left-side shadow + hem shadow
    out += path('M45,62 C40,72 37,84 36,94 L47,94 C46,84 46,72 49,62 Z', P['coatSh'])
    out += path('M37,94 L85,94 L86,96 L36,96 Z', P['coatSh'])
    # front placket + buttons
    out += line('M74,66 C76,76 77,86 78,95', P['coatLn'], 3)
    out += circ(70, 75, 3, P['coatHi'], P['coatLn'], 2)
    out += circ(72, 86, 3, P['coatHi'], P['coatLn'], 2)
    # little pocket
    out += line('M50,84 L60,84', P['coatLn'], 3)
    if squash != 1:
        return g(out, 'translate(0 104) scale(%g %g) translate(0 -104)' % (1 / squash ** 0.5, squash))
    return out


def sleeve_arm(sx, sy, hx, hy):
    """Yellow sleeve from shoulder (sx,sy) to wrist, green hand at (hx,hy)."""
    out = line('M%g,%g L%g,%g' % (sx, sy, hx, hy), P['coatLn'], 15)
    out += line('M%g,%g L%g,%g' % (sx, sy, hx, hy), P['coat'], 8)
    out += circ(hx, hy, 6.5, P['skin'], P['skinLn'], 3.5)
    return out


def hood_back(dy=0):
    """The hood shape behind the head (frames the face on the left and top)."""
    d = ('M%g,%g C%g,%g %g,%g %g,%g C%g,%g %g,%g %g,%g C%g,%g %g,%g %g,%g Z'
         % (34, 66 + dy, 18, 54 + dy, 22, 18 + dy, 54, 14 + dy,
            74, 11 + dy, 94, 20 + dy, 96, 36 + dy,
            90, 54 + dy, 62, 70 + dy, 34, 66 + dy))
    out = path(d, P['coat'], P['coatLn'])
    out += path('M%g,%g C%g,%g %g,%g %g,%g C%g,%g %g,%g %g,%g Z'
                % (30, 60 + dy, 22, 48 + dy, 25, 30 + dy, 34, 22 + dy, 30, 34 + dy, 30, 48 + dy, 38, 62 + dy), P['coatSh'])
    return out


def head(dy=0):
    out = ell(64, 46 + dy, 30, 22, P['skin'], P['skinLn'])
    out += path('M%g,%g Q%g,%g %g,%g Q%g,%g %g,%g Z' % (44, 58 + dy, 64, 70 + dy, 88, 56 + dy, 66, 63 + dy, 44, 58 + dy), P['skinSh'])
    return out


def hood_brim(dy=0):
    """The front rim of the hood over the forehead."""
    d = ('M%g,%g C%g,%g %g,%g %g,%g C%g,%g %g,%g %g,%g C%g,%g %g,%g %g,%g C%g,%g %g,%g %g,%g Z'
         % (35, 50 + dy, 32, 28 + dy, 52, 15 + dy, 70, 16 + dy,
            84, 17 + dy, 95, 23 + dy, 97, 31 + dy,
            90, 27 + dy, 80, 24 + dy, 68, 25 + dy,
            54, 26 + dy, 42, 34 + dy, 35, 50 + dy))
    out = path(d, P['coat'], P['coatLn'])
    out += path('M%g,%g C%g,%g %g,%g %g,%g' % (46, 24 + dy, 54, 19 + dy, 62, 18 + dy, 70, 18 + dy), 'none', P['coatHi'], 3)
    # seam on the hood
    out += line('M%g,%g C%g,%g %g,%g %g,%g' % (30, 46 + dy, 32, 30 + dy, 44, 20 + dy, 58, 16 + dy), P['coatLn'], 2.5)
    return out


def eyes(kind, dy=0):
    """Two big eyes on the front of the face. Facing right: pupils look right."""
    out = ''
    L, R = (57, 41 + dy), (80, 40 + dy)
    if kind in ('open', 'wide', 'puff'):
        r = 11 if kind != 'wide' else 12
        for (x, y) in (L, R):
            out += circ(x, y, r, P['eye'], P['skinLn'])
            py = y + (1 if kind != 'wide' else 0)
            pr = 6.5 if kind != 'wide' else 7
            out += circ(x + 2, py, pr, P['pupil'])
            out += circ(x + 4, py - 3, 2.8, '#FFFFFF')
            out += circ(x - 0.5, py + 3, 1.3, '#FFFFFF')
    elif kind == 'happy':  # closed happy arcs
        for (x, y) in (L, R):
            out += line('M%g,%g Q%g,%g %g,%g' % (x - 7, y + 2, x, y - 7, x + 7, y + 2), P['mouth'], 4)
    elif kind == 'dizzy':
        for (x, y) in (L, R):
            out += circ(x, y, 11, P['eye'], P['skinLn'])
            out += line('M%g,%g A5,5 0 1 1 %g,%g A3,3 0 1 1 %g,%g A1.4,1.4 0 1 1 %g,%g'
                        % (x - 5, y, x + 5, y, x - 1, y, x + 1.6, y), P['pupil'], 2.4)
    elif kind == 'sleep':
        for (x, y) in (L, R):
            out += line('M%g,%g Q%g,%g %g,%g' % (x - 7, y - 1, x, y + 6, x + 7, y - 1), P['mouth'], 4)
    return out


def mouth(kind, dy=0):
    if kind == 'smile':
        out = line('M%g,%g Q%g,%g %g,%g' % (66, 55 + dy, 77, 63 + dy, 88, 53 + dy), P['mouth'], 3.5)
    elif kind == 'open':
        out = path('M%g,%g Q%g,%g %g,%g Q%g,%g %g,%g Z' % (66, 54 + dy, 78, 54 + dy, 89, 51 + dy, 80, 68 + dy, 66, 54 + dy), P['mouth'], P['mouth'], 3)
        out += path('M%g,%g Q%g,%g %g,%g Q%g,%g %g,%g Z' % (71, 60 + dy, 77, 57 + dy, 83, 59 + dy, 78, 66 + dy, 71, 60 + dy), P['tongue'])
    elif kind == 'puff':
        out = circ(78, 58 + dy, 3.2, P['mouth'])
    elif kind == 'wobble':
        out = line('M%g,%g q3,-3 5,0 t5,0 t5,0 t5,0' % (67, 58 + dy), P['mouth'], 3)
    elif kind == 'sleep':
        out = line('M%g,%g Q%g,%g %g,%g' % (70, 57 + dy, 76, 60 + dy, 82, 57 + dy), P['mouth'], 3)
    else:
        out = ''
    return out


def cheeks(dy=0, big=False):
    if big:
        return ell(90, 54 + dy, 7, 6, P['cheek'], None, extra=' opacity="0.9"') + ell(48, 54 + dy, 5, 4.5, P['cheek'], extra=' opacity="0.8"')
    return ell(89, 52 + dy, 5, 3.5, P['cheek'], extra=' opacity="0.85"') + ell(48, 53 + dy, 4, 3, P['cheek'], extra=' opacity="0.7"')


def raindrop(x, y, s=1.0):
    d = 'M%g,%g C%g,%g %g,%g %g,%g A%g,%g 0 1 1 %g,%g C%g,%g %g,%g %g,%g Z' % (
        x, y - 7 * s, x + 1 * s, y - 4 * s, x + 4 * s, y - 1 * s, x + 4 * s, y + 1.5 * s,
        4 * s, 4 * s, x - 4 * s, y + 1.5 * s, x - 4 * s, y - 1 * s, x - 1 * s, y - 4 * s, x, y - 7 * s)
    return path(d, P['drop'], P['dropLn'], 2) + circ(x - 1.4 * s, y + 0.5 * s, 1.2 * s, '#FFFFFF')


def upper(eye='open', mth='smile', cheek=True, dy=0, big_cheek=False):
    out = hood_back(dy) + head(dy) + hood_brim(dy)
    if cheek:
        out += cheeks(dy, big_cheek)
    out += eyes(eye, dy) + mouth(mth, dy)
    return out


def frog_sit():
    out = boot(38, 112) + boot(58, 112)
    out += sleeve_arm(46, 66, 38, 86)          # back arm
    out += coat()
    out += sleeve_arm(74, 66, 84, 86)          # front arm resting
    out += upper('open', 'smile')
    return out


def frog_crouch():
    # body squashed 14 % toward the feet; boots splay a little wider
    out = boot(34, 112) + boot(62, 112)
    body = sleeve_arm(46, 66, 36, 88) + coat() + sleeve_arm(74, 66, 88, 88) + upper('open', 'smile')
    out += g(body, 'translate(60 112) scale(1.08 0.86) translate(-60 -112)')
    return out


def leg(hip, knee, foot, back=True):
    w = line('M%g,%g L%g,%g L%g,%g' % (hip + knee + foot), P['skinLn'], 15)
    w += line('M%g,%g L%g,%g L%g,%g' % (hip + knee + foot), P['skin'], 8)
    return w


def boot_at(fx, fy, angle):
    """Boot whose cuff top-centre is at (fx, fy), rotated by angle (deg, + = toe tips down)."""
    return g(boot(fx - 8, fy + 23), 'rotate(%g %g %g)' % (angle, fx, fy))


def frog_jump():
    # legs stretched back-down, arms forward/up, joyful face
    out = leg((52, 88), (44, 94), (38, 94))
    out += boot_at(38, 88, 42)
    out += leg((66, 90), (60, 96), (56, 96))
    out += boot_at(58, 90, 26)
    out += sleeve_arm(48, 64, 32, 50)          # back arm up
    out += coat()
    out += sleeve_arm(74, 64, 98, 46)          # front arm forward/up
    out += upper('wide', 'open')
    return out


def frog_fall():
    # legs reaching down, arms out for balance, cheeks puffed
    out = leg((46, 92), (34, 94), (28, 90))
    out += boot_at(28, 89, 0)
    out += leg((74, 92), (86, 94), (90, 90))
    out += boot_at(90, 89, 0)
    out += sleeve_arm(46, 64, 18, 62)          # back arm out
    out += coat()
    out += sleeve_arm(76, 64, 104, 60)         # front arm out
    out += upper('puff', 'puff', big_cheek=True)
    return out


def frog_splash():
    out = boot(38, 112) + boot(58, 112)
    out += sleeve_arm(46, 66, 32, 80)
    out += coat()
    # wet streaks on the coat
    out += line('M54,70 L54,80', P['coatHi'], 3) + line('M62,76 L62,84', P['coatHi'], 3)
    out += sleeve_arm(74, 66, 90, 80)
    out += upper('dizzy', 'wobble')
    # little water drops on the hood + one falling
    out += raindrop(40, 20) + raindrop(62, 12, 0.9) + raindrop(86, 18) + raindrop(24, 44, 0.8) + raindrop(100, 40, 0.8)
    return out


def frog_sleep():
    # curled up: hood pulled over the eyes, holding a leaf umbrella
    out = boot(36, 112, angle=-6) + boot(56, 112)
    out += coat()
    # leaf umbrella: stem in the front hand, leaf canopy above
    out += line('M92,98 L92,22', P['stem'], 4)
    out += line('M92,98 q0,6 -5,6', P['stem'], 4)
    out += path('M58,26 C60,6 92,-2 118,12 C114,16 110,20 112,26 C104,22 98,22 94,26 '
                'C88,20 80,20 76,26 C70,20 64,21 58,26 Z', P['leaf'], P['leafLn'])
    out += path('M62,24 C66,14 82,8 96,8 C84,12 74,18 68,24 Z', P['leafSh'])
    out += line('M92,22 C92,16 96,10 104,8', P['leafLn'], 2.5)
    rest_from = len(out)
    out += sleeve_arm(76, 72, 90, 92)
    dy = 6
    up = hood_back(dy) + head(dy)
    up += cheeks(dy) + mouth('sleep', dy)
    # hood pulled down over the eyes
    d = ('M%g,%g C%g,%g %g,%g %g,%g C%g,%g %g,%g %g,%g C%g,%g %g,%g %g,%g C%g,%g %g,%g %g,%g Z'
         % (36, 54 + dy, 32, 30 + dy, 54, 20 + dy, 70, 21 + dy,
            84, 22 + dy, 95, 28 + dy, 95, 44 + dy,
            88, 46 + dy, 78, 48 + dy, 68, 47 + dy,
            56, 46 + dy, 44, 48 + dy, 36, 54 + dy))
    up += path(d, P['coat'], P['coatLn'])
    up += line('M%g,%g C%g,%g %g,%g %g,%g' % (46, 29 + dy, 54, 24 + dy, 62, 23 + dy, 70, 23 + dy), P['coatHi'], 3)
    up += line('M%g,%g C%g,%g %g,%g %g,%g' % (30, 46 + dy, 32, 30 + dy, 44, 20 + dy, 58, 16 + dy), P['coatLn'], 2.5)
    # sleepy closed eye hint just under the hood rim
    up += line('M%g,%g Q%g,%g %g,%g' % (72, 51 + dy, 78, 55 + dy, 84, 51 + dy), P['mouth'], 3)
    out += up
    return out


# ================================================================ NOTES
def halo(tint):
    return circ(32, 32, 30, tint, extra=' opacity="0.28"') + circ(32, 32, 25, '#FFFFFF', extra=' opacity="0.30"')


def rimmed(shape_fn, fill, ln):
    """Draw shape with a white rim (wide white stroke) underneath the coloured outline."""
    return shape_fn('#FFFFFF', '#FFFFFF', 11) + shape_fn(fill, ln, SW)


def note_eighth():
    c, ln, hi = P['blue'], P['blueLn'], P['blueHi']

    def shp(f, l, w):
        head_ = ell(24, 45, 10.5, 8, f, l, w, ' transform="rotate(-20 24 45)"')
        stem = path('M30,43 L30,13 Q30,9 34,10 C43,13 50,20 48,32 C46,27 42,24 37,23 L37,43 Z', f, l, w)
        return stem + head_
    out = halo(hi) + rimmed(shp, c, ln)
    out += ell(20, 42, 3.5, 2.2, hi, extra=' transform="rotate(-20 20 42)"')
    return svg('0 0 64 64', out)


def note_beamed():
    c, ln, hi = P['pink'], P['pinkLn'], P['pinkHi']

    def shp(f, l, w):
        beam = path('M18,17 L49,10 L49,40 L42,40 L42,19 L25,23 L25,46 L18,46 Z', f, l, w)
        heads = (ell(15, 47, 9, 7, f, l, w, ' transform="rotate(-20 15 47)"')
                 + ell(39, 41, 9, 7, f, l, w, ' transform="rotate(-20 39 41)"'))
        return beam + heads
    out = halo(hi) + rimmed(shp, c, ln)
    out += path('M24,16 L44,12 L44,14 L24,18 Z', hi)
    out += ell(12, 45, 3, 2, hi, extra=' transform="rotate(-20 12 45)"')
    out += ell(36, 39, 3, 2, hi, extra=' transform="rotate(-20 36 39)"')
    return svg('0 0 64 64', out)


def note_quarter():
    c, ln, hi = P['violet'], P['violetLn'], P['violetHi']

    def shp(f, l, w):
        stem = path('M34,44 L34,10 L41,10 L41,44 Z', f, l, w)
        head_ = ell(29, 45, 12, 9, f, l, w, ' transform="rotate(-20 29 45)"')
        return stem + head_
    out = halo(hi) + rimmed(shp, c, ln)
    out += ell(25, 42, 4, 2.5, hi, extra=' transform="rotate(-20 25 42)"')
    out += line('M37.5,15 L37.5,30', hi, 2.5)
    return svg('0 0 64 64', out)


# ================================================================ HEARTS (lily-pad hearts)
HEART = 'M32,52 C20,44 6,34 6,20 C6,10 13,4 21,4 C26,4 30,7 32,11 C34,7 38,4 43,4 C51,4 58,10 58,20 C58,34 44,44 32,52 Z'


def heart_full():
    out = path(HEART, P['pad'], P['padLn'])
    out += path('M32,52 C22,45 12,37 9,28 C18,36 26,40 32,42 C38,40 46,36 55,28 C52,37 42,45 32,52 Z', P['padSh'])
    # lily-pad veins from the notch
    for d in ('M32,14 L32,44', 'M32,22 L18,14', 'M32,22 L46,14', 'M32,32 L14,28', 'M32,32 L50,28'):
        out += line(d, P['padSh'], 2.5)
    out += path('M14,14 C16,9 21,8 24,10 C20,11 17,14 16,18 Z', P['padHi'])
    out += circ(46, 11, 2.5, P['padHi'])
    return svg('0 0 64 56', out)


def heart_empty():
    out = path(HEART, P['padE'], P['padELn'], extra=' opacity="0.9"')
    out += line('M32,16 L32,42', P['padELn'], 2)
    out += line('M32,24 L20,17 M32,24 L44,17', P['padELn'], 2)
    return svg('0 0 64 56', out)


# ================================================================ DUCK
def duck(frame):
    tilt = 0 if frame == 0 else -10
    bob = 0 if frame == 0 else 2
    # body (bottom hidden below the waterline y 62 by water; drawn down to ~70)
    body = path('M14,50 C10,40 16,34 26,36 C36,38 46,40 58,40 C70,40 76,48 74,58 C72,68 60,72 44,72 '
                'C28,72 16,64 14,50 Z', P['duck'], P['duckLn'])
    body += path('M20,60 C30,68 56,70 70,60 C66,68 56,72 44,72 C30,72 22,68 20,60 Z', P['duckSh'])
    # tail flick
    body += path('M16,46 C10,42 8,36 10,32 C14,36 18,38 22,40 Z', P['duck'], P['duckLn'])
    # wing
    body += path('M32,48 C38,44 50,44 54,50 C50,56 40,58 32,54 Z', P['duckSh'], P['duckLn'], 3)
    # head
    hd = circ(62, 28, 14, P['duck'], P['duckLn'])
    hd += path('M72,30 C80,28 86,30 86,33 C86,36 80,38 72,36 Z', P['beak'], P['beakLn'], 3)
    hd += circ(66, 24, 3.4, P['pupil']) + circ(67.2, 22.8, 1.2, '#FFFFFF')
    hd += ell(60, 32, 3.5, 2.5, P['cheek'], extra=' opacity="0.8"')
    hd += path('M58,15 C57,9 62,8 63,13 C64,9 69,10 66,15 Z', P['duck'], P['duckLn'], 2.5)  # tuft
    hd += path('M54,20 C56,17 59,16 61,16', 'none', '#FFF3B8', 2.5)
    out = g(body + g(hd, 'rotate(%g 62 38)' % tilt), 'translate(0 %g)' % bob)
    # little ripple at the waterline
    out += line('M8,62 q6,-3 12,0 M68,62 q6,-3 12,0', '#FFFFFF', 2.5)
    return svg('0 0 90 80', out)


# ================================================================ ICON
def icon():
    out = circ(128, 128, 118, P['badge'], P['badgeLn'], 8)
    out += path('M40,190 A110,110 0 0 0 216,190 A118,118 0 0 1 40,190 Z', P['badgeSh'])
    out += circ(128, 128, 100, 'none', P['badgeHi'], 3, ' opacity="0.6"')
    # raindrops on the rim

    for i in range(10):
        a = math.radians(-90 + i * 36 + 18)
        x, y = 128 + 106 * math.cos(a), 128 + 106 * math.sin(a)
        out += raindrop(x, y, 1.3)
    # Plink's head in the hood, scaled up from the sprite
    head_svg = hood_back() + head() + hood_brim() + cheeks() + eyes('open') + mouth('open')
    out += g(head_svg, 'translate(124 140) scale(2.05) translate(-58 -42)')
    # pink note top-right
    nshape = lambda f, l, w: (path('M18,17 L49,10 L49,40 L42,40 L42,19 L25,23 L25,46 L18,46 Z', f, l, w)
                              + ell(15, 47, 9, 7, f, l, w, ' transform="rotate(-20 15 47)"')
                              + ell(39, 41, 9, 7, f, l, w, ' transform="rotate(-20 39 41)"'))
    note = rimmed(nshape, P['pink'], P['pinkLn'])
    out += g(note, 'translate(160 22) scale(1.15)')
    return svg('0 0 256 256', out)


def main():
    os.makedirs(OUT, exist_ok=True)
    frogs = {'sit': frog_sit, 'crouch': frog_crouch, 'jump': frog_jump,
             'fall': frog_fall, 'splash': frog_splash, 'sleep': frog_sleep}
    files = {}
    for k, fn in frogs.items():
        files['frog_%s.svg' % k] = svg('0 0 120 120', fn())
    files['note_eighth.svg'] = note_eighth()
    files['note_beamed.svg'] = note_beamed()
    files['note_quarter.svg'] = note_quarter()
    files['heart_full.svg'] = heart_full()
    files['heart_empty.svg'] = heart_empty()
    files['duck_0.svg'] = duck(0)
    files['duck_1.svg'] = duck(1)
    files['icon.svg'] = icon()
    for name, data in files.items():
        with open(os.path.join(OUT, name), 'w') as f:
            f.write(data)
    print('wrote %d files to %s' % (len(files), OUT))


if __name__ == '__main__':
    main()
