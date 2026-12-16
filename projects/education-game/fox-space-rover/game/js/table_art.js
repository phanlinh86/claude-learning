/* MR.TableArt (Rin's Moon Rover) — the planet ground (play map), the glowing moon roads, the sky band, Rin's rocket base
 * and the wheels' moon-dust puffs. Pure canvas code over MR.Assets images (DESIGN §0.2, §0.5, §4.4, §8). Code names stay
 * from the bakery game: table = the planet ground, wall = the sky band, bakery = the rocket base.
 *
 *   MR.TableArt.drawTable(ctx, layout, season, opt)   the planet ground in layout.table: calm light moon dust per planet,
 *       soft tone patches, dust specks, soft craters (rim highlight + darker bowl), moon pebbles, season flecks (petals /
 *       sand glints / rust flecks / ice glints), a soft cool vignette and seeded decorations (env/crater, env/rock, env/flag,
 *       env/plant_<m>) kept away from opt.keep rects, layout.bakery / bubble / hud / start and (if given) the road polylines.
 *       opt = { keep: [{x0,y0,x1,y1}], seed, roads (optional, the roads object), alpha, dpr }.
 *       Cached bitmap per (W, H, season, seed, keep rects, roads.key) — a small LRU of 4 (two seasons crossfading).
 *   MR.TableArt.drawRoads(ctx, roads, layout, opt)    shadow → outline → slate-violet shade/body → fine dust → dashed light
 *       centre line → crater bumps → lamp sockets; a second bitmap holds the LIT cream lamps with their glow.
 *       roads = { key, nodes:[{x,y}], edges:[{id, from, to, pts:[[x,y]…], len, cum:[…], bumps?:[s…]}] }, layout.roadW = width.
 *       opt = { reveal 0..1 (the road lays out from the root along the tree, children after their parent, and the lamps light
 *         up one by one just behind the front; default 1), glowEdges: [ids], glow 0..1 (hint: warm halo + marching light dots),
 *         trail: [ids], trailT 0..1 (soft cream "driven" sheen), snow 0..1 (snow dusting), t (s), quality 0.5..1, alpha, dpr }.
 *       Static road = ONE cached bitmap per (roads.key, W, H, roadW, dpr) + one lamp bitmap; reveal < 1 draws them through
 *       clips of circles along the revealed path; the snow overlay is a third lazily-built bitmap.
 *   MR.TableArt.drawWall(ctx, layout, season, t, opt) the sky band (env/wall_<m> scaled to layout.wall.h and TILED sideways —
 *       the SVG is periodic) + live: a soft ringed planet and a far moon drifting slowly, the warm sun (summer), ≤ 18 cheap
 *       star twinkles, falling snow (winter). opt = { alpha, quality, dpr }. Cached per (W, wall.h, season, cx, dpr);
 *       a frame = 1 band blit + 2–3 body blits + ≤ 18 twinkle blits (+ one snow path).
 *   MR.TableArt.drawBakery(ctx, layout, t, opt)       env/bakery (the rocket base) at layout.bakery (bottom-centre of the box,
 *       fit inside), a soft contact shadow, the rocket porthole's warm glow pulse (+ opt.ding flash), a blinking radar beacon,
 *       opt.puff 0..1 soft moon-dust puffs from the hatch. opt = { alpha, puff, ding }.
 *   MR.TableArt.drawSkid(ctx, x, y, r, a)             a soft moon-dust puff (radius r, alpha a).
 *   MR.TableArt.wallLayout(layout)  → RECIPE.wallLayout (screen geometry of the sky band: k, x0, glass = the whole band, sun …)
 *   MR.TableArt.bumps(roads, layout) → [{edge, s, x, y}] the crater-bump spots (edge.bumps when the world gives them).
 *   MR.TableArt.bakeryPoints(layout) → {door, oven (= porthole), chimney (= hatch puff origin), box} in screen px.
 *   MR.TableArt.decorRects() → last placed ground decorations [{key, x, y, w, h}] (tests / debug).
 *   MR.TableArt.RECIPE — the sky RECIPE (same literal as tools/env_scenes.js), MR.TableArt.SPRITES — asset keys used.
 *   MR.TableArt._reset() — drop every cache (tests; also call on memory pressure / dpr change).
 *
 * season: 'spring'|'summer'|'autumn'|'winter' or 0..3. Rects: layout.wall/table/bakery/bubble/hud are {x, y, w, h}
 * (top-left); keep rects are {x0, y0, x1, y1}. Node-safe at load (no DOM until the first draw); without a DOM (node tests)
 * every draw falls back to drawing straight into ctx without caches. Nothing is allocated per frame on the cached paths.
 */
