// Generates Fen's Kite Kingdom character + item SVGs. 100% original hand-written artwork.
// Usage: node gen.js [outDir]
// Technique: each silhouette is drawn twice: first as a fat stroke in the dark "line" tone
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

/* ============================== FEN (little red fox on a cloud scooter) ============================== */
const F = {
  fur: '#f07a2a', furHi: '#ffa45a', furSh: '#d0581a', line: '#7f300d',
  cream: '#fff3e0', creamSh: '#f3d2ae', dark: '#5b2c1a', darkHi: '#7e4630', earIn: '#ffd0b0',
  nose: '#3b1d12', eye: '#2b1610', blush: '#ff7b86', mouth: '#a8323f', tongue: '#ff9aa6',
  cloud: '#ffffff', cloudSh: '#dfe4f7', cloudLine: '#6f78a8',
};
const STRING_ANCHOR = [70, 52];
const BODY_CENTRE = [50, 52];
// --- shared geometry (identical in every frame) ---
const CLOUD = [['e', 50, 82, 36, 10], ['c', 21, 77, 10.5], ['c', 34, 70, 13], ['c', 51, 67, 13.5], ['c', 68, 69, 13], ['c', 82, 77, 10]];
const CLOUD_FRONT = [['c', 38, 77, 9.5], ['c', 55, 78, 10], ['c', 70, 79, 8]];
const BODY = ['e', 49, 55, 16, 13.5];
const HEAD = ['e', 56, 33, 17, 14.5];
const SNOUT = ['e', 72, 39, 9.4, 6.6, -6];
const CHEEK = ['e', 44, 41, 7, 5.6];            // fluffy cheek tuft on the back side of the face
const TAIL = ['p', 'M40,61 C28,68 10,62 8.6,46 C7.6,33 15.4,23.6 25.4,25.2 C32.6,26.4 33.2,35.4 27.4,38 C22.4,40.4 23.6,48.6 33.4,50.4 C37,51 39.4,52.6 41,54.6 Z'];
const TAIL_TIP = ['c', 21, 28.5, 8.6];
// ear: rounded triangle from a base (bx,by) with half-width w to a tip at (tx,ty)
const earPath = (bx, by, w, tx, ty) => `M${P(bx - w, by + 1)} C${P(bx - w * .8, by - 8)} ${P(tx - 3, ty + 4)} ${P(tx, ty)} C${P(tx + 3, ty + 5)} ${P(bx + w * .9, by - 6)} ${P(bx + w, by + 1)} Z`;
const EAR_B = { base: [46.4, 23.6], w: 6.8, tip: [41.6, 7] };   // back ear (left)
const EAR_F = { base: [63.4, 22], w: 7, tip: [68.6, 5.4] };     // front ear (right)
const earShape = (E, rot) => ['p', earPath(E.base[0], E.base[1], E.w, E.tip[0], E.tip[1]), rot ? `rotate(${rot} ${E.base[0]} ${E.base[1] + 4})` : ''];
// per-frame differences: ears, free paw, face, cloud squash (jump only)
const FRAMES = {
  idle: { earB: 0, earF: 0, free: 'rest' },
  happy: { earB: -4, earF: 4, free: 'rest' },
  ouch: { earB: -34, earF: -40, free: 'rest' },
  jump: { earB: -6, earF: 6, free: 'up', squash: true },
};
const EYE = [[51.6, 31.4], [64.2, 30.2]];
const eyeOpen = (cx, cy, s = 1) => `<ellipse cx="${cx}" cy="${cy}" rx="${f1(3.3 * s)}" ry="${f1(4.3 * s)}" fill="${F.eye}"/>
<circle cx="${f1(cx + 1.1 * s)}" cy="${f1(cy - 1.6 * s)}" r="${f1(1.5 * s)}" fill="#fff"/><circle cx="${f1(cx - 1.1 * s)}" cy="${f1(cy + 1.7 * s)}" r="${f1(.7 * s)}" fill="#fff" opacity=".9"/>`;
function spiral(cx, cy, r, turns = 2.2) {
  let d = '';
  for (let i = 0; i <= 40; i++) {
    const t = i / 40, a = t * turns * Math.PI * 2, rr = r * t;
    d += (i ? ' L' : 'M') + f1(cx + rr * Math.cos(a)) + ',' + f1(cy + rr * Math.sin(a));
  }
  return `<path d="${d}" fill="none" stroke="${F.eye}" stroke-width="1.5" ${R}/>`;
}
const blush = (k = 1) => `<ellipse cx="47.6" cy="39" rx="${f1(3.4 * k)}" ry="${f1(2.1 * k)}" fill="${F.blush}" opacity=".7"/><ellipse cx="65" cy="38.4" rx="${f1(2.6 * k)}" ry="${f1(1.8 * k)}" fill="${F.blush}" opacity=".7"/>`;
const nose = `<path d="M77.2,35.2 C78.8,33.6 82.4,34 82.4,36.2 C82.4,38 80.6,39 79.2,38.8 C77.8,38.6 76.4,37 77.2,35.2 Z" fill="${F.nose}"/><ellipse cx="79.4" cy="35.4" rx="1.2" ry=".6" fill="#fff" opacity=".7"/>`;
const FACE = {
  idle: () => `${eyeOpen(...EYE[0])}${eyeOpen(...EYE[1], .9)}${blush()}
<path d="M69,43.4 C71,45.8 74.6,45.8 76.4,43.2" fill="none" stroke="${F.line}" stroke-width="1.4" ${R}/>`,
  happy: () => `<g fill="none" stroke="${F.eye}" stroke-width="2.5" ${R}><path d="M48,32.6 C48.6,27.6 54.8,27.6 55.4,32.6"/><path d="M61,31.4 C61.6,26.8 66.8,26.8 67.4,31.4"/></g>${blush(1.2)}
<path d="M67.6,42.6 C68.4,49.4 77,49.4 78.2,42 Z" fill="${F.mouth}" stroke="${F.line}" stroke-width="1.3" ${R}/><ellipse cx="73" cy="46.4" rx="2.6" ry="1.4" fill="${F.tongue}"/>`,
  ouch: () => `<circle cx="${EYE[0][0]}" cy="${EYE[0][1]}" r="4.4" fill="#fff" stroke="${F.creamSh}" stroke-width="1"/>${spiral(EYE[0][0], EYE[0][1], 4)}
<circle cx="${EYE[1][0]}" cy="${EYE[1][1]}" r="4" fill="#fff" stroke="${F.creamSh}" stroke-width="1"/>${spiral(EYE[1][0], EYE[1][1], 3.6, -2.2)}${blush(.9)}
<path d="M67.4,45 C68.4,43.6 69.4,43.6 70.4,45 C71.4,46.4 72.4,46.4 73.4,45 C74.4,43.6 75.4,43.6 76.4,45" fill="none" stroke="${F.line}" stroke-width="1.4" ${R}/>`,
  jump: () => `${eyeOpen(EYE[0][0], EYE[0][1] - .4, 1.12)}${eyeOpen(EYE[1][0], EYE[1][1] - .4, 1.02)}${blush(1.15)}
<g fill="none" stroke="${F.line}" stroke-width="1.3" ${R}><path d="M47.6,24.6 C49.6,23 52.6,22.8 54.6,23.8"/><path d="M61.6,23.4 C63.2,22.2 65.6,22.2 67,23"/></g>
<ellipse cx="72.4" cy="45.2" rx="3.6" ry="3.8" fill="${F.mouth}" stroke="${F.line}" stroke-width="1.3"/><ellipse cx="72.4" cy="47.2" rx="2.2" ry="1.3" fill="${F.tongue}"/>`,
};
// paw: dark-brown bean with a highlight
const pawBean = (x, y, r = 4.4) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${F.dark}" stroke="${F.line}" stroke-width="2"/><ellipse cx="${f1(x - r * .3)}" cy="${f1(y - r * .35)}" rx="${f1(r * .45)}" ry="${f1(r * .28)}" fill="${F.darkHi}"/>`;
// limb = fur capsule (outline + fill) ending in a dark paw
const limb = (x0, y0, x1, y1, w = 6.4) => `<path d="M${x0},${y0} L${x1},${y1}" stroke="${F.line}" stroke-width="${f1(w + 3.6)}" ${R}/><path d="M${x0},${y0} L${x1},${y1}" stroke="${F.fur}" stroke-width="${w}" ${R}/>`;
function cloudScooter(id, squash) {
  // jump: the cloud is squashed a little taller (anchored at its bottom, y 92)
  const t = squash ? ` transform="translate(50 92) scale(.95 1.08) translate(-50 -92)"` : '';
  return `<g${t}>${outline(CLOUD, F.cloudLine, 6)}${fills(CLOUD, F.cloud)}
<g clip-path="url(#${id}c)"><path d="M0,82 C20,90 70,92 100,80 L100,100 L0,100 Z" fill="${F.cloudSh}"/></g>
<path d="M24,70 C26,66.6 29.6,64.6 33.4,64.4 M45,60.4 C48,58 52.6,57.4 56.4,58.6" fill="none" stroke="#fff" stroke-width="2.4" ${R}/></g>`;
}
function cloudFront(squash) {
  const t = squash ? ` transform="translate(50 92) scale(.95 1.08) translate(-50 -92)"` : '';
  // front puffs: white with a crisp top arc (no line where they meet the main cloud)
  return `<g${t}>${fills(CLOUD_FRONT, F.cloud)}
<g fill="none" stroke="${F.cloudLine}" stroke-width="2.2" ${R}><path d="M29.4,75 C30.4,69.6 34,67.4 38,67.4 C41.6,67.4 44.6,69.4 46,72.4"/><path d="M46,72.4 C47.4,70 50.6,68 55,68 C59.6,68 63,70.6 64.2,73.6"/><path d="M64.2,73.6 C65.6,72 67.6,71 70,71 C73.6,71 76.4,73.4 77.4,76.4"/></g>
<g fill="${F.cloudSh}" opacity=".85"><ellipse cx="40" cy="83" rx="8" ry="2.4"/><ellipse cx="57" cy="84.4" rx="8.6" ry="2.4"/></g></g>`;
}
function fox(frame, id = 'f' + frame[0]) {
  const Fr = FRAMES[frame];
  const EB = earShape(EAR_B, Fr.earB), EF = earShape(EAR_F, Fr.earF);
  const SIL = [TAIL, BODY, HEAD, SNOUT, CHEEK];
  const freePaw = Fr.free === 'up'
    ? `${limb(40, 50, 33, 39)}${pawBean(32.4, 37.6, 4.2)}`
    : `${pawBean(59, 64.6, 4.6)}`;
  const extra = frame === 'ouch' ? `${sparkle(88, 18, 3.4, '#fff6b0', '#c7861a', 1)}${sparkle(30, 12, 2.8, '#fff6b0', '#c7861a', .9)}${sparkle(84, 6, 2.2, '#fff6b0', '#c7861a', .8)}`
    : frame === 'happy' ? `${sparkle(90, 20, 3.8, '#fff6b0', '#c7861a', 1)}${sparkle(32, 10, 2.8, '#fff6b0', '#c7861a', .9)}`
      : frame === 'jump' ? `<g fill="none" stroke="#ffffff" stroke-width="2.4" opacity=".95" ${R}><path d="M86,22 L92,16"/><path d="M88,30 L95,28"/><path d="M14,14 L19,19"/></g>` : '';
  return `<defs>${clipDef(id + 'c', CLOUD)}${clipDef(id + 'b', [BODY])}${clipDef(id + 'h', [HEAD, SNOUT, CHEEK])}${clipDef(id + 't', [TAIL])}
<clipPath id="${id}eb">${shp(EB, '')}</clipPath><clipPath id="${id}ef">${shp(EF, '')}</clipPath></defs>
${cloudScooter(id, Fr.squash)}
${outline([EB], F.line, 5.4)}${fills([EB], F.furSh)}
<g clip-path="url(#${id}eb)"><path d="M30,4 L60,4 L60,14 L30,16 Z" fill="${F.dark}" transform="${EB[2]}"/></g>
${outline(SIL, F.line, 6)}
${fills([TAIL], F.fur)}
<g clip-path="url(#${id}t)">${shp(TAIL_TIP, `fill="${F.cream}"`)}<path d="M8,48 C14,60 26,64 40,60 L40,80 L0,80 Z" fill="${F.furSh}"/>
<path d="M13,44 C12.4,38 14.6,33 18.4,30" fill="none" stroke="${F.furHi}" stroke-width="2.4" ${R}/></g>
${fills([BODY], F.fur)}
<g clip-path="url(#${id}b)">
  <path d="M30,60 C40,68 56,70 68,60 L68,80 L30,80 Z" fill="${F.furSh}"/>
  <ellipse cx="57" cy="53" rx="8" ry="10" fill="${F.cream}"/>
  <path d="M38,47 C41,44.4 45,43.4 48.6,43.6" fill="none" stroke="${F.furHi}" stroke-width="2.6" ${R}/>
</g>
${fills([HEAD, CHEEK], F.fur)}${fills([SNOUT], F.fur)}
<g clip-path="url(#${id}h)">
  <path d="M38,38 C46,42 56,40 62,36 C68,33 76,32 86,34 L86,52 L38,52 Z" fill="${F.cream}"/>
  <path d="M38,44 C48,48 62,47 72,46 C78,45.6 82,44 86,42 L86,54 L38,54 Z" fill="${F.creamSh}"/>
  <path d="M45,22.6 C49,20 54.6,19 59.6,19.8" fill="none" stroke="${F.furHi}" stroke-width="2.6" ${R}/>
</g>
${outline([EF], F.line, 5.4)}${fills([EF], F.fur)}
<g clip-path="url(#${id}ef)"><path d="M58,2 L80,2 L80,13 L58,14 Z" fill="${F.dark}" transform="${EF[2]}"/>
<path d="${earPath(EAR_F.base[0], EAR_F.base[1] + 1, EAR_F.w * .5, EAR_F.tip[0] - .6, EAR_F.tip[1] + 8)}" fill="${F.earIn}" transform="${EF[2]}"/></g>
${nose}
${FACE[frame]()}
${freePaw}
${cloudFront(Fr.squash)}
${limb(57.4, 53.4, STRING_ANCHOR[0], STRING_ANCHOR[1], 7.2)}${pawBean(...STRING_ANCHOR, 4.6)}
${extra}`;
}
for (const f of Object.keys(FRAMES)) write(`fox_${f}.svg`, svg(100, 100, fox(f)));

