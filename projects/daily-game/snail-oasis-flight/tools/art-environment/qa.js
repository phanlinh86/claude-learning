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
  openings: [[300, 600], [900, 1200]], winY: [120, 390], trunks: [150, 750],
  curtains: [288, 612, 888, 1212], curtainY: 98,
  fans: [[150, 300], [750, 300]], fanR: 54, lamps: [[150, 228], [750, 228]], lampR: 10
};

const files = {};
function load(rel) { files[rel] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, rel)).toString('base64'); }
const ZONES = ['dune', 'mesa', 'ring', 'night'];
ZONES.forEach(z => load(`levels/${z}/outside.svg`));
['room/wall.svg', 'room/counter.svg', 'room/curtain.svg', 'room/frost.svg', 'room/fan.svg'].forEach(load);
const PARTS = ['dust', 'raindrop', 'snowflake', 'steam', 'wind', 'sparkle', 'bit', 'outside_leaf', 'seed'];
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
      }
      for (const [fx, fy] of GEO.fans) {
        const al = []; for (let a = 0; a < 6.28; a += 0.5) al.push(A(Math.round(fx + Math.cos(a) * 60), Math.round(fy + Math.sin(a) * 60)));
        check(`hollow ${fx} rim opaque (inside the trunk)`, al.every(v => v === 255), al);
      }
      for (const [fx, fy] of GEO.fans) {
        const p = g.getImageData(fx, fy, 1, 1).data;
        check(`fan housing ${fx} opaque + dark`, p[3] === 255 && p[0] + p[1] + p[2] < 200, Array.from(p));
      }
      for (const [lx, ly] of GEO.lamps) {
        const p = g.getImageData(lx + 3, ly + 3, 1, 1).data;
        check(`lamp ${lx} grey (off)`, p[3] === 255 && Math.abs(p[0] - p[2]) < 30 && p[0] > 140, Array.from(p));
      }
      // the mossy branch (rail) is opaque across the whole tile at y 36-44
      let holes = 0; for (const y of [36, 40, 44]) { const r = g.getImageData(0, y, 1200, 1).data; for (let i = 3; i < r.length; i += 4) if (r[i] < 255) holes++; }
      check('rail branch opaque full width', holes === 0, { holes });
      // Nutmeg's colours must not appear in the play band (y 110-440): teal/turquoise (hue 155-195) or purple/lavender (245-320)
      const hsv = (r, gg, b) => { const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), d = mx - mn; let h = 0;
        if (d) h = mx === r ? ((gg - b) / d) % 6 : mx === gg ? (b - r) / d + 2 : (r - gg) / d + 4; h = (h * 60 + 360) % 360;
        return [h, mx ? d / mx : 0, mx / 255]; };
      const nutmegPx = (d) => { let teal = 0, purple = 0, n = 0;
        for (let i = 0; i < d.length; i += 8) { if (d[i + 3] < 200) continue; n++; const [h, s, v] = hsv(d[i], d[i + 1], d[i + 2]);
          if (s > 0.22 && v > 0.3 && h >= 155 && h <= 195) teal++; if (s > 0.18 && v > 0.25 && h >= 245 && h <= 320) purple++; }
        return { teal, purple, n }; };
      { const r = nutmegPx(g.getImageData(0, 110, 1200, 330).data); check('no teal/purple in the wall band', r.teal + r.purple < 20, r); }
      for (const z of ZONES) {
        const o = document.createElement('canvas'); o.width = 960; o.height = 540; const og = o.getContext('2d');
        og.drawImage(img[`levels/${z}/outside.svg`], 0, 0); const r = nutmegPx(og.getImageData(0, 110, 960, 330).data);
        check(`no teal/purple in the ${z} outside band`, r.teal + r.purple < 50, r);
      }
      for (const z of ZONES) {
        const o = document.createElement('canvas'); o.width = 960; o.height = 540; const og = o.getContext('2d');
        og.drawImage(img[`levels/${z}/outside.svg`], 0, 0); const d = og.getImageData(0, 0, 960, 540).data; let tr = 0;
        for (let i = 3; i < d.length; i += 4) if (d[i] < 255) tr++;
        check(`outside ${z} opaque`, tr === 0, { transparentPx: tr });
      }
    }

    // ---- 3. composed scenes per zone, with offset parallax layers; 960x540 and a wide 2.2:1 strip (1188x540,
    //         stage centred, letterbox filled by the tileable layers like the renderer does)
    const H = 540;
    const mod = (a, n) => ((a % n) + n) % n;
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const scrolls = [1700, 2950];
    for (const VW of [960, 1188]) for (const zone of ZONES) for (const scroll of (VW === 960 ? scrolls : [1700])) {
      seed = 7;
      const ox = (VW - 960) / 2;
      const c = document.createElement('canvas'); c.width = VW; c.height = H;
      const g = c.getContext('2d');
      g.translate(ox, 0);
      const tile = (im, w, h, off, y) => { let x = -Math.round(mod(off, w)); while (x > -ox) x -= w; for (; x < 960 + ox; x += w) g.drawImage(im, x, y, w, h); };
      tile(img[`levels/${zone}/outside.svg`], 960, 540, scroll * 0.08, 0);
      const op = zone === 'mesa' ? 'dust' : zone === 'night' ? 'snowflake' : zone === 'dune' ? 'outside_leaf' : 'seed';
      if (op) for (let i = 0; i < (zone === 'night' ? 80 : 26); i++) {
        const s = zone === 'night' ? 6 + rnd() * 12 : zone === 'mesa' ? 6 + rnd() * 5 : 12 + rnd() * 8;
        g.globalAlpha = 0.5 + rnd() * 0.5;
        g.drawImage(img[`particles/${op}.svg`], -ox + rnd() * VW, rnd() * H, s, s);
      }
      if (zone === 'ring') for (let i = 0; i < 14; i++) { const s = 16 + rnd() * 10; g.drawImage(img['particles/seed.svg'], -ox + rnd() * VW, 80 + rnd() * 360, s, s); }
      g.globalAlpha = 1;
      const wallOff = Math.round(scroll * 0.35);
      tile(img['room/wall.svg'], 1200, 540, wallOff, 0);
      let start = -mod(wallOff, 1200); while (start > -ox) start -= 1200;
      for (let base = start; base < 960 + ox; base += 1200) {
        GEO.fans.forEach(([fx, fy], i) => {
          const x = base + fx;
          g.save(); g.translate(x, fy); g.rotate(scroll * 0.01 + i); g.drawImage(img['room/fan.svg'], -54, -54, 108, 108); g.restore();
          const [lx, ly] = GEO.lamps[i];
          if (zone === 'ring' || zone === 'mesa') {   // ring: warn (amber), mesa: gust (cyan) preview
            const col = zone === 'ring' ? '255,176,0' : '0,170,200';
            const gr = g.createRadialGradient(base + lx, ly, 0, base + lx, ly, 36);
            gr.addColorStop(0, `rgba(${col},.95)`); gr.addColorStop(0.35, `rgba(${col},.6)`); gr.addColorStop(1, `rgba(${col},0)`);
            g.fillStyle = gr; g.beginPath(); g.arc(base + lx, ly, 36, 0, 7); g.fill();
            g.fillStyle = `rgb(${col})`; g.beginPath(); g.arc(base + lx, ly, 9, 0, 7); g.fill();
          }
        });
        if (zone === 'night') for (const [x0, x1] of GEO.openings) {
          for (const [cx, cy, sx, sy, k] of [[x0, 120, 1, 1, 1], [x1, 120, -1, 1, 1], [x0, 350, 1, -1, 0.8], [x1, 350, -1, -1, 0.8]]) {
            g.save(); g.globalAlpha = 0.9; g.translate(base + cx, cy); g.scale(sx, sy); g.drawImage(img['room/frost.svg'], 0, 0, 190 * k, 140 * k); g.restore();
          }
        }
        GEO.curtains.forEach((px, i) => {
          g.save(); g.translate(base + px, GEO.curtainY); g.rotate(Math.sin(i + scroll) * 0.04 + (zone === 'ring' ? 0.12 : 0));
          g.drawImage(img['room/curtain.svg'], -60, 0, 120, 300); g.restore();
        });
      }
      if (zone === 'dune') for (let i = 0; i < 26; i++) g.drawImage(img['particles/dust.svg'], 300 + rnd() * 500, 100 + rnd() * 300, 8, 8);
      for (let i = 0; i < 4; i++) g.drawImage(img['particles/wind.svg'], rnd() * 960, 120 + rnd() * 300, 110, 15);
      for (let i = 0; i < 5; i++) { g.globalAlpha = 0.9 - i * 0.15; g.drawImage(img['particles/steam.svg'], 760 - i * 4, 300 - i * 50, 50 + i * 12, 50 + i * 12); }
      g.globalAlpha = 1;
      // placeholders in the real character colours: brass lantern on its rope, sandstone stack, Nutmeg (mint-teal body
      // + lavender shell), leaves with their cream halo
      g.lineCap = 'round';
      g.strokeStyle = '#8a6a3a'; g.lineWidth = 6; g.beginPath(); g.moveTo(520, 40); g.lineTo(520, 130); g.stroke();
      g.fillStyle = '#e0aa3e'; g.strokeStyle = '#8e6420'; g.lineWidth = 4; g.beginPath(); g.arc(520, 170, 40, 0, 7); g.fill(); g.stroke();
      g.fillStyle = '#d9b07a'; g.strokeStyle = '#8a6440'; g.fillRect(620, 380, 150, 90); g.strokeRect(620, 380, 150, 90);
      g.fillStyle = '#5fd3c0'; g.strokeStyle = '#2f8f80';
      g.beginPath(); g.ellipse(262, 280, 40, 18, 0, 0, 7); g.fill(); g.stroke();
      g.fillStyle = '#9a7ce0'; g.strokeStyle = '#5f45a0';
      g.beginPath(); g.arc(254, 258, 28, 0, 7); g.fill(); g.stroke();
      g.fillStyle = '#c3b0f0'; g.beginPath(); g.arc(250, 254, 11, 0, 7); g.fill();
      g.fillStyle = '#5fd3c0'; g.strokeStyle = '#2f8f80'; g.beginPath(); g.arc(296, 246, 9, 0, 7); g.fill(); g.stroke();
      const leafc = [['#7ccf3a', '#3f7a1c'], ['#b8cf3a', '#6f7f1c'], ['#5fb84a', '#2f6e24']];
      [[360, 230], [400, 250], [440, 270]].forEach(([x, y], i) => {
        g.fillStyle = 'rgba(255,250,230,0.55)'; g.beginPath(); g.arc(x, y, 22, 0, 7); g.fill();
        g.fillStyle = leafc[i][0]; g.strokeStyle = leafc[i][1]; g.lineWidth = 3;
        g.beginPath(); g.moveTo(x, y - 15); g.lineTo(x + 13, y - 3); g.lineTo(x, y + 15); g.lineTo(x - 13, y - 3); g.closePath(); g.fill(); g.stroke();
      });
      g.drawImage(img['particles/sparkle.svg'], 400, 200, 32, 32);
      g.drawImage(img['particles/bit.svg'], 300, 300, 16, 16);
      tile(img['room/counter.svg'], 600, 70, scroll, 470);
      g.setTransform(1, 0, 0, 1, 0, 0);
      if (zone === 'night') {   // the renderer's night: dark overlay with a headlamp hole around Nutmeg
        const d = document.createElement('canvas'); d.width = VW; d.height = H; const dg = d.getContext('2d');
        dg.fillStyle = 'rgba(8,10,30,0.45)'; dg.fillRect(0, 0, VW, H);
        dg.globalCompositeOperation = 'destination-out';
        const rg = dg.createRadialGradient(ox + 330, 260, 20, ox + 330, 260, 170); rg.addColorStop(0, 'rgba(0,0,0,1)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
        dg.fillStyle = rg; dg.fillRect(0, 0, VW, H);
        g.drawImage(d, 0, 0);
      }
      const p = palette[zone];   // render.js _tint(): plain alpha fill
      g.globalAlpha = p.tintAlpha; g.fillStyle = p.tint; g.fillRect(0, 0, VW, H); g.globalAlpha = 1;
      g.fillStyle = p.banner; g.fillRect(ox + 380, 8, 200, 22);
      out[VW === 960 ? `scene_${zone}_${scroll}.png` : `strip_${zone}.png`] = c.toDataURL();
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
    sg.fillStyle = '#2a2433'; sg.beginPath(); sg.arc(560, 120, 54, 0, 7); sg.fill();
    sg.drawImage(img['room/fan.svg'], 500, 60, 120, 120);
    sg.drawImage(img['room/fan.svg'], 640, 60, 240, 240);
    let x = 20;
    for (const p of PARTS) {
      const im = img[`particles/${p}.svg`]; const w = im.naturalWidth || 32, h = im.naturalHeight || 32;
      const s = p === 'wind' ? 1.5 : p === 'steam' ? 1.2 : 2.6;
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
