// QA for the environment art: seam tests, composed scenes per zone, platforms sheet, particles sheet.
// Run: node tools/art-environment/qa.js   (needs playwright + preinstalled Chromium; PNGs go to docs/art/)
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..');
const A = path.join(ROOT, 'game', 'assets', 'default');
const OUT = path.join(ROOT, 'docs', 'art');
fs.mkdirSync(OUT, { recursive: true });

const ZONES = ['moon', 'glacier', 'aurora', 'star'];
const PLATS = { // from docs/DESIGN.md §4
  pad: { w: 150, h: 40, topY: 12, halfW: 60, top: 482 },
  stone: { w: 130, h: 80, topY: 14, halfW: 52, top: 452 },
  bed: { w: 320, h: 120, topY: 22, halfW: 148, top: 418 },
  bucket: { w: 110, h: 120, topY: 10, halfW: 44, top: 404 },
  mush: { w: 130, h: 150, topY: 22, halfW: 56, top: 388 },
  pot: { w: 120, h: 156, topY: 12, halfW: 48, top: 372 },
  potTall: { w: 120, h: 210, topY: 12, halfW: 48, top: 320 }
};
const PARTS = ['snow', 'drop', 'crystal', 'sparkle', 'glow', 'mist', 'star'];

const files = {};
function load(rel) { files[rel] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, rel)).toString('base64'); }
ZONES.forEach(z => ['sky', 'far', 'mid', 'water'].forEach(l => load(`levels/${z}/${l}.svg`)));
Object.keys(PLATS).forEach(p => load(`platforms/${p}.svg`));
PARTS.forEach(p => load(`particles/${p}.svg`));
load('lantern.svg');
const palette = JSON.parse(fs.readFileSync(path.join(A, 'levels/palette.json'), 'utf8'));

