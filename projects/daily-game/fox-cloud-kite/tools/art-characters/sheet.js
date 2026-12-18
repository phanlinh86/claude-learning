// Contact sheets for Fen's Kite Kingdom characters/items (QA only).
// Usage: node sheet.js [assetDir] [outDir] [small|big|strip|composed|grey|all]
// Writes <outDir>/characters_<part>.png
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const G = (() => { const o = console.log; console.log = () => {}; try { return require('./gen.js'); } finally { console.log = o; } })();
const DIR = process.argv[2] || path.join(__dirname, '../../game/assets/default');
const OUTDIR = process.argv[3] || path.join(__dirname, '../../docs/art');
const uri = n => 'data:image/svg+xml;base64,' + fs.readFileSync(`${DIR}/${n}.svg`).toString('base64');
const FOX = ['idle', 'happy', 'ouch', 'jump'].map(n => 'fox_' + n);
const GEMS = ['gem_0', 'gem_1', 'gem_2', 'gem_3'];
const HUD = ['heart_full', 'heart_empty', 'flip', 'songbar', 'puff', 'windsock'];
// in-game drawn sizes (DESIGN §4.1)
const SIZE = { fox: 64, gem: 34, heart_full: 28, heart_empty: 28, flip: 40, songbar: 44, icon: 64, breezy: 150, breezy_blow: 150, puff: 48, windsock: 84 };
const sz = n => SIZE[n] || SIZE[n.split('_')[0]];
const img = (n, s = 1, st = '') => { const w = sz(n); return `<img src="${uri(n)}" width="${w * s}" height="${w * s}" style="${st}">`; };
const SKIES = [['moon', '#9fa8e8'], ['mars', '#f3a99a'], ['saturn', '#efcf8a'], ['neptune', '#2f7f9a'], ['dark', '#1f2430']];
const row = (bg, html, st = '') => `<div class="p" style="background:${bg};${st}">${html}</div>`;
const small = ([, bg]) => row(bg, FOX.map(n => img(n)).join('') + GEMS.map(n => img(n)).join('') + HUD.map(n => img(n)).join('')
  + img('breezy') + img('breezy_blow') + `<img src="${uri('icon')}" width="32" height="32"><img src="${uri('icon')}" width="64" height="64">`);
const big = ([, bg]) => row(bg, FOX.map(n => img(n, 4)).join('')) + row(bg, GEMS.map(n => img(n, 4)).join('') + HUD.map(n => img(n, 3)).join(''))
  + row(bg, img('breezy', 2) + img('breezy_blow', 2) + `<img src="${uri('icon')}" width="256" height="256">`);
const dot = (x, y, c) => `<div style="position:absolute;left:${x - 4}px;top:${y - 4}px;width:8px;height:8px;border-radius:50%;background:${c};border:1px solid #fff"></div>`;
const k = 3; // 300 px frames
// the 4 fox frames as a strip with anchor dots + guide lines (cloud must match, jump only squashed)
const strip = row('#9fa8e8', FOX.map(n => `<div style="position:relative"><img src="${uri(n)}" width="300" height="300" style="outline:1px dashed #0006">`
  + [55, 92].map(y => `<div style="position:absolute;left:0;top:${y * k}px;width:300px;border-top:1px dashed #f00a"></div>`).join('')
  + dot(G.BODY_CENTRE[0] * k, G.BODY_CENTRE[1] * k, 'red') + dot(G.STRING_ANCHOR[0] * k, G.STRING_ANCHOR[1] * k, 'blue') + '</div>').join(''))
  + row('#9fa8e8', ['breezy', 'breezy_blow'].map(n => `<div style="position:relative"><img src="${uri(n)}" width="300" height="300" style="outline:1px dashed #0006">${dot(G.BREEZY_MOUTH[0] * 1.5, G.BREEZY_MOUTH[1] * 1.5, 'blue')}${dot(150, 165, 'red')}<div style="position:absolute;left:0;top:${190 * 1.5}px;width:300px;border-top:1px dashed red"></div></div>`).join('')
    + `<div style="position:relative"><img src="${uri('windsock')}" width="256" height="256" style="outline:1px dashed #0006">${dot(128, 224, 'red')}${dot(128, 60, 'blue')}</div>`
    + GEMS.map(n => `<div style="position:relative"><img src="${uri(n)}" width="144" height="144" style="outline:1px dashed #0006">${dot(72, 72, 'red')}${dot(G.GEM_CLIP[0] * 3, G.GEM_CLIP[1] * 3, 'blue')}</div>`).join(''));
// composed mock: Fen + 5 gems trailing on the kite string (as the renderer will draw it)
const composed = SKIES.map(([, bg]) => row(bg, `<canvas class="comp" width="1560" height="300"></canvas>`)).join('');
const grey = SKIES.slice(0, 4).map(([, bg]) => row(bg, `<div class="p" style="filter:grayscale(1);background:${bg}">${GEMS.map(n => img(n)).join('')}${GEMS.map(n => img(n, 2)).join('')}${img('fox_idle')}</div>`)).join('');
const css = `<style>body{margin:0;background:#777}.p{display:flex;flex-wrap:wrap;gap:12px;padding:10px;align-items:center}</style>`;
const script = `<script>(() => {
const SRC = ${JSON.stringify(Object.fromEntries([...FOX, ...GEMS].map(n => [n, uri(n)])))};
const ANC = ${JSON.stringify(G.STRING_ANCHOR)}, CLIP = ${JSON.stringify(G.GEM_CLIP)};
const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = s; });
window.done = (async () => {
  const I = {}; for (const [k, v] of Object.entries(SRC)) I[k] = await load(v);
  for (const cv of document.querySelectorAll('canvas.comp')) {
    const g = cv.getContext('2d');
    const scene = (ox, oy, S, frame, kinds) => {
      const s = S / 100, fx = ox, fy = oy, ax = fx + ANC[0] * s, ay = fy + ANC[1] * s, gs = 34 * S / 64;
      // gems trail to the lower-left along a wavy path
      const pts = kinds.map((_, i) => [fx + 20 * s - (i + 0.6) * gs * 0.95, ay + gs * 0.35 + Math.sin(i * 1.3 + 0.6) * gs * 0.35]);
      g.beginPath(); g.moveTo(ax, ay); pts.forEach(p => g.lineTo(p[0], p[1] - gs * 0.38));
      g.lineJoin = g.lineCap = 'round';
      g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 3.5 * S / 64; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2 * S / 64; g.stroke();
      pts.forEach((p, i) => { const im = I['gem_' + kinds[i]]; const c = gs / 48; g.drawImage(im, p[0] - CLIP[0] * c, p[1] - gs * 0.38 - CLIP[1] * c, gs, gs); });
      g.fillStyle = 'rgba(30,30,80,.18)'; g.beginPath(); g.ellipse(fx + 50 * s, fy + 96 * s, 30 * s, 6 * s, 0, 0, 7); g.fill();
      g.drawImage(I[frame], fx, fy, S, S);
    };
    scene(300, 110, 64, 'fox_idle', [0, 1, 2, 3, 0]);
    scene(600, 110, 64, 'fox_happy', [3, 2, 1, 0, 2]);
    scene(1290, 20, 256, 'fox_idle', [0, 1, 2, 3, 1]);
  }
})();
})();</script>`;

(async () => {
  const which = process.argv[4] || 'all';
  const parts = { small: SKIES.map(small).join(''), big: big(SKIES[0]) + big(SKIES[3]), strip, composed, grey };
  fs.mkdirSync(OUTDIR, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1600, height: 400 } });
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
