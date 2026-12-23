// Generates the Pebble's Dino Catch character + item SVGs (DESIGN.md §3, §4.1). 100% original hand-written artwork.
// Usage: node gen.js [outDir]
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2] || path.join(__dirname, '../../game/assets/default');
fs.mkdirSync(OUT, { recursive: true });
// remove leftovers from the pirate scaffold, if any (zones/ and particles/ belong to the environment artist)
for (const f of fs.readdirSync(OUT)) {
  if (/^(rivet_|ship|coin_|coconut)|^(chest|spring|pennant|xmark)\.svg$/.test(f)) fs.unlinkSync(path.join(OUT, f));
}

const svg = (w, h, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n${body}\n</svg>\n`;
const R = 'stroke-linejoin="round" stroke-linecap="round"';
const write = (name, s) => fs.writeFileSync(path.join(OUT, name), s);
const f1 = n => Math.round(n * 10) / 10;
const rad = d => d * Math.PI / 180;

// 4-point sparkle (curved star)
const sparkle = (x, y, s, c = '#fffbe0', line = '#c7861a', sw = 1.2) =>
  `<path d="M${x},${y - s} C${f1(x + s * .18)},${f1(y - s * .2)} ${f1(x + s * .2)},${f1(y - s * .18)} ${x + s},${y} C${f1(x + s * .2)},${f1(y + s * .18)} ${f1(x + s * .18)},${f1(y + s * .2)} ${x},${y + s} ` +
  `C${f1(x - s * .18)},${f1(y + s * .2)} ${f1(x - s * .2)},${f1(y + s * .18)} ${x - s},${y} C${f1(x - s * .2)},${f1(y - s * .18)} ${f1(x - s * .18)},${f1(y - s * .2)} ${x},${y - s} Z" fill="${c}"${line ? ` stroke="${line}" stroke-width="${sw}"` : ''} ${R}/>`;

// 5-point star with rounded tips
function puffyStar(cx, cy, ro, ri, cutO, cutI, rot = -90) {
  const v = [];
  for (let i = 0; i < 10; i++) {
    const a = rad(rot + i * 36), r = i % 2 ? ri : ro;
    v.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  let d = '';
  for (let i = 0; i < 10; i++) {
    const p = v[i], pr = v[(i + 9) % 10], nx = v[(i + 1) % 10];
    const c = i % 2 ? cutI : cutO;
    const u = (q) => { const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy); return [p[0] + dx / L * c, p[1] + dy / L * c]; };
    const a = u(pr), b = u(nx);
    d += `${i ? ' L' : 'M'}${f1(a[0])},${f1(a[1])} Q${f1(p[0])},${f1(p[1])} ${f1(b[0])},${f1(b[1])}`;
  }
  return d + ' Z';
}

// Silhouette: several shapes merged into one outlined blob (outline pass, then fill pass).
// items: {d} filled path | {c:[cx,cy,r]} | {e:[cx,cy,rx,ry,rot]} | {s:d, sw} stroked path (a limb)
function sil(items, fill, line, w, extra = '') {
  const shape = (it, pass) => {
    const ol = pass === 'o';
    if (it.s) return `<path d="${it.s}" fill="none" stroke="${ol ? line : fill}" stroke-width="${ol ? it.sw + 2 * w : it.sw}" ${R}/>`;
    const st = ol ? ` stroke="${line}" stroke-width="${2 * w}" ${R}` : '';
    const f = ol ? line : fill;
    if (it.c) return `<circle cx="${it.c[0]}" cy="${it.c[1]}" r="${it.c[2]}" fill="${f}"${st}/>`;
    if (it.e) { const [cx, cy, rx, ry, rot] = it.e; return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"${rot ? ` transform="rotate(${rot} ${cx} ${cy})"` : ''} fill="${f}"${st}/>`; }
    return `<path d="${it.d}" fill="${f}"${st}/>`;
  };
  return `<g>${items.map(i => shape(i, 'o')).join('')}${items.map(i => shape(i, 'f')).join('')}${extra}</g>`;
}

// Egg outline: centre (cx,cy), width w, height h (a touch pointier on top)
function eggPath(cx, cy, w, h) {
  const rx = w / 2, t = cy - h / 2, b = cy + h / 2;
  return `M${f1(cx)},${f1(t)} C${f1(cx + rx * .62)},${f1(t)} ${f1(cx + rx)},${f1(t + h * .3)} ${f1(cx + rx)},${f1(t + h * .575)} ` +
    `C${f1(cx + rx)},${f1(t + h * .83)} ${f1(cx + rx * .56)},${f1(b)} ${f1(cx)},${f1(b)} ` +
    `C${f1(cx - rx * .56)},${f1(b)} ${f1(cx - rx)},${f1(t + h * .83)} ${f1(cx - rx)},${f1(t + h * .575)} ` +
    `C${f1(cx - rx)},${f1(t + h * .3)} ${f1(cx - rx * .62)},${f1(t)} ${f1(cx)},${f1(t)} Z`;
}

/* ============================== PALETTE ============================== */
const EGG = {
  blue: { fill: '#7cc8f5', shade: '#4f9fd8', light: '#e2f4ff', line: '#1f4f7c', pat: '#2c74b8' },
  coral: { fill: '#ff8b77', shade: '#e8604f', light: '#ffe1d8', line: '#82291f', pat: '#fff1d4' },
  mint: { fill: '#6fdcb2', shade: '#3fb98a', light: '#e2fff2', line: '#16664a', pat: '#ffffff' },
};

/* ============================== PEBBLE ============================== */
// 120x100 drawn 96x80 (scale .8): a 3 px outline ≈ 3.75 units. Body centre (60,58), faces right.
const P = {
  g: '#5fcb45', gS: '#3e9e33', gL: '#b4f07e', far: '#44a83a', line: '#17421a',
  belly: '#fff3a8', bellyS: '#ecd06e',
  scarf: '#ff8a1f', scarfS: '#dd6210', scarfL: '#ffc77a', scarfLine: '#7c3105',
  eye: '#ffffff', pupil: '#2a2340', cheek: '#ff8fa0', mouth: '#78232f', tongue: '#ff8c9a', star: '#ffd23f', starLine: '#a26a00',
};
const PW = 2.0;   // silhouette outline half-width (outline ≈ 4 units ≈ 3.2 px drawn)
// back flat at y=43 for x 36..66 (the basket bottom rests there); head rises to the right; belly bottom 81
const PBODY = 'M36,43 L66,43 C71,43 75,40 79,36 C86,30 100,28 108,33 C114,37 117,45 116,52 C115,60 110,66 102,70 C94,76 86,80 76,81 L46,81 C34,81 25,74 25,63 C25,52 29,43 36,43 Z';
const EYE_F = [86, 27, 9], EYE_N = [104, 28, 10.5];   // eye bumps (far, near)

function frogToes(x, y, dir, r = 2.2) {   // two round toe pads at the end of a foot, bottom at y
  return [{ c: [f1(x), f1(y - 5.2), r] }, { c: [f1(x + dir * 1.8), f1(y - r), r] }];
}
function pebbleLegs(kind, which) {
  const hop = kind === 'hop';
  if (which === 'far') {
    const back = hop
      ? [{ s: 'M46,80 L30,93', sw: 7 }, { e: [22, 95.6, 8, 2.4, 6] }, ...frogToes(14, 98, -1, 2)]
      : [{ e: [64, 91.6, 8, 2.4] }, ...frogToes(72, 94, 1, 2)];
    const front = hop
      ? [{ s: 'M84,74 L88,93', sw: 5.4 }, { e: [91, 95.6, 5, 2.3] }, ...frogToes(96, 98, 1, 1.9)]
      : [{ s: 'M84,74 L85,89.5', sw: 5.4 }, { e: [88, 91.6, 5, 2.3] }, ...frogToes(93, 94, 1, 1.9)];
    return sil(back, P.far, P.line, PW) + sil(front, P.far, P.line, PW);
  }
  if (which === 'back') {
    const lower = hop
      ? [{ s: 'M36,78 L19,92', sw: 9 }, { e: [14, 95.4, 10, 2.6, 6] }, ...frogToes(5, 98, -1)]
      : [{ e: [34, 84, 6, 7] }, { e: [47, 91.2, 16, 2.8] }, ...frogToes(64, 94, 1)];
    const th = hop ? [40, 69, 16, 12, 28] : [43, 69, 17, 12.5, -14];
    return sil(lower, P.g, P.line, PW)
      + `<defs><clipPath id="pth"><ellipse cx="${th[0]}" cy="${th[1]}" rx="${th[2]}" ry="${th[3]}" transform="rotate(${th[4]} ${th[0]} ${th[1]})"/></clipPath></defs>`
      + sil([{ e: th }], P.g, P.line, PW,
        `<g clip-path="url(#pth)"><ellipse cx="${th[0] + 3}" cy="${th[1] + 9}" rx="${th[2] + 2}" ry="${th[3] - 3}" fill="${P.gS}"/></g>
<path d="M${th[0] - 9},${th[1] - 5} C${th[0] - 5},${th[1] - 9} ${th[0] + 1},${th[1] - 10} ${th[0] + 6},${th[1] - 9}" fill="none" stroke="${P.gL}" stroke-width="2.2" ${R}/>`);
  }
  // near front leg
  const arm = hop
    ? [{ s: 'M92,72 C95,80 98,88 100,93', sw: 6.4 }, { e: [103, 95.6, 6, 2.4] }, ...frogToes(108.6, 98, 1)]
    : [{ s: 'M92,70 C93,78 94,85 95,89.5', sw: 6.4 }, { e: [99, 91.4, 6.5, 2.6] }, ...frogToes(105, 94, 1)];
  return sil(arm, P.g, P.line, PW);
}
function pebbleEyes(kind) {
  const [fx, fy] = EYE_F, [nx, ny] = EYE_N;
  const open = (cx, cy, r, pr, dx, dy) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${P.eye}"/>
<circle cx="${f1(cx + dx)}" cy="${f1(cy + dy)}" r="${pr}" fill="${P.pupil}"/>
<circle cx="${f1(cx + dx - pr * .35)}" cy="${f1(cy + dy - pr * .4)}" r="${f1(pr * .36)}" fill="#fff"/><circle cx="${f1(cx + dx + pr * .4)}" cy="${f1(cy + dy + pr * .35)}" r="${f1(pr * .16)}" fill="#fff"/>`;
  if (kind === 'idle') return open(fx, fy, 6.2, 3.9, 1.8, .6) + open(nx, ny, 7.6, 4.8, 2.2, .6);
  if (kind === 'hop') return open(fx, fy, 6.2, 3.9, 2, -.8) + open(nx, ny, 7.6, 4.8, 2.4, -1)
    + `<path d="M${fx - 5},${fy - 7} L${fx + 4},${fy - 5.6}" stroke="${P.line}" stroke-width="2.2" ${R}/><path d="M${nx - 6},${ny - 8} L${nx + 5},${ny - 6.4}" stroke="${P.line}" stroke-width="2.4" ${R}/>`;
  if (kind === 'happy') return [[fx, fy, 4.6], [nx, ny, 5.6]].map(([x, y, r]) =>
    `<path d="M${f1(x - r)},${f1(y + 2)} Q${x},${f1(y - r - 1)} ${f1(x + r)},${f1(y + 2)}" fill="none" stroke="${P.pupil}" stroke-width="2.8" ${R}/>`).join('');
  const swirl = (cx, cy, r) => {
    let d = '';
    for (let i = 0; i <= 40; i++) { const t = i / 40, a = t * 2.3 * 2 * Math.PI, rr = .5 + (r - 1.6 - .5) * t; d += (i ? ' L' : 'M') + f1(cx + rr * Math.cos(a)) + ',' + f1(cy + rr * Math.sin(a)); }
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${P.eye}"/><path d="${d}" fill="none" stroke="${P.pupil}" stroke-width="1.7" ${R}/>`;
  };
  return swirl(fx, fy, 6.2) + swirl(nx, ny, 7.6);
}
function pebbleMouth(kind) {
  if (kind === 'happy') return `<path d="M92,50.6 C100,53.6 108,53.2 115,49.6 C113.4,57.6 107.4,61.4 101.4,61 C96.4,60.6 93,56 92,50.6 Z" fill="${P.mouth}" stroke="${P.mouth}" stroke-width="1.4" ${R}/>
<path d="M96,57.4 C99,55.2 104,55.2 107.4,57.8 C105.4,60.4 99.4,60.8 96,57.4 Z" fill="${P.tongue}"/>`;
  if (kind === 'dizzy') return `<path d="M93,53 C95,50.8 97,50.8 99,53 C101,55.2 103,55.2 105,53 C107,50.8 109,50.8 111,53 C112.4,54.4 113.4,54 114.4,52.6" fill="none" stroke="${P.mouth}" stroke-width="2" ${R}/>`;
  if (kind === 'hop') return `<path d="M94,52.6 C100,56.6 108,56.4 114.4,50.8" fill="none" stroke="${P.mouth}" stroke-width="2.4" ${R}/><path d="M113,49 L115.4,52.4" stroke="${P.mouth}" stroke-width="1.8" ${R}/>`;
  return `<path d="M93,51.6 C100,57.4 108,57 114.6,50.6" fill="none" stroke="${P.mouth}" stroke-width="2.3" ${R}/>`;
}
const pebbleStars = () => [[78, 9.4, 4.6, -10], [96, 6.2, 4.2, 14], [113, 10, 4.2, -4]].map(([x, y, r, a]) =>
  `<path d="${puffyStar(x, y, r, r * .5, 1, .6, -90 + a)}" fill="${P.star}" stroke="${P.starLine}" stroke-width="1.5" ${R}/>`).join('')
  + `<path d="M74,14.6 C86,18 104,18 117,14" fill="none" stroke="${P.star}" stroke-width="1.3" stroke-dasharray="1.6 2.6" opacity=".9" ${R}/>`;

function pebble(kind) {
  const [fx, fy, fr] = EYE_F, [nx, ny, nr] = EYE_N;
  const body = [{ d: PBODY }, { c: [fx, fy, fr] }, { c: [nx, ny, nr] }];
  return `<defs><clipPath id="pbd"><path d="${PBODY}"/></clipPath></defs>
${pebbleLegs(kind, 'far')}
${sil(body, P.g, P.line, PW)}
<g clip-path="url(#pbd)">
  <path d="M20,72 C30,80 50,82 66,82 L66,90 L20,90 Z" fill="${P.gS}"/>
  <path d="M58,84 C68,72 86,66 103,63 C109,62 114,58 118,54 L120,90 L58,90 Z" fill="${P.belly}"/>
  <path d="M58,84 C74,80 96,78 120,63 L120,90 Z" fill="${P.bellyS}"/>
  ${[[44, 51.6, 3.4], [56, 49.4, 2.4], [35.4, 57, 2.2], [67, 49, 1.9], [50, 58, 1.8]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${P.gS}"/>`).join('')}
