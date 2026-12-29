#!/usr/bin/env node
// Sudoku Studio — art generator. Every picture is a hand-authored SVG string built here (no external refs,
// no <text>, no <image>, no scripts). Run:  node tools/art/gen.js
// Writes game/assets/default/** and docs/art/palette.json (and checks WCAG AA contrast of the palettes).
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'game', 'assets', 'default');

// ---------- helpers ----------
const f = (n) => +(+n).toFixed(1);                    // compact numbers
function rng(seed) {                                    // mulberry32, so every run gives the same picture
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function svg(w, h, body, defs = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    (defs ? `<defs>${defs}</defs>` : '') + body + `</svg>\n`;
}
const lin = (id, x1, y1, x2, y2, stops) => `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">` +
  stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a < 1 ? ` stop-opacity="${a}"` : ''}/>`).join('') + `</linearGradient>`;
const rad = (id, cx, cy, r, stops, extra = '') => `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}"${extra}>` +
  stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a < 1 ? ` stop-opacity="${a}"` : ''}/>`).join('') + `</radialGradient>`;
const blur = (id, s) => `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${s}"/></filter>`;
const poly = (pts, fill, extra = '') => `<polygon points="${pts.map(p => p.map(f).join(',')).join(' ')}" fill="${fill}"${extra}/>`;
const W = 1600, H = 1000;
// "calm zone": an ellipse over the centre (about 60 % of the picture) where nothing busy is drawn
const inCalm = (x, y, k = 1) => (((x - 800) / (520 * k)) ** 2 + ((y - 500) / (330 * k)) ** 2) < 1;

// ---------- icon (256) ----------
function icon() {
  const defs = lin('ib', 0, 0, 1, 1, [[0, '#FFF4E0'], [1, '#F6BE93']]) +
    lin('it', 0, 0, 0, 1, [[0, '#FFFFFF'], [1, '#FFF3E6']]) +
    lin('ia', 0, 0, 0, 1, [[0, '#7FA8E6'], [1, '#4F7FCF']]) +
    blur('isd', 3);
  let b = `<rect width="256" height="256" rx="58" fill="url(#ib)"/>`;
  b += `<circle cx="60" cy="52" r="90" fill="#FFFFFF" opacity=".28"/>`;
  const x0 = 38, s = 54, g = 9;                      // 3 × 54 + 2 × 9 = 180 → 38…218
  const dots = { 0: 1, 2: 3, 4: 'a', 6: 2, 8: 4 };   // which tiles show dot "digits"
  for (let k = 0; k < 9; k++) {
    const x = x0 + (k % 3) * (s + g), y = x0 + Math.floor(k / 3) * (s + g);
    b += `<rect x="${x + 1}" y="${y + 4}" width="${s}" height="${s}" rx="13" fill="#B86A3E" opacity=".28" filter="url(#isd)"/>`;
    b += `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="13" fill="${dots[k] === 'a' ? 'url(#ia)' : 'url(#it)'}"/>`;
    const cx = x + s / 2, cy = y + s / 2, d = dots[k], ink = '#3C4767', r = 6.5;
    const P = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]] };
    if (d === 'a') b += `<circle cx="${cx}" cy="${cy}" r="9" fill="#FFFFFF"/>`;
    else if (d) for (const [dx, dy] of P[d]) b += `<circle cx="${cx + dx * 13}" cy="${cy + dy * 13}" r="${r}" fill="${ink}"/>`;
  }
  // pencil lying across the lower-right corner
  b += `<g transform="translate(170 196) rotate(-45)">` +
    `<rect x="-6" y="-11" width="88" height="22" rx="4" fill="#5A3B2A" opacity=".25" transform="translate(3 5)"/>` +
    `<rect x="0" y="-11" width="70" height="22" fill="#F2B544"/><rect x="0" y="-11" width="70" height="7" fill="#F7CB6A"/>` +
    `<rect x="62" y="-11" width="12" height="22" fill="#C9CED8"/><rect x="74" y="-11" width="12" height="22" rx="5" fill="#EE8C8C"/>` +
    `<rect x="70" y="-11" width="6" height="22" fill="#C9CED8"/>` +
    `<path d="M0 -11 L-24 0 L0 11 Z" fill="#F3D6B0"/><path d="M-16 -3.7 L-24 0 L-16 3.7 Z" fill="#3C4767"/></g>`;
  return svg(256, 256, b, defs);
}

// ---------- logo (640 × 160, transparent) ----------
function logo() {
  const defs = lin('lp', 0, 0, 0, 1, [[0, '#FFFDF7'], [1, '#F6EBD8']]) + blur('lsd', 5) +
    lin('lt', 0, 0, 0, 1, [[0, '#FFFFFF'], [1, '#FCEFE2']]) + lin('la', 0, 0, 0, 1, [[0, '#86ACE6'], [1, '#5383CF']]);
  let b = `<rect x="58" y="34" width="524" height="100" rx="22" fill="#8A5A3B" opacity=".22" filter="url(#lsd)"/>`;
  b += `<rect x="54" y="26" width="532" height="100" rx="22" fill="url(#lp)"/>`;
  // faint grid ruling on the card
  for (let x = 54 + 38; x < 586; x += 38) b += `<line x1="${x}" y1="34" x2="${x}" y2="118" stroke="#E7D8C1" stroke-width="1"/>`;
  b += `<line x1="62" y1="76" x2="578" y2="76" stroke="#E7D8C1" stroke-width="1"/>`;
  b += `<rect x="54" y="26" width="532" height="100" rx="22" fill="none" stroke="#E3CFB1" stroke-width="2"/>`;
  // tiles on the left (2×2 with dots) and a single accent tile on the right
  const tile = (x, y, s, fill, rot, dotsN) => {
    let t = `<g transform="rotate(${rot} ${x + s / 2} ${y + s / 2})"><rect x="${x + 1}" y="${y + 4}" width="${s}" height="${s}" rx="${s * .24}" fill="#9A5B33" opacity=".3" filter="url(#lsd)"/>` +
      `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${s * .24}" fill="${fill}" stroke="#EAD6BA" stroke-width="1.5"/>`;
    const cx = x + s / 2, cy = y + s / 2, q = s * .22, col = fill === 'url(#la)' ? '#FFFFFF' : '#3C4767';
    const P = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]] };
    for (const [dx, dy] of P[dotsN]) t += `<circle cx="${f(cx + dx * q)}" cy="${f(cy + dy * q)}" r="${f(s * .09)}" fill="${col}"/>`;
    return t + `</g>`;
  };
  b += tile(16, 8, 52, 'url(#lt)', -8, 3) + tile(30, 70, 46, 'url(#la)', 6, 1) + tile(76, 100, 36, 'url(#lt)', -4, 2);
  b += tile(560, 14, 46, 'url(#lt)', 9, 4) + tile(590, 70, 38, 'url(#la)', -7, 2);
  // pencil along the bottom right
  b += `<g transform="translate(420 140) rotate(-6)"><rect x="2" y="-5" width="150" height="16" rx="4" fill="#7A4A2A" opacity=".2" filter="url(#lsd)"/>` +
    `<rect x="0" y="-8" width="120" height="16" fill="#F2B544"/><rect x="0" y="-8" width="120" height="5" fill="#F7CB6A"/>` +
    `<rect x="120" y="-8" width="12" height="16" fill="#C9CED8"/><rect x="130" y="-8" width="14" height="16" rx="5" fill="#EE8C8C"/>` +
    `<path d="M0 -8 L-20 0 L0 8 Z" fill="#F3D6B0"/><path d="M-13 -2.6 L-20 0 L-13 2.6 Z" fill="#3C4767"/></g>`;
  return svg(640, 160, b, defs);
}

