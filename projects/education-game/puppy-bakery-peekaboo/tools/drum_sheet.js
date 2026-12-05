// Pudi's Peekaboo Bakery — contact sheets for PB.DrumArt (game/js/drum_art.js) → docs/art/art_b_*.png
// Usage: node tools/drum_sheet.js [sheet ...]     (default: all)
//   art_b_peekers_<bg>.png  every kind × colour / shape / n 1–12 / animal / glyph at in-game size (112) on light, warm-wall
//                           (#F3E2C8) and night-window (#1F2550) backgrounds; dashed box = bodyBox, red dot = body centre (cy)
//   art_b_<group>_3x.png    cookies, shapes, dots, animals, glyphs at 3× (336) on the warm wall
//   art_b_faces.png         every face (idle, blink, look ±1, peek, boo, giggle, yay) + states (ring, glow, sq, wobble, count, sing, dim)
//   art_b_pots_<bg>.png     pots 0..3 (back + front) with a peeker at up 0 / 0.4 / 1, simulating the renderer: back → clip
//                           y < rim + 0.11 w → peeker → front; red line = the clip line; plus dent / tilt / pop / glow / sparkle
//   art_b_scene.png         cupcake shelf (lit 0 / .3 / .5 / .7 / .9 / 1, colours + vanilla, flash, swing), service bell (ring,
//                           tilt), frosting dollops, twinkle stars, ghost hand, Talk-time icons, number card — on the wall and night
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs/art');
const ART = fs.readFileSync(path.join(ROOT, 'game/js/drum_art.js'), 'utf8');

