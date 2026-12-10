#!/usr/bin/env node
// Environment art generator for Bao's Comet Nursery (original, hand-written SVG; no deps).
// Writes into game/assets/default/:
//   levels/<zone>/sky.svg          960x540  space-weather sky (opaque, cover-fit): gradient, stars, nebula glow, sun/planets/comet
//   levels/<zone>/far.svg          960x360  distant moon hills, domes, towers, spires; base y 360, tileable (parallax 0.2)
//   levels/<zone>/near.svg         960x240  moon rocks, antenna, flag, crystals, rover; base y 240, tileable
//   levels/<zone>/ground.svg       960x120  moon surface from the top line y 10 downwards, craters; tileable
//   levels/palette.json            per zone { skyTop, skyBottom, ground, ink, bar, accent }
//   particles/*.svg                32x32 sprites
// zones: sunny (Sunny Moonbase) | meteor (Meteor Drizzle) | breeze (Solar Breeze) | comet (Comet Snow).
// Contract: docs/DESIGN.md §3, §4, §4b. Usage: node gen.js [assetsDir]
// Rules: 3 px outlines in darker shades (never black), one-step flat shading, gradients only for sky + glows,
// no filters/text/images/scripts. Gold/yellow is reserved for the Golden Sun egg: the sun is pale peach/cream,
// lights are peach or pale cyan. The middle of the screen (x 280..680) stays calm and mid-dark behind the pod.
// It never writes the character / pod files (eggs, bao_*, baby, fairy, gauge, bubble, shells, icon, nest*, vine).
'use strict';
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../game/assets/default'));

// ---------- helpers ----------
const f = n => (Math.round(n * 10) / 10).toString();
const svg = (w, h, body, defs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
  (defs ? `<defs>${defs}</defs>` : '') + body + `</svg>\n`;
function write(rel, text) {
  const p = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, text);
}
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hx = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const toHex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const dk = (h, k = 0.72) => toHex(hx(h).map(v => v * k));                   // darker shade (outlines / shading)
const lt = (h, k = 0.3) => toHex(hx(h).map(v => v + (255 - v) * k));        // lighter tint (highlights)
const mix = (a, b, t) => { const A = hx(a), B = hx(b); return toHex(A.map((v, i) => v * (1 - t) + B[i] * t)); };
// place markup drawn around local (0,0) at x and again at x±W when it crosses a tile edge (r = half-width)
function wrap(x, y, r, markup, W = 960) {
  let out = '';
  for (const dx of [0, -W, W]) {
    const X = x + dx;
    if (X + r < 0 || X - r > W) continue;
    out += `<g transform="translate(${f(X)} ${f(y)})">${markup}</g>`;
  }
  return out;
}
const vgrad = (id, stops) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">` +
  stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('') + `</linearGradient>`;
const radial = (id, color, a0, mid) => `<radialGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity="${a0}"/>` +
  (mid ? `<stop offset="${mid[0]}" stop-color="${color}" stop-opacity="${mid[1]}"/>` : '') +
  `<stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`;
