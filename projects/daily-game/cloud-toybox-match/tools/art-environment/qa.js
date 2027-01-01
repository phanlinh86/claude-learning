// QA for the environment art: seam tests, composed zone scenes (wall at 0 and offset), particle sheet.
// Usage: node tools/art-environment/qa.js   (writes PNGs into tools/art-environment/out/, gitignored)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const A = path.join(ROOT, 'game', 'assets', 'default');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });

const ZONES = ['shelf', 'blocks', 'plush', 'treasure'];
const read = p => fs.readFileSync(path.join(A, p), 'utf8');
const uri = s => 'data:image/svg+xml;base64,' + Buffer.from(s).toString('base64');
const files = {};
for (const z of ZONES) files['out_' + z] = uri(read('levels/' + z + '/outside.svg'));
files.wall = uri(read('room/wall.svg'));
files.floor = uri(read('room/floor.svg'));
files.gear = uri(read('room/gear.svg'));
const PARTS = ['mote', 'block', 'feather', 'fluff', 'star', 'note', 'sparkle', 'spark', 'confetti'];
const PSIZE = { mote: [12, 12], block: [20, 20], feather: [24, 12], fluff: [16, 16], star: [16, 16], note: [16, 20], sparkle: [32, 32], spark: [12, 12], confetti: [10, 6] };
for (const p of PARTS) files['p_' + p] = uri(read('particles/' + p + '.svg'));
for (const k of ['nimbi_sit', 'tinka_idle', 'card_emblem', 'note_heart']) {   // real character art when it exists
  const f = path.join(A, k + '.svg');
  if (fs.existsSync(f)) files[k] = uri(fs.readFileSync(f, 'utf8'));
}
const palette = JSON.parse(read('levels/palette.json'));
// particle samples per zone: [sprite, x, y, size, rot, alpha, layer('outside' drawn before the wall)]
const SAMPLES = {
  shelf: [['mote', 90, 140, 10, 0, 0.9, 'outside'], ['mote', 120, 180, 8, 0, 0.7, 'outside'], ['mote', 915, 150, 9, 0, 0.8, 'outside'], ['mote', 60, 250, 7, 0, 0.8, 'outside'],
          ['mote', 930, 420, 8, 0, 0.8, 'room'], ['sparkle', 860, 110, 26, 0, 1, 'front'], ['note', 520, 60, 16, 0.2, 1, 'front']],
  blocks: [['block', 80, 150, 20, 0.5, 1, 'room'], ['block', 930, 240, 18, -0.3, 1, 'room'], ['block', 40, 470, 16, 0, 1, 'room'], ['confetti', 600, 90, 10, 0.6, 1, 'front'], ['confetti', 640, 120, 10, -0.4, 1, 'front']],
  plush: [['feather', 70, 160, 24, 0.3, 1, 'room'], ['feather', 930, 230, 22, -0.5, 1, 'room'], ['fluff', 110, 280, 16, 0, 0.9, 'room'], ['fluff', 915, 380, 18, 0, 0.9, 'room'], ['fluff', 60, 120, 14, 0, 0.8, 'outside']],
  treasure: [['star', 80, 130, 14, 0, 1, 'outside'], ['star', 920, 200, 12, 0.3, 1, 'outside'], ['star', 140, 260, 10, 0, 0.9, 'room'], ['star', 930, 400, 12, 0, 1, 'room'], ['spark', 600, 70, 10, 0, 1, 'front']],
};