/* ============================== KITE GEMS ============================== */
const GC = [
  { fill: '#ff5a7a', sh: '#e23a5e', hi: '#ffd0da', line: '#8e1533' }, // ruby — round cut, dot facets
  { fill: '#ffc531', sh: '#eea212', hi: '#fff2c0', line: '#875300' }, // topaz — square cut, stripes
  { fill: '#a77bff', sh: '#875ae8', hi: '#ebe0ff', line: '#41208f' }, // amethyst — rhombus, ring facet
  { fill: '#3fd17a', sh: '#22ad5c', hi: '#d4f8e2', line: '#126236' }, // emerald — hexagon, tip caps
];
const GX = 24, GY = 25;
const poly = (pts) => 'M' + pts.map(p => P(...p)).join(' L') + ' Z';
const ngon = (n, r, rot, cx = GX, cy = GY) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(rad(rot + i * 360 / n)), cy + r * Math.sin(rad(rot + i * 360 / n))]);
// rounded polygon path (corner radius rc)
function roundPoly(pts, rc) {
  let d = '';
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n];
    const la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const p0 = [b[0] + (a[0] - b[0]) * rc / la, b[1] + (a[1] - b[1]) * rc / la], p1 = [b[0] + (c[0] - b[0]) * rc / lc, b[1] + (c[1] - b[1]) * rc / lc];
    d += (i ? ' L' : 'M') + P(...p0) + ` Q${P(...b)} ${P(...p1)}`;
  }
  return d + ' Z';
}
const GEM_SHAPE = [
  () => `M${GX},${GY - 16.5} A16.5,16.5 0 1 1 ${GX - .01},${GY - 16.5} Z`,                       // round
  () => roundPoly([[GX - 15, GY - 15], [GX + 15, GY - 15], [GX + 15, GY + 15], [GX - 15, GY + 15]], 3.6), // square
  () => roundPoly([[GX, GY - 19.5], [GX + 19, GY], [GX, GY + 19.5], [GX - 19, GY]], 3.2),                 // rhombus
  () => roundPoly(ngon(6, 17.6, 0), 3),                                                                   // hexagon (flat top)
];
const W = '#ffffff';
function gemPattern(k, C) {
  let s = '';
  if (k === 0) { // facet star lines + white dots round the rim
    s += `<circle cx="${GX}" cy="${GY}" r="9.6" fill="${C.hi}" opacity=".35"/>`;
    s += ngon(8, 16.5, -90).map(p => `<path d="M${P(...p)} L${P(GX + (p[0] - GX) * .58, GY + (p[1] - GY) * .58)}" stroke="${C.line}" stroke-width="1" opacity=".35"/>`).join('');
    ngon(6, 12.4, -60).forEach(p => { s += `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="3.2" fill="${C.line}" opacity=".5"/><circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="2.3" fill="${W}"/>`; });
  } else if (k === 1) { // bold diagonal stripes
    [-13, 13].forEach(o => {
      const d = `M${GX + o - 12},${GY - 12 - 0} L${GX + o + 12},${GY + 12}`;
      s += `<path d="${d}" stroke="${C.line}" stroke-width="7.4" opacity=".55" ${R}/><path d="${d}" stroke="${W}" stroke-width="5" ${R}/>`;
    });
  } else if (k === 2) { // white ring facet round the face
    s += `<path d="${poly([[GX, GY - 19.5], [GX, GY + 19.5]])}" stroke="${C.sh}" stroke-width="1.2"/>`;
    s += `<circle cx="${GX}" cy="${GY + .4}" r="10.4" fill="none" stroke="${C.line}" stroke-width="5.4" opacity=".5"/><circle cx="${GX}" cy="${GY + .4}" r="10.4" fill="none" stroke="${W}" stroke-width="3.4"/>`;
  } else { // white caps on every hexagon tip
    ngon(6, 17.6, 0).forEach(p => { s += `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="6.2" fill="${C.line}" opacity=".8"/><circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="4.9" fill="${W}"/>`; });
  }
  return s;
}
function gemFace(C) {
  const ey = GY - 1;
  const eye = x => `<ellipse cx="${x}" cy="${ey}" rx="1.7" ry="2.2" fill="${C.line}"/><circle cx="${f1(x + .5)}" cy="${f1(ey - .8)}" r=".7" fill="#fff"/>`;
  return `<ellipse cx="${GX}" cy="${GY + 1}" rx="7.4" ry="5.6" fill="${C.fill}" opacity=".9"/>${eye(GX - 3.1)}${eye(GX + 3.1)}
<path d="M${GX - 2.3},${GY + 2.4} C${GX - 1},${GY + 4.6} ${GX + 1},${GY + 4.6} ${GX + 2.3},${GY + 2.4}" fill="none" stroke="${C.line}" stroke-width="1.4" ${R}/>
<ellipse cx="${GX - 6}" cy="${GY + 2.4}" rx="1.6" ry="1" fill="#ff3f6e" opacity=".45"/><ellipse cx="${GX + 6}" cy="${GY + 2.4}" rx="1.6" ry="1" fill="#ff3f6e" opacity=".45"/>`;
}
// small ribbon bow; the knot (24,6) is where the kite string clips on
function bow(C) {
  const L = 'M24,6.4 C20,2 14.6,2.4 15,6.4 C15.4,10 20,9.6 24,6.4 Z', Rr = 'M24,6.4 C28,2 33.4,2.4 33,6.4 C32.6,10 28,9.6 24,6.4 Z';
  return `<path d="M22.4,7 L20.6,12.4 M25.6,7 L27.4,12.4" stroke="${C.line}" stroke-width="4" ${R}/><path d="M22.4,7 L20.6,12.4 M25.6,7 L27.4,12.4" stroke="${W}" stroke-width="2" ${R}/>
<path d="${L}" fill="${W}" stroke="${C.line}" stroke-width="1.6" ${R}/><path d="${Rr}" fill="${W}" stroke="${C.line}" stroke-width="1.6" ${R}/>
<circle cx="24" cy="6.4" r="2.4" fill="${C.fill}" stroke="${C.line}" stroke-width="1.4"/>`;
}
function gem(k, id) {
  const C = GC[k], d = GEM_SHAPE[k]();
  return `<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs>
<path d="${d}" fill="${C.line}" stroke="${C.line}" stroke-width="5.6" ${R}/>
<path d="${d}" fill="${C.fill}"/>
<g clip-path="url(#${id})">
  <path d="M0,${GY + 4} C14,${GY + 12} 34,${GY + 12} 48,${GY + 2} L48,48 L0,48 Z" fill="${C.sh}" opacity=".9"/>
  ${gemPattern(k, C)}
</g>
${gemFace(C)}
<path d="M${GX - 10},${GY - 7} C${GX - 9},${GY - 10} ${GX - 7},${GY - 12} ${GX - 4},${GY - 13}" fill="none" stroke="#fff" stroke-width="2.4" opacity=".95" ${R}/>
${bow(C)}`;
}
const GEM_INNER = GC.map((C, k) => id => gem(k, id));
GC.forEach((C, k) => write(`gem_${k}.svg`, svg(48, 48, GEM_INNER[k]('g' + k))));

