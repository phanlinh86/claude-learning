// Contact sheets for Tuck's Egg Parade characters/items (QA only).
// Usage: node tools/art-characters/sheet.js [assetDir] [outDir] [small|big|strip|eggs|fairy|chick|all]
// Writes <outDir>/characters_<part>.png
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const G = (() => { const o = console.log; console.log = () => {}; try { return require('./gen.js'); } finally { console.log = o; } })();
const DIR = process.argv[2] || path.join(__dirname, '../../game/assets/default');
const OUTDIR = process.argv[3] || path.join(__dirname, '../../docs/art');
const uri = n => 'data:image/svg+xml;base64,' + fs.readFileSync(`${DIR}/${n}.svg`).toString('base64');
const TUCK = ['idle', 'happy', 'ouch', 'jump'].map(n => 'tuck_' + n);
const EGGS = ['egg_0', 'egg_1', 'egg_2', 'egg_3', 'egg_gold'];
const MISC = ['chick', 'chick_fly', 'fairy', 'fairy_wave', 'fairy_wing', 'nest'];
const HUD = ['heart_full', 'heart_empty', 'flip', 'songbar', 'puff'];
// in-game drawn sizes (DESIGN §4.1): [w, h]
const SIZE = { tuck: [64, 64], egg: [34, 34], egg_gold: [40, 40], chick: [40, 40], chick_fly: [40, 40], fairy: [64, 64], fairy_wave: [64, 64],
  fairy_wing: [40, 40], nest: [120, 75], heart_full: [28, 28], heart_empty: [28, 28], flip: [40, 40], songbar: [44, 44], puff: [48, 48], icon: [64, 64] };
const sz = n => SIZE[n] || SIZE[n.split('_')[0]];
const img = (n, s = 1, st = '') => { const [w, h] = sz(n); return `<img src="${uri(n)}" width="${w * s}" height="${h * s}" style="${st}">`; };
const FLOORS = [['ring', '#a9d98a'], ['brook', '#a8d6c6'], ['hollow', '#e6c98a'], ['glade', '#34477e'], ['dark', '#1f2430']];
const row = (bg, html, st = '') => `<div class="p" style="background:${bg};${st}">${html}</div>`;
const all = [...TUCK, ...EGGS, ...MISC, ...HUD];
const small = ([, bg]) => row(bg, all.map(n => img(n)).join('') + `<img src="${uri('icon')}" width="32" height="32"><img src="${uri('icon')}" width="64" height="64">`);
const big = ([, bg]) => row(bg, TUCK.map(n => img(n, 4)).join('')) + row(bg, EGGS.map(n => img(n, 4)).join(''))
  + row(bg, ['chick', 'chick_fly', 'fairy', 'fairy_wave', 'fairy_wing'].map(n => img(n, 4)).join('')) + row(bg, img('nest', 3) + HUD.map(n => img(n, 4)).join('') + `<img src="${uri('icon')}" width="256" height="256">`);
const dot = (x, y, c) => `<div style="position:absolute;left:${x - 4}px;top:${y - 4}px;width:8px;height:8px;border-radius:50%;background:${c};border:1px solid #fff"></div>`;
const hline = (y, w, c = '#f00a') => `<div style="position:absolute;left:0;top:${y}px;width:${w}px;border-top:1px dashed ${c}"></div>`;
const k = 3;
const strip = row('#a9d98a', TUCK.map(n => `<div style="position:relative"><img src="${uri(n)}" width="300" height="300" style="outline:1px dashed #0006">`
  + hline(G.BODY_CENTRE[1] * k, 300) + hline(G.FEET_Y * k, 300) + dot(G.BODY_CENTRE[0] * k, G.BODY_CENTRE[1] * k, 'red') + dot(G.HEAD_CENTRE[0] * k, G.HEAD_CENTRE[1] * k, 'blue') + '</div>').join(''))
  + row('#34477e', TUCK.map(n => `<img src="${uri(n)}" width="64" height="64" style="transform:scaleX(-1)">`).join('') + TUCK.map(n => img(n, 1.35)).join(''))
  + row('#a9d98a', EGGS.map(n => `<div style="position:relative"><img src="${uri(n)}" width="192" height="192" style="outline:1px dashed #0006">${dot(G.EGG_CENTRE[0] * 4, G.EGG_CENTRE[1] * 4, 'red')}</div>`).join(''));
// eggs: side by side on every floor + greyscale; a parade mock (Tuck + rocking eggs along a wavy path)
const parade = bg => row(bg, `<canvas class="par" width="1500" height="150"></canvas>`);
const eggs = FLOORS.map(([, bg]) => row(bg, EGGS.map(n => img(n)).join('') + EGGS.map(n => img(n, 2)).join('') + EGGS.map(n => img(n, 4)).join(''))).join('')
  + FLOORS.slice(0, 4).map(([, bg]) => row(bg, EGGS.map(n => img(n)).join('') + EGGS.map(n => img(n, 2)).join('') + EGGS.map(n => img(n, 4)).join(''), 'filter:grayscale(1)')).join('')
  + FLOORS.map(([, bg]) => parade(bg)).join('');
