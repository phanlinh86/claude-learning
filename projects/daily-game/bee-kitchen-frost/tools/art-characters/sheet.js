// Contact sheet for the character art: node tools/art-characters/sheet.js [out.png]
// Renders every sprite at its drawn size on cream / honey wood / pale ice / navy,
// then at 4x (3x for the big ones) on cream and navy with the anchor marked
// (magenta cross), plus the Bizzy flap strip and the jelly wobble strip.
// Also copies the result to docs/art/characters_sheet.png.
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..');
const A = path.join(ROOT, 'game', 'assets', 'default');
const OUT = process.argv[2] || path.join(__dirname, 'out', 'sheet.png');
const DOC = path.join(ROOT, 'docs', 'art', 'characters_sheet.png');

const S = [ // name, viewBox w,h, drawn w,h, anchor
  ['bizzy_idle', 120, 120, 72, 72, [60, 114]], ['bizzy_walk1', 120, 120, 72, 72, [60, 114]],
  ['bizzy_walk2', 120, 120, 72, 72, [60, 114]], ['bizzy_happy', 120, 120, 72, 72, [60, 114]],
  ['bizzy_hurt', 120, 120, 72, 72, [60, 114]], ['bizzy_sleep', 120, 120, 72, 72, [60, 114]],
  ['jelly_1', 100, 80, 56, 45, [50, 76]], ['jelly_2', 100, 80, 56, 45, [50, 76]],
  ['jelly_dizzy', 100, 80, 56, 45, [50, 76]],
  ['flake_0', 64, 64, 40, 40, [32, 32]], ['flake_1', 64, 64, 40, 40, [32, 32]],
  ['flake_2', 64, 64, 40, 40, [32, 32]], ['flake_3', 64, 64, 40, 40, [32, 32]],
  ['honey', 64, 64, 36, 36, [32, 32]], ['shield', 120, 120, 92, 92, [60, 60]],
  ['heart_full', 40, 36, 26, 24, null], ['heart_empty', 40, 36, 26, 24, null],
  ['icon', 256, 256, 96, 96, null],
];
const BG = [['cream', '#f6ecd8'], ['honey wood', '#d2a066'], ['pale ice', '#e3f0f8'], ['navy', '#1d2a4a']];
const src = n => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n + '.svg')).toString('base64');
const find = n => S.find(s => s[0] === n);

function cell(s, k, mark, over) {
  const [n, , , w, h, anc] = s;
  const W = w * k, H = h * k;
  let m = '';
  if (mark && anc) {
    const x = anc[0] / s[1] * W, y = anc[1] / s[2] * H;
    m = `<div style="position:absolute;left:${x - 6}px;top:${y}px;width:12px;height:1px;background:#f0f"></div>` +
        `<div style="position:absolute;left:${x}px;top:${y - 6}px;width:1px;height:12px;background:#f0f"></div>`;
  }
  let o = '';
  if (over) { // shield drawn around Bizzy, centred on her body centre (60,64)
    const b = find('bizzy_idle'), bw = b[3] * k;
    o = `<img src="${src('bizzy_idle')}" style="position:absolute;left:${(W - bw) / 2}px;top:${H / 2 - 64 / 120 * bw}px;width:${bw}px">`;
  }
  return `<div style="position:relative;display:inline-block;margin:4px;vertical-align:bottom;outline:1px dashed rgba(128,128,128,.35)">` +
    `${o}<img src="${src(n)}" style="position:relative;width:${W}px;height:${H}px;display:block">${m}</div>`;
}

const strip = (k, mark) =>
  ' flap: ' + ['bizzy_idle', 'bizzy_walk1', 'bizzy_idle', 'bizzy_walk2'].map(n => cell(find(n), k, mark)).join('') +
  ' wobble: ' + ['jelly_1', 'jelly_2', 'jelly_1', 'jelly_2'].map(n => cell(find(n), k, mark)).join('') +
  ' shield on Bizzy: ' + cell(find('shield'), k, false, true);

let html = '<html><body style="margin:0;font:12px sans-serif">';
for (const [bn, bg] of BG) {
  const fg = bn === 'navy' ? '#fff' : '#000';
  html += `<div style="background:${bg};padding:8px;color:${fg}">${bn} — drawn size<br>`;
  html += S.map(s => cell(s, 1, false)).join('') + '<br>' + strip(1, false) + '</div>';
}
for (const [bn, bg] of [BG[0], BG[3]]) {
  const fg = bn === 'navy' ? '#fff' : '#000';
  html += `<div style="background:${bg};padding:8px;color:${fg}">${bn} — 4x (3x for 72+ px; magenta cross = anchor)<br>`;
  html += S.filter(s => s[0] !== 'icon' && s[0] !== 'shield').map(s => cell(s, s[3] > 60 ? 3 : 4, true)).join('');
  html += cell(find('shield'), 2, true, true) + cell(find('icon'), 2.5, false) + '</div>';
}
html += `<div style="background:${BG[2][1]};padding:8px">3x strips on pale ice:<br>${strip(3, true)}</div>`;
html += '</body></html>';

(async () => {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1700, height: 800 } });
  await p.setContent(html);
  await p.waitForTimeout(300);
  await p.screenshot({ path: OUT, fullPage: true });
  await b.close();
  fs.mkdirSync(path.dirname(DOC), { recursive: true });
  fs.copyFileSync(OUT, DOC);
  console.log('wrote', OUT, 'and', DOC);
})();
