// Bubu's Teacup Boat: environment RECIPE + composed preview scenes (Playwright + canvas, the real KB.TableArt).
// Run after tools/art_env.js:   node tools/env_scenes.js [filter]      (filter e.g. "rain", "720x1556", "junction", "states", "wall")
// Writes docs/art/env_scene_<mood>_<WxH>.png (4 shapes × 4 moods), docs/art/env_junction_3x.png (fork close-ups at 3×),
// docs/art/env_states_960x720.png (milk fill 0.35 / 0.7, hint glow + trail, rainbow milk bubbles), docs/art/env_wall_seams.png
// (the back wall alone at 1600 and 720 widths, strip seams marked) and prints a placement check (decorations vs cupcake
// houses / boat / jug dock / HUD / bubble / canal), the wall geometry per shape, frame timings and a contrast table.
// It also checks that game/js/table_art.js carries this RECIPE verbatim (`node tools/env_scenes.js sync` rewrites it there).
//
// ================================== RECIPE (render.js copies this; all numbers are logical px) ==================
// The back wall: env/wall_<m>.svg (1600×400, m ∈ sunny|breezy|rain|rainbow) is drawn by KB.TableArt.drawWall — render.js
// does NOT draw it itself; it only needs RECIPE.wallLayout(layout) (= KB.TableArt.wallLayout) for things in the wall:
//   * scale k = layout.wall.h / 400 — the whole SVG height always shows (tiles, shelves, window, sill, the counter's ledge).
//     landscape 1556×720 / 960×720: wall 216 → k 0.54 · portrait 720×1556: wall 311 → k 0.7775 · 720×960: wall 192 → k 0.48.
//   * window centre cx: landscape → the middle of the gap between the speech bubble's right edge and the HUD's left edge
//     when that gap ≥ 300·k, else W/2; portrait → W/2; clamped so the curtains stay on screen. The SVG covers
//     x0 … x0 + 1600·k; the strips 0…400 / 1200…1600 repeat to its left / right (period 400·k, whole device px: seamless).
//   * wallLayout(L) → { k, x0, y0, h, cx, tile, glass {x,y,w,h} (= the window opening: clip "outside" particles to it),
//     frame {x,y,w,h}, sill {x0,x1,y} (the sparrow's perch line), lamp {x,y,r}, rimY (the ledge top),
//     sun: {sunny|breezy|rain|rainbow: {x,y,r}} } — screen px.
//   * SKY[m] = [top, bottom] of the window sky, also in each SVG's <!-- sky --> comment.
//   * ANIM[m] = the live window drawn by drawWall (clouds, rain streaks, drops on the glass, sparkles, curtain flaps, lamp).
// Render order (DESIGN §7): drawWall → back particles (clip to wallLayout().glass) → drawTable → (light beams) → drawRoads →
//   drawBakery → houses … ; mood crossfade = drawWall/drawTable(old) then (new) with opt.alpha.
// =================================================================================================================
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const TA = path.join(ROOT, 'game/js/table_art.js');

