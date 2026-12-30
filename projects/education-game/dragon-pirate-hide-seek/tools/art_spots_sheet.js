// Contact sheets + LEAK TEST for artist-B hiding places (Kai's Pirate Island Hide & Seek).
//   docs/art/spots_sheet.png    : every kind closed + open at in-game size (220 px wide), on sunny sand (sky #CBE9F5,
//                                 sand #F6E3B4) and on the rain-darkened backdrop (grey sky, damp dark sand + a warm
//                                 lantern pool, as render.js does when lamps > 0.3), each with a friend tucked BEHIND it
//                                 in the in-game hidden pose (friend 0.75 x spot width, box top 0.42·size above peekY,
//                                 as world.js _riseY) and clipped at peekY (as render.js does), wearing a placeholder
//                                 pirate tricorn: RED on the sunny columns, the other answer colours on the rain columns
//                                 (every answer colour must pop against every place).  A short red tick marks peekY; a
//                                 red frame marks a leak.
//   docs/art/spots_sheet_2x.png : the same at 2x (440 px wide).
// Leak = a friend pixel BELOW peekY that the place does not cover (the friend would look sliced at the clip line).
// Tested at viewBox resolution x2 for all 8 animals, facing right and flipped, in these poses:
//   game  : scale 1 and 0.62 (small), rise 0 / 0.25 (+ 0.5 on the open art: rise > 0 only happens while open)  (feet = peekY + (size − 0.42·fs)·(1 − rise))
//   floor : (reported only) scale 1 standing with its feet at y 192 (the place anchor minus a little); in the game
//           a tucked friend's feet are at peekY + 0.58·size ≈ y 160, so this is stricter than any real frame
//   pop   : the waving sprite at rise 0.63 / 1 (it is only used while popped up: boo, dance)
// Prints, per file, the top contour over the central 50 % (x 60..180) and the worst leak; exits 1 on a leak (> 12 px² at
// viewBox scale, game poses) in a closed place (the open variants are reported: they are shown only while the friend pops up).
// Usage: node tools/art_spots_sheet.js
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const SPOTS = path.join(ROOT, 'game/assets/default/spots');
const ITEMS = path.join(ROOT, 'game/assets/default/items');
const OUT = process.env.OUT || path.join(ROOT, 'docs/art');
const KINDS = ['barrel', 'palm', 'shell', 'rock', 'boat', 'crates', 'hut', 'sandcastle'];
const ANIMALS = ['cat', 'dog', 'pig', 'mouse', 'frog', 'monkey', 'parrot', 'goat'];
const meta = JSON.parse(fs.readFileSync(path.join(SPOTS, 'spots.json'), 'utf8'));
const uri = (dir, n) => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(dir, n + '.svg')).toString('base64');

const imgs = {};
for (const k of KINDS) { imgs[k] = uri(SPOTS, k); imgs[k + '_open'] = uri(SPOTS, k + '_open'); }
for (const a of ANIMALS) { imgs['animal_' + a] = uri(ITEMS, 'animal_' + a); imgs['animal_' + a + '_wave'] = uri(ITEMS, 'animal_' + a + '_wave'); }

