// Generates Tuck's Egg Parade character + item SVGs (DESIGN.md §4.1). 100% original hand-written artwork.
// Usage: node tools/art-characters/gen.js [outDir]      (default: game/assets/default)
// Technique: silhouettes get a fat stroke in a dark tone of the fill (clean ~3 px outline in the 100-unit box),
// then the flat fill, a one-step cel shade (the shape minus a copy shifted toward the top-left light) and one highlight.
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2] || path.join(__dirname, '../../game/assets/default');
fs.mkdirSync(OUT, { recursive: true });
const svg = (w, h, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n${body}\n</svg>\n`;
const R = 'stroke-linejoin="round" stroke-linecap="round"';
const write = (name, s) => fs.writeFileSync(path.join(OUT, name), s);
const f1 = n => Math.round(n * 10) / 10;
const P = (x, y) => `${f1(x)},${f1(y)}`;
const TAU = Math.PI * 2;

// closed Catmull-Rom spline through points → smooth cubic path
function smooth(pts) {
  const n = pts.length; let d = `M${P(...pts[0])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    d += ` C${P(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)} ${P(p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)} ${P(...p2)}`;
  }
  return d + ' Z';
}
// egg outline: narrower top; e = how much fatter the bottom is
const eggPts = (cx, cy, a, b, e = 0.15, n = 40) => Array.from({ length: n }, (_, i) => {
  const t = i / n * TAU; return [cx + a * Math.sin(t) * (1 - e * Math.cos(t)), cy - b * Math.cos(t)];
});
const eggPath = (cx, cy, a, b, e) => smooth(eggPts(cx, cy, a, b, e));
// scalloped (fluffy) closed outline around a circle
function fluffy(cx, cy, r, n, bulge = 0.62, a0 = -Math.PI / 2) {
  const pts = Array.from({ length: n }, (_, i) => [cx + r * Math.cos(a0 + i / n * TAU), cy + r * Math.sin(a0 + i / n * TAU)]);
  const ch = 2 * r * Math.sin(Math.PI / n);
  return `M${P(...pts[0])}` + pts.map((_, i) => ` A${f1(ch * bulge)},${f1(ch * bulge)} 0 0 1 ${P(...pts[(i + 1) % n])}`).join('') + ' Z';
}
// 4-point sparkle
const sparkle = (x, y, s, c = '#ffffff', line = '', sw = 1.2) => {
  const k = 0.2;
  return `<path d="M${P(x, y - s)} C${P(x + s * k, y - s * k)} ${P(x + s * k, y - s * k)} ${P(x + s, y)} C${P(x + s * k, y + s * k)} ${P(x + s * k, y + s * k)} ${P(x, y + s)} ` +
    `C${P(x - s * k, y + s * k)} ${P(x - s * k, y + s * k)} ${P(x - s, y)} C${P(x - s * k, y - s * k)} ${P(x - s * k, y - s * k)} ${P(x, y - s)} Z" fill="${c}"${line ? ` stroke="${line}" stroke-width="${sw}"` : ''} ${R}/>`;
};
// 5-point star (rounded by the stroke join)
const star5 = (x, y, r, rot = 0) => {
  const pts = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + rot + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; pts.push(P(x + rr * Math.cos(a), y + rr * Math.sin(a))); }
  return 'M' + pts.join(' L') + ' Z';
};
function spiral(cx, cy, r, turns, col, sw) {
  let d = '';
  for (let i = 0; i <= 44; i++) { const t = i / 44, a = t * turns * TAU, rr = r * t; d += (i ? ' L' : 'M') + P(cx + rr * Math.cos(a), cy + rr * Math.sin(a)); }
  return `<path d="${d}" fill="none" stroke="${col}" stroke-width="${sw}" ${R}/>`;
}
// tapered rounded limb (flipper / wing) from a root to a tip with half-width w
function limbPath(rx, ry, tx, ty, w, tipR = 0.55) {
  const L = Math.hypot(tx - rx, ty - ry), dx = (tx - rx) / L, dy = (ty - ry) / L, nx = -dy, ny = dx;
  const A = [rx + nx * w, ry + ny * w], B = [rx - nx * w, ry - ny * w];
  return `M${P(...A)} C${P(A[0] + dx * L * .55 + nx * w * .25, A[1] + dy * L * .55 + ny * w * .25)} ${P(tx + nx * w * tipR + dx * w * .6, ty + ny * w * tipR + dy * w * .6)} ${P(tx + dx * w * .35, ty + dy * w * .35)}` +
    ` C${P(tx - nx * w * tipR + dx * w * .6, ty - ny * w * tipR + dy * w * .6)} ${P(B[0] + dx * L * .55 - nx * w * .25, B[1] + dy * L * .55 - ny * w * .25)} ${P(...B)} Z`;
}
const el = {
  c: (s, a) => `<circle cx="${s[1]}" cy="${s[2]}" r="${s[3]}" ${a}/>`,
  e: (s, a) => `<ellipse cx="${s[1]}" cy="${s[2]}" rx="${s[3]}" ry="${s[4]}"${s[5] ? ` transform="rotate(${s[5]} ${s[1]} ${s[2]})"` : ''} ${a}/>`,
  p: (s, a) => `<path d="${s[1]}"${s[2] ? ` transform="${s[2]}"` : ''} ${a}/>`,
};
const shp = (s, a) => el[s[0]](s, a);
const outline = (shapes, line, w = 6) => shapes.map(s => shp(s, `fill="${line}" stroke="${line}" stroke-width="${w}" ${R}`)).join('');
const fills = (shapes, fill) => shapes.map(s => shp(s, `fill="${fill}"`)).join('');
const clipDef = (id, shapes) => `<clipPath id="${id}">${shapes.map(s => shp(s, '')).join('')}</clipPath>`;
// one-step cel shade inside a clip: everything dark, then the lit shape shifted toward the top-left light
const celShade = (id, shapes, base, shade, dx = -3, dy = -3.4, s = 1) =>
  `<g clip-path="url(#${id})"><rect x="-10" y="-10" width="300" height="300" fill="${shade}"/><g transform="translate(${dx} ${dy})">${fills(shapes, base)}</g></g>`;
const limb = (d, fill, line, sw = 5, shade) => `<path d="${d}" fill="${line}" stroke="${line}" stroke-width="${sw}" ${R}/><path d="${d}" fill="${fill}"/>` + (shade || '');

