#!/usr/bin/env node
// Contact sheets for the character art of Mochi's Snowy Kitchen (Playwright + Chromium).
// - characters_sheet_light.png / _dark.png: every asset at in-game size (unit = 100: Mochi 95 px, snowflake 42 px,
//   finish stretched to the 290 px corridor, jar HUD 44x55) and at 4x (finish 2x), with anchor marks
//   (green = body centre 64,74; magenta = headlamp lens 100,50; orange line = feet line y 120; Puffy body centre +
//   ring 64,92; finish glow 80,60; jar transparent window), the run-cycle strip, Mochi upside-down under the shelf,
//   and the head-geometry check (pixel diff of the run frames above y 80 = head, hat and eyes).
// - characters_sheet_walls.png: all sprites at in-game size on the four kitchen walls (#9c7f86 dawn, #5f7088 noon,
//   #7e5546 sunset, #2f3a5e night), snowflakes with a renderer-style additive halo, plus a greyscale row.
// - characters_scene.png: 960x540 mock kitchen (counter y 431, shelf underside y 141), dawn and night.
// PNGs are downscaled to <= 1200 px wide and palette-quantized with Pillow (python3) to keep docs/art small.
// Usage: node tools/art-characters/sheet.js        (QA_DIR=dir also writes big close-ups)
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const A = path.join(ROOT, 'game/assets/default');
const OUTD = path.join(ROOT, 'docs/art');
const uri = (n) => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n)).toString('base64');

const U = 100, CORR = 290;
const OL = 0.95 * U, LF = 0.42 * U;
const BG = { light: '#eef0f6', dark: '#26222c' };
const WALLS = [['dawn', '#9c7f86'], ['noon', '#5f7088'], ['sunset', '#7e5546'], ['night', '#2f3a5e']];
const FLAKE = ['#7fd6ff', '#c9a8ff', '#7ff0c8'];
const OLLIES = ['ollie_run_0', 'ollie_run_1', 'ollie_run_2', 'ollie_run_3', 'ollie_air', 'ollie_bump', 'ollie_happy'];
// [file, w, h, enlarge]
const ITEMS = [
  ...OLLIES.map((n) => [n + '.svg', OL, OL, 4]),
  ...[0, 1, 2].map((i) => [`leaf_${i}.svg`, LF, LF, 4]),
  ['vent_0.svg', 80, 62, 4], ['vent_1.svg', 50, 78, 4], ['sign_0.svg', 80, 66, 4], ['sign_1.svg', 55, 70, 4],
  ['drone.svg', 100, 75, 4], ['finish.svg', 140, CORR, 2],
  ['battery.svg', 28, 28, 4], ['battery_empty.svg', 28, 28, 4], ['lantern.svg', 44, 55, 4], ['icon.svg', 32, 32, 4],
];
const T = (t, c) => `<div style="font:bold 14px sans-serif;color:${c};margin:14px 0 6px">${t}</div>`;
const cross = (x, y, c) =>
  `<div style="position:absolute;left:${x - 6}px;top:${y - 0.5}px;width:12px;height:1px;background:${c}"></div>` +
  `<div style="position:absolute;left:${x - 0.5}px;top:${y - 6}px;width:1px;height:12px;background:${c}"></div>`;
const img = (n, x, y, w, h, extra = '') => `<img src="${uri(n)}" style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;${extra}">`;
const halo = (c, x, y, d, a = 0.6) =>
  `<div style="position:absolute;left:${x - d / 2}px;top:${y - d / 2}px;width:${d}px;height:${d}px;border-radius:50%;mix-blend-mode:plus-lighter;opacity:${a};background:radial-gradient(circle, ${c} 0, ${c}88 22%, transparent 70%)"></div>`;

