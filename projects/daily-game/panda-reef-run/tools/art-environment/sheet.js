// Visual QA for Suki's Cupcake Reef environment art (DESIGN.md §2, §4.2, §4.3).
// Renders into docs/art/:
//  env_<b>.png        960x540 composed scene mimicking the renderer: sky gradient (skyTop -> skyBottom at horizonY),
//                     sky.svg top-anchored, far.svg with its bottom on horizonY = 0.40·VH, floor plain gradient
//                     (floorFar -> floorNear), the 3-lane perspective trail (k(z) = 3.2/(z+3.2)) with edge pebbles and
//                     divider dashes, props at x = ±2..3.5 scaled by k, stand-ins for Suki / rocks / log / puffball / cakes,
//                     the vignette, and the light layer (darkness overlay tinted palette.dark with alpha 1 - light,
//                     a lantern hole around Suki and glow holes around cakes). Layers are offset so tile seams fall on screen.
//  env_portrait.png   all four times composed at 390x844 (horizonY 0.36·VH, laneW0 0.27·VW).
//  env_seams.png      every sky/far tile drawn 3x side by side (left) + a 2x crop around one join (right).
//  env_props.png      all 16 props on their time's floor with base line + centre marks.
//  env_particles.png  all particles at 4x on light and dark backgrounds.
// Usage: node sheet.js [assetsDir] [docsArtDir]
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const A = path.resolve(process.argv[2] || path.join(__dirname, '../../game/assets/default'));
const OUT = path.resolve(process.argv[3] || path.join(__dirname, '../../docs/art'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'scr-env-'));
fs.mkdirSync(OUT, { recursive: true });
const CH = ['dawn', 'noon', 'sunset', 'night'];
const PARTS = ['dust', 'sparkle', 'fish', 'plankton', 'bubble', 'kelp', 'star', 'glow', 'puff', 'ring'];
const PAL = JSON.parse(fs.readFileSync(path.join(A, 'levels/palette.json'), 'utf8'));
// light at the representative moment of each time (DESIGN §5.1: dawn 0.85→1, noon 1, sunset 0.95→0.72, night 0.6)
const LIGHT = { dawn: 0.9, noon: 1, sunset: 0.8, night: 0.6 };

