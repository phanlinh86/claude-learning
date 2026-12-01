// Visual QA for Zuzu's Treehouse Beat environment art (4 jungle-treehouse floors).
// Renders:
//  docs/art/env_seams.png     each wallpaper tiled 3x3, each floor tiled 3x in x, branch slice 0..64 tiled + whole branch,
//                             vine tiled 3x in y (magenta ticks mark tile seams).
//  docs/art/env_scenes.png    a composed 960x540 scene per floor approximating the game layout (DESIGN §2):
//                             wall tiled; window ≈300 px wide centred at x=480, y 34..278; vines hanging beside it;
//                             deck (floor) from y=470; branch on the left with its top surface at y=230 (scale 1.2);
//                             placeholder Bongo, three green leaf drums at the GEOM pads, test coins on an arc, a Zuzu blob,
//                             decor on the deck margins, the lantern (Moon), ambient particles.
//  docs/art/env_particles.png particles at 4x and 1x on light / dark backgrounds, decor props, lantern, lift, vine, branch.
// Usage: node sheet.js [assetsDir] [docsArtDir] [extraDir]   (extraDir: also save each scene as scene_<floor>.png)
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const A = path.resolve(process.argv[2] || path.join(__dirname, '../../game/assets/default'));
const OUT = path.resolve(process.argv[3] || path.join(__dirname, '../../docs/art'));
const EXTRA = process.argv[4] ? path.resolve(process.argv[4]) : null;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'bjb-env-'));
fs.mkdirSync(OUT, { recursive: true }); if (EXTRA) fs.mkdirSync(EXTRA, { recursive: true });
const FLOORS = ['roots', 'vines', 'rain', 'moon'];
// suggested ambient overlay per floor (drawn over wall/window/deck, under characters and HUD)
const TINT = { roots: 'rgba(255,214,170,0.06)', vines: 'rgba(170,220,150,0.05)', rain: 'rgba(90,110,140,0.10)', moon: 'rgba(20,20,70,0.18)' };
const PARTS = ['mote', 'leaf', 'butterfly', 'drop', 'splash', 'firefly', 'star', 'sparkle', 'note', 'confetti'];
// a few ambient particles per floor for the scene preview: [sprite, x, y, size, rot, tint?]
const SCENE_PARTS = {
  roots: [['mote', 340, 120, 22], ['mote', 820, 330, 18], ['mote', 450, 360, 16], ['leaf', 650, 300, 22, 30], ['leaf', 880, 190, 20, -40]],
  vines: [['butterfly', 420, 150, 30, -10, '#ffb36b'], ['butterfly', 850, 300, 26, 15, '#f49ac2'], ['mote', 560, 340, 18], ['mote', 300, 90, 16]],
  rain: [['drop', 300, 120, 18], ['drop', 520, 300, 16], ['drop', 700, 90, 18], ['drop', 880, 260, 16], ['drop', 380, 380, 14], ['drop', 640, 420, 18], ['splash', 470, 470, 22], ['splash', 860, 474, 20]],
  moon: [['firefly', 360, 330, 24], ['firefly', 690, 300, 20], ['firefly', 890, 420, 22], ['star', 120, 60, 16], ['star', 420, 30, 12], ['star', 820, 50, 14]],
};

const common = `
const A = ${JSON.stringify('file://' + A)};
const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => { console.log('MISSING ' + s); r(null); }; i.src = s; });
const tick = (c, x, y, w, h) => { c.fillStyle = '#f0f'; c.fillRect(x, y, w, h); };
`;

const seamPage = `<!doctype html><html><body style="margin:0;background:#fff">
<div id="w" style="display:flex;gap:10px;padding:10px;flex-wrap:wrap;width:1580px;align-items:flex-start"></div>
<script>${common}
(async () => {
  const W = document.getElementById('w');
  const mk = (w, h, bg) => { const c = document.createElement('canvas'); c.width = w; c.height = h; W.appendChild(c); const g = c.getContext('2d'); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } return g; };
  for (const t of ${JSON.stringify(FLOORS)}) {
    const wp = await load(A + '/levels/' + t + '/wallpaper.svg');
    const c = mk(768, 768);
    for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) c.drawImage(wp, x * 256, y * 256, 256, 256);
    for (const k of [256, 512]) { tick(c, k - 1, 0, 2, 8); tick(c, 0, k - 1, 8, 2); }
  }
  for (const t of ${JSON.stringify(FLOORS)}) { const im = await load(A + '/levels/' + t + '/floor.svg'); const c = mk(1536, 192); for (let x = 0; x < 3; x++) c.drawImage(im, x * 512, 0, 512, 192); for (const k of [512, 1024]) tick(c, k - 1, 0, 2, 6); }
  // branch: tile the slice x 0..64 three times, then the whole branch (wall-ish background)
  const br = await load(A + '/room/branch.svg'); { const c = mk(800, 90, '#c2a594'); for (let i = 0; i < 4; i++) c.drawImage(br, 0, 0, 64, 90, i * 64, 0, 64, 90); c.drawImage(br, 256, 0, 240, 90); for (const k of [64, 128, 192, 256]) tick(c, k - 1, 0, 2, 6); c.fillStyle = 'rgba(255,0,255,.5)'; c.fillRect(0, 30, 800, 1); }
  // vine tiled in y
  const vn = await load(A + '/room/vine.svg'); for (const bg of ['#c4c3a0', '#3b3c6b']) { const c = mk(64, 768, bg); for (let y = 0; y < 3; y++) c.drawImage(vn, 0, y * 256, 64, 256); for (const k of [256, 512]) tick(c, 0, k - 1, 8, 2); }
  document.title = 'done';
})();
</script></body></html>`;

