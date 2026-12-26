#!/usr/bin/env node
// Character & item art generator for Pip's Windy Treasure.
// 100% original hand-written SVG (no text, fonts, images, scripts or external refs).
//
// Pip (viewBox 0 0 240 100) IS the paddle. All six frames share the SAME bounce-sail:
// the outer edge of its ink outline is the bounce line, art y = 14, spanning art x 6…234
// (bar 12 px thick: y 14…26, coral/white striped cloth on a bamboo rim). Two short bamboo
// poles go down from it into Pip's raised paws. Pip's round spiky body sits centred under it:
// face (cream mask) centre (120, 57), skateboard deck ≈ y 85…91 (centre 88), wheels bottom y 98.
// The left/right frames lean the body ±3.5° around (120, 86) (face moves < 2 px); the sail,
// poles, paws, feet and board never move, so swapping frames never jumps.
// Usage: node tools/art-characters/gen.js   (writes into game/assets/default/)
'use strict';
const fs = require('fs');
const path = require('path');

const OUT = path.resolve(__dirname, '../../game/assets/default');

// ---------------------------------------------------------------- palette
const P = {
  ink: '#3b2a20', // character outlines + features (warm dark brown)
  // Pip
  spike: '#8a5a3c', spikeShade: '#6b4229', spikeHi: '#b9845a', spikeLine: '#5a3a26',
  cream: '#f6e2c0', creamShade: '#e8c99c', paw: '#efc9a2', arm: '#d39a6c',
  eye: '#2a1c14', nose: '#f2788e', noseHi: '#ffd3dc', blush: '#ff8fa3',
  mouthIn: '#8a2e3a', tongue: '#ff7f90',
  band: '#e8483f', bandShade: '#b8302e', bandW: '#fff6ec',
  board: '#2bb5a8', boardShade: '#1a8a80', boardHi: '#9af0e4', wheel: '#ff9a3c', wheelHub: '#ffe0b0', truck: '#9aa7ba',
  // bounce-sail
  sail: '#ff5a4c', sailShade: '#d9413c', sailW: '#fff8f0', sailWShade: '#f1dccd',
  bamboo: '#d9b56a', bambooShade: '#b08c3e', bambooHi: '#f6e2a4',
  // beach ball
  bRed: '#f0483f', bYellow: '#ffd23f', bBlue: '#38a8f0', bWhite: '#ffffff', halo: '#ffffff',
  // coins [base, shade, hi, face, line]
  metals: [
    { base: '#ffcc33', shade: '#e3a114', hi: '#fff3a6', face: '#ffd95c', line: '#7d5410', glow: '#ffe680' }, // gold
    { base: '#d8e2ec', shade: '#a6b6c8', hi: '#ffffff', face: '#e6eef6', line: '#4e5d70', glow: '#f2f8ff' }, // silver
    { base: '#f0a080', shade: '#cc7456', hi: '#ffe2d2', face: '#f6b494', line: '#7a3a24', glow: '#ffd0b8' }, // rose-copper
  ],
  // compass
  brass: '#f2b632', brassShade: '#c98a1a', brassHi: '#ffe89a', brassLine: '#6e4610',
  dial: '#fff8e6', needle: '#e8483f', needleShade: '#b8302e', needleW: '#e9eef5',
  bubble: '#bff4ff', bubbleLine: '#7fdcf0',
  // hearts
  heart: '#ff5d7d', heartShade: '#de3a62', heartLine: '#6e1838',
  // flag
  teal: '#2bb5a8', tealShade: '#1c8d84', tealHi: '#8ae6da', tealLine: '#135650', star: '#ffd23f', starLine: '#9a6a0c',
  // windsock
  sock: '#ff8a3c', sockW: '#fff6ec', pole: '#9aa7ba',
  // Gusty
  cloud: '#fbf8ff', cloudShade: '#d9ccf2', cloudHi: '#ffffff', cloudLine: '#6a5a9a', cloudBlush: '#ffa6c4', breath: '#ffffff',
  // particles
  spark: '#fffbe6', sparkWarm: '#ffe59a',
  sand: '#f3dfae', sandShade: '#d9bd7e', sandLine: '#a5864a',
  // icon
  sky0: '#4cb8ee', sky1: '#a9e6fb', sea: '#2a8fc4', seaHi: '#7fd0ee', beach: '#f3d9a0', hull: '#8a5a3c', hullLine: '#4a2e1c',
};