const common = `
const A = ${JSON.stringify('file://' + A)};
const PAL = ${JSON.stringify(PAL)};
const LIGHT = ${JSON.stringify(LIGHT)};
const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => { console.log('MISSING ' + s); r(null); }; i.src = s; });
const loadCh = async ch => { const o = { sky: await load(A + '/levels/' + ch + '/sky.svg'), far: await load(A + '/levels/' + ch + '/far.svg'), props: [] };
  for (let i = 0; i < 4; i++) o.props.push(await load(A + '/levels/' + ch + '/prop_' + i + '.svg')); return o; };
// recommended drawn widths (u) per prop index: kelp, sea fan + clam, turtle on a rock, party table rock
const PROP_W = [1.4, 1.4, 1.3, 1.3];
function scene(c, L, ch, VW, VH, portrait, off, o = {}) {
  const P = PAL[ch];
  const horizonY = Math.round(VH * (portrait ? 0.36 : 0.40)), footY = VH - Math.max(0.13 * VH, 70);
  const laneW0 = portrait ? 0.27 * VW : Math.min(0.19 * VW, 0.36 * VH);
  const camX = o.camX || 0, dist = o.dist || 0;
  const K = z => 3.2 / (z + 3.2);
  const pr = (x, y, z) => { const k = K(z); return [VW / 2 + (x - camX) * laneW0 * k, horizonY + (footY - horizonY) * k - y * laneW0 * k, k]; };
  let g = c.createLinearGradient(0, 0, 0, horizonY); g.addColorStop(0, P.skyTop); g.addColorStop(1, P.skyBottom);
  c.fillStyle = g; c.fillRect(0, 0, VW, horizonY + 2);
  const tw = Math.max(VW, 960), sc = tw / 960, kf = Math.min(1.1, Math.max(0.75, VW / 960)), fw = 960 * kf;
  const tile = (im, ox, y, w, h) => { let x = Math.round(-((ox % w) + w) % w); for (; x < VW; x += w) c.drawImage(im, x, Math.round(y), w, h); };
  c.save(); c.beginPath(); c.rect(0, 0, VW, horizonY); c.clip(); tile(L.sky, off.sky, 0, tw, 540 * sc); c.restore();
  tile(L.far, off.far - camX * 18, horizonY + 1 - 300 * kf, fw, 300 * kf);
  g = c.createLinearGradient(0, horizonY, 0, VH); g.addColorStop(0, P.floorFar); g.addColorStop(1, P.floorNear);
  c.fillStyle = g; c.fillRect(0, horizonY, VW, VH - horizonY);
  const zN = -1.2, zF = 36;
  const quad = (x0, x1, z0, z1) => { const q = [pr(x0, 0, z0), pr(x1, 0, z0), pr(x1, 0, z1), pr(x0, 0, z1)]; c.beginPath(); q.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.fill(); };
  c.fillStyle = P.path; quad(-1.55, 1.55, zN, zF);
  c.fillStyle = P.pathEdge; c.globalAlpha = 0.28; quad(-1.55, -1.4, zN, zF); quad(1.4, 1.55, zN, zF); c.globalAlpha = 1;
  for (let s = Math.ceil(dist + zN); s < dist + zF; s++) { const z = s - dist;
    for (const sx of [-1.6, 1.6]) { const [x, y, k] = pr(sx, 0, z); c.fillStyle = P.pathEdge; c.beginPath(); c.ellipse(x, y, 0.11 * laneW0 * k, 0.05 * laneW0 * k, 0, 0, 7); c.fill(); } }
  for (let s = Math.ceil((dist + zN) / 2) * 2; s < dist + zF; s += 2) { const z = s - dist; c.fillStyle = P.divider; quad(-0.535, -0.465, z, z + 0.9); quad(0.465, 0.535, z, z + 0.9); }
  const fh = (footY - horizonY) * 0.16; g = c.createLinearGradient(0, horizonY, 0, horizonY + fh); g.addColorStop(0, P.floorFar); g.addColorStop(1, P.floorFar + '00'); c.fillStyle = g; c.fillRect(0, horizonY, VW, fh);
  const items = [], holes = [];
  (o.props || [[-2.2, 3, 0], [2.6, 6, 1], [-3.2, 10, 2], [3.0, 15, 3], [-2.6, 22, 1], [2.3, 28, 2], [3.4, 1.2, 0], [-3.4, 0.8, 3]]).forEach(([x, z, i]) => items.push({ z, draw: () => {
    const [sx, sy, k] = pr(x, 0, z), w = PROP_W[i] * laneW0 * k, h = w * 220 / 160;
    c.fillStyle = 'rgba(20,30,60,.16)'; c.beginPath(); c.ellipse(sx, sy, w * 0.35, w * 0.08, 0, 0, 7); c.fill();
    c.drawImage(L.props[i], sx - w / 2, sy - h * 214 / 220, w, h); } }));
  if (o.standins !== false) {
    const box = (x, y, z, wU, hU, fill, out, r = 0.25) => { const [sx, sy, k] = pr(x, y, z), w = wU * laneW0 * k, h = hU * laneW0 * k;
      c.fillStyle = 'rgba(40,25,30,.2)'; const [, gy] = pr(x, 0, z); c.beginPath(); c.ellipse(sx, gy, w * 0.5, w * 0.12, 0, 0, 7); c.fill();
      c.fillStyle = fill; c.strokeStyle = out; c.lineWidth = Math.max(1.5, 3 * k); c.beginPath(); c.roundRect(sx - w / 2, sy - h, w, h, Math.min(w, h) * r); c.fill(); c.stroke(); return [sx, sy, k, w, h]; };
    // Suki stand-in: white body, black shoulder band + ears, pink strap, yellow snorkel, teal flippers
    items.push({ z: 0, draw: () => { const [sx, sy, k, w, h] = box(0, 0.15, 0, 0.62, 0.62, '#fbfbf7', '#2b3140', 0.48);
      c.fillStyle = '#2f3542'; c.fillRect(sx - w * 0.5, sy - h * 0.62, w, h * 0.16); c.beginPath(); c.arc(sx - w * 0.32, sy - h, w * 0.14, 0, 7); c.arc(sx + w * 0.32, sy - h, w * 0.14, 0, 7); c.fill();
      c.fillStyle = '#ff6f8e'; c.fillRect(sx - w * 0.5, sy - h * 0.86, w, h * 0.06); c.fillStyle = '#ffd23f'; c.fillRect(sx - w * 0.36, sy - h * 1.28, w * 0.08, h * 0.42);
      c.fillStyle = '#19b5a5'; c.beginPath(); c.ellipse(sx - w * 0.22, sy + h * 0.04, w * 0.16, w * 0.07, 0, 0, 7); c.ellipse(sx + w * 0.22, sy + h * 0.04, w * 0.16, w * 0.07, 0, 0, 7); c.fill();
      holes.push([sx, sy - h * 0.6, laneW0 * 1.6]); } });
    items.push({ z: 5, draw: () => { for (let i = 0; i < 3; i++) box(-1, i * 0.42, 5, 0.75 - i * 0.12, 0.45, '#ff8a65', '#9a3d24', 0.5); } });
    items.push({ z: 7.5, draw: () => { for (let i = 0; i < 3; i++) box(0.75 + 0.18 * i - 0.18, 0, 7.5, 0.2, 1.1 - 0.2 * Math.abs(i - 1), '#c8d64a', '#6f7a1e', 0.5); } });
    items.push({ z: 9, draw: () => box(1, 0, 9, 0.95, 0.42, '#9b7653', '#4a3420', 0.5) });
    items.push({ z: 13, draw: () => { const [sx, sy, k] = pr(0, 0.3, 13), r = 0.3 * laneW0 * k; c.fillStyle = '#ffe27a'; c.strokeStyle = '#a07a1e'; c.lineWidth = 2; c.beginPath(); c.arc(sx, sy - r, r, 0, 7); c.fill(); c.stroke(); } });
    const CAKE = [['#6fd3b8', '#ff9ec7'], ['#a98bf0', '#fff7f0'], ['#ffc247', '#7a4a2e']];
    [[0, 0, 2.5], [1, 0, 3.7], [2, 0, 4.9], [0, 1, 16], [1, 1, 17.2], [2, -1, 20], [0, -1, 1.5]].forEach(([v, x, z]) =>
      items.push({ z, draw: () => { const [sx, sy, k] = pr(x, 0.2, z), r = 0.21 * laneW0 * k; c.lineWidth = Math.max(1, 2 * k); c.strokeStyle = 'rgba(70,40,40,.8)';
        c.fillStyle = CAKE[v][0]; c.beginPath(); c.moveTo(sx - r * 0.7, sy - r * 0.9); c.lineTo(sx + r * 0.7, sy - r * 0.9); c.lineTo(sx + r * 0.5, sy); c.lineTo(sx - r * 0.5, sy); c.closePath(); c.fill(); c.stroke();
        c.fillStyle = CAKE[v][1]; c.beginPath(); c.ellipse(sx, sy - r * 1.2, r * 0.8, r * 0.6, 0, 0, 7); c.fill(); c.stroke(); holes.push([sx, sy - r, r * 2.6]); } }));
    // the magnet in its bubble
    items.push({ z: 11, draw: () => { const [sx, sy, k] = pr(-1, 0.3, 11), r = 0.25 * laneW0 * k; c.fillStyle = 'rgba(255,255,255,.15)'; c.strokeStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.arc(sx, sy - r, r, 0, 7); c.fill(); c.stroke();
      c.strokeStyle = '#e8384f'; c.lineWidth = r * 0.3; c.beginPath(); c.arc(sx, sy - r, r * 0.5, Math.PI, 0); c.stroke(); } });
  }
  items.sort((a, b) => b.z - a.z).forEach(it => it.draw());
  g = c.createRadialGradient(VW / 2, VH * 0.55, Math.min(VW, VH) * 0.35, VW / 2, VH * 0.55, Math.max(VW, VH) * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, P.vig); c.fillStyle = g; c.fillRect(0, 0, VW, VH);
  // light layer: darkness overlay with holes (lantern only at night / late sunset)
  const light = o.light != null ? o.light : LIGHT[ch];
  if (light < 1) {
    const cv = document.createElement('canvas'); cv.width = VW; cv.height = VH; const d = cv.getContext('2d');
    d.fillStyle = P.dark; d.globalAlpha = Math.min(0.75, (1 - light) * 0.92); d.fillRect(0, 0, VW, VH); d.globalAlpha = 1; d.globalCompositeOperation = 'destination-out';
    const lant = ch === 'night' ? 1 : ch === 'sunset' ? 0.4 : 0;
    holes.forEach(([x, y, r], i) => { if (i === 0 && !lant) return; const gg = d.createRadialGradient(x, y, 0, x, y, r); gg.addColorStop(0, 'rgba(0,0,0,' + (i ? 0.8 : 0.95 * lant) + ')'); gg.addColorStop(1, 'rgba(0,0,0,0)'); d.fillStyle = gg; d.fillRect(x - r, y - r, r * 2, r * 2); });
    c.drawImage(cv, 0, 0);
  }
  if (o.marks !== false) {
    c.save(); c.setLineDash([5, 7]); c.strokeStyle = 'rgba(255,0,255,.5)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(0, horizonY + 0.5); c.lineTo(VW, horizonY + 0.5); c.stroke(); c.restore();
    const cols = { sky: '#ff00ff', far: '#00e5ff' };
    for (const l of ['sky', 'far']) { const w = l === 'sky' ? tw : fw; let x = -(((off[l] - (l === 'far' ? camX * 18 : 0)) % w) + w) % w; for (; x <= VW; x += w) { c.fillStyle = cols[l]; c.fillRect(x - 1, l === 'sky' ? 0 : horizonY - 10, 3, 10); } }
  }
}
`;
const OFF = { sky: 330, far: 610 };
const page = body => `<!doctype html><html><body style="margin:0;background:#222"><div id="w" style="display:inline-flex;gap:6px">${body}</div><script>${common}
`;
const zonePage = ch => page('<canvas id="a" width="960" height="540"></canvas>') + `
(async () => { const L = await loadCh(${JSON.stringify(ch)}); scene(document.getElementById('a').getContext('2d'), L, ${JSON.stringify(ch)}, 960, 540, false, ${JSON.stringify(OFF)}, { camX: 0.2 }); document.title = 'done'; })();
</script></body></html>`;
const portraitPage = () => page(CH.map((c, i) => `<canvas id="p${i}" width="390" height="844"></canvas>`).join('')) + `
(async () => { const CH = ${JSON.stringify(CH)}; for (let i = 0; i < 4; i++) { const ch = CH[i], L = await loadCh(ch);
  scene(document.getElementById('p' + i).getContext('2d'), L, ch, 390, 844, true, ${JSON.stringify(OFF)}, { props: [[-2.0, 2.5, 0], [2.2, 5, 1], [-2.6, 9, 2], [2.8, 14, 3], [-2.4, 20, 1], [2.4, 26, 0]] }); }
  document.title = 'done'; })();
</script></body></html>`;
const seamPage = () => page('<canvas id="a" width="10" height="10"></canvas>') + `
(async () => {
  const S = 0.5, Z = 2, HW = 70, gap = 8, rows = [];
  for (const ch of ${JSON.stringify(CH)}) { const L = await loadCh(ch); rows.push([ch, 'sky', L.sky, 540]); rows.push([ch, 'far', L.far, 300]); }
  const cv = document.getElementById('a'); cv.width = 960 * 2 * S + 2 * HW * Z + 3 * gap; cv.height = rows.reduce((a, r) => a + r[3] * S + gap, gap);
  const c = cv.getContext('2d'); c.fillStyle = '#222'; c.fillRect(0, 0, cv.width, cv.height);
  let Y = gap;
  for (const [ch, l, im, h] of rows) {
    const P = PAL[ch], bg = (x, y, w, hh) => { const g = c.createLinearGradient(0, y, 0, y + hh); g.addColorStop(0, P.skyTop); g.addColorStop(1, P.skyBottom); c.fillStyle = g; c.fillRect(x, y, w, hh); };
    bg(gap, Y, 960 * 2 * S, h * S);
    for (let i = 0; i < 2; i++) c.drawImage(im, gap + i * 960 * S, Y, 960 * S, h * S);
    c.fillStyle = '#ff00ff'; c.fillRect(gap + 960 * S - 1, Y, 2, 6); c.fillRect(gap + 960 * S - 1, Y + h * S - 6, 2, 6);
    const X = gap * 2 + 960 * 2 * S, ch2 = Math.min(h, 270), y0 = l === 'sky' ? 0 : h - ch2;
    bg(X, Y, 2 * HW * Z, h * S);
    c.drawImage(im, 960 - HW, y0, HW, ch2, X, Y, HW * Z, h * S);
    c.drawImage(im, 0, y0, HW, ch2, X + HW * Z, Y, HW * Z, h * S);
    c.fillStyle = '#ff00ff'; c.fillRect(X + HW * Z - 1, Y, 2, 6);
    Y += h * S + gap;
  }
  document.title = 'done'; })();
</script></body></html>`;
const propPage = () => page('<canvas id="a" width="10" height="10"></canvas>') + `
(async () => {
  const cv = document.getElementById('a'), S = 1.5, cw = 160 * S + 20, chh = 220 * S + 20; cv.width = cw * 4; cv.height = chh * 4;
  const c = cv.getContext('2d'); let r = 0;
  for (const ch of ${JSON.stringify(CH)}) { const L = await loadCh(ch), P = PAL[ch];
    const g = c.createLinearGradient(0, r * chh, 0, (r + 1) * chh); g.addColorStop(0, P.skyBottom); g.addColorStop(0.7, P.floorFar); g.addColorStop(1, P.floorNear); c.fillStyle = g; c.fillRect(0, r * chh, cv.width, chh);
    L.props.forEach((im, i) => { const x = i * cw + 10, y = r * chh + 10; c.strokeStyle = 'rgba(0,0,0,.2)'; c.strokeRect(x, y, 160 * S, 220 * S); c.drawImage(im, x, y, 160 * S, 220 * S);
      c.fillStyle = '#ff00ff'; c.fillRect(x, y + 214 * S, 160 * S, 1); c.fillRect(x + 80 * S, y + 214 * S - 6, 1, 12); });
    r++; }
  document.title = 'done'; })();
</script></body></html>`;
const partPage = () => page('<canvas id="a" width="10" height="10"></canvas>') + `
(async () => {
  const names = ${JSON.stringify(PARTS)}, ims = []; for (const n of names) ims.push(await load(A + '/particles/' + n + '.svg'));
  const cell = 290, rh = 170, cv = document.getElementById('a'); cv.width = cell * 5; cv.height = rh * 3 * 2;
  const c = cv.getContext('2d');
  names.forEach((n, i) => { const im = ims[i]; const col = i % 5, blk = Math.floor(i / 5); if (!im) return; const w = im.width * 4, h = im.height * 4;
    ['#fbf1da', '#b8a0b2', '#1f2850'].forEach((b, row) => { const X = col * cell, Y = (blk * 3 + row) * rh; c.fillStyle = b; c.fillRect(X, Y, cell, rh);
      const cx = X + cell / 2, cy = Y + rh / 2; c.strokeStyle = 'rgba(128,128,160,.35)'; c.strokeRect(cx - w / 2, cy - h / 2, w, h); c.drawImage(im, cx - w / 2, cy - h / 2, w, h); c.drawImage(im, X + 6, Y + 6); }); });
  document.title = 'done'; })();
</script></body></html>`;

