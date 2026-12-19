#!/usr/bin/env node
// Contact sheet for the character art of Gizmo's Apple Splash.
// - every asset at in-game drawn size and at 4x, on light (#eef7f8), pool water (#1f6f9a) and night water (#0f1f4d)
// - Gizmo's 4 frames with guides: feet line y=150 + rod tip (magenta), body centre (green), and all 4 overlaid
// - apples inside bubble.svg; the icon at 32 px
// - a mock scene (960x540): Gizmo on the balcony, line from the rod tip to the claw, basket, gauge
// Also checks every SVG parses in the browser (naturalWidth > 0).
// Output: docs/art/characters_sheet.png and docs/art/characters_zoom.png
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { TIPS, BODY_C } = require('./gen.js');

const ROOT = path.resolve(__dirname, '../..');
const A = path.join(ROOT, 'game/assets/default');
const uri = (n) => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n)).toString('base64');

const ITEMS = [ // name, drawn w, drawn h
  ['basket.svg', 44, 44], ['hook.svg', 24, 36], ['apple_red.svg', 40, 40], ['apple_green.svg', 40, 40],
  ['apple_yellow.svg', 40, 40], ['apple_gold.svg', 44, 44], ['bubble.svg', 62, 62], ['crab.svg', 64, 53],
  ['crab_snip.svg', 80, 80], ['fish_a.svg', 50, 30], ['fish_b.svg', 50, 30], ['spool.svg', 34, 34],
  ['gauge.svg', 72, 48], ['icon.svg', 32, 32],
];
const APPLES = ['red', 'green', 'yellow', 'gold'];
const FRAMES = ['idle', 'reel', 'happy', 'oops'];
const BG = { light: '#eef7f8', pool: '#1f6f9a', night: '#0f1f4d' };

