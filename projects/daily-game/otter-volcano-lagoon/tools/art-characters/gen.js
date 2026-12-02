// Generates Kiko's Volcano Lagoon character + item SVGs. 100% original hand-written artwork.
// Usage: node gen.js [outDir]
// Technique: each silhouette is drawn twice — first as a fat stroke in the dark "line" tone
// (gives a clean ~3 px outline around the UNION of shapes), then the flat fills on top.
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
const P = (x, y) => `${f1(x)},${f1(y)}`;

// 4-point sparkle (curved star)
const sparkle = (x, y, s, c = '#fffbe0', line = '#c7861a', sw = 1.2) =>
  `<path d="M${x},${y - s} C${f1(x + s * .18)},${f1(y - s * .2)} ${f1(x + s * .2)},${f1(y - s * .18)} ${x + s},${y} C${f1(x + s * .2)},${f1(y + s * .18)} ${f1(x + s * .18)},${f1(y + s * .2)} ${x},${y + s} ` +
  `C${f1(x - s * .18)},${f1(y + s * .2)} ${f1(x - s * .2)},${f1(y + s * .18)} ${x - s},${y} C${f1(x - s * .2)},${f1(y - s * .18)} ${f1(x - s * .18)},${f1(y - s * .2)} ${x},${y - s} Z" fill="${c}"${line ? ` stroke="${line}" stroke-width="${sw}"` : ''} ${R}/>`;

const el = {
  c: (s, a) => `<circle cx="${s[1]}" cy="${s[2]}" r="${s[3]}" ${a}/>`,
  e: (s, a) => `<ellipse cx="${s[1]}" cy="${s[2]}" rx="${s[3]}" ry="${s[4]}"${s[5] ? ` transform="rotate(${s[5]} ${s[1]} ${s[2]})"` : ''} ${a}/>`,
  p: (s, a) => `<path d="${s[1]}"${s[2] ? ` transform="${s[2]}"` : ''} ${a}/>`,
};
const shp = (s, a) => el[s[0]](s, a);
const outline = (shapes, line, w = 6) => shapes.map(s => shp(s, `fill="${line}" stroke="${line}" stroke-width="${w}" ${R}`)).join('');
const fills = (shapes, fill) => shapes.map(s => shp(s, `fill="${fill}"`)).join('');
const clipDef = (id, shapes) => `<clipPath id="${id}">${shapes.map(s => shp(s, '')).join('')}</clipPath>`;

/* ============================== FLOWER (hibiscus) ============================== */
// Neutral white flower; the renderer tints the petals (multiply) with the current star colour.
const FL = { petal: '#ffffff', shade: '#e6e6e6', line: '#7a7a7a', mid: '#ffb020', midLine: '#c07a10', dot: '#fff2b0' };
// petals drawn in a 32×32 box around (16,16); returns inner markup
function flowerInner(C = FL, id = 'fl') {
  const cx = 16, cy = 16, petals = [];
  for (let i = 0; i < 5; i++) {
    const a = -90 + 18 + i * 72; // tilted a bit so it looks hand-placed
    // broad rounded petal with a slightly wavy tip, from the centre outward
    const L = 13.2, W = 7.4;
    const d = `M0,0 C${W * .5},-2 ${W},${-L * .45} ${W * .82},${-L * .8} C${W * .6},${-L * 1.02} ${W * .2},${-L * 1.04} 0,${-L * .94} C${-W * .2},${-L * 1.04} ${-W * .6},${-L * 1.02} ${-W * .82},${-L * .8} C${-W},${-L * .45} ${-W * .5},-2 0,0 Z`;
    petals.push(`translate(${cx} ${cy}) rotate(${a + 90})`);
    petals[i] = { d, t: `translate(${cx} ${cy}) rotate(${a + 90})` };
  }
  const P5 = petals.map(p => `<path d="${p.d}" transform="${p.t}" fill="${C.petal}" stroke="${C.line}" stroke-width="1.5" ${R}/>`).join('');
  const veins = petals.map(p => `<g transform="${p.t}"><path d="M0,-2 C-1.4,-5 -1.6,-8 -1,-10.6" fill="none" stroke="${C.shade}" stroke-width="3.4" ${R}/>` +
    `<path d="M0,-3 L0,-9 M-2.2,-3.6 L-3.6,-8.4 M2.2,-3.6 L3.6,-8.4" fill="none" stroke="${C.shade}" stroke-width=".9" ${R}/></g>`).join('');
  // soft shade ring near the centre + stamen column with pollen dots
  return `${P5}${veins}
<circle cx="${cx}" cy="${cy}" r="5.4" fill="${C.shade}"/>
<circle cx="${cx}" cy="${cy}" r="3.4" fill="${C.mid}" stroke="${C.midLine}" stroke-width="1.1"/>
<path d="M${cx + 1},${cy - 1} L${cx + 5.6},${cy - 6.2}" stroke="${C.midLine}" stroke-width="1.6" ${R}/>
<g fill="${C.mid}" stroke="${C.midLine}" stroke-width=".7"><circle cx="${cx + 6.2}" cy="${cy - 7}" r="1.3"/><circle cx="${cx + 4.2}" cy="${cy - 7.6}" r="1.1"/><circle cx="${cx + 7.2}" cy="${cy - 5}" r="1.1"/></g>
<circle cx="${cx - 1}" cy="${cy - 1}" r="1" fill="${C.dot}"/>`;
}
write('flower.svg', svg(32, 32, flowerInner()));