(async () => {
  const browser = await chromium.launch();
  const page_ = await browser.newPage({ viewport: { width: 1700, height: 2400 } });
  page_.on('console', m => console.log('page:', m.text()));
  page_.on('pageerror', e => console.log('page error:', e.message));
  const shot = async (html, name, sel = '#a') => {
    const f = path.join(TMP, name + '.html'); fs.writeFileSync(f, html);
    await page_.goto('file://' + f); await page_.waitForFunction(() => document.title === 'done', null, { timeout: 30000 });
    await (await page_.$(sel)).screenshot({ path: path.join(OUT, name + '.png') });
    console.log('wrote', path.join(OUT, name + '.png'));
  };
  for (const ch of CH) await shot(zonePage(ch), 'env_' + ch);
  await shot(portraitPage(), 'env_portrait', '#w');
  await shot(seamPage(), 'env_seams');
  await shot(propPage(), 'env_props');
  await shot(partPage(), 'env_particles');
  // checks: every SVG loads (naturalWidth > 0), static rules, sky bottom 120 px empty, far rows 280..300 opaque, seams match
  const files = [];
  for (const ch of CH) for (const l of ['sky', 'far', 'prop_0', 'prop_1', 'prop_2', 'prop_3']) files.push('levels/' + ch + '/' + l + '.svg');
  for (const p of PARTS) files.push('particles/' + p + '.svg');
  let bad = 0;
  for (const rel of files) {
    const src = fs.readFileSync(path.join(A, rel), 'utf8');
    if (/<text|<image|<script|font-family|href=|url\((?!#)/.test(src)) { console.log('RULE FAIL', rel); bad++; }
    const m = src.match(/width="(\d+)" height="(\d+)" viewBox="0 0 (\d+) (\d+)"/); if (!m || m[1] !== m[3] || m[2] !== m[4]) { console.log('SIZE FAIL', rel); bad++; }
  }
  const f = path.join(TMP, 'check.html'); fs.writeFileSync(f, '<!doctype html><body></body>'); await page_.goto('file://' + f);
  const data = Object.fromEntries(files.map(rel => [rel, 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, rel)).toString('base64')]));
  const res = await page_.evaluate(async ({ data, files }) => {
    const out = [];
    for (const rel of files) {
      const im = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = data[rel]; });
      if (!im || !im.naturalWidth) { out.push('LOAD FAIL ' + rel); continue; }
      const w = im.naturalWidth, h = im.naturalHeight, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
      const d = g.getImageData(0, 0, w, h).data, a = (x, y) => d[(y * w + x) * 4 + 3];
      if (/sky\.svg$/.test(rel)) { let n = 0; for (let y = 420; y < h; y++) for (let x = 0; x < w; x++) if (a(x, y) > 0) n++; out.push((n ? 'FAIL ' : 'ok ') + rel + ' non-empty px below y420: ' + n); }
      if (/far\.svg$/.test(rel)) { let n = 0; for (let y = 280; y < h; y++) for (let x = 0; x < w; x++) if (a(x, y) < 255) n++; out.push((n ? 'FAIL ' : 'ok ') + rel + ' non-opaque px in y280..300: ' + n);
        let t = 0; for (let y = 0; y < 60; y++) for (let x = 0; x < w; x++) if (a(x, y) > 40) t++; out.push('   ' + rel + ' px above y60 (alpha>40): ' + t); }
      if (/(sky|far)\.svg$/.test(rel)) { let diff = 0; for (let y = 0; y < h; y++) for (let k = 0; k < 4; k++) diff += Math.abs(d[(y * w) * 4 + k] * (k < 3 ? a(0, y) / 255 : 1) - d[(y * w + w - 1) * 4 + k] * (k < 3 ? a(w - 1, y) / 255 : 1)); out.push('   seam ' + rel + ' mean |col0 - col959| = ' + (diff / h / 4).toFixed(2)); }
    }
    return out;
  }, { data, files });
  res.forEach(l => { console.log(l); if (/FAIL/.test(l)) bad++; });
  console.log(bad ? bad + ' CHECK(S) FAILED' : 'all ' + files.length + ' SVGs load; checks passed');
  await browser.close();
})();
