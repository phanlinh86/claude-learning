// Mumu's Cloud Puzzle — contact sheets for PC.PuzzleArt (game/js/puzzle_art.js) → docs/art/puzzle_*.png
// Usage: node tools/puzzle_sheet.js [name ...]
//   puzzle_pieces.png        every kind × colour / obj / shape / n / animal / glyph at in-game size (112): piece | its shadow
//                            (rows cycle cream paper / cloud lane / pale sky / dark cells; the faint blue box = pieceBox)
//   puzzle_<group>_3x.png    objects, colors, shapes, eggs (raindrops), dots, animals, glyphs at 3× (336), piece above its
//                            shadow, cells cycling light / cloud / sky / dark backgrounds
//   puzzle_opts.png          opt states: lift, glow, dim, count, alive, shadow glow / alpha, big & small
//   puzzle_board_<scene>.png the scene × 4 moods (sunny, breezy, rain, rainbow) in the cloud frame on its cloud pillar,
//                            3 shadows + 1 piece
//   puzzle_train.png         the balloon tug + cloud puffs × 4 moods (1 and 2 puffs, pieces standing in the fluff + fluff
//                            tufts in front, a fluff puff), and a balloon close-up
//   puzzle_cloud.png         giant bamboo shoot open 0 → 1, bamboo patch (3 kinds × grow stages incl. overshoot), seed,
//                            baby sky whale peeking, bubbles, icons, ghost hand
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs/art');
const ART = fs.readFileSync(path.join(ROOT, 'game/js/puzzle_art.js'), 'utf8');

