// Kem's Candy Hide & Seek: environment + particle art generator (original, procedurally laid out flat-cartoon SVGs).
// Writes game/assets/default/env/{far,village,street}_{morning,noon,sunset,night}.svg, village_glow.svg, fountain, bench,
// candy_shop(+_night), lamp(+_on), moon, sun, cloud_a..c  and  game/assets/default/particles/{mote, sparkle, bubble,
// petal, firefly, star, puff, crumb, sprinkle, confetti_a, confetti_b, snow}.svg                       (DESIGN §0, §4.3)
// Usage: node tools/art_env.js        Preview scenes + seam proof: node tools/env_scenes.js
//
// Tiling: every object that crosses the left/right edge of a tileable file is drawn again at x±1200 (wrap()); edge
// curves use whole-number periods over 1200 px, so the left and right edges match exactly. The four times of day share
// ONE layout per layer; only the lighting changes: each colour goes through LIGHT[t] (morning misty pink, noon as is,
// sunset warm orange-lilac, night deep blue) and distant things are mixed towards the sky's bottom colour (haze).
// Lit windows are exempt from the night tint, and village_glow.svg holds ONLY the windows + halos so the renderer can
// draw it after its darkness overlay (alpha = ambient.lamps).
// Colour rule (DESIGN §0.2): pastel and less saturated than every answer colour — the hiding places and hats must pop.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
const TIMES = ['morning', 'noon', 'sunset', 'night'];
const f = n => (Math.round(n * 10) / 10).toString();