/* ============================== KIKO (sea otter) ============================== */
const K = {
  fur: '#8a5a3c', furHi: '#a8744f', furSh: '#6f4630', line: '#43261a',
  cream: '#f2dcbb', creamSh: '#ddbf98', muzzle: '#fbefdc',
  paw: '#6a4129', pawHi: '#82543a', earIn: '#5b3422',
  nose: '#3a2016', eye: '#2a170e', blush: '#ff8f86', mouth: '#b8424f', tongue: '#ff9aa6',
  whisker: '#4a2c1c', drop: '#c9f0ff', dropLine: '#2f7fa6',
};
// shared body geometry (identical in every frame); body centre ≈ (50,52)
const BODY = ['e', 45, 58, 23, 16.6, -4];
const HEAD = ['e', 66, 42, 18.5, 17, 0];
const EARS = [['c', 52.5, 29.5, 5.4], ['c', 79, 28.6, 5]];
// flower anchor (centre in the 100×100 box, flower.svg drawn as a FLOWER_BOX square)
const FLOWER = { x: 49, y: 27, box: 22 };
// tail: flat paddle trailing left from the rump; per-frame rotation around its root
const TAIL_ROOT = [25, 58];
const tailShape = rot => ['p', 'M28,52.2 C21,52.4 14.4,54 11.4,57 C9.6,59.4 11,62.6 14.4,63.2 C18.6,64 23.4,63.8 29,63.2 Z',
  rot ? `rotate(${rot} ${TAIL_ROOT[0]} ${TAIL_ROOT[1]})` : ''];
