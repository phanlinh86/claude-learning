// Tinker's Puddle Fling — character & item art generator (DESIGN.md §3, §4).
// Usage: node tools/art-characters/gen.js [outDir]
// Writes hand-written, original SVGs into game/assets/default/. No dependencies.
// Tinker = a small round robot pup (silver-white metal, tangerine floppy ears, red rubber boots,
// navy screen face with big round eyes). Everything here is original art.
'use strict';
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2] || path.join(__dirname, '../../game/assets/default');

// ---------- palette (DESIGN §3) ----------
// Gold/amber ONLY for shell_gold. Outlines are a darker shade of their fill (never black).
const C = {
  // Tinker metal
  metal: '#eef1f4', metalS: '#c3cbd4', metalO: '#6f7a8a', metalL: '#ffffff',
  orange: '#ff9a3c', orangeS: '#e57a22', orangeO: '#a24d14', orangeL: '#ffc890',
  boot: '#e5413b', bootS: '#bd2b2b', bootO: '#82191c', bootL: '#ff9488',
  screen: '#24325a', screenO: '#141c36', screenL: '#3a4c80',
  eye: '#eaf6ff', pupil: '#16203f', glow: '#9fe8ff', cheek: '#ff8fb4',
  // umbrella
  umb: '#ef4148', umbS: '#c42d36', umbO: '#861a22', dot: '#ffffff',
  // water
  water: '#a9dcf5', waterS: '#78bfe2', waterO: '#3d7ea6',
  // sparkle stars (white with lilac outline — gold is reserved)
  spark: '#ffffff', sparkO: '#7a74b8',
  // shells
  shell: '#ff7a9c', shellS: '#e85a80', shellD: '#cf4570', shellO: '#a3304f', ridge: '#fff1e2', shellHalo: '#ffb3c6',
  cyan: '#8ff4ff', cyanO: '#1b8ea8',
  gold: '#ffc533', goldS: '#e8981f', goldD: '#cf7d12', goldO: '#7d4a0c', goldL: '#ffe58a', goldLL: '#fff6cf', goldHalo: '#ffe07a',
  // magnet
  bubble: '#d9f6ff', bubbleO: '#5fb3d6', mag: '#e8333c', magS: '#b9222c', magO: '#7c1219', zap: '#3fa9ff', zapO: '#1c5fa8',
  silver: '#e3e8ee', silverS: '#a9b3c0', silverO: '#5f6a7a',
  // pot
  terra: '#d27a4b', terraS: '#b05f36', terraO: '#6e3519', rim: '#e8946a', rimL: '#f6b892',
  moss: '#78b04a', mossS: '#5a9038', mossO: '#2f5a1f', mossL: '#a6d36c',
  petal: '#ffffff', petalS: '#e6e9ef', petalO: '#8a93a4', yolk: '#f6d870', yolkO: '#a87a1c',
  // flowers
  tulip: '#e8424f', tulipS: '#bf2e3e', tulipO: '#7c1624', tulipL: '#ff8f97',
  leaf: '#5fa548', leafS: '#46863a', leafO: '#285a20', leafL: '#9fd27a',
  fern: '#6cb850', fernS: '#4e963c', fernO: '#2a5f22',
  lily: '#ff9cc0', lilyS: '#ef76a2', lilyO: '#a3406a', lilyL: '#ffe0ec',
  pad: '#5aa65a', padS: '#3f8a46', padO: '#235a2a',
  sun: '#ffad33', sunS: '#f08a20', sunO: '#9a4e0e', sunC: '#7a4a24', sunCO: '#4a2a12',
  // wood
  bark: '#8a5a3a', barkS: '#6c4228', barkO: '#3f2414', barkL: '#b07c52',
  apple: '#e5373d', appleO: '#7c1418',
  hose: '#3f9b4f', hoseO: '#1f5a2a',
  crate: '#c99a62', crateS: '#a97a48', crateD: '#8a5f36', crateO: '#5a3a1e', crateL: '#e6bd86',
  can: '#7fb3b8', canS: '#5f9398', canO: '#2f5a60', canL: '#c2e4e6',
  // cloudlet
  cloud: '#c9cbe0', cloudS: '#a3a6c6', cloudO: '#6a6d96', cloudL: '#eceefa', drizzle: '#8fc4e6',
  // hearts
  heart: '#e5413b', heartS: '#bd2b2b', heartO: '#82191c', heartL: '#ffb0a8', emptyF: '#ffffff', emptyO: '#a0707a',
  // icon bg
  tealT: '#2f8a8f', tealB: '#1d5d68',
};

// ---------- helpers ----------
const svg = (w, h, body, defs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
  (defs ? `<defs>${defs}</defs>` : '') + body + `</svg>\n`;
const r1 = v => +(+v).toFixed(2);
const E = (cx, cy, rx, ry, extra = '') => `<ellipse cx="${r1(cx)}" cy="${r1(cy)}" rx="${r1(rx)}" ry="${r1(ry)}"${extra}/>`;
const Ci = (cx, cy, r, extra = '') => `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r)}"${extra}/>`;
const P = (d, extra = '') => `<path d="${d}"${extra}/>`;
const R = (x, y, w, h, rx, extra = '') => `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="${rx}"${extra}/>`;
const G = (tr, s) => tr ? `<g transform="${tr}">${s}</g>` : s;
// silhouette: shapes drawn thick in the outline colour, then filled on top → one clean outer outline (w px)
const sil = (shapes, fill, out, w = 3, tr = '') =>
  G(tr, `<g fill="${out}" stroke="${out}" stroke-width="${2 * w}" stroke-linejoin="round" stroke-linecap="round">${shapes}</g>` +
    `<g fill="${fill}">${shapes}</g>`);
const tube = (d, w, col, out, ow = 3, extra = '') =>
  `<path d="${d}" fill="none" stroke="${out}" stroke-width="${w + 2 * ow}" stroke-linecap="round" stroke-linejoin="round"${extra}/>` +
  `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const line = (d, col, w, extra = '') =>
  `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
let uid = 0, PFX = 'a';
const nid = () => `${PFX}c${uid++}`;
const begin = p => { uid = 0; PFX = p; };
// shape with outline + flat shade (clipped to the shape) + optional highlight
const shaded = (shapes, fill, out, shade, shadeShapes, hi = '', w = 3, tr = '') => {
  const id = nid();
  return G(tr, sil(shapes, fill, out, w) +
    `<clipPath id="${id}">${shapes}</clipPath><g clip-path="url(#${id})"><g fill="${shade}">${shadeShapes}</g></g>${hi}`);
};
const clip = (shapes, content) => { const id = nid(); return `<clipPath id="${id}">${shapes}</clipPath><g clip-path="url(#${id})">${content}</g>`; };
const star4 = (cx, cy, r) => {
  const k = r * 0.28;
  return `M${r1(cx)},${r1(cy - r)} Q${r1(cx + k)},${r1(cy - k)} ${r1(cx + r)},${r1(cy)} Q${r1(cx + k)},${r1(cy + k)} ${r1(cx)},${r1(cy + r)} ` +
    `Q${r1(cx - k)},${r1(cy + k)} ${r1(cx - r)},${r1(cy)} Q${r1(cx - k)},${r1(cy - k)} ${r1(cx)},${r1(cy - r)} Z`;
};
const star5 = (cx, cy, R0, r0, rot = -90) => {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = (rot + i * 36) * Math.PI / 180, rr = i % 2 ? r0 : R0;
    d += (i ? 'L' : 'M') + r1(cx + rr * Math.cos(a)) + ',' + r1(cy + rr * Math.sin(a));
  }
  return d + 'Z';
};
const sparkle = (x, y, r, col = C.spark, out = C.sparkO) => sil(P(star4(x, y, r)), col, out, 1.4);
const drop = (x, y, s = 1, rot = 0) => sil(P(`M${x},${y - 5 * s} Q${x + 3.6 * s},${y + 0.5 * s} ${x + 3.6 * s},${y + 1.8 * s} A${3.6 * s},${3.6 * s} 0 0 1 ${x - 3.6 * s},${y + 1.8 * s} Q${x - 3.6 * s},${y + 0.5 * s} ${x},${y - 5 * s} Z`),
  C.water, C.waterO, 1.4, rot ? `rotate(${rot} ${x} ${y})` : '') + Ci(x - 1.2 * s, y + 1 * s, 0.9 * s, ' fill="#fff"');
