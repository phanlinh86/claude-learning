#!/usr/bin/env node
// Character & item art generator for Pim's Leaf Factory (DESIGN.md §4.1).
// 100% original hand-written SVG, built from shared parts so every frame of a
// character has identical body geometry (only face / hat lamp / arms change).
// Usage: node tools/art-characters/gen.js   (writes into game/assets/default/)
'use strict';
const fs = require('fs');
const path = require('path');

const OUT = path.resolve(__dirname, '../../game/assets/default');

// ---------------------------------------------------------------- palette
const P = {
  // Pim (penguin)
  navy: '#2e4a7a', navyShade: '#203761', navyLine: '#142445', navyHi: '#6f93cc', navyInner: '#5a7fbd',
  white: '#ffffff', whiteShade: '#dbe6f4',
  beak: '#ff9a2e', beakShade: '#e3711a', beakLine: '#8a3d0c',
  mouth: '#7a2433', tongue: '#ff7f95',
  eye: '#17203a', cheek: '#ff8fa3',
  hat: '#ffd23f', hatShade: '#e9a91e', hatLine: '#7a5410', hatHi: '#fff4bf',
  lampRim: '#9aa9ba', lampRimLine: '#3e4a5c', lampOff: '#f3e6b0', lampOn: '#fffbe2', lampGlow: '#fff2a0',
  // Bolt (press robot)
  cream: '#f6eedb', creamShade: '#ddd0b2', creamLine: '#4c5a5c', creamHi: '#ffffff',
  teal: '#86b4b4', tealShade: '#5f8f92', tealLine: '#2c4e55',
  screen: '#8fd6f6', screenShade: '#6bbbe2', screenLine: '#2a5f7a', led: '#1c3a5e', blush: '#ff9cb4',
  steel: '#b4c1cf', steelShade: '#8595a8', steelLine: '#3c4859', steelHi: '#e6edf5',
  // leaves
  leaf: '#5fd08a', leafShade: '#36a865', leafLine: '#165a37', leafHi: '#d6ffe4',
  copper: '#c8743a', copperLine: '#7c3f14',
  gold: '#ffcb2e', goldShade: '#e69a10', goldLine: '#7a4806', goldHi: '#fff6c4', amber: '#d97a12',
  // pad
  coral: '#ff6b5e', coralLight: '#ffa08f', coralPale: '#ffc7b8', coralSide: '#d9404a', coralLine: '#7a1c26',
  // HUD
  bat: '#6cc8f0', batShade: '#45a3d2', batLine: '#1f4f72', spark: '#ffd23f', sparkLine: '#8a5a06',
  skin: '#ffe0c4', skinShade: '#f2bf98', skinLine: '#8a5434',
};