function cell(n, w, h, fg, k = 1, marks = false, label = true) {
  w *= k; h *= k;
  let s = `<div style="text-align:center;font:10px sans-serif;color:${fg}"><div style="position:relative;width:${w}px;height:${h}px;outline:1px dashed rgba(128,128,160,.35)">`;
  s += img(n, 0, 0, w, h);
  if (marks && n.startsWith('ollie')) {
    const sx = w / 128;
    s += `<div style="position:absolute;left:0;top:${120 * sx}px;width:${w}px;height:1px;background:#f80"></div>`;
    s += cross(64 * sx, 74 * sx, '#0c0') + cross(100 * sx, 50 * sx, '#f0f');
  }
  if (marks && n === 'drone.svg') s += cross(64 * w / 128, 36 * w / 128, '#0c0') + cross(64 * w / 128, 92 * w / 128, '#f0f');
  if (marks && n === 'finish.svg') s += cross(80 * w / 160, 60 * h / 300, '#f0f');
  if (marks && n === 'lantern.svg') s += `<div style="position:absolute;left:${14 * w / 64}px;top:${22 * h / 80}px;width:${36 * w / 64}px;height:${44 * h / 80}px;outline:1px dashed #0c0"></div>`;
  return s + `</div>${label ? n.replace('.svg', '') : ''}</div>`;
}
function panel(bg, headCheck) {
  const dark = bg !== BG.light, fg = dark ? '#ddd' : '#222';
  let h = `<div style="background:${bg};padding:14px;width:1872px">` + T('in-game size (unit = 100; Mochi 95 px, snowflake 42 px, finish stretched to corridor 290 px, jar HUD 44x55, icon 32 px)', fg);
  h += `<div style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:14px">`;
  for (const [n, w, hh] of ITEMS) h += cell(n, w, hh, fg, 1, false);
  h += `</div>` + T('4x (finish 2x). Mochi: green body centre 64,74 / magenta headlamp lens 100,50 / orange feet line 120; Puffy: body centre + ring 64,92; finish: glow 80,60; jar: transparent window', fg);
  h += `<div style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:10px">`;
  for (const [n, w, hh, k] of ITEMS) h += cell(n, w, hh, fg, k, true, false);
  h += `</div>`;
  h += T('run cycle 0-1-2-3-0-1-2-3 at 2x (feet on the line)', fg) + `<div style="position:relative;height:${OL * 2 + 10}px;width:${8 * OL * 1.6}px">`;
  for (let i = 0; i < 8; i++) h += img(`ollie_run_${i % 4}.svg`, i * OL * 1.6, 0, OL * 2, OL * 2);
  h += `<div style="position:absolute;left:0;top:${(120 / 128) * OL * 2}px;width:100%;height:2px;background:${dark ? '#6a78b0' : '#8a93b0'}"></div></div>`;
  h += T('upside-down under the shelf (scaleY -1), in-game size and 2x', fg);
  const RH = 40, W = 1400;
  h += `<div style="position:relative;height:${RH + OL * 2 + 20}px;width:${W}px;background:#5f7088">`;
  h += `<div style="position:absolute;left:0;top:0;width:${W}px;height:${RH}px;background:linear-gradient(#c4925f,#9a6a3e);border-bottom:3px solid #4a2e18"></div>`;
  let x = 10;
  for (const n of OLLIES) { h += img(n + '.svg', x, RH + 3 - (8 / 128) * OL, OL, OL, 'transform:scaleY(-1)'); x += OL + 6; }
  for (const n of ['ollie_run_0', 'ollie_run_2', 'ollie_happy']) { h += img(n + '.svg', x, RH + 3 - (8 / 128) * OL * 2, OL * 2, OL * 2, 'transform:scaleY(-1)'); x += OL * 2 + 6; }
  h += `</div>`;
  if (headCheck) h += T(headCheck.text, fg) + `<img src="${headCheck.png}" style="display:block">`;
  return h + `</div>`;
}
function walls() {
  let h = `<div style="background:#111;padding:10px;width:1880px">`;
  for (const [name, c] of WALLS) {
    h += `<div style="background:${c};padding:10px 14px;margin-bottom:8px">` + T(`${name} wall ${c}: in-game size; snowflakes with renderer-style additive halo (0.84 u) at 1x and 2x; then a greyscale check`, '#fff');
    h += `<div style="display:flex;align-items:flex-end;gap:16px">`;
    for (const [n, w, hh] of ITEMS) if (n !== 'finish.svg' && n !== 'icon.svg') h += cell(n, w, hh, '#fff', 1, false, false);
    h += `</div><div style="display:flex;align-items:center;gap:16px;margin-top:6px">`;
    // snowflakes with halo 1x + 2x
    for (const k of [1, 2]) for (let i = 0; i < 3; i++) {
      const d = 0.84 * U * k, sz = LF * k;
      h += `<div style="position:relative;width:${d}px;height:${d}px">${halo(FLAKE[i], d / 2, d / 2, d, 0.55)}${img(`leaf_${i}.svg`, (d - sz) / 2, (d - sz) / 2, sz, sz, `transform:rotate(${i * 17}deg)`)}</div>`;
    }
    h += `<div style="width:30px"></div>`;
    for (const n of ['ollie_run_0.svg', 'leaf_0.svg', 'leaf_1.svg', 'leaf_2.svg', 'vent_0.svg', 'vent_1.svg', 'sign_0.svg', 'sign_1.svg', 'drone.svg']) {
      const it = ITEMS.find((q) => q[0] === n); h += `<div style="filter:grayscale(1)">${cell(n, it[1], it[2], '#fff', 1, false, false)}</div>`;
    }
    h += `</div></div>`;
  }
  return h + `</div>`;
}
function scene(wall, night) {
  const W = 960, H = 540, FLOOR = 431, CEIL = 141, k = OL / 128;
  const counter = night ? '#6f5a4c' : '#c4925f', cupb = night ? '#3f4f6e' : '#7f9e9a', shelf = night ? '#5a4436' : '#a8703f';
  let h = `<div style="position:relative;width:${W}px;height:${H}px;background:${wall};overflow:hidden">`;
  h += `<div style="position:absolute;inset:0;background:repeating-linear-gradient(0deg,transparent 0 38px,rgba(0,0,0,.07) 38px 40px),repeating-linear-gradient(90deg,transparent 0 38px,rgba(0,0,0,.05) 38px 40px)"></div>`;
  for (const wx of [180, 620]) h += `<div style="position:absolute;left:${wx}px;top:175px;width:170px;height:150px;background:${night ? 'linear-gradient(#141c44,#2a3466)' : 'linear-gradient(#ffc8b0,#f4d6d0)'};border:9px solid ${night ? '#6a5a4a' : '#c8a070'};box-sizing:border-box"></div>`;
  for (const [x0, x1] of [[0, 520], [640, W]]) h += `<div style="position:absolute;left:${x0}px;top:${FLOOR}px;width:${x1 - x0}px;height:${H - FLOOR}px;background:linear-gradient(${counter} 0 16px,${cupb} 16px);border-top:3px solid #4a2e18;box-sizing:border-box"></div>`;
  h += `<div style="position:absolute;left:520px;top:${FLOOR + 10}px;width:120px;height:${H - FLOOR}px;background:#1a1d2a"></div>`;
  for (const [x0, x1] of [[0, 330], [440, W]]) h += `<div style="position:absolute;left:${x0}px;top:0;width:${x1 - x0}px;height:${CEIL}px;background:linear-gradient(${cupb} 0 82%,${shelf} 82%);border-bottom:4px solid #3a2414;box-sizing:border-box"></div>`;
  const fl = (c, x, y, r) => halo(FLAKE[c], x, y, 0.84 * U, night ? 0.6 : 0.45) + img(`leaf_${c}.svg`, x - LF / 2, y - LF / 2, LF, LF, `transform:rotate(${r}deg)`);
  [[300, 395], [340, 340], [380, 300]].forEach(([x, y], i) => { h += fl(0, x, y, [-10, 5, 12][i]); });
  [[600, 360], [640, 300], [680, 240]].forEach(([x, y], i) => { h += fl(1, x, y, [10, -6, 8][i]); });
  [[760, 180], [800, 175], [840, 185]].forEach(([x, y], i) => { h += fl(2, x, y, [-12, 0, 10][i]); });
  h += img('vent_0.svg', 420, FLOOR - 62, 80, 62) + img('vent_1.svg', 700, FLOOR - 78, 50, 78);
  h += img('sign_0.svg', 160, CEIL, 80, 66) + img('sign_1.svg', 560, CEIL, 55, 70);
  h += img('ollie_run_1.svg', 250 - 64 * k, FLOOR - 120 * k, OL, OL);
  h += img('ollie_run_3.svg', 80 - 64 * k, CEIL - 8 * k, OL, OL, 'transform:scaleY(-1)');
  const dx = 520, dy = 230, dk = 100 / 128;
  h += img('ollie_bump.svg', dx - 64 * k, dy + (92 - 36) * dk - 14 * k, OL, OL);
  h += img('drone.svg', dx - 64 * dk, dy - 36 * dk, 100, 75);
  h += img('finish.svg', 880 - 70, CEIL, 140, FLOOR - CEIL);
  if (night) h += `<div style="position:absolute;inset:0;background:rgba(10,14,38,.35)"></div>` +
    halo('#ffd27a', 250 + 36 * k, FLOOR - 70 * k, 120, 0.5);
  [0, 1, 2].forEach((i) => { h += img(i < 2 ? 'battery.svg' : 'battery_empty.svg', 14 + i * 32, 14, 28, 28); });
  h += `<div style="position:absolute;left:${116 + 14 * 44 / 64}px;top:${10 + 22 * 55 / 80 + 44 * 55 / 80 * 0.4}px;width:${36 * 44 / 64}px;height:${44 * 55 / 80 * 0.6}px;background:#eaf6ff;border-radius:2px"></div>` + img('lantern.svg', 116, 10, 44, 55);
  return h + `</div>`;
}

