// Visual QA for Tofu's Cupcake Skyline environment art. Renders into docs/art/:
//  env_<zone>.png      two 960x540 scenes: (a) camera at rest: sky + far (offset 37 px) + ground (line at y 440), a
//                      stand-in plinth and 6 pastel boxes (120x80), 2 cupcake dots, the calm column dashed;
//                      (b) camera risen: sky offset, far sunk 60 px, ground off-screen, boxes all the way up.
//  env_seams.png       each layer drawn twice side by side (seam at x 480, magenta ticks) + a 4x zoom of the seam.
//  env_portrait.png    each zone at 540x960 (sky/far scaled by VH/540, ground at unit 90).
//  env_particles.png   all particles at 4x and 1x on dark and light backgrounds.
// Usage: node sheet.js [assetsDir] [docsArtDir]   (Playwright chromium must already be installed)
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const A = path.resolve(process.argv[2] || path.join(__dirname, '../../game/assets/default'));
const OUT = path.resolve(process.argv[3] || path.join(__dirname, '../../docs/art'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'tcs-env-'));
fs.mkdirSync(OUT, { recursive: true });
const ZONES = ['moon', 'mars', 'saturn', 'neptune'];
const PARTS = ['star', 'sparkle', 'puff', 'heart', 'spark', 'crumb', 'sprinkle', 'firefly', 'skylantern', 'snow', 'magspark', 'shoot'];
const GROUND_BOTTOM = { moon: '#272d5a', mars: '#3b2040', saturn: '#2d2457', neptune: '#173749' };
const BOX = [['#ff9ec4', '#c8578a'], ['#7fe0c2', '#3a9a80'], ['#ffe07a', '#c09a2a'], ['#b9a3ff', '#7258c8']];

const common = `
const A = ${JSON.stringify('file://' + A)};
const GB = ${JSON.stringify(GROUND_BOTTOM)}, BOX = ${JSON.stringify(BOX)};
const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => { console.log('MISSING ' + s); r(null); }; i.src = s; });
const loadZone = async z => { const d = A + '/levels/' + z + '/'; return { sky: await load(d + 'sky.svg'), far: await load(d + 'far.svg'), ground: await load(d + 'ground.svg') }; };
// o.unit: ground scale; o.groundY: screen y of the surface line; farDY: far sink (svg px)
function scene(c, L, z, VW, VH, o) {
  const s = VH / 540, tw = 960 * s, unit = o.unit, gw = 960 * unit / 100, gh = 180 * unit / 100;
  const tile = (im, off, dy) => { let x = -(((off * s) % tw + tw) % tw); for (; x < VW; x += tw) c.drawImage(im, x, dy, tw, VH); };
  tile(L.sky, o.skyOff || 0, 0);
  tile(L.far, o.farOff || 0, (o.farDY || 0) * s);
  const gy = o.groundY - 40 * unit / 100;
  if (gy < VH) {
    let x = VW / 2 - gw / 2; while (x > 0) x -= gw;
    for (; x < VW; x += gw) c.drawImage(L.ground, x, gy, gw, gh);
    c.fillStyle = GB[z]; c.fillRect(0, gy + gh - 1, VW, VH);
  }
  const bw = 2.4 * unit, bh = 0.64 * unit, cw = 1.2 * unit, ch = 0.8 * unit, cx = VW / 2;
  const top = o.groundY - bh; c.lineWidth = 3;
  if (o.groundY < VH + 10) { c.fillStyle = '#b07a6a'; c.strokeStyle = '#5a3440'; c.beginPath(); c.roundRect(cx - bw / 2, top, bw, bh, 6); c.fill(); c.stroke(); c.fillStyle = '#d8d0e0'; c.fillRect(cx - bw / 2 - 4, top - 2, bw + 8, 10); }
  for (let i = 0; i < o.n; i++) {
    const y = top - ch * (i + 1), dx = Math.sin(i * 1.7) * 8 * (i > 2 ? 1 : 0), x = cx - cw / 2 + dx, [col, ol] = BOX[i % 4];
    c.fillStyle = col; c.strokeStyle = ol; c.beginPath(); c.roundRect(x + 1.5, y + 1.5, cw - 3, ch - 3, 7); c.fill(); c.stroke();
    c.fillStyle = '#ffffff'; c.fillRect(x + cw / 2 - 6, y + 3, 12, ch - 6);
  }
  for (const [x, y] of o.cakes || []) { const r = 0.2 * unit; c.fillStyle = '#f2b84b'; c.fillRect(x - r * 0.8, y, r * 1.6, r * 0.9); c.fillStyle = '#ff8fc8'; c.beginPath(); c.arc(x, y, r, Math.PI, 0); c.fill(); c.fillStyle = '#e03a4a'; c.beginPath(); c.arc(x, y - r, r * 0.3, 0, 7); c.fill(); }
  if (o.saucer) { const [x, y] = o.saucer, r = 0.46 * unit; c.fillStyle = '#ff8a73'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.fillStyle = '#fff1dc'; c.fillRect(x - r * 0.2, y - r, r * 0.4, r * 2); c.fillStyle = '#c98a4b'; c.fillRect(x - r * 0.45, y + r * 1.1, r * 0.9, r * 0.6); }
}
const OPTS = { a: { unit: 100, groundY: 440, n: 6, farOff: 37, cakes: [[330, 150], [640, 190]], saucer: [440, 60] },
               b: { unit: 100, groundY: 940, n: 12, farDY: 60, skyOff: 520, farOff: 297, cakes: [[400, 160], [610, 120]], saucer: [560, 60] } };
`;

