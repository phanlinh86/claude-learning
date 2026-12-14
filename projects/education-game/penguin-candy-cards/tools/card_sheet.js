#!/usr/bin/env node
// Contact sheets for KC.CardArt (character artist B, Popo's Star Pods) → docs/art/pod_*.png
// Run from the game folder:  node tools/card_sheet.js
// Renders on the dark space background: the float-twirl sequence (open 0 … 1.12) at in-game size and 3×, squash / glow /
// light / star-sprout 0→1.2 states, every face kind in the porthole (130 px and 3×), things × colours, drawFace tiles,
// shooting sparkles, bunting, star, and space stations 2×2, 3×2, 4×3 in all 4 seasons (landscape 1556×720 + portrait). Animal / home sprites come from
// game/assets/default/items/ (animal_*, home_*, food_*), falling back to ../giraffe-city-windows items, else a placeholder.
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs', 'art');
const ITEMS = [path.join(ROOT, 'game', 'assets', 'default', 'items'), path.join(ROOT, '..', 'giraffe-city-windows', 'game', 'assets', 'default', 'items')];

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
  const LA = window.KC.CardArt;
  const imgs = {};
  const loads = Object.keys(SPR).map(k => new Promise(res => { const im = new Image(); im.onload = () => { imgs[k] = im; res(); }; im.onerror = res; im.src = SPR[k]; }));
  function sprite(ctx) {
    return function (name, x, y, size) {
      const im = imgs[name];
      if (im) { ctx.drawImage(im, x - size / 2, y - size / 2, size, size); return; }
      ctx.beginPath(); ctx.arc(x, y, size * 0.4, 0, Math.PI * 2); ctx.fillStyle = '#C9B79C'; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#FFFFFF'; ctx.stroke();
      ctx.fillStyle = '#5A4030'; ctx.font = '700 ' + Math.round(size * 0.15) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(name.replace(/^(animal|food|home)_/, ''), x, y);
    };
  }
  // DESIGN §3: deep indigo sky #24284F → #3B3F78, tinted per season; planet ground in season colours
  const SKY = [['#2A2752', '#463F7A', '#C9E7B8'], ['#222A55', '#3B4A80', '#F3DFA2'], ['#2A2650', '#4A3F70', '#E8B47A'], ['#212A52', '#3B4778', '#E6EEF6']];
  function valleyBg(ctx, W, H, season, groundY) {
    const s = SKY[season || 0], g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, s[0]); g.addColorStop(1, s[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    let a = 7; const r = () => ((a = (a * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < W * H / 3000; i++) { ctx.fillStyle = 'rgba(255,255,255,' + (0.25 + 0.6 * r()).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(r() * W, r() * H, 0.6 + 1.2 * r(), 0, 6.3); ctx.fill(); }
    const ng = ctx.createRadialGradient(W * 0.3, H * 0.3, 10, W * 0.3, H * 0.3, W * 0.4);
    ng.addColorStop(0, 'rgba(160,120,200,0.18)'); ng.addColorStop(1, 'rgba(160,120,200,0)'); ctx.fillStyle = ng; ctx.fillRect(0, 0, W, H);
    if (groundY) {
      ctx.fillStyle = s[2]; ctx.beginPath(); ctx.moveTo(0, groundY + 14); ctx.quadraticCurveTo(W / 2, groundY - 18, W, groundY + 14); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.08)'; ctx.fillRect(0, groundY + 30, W, 8);
    }
  }
  function sheet(W, H, dpr, bg, season) {
    const cv = document.createElement('canvas'); cv.width = W * dpr; cv.height = H * dpr;
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (bg === 'valley' || bg === 'space') valleyBg(ctx, W, H, season || 0); else { ctx.fillStyle = bg || '#D8C3A0'; ctx.fillRect(0, 0, W, H); }
    return { cv, ctx };
  }
  function label(ctx, t, x, y, c) { ctx.fillStyle = c || '#E8E6F5'; ctx.font = '600 12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(t, x, y); }
  function ledge(ctx, x, y, w) {   // a stand-in rail + docking pad under single pods (y = pod bottom; rail top 0.10·cw lower)
    const cw = w / 1.3, ry = y + 0.1 * cw;
    ctx.fillStyle = '#BDB8D8'; ctx.fillRect(x - w / 2, ry, w, 0.09 * cw); ctx.fillStyle = '#837FA6'; ctx.fillRect(x - w / 2, ry + 0.06 * cw, w, 0.03 * cw);
    LA.drawPad(ctx, x, ry, cw);
  }
  const out = {};

  return Promise.all(loads).then(() => {
    const F0 = { kind: 'color', value: 'red', color: 'red', obj: 'balloon' };
    // 1. hop-flip sequence (open values) at 130 px (dpr 2) and 3× (one row at 130 px css, dpr 3)
    const opens = [0, 0.25, 0.45, 0.5, 0.55, 0.75, 1, 1.12];   // float-twirl: hop ≈ 0.20·h
    function flipSheet(dpr, cw, key) {
      const gx = cw * 1.45, gy = cw * 1.75;
      const { cv, ctx } = sheet(30 + gx * opens.length, 30 + gy * 2, dpr, 'valley', 1);
      opens.forEach((o, i) => [0, 1].forEach(r => {
        const x = 30 + gx * i + gx / 2 - 15, yb = 30 + gy * r + gy * 0.8, hop = r ? Math.sin(Math.min(1, o) * Math.PI) * 0.2 * cw : 0;
        ledge(ctx, x, yb, cw * 1.3);
        ctx.save(); ctx.translate(x, yb - cw / 2 - hop);
        LA.drawPod(ctx, cw, cw, r ? { kind: 'animal', value: 'bird', sprite: 'animal_bird' } : F0, o, { sprite: sprite(ctx), t: o * 3 });
        ctx.restore(); label(ctx, 'open ' + o + (r ? ' (lift)' : ''), x, yb + 0.3 * cw + 14);
      }));
      out[key] = cv.toDataURL('image/png');
    }
    flipSheet(2, 130, 'flip_130');
    flipSheet(3, 130, 'flip_3x');
    // 2. states: squash, glow, light, bloom 0→1.2, night, seasons of the fern
    {
      const cw = 130, gx = 210, gy = 230;
      const { cv, ctx } = sheet(30 + gx * 7, 30 + gy * 3, 2, 'space', 0);
      const F = { kind: 'shape', value: 'star', shape: 'star', color: 'blue' };
      const rows = [
        [['squash 0', 1, { squash: 0 }], ['squash .18', 1, { squash: 0.18 }], ['squash .5', 1, { squash: 0.5 }], ['squash 1', 0, { squash: 1 }],
          ['hint glow 1', 0, { glow: 1 }], ['hint glow .5 open .3', 0.3, { glow: 0.5 }], ['light 1 closed', 0, { light: 1 }]],
        [0, 0.15, 0.35, 0.55, 0.75, 1, 1.2].map(b => ['light+bloom ' + b, 1, { light: Math.min(1, b * 1.4), bloom: b, t: b * 3 }]),
        [['bloom spring', 1, { bloom: 1, light: 1, season: 0 }], ['bloom autumn', 1, { bloom: 1, light: 1, season: 2 }], ['bloom winter', 1, { bloom: 1, light: 1, season: 3 }],
          ['night closed', 0, { night: 1 }], ['night open', 1, { night: 1 }], ['bounce 10', 1, { bounce: 10 }], ['wiggle .2', 1, { wiggle: 0.2 }]]
      ];
      rows.forEach((row, r) => row.forEach((s, i) => {
        const x = 30 + gx * i + gx / 2 - 30, yb = 30 + gy * r + gy * 0.78;
        ledge(ctx, x, yb, cw * 1.5);
        const o = Object.assign({ sprite: sprite(ctx), noFern: true }, s[2]);
        if (o.bloom) LA.drawSprout(ctx, x + 0.4 * cw, yb, 0.6 * cw, o.bloom, o.season || 0, '#6FAE5B', 1.1 + i);
        ctx.save(); ctx.translate(x, yb - cw / 2);
        LA.drawPod(ctx, cw, cw, F, s[1], o);
        ctx.restore(); label(ctx, s[0], x, yb + 0.3 * cw + 14);
      }));
      out.states = cv.toDataURL('image/png');
    }
    // 3. every face kind inside the geode
    const faces = [
      ...['butterfly', 'balloon', 'flower', 'kite', 'cup', 'boot'].map((o, i) => ({ kind: 'color', value: ['red', 'blue', 'yellow', 'green', 'orange', 'purple'][i], color: ['red', 'blue', 'yellow', 'green', 'orange', 'purple'][i], obj: o })),
      { kind: 'color', value: 'pink', color: 'pink', obj: 'flower' }, { kind: 'color', value: 'yellow', color: 'yellow', obj: 'balloon' },
      ...['circle', 'square', 'triangle', 'star', 'heart', 'rect'].map((s, i) => ({ kind: 'shape', value: s, shape: s, color: ['red', 'blue', 'green', 'yellow', 'pink', 'purple'][i] })),
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => ({ kind: 'dots', value: n, n })),
      { kind: 'number', value: 3, n: 3, text: '3' }, { kind: 'number', value: 10, n: 10, text: '10' },
      { kind: 'letter', value: 'A', text: 'A' }, { kind: 'letter', value: 'g', text: 'g' }, { kind: 'letter', value: 'Đ', text: 'Đ' },
      { kind: 'text', value: '7 + 8', text: '7 + 8' }, { kind: 'number', value: 7, n: 7, text: '7', parity: 'odd' }, { kind: 'dots', value: 4, n: 4, parity: 'even' },
      { kind: 'animal', value: 'bird', sprite: 'animal_bird' }, { kind: 'home', value: 'nest', sprite: 'home_nest' },
      { kind: 'animal', value: 'bee', sprite: 'animal_bee' }, { kind: 'home', value: 'hive', sprite: 'home_hive' },
      { kind: 'animal', value: 'dog', sprite: 'animal_dog' }, { kind: 'home', value: 'kennel', sprite: 'home_kennel' },
      { kind: 'animal', value: 'panda', sprite: 'animal_panda', scale: 0.6 }
    ];
    function faceSheet(dpr, key, cols, cw) {
      const gx = cw * 1.22, gy = cw * 1.38, rows = Math.ceil(faces.length / cols);
      const { cv, ctx } = sheet(20 + gx * cols, 20 + gy * rows, dpr, '#2C2F5E');
      faces.forEach((f, i) => {
        const x = 20 + gx * (i % cols) + gx / 2 - 10, y = 20 + gy * Math.floor(i / cols) + gy / 2 - 10;
        ctx.save(); ctx.translate(x, y);
        LA.drawPod(ctx, cw, cw, f, 1, { sprite: sprite(ctx) });
        ctx.restore();
        label(ctx, f.kind + ' ' + (f.obj || f.shape || f.text || f.value) + (f.parity ? ' ' + f.parity : '') + (f.scale ? ' ×' + f.scale : ''), x, y + cw / 2 + 16);
      });
      out[key] = cv.toDataURL('image/png');
    }
    faceSheet(1, 'faces_130', 10, 130);
    faceSheet(3, 'faces_3x', 6, 150);
    // 4. things × colours on the cream, drawFace tiles, dragonflies, bunting, star
    {
      const cols = Object.keys(LA.COLORS), g = 90;
      const { cv, ctx } = sheet(40 + g * cols.length + 520, 40 + g * LA.THINGS.length, 2, LA.GEODE.fill);
      LA.THINGS.forEach((t, r) => cols.forEach((c, i) => {
        ctx.save(); ctx.translate(40 + g * i + g / 2, 20 + g * r + g / 2); LA.drawThing(ctx, t, c, 70); ctx.restore();
      }));
      const X = 40 + g * cols.length + 20;
      ctx.fillStyle = '#2C2F5E'; ctx.fillRect(X - 10, 0, 540, cv.height);
      [{ kind: 'home', value: 'nest', sprite: 'home_nest' }, { kind: 'color', value: 'red', color: 'red', obj: 'butterfly' },
        { kind: 'shape', value: 'triangle', shape: 'triangle', color: 'green' }, { kind: 'number', value: 8, n: 8, text: '8', parity: 'even' }].forEach((t, i) => {
        ctx.save(); ctx.translate(X + 70 + (i % 2) * 160, 90 + Math.floor(i / 2) * 160); LA.drawFace(ctx, 140, 140, t, { sprite: sprite(ctx), glow: i === 0 ? 0.8 : 0 }); ctx.restore();
      });
      ['purple', 'orange', 'blue', '#5FC7C9', 'red'].forEach((c, i) => {
        ctx.save(); ctx.translate(X + 360 + (i % 2) * 80, 60 + i * 70); LA.drawButterfly(ctx, c, 64, i * 0.8); ctx.restore();
      });
      ctx.save(); ctx.translate(X + 120, 430); LA.drawButterfly(ctx, 'blue', 130, 0.4); ctx.restore();
      ctx.save(); ctx.translate(X + 300, 430); LA.drawStar(ctx, 70, '3'); ctx.restore();
      LA.drawGarland(ctx, X, 500, X + 500, 490, 0.6);
      out.misc = cv.toDataURL('image/png');
    }
    // 5. composed space stations
    const FS = [
      { kind: 'color', value: 'red', color: 'red', obj: 'balloon' }, { kind: 'color', value: 'blue', color: 'blue', obj: 'kite' },
      { kind: 'shape', value: 'heart', shape: 'heart', color: 'pink' }, { kind: 'dots', value: 3, n: 3 },
      { kind: 'animal', value: 'bird', sprite: 'animal_bird' }, { kind: 'home', value: 'nest', sprite: 'home_nest' },
      { kind: 'number', value: 5, n: 5, text: '5' }, { kind: 'letter', value: 'M', text: 'M' }
    ];
    function scene(W, H, cols, rows, cw, tree, season, states, opt) {
      const { cv, ctx } = sheet(W, H, 1, '#000');
      const groundY = H - 90;
      valleyBg(ctx, W, H, season, groundY);
      const gapx = Math.max(18, 0.16 * cw), gapy = Math.max(34, 0.3 * cw), pad = Math.max(26, 0.22 * cw);
      const gw = cols * cw + (cols - 1) * gapx, gh = rows * cw + (rows - 1) * gapy;
      const gx0 = W > H ? Math.round(W * 0.56 - gw / 2) : Math.round((W - gw) / 2), gy0 = Math.round(Math.max(W > H ? 110 : 260, groundY - 40 - gh - (W > H ? 0 : 160)));
      const over = Math.min(0.3 * cw, pad), rect = { x: gx0 - pad, y: gy0 - pad, w: gw + 2 * pad, h: groundY + 4 - (gy0 - pad), roofH: 0.3 * cw, pad, cw, rows: [] };
      const short = opt && opt.short;   // a centred short last row with explicit pods
      for (let r = 0; r < rows; r++) {
        const row = { y: gy0 + r * (cw + gapy) + cw, x0: gx0 - over, x1: gx0 + gw + over };
        if (short && r === rows - 1) row.pods = [0, 1].map(c => gx0 + (cols - 2) * (cw + gapx) / 2 + c * (cw + gapx) + cw / 2);
        rect.rows.push(row);
      }
      LA.drawTree(ctx, rect, tree, { t: 0.8, season });
      let i = 0;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++, i++) {
        const R0 = rect.rows[r];
        if (R0.pods && c >= R0.pods.length) continue;
        const cx = R0.pods ? R0.pods[c] : gx0 + c * (cw + gapx) + cw / 2, by = LA.vineY(R0, cx);
        const st = states[i % states.length], bob = 3 * Math.sin(i * 1.7);
        if (st.bloom) LA.drawSprout(ctx, cx + 0.4 * cw, by, 0.6 * cw, st.bloom, season, tree.fern, 1 + i);
        ctx.save(); ctx.translate(cx, by - (st.hop || 0) + bob); ctx.rotate(st.swing || 0); ctx.translate(0, -cw / 2);
        LA.drawPod(ctx, cw, cw, FS[i % FS.length], st.open, { fern: tree.fern, noFern: true, light: st.light || 0, glow: st.glow || 0, squash: st.squash || 0, season, sprite: sprite(ctx), t: i });
        ctx.restore();
      }
      if (season === 3) LA.drawGarland(ctx, rect.x + 10, rect.y - rect.roofH * 0.35, rect.x + rect.w - 10, rect.y - rect.roofH * 0.35, 0.5);
      ctx.fillStyle = 'rgba(200,196,214,0.9)'; ctx.beginPath(); ctx.ellipse(W > H ? 110 : 100, groundY - 60, 50, 60, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#A99E8E'; ctx.beginPath(); ctx.ellipse(W > H ? 110 : 100, groundY, 80, 26, 0, 0, Math.PI * 2); ctx.fill();
      return cv.toDataURL('image/png');
    }
    const S1 = [{ open: 0 }, { open: 1, light: 1, bloom: 1 }, { open: 0, swing: 0.08 }, { open: 0.3, hop: 20 }, { open: 1 }, { open: 0, squash: 0.18 }, { open: 1, light: 1, bloom: 0.5 }, { open: 0, glow: 1 }];
    const trees = [
      { bark: '#8A6A4E', barkDark: '#5E4532', moss: '#8DBA6A', kind: 'kapok', seed: 3 },
      { rock: '#C2A88C', rockDark: '#907862', ledge: '#9C8770', ledgeDark: '#6E5D4C', flag: '#3FA7A3', fern: '#7FB86A', kind: 'quarry', seed: 8 },
      { rock: 'rose', kind: 'spire', seed: 5 },
      { rock: '#CDAE84', rockDark: '#9E7F5A', ledge: '#A88B6A', ledgeDark: '#7A6248', flag: '#E8735F', fern: '#6FAE5B', kind: 'mesa', seed: 11 }
    ];
    const grids = [[2, 2, 170], [3, 2, 160], [4, 3, 118]];
    for (let s = 0; s < 4; s++) grids.forEach((gd, k) => { if ((s + k) % 2 === 0 || k === 2) out['site_' + gd[0] + 'x' + gd[1] + '_' + LA.SEASONS[s]] = scene(1556, 720, gd[0], gd[1], gd[2], trees[(s + k) % 4], s, S1); });
    out.site_4x3_short_summer = scene(1556, 720, 4, 3, 118, trees[2], 1, S1, { short: true });
    out.site_port_3x4_winter = scene(720, 1556, 3, 4, 150, trees[1], 3, S1);
    out.site_port_3x4_spring = scene(720, 1556, 3, 4, 150, trees[0], 0, S1);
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
  await page.addScriptTag({ path: path.join(ROOT, 'game', 'js', 'card_art.js') });
  const spr = sprites();
  const t0 = Date.now();
  const out = await page.evaluate('(' + pageMain.toString() + ')(' + JSON.stringify(spr) + ')');
  for (const k of Object.keys(out)) {
    const file = path.join(OUT, 'pod_' + k + '.png');
    fs.writeFileSync(file, Buffer.from(out[k].split(',')[1], 'base64'));
    console.log('wrote', path.relative(ROOT, file));
  }
  // perf probe: 12 stones per frame (mixed states) at dpr 3, warm cache
  const perf = await page.evaluate(() => {
    const LA = window.KC.CardArt, cv = document.createElement('canvas'); cv.width = 1170; cv.height = 2532;
    const ctx = cv.getContext('2d'); ctx.setTransform(3, 0, 0, 3, 0, 0);
    const f = { kind: 'color', value: 'red', color: 'red', obj: 'cup' };
    function frame(t) {
      ctx.clearRect(0, 0, 390, 844);
      for (let i = 0; i < 12; i++) {
        ctx.save(); ctx.translate(60 + (i % 3) * 130, 120 + Math.floor(i / 3) * 180); ctx.rotate(Math.sin(t + i) * 0.1);
        LA.drawPod(ctx, 110, 110, f, (t * 0.7 + i * 0.13) % 1.12, { light: i % 4 === 0 ? 1 : 0, bloom: i % 4 === 0 ? 1 : 0, squash: i % 5 === 0 ? 0.15 : 0, t });
        ctx.restore();
      }
    }
    for (let k = 0; k < 20; k++) frame(k * 0.05);
    const t0 = performance.now(); for (let k = 0; k < 120; k++) frame(k * 0.016); return (performance.now() - t0) / 120;
  });
  console.log('perf: 12 pods/frame @dpr3 ≈', perf.toFixed(2), 'ms (desktop chromium); sheets in', Date.now() - t0, 'ms');
  console.log('sprites loaded:', Object.keys(spr).length);
  if (errors.length) { console.error('page errors:\n' + errors.join('\n')); process.exitCode = 1; }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