// ---------------- helpers ----------------
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const P = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const circ = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${extra}/>`;
const ell = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
const strokeP = (d, col, w, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const SW = (col, w) => ` stroke="${col}" stroke-width="${f(w)}" stroke-linejoin="round"`;
const poly = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z';
const line = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L');
function svg(w, h, body, defs = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
}
function wrap(x, half, fn) { let o = fn(x); if (x + half > W) o += fn(x - W); if (x - half < 0) o += fn(x + W); return o; }
const rg = (id, stops, extra = '') => `<radialGradient id="${id}"${extra}>` + stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${a}"` : ''}/>`).join('') + '</radialGradient>';
const lgr = (id, stops, extra = '') => `<linearGradient id="${id}"${extra}>` + stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${a}"` : ''}/>`).join('') + '</linearGradient>';
// a tileable wavy edge: y(x) = base + Σ a·sin(2πkx/1200 + p), integer k
const waveY = (base, terms) => x => base + terms.reduce((s, [a, k, p]) => s + a * Math.sin(2 * Math.PI * k * x / W + p), 0);
const edgePts = (fy, step = 20) => { const pts = []; for (let x = 0; x <= W; x += step) pts.push([x, fy(x)]); return pts; };

// ---------------- colour + lighting ----------------
const hx = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const toHex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
const mixC = (a, b, u) => { const x = hx(a), y = hx(b); return toHex(x.map((v, i) => v + (y[i] - v) * u)); };
// sky per time (DESIGN §0.2): [top, bottom] (+ sunset's lilac upper band is stop 0 of a 3-stop gradient)
const SKY = { morning: ['#FAD9E2', '#FFF1DA'], noon: ['#8FD3F7', '#E6F6FF'], sunset: ['#B9A2D8', '#F59E7A', '#F9D3A8'], night: ['#1F2550', '#3B3F7A'] };
const skyBot = t => SKY[t][SKY[t].length - 1];
const LIGHT = {
  morning: c => mixC(mixC(c, '#F5C3CF', 0.13), '#FFF4E8', 0.10),
  noon: c => c,
  sunset: c => mixC(mixC(c, '#F0A07C', 0.22), '#A890CC', 0.10),
  night: c => { const [r, g, b] = hx(c); return mixC(toHex([r * 0.52, g * 0.56, b * 0.74]), '#323A78', 0.24); },
};
const tone = (t, haze = 0) => c => { let x = LIGHT[t](c); if (haze) x = mixC(x, skyBot(t), haze * (t === 'night' ? 0.55 : 1)); return x; };
// base (noon) palette, DESIGN §0.2 candy pastels
const C = {
  lawn: '#BFE6D3', lawnSh: '#AAD9C2', lawnHi: '#D3EFE2', lawnLine: '#9CCDB4',
  path: '#F2DDB8', cob: '#EED3A6', cobB: '#E8CB9C', cobLine: '#D6B585', cobHi: '#F8EAD0', cobDot: '#D2AE7C',
  wall: '#D9A46A', wallSh: '#C48F57', wallLine: '#A8743F',
  icing: '#FFF8EC', icingSh: '#EDE2D2',
  roofs: ['#E8BCA9', '#D3CAE0', '#AFD8C4', '#C99D84'], roofLine: ['#C9967F', '#AFA4C4', '#86B9A0', '#A67A62'],
  glass: '#DCE9EC', glassSh: '#C5D7DC', door: '#8B5E3C', doorLine: '#5C3B24',
  stick: '#FBF4E8', stickLine: '#D9C8AE', cane: '#E3ABA5',
  lolli: [['#FFF1DA', '#F0C3B2'], ['#F5EEF7', '#CFC4E0'], ['#F3FBF6', '#A9D7C1']], lolliLine: ['#D9AE93', '#ADA2C3', '#8EBDA6'],
  floss: '#E6D9EB', flossSh: '#D3C4DC', flossHi: '#F4ECF5',
  hill: '#D5ECDC', hillSh: '#C3E1CD',
  river: '#C29C80', riverHi: '#D8BBA2', riverSh: '#AE8A6E',
  biscuit: '#E3B878', biscuitSh: '#CFA162', biscuitLine: '#B08348',
  candy: ['#F0BFB0', '#D4C8E6', '#A9D7C1', '#F3DEA7', '#F4C9D6'],
};
const LIT = { glass: '#FFDB98', core: '#FFF1CA', bar: '#C9945C', halo: '#FFD58A' };

// ================= village pieces =================
function cottage(T, x, b, s, v, lit, wins) {
  const w = 110 * s, wh = 74 * s, x0 = x - w / 2, x1 = x + w / 2, top = b - wh, ri = v % C.roofs.length;
  const roof = T(C.roofs[ri]), roofL = T(C.roofLine[ri]), wl = T(C.wallLine), ic = T(C.icing), icS = T(C.icingSh);
  const body = `M${f(x0)} ${f(b)}V${f(top + 6 * s)}Q${f(x0)} ${f(top)} ${f(x0 + 6 * s)} ${f(top)}H${f(x1 - 6 * s)}Q${f(x1)} ${f(top)} ${f(x1)} ${f(top + 6 * s)}V${f(b)}Z`;
  let o = ell(x, b + 1, w * 0.56, 4 * s, '#000000', ' opacity="0.07"');
  o += P(body, T(C.wall)) + P(`M${f(x1 - w * 0.2)} ${f(top + 2)}H${f(x1 - 1.5)}V${f(b - 1)}H${f(x1 - w * 0.2)}Z`, T(C.wallSh));
  // icing corner trim + base strip
  o += strokeP(`M${f(x0 + 4 * s)} ${f(b - 5 * s)}H${f(x1 - 4 * s)}`, ic, 4 * s, ' opacity="0.9"');
  o += strokeP(body.replace(/Z$/, ''), wl, 2.6);
  // roof
  const eave = top + 5 * s, ov = 11 * s;
  if (v % 2 === 0) {
    const peak = top - 56 * s, rp = `M${f(x0 - ov)} ${f(eave)}L${f(x)} ${f(peak)}L${f(x1 + ov)} ${f(eave)}Z`;
    o += P(rp, roof, SW(roofL, 2.6));
    o += P(`M${f(x)} ${f(peak + 6 * s)}L${f(x1 + ov - 8 * s)} ${f(eave - 2 * s)}H${f(x + 14 * s)}Z`, roofL, ' opacity="0.35"');
    o += strokeP(`M${f(x0 - ov)} ${f(eave)}L${f(x)} ${f(peak)}L${f(x1 + ov)} ${f(eave)}`, icS, 10 * s) + strokeP(`M${f(x0 - ov)} ${f(eave - 1.5 * s)}L${f(x)} ${f(peak - 1.5 * s)}L${f(x1 + ov)} ${f(eave - 1.5 * s)}`, ic, 7.5 * s);
    // drips hanging off both slopes
    for (const side of [-1, 1]) for (const u of [0.2, 0.42, 0.63, 0.84]) {
      const px = x + side * (w / 2 + ov) * u, py = peak + (eave - peak) * u, dl = (u * 7 % 3 + 4) * s;
      o += P(`M${f(px - 3.6 * s)} ${f(py)}V${f(py + dl)}a${f(3.6 * s)} ${f(3.6 * s)} 0 0 0 ${f(7.2 * s)} 0V${f(py)}Z`, ic);
    }
    o += circ(x, peak - 3 * s, 6 * s, T(C.candy[(v + 1) % 5]), SW(roofL, 1.8)) + circ(x - 2 * s, peak - 5 * s, 1.8 * s, '#FFFFFF', ' opacity="0.7"');
  } else {
    const rh = 48 * s, rp = `M${f(x0 - ov)} ${f(eave)}A${f(w / 2 + ov)} ${f(rh)} 0 0 1 ${f(x1 + ov)} ${f(eave)}Z`;
    o += P(rp, roof, SW(roofL, 2.6));
    o += P(`M${f(x + 10 * s)} ${f(eave - rh + 6 * s)}A${f(w / 2)} ${f(rh - 6 * s)} 0 0 1 ${f(x1 + ov - 4 * s)} ${f(eave - 1)}H${f(x + 30 * s)}Z`, roofL, ' opacity="0.3"');
    for (let i = 0; i < 7; i++) { const a = Math.PI * (0.18 + i * 0.105), rx = (w / 2 + ov) * 0.62, ry = rh * 0.62; o += `<rect x="${f(x - Math.cos(a) * rx - 1.6 * s)}" y="${f(eave - Math.sin(a) * ry - 4 * s)}" width="${f(3.2 * s)}" height="${f(8 * s)}" rx="${f(1.6 * s)}" fill="${ic}" opacity="0.85" transform="rotate(${(i * 47) % 90 - 45} ${f(x - Math.cos(a) * rx)} ${f(eave - Math.sin(a) * ry)})"/>`; }
    // scalloped icing along the eave
    const n = Math.max(5, Math.round((w + 2 * ov) / (12 * s))), step = (w + 2 * ov) / n;
    let sc = `M${f(x0 - ov)} ${f(eave - 4 * s)}`;
    for (let i = 0; i < n; i++) sc += `a${f(step / 2)} ${f(step / 2)} 0 0 0 ${f(step)} 0`;
    o += P(sc + `V${f(eave - 7 * s)}H${f(x0 - ov)}Z`, ic, SW(icS, 1.6));
  }
  // round window (+ a second square one on wide houses) and an arched door
  const win = (wx, wy, r) => {
    wins.push({ x: wx, y: wy, r });
    o += circ(wx, wy, r + 2.6 * s, ic, SW(icS, 1.2));
    o += circ(wx, wy, r, lit ? LIT.glass : T(C.glass));
    if (lit) o += circ(wx, wy, r * 0.55, LIT.core, ' opacity="0.9"');
    else o += P(`M${f(wx - r)} ${f(wy)}A${f(r)} ${f(r)} 0 0 1 ${f(wx + r)} ${f(wy)}Z`, T(C.glassSh), ' opacity="0.6"');
    o += strokeP(`M${f(wx - r)} ${f(wy)}H${f(wx + r)}M${f(wx)} ${f(wy - r)}V${f(wy + r)}`, lit ? LIT.bar : wl, 1.8 * s);
  };
  const doorL = v % 3 === 1;
  win(x + (doorL ? 0.2 : -0.2) * w, top + wh * 0.42, 11 * s);
  const dx = x + (doorL ? -0.22 : 0.22) * w, dw = 24 * s, dh = 40 * s;
  o += P(`M${f(dx - dw / 2)} ${f(b)}V${f(b - dh + dw / 2)}A${f(dw / 2)} ${f(dw / 2)} 0 0 1 ${f(dx + dw / 2)} ${f(b - dh + dw / 2)}V${f(b)}Z`, T(C.door)) + strokeP(`M${f(dx - dw / 2)} ${f(b - 1)}V${f(b - dh + dw / 2)}A${f(dw / 2)} ${f(dw / 2)} 0 0 1 ${f(dx + dw / 2)} ${f(b - dh + dw / 2)}V${f(b - 1)}`, ic, 3 * s);
  o += circ(dx + dw * 0.25, b - dh * 0.42, 2 * s, ic);
  return o;
}
function lolliTree(T, x, b, s, k) {
  const [cA, cB] = C.lolli[k % 3], ln = T(C.lolliLine[k % 3]), r = 24 * s, cy = b - 72 * s - r;
  let o = ell(x, b + 1, 12 * s, 3 * s, '#000000', ' opacity="0.07"');
  o += `<rect x="${f(x - 3 * s)}" y="${f(cy)}" width="${f(6 * s)}" height="${f(b - cy)}" rx="${f(3 * s)}" fill="${T(C.stick)}" stroke="${T(C.stickLine)}" stroke-width="1.6"/>`;
  o += circ(x, cy, r, T(cA), SW(ln, 2.4));
  const sp = []; for (let a = 0; a <= Math.PI * 2 * 2.3; a += 0.25) { const rr = r * 0.92 * a / (Math.PI * 2 * 2.3); sp.push([x + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
  o += strokeP(line(sp), T(cB), 5.2 * s);
  o += ell(x - r * 0.4, cy - r * 0.45, r * 0.28, r * 0.16, '#FFFFFF', ` opacity="0.55" transform="rotate(-35 ${f(x - r * 0.4)} ${f(cy - r * 0.45)})"`);
  return o;
}
function caneTree(T, x, b, s, dir = 1) {
  const h = 92 * s, rr = 15 * s, d = `M${f(x)} ${f(b)}V${f(b - h)}A${f(rr)} ${f(rr)} 0 0 ${dir > 0 ? 1 : 0} ${f(x + dir * 2 * rr)} ${f(b - h)}V${f(b - h + 12 * s)}`;
  return ell(x + dir * rr * 0.5, b + 1, 12 * s, 3 * s, '#000000', ' opacity="0.07"') + strokeP(d, T(C.stickLine), 13 * s) + `<path d="${d}" fill="none" stroke="${T(C.stick)}" stroke-width="${f(10 * s)}" stroke-linecap="round"/>` +
    `<path d="${d}" fill="none" stroke="${T(C.cane)}" stroke-width="${f(10 * s)}" stroke-dasharray="${f(6 * s)} ${f(8 * s)}"/>`;
}
function flossTree(T, x, b, s) {
  const cy = b - 70 * s;
  let o = ell(x, b + 1, 16 * s, 3.5 * s, '#000000', ' opacity="0.07"');
  o += `<rect x="${f(x - 3.5 * s)}" y="${f(cy)}" width="${f(7 * s)}" height="${f(b - cy)}" rx="${f(3 * s)}" fill="${T(C.stick)}" stroke="${T(C.stickLine)}" stroke-width="1.6"/>`;
  o += `<path d="M${f(x)} ${f(cy)}V${f(b)}" stroke="${T(C.cane)}" stroke-width="${f(7 * s)}" stroke-dasharray="${f(5 * s)} ${f(7 * s)}"/>`;
  const puffs = [[-26, 0, 22], [0, -14, 28], [26, -2, 22], [-12, 10, 20], [14, 10, 20]];
  o += puffs.map(([dx, dy, r]) => circ(x + dx * s, cy + dy * s - 10 * s, r * s + 2, T(C.flossSh))).join('');
  o += puffs.map(([dx, dy, r]) => circ(x + dx * s, cy + dy * s - 12 * s, r * s, T(C.floss))).join('');
  o += circ(x - 10 * s, cy - 34 * s, 9 * s, T(C.flossHi), ' opacity="0.8"') + circ(x - 26 * s, cy - 16 * s, 6 * s, T(C.flossHi), ' opacity="0.7"');
  return o;
}

// ================= far_<t>.svg (0 0 1200 420) =================
const FAR_M = [[110, 214, 190, 0], [340, 246, 170, 1], [560, 206, 200, 2], [820, 238, 180, 0], [1030, 222, 190, 1]];
function genFar(t) {
  const Tm = tone(t, 0.40), Tc = tone(t, 0.26), Ts = tone(t, 0.2);
  const MC = [['#E8D0DF', '#D9BDD0', '#F7EAF2'], ['#D8CFE8', '#C6BBDB', '#EEE9F6'], ['#F0D6CC', '#E0C0B4', '#FBEDE8']];
  let o = '', defs = '', cid = 0;
  // cotton-candy mountains: a soft rounded peak, a fluffy spun-sugar cap and a couple of swirl lines
  for (const [cx, top, hw, ci] of FAR_M) {
    const [c, sh, hi] = MC[ci].map(Tm);
    o += wrap(cx, hw + 10, xx => {
      const L = xx - hw, R = xx + hw, k = cid++;
      const body = `M${f(L)} 421C${f(L + hw * 0.45)} ${f(420 - (420 - top) * 0.45)} ${f(xx - hw * 0.28)} ${f(top + 8)} ${f(xx)} ${f(top)}C${f(xx + hw * 0.3)} ${f(top + 8)} ${f(R - hw * 0.42)} ${f(420 - (420 - top) * 0.45)} ${f(R)} 421Z`;
      defs += `<clipPath id="m${k}"><path d="${body}"/></clipPath>`;
      let s = P(body, c);
      s += `<g clip-path="url(#m${k})">`;
      s += P(`M${f(xx + 4)} ${f(top - 4)}C${f(xx + hw * 0.1)} ${f(top + 80)} ${f(xx - hw * 0.05)} ${f(top + 140)} ${f(xx + hw * 0.18)} 421H${f(R + 4)}V${f(top - 4)}Z`, sh, ' opacity="0.6"');
      s += strokeP(`M${f(xx - hw * 0.5)} ${f(top + 120)}Q${f(xx)} ${f(top + 92)} ${f(xx + hw * 0.55)} ${f(top + 128)}M${f(xx - hw * 0.72)} ${f(top + 176)}Q${f(xx)} ${f(top + 146)} ${f(xx + hw * 0.8)} ${f(top + 186)}`, hi, 5, ' opacity="0.55"');
      s += '</g>';
      // spun-sugar cap
      for (const [u, dy, r] of [[-0.16, 26, 0.13], [0, 12, 0.15], [0.17, 28, 0.12], [-0.06, 34, 0.12], [0.08, 36, 0.12]]) s += circ(xx + u * hw, top + dy, r * hw, hi);
      s += circ(xx - 0.05 * hw, top + 14, 0.06 * hw, '#FFFFFF', ' opacity="0.45"');
      return s;
    });
  }
  // the cake castle with wafer towers (single, away from the tile edge)
  const castle = (cx, sc, small) => {
    const b = 336, lit = t === 'night' || t === 'sunset';
    const cake = Tc('#F6E3C8'), cakeSh = Tc('#E8CDAE'), fr = Tc('#FFF7EC'), wafer = Tc('#E6C38E'), waferL = Tc('#C9A06A'), ln = Tc('#C9A985'), cher = Tc('#EBB5A8');
    const winC = lit ? (t === 'night' ? LIT.glass : mixC(Tc(C.glass), LIT.glass, 0.5)) : Tc('#CFC3D6');
    const tower = (x0, x1, y0) => {
      let s = `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${b - y0}" fill="${wafer}" stroke="${ln}" stroke-width="2"/>`;
      let g = ''; for (let y = y0 + 9; y < b; y += 9) g += `M${x0} ${y}H${x1}`; for (let x = x0 + 8; x < x1; x += 8) g += `M${x} ${y0}V${b}`;
      s += strokeP(g, waferL, 1.3, ' opacity="0.7"');
      const m = (x0 + x1) / 2, hw = (x1 - x0) / 2;
      s += ell(m, y0 - 2, hw + 6, 8, fr) + ell(m, y0 - 12, hw, 8, fr) + ell(m, y0 - 21, hw * 0.62, 7, fr) + P(`M${m - 5} ${y0 - 26}Q${m} ${y0 - 40} ${m + 4} ${y0 - 26}Z`, fr);
      s += strokeP(`M${m - hw - 4} ${y0 + 1}Q${m} ${y0 + 6} ${m + hw + 4} ${y0 + 1}`, Tc(C.icingSh), 1.6);
      s += P(`M${m - 5} ${y0 + 34}V${y0 + 28}a5 5 0 0 1 10 0V${y0 + 34}Z`, winC);
      return s;
    };
    o += `<g transform="translate(${cx} ${b}) scale(${sc}) translate(${-cx} ${-b})">`;
    if (small) o += tower(cx + 62, cx + 92, 246); else o += tower(cx - 120, cx - 86, 226) + tower(cx + 86, cx + 120, 238);
    const tier = (hw, y0, y1, drips) => {
      let s = `<rect x="${cx - hw}" y="${y0}" width="${2 * hw}" height="${y1 - y0}" rx="5" fill="${cake}" stroke="${ln}" stroke-width="2"/>`;
      s += `<rect x="${cx + hw * 0.45}" y="${y0 + 2}" width="${hw * 0.55 - 1}" height="${y1 - y0 - 3}" fill="${cakeSh}"/>`;
      s += strokeP(`M${cx - hw + 3} ${(y0 + y1) / 2 + 4}H${cx + hw - 3}`, cher, 3, ' opacity="0.7"');
      let d = `M${cx - hw - 3} ${y0 - 3}H${cx + hw + 3}V${y0 + 5}`;
      for (let i = 0; i < drips; i++) { const x = cx + hw + 3 - (i + 0.5) * (2 * hw + 6) / drips, dl = 4 + (i * 5 % 7); d += `L${f(x + 4)} ${y0 + 5}V${f(y0 + 5 + dl)}a4 4 0 0 1 -8 0V${y0 + 5}`; }
      return s + P(d + `L${cx - hw - 3} ${y0 + 5}Z`, fr);
    };
    if (small) o += tier(56, 290, b, 8) + tier(38, 258, 290, 6) + circ(cx, 250, 8, fr) + circ(cx, 240, 6, cher, SW(Tc('#C9928A'), 1.5));
    else o += tier(78, 286, b, 11) + tier(56, 250, 286, 8) + tier(36, 220, 250, 5);
    if (!small) o += circ(cx, 210, 9, fr) + circ(cx, 199, 7, cher, SW(Tc('#C9928A'), 1.5)) + strokeP(`M${cx} 192Q${cx + 4} 185 ${cx + 9} 183`, Tc('#A8743F'), 1.6);
    for (const [x, y] of small ? [[cx - 30, 312], [cx + 30, 312], [cx - 14, 272], [cx + 14, 272]] : [[cx - 50, 312], [cx - 18, 312], [cx + 18, 312], [cx + 50, 312], [cx - 28, 270], [cx + 28, 270], [cx, 238]]) o += P(`M${x - 6} ${y + 9}V${y}a6 6 0 0 1 12 0V${y + 9}Z`, winC);
    o += P(`M${cx - 11} ${b}V${b - 18}a11 11 0 0 1 22 0V${b}Z`, Tc('#B48A6A'));
    o += '</g>';
  };
  castle(1010, 0.95, true);
  castle(620, 1.15, false);
  // ice-cream-scoop hills with drippy rims over a soft base band
  const sb = waveY(392, [[4, 3, 0.4], [3, 7, 1.3]]);
  o += P(poly([[0, 421], ...edgePts(sb), [W, 421]]), Ts('#CFE7D8'));
  const SC = [['#C9E8D8', '#B2D9C5'], ['#FBEBCF', '#EBD6B3'], ['#F4D3C5', '#E3BBA9'], ['#E0CDBE', '#CDB6A2']];
  const r2 = rng(5);
  for (let i = 0; i < 9; i++) {
    const cx = i * 133 + 40 + r2() * 50, rr = 44 + r2() * 22, cy = 386 - r2() * 10, [c, sh] = SC[i % 4].map(Ts);
    o += wrap(cx, rr + 8, xx => {
      let s = P(`M${f(xx - rr)} ${f(cy)}A${f(rr)} ${f(rr * 0.8)} 0 0 1 ${f(xx + rr)} ${f(cy)}Z`, c);
      s += P(`M${f(xx + rr * 0.15)} ${f(cy - rr * 0.78)}A${f(rr)} ${f(rr * 0.8)} 0 0 1 ${f(xx + rr)} ${f(cy)}H${f(xx + rr * 0.45)}Z`, sh, ' opacity="0.6"');
      let d = `M${f(xx - rr - 4)} ${f(cy - 4)}H${f(xx + rr + 4)}V${f(cy + 4)}`; const n = Math.round(rr / 14);
      for (let k = 0; k < n; k++) { const x = xx + rr + 4 - (k + 0.5) * (2 * rr + 8) / n, dl = 4 + ((i + k) * 7 % 9); d += `L${f(x + 6)} ${f(cy + 4)}V${f(cy + 4 + dl)}a6 6 0 0 1 -12 0V${f(cy + 4)}`; }
      s += P(d + `L${f(xx - rr - 4)} ${f(cy + 4)}Z`, c, SW(sh, 1.4));
      s += ell(xx - rr * 0.42, cy - rr * 0.48, rr * 0.18, rr * 0.08, '#FFFFFF', ` opacity="0.45" transform="rotate(-30 ${f(xx - rr * 0.42)} ${f(cy - rr * 0.48)})"`);
      return s;
    });
  }
  // haze over the foot of the layer
  defs += lgr('hz', [[0, skyBot(t), 0], [1, skyBot(t), t === 'night' ? 0.25 : 0.45]], ' x1="0" y1="0" x2="0" y2="1"');
  o += `<rect x="0" y="240" width="${W}" height="181" fill="url(#hz)"/>`;
  return svg(W, 420, o, defs);
}

