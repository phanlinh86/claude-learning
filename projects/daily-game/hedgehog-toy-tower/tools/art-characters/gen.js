// Quill's Toy Tower — character & HUD art generator (DESIGN.md §2, §3, §4 "Characters").
// Usage: node tools/art-characters/gen.js [outDir]
// Writes hand-written, original SVGs into game/assets/default/. No dependencies.
'use strict';
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2] || path.join(__dirname, '../../game/assets/default');

// ---------- palette: fill / one shade step / outline (darker shade, never black) / highlight ----------
const C = {
  // Quill the hedgehog
  sp: '#ad6c32', spS: '#8f5726', spO: '#5a3212', spL: '#d0915a', spTip: '#e9c08e',
  cr: '#f8e6c6', crS: '#ead0a4', crO: '#a77b4a', crL: '#fff6e6',
  skin: '#eeb48e', skinS: '#d9946c', skinO: '#9c5f3c', nose: '#4a2a1e',
  // skateboard
  deck: '#e8443a', deckS: '#c22f27', deckO: '#861d18', deckL: '#ff8f80', grip: '#ffd34d',
  wheel: '#2fc1b5', wheelO: '#16756d', hub: '#e3fbf8',
  // shared face
  eye: '#2d1d26', mouth: '#8c2f45', tongue: '#ff8fa3', blush: '#ff8fa8',
  // teddy (honey-brown felt, teal bow tie)
  td: '#c98a4a', tdS: '#a96c32', tdO: '#6c3f17', tdL: '#e8b67c', tdCr: '#f6dcb4', tdCrS: '#e6c08e', tdNose: '#5a3220',
  bow: '#36b88f', bowS: '#23946f', bowO: '#155c45',
  // tin robot (sky-blue tin + silver)
  rb: '#6cb8f0', rbS: '#4a95d4', rbO: '#26598c', rbL: '#bfe4ff',
  ag: '#d8e0ea', agS: '#aeb9c7', agO: '#66758a', agL: '#ffffff',
  lamp: '#ff7a59', lampO: '#b4422a',
  // plush bunny (lilac-pink, white belly, pink button nose)
  bn: '#e6b0e2', bnS: '#c98cc6', bnO: '#874c86', bnL: '#f8dcf6', bnCr: '#fff3fa', bnCrS: '#f1d5e8', bnEar: '#ff9fc0', btn: '#ff6f9a', btnO: '#b13a62',
  // nightcap (soft lavender-blue, white pompom)
  cap: '#93a6ff', capS: '#7184e6', capO: '#3f4aa3', capL: '#c9d3ff', pom: '#ffffff', pomO: '#8d97c9',
  // coins
  coin: '#ffcf33', coinS: '#f0ae1c', coinR: '#d99a12', coinO: '#9a6208', coinL: '#fff3b0',
  rose: '#ff5fa8', roseS: '#e33d8b', roseO: '#9e1f5b', roseL: '#ffc2dd',
  // hearts, piggy bank, shelf
  ht: '#ff5a6e', htS: '#e23b53', htO: '#a3233a', htL: '#ffb7c2', htSt: '#ffd6dc', htE: '#d9a0aa',
  pig: '#ff9fc0', pigS: '#f07aa3', pigO: '#b0466f', pigL: '#ffd6e4', slot: '#7c2a4f',
  wd: '#dca066', wdS: '#bb7f45', wdO: '#77491f', wdL: '#f3c890', wdTop: '#ebb77d', star: '#ffd84d', starO: '#c99413',
};

