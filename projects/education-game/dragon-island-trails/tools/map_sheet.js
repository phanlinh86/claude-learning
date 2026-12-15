#!/usr/bin/env node
// Bon's Treasure Trails — contact sheets for DT.MapArt (character artist B).
// Run from the game folder root:   node tools/map_sheet.js [beds|guides|items|animals|animals3x|icons]
//   → docs/art/map_beds.png        the treasure map in 4 weathers (sunny / breezy / rain / rainbow) on beach sand, each
//                                  with a yellow / red / neutral route (untouched + half traced with a sparkle trail,
//                                  twinkles, a flag / an animal goal)
//   → docs/art/map_guides.png      guides untouched / half / done for a wave, a triangle (island filling), the numeral 3
//                                  (coins), the numeral 4 (2 strokes), the letter A (3 strokes), a road → animal, s 0.6
//   → docs/art/map_items.png       flags in every colour at open 0 / .5 / 1 (+ 1.15), coins (spin / shine / gem), twinkles,
//                                  sparkle trails, shape islands at fill 0 / .3 / .6 / .95 / 1, sparks, comets
//   → docs/art/map_animals.png     all 8 animals normal + happy at 1× (90 px), hop / look, iPhone size (54 px)
//   → docs/art/map_animals_3x.png  all 8 animals normal + happy at 3× (270 px)
//   → docs/art/map_icons.png       the lantern rope (unlit, 5 lit; breezy), single lanterns lit 0 / .5 / 1, Talk icons,
//                                  ghost hand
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
  page.on('console', (m) => { if (m.type() === 'error') console.error('console:', m.text()); });
  await page.setContent('<!doctype html><html><body style="margin:0;background:#F3DDB0"></body></html>');
  for (const f of ['rng.js', 'i18n.js', 'trace.js', 'map_art.js']) {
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
  const A = DT.MapArt, T = DT.Trace, COLORS = A.COLORS, T0 = 0.37;
  const BEACH = '#F3DDB0';
  function mk(w, h, bg) {
    const dpr = window.devicePixelRatio || 1, c = document.createElement('canvas');
    c.width = w * dpr; c.height = h * dpr; c.style.width = w + 'px'; c.style.height = h + 'px'; c.style.display = 'block';
    document.body.innerHTML = ''; document.body.appendChild(c);
    const ctx = c.getContext('2d'); ctx.scale(dpr, dpr);
    ctx.fillStyle = bg || BEACH; ctx.fillRect(0, 0, w, h);
    return ctx;
  }
  function label(ctx, t, x, y, col) { ctx.font = '600 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = col || 'rgba(60,40,20,0.9)'; ctx.fillText(t, x, y); }
  function head(ctx, t, x, y, col) { ctx.font = '800 17px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = col || '#3A2814'; ctx.fillText(t, x, y); }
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
  function bed(ctx, x, y, s, mood, draw, extra) {
    const box = { x, y, w: 600 * s, h: 400 * s };
    A.drawBed(ctx, box, Object.assign({ mood, time: T0 }, extra || {}));
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s); draw(ctx); ctx.restore();
  }
  const SKY = { sunny: '#7EC8F0', breezy: '#9CD3EE', rain: '#8FA6B8', rainbow: '#8ACFEF' };

  window.SHEETS = {
    beds() {
      const s = 0.75, bw = 600 * s, bh = 400 * s, gap = 50, W = bw * 2 + gap * 3, H = (bh + gap + 34) * 2 + gap;
      const ctx = mk(W, H);
      A.MOODS.forEach((m, i) => {
        const cx = gap + (i % 2) * (bw + gap), cy = gap + 34 + Math.floor(i / 2) * (bh + gap + 34);
        ctx.fillStyle = SKY[m]; ctx.fillRect(cx - gap / 2, cy - gap / 2 - 34, bw + gap, 22);
        head(ctx, m, cx, cy - 52);
        bed(ctx, cx, cy, s, m, (c) => {
          const rows = [['yellow', 'wave', 85], ['red', 'zigzag', 200], [null, 'arc', 315]];
          rows.forEach(([col, id, ry], k) => {
            const p = T.path({ kind: 'stroke', id, cx: 260, cy: ry, w: 400, h: 70 });
            drawPath(c, p, k === 1 ? 0.5 : 0, col);
            if (k === 1) { [[150, 232], [222, 170], [110, 180]].forEach(([sx, sy], j) => { c.save(); c.translate(sx, sy); A.drawSprout(c, 30, 1, { hex: j === 2 ? 'red' : null, rot: j * 0.3 }); c.restore(); }); }
            c.save(); c.translate(535, ry + 40);
            if (col) A.drawBud(c, col, 70, k === 0 ? 1 : 0, { time: T0 }); else A.drawAnimal(c, 'octopus', 80, { time: T0 });
            c.restore();
          });
        }, m === 'breezy' ? { wind: 1, time: 1.1 } : null);
      });
      return { w: W, h: H };
    },
    guides() {
      const s = 0.6, bw = 600 * s, bh = 400 * s, gap = 40, W = (bw + gap) * 3 + gap, specs = [
        ['wave (yellow route)', { kind: 'stroke', id: 'wave', cx: 300, cy: 200, w: 440, h: 140 }, 'yellow'],
        ['triangle → island', { kind: 'shape', shape: 'triangle', cx: 300, cy: 200, size: 280 }, null],
        ['numeral 3 → coins', { kind: 'glyph', text: '3', cx: 300, cy: 200, h: 280 }, null],
        ['numeral 4 (2 strokes)', { kind: 'glyph', text: '4', cx: 300, cy: 200, h: 280 }, null],
        ['letter A (3 strokes)', { kind: 'glyph', text: 'A', cx: 300, cy: 200, h: 280 }, 'blue'],
        ['road → animal', { kind: 'road', from: { x: 60, y: 220 }, to: { x: 470, y: 200 }, bumps: 2 }, null]
      ];
      const H = specs.length * (bh + gap + 30) + gap, ctx = mk(W, H);
      specs.forEach(([name, spec, col], r) => {
        const p = T.path(spec);
        [0, 0.5, 1].forEach((frac, k) => {
          const x = gap + k * (bw + gap), y = gap + 30 + r * (bh + gap + 30);
          head(ctx, name + ' — ' + ['untouched', 'half', 'done'][k], x, y - 38);
          bed(ctx, x, y, s, 'sunny', (c) => {
            if (spec.kind === 'shape' && frac > 0) A.drawPond(c, p.strokes[0].pts, frac >= 1 ? 1 : 0.4, { time: T0 });
            drawPath(c, p, frac, col);
            if (spec.kind === 'glyph' && spec.text === '3' && frac >= 1) [[250, 110], [330, 200], [260, 300]].forEach(([cx, cy], i) => { c.save(); c.translate(cx, cy + 16); A.drawFlower(c, null, 45, { open: 1, stem: 0.3 }); c.restore(); });
            if (spec.kind === 'road') { c.save(); c.translate(530, 250); A.drawAnimal(c, 'turtle', 90, { happy: frac >= 1, time: T0 }); c.restore(); }
          });
        });
      });
      return { w: W, h: H };
    },
    items() {
      const W = 1240, H = 1240, ctx = mk(W, H);
      let y = 16;
      head(ctx, 'Flags 70 px — open 0 / .25 / .5 / .75 / 1 / 1.15 (overshoot); stem 0.4; wind 1', 16, y); y += 30;
      COLORS.forEach((col, r) => {
        [0, 0.25, 0.5, 0.75, 1, 1.15].forEach((o, i) => { ctx.save(); ctx.translate(55 + i * 100, y + 82); A.drawBud(ctx, col, 70, o, { time: T0 + i * 0.2 }); ctx.restore(); });
        ctx.save(); ctx.translate(55 + 6 * 100, y + 82); A.drawBud(ctx, col, 70, 1, { stem: 0.4, time: T0 }); ctx.restore();
        ctx.save(); ctx.translate(55 + 7 * 100, y + 82); A.drawFlag(ctx, col, 70, { wind: 1, time: 1.3 }); ctx.restore();
        label(ctx, col, 55 + 8 * 100, y + 50);
        y += 92;
      });
      head(ctx, 'Coins: drawFlower 45 (count) open .3 / .7 / 1 / 1.2 · drawCoin spin 0 .15 .3 .45 · shine .4 · gem red · twinkles grow .2…1.2 + coin', 16, y); y += 26;
      [0.3, 0.7, 1, 1.2].forEach((o, i) => { ctx.save(); ctx.translate(40 + i * 60, y + 60); A.drawFlower(ctx, 'red', 45, { open: o, stem: 0.3 }); ctx.restore(); });
      [0, 0.15, 0.3, 0.45].forEach((sp, i) => { ctx.save(); ctx.translate(300 + i * 55, y + 36); A.drawCoin(ctx, 40, { spin: sp }); ctx.restore(); });
      ctx.save(); ctx.translate(530, y + 36); A.drawCoin(ctx, 44, { shine: 0.4 }); ctx.restore();
      ctx.save(); ctx.translate(590, y + 36); A.drawCoin(ctx, 44, { hex: 'red' }); ctx.restore();
      [0.2, 0.4, 0.7, 1, 1.2].forEach((g, i) => { ctx.save(); ctx.translate(660 + i * 50, y + 60); A.drawSprout(ctx, 34, g, { rot: 0.2 * i }); ctx.restore(); });
      ctx.save(); ctx.translate(920, y + 60); A.drawSprout(ctx, 34, 1, { hex: 'red' }); ctx.restore();
      y += 90;
      head(ctx, 'Sparkle trails (gold, each colour) · sparks (plain / glow / squash / red route) · comets', 16, y); y += 26;
      [null].concat(COLORS).forEach((col, i) => {
        const pts = []; for (let k = 0; k <= 60; k++) pts.push([30 + i * 70 + k * 0.9, y + 20 + Math.sin(k / 9) * 12 + k * 0.4]);
        A.drawWater(ctx, pts, 20, { hex: col, time: T0 });
      });
      [{}, { glow: 1 }, { squash: 0.6, ang: 0.5 }, { hex: 'red', glow: 0.6 }].forEach((o, i) => { ctx.save(); ctx.translate(640 + i * 80, y + 40); A.drawDrop(ctx, 44, Object.assign({ time: T0 }, o)); ctx.restore(); });
      [[null, 0], ['purple', -0.6]].forEach(([h, a], i) => { ctx.save(); ctx.translate(1010 + i * 140, y + 40); A.drawComet(ctx, h, 40, { ang: a, time: T0 }); ctx.restore(); });
      y += 100;
      head(ctx, 'Shape islands: heart 0 · heart .3 · star .6 · circle .95 · triangle 1 · square 1 (on parchment)', 16, y); y += 26;
      ctx.fillStyle = '#F4E7C6'; ctx.fillRect(0, y - 4, W, 190);
      [['heart', 0], ['heart', 0.3], ['star', 0.6], ['circle', 0.95], ['triangle', 1], ['square', 1]].forEach(([sh, f], i) => {
        const U = T.SHAPE_UNIT(sh).map(q => [100 + i * 190 + q[0] * 150, y + 85 + q[1] * 150]);
        A.drawPond(ctx, U, f, { time: T0 });
        label(ctx, sh + ' ' + f, 100 + i * 190, y + 166);
      });
      y += 200;
      return { w: W, h: Math.ceil(y) };
    },
    animals() {
      const W = 8 * 128 + 100, H = 700, ctx = mk(W, H, '#F4E7C6');
      head(ctx, 'Island animals at 1× (90 px), normal / happy, on the map', 16, 12);
      A.ANIMALS.forEach((a, i) => {
        const x = 70 + i * 128;
        ctx.save(); ctx.translate(x, 140); A.drawAnimal(ctx, a, 90, { time: T0 }); ctx.restore();
        ctx.save(); ctx.translate(x, 270); A.drawAnimal(ctx, a, 90, { happy: true, time: T0 }); ctx.restore();
        ctx.save(); ctx.translate(x, 400); A.drawAnimal(ctx, a, 60, { hop: 14, look: -1, time: T0 }); ctx.restore();
        label(ctx, a, x, 410);
      });
      label(ctx, 'row 3: 60 px, hop 14, look −1', 980, 440);
      head(ctx, 'iPhone map (s 0.6): animals 54 px + flags 42 px (furled / open) + count coins 27 px', 16, 470);
      A.ANIMALS.forEach((a, i) => { ctx.save(); ctx.translate(50 + i * 80, 560); A.drawAnimal(ctx, a, 54, { time: T0 }); ctx.restore(); });
      COLORS.forEach((col, i) => {
        ctx.save(); ctx.translate(700 + i * 56, 570); A.drawBud(ctx, col, 42, 0, { time: T0 }); ctx.restore();
        ctx.save(); ctx.translate(700 + i * 56, 670); A.drawBud(ctx, col, 42, 1, { time: T0 }); ctx.restore();
        ctx.save(); ctx.translate(50 + i * 40, 660); A.drawFlower(ctx, col, 34, { open: 1, stem: 0.3 }); ctx.restore();
      });
      return { w: W, h: H };
    },
    animals3x() {
      const W = 4 * 330 + 40, H = 4 * 330 + 40, ctx = mk(W, H, '#F4E7C6');
      A.ANIMALS.forEach((a, i) => {
        const col = i % 4, row = Math.floor(i / 4);
        ctx.save(); ctx.translate(20 + 165 + col * 330, 20 + 300 + row * 2 * 330); A.drawAnimal(ctx, a, 270, { time: T0 }); ctx.restore();
        ctx.save(); ctx.translate(20 + 165 + col * 330, 20 + 300 + (row * 2 + 1) * 330); A.drawAnimal(ctx, a, 270, { happy: true, time: T0 }); ctx.restore();
      });
      return { w: W, h: H };
    },
    icons() {
      const W = 1180, H = 640, ctx = mk(W, H, '#9CD3EE');
      head(ctx, 'Lantern rope: unlit · 5 lit (rain lamps) · breezy wind 1', 16, 12);
      [[0, 0], [1, 0], [2, 1]].forEach(([k, wind]) => {
        const b = { x: 30 + k * 380, y: 60, w: 340, h: 110, size: 50, slots: [] };
        for (let i = 0; i < 8; i++) b.slots.push({ x: b.x + 22 + i * 42, y: b.y + 100 });
        ctx.fillStyle = BEACH; ctx.fillRect(b.x - 20, b.y + 90, b.w + 40, 40);
        const lit = k === 1 ? [0, 1, 2, 3, 4] : [];
        A.drawPlanter(ctx, b, { time: T0, wind, skip: lit });
        lit.forEach((i) => { const q = b.slots[i]; ctx.save(); ctx.translate(q.x, q.y); A.drawLantern(ctx, COLORS[i], 50, { lit: 1, sway: A.lanternSway(i, T0, wind) }); ctx.restore(); });
      });
      [[null, 0], [null, 1], ['blue', 0.5], ['blue', 1], ['yellow', 1], ['pink', 1]].forEach(([h, l], i) => { ctx.save(); ctx.translate(60 + i * 80, 270); A.drawLantern(ctx, h, 70, { lit: l }); ctx.restore(); });
      head(ctx, 'Talk icons (110 px boxes)', 16, 290);
      const things = [{ kind: 'color', color: 'yellow' }, { kind: 'color', color: 'purple' }, { kind: 'shape', shape: 'star', color: 'orange' }, { kind: 'shape', shape: 'heart' },
        { kind: 'size', size: 'big', shape: 'circle' }, { kind: 'size', size: 'small', shape: 'circle' }, { kind: 'number', n: 7 }, { kind: 'number', n: 12 }, { kind: 'letter', text: 'B' }];
      const things2 = [{ kind: 'letter', text: 'g' }, { kind: 'animal', animal: 'whale' }, { kind: 'flowers', n: 3 }, { kind: 'flowers', n: 7 }, { kind: 'sum', a: 2, b: 3 }, { kind: 'sum', a: 8, b: 7 }, { kind: 'word', word: 'seal' }, { kind: 'size', size: 'big', animal: 'turtle' }, { kind: 'drop' }];
      [things, things2].forEach((list, r) => list.forEach((t, i) => {
        const x = 70 + i * 120, y = 380 + r * 140;
        ctx.fillStyle = '#FFFDF6'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - 58, y - 58, 116, 116, 18) : ctx.rect(x - 58, y - 58, 116, 116); ctx.fill();
        ctx.save(); ctx.translate(x, y); A.drawIcon(ctx, t, 110); ctx.restore();
        label(ctx, t.kind + (t.n != null ? ' ' + t.n : ''), x, y + 58);
      }));
      [0, 0.5, 1].forEach((p, i) => { ctx.save(); ctx.translate(1130, 330 + i * 100); A.drawGhostHand(ctx, 70, p); ctx.restore(); });
      return { w: W, h: H };
    }
  };
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  try {
    const only = process.argv[2];
    const jobs = [['map_beds.png', 1, 'beds'], ['map_guides.png', 1, 'guides'], ['map_items.png', 1, 'items'],
      ['map_animals.png', 1, 'animals'], ['map_animals_3x.png', 1, 'animals3x'], ['map_icons.png', 1, 'icons']];
    for (const [n, d, f] of jobs) if (!only || only === f) await sheet(browser, n, d, f);
  } finally { await browser.close(); }
})();