// ---------------------------------------------------------------- helpers
const f = (n) => +(+n).toFixed(2);
const D = Math.PI / 180;
const svg = (w, h, body, defs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n` +
  (defs ? `<defs>${defs}</defs>\n` : '') + `${body}\n</svg>\n`;
const ell = (cx, cy, rx, ry) =>
  `M${f(cx - rx)} ${f(cy)}A${f(rx)} ${f(ry)} 0 1 0 ${f(cx + rx)} ${f(cy)}A${f(rx)} ${f(ry)} 0 1 0 ${f(cx - rx)} ${f(cy)}Z`;
const circ = (cx, cy, r) => ell(cx, cy, r, r);
const rrect = (x, y, w, h, r) =>
  `M${f(x + r)} ${f(y)}H${f(x + w - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + w)} ${f(y + r)}V${f(y + h - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + w - r)} ${f(y + h)}` +
  `H${f(x + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x)} ${f(y + h - r)}V${f(y + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + r)} ${f(y)}Z`;
let _id = 0;
let PFX = 'a';
const nid = () => `${PFX}${++_id}`;
const line = (d, c, w, extra = '') =>
  `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const dot = (cx, cy, r, c, extra = '') => `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${c}"${extra}/>`;
// filled shape + clipped one-step shade + highlight, outline on top
function shape(d, fill, lineC, opt = {}) {
  const sw = opt.sw ?? 3;
  let s = '';
  if (opt.shade || opt.hi || opt.inner) {
    const id = nid();
    s += `<clipPath id="${id}"><path d="${d}"/></clipPath>`;
    s += `<path d="${d}" fill="${fill}"/>`;
    s += `<g clip-path="url(#${id})">`;
    if (opt.shade) s += `<path d="${opt.shade}" fill="${opt.shadeFill}"${opt.shadeOp ? ` opacity="${opt.shadeOp}"` : ''}/>`;
    if (opt.inner) s += opt.inner;
    if (opt.hi) s += `<path d="${opt.hi}" fill="${opt.hiFill ?? '#fff'}" opacity="${opt.hiOp ?? 0.6}"/>`;
    s += `</g>`;
  } else s += `<path d="${d}" fill="${fill}"/>`;
  if (sw) s += `<path d="${d}" fill="none" stroke="${lineC}" stroke-width="${sw}" stroke-linejoin="round"/>`;
  return opt.tr ? `<g transform="${opt.tr}">${s}</g>` : s;
}
// thick round stroke with an outline
function limb(d, w, fill, lineC, sw = 3) {
  return `<path d="${d}" fill="none" stroke="${lineC}" stroke-width="${w + sw * 2}" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="${d}" fill="none" stroke="${fill}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
}
// 4-point twinkle
function sparkle(cx, cy, r, fill = '#fff', stroke = null, sw = 1.5, k = 0.22) {
  const q = r * k;
  const d = `M${f(cx)} ${f(cy - r)}Q${f(cx + q)} ${f(cy - q)} ${f(cx + r)} ${f(cy)}Q${f(cx + q)} ${f(cy + q)} ${f(cx)} ${f(cy + r)}Q${f(cx - q)} ${f(cy + q)} ${f(cx - r)} ${f(cy)}Q${f(cx - q)} ${f(cy - q)} ${f(cx)} ${f(cy - r)}Z`;
  return `<path d="${d}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"` : ''}/>`;
}
// union of circles drawn as one outlined blob
function blob(circles, fill, lineC, sw, opt = {}) {
  const id = nid();
  const cs = circles.map(([x, y, r]) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}"/>`).join('');
  let s = `<clipPath id="${id}">${cs}</clipPath>`;
  s += `<g fill="${lineC}" stroke="${lineC}" stroke-width="${sw * 2}">${cs}</g>`;
  s += `<g fill="${fill}">${cs}</g>`;
  if (opt.inner) s += `<g clip-path="url(#${id})">${opt.inner}</g>`;
  return s;
}
const heartPath = (cx, cy, s) =>
  `M${f(cx)} ${f(cy + 0.95 * s)}C${f(cx - 0.35 * s)} ${f(cy + 0.62 * s)} ${f(cx - s)} ${f(cy + 0.22 * s)} ${f(cx - s)} ${f(cy - 0.32 * s)}` +
  `C${f(cx - s)} ${f(cy - 0.78 * s)} ${f(cx - 0.6 * s)} ${f(cy - 1.0 * s)} ${f(cx - 0.42 * s)} ${f(cy - 1.0 * s)}` +
  `C${f(cx - 0.2 * s)} ${f(cy - 1.0 * s)} ${f(cx - 0.04 * s)} ${f(cy - 0.84 * s)} ${f(cx)} ${f(cy - 0.6 * s)}` +
  `C${f(cx + 0.04 * s)} ${f(cy - 0.84 * s)} ${f(cx + 0.2 * s)} ${f(cy - 1.0 * s)} ${f(cx + 0.42 * s)} ${f(cy - 1.0 * s)}` +
  `C${f(cx + 0.6 * s)} ${f(cy - 1.0 * s)} ${f(cx + s)} ${f(cy - 0.78 * s)} ${f(cx + s)} ${f(cy - 0.32 * s)}` +
  `C${f(cx + s)} ${f(cy + 0.22 * s)} ${f(cx + 0.35 * s)} ${f(cy + 0.62 * s)} ${f(cx)} ${f(cy + 0.95 * s)}Z`;
// 5-point star (rounded by a round stroke join), sx squashes it horizontally (coin edge frames)
function starPath(cx, cy, R, r, sx = 1, rot = -90) {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = (rot + i * 36) * D, rr = i % 2 ? r : R;
    d += (i ? 'L' : 'M') + f(cx + Math.cos(a) * rr * sx) + ' ' + f(cy + Math.sin(a) * rr);
  }
  return d + 'Z';
}

// ================================================================= PIP
const BOUNCE_Y = 14;          // outer edge of the sail outline (bounce line)
const SAIL_X0 = 6, SAIL_X1 = 234;
const SAIL_SW = 3.6;          // sail outline
const SW = 3.4;               // body outline
const BODY = { cx: 120, cy: 62, rx: 31, ry: 23 }; // spiky body base ellipse
const MASK = { cx: 120, cy: 57, rx: 25, ry: 22 }; // cream face mask (face centre)
const PIVOT = [120, 86];      // lean pivot (feet on the deck)
const POLES = [91, 149];