// head-geometry check: rasterize the 4 run frames at 256 px, diff the rows above y = 80 (head, hat, eyes, lens)
async function headCheck(page) {
  const srcs = [0, 1, 2, 3].map((i) => uri(`ollie_run_${i}.svg`));
  return page.evaluate(async (srcs) => {
    const S = 256, CUT = 80 * 2;
    const load = (s) => new Promise((r) => { const im = new Image(); im.onload = () => r(im); im.src = s; });
    const ims = await Promise.all(srcs.map(load));
    const data = ims.map((im) => { const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.drawImage(im, 0, 0, S, S); return g.getImageData(0, 0, S, CUT).data; });
    let maxDiff = 0, nDiff = 0;
    const out = document.createElement('canvas'); out.width = S * 5 + 40; out.height = S; const og = out.getContext('2d');
    og.fillStyle = '#888'; og.fillRect(0, 0, out.width, out.height);
    ims.forEach((im, i) => og.drawImage(im, i * (S + 10), 0, S, S));
    const diff = og.createImageData(S, CUT);
    for (let p = 0; p < data[0].length; p += 4) {
      let d = 0;
      for (let k = 1; k < 4; k++) for (let ch = 0; ch < 4; ch++) d = Math.max(d, Math.abs(data[k][p + ch] - data[0][p + ch]));
      if (d > 8) nDiff++;
      maxDiff = Math.max(maxDiff, d);
      diff.data[p] = d > 8 ? 255 : 30; diff.data[p + 1] = d > 8 ? 0 : 30; diff.data[p + 2] = d > 8 ? 0 : 30; diff.data[p + 3] = 255;
    }
    og.putImageData(diff, 4 * (S + 10), 0);
    og.strokeStyle = '#f80'; og.beginPath(); og.moveTo(0, CUT + 0.5); og.lineTo(4 * (S + 10) - 10, CUT + 0.5); og.stroke();
    return { png: out.toDataURL(), maxDiff, nDiff };
  }, srcs);
}