// coil spring from A to B, n loops, amplitude a
const coil = (ax, ay, bx, by, n, a) => {
  const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
  let d = '';
  const N = n * 12;
  for (let i = 0; i <= N; i++) {
    const t = i / N, s = Math.sin(t * n * 2 * Math.PI) * a * Math.min(1, t * 6, (1 - t) * 6);
    d += (i ? 'L' : 'M') + r1(ax + dx * t + nx * s) + ',' + r1(ay + dy * t + ny * s);
  }
  return d;
};

// ======================================================================
// TINKER — 128×128, body centre (64,64) = world position, bottom line y 108, facing RIGHT.
// Shared geometry (all frames): head ellipse (68,45) 28×23, screen (78,47) 16.5×13, torso (60,86) 23×17,
// chest light (72,86), antenna base (64,22), near ear pivot (45,32), far ear pivot (88,27).
// `plop` shifts the head down 7 px (squashed sit) but keeps the shapes.
// ======================================================================
const SCR = [78, 47];
const EL = [71, 45.5], ER = [86, 45.5];

function ear(near, rot) {
  // floppy metal ear: rounded flap hanging down from the pivot
  if (near) {
    const sh = P('M47,27 C37,24 29,32 29,45 C29,56 34,63 40,62 C45,61 47,53 48,45 C49,38 50,30 47,27 Z');
    return shaded(sh, C.orange, C.orangeO, C.orangeS, P('M28,50 Q38,58 50,48 L52,66 L26,66 Z'),
      E(37, 36, 3.2, 5.5, ` fill="${C.orangeL}" opacity=".9" transform="rotate(20 37 36)"`), 3, `rotate(${rot} 45 32)`);
  }
  const sh = P('M84,25 C92,17 104,22 106,33 C108,43 104,50 100,49 C96,48 95,42 93,37 C91,32 88,28 84,25 Z');
  return shaded(sh, C.orangeS, C.orangeO, C.orangeO, P('M96,44 Q102,46 108,40 L108,54 L94,54 Z'), '', 3, `rotate(${rot} 88 27)`);
}

function antenna(pose) {
  const tips = { sit: [68, 8], pull: [58, 10], fly: [52, 12], puff: [72, 9], rain: [70, 7], plop: [60, 10], bonk: [76, 9] };
  const [tx, ty] = tips[pose];
  const d = pose === 'bonk' ? `M64,23 Q58,18 66,15 Q74,13 ${tx},${ty}` : `M64,23 Q${(64 + tx) / 2 - 3},${(23 + ty) / 2} ${tx},${ty}`;
  let s = tube(d, 2.6, C.metalS, C.metalO, 1.6) + sil(Ci(tx, ty, 4.4), C.boot, C.bootO, 2) + Ci(tx - 1.4, ty - 1.4, 1.4, ' fill="#fff" opacity=".9"');
  if (pose === 'bonk') s += line(`M${tx - 9},${ty - 3} Q${tx - 6},${ty - 7} ${tx - 2},${ty - 8}`, C.sparkO, 1.6, ' opacity=".8"') +
    line(`M${tx + 5},${ty - 7} Q${tx + 9},${ty - 5} ${tx + 10},${ty - 1}`, C.sparkO, 1.6, ' opacity=".8"');
  return s;
}

function headShell() {
  const H = E(68, 45, 28, 23);
  return shaded(H, C.metal, C.metalO, C.metalS, E(76, 60, 36, 12) + P('M92,26 Q102,46 90,66 L104,66 L104,26 Z'),
    E(50, 31, 7, 3.6, ` fill="${C.metalL}" transform="rotate(-30 50 31)"`) +
    // little bolt by the ear
    Ci(46, 49, 1.8, ` fill="${C.metalS}" stroke="${C.metalO}" stroke-width="1"`), 3);
}

// ---- screen face ----
const eyeOpen = (x, y, s = 1, look = [0.9, 0.6]) =>
  Ci(x, y, 5.6 * s, ` fill="${C.eye}"`) + Ci(x + look[0] * s, y + look[1] * s, 3.9 * s, ` fill="${C.pupil}"`) +
  Ci(x + look[0] * s - 1.4 * s, y + look[1] * s - 1.6 * s, 1.6 * s, ' fill="#fff"') + Ci(x + look[0] * s + 1.6 * s, y + look[1] * s + 1.5 * s, 0.7 * s, ' fill="#fff"');
const eyeLid = (x, y) => { const sh = E(x, y + 0.6, 5.8, 3.9); return clip(sh, E(x, y + 0.6, 5.8, 3.9, ` fill="${C.eye}"`) + Ci(x + 1.6, y + 0.8, 3.6, ` fill="${C.pupil}"`) +
    Ci(x + 0.4, y - 0.6, 1.4, ' fill="#fff"')) + line(`M${x - 4.5},${y - 6.4} Q${x},${y - 8} ${x + 4.5},${y - 6.4}`, C.glow, 1.6); };
