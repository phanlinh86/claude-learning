// Contact sheets for Tilly's Firefly Tower characters/items.
// Usage: node sheet.js [assetDir] [outDir]
// Writes docs/art/characters_sheet_light.png, characters_sheet_dark.png, characters_scene.png
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const DIR = process.argv[2] || path.join(__dirname, '../../game/assets/default');
const OUTD = process.argv[3] || path.join(__dirname, '../../docs/art');
const cache = {};
const uri = n => cache[n] || (cache[n] = 'data:image/svg+xml;base64,' + fs.readFileSync(`${DIR}/${n}.svg`).toString('base64'));
const OTTERS = ['skate', 'push', 'jump', 'happy', 'bonk'].map(n => 'tilly_' + n);
const ITEMS = ['tilly_ball', 'board', 'bubble', 'firefly_gold', 'firefly_mint', 'firefly_rose', 'magnet', 'pumpkin', 'pumpkin_2', 'cauldron',
  'heart_full', 'heart_empty', 'box', 'jump'];
const FIREFLIES = ['firefly_gold', 'firefly_mint', 'firefly_rose'];
// in-game drawn sizes (render.js: tray 0.8 scale, bubble film r30 → 64.9 px, pumpkin 50, magnet 34)
const BOARD_K = 0.8, FILM = 80 * 30 / 37;
const SIZE = { tilly: [96, 80], tilly_ball: [76, 76], board: [120 * BOARD_K, 40 * BOARD_K], bubble: [FILM, FILM], firefly: [36, 36], magnet: [34, 34],
  pumpkin: [50, 50], pumpkin_2: [50, 50], cauldron: [96, 32], heart: [28, 28], box: [46, 40], jump: [28, 28], icon: [64, 64] };
const sz = n => SIZE[n] || SIZE[n.split('_')[0]];
const f = v => Math.round(v * 10) / 10;
const img = (n, s = 1, st = '') => { const [w, h] = sz(n); return `<img src="${uri(n)}" width="${f(w * s)}" height="${f(h * s)}" style="${st}">`; };
// warm amber stone (cellar), red-wine wall (banquet), teal-plum attic (clock), deep plum night (belfry)
const BG = { stone: '#7a5a42', wine: '#6a2a3a', attic: '#3c4a5c', night: '#2a2450' };
const DARK = new Set([BG.wine, BG.attic, BG.night]);