// small rounded paw (oval + toe marks), angle in degrees, toes pointing along +x after rotation
function paw(x, y, ang, s = 1, fill = K.paw) {
  return `<g transform="translate(${x} ${y}) rotate(${ang}) scale(${s})">
<ellipse cx="0" cy="0" rx="5.4" ry="4" fill="${fill}" stroke="${K.line}" stroke-width="2.2"/>
<path d="M2.6,-1.6 L4.2,-1.9 M2.9,.2 L4.6,.2 M2.6,2 L4.2,2.3" stroke="${K.line}" stroke-width=".9" opacity=".7" ${R}/>
<ellipse cx="-1.2" cy="-1.4" rx="2" ry="1" fill="${K.pawHi}"/></g>`;
}
// webbed hind foot (a bit bigger, flat)
function foot(x, y, ang) {
  return `<g transform="translate(${x} ${y}) rotate(${ang})">
<path d="M0,-3.6 C-4,-4.6 -8,-5.8 -9.6,-4 C-10.6,-2 -10.6,2 -9.6,4 C-8,5.8 -4,4.6 0,3.6 Z" fill="${K.paw}" stroke="${K.line}" stroke-width="2.2" ${R}/>
<path d="M-2,-1.4 L-8,-2.6 M-2,1.4 L-8,2.6" stroke="${K.furSh}" stroke-width="1" ${R}/></g>`;
}
const FRAMES = {
  //            tail rot, far front paw, near front paw, far hind, near hind
  idle: { tail: 0, farP: [56, 42, -30], nearP: [62, 71, 40], farF: [31, 46, 200], nearF: [31, 71, 160] },
  happy: { tail: 14, farP: [86, 30, -35], nearP: [86, 57, 20], farF: [30, 46, 215], nearF: [30, 70, 150] },
  ouch: { tail: -12, farP: [50, 41, -100], nearP: [57, 74, 100], farF: [33, 45, 235], nearF: [32, 72, 125] },
  jump: { tail: 42, farP: [88, 44, -6], nearP: [88, 52, 6], farF: [32, 46, 190], nearF: [31, 70, 170] },
};
const EYE = [[60.4, 40], [74.2, 39.2]];
const eyeOpen = (cx, cy, s = 1) => `<ellipse cx="${cx}" cy="${cy}" rx="${f1(3.8 * s)}" ry="${f1(4.5 * s)}" fill="${K.eye}"/>
<circle cx="${f1(cx + 1.3 * s)}" cy="${f1(cy - 1.7 * s)}" r="${f1(1.6 * s)}" fill="#fff"/><circle cx="${f1(cx - 1.3 * s)}" cy="${f1(cy + 1.8 * s)}" r="${f1(.75 * s)}" fill="#fff" opacity=".9"/>`;
function spiral(cx, cy, r, turns = 2.2) {
  let d = '';
  for (let i = 0; i <= 40; i++) {
    const t = i / 40, a = t * turns * Math.PI * 2, rr = r * t;
    d += (i ? ' L' : 'M') + f1(cx + rr * Math.cos(a)) + ',' + f1(cy + rr * Math.sin(a));
  }
  return `<path d="${d}" fill="none" stroke="${K.eye}" stroke-width="1.6" ${R}/>`;
}
const blush = (k = 1, dy = 0) => `<ellipse cx="56" cy="${48.6 + dy}" rx="${f1(3.4 * k)}" ry="${f1(2.1 * k)}" fill="${K.blush}" opacity=".75"/><ellipse cx="81.4" cy="${47.4 + dy}" rx="${f1(2.6 * k)}" ry="${f1(1.9 * k)}" fill="${K.blush}" opacity=".75"/>`;
// muzzle: two puffy cream cheeks + nose; dy lets the jump frame "tuck" the face down
const muzzle = (dy = 0, puff = 1) => `<ellipse cx="${f1(64.4)}" cy="${f1(49.4 + dy)}" rx="${f1(4.8 * puff)}" ry="${f1(3.8 * puff)}" fill="${K.muzzle}" stroke="${K.creamSh}" stroke-width=".9"/>
<ellipse cx="${f1(72.4)}" cy="${f1(49 + dy)}" rx="${f1(4.8 * puff)}" ry="${f1(3.8 * puff)}" fill="${K.muzzle}" stroke="${K.creamSh}" stroke-width=".9"/>
<g fill="${K.creamSh}"><circle cx="62.6" cy="${f1(49 + dy)}" r=".6"/><circle cx="65" cy="${f1(50.6 + dy)}" r=".6"/><circle cx="74" cy="${f1(48.6 + dy)}" r=".6"/><circle cx="71.6" cy="${f1(50.4 + dy)}" r=".6"/></g>
<path d="M65.4,${f1(44.8 + dy)} C65.4,${f1(43.2 + dy)} 71.4,${f1(43 + dy)} 71.4,${f1(44.6 + dy)} C71.4,${f1(46.6 + dy)} 69.4,${f1(47.6 + dy)} 68.4,${f1(47.6 + dy)} C67.4,${f1(47.6 + dy)} 65.4,${f1(46.6 + dy)} 65.4,${f1(44.8 + dy)} Z" fill="${K.nose}"/>
<ellipse cx="67" cy="${f1(44.6 + dy)}" rx="1.3" ry=".7" fill="#fff" opacity=".7"/>`;
const whiskers = (dy = 0) => `<g fill="none" stroke="${K.whisker}" stroke-width="1.25" ${R}>
<path d="M76.4,${f1(48 + dy)} C82,${f1(46 + dy)} 87,${f1(45.4 + dy)} 92.4,${f1(45.6 + dy)}"/><path d="M76.8,${f1(50 + dy)} C82,${f1(49.6 + dy)} 88,${f1(50.2 + dy)} 93,${f1(51.4 + dy)}"/><path d="M76.2,${f1(51.8 + dy)} C81,${f1(53 + dy)} 85.6,${f1(54.6 + dy)} 89.6,${f1(56.6 + dy)}"/>
<path d="M60,${f1(48.6 + dy)} C55.6,${f1(47.4 + dy)} 51.4,${f1(47.4 + dy)} 47.6,${f1(48.4 + dy)}"/><path d="M60,${f1(50.6 + dy)} C55.6,${f1(50.8 + dy)} 52,${f1(51.8 + dy)} 48.6,${f1(53.4 + dy)}"/></g>`;
const smallMouth = (dy = 0) => `<path d="M66.2,${f1(52.4 + dy)} C67.4,${f1(54 + dy)} 69.4,${f1(54 + dy)} 70.6,${f1(52.4 + dy)}" fill="none" stroke="${K.line}" stroke-width="1.3" ${R}/>`;
const drop = (x, y, s = 1, rot = 0) => `<path d="M0,-4.6 C1.6,-2 3,-.4 3,1.4 C3,3.2 1.6,4.4 0,4.4 C-1.6,4.4 -3,3.2 -3,1.4 C-3,-.4 -1.6,-2 0,-4.6 Z" transform="translate(${x} ${y}) rotate(${rot}) scale(${s})" fill="${K.drop}" stroke="${K.dropLine}" stroke-width="1.1" ${R}/>`;
const bubble = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#e9fbff" fill-opacity=".55" stroke="${K.dropLine}" stroke-width=".9"/><circle cx="${f1(x - r * .35)}" cy="${f1(y - r * .35)}" r="${f1(r * .3)}" fill="#fff"/>`;
const FACE = {
  idle: () => `${eyeOpen(...EYE[0])}${eyeOpen(...EYE[1], .92)}${blush()}${whiskers()}${muzzle()}${smallMouth()}`,
  happy: () => `<g fill="none" stroke="${K.eye}" stroke-width="2.6" ${R}><path d="M56.6,41.4 C57.4,36.4 63.4,36.4 64.2,41.4"/><path d="M70.8,40.6 C71.6,35.8 77,35.8 77.8,40.6"/></g>${blush(1.2)}${whiskers()}
<path d="M64.2,51.6 C64.4,57.6 72.4,57.6 72.6,51.6 Z" fill="${K.mouth}" stroke="${K.line}" stroke-width="1.3" ${R}/><ellipse cx="68.4" cy="55" rx="2.6" ry="1.5" fill="${K.tongue}"/>${muzzle()}`,
  ouch: () => `<circle cx="${EYE[0][0]}" cy="${EYE[0][1]}" r="4.6" fill="#fff" stroke="${K.creamSh}" stroke-width="1"/>${spiral(EYE[0][0], EYE[0][1], 4.2)}
<circle cx="${EYE[1][0]}" cy="${EYE[1][1]}" r="4.3" fill="#fff" stroke="${K.creamSh}" stroke-width="1"/>${spiral(EYE[1][0], EYE[1][1], 3.9, -2.2)}${blush(.9)}${whiskers()}
<path d="M63.4,54 C64.4,52.6 65.4,52.6 66.4,54 C67.4,55.4 68.4,55.4 69.4,54 C70.4,52.6 71.4,52.6 72.4,54" fill="none" stroke="${K.line}" stroke-width="1.4" ${R}/>${muzzle(-1.4)}`,
  // dive-ready: eyes squeezed shut, cheeks puffed (holding her breath), face tucked down
  jump: () => `<g fill="none" stroke="${K.eye}" stroke-width="2.4" ${R}><path d="M56.4,40.4 L61.6,42.6 L56.6,44.8"/><path d="M78.6,40 L73.4,42.2 L78.4,44.4"/></g>${blush(1.2, 1.6)}${whiskers(1.6)}${muzzle(1.6, 1.15)}
<circle cx="68.4" cy="55.8" r="1.7" fill="${K.mouth}" stroke="${K.line}" stroke-width="1"/>`,
};
function otter(frame, id = 'k' + frame[0], flowerC = FL) {
  const F = FRAMES[frame];
  const TAIL = tailShape(F.tail);
  const SIL = [TAIL, BODY, HEAD, ...EARS];
  const extra = frame === 'ouch' ? `${drop(88, 30, 1, 20)}${drop(37, 33, .85, -25)}${drop(93, 62, .8, 35)}${sparkle(84, 18, 3.2, '#fff6b0', '#c7861a', 1)}`
    : frame === 'jump' ? `${bubble(94, 38, 2.4)}${bubble(96, 31, 1.6)}${bubble(91, 26, 1.1)}`
      : frame === 'happy' ? `${sparkle(90, 22, 3.6, '#fff6b0', '#c7861a', 1)}${sparkle(34, 34, 2.6, '#fff6b0', '#c7861a', .9)}` : '';
  const fx = FLOWER.x - FLOWER.box / 2, fy = FLOWER.y - FLOWER.box / 2, fs = FLOWER.box / 32;
  return `<defs>${clipDef(id + 'b', [BODY])}${clipDef(id + 'h', [HEAD])}${clipDef(id + 't', [TAIL])}</defs>
${foot(...F.farF)}${paw(...F.farP, .95, K.furSh)}
${outline(SIL, K.line, 6)}${fills([TAIL], K.furSh)}
<g clip-path="url(#${id}t)"><path d="M0,61 C10,64 20,64 30,62 L30,80 L0,80 Z" fill="#5a3826" transform="${TAIL[2] || ''}"/>
<path d="M12,56.4 C16,55 21,54.6 26,54.6" fill="none" stroke="${K.fur}" stroke-width="2.2" ${R} transform="${TAIL[2] || ''}"/></g>
${fills([BODY], K.fur)}
<g clip-path="url(#${id}b)">
  <path d="M10,64 C26,72 50,74 72,64 L72,90 L10,90 Z" fill="${K.furSh}"/>
  <ellipse cx="62" cy="58" rx="9" ry="9" fill="${K.cream}"/>
  <path d="M28,49.4 C35,44.6 45,42.8 54,44" fill="none" stroke="${K.furHi}" stroke-width="3.4" ${R}/>
  <path d="M30,58 C33,56.6 36,56.4 38.6,57" fill="none" stroke="${K.furSh}" stroke-width="1.4" ${R}/>
  <path d="M38,64 C41,62.6 44,62.4 46.6,63" fill="none" stroke="${K.furSh}" stroke-width="1.4" ${R}/>
</g>
${fills(EARS, K.fur)}${EARS.map(e => `<circle cx="${e[1] + .4}" cy="${e[2] + .6}" r="${f1(e[3] * .5)}" fill="${K.earIn}"/>`).join('')}
${fills([HEAD], K.fur)}
<g clip-path="url(#${id}h)">
  <ellipse cx="67.6" cy="47.6" rx="16.4" ry="13.6" fill="${K.cream}"/>
  <path d="M48,52 C56,58.6 72,60.6 86,54 L86,62 L48,62 Z" fill="${K.creamSh}"/>
  <path d="M54,30.6 C58,27.4 64,26 69.4,26.4" fill="none" stroke="${K.furHi}" stroke-width="2.6" ${R}/>
</g>
${FACE[frame]()}
${foot(...F.nearF)}${paw(...F.nearP)}
<g transform="translate(${fx} ${fy}) scale(${fs})">${flowerInner(flowerC, id + 'f')}</g>
${extra}`;
}
for (const f of Object.keys(FRAMES)) write(`otter_${f}.svg`, svg(100, 100, otter(f)));

