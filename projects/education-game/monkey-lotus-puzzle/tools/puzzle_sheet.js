// Tibu's Lotus Pond Puzzle — contact sheets for LP.PuzzleArt (game/js/puzzle_art.js) → docs/art/puzzle_*.png
// Usage: node tools/puzzle_sheet.js [name ...]
//   puzzle_pieces.png        every kind × colour / obj / shape / n / animal / glyph at in-game size (112): piece | its hole
//                            (rows cycle cream painting / teak / jade-teal pond water / dark cells; the faint blue box = pieceBox)
//   puzzle_<group>_3x.png    objects, colors, shapes, eggs (mangoes), dots, animals, glyphs at 3× (336), piece above its hole
//   puzzle_opts.png          opt states: lift, glow, dim, count, alive, shadow glow / alpha, big & small
//   puzzle_board_<scene>.png the scene × 4 seasons (spring, summer, autumn, winter) in the teak frame on its bamboo poles in
//                            the shallows, 3 holes + 1 piece
//   puzzle_pond.png          pond rows × 4 seasons on #9FCFC4 water: mossy rock + reeds (lid / jolt), pieces standing on
//                            floating leaves (one lifted with a ripple front), + rock close-ups (lid 0 / 0.5 / 1, jolt)
//   puzzle_leaves.png        drawLeaf at in-game size and 3×: unfurl 0 / 0.25 / 0.5 / 0.75 / 1, sinking 0.3 / 0.7, rocking,
//                            every season; drawHayFront ripple stages
//   puzzle_finale.png        the giant lotus open 0 → 1, the lotus bank (3 kinds × grow stages incl. overshoot), firefly,
//                            koi peeking, bubbles, icons, ghost hand
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs/art');
const ART = fs.readFileSync(path.join(ROOT, 'game/js/puzzle_art.js'), 'utf8');

