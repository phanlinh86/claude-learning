#!/usr/bin/env node
// Bibi's Rain Trails — contact sheets for RT.GardenArt (character artist B).
// Run from the game folder root:   node tools/garden_sheet.js
//   → docs/art/garden_beds.png      the bed in 4 moods (screen size, s 0.75) with a yellow / red / water path each
//                                   (untouched + half traced with water, sprouts, a bud / an animal goal)
//   → docs/art/garden_guides.png    guides untouched / half traced / done for a wave, a triangle, the numeral 3, the
//                                   numeral 4 (2 strokes) and the letter A (3 strokes) at s 0.6 (≈ an iPhone bed)
//   → docs/art/garden_flowers.png   flowers in every palette colour at open 0 / .25 / .5 / .75 / 1 (+ face), buds,
//                                   sprouts growing, water ribbons, a pond filling, raindrops
//   → docs/art/garden_animals.png   all 8 animals normal + happy at 1× (90 px) on sand, and hop / look
//   → docs/art/garden_animals_3x.png all 8 animals normal + happy at 3× (270 px)
//   → docs/art/garden_icons.png     the planter with flowers (day / night), Talk icons, ghost hand
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const JS = path.join(ROOT, 'game', 'js');
const OUT = path.join(ROOT, 'docs', 'art');

async function sheet(browser, name, dpr, fnName) {
  const page = await browser.newPage({ deviceScaleFactor: dpr, viewport: { width: 800, height: 600 } });
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.setContent('<!doctype html><html><body style="margin:0;background:#9FBF86"></body></html>');
  for (const f of ['rng.js', 'i18n.js', 'trace.js', 'garden_art.js']) {
    const p = path.join(JS, f);
    if (fs.existsSync(p)) await page.addScriptTag({ path: p });
  }
  await page.addScriptTag({ content: '(' + pageLib.toString() + ')();' });
  const size = await page.evaluate((fn) => window.SHEETS[fn](), fnName);
  await page.setViewportSize({ width: size.w, height: size.h });
  const el = await page.$('canvas');
  await el.screenshot({ path: path.join(OUT, name) });
  await page.close();
  console.log('wrote docs/art/' + name, size.w + '×' + size.h, '@' + dpr + 'x');
}