/* ===================================== TUCK ===================================== */
const T = {
  navy: '#2b3a5c', navySh: '#1f2b47', navyHi: '#4a5f96', line: '#141c31',
  white: '#ffffff', whiteSh: '#dde5f2', orange: '#ff9a2e', orangeHi: '#ffc374', orangeSh: '#e67a12', orangeLine: '#a44f06',
  red: '#e5484d', redSh: '#bf3038', redLine: '#7e1a22', leaf: '#7ccf4f', leafSh: '#55a934', leafLine: '#2c6a1f',
  eye: '#17203a', cheek: '#ff8da6', mouth: '#c2334a', tongue: '#ff8fa0', star: '#ffd84a', starLine: '#a87a00',
};
const BODY_CENTRE = [50, 54], HEAD_CENTRE = [54, 34], FEET_Y = 88;
const BODY = ['e', 50, 60, 28, 26];            // y 34..86
const HEAD = ['c', 54, 34, 22];                // y 12..56
const SIL = [BODY, HEAD];
const MASK = [['c', 57.5, 34.5, 10], ['c', 68.5, 34.5, 10], ['e', 63, 42, 13, 8.5]];
const BELLY = ['e', 56.5, 67, 19, 19];
const EYES = [[57, 34], [68.4, 34]];
// frame poses: flippers (root → tip), feet, scarf-end lift
const POSE = {
  idle: { L: [31, 60, 20, 77], Rf: [71, 60, 80, 78], feet: 'stand', tail: 0 },
  happy: { L: [30, 56, 13, 38], Rf: [72, 56, 90, 40], feet: 'stand', tail: -4 },
  ouch: { L: [30, 60, 13, 70], Rf: [72, 60, 89, 67], feet: 'stand', tail: 3 },
  jump: { L: [30, 57, 5, 51], Rf: [72, 57, 96, 48], feet: 'tuck', tail: -8 },
};
const eyeOpen = (x, y, s = 1, extra = false) => `<ellipse cx="${x}" cy="${y}" rx="${f1(3.7 * s)}" ry="${f1(4.7 * s)}" fill="${T.eye}"/>
<circle cx="${f1(x + 1.3 * s)}" cy="${f1(y - 1.8 * s)}" r="${f1(1.7 * s)}" fill="#fff"/><circle cx="${f1(x - 1.2 * s)}" cy="${f1(y + 2 * s)}" r="${f1(.8 * s)}" fill="#fff" opacity=".9"/>` +
  (extra ? sparkle(f1(x - 1.4 * s), f1(y - 1.9 * s), f1(1.3 * s), '#fff') : '');
