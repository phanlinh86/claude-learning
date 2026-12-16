// Rin's Moon Rover: environment RECIPE + composed preview scenes (Playwright + canvas, the real MR.TableArt).
// Run after tools/art_env.js:   node tools/env_scenes.js [filter]      (filter e.g. "winter", "720x1556", "junction", "states", "sky")
// Writes docs/art/env_scene_<season>_<WxH>.png (4 shapes × 4 seasons), docs/art/env_junction_3x.png (fork close-ups at 3×),
// docs/art/env_states_960x720.png (lamp light-up reveal 0.35 / 0.7, hint glow + trail, winter snow dusting),
// docs/art/env_sky_seams.png (the sky band alone at 1600 and 720 widths, tile seams marked) and prints a placement check
// (decorations vs domes / rover / base / HUD / bubble / roads), the sky geometry per shape and a contrast table.
// It also checks that game/js/table_art.js carries this RECIPE verbatim (`node tools/env_scenes.js sync` rewrites it there).
//
// ================================== RECIPE (render.js copies this; all numbers are logical px) ==================
// The sky band: env/wall_<m>.svg (1600×400) is drawn by MR.TableArt.drawWall — render.js does NOT draw it itself; it only
// needs RECIPE.wallLayout(layout) (= MR.TableArt.wallLayout) for things that sit in the sky:
//   * scale k = layout.wall.h / 400 — the whole SVG height always shows (sky, horizon hills, ground strip).
//     landscape 1556×720 / 960×720: wall 216 → k 0.54 · portrait 720×1556: wall 311 → k 0.7775 · 720×960: wall 192 → k 0.48.
//   * centre cx: landscape → the middle of the gap between the speech bubble's right edge and the HUD's left edge when that
//     gap ≥ 300·k, else W/2; portrait → W/2. The SVG is PERIODIC (TILE 1600): tiled sideways from x0 = cx − 800·k, period
//     1600·k rounded to whole device px (seamless; never scaled up to cover, never cropped vertically).
//   * wallLayout(L) → { k, x0, y0, h, cx, tile, glass {x,y,w,h} (= the whole band: clip "outside" particles to it),
//     frame (the planet's box), sill {x0,x1,y} (the near hill line round cx), rimY (ground strip top), horizonY,
//     planet {x,y,r}, moon {x,y,r}, sun: {spring|summer|autumn|winter: {x,y,r}} } — screen px. A sky body that would hide
//     behind the bubble / HUD is lifted above it when there is room.
//   * SUN[m] = the main light in the sky: summer → the warm low sun; the other planets → the ringed planet.
//   * SKY[m] = [top, horizon glow], also in each SVG's <!-- sky --> comment.
//   * ANIM[m] = the live sky (twinkles, snowflakes, sun) drawn by drawWall.
// Render order (DESIGN §7): drawWall → back particles (clip to wallLayout().glass) → drawTable → (light beams) → drawRoads →
//   drawBakery → domes … ; season crossfade = drawWall/drawTable(old) then (new) with opt.alpha.
// =================================================================================================================
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const TA = path.join(ROOT, 'game/js/table_art.js');

