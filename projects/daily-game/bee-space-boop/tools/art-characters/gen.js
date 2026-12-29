// Hum's Cupcake Moons — character & HUD art generator (DESIGN.md §2, §3, §4 "Characters").
// Usage: node tools/art-characters/gen.js [outDir]
// Writes hand-written, original SVGs into game/assets/default/. No dependencies.
'use strict';
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2] || path.join(__dirname, '../../game/assets/default');

// ---------- palette: fill / one shade step / outline (darker shade, never black) / highlight ----------
const C = {
  // Hum the space bee
  hy: '#ffc928', hyS: '#f2a91c', hyO: '#9a5d12', hyL: '#ffe78f',
  hb: '#5a3a22', hbO: '#3e2716', hbL: '#7d5638',
  // wing
  wg: '#cfeeff', wgO: '#7fb3d6', wgR: '#a9d4ef',
  // shared face
  eye: '#2d1d26', mouth: '#8c2f45', tongue: '#ff8fa3', blush: '#ff8fa8',
  // moon mouse (grey-lavender, pink ears)
  ms: '#bcb5db', msS: '#9f97c6', msO: '#5f5791', msL: '#e2def3', msCr: '#f3f0fb', msCrS: '#dcd6ee', msEar: '#ffb3c9', msNose: '#ff86ad', msNoseO: '#b4466c',
  // Blip the alien (mint)
  al: '#5fd68a', alS: '#41b66e', alO: '#257a49', alL: '#a9f0c3', alCr: '#c8f6d9', alBall: '#ff8fc8', alBallO: '#b5468a', alEye: '#fbfffc',
  // space chick (lemon, orange beak, white eggshell helmet)
  ck: '#ffe14d', ckS: '#f5c21a', ckO: '#a87a08', ckL: '#fff3a6', ckCr: '#fff7c9',
  bk: '#ff9a3c', bkS: '#ec7a1e', bkO: '#b0561a',
  sh: '#fffaf0', shS: '#e9e0cf', shO: '#958a76', shL: '#ffffff',
  // nightcap (soft lavender-blue, white pompom)
  cap: '#93a6ff', capS: '#7184e6', capO: '#3f4aa3', capL: '#c9d3ff', pom: '#ffffff', pomO: '#8d97c9',
  // cupcakes
  fr: '#ff7eb6', frS: '#e9579a', frO: '#a8336c', frL: '#ffc6df',
  wr: '#2fb7b0', wrS: '#1f968f', wrO: '#14605c', wrL: '#86e3dc',
  ch: '#ff3b4f', chO: '#a51f2e', stem: '#4f8a2c',
  gd: '#ffd23f', gdS: '#f2ad16', gdO: '#9c6c08', gdL: '#fff3b0',
  // hearts, honey pot, hive pod
  ht: '#ff5a6e', htS: '#e23b53', htO: '#a3233a', htL: '#ffb7c2', htE: '#d9a0aa',
  pot: '#f4a42a', potS: '#d9820f', potO: '#8f4f07', potL: '#ffd486', honey: '#ffcf3d', honeyL: '#fff0a8', label: '#fff4dc', labelO: '#c98a3a',
  pod: '#9a90e0', podS: '#776bc9', podO: '#43398a', podL: '#c9c2f6', comb: '#ffc04a', combS: '#e99a1c', combL: '#ffe08a', lamp: '#7ff3ff', lampO: '#2b8ea3',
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
const noDefs = s => s.replace(/<defs>.*?<\/defs>/g, '');
// mirrored copy (around x = w/2) reuses the first copy's clipPaths
const mirror = (g, w = 140) => g + `<g transform="translate(${w} 0) scale(-1 1)">${noDefs(g)}</g>`;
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
const eyeSleep = (cx, cy, w, col, sw = 3.4) =>
  line(`M${f(cx - w)},${f(cy - w * 0.1)} Q${f(cx)},${f(cy + w * 0.9)} ${f(cx + w)},${f(cy - w * 0.1)}`, col, sw) +
  line(`M${f(cx - w * 0.7)},${f(cy + w * 0.4)} l${f(-w * 0.3)},${f(w * 0.38)} M${f(cx + w * 0.7)},${f(cy + w * 0.4)} l${f(w * 0.3)},${f(w * 0.38)}`, col, sw * 0.6);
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

// soft, flat nightcap: base centre (cx,cy), base width w, rotated `rot`°, vertical squash vs; tip flops right with a pompom
function nightcap(cx, cy, w, rot, vs = 0.62) {
  const h = w / 2;
  const cone = P(`M${-h},0 C${-h},${f(-w * 0.62)} ${f(w * 0.1)},${f(-w * 0.86)} ${f(w * 0.88)},${f(-w * 0.44)} C${f(w * 0.6)},${f(-w * 0.4)} ${h + 1},${f(-w * 0.3)} ${h},0 Z`);
  const band = R(-h - 2, -3.5, w + 4, 7, 3.5);
  return G(`translate(${cx} ${cy}) rotate(${rot})`,
    G(`scale(1 ${vs})`,
      sil(cone, C.cap, C.capO) +
      clipped(cone, P(`M${f(-w * 0.2)},${f(-w * 0.7)} C${f(w * 0.15)},${f(-w * 0.45)} ${h},${f(-w * 0.3)} ${h + 4},0 L${f(w * 1.2)},${-w} Z`, ` fill="${C.capS}"`))) +
    Ci(-w * 0.2, -w * 0.24 * vs, 2, ` fill="${C.capL}"`) + Ci(w * 0.16, -w * 0.4 * vs, 1.7, ` fill="${C.capL}"`) +
    sil(band, '#f4f1ff', C.pomO, 2.2) +
    sil(Ci(w * 0.9, -w * 0.42 * vs, 5.5), C.pom, C.pomO, 2.2) + Ci(w * 0.88, -w * 0.45 * vs, 2, ` fill="#fff"`));
}

// =====================================================================
// Hum (160×140): chubby round space bee facing right, no stinger, no wings (wing = separate sprite).
// Abdomen ellipse (72,83) 46×38 → outline bottom y 124 = anchor (80,124); top y 45 near the wing hinges (72,46)/(86,44).
// Head circle (114,72) r 27 (outline x 84–144, y 42–102). Hop leans the whole body 10° about the wing root (79,45).
// =====================================================================
const HB = { abd: E(72, 83, 46, 38), head: Ci(114, 72, 27) };
const LEAN = 'rotate(10 79 45)';
function humBody() {
  const both = HB.abd + HB.head;
  return sil(both, C.hy, C.hyO) +
    clipped(HB.abd,
      E(70, 118, 56, 15, ` fill="${C.hyS}"`) +
      // chocolate stripes, curved to follow the round body
      line('M45,40 Q33,83 45,126', C.hb, 12) + line('M69,40 Q58,83 69,126', C.hb, 12) +
      E(70, 120, 56, 13, ` fill="${C.hbO}" opacity=".28"`) +
      // stripe highlights (top)
      line('M40,52 Q38,58 37,64', C.hbL, 2.4) + line('M64,49 Q62,55 61,61', C.hbL, 2.4)) +
    // head over the body: shading + a soft neck crease
    clipped(HB.head, E(116, 101, 30, 10, ` fill="${C.hyS}"`)) +
    line('M90,62 Q86,78 92,95', C.hyS, 2.4) +
    // fuzz ticks + highlights
    line('M30,74 l-3,2 M28,86 l-4,1 M33,98 l-3,3', C.hyS, 2, ' opacity=".9"') +
    Er(82, 54, 8, 4, -18, ` fill="${C.hyL}"`) + Er(101, 52, 6, 3.4, -35, ` fill="${C.hyL}"`) + Ci(108, 48.5, 1.6, ` fill="#fff" opacity=".9"`);
}
// curly antenna: stem path + a little spiral curl ending in a ball
const antenna = d => tube(d, 3.2, C.hb, C.hbO, 1.3);
const ANT = {
  up: antenna('M104,48 C101,40 96,36 95,30 C94,25 99,24 100,28') + antenna('M120,46 C121,38 126,33 130,30 C134,28 136,33 132,34'),
  back: antenna('M104,48 C98,42 92,40 88,38 C84,36 84,31 88,32') + antenna('M120,46 C116,38 112,34 106,31 C102,29 103,25 107,27'),
  dizzy: antenna('M104,48 C99,42 94,42 90,44 C86,46 88,50 91,48') + antenna('M120,46 C124,40 132,40 136,44 C139,47 135,50 133,47'),
};
const leg = (d, ball) => tube(d, 3.6, C.hb, C.hbO, 1.3) + Ci(ball[0], ball[1], 3.2, ` fill="${C.hb}" stroke="${C.hbO}" stroke-width="1.4"`);
const LEGS = {
  dangle: leg('M58,114 Q55,121 56,129', [56, 130]) + leg('M75,117 Q75,124 74,132', [74, 133]) + leg('M93,112 Q95,119 94,126', [94, 127]),
  tucked: leg('M58,114 Q50,120 44,122', [43, 122]) + leg('M75,117 Q66,124 60,127', [59, 127]) + leg('M93,112 Q86,120 80,124', [79, 124]),
  hug: leg('M58,114 Q55,121 56,129', [56, 130]) + leg('M78,116 Q88,126 102,124', [103, 124]) + leg('M95,110 Q106,121 120,117', [121, 116]),
};
// face kit: eyes (110,71) and (127,70)
const HF = { a: [109, 71], b: [127, 70], o: C.hbO };
const humCheeks = (op = 0.85, s = 1) => blush(101, 84, 6 * s, 4 * s, op) + blush(135, 83, 5 * s, 4 * s, op);
const HUM_FACE = {
  idle: () => eyeOpen(109, 71, 5.6, 7.4, 0.6) + eyeOpen(127, 70, 5.4, 7.2, 0.6) + humCheeks() + smile(113, 125, 84, 6, HF.o, 2.8),
  hop: () => eyeOpen(110, 70, 5.8, 7.6, 1.4) + eyeOpen(128, 69, 5.6, 7.4, 1.4) + humCheeks() + mouthOpen(112, 127, 82, 9, HF.o),
  boop: () => eyeHappy(109, 72, 6, HF.o, 3.4) + eyeHappy(127, 71, 5.6, HF.o, 3.4) +
    // puffed munching cheeks
    Ci(103, 84, 8, ` fill="${C.hyL}"`) + Ci(134, 83, 7, ` fill="${C.hyL}"`) + humCheeks(1, 1.25) +
    wMouth(119, 86, 4.5, HF.o, 2.6) + Ci(127, 91, 1.6, ` fill="${C.fr}"`) + Ci(112, 92, 1.3, ` fill="${C.frS}"`),
  dizzy: () => swirl(109, 71, 6.4, C.eye, 2.2) + swirl(127, 70, 6, C.eye, 2.2) + humCheeks(0.7) +
    line('M110,86 Q113,82 116,86 Q119,90 122,86 Q125,82 128,86', HF.o, 2.6),
};
function hum(frame) {
  PFX = 'hu' + frame.slice(0, 2); UID = 0;
  const legs = { idle: 'dangle', hop: 'tucked', boop: 'hug', dizzy: 'dangle' }[frame];
  const ant = { idle: 'up', hop: 'back', boop: 'up', dizzy: 'dizzy' }[frame];
  const g = LEGS[legs] + ANT[ant] + humBody() + HUM_FACE[frame]();
  return svg(160, 140, frame === 'hop' ? G(LEAN, g) : g);
}
// one wing (80×60), hinge (12,50) bottom-left, tip up-right
const WING = 'M12,50 C6,38 12,20 30,11 C48,3 70,3 75,13 C80,24 66,36 46,45 C34,51 21,55 12,50 Z';
function wing() {
  PFX = 'wg'; UID = 0;
  return svg(80, 60,
    P(WING, ` fill="${C.wg}" fill-opacity=".75" stroke="${C.wgO}" stroke-width="3" stroke-linejoin="round"`) +
    clipped(P(WING), E(50, 44, 34, 9, ` fill="${C.wgO}" opacity=".22"`)) +
    line('M15,47 C28,36 44,22 66,12', '#ffffff', 2.4, ' opacity=".95"') +
    line('M22,49 C36,45 50,38 64,27', '#ffffff', 1.5, ' opacity=".8"') +
    Er(42, 14, 10, 3.6, -16, ` fill="#ffffff" opacity=".75"`) +
    Ci(12, 50, 4.5, ` fill="${C.wgR}" stroke="${C.wgO}" stroke-width="2"`));
}

// =====================================================================
// Critters (140×150). Body bottom y 150, head top ≈ y 10, cupcake centre (70,94), paws at (42,100), (98,100)
// =====================================================================
const TORSO = P('M26,150 C24,112 40,80 70,78 C100,80 116,112 114,150 Z');

// face kit: eye x's, eye y, eye size, mouth y, outline colour, cheek y
function critterFace(frame, k) {
  const { ex, ey, rx, ry, my, out, cy } = k;
  const [a, b] = ex;
  const cheeks = op => blush(a - 9, cy, 7, 4.2, op) + blush(b + 9, cy, 7, 4.2, op);
  const restMouth = k.mouth ? k.mouth('up') : wMouth(70, my, 6, out, 2.8);
  if (frame === 'up') return eyeOpen(a, ey, rx, ry, 0.4) + eyeOpen(b, ey, rx, ry, 0.4) + cheeks(0.8) + restMouth;
  if (frame === 'happy') return eyeHappy(a, ey + 1, rx * 1.05, out, 3.6) + eyeHappy(b, ey + 1, rx * 1.05, out, 3.6) + cheeks(1) +
    blush(a - 9, cy, 9.5, 5.6, 0.5) + blush(b + 9, cy, 9.5, 5.6, 0.5) + (k.mouth ? k.mouth('happy') : mouthOpen(70 - 9, 70 + 9, my - 1, 11, out));
  if (frame === 'wow') // just woken: big round sparkly eyes, little "o" mouth, raised brows — "huh?", never scary
    return eyeOpen(a, ey - 1, rx * 1.15, ry * 1.12, 0) + eyeOpen(b, ey - 1, rx * 1.15, ry * 1.12, 0) +
      Ci(a + rx * 0.5, ey - ry * 0.7, 1.5, ' fill="#fff"') + Ci(b + rx * 0.5, ey - ry * 0.7, 1.5, ' fill="#fff"') +
      (k.brows === false ? '' :
        line(`M${a - 7},${f(ey - ry * 1.12 - 6)} Q${a},${f(ey - ry * 1.12 - 10)} ${a + 7},${f(ey - ry * 1.12 - 7)}`, out, 2.6) +
        line(`M${b - 7},${f(ey - ry * 1.12 - 7)} Q${b},${f(ey - ry * 1.12 - 10)} ${b + 7},${f(ey - ry * 1.12 - 6)}`, out, 2.6)) +
      cheeks(0.6) + (k.mouth ? k.mouth('wow') : mouthO(70, my + 3, 4, 4.8, out));
  return eyeSleep(a, ey + 1, rx * 1.1, out) + eyeSleep(b, ey + 1, rx * 1.1, out) + cheeks(0.9) + (k.mouth ? k.mouth('sleepy') : smile(65, 75, my + 1, 4, out, 2.6));
}

// arms: awake → from the shoulder round to the paw at (42,100); happy → cheering up; wow → paws up by the cheeks
const ARM = { up: 'M36,86 C30,92 32,98 40,100', happy: 'M36,86 C28,82 22,74 20,64', wow: 'M36,88 C28,88 22,84 20,76' };
const PAWPOS = { up: [42, 100, 0], happy: [19, 60, -25], wow: [19, 72, -40] };
function critterArms(frame, K) {
  const [x, y, rot] = PAWPOS[frame];
  return mirror(tube(ARM[frame], K.armW, K.armCol, K.armO) + K.paw(x, y, rot));
}
// sleepy: paws folded together under the chin
function critterArmsSleepy(K) {
  return tube('M34,92 C40,98 52,96 60,88', K.armW, K.armCol, K.armO) + tube('M106,92 C100,98 88,96 80,88', K.armW, K.armCol, K.armO) +
    K.paw(61, 87, -70, 0.85) + G('translate(140 0) scale(-1 1)', noDefs(K.paw(61, 87, -70, 0.85)));
}
// generic soft paw: body-coloured oval with a pale pad and a highlight
function softPaw(fill, shade, out, light, pad) {
  return (x, y, rot = 0, s = 1) => {
    const paw = Er(x, y, 11 * s, 12 * s, rot + 8);
    return sil(paw, fill, out) + clipped(paw, E(x - 5 * s, y + 8 * s, 10 * s, 8 * s, ` fill="${shade}"`)) +
      Er(x + 3.5 * s, y + 1.5 * s, 4.6 * s, 5.6 * s, rot, ` fill="${pad}"`) +
      Er(x - 4 * s, y - 6 * s, 3 * s, 1.8 * s, -30, ` fill="${light}"`);
  };
}

// ---------- moon mouse ----------
const MS = { head: E(70, 47, 37, 33) };
function mouseBody() {
  const ears = Ci(30, 26, 19) + Ci(110, 26, 19);
  const muzzle = E(70, 61, 15, 10);
  return sil(ears, C.ms, C.msO) + clipped(ears, E(24, 40, 14, 8, ` fill="${C.msS}"`) + E(116, 40, 14, 8, ` fill="${C.msS}"`)) +
    Ci(31, 27, 11, ` fill="${C.msEar}"`) + Ci(109, 27, 11, ` fill="${C.msEar}"`) +
    // tiny star mark on the left ear
    P(starPath(22, 15, 4.6, 2), ` fill="#fff3a0" stroke="#c9a23a" stroke-width="1" stroke-linejoin="round"`) +
    // curly tail on the right
    tube('M110,140 C126,141 133,128 126,120 C121,115 114,120 119,125', 4, C.msEar, C.msO, 2.4) +
    sil(TORSO, C.ms, C.msO) +
    clipped(TORSO, E(104, 132, 18, 44, ` fill="${C.msS}"`) + E(70, 124, 24, 26, ` fill="${C.msCr}"`)) +
    sil(MS.head, C.ms, C.msO) +
    clipped(MS.head, E(70, 83, 44, 14, ` fill="${C.msS}"`) + Er(50, 24, 11, 5, -20, ` fill="${C.msL}"`)) +
    sil(muzzle, C.msCr, C.msO, 2) + clipped(muzzle, E(70, 70, 17, 4, ` fill="${C.msCrS}"`)) +
    // whiskers
    line('M54,60 L40,57 M54,64 L41,67 M86,60 L100,57 M86,64 L99,67', C.msO, 1.6, ' opacity=".55"') +
    sil(E(70, 55, 5, 3.8), C.msNose, C.msNoseO, 1.4) + E(68.5, 54, 1.6, 1, ` fill="#fff" opacity=".8"`);
}
const mousePaw = softPaw(C.ms, C.msS, C.msO, C.msL, C.msEar);

// ---------- Blip the alien ----------
const AL = { head: Ci(70, 50, 33) };
// eye stalks: awake = up with eyeballs at (48,16)/(92,16); sleepy = drooped to the sides (31,31)/(109,31)
const AEYE = { awake: [[31, 14], [109, 14]], sleepy: [[27, 40], [113, 40]] };
function alienStalks(sleepy) {
  const st = sleepy ? 'M55,28 C45,24 35,27 29,36' : 'M56,28 C49,22 42,19 34,16';
  const ant = sleepy ? 'M70,21 C74,13 82,12 86,16' : 'M70,21 C70,17 70,13 70,10';
  const ball = sleepy ? [88, 18] : [70, 8];
  const balls = AEYE[sleepy ? 'sleepy' : 'awake'];
  return mirror(tube(st, 5, C.al, C.alO, 2.4)) + tube(ant, 3, C.al, C.alO, 2) +
    sil(Ci(ball[0], ball[1], 4.2), C.alBall, C.alBallO, 2) + Ci(ball[0] - 1.2, ball[1] - 1.4, 1.3, ` fill="#fff"`) +
    balls.map(([x, y]) => sleepy
      // closed lid: the eyeball covered by a mint lid
      ? sil(Ci(x, y, 9), C.al, C.alO, 2.4) + clipped(Ci(x, y, 9), E(x, y + 7, 11, 5, ` fill="${C.alS}"`)) + Er(x - 3, y - 5, 3, 1.6, -30, ` fill="${C.alL}"`)
      : sil(Ci(x, y, 9.2), C.alEye, C.alO, 2.4) + clipped(Ci(x, y, 9.2), E(x, y + 8, 11, 4.5, ` fill="#dbeee2"`))).join('');
}
function alienBody(sleepy) {
  return alienStalks(sleepy) +
    sil(TORSO, C.al, C.alO) +
    clipped(TORSO, E(104, 132, 18, 44, ` fill="${C.alS}"`) + E(70, 124, 24, 26, ` fill="${C.alCr}"`) +
      Ci(44, 108, 3.4, ` fill="${C.alS}"`) + Ci(96, 112, 2.6, ` fill="${C.alS}"`)) +
    sil(AL.head, C.al, C.alO) +
    clipped(AL.head, E(70, 86, 44, 15, ` fill="${C.alS}"`) + Er(52, 30, 10, 5, -30, ` fill="${C.alL}"`)) +
    // little moon-spots
    Ci(92, 36, 3.6, ` fill="${C.alS}"`) + Ci(99, 46, 2.2, ` fill="${C.alS}"`) + Ci(41, 52, 2.4, ` fill="${C.alS}"`);
}
function alienFace(frame) {
  const o = C.alO, [[a, ay], [b, by]] = AEYE.awake;
  const cheeks = op => blush(48, 62, 7, 4.2, op) + blush(92, 62, 7, 4.2, op);
  if (frame === 'up') return eyeOpen(a + 1.5, ay + 0.5, 4.6, 5.8, 0.4) + eyeOpen(b - 1.5, by + 0.5, 4.6, 5.8, 0.4) + cheeks(0.8) + smile(61, 79, 58, 8, o, 3);
  if (frame === 'happy') return eyeHappy(a, ay + 1, 5, o, 3.2) + eyeHappy(b, by + 1, 5, o, 3.2) + cheeks(1) +
    blush(48, 62, 9.5, 5.6, 0.5) + blush(92, 62, 9.5, 5.6, 0.5) + mouthOpen(61, 79, 57, 11, o);
  if (frame === 'wow') return eyeOpen(a, ay, 5.8, 6.8, 0) + eyeOpen(b, by, 5.8, 6.8, 0) +
    Ci(a + 2.6, ay - 4.4, 1.3, ' fill="#fff"') + Ci(b + 2.6, by - 4.4, 1.3, ' fill="#fff"') + cheeks(0.6) + mouthO(70, 62, 4, 4.8, o);
  const [[c, cy], [d, dy]] = AEYE.sleepy;
  return eyeSleep(c, cy - 1, 6, o, 3) + eyeSleep(d, dy - 1, 6, o, 3) +
    cheeks(0.9) + smile(65, 75, 60, 4, o, 2.6);
}
const alienPaw = softPaw(C.al, C.alS, C.alO, C.alL, C.alCr);

// ---------- space chick ----------
const CK = { head: Ci(70, 50, 32) };
// eggshell helmet: dome with a zig-zag cracked rim sitting on the head like a hat
const SHELL = P('M33,40 C30,2 110,2 107,40 L100,34 L93,42 L86,34 L78,42 L70,34 L62,42 L54,34 L47,42 L40,34 Z');
function chickBody() {
  return sil(TORSO, C.ck, C.ckO) +
    clipped(TORSO, E(104, 132, 18, 44, ` fill="${C.ckS}"`) + E(70, 124, 24, 26, ` fill="${C.ckCr}"`)) +
    // two little tail feathers on the right
    sil(P('M108,128 C118,122 126,124 128,118 C130,128 122,136 110,136 Z'), C.ck, C.ckO, 2.4) +
    sil(CK.head, C.ck, C.ckO) +
    clipped(CK.head, E(70, 86, 44, 15, ` fill="${C.ckS}"`)) +
    // a tiny feather tuft poking out from under the shell
    tube('M38,44 C33,46 31,50 32,54', 3, C.ck, C.ckO, 1.8) +
    sil(SHELL, C.sh, C.shO) +
    clipped(SHELL, E(100, 30, 18, 30, ` fill="${C.shS}"`) + Er(52, 16, 10, 4.5, -25, ` fill="${C.shL}"`) +
      Ci(62, 10, 2, ` fill="#ffd9a0"`) + Ci(86, 15, 2.6, ` fill="#ffd9a0"`) + Ci(76, 24, 1.6, ` fill="#ffd9a0"`)) +
    line('M84,12 L88,19 L84,24', C.shO, 1.6, ' opacity=".7"');
}
function chickBeak(frame) {
  const o = C.bkO;
  if (frame === 'happy' || frame === 'wow') {
    const open = frame === 'happy' ? 9 : 6;
    return sil(P(`M61,61 Q70,55 79,61 Q70,64 61,61 Z`), C.bk, o, 2) +
      sil(P(`M63,63 Q70,${63 + open} 77,63 Q70,65 63,63 Z`), C.bkS, o, 2) + E(70, 64.5, 3, open * 0.25, ` fill="${C.mouth}"`);
  }
  return sil(P('M61,60 Q70,54 79,60 Q74,67 70,68 Q66,67 61,60 Z'), C.bk, o, 2) +
    line(frame === 'sleepy' ? 'M63,62 Q70,65 77,62' : 'M63,61.5 Q70,64 77,61.5', o, 1.6) + Er(66, 58, 2.4, 1.2, -15, ` fill="#ffd2a6"`);
}
// wing-tip "paw"
function chickPaw(x, y, rot = 0, s = 1) {
  const p = Er(x, y, 10.5 * s, 12.5 * s, rot + 10);
  return sil(p, C.ck, C.ckO) + clipped(p, E(x - 5 * s, y + 8 * s, 10 * s, 7 * s, ` fill="${C.ckS}"`)) +
    line(`M${f(x - 4 * s)},${f(y + 2 * s)} q${f(4 * s)},${f(4 * s)} ${f(8 * s)},${f(2 * s)} M${f(x - 3 * s)},${f(y - 3 * s)} q${f(4 * s)},${f(3 * s)} ${f(7 * s)},${f(1 * s)}`, C.ckS, 1.6 * s) +
    Er(x - 4 * s, y - 6 * s, 3 * s, 1.8 * s, -30, ` fill="${C.ckL}"`);
}

const KINDS = {
  mouse: {
    body: () => mouseBody(), paw: mousePaw, armCol: C.ms, armO: C.msO, armW: 12,
    face: f => critterFace(f, { ex: [54, 86], ey: 42, rx: 6.2, ry: 7.6, my: 67, out: C.msO, cy: 56 }),
    cap: () => nightcap(64, 25, 36, -10, 0.76),
  },
  alien: {
    body: s => alienBody(s), paw: alienPaw, armCol: C.al, armO: C.alO, armW: 11,
    face: alienFace,
    cap: () => nightcap(66, 26, 34, -8, 0.8),
  },
  chick: {
    body: () => chickBody(), paw: chickPaw, armCol: C.ck, armO: C.ckO, armW: 11,
    face: f => critterFace(f, { ex: [55, 85], ey: 51, rx: 6.2, ry: 7.4, my: 62, out: C.ckO, cy: 62, brows: false, mouth: chickBeak }),
    cap: () => nightcap(62, 23, 32, -14, 0.6),
  },
};
function critter(kind, frame) {
  const K = KINDS[kind]; PFX = kind.slice(0, 2) + frame.slice(0, 2); UID = 0;
  if (frame === 'paws') return svg(140, 150, mirror(K.paw(42, 100, 0)));
  const s = frame === 'sleepy';
  const arms = s ? critterArmsSleepy(K) : critterArms(frame, K);
  return svg(140, 150, K.body(s) + K.face(frame) + arms + (s ? K.cap() : ''));
}

// =====================================================================
// Cupcakes (64×64): wrapper y 36–59, frosting y ~12–43, topper above
// =====================================================================
const WRAP = P('M12,37 L52,37 L46,58 Q32,61 18,58 Z');
const FROST = E(32, 36, 23, 8) + E(32, 27, 18, 7.5) + E(32, 19, 11, 6.5) + P('M26,16 Q32,6 38,16 Z');
function cupcakeBase(fr, frS, frO, frL, sprinkles) {
  return sil(WRAP, C.wr, C.wrO) +
    clipped(WRAP, [17, 25, 33, 41, 49].map(x => line(`M${x},36 L${f(32 + (x - 32) * 0.72)},60`, C.wrL, 3)).join('') +
      E(32, 61, 22, 5, ` fill="${C.wrS}"`)) +
    sil(FROST, fr, frO) +
    clipped(E(32, 36, 23, 8) + E(32, 27, 18, 7.5) + E(32, 19, 11, 6.5),
      E(38, 42, 22, 4, ` fill="${frS}"`) + E(38, 33, 17, 3.6, ` fill="${frS}"`) + E(36, 24.5, 10, 3, ` fill="${frS}"`)) +
    line('M14,36 Q32,42 50,36 M18,27 Q32,32 46,27', frO, 1.4, ' opacity=".55"') +
    Er(19, 31, 4.5, 2.2, -20, ` fill="${frL}"`) + Er(24, 22, 3.4, 1.7, -20, ` fill="${frL}"`) + (sprinkles || '');
}
const sprinkle = (x, y, rot, col) => R(x - 2.4, y - 0.9, 4.8, 1.8, 0.9, ` fill="${col}" transform="rotate(${rot} ${x} ${y})"`);
function cupcake() {
  PFX = 'cc'; UID = 0;
  const spr = sprinkle(20, 37, 30, '#ffffff') + sprinkle(41, 34, -40, '#ffe066') + sprinkle(30, 29, 70, '#7fe0d8') +
    sprinkle(44, 26, 20, '#ffffff') + sprinkle(23, 26, -60, '#9b8cff') + sprinkle(35, 40, 10, '#9b8cff');
  return svg(64, 64, cupcakeBase(C.fr, C.frS, C.frO, C.frL, spr) +
    line('M34,8 Q36,3 41,2', C.stem, 2.2) +
    sil(Ci(33, 11, 5.6), C.ch, C.chO, 2.2) + Ci(31, 9, 1.8, ` fill="#fff" opacity=".9"`));
}
function cupcakeGold() {
  PFX = 'cg'; UID = 0;
  const spr = sprinkle(20, 37, 30, '#ffffff') + sprinkle(43, 35, -40, '#ffffff') + sprinkle(28, 29, 70, '#ffffff');
  return svg(64, 64, cupcakeBase(C.gd, C.gdS, C.gdO, C.gdL, spr) +
    P(starPath(32, 11, 9.5, 4.2), ` fill="#ffffff" stroke="${C.gdO}" stroke-width="2.2" stroke-linejoin="round"`) +
    P(starPath(32, 11.6, 4.6, 2), ` fill="${C.gdL}"`) +
    sparkle(9, 14, 6, '#fff', C.gdO, 1.4) + sparkle(56, 20, 5, '#fff', C.gdO, 1.4) + sparkle(6, 44, 4.5, '#fff', C.gdO, 1.3));
}

// =====================================================================
// HUD: hearts (48×48), honey pot (64×64); Hum's hive pod (200×70); icon (256×256)
// =====================================================================
const HEART = 'M24,42 C14,35 5,28 5,18 C5,11 10,6 16,6 C20,6 22.6,8.4 24,11.4 C25.4,8.4 28,6 32,6 C38,6 43,11 43,18 C43,28 34,35 24,42 Z';
function heart() {
  PFX = 'ht'; UID = 0;
  return svg(48, 48, sil(P(HEART), C.ht, C.htO) +
    clipped(P(HEART), E(32, 37, 22, 13, ` fill="${C.htS}"`)) +
    Er(14.5, 16, 4.6, 3, -40, ` fill="${C.htL}"`) + Ci(20, 12.6, 1.5, ` fill="#fff" opacity=".9"`));
}
function heartEmpty() {
  PFX = 'he'; UID = 0;
  return svg(48, 48, P(HEART, ` fill="#ffffff" fill-opacity=".3" stroke="${C.htE}" stroke-width="3" stroke-linejoin="round"`));
}
function honeyPot() {
  PFX = 'hp'; UID = 0;
  const body = P('M14,26 C4,34 6,56 20,59 Q32,62 44,59 C58,56 60,34 50,26 Z');
  const neck = R(17, 20, 30, 9, 4);
  const drip = (x, len, r) => P(`M${x - r},22 L${x - r},${22 + len} A${r},${r} 0 0 0 ${x + r},${22 + len} L${x + r},22 Z`);
  const lid = P('M13,22 C13,12 51,12 51,22 Q51,26 46,26 L18,26 Q13,26 13,22 Z') + drip(21, 4, 3.2) + drip(31, 9, 3.6) + drip(43, 5, 3);
  return svg(64, 64,
    sil(body, C.pot, C.potO) + clipped(body, E(38, 60, 30, 10, ` fill="${C.potS}"`) + Er(16, 38, 4, 8, 15, ` fill="${C.potL}"`)) +
    sil(neck, C.potS, C.potO) +
    // honey lid dripping over the rim
    sil(lid, C.honey, C.potO, 2.4) + Er(24, 17, 6, 2, -6, ` fill="${C.honeyL}"`) +
    sil(Ci(32, 10, 3.6), C.honey, C.potO, 2) + Ci(31, 9, 1.2, ` fill="#fff"`) +
    // star label
    sil(Ci(32, 44, 9.5), C.label, C.labelO, 1.8) + P(starPath(32, 44.6, 6.8, 2.9), ` fill="${C.fr}" stroke="${C.frO}" stroke-width="1" stroke-linejoin="round"`));
}
function hivePod() {
  PFX = 'hv'; UID = 0;
  const defs = `<radialGradient id="hvglow"><stop offset="0" stop-color="#9ff6ff" stop-opacity=".75"/><stop offset=".6" stop-color="#9ff6ff" stop-opacity=".25"/><stop offset="1" stop-color="#9ff6ff" stop-opacity="0"/></radialGradient>`;
  const top = E(100, 31, 88, 11);
  const side = P('M12,31 L12,39 C24,54 176,54 188,39 L188,31 Z');
  const under = P('M40,47 C60,60 140,60 160,47 Z');
  // honeycomb on the top surface
  let comb = '';
  const hx = (cx, cy, r) => { let d = ''; for (let i = 0; i < 6; i++) { const a = Math.PI / 3 * i; d += (i ? ' L' : 'M') + f(cx + Math.cos(a) * r) + ',' + f(cy + Math.sin(a) * r * 0.42); } return d + ' Z'; };
  for (let row = -2; row <= 2; row++) for (let col = -8; col <= 8; col++) {
    const r = 8.5, cx = 100 + col * r * 1.5, cy = 31 + row * r * 0.42 * Math.sqrt(3) + (col & 1 ? r * 0.42 * Math.sqrt(3) / 2 : 0);
    comb += P(hx(cx, cy, r - 0.9), ` fill="${(row + col) % 3 === 0 ? C.combL : C.comb}" stroke="${C.combS}" stroke-width="1.4"`);
  }
  return svg(200, 70,
    E(100, 60, 72, 9, ' fill="url(#hvglow)"') +
    sil(under, C.podS, C.podO, 2.4) +
    sil(side + top, C.pod, C.podO) + clipped(side, E(150, 50, 60, 12, ` fill="${C.podS}"`)) +
    clipped(top, `<rect width="200" height="70" fill="${C.comb}"/>` + comb + E(70, 24, 50, 4, ` fill="#fff" opacity=".25"`)) +
    E(100, 31, 88, 11, ` fill="none" stroke="${C.podL}" stroke-width="2"`) +
    line('M18,40 C40,49 160,49 182,40', C.podL, 1.6, ' opacity=".7"') +
    // two blinking lights
    [[52, 45], [148, 45]].map(([x, y]) => sil(Ci(x, y, 3.6), C.lamp, C.lampO, 1.5) + Ci(x - 1, y - 1, 1.2, ' fill="#fff"')).join(''), defs);
}
const inner = s => s.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
function icon() {
  const defs = `<linearGradient id="icbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a3a8c"/><stop offset="1" stop-color="#161f55"/></linearGradient>` +
    `<clipPath id="icc"><rect width="256" height="256" rx="56"/></clipPath>`;
  const wingI = inner(wing());
  const bee = inner(hum('idle'));
  const cake = inner(cupcake());
  PFX = 'ic'; UID = 0;
  const stars = P(starPath(42, 46, 13, 5.5), ' fill="#fff3a0" stroke="#c9a23a" stroke-width="2" stroke-linejoin="round"') +
    P(starPath(218, 40, 9, 4), ' fill="#ffffff" opacity=".9"') + Ci(206, 92, 2.4, ' fill="#fff" opacity=".7"') + Ci(30, 120, 2, ' fill="#fff" opacity=".6"');
  const bg = `<rect width="256" height="256" rx="56" fill="url(#icbg)"/><g clip-path="url(#icc)">` +
    E(128, 330, 200, 110, ' fill="#6d5bc4" opacity=".55"') + Ci(190, 210, 60, ' fill="#3b4aa6" opacity=".5"') + stars + `</g>`;
  // Hum (idle) whole, with both wings, body centre → (112,124); cupcake bottom-right
  const k = 1.28;
  const w = (x, y, a, dark) => G(`translate(${x} ${y}) rotate(${a}) translate(-12 -50)`, dark ? `<g opacity=".8">${wingI}</g>` : noDefs(wingI));
  const h = G(`translate(${106 - 80 * k} ${160 - 80 * k}) scale(${k})`, w(72, 46, -62, true) + bee + w(86, 44, -38, false));
  const c = G('translate(156 148) scale(1.4)', cake);
  return svg(256, 256, bg + h + c + `<rect x="4" y="4" width="248" height="248" rx="52" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="3"/>`, defs);
}

// ---------- write ----------
fs.mkdirSync(OUT, { recursive: true });
const files = {};
for (const fr of ['idle', 'hop', 'boop', 'dizzy']) files['pip_' + fr] = hum(fr);
files.pip_wing = wing();
for (const k of Object.keys(KINDS)) for (const fr of ['up', 'happy', 'wow', 'sleepy', 'paws']) files[k + '_' + fr] = critter(k, fr);
files.firefly = cupcake(); files.firefly_gold = cupcakeGold();
files.leaf = heart(); files.leaf_empty = heartEmpty(); files.jar = honeyPot(); files.lilypad = hivePod(); files.icon = icon();
for (const [n, s] of Object.entries(files)) {
  if (/<text|<image|<script|href=|font|@import/i.test(s)) throw new Error(n + ': forbidden element');
  for (const m of s.matchAll(/stdDeviation="([\d.]+)"/g)) if (+m[1] > 4) throw new Error(n + ': blur > 4');
  if (/#000\b|#000000|"black"/i.test(s)) throw new Error(n + ': pure black');
  const ids = [...s.matchAll(/id="([^"]+)"/g)].map(m => m[1]);
  if (new Set(ids).size !== ids.length) throw new Error(n + ': duplicate ids ' + ids);
  fs.writeFileSync(path.join(OUT, n + '.svg'), s);
}
console.log('wrote ' + Object.keys(files).length + ' SVGs to ' + OUT);
