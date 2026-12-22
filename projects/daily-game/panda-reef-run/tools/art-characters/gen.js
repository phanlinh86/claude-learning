// Generates Suki's Cupcake Reef character + item SVGs. 100% original hand-written artwork.
// Usage: node gen.js [outDir]
// Contract: docs/DESIGN.md §3 (style) and §4.1 (files, viewBoxes, anchors).
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2] || path.join(__dirname, '../../game/assets/default');
fs.mkdirSync(OUT, { recursive: true });

/* ================================ HELPERS ================================ */
const svg = (w, h, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n${body}\n</svg>\n`;
const R = 'stroke-linejoin="round" stroke-linecap="round"';
const f1 = n => Math.round(n * 10) / 10;
const rad = d => d * Math.PI / 180;
const pt = (cx, cy, r, deg) => [f1(cx + r * Math.cos(rad(deg))), f1(cy + r * Math.sin(rad(deg)))];
const files = [];
const write = (name, s) => { fs.writeFileSync(path.join(OUT, name), s); files.push(name); };
const E = (cx, cy, rx, ry, a = '') => `<ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="${f1(rx)}" ry="${f1(ry)}" ${a}/>`;
const Ci = (cx, cy, r, a = '') => `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r)}" ${a}/>`;
const P = (d, a = '') => `<path d="${d}" ${a}/>`;
const poly = p => 'M' + p.map(q => q.map(f1).join(',')).join(' L') + ' Z';
const fs_ = (fill, stroke, w = 3) => `fill="${fill}" stroke="${stroke}" stroke-width="${w}" ${R}`;
const st = (stroke, w) => `fill="none" stroke="${stroke}" stroke-width="${w}" ${R}`;
const rot = (a, x, y) => `transform="rotate(${f1(a)} ${f1(x)} ${f1(y)})"`;
const clip = (id, shape) => `<defs><clipPath id="${id}">${shape}</clipPath></defs>`;
// smooth closed/open path through points (Catmull-Rom → cubic Bézier)
function smooth(p, closed = true) {
  const n = p.length, g = i => p[(i + n) % n];
  let d = `M${f1(p[0][0])},${f1(p[0][1])}`;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = closed ? g(i - 1) : p[Math.max(0, i - 1)], p1 = g(i), p2 = g(i + 1), p3 = closed ? g(i + 2) : p[Math.min(n - 1, i + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${f1(c1[0])},${f1(c1[1])} ${f1(c2[0])},${f1(c2[1])} ${f1(p2[0])},${f1(p2[1])}`;
  }
  return d + (closed ? ' Z' : '');
}
function sparkle(x, y, s, c = '#ffffff', k = 0.22) {
  const a = s * k;
  return `<path d="M${f1(x)},${f1(y - s)} Q${f1(x + a)},${f1(y - a)} ${f1(x + s)},${f1(y)} Q${f1(x + a)},${f1(y + a)} ${f1(x)},${f1(y + s)} ` +
    `Q${f1(x - a)},${f1(y + a)} ${f1(x - s)},${f1(y)} Q${f1(x - a)},${f1(y - a)} ${f1(x)},${f1(y - s)} Z" fill="${c}"/>`;
}
function starPts(cx, cy, ro, ri, n = 5, r0 = -90) {
  const p = [];
  for (let i = 0; i < n * 2; i++) p.push(pt(cx, cy, i % 2 ? ri : ro, r0 + i * 180 / n));
  return p;
}
const starPath = (cx, cy, ro, ri, r0 = -90) => poly(starPts(cx, cy, ro, ri, 5, r0));
// soft (rounded) starfish: smooth through the star points
const softStar = (cx, cy, ro, ri, r0 = -90) => smooth(starPts(cx, cy, ro, ri, 5, r0));
const heartPath = (cx, cy, s) =>
  `M${f1(cx)},${f1(cy + s * 0.95)} C${f1(cx - s * 0.3)},${f1(cy + s * 0.62)} ${f1(cx - s * 1.05)},${f1(cy + s * 0.2)} ${f1(cx - s * 1.0)},${f1(cy - s * 0.32)} ` +
  `C${f1(cx - s * 0.95)},${f1(cy - s * 0.92)} ${f1(cx - s * 0.2)},${f1(cy - s * 1.0)} ${f1(cx)},${f1(cy - s * 0.48)} ` +
  `C${f1(cx + s * 0.2)},${f1(cy - s * 1.0)} ${f1(cx + s * 0.95)},${f1(cy - s * 0.92)} ${f1(cx + s * 1.0)},${f1(cy - s * 0.32)} ` +
  `C${f1(cx + s * 1.05)},${f1(cy + s * 0.2)} ${f1(cx + s * 0.3)},${f1(cy + s * 0.62)} ${f1(cx)},${f1(cy + s * 0.95)} Z`;
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function blob(cx, cy, rx, ry, sd, n = 12, j = 0.08) {
  seed = sd; const p = [];
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, r = 1 - j + rnd() * j * 2; p.push([cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r]); }
  return smooth(p);
}

/* ================================ PALETTE ================================ */
const S = {
  fur: '#fbfbf7', furS: '#d9dde3', line: '#2b3140',
  blk: '#2f3542', blkS: '#1e232e', blkHi: '#58617a',
  strap: '#ff6f8e', strapS: '#d94c6e', strapLine: '#8f2440',
  snork: '#ffd23f', snorkTip: '#ff9f1c', snorkLine: '#94660a',
  fin: '#19b5a5', finS: '#0f7f74', finLine: '#08504a', finHi: '#7fe6da',
  pearl: '#fff3c4', pearlLine: '#a88a3a', eye: '#1e232e', blush: '#ff9aa8', nose: '#1e232e', lens: '#bff1ff',
};

/* ================================ SUKI (¾ back view, from slightly above) ================================ */
// Shared geometry (all frames): body centre (64,72), x 24..104 (80 wide), y 46..104; head (64,34) rx 27 ry 23; feet line y = 120.
const BODYD = smooth([[64, 46], [86, 49], [100, 60], [104, 76], [98, 93], [82, 102], [64, 104], [46, 102], [30, 93], [24, 76], [28, 60], [42, 49]]);
const HEADG = [64, 34, 27, 23];

function arm(sx, sy, px, py, side) {
  // shoulder → paw with an elbow bulge outward
  const mx = (sx + px) / 2 + side * 9, my = (sy + py) / 2 - 2;
  const d = `M${f1(sx)},${f1(sy)} Q${f1(mx)},${f1(my)} ${f1(px)},${f1(py)}`;
  return P(d, st(S.line, 17)) + P(d, st(S.blk, 11)) + P(d, st(S.blkHi, 2.2) + ` transform="translate(${-side * 1.5},-2.5)" opacity="0.9"`) +
    Ci(px, py, 7.5, fs_(S.blk, S.line, 3)) + Ci(px - 2, py - 2.4, 2.2, `fill="${S.blkHi}"`);
}
function leg(hx, ax, ay, tipY, up) {
  // black leg from the haunch down to the ankle, then a teal swim flipper down to tipY
  const d = `M${f1(hx)},96 L${f1(ax)},${f1(ay)}`;
  let s = P(d, st(S.line, 17)) + P(d, st(S.blk, 11));
  const L = tipY - ay, t = tipY - 1.6;
  const fin = `M${f1(ax - 5)},${f1(ay)} C${f1(ax - 8)},${f1(ay + L * 0.4)} ${f1(ax - 13)},${f1(ay + L * 0.65)} ${f1(ax - 13)},${f1(t)} ` +
    `Q${f1(ax - 6.5)},${f1(t - 3.2)} ${f1(ax)},${f1(t)} Q${f1(ax + 6.5)},${f1(t - 3.2)} ${f1(ax + 13)},${f1(t)} ` +
    `C${f1(ax + 13)},${f1(ay + L * 0.65)} ${f1(ax + 8)},${f1(ay + L * 0.4)} ${f1(ax + 5)},${f1(ay)} Z`;
  s += P(fin, fs_(up ? S.finS : S.fin, S.finLine, 3));
  s += P(`M${f1(ax - 6.5)},${f1(ay + L * 0.45)} L${f1(ax - 8.5)},${f1(t - 2.5)} M${f1(ax + 6.5)},${f1(ay + L * 0.45)} L${f1(ax + 8.5)},${f1(t - 2.5)}`,
    st(up ? S.fin : S.finS, 1.8));
  if (!up) s += P(`M${f1(ax - 3)},${f1(ay + 3)} L${f1(ax - 5)},${f1(ay + L * 0.55)}`, st(S.finHi, 1.8) + ' opacity="0.9"');
  // foot strap
  s += E(ax, ay + 0.5, 6.5, 3.6, fs_(S.blk, S.line, 2.6));
  return s;
}
function body(id) {
  let s = clip(id + 'b', `<path d="${BODYD}"/>`) + P(BODYD, `fill="${S.furS}"`) + `<g clip-path="url(#${id}b)">` +
    E(59, 70, 39, 33, `fill="${S.fur}"`);
  // black shoulder band (saddle) + black haunches → the panda read
  const band = 'M0,0 L128,0 L128,58 C108,62 98,70 64,71 C30,70 20,62 0,58 Z';
  s += P(band, `fill="${S.blk}"`) + P('M104,46 C112,60 104,68 90,70 L128,70 L128,40 Z', `fill="${S.blkS}"`) +
    P('M34,58 Q46,64 58,64', st(S.blkHi, 2.4) + ' opacity="0.8"');
  s += E(37, 100, 17, 15, `fill="${S.blk}"`) + E(91, 100, 17, 15, `fill="${S.blkS}"`) + E(87, 98, 13, 12, `fill="${S.blk}"`) + '</g>';
  s += P(BODYD, st(S.line, 3.2));
  // fur tuft + soft back highlight
  s += E(50, 79, 9, 4.5, `${rot(-20, 50, 79)} fill="#ffffff"`) + P('M70,84 q3,-3 6,0', st(S.furS, 2));
  // short round tail
  s += Ci(64, 98, 7.5, fs_(S.fur, S.line, 3)) + Ci(62, 96, 2.6, 'fill="#ffffff"') + P('M60,102 Q64,104.5 68,102', st(S.furS, 1.8));
  return s;
}
function ear(side, flat) {
  const cx = side < 0 ? 41 : 87, cy = 15;
  const g = flat ? `<g ${rot(side * 38, 64, 34)}>` : '<g>';
  return g + Ci(cx, cy, 11.5, fs_(S.blk, S.line, 3)) + Ci(cx - 3, cy - 3.5, 3.2, `fill="${S.blkHi}"`) + '</g>';
}
function snorkel() {
  // tube on her LEFT (viewer's left, seen from behind): from the strap at the side of the head straight up
  const d = 'M42,42 Q31,42 31,32 L31,12';
  return P(d, st(S.snorkLine, 10)) + P(d, st(S.snork, 6)) + P('M29.4,30 L29.4,14', st('#fff3a8', 1.6)) +
    `<rect x="25.5" y="4" width="11" height="8.5" rx="3.5" ${fs_(S.snorkTip, S.snorkLine, 2.6)}/>` +
    `<rect x="27" y="22" width="8" height="4" rx="1.6" ${fs_(S.strap, S.strapLine, 1.8)}/>`;
}
function head(face, id) {
  const [hx, hy, rx, ry] = HEADG;
  const flat = face === 'ouch';
  let s = ear(-1, flat) + ear(1, flat);
  // muzzle peeking out when she looks back over her right shoulder (viewer's right)
  if (face) s += P('M84,39 Q103,36 104,46 Q103,56 86,56 Z', fs_(S.fur, S.line, 3));
  s += clip(id + 'h', E(hx, hy, rx, ry)) + E(hx, hy, rx, ry, `fill="${S.furS}"`) + `<g clip-path="url(#${id}h)">` +
    E(hx - 3.5, hy - 4, rx - 2, ry - 2.5, `fill="${S.fur}"`);
  // eye patch seen over the shoulder
  if (face) s += E(82, 34, 8, 10, `${rot(28, 82, 34)} fill="${S.blk}"`);
  // mask strap wrapping the back of the head (clipped to the head)
  s += P('M30,31 Q64,46 98,31', st(S.strapLine, 11)) + P('M30,31 Q64,46 98,31', st(S.strap, 7)) +
    P('M30,29.5 Q64,43 98,29.5', st('#ffa3b8', 1.6)) + P('M30,34 Q64,48 98,34', st(S.strapS, 1.8));
  s += '</g>' + E(hx, hy, rx, ry, st(S.line, 3.2)) + E(52, 21, 9, 4.2, `${rot(-20, 52, 21)} fill="#ffffff"`);
  // little buckle in the middle of the strap
  s += `<rect x="59" y="35.5" width="10" height="6.5" rx="2" ${fs_(S.strapS, S.strapLine, 1.8)}/>`;
  // pearl head-lamp clipped to the strap on her right side
  if (!face) s += Ci(93, 36, 5.2, fs_(S.pearl, S.pearlLine, 2.4)) + Ci(91.6, 34.6, 1.6, 'fill="#ffffff"');
  if (face === 'ouch') {
    s += P('M78.5,29 L85,33.5 L78.5,38', st('#ffffff', 2.6)) + E(102, 44.5, 3.2, 2.6, `fill="${S.nose}"`) +
      P('M93,52 q3,-2 6,0', st(S.line, 2)) + E(90, 47, 3, 2, `fill="${S.blush}" opacity="0.9"`);
    s += P(starPath(108, 10, 7, 3.2), fs_('#ffd23f', '#b88a12', 1.6)) +
      P('M96,6 C93,0 103,-1 104,5', st('#ffffff', 1.8)) + P('M114,22 C120,22 121,16 117,15', st('#ffffff', 1.8));
  } else if (face === 'happy') {
    s += P('M77.5,35.5 Q82,28.5 86.5,35.5', st('#ffffff', 2.8)) + E(102, 44.5, 3.2, 2.6, `fill="${S.nose}"`) +
      P('M89,49 Q96,58 102,50 Q95,52.5 89,49 Z', fs_('#5a2a3a', S.line, 1.8)) + E(90, 44.5, 3, 2, `fill="${S.blush}" opacity="0.9"`);
  }
  return s;
}
function suki(o) {
  const id = o.id, b = o.bob || 0;
  const [pl, pr] = o.paws;
  // legs + flippers (not bobbed so the feet line stays put)
  let s = leg(42, o.fl[0], o.fl[1], o.fl[2], o.fl[3]) + leg(86, o.fr[0], o.fr[1], o.fr[2], o.fr[3]);
  // faint pale rim behind the whole silhouette so the black fur separates from dark water at night
  const RIM = 'stroke="#e6f2ff" stroke-opacity="0.38" fill="#e6f2ff" fill-opacity="0.38" ' + R;
  const armD = (px, py, sx, side) => `M${sx},58 Q${f1((sx + px) / 2 + side * 9)},${f1((58 + py) / 2 - 2)} ${px},${py}`;
  let up = '<g>' + P(armD(pl[0], pl[1], 32, -1), st('#e6f2ff', 22) + ' opacity="0.38"') + P(armD(pr[0], pr[1], 96, 1), st('#e6f2ff', 22) + ' opacity="0.38"') +
    Ci(pl[0], pl[1], 11, 'fill="#e6f2ff" opacity="0.38"') + Ci(pr[0], pr[1], 11, 'fill="#e6f2ff" opacity="0.38"') +
    P(BODYD, `stroke-width="6" ${RIM}`) + [-1, 1].map(sd => `<g ${o.face === 'ouch' ? rot(sd * 38, 64, 34) : ''}>` + Ci(sd < 0 ? 41 : 87, 15, 13, 'fill="#e6f2ff" opacity="0.38"') + '</g>').join('') + '</g>';
  up += arm(32, 58, pl[0], pl[1], -1) + arm(96, 58, pr[0], pr[1], 1);
  if (o.wave) up += P('M6,8 Q2,14 4,20 M12,2 Q6,4 4,8', st('#ffffff', 2) + ' opacity="0.9"');
  up += body(id) + head(o.face, id) + snorkel();
  // legs are drawn after the body so the flippers overlap the haunch edge
  return `<g transform="translate(0,${b})">` + up + '</g>' + s;
}
// Swim cycle: breaststroke paws reach → sweep out → pull back → recover; flutter kick alternating.
// leg tuple: [ankleX, ankleY, tipY, up?]
const DN = (x) => [x, 104, 120, false], UP = (x) => [x, 99, 111, true], MID = (x) => [x, 102, 117, false];
const SWIM = [
  { paws: [[19, 27], [109, 27]], fl: DN(40), fr: UP(88) },
  { paws: [[13, 50], [115, 50]], fl: MID(41), fr: MID(87), bob: -2 },
  { paws: [[13, 78], [115, 78]], fl: UP(40), fr: DN(88) },
  { paws: [[18, 46], [110, 46]], fl: MID(41), fr: MID(87), bob: -2 },
];
SWIM.forEach((r, i) => write(`suki_${i}.svg`, svg(128, 128, suki({ id: 's' + i, ...r }))));
write('suki_jump.svg', svg(128, 128, suki({ id: 'sj', paws: [[23, 12], [105, 12]], fl: DN(48), fr: DN(80) })));
write('suki_ouch.svg', svg(128, 128, suki({ id: 'su', paws: [[13, 40], [115, 74]], fl: UP(40), fr: DN(88), face: 'ouch' })));
write('suki_happy.svg', svg(128, 128, suki({ id: 'sh', paws: [[12, 14], [114, 70]], fl: UP(40), fr: UP(88), face: 'happy', wave: true })));

/* ================================ CUPCAKES ================================ */
// cup: trapezoid with a rounded bottom; top y, bottom y, half widths
function cupPath(top, bot, hwT, hwB) {
  return `M${f1(32 - hwT)},${top} L${f1(32 + hwT)},${top} L${f1(32 + hwB)},${f1(bot - 2)} Q${f1(32 + hwB - 0.5)},${bot} ${f1(32 + hwB - 3)},${bot} ` +
    `L${f1(32 - hwB + 3)},${bot} Q${f1(32 - hwB + 0.5)},${bot} ${f1(32 - hwB)},${f1(bot - 2)} Z`;
}
const CAKES = [
  { cup: [40, 55, 19, 14], c: ['#6fd3b8', '#44ad92', '#1f6e5c', '#b4f0df'],
    fr: smooth([[12, 42], [11, 35], [17, 30], [20, 24], [27, 20], [30, 15], [36, 16], [40, 21], [46, 25], [48, 31], [53, 36], [52, 42], [32, 45]]),
    f: ['#ff9ec7', '#e86fa3', '#a8346a', '#ffd0e4'] },
  { cup: [42, 57, 16, 12], c: ['#a98bf0', '#8064d0', '#4b3490', '#d6c8ff'],
    fr: smooth([[14, 44], [13, 37], [19, 31], [21, 25], [26, 19], [29, 12], [32, 6], [35, 12], [38, 19], [43, 25], [45, 31], [51, 37], [50, 44], [32, 47]]),
    f: ['#fff7f0', '#e9d8d2', '#8a6a7a', '#ffffff'] },
  { cup: [40, 54, 21, 16], c: ['#ffc247', '#e09a1c', '#8a5a0a', '#ffe39a'],
    fr: smooth([[8, 42], [8, 33], [15, 24], [25, 19], [32, 18], [39, 19], [49, 24], [56, 33], [56, 42], [50, 46], [44, 42], [38, 46], [32, 43], [26, 46], [20, 42], [14, 46]]),
    f: ['#94603c', '#6e4126', '#3a1e10', '#c48d63'] },   // lighter chocolate: reads at a distance (visual QA)
];
function cupcake(k, id) {
  const A = CAKES[k], [top, bot, hwT, hwB] = A.cup, cup = cupPath(top, bot, hwT, hwB);
  let s = '';
  // soft light rim around the whole cupcake so it pops on sand
  s += P(cup, fs_('#fffbea', '#fffbea', 7) + ' opacity="0.85"') + P(A.fr, fs_('#fffbea', '#fffbea', 7) + ' opacity="0.85"');
  // cup with pleats and cel shade on the right
  s += clip(id + 'c', `<path d="${cup}"/>`) + P(cup, `fill="${A.c[1]}"`) + `<g clip-path="url(#${id}c)">` +
    `<rect x="0" y="0" width="${f1(32 + hwT * 0.35)}" height="64" fill="${A.c[0]}"/>`;
  for (let i = -3; i <= 3; i++) {
    const xt = 32 + i * hwT / 3.5, xb = 32 + i * hwB / 3.5;
    s += P(`M${f1(xt)},${top} L${f1(xb)},${bot}`, st(A.c[2], 1.6) + ' opacity="0.45"');
  }
  s += P(`M${f1(32 - hwT + 4)},${top + 3} L${f1(32 - hwB + 3)},${bot - 3}`, st(A.c[3], 2.4)) + '</g>' + P(cup, st(A.c[2], 3));
  // frosting
  s += clip(id + 'f', `<path d="${A.fr}"/>`) + P(A.fr, `fill="${A.f[1]}"`) + `<g clip-path="url(#${id}f)">` +
    `<g transform="translate(-3,-2.5)"><path d="${A.fr}" fill="${A.f[0]}"/></g>`;
  if (k === 0) s += P('M13,38 Q32,44 51,37 M19,29 Q32,34 46,28 M27,21 Q33,23 39,20', st(A.f[1], 2.2));
  if (k === 1) s += P('M15,40 Q32,46 49,40 M21,31 Q32,36 43,30 M27,22 Q32,25 37,21', st(A.f[1], 2));
  if (k === 2) s += P('M12,36 Q32,42 52,36', st(A.f[1], 2.2));
  s += '</g>' + P(A.fr, st(A.f[2], 3));
  if (k === 0) { // red cherry with a stem
    s += P('M33,12 Q35,6 40,4', st('#4a7a2a', 2.2)) + Ci(32, 14.5, 5.4, fs_('#e8384f', '#8a1428', 2.4)) + Ci(30.4, 12.8, 1.7, 'fill="#ffffff"');
  }
  if (k === 1) { // rainbow sprinkles
    [[22, 38, 30, '#ff5a7a'], [30, 34, -20, '#3fb6ff'], [39, 39, 60, '#ffcc33'], [26, 27, -50, '#5ad16a'], [36, 26, 20, '#ff8a3d'],
      [31, 18, 80, '#b06aff'], [44, 34, -10, '#5ad16a'], [19, 33, 70, '#3fb6ff']]
      .forEach(([x, y, a, c]) => { s += `<rect x="${x - 2.6}" y="${y - 1}" width="5.2" height="2" rx="1" fill="${c}" ${rot(a, x, y)}/>`; });
  }
  if (k === 2) { // starfish sprinkle + a few white sugar dots
    s += P(softStar(32, 19, 8.5, 4), fs_('#ff8a3d', '#a8460e', 2)) + Ci(32, 19, 1.4, 'fill="#ffd2a8"') +
      Ci(19, 31, 1.5, 'fill="#fff1e0"') + Ci(45, 30, 1.5, 'fill="#fff1e0"') + Ci(26, 37, 1.3, 'fill="#fff1e0"') + Ci(40, 38, 1.3, 'fill="#fff1e0"');
  }
  // white highlight
  const hx = k === 2 ? 18 : 20, hy = k === 1 ? 30 : 30;
  s += E(hx, hy, 3, 5.2, `${rot(30, hx, hy)} fill="#ffffff" opacity="0.95"`);
  return s;
}
[0, 1, 2].forEach(k => write(`cake_${k}.svg`, svg(64, 64, cupcake(k, 'c' + k))));

/* ================================ MAGNET ================================ */
function magnet() {
  let s = clip('mb', Ci(32, 32, 28));
  s += Ci(32, 32, 28, 'fill="#e8fbff" opacity="0.28"') + `<g clip-path="url(#mb)">` + Ci(40, 42, 26, 'fill="#9fe6f2" opacity="0.25"') + '</g>';
  // horseshoe tipped 20°
  s += `<g ${rot(20, 32, 33)}>`;
  const U = 'M21,18 L21,33 A11,11 0 0 0 43,33 L43,18';
  s += P(U, st('#7a1424', 16)) + P(U, st('#e8384f', 10)) + P('M42.5,32 A10.5,10.5 0 0 1 24,40', st('#b81e34', 3) + ' opacity="0.9"') +
    P('M19,22 L19,32', st('#ff8a9a', 2.4));
  // silver tips
  for (const x of [21, 43]) s += `<rect x="${x - 6.5}" y="9" width="13" height="11" rx="2.6" ${fs_('#dfe6ee', '#5a6676', 2.8)}/>` +
    P(`M${x - 3.5},12 L${x - 3.5},17`, st('#ffffff', 2)) + P(`M${x + 3.5},12 L${x + 3.5},17.5`, st('#a9b4c2', 2));
  s += '</g>';
  // bubble rim + highlight arc + sparkles
  s += Ci(32, 32, 28.4, st('#7a8aa0', 1.2) + ' opacity="0.7"') + Ci(32, 32, 27, st('#ffffff', 3.2) + ' opacity="0.95"') + P('M12,22 A22,22 0 0 1 26,9', st('#ffffff', 3.4) + ' opacity="0.9"') +
    Ci(15, 29, 1.8, 'fill="#ffffff" opacity="0.9"') + sparkle(50, 50, 4, '#ffffff') + sparkle(52, 14, 2.6, '#ffffff');
  return s;
}
write('magnet.svg', svg(64, 64, magnet()));

/* ================================ OBSTACLES ================================ */
const CO = { fill: '#ff8a65', shade: '#d9603f', hi: '#ffb59a', line: '#8a3320', tube: '#c9a6ff', tubeD: '#9a74e0', tubeLine: '#5a3a98' };
function coralLump(id, cx, cy, rx, ry, sd) {
  const d = blob(cx, cy, rx, ry, sd, 12, 0.07);
  let s = clip(id, `<path d="${d}"/>`) + P(d, `fill="${CO.shade}"`) + `<g clip-path="url(#${id})">` +
    E(cx - rx * 0.12, cy - ry * 0.18, rx * 0.92, ry * 0.85, `fill="${CO.fill}"`);
  // brain-coral grooves: short meandering loops (maze-like), seeded per lump
  seed = sd * 7 + 1;
  const n = Math.round(rx * ry / 70);
  for (let i = 0; i < n; i++) {
    const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 0.8, x = cx + Math.cos(a) * rx * r, y = cy + Math.sin(a) * ry * r;
    const l = 5 + rnd() * 4, h = 3 + rnd() * 2, o = rnd() < 0.5 ? 1 : -1;
    s += P(`M${f1(x - l)},${f1(y)} q${f1(l * 0.5)},${f1(-h * o)} ${f1(l)},0 t${f1(l)},0`, st(CO.shade, 2.2));
  }
  s += E(cx + rx * 0.1, cy + ry * 0.55, rx * 0.8, ry * 0.3, `fill="${CO.shade}" opacity="0.5"`);
  s += '</g>' + P(d, st(CO.line, 3)) + E(cx - rx * 0.45, cy - ry * 0.5, rx * 0.2, ry * 0.14, `${rot(-20, cx - rx * 0.45, cy - ry * 0.5)} fill="${CO.hi}"`);
  return s;
}
function tubeTip(x, y, h, a) {
  const d = `M${x},${y} L${x},${y - h}`;
  return `<g ${rot(a, x, y)}>` + P(d, st(CO.tubeLine, 11)) + P(d, st(CO.tube, 6)) + E(x, y - h, 5.2, 2.6, fs_(CO.tubeD, CO.tubeLine, 2)) + '</g>';
}
function branch(x0, y0, pts) {
  const d = 'M' + [[x0, y0], ...pts].map(p => p.map(f1).join(',')).join(' L');
  return P(d, st(CO.line, 13)) + P(d, st(CO.fill, 7.5)) + P(d, st(CO.hi, 2) + ' opacity="0.6" transform="translate(-1.5,-0.5)"');
}
function tower0() {
  let s = E(64, 153, 54, 5, 'fill="#000000" opacity="0.18"');
  // branchy coral on top (behind the lumps)
  s += branch(64, 46, [[60, 26], [52, 12]]) + branch(62, 30, [[74, 14]]) + branch(76, 44, [[90, 30], [94, 18]]);
  s += Ci(52, 11, 5.2, fs_(CO.tube, CO.tubeLine, 2.4)) + Ci(74, 13, 5.2, fs_(CO.tube, CO.tubeLine, 2.4)) + Ci(94, 17, 5.2, fs_(CO.tube, CO.tubeLine, 2.4));
  s += tubeTip(30, 112, 14, -24) + tubeTip(102, 74, 12, 26);
  s += coralLump('c1', 64, 127, 54, 26, 3) + coralLump('c2', 61, 87, 43, 23, 9) + coralLump('c3', 66, 51, 32, 21, 21);
  s += tubeTip(110, 132, 10, 20) + tubeTip(16, 138, 9, -30);
  return s;
}
function tower1() {
  const SP = { fill: '#c8d64a', shade: '#a0ae2c', hi: '#e8f290', line: '#59641a', hole: '#7d8a1e', in: '#5d6a14' };
  let s = E(64, 153, 52, 5, 'fill="#000000" opacity="0.18"');
  const tube = (id, x0, x1, top, bot, sd) => {
    const w = x1 - x0, cx = (x0 + x1) / 2;
    const d = `M${x0},${top} C${x0 - 4},${f1(top + (bot - top) * 0.35)} ${x0 + 4},${f1(top + (bot - top) * 0.65)} ${x0 + 1},${bot} ` +
      `Q${f1(cx)},${bot + 5} ${x1 - 1},${bot} C${x1 - 4},${f1(top + (bot - top) * 0.65)} ${x1 + 4},${f1(top + (bot - top) * 0.35)} ${x1},${top} Z`;
    let t = clip(id, `<path d="${d}"/>`) + P(d, `fill="${SP.shade}"`) + `<g clip-path="url(#${id})">` +
      `<rect x="${x0 - 6}" y="${top - 6}" width="${f1(w * 0.68 + 6)}" height="${bot - top + 14}" fill="${SP.fill}"/>`;
    seed = sd;
    for (let y = top + 14; y < bot - 4; y += 11) for (let i = 0; i < 2; i++) {
      const x = cx + (rnd() - 0.5) * w * 0.6, r = 2 + rnd() * 1.6;
      t += E(x, y + rnd() * 5, r, r * 1.2, `fill="${SP.hole}"`);
    }
    t += P(`M${x0 + 5},${top + 8} L${x0 + 6},${bot - 6}`, st(SP.hi, 3) + ' opacity="0.8"') + '</g>' + P(d, st(SP.line, 3));
    t += E(cx, top, w / 2, 5.5, fs_(SP.fill, SP.line, 3)) + E(cx, top + 0.8, w / 2 - 4.5, 3, `fill="${SP.in}"`);
    return t;
  };
  s += tube('t1', 80, 106, 40, 150, 5) + tube('t2', 22, 48, 58, 151, 12) + tube('t3', 48, 80, 12, 152, 31);
  // purple sea fan at the base (left front) + a pebble
  const fan = 'M28,152 C10,150 4,132 10,118 C16,108 30,106 38,114 C46,122 46,142 34,152 Z';
  s += clip('sf', `<path d="${fan}"/>`) + P(fan, `fill="#7a44b8"`) + `<g clip-path="url(#sf)">` + E(22, 128, 16, 18, 'fill="#9a5ad0"');
  for (let i = 0; i < 6; i++) s += P(`M28,152 L${f1(6 + i * 7.5)},${110 + Math.abs(i - 2.5) * 3}`, st('#c792f0', 1.6));
  for (let y = 118; y < 152; y += 7) s += P(`M4,${y} Q24,${y + 4} 46,${y}`, st('#c792f0', 1.2));
  s += '</g>' + P(fan, st('#4a2a78', 2.8)) + P('M28,152 L28,146', st('#4a2a78', 4));
  s += E(98, 151, 12, 5, fs_('#b9b3a8', '#5e5a52', 2.4)) + E(95, 149, 4, 1.6, 'fill="#dcd7cc"');
  return s;
}
function log() {
  const L = { bark: '#9b7653', shade: '#7a5a3c', hi: '#c2a080', line: '#4a3220', end: '#d9bf98', ring: '#a8875f' };
  let s = E(80, 73, 74, 4, 'fill="#000000" opacity="0.2"');
  const bd = 'M22,20 Q80,15 140,20 Q152,22 152,46 Q152,72 140,73 L22,73 Q10,72 10,46 Q10,22 22,20 Z';
  s += clip('lg', `<path d="${bd}"/>`) + P(bd, `fill="${L.shade}"`) + `<g clip-path="url(#lg)">` +
    `<rect x="4" y="10" width="156" height="48" rx="18" fill="${L.bark}"/>` +
    P('M26,32 Q60,28 96,33 Q120,35 140,31 M20,46 Q56,43 90,47 M100,48 Q124,45 146,49 M30,60 Q62,57 92,61', st(L.line, 1.8) + ' opacity="0.5"') +
    P('M30,26 Q80,22 128,26', st(L.hi, 3) + ' opacity="0.85"') + '</g>' + P(bd, st(L.line, 3));
  // driftwood knot hole
  s += E(112, 54, 6, 4, fs_(L.shade, L.line, 2.2)) + E(112, 54, 2.6, 1.6, `fill="${L.line}"`);
  // barnacles (cream volcano cones with a dark hole)
  const barn = (x, y, r) => P(`M${f1(x - r)},${f1(y + r * 0.5)} Q${f1(x - r * 0.8)},${f1(y - r * 0.7)} ${f1(x - r * 0.35)},${f1(y - r * 0.8)} L${f1(x + r * 0.35)},${f1(y - r * 0.8)} Q${f1(x + r * 0.8)},${f1(y - r * 0.7)} ${f1(x + r)},${f1(y + r * 0.5)} Z`,
    fs_('#f3e9d2', '#7a6a4a', 2)) + E(x, y - r * 0.8, r * 0.38, r * 0.2, 'fill="#5a4a32"') + P(`M${f1(x - r * 0.55)},${f1(y + r * 0.2)} L${f1(x - r * 0.4)},${f1(y - r * 0.5)}`, st('#d6c7a4', 1.4));
  [[30, 44, 6], [40, 52, 4.5], [24, 58, 4], [72, 54, 5.5], [82, 60, 4], [128, 40, 6], [138, 50, 4.5], [64, 38, 3.6]].forEach(([x, y, r]) => { s += barn(x, y, r); });
  // green sea moss draped over the top
  const md = 'M34,22 Q36,12 48,14 Q56,8 66,13 Q76,9 86,14 Q98,11 104,20 Q96,22 94,30 Q88,24 82,27 Q78,34 72,27 Q64,30 60,25 Q52,32 48,24 Q40,28 34,22 Z';
  s += P(md, fs_('#6aa84f', '#2f5a22', 2.6)) + P('M44,17 Q54,11 64,15', st('#9cd27a', 2)) + P('M96,18 Q100,15 102,19', st('#9cd27a', 1.6));
  // a little blue starfish resting on the log
  s += `<g ${rot(14, 104, 50)}>` + P(softStar(104, 50, 10, 4.6), fs_('#6b8cff', '#2f4aa8', 2.2)) + Ci(104, 50, 1.6, 'fill="#c9d6ff"') +
    Ci(101, 45, 0.9, 'fill="#c9d6ff"') + Ci(108, 47, 0.9, 'fill="#c9d6ff"') + '</g>';
  return s;
}
function puffball() {
  const C = { fill: '#ffe27a', shade: '#f0c24a', hi: '#fff6c2', line: '#a07414', dot: '#ffb36b', fin: '#ffc46b' };
  let s = '';
  // tiny side fins
  s += P('M12,50 Q2,42 4,56 Q6,64 14,58 Z', fs_(C.fin, C.line, 2.4)) + P('M84,50 Q94,42 92,56 Q90,64 82,58 Z', fs_(C.fin, C.line, 2.4));
  // short rounded nubs (no sharp spikes) around the body
  for (let i = 0; i < 18; i++) { const [x, y] = pt(48, 48, 38, i * 20 + 10); s += Ci(x, y, 3.8, fs_(C.fill, C.line, 2.2)); }
  s += clip('pf', Ci(48, 48, 37)) + Ci(48, 48, 37, `fill="${C.shade}"`) + `<g clip-path="url(#pf)">` + Ci(45, 44, 35, `fill="${C.fill}"`) +
    E(50, 74, 26, 14, `fill="${C.hi}"`);
  [[26, 26, 2.8], [38, 17, 2.4], [58, 16, 2.6], [70, 26, 2.8], [20, 46, 2.4], [77, 46, 2.4], [30, 62, 2], [68, 64, 2.2], [48, 24, 2]]
    .forEach(([x, y, r]) => { s += Ci(x, y, r, `fill="${C.dot}"`); });
  s += '</g>' + Ci(48, 48, 37, st(C.line, 3));
  // big friendly eyes
  for (const x of [35, 61]) s += Ci(x, 44, 9.5, fs_('#ffffff', C.line, 2.4)) + Ci(x + 1, 45.5, 5.6, 'fill="#2b2236"') + Ci(x - 1.2, 42.6, 2.2, 'fill="#ffffff"') + Ci(x + 3, 48, 1, 'fill="#ffffff"');
  s += P('M28,32 Q33,29 38,31 M58,31 Q63,29 68,32', st(C.line, 2));
  // small "o" mouth + blush
  s += E(48, 62, 4.2, 4.6, fs_('#c2504a', '#7a3010', 2.2)) + E(48, 63.6, 2, 1.6, 'fill="#ff9aa0"');
  s += E(24, 57, 4.4, 2.6, 'fill="#ff9fa0" opacity="0.8"') + E(72, 57, 4.4, 2.6, 'fill="#ff9fa0" opacity="0.8"');
  s += E(30, 22, 7, 4, `${rot(-40, 30, 22)} fill="#ffffff" opacity="0.85"`);
  return s;
}
write('tower_0.svg', svg(128, 160, tower0()));
write('tower_1.svg', svg(128, 160, tower1()));
write('log.svg', svg(160, 80, log()));
write('puffball.svg', svg(96, 96, puffball()));

/* ================================ HUD ================================ */
function heart(empty) {
  const d = heartPath(24, 25, 20);
  if (empty) return `<g opacity="0.5">` + P(d, fs_('none', '#ff6b6b', 3.5)) + P(heartPath(24, 25, 14), st('#ff6b6b', 1.6) + ' stroke-dasharray="2.5 3"') + '</g>';
  return P(d, fs_('#e04f55', '#9a2a36', 3)) + clip('hc', `<path d="${d}"/>`) +
    `<g clip-path="url(#hc)">${E(21, 20, 22, 19, 'fill="#ff6b6b"')}</g>` + P(d, st('#9a2a36', 3)) +
    E(14, 17, 4.5, 3, `${rot(-35, 14, 17)} fill="#ffffff" opacity="0.9"`) + Ci(20, 12.5, 1.4, 'fill="#ffffff" opacity="0.8"');
}
write('heart.svg', svg(48, 48, heart(false)));
write('heart_empty.svg', svg(48, 48, heart(true)));

const wave = (y, a = 3) => `M-2,${y} Q4,${y - a} 10,${y} T22,${y} T34,${y} T46,${y} T58,${y} L58,52 L-2,52 Z`;
const waveLine = (y, a = 3) => `M-2,${y} Q4,${y - a} 10,${y} T22,${y} T34,${y} T46,${y} T58,${y}`;
function badge(i, sky, inner, sea, crest) {
  return clip('tb' + i, Ci(24, 24, 20)) + Ci(24, 24, 21, `fill="${sky}"`) + `<g clip-path="url(#tb${i})">${inner}` +
    P(wave(sea[0]), `fill="${sea[1]}"`) + P(waveLine(sea[0]), st(crest, 2.4)) + P(`M8,${sea[0] + 7} L18,${sea[0] + 7} M26,${sea[0] + 10} L38,${sea[0] + 10}`, st(crest, 1.8) + ' opacity="0.7"') +
    '</g>' + Ci(24, 24, 21, st('#2a4a6a', 3));
}
const SUN = fs_('#ffd23f', '#c98a12', 2);
const tod = [
  // 0 dawn: half sun rising over the wave
  badge(0, '#ffd3d8', P('M0,16 L48,16', st('#ffffff', 1.6) + ' opacity="0.6"') + Ci(24, 30, 10, SUN) + Ci(20.5, 26, 2, 'fill="#fff6c8"'), [30, '#57c4d6'], '#e8fbff'),
  // 1 noon: full round sun with rays over the wave
  badge(1, '#bfeaff', Array.from({ length: 8 }, (_, k) => { const a = pt(24, 19, 10, k * 45), b = pt(24, 19, 14.5, k * 45); return P(`M${a} L${b}`, st('#f5a81c', 2.6)); }).join('') +
    Ci(24, 19, 7.5, SUN) + Ci(21.5, 16.5, 2, 'fill="#fff6c8"'), [33, '#2fb0d0'], '#ffffff'),
  // 2 sunset: big low orange-pink sun cut by the wave line
  badge(2, '#ffbf94', Ci(24, 30, 14, fs_('#ff7a5a', '#c2453a', 2)) + P('M12,24 L36,24 M14,20 L34,20', st('#ffb09a', 1.6) + ' opacity="0.8"'), [30, '#5a6fb8'], '#ffb7a0'),
  // 3 night: crescent moon with two tiny stars over a dark wave
  badge(3, '#1f2a66', P('M25,8 A13,13 0 1 0 36,27 A10.5,10.5 0 1 1 25,8 Z', fs_('#ffe58a', '#b8962a', 2)) +
    P(starPath(36, 11, 4, 1.7), 'fill="#ffffff"') + P(starPath(10, 17, 2.8, 1.2), 'fill="#ffe58a"'), [33, '#2c4a8a'], '#8fb8ff'),
];
tod.forEach((g, i) => write(`tod_${i}.svg`, svg(48, 48, g)));

/* ================================ ICON ================================ */
function icon() {
  let s = `<defs><linearGradient id="iw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fe8ef"/><stop offset="0.55" stop-color="#2fb4cc"/><stop offset="1" stop-color="#1a7fae"/></linearGradient>` +
    `<clipPath id="ibd">${Ci(128, 128, 118)}</clipPath></defs>`;
  s += `<rect width="256" height="256" fill="#0f5a80"/>` + Ci(128, 128, 118, 'fill="url(#iw)"') + `<g clip-path="url(#ibd)">`;
  // light rays from the surface
  [[60, 30], [120, 34], [180, 30]].forEach(([x, w]) => { s += P(`M${x},0 L${x + w},0 L${x + w * 2.2},256 L${x + w * 0.4},256 Z`, 'fill="#ffffff" opacity="0.16"'); });
  s += P('M0,30 Q32,20 64,30 T128,30 T192,30 T256,30 L256,0 L0,0 Z', 'fill="#c8fbff" opacity="0.55"');
  // sand
  s += P('M0,222 Q70,204 128,214 Q196,202 256,218 L256,256 L0,256 Z', 'fill="#f3dfa8"') + P('M30,232 l6,0 M190,230 l8,0', st('#d8bf80', 3));
  s += '</g>' + Ci(128, 128, 118, st('#fff3c4', 8));
  const L = S.line;
  // shoulders (black band) under the head
  s += P('M48,236 Q52,186 112,180 Q172,186 178,236 Z', fs_(S.blk, L, 6));
  // ears
  for (const x of [62, 162]) s += Ci(x, 66, 26, fs_(S.blk, L, 6)) + Ci(x - 6, 59, 7, `fill="${S.blkHi}"`);
  // snorkel on her left (viewer's right in a front view), behind the head edge
  const sn = 'M168,160 Q186,160 186,140 L186,44';
  s += P(sn, st(S.snorkLine, 18)) + P(sn, st(S.snork, 11)) + P('M182,130 L182,60', st('#fff3a8', 3)) +
    `<rect x="174" y="26" width="24" height="20" rx="7" ${fs_(S.snorkTip, S.snorkLine, 5)}/>`;
  // head
  s += clip('ih', E(112, 130, 66, 56)) + E(112, 130, 66, 56, `fill="${S.furS}"`) + `<g clip-path="url(#ih)">` + E(106, 124, 64, 54, `fill="${S.fur}"`) + '</g>' +
    E(112, 130, 66, 56, st(L, 6)) + E(78, 96, 14, 6, `${rot(-24, 78, 96)} fill="#ffffff"`);
  // mask pushed up on the forehead: strap + two lenses in a pink frame
  s += P('M48,104 Q112,72 176,104', st(S.strapLine, 15)) + P('M48,104 Q112,72 176,104', st(S.strap, 9));
  s += P('M76,86 Q76,70 94,70 L130,70 Q148,70 148,86 Q148,100 132,100 Q120,100 112,94 Q104,100 92,100 Q76,100 76,86 Z', fs_(S.strap, S.strapLine, 5)) +
    E(95, 85, 12, 9, fs_(S.lens, '#3a7a9a', 3)) + E(129, 85, 12, 9, fs_(S.lens, '#3a7a9a', 3)) + P('M88,82 L94,78 M122,82 L128,78', st('#ffffff', 3));
  s += Ci(112, 72, 6, fs_(S.pearl, S.pearlLine, 3));
  // eye patches + big eyes
  for (const [x, a] of [[88, 30], [136, -30]]) s += E(x, 132, 17, 22, `${rot(a, x, 132)} fill="${S.blk}"`) +
    Ci(x + (a > 0 ? 2 : -2), 132, 10, `fill="${S.eye}" stroke="#ffffff" stroke-width="3"`) + Ci(x + (a > 0 ? -1 : -5), 128, 4.4, 'fill="#ffffff"') + Ci(x + (a > 0 ? 5 : 1), 137, 2, 'fill="#ffffff"');
  s += P('M103,150 Q112,145 121,150 Q119,157 112,158 Q105,157 103,150 Z', fs_(S.nose, L, 3)) + E(109, 150, 3, 1.4, 'fill="#ffffff" opacity="0.6"');
  s += P('M112,158 L112,162 M101,161 Q106,170 112,163 Q118,170 123,161', st(L, 4));
  s += E(70, 158, 10, 6, `fill="${S.blush}" opacity="0.85"`) + E(154, 158, 10, 6, `fill="${S.blush}" opacity="0.85"`);
  // pink cupcake in front, bottom right
  s += `<g transform="translate(156,152) scale(1.45)">` + cupcake(0, 'ic') + '</g>';
  // bubbles
  [[44, 154, 9], [34, 124, 6], [50, 102, 4], [214, 118, 7], [226, 90, 4.5]].forEach(([x, y, r]) => { s += Ci(x, y, r, st('#ffffff', 3) + ' opacity="0.9"') + Ci(x - r * 0.35, y - r * 0.35, r * 0.25, 'fill="#ffffff"'); });
  return s;
}
write('icon.svg', svg(256, 256, icon()));

console.log('wrote', files.length, 'files to', OUT);
