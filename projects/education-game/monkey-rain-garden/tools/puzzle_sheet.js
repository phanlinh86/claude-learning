// Toto's Rainy Garden Puzzle — contact sheets for RG.PuzzleArt (game/js/puzzle_art.js) → docs/art/puzzle_*.png
// Usage: node tools/puzzle_sheet.js [name ...]
//   puzzle_pieces.png        every kind × colour / obj / shape / n / animal / glyph at in-game size (112): piece | its shadow
//                            (on cream-paper / lawn cells; the faint blue box = pieceBox)
//   puzzle_<group>_3x.png    objects, colors, shapes, bananas, dots, animals, glyphs at 3× (336), piece above its shadow
//   puzzle_opts.png          opt states: lift, glow, dim, count, alive, shadow glow / alpha, big & small
//   puzzle_board_<scene>.png the scene × 4 moods (sunny, breezy, rain, rainbow) on the easel, each with 3 shadows + 1 placed piece
//   puzzle_line.png          the washing line × 4 moods: posts, rope (sagging), pegs closed / open, pieces hanging, grass shadow
//   puzzle_garden.png        sunflower bloom stages, bed flowers (3 kinds × grow stages), seed, frog peeking, bubbles,
//                            icons, ghost hand
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs/art');
const ART = fs.readFileSync(path.join(ROOT, 'game/js/puzzle_art.js'), 'utf8');

