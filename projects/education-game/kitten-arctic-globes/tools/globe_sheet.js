#!/usr/bin/env node
// Contact sheets for YG.GlobeArt (character artist B, Yuki's Snow Globes) → docs/art/globe_*.png
// Run from the game folder:  node tools/globe_sheet.js [only-key-substring]
// Renders on the weather skies (DESIGN §6 colours, + the env far/mid/ground_<mood>.svg layers when they exist): the settle
// sequence (open 0, 0.15, 0.3, 0.45, 0.6, 0.8, 1, 1.1) at 130 px (dpr 1, the honest size) and 3×, states (hint, match light,
// droop, rain, shiver, squash, pop-up grow, crystal growth), every face kind in the open dome at 130 px and 3×, things ×
// colours, drawFace tiles, snowflakes, crystals, the bunting, the star, and ice walls 2×2 and 4×2 (landscape 1556×720) +
// portrait 2×3 / 3×4 (720×1556) in all four weathers (sunny, breezy, rain, rainbow). Also checks that two closed globes with
// different faces are pixel-identical.
// Animal / home sprites come from game/assets/default/items/ (animal_*, home_*, food_*), else a labelled placeholder.
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs', 'art');
const ITEMS = path.join(ROOT, 'game', 'assets', 'default', 'items');
const ENV = path.join(ROOT, 'game', 'assets', 'default', 'env');
const ONLY = process.argv[2] || '';

function dataUrls(dir, re) {
  const out = {};
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir)) if (re.test(f)) out[f.replace(/\.svg$/, '')] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(dir, f)).toString('base64');
  return out;
}