function pageSheet({ name }) {
  const A = window.LP.PuzzleArt;
  const COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
  const MOODS = ['spring', 'summer', 'autumn', 'winter'];
  const WATER = '#9FCFC4', WATER_D = '#7DB8B0';
  const ITEM = 112;
  const cv = document.createElement('canvas'), g = cv.getContext('2d');
  function size(w, h, bg) { cv.width = w; cv.height = h; g.fillStyle = bg || '#F4EFE6'; g.fillRect(0, 0, w, h); }
  function label(t, x, y, s, col) { g.save(); g.font = '700 ' + (s || 13) + 'px ' + A.FONT; g.fillStyle = col || '#4A4237'; g.textAlign = 'center'; g.fillText(t, x, y); g.restore(); }
  function box(t, x, y, sz) { const b = A.pieceBox(t, sz); g.save(); g.strokeStyle = 'rgba(80,120,200,0.35)'; g.setLineDash([4, 4]); g.lineWidth = 1; g.strokeRect(x - b.w / 2, y - b.h / 2, b.w, b.h); g.restore(); }
  function piece(t, x, y, sz, opt) { g.save(); g.translate(x, y); A.drawPiece(g, t, sz, opt || {}); g.restore(); }
  function shadow(t, x, y, sz, opt) { g.save(); g.translate(x, y); A.drawShadow(g, t, sz, opt || {}); g.restore(); }
  const BGS = ['#FBF5E8', '#C99A68', '#9FCFC4', '#4A4652'];   // cream painting / teak frame / pond water / dark (contrast check)
  function cellBg(x, y, w, h, i) { g.fillStyle = BGS[i % 4]; g.fillRect(x, y, w, h); }
  const G = {
    objects: [].concat(...[0, 1, 2].map(k => A.OBJECTS.map((o, i) => ({ kind: 'obj', obj: o, color: COLORS[(i + 2 * k) % 7] })))),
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
      [{ kind: 'obj', obj: 'lantern', color: 'red' }, { lift: 1 }, 'lift 1'], [{ kind: 'obj', obj: 'kite', color: 'blue' }, { glow: 1 }, 'glow 1'],
      [{ kind: 'animal', animal: 'butterfly' }, { glow: 1, lift: 1 }, 'glow+lift'], [{ kind: 'obj', obj: 'drum', color: 'green' }, { dim: 1 }, 'dim 1'],
      [{ kind: 'eggs', n: 4 }, { count: 2 }, 'mangoes count 2'], [{ kind: 'eggs', n: 5 }, { count: 5 }, 'mangoes count 5'], [{ kind: 'dots', n: 7 }, { count: 4 }, 'dots count 4'],
      [{ kind: 'obj', obj: 'bucket', color: 'yellow' }, { alive: 1, t: 0.3 }, 'alive bucket'], [{ kind: 'obj', obj: 'top', color: 'purple' }, { alive: 1, t: 0.2 }, 'alive top'],
      [{ kind: 'obj', obj: 'lantern', color: 'pink' }, { alive: 1, t: 0.3 }, 'alive lantern'], [{ kind: 'shape', shape: 'star', color: 'yellow' }, { alive: 1 }, 'alive star'],
      [{ kind: 'obj', obj: 'umbrella', color: 'orange' }, { alive: 1, t: 0.2 }, 'alive umbrella'], [{ kind: 'animal', animal: 'owl' }, { alive: 1, t: 0.1 }, 'alive owl'],
      [{ kind: 'animal', animal: 'parrot' }, { alive: 1, t: 0.25 }, 'alive parrot'], [{ kind: 'animal', animal: 'tiger' }, { alive: 1, t: 0.2 }, 'alive tiger'],
      [{ kind: 'animal', animal: 'elephant' }, { alive: 1, t: 0.2 }, 'alive elephant'], [{ kind: 'eggs', n: 3 }, { alive: 1, t: 0.15 }, 'alive mangoes'],
      [{ kind: 'glyph', text: 'C', color: 'red' }, { alive: 1 }, 'alive glyph']
    ];
    const cw = 200, chh = 200, cols = 9;
    size(cw * cols, chh * 3 + 230);
    cases.forEach(([t, o, l], i) => { const x = cw * (i % cols) + cw / 2, y = chh * Math.floor(i / cols) + 90; cellBg(x - cw / 2 + 2, y - 88, cw - 4, chh - 4, i); piece(t, x, y, ITEM, o); label(l, x, y + 96, 12, i % 4 === 3 ? '#F4EFE6' : null); });
    const y = chh * 2 + 100, sh = [[{ kind: 'obj', obj: 'boat', color: 'red' }, { glow: 1 }, 'shadow glow 1'], [{ kind: 'animal', animal: 'owl' }, { glow: 0.5 }, 'glow .5'],
      [{ kind: 'shape', shape: 'heart' }, { alpha: 0.5 }, 'alpha .5'], [{ kind: 'glyph', text: 'K' }, { glow: 1 }, 'glyph glow']];
    sh.forEach(([t, o, l], i) => { const x = cw * i + cw / 2; cellBg(x - cw / 2 + 2, y - 88, cw - 4, chh - 4, i); shadow(t, x, y, ITEM, o); label(l, x, y + 96, 12, i % 4 === 3 ? '#F4EFE6' : null); });
    const bt = { kind: 'obj', obj: 'ball', color: 'blue' };
    cellBg(cw * 4 + 2, y - 88, cw * 5 - 4, chh + 120, 1);
    shadow(bt, cw * 5, y + 30, ITEM * 1.35); shadow(bt, cw * 6.4, y + 30, ITEM * 0.9); piece(bt, cw * 7.6, y + 30, ITEM * 1.35); piece(bt, cw * 8.6, y + 30, ITEM * 0.9);
    label('big & small (×1.35 / ×0.9): shadows | pieces', cw * 6.5, y + 160, 13);
  } else if (/^board_/.test(name)) {
    const scene = name.replace('board_', ''), bw = 800, bh = 460, F = 22, pad = 60, gnd = bh + 120, cellH = bh + 2 * pad + 170;
    cv.width = (bw + 2 * pad) * 2; cv.height = cellH * 2; g.fillStyle = '#E7EFE4'; g.fillRect(0, 0, cv.width, cv.height);
    const PIECES = {
      riverbank: [{ kind: 'obj', obj: 'lantern', color: 'red' }, { kind: 'obj', obj: 'kite', color: 'blue' }, { kind: 'obj', obj: 'drum', color: 'yellow' }, { kind: 'obj', obj: 'ball', color: 'green' }],
      temple: [{ kind: 'shape', shape: 'triangle', color: 'blue' }, { kind: 'shape', shape: 'star', color: 'yellow' }, { kind: 'shape', shape: 'oval', color: 'orange' }, { kind: 'shape', shape: 'heart', color: 'red' }],
      mangotree: [{ kind: 'eggs', n: 2 }, { kind: 'eggs', n: 3 }, { kind: 'eggs', n: 5 }, { kind: 'eggs', n: 4 }],
      waterfall: [{ kind: 'animal', animal: 'owl' }, { kind: 'animal', animal: 'tiger' }, { kind: 'animal', animal: 'parrot' }, { kind: 'animal', animal: 'elephant' }],
      vinewall: [{ kind: 'glyph', text: 'A', color: 'red' }, { kind: 'glyph', text: 'M' }, { kind: 'glyph', text: '7', color: 'purple' }, { kind: 'glyph', text: 'S', color: 'orange' }],
      treehouse: [{ kind: 'obj', obj: 'boat', color: 'orange' }, { kind: 'obj', obj: 'boat', color: 'orange', small: 1 }, { kind: 'obj', obj: 'top', color: 'purple' }, { kind: 'obj', obj: 'umbrella', color: 'pink' }]
    }[scene];
    for (let s = 0; s < 4; s++) {
      const ox = (s % 2) * (bw + 2 * pad) + pad, oy = Math.floor(s / 2) * cellH + pad;
      const wy = oy + gnd; const wg = g.createLinearGradient(0, wy, 0, wy + 140); wg.addColorStop(0, WATER); wg.addColorStop(1, WATER_D);
      g.fillStyle = wg; g.fillRect(ox - pad, wy, bw + 2 * pad, 140);
      g.save(); g.translate(ox, oy); A.drawEaselLegs(g, { w: bw, h: bh, frame: F, ground: gnd }); A.drawBoard(g, { w: bw, h: bh, r: 26 }, scene, s, { t: 2 + s * 3, frame: F, alive: 0, shine: s === 1 ? 0.45 : 0 }); g.restore();
      const spots = [[0.25, 0.4], [0.52, 0.66], [0.72, 0.3], [0.4, 0.22]];
      PIECES.forEach((t, i) => {
        const sz = t.small ? ITEM * 0.9 : scene === 'treehouse' && i === 0 ? ITEM * 1.35 : ITEM, th = Object.assign({}, t); delete th.small;
        const x = ox + spots[i][0] * bw, y = oy + spots[i][1] * bh;
        if (i < 3) shadow(th, x, y, sz, { glow: i === 2 && s === 2 ? 0.8 : 0 }); else piece(th, x, y, sz, { season: s });
      });
      label(scene + ' — ' + MOODS[s] + (s === 1 ? ' (shine .45)' : s === 2 ? ' (3rd hole glow)' : ''), ox + bw / 2, oy + bh + 160, 15);
    }
  } else if (name === 'pond') {
    // rows as world.js lays them out: item 112, the rock box 0.95 × item at the right; pieces stand on floating leaves (1.15 × item)
    size(2400, 1720, '#E7EFE4');
    const hang = [{ kind: 'eggs', n: 5 }, { kind: 'obj', obj: 'lantern', color: 'red' }, { kind: 'animal', animal: 'elephant' }, { kind: 'dots', n: 7 }, { kind: 'obj', obj: 'top', color: 'green' }, { kind: 'animal', animal: 'parrot' }];
    const lids = [0, 0.5, 1, 1.2], jolts = [0, 0.6, 0, -0.4];
    for (let s = 0; s < 4; s++) {
      const X0 = 30 + (s % 2) * 1190, Y0 = 20 + Math.floor(s / 2) * 560, n = s % 2 ? 5 : 3, y = Y0 + 400, tw = ITEM * 0.95, th = tw * 0.82;
      g.fillStyle = ['#EAF2E4', '#F4F1DC', '#DCE2DA', '#EEF2F1'][s]; g.fillRect(X0 - 10, Y0, 1160, 530);
      const wg = g.createLinearGradient(0, y - 40, 0, Y0 + 530); wg.addColorStop(0, WATER); wg.addColorStop(1, WATER_D); g.fillStyle = wg; g.fillRect(X0 - 10, y - 40, 1160, Y0 + 530 - y + 40);
      const lw = ITEM * 1.25 * n, wagons = [{ x0: X0 + 20, x1: X0 + 20 + lw }];
      const tx = wagons[0].x1 + 24;
      const line = { row: s, x0: wagons[0].x0, x1: wagons[0].x1, y, groundY: y, ox: 0, wagons, tractor: { x: tx, y: y - th, w: tw, h: th, dir: 1 }, lid: lids[s], jolt: jolts[s], a: 1 };
      A.drawTrain(g, line, s, 1 + s);
      for (let k = 0; k < n; k++) {
        const t = hang[(k + s) % hang.length], b = A.pieceBox(t, ITEM), x = wagons[0].x0 + lw * (k + 0.5) / n, bob = Math.sin(k * 1.7 + s) * 2.5, by = y + bob;
        const lifted = s === 1 && k === 0;
        A.drawLeaf(g, x, by, ITEM * 1.15, 1, 0, Math.sin(k + s) * 0.06, s, 1 + k);
        if (!lifted) { g.save(); g.translate(x, by); g.rotate((k - 1) * 0.04); g.translate(0, -b.h / 2); A.drawPiece(g, t, ITEM, { season: s, glow: k === 1 && s === 0 ? 0.6 : 0 }); g.restore(); }
        else { g.save(); g.translate(x, by - 150); A.drawPiece(g, t, ITEM, { season: s, lift: 1 }); g.restore(); A.drawHayFront(g, x, by, b.w, 0.7, s, 1, b.h); }
      }
      label('row — ' + MOODS[s] + ' (reeds lid ' + lids[s] + ', jolt ' + jolts[s] + (s === 1 ? ', 1st piece lifted: ripple front' : '') + ')', X0 + 570, Y0 + 518, 15);
    }
    // rock close-ups at 2.5×: lid 0, 0.5, 1, squash, stretch
    [[0, 0], [0.5, 0], [1, 0], [0.3, 1], [0, -1]].forEach(([lid, jolt], i) => {
      const w = 270, h = w * 0.82, x = 80 + i * 470, yb = 1560;
      const wg = g.createLinearGradient(0, yb - 20, 0, yb + 120); wg.addColorStop(0, WATER); wg.addColorStop(1, WATER_D); g.fillStyle = wg; g.fillRect(x - 70, yb - 10, w + 140, 140);
      A.drawTrain(g, { x0: 0, x1: 0, y: yb, groundY: yb, wagons: [], tractor: { x, y: yb - h, w, h }, lid, jolt, a: 1, item: w / 0.95 }, i % 4, 0.4 + i);
      label('rock lid ' + lid + (jolt ? ' jolt ' + jolt : ''), x + w / 2, yb + 110, 15);
    });
  } else if (name === 'leaves') {
    size(2200, 1500, '#E7EFE4');
    const band = (y0, h, x0, w) => { const wg = g.createLinearGradient(0, y0, 0, y0 + h); wg.addColorStop(0, WATER); wg.addColorStop(1, WATER_D); g.fillStyle = wg; g.fillRect(x0 || 0, y0, w || 2200, h); };
    band(60, 200); band(330, 200);
    const LW = ITEM * 1.15;
    [0, 0.12, 0.25, 0.4, 0.55, 0.7, 0.85, 1].forEach((u, i) => { const x = 110 + i * 190; A.drawLeaf(g, x, 200, LW, u, 0, 0, 1, i * 0.3); label('unfurl ' + u, x, 248, 13); });
    [[0.3, 0], [0.6, 0], [0.85, 0], [0, 0.25], [0, -0.25]].forEach(([sk, rk], i) => { const x = 110 + i * 200; A.drawLeaf(g, x, 460, LW, 1, sk, rk, 1, 0); label(sk ? 'sink ' + sk : 'rock ' + rk, x, 518, 13); });
    [0.9, 0.6, 0.3, 0.1].forEach((hay, i) => { const x = 1180 + i * 250; A.drawLeaf(g, x, 460, LW, 1, 0, 0, 1, 0); A.drawHayFront(g, x, 460, ITEM * 0.9, hay, 1, 0, ITEM); label('ripple hay ' + hay, x, 518, 13); });
    // 3× close-ups per season (with a piece standing on the first two)
    for (let s = 0; s < 4; s++) {
      const x = 250 + s * 500, y = 1000; band(y - 60, 360, x - 240, 480);
      if (s === 0 || s === 3) { A.drawLeaf(g, x, y, LW * 3, 1, 0, 0, s, 1.3); }
      else { A.drawLeaf(g, x, y, LW * 3, 1, 0, 0, s, 1.3); const t = s === 1 ? { kind: 'obj', obj: 'bucket', color: 'blue' } : { kind: 'animal', animal: 'tiger' }, b = A.pieceBox(t, ITEM * 3); g.save(); g.translate(x, y); g.translate(0, -b.h / 2); A.drawPiece(g, t, ITEM * 3, { season: s }); g.restore(); }
      label('leaf 3× — ' + MOODS[s], x, y + 300, 16);
    }
    band(1340, 140, 1900, 300); A.drawLeaf(g, 2050, 1420, LW * 1.6, 0.3, 0, 0, 2, 0.2); label('cone 0.3', 2050, 1475, 13);
  } else if (name === 'finale') {
    size(1800, 1600, '#E7EFE4');
    const band = (y0, h, x0, w) => { const wg = g.createLinearGradient(0, y0, 0, y0 + h); wg.addColorStop(0, WATER); wg.addColorStop(1, WATER_D); g.fillStyle = wg; g.fillRect(x0 || 0, y0, w || 1800, h); };
    band(380, 70); band(560, 30, 0, 1100); band(690, 30, 0, 1100); band(820, 30, 0, 1100); band(560, 30, 1180, 620); band(770, 40, 1180, 620);
    [0, 0.15, 0.3, 0.45, 0.6, 0.7, 0.85, 1].forEach((o, i) => { const x = 120 + i * 215, y = 400; g.save(); g.translate(x, y); A.drawBloom(g, 150, o, 1.2 + i * 0.4); g.restore(); label('giant lotus ' + o, x, y + 45, 13); });
    [0, 1, 2].forEach(k => {
      [0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 1, 1.2, 1.32].forEach((gr, i) => {
        const x = 80 + i * 120, y = 570 + k * 130;
        g.save(); g.translate(x, y); A.drawFlower(g, 90, k, 'red', gr, i * 0.7); g.restore();
        if (k === 2) label('grow ' + gr, x, y + 40, 11);
      });
      label(['pink lotus', 'white water lily', 'reeds + cattail + dragonfly'][k], 1150, 570 + k * 130 - 40, 13);
    });
    [[8, 0], [15, 0.5], [22, 1]].forEach(([r, t], i) => { const x = 1300 + i * 160, y = 470 + 30; g.fillStyle = '#4A5A58'; g.fillRect(x - 70, y - 60, 140, 110); g.save(); g.translate(x, y); g.rotate(-0.4); A.drawSeed(g, r, t); g.restore(); label('firefly r' + r, x, y + 70, 12); });
    [0.15, 0.4, 0.7, 1].forEach((a, i) => { const x = 1270 + i * 140, y = 790; g.save(); g.translate(x, y); A.drawFish(g, 70, a); g.restore(); label('koi a ' + a, x, y + 50, 12); });
    [0, 0, 0.2, 0.45, 0.7, 0.9].forEach((p, i) => { g.save(); g.translate(90 + i * 150, 1010); A.drawBubble(g, i === 1 ? 26 : 44, { pop: p, t: i }); g.restore(); label('pop ' + p, 90 + i * 150, 1086, 12); });
    [0, 0.5, 1].forEach((p, i) => { const x = 1100 + i * 200, y = 950; g.fillStyle = '#FBF5E8'; g.fillRect(x - 90, y - 50, 180, 200); g.save(); g.translate(x, y); A.drawGhostHand(g, 110, p); g.restore(); g.fillStyle = '#E84A4A'; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); label('press ' + p, x, y + 140, 12); });
    const icons = [{ kind: 'number', n: 3 }, { kind: 'number', n: 12 }, { kind: 'letter', text: 'Ă' }, ...COLORS.map(c => ({ kind: 'color', color: c })),
      { kind: 'size', big: true, obj: 'lantern', color: 'red' }, { kind: 'size', big: false, obj: 'lantern', color: 'red' }, { kind: 'size', big: true, animal: 'elephant' }, { kind: 'size', big: false, animal: 'elephant' },
      { kind: 'obj', obj: 'drum', color: 'green' }, { kind: 'shape', shape: 'rect', color: 'purple' }, { kind: 'eggs', n: 3 }, { kind: 'dots', n: 9 }, { kind: 'animal', animal: 'bee' }, { kind: 'glyph', text: 'q' }, { kind: 'nope' }];
    icons.forEach((t, i) => {
      const x = 80 + (i % 11) * 150, y = 1250 + Math.floor(i / 11) * 170;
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
  const all = ['pieces', 'objects_3x', 'shapes_3x', 'eggs_3x', 'dots_3x', 'animals_3x', 'glyphs_3x', 'opts', 'pond', 'leaves', 'finale',
    'board_riverbank', 'board_temple', 'board_mangotree', 'board_waterfall', 'board_treehouse', 'board_vinewall'];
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