// ---------- shared scenery pieces ----------
function paperFibers(r, n, colors) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const x = r() * W, y = r() * H, a = r() * Math.PI, l = 4 + r() * 16, c = colors[Math.floor(r() * colors.length)];
    const op = (inCalm(x, y, .9) ? .10 : .22) * (.5 + r() * .5);
    s += `<path d="M${f(x)} ${f(y)}q${f(Math.cos(a) * l / 2 + (r() - .5) * 4)} ${f(Math.sin(a) * l / 2 + (r() - .5) * 4)} ${f(Math.cos(a) * l)} ${f(Math.sin(a) * l)}" stroke="${c}" stroke-opacity="${op.toFixed(2)}"/>`;
  }
  return `<g fill="none" stroke-width="1.2" stroke-linecap="round">${s}</g>`;
}
function shade(hex, k) {                                 // k < 0 darker, k > 0 lighter
  const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255]
    .map(v => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k));
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
}
// origami pieces (local coords around 0,0, ~ 100 px)
function boat(c) {
  return poly([[-60, 0], [60, 0], [40, 28], [-40, 28]], shade(c, -.12)) + poly([[-60, 0], [0, 0], [-20, 28], [-40, 28]], shade(c, -.25)) +
    poly([[-30, 0], [0, -62], [0, 0]], shade(c, .15)) + poly([[0, -62], [30, 0], [0, 0]], c) + poly([[0, -62], [8, -2], [0, 0]], shade(c, -.1), ' opacity=".5"');
}
function plane(c) {
  return poly([[-70, -6], [70, -30], [-10, 6]], shade(c, .2)) + poly([[-10, 6], [70, -30], [-4, 26]], c) +
    poly([[-10, 6], [-4, 26], [-24, 12]], shade(c, -.25)) + poly([[-70, -6], [-10, 6], [-24, 12]], shade(c, -.1));
}
function pinwheel(c, c2) {
  let s = '';
  for (let k = 0; k < 4; k++) s += `<g transform="rotate(${k * 90})">` + poly([[0, 0], [0, -46], [40, -46]], k % 2 ? c : c2) +
    poly([[0, 0], [40, -46], [22, -8]], shade(k % 2 ? c : c2, -.18)) + `</g>`;
  return s + `<circle r="5" fill="${shade(c, -.35)}"/>`;
}
function crane(c) {                                     // simple folded bird: body diamond, wings, neck, tail
  return poly([[-40, 0], [0, -14], [40, 0], [0, 16]], shade(c, -.15)) +
    poly([[-6, -6], [14, -70], [22, -4]], shade(c, .18)) + poly([[0, -6], [-30, -54], [14, -4]], c) +
    poly([[30, -2], [64, -40], [40, 0]], shade(c, -.05)) + poly([[64, -40], [76, -36], [62, -34]], shade(c, -.3)) +
    poly([[-36, -2], [-70, -30], [-40, 2]], shade(c, -.05));
}
function placed(x, y, rot, sc, inner, opacity = 1, shadow = 'sh') {
  return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)}) scale(${sc})" opacity="${opacity}">` +
    `<g transform="translate(5 9)" opacity=".22" filter="url(#${shadow})" fill="#6B4A2E">${inner.replace(/fill="[^"]+"/g, '')}</g>${inner}</g>`;
}

// ---------- theme: paper ----------
function themePaper() {
  const r = rng(11);
  const defs = lin('pb', 0, 0, .3, 1, [[0, '#FAF3E4'], [.6, '#F4EAD6'], [1, '#EEE1C8']]) +
    rad('psun', .22, .12, .55, [[0, '#FFE6B8', .75], [.5, '#FFEFD2', .3], [1, '#FFF5E4', 0]]) +
    rad('pvig', .5, .5, .75, [[.62, '#000', 0], [1, '#8A6A43', .16]]) + blur('sh', 5) + blur('soft', 30);
  let b = `<rect width="${W}" height="${H}" fill="url(#pb)"/>`;
  b += `<rect width="${W}" height="${H}" fill="url(#psun)"/>`;
  // window light falling across the desk (two very faint soft beams)
  b += `<g filter="url(#soft)" fill="#FFF8EA" opacity=".55"><polygon points="40,-40 300,-40 760,1040 470,1040"/><polygon points="360,-40 470,-40 950,1040 830,1040"/></g>`;
  b += paperFibers(r, 520, ['#B79C74', '#C9B08A', '#9C8462', '#FFFFFF']);
  // speckles
  let sp = '';
  for (let i = 0; i < 260; i++) { const x = r() * W, y = r() * H; sp += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(.6 + r() * 1.1)}" fill="#8F7552" opacity="${(inCalm(x, y) ? .07 : .16).toFixed(2)}"/>`; }
  b += sp;
  // faint printed puzzle-book ruling peeking at the left and right page edges
  let rule = '';
  for (let k = 0; k < 7; k++) { rule += `<line x1="${60 + k * 34}" y1="560" x2="${60 + k * 34}" y2="764" />`; rule += `<line x1="60" y1="${560 + k * 34}" x2="264" y2="${560 + k * 34}" />`; }
  b += `<g stroke="#B59A73" stroke-width="1.3" opacity=".22" transform="rotate(-7 160 660)">${rule}<rect x="60" y="560" width="204" height="204" fill="none" stroke-width="3"/></g>`;
  let rule2 = '';
  for (let k = 0; k < 5; k++) { rule2 += `<line x1="${1380 + k * 36}" y1="240" x2="${1380 + k * 36}" y2="384"/>`; rule2 += `<line x1="1380" y1="${240 + k * 36}" x2="1524" y2="${240 + k * 36}"/>`; }
  b += `<g stroke="#B59A73" stroke-width="1.3" opacity=".2" transform="rotate(9 1450 310)">${rule2}<rect x="1380" y="240" width="144" height="144" fill="none" stroke-width="3"/></g>`;
  // origami scattered round the edges (also top/bottom centre for tall phones, left/right middle for ultrawide)
  b += placed(190, 230, -12, 1.15, crane('#E9A48C'));
  b += placed(1390, 820, 8, 1.2, boat('#9FBCDC'));
  b += placed(1430, 270, 18, .8, pinwheel('#E8C77A', '#F2DDA6'));
  b += placed(230, 880, -18, .9, plane('#A9C6A2'));
  b += placed(700, 85, 10, .55, pinwheel('#A9C6A2', '#CFE0C9'), .85);
  b += placed(930, 930, -6, .7, boat('#E9A48C'), .85);
  b += placed(60, 470, 25, .6, plane('#9FBCDC'), .85);
  b += placed(1545, 560, -20, .62, crane('#E8C77A'), .85);
  // a pencil resting at the lower left
  b += `<g transform="translate(470 905) rotate(-14)" opacity=".9"><rect x="4" y="-4" width="230" height="16" rx="5" fill="#6B4A2E" opacity=".2" filter="url(#sh)"/>` +
    `<rect x="0" y="-9" width="190" height="18" fill="#E9B44E"/><rect x="0" y="-9" width="190" height="6" fill="#F2CB76"/>` +
    `<rect x="190" y="-9" width="14" height="18" fill="#C7CCD6"/><rect x="202" y="-9" width="18" height="18" rx="6" fill="#E59A93"/>` +
    `<path d="M0 -9 L-26 0 L0 9 Z" fill="#F1D9B6"/><path d="M-17 -3 L-26 0 L-17 3 Z" fill="#4A4A55"/></g>`;
  b += `<rect width="${W}" height="${H}" fill="url(#pvig)"/>`;
  return svg(W, H, b, defs);
}

