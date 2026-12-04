// Lumi's Ice Band — contact sheets for IB.DrumArt (game/js/drum_art.js) → docs/art/drum_*.png
// Usage: node tools/drum_sheet.js [name ...]
//   drum_all_<mood>.png   every kind × colour / shape / animal / n / glyph at in-game size (112) standing on an ice floe in a
//                          sea band, on the mood sky (sunny / breezy / rain / rainbow); dashed box = bodyBox, red dot = body centre (cy)
//   drum_<group>_3x.png   drums, shapes, big, dots, animals, glyphs at 3× (336): at rest and struck (ring .7 + skin ripple)
//   drum_states.png       ring 0/.4/.7/1, dull, skin ripple phases, sq .8 / 1.15, glow, dim, count, sing, pop — sunny + rain
//   drum_scene.png        garland (0 / 2 / 3 / 5 lit) + cushions + drums + cymbal + Lumi-sized spot per mood
//   drum_cushions.png     ice floes: dent −.35 / 0 / .5 / 1 (+ a drum riding the dip), rip 1 → 0, pop (sink / rise), wind, tilt
//   drum_misc.png         number cards n = 1..5 with lit 0..n, cymbal tilt / ring, notes, twinkle stars, ghost hand, Talk icons
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs/art');
const ART = fs.readFileSync(path.join(ROOT, 'game/js/drum_art.js'), 'utf8');

