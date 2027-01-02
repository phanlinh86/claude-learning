#!/usr/bin/env node
// Mika's Garden Rocket — contact sheets for character artist A's SVGs.
// Run from the game folder root:  python3 tools/art_mika.py && node tools/mika_sheet.js
//   → docs/art/mika_ride.png    every ride frame at in-game size (≈ 110 px, phones' rocketH ≈ 165–175) on light / grass / dark + the 4 season skies,
//                               then at 3× with the KG.MIKA_POINTS marks (waist cross, head, helmet top, hit box dashed)
//     docs/art/mika_rocket.png  composite rocket_back → Mika ride frame → rocket_front (+ flame) at rotations
//                               0, ±0.5, ±1.2 rad, in-game (rocket 150 px tall incl. Mika) and 3×, on all backgrounds, with
//                               the seat / nozzle / com / nose marks at 3×; plus every pose seated at 3×
//     docs/art/mika_extras.png  stand / dance / title, robin ×2, possum ×2, flame, icon at 512 / 180 / 60
// Prints a JSON check: bbox of every ride frame and the pixel difference vs idle in a body-only region.
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const CH = path.join(ROOT, 'game', 'assets', 'default', 'characters');
const OUT = path.join(ROOT, 'docs', 'art');
require(path.join(ROOT, 'game', 'js', 'mika_points.js'));
const BP = globalThis.KG.MIKA_POINTS;
const RP = globalThis.KG.ROCKET_POINTS;
const RIDE = ['idle', 'blink', 'talk', 'happy', 'cheer', 'think', 'oops', 'wave', 'giggle', 'look'];
const SKY = {   // light / garden-grass / dark checks + the four season skies (DESIGN §00)
  light: '#FBF8F2', grass: '#7E9C72', dark: '#2A2E36',
  spring: 'linear-gradient(#BFDDF2,#F6DCCB)', summer: '#9ED4F0',
  autumn: 'linear-gradient(#C9C3C8,#EFD9C2)', winter: 'linear-gradient(#AFC3D6,#E4ECF2)',
};
const uri = f => 'data:image/svg+xml;base64,' + fs.readFileSync(f).toString('base64');
const file = p => path.join(CH, p + '.svg');
const ROCKET_H = 150, S1 = ROCKET_H / 280;   // in-game rocket scale