// ---------- theme: sea ----------
function themeSea() {
  const r = rng(22);
  const HZ = 290;
  const defs = lin('ssky', 0, 0, 0, 1, [[0, '#DDF0F1'], [1, '#F3FAF7']]) +
    lin('ssea', 0, 0, 0, 1, [[0, '#A9DCDB'], [.45, '#86C6CF'], [1, '#4F97BD']]) +
    rad('ssun', .78, .05, .5, [[0, '#FFF7DF', .9], [.4, '#FFF6E0', .35], [1, '#FFFFFF', 0]]) +
    lin('sray', 0, 0, 0, 1, [[0, '#FFFFFF', .5], [1, '#FFFFFF', 0]]) +
    rad('svig', .5, .5, .78, [[.6, '#000', 0], [1, '#123E5C', .22]]) + blur('sh', 4) + blur('soft', 22) + blur('mist', 10);
  let b = `<rect width="${W}" height="${HZ + 2}" fill="url(#ssky)"/><rect y="${HZ}" width="${W}" height="${H - HZ}" fill="url(#ssea)"/>`;
  // soft clouds
  const cloud = (x, y, s, o) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#FFFFFF" opacity="${o}" filter="url(#mist)"><ellipse cx="0" cy="0" rx="90" ry="22"/><ellipse cx="-30" cy="-14" rx="40" ry="22"/><ellipse cx="26" cy="-18" rx="46" ry="26"/></g>`;
  b += cloud(260, 200, 1.2, .9) + cloud(1150, 120, 1, .8) + cloud(720, 150, .7, .6) + cloud(1460, 225, .8, .75) + cloud(90, 245, .6, .6);
  // seagulls
  const gull = (x, y, s) => `<path d="M${x - 10 * s} ${y}q${5 * s} ${-6 * s} ${10 * s} 0q${5 * s} ${-6 * s} ${10 * s} 0" fill="none" stroke="#5E7F8E" stroke-width="${2 * s}" stroke-linecap="round" opacity=".55"/>`;
  b += gull(420, 175, 1.4) + gull(470, 200, 1) + gull(1290, 190, 1.2) + gull(860, 60, .9);
  // distant shoreline headlands at the far ends of the horizon
  b += `<path d="M-10 ${HZ} C60 ${HZ - 40} 170 ${HZ - 52} 260 ${HZ - 22} C300 ${HZ - 12} 330 ${HZ - 4} 360 ${HZ} Z" fill="#8DB9B4" opacity=".75"/>`;
  b += `<path d="M1610 ${HZ} C1540 ${HZ - 36} 1430 ${HZ - 44} 1360 ${HZ - 18} C1330 ${HZ - 8} 1300 ${HZ - 2} 1280 ${HZ} Z" fill="#8DB9B4" opacity=".75"/>`;
  // horizon haze line
  b += `<rect y="${HZ - 3}" width="${W}" height="8" fill="#FFFFFF" opacity=".45" filter="url(#mist)"/>`;
  // sailboats along the horizon (edges + two small ones near the top centre for tall phones)
  const sail = (x, s, c = '#FFFFFF') => `<g transform="translate(${x} ${HZ + 2}) scale(${s})">` +
    `<path d="M-22 0 L22 0 L15 9 L-15 9 Z" fill="#3F6E83"/><path d="M-2 -4 L-2 -58 L-26 -4 Z" fill="${c}"/><path d="M2 -4 L2 -50 L20 -4 Z" fill="${shade('#FFFFFF', 0) === c ? '#F4E4CC' : c}"/>` +
    `<rect x="-1.2" y="-60" width="2.4" height="60" fill="#3F6E83"/></g>`;
  b += sail(150, 1, '#FFFFFF') + sail(420, .7, '#F7E2C2') + sail(1210, .85, '#FFFFFF') + sail(1460, 1.1, '#F6D6C8') + sail(680, .45) + sail(930, .38, '#F7E2C2');
  // sun glitter path on the water (under the sun, right side)
  let gl = '';
  for (let i = 0; i < 120; i++) {
    const t = r(), y = HZ + 10 + t * t * 620, spread = 30 + t * 260, x = 1250 + (r() - .5) * 2 * spread - t * 120;
    const w = 8 + r() * 26 * (1 - t * .4);
    gl += `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(1.5 + r() * 2)}" rx="1.5" fill="#FFFFFF" opacity="${(.12 + r() * .35 * (1 - t)).toFixed(2)}"/>`;
  }
  b += gl;
  // gentle wave strokes, sparse in the calm centre
  let wv = '';
  for (let i = 0; i < 170; i++) {
    const y = HZ + 20 + Math.pow(r(), .8) * 700, x = r() * W, k = (y - HZ) / 750, l = 14 + 40 * k;
    if (inCalm(x, y, .95) && r() < .8) continue;
    wv += `<path d="M${f(x)} ${f(y)}q${f(l / 2)} ${f(-4 - 5 * k)} ${f(l)} 0" />`;
  }
  b += `<g fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" opacity=".35">${wv}</g>`;
  // light rays from the high sun (very soft)
  b += `<g filter="url(#soft)" opacity=".5">` +
    [[1180, 1420, 620, 900], [1290, 1380, 1050, 1250], [1050, 1120, 180, 420], [1440, 1520, 1500, 1640]].map(([a, bb, c, d]) =>
      `<polygon points="${a},-20 ${bb},-20 ${d},1020 ${c},1020" fill="url(#sray)"/>`).join('') + `</g>`;
  b += `<rect width="${W}" height="${H}" fill="url(#ssun)"/>`;
  // foreground swell bands at the bottom
  b += `<path d="M0 905 C200 880 330 930 520 905 S860 880 1060 908 S1400 882 1600 902 L1600 1000 L0 1000 Z" fill="#3E86AC" opacity=".55"/>`;
  b += `<path d="M0 905 C200 880 330 930 520 905 S860 880 1060 908 S1400 882 1600 902" fill="none" stroke="#FFFFFF" stroke-width="3" opacity=".35"/>`;
  b += `<path d="M0 955 C240 935 380 975 600 952 S940 930 1140 955 S1440 936 1600 950 L1600 1000 L0 1000 Z" fill="#2F7399" opacity=".55"/>`;
  // sandy corner and a buoy / shells at the bottom corners
  b += `<path d="M-10 1010 L-10 820 C60 830 150 880 250 930 C300 955 340 985 360 1010 Z" fill="#EBD8B3"/>`;
  b += `<path d="M-10 860 C70 870 160 915 250 960" fill="none" stroke="#FFFFFF" stroke-width="4" opacity=".6"/>`;
  b += `<path d="M1610 1010 L1610 860 C1540 872 1470 910 1400 960 C1370 982 1350 1000 1340 1010 Z" fill="#E6D1A9"/>`;
  b += `<g transform="translate(80 935)"><path d="M-20 0 a20 20 0 0 1 40 0 Z" fill="#F2B6A0"/><path d="M0 0 L-12 -14 M0 0 L0 -19 M0 0 L12 -14" stroke="#D9907A" stroke-width="2.5" stroke-linecap="round"/></g>`;
  b += `<g transform="translate(1500 940) rotate(-10)"><path d="M0 -18 C10 -18 18 -6 14 6 C10 16 -10 16 -14 6 C-18 -6 -10 -18 0 -18 Z" fill="#F6E4C8"/><path d="M0 -14 C4 -6 4 6 0 12 M-6 -12 C-8 -4 -7 6 -4 11 M6 -12 C8 -4 7 6 4 11" fill="none" stroke="#D5B98F" stroke-width="2"/></g>`;
  // buoy at the right middle, life ring at the left middle (ultrawide sides)
  b += `<g transform="translate(1530 520)"><ellipse cx="0" cy="26" rx="34" ry="7" fill="#2F7399" opacity=".4"/><path d="M-16 24 L-10 -16 L10 -16 L16 24 Z" fill="#F4F1EA"/><rect x="-14" y="-2" width="28" height="12" fill="#E27769"/><rect x="-3" y="-38" width="6" height="22" fill="#5E7F8E"/><circle cx="0" cy="-40" r="6" fill="#F2C15E"/></g>`;
  b += `<g transform="translate(90 560)" opacity=".95"><ellipse cx="0" cy="6" rx="46" ry="12" fill="#2F7399" opacity=".35"/><ellipse cx="0" cy="0" rx="40" ry="14" fill="none" stroke="#F4F1EA" stroke-width="12"/><path d="M-40 0 a40 14 0 0 1 12 -10 M28 10 a40 14 0 0 0 12 -10" fill="none" stroke="#E27769" stroke-width="12"/></g>`;
  b += `<rect width="${W}" height="${H}" fill="url(#svig)"/>`;
  return svg(W, H, b, defs);
}

