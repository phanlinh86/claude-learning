// Sasa's Oasis Dig — contact sheets for FO.DigArt (game/js/dig_art.js) → docs/art/dig_*.png
// Usage: node tools/dig_sheet.js [things things_3x mounds peek misc]
//   dig_things.png     every thing kind × colour / shape / animal at in-game size (item 110) on desert ground, with its
//                      thingBox (faint), plus a night row and dim / glow variants
//   dig_things_3x.png  the same things at 3× (330 px) — detail / outline check
//   dig_mounds.png     sand dunes at dig 0 / 0.33 / 0.66 / 1 (+ glow) with a peeking clipped thing, then the oasis at 0.3 /
//                      0.6 / 1 (item size) and 1 at 0.5× — one row per mood: spring / summer / autumn ground and winter night
//   dig_peek.png       every bucket colour / tile shape / animal / shell / tablet buried at dig 0 with its CONFIG.peek
//                      fraction (and × 0.85) — what the child sees sticking out of the sand
//   dig_misc.png       the whirlwind (3 t values, sand 0 / 1, lean, night, on a dune), fountain at h 0 / 60 / 160 (+ a thing
//                      riding it, night), sand bits, the flying carpet with 0 / 4 / 12 finds (day, night, ripple),
//                      every icon kind, ghost hand (tap + rub swirl)
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs/art');
const ART = fs.readFileSync(path.join(ROOT, 'game/js/dig_art.js'), 'utf8');