function sail() {
  const t = SAIL_SW / 2;
  const x = SAIL_X0 + t, y = BOUNCE_Y + t, w = SAIL_X1 - SAIL_X0 - SAIL_SW, h = 12 - SAIL_SW;
  const d = rrect(x, y, w, h, h / 2);
  let inner = '';
  const n = 12, sw = (SAIL_X1 - SAIL_X0) / n; // 12 stripes of 19 px
  for (let i = 0; i < n; i++) {
    const c = i % 2 ? P.sailW : P.sail, cs = i % 2 ? P.sailWShade : P.sailShade;
    inner += `<rect x="${f(SAIL_X0 + i * sw)}" y="0" width="${f(sw + 0.2)}" height="40" fill="${c}"/>`;
    inner += `<rect x="${f(SAIL_X0 + i * sw)}" y="${BOUNCE_Y + 8}" width="${f(sw + 0.2)}" height="2" fill="${cs}"/>`; // cloth shadow above the rim
  }
  // bamboo rim along the bottom, with nodes
  inner += `<rect x="0" y="${BOUNCE_Y + 9.6}" width="240" height="10" fill="${P.bamboo}"/>`;
  inner += `<rect x="0" y="${BOUNCE_Y + 9.6}" width="240" height="0.9" fill="${P.bambooHi}"/>`;
  let nodes = '';
  for (const nx of [22, 52, 84, 156, 188, 218]) nodes += `M${nx} ${BOUNCE_Y + 9.8}V${BOUNCE_Y + 12}`;
  inner += line(nodes, P.bambooShade, 1.4);
  // bamboo end caps
  inner += `<rect x="0" y="0" width="${SAIL_X0 + 5}" height="40" fill="${P.bamboo}"/><rect x="${SAIL_X1 - 5}" y="0" width="20" height="40" fill="${P.bamboo}"/>`;
  inner += line(`M${SAIL_X0 + 5} ${BOUNCE_Y + 2}V${BOUNCE_Y + 10}M${SAIL_X1 - 5} ${BOUNCE_Y + 2}V${BOUNCE_Y + 10}`, P.bambooShade, 1.4);
  return shape(d, P.sailW, P.ink, {
    sw: SAIL_SW, inner,
    hi: rrect(SAIL_X0 + 9, BOUNCE_Y + 3.0, SAIL_X1 - SAIL_X0 - 18, 1.6, 0.8), hiFill: '#ffffff', hiOp: 0.75,
  });
}
function poles() {
  let s = '';
  for (const x of POLES) {
    s += limb(`M${x} ${BOUNCE_Y + 10}V50`, 3.6, P.bamboo, P.ink, 1.7);
    s += line(`M${x - 1.8} 34H${x + 1.8}`, P.bambooShade, 1.2);
  }
  return s;
}
// spiky back: a ring of soft spikes with rounded tips around the body ellipse; skew trails the tips (deg)
function spikes(L, skew = 0, n = 13, a0 = 150, a1 = 390) {
  const { cx, cy, rx, ry } = BODY;
  const on = (a, k = 0) => [cx + Math.cos(a * D) * (rx + k), cy + Math.sin(a * D) * (ry + k)];
  const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const pt = (p) => `${f(p[0])} ${f(p[1])}`;
  const step = (a1 - a0) / n;
  let d = '';
  for (let i = 0; i < n; i++) {
    const b0 = a0 + i * step, b1 = b0 + step, m = (b0 + b1) / 2 + skew * Math.max(0, -Math.sin(((b0 + b1) / 2) * D));
    const B0 = on(b0, -1), B1 = on(b1, -1), T = on(m, L);
    d += (i ? 'L' : 'M') + pt(B0) + 'L' + pt(lerp(B0, T, 0.7)) + 'Q' + pt(T) + ' ' + pt(lerp(B1, T, 0.7)) + 'L' + pt(B1);
  }
  const s0 = on(a0, -1);
  d += `A${rx - 1} ${ry - 1} 0 0 1 ${pt(s0)}Z`;
  // texture: little strokes up the middle of every other spike
  let tex = '';
  for (let i = 1; i < n; i += 2) {
    const m = a0 + (i + 0.5) * step + skew * 0.6;
    const p = on(m, -6), q = on(m, L * 0.55);
    tex += `M${pt(p)}L${pt(q)}`;
  }
  return shape(d, P.spike, P.spikeLine, {
    sw: SW,
    shade: `M60 66Q120 96 190 52V110H60Z`, shadeFill: P.spikeShade,
    inner: line(tex, P.spikeShade, 1.6, ' opacity="0.9"'),
    hi: ell(98, 40, 11, 4.5), hiFill: P.spikeHi, hiOp: 1,
  });
}
function mask() {
  const { cx, cy, rx, ry } = MASK;
  return shape(ell(cx, cy, rx, ry), P.cream, P.ink, {
    sw: 2.8, shade: `M${cx - rx - 2} ${cy + 12}Q${cx} ${cy + 26} ${cx + rx + 2} ${cy + 6}V${cy + ry + 4}H${cx - rx - 2}Z`, shadeFill: P.creamShade,
  });
}
// tiny striped pirate bandana cap with a knot and tails on Pip's right (art right)
function bandana() {
  const d = 'M94 47C93 29 147 29 146 47Q120 39 94 47Z';
  let stripes = '';
  for (let x = 84; x < 160; x += 9) stripes += `<path d="M${x} 50L${x + 10} 28L${x + 14} 28L${x + 4} 50Z" fill="${P.bandW}"/>`;
  let s = '';
  // tails (behind the knot)
  s += shape('M146 43Q155 36 161 38Q157 43 148 46Z', P.band, P.ink, { sw: 2 });
  s += shape('M146 45Q154 49 157 55Q151 55 145 48Z', P.band, P.ink, { sw: 2 });
  s += shape(d, P.band, P.ink, { sw: 2.6, inner: stripes + `<path d="M90 44Q120 36 150 44V50H90Z" fill="${P.bandShade}" opacity="0.5"/>`, hi: ell(108, 35.5, 6, 1.8), hiOp: 0.7 });
  s += shape(circ(146, 44.5, 3.4), P.band, P.ink, { sw: 2 });
  return s;
}
function eyes(kind, look = 0) {
  const ex = [109, 131].map((x) => x + look * 2.4), ey = 53;
  let s = '';
  for (const x of ex) {
    if (kind === 'cheer') { s += line(`M${f(x - 5.5)} ${ey + 2.5}Q${f(x)} ${ey - 5.5} ${f(x + 5.5)} ${ey + 2.5}`, P.ink, 3.2); continue; }
    if (kind === 'oops') {
      s += shape(ell(x, ey, 6, 6.8), '#ffffff', P.ink, { sw: 2.2 });
      s += dot(x, ey + 0.5, 3, P.eye) + dot(x - 1, ey - 0.8, 1.1, '#ffffff');
      continue;
    }
    s += `<path d="${ell(x, ey, 5.4, 6.8)}" fill="${P.eye}"/>`;
    s += dot(x - 1.7 + look * 0.6, ey - 2.4, 2.3, '#ffffff') + dot(x + 2 + look * 0.4, ey + 2.6, 1.05, '#ffffff', ' opacity="0.9"');
    if (kind === 'compass') { // determined little brows
      const side = x < 120 ? -1 : 1;
      s += line(`M${f(x - 5 * side)} ${ey - 11}L${f(x + 4 * side)} ${ey - 9}`, P.ink, 2.2);
    }
  }
  return s;
}
function cheeks(look = 0) {
  return dot(100 + look * 1.2, 62, 4.2, P.blush, ' opacity="0.85"') + dot(140 + look * 1.2, 62, 4.2, P.blush, ' opacity="0.85"');
}
function nose(look = 0) {
  const x = 120 + look * 2.6;
  return shape(ell(x, 61.5, 4.4, 3.3), P.nose, P.ink, { sw: 1.8, hi: ell(x - 1.4, 60.4, 1.6, 0.9), hiFill: P.noseHi, hiOp: 1 });
}
function mouth(kind, look = 0) {
  const x = 120 + look * 2.6, y = 66.5;
  if (kind === 'cheer') {
    const d = `M${x - 6} ${y - 1}Q${x} ${y} ${x + 6} ${y - 1}Q${x + 5} ${y + 7} ${x} ${y + 7}Q${x - 5} ${y + 7} ${x - 6} ${y - 1}Z`;
    return shape(d, P.mouthIn, P.ink, { sw: 1.8, inner: dot(x, y + 7, 3.4, P.tongue) });
  }
  if (kind === 'oops') return shape(ell(x, y + 1.6, 3, 3.6), P.mouthIn, P.ink, { sw: 1.8 });
  if (kind === 'compass') return line(`M${x - 5} ${y}Q${x} ${y + 3.6} ${x + 5.4} ${y - 1.6}`, P.ink, 2);
  return line(`M${x - 5.4} ${y - 0.6}Q${x - 2.7} ${y + 2.8} ${x} ${y - 0.2}Q${x + 2.7} ${y + 2.8} ${x + 5.4} ${y - 0.6}`, P.ink, 1.9);
}
function arms() {
  let s = '';
  // little cream arms raised to the poles
  s += limb('M99 68Q86 66 89.5 50', 5.4, P.arm, P.ink, 2);
  s += limb('M141 68Q154 66 150.5 50', 5.4, P.arm, P.ink, 2);
  for (const x of POLES) {
    s += shape(ell(x, 45.5, 5.4, 4.8), P.paw, P.ink, { sw: 2.2, hi: ell(x - 1.5, 44, 1.8, 1.1), hiOp: 0.8 });
    s += line(`M${x - 1.6} 43V47M${x + 1.6} 43V47`, P.ink, 1, ' opacity="0.45"'); // finger creases
  }
  return s;
}
function feet() {
  return shape(ell(106, 83.5, 8, 4), P.paw, P.ink, { sw: 2.4 }) + shape(ell(134, 83.5, 8, 4), P.paw, P.ink, { sw: 2.4 });
}
function board() {
  let s = '';
  // trucks + wheels (wheel outer bottom = 93.6 + 3.6 + 0.8 = 98)
  for (const x of [88, 152]) {
    s += shape(rrect(x - 6, 89.5, 12, 3, 1), P.truck, P.ink, { sw: 1.6 });
    s += shape(circ(x, 93.6, 3.6), P.wheel, P.ink, { sw: 1.6 });
    s += dot(x, 93.6, 1.3, P.wheelHub);
  }
  // deck with kicktails (centre line y 88: deck ≈ 85…91 incl. outline)
  const d = 'M67 82.2Q68.6 88 76 88H164Q171.4 88 173 82.2';
  s += limb(d, 3.6, P.board, P.ink, 1.6);
  s += line('M80 87.1H160', P.boardHi, 1, ' opacity="0.9"');
  return s;
}
function body(frame, lean) {
  const look = frame === 'left' ? -1 : frame === 'right' ? 1 : 0;
  const kind = frame === 'idle' || frame === 'left' || frame === 'right' ? 'normal' : frame;
  const L = frame === 'oops' ? 13 : frame === 'cheer' ? 11 : 10;
  let b = spikes(L, -lean * 2.2) + mask() + bandana() + eyes(kind, look) + cheeks(look) + nose(look) + mouth(kind, look);
  if (frame === 'compass') {
    b += line('M111 74Q120 80 129 74', P.ink, 1.3);
    b += `<circle cx="120" cy="80.5" r="7" fill="#fff3b0" opacity="0.55" filter="url(#${PFX}glow)"/>`;
    b += shape(circ(120, 80.5, 4.6), P.brass, P.brassLine, { sw: 1.6 });
    b += dot(120, 80.5, 2.5, P.dial);
    b += `<path d="M120 77.9L121 80.5H119Z" fill="${P.needle}"/><path d="M120 83.1L121 80.5H119Z" fill="${P.needleShade}" opacity="0.5"/>`;
  }
  return lean ? `<g transform="rotate(${lean} ${PIVOT[0]} ${PIVOT[1]})">${b}</g>` : b;
}
function pip(frame) {
  PFX = 'p' + frame.slice(0, 3); _id = 0;
  const lean = frame === 'left' ? -3.5 : frame === 'right' ? 3.5 : 0;
  const defs = `<filter id="${PFX}glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="2"/></filter>`;
  let s = poles() + board() + feet() + body(frame, lean) + arms();
  if (frame === 'left') s += line('M168 60H178M171 68H182M168 76H176', P.ink, 2, ' opacity="0.35"');
  if (frame === 'right') s += line('M72 60H62M69 68H58M72 76H64', P.ink, 2, ' opacity="0.35"');
  if (frame === 'cheer') s += sparkle(80, 46, 6.5, '#ffffff', P.ink, 1.3) + sparkle(163, 62, 4.8, '#fff3a6', P.ink, 1.2) + sparkle(74, 70, 3.6, '#fff3a6', P.ink, 1);
  if (frame === 'oops') {
    s += line('M82 40L76 35M80 52L73 52M158 40L164 35M160 52L167 52', P.ink, 2);
    s += shape('M152 52Q155 57 155 59.5Q155 62.5 152 62.5Q149 62.5 149 59.5Q149 57 152 52Z', '#bfeaff', '#3a7ca8', { sw: 1.4, hi: ell(151, 59, 0.9, 1.4), hiOp: 1 });
  }
  s += sail(); // sail on top: identical in every frame
  return svg(240, 100, s, defs);
}