// ---------- theme: forest ----------
function fern(x0, y0, ang, len, curl, color, op, r) {
  // stem = quadratic curve; pinnae alternate along it, shrinking to the tip
  const a = ang * Math.PI / 180, ex = x0 + Math.cos(a) * len, ey = y0 + Math.sin(a) * len;
  const nx = -Math.sin(a), ny = Math.cos(a), cx = (x0 + ex) / 2 + nx * curl * len, cy = (y0 + ey) / 2 + ny * curl * len;
  const P = t => [(1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * ex, (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t * t * ey];
  let s = `<path d="M${f(x0)} ${f(y0)}Q${f(cx)} ${f(cy)} ${f(ex)} ${f(ey)}" fill="none" stroke="${color}" stroke-width="${f(len * .012 + 1)}" stroke-linecap="round"/>`;
  const N = 18;
  for (let i = 1; i < N; i++) {
    const t = i / N, [px, py] = P(t), [qx, qy] = P(Math.min(1, t + .01));
    const dir = Math.atan2(qy - py, qx - px);
    for (const side of [-1, 1]) {
      const L = len * .22 * Math.sin(Math.PI * (1 - t) * .9 + .25) * (0.85 + r() * .3), wa = dir + side * (1.05 - t * .3);
      const tx = px + Math.cos(wa) * L, ty = py + Math.sin(wa) * L, w = L * .22;
      const mx = (px + tx) / 2, my = (py + ty) / 2, ox = -Math.sin(wa) * w, oy = Math.cos(wa) * w;
      s += `<path d="M${f(px)} ${f(py)}Q${f(mx + ox)} ${f(my + oy)} ${f(tx)} ${f(ty)}Q${f(mx - ox)} ${f(my - oy)} ${f(px)} ${f(py)}Z"/>`;
    }
  }
  return `<g fill="${color}" opacity="${op}">${s}</g>`;
}
function themeForest() {
  const r = rng(33);
  const defs = lin('fb', 0, 0, 0, 1, [[0, '#4D7E5A'], [.3, '#93BF8E'], [.6, '#C2DDB2'], [1, '#8DB37F']]) +
    rad('fglow', .52, .1, .6, [[0, '#FFF6CF', .75], [.5, '#F4F5C8', .25], [1, '#FFFFFF', 0]]) +
    lin('fray', 0, 0, 0, 1, [[0, '#FFF9DA', .55], [1, '#FFF9DA', 0]]) +
    rad('fvig', .5, .5, .78, [[.6, '#000', 0], [1, '#1F3A24', .28]]) + blur('soft', 24) + blur('haze', 8) + blur('sh', 4);
  let b = `<rect width="${W}" height="${H}" fill="url(#fb)"/>`;
  // distant trunks on the sides (soft, misty)
  let tr = '';
  for (const [x, w, o] of [[70, 46, .35], [210, 28, .25], [330, 18, .18], [1270, 20, .18], [1390, 30, .26], [1530, 50, .36]])
    tr += `<path d="M${x - w / 2} 1000 C${x - w / 2 + 4} 700 ${x - w / 2 - 4} 300 ${x - w / 3} -10 L${x + w / 3} -10 C${x + w / 2 + 4} 300 ${x + w / 2 - 4} 700 ${x + w / 2} 1000 Z" fill="#3E6447" opacity="${o}"/>`;
  b += `<g filter="url(#haze)">${tr}</g>`;
  // light shafts through the canopy
  b += `<g filter="url(#soft)" opacity=".75">` + [[640, 760, 300, 560], [860, 930, 820, 1000], [1000, 1090, 1150, 1330], [460, 520, -60, 120]].map(([a, bb, c, d]) =>
    `<polygon points="${a},0 ${bb},0 ${d},1000 ${c},1000" fill="url(#fray)"/>`).join('') + `</g>`;
  b += `<rect width="${W}" height="${H}" fill="url(#fglow)"/>`;
  // canopy: leaf clusters hanging along the top edge (dense at the corners, thin over the middle)
  const greens = ['#2E5A3B', '#386B45', '#447A4E', '#2A4F35', '#52885A'];
  let can = '';
  for (let i = 0; i < 520; i++) {
    const x = r() * (W + 100) - 50, edge = Math.min(x, W - x) / 800;            // 0 at the sides, 1 in the middle
    const depth = (r() ** 1.6) * (150 - 95 * edge) + (r() < .5 ? 0 : 0);
    const y = -20 + depth, rot = (r() - .5) * 120 + 90, s = 10 + r() * 16;
    can += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(s)}" ry="${f(s * .45)}" transform="rotate(${f(rot)} ${f(x)} ${f(y)})" fill="${greens[Math.floor(r() * greens.length)]}"/>`;
  }
  // side vines dropping from the corners
  for (const [sx, dirx] of [[0, 1], [W, -1]]) for (let i = 0; i < 160; i++) {
    const t = r(), y = t * 560, x = sx + dirx * (r() ** 2) * (130 - t * 70), rot = (r() - .5) * 140, s = 9 + r() * 13;
    can += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(s)}" ry="${f(s * .45)}" transform="rotate(${f(rot)} ${f(x)} ${f(y)})" fill="${greens[Math.floor(r() * greens.length)]}"/>`;
  }
  b += `<g opacity=".95">${can}</g>`;
  // bokeh light spots near the canopy
  let bk = '';
  for (let i = 0; i < 46; i++) { const x = r() * W, y = 40 + r() * 300; if (inCalm(x, y, 1.05)) continue; bk += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(6 + r() * 16)}" fill="#FFF7C8" opacity="${(.12 + r() * .25).toFixed(2)}"/>`; }
  b += `<g filter="url(#haze)">${bk}</g>`;
  // forest floor: soft mossy mounds
  b += `<path d="M0 900 C180 860 340 880 520 915 C700 948 900 940 1080 912 C1260 884 1420 870 1600 895 L1600 1000 L0 1000 Z" fill="#6E9A62" opacity=".75"/>`;
  b += `<path d="M0 950 C220 925 420 960 640 955 C880 950 1100 930 1320 948 C1450 958 1530 952 1600 945 L1600 1000 L0 1000 Z" fill="#567F4D" opacity=".8"/>`;
  // ferns at the corners (and smaller ones bottom-centre for tall phones)
  const fr = rng(34);
  b += fern(40, 1010, -62, 420, .16, '#3F7347', .95, fr) + fern(-10, 980, -38, 360, .22, '#4F8752', .9, fr) + fern(120, 1020, -84, 300, -.12, '#5A9459', .85, fr);
  b += fern(1560, 1010, -118, 420, -.16, '#3F7347', .95, fr) + fern(1610, 975, -142, 360, -.22, '#4F8752', .9, fr) + fern(1480, 1020, -96, 300, .12, '#5A9459', .85, fr);
  b += fern(700, 1015, -100, 160, .1, '#4F8752', .8, fr) + fern(900, 1015, -78, 150, -.1, '#5A9459', .8, fr);
  // mushrooms + pebbles
  const shroom = (x, y, s, c) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-5" y="-22" width="10" height="24" rx="4" fill="#F3EAD6"/><path d="M-22 -18 C-20 -40 20 -40 22 -18 Z" fill="${c}"/><circle cx="-8" cy="-27" r="3" fill="#FFF4E2"/><circle cx="7" cy="-30" r="2.4" fill="#FFF4E2"/></g>`;
  b += shroom(330, 965, 1.3, '#D9785E') + shroom(365, 972, .9, '#E0A15E') + shroom(1250, 962, 1.1, '#D9785E');
  b += `<rect width="${W}" height="${H}" fill="url(#fvig)"/>`;
  return svg(W, H, b, defs);
}

