// Mumu's Cloud Puzzle: RAINBOW CLOUD LAND environment + particle art generator (100 % original, hand-laid flat SVG).
// Writes game/assets/default/env/{far,mid,ground,tree}_{sunny,breezy,rain,rainbow}.svg,
// env/{sun,cloud_a,cloud_b,cloud_rain,rainbow,windmill_wheel}.svg and game/assets/default/particles/{sparkle,mote,leaf_a,
// leaf_b,fluff,hay,rain,splash,droplet,star,confetti_a,confetti_b,dot,dust,petal}.svg.        (DESIGN §C.1, §C.4, §C.5, §3)
// Usage: node tools/art_env.js        Preview scenes + seam proof + recipe: node tools/env_scenes.js
//
// Tiling: every layer is 1200 wide. Periodic things use periods that divide 1200, and every prop that crosses x = 0 / 1200
// is drawn twice (x and x ∓ 1200), so both edges match pixel for pixel (see docs/art/env_seams.png).
// Colour rule: calm, light, pastel cloud kingdom; no saturated answer hue (red/blue/yellow/green/orange/purple/pink)
// anywhere in the scenery — the bright puzzle pieces must pop in front of it. Cloud white is always shaded with soft lilac
// (#E9E1EE / #D9D0E6) and outlined in a muted lilac-grey so white UI, the board's cloud frame and white sticker borders
// never vanish into it.
//
// Layer anchors (env_scenes.js envLayout() has the screen maths; the anchor numbers are unchanged from the farm):
//   far    0 0 1200 720 : transparent sky; HORIZON = 560 (render: → L.horizonY) = the foot of the cloud mountains. Above it:
//                         a hazy back range of big cumulus CLOUD MOUNTAINS (cream / lilac / peach), small FLOATING ISLANDS
//                         (grassy tops, round trees, taupe rocky undersides), two tiny far hot-air balloons, a nearer cloud
//                         range and, mid-tile (so a mirrored neighbour tile never shows a second one beside it), the CLOUD
//                         CASTLE (x 486…720, cream towers, lilac-grey roofs #B8AFCB, round windows that glow warm in the rain)
//                         standing on a cloud. Its tallest tower (x 636) carries a pole whose tip is WINDMILL (636, 432):
//                         the render draws env/windmill_wheel.svg (the pastel PINWHEEL) spinning there. 560…720 = cloud sea.
//   mid    0 0 1200 300 : transparent above; a long soft CLOUD BANK (opaque from WL = 236 down), little floating islets above
//                         it, cloud steps, a desaturated arched bridge, puffy trees; props stand on PY = 272.
//                         MID_BASE = 298 → L.shoreY.
//   ground 0 0 1200 260 : transparent above GROUND_LINE = 40 (= L.shoreY); the CLOUD MEADOW #FBF7F0 (lilac shade #E9E1EE,
//                         underside #D9D0E6) with pale mint grass tufts #CFE8C4; the SKY LANE #EEE8F3 (scalloped top, faint
//                         dotted wind lines) from LANE_TOP ≈ 196 to the tile bottom — the cloud-puff convoys float there
//                         (world layout.groundY lands at tile y ≈ 220…250 on every device). Rain / rainbow: puddles with
//                         rings. Render fills below the tile with LANE_BOTTOM[m] (RECIPE.SAND_BOTTOM keeps the old name).
//   tree   0 0 260 420  : a puffy cloud-land tree on a small cloud base, base anchor PALM = (130, 416); the render rotates it
//                         about the base by wind and mirrors it with flip.
//   windmill_wheel 0 0 200 200 : the 4-vane pastel pinwheel, centre anchor (100, 100), vane radius 92.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
const MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
const MID_BASE = 298, GROUND_LINE = 40, FAR_BOTTOM = 720, HORIZON = 560, WL = 236, PY = 272, LANE_TOP = 196;
const PALM = { w: 260, h: 420, ax: 130, ay: 416 };
const f = n => (Math.round(n * 10) / 10).toString();
const T = (s, ...v) => s.reduce((a, str, i) => a + str + (i < v.length ? (typeof v[i] === 'number' ? f(v[i]) : v[i]) : ''), '');

// ---------------- helpers ----------------
const hex = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase();
const P = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const R = (x, y, w, h, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}"${extra}/>`;
const C = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${extra}/>`;
const E = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
const S = (d, col, w, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const OL = (col, w) => ` stroke="${col}" stroke-width="${f(w)}" stroke-linejoin="round" stroke-linecap="round"`;
const poly = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z';
const stops = s => s.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${a}"` : ''}/>`).join('');
const rg = (id, s, extra = '') => `<radialGradient id="${id}"${extra}>${stops(s)}</radialGradient>`;
const lg = (id, s, extra = '') => `<linearGradient id="${id}"${extra}>${stops(s)}</linearGradient>`;
const V = ' x1="0" y1="0" x2="0" y2="1"';
function svg(w, h, body, defs = '', comment = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${comment ? `<!-- ${comment} -->` : ''}${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
}
/** draw fn(x) and its wrapped copy when the prop (half-width `half`) crosses the tile edge */
const both = (fn, x, half) => fn(x) + (x + half > W ? fn(x - W) : '') + (x - half < 0 ? fn(x + W) : '');
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const g = (inner, extra = '') => `<g${extra}>${inner}</g>`;
/** a closed blob made of circles (as one path) */
const blob = list => list.map(([x, y, r]) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`).join('');
/** blob with ONE outer outline (stroke drawn under the fill, so the inner circle seams do not show) */
const blobOL = (list, fill, ol, w) => P(blob(list), ol, OL(ol, 2 * w)) + P(blob(list), fill);
/** wrap a list of circles so the ones crossing the tile edge get a copy on the other side */
const wrapList = list => list.flatMap(([x, y, r]) => [[x, y, r], ...(x + r > W ? [[x - W, y, r]] : []), ...(x - r < 0 ? [[x + W, y, r]] : [])]);

// ---------------- palettes ----------------
const SKY = {                                  // DESIGN §0b sky colours — render paints it from y 0 to L.skyY1 (= horizon)
  sunny: [[0, '#86CDF0'], [1, '#E2F4FB']],
  breezy: [[0, '#9CCFEA'], [1, '#E8F4F6']],
  rain: [[0, '#8FA3B8'], [1, '#CBD6DE']],
  rainbow: [[0, '#86C9EE'], [1, '#FBE9D6']],
};
// mood tint (mixed into every scenery colour) and the far haze colour
const TINT = { sunny: ['#FFFFFF', 0], breezy: ['#F4FAFC', 0.05], rain: ['#8E93AC', 0.26], rainbow: ['#FFF4E8', 0.06] };
const HAZE = { sunny: '#E3EEF6', breezy: '#E6F1F4', rain: '#C6CCD8', rainbow: '#F2ECEA' };
const RIM = { sunny: '#FFFFFF', breezy: '#FFFFFF', rain: '#E6E8F0', rainbow: '#FFF6EA' };
const tone = (m, c, haze = 0) => mix(mix(c, TINT[m][0], TINT[m][1]), HAZE[m], haze);
const dk = (c, t = 0.3) => mix(c, '#3C3848', t), lt = (c, t = 0.3) => mix(c, '#FFFFFF', t);
// cloud whites (DESIGN §C.1): cream floor, lilac shade, lilac underside, muted lilac-grey outline
const CLOUD = { f: '#FBF7F0', s: '#E9E1EE', u: '#D9D0E6', ol: '#BDB2CE', hl: '#FFFFFF' };
const cloudPal = (m, haze = 0, base = CLOUD.f) => ({ f: tone(m, base, haze), s: tone(m, mix(base, CLOUD.s, 0.9), haze), u: tone(m, CLOUD.u, haze), ol: tone(m, CLOUD.ol, haze), hl: tone(m, '#FFFFFF', haze * 0.6) });
const GRASS = { c: '#CFE8C4', s: '#B5D5A8', o: '#97BE8C' };      // pale mint cloud-grass (NOT answer green)
const LEAF = { c: '#BCDDB0', s: '#A0C796', l: '#DDEFD3', o: '#7FA777' };   // puffy mint tree crowns
const ROCK = { c: '#CDBDAE', s: '#B09F91', d: '#978777', o: '#8C7D70' };   // muted taupe island undersides
const ROOF = '#B8AFCB', WALL = '#F8F3EA', WALL_S = '#E4DCE6', WALL_O = '#A69CB8';
const BLOSSOM = '#F5E3DF';
const GLOW = '#FFE6AE';
const WINDMILL = { x: 636, y: 428, size: 80 };   // far-tile px: pinwheel centre (pole tip on the tallest tower) + sprite box
// near tables the render copies (computed so every mood shares the same recipe)
const MEADOW = {}, LAWN = {}, LAWN_SHADE = {}, LAWN_BOTTOM = {}, LANE = {};
for (const m of MOODS) {
  MEADOW[m] = { deep: tone(m, '#E8E2EF'), mid: tone(m, '#EAE4F0'), near: tone(m, '#EDE8F1') };   // cloud sea between far and mid
  LAWN[m] = tone(m, CLOUD.f);                 // cloud meadow at the shore line (top of the ground tile)
  LAWN_SHADE[m] = tone(m, CLOUD.s);
  LANE[m] = tone(m, '#EEE8F3');               // the sky lane band
  LAWN_BOTTOM[m] = tone(m, '#EAE3F0');        // = lane bottom (render fill below the ground tile)
}