// ================================================================= BALL (beach ball)
function ballArt(cx, cy, R, sw) {
  // R = fill radius; outer edge = R + sw/2
  const id = nid();
  const pr = (a, r) => `${f(cx + Math.cos(a * D) * r)} ${f(cy + Math.sin(a * D) * r)}`;
  const cols = [P.bRed, P.bWhite, P.bYellow, P.bWhite, P.bBlue, P.bWhite];
  let w = '';
  for (let k = 0; k < 6; k++) {
    const a0 = -100 + k * 60, a1 = a0 + 60;
    w += `<path d="M${f(cx)} ${f(cy)}Q${pr(a0 - 22, R * 0.62)} ${pr(a0, R + 4)}L${pr(a1, R + 4)}Q${pr(a1 - 22, R * 0.62)} ${f(cx)} ${f(cy)}Z" fill="${cols[k]}"/>`;
  }
  let s = `<clipPath id="${id}"><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R)}"/></clipPath>`;
  s += `<g clip-path="url(#${id})">${w}`;
  // seams
  for (let k = 0; k < 6; k++) {
    const a0 = -100 + k * 60;
    s += line(`M${f(cx)} ${f(cy)}Q${pr(a0 - 22, R * 0.62)} ${pr(a0, R + 4)}`, P.ink, f(sw * 0.32), ' opacity="0.35"');
  }
  // one-step shade (lower right) + highlight
  s += `<path d="M${f(cx - R - 4)} ${f(cy - R - 4)}H${f(cx + R + 4)}V${f(cy + R + 4)}H${f(cx - R - 4)}Z${circ(cx - R * 0.2, cy - R * 0.22, R * 1.02)}" fill="#1a2a50" opacity="0.2" fill-rule="evenodd"/>`;
  s += `<path d="${ell(cx - R * 0.36, cy - R * 0.42, R * 0.3, R * 0.16)}" fill="#ffffff" opacity="0.85" transform="rotate(-35 ${f(cx - R * 0.36)} ${f(cy - R * 0.42)})"/>`;
  s += `</g>`;
  s += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R * 0.2)}" fill="#ffffff" stroke="${P.ink}" stroke-width="${f(sw * 0.4)}"/>`;
  s += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R)}" fill="none" stroke="${P.ink}" stroke-width="${f(sw)}"/>`;
  return s;
}
function ball() {
  PFX = 'b'; _id = 0;
  const defs =
    `<radialGradient id="bhalo" cx="32" cy="32" r="31.5" gradientUnits="userSpaceOnUse">` +
    `<stop offset="0.66" stop-color="${P.halo}" stop-opacity="0.9"/><stop offset="0.82" stop-color="${P.halo}" stop-opacity="0.4"/>` +
    `<stop offset="1" stop-color="${P.halo}" stop-opacity="0"/></radialGradient>`;
  return svg(64, 64, `<circle cx="32" cy="32" r="31.5" fill="url(#bhalo)"/>` + ballArt(32, 32, 21.3, 3.4), defs);
}

