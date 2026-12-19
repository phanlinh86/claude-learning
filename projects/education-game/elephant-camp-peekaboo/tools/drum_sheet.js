// Nunu's Camp Peekaboo — contact sheets for CP.DrumArt (game/js/drum_art.js) → docs/art/drum_*.png
// Usage: node tools/drum_sheet.js [sheet ...]     (default: all)
//   drum_peekers_<bg>.png  every kind × colour / shape / n 1–12 / animal / glyph at in-game size (item 100 px, hole w 130)
//                          standing UP in a hole (back → clip y < pad + 0.11 w → peeker → front, as render.js), on light,
//                          grass #9DBB7A, autumn #E8C48F and snow #EEF3F8; beanie cells show the answer-colour share (≥ 45 %)
//   drum_<group>_3x.png    beanies, shapes, dots, animals, glyphs at 3× (300 px), backgrounds cycling light/grass/autumn/snow
//   drum_faces.png         every face (idle, blink, look ±1, peek, boo, giggle, yay) + states (ring, glow, sq, wobble, count, sing, dim)
//   drum_holes_<bg>.png    holes kind 0..3 × season 0..3 with a peeker at up 0 / 0.4 / 1, + dent / tilt / pop / glow / sparkle /
//                          alpha / drawCushion; red dashes = the renderer's clip line. Also a coverage test (magenta check).
//   drum_scene_<bg>.png    bunting (sag, lit 0 / .25 / .5 / .75 / 1, colours + gold, flash, swing, poles), dinner triangle
//                          (ring, tilt), paint stars, fireflies, ghost hand, Talk-time icons, number card
// Prints: colour share per beanie colour and the hole-front coverage result (exit 1 if any hole lets the peeker through).
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs/art');
const ART = fs.readFileSync(path.join(ROOT, 'game/js/drum_art.js'), 'utf8');

