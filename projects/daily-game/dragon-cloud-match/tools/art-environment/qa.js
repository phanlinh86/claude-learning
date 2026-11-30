// QA for the environment art: seam tests + composed season scenes + particle sheet.
// Usage: node tools/art-environment/qa.js   (writes PNGs into tools/art-environment/out/,
// and the final sheets into docs/art/ when run with --final)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const A = path.join(ROOT, 'game', 'assets', 'default');
const OUT = path.join(__dirname, 'out');
const FINAL = process.argv.includes('--final');
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(path.join(ROOT, 'docs', 'art'), { recursive: true });

const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
const read = p => fs.readFileSync(path.join(A, p), 'utf8');
const uri = s => 'data:image/svg+xml;base64,' + Buffer.from(s).toString('base64');
const files = {};
for (const s of SEASONS) files['out_' + s] = uri(read('levels/' + s + '/outside.svg'));
files.wall = uri(read('room/wall.svg'));
files.floor = uri(read('room/floor.svg'));
files.gear = uri(read('room/gear.svg'));
const PARTS = ['blossom', 'sunmote', 'butterfly', 'leaf', 'snowflake', 'steam', 'sparkle', 'spark', 'bubble'];
for (const p of PARTS) files['p_' + p] = uri(read('particles/' + p + '.svg'));
for (const k of ['dragon_0', 'puffle_idle', 'card_emblem', 'egg_heart', 'egg_star', 'egg_drop']) {
  const f = path.join(A, k + '.svg');
  if (fs.existsSync(f)) files[k] = uri(fs.readFileSync(f, 'utf8'));
}
const palette = JSON.parse(read('levels/palette.json'));