// ================================================================= COINS
// face-on coin, centre (cx,cy), outer radius ≈ R (incl. outline)
function coinFace(m, cx, cy, R, sw = 3.6) {
  const r = R - sw / 2;
  let s = shape(circ(cx, cy, r), m.base, m.line, {
    sw,
    shade: `M${f(cx - r - 3)} ${f(cy + r * 0.25)}Q${f(cx)} ${f(cy + r * 1.1)} ${f(cx + r + 3)} ${f(cy - r * 0.3)}V${f(cy + r + 3)}H${f(cx - r - 3)}Z`, shadeFill: m.shade,
    hi: `M${f(cx - r * 0.78)} ${f(cy - r * 0.1)}A${f(r * 0.8)} ${f(r * 0.8)} 0 0 1 ${f(cx + r * 0.1)} ${f(cy - r * 0.78)}L${f(cx + r * 0.05)} ${f(cy - r * 0.62)}A${f(r * 0.64)} ${f(r * 0.64)} 0 0 0 ${f(cx - r * 0.62)} ${f(cy - r * 0.05)}Z`, hiFill: m.hi, hiOp: 0.95,
  });
  // raised rim → inner face
  s += shape(circ(cx, cy, r * 0.7), m.face, m.shade, { sw: f(sw * 0.55) });
  // embossed star: shadow offset + light star
  s += `<path d="${starPath(cx + 0.9, cy + 1.2, r * 0.48, r * 0.21)}" fill="${m.shade}" stroke="${m.shade}" stroke-width="${f(sw * 0.4)}" stroke-linejoin="round"/>`;
  s += `<path d="${starPath(cx, cy, r * 0.48, r * 0.21)}" fill="${m.hi}" stroke="${m.base}" stroke-width="${f(sw * 0.3)}" stroke-linejoin="round"/>`;
  return s;
}
function coinEdge(m, cx, cy, R, sw = 3.6) {
  const r = R - sw / 2, rx = r * 0.4, t = 2.6; // half rim thickness
  let s = '';
  // the rim band (thickness), seen on the right
  const band = `M${f(cx - t)} ${f(cy - r)}H${f(cx + t)}A${f(rx)} ${f(r)} 0 0 1 ${f(cx + t)} ${f(cy + r)}H${f(cx - t)}Z`;
  let ticks = '';
  for (let k = -3; k <= 3; k++) {
    const yy = cy + k * r * 0.26, xx = cx + t + rx * Math.sqrt(1 - (k * 0.26) ** 2);
    ticks += `M${f(xx - 3.2)} ${f(yy)}H${f(xx - 0.6)}`;
  }
  s += shape(band, m.shade, m.line, { sw, inner: line(ticks, m.line, 1, ' opacity="0.45"') });
  s += shape(ell(cx - t, cy, rx, r), m.base, m.line, {
    sw, shade: `M${f(cx - t - rx - 2)} ${f(cy + r * 0.3)}Q${f(cx - t)} ${f(cy + r * 1.1)} ${f(cx - t + rx + 2)} ${f(cy - r * 0.2)}V${f(cy + r + 2)}H${f(cx - t - rx - 2)}Z`, shadeFill: m.shade,
    hi: ell(cx - t - rx * 0.45, cy - r * 0.35, rx * 0.22, r * 0.35), hiFill: m.hi, hiOp: 0.95,
  });
  s += `<path d="${starPath(cx - t, cy, r * 0.48, r * 0.21, 0.36)}" fill="${m.hi}" stroke="${m.shade}" stroke-width="${f(sw * 0.35)}" stroke-linejoin="round"/>`;
  return s;
}
function coin(i, edge) {
  PFX = 'c' + i + (edge ? 'b' : ''); _id = 0;
  const m = P.metals[i];
  let s = `<circle cx="32" cy="32" r="${edge ? 18 : 29}" fill="${m.glow}" opacity="0.32"/>`;
  s += edge ? coinEdge(m, 32, 32, 24) : coinFace(m, 32, 32, 24);
  s += sparkle(edge ? 40 : 46, 14, 5.2, '#ffffff', m.line, 1);
  return svg(64, 64, s);
}
function coinHud() {
  PFX = 'ch'; _id = 0;
  const m = P.metals[0];
  return svg(48, 48, coinFace(m, 24, 25, 20, 3.4) + sparkle(37, 9, 4.6, '#ffffff', m.line, 1));
}