// contract checks: jar window x 14..50, y 22..66 fully transparent; Mochi's lowest opaque row = feet line y 120
async function contractChecks(page) {
  const src = (n) => uri(n);
  return page.evaluate(async ([jar, ollies]) => {
    const load = (s) => new Promise((r) => { const im = new Image(); im.onload = () => r(im); im.src = s; });
    const px = async (s, w, h) => { const c = document.createElement('canvas'); c.width = w * 4; c.height = h * 4; const g = c.getContext('2d'); g.drawImage(await load(s), 0, 0, w * 4, h * 4); return g.getImageData(0, 0, w * 4, h * 4).data; };
    const d = await px(jar, 64, 80); let jarPx = 0;
    for (let y = 88; y < 264; y++) for (let x = 56; x < 200; x++) if (d[(y * 256 + x) * 4 + 3] > 0) jarPx++;
    const feet = [];
    for (const s of ollies) { const o = await px(s, 128, 128); let maxY = -1; for (let i = 3; i < o.length; i += 4) if (o[i] > 20) maxY = Math.max(maxY, Math.floor((i >> 2) / 512)); feet.push((maxY + 1) / 4); }
    return { jarPx, feet };
  }, [src('lantern.svg'), OLLIES.filter((n) => n !== 'ollie_air').map((n) => src(n + '.svg'))]);
}