// runs in the page: draws one sheet, returns a PNG data URL
function pageSheet({ name }) {
  const A = window.FO.DigArt;
  const COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
  const SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval'];
  const ANIMALS = ['camel', 'tortoise', 'lizard', 'rabbit', 'owl', 'hedgehog', 'cat', 'goat'];
  const PEEK = { bucket: 0.40, tile: 0.42, toy: 0.48, shell: 0.42, tablet: 0.62 };
  const MOODS = {   // DESIGN §3 skies; ground ≈ the env ground strip (slightly darker than dune sand)
    spring: { sky: ['#BFE6F2', '#F3F1DE'], ground: '#E6CF9C', night: 0 },
    summer: { sky: ['#8FD0F0', '#F7E9C4'], ground: '#EACF96', night: 0 },
    autumn: { sky: ['#C9AFC9', '#F8E3C4'], ground: '#E2C690', night: 0 },
    winter: { sky: ['#1C2450', '#3A4A7A'], ground: '#9C8FAE', night: 1 }
  };
  const FONT = A.FONT, ITEM = 110;
  const cv = document.createElement('canvas'), g = cv.getContext('2d');
  function size(w, h, bg) { cv.width = w; cv.height = h; g.fillStyle = bg || '#EBD6A6'; g.fillRect(0, 0, w, h); }
  function label(t, x, y, s, col) { g.save(); g.font = '700 ' + (s || 13) + 'px ' + FONT; g.fillStyle = col || '#4A3A28'; g.textAlign = 'center'; g.fillText(t, x, y); g.restore(); }
  function dot(x, y) { g.fillStyle = '#E84A4A'; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }
  function thingCell(t, x, y, sz, opt, lab, col) {   // (x, y) = bottom centre
    const b = A.thingBox(t, sz);
    g.save(); g.strokeStyle = 'rgba(120,80,40,0.3)'; g.setLineDash([4, 4]); g.lineWidth = 1;
    g.strokeRect(x - b.w / 2, y + b.top, b.w, b.h); g.restore();
    g.save(); g.translate(x, y); A.drawThing(g, t, sz, Object.assign({ time: 0.3 }, opt || {})); g.restore();
    if (lab) label(lab, x, y + 18 * Math.max(1, sz / ITEM * 0.8), 13 * Math.max(1, sz / ITEM * 0.8), col);
  }
  const ROWS = [
    COLORS.map(c => [{ kind: 'bucket', color: c }, {}, 'bucket ' + c]).concat([[{ kind: 'bucket', color: 'red' }, { glow: 1 }, 'glow'], [{ kind: 'bucket', color: 'blue' }, { dim: 1 }, 'dim']]),
    SHAPES.map((s, i) => [{ kind: 'tile', shape: s, color: COLORS[i % 7] }, {}, s]).concat([[{ kind: 'tile', shape: 'star' }, {}, 'no colour']]),
    COLORS.map(c => [{ kind: 'tile', shape: 'heart', color: c }, {}, c]).concat([[{ kind: 'tile', shape: 'rect', color: 'pink' }, {}, 'rect pink'], [{ kind: 'tile', shape: 'triangle', color: 'yellow' }, {}, 'tri yellow']]),
    ANIMALS.map(a => [{ kind: 'toy', animal: a }, {}, a]).concat([[{ kind: 'toy', animal: 'camel' }, { dim: 1 }, 'dim']]),
    [[{ kind: 'shell' }, {}, 'shell'], [{ kind: 'shell' }, {}, 'shell ×1.25', 1.25], [{ kind: 'shell' }, {}, 'shell ×0.72', 0.72], [{ kind: 'tablet', text: 'A' }, {}, 'A'],
      [{ kind: 'tablet', text: 'b' }, {}, 'b'], [{ kind: 'tablet', text: '7' }, {}, '7'], [{ kind: 'tablet', text: '12' }, {}, '12'], [{ kind: 'tablet', text: 'Đ' }, {}, 'Đ'],
      [{ kind: 'egg' }, {}, 'unknown → sand ball']]
  ];
  const NIGHT_ROW = [[{ kind: 'bucket', color: 'red' }, { night: 1 }, 'red'], [{ kind: 'bucket', color: 'pink' }, { night: 1 }, 'pink'], [{ kind: 'bucket', color: 'purple' }, { night: 1 }, 'purple'],
    [{ kind: 'tile', shape: 'star', color: 'yellow' }, { night: 1 }, 'star'], [{ kind: 'tile', shape: 'circle', color: 'blue' }, { night: 1 }, 'blue'],
    [{ kind: 'toy', animal: 'cat' }, { night: 1 }, 'cat'], [{ kind: 'toy', animal: 'owl' }, { night: 1 }, 'owl'], [{ kind: 'shell' }, { night: 1 }, 'shell'], [{ kind: 'tablet', text: 'M' }, { night: 1 }, 'M']];

  // one dune cell, exactly as render.js does it: hole back → clipped thing → dune (+ the thing again unclipped once risen)
  function duneCell(x, y, c, nightV, idx) {
    const sz = c.size || ITEM, w = sz * 1.55, h0 = sz * 0.62;
    const m = { id: 'm' + idx, w, h0, dig: c.dig };
    const pileTop = y - h0 * (1 - c.dig), rise = c.rise || 0;
    const thingY = rise ? y - 0.12 * h0 : pileTop + sz * (1 - c.peek), clipY = rise ? y + 2 : pileTop + 4;
    const mo = { night: nightV, glow: c.glow || 0, sparkle: c.sparkle || 0, oasis: c.oasis || 0, time: 0.9 };
    const to = { night: nightV, glow: c.glow || 0, dim: c.dim || 0, time: 0.2 };
    g.save(); g.translate(x, y); A.drawHoleBack(g, m, mo); g.restore();
    if (c.t) {
      g.save(); g.beginPath(); g.rect(x - 200, y - 600, 400, clipY - (y - 600)); g.clip();
      g.translate(x, thingY); A.drawThing(g, c.t, sz, to); g.restore();
    }
    g.save(); g.translate(x, y); A.drawMound(g, m, mo); g.restore();
    if (c.t && rise > 0.6) { g.save(); g.translate(x, thingY); A.drawThing(g, c.t, sz, to); g.restore(); }
  }

  if (name === 'things') {
    const cw = 140, chh = 172, cols = 9;
    size(cw * cols, chh * (ROWS.length + 1) + 20);
    ROWS.forEach((row, r) => row.forEach((q, i) => thingCell(q[0], cw * i + cw / 2, chh * r + 140, ITEM * (q[3] || 1), q[1], q[2])));
    const y0 = chh * ROWS.length; g.fillStyle = '#2A3060'; g.fillRect(0, y0 + 4, cv.width, chh + 16);
    NIGHT_ROW.forEach((q, i) => thingCell(q[0], cw * i + cw / 2, y0 + 140, ITEM, q[1], 'night ' + q[2], '#ECE8F6'));
  } else if (name === 'things_3x') {
    const list = [].concat(...ROWS).filter(q => !q[1].dim && !q[1].glow && !q[3]), S = ITEM * 3, cw = 380, chh = 400, cols = 8;
    size(cw * cols, chh * Math.ceil(list.length / cols) + 20);
    list.forEach((q, i) => thingCell(q[0], cw * (i % cols) + cw / 2, chh * Math.floor(i / cols) + 360, S, q[1], q[2]));
  } else if (name === 'peek') {
    const cw = 210, chh = 220, perRow = 12, cells = [];
    const things = COLORS.map(c => ({ kind: 'bucket', color: c })).concat(SHAPES.map((s, i) => ({ kind: 'tile', shape: s, color: COLORS[i % 7] })))
      .concat(ANIMALS.map(a => ({ kind: 'toy', animal: a }))).concat([{ kind: 'shell' }, { kind: 'tablet', text: 'M' }, { kind: 'tablet', text: '9' }]);
    [1, 0.85].forEach(f => things.forEach(t => cells.push({ t, dig: 0, peek: PEEK[t.kind] * f, lab: (t.color && t.kind === 'bucket' ? t.color : t.shape || t.animal || t.text || t.kind) + (f < 1 ? ' ×.85' : ''), size: f < 1 ? 104 : ITEM })));
    size(cw * perRow, chh * Math.ceil(cells.length / perRow) + 30, MOODS.summer.ground);
    cells.forEach((c, i) => {
      const x = cw * (i % perRow) + cw / 2, y = chh * Math.floor(i / perRow) + 200;
      duneCell(x, y, c, 0, i); label(c.lab, x, y + 24, 13);
    });
    label('peek (CONFIG.peek, item 110) / × 0.85 (item 104), dig 0 — summer ground', 330, 16, 14);
  } else if (name === 'mounds') {
    const cw = 200, chh = 250, moods = ['spring', 'summer', 'autumn', 'winter'];
    const things = [{ kind: 'bucket', color: 'red' }, { kind: 'tile', shape: 'star', color: 'yellow' }, { kind: 'toy', animal: 'camel' }, { kind: 'shell' }];
    const cols = [{ dig: 0 }, { dig: 0.33 }, { dig: 0.66 }, { dig: 1 }, { dig: 1, rise: 1 }, { dig: 0, glow: 1, sparkle: 1 }, { dig: 1, rise: 1, dim: 1 },
      { dig: 1, oasis: 0.3, noThing: 1 }, { dig: 1, oasis: 0.6, noThing: 1 }, { dig: 1, oasis: 1, noThing: 1 }, { dig: 1, oasis: 1, noThing: 1, size: 55 }];
    size(cw * cols.length, chh * moods.length + 10);
    moods.forEach((mood, r) => {
      const M = MOODS[mood], y = chh * r, gr = g.createLinearGradient(0, y, 0, y + 130);
      gr.addColorStop(0, M.sky[0]); gr.addColorStop(1, M.sky[1]); g.fillStyle = gr; g.fillRect(0, y, cv.width, 130);
      g.fillStyle = M.ground; g.fillRect(0, y + 130, cv.width, chh - 130);
      label(mood, 34, y + 18, 14, M.night ? '#FFFFFF' : '#4A3A28');
      cols.forEach((c0, i) => {
        const t = things[r], c = Object.assign({ t: c0.noThing ? null : t, peek: PEEK[t.kind] }, c0);
        const x = cw * i + cw / 2, yy = y + 215;
        duneCell(x, yy, c, M.night, r * 20 + i);
        const lab = c.oasis ? 'oasis ' + c.oasis + (c.size ? ' ×0.5' : '') : c.rise ? (c.dim ? 'wrong (dim)' : 'risen') : c.glow ? 'glow' : 'dig ' + c.dig;
        label(lab, x, yy + 26, 13, M.night ? '#ECE8F6' : '#4A3A28');
      });
    });
  } else if (name === 'misc') {
    size(1700, 1420);
    // whirlwinds on a dune strip: 3 t values, sand 0 / 1, leaned; red dot = origin (bottom tip)
    const sky = g.createLinearGradient(0, 0, 0, 300); sky.addColorStop(0, '#8FD0F0'); sky.addColorStop(1, '#F7E9C4');
    g.fillStyle = sky; g.fillRect(0, 0, 1080, 300); g.fillStyle = '#EACF96'; g.fillRect(0, 250, 1080, 50);
    [[0, 0, 0], [0.13, 0, 0.5], [0.27, 0, 1], [0.4, 0.12, 1], [0.55, -0.12, 0.3]].forEach((q, i) => {
      const x = 90 + i * 150, y = 250;
      g.save(); g.translate(x, y); A.drawShovel(g, q[1], 118, { t: q[0], sand: q[2] }); g.restore(); dot(x, y);
      label('t ' + q[0] + ' sand ' + q[2] + (q[1] ? ' lean' : ''), x, 290, 12);
    });
    // a whirlwind sitting on a dune being dug, at 200
    const wm = { id: 'w', w: 170, h0: 68, dig: 0.4 };
    g.save(); g.translate(910, 270); A.drawHoleBack(g, wm, { time: 0 }); A.drawMound(g, wm, { time: 0 }); g.restore();
    g.save(); g.translate(910, 270 - 68 * 0.6); A.drawShovel(g, 0.05, 200, { t: 0.8, sand: 0.8 }); g.restore(); label('on a dune, size 200', 910, 292, 12);
    g.fillStyle = '#1C2450'; g.fillRect(1080, 0, 180, 300);
    g.save(); g.translate(1170, 250); A.drawShovel(g, 0, 140, { t: 0.5, sand: 0.7, night: 1 }); g.restore(); label('night', 1170, 290, 13, '#ECE8F6');
    // sand bits on ground and night
    g.fillStyle = '#EACF96'; g.fillRect(1270, 20, 420, 120); g.fillStyle = '#9C8FAE'; g.fillRect(1270, 140, 420, 120);
    [4, 6, 9, 12, 16, 24].forEach((r, i) => {
      g.save(); g.translate(1305 + i * 66, 80); A.drawSandBit(g, r, i * 0.7, { seed: i * 0.13 }); g.restore();
      g.save(); g.translate(1305 + i * 66, 200); A.drawSandBit(g, r, i * 0.7, { seed: i * 0.13, night: 1 }); g.restore();
    });
    label('sand bits r 4…24 (day / night)', 1480, 14);
    // fountains out of open holes: h 0 / 60 / 160 (+ t), a bucket riding a jet; night / width / alpha variants
    const fy = 580; g.fillStyle = '#EACF96'; g.fillRect(0, 310, 1700, 300);
    [[0, 0.2], [60, 0.2], [160, 0.2], [160, 0.55], [100, 1.1]].forEach((q, i) => {
      const x = 100 + i * 180, hm = { id: 'f' + i, w: 150, h0: 60, dig: 1 }, hole = A.moundGeom(hm).hole;
      g.save(); g.translate(x, fy); A.drawHoleBack(g, hm, {}); A.drawMound(g, hm, {}); g.restore();
      const hy = fy + hole.cy;
      g.save(); g.translate(x, hy); A.drawFountain(g, q[0], q[1]); g.restore(); dot(x, hy);
      if (i === 4) { g.save(); g.translate(x, hy - q[0] + 4); A.drawThing(g, { kind: 'bucket', color: 'blue' }, 80, { time: 0 }); g.restore(); }
      label('h ' + q[0] + ' t ' + q[1], x, fy + 24, 12);
    });
    g.fillStyle = '#1C2450'; g.fillRect(920, 310, 250, 300); g.fillStyle = '#9C8FAE'; g.fillRect(920, 560, 250, 50);
    g.save(); g.translate(1045, 566); A.drawFountain(g, 150, 0.4, { night: 1 }); g.restore(); label('night h 150', 1045, 602, 12, '#ECE8F6');
    g.save(); g.translate(1330, 566); A.drawFountain(g, 60, 0.9, { w: 70 }); g.restore(); label('w 70', 1330, 602, 12);
    g.save(); g.translate(1530, 566); A.drawFountain(g, 160, 0.9, { alpha: 0.5 }); g.restore(); label('alpha 0.5', 1530, 602, 12);
    // flying carpet: 0 / 4 / 12 finds, day sky and night sky; things sit in the first n slots, bobbing with carpetY
    const items = [{ kind: 'bucket', color: 'red' }, { kind: 'tile', shape: 'star', color: 'yellow' }, { kind: 'toy', animal: 'camel' }, { kind: 'shell' },
      { kind: 'tablet', text: 'A' }, { kind: 'tile', shape: 'rect', color: 'blue' }, { kind: 'toy', animal: 'owl' }, { kind: 'bucket', color: 'pink' },
      { kind: 'toy', animal: 'hedgehog' }, { kind: 'tile', shape: 'heart', color: 'green' }, { kind: 'bucket', color: 'purple' }, { kind: 'toy', animal: 'goat' }];
    [[0, 0, 0], [4, 0, 0], [12, 0, 0], [0, 1, 0], [4, 1, 0], [12, 0, 1]].forEach((q, j) => {
      const col = j % 3, row = Math.floor(j / 3), bx = 20 + col * 560, by = 620 + row * 170;
      const sk = g.createLinearGradient(0, by, 0, by + 150);
      if (q[1]) { sk.addColorStop(0, '#1C2450'); sk.addColorStop(1, '#3A4A7A'); } else { sk.addColorStop(0, '#8FD0F0'); sk.addColorStop(1, '#F7E9C4'); }
      g.fillStyle = sk; g.fillRect(bx, by, 540, 150);
      const shelf = { x: bx + 10, y: by + 40, w: 520, h: 92, size: 38, slots: [] };
      for (let i = 0; i < 12; i++) shelf.slots.push({ x: shelf.x + 36 + i * 40.5, y: shelf.y + shelf.h - 30 });
      const t = 2 + j * 0.7;
      A.drawShelf(g, shelf, { t, n: q[0], night: q[1], ripple: q[2], slots: true });
      for (let i = 0; i < q[0]; i++) { const s = shelf.slots[i]; g.save(); g.translate(s.x, s.y + A.carpetY(shelf, s.x, { t, ripple: q[2] })); A.drawThing(g, items[i], 38, { time: 0, night: q[1] * 0.6, shadow: true }); g.restore(); }
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.setLineDash([4, 4]); g.strokeRect(shelf.x, shelf.y, shelf.w, shelf.h); g.setLineDash([]);
      label((q[1] ? 'night ' : 'day ') + q[0] + ' finds' + (q[2] ? ' ripple' : ''), bx + 270, by + 16, 13, q[1] ? '#ECE8F6' : '#4A3A28');
    });
    // icons (size 100, centre origin; the box is shown)
    const icons = [{ kind: 'bucket', color: 'red' }, { kind: 'blob', color: 'blue' }, { kind: 'tile', shape: 'triangle', color: 'green' }, { kind: 'tile', shape: 'rect', color: 'orange' },
      { kind: 'toy', animal: 'tortoise' }, { kind: 'shell' }, { kind: 'number', n: 7 }, { kind: 'number', n: 12 }, { kind: 'letter', text: 'Ă' }, { kind: 'letter', text: 'q' },
      { kind: 'bucket', color: 'yellow' }, { kind: 'tile', shape: 'star', color: 'purple' },
      { kind: 'dots', n: 1 }, { kind: 'dots', n: 3 }, { kind: 'dots', n: 4 }, { kind: 'dots', n: 5 }, { kind: 'dots', n: 8 }, { kind: 'dots', n: 10 },
      { kind: 'size', size: 'big', of: 'shell' }, { kind: 'size', size: 'small', of: 'shell' }, { kind: 'size', size: 'big', of: 'bucket', color: 'purple' }, { kind: 'size', size: 'small', of: 'bucket', color: 'purple' },
      { kind: 'size', size: 'big', of: 'toy', animal: 'lizard' }, { kind: 'size', size: 'small', of: 'toy', animal: 'lizard' }];
    g.fillStyle = '#FFF8EA'; g.fillRect(0, 960, 1700, 280);
    icons.forEach((t, i) => {
      const x = 80 + (i % 12) * 130, y = 1020 + Math.floor(i / 12) * 135;
      g.strokeStyle = 'rgba(120,80,40,0.35)'; g.strokeRect(x - 50, y - 50, 100, 100);
      g.save(); g.translate(x, y); A.drawIcon(g, t, 100); g.restore();
      label(t.kind + (t.n != null ? ' ' + t.n : t.size ? ' ' + t.size : ''), x, y + 64, 11);
    });
    // ghost hand: tap phases and rub (swirl) phases
    g.fillStyle = '#D9BD86'; g.fillRect(0, 1240, 1700, 180);
    [0, 0.1, 0.4, 0.9].forEach((t, i) => { const x = 90 + i * 140, y = 1280; g.save(); g.translate(x, y); A.drawGhostHand(g, 110, t); g.restore(); dot(x, y); label('tap ' + t, x, 1410); });
    [0, 0.25, 0.5, 0.75].forEach((t, i) => { const x = 760 + i * 200, y = 1290; g.save(); g.translate(x, y); A.drawGhostHand(g, 110, t, { rub: true }); g.restore(); dot(x, y); label('rub ' + t, x, 1410); });
  }
  return cv.toDataURL('image/png');
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.setContent('<html><body style="margin:0"></body></html>');
  await p.addScriptTag({ content: ART });
  const names = process.argv.slice(2).length ? process.argv.slice(2) : ['things', 'things_3x', 'mounds', 'peek', 'misc'];
  for (const name of names) {
    const url = await p.evaluate(pageSheet, { name });
    const f = path.join(OUT, 'dig_' + name + '.png');
    fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64'));
    console.log('wrote', path.relative(ROOT, f));
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