// ================================================================= COMPASS POWER-UP
function compassArt(cx, cy, k = 1) {
  let s = '';
  // loop on top
  s += limb(`M${f(cx - 3.5 * k)} ${f(cy - 15 * k)}Q${f(cx)} ${f(cy - 23 * k)} ${f(cx + 3.5 * k)} ${f(cy - 15 * k)}`, 2.2 * k, P.brass, P.brassLine, 1.4 * k);
  s += shape(circ(cx, cy, 16 * k), P.brass, P.brassLine, {
    sw: 2.8 * k, shade: `M${f(cx - 20 * k)} ${f(cy + 4 * k)}Q${f(cx)} ${f(cy + 22 * k)} ${f(cx + 20 * k)} ${f(cy - 6 * k)}V${f(cy + 20 * k)}H${f(cx - 20 * k)}Z`, shadeFill: P.brassShade,
    hi: ell(cx - 8 * k, cy - 10 * k, 5 * k, 2.4 * k), hiFill: P.brassHi, hiOp: 1,
  });
  s += shape(circ(cx, cy, 11 * k), P.dial, P.brassShade, { sw: 1.8 * k });
  let ticks = '';
  for (let a = 0; a < 360; a += 45) {
    const r0 = (a % 90 ? 8.6 : 7.6) * k, r1 = 10 * k;
    ticks += `M${f(cx + Math.cos(a * D) * r0)} ${f(cy + Math.sin(a * D) * r0)}L${f(cx + Math.cos(a * D) * r1)} ${f(cy + Math.sin(a * D) * r1)}`;
  }
  s += line(ticks, P.brassShade, 1.3 * k);
  // needle, tilted a little (points up-right = north)
  s += `<g transform="rotate(20 ${f(cx)} ${f(cy)})">`;
  s += `<path d="M${f(cx)} ${f(cy - 9 * k)}L${f(cx + 3 * k)} ${f(cy)}L${f(cx - 3 * k)} ${f(cy)}Z" fill="${P.needle}" stroke="${P.needleShade}" stroke-width="${f(1 * k)}" stroke-linejoin="round"/>`;
  s += `<path d="M${f(cx)} ${f(cy + 9 * k)}L${f(cx + 3 * k)} ${f(cy)}L${f(cx - 3 * k)} ${f(cy)}Z" fill="${P.needleW}" stroke="#8592a6" stroke-width="${f(1 * k)}" stroke-linejoin="round"/>`;
  s += `</g>`;
  s += dot(cx, cy, 1.8 * k, P.brassLine) + dot(cx - 0.5 * k, cy - 0.5 * k, 0.7 * k, P.brassHi);
  return s;
}
function compass() {
  PFX = 'm'; _id = 0;
  const defs = `<radialGradient id="mbub" cx="32" cy="34" r="30" gradientUnits="userSpaceOnUse">` +
    `<stop offset="0" stop-color="#ffffff" stop-opacity="0.5"/><stop offset="0.55" stop-color="${P.bubble}" stop-opacity="0.22"/>` +
    `<stop offset="0.85" stop-color="${P.bubble}" stop-opacity="0.3"/><stop offset="1" stop-color="${P.bubble}" stop-opacity="0.65"/></radialGradient>`;
  let s = `<circle cx="32" cy="32" r="29" fill="url(#mbub)"/>`;
  s += compassArt(32, 34);
  s += `<circle cx="32" cy="32" r="29" fill="none" stroke="${P.bubbleLine}" stroke-width="2.2" opacity="0.95"/>`;
  s += `<circle cx="32" cy="32" r="30.2" fill="none" stroke="#2a6e86" stroke-width="0.8" opacity="0.45"/>`;
  s += line('M10 24Q14 12 25 7', '#ffffff', 3.2, ' opacity="0.9"');
  s += dot(50, 49, 2.2, '#ffffff', ' opacity="0.85"');
  s += sparkle(52, 13, 4.5, '#ffffff', P.brassLine, 1);
  return svg(64, 64, s, defs);
}

// ================================================================= HEARTS
function heart(full) {
  PFX = full ? 'h' : 'e'; _id = 0;
  const d = heartPath(24, 25, 19);
  if (full) {
    return svg(48, 48, shape(d, P.heart, P.heartLine, {
      sw: 3.2,
      shade: 'M48 14Q40 38 14 48L48 48Z', shadeFill: P.heartShade,
      hi: ell(15, 15, 4.6, 3), hiOp: 0.85,
    }));
  }
  let s = `<path d="${d}" fill="${P.ink}" fill-opacity="0.35"/>`;
  s += `<path d="${d}" fill="none" stroke="#ffffff" stroke-width="7" stroke-linejoin="round" opacity="0.45"/>`;
  s += `<path d="${d}" fill="none" stroke="${P.heartLine}" stroke-width="3.2" stroke-linejoin="round"/>`;
  s += `<path d="${heartPath(24, 25.6, 13.4)}" fill="none" stroke="${P.heart}" stroke-width="1.8" stroke-linejoin="round" opacity="0.6"/>`;
  return svg(48, 48, s);
}

// ================================================================= WIND HUD (windsock + swirl)
function windHud() {
  PFX = 'w'; _id = 0;
  let s = '';
  s += limb('M7 44V6', 2.4, P.pole, P.ink, 1.4);
  s += dot(7, 5.5, 2.4, P.star, ` stroke="${P.ink}" stroke-width="1.2"`);
  // tapered sock from the pole (x 9) to x 41, drooping slightly
  const d = 'M9 8L41 13.5Q43 17 41 20.5L9 25Z';
  let st = '';
  for (const [x0, x1] of [[16, 23], [30, 36]]) st += `<path d="M${x0} 0H${x1}V40H${x0}Z" fill="${P.sockW}"/>`;
  s += shape(d, P.sock, P.ink, { sw: 2.6, inner: st + `<path d="M0 19L48 18V40H0Z" fill="#000" opacity="0.12"/>` });
  s += shape(ell(9.5, 16.5, 2.6, 8.6), '#c45a1c', P.ink, { sw: 2 });
  s += line('M15 34Q30 29 40 33Q46 36 42 41Q37 43 36 38', '#ffffff', 6, ' opacity="0.9"');
  s += line('M15 34Q30 29 40 33Q46 36 42 41Q37 43 36 38', '#3b6f9a', 3);
  return svg(48, 48, s);
}

