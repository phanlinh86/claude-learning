// Tutu's Mushroom Band — contact sheets for TB.DrumArt (game/js/drum_art.js) → docs/art/drum_*.png, docs/art/props_*.png
// Usage: node tools/drum_sheet.js [name ...]      (Playwright chromium; writes PNGs, quantized when Pillow is available)
//   drum_all_sky.png / drum_all_grass.png / drum_all_dark.png
//                         every mushroom at in-game size (112) on its stump: 7 colours, 8 shapes (mixed colours + all yellow),
//                         seed dots 1–10 (+12), glyphs, 7 animals idle + singing, the big brown mushroom with its plant label —
//                         on a light sky / the lawn / a night garden. dashed box = bodyBox, red dot = body centre (cy)
//   drum_mush_2x.png      colour caps, shapes, dots, glyph, big at 2× (224): rest and struck (mid-bounce + rings + dew spray)
//   drum_animals_2x.png   the 7 garden animals at 2×: idle and singing (+ ring, bounce)
//   drum_states.png       cap-bounce frames (skinPh 0 → π), ring / dull / sq / glow / dim / count / pop, at 112 on sky
//   drum_small.png        phone size (60 px) and 3× (336) side by side: readability check
//   drum_cvd.png          the 7 colour caps as seen with normal vision / deuteranopia / protanopia / tritanopia (simulated)
//   props_stumps.png      stumps: dent −.4 … 1 with the mushroom riding the pad, dew spray rip 1 → 0, pop, wind
//   props_misc.png        bluebell vine 0 / 2 / 5 lit (+ flash, wind, poles to the ground / fading), watering can rest / swing /
//                         crash, plant labels 1..12, notes, butterflies (4 colours, flap phases, glow, leaving), ghost hand, icons
'use strict';
const { chromium } = require('playwright');
const { spawnSync } = require('child_process');
const fs = require('fs'), path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs/art');
const ART = fs.readFileSync(path.join(ROOT, 'game/js/drum_art.js'), 'utf8');