const eyeHappy = (x, y) => line(`M${x - 5},${y + 2.2} Q${x},${y - 5.5} ${x + 5},${y + 2.2}`, C.glow, 3);
const eyeWave = (x, y) => line(`M${x - 5.2},${y} Q${x - 2.6},${y - 3.6} ${x},${y} Q${x + 2.6},${y + 3.6} ${x + 5.2},${y}`, C.glow, 2.6);
const eyeSwirl = (x, y) => {
  let d = '';
  for (let i = 0; i <= 30; i++) {
    const t = i / 30, a = t * Math.PI * 4.4, r = 0.6 + t * 5;
    d += (i ? 'L' : 'M') + r1(x + r * Math.cos(a)) + ',' + r1(y + r * Math.sin(a));
  }
  return line(d, C.glow, 1.9);
};

function screen(pose) {
  const [sx, sy] = SCR;
  const panel = E(sx, sy, 16.5, 13);
  // bezel ring + navy glass + top-left glare
  let s = E(sx, sy, 18.3, 14.8, ` fill="${C.metalS}"`) + sil(panel, C.screen, C.screenO, 1.6) +
    clip(panel, E(sx - 8, sy - 10, 13, 5, ` fill="${C.screenL}" opacity=".55" transform="rotate(-18 ${sx - 8} ${sy - 10})"`));
  const my = 54;
  const smile = (w = 4.5) => line(`M${sx - w},${my - 1} Q${sx},${my + 2.6} ${sx + w},${my - 1}`, C.glow, 2);
  const openM = (w, h) => P(`M${sx - w},${my - 1.4} Q${sx},${my + h} ${sx + w},${my - 1.4} Z`, ` fill="${C.glow}" stroke="${C.glow}" stroke-width="1.2" stroke-linejoin="round"`) +
    E(sx, my + h * 0.42, w * 0.42, h * 0.2, ` fill="${C.cheek}"`);
  const cheeks = (o = 0.85) => E(EL[0] - 4, 53, 2.8, 1.7, ` fill="${C.cheek}" opacity="${o}"`) + E(ER[0] + 4, 53, 2.6, 1.7, ` fill="${C.cheek}" opacity="${o}"`);
  let e = '', m = '';
  switch (pose) {
    case 'sit': e = eyeOpen(...EL) + eyeOpen(...ER); m = smile(); break;
    case 'pull': e = eyeLid(...EL) + eyeLid(...ER); m = P(`M${sx - 5.5},${my - 1.8} Q${sx},${my + 4.4} ${sx + 5.5},${my - 1.8} Z`, ` fill="${C.glow}" stroke="${C.glow}" stroke-width="1" stroke-linejoin="round"`); break;
    case 'fly': case 'puff': e = eyeOpen(EL[0], EL[1] - 0.5, 1.05, [1.4, -0.4]) + eyeOpen(ER[0], ER[1] - 0.5, 1.05, [1.4, -0.4]); m = openM(4.6, 5); break;
    case 'rain': e = eyeHappy(...EL) + eyeHappy(...ER); m = openM(5.6, 6.4); break;
    case 'plop': e = eyeWave(...EL) + eyeWave(...ER); m = openM(4.6, 4.4); break;
    case 'bonk': e = eyeSwirl(...EL) + eyeSwirl(...ER);
      m = line(`M${sx - 5},${my} Q${sx - 2.5},${my - 2} ${sx},${my} Q${sx + 2.5},${my + 2} ${sx + 5},${my}`, C.glow, 1.8); break;
  }
  return s + cheeks() + e + m;
}

// ---- body ----
const torsoShape = pose => pose === 'plop' ? E(60, 95, 27, 12) : E(60, 86, 23, 17);
function torso(pose) {
  const T = torsoShape(pose), cy = pose === 'plop' ? 95 : 86;
  const seam = pose === 'plop' ? 'M40,92 Q58,99 84,92' : 'M42,80 Q58,88 80,80';
  return shaded(T, C.metal, C.metalO, C.metalS, pose === 'plop' ? E(66, 106, 30, 6) : E(66, 101, 26, 8) + E(84, 88, 6, 20),
    line(seam, C.metalS, 1.6) + E(48, cy - (pose === 'plop' ? 6 : 10), 5, 2.6, ` fill="${C.metalL}" transform="rotate(-25 48 ${cy - 10})"`), 3);
}
function chestLight(pose) {
  const x = 72, y = pose === 'plop' ? 94 : 87;
  return Ci(x, y, 9, ' fill="url(#chglow)"') + sil(Ci(x, y, 5.2), C.orange, C.orangeO, 2) + Ci(x + 1.2, y + 1.2, 3.2, ` fill="${C.orangeS}"`) +
    Ci(x - 1.6, y - 1.8, 1.8, ' fill="#fff"');
}
const glowDefs = `<radialGradient id="chglow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffd2a0" stop-opacity=".9"/><stop offset="1" stop-color="#ffd2a0" stop-opacity="0"/></radialGradient>`;

// red rubber boot, drawn with its sole on y 0, toe to the right; group-transformed
function boot(x, y, rot = 0, s = 1, flip = false) {
  const sh = R(-6, -11, 11, 11, 3) + E(3, -3.8, 7, 3.8);
  return G(`translate(${x} ${y}) rotate(${rot})${s !== 1 || flip ? ` scale(${flip ? -s : s} ${s})` : ''}`,
    shaded(sh, C.boot, C.bootO, C.bootS, R(-10, -2.6, 22, 4, 0), R(-4.6, -9.6, 2.2, 5, 1, ` fill="${C.bootL}" opacity=".9"`), 2.4) +
    R(-6.5, -12.5, 12, 3.4, 1.6, ` fill="${C.bootL}" stroke="${C.bootO}" stroke-width="1.4"`));
}
// round boot-mitt (front paw raised)
const mitt = (x, y, rot = 0) => G(`translate(${x} ${y}) rotate(${rot})`,
  shaded(E(0, 0, 5.4, 4.6), C.boot, C.bootO, C.bootS, E(2, 3, 6, 3), Ci(-1.8, -1.6, 1.3, ' fill="#fff" opacity=".85"'), 2.4));
const limb = (d, w = 6.4) => tube(d, w, C.metal, C.metalO, 2.4) + line(d, C.metalS, 1.4, ' opacity=".7" transform="translate(1 1.6)"');
const tail = (ax, ay, bx, by) => tube(coil(ax, ay, bx, by, 3.5, 3.4), 2.4, C.metalS, C.metalO, 1.6) +
  sil(Ci(bx, by, 4), C.orange, C.orangeO, 2) + Ci(bx - 1.2, by - 1.2, 1.2, ' fill="#fff"');
const speed = (d, op = 1) => line(d, C.sparkO, 4.6, ` opacity="${op * 0.35}"`) + line(d, '#ffffff', 2.4, ` opacity="${op}"`);