// ---------- theme: night ----------
function themeNight() {
  const r = rng(44);
  const defs = lin('nb', 0, 0, 0, 1, [[0, '#14173A'], [.55, '#2A2559'], [1, '#463272']]) +
    rad('nmoon', .8, .28, .38, [[0, '#C9C6FF', .5], [.35, '#8E85E0', .18], [1, '#5B4FB0', 0]]) +
    rad('nvig', .5, .5, .8, [[.6, '#000', 0], [1, '#05061A', .35]]) +
    `<mask id="ncres"><rect width="${W}" height="${H}" fill="#fff"/><circle cx="1322" cy="268" r="64" fill="#000"/></mask>` +
    blur('glow', 3) + blur('soft', 26) + blur('cl', 14);
  let b = `<rect width="${W}" height="${H}" fill="url(#nb)"/>`;
  // milky band
  b += `<path d="M-100 760 C300 480 900 260 1700 40 L1700 220 C1000 380 400 620 -100 900 Z" fill="#8B7FD6" opacity=".09" filter="url(#soft)"/>`;
  b += `<rect width="${W}" height="${H}" fill="url(#nmoon)"/>`;
  // stars: denser at the edges, dim in the calm centre
  let st = '';
  for (let i = 0; i < 420; i++) {
    const x = r() * W, y = r() * 820, calm = inCalm(x, y, 1.05);
    if (calm && r() < .75) continue;
    const big = r() < .06 && !calm, rr = big ? 1.8 + r() * 1.2 : .6 + r() * 1.1;
    const c = r() < .2 ? '#FFE9C2' : r() < .3 ? '#CFE0FF' : '#FFFFFF';
    st += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(rr)}" fill="${c}" opacity="${(calm ? .25 + r() * .2 : .45 + r() * .55).toFixed(2)}"/>`;
    if (big) st += `<path d="M${f(x)} ${f(y - rr * 4)}L${f(x + rr * .5)} ${f(y)}L${f(x)} ${f(y + rr * 4)}L${f(x - rr * .5)} ${f(y)}ZM${f(x - rr * 4)} ${f(y)}L${f(x)} ${f(y + rr * .5)}L${f(x + rr * 4)} ${f(y)}L${f(x)} ${f(y - rr * .5)}Z" fill="${c}" opacity=".7"/>`;
  }
  b += st;
  // moon: glow + crescent
  b += `<circle cx="1290" cy="280" r="110" fill="#BDB6FF" opacity=".18" filter="url(#soft)"/>`;
  b += `<g mask="url(#ncres)"><circle cx="1290" cy="280" r="70" fill="#FFF4D8"/><circle cx="1266" cy="304" r="9" fill="#EADBB8" opacity=".6"/><circle cx="1258" cy="262" r="6" fill="#EADBB8" opacity=".5"/></g>`;
  // wispy clouds near the moon and at the left
  b += `<g fill="#9C93E0" opacity=".22" filter="url(#cl)"><ellipse cx="1200" cy="360" rx="150" ry="18"/><ellipse cx="1400" cy="390" rx="110" ry="14"/><ellipse cx="260" cy="210" rx="170" ry="20"/><ellipse cx="380" cy="240" rx="90" ry="12"/></g>`;
  b += `<g transform="translate(0 -55)">`;
  // hills
  b += `<path d="M0 820 C160 760 330 770 500 805 C680 842 820 850 980 820 C1160 785 1340 760 1600 800 L1600 1060 L0 1060 Z" fill="#2E2860"/>`;
  b += `<path d="M0 880 C200 840 380 850 560 880 C760 912 980 905 1160 875 C1330 848 1480 850 1600 868 L1600 1060 L0 1060 Z" fill="#231E4C"/>`;
  b += `<path d="M0 945 C260 915 500 935 760 950 C1000 962 1260 935 1600 938 L1600 1060 L0 1060 Z" fill="#181437"/>`;
  // pine silhouettes on the far hills (edges)
  const pine = (x, y, s, c) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 -60 L14 -30 L8 -30 L20 -8 L12 -8 L24 14 L3 14 L3 24 L-3 24 L-3 14 L-24 14 L-12 -8 L-20 -8 L-8 -30 L-14 -30 Z" fill="${c}"/>`;
  for (const [x, y, s] of [[90, 790, 1], [130, 800, .8], [250, 780, 1.2], [300, 790, .9], [1300, 772, 1], [1350, 770, 1.3], [1460, 782, .9], [1520, 790, 1.1], [1560, 796, .8]]) b += pine(x, y, s, '#221D48');
  for (const [x, y, s] of [[40, 880, 1.4], [170, 868, 1.1], [1430, 862, 1.2], [1500, 870, 1.5]]) b += pine(x, y, s, '#1A1640');
  // a small cabin with warm windows bottom-left, a lantern glow bottom-right
  b += `<g transform="translate(360 872)"><path d="M-34 0 L-34 -30 L0 -54 L34 -30 L34 0 Z" fill="#141130"/><rect x="18" y="-56" width="8" height="18" fill="#141130"/>` +
    `<rect x="-22" y="-24" width="12" height="12" rx="2" fill="#FFC979"/><rect x="8" y="-24" width="12" height="12" rx="2" fill="#FFC979"/>` +
    `<circle cx="-16" cy="-18" r="22" fill="#FFB65C" opacity=".22" filter="url(#glow)"/><circle cx="14" cy="-18" r="22" fill="#FFB65C" opacity=".22" filter="url(#glow)"/></g>`;
  b += `<g transform="translate(1180 935)"><rect x="-2" y="-40" width="4" height="40" fill="#120F2C"/><circle cx="0" cy="-44" r="7" fill="#FFD48A"/><circle cx="0" cy="-44" r="26" fill="#FFC067" opacity=".25" filter="url(#glow)"/></g>`;
  b += `</g>`;
  // fireflies at the left and right middle (ultrawide sides)
  let ff = '';
  for (let i = 0; i < 28; i++) { const side = r() < .5, x = side ? 30 + r() * 220 : 1350 + r() * 220, y = 460 + r() * 400; ff += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(1.5 + r() * 1.8)}" fill="#FFE59A" opacity="${(.4 + r() * .5).toFixed(2)}"/>`; }
  b += `<g>${ff}</g><g filter="url(#glow)" opacity=".6">${ff}</g>`;
  b += `<rect width="${W}" height="${H}" fill="url(#nvig)"/>`;
  return svg(W, H, b, defs);
}

