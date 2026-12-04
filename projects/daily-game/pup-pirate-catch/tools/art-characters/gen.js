// Generates the Rivet's Treasure Catch character + item SVGs (DESIGN.md §3, §4.1). 100% original hand-written artwork.
// Usage: node gen.js [outDir]
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2] || path.join(__dirname, '../../game/assets/default');
fs.mkdirSync(OUT, { recursive: true });
// remove leftovers from the snail scaffold, if any
for (const f of fs.readdirSync(OUT)) if (/^(shelly_|star_|thunder)|^(jar|rocket|windsock)\.svg$/.test(f)) fs.unlinkSync(path.join(OUT, f));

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

/* ============================== RIVET ============================== */
// Drawn at 0.8 (120x100 -> 96x80): a 3 px outline = 3.75 units.
const P = {
  cream: '#fbf4e3', creamShade: '#e3d3b4', creamLight: '#ffffff', creamLine: '#6f5d43',
  teal: '#2bb5ac', tealShade: '#1c8f88', tealLight: '#8fe6dd', tealLine: '#0f5853',
  ear: '#ff9a3d', earShade: '#e27424', earLight: '#ffd29e', earLine: '#93410f',
  band: '#e8424b', bandShade: '#c02b36', bandLine: '#781922', dot: '#fff4ea',
  eyeRing: '#1d3c66', eye: '#3aa6ff', eyeDeep: '#1f6fd6', eyeGlow: '#bfe6ff',
  metal: '#b9c6cf', metalLine: '#4a5965', metalLight: '#eef4f7', pad: '#3d4b57',
  strap: '#9b6534', strapLine: '#5a3716', buckle: '#f2c44a',
  nose: '#26344a', mouth: '#7a2b30', tongue: '#ff8b95', cheek: '#ff9aa6', star: '#ffd23f', starLine: '#a26a00',
};
const LW = 3.6;
// Body: rounded box, top flat at y=43 for x 34..70 (the basket rests there, its bottom at ≈ (54,43)).
const BODY = 'M34,43 L72,43 C81,43 86,49 86,57 L86,70 C86,76.5 81.5,80.5 75,80.5 L35,80.5 C28.5,80.5 24,76.5 24,70 L24,53 C24,47 28,43 34,43 Z';
const HEAD = 'M75,38 C75,25 84,17.5 96,17.5 C106.6,17.5 113.6,23.6 115.4,32.6 C118.4,35.6 119.2,41.6 118.4,46.4 C117.4,53.4 112,57.4 105.6,57.4 C102.6,58.4 99.4,58.8 96,58.8 C84,58.8 75,50.5 75,38 Z';
const EAR = 'M87,24 C80,29 76.6,40 78.6,49 C79.6,53.4 84.6,54 87,50.4 C90,45.6 91.4,35 90.4,26 Z';