/* ----------------------------------------------------------------------------- runs inside the page */
function pageLib() {
  const A = RT.GardenArt, T = RT.Trace, COLORS = A.COLORS, T0 = 0.37;
  function mk(w, h, bg) {
    const dpr = window.devicePixelRatio || 1, c = document.createElement('canvas');
    c.width = w * dpr; c.height = h * dpr; c.style.width = w + 'px'; c.style.height = h + 'px'; c.style.display = 'block';
    document.body.innerHTML = ''; document.body.appendChild(c);
    const ctx = c.getContext('2d'); ctx.scale(dpr, dpr);
    ctx.fillStyle = bg || '#9FBF86'; ctx.fillRect(0, 0, w, h);
    return ctx;
  }
  function label(ctx, t, x, y, col) { ctx.font = '600 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = col || 'rgba(30,40,20,0.9)'; ctx.fillText(t, x, y); }
  function head(ctx, t, x, y, col) { ctx.font = '800 17px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = col || '#22331A'; ctx.fillText(t, x, y); }
  function sand(ctx, x, y, w, h) { ctx.fillStyle = '#EFE2C6'; ctx.fillRect(x, y, w, h); }
  /** state at a fraction of the whole path */
  function stateAt(p, frac) {
    const st = T.start(p); if (frac <= 0) return st;
    if (frac >= 1) { st.complete = true; st.stroke = p.strokes.length - 1; st.done = p.strokes[p.strokes.length - 1].len; return st; }
    let left = p.len * frac;
    for (let i = 0; i < p.strokes.length; i++) { if (left <= p.strokes[i].len) { st.stroke = i; st.done = left; return st; } left -= p.strokes[i].len; }
    return st;
  }
  function drawPath(ctx, p, frac, hex, extra) {
    const st = stateAt(p, frac);
    if (frac > 0) A.drawWater(ctx, T.drawn(p, st), 20, { hex, wet: 0.8, time: T0 });
    if (!st.complete) A.drawGuide(ctx, p, st, Object.assign({ hex, time: T0, pulse: 0.3 }, extra || {}));
    return st;
  }
  function bed(ctx, x, y, s, mood, draw) {
    const box = { x, y, w: 600 * s, h: 400 * s };
    A.drawBed(ctx, box, { mood, time: T0 });
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s); draw(ctx); ctx.restore();
  }
  const SKY = { morning: ['#C9DDE6', '#FFF1DA'], noon: ['#9DB9CC', '#DCE8EE'], sunset: ['#B58FC4', '#FFE3B6'], night: ['#1F2A52', '#46527E'] };

  window.SHEETS = {
    beds() {
      const s = 0.75, bw = 600 * s, bh = 400 * s, gap = 50, W = bw * 2 + gap * 3, H = (bh + gap + 24) * 2 + gap;
      const ctx = mk(W, H);
      A.MOODS.forEach((m, i) => {
        const cx = gap + (i % 2) * (bw + gap), cy = gap + 24 + Math.floor(i / 2) * (bh + gap + 24);
        const g = ctx.createLinearGradient(0, cy - gap, 0, cy + bh + gap); g.addColorStop(0, SKY[m][0]); g.addColorStop(1, SKY[m][1]);
        ctx.fillStyle = g; ctx.fillRect(cx - gap / 2, cy - gap / 2 - 24, bw + gap, bh + gap + 24);
        head(ctx, m, cx, cy - 40, m === 'night' ? '#FFFFFF' : '#22331A');
        bed(ctx, cx, cy, s, m, (c) => {
          const rows = [['yellow', 'wave', 75], ['red', 'zigzag', 200], [null, 'arc', 325]];
          rows.forEach(([col, id, ry], k) => {
            const p = T.path({ kind: 'stroke', id, cx: 260, cy: ry, w: 400, h: 70 });
            drawPath(c, p, k === 1 ? 0.5 : 0, col);
            if (k === 1) { [[150, 230], [220, 168]].forEach(([sx, sy]) => { c.save(); c.translate(sx, sy); A.drawSprout(c, 30, 1, { time: T0 }); c.restore(); }); }
            c.save(); c.translate(535, ry + 40);
            if (col) A.drawBud(c, col, 60, k === 0 ? 1 : 0, { face: k === 0 }); else A.drawAnimal(c, 'frog', 80, { time: T0 });
            c.restore();
          });
        });
      });
      return { w: W, h: H };
    },
    guides() {
      const s = 0.6, bw = 600 * s, bh = 400 * s, gap = 40, W = (bw + gap) * 3 + gap, specs = [
        ['wave (colour, yellow)', { kind: 'stroke', id: 'wave', cx: 300, cy: 200, w: 440, h: 140 }, 'yellow'],
        ['triangle (water)', { kind: 'shape', shape: 'triangle', cx: 300, cy: 200, size: 280 }, null],
        ['numeral 3', { kind: 'glyph', text: '3', cx: 300, cy: 200, h: 280 }, null],
        ['numeral 4 (2 strokes)', { kind: 'glyph', text: '4', cx: 300, cy: 200, h: 280 }, null],
        ['letter A (3 strokes)', { kind: 'glyph', text: 'A', cx: 300, cy: 200, h: 280 }, null],
        ['road → animal', { kind: 'road', from: { x: 60, y: 220 }, to: { x: 470, y: 200 }, bumps: 2 }, null]
      ];
      const H = specs.length * (bh + gap + 30) + gap, ctx = mk(W, H);
      specs.forEach(([name, spec, col], r) => {
        const p = T.path(spec);
        [0, 0.5, 1].forEach((frac, k) => {
          const x = gap + k * (bw + gap), y = gap + 30 + r * (bh + gap + 30);
          head(ctx, name + ' — ' + ['untouched', 'half', 'done'][k], x, y - 38);
          bed(ctx, x, y, s, 'morning', (c) => {
            if (spec.kind === 'shape' && frac > 0) A.drawPond(c, p.strokes[0].pts, frac >= 1 ? 0.75 : 0, { time: T0 });
            drawPath(c, p, frac, col);
            if (spec.kind === 'road') { c.save(); c.translate(530, 250); A.drawAnimal(c, 'bee', 90, { happy: frac >= 1, time: T0 }); c.restore(); }
          });
        });
      });
      return { w: W, h: H };
    },
    flowers() {
      const W = 1240, H = 1060, ctx = mk(W, H);
      sand(ctx, 0, 0, W, H);
      let y = 16;
      head(ctx, 'Flowers 70 px — open 0 / .25 / .5 / .75 / 1 / 1.12 (overshoot) / 1 + face, bud (open 0, 1)', 16, y); y += 30;
      COLORS.forEach((col, r) => {
        const opens = [0, 0.25, 0.5, 0.75, 1, 1.12];
        opens.forEach((o, i) => { ctx.save(); ctx.translate(50 + i * 90, y + 84); A.drawFlower(ctx, col, 70, { open: o }); ctx.restore(); });
        ctx.save(); ctx.translate(50 + 6 * 90, y + 84); A.drawFlower(ctx, col, 70, { open: 1, face: true }); ctx.restore();
        ctx.save(); ctx.translate(50 + 7 * 90, y + 84); A.drawBud(ctx, col, 60, 0); ctx.restore();
        ctx.save(); ctx.translate(50 + 8 * 90, y + 84); A.drawBud(ctx, col, 60, 1, { face: true }); ctx.restore();
        label(ctx, col, 50 + 9 * 90, y + 50);
        y += 96;
      });
      // sprouts + drops
      head(ctx, 'Sprouts grow 0.2 … 1.2, + flower head; raindrop (finger head) plain / glow / squash / yellow', 16, y); y += 26;
      [0.2, 0.4, 0.6, 0.8, 1, 1.2].forEach((g, i) => { ctx.save(); ctx.translate(40 + i * 60, y + 50); A.drawSprout(ctx, 34, g); ctx.restore(); });
      ['red', 'yellow', 'purple'].forEach((h, i) => { ctx.save(); ctx.translate(420 + i * 60, y + 50); A.drawSprout(ctx, 34, 1, { hex: h, rot: (i - 1) * 0.2 }); ctx.restore(); });
      [{}, { glow: 1 }, { squash: 0.6 }, { hex: 'yellow' }, { hex: 'red', glow: 0.6 }].forEach((o, i) => { ctx.save(); ctx.translate(680 + i * 80, y + 34); A.drawDrop(ctx, 50, o); ctx.restore(); });
      y += 80;
      head(ctx, 'Water ribbons (each colour, water) + pond filling 0 / .3 / .6 / 1 (heart, star)', 16, y); y += 26;
      [null].concat(COLORS).forEach((col, i) => {
        const pts = []; for (let k = 0; k <= 60; k++) pts.push([30 + i * 70 + k * 0.9, y + 20 + Math.sin(k / 9) * 12 + k * 0.4]);
        A.drawWater(ctx, pts, 20, { hex: col, time: T0 });
      });
      y += 70;
      [['heart', 0], ['heart', 0.3], ['star', 0.6], ['triangle', 1]].forEach(([sh, f], i) => {
        const U = T.SHAPE_UNIT(sh).map(q => [100 + i * 180 + q[0] * 140, y + 70 + q[1] * 140]);
        A.drawPond(ctx, U, f, { time: T0 }); A.drawWater(ctx, U, 20, { time: T0 });
        label(ctx, sh + ' ' + f, 100 + i * 180, y + 150);
      });
      return { w: W, h: Math.ceil(y + 180) };
    },
    animals() {
      const W = 1100, H = 470, ctx = mk(W + 100, H + 200);
      sand(ctx, 0, 0, W + 100, H + 200);
      head(ctx, 'Animals at 1× (90 px), normal / happy, on the sandy bed', 16, 12);
      A.ANIMALS.forEach((a, i) => {
        const x = 70 + i * 128;
        ctx.save(); ctx.translate(x, 140); A.drawAnimal(ctx, a, 90, { time: T0 }); ctx.restore();
        ctx.save(); ctx.translate(x, 270); A.drawAnimal(ctx, a, 90, { happy: true, time: T0 }); ctx.restore();
        ctx.save(); ctx.translate(x, 400); A.drawAnimal(ctx, a, 60, { hop: 14, look: -1, time: T0 }); ctx.restore();
        label(ctx, a, x, 410);
      });
      label(ctx, 'row 3: 60 px, hop 14, look −1', 980, 440);
      head(ctx, 'iPhone bed (s 0.6): animals 54 px + buds 36 px (closed / open + face) + planted flowers 46 px', 16, 470);
      A.ANIMALS.forEach((a, i) => { ctx.save(); ctx.translate(50 + i * 80, 560); A.drawAnimal(ctx, a, 54, { time: T0 }); ctx.restore(); });
      COLORS.forEach((col, i) => {
        ctx.save(); ctx.translate(700 + i * 56, 560); A.drawBud(ctx, col, 36, 0); ctx.restore();
        ctx.save(); ctx.translate(700 + i * 56, 640); A.drawBud(ctx, col, 36, 1, { face: true }); ctx.restore();
        ctx.save(); ctx.translate(50 + i * 60, 650); A.drawFlower(ctx, col, 46, { open: 1 }); ctx.restore();
      });
      return { w: W + 100, h: H + 200 };
    },
    animals3x() {
      const W = 4 * 330 + 40, H = 4 * 330 + 40, ctx = mk(W, H);
      sand(ctx, 0, 0, W, H);
      A.ANIMALS.forEach((a, i) => {
        const col = i % 4, row = Math.floor(i / 4);
        ctx.save(); ctx.translate(20 + 165 + col * 330, 20 + 300 + row * 2 * 330); A.drawAnimal(ctx, a, 270, { time: T0 }); ctx.restore();
        ctx.save(); ctx.translate(20 + 165 + col * 330, 20 + 300 + (row * 2 + 1) * 330); A.drawAnimal(ctx, a, 270, { happy: true, time: T0 }); ctx.restore();
      });
      return { w: W, h: H };
    },
    icons() {
      const W = 1140, H = 560, ctx = mk(W, H);
      head(ctx, 'Planter (day / night) with planted flowers', 16, 12);
      [false, true].forEach((night, k) => {
        const b = { x: 30 + k * 560, y: 60, w: 500, h: 110, size: 56, slots: [] };
        for (let i = 0; i < 8; i++) b.slots.push({ x: b.x + 34 + i * 62, y: b.y + 52 });
        if (night) { ctx.fillStyle = '#2B3660'; ctx.fillRect(b.x - 20, b.y - 30, b.w + 40, b.h + 70); }
        A.drawPlanter(ctx, b, { night });
        b.slots.forEach((q, i) => { if (i < 7) { ctx.save(); ctx.translate(q.x, q.y); A.drawFlower(ctx, COLORS[i], 56, { open: 1, sway: (i % 3 - 1) * 0.08 }); ctx.restore(); } });
      });
      head(ctx, 'Talk icons (110 px boxes)', 16, 230);
      const things = [{ kind: 'color', color: 'yellow' }, { kind: 'color', color: 'purple' }, { kind: 'shape', shape: 'star', color: 'orange' }, { kind: 'shape', shape: 'heart' },
        { kind: 'size', size: 'big', shape: 'circle' }, { kind: 'size', size: 'small', shape: 'circle' }, { kind: 'number', n: 7 }, { kind: 'number', n: 12 }, { kind: 'letter', text: 'B' }];
      const things2 = [{ kind: 'letter', text: 'g' }, { kind: 'animal', animal: 'snail' }, { kind: 'flowers', n: 3 }, { kind: 'flowers', n: 7 }, { kind: 'sum', a: 2, b: 3 }, { kind: 'sum', a: 8, b: 7 }, { kind: 'word', word: 'cat' }, { kind: 'size', size: 'big', animal: 'rabbit' }, { kind: 'dots', n: 4 }];
      [things, things2].forEach((list, r) => list.forEach((t, i) => {
        const x = 70 + i * 120, y = 310 + r * 140;
        ctx.fillStyle = '#FFFDF6'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - 58, y - 58, 116, 116, 18) : ctx.rect(x - 58, y - 58, 116, 116); ctx.fill();
        ctx.save(); ctx.translate(x, y); A.drawIcon(ctx, t, 110); ctx.restore();
        label(ctx, t.kind + (t.n != null ? ' ' + t.n : ''), x, y + 58);
      }));
      [0, 0.5, 1].forEach((p, i) => { ctx.save(); ctx.translate(1100, 260 + i * 100); A.drawGhostHand(ctx, 70, p); ctx.restore(); });
      return { w: W, h: H };
    }
  };
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  try {
    const only = process.argv[2];
    const jobs = [['garden_beds.png', 1, 'beds'], ['garden_guides.png', 1, 'guides'], ['garden_flowers.png', 1, 'flowers'],
      ['garden_animals.png', 1, 'animals'], ['garden_animals_3x.png', 1, 'animals3x'], ['garden_icons.png', 1, 'icons']];
    for (const [n, d, f] of jobs) if (!only || only === f) await sheet(browser, n, d, f);
  } finally { await browser.close(); }
})();