function pageSheet({ name }) {
  const A = window.IB.DrumArt;
  const COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
  const ITEM = 112;
  const MOODS = {
    sunny: { top: '#8FD3F5', bot: '#E6F7FF', ink: '#24425A', night: 0, wind: 0.15 },
    breezy: { top: '#A9C9E6', bot: '#EAF2FA', ink: '#2E4660', night: 0, wind: 0.9 },
    rain: { top: '#8C9DB4', bot: '#C9D4E2', ink: '#26354A', night: 0, wind: 0.4 },
    rainbow: { top: '#9FD8F2', bot: '#F1FAFF', ink: '#24425A', night: 0, wind: 0.15 }
  };
  const MS = ['sunny', 'breezy', 'rain', 'rainbow'];
  const cv = document.createElement('canvas'), g = cv.getContext('2d');
  function size(w, h, bg) { cv.width = w; cv.height = h; g.fillStyle = bg || '#F4EFE6'; g.fillRect(0, 0, w, h); }
  function sky(x, y, w, h, m) { const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, m.top); gr.addColorStop(1, m.bot); g.fillStyle = gr; g.fillRect(x, y, w, h); }
  function sea(x, y, w, h) {
    const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#6FB7DC'); gr.addColorStop(1, '#3E86B8'); g.fillStyle = gr; g.fillRect(x, y, w, h);
    g.save(); g.strokeStyle = 'rgba(255,255,255,0.28)'; g.lineWidth = 2; g.lineCap = 'round';
    for (let yy = y + 10; yy < y + h; yy += 16) for (let xx = x + ((yy * 7) % 40); xx < x + w - 30; xx += 90) { g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx + 26, yy); g.stroke(); }
    g.restore();
  }
  function label(t, x, y, s, col) { g.save(); g.font = '700 ' + (s || 13) + 'px system-ui, sans-serif'; g.fillStyle = col || '#4A4237'; g.textAlign = 'center'; g.fillText(t, x, y); g.restore(); }
  function box(t, x, y, sz) {
    const b = A.bodyBox(t, sz); g.save(); g.strokeStyle = 'rgba(80,120,200,0.45)'; g.setLineDash([4, 4]); g.lineWidth = 1;
    g.strokeRect(x - b.w / 2, y - b.h, b.w, b.h); g.setLineDash([]); g.fillStyle = 'rgba(220,40,40,0.7)'; g.fillRect(x - 2, y + b.cy - 2, 4, 4); g.restore();
  }
  function cushion(x, y, sz, opt) { A.drawCushion(g, x, y, sz * 1.25, opt || {}); }
  function drum(t, x, y, sz, opt) { g.save(); g.translate(x, y); A.drawDrum(g, t, sz, opt || {}); g.restore(); }
  const G = {
    drums: COLORS.map(c => ({ kind: 'drum', color: c })),
    shapes: A.SHAPES.map((s, i) => ({ kind: 'shape', shape: s, color: COLORS[i % 7] })),
    shapes1: A.SHAPES.map(s => ({ kind: 'shape', shape: s, color: 'yellow' })),
    big: [{ kind: 'big' }],
    dots: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => ({ kind: 'dots', n })),
    animals: A.ANIMALS.map(a => ({ kind: 'animal', animal: a })),
    glyphs: ['A', 'B', 'M', 'g', 'Đ', '7', '12', 'W'].map((t, i) => ({ kind: 'glyph', text: t, color: i % 3 === 2 ? undefined : COLORS[i % 7] }))
  };
  const lab = t => t.kind === 'drum' ? t.color + ' drum' : t.kind === 'shape' ? t.shape + ' ' + t.color : t.kind === 'big' ? 'big drum' :
    t.n != null ? t.kind + ' ' + t.n : t.animal || (t.text != null ? '"' + t.text + '" ' + (t.color || '') : t.kind);

  if (/^all_/.test(name)) {
    const m = MOODS[name.slice(4)];
    const rows = ['drums', 'big', 'shapes', 'shapes1', 'dots', 'animals', 'glyphs'];
    const cw = 160, chh = 215, cols = 8;
    const cells = []; rows.forEach(r => { G[r].forEach(t => cells.push(t)); while (cells.length % cols) cells.push(null); });
    size(cw * cols, chh * (cells.length / cols) + 10);
    sky(0, 0, cv.width, cv.height, m);
    for (let r = 0; r < cells.length / cols; r++) sea(0, chh * r + 150 - 14, cv.width, 60);
    cells.forEach((t, i) => {
      if (!t) return;
      const x = cw * (i % cols) + cw / 2, y = chh * Math.floor(i / cols) + 150, sz = t.kind === 'big' ? ITEM * 1.2 : ITEM;
      cushion(x, y, sz, { t: i, wind: m.wind });
      box(t, x, y, sz); drum(t, x, y, sz, { count: -1 });
      label(lab(t), x, y + 60, 12, m.ink);
    });
  } else if (/_3x$/.test(name)) {
    const list = G[name.replace('_3x', '')], S = ITEM * 3, cw = 400, chh = 440, cols = Math.min(4, list.length);
    const n = list.length, rowsN = Math.ceil(n / cols) * 2;
    size(cw * Math.max(2, cols), chh * rowsN);
    const ms = MS;
    (list.length === 1 ? [list[0], list[0]] : list).forEach((t, i) => {
      for (let v = 0; v < 2; v++) {
        const m = MOODS[ms[(i + v * 2) % 4]];
        const cx = cw * (i % Math.max(2, cols)), cy = chh * (Math.floor(i / Math.max(2, cols)) * 2 + v);
        sky(cx, cy, cw, chh, m);
        const x = cx + cw / 2, y = cy + chh - 64;
        drum(t, x, y, S, { night: m.night, ring: v ? 0.7 : 0, skin: v ? 0.8 : 0, skinPh: 1.2, sing: v ? 1 : 0, count: v && t.n ? Math.ceil(t.n / 2) : -1 });
        label(lab(t) + (v ? '  ring .7 skin .8 sing' : ''), x, cy + chh - 18, 14, m.ink);
      }
    });
  } else if (name === 'states') {
    const V = [
      ['ring 0', { kind: 'drum', color: 'red' }, {}],
      ['ring .4', { kind: 'drum', color: 'red' }, { ring: 0.4, skin: 0.4, skinPh: 2 }],
      ['ring .7', { kind: 'drum', color: 'red' }, { ring: 0.7, skin: 0.7, skinPh: 1 }],
      ['ring 1', { kind: 'drum', color: 'red' }, { ring: 1, skin: 1, skinPh: 0.2 }],
      ['dull (wrong)', { kind: 'drum', color: 'blue' }, { ring: 0.7, dull: 1, skin: 0.5, skinPh: 1.5 }],
      ['skin 1 ph 1.6 (bulge)', { kind: 'big' }, { skin: 1, skinPh: 1.6 }],
      ['skin 1 ph 4.7 (dip)', { kind: 'big' }, { skin: 1, skinPh: 4.7 }],
      ['skin .5 ph 3', { kind: 'big' }, { skin: 0.5, skinPh: 3 }],
      ['sq .8 (impact)', { kind: 'drum', color: 'green' }, { sq: 0.8 }],
      ['sq 1.15 (hop)', { kind: 'drum', color: 'green' }, { sq: 1.15 }],
      ['glow .5', { kind: 'shape', shape: 'star', color: 'yellow' }, { glow: 0.5 }],
      ['glow 1', { kind: 'shape', shape: 'heart', color: 'pink' }, { glow: 1 }],
      ['dim 1', { kind: 'drum', color: 'purple' }, { dim: 1 }],
      ['count 3/5', { kind: 'dots', n: 5 }, { count: 3 }],
      ['count 7/9', { kind: 'dots', n: 9 }, { count: 7 }],
      ['sing 1', { kind: 'animal', animal: 'walrus' }, { sing: 1 }],
      ['sing .5 ring', { kind: 'animal', animal: 'owl' }, { sing: 0.5, ring: 0.6 }],
      ['pop .5', { kind: 'drum', color: 'orange' }, { pop: 0.5 }],
      ['pop 1.15', { kind: 'drum', color: 'orange' }, { pop: 1.15 }],
      ['big ring 1', { kind: 'big' }, { ring: 1, skin: 1, skinPh: 0.8, sq: 0.86 }]
    ];
    const cw = 170, chh = 210, cols = 10;
    size(cw * cols, chh * 4);
    ['sunny', 'rain'].forEach((mn, r) => {
      const m = MOODS[mn];
      sky(0, r * chh * 2, cw * cols, chh * 2, m);
      V.forEach((v, i) => {
        const x = cw * (i % cols) + cw / 2, y = (r * 2 + Math.floor(i / cols)) * chh + 160;
        if (i % cols === 0) sea(0, y - 14, cw * cols, 62);
        const sz = v[1].kind === 'big' ? ITEM * 1.2 : ITEM, dn = v[2].sq && v[2].sq < 1 ? 0.8 : 0, w = sz * 1.25;
        cushion(x, y + A.cushionDip(w, dn), sz, { dent: dn, rip: dn ? 0.8 : 0 });
        drum(v[1], x, y + A.cushionDip(w, dn), sz, v[2]);
        label(v[0], x, y + 42, 12, '#FFFFFF');
      });
    });
  } else if (name === 'cushions') {
    size(1400, 900);
    const rowsC = [
      ['dent', [-0.35, 0, 0.5, 1].map(d => ['dent ' + d, { dent: d }, d])],
      ['rip', [1, 0.75, 0.5, 0.25, 0].map(r => ['rip ' + r, { rip: r, dent: r * 0.3 }, 0])],
      ['pop', [0.15, 0.45, 0.75, 1, 1.12].map(p => ['pop ' + p, { pop: p }, 0])],
      ['wind', [[0, 0], [1, 0.3], [1, 1.7], [0.15, 0], [0, 0.03]].map(q => [q[1] === 0.03 ? 'tilt .03' : 'wind ' + q[0] + ' t ' + q[1], q[1] === 0.03 ? { tilt: 0.03 } : { wind: q[0], t: q[1] }, 0])]
    ];
    rowsC.forEach((row, r) => {
      const m = MOODS[MS[r]], oy = r * 225;
      sky(0, oy, 1400, 225, m); sea(0, oy + 120, 1400, 105);
      row[1].forEach((c, i) => {
        const x = 140 + i * 280, w = ITEM * 1.25, dip = A.cushionDip(w, c[2]), y = oy + 140 + dip;
        A.drawCushion(g, x, y, w, Object.assign({ t: 0 }, c[1]));
        if (r === 0 || r === 3 || (r === 1 && i < 2)) drum(r === 1 ? { kind: 'drum', color: 'blue' } : { kind: 'drum', color: COLORS[i] }, x, y, ITEM, { sq: 1 - 0.18 * Math.max(0, c[2]) });
        if (r === 2) drum({ kind: 'animal', animal: A.ANIMALS[i % 6] }, x, y, ITEM, { pop: Math.min(1, c[1].pop) });
        label(c[0] + (c[2] ? ' (dip ' + dip.toFixed(1) + ')' : ''), x, oy + 212, 13, '#FFFFFF');
      });
    });
  } else if (name === 'scene') {
    const ms = MS, lits = [0, 2, 3, 5], W = 1300, H = 520;
    size(W, H * 4);
    ms.forEach((mn, r) => {
      const m = MOODS[mn], oy = r * H;
      sky(0, oy, W, H, m);
      sea(0, oy + 250, W, H - 250);
      g.fillStyle = '#F4FAFF'; g.fillRect(0, oy + H - 60, W, 60); g.fillStyle = '#CFE3F2'; g.fillRect(0, oy + H - 62, W, 4);   // snowy shore stand-in
      const g0 = { x0: 300, x1: 1240, y: oy + 70, sag: 22 };
      const colsL = ['red', 'blue', 'yellow', 'green', null];
      const lanterns = [];
      for (let i = 0; i < 5; i++) {
        const x = g0.x0 + (g0.x1 - g0.x0) * (i + 1) / 6, u = (x - g0.x0) / (g0.x1 - g0.x0);
        const y = g0.y + 2 * g0.sag * 2 * u * (1 - u);
        lanterns.push({ x, y, lit: i < lits[r] ? 1 : 0, color: i < lits[r] ? colsL[i] : null, swing: (i - 2) * 0.05, flash: i === lits[r] - 1 ? 0.6 : 0 });
      }
      A.drawGarland(g, g0, lanterns, { t: r, wind: m.wind });
      // Lumi spot + cymbal
      g.fillStyle = 'rgba(231,176,122,0.5)'; g.beginPath(); g.ellipse(120, oy + H - 140, 70, 90, 0, 0, Math.PI * 2); g.fill();
      label('Lumi', 120, oy + H - 140, 14, m.ink);
      A.drawCymbal(g, { x: 260, y: oy + H - 40, s: 1 }, { tilt: r === 3 ? 0.18 : 0, ring: r === 3 ? 0.7 : 0, t: r });
      const things = [{ kind: 'drum', color: 'red' }, { kind: 'shape', shape: 'star', color: 'blue' }, { kind: 'animal', animal: ['seal', 'owl', 'bear', 'fox'][r] }, { kind: r % 2 ? 'big' : 'dots', n: 4 }, { kind: 'glyph', text: 'B', color: 'green' }];
      const hs = [0, -28, 10, -16, 24];
      things.forEach((t, i) => {
        const x = 430 + i * 185, y = oy + 330 + hs[i];
        cushion(x, y + (i === 1 ? A.cushionDip(ITEM * 1.25, 0.6) : 0), ITEM, { t: i + r, wind: m.wind, dent: i === 1 ? 0.6 : 0, rip: i === 1 ? 0.6 : 0 });
        drum(t, x, y + (i === 1 ? A.cushionDip(ITEM * 1.25, 0.6) : 0), ITEM, { ring: i === 1 ? 0.6 : 0, skin: i === 1 ? 0.8 : 0, skinPh: 1, sq: i === 1 ? 0.88 : 1, glow: i === 0 && r === 1 ? 0.8 : 0 });
      });
      A.drawNote(g, 620, oy + 170, 40, { color: 'blue', alpha: 1, rot: -0.2 });
      if (r === 3) { A.drawFirefly(g, 520, oy + 200, 4.5, 1); A.drawFirefly(g, 900, oy + 230, 4, 0.5); A.drawFirefly(g, 1180, oy + 180, 5, 0.8); }
      label(mn + ' — crystal lanterns lit ' + lits[r], W / 2, oy + H - 20, 15, '#4A5A7A');
    });
  } else if (name === 'misc') {
    size(1300, 1450, '#EEF5FB');
    sky(0, 0, 1300, 560, MOODS.sunny);
    // cards n = 1..5, lit 0..n
    for (let n = 1; n <= 5; n++) {
      for (let l = 0; l <= n; l++) {
        const x = 60 + l * 105, y = 50 + (n - 1) * 105;
        if (x > 640) continue;
        A.drawCard(g, x, y, n, { lit: l, size: 92, flash: l === n ? 0.6 : 0 });
      }
    }
    label('cards n 1..5 × lit 0..n (size 92)', 330, 548, 13, '#24425A');
    A.drawCard(g, 820, 150, 3, { lit: 2, size: 150 });
    A.drawCard(g, 990, 150, 8, { lit: 5, size: 150 });
    A.drawCard(g, 1160, 150, 12, { lit: 0, size: 150, pop: 0.85 });
    label('card 150 px: 3 lit 2 · 8 lit 5 · 12 pop .85', 990, 250, 12, '#24425A');
    [[0, 0], [0.2, 0.7], [-0.15, 1]].forEach((c, i) => { A.drawCymbal(g, { x: 800 + i * 170, y: 530, s: 1 }, { tilt: c[0], ring: c[1], t: i }); label('tilt ' + c[0] + ' ring ' + c[1], 800 + i * 170, 550, 12, '#24425A'); });
    sky(0, 560, 1300, 220, MOODS.rain);
    [null].concat(COLORS).forEach((c, i) => { A.drawNote(g, 70 + i * 90, 620, 50, { color: c, rot: (i % 3 - 1) * 0.2 }); });
    [0, 0.3, 0.6, 1].forEach((gl, i) => { A.drawFirefly(g, 790 + i * 70, 640, 5, gl); label('glow ' + gl, 790 + i * 70, 700, 11, '#26354A'); });
    [0, 0.5, 1].forEach((p, i) => { g.save(); g.translate(1110 + i * 70, 600); A.drawGhostHand(g, 70, p); g.restore(); });
    const icons = [{ kind: 'number', n: 3 }, { kind: 'number', n: 5 }, { kind: 'color', color: 'green' }, { kind: 'size', big: true, color: 'blue' }, { kind: 'size', big: false, color: 'blue' },
      { kind: 'sound', animal: 'seal' }, { kind: 'sound', animal: 'walrus' }, { kind: 'sound', animal: 'owl' }, { kind: 'sound', animal: 'wolf' }, { kind: 'sound', animal: 'bear' },
      { kind: 'sound', animal: 'fox' }, { kind: 'sound', animal: '??' }, { kind: 'letter', text: 'B' }, { kind: 'big' },
      { kind: 'drum', color: 'purple' }, { kind: 'dots', n: 4 }, { kind: 'animal', animal: 'walrus' }, { kind: 'shape', shape: 'rect', color: 'orange' }];
    icons.forEach((t, i) => {
      const x = 90 + (i % 7) * 180, y = 870 + Math.floor(i / 7) * 190;
      g.fillStyle = '#FFFFFF'; g.fillRect(x - 70, y - 70, 140, 140); g.strokeStyle = 'rgba(80,120,200,0.4)'; g.strokeRect(x - 60, y - 60, 120, 120);
      g.save(); g.translate(x, y); A.drawIcon(g, t, 120); g.restore();
      label(t.kind + (t.n ? ' ' + t.n : '') + (t.animal ? ' ' + t.animal : '') + (t.big != null ? (t.big ? ' big' : ' small') : ''), x, y + 88, 12);
    });
  }
  return cv.toDataURL('image/png');
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const all = ['all_sunny', 'all_breezy', 'all_rain', 'all_rainbow', 'drums_3x', 'shapes_3x', 'big_3x', 'dots_3x', 'animals_3x', 'glyphs_3x',
    'states', 'cushions', 'scene', 'misc'];
  const names = process.argv.slice(2).length ? process.argv.slice(2) : all;
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.setContent('<!doctype html><html><body></body></html>');
  await page.addScriptTag({ content: ART });
  for (const name of names) {
    const url = await page.evaluate(pageSheet, { name });
    const file = path.join(OUT, 'drum_' + name + '.png');
    fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
    console.log('wrote', path.relative(ROOT, file));
  }
  await browser.close();
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