const cheeks = (k = 1) => `<ellipse cx="52.6" cy="43.2" rx="${f1(3.2 * k)}" ry="${f1(2 * k)}" fill="${T.cheek}" opacity=".85"/><ellipse cx="66.6" cy="44.6" rx="${f1(3.6 * k)}" ry="${f1(2.2 * k)}" fill="${T.cheek}" opacity=".85"/>`;
const BEAK = 'M70.6,37.6 C76.4,35.8 82,37.4 85.4,41 C81.4,44.6 75.8,45.6 70.6,44 C69.2,42 69.2,39.6 70.6,37.6 Z';
const beakClosed = (mouth) => `<path d="${BEAK}" fill="${T.orange}" stroke="${T.orangeLine}" stroke-width="2.2" ${R}/>
<path d="M72,38.6 C76.6,37.4 80.6,38.4 83,40.2" fill="none" stroke="${T.orangeHi}" stroke-width="1.8" ${R}/>` + mouth;
// open beak: two slim halves hinged at the face, a red mouth wedge between them (wide = how far the lower half drops)
const beakOpen = (wide = 1) => { const d = f1((wide - 1) * 1.6);
  return `<path d="M69.8,40.6 L85.6,37.2 L82.6,${f1(46.6 + +d)} Z" fill="${T.mouth}" stroke="${T.orangeLine}" stroke-width="1.8" ${R}/>
<ellipse cx="77.4" cy="${f1(43.6 + d * .6)}" rx="3" ry="1.3" fill="${T.tongue}" transform="rotate(14 77.4 43.6)"/>
<path d="M69.6,37.8 C75.4,34.4 81.6,33.6 86.6,35.6 C82.6,39 76.2,40.8 69.8,41.4 C69,40.2 69,39 69.6,37.8 Z" fill="${T.orange}" stroke="${T.orangeLine}" stroke-width="2" ${R}/>
<path d="M71.4,37.6 C76,35.6 80.6,35 84,35.8" fill="none" stroke="${T.orangeHi}" stroke-width="1.6" ${R}/>
<g transform="translate(0 ${d})"><path d="M70.4,42.2 C75,43 79.6,44.6 83,46.6 C79,49.4 73.8,49 70.6,46.2 C69.8,44.8 69.8,43.4 70.4,42.2 Z" fill="${T.orange}" stroke="${T.orangeLine}" stroke-width="2" ${R}/></g>`; };
const FACE = {
  idle: () => eyeOpen(...EYES[0], .95) + eyeOpen(...EYES[1]) + cheeks() +
    beakClosed(`<path d="M72.4,41.8 C75.8,43.2 79.4,43 82,41.6" fill="none" stroke="${T.orangeLine}" stroke-width="1.3" ${R}/>`),
  happy: () => `<g fill="none" stroke="${T.eye}" stroke-width="2.8" ${R}><path d="M53,35.4 C53.8,29.6 60.6,29.6 61.4,35.4"/><path d="M64.4,35.4 C65.2,29.6 72,29.6 72.8,35.4"/></g>` + cheeks(1.2) + beakOpen(1),
  ouch: () => `<circle cx="${EYES[0][0]}" cy="${EYES[0][1]}" r="4.9" fill="#fff" stroke="${T.whiteSh}" stroke-width="1"/>${spiral(EYES[0][0], EYES[0][1], 4.3, 2.2, T.eye, 1.6)}
<circle cx="${EYES[1][0]}" cy="${EYES[1][1]}" r="5.2" fill="#fff" stroke="${T.whiteSh}" stroke-width="1"/>${spiral(EYES[1][0], EYES[1][1], 4.6, -2.2, T.eye, 1.6)}` + cheeks(.95) +
    beakClosed(`<path d="M72,41.6 C73.4,40.4 74.6,40.4 76,41.6 C77.4,42.8 78.6,42.8 80,41.6 C81,40.8 82,40.8 83,41.4" fill="none" stroke="${T.orangeLine}" stroke-width="1.3" ${R}/>`) +
    `<g stroke="${T.starLine}" stroke-width="1.6" fill="${T.star}" ${R}><path d="${star5(31, 15, 5, .2)}"/><path d="${star5(80, 16, 4.2, -.3)}"/></g>
<path d="M36,12 C44,6 66,5 76,12" fill="none" stroke="#ffffff" stroke-width="1.6" stroke-dasharray="1.6 3.4" opacity=".9" ${R}/>`,
  jump: () => eyeOpen(EYES[0][0], EYES[0][1] - .4, 1.1, true) + eyeOpen(EYES[1][0], EYES[1][1] - .4, 1.16, true) + cheeks(1.2) +
    `<g fill="none" stroke="${T.eye}" stroke-width="1.5" ${R}><path d="M53.4,26 C55.2,24.6 58,24.4 60,25.2"/><path d="M65,25 C66.8,23.8 69.6,23.8 71.6,24.8"/></g>` + beakOpen(1.6),
};
function scarfBand() {
  const D = 'M24.8,50.4 Q51,61.6 79.2,49.4 Q82,53 79.2,56.6 Q51,69.4 24.8,58 Q22,54.2 24.8,50.4 Z';
  const q = (t, a, b, c) => (1 - t) * (1 - t) * a + 2 * (1 - t) * t * b + t * t * c;
  let ribs = '';
  for (let i = 1; i < 12; i++) {
    const t = i / 12;
    for (const [y0, yc, y1, o] of [[52.2, 63, 51.2, 0], [56.8, 67.8, 55.4, 1]]) {
      const x = q(t, 25.5, 51, 79), y = q(t, y0, yc, y1);
      ribs += `M${P(x - 1.1, y - 1.4)} L${P(x, y)} L${P(x + 1.1, y - 1.4)} `;
    }
  }
  return `<path d="${D}" fill="${T.redLine}" stroke="${T.redLine}" stroke-width="4.6" ${R}/><path d="${D}" fill="${T.red}"/>
<defs><clipPath id="scb"><path d="${D}"/></clipPath></defs>
<g clip-path="url(#scb)"><path d="M20,62 Q51,76 84,58 L84,80 L20,80 Z" fill="${T.redSh}"/></g>
<path d="M25.4,54.4 Q51,66 79.6,53.2" fill="none" stroke="#ffffff" stroke-width="2.4" ${R}/>
<path d="${ribs}" fill="none" stroke="${T.redSh}" stroke-width="1.1" ${R}/>`;
}
function scarfTail(lift) {
  const y = lift;
  const D = `M33,53 C25,55 16,${f1(58 + y * .5)} 7.6,${f1(63 + y)} C8.4,${f1(66 + y)} 10,${f1(69 + y)} 12,${f1(71 + y)} C19,${f1(67 + y * .6)} 27,64 35,62 Z`;
  return `<path d="${D}" fill="${T.redLine}" stroke="${T.redLine}" stroke-width="4.6" ${R}/><path d="${D}" fill="${T.red}"/>
<path d="M14.6,${f1(59.8 + y * .8)} C15.8,${f1(62.8 + y * .8)} 16.8,${f1(65 + y * .7)} 18.6,${f1(67.2 + y * .7)}" fill="none" stroke="#ffffff" stroke-width="2.6" ${R}/>
<path d="M28,62.6 C24,64 20,${f1(65.6 + y * .6)} 16,${f1(68 + y * .7)}" fill="none" stroke="${T.redSh}" stroke-width="2.4" ${R}/>
<g stroke="${T.redLine}" stroke-width="2" ${R}><path d="M7.4,${f1(63.6 + y)} L3.4,${f1(64 + y)}"/><path d="M9.2,${f1(67 + y)} L5,${f1(68.4 + y)}"/><path d="M11.6,${f1(70.4 + y)} L8.2,${f1(72.8 + y)}"/></g>`;
}
function feet(mode) {
  const F = mode === 'tuck' ? [['e', 42, 83.6, 6.8, 3.6, 18], ['e', 60, 84.4, 7.4, 3.8, -14]] : [['e', 40.6, 86.8, 7.8, 4.2, -6], ['e', 60, 88, 8.6, 4.4, 4]];
  return outline(F, T.orangeLine, 4.4) + fills(F, T.orange) + F.map(s => `<path d="M${P(s[1] - s[3] * .3, s[2] + s[4] * .9)} L${P(s[1] - s[3] * .25, s[2] + s[4] * .1)} M${P(s[1] + s[3] * .3, s[2] + s[4] * .9)} L${P(s[1] + s[3] * .25, s[2] + s[4] * .1)}" stroke="${T.orangeSh}" stroke-width="1.5" ${R}/>`).join('');
}
const flipper = (r, id) => {
  const d = limbPath(r[0], r[1], r[2], r[3], 6.4, .7);
  return `<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs>${limb(d, T.navy, T.line, 5)}<g clip-path="url(#${id})" transform="translate(0 0)"><path d="${d}" transform="translate(2.4 2.6)" fill="${T.navySh}"/></g>`;
};
function tuck(frame, id = 'tk' + frame[0]) {
  const p = POSE[frame];
  return `<defs>${clipDef(id + 's', SIL)}${clipDef(id + 'b', [BELLY])}</defs>
${scarfTail(p.tail)}
${flipper(p.L, id + 'fl')}
${feet(p.feet)}
${outline(SIL, '#c9d8ff', 10).replace(/<(circle|ellipse)/g, '<$1 opacity=".22"')}${outline(SIL, T.line, 6)}${fills(SIL, T.navy)}
<g clip-path="url(#${id}s)">
  <rect x="0" y="0" width="100" height="100" fill="${T.navySh}"/><g transform="translate(-3.4 -3.6)">${fills(SIL, T.navy)}</g>
  ${fills(MASK, T.white)}
  ${fills([BELLY], T.whiteSh)}<g transform="translate(-2.6 -3)">${fills([BELLY], T.white)}</g>
</g>
<ellipse cx="41" cy="21" rx="7" ry="3.6" fill="${T.navyHi}" transform="rotate(-38 41 21)"/><circle cx="48.2" cy="15.6" r="1.6" fill="${T.navyHi}"/>
${flipper(p.Rf, id + 'fr')}
${scarfBand()}
<path d="M52.6,13.6 Q52.2,11.6 53.6,10.4" fill="none" stroke="${T.leafLine}" stroke-width="4.4" ${R}/>
<path d="M53.4,11 C54.4,4.6 60.4,1.6 67.4,2.6 C66.4,8.6 60.4,12.2 53.4,11 Z" fill="${T.leafLine}" stroke="${T.leafLine}" stroke-width="3.6" ${R}/>
<path d="M53.4,11 C54.4,4.6 60.4,1.6 67.4,2.6 C66.4,8.6 60.4,12.2 53.4,11 Z" fill="${T.leaf}"/>
<path d="M55,10.2 C59,9.6 63.4,7 66.2,3.4 C65.4,8.2 60.4,11.4 55,10.2 Z" fill="${T.leafSh}"/>
<path d="M54.6,10.2 Q60,7.4 65.6,3.4" fill="none" stroke="${T.leafLine}" stroke-width="1" ${R}/>
<path d="M52.6,13.6 Q52.2,11.6 53.6,10.4" fill="none" stroke="${T.leaf}" stroke-width="1.8" ${R}/>
${FACE[frame]()}`;
}
const TUCK_INNER = {}; ['idle', 'happy', 'ouch', 'jump'].forEach(f => { TUCK_INNER[f] = tuck(f); write(`tuck_${f}.svg`, svg(100, 100, TUCK_INNER[f])); });

