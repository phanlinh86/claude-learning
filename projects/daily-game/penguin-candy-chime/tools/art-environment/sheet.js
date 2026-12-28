// Visual QA for Bonbon's Candy Chime Tower environment art. Renders into docs/art/:
//  env_<zone>.png      (a) 960x540 camera at rest (layout of World.computeLayout: unit 100, ground line y 400), the
//                      cake plinth stand-in, 5 saturated candy blocks, 2 violet notes, the rail, the calm column dashed;
//                      (b) 1280x540 wide screen with the camera risen (sky drifted, far sunk 60 px, ground off-screen) —
//                      uses render.js's sky2 trick, so only one sun must show; (c) 960x720 (iPad 4:3) at rest.
//  env_seams.png       each layer drawn twice side by side (seam at x 480, magenta ticks) + a 4x zoom of the seam.
//  env_portrait.png    each zone as a 390x844 phone (logical view 560x1212 like Renderer.computeView).
// Usage: node sheet.js [assetsDir] [docsArtDir]   (Playwright chromium must already be installed)
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const A = path.resolve(process.argv[2] || path.join(__dirname, '../../game/assets/default'));
const OUT = path.resolve(process.argv[3] || path.join(__dirname, '../../docs/art'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'bcc-env-'));
fs.mkdirSync(OUT, { recursive: true });
const ZONES = ['spring', 'summer', 'autumn', 'winter'];
const GROUND_BOTTOM = { spring: '#e3a2b8', summer: '#dca66e', autumn: '#c98c6c', winter: '#a596d6' };
const PLANET = { spring: { x: 214, y: 104, r: 48 }, summer: { x: 752, y: 100, r: 56 }, autumn: { x: 230, y: 190, r: 54 }, winter: { x: 736, y: 100, r: 44 } };
const BOX = [['#ff6fa5', '#b8306a'], ['#3fcf9a', '#1f8a62'], ['#ffd23f', '#b88a10'], ['#6fa8ff', '#2f62c0']];

