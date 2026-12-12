// Miu's Kitchen Band — contact sheets for KB.DrumArt (game/js/drum_art.js) → docs/art/drum_*.png, docs/art/props_*.png
// Usage: node tools/drum_sheet.js [name ...]
//   drum_all_wall.png / drum_all_dark.png   every pot at in-game size (112) on its wall shelf: 7 colours, 8 shapes (mixed colours
//                                           + all yellow), dots 1–10 (+12), glyphs, 7 animals idle + singing, the big stock pot
//                                           with its recipe card — on the kitchen wall #F6E7CC / on a dark wall. dashed box =
//                                           bodyBox, red dot = body centre (cy)
//   drum_pots_2x.png                         colour pots, shapes, dots, glyphs, big pot at 2× (224) — rest and struck (lid up + rings)
//   drum_animals_2x.png                      the 7 farm animals at 2×: idle and singing (+ ring)
//   drum_states.png                          lid jump frames (skinPh 0 → π), ring / dull / sq / glow / dim / count / pop
//   props_shelves.png                        shelves: dent −.4 … 1 with the pot riding the pad, flour puff rip 1 → 0, pop, wind loop
//   props_misc.png                           cookie lights 0 / 2 / 5 lit + flash, frying pan tilt / ring, recipe cards, notes, soap
//                                           bubbles (glow + pop burst), ghost hand, Talk-time icons
'use strict';
const { chromium } = require('playwright');
const { spawnSync } = require('child_process');
const fs = require('fs'), path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs/art');
const ART = fs.readFileSync(path.join(ROOT, 'game/js/drum_art.js'), 'utf8');