// item inside a bubble, as render.js draws it (content at drawn size centred, film over it)
function inBubble(item, s = 1) {
  const W = 80, [iw, ih] = sz(item);
  return `<svg width="${W * s}" height="${W * s}" viewBox="0 0 ${W} ${W}">
<circle cx="40" cy="40" r="24" fill="rgba(255,236,170,0.18)"/>
<image href="${uri(item)}" x="${f(40 - iw / 2)}" y="${f(40 - ih / 2)}" width="${iw}" height="${ih}"/>
<image href="${uri('bubble')}" x="${f(40 - FILM / 2)}" y="${f(40 - FILM / 2)}" width="${f(FILM)}" height="${f(FILM)}"/></svg>`;
}
// Tilly on the tray, as render.js composes it: body centre (x,y); deck top at the feet line y + 32.
function onBoard(frame, s = 1, guides = false, magnet = false) {
  const W = 130, H = 120, x = 65, y = 62;
  const bw = 120 * BOARD_K, bh = 40 * BOARD_K;
  return `<svg width="${W * s}" height="${H * s}" viewBox="0 0 ${W} ${H}">
<image href="${uri('board')}" x="${f(x - 60 * BOARD_K)}" y="${f(y + 32 - 10 * BOARD_K)}" width="${f(bw)}" height="${f(bh)}"/>
<image href="${uri(frame)}" x="${x - 48}" y="${f(y - 43.2)}" width="96" height="80"/>
${magnet ? `<image href="${uri('magnet')}" x="${x - 15}" y="${y - 70}" width="30" height="30"/>` : ''}
${guides ? `<circle cx="${x}" cy="${y}" r="1.6" fill="red"/><path d="M0,${y + 32} H${W}" stroke="#f00" stroke-width=".5" opacity=".8"/><path d="M0,${f(y + 32 + 10 * BOARD_K)} H${W}" stroke="#0ff" stroke-width=".5" opacity=".8"/>` : ''}
</svg>`;
}
// the five frames stacked on one spot at 35 % each: the torso/head must look like ONE crisp shape
function overlay(s = 3) {
  return `<div style="position:relative;width:${96 * s}px;height:${80 * s}px">${OTTERS.map(n =>
    `<img src="${uri(n)}" width="${96 * s}" height="${80 * s}" style="position:absolute;left:0;top:0;opacity:.35">`).join('')}
<svg width="${96 * s}" height="${80 * s}" viewBox="0 0 120 100" style="position:absolute;left:0;top:0"><circle cx="60" cy="54" r="1.2" fill="red"/><path d="M0,94 H120" stroke="red" stroke-width=".4"/></svg></div>`;
}
// pumpkin with its hit circle (r 18 px at drawn size 50) to check the proportions
function pumpkinHit(n, s = 3) {
  return `<div style="position:relative;width:${50 * s}px;height:${50 * s}px">${img(n, s, 'position:absolute;left:0;top:0')}
<svg width="${50 * s}" height="${50 * s}" viewBox="0 0 50 50" style="position:absolute;left:0;top:0"><circle cx="25" cy="${f(30 * 50 / 56)}" r="18" fill="none" stroke="#0ff" stroke-width=".4"/></svg></div>`;
}
const row = (bg, html) => `<div class="p" style="background:${bg}">${html}</div>`;
const label = (t, bg) => `<div style="font:600 13px sans-serif;color:${DARK.has(bg) || bg === BG.stone ? '#f3e6ff' : '#333'};width:100%">${t}</div>`;
function sheet(bgs) {
  return bgs.map(bg => row(bg, label('drawn size', bg) + OTTERS.map(n => img(n)).join('') + ITEMS.map(n => img(n)).join('') + img('icon', 0.5)
      + FIREFLIES.map(n => inBubble(n)).join('') + inBubble('magnet'))
      + row(bg, label('4x', bg) + OTTERS.map(n => img(n, 4)).join(''))
      + row(bg, [['tilly_ball', 3], ['bubble', 3], ...FIREFLIES.map(n => [n, 4]), ['magnet', 4], ['pumpkin', 3], ['pumpkin_2', 3]].map(([n, k]) => img(n, k)).join(''))
      + row(bg, ['board', 'cauldron', 'heart_full', 'heart_empty', 'box', 'jump'].map(n => img(n, n === 'board' || n === 'cauldron' ? 3 : 4)).join('') + inBubble('firefly_gold', 3) + inBubble('magnet', 2))
  ).join('');
}
// a mock in-game strip: wall colour, floor at y 492 → 140 here, cauldrons, Tilly on the tray, bubbles, a falling pumpkin
function mock(bg, floor, frame, i) {
  const W = 960, H = 200, FY = 150;
  const bub = (x, y, item) => `<image href="${uri(item)}" x="${f(x - sz(item)[0] / 2)}" y="${f(y - sz(item)[1] / 2)}" width="${sz(item)[0]}" height="${sz(item)[1]}"/>
<image href="${uri('bubble')}" x="${f(x - FILM / 2)}" y="${f(y - FILM / 2)}" width="${f(FILM)}" height="${f(FILM)}"/>`;
  const tx = 250 + i * 30, ty = FY - 46 + 6;   // body centre (otterRestY 446 ≙ floor − 46) + VIS_DY 6
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="${bg}"/>
<rect y="${FY}" width="${W}" height="${H - FY}" fill="${floor}"/><path d="M0,${FY} H${W}" stroke="rgba(255,255,255,.35)" stroke-width="2"/>
<g opacity=".5"><image href="${uri('heart_full')}" x="10" y="8" width="28" height="28"/><image href="${uri('heart_full')}" x="40" y="8" width="28" height="28"/><image href="${uri('heart_empty')}" x="70" y="8" width="28" height="28"/></g>
<image href="${uri('heart_full')}" x="10" y="8" width="28" height="28"/><image href="${uri('heart_full')}" x="40" y="8" width="28" height="28"/><image href="${uri('heart_empty')}" x="70" y="8" width="28" height="28"/>
<image href="${uri('box')}" x="880" y="6" width="46" height="40"/>
${[140, 520, 780].map(x => `<image href="${uri('cauldron')}" x="${x - 48}" y="${FY - 22 - 16 * 0.8 + 12}" width="96" height="32"/>`).join('')}
${bub(140, 70, 'firefly_gold')}${bub(520, 96, 'firefly_mint')}${bub(640, 50, 'firefly_rose')}${bub(780, 110, 'magnet')}
<ellipse cx="${700}" cy="${FY + 2}" rx="22" ry="6" fill="none" stroke="#ffe080" stroke-width="2" opacity=".8"/>
<circle cx="700" cy="70" r="24" fill="rgba(255,246,220,.22)"/><image href="${uri(i % 2 ? 'pumpkin_2' : 'pumpkin')}" x="675" y="45" width="50" height="50"/>
<image href="${uri('board')}" x="${tx - 48}" y="${ty + 32 - 8}" width="96" height="32"/>
<image href="${uri(frame)}" x="${tx - 48}" y="${f(ty - 43.2)}" width="96" height="80"/>
<image href="${uri('tilly_ball')}" x="${600 - 38}" y="${30}" width="76" height="76"/>
</svg>`;
}
function scene() {
  const out = [];
  const floors = { [BG.stone]: '#5e4636', [BG.wine]: '#c8b89a', [BG.attic]: '#6b6048', [BG.night]: '#b8c2dc' };
  Object.values(BG).forEach((bg, i) => out.push(row(bg, mock(bg, floors[bg], OTTERS[i % 5], i))));
  for (const bg of [BG.stone, BG.night]) {
    out.push(row(bg, label('frames on the tray (drawn) · ball 0/90/180° · bubbles · pumpkins · magnet over head', bg)
      + OTTERS.map(n => onBoard(n)).join('') + [0, 90, 180].map(a => img('tilly_ball', 1, `transform:rotate(${a}deg)`)).join('')
      + FIREFLIES.map(n => inBubble(n)).join('') + inBubble('magnet') + img('pumpkin') + img('pumpkin_2') + img('cauldron') + onBoard('tilly_skate', 1, false, true)));
  }
  out.push(row(BG.stone, label('2x on the tray with anchor guides (red: body centre + feet line = deck top; cyan: tray bottom y 20) · pumpkins 3x with the 18 px hit circle', BG.stone)
    + OTTERS.map(n => onBoard(n, 2, true)).join('') + pumpkinHit('pumpkin') + pumpkinHit('pumpkin_2')));
  out.push(row('#e9e2d6', label('identical body geometry: the five frames at 3x with guides (red dot = body centre 60,54; red line = feet y 94) + all five overlaid at 35 %', '#e9e2d6')
    + OTTERS.map(n => `<div style="position:relative">${img(n, 3)}<svg width="288" height="240" viewBox="0 0 120 100" style="position:absolute;left:0;top:0"><circle cx="60" cy="54" r="1.2" fill="red"/><path d="M0,94 H120 M60,0 V100" stroke="red" stroke-width=".4"/></svg></div>`).join('') + overlay(3)));
  out.push(row(BG.night, OTTERS.map(n => onBoard(n, 2)).join('') + `<img src="${uri('icon')}" width="256" height="256"><img src="${uri('icon')}" width="64" height="64"><img src="${uri('icon')}" width="32" height="32">`));
  return out.join('');
}
const css = `<style>body{margin:0;background:#777}.p{display:flex;flex-wrap:wrap;gap:12px;padding:10px;align-items:center}</style>`;

// keep the PNGs small: 256-colour palette via Pillow when it is available (otherwise leave the full-colour PNG)
function shrink(file) {
  const py = "import sys;from PIL import Image;im=Image.open(sys.argv[1]).convert('RGB');" +
    "im.quantize(256,method=Image.Quantize.FASTOCTREE,dither=Image.Dither.NONE).save(sys.argv[1],optimize=True)";
  try { require('child_process').execFileSync('python3', ['-c', py, file], { stdio: 'ignore' }); } catch (e) { console.warn('shrink skipped:', e.message); }
}
async function shot(b, name, body, width = 1500) {
  const p = await b.newPage({ viewport: { width, height: 400 }, deviceScaleFactor: 1 });
  await p.setContent(`<html><body>${css}${body}</body></html>`);
  await p.waitForTimeout(400);
  const out = path.join(OUTD, name);
  await p.screenshot({ path: out, fullPage: true });
  await p.close();
  shrink(out);
  console.log(out, Math.round(fs.statSync(out).size / 1024) + ' KB');
}
(async () => {
  fs.mkdirSync(OUTD, { recursive: true });
  const b = await chromium.launch();
  await shot(b, 'characters_sheet_light.png', sheet([BG.stone, '#e9e2d6']));
  await shot(b, 'characters_sheet_dark.png', sheet([BG.night, BG.wine]));
  await shot(b, 'characters_scene.png', scene(), 1000);
  await b.close();
})();
