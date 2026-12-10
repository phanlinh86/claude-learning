// Bao's Comet Nursery — character & item art generator (DESIGN.md §3, §4).
// Usage: node tools/art-characters/gen.js [outDir]
// Writes 100 % original, hand-written SVGs into game/assets/default/. No dependencies.
// Style: 3 px outlines (viewBox scale) in a darker shade of the fill, round joins,
// one flat darker shade on the lower/right + one highlight, no filters / text / images.
// Files: egg_1..8, egg_crack, shell_l/r, bao_0/1/drop/happy/worry, baby, fairy (Beep),
//        gauge, bubble, icon, nest, nest_front, vine.
'use strict';
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2] || path.join(__dirname, '../../game/assets/default');

// ---------- helpers ----------
const n2 = v => +(+v).toFixed(2);
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const toHex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return toHex(A.map((v, i) => v + (B[i] - v) * t)); };

const svg = (w, h, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>\n`;
const E = (cx, cy, rx, ry, a = '') => `<ellipse cx="${n2(cx)}" cy="${n2(cy)}" rx="${n2(rx)}" ry="${n2(ry)}"${a}/>`;
const Ci = (cx, cy, r, a = '') => `<circle cx="${n2(cx)}" cy="${n2(cy)}" r="${n2(r)}"${a}/>`;
const P = (d, a = '') => `<path d="${d}"${a}/>`;
const R = (x, y, w, h, rx, a = '') => `<rect x="${n2(x)}" y="${n2(y)}" width="${n2(w)}" height="${n2(h)}" rx="${n2(rx)}"${a}/>`;
const fillA = (f, o, sw) => ` fill="${f}" stroke="${o}" stroke-width="${n2(sw)}" stroke-linejoin="round" stroke-linecap="round"`;
const lineA = (o, sw, op) => ` fill="none" stroke="${o}" stroke-width="${n2(sw)}" stroke-linejoin="round" stroke-linecap="round"${op != null ? ` stroke-opacity="${op}"` : ''}`;
const pts2d = pts => pts.map((p, i) => (i ? 'L' : 'M') + n2(p[0]) + ',' + n2(p[1])).join('') + 'Z';
// closed Catmull-Rom spline through points → smooth cubic path
function smooth(pts, closed = true) {
  const n = pts.length, g = i => pts[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  let d = `M${n2(pts[0][0])},${n2(pts[0][1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2);
    d += `C${n2(p1[0] + (p2[0] - p0[0]) / 6)},${n2(p1[1] + (p2[1] - p0[1]) / 6)} ${n2(p2[0] - (p3[0] - p1[0]) / 6)},${n2(p2[1] - (p3[1] - p1[1]) / 6)} ${n2(p2[0])},${n2(p2[1])}`;
  }
  return d + (closed ? 'Z' : '');
}
function star(cx, cy, Ro, r, n = 5, rot = -90) {
  const p = [];
  for (let i = 0; i < 2 * n; i++) { const a = (rot + i * 180 / n) * Math.PI / 180, q = i % 2 ? r : Ro; p.push([cx + q * Math.cos(a), cy + q * Math.sin(a)]); }
  return pts2d(p);
}
// 4-point sparkle with curved sides
function sparkle(cx, cy, Rr) {
  const k = Rr * 0.18;
  return `M${n2(cx)},${n2(cy - Rr)}Q${n2(cx + k)},${n2(cy - k)} ${n2(cx + Rr)},${n2(cy)}Q${n2(cx + k)},${n2(cy + k)} ${n2(cx)},${n2(cy + Rr)}` +
    `Q${n2(cx - k)},${n2(cy + k)} ${n2(cx - Rr)},${n2(cy)}Q${n2(cx - k)},${n2(cy - k)} ${n2(cx)},${n2(cy - Rr)}Z`;
}
// arc path on a circle, angles in degrees (0 = +x, clockwise on screen)
function arc(cx, cy, r, a0, a1) {
  const p = a => [cx + r * Math.cos(a * Math.PI / 180), cy + r * Math.sin(a * Math.PI / 180)];
  const [x0, y0] = p(a0), [x1, y1] = p(a1);
  return `M${n2(x0)},${n2(y0)}A${n2(r)},${n2(r)} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} ${a1 > a0 ? 1 : 0} ${n2(x1)},${n2(y1)}`;
}
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// A file-context: unique ids + stroke width (so nested scaled drawings keep 3 px outlines)
function ctx(prefix, sw = 3) { let k = 0; return { id: () => `${prefix}${++k}`, sw }; }
// one-step shading: shape in shade colour, then the same shape shifted up-left in the base colour clipped to it, then the outline
function shaded(c, shape, base, shade, out, dx = -6, dy = -6) {
  const id = c.id();
  return `<clipPath id="${id}">${shape}</clipPath>` +
    `<g fill="${shade}">${shape}</g>` +
    `<g clip-path="url(#${id})"><g fill="${base}" transform="translate(${dx} ${dy})">${shape}</g></g>` +
    `<g fill="none" stroke="${out}" stroke-width="${n2(c.sw)}" stroke-linejoin="round" stroke-linecap="round">${shape}</g>`;
}

// ---------- the egg shape (centre (64,64), inside a circle of radius 58) — unchanged: physics depends on it ----------
function eggPoints(cx = 64, cy = 64, H = 58, W = 52, n = 40) {
  const raw = [];
  for (let i = 0; i < n; i++) {
    const t = 2 * Math.PI * i / n, s = -Math.cos(t);          // s = -1 top, +1 bottom
    raw.push([Math.sin(t) * (1 + 0.13 * s), s]);
  }
  const mx = Math.max(...raw.map(p => Math.abs(p[0])));
  let pts = raw.map(([x, s]) => [x / mx * W, s * H]);
  const rmax = Math.max(...pts.map(p => Math.hypot(p[0], p[1])));
  const k = rmax > H ? H / rmax : 1;                        // keep inside the 58 circle
  return pts.map(([x, y]) => [cx + x * k, cy + y * k]);
}
const EGG = smooth(eggPoints());

// ---------- palettes ----------
const EGGS = {
  1: { name: 'Stardust', base: '#d3f6e5', pat: '#7fd0ad', pat2: '#ffffff', out: '#3c8a68' },
  2: { name: 'Comet', base: '#8fd0f4', pat: '#ffffff', pat2: '#3f86bd', out: '#2b6592' },
  3: { name: 'Bubblegum Moon', base: '#f78fbb', pat: '#de6a9d', pat2: '#ffc6de', out: '#9a3363' },
  4: { name: 'Ringed', base: '#b7a2ec', pat: '#f6efff', pat2: '#7d66c4', out: '#5b4699' },
  5: { name: 'Nebula', base: '#5fd0bd', pat: '#2c9a89', pat2: '#e2fbf5', out: '#1f6f62' },
  6: { name: 'Mars', base: '#e2603f', pat: '#9e3020', pat2: '#ffe0cc', out: '#a3361f' },
  7: { name: 'Galaxy', base: '#3f4aac', pat: '#ffffff', pat2: '#a9b4ff', rim: '#b9c2ff', out: '#1f2766' },
  8: { name: 'Golden Sun', base: '#f6c445', pat: '#d8961f', pat2: '#fff4c4', out: '#946112' },
};
// Bao the panda astronaut
const PD = {
  fur: '#fbf6ee', furS: '#e7ddd2', furO: '#a8988a',
  dark: '#3b3346', darkS: '#2f2839', darkO: '#221c2a', darkHi: '#5a5068',
  cheek: '#ff9fb0', eye: '#1e1826', mouth: '#7a2a3c', tongue: '#ff8a9a',
  pack: '#6fd6c2', packS: '#4fb8a6', packO: '#2a7a6c', metal: '#c9c3e6', metalS: '#a8a1cf', metalO: '#6a6394',
  glass: '#dff4ff', rim: '#bfe4fb', rimO: '#5f93bd',
  flame: '#ff8a6e', flameO: '#d4583f', flame2: '#ffc9ad', flame3: '#fff4ec',
};

// ---------- eggs ----------
function eggFace(k, P_, c) {
  const f = 1.4 - (k - 1) * 0.065;           // small eggs get a relatively bigger face
  const ex = 15 * f, ey = 70, er = 6.2 * f, my = ey + 11 * f;
  const eye = mix(P_.out, '#140c24', 0.55);
  let s = '';
  const cheek = k === 3 ? '#c9407a' : k === 7 ? '#ff8fb8' : '#ff7f9c';
  const cop = k === 3 ? 0.75 : k === 7 ? 0.7 : 0.55;
  s += E(64 - ex - 7 * f, ey + 8 * f, 5.5 * f, 3.4 * f, ` fill="${cheek}" fill-opacity="${cop}"`) +
       E(64 + ex + 7 * f, ey + 8 * f, 5.5 * f, 3.4 * f, ` fill="${cheek}" fill-opacity="${cop}"`);
  const eyeFill = k === 7 ? '#0d1030' : eye;
  for (const sx of [-1, 1]) {
    const x = 64 + sx * ex;
    s += Ci(x, ey, er, ` fill="${eyeFill}"` + (k === 7 ? ' stroke="#d4daff" stroke-width="2"' : ''));
    s += Ci(x - er * 0.32, ey - er * 0.36, er * (k >= 5 ? 0.38 : 0.32), ' fill="#ffffff"');
    if (k >= 7) s += Ci(x + er * 0.35, ey + er * 0.35, er * 0.16, ' fill="#ffffff"');
  }
  const mw = 7.5 * f, mcol = k === 7 ? '#dfe3ff' : eye;
  if (k <= 5) {
    s += P(`M${n2(64 - mw)},${n2(my)}Q64,${n2(my + mw * 0.95)} ${n2(64 + mw)},${n2(my)}`, lineA(mcol, 3.2 * Math.max(1, f * 0.85)));
  } else {
    const w = mw * 1.15, d = `M${n2(64 - w)},${n2(my - 1)}Q64,${n2(my + w * 1.5)} ${n2(64 + w)},${n2(my - 1)}Z`;
    const id = c.id();
    s += `<clipPath id="${id}"><path d="${d}"/></clipPath>` + P(d, ` fill="${k === 7 ? '#151a48' : '#7a2a3c'}"`) +
      `<g clip-path="url(#${id})">${E(64, my + w * 0.95, w * 0.6, w * 0.4, ' fill="#ff8a9a"')}</g>` + P(d, lineA(k === 7 ? '#dfe3ff' : eye, 2.6));
  }
  if (k === 8) { // tiny happy brows
    s += P(`M${n2(64 - ex - 4)},${n2(ey - er - 5)}Q${n2(64 - ex)},${n2(ey - er - 8)} ${n2(64 - ex + 4)},${n2(ey - er - 5)}`, lineA(eye, 2.4)) +
         P(`M${n2(64 + ex - 4)},${n2(ey - er - 5)}Q${n2(64 + ex)},${n2(ey - er - 8)} ${n2(64 + ex + 4)},${n2(ey - er - 5)}`, lineA(eye, 2.4));
  }
  return s;
}
function eggPattern(k, c) {
  const r = rng(k * 977 + 13);
  // keep patterns off the face box (x 34–94, y 56–96)
  const offFace = (x, y, pad = 0) => !(x > 34 - pad && x < 94 + pad && y > 54 - pad && y < 98 + pad);
  let s = '';
  if (k === 1) { // Stardust: lots of tiny dots + three little twinkles
    let n = 0;
    while (n < 22) {
      const x = 12 + r() * 104, y = 8 + r() * 114;
      if (!offFace(x, y, 3)) continue;
      s += Ci(x, y, 2 + r() * 1.8, ` fill="${c.pat}"`); n++;
    }
    [[44, 26, 7], [96, 40, 6], [92, 110, 5.5], [24, 92, 5]].forEach(([x, y, q]) => {
      s += P(sparkle(x, y, q), ` fill="${c.pat2}" stroke="${c.pat}" stroke-width="1.6" stroke-linejoin="round"`);
    });
  } else if (k === 2) { // Comet: one comet streaking up-right across the top
    const hx = 90, hy = 30, hr = 9, tx = 20, ty = 56;
    const ang = Math.atan2(hy - ty, hx - tx), nx = -Math.sin(ang), ny = Math.cos(ang);
    const tail = (w, tip) => `M${n2(hx + nx * w)},${n2(hy + ny * w)}Q${n2((hx + tip[0]) / 2 + nx * w * 0.5)},${n2((hy + tip[1]) / 2 + ny * w * 0.5)} ${n2(tip[0])},${n2(tip[1])}` +
      `Q${n2((hx + tip[0]) / 2 - nx * w * 0.5)},${n2((hy + tip[1]) / 2 - ny * w * 0.5)} ${n2(hx - nx * w)},${n2(hy - ny * w)}Z`;
    s += P(tail(hr, [tx, ty]), ` fill="${c.pat}" fill-opacity="0.55"`);
    s += P(tail(hr * 0.55, [tx + 16, ty - 4]), ` fill="${c.pat}" fill-opacity="0.75"`);
    s += Ci(hx, hy, hr, fillA(c.pat, c.pat2, 2.6)) + Ci(hx - 2.5, hy - 2.5, 3, ' fill="#e6f6ff"');
    // tiny star specks lower down
    [[24, 96, 2.6], [104, 92, 3], [46, 116, 2.4], [86, 114, 2.8], [108, 60, 2.2]].forEach(([x, y, q]) => { s += P(star(x, y, q * 1.6, q * 0.7, 4, -90), ` fill="${c.pat}"`); });
  } else if (k === 3) { // Bubblegum Moon: round craters with a light lower rim
    [[38, 30, 11], [86, 22, 8], [104, 62, 9], [22, 76, 8], [64, 114, 11], [100, 104, 8], [30, 108, 7], [62, 42, 4.5]]
      .forEach(([x, y, q]) => {
        s += Ci(x, y, q, ` fill="${c.pat}"`) + P(arc(x, y, q - 1.5, 20, 150), lineA(c.pat2, 2.4)) + Ci(x - q * 0.15, y - q * 0.15, q * 0.55, ` fill="${mix(c.pat, c.out, 0.18)}"`);
      });
  } else if (k === 4) { // Ringed: a planet ring band wrapping diagonally above the face
    const rot = ` transform="rotate(-18 64 40)"`;
    s += E(64, 40, 74, 15, ` fill="none" stroke="${c.out}" stroke-width="14" stroke-opacity="0.55"${rot}`);
    s += E(64, 40, 74, 15, ` fill="none" stroke="${c.pat}" stroke-width="10"${rot}`);
    s += E(64, 40, 74, 15, ` fill="none" stroke="${c.pat2}" stroke-width="2" stroke-opacity="0.8"${rot}`);
    // band above/below (planet stripes) + little moons
    s += E(64, 112, 70, 10, ` fill="${c.pat2}" fill-opacity="0.35"`);
    s += Ci(22, 92, 4.2, fillA(c.pat, c.pat2, 1.6)) + Ci(106, 96, 3.2, fillA(c.pat, c.pat2, 1.6));
  } else if (k === 5) { // Nebula: soft clouds + a swirl
    s += Ci(98, 30, 20, ` fill="${c.pat2}" fill-opacity="0.35"`) + Ci(24, 46, 16, ` fill="${c.pat2}" fill-opacity="0.3"`) + Ci(30, 112, 20, ` fill="${c.pat}" fill-opacity="0.35"`) + Ci(104, 112, 18, ` fill="${c.pat}" fill-opacity="0.35"`);
    const sp = [];
    for (let i = 0; i <= 40; i++) { const t = i / 40, a = t * Math.PI * 3.2, rr = 3 + t * 21; sp.push([60 + rr * Math.cos(a), 30 + rr * Math.sin(a) * 0.75]); }
    s += P(smooth(sp, false), lineA(c.pat, 5.5)) + P(smooth(sp.slice(14), false), lineA(c.pat2, 2.2, 0.9));
    [[100, 72, 3], [26, 76, 2.6], [82, 110, 2.4], [16, 96, 2]].forEach(([x, y, q]) => { s += Ci(x, y, q, ` fill="${c.pat2}"`); });
  } else if (k === 6) { // Mars: wavy dune stripes (light + dark, so they read without colour) + 2 craters
    const wave = (y, amp, ph) => { const p = []; for (let x = -4; x <= 132; x += 6) p.push([x, y + amp * Math.sin(x / 128 * Math.PI * 4 + ph)]); return smooth(p, false); };
    s += P(wave(18, 3.4, 0), lineA(c.pat, 8)) + P(wave(36, 3.4, 1.6), lineA(c.pat2, 7)) + P(wave(104, 3.4, 0.8), lineA(c.pat, 9));
    s += P(wave(118, 2.4, 2.2), lineA(c.pat2, 6));
    s += Ci(20, 74, 5, ` fill="${c.pat}" fill-opacity="0.6"`) + Ci(108, 78, 4, ` fill="${c.pat}" fill-opacity="0.6"`);
  } else if (k === 7) { // Galaxy: tiny spiral + star sprinkles
    const sp = [];
    for (let i = 0; i <= 36; i++) { const t = i / 36, a = t * Math.PI * 2.6, rr = 2 + t * 15; sp.push([82 + rr * Math.cos(a), 30 + rr * Math.sin(a) * 0.7]); }
    s += P(smooth(sp, false), lineA(c.pat2, 4)) + Ci(82, 30, 4, ` fill="${c.pat}"`);
    const st = [[34, 30, 7], [52, 16, 4.5], [108, 54, 5], [22, 62, 4.5], [106, 84, 5.5], [30, 100, 6], [88, 110, 7], [58, 114, 4]];
    st.forEach(([x, y, q], i) => { s += P(star(x, y, q, q * 0.45, 5, -90 + i * 17), ` fill="${c.pat}" stroke="${c.pat}" stroke-width="1" stroke-linejoin="round"`); });
    let n = 0;
    while (n < 16) { const x = 14 + r() * 100, y = 10 + r() * 110; if (!offFace(x, y, 4)) continue; s += Ci(x, y, 1 + r() * 1.2, ` fill="${n % 3 ? c.pat2 : c.pat}"`); n++; }
  } else if (k === 8) { // Golden Sun: sun rays around the rim + scale arcs at the bottom + sparkle
    for (let i = 0; i < 16; i++) {
      const a0 = (i * 22.5 - 5) * Math.PI / 180, a1 = (i * 22.5 + 5) * Math.PI / 180, ri = 44, ro = 90;
      s += P(pts2d([[64 + ri * Math.cos((a0 + a1) / 2), 64 + ri * Math.sin((a0 + a1) / 2)], [64 + ro * Math.cos(a0 - 0.08), 64 + ro * Math.sin(a0 - 0.08)], [64 + ro * Math.cos(a1 + 0.08), 64 + ro * Math.sin(a1 + 0.08)]]),
        ` fill="${i % 2 ? '#ffe28a' : c.pat}" fill-opacity="${i % 2 ? 0.95 : 0.85}"`);
    }
    s += Ci(64, 64, 42, ` fill="none" stroke="${c.pat}" stroke-width="2.4" stroke-dasharray="4 6" stroke-opacity="0.8"`);
    s += P(sparkle(92, 26, 10), ` fill="${c.pat2}" stroke="#ffffff" stroke-width="1.2"`) + P(sparkle(104, 44, 4.5), ' fill="#ffffff"');
  }
  return s;
}
function eggBody(k, c, withFace = true) {
  const p = EGGS[k], clip = c.id();
  let s = `<clipPath id="${clip}"><path d="${EGG}"/></clipPath>`;
  s += P(EGG, ` fill="${p.base}"`);
  s += `<g clip-path="url(#${clip})">` + eggPattern(k, { ...p, id: c.id }) +
    // flat shade: the egg minus a copy shifted up-left → crescent on the lower right
    `<path d="${EGG}M0,0H200V200H0Z" transform="translate(-9 -8)" fill-rule="evenodd" fill="${p.out}" fill-opacity="0.2"/>` +
    (p.rim ? P(EGG, ` fill="none" stroke="${p.rim}" stroke-width="10"`) : '') + `</g>`;
  // highlight
  s += E(38, 34, 7.5, 13, ` fill="#ffffff" fill-opacity="0.62" transform="rotate(32 38 34)"`) + Ci(29, 54, 3.2, ' fill="#ffffff" fill-opacity="0.62"');
  if (withFace) s += eggFace(k, p, c);
  s += P(EGG, ` fill="none" stroke="${p.out}" stroke-width="${n2(c.sw)}" stroke-linejoin="round"`);
  return s;
}
const eggSvg = k => svg(128, 128, eggBody(k, ctx('e' + k + '_')));

function crackSvg() {
  const zz = [[14, 62], [24, 54], [32, 64], [42, 52], [52, 63], [62, 50], [72, 62], [82, 51], [92, 63], [102, 53], [114, 60]];
  const d = zz.map((p, i) => (i ? 'L' : 'M') + p[0] + ',' + p[1]).join('');
  const b1 = 'M62,50L58,40L64,32', b2 = 'M92,63L96,74L90,82', b3 = 'M32,64L28,74';
  const all = [d, b1, b2, b3];
  return svg(128, 128, all.map(x => P(x, lineA('#8a5a10', 7.5))).join('') + all.map(x => P(x, lineA('#fff6dc', 3.4))).join(''));
}
function shellSvg(right) {
  // a cup-shaped half shell with a zig-zag top edge, tilted outwards, with a little ray mark
  const pts = [[8, 30], [14, 22], [20, 30], [27, 20], [33, 29], [40, 19], [46, 28], [52, 21], [57, 30]];
  const top = pts.map((p, i) => (i ? 'L' : 'M') + p[0] + ',' + p[1]).join('');
  const d = top + 'C58,46 48,58 32,58C16,58 6,46 8,30Z';
  const inner = 'M12,30L16,26L20,32L27,24L33,31L40,23L46,30L52,25L54,31C50,36 16,36 12,30Z';
  const c = ctx('s' + (right ? 'r' : 'l'));
  const body = `<g transform="rotate(${right ? 18 : -18} 32 36)">` + P(inner, ` fill="#fff3cf"`) +
    shaded(c, `<path d="${d}"/>`, EGGS[8].base, '#dea533', EGGS[8].out, -5, -5) +
    P('M30,42L34,50L38,42', lineA('#d8961f', 2.4)) +
    P('M18,40Q20,48 27,51', lineA('#ffffff', 3, 0.7)) + `</g>`;
  return svg(64, 64, right ? `<g transform="translate(64 0) scale(-1 1)">${body}</g>` : body);
}

// ---------- Bao the panda astronaut — 160 × 160 box, body centre (80,70), paws holding point (80,132) ----------
// Geometry is identical in every frame; only flames, arm bend, paws and face change.
const HELM = { cx: 80, cy: 44, r: 37 };
function flame(x, y0, L, w) {
  const tear = (ww, LL) => `M${n2(x - ww)},${n2(y0)}C${n2(x - ww)},${n2(y0 + LL * 0.45)} ${n2(x - 2)},${n2(y0 + LL * 0.8)} ${n2(x)},${n2(y0 + LL)}C${n2(x + 2)},${n2(y0 + LL * 0.8)} ${n2(x + ww)},${n2(y0 + LL * 0.45)} ${n2(x + ww)},${n2(y0)}Z`;
  return P(tear(w, L), fillA(PD.flame, PD.flameO, 2.4)) + P(tear(w * 0.62, L * 0.7), ` fill="${PD.flame2}"`) + P(tear(w * 0.3, L * 0.4), ` fill="${PD.flame3}"`);
}
// head inside the helmet (ears, face, patches, eyes, nose, mouth) + the helmet glass on top
function baoHead(c, face) {
  const C = PD;
  let s = '';
  // helmet back (very faint tint so the head reads as "inside")
  s += Ci(HELM.cx, HELM.cy, HELM.r, ` fill="${C.glass}" fill-opacity="0.22"`);
  // ears
  for (const sd of [-1, 1]) {
    s += Ci(80 + sd * 20.5, 25.5, 10.5, fillA(C.dark, C.darkO, c.sw)) + Ci(80 + sd * 20.5, 27, 4.6, ` fill="${C.darkHi}"`);
  }
  // head
  s += shaded(c, Ci(80, 48, 27), C.fur, C.furS, C.furO, -5, -5);
  // eye patches (tilted teardrops)
  for (const sd of [-1, 1]) s += E(80 + sd * 11.5, 47, 8.6, 10.6, ` fill="${C.dark}" transform="rotate(${sd * -28} ${80 + sd * 11.5} 47)"`);
  // eyes
  if (face === 'happy') {
    for (const sd of [-1, 1]) s += P(`M${80 + sd * 11.5 - 5},${48}Q${80 + sd * 11.5},${40} ${80 + sd * 11.5 + 5},${48}`, lineA('#ffffff', 3));
  } else {
    for (const sd of [-1, 1]) {
      const x = 80 + sd * 11;
      s += Ci(x, 46, 5.6, ' fill="#ffffff"') + Ci(x + sd * 0.4, 46.8, 4, ` fill="${C.eye}"`) + Ci(x - 1.4, 44.6, 1.7, ' fill="#ffffff"');
    }
  }
  if (face === 'worry') {
    s += P('M62,33Q67,29 74,32', lineA(C.dark, 2.8)) + P('M98,33Q93,29 86,32', lineA(C.dark, 2.8));
  }
  // cheeks
  s += E(59, 60, 5.4, 3.4, ` fill="${C.cheek}" fill-opacity="0.9"`) + E(101, 60, 5.4, 3.4, ` fill="${C.cheek}" fill-opacity="0.9"`);
  // nose
  s += P('M75,55Q80,52.5 85,55Q84,59 80,60Q76,59 75,55Z', ` fill="${C.dark}"`) + E(78.5, 55, 1.6, 0.9, ` fill="${C.darkHi}"`);
  // mouth
  const openMouth = (w, h) => {
    const d = `M${80 - w},62Q80,${62 + h} ${80 + w},62Z`, id = c.id();
    return `<clipPath id="${id}"><path d="${d}"/></clipPath>` + P(d, ` fill="${C.mouth}"`) +
      `<g clip-path="url(#${id})">${E(80, 62 + h * 0.62, w * 0.62, h * 0.32, ` fill="${C.tongue}"`)}</g>` + P(d, lineA(C.darkO, 2.2));
  };
  if (face === 'idle') s += P('M80,60L80,62M74,62Q77,66 80,62Q83,66 86,62', lineA(C.darkO, 2.2));
  else if (face === 'drop') s += P('M80,60L80,62', lineA(C.darkO, 2.2)) + E(80, 66, 3.6, 4, fillA(C.mouth, C.darkO, 2));
  else if (face === 'happy') s += openMouth(8, 12);
  else if (face === 'worry') s += E(80, 65, 2.8, 3.2, fillA(C.mouth, C.darkO, 2));
  // helmet glass: rim + glints (+ a sweat drop when worried)
  s += Ci(HELM.cx, HELM.cy, HELM.r, ` fill="none" stroke="${C.rimO}" stroke-width="5.5"`) + Ci(HELM.cx, HELM.cy, HELM.r, ` fill="none" stroke="${C.rim}" stroke-width="2.4"`);
  s += P(arc(HELM.cx, HELM.cy, HELM.r - 5, 150, 196), lineA('#ffffff', 4.5, 0.9)) + Ci(HELM.cx + (HELM.r - 5) * Math.cos(3.62), HELM.cy + (HELM.r - 5) * Math.sin(3.62), 2.4, ' fill="#ffffff" fill-opacity="0.9"');
  s += P(arc(HELM.cx, HELM.cy, HELM.r - 6, 20, 50), lineA('#ffffff', 3, 0.45));
  if (face === 'worry') s += P('M106,22Q111,30 106,33Q101,30 106,22Z', fillA('#cdeeff', '#5c97c0', 1.8));
  return s;
}
function panda(c, o) {
  const C = PD, sw = c.sw, arms = o.arms || 'hold', face = o.face || 'idle', fl = o.flame || 'long', fr = o.frame || 0;
  let s = '';
  // jet flames (behind) — coral/peach, never gold
  const L = { long: 30, mid: 22, short: 14 }[fl];
  for (const sd of [-1, 1]) s += flame(80 + sd * 33, 110, L, 6.5);
  // jetpack: two mint canisters peeking out on both sides + the pack plate
  s += R(52, 72, 56, 40, 10, fillA(C.packS, C.packO, sw));
  for (const sd of [-1, 1]) {
    const x = 80 + sd * 33;
    s += P(`M${x - 6},104L${x - 7.5},112L${x + 7.5},112L${x + 6},104Z`, fillA(C.metalS, C.metalO, 2.4));
    s += shaded(c, R(x - 10, 70, 20, 37, 9), C.pack, C.packS, C.packO, -4, -4);
    s += R(x - 6, 76, 3.5, 20, 1.75, ' fill="#ffffff" fill-opacity="0.55"');
    s += Ci(x, 99, 2.6, ` fill="${C.flame}" stroke="${C.packO}" stroke-width="1.4"`);
  }
  // legs (little plum feet dangling)
  for (const sd of [-1, 1]) s += E(80 + sd * 14, 113, 9, 7.5, fillA(C.dark, C.darkO, sw)) + E(80 + sd * 14 - 2, 110.5, 3.5, 2, ` fill="${C.darkHi}"`);
  // body
  s += shaded(c, E(80, 93, 26, 23), C.fur, C.furS, C.furO, -5, -5);
  // dark shoulder band (classic panda) + mission badge
  s += P('M56,86Q80,78 104,86L104,90Q80,83 56,90Z', ` fill="${C.dark}"`);
  s += Ci(92, 100, 6, fillA(C.pack, C.packO, 2)) + P(star(92, 100.3, 3.8, 1.6, 5, -90), ' fill="#ffffff"');
  // arms
  for (const sd of [-1, 1]) {
    const sx = 80 + sd * 21;
    let d, hx, hy;
    if (arms === 'open') { hx = 80 + sd * 20; hy = 124; d = `M${sx},88Q${80 + sd * 31},110 ${hx},${hy}`; }
    else { hx = 80 + sd * 7; hy = 125.5; const bx = fr ? 27 : 31, by = fr ? 114 : 108; d = `M${sx},88Q${80 + sd * bx},${by} ${hx},${hy}`; }
    s += P(d, lineA(C.darkO, 7.5 + 2 * sw)) + P(d, lineA(C.dark, 7.5));
    s += Ci(hx, hy, 6.5, fillA(C.dark, C.darkO, sw)) + Ci(hx - sd * 1.6, hy + 1.4, 2, ` fill="${C.cheek}" fill-opacity="0.8"`);
  }
  // neck ring of the suit
  s += E(80, 78, 25, 6.5, fillA(C.metal, C.metalO, sw)) + P('M60,77Q80,82 100,77', lineA('#ffffff', 2, 0.7));
  s += baoHead(c, face);
  return s;
}
const baoSvg = o => svg(160, 160, panda(ctx('bao'), o));

// ---------- baby moon-chick (128, centre (64,64)) ----------
function babySvg() {
  const c = ctx('bb'), body = '#f3edff', bodyS = '#ddd1f6', out = '#8a78b8', peach = '#ffb999', peachO = '#c06f4f';
  let s = '';
  // antenna with a star bobble (pale cyan, not gold)
  s += P('M64,34Q60,22 70,14', lineA(out, 3)) + P(star(71, 13, 8, 3.6, 5, -80), fillA('#c4f3ff', '#4f9fb8', 2.4));
  // feet
  s += E(53, 103, 7, 4.5, fillA(peach, peachO, 2.6)) + E(75, 103, 7, 4.5, fillA(peach, peachO, 2.6));
  // left wing (resting) behind body
  s += E(30, 74, 9, 13, fillA(bodyS, out, c.sw) + ' transform="rotate(25 30 74)"');
  // fluffy round body
  const pts = []; for (let i = 0; i < 36; i++) { const t = i / 36 * Math.PI * 2, rr = 34 + 1.8 * Math.cos(t * 12); pts.push([64 + rr * Math.cos(t), 66 + rr * Math.sin(t)]); }
  s += shaded(c, `<path d="${smooth(pts)}"/>`, body, bodyS, out, -5, -5);
  // head tuft
  s += P('M58,33Q60,25 64,31Q67,24 70,33', fillA(body, out, 2.4));
  // crescent moon mark on the belly
  s += P('M57,82A11,11 0 1,0 74,94A9,9 0 1,1 57,82Z', ` fill="${bodyS}"`);
  // waving right wing
  s += E(101, 50, 8, 13, fillA(body, out, c.sw) + ' transform="rotate(-35 101 50)"') + P('M97,46Q101,52 99,58', lineA(bodyS, 2));
  // face
  for (const sd of [-1, 1]) { const x = 64 + sd * 12; s += Ci(x, 60, 5.4, ' fill="#2d2440"') + Ci(x - 1.8, 58, 2, ' fill="#ffffff"') + Ci(x + 1.6, 62, 0.9, ' fill="#ffffff"'); }
  s += E(44, 70, 5, 3, ' fill="#ff9fb8" fill-opacity="0.85"') + E(84, 70, 5, 3, ' fill="#ff9fb8" fill-opacity="0.85"');
  s += P('M58,67Q64,64 70,67Q64,76 58,67Z', fillA(peach, peachO, 2.2));
  // little sparkles
  s += P(sparkle(18, 30, 6), ' fill="#ffffff" stroke="#9fd8ea" stroke-width="1.2"') + P(sparkle(112, 92, 5), ' fill="#ffffff" stroke="#9fd8ea" stroke-width="1.2"');
  return svg(128, 128, s);
}

// ---------- Beep, the rescue robot-saucer (96, centre (48,48)) ----------
function fairySvg() {
  const c = ctx('bp');
  let s = '';
  // soft tractor glow underneath
  s += P('M30,58L18,92Q48,100 78,92L66,58Z', ' fill="#b5f5e2" fill-opacity="0.13"') + P('M36,58L28,90Q48,95 68,90L60,58Z', ' fill="#e6fff8" fill-opacity="0.16"');
  // antenna
  s += P('M48,24L48,14', lineA('#6a6394', 3)) + Ci(48, 11, 4.4, fillA('#ff9e86', '#c45a44', 2.2)) + Ci(46.8, 9.8, 1.3, ' fill="#ffffff"');
  // dome (mint glass-metal) with the face
  s += shaded(c, P('M26,50A22,25 0 0,1 70,50Z'), '#a7ecd8', '#82d6bf', '#2f8a76', -4, -4);
  s += P('M33,38Q37,30 45,28', lineA('#ffffff', 3, 0.8));
  s += Ci(40, 41, 3.4, ' fill="#24324a"') + Ci(56, 41, 3.4, ' fill="#24324a"') + Ci(39, 40, 1.2, ' fill="#ffffff"') + Ci(55, 40, 1.2, ' fill="#ffffff"');
  s += P('M42,46Q48,51 54,46', lineA('#24324a', 2.2)) + E(34.5, 46, 3, 1.8, ' fill="#ff9fb4" fill-opacity="0.85"') + E(61.5, 46, 3, 1.8, ' fill="#ff9fb4" fill-opacity="0.85"');
  // saucer ring
  s += shaded(c, E(48, 55, 38, 10), '#dfdcf2', '#b9b3dc', '#6a6394', -3, -4);
  s += P('M16,53Q48,46 80,53', lineA('#ffffff', 2.2, 0.8));
  for (const [x, col] of [[22, '#ff9e86'], [36, '#8fe6ff'], [48, '#c4f3ff'], [60, '#8fe6ff'], [74, '#ff9e86']]) s += Ci(x, 57 + (Math.abs(x - 48) < 2 ? 1.5 : 0.6), 2.8, fillA(col, '#6a6394', 1.4));
  // little sparkles
  s += P(sparkle(12, 26, 5), ' fill="#ffffff" stroke="#7fc8b6" stroke-width="1.2"') + P(sparkle(84, 30, 4), ' fill="#ffffff" stroke="#7fc8b6" stroke-width="1.2"');
  return svg(96, 96, s);
}

// ---------- gravity gauge face (128, hub (64,70), no needle) ----------
function gaugeSvg() {
  const cx = 64, cy = 70, ang = a => (a - 90); // gauge angle (0 = up) → svg degrees
  let s = '';
  s += Ci(cx, cy, 54, fillA('#c9c3e6', '#6a6394', 3));
  s += P(arc(cx, cy, 51, 200, 290), lineA('#ffffff', 3, 0.6));
  s += Ci(cx, cy, 45, fillA('#1f2450', '#4a4580', 2.4));
  // coloured scale band: floaty mint → normal lilac → heavy coral
  const segs = [[-120, -40, '#7fe0c4'], [-40, 40, '#b7a2ec'], [40, 120, '#ff9a7e']];
  for (const [a0, a1, col] of segs) s += P(arc(cx, cy, 37, ang(a0), ang(a1)), lineA(col, 6));
  // ticks
  for (let a = -120; a <= 120; a += 20) {
    const major = a % 60 === 0, r0 = major ? 25 : 29, r1 = 33, t = ang(a) * Math.PI / 180;
    s += P(`M${n2(cx + r0 * Math.cos(t))},${n2(cy + r0 * Math.sin(t))}L${n2(cx + r1 * Math.cos(t))},${n2(cy + r1 * Math.sin(t))}`, lineA('#e8e4ff', major ? 3 : 1.8));
  }
  // feather (light) at lower-left
  s += `<g transform="rotate(-35 43 95)">` + P('M43,85Q49,91 43,105Q37,91 43,85Z', fillA('#e9fbf5', '#5fb8a0', 1.8)) + P('M43,88L43,107', lineA('#5fb8a0', 1.4)) + `</g>`;
  // weight (heavy) at lower-right: a little kettlebell-style weight
  s += P('M81,92Q81,87 86,87Q91,87 91,92', lineA('#d9d5ee', 2.4)) + P('M78.5,93L93.5,93L96,103Q86,106 76,103Z', fillA('#8d87b4', '#d9d5ee', 2));
  // hub base ring (needle is drawn by the renderer)
  s += Ci(cx, cy, 8, fillA('#3a3f78', '#8d87b4', 2)) + Ci(cx, cy, 3, ' fill="#8d87b4"');
  // glass glint
  s += P(arc(cx, cy, 40, 205, 245), lineA('#ffffff', 3, 0.35));
  return svg(128, 128, s);
}

// ---------- next bubble: porthole (128, glass centre (64,64)) ----------
function bubbleSvg() {
  let s = '';
  s += Ci(64, 64, 46, ' fill="#cfefff" fill-opacity="0.13"');
  s += Ci(64, 64, 51, ' fill="none" stroke="#c9c3e6" stroke-width="10"');
  s += P(arc(64, 64, 51, 200, 300), lineA('#efedff', 4, 0.8));
  s += P(arc(64, 64, 51, 20, 120), lineA('#a8a1cf', 4, 0.8));
  s += Ci(64, 64, 56, ' fill="none" stroke="#6a6394" stroke-width="3"') + Ci(64, 64, 46, ' fill="none" stroke="#6a6394" stroke-width="3"');
  for (let i = 0; i < 8; i++) { const a = (i * 45 + 22.5) * Math.PI / 180; s += Ci(64 + 51 * Math.cos(a), 64 + 51 * Math.sin(a), 2.6, fillA('#f4f2ff', '#6a6394', 1.4)); }
  s += P(arc(64, 64, 38, 200, 250), lineA('#ffffff', 5, 0.75)) + Ci(64 + 38 * Math.cos(4.5), 64 + 38 * Math.sin(4.5), 2.6, ' fill="#ffffff" fill-opacity="0.75"');
  s += P(arc(64, 64, 39, 25, 60), lineA('#ffffff', 3, 0.35));
  return svg(128, 128, s);
}

// ---------- app icon ----------
function iconSvg() {
  let s = `<rect x="0" y="0" width="256" height="256" rx="56" fill="#2b2566"/>`;
  s += Ci(128, 118, 106, ' fill="#342d78"') + Ci(128, 118, 76, ' fill="#3d3588"');
  const r = rng(77);
  for (let i = 0; i < 18; i++) s += Ci(14 + r() * 228, 14 + r() * 228, 1 + r() * 1.8, ` fill="#ffffff" fill-opacity="${n2(0.4 + r() * 0.5)}"`);
  // close-up: Bao in his helmet (body cropped by the tile) + a Golden Sun egg
  const clip = 'icclip';
  s += `<clipPath id="${clip}"><rect x="0" y="0" width="256" height="256" rx="56"/></clipPath>`;
  const mk = 2.35, c3 = ctx('im', 3 / mk);
  s += `<g clip-path="url(#${clip})"><g transform="translate(${n2(110 - 80 * mk)} ${n2(104 - 44 * mk)}) scale(${mk})">${panda(c3, { arms: 'hold', face: 'happy', flame: 'mid' })}</g></g>`;
  const ek = 0.86, c2 = ctx('ie', 3 / ek);
  s += `<g transform="translate(${n2(196 - 64 * ek)} ${n2(188 - 64 * ek)}) rotate(12 64 64) scale(${ek})">${eggBody(8, c2)}</g>`;
  s += P(sparkle(34, 40, 10), ' fill="#ffffff" fill-opacity="0.9"') + P(sparkle(224, 66, 7), ' fill="#ffffff" fill-opacity="0.8"') + P(sparkle(30, 206, 7), ' fill="#c4f3ff"');
  return svg(256, 256, s);
}

// ---------- the nursery pod (416 × 620): inner walls x 28 / 388, floor y 568, wall tops y 120 ----------
const POD = { metal: '#c3bde0', metalS: '#a39dcb', metalO: '#625b8e', panel: '#272b5e', panelLn: '#30366f', rock: '#9d97b5', rockS: '#837d9e', rockO: '#55506e', light: '#8fe6ff', lightO: '#3f8fb0' };
function nestSvg() {
  const c = ctx('pod');
  let s = '';
  // back panel between the inner faces (y 120 → floor 568), slightly past the faces so no gaps show
  s += R(24, 122, 368, 450, 0, ` fill="${POD.panel}"`);
  const pc = c.id();
  s += `<clipPath id="${pc}">${R(28, 122, 360, 446, 0)}</clipPath><g clip-path="url(#${pc})">`;
  // soft quilted hex pattern (low contrast)
  const hx = 30, hy = 26;
  let d = '';
  for (let row = 0; row < 19; row++) for (let col = 0; col < 14; col++) {
    const x = 28 + col * hx + (row % 2 ? hx / 2 : 0), y = 128 + row * hy, h = 15;
    const p = []; for (let i = 0; i < 6; i++) { const a = (60 * i + 30) * Math.PI / 180; p.push([x + h * Math.cos(a), y + h * Math.sin(a)]); }
    d += pts2d(p);
  }
  s += P(d, lineA(POD.panelLn, 2));
  // faint glow at the bottom + tiny stars
  s += E(208, 568, 200, 70, ' fill="#3a3f7c" fill-opacity="0.45"');
  const r = rng(5);
  for (let i = 0; i < 22; i++) s += Ci(36 + r() * 344, 135 + r() * 420, 0.9 + r() * 1.2, ` fill="#ffffff" fill-opacity="${n2(0.18 + r() * 0.2)}"`);
  s += P('M28,124L388,124', lineA('#1c1f48', 5));
  s += `</g>`;
  // walls: rounded lilac-silver pillars x 0–28 / 388–416, caps at y 120
  for (const x0 of [0, 388]) {
    const shape = `<path d="M${x0 + 1.5},598L${x0 + 1.5},134Q${x0 + 1.5},121.5 ${x0 + 14},121.5Q${x0 + 26.5},121.5 ${x0 + 26.5},134L${x0 + 26.5},598Z"/>`;
    s += shaded(c, shape, POD.metal, POD.metalS, POD.metalO, -6, 0);
    s += P(`M${x0 + 7},134L${x0 + 7},590`, lineA('#efedff', 3, 0.8));
    // rivets
    for (let y = 150; y < 590; y += 40) s += Ci(x0 + 20, y, 2, fillA('#e6e3f7', POD.metalO, 1.2));
    // round porthole lights
    for (const y of [200, 330, 460]) {
      s += Ci(x0 + 14, y, 7.5, fillA('#d9d5ee', POD.metalO, 2.2)) + Ci(x0 + 14, y, 4.4, fillA(POD.light, POD.lightO, 1.4)) + Ci(x0 + 12.6, y - 1.6, 1.4, ' fill="#ffffff"');
    }
    // band near the top
    s += R(x0 + 1.5, 142, 25, 6, 2, fillA(POD.metalS, POD.metalO, 2));
  }
  // pod base below the floor: metal band + cratered moon rock
  s += P('M6,600Q0,620 30,620L386,620Q416,620 410,600L398,588L18,588Z', fillA(POD.rock, POD.rockO, 3));
  s += P('M30,618L386,618Q408,616 406,604', lineA(POD.rockS, 4));
  for (const [x, y, rx] of [[60, 606, 12], [150, 610, 8], [250, 605, 14], [340, 609, 9]]) s += E(x, y, rx, rx * 0.35, fillA(POD.rockS, POD.rockO, 1.6)) + P(`M${x - rx + 2},${y - 1}Q${x},${y - rx * 0.45} ${x + rx - 2},${y - 1}`, lineA('#bdb7d4', 1.4));
  s += R(2, 566, 412, 28, 12, fillA(POD.metal, POD.metalO, 3));
  s += R(2, 582, 412, 12, 6, ` fill="${POD.metalS}"`) + P('M14,571L402,571', lineA('#efedff', 3, 0.7));
  return svg(416, 620, s);
}
function nestFrontSvg() {
  let s = '';
  // glass rim highlight down each wall, overlapping the inner face by ≤ 5 px
  for (const x of [28, 388]) {
    const xi = x === 28 ? 30.5 : 385.5;
    s += P(`M${xi},134L${xi},558`, lineA('#dff4ff', 4, 0.45)) + P(`M${xi},150L${xi},230`, lineA('#ffffff', 2.4, 0.8));
  }
  // floor lip: a rounded metal lip with little cyan lights, top at y 562
  s += R(0, 562, 416, 30, 13, fillA(POD.metal, POD.metalO, 3));
  s += R(1.5, 578, 413, 12.5, 6, ` fill="${POD.metalS}"`) + P('M14,567L402,567', lineA('#f4f2ff', 3, 0.85));
  for (let i = 0; i < 7; i++) { const x = 46 + i * 54; s += Ci(x, 578, 3.6, fillA(POD.light, POD.lightO, 1.4)) + Ci(x - 1, 577, 1.1, ' fill="#ffffff"'); }
  return svg(416, 620, s);
}

// ---------- danger line: star-light cable (400 × 40, centre line y 20) ----------
function vineSvg() {
  let d = ''; for (let x = 0; x <= 400; x += 5) d += (x ? 'L' : 'M') + x + ',' + n2(20 + Math.sin(x / 400 * Math.PI * 2 * 4) * 2.2);
  let s = P(d, lineA('#3f5f86', 5)) + P(d, lineA('#a9c6e6', 2.4));
  for (let i = 0; i < 12; i++) {
    const x = 17 + i * 33, y = 20 + Math.sin(x / 400 * Math.PI * 8) * 2.2;
    s += Ci(x, y, 9, ' fill="#cff6ff" fill-opacity="0.22"');
    if (i % 3 === 1) s += P(sparkle(x, y, 8.5), fillA('#f4fdff', '#4f9fb8', 1.6));
    else s += Ci(x, y, 5, fillA('#dff9ff', '#4f9fb8', 2)) + Ci(x - 1.4, y - 1.4, 1.6, ' fill="#ffffff"');
  }
  return svg(400, 40, s);
}

// ---------- write ----------
fs.mkdirSync(OUT, { recursive: true });
const files = {};
for (let k = 1; k <= 8; k++) files[`egg_${k}`] = eggSvg(k);
files.egg_crack = crackSvg();
files.shell_l = shellSvg(false);
files.shell_r = shellSvg(true);
files.bao_0 = baoSvg({ frame: 0, flame: 'long', arms: 'hold', face: 'idle' });
files.bao_1 = baoSvg({ frame: 1, flame: 'short', arms: 'hold', face: 'idle' });
files.bao_drop = baoSvg({ frame: 0, flame: 'mid', arms: 'open', face: 'drop' });
files.bao_happy = baoSvg({ frame: 0, flame: 'long', arms: 'hold', face: 'happy' });
files.bao_worry = baoSvg({ frame: 1, flame: 'mid', arms: 'hold', face: 'worry' });
files.baby = babySvg();
files.fairy = fairySvg();
files.gauge = gaugeSvg();
files.bubble = bubbleSvg();
files.icon = iconSvg();
files.nest = nestSvg();
files.nest_front = nestFrontSvg();
files.vine = vineSvg();
for (const [n, s] of Object.entries(files)) fs.writeFileSync(path.join(OUT, n + '.svg'), s);
for (const old of ['windsock.svg', 'windsock_calm.svg']) { const f = path.join(OUT, old); if (fs.existsSync(f)) fs.unlinkSync(f); }
console.log('wrote ' + Object.keys(files).length + ' files to ' + OUT);