/* ===================================== EGGS ===================================== */
const EGG_CENTRE = [24, 25];
const EC = [
  { base: '#ff7fa8', shade: '#e8588a', line: '#9c2755', pat: '#ffffff', face: '#7a1f45', blush: '#ff4f86' },   // 0 pink, polka dots
  { base: '#5ab8ff', shade: '#3596e6', line: '#15569a', pat: '#ffffff', face: '#123f72', blush: '#ff7fae' },   // 1 sky-blue, zigzag band
  { base: '#b48cff', shade: '#946ae8', line: '#50309c', pat: '#ffffff', face: '#3c2478', blush: '#ff7fc4' },   // 2 lilac, stars
  { base: '#ff8a4c', shade: '#e96a2a', line: '#973d0c', pat: '#fff0cf', face: '#6e2a06', blush: '#ff4f5e' },   // 3 coral, stripes
];
const EGG_D = eggPath(24, 25.4, 14.4, 19.6, 0.16);    // y 5.8..45, x ≈ 9..39
function eggPattern(k, C) {
  if (k === 0) return `<g fill="${C.pat}">${[[19.4, 11.4, 2.5], [29.6, 13.2, 3], [12.6, 21, 2.8], [36.6, 24.2, 2.8], [11.6, 33.6, 2.8], [21, 40.6, 3.3], [32.2, 37.6, 3], [24.4, 19.4, 1.7]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>`;
  if (k === 1) {
    let top = [], bot = [];
    for (let i = 0; i <= 10; i++) { const x = 4 + i * 4; top.push(P(x, i % 2 ? 33.2 : 37.4)); bot.push(P(x, i % 2 ? 38.6 : 42.8)); }
    return `<path d="M${top.join(' L')} L${bot.reverse().join(' L')} Z" fill="${C.pat}"/>
<path d="M${Array.from({ length: 11 }, (_, i) => P(4 + i * 4, i % 2 ? 11 : 14.4)).join(' L')}" fill="none" stroke="${C.pat}" stroke-width="2" ${R}/>`;
  }
  if (k === 2) return `<g fill="${C.pat}" stroke="${C.pat}" stroke-width="1.2" ${R}>${[[18.4, 12.6, 3.6, 0], [30.4, 12, 2.8, .3], [12.6, 23.6, 3, .5], [36, 22.4, 3.2, .1], [14.6, 36.4, 3.4, .25], [26, 40.6, 3.8, .6], [35, 34.8, 2.8, .4]].map(([x, y, r, a]) => `<path d="${star5(x, y, r, a)}"/>`).join('')}</g>`;
  return `<g fill="${C.pat}"><rect x="0" y="10.4" width="48" height="4"/><rect x="0" y="34.4" width="48" height="3.8"/><rect x="0" y="40.6" width="48" height="2.8"/></g>`;
}
const sleepyFace = C => `<g fill="none" stroke="${C.face}" stroke-width="1.9" ${R}><path d="M16.2,26.2 Q19,29.2 21.8,26.2"/><path d="M26.2,26.2 Q29,29.2 31.8,26.2"/><path d="M22,30.6 Q24,32.4 26,30.6"/></g>
<ellipse cx="15.6" cy="30.4" rx="2.6" ry="1.6" fill="${C.blush}" opacity=".75"/><ellipse cx="32.4" cy="30.4" rx="2.6" ry="1.6" fill="${C.blush}" opacity=".75"/>`;
function egg(k, id = 'eg' + k) {
  const C = EC[k];
  return `<defs><clipPath id="${id}"><path d="${EGG_D}"/></clipPath></defs>
<ellipse cx="24" cy="45.4" rx="10" ry="2" fill="#000" opacity=".12"/>
<path d="${EGG_D}" fill="${C.line}" stroke="${C.line}" stroke-width="3.6" ${R}/>
<g clip-path="url(#${id})"><rect width="48" height="48" fill="${C.shade}"/><path d="${EGG_D}" transform="translate(-2.6 -3)" fill="${C.base}"/>${eggPattern(k, C)}
<path d="M34,10 C42,20 42,36 30,46 L48,46 L48,10 Z" fill="${C.line}" opacity=".12"/></g>
<ellipse cx="16.4" cy="14.6" rx="3.4" ry="5.4" fill="#fff" opacity=".8" transform="rotate(28 16.4 14.6)"/>
${sleepyFace(C)}`;
}
const EGG_INNER = EC.map((_, k) => egg(k));
EC.forEach((_, k) => write(`egg_${k}.svg`, svg(48, 48, EGG_INNER[k])));

// the golden egg: metallic gradient, gleam band, white shine, sparkle glints, awake grin
const G = { base: '#ffcf2e', hi: '#fff3a6', deep: '#e89a00', line: '#a26a00', face: '#6a3f00' };
const GOLD_D = eggPath(24, 25.2, 15, 20, 0.16);
function goldEgg(id = 'ge') {
  return `<defs><linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${G.hi}"/><stop offset=".38" stop-color="${G.base}"/><stop offset=".78" stop-color="#f7b40c"/><stop offset="1" stop-color="${G.deep}"/></linearGradient>
<radialGradient id="${id}h" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff6b8" stop-opacity=".75"/><stop offset="1" stop-color="#fff6b8" stop-opacity="0"/></radialGradient>
<clipPath id="${id}c"><path d="${GOLD_D}"/></clipPath></defs>
<circle cx="24" cy="25" r="23.6" fill="url(#${id}h)"/>
<path d="${GOLD_D}" fill="${G.line}" stroke="${G.line}" stroke-width="3.8" ${R}/>
<path d="${GOLD_D}" fill="url(#${id}g)"/>
<g clip-path="url(#${id}c)">
  <path d="M36,8 C44,20 43,38 30,48 L48,48 L48,8 Z" fill="${G.deep}" opacity=".55"/>
  <path d="M0,20 C14,16 30,12 48,6 L48,12.6 C30,18.6 14,22.6 0,26.6 Z" fill="#fff8c4" opacity=".75"/>
  <path d="M0,37 C16,34 30,31 48,26 L48,28.2 C30,33.2 16,36.2 0,39.2 Z" fill="#fff8c4" opacity=".5"/>
</g>
<ellipse cx="16" cy="13.6" rx="3.4" ry="6" fill="#fff" transform="rotate(30 16 13.6)"/><circle cx="21.6" cy="9" r="1.5" fill="#fff"/>
<g fill="${G.face}"><ellipse cx="18.6" cy="25.6" rx="2.5" ry="3.2"/><ellipse cx="29.4" cy="25.6" rx="2.5" ry="3.2"/></g>
<g fill="#fff"><circle cx="19.4" cy="24.4" r="1.1"/><circle cx="30.2" cy="24.4" r="1.1"/></g>
<path d="M19.6,30.6 C21,35 27,35 28.4,30.6 Z" fill="#b83a28" stroke="${G.face}" stroke-width="1.5" ${R}/>
<ellipse cx="15" cy="30.6" rx="2.4" ry="1.5" fill="#ff7a5a" opacity=".7"/><ellipse cx="33" cy="30.6" rx="2.4" ry="1.5" fill="#ff7a5a" opacity=".7"/>
${sparkle(33.4, 14, 3.2, '#ffffff')}${sparkle(12.6, 37.6, 2.4, '#ffffff')}
${sparkle(40.6, 7, 4.6, '#fffbe0', G.line, 1.1)}${sparkle(6.4, 21, 3, '#fffbe0', G.line, .9)}${sparkle(41.4, 39, 2.6, '#fffbe0', G.line, .9)}`;
}
const GOLD_INNER = goldEgg();
write('egg_gold.svg', svg(48, 48, GOLD_INNER));

