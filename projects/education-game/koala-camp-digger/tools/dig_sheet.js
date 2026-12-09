// Lala's Little Digger — contact sheets for KD.DigArt (game/js/dig_art.js) → docs/art/dig_*.png
// Usage: node tools/dig_sheet.js [things things_3x mounds peek digger bunting misc]
//   dig_things.png     every thing kind × colour / shape / animal at in-game size (item 110) on lakeshore sand, with its
//                      thingBox (faint), plus a night row and dim / glow variants
//   dig_things_3x.png  the same things at 3× (330 px) — detail / outline check
//   dig_mounds.png     sand mounds at dig 0 / 0.33 / 0.66 / 1 (+ glow) with a peeking clipped thing, then the grow at 0.3 /
//                      0.6 / 1 (item size) and 1 at 0.5× — one row per mood ground: morning / noon / sunset / night
//   dig_peek.png       every mug colour / badge shape / animal / pinecone / sign buried at dig 0 with its CONFIG.peek
//                      fraction (and × 0.85) — what the child sees sticking out of the sand
//   dig_digger.png     the wooden toy digger in 6 poses (rest, reach down-right, dig curl, dump up-left, carry high with a
//                      mug, wheelie + honk) at 1× and 2×, face 1 and face −1, day + night; arm joints marked on row 1
//   dig_bunting.png    the camp bunting with 0 / 4 / 12 finds (day, night, ripple)
//   dig_misc.png       sand clods, ta-da sparkle ring, dig scenes (digger beside a mound), every icon kind, ghost hand
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs/art');
const ART = fs.readFileSync(path.join(ROOT, 'game/js/dig_art.js'), 'utf8');