(function (MR) {
  'use strict';
  const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
  const sIndex = s => (typeof s === 'number' ? ((Math.round(s) % 4) + 4) % 4 : Math.max(0, SEASONS.indexOf(s)));
  // ---- palette (DESIGN §0.2) ----
  const GROUND = ['#ECE6DA', '#F1E6CB', '#EBDCC9', '#E1E6EC'];
  const BOWL = ['#DCD4C6', '#E2D3B2', '#DBC7B0', '#CBD3DD'];
  const FLECK = ['#F3E3E6', '#FFF8E6', '#D9BBA0', '#FFFFFF'];   // spring petals · summer sand glints · autumn rust · winter ice
  const PEBBLE = { fill: '#C9C2B6', shade: '#ADA597', ol: '#8E8799' };
  const ROAD = { body: '#5F5C82', shade: '#4A4770', ol: '#38365A', light: '#75729A', lamp: '#FFF4D6', lampOff: '#9F9BBB', line: '#D9D6EE', rim: '#8F8CB4' };
  const SPRITES = ['env/wall_spring', 'env/wall_summer', 'env/wall_autumn', 'env/wall_winter', 'env/bakery', 'env/crater', 'env/rock', 'env/flag',
    'env/plant_spring', 'env/plant_summer', 'env/plant_autumn', 'env/plant_winter'];
  // decoration sprites: [w, h, anchorX, anchorY] (viewBox, bottom anchors; tools/art_env.js)
  const DEC = { crater: [140, 70, 70, 64], rock: [90, 60, 45, 56], flag: [70, 110, 30, 106], plant: [120, 140, 60, 136] };
  // rocket base: door = hatch step (anchor), oven = rocket porthole [x, y, r], chimney = hatch puff origin, dish = radar beacon
  const BAKERY = { w: 260, h: 240, door: [130, 236], oven: [214, 104, 12], chimney: [130, 168], dish: [42, 62] };

  // =================================================================================================================
  // RECIPE — copied verbatim from tools/env_scenes.js (env_scenes checks they are identical)
  // =================================================================================================================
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

  // ---- small helpers ----
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const hasDOM = () => typeof document !== 'undefined' && !!document.createElement;
  const hasP2D = () => typeof Path2D !== 'undefined';
  function canvas(w, h) {
    if (!hasDOM()) return null;
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c;
  }
  const img = k => (MR.Assets && MR.Assets.img ? MR.Assets.img(k) : null);
  function dprOf(ctx, opt) {
    if (opt && opt.dpr) return clamp(opt.dpr, 1, 3);
    try { const m = ctx.getTransform && ctx.getTransform(); if (m && m.a) return clamp(Math.abs(m.a), 1, 2); } catch (e) { /* node mock */ }
    return 1;
  }
  const hstr = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  const hexRgb = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
  const mixHex = (a, b, t) => { const x = hexRgb(a), y = hexRgb(b); return 'rgb(' + x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',') + ')'; };
  /** soft round sprite (cached): radial gradient of colour c ("r,g,b"), alpha a0 at the centre → 0 */
  const SOFT = {};
  function soft(c, a0, size) {
    const key = c + a0 + size;
    if (SOFT[key] !== undefined) return SOFT[key];
    const cv = canvas(size, size); if (!cv) return (SOFT[key] = null);
    const g = cv.getContext('2d'), r = size / 2, gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, `rgba(${c},${a0})`); gr.addColorStop(0.5, `rgba(${c},${a0 * 0.5})`); gr.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, size, size);
    return (SOFT[key] = cv);
  }

  // =================================================================================================================
  // GROUND (table)
  // =================================================================================================================
  const TCACHE = [];          // [{key, c, x, y, w, h, decor}] LRU (≤ 4)
  let lastTable = null;       // fast path: same args as the last call → that entry, no string building
  let lastDecor = [];
  function tableKey(L, si, seed, keep, roads) {
    let s = L.W + 'x' + L.H + '|' + si + '|' + seed + '|' + (roads ? roads.key : '') + '|' + (L.roadW || 0);
    for (const r of keep) s += '|' + Math.round(r.x0) + ',' + Math.round(r.y0) + ',' + Math.round(r.x1) + ',' + Math.round(r.y1);
    const b = L.bakery; if (b) s += '|b' + Math.round(b.x) + ',' + Math.round(b.y);
    return s;
  }
  function tableRect(L) {
    if (L.table) return L.table;
    const wy = L.wall ? L.wall.y + L.wall.h : Math.round(L.H * (L.portrait ? 0.2 : 0.3));
    return { x: 0, y: wy, w: L.W, h: L.H - wy };
  }
  /** the rects decorations must avoid (screen coords, {x0,y0,x1,y1}) */
  function keepRects(L, opt) {
    const out = [];
    for (const r of (opt.keep || [])) out.push(r);
    const add = (r, m) => { if (r) out.push({ x0: r.x - m, y0: r.y - m, x1: r.x + r.w + m, y1: r.y + r.h + m }); };
    add(L.bakery, 16); add(L.bubble, 10); add(L.hud, 10);
    if (L.start) out.push({ x0: L.start.x - 90, y0: L.start.y - 90, x1: L.start.x + 90, y1: L.start.y + 60 });
    return out;
  }
  /** min distance² from (x,y) to any road point (coarse: every 2nd point) */
  function roadD2(roads, x, y) {
    let best = 1e12;
    for (const e of roads.edges) { const p = e.pts; for (let i = 0; i < p.length; i += 2) { const dx = p[i][0] - x, dy = p[i][1] - y, d = dx * dx + dy * dy; if (d < best) best = d; } }
    return best;
  }
  function placeDecor(L, si, seed, keep, roads, T) {
    const r = rng(0xBA4E + seed * 977 + si * 31 + Math.round(L.W) * 7 + Math.round(L.H) * 3);
    const m = SEASONS[si], sc = Math.min(L.W, L.H) / 720;
    const list = [['env/crater', 'crater', 1.2], ['env/plant_' + m, 'plant', 0.8], ['env/flag', 'flag', 0.82], ['env/rock', 'rock', 1.0], ['env/crater', 'crater', 0.85], ['env/rock', 'rock', 0.72]];
    const placed = [], roadClear = (L.roadW || 72) / 2 + 22;
    for (const [key, kind, s0] of list) {
      const d = DEC[kind], s = s0 * sc * (0.92 + r() * 0.16), w = d[0] * s, h = d[1] * s;
      const rot = 0;
      for (let tries = 0; tries < 90; tries++) {
        // prefer the ground's edges (decor sits at the sides, the middle stays for the map)
        const edge = r() < 0.75;
        let x = T.x + r() * T.w, y = T.y + h * 0.7 + r() * (T.h - h * 0.6);
        if (edge) { const side = Math.floor(r() * 4); if (side === 0) x = T.x + w * 0.2 + r() * w * 0.4; else if (side === 1) x = T.x + T.w - w * 0.2 - r() * w * 0.4; else if (side === 2) y = T.y + T.h - r() * h * 0.3; else y = T.y + h * 0.9 + r() * h * 0.3; }
        const bx = { x0: x - w * 0.5 - 8, y0: y - h - 8, x1: x + w * 0.5 + 8, y1: y + 6 };
        if (bx.y0 < T.y + 4 || x < T.x - w * 0.15 || x > T.x + T.w + w * 0.15 || y > T.y + T.h + h * 0.25) continue;
        let bad = false;
        for (const k of keep) if (bx.x0 < k.x1 && bx.x1 > k.x0 && bx.y0 < k.y1 && bx.y1 > k.y0) { bad = true; break; }
        if (!bad) for (const p of placed) if (bx.x0 < p.bx.x1 + 10 && bx.x1 > p.bx.x0 - 10 && bx.y0 < p.bx.y1 + 10 && bx.y1 > p.bx.y0 - 10) { bad = true; break; }
        if (!bad && roads) {
          const rr = roadClear + Math.min(w, h) * 0.5;
          if (roadD2(roads, x, y - h * 0.5) < rr * rr || roadD2(roads, x - w * 0.4, y - h * 0.3) < roadClear * roadClear || roadD2(roads, x + w * 0.4, y - h * 0.3) < roadClear * roadClear) bad = true;
        }
        if (bad) continue;
        placed.push({ key, kind, x, y, w, h, rot, s, bx });
        break;
      }
    }
    return placed;
  }
  /** a soft cartoon crater seen from above-front: light raised rim, darker bowl, shadow inside the upper-left wall */
  function craterAt(g, x, y, rx, si) {
    const ry = rx * 0.6, bowl = BOWL[si];
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(x, y, rx * 1.18, ry * 1.2, 0, 0, 6.283); g.fill();
    g.fillStyle = bowl; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 6.283); g.fill();
    g.save(); g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 6.283); g.clip();
    g.fillStyle = 'rgba(90,80,104,0.13)'; g.beginPath(); g.ellipse(x - rx * 0.1, y - ry * 0.18, rx, ry, 0, 0, 6.283); g.fill();
    g.fillStyle = mixHex(bowl, GROUND[si], 0.55); g.beginPath(); g.ellipse(x + rx * 0.16, y + ry * 0.3, rx * 0.86, ry * 0.8, 0, 0, 6.283); g.fill();
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = Math.max(1, rx * 0.08); g.lineCap = 'round';
    g.beginPath(); g.ellipse(x, y, rx * 1.02, ry * 1.04, 0, 0.35, 2.75); g.stroke();
    g.strokeStyle = 'rgba(90,80,104,0.16)'; g.lineWidth = Math.max(1, rx * 0.06);
    g.beginPath(); g.ellipse(x, y, rx * 0.98, ry * 0.98, 0, 3.5, 5.9); g.stroke();
  }
  function pebbleAt(g, x, y, s, a) {
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = 'rgba(90,80,104,0.14)'; g.beginPath(); g.ellipse(s * 0.25, s * 0.5, s * 1.05, s * 0.45, 0, 0, 6.283); g.fill();
    g.fillStyle = PEBBLE.fill; g.strokeStyle = PEBBLE.ol; g.lineWidth = Math.max(0.8, s * 0.22);
    g.beginPath(); g.ellipse(0, 0, s, s * 0.68, 0, 0, 6.283); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.65)'; g.beginPath(); g.ellipse(-s * 0.3, -s * 0.25, s * 0.35, s * 0.2, 0, 0, 6.283); g.fill();
    g.restore();
  }
  function fallbackDecor(g, d, si) {   // when a decoration sprite is not loaded: canvas stand-ins
    if (d.kind === 'crater') craterAt(g, d.x, d.y - d.h * 0.42, d.w * 0.4, si);
    else if (d.kind === 'rock') { pebbleAt(g, d.x - d.w * 0.12, d.y - d.h * 0.35, d.w * 0.22, -0.1); pebbleAt(g, d.x + d.w * 0.2, d.y - d.h * 0.25, d.w * 0.13, 0.2); }
    else {
      g.strokeStyle = '#6E6B8E'; g.lineWidth = 3; g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(d.x, d.y - d.h * 0.85); g.stroke();
      g.fillStyle = '#F3EEDF'; g.beginPath(); g.moveTo(d.x, d.y - d.h * 0.85); g.lineTo(d.x + d.w * 0.5, d.y - d.h * 0.72); g.lineTo(d.x, d.y - d.h * 0.6); g.closePath(); g.fill();
    }
  }
  function paintTable(g, L, si, seed, keep, roads, T) {
    const W = T.w, H = T.h, r = rng(0x7AB1E + si * 13 + seed * 101), sc = Math.min(L.W, L.H) / 720;
    g.fillStyle = GROUND[si]; g.fillRect(T.x, T.y, W, H);
    // big soft tone patches (lighter dust / slightly darker hollows): calm, low contrast
    const lite = soft('255,255,255', 0.5, 128), dark = soft(hexRgb(BOWL[si]).join(','), 0.9, 128);
    if (lite && dark) {
      const n = Math.round(clamp(W * H / 50000, 8, 30));
      for (let i = 0; i < n; i++) { const w = (160 + r() * 320) * sc, h = w * (0.4 + r() * 0.25); g.globalAlpha = 0.35 + r() * 0.4; g.drawImage(r() < 0.55 ? lite : dark, T.x + r() * W - w / 2, T.y + r() * H - h / 2, w, h); }
      g.globalAlpha = 1;
    }
    // fine dust specks
    const nS = Math.round(W * H / 700);
    for (let i = 0; i < nS; i++) { g.globalAlpha = 0.07 + r() * 0.12; g.fillStyle = r() < 0.5 ? '#FFFFFF' : '#8E8799'; g.fillRect(T.x + r() * W, T.y + r() * H, 1 + r() * 1.4, 1 + r()); }
    g.globalAlpha = 1;
    // decorations first (so craters / pebbles keep clear of them)
    const dec = placeDecor(L, si, seed, keep, roads, T);
    const avoid = keep.concat(dec.map(d => d.bx));
    const clear = (x, y, m) => { for (const k of avoid) if (x > k.x0 - m && x < k.x1 + m && y > k.y0 - m && y < k.y1 + m) return false; return true; };
    const rw2 = (L.roadW || 72) / 2;
    const offRoad = (x, y, m) => !roads || roadD2(roads, x, y) > (rw2 + m) * (rw2 + m);
    // soft craters
    const nC = Math.round(clamp(W * H / 52000, 6, 24)), crs = [];
    for (let i = 0, tries = 0; i < nC && tries < nC * 12; tries++) {
      const rx = (9 + Math.pow(r(), 2.2) * 36) * clamp(sc, 0.8, 1.4), x = T.x + r() * W, y = T.y + rx + 6 + r() * (H - rx - 6);
      if (!clear(x, y, rx * 1.2) || !offRoad(x, y, rx * 1.3 + 8)) continue;
      if (crs.some(c => Math.hypot(c[0] - x, c[1] - y) < (c[2] + rx) * 1.3)) continue;
      crs.push([x, y, rx]); craterAt(g, x, y, rx, si); i++;
    }
    // moon pebbles
    const nP = Math.round(W * H / 16000);
    for (let i = 0; i < nP; i++) {
      const x = T.x + r() * W, y = T.y + 8 + r() * (H - 8), s = (2 + Math.pow(r(), 2) * 4.5) * clamp(sc, 0.8, 1.3);
      if (!clear(x, y, 4) || !offRoad(x, y, s + 4) || crs.some(c => Math.hypot(c[0] - x, c[1] - y) < c[2] * 1.25)) continue;
      pebbleAt(g, x, y, s, r() * 3);
    }
    // season flecks (tiny; never an answer colour)
    const nF = Math.round(W * H / 9000);
    g.fillStyle = FLECK[si];
    for (let i = 0; i < nF; i++) {
      const x = T.x + r() * W, y = T.y + r() * H;
      if (!clear(x, y, 2)) continue;
      g.globalAlpha = si === 0 ? 0.9 : si === 2 ? 0.45 : 0.75;
      g.beginPath();
      if (si === 0) g.ellipse(x, y, 2.6, 1.5, r() * 3, 0, 6.283);
      else if (si === 2) g.ellipse(x, y, 2.2, 1.2, r() * 3, 0, 6.283);
      else g.arc(x, y, 0.9 + r() * 0.9, 0, 6.283);
      g.fill();
    }
    g.globalAlpha = 1;
    // decorations (sprites; canvas stand-ins until the art is loaded)
    for (const d of dec) {
      const im = img(d.key), s = DEC[d.kind];
      if (im) g.drawImage(im, d.x - s[2] * d.s, d.y - s[3] * d.s, d.w, d.h);
      else fallbackDecor(g, d, si);
    }
    // soft cool vignette (edges only) + a faint horizon haze under the sky band
    const cx = T.x + W / 2, cy = T.y + H / 2, R = Math.hypot(W, H) / 2;
    const vg = g.createRadialGradient(cx, cy, R * 0.55, cx, cy, R * 1.02);
    vg.addColorStop(0, 'rgba(90,84,130,0)'); vg.addColorStop(1, 'rgba(90,84,130,0.15)');
    g.fillStyle = vg; g.fillRect(T.x, T.y, W, H);
    const hz = g.createLinearGradient(0, T.y, 0, T.y + 26);
    hz.addColorStop(0, 'rgba(255,255,255,0.28)'); hz.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = hz; g.fillRect(T.x, T.y, W, 26);
    return dec;
  }
  function drawTable(ctx, L, season, opt) {
    opt = opt || {};
    const si = sIndex(season), seed = opt.seed | 0, keep0 = opt.keep || null, roads = opt.roads || null;
    const T = tableRect(L), dpr = dprOf(ctx, opt);
    let e = lastTable;
    if (!(e && e.W === L.W && e.H === L.H && e.si === si && e.seed === seed && e.keepRef === keep0 && e.roadsRef === roads && e.dpr === dpr && e.T.y === T.y)) {
      const keep = keepRects(L, opt);
      const key = tableKey(L, si, seed, keep, roads) + '|' + dpr;
      e = null;
      for (let i = 0; i < TCACHE.length; i++) if (TCACHE[i].key === key) { e = TCACHE[i]; TCACHE.splice(i, 1); TCACHE.push(e); break; }
      if (!e) {
        const c = canvas(T.w * dpr, T.h * dpr);
        if (!c) { const d = paintTable(ctx, L, si, seed, keep, roads, T); lastDecor = d.map(q => ({ key: q.key, x: q.x - q.w / 2, y: q.y - q.h, w: q.w, h: q.h })); return; }
        const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, -T.x * dpr, -T.y * dpr);
        const d = paintTable(g, L, si, seed, keep, roads, T);
        e = { key, c, decor: d.map(q => ({ key: q.key, x: q.x - q.w / 2, y: q.y - q.h, w: q.w, h: q.h })) };
        TCACHE.push(e); if (TCACHE.length > 4) TCACHE.shift();
      }
      e.W = L.W; e.H = L.H; e.si = si; e.seed = seed; e.keepRef = keep0; e.roadsRef = roads; e.dpr = dpr; e.T = T;
      lastTable = e; lastDecor = e.decor;
    }
    const a = opt.alpha == null ? 1 : opt.alpha;
    if (a < 1) { ctx.save(); ctx.globalAlpha *= a; ctx.drawImage(e.c, T.x, T.y, T.w, T.h); ctx.restore(); }
    else ctx.drawImage(e.c, T.x, T.y, T.w, T.h);
  }

  // =================================================================================================================
  // ROADS
  // =================================================================================================================
  let RC = null;              // road cache: {roads, key, W, H, rw, dpr, bmp, lampBmp, bx, by, bw, bh, snowBmp, edges: Map, …}
  const DASH_GLOW = [0, 1];   // reused dash arrays (values set when used)
  const NO_DASH = [];
  function analyse(roads, rw) {
    const nodes = roads.nodes, edges = roads.edges, n = nodes.length;
    const deg = new Array(n).fill(0), inc = new Array(n).fill(0);
    for (const e of edges) { deg[e.from]++; deg[e.to]++; inc[e.to]++; }
    let root = 0; for (let i = 0; i < n; i++) if (inc[i] === 0 && deg[i] > 0) { root = i; break; }
    // root distance per edge (parents first)
    const D0 = new Map(), byFrom = new Map();
    for (const e of edges) { if (!byFrom.has(e.from)) byFrom.set(e.from, []); byFrom.get(e.from).push(e); }
    let maxD = 0; const stack = [[root, 0]];
    while (stack.length) {
      const [nd, d] = stack.pop();
      for (const e of byFrom.get(nd) || []) { if (D0.has(e.id)) continue; D0.set(e.id, d); maxD = Math.max(maxD, d + e.len); stack.push([e.to, d + e.len]); }
    }
    for (const e of edges) if (!D0.has(e.id)) { D0.set(e.id, 0); maxD = Math.max(maxD, e.len); }
    const forks = []; for (let i = 0; i < n; i++) if (deg[i] >= 3 || (deg[i] >= 2 && i !== root && inc[i] === 1 && deg[i] > 2)) forks.push(i);
    const plazaR = rw * 0.74;
    return { root, D0, maxD, forks, plazaR, deg };
  }
  /** offset polyline (left = +1 / right = −1 normal) */
  function offsetPts(pts, d) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
      out.push([pts[i][0] - ty * d, pts[i][1] + tx * d]);
    }
    return out;
  }
  /** points every `step` px along a polyline (returns [[x,y,s]…]) */
  function resample(pts, step, start) {
    const out = []; let acc = 0, next = start || 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      while (next <= acc + l) { const t = l ? (next - acc) / l : 0; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, next]); next += step; }
      acc += l;
    }
    return out;
  }
  function pointAt(e, s) {
    const c = e.cum, p = e.pts; s = clamp(s, 0, e.len);
    let lo = 0, hi = c.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= s) lo = m; else hi = m; }
    const t = c[hi] > c[lo] ? (s - c[lo]) / (c[hi] - c[lo]) : 0;
    return [p[lo][0] + (p[hi][0] - p[lo][0]) * t, p[lo][1] + (p[hi][1] - p[lo][1]) * t];
  }
  /** crater-bump spots: the world's edge.bumps (s values — where it kicks the rover's bounce) when present; else the
   *  bakery rule: every 140 px from s = 70 on each edge, kept ≥ plaza + 30 from a fork / 90 from the root and ≥ 70 from the end */
  function bumps(roads, L) {
    const rw = (L && L.roadW) || 72, out = [];
    let A = null;
    for (const e of roads.edges) {
      if (Array.isArray(e.bumps)) { for (const s of e.bumps) { const p = pointAt(e, s); out.push({ edge: e.id, s, x: p[0], y: p[1] }); } continue; }
      A = A || analyse(roads, rw);
      const s0 = (A.forks.indexOf(e.from) >= 0 ? A.plazaR + 30 : 90), s1 = e.len - 70;
      for (let s = 70; s <= s1; s += 140) { if (s < s0) continue; const p = pointAt(e, s); out.push({ edge: e.id, s, x: p[0], y: p[1] }); }
    }
    return out;
  }
  function pathOf(pts) {
    if (!hasP2D()) return null;
    const p = new Path2D(); p.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]);
    return p;
  }
  function strokePts(g, pts) { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.stroke(); }
  /** lamp positions along both road edges (+ end caps and plaza rings): [x, y, rootDistance] triples */
  function lampSpots(roads, L, A) {
    const rw = L.roadW || 72, E = roads.edges, N = roads.nodes, fk = A.forks.map(i => N[i]);
    const off = rw / 2 - Math.max(3, rw * 0.06), spacing = 26, out = [];
    const nearFork = (x, y, r) => { for (const p of fk) { const dx = p.x - x, dy = p.y - y; if (dx * dx + dy * dy < r * r) return true; } return false; };
    const otherBody = (x, y, eid, r) => {
      for (const e of E) { if (e.id === eid) continue; const p = e.pts; for (let i = 0; i < p.length; i++) { const dx = p[i][0] - x, dy = p[i][1] - y; if (dx * dx + dy * dy < r * r) return true; } }
      return false;
    };
    for (const e of E) {
      const d0 = A.D0.get(e.id);
      for (const side of [-1, 1]) {
        for (const q of resample(offsetPts(e.pts, side * off), spacing, spacing * 0.5)) {
          if (nearFork(q[0], q[1], A.plazaR + 4) || otherBody(q[0], q[1], e.id, rw / 2 + 2)) continue;
          out.push(q[0], q[1], d0 + q[2]);
        }
        // end caps (root and leaves): a half ring of lamps round the road end
        for (const endA of [0, 1]) {
          const node = endA ? e.to : e.from;
          if (A.deg[node] !== 1 || side !== 1) continue;
          const p = endA ? e.pts[e.pts.length - 1] : e.pts[0], q = endA ? e.pts[e.pts.length - 2] : e.pts[1];
          const ang = Math.atan2(p[1] - q[1], p[0] - q[0]), nb = Math.max(3, Math.round(Math.PI * off / spacing));
          for (let i = 1; i < nb; i++) { const a = ang - Math.PI / 2 + i / nb * Math.PI; out.push(p[0] + Math.cos(a) * off, p[1] + Math.sin(a) * off, d0 + (endA ? e.len : 0)); }
        }
      }
    }
    for (const p of fk) {   // a lamp ring round each fork plaza (lit when the fork is reached)
      const R = A.plazaR - Math.max(3, rw * 0.06), nb = Math.round(6.283 * R / spacing);
      let dF = 1e9; for (const e of E) if (N[e.from] === p) dF = Math.min(dF, A.D0.get(e.id));
      for (let i = 0; i < nb; i++) {
        const a = i / nb * 6.283, x = p.x + Math.cos(a) * R, y = p.y + Math.sin(a) * R;
        let inside = false;
        for (const e of E) { const q = e.pts; for (let j = 0; j < q.length && !inside; j++) { const dx = q[j][0] - x, dy = q[j][1] - y; if (dx * dx + dy * dy < (rw / 2 - 2) * (rw / 2 - 2)) inside = true; } if (inside) break; }
        if (!inside) out.push(x, y, dF < 1e9 ? dF : 0);
      }
    }
    return out;
  }
  /** paint the whole static road tree into g (screen coords) */
  function paintRoads(g, roads, L, A, lamps) {
    const rw = L.roadW || 72, E = roads.edges, N = roads.nodes;
    const fk = A.forks.map(i => N[i]);
    // every layer is ONE path (all edges as sub-paths) so translucent layers never stack where branches overlap
    const allStroke = (w, col, dy, plaza) => {
      g.save(); if (dy) g.translate(0, dy); g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath();
      for (const e of E) { g.moveTo(e.pts[0][0], e.pts[0][1]); for (let i = 1; i < e.pts.length; i++) g.lineTo(e.pts[i][0], e.pts[i][1]); }
      g.stroke();
      if (plaza !== false) { g.fillStyle = col; g.beginPath(); for (const p of fk) { const r = A.plazaR + (w - rw) / 2; g.moveTo(p.x + r, p.y); g.arc(p.x, p.y, r, 0, 6.283); } g.fill(); }
      g.restore();
    };
    // 1 soft shadow (two passes)
    allStroke(rw + 22, 'rgba(56,54,90,0.07)', rw * 0.12, false);
    allStroke(rw + 10, 'rgba(56,54,90,0.15)', rw * 0.09, false);
    // 2 outline, 3 shade (the road's thickness, shows at the bottom), 4 body (lifted)
    allStroke(rw + 6, ROAD.ol, 0);
    allStroke(rw, ROAD.shade, 0);
    allStroke(rw - 9, ROAD.body, -rw * 0.045);
    // a soft sheen down the middle
    g.save(); g.globalAlpha = 0.4; allStroke(rw * 0.46, ROAD.light, -rw * 0.08, false); g.restore();
    // 5 fine regolith specks on the road (seeded)
    const r = rng(hstr(String(roads.key)) ^ 0xD057);
    for (const e of E) for (const q of resample(e.pts, 7, 2)) {
      const a = r() * 6.283, d = Math.sqrt(r()) * rw * 0.36;
      g.globalAlpha = 0.18 + r() * 0.2; g.fillStyle = r() < 0.5 ? '#8A87AE' : '#4A4770';
      g.fillRect(q[0] + Math.cos(a) * d, q[1] + Math.sin(a) * d, 1.4, 1.4);
    }
    g.globalAlpha = 1;
    // 6 fork plazas: a lighter round pad ring
    for (const p of fk) {
      g.strokeStyle = 'rgba(217,214,238,0.35)'; g.lineWidth = Math.max(2, rw * 0.05);
      g.beginPath(); g.arc(p.x, p.y - rw * 0.03, A.plazaR * 0.55, 0, 6.283); g.stroke();
    }
    // 7 dashed light centre line (skips plazas and the last px)
    const lw = Math.max(3.5, rw * 0.065);
    for (const pass of [0, 1]) {
      g.save(); g.lineCap = 'round'; g.lineWidth = lw; g.strokeStyle = pass ? ROAD.line : 'rgba(40,38,70,0.4)';
      g.translate(0, pass ? -rw * 0.045 : -rw * 0.045 + 1.4);
      for (const e of E) {
        const s0 = A.forks.indexOf(e.from) >= 0 ? A.plazaR + 8 : 26, s1 = e.len - (A.forks.indexOf(e.to) >= 0 ? A.plazaR + 8 : 14);
        g.beginPath();
        for (let s = s0; s < s1; s += 32) { const a = pointAt(e, s), b = pointAt(e, Math.min(s1, s + 15)); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); }
        g.stroke();
      }
      g.restore();
    }
    // 8 crater bumps: a shallow crater (darker ring + light rim) and a tiny one beside it
    const bl = bumps(roads, L);
    for (let i = 0; i < bl.length; i++) {
      const b = bl[i], e = E.find(q => q.id === b.edge); if (!e) continue;
      const a = pointAt(e, b.s - 4), c = pointAt(e, b.s + 4);
      let nx = -(c[1] - a[1]), ny = c[0] - a[0]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      const by = b.y - rw * 0.045;
      roadCrater(g, b.x, by, rw * 0.21);
      if (i % 2) roadCrater(g, b.x + nx * rw * 0.24, by + ny * rw * 0.24 + rw * 0.02, rw * 0.07);
    }
    // 9 lamp sockets (unlit look; the lit lamps are the second bitmap)
    const lr = Math.max(2.6, rw * 0.05);
    for (let i = 0; i < lamps.length; i += 3) {
      g.fillStyle = ROAD.ol; g.beginPath(); g.arc(lamps[i], lamps[i + 1] + 0.8, lr + 1.4, 0, 6.283); g.fill();
      g.fillStyle = ROAD.lampOff; g.beginPath(); g.arc(lamps[i], lamps[i + 1], lr, 0, 6.283); g.fill();
    }
  }
  function roadCrater(g, x, y, R) {   // a shallow crater: light rim, darker ring, soft bowl lit on its lower-right wall
    const ry = R * 0.68;
    g.fillStyle = 'rgba(143,140,180,0.55)'; g.beginPath(); g.ellipse(x + R * 0.05, y + ry * 0.1, R * 1.22, ry * 1.26, 0, 0, 6.283); g.fill();
    g.fillStyle = '#56537C'; g.beginPath(); g.ellipse(x, y, R, ry, 0, 0, 6.283); g.fill();
    g.strokeStyle = ROAD.shade; g.lineWidth = Math.max(1.4, R * 0.2); g.lineCap = 'round';
    g.beginPath(); g.ellipse(x, y, R * 0.9, ry * 0.86, 0, 3.4, 6.0); g.stroke();
    g.fillStyle = 'rgba(143,140,180,0.35)'; g.beginPath(); g.ellipse(x + R * 0.22, y + ry * 0.32, R * 0.55, ry * 0.42, 0, 0, 6.283); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = Math.max(1, R * 0.12);
    g.beginPath(); g.ellipse(x, y, R * 1.1, ry * 1.12, 0, 0.35, 2.75); g.stroke();
  }
  function paintLamps(g, lamps, rw) {
    const lr = Math.max(2.6, rw * 0.05), glow = soft('255,236,186', 0.75, 64);
    for (let i = 0; i < lamps.length; i += 3) {
      const x = lamps[i], y = lamps[i + 1];
      if (glow) g.drawImage(glow, x - lr * 4.2, y - lr * 4.2, lr * 8.4, lr * 8.4);
    }
    for (let i = 0; i < lamps.length; i += 3) {
      const x = lamps[i], y = lamps[i + 1];
      g.fillStyle = ROAD.lamp; g.beginPath(); g.arc(x, y, lr, 0, 6.283); g.fill();
      g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(x - lr * 0.3, y - lr * 0.3, lr * 0.45, 0, 6.283); g.fill();
    }
  }
  function paintSnow(g, roads, L) {
    const rw = L.roadW || 72, r = rng(hstr(String(roads.key)) ^ 0x5A0);
    g.fillStyle = '#FFFFFF';
    for (const e of roads.edges) {
      // a light snow dusting: sparse fine specks on the road (calm, the road stays violet)
      for (const q of resample(e.pts, 10, 3)) {
        const ang = r() * 6.283, d = Math.sqrt(r()) * rw * 0.4;
        g.globalAlpha = 0.45 + r() * 0.35; g.beginPath(); g.arc(q[0] + Math.cos(ang) * d, q[1] + Math.sin(ang) * d, 0.8 + r() * 1.3, 0, 6.283); g.fill();
      }
      // a few soft snow tufts along the outer edge (between the lamps' line and the ground)
      g.globalAlpha = 0.6;
      for (const q of resample(offsetPts(e.pts, -(rw / 2 + 5)), 46, 20 + r() * 20)) { g.beginPath(); g.ellipse(q[0], q[1] - 1, 6 + r() * 4, 3 + r() * 1.5, r() * 0.6, 0, 6.283); g.fill(); }
    }
    g.globalAlpha = 1;
  }
  function roadCache(ctx, roads, L, dpr) {
    const rw = L.roadW || 72;
    if (RC && RC.roads === roads && RC.W === L.W && RC.H === L.H && RC.rw === rw && RC.dpr === dpr) return RC;
    if (RC && RC.key === roads.key && roads.key != null && RC.W === L.W && RC.H === L.H && RC.rw === rw && RC.dpr === dpr) { RC.roads = roads; return RC; }
    const A = analyse(roads, rw), lamps = lampSpots(roads, L, A);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const e of roads.edges) for (const p of e.pts) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
    const m = rw / 2 + 24;
    x0 = Math.floor(Math.max(0, x0 - m)); y0 = Math.floor(Math.max(0, y0 - m)); x1 = Math.ceil(Math.min(L.W, x1 + m)); y1 = Math.ceil(Math.min(L.H, y1 + m));
    const c = canvas((x1 - x0) * dpr, (y1 - y0) * dpr), lc = canvas((x1 - x0) * dpr, (y1 - y0) * dpr);
    const edges = new Map(); for (const e of roads.edges) edges.set(e.id, { e, p: pathOf(e.pts) });
    RC = { roads, key: roads.key, W: L.W, H: L.H, rw, dpr, A, lamps, bmp: c, lampBmp: lc, bx: x0, by: y0, bw: x1 - x0, bh: y1 - y0, snowBmp: null, edges, clip: [] };
    if (c) { const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, -x0 * dpr, -y0 * dpr); paintRoads(g, roads, L, A, lamps); }
    if (lc) { const g = lc.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, -x0 * dpr, -y0 * dpr); paintLamps(g, lamps, rw); }
    // the reveal clip: circles every 8 px along each edge with their root distance
    for (const e of roads.edges) { const d0 = A.D0.get(e.id); for (const q of resample(e.pts, 8, 0)) RC.clip.push(q[0], q[1], d0 + q[2]); const lp = e.pts[e.pts.length - 1]; RC.clip.push(lp[0], lp[1], d0 + e.len); }
    RC.front = soft('255,244,214', 0.95, 64);
    return RC;
  }
  function clipTo(ctx, cl, d, R) {
    ctx.beginPath();
    for (let i = 0; i < cl.length; i += 3) if (cl[i + 2] <= d) { ctx.moveTo(cl[i] + R, cl[i + 1]); ctx.arc(cl[i], cl[i + 1], R, 0, 6.283); }
    ctx.clip();
  }
  const LAMP_LAG = 110;       // px: the lamps light up this far behind the laying front
  function drawRoads(ctx, roads, L, opt) {
    if (!roads || !roads.edges || !roads.edges.length) return;
    opt = opt || {};
    const dpr = dprOf(ctx, opt), C = roadCache(ctx, roads, L, dpr), rw = C.rw;
    const reveal = opt.reveal == null ? 1 : clamp(opt.reveal, 0, 1);
    if (reveal <= 0) return;
    ctx.save();
    if (opt.alpha != null) ctx.globalAlpha *= opt.alpha;
    if (!C.bmp) { if (reveal >= 1) { paintRoads(ctx, roads, L, C.A, C.lamps); paintLamps(ctx, C.lamps, rw); } ctx.restore(); return; }   // node / no DOM
    if (reveal < 1) {
      const span = C.A.maxD + LAMP_LAG, d = reveal * span, dl = d - LAMP_LAG, R = rw / 2 + 16;
      ctx.save(); clipTo(ctx, C.clip, d, R); ctx.drawImage(C.bmp, C.bx, C.by, C.bw, C.bh); ctx.restore();
      if (dl > 0) { ctx.save(); clipTo(ctx, C.clip, dl, R); ctx.drawImage(C.lampBmp, C.bx, C.by, C.bw, C.bh); ctx.restore(); }
      // soft glowing laying fronts (one per edge being laid)
      if (C.front) for (const e of roads.edges) {
        const d0 = C.A.D0.get(e.id); if (d < d0 || d > d0 + e.len) continue;
        const p = pointAt(e, d - d0), s = rw * 1.1;
        ctx.drawImage(C.front, p[0] - s / 2, p[1] - s / 2, s, s);
      }
    } else { ctx.drawImage(C.bmp, C.bx, C.by, C.bw, C.bh); ctx.drawImage(C.lampBmp, C.bx, C.by, C.bw, C.bh); }
    // snow dusting overlay
    if (opt.snow > 0) {
      if (!C.snowBmp) { C.snowBmp = canvas(C.bw * dpr, C.bh * dpr); if (C.snowBmp) { const g = C.snowBmp.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, -C.bx * dpr, -C.by * dpr); paintSnow(g, roads, L); } }
      if (C.snowBmp && reveal >= 1) { ctx.save(); ctx.globalAlpha *= clamp(opt.snow, 0, 1); ctx.drawImage(C.snowBmp, C.bx, C.by, C.bw, C.bh); ctx.restore(); }
    }
    const q = opt.quality == null ? 1 : opt.quality;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // trail: soft cream sheen on driven edges
    if (opt.trail && opt.trail.length && opt.trailT > 0) {
      ctx.globalAlpha = (opt.alpha == null ? 1 : opt.alpha) * clamp(opt.trailT, 0, 1) * 0.26;
      ctx.strokeStyle = '#FFF4D6'; ctx.lineWidth = rw * 0.5;
      for (let i = 0; i < opt.trail.length; i++) { const r = C.edges.get(opt.trail[i]); if (r) { if (r.p) ctx.stroke(r.p); else strokePts(ctx, r.e.pts); } }
    }
    // hint glow: a warm halo + marching light dots on the route
    if (opt.glowEdges && opt.glowEdges.length && opt.glow > 0) {
      const a0 = (opt.alpha == null ? 1 : opt.alpha) * clamp(opt.glow, 0, 1), t = opt.t || 0;
      ctx.globalAlpha = a0 * 0.3; ctx.strokeStyle = '#FFE3A6'; ctx.lineWidth = rw * 0.9;
      for (let i = 0; i < opt.glowEdges.length; i++) { const r = C.edges.get(opt.glowEdges[i]); if (r) { if (r.p) ctx.stroke(r.p); else strokePts(ctx, r.e.pts); } }
      if (q >= 0.6) {
        ctx.globalAlpha = a0 * 0.95; ctx.strokeStyle = '#FFF8E0'; ctx.lineWidth = rw * 0.2;
        DASH_GLOW[0] = 0.01; DASH_GLOW[1] = rw * 0.5; ctx.setLineDash(DASH_GLOW); ctx.lineDashOffset = -t * 70;
        for (let i = 0; i < opt.glowEdges.length; i++) { const r = C.edges.get(opt.glowEdges[i]); if (r) { if (r.p) ctx.stroke(r.p); else strokePts(ctx, r.e.pts); } }
        ctx.setLineDash(NO_DASH); ctx.lineDashOffset = 0;
      }
    }
    ctx.restore();
  }

  // =================================================================================================================
  // SKY BAND (wall)
  // =================================================================================================================
  let WC = [];                // [{key fields…, base, planet, moon, sun, tw}] (≤ 2: crossfade)
  const SNOW = (() => { const r = rng(0x5110), a = new Float32Array(40 * 4); for (let i = 0; i < 40; i++) { a[i * 4] = r(); a[i * 4 + 1] = r(); a[i * 4 + 2] = 0.6 + r() * 0.8; a[i * 4 + 3] = r() * 6.283; } return a; })();
  const TWK = (() => { const r = rng(0x7311), a = new Float32Array(24 * 4); for (let i = 0; i < 24; i++) { a[i * 4] = r(); a[i * 4 + 1] = 0.04 + r() * 0.62; a[i * 4 + 2] = 0.7 + r() * 1.6; a[i * 4 + 3] = r() * 6.283; } return a; })();
  // the ringed planet per planet-chapter: body light / body shade / band / ring
  const PLANET_COL = [['#E3D3EE', '#B7A3D6', '#CDB8E4', '#F1E6D2'], ['#F1DCC2', '#CFB096', '#E4C6A6', '#F4EBD6'], ['#EBCFC4', '#C49A98', '#DDB2A6', '#F1E3CF'], ['#D8E2F2', '#A7B6D4', '#C2D0E8', '#F3F1EA']];
  function planetSprite(R, si) {   // canvas 3.4R × 2.4R, centre (1.7R, 1.2R)
    const w = R * 3.4, h = R * 2.4, c = canvas(w, h); if (!c) return null;
    const g = c.getContext('2d'), cx = w / 2, cy = h / 2, [lt, sh, band, ring] = PLANET_COL[si];
    const halo = soft('230,220,255', 0.28, 128); if (halo) g.drawImage(halo, cx - R * 1.7, cy - R * 1.2, R * 3.4, R * 2.4);
    const ringPath = (front) => { g.beginPath(); g.ellipse(cx, cy, R * 1.55, R * 0.36, -0.32, front ? 0 : Math.PI, front ? Math.PI : 2 * Math.PI); };
    g.lineCap = 'round';
    ringPath(false); g.strokeStyle = 'rgba(80,72,120,0.6)'; g.lineWidth = R * 0.2; g.stroke(); g.strokeStyle = ring; g.globalAlpha = 0.75; g.lineWidth = R * 0.14; g.stroke(); g.globalAlpha = 1;
    // body
    const gr = g.createRadialGradient(cx - R * 0.35, cy - R * 0.35, R * 0.1, cx, cy, R);
    gr.addColorStop(0, lt); gr.addColorStop(1, sh);
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, R, 0, 6.283); g.fill();
    g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 6.283); g.clip();
    g.fillStyle = band; g.globalAlpha = 0.8;
    for (const [dy, hh] of [[-0.45, 0.14], [0.05, 0.2], [0.5, 0.12]]) { g.beginPath(); g.ellipse(cx, cy + dy * R, R * 1.1, hh * R, -0.32, 0, 6.283); g.fill(); }
    g.globalAlpha = 0.5; g.fillStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.ellipse(cx - R * 0.4, cy - R * 0.45, R * 0.28, R * 0.14, -0.6, 0, 6.283); g.fill();
    g.globalAlpha = 1; g.restore();
    g.strokeStyle = 'rgba(80,72,120,0.55)'; g.lineWidth = Math.max(1.2, R * 0.05); g.beginPath(); g.arc(cx, cy, R, 0, 6.283); g.stroke();
    ringPath(true); g.strokeStyle = 'rgba(80,72,120,0.6)'; g.lineWidth = R * 0.2; g.stroke(); g.strokeStyle = ring; g.lineWidth = R * 0.14; g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = R * 0.04; g.beginPath(); g.ellipse(cx, cy, R * 1.55, R * 0.36, -0.32, 0.4, 1.6); g.stroke();
    return c;
  }
  function moonSprite(R) {
    const s = R * 3, c = canvas(s, s); if (!c) return null;
    const g = c.getContext('2d'), cx = s / 2;
    const halo = soft('235,230,255', 0.35, 64); if (halo) g.drawImage(halo, 0, 0, s, s);
    g.fillStyle = '#E6E1EF'; g.beginPath(); g.arc(cx, cx, R, 0, 6.283); g.fill();
    g.fillStyle = '#CFC8DE'; g.beginPath(); g.arc(cx + R * 0.25, cx + R * 0.2, R * 0.85, 0, 6.283); g.fill();
    g.fillStyle = '#E6E1EF'; g.beginPath(); g.arc(cx - R * 0.08, cx - R * 0.06, R * 0.86, 0, 6.283); g.fill();
    g.fillStyle = '#C9C2DA'; for (const [x, y, r] of [[-0.3, -0.2, 0.22], [0.3, 0.25, 0.16], [0.1, -0.45, 0.1]]) { g.beginPath(); g.arc(cx + x * R, cx + y * R, r * R, 0, 6.283); g.fill(); }
    return c;
  }
  function sunSprite(R) {
    const s = R * 4, c = canvas(s, s); if (!c) return null;
    const g = c.getContext('2d'), cx = s / 2;
    const halo = soft('255,214,150', 0.5, 128); if (halo) g.drawImage(halo, 0, 0, s, s);
    const gr = g.createRadialGradient(cx - R * 0.3, cx - R * 0.3, R * 0.1, cx, cx, R);
    gr.addColorStop(0, '#FFF6DE'); gr.addColorStop(1, '#FFD99A');
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cx, R, 0, 6.283); g.fill();
    g.strokeStyle = 'rgba(255,240,205,0.9)'; g.lineWidth = Math.max(1, R * 0.06); g.beginPath(); g.arc(cx, cx, R * 1.25, 0, 6.283); g.stroke();
    return c;
  }
  function twinkleSprite(s) {
    const c = canvas(s, s); if (!c) return null;
    const g = c.getContext('2d'), h = s / 2;
    const halo = soft('255,244,214', 0.55, 32); if (halo) g.drawImage(halo, 0, 0, s, s);
    g.fillStyle = '#FFF8E6'; g.beginPath();
    g.moveTo(h, 0); g.quadraticCurveTo(h + s * 0.06, h - s * 0.06, s, h); g.quadraticCurveTo(h + s * 0.06, h + s * 0.06, h, s);
    g.quadraticCurveTo(h - s * 0.06, h + s * 0.06, 0, h); g.quadraticCurveTo(h - s * 0.06, h - s * 0.06, h, 0); g.fill();
    return c;
  }
  const WSIG = (L) => (L.W + 'x' + L.H + '|' + (L.wall ? L.wall.y + ',' + L.wall.h : '') + '|' + (L.bubble ? L.bubble.x + ',' + L.bubble.y + ',' + L.bubble.w + ',' + L.bubble.h : '') + '|' + (L.hud ? L.hud.x + ',' + L.hud.y + ',' + L.hud.w + ',' + L.hud.h : '') + (L.portrait ? 'p' : ''));
  function wallCache(L, si, dpr) {
    // fast path (no allocation): same layout object + same season / dpr as an entry built for it
    for (const w of WC) if (w.Lref === L && w.si === si && w.dpr === dpr && w.LW === L.W && w.LH === L.H) return w;
    const G = RECIPE.wallLayout(L), m = SEASONS[si];
    const sig = WSIG(L);
    for (const w of WC) if (w.sig === sig && w.si === si && w.dpr === dpr) { w.Lref = L; w.LW = L.W; w.LH = L.H; return w; }
    const im = img('env/wall_' + m);
    const ent = { W: L.W, h: G.h, si, cx: G.cx, y0: G.y0, dpr, G, sig, Lref: L, LW: L.W, LH: L.H, base: null, planet: null, moon: null, sun: null, tw: null, ready: !!im };
    const base = canvas(L.W * dpr, G.h * dpr);
    if (base && im) {
      // one tile rasterized at an integer device width, then repeated (the SVG is periodic → seamless)
      const tw = Math.max(1, Math.round(RECIPE.TILE * G.k * dpr)), th = base.height;
      const raster = canvas(tw, th); raster.getContext('2d').drawImage(im, 0, 0, tw, th);
      const g = base.getContext('2d');
      let x = Math.round(G.x0 * dpr); x -= Math.ceil(x / tw) * tw;   // first tile start ≤ 0
      for (; x < base.width; x += tw) g.drawImage(raster, x, 0);
      ent.base = base;
      ent.planet = planetSprite(G.planet.r * dpr, si);
      if (RECIPE.ANIM[m].moon) ent.moon = moonSprite(G.moon.r * dpr);
      if (RECIPE.ANIM[m].sun) ent.sun = sunSprite(G.sun.summer.r * dpr);
      ent.tw = twinkleSprite(Math.max(8, Math.round(14 * Math.max(G.k, 0.6) * dpr)));
    }
    WC.push(ent); if (WC.length > 2) WC.shift();
    return ent;
  }
  function drawWall(ctx, L, season, t, opt) {
    opt = opt || {};
    const si = sIndex(season), dpr = dprOf(ctx, opt), e = wallCache(L, si, dpr), G = e.G, m = SEASONS[si];
    if (!e.ready) {   // art not loaded yet: a plain night gradient + the ground strip (also the node path)
      if (!img('env/wall_' + m)) { WC = WC.filter(w => w !== e); }
      ctx.save(); if (opt.alpha != null) ctx.globalAlpha *= opt.alpha;
      ctx.fillStyle = RECIPE.SKY[m][0]; ctx.fillRect(0, G.y0, L.W, G.h * 0.6);
      ctx.fillStyle = RECIPE.SKY[m][1]; ctx.fillRect(0, G.y0 + G.h * 0.6, L.W, G.h * 0.4);
      ctx.fillStyle = GROUND[si]; ctx.fillRect(0, G.rimY, L.W, G.y0 + G.h - G.rimY);
      ctx.restore(); return;
    }
    if (!e.base) return;
    ctx.save(); if (opt.alpha != null) ctx.globalAlpha *= opt.alpha;
    const a0 = ctx.globalAlpha, k = G.k, q = opt.quality == null ? 1 : opt.quality, an = RECIPE.ANIM[m];
    t = t || 0;
    ctx.drawImage(e.base, 0, G.y0, L.W, G.h);
    // star twinkles (cheap: one sprite, alpha only)
    if (e.tw && q >= 0.5) {
      const n = Math.min(an.twinkle, 24), s = e.tw.width / dpr;
      for (let i = 0; i < n; i++) {
        const ph = Math.sin(t * TWK[i * 4 + 2] + TWK[i * 4 + 3]), a = ph * ph * ph;
        if (a <= 0.05) continue;
        const x = (TWK[i * 4] * L.W), y = G.y0 + TWK[i * 4 + 1] * G.h, ss = s * (0.6 + 0.4 * a);
        ctx.globalAlpha = a0 * a; ctx.drawImage(e.tw, x - ss / 2, y - ss / 2, ss, ss);
      }
      ctx.globalAlpha = a0;
    }
    // the far moon and the ringed planet, drifting slowly (one blit each)
    const P = RECIPE.PLANET, M = RECIPE.MOON;
    if (e.moon) {
      const s = e.moon.width / dpr, x = G.moon.x + Math.sin(t * 6.283 / M.period + 2.1) * M.drift * k, y = G.moon.y + Math.cos(t * 6.283 / M.period) * 3 * k;
      ctx.drawImage(e.moon, x - s / 2, y - s / 2, s, s);
    }
    if (e.sun) {
      const s = e.sun.width / dpr, p = 1 + 0.03 * Math.sin(t * 1.2);
      ctx.drawImage(e.sun, G.sun.summer.x - s * p / 2, G.sun.summer.y - s * p / 2, s * p, s * p);
    }
    if (e.planet) {
      const w = e.planet.width / dpr, h = e.planet.height / dpr;
      const x = G.planet.x + Math.sin(t * 6.283 / P.period) * P.drift * k, y = G.planet.y + Math.sin(t * 6.283 / P.period * 0.7) * 4 * k;
      ctx.drawImage(e.planet, x - w / 2, y - h / 2, w, h);
    }
    // falling snow (winter)
    if (an.snow && q >= 0.5) {
      ctx.globalAlpha = a0 * 0.9; ctx.fillStyle = '#FFFFFF'; ctx.beginPath();
      const n = Math.min(an.snow, 40), hh = G.h;
      for (let i = 0; i < n; i++) {
        const sp = SNOW[i * 4 + 2], y = G.y0 + ((SNOW[i * 4 + 1] * hh + t * 16 * sp * Math.max(k, 0.5)) % hh);
        const x = ((SNOW[i * 4] * L.W + Math.sin(t * 0.8 + SNOW[i * 4 + 3]) * 8) + L.W) % L.W, r = (1.4 + sp * 1.4) * Math.max(k, 0.5) * 1.4;
        ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.283);
      }
      ctx.fill();
    }
    ctx.restore();
  }

  // =================================================================================================================
  // ROCKET BASE (bakery) + SKID
  // =================================================================================================================
  function bakeryGeom(L) {
    const b = L.bakery || { x: 20, y: L.H / 2 - 100, w: 200, h: 185 };
    const k = Math.min(b.w / BAKERY.w, b.h / BAKERY.h), dx = b.x + b.w / 2 - BAKERY.door[0] * k, dy = b.y + b.h - BAKERY.door[1] * k;
    return { k, dx, dy, b };
  }
  function bakeryPoints(L) {
    const g = bakeryGeom(L), P = (q) => ({ x: g.dx + q[0] * g.k, y: g.dy + q[1] * g.k });
    return { door: P(BAKERY.door), oven: P(BAKERY.oven), chimney: P(BAKERY.chimney), box: { x: g.dx, y: g.dy, w: BAKERY.w * g.k, h: BAKERY.h * g.k }, k: g.k };
  }
  function drawBakery(ctx, L, t, opt) {
    opt = opt || {}; t = t || 0;
    const g = bakeryGeom(L), k = g.k, im = img('env/bakery');
    ctx.save(); if (opt.alpha != null) ctx.globalAlpha *= opt.alpha;
    const a0 = ctx.globalAlpha;
    const sh = soft('56,54,90', 0.4, 64);
    if (sh) ctx.drawImage(sh, g.dx - 4 * k, g.dy + 206 * k, 272 * k, 50 * k);
    if (im) ctx.drawImage(im, g.dx, g.dy, BAKERY.w * k, BAKERY.h * k);
    else {
      ctx.fillStyle = '#D4D2E0'; ctx.beginPath(); ctx.ellipse(g.dx + 126 * k, g.dy + 232 * k, 104 * k, 140 * k, 0, Math.PI, 2 * Math.PI); ctx.fill();
      ctx.fillStyle = '#F6F4EE'; ctx.fillRect(g.dx + 192 * k, g.dy + 40 * k, 44 * k, 176 * k);
    }
    // the rocket porthole's warm glow pulse (+ a flash on "ding" when a parcel is loaded)
    const glow = soft('255,201,119', 0.9, 96);
    if (glow) {
      const ox = g.dx + BAKERY.oven[0] * k, oy = g.dy + BAKERY.oven[1] * k, r = BAKERY.oven[2] * k * (2.4 + 0.25 * Math.sin(t * 2.4));
      ctx.globalAlpha = a0 * (0.4 + 0.18 * Math.sin(t * 2.4) + (opt.ding || 0) * 0.45);
      ctx.drawImage(glow, ox - r, oy - r, r * 2, r * 2);
    }
    // the radar dish's beacon: a soft cream blink
    const bc = soft('255,244,214', 1, 48);
    if (bc) {
      const bl = Math.max(0, Math.sin(t * 3.1)), r = 9 * k * (0.6 + bl);
      ctx.globalAlpha = a0 * bl * 0.9; ctx.drawImage(bc, g.dx + BAKERY.dish[0] * k - r, g.dy + BAKERY.dish[1] * k - r, r * 2, r * 2);
    }
    // soft moon-dust puffs from the hatch (rise slowly, drift sideways, grow and fade)
    const puff = opt.puff == null ? 0.35 : opt.puff, st = soft('246,243,250', 0.95, 64);
    if (puff > 0 && st) {
      const cx = g.dx + BAKERY.door[0] * k, cy = g.dy + (BAKERY.door[1] - 12) * k;
      for (let i = 0; i < 4; i++) {
        const ph = ((t * 0.42 + i / 4) % 1), side = i % 2 ? 1 : -1, r = (9 + ph * 20) * k;
        ctx.globalAlpha = a0 * puff * Math.sin(ph * Math.PI) * 0.8;
        ctx.drawImage(st, cx + side * (22 + ph * 44) * k - r, cy - ph * 34 * k - r, r * 2, r * 2);
      }
    }
    ctx.restore();
  }
  function drawSkid(ctx, x, y, r, a) {
    if (!(a > 0) || !(r > 0)) return;
    const s = soft('206,200,216', 0.85, 48), w = soft('255,255,255', 0.8, 48);
    ctx.save(); ctx.globalAlpha *= clamp(a, 0, 1);
    if (s && w) { ctx.drawImage(s, x - r, y - r * 0.8, r * 2, r * 1.6); ctx.drawImage(w, x - r * 1.2, y - r * 0.85, r * 1.3, r * 1.1); ctx.drawImage(s, x - r * 1.4, y - r * 0.4, r * 1.2, r * 0.9); }
    else { ctx.fillStyle = 'rgba(206,200,216,0.6)'; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill(); }
    ctx.restore();
  }

  function _reset() { TCACHE.length = 0; lastTable = null; lastDecor = []; RC = null; WC = []; for (const k in SOFT) delete SOFT[k]; }
  MR.TableArt = { drawTable, drawRoads, drawWall, drawBakery, drawSkid, wallLayout: L => RECIPE.wallLayout(L), bumps, bakeryPoints,
    decorRects: () => lastDecor.slice(), RECIPE, SPRITES, BAKERY, _reset };
})(typeof window !== 'undefined' ? (window.MR = window.MR || {}) : (globalThis.MR = globalThis.MR || {}));