/* ===================================== CHICK ===================================== */
const CK = { fill: '#fffdf4', shade: '#f1e7cf', line: '#8a6a3a', beak: '#ffa938', beakLine: '#a8560a', eye: '#3b2a14', blush: '#ffb0b8', shell: '#ffffff', shellSh: '#ece6da' };
const CHICK_CENTRE = [32, 30];
const chickFace = (dx = 0, dy = 0) => `<g transform="translate(${dx} ${dy})"><g fill="${CK.eye}"><ellipse cx="26.6" cy="27.4" rx="2.4" ry="3"/><ellipse cx="37.4" cy="27.4" rx="2.4" ry="3"/></g>
<g fill="#fff"><circle cx="27.4" cy="26.4" r="1"/><circle cx="38.2" cy="26.4" r="1"/></g>
<ellipse cx="23.4" cy="32" rx="2.6" ry="1.6" fill="${CK.blush}"/><ellipse cx="40.6" cy="32" rx="2.6" ry="1.6" fill="${CK.blush}"/>
<path d="M28.6,31 L35.4,31 L32,35.6 Z" fill="${CK.beak}" stroke="${CK.beakLine}" stroke-width="1.6" ${R}/><path d="M29.4,31 L34.6,31" stroke="${CK.beakLine}" stroke-width="1" ${R}/></g>`;
const tuft = (x, y) => `<path d="M${x - 1},${y + 2} C${x - 4},${y - 3} ${x - 1},${y - 7} ${x + 1},${y - 5} M${x + 0.6},${y + 2} C${x + 1},${y - 4} ${x + 5},${y - 5} ${x + 5.6},${y - 2}" fill="none" stroke="${CK.line}" stroke-width="3.6" ${R}/>
<path d="M${x - 1},${y + 2} C${x - 4},${y - 3} ${x - 1},${y - 7} ${x + 1},${y - 5} M${x + 0.6},${y + 2} C${x + 1},${y - 4} ${x + 5},${y - 5} ${x + 5.6},${y - 2}" fill="none" stroke="${CK.fill}" stroke-width="1.5" ${R}/>`;
const CHICK_BODY = fluffy(32, 30, 15.4, 14, .6);
function chick() {
  const wingL = limbPath(19, 32, 8.6, 18.6, 4.4, .8), wingR = limbPath(45, 32, 55.4, 18.6, 4.4, .8);
  let zig = []; for (let i = 0; i <= 10; i++) zig.push(P(12 + i * 4, i % 2 ? 44.4 : 40.4));
  const SHELL = `M${zig.join(' L')} C52.4,48 48,57.6 32,58 C16,57.6 11.6,48 12,40.4 Z`;
  return `<defs><clipPath id="ckb"><path d="${CHICK_BODY}"/></clipPath><clipPath id="cks"><path d="${SHELL}"/></clipPath></defs>
<ellipse cx="32" cy="58.6" rx="15" ry="2.6" fill="#000" opacity=".12"/>
${limb(wingL, CK.fill, CK.line, 3.6)}${limb(wingR, CK.fill, CK.line, 3.6)}
${tuft(31, 15)}
<path d="${CHICK_BODY}" fill="${CK.line}" stroke="${CK.line}" stroke-width="3.2" ${R}/><path d="${CHICK_BODY}" fill="${CK.fill}"/>
<g clip-path="url(#ckb)"><circle cx="37" cy="36" r="16" fill="${CK.shade}"/><circle cx="34.6" cy="33" r="16" fill="${CK.fill}"/></g>
<ellipse cx="24" cy="20.6" rx="3.6" ry="2.2" fill="#fff" transform="rotate(-30 24 20.6)"/>
${chickFace()}
<path d="${SHELL}" fill="${CK.line}" stroke="${CK.line}" stroke-width="3.2" ${R}/><path d="${SHELL}" fill="${CK.shell}"/>
<g clip-path="url(#cks)"><path d="M40,40 C50,44 50,54 40,60 L60,60 L60,40 Z" fill="${CK.shellSh}"/></g>
<path d="M17,47 C18,51 21,54 24,55.4" fill="none" stroke="#fff" stroke-width="1.6" ${R}/>
<g fill="${CK.shellSh}"><circle cx="26" cy="50" r="1.6"/><circle cx="38" cy="52" r="1.4"/></g>`;
}
function chickFly() {
  // tilted up-right, wings spread wide (flap), tiny feet tucked
  const wingL = limbPath(21, 30, 4, 12, 5.4, .9), wingR = limbPath(43, 28, 60, 10, 5.4, .9);
  return `<defs><clipPath id="cfb"><path d="${CHICK_BODY}"/></clipPath></defs>
${limb(wingL, CK.fill, CK.line, 3.6, `<path d="M8,16 L15,23 M11,12.6 L17,20" stroke="${CK.shade}" stroke-width="1.4" ${R}/>`)}
<g transform="rotate(-18 32 32)">
  <g fill="${CK.beak}" stroke="${CK.beakLine}" stroke-width="1.6" ${R}><path d="M27,44.6 L25,49.4 L29,48"/><path d="M35,45.4 L34.4,50 L37.8,48"/></g>
  <path d="M17.6,36 C12,38 9.6,42 10.4,45 C14,44 16.6,42 19.4,40 Z" fill="${CK.fill}" stroke="${CK.line}" stroke-width="2" ${R}/>
  ${tuft(31, 15)}
  <path d="${CHICK_BODY}" fill="${CK.line}" stroke="${CK.line}" stroke-width="3.2" ${R}/><path d="${CHICK_BODY}" fill="${CK.fill}"/>
  <g clip-path="url(#cfb)"><circle cx="37" cy="36" r="16" fill="${CK.shade}"/><circle cx="34.6" cy="33" r="16" fill="${CK.fill}"/></g>
  <ellipse cx="24" cy="20.6" rx="3.6" ry="2.2" fill="#fff" transform="rotate(-30 24 20.6)"/>
  ${chickFace(2.4, -1.4)}
</g>
${limb(wingR, CK.fill, CK.line, 3.6, `<path d="M53,14 L46,22 M56.6,17 L48.6,24" stroke="${CK.shade}" stroke-width="1.4" ${R}/>`)}`;
}
write('chick.svg', svg(64, 64, chick()));
write('chick_fly.svg', svg(64, 64, chickFly()));