function umbrella() {
  // red polka-dot umbrella popped open over Tinker's head: canopy centre (62,29), half-width 44, top y ≈ 2,
  // pointed rib tips / scalloped rim at y ≈ 29, tipped 6° forward. It is drawn in front of the head (over the
  // forehead, above the screen), the thin shaft runs down the left of the face to a J-handle held by the front paw.
  const cx = 62, top = 7, rim = 30, hw = 44, n = 8, TR = 'rotate(6 62 30)';
  let d = `M${cx - hw},${rim} C${cx - hw + 2},${top + 9} ${cx - 24},${top} ${cx},${top} C${cx + 24},${top} ${cx + hw - 2},${top + 9} ${cx + hw},${rim} `;
  for (let i = n - 1; i >= 0; i--) { const x0 = cx - hw + 2 * hw * (i + 1) / n, x1 = cx - hw + 2 * hw * i / n; d += `Q${r1((x0 + x1) / 2)},${rim - 6} ${r1(x1)},${rim} `; }
  const canopy = P(d + 'Z');
  let ribs = '';
  for (let i = 1; i < n; i++) { const x = cx - hw + 2 * hw * i / n; ribs += `M${cx},${top + 1} Q${r1(cx + (x - cx) * 0.5)},${r1(top + 5)} ${r1(x)},${rim - 0.5} `; }
  const dots = [[-30, 22, 2.6], [-16, 14, 3], [1, 11, 3], [17, 14, 3], [31, 21, 2.6], [-8, 20, 2.2], [9, 20, 2.2], [24, 24.5, 1.6], [-23, 25, 1.6]]
    .map(([x, y, r]) => Ci(cx + x, y, r, ` fill="${C.dot}"`)).join('');
  const can = shaded(canopy, C.umb, C.umbO, C.umbS, P(`M${cx + 12},0 L${cx + hw + 6},0 L${cx + hw + 6},${rim + 4} L${cx + 12},${rim + 4} Z`) + R(0, rim - 5.5, 128, 8, 0),
    dots + line(ribs, '#a3202a', 1.5) +
    P(`M${cx - 36},${rim - 9} Q${cx - 33},${top + 8} ${cx - 16},${top + 3}`, ' fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity=".75"'), 2.6) +
    // ferrule tip + rib-end caps
    sil(R(cx - 1.3, top - 2, 2.6, 2.8, 1), C.silver, C.silverO, 1) +
    Array.from({ length: n + 1 }, (_, i) => Ci(cx - hw + 2 * hw * i / n, rim, 1.3, ` fill="${C.silver}" stroke="${C.silverO}" stroke-width=".8"`)).join('');
  const shaft = tube(`M${cx - 4},${rim} L${cx - 4},84 Q${cx - 4},90 ${cx + 1},90 Q${cx + 5.5},90 ${cx + 5.5},85.5`, 2.2, C.silver, C.silverO, 1.4);
  // front paw gripping the shaft (arm from the shoulder at the chest's left)
  const paw = limb('M66,84 L55,78', 5.6) + mitt(52.5, 77, -20);
  return { canopy: G(TR, can), shaft: G(TR, shaft), paw,
    drops: drop(10, 34, 0.65, -25) + drop(116, 42, 0.6, 25) + drop(16, 44, 0.5, -15) };
}

function tinker(pose) {
  begin('t' + pose.slice(0, 2));
  let back = '', front = '', over = '', under = '';
  let earN = 0, earF = 0;
  switch (pose) {
    case 'sit':
      back = tail(39, 92, 18, 76) + boot(44, 108, 0);
      front = boot(64, 108) + boot(80, 108);
      break;
    case 'pull':
      earN = 34; earF = 28;
      back = tail(38, 90, 14, 82) + limb('M44,96 L32,104') + boot(30, 108, -6);
      front = limb('M72,98 L88,104') + boot(88, 108, 0) + limb('M78,92 L98,98') + boot(100, 106, -12, 0.92);
      over = speed('M114,58 L122,58', 0.7) + speed('M112,70 L122,70', 0.55);
      break;
    case 'fly': case 'puff':
      earN = pose === 'puff' ? 6 : 62; earF = pose === 'puff' ? 18 : 52;
      back = tail(38, 84, 12, 72) + limb('M46,92 L22,94') + boot(20, 98, 20, 0.95, true) + limb('M52,99 L30,106') + boot(28, 110, 24, 0.95, true);
      front = limb('M76,80 L100,70') + mitt(104, 68, -20) + limb('M78,88 L100,84') + mitt(104, 83, -10);
      if (pose === 'fly') under = speed('M4,40 L18,40', 0.9) + speed('M2,58 L12,58', 0.7) + speed('M6,72 L14,72', 0.5);
      else { const u = umbrella(); front += u.paw; over = u.drops; }
      break;
    case 'rain':
      earN = -10; earF = -12;
      back = tail(39, 92, 16, 70) + boot(50, 108) + boot(74, 108);
      front = limb('M44,78 L30,58') + mitt(28, 54, -40) + limb('M80,76 L100,56') + mitt(103, 52, 40);
      over = sparkle(14, 36, 5) + sparkle(116, 30, 4.4) + sparkle(110, 12, 3) + sparkle(20, 14, 2.6);
      break;
    case 'plop':
      earN = 20; earF = -26;
      back = tail(36, 98, 10, 100) + boot(36, 108, -8, 1);
      front = boot(78, 108, 0) + boot(98, 108, 6);
      under = E(64, 108, 54, 5, ` fill="${C.water}" opacity=".7" stroke="${C.waterO}" stroke-width="1.6"`) +
        E(64, 107, 40, 2.6, ' fill="#fff" opacity=".45"');
      over = drop(10, 92, 0.9, -30) + drop(118, 90, 0.9, 30) + drop(22, 80, 0.7, -20) + drop(108, 76, 0.65, 20) +
        drop(100, 30, 0.6) + drop(42, 26, 0.55);
      break;
    case 'bonk':
      earN = -18; earF = 18;
      back = tail(39, 92, 16, 82) + boot(44, 108, 0);
      front = boot(64, 108) + boot(82, 108, 8) + limb('M78,82 L96,90') + mitt(99, 91, 20);
      over = sparkle(24, 14, 6) + sparkle(104, 6, 5) + sparkle(12, 30, 3.6) + sparkle(116, 24, 3.2) +
        line('M14,22 Q60,-4 118,14', C.sparkO, 1.4, ' opacity=".6" stroke-dasharray="3 4"');
      break;
  }
  const headT = pose === 'plop' ? 'translate(0 7) rotate(-6 68 60)' : '';
  const U = pose === 'puff' ? umbrella() : null;
  const headG = G(headT, ear(false, earF) + antenna(pose) + headShell() + screen(pose) + ear(true, earN) + (U ? U.shaft + U.canopy : '') +
    (pose === 'plop' ? drop(56, 22, 0.55) + line('M36,40 Q34,46 36,50', C.waterO, 1.4, ' opacity=".7"') : ''));
  const body = under + back + torso(pose) + chestLight(pose) + headG + front + over;
  return svg(128, 128, body, glowDefs);
}

