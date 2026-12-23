// Contact sheet + mock scene for Pebble's Dino Catch characters/items (DESIGN §4.1).
// Usage: node sheet.js [assetDir] [outDir]
// Writes docs/art/characters_sheet.png (in-game size on light/dark, 4x, animation strips, anchors)
// and docs/art/characters_scene.png (mock 960x540 scene with the world anchors marked).
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const DIR = process.argv[2] || path.join(__dirname, '../../game/assets/default');
const OUTD = process.argv[3] || path.join(__dirname, '../../docs/art');
const uri = n => 'data:image/svg+xml;base64,' + fs.readFileSync(`${DIR}/${n}.svg`).toString('base64');

// in-game drawn sizes
const SIZE = {
  pebble: [96, 80], basket: [52, 39], basket_front: [52, 39], egg_blue: [32, 32], egg_coral: [32, 32], egg_mint: [32, 32], egg_gold: [44, 44],
  pinecone: [46, 40], pinecone_2: [46, 40], mama: [180, 150], mama_hup: [180, 150], mama_step: [180, 150], sprout: [112, 96],
  heart_full: [28, 28], heart_empty: [28, 28], nest: [46, 52], lilypad: [28, 28], windsock: [46, 34], footprint: [52, 26], icon: [64, 64],
};
const sz = n => SIZE[n] || SIZE[n.split('_')[0]];
const PEB = ['idle', 'happy', 'dizzy', 'hop'].map(n => 'pebble_' + n);
const SPR = ['idle', 'walk', 'catch'].map(n => 'sprout_' + n);
const MAMA = ['mama', 'mama_step', 'mama_hup'];
const ITEMS = ['egg_blue', 'egg_coral', 'egg_mint', 'egg_gold', 'pinecone', 'pinecone_2', 'heart_full', 'heart_empty', 'nest', 'lilypad', 'windsock', 'footprint'];
const ALL = [...PEB, 'basket', 'basket_front', ...ITEMS, ...SPR, ...MAMA];
const img = (n, s = 1) => { const [w, h] = sz(n); return `<img src="${uri(n)}" width="${w * s}" height="${h * s}">`; };
const BGS = [['light', '#f4efe0'], ['meadow', '#8fb56a'], ['dark', '#2f2a48']];

// crosshair at (x,y) in an absolutely positioned box
const cross = (x, y, c = 'red') => `<div style="position:absolute;left:${x - 6}px;top:${y - .5}px;width:12px;height:1px;background:${c}"></div><div style="position:absolute;left:${x - .5}px;top:${y - 6}px;width:1px;height:12px;background:${c}"></div>`;
const hline = (y, w, c) => `<div style="position:absolute;left:0;top:${y}px;width:${w}px;height:1px;background:${c}"></div>`;
// a sprite at k x viewBox size with anchors (viewBox coords)
function anchored(n, vw, vh, k, marks, lines = []) {
  return `<div style="position:relative;display:inline-block"><img src="${uri(n)}" width="${vw * k}" height="${vh * k}" style="outline:1px dashed #0005;display:block">`
    + lines.map(([y, c]) => hline(y * k, vw * k, c)).join('') + marks.map(([x, y, c]) => cross(x * k, y * k, c)).join('') + '</div>';
}
const row = (bg, html, label = '') => `<div class="p" style="background:${bg}">${label ? `<b>${label}</b>` : ''}${html}</div>`;