// ================= village_<t>.svg (0 0 1200 360) + village_glow.svg =================
// [kind, x, base, scale, variant]
const VLAY = [
  // back row (smaller, hazier)
  ['h', 70, 262, 0.55, 1], ['l', 165, 262, 0.55, 1], ['h', 300, 262, 0.6, 2], ['c', 395, 262, 0.55, 1], ['h', 520, 262, 0.55, 3],
  ['f', 640, 262, 0.55], ['h', 880, 262, 0.6, 0], ['l', 975, 262, 0.55, 2], ['h', 1100, 262, 0.55, 5],
  // front row
  ['h', 150, 302, 0.92, 0], ['l', 285, 302, 0.85, 0], ['h', 410, 302, 0.8, 3], ['c', 525, 302, 0.82, -1],
  ['f', 700, 302, 0.8], ['h', 830, 302, 0.98, 4], ['l', 960, 302, 0.8, 2], ['h', 1070, 302, 0.82, 1], ['c', 1168, 302, 0.82, 1],
];
function genVillage(t, glowOnly = false) {
  const T = tone(t), Tb = tone(t, 0.2), lit = t === 'night', wins = [], winsBack = [];
  let o = '';
  // soft back hills (opaque: hides the far layer's foot)
  const hb = waveY(232, [[10, 2, 0.6], [6, 5, 2.1], [3, 9, 0.2]]);
  o += P(poly([[0, 361], ...edgePts(hb), [W, 361]]), Tb(C.hill));
  o += P(poly([[0, 361], ...edgePts(x => hb(x) + 14 + 4 * Math.sin(2 * Math.PI * 3 * x / W)), [W, 361]]), Tb(C.hillSh), ' opacity="0.5"');
  const lawnTop = waveY(282, [[3, 4, 1.0], [2, 11, 0.3]]);
  const put = (T2, it, wl) => {
    const [k, x, b, s, v] = it, half = k === 'h' ? 80 * s : 50 * s;
    return wrap(x, half, xx => k === 'h' ? cottage(T2, xx, b, s, v, lit, wl) : k === 'l' ? lolliTree(T2, xx, b, s, v) : k === 'c' ? caneTree(T2, xx, b, s, v || 1) : flossTree(T2, xx, b, s));
  };
  for (const it of VLAY.slice(0, 9)) o += put(Tb, it, winsBack);
  // front lawn band, river + bridge, near bank
  o += P(poly([[0, 361], ...edgePts(lawnTop), [W, 361]]), T(C.lawn));
  o += strokeP(line(edgePts(lawnTop)), T(C.lawnLine), 1.6, ' opacity="0.6"');
  for (const it of VLAY.slice(9)) o += put(T, it, wins);
  const rt = waveY(311, [[2, 3, 0.2], [1.5, 8, 1.1]]), rb = waveY(329, [[2.5, 2, 1.7], [1.5, 7, 0.5]]);
  o += P(poly([...edgePts(rt), ...edgePts(rb).reverse()]), T(C.river));
  o += P(poly([...edgePts(x => rb(x) - 4), ...edgePts(rb).reverse()]), T(C.riverSh), ' opacity="0.6"');
  for (const [x0, y, l] of [[40, 318, 60], [250, 321, 40], [470, 317, 70], [720, 320, 50], [930, 318, 60], [1110, 321, 40]]) o += strokeP(`M${x0} ${y}q${l / 4} -3 ${l / 2} 0t${l / 2} 0`, T(C.riverHi), 2.2, ' opacity="0.8"');
  o += strokeP(line(edgePts(rt)), T(C.icing), 2, ' opacity="0.5"');
  // biscuit bridge (arch face-on) with an icing rail
  {
    const bx = 610, bl = T(C.biscuitLine);
    o += P(`M${bx - 62} 334V306Q${bx} 290 ${bx + 62} 306V334H${bx + 38}A38 24 0 0 0 ${bx - 38} 334Z`, T(C.biscuit), SW(bl, 2.4));
    o += P(`M${bx + 30} 300Q${bx + 50} 301 ${bx + 62} 306V334H${bx + 38}Q${bx + 36} 318 ${bx + 26} 312Z`, T(C.biscuitSh), ' opacity="0.7"');
    for (const [dx, dy] of [[-48, 314], [-30, 304], [-10, 300], [12, 300], [32, 304], [50, 314], [-50, 326], [50, 326]]) o += circ(bx + dx, dy, 1.8, T(C.biscuitLine));
    o += strokeP(`M${bx - 64} 304Q${bx} 288 ${bx + 64} 304`, T(C.icing), 4.5);
    o += strokeP(`M${bx - 60} 304V292M${bx - 30} 296V284M${bx} 293V281M${bx + 30} 296V284M${bx + 60} 304V292`, T(C.icing), 3.2);
    o += strokeP(`M${bx - 60} 292Q${bx} 276 ${bx + 60} 292`, T(C.icing), 3.2);
  }
  const bank = waveY(338, [[1.5, 5, 0.9]]);
  o += P(poly([[0, 361], ...edgePts(bank), [W, 361]]), T(C.lawn));
  o += strokeP(line(edgePts(bank)), T(C.lawnHi), 2, ' opacity="0.8"');
  if (!glowOnly) return svg(W, 360, o);
  // glow-only file: just the lit windows (front + back) and soft halos; transparent elsewhere
  let g = '';
  for (const w of [...winsBack, ...wins]) g += circ(w.x, w.y, w.r * 3.2, 'url(#wg)');
  for (const w of [...winsBack, ...wins]) g += circ(w.x, w.y, w.r, LIT.glass) + circ(w.x, w.y, w.r * 0.55, LIT.core, ' opacity="0.9"') + strokeP(`M${f(w.x - w.r)} ${f(w.y)}H${f(w.x + w.r)}M${f(w.x)} ${f(w.y - w.r)}V${f(w.y + w.r)}`, LIT.bar, 1.6);
  return svg(W, 360, g, rg('wg', [[0, LIT.halo, 0.55], [0.4, LIT.halo, 0.22], [1, LIT.halo, 0]]));
}