function pageSheet(name) {
  const A = window.CP.DrumArt;
  const COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
  const BG = { light: { bg: '#FBF8F2', ink: '#4A4237', season: 1 }, grass: { bg: '#9DBB7A', ink: '#2F3A22', season: 1 },
    autumn: { bg: '#E8C48F', ink: '#4A3420', season: 2 }, snow: { bg: '#EEF3F8', ink: '#3A4658', season: 3 } };
  const BGS = ['light', 'grass', 'autumn', 'snow'];
  const cv = document.createElement('canvas'), g = cv.getContext('2d');
  const report = {};
  function size(w, h, bg) { cv.width = w; cv.height = h; g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  function label(t, x, y, s, col) { g.save(); g.font = '700 ' + (s || 12) + 'px system-ui, sans-serif'; g.fillStyle = col; g.textAlign = 'center'; g.fillText(t, x, y); g.restore(); }
  function drum(t, x, y, sz, opt) { g.save(); g.translate(x, y); A.drawDrum(g, t, sz, opt || {}); g.restore(); }
  const G = {
    beanies: COLORS.map(c => ({ kind: 'drum', color: c })).concat([{ kind: 'big' }]),
    shapes: A.SHAPES.map((s, i) => ({ kind: 'shape', shape: s, color: COLORS[i % 7] })),
    shapesY: A.SHAPES.map(s => ({ kind: 'shape', shape: s, color: 'yellow' })),
    dots: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => ({ kind: 'dots', n })),
    animals: A.ANIMALS.map(a => ({ kind: 'animal', animal: a })),
    glyphs: ['A', 'B', 'M', 'g', 'Đ', '7', '12', 'W'].map((t, i) => ({ kind: 'glyph', text: t, color: i % 3 === 2 ? undefined : COLORS[i % 7] }))
  };
  const lab = t => t.kind === 'drum' ? t.color + ' hat' : t.kind === 'shape' ? t.shape + ' ' + t.color : t.kind === 'big' ? 'big' :
    t.kind === 'dots' ? t.n + ' acorns' : t.animal || ('"' + t.text + '" ' + (t.color || 'slate'));

  /** simulate the renderer: back → clip at pad + 0.11 w → peeker → front. up 1 = fully up (anchor 0.16 bh below the pad) */
  function holeWithPeeker(x, padY, w, kind, season, thing, sz, up, opt, peekOpt, showClip) {
    opt = opt || {};
    const b = thing ? A.bodyBox(thing, sz) : { h: sz }, hide = 0.84 * b.h + 0.11 * w + 6, y = padY + (1 - up) * hide + 0.16 * b.h - (opt.hop || 0);
    const o = Object.assign({ kind, season }, opt);
    A.drawPot(g, x, padY, w, Object.assign({}, o, { part: 'back' }));
    if (thing) { g.save(); g.beginPath(); g.rect(x - w * 2, padY - 2000, w * 4, 2000 + 0.11 * w); g.clip(); drum(thing, x, y, sz, peekOpt || {}); g.restore(); }
    A.drawPot(g, x, padY, w, Object.assign({}, o, { part: 'front' }));
    if (showClip) { g.save(); g.strokeStyle = 'rgba(230,30,30,0.6)'; g.lineWidth = 1; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(x - w * 0.62, padY + 0.11 * w); g.lineTo(x + w * 0.62, padY + 0.11 * w); g.stroke(); g.restore(); }
  }
  /** share of the visible (above the clip line) peeker pixels that are in the answer colour family */
  function colourShare(thing) {
    const c = A.pal(thing.color); if (!c) return null;
    const S = 200, cw = document.createElement('canvas'); cw.width = S + 40; cw.height = S + 40; const x = cw.getContext('2d');
    x.save(); x.beginPath(); x.rect(0, 0, cw.width, 20 + S - 0.16 * S + 0.11 * 1.3 * S); x.clip();
    x.translate(cw.width / 2, 20 + S); A.drawDrum(x, thing, S, {}); x.restore();
    const d = x.getImageData(0, 0, cw.width, cw.height).data;
    const hx = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
    const P0 = hx(c.base), P1 = hx(c.dark), P2 = hx(c.light), P3 = P1.map(v => Math.round(v * 0.72));
    const segD = (p, a, b) => { const ab = [0, 1, 2].map(i => b[i] - a[i]), ap = [0, 1, 2].map(i => p[i] - a[i]); let t = (ab[0] * ap[0] + ab[1] * ap[1] + ab[2] * ap[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1); t = Math.max(0, Math.min(1, t)); return Math.hypot(...[0, 1, 2].map(i => p[i] - a[i] - ab[i] * t)); };
    let all = 0, col = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 200) continue; all++;
      const p = [d[i], d[i + 1], d[i + 2]];
      if (Math.min(segD(p, P0, P1), segD(p, P0, P2), segD(p, P1, P3)) < 34) col++;   // base–dark–outline and base–light
    }
    return col / all;
  }
  /** coverage: paint a magenta slab where the peeker could be (clip region) between back and front, count magenta below the arc */
  function coverage(kind, season) {
    const W = 260, cw = document.createElement('canvas'); cw.width = 400; cw.height = 400; const x = cw.getContext('2d');
    const px = 200, py = 200, H = A.HOLES[kind];
    A.drawPot(x, px, py, W, { kind, season, part: 'back' });
    x.save(); x.beginPath(); x.rect(0, 0, 400, py + 0.11 * W); x.clip(); x.fillStyle = '#FF00FF'; x.fillRect(px - 0.46 * W, 0, 0.92 * W, 400); x.restore();
    A.drawPot(x, px, py, W, { kind, season, part: 'front' });
    const d = x.getImageData(0, 0, 400, 400).data; let bad = 0;
    for (let yy = py; yy < py + 0.13 * W; yy++) for (let xx = Math.round(px - 0.44 * W); xx <= px + 0.44 * W; xx++) {
      const u = (xx - px) / (H.orx * W / 100), arc = Math.abs(u) < 1 ? py + (H.ory * W / 100) * Math.sqrt(1 - u * u) : py;
      if (yy < arc + 1.5) continue;
      const i = (yy * 400 + xx) * 4;
      if (d[i] > 200 && d[i + 1] < 90 && d[i + 2] > 200) bad++;
    }
    return bad;
  }

  if (/^peekers_/.test(name)) {
    const key = name.slice(8), B = BG[key], rows = ['beanies', 'shapes', 'shapesY', 'dots', 'animals', 'glyphs'], cw = 150, chh = 200, cols = 8;
    const cells = []; rows.forEach(r => { G[r].forEach(t => cells.push(t)); while (cells.length % cols) cells.push(null); });
    size(cw * cols, chh * (cells.length / cols) + 10, B.bg);
    cells.forEach((t, i) => {
      if (!t) return;
      const x = cw * (i % cols) + cw / 2, pad = chh * Math.floor(i / cols) + 128;
      holeWithPeeker(x, pad, 130, i % 4, B.season, t, 100, 1, { t: 1 }, { count: -1, look: 0 });
      let l = lab(t);
      if (t.kind === 'drum') { const sh = colourShare(t); report[t.color] = sh; l += ' ' + Math.round(sh * 100) + '%'; }
      label(l, x, pad + 70, 12, B.ink);
    });
  } else if (/_3x$/.test(name)) {
    const list = G[name.replace('_3x', '')], S = 300, cw = 360, chh = 420, cols = 4;
    size(cw * cols, chh * Math.ceil(list.length / cols), BG.light.bg);
    list.forEach((t, i) => {
      const B = BG[BGS[i % 4]], x0 = cw * (i % cols), y0 = chh * Math.floor(i / cols);
      g.fillStyle = B.bg; g.fillRect(x0, y0, cw, chh);
      const x = x0 + cw / 2, pad = y0 + 335;
      holeWithPeeker(x, pad, 390, i % 4, B.season, t, S, 1, { t: 1 }, { look: 0 });
      label(lab(t), x, y0 + chh - 6, 15, B.ink);
    });
  } else if (name === 'faces') {
    const subj = [{ kind: 'drum', color: 'red' }, { kind: 'drum', color: 'yellow' }, { kind: 'shape', shape: 'star', color: 'purple' }, { kind: 'dots', n: 3 },
      { kind: 'animal', animal: 'owl' }, { kind: 'animal', animal: 'wolf' }, { kind: 'animal', animal: 'goat' }, { kind: 'animal', animal: 'bee' }];
    const F = [['idle', {}], ['blink .5', { blink: 0.5 }], ['blink 1', { blink: 1 }], ['look −1', { look: -1 }], ['look +1', { look: 1 }],
      ['peek', { face: 'peek', look: 0.6 }], ['boo', { face: 'boo' }], ['giggle', { face: 'giggle' }], ['yay', { face: 'yay' }]];
    const cw = 170, chh = 190; size(cw * F.length, chh * subj.length + 40 + chh * 2, BG.grass.bg);
    F.forEach((f, j) => label(f[0], cw * j + cw / 2, 22, 14, BG.grass.ink));
    subj.forEach((t, i) => F.forEach((f, j) => drum(t, cw * j + cw / 2, 40 + chh * i + 175, 160, f[1])));
    const ST = [['ring 1', { ring: 1 }], ['ring .5', { ring: 0.5 }], ['ring .5 dull', { ring: 0.5, dull: 1 }], ['glow 1', { glow: 1 }], ['sq .8', { sq: 0.8 }],
      ['sq 1.15', { sq: 1.15 }], ['wobble +', { skin: 1, skinPh: 1.57 }], ['wobble −', { skin: 1, skinPh: -1.57 }], ['dim', { dim: 1 }]];
    const y0 = 40 + chh * subj.length;
    ST.forEach((f, j) => { const x = cw * j + cw / 2; drum({ kind: 'drum', color: 'blue' }, x, y0 + 170, 140, f[1]); label(f[0], x, y0 + 186, 13, BG.grass.ink); });
    const ST2 = [['count 0', { kind: 'dots', n: 5 }, { count: 0 }], ['count 3', { kind: 'dots', n: 5 }, { count: 3 }], ['count 5', { kind: 'dots', n: 5 }, { count: 5 }],
      ['count 4 of 9', { kind: 'dots', n: 9 }, { count: 4 }], ['sing frog', { kind: 'animal', animal: 'frog' }, { sing: 1 }], ['sing duck', { kind: 'animal', animal: 'duck' }, { sing: 1 }],
      ['bear boo', { kind: 'animal', animal: 'bear' }, { face: 'boo' }], ['mouse giggle', { kind: 'animal', animal: 'mouse' }, { face: 'giggle' }], ['heart yay', { kind: 'shape', shape: 'heart', color: 'pink' }, { face: 'yay', ring: 0.6 }]];
    ST2.forEach((f, j) => { const x = cw * j + cw / 2; drum(f[1], x, y0 + chh + 170, 140, f[2]); label(f[0], x, y0 + chh + 186, 13, BG.grass.ink); });
  } else if (/^holes_/.test(name)) {
    const B = BG[name.slice(6)], W = 130, SZ = 100, cw = 190, chh = 215;
    const peekers = [{ kind: 'drum', color: 'red' }, { kind: 'animal', animal: 'owl' }, { kind: 'shape', shape: 'star', color: 'yellow' }, { kind: 'dots', n: 4 }];
    const ups = [[0, 'up 0'], [0.4, 'up .4 (peek)'], [1, 'up 1']];
    // rows: kind; columns: season 0..3 × (up 1), then up 0 / up .4 for this bg's season
    const COLS = [0, 1, 2, 3].map(s => ({ s, u: 1, l: A.SEASONS[s] })).concat([{ s: B.season, u: 0, l: 'up 0' }, { s: B.season, u: 0.4, l: 'up .4 peek' }]);
    size(cw * COLS.length, chh * 4 + 30 + chh * 2, B.bg);
    for (let k = 0; k < 4; k++) COLS.forEach((cc, j) => {
      const x = cw * j + cw / 2, pad = chh * k + 135;
      holeWithPeeker(x, pad, W, k, cc.s, peekers[k], SZ, cc.u, { t: 1 }, { face: cc.u < 0.5 ? 'peek' : 'idle', look: 0.5 }, true);
      label(A.HOLES[k].name + ' · ' + cc.l, x, chh * k + 205, 12, B.ink);
    });
    const y0 = chh * 4 + 30;
    const S = [['dent 1', { dent: 1 }], ['tilt .12', { tilt: 0.12 }], ['pop .5', { pop: 0.5 }], ['pop 1.15', { pop: 1.15 }], ['glow 1 (hidden)', { glow: 1 }], ['sparkle 1', { sparkle: 1, t: 0.3 }]];
    S.forEach((s, j) => { const x = cw * j + cw / 2; holeWithPeeker(x, y0 + 135, W, j % 4, B.season, { kind: 'animal', animal: A.ANIMALS[j] }, SZ, j === 4 ? 0 : 1, s[1], { face: 'idle' }); label(s[0], x, y0 + 205, 12, B.ink); });
    const S2 = [['alpha .5', { alpha: 0.5 }], ['drawCushion log', null], ['leap hop 60', { hop: 60 }], ['wobble', {}], ['empty den', 'empty'], ['empty burrow', 'empty0']];
    S2.forEach((s, j) => {
      const x = cw * j + cw / 2, pad = y0 + chh + 135;
      if (!s[1]) A.drawCushion(g, x, pad, W, { kind: 2, season: B.season });
      else if (s[1] === 'empty') holeWithPeeker(x, pad, W, 3, B.season, null, SZ, 0, {});
      else if (s[1] === 'empty0') holeWithPeeker(x, pad, W, 0, B.season, null, SZ, 0, {});
      else if (j === 3) holeWithPeeker(x, pad, W, 1, B.season, { kind: 'drum', color: 'green' }, SZ, 1, {}, { skin: 1, skinPh: 1.57, sq: 0.8 });
      else holeWithPeeker(x, pad, W, j % 4, B.season, { kind: 'shape', shape: 'rect', color: 'orange' }, SZ, 1, s[1], { face: 'yay' });
      label(s[0], x, pad + 70, 12, B.ink);
    });
    const cov = {}; for (let k = 0; k < 4; k++) for (let s = 0; s < 4; s++) cov[k + '/' + s] = coverage(k, s);
    report.coverage = cov;
  } else if (/^scene_/.test(name)) {
    const B = BG[name.slice(6)], Wd = 1400, Ht = 620; size(Wd, Ht, B.bg);
    const gl = { x0: 40, x1: 1360, y: 46, sag: 60 };
    const lits = [0, 0.25, 0.5, 0.75, 1, 1, 1, 1, 1, 1, 1, 1, 0.5];
    const cols = [null, 'red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink', null, 'red', 'blue', 'green', 'yellow'];
    const lan = lits.map((l, i) => { const x = 110 + i * 98; return { x, y: A.ropeY(gl, x), lit: l, color: cols[i], swing: i === 9 ? 0.25 : 0, flash: i === 10 ? 1 : 0 }; });
    A.drawGarland(g, gl, lan, { t: 1, wind: B.season === 2 ? 0.5 : 0.1 });
    lits.forEach((l, i) => label('lit ' + l + ' ' + (cols[i] || 'gold'), lan[i].x, lan[i].y + 76, 11, B.ink));
    // flat bunting with k 0.8 (title / done screens: sag 0)
    const gl2 = { x0: 640, x1: 1340, y: 220, sag: 0, k: 0.8, poles: false };
    A.drawGarland(g, gl2, ['red', 'yellow', null, null, 'blue'].map((c, i) => ({ x: 690 + i * 140, y: 220, lit: c ? 1 : 0, color: c })), { t: 2 });
    // triangles (box 120×140 dashed)
    [[0, 0], [0.6, 0.18], [1, -0.25]].forEach((r, j) => {
      const x = 90 + j * 150, y = Ht - 60;
      g.save(); g.strokeStyle = 'rgba(80,120,200,0.5)'; g.setLineDash([4, 4]); g.strokeRect(x - 60, y - 140, 120, 140); g.restore();
      A.drawCymbal(g, { x, y, s: 1 }, { ring: r[0], tilt: r[1], t: 1 });
      label('ring ' + r[0] + ' tilt ' + r[1], x, y + 18, 11, B.ink);
    });
    // paint stars
    [null, 'red', 'blue', 'yellow', 'green', 'purple', 'orange'].forEach((c, j) => { A.drawNote(g, 520 + j * 56, 300, 34, { color: c, rot: j * 0.1 }); });
    [null, 'pink'].forEach((c, j) => A.drawNote(g, 560 + j * 120, 400, 80, { color: c }));
    // fireflies + hand
    [0, 0.5, 1].forEach((gl3, j) => A.drawFirefly(g, 560 + j * 50, 500, 6, gl3));
    [0, 1].forEach((gl3, j) => A.drawFirefly(g, 740 + j * 70, 500, 12, gl3));
    g.save(); g.translate(900, 520); A.drawGhostHand(g, 96, 0.5); g.restore();
    // icons
    const IC = [{ kind: 'number', n: 4 }, { kind: 'color', color: 'green' }, { kind: 'size', big: true, color: 'blue' }, { kind: 'size', big: false, color: 'blue' },
      { kind: 'sound', animal: 'owl' }, { kind: 'letter', text: 'B' }, { kind: 'drum', color: 'orange' }, { kind: 'sound', animal: 'goat' }];
    IC.forEach((t, j) => { const x = 1000 + (j % 4) * 105, y = 340 + Math.floor(j / 4) * 110; g.save(); g.strokeStyle = 'rgba(0,0,0,0.12)'; g.strokeRect(x - 50, y - 50, 100, 100); g.translate(x, y); A.drawIcon(g, t, 100); g.restore(); });
    A.drawCard(g, 1220, 560, 3, { lit: 2, size: 100 });
  }
  return { url: cv.toDataURL('image/png'), report };
}