function pageSheet({ name }) {
  const A = window.KB.DrumArt;
  const COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
  const ITEM = 112, WALL = '#F6E7CC', DARK = '#4A3A30', COUNTER = '#C99466';
  const cv = document.createElement('canvas'), g = cv.getContext('2d');
  function size(w, h, bg) { cv.width = w; cv.height = h; g.fillStyle = bg || WALL; g.fillRect(0, 0, w, h); }
  function wall(x, y, w, h, bg) {   // a wall with faint tile lines
    g.fillStyle = bg || WALL; g.fillRect(x, y, w, h);
    g.save(); g.strokeStyle = bg === DARK ? 'rgba(255,255,255,0.05)' : 'rgba(160,120,70,0.08)'; g.lineWidth = 1;
    for (let yy = y + 40; yy < y + h; yy += 40) { g.beginPath(); g.moveTo(x, yy); g.lineTo(x + w, yy); g.stroke(); }
    g.restore();
  }
  function counter(x, y, w, h) {
    g.fillStyle = COUNTER; g.fillRect(x, y, w, h); g.fillStyle = '#E9C29A'; g.fillRect(x, y, w, 6); g.fillStyle = '#8E5F3A'; g.fillRect(x, y + 6, w, 3);
  }
  function label(t, x, y, s, col) { g.save(); g.font = '700 ' + (s || 13) + 'px system-ui, sans-serif'; g.fillStyle = col || '#5A4636'; g.textAlign = 'center'; g.fillText(t, x, y); g.restore(); }
  function box(t, x, y, sz) {
    const b = A.bodyBox(t, sz); g.save(); g.strokeStyle = 'rgba(80,120,200,0.45)'; g.setLineDash([4, 4]); g.lineWidth = 1;
    g.strokeRect(x - b.w / 2, y - b.h, b.w, b.h); g.setLineDash([]); g.fillStyle = 'rgba(220,40,40,0.7)'; g.fillRect(x - 2, y + b.cy - 2, 4, 4); g.restore();
  }
  function shelf(x, y, sz, opt) { A.drawCushion(g, x, y, sz * 1.25, opt || {}); }
  function pot(t, x, y, sz, opt) { g.save(); g.translate(x, y); A.drawDrum(g, t, sz, opt || {}); g.restore(); }
  const G = {
    drums: COLORS.map(c => ({ kind: 'drum', color: c })),
    shapes: A.SHAPES.map((s, i) => ({ kind: 'shape', shape: s, color: COLORS[i % 7] })),
    shapes1: A.SHAPES.map(s => ({ kind: 'shape', shape: s, color: 'yellow' })),
    dots: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12].map(n => ({ kind: 'dots', n })),
    animals: A.ANIMALS.map(a => ({ kind: 'animal', animal: a })),
    glyphs: ['A', 'B', 'M', 'g', 'Đ', '7', '12', 'W'].map((t, i) => ({ kind: 'glyph', text: t, color: i % 3 === 2 ? undefined : COLORS[i % 7] }))
  };
  const lab = t => t.kind === 'drum' ? t.color + ' pot' : t.kind === 'shape' ? t.shape + ' ' + t.color : t.kind === 'big' ? 'big pot' :
    t.n != null ? 'chips ' + t.n : t.animal || (t.text != null ? '"' + t.text + '" ' + (t.color || '') : t.kind);

  if (/^all_/.test(name)) {
    const bg = name === 'all_dark' ? DARK : WALL, ink = name === 'all_dark' ? '#F6E7CC' : '#5A4636';
    const rows = [G.drums, G.shapes, G.shapes1, G.dots.slice(0, 8), G.dots.slice(8).concat(G.glyphs.slice(0, 5)), G.glyphs.slice(5), G.animals, G.animals.map(t => Object.assign({ sing: 1 }, t))];
    const cw = 160, chh = 200, cols = 8;
    const cells = []; rows.forEach(r => { r.forEach(t => cells.push(t)); while (cells.length % cols) cells.push(null); });
    const nr = cells.length / cols;
    size(cw * cols, chh * nr + 260);
    wall(0, 0, cv.width, cv.height, bg);
    cells.forEach((t, i) => {
      if (!t) return;
      const x = cw * (i % cols) + cw / 2, y = chh * Math.floor(i / cols) + 145;
      shelf(x, y, ITEM, { t: i });
      box(t, x, y, ITEM); pot(t, x, y, ITEM, { sing: t.sing || 0 });
      label(lab(t) + (t.sing ? ' sing' : ''), x, y + 45, 12, ink);
    });
    // the beat round: the big stock pot on its shelf + the recipe card beside it
    const y = chh * nr + 210, x = 260, s = ITEM * 1.45;
    shelf(x, y, s, {}); box({ kind: 'big' }, x, y, s); pot({ kind: 'big' }, x, y, s, {});
    A.drawCard(g, x + 190, y - 100, 4, { lit: 2, size: 140 });
    shelf(760, y, s, { rip: 0.8 });
    pot({ kind: 'big' }, 760, y, s, { ring: 0.7, skin: 1, skinPh: 1.5 });
    A.drawCard(g, 950, y - 100, 4, { lit: 4, size: 140, flash: 0.6 });
    label('big pot + card (lit 2)', x + 80, y + 40, 13, ink); label('struck: lid jumps, rings, flour puff, card lit 4', 860, y + 40, 13, ink);
  } else if (name === 'pots_2x' || name === 'animals_2x') {
    const list = name === 'pots_2x' ? G.drums.concat([G.shapes[2], G.shapes[3], G.shapes[4], G.dots[4], G.dots[8], G.glyphs[0], { kind: 'big' }]) : G.animals;
    const S = ITEM * 2, cw = 270, chh = 320, cols = 7;
    const n = list.length, rowsN = Math.ceil(n / cols) * 2;
    size(cw * cols, chh * rowsN);
    list.forEach((t, i) => {
      for (let v = 0; v < 2; v++) {
        const cx = cw * (i % cols), cy = chh * (Math.floor(i / cols) * 2 + v);
        wall(cx, cy, cw, chh, (i + v) % 2 ? WALL : '#F1DFC0');
        const x = cx + cw / 2, y = cy + chh - 90, sz = t.kind === 'big' ? S * 1.0 : S;
        shelf(x, y, sz, { rip: v ? 0.7 : 0 });
        pot(t, x, y, sz, { ring: v ? 0.7 : 0, skin: v ? 0.9 : 0, skinPh: 1.3, sing: v ? 1 : 0, count: v && t.n ? Math.ceil(t.n / 2) : -1 });
        label(lab(t) + (v ? '  struck' : ''), x, cy + chh - 10, 14);
      }
    });
  } else if (name === 'states') {
    const V = [];
    [0, 0.4, 0.8, 1.2, 1.57, 2.0, 2.6, 3.14].forEach(ph => V.push(['lid ph ' + ph, { kind: 'drum', color: 'red' }, { skin: 1, skinPh: ph }]));
    [0.4, 1.57].forEach(ph => V.push(['big lid ph ' + ph, { kind: 'big' }, { skin: 1, skinPh: ph }]));
    V.push(['ring .4', { kind: 'drum', color: 'blue' }, { ring: 0.4, skin: 0.4, skinPh: 2 }],
      ['ring 1', { kind: 'drum', color: 'blue' }, { ring: 1, skin: 1, skinPh: 1.2 }],
      ['dull (wrong)', { kind: 'drum', color: 'green' }, { ring: 0.7, dull: 1, skin: 0.5, skinPh: 1.5 }],
      ['sq .8 (impact)', { kind: 'drum', color: 'orange' }, { sq: 0.8 }],
      ['sq 1.15 (hop)', { kind: 'drum', color: 'orange' }, { sq: 1.15 }],
      ['glow 1', { kind: 'shape', shape: 'heart', color: 'pink' }, { glow: 1 }],
      ['dim 1', { kind: 'drum', color: 'purple' }, { dim: 1 }],
      ['count 3/5', { kind: 'dots', n: 5 }, { count: 3 }],
      ['count 7/9', { kind: 'dots', n: 9 }, { count: 7 }],
      ['sing + ring', { kind: 'animal', animal: 'duck' }, { sing: 1, ring: 0.6, skin: 0.8, skinPh: 1.4 }],
      ['pop .5', { kind: 'drum', color: 'yellow' }, { pop: 0.5 }],
      ['pop 1.15', { kind: 'drum', color: 'yellow' }, { pop: 1.15 }]);
    const cw = 160, chh = 215, cols = 10;
    size(cw * cols, chh * Math.ceil(V.length / cols));
    wall(0, 0, cv.width, cv.height);
    V.forEach((v, i) => {
      const x = cw * (i % cols) + cw / 2, y = Math.floor(i / cols) * chh + 165;
      const sz = v[1].kind === 'big' ? ITEM * 1.2 : ITEM, dn = v[2].sq && v[2].sq < 1 ? 0.8 : 0, w = sz * 1.25, dip = A.cushionDip(w, dn);
      shelf(x, y + dip, sz, { dent: dn, rip: dn ? 0.8 : 0 });
      pot(v[1], x, y + dip, sz, v[2]);
      label(v[0], x, y + 44, 12);
    });
  } else if (name === 'shelves') {
    size(1400, 920);
    const rowsC = [
      ['dent', [-0.4, 0, 0.3, 0.6, 1].map(d => ['dent ' + d, { dent: d }, d])],
      ['rip', [1, 0.75, 0.5, 0.25, 0].map(r => ['flour rip ' + r, { rip: r }, 0])],
      ['pop', [0.15, 0.45, 0.75, 1, 1.12].map(p => ['pop ' + p, { pop: p }, 0])],
      ['wind', [[0, 0], [1, 0.3], [1, 1.7], [1, 3.1], [0.15, 0]].map(q => ['wind ' + q[0] + ' t ' + q[1], { wind: q[0], t: q[1] }, 0])]
    ];
    rowsC.forEach((row, r) => {
      const oy = r * 230;
      wall(0, oy, 1400, 230, r % 2 ? '#F1DFC0' : WALL);
      row[1].forEach((c, i) => {
        // the world sinks padY by cushionDip: the brackets must stay put (compare with the faint rest line)
        const x = 140 + i * 280, w = ITEM * 1.25, dip = A.cushionDip(w, c[2]), y = oy + 150 + dip;
        g.fillStyle = 'rgba(200,60,60,0.35)'; g.fillRect(x - 90, oy + 150 + 0.135 * w, 180, 1);
        A.drawCushion(g, x, y, w, Object.assign({ t: 0 }, c[1]));
        if (r === 0) pot({ kind: 'drum', color: COLORS[i] }, x, y, ITEM, { sq: 1 - 0.16 * Math.max(0, c[2]) });
        if (r === 1 && i < 2) pot({ kind: 'dots', n: 3 }, x, y, ITEM, {});
        if (r === 2) pot({ kind: 'animal', animal: A.ANIMALS[i % 7] }, x, y, ITEM, { pop: Math.min(1, c[1].pop) });
        if (r === 3) pot({ kind: 'shape', shape: A.SHAPES[i], color: COLORS[i] }, x, y, ITEM, {});
        label(c[0] + (c[2] ? ' (dip ' + dip.toFixed(1) + ' px)' : ''), x, oy + 220, 13);
      });
    });
  } else if (name === 'misc') {
    size(1300, 1500);
    wall(0, 0, 1300, 620);
    // cookie lights: 0 / 2 / 5 lit (+ flash), wind
    [[0, 0, 0], [2, 0.4, 1], [5, 0.9, 2]].forEach((q, r) => {
      const g0 = { x0: 60, x1: 640, y: 50 + r * 120, sag: 22 }, cols = ['red', 'blue', null, 'green', 'purple'], L = [];
      for (let i = 0; i < 5; i++) { const u = (i + 1) / 6, x = g0.x0 + (g0.x1 - g0.x0) * u; L.push({ x, y: g0.y + g0.sag * 4 * u * (1 - u), lit: i < q[0] ? 1 : 0, color: i < q[0] ? cols[i] : null, swing: (i - 2) * 0.05, flash: i === q[0] - 1 ? 0.7 : 0 }); }
      A.drawGarland(g, g0, L, { t: q[2], wind: q[1] });
      label('cookie lights lit ' + q[0] + ' · wind ' + q[1], 350, g0.y + 95, 12);
    });
    // frying pan stand on a counter strip
    counter(660, 560, 640, 60);
    [[0, 0], [0.2, 0.7], [-0.15, 1]].forEach((c, i) => { A.drawCymbal(g, { x: 770 + i * 200, y: 566, s: 1 }, { tilt: c[0], ring: c[1], t: i }); label('pan tilt ' + c[0] + ' ring ' + c[1], 770 + i * 200, 600, 12, '#FFF6E6'); });
    [[0, 0], [0.12, 0.3]].forEach((c, i) => { A.drawCymbal(g, { x: 800 + i * 180, y: 360, s: 0.6 }, { tilt: c[0], ring: c[1], t: i }); });
    label('pan s 0.6', 890, 380, 12);
    // recipe cards
    wall(0, 620, 1300, 330, '#F1DFC0');
    for (let n = 1; n <= 6; n++) A.drawCard(g, 70 + (n - 1) * 120, 720, n, { lit: Math.floor(n / 2), size: 110, flash: n === 6 ? 0.5 : 0 });
    [8, 10, 12].forEach((n, i) => A.drawCard(g, 820 + i * 160, 740, n, { lit: i * 3, size: 150, pop: i === 2 ? 0.85 : 1 }));
    label('recipe cards n 1..6 (lit n/2, size 110) · 8 lit 0 · 10 lit 3 · 12 lit 6 pop .85', 650, 935, 13);
    // notes, bubbles, ghost hand
    wall(0, 950, 1300, 200);
    [null].concat(COLORS).forEach((c, i) => { A.drawNote(g, 50 + i * 75, 1020, 50, { color: c, rot: (i % 3 - 1) * 0.2 }); });
    [0.2, 0.5, 1, [1.4], [1.1], [0.5, true]].forEach((q, i) => {
      const gl = Array.isArray(q) ? q[0] : q, popped = Array.isArray(q) && q[1];
      A.drawFirefly(g, 660 + i * 80, 1030, 28, gl, popped); label('bubble ' + gl + (popped ? ' popped' : ''), 660 + i * 80, 1090, 11);
    });
    [0, 0.5, 1].forEach((p, i) => { g.save(); g.translate(1150 + i * 50, 990); A.drawGhostHand(g, 60, p); g.restore(); });
    g.fillStyle = DARK; g.fillRect(560, 1100, 740, 50); [0.6, 1].forEach((gl, i) => A.drawFirefly(g, 700 + i * 100, 1125, 22, gl)); label('bubbles on dark', 1000, 1132, 12, '#F6E7CC');
    // Talk-time icons
    const icons = [{ kind: 'number', n: 3 }, { kind: 'number', n: 5 }, { kind: 'color', color: 'green' }, { kind: 'size', big: true, color: 'blue' }, { kind: 'size', big: false, color: 'blue' }]
      .concat(A.ANIMALS.map(a => ({ kind: 'sound', animal: a })))
      .concat([{ kind: 'letter', text: 'B' }, { kind: 'big' }, { kind: 'drum', color: 'purple' }, { kind: 'dots', n: 4 }, { kind: 'animal', animal: 'pig' }, { kind: 'shape', shape: 'star', color: 'orange' }]);
    icons.forEach((t, i) => {
      const x = 75 + (i % 9) * 140, y = 1215 + Math.floor(i / 9) * 140;
      g.fillStyle = '#FFFFFF'; g.fillRect(x - 60, y - 60, 120, 120); g.strokeStyle = 'rgba(80,120,200,0.4)'; g.strokeRect(x - 50, y - 50, 100, 100);
      g.save(); g.translate(x, y); A.drawIcon(g, t, 100); g.restore();
      label(t.kind + (t.n ? ' ' + t.n : '') + (t.animal ? ' ' + t.animal : '') + (t.big != null ? (t.big ? ' big' : ' small') : ''), x, y + 72, 11);
    });
  }
  return cv.toDataURL('image/png');
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const all = ['all_wall', 'all_dark', 'pots_2x', 'animals_2x', 'states', 'shelves', 'misc'];
  const names = process.argv.slice(2).length ? process.argv.slice(2) : all;
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.setContent('<!doctype html><html><body></body></html>');
  await page.addScriptTag({ content: ART });
  for (const name of names) {
    const url = await page.evaluate(pageSheet, { name });
    const file = path.join(OUT, (name === 'shelves' || name === 'misc' ? 'props_' : 'drum_') + name + '.png');
    fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
    // keep docs/art small: quantize to a 256-colour palette when Pillow is available (flat cartoon art survives it well)
    spawnSync('python3', ['-c', 'import sys\nfrom PIL import Image\nim = Image.open(sys.argv[1]).convert("RGB")\nim.quantize(256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(sys.argv[1], optimize=True)', file], { stdio: 'ignore' });
    console.log('wrote', path.relative(ROOT, file), (fs.statSync(file).size / 1024).toFixed(0) + ' KB');
  }
  await browser.close();
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
