// Generates Sprocket's Aurora Pop character + item SVGs (DESIGN §4.1). 100% original hand-written artwork.
// Usage: node gen.js [outDir]
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2] || path.join(__dirname, '../../game/assets/default');
fs.mkdirSync(OUT, { recursive: true });
const svg = (w, h, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n${body}\n</svg>\n`;
const R = 'stroke-linejoin="round" stroke-linecap="round"';
const write = (name, s) => fs.writeFileSync(path.join(OUT, name), s);
const f1 = n => Math.round(n * 10) / 10;
const rad = d => d * Math.PI / 180;

// Closed polygon with rounded corners: pts = [[x, y, cut], ...] (cut = how far the corner is shaved, 0 = sharp).
function roundPoly(pts) {
  let d = '';
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], pr = pts[(i + n - 1) % n], nx = pts[(i + 1) % n], c = p[2] || 0;
    const towards = (q, lim) => {
      const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1, k = Math.min(c, L * lim);
      return [p[0] + dx / L * k, p[1] + dy / L * k];
    };
    const a = towards(pr, 0.48), b = towards(nx, 0.48);
    d += `${i ? ' L' : 'M'}${f1(a[0])},${f1(a[1])} Q${f1(p[0])},${f1(p[1])} ${f1(b[0])},${f1(b[1])}`;
  }
  return d + ' Z';
}
// 4-point sparkle
const sparkle = (x, y, s, c = '#fffbe0', line = '#c7861a', sw = 1.2) =>
  `<path d="M${x},${y - s} C${f1(x + s * .18)},${f1(y - s * .2)} ${f1(x + s * .2)},${f1(y - s * .18)} ${x + s},${y} C${f1(x + s * .2)},${f1(y + s * .18)} ${f1(x + s * .18)},${f1(y + s * .2)} ${x},${y + s} ` +
  `C${f1(x - s * .18)},${f1(y + s * .2)} ${f1(x - s * .2)},${f1(y + s * .18)} ${x - s},${y} C${f1(x - s * .2)},${f1(y - s * .18)} ${f1(x - s * .18)},${f1(y - s * .2)} ${x},${y - s} Z" fill="${c}"${line ? ` stroke="${line}" stroke-width="${sw}"` : ''} ${R}/>`;
function star5(cx, cy, ro, ri = ro * 0.5, rot = -90) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = rad(rot + i * 36), r = i % 2 ? ri : ro;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a), i % 2 ? ro * .08 : ro * .22]);
  }
  return roundPoly(pts);
}
const st = (d, w, c, extra = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" ${R}${extra}/>`;

/* ============================== PALETTE ============================== */
const P = {
  body: '#f08a3c', bodyShade: '#d8692a', bodyHi: '#ffb47a', bodyFar: '#d06a2c', line: '#7a3a14',
  cream: '#fff1dc', creamShade: '#f2d5b0',
  teal: '#2fb5a8', tealShade: '#1f8f85', tealLight: '#8fe8dc', tealLine: '#145d56', tealFar: '#24978c',
  metal: '#c8cfdf', metalShade: '#959fba', metalLine: '#4b5470',
  bulb: '#ff4f5e', bulbLine: '#8a1a2a', bulbHi: '#ffc2c8',
  eye: '#2a1a12', nose: '#3a2014', cheek: '#ff8f8f', mouth: '#7a2e1c', tongue: '#ff8fa0',
};

/* ============================== SPROCKET ============================== */
// Body centre (60,54) = world (pup.x, pup.y); feet line y = 94. Faces right. Identical torso/head in all frames.
const SW = 3.6;                                   // outline in sprite units (×0.8 at drawn size ≈ 2.9 px)
const TORSO = { cx: 53, cy: 64, rx: 27, ry: 15.5 };
const HEAD = { cx: 80, cy: 37, rx: 21, ry: 19.5 };
const MUZZLE = { cx: 98.5, cy: 46, rx: 11.5, ry: 8.4 };
const ell = (e, extra = '') => `<ellipse cx="${e.cx}" cy="${e.cy}" rx="${e.rx}" ry="${e.ry}" ${extra}/>`;

// Floppy ear in local coordinates, hinge at the origin, hanging down-back.
const EAR = 'M4,-2 C-3,-6 -11,-1 -14.6,9 C-17.6,18 -16,26 -10.6,27.4 C-5.6,28.6 -3.4,22 -1.6,15.6 C0,9.6 3,5 5,1.6 Z';
const EAR_HI = 'M-1,-1.4 C-6,-1 -10,4 -11.6,10';
function ear(x, y, rot, far) {
  const fill = far ? P.tealFar : P.teal;
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(.8)">
<path d="${EAR}" fill="${fill}" stroke="${P.tealLine}" stroke-width="${SW * .85}" ${R}/>
${far ? '' : `<path d="M-15,14 C-15,21 -13.4,25.6 -10.4,26 C-7.4,26.4 -5.6,21 -4.2,16 C-8,18.6 -12,18 -15,14 Z" fill="${P.tealShade}"/>
${st(EAR_HI, 2, P.tealLight)}
<circle cx="-6.6" cy="7.6" r="1.5" fill="${P.tealLight}" stroke="${P.tealLine}" stroke-width=".9"/>
<circle cx="-9.4" cy="16" r="1.5" fill="${P.tealLight}" stroke="${P.tealLine}" stroke-width=".9"/>`}
</g>`;
}
const EAR_ROT = { skate: 8, push: 14, jump: 96, happy: 34, bonk: -18 };
const EAR_H = [66, 24], EAR_FAR_H = [74, 20.6];

// Propeller tail: stalk from the back of the torso, little hub, two teal blades (neutral pose).
function tail(frame) {
  const up = frame === 'happy' || frame === 'jump';
  const base = [29, 57];
  const hub = up ? [18, 36] : [15.6, 47];
  const ctrl = up ? [20, 52] : [20, 55];
  const ba = up ? 74 : 62;                        // blade axis angle (deg)
  const ca = Math.cos(rad(ba)), sa = Math.sin(rad(ba));
  const blade = s => {
    const bx = hub[0] + ca * 7.6 * s, by = hub[1] + sa * 7.6 * s;
    return `<ellipse cx="${f1(bx)}" cy="${f1(by)}" rx="7.4" ry="3.1" transform="rotate(${ba} ${f1(bx)} ${f1(by)})" fill="${P.teal}" stroke="${P.tealLine}" stroke-width="2.2"/>`;
  };
  const d = `M${base[0]},${base[1]} Q${ctrl[0]},${ctrl[1]} ${hub[0]},${hub[1]}`;
  return `${st(d, 4 + 2.6 * 2, P.metalLine)}${st(d, 4, P.metal)}
${blade(-1)}${blade(1)}
<path d="M${f1(hub[0] - ca * 12.6 - sa * 1)},${f1(hub[1] - sa * 12.6 + ca * 1)} L${f1(hub[0] - ca * 8)},${f1(hub[1] - sa * 8)}" stroke="${P.tealLight}" stroke-width="1.4" ${R}/>
<circle cx="${hub[0]}" cy="${hub[1]}" r="3.4" fill="${P.bulb}" stroke="${P.bulbLine}" stroke-width="1.8"/>
<circle cx="${f1(hub[0] - 1)}" cy="${f1(hub[1] - 1)}" r="1" fill="#fff" opacity=".8"/>`;
}

// Legs: near pair in front of the torso, far pair (darker, offset right) behind.
const HIPS = { back: [41, 71], front: [69, 71] };
function legs(frame) {
  const L = {                                      // [knee/control, ankle, foot centre, foot rotation]
    skate: { back: [[48, 82], [43, 88.6], [44, 90.6, 0]], front: [[76, 82], [72, 88.6], [75, 90.6, 0]] },
    push: { back: [[36, 86], [30, 95], [28.6, 96.4, -12]], front: [[76, 82], [72, 88.6], [75, 90.6, 0]] },
    jump: { back: [[39, 80], [36, 92], [35, 94.4, -8], 'coil'], front: [[71, 80], [74, 92], [76, 94.4, 8], 'coil'] },
  };
  const g = L[frame] || L.skate;
  const leg = (hip, spec, far) => {
    const [k, a, ft] = spec, coil = spec[3] === 'coil';
    const fill = far ? P.bodyFar : P.body;
    const footFill = far ? P.creamShade : P.cream;
    const dx = far ? 6 : 0;
    const H = [hip[0] + dx, hip[1]], K = [k[0] + dx, k[1]], A = [a[0] + dx, a[1]], F = [ft[0] + dx, ft[1], ft[2]];
    let s = '';
    if (coil) {
      // short thigh, then a metal spring coil down to the foot
      const top = K, bot = A, n = 5;
      let zz = `M${top[0]},${top[1]}`;
      for (let i = 1; i <= n * 2; i++) {
        const t = i / (n * 2), x = top[0] + (bot[0] - top[0]) * t + (i % 2 ? 4.2 : -4.2) * (i === n * 2 ? 0 : 1), y = top[1] + (bot[1] - top[1]) * t;
        zz += ` L${f1(x)},${f1(y)}`;
      }
      s += st(zz, 2.6 + 2 * 1.6, P.metalLine) + st(zz, 2.6, far ? P.metalShade : P.metal);
      s += st(`M${H[0]},${H[1]} L${K[0]},${K[1]}`, 9.6 + SW * 2 - 1.2, P.line) + st(`M${H[0]},${H[1]} L${K[0]},${K[1]}`, 9.6, fill);
    } else {
      const d = `M${H[0]},${H[1]} Q${K[0]},${K[1]} ${A[0]},${A[1]}`;
      s += st(d, 9.2 + SW * 2 - 1.2, P.line) + st(d, 9.2, fill);
      if (!far) s += st(`M${f1(H[0] + 2.4)},${f1(H[1] + 3)} Q${f1(K[0] + 1.4)},${f1(K[1] - 1)} ${f1(A[0] + 2.6)},${f1(A[1] - 2)}`, 2.4, P.bodyShade);
      // little metal knee bolt
      if (!far) s += `<circle cx="${f1((H[0] + 2 * K[0] + A[0]) / 4)}" cy="${f1((H[1] + 2 * K[1] + A[1]) / 4)}" r="1.6" fill="${P.metal}" stroke="${P.metalLine}" stroke-width=".9"/>`;
    }
    s += `<g transform="rotate(${F[2]} ${F[0]} ${F[1]})"><path d="M${F[0] - 8},${F[1] + 3.4} C${F[0] - 8.6},${F[1] - 2} ${F[0] - 5},${F[1] - 4} ${F[0]},${F[1] - 4} C${F[0] + 5.6},${F[1] - 4} ${F[0] + 9},${F[1] - 1} ${F[0] + 8.6},${F[1] + 3.4} Z" fill="${footFill}" stroke="${P.line}" stroke-width="${SW * .8}" ${R}/>
${far ? '' : `<path d="M${F[0] + 2.4},${F[1] - 1.4} L${F[0] + 2.4},${F[1] + 2.6} M${F[0] + 5.6},${F[1] - 0.6} L${F[0] + 5.6},${F[1] + 2.6}" stroke="${P.creamShade}" stroke-width="1.3" ${R}/>`}</g>`;
    return s;
  };
  return {
    far: leg(HIPS.back, (L[frame === 'push' ? 'skate' : frame] || L.skate).back, true) + leg(HIPS.front, g.front, true),
    near: leg(HIPS.back, g.back, false) + leg(HIPS.front, g.front, false),
  };
}

// Shared torso + head (identical across frames): silhouette outline layer, fills, cel shade, highlight, robot details.
function pupBase(id) {
  const OL = `fill="${P.line}" stroke="${P.line}" stroke-width="${SW * 2}"`;
  return `<defs>
  <clipPath id="${id}t">${ell(TORSO)}</clipPath>
  <clipPath id="${id}h">${ell(HEAD)}</clipPath>
</defs>
${ell(TORSO, OL)}${ell(HEAD, OL)}
${ell(TORSO, `fill="${P.body}"`)}
<g clip-path="url(#${id}t)">
  <path d="M20,68 C34,78 62,80 84,66 L84,84 L20,84 Z" fill="${P.bodyShade}"/>
  <ellipse cx="62" cy="78" rx="19" ry="8.6" fill="${P.cream}"/>
  <path d="M44,80 C52,74.6 70,74.4 80,78 L80,84 L44,84 Z" fill="${P.creamShade}"/>
  ${st('M38.6,50.4 C36.6,58 36.6,68 39,77', 1.8, P.bodyShade)}
</g>
${st('M30.6,58 C33.6,52.4 40,49.6 48,48.8', 3, P.bodyHi)}
<circle cx="34" cy="66" r="1.6" fill="${P.metal}" stroke="${P.line}" stroke-width=".9"/>
<circle cx="34.6" cy="72" r="1.6" fill="${P.metal}" stroke="${P.line}" stroke-width=".9"/>
${ell(HEAD, `fill="${P.body}"`)}
<g clip-path="url(#${id}h)">
  <path d="M56,44 C64,58 84,62 104,46 L104,62 L56,62 Z" fill="${P.bodyShade}"/>
  <ellipse cx="94" cy="39" rx="15" ry="17.6" fill="${P.cream}"/>
  <path d="M78,52 C86,57 96,57 104,50 L104,62 L78,62 Z" fill="${P.creamShade}"/>
  ${st('M78.6,22.2 C76.4,30 76.4,44 80.4,55', 1.6, P.bodyShade)}
</g>
${ell(HEAD, `fill="none" stroke="${P.line}" stroke-width="${SW * .55}" opacity=".0"`)}
${st('M64,30 C66.6,23.6 72,19.6 78,18.6', 3, P.bodyHi)}
<circle cx="72.4" cy="45.4" r="1.5" fill="${P.metal}" stroke="${P.line}" stroke-width=".9"/>`;
}
// Muzzle + nose drawn above the head (separate outline so the snout reads).
const MUZZLE_SVG = `${ell(MUZZLE, `fill="${P.cream}" stroke="${P.line}" stroke-width="${SW * .8}"`)}
<path d="M90,50.4 C95,54.2 103,54.4 109,50.2 C107.6,53 104,54.6 99,54.6 C95,54.6 92,53 90,50.4 Z" fill="${P.creamShade}"/>
<ellipse cx="107.4" cy="41.6" rx="4.4" ry="3.6" fill="${P.nose}"/><circle cx="106.2" cy="40.4" r="1.3" fill="#fff" opacity=".9"/>`;
// Antenna: short metal stalk with a red bulb.
const ANTENNA = `${st('M81,18.6 L79.4,8.6', 2.4 + 2 * 1.6, P.metalLine)}${st('M81,18.6 L79.4,8.6', 2.4, P.metal)}
<ellipse cx="81.2" cy="18.8" rx="4" ry="2" fill="${P.metal}" stroke="${P.metalLine}" stroke-width="1.5"/>
<circle cx="79" cy="6.8" r="4.4" fill="${P.bulb}" stroke="${P.bulbLine}" stroke-width="2"/>
<circle cx="77.6" cy="5.4" r="1.4" fill="${P.bulbHi}"/>`;

// Scarf: knitted band around the neck, knot at the back, two tails trailing behind.
function scarf(frame) {
  const flap = frame === 'jump' ? -5 : frame === 'push' ? 2 : frame === 'bonk' ? 3 : 0;
  const tail1 = `M66,52 C60,${49 + flap} 54,${52 + flap} 47,${49 + flap}`;
  const tail2 = `M65.4,54.6 C60,${56 + flap * .6} 55,${59 + flap * .6} 50,${57 + flap * .6}`;
  const band = 'M65.6,52 C71,59.6 84,61.6 94.6,56.6';
  return `${st(tail2, 4.6 + SW * 2 - 1.4, P.tealLine)}${st(tail2, 4.6, P.tealShade)}
${st(tail1, 5.4 + SW * 2 - 1.4, P.tealLine)}${st(tail1, 5.4, P.teal)}
${st(band, 6 + SW * 2 - 1.6, P.tealLine)}${st(band, 6, P.teal)}
${st('M68,55.8 C74,60.6 84,62 93.4,58.6', 1.8, P.tealShade)}
${st('M68.4,51.6 C74,56.8 83,58.4 91.4,55.8', 1.4, P.tealLight)}
<g stroke="${P.tealShade}" stroke-width="1.3" ${R}><path d="M74,55.6 L73,61 M80,57.6 L79.4,62.6 M86.4,58.2 L86.4,62.6"/></g>
<circle cx="65.6" cy="52.6" r="4.4" fill="${P.teal}" stroke="${P.tealLine}" stroke-width="${SW * .75}"/>
${st('M64,51 C64.8,50.4 66,50.4 66.8,50.8', 1.4, P.tealLight)}`;
}
const cheek = (s = 1, op = .65) => `<ellipse cx="91" cy="47" rx="${f1(4 * s)}" ry="${f1(2.6 * s)}" fill="${P.cheek}" opacity="${op}"/>`;
const eyeOpen = (cx, cy, rx, ry, glint = 1) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${P.eye}"/>
<circle cx="${f1(cx + rx * .32)}" cy="${f1(cy - ry * .36)}" r="${f1(rx * .44 * glint)}" fill="#fff"/><circle cx="${f1(cx - rx * .32)}" cy="${f1(cy + ry * .44)}" r="${f1(rx * .2)}" fill="#fff" opacity=".85"/>`;
const EYE = [89.6, 33.4];
const FACE = {
  skate: () => `${eyeOpen(EYE[0], EYE[1], 4.4, 5.6)}
${st('M85,25.2 C87.4,23.8 90.4,23.8 92.8,25.2', 1.8, P.line)}
${cheek()}
${st('M97.6,52.2 C100,54.8 103.6,54.8 106,52.4', 2.1, P.mouth)}`,
  push: () => `${eyeOpen(EYE[0] + .2, EYE[1] + .2, 4.4, 5.4)}
${st('M84.6,26.4 C87,24.2 90.2,24 93,25.2', 2, P.line)}
${cheek()}
${st('M97.8,52.4 C100.4,54.4 103,54.4 105.6,52', 2.1, P.mouth)}${st('M105.6,52 L106.8,51', 2, P.mouth)}`,
  jump: () => `${eyeOpen(EYE[0], EYE[1] - .6, 4.9, 6.3, 1.1)}
${st('M84.4,23.4 C87,21.4 90.8,21.2 93.6,22.6', 1.8, P.line)}
${cheek(1.05, .75)}
<path d="M96.4,51.2 C97.6,58.6 105.6,58.8 107.8,51.6 C103.6,52.8 99.6,52.6 96.4,51.2 Z" fill="${P.mouth}" stroke="${P.mouth}" stroke-width="1.6" ${R}/>
<path d="M99.2,54.8 C101,53.8 103.6,54 105,55.2 C103.2,57 100.6,56.8 99.2,54.8 Z" fill="${P.tongue}"/>`,
  happy: () => `${st('M84.8,35.4 C86.2,29.4 93.4,29.4 94.8,35.4', 3, P.eye)}
${cheek(1.2, .85)}
<path d="M96.2,51 C97.6,59.4 106.4,59.6 108.4,51.4 C104.2,52.8 99.8,52.4 96.2,51 Z" fill="${P.mouth}" stroke="${P.mouth}" stroke-width="1.6" ${R}/>
<path d="M99.2,54.8 C101,53.8 103.6,54 105.2,55.2 C103.4,57 100.6,56.8 99.2,54.8 Z" fill="${P.tongue}"/>
${sparkle(102, 18, 4.4, '#fffbe0', '#c7861a', 1.1)}${sparkle(111, 28, 2.8, '#fffbe0', '#c7861a', 1)}`,
  bonk: () => `<circle cx="${EYE[0]}" cy="${EYE[1] + .4}" r="6" fill="#fff" stroke="${P.eye}" stroke-width="1.6"/>
<path d="M89.6,33.8 C89.6,32.6 91.2,32.6 91.2,34 C91.2,35.8 88,36 87.8,33.6 C87.6,30.8 92.6,30.4 93,34 C93.4,37.8 87.4,38.6 86.2,34.8" fill="none" stroke="${P.eye}" stroke-width="1.7" ${R}/>
${cheek(1, .5)}
${st('M96.6,53.4 C98.2,51.4 99.8,51.4 101.4,53.4 C103,55.4 104.6,55.4 106.4,53', 2.1, P.mouth)}`,
};
const FRAMES = Object.keys(FACE);
for (const f of FRAMES) {
  const lg = legs(f), id = 's' + f.slice(0, 2);
  const body = [
    ear(EAR_FAR_H[0], EAR_FAR_H[1], EAR_ROT[f] + 14, true),
    tail(f),
    lg.far,
    pupBase(id),
    ANTENNA,
    MUZZLE_SVG,
    ear(EAR_H[0], EAR_H[1], EAR_ROT[f], false),
    scarf(f),
    lg.near,
    FACE[f](),
  ].join('\n');
  write(`sprocket_${f}.svg`, svg(120, 100, body));
}

/* ============================== BALL ============================== */
// Curled-up Sprocket, centre (50,50): orange back panels outside, teal ear wrapped around, face peeking (happy eye + nose).
{
  const C = 50, RO = 35;
  // back panel seams: arcs following the curl
  const seams = [[-150, -40, 26], [-170, -20, 16]].map(([a0, a1, r]) => {
    const p0 = [C + r * Math.cos(rad(a0)), C + r * Math.sin(rad(a0))], p1 = [C + r * Math.cos(rad(a1)), C + r * Math.sin(rad(a1))];
    return `M${f1(p0[0])},${f1(p0[1])} A${r},${r} 0 0 1 ${f1(p1[0])},${f1(p1[1])}`;
  });
  const FACEP = 'M50,56 C52,46 62,41 71,43 C80,45 85,54 83,63 C81,72 71,78 61,76 C53,74 48.6,65 50,56 Z';
  write('sprocket_ball.svg', svg(100, 100, `<defs><clipPath id="bb"><circle cx="${C}" cy="${C}" r="${RO}"/></clipPath><clipPath id="bf"><path d="${FACEP}"/></clipPath></defs>
<circle cx="${C}" cy="${C}" r="${RO}" fill="${P.body}" stroke="${P.line}" stroke-width="${SW}"/>
<g clip-path="url(#bb)">
  <path d="M0,60 C20,84 64,94 100,66 L100,100 L0,100 Z" fill="${P.bodyShade}"/>
</g>
${seams.map(d => st(d, 1.8, P.bodyShade)).join('')}
${st('M22.6,40 C25.6,29.6 33,22.4 43,19.6', 3.4, P.bodyHi)}
<circle cx="32" cy="34" r="1.7" fill="${P.metal}" stroke="${P.line}" stroke-width=".9"/>
<circle cx="50" cy="26" r="1.7" fill="${P.metal}" stroke="${P.line}" stroke-width=".9"/>
${st('M57,16 L60,7.6', 2.4 + 3.2, P.metalLine)}${st('M57,16 L60,7.6', 2.4, P.metal)}
<circle cx="60.6" cy="6.6" r="4" fill="${P.bulb}" stroke="${P.bulbLine}" stroke-width="1.8"/><circle cx="59.4" cy="5.4" r="1.2" fill="${P.bulbHi}"/>
${st('M17.6,62 L10.4,66.6', 3.4 + 4, P.metalLine)}${st('M17.6,62 L10.4,66.6', 3.4, P.metal)}
<ellipse cx="9" cy="61" rx="6" ry="2.6" transform="rotate(-60 9 61)" fill="${P.teal}" stroke="${P.tealLine}" stroke-width="2"/>
<ellipse cx="11" cy="73" rx="6" ry="2.6" transform="rotate(-60 11 73)" fill="${P.teal}" stroke="${P.tealLine}" stroke-width="2"/>
<circle cx="10" cy="67" r="2.8" fill="${P.bulb}" stroke="${P.bulbLine}" stroke-width="1.6"/>
<path d="M30,24 C42,14 60,14 70,22 C76,27 74,34 66,36 C56,38 44,34 34,38 C28,40 24,30 30,24 Z" fill="${P.teal}" stroke="${P.tealLine}" stroke-width="3" ${R}/>
<path d="M34,36 C42,32 56,34 66,32 C72,31 74,28 73,25 C76,30 72,35 66,36 C56,38 44,34 34,38 Z" fill="${P.tealShade}"/>
${st('M35,25 C44,19 56,18 64,21', 2, P.tealLight)}
<circle cx="45" cy="28" r="1.5" fill="${P.tealLight}" stroke="${P.tealLine}" stroke-width=".9"/><circle cx="57" cy="27" r="1.5" fill="${P.tealLight}" stroke="${P.tealLine}" stroke-width=".9"/>
<path d="${FACEP}" fill="${P.cream}" stroke="${P.line}" stroke-width="3" ${R}/>
<g clip-path="url(#bf)"><path d="M46,66 C58,76 72,76 88,62 L88,82 L46,82 Z" fill="${P.creamShade}"/></g>
${st('M49,62 C49.6,69 53.4,74 60,77', 8 + 2.2, P.tealLine)}${st('M49,62 C49.6,69 53.4,74 60,77', 8, P.teal)}
${st('M51.4,65 C52.6,69.4 55,72.4 59,74.4', 1.6, P.tealLight)}
${st('M59.4,55 C60.8,50 66.4,50 67.8,55', 2.8, P.eye)}
<ellipse cx="64" cy="61.4" rx="3.6" ry="2.3" fill="${P.cheek}" opacity=".75"/>
<ellipse cx="78.6" cy="56.4" rx="4.2" ry="3.6" fill="${P.nose}"/><circle cx="77.4" cy="55.2" r="1.2" fill="#fff" opacity=".9"/>
${st('M72.4,63.4 C74,65.6 76.6,65.6 78.2,63.6', 2, P.mouth)}`));
}

/* ============================== SNOWBOARD ============================== */
// deck top centre (60,10); tips curl up at both ends; bottom edge y ≈ 20.
{
  const DECK = 'M16,10 L104,10 C109,10 112,7 114.4,3.2 C115.4,1.6 118.4,2 118.2,4.4 C117.6,12.6 112,18.6 104,18.6 L16,18.6 C8,18.6 2.4,12.6 1.8,4.4 C1.6,2 4.6,1.6 5.6,3.2 C8,7 11,10 16,10 Z';
  const binding = x => `<path d="M${x - 8},10 L${x - 8},6.4 C${x - 8},5 ${x - 7},4.2 ${x - 5.6},4.2 L${x + 6},4.2 C${x + 7.6},4.2 ${x + 8.6},5.4 ${x + 8.6},7 L${x + 8.6},10 Z" fill="#3a4466" stroke="#1f2640" stroke-width="1.8" ${R}/>
<path d="M${x - 5},6.6 L${x + 5.6},6.6" stroke="${P.teal}" stroke-width="1.8" ${R}/>`;
  write('board.svg', svg(120, 40, `<defs><clipPath id="dk"><path d="${DECK}"/></clipPath></defs>
${binding(39)}${binding(81)}
<path d="${DECK}" fill="#d8435a"/>
<g clip-path="url(#dk)">
  <rect x="0" y="15.6" width="120" height="4" fill="#ad2c44"/>
  <path d="M4,13 L116,13" stroke="#ffffff" stroke-width="2.2"/>
  <path d="M6.4,7.6 C9,10.6 12,12.4 16,12.6 M113.6,7.6 C111,10.6 108,12.4 104,12.6" fill="none" stroke="#ffffff" stroke-width="1.6"/>
</g>
<path d="${DECK}" fill="none" stroke="#6e1526" stroke-width="2.6" ${R}/>
<path d="M22,10.6 L36,10.6 M46,10.6 L74,10.6" stroke="#ff9aa8" stroke-width="1.4" ${R}/>`));
}

/* ============================== BUBBLE ============================== */
write('bubble.svg', svg(80, 80, `<defs>
  <radialGradient id="bf" cx=".42" cy=".4" r=".62">
    <stop offset="0" stop-color="#ffffff" stop-opacity=".02"/><stop offset=".7" stop-color="#ffffff" stop-opacity=".06"/>
    <stop offset=".9" stop-color="#e8f4ff" stop-opacity=".22"/><stop offset="1" stop-color="#ffffff" stop-opacity=".36"/>
  </radialGradient>
  <linearGradient id="bi" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#ffb3dc"/><stop offset=".35" stop-color="#a8f0ff"/><stop offset=".65" stop-color="#c8b8ff"/><stop offset="1" stop-color="#fff0a0"/>
  </linearGradient>
</defs>
<circle cx="40" cy="40" r="37" fill="url(#bf)"/>
<circle cx="40" cy="40" r="38.2" fill="none" stroke="#5b6aa0" stroke-opacity=".38" stroke-width="1.8"/>
<circle cx="40" cy="40" r="36.6" fill="none" stroke="url(#bi)" stroke-width="3" opacity=".95"/>
<circle cx="40" cy="40" r="34.6" fill="none" stroke="#ffffff" stroke-opacity=".55" stroke-width="1.2"/>
<path d="M14.6,38 C14.6,25 24,15.4 36,14.2" fill="none" stroke="#ffffff" stroke-width="5.6" opacity=".9" ${R}/>
<path d="M16.2,47 C16,45.6 15.8,44.2 15.8,42.8" fill="none" stroke="#ffffff" stroke-width="3.6" opacity=".8" ${R}/>
<ellipse cx="57" cy="61.6" rx="3.6" ry="2.2" transform="rotate(-40 57 61.6)" fill="#ffffff" opacity=".85"/>
<path d="M66.2,48 C65.4,54 62.6,58.4 59.4,61" fill="none" stroke="#ffffff" stroke-width="1.6" opacity=".55" ${R}/>`));

/* ============================== GEMS ============================== */
// Chubby round-brilliant side view, centre (24,26). Same shape, only colour differs.
const GEM = {
  blue: { base: '#5cc8ff', light: '#b4e8ff', dark: '#2f92d6', deep: '#1f6fae', line: '#14457a' },
  mint: { base: '#46d9a0', light: '#a8f5d6', dark: '#24a876', deep: '#17845a', line: '#0e5a3e' },
  pink: { base: '#ff7ab8', light: '#ffc4e0', dark: '#e04d93', deep: '#b83274', line: '#7e1d4e' },
};
// key points: table 14..34 @ y 9, girdle 3..45 @ y 21, culet (24,44)
const G = { tl: [14, 9], tr: [34, 9], gl: [3, 21], gr: [45, 21], cu: [24, 44.6] };
const GEM_OUT = `M${G.tl} L${G.tr} L${G.gr} L${G.cu} L${G.gl} Z`;
function gem(c) {
  const poly = (pts, fill) => `<path d="M${pts.map(p => p.join(',')).join(' L')} Z" fill="${fill}"/>`;
  return `${poly([G.gl, G.tl, [19, 21]], c.light)}
${poly([G.tl, G.tr, [29, 21], [19, 21]], c.base)}
${poly([G.tr, G.gr, [29, 21]], c.dark)}
${poly([G.gl, [19, 21], [16, 32]], c.base)}
${poly([[19, 21], [29, 21], G.cu, [16, 32]], c.dark)}
${poly([[19, 21], [29, 21], [24, 40]], c.base)}
${poly([[29, 21], G.gr, [32, 32]], c.deep)}
${poly([[29, 21], [32, 32], G.cu], c.deep)}
${poly([G.gl, [16, 32], G.cu], c.base)}
<g fill="none" stroke="${c.line}" stroke-width="1.1" opacity=".55" ${R}>
  <path d="M${G.gl} L${G.gr} M${G.tl} L19,21 L24,9 M${G.tr} L29,21 L24,9 M19,21 L${G.cu} L29,21 M${G.gl} L16,32 L${G.cu} M${G.gr} L32,32 L${G.cu} M16,32 L19,21 M32,32 L29,21"/>
</g>
<path d="${GEM_OUT}" fill="none" stroke="${c.line}" stroke-width="2.6" ${R}/>
<path d="M15.6,11 L22,11 L18.4,18.6 L8.6,19.4 Z" fill="#ffffff" opacity=".92"/>
${st('M9,24 L14,30', 1.8, '#ffffff', ' opacity=".7"')}
${sparkle(39.6, 7, 3.8, '#ffffff', null)}${sparkle(7.6, 32, 2.6, '#ffffff', null)}`;
}
for (const k of Object.keys(GEM)) write(`gem_${k}.svg`, svg(48, 48, gem(GEM[k])));

/* ============================== SHIELD (HUD) ============================== */
{
  const paw = (x, y, s) => `<g fill="#ffffff" stroke="#3c5aa0" stroke-width="${f1(1.1 / s)}" transform="translate(${x} ${y}) scale(${s})">
<path d="M0,1 C3.6,1 6.4,3.8 6.4,6.4 C6.4,8.6 4.6,9.4 2.8,9 C1.6,8.8 1,8.4 0,8.4 C-1,8.4 -1.6,8.8 -2.8,9 C-4.6,9.4 -6.4,8.6 -6.4,6.4 C-6.4,3.8 -3.6,1 0,1 Z"/>
<ellipse cx="-6.4" cy="-1" rx="2.2" ry="2.8" transform="rotate(-24 -6.4 -1)"/><ellipse cx="-2.3" cy="-4.6" rx="2.2" ry="2.9" transform="rotate(-8 -2.3 -4.6)"/>
<ellipse cx="2.3" cy="-4.6" rx="2.2" ry="2.9" transform="rotate(8 2.3 -4.6)"/><ellipse cx="6.4" cy="-1" rx="2.2" ry="2.8" transform="rotate(24 6.4 -1)"/></g>`;
  write('shield.svg', svg(48, 48, `<defs>
  <radialGradient id="sf" cx=".42" cy=".4" r=".62"><stop offset="0" stop-color="#bfeaff" stop-opacity=".35"/><stop offset=".75" stop-color="#7cc8ff" stop-opacity=".45"/><stop offset="1" stop-color="#4f8fe0" stop-opacity=".75"/></radialGradient>
  <linearGradient id="si" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9ed2"/><stop offset=".4" stop-color="#7ff0ff"/><stop offset=".7" stop-color="#b9a6ff"/><stop offset="1" stop-color="#fff08a"/></linearGradient>
</defs>
<circle cx="24" cy="24" r="20.4" fill="url(#sf)" stroke="#3c5aa0" stroke-width="2.6"/>
<circle cx="24" cy="24" r="18.4" fill="none" stroke="url(#si)" stroke-width="3"/>
${paw(24, 24.6, 1.05)}
<path d="M9.8,22 C10.2,15.4 14.6,10.6 20.4,9.4" fill="none" stroke="#ffffff" stroke-width="3" ${R}/>
${sparkle(37.4, 11, 3.6, '#ffffff', null)}`));
}

/* ============================== SNOWBALLS ============================== */
const SNOW = 'M8.6,30 C7.6,19.6 15,9.6 26,8.4 C37,7.2 47.4,13.6 48.6,25 C49.6,35.6 43.4,46 31.6,47.6 C19.4,49.2 9.6,41 8.6,30 Z';
function snowball(id, f2) {
  const lidA = f2 ? 'M16.4,27.4 C18.4,30.2 21.8,30.2 23.6,27.6' : 'M16.2,26.4 C18.2,29.6 21.8,29.6 23.8,26.4';
  const lidB = f2 ? 'M31.6,27.6 C33.6,30.4 37,30.4 38.8,27.4' : 'M31.4,26.4 C33.4,29.6 37,29.6 39,26.4';
  return `<defs><clipPath id="${id}"><path d="${SNOW}"/></clipPath></defs>
<path d="${SNOW}" fill="#f6faff"/>
<g clip-path="url(#${id})">
  <path d="M4,32 C16,44 38,44 54,26 L54,54 L4,54 Z" fill="#c9dcf2"/>
  <ellipse cx="40" cy="15" rx="3" ry="2" fill="#dbe8f7"/><ellipse cx="14" cy="38" rx="2.2" ry="1.5" fill="#b4cbe6"/>
  <ellipse cx="42" cy="38" rx="2.6" ry="1.6" fill="#b4cbe6"/><ellipse cx="29" cy="44" rx="2" ry="1.2" fill="#b4cbe6"/>
</g>
<path d="${SNOW}" fill="none" stroke="#4f6a90" stroke-width="3.6" ${R}/>
<path d="M13,22.6 C14,16.6 18.6,12.4 24,11.6" fill="none" stroke="#ffffff" stroke-width="3" ${R}/>
${st(lidA, 2.2, '#3d4f6e')}${st(lidB, 2.2, '#3d4f6e')}
${f2 ? '' : st('M16.8,25 L15.4,23.6 M23.2,25 L24.6,23.6 M31.8,25 L30.4,23.6 M38.6,25 L40,23.6', 1.3, '#3d4f6e')}
<ellipse cx="15" cy="33.4" rx="3.2" ry="2" fill="#ff9ab8" opacity=".65"/><ellipse cx="40.6" cy="33.4" rx="3.2" ry="2" fill="#ff9ab8" opacity=".65"/>
${f2 ? `<ellipse cx="27.8" cy="35.2" rx="1.9" ry="2.3" fill="#4a5c7e"/>`
    : st('M25.2,34.2 C26.6,35.6 29,35.6 30.4,34.2', 1.8, '#3d4f6e')}
${f2 ? `${st('M42,2.6 L49.6,2.6 L42,10.2 L49.6,10.2', 4.6, '#6d86a8')}${st('M42,2.6 L49.6,2.6 L42,10.2 L49.6,10.2', 2, '#ffffff')}`
    : `${st('M45.4,5.4 L49.4,5.4 L45.4,9.4 L49.4,9.4', 3.6, '#6d86a8')}${st('M45.4,5.4 L49.4,5.4 L45.4,9.4 L49.4,9.4', 1.5, '#ffffff')}`}`;
}
write('snowball.svg', svg(56, 56, snowball('s1', false)));
write('snowball_2.svg', svg(56, 56, snowball('s2', true)));

/* ============================== ICE HOLE ============================== */
// snowy raised rim seen from the side-front, dark teal water, mouth centre (60,16), bottom ≈ y 34.
{
  const MOUND = 'M3,34 C10,27 14,13 30,9.6 C46,6.6 74,6.6 90,9.6 C106,13 110,27 117,34 Z';
  write('icehole.svg', svg(120, 40, `<defs><clipPath id="ih"><path d="${MOUND}"/></clipPath><clipPath id="iw"><ellipse cx="60" cy="17" rx="32" ry="6.4"/></clipPath></defs>
<path d="${MOUND}" fill="#eef5ff"/>
<g clip-path="url(#ih)">
  <path d="M0,25 C30,32 90,32 120,25 L120,40 L0,40 Z" fill="#c4d6ee"/>
  <path d="M93,8 C103,14 107,24 111,36 L120,36 L120,6 Z" fill="#d3e1f3"/>
  <path d="M18,30 C24,27.6 30,27.6 36,30 M76,31 C82,28.6 90,28.6 98,31" fill="none" stroke="#a9c1e0" stroke-width="1.6" ${R}/>
</g>
<path d="M3,34 C10,27 14,13 30,9.6 C46,6.6 74,6.6 90,9.6 C106,13 110,27 117,34" fill="none" stroke="#5f7ea6" stroke-width="2.6" ${R}/>
<path d="M2,34 L118,34" stroke="#5f7ea6" stroke-width="1.6" opacity=".35" ${R}/>
<ellipse cx="60" cy="16" rx="38" ry="8.8" fill="#ffffff" stroke="#5f7ea6" stroke-width="2.4"/>
<ellipse cx="60" cy="17" rx="32" ry="6.4" fill="#1d5b6e"/>
<g clip-path="url(#iw)">
  <path d="M26,13 C40,9.6 80,9.6 94,13 L94,15.6 C80,12.6 40,12.6 26,15.6 Z" fill="#103d4c"/>
  <ellipse cx="60" cy="19" rx="18" ry="2.6" fill="none" stroke="#5fb8c8" stroke-width="1.4" opacity=".8"/>
  <ellipse cx="60" cy="19" rx="8" ry="1.2" fill="none" stroke="#8fe0e8" stroke-width="1.2" opacity=".8"/>
</g>
<path d="M26,11.4 C36,8.4 50,7.6 60,7.6" fill="none" stroke="#ffffff" stroke-width="2" opacity=".9" ${R}/>
<path d="M30,23.8 C42,26 78,26 90,23.8" fill="none" stroke="#9fc0e4" stroke-width="1.4" ${R}/>
<ellipse cx="22" cy="26" rx="3.2" ry="1.4" fill="#ffffff"/><ellipse cx="96" cy="28" rx="3.6" ry="1.5" fill="#b6cbe6"/>`));
}

/* ============================== HUD ============================== */
const HEART = 'M24,42 C14,35 5,28 5,18 C5,11 10,6.5 16,6.5 C20,6.5 22.6,8.6 24,11.4 C25.4,8.6 28,6.5 32,6.5 C38,6.5 43,11 43,18 C43,28 34,35 24,42 Z';
write('heart_full.svg', svg(48, 48, `<path d="${HEART}" fill="#ff5a6e" stroke="#8a1a33" stroke-width="3.4" ${R}/>
<path d="M8,20 C9,30 18,36 24,40 C30,36 39,30 40,20 C37,28 30,33 24,36 C18,33 11,28 8,20 Z" fill="#e23a55"/>
<path d="M11,15 C12,12 14,10.6 17,10.4" fill="none" stroke="#fff" stroke-width="3.2" opacity=".95" ${R}/>
<circle cx="11" cy="19.4" r="1.7" fill="#fff" opacity=".9"/>
<circle cx="34.6" cy="16.6" r="2.6" fill="#ffd0d6" stroke="#8a1a33" stroke-width="1.2"/>
<path d="M33.2,16.6 L36,16.6" stroke="#8a1a33" stroke-width="1" ${R}/>`));
write('heart_empty.svg', svg(48, 48, `<path d="${HEART}" fill="#2a2850" fill-opacity=".32" stroke="#5a4680" stroke-width="3.4" ${R}/>
<path d="M24,36.6 C16,31 9.6,25.6 9.6,18.4 C9.6,13.6 12.6,10.8 16.2,10.8 C19.6,10.8 21.6,13 24,16.6 C26.4,13 28.4,10.8 31.8,10.8 C35.4,10.8 38.4,13.6 38.4,18.4 C38.4,25.6 32,31 24,36.6 Z" fill="none" stroke="#efe0f6" stroke-width="2" stroke-dasharray="2.4 3" opacity=".9" ${R}/>`));

// Gem crate: a small wooden crate on teal sled runners, a blue gem peeking out of the top.
{
  const c = GEM.blue;
  const gemTop = `<g transform="translate(20 1.6) scale(.5)"><path d="${GEM_OUT}" fill="${c.base}" stroke="${c.line}" stroke-width="4.4" ${R}/>
<path d="M14,9 L34,9 L29,21 L19,21 Z" fill="${c.light}"/><path d="M34,9 L45,21 L29,21 Z" fill="${c.dark}"/></g>
<g transform="translate(33 4) scale(.4)"><path d="${GEM_OUT}" fill="${GEM.pink.base}" stroke="${GEM.pink.line}" stroke-width="5" ${R}/>
<path d="M14,9 L34,9 L29,21 L19,21 Z" fill="${GEM.pink.light}"/></g>`;
  write('box.svg', svg(64, 56, `${gemTop}
<path d="M6,18 L58,18 L56,44 L8,44 Z" fill="#d79a5c" stroke="#6b3a17" stroke-width="2.8" ${R}/>
<path d="M44,18 L58,18 L56,44 L46,44 C48,34 47,26 44,18 Z" fill="#b97a3e"/>
<path d="M7,27 L57,27 M7.6,35.6 L56.4,35.6" stroke="#9a6230" stroke-width="1.8"/>
<path d="M6,18 L58,18 L56,44 L8,44 Z" fill="none" stroke="#6b3a17" stroke-width="2.8" ${R}/>
<path d="M4,15.4 L60,15.4 C61.4,15.4 62,16.4 61.6,17.6 L60.6,20.6 L3.4,20.6 L2.4,17.6 C2,16.4 2.6,15.4 4,15.4 Z" fill="#e8b47a" stroke="#6b3a17" stroke-width="2.4" ${R}/>
<path d="M14,22 L14,42 M32,22 L32,42 M50,22 L50,42" stroke="#6b3a17" stroke-width="1.6" opacity=".5"/>
<circle cx="14" cy="24" r="1.4" fill="${P.metal}" stroke="#6b3a17" stroke-width=".8"/><circle cx="50" cy="24" r="1.4" fill="${P.metal}" stroke="#6b3a17" stroke-width=".8"/>
${st('M10,23.6 L10,40', 2, '#f2c993')}
<path d="M10,44 L10,49 M54,44 L54,49" stroke="${P.tealLine}" stroke-width="3.4" ${R}/>
<path d="M3,49 L56,49 C60,49 62,47 62.6,44.6" fill="none" stroke="${P.tealLine}" stroke-width="5.6" ${R}/>
<path d="M3,49 L56,49 C60,49 62,47 62.6,44.6" fill="none" stroke="${P.teal}" stroke-width="2.8" ${R}/>
${sparkle(55, 8, 3.6, '#ffffff', '#2f6fae', 1)}`));
}

// Jump button icon: chunky up arrow + a spring coil under it.
write('jump.svg', svg(48, 48, `<path d="M24,3.6 L41,21 C42,22 41.4,23.6 40,23.6 L31.4,23.6 L31.4,30 C31.4,31.6 30.2,32.6 28.6,32.6 L19.4,32.6 C17.8,32.6 16.6,31.6 16.6,30 L16.6,23.6 L8,23.6 C6.6,23.6 6,22 7,21 Z" fill="#ffffff" stroke="#2c3778" stroke-width="3.2" ${R}/>
<path d="M27,21 L34.6,21 L24,10.4 Z M27.2,23 L27.2,29.6 L29.2,29.6 L29.2,23 Z" fill="#c9d4ff"/>
${st('M12.6,20.4 L22,10.6', 2, '#ffffff')}
${st('M15,36 L33,37.6 L15,40.6 L33,42.2 L15,45', 3.2 + 3, '#2c3778')}
${st('M15,36 L33,37.6 L15,40.6 L33,42.2 L15,45', 3.2, '#ffd23f')}
${sparkle(41, 8, 4.4, '#fff3a6', '#b07a00', 1.2)}`));

/* ============================== ICON ============================== */
function inner(name, pre) {
  const s = fs.readFileSync(path.join(OUT, name + '.svg'), 'utf8');
  return s.replace(/^<svg[^>]*>\n?/, '').replace(/<\/svg>\s*$/, '')
    .replace(/id="(\w+)"/g, `id="${pre}_$1"`).replace(/url\(#(\w+)\)/g, `url(#${pre}_$1)`);
}
{
  const stars = [[40, 60, 2.6], [78, 22, 2], [196, 30, 2.4], [230, 104, 1.8], [24, 112, 1.6], [128, 16, 1.6], [214, 150, 1.6], [150, 50, 1.4], [100, 70, 1.4]];
  // Sprocket (happy) as a big head close-up peeking over a snowy hill; gem bubble top-right; aurora ribbon + stars.
  const S = 2.8, HX = 70, HY = 182;               // body centre in icon coords: head close-up (head centre ≈ 126,134), body cropped by the snow
  const BS = 0.95, BX = 208, BY = 50;              // gem bubble centre
  write('icon.svg', svg(256, 256, `<defs>
  <radialGradient id="ibg" cx=".5" cy=".36" r=".78"><stop offset="0" stop-color="#2c3f8e"/><stop offset=".6" stop-color="#1a2462"/><stop offset="1" stop-color="#0f1640"/></radialGradient>
  <linearGradient id="iau" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3dffb0" stop-opacity="0"/><stop offset=".25" stop-color="#3dffb0" stop-opacity=".7"/><stop offset=".65" stop-color="#7a7dff" stop-opacity=".65"/><stop offset="1" stop-color="#c06bff" stop-opacity="0"/></linearGradient>
</defs>
<rect width="256" height="256" fill="url(#ibg)"/>
<path d="M-10,96 C40,40 90,110 140,64 C180,28 220,60 266,30 L266,70 C220,100 180,68 140,104 C90,150 40,84 -10,136 Z" fill="url(#iau)" opacity=".85"/>
<path d="M-10,112 C40,60 90,128 140,82 C180,48 220,78 266,50" fill="none" stroke="#b8ffe0" stroke-width="2" opacity=".45"/>
${stars.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff8d8"/>`).join('')}
${sparkle(228, 196, 6, '#fff8d8', null)}${sparkle(30, 176, 5, '#fff8d8', null)}
<g transform="translate(${f1(BX - 24 * BS * 1.15)},${f1(BY - 26 * BS * 1.15)}) scale(${f1(BS * 1.15)})">${inner('gem_blue', 'igm')}</g>
<g transform="translate(${f1(BX - 40 * BS)},${f1(BY - 40 * BS)}) scale(${BS})">${inner('bubble', 'ibu')}</g>
<g transform="translate(${f1(HX - 60 * S)},${f1(HY - 54 * S)}) scale(${S})">${inner('sprocket_happy', 'isp')}</g>
<path d="M-10,256 L-10,232 C50,206 206,208 266,230 L266,256 Z" fill="#dfe9fb"/>
<path d="M-10,232 C50,206 206,208 266,230" fill="none" stroke="#ffffff" stroke-width="3" opacity=".9"/>
<path d="M-10,256 L-10,246 C60,236 200,238 266,250 L266,256 Z" fill="#b9cbea"/>`));
}

// The magnet power-up was replaced by the shield bubble: remove the stale asset if it is still there.
for (const old of ['magnet.svg']) { const p = path.join(OUT, old); if (fs.existsSync(p)) fs.unlinkSync(p); }
console.log('wrote to', OUT);