function pageSheet({ name }) {
  const A = window.TB.DrumArt;
  const COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
  const ITEM = 112, SKY = '#CFEAFB', SKY2 = '#B4DDF6', GRASS = '#8FC46A', GRASS2 = '#7DB55B', DARK = '#26324A';
  const cv = document.createElement('canvas'), g = cv.getContext('2d');
  function size(w, h, bg) { cv.width = w; cv.height = h; g.fillStyle = bg || SKY; g.fillRect(0, 0, w, h); }
  function bgRect(x, y, w, h, bg) {
    if (bg === 'sky') { const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, SKY2); gr.addColorStop(1, '#EAF6FD'); g.fillStyle = gr; }
    else if (bg === 'grass') { const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#A3D27C'); gr.addColorStop(1, GRASS2); g.fillStyle = gr; }
    else if (bg === 'dark') g.fillStyle = DARK;
    else g.fillStyle = bg || SKY;
    g.fillRect(x, y, w, h);
  }
  function label(t, x, y, s, col) { g.save(); g.font = '700 ' + (s || 13) + 'px system-ui, sans-serif'; g.fillStyle = col || '#3E3226'; g.textAlign = 'center'; g.fillText(t, x, y); g.restore(); }
  function box(t, x, y, sz) {
    const b = A.bodyBox(t, sz); g.save(); g.strokeStyle = 'rgba(60,90,200,0.5)'; g.setLineDash([4, 4]); g.lineWidth = 1;
    g.strokeRect(x - b.w / 2, y - b.h, b.w, b.h); g.setLineDash([]); g.fillStyle = 'rgba(220,40,40,0.8)'; g.fillRect(x - 2, y + b.cy - 2, 4, 4); g.restore();
  }
  function stump(x, y, sz, opt) { A.drawCushion(g, x, y, sz * 1.25, opt || {}); }
  function mush(t, x, y, sz, opt) { g.save(); g.translate(x, y); A.drawDrum(g, t, sz, opt || {}); g.restore(); }
  const G = {
    drums: COLORS.map(c => ({ kind: 'drum', color: c })),
    shapes: A.SHAPES.map((s, i) => ({ kind: 'shape', shape: s, color: COLORS[i % 7] })),
    shapes1: A.SHAPES.map(s => ({ kind: 'shape', shape: s, color: 'yellow' })),
    dots: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12].map(n => ({ kind: 'dots', n })),
    animals: A.ANIMALS.map(a => ({ kind: 'animal', animal: a })),
    glyphs: ['A', 'B', 'M', 'g', 'Đ', '7', '12', 'W'].map((t, i) => ({ kind: 'glyph', text: t, color: i % 3 === 2 ? undefined : COLORS[i % 7] }))
  };
  const lab = t => t.kind === 'drum' ? t.color : t.kind === 'shape' ? t.shape + ' ' + t.color : t.kind === 'big' ? 'big' :
    t.n != null ? 'seeds ' + t.n : t.animal || (t.text != null ? '"' + t.text + '" ' + (t.color || '') : t.kind);

  if (/^all_/.test(name)) {
    const bg = name.slice(4), ink = bg === 'dark' ? '#F6E7CC' : '#3E3226', night = bg === 'dark' ? 1 : 0;
    const rows = [G.drums, G.shapes, G.shapes1, G.dots.slice(0, 8), G.dots.slice(8).concat(G.glyphs.slice(0, 5)), G.glyphs.slice(5), G.animals, G.animals.map(t => Object.assign({ sing: 1 }, t))];
    const cw = 160, chh = 200, cols = 8;
    const cells = []; rows.forEach(r => { r.forEach(t => cells.push(t)); while (cells.length % cols) cells.push(null); });
    const nr = cells.length / cols;
    size(cw * cols, chh * nr + 280);
    bgRect(0, 0, cv.width, cv.height, bg);
    cells.forEach((t, i) => {
      if (!t) return;
      const x = cw * (i % cols) + cw / 2, y = chh * Math.floor(i / cols) + 140;
      stump(x, y, ITEM, { t: i, night });
      box(t, x, y, ITEM); mush(t, x, y, ITEM, { sing: t.sing || 0, night });
      label(lab(t) + (t.sing ? ' sing' : ''), x, y + 50, 12, ink);
    });
    const y = chh * nr + 220, x = 260, s = ITEM * 1.45;
    stump(x, y, s, {}); box({ kind: 'big' }, x, y, s); mush({ kind: 'big' }, x, y, s, { night });
    A.drawCard(g, x + 190, y - 90, 4, { lit: 2, size: 140 });
    stump(760, y, s, { rip: 0.6 });
    mush({ kind: 'big' }, 760, y, s, { ring: 0.7, skin: 1, skinPh: 1.5 });
    A.drawCard(g, 950, y - 90, 4, { lit: 4, size: 140, flash: 0.6 });
    label('big mushroom + label (lit 2)', x + 80, y + 52, 13, ink); label('struck: cap bounce, rings, dew spray, label lit 4', 860, y + 52, 13, ink);
  } else if (name === 'mush_2x' || name === 'animals_2x') {
    const list = name === 'mush_2x' ? G.drums.concat([G.shapes[2], G.shapes[3], G.shapes1[4], G.dots[4], G.dots[8], G.glyphs[0], { kind: 'big' }]) : G.animals;
    const S = ITEM * 2, cw = 270, chh = 330, cols = 7;
    const n = list.length, rowsN = Math.ceil(n / cols) * 2;
    size(cw * cols, chh * rowsN);
    list.forEach((t, i) => {
      for (let v = 0; v < 2; v++) {
        const cx = cw * (i % cols), cy = chh * (Math.floor(i / cols) * 2 + v);
        bgRect(cx, cy, cw, chh, (i + v) % 2 ? 'sky' : 'grass');
        const x = cx + cw / 2, y = cy + chh - 95, sz = S;
        stump(x, y, sz, { rip: v ? 0.7 : 0 });
        mush(t, x, y, sz, { ring: v ? 0.7 : 0, skin: v ? 0.9 : 0, skinPh: 1.3, sing: v ? 1 : 0, count: v && t.n ? Math.ceil(t.n / 2) : -1 });
        label(lab(t) + (v ? '  struck' : ''), x, cy + chh - 10, 14);
      }
    });
  } else if (name === 'states') {
    const V = [];
    [0, 0.4, 0.8, 1.2, 1.57, 2.0, 2.6, 3.14, 4.0, 4.71].forEach(ph => V.push(['bounce ph ' + ph, { kind: 'drum', color: 'red' }, { skin: 1, skinPh: ph }]));
    [0.4, 1.57].forEach(ph => V.push(['big ph ' + ph, { kind: 'big' }, { skin: 1, skinPh: ph }]));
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
      ['dog mid-bounce', { kind: 'animal', animal: 'dog' }, { skin: 1, skinPh: 1.57 }],
      ['bee glow', { kind: 'animal', animal: 'bee' }, { glow: 1 }],
      ['pop .5', { kind: 'drum', color: 'yellow' }, { pop: 0.5 }],
      ['pop 1.15', { kind: 'drum', color: 'yellow' }, { pop: 1.15 }]);
    const cw = 160, chh = 225, cols = 10;
    size(cw * cols, chh * Math.ceil(V.length / cols));
    bgRect(0, 0, cv.width, cv.height, 'sky');
    V.forEach((v, i) => {
      const x = cw * (i % cols) + cw / 2, y = Math.floor(i / cols) * chh + 170;
      const sz = v[1].kind === 'big' ? ITEM * 1.2 : ITEM, dn = v[2].sq && v[2].sq < 1 ? 0.8 : 0, w = sz * 1.25, dip = A.cushionDip(w, dn);
      stump(x, y + dip, sz, { dent: dn, rip: dn ? 0.8 : 0 });
      mush(v[1], x, y + dip, sz, v[2]);
      label(v[0], x, y + 48, 12);
    });
  } else if (name === 'small') {
    // phone size (≈ 60 CSS px tall at 116 logical) + 3×
    const list = G.drums.concat([G.shapes[0], G.shapes[2], G.shapes[3], G.shapes1[4], G.dots[2], G.dots[4], G.glyphs[0], { kind: 'big' }], G.animals);
    size(1560, 760);
    bgRect(0, 0, 1560, 190, 'sky'); bgRect(0, 190, 1560, 190, 'grass');
    list.forEach((t, i) => {
      const x = 40 + i * 70, s = 60;
      [[150, 'sky'], [340, 'grass']].forEach(r => { stump(x, r[0], s, {}); mush(t, x, r[0], s, {}); });
    });
    label('60 px on sky / lawn (every colour, shapes, seeds, glyph, big, animals)', 780, 375, 13, '#FFFFFF');
    bgRect(0, 380, 1560, 380, 'sky');
    [G.drums[2], G.shapes1[3], G.dots[4], G.animals[6]].forEach((t, i) => { stump(200 + i * 390, 720, 336, {}); mush(t, 200 + i * 390, 720, 336, {}); });
  } else if (name === 'cvd') {
    // the colour caps with simulated colour-vision deficiencies (Machado 2009 matrices, severity 1, on linear RGB approx in sRGB)
    const M = {
      normal: null,
      deutan: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.011820, 0.042940, 0.968881],
      protan: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
      tritan: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.303900]
    };
    const keys = Object.keys(M), cw = 130, rh = 190;
    size(cw * 7 + 120, rh * keys.length);
    keys.forEach((k, r) => {
      bgRect(0, r * rh, cv.width, rh, r % 2 ? 'grass' : 'sky');
      G.drums.forEach((t, i) => { const x = 120 + i * cw + cw / 2, y = r * rh + 150; stump(x, y, 96, {}); mush(t, x, y, 96, {}); label(t.color, x, y + 34, 11); });
      label(k, 55, r * rh + 100, 15);
      if (!M[k]) return;
      const im = g.getImageData(0, r * rh, cv.width, rh), d = im.data, m = M[k];
      const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
      const enc = v => { v = Math.max(0, Math.min(1, v)); return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055); };
      for (let p = 0; p < d.length; p += 4) {
        const R = lin(d[p]), Gg = lin(d[p + 1]), Bb = lin(d[p + 2]);
        d[p] = enc(m[0] * R + m[1] * Gg + m[2] * Bb); d[p + 1] = enc(m[3] * R + m[4] * Gg + m[5] * Bb); d[p + 2] = enc(m[6] * R + m[7] * Gg + m[8] * Bb);
      }
      g.putImageData(im, 0, r * rh);
      label(k, 55, r * rh + 100, 15);
    });
  } else if (name === 'stumps') {
    size(1400, 920);
    const rowsC = [
      ['dent', [-0.4, 0, 0.3, 0.6, 1].map(d => ['dent ' + d, { dent: d }, d])],
      ['rip', [1, 0.8, 0.55, 0.3, 0.08].map(r => ['dew rip ' + r, { rip: r }, 0])],
      ['pop', [0.15, 0.45, 0.75, 1, 1.12].map(p => ['pop ' + p, { pop: p }, 0])],
      ['wind', [[0, 0], [1, 0.3], [1, 1.7], [1, 3.1], [0.15, 0]].map(q => ['wind ' + q[0] + ' t ' + q[1], { wind: q[0], t: q[1] }, 0])]
    ];
    rowsC.forEach((row, r) => {
      const oy = r * 230;
      bgRect(0, oy, 1400, 230, r % 2 ? 'sky' : 'grass');
      row[1].forEach((c, i) => {
        // the world sinks padY by cushionDip: the stump's foot must stay put (compare with the faint rest line)
        const x = 140 + i * 280, w = ITEM * 1.25, dip = A.cushionDip(w, c[2]), y = oy + 160 + dip;
        g.fillStyle = 'rgba(200,40,40,0.5)'; g.fillRect(x - 90, oy + 160 + 0.265 * w, 180, 1);
        A.drawCushion(g, x, y, w, Object.assign({ t: 0 }, c[1]));
        if (r === 0) mush({ kind: 'drum', color: COLORS[i] }, x, y, ITEM, { sq: 1 - 0.16 * Math.max(0, c[2]) });
        if (r === 1 && i < 2) mush({ kind: 'dots', n: 3 }, x, y, ITEM, {});
        if (r === 2) mush({ kind: 'animal', animal: A.ANIMALS[i % 7] }, x, y, ITEM, { pop: Math.min(1, c[1].pop) });
        if (r === 3) mush({ kind: 'shape', shape: A.SHAPES[i], color: COLORS[i] }, x, y, ITEM, {});
        label(c[0] + (c[2] ? ' (dip ' + dip.toFixed(1) + ' px)' : ''), x, oy + 222, 13);
      });
    });
  } else if (name === 'misc') {
    size(1300, 1640);
    bgRect(0, 0, 1300, 640, 'sky');
    // bluebell vine: 0 / 2 / 5 lit (+ flash), wind; the first row stands its poles on a lawn strip
    g.fillStyle = GRASS; g.fillRect(0, 600, 1300, 40);
    [[0, 0, 0], [2, 0.4, 1], [5, 0.9, 2]].forEach((q, r) => {
      const g0 = { x0: 60, x1: 640, y: 70 + r * 140, sag: 22 }, cols = ['red', 'blue', null, 'green', 'purple'], L = [];
      for (let i = 0; i < 5; i++) { const u = (i + 1) / 6, x = g0.x0 + (g0.x1 - g0.x0) * u; L.push({ x, y: g0.y + g0.sag * 4 * u * (1 - u), lit: i < q[0] ? 1 : 0, color: i < q[0] ? cols[i] : null, swing: (i - 2) * 0.05, flash: i === q[0] - 1 ? 0.7 : 0 }); }
      A.drawGarland(g, g0, L, { t: q[2], wind: q[1], r: r === 2 ? 30 : 24, groundY: r === 0 ? 610 : undefined });
      label('bluebells lit ' + q[0] + ' · wind ' + q[1] + (r === 2 ? ' · r 30' : ''), 350, g0.y + 72, 12);
    });
    // half-open bells (lit 0.3 / 0.6) + yellow on light sky
    { const g0 = { x0: 700, x1: 1260, y: 70, sag: 18 }, L = [0, 0.3, 0.6, 1].map((l, i) => { const u = (i + 1) / 5; return { x: g0.x0 + (g0.x1 - g0.x0) * u, y: g0.y + g0.sag * 4 * u * (1 - u), lit: l, color: i === 3 ? 'yellow' : 'pink' }; });
      A.drawGarland(g, g0, L, { t: 0, r: 30 }); label('opening 0 / .3 / .6 / yellow 1 (poles fade without groundY)', 980, 150, 12); }
    // watering can on its crook: rest, swing, crash
    g.fillStyle = GRASS; g.fillRect(660, 560, 640, 80);
    [[0, 0], [0.25, 0.8], [-0.2, 0.45], [0.05, 0.15]].forEach((c, i) => { A.drawCymbal(g, { x: 760 + i * 150, y: 590, s: 1 }, { tilt: c[0], ring: c[1], t: i }); label('tilt ' + c[0] + ' crash ' + c[1], 760 + i * 150, 625, 12, '#FFFFFF'); });
    A.drawCymbal(g, { x: 830, y: 400, s: 0.6 }, { tilt: 0.1, ring: 0.5 }); label('can s 0.6', 830, 420, 12);
    // plant labels
    bgRect(0, 640, 1300, 340, 'grass');
    for (let n = 1; n <= 6; n++) A.drawCard(g, 70 + (n - 1) * 120, 760, n, { lit: Math.floor(n / 2), size: 120, flash: n === 6 ? 0.5 : 0 });
    [8, 10, 12].forEach((n, i) => A.drawCard(g, 820 + i * 160, 780, n, { lit: i * 3, size: 150, pop: i === 2 ? 0.85 : 1 }));
    label('plant labels n 1..6 (lit n/2, size 120) · 8 lit 0 · 10 lit 3 · 12 lit 6 pop .85', 650, 965, 13);
    // notes, butterflies, ghost hand
    bgRect(0, 980, 1300, 220, 'sky');
    [null].concat(COLORS).forEach((c, i) => { A.drawNote(g, 50 + i * 72, 1050, 50, { color: c, rot: (i % 3 - 1) * 0.2 }); });
    const bf = [[1, 0, 0, 0], [1, 1, 0.05, 0], [1, 2, 0.1, 0], [1, 3, 0.16, 0], [1.4, 0, 0, 0], [0.4, 2, 0, 0], [1.3, 1, 0.2, 1], [0.6, 3, 0.1, 2]];
    bf.forEach((q, i) => {
      A.drawFirefly(g, 620 + i * 70, 1050, 40, q[0], q[3] === 2, { t: q[2], i: q[1] });
      label((q[3] === 2 ? 'popped' : q[3] ? 'leave' : 'glow ' + q[0]), 620 + i * 70, 1110, 10);
    });
    [0, 0.5, 1].forEach((p, i) => { g.save(); g.translate(1190 + i * 40, 1140); A.drawGhostHand(g, 50, p); g.restore(); });
    g.fillStyle = DARK; g.fillRect(560, 1130, 560, 60); [0, 1, 2, 3].forEach(i => A.drawFirefly(g, 620 + i * 120, 1160, 26, 1, false, { t: i * 0.07, i })); label('butterflies on dark', 1030, 1165, 12, '#F6E7CC');
    // Talk-time icons
    bgRect(0, 1200, 1300, 440, '#F4F1E8');
    const icons = [{ kind: 'number', n: 3 }, { kind: 'number', n: 5 }, { kind: 'number', n: 9 }, { kind: 'color', color: 'green' }, { kind: 'size', big: true, color: 'blue' }, { kind: 'size', big: false, color: 'blue' }]
      .concat(A.ANIMALS.map(a => ({ kind: 'sound', animal: a })))
      .concat([{ kind: 'letter', text: 'B' }, { kind: 'big' }, { kind: 'drum', color: 'purple' }, { kind: 'dots', n: 4 }, { kind: 'animal', animal: 'cat' }, { kind: 'shape', shape: 'star', color: 'orange' }]);
    icons.forEach((t, i) => {
      const x = 75 + (i % 9) * 140, y = 1275 + Math.floor(i / 9) * 140;
      g.fillStyle = '#FFFFFF'; g.fillRect(x - 60, y - 60, 120, 120); g.strokeStyle = 'rgba(80,120,200,0.4)'; g.strokeRect(x - 50, y - 50, 100, 100);
      g.save(); g.translate(x, y); A.drawIcon(g, t, 100); g.restore();
      label(t.kind + (t.n ? ' ' + t.n : '') + (t.animal ? ' ' + t.animal : '') + (t.big != null ? (t.big ? ' big' : ' small') : ''), x, y + 72, 11);
    });
  }
  return cv.toDataURL('image/png');
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const all = ['all_sky', 'all_grass', 'all_dark', 'mush_2x', 'animals_2x', 'states', 'small', 'cvd', 'stumps', 'misc'];
  const names = process.argv.slice(2).length ? process.argv.slice(2) : all;
  // old kitchen-era sheets
  ['drum_all_wall.png', 'drum_pots_2x.png', 'props_shelves.png'].forEach(f => { try { fs.unlinkSync(path.join(OUT, f)); } catch (e) { /* gone */ } });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.setContent('<!doctype html><html><body></body></html>');
  await page.addScriptTag({ content: ART });
  for (const name of names) {
    const url = await page.evaluate(pageSheet, { name });
    const file = path.join(OUT, (name === 'stumps' || name === 'misc' ? 'props_' : 'drum_') + name + '.png');
    fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
    // keep docs/art small: quantize to a 256-colour palette when Pillow is available (flat cartoon art survives it well)
    if (!process.env.NOQ) spawnSync('python3', ['-c', 'import sys\nfrom PIL import Image\nim = Image.open(sys.argv[1]).convert("RGB")\nim.quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(sys.argv[1], optimize=True)', file], { stdio: 'ignore' });
    console.log('wrote', path.relative(ROOT, file), (fs.statSync(file).size / 1024).toFixed(0) + ' KB');
  }
  await browser.close();
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
