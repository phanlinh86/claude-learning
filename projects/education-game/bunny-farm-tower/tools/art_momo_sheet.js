// Contact sheets for artist A's sprites (Momo, carrot, robin, sunflower, hen, icon).
// Usage: node tools/art_momo_sheet.js [outDir]   (default docs/art)
// Writes (PNG, each kept ≤ 400 KB):
//   momo_sheet.png     the 11 Momo frames at in-game size (300 px tall) + carrot 72 / robin 60 / sunflower / hen on light
//                      sky, sage grass and night; an anchor panel (red cross = feet (150,392), hold tips (290,190), jump
//                      paws (230,40), carrot bottom (40,86), robin feet (60,92), flower centre/bottom, hen feet (60,104)).
//   momo_sheet_3x.png  Momo frames at 3× on sky / grass / night (captured at 0.5 device scale → 1.5× pixels, palette-quantized), small sprites at 3×.
//   icon_sheet.png     icon at 60 / 180 / 512 px.
// Also prints each SVG's drawn bounding box and an overlay check: the body-base pixels (feet + lower torso band,
// outside the arms) must be identical in every standing frame.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const OUT = process.argv[2] || path.join(ROOT, 'docs/art');
fs.mkdirSync(OUT, { recursive: true });
const uri = rel => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, rel)).toString('base64');
const MOODS = ['idle', 'blink', 'talk', 'happy', 'cheer', 'think', 'oops', 'hold', 'blow', 'jump', 'full_wave'];
const MOMO = MOODS.map(m => `characters/momo_${m}.svg`);
const SMALL = [['characters/carrot.svg', 80, 90, 72], ['characters/bird.svg', 120, 100, 60], ['characters/bird_up.svg', 120, 100, 60],
  ['characters/flower.svg', 48, 48, 40], ['characters/hen.svg', 120, 110, 70]];
const BGS = {
  sky: 'linear-gradient(#8CCBF0,#E6F5FB)',
  grass: '#B9D39A',
  night: '#1E2A52',
};
const img = (rel, w, h, style = '') => `<img src="${uri(rel)}" width="${w}" height="${h}" style="${style}">`;
const panel = (bg, inner) => `<div class="p" style="background:${bg}">${inner}</div>`;
function anchor(rel, w, h, vw, pts) {
  const k = w / vw;
  const marks = pts.map(([x, y]) => `<div style="position:absolute;left:${x * k - 7}px;top:${y * k}px;width:14px;border-top:2px solid red"></div>
    <div style="position:absolute;left:${x * k}px;top:${y * k - 7}px;height:14px;border-left:2px solid red"></div>`).join('');
  return `<div style="position:relative">${img(rel, w, h, 'outline:1px dashed rgba(0,0,0,.35);background:rgba(255,255,255,.4)')}${marks}</div>`;
}
const css = `<style>body{margin:0;background:#666;width:max-content}.p{display:flex;flex-wrap:nowrap;gap:10px;padding:12px;align-items:flex-end}</style>`;

async function shot(b, html, file, width, scale = 1) {
  const p = await b.newPage({ viewport: { width, height: 400 }, deviceScaleFactor: scale });
  await p.setContent(`<html><body>${css}${html}</body></html>`);
  await p.waitForTimeout(300);
  const f = path.join(OUT, file);
  await p.screenshot({ path: f, fullPage: true });
  await p.close();
  if (fs.statSync(f).size > 400 * 1024) {   // keep sheets ≤ 400 KB: palette-quantize with Pillow
    require('child_process').execFileSync('python3', ['-c',
      'import sys;from PIL import Image;im=Image.open(sys.argv[1]).convert("RGB");im.quantize(256,method=2,dither=0).save(sys.argv[1],optimize=True)', f]);
  }
  console.log(f, Math.round(fs.statSync(f).size / 1024) + ' KB');
}

(async () => {
  const b = await chromium.launch();
  const H = 300, W = 225;
  let s = '';
  for (const bg of Object.values(BGS)) {
    s += panel(bg, MOMO.map(f => img(f, W, H)).join('') + SMALL.map(([f, , , w]) => img(f, w, w * (f.includes('carrot') ? 90 / 80 : f.includes('hen') ? 110 / 120 : f.includes('flower') ? 1 : 100 / 120))).join(''));
  }
  s += panel('#F6FAFF', MOMO.map(f => {
    const pts = [[150, 392]];
    if (f.includes('hold')) pts.push([290, 190]);
    if (f.includes('jump')) pts.push([230, 40]);
    return anchor(f, W, H, 300, pts);
  }).join('') + anchor(SMALL[0][0], 160, 180, 80, [[40, 86]]) + anchor(SMALL[1][0], 180, 150, 120, [[60, 92]]) +
    anchor(SMALL[3][0], 144, 144, 48, [[24, 20], [24, 46]]) + anchor(SMALL[4][0], 180, 165, 120, [[60, 104]]));
  await shot(b, s, 'momo_sheet.png', 3600, 1);

  let t = '';
  t += panel(BGS.sky, MOMO.slice(0, 4).map(f => img(f, 900, 1200)).join(''));
  t += panel(BGS.grass, MOMO.slice(4, 8).map(f => img(f, 900, 1200)).join(''));
  t += panel(BGS.night, MOMO.slice(8).map(f => img(f, 900, 1200)).join('') + '<div>' + SMALL.map(([f, w, h]) => img(f, w * 3, h * 3)).join('') + '</div>');
  await shot(b, t, 'momo_sheet_3x.png', 3700, 0.5);

  await shot(b, panel('#FFFFFF', img('icon.svg', 60, 60, 'border-radius:13px') + img('icon.svg', 180, 180, 'border-radius:40px') + img('icon.svg', 512, 512)), 'icon_sheet.png', 820, 0.75);

  const p = await b.newPage();
  for (const f of MOMO.concat(SMALL.map(x => x[0]), ['icon.svg'])) {
    await p.setContent(fs.readFileSync(path.join(A, f), 'utf8'));
    const bb = await p.evaluate(() => { const r = document.querySelector('svg').getBBox(); return [r.x, r.y, r.x + r.width, r.y + r.height].map(v => Math.round(v)); });
    console.log(f, 'bbox', bb.join(','));
  }
  // overlay check: body band y 330..400 for x in 118..186 (between the idle paws, below every face/arm pose)
  const px = await p.evaluate(async (srcs) => {
    const out = [];
    for (const src of srcs) {
      const im = new Image(); im.src = src; await im.decode();
      const c = document.createElement('canvas'); c.width = 300; c.height = 400;
      const g = c.getContext('2d'); g.drawImage(im, 0, 0);
      out.push(Array.from(g.getImageData(118, 330, 68, 70).data));
    }
    return out;
  }, MOMO.filter(f => !f.includes('jump')).map(uri));
  const ref = px[0];
  MOMO.filter(f => !f.includes('jump')).forEach((f, i) => {
    let diff = 0; for (let k = 0; k < ref.length; k++) if (Math.abs(ref[k] - px[i][k]) > 2) diff++;
    console.log('overlay', f, diff === 0 ? 'identical' : diff + ' differing channels');
  });
  await b.close();
})();
