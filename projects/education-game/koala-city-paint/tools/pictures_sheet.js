#!/usr/bin/env node
// Kiki Paints the City — contact sheets for the line drawings and the paint props (character artist B).
// Run from the game folder root:   node tools/pictures_sheet.js        → docs/art/pictures_{parts,shapes,count,scene,labels}.png,
//                                                                         docs/art/pictures_props.png
// Each template: unpainted with paint dots (+ red crosses = safe points, dashed rings = the 28-px dot disc) / half painted
// (answer colours, one part mid-fill, one glowing, dots on the rest) / fully painted (def fills), on the wooden easel board
// at in-game size (picture 600 × 400 at scale 1 ≈ the canvas on an iPad). Run: node tools/pictures_sheet.js
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const JS = path.join(ROOT, 'game', 'js');
const OUT = path.join(ROOT, 'docs', 'art');

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent('<!doctype html><html><body style="margin:0;background:#D9D2C5"></body></html>');
  await page.addScriptTag({ path: path.join(JS, 'pictures.js') });
  await page.addScriptTag({ path: path.join(JS, 'paint_art.js') });

  const sheets = await page.evaluate(() => {
    const P = KC.Pictures, A = KC.PaintArt, COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
    const CW = 680, CH = 560, HEAD = 34;
    function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
    function bg(ctx, w, h) {
      const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#79C3EC'); g.addColorStop(1, '#D8F0FA');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    function label(ctx, txt, x, y) {
      ctx.font = '700 22px ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif'; ctx.fillStyle = '#33405E';
      ctx.textBaseline = 'top'; ctx.fillText(txt, x, y);
    }
    function states(pic, mode) {
      const st = {};
      const targets = pic.parts.filter(p => p.role !== 'part' || pic.kind === 'parts');
      const dotCols = ['red', 'blue', 'yellow', 'purple'];
      pic.parts.forEach((p, i) => {
        if (mode === 'none' && pic.kind === 'parts') st[p.id] = { dot: dotCols[i % 4], dotPop: 1 };
        if (mode === 'full') st[p.id] = { color: p.def, t: 1 };
        else if (mode === 'half') {
          const k = targets.indexOf(p);
          if (k >= 0 && k < Math.ceil(targets.length / 2)) st[p.id] = { color: COLORS[(k + pic.id.length) % 7], t: k === 0 ? 0.55 : 1, ox: p.cx, oy: p.cy, sparkle: k === 1 ? 1 : 0 };
          else if (k === Math.ceil(targets.length / 2)) st[p.id] = { glow: 1, dot: pic.kind === 'parts' ? 'green' : null };
          else if (pic.kind === 'parts') st[p.id] = { dot: 'orange', dotPop: 1 };
          if (k === 0 && pic.kind === 'parts') st[p.id].dot = 'pink';
        }
      });
      return st;
    }
    function cell(ctx, pic, mode, x, y, title) {
      label(ctx, title, x + 12, y + 4);
      const box = { x: x + 40, y: y + HEAD + 18, w: 600, h: 400 };
      A.drawCanvasFrame(ctx, box, { glow: 0, night: mode === 'full' && title.indexOf('night') >= 0 ? 1 : 0, groundY: box.y + 400 + 80 });
      ctx.save(); ctx.translate(box.x, box.y); A.drawPicture(ctx, pic, states(pic, mode), { time: 1.3 });
      // safe tap points (small crosses) on the unpainted cell — what the tests tap
      if (mode === 'none' && pic.kind !== 'parts') pic.parts.forEach(p => {
        ctx.strokeStyle = 'rgba(232,74,74,0.9)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(p.cx - 7, p.cy); ctx.lineTo(p.cx + 7, p.cy); ctx.moveTo(p.cx, p.cy - 7); ctx.lineTo(p.cx, p.cy + 7); ctx.stroke();
        ctx.setLineDash([5, 5]); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.cx, p.cy, 28, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      });
      ctx.restore();
    }
    function sheet(rows) {   // rows: [[title, pic, mode]…] × 3
      const c = canvas(CW * 3, (CH + HEAD) * rows.length), ctx = c.getContext('2d');
      bg(ctx, c.width, c.height);
      rows.forEach((r, i) => r.forEach((q, j) => cell(ctx, q[1], q[2], j * CW, i * (CH + HEAD), q[0])));
      return c.toDataURL('image/png');
    }
    const out = {};
    const M = ['none', 'half', 'full'], ML = ['unpainted', 'half painted', 'painted (def)'];
    out.pictures_parts = sheet(P.list('parts').map((id, i) => M.map((m, j) => [id + ' (' + P.build(id).alive + ') — ' + ML[j] + (j === 2 && i % 3 === 0 ? ' night' : ''), P.build(id), m])));
    out.pictures_shapes = sheet(P.list('shapes').map((id, i) => {
      const n = P.TEMPLATES[id].maxSlots, sh = k => Array.from({ length: k }, (_, j) => KC.SHAPES[(j + i * 3) % 8]);
      return [[id + ' ×' + n + ' unpainted', P.build(id, { shapes: sh(n) }), 'none'], [id + ' ×3 half', P.build(id, { shapes: sh(3).reverse() }), 'half'],
        [id + ' ×2 painted', P.build(id, { shapes: sh(2) }), 'full']];
    }).concat([KC.SHAPES.slice(0, 4), KC.SHAPES.slice(4, 8)].map((s, i) => [['bus_windows ' + s.join(','), P.build('bus_windows', { shapes: s }), 'full'],
      ['apartment ' + s.join(',') + ',+1', P.build('apartment', { shapes: s.concat([KC.SHAPES[i + 2]]) }), 'half'], ['shop_signs ' + s.join(',') + ' (night)', P.build('shop_signs', { shapes: s }), 'full']])));
    out.pictures_count = sheet(P.list('count').map(id => [[id + ' n=4', P.build(id, { n: 4, seed: 3 }), 'none'],
      [id + ' n=8', P.build(id, { n: 8, seed: 5 }), 'half'], [id + ' n=12', P.build(id, { n: 12, seed: 9 }), 'full']]));
    const AN = KC.CITY_ANIMALS;
    out.pictures_scene = sheet(P.list('scene').map((id, i) => [[id + ' ×4', P.build(id, { animals: AN.slice((i * 4) % 8, (i * 4) % 8 + 4) }), 'none'],
      [id + ' ×3', P.build(id, { animals: [AN[(i + 5) % 8], AN[(i + 6) % 8], AN[(i + 7) % 8]] }), 'half'],
      [id + ' big/small', P.build(id, { animals: [AN[i + 1], AN[i + 1]], sizes: i % 2 ? ['small', 'big'] : ['big', 'small'] }), 'full']])
      .concat([[['park_bench animals 1-4 painted', P.build('park_bench', { animals: AN.slice(0, 4) }), 'full'], ['park_pond animals 5-8 painted', P.build('park_pond', { animals: AN.slice(4, 8) }), 'full'],
        ['garden_fence bird ×3 + cat (fly)', P.build('garden_fence', { animals: ['bird', 'cat', 'bird', 'bird'] }), 'half']]]));
    out.pictures_labels = sheet(P.list('labels').map(id => [[id + ' ×3', P.build(id, { labels: ['A', 'B', 'C'] }), 'none'],
      [id + ' ×4', P.build(id, { labels: ['7', '12', '3', '9'], kind: 'number' }), 'half'], [id + ' ×5', P.build(id, { labels: ['m', 'b', 'D', 'q', 'S'] }), 'full']]));

    // paint cans, brush, blobs, dots, splash, icons, ghost hand, easel by night
    const c = canvas(1500, 1500), ctx = c.getContext('2d');
    bg(ctx, c.width, c.height);
    ctx.fillStyle = '#D9D2C5'; ctx.fillRect(0, 140, c.width, 120); ctx.fillRect(0, 400, c.width, 120);
    label(ctx, 'paint cans r=58 (all colours)', 16, 10);
    COLORS.forEach((col, i) => { ctx.save(); ctx.translate(110 + i * 190, 160); A.drawPaintShell(ctx, col, 58, { time: 0.3 }); ctx.restore(); });
    label(ctx, 'states: normal · lift · wob · glow · selected · dim · lift+selected', 16, 270);
    [{}, { lift: 1 }, { wob: 6 }, { glow: 1 }, { selected: true }, { dim: true }, { lift: 1, selected: true }].forEach((o, i) => {
      ctx.save(); ctx.translate(110 + i * 190, 420); o.time = 0.3; A.drawPaintShell(ctx, 'blue', 58, o); ctx.restore();
    });
    label(ctx, 'brush (size 180): clean · each colour · drip · angled', 16, 540);
    [null].concat(COLORS).forEach((col, i) => { ctx.save(); ctx.translate(70 + i * 120, 770); A.drawBrush(ctx, col, 180, 0, {}); ctx.restore(); });
    ctx.save(); ctx.translate(1060, 770); A.drawBrush(ctx, 'red', 180, 0, { drip: 1 }); ctx.restore();
    ctx.save(); ctx.translate(1200, 770); A.drawBrush(ctx, 'green', 180, -0.6, { drip: 0.5 }); ctx.restore();
    ctx.save(); ctx.translate(1380, 770); A.drawBrush(ctx, 'purple', 180, 0.7, {}); ctx.restore();
    label(ctx, 'blobs r=22 stretch 1 / 1.5 / 2 / 2.6 at angles · dots (r 24, pop 0.3/0.7/1, jig) · splash', 16, 800);
    [[1, 0], [1.5, -0.6], [2, 0.4], [2.6, 1.2]].forEach((q, i) => { ctx.save(); ctx.translate(70 + i * 110, 880); A.drawBlob(ctx, COLORS[i], 22, q[0], q[1]); ctx.restore(); });
    COLORS.forEach((col, i) => { ctx.save(); ctx.translate(520 + i * 70, 880); A.drawDot(ctx, col, 24, { seed: i / 7 }); ctx.restore(); });
    [0.3, 0.7, 1].forEach((pp, i) => { ctx.save(); ctx.translate(1040 + i * 70, 880); const st = {}; ctx.restore(); ctx.save(); ctx.translate(1040 + i * 70, 880); A.drawDot(ctx, 'red', 24 * pp, { seed: 0.5 }); ctx.restore(); });
    ctx.save(); ctx.translate(1260, 880); A.drawDot(ctx, 'blue', 24, { seed: 0.2, jig: 1, time: 0.05 }); ctx.restore();
    [0.1, 0.3, 0.6].forEach((t, i) => { ctx.save(); ctx.translate(1340 + i * 60, 880); A.drawSplash(ctx, COLORS[i], 26, t); ctx.restore(); });
    label(ctx, 'ghost hand · icons', 16, 940);
    ctx.save(); ctx.translate(70, 990); A.drawGhostHand(ctx, 110, 0.5); ctx.restore();
    const icons = [{ kind: 'blob', color: 'orange' }, { kind: 'dot', color: 'green' }, { kind: 'shape', shape: 'heart', color: 'pink' }, { kind: 'shape', shape: 'star' },
      { kind: 'number', n: 7 }, { kind: 'letter', text: 'B' }, { kind: 'dots', n: 5 }, { kind: 'size', size: 'big', animal: 'cat', color: 'orange' },
      { kind: 'size', size: 'small', animal: 'cat', color: 'orange' }];
    icons.forEach((t, i) => { ctx.save(); ctx.translate(240 + i * 110, 1040); A.drawIcon(ctx, t, 100); ctx.restore(); });
    AN.forEach((a, i) => { ctx.save(); ctx.translate(90 + i * 180, 1190); A.drawIcon(ctx, { kind: 'animal', animal: a, color: i % 2 ? null : COLORS[i % 7] }, 160); ctx.restore(); });
    label(ctx, 'easel by night (clip-lamp lit) · by day', 16, 1280);
    ctx.fillStyle = '#1F2A52'; ctx.fillRect(0, 1310, 750, 190);
    ctx.save(); A.drawCanvasFrame(ctx, { x: 200, y: 1340, w: 300, h: 110 }, { night: 1, groundY: 1490 }); ctx.restore();
    ctx.save(); A.drawCanvasFrame(ctx, { x: 950, y: 1340, w: 300, h: 110 }, { night: 0, glow: 1, groundY: 1490 }); ctx.restore();
    out.pictures_props = c.toDataURL('image/png');
    return out;
  });
  for (const [name, url] of Object.entries(sheets)) {
    const f = path.join(OUT, name + '.png');
    fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64'));
    console.log('wrote', path.relative(ROOT, f));
  }
  await browser.close();
}
main().catch(e => { console.error(e); process.exit(1); });
