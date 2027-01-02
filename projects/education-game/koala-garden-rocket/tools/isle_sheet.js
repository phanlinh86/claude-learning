// Mika's Garden Rocket — contact sheets for KG.IsleArt (game/js/isle_art.js) → docs/art/isle_*.png
// Usage: node tools/isle_sheet.js [name ...]       (Playwright + the preinstalled Chromium; no install)
//   isle_flowers.png   giant flowers at in-game size on the 4 season skies: fold 0→1, stone, stems 0/20/160, wob, dip, wet, active,
//                       glow, gold, alpha (+ isle_flowers_3x.png at S = 480)
//   isle_states.png     isles with things in every state (rise / active / glow / gold / wob / dip / stone / night / alpha /
//                       variants) at in-game size (S = 190, itemH = 0.55·S), one band per season sky (spring, summer, autumn, winter)
//   isle_things.png     every thing ON an isle at in-game size: 5 objs × 7 colours, 8 shapes × 2 colours, strawberry signs 1–12,
//                       + numeral 1–12, tiles, 12 animals, big:false — rows cycle the 4 season skies
//   isle_things_3x.png  a selection at 3× (S = 570) to check outlines / shading
//   isle_strawberries.png   strawberry signs 1–12 (± numeral) at phone size (S = 160 × 0.54 iPhone scale) and in-game, counted rings
//   isle_garland.png    lanterns for each thing (w 48 and 3×), the vine + a garland of 4 lanterns, trail lit 0 / .5 / 1, aim
//                       curve, puffs, sparks, warm sparkle dots, snowflakes, roof slab (+ glow) — on the 4 season skies
//   isle_icons.png      Talk-time icons, home badges, hint hand presses
//   isle_round.png      mock flights per mood (3 isles + 2 stones + trail + vine + platform), logical and iPhone scale (×0.54)
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs/art');
const JS = ['rng.js', 'i18n.js', 'content.js', 'assets.js', 'isle_art.js'].map(f => path.join(ROOT, 'game/js', f)).filter(f => fs.existsSync(f));
const ANDIR = path.join(ROOT, 'game/assets/default/animals');