/** a shaded cloud mass: outline, lilac shade body, the cream body lifted up (leaves a shade crescent below), highlights */
function cloudMass(list, c, o = {}) {
  const lift = o.lift == null ? 0.14 : o.lift, olw = o.olw == null ? 2.4 : o.olw;
  let s = '';
  if (olw > 0) s += P(blob(list), c.ol, OL(c.ol, 2 * olw));
  s += P(blob(list), c.s);
  s += P(blob(list.map(([x, y, r]) => [x - r * 0.04, y - r * lift, r * (1 - lift * 0.55)])), c.f);
  if (o.hl !== false) s += list.filter(([, , r]) => r > 9 && r < (o.hlMax || 60)).map(([x, y, r]) => E(x - r * 0.28, y - r * 0.62, r * 0.3, r * 0.12, c.hl, ` opacity="0.8" transform="rotate(-18 ${f(x - r * 0.28)} ${f(y - r * 0.62)})"`)).join('');
  return s;
}
/** little round tree (far / mid scale) */
function roundTree(m, x, y, r, haze, seedN) {
  const q = rng(seedN), col = tone(m, LEAF.c, haze), sh = tone(m, LEAF.s, haze), ol = tone(m, LEAF.o, haze);
  const parts = [[x, y - r * 0.95, r * 0.6], [x - r * 0.4, y - r * 0.62, r * 0.46], [x + r * 0.42, y - r * 0.58, r * 0.48], [x + (q() - 0.5) * r * 0.2, y - r * 1.3, r * 0.42]];
  let s = R(x - r * 0.07, y - r * 0.45, r * 0.14, r * 0.5, tone(m, '#B9A08A', haze));
  s += blobOL(parts, col, ol, r > 14 ? 1.6 : 1.1);
  s += P(blob([[x + r * 0.22, y - r * 0.5, r * 0.36], [x + r * 0.42, y - r * 0.66, r * 0.28]]), sh, ' opacity="0.6"');
  s += C(x - r * 0.24, y - r * 1.2, r * 0.18, lt(col, 0.45), ' opacity="0.8"');
  if (r > 14) s += C(x + r * 0.1, y - r * 0.9, r * 0.07, tone(m, BLOSSOM, haze)) + C(x - r * 0.35, y - r * 0.6, r * 0.06, tone(m, BLOSSOM, haze));
  return s;
}

