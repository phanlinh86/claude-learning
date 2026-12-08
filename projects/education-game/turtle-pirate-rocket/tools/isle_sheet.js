// Coco's Coconut Rocket — contact sheets for CR.IsleArt (game/js/isle_art.js) → docs/art/isle_*.png
// Usage: node tools/isle_sheet.js [name ...]       (Playwright + the preinstalled Chromium; no install)
//   isle_states.png     islands in every state (rise through the waterline, aim, active, glow, gold, wob, dip, flag, sandbar,
//                       rain, alpha, variants) at in-game size (S = 190, itemH = 0.55·S), one band per mood sea
//   isle_things.png     every thing ON an island at in-game size: 5 objs × 7 colours, 8 shapes × 2 colours, starfish signs 1–12
//                       (± numeral), tiles, 12 animals, big:false — rows cycle the 4 mood seas
//   isle_things_3x.png  a selection at 3× (S = 570) to check outlines / shading
//   isle_starfish.png   starfish signs 1–12 (± numeral, count rings) in-game and at iPhone scale (×0.54)
//   isle_map.png        the treasure map (empty / 2 stamps / full / lit / X sparkle), every stamp, slingshot (rest, pulled,
//                       wobble), aim arcs (free / snapped), puffs, bubbles, drops, glints, ripples, splash life — 4 moods
//   isle_wave.png       the wave wipe at k .15 / .3 / .5 / .7 / .85 (→, ←, ↓)
//   isle_icons.png      Talk-time icons, home badges, hint hand presses
//   isle_round.png      mock scenes per mood (sky, sea, 3 islands, 2 sandbars, trail, map, slingshot, aim arc), logical + ×0.54
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs/art');
const JS = ['rng.js', 'i18n.js', 'content.js', 'isle_art.js'].map(f => path.join(ROOT, 'game/js', f)).filter(f => fs.existsSync(f));
const ANDIR = path.join(ROOT, 'game/assets/default/animals');