function pageSheet({ name }) {
  const A = window.KG.IsleArt;
  const COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
  // [name, sky top, sky bottom, label ink, night (= the winter amount render passes)]
  const MOODS = [['spring', '#CFE3EF', '#F6E6D6', '#3A3640', 0], ['summer', '#9FD0EE', '#EAF4F6', '#2A3A4A', 0], ['autumn', '#C9C3C8', '#EFD9C2', '#3A2E40', 0.15], ['winter', '#AFC3D6', '#E4ECF2', '#2E3A4A', 1]];
  const cv = document.createElement('canvas'), g = cv.getContext('2d');
  function size(w, h, bg) { cv.width = w; cv.height = h; g.fillStyle = bg || '#F4F1EA'; g.fillRect(0, 0, w, h); }
  function sky(x, y, w, h, i) {
    const m = MOODS[i % 4], gr = g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, m[1]); gr.addColorStop(1, m[2]);
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    if (i % 4 === 3) { g.fillStyle = 'rgba(255,255,255,0.8)'; for (let k = 0; k < w * h / 9000; k++) { g.beginPath(); g.arc(x + ((k * 97.3) % w), y + ((k * 53.7) % h), 1.2 + (k % 3) * 0.7, 0, 6.3); g.fill(); } }
  }
  const nightOf = i => MOODS[i % 4][4], ink = i => MOODS[i % 4][3];
  function label(t, x, y, s, col) { g.save(); g.font = '700 ' + (s || 12) + 'px system-ui, sans-serif'; g.fillStyle = col || '#3A3640'; g.textAlign = 'center'; g.fillText(t, x, y); g.restore(); }
  // an isle with its thing, the way render draws it: translate to the top centre → drawIsle → drawThing (itemH = 0.55·S)
  function isle(x, y, S, th, io, to) {
    g.save(); g.translate(x, y);
    A.drawIsle(g, S, Object.assign({ stem: S * 0.35 }, io || {}));
    if (th) A.drawThing(g, th, S * 0.55, to || {});
    g.restore();
  }
  const lab = t => !t ? '' : t.kind === 'obj' ? t.color + ' ' + t.obj : t.kind === 'shape' ? t.color + ' ' + t.shape : t.kind === 'dots' ? t.n + ' strawberry' + (t.n > 1 ? 's' : '') + (t.numeral ? ' +N' : '') : t.kind === 'tile' ? '"' + t.text + '"' : t.animal + (t.big === false ? ' small' : '');

  if (name === 'things') {
    const list = [];
    A.OBJS.forEach(o => COLORS.forEach(c => list.push({ kind: 'obj', obj: o, color: c })));
    A.SHAPES.forEach((s, i) => list.push({ kind: 'shape', shape: s, color: COLORS[(i * 3) % 7] }));
    A.SHAPES.forEach((s, i) => list.push({ kind: 'shape', shape: s, color: COLORS[(i * 3 + 4) % 7] }));
    for (let n = 1; n <= 12; n++) list.push({ kind: 'dots', n });
    for (let n = 1; n <= 12; n++) list.push({ kind: 'dots', n, numeral: true });
    ['A', 'a', 'M', 'g', 'Q', '3+2', '7−4', '14+6', '10+10', '9', '20', 'Đ'].forEach(text => list.push({ kind: 'tile', text }));
    A.ANIMALS.forEach(a => list.push({ kind: 'animal', animal: a }));
    list.push({ kind: 'obj', obj: 'ball', color: 'red', big: false }, { kind: 'obj', obj: 'can', color: 'yellow', big: false }, { kind: 'animal', animal: 'pig', big: false });
    const cols = 12, cw = 215, rh = 250, rows = Math.ceil(list.length / cols);
    size(cw * cols, rh * rows + 20);
    for (let r = 0; r < rows; r++) sky(0, 20 + r * rh, cv.width, rh, r);
    label('isle_things · S = 190, itemH = 104.5 (in-game logical px) · rows cycle the 4 season skies (spring, summer, autumn, winter)', cv.width / 2, 15, 13);
    list.forEach((t, i) => {
      const r = Math.floor(i / cols), x = cw * (i % cols) + cw / 2, y = 20 + rh * r + 140;
      isle(x, y, 190, t, { seed: i, night: nightOf(r), sway: i });
      label(lab(t), x, y + 102, 11, ink(r));
    });
  } else if (name === 'things_3x') {
    const list = [{ kind: 'obj', obj: 'can', color: 'red' }, { kind: 'obj', obj: 'boot', color: 'blue' }, { kind: 'obj', obj: 'flower', color: 'yellow' },
      { kind: 'obj', obj: 'umbrella', color: 'purple' }, { kind: 'obj', obj: 'boot', color: 'yellow' }, { kind: 'obj', obj: 'can', color: 'green' },
      { kind: 'dots', n: 5 }, { kind: 'dots', n: 3, numeral: true }, { kind: 'animal', animal: 'monkey' }];
    const cw = 640, rh = 760, cols = 3, rows = Math.ceil(list.length / cols);
    size(cw * cols, rh * rows);
    list.forEach((t, i) => {
      const x0 = cw * (i % cols), y0 = rh * Math.floor(i / cols);
      sky(x0, y0, cw, rh, i);
      isle(x0 + cw / 2, y0 + rh * 0.5, 570, t, { seed: i, night: nightOf(i), sway: i });
      label(lab(t) + ' · ' + MOODS[i % 4][0], x0 + cw / 2, y0 + rh - 14, 16, ink(i));
    });
  } else if (name === 'states') {
    const ball = { kind: 'obj', obj: 'ball', color: 'blue' }, kite = { kind: 'obj', obj: 'can', color: 'red' }, drum = { kind: 'obj', obj: 'boot', color: 'orange' };
    const V = [
      ['rest', kite, {}], ['rise .4 (stem wiggles)', kite, { rise: 0.4 }], ['active 1', ball, { active: 1 }], ['active .5 t 1', ball, { active: 0.5, t: 1 }],
      ['glow .5', ball, { glow: 0.5 }, { glow: 0.5 }], ['glow 1', ball, { glow: 1 }, { glow: 1 }], ['gold .5', drum, { gold: 0.5 }], ['gold 1', drum, { gold: 1 }],
      ['wob −1', kite, { wob: -1 }, { wiggle: -1 }], ['wob 1', kite, { wob: 1 }, { wiggle: 1 }], ['dip +20', drum, { dip: 20 }], ['dip −12', drum, { dip: -12 }],
      ['sway 0', null, { sway: 0 }], ['sway 1.6', null, { sway: 1.6 }], ['sway 3.1', null, { sway: 3.1 }], ['alpha .5', kite, { alpha: 0.5 }],
      ['stone .5 (S×.5)', null, { stone: 1, half: true, t: 0 }], ['stone 1 (S×.5)', null, { stone: 1, half: true, t: 0.6 }], ['stone 1 (full)', null, { stone: 1, t: 1.2 }], ['stone + gold', null, { stone: 1, gold: 1, half: true }],
      ['night 0', drum, { night: 0 }], ['night .5', drum, { night: 0.5 }], ['night 1', drum, { night: 1 }], ['night 1 active', drum, { night: 1, active: 1 }]
    ];
    for (let v = 0; v < 4; v++) V.push(['variant ' + v, null, { seed: v }]);
    const cw = 230, rh = 250, cols = 14, rows = Math.ceil(V.length / cols);
    size(cw * cols, rh * rows * 4 + 20);
    label('isle_states · S = 190 · one band per season: spring, summer, autumn (night .15), winter (night 1, unless the cell says)', cv.width / 2, 15, 13);
    for (let mi = 0; mi < 4; mi++) {
      const oy = 20 + mi * rh * rows;
      sky(0, oy, cv.width, rh * rows, mi);
      V.forEach((v, i) => {
        const x = cw * (i % cols) + cw / 2, y = oy + rh * Math.floor(i / cols) + 120;
        const o = Object.assign({ seed: i, night: nightOf(mi), sway: 0.7 }, v[2]); const S = o.half ? 95 : 190;
        isle(x, y, S, v[1], o, v[3] || {});
        label(v[0], x, y + 110, 11, ink(mi));
      });
    }
  } else if (name === 'flowers' || name === 'flowers_3x') {
    const big = name === 'flowers_3x', S = big ? 480 : 176, cw = big ? 620 : 250, rh = big ? 820 : 330;
    const th = [{ kind: 'obj', obj: 'can', color: 'blue' }, { kind: 'obj', obj: 'boot', color: 'red' }, { kind: 'obj', obj: 'umbrella', color: 'yellow' }, { kind: 'dots', n: 4 }, { kind: 'shape', shape: 'star', color: 'purple' }, { kind: 'obj', obj: 'ball', color: 'green' }];
    const V = big ? [['rest v0', 0, {}], ['fold .5', 1, { fold: 0.5 }], ['stone (fold .55)', 2, { stone: 1, t: 0.6 }], ['rest v3 + wet', 3, { wet: 1 }]]
      : [['fold 0 v0', 0, { fold: 0 }], ['fold .25', 0, { fold: 0.25 }], ['fold .5', 0, { fold: 0.5 }], ['fold .75', null, { fold: 0.75 }], ['fold 1 (bud)', null, { fold: 1 }],
        ['stone 1', null, { stone: 1, t: 0.3 }], ['stone S×.5', null, { stone: 1, half: true, t: 0.9 }], ['v1 stem 20', 1, { seed: 1, stem: 20 }], ['v2 stem 160', 2, { seed: 2, stem: 160 }], ['v3 stem 0', 3, { seed: 3, stem: 0 }],
        ['wob −1', 4, { wob: -1 }, { wiggle: -1 }], ['wob 1', 4, { wob: 1 }, { wiggle: 1 }], ['dip +20', 5, { dip: 20 }], ['wet 1', 1, { seed: 1, wet: 1 }], ['active', 0, { active: 1 }], ['glow', 3, { glow: 1 }, { glow: 1 }], ['gold', 5, { gold: 1 }], ['alpha .5', 2, { alpha: 0.5 }]];
    const cols = big ? 4 : 9, rows = Math.ceil(V.length / cols);
    size(cw * cols, rh * rows * 4 + 20);
    label((big ? 'flowers 3× (S = 480)' : 'flowers in-game (S = 176, itemH = 0.55·S)') + ' · one band per season: spring, summer, autumn, winter (night 1 → snow)', cv.width / 2, 15, 13);
    for (let mi = 0; mi < 4; mi++) {
      const oy = 20 + mi * rh * rows;
      sky(0, oy, cv.width, rh * rows, mi);
      V.forEach((v, i) => {
        const x = cw * (i % cols) + cw / 2, y = oy + rh * Math.floor(i / cols) + rh * 0.45;
        const o = Object.assign({ seed: i, night: nightOf(mi), sway: 0.7 + i, stem: rh * 0.5, wet: mi === 2 ? 0.6 : 0 }, v[2]); const s2 = o.half ? S / 2 : S;
        if (o.half) o.stem = o.stem * 2;
        g.save(); g.translate(x, y); if (o.half) g.scale(0.5, 0.5);
        A.drawIsle(g, S, o);
        const tk = v[1] == null ? null : th[v[1] % th.length], fo = o.fold != null ? o.fold : 0;
        if (tk && fo < 0.6 && !o.stone) A.drawThing(g, tk, S * 0.55, Object.assign({ alpha: 1 - fo }, v[3] || {}));
        g.restore();
        // a fake hedge line at the stem bottom
        g.fillStyle = 'rgba(110,140,102,0.9)'; g.fillRect(x - cw / 2, oy + rh * (Math.floor(i / cols) + 1) - 22, cw, 22);
        label(v[0] + ' · ' + MOODS[mi][0], x, oy + rh * (Math.floor(i / cols) + 1) - 6, big ? 16 : 11, '#FFFFFF');
      });
    }
  } else if (name === 'strawberries') {
    size(2200, 900);
    [0, 1].forEach(half => {
      const oy = half * 450; sky(0, oy, 2200, 450, half ? 3 : 1);
      label(half ? 'strawberry signs at iPhone scale (S = 176 × 0.54) on the winter sky' : 'strawberry signs 1–12, in-game (S = 176): plain, + numeral, count rings', 1100, oy + 18, 13, half ? '#2E3A4A' : '#2A3A4A');
      for (let n = 1; n <= 12; n++) {
        if (!half) {
          isle(90 + (n - 1) * 180, oy + 160, 176, { kind: 'dots', n }, { seed: n, sway: n }, {});
          isle(90 + (n - 1) * 180, oy + 360, 176, { kind: 'dots', n, numeral: true }, { seed: n + 1, sway: n }, { count: Math.ceil(n / 2) });
        } else {
          g.save(); g.translate(60 + (n - 1) * 180, oy + 40); g.scale(0.54, 0.54);
          isle(0, 200, 176, { kind: 'dots', n }, { seed: n, night: 1 }); isle(160, 500, 176, { kind: 'dots', n, numeral: true }, { seed: n + 2, night: 1 });
          g.restore();
        }
      }
    });
  } else if (name === 'garland') {
    const W = 1900, H = 640;
    size(W, H * 4);
    const things = [{ kind: 'obj', obj: 'can', color: 'red' }, { kind: 'obj', obj: 'boot', color: 'blue' }, { kind: 'obj', obj: 'flower', color: 'yellow' }, { kind: 'obj', obj: 'umbrella', color: 'green' },
      { kind: 'obj', obj: 'ball', color: 'orange' }, { kind: 'obj', obj: 'can', color: 'purple' }, { kind: 'obj', obj: 'boot', color: 'pink' }, { kind: 'shape', shape: 'star', color: 'yellow' },
      { kind: 'shape', shape: 'heart', color: 'red' }, { kind: 'shape', shape: 'triangle', color: 'blue' }, { kind: 'dots', n: 1, numeral: true }, { kind: 'dots', n: 4 }, { kind: 'dots', n: 12 },
      { kind: 'tile', text: 'A' }, { kind: 'tile', text: '3+2' }, { kind: 'animal', animal: 'monkey' }, { kind: 'animal', animal: 'penguin' }, { kind: 'obj', obj: 'flower', color: 'purple' }];
    for (let mi = 0; mi < 4; mi++) {
      const oy = mi * H, nt = nightOf(mi);
      sky(0, oy, W, H, mi);
      // vine + garland of 4
      A.drawVine(g, 50, oy + 20, oy + 20 + 46 + 56 * 3 + 30, { t: mi, sway: mi });
      for (let j = 0; j < 4; j++) { g.save(); g.translate(50, oy + 20 + 46 + 56 * j); A.drawLantern(g, things[(mi * 4 + j) % things.length], 48, { swing: [0, 0.15, -0.25, 0.4][j], night: nt, t: j, glow: j === 2 ? 1 : 0 }); g.restore(); }
      label('cord + 4 lanterns (3rd glow 1)', 70, oy + H - 20, 11, ink(mi));
      // every lantern at w 48
      things.forEach((t, i) => { g.save(); g.translate(150 + (i % 9) * 62, oy + 30 + Math.floor(i / 9) * 92); A.drawLantern(g, t, 48, { night: nt, t: i }); g.restore(); });
      label('lanterns w 48 (in-game)', 400, oy + 225, 11, ink(mi));
      // 3× lanterns
      [things[mi * 2], things[10 + mi], things[15 + (mi % 3)]].forEach((t, k) => { g.save(); g.translate(760 + k * 170, oy + 20); A.drawLantern(g, t, 144, { night: nt, t: k, swing: k === 1 ? 0.2 : 0 }); g.restore(); });
      label('lanterns ×3', 930, oy + 225, 11, ink(mi));
      // trail lit 0 / .5 / 1
      [0, 0.5, 1].forEach((lit, k) => {
        const pts = []; for (let i = 0; i <= 40; i++) { const f = i / 40; pts.push({ x: 160 + k * 260 + f * 220, y: oy + 420 - Math.sin(f * Math.PI) * 150 + f * 40 }); }
        A.drawTrail(g, pts, { lit, t: 0.7 + k, night: nt });
        label('trail lit ' + lit, 270 + k * 260, oy + 480, 11, ink(mi));
      });
      // aim curve
      const ap = []; for (let i = 0; i < 16; i++) { const f = i / 15; ap.push({ x: 960 + f * 260, y: oy + 450 - Math.sin(f * Math.PI * 0.9) * 170 }); }
      A.drawAim(g, ap, { t: mi * 0.2, alpha: 1 });
      label('aim', 1090, oy + 480, 11, ink(mi));
      // puffs + sparks + snowflakes
      [6, 10, 16, 22].forEach((r, i) => A.drawPuff(g, 1300 + i * 46, oy + 300, r, 1 - i * 0.15, 'puff'));
      [4, 6, 9].forEach((r, i) => A.drawPuff(g, 1310 + i * 40, oy + 360, r, 1, 'spark'));
      [2.5, 4, 6].forEach((r, i) => A.drawFirefly(g, 1310 + i * 40, oy + 420, r, 1));
      [6, 10, 16].forEach((r, i) => A.drawSnowflake(g, 1450 + i * 44, oy + 410 + (i === 2 ? 4 : 0), r, 1, i * 0.3));
      [3, 5, 7].forEach((r, i) => A.drawPuff(g, 1440 + i * 30, oy + 360, r, 1, 'drop'));
      label('puffs · sparks + drops · sparkle dots · snowflakes', 1420, oy + 480, 11, ink(mi));
      // platform
      A.drawPlatform(g, 1300, 1500, oy + 560, { padX: 1360, glow: 0 });
      A.drawPlatform(g, 1560, 1860, oy + 560, { glow: 1, t: 0.3 });
      label('wooden deck on the stump · glow 0 (padX 1360) / glow 1', 1580, oy + 630, 11, ink(mi));
      label('lantern glow ' + MOODS[mi][0], 1600, oy + 30, 12, ink(mi));
      [0, 0.5, 1].forEach((gl, k) => { g.save(); g.translate(1520 + k * 120, oy + 60); A.drawLantern(g, things[k], 72, { glow: gl, night: nt }); g.restore(); label('glow ' + gl, 1544 + k * 120, oy + 200, 11, ink(mi)); });
    }
  } else if (name === 'icons') {
    size(1420, 1000, '#FFF8EE');
    const icons = [{ kind: 'color', color: 'red' }, { kind: 'color', color: 'yellow' }, { kind: 'color', color: 'blue' }, { kind: 'color', color: 'purple' }, { kind: 'color', color: 'pink' },
      { kind: 'number', n: 1 }, { kind: 'number', n: 3 }, { kind: 'number', n: 5 }, { kind: 'number', n: 8 }, { kind: 'number', n: 12 },
      { kind: 'home', home: 'farm' }, { kind: 'home', home: 'sea' }, { kind: 'home', home: 'ice' }, { kind: 'home', home: 'jungle' }, { kind: 'home', home: 'savanna' },
      { kind: 'size', big: true }, { kind: 'size', big: false }, { kind: 'size', big: false, thing: { kind: 'animal', animal: 'sheep' } }, { kind: 'letter', text: 'B' }, { kind: 'obj', obj: 'can', color: 'blue' },
      { kind: 'obj', obj: 'boot', color: 'purple' }, { kind: 'shape', shape: 'triangle', color: 'orange' }, { kind: 'dots', n: 4 }, { kind: 'dots', n: 6, numeral: true },
      { kind: 'tile', text: '7−4' }, { kind: 'animal', animal: 'lion' }, { kind: 'shape', shape: 'heart', color: 'pink' }, { kind: 'obj', obj: 'boot', color: 'green', big: false }];
    icons.forEach((t, i) => {
      const x = 75 + (i % 10) * 135, y = 85 + Math.floor(i / 10) * 175;
      g.fillStyle = '#FFFFFF'; g.fillRect(x - 60, y - 60, 120, 120); g.strokeStyle = 'rgba(120,100,80,0.4)'; g.strokeRect(x - 55, y - 55, 110, 110);
      g.save(); g.translate(x, y); A.drawIcon(g, t, 110); g.restore();
      label(t.kind + (t.n ? ' ' + t.n : '') + (t.big != null ? (t.big ? ' big' : ' small') : '') + (t.home ? ' ' + t.home : '') + (t.color ? ' ' + t.color : '') + (t.obj ? ' ' + t.obj : ''), x, y + 76, 11);
    });
    sky(0, 600, 1420, 400, 1);
    [0, 0.5, 1].forEach((p, i) => { isle(150 + i * 220, 800, 190, { kind: 'obj', obj: 'ball', color: 'red' }, { seed: i, glow: 0.7, active: 1 }, { glow: 0.7 }); A.drawHintHand(g, 150 + i * 220, 760, p, 1); label('press ' + p, 150 + i * 220, 985, 12); });
    isle(820, 800, 190, { kind: 'obj', obj: 'ball', color: 'red' }, { seed: 4 }); A.drawHintHand(g, 820, 760, 0, 0.5); label('alpha .5', 850, 985, 12);
    A.HOMES.forEach((h, i) => { g.save(); g.translate(1000 + i * 85, 700); A.drawHomeBadge(g, h, 38, {}); g.restore(); g.save(); g.translate(1000 + i * 85, 830); A.drawHomeBadge(g, h, 30, { a: 0.7, pop: 0.8 }); g.restore(); });
    label('home badges r38 / r30 a.7 pop.8', 1170, 985, 12);
  } else if (name === 'round') {
    const R = [
      ['spring · colours: fly to the RED one', 0, [{ kind: 'obj', obj: 'umbrella', color: 'red' }, { kind: 'obj', obj: 'boot', color: 'blue' }, { kind: 'obj', obj: 'flower', color: 'yellow' }]],
      ['summer · shapes: the star', 1, [{ kind: 'shape', shape: 'circle', color: 'orange' }, { kind: 'shape', shape: 'star', color: 'orange' }, { kind: 'shape', shape: 'heart', color: 'orange' }]],
      ['autumn · count: 1, then 2, then 3', 2, [{ kind: 'dots', n: 3, numeral: true }, { kind: 'dots', n: 6 }, { kind: 'dots', n: 2, numeral: true }]],
      ['winter · who lives in the jungle?', 3, [{ kind: 'animal', animal: 'penguin' }, { kind: 'animal', animal: 'monkey' }, { kind: 'obj', obj: 'boot', color: 'purple' }]]
    ];
    const W = 1280, H = 720;
    size(W * 2, H * R.length);
    R.forEach((r, ri) => {
      const oy = ri * H, nt = nightOf(r[1]);
      for (let half = 0; half < 2; half++) {
        const ox = half * W, k = half ? 0.54 : 1;
        g.save(); g.beginPath(); g.rect(ox, oy, W, H); g.clip();
        g.fillStyle = '#F1EFE6'; g.fillRect(ox, oy, W, H);
        g.save(); g.translate(ox + W * (1 - k) / 2, oy + H * (1 - k) / 2); g.scale(k, k);
        sky(0, 0, W, H, r[1]);
        // a fake hedge band + Mika's stump
        for (let x = 0, i = 0; x < W; x += 150, i++) { g.fillStyle = ['#7E9C72', '#6E8C66', '#86A479'][i % 3]; g.beginPath(); g.ellipse(x + 75, H - 60 - (i % 2) * 14, 95, 50, 0, 0, 6.3); g.fill(); g.fillRect(x, H - 60, 150, 60); }
        g.fillStyle = '#8E6A50'; g.fillRect(80, H - 70, 140, 70);
        A.drawPlatform(g, 60, 272, H - 70, { padX: 150, glow: 0.3 });
        A.drawVine(g, 44, 40, 40 + 46 + 56 * 3 + 30, { t: ri });
        const items = [r[2][0], r[2][2], { kind: 'shape', shape: 'heart', color: 'pink' }];
        items.slice(0, ri % 3 + 1).forEach((t, j) => { g.save(); g.translate(44, 40 + 46 + 56 * j); A.drawLantern(g, t, 48, { night: nt, swing: 0.1 * j }); g.restore(); });
        // a trail from the pad to two stones, then the aim curve to the next isle
        const stones = [[430, 520], [640, 300]], trail = [];
        const seg = (a, b, up) => { for (let i = 0; i <= 30; i++) { const f = i / 30; trail.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f - Math.sin(f * Math.PI) * up }); } };
        seg([150, H - 70], stones[0], 160); seg(stones[0], stones[1], 120);
        A.drawTrail(g, trail, { t: ri, night: nt });
        stones.forEach((s, j) => { g.save(); g.translate(s[0], s[1]); A.drawIsle(g, 95, { seed: j + ri, stone: 1, night: nt, t: ri + j }); g.restore(); });
        const homes = [[880, 210], [1100, 420], [870, 520]];
        homes.forEach((p, i) => isle(p[0], p[1], 190, r[2][i], { seed: ri * 3 + i, active: i === 0 ? 1 : 0, night: nt, sway: i * 2 }, {}));
        const ap = []; for (let i = 0; i < 16; i++) { const f = i / 15; ap.push({ x: 640 + (880 - 640) * f, y: 300 + (210 - 300) * f - Math.sin(f * Math.PI) * 120 }); }
        A.drawAim(g, ap, { t: 0.3 });
        // fake rocket on the stone
        g.save(); g.translate(640 + 0.28 * 95, 300); g.fillStyle = 'rgba(217,196,138,0.95)'; g.strokeStyle = '#7E6A3E'; g.lineWidth = 3;
        g.beginPath(); g.roundRect ? g.roundRect(-20, -120, 40, 116, 16) : g.rect(-20, -120, 40, 116); g.fill(); g.stroke(); g.restore();
        A.drawPuff(g, 668, 310, 9, 0.8); A.drawPuff(g, 650, 318, 6, 0.6); A.drawPuff(g, 680, 296, 4, 1, 'spark');
        g.restore();
        g.restore();
        label(r[0] + (half ? ' · iPhone scale ×0.54' : ' · in-game logical (1280×720)'), ox + W / 2, oy + 22, 15, '#2E3A2A');
      }
    });
  }
  return cv.toDataURL('image/png');
}