(async () => {
  const ALL = ['peekers_light', 'peekers_grass', 'peekers_autumn', 'peekers_snow', 'beanies_3x', 'shapes_3x', 'dots_3x', 'animals_3x', 'glyphs_3x', 'faces',
    'holes_grass', 'holes_autumn', 'holes_snow', 'scene_light', 'scene_grass', 'scene_autumn', 'scene_snow'];
  const want = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errs = [];
  let bad = 0;
  page.on('pageerror', e => errs.push(e.message));
  await page.setContent('<!doctype html><html><body></body></html>');
  await page.addScriptTag({ content: 'window.CP = {};\n' + ART });
  for (const name of want) {
    const { url, report } = await page.evaluate(pageSheet, name);
    const file = path.join(OUT, 'drum_' + name + '.png');
    fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
    console.log('wrote', path.relative(ROOT, file));
    for (const k of Object.keys(report)) {
      if (k === 'coverage') {
        const leaks = Object.entries(report.coverage).filter(([, v]) => v > 0);
        console.log('  hole front coverage:', leaks.length ? 'LEAKS ' + JSON.stringify(Object.fromEntries(leaks)) : 'ok (no peeker pixel below the front arc)');
        bad += leaks.length;
      } else {
        console.log('  ' + k + ' hat colour share ' + Math.round(report[k] * 100) + '%' + (report[k] < 0.45 ? '  < 45 %!' : ''));
        if (report[k] < 0.45) bad++;
      }
    }
  }
  await browser.close();
  if (errs.length) { console.error('page errors:', errs); process.exit(1); }
  if (bad) { console.error(bad + ' check(s) failed'); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