/* ============================== WISH STARS ============================== */
const SC = [
  { fill: '#ff6f9a', sh: '#e84d7d', line: '#9a1f4c', hi: '#ffd3e1' }, // coral pink — white dots
  { fill: '#ffd23f', sh: '#f0ad17', line: '#8f5a00', hi: '#fff6c8' }, // sunny yellow — white stripes
  { fill: '#b48cff', sh: '#9467ec', line: '#4c2a9c', hi: '#ece2ff' }, // lavender — white ring round the face
  { fill: '#8fe05a', sh: '#68bf3a', line: '#2f6e17', hi: '#e2fbd0' }, // lime — white arm-tip caps
];
const CX = 24, CY = 24;
function starPts(Ro, Ri, rot = -90, cx = CX, cy = CY) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = rad(rot + i * 36), r = i % 2 ? Ri : Ro;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return pts;
}
// rounded chunky star: soft bezier through tips + valleys
function starPath(Ro, Ri, rot = -90, cx = CX, cy = CY) {
  const p = starPts(Ro, Ri, rot, cx, cy);
  let d = `M${P(...p[1])}`;
  for (let i = 0; i < 5; i++) {
    const v0 = p[(2 * i + 1) % 10], t = p[(2 * i + 2) % 10], v1 = p[(2 * i + 3) % 10];
    const ta = Math.atan2(t[1] - cy, t[0] - cx), tn = [-Math.sin(ta), Math.cos(ta)], w = Ro * .2;
    const tl = [t[0] - tn[0] * w, t[1] - tn[1] * w], tr = [t[0] + tn[0] * w, t[1] + tn[1] * w];
    d += ` C${P((v0[0] + tl[0]) / 2, (v0[1] + tl[1]) / 2)} ${P(tl[0], tl[1])} ${P(tl[0] + Math.cos(ta) * w * .5, tl[1] + Math.sin(ta) * w * .5)}` +
      ` C${P(t[0] + Math.cos(ta) * w * 1.1 - tn[0] * w * .5, t[1] + Math.sin(ta) * w * 1.1 - tn[1] * w * .5)} ${P(t[0] + Math.cos(ta) * w * 1.1 + tn[0] * w * .5, t[1] + Math.sin(ta) * w * 1.1 + tn[1] * w * .5)} ${P(tr[0] + Math.cos(ta) * w * .5, tr[1] + Math.sin(ta) * w * .5)}` +
      ` C${P(tr[0], tr[1])} ${P((v1[0] + tr[0]) / 2, (v1[1] + tr[1]) / 2)} ${P(...v1)}`;
  }
  return d + ' Z';
}
const ARM = i => rad(-90 + i * 72);
// white patterns, each with a thin darker rim so they read on the light yellow / lime fills too
function pattern(kind, C, Ro) {
  const W = '#ffffff', rim = C.line, ro = .45;
  let s = '';
  if (kind === 0) { // dots along each arm
    for (let i = 0; i < 5; i++) {
      const a = ARM(i);
      [[.5, 2.7], [.8, 2]].forEach(([u, r]) => {
        const x = f1(CX + Math.cos(a) * Ro * u), y = f1(CY + Math.sin(a) * Ro * u);
        s += `<circle cx="${x}" cy="${y}" r="${f1(r + .9)}" fill="${rim}" opacity="${ro}"/><circle cx="${x}" cy="${y}" r="${r}" fill="${W}"/>`;
      });
    }
  } else if (kind === 1) { // two stripes across each arm
    for (let i = 0; i < 5; i++) {
      const a = ARM(i), n = [-Math.sin(a), Math.cos(a)];
      [.52, .82].forEach(u => {   // visual QA 2026-12-02: wide, bold stripes (readable at 24 CSS px and colour-blind)
        const m = [CX + Math.cos(a) * Ro * u, CY + Math.sin(a) * Ro * u], w = 9;
        const d = `M${P(m[0] - n[0] * w, m[1] - n[1] * w)} L${P(m[0] + n[0] * w, m[1] + n[1] * w)}`;
        s += `<path d="${d}" stroke="${rim}" stroke-width="7" opacity=".75" ${R}/><path d="${d}" stroke="${W}" stroke-width="4.8" ${R}/>`;
      });
    }
  } else if (kind === 2) { // ring around the face
    s = `<circle cx="${CX}" cy="${CY + .4}" r="10.6" fill="none" stroke="${rim}" stroke-width="5.2" opacity="${ro}"/><circle cx="${CX}" cy="${CY + .4}" r="10.6" fill="none" stroke="${W}" stroke-width="3.4"/>`;
  } else if (kind === 3) { // white caps on every arm tip
    for (let i = 0; i < 5; i++) {
      const a = ARM(i), x = f1(CX + Math.cos(a) * Ro * 1.02), y = f1(CY + Math.sin(a) * Ro * 1.02);   // caps cover the outer ~40 % of each arm
      s += `<circle cx="${x}" cy="${y}" r="9.9" fill="${rim}" opacity=".9"/><circle cx="${x}" cy="${y}" r="8.3" fill="${W}"/>`;
    }
  }
  return s;
}
function starFace(C) {
  const ey = CY - 1.4;
  const eye = x => `<ellipse cx="${x}" cy="${ey}" rx="1.7" ry="2.2" fill="${C.line}"/><circle cx="${f1(x + .5)}" cy="${f1(ey - .8)}" r=".75" fill="#fff"/>`;
  const mouth = `<path d="M${CX - 2.4},${CY + 2.4} C${CX - 1},${CY + 4.8} ${CX + 1},${CY + 4.8} ${CX + 2.4},${CY + 2.4}" fill="none" stroke="${C.line}" stroke-width="1.5" ${R}/>`;
  return `${eye(CX - 3.1)}${eye(CX + 3.1)}${mouth}
<ellipse cx="${CX - 6.2}" cy="${CY + 2.2}" rx="1.7" ry="1.05" fill="#ff4f7e" opacity=".5"/><ellipse cx="${CX + 6.2}" cy="${CY + 2.2}" rx="1.7" ry="1.05" fill="#ff4f7e" opacity=".5"/>`;
}
function star(kind, C, id, { Ro = 19, Ri = 9.8, rot = -90 } = {}) {
  const d = starPath(Ro, Ri, rot);
  return `<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs>
<path d="${d}" fill="${C.line}" stroke="${C.line}" stroke-width="6" ${R}/>
<path d="${d}" fill="${C.fill}"/>
<g clip-path="url(#${id})">
  <path d="M0,30 C12,37 34,37 48,27 L48,48 L0,48 Z" fill="${C.sh}" opacity=".85"/>
  ${pattern(kind, C, Ro)}
</g>
<path d="M${CX - 1.6},${CY - Ro * .5} C${CX - 1.2},${CY - Ro * .72} ${CX - .4},${CY - Ro * .84} ${CX + .2},${CY - Ro * .88}" fill="none" stroke="#fff" stroke-width="2" opacity=".95" ${R}/>
${starFace(C)}`;
}
const STAR_INNER = SC.map((C, k) => id => star(k, C, id));
SC.forEach((C, k) => write(`star_${k}.svg`, svg(48, 48, STAR_INNER[k]('s' + k))));