function pageSheet({ name }) {
  const A = window.CR.IsleArt;
  const COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
  // [name, skyTop, skyBottom, seaFar, seaNear, ink, rain, wind]
  const MOODS = [['sunny', '#A9D8F2', '#E6F4F7', '#5FB0BC', '#8FD3D1', '#20404A', 0, 0.2], ['breezy', '#9CCBE4', '#DCEFF2', '#5AA8B6', '#8ACFCF', '#20404A', 0, 0.8],
    ['rain', '#8E9DAE', '#B9C4CE', '#64909A', '#7FA9AE', '#14262C', 1, 0.6], ['rainbow', '#A7D5EE', '#F1F0E2', '#5FB0BC', '#8FD3D1', '#20404A', 0, 0.2]];
  const cv = document.createElement('canvas'), g = cv.getContext('2d');
  function size(w, h, bg) { cv.width = w; cv.height = h; g.fillStyle = bg || '#F4F1EA'; g.fillRect(0, 0, w, h); }
  function sea(x, y, w, h, i) {
    const m = MOODS[i % 4], gr = g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, m[3]); gr.addColorStop(1, m[4]);
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 2;
    for (let k = 0; k < w * h / 14000; k++) { const px = x + ((k * 97.3) % w), py = y + ((k * 53.7) % h); g.beginPath(); g.moveTo(px - 10, py); g.quadraticCurveTo(px, py - 4, px + 10, py); g.stroke(); }
  }
  function sky(x, y, w, h, i) { const m = MOODS[i % 4], gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, m[1]); gr.addColorStop(1, m[2]); g.fillStyle = gr; g.fillRect(x, y, w, h); }
  const ink = i => MOODS[i % 4][5], rainOf = i => MOODS[i % 4][6], windOf = i => MOODS[i % 4][7];
  function label(t, x, y, s, col) { g.save(); g.font = '700 ' + (s || 12) + 'px system-ui, sans-serif'; g.fillStyle = col || '#3A3640'; g.textAlign = 'center'; g.fillText(t, x, y); g.restore(); }
  // an island with its thing, the way render draws it: translate to the top centre → drawIsle → drawThing (itemH = 0.55·S)
  function isle(x, y, S, th, io, to) {
    g.save(); g.translate(x, y);
    A.drawIsle(g, S, io || {});
    if (th) A.drawThing(g, th, S * 0.55, to || {});
    g.restore();
  }
  const lab = t => !t ? '' : t.kind === 'obj' ? t.color + ' ' + t.obj : t.kind === 'shape' ? t.color + ' ' + t.shape : t.kind === 'dots' ? t.n + ' starfish' + (t.numeral ? ' +N' : '') : t.kind === 'tile' ? '"' + t.text + '"' : t.animal + (t.big === false ? ' small' : '');
  function sling(L, o) { A.drawPlatform(g, L, o); }

  if (name === 'things') {
    const list = [];
    A.OBJS.forEach(o => COLORS.forEach(c => list.push({ kind: 'obj', obj: o, color: c })));
    A.SHAPES.forEach((s, i) => list.push({ kind: 'shape', shape: s, color: COLORS[(i * 3) % 7] }));
    A.SHAPES.forEach((s, i) => list.push({ kind: 'shape', shape: s, color: COLORS[(i * 3 + 4) % 7] }));
    for (let n = 1; n <= 12; n++) list.push({ kind: 'dots', n });
    for (let n = 1; n <= 12; n++) list.push({ kind: 'dots', n, numeral: true });
    ['A', 'a', 'M', 'g', 'Q', '3+2', '7−4', '14+6', '10+10', '9', '20', 'Đ'].forEach(text => list.push({ kind: 'tile', text }));
    A.ANIMALS.forEach(a => list.push({ kind: 'animal', animal: a }));
    list.push({ kind: 'obj', obj: 'ball', color: 'red', big: false }, { kind: 'obj', ocr: 'umbrella', color: 'yellow', big: false }, { kind: 'animal', animal: 'pig', big: false });
    const cols = 12, cw = 215, rh = 240, rows = Math.ceil(list.length / cols);
    size(cw * cols, rh * rows + 20);
    for (let r = 0; r < rows; r++) sea(0, 20 + r * rh, cv.width, rh, r);
    label('isle_things · S = 190, itemH = 104.5 (in-game logical px) · rows cycle the 4 mood seas (sunny, breezy, rain, rainbow)', cv.width / 2, 15, 13);
    list.forEach((t, i) => {
      const r = Math.floor(i / cols), x = cw * (i % cols) + cw / 2, y = 20 + rh * r + 140;
      isle(x, y, 190, t, { seed: i, rain: rainOf(r), t: i });
      label(lab(t), x, y + 92, 11, ink(r));
    });
  } else if (name === 'things_3x') {
    const list = [{ kind: 'obj', obj: 'ball', color: 'red' }, { kind: 'obj', obj: 'pail', color: 'blue' }, { kind: 'obj', obj: 'shell', color: 'yellow' },
      { kind: 'obj', obj: 'umbrella', color: 'purple' }, { kind: 'obj', obj: 'kite', color: 'green' }, { kind: 'obj', obj: 'shell', color: 'orange' },
      { kind: 'dots', n: 5 }, { kind: 'dots', n: 3, numeral: true }, { kind: 'animal', animal: 'crab' }];
    const cw = 640, rh = 700, cols = 3, rows = Math.ceil(list.length / cols);
    size(cw * cols, rh * rows);
    list.forEach((t, i) => {
      const x0 = cw * (i % cols), y0 = rh * Math.floor(i / cols);
      sea(x0, y0, cw, rh, i);
      isle(x0 + cw / 2, y0 + rh * 0.55, 570, t, { seed: i, rain: rainOf(i), flag: i === 4 ? 1 : 0, t: 1 });
      label(lab(t) + ' · ' + MOODS[i % 4][0], x0 + cw / 2, y0 + rh - 14, 16, ink(i));
    });
  } else if (name === 'states') {
    const ball = { kind: 'obj', obj: 'ball', color: 'blue' }, kite = { kind: 'obj', obj: 'kite', color: 'red' }, pail = { kind: 'obj', obj: 'pail', color: 'orange' };
    const V = [
      ['rest', kite, {}], ['sub .6·S rise .1', kite, { sub: 114, rise: 0.1 }], ['sub .3·S rise .5', kite, { sub: 57, rise: 0.5 }], ['sub .08·S rise .85', kite, { sub: 15, rise: 0.85 }],
      ['aim 1', ball, { aim: 1 }], ['active 1', ball, { active: 1 }], ['glow 1', ball, { glow: 1 }, { glow: 1 }], ['gold 1', pail, { gold: 1 }],
      ['wob −1', kite, { wob: -1 }, { wiggle: -1 }], ['wob 1', kite, { wob: 1 }, { wiggle: 1 }], ['dip +16', pail, { dip: 16 }], ['dip −10', pail, { dip: -10 }],
      ['flag .5', null, { flag: 0.5, t: 0.3 }], ['flag 1', null, { flag: 1, t: 1 }], ['sandbar (×0.6) + flag', null, { stone: 1, flag: 1, sc: 0.6, t: 0.7 }], ['sandbar t 1.4', null, { stone: 1, flag: 1, sc: 0.6, t: 1.4 }],
      ['rain 1', pail, { rain: 1, t: 0.4 }], ['alpha .5', kite, { alpha: 0.5 }], ['sink sub .4·S', ball, { sub: 76, rise: 1 }], ['no palm', ball, { seed: 1, palm: false }]
    ];
    for (let v = 0; v < 4; v++) V.push(['variant ' + v, null, { seed: v }]);
    const cw = 230, rh = 230, cols = 12, rows = Math.ceil(V.length / cols);
    size(cw * cols, rh * rows * 4 + 20);
    label('isle_states · S = 190 · one band per mood sea: sunny, breezy, rain (rain 1), rainbow · the dashed line = the fixed waterline', cv.width / 2, 15, 13);
    for (let mi = 0; mi < 4; mi++) {
      const oy = 20 + mi * rh * rows;
      sea(0, oy, cv.width, rh * rows, mi);
      V.forEach((v, i) => {
        const x = cw * (i % cols) + cw / 2, y = oy + rh * Math.floor(i / cols) + 120;
        const o = Object.assign({ seed: i, rain: rainOf(mi), wind: windOf(mi) }, v[2]); const sc = o.sc || 1, sub = o.sub || 0;
        g.save(); g.translate(x, y + sub); g.scale(sc, sc);
        A.drawIsle(g, 190, o); if (v[1]) A.drawThing(g, v[1], 190 * 0.55, Object.assign({ alpha: o.alpha == null ? 1 : o.alpha }, v[3] || {}));
        g.restore();
        if (sub) { g.save(); g.strokeStyle = 'rgba(255,255,255,0.5)'; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(x - 100, y + 19); g.lineTo(x + 100, y + 19); g.stroke(); g.restore(); }
        label(v[0], x, y + 98, 11, ink(mi));
      });
    }
  } else if (name === 'starfish') {
    size(2200, 900);
    [0, 1].forEach(half => {
      const oy = half * 450; sea(0, oy, 2200, 450, half ? 2 : 0);
      label(half ? 'starfish signs at iPhone scale (S = 176 × 0.54) on the rain sea' : 'starfish signs 1–12, in-game (S = 176): plain, + numeral with count rings', 1100, oy + 18, 13, ink(half ? 2 : 0));
      for (let n = 1; n <= 12; n++) {
        if (!half) {
          isle(90 + (n - 1) * 180, oy + 170, 176, { kind: 'dots', n }, { seed: n }, {});
          isle(90 + (n - 1) * 180, oy + 380, 176, { kind: 'dots', n, numeral: true }, { seed: n + 1 }, { count: Math.ceil(n / 2) });
        } else {
          g.save(); g.translate(60 + (n - 1) * 180, oy + 40); g.scale(0.54, 0.54);
          isle(0, 230, 176, { kind: 'dots', n }, { seed: n, rain: 1 }); isle(160, 560, 176, { kind: 'dots', n, numeral: true }, { seed: n + 2, rain: 1 });
          g.restore();
        }
      }
    });
  } else if (name === 'map') {
    const W = 1900, H = 560;
    size(W, H * 4);
    const things = [{ kind: 'obj', obj: 'ball', color: 'red' }, { kind: 'obj', obj: 'pail', color: 'blue' }, { kind: 'obj', obj: 'shell', color: 'yellow' }, { kind: 'obj', obj: 'kite', color: 'green' },
      { kind: 'obj', obj: 'umbrella', color: 'orange' }, { kind: 'obj', obj: 'shell', color: 'purple' }, { kind: 'obj', obj: 'ball', color: 'pink' }, { kind: 'shape', shape: 'star', color: 'yellow' },
      { kind: 'shape', shape: 'heart', color: 'red' }, { kind: 'dots', n: 4 }, { kind: 'dots', n: 12 }, { kind: 'tile', text: 'B' }, { kind: 'tile', text: '3+2' }, { kind: 'animal', animal: 'duck' }, { kind: 'animal', animal: 'penguin' }];
    for (let mi = 0; mi < 4; mi++) {
      const oy = mi * H; sky(0, oy, W, 110, mi); sea(0, oy + 110, W, H - 110, mi);
      g.fillStyle = '#EBD7AE'; g.fillRect(0, oy + H - 70, W, 70);
      label(MOODS[mi][0], 40, oy + 22, 15, ink(mi));
      // maps: empty / 2 stamps / full / lit .55 + x / lit 1 + x 1
      const states = [[0, 0, 0], [2, 0, 0], [4, 0, 0], [4, 0.55, 0], [4, 1, 1]];
      states.forEach((s, j) => {
        const m = { x0: 30 + j * 236, y0: oy + 40, x1: 30 + j * 236 + 220, y1: oy + 190 };
        const slots = [0, 1, 2, 3].map(i => ({ x: m.x0 + 220 * (0.24 + 0.17 * i), y: m.y0 + 150 * (i % 2 ? 0.36 : 0.62) })), mapX = { x: m.x0 + 220 * 0.88, y: m.y0 + 150 * 0.34 };
        A.drawVine(g, m, { slots, mapX, lit: s[1], x: s[2], t: j * 0.7, wind: windOf(mi), rain: rainOf(mi), postY: oy + H - 50 });
        for (let i = 0; i < s[0]; i++) { g.save(); g.translate(slots[i].x, slots[i].y); A.drawLantern(g, things[(i + j + mi) % things.length], 44, { glow: s[1] > 0 && i / 4 < s[1] ? 0.8 : 0, t: j }); g.restore(); }
        label(['empty', '2 stamps', 'full', 'lit .55, X .5', 'lit 1, X 1'][j], m.x0 + 110, oy + 212, 12, ink(mi));
      });
      // every stamp at 44 and one pop squash
      things.forEach((t, i) => { g.save(); g.translate(1230 + (i % 8) * 56, oy + 60 + Math.floor(i / 8) * 60); A.drawLantern(g, t, 44, { pop: i === 14 ? 0.4 : 1, glow: i === 13 ? 1 : 0, t: 1 }); g.restore(); });
      // slingshot: rest / pulled down-left / wobble, with a fake rocket body between back + front
      [[0, 0, 0], [-90, 70, 0], [0, 0, 0.8]].forEach((p, j) => {
        const pad = { x: 160 + j * 260, y: oy + H - 60 }, L = { pad, sling: { lx: pad.x - 70, ly: pad.y - 120, rx: pad.x + 70, ry: pad.y - 120, postY: pad.y + 30 } };
        const pouch = { x: pad.x + p[0], y: pad.y - 70 + p[1] }, stretch = Math.min(1, Math.hypot(p[0], p[1]) / 150);
        A.drawPlatform(g, L, { pouch, stretch, wob: p[2], t: 0.37 });
        g.save(); g.translate(pouch.x, pouch.y); g.rotate(Math.atan2(-p[0], p[1] || 1) * (p[0] ? 1 : 0)); g.fillStyle = '#9A6A48'; g.strokeStyle = '#5A3C28'; g.lineWidth = 3;
        g.beginPath(); g.ellipse(0, -10, 26, 60, 0, 0, Math.PI * 2); g.fill(); g.stroke(); g.restore();
        A.drawSlingFront(g, L, { pouch, stretch, wob: p[2], t: 0.37 });
        label(['sling rest', 'pulled 114 px', 'wobble'][j], pad.x, oy + H - 10, 12, '#5A4630');
      });
      // aim arcs: free + snapped
      [0, 1].forEach(sn => {
        const ap = []; for (let i = 0; i < 18; i++) { const f = i / 17; ap.push({ x: 830 + 300 * f, y: oy + 420 - Math.sin(f * Math.PI) * 140 + f * 20 - sn * 90 }); }
        A.drawAim(g, ap, { t: 0.3, snapped: sn });
      });
      label('aim free / snapped', 980, oy + 450, 12, ink(mi));
      // particles
      const px = 1250, py = oy + 250;
      [['puff', 10], ['spark', 9], ['bubble', 10], ['drop', 7]].forEach((k, i) => { [0.4, 0.7, 1].forEach((a, j) => A.drawPuff(g, px + i * 70 + j * 18, py + j * 14, k[1], a, k[0])); label(k[0], px + i * 70 + 18, py + 56, 11, ink(mi)); });
      [3, 5, 8].forEach((r, i) => A.drawFirefly(g, px + 300 + i * 40, py + 10, r, 1));
      label('glints', px + 340, py + 56, 11, ink(mi));
      [14, 28, 46].forEach((r, i) => A.drawRipple(g, px + 60 + i * 110, py + 120, r, 1 - i * 0.25));
      [0.05, 0.2, 0.4, 0.6, 0.85].forEach((k, i) => A.drawSplash(g, px + 30 + i * 90, py + 230, 70, k));
      label('ripples · splash life .05 → .85', px + 220, py + 260, 11, ink(mi));
    }
  } else if (name === 'wave') {
    const W = 360, H = 240, ks = [0.15, 0.3, 0.5, 0.7, 0.85], dirs = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0.3, y: 1 }];
    size(W * ks.length + 20 * (ks.length + 1), (H + 30) * dirs.length + 20, '#F4F1EA');
    dirs.forEach((d, r) => ks.forEach((k, c) => {
      const x = 20 + c * (W + 20), y = 20 + r * (H + 30);
      g.save(); g.beginPath(); g.rect(x, y, W, H); g.clip(); g.translate(x, y);
      sky(0, 0, W, 60, 0); sea(0, 60, W, H - 60, 0);
      g.scale(W / 1280, H / 720 * (1280 / 720) * (720 / 1280));
      g.restore();
      g.save(); g.beginPath(); g.rect(x, y, W, H); g.clip(); g.translate(x, y); g.scale(W / 1280, H / 853);
      A.drawWave(g, { W: 1280, H: 853 }, k, d); g.restore();
      label('k ' + k + ' dir (' + d.x + ', ' + d.y + ')', x + W / 2, y + H + 16, 12);
    }));
  } else if (name === 'icons') {
    size(1500, 560, '#F4F1EA');
    const ch = [{ kind: 'color', color: 'red' }, { kind: 'color', color: 'blue' }, { kind: 'color', color: 'yellow' }, { kind: 'number', n: 3 }, { kind: 'number', n: 8 }, { kind: 'number', n: 12 },
      { kind: 'size', big: true }, { kind: 'size', big: false }, { kind: 'letter', text: 'Q' }, { kind: 'obj', obj: 'umbrella', color: 'green' }, { kind: 'dots', n: 4 }, { kind: 'animal', animal: 'crab' }];
    ch.forEach((c, i) => { g.save(); g.translate(70 + i * 120, 80); g.fillStyle = '#FFFFFF'; g.fillRect(-55, -55, 110, 110); A.drawIcon(g, c, 110); g.restore(); });
    A.HOMES.forEach((h, i) => { g.save(); g.translate(80 + i * 130, 260); A.drawHomeBadge(g, h, 50, {}); g.restore(); });
    [0, 0.5, 1].forEach((p, i) => { sea(800 + i * 220, 200, 200, 300, 0); A.drawHintHand(g, 880 + i * 220, 260, p, i === 2 ? 0.6 : 1); });
  } else if (name === 'round') {
    const W = 1280, H = 720;
    size(W * 2, H * 2);
    MOODS.forEach((m, mi) => {
      const ox = (mi % 2) * W, oy = Math.floor(mi / 2) * H, k = mi === 3 ? 0.54 : 1;
      g.save(); g.beginPath(); g.rect(ox, oy, W, H); g.clip(); g.translate(ox, oy);
      const horizon = 190, shore = 620;
      sky(0, 0, W, horizon, mi); sea(0, horizon, W, shore - horizon, mi);
      g.fillStyle = '#EBD7AE'; g.fillRect(0, shore, W, H - shore); g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillRect(0, shore - 3, W, 6);
      g.save(); if (k !== 1) { g.translate(W * (1 - k) / 2, H * (1 - k) / 2); g.scale(k, k); }
      const pad = { x: 200, y: 650 }, L = { pad, sling: { lx: 130, ly: 530, rx: 270, ry: 530, postY: 680 } }, pouch = { x: 200, y: 580 };
      const map = { x0: 24, y0: 210, x1: 244, y1: 360 }, slots = [0, 1, 2, 3].map(i => ({ x: map.x0 + 220 * (0.24 + 0.17 * i), y: map.y0 + 150 * (i % 2 ? 0.36 : 0.62) }));
      const things = [[{ kind: 'obj', obj: 'ball', color: 'red' }, { kind: 'obj', obj: 'pail', color: 'blue' }, { kind: 'obj', obj: 'umbrella', color: 'yellow' }],
        [{ kind: 'shape', shape: 'star', color: 'green' }, { kind: 'shape', shape: 'heart', color: 'red' }, { kind: 'shape', shape: 'triangle', color: 'blue' }],
        [{ kind: 'dots', n: 3 }, { kind: 'dots', n: 5 }, { kind: 'dots', n: 2 }], [{ kind: 'animal', animal: 'crab' }, { kind: 'animal', animal: 'penguin' }, { kind: 'obj', obj: 'shell', color: 'purple' }]][mi];
      const trail = [], seg = (a, b, up) => { for (let i = 0; i <= 30; i++) { const f = i / 30; trail.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f - Math.sin(f * Math.PI) * up }); } };
      const bars = [[520, 470], [760, 300]];
      seg([pad.x, pouch.y], bars[0], 170); seg([pad.x, pouch.y], bars[1], 220);
      A.drawTrail(g, trail, { t: mi });
      bars.forEach((s, j) => { g.save(); g.translate(s[0], s[1]); g.scale(0.6, 0.6); A.drawIsle(g, 190, { seed: j + mi, stone: 1, flag: 1, t: mi + j, rain: rainOf(mi), wind: windOf(mi) }); g.restore(); });
      const homes = [[980, 290], [1120, 470], [840, 520]];
      homes.forEach((p, i) => isle(p[0], p[1], 190, things[i], { seed: mi * 3 + i, aim: i === 0 ? 1 : 0, rain: rainOf(mi), t: i }, {}));
      A.drawVine(g, map, { slots, t: mi, wind: windOf(mi), rain: rainOf(mi), postY: 640 });
      [0, 1].forEach(i => { g.save(); g.translate(slots[i].x, slots[i].y); A.drawLantern(g, [{ kind: 'obj', obj: 'kite', color: 'orange' }, { kind: 'dots', n: 3 }][i], 44, {}); g.restore(); });
      A.drawPlatform(g, L, { pouch: { x: 160, y: 610 }, stretch: 0.4 });
      const ap = []; for (let i = 0; i < 18; i++) { const f = i / 17; ap.push({ x: 160 + (980 - 0.3 * 190 - 160) * f, y: 610 + (290 - 610) * f - Math.sin(f * Math.PI) * 200 }); }
      A.drawAim(g, ap, { t: 0.3, snapped: 1 });
      g.save(); g.translate(160, 610); g.rotate(0.5); g.fillStyle = '#9A6A48'; g.strokeStyle = '#5A3C28'; g.lineWidth = 3; g.beginPath(); g.ellipse(0, -14, 26, 58, 0, 0, Math.PI * 2); g.fill(); g.stroke(); g.restore();
      A.drawSlingFront(g, L, { pouch: { x: 160, y: 610 }, stretch: 0.4 });
      g.save(); g.translate(slots[0].x, slots[0].y); g.restore();
      A.drawRipple(g, 1120, 520, 70, 0.6); A.drawSplash(g, 1120, 510, 80, 0.25); A.drawPuff(g, 200, 640, 8, 0.8, 'bubble');
      g.restore();
      label(m[0] + (k !== 1 ? ' · iPhone ×0.54' : ' · logical 1280×720'), W / 2, 24, 16, ink(mi));
      g.restore();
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
    window.CR = window.CR || {};
    window.CR.Assets = { images: imgs, has: k => !!imgs[k], img: k => imgs[k] || null };
    return Object.keys(imgs).length;
  }, map);
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const all = ['states', 'things', 'things_3x', 'starfish', 'map', 'wave', 'icons', 'round'];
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
  const st = await page.evaluate(() => window.CR.IsleArt.stats);
  console.log('cache stats', JSON.stringify(st));
  await browser.close();
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