// ---------- particles (32 × 32) ----------
const P32 = (body, defs) => svg(32, 32, body, defs);
const particles = {
  mote: P32(`<circle cx="16" cy="16" r="12" fill="url(#g)"/>`, rad('g', .5, .5, .5, [[0, '#FFF6DE'], [.35, '#FFEBC0', .8], [1, '#FFE2A8', 0]])),
  glint: P32(`<circle cx="16" cy="16" r="9" fill="url(#g)"/><path d="M16 2 C17 12 20 15 30 16 C20 17 17 20 16 30 C15 20 12 17 2 16 C12 15 15 12 16 2 Z" fill="#FFF8E6"/>`,
    rad('g', .5, .5, .5, [[0, '#FFFFFF', .9], [1, '#FFE9B8', 0]])),
  bubble: P32(`<circle cx="16" cy="16" r="12" fill="url(#g)" stroke="#FFFFFF" stroke-opacity=".85" stroke-width="1.6"/><path d="M9.5 12.5 A7.5 7.5 0 0 1 14 8" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round"/><circle cx="20.5" cy="21.5" r="1.4" fill="#FFFFFF" opacity=".6"/>`,
    rad('g', .45, .4, .6, [[0, '#FFFFFF', .05], [.75, '#DFF6FA', .2], [1, '#FFFFFF', .45]])),
  caustic: P32(`<g fill="none" stroke="#FFFFFF" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10 C8 6 12 12 17 8 C21 5 25 9 29 7 M3 10 C6 15 4 20 7 24 M17 8 C15 13 18 17 15 22 M29 7 C26 12 29 17 26 23 M7 24 C10 21 12 24 15 22 C19 20 22 25 26 23 M15 22 C14 26 16 28 15 30" stroke-width="4" opacity=".25"/><path d="M3 10 C8 6 12 12 17 8 C21 5 25 9 29 7 M3 10 C6 15 4 20 7 24 M17 8 C15 13 18 17 15 22 M29 7 C26 12 29 17 26 23 M7 24 C10 21 12 24 15 22 C19 20 22 25 26 23 M15 22 C14 26 16 28 15 30" stroke-width="1.6" opacity=".95"/></g>`),
  leaf: P32(`<path d="M4 27 C4 15 12 5 28 4 C27 19 18 27 4 27 Z" fill="#7DB25E"/><path d="M4 27 C4 15 12 5 28 4 C20 10 12 17 4 27 Z" fill="#94C672"/><path d="M5 26 C12 18 18 12 25 7" fill="none" stroke="#4E7F3B" stroke-width="1.4" stroke-linecap="round"/><path d="M11 19 L10 13 M15 15 L15 10 M15 15 L20 16 M11 19 L17 20" stroke="#5F9147" stroke-width="1" stroke-linecap="round"/>`),
  leaf2: P32(`<path d="M16 2 L19 9 L26 7 L23 14 L30 17 L23 20 L24 27 L18 24 L16 30 L14 24 L8 27 L9 20 L2 17 L9 14 L6 7 L13 9 Z" fill="#E59A4E" stroke="#C97A35" stroke-width="1" stroke-linejoin="round"/><path d="M16 30 L16 9 M16 18 L9 12 M16 18 L23 12 M16 22 L8 19 M16 22 L24 19" fill="none" stroke="#B9682A" stroke-width="1.1" stroke-linecap="round"/>`),
  star: P32(`<circle cx="16" cy="16" r="10" fill="url(#g)"/><path d="M16 4 L18 14 L28 16 L18 18 L16 28 L14 18 L4 16 L14 14 Z" fill="#FFFFFF"/><circle cx="16" cy="16" r="2.4" fill="#FFFFFF"/>`,
    rad('g', .5, .5, .5, [[0, '#FFFFFF', .8], [1, '#BFD2FF', 0]])),
  shoot: P32(`<path d="M2 30 L26 6 L28 8 Z" fill="url(#g)"/><circle cx="27" cy="5" r="4" fill="url(#h)"/><circle cx="27" cy="5" r="1.8" fill="#FFFFFF"/>`,
    lin('g', 0, 1, 1, 0, [[0, '#FFFFFF', 0], [1, '#FFFFFF', .95]]) + rad('h', .5, .5, .5, [[0, '#FFFFFF'], [1, '#CFE0FF', 0]])),
  confetti: P32(`<rect x="10" y="4" width="12" height="24" rx="1.5" fill="#FFFFFF"/>`),
  streamer: P32(`<path d="M5 5 C15 3 6 14 15 15 C24 16 16 26 27 27" fill="none" stroke="#FFFFFF" stroke-width="4.5" stroke-linecap="round"/>`),
  sparkle: P32(`<path d="M16 1 C17 12 20 15 31 16 C20 17 17 20 16 31 C15 20 12 17 1 16 C12 15 15 12 16 1 Z" fill="#FFFFFF"/><path d="M25 4 C25.4 6.6 25.9 7 28 7.4 C25.9 7.8 25.4 8.3 25 11 C24.6 8.3 24.1 7.8 22 7.4 C24.1 7 24.6 6.6 25 4 Z" fill="#FFFFFF" opacity=".8"/>`),
};