/* ============================== HUD ============================== */
const HEART = 'M24,41 C14,34 5.4,27 5.4,17.6 C5.4,11 10.4,6.6 16,6.6 C19.6,6.6 22.4,8.6 24,11.4 C25.6,8.6 28.4,6.6 32,6.6 C37.6,6.6 42.6,11 42.6,17.6 C42.6,27 34,34 24,41 Z';
write('heart_full.svg', svg(48, 48, `<defs><clipPath id="hf"><path d="${HEART}"/></clipPath></defs>
<path d="${HEART}" fill="#ff5a78" stroke="#9b1f3e" stroke-width="3.4" ${R}/>
<g clip-path="url(#hf)"><path d="M0,28 C14,36 34,34 48,22 L48,48 L0,48 Z" fill="#e2385c"/></g>
<path d="${HEART}" fill="none" stroke="#9b1f3e" stroke-width="3.4" ${R}/>
<ellipse cx="14.6" cy="15.4" rx="4.6" ry="3" fill="#fff" opacity=".9" transform="rotate(-35 14.6 15.4)"/><circle cx="20.4" cy="12.4" r="1.5" fill="#fff" opacity=".85"/>`));
write('heart_empty.svg', svg(48, 48, `<path d="${HEART}" fill="#f4e4ea" fill-opacity=".85" stroke="#a88e98" stroke-width="3.4" ${R}/>
<path d="M24,35 C17,30 11,25 11,18.4 C11,14.4 13.6,12.2 16.4,12.2" fill="none" stroke="#d4bdc6" stroke-width="2.2" stroke-dasharray="2.6 3" ${R}/>`));

