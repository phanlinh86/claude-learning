// Contact sheets for Hum's Cupcake Moons characters (QA loop).
// Usage: node tools/art-characters/sheet.js [assetDir] [outDir]
// Validates every SVG, then writes characters_ingame.png, characters_x4.png, characters_scene.png to docs/art/.
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const DIR = process.argv[2] || path.join(__dirname, '../../game/assets/default');
const OUT = process.argv[3] || path.join(__dirname, '../../docs/art');

const KINDS = ['mouse', 'alien', 'chick'];
const FR = ['up', 'happy', 'wow', 'sleepy', 'paws'];
const VB = {};
for (const f of ['idle', 'hop', 'boop', 'dizzy']) VB['pip_' + f] = [160, 140];
VB.pip_wing = [80, 60];
for (const k of KINDS) for (const f of FR) VB[k + '_' + f] = [140, 150];
VB.firefly = [64, 64]; VB.firefly_gold = [64, 64];
VB.leaf = [48, 48]; VB.leaf_empty = [48, 48]; VB.jar = [64, 64]; VB.lilypad = [200, 70]; VB.icon = [256, 256];

// ---------- validation (DESIGN §3) ----------
const errs = [];
for (const [n, [w, h]] of Object.entries(VB)) {
  const f = `${DIR}/${n}.svg`;
  if (!fs.existsSync(f)) { errs.push(n + ': missing'); continue; }
  const s = fs.readFileSync(f, 'utf8');
  const head = s.match(/<svg[^>]*>/)[0];
  if (!head.includes(`viewBox="0 0 ${w} ${h}"`) || !head.includes(`width="${w}"`) || !head.includes(`height="${h}"`)) errs.push(n + ': size/viewBox');
  if (/<text|<image|<script|href=|@import|font-family/i.test(s)) errs.push(n + ': forbidden content');
  for (const m of s.matchAll(/stdDeviation="([\d.]+)"/g)) if (+m[1] > 4) errs.push(n + ': blur > 4');
  const ids = [...s.matchAll(/id="([^"]+)"/g)].map(m => m[1]);
  if (new Set(ids).size !== ids.length) errs.push(n + ': duplicate ids');
}
if (errs.length) { console.error('VALIDATION FAILED\n' + errs.join('\n')); process.exitCode = 1; } else console.log('validation ok (' + Object.keys(VB).length + ' files)');

const uri = n => 'data:image/svg+xml;base64,' + fs.readFileSync(`${DIR}/${n}.svg`).toString('base64');
const img = (n, w, st = '') => `<img src="${uri(n)}" width="${w}" height="${(w * VB[n][1] / VB[n][0]).toFixed(1)}" style="${st}">`;
const LIGHT = '#e9e4f6', NIGHT = '#2f3566';
const PIPS = ['pip_idle', 'pip_hop', 'pip_boop', 'pip_dizzy'];
const FRIENDS = KINDS.flatMap(k => FR.map(f => k + '_' + f));
const css = `<style>body{margin:0;background:#666;font:12px sans-serif}.p{display:flex;flex-wrap:wrap;gap:12px;padding:22px 12px 12px;align-items:flex-end;position:relative}
.lab{position:absolute;left:6px;top:4px;color:#000a}.dk .lab{color:#fffa}</style>`;

