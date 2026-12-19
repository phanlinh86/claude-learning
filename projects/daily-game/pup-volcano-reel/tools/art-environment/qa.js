// QA sheets for Gizmo's Apple Splash environment art: node tools/art-environment/qa.js
// Writes into docs/art/:
//  env_seams.png     every tileable layer (sky, far, dock, reef) of every floor drawn twice side by side (copies at
//                    x -480 and +480, so the join sits at x 480), then a 200 px window around the join zoomed 2x.
//                    Red ticks mark the join. Columns = floors, rows = layers.
//  env_scenes.png    each floor composed as the game does at 960x540 (sky 0–200, far 0–200, water from y170 stretched
//                    to W x (H-170), reef bottom = H, dock at y140–220 with a 64 px gap cut at x=480 and dock_gap.svg
//                    centred there). Sky/far/reef/dock are drawn with offsets so the tiles' joins are on screen.
//                    Test circles (red, lime, yellow, gold apples + a violet crab) sit in the play band to check contrast.
//  env_particles.png all particles at 64 / 32 / 16 px on light, aqua, deep and night backgrounds, plus dock_gap.svg.
// Prints numeric checks: seam column diffs, calm column height, dock alpha above y4, sky opacity.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '../..');
const A = path.join(ROOT, 'game/assets/default');
const OUT = path.join(ROOT, 'docs/art');
const LV = ['cellar', 'lobby', 'library', 'rooftop'];
const NAMES = { cellar: 'Lagoon Dock', lobby: 'Banana Loft', library: 'Hot-Spring Terrace', rooftop: 'Starry Lookout' };
const PARTS = ['bubble_s', 'mote', 'plankton', 'kelp_bit', 'lamp', 'ray', 'ring', 'sparkle', 'drop', 'star', 'puff', 'heart', 'leaf'];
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
  const res = await page.evaluate(async ({ imgs, LV, NAMES, PARTS }) => {
    const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('load ' + src.slice(0, 40))); i.src = src; });
    const I = {}; for (const k in imgs) I[k] = await load(imgs[k]);
    const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    const out = {}, checks = [];
    const label = (g, s, x, y) => { g.font = 'bold 16px sans-serif'; g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.7)'; g.strokeText(s, x, y); g.fillStyle = '#fff'; g.fillText(s, x, y); };

    // ---------- (2) scenes: 2x2 grid of 960x540 ----------
    const VW = 960, VH = 540, holeX = 480, SURF = 150, WT = 190, FLOOR = VH - 34;
    const S = cv(1920, 1080), g = S.getContext('2d');
    LV.forEach((L, i) => {
      const ox = (i % 2) * 960, oy = Math.floor(i / 2) * 540;
      g.save(); g.translate(ox, oy); g.beginPath(); g.rect(0, 0, VW, VH); g.clip();
      const tile = (im, y, h, off) => { for (let x = -off; x < VW; x += 960) g.drawImage(im, x, y, 960, h); };
      tile(I[L + '_sky'], 0, 200, 331); tile(I[L + '_far'], 0, 200, 662);   // offsets put the joins at x 629 / 298
      g.drawImage(I[L + '_water'], 0, 170, VW, VH - 170);
      tile(I[L + '_reef'], VH - 320, 320, 0);                               // reef calm centre (svg 480) under the gap
      // test apples (in bubbles) + crab in the play band
      const y0 = WT + 14, y3 = FLOOR - 22, band = t => y0 + (y3 - y0) * t;
      const apple = (x, y, c) => { g.beginPath(); g.arc(x, y, 31, 0, 7); g.fillStyle = 'rgba(230,250,255,.14)'; g.fill(); g.lineWidth = 2; g.strokeStyle = 'rgba(230,250,255,.75)'; g.stroke();
        g.beginPath(); g.arc(x, y, 18, 0, 7); g.fillStyle = c; g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(60,30,30,.6)'; g.stroke();
        g.beginPath(); g.arc(x - 6, y - 6, 4, 0, 7); g.fillStyle = '#fff6e0'; g.fill(); };
      apple(holeX - 120, band(0.12), '#e8342e'); apple(holeX + 110, band(0.5), '#8be22c'); apple(holeX - 60, band(0.88), '#ffd928'); apple(holeX + 60, band(0.2), '#f2b322');
      g.beginPath(); g.ellipse(holeX + 120, band(0.82), 30, 22, 0, 0, 7); g.fillStyle = '#9b6be0'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#4e2f86'; g.stroke();
      // line from the rod tip
      g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(holeX - 4, 70); g.lineTo(holeX - 4, band(0.45)); g.stroke();
      // dock with a 64 px gap at holeX (offset 113 so a tile join is visible), then the gap ends
      const d = cv(VW, 80), dg = d.getContext('2d'); for (let x = -113; x < VW; x += 960) dg.drawImage(I[L + '_dock'], x, 0, 960, 80); dg.clearRect(holeX - 32, 0, 64, 80);
      g.drawImage(d, 0, 140); g.drawImage(I.gap, holeX - 48, 140, 96, 80);
      // Gizmo placeholder on the balcony
      g.fillStyle = 'rgba(240,244,250,.9)'; g.beginPath(); g.ellipse(holeX - 80, SURF - 34, 34, 34, 0, 0, 7); g.fill(); g.strokeStyle = '#7a8aa8'; g.lineWidth = 3; g.stroke();
      g.strokeStyle = '#8a5a34'; g.lineWidth = 3; g.beginPath(); g.moveTo(holeX - 54, SURF - 40); g.lineTo(holeX - 4, 70); g.stroke();
      g.setLineDash([5, 5]); g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 1; g.strokeRect(holeX - 160 + 0.5, WT + 0.5, 320, FLOOR - WT);
      for (const y of [SURF, WT, FLOOR]) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(20, y + 0.5); g.stroke(); }
      g.setLineDash([]); g.fillStyle = 'rgba(255,40,40,.9)'; for (const x of [629, 298]) g.fillRect(x - 1, 0, 2, 6); g.fillRect(847 - 1, 140, 2, 6);
      label(g, L + ' — ' + NAMES[L], 10, VH - 10);
      g.restore();
    });
    out.scenes = S.toDataURL();

    // ---------- (1) seams ----------
    const rows = [['sky', 200], ['far', 200], ['dock', 80], ['reef', 320]];
    const ZW = 200, Z = 2, colW = ZW * Z + 20;
    const M = cv(colW * LV.length, rows.reduce((s, [, h]) => s + h * Z + 30, 0) + 10), m = M.getContext('2d');
    m.fillStyle = '#333'; m.fillRect(0, 0, M.width, M.height);
    LV.forEach((L, ci) => {
      let y = 30;
      rows.forEach(([n, h]) => {
        const im = I[L + '_' + n];
        const c = cv(960, h), cg = c.getContext('2d');
        if (n !== 'sky') { cg.fillStyle = n === 'reef' ? '#2d6f98' : '#5a6a7a'; cg.fillRect(0, 0, 960, h); }
        cg.drawImage(im, -480, 0, 960, h); cg.drawImage(im, 480, 0, 960, h);
        m.imageSmoothingEnabled = false;
        m.drawImage(c, 480 - ZW / 2, 0, ZW, h, ci * colW + 10, y, ZW * Z, h * Z);
        m.fillStyle = 'rgba(255,40,40,.95)'; m.fillRect(ci * colW + 10 + ZW * Z / 2 - 1, y - 8, 2, 8);
        label(m, `${L}/${n}`, ci * colW + 12, y - 10);
        // numeric: the tile's first column vs its last (as neighbours they must match like any two adjacent columns)
        const t = cv(960, h), tg = t.getContext('2d'); tg.drawImage(im, 0, 0, 960, h);
        const a = tg.getImageData(0, 0, 1, h).data, b = tg.getImageData(959, 0, 1, h).data, b2 = tg.getImageData(958, 0, 1, h).data, a2 = tg.getImageData(1, 0, 1, h).data;
        let seam = 0, nb = 0; for (let k = 0; k < a.length; k++) { seam += Math.abs(a[k] - b[k]); nb += (Math.abs(b[k] - b2[k]) + Math.abs(a[k] - a2[k])) / 2; }
        checks.push(`${L}/${n}: seam diff ${(seam / h).toFixed(1)} vs neighbour ${(nb / h).toFixed(1)}`);
        if (n === 'sky') { const dd = tg.getImageData(0, 0, 960, h).data; let mn = 255; for (let p = 3; p < dd.length; p += 4) mn = Math.min(mn, dd[p]); checks.push(`${L}/sky min alpha ${mn}`); }
        if (n === 'reef') { const dd = tg.getImageData(320, 0, 320, h).data; let top = h; for (let p = 3; p < dd.length; p += 4) if (dd[p] > 40) { top = Math.floor((p >> 2) / 320); break; } checks.push(`${L}/reef calm column top y=${top} (bed 286, max height ${286 - top})`); }
        if (n === 'dock') { const dd = tg.getImageData(0, 0, 960, 4).data; let mx = 0; for (let p = 3; p < dd.length; p += 4) mx = Math.max(mx, dd[p]); checks.push(`${L}/dock max alpha above y4: ${mx}`); }
        y += h * Z + 30;
      });
    });
    out.seams = M.toDataURL();
    // water opacity
    for (const L of LV) { const t = cv(960, 400), tg = t.getContext('2d'); tg.drawImage(I[L + '_water'], 0, 0); const dd = tg.getImageData(0, 0, 960, 400).data; let mn = 255; for (let p = 3; p < dd.length; p += 4) mn = Math.min(mn, dd[p]); checks.push(`${L}/water min alpha ${mn}`); }

    // ---------- (3) particles ----------
    const cell = 84, BG = ['#f4fbff', '#7fe0e6', '#1f6f9a', '#0f1f4d'];
    const P = cv(PARTS.length * cell + 20, BG.length * 110 + 130), pg = P.getContext('2d');
    BG.forEach((bg, k) => { pg.fillStyle = bg; pg.fillRect(0, k * 110, P.width, 110); });
    PARTS.forEach((p, i) => BG.forEach((bg, k) => {
      const x = i * cell + 10, y = k * 110;
      pg.drawImage(I['p_' + p], x, y + 8, 64, 64); pg.drawImage(I['p_' + p], x + 4, y + 76, 32, 32); pg.drawImage(I['p_' + p], x + 44, y + 84, 16, 16);
      if (k === 0) { pg.font = '11px sans-serif'; pg.fillStyle = '#333'; pg.fillText(p, x, y + 10); }
    }));
    pg.fillStyle = '#888'; pg.fillRect(0, BG.length * 110, P.width, 130);
    for (const [k, bg] of [[0, '#7fe0e6'], [1, '#f4fbff'], [2, '#0f1f4d']]) { pg.fillStyle = bg; pg.fillRect(10 + k * 210, BG.length * 110 + 5, 192, 120); pg.drawImage(I.gap, 10 + k * 210, BG.length * 110 + 5, 192, 160 * 0.75); }
    out.parts = P.toDataURL();
    return { out, checks };
  }, { imgs, LV, NAMES, PARTS });
  const save = (n, d) => fs.writeFileSync(path.join(OUT, n), Buffer.from(d.split(',')[1], 'base64'));
  save('env_scenes.png', res.out.scenes); save('env_seams.png', res.out.seams); save('env_particles.png', res.out.parts);
  console.log(res.checks.join('\n'));
  console.log('wrote env_scenes.png, env_seams.png, env_particles.png to', OUT);
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