// hop button: a tiny cloud leaps along an up-curving arrow over a dotted line
const MINI = [['c', 13, 31, 6], ['c', 20, 27, 7.4], ['c', 27, 31, 5.6], ['e', 20, 33, 11, 4]];
const HOP_ARC = 'M10,22 C12,12 22,6.6 33,8.4';
write('flip.svg', svg(48, 48, `<path d="M4,43 L44,43" stroke="#3d4a86" stroke-width="5.6" stroke-dasharray=".1 7.4" ${R}/>
<path d="M4,43 L44,43" stroke="#ffffff" stroke-width="3" stroke-dasharray=".1 7.4" ${R}/>
<ellipse cx="20" cy="40" rx="9" ry="2" fill="#3d4a86" opacity=".25"/>
<path d="${HOP_ARC}" fill="none" stroke="#7f300d" stroke-width="7.4" ${R}/>
<path d="M30.4,2.4 L38.6,8.8 L30.6,14.4 Z" fill="#7f300d" stroke="#7f300d" stroke-width="3.4" ${R}/>
<path d="${HOP_ARC}" fill="none" stroke="#ffa24a" stroke-width="3.8" ${R}/>
<path d="M31,4.8 L36.2,8.8 L31.2,12.2 Z" fill="#ffa24a" stroke="#ffa24a" stroke-width="1.2" ${R}/>
${outline(MINI, '#6f78a8', 3.6)}${fills(MINI, '#ffffff')}
<path d="M14.6,26 C16,23.6 18.4,22.2 21,22.2" fill="none" stroke="#dfe4f7" stroke-width="1.8" ${R}/>
<g fill="#6f78a8"><circle cx="17.6" cy="30" r="1.1"/><circle cx="23.2" cy="30" r="1.1"/></g>
<path d="M18.6,32.4 C19.6,33.6 21.2,33.6 22.2,32.4" fill="none" stroke="#6f78a8" stroke-width="1" ${R}/>`));