// in-game sizes: Hum 120×105 (size 1) and 168×147 (size 5), critters at s=1 and s=.74 (≈ 52 px wide heads), cupcakes 62 and 40, hearts 34, pot 52, pod 200
function inGame() {
  return [['light', LIGHT], ['dark', NIGHT]].map(([name, bg], i) => `<div class="p ${i ? 'dk' : ''}" style="background:${bg}"><span class="lab">${name} — in-game size (Hum ×1 then ×1.4; critters s=1, then s=.74, then s=.5)</span>` +
    PIPS.map(n => img(n, 120)).join('') + img('pip_wing', 60) + PIPS.map(n => img(n, 168)).join('') +
    FRIENDS.map(n => img(n, 140)).join('') + FRIENDS.map(n => img(n, 104)).join('') + FRIENDS.map(n => img(n, 70)).join('') +
    img('firefly', 62) + img('firefly_gold', 62) + img('firefly', 40) + img('firefly_gold', 40) +
    img('leaf', 34) + img('leaf', 34) + img('leaf_empty', 34) + img('jar', 52) + img('lilypad', 200) + img('icon', 64) + img('icon', 32) + `</div>`).join('');
}
// 4×: split background (left light, right night) + anchor guides
const guideP = `<svg style="position:absolute;left:0;top:0" width="640" height="560" viewBox="0 0 160 140">` +
  `<line x1="0" x2="160" y1="124" y2="124" stroke="red" stroke-width=".5" stroke-dasharray="2 2"/><line x1="0" x2="160" y1="24" y2="24" stroke="#06f" stroke-width=".4" stroke-dasharray="2 2"/>` +
  [[80, 124, 'red'], [80, 80, 'blue'], [72, 46, 'magenta'], [86, 44, 'magenta']].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="1.4" fill="${c}"/>`).join('') + `</svg>`;
const guideF = `<svg style="position:absolute;left:0;top:0" width="560" height="600" viewBox="0 0 140 150">` +
  `<line x1="0" x2="140" y1="129" y2="129" stroke="red" stroke-width=".5" stroke-dasharray="2 2"/>` +
  `<line x1="0" x2="140" y1="2" y2="2" stroke="#06f" stroke-width=".4" stroke-dasharray="2 2"/><line x1="0" x2="140" y1="13" y2="13" stroke="#0a0" stroke-width=".4" stroke-dasharray="2 2"/>` +
  [[70, 94], [42, 100], [98, 100]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.4" fill="magenta"/>`).join('') + `</svg>`;
const guideW = `<svg style="position:absolute;left:0;top:0" width="320" height="240" viewBox="0 0 80 60"><circle cx="12" cy="50" r="1.2" fill="magenta"/></svg>`;
function x4() {
  const split = `background:linear-gradient(90deg,${LIGHT} 50%,${NIGHT} 50%)`;
  const box = (n, w, g) => `<span style="position:relative;display:inline-block;${split}">${img(n, w)}${g || ''}</span>`;
  return `<div class="p" style="background:#888"><span class="lab">4× — split bg; Hum: red = anchor y124, blue = body centre / y24 limit, magenta = wing hinges; critters: red = clip y129, blue = y2, green = head point y13, magenta = cupcake + paw anchors</span>` +
    PIPS.map(n => box(n, 480, guideP.replace('640', '480').replace('560', '420'))).join('') + box('pip_wing', 320, guideW) +
    FRIENDS.map(n => box(n, 420, guideF.replace('560', '420').replace('600', '450'))).join('') +
    ['firefly', 'firefly_gold'].map(n => box(n, 256)).join('') + box('leaf', 192) + box('leaf_empty', 192) + box('jar', 256) + box('lilypad', 600) + box('icon', 256) + `</div>`;
}