</g>
<path d="M${nx - nr + .6},${ny + 4} C${nx - nr - .4},${ny - 1} ${nx - nr + 1},${ny - 6} ${nx - nr + 4},${ny - 8.6}" fill="none" stroke="${P.line}" stroke-width="1.8" ${R}/>
<path d="M${fx - 6},${fy - 4} C${fx - 4.6},${fy - 6.6} ${fx - 2.4},${fy - 7.8} ${fx},${fy - 8}" fill="none" stroke="${P.gL}" stroke-width="2" ${R}/>
<path d="M${nx + 3},${ny - 9.2} C${nx + 6.2},${ny - 8.4} ${nx + 8.4},${ny - 6} ${nx + 9.2},${ny - 3}" fill="none" stroke="${P.gL}" stroke-width="2" ${R}/>
<path d="M29,61 C29,54 32,48.6 37,46.8" fill="none" stroke="${P.gL}" stroke-width="2.4" ${R}/>
<path d="M112,40 C114,43 114.6,46 114.4,49" fill="none" stroke="${P.gL}" stroke-width="1.8" ${R}/>
${pebbleLegs(kind, 'back')}
${pebbleLegs(kind, 'front')}
<!-- scarf: a collar band from the back of the head round to a knot at the throat -->
<path d="M73,36.6 C79,50 89,60.6 104.6,63.4 L103.4,72.6 C86,69.6 75,57 69.4,42 Z" fill="${P.scarf}" stroke="${P.scarfLine}" stroke-width="2.6" ${R}/>
<path d="M76.4,45 C81.6,55 89,62.4 103.6,66.6 L103.4,72.6 C87,69.6 77,59 72,47 Z" fill="${P.scarfS}"/>
<path d="M74,40.6 C79,50.4 87,58.4 99,62.4" fill="none" stroke="${P.scarfL}" stroke-width="1.8" ${R}/>
<path d="M73,36.6 C79,50 89,60.6 104.6,63.4 L103.4,72.6 C86,69.6 75,57 69.4,42 Z" fill="none" stroke="${P.scarfLine}" stroke-width="2.6" ${R}/>
<path d="M101.6,71.4 C100.6,77.6 97.6,82.4 92.6,85.6 C96.6,87.4 101.4,86 103.6,83 C105,79.6 105.4,75.4 104.6,71.4 Z" fill="${P.scarf}" stroke="${P.scarfLine}" stroke-width="2.2" ${R}/>
<path d="M104.6,71.4 C107.4,75 110.6,77.6 114.4,78.4 C113.4,75 111.4,71.4 107.6,68.8 Z" fill="${P.scarfS}" stroke="${P.scarfLine}" stroke-width="2.2" ${R}/>
<circle cx="103.6" cy="68.6" r="4.6" fill="${P.scarf}" stroke="${P.scarfLine}" stroke-width="2.2"/>
<circle cx="102.4" cy="67.2" r="1.4" fill="${P.scarfL}"/>
<!-- face -->
<ellipse cx="96" cy="45.6" rx="4.4" ry="2.6" fill="${P.cheek}" opacity="${kind === 'happy' ? .95 : .75}"/>
<circle cx="113" cy="41" r="1.1" fill="${P.line}"/>
${pebbleMouth(kind)}
${pebbleEyes(kind)}
${kind === 'dizzy' ? pebbleStars() : ''}`;
}
for (const k of ['idle', 'happy', 'dizzy', 'hop']) write(`pebble_${k}.svg`, svg(120, 100, pebble(k)));

/* ============================== BASKET ============================== */
// viewBox 80x60, drawn 52x39 (scale .65): outline 3 px ≈ 4.6 units. Rim centre (40,14), bottom ≈ y 56.
const B = { base: '#bd8a4c', light: '#e8be7e', alt: '#d6a463', dark: '#8a5a28', line: '#4c3012', inside: '#6e4420', insideDeep: '#4a2b10', rim: '#a87334',
  moss: '#7da83a', mossS: '#5d8a26', mossL: '#bddc72', mossLine: '#34501a' };
const BODY_B = 'M6,14 C7,28 13,44 19,52 C22,56 30,57 40,57 C50,57 58,56 61,52 C67,44 73,28 74,14 Z';
function weave() {
  let s = '';
  for (let r = 0; r < 6; r++) {
    const y = 18 + r * 6.4, off = r % 2 ? 5 : 0;
    for (let x = -2 + off; x < 84; x += 10) {
      const cx = x + 4.6, k = 1 - Math.min(1, ((cx - 40) / 40) ** 2), yy = y + 3.2 * k, tilt = -(cx - 40) * .09;
      s += `<ellipse cx="${f1(cx)}" cy="${f1(yy + 2.7)}" rx="4.9" ry="2.6" transform="rotate(${f1(tilt)} ${f1(cx)} ${f1(yy + 2.7)})" fill="${(r + Math.round(x / 10)) % 2 ? B.light : B.alt}" stroke="${B.dark}" stroke-width="1"/>`;
    }
  }
  return s;
}
const rimFront = 'M6,14 C6,20.4 22,23.4 40,23.4 C58,23.4 74,20.4 74,14';
const rimBack = 'M6,14 C6,7.6 22,5.4 40,5.4 C58,5.4 74,7.6 74,14';
// moss tufts hanging over the front rim (on the rim curve)
const rimAt = x => { const t = (x - 6) / 68; return 14 + 9.4 * Math.sin(Math.PI * t) * .98; };
function moss() {
  const tufts = [[10, 3.4], [24, 4.4], [47, 4.8], [66, 3.6]];
  let o = '', f = '', h = '';
  for (const [x, s] of tufts) {
    const y = rimAt(x);
    const blobs = [[x - s * .8, y + s * .2, s * .7], [x, y + s * .45, s * .85], [x + s * .8, y + s * .15, s * .65], [x + s * .2, y + s * 1.1, s * .5]];
    o += blobs.map(([a, b, r]) => `<circle cx="${f1(a)}" cy="${f1(b)}" r="${f1(r + 1.7)}" fill="${B.mossLine}"/>`).join('');
    f += blobs.map(([a, b, r], i) => `<circle cx="${f1(a)}" cy="${f1(b)}" r="${f1(r)}" fill="${i === 3 ? B.mossS : B.moss}"/>`).join('');
    h += `<circle cx="${f1(x - s * .25)}" cy="${f1(y)}" r="${f1(s * .3)}" fill="${B.mossL}"/>`;
  }
  return o + f + h;
}
const basketFront = (id) => `<defs><clipPath id="${id}"><path d="${BODY_B}"/></clipPath></defs>
<path d="${BODY_B}" fill="${B.base}"/>
<g clip-path="url(#${id})">${weave()}
  <path d="M54,14 C62,26 66,40 80,46 L80,60 L46,60 Z" fill="${B.dark}" opacity=".42"/>
  <path d="M0,12 C10,22 22,25 40,25.6 C58,25 70,22 80,12 L80,28 L0,28 Z" fill="${B.dark}" opacity=".3"/>
  <path d="M0,50 C20,54 60,54 80,48 L80,60 L0,60 Z" fill="${B.mossS}" opacity=".55"/>