const zonePage = z => `<!doctype html><html><body style="margin:0;background:#222">
<div style="display:flex;flex-direction:column;gap:8px;padding:8px"><canvas id="a" width="960" height="540"></canvas><canvas id="b" width="960" height="540"></canvas></div>
<script>${common}
(async () => {
  const L = await loadZone(${JSON.stringify(z)}), z = ${JSON.stringify(z)};
  for (const id of ['a', 'b']) {
    const c = document.getElementById(id).getContext('2d');
    scene(c, L, z, 960, 540, OPTS[id]);
    if (id === 'a') { c.strokeStyle = 'rgba(255,0,255,.4)'; c.setLineDash([5, 5]); c.lineWidth = 1; c.strokeRect(330, 150, 300, 390); c.setLineDash([]); }
  }
  document.title = 'done';
})();
</script></body></html>`;

const portraitPage = `<!doctype html><html><body style="margin:0;background:#222">
<div style="display:flex;gap:8px;padding:8px">${ZONES.map(z => `<canvas id="p_${z}" width="540" height="960"></canvas>`).join('')}</div>
<script>${common}
(async () => {
  for (const z of ${JSON.stringify(ZONES)}) {
    const L = await loadZone(z); const c = document.getElementById('p_' + z).getContext('2d');
    const unit = 90, groundY = 960 - 1.4 * unit;
    const PX = { moon: 235, mars: 748, saturn: 222, neptune: 742 };
    scene(c, L, z, 540, 960, { unit, groundY, n: 6, skyOff: PX[z] - 230, farOff: 400, cakes: [[170, 300], [380, 360]], saucer: [300, 140] });
  }
  document.title = 'done';
})();
</script></body></html>`;

const seamPage = `<!doctype html><html><body style="margin:0;background:#fff">
<div id="w" style="display:flex;flex-direction:column;gap:10px;padding:10px"></div>
<script>${common}
(async () => {
  const Wd = document.getElementById('w');
  for (const z of ${JSON.stringify(ZONES)}) {
    const L = await loadZone(z);
    const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:6px;align-items:flex-start'; Wd.appendChild(row);
    const layers = [['sky', L.sky, 540, 0], ['far', L.far, 260, -280], ['ground', L.ground, 180, 0]];
    for (const [n, im, h, y] of layers) {
      const cv = document.createElement('canvas'); cv.width = 960; cv.height = h; const c = cv.getContext('2d');
      c.fillStyle = '#9a9a9a'; c.fillRect(0, 0, 960, h); c.drawImage(im, -480, y); c.drawImage(im, 480, y);
      const zc = document.createElement('canvas'); zc.width = 320; zc.height = Math.min(h, 240); const zz = zc.getContext('2d'); zz.imageSmoothingEnabled = false;
      const sy = Math.max(0, Math.floor(h / 2 - zc.height / 8));
      zz.drawImage(cv, 440, sy, 80, zc.height / 4, 0, 0, 320, zc.height);
      c.fillStyle = '#f0f'; c.fillRect(479, 0, 2, 8); c.fillRect(479, h - 8, 2, 8);
      zz.fillStyle = '#f0f'; zz.fillRect(159, 0, 2, 8);
      cv.style.cssText = n === 'sky' ? 'width:480px;height:270px' : 'width:480px';
      row.appendChild(cv); row.appendChild(zc);
    }
  }
  document.title = 'done';
})();
</script></body></html>`;

const partPage = () => {
  const row = bg => `<div style="display:flex;gap:12px;align-items:center;background:${bg};padding:10px">` + PARTS.map(p => `<div style="display:flex;flex-direction:column;align-items:center;gap:6px"><img src="file://${A}/particles/${p}.svg" style="width:96px;height:96px;outline:1px dashed rgba(128,128,128,.4)"><img src="file://${A}/particles/${p}.svg" style="width:24px;height:24px"></div>`).join('') + '</div>';
  return `<html><body style="margin:0;background:#fff">${row('#1c2350')}${row('#3a1f4a')}${row('#0f2f4f')}</body></html>`;
};

(async () => {
  const br = await chromium.launch(); const pg = await br.newPage();
  pg.on('console', m => console.log('page:', m.text()));
  const shot = async (html, name, w, h) => {
    fs.writeFileSync(TMP + '/p.html', html); await pg.setViewportSize({ width: w, height: h });
    await pg.goto('file://' + TMP + '/p.html'); if (html.includes("document.title = 'done'")) await pg.waitForFunction(() => document.title === 'done'); await pg.waitForTimeout(200);
    await pg.screenshot({ path: path.join(OUT, name), fullPage: true });
  };
  for (const z of ZONES) await shot(zonePage(z), `env_${z}.png`, 976, 1110);
  await shot(portraitPage, 'env_portrait.png', 2200, 976);
  await shot(seamPage, 'env_seams.png', 2600, 1200);
  await shot(partPage(), 'env_particles.png', 1500, 480);
  await br.close(); console.log('rendered into', OUT);
})();
