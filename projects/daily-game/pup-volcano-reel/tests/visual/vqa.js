// Visual QA numbers (run after capture.js): HUD geometry overlaps from out/geo.json and apple-vs-water contrast
// from the per-floor close-up crops. Prints a table; used for docs/reports/visual.md.
// Run:  node tests/visual/vqa.js
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const OUT = path.resolve(__dirname, 'out');
const geo = JSON.parse(fs.readFileSync(path.join(OUT, 'geo.json')));
const hit = (a, b, pad = 0) => a && b && a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;
const gap = (a, b) => Math.round(Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w), b.y - (a.y + a.h), a.y - (b.y + b.h)));
const lines = [];
for (const [k, g0] of Object.entries(geo)) {
  const g = g0.info || g0; if (!g.gauge) continue;
  const els = { plate: g.plate, pill: g.pill, gauge: g.gauge, column: g.column, hero: g.hero, basket: g.basket };
  g.btns.forEach(b => { els['btn:' + b.id] = b; });
  const names = Object.keys(els), out = [];
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
    const a = els[names[i]], b = els[names[j]]; if (!a || !b) continue;
    if ((names[i] === 'hero' && names[j] === 'basket') || (names[i] === 'column' && /hero|basket/.test(names[j]))) continue;
    const d = gap(a, b); if (d < 6) out.push(`${names[i]}×${names[j]} gap ${d}`);
  }
  // off-screen
  for (const n of names) { const a = els[n]; if (a && (a.x < g.ins.left - 1 || a.y < g.ins.top - 1 || a.x + a.w > g.VW - g.ins.right + 1)) out.push(`${n} off-screen/inset (${Math.round(a.x)},${Math.round(a.y)},${Math.round(a.w)}×${Math.round(a.h)})`); }
  if (g.reel) { const [cx, cy, R] = g.reel; const rr = { x: cx - R - 16, y: cy - R - 42, w: 2 * R + 32, h: R + 86 }; const hk = { x: g.hook.x - 20, y: g.hook.y - 20, w: 40, h: 40 }; if (hit(rr, hk)) out.push('reel meter covers the claw'); }
  lines.push(`${k} (VW ${g.VW}×${g.VH}, px ${g.px && g.px.toFixed(2)}): ${out.length ? out.join('; ') : 'ok'}`);
}
console.log('--- geometry (logical px; gap < 6 flagged) ---\n' + lines.join('\n'));
const PY = String.raw`
import sys, os
from PIL import Image
out = sys.argv[1]
def lum(c):
    def f(v):
        v /= 255; return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    r, g, b = c; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
def cr(a, b):
    la, lb = lum(a), lum(b); return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)
def mean(im, x, y, r):
    px = [im.getpixel((i, j)) for i in range(max(0, x - r), min(im.width, x + r)) for j in range(max(0, y - r), min(im.height, y + r))]
    return tuple(sum(p[k] for p in px) // len(px) for k in range(3))
def hue(c):
    import colorsys; h, s, v = colorsys.rgb_to_hsv(*[x / 255 for x in c]); return round(h * 360), round(s, 2), round(v, 2)
for v in ['d960', 'p390']:
    for z in range(4):
        f = os.path.join(out, f'{v}_level{z}_close.png')
        if not os.path.exists(f): continue
        im = Image.open(f).convert('RGB'); k = im.width / (5 * 70 + 30)
        row = []
        for i, t in enumerate(['red', 'green', 'yellow', 'gold', 'crab']):
            x, y = int((45 + i * 70) * k), int(45 * k)
            a = mean(im, x, y + int(2 * k), int(6 * k)); w = mean(im, x, y + int(40 * k), int(4 * k))
            row.append(f'{t} {cr(a, w):.2f} h{hue(a)[0]}')
        print(f'{v} level{z}: ' + ' | '.join(row))
`;
console.log('--- apple centre vs water just below its bubble (WCAG contrast, hue of apple) ---');
execFileSync('python3', ['-I', '-c', PY, OUT], { stdio: 'inherit' });