// static checks on the SVG text
const bad = [];
for (const rel of Object.keys(files)) {
  const t = fs.readFileSync(path.join(A, rel), 'utf8');
  if (/<text|<image|<script|font-family|href=|url\((?!#)/.test(t)) bad.push(rel + ': forbidden element/ref');
}
for (const [k, p] of Object.entries(PLATS)) {
  const t = fs.readFileSync(path.join(A, `platforms/${k}.svg`), 'utf8');
  if (!t.includes(`viewBox="0 0 ${p.w} ${p.h}"`)) bad.push(k + ': viewBox');
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent('<html><body style="margin:0;background:#888"></body></html>');
  const result = await page.evaluate(async ({ files, palette, ZONES, PLATS, PARTS }) => {
    const img = {};
    await Promise.all(Object.entries(files).map(([k, src]) => new Promise((res, rej) => {
      const i = new Image(); i.onload = () => { img[k] = i; res(); }; i.onerror = () => rej(k); i.src = src;
    })));
    const out = {}, checks = [];
    const check = (name, ok, info) => checks.push({ name, ok, info });
    const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };

    // ---- (a) seams: two copies side by side; numeric diff across the seam vs. neighbouring columns
    const layers = [];
    for (const z of ZONES) layers.push([`levels/${z}/sky.svg`, 960, 540], [`levels/${z}/far.svg`, 1200, 540], [`levels/${z}/mid.svg`, 1200, 540], [`levels/${z}/water.svg`, 600, 60]);
    const [sc, sg] = mk(960, 16 * 150);
    sg.fillStyle = '#334'; sg.fillRect(0, 0, sc.width, sc.height);
    layers.forEach(([k, w, h], i) => {
      const [c, g] = mk(w * 2, h);
      g.fillStyle = '#ff00ff'; g.fillRect(0, 0, w * 2, h);
      if (!k.endsWith('sky.svg')) { g.fillStyle = '#7f8f9f'; g.fillRect(0, 0, w * 2, h); }
      g.drawImage(img[k], 0, 0, w, h); g.drawImage(img[k], w, 0, w, h);
      const d = g.getImageData(w - 2, 0, 4, h).data;
      let seam = 0, norm = 0, n = 0;
      for (let y = 0; y < h; y++) for (let ch = 0; ch < 3; ch++) {
        const a = d[(y * 4) * 4 + ch], b = d[(y * 4 + 1) * 4 + ch], cc = d[(y * 4 + 2) * 4 + ch];
        norm += Math.abs(a - b); seam += Math.abs(b - cc); n++;
      }
      const r = { seam: +(seam / n).toFixed(2), neighbour: +(norm / n).toFixed(2) };
      check('seam ' + k, r.seam <= r.neighbour * 1.6 + 1.5, r);
      // exact edge match: column 0 vs column w (should equal the neighbour diff of the image itself)

      // sheet row: a 480 px crop centred on the seam, scaled into 960 x 140
      const hh = 140, sy = i * 150 + 5;
      sg.imageSmoothingEnabled = false;
      // 2x zoom on the busiest band: 480 x 70 source px centred on the seam
      const cy = k.endsWith('water.svg') ? 30 : k.endsWith('sky.svg') ? 330 : k.endsWith('far.svg') ? 400 : 440;
      sg.drawImage(c, w - 240, Math.max(0, cy - 35), 480, Math.min(70, h), 0, sy, 960, hh);
      sg.fillStyle = 'red'; sg.fillRect(479, sy, 2, 10); sg.fillRect(479, sy + hh - 10, 2, 10);
      sg.fillStyle = '#fff'; sg.font = '12px sans-serif'; sg.fillText(k + '  seam ' + r.seam + ' / nb ' + r.neighbour, 6, sy + 14);
    });
    out['env_seams.png'] = sc.toDataURL();
    for (const z of ZONES) {
      const [c, g] = mk(960, 540); g.drawImage(img[`levels/${z}/sky.svg`], 0, 0);
      const d = g.getImageData(0, 0, 960, 540).data; let tr = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] < 255) tr++;
      check(`sky ${z} opaque`, tr === 0, { transparentPx: tr });
      // far/mid bottom filled (no holes y 470-540 / far 430-540)
      for (const [l, y0] of [['far', 430], ['mid', 478]]) {
        const [c2, g2] = mk(1200, 540); g2.drawImage(img[`levels/${z}/${l}.svg`], 0, 0);
        const dd = g2.getImageData(0, y0, 1200, 540 - y0).data; let holes = 0;
        for (let i = 3; i < dd.length; i += 4) if (dd[i] < 250) holes++;
        check(`${l} ${z} bottom filled from y ${y0}`, holes === 0, { holes });
      }
    }

    // ---- platform walk lines: top silhouette within ±halfW of centre near topY
    for (const [k, p] of Object.entries(PLATS)) {
      const [c, g] = mk(p.w, p.h); g.drawImage(img[`platforms/${k}.svg`], 0, 0);
      const d = g.getImageData(0, 0, p.w, p.h).data;
      const tops = [];
      for (const fx of [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1]) {
        const x = Math.round(p.w / 2 + fx * p.halfW * 0.98);
        let y = 0; while (y < p.h && d[(y * p.w + x) * 4 + 3] < 128) y++;
        tops.push(y);
      }
      check(`platform ${k} top line near topY ${p.topY}`, tops.filter(t => t >= p.topY - 4 && t <= p.topY + 4).length >= 6 && tops.every(t => t <= p.topY + 6), { tops });
    }

    // ---- (b) composed scene per zone
    const W = 960, H = 540;
    const mod = (a, n) => ((a % n) + n) % n;
    function tile(g, im, w, h, off, y) { for (let x = -Math.round(mod(off, w)); x < W; x += w) g.drawImage(im, x, y, w, h); }
    const row = [['pad', 70], ['stone', 210], ['bed', 400], ['bucket', 615], ['mush', 730], ['pot', 845], ['potTall', 940]];
    let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const z of ZONES) {
      seed = 3;
      const scroll = 1777;
      const [c, g] = mk(W, H);
      tile(g, img[`levels/${z}/sky.svg`], 960, 540, scroll * 0.05, 0);
      tile(g, img[`levels/${z}/far.svg`], 1200, 540, scroll * 0.3, 0);
      tile(g, img[`levels/${z}/mid.svg`], 1200, 540, scroll * 0.6, 0);
      for (const [k, x] of row) {
        const p = PLATS[k];
        g.fillStyle = 'rgba(20,40,40,0.18)'; g.beginPath(); g.ellipse(x, p.top + p.topY * 0 + 4, p.halfW, 5, 0, 0, 7); g.fill();
        g.drawImage(img[`platforms/${k}.svg`], x - p.w / 2, p.top - p.topY);
      }
      // placeholder Ember on the bed: coral-orange round dragon, cream belly, yellow scarf, lilac wings
      const fx = 400, fy = PLATS.bed.top;
      g.lineWidth = 4;
      g.fillStyle = '#b9a0e8'; g.strokeStyle = '#7d64b8';
      g.beginPath(); g.ellipse(fx - 26, fy - 56, 16, 10, -0.6, 0, 7); g.fill(); g.stroke();
      g.fillStyle = '#ff7a4d'; g.strokeStyle = '#b8482a';
      g.beginPath(); g.arc(fx, fy - 40, 30, 0, 7); g.fill(); g.stroke();
      g.fillStyle = '#fde7c8'; g.beginPath(); g.ellipse(fx + 6, fy - 32, 16, 18, 0, 0, 7); g.fill();
      g.fillStyle = '#ffd23a'; g.strokeStyle = '#c89a1a';
      g.fillRect(fx - 24, fy - 66, 48, 10); g.strokeRect(fx - 24, fy - 66, 48, 10);
      g.fillStyle = '#fff'; g.beginPath(); g.arc(fx + 12, fy - 46, 6, 0, 7); g.fill();
      for (const [x, y, col] of [[520, 300, '#ff4fa3'], [560, 270, '#9a5ae0'], [600, 300, '#2fcfb0']]) {
        g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.arc(x, y, 22, 0, 7); g.fill();
        g.fillStyle = col; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(x, y + 6, 10, 0, 7); g.fill(); g.stroke();
        g.fillRect(x + 6, y - 18, 4, 24);
      }
      const pk = z === 'glacier' ? 'crystal' : 'snow';
      for (let i = 0; i < 50; i++) {
        g.globalAlpha = 0.6 + rnd() * 0.4;
        const im = img[`particles/${pk}.svg`]; const s = 0.8 + rnd() * 0.9;
        g.drawImage(im, rnd() * W, rnd() * H * 0.9, im.naturalWidth * s, im.naturalHeight * s);
      }
      g.globalAlpha = 1;
      tile(g, img[`levels/${z}/water.svg`], 600, 60, scroll, 480);
      g.drawImage(img['lantern.svg'], 820, 488 - 150 + 8);
      const p = palette[z];
      g.globalCompositeOperation = 'multiply'; g.globalAlpha = p.tintAlpha; g.fillStyle = p.tint; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      g.fillStyle = p.banner; g.fillRect(380, 8, 200, 24);
      // night version: darken 70 % toward the planet's night colour, with a warm hole at Ember and the lantern
      const [cn, gn] = mk(W, H * 2);
      gn.drawImage(c, 0, 0); gn.drawImage(c, 0, H);
      const [d, dg] = mk(W, H);
      dg.globalAlpha = 0.7; dg.fillStyle = p.night; dg.fillRect(0, 0, W, H); dg.globalAlpha = 1;
      dg.globalCompositeOperation = 'destination-out';
      for (const [hx, hy, r] of [[fx, fy - 40, 150], [850, 372, 70]]) {
        const rg = dg.createRadialGradient(hx, hy, r * 0.2, hx, hy, r); rg.addColorStop(0, 'rgba(0,0,0,0.85)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
        dg.fillStyle = rg; dg.fillRect(0, 0, W, H);
      }
      gn.drawImage(d, 0, H);
      gn.fillStyle = '#000'; gn.fillRect(0, H - 1, W, 2);
      out[`env_${z}.png`] = cn.toDataURL();
      continue;
      out[`env_${z}.png`] = c.toDataURL();
    }

    // ---- platforms sheet (checker + topY guide lines + halfW ticks)
    {
      const [c, g] = mk(1340, 300);
      for (let y = 0; y < 300; y += 20) for (let x = 0; x < 1340; x += 20) { g.fillStyle = ((x + y) / 20) % 2 ? '#c8d0d0' : '#e4eaea'; g.fillRect(x, y, 20, 20); }
      let x = 20;
      for (const [k, p] of Object.entries(PLATS)) {
        const y = 240 - p.h;
        g.drawImage(img[`platforms/${k}.svg`], x, y);
        g.strokeStyle = 'rgba(255,0,0,0.8)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(x + p.w / 2 - p.halfW, y + p.topY + 0.5); g.lineTo(x + p.w / 2 + p.halfW, y + p.topY + 0.5); g.stroke();
        g.fillStyle = '#222'; g.font = '12px sans-serif'; g.fillText(k, x, 270);
        x += p.w + 22;
      }
      out['env_platforms.png'] = c.toDataURL();
    }
    // ---- (c) particles sheet on light and dark strips, plus the lantern
    {
      const [c, g] = mk(960, 300);
      g.fillStyle = '#9fb4c4'; g.fillRect(0, 0, 960, 150); g.fillStyle = '#1e2850'; g.fillRect(0, 150, 960, 150);
      for (const [y] of [[20], [170]]) {
        let x = 20;
        for (const p of PARTS) {
          const im = img[`particles/${p}.svg`]; const s = p === 'mist' ? 1.5 : 4;
          g.drawImage(im, x, y, im.naturalWidth * s, im.naturalHeight * s); x += im.naturalWidth * s + 18;
        }
        g.drawImage(img['lantern.svg'], 860, y - 12, 60, 150);
      }
      out['env_particles.png'] = c.toDataURL();
    }
    return { out, checks };
  }, { files, palette, ZONES, PLATS, PARTS });
  for (const [name, url] of Object.entries(result.out)) fs.writeFileSync(path.join(OUT, name), Buffer.from(url.split(',')[1], 'base64'));
  const checks = result.checks.concat(bad.map(b => ({ name: b, ok: false, info: {} })));
  for (const c of checks) console.log((c.ok ? 'ok   ' : 'FAIL ') + c.name + ' ' + JSON.stringify(c.info));
  const nbad = checks.filter(c => !c.ok).length;
  console.log(nbad ? nbad + ' check(s) failed' : 'all checks passed');
  await browser.close();
  process.exitCode = nbad ? 1 : 0;
})();