(async () => {
  fs.mkdirSync(OUTD, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1900, height: 800 } });
  const shot = async (html, name) => {
    await page.setContent(`<!doctype html><html><body style="margin:0;display:inline-block">${html}</body></html>`);
    await page.waitForTimeout(300);
    await (await page.$('body > div')).screenshot({ path: path.isAbsolute(name) ? name : path.join(OUTD, name) });
    console.log('wrote ' + name);
  };
  await page.setContent('<!doctype html><html><body></body></html>');
  const cc = await contractChecks(page);
  console.log(`jar window opaque px: ${cc.jarPx} (want 0); feet line of grounded frames: ${cc.feet.join(', ')} (want 120)`);
  const hc = await headCheck(page);
  const verdict = hc.nDiff === 0 ? 'IDENTICAL' : `DIFFERENT (${hc.nDiff} px)`;
  console.log(`head check (run frames, rows above y 80): ${verdict}, max channel diff ${hc.maxDiff}`);
  const hcPanel = { png: hc.png, text: `head-geometry check: run frames 0-3 at 2x, rows above the orange line (y 80) diffed vs frame 0 (red = differs): ${verdict}` };
  await shot(panel(BG.light, hcPanel), 'characters_sheet_light.png');
  await shot(panel(BG.dark, hcPanel), 'characters_sheet_dark.png');
  await shot(walls(), 'characters_sheet_walls.png');
  await shot(`<div style="display:flex;flex-direction:column">${scene('#9c7f86', false)}${scene('#2f3a5e', true)}</div>`, 'characters_scene.png');
  if (process.env.QA_DIR) {
    const big = (names, k, bg) => `<div style="background:${bg};padding:10px;display:flex;gap:10px;flex-wrap:wrap;width:1800px">` +
      names.map((n) => `<img src="${uri(n)}" style="width:${k}px;height:${k}px;object-fit:contain;background:#7e5546">`).join('') + '</div>';
    await shot(big(OLLIES.map((b) => b + '.svg'), 420, BG.light), path.resolve(process.env.QA_DIR, 'mochi_big.png'));
    await shot(big(['leaf_0.svg', 'leaf_1.svg', 'leaf_2.svg', 'drone.svg', 'icon.svg', 'lantern.svg', 'vent_0.svg', 'vent_1.svg', 'sign_0.svg', 'sign_1.svg', 'finish.svg'], 340, BG.light), path.resolve(process.env.QA_DIR, 'items_big.png'));
  }
  await browser.close();
  // shrink: <= 1200 px wide, palette-quantized (keeps docs/art small)
  const { execFileSync } = require('child_process');
  const py = `import sys
from PIL import Image
for p in sys.argv[1:]:
    im = Image.open(p).convert('RGB')
    if im.width > 1200:
        im = im.resize((1200, round(im.height * 1200 / im.width)), Image.LANCZOS)
    im.quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(p, optimize=True)
`;
  const files = ['characters_sheet_light.png', 'characters_sheet_dark.png', 'characters_sheet_walls.png', 'characters_scene.png'].map((n) => path.join(OUTD, n));
  try { execFileSync('python3', ['-c', py, ...files]); console.log('compressed'); } catch (e) { console.warn('Pillow compress skipped:', e.message); }
  if (hc.nDiff !== 0 || cc.jarPx !== 0 || cc.feet.some((y) => y !== 120)) process.exitCode = 1;
})();