function pageSheet(name) {
  const A = window.PB.DrumArt;
  const COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
  const BG = { light: { bg: '#FBF8F2', ink: '#4A4237' }, wall: { bg: '#F3E2C8', ink: '#5A4632' }, night: { bg: '#1F2550', ink: '#E8E4FF' } };
  const cv = document.createElement('canvas'), g = cv.getContext('2d');
  function size(w, h, bg) { cv.width = w; cv.height = h; g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  function label(t, x, y, s, col) { g.save(); g.font = '700 ' + (s || 12) + 'px system-ui, sans-serif'; g.fillStyle = col; g.textAlign = 'center'; g.fillText(t, x, y); g.restore(); }
  function box(t, x, y, sz) {
    const b = A.bodyBox(t, sz); g.save(); g.strokeStyle = 'rgba(80,120,200,0.5)'; g.setLineDash([4, 4]); g.lineWidth = 1;
    g.strokeRect(x - b.w / 2, y - b.h, b.w, b.h); g.setLineDash([]); g.fillStyle = 'rgba(220,40,40,0.8)'; g.fillRect(x - 2, y + b.cy - 2, 4, 4); g.restore();
  }
  function drum(t, x, y, sz, opt) { g.save(); g.translate(x, y); A.drawDrum(g, t, sz, opt || {}); g.restore(); }
  const G = {
    cookies: COLORS.map(c => ({ kind: 'drum', color: c })).concat([{ kind: 'big' }]),
    shapes: A.SHAPES.map((s, i) => ({ kind: 'shape', shape: s, color: COLORS[i % 7] })),
    shapesY: A.SHAPES.map(s => ({ kind: 'shape', shape: s, color: 'yellow' })),
    dots: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => ({ kind: 'dots', n })),
    animals: A.ANIMALS.map(a => ({ kind: 'animal', animal: a })),
    glyphs: ['A', 'B', 'M', 'g', 'Đ', '7', '12', 'W'].map((t, i) => ({ kind: 'glyph', text: t, color: i % 3 === 2 ? undefined : COLORS[i % 7] }))
  };
  const lab = t => t.kind === 'drum' ? t.color : t.kind === 'shape' ? t.shape + ' ' + t.color : t.kind === 'big' ? 'big' :
    t.kind === 'dots' ? 'chips ' + t.n : t.animal || ('"' + t.text + '" ' + (t.color || 'slate'));

  /** simulate the renderer: back → clip → peeker → front */
  function potWithPeeker(x, padY, w, kind, thing, sz, up, opt, peekOpt, showClip) {
    opt = opt || {};
    const b = A.bodyBox(thing, sz), hide = 0.84 * b.h + 10, y = padY + (1 - up) * hide + 0.16 * b.h - (opt.hop || 0);
    A.drawPot(g, x, padY, w, Object.assign({ kind, part: 'back' }, opt));
    g.save(); g.beginPath(); g.rect(x - w * 2, padY - 2000, w * 4, 2000 + 0.11 * w); g.clip();
    drum(thing, x, y, sz, peekOpt || {});
    g.restore();
    A.drawPot(g, x, padY, w, Object.assign({ kind, part: 'front' }, opt));
    if (showClip) { g.save(); g.strokeStyle = 'rgba(230,30,30,0.6)'; g.lineWidth = 1; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(x - w * 0.62, padY + 0.11 * w); g.lineTo(x + w * 0.62, padY + 0.11 * w); g.stroke(); g.restore(); }
  }

  if (/^peekers_/.test(name)) {
    const B = BG[name.slice(8)], rows = ['cookies', 'shapes', 'shapesY', 'dots', 'animals', 'glyphs'], cw = 140, chh = 160, cols = 8;
    const cells = []; rows.forEach(r => { G[r].forEach(t => cells.push(t)); while (cells.length % cols) cells.push(null); });
    size(cw * cols, chh * (cells.length / cols) + 10, B.bg);
    cells.forEach((t, i) => {
      if (!t) return;
      const x = cw * (i % cols) + cw / 2, y = chh * Math.floor(i / cols) + 130;
      box(t, x, y, 112); drum(t, x, y, 112, { count: -1 });
      label(lab(t), x, y + 20, 12, B.ink);
    });
  } else if (/_3x$/.test(name)) {
    const list = G[name.replace('_3x', '')], S = 336, cw = 380, chh = 380, cols = 4;
    size(cw * cols, chh * Math.ceil(list.length / cols), BG.wall.bg);
    list.forEach((t, i) => { const x = cw * (i % cols) + cw / 2, y = chh * Math.floor(i / cols) + 360; drum(t, x, y, S, {}); label(lab(t), x, y + 14, 14, BG.wall.ink); });
  } else if (name === 'faces') {
    const subj = [{ kind: 'drum', color: 'red' }, { kind: 'drum', color: 'yellow' }, { kind: 'shape', shape: 'star', color: 'purple' }, { kind: 'shape', shape: 'triangle', color: 'green' },
      { kind: 'animal', animal: 'cow' }, { kind: 'animal', animal: 'duck' }, { kind: 'animal', animal: 'cat' }, { kind: 'animal', animal: 'frog' }];
    const F = [['idle', {}], ['blink .5', { blink: 0.5 }], ['blink 1', { blink: 1 }], ['look −1', { look: -1 }], ['look +1', { look: 1 }],
      ['peek', { face: 'peek', look: 0.6 }], ['boo', { face: 'boo' }], ['giggle', { face: 'giggle' }], ['yay', { face: 'yay' }]];
    const cw = 170, chh = 190; size(cw * F.length, chh * subj.length + 40 + chh * 2, BG.wall.bg);
    F.forEach((f, j) => label(f[0], cw * j + cw / 2, 22, 14, BG.wall.ink));
    subj.forEach((t, i) => F.forEach((f, j) => drum(t, cw * j + cw / 2, 40 + chh * i + 170, 160, f[1])));
    const ST = [['ring 1', { ring: 1 }], ['ring .5', { ring: 0.5 }], ['ring .5 dull', { ring: 0.5, dull: 1 }], ['glow 1', { glow: 1 }], ['sq .8', { sq: 0.8 }],
      ['sq 1.15', { sq: 1.15 }], ['wobble +', { skin: 1, skinPh: 1.57 }], ['wobble −', { skin: 1, skinPh: -1.57 }], ['dim', { dim: 1 }]];
    const y0 = 40 + chh * subj.length;
    ST.forEach((f, j) => { const x = cw * j + cw / 2; drum({ kind: 'drum', color: 'blue' }, x, y0 + 170, 140, f[1]); label(f[0], x, y0 + 186, 13, BG.wall.ink); });
    const ST2 = [['count 0', { kind: 'dots', n: 5 }, { count: 0 }], ['count 3', { kind: 'dots', n: 5 }, { count: 3 }], ['count 5', { kind: 'dots', n: 5 }, { count: 5 }],
      ['count 4 of 9', { kind: 'dots', n: 9 }, { count: 4 }], ['sing pig', { kind: 'animal', animal: 'pig' }, { sing: 1 }], ['sing hen', { kind: 'animal', animal: 'hen' }, { sing: 1 }],
      ['sheep boo', { kind: 'animal', animal: 'sheep' }, { face: 'boo' }], ['mouse giggle', { kind: 'animal', animal: 'mouse' }, { face: 'giggle' }], ['heart yay', { kind: 'shape', shape: 'heart', color: 'pink' }, { face: 'yay', ring: 0.6 }]];
    ST2.forEach((f, j) => { const x = cw * j + cw / 2; drum(f[1], x, y0 + chh + 170, 140, f[2]); label(f[0], x, y0 + chh + 186, 13, BG.wall.ink); });
  } else if (/^pots_/.test(name)) {
    const B = BG[name.slice(5)], W = 146, SZ = 112, cw = 200, chh = 262;
    const peekers = [{ kind: 'drum', color: 'red' }, { kind: 'animal', animal: 'cow' }, { kind: 'shape', shape: 'star', color: 'yellow' }, { kind: 'dots', n: 4 }];
    const ups = [[0, 'up 0'], [0.36, 'up .36 (peek)'], [0.4, 'up .4'], [1, 'up 1'], [1.1, 'up 1.1 boo']];
    size(cw * ups.length, chh * 4 + 30 + chh * 2, B.bg);
    for (let k = 0; k < 4; k++) ups.forEach((u, j) => {
      const x = cw * j + cw / 2, pad = chh * k + 150;
      const face = u[0] < 0.5 ? 'peek' : u[0] > 1.05 ? 'boo' : 'idle';
      potWithPeeker(x, pad, W, k, peekers[k], SZ, u[0], {}, { face, look: 0.5 }, true);
      label('pot ' + k + ' · ' + u[1], x, chh * k + 248, 12, B.ink);
    });
    const y0 = chh * 4 + 30;
    const S = [['dent 1', { dent: 1 }], ['tilt .12', { tilt: 0.12 }], ['pop .5', { pop: 0.5 }], ['pop 1.15', { pop: 1.15 }], ['glow 1 (hidden)', { glow: 1 }]];
    S.forEach((s, j) => { const x = cw * j + cw / 2; potWithPeeker(x, y0 + 150, W, j % 4, { kind: 'animal', animal: A.ANIMALS[j] }, SZ, j === 4 ? 0 : 1, s[1], { face: 'idle' }); label(s[0], x, y0 + 256, 12, B.ink); });
    const S2 = [['sparkle 1', { sparkle: 1, t: 0.3 }], ['alpha .5', { alpha: 0.5 }], ['drawCushion', null], ['leap hop 60', { hop: 60 }], ['wide wobble', {}]];
    S2.forEach((s, j) => {
      const x = cw * j + cw / 2, pad = y0 + chh + 150;
      if (!s[1]) A.drawCushion(g, x, pad, W, { kind: 2 });
      else if (j === 4) potWithPeeker(x, pad, W, 1, { kind: 'drum', color: 'green' }, SZ, 1, {}, { skin: 1, skinPh: 1.57, sq: 0.8 });
      else potWithPeeker(x, pad, W, j % 4, { kind: 'shape', shape: 'rect', color: 'orange' }, SZ, j === 0 ? 0 : 1, s[1], { face: 'yay' });
      label(s[0], x, pad + 106, 12, B.ink);
    });
  } else if (name === 'scene') {
    size(1400, 1180, BG.wall.bg);
    [['wall', 0], ['night', 560]].forEach(([bgk, oy]) => {
      g.fillStyle = BG[bgk].bg; g.fillRect(0, oy, 1400, 560);
      const gl = { x0: 40, x1: 1360, y: oy + 60, sag: 0 };
      const lits = [0, 0.15, 0.3, 0.5, 0.6, 0.7, 0.9, 1, 1, 1, 1, 1, 1];
      const cols = [null, 'red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink', null, 'red', 'blue', 'green', 'yellow'];
      const lan = lits.map((l, i) => ({ x: 90 + i * 100, y: gl.y, lit: l, color: cols[i], swing: i === 9 ? 0.25 : 0, flash: i === 10 ? 1 : 0 }));
      A.drawGarland(g, gl, lan, { t: 1 });
      lits.forEach((l, i) => label('lit ' + l + ' ' + (cols[i] || 'vanilla'), 90 + i * 100, oy + 150, 11, BG[bgk].ink));
      // bells (box 120×140 dashed)
      [[0, 0], [0.5, 0.15], [1, -0.2]].forEach((r, j) => {
        const x = 110 + j * 150, y = oy + 360;
        g.save(); g.strokeStyle = 'rgba(80,120,200,0.5)'; g.setLineDash([4, 4]); g.strokeRect(x - 60, y - 140, 120, 140); g.restore();
        A.drawCymbal(g, { x, y, s: 1 }, { ring: r[0], tilt: r[1], t: 1 });
        label('ring ' + r[0] + ' tilt ' + r[1], x, y + 18, 11, BG[bgk].ink);
      });
      // dollops
      [null, 'red', 'blue', 'yellow', 'green', 'purple'].forEach((c, j) => { A.drawNote(g, 560 + j * 60, oy + 230, 34, { color: c, rot: j * 0.1 }); });
      [null, 'pink'].forEach((c, j) => A.drawNote(g, 600 + j * 120, oy + 330, 80, { color: c }));
      // stars + hand
      [0, 0.5, 1].forEach((gl2, j) => A.drawFirefly(g, 900 + j * 50, oy + 220, 6, gl2));
      g.save(); g.translate(1100, oy + 200); A.drawGhostHand(g, 96, 0.5); g.restore();
      // icons
      const IC = [{ kind: 'number', n: 4 }, { kind: 'color', color: 'green' }, { kind: 'size', big: true, color: 'blue' }, { kind: 'size', big: false, color: 'blue' },
        { kind: 'sound', animal: 'pig' }, { kind: 'letter', text: 'B' }, { kind: 'drum', color: 'orange' }, { kind: 'animal', animal: 'sheep' }];
      IC.forEach((t, j) => { const x = 860 + (j % 4) * 125, y = oy + 330 + Math.floor(j / 4) * 125; g.save(); g.strokeStyle = 'rgba(0,0,0,0.12)'; g.strokeRect(x - 55, y - 55, 110, 110); g.translate(x, y); A.drawIcon(g, t, 110); g.restore(); });
      A.drawCard(g, 560, oy + 470, 5, { lit: 2, size: 120 });
    });
  }
  return cv.toDataURL('image/png');
}

(async () => {
  const ALL = ['peekers_light', 'peekers_wall', 'peekers_night', 'cookies_3x', 'shapes_3x', 'dots_3x', 'animals_3x', 'glyphs_3x', 'faces', 'pots_wall', 'pots_night', 'scene'];
  const want = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.setContent('<!doctype html><html><body></body></html>');
  await page.addScriptTag({ content: 'window.PB = {};\n' + ART });
  for (const name of want) {
    const url = await page.evaluate(pageSheet, name);
    const file = path.join(OUT, 'art_b_' + name + '.png');
    fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
    console.log('wrote', path.relative(ROOT, file));
  }
  await browser.close();
  if (errs.length) { console.error('page errors:', errs); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