// ---------- UI icons (24 × 24, currentColor, 2 px round strokes) ----------
const I = (body) => `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>\n`;
const ui = {
  notes: I(`<path d="M4.5 19.5 L5.5 15 L15.2 5.3 a2.3 2.3 0 0 1 3.5 3.5 L9 18.5 Z"/><path d="M13.5 7 L17 10.5"/><path d="M13 20 h6.5"/>`),
  erase: I(`<path d="M8.6 19.5 L4.4 15.3 a1.6 1.6 0 0 1 0-2.3 L12.5 4.9 a1.6 1.6 0 0 1 2.3 0 L19.1 9.2 a1.6 1.6 0 0 1 0 2.3 L11.2 19.5 Z"/><path d="M9.1 8.4 L15.6 14.9"/><path d="M14 19.5 h6"/>`),
  undo: I(`<path d="M9 14.5 L4.5 10 L9 5.5"/><path d="M4.5 10 H14 a5 5 0 0 1 0 10 H10.5"/>`),
  redo: I(`<path d="M15 14.5 L19.5 10 L15 5.5"/><path d="M19.5 10 H10 a5 5 0 0 0 0 10 H13.5"/>`),
  hint: I(`<path d="M9 16.5 V15.4 C7.2 14.3 6 12.3 6 10 a6 6 0 0 1 12 0 c0 2.3-1.2 4.3-3 5.4 V16.5 Z"/><path d="M10 20.5 h4"/><path d="M12 7.5 a2.5 2.5 0 0 0-2.5 2.5"/>`),
  pause: I(`<rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/>`),
  play: I(`<path d="M8 5.2 v13.6 a.8.8 0 0 0 1.2.7 L19.3 12.7 a.8.8 0 0 0 0-1.4 L9.2 4.5 A.8.8 0 0 0 8 5.2 Z"/>`),
  sound: I(`<path d="M4 9.5 h3 l4.5-4 v13 l-4.5-4 H4 a1 1 0 0 1-1-1 v-3 a1 1 0 0 1 1-1 Z"/><path d="M15 9 a4 4 0 0 1 0 6"/><path d="M17.8 6.3 a7.8 7.8 0 0 1 0 11.4"/>`),
  mute: I(`<path d="M4 9.5 h3 l4.5-4 v13 l-4.5-4 H4 a1 1 0 0 1-1-1 v-3 a1 1 0 0 1 1-1 Z"/><path d="M15.5 9.5 l5 5"/><path d="M20.5 9.5 l-5 5"/>`),
  settings: I(`<path d="M4 6.5 h8"/><path d="M17 6.5 h3"/><circle cx="14.5" cy="6.5" r="2.5"/><path d="M4 12 h2"/><path d="M11 12 h9"/><circle cx="8.5" cy="12" r="2.5"/><path d="M4 17.5 h10"/><path d="M19 17.5 h1"/><circle cx="16.5" cy="17.5" r="2.5"/>`),
  new: I(`<path d="M13.5 3.5 H7 a2 2 0 0 0-2 2 v13 a2 2 0 0 0 2 2 h10 a2 2 0 0 0 2-2 V9 Z"/><path d="M13.5 3.5 V9 H19"/><path d="M12 12 v5.5"/><path d="M9.25 14.75 h5.5"/>`),
  check: I(`<path d="M5 12.5 L9.8 17.2 L19 7.2"/>`),
  back: I(`<path d="M14.5 5.5 L8 12 L14.5 18.5"/>`),
  trophy: I(`<path d="M7.5 4 h9 v5.5 a4.5 4.5 0 0 1-9 0 Z"/><path d="M7.5 6 H5.5 a1.5 1.5 0 0 0-1.5 1.5 c0 2 1.6 3.5 3.8 3.6"/><path d="M16.5 6 h2 a1.5 1.5 0 0 1 1.5 1.5 c0 2-1.6 3.5-3.8 3.6"/><path d="M12 14 v3.5"/><path d="M8.5 20.5 h7 l-1-3 h-5 Z"/>`),
  timer: I(`<circle cx="12" cy="13.5" r="7"/><path d="M12 13.5 V10"/><path d="M10 3 h4"/><path d="M12 3 v3.5"/><path d="M18.2 7.3 l1.3-1.3"/>`),
  image: I(`<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M3.5 16.5 L8.5 11.5 L13 16"/><path d="M11.5 14.5 L14.5 11.5 L20.5 17.5"/><circle cx="15.5" cy="8.8" r="1.4"/>`),
};