// ================================================================= FLAGS (ship's pennant)
// hoist at (4, 8); cloth x 4…92, y 4…44; blowing to the RIGHT
function flagCloth(ph) {
  const N = 24, X0 = 4, X1 = 92;
  const wave = (u) => 5 * u * Math.sin(2 * Math.PI * 1.15 * u - ph);
  const top = (u) => 4 + 5 * u + wave(u);
  const bot = (u) => 44 - 7 * u + wave(u);
  const X = (u) => X0 + (X1 - X0) * u;
  let d = `M${X0} 4`;
  for (let i = 1; i <= N; i++) { const u = i / N; d += `L${f(X(u))} ${f(top(u))}`; }
  const mid1 = (top(1) + bot(1)) / 2;
  d += `L${f(X1 - 12)} ${f(mid1)}L${X1} ${f(bot(1))}`;
  for (let i = N - 1; i >= 0; i--) { const u = i / N; d += `L${f(X(u))} ${f(bot(u))}`; }
  d += 'Z';
  // shade the bands where the cloth turns away (wave slope < 0)
  let shade = '';
  for (let i = 0; i < 44; i++) {
    const u0 = i / 44, u1 = (i + 1) / 44, um = (u0 + u1) / 2;
    const slope = Math.cos(2 * Math.PI * 1.15 * um - ph);
    if (slope < -0.15) shade += `<rect x="${f(X(u0) - 0.1)}" y="0" width="${f((X1 - X0) / 44 + 0.3)}" height="64" fill="${P.tealShade}"/>`;
    if (slope > 0.8) shade += `<rect x="${f(X(u0) - 0.1)}" y="0" width="${f((X1 - X0) / 44 + 0.3)}" height="64" fill="${P.tealHi}" opacity="0.35"/>`;
  }
  // white stripe along the bottom edge
  let stripe = 'M4 37';
  for (let i = 1; i <= N; i++) { const u = i / N; stripe += `L${f(X(u))} ${f(bot(u) - 6 + 1.6 * u)}`; }
  shade += line(stripe, '#ffffff', 3.4, ' opacity="0.95"');
  // hoist sleeve
  shade += `<rect x="0" y="0" width="8.5" height="64" fill="#fff6ec"/><rect x="7.6" y="0" width="1.2" height="64" fill="${P.tealLine}" opacity="0.5"/>`;
  // star near the hoist, following the wave
  const us = 0.26, sy = (top(us) + bot(us)) / 2 - 3;
  const star = `<path d="${starPath(X(us), sy, 9, 4)}" fill="${P.star}" stroke="${P.starLine}" stroke-width="1.8" stroke-linejoin="round"/>`;
  let s = shape(d, P.teal, P.tealLine, { sw: 3, inner: shade + star });
  s += dot(4, 8, 2.2, '#fff6ec', ` stroke="${P.tealLine}" stroke-width="1.4"`) + dot(4, 40, 2.2, '#fff6ec', ` stroke="${P.tealLine}" stroke-width="1.4"`);
  return s;
}
function flag(k) {
  PFX = 'f' + k; _id = 0;
  return svg(96, 64, flagCloth(k ? Math.PI * 0.95 : 0));
}
function flagCalm() {
  PFX = 'fc'; _id = 0;
  // hangs limp down from the hoist: narrow drape along the pole with soft folds
  const d = 'M4 4L20 6Q24 18 22 30Q20 44 24 56Q18 61 11 58Q6 56 4 52Q6 30 4 4Z';
  let inner = `<path d="M13 6Q16 30 15 58L24 58V0Z" fill="${P.tealShade}"/>`;
  inner += line('M4 49Q12 52 22 51', '#ffffff', 3.2);
  inner += `<rect x="0" y="0" width="8.5" height="64" fill="#fff6ec"/>`;
  inner += `<path d="${starPath(13.5, 22, 6.5, 2.9, 0.75)}" fill="${P.star}" stroke="${P.starLine}" stroke-width="1.5" stroke-linejoin="round"/>`;
  let s = shape(d, P.teal, P.tealLine, { sw: 3, inner });
  s += line('M17 34Q16 42 18 50', P.tealLine, 1.3, ' opacity="0.6"');
  s += dot(4, 8, 2.2, '#fff6ec', ` stroke="${P.tealLine}" stroke-width="1.4"`) + dot(4, 40, 2.2, '#fff6ec', ` stroke="${P.tealLine}" stroke-width="1.4"`);
  return svg(96, 64, s);
}

// ================================================================= GUSTY (wind cloud)
const CLOUD = [[30, 42, 15], [47, 31, 19], [64, 37, 16], [22, 50, 10], [44, 50, 13], [66, 50, 12], [76, 46, 8]];
function gustyBody() {
  return blob(CLOUD, P.cloud, P.cloudLine, 1.6, {
    inner: `<path d="M0 46Q48 60 96 44V72H0Z" fill="${P.cloudShade}"/>` + `<path d="${ell(38, 20, 8, 4)}" fill="${P.cloudHi}"/>` + `<path d="${ell(58, 24, 4, 2.2)}" fill="${P.cloudHi}"/>`,
  });
}
function gusty(puff) {
  PFX = puff ? 'gp' : 'gi'; _id = 0;
  let s = gustyBody();
  if (!puff) {
    s += line('M35 40Q39 44 43 40M53 40Q57 44 61 40', P.ink, 2.4);
    s += dot(33, 47, 3.8, P.cloudBlush, ' opacity="0.8"') + dot(63, 47, 3.8, P.cloudBlush, ' opacity="0.8"');
    s += line('M44 47Q48 51 52 47', P.ink, 2);
  } else {
    // squeezed eyes, puffed round cheeks, round "o" mouth on the right, breath curls going right
    s += line('M36 37Q40 41 44 37M54 35L59 38.5L54 41', P.ink, 2.4);
    s += dot(36, 47, 6, P.cloudBlush, ' opacity="0.75"') + dot(64, 46, 7.2, P.cloudBlush, ' opacity="0.75"');
    s += dot(62, 43.5, 2, '#ffffff', ' opacity="0.9"') + dot(34.5, 45, 1.6, '#ffffff', ' opacity="0.9"');
    s += shape(ell(75, 44, 4.6, 5.4), P.mouthIn, P.ink, { sw: 2.2, inner: dot(75, 47.5, 2.6, P.tongue) });
    for (const [y, l, w, x0] of [[31, 12, 2.6, 81], [44, 13, 3, 83], [57, 11, 2.6, 80]]) {
      const _ = 0, x1 = x0 + l;
      const c = `M${x0} ${y}Q${x0 + l * 0.5} ${y - 3} ${x1 - 3} ${y}Q${x1} ${y + 3} ${x1 - 3} ${y + 4.5}Q${x1 - 6} ${y + 4.5} ${x1 - 5} ${y + 2}`;
      s += line(c, P.cloudLine, w + 2.4, ' opacity="0.55"') + line(c, P.breath, w);
    }
  }
  return svg(96, 72, s);
}