const PAGE = `<html><body style="margin:0;background:#fff"><canvas id="c"></canvas><script>
const IM = ${JSON.stringify(imgs)}, META = ${JSON.stringify(meta)}, KINDS = ${JSON.stringify(KINDS)},
  ANIMALS = ${JSON.stringify(ANIMALS)};
const LEAK_MAX = 12, FRAC = 0.75, RISEF = 0.42, Q = 2;          // friend = 0.75·spotW; head box top 0.42·fs above peekY; test at 2x
const RED = ['#E84A4A', '#A8282E'];
const HATS = [['#3C8DE8', '#1F5BA8'], ['#FFD23F', '#C99A12'], ['#4CC26B', '#2A8343'], ['#FF9A2E', '#C4650C'],
              ['#9B6BE0', '#6840A8'], ['#FF8FC0', '#C9558A'], RED];
// [sky, sand, wet edge line]: sunny beach, and the rain backdrop already darkened (render darkness 0.14)
const BG = [['#CBE9F5', '#F6E3B4', '#E9CF94'], ['#7E8A97', '#B9A57A', '#A08C60']];
function load(src) { return new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = src; }); }
let I = {};
function alpha(draw, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); draw(x); return x.getImageData(0, 0, w, h).data;
}
// friend pose in viewBox units (spot 240 wide, anchor y 196): returns {x, top, size}
function pose(kind, p) {
  const pk = META[kind].peekY, fs = FRAC * 240;
  if (p.floor) return { size: fs, top: 192 - fs };
  const size = fs * p.scale, feet = pk + Math.max(0, size - RISEF * fs) * (1 - p.rise);
  return { size, top: feet - size };
}
function drawFriend(x, img, cx, top, size, flip) {
  x.save(); x.translate(cx, top); if (flip) x.scale(-1, 1); x.drawImage(img, -size / 2, 0, size, size); x.restore();
}
function leakTest(v, kind, floor) {
  const OFF = 200, w = 240 * Q, h = (200 + OFF) * Q, pk = META[kind].peekY;
  const sa = alpha(x => x.drawImage(I[v], 0, OFF * Q, w, 200 * Q), w, h);
  const poses = [];
  // plain sprite while tucked (rise 0..0.5) and on the floor; the waving sprite only shows in a pop / boo (rise ≥ 0.63)
  for (const scale of [1, 0.62]) for (const rise of (v.endsWith('_open') ? [0, 0.25, 0.5] : [0, 0.25])) poses.push({ scale, rise, waves: [''] });
  // a pop always opens the place (world.js p._openT = 1), so the waving pop poses are tested on the _open art only
  if (v.endsWith('_open')) for (const scale of [1, 0.62]) for (const rise of [0.63, 1]) poses.push({ scale, rise, waves: ['_wave'] });
  if (floor) { poses.length = 0; poses.push({ floor: true, waves: [''] }); }
  let worst = { n: 0 };
  for (const p of poses) for (const a of ANIMALS) for (const wave of p.waves) for (const flip of [false, true]) {
    const P = pose(kind, p);
    const fa = alpha(x => drawFriend(x, I['animal_' + a + wave], 120 * Q, (P.top + OFF) * Q, P.size * Q, flip), w, h);
    let n = 0, ys = 1e9, x0 = 1e9, x1 = -1;
    for (let yy = Math.ceil((pk + 1 + OFF) * Q); yy < h; yy++)   // the anti-aliased edge row is the outline's job
      for (let xx = 0; xx < w; xx++) {
      const i = (yy * w + xx) * 4 + 3; if (fa[i] > 128 && sa[i] < 200) { n++; ys = Math.min(ys, yy / Q - OFF); x0 = Math.min(x0, xx / Q); x1 = Math.max(x1, xx / Q); }
    }
    if (n > worst.n) worst = { n: n / (Q * Q), a: a + wave + (flip ? '<' : '>'), pose: p.floor ? 'floor' : 's' + p.scale + ' r' + p.rise, y: ys, x: x0 + '..' + x1 };
  }
  return worst;
}
function topOf(v) {
  const a = alpha(x => x.drawImage(I[v], 0, 0, 240, 200), 240, 200); let lo = 0, hi = 999;
  for (let x = 60; x <= 180; x++) { let y = 0; while (y < 200 && a[(y * 240 + x) * 4 + 3] < 128) y++; lo = Math.max(lo, y); hi = Math.min(hi, y); }
  return { topMin: hi, topMax: lo };
}
function hat(ctx, cx, ty, s, col) {    // tricorn placeholder: covers −0.13…+0.155·s, top −0.22·s (DESIGN 0.1)
  ctx.fillStyle = col[0]; ctx.strokeStyle = col[1]; ctx.lineWidth = 0.025 * s; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(cx - 0.15 * s, ty + 0.06 * s);                      // crown dome
  ctx.bezierCurveTo(cx - 0.15 * s, ty - 0.22 * s, cx + 0.15 * s, ty - 0.22 * s, cx + 0.15 * s, ty + 0.06 * s); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - 0.25 * s, ty - 0.08 * s);                      // brim, both ends cocked up
  ctx.quadraticCurveTo(cx - 0.17 * s, ty + 0.1 * s, cx, ty + 0.155 * s);
  ctx.quadraticCurveTo(cx + 0.17 * s, ty + 0.1 * s, cx + 0.25 * s, ty - 0.08 * s);
  ctx.quadraticCurveTo(cx + 0.14 * s, ty + 0.02 * s, cx, ty + 0.05 * s);
  ctx.quadraticCurveTo(cx - 0.14 * s, ty + 0.02 * s, cx - 0.25 * s, ty - 0.08 * s); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#FFF4DC'; ctx.lineWidth = 0.02 * s; ctx.beginPath();          // cream trim along the brim
  ctx.moveTo(cx - 0.22 * s, ty - 0.04 * s); ctx.quadraticCurveTo(cx - 0.15 * s, ty + 0.1 * s, cx, ty + 0.13 * s);
  ctx.quadraticCurveTo(cx + 0.15 * s, ty + 0.1 * s, cx + 0.22 * s, ty - 0.04 * s); ctx.stroke();
  ctx.fillStyle = '#FFF4DC'; ctx.beginPath(); ctx.arc(cx, ty + 0.1 * s, 0.025 * s, 0, 7); ctx.fill();
}
window.run = async (SCALE, doTest) => {
  for (const k in IM) I[k] = I[k] || await load(IM[k]);
  const res = {};
  if (doTest) for (const k of KINDS) for (const v of [k, k + '_open']) { res[v] = Object.assign(topOf(v), leakTest(v, k)); res[v].floor = leakTest(v, k, true); }
  const SW = 220 * SCALE, k = SW / 240, SH = 200 * k, CELL = SW + 16 * SCALE, PAD = 10 * SCALE;
  const ROWH = SH + 90 * SCALE, COLS = 4;
  const cv = document.getElementById('c'), ctx = cv.getContext('2d');
  cv.width = PAD * 2 + CELL * COLS; cv.height = KINDS.length * ROWH;
  KINDS.forEach((kind, ri) => {
    const y0 = ri * ROWH;
    for (let ci = 0; ci < COLS; ci++) {
      const night = ci >= 2, v = kind + (ci % 2 ? '_open' : ''), B = BG[night ? 1 : 0];
      const x0 = PAD + ci * CELL;
      ctx.fillStyle = B[0]; ctx.fillRect(x0 - 8 * SCALE, y0, CELL, ROWH);
      const gy = y0 + ROWH - 14 * SCALE;                     // street line = place anchor
      ctx.fillStyle = B[1]; ctx.fillRect(x0 - 8 * SCALE, gy - 6 * SCALE, CELL, ROWH - (gy - 6 * SCALE - y0));
      ctx.fillStyle = B[2]; ctx.fillRect(x0 - 8 * SCALE, gy - 6 * SCALE, CELL, 2 * SCALE);
      const top0 = gy - 196 * k, pk = top0 + META[kind].peekY * k;
      if (night) {   // the warm lantern pool behind the top (DESIGN 0.2 rain rule: lamps 0.6 > 0.3)
        const g = ctx.createRadialGradient(x0 + SW / 2, pk, 4, x0 + SW / 2, pk, SW * 0.55);
        g.addColorStop(0, 'rgba(255,214,150,.45)'); g.addColorStop(1, 'rgba(255,214,150,0)');
        ctx.fillStyle = g; ctx.fillRect(x0 - 8 * SCALE, y0, CELL, ROWH);
      }
      const n = ri * 2 + (ci % 2), an = ANIMALS[(ri + ci) % 8], P = pose(kind, { scale: 1, rise: 0 });
      ctx.save(); ctx.beginPath(); ctx.rect(x0 - 8 * SCALE, y0, CELL, pk - y0); ctx.clip();
      drawFriend(ctx, I['animal_' + an], x0 + SW / 2, top0 + P.top * k, P.size * k, false);
      // head top of the 128 box sticker ≈ 13/128 below the box top; head centre x ≈ 70/128
      hat(ctx, x0 + SW / 2 + (70 / 128 - 0.5) * P.size * k, top0 + (P.top + P.size * 13 / 128) * k, P.size * k, night ? HATS[n % HATS.length] : RED);
      ctx.restore();
      ctx.drawImage(I[v], x0, top0, SW, SH);
      ctx.fillStyle = 'rgba(230,0,0,.8)'; ctx.fillRect(x0 - 7 * SCALE, pk - 1, 6 * SCALE, 2);
      if (res[v] && res[v].n > LEAK_MAX) { ctx.strokeStyle = 'rgba(255,0,0,.9)'; ctx.lineWidth = 3; ctx.strokeRect(x0, top0, SW, SH); }
    }
  });
  return res;
};
</script></body></html>`;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  let bad = 0;
  for (const [file, scale, test] of [['spots_sheet.png', 1, true], ['spots_sheet_2x.png', 2, false]]) {
    const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
    p.on('pageerror', e => console.log('PAGE ERR', e.message));
    await p.setContent(PAGE);
    const res = await p.evaluate(([s, t]) => window.run(s, t), [scale, test]);
    await (await p.$('#c')).screenshot({ path: path.join(OUT, file) });
    console.log('wrote', path.join(OUT, file));
    if (test) {
      for (const k of KINDS) for (const v of [k, k + '_open']) {
        const r = res[v], pk = meta[k].peekY;
        let warn = '';
        if (v === k && Math.abs(r.topMax - pk) > 2) warn += '  <-- peekY ' + pk + ' differs from the contour';
        if (v !== k && r.topMax > pk + 2) warn += '  <-- open top dips below peekY';
        if (r.n > 12) { warn += '  <-- LEAK'; if (v === k) bad++; }
        console.log(v.padEnd(18), 'peekY', String(pk).padStart(3), ' top x60..180 min', String(r.topMin).padStart(3),
          'max', String(r.topMax).padStart(3), ' worst leak px', String(r.n).padStart(6), r.n ? `(${r.a} ${r.pose} from y ${r.y} x ${r.x})` : '',
          ' | floor pose', r.floor.n, r.floor.n ? `(${r.floor.a} x ${r.floor.x})` : '', warn);
      }
    }
    await p.close();
  }
  await b.close();
  process.exit(bad ? 1 : 0);
})();