</g>
<path d="${BODY_B}" fill="none" stroke="${B.line}" stroke-width="4.4" ${R}/>
<path d="M12.4,26 C14,34 16.6,41 20,46" fill="none" stroke="#fff3d6" stroke-width="2.2" opacity=".85" ${R}/>
<path d="${rimFront}" fill="none" stroke="${B.line}" stroke-width="8" ${R}/>
<path d="${rimFront}" fill="none" stroke="${B.rim}" stroke-width="4.2" ${R}/>
<path d="${rimFront}" fill="none" stroke="${B.light}" stroke-width="4.2" stroke-dasharray="2.8 3.2" ${R}/>
${moss()}`;
write('basket.svg', svg(80, 60, `<ellipse cx="40" cy="14" rx="34" ry="8.6" fill="${B.inside}"/>
<ellipse cx="40" cy="16.4" rx="27" ry="5.2" fill="${B.insideDeep}"/>
<path d="${rimBack}" fill="none" stroke="${B.line}" stroke-width="8" ${R}/>
<path d="${rimBack}" fill="none" stroke="${B.rim}" stroke-width="4.2" ${R}/>
<path d="${rimBack}" fill="none" stroke="${B.light}" stroke-width="4.2" stroke-dasharray="2.8 3.2" ${R}/>
${basketFront('bk')}`));
write('basket_front.svg', svg(80, 60, basketFront('bf')));

/* ============================== EGGS ============================== */
// 48x48 drawn 32 (scale .667): outline 3 px = 4.5 units. Egg 30 x 40, centre (24,25).
const EGG_D = eggPath(24, 25, 30, 40);
const PATTERN = {
  blue: c => [[17, 15, 3.2], [28.6, 11.4, 2.4], [31, 22, 3.8], [18.4, 27.4, 2.6], [26, 34.6, 3.2], [35.6, 31.4, 2.2], [13.6, 21, 1.8], [22.6, 20.6, 1.6], [14.6, 34.8, 2.2], [32, 40.6, 2]]
    .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c.pat}"/>`).join(''),
  coral: c => {
    let top = '', bot = '';
    for (let i = 0; i <= 8; i++) { const x = 4 + i * 5, up = i % 2 === 0; top += `${i ? ' L' : 'M'}${x},${up ? 20 : 25}`; bot = ` L${x},${up ? 29 : 34}` + bot; }
    const d = top + bot.replace(/^ L/, ' L') + ' Z';
    return `<path d="${d}" fill="${c.pat}" stroke="${c.line}" stroke-width="1.6" ${R}/>`;
  },
  mint: c => [13, 23, 33].map((y, i) => `<path d="M4,${y} C14,${y + 4} 34,${y + 4} 44,${y}" fill="none" stroke="${c.pat}" stroke-width="${i === 1 ? 4 : 3.4}" ${R}/>`).join(''),
};
function egg(k) {
  const c = EGG[k];
  return `<defs><clipPath id="e${k}"><path d="${EGG_D}"/></clipPath></defs>
<path d="${EGG_D}" fill="${c.fill}"/>
<g clip-path="url(#e${k})">
  ${PATTERN[k](c)}
  <path d="M40,18 C40,34 32,46 18,46 L48,48 L48,10 Z" fill="${c.shade}" opacity=".6"/>
</g>
<path d="${EGG_D}" fill="none" stroke="${c.line}" stroke-width="4.2" ${R}/>
<path d="M14,22 C14.6,15.6 17.6,10.6 21.6,8.8" fill="none" stroke="${c.light}" stroke-width="3.2" ${R}/>
<circle cx="13.8" cy="27" r="1.7" fill="${c.light}"/>`;
}
for (const k of Object.keys(EGG)) write(`egg_${k}.svg`, svg(48, 48, egg(k)));