// ================= street_<t>.svg (0 0 1200 300) =================
// y 0..40 fades in from transparent (blends into the renderer's GROUND fill), y 60..230 = quiet mint lawn where the
// hiding places stand, y ≈ 232..300 = the cookie-cobble path (Kem, fountain and bench stand on it).
const PATH_TOP = waveY(234, [[3, 2, 0.4], [2, 5, 1.9]]);
function genStreet(t) {
  const T = tone(t), r = rng(23);
  const defs = lgr('fade', [[0, T(C.lawn), 0], [0.6, T(C.lawn), 1]], ' x1="0" y1="0" x2="0" y2="1"') + lgr('lw', [[0, T(C.lawn)], [1, T(C.lawnSh)]], ' x1="0" y1="0" x2="0" y2="1"');
  let o = `<rect x="0" y="0" width="${W}" height="60" fill="url(#fade)"/><rect x="0" y="36" width="${W}" height="264" fill="url(#lw)"/>`;
  // very soft lawn bands + sugar sparkle specks (quiet)
  o += P(poly([[0, 300], ...edgePts(waveY(150, [[8, 2, 0.7], [5, 3, 2.2]])), [W, 300]]), T(C.lawnSh), ' opacity="0.35"');
  let dots = ''; for (let i = 0; i < 70; i++) { const x = r() * W, y = 50 + r() * 175; dots += `M${f(x)} ${f(y)}h0.1`; }
  o += strokeP(dots, T(C.lawnHi), 3, ' opacity="0.8"');
  // tiny candies at the top edge of the lawn (far from the hiding-place zone)
  const candy = (x, y, k, s) => {
    const c = T(C.candy[k % 5]), ln = mixC(c, '#6B4A3A', 0.3);
    if (k % 3 === 0) return ell(x, y, 7 * s, 5 * s, c, SW(ln, 1.2)) + P(`M${f(x - 7 * s)} ${f(y)}l${f(-5 * s)} ${f(-4 * s)}v${f(8 * s)}Z M${f(x + 7 * s)} ${f(y)}l${f(5 * s)} ${f(-4 * s)}v${f(8 * s)}Z`, c, SW(ln, 1.2)) + ell(x - 2 * s, y - 2 * s, 2.2 * s, 1.2 * s, '#FFFFFF', ' opacity="0.6"');
    if (k % 3 === 1) return P(`M${f(x - 7 * s)} ${f(y + 4 * s)}Q${f(x - 7 * s)} ${f(y - 7 * s)} ${f(x)} ${f(y - 7 * s)}Q${f(x + 7 * s)} ${f(y - 7 * s)} ${f(x + 7 * s)} ${f(y + 4 * s)}Z`, c, SW(ln, 1.2)) + circ(x - 2.5 * s, y - 3 * s, 1.6 * s, '#FFFFFF', ' opacity="0.6"');
    return `<rect x="${f(x - 6 * s)}" y="${f(y - 1.8 * s)}" width="${f(12 * s)}" height="${f(3.6 * s)}" rx="${f(1.8 * s)}" fill="${c}" transform="rotate(${(k * 37) % 120 - 60} ${f(x)} ${f(y)})"/>`;
  };
  for (let i = 0; i < 9; i++) { const x = i * 133 + 30 + r() * 70; o += wrap(x, 14, xx => candy(xx, 34 + r() * 14, i, 0.9)); }
  for (let i = 0; i < 14; i++) { const x = i * 86 + r() * 50, y = 44 + r() * 16; o += wrap(x, 6, xx => candy(xx, y, 2 + 3 * (i % 2), 0.7)); }
  // grass tufts along the path edge
  let tf = ''; for (let i = 0; i < 26; i++) { const x = i * (W / 26) + 10, y = PATH_TOP(x) + 1; tf += `M${f(x - 6)} ${f(y)}q2 -9 4 -2q2 -11 4 0q3 -8 4 2`; }
  // cookie-cobble path
  o += P(poly([[0, 301], ...edgePts(PATH_TOP), [W, 301]]), T(C.path));
  const rows = [[244, 22, 0, 16], [270, 26, 0.5, 14]];
  for (const [y0, h, off, n] of rows) {
    const cw = W / n;
    for (let i = 0; i < n; i++) {
      const cx = (i + off) * cw + cw / 2, jw = cw * (0.86 + ((i * 7) % 5) * 0.015), yy = y0 + ((i * 3) % 4) - 1.5, col = T(i % 3 ? C.cob : C.cobB);
      o += wrap(cx, jw / 2 + 2, xx => `<rect x="${f(xx - jw / 2)}" y="${f(yy)}" width="${f(jw)}" height="${h}" rx="${h * 0.45}" fill="${col}" stroke="${T(C.cobLine)}" stroke-width="1.6"/>` +
        strokeP(`M${f(xx - jw / 2 + 8)} ${f(yy + 5)}H${f(xx - jw * 0.05)}`, T(C.cobHi), 2.4, ' opacity="0.9"') +
        circ(xx + jw * 0.18, yy + h * 0.55, 1.7, T(C.cobDot)) + circ(xx - jw * 0.12, yy + h * 0.62, 1.5, T(C.cobDot)) + circ(xx + jw * 0.32, yy + h * 0.35, 1.3, T(C.cobDot)));
    }
  }
  o += strokeP(line(edgePts(x => PATH_TOP(x) + 2)), T(C.cobLine), 2.2, ' opacity="0.7"');
  o += strokeP(tf, T(C.lawnLine), 2);
  return svg(W, 300, o, defs);
}