function leg(cx, footY, far) {
  const top = 77, sTop = 81.6, sBot = footY - 4.4;
  const n = 3, step = (sBot - sTop) / n;
  let d = `M${cx},${sTop}`;
  for (let i = 0; i < n; i++) {
    const y0 = sTop + i * step;
    d += ` C${cx + 7.4},${f1(y0 + step * .1)} ${cx + 7.4},${f1(y0 + step * .62)} ${cx},${f1(y0 + step * .62)} C${cx - 7.4},${f1(y0 + step * .62)} ${cx - 7.4},${f1(y0 + step)} ${cx},${f1(y0 + step)}`;
  }
  const m = far ? P.tealShade : P.teal;
  return `<g>
  <path d="${d}" fill="none" stroke="${P.metalLine}" stroke-width="4.4" ${R}/>
  <path d="${d}" fill="none" stroke="${far ? '#a2b0ba' : P.metalLight}" stroke-width="2" ${R}/>
  <rect x="${cx - 5}" y="${top}" width="10" height="${sTop - top + 1}" rx="3.5" fill="${m}" stroke="${P.tealLine}" stroke-width="2.8"/>
  <rect x="${cx - 7}" y="${f1(footY - 5)}" width="14" height="5" rx="2.5" fill="${far ? '#2d3842' : P.pad}" stroke="${P.metalLine}" stroke-width="2.2"/>
  ${far ? '' : `<path d="M${cx - 4},${f1(footY - 3.6)} L${cx + 1},${f1(footY - 3.6)}" stroke="#7d8d99" stroke-width="1.4" ${R}/>`}
</g>`;
}
function tail(kind) {
  const T = { idle: 'M27,55 C21,53 17,48 16,42', happy: 'M27,53 C23,47 22,40 23,33', dizzy: 'M26,60 C20,62 16,66 15,71', hop: 'M27,55 C20,54 15,51 11,47' }[kind];
  const tip = T.split(' ').pop().split(',').map(Number);
  return `<path d="${T}" fill="none" stroke="${P.tealLine}" stroke-width="8.4" ${R}/>
<path d="${T}" fill="none" stroke="${P.teal}" stroke-width="4.4" ${R}/>
<circle cx="${tip[0]}" cy="${tip[1]}" r="5" fill="${P.ear}" stroke="${P.earLine}" stroke-width="2.6"/>
<circle cx="${tip[0] - 1.6}" cy="${tip[1] - 1.6}" r="1.4" fill="${P.earLight}"/>`;
}
function ear(rot, far) {
  if (far) return `<g transform="rotate(${rot} 92 23)"><path d="M93,22 C97,26 99,33 97.6,39 C96,42 93,41 92.4,37 Z" fill="${P.earShade}" stroke="${P.earLine}" stroke-width="2.8" ${R}/></g>`;
  return `<g transform="rotate(${rot} 87 25)">
  <path d="${EAR}" fill="${P.ear}" stroke="${P.earLine}" stroke-width="${LW}" ${R}/>
  <path d="M88.6,33 C89.4,40 88,46 85.6,50 C88,50 89.6,45 90.2,38 Z" fill="${P.earShade}"/>
  <path d="M83,31 C81.4,35 80.8,39 81.2,43" fill="none" stroke="${P.earLight}" stroke-width="2" ${R}/>
  <circle cx="87.4" cy="26.6" r="2.6" fill="${P.metal}" stroke="${P.metalLine}" stroke-width="1.6"/>
</g>`;
}
function eyes(kind) {
  const ring = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${P.eyeRing}"/>`;
  const led = (cx, cy, r) => `${ring(cx, cy, r)}<circle cx="${cx}" cy="${cy}" r="${f1(r - 1.9)}" fill="${P.eye}"/>
<path d="M${f1(cx - r + 2.4)},${f1(cy + 1.2)} C${f1(cx - r + 3.4)},${f1(cy + r - 2.2)} ${f1(cx + r - 3.4)},${f1(cy + r - 2.2)} ${f1(cx + r - 2.4)},${f1(cy + 1.2)} Z" fill="${P.eyeDeep}"/>
<circle cx="${f1(cx - r * .3)}" cy="${f1(cy - r * .32)}" r="${f1(r * .34)}" fill="#fff"/><circle cx="${f1(cx + r * .36)}" cy="${f1(cy + r * .3)}" r="${f1(r * .14)}" fill="#fff"/>`;
  if (kind === 'idle') return led(97, 35, 7.4) + led(109.4, 33.6, 5.4);
  if (kind === 'hop') return led(97, 35.6, 7.2) + led(109.4, 34, 5.2)
    + `<path d="M89.4,29.4 L104,31.4" stroke="${P.eyeRing}" stroke-width="2.8" ${R}/><path d="M105.4,30 L114,30.6" stroke="${P.eyeRing}" stroke-width="2.4" ${R}/>`
    + `<path d="M89,28 L104.6,30" stroke="${P.cream}" stroke-width="2.6" ${R}/>`;
  if (kind === 'happy') return [[97, 36, 6.2], [109.4, 34.4, 4.4]].map(([x, y, r]) =>
    `<path d="M${f1(x - r)},${f1(y + 1.6)} C${f1(x - r * .6)},${f1(y - r)} ${f1(x + r * .6)},${f1(y - r)} ${f1(x + r)},${f1(y + 1.6)}" fill="none" stroke="${P.eyeRing}" stroke-width="5.6" ${R}/>
<path d="M${f1(x - r)},${f1(y + 1.6)} C${f1(x - r * .6)},${f1(y - r)} ${f1(x + r * .6)},${f1(y - r)} ${f1(x + r)},${f1(y + 1.6)}" fill="none" stroke="${P.eye}" stroke-width="2.4" ${R}/>`).join('');
  // dizzy: swirls
  const swirl = (cx, cy, r) => {
    let d = '';
    for (let i = 0; i <= 40; i++) { const t = i / 40, a = t * 2.4 * 2 * Math.PI, rr = .6 + (r - .6) * t; d += (i ? ' L' : 'M') + f1(cx + rr * Math.cos(a)) + ',' + f1(cy + rr * Math.sin(a)); }
    return `${ring(cx, cy, r + 1.8)}<circle cx="${cx}" cy="${cy}" r="${r}" fill="${P.eyeGlow}"/><path d="${d}" fill="none" stroke="${P.eyeDeep}" stroke-width="1.6" ${R}/>`;
  };
  return swirl(97, 35, 5.6) + swirl(109.4, 33.6, 3.8);
}
function mouth(kind) {
  if (kind === 'happy') return `<path d="M103.4,51 C104.4,57.4 112.6,57.4 114,50.4 Z" fill="${P.mouth}" stroke="${P.mouth}" stroke-width="1.6" ${R}/>
<path d="M105.6,54.4 C107,56 110.6,56 112,54" fill="${P.tongue}"/>`;
  if (kind === 'dizzy') return `<path d="M103.6,53 C105,51.4 106.4,51.4 107.6,53 C108.8,54.6 110.2,54.6 111.6,53" fill="none" stroke="${P.mouth}" stroke-width="1.9" ${R}/>`;
  if (kind === 'hop') return `<path d="M104,52 C106.6,54.6 110.4,54.4 113,51.2" fill="none" stroke="${P.mouth}" stroke-width="2.2" ${R}/><path d="M112.2,50 L113.8,52.6" stroke="${P.mouth}" stroke-width="1.8" ${R}/>`;
  return `<path d="M104.6,52.2 C106.8,54.6 110.4,54.4 112.6,51.6" fill="none" stroke="${P.mouth}" stroke-width="2" ${R}/>`;
}
const dizzyStars = () => [[93, 8.6, 4.4, -10], [105, 4.8, 3.8, 14], [115.2, 9.4, 4, -4]].map(([x, y, r, a]) =>
  `<path d="${puffyStar(x, y, r, r * .5, 1, .6, -90 + a)}" fill="${P.star}" stroke="${P.starLine}" stroke-width="1.5" ${R}/>`).join('')
  + `<path d="M89,13.6 C97,16.6 108,16.4 118,13" fill="none" stroke="${P.star}" stroke-width="1.3" stroke-dasharray="1.6 2.6" opacity=".9" ${R}/>`;

function rivet(kind) {
  const footY = kind === 'hop' ? 98 : 94;
  const earRot = { idle: 0, happy: -14, dizzy: 22, hop: 58 }[kind];
  return `<defs><clipPath id="rvb"><path d="${BODY}"/></clipPath><clipPath id="rvh"><path d="${HEAD}"/></clipPath></defs>
${leg(46, footY, true)}${leg(83, footY, true)}
${tail(kind)}
${ear(earRot * .7, true)}
<path d="${BODY}" fill="${P.cream}"/>
<g clip-path="url(#rvb)">
  <path d="M20,72 C40,75.6 66,75.6 90,72 L90,84 L20,84 Z" fill="${P.creamShade}"/>
  <rect x="31" y="51" width="44" height="20" rx="7" fill="${P.teal}" stroke="${P.tealLine}" stroke-width="2.4"/>
  <path d="M32.4,64.6 C46,67 62,67 73.6,64.6 L73.6,66 C73.6,69 71.5,70 68,70 L38,70 C34.5,70 32.4,69 32.4,66 Z" fill="${P.tealShade}"/>
  <path d="M35,55 L42,55" stroke="${P.tealLight}" stroke-width="2" ${R}/>
  ${[[35.4, 61.4], [70.6, 55.4], [70.6, 66], [35.4, 66.4]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.7" fill="${P.metal}" stroke="${P.tealLine}" stroke-width="1"/>`).join('')}
  <rect x="49" y="40" width="8.4" height="44" fill="${P.strap}" stroke="${P.strapLine}" stroke-width="2"/>
  <rect x="48.4" y="57.4" width="9.6" height="7.6" rx="1.6" fill="none" stroke="${P.buckle}" stroke-width="2"/>