// =====================================================================================================
// FAR (0 0 1200 720): cloud mountains, floating islands, far balloons, cloud castle, cloud sea
// =====================================================================================================
/** a floating island: taupe rocky underside (cone with facets + dangling roots), grassy top, round trees, cloud wisps */
function island(m, x, y, w, haze, seedN, nTrees = 2) {
  const q = rng(seedN), hz = haze;
  const rc = tone(m, ROCK.c, hz), rs = tone(m, ROCK.s, hz), rd = tone(m, ROCK.d, hz), ro = tone(m, ROCK.o, hz);
  const gc = tone(m, GRASS.c, hz), gs = tone(m, GRASS.s, hz), go = tone(m, GRASS.o, hz);
  const hw = w / 2, depth = w * (0.55 + q() * 0.12), tipX = x + (q() - 0.4) * w * 0.12;
  let s = '';
  // underside: lumpy cone down to a rounded tip
  const und = T`M${x - hw} ${y}Q${x - hw * 0.9} ${y + depth * 0.35} ${x - hw * 0.5} ${y + depth * 0.55}Q${tipX - hw * 0.2} ${y + depth * 0.95} ${tipX} ${y + depth}Q${tipX + hw * 0.22} ${y + depth * 0.9} ${x + hw * 0.45} ${y + depth * 0.5}Q${x + hw * 0.92} ${y + depth * 0.3} ${x + hw} ${y}Z`;
  s += P(und, rc, OL(ro, w > 60 ? 2.2 : 1.6));
  // right-side shade + facet lines + a light facet on the left
  s += P(T`M${x + hw * 0.05} ${y}L${tipX} ${y + depth}Q${tipX + hw * 0.22} ${y + depth * 0.9} ${x + hw * 0.45} ${y + depth * 0.5}Q${x + hw * 0.92} ${y + depth * 0.3} ${x + hw} ${y}Z`, rs, ' opacity="0.85"');
  s += S(T`M${x - hw * 0.55} ${y + depth * 0.12}L${x - hw * 0.25} ${y + depth * 0.5}M${x + hw * 0.35} ${y + depth * 0.1}L${x + hw * 0.2} ${y + depth * 0.55}M${x - hw * 0.1} ${y + depth * 0.25}L${tipX - 2} ${y + depth * 0.8}`, rd, w > 60 ? 1.6 : 1.1, ' opacity="0.55"');
  s += P(T`M${x - hw * 0.8} ${y + 3}Q${x - hw * 0.72} ${y + depth * 0.3} ${x - hw * 0.45} ${y + depth * 0.45}L${x - hw * 0.4} ${y + 3}Z`, lt(rc, 0.35), ' opacity="0.6"');
  // dangling roots
  let rt = ''; for (const t of [-0.6, -0.2, 0.3]) { const rx = x + t * hw, ry = y + depth * (0.4 - Math.abs(t) * 0.25); rt += T`M${rx} ${ry}q${-3} ${w * 0.08} ${2} ${w * 0.16}`; }
  s += S(rt, rd, w > 60 ? 1.6 : 1.1, ' opacity="0.7"');
  // grassy cap with a scalloped lip
  const capH = w * 0.11;
  let lip = ''; const n = Math.max(4, Math.round(w / 16)); for (let i = 0; i < n; i++) { const xx = x - hw + (i + 0.5) * w / n; lip += T`M${xx - w / n / 2} ${y}a${w / n / 2} ${w / n / 2.6} 0 0 0 ${w / n} 0Z`; }
  s += P(T`M${x - hw - 2} ${y + 1}Q${x - hw} ${y - capH} ${x} ${y - capH * 1.15}Q${x + hw} ${y - capH} ${x + hw + 2} ${y + 1}Z`, gc, OL(go, w > 60 ? 2 : 1.4));
  s += P(lip, gc) + P(T`M${x + hw * 0.2} ${y - capH * 0.9}Q${x + hw} ${y - capH * 0.8} ${x + hw + 2} ${y + 1}L${x + hw * 0.3} ${y + 1}Z`, gs, ' opacity="0.6"');
  s += S(T`M${x - hw * 0.7} ${y - capH * 0.55}Q${x - hw * 0.3} ${y - capH * 1.05} ${x + hw * 0.1} ${y - capH * 1.0}`, lt(gc, 0.5), w > 60 ? 2 : 1.3, ' opacity="0.8"');
  // trees
  for (let i = 0; i < nTrees; i++) { const tx = x + (i === 0 ? -0.28 : 0.3) * w + (q() - 0.5) * w * 0.08, tr = w * (i === 0 ? 0.19 : 0.15); s += roundTree(m, tx, y - capH * 0.6, tr, hz, seedN * 7 + i); }
  // cloud wisps hugging the sides of the underside
  const cp = cloudPal(m, hz);
  s += cloudMass([[x - hw * 0.85, y + depth * 0.22, w * 0.1], [x - hw * 0.65, y + depth * 0.3, w * 0.12], [x - hw * 0.45, y + depth * 0.33, w * 0.08]], cp, { olw: 1.2 });
  s += cloudMass([[x + hw * 0.55, y + depth * 0.42, w * 0.09], [x + hw * 0.78, y + depth * 0.32, w * 0.11]], cp, { olw: 1.2 });
  return s;
}
/** a tiny far hot-air balloon in muted pastels */
function balloon(m, x, y, r, col, haze) {
  const c = tone(m, col, haze), cs = dk(c, 0.12), cr = tone(m, '#FBF5EA', haze), ol = tone(m, '#9F95AE', haze), bk = tone(m, '#C9AE8E', haze);
  const env = T`M${x} ${y + r * 1.25}C${x - r * 0.5} ${y + r * 0.95} ${x - r * 1.05} ${y + r * 0.45} ${x - r} ${y - r * 0.15}A${r} ${r} 0 0 1 ${x + r} ${y - r * 0.15}C${x + r * 1.05} ${y + r * 0.45} ${x + r * 0.5} ${y + r * 0.95} ${x} ${y + r * 1.25}Z`;
  let s = P(env, c, OL(ol, 1.4));
  s += P(T`M${x} ${y + r * 1.25}C${x - r * 0.2} ${y + r} ${x - r * 0.45} ${y + r * 0.4} ${x - r * 0.42} ${y - r * 0.2}Q${x - r * 0.3} ${y - r * 1.05} ${x} ${y - r * 1.15}Q${x + r * 0.3} ${y - r * 1.05} ${x + r * 0.42} ${y - r * 0.2}C${x + r * 0.45} ${y + r * 0.4} ${x + r * 0.2} ${y + r} ${x} ${y + r * 1.25}Z`, cr);
  s += P(T`M${x + r * 0.45} ${y - r * 0.9}A${r} ${r} 0 0 1 ${x + r} ${y - r * 0.15}C${x + r * 1.05} ${y + r * 0.45} ${x + r * 0.5} ${y + r * 0.95} ${x} ${y + r * 1.25}C${x + r * 0.5} ${y + r * 0.7} ${x + r * 0.75} ${y} ${x + r * 0.45} ${y - r * 0.9}Z`, cs, ' opacity="0.45"');
  s += E(x - r * 0.45, y - r * 0.45, r * 0.16, r * 0.26, '#FFFFFF', ' opacity="0.6"');
  s += S(T`M${x - r * 0.3} ${y + r * 1.15}L${x - r * 0.22} ${y + r * 1.6}M${x + r * 0.3} ${y + r * 1.15}L${x + r * 0.22} ${y + r * 1.6}`, ol, 1);
  s += R(x - r * 0.26, y + r * 1.58, r * 0.52, r * 0.4, bk, OL(dk(bk, 0.3), 1) + ` rx="${f(r * 0.08)}"`);
  return s;
}
/** a castle tower: cream body with lilac shade, round window(s), a softly curved lilac-grey cone roof */
function tower(m, x, top, by, w, roofH, opts = {}) {
  const rain = m === 'rain';
  const wall = tone(m, WALL), ws = tone(m, WALL_S), wo = tone(m, WALL_O), roof = tone(m, ROOF), rd = dk(roof, 0.18), rl = lt(roof, 0.3);
  const x0 = x - w / 2, x1 = x + w / 2;
  let s = R(x0, top, w, by - top, wall, OL(wo, 2.4));
  s += R(x1 - w * 0.32, top + 2, w * 0.3, by - top - 3, ws, ' opacity="0.85"');
  s += R(x0 + w * 0.12, top + 6, w * 0.1, by - top - 12, '#FFFFFF', ' opacity="0.55"');
  // round windows
  for (const wy of opts.windows || [top + (by - top) * 0.3]) {
    const r = w * 0.17;
    s += C(x, wy, r + 2, ws, OL(wo, 1.6)) + C(x, wy, r, rain ? GLOW : tone(m, '#D3CBE0'));
    if (rain) s += C(x, wy, r * 2.4, 'url(#glow)');
    else s += C(x - r * 0.35, wy - r * 0.35, r * 0.32, '#FFFFFF', ' opacity="0.7"');
  }
  // eave lip
  const ov = w * 0.16;
  s += R(x0 - ov * 0.6, top - 5, w + ov * 1.2, 8, wall, OL(wo, 2) + ' rx="4"');
  // roof (ogee-ish cone)
  const ap = top - 4 - roofH;
  s += P(T`M${x0 - ov} ${top - 3}Q${x0 + w * 0.12} ${top - roofH * 0.35} ${x - 2} ${ap + 3}Q${x} ${ap - 2} ${x + 2} ${ap + 3}Q${x1 - w * 0.12} ${top - roofH * 0.35} ${x1 + ov} ${top - 3}Z`, roof, OL(rd, 2.2));
  s += P(T`M${x + 1} ${ap + 4}Q${x1 - w * 0.12} ${top - roofH * 0.35} ${x1 + ov} ${top - 3}L${x + w * 0.2} ${top - 3}Z`, rd, ' opacity="0.35"');
  s += S(T`M${x0 - ov * 0.3} ${top - 6}Q${x0 + w * 0.18} ${top - roofH * 0.4} ${x - 3} ${ap + 6}`, rl, 1.8, ' opacity="0.8"');
  if (opts.ball !== false) s += C(x, ap, 3.2, tone(m, '#E9E1EE'), OL(rd, 1.4));
  if (opts.flag) {   // a small pennant (muted peach)
    s += S(T`M${x} ${ap}L${x} ${ap - 20}`, rd, 1.6);
    s += P(T`M${x + 1} ${ap - 20}Q${x + 10} ${ap - 19} ${x + 18} ${ap - 15}Q${x + 10} ${ap - 13} ${x + 1} ${ap - 11}Z`, tone(m, '#EFC9B6'), OL(tone(m, '#C99F8E'), 1.2));
  }
  return s;
}
function castle(m, by) {
  const rain = m === 'rain';
  const wall = tone(m, WALL), ws = tone(m, WALL_S), wo = tone(m, WALL_O);
  let s = '';
  if (rain) s += E(600, by - 50, 150, 80, 'url(#glow)', ' opacity="0.6"');
  // back: left tower, right small tower
  s += tower(m, 492, by - 84, by, 36, 30, { flag: true, windows: [by - 60] });
  s += tower(m, 712, by - 70, by, 32, 26, { windows: [by - 48] });
  // the keep with soft rounded parapet scallops, an arched door and two round windows
  const kx0 = 520, kx1 = 616, kt = by - 64;
  let par = ''; for (let xx = kx0 + 6; xx < kx1; xx += 14) par += T`M${xx - 6} ${kt}a7 8 0 0 1 14 0Z`;
  s += P(par, wall, OL(wo, 2));
  s += R(kx0, kt, kx1 - kx0, by - kt, wall, OL(wo, 2.4));
  s += P(par, wall);
  s += R(kx1 - 26, kt + 2, 24, by - kt - 3, ws, ' opacity="0.85"');
  const dw = 26, dx = 556;
  s += P(T`M${dx - dw / 2} ${by}L${dx - dw / 2} ${by - 22}A${dw / 2} ${dw / 2} 0 0 1 ${dx + dw / 2} ${by - 22}L${dx + dw / 2} ${by}Z`, rain ? mix(GLOW, '#E8C690', 0.3) : tone(m, '#C9BDD8'), OL(wo, 2));
  s += S(T`M${dx} ${by - 34}L${dx} ${by}`, wo, 1.2, ' opacity="0.6"');
  for (const wx of [534, 590]) {
    s += C(wx, kt + 20, 8, ws, OL(wo, 1.6)) + C(wx, kt + 20, 6, rain ? GLOW : tone(m, '#D3CBE0'));
    if (!rain) s += C(wx - 2, kt + 18, 1.8, '#FFFFFF', ' opacity="0.7"');
  }
  // the tallest tower (front right of the keep) with the pinwheel pole on top
  const tTop = by - 116;
  s += tower(m, WINDMILL.x, tTop, by, 42, 34, { ball: false, windows: [tTop + 24, tTop + 62] });
  const ap = tTop - 4 - 34;
  s += S(T`M${WINDMILL.x} ${ap + 4}L${WINDMILL.x} ${WINDMILL.y}`, tone(m, '#9F94B2'), 3.2) + S(T`M${WINDMILL.x - 0.6} ${ap + 2}L${WINDMILL.x - 0.6} ${WINDMILL.y + 4}`, tone(m, '#D8D0E4'), 1.1);
  // little banner strings of bunting between left tower and keep (muted, very small)
  s += S(T`M496 ${by - 78}Q522 ${by - 66} 548 ${kt - 2}`, wo, 1, ' opacity="0.7"');
  let bn = ''; for (let i = 1; i < 4; i++) { const t = i / 4, bx = 496 + 52 * t, byy = by - 78 + 14 * t + 6 * Math.sin(Math.PI * t); bn += T`M${bx - 3} ${byy}L${bx + 3} ${byy}L${bx} ${byy + 6}Z`; }
  s += P(bn, tone(m, '#E6D3E0'));
  // the cloud the castle stands on (in front of the tower feet)
  const cp = cloudPal(m, 0.02);
  s += cloudMass([[462, by + 4, 18], [486, by - 4, 22], [514, by + 2, 20], [544, by - 2, 24], [576, by + 4, 22], [606, by - 2, 20], [640, by + 2, 24], [672, by - 4, 20], [704, by + 2, 22], [732, by + 6, 16]], cp, { olw: 1.8 });
  return s;
}
function far(m) {
  const rain = m === 'rain';
  const M = MEADOW[m];
  let s = '';
  // back range: big hazy cumulus cloud mountains (cream / lilac / peach), periodic in 1200
  const tints = ['#F6ECE0', '#E6DCF0', '#F7E2D5', '#EAE2F1', '#F4E8DA', '#E3DCEF'];
  const q = rng(21);
  const peaks = [[60, 360], [250, 400], [430, 345], [640, 380], [820, 330], [1010, 390]];
  peaks.forEach(([px, top], i) => {
    const col = tints[i % tints.length], cp = cloudPal(m, 0.3, col);
    cp.s = tone(m, mix(col, '#C9BEDC', 0.55), 0.3); cp.ol = tone(m, mix(col, '#C2B7D6', 0.5), 0.3);
    const list = [];
    const bw = 150 + q() * 40;
    for (let k = -2; k <= 2; k++) { const t = k / 2, r = (96 - Math.abs(t) * 36) * (0.88 + q() * 0.2); list.push([px + t * bw, top + r + Math.abs(t) * (110 + q() * 40) - 6, r]); }
    list.push([px + (q() - 0.5) * 30, top + 40, 50 + q() * 10]);
    s += cloudMass(wrapList(list), cp, { olw: 1.2, lift: 0.08, hl: false });
  });
  s += R(0, 520, W, 200, tone(m, '#ECE5F0', 0.3));
  // far floating islands + far balloons
  s += both(x => island(m, x, 312, 92, 0.32, 3), 880, 60);
  s += both(x => island(m, x, 392, 62, 0.36, 5, 1), 1090, 40);
  s += both(x => island(m, x, 300, 70, 0.34, 9, 2), 140, 45);
  s += both(x => island(m, x, 262, 38, 0.4, 11, 1), 372, 25);
  s += balloon(m, 790, 368, 14, '#F2CDB8', 0.25) + balloon(m, 236, 214, 11, '#D7CDE7', 0.3);
  // nearer cloud range (lilac-tinted, less haze), tops ~470…520
  const cp2 = cloudPal(m, 0.16, '#F6F0F2'); cp2.s = tone(m, '#E2D9EA', 0.16); cp2.ol = tone(m, '#CBC1D9', 0.16);
  const near = []; const q2 = rng(31);
  for (let x = 0; x < W; x += 75) { const big = (x / 75) % 3 === 1, r = big ? 52 + q2() * 14 : 30 + q2() * 12; near.push([x + q2() * 16, 548 - r * 0.62 + 12 * Math.sin(2 * Math.PI * x / 600 + 1), r]); }
  s += cloudMass(wrapList(near), cp2, { olw: 1.4, lift: 0.09, hl: false });
  s += R(0, 545, W, 175, cp2.f);
  // the cloud castle on its cloud (mid-tile)
  s += castle(m, 552);
  // front lip of the cloud sea at the horizon + the cloud sea gradient down to the tile bottom
  const cp3 = cloudPal(m, 0.04, '#F6F1F2'); cp3.ol = tone(m, '#D2C9DE');
  const lip = []; for (let x = 0; x < W; x += 80) lip.push([x + 40, 578 + 6 * Math.sin(2 * Math.PI * x / 400), 26 + 8 * Math.sin(2 * Math.PI * x / 240 + 2)]);
  s += cloudMass(wrapList(lip), cp3, { olw: 1.2, lift: 0.1, hl: false });
  s += R(0, 590, W, 130, 'url(#mg)');
  // faint scallop contour rows on the cloud sea
  let ct = ''; for (const [y, ph] of [[618, 0], [660, 40], [700, 15]]) for (let x = ph; x < W + 80; x += 80) ct += T`M${x - 80} ${y}q20 -12 40 0q20 -10 40 0`;
  s += S(ct, tone(m, CLOUD.s), 2.4, ' opacity="0.55"');
  const defs = lg('mg', [[0, M.deep], [0.5, M.deep], [1, M.mid]], V) +
    (rain ? rg('glow', [[0, '#FFE2A2', 0.7], [0.5, '#FFE2A2', 0.22], [1, '#FFE2A2', 0]]) : '');
  return svg(W, FAR_BOTTOM, s, defs, `sky ${SKY[m][0][1]} ${SKY[m][SKY[m].length - 1][1]}`);
}