// ================= props =================
function genFountain() {   // 0 0 200 140, anchor (100,132), spray origin (100,60)
  const v = '#FFF1D8', vSh = '#EEDBBC', vL = '#C9A982', m = '#BFE6D3', mSh = '#9DD0B9', mL = '#7FB59C', milk = '#E4F4EC', sp = C.candy;
  let o = ell(100, 132, 88, 7, '#000000', ' opacity="0.10"');
  // foot + stem of the cake stand
  o += P('M64 132Q66 120 84 118H116Q134 120 136 132Z', v, SW(vL, 3)) + P('M112 119Q130 121 134 131H118Z', vSh);
  // lower basin (wide cake tier)
  o += P('M18 92H182L174 120Q100 130 26 120Z', v, SW(vL, 3.2)) + P('M140 93H180L173 119Q156 123 140 124Z', vSh);
  o += ell(100, 92, 84, 10, milk, SW(vL, 3)) + ell(100, 93, 70, 6, '#D2ECE0');
  // mint drip icing rim
  let d = 'M16 90H184V97'; for (let i = 0; i < 12; i++) { const x = 184 - (i + 0.5) * 14, dl = 5 + (i * 5 % 7); d += `L${f(x + 4.5)} 97V${f(97 + dl)}a4.5 4.5 0 0 1 -9 0V97`; }
  o += P(d + 'L16 97Z', m, SW(mL, 2));
  // sprinkles on the basin side (muted)
  for (let i = 0; i < 11; i++) { const x = 32 + i * 13.5, y = 110 + ((i * 7) % 3) * 3; o += `<rect x="${f(x - 4)}" y="${f(y - 1.4)}" width="8" height="2.8" rx="1.4" fill="${sp[i % 5]}" transform="rotate(${(i * 53) % 140 - 70} ${f(x)} ${f(y)})"/>`; }
  // stem
  o += P('M90 92V74H110V92Z', v, SW(vL, 2.6)) + P('M104 74H110V92H104Z', vSh);
  // upper bowl
  o += P('M58 62H142L134 76Q100 82 66 76Z', m, SW(mL, 3)) + P('M114 63H141L134 75Q124 78 114 79Z', mSh);
  o += ell(100, 62, 44, 7, milk, SW(mL, 2.6));
  let d2 = 'M56 61H144V66'; for (let i = 0; i < 7; i++) { const x = 144 - (i + 0.5) * (88 / 7), dl = 3 + (i * 3 % 4); d2 += `L${f(x + 3.5)} 66V${f(66 + dl)}a3.5 3.5 0 0 1 -7 0V66`; }
  o += P(d2 + 'L56 66Z', v, SW(vL, 1.6));
  o += circ(100, 60, 5, v, SW(vL, 2));   // spout nub at the spray origin
  o += ell(36, 100, 8, 3, '#FFFFFF', ' opacity="0.6"') + ell(70, 66, 8, 2.5, '#FFFFFF', ' opacity="0.6"');
  return svg(200, 140, o);
}
function genBench() {      // 0 0 360 90, anchor (180,84)
  const g = '#D9A46A', gSh = '#C48F57', gL = '#A8743F', ic = '#FFF8EC', icS = '#EDE2D2';
  let o = ell(180, 84, 168, 6, '#000000', ' opacity="0.10"');
  for (const x of [64, 296]) {
    o += P(`M${x - 18} 84V50H${x + 18}V84Q${x + 18} 86 ${x + 14} 86H${x - 14}Q${x - 18} 86 ${x - 18} 84Z`, g, SW(gL, 3.5));
    o += P(`M${x + 6} 52H${x + 16}V84H${x + 6}Z`, gSh);
    o += strokeP(`M${x - 10} 60l6 5l6 -5l6 5M${x - 10} 74l6 5l6 -5l6 5`, ic, 2.6);
  }
  // seat slab with rounded gingerbread ends
  o += `<rect x="14" y="26" width="332" height="30" rx="14" fill="${g}" stroke="${gL}" stroke-width="4"/>`;
  o += P('M20 44Q22 54 30 54H330Q338 54 340 44Q300 48 180 48Q60 48 20 44Z', gSh);
  o += P('M26 28H334Q342 30 342 36Q300 40 180 40Q60 40 18 36Q18 30 26 28Z', '#E6B984', ' opacity="0.8"');
  // icing zigzag trim along the front + dots
  let z = 'M28 46'; for (let x = 28; x < 332; x += 16) z += `L${x + 8} 52L${x + 16} 46`;
  o += strokeP(z, ic, 3.6) + strokeP(z.replace(/(\d+) (\d+)/g, (a, p, q) => `${p} ${+q + 1.2}`), icS, 1, ' opacity="0.6"');
  for (let x = 44; x < 330; x += 32) o += circ(x, 35, 2.4, ic);
  o += circ(28, 40, 4, ic) + circ(332, 40, 4, ic);
  return svg(360, 90, o);
}
function genShop(night) {  // 0 0 260 200, bottom at y≈194
  const wall = '#FBE7C6', wallSh = '#EBD2AC', wl = '#C9A67A', ic = '#FFF8EC', icS = '#EDE2D2', roof = '#C99D84', roofL = '#A67A62';
  const awA = '#BFE6D3', awB = '#FFF8EC', awL = '#8CC7AE', glass = night ? LIT.glass : '#DCE9EC', glassSh = night ? LIT.core : '#C5D7DC';
  const defs = night ? rg('sg', [[0, LIT.halo, 0.6], [0.5, LIT.halo, 0.2], [1, LIT.halo, 0]]) : '';
  let o = ell(130, 194, 116, 6, '#000000', ' opacity="0.10"');
  if (night) o += ell(108, 150, 110, 60, 'url(#sg)');
  // walls
  o += `<rect x="30" y="74" width="200" height="120" rx="6" fill="${wall}" stroke="${wl}" stroke-width="3.5"/>` + `<rect x="184" y="76" width="44" height="116" fill="${wallSh}"/>`;
  // roof with icing + a giant lollipop sign
  o += P('M18 80L130 26L242 80Z', roof, SW(roofL, 3.5)) + P('M130 30L238 80H180Z', roofL, ' opacity="0.3"');
  o += strokeP('M18 80L130 26L242 80', icS, 11) + strokeP('M18 78.5L130 24.5L242 78.5', ic, 8);
  for (const [u, s] of [[0.15, -1], [0.38, -1], [0.62, -1], [0.85, -1], [0.15, 1], [0.38, 1], [0.62, 1], [0.85, 1]]) { const x = 130 + s * 112 * u, y = 26 + 54 * u; o += P(`M${f(x - 3.5)} ${f(y)}V${f(y + 4 + (u * 9 % 4))}a3.5 3.5 0 0 0 7 0V${f(y)}Z`, ic); }
  o += `<rect x="127" y="6" width="6" height="22" rx="3" fill="#FBF4E8" stroke="#D9C8AE" stroke-width="1.5"/>` + circ(130, 12, 11, '#F5EEF7', SW('#ADA2C3', 2.4));
  const spi = []; for (let a = 0; a <= Math.PI * 4.4; a += 0.3) { const rr = 10 * a / (Math.PI * 4.4); spi.push([130 + Math.cos(a) * rr, 12 + Math.sin(a) * rr]); }
  o += strokeP(line(spi), '#CFC4E0', 3);
  // striped awning (muted mint/cream), scalloped edge
  let aw = ''; for (let i = 0; i < 9; i++) aw += `<path d="M${22 + i * 24} 92H${46 + i * 24}V112H${22 + i * 24}Z" fill="${i % 2 ? awB : awA}"/>`;
  o += aw; let sc = 'M22 112'; for (let i = 0; i < 9; i++) sc += 'a12 12 0 0 0 24 0'; o += P(sc + 'V108H22Z', awA, SW(awL, 2));
  for (let i = 0; i < 9; i++) if (i % 2) o += P(`M${22 + i * 24} 112a12 12 0 0 0 24 0Z`, awB);
  o += `<rect x="22" y="92" width="216" height="20" fill="none" stroke="${awL}" stroke-width="2.4"/>`;
  // shop window with jars of sweets
  o += `<rect x="44" y="124" width="92" height="52" rx="6" fill="${glass}" stroke="${ic}" stroke-width="5"/>`;
  if (!night) o += P('M46 126H134L46 162Z', glassSh, ' opacity="0.6"');
  for (const [x, c] of [[62, '#F0BFB0'], [90, '#D4C8E6'], [118, '#A9D7C1']]) {
    o += `<rect x="${x - 10}" y="146" width="20" height="26" rx="5" fill="${night ? mixC(c, '#8B5E3C', 0.35) : '#F4FAFB'}" stroke="${night ? '#C9945C' : '#B7C9CE'}" stroke-width="1.6"/>`;
    o += `<rect x="${x - 7}" y="141" width="14" height="6" rx="2" fill="${night ? '#A67A62' : '#C99D84'}"/>`;
    for (let k = 0; k < 4; k++) o += circ(x - 4 + (k % 2) * 8, 155 + Math.floor(k / 2) * 9, 3.4, night ? mixC(c, '#8B5E3C', 0.2) : c);
  }
  o += strokeP('M44 150H136', ic, 2.6);
  // door with a round window
  o += P('M156 192V142a20 20 0 0 1 40 0V192Z', '#8B5E3C') + strokeP('M156 191V142a20 20 0 0 1 40 0V191', ic, 4);
  o += circ(176, 146, 8, glass, SW('#5C3B24', 1.6)) + circ(188, 172, 2.6, ic);
  o += strokeP('M34 188H226', ic, 4, ' opacity="0.9"');
  return svg(260, 200, o, defs);
}
function genLamp(on) {     // 0 0 48 120, base at y 118, globe centre (24, 26)
  const defs = on ? rg('lh', [[0, '#FFE6A8', 0.75], [0.5, '#FFDB8F', 0.3], [1, '#FFDB8F', 0]]) + rg('lgl', [[0, '#FFF8E2'], [0.6, '#FFE4A6'], [1, '#F6C77E']], ' cx="0.42" cy="0.4" r="0.6"') : '';
  let o = '';
  if (on) o += circ(24, 26, 24, 'url(#lh)');
  const pole = 'M24 116V40';
  o += strokeP(pole, '#D9C8AE', 9) + `<path d="${pole}" stroke="#FBF4E8" stroke-width="6.5" stroke-linecap="round"/>` + `<path d="${pole}" stroke="#E3ABA5" stroke-width="6.5" stroke-dasharray="5 6"/>`;
  o += P('M14 118Q14 108 24 108Q34 108 34 118Z', '#D3CAE0', SW('#AFA4C4', 2));
  o += P('M15 42H33L30 36H18Z', '#D3CAE0', SW('#AFA4C4', 1.8));
  o += circ(24, 24, 13, on ? 'url(#lgl)' : '#F5EEF7', SW(on ? '#E0B070' : '#ADA2C3', 2.4));
  if (!on) { const spi = []; for (let a = 0; a <= Math.PI * 4.4; a += 0.3) { const rr = 11 * a / (Math.PI * 4.4); spi.push([24 + Math.cos(a) * rr, 24 + Math.sin(a) * rr]); } o += strokeP(line(spi), '#CFC4E0', 3.4); }
  else o += circ(24, 24, 6, '#FFFBEE', ' opacity="0.9"');
  o += P('M14 14Q24 4 34 14Q24 10 14 14Z', '#D3CAE0', SW('#AFA4C4', 1.8)) + circ(24, 7, 2.6, '#F0BFB0');
  o += ell(19, 19, 3.6, 2.2, '#FFFFFF', ' opacity="0.75" transform="rotate(-35 19 19)"');
  return svg(48, 120, o, defs);
}
function genMoon() {
  const defs = rg('mg', [[0, '#FFF6D8', 0.45], [0.55, '#FFF6D8', 0.12], [1, '#FFF6D8', 0]]);
  let o = circ(80, 80, 80, 'url(#mg)');
  const cres = 'M98 22A58 58 0 1 0 128 118A46 46 0 1 1 98 22Z';
  o += P(cres, '#FFF3C9', SW('#E3C98A', 3.5));
  o += P('M52 40A50 50 0 0 0 60 118A54 54 0 0 1 52 40Z', '#F4E2AE', ' opacity="0.7"');
  for (const [x, y, r] of [[48, 66, 5], [44, 96, 3.5], [70, 120, 4]]) o += circ(x, y, r, '#F1DDA4', ' opacity="0.8"');
  // sleepy closed eye, smile and a blush
  o += strokeP('M56 78Q63 84 70 78', '#8A6A4A', 3);
  o += strokeP('M60 98Q68 104 76 98', '#8A6A4A', 3);
  o += ell(80, 88, 6, 3.6, '#F6B1A0', ' opacity="0.7"');
  o += ell(56, 46, 7, 3.5, '#FFFFFF', ' opacity="0.6" transform="rotate(-40 56 46)"');
  return svg(160, 160, o, defs);
}
function genSun() {
  const defs = rg('glow', [[0, '#FFF6D8', 0.9], [0.45, '#FFEFC4', 0.45], [1, '#FFEFC4', 0]]) + rg('disc', [[0, '#FFFBE8'], [0.7, '#FFF0C6'], [1, '#FAE2AC']], ' cx="0.4" cy="0.38" r="0.65"');
  let o = circ(100, 100, 100, 'url(#glow)');
  let rays = ''; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + Math.PI / 12, r0 = 64, r1 = i % 2 ? 78 : 88; rays += `M${f(100 + Math.cos(a) * r0)} ${f(100 + Math.sin(a) * r0)}L${f(100 + Math.cos(a) * r1)} ${f(100 + Math.sin(a) * r1)}`; }
  o += strokeP(rays, '#FFEEC0', 11, ' opacity="0.9"');
  o += circ(100, 100, 55, '#F2DCA0') + circ(100, 100, 51, 'url(#disc)');
  o += ell(82, 78, 14, 8, '#FFFEF6', ' opacity="0.85" transform="rotate(-30 82 78)"');
  // a gentle face (soft caramel lines)
  o += strokeP('M80 98Q86 92 92 98M108 98Q114 92 120 98', '#C9A06A', 3.4) + strokeP('M88 112Q100 122 112 112', '#C9A06A', 3.4);
  o += ell(76, 110, 6, 3.5, '#F6C3A8', ' opacity="0.7"') + ell(124, 110, 6, 3.5, '#F6C3A8', ' opacity="0.7"');
  return svg(200, 200, o, defs);
}
const CL = { base: '#FFFDF8', sh: '#F6EEE8', sh2: '#EEE3DD', rim: '#E4D7D2' };
const cp = (x, y, r) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 1 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 1 ${f(-2 * r)} 0Z`;
function genCloud(puffs, bottom) {
  const left = puffs.reduce((m, p) => (p[0] - p[2] < m[0] - m[2] ? p : m)), right = puffs.reduce((m, p) => (p[0] + p[2] > m[0] + m[2] ? p : m));
  const hb = 36, x0 = left[0] - left[2] * 0.55, x1 = right[0] + right[2] * 0.55;
  const d = puffs.map(([x, y, r]) => cp(x, y, r)).join('') + `M${f(x0 + hb / 2)} ${f(bottom - hb)}H${f(x1 - hb / 2)}a${hb / 2} ${hb / 2} 0 0 1 0 ${hb}H${f(x0 + hb / 2)}a${hb / 2} ${hb / 2} 0 0 1 0 ${-hb}Z`;
  let o = `<clipPath id="cc"><path d="${d}"/></clipPath>`;
  o += `<path d="${d}" fill="${CL.sh2}" stroke="${CL.rim}" stroke-width="3" stroke-linejoin="round"/>`;
  o += `<g clip-path="url(#cc)"><path d="${d}" fill="${CL.sh}" transform="translate(0 -6)"/><path d="${d}" fill="${CL.base}" transform="translate(0 -13)"/></g>`;
  // cotton-candy wisps
  o += strokeP(`M${f(puffs[1][0] - 18)} ${f(puffs[1][1] - 8)}q10 -8 22 -4`, '#FFFFFF', 4, ' opacity="0.9"');
  return svg(320, 170, o);
}
const genClouds = () => ({
  cloud_a: genCloud([[70, 108, 34], [124, 82, 46], [186, 74, 52], [242, 100, 38], [160, 114, 36]], 150),
  cloud_b: genCloud([[56, 118, 26], [98, 100, 36], [150, 98, 40], [204, 104, 32], [254, 118, 24]], 148),
  cloud_c: genCloud([[84, 104, 38], [142, 70, 56], [204, 86, 44], [248, 112, 30], [130, 116, 34]], 152),
});

// ================= particles (0 0 32 32, centred) =================
function genParticles() {
  const p = {};
  const S = (body, defs) => svg(32, 32, body, defs);
  p.mote = S(circ(16, 16, 13, 'url(#mt)') + circ(16, 16, 3.6, '#FFFDF4'), rg('mt', [[0, '#FFF6E2', 0.9], [0.45, '#FFF1DA', 0.4], [1, '#FFF1DA', 0]]));
  p.sparkle = S(`${P('M16 1Q17.6 14.4 31 16Q17.6 17.6 16 31Q14.4 17.6 1 16Q14.4 14.4 16 1Z', '#F2F2F2')}${P('M16 7Q16.9 15.1 25 16Q16.9 16.9 16 25Q15.1 16.9 7 16Q15.1 15.1 16 7Z', '#FFFFFF')}`);
  p.bubble = S(circ(16, 16, 13, 'url(#bb)', SW('#E3EEF6', 1.6)) + P('M8 13A9 9 0 0 1 14 7.5', 'none', ' stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round"') + circ(21, 22, 1.8, '#FFFFFF', ' opacity="0.8"'),
    rg('bb', [[0, '#FFFFFF', 0.05], [0.75, '#EAF3FB', 0.25], [1, '#F2E4F2', 0.6]]));
  const pet = []; for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / 5; pet.push(ell(16 + Math.cos(a) * 7, 16 + Math.sin(a) * 7, 6.2, 4.6, '#F7D2DC', ` stroke="#E2AEBE" stroke-width="1.2" transform="rotate(${f(a * 180 / Math.PI)} ${f(16 + Math.cos(a) * 7)} ${f(16 + Math.sin(a) * 7)})"`)); }
  p.petal = S(pet.join('') + circ(16, 16, 3.4, '#FBEBCF', SW('#E6C9A0', 1)));
  p.firefly = S(circ(16, 16, 15, 'url(#ff)') + circ(16, 16, 3.4, '#FFF8DA'), rg('ff', [[0, '#FFE9A6', 0.95], [0.35, '#FFDF8E', 0.45], [1, '#FFD27A', 0]]));
  const sp = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 6.4 : 14; sp.push([16 + Math.cos(a) * r, 17 + Math.sin(a) * r]); }
  p.star = S(`<path d="${poly(sp)}" fill="#EDEDED" stroke="#EDEDED" stroke-width="3" stroke-linejoin="round"/>` + `<path d="${poly(sp.map(([x, y]) => [16 + (x - 16) * 0.55, 17 + (y - 17) * 0.55]))}" fill="#FFFFFF"/>`);
  p.puff = S(`${circ(11, 18, 8, 'url(#pf)')}${circ(19, 14, 10, 'url(#pf)')}${circ(21, 21, 7, 'url(#pf)')}`, rg('pf', [[0, '#FFFFFF', 0.95], [0.7, '#F7F2F2', 0.8], [1, '#EEE6E8', 0]]));
  p.crumb = S(P('M8 14L13 8L21 9L26 15L23 23L14 25L7 20Z', '#E3B878', SW('#B08348', 1.6)) + P('M20 10L26 15L23 23L18 22Z', '#CFA162', ' opacity="0.8"') + circ(13, 15, 1.4, '#B08348') + circ(18, 18, 1.2, '#B08348') + circ(14, 20, 1.1, '#B08348'));
  p.sprinkle = S(`<rect x="5" y="12.5" width="22" height="7" rx="3.5" fill="#FFFFFF" transform="rotate(-25 16 16)"/><rect x="8" y="13.6" width="9" height="2" rx="1" fill="#FFFFFF" opacity="0.6" transform="rotate(-25 16 16)"/>`);
  p.confetti_a = S(`<g transform="rotate(20 16 16)"><rect x="8" y="11" width="16" height="10" rx="2.5" fill="#FFFFFF"/><rect x="8" y="16.5" width="16" height="4.5" rx="2" fill="#D9D9D9"/></g>`);
  p.confetti_b = S(`${strokeP('M5 20Q9 10 13 18T21 16T27 10', '#DADADA', 4.4)}${strokeP('M5 19.4Q9 9.4 13 17.4T21 15.4T27 9.4', '#FFFFFF', 2.6)}`);
  p.snow = S(circ(16, 16, 14, 'url(#sn)') + circ(16, 16, 6.5, '#FFFFFF') + strokeP('M16 10.5V21.5M11.2 13.2L20.8 18.8M11.2 18.8L20.8 13.2', '#E3ECF5', 1.2), rg('sn', [[0, '#FFFFFF', 0.9], [0.5, '#F4F8FC', 0.5], [1, '#EAF1F8', 0]]));
  return p;
}

// ground fill under the street tile (renderer: gradient from the village foot to the bottom of the screen)
const GROUND = Object.fromEntries(TIMES.map(t => [t, [LIGHT[t](C.lawn), LIGHT[t](C.lawnSh)]]));

// ---------------- write ----------------
const OLD = ['mountains_spring', 'mountains_summer', 'mountains_autumn', 'mountains_winter', 'forest_spring', 'forest_summer', 'forest_autumn', 'forest_winter',
  'meadow_spring', 'meadow_summer', 'meadow_autumn', 'meadow_winter', 'campfire', 'tent_bg', 'lantern'];
const OLD_P = ['leaf_a', 'leaf_b', 'seed', 'dust'];
function build() {
  const env = { ...genClouds(), sun: genSun(), moon: genMoon(), fountain: genFountain(), bench: genBench(), candy_shop: genShop(false), candy_shop_night: genShop(true),
    lamp: genLamp(false), lamp_on: genLamp(true), village_glow: genVillage('night', true) };
  for (const t of TIMES) { env['far_' + t] = genFar(t); env['village_' + t] = genVillage(t); env['street_' + t] = genStreet(t); }
  return { env, particles: genParticles() };
}
if (require.main === module) {
  const { env, particles } = build();
  const envD = path.join(A, 'env'), parD = path.join(A, 'particles');
  fs.mkdirSync(envD, { recursive: true }); fs.mkdirSync(parD, { recursive: true });
  for (const k of OLD) fs.rmSync(path.join(envD, k + '.svg'), { force: true });
  for (const k of OLD_P) fs.rmSync(path.join(parD, k + '.svg'), { force: true });
  for (const [k, v] of Object.entries(env)) fs.writeFileSync(path.join(envD, k + '.svg'), v);
  for (const [k, v] of Object.entries(particles)) fs.writeFileSync(path.join(parD, k + '.svg'), v);
  let bad = 0;
  for (const [k, v] of [...Object.entries(env).map(([k, v]) => ['env/' + k, v]), ...Object.entries(particles).map(([k, v]) => ['particles/' + k, v])]) {
    const kb = Buffer.byteLength(v) / 1024, blur = (v.match(/feGaussianBlur/g) || []).length;
    const m = v.match(/width="(\d+)" height="(\d+)" viewBox="0 0 (\d+) (\d+)"/), okBox = m && m[1] === m[3] && m[2] === m[4];
    const forb = /<text|<script|href=|@import|font|NaN|undefined/.test(v) || blur > 1;
    if (forb || !okBox || kb > 160) bad++;
    console.log(`${k.padEnd(24)} ${kb.toFixed(1)} KB${kb > 160 ? '  TOO BIG' : ''}${forb ? '  FORBIDDEN' : ''}${okBox ? '' : '  BAD VIEWBOX'}`);
  }
  if (bad) { console.error(bad, 'file(s) failed checks'); process.exit(1); }
}
module.exports = { C, LIGHT, SKY, GROUND, TIMES, build };