const page_js = `
const F = ${JSON.stringify(files)}, PAL = ${JSON.stringify(palette)}, PARTS = ${JSON.stringify(PARTS)}, PSIZE = ${JSON.stringify(PSIZE)}, SAMPLES = ${JSON.stringify(SAMPLES)};
const img = {};
async function load() { await Promise.all(Object.entries(F).map(([k, v]) => new Promise(r => { const i = new Image(); i.onload = () => { img[k] = i; r(); }; i.onerror = r; i.src = v; }))); }
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function seam(key, tw, th, k) {   // two copies side by side, crop a window around the seam, scaled k
  const c = canvas(tw * 2, th), g = c.getContext('2d'); g.fillStyle = '#ff00ff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img[key], 0, 0, tw, th); g.drawImage(img[key], tw, 0, tw, th);
  const cw = Math.min(tw, 240), o = canvas(cw * k, th * k), og = o.getContext('2d'); og.imageSmoothingEnabled = false;
  og.drawImage(c, tw - cw / 2, 0, cw, th, 0, 0, cw * k, th * k);
  og.strokeStyle = 'rgba(255,0,255,.5)'; og.beginPath(); og.moveTo(cw * k / 2, 0); og.lineTo(cw * k / 2, 8); og.stroke();
  return o.toDataURL();
}
function parts(g, zone, layer) {
  for (const [s, x, y, size, rot, a, L] of SAMPLES[zone]) {
    if (L !== layer) continue; const im = img['p_' + s]; if (!im) continue;
    const ns = PSIZE[s], w = size, h = size * ns[1] / ns[0];
    g.save(); g.globalAlpha = a; g.translate(x, y); g.rotate(rot); g.drawImage(im, -w / 2, -h / 2, w, h); g.restore();
  }
}
function scene(zone, drift, wallShift, VW) {   // VW = visible logical width (letterbox when > 960)
  const ox = (VW - 960) / 2, c = canvas(VW, 540), g = c.getContext('2d');
  g.translate(ox, 0);
  const tile = (im, tw, th, scroll, y) => { if (!im) return; let s = -(((scroll % tw) + tw) % tw); while (s > -ox) s -= tw; for (let x = s; x < 960 + ox; x += tw) g.drawImage(im, x, y, tw, th); };
  tile(img['out_' + zone], 960, 540, drift, 0);
  parts(g, zone, 'outside');
  tile(img.wall, 1200, 540, wallShift, 0);
  for (let base = -1200; base <= 2400; base += 1200) for (const q of PAL.gears) { const x = base + q.x - wallShift; if (x < -ox - 40 || x > 960 + ox + 40) continue; g.save(); g.translate(x, q.y); g.rotate(0.3); g.drawImage(img.gear, -q.r, -q.r, q.r * 2, q.r * 2); g.restore(); }
  parts(g, zone, 'room');
  tile(img.floor, 600, 70, 0, 470);
  const P = PAL[zone];
  const cols = 4, rows = 3, cw = 150, ch = 112, gx = 24, gy = 18, gridW = cols * cw + (cols - 1) * gx;
  const bw = gridW + 44, bx = 180 + (720 - bw) / 2, by = 66, bh = 392 + 18;
  g.fillStyle = 'rgba(30,60,30,.22)'; rr(g, bx + 4, by + 8, bw, bh, 22); g.fill();
  g.fillStyle = P.bench; rr(g, bx, by, bw, bh, 22); g.fill();
  g.fillStyle = 'rgba(255,255,255,.10)'; rr(g, bx + 10, by + 10, bw - 20, bh - 20, 16); g.fill();
  g.lineWidth = 4; g.strokeStyle = P.accent; rr(g, bx, by, bw, bh, 22); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 2; rr(g, bx + 6, by + 6, bw - 12, bh - 12, 17); g.stroke();
  const x0 = 180 + (720 - gridW) / 2, y0 = 76 + (392 - (rows * ch + (rows - 1) * gy)) / 2;
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
    const x = x0 + q * (cw + gx), y = y0 + r * (ch + gy), face = (r * cols + q) % 5 === 2;
    g.fillStyle = 'rgba(20,20,40,.22)'; rr(g, x + 3, y + 5, cw, ch, 14); g.fill();
    if (face) {
      g.fillStyle = '#fffaf0'; rr(g, x, y, cw, ch, 14); g.fill();
      g.fillStyle = '#fff0dc'; rr(g, x + 9, y + 6, cw - 18, ch - 12, 10); g.fill();
      g.lineWidth = 3; g.strokeStyle = '#b98a55'; rr(g, x, y, cw, ch, 14); g.stroke();
      if (img.note_heart) g.drawImage(img.note_heart, x + cw / 2 - 36, y + ch / 2 - 38, 72, 72);
      else { g.fillStyle = '#e8413c'; g.beginPath(); g.arc(x + cw / 2, y + ch / 2 + 4, 28, 0, 7); g.fill(); }
    } else {
      g.fillStyle = '#4f8fe0'; rr(g, x, y, cw, ch, 14); g.fill();
      g.fillStyle = '#3c74c4'; rr(g, x, y + ch * 0.55, cw, ch * 0.45, 14); g.fill();
      g.lineWidth = 3; g.strokeStyle = '#1f4488'; rr(g, x, y, cw, ch, 14); g.stroke();
      g.fillStyle = '#ffd76a'; for (const [dx, dy] of [[10, 10], [cw - 10, 10], [10, ch - 10], [cw - 10, ch - 10]]) { g.beginPath(); g.arc(x + dx, y + dy, 3.5, 0, 7); g.fill(); }
      if (img.card_emblem) g.drawImage(img.card_emblem, x + cw / 2 - 44, y + ch / 2 - 44, 88, 88);
    }
  }
  // characters (real art when it exists, else colour stand-ins): Tinka (honey box) and Nimbi (white cloud) on a drum
  g.fillStyle = '#ef7b6a'; g.strokeStyle = '#8a3a2e'; g.lineWidth = 4; rr(g, 92, 246, 56, 36, 8); g.fill(); g.stroke();
  if (img.tinka_idle) g.drawImage(img.tinka_idle, 92 - 64, 478 - 144, 128, 144);
  else { g.fillStyle = '#e3a95c'; g.strokeStyle = '#7a4a22'; g.lineWidth = 4; rr(g, 40, 372, 104, 100, 12); g.fill(); g.stroke();
         g.fillStyle = '#f2c94c'; g.beginPath(); g.arc(150, 420, 12, 0, 7); g.fill(); g.fillStyle = '#b97b3a'; rr(g, 34, 340, 116, 30, 8); g.fill(); }
  if (img.nimbi_sit) g.drawImage(img.nimbi_sit, 120 - 42, 222 - 62 * 0.7, 84, 77);
  else { g.fillStyle = '#ffffff'; g.strokeStyle = '#8d9bc4'; g.lineWidth = 4; g.beginPath(); g.ellipse(120, 222, 38, 28, 0, 0, 7); g.fill(); g.stroke();
         g.beginPath(); g.arc(104, 200, 16, Math.PI, 0); g.arc(128, 196, 18, Math.PI, 0); g.stroke(); g.fill(); g.fillStyle = '#ffb3c7'; g.beginPath(); g.arc(106, 228, 6, 0, 7); g.arc(136, 228, 6, 0, 7); g.fill(); }
  // HUD stand-in pills
  g.fillStyle = 'rgba(255,250,240,.9)'; rr(g, 16, 10, 168, 44, 22); g.fill(); rr(g, 270, 10, 280, 44, 22); g.fill(); rr(g, 620, 10, 160, 44, 22); g.fill();
  g.beginPath(); g.arc(815, 32, 22, 0, 7); g.fill(); rr(g, 870, 10, 40, 40, 12); g.fill(); rr(g, 914, 10, 40, 40, 12); g.fill();
  parts(g, zone, 'front');
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (P.tintAlpha) { g.globalAlpha = P.tintAlpha; g.fillStyle = P.tint; g.fillRect(0, 0, VW, 540); g.globalAlpha = 1; }
  return c.toDataURL();
}
function partSheet() {
  const n = PARTS.length, c = canvas(n * 110, 480), g = c.getContext('2d');
  const bgs = ['#f2cfa6', '#e2c2d6', '#efe3cb', '#2d2b66'];
  for (let i = 0; i < n; i++) for (let b = 0; b < 4; b++) {
    g.fillStyle = bgs[b]; g.fillRect(i * 110, b * 120, 110, 120);
    const im = img['p_' + PARTS[i]]; if (!im) continue;
    const s = (b === 3 ? 24 : 80) / Math.max(im.width, im.height);
    g.drawImage(im, i * 110 + 55 - im.width * s / 2, b * 120 + 60 - im.height * s / 2, im.width * s, im.height * s);
  }
  return c.toDataURL();
}
function gearSheet() { const c = canvas(400, 200), g = c.getContext('2d'); g.fillStyle = '#c68d58'; g.fillRect(0, 0, 400, 200); g.drawImage(img.gear, 0, 0, 200, 200); g.drawImage(img.gear, 250, 50, 44, 44); g.drawImage(img.gear, 320, 60, 32, 32); return c.toDataURL(); }
function bigSheet(list, w, h) {   // list of data URLs -> 2 columns
  return Promise.all(list.map(u => new Promise(r => { const im = new Image(); im.onload = () => r(im); im.src = u; }))).then(ims => {
    const c = canvas(w * 2 + 12, Math.ceil(ims.length / 2) * (h + 12)), g = c.getContext('2d'); g.fillStyle = '#333'; g.fillRect(0, 0, c.width, c.height);
    ims.forEach((im, i) => g.drawImage(im, (i % 2) * (w + 12), Math.floor(i / 2) * (h + 12)));
    return c.toDataURL();
  });
}
`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent('<html><body style="margin:0"></body></html>');
  await page.addScriptTag({ content: page_js });
  await page.evaluate(() => load());
  const save = (name, durl) => fs.writeFileSync(path.join(OUT, name), Buffer.from(durl.split(',')[1], 'base64'));
  const seams = [['wall', 1200, 540, 2], ['floor', 600, 70, 4]].concat(ZONES.map(z => ['out_' + z, 960, 540, 2]));
  for (const [k, w, h, z] of seams) save('seam_' + k + '.png', await page.evaluate(([k, w, h, z]) => seam(k, w, h, z), [k, w, h, z]));
  for (const z of ZONES) {
    save('scene_' + z + '.png', await page.evaluate(([z]) => scene(z, 0, 0, 1170), [z]));
    save('scene_' + z + '_shift.png', await page.evaluate(([z]) => scene(z, 437, 300, 960), [z]));
  }
  save('particles.png', await page.evaluate(() => partSheet()));
  save('gear.png', await page.evaluate(() => gearSheet()));
  save('zones_sheet.png', await page.evaluate(() => bigSheet(['shelf', 'blocks', 'plush', 'treasure'].map(z => scene(z, 0, 0, 1170)), 1170, 540)));
  save('outside_sheet.png', await page.evaluate(() => bigSheet(['shelf', 'blocks', 'plush', 'treasure'].map(z => { const c = canvas(960, 540); c.getContext('2d').drawImage(img['out_' + z], 0, 0); return c.toDataURL(); }), 960, 540)));
  save('wall_alone.png', await page.evaluate(() => { const c = canvas(1200, 540), g = c.getContext('2d'); g.fillStyle = '#ff00ff'; g.fillRect(0, 0, 1200, 540); g.drawImage(img.wall, 0, 0); for (const q of PAL.gears) g.drawImage(img.gear, q.x - q.r, q.y - q.r, q.r * 2, q.r * 2); return c.toDataURL(); }));
  // numeric seam check: compare the columns either side of each seam (max abs diff in excess of the neighbouring column step)
  let bad = 0;
  for (const [k, w, h] of seams) {
    const d = await page.evaluate(([k, w, h]) => {
      const c = canvas(w * 2, h), g = c.getContext('2d');
      g.drawImage(img[k], 0, 0, w, h); g.drawImage(img[k], w, 0, w, h);
      const a = g.getImageData(w - 2, 0, 4, h).data; let mx = 0, sum = 0, rows = 0;
      for (let y = 0; y < h; y++) { const i = y * 16; let rm = 0; for (let ch = 0; ch < 4; ch++) { const v = Math.abs(a[i + 4 + ch] - a[i + 8 + ch]); const ref = Math.abs(a[i + ch] - a[i + 4 + ch]); rm = Math.max(rm, v - ref); sum += v; } mx = Math.max(mx, rm); if (rm > 24) rows++; }
      return { excess: mx, rows, mean: +(sum / (h * 4)).toFixed(2) };   // a cut object shows as many rows; 1-3 rows = anti-aliased edges
    }, [k, w, h]);
    if (d.rows > 6) bad++;
    console.log('seam', k, JSON.stringify(d));
  }
  // opaque check for the outside layers
  for (const z of ZONES) {
    const minA = await page.evaluate(([z]) => { const c = canvas(960, 540), g = c.getContext('2d'); g.drawImage(img['out_' + z], 0, 0); const a = g.getImageData(0, 0, 960, 540).data; let m = 255; for (let i = 3; i < a.length; i += 4) m = Math.min(m, a[i]); return m; }, [z]);
    console.log('opaque', z, minA);
  }
  console.log(bad ? 'SEAM PROBLEMS: ' + bad : 'seams OK');
  await browser.close();
})();