// ---------- palettes (+ WCAG check) ----------
const palette = {
  paper: { page: '#F3EBDD', board: '#FFFDF8', grid: '#E2D8C6', box: '#6E5D45', given: '#2B2A33', ink: '#2C5BB0',
    select: '#CFE0F6', peer: '#F4EEE3', same: '#E1EAF6', conflict: '#B02626', conflictTint: '#FBE3E0', hint: '#F7E4A8',
    padBg: '#FFFFFF', padText: '#2B2A33', padBorder: '#DCCFB9', padActiveBg: '#2C5BB0', padActiveText: '#FFFFFF', padDone: '#B9AE9C',
    uiText: '#3A3428', uiMuted: '#6E6453', accent: '#2C5BB0' },
  sea: { page: '#D3ECEE', board: '#FBFEFF', grid: '#D2E2E7', box: '#2E5E70', given: '#1C2C38', ink: '#0F6A8C',
    select: '#C1E5EE', peer: '#ECF5F7', same: '#D9EEF3', conflict: '#AE2C26', conflictTint: '#FBE3E0', hint: '#F7E4A8',
    padBg: '#FFFFFF', padText: '#1C2C38', padBorder: '#B9D6DE', padActiveBg: '#0F6A8C', padActiveText: '#FFFFFF', padDone: '#9FB8C0',
    uiText: '#183544', uiMuted: '#4A6876', accent: '#0F6A8C' },
  forest: { page: '#DDE9D5', board: '#FCFDF8', grid: '#D6E0CC', box: '#3D5A39', given: '#22301F', ink: '#2A62A0',
    select: '#D6E9C6', peer: '#EFF4E8', same: '#E1EBD4', conflict: '#B9302A', conflictTint: '#F9E1DC', hint: '#F5E2A0',
    padBg: '#FFFFFF', padText: '#22301F', padBorder: '#C3D4B6', padActiveBg: '#3D6B3E', padActiveText: '#FFFFFF', padDone: '#A9B89F',
    uiText: '#22341F', uiMuted: '#4E6347', accent: '#3D6B3E' },
  night: { page: '#1B1C3E', board: '#23264D', grid: '#363A69', box: '#8C91D0', given: '#EEF0FF', ink: '#8CC8FF',
    select: '#3A4080', peer: '#2A2E5A', same: '#343970', conflict: '#FFA8A8', conflictTint: '#4A2A4E', hint: '#4C4226',
    padBg: '#2C3062', padText: '#EEF0FF', padBorder: '#464B86', padActiveBg: '#8CC8FF', padActiveText: '#14163A', padDone: '#6B6FA0',
    uiText: '#EEF0FF', uiMuted: '#B4B8E6', accent: '#8CC8FF' },
};
function lum(hex) { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0); }
function contrast(a, b) { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); }
function checkPalettes() {
  const rows = [], fails = [];
  for (const [k, p] of Object.entries(palette)) {
    const pairs = [];
    for (const ink of ['given', 'ink', 'conflict']) for (const bg of ['board', 'peer', 'same', 'select', 'hint']) pairs.push([ink, bg, 4.5]);
    pairs.push(['conflict', 'conflictTint', 4.5], ['padText', 'padBg', 4.5], ['padActiveText', 'padActiveBg', 4.5], ['uiText', 'page', 4.5], ['uiMuted', 'page', 4.5],
      ['box', 'board', 3], ['padDone', 'padBg', 1.8]);
    let min = 99;
    for (const [a, bg, need] of pairs) { const c = contrast(p[a], p[bg]); if (need === 4.5) min = Math.min(min, c); if (c < need) fails.push(`${k}: ${a} on ${bg} = ${c.toFixed(2)} < ${need}`); }
    rows.push(`${k.padEnd(7)} min text contrast on board tints ${min.toFixed(2)}; given/board ${contrast(p.given, p.board).toFixed(1)}, ink/board ${contrast(p.ink, p.board).toFixed(1)}, conflict/board ${contrast(p.conflict, p.board).toFixed(1)}`);
  }
  return { rows, fails };
}

// ---------- write ----------
function write(rel, s) { const p = path.join(OUT, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); return s.length; }
function main() {
  const files = { 'icon.svg': icon(), 'logo.svg': logo(), 'themes/paper.svg': themePaper(), 'themes/sea.svg': themeSea(),
    'themes/forest.svg': themeForest(), 'themes/night.svg': themeNight() };
  for (const [k, v] of Object.entries(particles)) files[`particles/${k}.svg`] = v.replace(/id="(\w)"/g, `id="${k}-$1"`).replace(/url\(#(\w)\)/g, `url(#${k}-$1)`);  // unique ids if inlined
  for (const [k, v] of Object.entries(ui)) files[`ui/${k}.svg`] = v;
  for (const [rel, s] of Object.entries(files)) {
    if (/<text|<image|<script|href=|@import|url\((?!#)/i.test(s)) throw new Error(`forbidden content in ${rel}`);
    const m = s.match(/width="(\d+)" height="(\d+)" viewBox="0 0 (\d+) (\d+)"/); if (!m || m[1] !== m[3] || m[2] !== m[4]) throw new Error(`size mismatch ${rel}`);
    write(rel, s);
  }
  const doc = path.join(ROOT, 'docs', 'art'); fs.mkdirSync(doc, { recursive: true });
  fs.writeFileSync(path.join(doc, 'palette.json'), JSON.stringify(palette, null, 2) + '\n');
  const { rows, fails } = checkPalettes();
  console.log(`wrote ${Object.keys(files).length} SVGs to ${path.relative(ROOT, OUT)}`);
  for (const [rel, s] of Object.entries(files)) if (s.length > 40000) console.log(`  ${rel}: ${(s.length / 1024).toFixed(0)} KB`);
  rows.forEach(r => console.log(r));
  if (fails.length) { console.log('CONTRAST FAILS:\n  ' + fails.join('\n  ')); process.exitCode = 1; }
}
if (require.main === module) main();
module.exports = { palette, contrast };