// ==== RECIPE BEGIN ====
  const RECIPE = {
    WALL_VB: [1600, 400],                 // env/wall_<m>.svg viewBox (the sky band)
    TILE: 1600,                           // the WHOLE SVG is periodic (x 0 = x 1600): tiled sideways from x0, period 1600·k
    HORIZON: { far: 304, near: 342, ground: 380 },   // mean far / near hill line + the ground strip top (SVG units)
    WALL_FRAC: { landscape: 0.30, portrait: 0.20 },   // layout.wall.h ≈ frac · H (World owns the exact value)
    SKY: { spring: ['#1F2550', '#5D5592'], summer: ['#1F2550', '#6A5A86'], autumn: ['#1F2550', '#5F4F7C'], winter: ['#1F2550', '#4F5F94'] },
    PLANET: { x: 880, y: 112, r: 58, drift: 24, period: 90 },   // the soft ringed planet (SVG units from the band; x 800 = cx)
    MOON: { x: 640, y: 70, r: 21, drift: 14, period: 130 },     // the far moon
    SUN: { spring: { x: 880, y: 112, r: 58 }, summer: { x: 1140, y: 228, r: 42 }, autumn: { x: 880, y: 112, r: 58 }, winter: { x: 880, y: 112, r: 58 } },
    ANIM: {                               // live sky per planet: star twinkles, snowflakes, the warm sun / the far moon
      spring: { twinkle: 18, snow: 0, sun: 0, moon: 1 },
      summer: { twinkle: 12, snow: 0, sun: 1, moon: 0 },   // the warm sun replaces the far moon (less crowded)
      autumn: { twinkle: 18, snow: 0, sun: 0, moon: 1 },
      winter: { twinkle: 16, snow: 34, sun: 0, moon: 1 },
    },
    /** Screen geometry of the sky band. Scale k = wall.h / 400 (the whole SVG height always shows). Centre cx: landscape →
     *  the middle of the free gap between the speech bubble and the HUD (when that gap is ≥ 300·k wide, else W/2); portrait →
     *  W/2. The SVG tiles sideways from x0 = cx − 800·k with period 1600·k. Sky bodies (planet, moon, sun) sit relative to
     *  cx; a body that would hide behind the bubble / HUD is lifted above it when there is room, else it steps aside. glass = the whole band
     *  (outside particles are clipped to it), sill = the near hill line round cx, rimY = the ground strip top. */
    wallLayout(L) {
      const W = L.W, wall = L.wall || { x: 0, y: 0, w: W, h: Math.round(L.H * (L.portrait ? 0.2 : 0.3)) };
      const k = wall.h / 400;
      let cx = W / 2;
      if (!L.portrait && L.bubble && L.hud) {
        const g0 = L.bubble.x + L.bubble.w, g1 = L.hud.x;
        if (g1 - g0 >= 300 * k) cx = (g0 + g1) / 2;
      }
      cx = Math.round(Math.max(0, Math.min(W, cx)));
      const x0 = cx - 800 * k, y0 = wall.y, H = this.HORIZON;
      const sx = u => x0 + u * k, sy = v => y0 + v * k;
      const body = (s) => {
        const o = { x: sx(s.x), y: sy(s.y), r: s.r * k };
        for (const b of [L.bubble, L.hud]) {
          if (!b) continue;
          const hit = o.x + o.r > b.x - 6 && o.x - o.r < b.x + b.w + 6 && o.y + o.r > b.y - 6 && o.y - o.r < b.y + b.h + 6;
          if (!hit) continue;
          if (b.y - y0 >= 2 * o.r + 10) o.y = Math.min(o.y, b.y - o.r - 6);
          else if (b.x + b.w / 2 > W / 2 && b.x - o.r - 8 > o.r) o.x = b.x - o.r - 8;    // no room above: step aside
          else if (b.x + b.w + o.r + 8 < W - o.r) o.x = b.x + b.w + o.r + 8;
        }
        return o;
      };
      const out = { k, x0, y0, W, h: wall.h, cx, tile: this.TILE * k,
        glass: { x: 0, y: y0, w: W, h: wall.h, arcY: y0, r: 0 },
        sill: { x0: Math.max(0, cx - 300 * k), x1: Math.min(W, cx + 300 * k), y: sy(H.near) },
        rimY: sy(H.ground), horizonY: sy(H.far), sun: {}, planet: body(this.PLANET), moon: body(this.MOON) };
      out.frame = { x: out.planet.x - out.planet.r * 1.6, y: out.planet.y - out.planet.r, w: out.planet.r * 3.2, h: out.planet.r * 2 };
      for (const m in this.SUN) out.sun[m] = m === 'summer' ? body(this.SUN[m]) : out.planet;
      const su = out.sun.summer, pl = out.planet;   // the sun never overlaps the planet's ring: step to its other side
      if (Math.hypot(su.x - pl.x, su.y - pl.y) < pl.r * 1.6 + su.r + 4) su.x = pl.x - pl.r * 1.6 - su.r - 6;
      return out;
    },
  };
  // ==== RECIPE END ====

module.exports = { RECIPE };
if (require.main !== module) return;

