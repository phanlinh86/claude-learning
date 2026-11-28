// QA for the environment art: seam tests, wall geometry checks and composed scenes per zone.
// Run: node tools/art-environment/qa.js   (needs playwright; output in tools/art-environment/out/)
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..');
const A = path.join(ROOT, 'game', 'assets', 'default');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });

// Geometry shared with gen.py (keep in sync).
const GEO = {
  openings: [[300, 600], [900, 1200]], winY: [120, 390],
  curtains: [288, 612, 888, 1212], curtainY: 98,
  fans: [[150, 300], [750, 300]], fanR: 54, lamps: [[150, 228], [750, 228]], lampR: 10
};

const files = {};
function load(rel) { files[rel] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, rel)).toString('base64'); }
const ZONES = ['hall', 'paint', 'garden', 'dock'];
ZONES.forEach(z => load(`levels/${z}/outside.svg`));
['room/wall.svg', 'room/counter.svg', 'room/curtain.svg', 'room/frost.svg', 'room/fan.svg'].forEach(load);
const PARTS = ['dust', 'raindrop', 'snowflake', 'steam', 'wind', 'sparkle', 'bit', 'outside_acorn'];
PARTS.forEach(p => load(`particles/${p}.svg`));
const palette = JSON.parse(fs.readFileSync(path.join(A, 'levels/palette.json'), 'utf8'));

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent('<html><body style="margin:0;background:#888"></body></html>');
  const result = await page.evaluate(async ({ files, palette, ZONES, GEO, PARTS }) => {
    const img = {};
    await Promise.all(Object.entries(files).map(([k, src]) => new Promise((res, rej) => {
      const i = new Image(); i.onload = () => { img[k] = i; res(); }; i.onerror = () => rej(k); i.src = src;
    })));
    const out = {}, report = { seams: {}, checks: [] };
    const check = (name, ok, info) => report.checks.push({ name, ok, info });

    // ---- 1. seam tests: two tiles side by side, numeric diff and a zoomed crop
    const seamLayers = [...ZONES.map(z => [`levels/${z}/outside.svg`, 960, 540]),
      ['room/wall.svg', 1200, 540], ['room/counter.svg', 600, 70]];
    for (const [k, w, h] of seamLayers) {
      const c = document.createElement('canvas'); c.width = w * 2; c.height = h;
      const g = c.getContext('2d');
      g.fillStyle = '#ff00ff'; g.fillRect(0, 0, c.width, h);   // magenta shows any transparency
      g.drawImage(img[k], 0, 0, w, h); g.drawImage(img[k], w, 0, w, h);
      const d = g.getImageData(w - 2, 0, 4, h).data;
      let seam = 0, norm = 0, n = 0;
      for (let y = 0; y < h; y++) for (let ch = 0; ch < 3; ch++) {
        const a = d[(y * 4) * 4 + ch], b = d[(y * 4 + 1) * 4 + ch], cc = d[(y * 4 + 2) * 4 + ch];
        norm += Math.abs(a - b); seam += Math.abs(b - cc); n++;
      }
      const r = { seamDiff: +(seam / n).toFixed(2), neighbourDiff: +(norm / n).toFixed(2) };
      report.seams[k] = r;
      check('seam ' + k, r.seamDiff <= r.neighbourDiff * 1.6 + 1.5, r);
      const zh = Math.min(h, 540), z = document.createElement('canvas'); z.width = 240 * 3; z.height = zh * 3;
      const zg = z.getContext('2d'); zg.imageSmoothingEnabled = false;
      zg.drawImage(c, w - 120, 0, 240, zh, 0, 0, 720, zh * 3);
      zg.fillStyle = 'red'; zg.fillRect(359, 0, 2, 14);
      const name = k.replace(/[\/.]/g, '_');
      out['seam_' + name + '.png'] = c.toDataURL();
      out['seamzoom_' + name + '.png'] = z.toDataURL();
    }

    // ---- 2. wall geometry: openings transparent, housings opaque + not overlapping, outside opaque
    {
      const c = document.createElement('canvas'); c.width = 1200; c.height = 540;
      const g = c.getContext('2d'); g.drawImage(img['room/wall.svg'], 0, 0);
      const A = (x, y) => g.getImageData(x, y, 1, 1).data[3];
      for (const [x0, x1] of GEO.openings) {
        // sample the opening away from the mullions (thirds and middle row)
        const pts = [];
        for (const fx of [0.12, 0.5, 0.86]) for (const fy of [0.15, 0.8]) pts.push([Math.round(x0 + (x1 - x0) * fx) - (x1 === 1200 && fx > 0.8 ? 4 : 0), Math.round(GEO.winY[0] + (GEO.winY[1] - GEO.winY[0]) * fy)]);
        const alphas = pts.map(([x, y]) => A(Math.min(1199, x), y));
        check(`opening ${x0}-${x1} transparent`, alphas.every(a => a === 0), alphas);
        // distance from each housing centre to the window frame rect (also its copies one tile left/right);
        // the housing's outer steel ring is r 67, so the frame must stay farther than that
        for (const [fx, fy] of GEO.fans) {
          let best = Infinity;
          for (const shift of [0, 1200, -1200]) {
            const rx0 = x0 - 16 + shift, rx1 = x1 + 16 + shift, ry0 = GEO.winY[0] - 16, ry1 = GEO.winY[1] + 4;
            const dx = Math.max(rx0 - fx, 0, fx - rx1), dy = Math.max(ry0 - fy, 0, fy - ry1);
            best = Math.min(best, Math.hypot(dx, dy));
          }
          check(`fan ${fx} housing clear of window ${x0}-${x1}`, best > 67 + 4, { gapToFrame: +best.toFixed(1) });
        }
      }
      for (const [fx, fy] of GEO.fans) {
        const p = g.getImageData(fx, fy, 1, 1).data;
        check(`fan housing ${fx} opaque + dark`, p[3] === 255 && p[0] + p[1] + p[2] < 200, Array.from(p));
      }
      for (const [lx, ly] of GEO.lamps) {
        const p = g.getImageData(lx + 3, ly + 3, 1, 1).data;
        check(`lamp ${lx} grey (off)`, p[3] === 255 && Math.abs(p[0] - p[2]) < 30 && p[0] > 140, Array.from(p));
      }
      // rail stripes present at y 40
      const rail = g.getImageData(0, 40, 1200, 1).data; let yel = 0;
      for (let i = 0; i < rail.length; i += 4) if (rail[i] > 200 && rail[i + 1] > 170 && rail[i + 2] < 120) yel++;
      check('rail yellow stripes', yel > 300 && yel < 900, { yellowPx: yel });
      // no orange in the wall play band (hue 15-40°, saturated)
      const band = g.getImageData(0, 110, 1200, 330).data; let orange = 0;
      for (let i = 0; i < band.length; i += 16) {
        const r = band[i], gg = band[i + 1], b = band[i + 2]; if (band[i + 3] < 200) continue;
        if (r > 180 && gg > 70 && gg < 170 && b < 90 && r - gg > 60) orange++;
      }
      check('no orange in the wall band', orange === 0, { orange });
      for (const z of ZONES) {
        const o = document.createElement('canvas'); o.width = 960; o.height = 540; const og = o.getContext('2d');
        og.drawImage(img[`levels/${z}/outside.svg`], 0, 0); const d = og.getImageData(0, 0, 960, 540).data; let tr = 0;
        for (let i = 3; i < d.length; i += 4) if (d[i] < 255) tr++;
        check(`outside ${z} opaque`, tr === 0, { transparentPx: tr });
      }
    }

    // ---- 3. composed scenes per zone, with offset parallax layers
    const W = 960, H = 540;
    const mod = (a, n) => ((a % n) + n) % n;
    function tile(g, im, w, h, off, y) { for (let x = -Math.round(mod(off, w)); x < W; x += w) g.drawImage(im, x, y, w, h); }
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const scrolls = [1700, 2950];
    for (const zone of ZONES) for (const scroll of scrolls) {
      seed = 7;
      const zi = ZONES.indexOf(zone);
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d');
      tile(g, img[`levels/${zone}/outside.svg`], 960, 540, scroll * 0.08, 0);
      const op = zone === 'paint' ? 'raindrop' : zone === 'dock' ? 'snowflake' : zone === 'garden' ? 'outside_acorn' : null;
      if (op) for (let i = 0; i < 80; i++) {
        const s = zone === 'dock' ? 8 + rnd() * 14 : zone === 'paint' ? 18 + rnd() * 12 : 12 + rnd() * 8;
        g.globalAlpha = 0.5 + rnd() * 0.5;
        g.drawImage(img[`particles/${op}.svg`], rnd() * W, rnd() * H, zone === 'paint' ? s / 3 : s, s);
      }
      g.globalAlpha = 1;
      const wallOff = Math.round(scroll * 0.35);
      tile(g, img['room/wall.svg'], 1200, 540, wallOff, 0);
      for (let base = -mod(wallOff, 1200) - 1200; base < W + 1200; base += 1200) {
        // fans in each housing (renderer draws 108x108, rotated)
        GEO.fans.forEach(([fx, fy], i) => {
          const x = base + fx; if (x < -80 || x > W + 80) return;
          g.save(); g.translate(x, fy); g.rotate(scroll * 0.01 + i); g.drawImage(img['room/fan.svg'], -54, -54, 108, 108); g.restore();
          // lamps: amber in garden (warning preview), glow in paint, off elsewhere
          const [lx, ly] = GEO.lamps[i];
          if (zone === 'garden' || zone === 'paint') {
            g.fillStyle = zone === 'garden' ? 'rgba(255,190,60,0.95)' : 'rgba(120,240,200,0.95)';
            g.beginPath(); g.arc(base + lx, ly, 9, 0, 7); g.fill();
          }
        });
        if (zone === 'dock') for (const [x0, x1] of GEO.openings) {
          for (const [cx, cy, sx, sy, k] of [[x0, 120, 1, 1, 1], [x1, 120, -1, 1, 1], [x0, 350, 1, -1, 0.8], [x1, 350, -1, -1, 0.8]]) {
            g.save(); g.globalAlpha = 0.9; g.translate(base + cx, cy); g.scale(sx, sy); g.drawImage(img['room/frost.svg'], 0, 0, 190 * k, 140 * k); g.restore();
          }
        }
        GEO.curtains.forEach((px, i) => {
          const x = base + px; if (x < -140 || x > W + 140) return;
          const right = i % 2 === 1;
          g.save(); g.translate(x, GEO.curtainY); g.rotate(Math.sin(i + scroll) * 0.03 + (zone === 'garden' ? (right ? -0.06 : 0.06) : 0));
          if (right) g.scale(-1, 1);
          g.drawImage(img['room/curtain.svg'], -60 + 34, 0, 120, 300); g.restore();
        });
      }
      if (zone === 'hall') for (let i = 0; i < 26; i++) g.drawImage(img['particles/dust.svg'], 300 + rnd() * 500, 100 + rnd() * 300, 10, 10);
      if (zone === 'garden') for (let i = 0; i < 6; i++) g.drawImage(img['particles/wind.svg'], rnd() * W, 120 + rnd() * 300, 120, 16);
      for (let i = 0; i < 5; i++) { g.globalAlpha = 0.9 - i * 0.15; g.drawImage(img['particles/steam.svg'], 760 - i * 4, 380 - i * 50, 50 + i * 12, 50 + i * 12); }
      g.globalAlpha = 1;
      // placeholders: teal claw from the rail, wooden crate on the belt, orange fox, brown acorns
      g.strokeStyle = '#93a2ad'; g.lineWidth = 4; g.beginPath(); g.moveTo(520, 40); g.lineTo(520, 130); g.stroke();
      g.fillStyle = '#4fa3a0'; g.strokeStyle = '#2f6f6c'; g.lineWidth = 4; g.beginPath(); g.arc(520, 170, 40, 0, 7); g.fill(); g.stroke();
      g.fillStyle = '#c9925a'; g.strokeStyle = '#8a5a30'; g.fillRect(620, 380, 150, 90); g.strokeRect(620, 380, 150, 90);
      g.fillStyle = '#f08a3c'; g.strokeStyle = '#b5581c';
      g.beginPath(); g.arc(260, 260, 30, 0, 7); g.fill(); g.stroke();
      g.fillStyle = '#fbf1d8'; g.beginPath(); g.arc(272, 270, 13, 0, 7); g.fill();
      g.fillStyle = '#d9b05a'; g.fillRect(242, 216, 36, 10);
      for (const [x, y] of [[360, 230], [400, 250], [440, 270]]) {
        g.fillStyle = 'rgba(255,245,210,0.5)'; g.beginPath(); g.arc(x, y, 22, 0, 7); g.fill();
        g.fillStyle = '#a8703c'; g.beginPath(); g.ellipse(x, y + 4, 13, 15, 0, 0, 7); g.fill();
        g.fillStyle = '#6b4526'; g.beginPath(); g.ellipse(x, y - 8, 15, 8, 0, 0, 7); g.fill();
      }
      g.drawImage(img['particles/sparkle.svg'], 400, 200, 32, 32);
      g.drawImage(img['particles/bit.svg'], 300, 300, 16, 16);
      tile(g, img['room/counter.svg'], 600, 70, scroll, 470);
      if (zone === 'dock') {
        const d = document.createElement('canvas'); d.width = W; d.height = H; const dg = d.getContext('2d');
        dg.fillStyle = 'rgba(8,10,30,0.55)'; dg.fillRect(0, 0, W, H);
        dg.globalCompositeOperation = 'destination-out';
        const rg = dg.createRadialGradient(330, 260, 20, 330, 260, 150); rg.addColorStop(0, 'rgba(0,0,0,1)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
        dg.fillStyle = rg; dg.fillRect(0, 0, W, H);
        g.drawImage(d, 0, 0);
      }
      const p = palette[zone];
      g.globalCompositeOperation = 'multiply'; g.globalAlpha = p.tintAlpha; g.fillStyle = p.tint; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      g.fillStyle = p.banner; g.fillRect(380, 8, 200, 22);
      out[`scene_${zone}_${scroll}.png`] = c.toDataURL();
    }
    // ---- 4. full outside views + standalone asset sheet
    for (const z of ZONES) {
      const c = document.createElement('canvas'); c.width = 960; c.height = 540;
      c.getContext('2d').drawImage(img[`levels/${z}/outside.svg`], 0, 0); out[`outside_${z}.png`] = c.toDataURL();
    }
    const sheet = document.createElement('canvas'); sheet.width = 960; sheet.height = 420;
    const sg = sheet.getContext('2d');
    for (let y = 0; y < 420; y += 20) for (let x = 0; x < 960; x += 20) { sg.fillStyle = ((x + y) / 20) % 2 ? '#556' : '#778'; sg.fillRect(x, y, 20, 20); }
    sg.drawImage(img['room/curtain.svg'], 10, 20, 120, 300);
    sg.drawImage(img['room/frost.svg'], 150, 20, 300, 220);
    sg.fillStyle = '#2c3a41'; sg.beginPath(); sg.arc(560, 120, 54, 0, 7); sg.fill();
    sg.drawImage(img['room/fan.svg'], 500, 60, 120, 120);
    sg.drawImage(img['room/fan.svg'], 640, 60, 240, 240);
    let x = 20;
    for (const p of PARTS) {
      const im = img[`particles/${p}.svg`]; const w = im.naturalWidth || 32, h = im.naturalHeight || 32;
      const s = p === 'wind' ? 1.5 : p === 'steam' ? 1.2 : 3;
      sg.drawImage(im, x, 340, w * s, h * s); x += w * s + 16;
    }
    out['sheet.png'] = sheet.toDataURL();
    return { out, report };
  }, { files, palette, ZONES, GEO, PARTS });
  for (const [name, url] of Object.entries(result.out)) fs.writeFileSync(path.join(OUT, name), Buffer.from(url.split(',')[1], 'base64'));
  const bad = result.report.checks.filter(c => !c.ok);
  for (const c of result.report.checks) console.log((c.ok ? 'ok   ' : 'FAIL ') + c.name + ' ' + JSON.stringify(c.info));
  console.log(bad.length ? bad.length + ' check(s) failed' : 'all checks passed');
  await browser.close();
  process.exitCode = bad.length ? 1 : 0;
})();
