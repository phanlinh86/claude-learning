// Contact sheets for Fizz's Candy Planets characters & items (QA loop).
// Usage: node tools/art-characters/sheet.js [assetDir] [outDir]
// Validates every SVG (DESIGN §3/§4) and writes docs/art/{chars_ingame,chars_4x,chars_frames,chars_scene}.png
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const DIR = process.argv[2] || path.join(__dirname, '../../game/assets/default');
const OUT = process.argv[3] || path.join(__dirname, '../../docs/art');

const FIZZ = ['fizz_sit', 'fizz_pull', 'fizz_fly', 'fizz_puff', 'fizz_rain', 'fizz_plop', 'fizz_bonk'];
const TREATS = ['treat_sprinkle', 'treat_gumdrop', 'treat_cocoa', 'treat_nebula'];
const GRAV = ['grav_floaty', 'grav_normal', 'grav_heavy'];
const VB = {
  gem: [64, 64], gem_gold: [64, 64], dock: [256, 128], sling: [160, 256], hill: [480, 220],
  meteor_0: [96, 64], meteor_1: [96, 64], heart: [64, 64], heart_empty: [64, 64], icon: [256, 256],
};
FIZZ.forEach(n => { VB[n] = [128, 128]; });
TREATS.forEach(n => { VB[n] = [64, 96]; });
GRAV.forEach(n => { VB[n] = [64, 64]; });

