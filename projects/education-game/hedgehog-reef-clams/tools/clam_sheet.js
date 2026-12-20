#!/usr/bin/env node
// Contact sheets for SC.ClamArt (character artist B, Suri's Clam Pairs) → docs/art/clam_*.png
// Run from the game folder:  node tools/clam_sheet.js
// Renders on calm water (DESIGN §6 colours): the hinge sequence (open 0, 0.3, 0.5, 0.75, 1, 1.08) at 130 px and 3×, states
// (hint peek, match light, night, shiver, squash, anemone growth), every face kind on the open lid at 130 px (dpr 1, the honest
// size) and 3×, things × colours, drawFace tiles, pearl bubbles, the bubble-and-shell streamer, the star, and reef walls 2×2 and
// 4×2 (landscape 1556×720) + portrait 2×3 / 3×4 (720×1556) in all four moods (morning, noon, sunset, night).
// Animal / home sprites come from game/assets/default/items/ (animal_*, home_*, food_*), else a labelled placeholder.
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs', 'art');
const ITEMS = [path.join(ROOT, 'game', 'assets', 'default', 'items')];

function sprites() {
  const out = {};
  for (const dir of ITEMS) {
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      if (!/^(animal|food|home)_.*\.svg$/.test(f)) continue;
      const k = f.replace(/\.svg$/, '');
      if (!out[k]) out[k] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(dir, f)).toString('base64');
    }
  }
  return out;
}