// =====================================================================================================
// MID (0 0 1200 300): cloud bank, islets, cloud steps, arched bridge, puffy trees
// =====================================================================================================
function tuft(m, x, y, sc = 1, col, ol) {
  col = col || tone(m, GRASS.c); ol = ol || tone(m, GRASS.o);
  const d = T`M${x - 9 * sc} ${y}Q${x - 8 * sc} ${y - 9 * sc} ${x - 12 * sc} ${y - 15 * sc}Q${x - 3 * sc} ${y - 9 * sc} ${x - 1 * sc} ${y - 3 * sc}Q${x} ${y - 13 * sc} ${x + 2 * sc} ${y - 19 * sc}Q${x + 5 * sc} ${y - 10 * sc} ${x + 4 * sc} ${y - 3 * sc}Q${x + 8 * sc} ${y - 10 * sc} ${x + 13 * sc} ${y - 13 * sc}Q${x + 9 * sc} ${y - 5 * sc} ${x + 9 * sc} ${y}Z`;
  return P(d, col, OL(ol, 1.2 * Math.max(0.8, sc)));
}
function puffyTree(m, x, by, sc, seedN) {   // mid-scale puffy tree on a tiny cloud
  const q = rng(seedN), col = tone(m, LEAF.c), sh = tone(m, LEAF.s), ol = tone(m, LEAF.o), li = tone(m, LEAF.l);
  const tr = tone(m, '#C4A98F'), tro = dk(tr, 0.3);
  const h = 70 * sc, cy = by - h;
  let s = P(T`M${x - 4 * sc} ${by}Q${x - 2 * sc} ${by - h * 0.5} ${x - 1} ${cy + 10}L${x + 3} ${cy + 10}Q${x + 3 * sc} ${by - h * 0.5} ${x + 5 * sc} ${by}Z`, tr, OL(tro, 1.6));
  const parts = [[x, cy - 6 * sc, 22 * sc], [x - 18 * sc, cy + 6 * sc, 16 * sc], [x + 19 * sc, cy + 5 * sc, 17 * sc], [x - 6 * sc, cy - 22 * sc, 15 * sc], [x + 9 * sc, cy - 19 * sc, 14 * sc]];
  s += blobOL(parts, col, ol, 1.8);
  s += P(blob([[x + 12 * sc, cy + 8 * sc, 11 * sc], [x + 22 * sc, cy, 9 * sc]]), sh, ' opacity="0.6"');
  s += P(blob([[x - 12 * sc, cy - 12 * sc, 8 * sc], [x - 2 * sc, cy - 28 * sc, 6 * sc]]), li, ' opacity="0.9"');
  for (let i = 0; i < 4; i++) s += C(x + (q() - 0.5) * 36 * sc, cy + (q() - 0.6) * 30 * sc, 2.2 * sc, tone(m, BLOSSOM));
  s += cloudMass([[x - 16 * sc, by, 9 * sc], [x - 4 * sc, by - 4 * sc, 11 * sc], [x + 10 * sc, by - 1, 10 * sc], [x + 20 * sc, by + 2, 7 * sc]], cloudPal(m), { olw: 1.4 });
  return s;
}
function cloudSteps(m, x) {   // little cloud ledges rising to the right like stairs
  const cp = cloudPal(m);
  let s = '';
  for (let i = 3; i >= 0; i--) {
    const cx = x + i * 30, cy = PY - 14 - i * 24, w = 34;
    s += cloudMass([[cx - w * 0.45, cy + 2, 9], [cx - w * 0.15, cy - 3, 12], [cx + w * 0.18, cy - 2, 11], [cx + w * 0.45, cy + 2, 8]], cp, { olw: 1.6 });
  }
  return s;
}
function bridge(m, x0, x1) {   // a desaturated pastel arched bridge with railings, between two cloud piers
  const deck = tone(m, '#E8DCD2'), dd = tone(m, '#C9B8AE'), ol = tone(m, '#A9998F'), rail = tone(m, '#DCCFC6');
  const cx = (x0 + x1) / 2, top = PY - 100, base = PY - 34;
  const arc = (dy) => T`M${x0} ${base + dy}Q${cx} ${top * 2 - base + dy} ${x1} ${base + dy}`;
  let s = '';
  // the arch body (thick stroke) with faint pastel bands
  s += S(arc(0), ol, 20) + S(arc(0), deck, 16);
  s += S(arc(-4), tone(m, '#EFD8CF'), 3.2, ' opacity="0.9"') + S(arc(1), tone(m, '#E0D7EA'), 3.2, ' opacity="0.9"') + S(arc(5), tone(m, '#D9E6D4'), 3, ' opacity="0.9"');
  s += S(arc(9), dd, 2, ' opacity="0.6"');
  // railing: posts + a top rail following the arch 14 px higher
  const yA = t => (1 - t) * (1 - t) * base + 2 * (1 - t) * t * (top * 2 - base) + t * t * base;
  let posts = ''; for (let i = 1; i < 10; i++) { const t = i / 10, px = x0 + (x1 - x0) * t, py = yA(t) - 8; posts += T`M${px} ${py}L${px} ${py - 14}`; }
  s += S(posts, ol, 3.4) + S(posts, rail, 1.8);
  s += S(arc(-22), ol, 4.4) + S(arc(-22), rail, 2.6);
  // cloud piers at both ends (in front)
  const cp = cloudPal(m);
  for (const px of [x0, x1]) s += cloudMass([[px - 24, PY - 10, 16], [px - 6, PY - 22, 20], [px + 14, PY - 16, 18], [px + 30, PY - 6, 13]], cp, { olw: 1.6 });
  return s;
}
function mid(m) {
  let s = '';
  // little floating islets above the bank
  s += both(x => island(m, x, 112, 46, 0.14, 13, 1), 150, 30) + both(x => island(m, x, 84, 34, 0.18, 17, 1), 1010, 22) + both(x => island(m, x, 140, 28, 0.16, 19, 0), 560, 18);
  // the long soft cloud bank (periodic), opaque below
  const cp = cloudPal(m, 0, '#F8F3F2'); cp.s = tone(m, '#DFD5EA'); cp.ol = tone(m, '#C2B6D4');
  const q = rng(51), bank = [];
  for (let x = 0; x < W; x += 60) { const big = (x / 60) % 4 === 2, r = (big ? 54 : 32) + q() * 16 + 8 * Math.sin(2 * Math.PI * x / 400); bank.push([x + 30, 238 - r * 0.6 + 6 * Math.sin(2 * Math.PI * x / 300), r]); }
  s += cloudMass(wrapList(bank), cp, { olw: 2, lift: 0.13, hl: false });
  s += R(0, 232, W, 68, 'url(#lw)');
  // props on the bank
  s += both(x => puffyTree(m, x, PY - 18, 1.05, 61), 70, 50) + both(x => puffyTree(m, x, PY - 22, 0.85, 62), 470, 40) + both(x => puffyTree(m, x, PY - 16, 1.2, 63), 1130, 55);
  s += cloudSteps(m, 250);
  s += bridge(m, 640, 820);
  // a few soft scallop contours + mint tufts along the bank foot
  let ct = ''; for (let x = 0; x < W; x += 100) ct += T`M${x + 10} 262q15 -10 30 0q15 -9 30 0`;
  s += S(ct, tone(m, CLOUD.s), 2.2, ' opacity="0.7"');
  let tf = ''; for (let x = 20; x < W; x += 75) tf += both(xx => tuft(m, xx, 288, 0.75), x + ((x * 7) % 29), 12);
  s += tf;
  const defs = lg('lw', [[0, cp.f], [0.5, MEADOW[m].near], [1, LAWN[m]]], V);
  return svg(W, 300, s, defs);
}