// song bar icon: a diamond kite with a short bow tail
const KITE = 'M30,4 L52,26 L30,52 L10,26 Z';
write('songbar.svg', svg(64, 64, `<defs><clipPath id="kt"><path d="${KITE}"/></clipPath></defs>
<path d="M30,52 C32,56 38,56 40,59 C42,62 46,62 49,60" fill="none" stroke="#4c2a6e" stroke-width="3.4" ${R}/>
<path d="M30,52 C32,56 38,56 40,59 C42,62 46,62 49,60" fill="none" stroke="#ffffff" stroke-width="1.6" ${R}/>
<g transform="translate(38 57)"><path d="M0,0 L-5,-4 L-5,3 Z M0,0 L5,-3 L4,4 Z" fill="#ffc531" stroke="#875300" stroke-width="1.4" ${R}/><circle r="1.6" fill="#ff5a7a" stroke="#8e1533" stroke-width="1"/></g>
<g transform="translate(49 60)"><path d="M0,0 L-4.4,-3.6 L-4.4,2.8 Z M0,0 L4.4,-2.8 L3.6,3.6 Z" fill="#3fd17a" stroke="#126236" stroke-width="1.4" ${R}/></g>
<path d="${KITE}" fill="#ff5a7a" stroke="#6e1530" stroke-width="3.6" ${R}/>
<g clip-path="url(#kt)">
  <path d="M30,4 L52,26 L30,26 Z" fill="#ffc531"/><path d="M30,26 L52,26 L30,52 Z" fill="#3fd17a"/><path d="M10,26 L30,26 L30,52 Z" fill="#a77bff"/>
  <path d="M30,4 L30,52 M10,26 L52,26" stroke="#6e1530" stroke-width="2" opacity=".8"/>
</g>
<path d="${KITE}" fill="none" stroke="#6e1530" stroke-width="3.6" ${R}/>
<path d="M27,10 L17,21" stroke="#ffffff" stroke-width="2.6" opacity=".85" ${R}/>`));