// ---------------------------------------------------------------- helpers
const f = (n) => +n.toFixed(2);
const svg = (w, h, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n${body}\n</svg>\n`;
const ell = (cx, cy, rx, ry) =>
  `M${f(cx - rx)} ${f(cy)}A${rx} ${ry} 0 1 0 ${f(cx + rx)} ${f(cy)}A${rx} ${ry} 0 1 0 ${f(cx - rx)} ${f(cy)}Z`;
const circ = (cx, cy, r) => ell(cx, cy, r, r);
const rect = (x, y, w, h) => `M${x} ${y}L${x + w} ${y}L${x + w} ${y + h}L${x} ${y + h}Z`;
function rrect(x, y, w, h, r) {
  return `M${x + r} ${y}L${x + w - r} ${y}Q${x + w} ${y} ${x + w} ${y + r}L${x + w} ${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}` +
    `L${x + r} ${y + h}Q${x} ${y + h} ${x} ${y + h - r}L${x} ${y + r}Q${x} ${y} ${x + r} ${y}Z`;
}
let _id = 0;
let _pfx = 'c';
// filled shape: clip, base fill, inner art, cel shade (evenodd crescent), highlight, outline
function shape(d, fill, lineC, opt = {}) {
  const sw = opt.sw ?? 3;
  let s = '';
  if (opt.shade || opt.hi || opt.inner) {
    const id = `${_pfx}${++_id}`;
    s += `<clipPath id="${id}"><path d="${d}"/></clipPath>`;
    s += `<path d="${d}" fill="${fill}"/>`;
    s += `<g clip-path="url(#${id})">`;
    if (opt.inner) s += opt.inner;
    if (opt.shade) s += `<path d="${opt.shade}" fill="${opt.shadeFill}" fill-rule="evenodd" opacity="${opt.shadeOp ?? 1}"/>`;
    if (opt.hi) s += `<path d="${opt.hi}" fill="${opt.hiFill || '#fff'}" opacity="${opt.hiOp ?? 0.6}"/>`;
    s += `</g>`;
    s += `<path d="${d}" fill="none" stroke="${lineC}" stroke-width="${sw}" stroke-linejoin="round"/>`;
  } else {
    s += `<path d="${d}" fill="${fill}" stroke="${lineC}" stroke-width="${sw}" stroke-linejoin="round"/>`;
  }
  return s;
}
// crescent shade: everything in the big box except an ellipse shifted up-left
const crescent = (cx, cy, rx, ry, dx, dy) => `${rect(-300, -300, 900, 900)} ${ell(cx + dx, cy + dy, rx, ry)}`;
function limb(d, w, fill, lineC, sw = 3) {
  return `<path d="${d}" fill="none" stroke="${lineC}" stroke-width="${w + sw * 2}" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="${d}" fill="none" stroke="${fill}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
}
const line = (d, c, w, extra = '') =>
  `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const fillp = (d, c, extra = '') => `<path d="${d}" fill="${c}"${extra}/>`;
function sparkle(cx, cy, r, fill = '#fff', stroke = null, sw = 1.5) {
  const k = r * 0.22;
  const d = `M${cx} ${cy - r}Q${cx + k} ${cy - k} ${cx + r} ${cy}Q${cx + k} ${cy + k} ${cx} ${cy + r}Q${cx - k} ${cy + k} ${cx - r} ${cy}Q${cx - k} ${cy - k} ${cx} ${cy - r}Z`;
  return `<path d="${d}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"` : ''}/>`;
}
function star(cx, cy, R, r, n = 5, rot = -90) {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const a = ((rot + (i * 180) / n) * Math.PI) / 180, rr = i % 2 ? r : R;
    d += `${i ? 'L' : 'M'}${f(cx + rr * Math.cos(a))} ${f(cy + rr * Math.sin(a))}`;
  }
  return d + 'Z';
}
// local frame (u along a, v across) → path points
function frame(x, y, a) {
  const r = (a * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  return (u, v) => `${f(x + u * c - v * s)} ${f(y + u * s + v * c)}`;
}

// ================================================================= PIM (penguin)
// viewBox 0 0 120 120. Body centre (60,66); feet line y 114; flipper shoulder (44,58); faces LEFT.
const PIM = { cx: 60, cy: 66, rx: 38, ry: 46, shoulder: [44, 58], feet: 114 };
const EYE_F = [38, 39]; // far eye (nearer the beak)
const EYE_N = [60, 38]; // near eye

function pimFoot(cx, rx) {
  // rounded orange foot, toes towards the left; bottom edge at y 114
  const d = `M${cx + rx} ${111}Q${cx + rx} ${105.5} ${cx + 2} ${105.5}L${cx - rx + 4} ${105.5}` +
    `Q${cx - rx - 2} ${106} ${cx - rx} ${110}Q${cx - rx} ${114} ${cx - rx + 5} ${114}L${cx + rx - 3} ${114}Q${cx + rx} ${114} ${cx + rx} ${111}Z`;
  return shape(d, P.beak, P.beakLine, { sw: 2.6, shade: `${rect(-10, 111.5, 200, 20)}`, shadeFill: P.beakShade, shadeOp: 0.9 }) +
    line(`M${cx - rx + 6} ${110}L${cx - rx + 9} ${112.5}M${cx - rx + 12} ${110}L${cx - rx + 15} ${112.5}`, P.beakLine, 1.4, ' opacity="0.6"');
}

function pimBody() {
  const d = ell(PIM.cx, PIM.cy, PIM.rx, PIM.ry);
  // white front: face mask (two lobes round the eyes) + belly, clipped to the body
  const front =
    fillp(`${circ(EYE_F[0] - 1, EYE_F[1] + 1, 13)} ${circ(EYE_N[0] + 1, EYE_N[1] + 1, 14.5)}`, P.white) +
    fillp(ell(49, 83, 28, 30), P.white) +
    fillp(`M28 46Q46 60 70 46L74 70L26 70Z`, P.white);
  // soft blue-grey shade on the belly's lower right
  const id = `${_pfx}${++_id}`;
  const bellyShade = `<clipPath id="${id}"><path d="${ell(49, 83, 28, 30)}"/></clipPath><g clip-path="url(#${id})">` +
    `<path d="${rect(-50, -50, 300, 300)} ${ell(44, 77, 28, 30)}" fill="${P.whiteShade}" fill-rule="evenodd"/></g>`;
  return pimFoot(74, 12) +
    shape(d, P.navy, P.navyLine, {
      sw: 3.2, inner: front + bellyShade,
      shade: crescent(PIM.cx, PIM.cy, PIM.rx, PIM.ry, -9, -7), shadeFill: '#0d1a33', shadeOp: 0.28,
      hi: `${ell(78, 36, 5, 10)}`, hiFill: P.navyHi, hiOp: 0.85,
    }) +
    // rim light along the back so Pim stays readable on the dark night wall
    line(`M84 34A34.5 42.5 0 0 1 88 92`, P.navyHi, 2.2, ' opacity="0.75"') +
    pimFoot(46, 14);
}

function eyeOpen(cx, cy, rx, ry) {
  return fillp(ell(cx, cy, rx, ry), P.eye) +
    fillp(circ(cx - rx * 0.32, cy - ry * 0.38, rx * 0.42), '#fff') +
    fillp(circ(cx + rx * 0.35, cy + ry * 0.38, rx * 0.2), '#fff', ' opacity="0.9"');
}
function eyeHappy(cx, cy) {
  return line(`M${cx - 6} ${cy + 2.5}Q${cx} ${cy - 7} ${cx + 6} ${cy + 2.5}`, P.eye, 3.4);
}
function eyeSleepy(cx, cy, rx, ry) {
  // lower half of the eye under a heavy droopy lid
  const lid = cy - 0.5;
  return fillp(`M${cx - rx} ${lid}A${rx} ${ry} 0 0 0 ${cx + rx} ${lid}Z`, P.eye) +
    fillp(circ(cx - rx * 0.25, lid + ry * 0.35, rx * 0.22), '#fff', ' opacity="0.85"') +
    line(`M${cx - rx - 1.5} ${lid + 1.5}Q${cx} ${lid - 2.5} ${cx + rx + 1.5} ${lid + 1.5}`, P.eye, 2.4);
}

function beakClosed() {
  const up = `M48 45Q39 42 30 45Q21 48.5 16 53Q29 54.5 48 54Z`;
  const lo = `M48 54Q33 54.5 18 54Q24 59.5 33 60Q43 60 48 56.5Z`;
  return shape(lo, P.beakShade, P.beakLine, { sw: 2.5 }) +
    shape(up, P.beak, P.beakLine, { sw: 2.5, hi: ell(32, 47.5, 8, 2), hiFill: '#fff', hiOp: 0.6 });
}
function beakOpen(wide) {
  // upper beak tilted up, lower beak dropped, mouth + tongue between
  const dy = wide ? 10 : 8;
  const mouth = `M48 49Q32 48 19 ${50}Q25 ${53 + dy} 35 ${54 + dy}Q45 ${54 + dy} 48 ${55}Z`;
  const up = `M48 44Q39 40.5 29 43Q20 46.5 14 50Q28 52.5 48 51Z`;
  const lo = `M48 55Q35 ${54 + dy * 0.6} 21 ${53 + dy * 0.7}Q27 ${59 + dy} 36 ${59 + dy * 0.8}Q45 ${59 + dy * 0.6} 48 ${58}Z`;
  return shape(mouth, P.mouth, P.beakLine, { sw: 2.2 }) +
    fillp(ell(35, 54 + dy * 0.55, 7, 3), P.tongue) +
    shape(lo, P.beakShade, P.beakLine, { sw: 2.5 }) +
    shape(up, P.beak, P.beakLine, { sw: 2.5, hi: ell(31, 45.5, 8, 2), hiFill: '#fff', hiOp: 0.6 });
}
function beakYawn() {
  const up = `M48 44.5Q39 42 30 45Q21 48.5 16 52Q29 52.5 48 52Z`;
  const lo = `M48 57.5Q36 58 24 57Q29 61.5 36 61.5Q44 61.5 48 59.5Z`;
  return fillp(ell(39, 54.8, 5, 3.8), P.mouth) +
    shape(lo, P.beakShade, P.beakLine, { sw: 2.5 }) +
    shape(up, P.beak, P.beakLine, { sw: 2.5, hi: ell(32, 46.5, 8, 2), hiFill: '#fff', hiOp: 0.6 });
}

function pimHat(lit, tilt) {
  const dome = `M29 24Q29 2 57 2Q85 2 86 24Z`;
  const brim = `M18 23Q18 20 22 20L88 20Q92 20 92 24Q92 28 88 28L24 28Q18 28 18 23Z`;
  let s = shape(dome, P.hat, P.hatLine, {
    sw: 3, shade: crescent(57, 19, 28, 20, -7, -5), shadeFill: P.hatShade, shadeOp: 1,
    hi: ell(62, 8, 10, 3.2), hiFill: P.hatHi, hiOp: 0.9,
  });
  s += line(`M57 3.5L57 19`, P.hatLine, 2, ' opacity="0.45"'); // ridge
  s += shape(brim, P.hat, P.hatLine, { sw: 3, shade: rect(0, 25, 120, 10), shadeFill: P.hatShade, shadeOp: 1 });
  // lamp on the front of the dome (Pim faces left)
  if (lit) {
    s += fillp(ell(28, 12, 13, 11), P.lampGlow, ' opacity="0.55"');
    s += line(`M13 6L8 3M12 12L6 12M13 18L8 21`, P.hat, 2.6) + line(`M13 6L8 3M12 12L6 12M13 18L8 21`, P.hatLine, 0.8, ' opacity="0.5"');
  }
  s += shape(ell(32, 12, 6, 7.5), P.lampRim, P.lampRimLine, { sw: 2.4 });
  s += shape(ell(30.5, 12, 3.8, 5.4), lit ? P.lampOn : P.lampOff, P.lampRimLine, { sw: 1.4 });
  s += fillp(ell(29.6, 10, 1.3, 2), '#fff', ' opacity="0.9"');
  if (tilt) s = `<g transform="rotate(${tilt} 60 22) translate(${tilt < 0 ? -1 : 1} 2)">${s}</g>`;
  return s;
}

function cheeks(op = 0.75) {
  return fillp(ell(69, 50, 6.5, 3.6), P.cheek, ` opacity="${op}"`) +
    fillp(ell(27, 59, 3, 2.4), P.cheek, ` opacity="${op * 0.85}"`);
}

function pim(frameName, opts = {}) {
  let s = pimBody();
  const [fx, fy] = EYE_F, [nx, ny] = EYE_N;
  if (frameName === 'idle') {
    s += eyeOpen(fx, fy, 5.6, 8) + eyeOpen(nx, ny, 6.6, 8.8) + cheeks() + beakClosed() +
      '';
    s += pimHat(false, 0);
  } else if (frameName === 'tap') {
    s += eyeOpen(fx, fy - 1, 6.2, 9.2) + eyeOpen(nx, ny - 1, 7.2, 10) +
      cheeks(0.85) + beakOpen(false);
    s += pimHat(false, 0);
  } else if (frameName === 'happy') {
    s += eyeHappy(fx, fy) + eyeHappy(nx, ny) + cheeks(1) + beakOpen(true);
    s += pimHat(true, 0);
  } else if (frameName === 'sleepy') {
    s += eyeSleepy(fx, fy + 1, 5.6, 7.5) + eyeSleepy(nx, ny + 1, 6.6, 8.2) + cheeks(0.6) + beakYawn();
    s += pimHat(false, -11);
  }
  return s;
}

// flipper: viewBox 0 0 64 48, hinge (8,10), extends down-right towards (46,41) along ~40°
const FLIP_A = 62;
function flipper() {
  const p = frame(8, 10, FLIP_A);
  const d = `M${p(-3, -2)}Q${p(-4, -6.5)} ${p(2, -7)}Q${p(18, -9.5)} ${p(31, -6)}Q${p(40, -2.5)} ${p(39, 2)}` +
    `Q${p(38, 6.5)} ${p(30, 7)}Q${p(16, 9)} ${p(3, 6.5)}Q${p(-3, 4.5)} ${p(-3, -2)}Z`;
  const innerEdge = `M${p(-6, 3)}Q${p(18, 4.5)} ${p(42, 1)}L${p(42, 14)}L${p(-6, 14)}Z`;
  return shape(d, P.navy, P.navyLine, {
    sw: 3, inner: fillp(innerEdge, P.navyInner),
    hi: `M${p(4, -4)}Q${p(18, -6.5)} ${p(30, -3.5)}Q${p(19, -2.5)} ${p(5, -1)}Z`, hiFill: P.navyHi, hiOp: 0.9,
  });
}

// ================================================================= BOLT (leaf press)
// viewBox 0 0 200 160. Mount bar y 0..14; chute mouth (100,152).
function boltMachine(puff) {
  let s = '';
  // mount bar and hangers
  s += shape(rrect(52, 1.5, 96, 12, 5), P.steel, P.steelLine, { sw: 3, hi: rect(52, 2, 96, 3.5), hiFill: P.steelHi, hiOp: 0.9 });
  for (const x of [62, 138]) s += shape(circ(x, 7.5, 2.6), P.steelShade, P.steelLine, { sw: 1.5 });
  s += limb(`M76 12L76 26`, 6, P.steel, P.steelLine, 2.6) + limb(`M124 12L124 26`, 6, P.steel, P.steelLine, 2.6);
  // arms (behind the body)
  if (puff) {
    s += limb(`M38 86Q20 80 18 58`, 9, P.teal, P.tealLine) + limb(`M162 86Q180 80 182 58`, 9, P.teal, P.tealLine);
    s += shape(circ(18, 54, 8), P.cream, P.creamLine, { sw: 3, hi: circ(15.5, 51, 3), hiOp: 0.8 });
    s += shape(circ(182, 54, 8), P.cream, P.creamLine, { sw: 3, hi: circ(179.5, 51, 3), hiOp: 0.8 });
  } else {
    s += limb(`M38 90Q22 98 22 116`, 9, P.teal, P.tealLine) + limb(`M162 90Q178 98 178 116`, 9, P.teal, P.tealLine);
    s += shape(circ(22, 120, 8), P.cream, P.creamLine, { sw: 3, hi: circ(19.5, 117, 3), hiOp: 0.8 });
    s += shape(circ(178, 120, 8), P.cream, P.creamLine, { sw: 3, hi: circ(175.5, 117, 3), hiOp: 0.8 });
  }
  // chute / funnel (behind body bottom)
  const hw = puff ? 21 : 16; // half-width of the mouth
  const funnel = `M70 112L130 112Q131 120 ${100 + hw + 2} 140L${100 + hw} 148L${100 - hw} 148L${100 - hw - 2} 140Q69 120 70 112Z`;
  s += shape(funnel, P.teal, P.tealLine, {
    sw: 3, shade: rect(108, 100, 60, 60), shadeFill: P.tealShade, shadeOp: 1,
    hi: `M78 114L86 114L${100 - hw + 4} 146L${100 - hw} 146Z`, hiFill: '#fff', hiOp: 0.35,
  });
  // lip of the mouth: ring centred on y 150 so the opening is at (100,152)
  s += shape(rrect(100 - hw - 5, 145, (hw + 5) * 2, 9, 4.5), P.steel, P.steelLine, { sw: 2.8, hi: rect(70, 145, 60, 2.6), hiFill: P.steelHi, hiOp: 0.9 });
  s += fillp(ell(100, 152, hw - 2, 1.6), P.tealLine, ' opacity="0.8"');
  if (!puff) s += miniLeaf(103, 154.5, -10, 22, 6.5); // a leaf peeking out of the mouth
  // body
  const body = rrect(30, 22, 140, 96, 26);
  s += shape(body, P.cream, P.creamLine, {
    sw: 3.4, shade: crescent(100, 70, 70, 48, -10, -9), shadeFill: P.creamShade, shadeOp: 1,
    hi: `${ell(54, 34, 16, 4.5)}`, hiFill: P.creamHi, hiOp: 0.9,
  });
  // teal belt across the bottom
  s += shape(`M33 100L167 100L167 104Q167 116 152 117L48 117Q33 116 33 104Z`, P.teal, P.tealLine, { sw: 2.6 });
  for (const x of [52, 76, 124, 148]) s += fillp(circ(x, 108.5, 2.4), P.tealShade) + fillp(circ(x - 0.6, 107.8, 1), '#fff', ' opacity="0.7"');
  // side gauges
  for (const [gx, rot] of [[41, puff ? 40 : -30], [159, puff ? -45 : 20]]) {
    s += shape(circ(gx, 54, 8.5), '#ffffff', P.tealLine, { sw: 2.6 });
    s += fillp(`M${gx - 6} 54A6 6 0 0 1 ${gx + 6} 54Z`, '#ffe6a0', ' opacity="0.9"');
    s += `<g transform="rotate(${rot} ${gx} 54)">` + line(`M${gx} 54L${gx} 48`, '#e0564f', 2.2) + `</g>`;
    s += fillp(circ(gx, 54, 1.8), P.tealLine);
    s += shape(rrect(gx - 5, 70, 10, 18, 4), P.teal, P.tealLine, { sw: 2 });
    s += fillp(rrect(gx - 2.5, puff ? 73 : 78, 5, puff ? 12 : 7, 2.2), puff ? '#ffd23f' : '#bfe9ff');
  }
  // screen face
  const scr = rrect(56, 34, 88, 60, 16);
  s += shape(rrect(52, 30, 96, 68, 19), P.teal, P.tealLine, { sw: 3 });
  s += shape(scr, P.screen, P.screenLine, {
    sw: 2.6, shade: crescent(100, 64, 44, 30, -6, -6), shadeFill: P.screenShade, shadeOp: 1,
    hi: `M64 40Q66 37 72 37L86 37Q76 42 66 52Q63 47 64 40Z`, hiFill: '#fff', hiOp: 0.55,
  });
  if (puff) {
    s += line(`M74 62Q81 52 88 62M112 62Q119 52 126 62`, P.led, 4.4);
    s += fillp(ell(70, 74, 7, 4), P.blush, ' opacity="0.9"') + fillp(ell(130, 74, 7, 4), P.blush, ' opacity="0.9"');
    s += shape(`M86 72Q100 72 114 72Q112 86 100 86Q88 86 86 72Z`, '#2a4f72', P.led, { sw: 2.4 });
    s += fillp(ell(100, 82, 7, 3), '#ff8aa0');
  } else {
    for (const x of [81, 119]) {
      s += fillp(circ(x, 60, 8.5), P.led) + fillp(circ(x - 2.8, 57, 3.2), '#fff') + fillp(circ(x + 3, 63, 1.4), '#fff', ' opacity="0.8"');
    }
    s += fillp(ell(70, 75, 6, 3.2), P.blush, ' opacity="0.55"') + fillp(ell(130, 75, 6, 3.2), P.blush, ' opacity="0.55"');
    s += line(`M88 74Q100 84 112 74`, P.led, 4);
  }
  // little antenna bulb on top of the screen frame
  s += line(`M100 22L100 16`, P.tealLine, 2.6) + shape(circ(100, 14.5, 4), puff ? '#ffd23f' : '#ffe9a6', P.tealLine, { sw: 2 });
  if (puff) {
    // puff curls at the mouth
    for (const sx of [-1, 1]) {
      const x0 = 100 + sx * (hw + 3);
      s += shape(`M${x0} 152Q${x0 + sx * 10} 147 ${x0 + sx * 16} 151Q${x0 + sx * 22} 156 ${x0 + sx * 15} 158Q${x0 + sx * 8} 159 ${x0} 155Z`,
        '#ffffff', '#8fa7b8', { sw: 2 });
      s += line(`M${x0 + sx * 9} 153Q${x0 + sx * 13} 151 ${x0 + sx * 15} 154`, '#8fa7b8', 1.6);
    }
  }
  return s;
}

// ================================================================= LEAVES
// leaf outline in a local frame: base at u=-L0, tip at u=L1, half-width W
function leafD(cx, cy, a, L0, L1, W) {
  const p = frame(cx, cy, a);
  return `M${p(-L0, 0)}C${p(-L0, -W * 0.95)} ${p(L1 * 0.15, -W * 1.25)} ${p(L1, 0)}C${p(L1 * 0.15, W * 1.25)} ${p(-L0, W * 0.95)} ${p(-L0, 0)}Z`;
}
function miniLeaf(cx, cy, a, L, W) {
  return shape(leafD(cx, cy, a, L * 0.45, L * 0.55, W), P.leaf, P.leafLine, { sw: 2 }) +
    line(`M${frame(cx, cy, a)(-L * 0.4, 0)}L${frame(cx, cy, a)(L * 0.4, 0)}`, P.copper, 1.6);
}
function tinLeaf(gold) {
  const A = -45; // points up-right
  const p = frame(32, 32, A);
  const L0 = 20, L1 = 26, W = 15;
  const d = leafD(32, 32, A, L0, L1, W);
  const col = gold ? P.gold : P.leaf, sh = gold ? P.goldShade : P.leafShade, ln = gold ? P.goldLine : P.leafLine;
  const vein = gold ? P.amber : P.copper, veinLn = gold ? P.goldLine : P.copperLine;
  let s = '';
  // stem
  s += limb(`M${p(-L0 + 1, 0)}Q${p(-L0 - 5, 1)} ${p(-L0 - 8, 4)}`, 3.2, vein, veinLn, 1.8);
  // veins (drawn inside)
  let veins = line(`M${p(-L0 + 2, 0)}L${p(L1 - 6, 0)}`, veinLn, 4.4, ' opacity="0.9"') + line(`M${p(-L0 + 2, 0)}L${p(L1 - 6, 0)}`, vein, 2.6);
  for (const [u, k] of [[-8, 1.05], [4, 0.9]]) {
    for (const sgn of [-1, 1]) {
      const dv = `M${p(u, 0)}Q${p(u + 4, sgn * 6 * k)} ${p(u + 9 * k, sgn * 10 * k)}`;
      veins += line(dv, veinLn, 3.4, ' opacity="0.8"') + line(dv, vein, 1.8);
    }
  }
  s += shape(d, col, ln, {
    sw: 3.4, inner: veins,
    shade: `M${p(-40, 2)}L${p(40, 2)}L${p(40, 40)}L${p(-40, 40)}Z`, shadeFill: sh, shadeOp: 0.85,
    hi: `M${p(-12, -4)}Q${p(-6, -12)} ${p(10, -11)}Q${p(2, -7)} ${p(-10, -3)}Z`, hiFill: gold ? P.goldHi : P.leafHi, hiOp: 0.95,
  });
  s += fillp(circ(...p(16, -5.5).split(' ').map(Number), 2.4), '#fff', ' opacity="0.95"');
  if (gold) {
    s += shape(star(32, 32, 9, 4.2), '#fff7d0', P.goldLine, { sw: 2 });
    s += sparkle(50, 13, 6, '#fff', P.goldLine, 1.2) + sparkle(13, 22, 3.6, '#fff');
  }
  return s;
}

// ================================================================= PAD
// viewBox 0 0 160 96; top ellipse centre (80,28) rx 66 ry 18
function pad() {
  let s = '';
  // riveted base plate
  s += shape(`M24 80Q24 74 34 74L126 74Q136 74 136 80L136 86Q136 93 126 93L34 93Q24 93 24 86Z`, P.steel, P.steelLine, {
    sw: 3, shade: rect(0, 86, 160, 20), shadeFill: P.steelShade, shadeOp: 1, hi: rect(30, 75.5, 100, 2.5), hiFill: P.steelHi, hiOp: 0.9,
  });
  for (const x of [34, 58, 102, 126]) s += fillp(circ(x, 84, 2.6), P.steelShade) + fillp(circ(x - 0.7, 83.2, 1.1), '#fff', ' opacity="0.8"');
  // bellows (stacked rounded rings) between the base and the drum
  const rings = [[71, 38], [62, 42], [53, 38], [45, 42]];
  for (const [y, hw] of rings) {
    s += shape(`M${80 - hw} ${y}Q${80 - hw - 4} ${y + 4.5} ${80 - hw} ${y + 9}L${80 + hw} ${y + 9}Q${80 + hw + 4} ${y + 4.5} ${80 + hw} ${y}Z`,
      P.steel, P.steelLine, { sw: 2.6, shade: rect(0, y + 5.5, 160, 6), shadeFill: P.steelShade, shadeOp: 1, hi: rect(0, y, 160, 2.2), hiFill: P.steelHi, hiOp: 0.85 });
  }
  // drum: side band then top ellipse
  s += shape(`M14 28L14 38Q14 56 80 56Q146 56 146 38L146 28Z`, P.coralSide, P.coralLine, {
    sw: 3.2, hi: `M20 36Q22 48 44 52L44 48Q26 44 22 34Z`, hiFill: '#fff', hiOp: 0.3,
  });
  // steel rim ring
  s += padRim();
  // rubber top
  s += shape(ell(80, 28, 62, 16), P.coral, P.coralLine, {
    sw: 2.4,
    inner: fillp(ell(80, 29, 46, 11), P.coralLight) + fillp(ell(80, 29.5, 28, 6.8), P.coralPale),
    hi: `M34 20Q48 15 64 14.5Q48 18 36 23Z`, hiFill: '#fff', hiOp: 0.7,
  });
  return s;
}
function padRim() { // steel ring drawn as evenodd so it is a ring
  return `<path d="${ell(80, 28, 68, 20)} ${ell(80, 28, 62, 16)}" fill="${P.steel}" fill-rule="evenodd" stroke="${P.steelLine}" stroke-width="2.4"/>`;
}
function padGlow() {
  return `<defs><radialGradient id="pg" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#fffaf0" stop-opacity="1"/>` +
    `<stop offset="0.55" stop-color="#fff0cc" stop-opacity="0.75"/><stop offset="1" stop-color="#ffe2a8" stop-opacity="0"/></radialGradient></defs>` +
    `<ellipse cx="80" cy="28" rx="78" ry="26" fill="url(#pg)"/>` +
    `<ellipse cx="80" cy="28" rx="60" ry="15" fill="#fffaf0" opacity="0.45"/>`;
}

// ================================================================= HUD bits
function battery() {
  let s = '';
  s += shape(rrect(52, 24, 7, 16, 3), P.steel, P.steelLine, { sw: 2.6 });
  s += shape(rrect(5, 14, 49, 36, 10), P.bat, P.batLine, {
    sw: 3, shade: crescent(29, 32, 26, 18, -4, -5), shadeFill: P.batShade, shadeOp: 1,
    hi: rrect(10, 18, 22, 5, 2.5), hiFill: '#fff', hiOp: 0.65,
  });
  // spark
  s += shape(`M27 6L17 30L27 30L22 52L41 24L30 24L36 6Z`, P.spark, P.sparkLine, { sw: 2.6, hi: `M28 9L21 28L25 28Z`, hiFill: '#fff', hiOp: 0.7 });
  // face (left/right of the spark)
  s += fillp(circ(13, 32, 2.8), P.batLine) + fillp(circ(12.2, 31, 1), '#fff');
  s += fillp(circ(46, 32, 2.8), P.batLine) + fillp(circ(45.2, 31, 1), '#fff');
  s += line(`M10 40Q13 43 16 40M43 40Q46 43 49 40`, P.batLine, 2);
  s += fillp(ell(12, 37, 2.6, 1.5), P.cheek, ' opacity="0.8"') + fillp(ell(47, 37, 2.6, 1.5), P.cheek, ' opacity="0.8"');
  return s;
}
function todBadge(kind) {
  const bg = { dawn: '#ffd9e4', noon: '#c4e8ff', sunset: '#ffd2a6', night: '#2c3768' }[kind];
  const bl = { dawn: '#8a3a5a', noon: '#2a5f86', sunset: '#8a4214', night: '#12183a' }[kind];
  let s = shape(circ(24, 24, 21.5), bg, bl, { sw: 3 });
  const id = `${_pfx}${++_id}`;
  s += `<clipPath id="${id}"><path d="${circ(24, 24, 20)}"/></clipPath><g clip-path="url(#${id})">`;
  if (kind === 'dawn') {
    s += fillp(rect(0, 30, 48, 20), '#c9b6e8');
    for (let i = 0; i < 5; i++) {
      const a = (-180 + 22 + i * 34) * Math.PI / 180;
      s += line(`M${f(24 + 12 * Math.cos(a))} ${f(30 + 12 * Math.sin(a))}L${f(24 + 17 * Math.cos(a))} ${f(30 + 17 * Math.sin(a))}`, '#ff7fa6', 2.6);
    }
    s += shape(`M14 30A10 10 0 0 1 34 30Z`, '#ff8fb0', '#a83a62', { sw: 2.4, hi: ell(20, 25, 3, 1.6), hiOp: 0.7 });
    s += line(`M3 30L45 30`, '#7a4a8a', 2.6);
  } else if (kind === 'noon') {
    for (let i = 0; i < 8; i++) {
      const a = (i * 45) * Math.PI / 180;
      s += line(`M${f(24 + 12.5 * Math.cos(a))} ${f(24 + 12.5 * Math.sin(a))}L${f(24 + 17 * Math.cos(a))} ${f(24 + 17 * Math.sin(a))}`, '#f2a516', 3);
    }
    s += shape(circ(24, 24, 9.5), '#ffd93a', '#9a6a08', { sw: 2.4, hi: ell(21, 20.5, 3.4, 2), hiOp: 0.75 });
  } else if (kind === 'sunset') {
    s += fillp(rect(0, 31, 48, 20), '#c8735a');
    s += shape(circ(24, 28, 11), '#ff9a3c', '#9a400c', { sw: 2.4, hi: ell(20, 23, 3.4, 2), hiOp: 0.6 });
    s += fillp(rect(10, 27, 28, 2.6), '#ffd2a6');
    s += line(`M3 31L45 31`, '#7a2e10', 2.6);
  } else {
    s += shape(`M27 10A14 14 0 1 0 31 37A11 11 0 1 1 27 10Z`, '#ffe68a', '#a07a10', { sw: 2.2 });
    s += shape(star(35, 15, 5, 2.2), '#fff6c8', '#a07a10', { sw: 1.4 });
    s += fillp(circ(37, 31, 1.3), '#fff') + fillp(circ(12, 14, 1), '#fff');
  }
  s += `</g>`;
  return s;
}
function sizeBadge() {
  let s = shape(circ(24, 24, 21.5), P.navy, P.navyLine, { sw: 3, hi: ell(17, 13, 8, 3.5), hiFill: P.navyHi, hiOp: 0.6 });
  // penguin footprint: a webbed three-toed foot, toes up
  s += fillp(`M24 39Q17 37 15 29L11 17Q10.5 12.5 15 13.5L20.5 21L21.5 11Q24 7.5 26.5 11L27.5 21L33 13.5Q37.5 12.5 37 17L33 29Q31 37 24 39Z`, '#fff');
  s += line(`M24 34L24 21M19.5 31L15.5 19M28.5 31L32.5 19`, P.navyHi, 1.4, ' opacity="0.55"');
  return s;
}
function tapChip() {
  let s = shape(rrect(4, 4, 56, 56, 18), P.coral, P.coralLine, {
    sw: 3, shade: crescent(32, 32, 30, 30, -4, -5), shadeFill: P.coralSide, shadeOp: 0.6,
    hi: rrect(10, 8, 30, 6, 3), hiFill: '#fff', hiOp: 0.45,
  });
  // tap ripples under the finger
  s += line(`M21 50Q32 56 43 50`, '#fff', 2.6, ' opacity="0.85"') + line(`M25 45Q32 48 39 45`, '#fff', 2.2, ' opacity="0.9"');
  // hand: round fist with the index finger pointing down at the ripples
  s += shape(`M28 44L28 27Q28 23 32.5 23Q37 23 37 27L37 44Q37 48.5 32.5 48.5Q28 48.5 28 44Z`, P.skin, P.skinLine, { sw: 2.6 });
  s += fillp(ell(32.5, 44, 2.4, 2.4), '#ffffff', ' opacity="0.55"');
  s += shape(`M19 19Q19 8 31 8L40 8Q48 8 48 17L48 23Q48 31 40 31L37 31L28 31Q19 31 19 22Z`, P.skin, P.skinLine, {
    sw: 2.6, shade: rect(0, 25, 64, 10), shadeFill: P.skinShade, shadeOp: 0.8, hi: ell(28, 12.5, 6, 2.2), hiOp: 0.7,
  });
  // curled fingers + thumb
  s += line(`M40 9Q37 14 40 17M40 17Q37 21 40 24M40 24Q37 28 40 31`, P.skinLine, 1.8, ' opacity="0.8"');
  s += shape(`M20 17Q14 18 15 24Q16 28 22 27Z`, P.skin, P.skinLine, { sw: 2.2 });
  return s;
}

// ================================================================= ICON
function icon() {
  let s = fillp(rect(0, 0, 256, 256), '#1b4a57');
  s += shape(circ(128, 128, 120), '#4cb7b0', '#123a44', {
    sw: 6, shade: crescent(128, 128, 120, 120, -14, -16), shadeFill: '#3aa29c', shadeOp: 1,
    hi: ell(92, 48, 46, 14), hiFill: '#bff0e6', hiOp: 0.45,
  });
  // floor
  const fid = `${_pfx}${++_id}`;
  s += `<clipPath id="${fid}"><path d="${circ(128, 128, 117)}"/></clipPath><g clip-path="url(#${fid})">` +
    fillp(rect(0, 214, 256, 60), '#2f6f78') + fillp(rect(0, 214, 256, 4), '#ffd23f') + `</g>`;
  // pad
  s += `<g transform="translate(2 150) scale(0.9)">${pad()}</g>`;
  // Pim with front flipper raised, bonking down onto the pad
  const k = 1.2, px = 112, py = 214 - 114 * k;
  s += `<g transform="translate(${px} ${py}) scale(${k})">` +
    `<g transform="translate(${PIM.shoulder[0] + 10} ${PIM.shoulder[1] - 2}) scale(-1 1) rotate(10) translate(-8 -10)" opacity="1">${flipper().replace(/#2e4a7a/g, '#203761')}</g>` +
    pim('happy') +
    `<g transform="translate(${PIM.shoulder[0]} ${PIM.shoulder[1]}) scale(-1 1) rotate(-22) translate(-8 -10)">${flipper()}</g>` +
    `</g>`;
  // leaf fluttering above the pad
  s += `<g transform="translate(30 22) scale(1.75) rotate(-10 32 32)">${tinLeaf(false)}</g>`;
  s += line(`M30 118Q22 112 26 102M150 70Q160 64 156 54`, '#e9fffb', 4, ' opacity="0.8"');
  s += sparkle(206, 52, 9, '#fff') + sparkle(28, 72, 6, '#fff');
  return s;
}

// ================================================================= write
const FILES = {
  'pim_idle.svg': () => svg(120, 120, pim('idle')),
  'pim_tap.svg': () => svg(120, 120, pim('tap')),
  'pim_happy.svg': () => svg(120, 120, pim('happy')),
  'pim_sleepy.svg': () => svg(120, 120, pim('sleepy')),
  'pim_flipper.svg': () => svg(64, 48, flipper()),
  'bolt_idle.svg': () => svg(200, 160, boltMachine(false)),
  'bolt_puff.svg': () => svg(200, 160, boltMachine(true)),
  'leaf.svg': () => svg(64, 64, tinLeaf(false)),
  'leaf_gold.svg': () => svg(64, 64, tinLeaf(true)),
  'pad.svg': () => svg(160, 96, pad()),
  'pad_glow.svg': () => svg(160, 96, padGlow()),
  'battery.svg': () => svg(64, 64, battery()),
  'tod_dawn.svg': () => svg(48, 48, todBadge('dawn')),
  'tod_noon.svg': () => svg(48, 48, todBadge('noon')),
  'tod_sunset.svg': () => svg(48, 48, todBadge('sunset')),
  'tod_night.svg': () => svg(48, 48, todBadge('night')),
  'size_badge.svg': () => svg(48, 48, sizeBadge()),
  'tap_chip.svg': () => svg(64, 64, tapChip()),
  'icon.svg': () => svg(256, 256, icon()),
};

fs.mkdirSync(OUT, { recursive: true });
for (const [name, fn] of Object.entries(FILES)) {
  _id = 0;
  _pfx = name.replace(/\.svg$/, '').replace(/[^a-z0-9]/gi, '') + '_';
  const s = fn();
  if (/<text|<script|<image|href=|@import|font/i.test(s)) throw new Error('forbidden content in ' + name);
  fs.writeFileSync(path.join(OUT, name), s);
}
console.log('wrote', Object.keys(FILES).length, 'files to', OUT);