// =====================================================================================================
// GROUND (0 0 1200 260): the cloud meadow with mint tufts; the sky lane along the bottom; rain/rainbow puddles
// =====================================================================================================
function puddle(m, x, y, rx, ry) {
  const water = tone(m, m === 'rain' ? '#C9D0E2' : '#DCE7F2'), ol = tone(m, '#AEB4CC');
  return E(x, y + 2, rx + 4, ry + 3, tone(m, CLOUD.u), ' opacity="0.6"') + E(x, y, rx, ry, water, OL(ol, 1.6)) +
    E(x - rx * 0.3, y - ry * 0.25, rx * 0.4, ry * 0.22, '#FFFFFF', ' opacity="0.6"') +
    (m === 'rainbow' ? E(x + rx * 0.22, y + ry * 0.1, rx * 0.35, ry * 0.18, '#F6E2DA', ' opacity="0.7"') : '') +
    E(x + rx * 0.12, y + ry * 0.05, rx * 0.55, ry * 0.45, 'none', OL('#FFFFFF', 1.3) + ' opacity="0.55"') +
    E(x + rx * 0.12, y + ry * 0.05, rx * 0.25, ry * 0.2, 'none', OL('#FFFFFF', 1) + ' opacity="0.45"');
}
function ground(m) {
  const L = LAWN[m], LS = LAWN_SHADE[m], U = tone(m, CLOUD.u), LN = LANE[m], LB = LAWN_BOTTOM[m];
  const wet = m === 'rain' || m === 'rainbow';
  let s = R(0, GROUND_LINE, W, 260 - GROUND_LINE, 'url(#gl)');
  // the seam with the mid bank: a soft lilac shade band
  s += R(0, GROUND_LINE, W, 5, LS, ' opacity="0.7"');
  // cloud texture: rows of soft scallop contours + shade lumps (periodic)
  const q2 = rng(33);
  let ct = '';
  for (const [y, ph, per] of [[74, 0, 300], [112, 140, 240], [150, 60, 300], [178, 200, 400]]) for (let x = ph; x < W + per; x += per) ct += T`M${x - per} ${y}q18 -14 36 0q16 -11 32 0q14 -9 28 0`;
  s += S(ct, LS, 3.2, ' opacity="0.95"') + S(ct.replace(/M([\d.-]+) ([\d.-]+)/g, (a, x, y) => `M${x} ${+y + 3}`), U, 1.4, ' opacity="0.35"');
  // highlights above some contours
  let hl = ''; for (const [y, ph] of [[64, 30], [132, 80]]) for (let x = ph; x < W + 200; x += 200) hl += T`M${x - 200 + 4} ${y}q12 -8 24 -2`;
  s += S(hl, '#FFFFFF', 2.6, ' opacity="0.85"');
  // mint grass tufts + tiny cream star flowers on the cloud
  let tf = '', fl = '';
  for (let i = 0; i < 26; i++) { const x = q2() * W, y = 66 + q2() * 116, sc = 0.6 + q2() * 0.35; tf += both(xx => tuft(m, xx, y, sc), x, 14); }
  for (let i = 0; i < 14; i++) {
    const x = q2() * W, y = 60 + q2() * 120, fc = tone(m, '#FFFDF6'), cc = tone(m, '#F1E2B8');
    fl += both(xx => C(xx - 3, y, 2.6, fc, OL(U, 0.8)) + C(xx + 3, y, 2.6, fc, OL(U, 0.8)) + C(xx, y - 3, 2.6, fc, OL(U, 0.8)) + C(xx, y + 3, 2.6, fc, OL(U, 0.8)) + C(xx, y, 1.8, cc), x, 6);
  }
  s += tf + g(fl, m === 'rain' ? ' opacity="0.7"' : '');
  if (wet) s += puddle(m, 250, 122, 40, 8) + puddle(m, 900, 152, 30, 6.5) + (m === 'rain' ? puddle(m, 1110, 96, 22, 5) + puddle(m, 610, 84, 18, 4.5) : '');
  // the SKY LANE: scalloped cloud band (period 60) with a lilac underside shadow on the meadow above it
  let bumps = '', sh = '';
  for (let x = 0; x <= W; x += 60) { bumps += T`M${x - 30} ${LANE_TOP + 12}a30 14 0 0 1 60 0Z`; sh += T`M${x - 32} ${LANE_TOP + 8}a32 16 0 0 1 64 0Z`; }
  s += P(sh, U, ' opacity="0.65"');
  s += P(bumps, LN) + R(0, LANE_TOP + 11, W, 260 - LANE_TOP - 11, 'url(#ln)');
  let rim = ''; for (let x = 0; x <= W; x += 60) rim += T`M${x - 22} ${LANE_TOP + 6}q22 -12 44 0`;
  s += S(rim, '#FFFFFF', 2.4, ' opacity="0.8"');
  // faint dotted wind lines with a little curl (periodic)
  let wl = '';
  for (const [y, ph, len] of [[226, 40, 150], [244, 330, 120], [232, 680, 170], [250, 960, 110]]) {
    wl += both(xx => T`M${xx} ${y}q${len * 0.35} -6 ${len * 0.7} 0t${len * 0.22} -2q8 -2 8 -8q0 -6 -6 -6q-6 0 -5 6`, ph, len / 2 + 10);
  }
  s += S(wl, '#FFFFFF', 2.6, ' stroke-dasharray="2 8" opacity="0.95"') + S(wl, U, 1, ' stroke-dasharray="2 8" stroke-dashoffset="-1" opacity="0.4"');
  const defs = lg('gl', [[0, L], [0.6, mix(L, LS, 0.18)], [1, mix(L, LS, 0.35)]], V) +
    lg('ln', [[0, LN], [1, LB]], ` gradientUnits="userSpaceOnUse" x1="0" y1="${LANE_TOP + 11}" x2="0" y2="260"`);
  return svg(W, 260, s, defs);
}