// ---------------------------------------------------------------------------------------------- RECIPE sync check
const block = s => { const a = s.indexOf('// ==== RECIPE BEGIN ===='), b = s.indexOf('// ==== RECIPE END ===='); return a < 0 || b < 0 ? null : s.slice(a, b).replace(/\s+/g, ' '); };
{
  const me = fs.readFileSync(__filename, 'utf8'), ta = fs.readFileSync(TA, 'utf8');
  if (process.argv[2] === 'sync') {
    const a = me.indexOf('// ==== RECIPE BEGIN ===='), b = me.indexOf('// ==== RECIPE END ====');
    const ta2 = ta.slice(0, ta.indexOf('// ==== RECIPE BEGIN ====')) + me.slice(a, b) + ta.slice(ta.indexOf('// ==== RECIPE END ===='));
    fs.writeFileSync(TA, ta2); console.log('RECIPE synced into table_art.js'); process.exit(0);
  }
  console.log(block(me) === block(ta) ? 'RECIPE: table_art.js carries the same RECIPE ✓' : 'RECIPE MISMATCH between env_scenes.js and table_art.js — run `node tools/env_scenes.js sync`');
}

// ----------------------------------------------------------------------------------------------------- previews
const { chromium } = require('playwright');
const A = path.join(ROOT, 'game/assets/default');
const ART = path.join(ROOT, 'docs/art');
const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
const NAMES = [...SEASONS.flatMap(m => ['env/wall_' + m, 'env/plant_' + m]), 'env/bakery', 'env/crater', 'env/rock', 'env/flag', 'particles/stardust', 'particles/heart', 'particles/petal', 'particles/leaf', 'particles/snow', 'particles/mote'];
const SRC = {}; for (const n of NAMES) SRC[n] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n + '.svg')).toString('base64');
const VPS = [[1556, 720], [960, 720], [720, 1556], [720, 960]];
const PAL = { red: ['#E84A4A', '#A8282E'], blue: ['#3C8DE8', '#1F5BA8'], yellow: ['#FFD23F', '#C99A12'], green: ['#4CC26B', '#2A8343'], orange: ['#FF9A2E', '#C4650C'], purple: ['#8E44AD', '#6840A8'], pink: ['#FF8FC0', '#C9558A'] };
const ROOF = [PAL.red, PAL.blue, PAL.yellow];