/* ===================================== LUMI (fairy) ===================================== */
const L = {
  skin: '#ffe1cf', skinSh: '#f6c2a8', skinLine: '#a8624a', hair: '#e8914a', hairLine: '#8a4a1e',
  bell: '#7d86ff', bellSh: '#5d62d8', bellHi: '#aab4ff', bellLine: '#2f2f8a',
  leaf: '#69c35f', leafSh: '#479d43', leafLine: '#24602a', eye: '#2a1c3a', cheek: '#ff8fa8',
  wand: '#fff0c8', wandLine: '#8a6024', star: '#ffd43b', starLine: '#a26a00', shoe: '#4f9a45',
};
const FAIRY_CENTRE = [60, 64], WAND_TIP = { fairy: [92, 50], fairy_wave: [96, 24] }, WING_AT = [48, 56];
const HEAD_F = ['c', 61, 42, 15];
function fairy(wave) {
  const tip = wave ? WAND_TIP.fairy_wave : WAND_TIP.fairy;
  const hand = wave ? [85.6, 39.6] : [81, 62.6];
  const shoulder = [68.4, 60];
  const elbow = wave ? [78, 52] : [75.4, 63.8];
  const wandBase = wave ? [83.4, 43.4] : [78, 66.2];
  const DRESS = 'M54.6,55.4 C50,62 45.6,72 44,84.6 C47.4,82.4 50,83.6 52.4,87 C55,84 58,83.6 61,87.4 C64,83.6 67.4,84 69.8,87 C71.8,83.6 74.6,82.6 77.6,84.4 C75.6,72 71.4,62 66.4,55.4 C63,54 58,54 54.6,55.4 Z';
  const BELL = 'M44.6,44 C43.6,32 50,23.6 61.4,23.4 C72.6,23.6 79,32 78,44 C76.4,46.6 74.4,47.6 72.6,45.6 C71,48.4 68.2,48.6 66.8,45.8 C65,48.6 62,48.6 60.4,45.8 C58.8,48.6 55.8,48.6 54.2,45.8 C52.6,48.4 49.6,48.4 48.6,45.6 C47,47.6 45.4,46.6 44.6,44 Z';
  const arm = (a, b, c, w = 5) => `<path d="M${P(...a)} Q${P(...b)} ${P(...c)}" fill="none" stroke="${L.skinLine}" stroke-width="${w + 3}" ${R}/><path d="M${P(...a)} Q${P(...b)} ${P(...c)}" fill="none" stroke="${L.skin}" stroke-width="${w}" ${R}/>`;
  const leg = (x0, y0, x1, y1) => `<path d="M${x0},${y0} L${x1},${y1}" stroke="${L.skinLine}" stroke-width="7" ${R}/><path d="M${x0},${y0} L${x1},${y1}" stroke="${L.skin}" stroke-width="4" ${R}/>
<ellipse cx="${x1 + 1.4}" cy="${y1 + 1}" rx="4.2" ry="2.8" fill="${L.shoe}" stroke="${L.leafLine}" stroke-width="2"/>`;
  return `<defs><clipPath id="fd${wave ? 'w' : 'i'}"><path d="${DRESS}"/></clipPath><clipPath id="fb${wave ? 'w' : 'i'}"><path d="${BELL}"/></clipPath></defs>
${leg(56, 84, 53.6, 95)}${leg(65.4, 84, 67.4, 94)}
${arm([53.4, 60], [47, 66], [46, 73])}<circle cx="46" cy="73.6" r="3.2" fill="${L.skin}" stroke="${L.skinLine}" stroke-width="2"/>
<path d="${DRESS}" fill="${L.leafLine}" stroke="${L.leafLine}" stroke-width="5" ${R}/><path d="${DRESS}" fill="${L.leaf}"/>
<g clip-path="url(#fd${wave ? 'w' : 'i'})"><path d="M62,50 C72,60 78,74 80,90 L90,90 L90,50 Z" fill="${L.leafSh}"/></g>
<path d="M60.6,57 L60.6,85" stroke="${L.leafLine}" stroke-width="1.5" ${R}/><g fill="none" stroke="${L.leafLine}" stroke-width="1.2" ${R}><path d="M60.6,64 L53.6,70"/><path d="M60.6,64 L67.6,70"/><path d="M60.6,73 L51.6,80"/><path d="M60.6,73 L69.6,80"/></g>
<path d="M52.6,56.6 C56,59.6 65.4,59.6 68.4,56.6" fill="none" stroke="${L.leafLine}" stroke-width="4.6" ${R}/><path d="M52.6,56.6 C56,59.6 65.4,59.6 68.4,56.6" fill="none" stroke="#a6e38f" stroke-width="2" ${R}/>
<circle cx="61" cy="42" r="15" fill="${L.skinLine}" stroke="${L.skinLine}" stroke-width="5"/>
<path d="M46.4,41 C44,46 45.4,52 50.2,54.6 C48.6,50 48.6,45.6 50.6,43 Z" fill="${L.hair}" stroke="${L.hairLine}" stroke-width="2" ${R}/>
<circle cx="61" cy="42" r="15" fill="${L.skin}"/>
<defs><clipPath id="fh${wave ? 'w' : 'i'}"><circle cx="61" cy="42" r="15"/></clipPath></defs>
<g clip-path="url(#fh${wave ? 'w' : 'i'})"><circle cx="58" cy="47" r="15" fill="${L.skinSh}"/><circle cx="62.6" cy="40.6" r="15" fill="${L.skin}"/></g>
<g fill="${L.eye}"><ellipse cx="63.4" cy="46" rx="2.6" ry="3.3"/><ellipse cx="72.6" cy="45.4" rx="2.5" ry="3.1"/></g>
<g fill="#fff"><circle cx="64.3" cy="44.8" r="1.1"/><circle cx="73.4" cy="44.2" r="1"/></g>
<ellipse cx="59.2" cy="51" rx="3" ry="1.8" fill="${L.cheek}" opacity=".85"/><ellipse cx="74.6" cy="50.4" rx="2.4" ry="1.6" fill="${L.cheek}" opacity=".85"/>
<path d="${wave ? 'M65.2,51.6 C66.8,55 70.6,55 72,51.4 Z' : 'M65.8,52 C67.2,54 70,54 71.4,51.8'}" fill="${wave ? '#c2334a' : 'none'}" stroke="${L.skinLine}" stroke-width="1.5" ${R}/>
<g transform="translate(0 -7.4)"><path d="M60.6,23.8 C61,18.6 64,15.6 68,15.8 C70.6,16 71.6,18.6 69.8,20" fill="none" stroke="${L.leafLine}" stroke-width="4.2" ${R}/><path d="M60.6,23.8 C61,18.6 64,15.6 68,15.8 C70.6,16 71.6,18.6 69.8,20" fill="none" stroke="${L.leaf}" stroke-width="1.8" ${R}/>
<path d="${BELL}" fill="${L.bellLine}" stroke="${L.bellLine}" stroke-width="4.4" ${R}/><path d="${BELL}" fill="${L.bell}"/>
<g clip-path="url(#fb${wave ? 'w' : 'i'})"><path d="M68,20 C80,28 82,40 78,50 L90,50 L90,20 Z" fill="${L.bellSh}"/><path d="M40,41 C54,44 68,44 82,41 L82,52 L40,52 Z" fill="${L.bellSh}" opacity=".6"/></g>
<path d="M50.4,36 C50.6,30.4 54.6,26.8 59.4,26.2" fill="none" stroke="${L.bellHi}" stroke-width="2.6" ${R}/>
<g fill="none" stroke="${L.bellLine}" stroke-width="1" opacity=".7" ${R}><path d="M55,30 C53,35 53,40 54.4,45"/><path d="M67.4,30 C69.6,35 69.8,40 66.8,45.6"/></g></g>
${arm(shoulder, elbow, hand)}
<path d="M${P(...wandBase)} L${P(...tip)}" stroke="${L.wandLine}" stroke-width="4.6" ${R}/><path d="M${P(...wandBase)} L${P(...tip)}" stroke="${L.wand}" stroke-width="2.2" ${R}/>
<circle cx="${hand[0]}" cy="${hand[1]}" r="3.4" fill="${L.skin}" stroke="${L.skinLine}" stroke-width="2"/>
<path d="${star5(tip[0], tip[1], wave ? 8.6 : 7.4, wave ? .25 : .12)}" fill="${L.star}" stroke="${L.starLine}" stroke-width="2.2" ${R}/>
<circle cx="${f1(tip[0] - 1.6)}" cy="${f1(tip[1] - 1.4)}" r="1.5" fill="#fff"/>
${wave ? sparkle(106, 14, 4.6, '#fffbe0', L.starLine, 1) + sparkle(86, 12, 3, '#fffbe0', L.starLine, .8) + sparkle(108, 34, 3, '#fffbe0', L.starLine, .8) : sparkle(103, 44, 3.2, '#fffbe0', L.starLine, .9)}`;
}
const FAIRY_INNER = { fairy: fairy(false), fairy_wave: fairy(true) };
write('fairy.svg', svg(120, 120, FAIRY_INNER.fairy));
write('fairy_wave.svg', svg(120, 120, FAIRY_INNER.fairy_wave));