/* ============================== HUD ============================== */
const HEART = 'M24,41 C14,34 5.4,27 5.4,17.6 C5.4,11 10.4,6.6 16,6.6 C19.6,6.6 22.4,8.6 24,11.4 C25.6,8.6 28.4,6.6 32,6.6 C37.6,6.6 42.6,11 42.6,17.6 C42.6,27 34,34 24,41 Z';
write('heart_full.svg', svg(48, 48, `<defs><clipPath id="hf"><path d="${HEART}"/></clipPath></defs>
<path d="${HEART}" fill="#ff5a78" stroke="#9b1f3e" stroke-width="3.4" ${R}/>
<g clip-path="url(#hf)"><path d="M0,28 C14,36 34,34 48,22 L48,48 L0,48 Z" fill="#e2385c"/></g>
<path d="${HEART}" fill="none" stroke="#9b1f3e" stroke-width="3.4" ${R}/>
<ellipse cx="14.6" cy="15.4" rx="4.6" ry="3" fill="#fff" opacity=".9" transform="rotate(-35 14.6 15.4)"/><circle cx="20.4" cy="12.4" r="1.5" fill="#fff" opacity=".85"/>`));
write('heart_empty.svg', svg(48, 48, `<path d="${HEART}" fill="#f4e4ea" fill-opacity=".85" stroke="#a88e98" stroke-width="3.4" ${R}/>
<path d="M24,35 C17,30 11,25 11,18.4 C11,14.4 13.6,12.2 16.4,12.2" fill="none" stroke="#d4bdc6" stroke-width="2.2" stroke-dasharray="2.6 3" ${R}/>`));