// periodic height: every term has an integer number of periods over W -> seamless
const ridgeY = (W, base, terms) => x => terms.reduce((y, [a, n, ph]) => y - a * Math.sin(Math.PI * 2 * n * x / W + ph), base);
function ridgeFill(W, base, terms, bottom, step = 6) {
  const Y = ridgeY(W, base, terms); let d = '';
  for (let x = -W; x <= 2 * W; x += step) d += (x === -W ? 'M' : 'L') + f(x) + ' ' + f(Y(x));
  return d + `L${2 * W} ${bottom + 10} L${-W} ${bottom + 10} Z`;
}
// a band hugging a ridge: from the ridge line down by `thick` (a frost cap that follows the hills, seamless)
function ridgeBand(W, base, terms, thick, step = 6) {
  const Y = ridgeY(W, base, terms); let d = '', back = '';
  for (let x = -W; x <= 2 * W; x += step) { d += (x === -W ? 'M' : 'L') + f(x) + ' ' + f(Y(x)); back = `L${f(x)} ${f(Y(x) + thick * (0.6 + 0.4 * Math.sin(x / W * Math.PI * 2 * 7)))}` + back; }
  return d + back + 'Z';
}
function ridgeLine(W, base, terms, step = 6) {
  const Y = ridgeY(W, base, terms); let d = '';
  for (let x = -W; x <= 2 * W; x += step) d += (x === -W ? 'M' : 'L') + f(x) + ' ' + f(Y(x));
  return d;
}
// merged blob of circles: outline = slightly bigger circles in a dark shade, then shade, then the lit fill shifted up-left
function blob(circles, fill, o = {}) {
  const sw = o.sw ?? 3, line = o.line || dk(fill, 0.7), shade = o.shade || dk(fill, 0.86);
  const C = (dx, dy, k, dr) => circles.map(([x, y, r]) => `<circle cx="${f(x + dx * r)}" cy="${f(y + dy * r)}" r="${f(Math.max(0.5, r * k + dr))}"/>`).join('');
  let m = `<g fill="${line}">${C(0, 0, 1, sw / 2)}</g><g fill="${shade}">${C(0, 0, 1, -sw / 2)}</g>` +
    `<g fill="${fill}">${C(-0.08, -0.1, 0.86, -sw / 2)}</g>`;
  if (o.hi !== false) { const [x, y, r] = circles.reduce((a, b) => (b[2] > a[2] ? b : a)); m += `<ellipse cx="${f(x - r * 0.36)}" cy="${f(y - r * 0.42)}" rx="${f(r * 0.2)}" ry="${f(r * 0.12)}" fill="${o.hiC || lt(fill, 0.22)}"/>`; }
  return m;
}
const P3 = (fill, line, extra = '') => {
  const m = extra.match(/ ?stroke-width="([\d.]+)"/), w = m ? m[1] : 3;
  return `fill="${fill}" stroke="${line}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"${m ? extra.replace(m[0], '') : extra}`;
};
let UID = 0;
const uid = p => p + (++UID);
// 4-point twinkle star path around (x, y)
const twinkleD = (x, y, R, r = R * 0.22) => `M${f(x)} ${f(y - R)} Q${f(x + r)} ${f(y - r)} ${f(x + R)} ${f(y)} Q${f(x + r)} ${f(y + r)} ${f(x)} ${f(y + R)} Q${f(x - r)} ${f(y + r)} ${f(x - R)} ${f(y)} Q${f(x - r)} ${f(y - r)} ${f(x)} ${f(y - R)} Z`;
// a sleepy, happy face (closed-eye arcs, small smile, rosy cheeks) centred at (x, y), size s ≈ face width / 40
function face(x, y, s, line, cheek) {
  const w = 2.6 * Math.max(0.8, s);
  return `<g fill="none" stroke="${line}" stroke-width="${f(w)}" stroke-linecap="round">` +
    `<path d="M${f(x - 13 * s)} ${f(y - 2 * s)} q${f(4 * s)} ${f(-5 * s)} ${f(8 * s)} 0"/>` +
    `<path d="M${f(x + 5 * s)} ${f(y - 2 * s)} q${f(4 * s)} ${f(-5 * s)} ${f(8 * s)} 0"/>` +
    `<path d="M${f(x - 5 * s)} ${f(y + 5 * s)} q${f(5 * s)} ${f(6 * s)} ${f(10 * s)} 0"/></g>` +
    `<ellipse cx="${f(x - 15 * s)}" cy="${f(y + 5 * s)}" rx="${f(4.5 * s)}" ry="${f(3 * s)}" fill="${cheek}" opacity=".75"/>` +
    `<ellipse cx="${f(x + 15 * s)}" cy="${f(y + 5 * s)}" rx="${f(4.5 * s)}" ry="${f(3 * s)}" fill="${cheek}" opacity=".75"/>`;
}
// a round planet: body + one flat shade (clipped crescent) + highlight + optional craters, ring, face
function planet(defs, o) {
  const { x, y, r, col } = o, line = o.line || dk(col, 0.66), id = uid('pl');
  defs.push(`<clipPath id="${id}"><circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}"/></clipPath>`);
  let back = '', front = '';
  if (o.ring) {
    const rx = r * 1.75, ry = r * 0.42, rc = o.ring, a = o.tilt || -14;
    const arc = (sweep) => `M${f(-rx)} 0 A${f(rx)} ${f(ry)} 0 0 ${sweep} ${f(rx)} 0`;
    const g = (d, wpx, c) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${wpx}" stroke-linecap="round"/>`;
    const ring = sweep => `<g transform="translate(${f(x)} ${f(y)}) rotate(${a})">${g(arc(sweep), f(r * 0.26 + 3), dk(rc, 0.68))}${g(arc(sweep), f(r * 0.26 - 2), rc)}${g(arc(sweep), f(r * 0.06), lt(rc, 0.3))}</g>`;
    back = ring(1); front = ring(0);
  }
  let m = back;
  if (o.glow) m += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 1.9)}" fill="url(#${o.glow})"/>`;
  m += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${col}"/>`;
  m += `<g clip-path="url(#${id})"><circle cx="${f(x + r * 0.42)}" cy="${f(y + r * 0.36)}" r="${f(r * 1.02)}" fill="${dk(col, 0.88)}"/>`;
  if (o.bands) for (const [dy, h, c] of o.bands) m += `<rect x="${f(x - r)}" y="${f(y + dy * r)}" width="${f(2 * r)}" height="${f(h * r)}" fill="${c}" opacity=".55"/>`;
  m += `</g>`;
  if (o.craters) for (const [cx, cy, cr] of o.craters) m += `<circle cx="${f(x + cx * r)}" cy="${f(y + cy * r)}" r="${f(cr * r)}" fill="${dk(col, 0.86)}" stroke="${dk(col, 0.76)}" stroke-width="2"/>`;
  m += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="none" stroke="${line}" stroke-width="3"/>`;
  m += `<path d="M${f(x - r * 0.62)} ${f(y - r * 0.38)} Q${f(x - r * 0.5)} ${f(y - r * 0.66)} ${f(x - r * 0.18)} ${f(y - r * 0.72)}" fill="none" stroke="${lt(col, 0.35)}" stroke-width="${f(Math.max(2.5, r * 0.09))}" stroke-linecap="round"/>`;
  if (o.face) m += face(x + (o.fx || 0) * r, y + (o.fy || 0.05) * r, r / 40, dk(col, 0.5), o.cheek || '#f3a2b4');
  return m + front;
}

// ---------- palettes ----------
// skyTop/skyBottom: sky gradient (also the renderer's fallback fill); ground: fill below the ground tile;
// bar: HUD card colour (light); ink: HUD text on the bar (dark, never pure black); accent: progress bar / highlights.
const PALETTE = {
  sunny:  { skyTop: '#2f2c5e', skyBottom: '#8a76a8', ground: '#7a7090', ink: '#2e2848', bar: '#f6f1fb', accent: '#f3b49c' },
  meteor: { skyTop: '#121c3e', skyBottom: '#3b5486', ground: '#52607c', ink: '#1c2748', bar: '#eef3fc', accent: '#8ccff0' },
  breeze: { skyTop: '#26193a', skyBottom: '#2f5f66', ground: '#664a62', ink: '#2a1f38', bar: '#f1fbf7', accent: '#78dcbc' },
  comet:  { skyTop: '#0e1530', skyBottom: '#2b3c62', ground: '#a2b2cc', ink: '#1a2340', bar: '#eef5fd', accent: '#b6e4fb' }
};
// scene colours per zone. haze = atmospheric colour (far things are mixed toward it).
const Z = {
  sunny: { haze: '#7f6d9e', hill: '#5a4e7c', hill2: '#6b5f8c', rock: '#8c82a4', metal: '#b8b2d2', dome: '#c8d4ee', light: '#ffd8c4',
    crystal: '#b9a6e2', flag: '#f09a9a', soil: '#8a809e', soil2: '#7a7090', top: '#a69cba', dust: '#c9c0da', star: 0.5 },
  meteor: { haze: '#3d5486', hill: '#2c3b68', hill2: '#36497a', rock: '#66748f', metal: '#a9b6d0', dome: '#b8d2ee', light: '#c4ecff',
    crystal: '#86b4e8', flag: '#f2a0b8', soil: '#5f6c88', soil2: '#52607c', top: '#7f8ca8', dust: '#a8b6d0', star: 1 },
  breeze: { haze: '#3d4e62', hill: '#3a2d50', hill2: '#45385e', rock: '#7a5c76', metal: '#b0bccc', dome: '#bfe6dc', light: '#ffd2c2',
    crystal: '#6ccdb4', flag: '#f0a08a', soil: '#73566e', soil2: '#664a62', top: '#8f7290', dust: '#b49ab4', star: 0.8 },
  comet: { haze: '#304268', hill: '#243258', hill2: '#2d3d66', rock: '#7d8eb0', metal: '#b4c2dc', dome: '#cfe6f6', light: '#c8f0ff',
    crystal: '#a9dcf2', flag: '#b7a4ee', soil: '#b5c3da', soil2: '#a2b2cc', top: '#e6eef8', dust: '#ffffff', star: 1.2, frost: true }
};
const FROST = '#eef4fb', FROSTSH = '#c7d4e6', FROSTLN = '#8fa2c0';

// ======================================================================
// SKY (960x540, opaque). Gradient + nebula glows + stars + the zone's hero object, kept to the sides/top.
// ======================================================================
function stars(R, n, box, col, maxR, calm) {
  let m = '';
  for (let i = 0; i < n; i++) {
    const x = box[0] + R() * (box[2] - box[0]), y = box[1] + R() * (box[3] - box[1]);
    const inMid = x > 280 && x < 680;
    const r = (0.8 + R() * maxR) * (inMid && calm ? 0.7 : 1), a = (0.35 + R() * 0.55) * (inMid && calm ? 0.6 : 1);
    m += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${col}" opacity="${f(a)}"/>`;
  }
  return m;
}
function sky(z) {
  const P = PALETTE[z], zz = Z[z], R = rng(z.length * 31 + 7), defs = [];
  defs.push(vgrad('g', [[0, P.skyTop], [0.6, mix(P.skyTop, P.skyBottom, 0.55)], [1, P.skyBottom]]));
  let b = `<rect width="960" height="540" fill="url(#g)"/>`;
  const neb = (id, c, x, y, rx, ry, a) => { defs.push(radial(id, c, a, [0.5, a * 0.4])); return `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#${id})"/>`; };
  // a calm darker veil band in the middle so pale eggs read (very soft)
  defs.push(`<linearGradient id="veil" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${P.skyTop}" stop-opacity="0"/><stop offset=".29" stop-color="${P.skyTop}" stop-opacity="0"/><stop offset=".5" stop-color="${P.skyTop}" stop-opacity=".22"/><stop offset=".71" stop-color="${P.skyTop}" stop-opacity="0"/><stop offset="1" stop-color="${P.skyTop}" stop-opacity="0"/></linearGradient>`);
  if (z === 'sunny') {
    b += neb('n1', '#e7a9c6', 180, 330, 260, 150, 0.32) + neb('n2', '#b49ae0', 820, 380, 240, 140, 0.28);
    b += stars(R, 70, [0, 0, 960, 330], '#fff4fb', 1.4, true);
    // soft sunbeams fanning from the sun (flat white, fading)
    defs.push(`<linearGradient id="beam" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe8dc" stop-opacity=".18"/><stop offset="1" stop-color="#ffe8dc" stop-opacity="0"/></linearGradient>`);
    for (const [ax, bx, w] of [[600, 380, 50], [700, 560, 70], [820, 760, 60], [900, 950, 50]])
      b += `<path d="M790 150 L${ax} 540 L${ax + w} 540 Z" fill="url(#beam)" opacity=".7"/>`;
    // the friendly sun: pale peach/cream disc with a soft glow and a sleepy smile
    defs.push(radial('sg', '#ffe3d2', 0.55, [0.45, 0.22]));
    b += `<circle cx="790" cy="140" r="170" fill="url(#sg)"/>`;
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + 0.26, r0 = 84, r1 = i % 2 ? 96 : 104; b += `<path d="M${f(790 + Math.cos(a) * r0)} ${f(140 + Math.sin(a) * r0)} L${f(790 + Math.cos(a) * r1)} ${f(140 + Math.sin(a) * r1)}" stroke="#fbe2d4" stroke-width="5" stroke-linecap="round" opacity=".4"/>`; }
    b += planet(defs, { x: 790, y: 140, r: 68, col: '#fde6d8', face: true, cheek: '#f4a7a0', line: '#dba892' });
    // a little lilac moon on the left with craters
    b += planet(defs, { x: 150, y: 120, r: 34, col: '#b7a6d6', craters: [[-0.3, 0.25, 0.16], [0.35, -0.2, 0.12], [0.2, 0.45, 0.1]] });
    b += stars(R, 6, [40, 40, 260, 280], '#ffffff', 1.8);
    for (const [x, y, s] of [[260, 70, 7], [70, 230, 6], [640, 60, 5], [920, 300, 6]]) b += `<path d="${twinkleD(x, y, s)}" fill="#fff4fb" opacity=".8"/>`;
  }
  if (z === 'meteor') {
    b += neb('n1', '#4a6fc2', 200, 220, 300, 180, 0.35) + neb('n2', '#6a5aa8', 800, 160, 220, 150, 0.25);
    b += stars(R, 130, [0, 0, 960, 380], '#e6efff', 1.5, true);
    // gentle meteor shower lines (thin, fading toward the upper-left), mostly at the sides
    defs.push(`<linearGradient id="ml" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#cfe8ff" stop-opacity="0"/><stop offset="1" stop-color="#e6f5ff" stop-opacity=".75"/></linearGradient>`);
    for (const [x, y, L] of [[40, 40, 90], [120, 250, 70], [250, 160, 60], [700, 60, 70], [760, 260, 90], [880, 180, 80], [610, 210, 40], [360, 40, 45], [930, 40, 60]]) {
      b += `<path d="M${x} ${y} L${x + L} ${y + L * 0.62}" stroke="url(#ml)" stroke-width="2.5" stroke-linecap="round"/><circle cx="${x + L}" cy="${f(y + L * 0.62)}" r="2.4" fill="#f2faff"/>`;
    }
    // the ringed planet (lavender-blue, smiling) on the left, a small teal moon on the right
    b += planet(defs, { x: 175, y: 150, r: 62, col: '#8e9ee0', ring: '#d6cdf0', tilt: -16, face: true, cheek: '#e7a2c8',
      bands: [[-0.55, 0.14, '#a8b4ea'], [0.25, 0.12, '#7a88cc']] });
    b += planet(defs, { x: 815, y: 105, r: 24, col: '#7cb8c8', craters: [[-0.3, 0.2, 0.2], [0.3, -0.25, 0.14]] });
    for (const [x, y, s] of [[320, 90, 6], [900, 300, 7], [60, 330, 6], [700, 330, 5]]) b += `<path d="${twinkleD(x, y, s)}" fill="#dff2ff" opacity=".85"/>`;
  }
  if (z === 'breeze') {
    b += neb('n1', '#8a4f8e', 760, 300, 300, 180, 0.3) + neb('n2', '#3f8e8a', 180, 320, 280, 170, 0.3);
    b += stars(R, 100, [0, 0, 960, 360], '#f4f0ff', 1.4, true);
    // aurora curtains: a bright wavy hem with soft rays fading downward; strongest at the sides, faint in the middle
    let AU = 0;
    const curtain = (x0, x1, top, h, amp, k, ph, c, op) => {
      const id = 'au' + (++AU), Y = x => { const t = (x - x0) / (x1 - x0); return top + Math.sin(t * Math.PI * k + ph) * amp + Math.sin(t * 9 + ph) * amp * 0.25; };
      defs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${f(top - amp)}" x2="0" y2="${f(top + amp + h)}"><stop offset="0" stop-color="${c}" stop-opacity="${f(0.5 * op)}"/><stop offset=".3" stop-color="${c}" stop-opacity="${f(0.22 * op)}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient>`);
      let up = '', dn = '';
      for (let x = x0; x <= x1; x += 8) { const y = Y(x); up += (x === x0 ? 'M' : 'L') + f(x) + ' ' + f(y); dn = `L${f(x)} ${f(y + h)}` + dn; }
      let m = `<path d="${up}${dn}Z" fill="url(#${id})"/>`;
      for (let x = x0 + 14; x < x1; x += 22) m += `<path d="M${f(x)} ${f(Y(x) + 4)} L${f(x - 4)} ${f(Y(x) + h * 0.7)}" stroke="url(#${id})" stroke-width="7" stroke-linecap="round" opacity=".8"/>`;
      return m + `<path d="${up}" fill="none" stroke="${lt(c, 0.5)}" stroke-width="3" stroke-opacity="${f(0.5 * op)}" stroke-linecap="round"/>`;
    };
    b += curtain(-40, 320, 70, 170, 24, 3, 0.4, '#6fe0bc', 1);
    b += curtain(0, 250, 130, 130, 16, 2, 1.7, '#b69ae6', 0.8);
    // (no middle curtain: its hard ends read as a dark panel behind Bao — visual QA P2-7)
    b += curtain(640, 1000, 80, 180, 26, 3, 2.9, '#6fe0bc', 1);
    b += curtain(700, 960, 150, 120, 14, 2, 0.6, '#b69ae6', 0.8);
    b += planet(defs, { x: 845, y: 86, r: 30, col: '#7fc6b8', face: true, cheek: '#f0a6b6', craters: [] });
    b += planet(defs, { x: 110, y: 58, r: 16, col: '#c09ac8' });
    for (const [x, y, s] of [[380, 40, 6], [560, 90, 5], [60, 260, 7], [920, 250, 6]]) b += `<path d="${twinkleD(x, y, s)}" fill="#e8fff6" opacity=".8"/>`;
  }
  if (z === 'comet') {
    b += neb('n1', '#3c5a9a', 300, 200, 320, 200, 0.3) + neb('n2', '#5a4c8e', 760, 340, 240, 150, 0.22);
    b += stars(R, 170, [0, 0, 960, 400], '#eaf4ff', 1.6, true);
    // the big friendly comet: head upper-right, a long soft tail sweeping to the upper-left (above the pod)
    defs.push(`<linearGradient id="tail" x1="1" y1="0.5" x2="0" y2="0.5"><stop offset="0" stop-color="#e6f7ff" stop-opacity=".9"/><stop offset=".4" stop-color="#a6d8f2" stop-opacity=".45"/><stop offset="1" stop-color="#a6d8f2" stop-opacity="0"/></linearGradient>`);
    defs.push(`<linearGradient id="tail2" x1="1" y1="0.5" x2="0" y2="0.5"><stop offset="0" stop-color="#c9b8f2" stop-opacity=".7"/><stop offset=".7" stop-color="#c9b8f2" stop-opacity="0"/><stop offset="1" stop-color="#c9b8f2" stop-opacity="0"/></linearGradient>`);
    b += `<g transform="translate(790 150) rotate(-166)">`;
    // soft edges: several nested wedges, each faint, so the tail glows instead of looking cut out
    for (const k of [1, 0.75, 0.5]) b += `<path d="M0 ${f(-30 * k)} Q200 ${f(-30 - 60 * k)} 440 ${f(-60 - 36 * k)} Q240 ${f(-40 + 6 * (1 - k))} 0 ${f(30 * k)} Z" fill="url(#tail2)" opacity=".45"/>`;
    for (const k of [1, 0.7, 0.42, 0.2]) b += `<path d="M0 ${f(-28 * k)} Q260 ${f(-50 * k)} ${f(700 - 120 * (1 - k))} ${f(-10 * k)} Q280 ${f(14 * k)} 0 ${f(28 * k)} Z" fill="url(#tail)" opacity=".38"/>`;
    b += `<path d="M10 -6 Q200 -14 460 0" fill="none" stroke="url(#tail)" stroke-width="3" stroke-linecap="round" opacity=".7"/></g>`;
    defs.push(radial('cg', '#e4f6ff', 0.75, [0.4, 0.3]));
    b += `<circle cx="790" cy="150" r="80" fill="url(#cg)"/>`;
    b += planet(defs, { x: 790, y: 150, r: 34, col: '#e6f4fc', face: true, cheek: '#f0a8c0' });
    // a frosty little moon low on the left
    b += planet(defs, { x: 130, y: 210, r: 38, col: '#a9b9da', craters: [[-0.35, -0.1, 0.18], [0.3, 0.3, 0.15], [0.25, -0.4, 0.1]] });
    for (const [x, y, s] of [[230, 60, 7], [60, 90, 6], [900, 300, 7], [640, 260, 5], [420, 30, 5]]) b += `<path d="${twinkleD(x, y, s)}" fill="#e2f6ff" opacity=".85"/>`;
  }
  b += `<rect width="960" height="540" fill="url(#veil)"/>`;
  return svg(960, 540, b, defs.join(''));
}

// ======================================================================
// FAR (960x360, base y 360, tileable). Atmospheric: everything mixed toward the haze colour.
// Busy items in x 0..280 and 680..960; the middle has only low hills.
// ======================================================================
function dome(o, zz) {
  const { w } = o, h = w * 0.55, gl = o.glass || zz.dome, base = o.base || zz.metal;
  let m = `<path d="M${f(-w / 2)} 0 A${f(w / 2)} ${f(h)} 0 0 1 ${f(w / 2)} 0 Z" fill="${gl}" fill-opacity=".85" stroke="${dk(base, 0.62)}" stroke-width="3"/>`;
  // glass ribs
  m += `<path d="M0 ${f(-h)} L0 0 M${f(-w * 0.3)} ${f(-h * 0.8)} Q${f(-w * 0.2)} ${f(-h * 0.4)} ${f(-w * 0.26)} 0 M${f(w * 0.3)} ${f(-h * 0.8)} Q${f(w * 0.2)} ${f(-h * 0.4)} ${f(w * 0.26)} 0 M${f(-w * 0.47)} ${f(-h * 0.35)} Q0 ${f(-h * 0.5)} ${f(w * 0.47)} ${f(-h * 0.35)}" fill="none" stroke="${dk(gl, 0.78)}" stroke-width="2" opacity=".7"/>`;
  // a lit window and a glint
  m += `<ellipse cx="${f(w * 0.1)}" cy="${f(-h * 0.18)}" rx="${f(w * 0.08)}" ry="${f(w * 0.06)}" fill="${zz.light}"/>`;
  m += `<ellipse cx="${f(-w * 0.14)}" cy="${f(-h * 0.2)}" rx="${f(w * 0.06)}" ry="${f(w * 0.05)}" fill="${zz.light}" opacity=".85"/>`;
  m += `<path d="M${f(-w * 0.3)} ${f(-h * 0.62)} Q${f(-w * 0.18)} ${f(-h * 0.86)} ${f(-w * 0.02)} ${f(-h * 0.92)}" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity=".7"/>`;
  // base ring
  m += `<rect x="${f(-w / 2 - 6)}" y="-6" width="${f(w + 12)}" height="10" rx="5" ${P3(base, dk(base, 0.62), ' stroke-width="2.5"')}/>`;
  if (zz.frost) m += `<path d="M${f(-w * 0.36)} ${f(-h * 0.7)} A${f(w / 2)} ${f(h)} 0 0 1 ${f(w * 0.36)} ${f(-h * 0.7)} Q0 ${f(-h * 0.84)} ${f(-w * 0.36)} ${f(-h * 0.7)} Z" fill="${FROST}" opacity=".9"/>`;
  return m;
}
function tower(o, zz) {
  const { h } = o, c = o.col || zz.metal, ln = dk(c, 0.62);
  let m = `<path d="M-10 0 L-3 ${-h} L3 ${-h} L10 0 Z" ${P3(c, ln, ' stroke-width="2.5"')}/>`;
  for (let k = 1; k < 4; k++) m += `<path d="M${f(-10 + 7 * k / 4)} ${f(-h * k / 4)} L${f(10 - 7 * k / 4)} ${f(-h * (k + 1) / 4 + 2)}" stroke="${ln}" stroke-width="1.6" opacity=".7"/>`;
  // dish
  m += `<path d="M-16 ${f(-h + 4)} Q0 ${f(-h + 22)} 16 ${f(-h + 4)} Z" ${P3(lt(c, 0.2), ln, ' stroke-width="2.5"')}/>`;
  m += `<path d="M0 ${f(-h + 10)} L0 ${f(-h - 12)}" stroke="${ln}" stroke-width="2.5"/>`;
  m += `<circle cx="0" cy="${f(-h - 14)}" r="9" fill="url(#lg)"/><circle cx="0" cy="${f(-h - 14)}" r="4" ${P3(zz.light, dk(zz.light, 0.7), ' stroke-width="1.8"')}/>`;
  return m;
}
function spire(o) {
  const { w, h, col } = o, ln = dk(col, 0.66);
  let m = `<path d="M${f(-w / 2)} 0 L${f(-w * 0.12)} ${f(-h)} L${f(w * 0.12)} ${f(-h)} L${f(w / 2)} 0 Z" ${P3(col, ln)}/>`;
  m += `<path d="M${f(w * 0.05)} ${f(-h + 4)} L${f(w * 0.12)} ${f(-h)} L${f(w / 2 - 2)} -2 L${f(w * 0.15)} -2 Z" fill="${dk(col, 0.86)}"/>`;
  return m;
}
function far(z) {
  const zz = Z[z], H = 360, defs = [];
  const at = (c, k) => mix(c, zz.haze, k);
  defs.push(radial('lg', zz.light, 0.6, [0.4, 0.25]));
  let b = '';
  // back range (spikier in meteor, mesas in breeze, rolling in sunny, frosted in comet)
  const T1 = { sunny: [[22, 2, 0.6], [10, 5, 1.3], [5, 9, 2.1]], meteor: [[30, 3, 0.2], [16, 7, 1.1], [8, 13, 2.4]],
    breeze: [[26, 2, 1.6], [12, 6, 0.3], [7, 11, 2.0]], comet: [[28, 3, 0.9], [14, 6, 2.2], [6, 15, 0.4]] }[z];
  const T2 = [[12, 3, 2.2], [7, 7, 0.4], [4, 12, 1.0]];
  const c1 = at(zz.hill2, 0.45), c2 = at(zz.hill, 0.2);
  b += `<path d="${ridgeFill(960, 250, T1, H)}" fill="${c1}"/><path d="${ridgeLine(960, 250, T1)}" fill="none" stroke="${dk(c1, 0.82)}" stroke-width="3"/>`;
  if (zz.frost) b += `<path d="${ridgeBand(960, 251.5, T1, 14)}" fill="${mix(FROST, zz.haze, 0.45)}" opacity=".8"/>`;
  // distant craters on the back range
  for (const [x, w] of [[140, 60], [420, 40], [560, 50], [820, 70]]) {
    const y = ridgeY(960, 250, T1)(x) + 30;
    b += wrap(x, y, w, `<ellipse rx="${w / 2}" ry="${f(w * 0.14)}" fill="${dk(c1, 0.88)}"/><path d="M${-w / 2} 0 A${w / 2} ${f(w * 0.14)} 0 0 0 ${w / 2} 0" fill="none" stroke="${lt(c1, 0.12)}" stroke-width="2.5"/>`);
  }
  // side props on the back range
  if (z === 'sunny') {
    for (const [x, w] of [[120, 90], [205, 54], [790, 110], [880, 60]]) b += wrap(x, ridgeY(960, 300, T2)(x) + 6, w, dome({ w, glass: at(zz.dome, 0.25), base: at(zz.metal, 0.25) }, zz));
  }
  if (z === 'meteor') {
    for (const [x, h] of [[90, 120], [860, 150]]) b += wrap(x, ridgeY(960, 300, T2)(x) + 4, 24, tower({ h, col: at(zz.metal, 0.3) }, zz));
    b += wrap(770, ridgeY(960, 300, T2)(770) + 6, 50, dome({ w: 80, glass: at(zz.dome, 0.3), base: at(zz.metal, 0.3) }, zz));
  }
  if (z === 'breeze') {
    for (const [x, w, h] of [[60, 34, 90], [104, 26, 60], [200, 22, 44], [780, 28, 70], [830, 38, 110], [895, 24, 54]]) b += wrap(x, ridgeY(960, 300, T2)(x) + 10, w, spire({ w, h, col: at(zz.crystal, 0.62) }));
    b += wrap(150, ridgeY(960, 300, T2)(150) + 6, 40, dome({ w: 64, glass: at(zz.dome, 0.35), base: at(zz.metal, 0.35) }, zz));
  }
  if (z === 'comet') {
    for (const [x, w, h] of [[70, 36, 110], [130, 28, 70], [810, 42, 130], [880, 30, 80]]) b += wrap(x, ridgeY(960, 300, T2)(x) + 10, w, spire({ w, h, col: at(zz.crystal, 0.35) }) + `<path d="M${f(-w * 0.12)} ${-h} L${f(w * 0.12)} ${-h} L${f(w * 0.2)} ${f(-h * 0.8)} L${f(-w * 0.2)} ${f(-h * 0.8)} Z" fill="${FROST}"/>`);
    b += wrap(210, ridgeY(960, 300, T2)(210) + 6, 50, dome({ w: 76, glass: at(zz.dome, 0.3), base: at(zz.metal, 0.3) }, zz));
  }
  // nearer band
  b += `<path d="${ridgeFill(960, 300, T2, H)}" fill="${c2}"/><path d="${ridgeLine(960, 300, T2)}" fill="none" stroke="${dk(c2, 0.8)}" stroke-width="3"/>`;
  if (zz.frost) b += `<path d="${ridgeBand(960, 301.5, T2, 12)}" fill="${mix(FROST, zz.haze, 0.3)}"/>`;
  // a few pale lit specks (outpost lamps) on the near band at the sides
  for (const x of [60, 230, 740, 910]) b += wrap(x, ridgeY(960, 300, T2)(x) + 16, 6, `<circle r="2.6" fill="${zz.light}" opacity=".8"/>`);
  return svg(960, H, b, defs.join(''));
}

// ======================================================================
// NEAR (960x240, base y 240, tileable): moon rocks, antenna, flag, crystals, rover.
// ======================================================================
function rock(R, w, h, col) {
  const n = 3 + Math.floor(R() * 2), cs = [];
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; cs.push([(t - 0.5) * w * 0.8, -h * (0.35 + 0.25 * Math.sin(t * Math.PI)) + (R() - 0.5) * 4, h * (0.45 + 0.25 * Math.sin(t * Math.PI))]); }
  return blob(cs, col);
}
function crystals(o) {
  const { s = 1, col } = o, ln = dk(col, 0.62);
  let m = '';
  for (const [x, w, h, a] of [[-10, 10, 34, -14], [4, 13, 50, 4], [16, 9, 26, 22]]) {
    const W = w * s, Hh = h * s;
    m += `<g transform="translate(${f(x * s)} 2) rotate(${a})"><path d="M${f(-W / 2)} 0 L${f(-W / 2)} ${f(-Hh * 0.75)} L0 ${f(-Hh)} L${f(W / 2)} ${f(-Hh * 0.75)} L${f(W / 2)} 0 Z" ${P3(col, ln, ' stroke-width="2.5"')}/>` +
      `<path d="M0 ${f(-Hh)} L${f(W / 2)} ${f(-Hh * 0.75)} L${f(W / 2)} 0 L0 0 Z" fill="${dk(col, 0.86)}"/><path d="M${f(-W * 0.2)} ${f(-Hh * 0.65)} L${f(-W * 0.2)} ${f(-Hh * 0.2)}" stroke="${lt(col, 0.45)}" stroke-width="2.5" stroke-linecap="round"/></g>`;
  }
  return m;
}
function flag(o, zz) {
  const h = o.h, c = zz.flag, ln = dk(c, 0.66);
  let m = `<path d="M0 0 L0 ${-h}" stroke="${dk(zz.metal, 0.62)}" stroke-width="7" stroke-linecap="round"/><path d="M0 0 L0 ${-h}" stroke="${zz.metal}" stroke-width="3" stroke-linecap="round"/>`;
  m += `<circle cx="0" cy="${-h - 3}" r="4.5" ${P3(lt(zz.metal, 0.3), dk(zz.metal, 0.62), ' stroke-width="2"')}/>`;
  m += `<path d="M2 ${-h + 2} Q20 ${-h - 4} 38 ${-h + 2} Q52 ${-h + 6} 58 ${-h + 2} L58 ${-h + 34} Q50 ${-h + 38} 38 ${-h + 34} Q20 ${-h + 28} 2 ${-h + 34} Z" ${P3(c, ln)}/>`;
  m += `<path d="M30 ${-h + 8} L58 ${-h + 4} L58 ${-h + 34} Q50 ${-h + 38} 38 ${-h + 34} L30 ${-h + 31} Z" fill="${dk(c, 0.88)}"/>`;
  m += `<path d="${twinkleD(26, -h + 18, 9, 2.6)}" fill="#fff4f2"/>`;
  return m;
}
function antenna(o, zz) {
  const h = o.h, c = zz.metal, ln = dk(c, 0.62);
  let m = `<path d="M-14 0 L0 -10 L14 0 Z" ${P3(dk(c, 0.9), ln, ' stroke-width="2.5"')}/>`;
  m += `<path d="M0 -6 L0 ${-h}" stroke="${ln}" stroke-width="7" stroke-linecap="round"/><path d="M0 -6 L0 ${-h}" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`;
  m += `<g transform="translate(0 ${-h * 0.62}) rotate(-28)"><path d="M-22 -4 Q0 22 22 -4 Z" ${P3(lt(c, 0.2), ln)}/><path d="M0 4 L0 -16" stroke="${ln}" stroke-width="2.5"/><circle cx="0" cy="-18" r="3.5" fill="${ln}"/></g>`;
  m += `<circle cx="0" cy="${-h - 4}" r="16" fill="url(#lg)"/><circle cx="0" cy="${-h - 4}" r="5.5" ${P3(zz.light, dk(zz.light, 0.66), ' stroke-width="2"')}/><circle cx="-1.5" cy="${-h - 5.5}" r="1.6" fill="#ffffff"/>`;
  return m;
}
function rover(o, zz) {
  const c = o.col || '#e6e2f2', ln = dk(c, 0.6), w = '#5d5878';
  let m = '';
  // body
  m += `<path d="M-38 -16 L-34 -44 Q-33 -50 -26 -50 L26 -50 Q34 -50 36 -42 L40 -16 Z" ${P3(c, ln)}/>`;
  m += `<path d="M6 -48 L26 -48 Q32 -48 34 -42 L37 -18 L10 -18 Z" fill="${dk(c, 0.9)}"/>`;
  m += `<rect x="-30" y="-44" width="30" height="16" rx="6" ${P3(zz.dome, dk(zz.dome, 0.62), ' stroke-width="2.5"')}/><path d="M-26 -40 L-18 -40" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" opacity=".8"/>`;
  // camera head with friendly eyes on a neck
  m += `<path d="M24 -50 L24 -66" stroke="${ln}" stroke-width="5" stroke-linecap="round"/>`;
  m += `<rect x="12" y="-82" width="30" height="18" rx="8" ${P3(c, ln, ' stroke-width="2.5"')}/>`;
  m += `<circle cx="22" cy="-73" r="4" fill="${w}"/><circle cx="33" cy="-73" r="4" fill="${w}"/><circle cx="21" cy="-74.5" r="1.4" fill="#ffffff"/><circle cx="32" cy="-74.5" r="1.4" fill="#ffffff"/>`;
  // little solar panel
  m += `<path d="M-30 -50 L-36 -64 L-6 -64 L-10 -50 Z" ${P3('#7f8fc4', '#4f5c8c', ' stroke-width="2.5"')}/><path d="M-21 -64 L-20 -50" stroke="#4f5c8c" stroke-width="1.6"/>`;
  // wheels
  for (const x of [-26, 0, 26]) m += `<circle cx="${x}" cy="-9" r="10" ${P3(w, dk(w, 0.66))}/><circle cx="${x}" cy="-9" r="4" fill="${lt(w, 0.35)}"/>`;
  return m;
}
function near(z) {
  const zz = Z[z], H = 240, defs = [];
  defs.push(radial('lg', zz.light, 0.75, [0.35, 0.3]));
  let b = '';
  // low rubble band along the whole width (calm, darker), tileable
  const band = mix(zz.rock, PALETTE[z].skyTop, 0.35);
  const base = []; { const Q = rng(5 + z.length); for (let x = 0; x < 960; x += 46) base.push([x + Q() * 16, H - 6 - Q() * 10, 18 + Q() * 12 + ((x > 280 && x < 680) ? 0 : 8)]); }
  const bump = base.flatMap(([x, y, r]) => [[x, y, r], [x - 960, y, r], [x + 960, y, r]]);
  b += blob(bump, band, { hi: false });
  if (zz.frost) b += bump.map(([x, y, r]) => `<path d="M${f(x - r * 0.75)} ${f(y - r * 0.55)} Q${f(x)} ${f(y - r * 1.18)} ${f(x + r * 0.75)} ${f(y - r * 0.55)} Q${f(x)} ${f(y - r * 0.72)} ${f(x - r * 0.75)} ${f(y - r * 0.55)} Z" fill="${mix(FROST, band, 0.2)}"/>`).join('');
  // side set-pieces per zone (side picked per zone so the zones differ)
  const R = rng(99 + z.length * 7);
  const set = {
    sunny: () => wrap(130, H - 2, 60, rover({}, zz)) + wrap(840, H - 2, 30, flag({ h: 120 }, zz)) + wrap(760, H - 4, 30, antenna({ h: 90 }, zz)),
    meteor: () => wrap(820, H - 2, 60, rover({ col: '#dfe6f6' }, zz)) + wrap(120, H - 4, 30, antenna({ h: 130 }, zz)) + wrap(200, H - 2, 30, crystals({ s: 1.1, col: zz.crystal })),
    breeze: () => wrap(110, H - 2, 40, crystals({ s: 1.6, col: zz.crystal })) + wrap(190, H - 2, 30, crystals({ s: 1.0, col: '#a99ae0' })) + wrap(850, H - 4, 30, antenna({ h: 110 }, zz)) + wrap(760, H - 2, 30, flag({ h: 100 }, zz)),
    comet: () => wrap(150, H - 2, 30, flag({ h: 120 }, zz)) + wrap(830, H - 2, 60, rover({ col: '#eef2fa' }, zz)) + wrap(60, H - 2, 30, crystals({ s: 1.3, col: zz.crystal })) + wrap(920, H - 2, 30, crystals({ s: 0.9, col: zz.crystal }))
  }[z];
  // rocks: bigger at the sides, small and low in the middle
  for (const [x, w, h] of [[40, 70, 40], [250, 56, 30], [330, 30, 14], [470, 26, 12], [600, 34, 15], [700, 60, 30], [940, 66, 36]]) {
    b += wrap(x, H - 2, w / 2 + 6, rock(R, w, h, zz.rock));
    if (zz.frost) b += wrap(x, H - 2 - h * 0.78, w / 2, `<ellipse rx="${f(w * 0.3)}" ry="${f(h * 0.14)}" fill="${FROST}"/>`);
  }
  b += set();
  // small crystal sprouts / pebbles
  for (const x of [290, 420, 560, 660]) b += wrap(x, H - 3, 10, `<ellipse rx="7" ry="4.5" ${P3(zz.rock, dk(zz.rock, 0.66), ' stroke-width="2"')}/>`);
  for (const x of [380, 520]) b += wrap(x, H - 4, 12, crystals({ s: 0.4, col: mix(zz.crystal, zz.rock, 0.35) }));
  return svg(960, H, b, defs.join(''));
}

// ======================================================================
// GROUND (960x120, top line y 10, tileable): moon dust, craters, pebbles; comet = frosted with stardust.
// ======================================================================
function crater(w, col) {
  const h = w * 0.32;
  return `<ellipse rx="${f(w / 2 + 3)}" ry="${f(h / 2 + 2)}" fill="${lt(col, 0.18)}" stroke="${dk(col, 0.7)}" stroke-width="2.5"/>` +
    `<ellipse cy="${f(h * 0.06)}" rx="${f(w / 2 - 4)}" ry="${f(h / 2 - 3)}" fill="${dk(col, 0.84)}"/>` +
    `<path d="M${f(-w / 2 + 6)} ${f(h * 0.12)} A${f(w / 2 - 6)} ${f(h / 2 - 4)} 0 0 0 ${f(w / 2 - 6)} ${f(h * 0.12)}" fill="none" stroke="${dk(col, 0.74)}" stroke-width="2"/>`;
}
function ground(z) {
  const zz = Z[z], H = 120, T = [[3, 4, 0.3], [2, 9, 1.7], [1.2, 15, 0.8]];
  let b = '';
  b += `<path d="${ridgeFill(960, 12, T, H)}" fill="${zz.soil}"/>`;
  b += `<path d="${ridgeFill(960, 12, T, 26)}" fill="${zz.top}"/>`;
  b += `<path d="${ridgeFill(960, 32, [[3, 6, 1.1], [2, 11, 0.2]], H)}" fill="${zz.frost ? lt(zz.soil, 0.25) : zz.soil}"/>`;
  b += `<path d="${ridgeFill(960, 72, [[4, 5, 2.1], [2, 13, 0.7]], H)}" fill="${zz.soil2}"/>`;
  b += `<path d="${ridgeLine(960, 12, T)}" fill="none" stroke="${zz.frost ? FROSTLN : dk(zz.top, 0.66)}" stroke-width="3" stroke-linejoin="round"/>`;
  const R = rng(55 + z.length * 13);
  // craters
  for (const [x, y, w] of [[90, 52, 90], [300, 84, 60], [470, 48, 44], [640, 90, 80], [820, 58, 70], [930, 100, 40], [210, 104, 36]])
    b += wrap(x, y, w / 2 + 4, crater(w, y > 70 ? zz.soil2 : zz.soil));
  // pebbles
  for (let i = 0; i < 18; i++) {
    const x = (i + 0.3 + R() * 0.4) * (960 / 18), y = 30 + R() * 80, r = 2.5 + R() * 3.5, c = mix(zz.soil, zz.rock, 0.6);
    b += wrap(x, y, r + 3, `<ellipse rx="${f(r * 1.3)}" ry="${f(r)}" ${P3(c, dk(c, 0.7), ' stroke-width="2"')}/><ellipse cx="${f(-r * 0.4)}" cy="${f(-r * 0.35)}" rx="${f(r * 0.4)}" ry="${f(r * 0.22)}" fill="${lt(c, 0.3)}"/>`);
  }
  // dust specks / stardust sparkles
  for (let i = 0; i < 34; i++) {
    const x = (i + R()) * (960 / 34), y = 22 + R() * 90;
    b += wrap(x, y, 6, zz.frost && i % 3 === 0 ? `<path d="${twinkleD(0, 0, 4.5)}" fill="#ffffff" opacity=".9"/>` : `<circle r="${f(1.2 + R() * 1.4)}" fill="${zz.dust}" opacity="${zz.frost ? 0.9 : 0.55}"/>`);
  }
  // little bumps / frost lumps along the top line
  const Y = ridgeY(960, 12, T);
  for (let i = 0; i < 16; i++) {
    const x = (i + 0.2 + R() * 0.6) * 60, w = 10 + R() * 8;
    b += wrap(x, Y(x) + 2, w + 3, zz.frost ? `<path d="M${f(-w)} 2 Q${f(-w * 0.7)} -7 0 -7 Q${f(w * 0.7)} -7 ${f(w)} 2 Z" fill="${FROST}" stroke="${FROSTLN}" stroke-width="2.5"/>`
      : `<path d="M${f(-w)} 2 Q${f(-w * 0.6)} -6 0 -6 Q${f(w * 0.6)} -6 ${f(w)} 2 Z" ${P3(zz.top, dk(zz.top, 0.66), ' stroke-width="2.5"')}/>`);
  }
  return svg(960, H, b);
}

// ======================================================================
// PARTICLES (32x32). Thinner (2 px) outlines at this tiny size.
// ======================================================================
function star5(cx, cy, R, r) { let d = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r : R; d += (i ? 'L' : 'M') + f(cx + Math.cos(a) * q) + ' ' + f(cy + Math.sin(a) * q); } return d + 'Z'; }
const PARTS = {
  sparkle: [`<path d="M16 2 Q18 14 30 16 Q18 18 16 30 Q14 18 2 16 Q14 14 16 2 Z" fill="#ffffff" stroke="#bcc6ec" stroke-width="2" stroke-linejoin="round"/><circle cx="16" cy="16" r="2.5" fill="#eef2ff"/>`],
  star: [`<path d="${star5(16, 17, 14, 6)}" fill="#f6f2ff" stroke="#a99ad6" stroke-width="2" stroke-linejoin="round"/><path d="${star5(14.5, 15.5, 6, 2.6)}" fill="#ffffff"/>`],
  glow: [`<circle cx="16" cy="16" r="16" fill="url(#g)"/>`, radial('g', '#ffffff', 1, [0.35, 0.55])],
  puff: [`<g fill="#b9c0dc"><circle cx="11" cy="17" r="8"/><circle cx="20" cy="13" r="9"/><circle cx="22" cy="21" r="7"/></g><g fill="#eef0fa"><circle cx="11" cy="17" r="6"/><circle cx="20" cy="13" r="7"/><circle cx="22" cy="21" r="5"/></g><circle cx="17" cy="10" r="2" fill="#ffffff"/>`],
  shellbit: [`<path d="M5 22 L9 8 L14 13 L19 5 L23 12 L28 9 L26 24 Q16 29 5 22 Z" fill="#f8ebc6" stroke="#bf9a58" stroke-width="2" stroke-linejoin="round"/><path d="M19 24 Q25 22 26 15 L26 24 Q22 26 19 24 Z" fill="#ecd29a"/><path d="M9 18 L12 12" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>`],
  heart: [`<path d="M16 28 Q3 19 3 11 Q3 4 10 4 Q14 4 16 9 Q18 4 22 4 Q29 4 29 11 Q29 19 16 28 Z" fill="#f2849c" stroke="#b9506a" stroke-width="2" stroke-linejoin="round"/><path d="M16 28 Q24 21 27 14 Q27 20 16 28 Z" fill="#dc6e88"/><ellipse cx="10" cy="10" rx="3" ry="2" fill="#fbc6d2"/>`],
  streak: [`<path d="M2 20 Q12 10 22 16 Q28 20 30 13" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity=".9"/><path d="M6 26 Q14 21 20 24" fill="none" stroke="#e6f4ff" stroke-width="2" stroke-linecap="round" opacity=".6"/>`],
  // tiny friendly shooting star: head lower-right, tail fading to the upper-left
  meteor: [`<path d="M3 5 L22 20 L26 25 L20 23 Z" fill="url(#t)"/><path d="M6 6 L22 21" stroke="url(#t)" stroke-width="2" stroke-linecap="round"/><circle cx="24" cy="24" r="6" fill="#dff6ff" stroke="#7fb8d8" stroke-width="2"/><circle cx="22.5" cy="22.5" r="2" fill="#ffffff"/>`,
    `<linearGradient id="t" x1="1" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#bfe8ff" stop-opacity=".95"/><stop offset="1" stop-color="#bfe8ff" stop-opacity="0"/></linearGradient>`],
  stardust: [`<circle cx="16" cy="16" r="13" fill="#dceaff" opacity=".25"/><circle cx="16" cy="16" r="8" fill="#f2f7ff" stroke="#a8bce0" stroke-width="2"/><circle cx="18.5" cy="18.5" r="3.5" fill="#dde8f8"/><circle cx="13.5" cy="13.5" r="2" fill="#ffffff"/>`],
  ribbon: [`<path d="M2 18 Q9 8 16 15 Q23 22 30 12 L30 18 Q23 28 16 21 Q9 14 2 24 Z" fill="#7fe0c0" fill-opacity=".85" stroke="#3f9c86" stroke-width="2" stroke-linejoin="round"/><path d="M4 18 Q9 12 15 16" fill="none" stroke="#d2fff0" stroke-width="2" stroke-linecap="round" opacity=".9"/>`],
  twinkle: [`<path d="${twinkleD(16, 16, 14, 3)}" fill="#e2f8ff" stroke="#8ac8e0" stroke-width="2" stroke-linejoin="round"/><circle cx="16" cy="16" r="2.4" fill="#ffffff"/>`]
};

// ---------- write ----------
const ZONES = ['sunny', 'meteor', 'breeze', 'comet'];
for (const old of ['spring', 'summer', 'autumn', 'winter']) fs.rmSync(path.join(OUT, 'levels', old), { recursive: true, force: true });
for (const old of ['petal', 'leafbit', 'firefly', 'snow']) fs.rmSync(path.join(OUT, 'particles', old + '.svg'), { force: true });
for (const z of ZONES) {
  UID = 0;
  write(`levels/${z}/sky.svg`, sky(z));
  write(`levels/${z}/far.svg`, far(z));
  write(`levels/${z}/near.svg`, near(z));
  write(`levels/${z}/ground.svg`, ground(z));
}
write('levels/palette.json', JSON.stringify(PALETTE, null, 2) + '\n');
for (const [k, [body, defs]] of Object.entries(PARTS)) write(`particles/${k}.svg`, svg(32, 32, body, defs || ''));
console.log('environment art written to ' + OUT);