// Golden egg: 64x64 drawn 44 (scale .69): outline 3 px ≈ 4.4 units. Centre (32,33).
const GOLD = { fill: '#ffc21f', shade: '#e08a00', light: '#fff6c4', line: '#7a4300', emb: '#b56400', star: '#ffe680' };
const GEGG = eggPath(32, 33, 34, 44);
write('egg_gold.svg', svg(64, 64, `<defs><radialGradient id="gh"><stop offset=".55" stop-color="#fffbe6" stop-opacity=".95"/><stop offset=".8" stop-color="#ffeaa0" stop-opacity=".55"/><stop offset="1" stop-color="#ffe08a" stop-opacity="0"/></radialGradient>
<clipPath id="gc"><path d="${GEGG}"/></clipPath></defs>
<circle cx="32" cy="33" r="31" fill="url(#gh)"/>
<circle cx="32" cy="33" r="27.6" fill="none" stroke="#fff8dc" stroke-width="3.2" opacity=".95"/>
<path d="${GEGG}" fill="${GOLD.fill}"/>
<g clip-path="url(#gc)">
  <path d="M50,26 C50,44 40,56 24,56 L64,64 L64,14 Z" fill="${GOLD.shade}" opacity=".55"/>
  ${[[22, 22, 2.6], [43, 25, 2.2], [20, 44, 2.2], [44, 45, 2.6], [32, 52, 1.8], [32, 16.4, 1.8]].map(([x, y, r]) => `<path d="${puffyStar(x, y, r * 1.5, r * .7, .5, .3)}" fill="${GOLD.light}" opacity=".9"/>`).join('')}
</g>
<path d="${puffyStar(32, 34, 10.4, 4.8, 1.8, 1)}" fill="${GOLD.star}" stroke="${GOLD.emb}" stroke-width="2" ${R}/>
<path d="${GEGG}" fill="none" stroke="${GOLD.line}" stroke-width="4.2" ${R}/>
<path d="M20.4,28 C21,20.6 24.4,15 29,13" fill="none" stroke="${GOLD.light}" stroke-width="3.2" ${R}/>
${sparkle(8.4, 9.4, 6, '#ffffff', '#c7861a', 1.2)}${sparkle(56, 9, 4.6, '#ffffff', '#c7861a', 1.1)}${sparkle(56.4, 56.6, 5.4, '#ffffff', '#c7861a', 1.1)}${sparkle(7.6, 56, 4.2, '#ffffff', '#c7861a', 1.1)}`));

/* ============================== PINECONE ============================== */
// 64x56 drawn 46x40 (scale .72): outline 3 px ≈ 4.2 units. Centre (32,28). Lying sideways, pointed tip right, stalk left.
const PC = { fill: '#9b6636', shade: '#6f4320', light: '#cf9a5c', tip: '#e2b47a', line: '#3b220e', stalk: '#6e4a26' };
function coneShape() {
  // tapered teardrop: widest near the stalk, pointed at the tip; scalloped edge (scales sticking out)
  const pts = [];
  for (let i = 0; i < 18; i++) {
    const t = i / 18 * 2 * Math.PI, c = Math.cos(t);
    const taper = .5 + .5 * (1 - c) / 2;              // 0.5 at the tip, 1 at the stalk
    pts.push([33 + 25 * c, 28 + 19 * Math.sin(t) * taper]);
  }
  let d = `M${f1(pts[0][0])},${f1(pts[0][1])}`;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, nx = mx - 33, ny = my - 28, L = Math.hypot(nx, ny) || 1;
    d += ` Q${f1(mx + nx / L * 3.4)},${f1(my + ny / L * 3.4)} ${f1(b[0])},${f1(b[1])}`;
  }
  return d + ' Z';
}
const CONE = coneShape();
function pinecone(id, shift) {
  let sc = '';
  // rows of shingle scales pointing toward the tip; drawn tip-side first so base-side scales overlap them
  for (let col = 9; col >= 0; col--) {
    const x = 10 + col * 5.2, taper = .5 + .5 * (1 - (x - 33) / 25) / 2, half = 19 * taper;
    const off = ((col + shift) % 2) * 3.2;
    for (let y = -half - 4 + off; y < half + 4; y += 6.4) {
      const yy = 28 + y, s = 1 - col * .035;
      const dd = `M${f1(x - 3.6 * s)},${f1(yy - 3.4 * s)} Q${f1(x + 4.6 * s)},${f1(yy - 4.4 * s)} ${f1(x + 4.8 * s)},${f1(yy)} Q${f1(x + 4.6 * s)},${f1(yy + 4.4 * s)} ${f1(x - 3.6 * s)},${f1(yy + 3.4 * s)} Z`;
      sc += `<path d="${dd}" fill="${PC.fill}" stroke="${PC.line}" stroke-width="1.3" ${R}/><path d="M${f1(x + 1.6 * s)},${f1(yy - 2.2 * s)} Q${f1(x + 3.8 * s)},${f1(yy)} ${f1(x + 1.6 * s)},${f1(yy + 2.2 * s)}" fill="none" stroke="${PC.tip}" stroke-width="1.5" ${R}/>`;
    }
  }
  return `<defs><clipPath id="${id}"><path d="${CONE}"/></clipPath></defs>
<path d="M9,28 C6,27 3.4,25.4 2.4,23" fill="none" stroke="${PC.line}" stroke-width="5.6" ${R}/>
<path d="M9,28 C6,27 3.4,25.4 2.4,23" fill="none" stroke="${PC.stalk}" stroke-width="2.4" ${R}/>
<path d="${CONE}" fill="${PC.shade}"/>
<g clip-path="url(#${id})">
  ${sc}
  <path d="M0,36 C16,46 44,44 64,30 L64,56 L0,56 Z" fill="${PC.shade}" opacity=".55"/>
</g>
<path d="${CONE}" fill="none" stroke="${PC.line}" stroke-width="4" ${R}/>
<path d="M14,18 C18,13 24,10.4 30,10" fill="none" stroke="${PC.light}" stroke-width="2.6" opacity=".9" ${R}/>`;
}
write('pinecone.svg', svg(64, 56, pinecone('pc1', 0)));
write('pinecone_2.svg', svg(64, 56, pinecone('pc2', 1)));

