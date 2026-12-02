// Contact sheet for Kiko's Volcano Lagoon characters/items (QA only).
// Usage: node sheet.js [assetDir] [outDir] [small|big|anchors|composed|grey|all]
// Writes <outDir>/characters_<part>.png (and characters_sheet.png for "all").
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { FLOWER, BODY_CENTRE, CRATER } = (() => { const o = console.log; console.log = () => {}; try { return require('./gen.js'); } finally { console.log = o; } })();
const DIR = process.argv[2] || path.join(__dirname, '../../game/assets/default');
const OUTDIR = process.argv[3] || path.join(__dirname, '../../tests/out/art');
const uri = n => 'data:image/svg+xml;base64,' + fs.readFileSync(`${DIR}/${n}.svg`).toString('base64');
const OT = ['idle', 'happy', 'ouch', 'jump'].map(n => 'otter_' + n);
const STARS = ['star_0', 'star_1', 'star_2', 'star_3'];
const STAR_HEX = ['#ff6f9a', '#ffd23f', '#b48cff', '#8fe05a'];
const HUD = ['flower', 'heart_full', 'heart_empty', 'flip', 'songbar', 'smoke'];
// in-game drawn sizes (DESIGN §4.1)
const SIZE = { otter: 64, star: 34, flower: 20, heart_full: 28, heart_empty: 28, flip: 40, songbar: 44, icon: 64, volcano: 150, volcano_snow: 150, smoke: 48 };
const sz = n => SIZE[n] || SIZE[n.split('_')[0]];
const img = (n, s = 1, st = '') => { const w = sz(n); return `<img src="${uri(n)}" width="${w * s}" height="${w * s}" style="${st}">`; };
const WATER = [['sunny', '#3fc6c9'], ['rain', '#2a8f9a'], ['wind', '#2f9c8c'], ['snow', '#1f6f78']];
const BGS = [['light', '#f4f7fb'], ['dark', '#1f2a36'], ...WATER];
const row = (bg, html, st = '') => `<div class="p" style="background:${bg};${st}">${html}</div>`;
const parade = (s = 1, frame = 'otter_idle') => `<span style="display:inline-flex;align-items:center;gap:${2 * s}px">${['star_3', 'star_2', 'star_1', 'star_0'].map(n => img(n, s)).join('')}${img(frame, s, 'filter:drop-shadow(0 5px 3px #0003)')}</span>`;
const small = ([, bg]) => row(bg, OT.map(n => img(n)).join('') + STARS.map(n => img(n)).join('') + HUD.map(n => img(n)).join('')
  + parade() + img('volcano') + img('volcano_snow') + `<img src="${uri('icon')}" width="32" height="32"><img src="${uri('icon')}" width="64" height="64">`);
const big = ([, bg]) => row(bg, OT.map(n => img(n, 4)).join('')) + row(bg, STARS.map(n => img(n, 4)).join('') + HUD.map(n => img(n, 4)).join(''))
  + row(bg, img('volcano', 2) + img('volcano_snow', 2) + `<img src="${uri('icon')}" width="256" height="256">`);
const dot = (x, y, c) => `<div style="position:absolute;left:${x - 3}px;top:${y - 3}px;width:6px;height:6px;border-radius:50%;background:${c}"></div>`;
const circ = (x, y, r, c = '#f00') => `<div style="position:absolute;left:${x - r}px;top:${y - r}px;width:${2 * r}px;height:${2 * r}px;border-radius:50%;border:1px dashed ${c}"></div>`;
const k = 3; // anchors at 300 px
const anchors = row('#eef7f4', OT.map(n => `<div style="position:relative"><img src="${uri(n)}" width="300" height="300" style="outline:1px dashed #0004">${dot(BODY_CENTRE[0] * k, BODY_CENTRE[1] * k, 'red')}${circ(BODY_CENTRE[0] * k, BODY_CENTRE[1] * k, 38 * k)}${dot(FLOWER.x * k, FLOWER.y * k, 'blue')}${circ(FLOWER.x * k, FLOWER.y * k, FLOWER.box / 2 * k, '#00f')}</div>`).join('')
  + `<div style="position:relative"><img src="${uri('volcano')}" width="300" height="300" style="outline:1px dashed #0004">${dot(CRATER[0] * 1.5, CRATER[1] * 1.5, 'red')}<div style="position:absolute;left:0;top:${190 * 1.5}px;width:300px;border-top:1px dashed red"></div></div>`
  + STARS.map(n => `<div style="position:relative"><img src="${uri(n)}" width="144" height="144" style="outline:1px dashed #0004">${dot(72, 72, 'red')}</div>`).join(''));
// composed: Kiko + a flower tinted like the renderer (multiply, then destination-in with the flower alpha)
const composed = WATER.map(([name, bg]) => row(bg, `<canvas class="comp" data-bg="${bg}" width="1560" height="300"></canvas>`)).join('');
const grey = WATER.map(([, bg]) => row(bg, `<div class="p" style="filter:grayscale(1);background:${bg}">${STARS.map(n => img(n)).join('')}${STARS.map(n => img(n, 2)).join('')}${img('otter_idle')}${img('flower')}</div>`
  + `<div class="p">${STARS.map(n => img(n)).join('')}${STARS.map(n => img(n, 2)).join('')}</div>`)).join('');
const css = `<style>body{margin:0;background:#777}.p{display:flex;flex-wrap:wrap;gap:12px;padding:10px;align-items:center}</style>`;
const script = `<script>(() => {
const SRC = ${JSON.stringify(Object.fromEntries([...OT, 'flower'].map(n => [n, uri(n)])))};
const COLS = ${JSON.stringify(STAR_HEX)}; const FL = ${JSON.stringify(FLOWER)};
const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = s; });
function tinted(fl, col, px) {
  const c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d');
  g.drawImage(fl, 0, 0, px, px); g.globalCompositeOperation = 'multiply'; g.fillStyle = col; g.fillRect(0, 0, px, px);
  g.globalCompositeOperation = 'destination-in'; g.drawImage(fl, 0, 0, px, px); return c;
}
window.done = (async () => {
  const I = {}; for (const [k, v] of Object.entries(SRC)) I[k] = await load(v);
  for (const cv of document.querySelectorAll('canvas.comp')) {
    const g = cv.getContext('2d'); let x = 10;
    const kiko = (fr, col, S, y, flip) => {
      g.save(); g.translate(x + (flip ? S : 0), y); if (flip) g.scale(-1, 1);
      g.drawImage(I[fr], 0, 0, S, S);
      const s = S / 100, b = FL.box * s, t = tinted(I.flower, col, Math.ceil(b * 2));
      g.drawImage(t, FL.x * s - b / 2, FL.y * s - b / 2, b, b); g.restore(); x += S + 14;
    };
    COLS.forEach((c, i) => kiko(['otter_idle', 'otter_happy', 'otter_ouch', 'otter_jump'][i], c, 64, 118, false));
    kiko('otter_idle', COLS[0], 64, 118, true);
    COLS.forEach((c, i) => kiko(['otter_idle', 'otter_happy', 'otter_ouch', 'otter_jump'][i], c, 256, 20, false));
  }
})();
})();</script>`;

(async () => {
  const which = process.argv[4] || 'all';
  const parts = { small: BGS.map(small).join(''), big: big(BGS[0]) + big(BGS[1]), anchors, composed, grey };
  fs.mkdirSync(OUTDIR, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1600, height: 400 } });
  p.on("pageerror", e => console.error("pageerror", e.message)); 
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