// ---------- helpers ----------
const f = n => +(+n).toFixed(2);
let PFX = 'x', UID = 0;
const uid = () => PFX + (UID++);
const svg = (w, h, body, defs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
  (defs ? `<defs>${defs}</defs>` : '') + body + `</svg>\n`;
const E = (cx, cy, rx, ry, extra = '') => `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}"${extra}/>`;
const Er = (cx, cy, rx, ry, rot, extra = '') => E(cx, cy, rx, ry, ` transform="rotate(${rot} ${f(cx)} ${f(cy)})"${extra}`);
const Ci = (cx, cy, r, extra = '') => `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}"${extra}/>`;
const R = (x, y, w, h, rx, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(rx)}"${extra}/>`;
const P = (d, extra = '') => `<path d="${d}"${extra}/>`;
const G = (tr, inner) => `<g transform="${tr}">${inner}</g>`;
// silhouette: shapes stroked in the outline colour, then filled on top → one clean outer outline of w px
const sil = (shapes, fill, out, w = 3) =>
  `<g><g fill="${out}" stroke="${out}" stroke-width="${2 * w}" stroke-linejoin="round" stroke-linecap="round">${shapes}</g>` +
  `<g fill="${fill}">${shapes}</g></g>`;
const line = (d, col, w, extra = '') =>
  `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const tube = (d, w, col, out, ow = 3) => line(d, out, w + 2 * ow) + line(d, col, w);
const clipped = (shape, inner) => { const id = uid(); return `<defs><clipPath id="${id}">${shape}</clipPath></defs><g clip-path="url(#${id})">${inner}</g>`; };
// mirrored copy (around x = 70) reuses the first copy's clipPaths
const mirror = (g, w = 140) => g + `<g transform="translate(${w} 0) scale(-1 1)">${g.replace(/<defs>.*?<\/defs>/g, '')}</g>`;
const starPath = (cx, cy, Ro, Ri, rot = -90, n = 5) => {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const a = (rot + i * 180 / n) * Math.PI / 180, r = i % 2 ? Ri : Ro;
    d += (i ? ' L' : 'M') + f(cx + Math.cos(a) * r) + ',' + f(cy + Math.sin(a) * r);
  }
  return d + ' Z';
};
const sparkle = (x, y, r, fill, out, sw = 1.6) => P(`M${f(x)},${f(y - r)} Q${f(x + r * 0.16)},${f(y - r * 0.16)} ${f(x + r)},${f(y)} Q${f(x + r * 0.16)},${f(y + r * 0.16)} ${f(x)},${f(y + r)} Q${f(x - r * 0.16)},${f(y + r * 0.16)} ${f(x - r)},${f(y)} Q${f(x - r * 0.16)},${f(y - r * 0.16)} ${f(x)},${f(y - r)} Z`,
  ` fill="${fill}" stroke="${out}" stroke-width="${sw}" stroke-linejoin="round"`);

// ---------- shared faces ----------
const eyeOpen = (cx, cy, rx, ry, lx = 0) =>
  E(cx, cy, rx, ry, ` fill="${C.eye}"`) +
  E(cx + lx - rx * 0.28, cy - ry * 0.34, rx * 0.46, ry * 0.38, ` fill="#fff"`) +
  Ci(cx + lx + rx * 0.36, cy + ry * 0.42, rx * 0.2, ` fill="#fff" opacity=".85"`);
const eyeHappy = (cx, cy, w, col, sw = 3.4) => line(`M${f(cx - w)},${f(cy + w * 0.35)} Q${f(cx)},${f(cy - w * 0.95)} ${f(cx + w)},${f(cy + w * 0.35)}`, col, sw);
const eyeSleep = (cx, cy, w, col, sw = 3.2) =>
  line(`M${f(cx - w)},${f(cy - w * 0.15)} Q${f(cx)},${f(cy + w * 0.85)} ${f(cx + w)},${f(cy - w * 0.15)}`, col, sw) +
  line(`M${f(cx - w * 0.7)},${f(cy + w * 0.35)} l${f(-w * 0.32)},${f(w * 0.36)} M${f(cx + w * 0.7)},${f(cy + w * 0.35)} l${f(w * 0.32)},${f(w * 0.36)}`, col, sw * 0.6);
const blush = (cx, cy, rx = 7, ry = 4.2, op = 0.75) => E(cx, cy, rx, ry, ` fill="${C.blush}" opacity="${op}"`);
const mouthOpen = (x0, x1, y, d, out) => {
  const cx = (x0 + x1) / 2;
  const shape = `M${f(x0)},${f(y)} Q${f(cx)},${f(y - 2)} ${f(x1)},${f(y)} Q${f(x1 - 1)},${f(y + d)} ${f(cx)},${f(y + d)} Q${f(x0 + 1)},${f(y + d)} ${f(x0)},${f(y)} Z`;
  return P(shape, ` fill="${C.mouth}" stroke="${out}" stroke-width="2.4" stroke-linejoin="round"`) +
    clipped(P(shape), E(cx, y + d, (x1 - x0) * 0.32, d * 0.55, ` fill="${C.tongue}"`));
};
const mouthO = (cx, cy, rx, ry, out) =>
  E(cx, cy, rx, ry, ` fill="${C.mouth}" stroke="${out}" stroke-width="2.4"`) + E(cx, cy + ry * 0.42, rx * 0.58, ry * 0.4, ` fill="${C.tongue}"`);
const smile = (x0, x1, y, d, col, sw = 2.8) => line(`M${f(x0)},${f(y)} Q${f((x0 + x1) / 2)},${f(y + d)} ${f(x1)},${f(y)}`, col, sw);
const wMouth = (cx, y, w, col, sw = 2.6) => line(`M${f(cx - w)},${f(y)} Q${f(cx - w / 2)},${f(y + w * 0.8)} ${f(cx)},${f(y)} Q${f(cx + w / 2)},${f(y + w * 0.8)} ${f(cx + w)},${f(y)}`, col, sw);
function swirl(cx, cy, r, col = C.eye, w = 2.2) {
  let d = '';
  for (let i = 0; i <= 26; i++) { const a = i * 0.55, rr = r * i / 26; d += (i ? ' L' : 'M') + f(cx + Math.cos(a) * rr) + ',' + f(cy + Math.sin(a) * rr); }
  return line(d, col, w);
}

// soft nightcap: base centre (cx,cy), base width w, rotated `rot` degrees; tip flops to the right with a pompom
function nightcap(cx, cy, w, rot) {
  const h = w / 2;
  const cone = P(`M${-h},0 C${-h},${f(-w * 0.62)} ${f(w * 0.1)},${f(-w * 0.86)} ${f(w * 0.88)},${f(-w * 0.44)} C${f(w * 0.6)},${f(-w * 0.4)} ${h + 1},${f(-w * 0.3)} ${h},0 Z`);
  const band = R(-h - 3, -6, w + 6, 10, 5);
  const VS = 0.72;   // flatter cone so the cap stays inside the 150-high frame (visual QA P1-1)
  return G(`translate(${cx} ${cy}) rotate(${rot})`,
    G(`scale(1 ${VS})`,
      sil(cone, C.cap, C.capO) +
      clipped(cone, P(`M${f(-w * 0.2)},${f(-w * 0.7)} C${f(w * 0.15)},${f(-w * 0.45)} ${h},${f(-w * 0.3)} ${h + 4},0 L${f(w * 1.2)},${-w} Z`, ` fill="${C.capS}"`))) +
    Ci(-w * 0.18, -w * 0.26 * VS, 2.2, ` fill="${C.capL}"`) + Ci(w * 0.2, -w * 0.42 * VS, 1.8, ` fill="${C.capL}"`) + Ci(w * 0.02, -w * 0.12 * VS, 1.6, ` fill="${C.capL}"`) +
    sil(band, '#f4f1ff', C.pomO, 2.4) +
    sil(Ci(w * 0.9, -w * 0.42 * VS, 6), C.pom, C.pomO, 2.4) + Ci(w * 0.88, -w * 0.45 * VS, 2.2, ` fill="#fff"`));
}

// =====================================================================
// Quill (160×140): round hedgehog on a skateboard, facing right.
// Body centre (80,78); deck top y 111; wheel bottoms (incl. outline) = feet line y 128; nose tip ≈ (128,70).
// =====================================================================
const QB = { cx: 78, cy: 78, rx: 42, ry: 34 };
const Q_BODY = E(80, 78, 42, 34);
// spiky coat: spikes along the back from lower-left (a0) over the top to the crown (a1); tips sweep backward
function spinePath(puff = 0) {
  const a0 = 138, a1 = 318, n = 11, cx = 76, cy = 80, rx = 41, ry = 35;
  const pt = (deg, add) => { const a = deg * Math.PI / 180; return [cx + Math.cos(a) * (rx + add), cy + Math.sin(a) * (ry + add)]; };
  const step = (a1 - a0) / n;
  let b = pt(a0, -2), d = `M${f(b[0])},${f(b[1])}`;
  for (let i = 0; i < n; i++) {
    const a = a0 + step * i;
    const len = 11 + puff + (i > 1 && i < n - 1 ? 2 : 0);
    const t = pt(a + step * 0.5 - 8, len);            // tip swept back toward the tail
    const c1 = pt(a + step * 0.15, len * 0.55), c2 = pt(a + step * 0.95, len * 0.35);
    const nb = pt(a + step, -2);
    d += ` Q${f(c1[0])},${f(c1[1])} ${f(t[0])},${f(t[1])} Q${f(c2[0])},${f(c2[1])} ${f(nb[0])},${f(nb[1])}`;
  }
  return d + ' Z';
}
function quillBody(puff = 0) {
  const sp = P(spinePath(puff));
  const face = P('M96,44 C106,44 114,52 118,60 C122,63 127,65 130,68 C131,72 128,75 123,76 C121,84 118,94 116,102 C112,110 102,113 90,113 C84,113 80,112 78,110 C84,98 86,86 86,72 C86,60 88,50 96,44 Z');
  // back coat (spines + body blob) with one shade step and highlights
  return sil(sp + Q_BODY, C.sp, C.spO) +
    clipped(sp + Q_BODY, E(64, 112, 58, 24, ` fill="${C.spS}"`) +
      // little spine strokes for texture
      line('M44,66 l-8,3 M52,54 l-7,-1 M62,46 l-5,-4 M76,42 l-3,-6 M48,82 l-9,2 M56,70 l-8,0 M66,58 l-6,-3 M78,52 l-4,-5 M54,96 l-9,4 M64,84 l-8,1',
        C.spO, 2, ' opacity=".45"') +
      line('M40,60 l-7,2 M50,46 l-6,-3 M66,38 l-4,-5', C.spL, 2.4)) +
    // spine tips catching the light
    Ci(57, 37, 2, ` fill="${C.spTip}"`) + Ci(36, 52, 1.8, ` fill="${C.spTip}"`) + Ci(79, 31, 1.8, ` fill="${C.spTip}"`) +
    // ear
    sil(Ci(92, 42, 7), C.skin, C.skinO, 2.6) + Ci(93, 43, 3.4, ` fill="${C.skinS}"`) +
    // cream face + belly with its own outline and a shade step under the chin
    sil(face, C.cr, C.crO) +
    clipped(face, E(100, 112, 30, 14, ` fill="${C.crS}"`) + E(116, 82, 10, 5, ` fill="${C.crS}"`) + Er(100, 52, 8, 3.4, -25, ` fill="${C.crL}"`)) +
    // nose ball
    sil(Ci(127, 69, 4.6), C.nose, '#2f1a12', 1.2) + Ci(125.6, 67.4, 1.5, ` fill="#fff" opacity=".8"`);
}
const QFACE = {
  idle: () => eyeOpen(101, 60, 5.6, 7.2, 0.4) + eyeOpen(114, 59, 4.4, 6.2, 0.4) + blush(104, 75, 5.5, 3.4, 0.85) +
    smile(110, 121, 79, 4.5, C.crO, 2.6),
  hop: () => eyeOpen(101, 59, 5.8, 7.6, 0.4) + eyeOpen(114, 58, 4.6, 6.6, 0.4) + blush(103, 75, 5.5, 3.4, 0.85) +
    mouthOpen(108, 122, 77, 9, C.crO),
  boop: () => eyeHappy(101, 61, 5.8, C.crO, 3.2) + eyeHappy(114, 60, 4.6, C.crO, 3) + blush(103, 74, 7, 4.2, 1) +
    mouthOpen(107, 123, 76, 11, C.crO),
  dizzy: () => swirl(101, 60, 6.6) + swirl(114, 59, 5.6, C.eye, 2) + blush(104, 75, 5.5, 3.4, 0.7) +
    line('M106,81 q2.5,-3 5,0 t5,0 t5,-1', C.crO, 2.4),
};
// skateboard: deck top y 111, wheel centres y 121 (r 4 + 3 outline → bottom 128)
function board() {
  const deck = P('M24,104 C27,110 33,111 42,111 L118,111 C127,111 133,110 136,104 C139,106 139,112 134,115 C130,117 124,117 118,117 L42,117 C36,117 30,117 26,115 C21,112 21,106 24,104 Z');
  const wheel = x => sil(Ci(x, 121, 4), C.wheel, C.wheelO) + Ci(x, 121, 1.6, ` fill="${C.hub}"`);
  return sil(R(44, 114, 10, 5, 2) + R(106, 114, 10, 5, 2), '#c7cfda', '#6b7585', 2) +
    wheel(49) + wheel(111) +
    sil(deck, C.deck, C.deckO) +
    clipped(deck, R(20, 115, 120, 6, 0, ` fill="${C.deckS}"`) + line('M30,108 C33,111 38,111.6 44,111.6 L116,111.6 C122,111.6 127,111 130,108', C.deckL, 1.6)) +
    // little painted lightning stripe + stars
    P('M66,113 L74,113 L71,114.5 L80,114.5', ` fill="none" stroke="${C.grip}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"`) +
    P(starPath(56, 114, 2.6, 1.1), ` fill="${C.grip}"`) + P(starPath(94, 114, 2.6, 1.1), ` fill="${C.grip}"`);
}
const foot = (x, y, rot = 0) => sil(Er(x, y, 8.5, 4.2, rot), C.skin, C.skinO, 2.6) + Er(x + 1, y + 1.2, 6, 1.8, rot, ` fill="${C.skinS}"`);
const hand = (x, y, r = 5) => sil(Er(x, y, r * 1.25, r * 0.95, -30), C.skin, C.skinO, 2.4) + Er(x + 1, y + 1.4, r * 0.8, r * 0.4, -30, ` fill="${C.skinS}"`);
function quill(frame) {
  PFX = 'q' + frame[0]; UID = 0;
  let g;
  if (frame === 'hop') {
    // ollie: board tilted nose-up about the deck centre, lifted; knees tucked onto the deck
    g = G('translate(0 -3) rotate(-12 80 113)', board()) +
      quillBody(2) +
      foot(66, 106, -12) + foot(99, 99.5, -12) +
      hand(109, 92, 5) + QFACE.hop();
  } else if (frame === 'boop') {
    // landing squash around the feet point, paw up for a high-five
    g = G('translate(80 128) scale(1.08 0.9) translate(-80 -128)',
      board() + quillBody() + foot(64, 109) + foot(98, 109) +
      tube('M108,92 C116,84 124,72 130,58', 7, C.skin, C.skinO, 2.6) +
      sil(Ci(132, 52, 7) + Er(126, 46, 2.8, 4.2, -25) + Er(132, 43.5, 2.8, 4.4, 0) + Er(138.5, 46, 2.8, 4.2, 25), C.skin, C.skinO, 2.6) +
      Ci(132, 53, 2.6, ` fill="${C.skinS}"`) + QFACE.boop());
  } else {
    g = board() + quillBody() + foot(64, 109) + foot(98, 109) + hand(110, 95, 5) + QFACE[frame]();
  }
  return svg(160, 140, g);
}

// =====================================================================
// Toys (140×150). Body bottom y 150, head top ≈ y 10, coin centre (70,94), paws at (42,100), (98,100)
// =====================================================================
const TORSO = P('M26,150 C24,112 40,80 70,78 C100,80 116,112 114,150 Z');

// face kit shared by the toys: eye x's, eye y, eye size, mouth y, outline colour, cheek y
function toyFace(frame, k) {
  const { ex, ey, rx, ry, my, out, cy, mouth = 'w' } = k;
  const [a, b] = ex;
  const cheeks = op => blush(a - 9, cy, 7, 4.2, op) + blush(b + 9, cy, 7, 4.2, op);
  const restMouth = mouth === 'w' ? wMouth(70, my, 6, out, 2.8) : smile(62, 78, my, 6, out, 2.8);
  if (frame === 'up') return eyeOpen(a, ey, rx, ry, 0.4) + eyeOpen(b, ey, rx, ry, 0.4) + cheeks(0.8) + restMouth;
  if (frame === 'happy') return eyeHappy(a, ey + 1, rx * 1.05, out, 3.6) + eyeHappy(b, ey + 1, rx * 1.05, out, 3.6) + cheeks(1) +
    blush(a - 9, cy, 9.5, 5.6, 0.5) + blush(b + 9, cy, 9.5, 5.6, 0.5) + mouthOpen(70 - 9, 70 + 9, my - 1, 11, out);
  if (frame === 'wow') // just woken: big round sparkly eyes, little "o" mouth, raised brows — "huh?", never scary
    return eyeOpen(a, ey - 1, rx * 1.15, ry * 1.12, 0) + eyeOpen(b, ey - 1, rx * 1.15, ry * 1.12, 0) +
      Ci(a + rx * 0.5, ey - ry * 0.7, 1.5, ' fill="#fff"') + Ci(b + rx * 0.5, ey - ry * 0.7, 1.5, ' fill="#fff"') +
      line(`M${a - 7},${f(ey - ry * 1.12 - 6)} Q${a},${f(ey - ry * 1.12 - 10)} ${a + 7},${f(ey - ry * 1.12 - 7)}`, out, 2.6) +
      line(`M${b - 7},${f(ey - ry * 1.12 - 7)} Q${b},${f(ey - ry * 1.12 - 10)} ${b + 7},${f(ey - ry * 1.12 - 6)}`, out, 2.6) +
      cheeks(0.6) + mouthO(70, my + 3, 4, 4.8, out);
  return eyeSleep(a, ey + 1, rx * 1.05, out) + eyeSleep(b, ey + 1, rx * 1.05, out) + cheeks(0.9) + smile(65, 75, my + 1, 4, out, 2.6);
}

// arms: awake → from the shoulder round to the paw at (42,100); happy → cheering up; wow → paws up by the cheeks
const ARM = {
  up: 'M36,86 C30,92 32,98 40,100',
  happy: 'M36,86 C28,82 22,74 20,64',
  wow: 'M36,88 C28,88 22,84 20,76',
};
const PAWPOS = { up: [42, 100, 0], happy: [19, 60, -25], wow: [19, 72, -40] };
function toyArms(frame, K) {
  if (frame === 'sleepy') return '';
  const [x, y, rot] = PAWPOS[frame];
  return mirror(tube(ARM[frame], K.armW, K.armCol, K.armO) + K.paw(x, y, rot));
}
// sleepy: paws folded together under the chin (arms crossed over the chest)
function toyArmsSleepy(K) {
  return tube('M34,92 C40,98 52,96 60,88', K.armW, K.armCol, K.armO) + tube('M106,92 C100,98 88,96 80,88', K.armW, K.armCol, K.armO) +
    K.paw(61, 86, -70, 0.85) + G('translate(140 0) scale(-1 1)', K.paw(61, 86, -70, 0.85).replace(/<defs>.*?<\/defs>/g, ''));
}

// ---------- teddy bear ----------
const TD = { head: E(70, 44, 37, 33) };
function teddyBody() {
  const ears = Ci(37, 19, 13) + Ci(103, 19, 13);
  const muzzle = E(70, 58, 16, 12);
  return sil(ears, C.td, C.tdO) + Ci(38, 20, 7, ` fill="${C.tdCr}"`) + Ci(102, 20, 7, ` fill="${C.tdCr}"`) +
    sil(TORSO, C.td, C.tdO) +
    clipped(TORSO, E(104, 132, 18, 44, ` fill="${C.tdS}"`) + E(70, 124, 24, 26, ` fill="${C.tdCr}"`) +
      E(70, 124, 19, 21, ` fill="none" stroke="${C.tdCrS}" stroke-width="1.8" stroke-dasharray="3.5 3"`)) +
    sil(TD.head, C.td, C.tdO) +
    clipped(TD.head, E(70, 80, 44, 14, ` fill="${C.tdS}"`) + Er(52, 20, 11, 5, -18, ` fill="${C.tdL}"`)) +
    // felt seam down the forehead
    line('M70,13 L70,30', C.tdS, 1.8, ' stroke-dasharray="3 2.6"') +
    sil(muzzle, C.tdCr, C.tdO, 2.4) + clipped(muzzle, E(70, 68, 18, 5, ` fill="${C.tdCrS}"`)) +
    // nose
    P('M63.5,52 Q70,49 76.5,52 Q75,57.5 70,58.5 Q65,57.5 63.5,52 Z', ` fill="${C.tdNose}"`) + E(68, 52.2, 2, 1, ` fill="#fff" opacity=".7"`) +
    line('M70,58 L70,61', C.tdNose, 2) +
    // bow tie
    sil(P('M70,82 L56,75 Q53,82 56,89 Z M70,82 L84,75 Q87,82 84,89 Z') + Ci(70, 82, 4.5), C.bow, C.bowO, 2.4) +
    P('M70,82 L57,78 Q56,82 57,86 Z', ` fill="${C.bowS}"`) + Ci(70, 82, 3, ` fill="${C.bowS}"`) + Ci(69, 81, 1.1, ` fill="#fff" opacity=".7"`);
}
function teddyPaw(x, y, rot = 0, s = 1) {
  const paw = Er(x, y, 11 * s, 12.5 * s, rot + 8);
  return sil(paw, C.td, C.tdO) +
    clipped(paw, E(x - 5 * s, y + 8 * s, 10 * s, 8 * s, ` fill="${C.tdS}"`)) +
    Er(x + 3.5 * s, y + 1 * s, 5 * s, 6.5 * s, rot, ` fill="${C.tdCr}"`) +
    Ci(x + 6 * s, y - 6 * s, 1.8 * s, ` fill="${C.tdCr}"`) + Ci(x + 8.4 * s, y - 1.5 * s, 1.8 * s, ` fill="${C.tdCr}"`) +
    Er(x - 4 * s, y - 6 * s, 3 * s, 1.8 * s, -30, ` fill="${C.tdL}"`);
}

// ---------- tin wind-up robot ----------
const RB = { head: R(33, 12, 74, 60, 17), torso: P('M30,150 L30,94 Q30,78 46,78 L94,78 Q110,78 110,94 L110,150 Z') };
function robotAntenna(droop) {
  if (droop) return tube('M90,13 C96,4 108,6 112,16', 3, C.ag, C.agO, 2) + sil(Ci(113, 20, 4.4), C.lamp, C.lampO, 2.2) + Ci(112, 18.6, 1.4, ` fill="#fff"`);
  return tube('M88,13 L94,4', 3, C.ag, C.agO, 2) + sil(Ci(95, 3.6, 4.4), C.lamp, C.lampO, 2.2) + Ci(94, 2.4, 1.4, ` fill="#fff"`);
}
function robotBody(sleepy) {
  const rivets = pts => pts.map(([x, y]) => Ci(x, y, 1.8, ` fill="${C.agL}" stroke="${C.agO}" stroke-width="1"`)).join('');
  const key = sil(R(108, 106, 12, 6, 2) + E(128, 100, 7, 9) + E(128, 118, 7, 9), C.ag, C.agO, 2.6) +
    E(128, 100, 2.6, 4, ` fill="${C.agS}"`) + E(128, 118, 2.6, 4, ` fill="${C.agS}"`) + Er(126, 96, 2, 1.2, -40, ` fill="#fff"`);
  return key +
    // neck + ear bolts
    sil(R(56, 66, 28, 16, 4), C.ag, C.agO) + line('M58,72 H82 M58,77 H82', C.agS, 1.6) +
    sil(Ci(31, 44, 7.5) + Ci(109, 44, 7.5), C.ag, C.agO) + Ci(31, 44, 3, ` fill="${C.agS}"`) + Ci(109, 44, 3, ` fill="${C.agS}"`) +
    sil(RB.torso, C.rb, C.rbO) +
    clipped(RB.torso, R(92, 70, 30, 90, 0, ` fill="${C.rbS}"`) + R(34, 82, 6, 60, 3, ` fill="${C.rbL}" opacity=".7"`)) +
    // riveted chest plate with a heart dial and two buttons
    sil(R(48, 104, 44, 34, 8), C.ag, C.agO, 2.4) + R(48, 128, 44, 10, 5, ` fill="${C.agS}"`) +
    rivets([[53, 109], [87, 109], [53, 133], [87, 133]]) +
    Ci(62, 120, 4.5, ` fill="${C.lamp}" stroke="${C.lampO}" stroke-width="1.8"`) + Ci(78, 120, 4.5, ` fill="#ffd84d" stroke="#b68a10" stroke-width="1.8"`) +
    Ci(61, 118.6, 1.3, ` fill="#fff"`) + Ci(77, 118.6, 1.3, ` fill="#fff"`) +
    robotAntenna(sleepy) +
    sil(RB.head, C.rb, C.rbO) +
    clipped(RB.head, R(33, 58, 74, 20, 0, ` fill="${C.rbS}"`) + R(40, 16, 22, 4, 2, ` fill="${C.rbL}"`)) +
    // face plate
    sil(R(42, 25, 56, 38, 12), '#e9f6ff', C.rbO, 2) + R(42, 53, 56, 10, 5, ` fill="#d3e9f8"`) +
    rivets([[38, 18], [102, 18], [38, 67], [102, 67]]);
}
function robotPaw(x, y, rot = 0, s = 1) {
  // round tin mitt with a pincer notch facing the coin
  const mitt = Ci(x, y, 11 * s);
  return sil(mitt, C.rb, C.rbO) + clipped(mitt, E(x - 4 * s, y + 8 * s, 12 * s, 7 * s, ` fill="${C.rbS}"`)) +
    G(`rotate(${rot} ${f(x)} ${f(y)})`, line(`M${f(x + 3 * s)},${f(y)} L${f(x + 10 * s)},${f(y)}`, C.rbO, 2.4 * s)) +
    Ci(x - 3 * s, y - 4 * s, 2.4 * s, ` fill="${C.rbL}"`);
}

// ---------- plush bunny ----------
const BN = { head: Ci(70, 44, 33) };
function bunnyEars(sleepy) {
  // long lop ears hanging down the sides; sleepy → right ear folded over the top of the head
  const earL = P('M50,20 C36,8 18,12 14,30 C10,48 14,70 22,80 C30,84 34,76 32,66 C30,52 34,36 50,30 Z');
  const innerL = P('M44,24 C32,17 22,22 20,34 C18,48 20,64 25,74 C27,76 29,73 28,68 C26,54 30,38 44,28 Z');
  const earR = `<g transform="translate(140 0) scale(-1 1)">${earL}</g>`;
  const innerR = `<g transform="translate(140 0) scale(-1 1)">${innerL}</g>`;
  if (!sleepy) return sil(earL + earR, C.bn, C.bnO) + innerL.replace('/>', ` fill="${C.bnEar}"/>`) + innerR.replace('/>', ` fill="${C.bnEar}"/>`);
  return sil(earL, C.bn, C.bnO) + innerL.replace('/>', ` fill="${C.bnEar}"/>`);
}
function bunnyFoldedEar() {
  // the right ear flopped over the head, lying across like a little blanket (drawn after the head)
  const ear = P('M90,22 C100,8 92,-1 76,2 C60,5 46,14 40,26 C38,32 44,34 48,30 C56,22 70,16 84,18 C88,19 88,24 90,22 Z');
  return sil(ear, C.bn, C.bnO) + clipped(ear, E(64, 28, 30, 6, ` fill="${C.bnS}"`)) +
    line('M48,26 C58,16 72,9 86,10', C.bnEar, 3);
}
function bunnyBody(sleepy) {
  return bunnyEars(sleepy) +
    sil(TORSO, C.bn, C.bnO) +
    clipped(TORSO, E(104, 132, 18, 44, ` fill="${C.bnS}"`) + E(70, 124, 24, 27, ` fill="${C.bnCr}"`) +
      line('M70,98 L70,150', C.bnCrS, 1.8, ' stroke-dasharray="3.5 3"')) +
    // cotton tail peeking out on the right
    sil(Ci(114, 130, 8), C.bnCr, C.bnO, 2.4) +
    sil(BN.head, C.bn, C.bnO) +
    clipped(BN.head, E(70, 80, 44, 14, ` fill="${C.bnS}"`) + E(70, 60, 19, 12, ` fill="${C.bnCr}"`) + Er(52, 22, 10, 5, -25, ` fill="${C.bnL}"`)) +
    // stitched seam down the forehead
    line('M70,12 L70,30', C.bnS, 1.8, ' stroke-dasharray="3 2.6"') +
    // button nose with two holes
    sil(Ci(70, 54, 4.6), C.btn, C.btnO, 1.8) + Ci(68.6, 54, 0.9, ` fill="${C.btnO}"`) + Ci(71.4, 54, 0.9, ` fill="${C.btnO}"`) +
    (sleepy ? bunnyFoldedEar() : '');
}
function bunnyPaw(x, y, rot = 0, s = 1) {
  const paw = Er(x, y, 11 * s, 12 * s, rot);
  return sil(paw, C.bn, C.bnO) + clipped(paw, E(x - 5 * s, y + 8 * s, 10 * s, 7 * s, ` fill="${C.bnS}"`)) +
    Er(x + 3.5 * s, y + 1.5 * s, 4.5 * s, 5.2 * s, rot, ` fill="${C.bnEar}"`) +
    line(`M${f(x - 1 * s)},${f(y - 9 * s)} l${f(4 * s)},${f(1 * s)}`, C.bnO, 1.4 * s, ' opacity=".5"') +
    Er(x - 4 * s, y - 6 * s, 3 * s, 1.8 * s, -30, ` fill="${C.bnL}"`);
}

const KINDS = {
  teddy: {
    body: () => teddyBody(), paw: teddyPaw, armCol: C.td, armO: C.tdO, armW: 12,
    face: { ex: [54, 86], ey: 40, rx: 6.2, ry: 7.6, my: 62, out: C.tdO, cy: 55 },
    cap: () => nightcap(66, 24, 32, -12),
  },
  robot: {
    body: s => robotBody(s), paw: robotPaw, armCol: C.ag, armO: C.agO, armW: 9,
    face: { ex: [57, 83], ey: 41, rx: 6.6, ry: 7.6, my: 54, out: C.rbO, cy: 53, mouth: 'smile' },
    cap: () => nightcap(54, 24, 30, -18),
  },
  bunny: {
    body: s => bunnyBody(s), paw: bunnyPaw, armCol: C.bn, armO: C.bnO, armW: 11,
    face: { ex: [55, 85], ey: 40, rx: 6.6, ry: 7.8, my: 60, out: C.bnO, cy: 52 },
    cap: () => nightcap(62, 23, 30, -10),
  },
};
function toy(kind, frame) {
  const K = KINDS[kind]; PFX = kind.slice(0, 2) + frame.slice(0, 2); UID = 0;
  if (frame === 'paws') return svg(140, 150, mirror(K.paw(42, 100, 0)));
  const s = frame === 'sleepy';
  const arms = s ? toyArmsSleepy(K) : toyArms(frame, K);
  return svg(140, 150, K.body(s) + toyFace(frame, K.face) + arms + (s ? K.cap() : ''));
}

// =====================================================================
// Coins (64×64), centre (32,32), r 27 (outline to 30)
// =====================================================================
function coinBase(fill, shade, rim, out, light) {
  const disc = Ci(32, 32, 27);
  return sil(disc, rim, out) +
    Ci(32, 32, 22.5, ` fill="${fill}"`) +
    clipped(Ci(32, 32, 22.5), Ci(38, 38, 22, ` fill="${shade}"`) + Ci(30, 30, 21, ` fill="${fill}"`)) +
    Ci(32, 32, 22.5, ` fill="none" stroke="${out}" stroke-width="1.4" opacity=".45"`);
}
function coin() {
  PFX = 'cn'; UID = 0;
  return svg(64, 64, coinBase(C.coin, C.coinS, C.coinR, C.coinO, C.coinL) +
    // embossed star: shadow, face
    P(starPath(33, 34, 13, 5.6), ` fill="${C.coinR}" stroke="${C.coinR}" stroke-width="2.4" stroke-linejoin="round"`) +
    P(starPath(32, 32.6, 12.5, 5.4), ` fill="${C.coin}" stroke="${C.coinO}" stroke-width="1.4" stroke-linejoin="round" stroke-opacity=".5"`) +
    // white glint
    P('M14,24 C16,16 22,11 29,9', ` fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" opacity=".9"`) +
    Ci(13.5, 30, 1.8, ` fill="#fff" opacity=".85"`) + sparkle(48, 15, 4.6, '#fff', '#fff', 0.5));
}
function coinStar() {
  PFX = 'cs'; UID = 0;
  return svg(64, 64, coinBase(C.rose, C.roseS, C.roseS, C.roseO, C.roseL) +
    // big gold star filling the face
    sil(P(starPath(32, 33.5, 19, 8.4)), C.coin, C.coinO, 1.8) +
    clipped(P(starPath(32, 33.5, 19, 8.4)), P('M32,33.5 L60,60 L0,64 L4,40 Z', ` fill="${C.coinS}"`)) +
    P(starPath(30.5, 30.5, 6, 2.6), ` fill="${C.coinL}"`) +
    P('M13,22 C15,16 19,12 24,10', ` fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".85"`) +
    // three white sparkle points poking out of the rim
    sparkle(54, 9, 7.5, '#fff', C.roseO, 1.6) + sparkle(8, 52, 6, '#fff', C.roseO, 1.6) + sparkle(58, 48, 4.4, '#fff', C.roseO, 1.4));
}