/* ============================== BREEZY (wind cloud) ============================== */
const B = { fill: '#fbfaff', sh: '#dcd6f5', line: '#8a80b8', eye: '#4a4178', cheek: '#ffa3c0', mouth: '#b34a6e' };
const BREEZY = [['c', 100, 116, 60], ['c', 52, 136, 36], ['c', 150, 134, 38], ['c', 66, 82, 32], ['c', 112, 66, 36], ['c', 150, 92, 28], ['e', 100, 168, 78, 22]];
function breezy(blow, id) {
  const face = blow
    ? `<g fill="${B.eye}"><ellipse cx="108" cy="98" rx="5.4" ry="7.2"/><ellipse cx="136" cy="96" rx="4.8" ry="6.6"/></g>
<g fill="#fff"><circle cx="110" cy="95.2" r="2.2"/><circle cx="137.8" cy="93.4" r="2"/></g>
<g fill="none" stroke="${B.eye}" stroke-width="2.6" ${R}><path d="M100,84 C104,80.6 110,80 115,81.6"/><path d="M130,80.6 C134,78.6 139,79 142,81.4"/></g>
<circle cx="104" cy="124" r="15" fill="${B.cheek}" opacity=".45"/><circle cx="138" cy="122" r="11" fill="${B.cheek}" opacity=".45"/>
<path d="M92,114 C96,110 104,108.6 110,110" fill="none" stroke="#ffffff" stroke-width="3" ${R}/>
<ellipse cx="150" cy="118" rx="6.6" ry="7.4" fill="${B.mouth}" stroke="${B.eye}" stroke-width="3"/><ellipse cx="150.6" cy="119" rx="3" ry="3.6" fill="#6e2440"/>`
    : `<g fill="none" stroke="${B.eye}" stroke-width="4" ${R}><path d="M100,101 C103,94 113,94 116,101"/><path d="M128,99 C131,92.6 140,92.6 143,99"/></g>
<ellipse cx="100" cy="116" rx="9" ry="5.4" fill="${B.cheek}" opacity=".7"/><ellipse cx="146" cy="113" rx="7" ry="4.6" fill="${B.cheek}" opacity=".7"/>
<path d="M114,114 C118,124 132,124 136,112" fill="none" stroke="${B.eye}" stroke-width="3.6" ${R}/>`;
  return `<defs>${clipDef(id, BREEZY)}</defs>
${outline(BREEZY, B.line, 7)}${fills(BREEZY, B.fill)}
<g clip-path="url(#${id})">
  <path d="M0,150 C40,176 150,180 200,146 L200,200 L0,200 Z" fill="${B.sh}"/>
  <circle cx="206" cy="132" r="38" fill="${B.sh}" opacity=".5"/>
  <g fill="none" stroke="${B.line}" stroke-width="2.4" opacity=".55" ${R}><path d="M24,148 C30,160 44,168 58,170"/><path d="M162,160 C170,154 176,146 180,136"/><path d="M42,96 C38,88 40,78 46,72"/></g>
</g>
<g fill="none" stroke="#ffffff" stroke-width="5" ${R}><path d="M44,78 C48,64 60,56 72,56"/><path d="M96,46 C102,38 114,34 124,36"/></g>
${face}`;
}
write('breezy.svg', svg(200, 200, breezy(false, 'bz')));
write('breezy_blow.svg', svg(200, 200, breezy(true, 'bb')));

