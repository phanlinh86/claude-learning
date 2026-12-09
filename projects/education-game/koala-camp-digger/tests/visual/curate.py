# Curated, downscaled report images: tests/out/visual/*.png -> docs/reports/visual/*.png (<= 15 files, palette PNG).
#   python3 tests/visual/curate.py   (after node tests/visual/screens.js)
import os
from PIL import Image
ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
OUT = os.path.join(ROOT, 'tests', 'out', 'visual'); REP = os.path.join(ROOT, 'docs', 'reports', 'visual')
os.makedirs(REP, exist_ok=True)
def load(n): return Image.open(os.path.join(OUT, n + '.png')).convert('RGB')
def row(names, h):
    ims = [load(n) for n in names]; ims = [i.resize((round(i.width * h / i.height), h)) for i in ims]
    o = Image.new('RGB', (sum(i.width for i in ims) + 4 * (len(ims) - 1), h), (34, 34, 34)); x = 0
    for i in ims: o.paste(i, (x, 0)); x += i.width + 4
    return o
def one(name, w):
    i = load(name); return i.resize((w, round(i.height * w / i.width)))
def save(img, name): img.quantize(colors=256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(os.path.join(REP, name + '.png'), optimize=True)
SHOTS = {
  '01-title-vi-logo-wrap': lambda: row(['ip-p-vi-01-title', 'se-p-vi-01-title', 'pad-p-vi-01-title', 'ip-p-en-01-title'], 560),
  '02-pounce-dive-on-dune-ip-p': lambda: one('ip-p-seq-pounce', 1100),
  '03-pounce-dive-on-dune-ip-l-pro-l': lambda: row(['ip-l-en-11c-dive', 'pro-l-vi-11-fullshelf', 'pad-l-vi-11c-dive'], 300),
  '04-chipmunk-on-horizon-ip-p': lambda: row(['ip-p-en-12-chipmunk', 'se-p-vi-12-chipmunk', 'ip-l-en-12-chipmunk'], 520),
  '05-moods-ip-p': lambda: row(['ip-p-mood0', 'ip-p-mood1', 'ip-p-mood2', 'ip-p-mood3', 'ip-p-mood3-shapes'], 560),
  '06-seq-whirl-fountain-float-oasis-ip-p': lambda: one('ip-p-seq-whirl-fountain-oasis', 1100),
  '07-seq-whirl-fountain-ip-l': lambda: one('ip-l-seq-whirl-fountain-oasis', 1100),
  '08-topics-age5-7-vi': lambda: row(['ip-p-vi-age5-letters', 'ip-p-vi-age6-lower', 'ip-p-vi-age6-initial', 'ip-p-vi-age6-add', 'ip-p-vi-age7-oddeven'], 560),
  '09-topics-age3-4-en': lambda: row(['ip-p-en-age3-colors', 'ip-p-en-age3-shapes', 'ip-p-en-age3-size', 'ip-p-en-age3-animals', 'ip-p-en-age4-count'], 560),
  '10-carpet-full-vs-bubble': lambda: row(['ip-p-vi-11-fullshelf', 'ip-l-vi-11-fullshelf', 'se-p-vi-11-fullshelf'], 420),
  '11-talk-done-vi': lambda: row(['ip-p-vi-14-talk', 'ip-p-vi-15-done', 'ip-l-vi-14-talk', 'ip-l-vi-15-done'], 420),
  '12-landscape-round-fountain-en': lambda: row(['ip-l-en-04-round', 'ip-l-en-09-fountain', 'pro-l-en-04-round'], 330),
  '13-robin-ip-l': lambda: one('ip-l-seq-robin', 1100),
  '14-night-landscape-pad': lambda: row(['ip-l-mood3', 'pad-p-mood3', 'pad-l-mood3-shapes'], 420),
}
for n, f in SHOTS.items():
    try: save(f(), n)
    except FileNotFoundError as e: print('skip', n, e)
print('\n'.join(sorted(os.listdir(REP))))