// fairy composed with a mirrored flapping wing at the attach point (as the renderer draws it)
const fairy = FLOORS.map(([, bg]) => row(bg, `<canvas class="fai" width="1500" height="300"></canvas>`)).join('');
const chick = FLOORS.map(([, bg]) => row(bg, `<canvas class="chk" width="1500" height="200"></canvas>`)).join('');
const css = `<style>body{margin:0;background:#777}.p{display:flex;flex-wrap:wrap;gap:12px;padding:10px;align-items:center}</style>`;
const script = `<script>(() => {
const SRC = ${JSON.stringify(Object.fromEntries([...TUCK, ...EGGS, 'fairy', 'fairy_wave', 'fairy_wing', 'chick', 'chick_fly', 'nest'].map(n => [n, uri(n)])))};
const WING_AT = ${JSON.stringify(G.WING_AT)}, ROOT = ${JSON.stringify(G.WING_ROOT)}, TIP = ${JSON.stringify(G.WAND_TIP)};
const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = s; });
const tint = (im, s, col) => { const c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d');
  g.drawImage(im, 0, 0, s, s); g.globalCompositeOperation = 'multiply'; g.fillStyle = col; g.fillRect(0, 0, s, s);
  g.globalCompositeOperation = 'destination-in'; g.drawImage(im, 0, 0, s, s); return c; };
window.done = (async () => {
  const I = {}; for (const [k, v] of Object.entries(SRC)) I[k] = await load(v);
  for (const cv of document.querySelectorAll('canvas.par')) {
    const g = cv.getContext('2d');
    const scene = (ox, oy, S, frame, kinds) => {
      const es = 34 * S / 64;
      kinds.forEach((kd, i) => {
        const x = ox - (i + 0.8) * es * 0.95, y = oy + S * 0.3 + Math.sin(i * 1.1) * es * 0.4, rock = Math.sin(i * 1.7) * 0.3;
        const n = kd === 'g' ? 'egg_gold' : 'egg_' + kd, d = kd === 'g' ? es * 40 / 34 : es;
        g.fillStyle = 'rgba(20,30,40,.18)'; g.beginPath(); g.ellipse(x, y + d * 0.42, d * 0.3, d * 0.08, 0, 0, 7); g.fill();
        g.save(); g.translate(x, y + d * 0.44); g.rotate(rock); g.drawImage(I[n], -d / 2, -d * 0.94, d, d); g.restore();
      });
      g.fillStyle = 'rgba(20,30,40,.2)'; g.beginPath(); g.ellipse(ox, oy + S * 0.4, S * 0.3, S * 0.07, 0, 0, 7); g.fill();
      g.drawImage(I[frame], ox - S / 2, oy - S * 0.54 + S * 0.0, S, S);
    };
    scene(330, 65, 64, 'tuck_idle', [0, 1, 2, 3, 'g', 0]);
    scene(700, 65, 64, 'tuck_happy', [3, 2, 1, 0, 2, 1]);
    scene(1400, 55, 100, 'tuck_jump', [1, 'g', 3, 0, 2]);
  }
  for (const cv of document.querySelectorAll('canvas.fai')) {
    const g = cv.getContext('2d');
    const lumi = (ox, oy, S, frame, flap) => {
      const s = S / 120, ws = 40 * S / 64, ax = ox + WING_AT[0] * s, ay = oy + WING_AT[1] * s;
      // far wing (normal orientation, behind, narrower) and near wing (mirrored → points up-left, behind her back)
      for (const [sx, a] of [[0.55 * flap, 0.75], [-flap, 1]]) {
        g.save(); g.globalAlpha = a; g.translate(ax, ay); g.scale(sx, 1); g.drawImage(I.fairy_wing, -ROOT[0] * ws / 64, -ROOT[1] * ws / 64, ws, ws); g.restore();
      }
      g.globalAlpha = 1; g.drawImage(I[frame], ox, oy, S, S);
      const t = TIP[frame]; g.fillStyle = 'red'; g.fillRect(ox + t[0] * s - 2, oy + t[1] * s - 2, 4, 4);
      g.fillStyle = 'blue'; g.fillRect(ax - 2, ay - 2, 4, 4);
    };
    lumi(20, 100, 64, 'fairy', 1); lumi(120, 100, 64, 'fairy', 0.45); lumi(220, 100, 64, 'fairy_wave', 1);
    lumi(360, 10, 260, 'fairy', 1); lumi(660, 10, 260, 'fairy_wave', 0.6);
    g.drawImage(I.nest, 960, 150, 120, 75); lumi(1040, 100, 64, 'fairy', 1); g.drawImage(I.nest, 1120, 20, 360, 225);
  }
  const TINTS = ['#ffc2d6', '#bfe2ff', '#dccbff', '#ffcfb2', '#ffd84a', '#ffffff'];
  for (const cv of document.querySelectorAll('canvas.chk')) {
    const g = cv.getContext('2d');
    TINTS.forEach((c, i) => { g.drawImage(tint(I.chick, 40, c), 20 + i * 50, 20, 40, 40); g.drawImage(tint(I.chick_fly, 40, c), 20 + i * 50, 80, 40, 40); });
    TINTS.forEach((c, i) => { g.drawImage(tint(I.chick, 160, c), 340 + i * 190, 0, 160, 160); });
  }
})();
})();</script>`;

(async () => {
  const which = process.argv[4] || 'all';
  const parts = { small: FLOORS.map(small).join(''), big: big(FLOORS[0]) + big(FLOORS[3]), strip, eggs, fairy, chick };
  fs.mkdirSync(OUTDIR, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1520, height: 400 } });
  p.on('pageerror', e => console.error('pageerror', e.message));
  const shots = which === 'all' ? Object.keys(parts) : [which];
  for (const name of shots) {
    await p.setContent(`<html><body>${css}${parts[name]}${script}</body></html>`);
    await p.evaluate(() => window.done);
    await p.waitForTimeout(300);
    const out = path.join(OUTDIR, `characters_${name}.png`);
    await p.screenshot({ path: out, fullPage: true });
    console.log(out);
  }
  await b.close();
})();
