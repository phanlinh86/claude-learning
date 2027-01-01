#!/usr/bin/env node
// Contact sheets for FD.DoorArt (character artist B, Toto's Barn Doors) → docs/art/door_*.png
// Run from the game folder:  node tools/door_sheet.js [only-key-substring]
// Renders on the farm skies (DESIGN §6, + the env far/mid/ground_<mood>.svg layers when they exist): the door swing (open 0, 0.1,
// 0.2, 0.35, 0.5, 0.7, 1, 1.12) at 120 px (dpr 1, the honest size) and 3×, states (hint, match light, droop, rain, shiver, squash,
// pop-up grow, sunflower), every face kind in the open nook, things × colours at ≈ 60 px and 3×, drawFace tiles, butterflies,
// sunflower grow steps, the bunting, the star, and barn walls at 1556×720, 960×720 and 720×1556 in the four weathers. Also checks
// that shut / just-opening hatches with different faces are pixel-identical. Sheets are written at modest sizes (≤ ~300 KB).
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
  const LA = window.FD.DoorArt;
  const imgs = {}; window.__imgs = imgs;
  const all = Object.assign({}, SPR, ENVS);
  const loads = Object.keys(all).map(k => new Promise(res => { const im = new Image(); im.onload = () => { imgs[k] = im; res(); }; im.onerror = res; im.src = all[k]; }));
  function sprite(ctx) {
    return function (name, x, y, size) {
      const im = imgs[name];
      if (im) { ctx.drawImage(im, x - size / 2, y - size / 2, size, size); return; }
      ctx.beginPath(); ctx.arc(x, y, size * 0.4, 0, Math.PI * 2); ctx.fillStyle = '#C9B79C'; ctx.fill();
      ctx.fillStyle = '#3A3340'; ctx.font = '700 ' + Math.round(size * 0.15) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(name.replace(/^(animal|food|home)_/, ''), x, y);
    };
  }
  const SKY = [['#8FD0F0', '#E8F6E8'], ['#A6D8EE', '#EEF5E4'], ['#A3B8C2', '#D9E2DA'], ['#A2D8F2', '#F4F6E2']];
  const NAMES = LA.MOODS;
  function skyBg(ctx, W, H, mood, groundY, layers) {
    const s = SKY[mood || 0], g = ctx.createLinearGradient(0, 0, 0, groundY || H);
    g.addColorStop(0, s[0]); g.addColorStop(1, s[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (layers) {
      const n = NAMES[mood || 0];
      for (const L of ['far_', 'mid_']) { const im = imgs[L + n]; if (im) { const k = Math.max(W / im.width, (groundY || H) / im.height * 0.6); ctx.drawImage(im, 0, (groundY || H) - im.height * k, im.width * k, im.height * k); } }
      if (!imgs['far_' + n]) {   // stand-in green hills
        ctx.fillStyle = '#BFD9A8'; ctx.beginPath(); ctx.moveTo(0, H * 0.6);
        for (let x = 0; x <= W; x += W / 6) ctx.quadraticCurveTo(x + W / 12, H * 0.48, x + W / 6, H * 0.6);
        ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();
      }
    }
    if (groundY) {
      const im = imgs['ground_' + NAMES[mood || 0]];
      if (im) { const k = W / im.width; ctx.drawImage(im, 0, groundY - 30, W, im.height * k); }
      else { ctx.fillStyle = mood === 2 ? '#9DBE84' : '#A9CF8A'; ctx.fillRect(0, groundY, W, H - groundY); ctx.fillStyle = '#CFE6A8'; ctx.fillRect(0, groundY - 4, W, 8); }
    }
  }
  function sheet(W, H, dpr, mood, plain) {
    const cv = document.createElement('canvas'); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (plain) { ctx.fillStyle = plain; ctx.fillRect(0, 0, W, H); } else skyBg(ctx, W, H, mood || 0);
    return { cv, ctx };
  }
  function label(ctx, t, x, y, c) { ctx.fillStyle = c || '#3A3340'; ctx.font = '600 12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(t, x, y); }
  function wallBand(ctx, x, y, w, h) {   // a stand-in barn-red wall band + cream sill under single hatches (sill top at y)
    ctx.fillStyle = '#C25A4C'; ctx.fillRect(x - w / 2, y - h, w, h + 0.2 * w);
    ctx.strokeStyle = '#A34A3F'; ctx.lineWidth = 1.2;
    for (let xx = x - w / 2 + 12; xx < x + w / 2; xx += 22) { ctx.beginPath(); ctx.moveTo(xx, y - h); ctx.lineTo(xx, y + 0.2 * w); ctx.stroke(); }
    ctx.fillStyle = '#F3EAD6'; ctx.fillRect(x - w / 2, y - 3, w, 0.1 * w);
    ctx.strokeStyle = '#3A3340'; ctx.lineWidth = 1.5; ctx.strokeRect(x - w / 2, y - 3, w, 0.1 * w);
    ctx.fillStyle = '#8C5A44'; ctx.fillRect(x - w / 2 + 3, y - 3 + 0.1 * w, w - 6, 3);
  }
  const out = {};
  const want = k => !ONLY || k.indexOf(ONLY) >= 0;
  const FACE_A = [{ kind: 'color', value: 'red', color: 'red', obj: 'tractor' }, { kind: 'dots', value: 4, n: 4 }, { kind: 'animal', value: 'hen', sprite: 'animal_hen' }, { kind: 'shape', value: 'star', shape: 'star', color: 'yellow' }];

  return Promise.all(loads).then(() => {
    // 1. the door swing (each row in another weather)
    const OPENS = [0, 0.1, 0.2, 0.35, 0.5, 0.7, 1, 1.12];
    function seqSheet(dpr, key, cw, rowsN) {
      const gx = cw * 1.42, gy = cw * 1.55, F = FACE_A.slice(0, rowsN);
      const { cv, ctx } = sheet(20 + gx * OPENS.length, 10 + gy * F.length, dpr, 0);
      F.forEach((f, r) => {
        ctx.save(); ctx.beginPath(); ctx.rect(0, 10 + gy * r - 10, cv.width / dpr, gy); ctx.clip(); ctx.translate(0, 10 + gy * r - 10); skyBg(ctx, cv.width / dpr, gy, r); ctx.restore();
        OPENS.forEach((o, i) => {
          const x = 20 + gx * i + gx / 2 - 10, yb = 10 + gy * r + cw * 1.12;
          wallBand(ctx, x, yb, gx - 2, cw * 1.08);
          ctx.save(); ctx.translate(x, yb - cw / 2); LA.drawLeaf(ctx, cw, cw, f, o, { sprite: sprite(ctx), t: 1, season: r, seed: 7 }); ctx.restore();
          label(ctx, 'open ' + o, x, yb + 0.1 * cw + 16, '#FFFFFF');
        });
      });
      out[key] = cv;
    }
    if (want('seq')) { seqSheet(1, 'seq_120', 120, 2); seqSheet(2.5, 'seq_3x', 80, 1); }
    // 2. states
    if (want('states')) {
      const cw = 110, gx = 160, gy = 195;
      const F = { kind: 'shape', value: 'heart', shape: 'heart', color: 'pink' };
      const rows = [
        [['hint .2 glow', 0.2, { glow: 1, t: 0.3 }], ['hint shut glow', 0, { glow: 1 }], ['match light open', 1, { light: 1, t: 1 }], ['light shut', 0, { light: 1 }], ['rain shut', 0, { mood: 2 }], ['rain open', 1, { mood: 2 }], ['breezy open', 1, { mood: 1 }]],
        [['droop .5', 1, { droop: 0.5 }], ['droop 1', 1, { droop: 1 }], ['droop 1 shiver', 1, { droop: 1, wiggle: 0.05 }], ['squash .1', 0, { squash: 0.1 }], ['bounce 10', 1, { bounce: 10 }], ['rainbow .6', 0.6, { mood: 3 }], ['open .35', 0.35, {}]],
        [['grow .2', 0, { grow: 0.2 }], ['grow .6', 0, { grow: 0.6 }], ['grow 1.08', 0, { grow: 1.08 }], ...[0.3, 0.6, 0.9, 1.15].map(b => ['sunflower ' + b, 1, { light: Math.min(1, b), bloom: b, noFern: false, t: b * 3, fern: ['pink', 'blue', 'green', 'purple'][Math.round(b * 3) % 4] }])]
      ];
      const { cv, ctx } = sheet(20 + gx * 7, 20 + gy * 3, 1, 1);
      rows.forEach((row, r) => row.forEach((s, i) => {
        const x = 20 + gx * i + gx / 2 - 10, yb = 20 + gy * r + gy * 0.74;
        wallBand(ctx, x, yb, gx - 4, cw * 1.15);
        const o = Object.assign({ sprite: sprite(ctx), noFern: true }, s[2]);
        ctx.save(); ctx.translate(x, yb - cw / 2); LA.drawLeaf(ctx, cw, cw, F, s[1], o); ctx.restore();
        label(ctx, s[0], x, yb + 0.1 * cw + 16, '#FFFFFF');
      }));
      out.states = cv;
    }
    // 3. every face kind in the open nook
    const faces = [
      ...LA.THINGS.map((o, i) => ({ kind: 'color', value: ['red', 'blue', 'yellow', 'green', 'orange', 'purple'][i], color: ['red', 'blue', 'yellow', 'green', 'orange', 'purple'][i], obj: o })),
      { kind: 'color', value: 'pink', color: 'pink', obj: 'can' }, { kind: 'color', value: 'yellow', color: 'yellow', obj: 'tractor' },
      ...['circle', 'square', 'triangle', 'star', 'heart', 'rect'].map((s, i) => ({ kind: 'shape', value: s, shape: s, color: ['red', 'blue', 'green', 'yellow', 'pink', 'purple'][i] })),
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => ({ kind: 'dots', value: n, n })),
      { kind: 'number', value: 3, n: 3, text: '3' }, { kind: 'number', value: 10, n: 10, text: '10' },
      { kind: 'letter', value: 'A', text: 'A' }, { kind: 'letter', value: 'g', text: 'g' }, { kind: 'letter', value: 'Đ', text: 'Đ' },
      { kind: 'text', value: '7 + 8', text: '7 + 8' }, { kind: 'number', value: 7, n: 7, text: '7', parity: 'odd' }, { kind: 'dots', value: 4, n: 4, parity: 'even' },
      ...['cow', 'pig', 'hen', 'duck', 'dog', 'rabbit'].map(a => ({ kind: 'animal', value: a, sprite: 'animal_' + a })),
      ...['barn', 'mud', 'coop', 'pond', 'kennel', 'hutch'].map(a => ({ kind: 'home', value: a, sprite: 'home_' + a })),
      { kind: 'animal', value: 'hen', sprite: 'animal_hen', scale: 0.6 }
    ];
    function faceSheet(dpr, key, cols, cw, list) {
      const gx = cw * 1.12, gy = cw * 1.3, rows = Math.ceil(list.length / cols);
      const { cv, ctx } = sheet(20 + gx * cols, 20 + gy * rows, dpr, 0, '#C25A4C');
      list.forEach((f, i) => {
        const x = 20 + gx * (i % cols) + gx / 2 - 10, yb = 20 + gy * Math.floor(i / cols) + gy * 0.8;
        ctx.save(); ctx.translate(x, yb - cw / 2);
        LA.drawLeaf(ctx, cw, cw, f, 1, { sprite: sprite(ctx), shadow: false });
        ctx.restore();
        label(ctx, f.kind + ' ' + (f.obj || f.shape || f.text || f.value) + (f.parity ? ' ' + f.parity : '') + (f.scale ? ' ×' + f.scale : ''), x, yb + 14, '#FFFFFF');
      });
      out[key] = cv;
    }
    if (want('faces')) { faceSheet(1, 'faces_96', 11, 96, faces); faceSheet(2.5, 'faces_3x', 6, 90, faces.slice(0, 6).concat(faces.slice(-13, -7))); }
    // 4. things × colours at ≈ 60 px (in-game picture size) and 3×, on the nook colour
    if (want('things')) {
      const cols = Object.keys(LA.COLORS);
      [[1, 'things_60', 60, 74], [2.2, 'things_3x', 60, 74]].forEach(([dpr, key, sz, g]) => {
        const { cv, ctx } = sheet(20 + g * cols.length, 20 + g * LA.THINGS.length, dpr, 0, LA.NOOK.in0);
        const gr = ctx.createLinearGradient(0, 0, 0, cv.height / dpr); gr.addColorStop(0, LA.NOOK.in0); gr.addColorStop(1, LA.NOOK.in1); ctx.fillStyle = gr; ctx.fillRect(0, 0, cv.width, cv.height);
        LA.THINGS.forEach((t, r) => cols.forEach((c, i) => { ctx.save(); ctx.translate(20 + g * i + g / 2 - 10, 20 + g * r + g / 2 - 10); LA.drawThing(ctx, t, c, sz); ctx.restore(); }));
        out[key] = cv;
      });
    }
    // 5. sunflowers, butterflies, tiles, bunting, star
    if (want('misc')) {
      const { cv, ctx } = sheet(980, 560, 1, 0);
      ctx.fillStyle = '#C25A4C'; ctx.fillRect(0, 150, 980, 120); ctx.fillStyle = '#F3EAD6'; ctx.fillRect(0, 250, 980, 14); ctx.strokeStyle = '#3A3340'; ctx.strokeRect(0, 250, 980, 14);
      [0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 1, 1.1, 1.2].forEach((b, i) => { LA.drawFern(ctx, 50 + i * 100, 250, 90, b, 0, ['pink', 'blue', 'yellow', 'green', 'purple', 'red', 'orange', 'blue', 'red'][i], 0.5 + i); label(ctx, 'sunflower ' + b, 50 + i * 100, 282); });
      ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'].forEach((c, i) => {
        [0, 1.6, 3.1].forEach((ph, j) => { ctx.save(); ctx.translate(40 + i * 90 + j * 0, 40 + j * 38); if (j) ctx.translate(j * 24 - 24, 0); LA.drawButterfly(ctx, c, j === 0 ? 56 : 30, ph); ctx.restore(); });
      });
      ctx.save(); ctx.translate(880, 70); LA.drawButterfly(ctx, 'pink', 110, 0.4); ctx.restore();
      [{ kind: 'home', value: 'coop', sprite: 'home_coop' }, { kind: 'color', value: 'red', color: 'red', obj: 'tractor' },
        { kind: 'shape', value: 'triangle', shape: 'triangle', color: 'green' }, { kind: 'number', value: 8, n: 8, text: '8', parity: 'even' }].forEach((t, i) => {
        ctx.save(); ctx.translate(80 + i * 140, 390); LA.drawFace(ctx, 120, 120, t, { sprite: sprite(ctx), glow: i === 0 ? 0.8 : 0 }); ctx.restore();
      });
      ctx.save(); ctx.translate(680, 390); LA.drawStar(ctx, 70, '3'); ctx.restore();
      LA.drawGarland(ctx, 20, 490, 960, 485, 0.6);
      out.misc = cv;
    }
    // 6. composed barn walls
    const FS = [
      { kind: 'color', value: 'red', color: 'red', obj: 'tractor' }, { kind: 'color', value: 'blue', color: 'blue', obj: 'can' },
      { kind: 'shape', value: 'heart', shape: 'heart', color: 'pink' }, { kind: 'dots', value: 3, n: 3 },
      { kind: 'animal', value: 'hen', sprite: 'animal_hen' }, { kind: 'home', value: 'coop', sprite: 'home_coop' },
      { kind: 'number', value: 5, n: 5, text: '5' }, { kind: 'color', value: 'yellow', color: 'yellow', obj: 'boot' }
    ];
    function scene(W, H, cols, rows, cw, tree, mood, states) {
      const { cv, ctx } = sheet(W, H, 1, mood);
      const groundY = H - 90;
      skyBg(ctx, W, H, mood, groundY, true);
      const gapx = Math.max(18, 0.16 * cw), gapy = Math.max(30, 0.26 * cw), pad = Math.max(26, 0.22 * cw);
      const gw = cols * cw + (cols - 1) * gapx, gh = rows * cw + (rows - 1) * gapy;
      const gx0 = W > H ? Math.round(W * 0.56 - gw / 2) : Math.round((W - gw) / 2), gy0 = W > H ? Math.round(Math.max(110, groundY - 40 - gh)) : Math.round(Math.max(pad + 0.3 * cw + 180, Math.min(0.3 * H, groundY - 40 - gh)));
      const over = Math.min(0.3 * cw, pad), rect = { x: gx0 - pad, y: gy0 - pad, w: gw + 2 * pad, h: groundY + 4 - (gy0 - pad), roofH: 0.3 * cw, pad, cw, rows: [] };
      for (let r = 0; r < rows; r++) rect.rows.push({ y: gy0 + r * (cw + gapy) + cw, x0: gx0 - over, x1: gx0 + gw + over });
      LA.drawTree(ctx, rect, tree, { t: 0.8, season: mood });
      let i = 0;
      const pops = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++, i++) {
        const R0 = rect.rows[r], cx = gx0 + c * (cw + gapx) + cw / 2, by = LA.vineY(R0, cx);
        const st = states[i % states.length], hop = st.hop || 0;
        ctx.save(); ctx.translate(cx, by - hop); ctx.translate(0, -cw / 2);
        LA.drawLeaf(ctx, cw, cw, FS[i % FS.length], st.open, { noFern: true, light: st.light || 0, glow: st.glow || 0, droop: st.droop || 0, squash: st.squash || 0, lift: hop / (0.16 * cw), season: mood, sprite: sprite(ctx), t: 1.3, seed: i * 13 });
        ctx.restore();
        if (st.bloom) pops.push([cx + 0.36 * cw, by, 0.5 * cw, st.bloom, FS[i % FS.length].color || 'pink', i]);
      }
      pops.forEach(p => LA.drawFern(ctx, p[0], p[1], p[2], p[3], mood, p[4], 1 + p[5]));
      [[0.25, 0.3], [0.7, 0.2]].forEach((b, k) => { ctx.save(); ctx.translate(gx0 + gw * b[0], gy0 - 60 - 30 * k); LA.drawButterfly(ctx, k ? 'blue' : 'red', 46, k * 2); ctx.restore(); });
      if (rows > 1) LA.drawGarland(ctx, rect.x + 10, rect.y - rect.roofH * 0.35, rect.x + rect.w - 10, rect.y - rect.roofH * 0.35, 0.7);
      ctx.fillStyle = 'rgba(80,90,110,0.55)'; ctx.beginPath(); ctx.ellipse(W > H ? 110 : 100, groundY - 60, 46, 60, 0, 0, Math.PI * 2); ctx.fill();   // Toto stand-in
      return cv;
    }
    const S1 = [{ open: 0 }, { open: 1, light: 1, bloom: 1 }, { open: 0 }, { open: 0.2, glow: 1 }, { open: 1, droop: 1 }, { open: 0, squash: 0.1 },
      { open: 1, light: 1, bloom: 1 }, { open: 0 }, { open: 1.08 }];
    const trees = [{ flag: '#E8735F', kind: 'planks', seed: 11 }, { kind: 'boards', seed: 8 }, { kind: 'wide', seed: 5 }, { rock: '#CDAE84', rockDark: '#9E7F5A', ledge: '#A88B6A', kind: 'mesa', seed: 3 }];
    if (want('wall')) {
      for (let s = 0; s < 4; s++) out['wall_1556_' + LA.MOODS[s]] = scene(1556, 720, 4, 2, 140, trees[s], s, S1);
      out.wall_960_sunny = scene(960, 720, 3, 2, 150, trees[1], 0, S1);
      out.wall_960_rain = scene(960, 720, 4, 3, 112, trees[2], 2, S1);
      out.wall_port_sunny = scene(720, 1556, 3, 4, 170, trees[0], 0, S1);
      out.wall_port_rainbow = scene(720, 1556, 2, 3, 220, trees[3], 3, S1);
    }
    // encode: PNG, but fall back to a smaller scale if a sheet is too big
    const enc = {};
    for (const k of Object.keys(out)) enc[k] = out[k].toDataURL('image/png');
    return enc;
  });
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.setContent('<!doctype html><html><body style="margin:0"></body></html>');
    await page.addScriptTag({ path: path.join(ROOT, 'game', 'js', 'door_art.js') });
    const spr = dataUrls(ITEMS, /^(animal|food|home)_.*\.svg$/), env = dataUrls(ENV, /^(far|mid|ground)_(sunny|breezy|rain|rainbow)\.svg$/);
    const t0 = Date.now();
    const out = await page.evaluate('(' + pageMain.toString() + ')(' + JSON.stringify(spr) + ',' + JSON.stringify(env) + ',' + JSON.stringify(ONLY) + ')');
    const big = [];
    for (const k of Object.keys(out)) {
      const file = path.join(OUT, 'door_' + k + '.png'), buf = Buffer.from(out[k].split(',')[1], 'base64');
      fs.writeFileSync(file, buf);
      if (buf.length > 240 * 1024) big.push(file);
    }
    // keep the sheets small (≤ ~300 KB): quantise the big ones to a 256-colour palette with python3 + Pillow when available
    if (big.length) {
      const py = 'import sys\nfrom PIL import Image\nfor f in sys.argv[1:]:\n    im = Image.open(f).convert("RGB")\n    im.quantize(colors=256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(f, optimize=True)\n';
      const r = require('child_process').spawnSync('python3', ['-c', py].concat(big), { encoding: 'utf8' });
      if (r.status !== 0) console.log('(no palette quantisation: ' + String(r.stderr || r.error).split('\n').slice(-2).join(' ') + ')');
    }
    for (const k of Object.keys(out)) { const file = path.join(OUT, 'door_' + k + '.png'); console.log('wrote', path.relative(ROOT, file), Math.round(fs.statSync(file).size / 1024) + ' KB'); }
    if (!ONLY || ONLY === 'fit') {
      // fit probe: every face's bounding box inside the nook opening (units of w; the opening is ±0.36·w, −0.265…+0.415·h)
      const fit = await page.evaluate(() => {
        const LA = window.FD.DoorArt, W = 200, S = 300, rows = [], G = LA.geometry(W, W);
        const faces = [...LA.THINGS.map(o => ({ kind: 'color', value: 'red', color: 'red', obj: o })),
          ...['circle', 'square', 'triangle', 'star', 'heart', 'rect'].map(s => ({ kind: 'shape', value: s, shape: s, color: 'blue' })),
          ...[1, 5, 6, 7, 10, 12].map(n => ({ kind: 'dots', value: n, n })),
          { kind: 'number', value: 10, n: 10, text: '10' }, { kind: 'letter', value: 'M', text: 'M' }, { kind: 'text', value: '12 − 5', text: '12 − 5' }, { kind: 'number', value: 7, n: 7, text: '7', parity: 'odd' }];
        function render(face) {
          const cv = document.createElement('canvas'); cv.width = S; cv.height = S; const ctx = cv.getContext('2d');
          ctx.translate(S / 2, S / 2);
          ctx.beginPath(); ctx.rect(-W / 2, -W / 2, W, W); ctx.clip();
          LA.drawLeaf(ctx, W, W, face, 1, { shadow: false });
          return ctx.getImageData(0, 0, S, S).data;
        }
        const base = render(null);
        for (const f of faces) {
          const d = render(f); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
          for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
            const i = (y * S + x) * 4; if (Math.abs(d[i] - base[i]) + Math.abs(d[i + 1] - base[i + 1]) + Math.abs(d[i + 2] - base[i + 2]) < 40) continue;
            const lx = x - S / 2, ly = y - S / 2; x0 = Math.min(x0, lx); x1 = Math.max(x1, lx); y0 = Math.min(y0, ly); y1 = Math.max(y1, ly);
          }
          const inside = x0 >= G.opening.x - 1 && x1 <= G.opening.x + G.opening.w + 1 && y0 >= G.opening.top - 1 && y1 <= G.opening.bottom + 1;
          rows.push((f.kind + ' ' + (f.obj || f.shape || f.text || f.n || f.value)).padEnd(14) + ' x ' + (x0 / W).toFixed(2) + '…' + (x1 / W).toFixed(2) + ' y ' + (y0 / W).toFixed(2) + '…' + (y1 / W).toFixed(2) + (inside ? '' : ' !'));
        }
        return rows;
      });
      console.log('fit (open nook, units of w):\n  ' + fit.join('\n  '));
      // perf probe: 16 hatches per frame (mixed states) at dpr 3 + one barn wall with its live glints
      const perf = await page.evaluate(() => {
        const LA = window.FD.DoorArt, cv = document.createElement('canvas'); cv.width = 1170; cv.height = 2532;
        const ctx = cv.getContext('2d'); ctx.setTransform(3, 0, 0, 3, 0, 0);
        const f = { kind: 'color', value: 'red', color: 'red', obj: 'tractor' };
        const rect = { x: 10, y: 120, w: 370, h: 700, roofH: 33, pad: 26, cw: 110, rows: [0, 1, 2, 3].map(r => ({ y: 250 + r * 150, x0: 30, x1: 360 })) };
        function frame(t, allOpen) {
          ctx.clearRect(0, 0, 390, 844);
          LA.drawTree(ctx, rect, { seed: 3 }, { t, season: 1 });
          for (let i = 0; i < 16; i++) {
            ctx.save(); ctx.translate(55 + (i % 4) * 95, 195 + Math.floor(i / 4) * 150);
            const o = allOpen ? (t * 0.7 + i * 0.13) % 1.1 : (i % 4 === 0 ? 1 : 0);
            LA.drawLeaf(ctx, 92, 92, f, o, { light: i % 4 === 0 ? 1 : 0, bloom: i % 4 === 0 ? 1 : 0, t, seed: i * 7 });
            ctx.restore();
          }
        }
        for (let k = 0; k < 10; k++) frame(k * 0.05, true);
        let t0 = performance.now(); for (let k = 0; k < 60; k++) frame(k * 0.016, true); const a = (performance.now() - t0) / 60;
        t0 = performance.now(); for (let k = 0; k < 60; k++) frame(k * 0.016, false); const b = (performance.now() - t0) / 60;
        return [a, b];
      });
      console.log('perf @dpr3 (desktop chromium): wall + 16 hatches all swinging ≈', perf[0].toFixed(2), 'ms; typical (4 open, rest shut) ≈', perf[1].toFixed(2), 'ms; sheets in', Date.now() - t0, 'ms');
    }
    {
      // no memory cue: shut / just-opening hatches (same t / seed) with different faces must be pixel-identical
      const same = await page.evaluate(() => {
        const LA = window.FD.DoorArt, res = [];
        const fa = [{ kind: 'color', value: 'red', color: 'red', obj: 'tractor' }, { kind: 'animal', value: 'hen', sprite: 'animal_hen' }, { kind: 'text', value: '7 + 8', text: '7 + 8' }, { kind: 'dots', value: 9, n: 9, parity: 'odd' }];
        for (const o of [0, 0.2, 0.34]) for (const mood of [0, 2]) {
          const px = fa.map(f => { const cv = document.createElement('canvas'); cv.width = 260; cv.height = 260; const c = cv.getContext('2d'); c.setTransform(2, 0, 0, 2, 65, 65);
            LA.drawLeaf(c, 130, 130, f, o, { t: 1.7, seed: 3, mood, glow: o === 0.2 ? 1 : 0, sprite: () => {} }); return cv.toDataURL(); });
          res.push(px.every(d => d === px[0]));
        }
        return res;
      });
      console.log('shut hatches pixel-identical across faces (open 0 / 0.2 / 0.34 × sunny / rain):', same.join(' '));
      if (same.some(x => !x)) process.exitCode = 1;
    }
    console.log('sprites loaded:', Object.keys(spr).length, ' env layers:', Object.keys(env).length);
    if (errors.length) { console.error('page errors:\n' + errors.join('\n')); process.exitCode = 1; }
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