// ======================================================================
// SHELL 64×64, centre (32,32): scallop fan, cream ridges, hinge, cyan sparkle, soft halo
// ======================================================================
function shell(gold) {
  begin(gold ? 'sg' : 'sh');
  const k = gold ? { b: C.gold, s: C.goldS, d: C.goldD, o: C.goldO, l: C.goldLL, h: C.goldHalo, r: C.goldLL }
    : { b: C.shell, s: C.shellS, d: C.shellD, o: C.shellO, l: C.ridge, h: C.shellHalo, r: C.ridge };
  const halo = Ci(32, 32, 29.5, ` fill="${k.h}" opacity=".18"`) + Ci(32, 32, 27, ` fill="none" stroke="${k.h}" stroke-width="1.8" opacity=".6"`);
  // fan: hinge at (32,48), scalloped top edge from x 9 to 55
  const lobes = 6, x0 = 9, x1 = 55;
  let d = `M${x0},30 `;
  for (let i = 0; i < lobes; i++) {
    const a = x0 + (x1 - x0) * i / lobes, b = x0 + (x1 - x0) * (i + 1) / lobes;
    const ya = 30 - 16 * Math.sin(Math.PI * i / lobes), yb = 30 - 16 * Math.sin(Math.PI * (i + 1) / lobes);
    d += `Q${r1((a + b) / 2)},${r1(Math.min(ya, yb) - 5.5)} ${r1(b)},${r1(yb)} `;
  }
  d += `L${x1},30 Q${x1 - 2},40 38,47 L26,47 Q${x0 + 2},40 ${x0},30 Z`;
  const fan = P(d);
  let ridges = '';
  for (let i = 1; i < lobes; i++) {
    const a = x0 + (x1 - x0) * i / lobes, ya = 30 - 16 * Math.sin(Math.PI * i / lobes);
    ridges += line(`M${r1(a)},${r1(ya + 1)} Q${r1((a + 32) / 2 + (a - 32) * 0.05)},${r1((ya + 46) / 2)} 32,46`, k.r, 2.4);
  }
  const hinge = P('M20,46 L44,46 L42,54 L22,54 Z');
  const body = halo +
    shaded(hinge, k.s, k.o, k.d, R(32, 44, 14, 12, 0), '', 2.6) +
    shaded(fan, k.b, k.o, k.s, P('M30,10 Q56,8 58,30 Q54,44 38,50 L30,50 Z'), ridges +
      P('M15,28 Q18,16 28,13', ' fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".85"'), 3) +
    line('M24,50 L40,50', k.o, 1.2, ' opacity=".5"') +
    (gold ? sparkle(51, 11, 7.5, '#ffffff', k.o) + sparkle(10, 46, 4, '#ffffff', k.o)
      : sparkle(51, 11, 7.5, C.cyan, C.cyanO) + sparkle(10, 46, 4, C.cyan, C.cyanO));
  return svg(64, 64, body);
}

// ======================================================================
// MAGNET 64×64, centre (32,32): soap bubble with a red horseshoe magnet, silver tips, blue zaps
// ======================================================================
function magnet() {
  begin('mg');
  const defs = `<radialGradient id="mgb" cx=".38" cy=".34" r=".7"><stop offset="0" stop-color="#ffffff" stop-opacity=".55"/>` +
    `<stop offset=".7" stop-color="${C.bubble}" stop-opacity=".35"/><stop offset="1" stop-color="#9fe0f5" stop-opacity=".6"/></radialGradient>`;
  const bub = Ci(32, 32, 28.5, ' fill="url(#mgb)"') + Ci(32, 32, 28.5, ` fill="none" stroke="${C.bubbleO}" stroke-width="2.6"`);
  // horseshoe: U opening upward, rotated -35°
  const U = 'M21,22 L21,34 A11,11 0 0 0 43,34 L43,22';
  const mag = G('translate(32 34) rotate(-22) scale(0.96) translate(-32 -31)',
    tube(U, 10, C.mag, C.magO, 2.6) + line('M24.5,34 A7.5,7.5 0 0 0 33,41.5', C.magS, 2.6, ' opacity=".0"') +
    line('M38,40 A9,9 0 0 0 43,33', C.magS, 3.4) + line('M18.6,26 L18.6,33', '#ff9ea2', 2, ' opacity=".9"') +
    sil(R(16, 14, 10, 8, 1.5) + R(38, 14, 10, 8, 1.5), C.silver, C.silverO, 2.2) +
    R(22.5, 14.5, 3, 7, 1, ` fill="${C.silverS}"`) + R(44.5, 14.5, 3, 7, 1, ` fill="${C.silverS}"`) + R(17.5, 15.5, 2, 5, 1, ' fill="#fff"'));
  const zap = (d) => line(d, C.zapO, 5.4) + line(d, C.zap, 3);
  const zaps = zap('M7,30 L13,32 L9,37 L15,39') + zap('M50,10 L50,17 L56,15 L56,22');
  const shine = P('M10,22 Q14,12 24,7', ' fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".9"') + Ci(48, 48, 2, ' fill="#fff" opacity=".8"');
  return svg(64, 64, bub + mag + zaps + shine, defs);
}

// ======================================================================
// DOCK 256×128: terracotta pot, moss cushion top line y 40 (x 16–240), white daisy bullseye centred
// ======================================================================
function dock() {
  begin('dk');
  const body = P('M24,58 L232,58 L216,128 L40,128 Z');
  const pot = shaded(body, C.terra, C.terraO, C.terraS, P('M172,58 L240,58 L222,132 L160,132 Z') + R(0, 116, 256, 14, 0),
    line('M44,72 L54,116', C.rimL, 3.4, ' opacity=".55"') +
    // little painted band of dots
    [70, 100, 128, 156, 186].map(x => Ci(x, 92, 3.4, ` fill="${C.rim}"`)).join(''), 3);
  const rimS = R(12, 46, 232, 16, 6);
  const rim = shaded(rimS, C.rim, C.terraO, C.terra, R(0, 56, 256, 10, 0) + R(212, 40, 40, 30, 0), line('M22,51 L120,51', C.rimL, 2.6, ' opacity=".9"'), 3);
  // moss cushion: bumpy top between y 36 and 41, sits in the rim
  let md = 'M14,50 L14,44 ';
  const bumps = 12;
  for (let i = 0; i < bumps; i++) { const a = 14 + 228 * i / bumps, b = 14 + 228 * (i + 1) / bumps; md += `Q${r1((a + b) / 2)},${i % 2 ? 35 : 36.5} ${r1(b)},${i === bumps - 1 ? 44 : 40.5} `; }
  md += 'L242,50 Z';
  const mossP = P(md);
  let tufts = '';
  for (let i = 0; i < 16; i++) { const x = 22 + i * 14 + (i % 3) * 2; tufts += line(`M${x},${44 + (i % 2) * 2} l2,-2.4 l2,2.4`, C.mossS, 1.6); }
  const moss = shaded(mossP, C.moss, C.mossO, C.mossS, R(0, 45, 256, 8, 0), tufts + line('M24,40 Q60,36 96,38.5', C.mossL, 2.4, ' opacity=".9"'), 2.6);
  // daisy lying on the moss, seen at an angle (ellipse of petals)
  let petals = '';
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2, px = 128 + Math.cos(a) * 13, py = 39 + Math.sin(a) * 4.2;
    petals += E(px, py, 7.4, 3, ` transform="rotate(${r1(Math.atan2(Math.sin(a) * 4.2, Math.cos(a) * 13) * 180 / Math.PI)} ${r1(px)} ${r1(py)})"`);
  }
  const daisy = sil(petals, C.petal, C.petalO, 1.6) + clip(petals, E(128, 43, 24, 3, ` fill="${C.petalS}"`)) +
    sil(E(128, 39, 7, 3.4), C.yolk, C.yolkO, 1.6) + E(126, 38, 3, 1.2, ' fill="#fff" opacity=".7"');
  const drops = drop(40, 58, 0.7) + drop(196, 58, 0.75) + drop(226, 66, 0.55);
  return svg(256, 128, pot + moss + rim + daisy + drops);
}