// dive button: a curved arrow arcs over a wave and down into it; a tiny otter dives head first along it
const miniOtter = `<g transform="translate(31 23) rotate(64) scale(1.22)">
<path d="M-9,-1.6 C-13,-1.4 -16,-.4 -17,1.4 C-16,3 -13,3.2 -9,2.6 Z" fill="${K.fur}" stroke="${K.line}" stroke-width="1.8" ${R}/>
<ellipse cx="-2" cy="0" rx="8.6" ry="5.6" fill="${K.fur}" stroke="${K.line}" stroke-width="2"/>
<circle cx="6.6" cy="0" r="5.4" fill="${K.fur}" stroke="${K.line}" stroke-width="2"/>
<circle cx="4.6" cy="-5" r="1.9" fill="${K.fur}" stroke="${K.line}" stroke-width="1.4"/>
<ellipse cx="8.4" cy=".8" rx="3.6" ry="3.4" fill="${K.cream}"/><circle cx="11" cy=".6" r="1.1" fill="${K.nose}"/>
<path d="M6,-1.8 L7.6,-.6" stroke="${K.eye}" stroke-width="1.2" ${R}/>
<ellipse cx="-3" cy="-2" rx="4" ry="1.3" fill="${K.furHi}"/></g>`;
const arc = 'M6.4,35 C5,20 12,8 22.4,6.6';
write('flip.svg', svg(48, 48, `<path d="M0,38 C5,34.6 9.6,34.6 14,37.6 C18.6,40.8 23.4,40.8 28,37.6 C32.4,34.6 37.2,34.6 41.6,37.6 C44,39.2 46,39.6 48,39 L48,48 L0,48 Z" fill="#7fe0e6" stroke="#1f6f78" stroke-width="2.4" ${R}/>
<path d="M4,43.4 C8,41.6 11,41.8 14,43.2 M26,43.6 C30,42 33,42 36,43.4" fill="none" stroke="#ffffff" stroke-width="1.8" opacity=".9" ${R}/>
<path d="${arc}" fill="none" stroke="#7a3f08" stroke-width="7.4" ${R}/>
<path d="${arc}" fill="none" stroke="#ffb33f" stroke-width="3.8" ${R}/>
${miniOtter}
<g fill="#ffffff" stroke="#1f6f78" stroke-width="1.1"><circle cx="42.6" cy="31" r="2"/><circle cx="45" cy="26" r="1.3"/><circle cx="34" cy="31.4" r="1.5"/></g>`));

// song bar icon: a coconut-shell cup with a sunny star on it
const CUP = 'M7,27 C7,44 18,57 32,57 C46,57 57,44 57,27 Z';
let fibres = '';
[[14, 34, 19, 33], [12, 42, 17, 44], [22, 50, 27, 48], [44, 36, 49, 33], [46, 46, 51, 44], [38, 52, 43, 51], [20, 38, 23, 41]].forEach(([a, b, c, d]) => { fibres += `<path d="M${a},${b} L${c},${d}" stroke="#5e3a20" stroke-width="1.4" ${R}/>`; });
write('songbar.svg', svg(64, 64, `<defs><clipPath id="cup"><path d="${CUP}"/></clipPath></defs>
<path d="M44,24 L52,5" stroke="#9c3d5a" stroke-width="5.4" ${R}/><path d="M44,24 L52,5" stroke="#ff8fb4" stroke-width="3" ${R}/>
<path d="M46.4,18.6 L48,14.8 M49.2,12 L50.6,8.8" stroke="#ffffff" stroke-width="2.4" ${R}/>
<path d="${CUP}" fill="#8a5a34" stroke="#4a2a14" stroke-width="3" ${R}/>
<g clip-path="url(#cup)"><path d="M0,44 C20,54 44,54 64,42 L64,64 L0,64 Z" fill="#6e4426"/>${fibres}
<path d="M12,32 C12.6,40 16,46 20,50" fill="none" stroke="#b07b4e" stroke-width="2.6" ${R}/></g>
<ellipse cx="32" cy="27" rx="25" ry="7" fill="#fff5e2" stroke="#4a2a14" stroke-width="3"/>
<ellipse cx="32" cy="27.4" rx="19.6" ry="4.4" fill="#ffd9a8"/>
<ellipse cx="27" cy="26.4" rx="7" ry="1.4" fill="#fff2d8"/>
<g transform="translate(14.4 23.4) scale(.74)">${STAR_INNER[1]('sbs')}</g>`));