// --------------------------------------------------------------- in-page drawing (serialised into the page)
function pageMain(SPR, ENVS, ONLY) {
  const LA = window.YG.GlobeArt;
  const imgs = {}; window.__imgs = imgs;
  const all = Object.assign({}, SPR, ENVS);
  const loads = Object.keys(all).map(k => new Promise(res => { const im = new Image(); im.onload = () => { imgs[k] = im; res(); }; im.onerror = res; im.src = all[k]; }));
  function sprite(ctx) {
    return function (name, x, y, size) {
      const im = imgs[name];
      if (im) { ctx.drawImage(im, x - size / 2, y - size / 2, size, size); return; }
      ctx.beginPath(); ctx.arc(x, y, size * 0.4, 0, Math.PI * 2); ctx.fillStyle = '#C9B79C'; ctx.fill();
      ctx.fillStyle = '#2E3A2C'; ctx.font = '700 ' + Math.round(size * 0.15) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(name.replace(/^(animal|food|home)_/, ''), x, y);
    };
  }
  const SKY = [['#9FD4F2', '#E4F4FB'], ['#B2DAEE', '#E8F2F7'], ['#A9BCC9', '#D8E2E8'], ['#A7DAF3', '#F2F7EC']];
  const NAMES = LA.MOODS;
  function skyBg(ctx, W, H, mood, groundY, layers) {
    const s = SKY[mood || 0], g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, s[0]); g.addColorStop(1, s[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (layers) {
      const n = NAMES[mood || 0];
      for (const L of ['far_', 'mid_']) { const im = imgs[L + n]; if (im) { const k = Math.max(W / im.width, (groundY || H) / im.height); ctx.drawImage(im, 0, (groundY || H) - im.height * k, im.width * k, im.height * k); } }
      if (!imgs['far_' + n]) {   // stand-in icy hills
        ctx.fillStyle = 'rgba(169,205,224,0.45)'; ctx.beginPath(); ctx.moveTo(0, H * 0.6);
        for (let x = 0; x <= W; x += W / 6) ctx.quadraticCurveTo(x + W / 12, H * 0.45, x + W / 6, H * 0.6);
        ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();
      }
    }
    if (groundY) {
      const im = imgs['ground_' + NAMES[mood || 0]];
      if (im) { const k = W / im.width; ctx.drawImage(im, 0, groundY - 30, W, im.height * k); }
      else { ctx.fillStyle = mood === 2 ? '#DCE6EC' : '#FBFDFF'; ctx.fillRect(0, groundY, W, H - groundY); ctx.fillStyle = '#DCE9F2'; ctx.fillRect(0, groundY - 4, W, 8); }
    }
  }
  function sheet(W, H, dpr, mood, plain) {
    const cv = document.createElement('canvas'); cv.width = W * dpr; cv.height = H * dpr;
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (plain) { ctx.fillStyle = plain; ctx.fillRect(0, 0, W, H); } else skyBg(ctx, W, H, mood || 0);
    return { cv, ctx };
  }
  function label(ctx, t, x, y, c) { ctx.fillStyle = c || '#2E3A2C'; ctx.font = '600 12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(t, x, y); }
  function branch(ctx, x, y, w) {   // a stand-in snowy ledge under single globes (top at y)
    ctx.fillStyle = '#A9CDE0'; ctx.fillRect(x - w / 2, y, w, 0.12 * w);
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x - w / 2, y - 4, w, 7);
    ctx.strokeStyle = '#2E3A4A'; ctx.lineWidth = 1.5; ctx.strokeRect(x - w / 2, y - 4, w, 4 + 0.12 * w);
  }
  const out = {};
  const want = k => !ONLY || k.indexOf(ONLY) >= 0;

  return Promise.all(loads).then(() => {
    // 1. the bloom sequence (each row in another season)
    const OPENS = [0, 0.15, 0.3, 0.45, 0.6, 0.8, 1, 1.1];
    function seqSheet(dpr, key) {
      const cw = 130, gx = 170, gy = 210, F = [{ kind: 'color', value: 'red', color: 'red', obj: 'mitten' }, { kind: 'dots', value: 4, n: 4 }, { kind: 'animal', value: 'bear', sprite: 'animal_bear' }, { kind: 'shape', value: 'star', shape: 'star', color: 'yellow' }];
      const { cv, ctx } = sheet(30 + gx * OPENS.length, 20 + gy * F.length, dpr, 0);
      F.forEach((f, r) => {
        skyBgBand(ctx, 0, 20 + gy * r - 10, cv.width / dpr, gy, r);
        OPENS.forEach((o, i) => {
          const x = 30 + gx * i + gx / 2 - 15, yb = 20 + gy * r + gy * 0.8;
          branch(ctx, x, yb, cw * 1.25);
          ctx.save(); ctx.translate(x, yb - cw / 2); LA.drawFlower(ctx, cw, cw, f, o, { sprite: sprite(ctx), t: 1, season: r, seed: 7 }); ctx.restore();
          ctx.strokeStyle = 'rgba(46,58,44,0.25)'; ctx.setLineDash([3, 3]); ctx.strokeRect(x - cw / 2, yb - cw, cw, cw); ctx.setLineDash([]);
          label(ctx, 'open ' + o, x, yb + 0.12 * cw + 16);
        });
      });
      out[key] = cv.toDataURL('image/png');
    }
    function skyBgBand(ctx, x, y, w, h, mood) { ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.translate(x, y); skyBg(ctx, w, h, mood); ctx.restore(); }
    if (want('seq')) { seqSheet(1, 'seq_130'); seqSheet(3, 'seq_3x'); }
    // 2. states
    if (want('states')) {
      const cw = 130, gx = 190, gy = 230;
      const { cv, ctx } = sheet(30 + gx * 7, 30 + gy * 3, 2, 1);
      const F = { kind: 'shape', value: 'heart', shape: 'heart', color: 'pink' };
      const rows = [
        [['hint .2 glow', 0.2, { glow: 1, t: 0.3 }], ['hint closed glow', 0, { glow: 1 }], ['peek .12', 0.12, {}], ['match light open', 1, { light: 1, t: 1 }], ['light closed', 0, { light: 1 }],
          ['rain closed', 0, { mood: 2 }], ['rain open', 1, { mood: 2 }]],
        [['droop .5', 1, { droop: 0.5 }], ['droop 1', 1, { droop: 1 }], ['droop 1 shiver', 1, { droop: 1, wiggle: 0.05 }], ['squash .1', 0, { squash: 0.1 }], ['bounce 10', 1, { bounce: 10 }], ['fold .6', 0.6, {}], ['fold .35', 0.35, {}]],
        [['grow .2', 0, { grow: 0.2 }], ['grow .6', 0, { grow: 0.6 }], ['grow 1.08', 0, { grow: 1.08 }], ...[0.15, 0.45, 0.8, 1.15].map(b => ['crystal ' + b, 1, { light: Math.min(1, b), bloom: b, noFern: false, t: b * 3, fern: ['pink', 'yellow', 'green', 'blue'][Math.round(b * 3) % 4] }])]
      ];
      rows.forEach((row, r) => row.forEach((s, i) => {
        const x = 30 + gx * i + gx / 2 - 30, yb = 30 + gy * r + gy * 0.8;
        branch(ctx, x, yb, cw * 1.5);
        const o = Object.assign({ sprite: sprite(ctx), noFern: true }, s[2]);
        ctx.save(); ctx.translate(x, yb - cw / 2); LA.drawFlower(ctx, cw, cw, F, s[1], o); ctx.restore();
        label(ctx, s[0], x, yb + 0.12 * cw + 16);
      }));
      out.states = cv.toDataURL('image/png');
    }
    // 3. every face kind on the open disc
    const faces = [
      ...LA.THINGS.map((o, i) => ({ kind: 'color', value: ['red', 'blue', 'yellow', 'green', 'orange', 'purple'][i], color: ['red', 'blue', 'yellow', 'green', 'orange', 'purple'][i], obj: o })),
      { kind: 'color', value: 'pink', color: 'pink', obj: 'mitten' }, { kind: 'color', value: 'green', color: 'green', obj: 'hat' }, { kind: 'color', value: 'yellow', color: 'yellow', obj: 'sled' },
      ...['circle', 'square', 'triangle', 'star', 'heart', 'rect'].map((s, i) => ({ kind: 'shape', value: s, shape: s, color: ['red', 'blue', 'green', 'yellow', 'pink', 'purple'][i] })),
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => ({ kind: 'dots', value: n, n })),
      { kind: 'number', value: 3, n: 3, text: '3' }, { kind: 'number', value: 10, n: 10, text: '10' },
      { kind: 'letter', value: 'A', text: 'A' }, { kind: 'letter', value: 'g', text: 'g' }, { kind: 'letter', value: 'Đ', text: 'Đ' },
      { kind: 'text', value: '7 + 8', text: '7 + 8' }, { kind: 'number', value: 7, n: 7, text: '7', parity: 'odd' }, { kind: 'dots', value: 4, n: 4, parity: 'even' },
      ...['bear', 'penguin', 'whale', 'owl', 'fish', 'bird'].map(a => ({ kind: 'animal', value: a, sprite: 'animal_' + a })),
      ...['cave', 'iceberg', 'sea', 'tree', 'lake', 'nest'].map(a => ({ kind: 'home', value: a, sprite: 'home_' + a })),
      { kind: 'animal', value: 'bear', sprite: 'animal_bear', scale: 0.6 }
    ];
    function faceSheet(dpr, key, cols, cw) {
      const gx = cw * 1.12, gy = cw * 1.3, rows = Math.ceil(faces.length / cols);
      const { cv, ctx } = sheet(20 + gx * cols, 20 + gy * rows, dpr, 1);
      faces.forEach((f, i) => {
        const x = 20 + gx * (i % cols) + gx / 2 - 10, yb = 20 + gy * Math.floor(i / cols) + gy * 0.82;
        ctx.save(); ctx.translate(x, yb - cw / 2);
        LA.drawFlower(ctx, cw, cw, f, 1, { sprite: sprite(ctx), shadow: false });
        ctx.restore();
        label(ctx, f.kind + ' ' + (f.obj || f.shape || f.text || f.value) + (f.parity ? ' ' + f.parity : '') + (f.scale ? ' ×' + f.scale : ''), x, yb + 14);
      });
      out[key] = cv.toDataURL('image/png');
    }
    if (want('faces')) { faceSheet(1, 'faces_130', 10, 130); faceSheet(3, 'faces_3x', 8, 150); }
    // ages 6–7 on iPhone portrait: 12 buds at cw ≈ 97 CSS px (dpr 3, shown at 1×) — equations, big numbers, many dots (big disc)
    if (want('faces97')) {
      const F97 = [{ kind: 'text', value: '14 + 6', text: '14 + 6' }, { kind: 'text', value: '18 − 9', text: '18 − 9' }, { kind: 'text', value: '7 + 8', text: '7 + 8' },
        { kind: 'number', value: 20, n: 20, text: '20' }, { kind: 'number', value: 9, n: 9, text: '9' }, { kind: 'number', value: 12, n: 12, text: '12', parity: 'even' },
        ...[7, 8, 9, 10, 11, 12].map(n => ({ kind: 'dots', value: n, n })), { kind: 'dots', value: 5, n: 5 },
        { kind: 'letter', value: 'A', text: 'A' }, { kind: 'letter', value: 'a', text: 'a' }, { kind: 'color', value: 'red', color: 'red', obj: 'boot' }];
      [[1, 'faces_97'], [3, 'faces_97_3x']].forEach(([dpr, key]) => {
        const cw = 97, gx = cw * 1.12, gy = cw * 1.3, cols = 8, rows = Math.ceil(F97.length / cols);
        const { cv, ctx } = sheet(20 + gx * cols, 20 + gy * rows, dpr, 0);
        F97.forEach((f, i) => {
          const x = 20 + gx * (i % cols) + gx / 2 - 10, yb = 20 + gy * Math.floor(i / cols) + gy * 0.82;
          ctx.save(); ctx.translate(x, yb - cw / 2); LA.drawFlower(ctx, cw, cw, f, 1, { sprite: sprite(ctx), shadow: false }); ctx.restore();
          label(ctx, String(f.text || f.n || f.obj), x, yb + 13);
        });
        out[key] = cv.toDataURL('image/png');
      });
    }
    // 4. things × colours, tiles, butterflies, ferns, garland, star
    if (want('misc')) {
      const cols = Object.keys(LA.COLORS), g = 90;
      const { cv, ctx } = sheet(40 + g * cols.length + 600, 40 + g * LA.THINGS.length, 2, 0, LA.GLOBE.in0);
      LA.THINGS.forEach((t, r) => cols.forEach((c, i) => {
        ctx.save(); ctx.translate(40 + g * i + g / 2, 20 + g * r + g / 2); LA.drawThing(ctx, t, c, 70); ctx.restore();
      }));
      const X = 40 + g * cols.length + 20;
      skyBgBand(ctx, X - 10, 0, 620, cv.height / 2, 0);
      [{ kind: 'home', value: 'iceberg', sprite: 'home_iceberg' }, { kind: 'color', value: 'red', color: 'red', obj: 'hat' },
        { kind: 'shape', value: 'triangle', shape: 'triangle', color: 'green' }, { kind: 'number', value: 8, n: 8, text: '8', parity: 'even' }].forEach((t, i) => {
        ctx.save(); ctx.translate(X + 70 + (i % 2) * 150, 80 + Math.floor(i / 2) * 150); LA.drawFace(ctx, 130, 130, t, { sprite: sprite(ctx), glow: i === 0 ? 0.8 : 0 }); ctx.restore();
      });
      ['purple', 'orange', 'blue', 'yellow', 'red', 'green'].forEach((c, i) => {
        ctx.save(); ctx.translate(X + 370 + (i % 2) * 80, 50 + i * 55); LA.drawButterfly(ctx, c, 60, i * 1.1); ctx.restore();
      });
      ctx.save(); ctx.translate(X + 530, 110); LA.drawButterfly(ctx, 'pink', 120, 0.4); ctx.restore();
      [0.1, 0.3, 0.55, 0.8, 1, 1.15].forEach((b, i) => { LA.drawFern(ctx, X + 40 + i * 92, 470, 90, b, 0, ['pink', 'blue', 'yellow', 'green', 'purple', 'red'][i], 0.5 + i); label(ctx, 'crystal ' + b, X + 40 + i * 92, 488); });
      ctx.save(); ctx.translate(X + 530, 300); LA.drawStar(ctx, 70, '3'); ctx.restore();
      LA.drawGarland(ctx, X, 510, X + 580, 505, 0.6);
      out.misc = cv.toDataURL('image/png');
    }
    // 5. composed jungle trees
    const FS = [
      { kind: 'color', value: 'red', color: 'red', obj: 'mitten' }, { kind: 'color', value: 'blue', color: 'blue', obj: 'sled' },
      { kind: 'shape', value: 'heart', shape: 'heart', color: 'pink' }, { kind: 'dots', value: 3, n: 3 },
      { kind: 'animal', value: 'penguin', sprite: 'animal_penguin' }, { kind: 'home', value: 'iceberg', sprite: 'home_iceberg' },
      { kind: 'number', value: 5, n: 5, text: '5' }, { kind: 'color', value: 'yellow', color: 'yellow', obj: 'hat' }
    ];
    function scene(W, H, cols, rows, cw, tree, mood, states) {
      const { cv, ctx } = sheet(W, H, 1, mood);
      const groundY = H - 90;
      skyBg(ctx, W, H, mood, groundY, true);
      const gapx = Math.max(18, 0.16 * cw), gapy = Math.max(34, 0.30 * cw), pad = Math.max(26, 0.22 * cw);
      const gw = cols * cw + (cols - 1) * gapx, gh = rows * cw + (rows - 1) * gapy;
      const gx0 = W > H ? Math.round(W * 0.56 - gw / 2) : Math.round((W - gw) / 2), gy0 = W > H ? Math.round(Math.max(120, groundY - 40 - gh)) : Math.round(Math.max(pad + 0.3 * cw + 80, Math.min(0.3 * H, groundY - 40 - gh)));
      const over = Math.min(0.3 * cw, pad), rect = { x: gx0 - pad, y: gy0 - pad, w: gw + 2 * pad, h: groundY + 4 - (gy0 - pad), roofH: 0.3 * cw, pad, cw, rows: [] };
      for (let r = 0; r < rows; r++) rect.rows.push({ y: gy0 + r * (cw + gapy) + cw, x0: gx0 - over, x1: gx0 + gw + over });
      LA.drawTree(ctx, rect, tree, { t: 0.8, season: mood });
      let i = 0;
      const pops = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++, i++) {
        const R0 = rect.rows[r], cx = gx0 + c * (cw + gapx) + cw / 2, by = LA.vineY(R0, cx);
        const st = states[i % states.length], hop = st.hop || 0;
        ctx.save(); ctx.translate(cx, by - hop); ctx.translate(0, -cw / 2);
        LA.drawFlower(ctx, cw, cw, FS[i % FS.length], st.open, { noFern: true, light: st.light || 0, glow: st.glow || 0, droop: st.droop || 0, squash: st.squash || 0, lift: hop / (0.16 * cw), season: mood, sprite: sprite(ctx), t: 1.3, seed: i * 13 });
        ctx.restore();
        if (st.bloom) pops.push([cx + 0.42 * cw, by, 0.6 * cw, st.bloom, FS[i % FS.length].color || 'pink', i]);
      }
      pops.forEach(p => LA.drawFern(ctx, p[0], p[1], p[2], p[3], mood, p[4], 1 + p[5]));
      [[0.25, 0.3], [0.7, 0.2]].forEach((b, k) => { ctx.save(); ctx.translate(gx0 + gw * b[0], gy0 - 40 - 30 * k); LA.drawButterfly(ctx, k ? 'blue' : 'red', 46, k * 2); ctx.restore(); });
      if (rows > 1) LA.drawGarland(ctx, rect.x + 10, rect.y - rect.roofH * 0.35, rect.x + rect.w - 10, rect.y - rect.roofH * 0.35, 0.7);
      ctx.fillStyle = 'rgba(60,70,50,0.55)'; ctx.beginPath(); ctx.ellipse(W > H ? 110 : 100, groundY - 60, 46, 60, 0, 0, Math.PI * 2); ctx.fill();   // Yuki stand-in
      return cv.toDataURL('image/png');
    }
    const S1 = [{ open: 0 }, { open: 1, light: 1, bloom: 1 }, { open: 0 }, { open: 0.2, glow: 1 }, { open: 1, droop: 1 }, { open: 0, squash: 0.1 },
      { open: 1, light: 1, bloom: 1 }, { open: 0 }, { open: 1 }];
    const trees = [
      { ice: '#DCEEF6', flag: '#E8735F', kind: 'blocks', seed: 11 },
      { kind: 'glacier', seed: 8 },
      { kind: 'igloo', seed: 5 },
      { rock: '#CDAE84', rockDark: '#9E7F5A', ledge: '#A88B6A', kind: 'mesa', seed: 3 }
    ];
    const grids = [[2, 2, 170], [4, 2, 140]];
    if (want('wall')) {
      for (let s = 0; s < 4; s++) grids.forEach((gd, k) => {
        out['wall_' + gd[0] + 'x' + gd[1] + '_' + LA.MOODS[s]] = scene(1556, 720, gd[0], gd[1], gd[2], trees[(s + k) % 4], s, S1);
      });
      const ports = [[720, 1556, 2, 3, 220], [720, 1556, 3, 4, 170]];
      for (let s = 0; s < 4; s += 3) ports.forEach((p, k) => {
        out['wall_port_' + p[2] + 'x' + p[3] + '_' + LA.MOODS[s]] = scene(p[0], p[1], p[2], p[3], p[4], trees[(s + k) % 4], s, S1);
      });
    }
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
  await page.addScriptTag({ path: path.join(ROOT, 'game', 'js', 'globe_art.js') });
  const spr = dataUrls(ITEMS, /^(animal|food|home)_.*\.svg$/), env = dataUrls(ENV, /^(far|mid|ground)_(sunny|breezy|rain|rainbow)\.svg$/);
  const t0 = Date.now();
  const out = await page.evaluate('(' + pageMain.toString() + ')(' + JSON.stringify(spr) + ',' + JSON.stringify(env) + ',' + JSON.stringify(ONLY) + ')');
  for (const k of Object.keys(out)) {
    const file = path.join(OUT, 'globe_' + k + '.png');
    fs.writeFileSync(file, Buffer.from(out[k].split(',')[1], 'base64'));
    console.log('wrote', path.relative(ROOT, file));
  }
  if (!ONLY || ONLY === 'fit') {
    // fit probe (visual QA): every face's farthest pixel from the dome centre, in units of w (target ≤ 0.35: inside the glass, R = 0.38)
    const fit = await page.evaluate(() => {
      const LA = window.YG.GlobeArt, W = 200, S = 300, rows = [];
      const faces = [...LA.THINGS.map(o => ({ kind: 'color', value: 'red', color: 'red', obj: o })),
        ...['circle', 'square', 'triangle', 'star', 'heart', 'rect'].map(s => ({ kind: 'shape', value: s, shape: s, color: 'blue' })),
        ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => ({ kind: 'dots', value: n, n })),
        { kind: 'number', value: 3, n: 3, text: '3' }, { kind: 'number', value: 10, n: 10, text: '10' }, { kind: 'letter', value: 'M', text: 'M' }, { kind: 'letter', value: 'Đ', text: 'Đ' },
        { kind: 'text', value: '7 + 8', text: '7 + 8' }, { kind: 'text', value: '12 − 5', text: '12 − 5' }, { kind: 'number', value: 7, n: 7, text: '7', parity: 'odd' },
        ...['bear', 'penguin', 'whale', 'owl', 'fish', 'bird'].map(a => ({ kind: 'animal', value: a, sprite: 'animal_' + a })),
        ...['cave', 'iceberg', 'sea', 'tree', 'lake', 'nest'].map(a => ({ kind: 'home', value: a, sprite: 'home_' + a }))];
      const G = LA.geometry(W, W);
      function render(face) {
        const cv = document.createElement('canvas'); cv.width = S; cv.height = S; const ctx = cv.getContext('2d');
        ctx.translate(S / 2, S / 2 - G.C.y);
        LA.drawFlower(ctx, W, W, face, 1, { shadow: false, sprite: (n, x, y, sz) => { const im = window.__imgs[n]; if (im) ctx.drawImage(im, x - sz / 2, y - sz / 2, sz, sz); } });
        return ctx.getImageData(0, 0, S, S).data;
      }
      const base = render(null);
      for (const f of faces) {
        const d = render(f); let far = 0, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
          const i = (y * S + x) * 4; if (Math.abs(d[i] - base[i]) + Math.abs(d[i + 1] - base[i + 1]) + Math.abs(d[i + 2] - base[i + 2]) < 40) continue;
          const lx = x - S / 2, ly = y - S / 2; far = Math.max(far, Math.hypot(lx, ly)); x0 = Math.min(x0, lx); x1 = Math.max(x1, lx); y0 = Math.min(y0, ly); y1 = Math.max(y1, ly);
        }
        rows.push((f.kind + ' ' + (f.obj || f.shape || f.text || f.n || f.value)).padEnd(16) + ' far ' + (far / W).toFixed(3) + (far / W > 0.35 ? ' !' : '  ') + ' size ' + ((x1 - x0) / W).toFixed(2) + '×' + ((y1 - y0) / W).toFixed(2));
      }
      return rows;
    });
    console.log('fit (open dome, units of w; farthest pixel from the dome centre, target ≤ 0.35 inside the glass R 0.38):\n  ' + fit.join('\n  '));
    // perf probe: 16 globes per frame (mixed states) at dpr 3 + one ice wall with its live glints
    const perf = await page.evaluate(() => {
      const LA = window.YG.GlobeArt, cv = document.createElement('canvas'); cv.width = 1170; cv.height = 2532;
      const ctx = cv.getContext('2d'); ctx.setTransform(3, 0, 0, 3, 0, 0);
      const f = { kind: 'color', value: 'red', color: 'red', obj: 'mitten' };
      const rect = { x: 10, y: 120, w: 370, h: 700, roofH: 33, pad: 26, cw: 110, rows: [0, 1, 2, 3].map(r => ({ y: 250 + r * 150, x0: 30, x1: 360 })) };
      function frame(t, allOpen) {
        ctx.clearRect(0, 0, 390, 844);
        LA.drawTree(ctx, rect, { seed: 3 }, { t, season: 1 });
        for (let i = 0; i < 16; i++) {
          ctx.save(); ctx.translate(55 + (i % 4) * 95, 195 + Math.floor(i / 4) * 150);
          const o = allOpen ? (t * 0.7 + i * 0.13) % 1.1 : (i % 4 === 0 ? 1 : 0);
          LA.drawFlower(ctx, 92, 92, f, o, { light: i % 4 === 0 ? 1 : 0, bloom: i % 4 === 0 ? 1 : 0, t, seed: i * 7 });
          ctx.restore();
        }
      }
      for (let k = 0; k < 10; k++) frame(k * 0.05, true);
      let t0 = performance.now(); for (let k = 0; k < 60; k++) frame(k * 0.016, true); const a = (performance.now() - t0) / 60;
      t0 = performance.now(); for (let k = 0; k < 60; k++) frame(k * 0.016, false); const b = (performance.now() - t0) / 60;
      return [a, b];
    });
    console.log('perf @dpr3 (desktop chromium): wall + 16 globes all mid-settle ≈', perf[0].toFixed(2), 'ms; typical (4 open, rest closed) ≈', perf[1].toFixed(2), 'ms; sheets in', Date.now() - t0, 'ms');
  }
  {
    // no memory cue: two closed globes (open 0, same t / seed) with different faces must be pixel-identical
    const same = await page.evaluate(() => {
      const LA = window.YG.GlobeArt, res = [];
      const fa = [{ kind: 'color', value: 'red', color: 'red', obj: 'mitten' }, { kind: 'animal', value: 'bear', sprite: 'animal_bear' }, { kind: 'text', value: '7 + 8', text: '7 + 8' }, { kind: 'dots', value: 9, n: 9, parity: 'odd' }];
      for (const o of [0, 0.2, 0.44]) for (const mood of [0, 2]) {
        const px = fa.map(f => { const cv = document.createElement('canvas'); cv.width = 260; cv.height = 260; const c = cv.getContext('2d'); c.setTransform(2, 0, 0, 2, 65, 65);
          LA.drawFlower(c, 130, 130, f, o, { t: 1.7, seed: 3, mood, glow: o === 0.2 ? 1 : 0, sprite: () => {} }); return cv.toDataURL(); });
        res.push(px.every(d => d === px[0]));
      }
      return res;
    });
    console.log('closed globes pixel-identical across faces (open 0 / 0.2 / 0.44 × sunny / rain):', same.join(' '));
    if (same.some(x => !x)) process.exitCode = 1;
  }
  console.log('sprites loaded:', Object.keys(spr).length, ' env layers:', Object.keys(env).length);
  if (errors.length) { console.error('page errors:\n' + errors.join('\n')); process.exitCode = 1; }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
