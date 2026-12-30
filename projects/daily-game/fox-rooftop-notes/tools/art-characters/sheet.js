// Contact sheet for the character art: node tools/art-characters/sheet.js [out.png]
// 1) every sprite at its drawn size on six backgrounds (light, night blue, the
//    four season roofs: slate, wood, rust, snow);
// 2) every sprite at 4x (2.5x for Juni/Hoot) on light, night blue and snow, with
//    the anchor marked (magenta cross);
// 3) strips at 2x: Juni walk (idle/walk1/idle/walk2), Hoot (fly1/fly2/catch),
//    soot roll 0/90/180/270 with the unrotated face, notes rotated -0.45/0/+0.45 rad.
// Copies the result to docs/art/characters_sheet.png.
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..');
const A = path.join(ROOT, 'game', 'assets', 'default');
const OUT = process.argv[2] || path.join(__dirname, 'out', 'sheet.png');
const DOC = path.join(ROOT, 'docs', 'art', 'characters_sheet.png');

const S = [ // name, viewBox w,h, drawn w,h, anchor
  ['juni_idle', 120, 120, 72, 72, [60, 114]], ['juni_walk1', 120, 120, 72, 72, [60, 114]],
  ['juni_walk2', 120, 120, 72, 72, [60, 114]], ['juni_happy', 120, 120, 72, 72, [60, 114]],
  ['juni_hurt', 120, 120, 72, 72, [60, 114]], ['juni_sleep', 120, 120, 72, 72, [60, 114]],
  ['soot_body', 100, 100, 56, 56, [50, 96]], ['soot_face', 100, 100, 56, 56, [50, 52]],
  ['soot_face_dizzy', 100, 100, 56, 56, [50, 52]],
  ['note_0', 64, 64, 40, 40, [32, 32]], ['note_1', 64, 64, 40, 40, [32, 32]],
  ['note_2', 64, 64, 40, 40, [32, 32]], ['note_3', 64, 64, 40, 40, [32, 32]],
  ['cocoa', 64, 64, 36, 36, [32, 32]],
  ['hoot_fly1', 100, 100, 64, 64, [50, 52]], ['hoot_fly2', 100, 100, 64, 64, [50, 52]],
  ['hoot_catch', 100, 100, 64, 64, [50, 52]],
  ['heart_full', 40, 36, 26, 24, null], ['heart_empty', 40, 36, 26, 24, null],
  ['icon', 256, 256, 96, 96, null],
];
const BG_ALL = [['light', '#f3ede2', '#000'], ['night blue', '#2a2d4a', '#fff'],
  ['spring slate', '#4b5a73', '#fff'], ['summer wood', '#8a6440', '#fff'],
  ['autumn rust', '#94503a', '#fff'], ['winter snow', '#dfe8f2', '#000']];
const BG_BIG = [BG_ALL[0], BG_ALL[1], BG_ALL[5]];
const src = n => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n + '.svg')).toString('base64');
const find = n => S.find(s => s[0] === n);
const box = (w, h, inner) => `<div style="position:relative;display:inline-block;margin:4px;vertical-align:bottom;` +
  `width:${w}px;height:${h}px;outline:1px dashed rgba(128,128,128,.35)">${inner}</div>`;

function cell(s, k, mark, tf) {
  const [n, vw, vh, w, h, anc] = s;
  const W = w * k, H = h * k;
  let m = '';
  if (mark && anc) {
    const x = anc[0] / vw * W, y = anc[1] / vh * H;
    m = `<div style="position:absolute;left:${x - 6}px;top:${y}px;width:12px;height:1px;background:#f0f"></div>` +
        `<div style="position:absolute;left:${x}px;top:${y - 6}px;width:1px;height:12px;background:#f0f"></div>`;
  }
  const t = tf ? `;transform:${tf}` : '';
  return box(W, H, `<img src="${src(n)}" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px${t}">${m}`);
}

function sootRot(k, deg, dizzy) {
  const W = 56 * k;
  return box(W, W,
    `<img src="${src('soot_body')}" style="position:absolute;left:0;top:0;width:${W}px;transform:rotate(${deg}deg)">` +
    `<img src="${src(dizzy ? 'soot_face_dizzy' : 'soot_face')}" style="position:absolute;left:0;top:0;width:${W}px">`);
}

const strips = k =>
  ' walk: ' + ['juni_idle', 'juni_walk1', 'juni_idle', 'juni_walk2'].map(n => cell(find(n), k, k > 1)).join('') +
  ' hoot: ' + ['hoot_fly1', 'hoot_fly2', 'hoot_catch'].map(n => cell(find(n), k, k > 1)).join('') +
  '<br> soot roll: ' + [0, 90, 180, 270].map(d => sootRot(k, d, false)).join('') + sootRot(k, 45, true) +
  ' notes sway: ' + [0, 1, 2, 3].map(i => [-0.45, 0, 0.45].map(r => cell(find('note_' + i), k, false, `rotate(${r}rad)`)).join('')).join(' | ');

let html = '<html><body style="margin:0;font:12px sans-serif">';
for (const [bn, bg, fg] of BG_ALL) {
  html += `<div style="background:${bg};padding:6px;color:${fg}">${bn} ${bg} — drawn size<br>`;
  html += S.map(s => cell(s, 1, false)).join('') + '</div>';
}
for (const [bn, bg, fg] of BG_BIG) {
  html += `<div style="background:${bg};padding:8px;color:${fg}">${bn} — 4x (2.5x for Juni/Hoot; magenta = anchor)<br>`;
  html += S.filter(s => s[0] !== 'icon').map(s => cell(s, s[3] > 60 ? 2.5 : 4, true)).join('');
  html += cell(find('icon'), 2, false) + '</div>';
}
for (const [bn, bg, fg] of [BG_ALL[1], BG_ALL[5]]) {
  html += `<div style="background:${bg};padding:8px;color:${fg}">strips at 2x on ${bn}:<br>${strips(2)}</div>`;
}
html += '</body></html>';

(async () => {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1600, height: 800 } });
  await p.setContent(html);
  await p.waitForTimeout(400);
  await p.screenshot({ path: OUT, fullPage: true });
  await b.close();
  fs.mkdirSync(path.dirname(DOC), { recursive: true });
  fs.copyFileSync(OUT, DOC);
  console.log('wrote', OUT, 'and', DOC);
})();
