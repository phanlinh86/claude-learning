// Contact sheet for the character art: node tools/art-characters/sheet.js [out.png]
// Renders every sprite at its drawn size and at 4x (3x for Dango) on light sand
// (#e9d3a0) and dark night (#22264a), with the anchor marked (magenta cross),
// plus: the carpet wave strip (idle/walk1/idle/walk2), the tumble body rotated
// 0/90/180/270 with the (unrotated) face over it, and the coins squashed to
// 100/50/15 % width (the flip). Also copies the result to docs/art/characters_sheet.png.
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..');
const A = path.join(ROOT, 'game', 'assets', 'default');
const OUT = process.argv[2] || path.join(__dirname, 'out', 'sheet.png');
const DOC = path.join(ROOT, 'docs', 'art', 'characters_sheet.png');

const S = [ // name, viewBox w,h, drawn w,h, anchor
  ['dango_idle', 120, 120, 72, 72, [60, 114]], ['dango_walk1', 120, 120, 72, 72, [60, 114]],
  ['dango_walk2', 120, 120, 72, 72, [60, 114]], ['dango_happy', 120, 120, 72, 72, [60, 114]],
  ['dango_hurt', 120, 120, 72, 72, [60, 114]], ['dango_sleep', 120, 120, 72, 72, [60, 114]],
  ['tumble_body', 100, 100, 56, 56, [50, 96]], ['tumble_face', 100, 100, 56, 56, [50, 52]],
  ['tumble_face_dizzy', 100, 100, 56, 56, [50, 52]],
  ['coin_0', 64, 64, 40, 40, [32, 32]], ['coin_1', 64, 64, 40, 40, [32, 32]],
  ['coin_2', 64, 64, 40, 40, [32, 32]], ['coin_3', 64, 64, 40, 40, [32, 32]],
  ['melon', 64, 64, 36, 36, [32, 32]], ['magnet', 64, 64, 40, 40, [32, 32]],
  ['heart_full', 40, 36, 26, 24, null], ['heart_empty', 40, 36, 26, 24, null],
  ['icon', 256, 256, 96, 96, null],
];
const BG = [['light sand', '#e9d3a0', '#000'], ['dark night', '#22264a', '#fff']];
const src = n => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n + '.svg')).toString('base64');
const find = n => S.find(s => s[0] === n);
const box = (w, h, inner) => `<div style="position:relative;display:inline-block;margin:4px;vertical-align:bottom;` +
  `width:${w}px;height:${h}px;outline:1px dashed rgba(128,128,128,.35)">${inner}</div>`;

function cell(s, k, mark) {
  const [n, vw, vh, w, h, anc] = s;
  const W = w * k, H = h * k;
  let m = '';
  if (mark && anc) {
    const x = anc[0] / vw * W, y = anc[1] / vh * H;
    m = `<div style="position:absolute;left:${x - 6}px;top:${y}px;width:12px;height:1px;background:#f0f"></div>` +
        `<div style="position:absolute;left:${x}px;top:${y - 6}px;width:1px;height:12px;background:#f0f"></div>`;
  }
  return box(W, H, `<img src="${src(n)}" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px">${m}`);
}

function tumbleRot(k, deg, dizzy) {
  const W = 56 * k;
  return box(W, W,
    `<img src="${src('tumble_body')}" style="position:absolute;left:0;top:0;width:${W}px;transform:rotate(${deg}deg)">` +
    `<img src="${src(dizzy ? 'tumble_face_dizzy' : 'tumble_face')}" style="position:absolute;left:0;top:0;width:${W}px">`);
}

function coinFlip(n, k, sx) {
  const W = 40 * k;
  return box(W, W, `<img src="${src(n)}" style="position:absolute;left:0;top:0;width:${W}px;transform:scaleX(${sx})">`);
}

const strips = k =>
  ' carpet: ' + ['dango_idle', 'dango_walk1', 'dango_idle', 'dango_walk2'].map(n => cell(find(n), k, k > 1)).join('') +
  ' tumble roll: ' + [0, 90, 180, 270].map(d => tumbleRot(k, d, false)).join('') + tumbleRot(k, 45, true) +
  '<br> coin flip: ' + [0, 1, 2, 3].map(i => [1, 0.5, 0.15].map(sx => coinFlip('coin_' + i, k, sx)).join('')).join(' | ');

let html = '<html><body style="margin:0;font:12px sans-serif">';
for (const [bn, bg, fg] of BG) {
  html += `<div style="background:${bg};padding:8px;color:${fg}">${bn} — drawn size<br>`;
  html += S.map(s => cell(s, 1, false)).join('') + '<br>' + strips(1) + '</div>';
}
for (const [bn, bg, fg] of BG) {
  html += `<div style="background:${bg};padding:8px;color:${fg}">${bn} — 4x (3x for Dango; magenta cross = anchor)<br>`;
  html += S.filter(s => s[0] !== 'icon').map(s => cell(s, s[3] > 60 ? 3 : 4, true)).join('');
  html += cell(find('icon'), 2.5, false) + '</div>';
}
html += `<div style="background:${BG[0][1]};padding:8px">strips at 2x on sand:<br>${strips(2)}</div>`;
html += '</body></html>';

(async () => {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1500, height: 800 } });
  await p.setContent(html);
  await p.waitForTimeout(300);
  await p.screenshot({ path: OUT, fullPage: true });
  await b.close();
  fs.mkdirSync(path.dirname(DOC), { recursive: true });
  fs.copyFileSync(OUT, DOC);
  console.log('wrote', OUT, 'and', DOC);
})();