async function setupAnimals(page) {
  if (!fs.existsSync(ANDIR)) return 0;
  const files = fs.readdirSync(ANDIR).filter(f => /\.svg$/.test(f));
  const map = {};
  files.forEach(f => { map['animals/' + f.replace(/\.svg$/, '')] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(ANDIR, f)).toString('base64'); });
  return page.evaluate(async (m) => {
    const imgs = {};
    await Promise.all(Object.keys(m).map(k => new Promise(res => { const i = new Image(); i.onload = () => { imgs[k] = i; res(); }; i.onerror = () => res(); i.src = m[k]; })));
    window.KG = window.KG || {};
    window.KG.Assets = { images: imgs, has: k => !!imgs[k], img: k => imgs[k] || null };
    return Object.keys(imgs).length;
  }, map);
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const all = ['flowers', 'flowers_3x', 'states', 'things', 'things_3x', 'strawberries', 'garland', 'icons', 'round'];
  const names = process.argv.slice(2).length ? process.argv.slice(2) : all;
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.setContent('<!doctype html><html><body></body></html>');
  for (const f of JS) {
    try { await page.addScriptTag({ content: fs.readFileSync(f, 'utf8') }); } catch (e) { console.warn('skip', path.basename(f), e.message); }
  }
  const nA = await setupAnimals(page);
  if (nA) console.log('animal images loaded:', nA);
  for (const name of names) {
    const url = await page.evaluate(pageSheet, { name });
    const file = path.join(OUT, 'isle_' + name + '.png');
    fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
    console.log('wrote', path.relative(ROOT, file));
  }
  const st = await page.evaluate(() => window.KG.IsleArt.stats);
  console.log('cache stats', JSON.stringify(st));
  await browser.close();
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