// ======================================================================
// FLOWERS 64×96, base centre (32,96)
// ======================================================================
function treat(kind) {
  begin('f' + kind.slice(0, 3));
  const stem = (d, w = 4) => tube(d, w, C.leaf, C.leafO, 2);
  const leaf = (d, tr = '') => shaded(P(d), C.leaf, C.leafO, C.leafS, R(32, 0, 40, 96, 0), '', 2.2, tr);
  let body = '';
  if (kind === 'shed') { // red tulip
    const cup = P('M18,26 Q16,48 32,54 Q48,48 46,26 L40,33 L32,20 L24,33 Z');
    body = stem('M32,95 L32,52') +
      leaf('M31,94 Q12,82 14,58 Q26,66 31,86 Z') + leaf('M33,94 Q52,80 50,60 Q38,68 33,86 Z') +
      shaded(cup, C.tulip, C.tulipO, C.tulipS, P('M33,18 L60,18 L60,60 L33,60 Z'),
        P('M23,32 Q22,44 28,48', ' fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".7"') +
        line('M24,33 L32,44 L40,33', C.tulipO, 1.4, ' opacity=".45"'), 3);
  } else if (kind === 'fern') { // curly fern sprout (fiddlehead)
    let d = '';
    for (let i = 0; i <= 40; i++) { const t = i / 40, a = Math.PI * (0.5 + 2.4 * t), r = 16 * (1 - t * 0.82); d += (i ? 'L' : 'M') + r1(30 + 0 + r * Math.cos(a) + 0) + ',' + r1(36 - r * Math.sin(a) + 0); }
    const frond = (x, y, s, rot) => leaf(`M0,0 Q${7 * s},${-6 * s} ${14 * s},0 Q${7 * s},${4 * s} 0,0 Z`, `translate(${x} ${y}) rotate(${rot})`);
    body = tube('M32,95 Q34,70 30,52 Q28,40 30,20', 4.6, C.fern, C.fernO, 2.2) +
      tube(d.replace(/^M[^L]+L/, 'M30,20 L'), 4.2, C.fern, C.fernO, 2.2) +
      frond(31, 78, 1.3, -28) + frond(31, 74, 1.3, 208) + frond(30, 62, 1.1, -32) + frond(30, 58, 1.1, 212) + frond(30, 46, 0.9, -36) + frond(30, 43, 0.9, 216) +
      line('M28,92 Q30,70 28,54', C.leafL, 1.4, ' opacity=".7"') + Ci(32, 96, 0.1, ' fill="none"');
  } else if (kind === 'pond') { // pink water lily on a pad
    const pad = P('M4,84 Q4,72 32,72 Q60,72 60,84 Q60,95 32,95 Q4,95 4,84 Z');
    const padG = shaded(pad, C.pad, C.padO, C.padS, R(0, 86, 64, 12, 0), P('M32,84 L40,72 L48,73 Z', ` fill="${C.padO}"`) + line('M12,82 Q20,76 30,76', C.leafL, 1.8, ' opacity=".7"'), 2.6);
    let back = '', frontP = '';
    for (let i = 0; i < 5; i++) { const a = -150 + i * 30; back += E(32, 64, 6, 14, ` transform="rotate(${a + 90} 32 74)"`); }
    for (let i = 0; i < 3; i++) frontP += E(32, 66, 5.4, 12, ` transform="rotate(${-30 + i * 30} 32 76)"`);
    body = padG + shaded(back, C.lilyS, C.lilyO, C.lilyO, R(0, 90, 64, 4, 0), '', 2.2) +
      shaded(frontP, C.lily, C.lilyO, C.lilyS, R(36, 50, 30, 40, 0), E(28, 62, 1.8, 6, ` fill="${C.lilyL}" opacity=".9" transform="rotate(-10 28 62)"`), 2.4) +
      sil(E(32, 74, 6, 3), C.yolk, C.yolkO, 1.4);
  } else { // roof: small orange-yellow sunflower
    let pet = '';
    for (let i = 0; i < 14; i++) { const a = i * 360 / 14; pet += E(32, 16, 4.2, 9, ` transform="rotate(${a} 32 30)"`); }
    body = stem('M32,95 Q30,70 32,40', 4.4) + leaf('M31,80 Q12,76 10,60 Q24,62 31,72 Z') + leaf('M33,70 Q50,66 54,52 Q40,52 33,62 Z') +
      shaded(pet, C.sun, C.sunO, C.sunS, P('M32,30 L70,10 L70,70 L20,70 Z'), '', 2.4) +
      shaded(Ci(32, 30, 8.5), C.sunC, C.sunCO, C.sunCO, Ci(36, 34, 8), Ci(29, 27, 2, ' fill="#b07a4a"') + Ci(33, 31, 1, ' fill="#b07a4a"') + Ci(30, 33, 1, ' fill="#b07a4a"'), 2.2);
  }
  return svg(64, 96, body);
}