// one dragonfly-like wing: root (8,56), two lobes pointing up-right
const WING_ROOT = [8, 56];
function wing(id = 'wg') {
  const up = limbPath(8, 56, 55, 9, 10.6, .95), lo = limbPath(8, 56, 59, 37, 7.4, .95);
  return `<defs><linearGradient id="${id}" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#c9f1e4"/><stop offset=".6" stop-color="#eefcf7"/><stop offset="1" stop-color="#ffffff"/></linearGradient></defs>
<g stroke="#6fa89a" stroke-width="2.2" fill="url(#${id})" fill-opacity=".92" ${R}><path d="${lo}"/><path d="${up}"/></g>
<g fill="none" stroke="#8fc6b7" stroke-width="1" ${R}><path d="M10,54 Q30,34 50,14"/><path d="M22,42 L26,32 M32,32 L38,26 M40,24 L46,22"/><path d="M11,55 Q34,46 55,39"/><path d="M28,48 L32,44 M40,44 L44,40"/></g>
<path d="M18,40 Q28,26 40,18" fill="none" stroke="#ffffff" stroke-width="2.4" opacity=".9" ${R}/>
<g fill="#ffffff"><circle cx="46" cy="16" r="1.4"/><circle cx="50" cy="38" r="1.1"/></g>
<circle cx="8.6" cy="55.4" r="2.6" fill="#bfe8da" stroke="#6fa89a" stroke-width="1.6"/>`;
}
const WING_INNER = wing();
write('fairy_wing.svg', svg(64, 64, WING_INNER));

/* ===================================== NEST ===================================== */
function nest() {
  const OUTER = 'M12,60 C12,44 44,36 80,36 C116,36 148,44 148,60 C148,78 124,92 80,92 C36,92 12,78 12,60 Z';
  const INNER = ['e', 80, 56, 50, 14.6];
  let twigs = '', rim = '';
  const rnd = (i, k) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
  const cols = ['#9a6a3c', '#b8844e', '#7d522b', '#a8763f'];
  for (let i = 0; i < 26; i++) {       // woven diagonal twigs on the outer wall
    const x = 14 + i * 5.2, dir = i % 2 ? 1 : -1, y0 = 58 + rnd(i, 1) * 6;
    twigs += `<path d="M${f1(x)},${f1(y0)} Q${f1(x + dir * 6)},${f1(y0 + 14)} ${f1(x + dir * 12)},${f1(y0 + 30)}" stroke="${cols[i % 4]}" stroke-width="${f1(2.2 + rnd(i, 2) * 1.2)}"/>`;
  }
  for (let i = 0; i < 30; i++) {       // rim twigs following the bowl edge
    const a0 = i / 30 * TAU + rnd(i, 3) * .2, a1 = a0 + .5 + rnd(i, 4) * .3;
    const pt = (a, r) => P(80 + Math.cos(a) * (58 + r), 57 + Math.sin(a) * (20 + r * .45));
    rim += `<path d="M${pt(a0, rnd(i, 5) * 6 - 3)} Q${pt((a0 + a1) / 2, rnd(i, 6) * 8 - 2)} ${pt(a1, rnd(i, 7) * 6 - 3)}" stroke="${cols[(i + 1) % 4]}" stroke-width="${f1(2.6 + rnd(i, 8) * 1.4)}"/>`;
  }
  const tuftAt = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-10,2 C-10,-6 -4,-9 0,-6 C4,-10 11,-6 10,2 Z" fill="#4f8f3a" stroke="#2c5a22" stroke-width="2.4" ${R}/><path d="M-6,0 C-6,-4 -3,-6 0,-4 C3,-6 6,-4 6,0 Z" fill="#7cc25a"/></g>`;
  const flower = (x, y) => `<g transform="translate(${x} ${y})">${[0, 1, 2, 3, 4].map(i => { const a = -Math.PI / 2 + i * TAU / 5; return `<ellipse cx="${f1(Math.cos(a) * 4.4)}" cy="${f1(Math.sin(a) * 4.4)}" rx="3.6" ry="2.6" transform="rotate(${f1(a * 180 / Math.PI)} ${f1(Math.cos(a) * 4.4)} ${f1(Math.sin(a) * 4.4)})" fill="#ffd6e6" stroke="#c0567e" stroke-width="1.4"/>`; }).join('')}<circle r="2.6" fill="#ffcf3a" stroke="#a87a00" stroke-width="1.2"/></g>`;
  return `<defs><clipPath id="nso"><path d="${OUTER}"/></clipPath><radialGradient id="nbi" cx=".5" cy=".62" r=".6"><stop offset="0" stop-color="#2e1a0c"/><stop offset=".7" stop-color="#4a2c16"/><stop offset="1" stop-color="#6a4222"/></radialGradient></defs>
<ellipse cx="80" cy="91" rx="66" ry="7" fill="#000" opacity=".14"/>
<path d="${OUTER}" fill="#5a3a1e" stroke="#5a3a1e" stroke-width="6" ${R}/><path d="${OUTER}" fill="#8e6036"/>
<g clip-path="url(#nso)" fill="none" ${R}>${twigs}<path d="M0,80 C40,96 120,96 160,80 L160,100 L0,100 Z" fill="#5a3a1e" opacity=".35"/></g>
<g fill="none" ${R}>${rim}</g>
${shp(INNER, `fill="#5a3a1e" stroke="#5a3a1e" stroke-width="3"`)}${shp(INNER, 'fill="url(#nbi)"')}
<g fill="none" stroke="#6e4626" stroke-width="1.6" opacity=".8" ${R}><path d="M44,56 C56,62 74,64 92,62"/><path d="M66,50 C80,52 100,52 114,54"/></g>
<path d="M36,46 C52,40 70,38.6 86,38.6" fill="none" stroke="#d9a66a" stroke-width="2.2" opacity=".9" ${R}/>
${tuftAt(24, 66, 1)}${tuftAt(138, 70, .9)}${tuftAt(66, 88, .8)}
${flower(124, 45)}`;
}
write('nest.svg', svg(160, 100, nest()));

/* ===================================== HUD ===================================== */
const HEART = 'M24,41 C14,34 5.4,27 5.4,17.6 C5.4,11 10.4,6.6 16,6.6 C19.6,6.6 22.4,8.6 24,11.4 C25.6,8.6 28.4,6.6 32,6.6 C37.6,6.6 42.6,11 42.6,17.6 C42.6,27 34,34 24,41 Z';
write('heart_full.svg', svg(48, 48, `<defs><clipPath id="hf"><path d="${HEART}"/></clipPath></defs>
<path d="${HEART}" fill="#ff5a78" stroke="#9b1f3e" stroke-width="3.4" ${R}/>
<g clip-path="url(#hf)"><path d="M0,28 C14,36 34,34 48,22 L48,48 L0,48 Z" fill="#e2385c"/></g>
<path d="${HEART}" fill="none" stroke="#9b1f3e" stroke-width="3.4" ${R}/>
<ellipse cx="14.6" cy="15.4" rx="4.6" ry="3" fill="#fff" opacity=".9" transform="rotate(-35 14.6 15.4)"/><circle cx="20.4" cy="12.4" r="1.5" fill="#fff" opacity=".85"/>`));
write('heart_empty.svg', svg(48, 48, `<path d="${HEART}" fill="#f4e4ea" fill-opacity=".8" stroke="#a88e98" stroke-width="3.4" ${R}/>
<path d="M24,35 C17,30 11,25 11,18.4 C11,14.4 13.6,12.2 16.4,12.2" fill="none" stroke="#d4bdc6" stroke-width="2.2" stroke-dasharray="2.6 3" ${R}/>`));