// ---- validation ----
const errs = [];
for (const [n, [w, h]] of Object.entries(VB)) {
  const f = `${DIR}/${n}.svg`;
  if (!fs.existsSync(f)) { errs.push(n + ': missing'); continue; }
  const s = fs.readFileSync(f, 'utf8');
  const head = s.match(/<svg[^>]*>/)[0];
  if (!head.includes('xmlns="http://www.w3.org/2000/svg"')) errs.push(n + ': xmlns');
  if (!head.includes(`viewBox="0 0 ${w} ${h}"`) || !head.includes(`width="${w}"`) || !head.includes(`height="${h}"`)) errs.push(n + ': size/viewBox');
  if (/<text|<image|<script|<filter|<foreignObject|xlink:href|href="http|@import|font-family|NaN|undefined/i.test(s)) errs.push(n + ': forbidden content');
  if (/#000000|#000\b|"black"/i.test(s)) errs.push(n + ': pure black');
  for (const tag of s.matchAll(/<[a-zA-Z][^>]*>/g)) {
    const names = [...tag[0].matchAll(/\s([a-zA-Z:-]+)="/g)].map(m => m[1]);
    if (new Set(names).size !== names.length) { errs.push(n + ': duplicate attribute in ' + tag[0].slice(0, 60)); break; }
  }
  const ids = [...s.matchAll(/id="([^"]+)"/g)].map(m => m[1]);
  if (new Set(ids).size !== ids.length) errs.push(n + ': duplicate ids');
  for (const m of s.matchAll(/url\(#([^)]+)\)/g)) if (!ids.includes(m[1])) errs.push(n + ': missing ref ' + m[1]);
  // gold/amber is reserved for the golden gem (hue 38–60°, saturated, bright)
  if (n !== 'gem_gold') {
    for (const m of s.matchAll(/#([0-9a-f]{6})\b/gi)) {
      const v = parseInt(m[1], 16), r = (v >> 16) / 255, g = ((v >> 8) & 255) / 255, b = (v & 255) / 255;
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
      if (!d) continue;
      let hue = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; hue *= 60; if (hue < 0) hue += 360;
      if (hue > 38 && hue < 60 && d / mx > 0.55 && mx > 0.75) errs.push(n + ': gold colour #' + m[1]);
    }
  }
}
const old = fs.readdirSync(DIR).filter(f => /^(nubi_|firefly|wagon|crop_|bale|crow_)/.test(f));
if (old.length) errs.push('obsolete files left: ' + old.join(', '));
if (errs.length) { console.error('VALIDATION FAILED\n' + errs.join('\n')); process.exitCode = 1; }
else console.log('validation ok (' + Object.keys(VB).length + ' files)');

const uri = n => 'data:image/svg+xml;base64,' + fs.readFileSync(`${DIR}/${n}.svg`).toString('base64');
const r = v => +(+v).toFixed(1);
const img = (n, w, st = '') => `<img src="${uri(n)}" width="${r(w)}" height="${r(w * VB[n][1] / VB[n][0])}" style="${st}">`;
// in-game: a phone landscape unit ≈ 40 px, an iPad/desktop unit ≈ 60 px; the sheets use 44 px (fizz ≈ 57 px tall)
const U = 44;
const SZ = { fizz: 1.3 * U, gem: 0.8 * U, gem_gold: 0.8 * U, meteor: 1.2 * U, sling: 1.6 * U, dock: 3.3 * U, treat: 0.6 * U, hill: 4.8 * U, heart: 28, heart_empty: 28, icon: 64, grav: 28 };
const sz = n => SZ[n] || SZ[n.split('_')[0]];
const DARK = ['dark indigo space', 'linear-gradient(#1f1a44,#3a2a66)'];
const LIGHT = ['light pastel', 'linear-gradient(#ffe6f2,#e6f0ff)'];
const css = `<style>body{margin:0;background:#777;font:12px sans-serif}.p{display:flex;flex-wrap:wrap;gap:16px;padding:22px 14px 14px;align-items:flex-end;position:relative}
.lab{position:absolute;left:6px;top:4px;color:#000a}.dk .lab{color:#fffd}</style>`;

const all = () => FIZZ.map(n => img(n, sz('fizz'))).join('') + img('gem', sz('gem')) + img('gem_gold', sz('gem')) +
  img('meteor_0', sz('meteor')) + img('meteor_1', sz('meteor')) + TREATS.map(n => img(n, sz('treat'))).join('') + img('dock', sz('dock')) +
  img('sling', sz('sling')) + img('hill', sz('hill')) + img('heart', 28) + img('heart', 28) + img('heart_empty', 28) +
  GRAV.map(n => img(n, 28)).join('') + img('icon', 40) + img('icon', 64);
function inGame() {
  return [DARK, LIGHT].map(([name, bg], i) => `<div class="p ${i ? '' : 'dk'}" style="background:${bg}"><span class="lab">${name} — in-game size (unit ${U} px)</span>${all()}</div>`).join('');
}
function four() {
  const o = 'outline:1px dashed #fff3';
  return [DARK, LIGHT].map(([name, bg], i) => `<div class="p ${i ? '' : 'dk'}" style="background:${bg}"><span class="lab">${name} — 4×</span>` +
    FIZZ.map(n => img(n, 4 * sz('fizz'), o)).join('') + img('gem', 160, o) + img('gem_gold', 160, o) + img('meteor_0', 4 * sz('meteor'), o) + img('meteor_1', 4 * sz('meteor'), o) +
    TREATS.map(n => img(n, 4 * sz('treat'), o)).join('') + img('dock', 4 * sz('dock'), o) + img('sling', 4 * sz('sling'), o) +
    img('hill', 2 * sz('hill'), o) + img('heart', 112) + img('heart_empty', 112) + GRAV.map(n => img(n, 112, o)).join('') + img('icon', 256) + `</div>`).join('');
}
// frames 2× with guides: bottom line y 108, body centre (64,64), hit circle r 0.45/1.3·128, nozzle (33,106)
function frames() {
  const s = 256;
  const guide = `<svg style="position:absolute;left:0;top:0" width="${s}" height="${s}" viewBox="0 0 128 128">` +
    `<line x1="0" x2="128" y1="108" y2="108" stroke="red" stroke-width=".6"/>` +
    `<circle cx="64" cy="64" r="1.6" fill="#00f"/><circle cx="64" cy="64" r="${(0.45 / 1.3 * 128).toFixed(1)}" fill="none" stroke="#00f" stroke-width=".4"/>` +
    `<circle cx="33" cy="106" r="1.4" fill="#0c0"/></svg>`;
  const strip = k => ['fizz_sit', 'fizz_pull', 'fizz_pull', 'fizz_fly', 'fizz_fly', 'fizz_puff', 'fizz_fly', 'fizz_rain', 'fizz_rain', 'fizz_bonk', 'fizz_plop']
    .map(n => img(n, sz('fizz') * k)).join('');
  return `<div class="p" style="background:#e9e4ff;gap:0"><span class="lab">frames 2× — bottom y108 (red), centre + hit circle (blue), nozzle (green)</span>` +
    FIZZ.map(n => `<span style="position:relative;display:inline-block;width:${s}px;height:${s}px;outline:1px solid #0002">${img(n, s)}${guide}</span>`).join('') +
    `<span style="display:inline-block;width:20px"></span>${img('meteor_0', 192, 'outline:1px solid #0002')}${img('meteor_1', 192, 'outline:1px solid #0002')}</div>` +
    `<div class="p dk" style="background:${DARK[1]};gap:0"><span class="lab">animation strip, in-game size (dark space)</span>${strip(1)}<span style="width:30px"></span>` +
    ['meteor_0', 'meteor_1', 'meteor_0', 'meteor_1'].map(n => img(n, sz('meteor'))).join('') + `</div>` +
    `<div class="p" style="background:${LIGHT[1]};gap:0"><span class="lab">animation strip, in-game size (light pastel)</span>${strip(1)}</div>`;
}
// mini scene: hill + sling with Fizz pulled, a gem arc, the dock with treats, a meteor, on #2a2350 → #5a3f7a
function scene() {
  const SU = 60, W = 1000, H = 560, gy = 470; // ground line = world y 0
  const ab = (n, cx, cy, w, ax, ay, extra = '') => { const k = w / VB[n][0]; return `<img src="${uri(n)}" width="${r(w)}" style="position:absolute;left:${r(cx - ax * k)}px;top:${r(cy - ay * k)}px;${extra}">`; };
  const wx = x => x * SU, wy = y => gy - y * SU;
  const S = { fizz: 1.3 * SU, gem: 0.8 * SU, meteor: 1.2 * SU, sling: 1.6 * SU, treat: 0.6 * SU, hill: 4.8 * SU };
  let h = `<div style="position:relative;width:${W}px;height:${H}px;background:linear-gradient(#2a2350,#5a3f7a);overflow:hidden"><span class="lab" style="color:#fff">mock scene (unit 60 px)</span>` +
    `<div style="position:absolute;left:0;top:${gy}px;width:${W}px;height:${H - gy}px;background:#f3d9e8;border-top:3px solid #c48aa8"></div>`;
  h += ab('hill', 0, wy(1.2), S.hill, 0, 40);
  const slX = wx(2.3), slY = wy(2.9), kS = S.sling / 160;
  h += ab('sling', slX, slY, S.sling, 80, 50);
  const pX = slX - 0.6 * SU, pY = slY + 0.3 * SU;
  h += `<svg style="position:absolute;left:0;top:0" width="${W}" height="${H}"><path d="M${slX - 46 * kS},${slY - 4 * kS} L${pX},${pY} L${slX + 46 * kS},${slY - 4 * kS}" fill="none" stroke="#ff7fa8" stroke-width="5" stroke-linecap="round"/></svg>`;
  h += ab('fizz_pull', pX, pY, S.fizz, 64, 64);
  // gem arc
  for (let i = 0; i < 6; i++) { const x = 4.4 + i * 1.3, y = 3.4 + 3.6 * Math.sin(Math.PI * (i + 0.5) / 6.4); h += ab(i === 3 ? 'gem_gold' : 'gem', wx(x), wy(y), S.gem, 32, 32); }
  h += ab('fizz_fly', wx(5.2), wy(5.0), S.fizz, 64, 64) + ab('fizz_puff', wx(8.6), wy(6.8), S.fizz, 64, 64);
  h += ab('meteor_0', wx(10.4), wy(4.0), S.meteor, 48, 32) + ab('meteor_1', wx(14.6), wy(7.4), S.meteor, 48, 32);
  const hw = 1.5, dX = wx(12.6), dTop = wy(0.55), dW = (2 * hw + 0.3) * SU, k = dW / 256;
  h += ab('dock', dX, dTop, dW, 128, 40);
  [-1.15, -0.45, 0.45, 1.15].forEach((dx, i) => { h += ab(TREATS[i], dX + dx * SU, dTop + 1 * k, S.treat, 32, 96); });
  h += ab('fizz_rain', dX + 0.1 * SU, dTop - (108 - 64) / 128 * S.fizz, S.fizz, 64, 64);
  h += ab('fizz_plop', wx(8.2), gy - (108 - 64) / 128 * S.fizz, S.fizz, 64, 64) + ab('fizz_bonk', wx(15.6), wy(4.6), S.fizz, 64, 64);
  h += ab('fizz_sit', wx(0.9), wy(1.2) - (108 - 64) / 128 * S.fizz, S.fizz, 64, 64, 'opacity:.9');
  h += ab('heart', 14, 30, 28, 0, 0) + ab('heart', 46, 30, 28, 0, 0) + ab('heart_empty', 78, 30, 28, 0, 0) + ab('grav_floaty', 120, 30, 28, 0, 0) + ab('grav_heavy', 152, 30, 28, 0, 0) + ab('grav_normal', 184, 30, 28, 0, 0);
  return h + `</div>`;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1600, height: 400 } });
  const sheets = [
    ['chars_ingame.png', inGame()], ['chars_4x.png', four()], ['chars_frames.png', frames()],
    ['chars_scene.png', `<div class="p" style="background:#555;gap:10px">${scene()}</div>`],
  ];
  for (const [file, html] of sheets) {
    await page.setContent(`<!doctype html><html><head>${css}</head><body>${html}</body></html>`);
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT, file), fullPage: true });
    console.log('wrote', path.join(OUT, file));
  }
  await browser.close();
})();