// ==== RECIPE BEGIN ====
  const RECIPE = {
    WALL_VB: [1600, 400],                 // env/wall_<m>.svg viewBox (the back wall)
    WIN_X: 800,                           // the window's centre x in the SVG
    STRIP_L: [0, 400], STRIP_R: [1200, 1600],   // periodic strips repeated to the left / right of the SVG (period 400)
    OPENING: { x0: 520, x1: 1080, top: 54, bottom: 296, r: 10, mullX: [794, 806], mullY: [168, 178] },   // the glass
    FRAME: { x0: 494, x1: 1106, y0: 30, y1: 320 },   // the window frame
    CURTAIN: { L: [436, 520], R: [1080, 1164], rodY: 24, tieY: 206, bottom: 330 },   // the gingham curtains (tied back)
    LAMP: { x: 1182, y: 99, r: 8 },       // the wall lamp's bulb (switched on in the rain)
    SILL: { x0: 474, x1: 1126, y: 294 },  // the window sill (the sparrow's perch line)
    RIM_Y: 364,                           // the top of the counter's wooden back ledge (the counter starts at the SVG bottom)
    WALL_FRAC: { landscape: 0.30, portrait: 0.20 },   // layout.wall.h ≈ frac · H (World owns the exact value)
    SKY: { sunny: ['#8FD0F0', '#DDF2FB'], breezy: ['#A9D7EE', '#E6F4F8'], rain: ['#8C9DB4', '#C7D1DE'], rainbow: ['#F4C9A8', '#CFE3F2'] },
    SUN: { sunny: { x: 650, y: 112, r: 30 }, breezy: { x: 940, y: 110, r: 22 }, rain: { x: 800, y: 80, r: 24 }, rainbow: { x: 600, y: 236, r: 24 } },
    ANIM: {                               // the live view through the glass (wall units, per second)
      sunny: { clouds: 2, cloudV: 6, cloudA: 0.95, grey: 0, rain: 0, drops: 0, sparkle: 0, flaps: 0, lamp: 0 },
      breezy: { clouds: 4, cloudV: 46, cloudA: 0.95, grey: 0, rain: 0, drops: 0, sparkle: 0, flaps: 1, lamp: 0 },
      rain: { clouds: 2, cloudV: 9, cloudA: 0.8, grey: 1, rain: 46, drops: 10, sparkle: 0, flaps: 0, lamp: 1 },
      rainbow: { clouds: 1, cloudV: 4, cloudA: 0.7, grey: 0, rain: 0, drops: 0, sparkle: 14, flaps: 0, lamp: 0 },
    },
    /** Screen geometry of the back wall. Scale k = wall.h / 400 (the whole SVG height always shows: tiles, shelves, window,
     *  sill, back ledge). Window centre cx: landscape → the middle of the free gap between the speech bubble and the HUD (when
     *  that gap is ≥ 300·k wide, else W/2); portrait → W/2; clamped so the curtains stay on screen. The SVG covers
     *  x0 … x0 + 1600·k; the strip 0…400 repeats to its left, 1200…1600 to its right (period 400·k). glass = the window
     *  opening (outside particles are clipped to it), sill = the perch line, rimY = the ledge top, sun[m] = the light. */
    wallLayout(L) {
      const W = L.W, wall = L.wall || { x: 0, y: 0, w: W, h: Math.round(L.H * (L.portrait ? 0.2 : 0.3)) };
      const k = wall.h / 400, CU = this.CURTAIN;
      let cx = W / 2;
      if (!L.portrait && L.bubble && L.hud) {
        const g0 = L.bubble.x + L.bubble.w, g1 = L.hud.x;
        if (g1 - g0 >= 300 * k) cx = (g0 + g1) / 2;
      }
      const half = (CU.R[1] - CU.L[0]) / 2 * k;
      cx = Math.round(W > 2 * half ? Math.max(half, Math.min(W - half, cx)) : W / 2);
      const x0 = cx - 800 * k, y0 = wall.y, Op = this.OPENING, F = this.FRAME;
      const sx = u => x0 + u * k, sy = v => y0 + v * k;
      const out = { k, x0, y0, W, h: wall.h, cx, tile: 400 * k,
        glass: { x: sx(Op.x0), y: sy(Op.top), w: (Op.x1 - Op.x0) * k, h: (Op.bottom - Op.top) * k, arcY: sy(Op.top), r: Op.r * k },
        frame: { x: sx(F.x0), y: sy(F.y0), w: (F.x1 - F.x0) * k, h: (F.y1 - F.y0) * k },
        sill: { x0: sx(this.SILL.x0), x1: sx(this.SILL.x1), y: sy(this.SILL.y) },
        lamp: { x: sx(this.LAMP.x), y: sy(this.LAMP.y), r: this.LAMP.r * k },
        rimY: sy(this.RIM_Y), sun: {} };
      for (const m in this.SUN) { const s = this.SUN[m]; out.sun[m] = { x: sx(s.x), y: sy(s.y), r: s.r * k }; }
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
const MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
const NAMES = [...MOODS.flatMap(m => ['env/wall_' + m, 'env/plant_' + m]), 'env/bakery', 'env/crater', 'env/rock', 'env/flag', 'particles/droplet', 'particles/ripple', 'particles/bubble', 'particles/heart', 'particles/petal', 'particles/leaf', 'particles/mote', 'particles/sparkle'];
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
  const door = { x: bakery.x + bw / 2, y: bakery.y + bh }, start = { x: door.x + bw / 2 + 38, y: door.y };   // like world.js: the canal root = the dock box bottom centre, the boat waits just right of it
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
  const node = (x, y) => (nodes.push({ id: nodes.length ? 'n' + nodes.length : 'root', x, y }), nodes.length - 1);   // string ids like world.js
  const edge = (a, b, via) => { const P = [[nodes[a].x, nodes[a].y], ...via, [nodes[b].x, nodes[b].y]]; const r = resample(crSpline(P), 8); const bumps = []; for (let s = 70; s < r.len - 40; s += 140) if (a !== 0 || s > 150) bumps.push(s); edges.push({ id: 'e' + edges.length, from: nodes[a].id, to: nodes[b].id, ...r, bumps }); };   // bumps like world.js (every 140 from 70)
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

function pageScene({ W, H, L, mood, roads, houses, src, opt, roofs, crop }) {
  const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = s; });
  return (async () => {
    const im = {}; for (const k of Object.keys(src)) im[k] = await load(src[k]);
    window.KB.Assets = { img: k => im[k] || null };
    const T = window.KB.TableArt; T._reset();
    const dpr = crop ? crop.s : 1;
    const c = document.createElement('canvas'); c.width = (crop ? crop.w : W) * dpr; c.height = (crop ? crop.h : H) * dpr; const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, crop ? -crop.x * dpr : 0, crop ? -crop.y * dpr : 0);
    const S = L.houseS, hb = houses.map(h => ({ x0: h.x - S / 2 - 6, y0: h.y - 0.95 * S - 6, x1: h.x + S / 2 + 6, y1: h.y + 8 }));
    const cart = { x0: L.start.x - L.cartS / 2, y0: L.start.y - L.cartS * 0.75, x1: L.start.x + L.cartS / 2, y1: L.start.y + 6 };
    const t = opt.t || 3.2;
    const t0 = performance.now();
    T.drawWall(g, L, mood, t, { dpr });
    T.drawTable(g, L, mood, { keep: hb.concat([cart]), seed: 3, roads, dpr });
    T.drawRoads(g, roads, L, Object.assign({ dpr, t, quality: 1 }, opt.roads || {}));
    T.drawBakery(g, L, t, { puff: 0.8 });
    const tBuild = performance.now() - t0;
    // fake cupcake houses: a pier, a fluted liner with a door, a frosting swirl roof, a cherry, a sign board
    houses.slice().sort((a, b) => a.y - b.y).forEach((h) => {
      const x = h.x - S / 2, y = h.y - 0.95 * S, col = roofs[houses.indexOf(h) % roofs.length];
      g.fillStyle = '#C9A06E'; g.strokeStyle = '#8E6A42'; g.lineWidth = 3; g.beginPath(); g.roundRect(h.x - S * 0.5, h.y - 6, S, 18, 5); g.fill(); g.stroke();
      g.lineWidth = 4;
      g.fillStyle = '#EAD3AE'; g.strokeStyle = '#9A7650'; g.beginPath(); g.moveTo(x + S * 0.12, y + S * 0.5); g.lineTo(x + S * 0.88, y + S * 0.5); g.lineTo(x + S * 0.8, h.y - 6); g.lineTo(x + S * 0.2, h.y - 6); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#FFF3DC'; g.strokeStyle = '#B79A70'; g.beginPath(); g.ellipse(h.x, y + S * 0.42, S * 0.44, S * 0.2, 0, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.ellipse(h.x, y + S * 0.25, S * 0.28, S * 0.15, 0, 0, 7); g.fill(); g.stroke();
      g.fillStyle = col[0]; g.strokeStyle = col[1]; g.beginPath(); g.roundRect(h.x - S * 0.1, h.y - S * 0.3, S * 0.2, S * 0.24, 8); g.fill(); g.stroke();
      g.fillStyle = '#C8475A'; g.beginPath(); g.arc(h.x + S * 0.05, y + S * 0.08, S * 0.06, 0, 7); g.fill();
      g.fillStyle = '#FFF6E4'; g.strokeStyle = '#9A7650'; g.beginPath(); g.roundRect(h.x - S * 0.22, y + S * 0.3, S * 0.44, S * 0.2, 8); g.fill(); g.stroke();
      g.fillStyle = col[0]; g.beginPath(); g.arc(h.x, y + S * 0.4, S * 0.07, 0, 7); g.fill();
    });
    // fake teacup boat at the start (white cup, gold rim, a grey koala head)
    const cs = L.cartS, cx = L.start.x, cy = L.start.y;
    T.drawSkid(g, cx - cs * 0.55, cy - 2, 22, 0.8); T.drawSkid(g, cx - cs * 0.85, cy - 4, 32, 0.45);
    g.fillStyle = '#F3EEE4'; g.strokeStyle = '#8E857A'; g.lineWidth = 3; g.beginPath(); g.ellipse(cx, cy, cs * 0.46, cs * 0.1, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#A9ACB8'; g.strokeStyle = '#5F6273'; g.beginPath(); g.arc(cx + cs * 0.02, cy - cs * 0.5, cs * 0.16, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#FBF8F2'; g.strokeStyle = '#8E857A'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx - cs * 0.36, cy - cs * 0.4); g.lineTo(cx + cs * 0.36, cy - cs * 0.4); g.quadraticCurveTo(cx + cs * 0.34, cy - cs * 0.02, cx, cy - cs * 0.02); g.quadraticCurveTo(cx - cs * 0.34, cy - cs * 0.02, cx - cs * 0.36, cy - cs * 0.4); g.fill(); g.stroke();
    g.strokeStyle = '#D8B65E'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx - cs * 0.36, cy - cs * 0.4); g.lineTo(cx + cs * 0.36, cy - cs * 0.4); g.stroke();
    // a few particles
    const pk = { sunny: 'mote', breezy: 'leaf', rain: 'droplet', rainbow: 'bubble' }[mood];
    for (let i = 0; i < 6; i++) g.drawImage(im['particles/' + pk], ((i * 0.71 + 0.33) % 1) * W, L.table.y + ((i * 0.43 + 0.2) % 1) * L.table.h * 0.9, 24, 24);
    g.drawImage(im['particles/heart'], houses[0].x - 10, houses[0].y - S * 1.15, 26, 26);
    // UI placeholders
    const rr = (r, fill) => { g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, 22); g.fillStyle = fill; g.fill(); };
    rr(L.bubble, 'rgba(255,255,255,0.93)'); rr(L.hud, 'rgba(255,255,255,0.9)');
    // timing of cached frames (wall live + table + canal with live ripples + hint glow + dock)
    const sc = document.createElement('canvas'); sc.width = c.width; sc.height = c.height; const sg = sc.getContext('2d'); sg.setTransform(dpr, 0, 0, dpr, 0, 0);
    const frames = (q, rip) => {
      const t1 = performance.now();
      for (let i = 0; i < 60; i++) { T.drawWall(sg, L, mood, t + i / 60, { dpr, quality: q }); T.drawTable(sg, L, mood, { keep: hb.concat([cart]), seed: 3, roads, dpr }); T.drawRoads(sg, roads, L, { dpr, glowEdges: ['e0'], glow: 0.5, t: rip ? t + i / 60 : undefined, quality: q }); T.drawBakery(sg, L, t + i / 60, { puff: 0.5 }); }
      sg.getImageData(0, 0, 1, 1);
      return (performance.now() - t1) / 60;
    };
    frames(1, true);
    const perFrame = frames(1, true), perFrameNoRip = frames(1, false);
    // ripple layer alone
    const t2 = performance.now();
    for (let i = 0; i < 120; i++) T.drawRoads(sg, roads, L, { dpr, t: i / 60, quality: 1 });
    sg.getImageData(0, 0, 1, 1);
    const roadsRip = (performance.now() - t2) / 120;
    const t3 = performance.now();
    for (let i = 0; i < 120; i++) T.drawRoads(sg, roads, L, { dpr, quality: 1 });
    sg.getImageData(0, 0, 1, 1);
    const roadsStatic = (performance.now() - t3) / 120;
    return { url: c.toDataURL('image/png'), decor: T.decorRects(), tBuild, perFrame, perFrameNoRip, roadsRip, roadsStatic, wall: T.wallLayout(L) };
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
    for (const m of MOODS) {
      const vp = `${W}x${H}`; if (only && !`${vp}_${m}`.includes(only)) continue;
      const r = await pg.evaluate(pageScene, { W, H, L, mood: m, roads, houses, src: SRC, roofs: ROOF, opt: { roads: { snow: m === 'rainbow' ? 1 : 0 } } });
      save(r.url, path.join(ART, `env_scene_${m}_${vp}.png`));
      perf.push(`${vp.padEnd(9)} ${m.padEnd(7)} first draw ${r.tBuild.toFixed(1)} ms · frame (wall+table+canal+glow+dock) ${r.perFrame.toFixed(2)} ms with ripples / ${r.perFrameNoRip.toFixed(2)} ms without · canal alone ${r.roadsRip.toFixed(2)} / ${r.roadsStatic.toFixed(2)} ms`);
      const S = L.houseS, keep = [{ n: 'hud', x0: L.hud.x, y0: L.hud.y, x1: L.hud.x + L.hud.w, y1: L.hud.y + L.hud.h }, { n: 'bubble', x0: L.bubble.x, y0: L.bubble.y, x1: L.bubble.x + L.bubble.w, y1: L.bubble.y + L.bubble.h },
        { n: 'bakery', x0: L.bakery.x, y0: L.bakery.y, x1: L.bakery.x + L.bakery.w, y1: L.bakery.y + L.bakery.h },
        ...houses.map((h, i) => ({ n: 'house' + i, x0: h.x - S / 2, y0: h.y - 0.95 * S, x1: h.x + S / 2, y1: h.y }))];
      for (const d of r.decor) for (const k of keep) if (hit(d, k)) issues.push(`${vp} ${m}: ${d.key} overlaps ${k.n}`);
      for (const d of r.decor) for (const e of roads.edges) for (const p of e.pts) if (p[0] > d.x + 6 && p[0] < d.x + d.w - 6 && p[1] > d.y + 6 && p[1] < d.y + d.h - 6) { issues.push(`${vp} ${m}: ${d.key} on canal ${e.id}`); break; }
      if (m === 'sunny') { const w = r.wall; console.log(`${vp.padEnd(9)} wall h ${w.h} k ${w.k.toFixed(4)} cx ${w.cx} strip ${w.tile.toFixed(1)} glass ${Math.round(w.glass.x)},${Math.round(w.glass.y)} ${Math.round(w.glass.w)}×${Math.round(w.glass.h)} sill y ${Math.round(w.sill.y)} rimY ${Math.round(w.rimY)} | decor ${r.decor.length}`); }
    }
  }
  console.log(perf.join('\n'));
  console.log(issues.length ? 'PLACEMENT ISSUES:\n  ' + issues.join('\n  ') : 'placement: no decoration overlaps a cupcake house, the jug dock, HUD, bubble or the canal');
  const strip = async (parts, file) => {
    const url = await pg.evaluate(async (urls) => {
      const ims = await Promise.all(urls.map(u => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = u; })));
      const c = document.createElement('canvas'); c.width = ims.reduce((s, i) => s + i.width + 12, -12); c.height = ims[0].height; const g = c.getContext('2d');
      g.fillStyle = '#333'; g.fillRect(0, 0, c.width, c.height); let x = 0; for (const i of ims) { g.drawImage(i, x, 0); x += i.width + 12; }
      return c.toDataURL('image/png');
    }, parts);
    save(url, file);
  };
  // ---- junction close-ups at 3× ----
  if (!only || only === 'junction') {
    const parts = [];
    for (const [W, H, m] of [[1556, 720, 'sunny'], [720, 1556, 'rainbow'], [960, 720, 'rain']]) {
      const L = fakeLayout(W, H), { roads, houses } = fakeMap(L), e1 = roads.edges[1], f = roads.nodes.find(n => n.id === e1.from);
      const crop = { x: f.x - 130, y: f.y - 110, w: 260, h: 220, s: 3 };
      const r = await pg.evaluate(pageScene, { W, H, L, mood: m, roads, houses, src: SRC, roofs: ROOF, opt: { roads: { snow: m === 'rainbow' ? 1 : 0 } }, crop });
      parts.push(r.url);
    }
    // and the jug dock at 3×
    { const W = 960, H = 720, L = fakeLayout(W, H), { roads, houses } = fakeMap(L), b = L.bakery;
      const r = await pg.evaluate(pageScene, { W, H, L, mood: 'sunny', roads, houses, src: SRC, roofs: ROOF, opt: { roads: {} }, crop: { x: b.x - 20, y: b.y - 10, w: 260, h: 220, s: 3 } });
      parts.push(r.url); }
    await strip(parts, path.join(ART, 'env_junction_3x.png'));
  }
  // ---- states: fill 0.35, fill 0.7, hint glow + trail, rainbow bubbles ----
  if (!only || only === 'states') {
    const W = 960, H = 720, L = fakeLayout(W, H), { roads, houses } = fakeMap(L), parts = [];
    for (const [m, ro] of [['sunny', { reveal: 0.35 }], ['sunny', { reveal: 0.7 }], ['breezy', { glowEdges: ['e0', 'e2', 'e4'], glow: 1, trail: ['e0', 'e1'], trailT: 1, t: 0.4 }], ['rainbow', { snow: 1 }]]) {
      const r = await pg.evaluate(pageScene, { W, H, L, mood: m, roads, houses: ro.reveal ? houses.slice(0, 1) : houses, src: SRC, roofs: ROOF, opt: { roads: ro } });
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
  // ---- contrast: answer colours vs the counter and the milk ----
  console.log('WCAG contrast (base/dark) vs counter #E9C99A and milk #FFF8EC; canal rim #C79E6B vs counter', cr('#C79E6B', '#E9C99A').toFixed(2), '| inner wall #B48A5A vs milk', cr('#B48A5A', '#FFF8EC').toFixed(2));
  for (const [k, [base, dark]] of Object.entries(PAL)) console.log('  ' + k.padEnd(7), `counter ${cr(base, '#E9C99A').toFixed(2)}/${cr(dark, '#E9C99A').toFixed(2)} · milk ${cr(base, '#FFF8EC').toFixed(2)}/${cr(dark, '#FFF8EC').toFixed(2)}`);
  // ---- wall seams: the wall alone at 1600 and 720 widths, strip boundaries marked below each band ----
  if (!only || only === 'wall') {
    const url = await pg.evaluate(async ({ src }) => {
      const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = s; });
      const im = {}; for (const k of Object.keys(src)) im[k] = await load(src[k]);
      window.KB.Assets = { img: k => im[k] || null };
      const T = window.KB.TableArt, rows = [];
      for (const m of ['sunny', 'breezy', 'rain', 'rainbow']) for (const [W, H, por] of [[1600, 720, false], [720, 1556, true], [720, 960, true]]) {
        T._reset();
        const wallH = Math.round(H * (por ? 0.2 : 0.3)), L = { W, H, portrait: por, wall: { x: 0, y: 0, w: W, h: wallH } };
        const c = document.createElement('canvas'); c.width = W; c.height = wallH + 8; const g = c.getContext('2d');
        T.drawWall(g, L, m, 7, { dpr: 1 });
        const G = T.wallLayout(L); g.fillStyle = '#FF2E88';
        for (const u of [0, 400, 1200, 1600]) { const x = G.x0 + u * G.k; if (x > 0 && x < W) g.fillRect(Math.round(x) - 1, wallH + 2, 2, 6); }
        for (let x = G.x0 - G.tile; x > 0; x -= G.tile) g.fillRect(Math.round(x) - 1, wallH + 2, 2, 6);
        for (let x = G.x0 + 1600 * G.k + G.tile; x < W; x += G.tile) g.fillRect(Math.round(x) - 1, wallH + 2, 2, 6);
        rows.push(c);
      }
      const out = document.createElement('canvas'); out.width = 1600 + 720 + 720 + 40; out.height = rows.filter((_, i) => i % 3 === 0).reduce((s, c) => s + Math.max(c.height, rows[1].height) + 10, 0);
      const g = out.getContext('2d'); g.fillStyle = '#333'; g.fillRect(0, 0, out.width, out.height);
      let y = 0;
      for (let i = 0; i < rows.length; i += 3) { g.drawImage(rows[i], 0, y); g.drawImage(rows[i + 1], 1620, y); g.drawImage(rows[i + 2], 2360, y); y += Math.max(rows[i].height, rows[i + 1].height) + 10; }
      return out.toDataURL('image/png');
    }, { src: SRC });
    save(url, path.join(ART, 'env_wall_seams.png'));
  }
  await b.close(); console.log('wrote', ART);
})().catch(e => { console.error(e); process.exit(1); });