function pageSheet({ name }) {
  const A = window.PC.PuzzleArt;
  const COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
  const MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
  const ITEM = 112;
  const cv = document.createElement('canvas'), g = cv.getContext('2d');
  function size(w, h, bg) { cv.width = w; cv.height = h; g.fillStyle = bg || '#F4EFE6'; g.fillRect(0, 0, w, h); }
  function label(t, x, y, s, col) { g.save(); g.font = '700 ' + (s || 13) + 'px ' + A.FONT; g.fillStyle = col || '#4A4237'; g.textAlign = 'center'; g.fillText(t, x, y); g.restore(); }
  function box(t, x, y, sz) { const b = A.pieceBox(t, sz); g.save(); g.strokeStyle = 'rgba(80,120,200,0.35)'; g.setLineDash([4, 4]); g.lineWidth = 1; g.strokeRect(x - b.w / 2, y - b.h / 2, b.w, b.h); g.restore(); }
  function piece(t, x, y, sz, opt) { g.save(); g.translate(x, y); A.drawPiece(g, t, sz, opt || {}); g.restore(); }
  function shadow(t, x, y, sz, opt) { g.save(); g.translate(x, y); A.drawShadow(g, t, sz, opt || {}); g.restore(); }
  const BGS = ['#FBF5E8', '#EEE8F3', '#DCEBF6', '#4A4652'];   // cream paper / cloud lane / pale sky / dark (contrast check)
  function cellBg(x, y, w, h, i) { g.fillStyle = BGS[i % 4]; g.fillRect(x, y, w, h); }
  const G = {
    objects: [].concat(...A.OBJECTS.map((o, i) => [{ kind: 'obj', obj: o, color: COLORS[i % 7] }, { kind: 'obj', obj: o, color: COLORS[(i + 3) % 7] }])),
    colors: [].concat(...A.OBJECTS.map(o => COLORS.map(c => ({ kind: 'obj', obj: o, color: c })))),
    shapes: A.SHAPES.map((s, i) => ({ kind: 'shape', shape: s, color: COLORS[i % 7] })),
    eggs: [1, 2, 3, 4, 5].map(n => ({ kind: 'eggs', n })),
    dots: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => ({ kind: 'dots', n })),
    animals: A.ANIMALS.map(a => ({ kind: 'animal', animal: a })),
    glyphs: ['A', 'B', 'M', 'b', 'g', 'Đ', '7', '9', '12', '20'].map((t, i) => ({ kind: 'glyph', text: t, color: i % 3 === 2 ? undefined : COLORS[i % 7] }))
  };
  const lab = t => t.obj ? t.obj + ' ' + t.color : t.shape || (t.n != null ? t.kind + ' ' + t.n : t.animal || (t.text != null ? '"' + t.text + '"' : t.kind));

  if (name === 'pieces') {
    const rows = ['colors', 'shapes', 'eggs', 'dots', 'animals', 'glyphs'];
    const cw = 290, chh = 160, cols = 7;
    let cells = []; rows.forEach(r => { G[r].forEach(t => cells.push(t)); while (cells.length % cols) cells.push(null); });
    size(cw * cols, chh * (cells.length / cols) + 10);
    cells.forEach((t, i) => {
      if (!t) return;
      const x = cw * (i % cols), y = chh * Math.floor(i / cols);
      cellBg(x + 2, y + 2, cw - 4, chh - 4, Math.floor(i / cols));
      box(t, x + 72, y + 72, ITEM); piece(t, x + 72, y + 72, ITEM, { season: 0 });
      shadow(t, x + 215, y + 72, ITEM);
      label(lab(t), x + cw / 2, y + chh - 8, 12, Math.floor(i / cols) % 4 === 3 ? '#F4EFE6' : null);
    });
  } else if (/_3x$/.test(name)) {
    const list = G[name.replace('_3x', '')], S = ITEM * 3, cw = 380, chh = 760, cols = Math.min(name === 'objects_3x' ? 8 : 5, list.length);
    size(cw * cols, chh * Math.ceil(list.length / cols));
    list.forEach((t, i) => {
      const x = cw * (i % cols) + cw / 2, y = chh * Math.floor(i / cols);
      cellBg(x - cw / 2 + 3, y + 3, cw - 6, chh - 6, i);
      box(t, x, y + 190, S); piece(t, x, y + 190, S, {});
      shadow(t, x, y + 540, S);
      label(lab(t), x, y + chh - 14, 18, i % 4 === 3 ? '#F4EFE6' : null);
    });
  } else if (name === 'opts') {
    const cases = [
      [{ kind: 'obj', obj: 'can', color: 'red' }, { lift: 1 }, 'lift 1'], [{ kind: 'obj', obj: 'kite', color: 'blue' }, { glow: 1 }, 'glow 1'],
      [{ kind: 'animal', animal: 'butterfly' }, { glow: 1, lift: 1 }, 'glow+lift'], [{ kind: 'obj', obj: 'boot', color: 'green' }, { dim: 1 }, 'dim 1'],
      [{ kind: 'eggs', n: 4 }, { count: 2 }, 'drops count 2'], [{ kind: 'eggs', n: 5 }, { count: 5 }, 'drops count 5'], [{ kind: 'dots', n: 7 }, { count: 4 }, 'dots count 4'],
      [{ kind: 'obj', obj: 'bucket', color: 'yellow' }, { alive: 1, t: 0.3 }, 'alive bucket'], [{ kind: 'obj', obj: 'pinwheel', color: 'purple' }, { alive: 1, t: 0.2 }, 'alive pinwheel'],
      [{ kind: 'obj', obj: 'lantern', color: 'pink' }, { alive: 1, t: 0.3 }, 'alive lantern'], [{ kind: 'shape', shape: 'star', color: 'yellow' }, { alive: 1 }, 'alive star'],
      [{ kind: 'obj', obj: 'umbrella', color: 'orange' }, { alive: 1, t: 0.2 }, 'alive umbrella'], [{ kind: 'animal', animal: 'owl' }, { alive: 1, t: 0.1 }, 'alive owl'],
      [{ kind: 'animal', animal: 'bird' }, { alive: 1, t: 0.25 }, 'alive bird'], [{ kind: 'animal', animal: 'cat' }, { alive: 1, t: 0.2 }, 'alive cat'],
      [{ kind: 'animal', animal: 'turtle' }, { alive: 1, t: 0.2 }, 'alive turtle'], [{ kind: 'eggs', n: 3 }, { alive: 1, t: 0.15 }, 'alive drops'],
      [{ kind: 'glyph', text: 'C', color: 'red' }, { alive: 1 }, 'alive glyph']
    ];
    const cw = 200, chh = 200, cols = 9;
    size(cw * cols, chh * 3 + 230);
    cases.forEach(([t, o, l], i) => { const x = cw * (i % cols) + cw / 2, y = chh * Math.floor(i / cols) + 90; cellBg(x - cw / 2 + 2, y - 88, cw - 4, chh - 4, i); piece(t, x, y, ITEM, o); label(l, x, y + 96, 12, i % 4 === 3 ? '#F4EFE6' : null); });
    const y = chh * 2 + 100, sh = [[{ kind: 'obj', obj: 'pinwheel', color: 'red' }, { glow: 1 }, 'shadow glow 1'], [{ kind: 'animal', animal: 'owl' }, { glow: 0.5 }, 'glow .5'],
      [{ kind: 'shape', shape: 'heart' }, { alpha: 0.5 }, 'alpha .5'], [{ kind: 'glyph', text: 'K' }, { glow: 1 }, 'glyph glow']];
    sh.forEach(([t, o, l], i) => { const x = cw * i + cw / 2; cellBg(x - cw / 2 + 2, y - 88, cw - 4, chh - 4, i); shadow(t, x, y, ITEM, o); label(l, x, y + 96, 12, i % 4 === 3 ? '#F4EFE6' : null); });
    const bt = { kind: 'obj', obj: 'birdhouse', color: 'blue' };
    cellBg(cw * 4 + 2, y - 88, cw * 5 - 4, chh + 120, 1);
    shadow(bt, cw * 5, y + 30, ITEM * 1.35); shadow(bt, cw * 6.4, y + 30, ITEM * 0.9); piece(bt, cw * 7.6, y + 30, ITEM * 1.35); piece(bt, cw * 8.6, y + 30, ITEM * 0.9);
    label('big & small (×1.35 / ×0.9): shadows | pieces', cw * 6.5, y + 160, 13);
  } else if (/^board_/.test(name)) {
    const scene = name.replace('board_', ''), bw = 800, bh = 460, F = 22, pad = 60, cellH = bh + 2 * pad + 150;
    { const sk = g.createLinearGradient(0, 0, 0, cellH * 2); sk.addColorStop(0, '#CFE6F5'); sk.addColorStop(1, '#F4EEF6'); cv.width = (bw + 2 * pad) * 2; cv.height = cellH * 2; g.fillStyle = sk; g.fillRect(0, 0, cv.width, cv.height); }
    const PIECES = {
      castle: [{ kind: 'obj', obj: 'bucket', color: 'red' }, { kind: 'obj', obj: 'kite', color: 'blue' }, { kind: 'obj', obj: 'lantern', color: 'yellow' }, { kind: 'obj', obj: 'pinwheel', color: 'green' }],
      village: [{ kind: 'shape', shape: 'triangle', color: 'blue' }, { kind: 'shape', shape: 'star', color: 'yellow' }, { kind: 'shape', shape: 'oval', color: 'orange' }, { kind: 'shape', shape: 'heart', color: 'red' }],
      raingarden: [{ kind: 'eggs', n: 2 }, { kind: 'eggs', n: 3 }, { kind: 'eggs', n: 5 }, { kind: 'eggs', n: 4 }],
      meadow: [{ kind: 'animal', animal: 'owl' }, { kind: 'animal', animal: 'cat' }, { kind: 'animal', animal: 'bird' }, { kind: 'animal', animal: 'turtle' }],
      bridge: [{ kind: 'glyph', text: 'A', color: 'red' }, { kind: 'glyph', text: 'M' }, { kind: 'glyph', text: '7', color: 'purple' }, { kind: 'glyph', text: 'S', color: 'orange' }],
      hill: [{ kind: 'obj', obj: 'umbrella', color: 'orange' }, { kind: 'obj', obj: 'umbrella', color: 'orange', small: 1 }, { kind: 'obj', obj: 'can', color: 'purple' }, { kind: 'obj', obj: 'boot', color: 'pink' }]
    }[scene];
    for (let s = 0; s < 4; s++) {
      const ox = (s % 2) * (bw + 2 * pad) + pad, oy = Math.floor(s / 2) * cellH + pad;
      g.save(); g.translate(ox, oy); A.drawEaselLegs(g, { w: bw, h: bh, frame: F, ground: bh + 120 }); A.drawBoard(g, { w: bw, h: bh, r: 26 }, scene, s, { t: 2 + s * 3, frame: F, alive: 0, shine: s === 1 ? 0.45 : 0 }); g.restore();
      const spots = [[0.25, 0.4], [0.52, 0.66], [0.72, 0.3], [0.4, 0.22]];
      PIECES.forEach((t, i) => {
        const sz = t.small ? ITEM * 0.9 : scene === 'hill' && i === 0 ? ITEM * 1.35 : ITEM, th = Object.assign({}, t); delete th.small;
        const x = ox + spots[i][0] * bw, y = oy + spots[i][1] * bh;
        if (i < 3) shadow(th, x, y, sz, { glow: i === 2 && s === 2 ? 0.8 : 0 }); else piece(th, x, y, sz, { season: s });
      });
      label(scene + ' — ' + MOODS[s] + (s === 1 ? ' (shine .45)' : s === 2 ? ' (3rd shadow glow)' : ''), ox + bw / 2, oy + bh + 150, 15);
    }
  } else if (name === 'train') {
    // trains as world.js lays them out: item 112, tractor 0.95 × item at the right, one wagon per ≤ 3 pieces; pieces stand in the hay
    size(2400, 1900, '#DCEBF6');
    const hang = [{ kind: 'eggs', n: 5 }, { kind: 'dots', n: 12 }, { kind: 'glyph', text: '20', color: 'blue' }, { kind: 'glyph', text: '9', color: 'red' }, { kind: 'obj', obj: 'pinwheel', color: 'red' }, { kind: 'animal', animal: 'owl' }];
    for (let s = 0; s < 4; s++) {
      const X0 = 30 + (s % 2) * 1190, Y0 = 20 + Math.floor(s / 2) * 640, n = s % 2 ? 6 : 3, gy = Y0 + 520, y = gy - 58, tw = ITEM * 0.95, th = tw * 0.92;
      g.fillStyle = ['#D3E9F6', '#DCEEF4', '#CBCFDD', '#DCEDF6'][s]; g.fillRect(X0 - 10, Y0, 1160, 600);
      g.fillStyle = '#FBF7F0'; g.fillRect(X0 - 10, gy - 30, 1160, 30); g.fillStyle = '#EEE8F3'; g.fillRect(X0 - 10, gy, 1160, 74);
      const nw = Math.ceil(n / 3), wl = ITEM * 1.3 * 3, wagons = [];
      for (let i = 0; i < nw; i++) wagons.push({ x0: X0 + 20 + i * (wl + 26), x1: X0 + 20 + i * (wl + 26) + wl });
      const tx = wagons[nw - 1].x1 + 24, bob = s === 1 ? 5 : 0;
      const line = { row: s, x0: wagons[0].x0, x1: wagons[nw - 1].x1, y, groundY: gy, ox: 0, vx: s === 1 ? 200 : 0, bob, wheelA: s * 0.7, wagons, tractor: { x: tx, y: gy - th, w: tw, h: th, dir: 1 }, a: 1 };
      A.drawTrain(g, line, s, 1 + s);
      wagons.forEach((wg, wi) => {
        for (let k = 0; k < 3 && wi * 3 + k < n; k++) {
          const t = hang[(wi * 3 + k) % hang.length], b = A.pieceBox(t, ITEM), x = wg.x0 + (wg.x1 - wg.x0) * (k + 0.5) / 3, by = y + bob;
          const rot = (k - 1) * 0.08 * (s === 1 ? 2 : 1);
          g.save(); g.translate(x, by + b.w * 0.06); g.rotate(rot); g.translate(0, -b.h / 2); A.drawPiece(g, t, ITEM, { season: s, glow: wi === 0 && k === 1 ? 0.6 : 0 }); g.restore();
          A.drawHayFront(g, x, by, b.w, s === 3 && k === 0 ? 0.8 : 0, s, 1 + k);
        }
      });
      label('convoy — ' + MOODS[s] + ' (' + nw + ' puff' + (nw > 1 ? 's' : '') + (s === 1 ? ', bob 5, drifting in' : '') + (s === 3 ? ', fluff puff on the 1st' : '') + ')', X0 + 570, Y0 + 590, 15);
    }
    // a balloon close-up at 3×
    g.save(); A.drawTrain(g, { x0: 0, x1: 0, y: 1800, groundY: 1836, wagons: [], tractor: { x: 1000, y: 1560, w: 300, h: 276 }, a: 1 }, 0, 0.4); g.restore();
  } else if (name === 'cloud') {
    size(1800, 1560, '#DCEBF6');
    g.fillStyle = '#FBF7F0'; g.fillRect(0, 360, 1800, 60); g.fillRect(0, 540, 1100, 30); g.fillRect(0, 670, 1100, 30); g.fillRect(0, 800, 1100, 30);
    [0, 0.15, 0.3, 0.45, 0.6, 0.7, 0.85, 1].forEach((o, i) => { const x = 120 + i * 215, y = 360; g.save(); g.translate(x, y); A.drawBloom(g, 150, o, 1.2 + i * 0.4); g.restore(); label('shoot open ' + o, x, y + 30, 13); });
    [0, 1, 2].forEach(k => {
      [0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 1, 1.2, 1.32].forEach((gr, i) => {
        const x = 80 + i * 120, y = 540 + k * 130;
        g.save(); g.translate(x, y); A.drawFlower(g, 90, k, 'red', gr, i * 0.7); g.restore();
        if (k === 2) label('grow ' + gr, x, y + 40, 11);
      });
      label(['bamboo cluster', 'stalk + blossom', 'young shoot'][k], 1150, 540 + k * 130 - 30, 13);
    });
    [[8, 0], [14, 0.5], [22, 1]].forEach(([r, t], i) => { const x = 1300 + i * 160, y = 560; g.save(); g.translate(x, y); g.rotate(-0.4); A.drawSeed(g, r, t); g.restore(); label('seed r' + r, x, y + 50, 12); });
    [0.15, 0.4, 0.7, 1].forEach((a, i) => { const x = 1270 + i * 140, y = 760; g.save(); g.translate(x, y); A.drawFish(g, 70, a); g.restore(); label('whale a ' + a, x, y + 50, 12); });
    [0, 0, 0.2, 0.45, 0.7, 0.9].forEach((p, i) => { g.save(); g.translate(90 + i * 150, 1010); A.drawBubble(g, i === 1 ? 26 : 44, { pop: p, t: i, mud: i === 1 || i >= 4 }); g.restore(); label('pop ' + p + (i === 1 || i >= 4 ? ' mud' : ''), 90 + i * 150, 1086, 12); });
    [0, 0.5, 1].forEach((p, i) => { const x = 1100 + i * 200, y = 950; g.fillStyle = '#FBF5E8'; g.fillRect(x - 90, y - 50, 180, 200); g.save(); g.translate(x, y); A.drawGhostHand(g, 110, p); g.restore(); g.fillStyle = '#E84A4A'; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); label('press ' + p, x, y + 140, 12); });
    const icons = [{ kind: 'number', n: 3 }, { kind: 'number', n: 12 }, { kind: 'letter', text: 'Ă' }, ...COLORS.map(c => ({ kind: 'color', color: c })),
      { kind: 'size', big: true, obj: 'can', color: 'red' }, { kind: 'size', big: false, obj: 'can', color: 'red' }, { kind: 'size', big: true, animal: 'duck' }, { kind: 'size', big: false, animal: 'duck' },
      { kind: 'obj', obj: 'pinwheel', color: 'green' }, { kind: 'shape', shape: 'rect', color: 'purple' }, { kind: 'eggs', n: 3 }, { kind: 'dots', n: 9 }, { kind: 'animal', animal: 'bee' }, { kind: 'glyph', text: 'q' }, { kind: 'nope' }];
    icons.forEach((t, i) => {
      const x = 80 + (i % 11) * 150, y = 1230 + Math.floor(i / 11) * 170;
      g.fillStyle = '#FFFFFF'; g.fillRect(x - 60, y - 60, 120, 120); g.strokeStyle = 'rgba(80,120,200,0.35)'; g.strokeRect(x - 60, y - 60, 120, 120);
      g.save(); g.translate(x, y); A.drawIcon(g, t, 120); g.restore();
      label(t.kind + (t.n != null ? ' ' + t.n : t.color ? ' ' + t.color : t.big != null ? (t.big ? ' big' : ' small') : ''), x, y + 78, 11);
    });
  }
  return cv.toDataURL('image/png');
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.setContent('<html><body style="margin:0"></body></html>');
  await p.addScriptTag({ content: ART });
  const all = ['pieces', 'objects_3x', 'shapes_3x', 'eggs_3x', 'dots_3x', 'animals_3x', 'glyphs_3x', 'opts', 'train', 'cloud',
    'board_castle', 'board_village', 'board_raingarden', 'board_meadow', 'board_hill', 'board_bridge'];
  const names = process.argv.slice(2).length ? process.argv.slice(2) : all;
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  for (const name of names) {
    const t0 = Date.now();
    const url = await p.evaluate(pageSheet, { name });
    const f = path.join(OUT, 'puzzle_' + name + '.png');
    fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64'));
    console.log('wrote', path.relative(ROOT, f), (Date.now() - t0) + ' ms');
  }
  await b.close();
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