// Pebble + basket composed like the game: body centre (X,Y); basket rim at (X - 8, Y - 39) drawn 52x39
function pebbleCombo(frame, item, hop = 0) {
  const W = 130, H = 130, X = 62, Y = 92 - hop;
  const im = (n, x, y, w, h, st = '') => `<image href="${uri(n)}" x="${x}" y="${y}" width="${w}" height="${h}"/>`;
  const rx = X - 8, ry = Y - 39;
  const [iw, ih] = item ? sz(item) : [0, 0];
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<ellipse cx="${X}" cy="${92 + 30}" rx="28" ry="4" fill="#0002"/>
${im(frame, X - 48, Y - 46.4, 96, 80)}
${im('basket', rx - 26, ry - 9.1, 52, 39)}
${item ? im(item, rx - iw / 2, ry - ih * 0.6, iw, ih) : ''}
${im('basket_front', rx - 26, ry - 9.1, 52, 39)}
</svg>`;
}

const sheet = () => {
  let h = '';
  for (const [l, bg] of BGS) h += row(bg, ALL.map(n => img(n)).join('') + img('icon', .5) + img('icon'), `1x ${l}`);
  for (const [l, bg] of BGS) h += row(bg, pebbleCombo('pebble_idle', 'egg_blue') + pebbleCombo('pebble_happy', 'egg_gold') + pebbleCombo('pebble_dizzy', 'pinecone') + pebbleCombo('pebble_hop', 'egg_mint', 16), `combo ${l}`);
  // 4x
  for (const [l, bg] of [BGS[0], BGS[2]]) {
    h += row(bg, PEB.map(n => img(n, 4)).join(''), `4x ${l}`);
    h += row(bg, ['basket', 'basket_front', 'egg_blue', 'egg_coral', 'egg_mint', 'egg_gold'].map(n => img(n, 4)).join(''));
    h += row(bg, ['pinecone', 'pinecone_2', 'nest', 'lilypad', 'windsock', 'footprint', 'heart_full', 'heart_empty'].map(n => img(n, 3)).join(''));
    h += row(bg, SPR.map(n => img(n, 3)).join(''));
    h += row(bg, MAMA.map(n => img(n, 2)).join('') + `<img src="${uri('icon')}" width="256" height="256">`);
  }
  // grayscale check: eggs vs pinecone
  h += `<div class="p" style="background:#8fb56a;filter:grayscale(1)"><b>gray</b>${['egg_blue', 'egg_coral', 'egg_mint', 'egg_gold', 'pinecone'].map(n => img(n, 2)).join('')}${pebbleCombo('pebble_idle', 'egg_coral')}</div>`;
  // anchors (3x): Pebble body centre (60,58) red, feet y 94 orange line, back top y 43 blue line + basket bottom (54,43);
  h += row('#f4efe0', PEB.map(n => anchored(n, 120, 100, 3, [[60, 58, 'red'], [54, 43, 'blue']], [[43, '#00f8'], [94, '#f808'], [98, '#f008']])).join(''), 'anchors');
  h += row('#f4efe0', anchored('basket', 80, 60, 4, [[40, 14, 'red']], [[56, '#00f8']]) + anchored('egg_blue', 48, 48, 4, [[24, 25, 'red']]) + anchored('egg_gold', 64, 64, 3, [[32, 33, 'red']]) + anchored('pinecone', 64, 56, 3, [[32, 28, 'red']]));
  h += row('#f4efe0', MAMA.map(n => anchored(n, 240, 200, 2, [[120, 172, 'red'], [104, 23, 'magenta']], [[172, '#f008'], [120, '#0a08']])).join(''));
  h += row('#f4efe0', SPR.map(n => anchored(n, 140, 120, 3, [[60, 75, 'red'], [118, 10, 'magenta']], [[114, '#f008']])).join(''));
  return h;
};

// Mock scene, 960x540: simple bands standing in for the season art.
function scene() {
  const im = (n, x, y, w, h, extra = '') => `<image href="${uri(n)}" x="${x}" y="${y}" width="${w}" height="${h}" ${extra}/>`;
  const cx = (x, y, c = '#f0f') => `<path d="M${x - 7},${y} L${x + 7},${y} M${x},${y - 7} L${x},${y + 7}" stroke="${c}" stroke-width="1.4"/>`;
  const mama = [480, 318], peb = [300, 430], spr = [650, 428];
  let reeds = '';
  for (let x = 0; x < 960; x += 9) reeds += `<path d="M${x},380 Q${x + 3},${340 - (x * 7 % 30)} ${x + 1 + (x % 5)},${312 - (x * 13 % 26)}" stroke="#6d8f55" stroke-width="4" fill="none" stroke-linecap="round" opacity=".9"/>`;
  return `<svg width="960" height="540" viewBox="0 0 960 540" xmlns="http://www.w3.org/2000/svg">
<defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe3f7"/><stop offset="1" stop-color="#f6e6ef"/></linearGradient></defs>
<rect width="960" height="540" fill="url(#sk)"/>
<path d="M0,250 C200,210 360,260 520,230 C700,200 820,250 960,230 L960,320 L0,320 Z" fill="#b9cfa6"/>
<rect y="300" width="960" height="18" fill="#a7c08e"/>
<rect y="318" width="960" height="122" fill="#8fbcc8"/>
<rect y="0" width="960" height="64" fill="#0002"/>
${im('mama_hup', mama[0] - 90 - 260, mama[1] - 129, 180, 150)}
${im('mama', mama[0] - 90, mama[1] - 129, 180, 150)}
${im('mama_step', mama[0] - 90 + 240, mama[1] - 129, 180, 150, `transform="translate(${2 * (mama[0] + 240)},0) scale(-1,1)"`)}
${reeds}
<path d="M0,446 C200,436 700,450 960,440 L960,540 L0,540 Z" fill="#a8c98a"/>
${im('footprint', 640 - 26, 478 - 13, 52, 26)}${im('footprint', 300 - 26, 478 - 13, 52, 26, 'opacity=".6"')}
${im('egg_blue', 120, 150, 32, 32)}${im('egg_coral', 200, 120, 32, 32, 'transform="rotate(30 216 136)"')}${im('egg_mint', 820, 140, 32, 32)}
${im('egg_gold', 400, 100, 44, 44)}${im('pinecone', 560, 120, 46, 40)}
${im('egg_mint', 120, 478, 32, 32)}${im('pinecone_2', 840, 470, 46, 40)}
${im('sprout_walk', spr[0] - 48, spr[1] - 60, 112, 96)}
${im('egg_coral', 696 - 16, 376 - 22, 32, 32)}
${im('pebble_idle', peb[0] - 48, peb[1] - 46.4, 96, 80)}
${im('basket', peb[0] - 8 - 26, 391 - 9.1, 52, 39)}${im('egg_blue', peb[0] - 8 - 16, 391 - 20, 32, 32)}${im('basket_front', peb[0] - 8 - 26, 391 - 9.1, 52, 39)}
${im('pebble_hop', 160 - 48, 400 - 46.4, 96, 80)}${im('basket', 152 - 26, 361 - 9.1, 52, 39)}${im('basket_front', 152 - 26, 361 - 9.1, 52, 39)}
${im('pebble_dizzy', 860 - 48, 430 - 46.4, 96, 80, `transform="translate(1720,0) scale(-1,1)"`)}${im('basket', 868 - 26, 391 - 9.1, 52, 39)}${im('basket_front', 868 - 26, 391 - 9.1, 52, 39)}
${[20, 52, 84].map((x, i) => im(i < 2 ? 'heart_full' : 'heart_empty', x, 18, 28, 28)).join('')}${im('nest', 880, 6, 46, 52)}${im('lilypad', 830, 18, 28, 28)}${im('windsock', 440, 14, 46, 34)}
${cx(mama[0], mama[1], 'red')}${cx(468, 206)}
${cx(peb[0], peb[1], 'red')}${cx(peb[0], 391)}<path d="M${peb[0] - 36},391 L${peb[0] + 36},391" stroke="#f0f" stroke-width="1" stroke-dasharray="3 3"/>
${cx(spr[0], spr[1], 'red')}${cx(696, 376)}<path d="M666,376 L726,376" stroke="#f0f" stroke-width="1" stroke-dasharray="3 3"/>
<path d="M0,492 L960,492" stroke="#f008" stroke-dasharray="4 4"/>
</svg>`;
}

const css = `<style>body{margin:0;background:#777;font:12px sans-serif}.p{display:flex;flex-wrap:wrap;gap:12px;padding:10px;align-items:flex-end}b{writing-mode:vertical-lr;color:#c33}</style>`;
async function shot(b, name, body, width = 1500, scale = 1) {
  const p = await b.newPage({ viewport: { width, height: 400 }, deviceScaleFactor: scale });
  await p.setContent(`<html><body>${css}${body}</body></html>`);
  await p.waitForTimeout(400);
  const out = path.join(OUTD, name);
  await p.screenshot({ path: out, fullPage: true });
  await p.close();
  console.log(out);
}
(async () => {
  fs.mkdirSync(OUTD, { recursive: true });
  const b = await chromium.launch();
  const only = process.argv[4];
  if (!only || only === 'sheet') await shot(b, 'characters_sheet.png', sheet(), 1600);
  if (!only || only === 'scene') await shot(b, 'characters_scene.png', scene(), 960);
  await b.close();
})();