/* ============================== MAMA HADRO ============================== */
// 240x200 drawn 180x150 (scale .75): outline 3 px = 4 units. Feet centre (120,172). Faces right.
// Nest top centre (launch point) (104,23).
const M = {
  b: '#9ba7ea', bS: '#7984d0', bL: '#cbd3fb', far: '#7e89d2', line: '#353c7a', spot: '#828fdc', bill: '#b5bff6',
  belly: '#fbf0d8', bellyS: '#e6d3b0',
  crest: '#ffb48c', crestS: '#ec8d66', crestL: '#ffdac6', crestLine: '#94452a',
  eye: '#2a2648', mouth: '#5a2440', cheek: '#ff9fb2',
  straw: '#e9c46e', strawS: '#c99a44', strawL: '#f8e3a4', strawLine: '#76511e', inside: '#7d5524', insideDeep: '#5a3a16',
};
const MW = 2.1;
const MBODY = 'M8,123 C26,112 42,76 70,60 C96,45 132,42 152,52 C162,56 170,50 176,44 C184,35 202,32 213,40 C219,45 223,51 227,56 C233,61 234,71 228,75 C220,80 210,82 200,84 C190,86 180,92 174,100 C170,112 162,122 146,126 C122,132 92,132 72,124 C52,120 28,127 10,131 C3,131 2,124 8,123 Z';
const MCREST = 'M196,40 C190,30 180,22 170,21 C162,20 159,27 164,31 C170,35 180,38 186,44 Z';
// One leg: a big rounded thigh (on the flank) over a tapered shin and a blunt three-toed foot (no claws).
function mLeg(hx, hy, fx, wt, wb, knee, col, light, thigh, shade) {
  const top = hy + 10, ky = (top + 163) / 2, kx = (hx + fx) / 2 + knee, w2 = wt * .72;
  const d = `M${f1(hx - w2 / 2)},${top} Q${f1(kx - (w2 + wb) / 4)},${f1(ky)} ${f1(fx - wb / 2)},163 L${f1(fx + wb / 2)},163 Q${f1(kx + (w2 + wb) / 4)},${f1(ky)} ${f1(hx + w2 / 2)},${top} Z`;
  const tr = wb * .26, foot = [{ d }, { e: [f1(fx + 2), 166.4, f1(wb * .72 + 2.4), 5.4] }];
  const tx = i => fx - wb * .46 + i * wb * .54 + 3;
  for (let i = 0; i < 3; i++) foot.push({ c: [f1(tx(i)), f1(172 - tr), f1(tr)] });
  const toes = [0, 1, 2].map(i => `<path d="M${f1(tx(i) - tr * .7)},${f1(171.2 - tr * .3)} Q${f1(tx(i))},${f1(172 - tr * 1.7)} ${f1(tx(i) + tr * .7)},${f1(171.2 - tr * .3)}" fill="none" stroke="${light}" stroke-width="1.6" ${R}/>`).join('');
  const [rx, ry] = thigh, id = 'mt' + Math.round(hx) + '_' + Math.round(fx) + '_' + Math.round(hy);
  // thigh: same colour as the body, no full outline (it melts into the flank), a crease line along its back/bottom edge
  return sil(foot, col, M.line, MW, toes)
    + `<defs><clipPath id="${id}"><ellipse cx="${hx}" cy="${hy}" rx="${rx}" ry="${ry}" transform="rotate(-18 ${hx} ${hy})"/></clipPath></defs>`
    + `<ellipse cx="${hx}" cy="${hy}" rx="${rx}" ry="${ry}" transform="rotate(-18 ${hx} ${hy})" fill="${col}"/>`
    + `<g clip-path="url(#${id})"><ellipse cx="${f1(hx + rx * .3)}" cy="${f1(hy + ry * .85)}" rx="${rx}" ry="${f1(ry * .55)}" fill="${shade}"/></g>`
    + `<path d="M${f1(hx - rx * .95)},${f1(hy + ry * .1)} C${f1(hx - rx * .9)},${f1(hy + ry * .8)} ${f1(hx - rx * .2)},${f1(hy + ry * 1.05)} ${f1(hx + rx * .45)},${f1(hy + ry * .85)}" fill="none" stroke="${M.line}" stroke-width="2.6" ${R}/>`
    + `<path d="M${f1(hx - rx * .55)},${f1(hy - ry * .35)} C${f1(hx - rx * .3)},${f1(hy - ry * .75)} ${f1(hx + rx * .1)},${f1(hy - ry * .85)} ${f1(hx + rx * .45)},${f1(hy - ry * .75)}" fill="none" stroke="${light}" stroke-width="2.6" ${R}/>`;
}
// stride: 'a' (near hind forward) | 'b' (near hind back) ; crouch: hips 6 lower and knees bent
function mamaLegs(stride, crouch, which) {
  const dy = crouch ? 6 : 0, kh = crouch ? 10 : 3, kf = crouch ? -6 : -2;
  const F = stride === 'a' ? { nh: 100, fh: 74, nf: 144, ff: 166 } : { nh: 76, fh: 98, nf: 166, ff: 144 };
  if (which === 'far') return mLeg(84, 104 + dy, F.fh, 26, 15, kh, M.far, M.bS, [20, 18], '#6873c2') + mLeg(156, 106 + dy, F.ff, 18, 12, kf, M.far, M.bS, [11, 13], '#6873c2');
  return mLeg(90, 106 + dy, F.nh, 30, 17, kh, M.b, M.bL, [28, 24], M.bS) + mLeg(150, 110 + dy, F.nf, 20, 13, kf, M.b, M.bL, [13, 15], M.bS);
}
function nest(hup) {
  const bowl = 'M68,27 C68,31 84,34.6 104,34.6 C124,34.6 140,31 140,27 C141,40 128,56 104,56 C80,56 67,40 68,27 Z';
  let straw = '';
  for (let i = 0; i < 46; i++) {
    const x = 66 + (i * 37 % 76), y = 30 + (i * 13 % 26), a = ((i * 53) % 60) - 30, l = 6 + (i % 4) * 1.5;
    const dx = Math.cos(rad(a)) * l / 2, dy = Math.sin(rad(a)) * l / 2;
    straw += `<path d="M${f1(x - dx)},${f1(y - dy)} Q${f1(x)},${f1(y - 1.2)} ${f1(x + dx)},${f1(y + dy)}" stroke="${i % 3 ? M.strawS : M.strawL}" stroke-width="1.5" fill="none" ${R}/>`;
  }
  const eggTop = (k, cx, cy, rx, ry, rot) => {
    const c = EGG[k];
    return `<g transform="rotate(${rot} ${cx} ${cy})"><path d="${eggPath(cx, cy, rx * 2, ry * 2)}" fill="${c.fill}" stroke="${c.line}" stroke-width="2.8" ${R}/>
<path d="M${f1(cx - rx * .55)},${f1(cy - ry * .2)} C${f1(cx - rx * .5)},${f1(cy - ry * .6)} ${f1(cx - rx * .2)},${f1(cy - ry * .85)} ${f1(cx + rx * .05)},${f1(cy - ry * .9)}" fill="none" stroke="${c.light}" stroke-width="2.2" ${R}/>
${k === 'blue' ? `<circle cx="${cx + 3}" cy="${cy - 3}" r="1.8" fill="${c.pat}"/><circle cx="${cx - 2}" cy="${cy - 6}" r="1.3" fill="${c.pat}"/>` : ''}
${k === 'mint' ? `<path d="M${cx - rx + 1},${cy - 3} C${cx - 3},${cy - 1} ${cx + 3},${cy - 1} ${cx + rx - 1},${cy - 3}" fill="none" stroke="${c.pat}" stroke-width="2.2"/>` : ''}
${k === 'coral' ? `<path d="M${cx - rx + 1.4},${cy - 2} L${cx - 4},${cy - 5} L${cx},${cy - 2} L${cx + 4},${cy - 5} L${cx + rx - 1.4},${cy - 2}" fill="none" stroke="${c.pat}" stroke-width="2.2" ${R}/>` : ''}</g>`;
  };
  const midEgg = eggTop('coral', 104, 22, 8.6, 11, 4);   // the real peeking item is drawn by render.js during the crouch
  const wob = hup ? `<path d="M90,8 C88,11 88,14 90,17 M120,8 C122,11 122,14 120,17" fill="none" stroke="${M.strawL}" stroke-width="2.2" ${R}/>
<path d="M90,8 C88,11 88,14 90,17 M120,8 C122,11 122,14 120,17" fill="none" stroke="${M.line}" stroke-width="1" opacity=".5" ${R}/>` : '';
  return `<defs><clipPath id="mn"><path d="${bowl}"/></clipPath></defs>
<path d="M66,25 L57,19 M70,22 L64,14 M141,25 L150,19 M138,22 L145,15" stroke="${M.strawLine}" stroke-width="4" ${R}/>
<path d="M66,25 L57,19 M70,22 L64,14 M141,25 L150,19 M138,22 L145,15" stroke="${M.straw}" stroke-width="1.8" ${R}/>
<ellipse cx="104" cy="27" rx="36" ry="7" fill="${M.inside}" stroke="${M.strawLine}" stroke-width="3.6"/>
<ellipse cx="104" cy="28.6" rx="28" ry="4" fill="${M.insideDeep}"/>
${eggTop('blue', 88, 26, 8, 10.4, -10)}${eggTop('mint', 121, 26, 8, 10.4, 12)}
${midEgg}
<path d="${bowl}" fill="${M.straw}"/>
<g clip-path="url(#mn)">${straw}
  <path d="M60,44 C80,52 128,52 150,40 L150,60 L60,60 Z" fill="${M.strawS}" opacity=".7"/>
  <path d="M120,30 C130,36 134,46 130,58 L150,58 L150,30 Z" fill="${M.strawS}" opacity=".45"/>
</g>
<path d="${bowl}" fill="none" stroke="${M.strawLine}" stroke-width="4" ${R}/>
<path d="M68,27 C68,32 84,35.4 104,35.4 C124,35.4 140,32 140,27" fill="none" stroke="${M.strawLine}" stroke-width="8" ${R}/>
<path d="M68,27 C68,32 84,35.4 104,35.4 C124,35.4 140,32 140,27" fill="none" stroke="${M.straw}" stroke-width="4.4" ${R}/>
<path d="M68,27 C68,32 84,35.4 104,35.4 C124,35.4 140,32 140,27" fill="none" stroke="${M.strawL}" stroke-width="4.4" stroke-dasharray="3 4" ${R}/>
<path d="M76,50 L69,56 M132,50 L139,55" stroke="${M.strawLine}" stroke-width="3.6" ${R}/><path d="M76,50 L69,56 M132,50 L139,55" stroke="${M.straw}" stroke-width="1.6" ${R}/>
<path d="M76,40 C78,45 82,49 87,51" fill="none" stroke="${M.strawL}" stroke-width="2.4" ${R}/>
${wob}`;
}
function mama(stride, hup) {
  const dy = hup ? 6 : 0;
  const eye = hup
    ? `<path d="M196,53 Q202,46 208,53" fill="none" stroke="${M.eye}" stroke-width="3" ${R}/>`
    : `<circle cx="202" cy="52" r="7.4" fill="#fff" stroke="${M.line}" stroke-width="1.6"/><circle cx="204" cy="52.6" r="4.8" fill="${M.eye}"/>
<circle cx="202.4" cy="50.8" r="1.8" fill="#fff"/><circle cx="206" cy="54.6" r=".8" fill="#fff"/>
<path d="M195,45 C198,42.6 203,42 207,43.6" fill="none" stroke="${M.line}" stroke-width="2" ${R}/>`;
  const mouth = hup
    ? `<path d="M207,72 C213,76 221,77 228,72 C226,80 219,82.4 213,81 C209.6,80 207.6,76.6 207,72 Z" fill="${M.mouth}" stroke="${M.mouth}" stroke-width="1.4" ${R}/><path d="M212,78.4 C215,77 219,77 222,79 C219,81.4 214.6,81 212,78.4 Z" fill="#ff8c9a"/>`
    : `<path d="M207,73 C213,77.6 221,78 228.4,72.6" fill="none" stroke="${M.mouth}" stroke-width="2.4" ${R}/>`;
  return `<defs><clipPath id="mb"><path d="${MBODY}"/></clipPath><clipPath id="mc"><path d="${MCREST}"/></clipPath></defs>
${mamaLegs(stride, hup, 'far')}
<g transform="translate(0 ${dy})">
${sil([{ d: MCREST }], M.crest, M.crestLine, MW, `<g clip-path="url(#mc)"><path d="M158,28 C170,32 182,38 192,46 L200,46 L200,50 L150,50 Z" fill="${M.crestS}"/></g>
<path d="M166,25 C170,23.4 176,24 182,27" fill="none" stroke="${M.crestL}" stroke-width="2.6" ${R}/>`)}
${sil([{ d: MBODY }], M.b, M.line, MW)}
<g clip-path="url(#mb)">
  <path d="M214,50 C222,50 236,56 236,66 L236,90 L206,90 C210,78 212,62 214,50 Z" fill="${M.bill}"/>
  <path d="M0,120 C30,118 50,116 70,122 C100,130 130,128 150,116 L150,200 L0,200 Z" fill="${M.bS}"/>
  <path d="M60,121 C90,126 130,124 152,112 C166,104 176,90 204,79 L240,79 L240,200 L60,200 Z" fill="${M.belly}"/>
  <path d="M60,130 C100,136 140,130 162,116 L240,116 L240,200 L60,200 Z" fill="${M.bellyS}"/>
  ${[[60, 72, 7, 4.4, -32], [47, 85, 6, 3.8, -40], [35, 98, 5, 3.2, -46], [24, 110, 4, 2.6, -48], [142, 60, 6, 3.6, 10], [160, 64, 4.6, 3, 20]].map(([x, y, rx, ry, a]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" transform="rotate(${a} ${x} ${y})" fill="${M.spot}"/>`).join('')}
