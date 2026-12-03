#!/usr/bin/env node
// Contact sheet for the character art of Bloop's Reef Reel.
// - every asset at in-game drawn size and at 4x, on light (#e6f6f4) and dark teal (#1f5566)
// - Bloop's 4 frames side by side with guides: skids line y=150 + arm tip (magenta), body centre (green)
// - Inky / Inky waving side by side; shells inside bubble.svg
// - a mock scene (960x540): Bloop on the balcony, line from the arm tip to the claw
// Also checks every SVG parses in the browser (naturalWidth > 0).
// Output: docs/art/characters_sheet.png and docs/art/characters_zoom.png
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const A = path.join(ROOT, 'game/assets/default');
const uri = (n) => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n)).toString('base64');

const ITEMS = [ // name, drawn w, drawn h
  ['basket.svg', 44, 44], ['hook.svg', 24, 36], ['shell_pink.svg', 40, 40], ['shell_mint.svg', 40, 40],
  ['shell_purple.svg', 40, 40], ['shell_gold.svg', 44, 44], ['bubble.svg', 62, 62], ['puffer.svg', 64, 53],
  ['puffer_puffed.svg', 80, 80], ['fish_a.svg', 50, 30], ['fish_b.svg', 50, 30], ['spool.svg', 34, 34],
  ['inky.svg', 72, 72], ['inky_wave.svg', 72, 72], ['icon.svg', 32, 32],
];
const FRAMES = ['idle', 'reel', 'happy', 'oops'];
const BG = { light: '#e6f6f4', dark: '#1f5566' };
const { TIPS } = (() => { // read the tips without re-running the writer: parse the generator source
  const src = fs.readFileSync(path.join(__dirname, 'gen.js'), 'utf8');
  return { TIPS: eval('(' + src.match(/const TIPS = (\{[^;]*\});/)[1] + ')') };
})();