// ---------- scene mock: crater (DESIGN §2 draw order) + Hum composed with two wings ----------
function craterBack(bx, by, s) {
  return `<g transform="translate(${bx - 85 * s} ${by - 45 * s}) scale(${s})"><ellipse cx="85" cy="45" rx="74" ry="24" fill="#a59cc4" stroke="#5f5787" stroke-width="3"/><ellipse cx="85" cy="47" rx="60" ry="16" fill="#463e6b"/></g>`;
}
function craterFront(bx, by, s) {
  return `<g transform="translate(${bx - 85 * s} ${by - 45 * s}) scale(${s})"><path d="M11,45 Q85,74 159,45 L161,60 Q85,94 9,60 Z" fill="#c4bcdf" stroke="#5f5787" stroke-width="3" stroke-linejoin="round"/>` +
    `<circle cx="32" cy="64" r="5" fill="#9d94c0"/><circle cx="138" cy="62" r="4" fill="#9d94c0"/></g>`;
}
let cid = 0;
function critterAt(kind, frame, ff, bx, by, s, h) {
  const top = by + 25 * s + (1 - h) * 140 * s - 150 * s, left = bx - 70 * s, id = 'c' + (cid++);
  const fx = left + 70 * s, fy = top + 94 * s;
  let g = craterBack(bx, by, s) + `<clipPath id="${id}"><rect x="0" y="0" width="4000" height="${by + 4 * s}"/></clipPath><g clip-path="url(#${id})">` +
    `<image href="${uri(kind + '_' + frame)}" x="${left}" y="${top}" width="${140 * s}" height="${150 * s}"/>`;
  if (ff && frame !== 'sleepy') {
    g += `<circle cx="${fx}" cy="${fy}" r="${40 * s}" fill="url(#glow${ff === 'gold' ? 'G' : ''})"/>` +
      `<image href="${uri(ff === 'gold' ? 'firefly_gold' : 'firefly')}" x="${fx - 31 * s}" y="${fy - 31 * s}" width="${62 * s}" height="${62 * s}"/>` +
      `<image href="${uri(kind + '_paws')}" x="${left}" y="${top}" width="${140 * s}" height="${150 * s}"/>`;
  }
  if (frame === 'sleepy') g += `<circle cx="${bx + 40 * s}" cy="${top + 20 * s}" r="${7 * s}" fill="#fff" opacity=".85"/><circle cx="${bx + 52 * s}" cy="${top + 6 * s}" r="${5 * s}" fill="#fff" opacity=".7"/>`;
  return g + `</g>` + craterFront(bx, by, s);
}
// Hum with anchor (80,124) at (x,y); drawn 120×105 × size; wings at body-local hinges, rotated by angle (deg) about the hinge
function humAt(frame, x, y, size, ang, face = 1) {
  const k = 0.75 * size;
  const wingG = (hx, hy, a, back) => `<g transform="translate(${hx} ${hy}) rotate(${a})"><image href="${uri('pip_wing')}" x="-12" y="-50" width="80" height="60"${back ? ' filter="url(#backwing)"' : ''}/></g>`;
  return `<g transform="translate(${x} ${y}) scale(${face * k} ${k}) translate(-80 -124)">` +
    wingG(72, 46, ang - 22, true) + `<image href="${uri(frame)}" x="0" y="0" width="160" height="140"/>` + wingG(86, 44, ang, false) + `</g>`;
}
const defs = `<defs><radialGradient id="glow"><stop offset="0" stop-color="#ffd1ea" stop-opacity=".8"/><stop offset="1" stop-color="#ffd1ea" stop-opacity="0"/></radialGradient>` +
  `<radialGradient id="glowG"><stop offset="0" stop-color="#ffe066" stop-opacity=".85"/><stop offset="1" stop-color="#ffe066" stop-opacity="0"/></radialGradient>` +
  `<filter id="backwing"><feColorMatrix type="matrix" values=".75 0 0 0 0  0 .78 0 0 0  0 0 .85 0 0  0 0 0 .85 0"/></filter></defs>`;