const page_js = `
const F = ${JSON.stringify(files)}, PAL = ${JSON.stringify(palette)};
const img = {};
async function load() { await Promise.all(Object.entries(F).map(([k, v]) => new Promise(r => { const i = new Image(); i.onload = () => { img[k] = i; r(); }; i.onerror = r; i.src = v; }))); }
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; document.body.appendChild(c); return c; }
function seam(key, tw, th, k) {   // two copies side by side, crop around the seam, scaled k
  const c = canvas(tw * 2, th), g = c.getContext('2d'); g.fillStyle = '#ff00ff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img[key], 0, 0, tw, th); g.drawImage(img[key], tw, 0, tw, th);
  return c.toDataURL();
}
function scene(season, shift, VW) {   // VW = visible logical width (letterbox when > 960)
  const ox = (VW - 960) / 2, c = canvas(VW, 540), g = c.getContext('2d');
  g.translate(ox, 0);
  const tile = (im, tw, th, scroll, y) => { if (!im) return; let s = -(((scroll % tw) + tw) % tw); while (s > -ox) s -= tw; for (let x = s; x < 960 + ox; x += tw) g.drawImage(im, x, y, tw, th); };
  tile(img['out_' + season], 960, 540, shift * 0.37, 0);
  tile(img.wall, 1200, 540, shift, 0);
  for (let base = -1200; base < 960 + ox + 1200; base += 1200) for (const q of PAL.gears) { const x = base + q.x - shift; g.save(); g.translate(x, q.y); g.rotate(0.3); g.drawImage(img.gear, -q.r, -q.r, q.r * 2, q.r * 2); g.restore(); }
  for (const v of PAL.vents) if (img.p_steam) { g.globalAlpha = 0.85; g.drawImage(img.p_steam, v.x - shift % 1200 + 8, v.y - 46, 40, 40); g.globalAlpha = 1; }
  tile(img.floor, 600, 70, shift * 1.3, 470);
  const P = PAL[season];
  const bx = 180 - 12, by = 76 - 10, bw = 720 + 24, bh = 392 + 18;
  g.fillStyle = 'rgba(30,40,90,.18)'; rr(g, bx + 4, by + 8, bw, bh, 22); g.fill();
  g.fillStyle = P.bench; rr(g, bx, by, bw, bh, 22); g.fill();
  g.fillStyle = 'rgba(255,255,255,.10)'; rr(g, bx + 10, by + 10, bw - 20, bh - 20, 16); g.fill();
  g.lineWidth = 4; g.strokeStyle = P.accent; rr(g, bx, by, bw, bh, 22); g.stroke();
  const cols = 5, rows = 4, cw = 112, ch = 84, gx = 22, gy = 14;
  const x0 = 180 + (720 - (cols * cw + (cols - 1) * gx)) / 2, y0 = 76 + (392 - (rows * ch + (rows - 1) * gy)) / 2;
  const eggs = ['egg_heart', 'egg_star', 'egg_drop'];
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
    const x = x0 + q * (cw + gx), y = y0 + r * (ch + gy), face = (r * cols + q) % 3 === 1;
    g.fillStyle = 'rgba(20,30,80,.22)'; rr(g, x + 3, y + 5, cw, ch, 14); g.fill();
    if (face) {
      g.fillStyle = '#fffaf0'; rr(g, x, y, cw, ch, 14); g.fill();
      g.fillStyle = '#fff0dc'; rr(g, x + 9, y + 6, cw - 18, ch - 12, 10); g.fill();
      g.lineWidth = 3; g.strokeStyle = '#b98a55'; rr(g, x, y, cw, ch, 14); g.stroke();
      const e = img[eggs[(r + q) % 3]]; if (e) g.drawImage(e, x + cw / 2 - 31, y + ch / 2 - 31, 62, 62);
    } else {
      g.fillStyle = '#5a63c8'; rr(g, x, y, cw, ch, 14); g.fill();
      g.fillStyle = '#4850a8'; rr(g, x, y + ch * 0.55, cw, ch * 0.45, 14); g.fill();
      g.lineWidth = 3; g.strokeStyle = '#2e3478'; rr(g, x, y, cw, ch, 14); g.stroke();
      if (img.card_emblem) g.drawImage(img.card_emblem, x + cw / 2 - 30, y + ch / 2 - 30, 60, 60);
      else { g.fillStyle = '#fffaf0'; g.beginPath(); g.arc(x + cw / 2, y + ch / 2, 14, 0, 7); g.fill(); }
    }
  }
  // stand-ins for the characters (real art when it exists)
  if (img.puffle_idle) g.drawImage(img.puffle_idle, 92 - 64, 478 - 176, 128, 176);
  else { g.fillStyle = '#fff0f4'; g.strokeStyle = '#d9a3b8'; g.lineWidth = 4; g.beginPath(); g.ellipse(92, 400, 58, 70, 0, 0, 7); g.fill(); g.stroke(); }
  if (img.dragon_0) g.drawImage(img.dragon_0, 120 - 42, 200 - 40, 84, 77);
  else { g.fillStyle = '#b59cf0'; g.strokeStyle = '#7f62c8'; g.lineWidth = 4; g.beginPath(); g.arc(120, 200, 28, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#ff8f87'; g.beginPath(); g.ellipse(100, 186, 16, 9, -0.6, 0, 7); g.fill(); }
  // HUD stand-in pills
  g.fillStyle = 'rgba(255,250,240,.9)'; rr(g, 16, 10, 168, 44, 22); g.fill(); rr(g, 270, 8, 380, 44, 22); g.fill();
  return c.toDataURL();
}
function partSheet() {
  const c = canvas(9 * 110, 240), g = c.getContext('2d');
  const bgs = ['#8fc4ec', '#5a63c8', '#2f4a86'];
  for (let i = 0; i < 9; i++) for (let b = 0; b < 2; b++) {
    g.fillStyle = bgs[b === 0 ? 0 : (i % 2 ? 1 : 2)]; g.fillRect(i * 110, b * 120, 110, 120);
    const im = img['p_' + ${JSON.stringify(PARTS)}[i]]; if (!im) continue;
    const s = 80 / Math.max(im.width, im.height);
    g.drawImage(im, i * 110 + 55 - im.width * s / 2, b * 120 + 60 - im.height * s / 2, im.width * s, im.height * s);
  }
  return c.toDataURL();
}
function gearSheet() { const c = canvas(400, 200), g = c.getContext('2d'); g.fillStyle = '#fbf5ea'; g.fillRect(0, 0, 400, 200); g.drawImage(img.gear, 0, 0, 200, 200); g.drawImage(img.gear, 250, 50, 44, 44); return c.toDataURL(); }
`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent('<html><body style="margin:0"></body></html>');
  await page.addScriptTag({ content: page_js });
  await page.evaluate(() => load());
  const save = (name, durl) => fs.writeFileSync(name, Buffer.from(durl.split(',')[1], 'base64'));
  const seams = [['wall', 1200, 540], ['floor', 600, 70]].concat(SEASONS.map(s => ['out_' + s, 960, 540]));
  for (const [k, w, h] of seams) save(path.join(OUT, 'seam_' + k + '.png'), await page.evaluate(([k, w, h]) => seam(k, w, h), [k, w, h]));
  for (const s of SEASONS) {
    save(path.join(OUT, 'scene_' + s + '.png'), await page.evaluate(([s]) => scene(s, 0, 1170), [s]));
    save(path.join(OUT, 'scene_' + s + '_shift.png'), await page.evaluate(([s]) => scene(s, 437, 960), [s]));
  }
  save(path.join(OUT, 'particles.png'), await page.evaluate(() => partSheet()));
  save(path.join(OUT, 'gear.png'), await page.evaluate(() => gearSheet()));
  // a 2×2 sheet of the in-game (shift 0, 1170 wide) scenes
  const sheet = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 1170 * 2 + 12; c.height = 540 * 2 + 12;
    const g = c.getContext('2d'); g.fillStyle = '#333'; g.fillRect(0, 0, c.width, c.height);
    return Promise.all(['spring', 'summer', 'autumn', 'winter'].map((s, i) => new Promise(r => { const im = new Image(); im.onload = () => { g.drawImage(im, (i % 2) * 1182, Math.floor(i / 2) * 552); r(); }; im.src = scene(s, 0, 1170); }))).then(() => c.toDataURL());
  });
  save(path.join(OUT, 'seasons_sheet.png'), sheet);
  if (FINAL) {
    fs.copyFileSync(path.join(OUT, 'seasons_sheet.png'), path.join(ROOT, 'docs', 'art', 'seasons_sheet.png'));
    fs.copyFileSync(path.join(OUT, 'particles.png'), path.join(ROOT, 'docs', 'art', 'particles_sheet.png'));
  }
  // seam check: compare the columns either side of each seam (max abs diff over rows)
  for (const [k, w, h] of seams) {
    const d = await page.evaluate(([k, w, h]) => {
      const c = document.createElement('canvas'); c.width = w * 2; c.height = h; const g = c.getContext('2d');
      g.drawImage(img[k], 0, 0, w, h); g.drawImage(img[k], w, 0, w, h);
      const a = g.getImageData(w - 2, 0, 4, h).data; let mx = 0, sum = 0;
      for (let y = 0; y < h; y++) { const i = y * 16; for (let ch = 0; ch < 4; ch++) { const v = Math.abs(a[i + 4 + ch] - a[i + 8 + ch]); const ref = Math.abs(a[i + ch] - a[i + 4 + ch]); mx = Math.max(mx, v - ref); sum += v; } }
      return { excess: mx, mean: sum / (h * 4) };
    }, [k, w, h]);
    console.log('seam', k, JSON.stringify(d));
  }
  await browser.close();
})();
