// Contact sheets for Bao's Comet Nursery characters & items (QA loop).
// Usage: node tools/art-characters/sheet.js [assetDir] [outDir]
// Validates every SVG (DESIGN §3/§4) and writes docs/art/{chars_ingame,chars_4x,chars_eggs,chars_bao,chars_scene,nest}.png
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const DIR = process.argv[2] || path.join(__dirname, '../../game/assets/default');
const OUT = process.argv[3] || path.join(__dirname, '../../docs/art');

const EGGS = [1, 2, 3, 4, 5, 6, 7, 8].map(k => 'egg_' + k);
const BAO = ['bao_0', 'bao_1', 'bao_drop', 'bao_happy', 'bao_worry'];
const VB = { egg_crack: [128, 128], shell_l: [64, 64], shell_r: [64, 64], baby: [128, 128], fairy: [96, 96],
  gauge: [128, 128], bubble: [128, 128], icon: [256, 256], nest: [416, 620], nest_front: [416, 620], vine: [400, 40] };
EGGS.forEach(n => { VB[n] = [128, 128]; });
BAO.forEach(n => { VB[n] = [160, 160]; });
const RADII = [0.50, 0.66, 0.84, 1.04, 1.26, 1.50, 1.78, 2.10];
const U = 38;                                        // px per world unit on a 960×540 screen