const ANGLES = [-75, -45, -15];
function scene() {
  const out = [];
  // strip 1: Hum frames × sizes 1.0 / 1.4 × three flap angles, on light then dark
  for (const bg of [LIGHT, NIGHT]) {
    let g = defs + `<rect width="2400" height="250" fill="${bg}"/>`;
    let x = 70;
    for (const size of [1, 1.4]) for (const fr of PIPS) for (const a of ANGLES) {
      if (fr !== 'pip_idle' && a !== ANGLES[1] && size === 1.4) continue;
      g += humAt(fr, x, 200, size, a) + `<circle cx="${x}" cy="200" r="2" fill="red"/>`;
      x += size === 1 ? 118 : 165;
    }
    out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="2400" height="250" viewBox="0 0 2400 250">${g}</svg>`);
  }
  // strip 2: a full 960×540 mock on the dark stage (L2 layout) with the hive pod, HUD and Hum landed
  {
    const W = 960, H = 540;
    let g = defs + `<rect width="${W}" height="${H}" fill="${NIGHT}"/><rect y="250" width="${W}" height="${H - 250}" fill="#4a4f86"/>` +
      `<image href="${uri('lilypad')}" x="380" y="115" width="200" height="70"/>` + humAt('pip_idle', 480, 146, 1.2, -45) +
      `<image href="${uri('jar')}" x="614" y="12" width="52" height="52"/>` +
      [0, 1, 2].map(i => `<image href="${uri('leaf')}" x="${760 + i * 36}" y="16" width="34" height="34"/>`).join('') + `<image href="${uri('leaf_empty')}" x="868" y="16" width="34" height="34"/>`;
    const rows = [[280, 0.74, [330, 480, 630]], [375, 0.87, [250, 480, 710]], [480, 1, [190, 480, 770]]];
    const plan = [['mouse', 'up', 'ff'], ['chick', 'sleepy'], ['alien', 'wow'], ['chick', 'up', 'gold'], ['alien', 'sleepy'], ['mouse', 'happy'],
      ['alien', 'up', 'ff'], ['mouse', 'sleepy'], ['chick', 'up', 'ff']];
    let n = 0;
    for (const [by, s, xs] of rows) for (const bx of xs) { const [k, fr, ff] = plan[n]; g += critterAt(k, fr, ff, bx, by, s, n === 4 ? 0.6 : 1); n++; }
    // Hum landed (boop) on the head point of the front-left critter, and flying (hop) toward the right
    g += humAt('pip_boop', 190, 480 - 112, 1.0, -60) + `<circle cx="190" cy="368" r="2.5" fill="red"/>` + humAt('pip_hop', 640, 230, 1.0, -25) + humAt('pip_dizzy', 860, 200, 1.3, -45);
    out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${g}</svg>`);
  }
  // strip 3: every kind awake+cupcake, gold, sleepy, wow at s=1 in a crater, light half and dark half
  {
    let z = defs + `<rect width="1640" height="250" fill="${LIGHT}"/><rect x="820" width="820" height="250" fill="${NIGHT}"/>`;
    const strip = KINDS.flatMap(k => [[k, 'up', 'ff'], [k, 'sleepy']]);
    strip.forEach(([k, fr, ff], i) => { z += critterAt(k, fr, ff, 75 + i * 135, 200, 0.95, 1); });
    strip.forEach(([k, fr, ff], i) => { z += critterAt(k, i % 2 ? 'wow' : fr, i % 2 ? '' : 'gold', 895 + i * 135, 200, 0.95, 1); });
    out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="1640" height="250" viewBox="0 0 1640 250">${z}</svg>`);
  }
  return `<div style="background:#333;padding:8px;display:flex;flex-wrap:wrap;gap:8px">${out.join('')}</div>`;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 2440, height: 400 } });
  const bad = await page.evaluate(files => files.filter(([, s]) =>
    new DOMParser().parseFromString(s, 'image/svg+xml').getElementsByTagName('parsererror').length).map(([n]) => n),
  Object.keys(VB).map(n => [n, fs.readFileSync(`${DIR}/${n}.svg`, 'utf8')]));
  if (bad.length) { console.error('XML PARSE FAILED: ' + bad.join(', ')); process.exitCode = 1; } else console.log('xml ok');
  for (const [file, html] of [['characters_ingame.png', inGame()], ['characters_x4.png', x4()], ['characters_scene.png', scene()]]) {
    await page.setContent(`<!doctype html><html><head>${css}</head><body>${html}</body></html>`);
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT, file), fullPage: true });
    console.log('wrote', path.join(OUT, file), (fs.statSync(path.join(OUT, file)).size / 1024 | 0) + ' KB');
  }
  await browser.close();
})();