function pageSheet({ name }) {
  const A = window.RG.PuzzleArt;
  const COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
  const MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
  const ITEM = 112;
  const cv = document.createElement('canvas'), g = cv.getContext('2d');
  function size(w, h, bg) { cv.width = w; cv.height = h; g.fillStyle = bg || '#F4EFE6'; g.fillRect(0, 0, w, h); }
  function label(t, x, y, s, col) { g.save(); g.font = '700 ' + (s || 13) + 'px ' + A.FONT; g.fillStyle = col || '#4A4237'; g.textAlign = 'center'; g.fillText(t, x, y); g.restore(); }
  function box(t, x, y, sz) { const b = A.pieceBox(t, sz); g.save(); g.strokeStyle = 'rgba(80,120,200,0.35)'; g.setLineDash([4, 4]); g.lineWidth = 1; g.strokeRect(x - b.w / 2, y - b.h / 2, b.w, b.h); g.restore(); }
  function piece(t, x, y, sz, opt) { g.save(); g.translate(x, y); A.drawPiece(g, t, sz, opt || {}); g.restore(); }
  function shadow(t, x, y, sz, opt) { g.save(); g.translate(x, y); A.drawShadow(g, t, sz, opt || {}); g.restore(); }
  const BGS = ['#FBF5E8', '#E3EDD3', '#F6EEDC', '#D6E6C4'];   // cream paper / lawn tints (the shadows sit on paintings)
  function cellBg(x, y, w, h, i) { g.fillStyle = BGS[i % 4]; g.fillRect(x, y, w, h); }
  const G = {
    objects: [].concat(...A.OBJECTS.map((o, i) => [{ kind: 'obj', obj: o, color: COLORS[i % 7] }, { kind: 'obj', obj: o, color: COLORS[(i + 3) % 7] }])),
    colors: [].concat(...A.OBJECTS.map(o => COLORS.map(c => ({ kind: 'obj', obj: o, color: c })))),
    shapes: A.SHAPES.map((s, i) => ({ kind: 'shape', shape: s, color: COLORS[i % 7] })),
    bananas: [1, 2, 3, 4, 5].map(n => ({ kind: 'bananas', n })),
    dots: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => ({ kind: 'dots', n })),
    animals: A.ANIMALS.map(a => ({ kind: 'animal', animal: a })),
    glyphs: ['A', 'B', 'M', 'b', 'g', 'Đ', '7', '12'].map((t, i) => ({ kind: 'glyph', text: t, color: i % 3 === 2 ? undefined : COLORS[i % 7] }))
  };
  const lab = t => t.obj ? t.obj + ' ' + t.color : t.shape || (t.n != null ? t.kind + ' ' + t.n : t.animal || (t.text != null ? '"' + t.text + '"' : t.kind));

  if (name === 'pieces') {
    const rows = ['colors', 'shapes', 'bananas', 'dots', 'animals', 'glyphs'];
    const cw = 290, chh = 160, cols = 7;
    let cells = []; rows.forEach(r => { G[r].forEach(t => cells.push(t)); while (cells.length % cols) cells.push(null); });
    size(cw * cols, chh * (cells.length / cols) + 10);
    cells.forEach((t, i) => {
      if (!t) return;
      const x = cw * (i % cols), y = chh * Math.floor(i / cols);
      cellBg(x + 2, y + 2, cw - 4, chh - 4, Math.floor(i / cols));
      box(t, x + 72, y + 72, ITEM); piece(t, x + 72, y + 72, ITEM, { season: 0 });
      shadow(t, x + 215, y + 72, ITEM);
      label(lab(t), x + cw / 2, y + chh - 8, 12);
    });
  } else if (/_3x$/.test(name)) {
    const list = G[name.replace('_3x', '')], S = ITEM * 3, cw = 380, chh = 760, cols = Math.min(name === 'objects_3x' ? 8 : 5, list.length);
    size(cw * cols, chh * Math.ceil(list.length / cols));
    list.forEach((t, i) => {
      const x = cw * (i % cols) + cw / 2, y = chh * Math.floor(i / cols);
      cellBg(x - cw / 2 + 3, y + 3, cw - 6, chh - 6, i);
      box(t, x, y + 190, S); piece(t, x, y + 190, S, {});
      shadow(t, x, y + 540, S);
      label(lab(t), x, y + chh - 14, 18);
    });
  } else if (name === 'opts') {
    const cases = [
      [{ kind: 'obj', obj: 'can', color: 'red' }, { lift: 1 }, 'lift 1'], [{ kind: 'obj', obj: 'kite', color: 'blue' }, { glow: 1 }, 'glow 1'],
      [{ kind: 'animal', animal: 'hedgehog' }, { glow: 1, lift: 1 }, 'glow+lift'], [{ kind: 'obj', obj: 'boot', color: 'green' }, { dim: 1 }, 'dim 1'],
      [{ kind: 'bananas', n: 4 }, { count: 2 }, 'bananas count 2'], [{ kind: 'bananas', n: 5 }, { count: 5 }, 'bananas count 5'], [{ kind: 'dots', n: 7 }, { count: 4 }, 'dots count 4'],
      [{ kind: 'obj', obj: 'can', color: 'yellow' }, { alive: 1, t: 0.3 }, 'alive can'], [{ kind: 'obj', obj: 'umbrella', color: 'purple' }, { alive: 1, t: 0.2 }, 'alive umbrella'],
      [{ kind: 'obj', obj: 'pot', color: 'pink' }, { alive: 1, t: 0.3 }, 'alive pot'], [{ kind: 'shape', shape: 'star', color: 'yellow' }, { alive: 1 }, 'alive star'],
      [{ kind: 'obj', obj: 'barrow', color: 'orange' }, { alive: 1, t: 0.2 }, 'alive barrow'], [{ kind: 'animal', animal: 'butterfly' }, { alive: 1, t: 0.1 }, 'alive butterfly'],
      [{ kind: 'animal', animal: 'bee' }, { alive: 1, t: 0.5 }, 'alive bee'], [{ kind: 'animal', animal: 'duck' }, { alive: 1, t: 0.2 }, 'alive duck'],
      [{ kind: 'animal', animal: 'rabbit' }, { alive: 1, t: 0.2 }, 'alive rabbit'], [{ kind: 'bananas', n: 3 }, { alive: 1, t: 0.15 }, 'alive bananas'],
      [{ kind: 'glyph', text: 'C', color: 'red' }, { alive: 1 }, 'alive glyph']
    ];
    const cw = 200, chh = 200, cols = 9;
    size(cw * cols, chh * 3 + 230);
    cases.forEach(([t, o, l], i) => { const x = cw * (i % cols) + cw / 2, y = chh * Math.floor(i / cols) + 90; cellBg(x - cw / 2 + 2, y - 88, cw - 4, chh - 4, i); piece(t, x, y, ITEM, o); label(l, x, y + 96, 12); });
    const y = chh * 2 + 100, sh = [[{ kind: 'obj', obj: 'spade', color: 'red' }, { glow: 1 }, 'shadow glow 1'], [{ kind: 'animal', animal: 'squirrel' }, { glow: 0.5 }, 'glow .5'],
      [{ kind: 'shape', shape: 'heart' }, { alpha: 0.5 }, 'alpha .5'], [{ kind: 'glyph', text: 'K' }, { glow: 1 }, 'glyph glow']];
    sh.forEach(([t, o, l], i) => { const x = cw * i + cw / 2; cellBg(x - cw / 2 + 2, y - 88, cw - 4, chh - 4, i); shadow(t, x, y, ITEM, o); label(l, x, y + 96, 12); });
    const bt = { kind: 'obj', obj: 'birdhouse', color: 'blue' };
    cellBg(cw * 4 + 2, y - 88, cw * 5 - 4, chh + 120, 1);
    shadow(bt, cw * 5, y + 30, ITEM * 1.35); shadow(bt, cw * 6.4, y + 30, ITEM * 0.9); piece(bt, cw * 7.6, y + 30, ITEM * 1.35); piece(bt, cw * 8.6, y + 30, ITEM * 0.9);
    label('big & small (×1.35 / ×0.9): shadows | pieces', cw * 6.5, y + 160, 13);
  } else if (/^board_/.test(name)) {
    const scene = name.replace('board_', ''), bw = 800, bh = 460, F = 22, pad = 60, cellH = bh + 2 * pad + 150;
    size((bw + 2 * pad) * 2, cellH * 2, '#CFE3B4');
    const PIECES = {
      beds: [{ kind: 'obj', obj: 'can', color: 'red' }, { kind: 'obj', obj: 'kite', color: 'blue' }, { kind: 'obj', obj: 'umbrella', color: 'yellow' }, { kind: 'obj', obj: 'boot', color: 'green' }],
      shed: [{ kind: 'shape', shape: 'triangle', color: 'blue' }, { kind: 'shape', shape: 'star', color: 'yellow' }, { kind: 'shape', shape: 'oval', color: 'orange' }, { kind: 'shape', shape: 'heart', color: 'red' }],
      orchard: [{ kind: 'bananas', n: 2 }, { kind: 'bananas', n: 3 }, { kind: 'bananas', n: 5 }, { kind: 'bananas', n: 4 }],
      pond: [{ kind: 'animal', animal: 'duck' }, { kind: 'animal', animal: 'hedgehog' }, { kind: 'animal', animal: 'butterfly' }, { kind: 'animal', animal: 'squirrel' }],
      fence: [{ kind: 'glyph', text: 'A', color: 'red' }, { kind: 'glyph', text: 'M' }, { kind: 'glyph', text: '7', color: 'purple' }, { kind: 'glyph', text: 'S', color: 'orange' }],
      lawn: [{ kind: 'obj', obj: 'barrow', color: 'orange' }, { kind: 'obj', obj: 'barrow', color: 'orange', small: 1 }, { kind: 'obj', obj: 'pot', color: 'purple' }, { kind: 'obj', obj: 'spade', color: 'pink' }]
    }[scene];
    for (let s = 0; s < 4; s++) {
      const ox = (s % 2) * (bw + 2 * pad) + pad, oy = Math.floor(s / 2) * cellH + pad;
      g.save(); g.translate(ox, oy); A.drawEaselLegs(g, { w: bw, h: bh, frame: F, ground: bh + 120 }); A.drawBoard(g, { w: bw, h: bh, r: 26 }, scene, s, { t: 2 + s * 3, frame: F, alive: 0, shine: s === 1 ? 0.45 : 0 }); g.restore();
      const spots = [[0.25, 0.4], [0.52, 0.66], [0.72, 0.3], [0.4, 0.22]];
      PIECES.forEach((t, i) => {
        const sz = t.small ? ITEM * 0.9 : scene === 'lawn' && i === 0 ? ITEM * 1.35 : ITEM, th = Object.assign({}, t); delete th.small;
        const x = ox + spots[i][0] * bw, y = oy + spots[i][1] * bh;
        if (i < 3) shadow(th, x, y, sz, { glow: i === 2 && s === 2 ? 0.8 : 0 }); else piece(th, x, y, sz, { season: s });
      });
      label(scene + ' — ' + MOODS[s] + (s === 1 ? ' (shine .45)' : s === 2 ? ' (3rd shadow glow)' : ''), ox + bw / 2, oy + bh + 150, 15);
    }
  } else if (name === 'line') {
    size(1700, 1240, '#CFE3B4');
    const hang = [{ kind: 'obj', obj: 'can', color: 'blue' }, { kind: 'shape', shape: 'star', color: 'yellow' }, { kind: 'animal', animal: 'bee' }, { kind: 'bananas', n: 3 }, { kind: 'obj', obj: 'boot', color: 'red' }];
    for (let s = 0; s < 4; s++) {
      const x0 = 40 + (s % 2) * 840, y0 = 30 + Math.floor(s / 2) * 600, gy = y0 + 520, lx0 = x0 + 30, lx1 = x0 + 770, ly = y0 + 120;
      g.fillStyle = ['#E9F2DD', '#E6F0E4', '#D9DEE2', '#F1EEDF'][s]; g.fillRect(x0 - 20, y0 - 10, 800, 560);
      g.fillStyle = '#B9D69A'; g.fillRect(x0 - 20, gy, 800, 40);
      const spots = []; for (let i = 0; i < 5; i++) spots.push({ x: lx0 + 90 + i * 140, y: ly + 22 + ITEM / 2 });
      A.drawTray(g, { x: lx0, y: ly, w: lx1 - lx0, h: gy - ly, spots }, s, { item: ITEM, ground: gy });
      A.drawPost(g, lx0, ly - 16, gy, s); A.drawPost(g, lx1, ly - 16, gy, s);
      const pts = []; for (let i = 0; i <= 30; i++) { const u = i / 30, x = lx0 + (lx1 - lx0) * u; let y = ly + 14 * 4 * u * (1 - u); spots.forEach(p => { y += 6 * Math.exp(-Math.pow((x - p.x) / 30, 2)); }); pts.push({ x, y }); }
      const ropeY = x => { let best = pts[0]; pts.forEach(p => { if (Math.abs(p.x - x) < Math.abs(best.x - x)) best = p; }); return best.y; };
      A.drawRope(g, pts, s);
      spots.forEach((p, i) => {
        const py = ropeY(p.x), th = (i - 2) * 0.06 * (s === 1 ? 2 : 1), open = i === 4 ? 1 : 0;
        if (i === 4) { g.save(); g.translate(p.x, py); A.drawPeg(g, ITEM, open, s); g.restore(); label('peg open', p.x, py + 60, 12); return; }
        g.save(); g.translate(p.x, py); g.rotate(th); g.translate(0, 22 + ITEM / 2); A.drawPiece(g, hang[i], ITEM, { season: s, glow: i === 1 ? 0.6 : 0 }); g.restore();
        g.save(); g.translate(p.x, py); A.drawPeg(g, ITEM, 0, s); g.restore();
      });
      label('washing line — ' + MOODS[s], x0 + 380, y0 + 575, 15);
    }
    // peg close-ups at 3×
    [0, 0.5, 1].forEach((o, i) => { const x = 1500 + (i - 1) * 60, y = 60; g.save(); g.translate(x, 60); g.scale(1, 1); A.drawPeg(g, ITEM * 2.5, o, 0); g.restore(); });
  } else if (name === 'garden') {
    size(1700, 1500, '#E4EED6');
    [0, 0.1, 0.3, 0.55, 0.8, 1].forEach((o, i) => { const x = 140 + i * 280, y = 400; g.save(); g.translate(x, y); A.drawBloom(g, 200, o, 1.2 + i * 0.4); g.restore(); label('bloom open ' + o, x, y + 30, 14); });
    const FC = ['red', 'yellow', 'pink', 'purple', 'orange', 'blue', '#F7B7C9', '#FFFFFF'];
    [0, 1, 2].forEach(k => {
      [0.1, 0.25, 0.45, 0.65, 0.85, 1, 1.15].forEach((gr, i) => {
        const x = 90 + i * 110, y = 560 + k * 120;
        g.fillStyle = '#C9A57E'; g.fillRect(x - 40, y, 80, 8);
        g.save(); g.translate(x, y); A.drawFlower(g, 90, k, FC[(k * 3 + i) % FC.length], gr, i * 0.7); g.restore();
        if (k === 2) label('grow ' + gr, x, y + 40, 11);
      });
      label(['tulip', 'daisy', 'round'][k], 30, 560 + k * 120 - 30, 13);
    });
    [[8, 0], [14, 0.5], [22, 1]].forEach(([r, t], i) => { const x = 900 + i * 180, y = 620; g.save(); g.translate(x, y); g.rotate(-0.4); A.drawSeed(g, r, t); g.restore(); label('seed r' + r, x, y + 50, 12); });
    [0.15, 0.4, 0.7, 1].forEach((a, i) => { const x = 950 + i * 180, y = 800; g.save(); g.translate(x, y); A.drawFish(g, 70, a); g.restore(); label('frog a ' + a, x, y + 50, 12); });
    [0, 0, 0.2, 0.45, 0.7, 0.9].forEach((p, i) => { g.save(); g.translate(90 + i * 150, 1000); A.drawBubble(g, i === 1 ? 26 : 44, { pop: p, t: i }); g.restore(); label('pop ' + p, 90 + i * 150, 1076, 12); });
    [0, 0.5, 1].forEach((p, i) => { const x = 1100 + i * 200, y = 960; g.fillStyle = '#FBF5E8'; g.fillRect(x - 90, y - 50, 180, 200); g.save(); g.translate(x, y); A.drawGhostHand(g, 110, p); g.restore(); g.fillStyle = '#E84A4A'; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); label('press ' + p, x, y + 140, 12); });
    const icons = [{ kind: 'number', n: 3 }, { kind: 'number', n: 12 }, { kind: 'letter', text: 'Ă' }, ...COLORS.map(c => ({ kind: 'color', color: c })),
      { kind: 'size', big: true, obj: 'can', color: 'red' }, { kind: 'size', big: false, obj: 'can', color: 'red' }, { kind: 'size', big: true, animal: 'duck' }, { kind: 'size', big: false, animal: 'duck' },
      { kind: 'obj', obj: 'umbrella', color: 'green' }, { kind: 'shape', shape: 'rect', color: 'purple' }, { kind: 'bananas', n: 3 }, { kind: 'dots', n: 9 }, { kind: 'animal', animal: 'rabbit' }, { kind: 'glyph', text: 'q' }, { kind: 'nope' }];
    icons.forEach((t, i) => {
      const x = 80 + (i % 11) * 150, y = 1220 + Math.floor(i / 11) * 170;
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
  const all = ['pieces', 'objects_3x', 'shapes_3x', 'bananas_3x', 'dots_3x', 'animals_3x', 'glyphs_3x', 'opts', 'line', 'garden',
    'board_beds', 'board_shed', 'board_orchard', 'board_pond', 'board_lawn', 'board_fence'];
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