// ======================================================================
// SLING 160×256: forked apple branch; anchor (80,50); band ties (34,46) & (126,46); base y 256
// ======================================================================
function sling() {
  begin('sl');
  const fork = 'M80,256 L80,170 Q80,138 62,116 Q38,90 34,60 L34,40 M80,170 Q80,138 98,116 Q122,90 126,60 L126,40';
  const W = 16;
  const bark = `<path d="${fork}" fill="none" stroke="${C.barkO}" stroke-width="${W + 6}" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="${fork}" fill="none" stroke="${C.bark}" stroke-width="${W}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const shade = line('M86,254 L86,172 Q86,140 104,118 Q128,92 131,60 L131,42', C.barkS, 5) + line('M39,58 Q42,88 64,112', C.barkS, 4, ' opacity=".8"');
  const hi = line('M75,246 L75,176', C.barkL, 3, ' opacity=".9"') + line('M29,64 L29,44', C.barkL, 2.6, ' opacity=".9"') + line('M121,64 L121,46', C.barkL, 2.4, ' opacity=".8"');
  const knots = E(80, 210, 4, 6, ` fill="${C.barkS}" stroke="${C.barkO}" stroke-width="1.6"`) + line('M70,150 q4,-3 8,0', C.barkO, 1.6) + line('M84,228 q4,-3 8,0', C.barkO, 1.6);
  // twig with leaves + apple on the right prong
  const leafS = (x, y, rot, s = 1) => shaded(P(`M0,0 Q${9 * s},${-8 * s} ${20 * s},0 Q${9 * s},${7 * s} 0,0 Z`), C.leaf, C.leafO, C.leafS, R(0, 0, 30, 10, 0),
    line(`M1,0 L${17 * s},0`, C.leafO, 1, ' opacity=".5"'), 2.2, `translate(${x} ${y}) rotate(${rot})`);
  const twig = tube('M120,96 Q134,90 142,78', 3.4, C.bark, C.barkO, 2) + tube('M40,110 Q28,108 20,98', 3, C.bark, C.barkO, 2);
  const apple = line('M140,82 L141,88', C.barkO, 2) + shaded(P('M140,88 Q131,86 131,96 Q132,106 140,105 Q148,106 149,96 Q149,86 140,88 Z'), C.apple, C.appleO, '#b8242a', Ci(146, 100, 7),
    Ci(136, 93, 1.8, ' fill="#fff" opacity=".9"'), 2.2);
  const leaves = leafS(142, 78, -30) + leafS(20, 98, 210, 0.9) + leafS(46, 112, 160, 0.8) + leafS(104, 150, -20, 0.85);
  // band ties: green hose wraps
  const wrap = (x, y) => sil(R(x - 11, y - 5, 22, 10, 4.5), C.hose, C.hoseO, 2) + line(`M${x - 5},${y - 4} L${x - 3},${y + 4} M${x + 2},${y - 4} L${x + 4},${y + 4}`, C.hoseO, 1.4) +
    R(x - 9, y - 3.6, 6, 2, 1, ' fill="#8fd39a" opacity=".8"');
  const tips = E(34, 38, 8, 3, ` fill="${C.barkL}" stroke="${C.barkO}" stroke-width="2"`) + E(126, 38, 8, 3, ` fill="${C.barkL}" stroke="${C.barkO}" stroke-width="2"`) +
    E(34, 38, 4, 1.4, ` fill="none" stroke="${C.barkS}" stroke-width="1"`) + E(126, 38, 4, 1.4, ` fill="none" stroke="${C.barkS}" stroke-width="1"`);
  return svg(160, 256, twig + bark + shade + hi + knots + tips + leaves + apple + wrap(34, 46) + wrap(126, 46));
}

// ======================================================================
// HILL 480×220: wooden seed crates, flat top y 40 (x 0–480); world ground (y 0) is at svg y 160.
// Middle-row crates lie on their side, holding a watering can and little tulip pots.
// ======================================================================
function hill() {
  begin('hl');
  const crate = (x, y, w, h, opts = {}) => {
    const box = R(x, y, w, h, 3);
    let inner = '';
    const sl = 4;
    if (opts.open) {
      // open front: dark interior + side boards
      inner = R(x + 9, y + 9, w - 18, h - 14, 2, ` fill="${C.crateD}"`) + R(x + 9, y + 9, w - 18, 6, 0, ` fill="${C.crateO}" opacity=".35"`);
    } else {
      for (let i = 1; i < sl; i++) inner += line(`M${x + 6},${r1(y + h * i / sl)} L${x + w - 6},${r1(y + h * i / sl)}`, C.crateS, 2.4);
      // seed label: little packet picture (sprout)
      if (opts.label) {
        const lx = x + w / 2, ly = y + h / 2;
        inner += R(lx - 17, ly - 12, 34, 24, 3, ` fill="#f3ead2" stroke="${C.crateO}" stroke-width="2"`) +
          line(`M${lx},${ly + 8} L${lx},${ly - 2}`, C.leafO, 2) + E(lx - 5, ly - 3, 5, 2.6, ` fill="${C.leaf}" stroke="${C.leafO}" stroke-width="1.2"`) +
          E(lx + 5, ly - 5, 5, 2.6, ` fill="${C.leaf}" stroke="${C.leafO}" stroke-width="1.2"`) + Ci(lx - 10, ly + 6, 1.6, ` fill="${opts.label}"`) + Ci(lx + 10, ly + 6, 1.6, ` fill="${opts.label}"`);
      }
    }
    const frame = R(x, y, 8, h, 0, ` fill="${C.crateL}" opacity=".8"`) + line(`M${x + w - 4},${y + 4} L${x + w - 4},${y + h - 4}`, C.crateS, 3);
    const nails = [[x + 4, y + 5], [x + w - 4, y + 5], [x + 4, y + h - 5], [x + w - 4, y + h - 5]].map(([a, b]) => Ci(a, b, 1.3, ` fill="${C.crateO}"`)).join('');
    return shaded(box, C.crate, C.crateO, C.crateS, R(x, y + h - 9, w, 12, 0), inner + frame + nails, 3);
  };
  let s = '';
  // bottom row (mostly below the ground line at 160)
  s += crate(0, 160, 160, 60) + crate(160, 160, 160, 60, { label: '#e8424f' }) + crate(320, 160, 156, 60);
  // middle row: open crates with props
  s += crate(0, 100, 130, 60, { label: '#ffad33' }) + crate(130, 100, 130, 60, { open: true }) + crate(260, 100, 110, 60) + crate(370, 100, 106, 60, { open: true });
  // top row: lid boards with flat top at 40
  s += crate(0, 40, 170, 60) + crate(170, 40, 150, 60, { label: '#ff9cc0' }) + crate(320, 40, 156, 60);
  // top edge cap: one flat plank line across the full width (walkable surface)
  s += R(-2, 38, 482, 7, 2, ` fill="${C.crateL}" stroke="${C.crateO}" stroke-width="2.4"`);
  // watering can inside the open crate at x 130–260 (floor y 154)
  const can = P('M162,152 L164,118 Q194,112 222,118 L224,152 Z');
  s += tube('M224,126 L248,108', 6, C.can, C.canO, 2.4) + sil(E(250, 106, 6, 3, ' transform="rotate(-36 250 106)"'), C.canS, C.canO, 1.8) +
    tube('M170,118 Q193,92 216,118', 4, C.canS, C.canO, 2.2) +
    shaded(can, C.can, C.canO, C.canS, R(200, 110, 30, 50, 0), line('M170,124 L170,146', C.canL, 3, ' opacity=".9"') + R(164, 132, 60, 5, 0, ` fill="${C.canS}"`), 3);
  // tulip pots inside the open crate at x 370–476
  const pot = (x, col) => tube(`M${x},136 L${x},120`, 2.4, C.leaf, C.leafO, 1.6) +
    sil(P(`M${x - 6},120 Q${x - 7},108 ${x},106 Q${x + 7},108 ${x + 6},120 Q${x},124 ${x - 6},120 Z`), col, C.tulipO, 1.8) +
    shaded(P(`M${x - 11},134 L${x + 11},134 L${x + 8},154 L${x - 8},154 Z`), C.terra, C.terraO, C.terraS, R(x + 2, 130, 12, 30, 0), R(x - 12, 132, 24, 5, 2, ` fill="${C.rim}"`), 2.2);
  s += pot(394, C.tulip) + pot(423, C.lily) + pot(452, C.sun);
  return svg(480, 220, s);
}

// ======================================================================
// CLOUDLET 96×64, centre (48,32): sleepy grey-lilac rain cloud; frame 1 = blink + drizzle shifted
// ======================================================================
function cloudlet(f) {
  begin('cl' + f);
  const puff = Ci(28, 32, 15) + Ci(48, 24, 19) + Ci(68, 31, 15) + Ci(82, 37, 9) + Ci(14, 37, 9) + R(14, 30, 70, 16, 8);
  const body = shaded(puff, C.cloud, C.cloudO, C.cloudS, R(0, 38, 96, 12, 0) + Ci(70, 30, 12),
    Ci(40, 13, 5, ` fill="${C.cloudL}"`) + Ci(30, 21, 3.4, ` fill="${C.cloudL}"`), 3);
  const ey = 31;
  const eye = (x) => f ? line(`M${x - 5},${ey} Q${x},${ey + 4} ${x + 5},${ey}`, C.cloudO, 2.6)
    : line(`M${x - 5},${ey - 1} Q${x},${ey + 3.6} ${x + 5},${ey - 1}`, C.cloudO, 2.6) + line(`M${x - 4},${ey + 2} l-1,2.4 M${x + 4},${ey + 2} l1,2.4`, C.cloudO, 1.4, ' opacity=".7"');
  const face = eye(37) + eye(59) + E(30, 37, 4, 2.4, ` fill="${C.cheek}" opacity=".75"`) + E(66, 37, 4, 2.4, ` fill="${C.cheek}" opacity=".75"`) +
    line('M45,38 Q48,41 51,38', C.cloudO, 2.2) +
    (f ? '' : line('M74,16 l4,0 l-4,4 l4,0', C.cloudO, 1.4, ' opacity=".7"'));
  const off = f ? 4 : 0;
  const drz = [[30, 50], [48, 52], [66, 50]].map(([x, y], i) => line(`M${x - 1},${y + off - (i % 2) * 2} l-2,${7}`, C.drizzle, 2.6) +
    line(`M${x - 1},${y + off - (i % 2) * 2} l-2,${7}`, C.waterO, 0.8, ' opacity=".5"')).join('') +
    drop(f ? 40 : 58, 60 - (f ? 0 : 2), 0.45);
  return svg(96, 64, body + face + drz);
}

// ======================================================================
// HEARTS 64×64
// ======================================================================
function heart(empty) {
  begin(empty ? 'he' : 'ht');
  const h = P('M32,55 C14,42 6,32 6,22 C6,12 14,7 21,7 C27,7 30,11 32,15 C34,11 37,7 43,7 C50,7 58,12 58,22 C58,32 50,42 32,55 Z');
  if (empty) return svg(64, 64, `<g opacity=".95">` + sil(h, C.emptyF, C.emptyO, 3) + `</g>` + P(h.match(/d="([^"]+)"/)[1], ` fill="#ffffff" opacity=".25"`) +
    line('M14,22 Q14,14 21,13', C.emptyO, 2.2, ' opacity=".35"'));
  return svg(64, 64, shaded(h, C.heart, C.heartO, C.heartS, Ci(46, 36, 22),
    E(18, 18, 6, 4, ` fill="${C.heartL}" transform="rotate(-35 18 18)"`) + Ci(26, 14, 1.8, ' fill="#fff"'), 3));
}

// ======================================================================
// ICON 256×256 opaque: Tinker's face + a pink shell on a rainy teal background
// ======================================================================
function icon() {
  begin('ic');
  const defs = `<linearGradient id="icbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.tealT}"/><stop offset="1" stop-color="${C.tealB}"/></linearGradient>` + glowDefs;
  let rain = '';
  for (let i = 0; i < 14; i++) { const x = 12 + (i * 53) % 236, y = 14 + (i * 97) % 220; rain += line(`M${x},${y} l-4,12`, '#bfe6ea', 2.4, ' opacity=".45"'); }
  // reuse the sit frame (head only) scaled up: head bbox ~ x 26–110, y 4–70
  const t = tinker('sit').replace(/^<svg[^>]*>/, '').replace(/<\/svg>\n$/, '').replace(/<defs>.*?<\/defs>/, '');
  begin('ic2');
  const sh = shell(false).replace(/^<svg[^>]*>/, '').replace(/<\/svg>\n$/, '');
  const body = R(0, 0, 256, 256, 52, ' fill="url(#icbg)"') + rain +
    clip(R(0, 0, 256, 256, 52), `<g transform="translate(-50 8) scale(2.5)">${t}</g>`) +
    `<g transform="translate(150 146) scale(1.55)">${sh}</g>` +
    drop(30, 196, 1.6) + drop(226, 36, 1.3) + drop(212, 104, 1);
  return svg(256, 256, body, defs);
}

// ---------- write ----------
const files = {};
['sit', 'pull', 'fly', 'puff', 'rain', 'plop', 'bonk'].forEach(p => { files['tinker_' + p] = tinker(p); });
files.shell = shell(false); files.shell_gold = shell(true); files.magnet = magnet();
files.dock = dock();
['shed', 'fern', 'pond', 'roof'].forEach(k => { files['treat_' + k] = treat(k); });
files.sling = sling(); files.hill = hill();
files.cloudlet_0 = cloudlet(0); files.cloudlet_1 = cloudlet(1);
files.heart = heart(false); files.heart_empty = heart(true);
files.icon = icon();
fs.mkdirSync(OUT, { recursive: true });
for (const [n, s] of Object.entries(files)) fs.writeFileSync(path.join(OUT, n + '.svg'), s);
// remove obsolete kitten/candy files
for (const f of ['grav_floaty', 'grav_normal', 'grav_heavy', 'treat_sprinkle', 'treat_gumdrop', 'treat_cocoa', 'treat_nebula']) {
  const p = path.join(OUT, f + '.svg');
  if (fs.existsSync(p)) fs.unlinkSync(p);
}
console.log('wrote', Object.keys(files).length, 'files to', OUT);
