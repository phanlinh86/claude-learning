// Generates Tilly's Firefly Tower character + item SVGs (DESIGN §3, §4.1). 100% original hand-written artwork.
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

// 4-point sparkle
const sparkle = (x, y, s, c = '#fffbe0', line = '#c7861a', sw = 1.2) =>
  `<path d="M${x},${y - s} C${f1(x + s * .18)},${f1(y - s * .2)} ${f1(x + s * .2)},${f1(y - s * .18)} ${x + s},${y} C${f1(x + s * .2)},${f1(y + s * .18)} ${f1(x + s * .18)},${f1(y + s * .2)} ${x},${y + s} ` +
  `C${f1(x - s * .18)},${f1(y + s * .2)} ${f1(x - s * .2)},${f1(y + s * .18)} ${x - s},${y} C${f1(x - s * .2)},${f1(y - s * .18)} ${f1(x - s * .18)},${f1(y - s * .2)} ${x},${y - s} Z" fill="${c}"${line ? ` stroke="${line}" stroke-width="${sw}"` : ''} ${R}/>`;
const st = (d, w, c, extra = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" ${R}${extra}/>`;
const fp = (d, fill, line, w, extra = '') => `<path d="${d}" fill="${fill}"${line ? ` stroke="${line}" stroke-width="${w}"` : ''} ${R}${extra}/>`;
// a limb: thick outlined stroke (outline pass + fill pass)
const limb = (d, w, fill, line, ol) => st(d, w + ol * 2, line) + st(d, w, fill);

/* ============================== PALETTE ============================== */
const P = {
  fur: '#8a5636', furShade: '#6c3f25', furHi: '#b47d55', furFar: '#714328', line: '#4a2a18',
  cream: '#f6e2c4', creamShade: '#e2c29a',
  pad: '#5a341e', padHi: '#7c4c2e',
  cape: '#d8435a', capeShade: '#ac2a42', capeHi: '#f27f8e', capeLine: '#7a1f2e',
  gold: '#f6c445', goldLine: '#8a5a10', goldHi: '#fff1b0',
  eye: '#26150c', nose: '#33190d', cheek: '#ff8b86', mouth: '#6a2418', tongue: '#ff8fa0', whisker: '#6b4a34',
};

/* ============================== TILLY ============================== */
// Body centre (60,54) = world (otter.x, otter.y); feet line y = 94. Faces right. Identical torso/head in all frames;
// only face, ears, arms, near hind leg, tail and cape change.
const SW = 3.6;                                   // outline in sprite units (×0.8 at drawn size ≈ 2.9 px)
const TORSO = 'M28,80 C24,64 34,50 52,45 C64,41.5 76,44 80,54 C83,64 82,80 74,88 C64,95 34,94 28,80 Z';
const HEAD = { cx: 81, cy: 34, rx: 20, ry: 16.6 };
const MUZZLE = { cx: 99, cy: 40, rx: 10.4, ry: 7.4 };
const headC = (extra) => `<ellipse cx="${HEAD.cx}" cy="${HEAD.cy}" rx="${HEAD.rx}" ry="${HEAD.ry}" ${extra}/>`;

// small round ears; 'flat' = pressed back (bonk)
function ears(frame, far) {
  const flat = frame === 'bonk', perk = frame === 'jump' || frame === 'happy';
  const e = far ? (flat ? [68, 20.4, 4, 2.4, -24] : [70.6, perk ? 18.6 : 19.4, 3.6, 3.5, 0])
    : (flat ? [62.6, 26.6, 4.4, 2.6, -30] : [64.4, perk ? 24.2 : 25, 4, 3.9, 0]);
  const [x, y, rx, ry, rot] = e;
  return `<g transform="rotate(${rot} ${x} ${y})"><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${far ? P.furFar : P.fur}" stroke="${P.line}" stroke-width="${SW * .8}"/>
${far ? '' : `<ellipse cx="${f1(x + .4)}" cy="${f1(y + .6)}" rx="${f1(rx * .5)}" ry="${f1(ry * .48)}" fill="${P.pad}"/>`}</g>`;
}

// thick tapered otter tail, from the rump
const TAILS = {
  skate: 'M37,71 C24,73 12,80 3.6,88.6 C2.4,90 3.4,92 5.4,91.6 C16,90.4 27,90.6 39,89.4 Z',
  push: 'M37,71 C24,72 12,77 3,84 C1.8,85.4 2.8,87.4 4.6,87 C16,86.6 27,89 39,89.4 Z',
  jump: 'M37,71 C25,71 13,72.6 3,76.6 C1.4,77.4 1.8,79.6 3.6,79.8 C15,82 26,87 38,89 Z',
  happy: 'M37,71 C25,69 14,63 10,54.6 C9.2,52.8 11.2,51.6 12.4,53 C9.4,66 22,83 38.6,88.6 Z',
  bonk: 'M37,73 C25,79 14,86 4,91.6 C2.6,92.4 3.2,94.2 5,94 C16,93.4 28,92.6 39,90 Z',
};
const TAIL_SHADE = {
  skate: 'M6,90.6 C16,88 26,86.8 38,86 L39,89.4 C27,90.6 16,90.4 5.4,91.6 Z',
  push: 'M5,86.4 C16,84.4 26,85 38,86 L39,89.4 C27,89 16,86.6 4.6,87 Z',
  jump: 'M4,79.4 C15,80.4 26,84 38,85.6 L38,89 C26,87 15,82 3.6,79.8 Z',
  happy: 'M12,56 C14,68 24,80 38,85.2 L38.6,88.6 C22,83 9.4,66 12.4,53 Z',
  bonk: 'M5.6,93.6 C16,91 28,89 38.6,87 L39,90 C28,92.6 16,93.4 5,94 Z',
};
const TAIL_HI = {
  skate: 'M33,74.4 C24,76 16,80 10,84.6', push: 'M33,74.2 C24,75 16,78 10,81.4', jump: 'M33,74 C24,74 16,75 9,77',
  happy: 'M33,73.6 C25,72 18,67 14.6,61', bonk: 'M33,76.6 C24,80 17,84 11,88',
};
function tail(f) {
  return `${fp(TAILS[f], P.fur, P.line, SW)}${fp(TAIL_SHADE[f], P.furShade)}${st(TAIL_HI[f], 2.4, P.furHi)}
${fp(TAILS[f], 'none', P.line, SW)}`;
}

// cape: the flowing part behind the body (back layer), per frame
const CAPES = {
  skate: 'M70,45 C58,38.6 40,38.4 24,44 C17,46.6 12,49.6 7,49.4 C10.6,53.4 11.6,57 10,61.4 C17,59.6 22.4,61 27,63.6 C29,59 34,57 39,57.4 C46,52.6 56,50 68,53 Z',
  push: 'M70,45 C58,37 40,35 23,39 C16,40.6 10,42.6 5,41.6 C8,46 8.6,49.6 6.6,54 C13.4,53 19,54.6 23.6,57.6 C26,53 31,51.6 36,52.6 C44,49 56,48 68,53 Z',
  happy: 'M70,45 C58,40 42,41 28,47 C21,50 16,54 11,54.6 C14,58 14.6,61.4 13,65.4 C19.6,63.6 25,64.6 29.6,67 C31.6,62.4 36,60 41,60 C48,54.6 57,51.6 68,53 Z',
  jump: 'M70,46 C67,24 50,7 31,8.6 C17,9.8 7,21 7.4,34.6 C11.4,32 15.4,32.6 18,36.4 C21.4,32.6 27,33 29.6,37.6 C34,35.4 39,37.4 41,42 C49,42 58,46 68,54 Z',
  bonk: 'M70,46 C58,45 44,50 37,59 C32,66 30.6,74 31.6,82.6 C35,80 39,80.6 41.6,83.4 C43.4,79 47,77 50.6,77.6 C51,68 57,59 68,55 Z',
};
const CAPE_SHADE = {
  skate: 'M10,61.4 C17,59.6 22.4,61 27,63.6 C29,59 34,57 39,57.4 C46,52.6 56,50 68,53 L66,50 C52,48 38,51 26,57 C20,56.6 15,57.6 10,61.4 Z',
  push: 'M6.6,54 C13.4,53 19,54.6 23.6,57.6 C26,53 31,51.6 36,52.6 C44,49 56,48 68,53 L66,50 C52,46 38,46.6 24,51.6 C18,50.6 12,51.4 6.6,54 Z',
  happy: 'M13,65.4 C19.6,63.6 25,64.6 29.6,67 C31.6,62.4 36,60 41,60 C48,54.6 57,51.6 68,53 L66,50.4 C53,49 40,53 29,60 C23,59.4 17.6,61.4 13,65.4 Z',
  jump: 'M7.4,34.6 C11.4,32 15.4,32.6 18,36.4 C21.4,32.6 27,33 29.6,37.6 C34,35.4 39,37.4 41,42 C49,42 58,46 68,54 L64,44 C54,36 40,30 28,30 C20,26 12,28 7.4,34.6 Z',
  bonk: 'M31.6,82.6 C35,80 39,80.6 41.6,83.4 C43.4,79 47,77 50.6,77.6 C51,68 57,59 68,55 L62,53 C52,58 46,66 44,74 C40,74 35,77 31.6,82.6 Z',
};
const CAPE_HI = {
  skate: 'M64,43.6 C52,40.6 38,41 26,46', push: 'M64,43 C52,39 38,38.6 25,41.6', happy: 'M64,44 C53,42 40,43.4 29,48.6',
  jump: 'M60,30 C55,20 45,13 33,12.6', bonk: 'M62,48 C52,49 44,54 39,61',
};
function cape(f) {
  return `${fp(CAPES[f], P.cape, P.capeLine, SW)}${fp(CAPE_SHADE[f], P.capeShade)}${st(CAPE_HI[f], 2.4, P.capeHi)}
${fp(CAPES[f], 'none', P.capeLine, SW)}`;
}
// collar band + gold clasp at the throat (front layer, identical except a tiny droop in bonk)
function collar() {
  const band = 'M63.6,47 C69,51.6 76,53.4 83.6,52.4';
  return `${limb(band, 4.6, P.cape, P.capeLine, SW * .7)}${st('M65.6,47.4 C70,50.4 75.6,51.8 81.6,51.4', 1.4, P.capeHi)}
<circle cx="83.4" cy="52.4" r="3.6" fill="${P.gold}" stroke="${P.goldLine}" stroke-width="1.8"/><circle cx="82.4" cy="51.4" r="1.1" fill="${P.goldHi}"/>`;
}

// shared torso + head silhouette (outline pass, fills, cel shade, highlight)
function otterBase(id) {
  const OL = `fill="${P.line}" stroke="${P.line}" stroke-width="${SW * 2}" ${R}`;
  return `<defs>
  <clipPath id="${id}t"><path d="${TORSO}"/></clipPath>
  <clipPath id="${id}h">${headC('')}</clipPath>
</defs>
<path d="${TORSO}" ${OL}/>${headC(OL)}
<path d="${TORSO}" fill="${P.fur}"/>
<g clip-path="url(#${id}t)">
  <path d="M20,74 C30,86 48,90 64,86 L64,100 L20,100 Z" fill="${P.furShade}"/>
  <ellipse cx="77" cy="70" rx="11.6" ry="24" fill="${P.cream}"/>
  <path d="M64,84 C70,86 76,84 82,78 L82,100 L64,100 Z" fill="${P.creamShade}"/>
  ${st('M40,86 C40,76 47,70 56,71', 2, P.furShade)}
</g>
${st('M33,64 C36,55 43,49.6 51,47.6', 3, P.furHi)}
${headC(`fill="${P.fur}"`)}
<g clip-path="url(#${id}h)">
  <path d="M60,36 C64,46 70,51 78,52 L78,60 L60,60 Z" fill="${P.furShade}"/>
  <ellipse cx="95" cy="43" rx="17" ry="13.4" fill="${P.cream}"/>
  <path d="M80,50 C88,53 96,52 100,48 L100,60 L80,60 Z" fill="${P.creamShade}"/>
</g>
${st('M66,27 C68.6,22.4 73.4,19.6 79,19', 3, P.furHi)}`;
}
const MUZZLE_SVG = `<ellipse cx="${MUZZLE.cx}" cy="${MUZZLE.cy}" rx="${MUZZLE.rx}" ry="${MUZZLE.ry}" fill="${P.cream}" stroke="${P.line}" stroke-width="${SW * .72}"/>
<path d="M90.6,42.6 C94,46 102,46.6 106.6,42.4 C105,45.4 101.6,46.8 98,46.8 C94.6,46.8 92,45 90.6,42.6 Z" fill="${P.creamShade}"/>
<g fill="${P.whisker}"><circle cx="99.6" cy="40.6" r=".75"/><circle cx="102.4" cy="41.4" r=".75"/><circle cx="100.6" cy="43.2" r=".75"/></g>
<path d="M101.8,34.4 C101.6,32 104,31 106.2,31.4 C108.4,31.8 109.4,33.6 108.4,35.4 C107.4,37.2 105.6,37.8 104.4,37.6 C102.8,37.4 101.9,36.2 101.8,34.4 Z" fill="${P.nose}"/>
<ellipse cx="105.4" cy="33" rx="1.4" ry=".9" fill="#fff" opacity=".85"/>`;
const WHISKERS = `<g stroke="${P.whisker}" stroke-width="1.15" fill="none" ${R}>
<path d="M104,39.4 C108,37.6 112,36.8 116.4,36.6"/><path d="M104.6,41.4 C109,41 113,41.2 117,42.2"/><path d="M104,43.2 C108,44.4 111.4,45.8 114.6,47.8"/></g>`;
const cheek = (s = 1, op = .7) => `<ellipse cx="89" cy="40.4" rx="${f1(3.8 * s)}" ry="${f1(2.5 * s)}" fill="${P.cheek}" opacity="${op}"/>`;
const eyeOpen = (cx, cy, rx, ry, glint = 1) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${P.eye}"/>
<circle cx="${f1(cx + rx * .3)}" cy="${f1(cy - ry * .36)}" r="${f1(rx * .46 * glint)}" fill="#fff"/><circle cx="${f1(cx - rx * .34)}" cy="${f1(cy + ry * .42)}" r="${f1(rx * .2)}" fill="#fff" opacity=".85"/>`;
const EYE = [88.4, 30.2];
const NOSE_LINE = st('M105,37.6 L104.6,40', 1.6, P.mouth);
const FACE = {
  skate: () => `${eyeOpen(EYE[0], EYE[1], 4, 5)}${cheek()}${NOSE_LINE}
${st('M100.6,40.4 C102,42.6 104,42.6 104.6,40 C105.2,42.6 107.4,42.6 108.4,40.4', 1.7, P.mouth)}`,
  push: () => `${eyeOpen(EYE[0] + .3, EYE[1] + .3, 4, 4.7)}${st('M83.4,22.4 C85.8,21 89,21 91.4,22.6', 1.7, P.line)}${cheek()}${NOSE_LINE}
${st('M100.8,41 C102.4,42.4 104,42.2 104.6,40 C105.4,42.6 107.6,42.8 108.6,40.4', 1.7, P.mouth)}`,
  jump: () => `${eyeOpen(EYE[0], EYE[1] - .4, 4.5, 5.6, 1.1)}${cheek(1.05, .8)}${NOSE_LINE}
<path d="M100.4,40.6 C101,46.6 107.6,47 108.8,40.6 C106,41.6 103,41.6 100.4,40.6 Z" fill="${P.mouth}" stroke="${P.mouth}" stroke-width="1.4" ${R}/>
<path d="M102.2,44 C103.6,43 105.6,43 106.8,44 C105.6,45.6 103.4,45.6 102.2,44 Z" fill="${P.tongue}"/>`,
  happy: () => `${st('M83.2,30.6 C84.6,25 90.6,25 92,30.6', 2.8, P.eye)}${cheek(1.2, .9)}${NOSE_LINE}
<path d="M100.2,40.4 C100.8,47.4 108.4,47.8 109.4,40.4 C106.4,41.6 103,41.6 100.2,40.4 Z" fill="${P.mouth}" stroke="${P.mouth}" stroke-width="1.4" ${R}/>
<path d="M102.2,44.4 C103.6,43.2 105.8,43.2 107.2,44.4 C105.8,46 103.4,46 102.2,44.4 Z" fill="${P.tongue}"/>
${sparkle(102, 16, 4.2, '#fff6c8', '#c7861a', 1.1)}${sparkle(112, 25, 2.6, '#fff6c8', '#c7861a', 1)}`,
  bonk: () => `<circle cx="${EYE[0]}" cy="${EYE[1] + .4}" r="5.6" fill="#fff" stroke="${P.eye}" stroke-width="1.5"/>
<path d="M87.6,29.8 C87.6,28.6 89.2,28.6 89.2,30 C89.2,31.8 86,32 85.8,29.6 C85.6,26.8 90.6,26.4 91,30 C91.4,33.8 85.4,34.6 84.2,30.8" fill="none" stroke="${P.eye}" stroke-width="1.6" ${R}/>
${cheek(1, .5)}${NOSE_LINE}
${st('M100.2,42.4 C101.4,40.8 102.6,40.8 103.8,42.4 C105,44 106.2,44 107.6,42', 1.8, P.mouth)}`,
};

// near hind leg + feet. Feet bottoms on y = 94 (push: the back foot lowered to ≈ 100).
const foot = (x, y, rot, far) => `<g transform="rotate(${rot} ${x} ${y})"><path d="M${x - 9},${y + 3} C${x - 9.6},${y - 2.4} ${x - 5},${y - 4.6} ${x},${y - 4.6} C${x + 6},${y - 4.6} ${x + 10.4},${y - 1.4} ${x + 9.6},${y + 3} Z" fill="${far ? P.pad : P.furShade}" stroke="${P.line}" stroke-width="${SW * .75}" ${R}/>
${far ? '' : `<path d="M${x + 3},${y - 1.6} L${x + 3},${y + 2.2} M${x + 6.4},${y - 1} L${x + 6.4},${y + 2.2}" stroke="${P.line}" stroke-width="1.1" opacity=".55" ${R}/>`}</g>`;
function hind(f) {
  const farFoot = foot(71, 91, 0, true);
  let near;
  if (f === 'push') near = limb('M46,80 C40,86 34,91 30,95', 9, P.fur, P.line, SW * .9) + foot(27, 97, -8, false);
  else if (f === 'jump') near = foot(53, 91, 10, false);
  else near = foot(52, 91, 0, false);
  const haunch = st('M38,84 C39,75 46,70 54,71 C60,72 63,77 62,84', 2.2, P.furShade);
  return { far: farFoot, near: haunch + near };
}
// arms: [shoulder, elbow, paw] for near and far
const ARMS = {
  skate: { near: [[73, 58], [82, 67], [91, 72]], far: [[77, 56], [88, 63], [97, 68]] },
  push: { near: [[73, 58], [83, 64], [93, 64]], far: [[77, 56], [88, 63], [97, 68]] },
  jump: { near: [[73, 58], [85, 60], [96, 55]], far: [[77, 55], [88, 50], [97, 45]] },
  happy: { near: [[73, 58], [82, 62], [90, 55]], far: [[77, 56], [86, 54], [96, 52]] },
  bonk: { near: [[73, 58], [77, 68], [81, 78]], far: [[77, 56], [82, 66], [87, 75]] },
};
function arm(spec, far) {
  const [s, e, p] = spec;
  const d = `M${s[0]},${s[1]} Q${e[0]},${e[1]} ${p[0]},${p[1]}`;
  return limb(d, 7.6, far ? P.furFar : P.fur, P.line, SW * .8) +
    `<circle cx="${p[0]}" cy="${p[1]}" r="4.3" fill="${far ? P.pad : P.furShade}" stroke="${P.line}" stroke-width="${SW * .7}"/>` +
    (far ? '' : `<circle cx="${f1(p[0] - 1.2)}" cy="${f1(p[1] - 1.2)}" r="1.2" fill="${P.padHi}"/>`);
}

const FRAMES = Object.keys(FACE);
for (const f of FRAMES) {
  const id = 't' + f.slice(0, 2), h = hind(f), a = ARMS[f];
  const body = [
    cape(f),
    ears(f, true),
    tail(f),
    arm(a.far, true),
    h.far,
    otterBase(id),
    ears(f, false),
    MUZZLE_SVG,
    WHISKERS,
    FACE[f](),
    collar(),
    h.near,
    arm(a.near, false),
  ].join('\n');
  write(`tilly_${f}.svg`, svg(120, 100, body));
}

/* ============================== BALL ============================== */
// Curled-up Tilly, centre (50,50): brown back, thick tail wrapped round the bottom, cape over the top-left,
// cream face peeking out on the right with one happy eye, nose, whiskers and an ear.
{
  const C = 50, RO = 33;
  const TAILW = 'M14,62 C16,82 36,92 56,88 C70,85.6 80,78 84,68 C80,72 74,74 68,74 C60,80 44,82 32,76 C24,72 18,66 14,62 Z';
  const CAPEW = 'M20,36 C26,20 42,13 56,15 C50,22 44,26 36,30 C30,33 26,38 24,46 C21,44 19.4,40 20,36 Z';
  const FACEP = 'M58,58 C56,47 63,38 73,37.6 C83,37.4 89,45 88,54 C87,63 80,70 71,70 C64,70 59,65 58,58 Z';
  write('tilly_ball.svg', svg(100, 100, `<defs><clipPath id="bb"><circle cx="${C}" cy="${C}" r="${RO}"/></clipPath></defs>
<circle cx="${C}" cy="${C}" r="${RO}" fill="${P.fur}" stroke="${P.line}" stroke-width="${SW}"/>
<g clip-path="url(#bb)"><path d="M0,58 C20,80 66,90 100,62 L100,100 L0,100 Z" fill="${P.furShade}"/>
<ellipse cx="44" cy="58" rx="16" ry="11" fill="${P.cream}" opacity=".95"/></g>
${st('M26,30 C31,23 39,19 47,18', 3.2, P.furHi)}
${fp(CAPEW, P.cape, P.capeLine, SW * .85)}${st('M25,38 C29,28 38,22 48,19', 1.8, P.capeHi)}
<circle cx="56" cy="17" r="3.4" fill="${P.gold}" stroke="${P.goldLine}" stroke-width="1.6"/>
${fp(TAILW, P.fur, P.line, SW)}${fp('M18,66 C24,74 34,80 48,80 C58,80 64,78 68,74 C60,80 44,82 32,76 C26,73 21,70 18,66 Z', P.furShade)}
${st('M20,70 C28,82 44,88 60,84', 2.2, P.furHi)}
<ellipse cx="66" cy="38" rx="4.4" ry="4.2" fill="${P.fur}" stroke="${P.line}" stroke-width="${SW * .8}"/><ellipse cx="66.4" cy="38.6" rx="2.2" ry="2" fill="${P.pad}"/>
${fp(FACEP, P.cream, P.line, SW * .9)}
${fp('M60,62 C64,68 74,70 82,66 C78,69.6 74,70 71,70 C66,70 62,67 60,62 Z', P.creamShade)}
${st('M65,49 C66.4,44.6 71.6,44.6 73,49', 2.6, P.eye)}
<ellipse cx="68" cy="56" rx="3.4" ry="2.2" fill="${P.cheek}" opacity=".8"/>
<path d="M80,46.6 C80,44.6 82,43.8 83.8,44.2 C85.6,44.6 86.2,46.2 85.4,47.6 C84.6,49 83,49.4 82,49.2 C80.8,49 80,48 80,46.6 Z" fill="${P.nose}"/>
${st('M78.4,52.4 C79.6,54.2 81.6,54.2 82.6,52.2', 1.6, P.mouth)}
<g stroke="${P.whisker}" stroke-width="1.1" fill="none" ${R}><path d="M86,50 C89,49 92,48.8 95,49"/><path d="M86,52.6 C89,53 91.6,53.8 94.2,55.2"/></g>
<circle cx="35" cy="45" r="4" fill="${P.pad}" stroke="${P.line}" stroke-width="2.2"/><circle cx="43" cy="47.6" r="4" fill="${P.pad}" stroke="${P.line}" stroke-width="2.2"/>`));
}

/* ============================== SERVING TRAY ============================== */
// side-view silver serving tray used as a sled: deck top centre (60,10), raised rim, curled handles, bottom edge y ≈ 20.
{
  const T = { fill: '#c9d3e0', shade: '#a4b1c4', hi: '#ffffff', rim: '#6f7c90', line: '#4c5668' };
  const BODY = 'M10,7.6 L110,7.6 C112,7.6 112.6,9.4 111.4,10.8 L103,19 C102,20 101,20.4 99.4,20.4 L20.6,20.4 C19,20.4 18,20 17,19 L8.6,10.8 C7.4,9.4 8,7.6 10,7.6 Z';
  const handle = (x, dir) => `${st(`M${x},12 C${x + dir * 5},12 ${x + dir * 8.6},9 ${x + dir * 8.2},5.4 C${x + dir * 7.8},2.6 ${x + dir * 4.4},2.2 ${x + dir * 3.4},4.6 C${x + dir * 2.6},6.6 ${x + dir * 4.4},8 ${x + dir * 5.8},7`, 3.4 + 2.6, T.line)}
${st(`M${x},12 C${x + dir * 5},12 ${x + dir * 8.6},9 ${x + dir * 8.2},5.4 C${x + dir * 7.8},2.6 ${x + dir * 4.4},2.2 ${x + dir * 3.4},4.6 C${x + dir * 2.6},6.6 ${x + dir * 4.4},8 ${x + dir * 5.8},7`, 3.4, T.fill)}`;
  write('board.svg', svg(120, 40, `<defs><clipPath id="tr"><path d="${BODY}"/></clipPath></defs>
${handle(10.6, -1)}${handle(109.4, 1)}
<path d="${BODY}" fill="${T.fill}"/>
<g clip-path="url(#tr)">
  <rect x="0" y="16.4" width="120" height="6" fill="${T.shade}"/>
  <path d="M14,13.6 L106,13.6" stroke="${T.hi}" stroke-width="2"/>
  <rect x="0" y="6" width="120" height="4.4" fill="${T.rim}" opacity=".55"/>
</g>
<path d="${BODY}" fill="none" stroke="${T.line}" stroke-width="2.4" ${R}/>
<path d="M9,10.2 L111,10.2" stroke="${T.line}" stroke-width="1.4" opacity=".7"/>
<path d="M22,8.8 L40,8.8 M48,8.8 L56,8.8" stroke="#eef3fa" stroke-width="1.2" ${R}/>
${sparkle(92, 14.4, 2.6, '#ffffff', null)}`));
}

/* ============================== BUBBLE (kept from the sister game) ============================== */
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

/* ============================== FIREFLIES ============================== */
// Round little firefly in side view facing right, centre (24,26). Same shape; only the glow colour differs.
const FIREFLY = {
  gold: { glow: '#ffd84a', core: '#fff6c0', deep: '#e8a91a', halo: '#ffe27a' },
  mint: { glow: '#6ef0b0', core: '#e4fff0', deep: '#2fbf80', halo: '#8cf6c4' },
  rose: { glow: '#ff8fc8', core: '#ffe6f3', deep: '#e0589e', halo: '#ffb0d8' },
};
const FF = { plum: '#4a2f6a', plumHi: '#7a5aa0', line: '#2a1840', wing: '#e8f0ff' };
function firefly(c, id) {
  return `<defs><radialGradient id="${id}" cx=".5" cy=".5" r=".5">
  <stop offset="0" stop-color="${c.halo}" stop-opacity="1"/><stop offset=".5" stop-color="${c.halo}" stop-opacity=".6"/><stop offset="1" stop-color="${c.halo}" stop-opacity="0"/></radialGradient></defs>
<circle cx="17" cy="30" r="17.4" fill="url(#${id})"/>
<ellipse cx="22" cy="14.6" rx="8.6" ry="5.4" transform="rotate(-28 22 14.6)" fill="${FF.wing}" fill-opacity=".55" stroke="${FF.line}" stroke-width="1.4" stroke-opacity=".7"/>
${st('M30.6,15.6 C31,10.6 33,7.6 36.4,6.8', 1.5, FF.line)}${st('M33,16.6 C34.6,12.6 37.6,10.6 41,11', 1.5, FF.line)}
<circle cx="36.6" cy="6.8" r="1.6" fill="${FF.line}"/><circle cx="41" cy="11" r="1.6" fill="${FF.line}"/>
<circle cx="17" cy="30.4" r="12" fill="${c.glow}" stroke="${c.deep}" stroke-width="2"/>
<path d="M8,35 C10.6,41 19,43.6 25.6,39 C22,43 12,42.6 8,35 Z" fill="${c.deep}" opacity=".55"/>
<circle cx="14.6" cy="27" r="5.6" fill="${c.core}"/>
<ellipse cx="25.4" cy="24.4" rx="5.4" ry="5.8" fill="${FF.plum}" stroke="${FF.line}" stroke-width="2"/>
<circle cx="32.4" cy="21.6" r="6.8" fill="${FF.plum}" stroke="${FF.line}" stroke-width="2"/>
${st('M28.4,17.6 C30,16 32.4,15.6 34.4,16.4', 1.5, FF.plumHi)}
<circle cx="34.6" cy="20.6" r="1.5" fill="#fff"/>
${st('M33.6,24.4 C34.6,25.6 36.4,25.6 37.4,24.2', 1.2, '#fff')}
<ellipse cx="30.4" cy="24.2" rx="1.5" ry="1" fill="${c.glow}" opacity=".8"/>
<ellipse cx="17.4" cy="12.6" rx="7" ry="4.2" transform="rotate(-48 17.4 12.6)" fill="${FF.wing}" fill-opacity=".7" stroke="${FF.line}" stroke-width="1.4" stroke-opacity=".8"/>
${st('M14.4,11.4 C16,9.6 18,8.6 20,8.4', 1.1, '#ffffff', ' opacity=".9"')}
${sparkle(6.4, 17, 2.6, '#ffffff', null)}`;
}
for (const k of Object.keys(FIREFLY)) write(`firefly_${k}.svg`, svg(48, 48, firefly(FIREFLY[k], 'g' + k)));

/* ============================== MAGNET ============================== */
// red horseshoe magnet opening down, silver tips, two little spark lines; centre (24,24).
{
  const U = 'M14.4,33 L14.4,22 C14.4,16.6 18.6,12.4 24,12.4 C29.4,12.4 33.6,16.6 33.6,22 L33.6,33';
  write('magnet.svg', svg(48, 48, `${st(U, 10 + 5, '#7a1c16')}${st(U, 10, '#e0453a')}
${st('M12.2,30 L12.2,22 C12.2,15.6 17.4,10.4 24,10.4', 2.4, '#ff8a76')}
${st('M17.6,32 L17.6,22.6 C17.6,19 20.4,16 24,16', 1.8, '#b02a22', ' opacity=".7"')}
<path d="M8.4,31.6 L20.4,31.6 L20.4,40.4 C20.4,41.4 19.8,42 18.8,42 L10,42 C9,42 8.4,41.4 8.4,40.4 Z" fill="#dfe6ee" stroke="#7a1c16" stroke-width="2.4" ${R}/>
<path d="M27.6,31.6 L39.6,31.6 L39.6,40.4 C39.6,41.4 39,42 38,42 L29.2,42 C28.2,42 27.6,41.4 27.6,40.4 Z" fill="#dfe6ee" stroke="#7a1c16" stroke-width="2.4" ${R}/>
<path d="M10.6,34 L10.6,39.4 M29.8,34 L29.8,39.4" stroke="#ffffff" stroke-width="1.6" ${R}/>
<path d="M16,36 L18.6,36 L18.6,40 L16,40 Z M35.2,36 L37.8,36 L37.8,40 L35.2,40 Z" fill="#a9b6c6"/>
${st('M5,44.4 L2.4,46.6 M43,44.4 L45.6,46.6', 1.8, '#ffd84a')}${st('M3.4,36.6 L0.8,36.4 M44.6,36.6 L47.2,36.4', 1.8, '#ffd84a')}
${sparkle(40.4, 9, 3.6, '#fff6c8', '#c7861a', 1)}`));
}

/* ============================== PUMPKINS ============================== */
// round sleepy pumpkin, centre (28,30). Visible body ≈ 20 × 18 (= the old snowball's r ≈ 20 → 18 px when drawn at 50).
const PK = { fill: '#f08a2c', rib: '#d36a1a', hi: '#ffb766', line: '#7a3a10', stem: '#5f9a3a', stemLine: '#2e5a1e', leaf: '#7cc04a' };
const PK_BODY = 'M28,13.6 C31,12 36,12.2 40,13.6 C46,15.6 49,22 48.6,30 C48.4,39 43.6,47.4 36,48 C33,48.4 30.4,47.6 28,47.6 C25.6,47.6 23,48.4 20,48 C12.4,47.4 7.6,39 7.4,30 C7,22 10,15.6 16,13.6 C20,12.2 25,12 28,13.6 Z';
function pumpkin(id, f2) {
  const lidA = f2 ? 'M16,30.4 C17.8,32.6 21,32.6 22.8,30.4' : 'M15.8,29.6 C17.8,32.4 21,32.4 23,29.6';
  const lidB = f2 ? 'M33.2,30.4 C35,32.6 38.2,32.6 40,30.4' : 'M33,29.6 C35,32.4 38.2,32.4 40.2,29.6';
  const z = (x, y, s, w) => {
    const d = `M${x},${y} L${f1(x + s)},${y} L${x},${f1(y + s)} L${f1(x + s)},${f1(y + s)}`;
    return st(d, w + 2.4, '#3a2a5a') + st(d, w, '#ffffff');
  };
  return `<defs><clipPath id="${id}"><path d="${PK_BODY}"/></clipPath></defs>
<path d="M28.4,14 C28,10.6 28.6,7.6 30.4,5.6 C31.2,4.8 32.6,5.4 32.2,6.6 C31.2,9 31.2,11.4 32,14 Z" fill="${PK.stem}" stroke="${PK.stemLine}" stroke-width="2" ${R}/>
<path d="M31.6,8.6 C35,4.6 40.4,4 43.4,6.4 C40.6,10.6 35.6,11.6 31.6,8.6 Z" fill="${PK.leaf}" stroke="${PK.stemLine}" stroke-width="1.6" ${R}/>
${st('M33.6,8.2 C36.4,7 39,6.6 41,7', 1, PK.stemLine)}
${st('M28.4,9.6 C25,8.6 22.6,6.4 23.4,4 C24,2.4 26.4,2.8 26,4.6', 1.5, PK.stemLine)}
<path d="${PK_BODY}" fill="${PK.fill}"/>
<g clip-path="url(#${id})">
  <path d="M4,36 C14,48 42,48 52,34 L52,54 L4,54 Z" fill="${PK.rib}" opacity=".75"/>
  ${st('M28,14 C22.6,20 22.6,40 28,47.6 M28,14 C33.4,20 33.4,40 28,47.6', 2, PK.rib)}
  ${st('M16,13.6 C11.4,20 11.4,40 20,48 M40,13.6 C44.6,20 44.6,40 36,48', 2, PK.rib)}
</g>
<path d="${PK_BODY}" fill="none" stroke="${PK.line}" stroke-width="3.4" ${R}/>
${st('M12.4,24 C13.4,19.4 16,16.4 19.6,15.6', 2.6, PK.hi)}${st('M31,17.6 C32.6,18.2 33.6,19.4 34,21', 1.8, PK.hi)}
${st(lidA, 2, '#4a2208')}${st(lidB, 2, '#4a2208')}
${f2 ? '' : st('M16.4,31.2 L15.4,32.6 M22.4,31.2 L23.4,32.6 M33.6,31.2 L32.6,32.6 M39.6,31.2 L40.6,32.6', 1.2, '#4a2208')}
<ellipse cx="14" cy="36.2" rx="3.4" ry="2.1" fill="#ff6f6f" opacity=".6"/><ellipse cx="42" cy="36.2" rx="3.4" ry="2.1" fill="#ff6f6f" opacity=".6"/>
${f2 ? `<ellipse cx="28" cy="38.2" rx="1.9" ry="2.3" fill="#5a2a0c"/>` : st('M25.6,37.2 C27,38.6 29,38.6 30.4,37.2', 1.7, '#4a2208')}
${f2 ? z(42.4, 2.4, 7, 2) + z(50, 0.6, 4, 1.4) : z(45.4, 4.4, 4.6, 1.6)}`;
}
write('pumpkin.svg', svg(56, 56, pumpkin('p1', false)));
write('pumpkin_2.svg', svg(56, 56, pumpkin('p2', true)));

/* ============================== CAULDRON ============================== */
// little copper cauldron on three stubby feet, side-front view, lilac brew; mouth centre (60,16), feet bottom y ≈ 34.
{
  const C = { body: '#c87a4a', shade: '#a65a32', hi: '#f0b488', rim: '#e9a874', rimShade: '#c98a58', line: '#5e3018', brew: '#a98ad8', brewHi: '#d6c4f6', brewDeep: '#7d5fb8' };
  const POT = 'M27,17 C22,24 26,31.6 40,32.4 L80,32.4 C94,31.6 98,24 93,17 Z';
  const footP = x => `<path d="M${x - 4},30 L${x + 4},30 L${x + 3},34.2 C${x + 2.8},34.8 ${x + 2.2},35 ${x + 1.6},35 L${x - 1.6},35 C${x - 2.2},35 ${x - 2.8},34.8 ${x - 3},34.2 Z" fill="${C.shade}" stroke="${C.line}" stroke-width="2" ${R}/>`;
  write('cauldron.svg', svg(120, 40, `<defs><clipPath id="cp"><path d="${POT}"/></clipPath><clipPath id="cb"><ellipse cx="60" cy="16.4" rx="27" ry="4.6"/></clipPath></defs>
${footP(40)}${footP(80)}
<path d="${POT}" fill="${C.body}"/>
<g clip-path="url(#cp)">
  <path d="M20,25 C40,34 80,34 100,25 L100,40 L20,40 Z" fill="${C.shade}"/>
  ${st('M31,22 C33,27 37,29.6 42,30.4', 2.4, C.hi)}
  <path d="M86,18 C92,22 92,28 86,31 L100,31 L100,18 Z" fill="${C.shade}" opacity=".6"/>
</g>
<path d="${POT}" fill="none" stroke="${C.line}" stroke-width="2.6" ${R}/>
${footP(60)}
<ellipse cx="60" cy="16" rx="34" ry="7.2" fill="${C.rim}" stroke="${C.line}" stroke-width="2.4"/>
<path d="M27,17.6 C34,22.6 86,22.6 93,17.6 C90,21 82,23 60,23 C38,23 30,21 27,17.6 Z" fill="${C.rimShade}"/>
<ellipse cx="60" cy="16.4" rx="27" ry="4.6" fill="${C.brew}" stroke="${C.line}" stroke-width="1.6"/>
<g clip-path="url(#cb)">
  <path d="M33,15 C44,11.6 76,11.6 87,15 L87,13 L33,13 Z" fill="${C.brewDeep}"/>
  <ellipse cx="60" cy="17.6" rx="14" ry="2" fill="none" stroke="${C.brewHi}" stroke-width="1.3"/>
</g>
<circle cx="44" cy="13.6" r="3" fill="${C.brew}" stroke="${C.line}" stroke-width="1.3"/><circle cx="43.2" cy="12.8" r=".9" fill="#fff"/>
<circle cx="76" cy="14" r="2.2" fill="${C.brew}" stroke="${C.line}" stroke-width="1.2"/><circle cx="75.4" cy="13.4" r=".7" fill="#fff"/>
${st('M30,12.6 C38,9.8 50,9 60,9', 1.8, '#fff1dd', ' opacity=".9"')}`));
}

/* ============================== HUD ============================== */
const HEART = 'M24,42 C14,35 5,28 5,18 C5,11 10,6.5 16,6.5 C20,6.5 22.6,8.6 24,11.4 C25.4,8.6 28,6.5 32,6.5 C38,6.5 43,11 43,18 C43,28 34,35 24,42 Z';
write('heart_full.svg', svg(48, 48, `<path d="${HEART}" fill="#ff5a6e" stroke="#8a1a33" stroke-width="3.4" ${R}/>
<path d="M8,20 C9,30 18,36 24,40 C30,36 39,30 40,20 C37,28 30,33 24,36 C18,33 11,28 8,20 Z" fill="#e23a55"/>
<path d="M11,15 C12,12 14,10.6 17,10.4" fill="none" stroke="#fff" stroke-width="3.2" opacity=".95" ${R}/>
<circle cx="11" cy="19.4" r="1.7" fill="#fff" opacity=".9"/>`));
write('heart_empty.svg', svg(48, 48, `<path d="${HEART}" fill="#2a2450" fill-opacity=".32" stroke="#5a4680" stroke-width="3.4" ${R}/>
<path d="M24,36.6 C16,31 9.6,25.6 9.6,18.4 C9.6,13.6 12.6,10.8 16.2,10.8 C19.6,10.8 21.6,13 24,16.6 C26.4,13 28.4,10.8 31.8,10.8 C35.4,10.8 38.4,13.6 38.4,18.4 C38.4,25.6 32,31 24,36.6 Z" fill="none" stroke="#efe0f6" stroke-width="2" stroke-dasharray="2.4 3" opacity=".9" ${R}/>`));

// Lantern jar: a glass jar with a brass lid and wire handle, glowing firefly dots inside.
{
  const JAR = 'M18,17 L46,17 C49,17 50.6,19.6 50.6,23 L50.6,46 C50.6,50.6 47.6,53 43,53 L21,53 C16.4,53 13.4,50.6 13.4,46 L13.4,23 C13.4,19.6 15,17 18,17 Z';
  const dot = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${f1(r * 2.2)}" fill="${c}" opacity=".35"/><circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${f1(x - r * .3)}" cy="${f1(y - r * .3)}" r="${f1(r * .4)}" fill="#fff"/>`;
  write('box.svg', svg(64, 56, `<defs><radialGradient id="jg" cx=".5" cy=".6" r=".6"><stop offset="0" stop-color="#fff2b0" stop-opacity=".75"/><stop offset="1" stop-color="#bfe4f0" stop-opacity=".35"/></radialGradient></defs>
${st('M19,11 C19,1.6 45,1.6 45,11', 2.4 + 2.4, '#5a3a10')}${st('M19,11 C19,1.6 45,1.6 45,11', 2.4, '#e8b84a')}
<path d="${JAR}" fill="url(#jg)"/>
${dot(25, 40, 2.6, '#ffd84a')}${dot(37.4, 33, 2.4, '#6ef0b0')}${dot(31, 46.6, 2.2, '#ff8fc8')}${dot(40.6, 45, 2, '#ffd84a')}${dot(24, 28.6, 1.8, '#ffd84a')}
<path d="${JAR}" fill="none" stroke="#3e5a6e" stroke-width="2.6" ${R}/>
${st('M17.6,24 L17.6,44', 2.6, '#ffffff', ' opacity=".85"')}${st('M46.4,26 L46.4,34', 1.6, '#ffffff', ' opacity=".6"')}
<path d="M14,10 L50,10 C51.6,10 52.4,11 52.4,12.4 L52.4,16.4 C52.4,17.6 51.6,18.4 50.4,18.4 L13.6,18.4 C12.4,18.4 11.6,17.6 11.6,16.4 L11.6,12.4 C11.6,11 12.4,10 14,10 Z" fill="#e8b84a" stroke="#5a3a10" stroke-width="2.4" ${R}/>
<path d="M14,13.6 L50,13.6" stroke="#b9862a" stroke-width="1.4"/>${st('M15,11.8 L30,11.8', 1.4, '#fff1b0')}
${sparkle(56, 26, 3.6, '#fff6c8', '#c7861a', 1)}`));
}

