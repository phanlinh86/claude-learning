// Visual QA for Pim's Leaf Factory environment art (4 factory shifts).
// Renders:
//  docs/art/env_seams.png     at 2x zoom: each wallpaper tiled 3x3, each floor tiled 3x in x, the beam tiled 3x in x,
//                             the pipe tiled 3x in y (magenta ticks mark tile seams).
//  docs/art/env_scenes.png    a composed 960x540 scene per shift: wall tiled, two windows, pipes, clock, beam across the
//                             top, floor from y=459, decor at the edges, lamp; placeholder coral pads at x 0.22/0.5/0.78,
//                             mint leaf blobs (#5fd08a) in the middle, a navy/white hero blob, a few particles.
//  docs/art/env_particles.png particles at 4x (and 1x) on light / mid / dark backgrounds, plus props and windows.
// Usage: node sheet.js [assetsDir] [docsArtDir]
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const A = path.resolve(process.argv[2] || path.join(__dirname, '../../game/assets/default'));
const OUT = path.resolve(process.argv[3] || path.join(__dirname, '../../docs/art'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pfb-env-'));
fs.mkdirSync(OUT, { recursive: true });
const SHIFTS = ['dawn', 'noon', 'sunset', 'night'];
const TINT = { dawn: 'rgba(255,200,220,0.05)', noon: 'rgba(255,255,255,0)', sunset: 'rgba(255,190,120,0.07)', night: 'rgba(20,24,70,0.10)' };
const PARTS = ['mote', 'leaf', 'steam', 'spark', 'firefly', 'star', 'sparkle', 'note', 'confetti', 'bolt'];
const SCENE_PARTS = {
  dawn: [['mote', 300, 150, 20], ['mote', 700, 210, 16], ['mote', 620, 120, 14], ['spark', 820, 300, 18]],
  noon: [['steam', 40, 70, 40], ['steam', 920, 60, 36], ['mote', 640, 200, 16]],
  sunset: [['leaf', 260, 260, 22, 30], ['leaf', 760, 180, 20, -40], ['mote', 400, 330, 16]],
  night: [['firefly', 300, 320, 24], ['firefly', 700, 280, 20], ['star', 420, 70, 14], ['star', 560, 90, 12]],
};

const common = `
const A = ${JSON.stringify('file://' + A)};
const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => { console.log('MISSING ' + s); r(null); }; i.src = s; });
const tick = (c, x, y, w, h) => { c.fillStyle = '#f0f'; c.fillRect(x, y, w, h); };
`;

const seamPage = `<!doctype html><html><body style="margin:0;background:#fff">
<div id="w" style="display:flex;gap:10px;padding:10px;flex-wrap:wrap;width:3100px;align-items:flex-start"></div>
<script>${common}
(async () => {
  const W = document.getElementById('w'), Z = 2;
  const mk = (w, h, bg) => { const c = document.createElement('canvas'); c.width = w * Z; c.height = h * Z; W.appendChild(c); const g = c.getContext('2d'); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); } g.scale(Z, Z); return g; };
  for (const t of ${JSON.stringify(SHIFTS)}) {
    const wp = await load(A + '/levels/' + t + '/wallpaper.svg');
    const c = mk(768, 768);
    for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) c.drawImage(wp, x * 256, y * 256, 256, 256);
    for (const k of [256, 512]) { tick(c, k - 1, 0, 2, 8); tick(c, 0, k - 1, 8, 2); }
  }
  for (const t of ${JSON.stringify(SHIFTS)}) { const im = await load(A + '/levels/' + t + '/floor.svg'); const c = mk(1536, 192); for (let x = 0; x < 3; x++) c.drawImage(im, x * 512, 0, 512, 192); for (const k of [512, 1024]) tick(c, k - 1, 186, 2, 6); }
  const bm = await load(A + '/room/beam.svg'); for (const bg of ['#c4d0de', '#474479']) { const c = mk(1536, 48, bg); for (let x = 0; x < 3; x++) c.drawImage(bm, x * 512, 0, 512, 48); for (const k of [512, 1024]) tick(c, k - 1, 44, 2, 4); }
  const pp = await load(A + '/room/pipe.svg'); for (const bg of ['#bdb5cf', '#cbc0ba', '#474479']) { const c = mk(64, 768, bg); for (let y = 0; y < 3; y++) c.drawImage(pp, 0, y * 256, 64, 256); for (const k of [256, 512]) tick(c, 0, k - 1, 6, 2); }
  document.title = 'done';
})();
</script></body></html>`;

const scenePage = `<!doctype html><html><body style="margin:0;background:#222">
<div style="display:grid;grid-template-columns:960px 960px;gap:10px;padding:10px">
${SHIFTS.map(t => `<canvas id="${t}" width="960" height="540"></canvas>`).join('')}
</div>
<script>${common}
const TINT = ${JSON.stringify(TINT)}, SP = ${JSON.stringify(SCENE_PARTS)};
(async () => {
  const room = A + '/room/';
  const beam = await load(room + 'beam.svg'), pipe = await load(room + 'pipe.svg'), lamp = await load(room + 'lamp.svg'), clock = await load(room + 'clock.svg'), lift = await load(room + 'lift.svg');
  const decor = []; for (let i = 0; i < 6; i++) decor.push(await load(room + 'decor_' + i + '.svg'));
  const parts = {}; for (const p of ${JSON.stringify(PARTS)}) parts[p] = await load(A + '/particles/' + p + '.svg');
  const DEC = { dawn: [[0, 905, 1], [3, 55, 0]], noon: [[2, 905, 0], [1, 55, 0]], sunset: [[4, 905, 1], [5, 55, 0]], night: [[0, 905, 1], [3, 55, 0]] };
  for (const t of ${JSON.stringify(SHIFTS)}) {
    const d = A + '/levels/' + t + '/';
    const wp = await load(d + 'wallpaper.svg'), win = await load(d + 'window.svg'), fl = await load(d + 'floor.svg');
    const c = document.getElementById(t).getContext('2d'); const VW = 960, VH = 540, deckY = 459;
    for (let y = 0; y < VH; y += 256) for (let x = 0; x < VW; x += 256) c.drawImage(wp, x, y, 256, 256);
    const ww = 250, wh = ww * 260 / 320; for (const cx of [0.25, 0.75]) c.drawImage(win, cx * VW - ww / 2, 62, ww, wh);
    // pipes at the edges (tiled downwards from under the beam)
    for (const x of [96, 864]) for (let y = 30; y < deckY; y += 256) c.drawImage(pipe, x - 32, y, 64, Math.min(256, deckY - y), );
    c.drawImage(clock, 480 + 120 - 36, 230, 72, 72);
    // floor
    for (let x = 0; x < VW; x += 512) c.drawImage(fl, x, deckY, 512, 192);
    for (const [i, x, flip] of DEC[t]) { const s = 96; c.save(); c.translate(x, deckY + 12); if (flip) c.scale(-1, 1); c.drawImage(decor[i], -s / 2, -s * 150 / 160, s, s); c.restore(); }
    c.fillStyle = TINT[t]; c.fillRect(0, 0, VW, VH);
    // beam across the top + lamps hanging from it
    for (let x = 0; x < VW; x += 512) c.drawImage(beam, x, 0, 512, 48);
    for (const lx of [330, 630]) { if (t === 'night') { const g = c.createRadialGradient(lx, 98, 4, lx, 98, 110); g.addColorStop(0, 'rgba(255,236,170,.45)'); g.addColorStop(1, 'rgba(255,236,170,0)'); c.fillStyle = g; c.fillRect(lx - 120, 0, 240, 240); } c.drawImage(lamp, lx - 36, 42, 72, 72); }
    // Bolt placeholder (press) hanging at the top centre
    c.fillStyle = '#e8e2cf'; c.strokeStyle = '#6a7a86'; c.lineWidth = 3; c.beginPath(); c.roundRect(424, 40, 112, 70, 16); c.fill(); c.stroke();
    c.fillStyle = '#9fd6f2'; c.beginPath(); c.roundRect(446, 52, 68, 34, 10); c.fill(); c.beginPath(); c.moveTo(466, 110); c.lineTo(494, 110); c.lineTo(486, 126); c.lineTo(474, 126); c.closePath(); c.fillStyle = '#c9d2d6'; c.fill(); c.stroke();
    // pads
    for (const u of [0.22, 0.5, 0.78]) { const x = u * VW, y = 440; c.fillStyle = '#8f9cb0'; c.fillRect(x - 36, y, 72, 22); c.beginPath(); c.ellipse(x, y, 60, 16, 0, 0, 7); c.fillStyle = '#f2766e'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#a8403e'; c.stroke(); c.beginPath(); c.ellipse(x, y - 2, 32, 7, 0, 0, 7); c.fillStyle = '#ffa79a'; c.fill(); }
    // leaves (mint)
    const leaf = (x, y, a) => { c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.ellipse(0, 0, 17, 9, 0, 0, 7); c.fillStyle = '#5fd08a'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#2f7a4e'; c.stroke(); c.beginPath(); c.moveTo(-14, 0); c.lineTo(14, 0); c.strokeStyle = '#c0784a'; c.lineWidth = 2; c.stroke(); c.restore(); };
    leaf(470, 180, 0.4); leaf(300, 260, -0.5); leaf(650, 310, 0.6); leaf(500, 380, -0.2); leaf(220, 400, 0.3);
    // hero blob (navy + white belly + orange feet), right of the middle pad
    const hx = 0.5 * VW + 0.095 * 0.94 * VW, hy = 452; c.fillStyle = '#f39a3c'; c.fillRect(hx - 18, hy - 6, 14, 6); c.fillRect(hx + 4, hy - 6, 14, 6);
    c.beginPath(); c.ellipse(hx, hy - 40, 30, 36, 0, 0, 7); c.fillStyle = '#2e4a7a'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#1a2c4e'; c.stroke();
    c.beginPath(); c.ellipse(hx - 6, hy - 34, 19, 24, 0, 0, 7); c.fillStyle = '#fbfbff'; c.fill();
    for (const [p, x, y, s, rot = 0] of SP[t]) { c.save(); c.translate(x, y); c.rotate(rot * Math.PI / 180); c.drawImage(parts[p], -s / 2, -s / 2, s, s); c.restore(); }
    if (t === 'dawn') c.drawImage(lift, 700, deckY - 12 - 40, 120, 60);
    c.strokeStyle = 'rgba(255,0,255,.4)'; c.lineWidth = 1; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(0, deckY); c.lineTo(VW, deckY); c.stroke(); c.setLineDash([]);
  }
  document.title = 'done';
})();
</script></body></html>`;

const partPage = () => {
  const row = bg => `<div style="display:flex;gap:10px;align-items:center;background:${bg};padding:10px">` + PARTS.map(p => `<div style="display:flex;flex-direction:column;align-items:center;gap:6px"><img src="file://${A}/particles/${p}.svg" style="width:128px;height:128px;outline:1px dashed rgba(128,128,128,.4)"><img src="file://${A}/particles/${p}.svg" style="width:32px;height:32px"></div>`).join('') + '</div>';
  const dec = bg => `<div style="display:flex;gap:8px;background:${bg};padding:10px;align-items:flex-end">` + [0, 1, 2, 3, 4, 5].map(i => `<img src="file://${A}/room/decor_${i}.svg" style="width:160px;height:160px;outline:1px dashed rgba(0,0,0,.2)">`).join('') + ['lamp', 'clock'].map(n => `<img src="file://${A}/room/${n}.svg" style="width:144px;height:144px;outline:1px dashed rgba(128,128,128,.3)">`).join('') + `<img src="file://${A}/room/lift.svg" style="width:240px;height:120px;outline:1px dashed rgba(128,128,128,.3)">` + '</div>';
  const wins = `<div style="display:flex;gap:10px;background:#c4d0de;padding:10px">` + SHIFTS.map(t => `<img src="file://${A}/levels/${t}/window.svg" style="width:320px;height:260px;outline:1px dashed rgba(0,0,0,.2)">`).join('') + '</div>';
  return `<html><body style="margin:0;background:#fff;width:1500px">${row('#c4d0de')}${row('#bdb5cf')}${row('#474479')}${dec('#c4d0de')}${dec('#474479')}${wins}</body></html>`;
};

(async () => {
  const br = await chromium.launch(); const pg = await br.newPage();
  pg.on('console', m => console.log('page:', m.text())); pg.on('pageerror', e => console.log('pageerror:', e.message));
  const shot = async (html, name, w, h) => {
    fs.writeFileSync(TMP + '/p.html', html); await pg.setViewportSize({ width: w, height: h });
    await pg.goto('file://' + TMP + '/p.html'); if (html.includes("document.title = 'done'")) await pg.waitForFunction(() => document.title === 'done'); await pg.waitForTimeout(250);
    await pg.screenshot({ path: path.join(OUT, name), fullPage: true });
  };
  await shot(seamPage, 'env_seams.png', 3120, 1600);
  await shot(scenePage, 'env_scenes.png', 1950, 1110);
  await shot(partPage(), 'env_particles.png', 1500, 900);
  await br.close(); console.log('rendered into', OUT);
})();