// =====================================================================================================
// TREE (0 0 260 420): puffy cloud-land tree on a small cloud base
// =====================================================================================================
function tree(m) {
  const rain = m === 'rain', rbw = m === 'rainbow', breezy = m === 'breezy';
  const tc = tone(m, '#C7AB91'), td = dk(tc, 0.32);
  const L0 = rain ? { c: '#A9CBA2', s: '#8FB58B', l: '#C6DEC0', o: '#6F9670' } : LEAF;
  const lc = tone(m, L0.c), ls = tone(m, L0.s), ll = tone(m, L0.l), lo = tone(m, L0.o);
  const cx = 128, cy = 150, sx = breezy ? 6 : 0;
  // slender curvy trunk with two branches
  let s = P(T`M112 410Q120 380 120 340L120 268Q110 240 92 222L100 214Q118 232 126 252Q134 226 160 210L168 218Q144 240 140 270L140 340Q140 382 150 410Z`, tc, OL(td, 3));
  s += P(T`M132 404Q136 380 136 340L137 276Q140 250 160 222L164 226Q146 252 142 276L142 340Q142 380 146 404Z`, dk(tc, 0.12), ' opacity="0.6"');
  s += S('M124 380Q122 340 124 300', lt(tc, 0.35), 2.2, ' opacity="0.7"');
  // crown: three puffy cloud-shaped lobes (back shade blob, main blob, highlights)
  const back = [[cx + sx - 74, cy + 20, 48], [cx + sx + 76, cy + 22, 46], [cx + sx, cy + 50, 56], [cx + sx - 44, cy - 54, 46], [cx + sx + 46, cy - 50, 48], [cx + sx, cy - 88, 42]];
  const main = [[cx + sx - 66, cy + 8, 44], [cx + sx + 66, cy + 10, 44], [cx + sx - 22, cy + 34, 46], [cx + sx + 26, cy + 34, 44], [cx + sx - 36, cy - 50, 44], [cx + sx + 40, cy - 46, 46], [cx + sx, cy - 78, 42], [cx + sx, cy - 8, 64]];
  s += blobOL(back, ls, lo, 3);
  s += blobOL(main, lc, lo, 3);
  // shade crescents at the bottom of each lobe + top-left highlights
  s += P(blob([[cx + sx + 52, cy + 34, 30], [cx + sx + 14, cy + 56, 30], [cx + sx - 34, cy + 52, 24], [cx + sx + 76, cy + 4, 22]]), ls, ' opacity="0.55"');
  s += P(blob([[cx + sx - 48, cy - 62, 20], [cx + sx - 76, cy - 6, 16], [cx + sx - 12, cy - 92, 18], [cx + sx + 28, cy - 62, 14], [cx + sx - 30, cy + 18, 14]]), ll, ' opacity="0.85"');
  s += S(T`M${cx + sx - 30} ${cy + 2}q6 6 13 3M${cx + sx + 22} ${cy - 34}q6 6 13 3M${cx + sx + 50} ${cy + 18}q5 5 11 2M${cx + sx - 70} ${cy - 30}q5 5 11 2`, lo, 2, ' opacity="0.35"');
  // pale blossom dots (cream-rose, never answer pink)
  const bl = tone(m, BLOSSOM), bd = tone(m, '#DDBFBC');
  for (const [dx, dy] of [[-52, 16], [30, -30], [58, 40], [-18, 52], [-36, -38], [8, 8], [80, -6], [-72, -14], [40, 66], [-4, -100], [-60, 42], [62, -66]]) {
    const x = cx + sx + dx, y = cy + dy;
    s += C(x - 3, y, 3, bl, OL(bd, 0.9)) + C(x + 3, y, 3, bl, OL(bd, 0.9)) + C(x, y - 3, 3, bl, OL(bd, 0.9)) + C(x, y + 3, 3, bl, OL(bd, 0.9)) + C(x, y, 1.8, tone(m, '#F2DDB0'));
  }
  if (rain) {   // wet: drips hanging from the crown edge + shiny streaks
    for (const [x, y] of [[66, 206], [118, 214], [176, 210], [210, 160], [44, 150], [154, 72]]) s += P(T`M${x} ${y - 6}Q${x + 4} ${y + 1} ${x} ${y + 3}Q${x - 4} ${y + 1} ${x} ${y - 6}Z`, '#E9EEF7', OL('#B5BDD3', 1) + ' opacity="0.95"');
    s += S(T`M${cx - 58} ${cy - 20}q10 -14 26 -16M${cx + 20} ${cy - 86}q12 -6 24 0`, '#EEF1F8', 2.6, ' opacity="0.6"');
  }
  if (rbw) {
    const tw = (x, y, r) => P(T`M${x} ${y - r}Q${x + r * 0.15} ${y - r * 0.15} ${x + r} ${y}Q${x + r * 0.15} ${y + r * 0.15} ${x} ${y + r}Q${x - r * 0.15} ${y + r * 0.15} ${x - r} ${y}Q${x - r * 0.15} ${y - r * 0.15} ${x} ${y - r}Z`, '#FFFDF4');
    s += tw(cx - 50, cy - 64, 9) + tw(cx + 66, cy - 30, 7) + tw(cx - 70, cy + 34, 6) + tw(cx + 22, cy + 64, 7) + tw(cx + 4, cy - 104, 6);
  }
  // the little cloud the tree grows on (covers the trunk foot; flat-ish bottom at the anchor)
  const cp = cloudPal(m);
  s += cloudMass([[70, 404, 18], [96, 392, 26], [130, 386, 32], [166, 392, 26], [192, 404, 18]], cp, { olw: 2.4 });
  s += P(T`M56 406Q58 416 74 416L186 416Q202 416 204 406Q190 412 130 412Q70 412 56 406Z`, cp.u, ' opacity="0.7"');
  return svg(260, 420, s);
}