function cross(x, y, c) {
  return `<div style="position:absolute;left:${x - 8}px;top:${y - 0.5}px;width:16px;height:1px;background:${c}"></div>` +
    `<div style="position:absolute;left:${x - 0.5}px;top:${y - 8}px;width:1px;height:16px;background:${c}"></div>`;
}
function bloopFrame(fr, size, guides) {
  const k = size / 160;
  const [tx, ty] = TIPS[fr];
  return `<div style="position:relative;display:inline-block;width:${size}px;height:${size}px;margin:4px;${guides ? 'outline:1px dashed rgba(127,127,127,.4)' : ''}">
    <img src="${uri('bloop_' + fr + '.svg')}" style="position:absolute;left:0;top:0;width:${size}px;height:${size}px">
    ${guides ? `<div style="position:absolute;left:0;top:${150 * k}px;width:100%;height:1px;background:#f0f"></div>${cross(tx * k, ty * k, '#f0f')}${cross(72 * k, 98 * k, '#0c0')}` : ''}
  </div>`;
}
function panel(bg) {
  const fg = bg === 'light' ? '#123' : '#fff';
  let h = `<div style="background:${BG[bg]};padding:10px;color:${fg}">`;
  h += `<div style="font:bold 14px sans-serif">${bg} - in-game size</div><div style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:14px">`;
  for (const fr of FRAMES) h += `<img src="${uri('bloop_' + fr + '.svg')}" width="128" height="128">`;
  for (const [n, w, hh] of ITEMS) h += `<div style="text-align:center;font:10px sans-serif"><img src="${uri(n)}" width="${w}" height="${hh}"><br>${n.replace('.svg', '')}</div>`;
  h += `</div><div style="font:bold 14px sans-serif;margin-top:8px">shells in bubbles (in-game size)</div><div style="display:flex;gap:10px">`;
  for (const g of ['pink', 'mint', 'purple', 'gold']) {
    const gs = g === 'gold' ? 44 : 40;
    h += `<div style="position:relative;width:62px;height:62px"><img src="${uri('shell_' + g + '.svg')}" style="position:absolute;left:${31 - gs / 2}px;top:${31 - gs / 2}px;width:${gs}px"><img src="${uri('bubble.svg')}" style="position:absolute;left:0;top:0;width:62px"></div>`;
  }
  h += `</div><div style="font:bold 14px sans-serif;margin-top:8px">Bloop frames 2x (magenta = skids line y150 + arm tip, green = body centre)</div><div>`;
  for (const fr of FRAMES) h += bloopFrame(fr, 256, true);
  h += `</div><div style="font:bold 14px sans-serif;margin-top:8px">4x</div><div style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:10px">`;
  for (const [n, w, hh] of ITEMS) {
    const s = n === 'icon.svg' ? 4 : n.startsWith('puffer') || n === 'bubble.svg' || n.startsWith('inky') ? 3 : 4;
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
  let h = `<div style="position:relative;width:${W}px;height:${H}px;overflow:hidden;background:linear-gradient(#5fb3b0,#1f5566)">`;
  h += `<div style="position:absolute;left:0;top:150px;width:${holeX - 32}px;height:40px;background:#e8a98f;border-bottom:4px solid #9a5a46"></div>`;
  h += `<div style="position:absolute;left:${holeX + 32}px;top:150px;width:${W - holeX - 32}px;height:40px;background:#e8a98f;border-bottom:4px solid #9a5a46"></div>`;
  h += `<svg style="position:absolute;left:0;top:0" width="${W}" height="${H}"><line x1="${holeX - 4}" y1="${tipY}" x2="${holeX - 4}" y2="${hookY - 18 + 2 * 36 / 48}" stroke="#e8f4ff" stroke-width="1.4"/></svg>`;
  h += it('basket.svg', bx - 6, 150 - 22 + 0.5, 44, 44);
  h += `<img src="${uri('bloop_idle.svg')}" style="position:absolute;left:${bx}px;top:${by}px;width:128px;height:128px">`;
  h += it('hook.svg', holeX - 4, hookY, 24, 36);
  const shellB = (g, x, y) => it('shell_' + g + '.svg', x, y, g === 'gold' ? 44 : 40, g === 'gold' ? 44 : 40) + it('bubble.svg', x, y, 62, 62);
  h += shellB('pink', 260, 250) + shellB('mint', 700, 340) + shellB('purple', 330, 450) + shellB('gold', 620, 230);
  h += it('puffer.svg', 820, 270, 64, 53, true) + it('puffer_puffed.svg', 150, 360, 80, 80);
  h += it('fish_a.svg', 560, 420, 50, 30) + it('fish_b.svg', 120, 230, 50, 30, true) + it('fish_b.svg', 860, 470, 50, 30);
  h += it('inky.svg', 400, 320, 72, 72);
  for (let i = 0; i < 3; i++) h += it('spool.svg', 30 + i * 38, 26, 34, 34);
  h += `</div>`;
  return h;
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  // parse check
  const names = fs.readdirSync(A).filter((n) => n.endsWith('.svg') && (/^(bloop_|inky|shell_|puffer|basket|hook|bubble|fish_|spool|icon)/.test(n)));
  await page.setContent(`<!doctype html><body>${names.map((n) => `<img data-n="${n}" src="${uri(n)}">`).join('')}</body>`);
  await page.waitForTimeout(300);
  const bad = await page.$$eval('img', (els) => els.filter((e) => !(e.complete && e.naturalWidth > 0)).map((e) => e.dataset.n));
  console.log('parsed', names.length, 'svgs; broken:', bad.length ? bad.join(', ') : 'none');
  await page.setContent(`<!doctype html><html><body style="margin:0;width:1200px">${panel('light')}${panel('dark')}<div style="padding:10px;background:#333">${scene()}</div></body></html>`);
  await page.waitForTimeout(300);
  fs.mkdirSync(path.join(ROOT, 'docs/art'), { recursive: true });
  await page.screenshot({ path: path.join(ROOT, 'docs/art/characters_sheet.png'), fullPage: true });
  const z = `<!doctype html><body style="margin:0;background:${BG.light};width:1200px">` +
    FRAMES.map((n) => `<img src="${uri('bloop_' + n + '.svg')}" width="290" height="290">`).join('') +
    `<br><div style="background:${BG.dark};display:inline-block">` + ['shell_pink', 'shell_mint', 'shell_purple', 'shell_gold'].map((n) => `<img src="${uri(n + '.svg')}" width="180">`).join('') +
    `<img src="${uri('inky.svg')}" width="230"><img src="${uri('inky_wave.svg')}" width="230"></div>` +
    `<br><img src="${uri('puffer.svg')}" width="288"><img src="${uri('puffer_puffed.svg')}" width="288"><img src="${uri('hook.svg')}" width="128"><img src="${uri('basket.svg')}" width="200"><img src="${uri('spool.svg')}" width="160">` +
    `<br><img src="${uri('fish_a.svg')}" width="320"><img src="${uri('fish_b.svg')}" width="320"><img src="${uri('icon.svg')}" width="256"><img src="${uri('icon.svg')}" width="32" style="vertical-align:top"></body>`;
  await page.setContent(z);
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(ROOT, 'docs/art/characters_zoom.png'), fullPage: true });
  await browser.close();
  console.log('wrote docs/art/characters_sheet.png and characters_zoom.png');
})();