// ================================================================= PARTICLES
function sparkleP() {
  PFX = 's'; _id = 0;
  let s = `<circle cx="16" cy="16" r="9" fill="${P.sparkWarm}" opacity="0.28"/>`;
  s += sparkle(16, 16, 15, P.sparkWarm, null, 0, 0.2);
  s += sparkle(16, 16, 10.5, P.spark, null, 0, 0.2);
  s += dot(16, 16, 2.6, '#ffffff');
  return svg(32, 32, s);
}
function puffP() {
  PFX = 'u'; _id = 0;
  let s = blob([[11, 19, 7.5], [17.5, 13, 8.5], [23, 19, 7]], P.sand, P.sandLine, 1.6, {
    inner: `<path d="M0 20Q16 25 32 20L32 32L0 32Z" fill="${P.sandShade}"/>` + `<path d="${ell(15, 10, 3.6, 2)}" fill="#fffbe8"/>`,
  });
  s += dot(5, 26, 1.6, P.sandShade) + dot(27, 8, 1.3, P.sandShade) + dot(27, 27, 1.5, P.sandShade);
  return svg(32, 32, s);
}

// ================================================================= ICON
function icon() {
  PFX = 'i'; _id = 0;
  const defs =
    `<linearGradient id="isky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.sky0}"/><stop offset="1" stop-color="${P.sky1}"/></linearGradient>` +
    `<radialGradient id="ihalo" cx="54" cy="52" r="32" gradientUnits="userSpaceOnUse"><stop offset="0.7" stop-color="#fff" stop-opacity="0.9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>` +
    `<filter id="iglow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="2"/></filter>`;
  let s = `<rect width="256" height="256" fill="url(#isky)"/>`;
  // soft sun + clouds
  s += `<circle cx="132" cy="34" r="24" fill="#fff6c8" opacity="0.55"/><circle cx="132" cy="34" r="14" fill="#fff3b0"/>`;
  s += `<path d="M96 70a8 8 0 0 1 14-5a10 10 0 0 1 18 3a6 6 0 0 1 2 11H98a6 6 0 0 1-2-9Z" fill="#ffffff" opacity="0.8"/>`;
  // sea + horizon
  s += `<rect x="0" y="160" width="256" height="96" fill="${P.sea}"/>`;
  s += line('M18 176H52M180 172H230M90 184H120', P.seaHi, 3, ' opacity="0.8"');
  // tiny ship with the teal flag (left)
  s += `<path d="M10 152H58L52 164H18Z" fill="${P.hull}" stroke="${P.hullLine}" stroke-width="3" stroke-linejoin="round"/>`;
  s += line('M33 152V112', P.hullLine, 3);
  s += `<path d="M35 118Q48 126 35 146Z" fill="#fff8f0" stroke="${P.hullLine}" stroke-width="2.2" stroke-linejoin="round"/>`;
  s += `<path d="M33 112L50 116L45 119.5L50 123L33 121Z" fill="${P.teal}" stroke="${P.tealLine}" stroke-width="1.8" stroke-linejoin="round"/>`;
  s += dot(38.5, 116.8, 1.8, P.star);
  // beach ball (top left) and two coins (top right)
  s += `<circle cx="54" cy="52" r="32" fill="url(#ihalo)"/>`;
  s += ballArt(54, 52, 22, 4.2);
  PFX = 'ic'; _id = 0;
  s += coinFace(P.metals[0], 198, 50, 20, 3.8) + coinFace(P.metals[2], 234, 82, 14, 3.2);
  s += sparkle(214, 30, 6.5, '#ffffff', P.metals[0].line, 1.2);
  // Pip, big, peeking over his sail
  PFX = 'ip'; _id = 0;
  const pipHead = spikes(10) + mask() + bandana() + eyes('normal') + cheeks() + nose() + mouth('normal');
  s += `<g transform="translate(140 132) scale(1.85) translate(-120 -57)">${pipHead}</g>`;
  // the sail across the front (stripes), paws gripping it
  PFX = 'is'; _id = 0;
  const sd = rrect(14, 190, 228, 26, 13);
  let st = '';
  for (let i = 0; i < 12; i++) st += `<rect x="${14 + i * 19}" y="180" width="19.3" height="40" fill="${i % 2 ? P.sailW : P.sail}"/>`;
  st += `<rect x="0" y="208" width="256" height="12" fill="${P.bamboo}"/><rect x="0" y="208" width="256" height="1.6" fill="${P.bambooHi}"/>`;
  s += shape(sd, P.sailW, P.ink, { sw: 4.4, inner: st, hi: rrect(24, 194.5, 208, 3, 1.5), hiOp: 0.75 });
  for (const x of [104, 176]) s += shape(ell(x, 190, 11, 9), P.paw, P.ink, { sw: 3.6, hi: ell(x - 3, 187, 3.6, 2), hiOp: 0.8 });
  s += line('M100 184V194M108 184V194M172 184V194M180 184V194', P.ink, 1.6, ' opacity="0.5"');
  // sand strip
  s += `<path d="M0 232Q128 222 256 234V256H0Z" fill="${P.beach}"/>`;
  return svg(256, 256, s, defs);
}

// ================================================================= WRITE
function write(rel, content) {
  const p = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  if (/<text|<image|<script|href=|@import|font-family/i.test(content)) throw new Error('forbidden element in ' + rel);
  const ids = [...content.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
  if (new Set(ids).size !== ids.length) throw new Error('duplicate id in ' + rel);
  fs.writeFileSync(p, content);
  console.log('wrote', path.relative(process.cwd(), p), content.length + ' B');
}
for (const fr of ['idle', 'left', 'right', 'cheer', 'oops', 'compass']) write(`pip_${fr}.svg`, pip(fr));
write('ball.svg', ball());
for (const i of [0, 1, 2]) { write(`coin_${i}.svg`, coin(i, false)); write(`coin_${i}b.svg`, coin(i, true)); }
write('compass.svg', compass());
write('heart.svg', heart(true));
write('heart_empty.svg', heart(false));
write('coin_hud.svg', coinHud());
write('wind_hud.svg', windHud());
write('flag_0.svg', flag(0));
write('flag_1.svg', flag(1));
write('flag_calm.svg', flagCalm());
write('gusty_idle.svg', gusty(false));
write('gusty_puff.svg', gusty(true));
write('icon.svg', icon());
write('particles/sparkle.svg', sparkleP());
write('particles/puff.svg', puffP());