// =====================================================================================================
// SUN, CLOUDS, RAINBOW
// =====================================================================================================
function sun() {
  const d = rg('h', [[0, '#FFF6DC', 0.9], [0.45, '#FFF2CF', 0.42], [1, '#FFF2CF', 0]]);
  let rays = ''; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, r0 = 54, r1 = i % 2 ? 66 : 72; rays += T`M${100 + Math.cos(a) * r0} ${100 + Math.sin(a) * r0}L${100 + Math.cos(a) * r1} ${100 + Math.sin(a) * r1}`; }
  return svg(200, 200, C(100, 100, 98, 'url(#h)') + S(rays, '#FFF0C4', 6) + C(100, 100, 46, '#FFF2CC', OL('#F2DCA6', 4)) + C(100, 100, 38, '#FFF8E2') + E(86, 84, 13, 8, '#FFFFFF', ' opacity="0.85" transform="rotate(-35 86 84)"'), d);
}
function cloud(type) {
  const blobs = type === 'a' || type === 'rain' ? [[70, 92, 38], [118, 70, 50], [172, 62, 44], [214, 84, 36], [250, 100, 26], [40, 108, 22]] : [[60, 96, 28], [100, 80, 36], [148, 74, 40], [196, 86, 32], [236, 100, 24], [34, 108, 18]];
  let body = blob(blobs);
  body += `M20 106Q20 124 44 124L262 124Q282 124 280 108L276 98L22 98Z`;
  const shade = `M20 112Q24 128 46 128L260 128Q282 128 282 112Q270 118 250 116Q200 122 150 116Q100 122 60 116Q34 118 20 112Z`;
  if (type === 'rain') {   // grey-lilac rain cloud: darker belly, soft lighter top
    return svg(300, 140, P(body, '#BDBACF') + P('M20 100Q24 128 46 128L260 128Q282 128 282 104Q270 112 250 110Q200 116 150 110Q100 116 60 110Q34 112 20 100Z', '#A5A1BC') +
      E(112, 52, 30, 10, '#D3D0E2', ' opacity="0.9"') + E(176, 46, 22, 8, '#D3D0E2', ' opacity="0.8"'));
  }
  // white puff with a soft lilac belly (reads on the pale lower sky)
  return svg(300, 140, P(body, '#FFFFFF') + P(shade, '#E7E1F0', ' opacity="0.95"') +
    E(108, 58, 22, 9, '#FFFFFF', ' opacity="0.9"'));
}
function rainbow() {
  // a soft semi-transparent arc centred at (600, 600), bands outer → inner, legs fade out towards the bottom
  const bands = ['#F2B3AE', '#F5CDA4', '#F4E3A8', '#C4E2B6', '#B2D6EC', '#C8BEE6'];
  const R0 = 560, bw = 17;
  let arcs = '';
  bands.forEach((c, i) => { const rr = R0 - bw * (i + 0.5); arcs += `<path d="${T`M${600 - rr} 600A${rr} ${rr} 0 0 1 ${600 + rr} 600`}" fill="none" stroke="${c}" stroke-width="${bw + 1}"/>`; });
  const defs = `<filter id="b" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="2.2"/></filter>` +
    `<linearGradient id="fd" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="600">${stops([[0, '#FFFFFF'], [0.62, '#FFFFFF'], [1, '#FFFFFF', 0]])}</linearGradient>` +
    `<mask id="mk" maskUnits="userSpaceOnUse" x="0" y="0" width="1200" height="600"><rect x="0" y="0" width="1200" height="600" fill="url(#fd)"/></mask>`;
  return svg(1200, 600, g(g(arcs, ' filter="url(#b)"'), ' opacity="0.55" mask="url(#mk)"'), defs);
}

// =====================================================================================================
// PARTICLES (0 0 32 32)
// =====================================================================================================
function particles() {
  const out = {};
  out.mote = svg(32, 32, C(16, 16, 15, 'url(#m)') + C(16, 16, 3, '#FFFBEE', ' opacity="0.9"'), rg('m', [[0, '#FFF7E2', 0.8], [0.4, '#FFF1D4', 0.3], [1, '#FFF1D4', 0]]));
  out.sparkle = svg(32, 32, C(16, 16, 15, 'url(#k)') + P('M16 1Q17.7 14.3 31 16Q17.7 17.7 16 31Q14.3 17.7 1 16Q14.3 14.3 16 1Z', '#FFF6DA') + P('M16 7.5Q16.9 15.1 24.5 16Q16.9 16.9 16 24.5Q15.1 16.9 7.5 16Q15.1 15.1 16 7.5Z', '#FFFFFF'),
    rg('k', [[0, '#FFF8E0', 0.6], [1, '#FFF8E0', 0]]));
  const starPts = (cx, cy, ro, ri) => { const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? ri : ro; p.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]); } return p; };
  out.star = svg(32, 32, C(16, 16, 15, 'url(#t)') + P(poly(starPts(16, 16.8, 11.5, 5.4)), '#FFF3CF', OL('#FFF3CF', 2.4)) + P(poly(starPts(15.6, 16.2, 6.5, 3)), '#FFFFFF'),
    rg('t', [[0, '#FFF6DA', 0.45], [1, '#FFF6DA', 0]]));
  out.dot = svg(32, 32, C(16, 16, 13, '#FFFFFF') + P('M3 16a13 13 0 1 0 26 0a13 13 0 1 0 -26 0ZM3.6 14.8a11.2 11.2 0 1 0 22.4 0a11.2 11.2 0 1 0 -22.4 0Z', '#DADADA', ' fill-rule="evenodd"') + E(11.5, 11, 4.2, 2.8, '#FFFFFF', ' transform="rotate(-35 11.5 11)"'));
  out.confetti_a = svg(32, 32, `<g transform="rotate(18 16 16)"><rect x="8" y="11" width="16" height="10" rx="2.5" fill="#FFFFFF"/><rect x="8" y="16.5" width="16" height="4.5" rx="2" fill="#D8D8D8"/></g>`);
  out.confetti_b = svg(32, 32, S('M5 21Q9 11 13 19T21 17T27 11', '#DADADA', 4.6) + S('M5 20.3Q9 10.3 13 18.3T21 16.3T27 10.3', '#FFFFFF', 2.6));
  // cloud-land leaves: a round pale-mint leaf and a lighter willow-ish oval leaf (muted, never answer green)
  out.leaf_a = svg(32, 32, `<g transform="rotate(-20 16 16)">` + P('M4 17Q9 5 22 6Q29 7 29 15Q24 26 12 25Q6 24 4 17Z', LEAF.c, OL('#7FA777', 1.6)) +
    P('M4 17Q16 18 29 15Q24 26 12 25Q6 24 4 17Z', LEAF.s, ' opacity="0.45"') + S('M3 18Q15 16 27 11M12 16.5L15 11M18 15L21 9.5M14 17L17 21M20 15.5L23 19', '#7FA777', 1.1, ' opacity="0.85"') + `</g>`);
  out.leaf_b = svg(32, 32, `<g transform="rotate(30 16 16)">` + P('M16 3Q25 10 24 19Q22 27 16 29Q10 27 8 19Q7 10 16 3Z', LEAF.l, OL('#86AE80', 1.6)) +
    P('M16 3Q25 10 24 19Q22 27 16 29Q19 16 16 3Z', LEAF.c, ' opacity="0.6"') + S('M16 30L16 6M16 13L12.5 10.5M16 18L11.5 15M16 13L19.5 10.5M16 18L20.5 15', '#86AE80', 1.1) + `</g>`);
  // fluff: a dandelion seed — a thin stem, a tiny seed and a soft white parachute of fine rays (lilac stem so it reads)
  let rays = ''; for (let i = 0; i < 11; i++) { const a = Math.PI * (1.08 + i * 0.084); rays += T`M16 13L${16 + Math.cos(a) * 12} ${13 + Math.sin(a) * 11}`; }
  let tips = ''; for (let i = 0; i < 11; i++) { const a = Math.PI * (1.08 + i * 0.084); tips += C(16 + Math.cos(a) * 12, 13 + Math.sin(a) * 11, 1.6, '#FFFFFF', ' opacity="0.9"'); }
  out.fluff = svg(32, 32, C(16, 9, 10, 'url(#fl)') + S(rays, '#D9D0E6', 2, ' opacity="0.6"') + S(rays, '#FFFFFF', 1.1, ' opacity="0.95"') + tips + S('M16 13L16 25', '#D6CCE0', 1.4) + E(16, 27, 1.6, 2.6, '#B9A9C4'),
    rg('fl', [[0, '#FFFFFF', 0.55], [1, '#FFFFFF', 0]]));
  // rain: a slanted soft streak (white-lilac, fades at the tail)
  out.rain = svg(32, 32, S('M22 2L10 30', 'url(#r)', 3.2), `<linearGradient id="r" gradientUnits="userSpaceOnUse" x1="22" y1="2" x2="10" y2="30">${stops([[0, '#FFFFFF', 0], [0.5, '#F0EEF8', 0.7], [1, '#FFFFFF', 0.95]])}</linearGradient>`);
  // splash: a flat ring with two tiny hops
  out.splash = svg(32, 32, E(16, 22, 13, 5, 'none', OL('#FFFFFF', 2.2) + ' opacity="0.9"') + E(16, 22, 7, 2.6, 'none', OL('#FFFFFF', 1.4) + ' opacity="0.6"') + C(8, 13, 1.8, '#FFFFFF') + C(24, 12, 1.6, '#FFFFFF') + C(16, 9, 1.4, '#FFFFFF', ' opacity="0.8"'));
  // droplet: a teardrop with a highlight
  out.droplet = svg(32, 32, P('M16 3Q24 15 24 20Q24 28 16 28Q8 28 8 20Q8 15 16 3Z', '#E2EBF6', OL('#AFC0D8', 1.6)) + E(12.5, 19, 2, 3.6, '#FFFFFF', ' opacity="0.9"'));
  // dust: a soft cloud-puff (cream with a lilac fringe)
  out.dust = svg(32, 32, C(13, 18, 10, 'url(#d)') + C(20, 14, 10, 'url(#d)') + C(19, 21, 9, 'url(#d)'), rg('d', [[0, '#FFFCF6', 0.95], [0.6, '#E6DEEE', 0.5], [1, '#E6DEEE', 0]]));
  // petal: a pale cloud-blossom petal (cream-rose, notch + crease)
  out.petal = svg(32, 32, `<g transform="rotate(-25 16 16)">` + P('M16 29Q6 22 7 12Q8 4 13 4Q15 4 16 7Q17 4 19 4Q24 4 25 12Q26 22 16 29Z', '#F8E6E6', OL('#D6B4BE', 1.5)) +
    P('M16 29Q22 22 23 13Q24 7 20 5Q24 12 16 29Z', '#EED3D8', ' opacity="0.7"') + S('M16 27Q15 18 16 9', '#E1BFC8', 1.1, ' opacity="0.8"') + E(12, 12, 2.2, 4, '#FFFFFF', ' opacity="0.8" transform="rotate(15 12 12)"') + `</g>`);
  // hay = CLOUD FLUFF: a small soft white wisp of cloud with a faint lilac edge + belly so it shows on the pale sky
  const wisp = [[9, 19, 5.5], [14.5, 15, 7], [21, 16.5, 6], [25.5, 19.5, 4]];
  out.hay = svg(32, 32, P(blob(wisp), '#CFC4DE', OL('#CFC4DE', 2.2) + ' opacity="0.75"') + P(blob(wisp), '#E8E1F0') +
    P(blob(wisp.map(([x, y, r]) => [x - 0.2, y - r * 0.18, r * 0.88])), '#FFFFFF') + P('M5 21Q16 24 28 21L28 23Q16 25 5 23Z', '#E8E1F0', ' opacity="0.8"') +
    E(12.5, 12.8, 2.4, 1.4, '#FFFFFF') + S('M3 26Q8 24.5 12 26', '#FFFFFF', 1.2, ' opacity="0.8"') + S('M20 26.5Q24 25 28.5 26.5', '#E2DAEC', 1, ' opacity="0.8"'));
  return out;
}