// Jump button icon: a chunky cream up-arrow with a dark outline.
write('jump.svg', svg(48, 48, `<path d="M24,4 L42,22.4 C43,23.4 42.4,25 41,25 L32,25 L32,39.6 C32,41.4 30.8,42.6 29,42.6 L19,42.6 C17.2,42.6 16,41.4 16,39.6 L16,25 L7,25 C5.6,25 5,23.4 6,22.4 Z" fill="#fff4dc" stroke="#4a2a18" stroke-width="3.4" ${R}/>
<path d="M27.6,22.4 L35.4,22.4 L24,10.8 Z M28,25 L28,39.6 L29.4,39.6 L29.4,25 Z" fill="#ecd2a8"/>
${st('M12.6,21.4 L22.6,11', 2.2, '#ffffff')}`));

/* ============================== ICON ============================== */
function inner(name, pre) {
  const s = fs.readFileSync(path.join(OUT, name + '.svg'), 'utf8');
  return s.replace(/^<svg[^>]*>\n?/, '').replace(/<\/svg>\s*$/, '')
    .replace(/id="(\w+)"/g, `id="${pre}_$1"`).replace(/url\(#(\w+)\)/g, `url(#${pre}_$1)`);
}
{
  const stars = [[40, 96, 2.4], [70, 40, 2], [150, 28, 2.2], [214, 150, 1.8], [30, 140, 1.6], [118, 58, 1.6], [226, 196, 1.6]];
  const S = 2.1, HX = 74, HY = 194;             // Tilly (happy) body centre in icon coords → head ≈ (163,130)
  const BS = 1.2, BX = 178, BY = 82;              // firefly bubble centre
  const TOWER = 'M190,256 L190,150 L186,150 L186,132 L196,132 L196,140 L204,140 L204,132 L214,132 L214,140 L222,140 L222,132 L232,132 L232,150 L228,150 L228,256 Z';
  write('icon.svg', svg(256, 256, `<defs>
  <radialGradient id="ibg" cx=".5" cy=".38" r=".8"><stop offset="0" stop-color="#4a3a86"/><stop offset=".6" stop-color="#2a2450"/><stop offset="1" stop-color="#191538"/></radialGradient>
  <radialGradient id="iglow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffe27a" stop-opacity=".55"/><stop offset="1" stop-color="#ffe27a" stop-opacity="0"/></radialGradient>
  <clipPath id="ibadge"><circle cx="128" cy="128" r="120"/></clipPath>
</defs>
<rect width="256" height="256" fill="#191538"/>
<circle cx="128" cy="128" r="120" fill="url(#ibg)"/>
<g clip-path="url(#ibadge)">
${stars.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff4d0"/>`).join('')}
${sparkle(206, 128, 5, '#fff4d0', null)}${sparkle(92, 26, 4, '#fff4d0', null)}
<path d="M64,36 C52,40 46,54 50,66 C54,78 68,84 80,80 C70,78 62,70 61,59 C60,49 64,41 64,36 Z" fill="#fff0c4"/>
<path d="${TOWER}" fill="#1a1436"/>
<path d="M204,172 C204,165 214,165 214,172 L214,184 L204,184 Z" fill="#ffc85a"/>
<path d="M-4,256 L-4,226 C40,214 90,212 140,218 C190,224 230,222 260,214 L260,256 Z" fill="#1a1436"/>
<circle cx="${BX}" cy="${BY + 2}" r="58" fill="url(#iglow)"/>
<g transform="translate(${f1(BX - 24 * 1.45)},${f1(BY - 26 * 1.45)}) scale(1.45)">${inner('firefly_gold', 'iff')}</g>
<g transform="translate(${f1(BX - 40 * BS)},${f1(BY - 40 * BS)}) scale(${BS})">${inner('bubble', 'ibu')}</g>
<g transform="translate(${f1(HX - 60 * S)},${f1(HY - 54 * S)}) scale(${S})">${inner('tilly_happy', 'itl')}</g>
</g>
<circle cx="128" cy="128" r="120" fill="none" stroke="#f6c445" stroke-width="5"/>
<circle cx="128" cy="128" r="114" fill="none" stroke="#7a5ab0" stroke-width="2" opacity=".7"/>`));
}

// the shield power-up is gone (the magnet replaced it): remove the stale asset if it is still there.
for (const old of ['shield.svg']) { const p = path.join(OUT, old); if (fs.existsSync(p)) fs.unlinkSync(p); }
console.log('wrote to', OUT);