const common = `
const A = ${JSON.stringify('file://' + A)};
const GB = ${JSON.stringify(GROUND_BOTTOM)}, BOX = ${JSON.stringify(BOX)}, PLANET = ${JSON.stringify(PLANET)};
const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => { console.log('MISSING ' + s); r(null); }; i.src = s; });
const loadZone = async z => { const d = A + '/levels/' + z + '/'; return { sky: await load(d + 'sky.svg'), far: await load(d + 'far.svg'), ground: await load(d + 'ground.svg') }; };
const layout = (w, h) => { const portrait = h > w, unit = portrait ? Math.min(w / 6, h / 8) : Math.min(w / 9.6, h / 5.4);
  const saucerY = portrait ? 0.20 * h + 34 : Math.max(0.17 * h + 34, Math.min(1.95 * unit, Math.max(1.72 * unit, 0.60 * h - 1.9 * unit)));
  return { unit, groundY: h - 1.4 * unit, saucerY, cx: w / 2 }; };
// mirrors Renderer.background / _blitSky / _blitTile / _skyOff / drawGround (px = 1)
function scene(c, L, z, VW, VH, o) {
  const k = VH / 540, tw = Math.round(960 * k), Lo = layout(VW, VH), unit = Lo.unit, cx = Lo.cx, camY = o.camY || 0;
  const mk = im => { const cv = document.createElement('canvas'); cv.width = tw; cv.height = VH; cv.getContext('2d').drawImage(im, 0, 0, tw, VH); return cv; };
  const sky = mk(L.sky), far = mk(L.far), P = PLANET[z];
  const sky2 = mk(L.sky), g2 = sky2.getContext('2d'), half = P.r * 2.9, x0 = Math.max(0, P.x - half), x1 = Math.min(960, P.x + half), src = P.x < 480 ? x0 + 400 : x0 - 400;
  g2.drawImage(sky, Math.round(src * k), 0, Math.round((x1 - x0) * k), VH, Math.round(x0 * k), 0, Math.round((x1 - x0) * k), VH);
  const tileX0 = off => cx - 480 * k - off;
  const vis = VW / k; let skyOff = (o.drift || 0) * 3;
  if (vis < 900) { const side = P.x < 480 ? -1 : 1, want = side * Math.max(0, Math.min(vis * 0.3, 260, vis / 2 - P.r * 1.15 - 10)); skyOff += (P.x - 480 - want) * k; }
  let x = Math.round((tileX0(skyOff) % tw + tw) % tw); if (x > 0) x -= tw;
  let best = null, bd = 1e9; for (let xx = x; xx < VW; xx += tw) { const d = Math.abs(xx + P.x * k - VW / 2); if (d < bd) { bd = d; best = xx; } }
  for (; x < VW; x += tw) c.drawImage(o.noSky2 ? sky : (x === best ? sky : sky2), x, 0);
  const fdy = Math.round(-camY * 0.15);
  x = Math.round((tileX0((o.drift || 0) * 1.2) % tw + tw) % tw); if (x > 0) x -= tw;
  for (; x < VW; x += tw) c.drawImage(far, x, fdy);
  const u = unit / 100, gw = 960 * u, gh = 180 * u, gy = Lo.groundY - 40 * u - camY;
  if (gy < VH) { let gx = cx - gw / 2; while (gx > 0) gx -= gw; for (; gx < VW; gx += gw) c.drawImage(L.ground, gx, gy, gw, gh); c.fillStyle = GB[z]; c.fillRect(0, gy + gh - 1, VW, VH); }
  // stand-ins: rail, plinth, blocks, notes, gondola
  const railY = Lo.saucerY - 0.7 * unit; c.fillStyle = '#ffffff'; c.fillRect(0, railY, VW, 0.16 * unit); c.fillStyle = '#ff4f6a';
  for (let rx = 0; rx < VW; rx += 24) { c.beginPath(); c.moveTo(rx, railY); c.lineTo(rx + 10, railY); c.lineTo(rx + 4, railY + 0.16 * unit); c.lineTo(rx - 6, railY + 0.16 * unit); c.fill(); }
  const bw = 2.4 * unit, bh = 0.64 * unit, cw = 1.1 * unit, ch = cw * 2 / 3, gyW = Lo.groundY - camY, top = gyW - bh; c.lineWidth = 3;
  if (gyW < VH + bh) { c.fillStyle = '#f4d3a0'; c.strokeStyle = '#a06a40'; c.beginPath(); c.roundRect(cx - bw / 2, top, bw, bh, 8); c.fill(); c.stroke(); c.fillStyle = '#ff9ec4'; c.beginPath(); c.roundRect(cx - bw / 2 - 2, top - 2, bw + 4, 16, 6); c.fill(); }
  for (let i = 0; i < o.n; i++) {
    const y = top - ch * (i + 1), dx = Math.sin(i * 1.7) * 6 * (i > 2 ? 1 : 0), bx = cx - cw / 2 + dx, [col, ol] = BOX[i % 4];
    if (y > VH || y + ch < 0) continue;
    c.fillStyle = col; c.strokeStyle = ol; c.beginPath(); c.roundRect(bx + 1.5, y + 1.5, cw - 3, ch - 3, 7); c.fill(); c.stroke();
    c.fillStyle = 'rgba(255,248,230,.8)'; c.fillRect(bx + 8, y + 7, cw - 16, 5);
  }
  for (const [nx, ny] of o.notes || []) { const r = 0.13 * unit; c.fillStyle = '#6b3fd1'; c.strokeStyle = '#3b1f80'; c.lineWidth = 2; c.beginPath(); c.ellipse(nx, ny, r * 1.2, r, -0.3, 0, 7); c.fill(); c.stroke(); c.fillRect(nx + r - 2, ny - 3.2 * r, 4, 3.2 * r); c.beginPath(); c.moveTo(nx + r + 2, ny - 3.2 * r); c.quadraticCurveTo(nx + 3 * r, ny - 2.4 * r, nx + 2.6 * r, ny - 1.4 * r); c.lineWidth = 4; c.strokeStyle = '#6b3fd1'; c.stroke(); }
  { const sx = o.sx || cx, r = 0.4 * unit, sy = Lo.saucerY; c.fillStyle = '#ff5a6a'; c.beginPath(); c.arc(sx, sy, r, 0, Math.PI); c.fill(); c.fillStyle = '#2b3354'; c.beginPath(); c.arc(sx, sy - r * 0.2, r * 0.6, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(sx, sy - r * 0.1, r * 0.38, 0, 7); c.fill(); }
  if (o.calm) { c.strokeStyle = 'rgba(255,0,255,.5)'; c.setLineDash([5, 5]); c.lineWidth = 1; c.strokeRect(cx - 1.5 * unit, 0, 3 * unit, VH); c.setLineDash([]); }
}
`;