/* ============================== OLD PUFF (volcano) ============================== */
const V = {
  slope: '#8fae8a', slopeHi: '#acc8a2', slopeSh: '#6f8f70', line: '#3f5843',
  rock: '#8e8576', rockSh: '#6f675b', rockLine: '#4a4339',
  glow: '#ff9b3d', glowHi: '#ffe08a', glowLine: '#b4561c',
  grass: '#5f9e4a', grassLine: '#2f5f24', trunk: '#b98a55', trunkLine: '#6b4a24', frond: '#4fa64a', frondLine: '#255d22',
  eye: '#3a4a3a', cheek: '#ff9a9a', mouth: '#9a3c46',
  snow: '#f8fbff', snowSh: '#d6e4f1', snowLine: '#7f97ad',
};
const CONE = 'M72,48 C67,82 48,128 18,172 C13,180 16,190 28,190 L172,190 C184,190 187,180 182,172 C152,128 133,82 128,48 Z';
const tuft = (x, y, s = 1) => `<path d="M${x - 6 * s},${y} C${x - 5 * s},${y - 5 * s} ${x - 4 * s},${y - 7 * s} ${x - 3 * s},${y - 9 * s} C${x - 2 * s},${y - 5 * s} ${x - 1 * s},${y - 3 * s} ${x},${y - 1 * s} C${x + 1 * s},${y - 5 * s} ${x + 2 * s},${y - 8 * s} ${x + 4 * s},${y - 10 * s} C${x + 4 * s},${y - 6 * s} ${x + 4.6 * s},${y - 3 * s} ${x + 6 * s},${y} Z" fill="${V.grass}" stroke="${V.grassLine}" stroke-width="1.6" ${R}/>`;
function palm(x, y, s = 1, lean = 1) {
  const tx = x + 8 * lean * s, ty = y - 30 * s;
  const frond = (ang, len) => {
    const a = rad(ang), e = [tx + Math.cos(a) * len * s, ty + Math.sin(a) * len * s];
    const m = [tx + Math.cos(a) * len * s * .55, ty + Math.sin(a) * len * s * .55 - 5 * s];
    return `<path d="M${P(tx, ty)} Q${P(m[0], m[1] - 3 * s)} ${P(...e)} Q${P(m[0], m[1] + 4 * s)} ${P(tx, ty)} Z" fill="${V.frond}" stroke="${V.frondLine}" stroke-width="1.6" ${R}/>`;
  };
  return `<path d="M${x},${y} C${x + 1 * lean * s},${y - 12 * s} ${x + 4 * lean * s},${y - 22 * s} ${f1(tx)},${f1(ty)}" fill="none" stroke="${V.trunkLine}" stroke-width="${f1(6.4 * s)}" ${R}/>
<path d="M${x},${y} C${x + 1 * lean * s},${y - 12 * s} ${x + 4 * lean * s},${y - 22 * s} ${f1(tx)},${f1(ty)}" fill="none" stroke="${V.trunk}" stroke-width="${f1(3.6 * s)}" ${R}/>
${frond(-170, 18)}${frond(-125, 15)}${frond(-60, 16)}${frond(-12, 18)}${frond(25, 13)}${frond(155, 13)}
<circle cx="${f1(tx - 1.6 * s)}" cy="${f1(ty + 2 * s)}" r="${f1(2.2 * s)}" fill="#7a4e2a" stroke="${V.trunkLine}" stroke-width="1"/><circle cx="${f1(tx + 2 * s)}" cy="${f1(ty + 2.6 * s)}" r="${f1(2.2 * s)}" fill="#7a4e2a" stroke="${V.trunkLine}" stroke-width="1"/>`;
}
function volcano(snowy, id = snowy ? 'vs' : 'v') {
  const snow = snowy ? `<g clip-path="url(#${id}c)">
  <path d="M40,40 L160,40 L160,82 C154,88 150,80 145,86 C140,94 135,84 129,88 C124,96 118,86 112,90 C106,97 100,86 94,91 C88,98 82,86 76,90 C70,96 66,84 60,88 C54,92 48,82 40,86 Z" fill="${V.snow}" stroke="${V.snowLine}" stroke-width="2.4" ${R}/>
  <path d="M112,52 C120,58 126,70 130,80" fill="none" stroke="${V.snowSh}" stroke-width="5" ${R}/>
  <path d="M0,142 C40,136 70,138 100,142 C130,146 160,140 200,136 L200,158 C160,162 130,166 100,162 C70,158 40,158 0,162 Z" fill="${V.snow}" stroke="${V.snowLine}" stroke-width="2.4" ${R}/>
  <path d="M0,156 C40,152 70,154 100,158 C130,162 160,156 200,152 L200,162 C160,164 130,168 100,164 C70,160 40,160 0,164 Z" fill="${V.snowSh}"/>
  <g fill="${V.snowSh}"><circle cx="56" cy="149" r="2"/><circle cx="84" cy="147" r="2"/><circle cx="116" cy="151" r="2"/><circle cx="146" cy="147" r="2"/></g>
</g>
<path d="M138,154 C144,162 146,170 144,178 L154,176 C156,168 152,159 146,152 Z" fill="${V.snow}" stroke="${V.snowLine}" stroke-width="2.2" ${R}/>
<path d="M144,178 L146,182 M148,177.4 L150.6,181.4 M152,176.6 L154.4,180.4" stroke="${V.snowLine}" stroke-width="1.6" ${R}/>` : '';
  const rim = snowy ? V.snow : V.rock, rimLine = snowy ? V.snowLine : V.rockLine;
  return `<defs><clipPath id="${id}c"><path d="${CONE}"/></clipPath>
<radialGradient id="${id}g" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffd27a" stop-opacity=".75"/><stop offset=".55" stop-color="#ffb35a" stop-opacity=".28"/><stop offset="1" stop-color="#ffb35a" stop-opacity="0"/></radialGradient></defs>
<ellipse cx="100" cy="36" rx="46" ry="30" fill="url(#${id}g)"/>
<ellipse cx="100" cy="188" rx="92" ry="7" fill="#2a5a4a" opacity=".18"/>
<path d="${CONE}" fill="${V.slope}" stroke="${V.line}" stroke-width="3.4" ${R}/>
<g clip-path="url(#${id}c)">
  <path d="M112,46 C118,84 136,130 170,176 L200,176 L200,0 L112,0 Z" fill="${V.slopeSh}"/>
  <path d="M74,58 C70,88 56,122 36,150" fill="none" stroke="${V.slopeHi}" stroke-width="6" ${R}/>
  <path d="M60,40 L140,40 L140,64 C132,70 124,62 116,68 C108,74 100,64 92,69 C84,74 76,62 60,68 Z" fill="${V.rock}"/>
  <path d="M112,40 L140,40 L140,64 C132,70 124,62 116,68 C114,69 113,69 112,68 Z" fill="${V.rockSh}"/>
  <path d="M60,68 C76,62 84,74 92,69 C100,64 108,74 116,68 C124,62 132,70 140,64" fill="none" stroke="${V.rockLine}" stroke-width="2" ${R}/>
  <path d="M0,178 C40,170 80,172 100,174 C130,176 170,170 200,174 L200,200 L0,200 Z" fill="${V.grass}"/>
  <path d="M0,178 C40,170 80,172 100,174 C130,176 170,170 200,174" fill="none" stroke="${V.grassLine}" stroke-width="2" ${R}/>
</g>
${snow}
${tuft(60, 136, 1.1)}${tuft(146, 126, .9)}${tuft(88, 168, 1)}${tuft(124, 172, 1.1)}${tuft(40, 170, .9)}
<ellipse cx="100" cy="47" rx="29" ry="9.4" fill="${rim}" stroke="${rimLine}" stroke-width="3" ${R}/>
<ellipse cx="100" cy="47.6" rx="21.6" ry="5.8" fill="${V.glow}" stroke="${V.glowLine}" stroke-width="1.6"/>
<ellipse cx="100" cy="47" rx="12" ry="2.8" fill="${V.glowHi}"/>
<path d="M80,42.4 C86,40.2 92,39.4 98,39.4" fill="none" stroke="#ffffff" stroke-width="2" opacity=".6" ${R}/>
<g fill="none" stroke="${V.eye}" stroke-width="3.6" ${R}><path d="M74,108 C78,115 87,115 91,108"/><path d="M109,108 C113,115 122,115 126,108"/></g>
<g fill="none" stroke="${V.eye}" stroke-width="2" ${R}><path d="M74,108 L70.6,105.4 M91,108 L94,105"/><path d="M109,108 L106,105 M126,108 L129.4,105.4"/></g>
<ellipse cx="68" cy="124" rx="9" ry="5.4" fill="${V.cheek}" opacity=".75"/><ellipse cx="132" cy="124" rx="9" ry="5.4" fill="${V.cheek}" opacity=".75"/>
<path d="M88,126 C92,137 108,137 112,126 C106,128.6 94,128.6 88,126 Z" fill="${V.mouth}" stroke="${V.eye}" stroke-width="2.4" ${R}/>
${palm(26, 186, 1.15, 1)}${palm(176, 188, 1, -1)}`;
}
write('volcano.svg', svg(200, 200, volcano(false)));
write('volcano_snow.svg', svg(200, 200, volcano(true)));