function cross(x, y, c) {
  return `<div style="position:absolute;left:${x - 8}px;top:${y - 0.5}px;width:16px;height:1px;background:${c}"></div>` +
    `<div style="position:absolute;left:${x - 0.5}px;top:${y - 8}px;width:1px;height:16px;background:${c}"></div>`;
}
function guides(fr, k) {
  const [tx, ty] = TIPS[fr];
  return `<div style="position:absolute;left:0;top:${150 * k}px;width:100%;height:1px;background:#f0f"></div>${cross(tx * k, ty * k, '#f0f')}${cross(BODY_C[0] * k, BODY_C[1] * k, '#0c0')}`;
}
function gizmoFrame(fr, size) {
  const k = size / 160;
  return `<div style="position:relative;display:inline-block;width:${size}px;height:${size}px;margin:4px;outline:1px dashed rgba(127,127,127,.4)">
    <img src="${uri('gizmo_' + fr + '.svg')}" style="position:absolute;left:0;top:0;width:${size}px;height:${size}px">${guides(fr, k)}</div>`;
}
function overlay(size) {
  const k = size / 160;
  return `<div style="position:relative;display:inline-block;width:${size}px;height:${size}px;margin:4px;outline:1px dashed rgba(127,127,127,.4)">` +
    FRAMES.map((fr) => `<img src="${uri('gizmo_' + fr + '.svg')}" style="position:absolute;left:0;top:0;width:${size}px;height:${size}px;opacity:.3">`).join('') +
    guides('idle', k) + `</div>`;
}
function applesInBubbles() {
  let h = '<div style="display:flex;gap:10px">';
  for (const g of APPLES) {
    const gs = g === 'gold' ? 44 : 40;
    h += `<div style="position:relative;width:62px;height:62px"><img src="${uri('apple_' + g + '.svg')}" style="position:absolute;left:${31 - gs / 2}px;top:${31 - gs / 2}px;width:${gs}px"><img src="${uri('bubble.svg')}" style="position:absolute;left:0;top:0;width:62px"></div>`;
  }
  return h + '</div>';
}
function panel(bg) {
  const fg = bg === 'light' ? '#123' : '#fff';
  let h = `<div style="background:${BG[bg]};padding:10px;color:${fg}">`;
  h += `<div style="font:bold 14px sans-serif">${bg} ${BG[bg]} - in-game size</div><div style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:14px">`;
  for (const fr of FRAMES) h += `<img src="${uri('gizmo_' + fr + '.svg')}" width="128" height="128">`;
  for (const [n, w, hh] of ITEMS) h += `<div style="text-align:center;font:10px sans-serif"><img src="${uri(n)}" width="${w}" height="${hh}"><br>${n.replace('.svg', '')}</div>`;
  h += `</div><div style="font:bold 14px sans-serif;margin-top:8px">apples in bubbles (in-game size)</div>${applesInBubbles()}`;
  if (bg === 'light') {
    h += `<div style="font:bold 14px sans-serif;margin-top:8px">Gizmo 1.6x (magenta = feet line y150 + rod tip, green = body centre) + all 4 overlaid</div><div>`;
    for (const fr of FRAMES) h += gizmoFrame(fr, 256);
    h += overlay(256) + `</div>`;
  }
  h += `<div style="font:bold 14px sans-serif;margin-top:8px">4x</div><div style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:10px">`;
  for (const [n, w, hh] of ITEMS) {
    const s = n === 'icon.svg' ? 4 : /crab|bubble|gauge/.test(n) ? 3 : 4;
    h += `<img src="${uri(n)}" width="${w * s}" height="${hh * s}">`;
  }
  h += `</div></div>`;
  return h;
}
function scene() {
  const W = 960, H = 540, holeX = 480, k = 128 / 160;
  const bx = holeX - 4 - TIPS.idle[0] * k, by = 150 - 150 * k;
  const tipY = by + TIPS.idle[1] * k;
  const hookY = 330;
  const it = (n, x, y, w, hh, flip) => `<img src="${uri(n)}" style="position:absolute;left:${x - w / 2}px;top:${y - hh / 2}px;width:${w}px;height:${hh}px;${flip ? 'transform:scaleX(-1)' : ''}">`;
  let h = `<div style="position:relative;width:${W}px;height:${H}px;overflow:hidden;background:linear-gradient(#bfe9ff 0,#bfe9ff 150px,#7fe0e6 190px,#1f6f9a)">`;
  h += `<div style="position:absolute;left:0;top:150px;width:${holeX - 32}px;height:40px;background:#c99a62;border-bottom:4px solid #6e4a22"></div>`;
  h += `<div style="position:absolute;left:${holeX + 32}px;top:150px;width:${W - holeX - 32}px;height:40px;background:#c99a62;border-bottom:4px solid #6e4a22"></div>`;
  h += `<svg style="position:absolute;left:0;top:0" width="${W}" height="${H}"><line x1="${holeX - 4}" y1="${tipY}" x2="${holeX - 4}" y2="${hookY - 18 + 2 * 36 / 48}" stroke="#ffffff" stroke-width="1.4"/></svg>`;
  h += it('basket.svg', holeX - 118, 150 - 62 * 44 / 64 + 22, 44, 44);
  h += `<img src="${uri('gizmo_idle.svg')}" style="position:absolute;left:${bx}px;top:${by}px;width:128px;height:128px">`;
  h += it('gauge.svg', holeX + 150, 40, 72, 48);
  h += it('hook.svg', holeX - 4, hookY, 24, 36);
  const appleB = (g, x, y) => it('apple_' + g + '.svg', x, y, g === 'gold' ? 44 : 40, g === 'gold' ? 44 : 40) + it('bubble.svg', x, y, 62, 62);
  h += appleB('red', 300, 240) + appleB('green', 680, 340) + appleB('yellow', 360, 450) + appleB('gold', 610, 240);
  h += it('crab.svg', 800, 280, 64, 53, true) + it('crab_snip.svg', 160, 360, 80, 80);
  h += it('fish_a.svg', 560, 430, 50, 30) + it('fish_b.svg', 120, 240, 50, 30, true) + it('fish_b.svg', 860, 470, 50, 30);
  for (let i = 0; i < 3; i++) h += it('spool.svg', 30 + i * 38, 26, 34, 34);
  h += `</div>`;
  return h;
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  const names = fs.readdirSync(A).filter((n) => n.endsWith('.svg') && (/^(gizmo_|apple_|crab|basket|hook|bubble|fish_|spool|gauge|icon)/.test(n)));
  await page.setContent(`<!doctype html><body>${names.map((n) => `<img data-n="${n}" src="${uri(n)}">`).join('')}</body>`);
  await page.waitForTimeout(300);
  const bad = await page.$$eval('img', (els) => els.filter((e) => !(e.complete && e.naturalWidth > 0)).map((e) => e.dataset.n));
  console.log('parsed', names.length, 'svgs; broken:', bad.length ? bad.join(', ') : 'none');
  await page.setContent(`<!doctype html><html><body style="margin:0;width:1200px">${panel('light')}${panel('pool')}${panel('night')}<div style="padding:10px;background:#333">${scene()}</div></body></html>`);
  await page.waitForTimeout(300);
  fs.mkdirSync(path.join(ROOT, 'docs/art'), { recursive: true });
  await page.screenshot({ path: path.join(ROOT, 'docs/art/characters_sheet.png'), fullPage: true });
  const z = `<!doctype html><body style="margin:0;background:${BG.light};width:1200px">` +
    FRAMES.map((n) => `<img src="${uri('gizmo_' + n + '.svg')}" width="295" height="295">`).join('') +
    `<br><div style="background:${BG.pool};display:inline-block">` + APPLES.map((n) => `<img src="${uri('apple_' + n + '.svg')}" width="150">`).join('') +
    `<img src="${uri('crab.svg')}" width="270"><img src="${uri('crab_snip.svg')}" width="270"></div>` +
    `<div style="background:${BG.night};display:inline-block">` + APPLES.map((n) => `<img src="${uri('apple_' + n + '.svg')}" width="100">`).join('') + `<img src="${uri('fish_a.svg')}" width="200"><img src="${uri('fish_b.svg')}" width="200"><img src="${uri('hook.svg')}" width="100"></div>` +
    `<br><img src="${uri('gauge.svg')}" width="288"><img src="${uri('basket.svg')}" width="200"><img src="${uri('spool.svg')}" width="140">` +
    `<img src="${uri('icon.svg')}" width="256"><img src="${uri('icon.svg')}" width="32" style="vertical-align:top"><img src="${uri('icon.svg')}" width="64" style="vertical-align:top"></body>`;
  await page.setContent(z);
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(ROOT, 'docs/art/characters_zoom.png'), fullPage: true });
  await browser.close();
  console.log('wrote docs/art/characters_sheet.png and characters_zoom.png');
})();