// ---------- validation ----------
const errs = [];
const hue = h => {
  const v = parseInt(h, 16), r = (v >> 16) / 255, g = ((v >> 8) & 255) / 255, b = (v & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (!d) return null;
  let H = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; H *= 60; if (H < 0) H += 360;
  return { H, S: d / mx, V: mx };
};
const GOLD_OK = new Set(['egg_8', 'egg_crack', 'shell_l', 'shell_r', 'icon']);
for (const [n, [w, h]] of Object.entries(VB)) {
  const f = `${DIR}/${n}.svg`;
  if (!fs.existsSync(f)) { errs.push(n + ': missing'); continue; }
  const s = fs.readFileSync(f, 'utf8');
  const head = s.match(/<svg[^>]*>/)[0];
  if (!head.includes('xmlns="http://www.w3.org/2000/svg"')) errs.push(n + ': xmlns');
  if (!head.includes(`viewBox="0 0 ${w} ${h}"`)) errs.push(n + ': viewBox');
  if (/<text|<image|<script|<filter|<foreignObject|xlink:href|href=|@import|font-family|NaN|undefined|Infinity/i.test(s)) errs.push(n + ': forbidden content');
  if (/#000000|#000"|"black"/i.test(s)) errs.push(n + ': pure black');
  const ids = [...s.matchAll(/id="([^"]+)"/g)].map(m => m[1]);
  if (new Set(ids).size !== ids.length) errs.push(n + ': duplicate ids');
  for (const m of s.matchAll(/url\(#([^)]+)\)/g)) if (!ids.includes(m[1])) errs.push(n + ': missing ref ' + m[1]);
  if (!GOLD_OK.has(n)) for (const m of s.matchAll(/#([0-9a-f]{6})\b/gi)) {
    const c = hue(m[1]);
    if (c && c.H > 38 && c.H < 62 && c.S > 0.45 && c.V > 0.7) errs.push(n + ': gold/yellow colour #' + m[1] + ' (reserved for egg 8)');
  }
}
if (errs.length) { console.error('VALIDATION FAILED\n' + errs.join('\n')); process.exitCode = 1; }
else console.log('validation ok (' + Object.keys(VB).length + ' files)');

const uri = n => 'data:image/svg+xml;base64,' + fs.readFileSync(`${DIR}/${n}.svg`).toString('base64');
const r1 = v => +(+v).toFixed(1);
const img = (n, w, st = '') => `<img src="${uri(n)}" width="${r1(w)}" height="${r1(w * VB[n][1] / VB[n][0])}" style="${st}">`;
const eggPx = k => 2 * RADII[k - 1] * 128 / 116 * U;
const SZ = { bao: 2.2 * U, baby: 1.8 * U, fairy: 1.4 * U, gauge: 2.2 * U, bubble: 2.6 * U, shell: 0.8 * U, icon: 64, vine: 9.6 * U };
const sz = n => n.startsWith('egg_') && n !== 'egg_crack' ? eggPx(+n[4]) : n === 'egg_crack' ? eggPx(8) : SZ[n] || SZ[n.split('_')[0]];
const BGS = [['light', '#eef0f8'], ['dark navy', '#1d1b3a']];
const css = `<style>body{margin:0;background:#666;font:13px sans-serif}.p{display:flex;flex-wrap:wrap;gap:14px;padding:24px 14px 14px;align-items:flex-end;position:relative}
.lab{position:absolute;left:6px;top:4px;color:#000b}.dk .lab{color:#fffd}.cell{display:flex;flex-direction:column;align-items:center;gap:4px}</style>
<svg width="0" height="0" style="position:absolute"><filter id="deut" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0.367 0.861 -0.228 0 0  0.280 0.673 0.047 0 0  -0.012 0.043 0.969 0 0  0 0 0 1 0"/></filter></svg>`;
const ALL = [...EGGS, 'egg_crack', 'shell_l', 'shell_r', ...BAO, 'baby', 'fairy', 'gauge', 'bubble', 'icon', 'vine'];
const panel = (i, label, inner, st = '') => `<div class="p ${i ? 'dk' : ''}" style="background:${BGS[i][1]};${st}"><span class="lab">${BGS[i][0]} — ${label}</span>${inner}</div>`;

const inGame = () => BGS.map((_, i) => panel(i, 'in-game size (38 px/u)', ALL.map(n => img(n, sz(n))).join(''))).join('');
const four = () => BGS.map((_, i) => panel(i, '4× (eggs 168 px each)', ALL.map(n => img(n, n.startsWith('egg') ? 168 : n === 'icon' ? 256 : Math.min(4 * sz(n), 340), 'outline:1px dashed #8884')).join(''))).join('');
function eggs() {
  let h = '';
  BGS.forEach((_, i) => {
    h += panel(i, 'eggs in-game size, rotated 0/45/90/180°', EGGS.map(n => `<div class="cell">${[0, 45, 90, 180].map(a => img(n, sz(n), `transform:rotate(${a}deg)`)).join('')}</div>`).join(''), 'align-items:flex-start');
    h += panel(i, 'eggs 2.5×, rotated 0/45/90/180°', EGGS.map(n => `<div class="cell">${[0, 45, 90, 180].map(a => img(n, 100, `transform:rotate(${a}deg)`)).join('')}</div>`).join(''), 'align-items:flex-start');
  });
  const row = st => EGGS.map(n => img(n, sz(n), st)).join('');
  h += panel(1, 'the 8 kinds in a row (normal vision)', row(''));
  h += panel(1, 'deuteranopia simulation', row('filter:url(#deut)'));
  h += panel(0, 'normal / deuteranopia', row('') + '<span style="width:30px"></span>' + row('filter:url(#deut)'));
  return h;
}
function bao() {
  const s = 300;
  const guide = `<svg style="position:absolute;left:0;top:0" width="${s}" height="${s}" viewBox="0 0 160 160">` +
    `<circle cx="80" cy="70" r="2" fill="#f0f"/><circle cx="80" cy="132" r="2" fill="#f00"/>` +
    `<line x1="0" x2="160" y1="132" y2="132" stroke="#f00" stroke-width=".5" stroke-dasharray="2 2"/></svg>`;
  let h = panel(0, 'Bao frames ~3.6× — magenta = body centre (80,70), red = claws (80,132)',
    BAO.map(n => `<span style="position:relative;display:inline-block;width:${s}px;height:${s}px;outline:1px solid #0002">${img(n, s)}${guide}</span>`).join(''), 'gap:0');
  // Bao holding eggs at in-game size: held egg centre 1.3 u under Bao's body centre
  const hold = (k, fr) => {
    const W = 2.2 * U, ex = eggPx(k), cy = 70 / 160 * W + 1.3 * U;
    return `<span style="position:relative;display:inline-block;width:${r1(Math.max(W, ex))}px;height:${r1(cy + ex / 2 + 4)}px">` +
      `<img src="${uri('egg_' + k)}" width="${r1(ex)}" style="position:absolute;left:${r1(Math.max(W, ex) / 2 - ex / 2)}px;top:${r1(cy - ex / 2)}px">` +
      `<img src="${uri(fr)}" width="${r1(W)}" style="position:absolute;left:${r1(Math.max(W, ex) / 2 - W / 2)}px;top:0"></span>`;
  };
  BGS.forEach((_, i) => {
    h += panel(i, 'Bao in-game, holding eggs 1–5', BAO.map(n => img(n, sz('bao'))).join('') + [1, 2, 3, 4, 5].map((k, j) => hold(k, BAO[j % 2])).join(''));
    h += panel(i, 'Bao 2× holding eggs', [1, 3, 5].map(k => `<span style="zoom:2">${hold(k, 'bao_0')}</span>`).join('') + `<span style="zoom:2">${hold(2, 'bao_drop')}</span>`);
  });
  return h;
}
function scene(withBao = true) {
  // the real pod (nest.svg / nest_front.svg) at ~38 px/u with a pile of eggs, the star-light line, Bao above,
  // and the side props (Next bubble, gravity gauge, Beep, baby, shells)
  const W = 960, H = 600, unit = U, k = unit / 40;
  const left = 480 - 4.5 * unit, gy = H - 1.3 * unit;
  const sx = x => left + x * unit, sy = y => gy - y * unit;
  const at = (n, x, y, w, rot = 0, ay = 0.5) => `<img src="${uri(n)}" width="${r1(w)}" style="position:absolute;left:${r1(x - w / 2)}px;top:${r1(y - w * VB[n][1] / VB[n][0] * ay)}px;transform:rotate(${rot}deg)">`;
  const ew = q => 2 * RADII[q - 1] * 128 / 116 * unit;
  let h = `<div style="position:relative;width:${W}px;height:${H}px;background:linear-gradient(#2d2a6a,#5a4b8e 70%,#7d6a9e);overflow:hidden">`;
  const nx = left - 28 * k, ny = gy - 568 * k;
  h += `<img src="${uri('nest')}" width="${r1(416 * k)}" style="position:absolute;left:${r1(nx)}px;top:${r1(ny)}px">`;
  const pile = [[7, 1.9, 1.78, 10], [6, 5.3, 1.5, -30], [5, 7.7, 1.26, 60], [8, 4.0, 4.9, 15], [4, 1.1, 4.4, 120], [3, 7.9, 3.4, -80], [2, 6.6, 3.9, 200], [1, 8.3, 4.8, 40], [1, 2.4, 6.0, -60], [2, 6.4, 5.6, 90], [3, 0.9, 6.6, 180], [4, 7.6, 6.3, 30], [7, 4.4, 8.3, -20]];
  pile.forEach(([q, x, y, a]) => { h += at('egg_' + q, sx(x), sy(y), ew(q), a); });
  h += `<img src="${uri('nest_front')}" width="${r1(416 * k)}" style="position:absolute;left:${r1(nx)}px;top:${r1(ny)}px">`;
  h += at('vine', sx(4.5), sy(9.8), 9.6 * unit);
  if (withBao) {
    const mx = sx(3.2);
    h += at('egg_3', mx, sy(11.3), ew(3)) + at('bao_0', mx, sy(12.6), 2.2 * unit, 0, 70 / 160);
    h += at('bubble', sx(-2.6), sy(10.6), 2.6 * unit) + at('egg_2', sx(-2.6), sy(10.6), ew(2));
    h += at('gauge', sx(11.6), sy(5.4), 2.2 * unit);
    h += at('baby', sx(-2.4), sy(4), 1.8 * unit) + at('fairy', sx(11.4), sy(9), 1.4 * unit) +
         at('shell_l', sx(10.8), sy(2.0), 0.8 * unit) + at('shell_r', sx(12), sy(2.0), 0.8 * unit) + at('bao_worry', sx(-2.4), sy(1.6), 2.2 * unit, 0, 70 / 160);
  }
  return h + '</div>';
}
function nestSheet() {
  // the pod alone (4 px per viewBox px at 0.5x) + the in-game scene with eggs
  const k = 0.75;
  let h = panel(1, 'nest.svg + nest_front.svg at 30 px/u, transparent (on navy)', `<img src="${uri('nest')}" width="${416 * k}"><img src="${uri('nest_front')}" width="${416 * k}">` +
    `<span style="position:relative;display:inline-block;width:${416 * k}px;height:${620 * k}px"><img src="${uri('nest')}" width="${416 * k}" style="position:absolute;left:0;top:0"><img src="${uri('nest_front')}" width="${416 * k}" style="position:absolute;left:0;top:0">` +
    `<svg style="position:absolute;left:0;top:0" width="${416 * k}" height="${620 * k}" viewBox="0 0 416 620"><line x1="28" x2="28" y1="100" y2="600" stroke="#f0f" stroke-width="1.5"/><line x1="388" x2="388" y1="100" y2="600" stroke="#f0f" stroke-width="1.5"/><line x1="0" x2="416" y1="568" y2="568" stroke="#f0f" stroke-width="1.5"/><line x1="0" x2="416" y1="120" y2="120" stroke="#0ff" stroke-width="1.5"/></svg></span>`);
  return h + scene(false);
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1500, height: 400 } });
  const sheets = [['chars_ingame.png', inGame()], ['chars_4x.png', four()], ['chars_eggs.png', eggs()], ['chars_bao.png', bao()], ['chars_scene.png', scene()], ['nest.png', nestSheet()]];
  for (const [file, html] of sheets) {
    await page.setContent(`<!doctype html><html><head>${css}</head><body>${html}</body></html>`);
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT, file), fullPage: true });
    console.log('wrote', path.join(OUT, file));
  }
  await browser.close();
})();
