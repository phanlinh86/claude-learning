#!/usr/bin/env node
// Contact sheets for KC.CardArt (character artist B, Kiki's Candy Cards) → docs/art/card_*.png
// Run from the game folder:  node tools/card_sheet.js
// Renders on a calm daytime candy-village background: the card back / front at 130 px and 3×, the flip-where-you-touch
// sequence for axis x and axis y (open 0 … 1, both fdir, with the hop + drop shadow), every face kind on the cream panel
// (130 px and 3×), glow / light / squash / lollipop 0→1.2 states, things × colours, drawFace tiles, wrapped sweets, bunting,
// star, and candy-shop windows 2×2, 3×2, 4×2 (landscape 1556×720) + portrait 2×2, 2×3, 3×4 (720×1556, 820×1180) in all 4 seasons.
// Animal / home sprites come from game/assets/default/items/ (animal_*, home_*, food_*), else a placeholder.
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
      ctx.fillStyle = '#5A4030'; ctx.font = '700 ' + Math.round(size * 0.15) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(name.replace(/^(animal|food|home)_/, ''), x, y);
    };
  }
  // DESIGN §3 daytime skies + pale candy-street ground per season
  const SKY = [['#BFE3F2', '#F7E3EA', '#CFE8B8'], ['#A8D8F0', '#EAF5F2', '#F3E3A8'], ['#C9D9E6', '#F4E2C8', '#E9CFA6'], ['#CFDCE8', '#EEF2F6', '#F2F6FA']];
  function villageBg(ctx, W, H, season, groundY) {
    const s = SKY[season || 0], g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, s[0]); g.addColorStop(1, s[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    [[0.15, 0.12, 60], [0.7, 0.08, 80], [0.45, 0.2, 50]].forEach(c => { for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(W * c[0] + i * c[2] * 0.6, H * c[1] + (i % 2) * 8, c[2] * 0.45, 0, 7); ctx.fill(); } });
    if (groundY) {
      ctx.fillStyle = s[2]; ctx.beginPath(); ctx.moveTo(0, groundY + 6); ctx.quadraticCurveTo(W / 2, groundY - 10, W, groundY + 6); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();
      ctx.fillStyle = 'rgba(122,78,58,0.08)'; ctx.fillRect(0, groundY + 30, W, 8);
    }
  }
  function sheet(W, H, dpr, bg, season) {
    const cv = document.createElement('canvas'); cv.width = W * dpr; cv.height = H * dpr;
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (bg === 'village') villageBg(ctx, W, H, season || 0); else { ctx.fillStyle = bg || '#F4E6DA'; ctx.fillRect(0, 0, W, H); }
    return { cv, ctx };
  }
  function label(ctx, t, x, y, c) { ctx.fillStyle = c || '#4A2E3A'; ctx.font = '600 12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(t, x, y); }
  function shelf(ctx, x, y, w) {   // a stand-in wafer strip under single cards (top at y)
    ctx.fillStyle = '#F6E6C4'; ctx.fillRect(x - w / 2, y - 4, w, 6);
    ctx.fillStyle = '#EBD2A0'; ctx.fillRect(x - w / 2, y + 2, w, 0.11 * w / 1.3);
    ctx.strokeStyle = '#4A2E3A'; ctx.lineWidth = 1.5; ctx.strokeRect(x - w / 2, y - 4, w, 6 + 0.11 * w / 1.3);
    LA.drawPad(ctx, x, y, w / 1.3);
  }
  const out = {};

  return Promise.all(loads).then(() => {
    const F0 = { kind: 'shape', value: 'heart', shape: 'heart', color: 'red' };
    // 1. card back / front at 130 px (dpr 2) and 3× (dpr 3)
    function cardsSheet(dpr, key) {
      const cw = 130, gx = 190;
      const { cv, ctx } = sheet(30 + gx * 4, 230, dpr, '#F4E6DA');
      [['back', 0, F0], ['front heart', 1, F0], ['front animal', 1, { kind: 'animal', value: 'bird', sprite: 'animal_bird' }], ['front 5 dots', 1, { kind: 'dots', value: 5, n: 5 }]].forEach((s, i) => {
        const x = 30 + gx * i + gx / 2 - 15, yb = 190;
        shelf(ctx, x, yb, cw * 1.3);
        ctx.save(); ctx.translate(x, yb - cw / 2); LA.drawCard(ctx, cw, cw, s[2], s[1], { sprite: sprite(ctx), t: 1 }); ctx.restore();
        label(ctx, s[0], x, yb + 30);
      });
      out[key] = cv.toDataURL('image/png');
    }
    cardsSheet(2, 'cards_130'); cardsSheet(3, 'cards_3x');
    // 2. flip sequences: axis x / y, fdir ±1, open 0 … 1 with the hop (apex 0.16·h, parabola) + drop shadow lift
    const opens = [0, 0.2, 0.4, 0.6, 0.8, 1];
    function flipSheet(axis, dpr, key) {
      const cw = 130, gx = cw * 1.45, gy = cw * 1.9;
      const { cv, ctx } = sheet(30 + gx * opens.length, 30 + gy * 2, dpr, 'village', 1);
      opens.forEach((o, i) => [1, -1].forEach((fd, r) => {
        const x = 30 + gx * i + gx / 2 - 15, yb = 30 + gy * r + gy * 0.8, lift = Math.sin(o * Math.PI), hop = lift * 0.16 * cw;
        shelf(ctx, x, yb, cw * 1.3);
        ctx.save(); ctx.translate(x, yb - cw / 2 - hop);
        LA.drawCard(ctx, cw, cw, i % 2 ? { kind: 'animal', value: 'bee', sprite: 'animal_bee' } : { kind: 'number', value: 3, n: 3, text: '3' }, o, { axis, fdir: fd, lift, sprite: sprite(ctx), t: o * 3 });
        ctx.restore(); label(ctx, axis + ' fdir ' + fd + ' open ' + o, x, yb + 0.28 * cw + 10);
      }));
      out[key] = cv.toDataURL('image/png');
    }
    flipSheet('x', 2, 'flip_x'); flipSheet('y', 2, 'flip_y'); flipSheet('x', 3, 'flip_x_3x');
    // 3. states: glow, light, squash, lollipop 0→1.2, night, bounce / wiggle
    {
      const cw = 130, gx = 210, gy = 240;
      const { cv, ctx } = sheet(30 + gx * 7, 30 + gy * 3, 2, 'village', 0);
      const F = { kind: 'shape', value: 'star', shape: 'star', color: 'blue' };
      const rows = [
        [['squash .18', 1, { squash: 0.18 }], ['squash .5', 1, { squash: 0.5 }], ['hint glow 1', 0, { glow: 1 }], ['hint glow .5 open .3', 0.3, { glow: 0.5 }],
          ['light 1 closed', 0, { light: 1 }], ['light 1 open', 1, { light: 1 }], ['lift 1 (shadow)', 0, { lift: 1 }]],
        [0, 0.15, 0.35, 0.55, 0.75, 1, 1.15].map(b => ['light+lollipop ' + b, 1, { light: Math.min(1, b * 1.4), bloom: b, t: b * 3 }]),
        [['lollipop pink', 1, { bloom: 1, fern: 'pink', light: 1 }], ['lollipop yellow', 1, { bloom: 1, fern: 'yellow', light: 1 }], ['lollipop green', 1, { bloom: 1, fern: 'green', light: 1 }],
          ['night closed', 0, { night: 1 }], ['night open', 1, { night: 1 }], ['bounce 10', 1, { bounce: 10 }], ['wiggle .2', 1, { wiggle: 0.2 }]]
      ];
      rows.forEach((row, r) => row.forEach((s, i) => {
        const x = 30 + gx * i + gx / 2 - 30, yb = 30 + gy * r + gy * 0.8;
        shelf(ctx, x, yb, cw * 1.5);
        const o = Object.assign({ sprite: sprite(ctx), noFern: true }, s[2]);
        ctx.save(); ctx.translate(x, yb - cw / 2 - (o.lift ? 0.16 * cw : 0));
        LA.drawCard(ctx, cw, cw, F, s[1], o);
        ctx.restore();
        if (o.bloom) LA.drawFern(ctx, x + 0.4 * cw, yb, 0.6 * cw, o.bloom, 0, o.fern || 'blue', 1.1 + i);
        label(ctx, s[0], x, yb + 0.3 * cw + 8);
      }));
      out.states = cv.toDataURL('image/png');
    }
    // 4. every face kind on the cream panel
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
      { kind: 'animal', value: 'rabbit', sprite: 'animal_rabbit', scale: 0.6 }
    ];
    function faceSheet(dpr, key, cols, cw) {
      const gx = cw * 1.22, gy = cw * 1.38, rows = Math.ceil(faces.length / cols);
      const { cv, ctx } = sheet(20 + gx * cols, 20 + gy * rows, dpr, '#F4E2DC');
      faces.forEach((f, i) => {
        const x = 20 + gx * (i % cols) + gx / 2 - 10, y = 20 + gy * Math.floor(i / cols) + gy / 2 - 10;
        ctx.save(); ctx.translate(x, y);
        LA.drawCard(ctx, cw, cw, f, 1, { sprite: sprite(ctx) });
        ctx.restore();
        label(ctx, f.kind + ' ' + (f.obj || f.shape || f.text || f.value) + (f.parity ? ' ' + f.parity : '') + (f.scale ? ' ×' + f.scale : ''), x, y + cw / 2 + 16);
      });
      out[key] = cv.toDataURL('image/png');
    }
    faceSheet(1, 'faces_130', 10, 130);
    faceSheet(3, 'faces_3x', 6, 150);
    // 5. things × colours on the cream, drawFace tiles, wrapped sweets, bunting, star
    {
      const cols = Object.keys(LA.COLORS), g = 90;
      const { cv, ctx } = sheet(40 + g * cols.length + 520, 40 + g * LA.THINGS.length, 2, LA.GEODE.fill);
      LA.THINGS.forEach((t, r) => cols.forEach((c, i) => {
        ctx.save(); ctx.translate(40 + g * i + g / 2, 20 + g * r + g / 2); LA.drawThing(ctx, t, c, 70); ctx.restore();
      }));
      const X = 40 + g * cols.length + 20;
      villageBg(ctx, 0, 0, 0); ctx.fillStyle = '#CFE6F0'; ctx.fillRect(X - 10, 0, 540, cv.height);
      [{ kind: 'home', value: 'nest', sprite: 'home_nest' }, { kind: 'color', value: 'red', color: 'red', obj: 'butterfly' },
        { kind: 'shape', value: 'triangle', shape: 'triangle', color: 'green' }, { kind: 'number', value: 8, n: 8, text: '8', parity: 'even' }].forEach((t, i) => {
        ctx.save(); ctx.translate(X + 70 + (i % 2) * 160, 90 + Math.floor(i / 2) * 160); LA.drawFace(ctx, 140, 140, t, { sprite: sprite(ctx), glow: i === 0 ? 0.8 : 0 }); ctx.restore();
      });
      ['purple', 'orange', 'blue', 'yellow', 'red'].forEach((c, i) => {
        ctx.save(); ctx.translate(X + 360 + (i % 2) * 80, 60 + i * 70); LA.drawButterfly(ctx, c, 64, i * 0.8); ctx.restore();
      });
      ctx.save(); ctx.translate(X + 110, 440); LA.drawButterfly(ctx, 'pink', 130, 0.4); ctx.restore();
      ctx.save(); ctx.translate(X + 250, 450); LA.drawLollipop(ctx, 120, 'green', 1, 0.5); ctx.restore();
      ctx.save(); ctx.translate(X + 330, 430); LA.drawStar(ctx, 70, '3'); ctx.restore();
      LA.drawGarland(ctx, X, 500, X + 500, 490, 0.6);
      out.misc = cv.toDataURL('image/png');
    }
    // 6. composed candy-shop windows
    const FS = [
      { kind: 'color', value: 'red', color: 'red', obj: 'balloon' }, { kind: 'color', value: 'blue', color: 'blue', obj: 'kite' },
      { kind: 'shape', value: 'heart', shape: 'heart', color: 'pink' }, { kind: 'dots', value: 3, n: 3 },
      { kind: 'animal', value: 'bird', sprite: 'animal_bird' }, { kind: 'home', value: 'nest', sprite: 'home_nest' },
      { kind: 'number', value: 5, n: 5, text: '5' }, { kind: 'letter', value: 'M', text: 'M' }
    ];
    function scene(W, H, cols, rows, cw, tree, season, states) {
      const { cv, ctx } = sheet(W, H, 1, '#000');
      const groundY = H - 90;
      villageBg(ctx, W, H, season, groundY);
      const gapx = Math.max(18, 0.16 * cw), gapy = Math.max(30, 0.26 * cw), pad = Math.max(26, 0.22 * cw);
      const gw = cols * cw + (cols - 1) * gapx, gh = rows * cw + (rows - 1) * gapy;
      // portrait: like the game, the grid hangs from ≈ 30 % of the height and the window runs to the ground (tall gap below)
      const gx0 = W > H ? Math.round(W * 0.56 - gw / 2) : Math.round((W - gw) / 2), gy0 = W > H ? Math.round(Math.max(110, groundY - 40 - gh)) : Math.round(Math.max(pad + 0.3 * cw + 60, Math.min(0.3 * H, groundY - 40 - gh)));
      const over = Math.min(0.3 * cw, pad), rect = { x: gx0 - pad, y: gy0 - pad, w: gw + 2 * pad, h: groundY + 4 - (gy0 - pad), roofH: 0.3 * cw, pad, cw, rows: [] };
      for (let r = 0; r < rows; r++) rect.rows.push({ y: gy0 + r * (cw + gapy) + cw, x0: gx0 - over, x1: gx0 + gw + over });
      LA.drawShop(ctx, rect, tree, { t: 0.8, season });
      let i = 0;
      const pops = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++, i++) {
        const R0 = rect.rows[r], cx = gx0 + c * (cw + gapx) + cw / 2, by = LA.vineY(R0, cx);
        const st = states[i % states.length], hop = st.hop || 0;
        ctx.save(); ctx.translate(cx, by - hop); ctx.rotate(st.swing || 0); ctx.translate(0, -cw / 2);
        LA.drawCard(ctx, cw, cw, FS[i % FS.length], st.open, { noFern: true, light: st.light || 0, glow: st.glow || 0, squash: st.squash || 0, axis: st.axis, fdir: st.fdir, lift: hop / (0.16 * cw), season, sprite: sprite(ctx), t: i });
        ctx.restore();
        if (st.bloom) pops.push([cx + 0.4 * cw, by, 0.6 * cw, st.bloom, FS[i % FS.length].color || 'pink', i]);
      }
      pops.forEach(p => LA.drawFern(ctx, p[0], p[1], p[2], p[3], season, p[4], 1 + p[5]));
      ctx.fillStyle = 'rgba(62,76,110,0.85)'; ctx.beginPath(); ctx.ellipse(W > H ? 110 : 100, groundY - 60, 46, 60, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FBF2F4'; ctx.beginPath(); ctx.ellipse(W > H ? 110 : 100, groundY, 80, 26, 0, 0, Math.PI * 2); ctx.fill();
      return cv.toDataURL('image/png');
    }
    const S1 = [{ open: 0 }, { open: 1, light: 1, bloom: 1 }, { open: 0, swing: 0.08 }, { open: 0.35, hop: 18, axis: 'y', fdir: -1 },
      { open: 1 }, { open: 0, squash: 0.18 }, { open: 1, light: 1, bloom: 1 }, { open: 0, glow: 1 }, { open: 0.65, hop: 14, axis: 'x', fdir: 1 }];
    const trees = [
      { bark: '#8A6A4E', barkDark: '#5E4532', moss: '#8DBA6A', kind: 'kapok', seed: 3 },
      { rock: '#C2A88C', rockDark: '#907862', ledge: '#9C8770', ledgeDark: '#6E5D4C', flag: '#3FA7A3', fern: '#7FB86A', kind: 'quarry', seed: 8 },
      { rock: 'honey', kind: 'spire', seed: 5 },
      { rock: '#CDAE84', rockDark: '#9E7F5A', ledge: '#A88B6A', ledgeDark: '#7A6248', flag: '#E8735F', fern: '#6FAE5B', kind: 'mesa', seed: 11 }
    ];
    const grids = [[2, 2, 170, false], [3, 2, 160, false], [4, 2, 140, false]];
    for (let s = 0; s < 4; s++) grids.forEach((gd, k) => {
      out['shop_' + gd[0] + 'x' + gd[1] + '_' + LA.SEASONS[s]] = scene(1556, 720, gd[0], gd[1], gd[2], trees[(s + k) % 4], s, S1);
    });
    // portrait (iPhone-like 720×1556, iPad-like 820×1180): the lower candy counter fills the space under the shelves
    const ports = [[720, 1556, 2, 2, 240], [720, 1556, 2, 3, 220], [720, 1556, 3, 4, 170], [820, 1180, 2, 2, 230], [820, 1180, 2, 3, 200], [820, 1180, 3, 4, 150]];
    for (let s = 0; s < 4; s++) ports.forEach((p, k) => {
      out['shop_port_' + p[0] + '_' + p[2] + 'x' + p[3] + '_' + LA.SEASONS[s]] = scene(p[0], p[1], p[2], p[3], p[4], trees[(s + k) % 4], s, S1);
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
  await page.addScriptTag({ path: path.join(ROOT, 'game', 'js', 'card_art.js') });
  const spr = sprites();
  const t0 = Date.now();
  const out = await page.evaluate('(' + pageMain.toString() + ')(' + JSON.stringify(spr) + ')');
  for (const k of Object.keys(out)) {
    const file = path.join(OUT, 'card_' + k + '.png');
    fs.writeFileSync(file, Buffer.from(out[k].split(',')[1], 'base64'));
    console.log('wrote', path.relative(ROOT, file));
  }
  // perf probe: 12 cards per frame (mixed flip states) at dpr 3, warm cache
  const perf = await page.evaluate(() => {
    const LA = window.KC.CardArt, cv = document.createElement('canvas'); cv.width = 1170; cv.height = 2532;
    const ctx = cv.getContext('2d'); ctx.setTransform(3, 0, 0, 3, 0, 0);
    const f = { kind: 'color', value: 'red', color: 'red', obj: 'cup' };
    function frame(t) {
      ctx.clearRect(0, 0, 390, 844);
      for (let i = 0; i < 12; i++) {
        ctx.save(); ctx.translate(60 + (i % 3) * 130, 120 + Math.floor(i / 3) * 180); ctx.rotate(Math.sin(t + i) * 0.1);
        LA.drawCard(ctx, 110, 110, f, (t * 0.7 + i * 0.13) % 1.12, { axis: i % 2 ? 'y' : 'x', fdir: i % 3 ? 1 : -1, light: i % 4 === 0 ? 1 : 0, bloom: i % 4 === 0 ? 1 : 0, squash: i % 5 === 0 ? 0.15 : 0, lift: 0.5, t });
        ctx.restore();
      }
    }
    for (let k = 0; k < 20; k++) frame(k * 0.05);
    const t0 = performance.now(); for (let k = 0; k < 120; k++) frame(k * 0.016); return (performance.now() - t0) / 120;
  });
  console.log('perf: 12 cards/frame @dpr3 ≈', perf.toFixed(2), 'ms (desktop chromium); sheets in', Date.now() - t0, 'ms');
  console.log('sprites loaded:', Object.keys(spr).length);
  if (errors.length) { console.error('page errors:\n' + errors.join('\n')); process.exitCode = 1; }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