// --------------------------------------------------------------- in-page drawing (serialised into the page)
function pageMain(SPR) {
  const LA = window.SC.ClamArt;
  const imgs = {}; window.__imgs = imgs;
  const loads = Object.keys(SPR).map(k => new Promise(res => { const im = new Image(); im.onload = () => { imgs[k] = im; res(); }; im.onerror = res; im.src = SPR[k]; }));
  function sprite(ctx) {
    return function (name, x, y, size) {
      const im = imgs[name];
      if (im) { ctx.drawImage(im, x - size / 2, y - size / 2, size, size); return; }
      ctx.beginPath(); ctx.arc(x, y, size * 0.4, 0, Math.PI * 2); ctx.fillStyle = '#C9B79C'; ctx.fill();
      ctx.fillStyle = '#24384A'; ctx.font = '700 ' + Math.round(size * 0.15) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(name.replace(/^(animal|food|home)_/, ''), x, y);
    };
  }
  // DESIGN §6 water per mood: [top, bottom]
  const WATER = [['#9ED7D3', '#5FA9B4'], ['#A8E6E6', '#4FB2C4'], ['#F2C4A6', '#6F9FB0'], ['#2E5677', '#16324A']];
  function waterBg(ctx, W, H, mood, groundY) {
    const s = WATER[mood || 0], g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, s[0]); g.addColorStop(1, s[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = mood === 3 ? 'rgba(200,220,255,0.06)' : 'rgba(255,255,255,0.12)';   // light shafts
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(W * (0.1 + 0.25 * i), 0); ctx.lineTo(W * (0.18 + 0.25 * i), 0); ctx.lineTo(W * (0.3 + 0.25 * i), H); ctx.lineTo(W * (0.2 + 0.25 * i), H); ctx.fill(); }
    if (groundY) {
      ctx.fillStyle = mood === 3 ? '#5D6B78' : mood === 2 ? '#E6CDB0' : '#EADBB8';
      ctx.beginPath(); ctx.moveTo(0, groundY + 6); ctx.quadraticCurveTo(W / 2, groundY - 10, W, groundY + 6); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();
    }
  }
  function sheet(W, H, dpr, mood, plain) {
    const cv = document.createElement('canvas'); cv.width = W * dpr; cv.height = H * dpr;
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (plain) { ctx.fillStyle = plain; ctx.fillRect(0, 0, W, H); } else waterBg(ctx, W, H, mood || 0);
    return { cv, ctx };
  }
  function label(ctx, t, x, y, c) { ctx.fillStyle = c || '#16324A'; ctx.font = '600 12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(t, x, y); }
  function ledge(ctx, x, y, w) {   // a stand-in rock ledge under single clams (top at y)
    ctx.fillStyle = '#ECDDC8'; ctx.fillRect(x - w / 2, y - 3, w, 5);
    ctx.fillStyle = '#C9B29C'; ctx.fillRect(x - w / 2, y + 2, w, 0.1 * w);
    ctx.strokeStyle = '#3E4E5C'; ctx.lineWidth = 1.5; ctx.strokeRect(x - w / 2, y - 3, w, 5 + 0.1 * w);
  }
  const out = {};

  return Promise.all(loads).then(() => {
    // 1. the hinge sequence
    const OPENS = [0, 0.3, 0.5, 0.75, 1, 1.08];
    function hingeSheet(dpr, key) {
      const cw = 130, gx = 180, gy = 230;
      const { cv, ctx } = sheet(30 + gx * OPENS.length, 30 + gy * 2, dpr, 1);
      const F = [{ kind: 'color', value: 'red', color: 'red', obj: 'fish' }, { kind: 'dots', value: 4, n: 4 }];
      OPENS.forEach((o, i) => F.forEach((f, r) => {
        const x = 30 + gx * i + gx / 2 - 15, yb = 30 + gy * r + gy * 0.82;
        ledge(ctx, x, yb, cw * 1.3);
        ctx.save(); ctx.translate(x, yb - cw / 2); LA.drawClam(ctx, cw, cw, f, o, { sprite: sprite(ctx), t: 1 }); ctx.restore();
        ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.setLineDash([3, 3]); ctx.strokeRect(x - cw / 2, yb - cw, cw, cw); ctx.setLineDash([]);
        label(ctx, 'open ' + o, x, yb + 0.1 * cw + 18);
      }));
      out[key] = cv.toDataURL('image/png');
    }
    hingeSheet(2, 'hinge_130'); hingeSheet(3, 'hinge_3x');
    // 2. states
    {
      const cw = 130, gx = 200, gy = 240;
      const { cv, ctx } = sheet(30 + gx * 7, 30 + gy * 2, 2, 0);
      const F = { kind: 'shape', value: 'star', shape: 'star', color: 'blue' };
      const rows = [
        [['hint peek .22 glow', 0.22, { glow: 1, t: 0.3 }], ['peek .12', 0.12, {}], ['match light open', 1, { light: 1, t: 1 }], ['light closed', 0, { light: 1 }],
          ['night closed', 0, { night: 1 }], ['night open', 1, { night: 1 }], ['shiver .06', 1, { wiggle: 0.06 }]],
        [['squash .1', 0, { squash: 0.1 }], ['bounce 10', 1, { bounce: 10 }], ...[0.15, 0.4, 0.7, 1, 1.15].map(b => ['anemone ' + b, 1, { light: Math.min(1, b), bloom: b, noFern: false, t: b * 3, fern: ['pink', 'yellow', 'green', 'blue', 'orange'][Math.round(b * 4) % 5] }])]
      ];
      rows.forEach((row, r) => row.forEach((s, i) => {
        const x = 30 + gx * i + gx / 2 - 30, yb = 30 + gy * r + gy * 0.82;
        ledge(ctx, x, yb, cw * 1.5);
        const o = Object.assign({ sprite: sprite(ctx), noFern: true }, s[2]);
        ctx.save(); ctx.translate(x, yb - cw / 2); LA.drawClam(ctx, cw, cw, F, s[1], o); ctx.restore();
        label(ctx, s[0], x, yb + 0.1 * cw + 18);
      }));
      out.states = cv.toDataURL('image/png');
    }
    // 3. every face kind on the open lid
    const faces = [
      ...['fish', 'shell', 'starfish', 'boat', 'ball', 'bucket'].map((o, i) => ({ kind: 'color', value: ['red', 'blue', 'yellow', 'green', 'orange', 'purple'][i], color: ['red', 'blue', 'yellow', 'green', 'orange', 'purple'][i], obj: o })),
      { kind: 'color', value: 'pink', color: 'pink', obj: 'starfish' }, { kind: 'color', value: 'yellow', color: 'yellow', obj: 'ball' },
      ...['circle', 'square', 'triangle', 'star', 'heart', 'rect'].map((s, i) => ({ kind: 'shape', value: s, shape: s, color: ['red', 'blue', 'green', 'yellow', 'pink', 'purple'][i] })),
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => ({ kind: 'dots', value: n, n })),
      { kind: 'number', value: 3, n: 3, text: '3' }, { kind: 'number', value: 10, n: 10, text: '10' },
      { kind: 'letter', value: 'A', text: 'A' }, { kind: 'letter', value: 'g', text: 'g' }, { kind: 'letter', value: 'Đ', text: 'Đ' },
      { kind: 'text', value: '7 + 8', text: '7 + 8' }, { kind: 'number', value: 7, n: 7, text: '7', parity: 'odd' }, { kind: 'dots', value: 4, n: 4, parity: 'even' },
      { kind: 'animal', value: 'octopus', sprite: 'animal_octopus' }, { kind: 'home', value: 'cave', sprite: 'home_cave' },
      { kind: 'animal', value: 'fish', sprite: 'animal_fish' }, { kind: 'home', value: 'coral', sprite: 'home_coral' },
      { kind: 'animal', value: 'turtle', sprite: 'animal_turtle' }, { kind: 'animal', value: 'bee', sprite: 'animal_bee' },
      { kind: 'animal', value: 'fish', sprite: 'animal_fish', scale: 0.6 }
    ];
    function faceSheet(dpr, key, cols, cw) {
      const gx = cw * 1.22, gy = cw * 1.42, rows = Math.ceil(faces.length / cols);
      const { cv, ctx } = sheet(20 + gx * cols, 20 + gy * rows, dpr, 1);
      faces.forEach((f, i) => {
        const x = 20 + gx * (i % cols) + gx / 2 - 10, yb = 20 + gy * Math.floor(i / cols) + gy * 0.8;
        ctx.save(); ctx.translate(x, yb - cw / 2);
        LA.drawClam(ctx, cw, cw, f, 1, { sprite: sprite(ctx), shadow: false });
        ctx.restore();
        label(ctx, f.kind + ' ' + (f.obj || f.shape || f.text || f.value) + (f.parity ? ' ' + f.parity : '') + (f.scale ? ' ×' + f.scale : ''), x, yb + 16);
      });
      out[key] = cv.toDataURL('image/png');
    }
    faceSheet(1, 'faces_130', 10, 130);
    faceSheet(3, 'faces_3x', 6, 150);
    // 4. things × colours, tiles, pearl bubbles, anemones, streamer, star
    {
      const cols = Object.keys(LA.COLORS), g = 90;
      const { cv, ctx } = sheet(40 + g * cols.length + 560, 40 + g * LA.THINGS.length, 2, 0, LA.PORT.fill);
      LA.THINGS.forEach((t, r) => cols.forEach((c, i) => {
        ctx.save(); ctx.translate(40 + g * i + g / 2, 20 + g * r + g / 2); LA.drawThing(ctx, t, c, 70); ctx.restore();
      }));
      const X = 40 + g * cols.length + 20;
      waterBg(ctx, 0, 0, 0); ctx.fillStyle = '#7DBDBF'; ctx.fillRect(X - 10, 0, 580, cv.height);
      [{ kind: 'home', value: 'coral', sprite: 'home_coral' }, { kind: 'color', value: 'red', color: 'red', obj: 'fish' },
        { kind: 'shape', value: 'triangle', shape: 'triangle', color: 'green' }, { kind: 'number', value: 8, n: 8, text: '8', parity: 'even' }].forEach((t, i) => {
        ctx.save(); ctx.translate(X + 70 + (i % 2) * 150, 80 + Math.floor(i / 2) * 150); LA.drawFace(ctx, 130, 130, t, { sprite: sprite(ctx), glow: i === 0 ? 0.8 : 0 }); ctx.restore();
      });
      ['purple', 'orange', 'blue', 'yellow', 'red'].forEach((c, i) => {
        ctx.save(); ctx.translate(X + 360 + (i % 2) * 80, 50 + i * 62); LA.drawButterfly(ctx, c, 60, i * 0.8); ctx.restore();
      });
      ctx.save(); ctx.translate(X + 500, 110); LA.drawButterfly(ctx, 'pink', 120, 0.4); ctx.restore();
      [0.2, 0.5, 0.8, 1, 1.15].forEach((b, i) => { LA.drawFern(ctx, X + 50 + i * 90, 440, 80, b, 0, ['pink', 'blue', 'yellow', 'green', 'purple'][i], 0.5 + i); });
      ctx.save(); ctx.translate(X + 500, 300); LA.drawStar(ctx, 70, '3'); ctx.restore();
      LA.drawGarland(ctx, X, 470, X + 540, 465, 0.6);
      out.misc = cv.toDataURL('image/png');
    }
    // 5. composed reef walls
    const FS = [
      { kind: 'color', value: 'red', color: 'red', obj: 'fish' }, { kind: 'color', value: 'blue', color: 'blue', obj: 'boat' },
      { kind: 'shape', value: 'heart', shape: 'heart', color: 'pink' }, { kind: 'dots', value: 3, n: 3 },
      { kind: 'animal', value: 'fish', sprite: 'animal_fish' }, { kind: 'home', value: 'coral', sprite: 'home_coral' },
      { kind: 'number', value: 5, n: 5, text: '5' }, { kind: 'color', value: 'yellow', color: 'yellow', obj: 'ball' }
    ];
    function scene(W, H, cols, rows, cw, tree, mood, states) {
      const { cv, ctx } = sheet(W, H, 1, mood);
      const groundY = H - 90;
      waterBg(ctx, W, H, mood, groundY);
      const gapx = Math.max(18, 0.16 * cw), gapy = Math.max(34, 0.30 * cw), pad = Math.max(26, 0.22 * cw);
      const gw = cols * cw + (cols - 1) * gapx, gh = rows * cw + (rows - 1) * gapy;
      const gx0 = W > H ? Math.round(W * 0.56 - gw / 2) : Math.round((W - gw) / 2), gy0 = W > H ? Math.round(Math.max(120, groundY - 40 - gh)) : Math.round(Math.max(pad + 0.3 * cw + 80, Math.min(0.3 * H, groundY - 40 - gh)));
      const over = Math.min(0.3 * cw, pad), rect = { x: gx0 - pad, y: gy0 - pad, w: gw + 2 * pad, h: groundY + 4 - (gy0 - pad), roofH: 0.3 * cw, pad, cw, rows: [] };
      for (let r = 0; r < rows; r++) rect.rows.push({ y: gy0 + r * (cw + gapy) + cw, x0: gx0 - over, x1: gx0 + gw + over });
      LA.drawReef(ctx, rect, tree, { t: 0.8, season: mood });
      let i = 0;
      const pops = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++, i++) {
        const R0 = rect.rows[r], cx = gx0 + c * (cw + gapx) + cw / 2, by = LA.vineY(R0, cx);
        const st = states[i % states.length], hop = st.hop || 0;
        ctx.save(); ctx.translate(cx, by - hop); ctx.translate(0, -cw / 2);
        LA.drawClam(ctx, cw, cw, FS[i % FS.length], st.open, { noFern: true, light: st.light || 0, glow: st.glow || 0, squash: st.squash || 0, lift: hop / (0.16 * cw), season: mood, sprite: sprite(ctx), t: i });
        ctx.restore();
        if (st.bloom) pops.push([cx + 0.42 * cw, by, 0.6 * cw, st.bloom, FS[i % FS.length].color || 'pink', i]);
      }
      pops.forEach(p => LA.drawFern(ctx, p[0], p[1], p[2], p[3], mood, p[4], 1 + p[5]));
      ctx.fillStyle = 'rgba(60,50,40,0.6)'; ctx.beginPath(); ctx.ellipse(W > H ? 110 : 100, groundY - 60, 46, 60, 0, 0, Math.PI * 2); ctx.fill();   // Suri stand-in
      return cv.toDataURL('image/png');
    }
    const S1 = [{ open: 0 }, { open: 1, light: 1, bloom: 1 }, { open: 0 }, { open: 0.3, hop: 6 }, { open: 1 }, { open: 0, squash: 0.1 },
      { open: 1, light: 1, bloom: 1 }, { open: 0, glow: 1 }, { open: 0.22 }];
    const trees = [
      { rock: '#CDAE84', rockDark: '#9E7F5A', ledge: '#A88B6A', ledgeDark: '#7A6248', flag: '#E8735F', fern: '#6FAE5B', kind: 'mesa', seed: 11 },
      { rock: '#C2A88C', rockDark: '#907862', ledge: '#9C8770', ledgeDark: '#6E5D4C', flag: '#3FA7A3', fern: '#7FB86A', kind: 'quarry', seed: 8 },
      { rock: 'sandstone', kind: 'spire', seed: 5 },
      { bark: '#8A6A4E', barkDark: '#5E4532', kind: 'kapok', seed: 3 }
    ];
    const grids = [[2, 2, 170], [4, 2, 140]];
    for (let s = 0; s < 4; s++) grids.forEach((gd, k) => {
      out['reef_' + gd[0] + 'x' + gd[1] + '_' + LA.MOODS[s]] = scene(1556, 720, gd[0], gd[1], gd[2], trees[(s + k) % 4], s, S1);
    });
    const ports = [[720, 1556, 2, 3, 220], [720, 1556, 3, 4, 170]];
    for (let s = 0; s < 4; s += 3) ports.forEach((p, k) => {
      out['reef_port_' + p[2] + 'x' + p[3] + '_' + LA.MOODS[s]] = scene(p[0], p[1], p[2], p[3], p[4], trees[(s + k) % 4], s, S1);
    });
    return out;
  });
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.setContent('<!doctype html><html><body style="margin:0"></body></html>');
  await page.addScriptTag({ path: path.join(ROOT, 'game', 'js', 'clam_art.js') });
  const spr = sprites();
  const t0 = Date.now();
  const out = await page.evaluate('(' + pageMain.toString() + ')(' + JSON.stringify(spr) + ')');
  for (const k of Object.keys(out)) {
    const file = path.join(OUT, 'clam_' + k + '.png');
    fs.writeFileSync(file, Buffer.from(out[k].split(',')[1], 'base64'));
    console.log('wrote', path.relative(ROOT, file));
  }
  // fit probe (visual QA): every face's clearance from the open lid's rim, in units of w (target ≥ 0.08), and its size
  const fit = await page.evaluate(() => {
    const LA = window.SC.ClamArt, W = 200, S = 300, rows = [];
    const faces = [...['fish', 'shell', 'starfish', 'boat', 'ball', 'bucket'].map(o => ({ kind: 'color', value: 'red', color: 'red', obj: o })),
      ...['circle', 'square', 'triangle', 'star', 'heart', 'rect'].map(s => ({ kind: 'shape', value: s, shape: s, color: 'blue' })),
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => ({ kind: 'dots', value: n, n })),
      { kind: 'number', value: 3, n: 3, text: '3' }, { kind: 'number', value: 10, n: 10, text: '10' }, { kind: 'letter', value: 'M', text: 'M' }, { kind: 'letter', value: 'Đ', text: 'Đ' },
      { kind: 'text', value: '7 + 8', text: '7 + 8' }, { kind: 'text', value: '12 − 5', text: '12 − 5' }, { kind: 'number', value: 7, n: 7, text: '7', parity: 'odd' },
      { kind: 'animal', value: 'octopus', sprite: 'animal_octopus' }, { kind: 'home', value: 'cave', sprite: 'home_cave' }, { kind: 'animal', value: 'turtle', sprite: 'animal_turtle' }, { kind: 'home', value: 'coral', sprite: 'home_coral' }, { kind: 'animal', value: 'crab', sprite: 'animal_crab' }];
    const P = LA._lidPoly(W, W, 1);
    function dseg(x, y, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1]; let t = ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1); t = Math.max(0, Math.min(1, t)); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); }
    function inside(x, y) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if (((yi > y) != (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) c = !c; } return c; }
    function render(face) {
      const cv = document.createElement('canvas'); cv.width = S; cv.height = S; const ctx = cv.getContext('2d');
      ctx.translate(S / 2, S / 2 + 20);
      LA.drawClam(ctx, W, W, face, 1, { shadow: false, sprite: (n, x, y, sz) => { const im = window.__imgs[n]; if (im) ctx.drawImage(im, x - sz / 2, y - sz / 2, sz, sz); } });
      return ctx.getImageData(0, 0, S, S).data;
    }
    const base = render(null);
    for (const f of faces) {
      const d = render(f); let minC = 1e9, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (let y = 0; y < S; y += 1) for (let x = 0; x < S; x += 1) {
        const i = (y * S + x) * 4; if (Math.abs(d[i] - base[i]) + Math.abs(d[i + 1] - base[i + 1]) + Math.abs(d[i + 2] - base[i + 2]) < 40) continue;
        const lx = x - S / 2, ly = y - S / 2 - 20; x0 = Math.min(x0, lx); x1 = Math.max(x1, lx); y0 = Math.min(y0, ly); y1 = Math.max(y1, ly);
        let m = 1e9; for (let k = 0; k < P.length; k++) m = Math.min(m, dseg(lx, ly, P[k], P[(k + 1) % P.length]));
        if (!inside(lx, ly)) m = -m; minC = Math.min(minC, m);
      }
      rows.push((f.kind + ' ' + (f.obj || f.shape || f.text || f.n || f.value)).padEnd(16) + ' clear ' + (minC / W).toFixed(3) + '  size ' + ((x1 - x0) / W).toFixed(2) + '×' + ((y1 - y0) / W).toFixed(2));
    }
    return rows;
  });
  console.log('fit (open lid, units of w; clearance target ≥ 0.08):\n  ' + fit.join('\n  '));
  // perf probe: 12 clams per frame (mixed hinge states) at dpr 3 + one reef wall with its live crest
  const perf = await page.evaluate(() => {
    const LA = window.SC.ClamArt, cv = document.createElement('canvas'); cv.width = 1170; cv.height = 2532;
    const ctx = cv.getContext('2d'); ctx.setTransform(3, 0, 0, 3, 0, 0);
    const f = { kind: 'color', value: 'red', color: 'red', obj: 'fish' };
    const rect = { x: 10, y: 120, w: 370, h: 700, roofH: 33, pad: 26, cw: 110, rows: [0, 1, 2, 3].map(r => ({ y: 250 + r * 150, x0: 30, x1: 360 })) };
    function frame(t) {
      ctx.clearRect(0, 0, 390, 844);
      LA.drawReef(ctx, rect, { seed: 3 }, { t, season: 1 });
      for (let i = 0; i < 12; i++) {
        ctx.save(); ctx.translate(70 + (i % 3) * 125, 195 + Math.floor(i / 3) * 150);
        LA.drawClam(ctx, 110, 110, f, (t * 0.7 + i * 0.13) % 1.1, { light: i % 4 === 0 ? 1 : 0, bloom: i % 4 === 0 ? 1 : 0, t });
        ctx.restore();
      }
    }
    for (let k = 0; k < 10; k++) frame(k * 0.05);
    const t0 = performance.now(); for (let k = 0; k < 60; k++) frame(k * 0.016); return (performance.now() - t0) / 60;
  });
  console.log('perf: reef + 12 clams/frame @dpr3 ≈', perf.toFixed(2), 'ms (desktop chromium); sheets in', Date.now() - t0, 'ms');
  console.log('sprites loaded:', Object.keys(spr).length);
  if (errors.length) { console.error('page errors:\n' + errors.join('\n')); process.exitCode = 1; }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