function cross(x, y, k, col = 'red') {
  const s = 7;
  return `<div style="position:absolute;left:${x * k - s}px;top:${y * k - 1}px;width:${2 * s}px;height:2px;background:${col}"></div>` +
    `<div style="position:absolute;left:${x * k - 1}px;top:${y * k - s}px;width:2px;height:${2 * s}px;background:${col}"></div>`;
}
function boxDiv(b, k) {
  const [x0, y0, x1, y1] = b;
  return `<div style="position:absolute;left:${x0 * k}px;top:${y0 * k}px;width:${(x1 - x0) * k}px;height:${(y1 - y0) * k}px;border:2px dashed rgba(255,255,255,.6);box-sizing:border-box"></div>`;
}
function cell(src, w, h, marks = '') {
  return `<div style="position:relative;width:${w}px;height:${h}px;outline:1px dashed rgba(255,255,255,.18)">` +
    `<img src="${src}" style="position:absolute;left:0;top:0;width:${w}px;height:${h}px">${marks}</div>`;
}
function row(bg, cells, pad = 12) {
  return `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:${pad}px;padding:${pad}px;background:${bg}">${cells.join('')}</div>`;
}
async function shot(page, html, name, width) {
  await page.setContent(`<html><body style="margin:0;display:inline-block;width:${width}px">${html}</body></html>`);
  await page.waitForTimeout(400);
  await (await page.$('body')).screenshot({ path: path.join(OUT, name) });
}
// rocket + Mika composite, scale s (rocket px per viewBox unit), rotation rad about the com, in a square cell
function composite(s, rotRad, pose, marks, flame = true) {
  const bs = s * RP.mikaScale;
  const cw = Math.ceil(300 * s), chh = Math.ceil(330 * s);
  const ox = (cw - 160 * s) / 2, oy = (chh - 280 * s) / 2 - 10 * s;
  let h = `<div style="position:relative;width:${cw}px;height:${chh}px;outline:1px dashed rgba(255,255,255,.18);overflow:hidden">`;
  h += `<div style="position:absolute;left:${ox}px;top:${oy}px;width:${160 * s}px;height:${280 * s}px;` +
    `transform-origin:${RP.com[0] * s}px ${RP.com[1] * s}px;transform:rotate(${rotRad}rad)">`;
  if (flame) h += `<img src="${uri(file('flame'))}" style="position:absolute;left:${(RP.nozzle[0] - 30 * 0.9) * s}px;top:${(RP.nozzle[1] - 4) * s}px;width:${60 * 0.9 * s}px;height:${100 * 0.9 * s}px">`;
  h += `<img src="${uri(file('rocket_back'))}" style="position:absolute;left:0;top:0;width:${160 * s}px;height:${280 * s}px">`;
  h += `<img src="${uri(file('mika_ride_' + pose))}" style="position:absolute;left:${RP.seat[0] * s - BP.waist[0] * bs}px;` +
    `top:${RP.seat[1] * s - BP.waist[1] * bs}px;width:${200 * bs}px;height:${200 * bs}px">`;
  h += `<img src="${uri(file('rocket_front'))}" style="position:absolute;left:0;top:0;width:${160 * s}px;height:${280 * s}px">`;
  if (marks) h += cross(RP.seat[0], RP.seat[1], s, '#f0f') + cross(RP.nozzle[0], RP.nozzle[1], s) +
    cross(RP.com[0], RP.com[1], s, '#0cf') + cross(RP.nose[0], RP.nose[1], s, '#ff0') +
    `<div style="position:absolute;left:0;top:${RP.rim * s}px;width:${160 * s}px;height:1px;background:rgba(255,0,255,.5)"></div>` +
    `<div style="position:absolute;left:0;top:0;width:${160 * s}px;height:${280 * s}px;outline:1px dotted rgba(255,255,255,.6)"></div>`;
  return h + '</div></div>';
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 3000, height: 1400 } });
  const srcs = RIDE.map(p => uri(file('mika_ride_' + p)));

  // ---- ride frames
  const px1 = 110;   // ride frame px in game on phones (≈ 0.62 × rocketH)
  const k3 = px1 * 3 / 200;
  const marks = cross(BP.waist[0], BP.waist[1], k3) + cross(BP.head[0], BP.head[1], k3, '#0cf') +
    cross(BP.hatTop[0], BP.hatTop[1], k3, '#f0f') + boxDiv(BP.box, k3);
  const small = Object.keys(SKY).map(k => row(SKY[k], srcs.map(s => cell(s, px1, px1)), 6)).join('');
  const big = row(SKY.spring, srcs.slice(0, 5).map(s => cell(s, px1 * 3, px1 * 3, marks))) +
    row(SKY.dark, srcs.slice(5).map(s => cell(s, px1 * 3, px1 * 3, marks)));
  await shot(page, small + big, 'mika_ride.png', 1800);

  const res = await page.evaluate(async ({ list, idle }) => {
    const load = async (src) => { const im = new Image(); im.src = src; await im.decode(); const c = document.createElement('canvas'); c.width = c.height = 200; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 200, 200); return x.getImageData(0, 0, 200, 200).data; };
    const base = await load(idle);
    const out = {};
    for (const [name, src] of list) {
      const d = await load(src);
      let diff = 0;
      // body region: lower torso between the arms, below the scarf
      for (let y = 160; y < 196; y++) for (let x = 78; x < 130; x++) {
        const i = (y * 200 + x) * 4;
        if (Math.abs(d[i] - base[i]) + Math.abs(d[i + 1] - base[i + 1]) + Math.abs(d[i + 2] - base[i + 2]) + Math.abs(d[i + 3] - base[i + 3]) > 8) diff++;
      }
      let y1 = 0, x0 = 200, x1 = 0, y0 = 200;
      for (let y = 0; y < 200; y++) for (let x = 0; x < 200; x++) if (d[(y * 200 + x) * 4 + 3] > 8) { y1 = Math.max(y1, y); y0 = Math.min(y0, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
      out[name] = { bodyDiffPx: diff, bbox: [x0, y0, x1 + 1, y1 + 1] };
    }
    return out;
  }, { list: RIDE.map((p, i) => [p, srcs[i]]), idle: srcs[0] });
  console.log(JSON.stringify(res));

  // ---- rocket composites
  const rots = [0, 0.5, -0.5, 1.2, -1.2];
  const S3 = S1 * 3;
  let html = Object.keys(SKY).map(k => row(SKY[k], [
    ...rots.map(r => composite(S1, r, k === 'winter' ? 'look' : 'idle', false)),
    cell(uri(file('rocket_back')), 160 * S1, 280 * S1), cell(uri(file('rocket_front')), 160 * S1, 280 * S1),
  ], 8)).join('');
  html += row(SKY.summer, rots.map(r => composite(S3, r, 'idle', true)));
  html += row(SKY.autumn, ['idle', 'cheer', 'think', 'oops', 'wave', 'look'].map(p => composite(S3 * 0.8, 0, p, false)));
  await shot(page, html, 'mika_rocket.png', 2500);

  // ---- extras
  const st = ['stand', 'dance', 'title'].map(p => uri(file('mika_' + p)));
  const oth = [['robin', 160, 140, 90], ['robin_call', 160, 140, 90], ['possum', 180, 200, 120], ['possum_swing', 180, 200, 120],
    ['flame', 60, 100, 40]].map(([n, w, h, s]) => [uri(file(n)), w, h, s]);
  const icon = uri(path.join(ROOT, 'game', 'assets', 'default', 'icon.svg'));
  let ex = Object.keys(SKY).map(k => row(SKY[k], [...st.map(s => cell(s, 180, 180)), ...oth.map(([s, w, h, px]) => cell(s, px, px * h / w)),
    ...oth.slice(0, 4).map(([s, w, h, px]) => cell(s, px * 2.5, px * 2.5 * h / w))], 8)).join('');
  ex += row(SKY.summer, [...st.map(s => cell(s, 420, 420, cross(BP.stand.feet[0], BP.stand.feet[1], 1.4) + boxDiv(BP.stand.box, 1.4))),
    cell(uri(file('flame')), 120, 200)]);
  ex += row('#333', [cell(icon, 512, 512), cell(icon, 180, 180), cell(icon, 60, 60)]);
  await shot(page, ex, 'mika_extras.png', 2600);
  await b.close();
})();