</g>
<path d="${BODY}" fill="none" stroke="${P.creamLine}" stroke-width="${LW}" ${R}/>
<path d="M28,62 L28,53 C28,49.6 30,47 33.6,46.8" fill="none" stroke="${P.creamLight}" stroke-width="2.4" ${R}/>
<path d="M73,46 C77,47 80,51 80,58" fill="none" stroke="${P.creamShade}" stroke-width="2" ${R}/>
${leg(36, footY, false)}${leg(73, footY, false)}
<path d="M76,47 C78,52 82,56 88,57.6 L89,49 C84,48 80,45 78,42 Z" fill="${P.teal}" stroke="${P.tealLine}" stroke-width="2.6" ${R}/>
<g transform="translate(94 40) scale(1.05) translate(-94 -40)">
<path d="${HEAD}" fill="${P.cream}"/>
<g clip-path="url(#rvh)">
  <path d="M70,48 C82,55 104,56 120,46 L120,62 L70,62 Z" fill="${P.creamShade}"/>
</g>
<path d="M103.6,42.6 C104.6,40.6 106.6,39.8 109,40" fill="none" stroke="${P.creamShade}" stroke-width="1.8" ${R}/>
<path d="${HEAD}" fill="none" stroke="${P.creamLine}" stroke-width="${LW}" ${R}/>
<ellipse cx="115.4" cy="42.6" rx="3.6" ry="2.8" fill="${P.nose}"/><circle cx="114.4" cy="41.6" r="1" fill="#fff"/>
${mouth(kind)}
<ellipse cx="${kind === 'dizzy' ? 99 : 99.6}" cy="46.6" rx="3.4" ry="2" fill="${P.cheek}" opacity="${kind === 'happy' ? .95 : .7}"/>
${eyes(kind)}
<path d="M77.4,31.6 C80,21.6 88,16.6 96,16.6 C105,16.6 112,21.6 115,29.6 C107,26 87,26.6 77.4,31.6 Z" fill="${P.band}" stroke="${P.bandLine}" stroke-width="3" ${R}/>
<path d="M80,28 C88,25.4 104,25 113,28" fill="none" stroke="${P.bandShade}" stroke-width="2.4" ${R}/>
<path d="M87,20.6 C90,19.2 93,18.8 96,18.8" fill="none" stroke="#ff9aa0" stroke-width="2" ${R}/>
${[[90, 23.6], [100, 21.4], [108.6, 24.2], [83.6, 26.4]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.4" fill="${P.dot}"/>`).join('')}
<path d="M78.6,30 C74,30 70.6,${kind === 'hop' ? 24 : 27} 68,${kind === 'hop' ? 22 : 25} C71,${kind === 'hop' ? 28 : 31} 74,33 78.6,32.4 Z" fill="${P.band}" stroke="${P.bandLine}" stroke-width="2.4" ${R}/>
<circle cx="78.6" cy="31" r="2.6" fill="${P.bandShade}" stroke="${P.bandLine}" stroke-width="2"/>
${ear(earRot, false)}
<path d="M78.6,42 C78.4,36 80,31.6 82,29.4" fill="none" stroke="${P.creamLight}" stroke-width="2.2" ${R}/>
</g>
${kind === 'dizzy' ? dizzyStars() : ''}`;
}
for (const k of ['idle', 'happy', 'dizzy', 'hop']) write(`rivet_${k}.svg`, svg(120, 100, rivet(k)));

/* ============================== BASKET ============================== */
// viewBox 80x60, drawn 64x48 (scale .8). Rim centre (40,14), bottom ≈ y 56 (rests on Rivet's back at sprite y 43).
const B = { base: '#d99c55', light: '#f4cd8c', dark: '#a96d2c', line: '#6b4012', inside: '#8a5525', insideDeep: '#61381a', rim: '#c4843a' };
const BODY_B = 'M6,14 C7,28 13,44 19,52 C22,56 30,57 40,57 C50,57 58,56 61,52 C67,44 73,28 74,14 Z';
function weave() {
  let s = '';
  for (let r = 0; r < 6; r++) {
    const y = 18 + r * 6.4, off = r % 2 ? 5 : 0;
    for (let x = -2 + off; x < 84; x += 10) {
      // rows bow down toward the middle (the front wall is round, seen slightly from above); strands alternate tone
      const cx = x + 4.6, k = 1 - Math.min(1, ((cx - 40) / 40) ** 2), yy = y + 3.2 * k, tilt = -(cx - 40) * .09;
      s += `<ellipse cx="${f1(cx)}" cy="${f1(yy + 2.7)}" rx="4.9" ry="2.6" transform="rotate(${f1(tilt)} ${f1(cx)} ${f1(yy + 2.7)})" fill="${(r + Math.round(x / 10)) % 2 ? B.light : '#e9b874'}" stroke="${B.dark}" stroke-width="1"/>`;
    }
  }
  return s;
}
const rimFront = 'M6,14 C6,20.4 22,23.4 40,23.4 C58,23.4 74,20.4 74,14';
const rimBack = 'M6,14 C6,7.6 22,5.4 40,5.4 C58,5.4 74,7.6 74,14';
const basketFront = (id) => `<defs><clipPath id="${id}"><path d="${BODY_B}"/></clipPath></defs>
<path d="${BODY_B}" fill="${B.base}"/>
<g clip-path="url(#${id})">${weave()}
  <path d="M54,14 C62,26 66,40 80,46 L80,60 L46,60 Z" fill="${B.dark}" opacity=".4"/>
  <path d="M0,12 C10,22 22,25 40,25.6 C58,25 70,22 80,12 L80,28 L0,28 Z" fill="${B.dark}" opacity=".3"/>
</g>
<path d="${BODY_B}" fill="none" stroke="${B.line}" stroke-width="3.6" ${R}/>
<path d="M12.4,26 C14,34 16.6,41 20,46" fill="none" stroke="#fff3d6" stroke-width="2.2" opacity=".85" ${R}/>
<path d="${rimFront}" fill="none" stroke="${B.line}" stroke-width="7.6" ${R}/>
<path d="${rimFront}" fill="none" stroke="${B.rim}" stroke-width="4.2" ${R}/>
<path d="${rimFront}" fill="none" stroke="${B.light}" stroke-width="4.2" stroke-dasharray="2.8 3.2" ${R}/>`;
write('basket.svg', svg(80, 60, `<ellipse cx="40" cy="14" rx="34" ry="8.6" fill="${B.inside}"/>
<ellipse cx="40" cy="16.4" rx="27" ry="5.2" fill="${B.insideDeep}"/>
<path d="${rimBack}" fill="none" stroke="${B.line}" stroke-width="7.6" ${R}/>
<path d="${rimBack}" fill="none" stroke="${B.rim}" stroke-width="4.2" ${R}/>
<path d="${rimBack}" fill="none" stroke="${B.light}" stroke-width="4.2" stroke-dasharray="2.8 3.2" ${R}/>
${basketFront('bk')}`));
write('basket_front.svg', svg(80, 60, basketFront('bf')));

/* ============================== COINS ============================== */
// 48x48 drawn 32 (scale .667): outline 3 px = 4.5 units.
const COIN = {
  silver: { fill: '#dfe6ec', shade: '#aebbc7', face: '#cfd8e1', light: '#ffffff', line: '#46576a', emb: '#5d7186' },
  copper: { fill: '#ee9a5e', shade: '#c86c35', face: '#e0874c', light: '#ffd9b8', line: '#6e3214', emb: '#8a3f18' },
  green: { fill: '#4fcf9b', shade: '#27a274', face: '#40bd8b', light: '#c8f7e3', line: '#0f5a40', emb: '#13694b' },
};
const EMB = {
  // anchor
  silver: c => `<g fill="none" stroke-width="3.2" ${R}>
  ${['light', 'emb'].map((k, i) => `<g stroke="${c[k]}" transform="translate(${i ? 0 : .9},${i ? 0 : .9})">
  <circle cx="24" cy="13.2" r="2.6"/><path d="M24,15.8 L24,34.4 M18.6,19.6 L29.4,19.6 M15,27.6 C16,33.6 20,35 24,35 C28,35 32,33.6 33,27.6 M13.4,29.6 L15,27.4 L17.6,28.8 M34.6,29.6 L33,27.4 L30.4,28.8"/></g>`).join('')}</g>`,
  // scallop shell
  copper: c => {
    const fan = 'M24,34.6 L15,24 C14,17 18.6,12.6 24,12.6 C29.4,12.6 34,17 33,24 Z';
    return `<path d="${fan}" fill="${c.light}" opacity=".55" transform="translate(.8,.8)"/>
<path d="${fan}" fill="${c.fill}" stroke="${c.emb}" stroke-width="2.6" ${R}/>
<path d="M24,33 L24,14.4 M24,33 L19.2,15.8 M24,33 L28.8,15.8 M24,33 L16,20.4 M24,33 L32,20.4" stroke="${c.emb}" stroke-width="1.6" ${R}/>
<path d="M20.4,35.8 L27.6,35.8" stroke="${c.emb}" stroke-width="2.6" ${R}/>`;
  },
  // waves
  green: c => ['light', 'emb'].map((k, i) => `<g stroke="${c[k]}" fill="none" stroke-width="3.2" ${R} transform="translate(${i ? 0 : .9},${i ? 0 : .9})">
  <path d="M13,20 C15.6,16.4 18.4,16.4 21,20 C23.6,23.6 26.4,23.6 29,20 C31.6,16.4 34.4,16.4 35,18"/>
  <path d="M13,29 C15.6,25.4 18.4,25.4 21,29 C23.6,32.6 26.4,32.6 29,29 C31.6,25.4 34.4,25.4 35,27"/></g>`).join(''),
};
function coin(k) {
  const c = COIN[k];
  return `<circle cx="24" cy="24" r="21" fill="${c.fill}"/>
<path d="M45,24 A21,21 0 0 1 3,24 C10,33 38,33 45,24 Z" fill="${c.shade}"/>
<circle cx="24" cy="24" r="15" fill="${c.face}" stroke="${c.shade}" stroke-width="2.4"/>
<circle cx="24" cy="24" r="21" fill="none" stroke="${c.line}" stroke-width="4.2"/>
${EMB[k](c)}
<path d="M9.6,18 C11,13.4 14.4,9.8 19,8.4" fill="none" stroke="${c.light}" stroke-width="3" ${R}/>`;
}
for (const k of Object.keys(COIN)) write(`coin_${k}.svg`, svg(48, 48, coin(k)));
// Gold doubloon: 64x64 drawn 44 (scale .69): outline 3 px = 4.4 units.
const GOLD = { fill: '#ffc727', shade: '#e08f00', face: '#ffb714', light: '#fff6c4', line: '#7a4100', emb: '#a85d00' };
write('coin_gold.svg', svg(64, 64, `<defs><radialGradient id="gh"><stop offset=".6" stop-color="#fffbe6" stop-opacity=".95"/><stop offset=".82" stop-color="#ffeaa0" stop-opacity=".6"/><stop offset="1" stop-color="#ffe08a" stop-opacity="0"/></radialGradient></defs>
<circle cx="32" cy="32" r="31.6" fill="url(#gh)"/>
<circle cx="32" cy="32" r="27.4" fill="none" stroke="#ffffff" stroke-width="3" opacity=".95"/>
<circle cx="32" cy="32" r="22.6" fill="${GOLD.fill}"/>
<path d="M54.6,32 A22.6,22.6 0 0 1 9.4,32 C17,42 47,42 54.6,32 Z" fill="${GOLD.shade}"/>
<circle cx="32" cy="32" r="16.6" fill="${GOLD.face}" stroke="${GOLD.shade}" stroke-width="2.4"/>
${Array.from({ length: 16 }, (_, i) => { const a = rad(i * 22.5); return `<circle cx="${f1(32 + 19.6 * Math.cos(a))}" cy="${f1(32 + 19.6 * Math.sin(a))}" r=".9" fill="${GOLD.light}" opacity=".9"/>`; }).join('')}
<circle cx="32" cy="32" r="22.6" fill="none" stroke="${GOLD.line}" stroke-width="4.4"/>
<path d="${puffyStar(32.8, 33.4, 12.4, 5.6, 2, 1.2)}" fill="${GOLD.light}" opacity=".7"/>
<path d="${puffyStar(32, 32.6, 12.4, 5.6, 2, 1.2)}" fill="#ffe070" stroke="${GOLD.emb}" stroke-width="2.2" ${R}/>
<path d="M15.6,24 C17.6,18.6 22,14.4 27.4,13" fill="none" stroke="${GOLD.light}" stroke-width="3.2" ${R}/>
${sparkle(8.4, 8.4, 6, '#ffffff', '#c7861a', 1.2)}${sparkle(56, 9, 4.6, '#ffffff', '#c7861a', 1.1)}${sparkle(56.4, 55.4, 5.4, '#ffffff', '#c7861a', 1.1)}${sparkle(7.6, 55.6, 4.2, '#ffffff', '#c7861a', 1.1)}`));

/* ============================== COCONUT ============================== */
// 64x56 drawn 46x40 (scale .72): outline 3 px = 4.2 units. Centre (32,28).
const CO = { fill: '#8f5d36', shade: '#6d4325', light: '#c08a58', line: '#3e2513', fibre: '#5a3720', eye: '#3a2212' };
function coconut(id, rot) {
  let fib = '';
  for (let i = 0; i < 44; i++) {
    const a = rad(i * 137.5), r = 3 + (i * 7.3 % 21);
    const x = 32 + r * Math.cos(a) * 1.05, y = 28 + r * Math.sin(a) * .9;
    const t = Math.atan2(y - 28, x - 32) + Math.PI / 2 + (i % 3 - 1) * .4;
    fib += `M${f1(x - 1.5 * Math.cos(t))},${f1(y - 1.5 * Math.sin(t))} L${f1(x + 1.5 * Math.cos(t))},${f1(y + 1.5 * Math.sin(t))} `;
  }
  return `<defs><clipPath id="${id}"><ellipse cx="32" cy="28" rx="26" ry="23"/></clipPath></defs>
<ellipse cx="32" cy="28" rx="26" ry="23" fill="${CO.fill}"/>
<g clip-path="url(#${id})">
  <path d="M0,34 C14,44 44,46 64,30 L64,56 L0,56 Z" fill="${CO.shade}"/>
  <g transform="rotate(${rot} 32 28)">
    <path d="${fib}" stroke="${CO.fibre}" stroke-width="1.5" opacity=".8" ${R}/>
    <ellipse cx="32" cy="12.6" rx="9" ry="4.6" fill="${CO.light}" opacity=".45"/>
    <circle cx="27.6" cy="10.4" r="2.2" fill="${CO.eye}"/><circle cx="36.4" cy="10.4" r="2.2" fill="${CO.eye}"/><circle cx="32" cy="15" r="2" fill="${CO.eye}"/>
  </g>
</g>
<ellipse cx="32" cy="28" rx="26" ry="23" fill="none" stroke="${CO.line}" stroke-width="4.2"/>
<path d="M14,22 C16,15 22,10.6 29,9.4" fill="none" stroke="${CO.light}" stroke-width="3.4" ${R}/>
<circle cx="13.4" cy="27.6" r="1.6" fill="${CO.light}"/>`;
}
write('coconut.svg', svg(64, 56, coconut('cn1', 0)));
write('coconut_2.svg', svg(64, 56, coconut('cn2', 120)));

/* ============================== SHIP ============================== */
// 240x200 drawn 180x150 (scale .75): outline 3 px = 4 units. Waterline centre (120,160). Faces right.
// Cannon: barrel from (159.7,91.9) at 35° up -> muzzle (181,77).
const SH = {
  wood: '#b07446', woodShade: '#8a5733', woodLight: '#d39b6a', woodLine: '#4e2c16', plank: '#8f5c36',
  trim: '#e2b64e', trimLine: '#7d5a12', sail: '#f6ecd4', sailShade: '#e0cfa9', sailLine: '#7e6a48',
  mast: '#9a6a40', glass: '#a9dcef', glassLine: '#3c5a6a', iron: '#56606b', ironLight: '#9aa6b1', ironLine: '#23292f',
  flag: '#2e8fb8', flagLine: '#1a4f66', sun: '#ffd54a', sunLine: '#a37200', monkey: '#9b6a3e', monkeyFace: '#f2d3a8',
};
const HULL = 'M24,84 L52,90 C80,98 120,100 150,94 C170,90 196,84 216,74 C214,104 206,128 190,150 C176,170 150,188 120,190 C88,190 62,178 46,156 C34,138 26,114 24,84 Z';
const MUZ = [181, 77], CAN_A = -35, CAN_L = 26;
const CB = [f1(MUZ[0] - CAN_L * Math.cos(rad(35))), f1(MUZ[1] + CAN_L * Math.sin(rad(35)))];
function ship(fire) {
  const cannon = `<g transform="translate(${CB[0]},${CB[1]}) rotate(${CAN_A})">
  <path d="M-4,-6.6 L${CAN_L - 3},-5 L${CAN_L - 3},5 L-4,6.6 Z" fill="${SH.iron}" stroke="${SH.ironLine}" stroke-width="3" ${R}/>
  <rect x="${CAN_L - 4}" y="-6.8" width="5" height="13.6" rx="2.2" fill="${SH.iron}" stroke="${SH.ironLine}" stroke-width="2.6"/>
  <path d="M2,-3 L${CAN_L - 6},-2.4" stroke="${SH.ironLight}" stroke-width="2" ${R}/>
  ${fire ? `<ellipse cx="${CAN_L + 1}" cy="0" rx="1.8" ry="4.4" fill="#ffe680"/>` : `<ellipse cx="${CAN_L + 1}" cy="0" rx="1.6" ry="4" fill="${SH.ironLine}"/>`}
</g>
<circle cx="159" cy="93" r="9" fill="${SH.woodShade}" stroke="${SH.woodLine}" stroke-width="3"/>
<circle cx="159" cy="93" r="5.4" fill="${SH.iron}" stroke="${SH.ironLine}" stroke-width="2"/>`;
  const puff = fire ? `<g>
  <circle cx="196" cy="64" r="15" fill="#fff6dc" opacity=".55"/>
  ${sparkle(185, 74, 12, '#fff3a8', '#e08a00', 1.6)}
  <circle cx="194" cy="66" r="9" fill="#fffdf4" stroke="#d6c7a8" stroke-width="2.2"/><circle cx="204" cy="58" r="7.4" fill="#fffdf4" stroke="#d6c7a8" stroke-width="2.2"/>
  <circle cx="190" cy="56" r="6" fill="#fffdf4" stroke="#d6c7a8" stroke-width="2.2"/><circle cx="212" cy="50" r="5" fill="#fffdf4" stroke="#d6c7a8" stroke-width="2"/>
  <circle cx="194" cy="66" r="8" fill="#fffdf4"/><circle cx="204" cy="58" r="6.4" fill="#fffdf4"/><circle cx="190" cy="56" r="5" fill="#fffdf4"/>
  <circle cx="186" cy="73" r="5" fill="#ffe680"/><circle cx="186" cy="73" r="2.6" fill="#ffffff"/>
</g>` : '';
  const sun = (cx, cy) => `<circle cx="${cx}" cy="${cy}" r="5" fill="${SH.sun}" stroke="${SH.sunLine}" stroke-width="1.6"/>
${Array.from({ length: 8 }, (_, i) => { const a = rad(i * 45); return `<path d="M${f1(cx + 6.6 * Math.cos(a))},${f1(cy + 6.6 * Math.sin(a))} L${f1(cx + 8.6 * Math.cos(a))},${f1(cy + 8.6 * Math.sin(a))}" stroke="${SH.sun}" stroke-width="1.6" ${R}/>`; }).join('')}
<circle cx="${cx - 1.8}" cy="${cy - .8}" r=".8" fill="${SH.sunLine}"/><circle cx="${cx + 1.8}" cy="${cy - .8}" r=".8" fill="${SH.sunLine}"/>
<path d="M${cx - 2},${cy + 1.4} C${cx - 1},${cy + 3} ${cx + 1},${cy + 3} ${cx + 2},${cy + 1.4}" fill="none" stroke="${SH.sunLine}" stroke-width="1.1" ${R}/>`;
  return `<defs><clipPath id="hc"><path d="${HULL}"/></clipPath></defs>
<!-- masts -->
<path d="M106,96 L106,14 M156,92 L156,40" stroke="${SH.woodLine}" stroke-width="7" ${R}/>
<path d="M106,96 L106,14 M156,92 L156,40" stroke="${SH.mast}" stroke-width="3.4" ${R}/>
<!-- flag: a smiling sun -->
<path d="M106,15 C114,12 122,17 132,14 L132,32 C122,35 114,30 106,33 Z" fill="${SH.flag}" stroke="${SH.flagLine}" stroke-width="2.6" ${R}/>
${sun(119, 23.4)}
<!-- crow's nest + monkey -->
<circle cx="99.4" cy="35" r="5.4" fill="${SH.monkey}" stroke="${SH.woodLine}" stroke-width="2"/>
<circle cx="94.6" cy="33" r="2.2" fill="${SH.monkey}" stroke="${SH.woodLine}" stroke-width="1.4"/>
<ellipse cx="100.4" cy="36.4" rx="3.4" ry="2.8" fill="${SH.monkeyFace}"/>
<circle cx="99.4" cy="35.2" r=".8" fill="${SH.woodLine}"/><circle cx="102" cy="35.2" r=".8" fill="${SH.woodLine}"/>
<path d="M99.6,37.8 C100.4,38.6 101.6,38.6 102.2,37.6" fill="none" stroke="${SH.woodLine}" stroke-width=".9" ${R}/>
<path d="M94,38 L118,38 L116,46 L96,46 Z" fill="${SH.wood}" stroke="${SH.woodLine}" stroke-width="2.6" ${R}/>
<path d="M95,41 L117,41" stroke="${SH.trim}" stroke-width="1.6"/>
<!-- sails -->
<path d="M80,50 C96,46 116,46 132,50 C138,62 138,80 132,90 C116,86 96,86 80,90 C86,78 86,62 80,50 Z" fill="${SH.sail}" stroke="${SH.sailLine}" stroke-width="3" ${R}/>
<path d="M132,50 C138,62 138,80 132,90 C126,86 120,86 116,86 C123,76 124,62 120,48 Z" fill="${SH.sailShade}"/>
<path d="M88,56 C90,62 90,70 88,76" fill="none" stroke="#fffaf0" stroke-width="2.4" ${R}/>
<path d="M80,50 C96,46 116,46 132,50 C138,62 138,80 132,90 C116,86 96,86 80,90 C86,78 86,62 80,50 Z" fill="none" stroke="${SH.sailLine}" stroke-width="3" ${R}/>
<path d="M96,66 C98,62 104,62 106,66 C108,62 114,62 116,66 C116,72 106,76 106,78 C106,76 96,72 96,66 Z" fill="${SH.flag}" opacity=".55"/>
<path d="M142,48 C152,46 164,46 174,48 C178,58 178,68 174,76 C164,74 152,74 142,76 C146,66 146,58 142,48 Z" fill="${SH.sail}" stroke="${SH.sailLine}" stroke-width="3" ${R}/>
<path d="M174,48 C178,58 178,68 174,76 C170,74 166,74 162,74 C166,66 166,56 164,47 Z" fill="${SH.sailShade}"/>
<path d="M174,48 C178,58 178,68 174,76" fill="none" stroke="${SH.sailLine}" stroke-width="3" ${R}/>
<path d="M80,50 L132,50 M80,90 L132,90 M142,48 L174,48 M142,76 L174,76" stroke="${SH.woodLine}" stroke-width="2.4" ${R}/>
<!-- bowsprit + rigging -->
<path d="M200,80 L234,62" stroke="${SH.woodLine}" stroke-width="6" ${R}/><path d="M200,80 L234,62" stroke="${SH.mast}" stroke-width="2.8" ${R}/>
<path d="M156,42 L232,63 M106,16 L56,80" stroke="${SH.sailLine}" stroke-width="1.4" opacity=".8" ${R}/>
<!-- stern castle -->
<path d="M24,84 L22,66 C22,63 24,62 27,62 L58,62 C61,62 62,64 62,67 L62,92 Z" fill="${SH.wood}" stroke="${SH.woodLine}" stroke-width="4" ${R}/>
<path d="M20,62 L64,62" stroke="${SH.trimLine}" stroke-width="6" ${R}/><path d="M20,62 L64,62" stroke="${SH.trim}" stroke-width="3" ${R}/>
<rect x="30" y="68" width="9" height="11" rx="4" fill="${SH.glass}" stroke="${SH.woodLine}" stroke-width="2.2"/>
<rect x="45" y="68" width="9" height="11" rx="4" fill="${SH.glass}" stroke="${SH.woodLine}" stroke-width="2.2"/>
<path d="M150,90 C152,86 156,84 162,82" stroke="none"/>
<!-- hull -->
<path d="${HULL}" fill="${SH.wood}"/>
<g clip-path="url(#hc)">
  ${[106, 120, 134, 148, 166, 180].map(y => `<path d="M0,${y} C60,${y + 10} 160,${y + 6} 240,${y - 16}" fill="none" stroke="${SH.plank}" stroke-width="1.8"/>`).join('')}
  <path d="M0,140 C60,156 170,156 240,120 L240,200 L0,200 Z" fill="${SH.woodShade}"/>
  <path d="M0,156 C60,166 180,166 240,140 L240,200 L0,200 Z" fill="#6b4126" opacity=".55"/>
  <path d="M20,88 C70,102 160,100 230,74" fill="none" stroke="${SH.trimLine}" stroke-width="9"/>
  <path d="M20,88 C70,102 160,100 230,74" fill="none" stroke="${SH.trim}" stroke-width="5"/>
  <path d="M34,118 C34,108 40,102 46,100" fill="none" stroke="${SH.woodLight}" stroke-width="3" ${R}/>
</g>
<path d="${HULL}" fill="none" stroke="${SH.woodLine}" stroke-width="4" ${R}/>
${[[66, 120], [94, 124], [122, 124]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7.6" fill="${SH.trim}" stroke="${SH.woodLine}" stroke-width="2.6"/><circle cx="${x}" cy="${y}" r="4.4" fill="${SH.glass}" stroke="${SH.glassLine}" stroke-width="1.4"/><circle cx="${x - 1.4}" cy="${y - 1.4}" r="1.3" fill="#fff"/>`).join('')}
<path d="M210,76 C214,74 218,70 220,66" fill="none" stroke="${SH.trim}" stroke-width="3" ${R}/>
${cannon}
${puff}`;
}
write('ship.svg', svg(240, 200, ship(false)));
write('ship_fire.svg', svg(240, 200, ship(true)));

/* ============================== HUD ============================== */
const HEART = 'M24,42 C14,35 5,28 5,18 C5,11 10,6.5 16,6.5 C20,6.5 22.6,8.6 24,11.4 C25.4,8.6 28,6.5 32,6.5 C38,6.5 43,11 43,18 C43,28 34,35 24,42 Z';
write('heart_full.svg', svg(48, 48, `<path d="${HEART}" fill="#ff5a6e"/>
<path d="M6,22 C9,30 18,36 24,40 C30,36 39,30 42,22 C38,29 31,33 24,36 C17,33 10,29 6,22 Z" fill="#e0384f"/>
<path d="${HEART}" fill="none" stroke="#8a1a33" stroke-width="4.6" ${R}/>
<path d="M11,15 C12,12 14,10.6 17,10.4" fill="none" stroke="#fff" stroke-width="3.4" opacity=".95" ${R}/>
<circle cx="11" cy="19.6" r="1.8" fill="#fff" opacity=".9"/>`));
write('heart_empty.svg', svg(48, 48, `<path d="${HEART}" fill="#ffffff" fill-opacity=".3" stroke="#5a4660" stroke-width="4.6" ${R}/>
<path d="M24,36 C16,30.6 10,25.6 10,18.6 C10,14 12.8,11.4 16.2,11.4 C19.6,11.4 21.6,13.6 24,17 C26.4,13.6 28.4,11.4 31.8,11.4 C35.2,11.4 38,14 38,18.6 C38,25.6 32,30.6 24,36 Z" fill="none" stroke="#f2e6ee" stroke-width="2" stroke-dasharray="2.4 3" opacity=".9" ${R}/>`));

// Open treasure chest, front view. 64x72 drawn 46x52 (scale .72): outline 4.2 units.
const CH = { wood: '#b46a36', shade: '#8c4c22', light: '#dc9a60', line: '#55290d', band: '#e2b44a', bandLine: '#7a560c', inside: '#4a2410' };
write('chest.svg', svg(64, 72, `<path d="M8,30 L10,10 C10.6,6 13,4 17,4 L47,4 C51,4 53.4,6 54,10 L56,30 Z" fill="${CH.wood}" stroke="${CH.line}" stroke-width="4" ${R}/>
<path d="M13,27 L14.4,12 C14.8,10 16,9 18,9 L46,9 C48,9 49.2,10 49.6,12 L51,27 Z" fill="${CH.inside}"/>
<path d="M30,4 L30,10 M34,4 L34,10" stroke="${CH.bandLine}" stroke-width="1.6"/>
<path d="M8,32 C16,24 48,24 56,32 Z" fill="${CH.inside}"/>
${[[20, 27, '#dfe6ec', '#46576a'], [44, 27, '#ee9a5e', '#6e3214'], [32, 25, '#ffc727', '#7a4100'], [26, 30, '#4fcf9b', '#0f5a40'], [38, 30, '#ffc727', '#7a4100']].map(([x, y, f, l]) => `<ellipse cx="${x}" cy="${y}" rx="6.4" ry="4.4" fill="${f}" stroke="${l}" stroke-width="2"/>`).join('')}
${sparkle(32, 18, 4.2, '#ffffff', '#c7861a', 1)}
<path d="M6,32 L58,32 L58,62 C58,66 55,68 51,68 L13,68 C9,68 6,66 6,62 Z" fill="${CH.wood}"/>
<path d="M6,54 L58,54 L58,62 C58,66 55,68 51,68 L13,68 C9,68 6,66 6,62 Z" fill="${CH.shade}"/>
<path d="M6,32 L58,32 L58,62 C58,66 55,68 51,68 L13,68 C9,68 6,66 6,62 Z" fill="none" stroke="${CH.line}" stroke-width="4.2" ${R}/>
<path d="M17,32 L17,67 M47,32 L47,67" stroke="${CH.bandLine}" stroke-width="7"/><path d="M17,33 L17,66 M47,33 L47,66" stroke="${CH.band}" stroke-width="4"/>
<path d="M5,33 L59,33" stroke="${CH.bandLine}" stroke-width="6" ${R}/><path d="M6,33 L58,33" stroke="${CH.band}" stroke-width="3" ${R}/>
<rect x="25" y="38" width="14" height="15" rx="4" fill="${CH.band}" stroke="${CH.bandLine}" stroke-width="2.4"/>
<circle cx="32" cy="44" r="2.4" fill="${CH.line}"/><path d="M32,45 L32,49.4" stroke="${CH.line}" stroke-width="2.2" ${R}/>
<path d="M10,40 L10,50" stroke="${CH.light}" stroke-width="2.4" ${R}/>`));

// Coil spring with a paw-print cap (Spring Hop meter / button).
let coil = 'M24,40';
for (let i = 0; i < 4; i++) { const y = 40 - i * 6; coil += ` C33,${y} 33,${y - 3} 24,${y - 3} C15,${y - 3} 15,${y - 6} 24,${y - 6}`; }
write('spring.svg', svg(48, 48, `<ellipse cx="24" cy="42" rx="12" ry="3.6" fill="#3d4b57" stroke="#232c34" stroke-width="2.6"/>
<path d="${coil}" fill="none" stroke="#1f5a56" stroke-width="7" ${R}/>
<path d="${coil}" fill="none" stroke="#2bb5ac" stroke-width="3.6" ${R}/>
<path d="M19,34 C19.6,33 20.6,32.6 21.6,32.6 M19,28 C19.6,27 20.6,26.6 21.6,26.6" stroke="#bff3ec" stroke-width="1.6" ${R}/>
<ellipse cx="24" cy="14" rx="13" ry="8.4" fill="#ff9a3d" stroke="#93410f" stroke-width="3" />
<path d="M12,16 C16,21 32,21 36,16 C34,20.4 29,22 24,22 C19,22 14,20.4 12,16 Z" fill="#e27424"/>
<ellipse cx="24" cy="16" rx="4" ry="3" fill="#fff4ea"/>
<circle cx="18.4" cy="11" r="1.8" fill="#fff4ea"/><circle cx="22.2" cy="9" r="1.8" fill="#fff4ea"/><circle cx="25.8" cy="9" r="1.8" fill="#fff4ea"/><circle cx="29.6" cy="11" r="1.8" fill="#fff4ea"/>`));

// Striped pirate pennant on a pole (pole at x~6), pointing right. 64x48 drawn 46x34.
const PEN = 'M8,6 C26,9 44,13 60,17 C44,21 26,25 8,28 Z';
write('pennant.svg', svg(64, 48, `<defs><clipPath id="pc"><path d="${PEN}"/></clipPath></defs>
<path d="${PEN}" fill="#fff4e0"/>
<g clip-path="url(#pc)">${[0, 1, 2].map(i => `<rect x="0" y="${6 + i * 9}" width="64" height="4.5" fill="#e8424b"/>`).join('')}
  <path d="M0,20 C24,22 44,20 64,17 L64,34 L0,34 Z" fill="#5a1a22" opacity=".18"/></g>
<path d="${PEN}" fill="none" stroke="#781922" stroke-width="3" ${R}/>
<path d="M12,10 C22,11.6 30,13 38,14.4" fill="none" stroke="#fff" stroke-width="1.8" opacity=".75" ${R}/>
<path d="M6,4 L6,46" stroke="#4e2c16" stroke-width="5.4" ${R}/><path d="M6,4 L6,46" stroke="#b07446" stroke-width="2.4" ${R}/>
<circle cx="6" cy="4" r="3.2" fill="#e2b64e" stroke="#7d5a12" stroke-width="1.8"/>`));

// Treasure-map X lying on the sand, perspective-squashed, dashed rust strokes.
write('xmark.svg', svg(64, 32, `<g opacity=".9">
<path d="M10,6 L54,26 M54,6 L10,26" stroke="#f6e3b8" stroke-width="8" opacity=".55" ${R}/>
<path d="M10,6 L54,26 M54,6 L10,26" stroke="#b4482a" stroke-width="5" stroke-dasharray="7 4.4" ${R}/>
<ellipse cx="32" cy="16" rx="3.4" ry="2.2" fill="#b4482a"/>
</g>`));

/* ============================== ICON ============================== */
function inner(name, pre) {
  const s = fs.readFileSync(path.join(OUT, name + '.svg'), 'utf8');
  return s.replace(/^<svg[^>]*>\n?/, '').replace(/<\/svg>\s*$/, '')
    .replace(/id="(\w+)"/g, `id="${pre}_$1"`).replace(/url\(#(\w+)\)/g, `url(#${pre}_$1)`);
}
// Rivet sprite units == basket units; basket viewBox (40,14) sits at sprite (53.75, 0.5) -> offset (13.75, -13.5).
// Icon composition (art only, not the in-game anchor): face close-up, a smaller basket on the back, a big doubloon popping out.
const IS = 2.3, IX = -45.8, IY = 46;
write('icon.svg', svg(256, 256, `<defs>
  <linearGradient id="isky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bff0ff"/><stop offset="1" stop-color="#7fd8ec"/></linearGradient>
  <clipPath id="ic"><circle cx="128" cy="128" r="114"/></clipPath>
</defs>
<circle cx="128" cy="128" r="124" fill="#0f5853"/>
<circle cx="128" cy="128" r="114" fill="url(#isky)"/>
<g clip-path="url(#ic)">
  <rect x="0" y="128" width="256" height="130" fill="#26b3b5"/>
  <path d="M0,128 C40,122 80,134 128,128 C176,122 216,134 256,128" fill="none" stroke="#d9fbff" stroke-width="4" ${R}/>
  <path d="M206,128 L214,104 L214,128 Z" fill="#fff6e0" stroke="#4e6e7a" stroke-width="2" ${R}/><path d="M202,128 L226,128 L221,134 L207,134 Z" fill="#8a5733"/>
  <circle cx="196" cy="46" r="16" fill="#fff1a8" opacity=".9"/>
  <g transform="translate(${IX},${IY}) scale(${IS})">${inner('rivet_happy', 'ir')}</g>
  <g transform="translate(18.4,60.9) scale(1.5)">${inner('basket', 'ib')}</g>
  <g transform="translate(43.2,32) scale(1.1)">${inner('coin_gold', 'ig')}</g>
  <g transform="translate(18.4,60.9) scale(1.5)">${inner('basket_front', 'if')}</g>
</g>
<circle cx="128" cy="128" r="118" fill="none" stroke="#ffffff" stroke-width="5" opacity=".95"/>
`));
console.log('wrote to', OUT);