// =====================================================================================================
// WINDMILL WHEEL = the PINWHEEL (0 0 200 200, centre anchor (100, 100)): 4 folded muted-pastel vanes, a cream centre pin
// =====================================================================================================
function windmillWheel() {
  const cx = 100, cy = 100, R1 = 92;
  const ol = '#9C90AE';
  const vanes = [['#F1D0BD', '#DDB3A0'], ['#D8CFE8', '#BCB0D4'], ['#CCE3C6', '#AACBA3'], ['#F2E6C0', '#D9C894']];   // peach, lilac, mint, butter (muted)
  let s = C(cx, cy, 96, 'url(#wg)');
  for (let i = 0; i < 4; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 2;
    const p = (ang, r) => [cx + Math.cos(ang) * r, cy + Math.sin(ang) * r];
    const tip = p(a, R1), fold = p(a + Math.PI / 2 * 0.62, R1 * 0.62), base = p(a + Math.PI / 2, 10), c0 = p(a - 0.25, 8);
    const [col, shd] = vanes[i];
    // the vane: centre → tip (curving outer edge) → fold corner → back to the centre
    s += P(T`M${c0[0]} ${c0[1]}L${tip[0]} ${tip[1]}Q${p(a + 0.55, R1 * 0.98)[0]} ${p(a + 0.55, R1 * 0.98)[1]} ${fold[0]} ${fold[1]}L${base[0]} ${base[1]}Z`, col, OL(ol, 2.6));
    // the folded flap (darker) from the tip back toward the centre
    s += P(T`M${tip[0]} ${tip[1]}Q${p(a + 0.4, R1 * 0.55)[0]} ${p(a + 0.4, R1 * 0.55)[1]} ${cx} ${cy}L${base[0]} ${base[1]}L${fold[0]} ${fold[1]}Q${p(a + 0.55, R1 * 0.98)[0]} ${p(a + 0.55, R1 * 0.98)[1]} ${tip[0]} ${tip[1]}Z`, shd, ' opacity="0.75"');
    s += S(T`M${p(a + 0.05, 22)[0]} ${p(a + 0.05, 22)[1]}L${p(a + 0.02, R1 * 0.78)[0]} ${p(a + 0.02, R1 * 0.78)[1]}`, '#FFFFFF', 3, ' opacity="0.6"');
  }
  s += C(cx, cy, 13, '#FBF5E8', OL(ol, 3)) + C(cx - 3.5, cy - 3.5, 4, '#FFFFFF') + C(cx, cy, 3.2, '#CFC3DC');
  return svg(200, 200, s, rg('wg', [[0, '#FFFFFF', 0.35], [0.7, '#FFFFFF', 0.12], [1, '#FFFFFF', 0]]));
}

// =====================================================================================================
function main() {
  const env = path.join(A, 'env'), par = path.join(A, 'particles');
  fs.mkdirSync(env, { recursive: true }); fs.mkdirSync(par, { recursive: true });
  const wr = (dir, n, s) => fs.writeFileSync(path.join(dir, n + '.svg'), s);
  for (const m of MOODS) { wr(env, 'far_' + m, far(m)); wr(env, 'mid_' + m, mid(m)); wr(env, 'ground_' + m, ground(m)); wr(env, 'tree_' + m, tree(m)); }
  wr(env, 'sun', sun()); wr(env, 'cloud_a', cloud('a')); wr(env, 'cloud_b', cloud('b')); wr(env, 'cloud_rain', cloud('rain')); wr(env, 'rainbow', rainbow()); wr(env, 'windmill_wheel', windmillWheel());
  const ps = particles();
  for (const k of Object.keys(ps)) wr(par, k, ps[k]);
  console.log('wrote env (' + MOODS.length * 4 + ' layers + sun, clouds, rainbow, pinwheel) and particles: ' + Object.keys(ps).join(', '));
}
// SEA / SAND / SAND_BOTTOM are the old table names the render copies: SEA = MEADOW (cloud sea fill), SAND = LAWN (cloud
// meadow), SAND_BOTTOM = LAWN_BOTTOM (sky lane bottom)
module.exports = { MOODS, SKY, MEADOW, LAWN, LAWN_SHADE, LAWN_BOTTOM, LANE, SEA: MEADOW, SAND: LAWN, SAND_SHADE: LAWN_SHADE, SAND_BOTTOM: LAWN_BOTTOM, RIM, HAZE, MID_BASE, GROUND_LINE, FAR_BOTTOM, HORIZON, WL, PY, PALM, WINDMILL, LANE_TOP, TRACK_TOP: LANE_TOP };
if (require.main === module) main();
