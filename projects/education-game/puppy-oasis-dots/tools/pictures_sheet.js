#!/usr/bin/env node
// Coco's Star Camp — contact sheets for the picture outlines and the star-map art (character artist B, DESIGN §0 / §4.2).
// Run from the game folder root:   node tools/pictures_sheet.js
//   docs/art/outlines_parts.png  every 'parts' template on the felt star map: the dots for N = 3, 4, 5, 8 (simplify) joined
//                                by star-threads over a faint picture, next to the full-colour (vivid) picture with its rim.
//   docs/art/star_dots.png       every dot label kind × state at 1× and 3× (all 8 camp animals), on the star map.
//   docs/art/star_board.png      drawBoard day / night / mid-wipe (+ drawWipe on top), Glim the firefly (angles, press,
//                                wing frames), star-threads (growing, done, live), drawReveal u = 0.3 / 0.7, sparkle puffs.
//   docs/art/star_portrait.png   iPhone portrait (390 px wide @2×) night + day: poles at the screen edges, lanterns inboard,
//                                animal-sticker star buttons.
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
  for (const f of ['pictures.js', 'paint_art.js', 'sand_art.js']) await page.addScriptTag({ path: path.join(JS, f) });

  const sheets = await page.evaluate(() => {
    const P = OD.Pictures, A = OD.PaintArt, C = OD.SandArt;
    const COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
    function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
    function sky(ctx, x, y, w, h, mood) {   // a quick campsite backdrop (sky + meadow) so the board reads in context
      const S = { day: ['#86C9EC', '#DDF2FA'], autumn: ['#B190C6', '#FFE0AE'], winter: ['#1D2550', '#3E4A7C'], spring: ['#CFE8EE', '#FFF1D9'] }[mood || 'day'];
      const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, S[0]); g.addColorStop(1, S[1]);
      ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    }
    function meadow(ctx, x, y, w, h, night) { ctx.fillStyle = night ? '#3C5A4A' : '#A9CF8A'; ctx.fillRect(x, y, w, h); }
    function label(ctx, txt, x, y, col, size) {
      ctx.font = '700 ' + (size || 20) + 'px ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif'; ctx.fillStyle = col || '#2A3156';
      ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(txt, x, y);
    }
    function vividSt(pic) { const st = {}; pic.parts.forEach(p => { st[p.id] = { color: p.vivid || p.def, t: 1 }; }); return st; }
    function rotateStart(pts) {   // content.js rule: dot 0 = the top-most-left vertex (min x + y)
      let k = 0; pts.forEach((p, i) => { if (p[0] + p[1] < pts[k][0] + pts[k][1]) k = i; });
      return pts.slice(k).concat(pts.slice(0, k));
    }
    const out = {};

    // ------------------------------------------------------------ outlines_parts
    {
      const ids = P.list('parts'), NS = [3, 4, 5, 8], s = 0.5, bw = 600 * s, bh = 400 * s, F = 14, cw = bw + 150, ch = bh + 130;
      const c = canvas(cw * 5 + 40, ch * ids.length + 30), ctx = c.getContext('2d');
      sky(ctx, 0, 0, c.width, c.height, 'day');
      ids.forEach((id, r) => {
        const pic = P.build(id), st = vividSt(pic);
        meadow(ctx, 0, 30 + r * ch + 26 + bh + 40, c.width, ch - bh - 66);
        [...NS, 0].forEach((n, k) => {
          const x = 90 + k * cw, y = 30 + r * ch + 40, box = { x, y, w: bw, h: bh, frame: F };
          C.drawBoard(ctx, box, { groundY: y + bh + 46, time: 0 });
          ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
          if (n) {
            A.drawPicture(ctx, pic, st, { time: 0, alpha: 0.16, under: false });
            const pts = rotateStart(P.simplify(pic.outline, n));
            const nl = k === 0 ? 0 : k === 1 ? 2 : n;   // N=3: start state · N=4: two lines drawn · N=5, 8: closed
            for (let i = 0; i < nl; i++) { const a = pts[i], b = pts[(i + 1) % n]; C.drawChalkLine(ctx, a[0], a[1], b[0], b[1], 1, { seed: i + 1, time: i * 0.7 }); }
            pts.forEach((p, i) => {
              let state = 'done', lab = null;
              if (k === 0) { state = i === 0 ? 'pen' : 'active'; lab = { kind: 'number', value: i + 1, pips: true }; }
              else if (k === 1) { state = i === 2 ? 'pen' : i < 2 ? 'done' : 'active'; lab = { kind: 'number', value: i + 1 }; }
              C.drawDot(ctx, p[0], p[1], lab, state, { mode: 'seq', time: 0.2 + i });
            });
          } else {
            A.drawPicture(ctx, pic, st, { time: 0, chalkRim: true, under: false });
          }
          ctx.restore();
          label(ctx, n ? id + ' · N=' + n : id + ' (' + pic.alive + ', min ' + P.TEMPLATES[id].minDots + ', ' + pic.outline.length + ' pts)', x - F, y - F - 26, '#2A3156', 17);
        });
      });
      out.outlines_parts = c.toDataURL('image/png');
    }

    // ------------------------------------------------------------ star_dots
    {
      const c = canvas(2500, 2760), ctx = c.getContext('2d');
      sky(ctx, 0, 0, c.width, c.height, 'day');
      const LABELS = [
        ['plain', null], ['color red', { kind: 'color', value: 'red' }], ['color blue', { kind: 'color', value: 'blue' }],
        ['color yellow', { kind: 'color', value: 'yellow' }], ['color green', { kind: 'color', value: 'green' }],
        ['color orange', { kind: 'color', value: 'orange' }], ['color purple', { kind: 'color', value: 'purple' }],
        ['color pink', { kind: 'color', value: 'pink' }], ['shape star', { kind: 'shape', value: 'star' }],
        ['shape circle', { kind: 'shape', value: 'circle' }], ['shape heart RED', { kind: 'shape', value: 'heart', color: 'red' }],
        ['BIG triangle', { kind: 'shape', value: 'triangle', size: 'big' }], ['small triangle', { kind: 'shape', value: 'triangle', size: 'small' }],
        ['number 3 pips', { kind: 'number', value: 3, pips: true }], ['number 12', { kind: 'number', value: 12 }],
        ['letter B', { kind: 'letter', value: 'B' }], ['letter q', { kind: 'letter', value: 'q' }],
        ['animal bear', { kind: 'animal', value: 'bear' }], ['animal owl', { kind: 'animal', value: 'owl' }],
        ['animal deer', { kind: 'animal', value: 'deer' }], ['sum 3+4', { kind: 'sum', a: 3, b: 4, op: '+' }]];
      const STATES = [['future (pick)', 'future', {}], ['future (seq)', 'future', { mode: 'seq' }], ['active', 'active', {}], ['decoy', 'decoy', {}],
        ['active glow', 'active', { glow: 1, time: 0 }], ['pop 0.5', 'active', { pop: 0.5 }], ['jig +0.15', 'active', { jig: 0.15 }],
        ['alpha 0.5', 'active', { alpha: 0.5 }], ['done', 'done', {}], ['pen', 'pen', { time: 0.3 }]];
      const gx = 30, gy = 60, cell = 96, box = { x: gx + 190, y: gy + 40, w: cell * STATES.length, h: cell * LABELS.length, frame: 26 };
      label(ctx, 'drawDot — every label kind × state at 1× (DOT_R 34 picture px)', 20, 14);
      C.drawBoard(ctx, box, { groundY: box.y + box.h + 60, time: 0 });
      STATES.forEach((s, j) => label(ctx, s[0], box.x + j * cell + 6, gy - 4 + (j % 2) * 18, '#2A3156', 14));
      LABELS.forEach((l, i) => {
        label(ctx, l[0], gx, box.y + i * cell + cell / 2 - 8, '#2A3156', 15);
        STATES.forEach((s, j) => C.drawDot(ctx, box.x + j * cell + cell / 2, box.y + i * cell + cell / 2, l[1], s[1], Object.assign({ time: 0.2 + i * 0.3 }, s[2])));
      });
      // the 3× sample (as on a Retina iPhone: canvas.s ≈ 1 × dpr 3)
      const bx = 1300, by = 100;
      label(ctx, '3× (Retina) — active dots, all 8 camp animals, done / pen', bx, 60);
      const big = { x: bx + 60, y: by + 20, w: 1080, h: 1420, frame: 34 };
      C.drawBoard(ctx, big, { groundY: big.y + big.h + 60, time: 0 });
      ctx.save(); ctx.translate(big.x + 10, big.y + 10); ctx.scale(3, 3);
      const L3 = [LABELS[1][1], LABELS[2][1], LABELS[3][1], LABELS[6][1], LABELS[8][1], LABELS[10][1], LABELS[13][1], LABELS[15][1]]
        .concat(['bear', 'owl', 'deer', 'squirrel', 'rabbit', 'frog', 'duck', 'bird'].map(a => ({ kind: 'animal', value: a })), [LABELS[0][1], null, null, LABELS[9][1]]);
      L3.forEach((l, i) => C.drawDot(ctx, 48 + (i % 4) * 92, 46 + Math.floor(i / 4) * 86, l, i === 17 ? 'done' : i === 18 ? 'pen' : 'active', { time: 0.2 + i * 0.4, glow: i === 3 ? 1 : 0 }));
      ctx.restore();
      out.star_dots = c.toDataURL('image/png');
    }

    // ------------------------------------------------------------ star_board
    {
      const c = canvas(2400, 1900), ctx = c.getContext('2d');
      sky(ctx, 0, 0, c.width, c.height, 'day');
      const pic = P.build('tent'), st = vividSt(pic);
      const B = [['drawBoard day + threads', 'day', 0, 0], ['night (lanterns lit)', 'winter', 1, 0], ['wipe u = 0.45 (+ drawWipe on top)', 'autumn', 0, 0.45]];
      B.forEach((b, i) => {
        const x = 110 + i * 790, y = 110, bb = { x, y, w: 560, h: 373, frame: 26 }, gy = y + 373 + 150;
        sky(ctx, x - 100, 0, 780, gy, b[1]); meadow(ctx, x - 100, gy, 780, 120, b[2]);
        label(ctx, b[0], x - 80, 14, b[2] ? '#FFFFFF' : '#2A3156');
        C.drawBoard(ctx, bb, { groundY: gy + 20, winter: b[2], wipe: b[3], time: 0.5 });
        const s = bb.w / 600;
        ctx.save();
        if (b[3]) { ctx.beginPath(); ctx.rect(C.wipeEdge(bb, b[3]), 0, 900, 900); ctx.clip(); }
        ctx.translate(x, y); ctx.scale(s, s);
        const pts = P.simplify(pic.outline, 6);
        pts.forEach((p, k) => { const q = pts[(k + 1) % 6]; if (k < 4) C.drawChalkLine(ctx, p[0], p[1], q[0], q[1], k === 3 ? 0.5 : 1, { seed: k + 3, time: k }); });
        pts.forEach((p, k) => C.drawDot(ctx, p[0], p[1], k === 4 ? { kind: 'color', value: COLORS[k] } : null, k < 3 ? 'done' : k === 3 ? 'pen' : k === 4 ? 'active' : 'future', { time: k }));
        ctx.restore();
        if (b[3]) C.drawWipe(ctx, bb, b[3], { time: 0.5 });
      });
      // Glim the firefly, threads, live line, sparkle puffs (on a plain felt board)
      const ly = 760, lx = 120, lb = { x: lx, y: ly, w: 1100, h: 420, frame: 26 };
      label(ctx, 'Glim (angle 0, −0.5, +0.6, π, press 1; wing frames t=0/0.02/0.04) · threads t = 0.3 / 0.7 / 1 · live line · sparkle puffs', lx - 60, ly - 70);
      C.drawBoard(ctx, lb, { groundY: lb.y + lb.h + 60 });
      [[0, {}], [-0.5, {}], [0.6, {}], [Math.PI, {}], [0, { press: 1 }]].forEach((q, i) => C.drawChalk(ctx, lx + 60 + i * 100, ly + 100, q[0], Object.assign({ time: 0.3 }, q[1])));
      [0, 0.02, 0.04].forEach((t, i) => C.drawChalk(ctx, lx + 600 + i * 100, ly + 100, 0, { time: t, len: 84 }));
      [0.3, 0.7, 1].forEach((t, i) => C.drawChalkLine(ctx, lx + 560, ly + 200 + i * 60, lx + 960, ly + 180 + i * 70, t, { seed: i + 11, time: 0.4 }));
      C.drawChalkLine(ctx, lx + 990, ly + 60, lx + 1080, ly + 380, 1, { seed: 5 });
      C.drawDot(ctx, lx + 70, ly + 300, null, 'pen', { time: 0.1 });
      C.drawLiveLine(ctx, lx + 70, ly + 300, lx + 460, ly + 250, { time: 0.3 });
      C.drawChalk(ctx, lx + 460, ly + 250, -0.3, { press: 0.6, time: 0.1 });
      [14, 24, 36].forEach((r, i) => C.drawDust(ctx, lx + 160 + i * 110, ly + 380, r, 1));
      // reveal
      const ry = 1340;
      [0.3, 0.7].forEach((u, i) => {
        const x = 1360 + i * 540, rb = { x, y: ry + 30, w: 480, h: 320, frame: 20 };
        label(ctx, 'drawReveal u = ' + u, x, ry - 30);
        C.drawBoard(ctx, rb, { groundY: rb.y + rb.h + 40 });
        ctx.save(); ctx.translate(x, rb.y); ctx.scale(0.8, 0.8);
        const bp = P.build('campfire'), pts = P.simplify(bp.outline, 8);
        pts.forEach((p, k) => { const q = pts[(k + 1) % 8]; C.drawChalkLine(ctx, p[0], p[1], q[0], q[1], 1, { seed: k + 1, alpha: 1 - 0.75 * u }); });
        C.drawReveal(ctx, bp, vividSt(bp), u, { time: 0.4 });
        ctx.restore();
      });
      // the 8 animal icons as Talk-time pictures
      label(ctx, 'animal icons (PaintArt.drawIcon via Pictures.animalIcon)', 1360, 760);
      ['bear', 'owl', 'deer', 'squirrel', 'rabbit', 'frog', 'duck', 'bird'].forEach((a, i) => {
        ctx.save(); ctx.translate(1440 + (i % 4) * 220, 900 + Math.floor(i / 4) * 210);
        ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(0, 0, 96, 0, Math.PI * 2); ctx.fill();
        A.drawIcon(ctx, { kind: 'animal', animal: a }, 180); ctx.restore();
      });
      out.star_board = c.toDataURL('image/png');
    }

    // ------------------------------------------------------------ star_portrait (iPhone portrait 390 × 844 @2×)
    {
      const c = canvas(780 * 2 + 40, 1688), sctx = c.getContext('2d');
      [['winter', 1], ['day', 0]].forEach((m, i) => {
        const pc = canvas(780, 1688), ctx = pc.getContext('2d');
        ctx.setTransform(2, 0, 0, 2, 0, 0);   // the board sees a 390-px-wide screen: its poles clamp to the edges
        sky(ctx, 0, 0, 390, 844, m[0]); meadow(ctx, 0, 640, 390, 204, m[1]);
        label(ctx, 'iPhone portrait ' + m[0] + ' — lanterns inboard', 12, 20, m[1] ? '#FFFFFF' : '#2A3156', 15);
        const box = { x: 14, y: 170, w: 362, h: 420, frame: 22 };
        C.drawBoard(ctx, box, { groundY: 660, winter: m[1], time: 0.5 });
        ['bear', 'owl', 'frog', 'duck', 'bird', 'rabbit'].forEach((a, k) =>
          C.drawDot(ctx, box.x + 60 + (k % 3) * 120, box.y + 120 + Math.floor(k / 3) * 160, { kind: 'animal', value: a }, 'active', { time: 0.2 + k }));
        sctx.drawImage(pc, i * 820, 0);
      });
      out.star_portrait = c.toDataURL('image/png');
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