// runs in the page: draws one sheet, returns a PNG data URL
function pageSheet({ name }) {
  const A = window.KD.DigArt;
  const COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
  const SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval'];
  const ANIMALS = ['bear', 'deer', 'fox', 'rabbit', 'owl', 'hedgehog', 'raccoon', 'beaver'];
  const PEEK = { mug: 0.40, badge: 0.42, toy: 0.48, cone: 0.42, sign: 0.72 };
  const MOODS = {   // DESIGN §3 skies; ground ≈ the env lakeshore strip (a touch darker than mound sand)
    morning: { sky: ['#CFE3F0', '#F6E9DA'], ground: '#E2D0AA', night: 0 },
    noon: { sky: ['#8FCBEF', '#E4F2F6'], ground: '#E6D3AC', night: 0 },
    sunset: { sky: ['#B99BC6', '#F9DEBB'], ground: '#E0C9A0', night: 0 },
    night: { sky: ['#17204A', '#33447A'], ground: '#9894B0', night: 1 }
  };
  const FONT = A.FONT, ITEM = 110;
  const cv = document.createElement('canvas'), g = cv.getContext('2d');
  function size(w, h, bg) { cv.width = w; cv.height = h; g.fillStyle = bg || '#E4D3AE'; g.fillRect(0, 0, w, h); }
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
    COLORS.map(c => [{ kind: 'mug', color: c }, {}, 'mug ' + c]).concat([[{ kind: 'mug', color: 'red' }, { glow: 1 }, 'glow'], [{ kind: 'mug', color: 'blue' }, { dim: 1 }, 'dim']]),
    SHAPES.map((s, i) => [{ kind: 'badge', shape: s, color: COLORS[i % 7] }, {}, s]).concat([[{ kind: 'badge', shape: 'star' }, {}, 'no colour']]),
    COLORS.map(c => [{ kind: 'badge', shape: 'heart', color: c }, {}, c]).concat([[{ kind: 'badge', shape: 'rect', color: 'pink' }, {}, 'rect pink'], [{ kind: 'badge', shape: 'triangle', color: 'yellow' }, {}, 'tri yellow']]),
    ANIMALS.map(a => [{ kind: 'toy', animal: a }, {}, a]).concat([[{ kind: 'toy', animal: 'bear' }, { dim: 1 }, 'dim']]),
    [[{ kind: 'cone' }, {}, 'pinecone'], [{ kind: 'cone' }, {}, 'cone ×1.25', 1.25], [{ kind: 'cone' }, {}, 'cone ×0.72', 0.72], [{ kind: 'sign', text: 'A' }, {}, 'A'],
      [{ kind: 'sign', text: 'b' }, {}, 'b'], [{ kind: 'sign', text: '7' }, {}, '7'], [{ kind: 'sign', text: '12' }, {}, '12'], [{ kind: 'sign', text: 'Đ' }, {}, 'Đ'],
      [{ kind: 'egg' }, {}, 'unknown → clod']]
  ];
  const NIGHT_ROW = [[{ kind: 'mug', color: 'red' }, { night: 1 }, 'red'], [{ kind: 'mug', color: 'pink' }, { night: 1 }, 'pink'], [{ kind: 'mug', color: 'purple' }, { night: 1 }, 'purple'],
    [{ kind: 'badge', shape: 'star', color: 'yellow' }, { night: 1 }, 'star'], [{ kind: 'badge', shape: 'circle', color: 'blue' }, { night: 1 }, 'blue'],
    [{ kind: 'toy', animal: 'raccoon' }, { night: 1 }, 'raccoon'], [{ kind: 'toy', animal: 'owl' }, { night: 1 }, 'owl'], [{ kind: 'cone' }, { night: 1 }, 'cone'], [{ kind: 'sign', text: 'M' }, { night: 1 }, 'M']];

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
    const things = COLORS.map(c => ({ kind: 'mug', color: c })).concat(SHAPES.map((s, i) => ({ kind: 'badge', shape: s, color: COLORS[i % 7] })))
      .concat(ANIMALS.map(a => ({ kind: 'toy', animal: a }))).concat([{ kind: 'cone' }, { kind: 'sign', text: 'M' }, { kind: 'sign', text: '9' }]);
    const PK = t => t.kind === 'badge' && t.shape === 'star' ? 0.58 : t.kind === 'badge' && (t.shape === 'triangle' || t.shape === 'diamond') ? 0.5 : PEEK[t.kind];
    [1, 0.85].forEach(f => things.forEach(t => cells.push({ t, dig: 0, peek: PK(t) * f, lab: (t.color && t.kind === 'mug' ? t.color : t.shape || t.animal || t.text || t.kind) + (f < 1 ? ' ×.85' : ''), size: f < 1 ? 104 : ITEM })));
    size(cw * perRow, chh * Math.ceil(cells.length / perRow) + 30, MOODS.noon.ground);
    cells.forEach((c, i) => {
      const x = cw * (i % perRow) + cw / 2, y = chh * Math.floor(i / perRow) + 200;
      duneCell(x, y, c, 0, i); label(c.lab, x, y + 24, 13);
    });
    label('peek (CONFIG.peek, item 110) / × 0.85 (item 104), dig 0 — noon ground', 330, 16, 14);
  } else if (name === 'mounds') {
    const cw = 200, chh = 250, moods = ['morning', 'noon', 'sunset', 'night'];
    const things = [{ kind: 'mug', color: 'red' }, { kind: 'badge', shape: 'star', color: 'yellow' }, { kind: 'toy', animal: 'fox' }, { kind: 'cone' }];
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
        const lab = c.oasis ? 'grow ' + c.oasis + (c.size ? ' ×0.5' : '') : c.rise ? (c.dim ? 'wrong (dim)' : 'risen') : c.glow ? 'glow' : 'dig ' + c.dig;
        label(lab, x, yy + 26, 13, M.night ? '#ECE8F6' : '#4A3A28');
      });
    });
  } else if (name === 'digger') {
    // 6 poses × (1× face 1, 1× face −1, 2× face 1), day ground; then a night row; joints: red pivot, blue elbow, green tip, gold seat
    const S = 120, poses = [
      ['rest', s => Object.assign({}, A.diggerRest(s, 1))],
      ['reach down-right', s => ({ reachX: 1.0 * s, reachY: 0.05 * s, curl: 0 })],
      ['dig curl + load', s => ({ reachX: 0.92 * s, reachY: -0.2 * s, curl: 0.7, load: 0.9, tilt: 0.04 })],
      ['dump up-left (behind)', s => ({ reachX: -0.72 * s, reachY: -1.1 * s, curl: 0.05, load: 0.3 })],
      ['carry high + mug', s => ({ reachX: 0.72 * s, reachY: -1.28 * s, curl: 1, mug: 1 })],
      ['wheelie + honk', s => Object.assign({ wheelie: 1, bounce: 3, honk: 1, wheel: 1.1 }, A.diggerRest(s, 1))]
    ];
    const cw = 330, rowH = [260, 260, 470, 260];
    size(cw * poses.length, rowH.reduce((a, b) => a + b, 0) + 20);
    let y0 = 0;
    [[1, 1, 0], [1, -1, 0], [2, 1, 0], [1, 1, 1]].forEach((row, r) => {
      const sc = row[0], face = row[1], nightV = row[2], H = rowH[r], s = S * sc;
      const M = nightV ? MOODS.night : MOODS.noon, gr = g.createLinearGradient(0, y0, 0, y0 + H);
      gr.addColorStop(0, M.sky[0]); gr.addColorStop(1, M.sky[1]); g.fillStyle = gr; g.fillRect(0, y0, cv.width, H);
      const gy = y0 + H - 40; g.fillStyle = M.ground; g.fillRect(0, gy, cv.width, 40);
      poses.forEach((p, i) => {
        const x = cw * i + cw / 2 - face * 0.1 * s, base = p[1](s);
        const d = Object.assign({ size: s, face, wheel: 0.3 }, base);
        if (face < 0 && d.reachX != null) d.reachX = -d.reachX;
        g.save(); g.translate(x, gy); A.drawDigger(g, d, { t: 0.6 + i * 0.3, night: nightV, honk: base.honk || 0 });
        const a = A.diggerArm(d);
        if (base.mug) { g.save(); g.translate(a.cup.x, a.cup.y); A.drawThing(g, { kind: 'mug', color: 'red' }, 0.6 * s, { night: nightV * 0.6 }); g.restore(); }
        if (r === 0) [['pivot', '#E84A4A'], ['elbow', '#3C8DE8'], ['tip', '#2A8343'], ['seat', '#C99A12']].forEach(q => { g.fillStyle = q[1]; g.beginPath(); g.arc(a[q[0]].x, a[q[0]].y, 3, 0, 7); g.fill(); });
        if (r === 0) { g.strokeStyle = '#E84A4A'; g.lineWidth = 1; g.beginPath(); g.moveTo(d.reachX - 5, d.reachY); g.lineTo(d.reachX + 5, d.reachY); g.moveTo(d.reachX, d.reachY - 5); g.lineTo(d.reachX, d.reachY + 5); g.stroke(); }
        g.restore();
        label(p[0] + (sc > 1 ? ' 2×' : '') + (face < 0 ? ' face −1' : '') + (nightV ? ' night' : ''), cw * i + cw / 2, gy + 26, 13, nightV ? '#ECE8F6' : '#4A3A28');
      });
      y0 += H;
    });
  } else if (name === 'bunting') {
    size(1700, 560);
    const items = [{ kind: 'mug', color: 'red' }, { kind: 'badge', shape: 'star', color: 'yellow' }, { kind: 'toy', animal: 'fox' }, { kind: 'cone' },
      { kind: 'sign', text: 'A' }, { kind: 'badge', shape: 'rect', color: 'blue' }, { kind: 'toy', animal: 'owl' }, { kind: 'mug', color: 'pink' },
      { kind: 'toy', animal: 'hedgehog' }, { kind: 'badge', shape: 'heart', color: 'green' }, { kind: 'mug', color: 'purple' }, { kind: 'toy', animal: 'beaver' }];
    [[0, 0, 0], [4, 0, 0], [12, 0, 0], [0, 1, 0], [4, 1, 0], [12, 0, 1]].forEach((q, j) => {
      const col = j % 3, row = Math.floor(j / 3), bx = 20 + col * 560, by = 20 + row * 270;
      const sk = g.createLinearGradient(0, by, 0, by + 250);
      if (q[1]) { sk.addColorStop(0, '#17204A'); sk.addColorStop(1, '#33447A'); } else { sk.addColorStop(0, '#8FCBEF'); sk.addColorStop(1, '#E4F2F6'); }
      g.fillStyle = sk; g.fillRect(bx, by, 540, 250);
      const shelf = { x: bx + 10, y: by + 70, w: 520, h: 92, size: 38, slots: [] };
      for (let i = 0; i < 12; i++) shelf.slots.push({ x: shelf.x + 36 + i * 40.5, y: shelf.y + shelf.h - 30 });
      const t = 2 + j * 0.7, ro = { t, ripple: q[2] };
      A.drawShelf(g, shelf, { t, n: q[0], night: q[1], ripple: q[2], slots: true });
      for (let i = 0; i < q[0]; i++) {
        const s = shelf.slots[i], ry = A.ropeY(shelf, s.x, ro), pg = A.carpetGeom(shelf).peg;
        g.save(); g.translate(s.x, ry + pg); g.rotate(A.swingOf(shelf, s.x, ro)); g.translate(0, shelf.size);
        A.drawThing(g, items[i], 38, { time: 0, night: q[1] * 0.6 }); g.restore();
      }
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.setLineDash([4, 4]); g.strokeRect(shelf.x, shelf.y, shelf.w, shelf.h); g.setLineDash([]);
      label((q[1] ? 'night ' : 'day ') + q[0] + ' finds' + (q[2] ? ' ripple' : ''), bx + 270, by + 16, 13, q[1] ? '#ECE8F6' : '#4A3A28');
    });
  } else if (name === 'misc') {
    size(1700, 1000);
    // sand clods on ground and night
    g.fillStyle = MOODS.noon.ground; g.fillRect(0, 0, 440, 120); g.fillStyle = MOODS.night.ground; g.fillRect(0, 120, 440, 120);
    [4, 6, 9, 12, 16, 24].forEach((r, i) => {
      g.save(); g.translate(35 + i * 66, 60); A.drawSandBit(g, r, i * 0.7, { seed: i * 0.13 }); g.restore();
      g.save(); g.translate(35 + i * 66, 180); A.drawSandBit(g, r, i * 0.7, { seed: i * 0.13, night: 1 }); g.restore();
    });
    label('sand clods r 4…24 (day / night)', 220, 14);
    // ta-da sparkle rings
    g.fillStyle = '#8FCBEF'; g.fillRect(440, 0, 560, 240);
    [[0, 0.2], [60, 0.2], [160, 0.6], [120, 1.3]].forEach((q, i) => { g.save(); g.translate(510 + i * 135, 120); A.drawFountain(g, q[0], q[1]); g.restore(); dot(510 + i * 135, 120); label('h ' + q[0], 510 + i * 135, 230, 12); });
    // a dig scene: digger parked left of a mound, bucket in the mound top; another lifting a find
    g.fillStyle = '#E4F2F6'; g.fillRect(1000, 0, 700, 240); g.fillStyle = MOODS.noon.ground; g.fillRect(1000, 190, 700, 50);
    { const m = { id: 's', w: 170, h0: 68, dig: 0.45 }, mx = 1230, my = 205, sz = 126, gm = A.moundGeom(m);
      g.save(); g.translate(mx, my); A.drawHoleBack(g, m, {}); A.drawMound(g, m, {}); g.restore();
      const dx = mx - 1.0 * sz, d = { size: sz, face: 1, reachX: mx - dx + 4, reachY: my - dx * 0 + gm.pileTop - my + 6 + 0, curl: 0.2 };
      d.reachY = gm.pileTop + 8;
      g.save(); g.translate(dx, my); A.drawDigger(g, d, { t: 0 }); g.restore(); label('digging a mound (size 126)', mx - 50, 236, 12); }
    { const m = { id: 'l', w: 150, h0: 60, dig: 1 }, mx = 1470, my = 205, sz = 100;
      g.save(); g.translate(mx, my); A.drawHoleBack(g, m, {}); A.drawMound(g, m, { oasis: 0.2 }); g.restore();
      const dx = mx + 0.95 * sz, d = { size: sz, face: -1, reachX: -0.85 * sz, reachY: -1.05 * sz, curl: 1 };
      g.save(); g.translate(dx, my); A.drawDigger(g, d, { t: 0 }); const a = A.diggerArm(d); g.translate(a.cup.x, a.cup.y); A.drawThing(g, { kind: 'badge', shape: 'star', color: 'blue' }, 66, {}); g.restore();
      label('lift a find (face −1, cup point)', mx + 60, 236, 12); }
    // icons (size 100, centre origin; the box is shown)
    const icons = [{ kind: 'mug', color: 'red' }, { kind: 'blob', color: 'blue' }, { kind: 'badge', shape: 'triangle', color: 'green' }, { kind: 'badge', shape: 'rect', color: 'orange' },
      { kind: 'toy', animal: 'raccoon' }, { kind: 'cone' }, { kind: 'number', n: 7 }, { kind: 'number', n: 12 }, { kind: 'letter', text: 'Ă' }, { kind: 'letter', text: 'q' },
      { kind: 'mug', color: 'yellow' }, { kind: 'badge', shape: 'star', color: 'purple' },
      { kind: 'dots', n: 1 }, { kind: 'dots', n: 3 }, { kind: 'dots', n: 4 }, { kind: 'dots', n: 5 }, { kind: 'dots', n: 8 }, { kind: 'dots', n: 10 },
      { kind: 'size', size: 'big', of: 'cone' }, { kind: 'size', size: 'small', of: 'cone' }, { kind: 'size', size: 'big', of: 'mug', color: 'purple' }, { kind: 'size', size: 'small', of: 'mug', color: 'purple' },
      { kind: 'size', size: 'big', of: 'toy', animal: 'deer' }, { kind: 'size', size: 'small', of: 'toy', animal: 'deer' }];
    g.fillStyle = '#FFF8EA'; g.fillRect(0, 250, 1700, 300);
    icons.forEach((t, i) => {
      const x = 80 + (i % 12) * 130, y = 320 + Math.floor(i / 12) * 140;
      g.strokeStyle = 'rgba(120,80,40,0.35)'; g.strokeRect(x - 50, y - 50, 100, 100);
      g.save(); g.translate(x, y); A.drawIcon(g, t, 100); g.restore();
      label(t.kind + (t.n != null ? ' ' + t.n : t.size ? ' ' + t.size : ''), x, y + 64, 11);
    });
    // ghost hand: tap phases and rub (swirl) phases
    g.fillStyle = '#CDB68A'; g.fillRect(0, 560, 1700, 200);
    [0, 0.1, 0.4, 0.9].forEach((t, i) => { const x = 90 + i * 140, y = 600; g.save(); g.translate(x, y); A.drawGhostHand(g, 110, t); g.restore(); dot(x, y); label('tap ' + t, x, 750); });
    [0, 0.25, 0.5, 0.75].forEach((t, i) => { const x = 760 + i * 200, y = 610; g.save(); g.translate(x, y); A.drawGhostHand(g, 110, t, { rub: true }); g.restore(); dot(x, y); label('rub ' + t, x, 750); });
  }
  return cv.toDataURL('image/png');
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.setContent('<html><body style="margin:0"></body></html>');
  await p.addScriptTag({ content: ART });
  const names = process.argv.slice(2).length ? process.argv.slice(2) : ['things', 'things_3x', 'mounds', 'peek', 'digger', 'bunting', 'misc'];
  for (const name of names) {
    const url = await p.evaluate(pageSheet, { name });
    const f = path.join(OUT, 'dig_' + name + '.png');
    fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64'));
    console.log('wrote', path.relative(ROOT, f));
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