</g>
<path d="M212.6,52 C217,55 219,62 216,70" fill="none" stroke="${M.bS}" stroke-width="1.6" opacity=".7" ${R}/>
<path d="M157,54.6 C163,53 169,49 174,44.6" fill="none" stroke="${M.bL}" stroke-width="3" ${R}/>
<path d="M186,39 C192,36 199,35 205,36.4" fill="none" stroke="${M.bL}" stroke-width="3" ${R}/>
<path d="M22,113 C30,104 38,94 46,84" fill="none" stroke="${M.bL}" stroke-width="2.4" opacity=".8" ${R}/>
<ellipse cx="226" cy="61" rx="2.2" ry="1.4" fill="${M.line}"/>
<ellipse cx="198" cy="66" rx="6.4" ry="3.6" fill="${M.cheek}" opacity=".7"/>
${mouth}
${eye}
${nest(hup)}
</g>
${mamaLegs(stride, hup, 'near')}
`;
}
write('mama.svg', svg(240, 200, mama('a', false)));
write('mama_step.svg', svg(240, 200, mama('b', false)));
write('mama_hup.svg', svg(240, 200, mama('a', true)));

/* ============================== SPROUT ============================== */
// 140x120 drawn 112x96 (scale .8): outline ≈ 3.75 units. Body centre (60,75), feet y 114. Faces right.
// Leaf basket rim centre (118,10).
const S = {
  b: '#ffd445', bS: '#efab22', bL: '#fff3a4', far: '#f0b62e', line: '#7f4a0c', belly: '#fff5cc', spot: '#ff9634',
  eye: '#2d2240', cheek: '#ff8f8f', mouth: '#7a3010', nail: '#fff2c8',
  leaf: '#46b06a', leafS: '#2d8a4c', leafL: '#a4e3aa', leafLine: '#17532f', leafIn: '#2a6e40',
};
const SW = 2.0;
const SBODY = 'M2,96 C14,90 22,72 36,62 C48,52 66,50 76,54 C80,44 80,34 82,27 C84,16 92,10 100,12 C106,13 110,18 110,24 C110,29 104,32 98,32 C96,40 96,48 98,56 C100,64 98,70 96,78 C94,92 82,100 66,100 C54,101 42,100 34,97 C24,96 12,100 4,100 C0,100 0,96 2,96 Z';
function sLeg(hx, hy, fx, col, w = 16) {
  // a stubby rounded column, slightly thicker at the top, with a round elephant-like foot (no claws)
  const d = `M${f1(hx - w / 2)},${hy} C${f1(hx - w / 2 - 1)},${hy + 8} ${f1(fx - w / 2 + .4)},104 ${f1(fx - w / 2 + .6)},108 L${f1(fx + w / 2 - .6)},108 C${f1(fx + w / 2 - .4)},104 ${f1(hx + w / 2 + 1)},${hy + 8} ${f1(hx + w / 2)},${hy} Z`;
  const foot = { e: [f1(fx + .6), 110.2, f1(w / 2 + 1.6), 3.8] };
  const nails = [-3.6, 0, 3.6].map(o => `<ellipse cx="${f1(fx + o + 1.4)}" cy="112" rx="1.6" ry="1.1" fill="${S.nail}"/>`).join('');
  return sil([{ d }, foot], col, S.line, SW, nails + `<path d="M${f1(fx - w / 2 + 2)},${hy + 6} C${f1(fx - w / 2 + 1.6)},${hy + 12} ${f1(fx - w / 2 + 2)},100 ${f1(fx - w / 2 + 2.6)},104" fill="none" stroke="${col === S.b ? S.bL : S.b}" stroke-width="1.8" opacity=".8" ${R}/>`);
}
function sproutLegs(kind, which) {
  const F = kind === 'walk' ? { nh: 39, fh: 61, nf: 89, ff: 83 } : { nh: 45, fh: 56, nf: 83, ff: 91 };
  if (which === 'far') return sLeg(56, 86, F.fh, S.far, 14) + sLeg(90, 82, F.ff, S.far, 14);
  return sLeg(45, 90, F.nh, S.b) + sLeg(83, 88, F.nf, S.b);
}
function leafBasket(dy) {
  const y = 10 + dy;
  const bowl = `M102,${y} C102,${y + 12} 110,${y + 18} 118,${y + 18} C126,${y + 18} 134,${y + 12} 134,${y} Z`;
  return `<path d="M133,${y} C136,${y - 2} 138,${y - 5} 137.4,${y - 8.4} C134,${y - 7} 132,${y - 4} 131.4,${y - 1}" fill="${S.leaf}" stroke="${S.leafLine}" stroke-width="2" ${R}/>
<ellipse cx="118" cy="${y}" rx="16" ry="4.4" fill="${S.leafIn}" stroke="${S.leafLine}" stroke-width="3.6"/>
<defs><clipPath id="lb"><path d="${bowl}"/></clipPath></defs>
<path d="${bowl}" fill="${S.leaf}"/>
<path d="M124,${y + 4} C131,${y + 7} 131,${y + 13} 122,${y + 18} L136,${y + 19} L136,${y} Z" fill="${S.leafS}" opacity=".8" clip-path="url(#lb)"/>
<path d="M118,${y + 17} L118,${y + 5} M118,${y + 12} L111,${y + 6} M118,${y + 12} L125,${y + 6} M118,${y + 16} L113,${y + 12} M118,${y + 16} L123,${y + 12}" fill="none" stroke="${S.leafL}" stroke-width="1.4" ${R}/>
<path d="${bowl}" fill="none" stroke="${S.leafLine}" stroke-width="3.6" ${R}/>
<path d="M102,${y} C102,${y + 2.6} 110,${y + 4.4} 118,${y + 4.4} C126,${y + 4.4} 134,${y + 2.6} 134,${y}" fill="none" stroke="${S.leafLine}" stroke-width="5.4" ${R}/>
<path d="M102,${y} C102,${y + 2.6} 110,${y + 4.4} 118,${y + 4.4} C126,${y + 4.4} 134,${y + 2.6} 134,${y}" fill="none" stroke="${S.leaf}" stroke-width="2.2" ${R}/>
<path d="M106,${y + 6} C107,${y + 9} 109,${y + 12} 112,${y + 14}" fill="none" stroke="${S.leafL}" stroke-width="2" ${R}/>`;
}
function sprout(kind) {
  const catchF = kind === 'catch', bdy = catchF ? 3 : 0;
  const eye = catchF
    ? `<path d="M87.4,20 Q92,14 96.6,20" fill="none" stroke="${S.eye}" stroke-width="2.6" ${R}/>`
    : `<circle cx="92" cy="19.6" r="5.6" fill="#fff" stroke="${S.line}" stroke-width="1.4"/><circle cx="93.6" cy="20" r="3.8" fill="${S.eye}"/>