/* ============================== SMOKE PUFF ============================== */
const PUFF = [['c', 20, 38, 12], ['c', 32, 27, 14.5], ['c', 45, 36, 12], ['c', 33, 42, 13], ['c', 50, 45, 7]];
write('smoke.svg', svg(64, 64, `<defs>${clipDef('sm', PUFF)}</defs>
${outline(PUFF, '#d9dee5', 4)}${fills(PUFF, '#ffffff')}
<g clip-path="url(#sm)"><path d="M0,44 C14,52 34,54 64,44 L64,64 L0,64 Z" fill="#eceff3"/></g>
<ellipse cx="27" cy="21" rx="6" ry="3.4" fill="#ffffff" stroke="#f2f4f7" stroke-width="1" transform="rotate(-25 27 21)"/>`));

/* ============================== APP ICON ============================== */
const pinkFlower = { ...FL, petal: '#ff8fb0', shade: '#ff6f9a', line: '#9a1f4c' };
write('icon.svg', svg(256, 256, `<defs>
<radialGradient id="ibg" cx="40%" cy="60%" r="80%"><stop offset="0" stop-color="#7fe3e2"/><stop offset=".55" stop-color="#3fc6c9"/><stop offset="1" stop-color="#1f8f9c"/></radialGradient></defs>
<rect width="256" height="256" fill="url(#ibg)"/>
<g fill="none" stroke="#ffffff" stroke-width="4" opacity=".35" ${R}><path d="M18,232 C30,226 42,226 54,232"/><path d="M196,236 C208,230 220,230 232,236"/><path d="M26,62 C36,57 46,57 56,62"/></g>
<g transform="translate(150 6) scale(.52)">${volcano(false, 'iv')}</g>
<path d="M140,104 C170,96 230,96 256,102 L256,112 C220,118 170,118 140,112 C134,110 134,106 140,104 Z" fill="#f2d79e" stroke="#c9a464" stroke-width="2.4"/>
<path d="M136,114 C170,122 226,122 256,116" fill="none" stroke="#ffffff" stroke-width="3" opacity=".8" ${R}/>
<g fill="none" stroke="#ffffff" stroke-width="4" opacity=".75" ${R}><path d="M70,218 C110,236 190,236 236,210"/><path d="M40,170 C34,184 38,198 48,208"/></g>
<g transform="translate(0 98) scale(1.15) rotate(-12 24 24)">${STAR_INNER[0]('ic0')}</g>
<g transform="translate(8 168) scale(1.05) rotate(14 24 24)">${STAR_INNER[2]('ic2')}</g>
<g transform="translate(42 64) scale(2.1)">${otter('happy', 'ih', pinkFlower)}</g>`));

console.log('wrote SVGs to', OUT);
module.exports = { FLOWER, BODY_CENTRE: [50, 52], CRATER: [100, 47] };
