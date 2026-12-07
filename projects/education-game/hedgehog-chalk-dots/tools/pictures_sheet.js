#!/usr/bin/env node
// Tobi's Chalk Dots — contact sheets for the picture outlines and the chalk art (character artist B, DESIGN §4.2).
// Run from the game folder root:   node tools/pictures_sheet.js
//   docs/art/outlines_parts.png  every 'parts' template on the chalkboard: the dots for N = 3, 4, 5, 8 (simplify) joined by
//                                chalk lines over a faint picture, next to the full-colour picture with the chalk rim.
//   docs/art/chalk_dots.png      every dot label kind × state at 1× and 3×, drawBoard day / night / mid-wipe, the chalk
//                                stick, chalk lines (growing, done, live), drawReveal at u = 0.3 / 0.7, dust puffs.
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
  await page.setContent('<!doctype html><html><body style="margin:0"></body></html>');
  for (const f of ['pictures.js', 'paint_art.js', 'chalk_art.js']) await page.addScriptTag({ path: path.join(JS, f) });

  const sheets = await page.evaluate(() => {
    const P = TC.Pictures, A = TC.PaintArt, C = TC.ChalkArt;
    const COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
    function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
    function street(ctx, w, h, night) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      if (night) { g.addColorStop(0, '#1F2A52'); g.addColorStop(1, '#46527E'); } else { g.addColorStop(0, '#BFE3F2'); g.addColorStop(1, '#FFF0D6'); }
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    function label(ctx, txt, x, y, col, size) {
      ctx.font = '700 ' + (size || 20) + 'px ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif'; ctx.fillStyle = col || '#33405E';
      ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(txt, x, y);
    }
    function fullSt(pic) { const st = {}; pic.parts.forEach(p => { st[p.id] = { color: p.def, t: 1 }; }); return st; }
    function rotateStart(pts) {   // content.js rule: dot 0 = the top-most-left vertex
      let k = 0; pts.forEach((p, i) => { if (p[1] + p[0] * 0.25 < pts[k][1] + pts[k][0] * 0.25) k = i; });
      return pts.slice(k).concat(pts.slice(0, k));
    }

    // ------------------------------------------------------------ outlines_parts
    const out = {};
    {
      const ids = P.list('parts'), NS = [3, 4, 5, 8], s = 0.5, bw = 600 * s, bh = 400 * s, F = 14, cw = bw + 2 * F + 26, ch = bh + 2 * F + 70;
      const c = canvas(cw * 5 + 20, ch * ids.length + 20), ctx = c.getContext('2d');
      street(ctx, c.width, c.height, false);
      ids.forEach((id, r) => {
        const pic = P.build(id), st = fullSt(pic);
        [...NS, 0].forEach((n, k) => {
          const x = 20 + k * cw + F, y = 20 + r * ch + 26 + F, box = { x, y, w: bw, h: bh, frame: F };
          C.drawBoard(ctx, box, { groundY: y + bh + F + 30, time: 0 });
          ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
          if (n) {
            A.drawPicture(ctx, pic, st, { time: 0, alpha: 0.14, under: false });
            const pts = rotateStart(P.simplify(pic.outline, n));
            const nl = k === 0 ? 0 : k === 1 ? 2 : n;   // N=3: start state · N=4: two lines drawn · N=5, 8: closed
            for (let i = 0; i < nl; i++) { const a = pts[i], b = pts[(i + 1) % n]; C.drawChalkLine(ctx, a[0], a[1], b[0], b[1], 1, { seed: i + 1 }); }
            pts.forEach((p, i) => {
              let state = 'done', lab = null;
              if (k === 0) { state = i === 0 ? 'pen' : 'active'; lab = { kind: 'number', value: i + 1, pips: true }; }
              else if (k === 1) { state = i === 2 ? 'pen' : i < 2 ? 'done' : 'active'; lab = { kind: 'number', value: i + 1 }; }
              C.drawDot(ctx, p[0], p[1], lab, state, { mode: 'seq', time: 0.2 });
            });
          } else {
            A.drawPicture(ctx, pic, st, { time: 0, chalkRim: true, under: false });
          }
          ctx.restore();
          label(ctx, n ? id + ' · N=' + n : id + ' (' + pic.name + ', ' + pic.outline.length + ' pts)', x - F, y - F - 24, '#33405E', 17);
        });
      });
      out.outlines_parts = c.toDataURL('image/png');
    }

    // ------------------------------------------------------------ chalk_dots
    {
      const c = canvas(2400, 2560), ctx = c.getContext('2d');
      street(ctx, c.width, c.height, false);
      const LABELS = [
        ['plain', null], ['color red', { kind: 'color', value: 'red' }], ['color blue', { kind: 'color', value: 'blue' }],
        ['color yellow', { kind: 'color', value: 'yellow' }], ['color green', { kind: 'color', value: 'green' }],
        ['color purple', { kind: 'color', value: 'purple' }], ['shape star', { kind: 'shape', value: 'star' }],
        ['shape heart RED', { kind: 'shape', value: 'heart', color: 'red' }], ['BIG triangle', { kind: 'shape', value: 'triangle', size: 'big' }],
        ['small triangle', { kind: 'shape', value: 'triangle', size: 'small' }], ['number 3 pips', { kind: 'number', value: 3, pips: true }],
        ['number 12', { kind: 'number', value: 12 }], ['letter B', { kind: 'letter', value: 'B' }], ['letter q', { kind: 'letter', value: 'q' }],
        ['animal cat', { kind: 'animal', value: 'cat' }], ['animal duck', { kind: 'animal', value: 'duck' }], ['sum 3+4', { kind: 'sum', a: 3, b: 4, op: '+' }]];
      const STATES = [['future (pick)', 'future', {}], ['future (seq)', 'future', { mode: 'seq' }], ['active', 'active', {}], ['decoy', 'decoy', {}],
        ['active glow', 'active', { glow: 1, time: 0 }], ['pop 0.5', 'active', { pop: 0.5 }], ['jig +0.15', 'active', { jig: 0.15 }],
        ['alpha 0.5', 'active', { alpha: 0.5 }], ['done', 'done', {}], ['pen', 'pen', { time: 0.3 }]];
      // the 1× grid on a board
      const gx = 30, gy = 60, cell = 92, box = { x: gx + 170, y: gy + 40, w: cell * STATES.length, h: cell * LABELS.length, frame: 24 };
      label(ctx, 'drawDot — every label kind × state at 1× (DOT_R 34 picture px)', 20, 14);
      C.drawBoard(ctx, box, { groundY: box.y + box.h + 60, time: 0 });
      STATES.forEach((s, j) => label(ctx, s[0], box.x + j * cell + 6, gy - 4 + (j % 2) * 18, '#33405E', 14));
      LABELS.forEach((l, i) => {
        label(ctx, l[0], gx, box.y + i * cell + cell / 2 - 8, '#33405E', 15);
        STATES.forEach((s, j) => C.drawDot(ctx, box.x + j * cell + cell / 2, box.y + i * cell + cell / 2, l[1], s[1], Object.assign({ time: 0.2 }, s[2])));
      });
      // the 3× sample (as on a Retina iPhone: canvas.s ≈ 1 × dpr 3)
      const bx = 1200, by = 100;
      label(ctx, '3× (Retina) — active dots', bx, 60);
      const big = { x: bx + 20, y: by + 20, w: 1140, h: 760, frame: 30 };
      C.drawBoard(ctx, big, { groundY: big.y + big.h + 50, time: 0 });
      ctx.save(); ctx.translate(big.x + 20, big.y + 10); ctx.scale(3, 3);
      const L3 = [LABELS[1][1], LABELS[2][1], LABELS[3][1], LABELS[6][1], LABELS[7][1], LABELS[10][1], LABELS[12][1], LABELS[14][1], LABELS[15][1], LABELS[11][1], LABELS[0][1], null];
      L3.forEach((l, i) => C.drawDot(ctx, 48 + (i % 4) * 92, 46 + Math.floor(i / 4) * 80, l, i === 10 ? 'done' : i === 11 ? 'pen' : 'active', { time: 0.2, glow: i === 3 ? 1 : 0 }));
      ctx.restore();
      // boards: day / night / mid-wipe, with a picture on them
      const pic = P.build('bus'), st = fullSt(pic);
      const B = [['drawBoard day + lines', 0, 0], ['night (string lights)', 1, 0], ['wipe u = 0.45 (+ drawWipe on top)', 0, 0.45]];
      B.forEach((b, i) => {
        const x = 60 + i * 790, y = 1960, bb = { x, y, w: 600, h: 400 * 0.7 * 600 / 600 * 1, frame: 26 };
        bb.h = 400;
        street(ctx, 0, 0, false);
        if (b[1]) { ctx.fillStyle = '#1F2A52'; ctx.fillRect(x - 60, y - 80, 760, 640); }
        label(ctx, b[0], x, y - 70, b[1] ? '#FFFFFF' : '#33405E');
        C.drawBoard(ctx, bb, { groundY: y + 400 + 120, night: b[1], wipe: b[2], time: 0.5 });
        ctx.save(); ctx.translate(x, y);
        if (b[2]) { ctx.save(); ctx.beginPath(); ctx.rect(C.wipeEdge(bb, b[2]) - x, 0, 700, 400); ctx.clip(); }
        const pts = P.simplify(pic.outline, 6);
        pts.forEach((p, k) => { const q = pts[(k + 1) % 6]; if (k < 4) C.drawChalkLine(ctx, p[0], p[1], q[0], q[1], k === 3 ? 0.5 : 1, { seed: k + 3 }); });
        pts.forEach((p, k) => C.drawDot(ctx, p[0], p[1], k === 4 ? { kind: 'color', value: COLORS[k] } : null, k < 4 ? 'done' : k === 4 ? 'active' : 'future', { time: 0 }));
        if (b[2]) ctx.restore();
        ctx.restore();
        if (b[2]) C.drawWipe(ctx, bb, b[2]);
      });
      // chalk sticks, lines, live line, dust
      const ly = 1000, lx = 1200;
      label(ctx, 'drawChalk (angle 0, −0.5, +0.6, press 1) · chalk lines t = 0.3 / 0.7 / 1 · live line · dust', lx, ly - 40);
      const lb = { x: lx + 20, y: ly, w: 1140, h: 380, frame: 24 };
      C.drawBoard(ctx, lb, { groundY: lb.y + lb.h + 40 });
      [[0, {}], [-0.5, {}], [0.6, {}], [0, { press: 1 }]].forEach((q, i) => C.drawChalk(ctx, lx + 70 + i * 110, ly + 120, q[0], q[1]));
      [0.3, 0.7, 1].forEach((t, i) => C.drawChalkLine(ctx, lx + 520, ly + 60 + i * 60, lx + 900, ly + 40 + i * 70, t, { seed: i + 11 }));
      C.drawChalkLine(ctx, lx + 950, ly + 50, lx + 1100, ly + 300, 1, { seed: 5 });
      C.drawDot(ctx, lx + 90, ly + 290, null, 'pen', { time: 0.1 });
      C.drawLiveLine(ctx, lx + 90, ly + 290, lx + 480, ly + 240, {});
      C.drawChalk(ctx, lx + 480, ly + 240, -0.3, { press: 0.6 });
      [14, 24, 36].forEach((r, i) => C.drawDust(ctx, lx + 600 + i * 110, ly + 300, r, 1));
      // reveal
      const ry = 1440;
      [0.3, 0.7].forEach((u, i) => {
        const x = lx + 20 + i * 580, rb = { x, y: ry + 30, w: 540, h: 360, frame: 20 };
        label(ctx, 'drawReveal u = ' + u, x, ry - 4);
        C.drawBoard(ctx, rb, { groundY: rb.y + rb.h + 30 });
        ctx.save(); ctx.translate(x, rb.y); ctx.scale(0.9, 0.9);
        const pts = P.simplify(P.build('balloon').outline, 8);
        pts.forEach((p, k) => { const q = pts[(k + 1) % 8]; C.drawChalkLine(ctx, p[0], p[1], q[0], q[1], 1, { seed: k + 1, alpha: 1 - 0.75 * u }); });
        const bp = P.build('balloon');
        C.drawReveal(ctx, bp, fullSt(bp), u, { time: 0.4 });
        ctx.restore();
      });
      out.chalk_dots = c.toDataURL('image/png');
    }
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