// ---- a fake layout (DESIGN §2, zero insets, age 4) ----
function fakeLayout(W, H) {
  const portrait = H > W;
  const ins = { top: 0, left: 0, right: 0, bottom: 0 };
  const wallH = Math.round(H * (portrait ? 0.2 : 0.3));
  const bubble = portrait ? { x: 24, y: 110, w: W - 48, h: 124 } : { x: 24, y: 18, w: Math.min(560, W - 224), h: 134 };
  const hud = { x: W - 160, y: 16, w: 144, h: 64 };
  const wall = { x: 0, y: 0, w: W, h: wallH }, table = { x: 0, y: wallH, w: W, h: H - wallH };
  const play = { x0: 16, y0: Math.max(wallH + 10, bubble.y + bubble.h + 12, hud.y + hud.h + 12), x1: W - 16, y1: H - 14 };
  const houseS = 170, roadW = 78, cartS = Math.round(1.05 * houseS);
  const bw = 210, bh = Math.round(210 * 240 / 260);
  const bakery = portrait ? { x: Math.round(W * 0.3 - bw / 2), y: play.y1 - bh, w: bw, h: bh } : { x: play.x0 + 6, y: Math.round((play.y0 + play.y1) / 2 - bh / 2 + 30), w: bw, h: bh };
  const door = { x: bakery.x + bw / 2, y: bakery.y + bh - 4 }, start = { x: door.x + bw / 2 + 38, y: door.y };   // like world.js: the trunk starts at the hatch, the rover waits just right of the base
  return { W, H, ins, portrait, tall: H / W > 1.6, phone: Math.max(W, H) / Math.min(W, H) > 1.9, bubble, hud, wall, table, play, bakery, door, start, houseS, roadW, cartS, hitR: 0.6 * cartS + 14 };
}
// ---- a fake road tree: Catmull-Rom through hand-picked waypoints, resampled every 8 px ----
function crSpline(P) {
  const out = [], Q = [P[0], ...P, P[P.length - 1]];
  for (let i = 1; i < Q.length - 2; i++) for (let t = 0; t < 1; t += 0.02) {
    const [p0, p1, p2, p3] = [Q[i - 1], Q[i], Q[i + 1], Q[i + 2]], t2 = t * t, t3 = t2 * t;
    out.push([0, 1].map(j => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
  }
  out.push(P[P.length - 1].slice());
  return out;
}
function resample(dense, step) {
  const pts = [dense[0].slice()], cum = [0]; let acc = 0, next = step;
  for (let i = 1; i < dense.length; i++) {
    const a = dense[i - 1], b = dense[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (next <= acc + l) { const t = (next - acc) / l; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); cum.push(next); next += step; }
    acc += l;
  }
  const last = dense[dense.length - 1]; if (acc - cum[cum.length - 1] > 1) { pts.push(last.slice()); cum.push(acc); }
  return { pts, cum, len: cum[cum.length - 1] };
}
function fakeMap(L, variant) {
  const { W, H, play: p, door: S0, houseS: S } = L, pw = p.x1 - p.x0, ph = p.y1 - p.y0;
  const nodes = [], edges = [], houses = [];
  const node = (x, y) => (nodes.push({ x, y }), nodes.length - 1);
  const edge = (a, b, via) => { const P = [[nodes[a].x, nodes[a].y], ...via, [nodes[b].x, nodes[b].y]]; const r = resample(crSpline(P), 8); const bumps = []; for (let s = 70; s < r.len - 40; s += 140) if (a !== 0 || s > 150) bumps.push(s); edges.push({ id: 'e' + edges.length, from: a, to: b, ...r, bumps }); };   // bumps like world.js (every 140 from 70)
  const root = node(S0.x, S0.y);
  if (!L.portrait) {
    const hy = [p.y0 + S * 0.95 + 26, p.y0 + ph * 0.64 + 20, p.y1 - 18];
    const hx = [W - S / 2 - 54, W - S * 1.5 - 110, W - S / 2 - 54];
    hy[1] = p.y0 + ph * 0.78;
    if (variant === 'three') { hx[1] = W - S / 2 - 54 - Math.min(300, pw * 0.1); }
    const F1 = node(p.x0 + pw * 0.38, p.y0 + ph * 0.5 + 18);
    edge(root, F1, [[S0.x + 110, S0.y + 6], [p.x0 + pw * 0.26, p.y0 + ph * 0.58]]);
    const H0 = node(hx[0], hy[0]); houses.push(nodes[H0]);
    edge(F1, H0, [[p.x0 + pw * 0.48, p.y0 + ph * 0.2], [hx[0] - S * 0.95, hy[0] + 2]]);
    const F2 = node(p.x0 + pw * 0.56, p.y0 + ph * 0.7);
    edge(F1, F2, [[p.x0 + pw * 0.47, p.y0 + ph * 0.66]]);
    const H1 = node(hx[1], hy[1]); houses.push(nodes[H1]);
    edge(F2, H1, [[hx[1] - S * 0.75, hy[1] - 4]]);
    const H2 = node(hx[2], hy[2]); houses.push(nodes[H2]);
    edge(F2, H2, [[p.x0 + pw * 0.66, p.y1 - 40], [hx[2] - S * 0.9, hy[2] - 4]]);
  } else {
    const hy = p.y0 + S * 0.95 + 24, hx = [W * 0.19, W * 0.5, W * 0.81];
    const F1 = node(W * 0.52, p.y0 + (S0.y - p.y0) * 0.52);
    edge(root, F1, [[S0.x + 140, S0.y - 14], [W * 0.62, S0.y - (S0.y - p.y0) * 0.22]]);
    for (let i = 0; i < 3; i++) {
      const Hn = node(hx[i], hy + (i === 1 ? 26 : 0)); houses.push(nodes[Hn]);
      const fy = nodes[F1].y, mid = [nodes[F1].x + (hx[i] - nodes[F1].x) * 0.8, hy + (fy - hy) * 0.42];
      edge(F1, Hn, i === 1 ? [[W * 0.5, (fy + hy) / 2]] : [mid]);
    }
  }
  return { roads: { key: `${W}x${H}:${variant || 'a'}`, nodes, edges }, houses };
}

function pageScene({ W, H, L, season, roads, houses, src, opt, roofs, crop }) {
  const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = s; });
  return (async () => {
    const im = {}; for (const k of Object.keys(src)) im[k] = await load(src[k]);
    window.MR.Assets = { img: k => im[k] || null };
    const T = window.MR.TableArt; T._reset();
    const dpr = crop ? crop.s : 1;
    const c = document.createElement('canvas'); c.width = (crop ? crop.w : W) * dpr; c.height = (crop ? crop.h : H) * dpr; const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, crop ? -crop.x * dpr : 0, crop ? -crop.y * dpr : 0);
    const S = L.houseS, hb = houses.map(h => ({ x0: h.x - S / 2 - 6, y0: h.y - 0.95 * S - 6, x1: h.x + S / 2 + 6, y1: h.y + 8 }));
    const cart = { x0: L.start.x - L.cartS / 2, y0: L.start.y - L.cartS * 0.75, x1: L.start.x + L.cartS / 2, y1: L.start.y + 6 };
    const t = opt.t || 3.2;
    const t0 = performance.now();
    T.drawWall(g, L, season, t, { dpr });
    T.drawTable(g, L, season, { keep: hb.concat([cart]), seed: 3, roads, dpr });
    T.drawRoads(g, roads, L, Object.assign({ dpr }, opt.roads || {}));
    T.drawBakery(g, L, t, { puff: 0.8 });
    const tBuild = performance.now() - t0;
    // houses (fake domes): glass dome on a base ring, coloured stripe + door, cream sign board
    houses.slice().sort((a, b) => a.y - b.y).forEach((h) => {
      const x = h.x - S / 2, y = h.y - 0.95 * S, col = roofs[houses.indexOf(h) % roofs.length];
      g.fillStyle = 'rgba(56,54,90,0.2)'; g.beginPath(); g.ellipse(h.x, h.y, S * 0.55, S * 0.09, 0, 0, 7); g.fill();
      g.lineWidth = 4;
      g.fillStyle = 'rgba(216,236,247,0.85)'; g.strokeStyle = '#7C8FB0'; g.beginPath(); g.ellipse(h.x, y + S * 0.62, S * 0.44, S * 0.5, 0, Math.PI, 0); g.fill(); g.stroke();
      g.fillStyle = '#D4D2E0'; g.strokeStyle = '#6E6B8E'; g.beginPath(); g.roundRect(x + S * 0.02, y + S * 0.6, S * 0.96, S * 0.35, 14); g.fill(); g.stroke();
      g.fillStyle = col[0]; g.fillRect(x + S * 0.04, y + S * 0.66, S * 0.92, S * 0.07);
      g.fillStyle = col[0]; g.strokeStyle = col[1]; g.beginPath(); g.roundRect(h.x - S * 0.12, h.y - S * 0.27, S * 0.24, S * 0.27, 8); g.fill(); g.stroke();
      g.fillStyle = '#F3EEDF'; g.strokeStyle = '#8E88A8'; g.beginPath(); g.roundRect(h.x - S * 0.22, y + S * 0.22, S * 0.44, S * 0.26, 8); g.fill(); g.stroke();
      g.strokeStyle = '#6E6B8E'; g.beginPath(); g.moveTo(h.x + S * 0.2, y + S * 0.18); g.lineTo(h.x + S * 0.26, y + S * 0.02); g.stroke(); g.fillStyle = '#FFF4D6'; g.beginPath(); g.arc(h.x + S * 0.26, y + S * 0.02, 6, 0, 7); g.fill(); g.stroke();
    });
    // fake rover box at the start
    const cs = L.cartS, cx = L.start.x, cy = L.start.y;   // the rover waits on the road
    g.fillStyle = 'rgba(56,54,90,0.22)'; g.beginPath(); g.ellipse(cx, cy, cs * 0.45, cs * 0.08, 0, 0, 7); g.fill();
    g.fillStyle = '#EEF0F6'; g.strokeStyle = '#6E7090'; g.lineWidth = 4; g.beginPath(); g.roundRect(cx - cs * 0.42, cy - cs * 0.5, cs * 0.84, cs * 0.4, 14); g.fill(); g.stroke();
    g.fillStyle = '#3E4F7A'; g.fillRect(cx - cs * 0.4, cy - cs * 0.58, cs * 0.26, cs * 0.1);
    g.fillStyle = '#D8B48C'; g.strokeStyle = '#7A5C44'; g.beginPath(); g.arc(cx + cs * 0.05, cy - cs * 0.62, cs * 0.17, 0, 7); g.fill(); g.stroke();
    g.strokeStyle = 'rgba(185,214,234,0.8)'; g.beginPath(); g.arc(cx + cs * 0.05, cy - cs * 0.64, cs * 0.23, 0, 7); g.stroke();
    for (const dx of [-0.26, 0.26]) { g.fillStyle = '#6C6A80'; g.strokeStyle = '#46445A'; g.beginPath(); g.arc(cx + dx * cs, cy - cs * 0.1, cs * 0.12, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#FFF4D6'; g.beginPath(); g.arc(cx + dx * cs, cy - cs * 0.1, cs * 0.04, 0, 7); g.fill(); }
    // a few skid puffs behind the cart + front particles
    T.drawSkid(g, cx - cs * 0.52, cy - 6, 14, 0.8); T.drawSkid(g, cx - cs * 0.68, cy - 10, 10, 0.5);
    const pk = { spring: 'petal', summer: 'mote', autumn: 'leaf', winter: 'snow' }[season];
    for (let i = 0; i < 6; i++) g.drawImage(im['particles/' + pk], ((i * 0.71 + 0.33) % 1) * W, L.table.y + ((i * 0.43 + 0.2) % 1) * L.table.h * 0.9, 22, 22);
    g.drawImage(im['particles/heart'], houses[0].x - 10, houses[0].y - S * 1.15, 26, 26);
    if (houses[1]) g.drawImage(im['particles/stardust'], houses[1].x + S * 0.3, houses[1].y - S * 1.05, 24, 24);
    // UI placeholders
    const rr = (r, fill) => { g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, 22); g.fillStyle = fill; g.fill(); };
    rr(L.bubble, 'rgba(255,255,255,0.93)'); rr(L.hud, 'rgba(255,255,255,0.9)');
    // timing of cached frames
    const t1 = performance.now();
    const sc = document.createElement('canvas'); sc.width = c.width; sc.height = c.height; const sg = sc.getContext('2d'); sg.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (let i = 0; i < 60; i++) { const g = sg; T.drawWall(g, L, season, t + i / 60, { dpr }); T.drawTable(g, L, season, { keep: hb.concat([cart]), seed: 3, roads, dpr }); T.drawRoads(g, roads, L, { dpr, glowEdges: ['e0'], glow: 0.5, t: i / 60 }); T.drawBakery(g, L, t, { puff: 0.5 }); }
    sg.getImageData(0, 0, 1, 1);   // flush the GPU queue so the timing is real
    const perFrame = (performance.now() - t1) / 60;
    return { url: c.toDataURL('image/png'), decor: T.decorRects(), tBuild, perFrame, wall: T.wallLayout(L) };
  })();
}