const scenePage = `<!doctype html><html><body style="margin:0;background:#222">
<div style="display:grid;grid-template-columns:960px 960px;gap:10px;padding:10px">
${FLOORS.map(t => `<canvas id="${t}" width="960" height="540"></canvas>`).join('')}
</div>
<script>${common}
const TINT = ${JSON.stringify(TINT)}, SP = ${JSON.stringify(SCENE_PARTS)};
(async () => {
  const room = A + '/room/';
  const branch = await load(room + 'branch.svg'), vine = await load(room + 'vine.svg'), lantern = await load(room + 'lantern.svg'), lift = await load(room + 'lift.svg');
  const decor = []; for (let i = 0; i < 6; i++) decor.push(await load(room + 'decor_' + i + '.svg'));
  const parts = {}; for (const p of ${JSON.stringify(PARTS)}) parts[p] = await load(A + '/particles/' + p + '.svg');
  const tint = (img, col, s) => { const o = document.createElement('canvas'); o.width = o.height = s; const g = o.getContext('2d'); g.drawImage(img, 0, 0, s, s); g.globalCompositeOperation = 'multiply'; g.fillStyle = col; g.fillRect(0, 0, s, s); g.globalCompositeOperation = 'destination-in'; g.drawImage(img, 0, 0, s, s); return o; };
  const DEC = { roots: [[0, 905, 1], [5, 58, 0]], vines: [[4, 905, 0], [1, 58, 0]], rain: [[0, 905, 1], [2, 58, 0]], moon: [[4, 905, 1], [3, 58, 0]] };
  for (const t of ${JSON.stringify(FLOORS)}) {
    const d = A + '/levels/' + t + '/';
    const wp = await load(d + 'wallpaper.svg'), win = await load(d + 'window.svg'), fl = await load(d + 'floor.svg');
    const c = document.getElementById(t).getContext('2d'); const VW = 960, VH = 540, deckY = 470;
    const box = { x: 0.03 * VW, y: 64, w: 0.94 * VW, h: deckY - 64 }; const P = (u, v) => [box.x + u * box.w, box.y + v * box.h];
    const prop = (i, x, baseY, s, flip) => { c.save(); c.translate(x, baseY); if (flip) c.scale(-1, 1); c.drawImage(decor[i], -s / 2, -s * 150 / 160, s, s); c.restore(); };
    for (let y = 0; y < VH; y += 256) for (let x = 0; x < VW; x += 256) c.drawImage(wp, x, y, 256, 256);
    const ww = 300, wh = ww * 260 / 320; c.drawImage(win, 480 - ww / 2, 34, ww, wh);
    // vines hanging from the ceiling beside the window and at the right margin
    const hang = (x, len) => { for (let y = -40; y < len; y += 256) c.drawImage(vine, x - 32, y, 64, Math.min(256, len - y)); };
    hang(300, 200); hang(670, 150); hang(935, 300);
    if (t === 'moon') { c.strokeStyle = '#7d6040'; c.lineWidth = 2; c.beginPath(); c.moveTo(780, 0); c.lineTo(780, 70); c.stroke(); c.drawImage(lantern, 732, 68, 96, 96); }
    // deck
    for (let x = 0; x < VW; x += 512) c.drawImage(fl, x, deckY, 512, 192);
    for (const [i, x, fl2] of DEC[t]) prop(i, x, VH - 8, 92, fl2);
    c.fillStyle = TINT[t]; c.fillRect(0, 0, VW, VH);
    // branch (top surface at y = 230) + Bongo blob
    const bs = 1.2; c.drawImage(branch, 0, 230 - 30 * bs, 240 * bs, 90 * bs);
    c.beginPath(); c.ellipse(118, 180, 40, 50, 0, 0, 7); c.fillStyle = '#b07a50'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#6e4630'; c.stroke();
    c.beginPath(); c.ellipse(126, 150, 22, 20, 0, 0, 7); c.fillStyle = '#f1d9b8'; c.fill();
    // drums at GEOM pads (green leaf skins)
    for (const u of [0.42, 0.63, 0.84]) { const [x, y] = P(u, 0.84); c.fillStyle = '#8a6046'; c.fillRect(x - 46, y, 92, 58); c.beginPath(); c.ellipse(x, y, 50, 14, 0, 0, 7); c.fillStyle = '#8fd06a'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#3f7d35'; c.stroke(); }
    // coins on a toss arc launch -> pad 2 (parabola through apex)
    const [lx, ly] = P(0.13, 0.40), [tx, ty] = P(0.84, 0.84), apexY = box.y + 0.08 * box.h;
    const coin = (x, y) => { c.beginPath(); c.arc(x, y, 16, 0, 7); c.fillStyle = '#ffcf3a'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#b8860b'; c.stroke(); c.beginPath(); c.arc(x - 5, y - 5, 4, 0, 7); c.fillStyle = '#fff2b0'; c.fill(); };
    for (const s of [0.15, 0.35, 0.55, 0.75, 0.93]) { const x = lx + (tx - lx) * s; const a = 4 * (apexY - (ly + ty) / 2); const y = ly + (ty - ly) * s - a * s * (1 - s) * -1; coin(x, y); }
    // Zuzu placeholder
    c.beginPath(); c.ellipse(560, 316, 32, 30, 0, 0, 7); c.fillStyle = '#ffcf3a'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#a0701a'; c.stroke(); c.fillStyle = '#5a3a20'; c.fillRect(548, 296, 6, 40); c.fillRect(566, 296, 6, 40);
    if (t === 'roots') c.drawImage(lift, 360, 410, 120, 60);
    for (const [p, x, y, s, rot = 0, col] of SP[t]) { const img = col ? tint(parts[p], col, s) : parts[p]; c.save(); c.translate(x, y); c.rotate(rot * Math.PI / 180); c.drawImage(img, -s / 2, -s / 2, s, s); c.restore(); }
    c.strokeStyle = 'rgba(255,0,255,.45)'; c.lineWidth = 1; c.setLineDash([4, 4]); for (const L of [230, deckY]) { c.beginPath(); c.moveTo(0, L); c.lineTo(VW, L); c.stroke(); } c.setLineDash([]);
  }
  document.title = 'done';
})();
</script></body></html>`;