// hop button: two little penguin footprints, an up-curving arrow over a dotted line
const foot = (x, y, a, s = 1) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})"><path d="M0,-1 L-4.6,-7.4 M0,-1 L0,-8.6 M0,-1 L4.6,-7.4" stroke="#a44f06" stroke-width="4.6" ${R}/>
<ellipse cx="0" cy="1" rx="3.8" ry="3.4" fill="#ff9a2e" stroke="#a44f06" stroke-width="2"/><path d="M0,-1 L-4.6,-7.4 M0,-1 L0,-8.6 M0,-1 L4.6,-7.4" stroke="#ff9a2e" stroke-width="2" ${R}/></g>`;
const HOP_ARC = 'M8,30 C9,16 20,7.6 34,9.2';
write('flip.svg', svg(48, 48, `<path d="M4,44 L44,44" stroke="#2b3a5c" stroke-width="5.6" stroke-dasharray=".1 7.4" ${R}/>
<path d="M4,44 L44,44" stroke="#ffffff" stroke-width="3" stroke-dasharray=".1 7.4" ${R}/>
${foot(14, 36, -12)}${foot(27, 34, 14)}
<path d="${HOP_ARC}" fill="none" stroke="#141c31" stroke-width="7.6" ${R}/>
<path d="M31.4,2.6 L40.6,9.6 L31.6,15.6 Z" fill="#141c31" stroke="#141c31" stroke-width="3.6" ${R}/>
<path d="${HOP_ARC}" fill="none" stroke="#ffffff" stroke-width="3.8" ${R}/>
<path d="M32.4,5.4 L37.6,9.6 L32.6,13 Z" fill="#ffffff" stroke="#ffffff" stroke-width="1.2" ${R}/>`));

// lullaby bar icon: an open storybook with a small egg on it
write('songbar.svg', svg(64, 64, `<path d="M4,22 L32,27 L60,22 L60,50 L32,56 L4,50 Z" fill="#7e2a2f" stroke="#4a1a1e" stroke-width="3.4" ${R}/>
<path d="M7,18 C16,16 26,17.4 32,22 L32,51 C26,46.6 16,45.6 7,47.6 Z" fill="#fff6e0" stroke="#5a3a2a" stroke-width="2.8" ${R}/>
<path d="M57,18 C48,16 38,17.4 32,22 L32,51 C38,46.6 48,45.6 57,47.6 Z" fill="#f4e6c6" stroke="#5a3a2a" stroke-width="2.8" ${R}/>
<g fill="none" stroke="#d8c39a" stroke-width="1.8" ${R}><path d="M11,26 C17,25 23,25.6 27,27.6"/><path d="M11,32 C17,31 23,31.6 27,33.6"/><path d="M11,38 C17,37 23,37.6 27,39.6"/><path d="M37,39.6 C41,37.6 47,37 53,38"/></g>
<g transform="translate(17.2 1.6) scale(.62)">${egg(0, "sbe")}</g>
${sparkle(54, 10, 4, '#ffe066', '#a86a00', 1.2)}`));

/* ===================================== PUFF ===================================== */
const PUFF = [['c', 20, 37, 12], ['c', 32, 27, 14.5], ['c', 45, 35, 12], ['c', 32, 41, 13]];
write('puff.svg', svg(64, 64, `<defs>${clipDef('pf', PUFF)}</defs>
${outline(PUFF, '#d9dde6', 4)}${fills(PUFF, '#ffffff')}
<g clip-path="url(#pf)"><path d="M0,42 C14,50 34,52 64,42 L64,64 L0,64 Z" fill="#eceef3"/></g>
<ellipse cx="27" cy="21" rx="6" ry="3.4" fill="#ffffff" transform="rotate(-25 27 21)"/>`));

/* ===================================== APP ICON ===================================== */
// Tuck waddling right, three coloured eggs marching behind her, the golden egg glinting, a toadstool in the corner
const eggAt = (inner, cx, by, s, rot) => `<g transform="translate(${f1(cx - 24 * s)} ${f1(by - 45 * s)}) rotate(${rot} ${f1(24 * s)} ${f1(45 * s)}) scale(${s})">${inner}</g>`;
write('icon.svg', svg(256, 256, `<defs>
<radialGradient id="ibg" cx="55%" cy="45%" r="75%"><stop offset="0" stop-color="#c4ec9f"/><stop offset=".6" stop-color="#97d072"/><stop offset="1" stop-color="#5f9f4a"/></radialGradient></defs>
<rect width="256" height="256" fill="url(#ibg)"/>
<g fill="#7fbf5c" opacity=".7"><circle cx="40" cy="48" r="5"/><circle cx="48" cy="44" r="5"/><circle cx="44" cy="53" r="5"/><circle cx="200" cy="228" r="5"/><circle cx="208" cy="224" r="5"/><circle cx="204" cy="233" r="5"/><circle cx="120" cy="236" r="4"/><circle cx="127" cy="233" r="4"/></g>
<g fill="#ffffff" opacity=".85"><circle cx="30" cy="120" r="2.6"/><circle cx="230" cy="150" r="2.4"/><circle cx="150" cy="30" r="2"/></g>
<g transform="translate(196 14)">
  <path d="M22,34 C20,46 22,56 20,64 L40,64 C38,56 40,46 38,34 Z" fill="#fff3dc" stroke="#8a5a3a" stroke-width="3.4" ${R}/>
  <path d="M-4,36 C-4,14 14,2 30,2 C46,2 64,14 64,36 C50,42 10,42 -4,36 Z" fill="#e5484d" stroke="#7e1a22" stroke-width="3.6" ${R}/>
  <path d="M6,26 C10,14 20,8 30,8" fill="none" stroke="#ff8a8e" stroke-width="3" ${R}/>
  <g fill="#ffffff"><circle cx="18" cy="20" r="4.6"/><circle cx="38" cy="14" r="4"/><circle cx="50" cy="28" r="4.4"/><circle cx="30" cy="30" r="3"/></g>
</g>
<ellipse cx="80" cy="236" rx="62" ry="9" fill="#2c5a22" opacity=".2"/>
${eggAt(EGG_INNER[2], 40, 236, 1.28, -8)}${eggAt(EGG_INNER[1], 78, 231, 1.4, 6)}${eggAt(EGG_INNER[0], 116, 226, 1.5, -5)}
${eggAt(GOLD_INNER, 64, 124, 1.85, 10)}
<ellipse cx="160" cy="205" rx="54" ry="10" fill="#2c5a22" opacity=".25"/>
<g transform="translate(76 40) scale(1.78)">${tuck('happy', 'itk')}</g>`));

console.log('wrote SVGs to', OUT);
module.exports = { BODY_CENTRE, HEAD_CENTRE, FEET_Y, EGG_CENTRE, CHICK_CENTRE, FAIRY_CENTRE, WAND_TIP, WING_AT, WING_ROOT };
