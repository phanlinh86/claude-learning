// QA sheets for the environment art: node tools/art-environment/qa.js
// Writes docs/art/env_scenes.png (composed 960x540 scene per floor), env_seams.png (each tileable layer drawn twice,
// offset so the seam sits in the middle), env_particles.png; prints numeric checks (seams, calm column, dock top).
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '../..');
const A = path.join(ROOT, 'game/assets/default');
const OUT = path.join(ROOT, 'docs/art');
const LV = ['cellar', 'lobby', 'library', 'rooftop'];
const PARTS = ['bubble_s', 'mote', 'plankton', 'kelp_bit', 'lamp', 'ray', 'ring', 'sparkle', 'drop', 'star', 'puff', 'heart'];
const url = rel => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, rel)).toString('base64');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const imgs = {};
  for (const L of LV) for (const n of ['sky', 'far', 'dock', 'water', 'reef']) imgs[`${L}_${n}`] = url(`levels/${L}/${n}.svg`);
  imgs.gap = url('dock_gap.svg');
  for (const p of PARTS) imgs['p_' + p] = url(`particles/${p}.svg`);
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent('<html><body style="margin:0;background:#222"></body></html>');
  const res = await page.evaluate(async ({ imgs, LV, PARTS }) => {
    const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
    const I = {}; for (const k in imgs) I[k] = await load(imgs[k]);
    const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    const out = {}, checks = [];
    // (b) scenes, 2x2 grid of 960x540
    const S = cv(1920, 1080), g = S.getContext('2d');
    LV.forEach((L, i) => {
      const ox = (i % 2) * 960, oy = Math.floor(i / 2) * 540;
      g.save(); g.translate(ox, oy); g.beginPath(); g.rect(0, 0, 960, 540); g.clip();
      g.drawImage(I[L + '_sky'], 0, 0, 960, 200);
      g.drawImage(I[L + '_far'], 0, 0, 960, 200);
      g.drawImage(I[L + '_water'], 0, 170, 960, 370);
      g.drawImage(I[L + '_reef'], 0, 220, 960, 320);
      const d = cv(960, 80), dg = d.getContext('2d'); dg.drawImage(I[L + '_dock'], 0, 0); dg.clearRect(448, 0, 64, 80);
      g.drawImage(d, 0, 140); g.drawImage(I.gap, 432, 140, 96, 80);
      g.setLineDash([6, 6]); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; g.strokeRect(320.5, 190.5, 320, 316);
      g.restore();
    });
    out.scenes = S.toDataURL();
    // (a) seams: each tileable layer drawn at x -480 and +480 (seam at the centre), 960 wide strip per layer
    const layers = []; for (const L of LV) for (const [n, h] of [['sky', 200], ['far', 200], ['dock', 80], ['reef', 320]]) layers.push([L, n, h]);
    let y = 0;
    const strips = layers.map(([L, n, h]) => {
      const c = cv(960, h), cg = c.getContext('2d');
      if (n !== 'sky') { cg.fillStyle = '#365a6a'; cg.fillRect(0, 0, 960, h); }
      cg.drawImage(I[L + '_' + n], -480, 0, 960, h); cg.drawImage(I[L + '_' + n], 480, 0, 960, h);
      // numeric: compare the tile's last column with its first (rendered alone)
      const t = cv(960, h), tg = t.getContext('2d'); tg.drawImage(I[L + '_' + n], 0, 0, 960, h);
      const a = tg.getImageData(0, 0, 1, h).data, b = tg.getImageData(959, 0, 1, h).data, b2 = tg.getImageData(958, 0, 1, h).data;
      let seam = 0, nb = 0; for (let k = 0; k < a.length; k++) { seam += Math.abs(a[k] - b[k]); nb += Math.abs(b[k] - b2[k]); }
      checks.push(`${L}/${n}: seam diff ${(seam / h).toFixed(1)} vs neighbour ${(nb / h).toFixed(1)}`);
      if (n === 'reef') { // calm column height: topmost opaque-ish pixel in x 320..640
        const dd = tg.getImageData(320, 0, 320, h).data; let top = h;
        for (let p = 3; p < dd.length; p += 4) if (dd[p] > 40) { top = Math.floor((p >> 2) / 320); break; }
        checks.push(`${L}/reef calm column top y=${top} (bed 286, height ${286 - top})`);
      }
      if (n === 'dock') { const dd = tg.getImageData(0, 0, 960, 4).data; let mx = 0; for (let p = 3; p < dd.length; p += 4) mx = Math.max(mx, dd[p]); checks.push(`${L}/dock max alpha above y4: ${mx}`); }
      return [c, h];
    });
    const M2 = cv(1920, strips.reduce((s, [, h], i) => s + (i % 2 ? 0 : Math.max(h, strips[i + 1] ? strips[i + 1][1] : 0) + 8), 0)), m2 = M2.getContext('2d');
    y = 0; for (let i = 0; i < strips.length; i += 2) { const h = Math.max(strips[i][1], strips[i + 1][1]); for (let k = 0; k < 2; k++) { m2.drawImage(strips[i + k][0], k * 960, y); m2.fillStyle = 'rgba(255,60,60,.9)'; m2.fillRect(k * 960 + 479, y, 2, 6); } y += h + 8; }
    out.seams = M2.toDataURL();
    // (c) particles on dark and light backgrounds, 64 px cells
    const P = cv(PARTS.length * 80, 200), pg = P.getContext('2d');
    pg.fillStyle = '#1d4a5c'; pg.fillRect(0, 0, P.width, 100); pg.fillStyle = '#8fdfe8'; pg.fillRect(0, 100, P.width, 100);
    PARTS.forEach((p, i) => { pg.drawImage(I['p_' + p], i * 80 + 8, 18, 64, 64); pg.drawImage(I['p_' + p], i * 80 + 24, 118, 32, 32); pg.drawImage(I['p_' + p], i * 80 + 60, 160, 16, 16); });
    out.parts = P.toDataURL();
    return { out, checks };
  }, { imgs, LV, PARTS });
  const save = (n, d) => fs.writeFileSync(path.join(OUT, n), Buffer.from(d.split(',')[1], 'base64'));
  save('env_scenes.png', res.out.scenes); save('env_seams.png', res.out.seams); save('env_particles.png', res.out.parts);
  console.log(res.checks.join('\n'));
  await browser.close();
})();