const partPage = () => {
  const row = bg => `<div style="display:flex;gap:10px;align-items:center;background:${bg};padding:10px">` + PARTS.map(p => `<div style="display:flex;flex-direction:column;align-items:center;gap:6px"><img src="file://${A}/particles/${p}.svg" style="width:104px;height:104px;outline:1px dashed rgba(128,128,128,.4)"><img src="file://${A}/particles/${p}.svg" style="width:24px;height:24px"></div>`).join('') + '</div>';
  const dec = bg => `<div style="display:flex;gap:8px;background:${bg};padding:10px;align-items:flex-end">` + [0, 1, 2, 3, 4, 5].map(i => `<img src="file://${A}/room/decor_${i}.svg" style="width:160px;height:160px;outline:1px dashed rgba(0,0,0,.2)">`).join('') + `<img src="file://${A}/room/lantern.svg" style="width:96px;height:96px;outline:1px dashed rgba(255,255,255,.2)">` + '</div>';
  const props = bg => `<div style="display:flex;gap:12px;background:${bg};padding:10px;align-items:flex-start">` + `<img src="file://${A}/room/branch.svg" style="width:480px;height:180px;outline:1px dashed rgba(0,0,0,.2)"><img src="file://${A}/room/lift.svg" style="width:240px;height:120px;outline:1px dashed rgba(0,0,0,.2)"><img src="file://${A}/room/vine.svg" style="width:64px;height:256px;outline:1px dashed rgba(0,0,0,.2)">` + FLOORS.map(t => `<img src="file://${A}/levels/${t}/window.svg" style="width:160px;height:130px">`).join('') + '</div>';
  return `<html><body style="margin:0;background:#fff">${row('#c2a594')}${row('#c4c3a0')}${row('#3b3c6b')}${dec('#c4c3a0')}${dec('#3b3c6b')}${props('#c2a594')}</body></html>`;
};

(async () => {
  const br = await chromium.launch(); const pg = await br.newPage();
  pg.on('console', m => console.log('page:', m.text())); pg.on('pageerror', e => console.log('pageerror:', e.message));
  const shot = async (html, name, w, h) => {
    fs.writeFileSync(TMP + '/p.html', html); await pg.setViewportSize({ width: w, height: h });
    await pg.goto('file://' + TMP + '/p.html'); if (html.includes("document.title = 'done'")) await pg.waitForFunction(() => document.title === 'done'); await pg.waitForTimeout(250);
    await pg.screenshot({ path: path.join(OUT, name), fullPage: true });
  };
  await shot(seamPage, 'env_seams.png', 1600, 1600);
  await shot(scenePage, 'env_scenes.png', 1950, 1110);
  if (EXTRA) for (const t of FLOORS) await pg.locator('#' + t).screenshot({ path: path.join(EXTRA, 'scene_' + t + '.png') });
  await shot(partPage(), 'env_particles.png', 1400, 900);
  await br.close(); console.log('rendered into', OUT);
})();