// =====================================================================
// HUD: plush hearts (48×48), piggy bank (64×64); Quill's shelf (200×70); icon (256×256)
// =====================================================================
const HEART = 'M24,42 C14,35 5,28 5,18 C5,11 10,6 16,6 C20,6 22.6,8.4 24,11.4 C25.4,8.4 28,6 32,6 C38,6 43,11 43,18 C43,28 34,35 24,42 Z';
const HEART_IN = 'M24,37.4 C15.6,31.4 9,25.6 9,18 C9,13.2 12.4,10 16,10 C19.6,10 22.4,12.6 24,16.4 C25.6,12.6 28.4,10 32,10 C35.6,10 39,13.2 39,18 C39,25.6 32.4,31.4 24,37.4 Z';
function heart() {
  PFX = 'ht'; UID = 0;
  return svg(48, 48, sil(P(HEART), C.ht, C.htO) +
    clipped(P(HEART), E(32, 36, 22, 14, ` fill="${C.htS}"`)) +
    P(HEART_IN, ` fill="none" stroke="${C.htSt}" stroke-width="1.6" stroke-dasharray="3 2.6" stroke-linecap="round" opacity=".9"`) +
    Er(14.5, 16, 4.4, 2.8, -40, ` fill="${C.htL}"`) + Ci(19.5, 13, 1.4, ` fill="#fff" opacity=".9"`));
}
function heartEmpty() {
  PFX = 'he'; UID = 0;
  return svg(48, 48, P(HEART, ` fill="#ffffff" fill-opacity=".35" stroke="${C.htE}" stroke-width="3" stroke-linejoin="round"`) +
    P(HEART_IN, ` fill="none" stroke="${C.htE}" stroke-width="1.4" stroke-dasharray="3 2.6" stroke-linecap="round" opacity=".8"`));
}
function piggy() {
  PFX = 'pg'; UID = 0;
  const body = E(30, 36, 21, 16);
  const legs = R(15, 44, 8, 13, 3.5) + R(35, 44, 8, 13, 3.5);
  const snout = E(51, 36, 5, 6.4);
  const ear = P('M35,23 L41,12 L45,25 Z');
  return svg(64, 64,
    // curly tail on the left
    line('M10,33 c-6,-1 -6,-8 -1,-8 c4,0 3,6 -1,5', C.pigO, 4.4) + line('M10,33 c-6,-1 -6,-8 -1,-8 c4,0 3,6 -1,5', C.pig, 2) +
    sil(legs, C.pigS, C.pigO, 2.6) + R(15, 53, 8, 4, 2, ` fill="${C.pigO}" opacity=".5"`) + R(35, 53, 8, 4, 2, ` fill="${C.pigO}" opacity=".5"`) +
    sil(body + snout + ear, C.pig, C.pigO) +
    clipped(body, E(32, 50, 26, 9, ` fill="${C.pigS}"`)) +
    P('M38,23 L41,16 L43,24 Z', ` fill="${C.pigS}"`) +
    E(52, 36, 3.6, 4.8, ` fill="${C.pigS}"`) + E(51.5, 34, 0.9, 1.4, ` fill="${C.pigO}"`) + E(51.5, 38.4, 0.9, 1.4, ` fill="${C.pigO}"`) +
    // eye + cheek
    E(42, 31, 2, 2.6, ` fill="${C.eye}"`) + Ci(42.6, 30, 0.8, ` fill="#fff"`) + E(43, 39, 3.4, 2, ` fill="${C.blush}" opacity=".9"`) +
    // coin slot with a coin peeking in
    sil(Ci(28, 17, 6.5), C.coin, C.coinO, 2) + Ci(26.5, 15.5, 2, ` fill="${C.coinL}"`) +
    R(20, 19.5, 16, 4.6, 2.3, ` fill="${C.slot}"`) +
    // highlight
    Er(20, 28, 6, 3, -25, ` fill="${C.pigL}"`) + Ci(14, 34, 1.4, ` fill="#fff" opacity=".8"`));
}
function shelf() {
  PFX = 'sh'; UID = 0;
  // top surface (seen slightly from above) y 27–35, front edge y 35–44, ramp lips curling up at both ends
  const top = P('M22,27 L178,27 L182,35 L18,35 Z');
  const front = R(16, 34, 168, 11, 3);
  const lipL = P('M24,27 C16,27 10,22 7,13 C6,10 2,10 2,14 C3,26 8,38 18,44 L24,44 Z');
  const lipR = `<g transform="translate(200 0) scale(-1 1)">${lipL}</g>`;
  const bracket = x => P(`M${x - 6},44 L${x + 6},44 L${x + 6},48 C${x + 6},56 ${x},60 ${x - 6},62 Z`);
  const stars = [[42, 39.5, 3.2], [100, 39.5, 3.6], [158, 39.5, 3.2], [71, 39.5, 2.2], [129, 39.5, 2.2]]
    .map(([x, y, r]) => P(starPath(x, y, r, r * 0.45), ` fill="${C.star}" stroke="${C.starO}" stroke-width=".8" stroke-linejoin="round"`)).join('');
  return svg(200, 70,
    sil(bracket(52) + bracket(148), C.wdS, C.wdO) +
    sil(front + top + lipL + lipR, C.wd, C.wdO) +
    top.replace('/>', ` fill="${C.wdTop}"/>`) +
    line('M30,31 L170,31', C.wdL, 1.4, ' opacity=".8"') + line('M60,29 L96,29 M120,33 L150,33', C.wdS, 1, ' opacity=".5"') +
    R(16, 41, 168, 4, 2, ` fill="${C.wdS}"`) +
    clipped(lipL + lipR, E(14, 40, 10, 6, ` fill="${C.wdS}"`) + E(186, 40, 10, 6, ` fill="${C.wdS}"`)) +
    line('M5,15 C6,22 10,30 16,36', C.wdL, 1.6) + line('M195,15 C194,22 190,30 184,36', C.wdL, 1.6) +
    stars + Ci(52, 54, 1.6, ` fill="${C.wdO}"`) + Ci(148, 54, 1.6, ` fill="${C.wdO}"`));
}
function icon() {
  PFX = 'ic'; UID = 0;
  const defs = `<linearGradient id="icbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#63bdff"/><stop offset="1" stop-color="#2f78d8"/></linearGradient>` +
    `<clipPath id="icc"><rect width="256" height="256" rx="56"/></clipPath>`;
  const conf = [[30, 40, '#ffd84d'], [222, 34, '#ff8fb8'], [214, 214, '#ffd84d'], [36, 214, '#7fe3c9'], [128, 22, '#ffffff']]
    .map(([x, y, c]) => P(starPath(x, y, 7, 3), ` fill="${c}" opacity=".8"`)).join('');
  const bg = `<rect width="256" height="256" rx="56" fill="url(#icbg)"/><g clip-path="url(#icc)">` +
    E(128, 300, 190, 90, ' fill="#2a66bf"') + conf + `</g>`;
  // Quill (idle) whole, body centre (85,80) → icon (128,150); he looks up at the coin top-right
  const q = `<g clip-path="url(#icc)">${G('translate(-44 -12) scale(2.05)', board() + quillBody() + foot(64, 109) + foot(98, 109) + hand(110, 95, 5) + QFACE.idle())}</g>`;
  const cn = G('translate(168 12) scale(1.12)', coinInner());
  return svg(256, 256, bg + q + cn + `<rect x="4" y="4" width="248" height="248" rx="52" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="3"/>`, defs);
}
function coinInner() { const s = coin(); return s.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, ''); }

// ---------- write ----------
fs.mkdirSync(OUT, { recursive: true });
const files = {};
for (const fr of ['idle', 'hop', 'boop', 'dizzy']) files['pip_' + fr] = quill(fr);
for (const k of Object.keys(KINDS)) for (const fr of ['up', 'happy', 'wow', 'sleepy', 'paws']) files[k + '_' + fr] = toy(k, fr);
files.firefly = coin(); files.firefly_gold = coinStar();
files.leaf = heart(); files.leaf_empty = heartEmpty(); files.jar = piggy(); files.lilypad = shelf(); files.icon = icon();
for (const [n, s] of Object.entries(files)) {
  if (/<text|<image|<script|href=|font|@import|feGaussianBlur/i.test(s)) throw new Error(n + ': forbidden element');
  if (/#000\b|#000000|"black"/i.test(s)) throw new Error(n + ': pure black');
  const ids = [...s.matchAll(/id="([^"]+)"/g)].map(m => m[1]);
  if (new Set(ids).size !== ids.length) throw new Error(n + ': duplicate ids ' + ids);
  fs.writeFileSync(path.join(OUT, n + '.svg'), s);
}
console.log('wrote ' + Object.keys(files).length + ' SVGs to ' + OUT);