/* ============================== PUFF ============================== */
const PUFF = [['c', 20, 37, 12], ['c', 32, 27, 14.5], ['c', 45, 35, 12], ['c', 32, 41, 13]];
write('puff.svg', svg(64, 64, `<defs>${clipDef('pf', PUFF)}</defs>
${outline(PUFF, '#d9dde6', 4)}${fills(PUFF, '#ffffff')}
<g clip-path="url(#pf)"><path d="M0,42 C14,50 34,52 64,42 L64,64 L0,64 Z" fill="#eef0f5"/></g>
<ellipse cx="27" cy="21" rx="6" ry="3.4" fill="#ffffff" transform="rotate(-25 27 21)"/>`));

/* ============================== WINDSOCK ============================== */
// sock: a tapered tube from the hoop at x≈68 (y 22..40) to x≈120 (y 27..35); 5 candy stripes
function windsock() {
  const top = x => 22 + (x - 68) / 52 * 5, bot = x => 40 - (x - 68) / 52 * 5;
  const SOCK = `M68,22 C86,23.4 104,25.2 120,27 C122,29.6 122,32.4 120,35 C104,36.8 86,38.6 68,40 Z`;
  let stripes = '';
  const xs = [68, 78.4, 88.8, 99.2, 109.6, 122];
  for (let i = 0; i < 5; i++) {
    const a = xs[i], b = xs[i + 1];
    stripes += `<path d="M${a},${f1(top(a) - 2)} L${b},${f1(top(b) - 2)} L${b},${f1(bot(b) + 2)} L${a},${f1(bot(a) + 2)} Z" fill="${i % 2 ? '#ffffff' : '#ff5a6e'}"/>`;
  }
  return `<ellipse cx="64" cy="113" rx="13" ry="4" fill="#3d4a86" opacity=".2"/>
<path d="M64,112 L64,20" stroke="#4a3a6a" stroke-width="6" ${R}/><path d="M64,112 L64,20" stroke="#e8dcc6" stroke-width="3" ${R}/>
<path d="M54,112 C54,106 74,106 74,112 Z" fill="#a77bff" stroke="#41208f" stroke-width="2.4" ${R}/>
<defs><clipPath id="ws"><path d="${SOCK}"/></clipPath></defs>
<path d="${SOCK}" fill="#8e1533" stroke="#8e1533" stroke-width="4.4" ${R}/>
<g clip-path="url(#ws)">${stripes}<path d="M60,35 C86,35 104,33 124,32 L124,44 L60,44 Z" fill="#000" opacity=".12"/></g>
<path d="M72,25.6 C86,26.4 100,27.6 112,28.8" fill="none" stroke="#ffffff" stroke-width="1.8" opacity=".8" ${R}/>
<ellipse cx="68" cy="31" rx="3.4" ry="9.6" fill="#ffc531" stroke="#875300" stroke-width="2.2"/>
<path d="M64,29 L68,29 M64,33 L68,33" stroke="#875300" stroke-width="1.6" ${R}/>
${sparkle(64, 13, 7.4, '#ffe066', '#a86a00', 2)}`;
}
write('windsock.svg', svg(128, 128, windsock()));