const hit = (a, b) => a.x < b.x1 && a.x + a.w > b.x0 && a.y < b.y1 && a.y + a.h > b.y0;
const hexRgb = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
const lum = rgb => { const a = rgb.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; };
const cr = (a, b) => { const x = lum(hexRgb(a)), y = lum(hexRgb(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

(async () => {
  fs.mkdirSync(ART, { recursive: true });
  for (const fn of fs.readdirSync(ART)) if (/^env_/.test(fn) && fn.endsWith('.png') && !process.argv[2]) fs.unlinkSync(path.join(ART, fn));
  const b = await chromium.launch(); const pg = await b.newPage();
  await pg.setContent('<html><body style="margin:0"></body></html>');
  await pg.addScriptTag({ content: fs.readFileSync(TA, 'utf8') });
  const save = (url, file) => fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  const only = process.argv[2];
  const issues = [], perf = [];
  for (const [W, H] of VPS) {
    const L = fakeLayout(W, H), { roads, houses } = fakeMap(L);
    for (const m of SEASONS) {
      const vp = `${W}x${H}`; if (only && !`${vp}_${m}`.includes(only)) continue;
      const r = await pg.evaluate(pageScene, { W, H, L, season: m, roads, houses, src: SRC, roofs: ROOF, opt: { roads: { snow: m === 'winter' ? 1 : 0 } } });
      save(r.url, path.join(ART, `env_scene_${m}_${vp}.png`));
      perf.push(`${vp.padEnd(9)} ${m.padEnd(7)} first draw (builds caches) ${r.tBuild.toFixed(1)} ms · cached frame (wall+table+roads w/ glow+bakery) ${r.perFrame.toFixed(2)} ms`);
      const S = L.houseS, keep = [{ n: 'hud', x0: L.hud.x, y0: L.hud.y, x1: L.hud.x + L.hud.w, y1: L.hud.y + L.hud.h }, { n: 'bubble', x0: L.bubble.x, y0: L.bubble.y, x1: L.bubble.x + L.bubble.w, y1: L.bubble.y + L.bubble.h },
        { n: 'bakery', x0: L.bakery.x, y0: L.bakery.y, x1: L.bakery.x + L.bakery.w, y1: L.bakery.y + L.bakery.h },
        ...houses.map((h, i) => ({ n: 'house' + i, x0: h.x - S / 2, y0: h.y - 0.95 * S, x1: h.x + S / 2, y1: h.y }))];
      for (const d of r.decor) for (const k of keep) if (hit(d, k)) issues.push(`${vp} ${m}: ${d.key} overlaps ${k.n}`);
      for (const d of r.decor) for (const e of roads.edges) for (const p of e.pts) if (p[0] > d.x + 6 && p[0] < d.x + d.w - 6 && p[1] > d.y + 6 && p[1] < d.y + d.h - 6) { issues.push(`${vp} ${m}: ${d.key} on road ${e.id}`); break; }
      if (m === 'spring') { const w = r.wall; console.log(`${vp.padEnd(9)} sky h ${w.h} k ${w.k.toFixed(4)} cx ${w.cx} tile ${w.tile.toFixed(1)} planet ${Math.round(w.planet.x)},${Math.round(w.planet.y)} r ${Math.round(w.planet.r)} moon ${Math.round(w.moon.x)},${Math.round(w.moon.y)} sun(summer) ${Math.round(w.sun.summer.x)},${Math.round(w.sun.summer.y)} sill y ${Math.round(w.sill.y)} rimY ${Math.round(w.rimY)} | decor ${r.decor.length}`); }
    }
  }
  console.log(perf.join('\n'));
  console.log(issues.length ? 'PLACEMENT ISSUES:\n  ' + issues.join('\n  ') : 'placement: no decoration overlaps a dome, the rocket base, HUD, bubble or a road');
  // ---- junction close-ups at 3× (2-way fork landscape, 3-way fork portrait) ----
  if (!only || only === 'junction') {
    const parts = [];
    for (const [W, H, m] of [[1556, 720, 'spring'], [720, 1556, 'winter'], [960, 720, 'autumn']]) {
      const L = fakeLayout(W, H), { roads, houses } = fakeMap(L), f = roads.nodes[roads.edges[1].from];
      const crop = { x: f.x - 130, y: f.y - 110, w: 260, h: 220, s: 3 };
      const r = await pg.evaluate(pageScene, { W, H, L, season: m, roads, houses, src: SRC, roofs: ROOF, opt: { roads: { snow: m === 'winter' ? 1 : 0 } }, crop });
      parts.push(r.url);
    }
    const url = await pg.evaluate(async (urls) => {
      const ims = await Promise.all(urls.map(u => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = u; })));
      const c = document.createElement('canvas'); c.width = ims.reduce((s, i) => s + i.width + 12, -12); c.height = ims[0].height; const g = c.getContext('2d');
      g.fillStyle = '#333'; g.fillRect(0, 0, c.width, c.height); let x = 0; for (const i of ims) { g.drawImage(i, x, 0); x += i.width + 12; }
      return c.toDataURL('image/png');
    }, parts);
    save(url, path.join(ART, 'env_junction_3x.png'));
  }
  // ---- states: reveal 0.35, reveal 0.7, hint glow + trail, winter snow ----
  if (!only || only === 'states') {
    const W = 960, H = 720, L = fakeLayout(W, H), { roads, houses } = fakeMap(L), parts = [];
    for (const [m, ro] of [['spring', { reveal: 0.35 }], ['spring', { reveal: 0.7 }], ['summer', { glowEdges: ['e0', 'e2', 'e4'], glow: 1, trail: ['e0', 'e1'], trailT: 1, t: 0.4 }], ['winter', { snow: 1 }]]) {
      const r = await pg.evaluate(pageScene, { W, H, L, season: m, roads, houses: ro.reveal ? houses.slice(0, 0).concat(houses.slice(0, 1)) : houses, src: SRC, roofs: ROOF, opt: { roads: ro } });
      parts.push(r.url);
    }
    const url = await pg.evaluate(async (urls) => {
      const ims = await Promise.all(urls.map(u => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = u; })));
      const w = ims[0].width / 2, h = ims[0].height / 2, c = document.createElement('canvas'); c.width = w * 2 + 10; c.height = h * 2 + 10; const g = c.getContext('2d');
      g.fillStyle = '#333'; g.fillRect(0, 0, c.width, c.height); ims.forEach((im, i) => g.drawImage(im, (i % 2) * (w + 10), Math.floor(i / 2) * (h + 10), w, h));
      return c.toDataURL('image/png');
    }, parts);
    save(url, path.join(ART, 'env_states_960x720.png'));
  }
  // ---- contrast: road body vs the ground per planet; answer colours vs the ground ----
  const CL = { spring: '#ECE6DA', summer: '#F1E6CB', autumn: '#EBDCC9', winter: '#E1E6EC' };
  console.log('WCAG contrast vs ground (per planet):');
  console.log('  road body #5F5C82', Object.entries(CL).map(([k, v]) => `${k} ${cr('#5F5C82', v).toFixed(2)}`).join(' · '), '| road outline #38365A vs spring', cr('#38365A', CL.spring).toFixed(2), '| lamp #FFF4D6 vs road', cr('#FFF4D6', '#5F5C82').toFixed(2));
  for (const [k, [base, dark]] of Object.entries(PAL)) console.log('  ' + k.padEnd(7), Object.entries(CL).map(([n, v]) => `${n} ${cr(base, v).toFixed(2)}/${cr(dark, v).toFixed(2)}`).join(' · '));
  // ---- sky seams: the band alone at 1600 and 720 widths, tile boundaries marked below each strip ----
  if (!only || only === 'sky') {
    const url = await pg.evaluate(async ({ src }) => {
      const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = s; });
      const im = {}; for (const k of Object.keys(src)) im[k] = await load(src[k]);
      window.MR.Assets = { img: k => im[k] || null };
      const T = window.MR.TableArt, rows = [];
      for (const m of ['spring', 'summer', 'autumn', 'winter']) for (const [W, H, por] of [[1600, 720, false], [720, 1556, true], [720, 960, true]]) {
        T._reset();
        const wallH = Math.round(H * (por ? 0.2 : 0.3)), L = { W, H, portrait: por, wall: { x: 0, y: 0, w: W, h: wallH } };
        const c = document.createElement('canvas'); c.width = W; c.height = wallH + 8; const g = c.getContext('2d');
        T.drawWall(g, L, m, 7, { dpr: 1 });
        const G = T.wallLayout(L); g.fillStyle = '#FF2E88';
        for (let x = G.x0; x < W; x += G.tile) if (x > 0) g.fillRect(Math.round(x) - 1, wallH + 2, 2, 6);
        for (let x = G.x0 - G.tile; x > 0; x -= G.tile) g.fillRect(Math.round(x) - 1, wallH + 2, 2, 6);
        rows.push(c);
      }
      const out = document.createElement('canvas'); out.width = 1600 + 720 + 720 + 40; out.height = rows.filter((_, i) => i % 3 === 0).reduce((s, c) => s + Math.max(c.height, rows[1].height) + 10, 0);
      const g = out.getContext('2d'); g.fillStyle = '#333'; g.fillRect(0, 0, out.width, out.height);
      let y = 0;
      for (let i = 0; i < rows.length; i += 3) { g.drawImage(rows[i], 0, y); g.drawImage(rows[i + 1], 1620, y); g.drawImage(rows[i + 2], 2360, y); y += Math.max(rows[i].height, rows[i + 1].height) + 10; }
      return out.toDataURL('image/png');
    }, { src: SRC });
    save(url, path.join(ART, 'env_sky_seams.png'));
  }
  await b.close(); console.log('wrote', ART);
})().catch(e => { console.error(e); process.exit(1); });