const zonePage = z => `<!doctype html><html><body style="margin:0;background:#222">
<div style="display:flex;flex-direction:column;gap:8px;padding:8px"><div style="display:flex;gap:8px;align-items:flex-start"><canvas id="a" width="960" height="540"></canvas><canvas id="c" width="960" height="720" style="width:720px;height:540px"></canvas></div><canvas id="b" width="1280" height="540"></canvas></div>
<script>${common}
(async () => {
  const L = await loadZone(${JSON.stringify(z)}), z = ${JSON.stringify(z)};
  scene(document.getElementById('a').getContext('2d'), L, z, 960, 540, { n: 5, notes: [[330, 250], [640, 290]], calm: true, drift: 4 });
  scene(document.getElementById('c').getContext('2d'), L, z, 960, 720, { n: 6, notes: [[340, 360], [620, 330]], drift: 40 });
  scene(document.getElementById('b').getContext('2d'), L, z, 1280, 540, { n: 30, camY: -400, notes: [[520, 260], [780, 240]], drift: 90, sx: 720 });
  document.title = 'done';
})();
</script></body></html>`;

const portraitPage = `<!doctype html><html><body style="margin:0;background:#222">
<div style="display:flex;gap:8px;padding:8px">${ZONES.map(z => `<canvas id="p_${z}" width="560" height="1212" style="width:390px;height:844px"></canvas>`).join('')}</div>
<script>${common}
(async () => {
  for (const z of ${JSON.stringify(ZONES)}) {
    const L = await loadZone(z); const c = document.getElementById('p_' + z).getContext('2d');
    scene(c, L, z, 560, 1212, { n: 5, notes: [[170, 600], [400, 640]], drift: 6, calm: true });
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
    const layers = [['sky', L.sky, 540, 0], ['far', L.far, 300, -240], ['ground', L.ground, 180, 0]];
    for (const [n, im, h, y] of layers) {
      const cv = document.createElement('canvas'); cv.width = 960; cv.height = h; const c = cv.getContext('2d');
      c.fillStyle = '#9a9a9a'; c.fillRect(0, 0, 960, h); c.drawImage(im, -480, y); c.drawImage(im, 480, y);
      const zc = document.createElement('canvas'); zc.width = 320; zc.height = Math.min(h, 240); const zz = zc.getContext('2d'); zz.imageSmoothingEnabled = false;
      const sy = n === 'ground' ? 0 : Math.max(0, Math.floor(h / 2 - zc.height / 8));
      zz.drawImage(cv, 440, sy, 80, zc.height / 4 * (n === 'ground' ? 3 : 1), 0, 0, 320, zc.height);
      c.fillStyle = '#f0f'; c.fillRect(479, 0, 2, 8); c.fillRect(479, h - 8, 2, 8);
      zz.fillStyle = '#f0f'; zz.fillRect(159, 0, 2, 8);
      cv.style.cssText = n === 'sky' ? 'width:480px;height:270px' : 'width:480px';
      row.appendChild(cv); row.appendChild(zc);
    }
  }
  document.title = 'done';
})();
</script></body></html>`;

(async () => {
  const br = await chromium.launch(); const pg = await br.newPage();
  pg.on('console', m => console.log('page:', m.text()));
  pg.on('pageerror', e => console.log('pageerror:', e.message));
  const shot = async (html, name, w, h) => {
    fs.writeFileSync(TMP + '/p.html', html); await pg.setViewportSize({ width: w, height: h });
    await pg.goto('file://' + TMP + '/p.html'); await pg.waitForFunction(() => document.title === 'done'); await pg.waitForTimeout(200);
    await pg.screenshot({ path: path.join(OUT, name), fullPage: true });
  };
  for (const z of ZONES) await shot(zonePage(z), `env_${z}.png`, 1700, 1110);
  await shot(portraitPage, 'env_portrait.png', 1610, 860);
  await shot(seamPage, 'env_seams.png', 2600, 1200);
  await br.close(); console.log('rendered into', OUT);
})();