/* ============================== APP ICON ============================== */
// Fen on her cloud, three gems fluttering behind on a string, Breezy blowing from the top-left corner
const ICON_FEN = { x: 58, y: 52, s: 1.98 };
const anc = [ICON_FEN.x + STRING_ANCHOR[0] * ICON_FEN.s, ICON_FEN.y + STRING_ANCHOR[1] * ICON_FEN.s];
const IG = [[46, 100, 1.12, 0], [32, 152, 1.12, 1], [60, 200, 1.12, 2]];    // gem bow points (x,y), scale, kind
const gemAt = (x, y, s, k, rot) => `<g transform="translate(${f1(x - 24 * s)} ${f1(y - 6 * s)}) rotate(${rot} ${f1(24 * s)} ${f1(6 * s)}) scale(${s})">${GEM_INNER[k]('ig' + k)}</g>`;
const istr = `M${P(...anc)} C150,140 90,96 ${IG[0][0]},${IG[0][1]} S20,130 ${IG[1][0]},${IG[1][1]} S40,196 ${IG[2][0]},${IG[2][1]}`;
write('icon.svg', svg(256, 256, `<defs>
<radialGradient id="ibg" cx="60%" cy="45%" r="80%"><stop offset="0" stop-color="#c3c9f6"/><stop offset=".6" stop-color="#9fa8e8"/><stop offset="1" stop-color="#7d86d6"/></radialGradient></defs>
<rect width="256" height="256" fill="url(#ibg)"/>
<g fill="#ffffff" opacity=".55"><circle cx="210" cy="40" r="2.4"/><circle cx="236" cy="78" r="1.8"/><circle cx="176" cy="22" r="1.6"/><circle cx="226" cy="214" r="2"/></g>
<g fill="#eef0ff" opacity=".7"><ellipse cx="200" cy="244" rx="70" ry="22"/><ellipse cx="30" cy="250" rx="60" ry="16"/></g>
<g fill="none" stroke="#ffffff" stroke-width="5" opacity=".8" ${R}><path d="M70,40 C88,34 104,36 116,42"/><path d="M76,58 C88,54 98,56 106,60"/></g>
<g transform="translate(-14 -16) scale(.46)">${breezy(true, 'ib')}</g>
<path d="${istr}" fill="none" stroke="#3d4a86" stroke-width="4" opacity=".35" ${R}/>
<path d="${istr}" fill="none" stroke="#ffffff" stroke-width="2.2" ${R}/>
${gemAt(...IG[2], -10)}${gemAt(...IG[1], 8)}${gemAt(...IG[0], -6)}
<g transform="translate(${ICON_FEN.x} ${ICON_FEN.y}) scale(${ICON_FEN.s})">${fox('happy', 'ifx')}</g>`));

console.log('wrote SVGs to', OUT);
module.exports = { STRING_ANCHOR, BODY_CENTRE, BREEZY_MOUTH: [150, 118], WINDSOCK_FOOT: [64, 112], WINDSOCK_HOOP: [64, 30], GEM_CLIP: [24, 6.4] };