<circle cx="92.4" cy="18.6" r="1.4" fill="#fff"/><circle cx="95" cy="21.6" r=".6" fill="#fff"/>`;
  return `<defs><clipPath id="sb"><path d="${SBODY}"/></clipPath></defs>
${leafBasket(bdy)}
${sproutLegs(kind, 'far')}
${sil([{ d: SBODY }], S.b, S.line, SW)}
<g clip-path="url(#sb)">
  <path d="M0,88 C20,88 30,94 50,96 C66,97 82,92 96,76 L100,110 L0,110 Z" fill="${S.bS}"/>
  <path d="M40,100 C56,94 76,90 92,72 L100,72 L100,110 L40,110 Z" fill="${S.belly}"/>
  <path d="M95,30 C91,44 91,58 96,72 L104,72 L104,30 Z" fill="${S.belly}"/>
  ${[[47, 61, 4.6], [61, 56.6, 4.2], [74, 58.6, 3.2], [36, 69, 3.2], [25, 79, 2.6], [15, 89, 2], [85, 38, 2.4], [86, 47, 2.2], [93, 14.4, 2.2]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${S.spot}"/>`).join('')}
</g>
<path d="M44,62 C52,58 60,57 67,58" fill="none" stroke="${S.bL}" stroke-width="2.4" ${R}/>
<path d="M83,18 C86,14 90,12.6 94,12.6" fill="none" stroke="${S.bL}" stroke-width="2.2" ${R}/>
<path d="M83,30 C82,38 82,44 82.6,50" fill="none" stroke="${S.bL}" stroke-width="2" opacity=".8" ${R}/>
${sproutLegs(kind, 'near')}
<ellipse cx="96" cy="27" rx="3.6" ry="2.2" fill="${S.cheek}" opacity="${catchF ? .95 : .75}"/>
<circle cx="107" cy="19.4" r="1" fill="${S.line}"/>
<path d="M100,27.4 C104,29 107,28.6 109.6,26.4" fill="none" stroke="${S.mouth}" stroke-width="2" ${R}/>
<path d="M103.6,${11 + bdy} C100.6,${17 + bdy * .5} 103,${23 + bdy * .2} 107.4,27" fill="none" stroke="${S.leafLine}" stroke-width="3.8" ${R}/>
<path d="M103.6,${11 + bdy} C100.6,${17 + bdy * .5} 103,${23 + bdy * .2} 107.4,27" fill="none" stroke="${S.leaf}" stroke-width="1.6" ${R}/>
${eye}`;
}
for (const k of ['idle', 'walk', 'catch']) write(`sprout_${k}.svg`, svg(140, 120, sprout(k)));

/* ============================== HUD ============================== */
const HEART = 'M24,42 C14,35 5,28 5,18 C5,11 10,6.5 16,6.5 C20,6.5 22.6,8.6 24,11.4 C25.4,8.6 28,6.5 32,6.5 C38,6.5 43,11 43,18 C43,28 34,35 24,42 Z';
write('heart_full.svg', svg(48, 48, `<path d="${HEART}" fill="#ff5a6e"/>
<path d="M6,22 C9,30 18,36 24,40 C30,36 39,30 42,22 C38,29 31,33 24,36 C17,33 10,29 6,22 Z" fill="#e0384f"/>
<path d="${HEART}" fill="none" stroke="#8a1a33" stroke-width="4.6" ${R}/>
<path d="M11,15 C12,12 14,10.6 17,10.4" fill="none" stroke="#fff" stroke-width="3.4" opacity=".95" ${R}/>
<circle cx="11" cy="19.6" r="1.8" fill="#fff" opacity=".9"/>`));
write('heart_empty.svg', svg(48, 48, `<path d="${HEART}" fill="#ffffff" fill-opacity=".3" stroke="#5a4660" stroke-width="4.6" ${R}/>
<path d="M24,36 C16,30.6 10,25.6 10,18.6 C10,14 12.8,11.4 16.2,11.4 C19.6,11.4 21.6,13.6 24,17 C26.4,13.6 28.4,11.4 31.8,11.4 C35.2,11.4 38,14 38,18.6 C38,25.6 32,30.6 24,36 Z" fill="none" stroke="#f2e6ee" stroke-width="2" stroke-dasharray="2.4 3" opacity=".9" ${R}/>`));

// Straw nest with three eggs, front view (HUD meter). 64x72 drawn 46x52 (scale .72): outline ≈ 4.2 units.
{
  const bowl = 'M4,40 C4,44 18,48 32,48 C46,48 60,44 60,40 C61,56 48,68 32,68 C16,68 3,56 4,40 Z';
  let straw = '';
  for (let i = 0; i < 34; i++) {
    const x = 4 + (i * 23 % 56), y = 46 + (i * 11 % 20), a = ((i * 47) % 70) - 35, l = 6 + (i % 3) * 1.6;
    const dx = Math.cos(rad(a)) * l / 2, dy = Math.sin(rad(a)) * l / 2;
    straw += `<path d="M${f1(x - dx)},${f1(y - dy)} Q${f1(x)},${f1(y - 1)} ${f1(x + dx)},${f1(y + dy)}" stroke="${i % 3 ? M.strawS : M.strawL}" stroke-width="1.5" fill="none" ${R}/>`;
  }
  const e = (k, cx, cy, rot) => { const c = EGG[k]; return `<g transform="rotate(${rot} ${cx} ${cy})"><path d="${eggPath(cx, cy, 19, 25)}" fill="${c.fill}" stroke="${c.line}" stroke-width="3" ${R}/>
<path d="M${cx - 5},${cy - 1} C${cx - 5},${cy - 6} ${cx - 3},${cy - 9} ${cx},${cy - 10}" fill="none" stroke="${c.light}" stroke-width="2.4" ${R}/>
${k === 'blue' ? `<circle cx="${cx + 3}" cy="${cy - 4}" r="2" fill="${c.pat}"/><circle cx="${cx - 1}" cy="${cy + 2}" r="1.6" fill="${c.pat}"/><circle cx="${cx + 4}" cy="${cy + 4}" r="1.4" fill="${c.pat}"/>` : ''}
${k === 'mint' ? `<path d="M${cx - 8.6},${cy - 2} C${cx - 3},${cy} ${cx + 3},${cy} ${cx + 8.6},${cy - 2}" fill="none" stroke="${c.pat}" stroke-width="2.6"/><path d="M${cx - 9},${cy + 5} C${cx - 3},${cy + 7} ${cx + 3},${cy + 7} ${cx + 9},${cy + 5}" fill="none" stroke="${c.pat}" stroke-width="2.4"/>` : ''}
${k === 'coral' ? `<path d="M${cx - 8.4},${cy} L${cx - 5},${cy - 3.4} L${cx - 1.6},${cy} L${cx + 1.6},${cy - 3.4} L${cx + 5},${cy} L${cx + 8.4},${cy - 3.4}" fill="none" stroke="${c.pat}" stroke-width="2.6" ${R}/>` : ''}</g>`; };
  write('nest.svg', svg(64, 72, `<defs><clipPath id="nb"><path d="${bowl}"/></clipPath></defs>
<path d="M5,38 L-1,32 M59,38 L65,32" stroke="${M.strawLine}" stroke-width="4" ${R}/><path d="M5,38 L0,33 M59,38 L64,33" stroke="${M.straw}" stroke-width="1.8" ${R}/>
<ellipse cx="32" cy="40" rx="28" ry="6.4" fill="${M.inside}" stroke="${M.strawLine}" stroke-width="3.4"/>
${e('blue', 18.4, 31, -14)}${e('mint', 45.6, 31, 14)}${e('coral', 32, 26, 0)}
<path d="${bowl}" fill="${M.straw}"/>
<g clip-path="url(#nb)">${straw}<path d="M0,58 C16,66 48,66 64,56 L64,72 L0,72 Z" fill="${M.strawS}" opacity=".7"/></g>
<path d="${bowl}" fill="none" stroke="${M.strawLine}" stroke-width="4" ${R}/>
<path d="M4,40 C4,45 18,49 32,49 C46,49 60,45 60,40" fill="none" stroke="${M.strawLine}" stroke-width="7.6" ${R}/>
<path d="M4,40 C4,45 18,49 32,49 C46,49 60,45 60,40" fill="none" stroke="${M.straw}" stroke-width="4" ${R}/>
<path d="M4,40 C4,45 18,49 32,49 C46,49 60,45 60,40" fill="none" stroke="${M.strawL}" stroke-width="4" stroke-dasharray="3 3.6" ${R}/>
<path d="M10,52 C12,57 16,61 21,63" fill="none" stroke="${M.strawL}" stroke-width="2.2" ${R}/>`));
}

// Lily pad with a little flower (Frog Hop meter / button). 48x48 drawn 28.
{
  const a1 = rad(-72), a2 = rad(-40), cx = 24, cy = 27, r = 19.6;
  const pad = `M${cx},${cy} L${f1(cx + r * Math.cos(a2))},${f1(cy + r * Math.sin(a2))} A${r},${r} 0 1 1 ${f1(cx + r * Math.cos(a1))},${f1(cy + r * Math.sin(a1))} Z`;
  const veins = [-10, 30, 75, 120, 165, 215].map(d => `M${cx},${cy} L${f1(cx + (r - 4) * Math.cos(rad(d)))},${f1(cy + (r - 4) * Math.sin(rad(d)))}`).join(' ');
  const petals = [0, 60, 120, 180, 240, 300].map(d => `<ellipse cx="15" cy="13.4" rx="3.4" ry="6.4" transform="rotate(${d} 15 19)" fill="#ff9cc6" stroke="#a8336c" stroke-width="1.8"/>`).join('');
  write('lilypad.svg', svg(48, 48, `<defs><clipPath id="lp"><path d="${pad}"/></clipPath></defs>
<path d="${pad}" fill="#55b85c"/>
<g clip-path="url(#lp)"><path d="M0,34 C14,46 36,46 48,30 L48,48 L0,48 Z" fill="#3a9346"/></g>
<path d="${veins}" stroke="#8fd884" stroke-width="1.6" fill="none" ${R}/>
<path d="${pad}" fill="none" stroke="#1d5a2a" stroke-width="3.6" ${R}/>
${petals}
<circle cx="15" cy="19" r="3.6" fill="#ffd84a" stroke="#a8336c" stroke-width="1.4"/>
<circle cx="14" cy="18" r="1.2" fill="#fff6c4"/>`));
}

// Striped leaf windsock on a pole (pole at x≈6), pointing right. 64x48 drawn 46x34.
{
  const SOCK = 'M8,7 C26,9 44,12 60,14.6 C62,16 62,20 60,21.4 C44,24 26,27 8,29 Z';
  const bands = ['#5fbf4a', '#fff2cc', '#ff9a34', '#fff2cc', '#5fbf4a'];
  write('windsock.svg', svg(64, 48, `<defs><clipPath id="ws"><path d="${SOCK}"/></clipPath></defs>
<path d="${SOCK}" fill="#fff2cc"/>
<g clip-path="url(#ws)">${bands.map((c, i) => `<rect x="${8 + i * 10.6}" y="0" width="10.8" height="40" fill="${c}"/>`).join('')}
  <path d="M0,20 C24,22 44,21 64,18 L64,34 L0,34 Z" fill="#3a2a10" opacity=".16"/>
  <path d="M10,18 C26,18.4 44,18.2 60,18" fill="none" stroke="#2f7a2a" stroke-width="1.2" opacity=".55"/></g>
<path d="${SOCK}" fill="none" stroke="#4a3412" stroke-width="3" ${R}/>
<path d="M8.6,7.4 C9.6,14 9.6,22 8.6,28.6" fill="none" stroke="#4a3412" stroke-width="4.4" ${R}/>
<path d="M14,10.4 C24,11.6 32,12.8 40,14" fill="none" stroke="#fff" stroke-width="1.8" opacity=".75" ${R}/>
<path d="M6,4 L6,46" stroke="#4e2c16" stroke-width="5.4" ${R}/><path d="M6,4 L6,46" stroke="#b07446" stroke-width="2.4" ${R}/>
<circle cx="6" cy="4" r="3.2" fill="#ff9a34" stroke="#7c3105" stroke-width="1.8"/>`));
}

// Soft three-toed dino footprint pressed in the grass (perspective-squashed). 64x32 drawn 52x26.
write('footprint.svg', svg(64, 32, `<defs><filter id="fb" x="-20%" y="-30%" width="140%" height="160%"><feGaussianBlur stdDeviation=".7"/></filter></defs>
<g filter="url(#fb)">
  <g fill="#3b2f1a" opacity=".8">
    <ellipse cx="32" cy="22.4" rx="11" ry="6.4"/>
    <ellipse cx="32" cy="10.6" rx="5" ry="6.6"/>
    <ellipse cx="18.4" cy="14.2" rx="4.6" ry="6.4" transform="rotate(-56 18.4 14.2)"/>
    <ellipse cx="45.6" cy="14.2" rx="4.6" ry="6.4" transform="rotate(56 45.6 14.2)"/>
  </g>
  <g fill="#2a2012" opacity=".45">
    <ellipse cx="32" cy="24" rx="7" ry="3.6"/><ellipse cx="32" cy="11.6" rx="2.6" ry="3.6"/>
    <ellipse cx="19.6" cy="15" rx="2.4" ry="3.6" transform="rotate(-56 19.6 15)"/><ellipse cx="44.4" cy="15" rx="2.4" ry="3.6" transform="rotate(56 44.4 15)"/>
  </g>
</g>
<g fill="none" stroke="#e9f2c2" stroke-width="1.4" stroke-dasharray="2.4 2.6" opacity=".55" ${R}>
  <path d="M21.4,25.6 C24,29 40,29 42.6,25.6"/><path d="M28.4,5 C30.6,3.6 33.4,3.6 35.6,5"/><path d="M11.4,13 C12,10 14,8 16.6,7.6"/><path d="M47.4,7.6 C50,8 52,10 52.6,13"/>
</g>`));

/* ============================== ICON ============================== */
function inner(name, pre) {
  const s = fs.readFileSync(path.join(OUT, name + '.svg'), 'utf8');
  return s.replace(/^<svg[^>]*>\n?/, '').replace(/<\/svg>\s*$/, '')
    .replace(/id="(\w+)"/g, `id="${pre}_$1"`).replace(/url\(#(\w+)\)/g, `url(#${pre}_$1)`);
}
// Icon composition (art only): Pebble big, a smaller basket on his back (bottom on the flat back at y 43), a golden egg in it.
const IPX = 14, IPY = 50, IS = 1.72, REL = .66, BKS = IS * REL;
const BKX = IPX + (47 - 40 * REL) * IS, BKY = IPY + (43.5 - 56 * REL) * IS;
const RIMX = IPX + 47 * IS, RIMY = IPY + (43.5 - 42 * REL) * IS;
write('icon.svg', svg(256, 256, `<defs>
  <linearGradient id="isky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cdeeff"/><stop offset="1" stop-color="#fbe9f2"/></linearGradient>
  <clipPath id="ic"><circle cx="128" cy="128" r="114"/></clipPath>
</defs>
<circle cx="128" cy="128" r="124" fill="#2f6b2c"/>
<circle cx="128" cy="128" r="114" fill="url(#isky)"/>
<g clip-path="url(#ic)">
  <path d="M0,150 C50,136 90,146 128,142 C170,138 210,132 256,144 L256,256 L0,256 Z" fill="#cfe6a8"/>
  <path d="M0,196 C60,186 120,194 256,184 L256,256 L0,256 Z" fill="#b5d78c"/>
  <circle cx="200" cy="52" r="15" fill="#fff4b8" opacity=".95"/>
  <g transform="translate(${IPX},${IPY}) scale(${IS})">${inner('pebble_happy', 'ip')}</g>
  <g transform="translate(${f1(BKX)},${f1(BKY)}) scale(${BKS})">${inner('basket', 'ib')}</g>
  <g transform="translate(${f1(RIMX - 32 * 1.15)},${f1(RIMY - 12 - 33 * 1.15)}) scale(1.15)">${inner('egg_gold', 'ig')}</g>
  <g transform="translate(${f1(BKX)},${f1(BKY)}) scale(${BKS})">${inner('basket_front', 'if')}</g>
</g>
<circle cx="128" cy="128" r="118" fill="none" stroke="#ffffff" stroke-width="5" opacity=".95"/>
`));
console.log('wrote to', OUT);
