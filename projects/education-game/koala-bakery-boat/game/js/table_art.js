/* KB.TableArt (Bubu's Teacup Boat) — the honey butcher-block bakery counter (play map), the milk canal carved into it, the
 * bakery back wall with its big weather window, the milk-jug dock and the boat's milk splashes. Pure canvas code over
 * KB.Assets images (DESIGN §0.2, §0.5, §4.4, §8). Code names stay from the bakery game: table = the counter, roads = the milk
 * canal, wall = the back wall + window, bakery = the milk-jug dock (start), skid = a milk splash ripple.
 *
 *   KB.TableArt.drawTable(ctx, layout, mood, opt)     the counter in layout.table: honey planks along the flow axis (seams
 *       every ≈ 90 px, staggered end joints, grain, a few knots), flour dust, crumbs, a soft warm vignette, the back ledge's
 *       shadow, seeded decorations (env/crater = flour + sieve, env/rock = sugar cubes, env/flag = saucers, env/plant_<m>)
 *       kept away from opt.keep rects, layout.bakery / bubble / hud / start and (if given) the canal polylines; a faint mood
 *       light overlay (rain cool, rainbow pink, ≤ 0.06). opt = { keep: [{x0,y0,x1,y1}], seed, roads, alpha, dpr }.
 *       Cached bitmap per (W, H, mood, seed, keep rects, roads.key, dpr) — a small LRU of 4 (two moods crossfading).
 *   KB.TableArt.drawRoads(ctx, roads, layout, opt)    the milk canal: lit lower lip → carved rim bevel → inner wall shade →
 *       creamy milk (sits a little low so the upper inner wall shows) → cream-blue sheen + highlight → static ripple flecks →
 *       wave bumps (double crest + white highlight) at the world's edge.bumps. Fork basins are round.
 *       roads = { key, nodes:[{id?,x,y}], edges:[{id, from, to, pts:[[x,y]…], len, cum:[…], bumps?:[s…], d0?}] },
 *       layout.roadW = width. opt = { reveal 0..1 (milk fills from the jug along the tree, children after their parent, a foam
 *       front; default 1), glowEdges: [ids], glow 0..1 (hint: warm golden shimmer + marching glints), trail: [ids], trailT 0..1
 *       (soft sparkle sheen), snow 0..1 (rainbow chapter: little milk bubbles on the canal), t (s), quality 0.5..1, alpha, dpr }.
 *       Static canal = ONE cached bitmap per (roads.key, W, H, roadW, dpr); reveal < 1 draws it through clips of circles
 *       along the filled path. Live: at quality ≥ 1 with t given, two dashed ripple layers slide downstream (2 strokes).
 *   KB.TableArt.drawWall(ctx, layout, mood, t, opt)   the back wall (env/wall_<m>: 1600×400 scaled to layout.wall.h, the
 *       window centred, the periodic side strips repeated) + the live window: sunny drifting clouds, breezy racing clouds +
 *       blowing curtain flaps, rain streaks + drops running down the glass + the lamp's warm flicker, rainbow sparkles.
 *       opt = { alpha, quality, dpr }. Cached per (layout, mood, dpr); a frame = 1 band blit + ≤ 4 clouds + 1–2 paths + 1 blit.
 *   KB.TableArt.drawBakery(ctx, layout, t, opt)       env/bakery (the milk-jug dock) at layout.bakery (bottom-centre of the
 *       box, fit inside), a soft contact shadow, the stream's sliding shimmer, a gentle ripple where it lands, opt.puff 0..1
 *       milk splash (droplets + rings), opt.ding 0..1 a soft glow at the jug's mouth. opt = { alpha, puff, ding }.
 *   KB.TableArt.drawSkid(ctx, x, y, r, a)             a milk splash ripple (radius r, alpha a).
 *   KB.TableArt.wallLayout(layout)  → RECIPE.wallLayout (screen geometry: k, x0, glass = the window opening, frame, sill …)
 *   KB.TableArt.bumps(roads, layout) → [{edge, s, x, y}] the wave-bump spots (edge.bumps when the world gives them).
 *   KB.TableArt.bakeryPoints(layout) → {door, oven (= jug mouth), chimney (= stream landing), box} in screen px.
 *   KB.TableArt.decorRects() → last placed counter decorations [{key, x, y, w, h}] (tests / debug).
 *   KB.TableArt.RECIPE — the wall RECIPE (same literal as tools/env_scenes.js), KB.TableArt.SPRITES — asset keys used,
 *   KB.TableArt.MOODS — ['sunny','breezy','rain','rainbow'], KB.TableArt.moodIndex(m).
 *   KB.TableArt._reset() — drop every cache (tests; also call on memory pressure / dpr change).
 *
 * mood: 'sunny'|'breezy'|'rain'|'rainbow' or 0..3 (the old 'spring'|'summer'|'autumn'|'winter' map to 0..3 too). Rects:
 * layout.wall/table/bakery/bubble/hud are {x, y, w, h} (top-left); keep rects are {x0, y0, x1, y1}. Node-safe at load (no DOM
 * until the first draw); without a DOM (node tests) every draw falls back to drawing straight into ctx without caches.
 * Nothing is allocated per frame on the cached paths.
 */
(function (KB) {
  'use strict';
  const MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
  const OLD = ['spring', 'summer', 'autumn', 'winter'];
  function sIndex(s) {
    if (typeof s === 'number' && isFinite(s)) return ((Math.round(s) % 4) + 4) % 4;
    let i = MOODS.indexOf(s); if (i >= 0) return i;
    i = OLD.indexOf(s); return i >= 0 ? i : 0;
  }
  // ---- palette (DESIGN §0.2) ----
  const WOOD = { base: '#E9C99A', seam: '#DDB886', grain: '#E2BE8D', dark: '#D4AC78', lite: '#F2D8AE', flour: '#FBF4E6', crumb: '#D4A66A', crumbDk: '#B98A50' };
  const OVERLAY = [null, null, 'rgba(150,170,200,0.06)', 'rgba(255,220,240,0.04)'];
  const MILK = { rim: '#C79E6B', wall: '#B48A5A', milk: '#FFF8EC', edge: '#F5E9D5', sheen: '#EEF1F2', ripple: '#F1E6D3', crest: '#EADCC4', lip: 'rgba(255,240,212,0.6)' };
  const SPRITES = ['env/wall_sunny', 'env/wall_breezy', 'env/wall_rain', 'env/wall_rainbow', 'env/bakery', 'env/crater', 'env/rock', 'env/flag',
    'env/plant_sunny', 'env/plant_breezy', 'env/plant_rain', 'env/plant_rainbow'];
  // decoration sprites: [w, h, anchorX, anchorY] (viewBox, bottom anchors; tools/art_env.js)
  const DEC = { crater: [140, 70, 70, 64], rock: [90, 60, 45, 56], flag: [70, 110, 35, 104], plant: [120, 140, 60, 136] };
  // milk-jug dock: door = canal root (anchor), oven = jug mouth [x, y, r], chimney = stream landing, stream = its curve
  const BAKERY = { w: 260, h: 240, door: [130, 236], oven: [186, 170, 14], chimney: [158, 228], stream: [[176, 164], [196, 184], [160, 230]] };

  // =================================================================================================================
  // RECIPE — copied verbatim from tools/env_scenes.js (env_scenes checks they are identical)
  // =================================================================================================================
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
        else cx = (g0 + W) / 2;   // QA-V P1-1: a narrow gap (iPad) — slide the window right of the bubble so the weather shows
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

  // ---- small helpers ----
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const hasDOM = () => typeof document !== 'undefined' && !!document.createElement;
  const hasP2D = () => typeof Path2D !== 'undefined';
  function canvas(w, h) {
    if (!hasDOM()) return null;
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c;
  }
  const img = k => (KB.Assets && KB.Assets.img ? KB.Assets.img(k) : null);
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
  // COUNTER (table)
  // =================================================================================================================
  const TCACHE = [];          // [{key, c, decor, …}] LRU (≤ 4)
  let lastTable = null;       // fast path: same args as the last call → that entry, no string building
  let lastDecor = [];
  function tableKey(L, si, seed, keep, roads) {
    let s = L.W + 'x' + L.H + '|' + si + '|' + seed + '|' + (roads ? roads.key : '') + '|' + (L.roadW || 0) + (L.portrait ? 'p' : 'l');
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
  /** min distance² from (x,y) to any canal point (coarse: every 2nd point) */
  function roadD2(roads, x, y) {
    let best = 1e12;
    for (const e of roads.edges) { const p = e.pts; for (let i = 0; i < p.length; i += 2) { const dx = p[i][0] - x, dy = p[i][1] - y, d = dx * dx + dy * dy; if (d < best) best = d; } }
    return best;
  }
  function placeDecor(L, si, seed, keep, roads, T) {
    const r = rng(0xBA4E + seed * 977 + si * 31 + Math.round(L.W) * 7 + Math.round(L.H) * 3);
    const m = MOODS[si], sc = Math.min(L.W, L.H) / 720;
    const list = [['env/crater', 'crater', 1.15], ['env/plant_' + m, 'plant', 0.82], ['env/flag', 'flag', 0.8], ['env/rock', 'rock', 0.95], ['env/crater', 'crater', 0.85], ['env/rock', 'rock', 0.75]];
    const placed = [], roadClear = (L.roadW || 72) / 2 + 22;
    for (const [key, kind, s0] of list) {
      const d = DEC[kind], s = s0 * sc * (0.92 + r() * 0.16), w = d[0] * s, h = d[1] * s;
      for (let tries = 0; tries < 90; tries++) {
        // prefer the counter's edges (decor sits at the sides, the middle stays for the map)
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
        placed.push({ key, kind, x, y, w, h, s, bx });
        break;
      }
    }
    return placed;
  }
  function fallbackDecor(g, d) {   // when a decoration sprite is not loaded: soft canvas stand-ins
    g.fillStyle = d.kind === 'plant' ? '#F3ECDD' : d.kind === 'crater' ? 'rgba(251,244,230,0.9)' : '#FBF8F2';
    g.beginPath(); g.ellipse(d.x, d.y - d.h * 0.3, d.w * 0.4, d.h * 0.28, 0, 0, 6.283); g.fill();
  }
  function paintTable(g, L, si, seed, keep, roads, T) {
    const W = T.w, H = T.h, r = rng(0x7AB1E + seed * 101), sc = Math.min(L.W, L.H) / 720;
    const horiz = !L.portrait;              // planks run along the flow axis: landscape → horizontal planks
    g.fillStyle = WOOD.base; g.fillRect(T.x, T.y, W, H);
    // planks: width ≈ 90 px, a slight tone per plank, seams with a lit bevel, staggered end joints, grain lines, rare knots
    const across = horiz ? H : W, along = horiz ? W : H, pw = 90 * clamp(sc, 0.85, 1.2), n = Math.max(1, Math.round(across / pw)), w0 = across / n;
    const A0 = horiz ? T.y : T.x, B0 = horiz ? T.x : T.y;
    const rect = (a, b, la, lb) => (horiz ? g.fillRect(b, a, lb, la) : g.fillRect(a, b, la, lb));
    const line = (a0, b0, a1, b1) => { if (horiz) { g.moveTo(b0, a0); g.lineTo(b1, a1); } else { g.moveTo(a0, b0); g.lineTo(a1, b1); } };
    for (let i = 0; i < n; i++) {
      const a = A0 + i * w0, tone = r();
      g.fillStyle = tone < 0.33 ? mixHex(WOOD.base, WOOD.dark, 0.12 + r() * 0.12) : tone < 0.66 ? mixHex(WOOD.base, WOOD.lite, 0.06 + r() * 0.1) : WOOD.base;
      rect(a, B0, w0, along);
      // grain: long gently wavy lines along the plank
      const ng = 4 + Math.floor(r() * 4);
      g.strokeStyle = WOOD.grain; g.lineCap = 'round';
      for (let j = 0; j < ng; j++) {
        const off = a + w0 * (0.1 + r() * 0.8), amp = 1.5 + r() * 3.5, per = 160 + r() * 260, ph = r() * 6.283;
        const s0 = B0 + r() * along * 0.3, s1 = s0 + along * (0.4 + r() * 0.7);
        g.lineWidth = 1 + r() * 0.9; g.globalAlpha = 0.55 + r() * 0.4; g.beginPath();
        for (let s = s0; s <= s1; s += 14) { const o = off + Math.sin((s / per) * 6.283 + ph) * amp; if (s === s0) line(o, s, o, s); else { if (horiz) g.lineTo(s, o); else g.lineTo(o, s); } }
        g.stroke();
      }
      g.globalAlpha = 1;
      // end joints (short cross seams, staggered)
      let s = B0 + r() * 240;
      while (s < B0 + along) {
        g.strokeStyle = WOOD.seam; g.lineWidth = 2; g.beginPath(); line(a + 1, s, a + w0 - 1, s); g.stroke();
        g.strokeStyle = 'rgba(242,216,174,0.7)'; g.lineWidth = 1; g.beginPath(); line(a + 1, s + 2, a + w0 - 1, s + 2); g.stroke();
        s += 260 + r() * 340;
      }
      // the seam to the next plank: darker line + a lit bevel just after it
      if (i > 0) {
        g.strokeStyle = WOOD.seam; g.lineWidth = 2.4; g.beginPath(); line(a, B0, a, B0 + along); g.stroke();
        g.strokeStyle = 'rgba(242,216,174,0.75)'; g.lineWidth = 1.2; g.beginPath(); line(a + 2.2, B0, a + 2.2, B0 + along); g.stroke();
      }
    }
    // rare knots (a few soft rings)
    const nk = Math.round(clamp(W * H / 400000, 1, 3));
    for (let i = 0; i < nk; i++) {
      const x = T.x + r() * W, y = T.y + r() * H, rx = 7 + r() * 6;
      g.strokeStyle = WOOD.seam; g.globalAlpha = 0.4;
      for (let q = 0; q < 2; q++) { g.lineWidth = 1.3; g.beginPath(); g.ellipse(x, y, (horiz ? rx * 1.9 : rx) * (1 + q * 0.55), (horiz ? rx : rx * 1.9) * (1 + q * 0.55), 0, 0, 6.283); g.stroke(); }
      g.fillStyle = WOOD.dark; g.globalAlpha = 0.35; g.beginPath(); g.ellipse(x, y, horiz ? rx : rx * 0.55, horiz ? rx * 0.55 : rx, 0, 0, 6.283); g.fill();
      g.globalAlpha = 1;
    }
    // decorations first (so flour and crumbs keep clear of them)
    const dec = placeDecor(L, si, seed, keep, roads, T);
    const avoid = keep.concat(dec.map(d => d.bx));
    const clear = (x, y, m) => { for (const k of avoid) if (x > k.x0 - m && x < k.x1 + m && y > k.y0 - m && y < k.y1 + m) return false; return true; };
    const rw2 = (L.roadW || 72) / 2;
    const offRoad = (x, y, m) => !roads || roadD2(roads, x, y) > (rw2 + m) * (rw2 + m);
    // flour dust: a few soft patches + fine specks (calm, ≤ 0.5)
    const fl = soft('251,244,230', 0.9, 128);
    if (fl) {
      const nF = Math.round(clamp(W * H / 140000, 3, 9));
      for (let i = 0; i < nF; i++) {
        const w = (70 + r() * 150) * sc, h = w * (0.45 + r() * 0.3), x = T.x + r() * W, y = T.y + r() * H;
        if (!offRoad(x, y, w * 0.3)) continue;
        g.globalAlpha = 0.22 + r() * 0.16; g.drawImage(fl, x - w / 2, y - h / 2, w, h);
        g.fillStyle = WOOD.flour; g.globalAlpha = 0.5;
        for (let j = 0; j < 10; j++) { g.beginPath(); g.arc(x + (r() - 0.5) * w * 0.9, y + (r() - 0.5) * h * 0.9, 0.7 + r() * 1.2, 0, 6.283); g.fill(); }
      }
      g.globalAlpha = 1;
    }
    // crumbs: tiny golden bits with a highlight
    const nC = Math.round(W * H / 11000);
    for (let i = 0; i < nC; i++) {
      const x = T.x + r() * W, y = T.y + 6 + r() * (H - 6), s = (1.3 + Math.pow(r(), 2) * 2.4) * clamp(sc, 0.85, 1.25);
      if (!clear(x, y, 3) || !offRoad(x, y, s + 5)) continue;
      g.fillStyle = r() < 0.6 ? WOOD.crumb : WOOD.crumbDk; g.beginPath(); g.ellipse(x, y, s, s * (0.6 + r() * 0.3), r() * 3, 0, 6.283); g.fill();
      g.fillStyle = 'rgba(255,240,210,0.8)'; g.beginPath(); g.arc(x - s * 0.3, y - s * 0.3, s * 0.35, 0, 6.283); g.fill();
    }
    // decorations (sprites; canvas stand-ins until the art is loaded)
    for (const d of dec) {
      const im = img(d.key), s = DEC[d.kind];
      if (im) g.drawImage(im, d.x - s[2] * d.s, d.y - s[3] * d.s, d.w, d.h);
      else fallbackDecor(g, d);
    }
    // soft warm vignette + the back ledge's shadow along the top
    const cx = T.x + W / 2, cy = T.y + H / 2, R = Math.hypot(W, H) / 2;
    const vg = g.createRadialGradient(cx, cy, R * 0.5, cx, cy, R * 1.02);
    vg.addColorStop(0, 'rgba(170,110,50,0)'); vg.addColorStop(1, 'rgba(170,110,50,0.13)');
    g.fillStyle = vg; g.fillRect(T.x, T.y, W, H);
    const hz = g.createLinearGradient(0, T.y, 0, T.y + 20);
    hz.addColorStop(0, 'rgba(140,96,52,0.22)'); hz.addColorStop(1, 'rgba(140,96,52,0)');
    g.fillStyle = hz; g.fillRect(T.x, T.y, W, 20);
    if (OVERLAY[si]) { g.fillStyle = OVERLAY[si]; g.fillRect(T.x, T.y, W, H); }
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
  // MILK CANAL (roads)
  // =================================================================================================================
  let RC = null;              // canal cache: {roads, key, W, H, rw, dpr, bmp, bx, by, bw, bh, snowBmp, edges: Map, rip: [Path2D, Path2D] …}
  const DASH_GLOW = [0, 1], DASH_R1 = [9, 31], DASH_R2 = [6, 40], DASH_TR = [0.01, 38];   // reused dash arrays
  const NO_DASH = [];
  /** tree analysis that works with node ids (world.js: 'root', 'f1', house ids) or node indices */
  function analyse(roads, rw) {
    const nodes = roads.nodes || [], edges = roads.edges;
    const byKey = new Map();
    nodes.forEach((nd, i) => { byKey.set(i, nd); if (nd && nd.id != null) byKey.set(nd.id, nd); });
    const nodeOf = k => byKey.get(k) || null;
    const deg = new Map(), inc = new Map();
    const bump = (m, k) => m.set(k, (m.get(k) || 0) + 1);
    for (const e of edges) { bump(deg, e.from); bump(deg, e.to); bump(inc, e.to); }
    // root distance per edge: the world's e.d0 when present, else a walk from the root (parents first)
    const D0 = new Map(); let maxD = 0;
    if (edges.every(e => typeof e.d0 === 'number')) { for (const e of edges) { D0.set(e.id, e.d0); maxD = Math.max(maxD, e.d0 + e.len); } }
    else {
      const byFrom = new Map(); for (const e of edges) { if (!byFrom.has(e.from)) byFrom.set(e.from, []); byFrom.get(e.from).push(e); }
      let root = edges[0].from; for (const e of edges) if (!inc.get(e.from)) { root = e.from; break; }
      const stack = [[root, 0]];
      while (stack.length) {
        const [nd, d] = stack.pop();
        for (const e of byFrom.get(nd) || []) { if (D0.has(e.id)) continue; D0.set(e.id, d); maxD = Math.max(maxD, d + e.len); stack.push([e.to, d + e.len]); }
      }
      for (const e of edges) if (!D0.has(e.id)) { D0.set(e.id, 0); maxD = Math.max(maxD, e.len); }
    }
    const forkKeys = []; for (const [k, d] of deg) if (d >= 3) forkKeys.push(k);
    const forks = forkKeys.map(k => { const nd = nodeOf(k); if (nd) return { x: nd.x, y: nd.y }; const e = edges.find(q => q.from === k); return e ? { x: e.pts[0][0], y: e.pts[0][1] } : null; }).filter(Boolean);
    const isFork = k => forkKeys.indexOf(k) >= 0;
    return { D0, maxD, forks, isFork, plazaR: rw * 0.66, deg };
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
  /** wave-bump spots: the world's edge.bumps (s values — where it kicks the boat's bob) when present; else every 140 px
   *  from s = 70 on each edge, kept ≥ basin + 30 from a fork / 90 from the root and ≥ 70 from the end */
  function bumps(roads, L) {
    const rw = (L && L.roadW) || 72, out = [];
    let A = null;
    for (const e of roads.edges) {
      if (Array.isArray(e.bumps)) { for (const s of e.bumps) { const p = pointAt(e, s); out.push({ edge: e.id, s, x: p[0], y: p[1] }); } continue; }
      A = A || analyse(roads, rw);
      const s0 = (A.isFork(e.from) ? A.plazaR + 30 : 90), s1 = e.len - 70;
      for (let s = 70; s <= s1; s += 140) { if (s < s0) continue; const p = pointAt(e, s); out.push({ edge: e.id, s, x: p[0], y: p[1] }); }
    }
    return out;
  }
  function pathOf(list) {   // one Path2D of several polylines
    if (!hasP2D()) return null;
    const p = new Path2D();
    for (const pts of list) { p.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]); }
    return p;
  }
  function strokePts(g, pts) { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.stroke(); }
  /** the part of an edge that is not inside a fork basin / the parent's channel (for flecks, ripples) */
  function innerRange(e, A) { return [A.isFork(e.from) ? A.plazaR + 6 : 18, e.len - (A.isFork(e.to) ? A.plazaR + 6 : 16)]; }
  function subPts(e, s0, s1, step) { const out = []; for (let s = s0; s < s1; s += step) out.push(pointAt(e, s)); if (s1 > s0) out.push(pointAt(e, s1)); return out; }
  /** paint the whole static canal into g (screen coords) */
  function paintRoads(g, roads, L, A) {
    const rw = L.roadW || 72, E = roads.edges, fk = A.forks, dm = rw * 0.05;   // dm: the milk sits this much lower (carved look)
    // every layer is ONE path (all edges as sub-paths + fork basins) so translucent layers never stack where branches overlap
    const allStroke = (w, col, dy, plaza, alpha) => {
      g.save(); if (dy) g.translate(0, dy); if (alpha != null) g.globalAlpha = alpha;
      g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath();
      for (const e of E) { g.moveTo(e.pts[0][0], e.pts[0][1]); for (let i = 1; i < e.pts.length; i++) g.lineTo(e.pts[i][0], e.pts[i][1]); }
      g.stroke();
      if (plaza !== false && fk.length) { g.fillStyle = col; g.beginPath(); for (const p of fk) { const r = A.plazaR + (w - rw) / 2; if (r > 0) { g.moveTo(p.x + r, p.y); g.arc(p.x, p.y, r, 0, 6.283); } } g.fill(); }
      g.restore();
    };
    // 1 a faint warm darkening round the groove, the lit lower lip, the carved rim bevel, the inner wall
    allStroke(rw + 22, 'rgba(150,104,58,0.08)', 0);
    allStroke(rw + 13, MILK.lip, 2.6);
    allStroke(rw + 12, MILK.rim, 0);
    allStroke(rw + 12, 'rgba(255,236,200,0.35)', 1.2, true);    // the bevel catching the light on its lower half
    allStroke(rw + 10, MILK.rim, -0.6);
    allStroke(rw + 1, MILK.wall, 0);
    // 2 the milk: a creamy edge band, the milk body, the sheen down the middle, a thin highlight upper-left
    allStroke(rw - 7, MILK.edge, dm);
    allStroke(rw - 14, MILK.milk, dm + 0.8);
    allStroke(rw * 0.3, MILK.sheen, dm + 1, false, 0.45);
    allStroke(rw * 0.12, '#FFFFFF', dm - rw * 0.05, false, 0.5);
    g.save(); g.lineCap = 'round'; g.strokeStyle = '#FFFFFF'; g.globalAlpha = 0.6; g.lineWidth = Math.max(1.6, rw * 0.035);
    for (const e of E) { const [s0, s1] = innerRange(e, A); if (s1 - s0 > 20) strokePts(g, offsetPts(subPts(e, s0, s1, 8), rw * 0.3).map(p => [p[0], p[1] + dm])); }
    g.restore();
    // 3 fork basins: a soft swirl ring
    for (const p of fk) {
      g.strokeStyle = MILK.ripple; g.lineWidth = Math.max(2, rw * 0.04);
      g.beginPath(); g.arc(p.x, p.y + dm, A.plazaR * 0.5, 0.3, 5.2); g.stroke();
      g.beginPath(); g.arc(p.x, p.y + dm, A.plazaR * 0.25, 2.4, 7.4); g.stroke();
    }
    // 4 static ripple flecks: short soft arcs alternating sides (seeded)
    const r = rng(hstr(String(roads.key)) ^ 0xD057);
    g.save(); g.lineCap = 'round'; g.strokeStyle = MILK.ripple; g.lineWidth = Math.max(1.6, rw * 0.032);
    for (const e of E) {
      const [s0, s1] = innerRange(e, A);
      for (let s = s0 + 10 + r() * 20, side = 1; s < s1 - 10; s += 26 + r() * 24, side = -side) {
        const a = pointAt(e, s - 3), b = pointAt(e, s + 3); let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
        const off = side * rw * (0.1 + r() * 0.17), cx = (a[0] + b[0]) / 2 - ty * off, cy = (a[1] + b[1]) / 2 + tx * off + dm, hl = rw * (0.06 + r() * 0.05);
        g.beginPath(); g.moveTo(cx - tx * hl - ty * hl * 0.5 * side, cy - ty * hl + tx * hl * 0.5 * side); g.quadraticCurveTo(cx, cy, cx + tx * hl - ty * hl * 0.5 * side, cy + ty * hl + tx * hl * 0.5 * side); g.stroke();
      }
    }
    g.restore();
    // 5 wave bumps: a soft shade, a double crest (arcs convex downstream) and a white highlight
    for (const b of bumps(roads, L)) {
      const e = E.find(q => q.id === b.edge); if (!e) continue;
      const a = pointAt(e, b.s - 4), c = pointAt(e, b.s + 4), ang = Math.atan2(c[1] - a[1], c[0] - a[0]);
      g.save(); g.translate(b.x, b.y + dm); g.rotate(ang); g.lineCap = 'round';
      const ry = rw * 0.27, rx = rw * 0.1;
      g.fillStyle = 'rgba(226,210,182,0.16)'; g.beginPath(); g.ellipse(rx * 0.5, 0, rx * 1.5, ry, 0, 0, 6.283); g.fill();
      g.strokeStyle = MILK.crest; g.lineWidth = Math.max(2, rw * 0.04); g.globalAlpha = 0.85;
      g.beginPath(); g.ellipse(0, 0, rx, ry, 0, -1.3, 1.3); g.stroke();
      g.lineWidth = Math.max(1.6, rw * 0.03); g.globalAlpha = 0.8; g.beginPath(); g.ellipse(-rw * 0.12, 0, rx * 0.75, ry * 0.7, 0, -1.25, 1.25); g.stroke();
      g.strokeStyle = '#FFFFFF'; g.lineWidth = Math.max(1.4, rw * 0.028); g.globalAlpha = 1;
      g.beginPath(); g.ellipse(-1.8, 0, rx, ry, 0, -1.2, 0.3); g.stroke();
      g.restore();
    }
  }
  function paintBubbles(g, roads, L) {   // rainbow chapter: a few tiny milk bubbles resting on the canal
    const rw = L.roadW || 72, r = rng(hstr(String(roads.key)) ^ 0x5A0);
    for (const e of roads.edges) {
      for (const q of resample(e.pts, 38, 12 + r() * 20)) {
        const ang = r() * 6.283, d = Math.sqrt(r()) * rw * 0.3, x = q[0] + Math.cos(ang) * d, y = q[1] + Math.sin(ang) * d, s = 2 + r() * 3.2;
        g.fillStyle = r() < 0.5 ? 'rgba(220,207,234,0.35)' : 'rgba(200,220,238,0.35)'; g.beginPath(); g.arc(x, y, s, 0, 6.283); g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1.1; g.stroke();
        g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(x - s * 0.35, y - s * 0.35, s * 0.28, 0, 6.283); g.fill();
      }
    }
  }
  function roadCache(ctx, roads, L, dpr) {
    const rw = L.roadW || 72;
    if (RC && RC.roads === roads && RC.W === L.W && RC.H === L.H && RC.rw === rw && RC.dpr === dpr) return RC;
    if (RC && RC.key === roads.key && roads.key != null && RC.W === L.W && RC.H === L.H && RC.rw === rw && RC.dpr === dpr) { RC.roads = roads; return RC; }
    const A = analyse(roads, rw);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const e of roads.edges) for (const p of e.pts) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
    const m = rw / 2 + 24;
    x0 = Math.floor(Math.max(0, x0 - m)); y0 = Math.floor(Math.max(0, y0 - m)); x1 = Math.ceil(Math.min(L.W, x1 + m)); y1 = Math.ceil(Math.min(L.H, y1 + m));
    const c = canvas((x1 - x0) * dpr, (y1 - y0) * dpr);
    const edges = new Map(); for (const e of roads.edges) edges.set(e.id, { e, p: pathOf([e.pts]) });
    // the live ripple layers: two offset lines per edge (inside the channel, clear of fork basins), all in two Path2Ds
    const dm = rw * 0.05, l1 = [], l2 = [];
    for (const e of roads.edges) {
      const [s0, s1] = innerRange(e, A); if (s1 - s0 < 30) continue;
      const base = subPts(e, s0, s1, 10);
      l1.push(offsetPts(base, rw * 0.2).map(p => [p[0], p[1] + dm])); l2.push(offsetPts(base, -rw * 0.17).map(p => [p[0], p[1] + dm]));
    }
    RC = { roads, key: roads.key, W: L.W, H: L.H, rw, dpr, A, bmp: c, bx: x0, by: y0, bw: x1 - x0, bh: y1 - y0, snowBmp: null, edges, clip: [], rip: [pathOf(l1), pathOf(l2)], ripPts: [l1, l2] };
    if (c) { const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, -x0 * dpr, -y0 * dpr); paintRoads(g, roads, L, A); }
    // the reveal clip: circles every 8 px along each edge with their root distance
    for (const e of roads.edges) { const d0 = A.D0.get(e.id); for (const q of resample(e.pts, 8, 0)) RC.clip.push(q[0], q[1], d0 + q[2]); const lp = e.pts[e.pts.length - 1]; RC.clip.push(lp[0], lp[1], d0 + e.len); }
    RC.front = soft('255,253,246', 1, 64);
    return RC;
  }
  function clipTo(ctx, cl, d, R) {
    ctx.beginPath();
    for (let i = 0; i < cl.length; i += 3) if (cl[i + 2] <= d) { ctx.moveTo(cl[i] + R, cl[i + 1]); ctx.arc(cl[i], cl[i + 1], R, 0, 6.283); }
    ctx.clip();
  }
  function strokeEdgeList(ctx, C, ids) { for (let i = 0; i < ids.length; i++) { const r = C.edges.get(ids[i]); if (r) { if (r.p) ctx.stroke(r.p); else strokePts(ctx, r.e.pts); } } }
  function drawRoads(ctx, roads, L, opt) {
    if (!roads || !roads.edges || !roads.edges.length) return;
    opt = opt || {};
    const dpr = dprOf(ctx, opt), C = roadCache(ctx, roads, L, dpr), rw = C.rw;
    const reveal = opt.reveal == null ? 1 : clamp(opt.reveal, 0, 1);
    if (reveal <= 0) return;
    ctx.save();
    if (opt.alpha != null) ctx.globalAlpha *= opt.alpha;
    const a0 = ctx.globalAlpha;
    if (!C.bmp) { if (reveal >= 1) paintRoads(ctx, roads, L, C.A); ctx.restore(); return; }   // node / no DOM
    if (reveal < 1) {
      const d = reveal * C.A.maxD, R = rw / 2 + 16;
      ctx.save(); clipTo(ctx, C.clip, d, R); ctx.drawImage(C.bmp, C.bx, C.by, C.bw, C.bh); ctx.restore();
      // soft foamy milk fronts (one per edge being filled)
      if (C.front) for (const e of roads.edges) {
        const d0 = C.A.D0.get(e.id); if (d < d0 || d > d0 + e.len) continue;
        const p = pointAt(e, d - d0), s = rw * 1.05;
        ctx.drawImage(C.front, p[0] - s / 2, p[1] - s / 2 + rw * 0.05, s, s);
      }
    } else ctx.drawImage(C.bmp, C.bx, C.by, C.bw, C.bh);
    // rainbow chapter: little milk bubbles resting on the canal
    if (opt.snow > 0 && reveal >= 1) {
      if (!C.snowBmp) { C.snowBmp = canvas(C.bw * dpr, C.bh * dpr); if (C.snowBmp) { const g = C.snowBmp.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, -C.bx * dpr, -C.by * dpr); paintBubbles(g, roads, L); } }
      if (C.snowBmp) { ctx.globalAlpha = a0 * clamp(opt.snow, 0, 1); ctx.drawImage(C.snowBmp, C.bx, C.by, C.bw, C.bh); ctx.globalAlpha = a0; }
    }
    const q = opt.quality == null ? 1 : opt.quality, t = opt.t;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // live ripples sliding downstream (two dashed layers on cached paths; full quality only)
    if (q >= 1 && t != null && reveal >= 1 && C.rip[0]) {
      ctx.strokeStyle = MILK.ripple; ctx.globalAlpha = a0 * 0.9;
      ctx.lineWidth = Math.max(2, rw * 0.034);
      ctx.setLineDash(DASH_R1); ctx.lineDashOffset = -t * 22; ctx.stroke(C.rip[0]);
      ctx.setLineDash(DASH_R2); ctx.lineDashOffset = -t * 17 + 13; ctx.stroke(C.rip[1]);
      ctx.setLineDash(NO_DASH); ctx.lineDashOffset = 0; ctx.globalAlpha = a0;
    }
    // trail: a soft sparkle sheen on driven edges
    if (opt.trail && opt.trail.length && opt.trailT > 0) {
      const ta = a0 * clamp(opt.trailT, 0, 1);
      ctx.globalAlpha = ta * 0.32; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = rw * 0.42; strokeEdgeList(ctx, C, opt.trail);
      if (q >= 0.6) { ctx.globalAlpha = ta * 0.85; ctx.strokeStyle = '#FFF6DA'; ctx.lineWidth = Math.max(3, rw * 0.06); ctx.setLineDash(DASH_TR); ctx.lineDashOffset = -(t || 0) * 12; strokeEdgeList(ctx, C, opt.trail); ctx.setLineDash(NO_DASH); ctx.lineDashOffset = 0; }
    }
    // hint glow: a warm golden shimmer on the milk + marching glints along the route
    if (opt.glowEdges && opt.glowEdges.length && opt.glow > 0) {
      const ga = a0 * clamp(opt.glow, 0, 1), tt = t || 0;
      ctx.globalAlpha = ga * (0.34 + 0.08 * Math.sin(tt * 3)); ctx.strokeStyle = '#FFE19A'; ctx.lineWidth = rw * 0.72; strokeEdgeList(ctx, C, opt.glowEdges);
      if (q >= 0.6) {
        ctx.globalAlpha = ga * 0.95; ctx.strokeStyle = '#FFF4C8'; ctx.lineWidth = rw * 0.18;
        DASH_GLOW[0] = 0.01; DASH_GLOW[1] = rw * 0.5; ctx.setLineDash(DASH_GLOW); ctx.lineDashOffset = -tt * 70;
        strokeEdgeList(ctx, C, opt.glowEdges);
        ctx.setLineDash(NO_DASH); ctx.lineDashOffset = 0;
      }
    }
    ctx.restore();
  }

  // =================================================================================================================
  // BACK WALL + WINDOW
  // =================================================================================================================
  let WC = [];                // [{key fields…, base, over, cloud, tw, flap, glow}] (≤ 2: crossfade)
  const SP = (() => { const r = rng(0x5110), a = new Float32Array(64 * 4); for (let i = 0; i < 64; i++) { a[i * 4] = r(); a[i * 4 + 1] = r(); a[i * 4 + 2] = 0.6 + r() * 0.8; a[i * 4 + 3] = r() * 6.283; } return a; })();
  function cloudSprite(k, grey, warm) {   // 120 × 50 wall units
    const w = 120 * k, h = 50 * k, c = canvas(w, h); if (!c) return null;
    const g = c.getContext('2d'); g.scale(k, k);
    const puffs = [[60, 28, 38, 14], [40, 30, 20, 12], [80, 31, 22, 11], [56, 19, 18, 12], [72, 21, 14, 10]];
    g.fillStyle = grey ? '#AEB8C7' : warm ? '#F3DCCB' : '#E3EEF5';
    for (const [x, y, rx, ry] of puffs) { g.beginPath(); g.ellipse(x + 1, y + 3, rx, ry, 0, 0, 6.283); g.fill(); }
    g.fillStyle = grey ? '#C9D1DC' : warm ? '#FFF4EA' : '#FFFFFF';
    for (const [x, y, rx, ry] of puffs) { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 6.283); g.fill(); }
    return c;
  }
  function twinkleSprite(s) {
    const c = canvas(s, s); if (!c) return null;
    const g = c.getContext('2d'), h = s / 2;
    const halo = soft('255,248,230', 0.6, 32); if (halo) g.drawImage(halo, 0, 0, s, s);
    g.fillStyle = '#FFFDF4'; g.beginPath();
    g.moveTo(h, 0); g.quadraticCurveTo(h + s * 0.06, h - s * 0.06, s, h); g.quadraticCurveTo(h + s * 0.06, h + s * 0.06, h, s);
    g.quadraticCurveTo(h - s * 0.06, h + s * 0.06, 0, h); g.quadraticCurveTo(h - s * 0.06, h - s * 0.06, h, 0); g.fill();
    return c;
  }
  /** a loose gingham curtain flap (breezy): 64 × 250 wall units, pivot at its top inner corner; side −1 = left curtain */
  function flapSprite(k, side) {
    const w = 70 * k, h = 260 * k, c = canvas(w, h); if (!c) return null;
    const g = c.getContext('2d'); g.scale(k, k);
    if (side > 0) { g.translate(70, 0); g.scale(-1, 1); }   // drawn for the left curtain, mirrored for the right
    const shape = () => { g.beginPath(); g.moveTo(4, 4); g.lineTo(46, 4); g.bezierCurveTo(54, 80, 40, 150, 62, 254); g.bezierCurveTo(44, 248, 30, 256, 12, 246); g.bezierCurveTo(22, 160, 4, 80, 4, 4); g.closePath(); };
    shape(); g.fillStyle = '#F4F2E4'; g.fill();
    g.save(); shape(); g.clip();
    g.fillStyle = 'rgba(221,228,201,0.75)'; for (let x = 0; x < 70; x += 16) g.fillRect(x, 0, 8, 260);
    for (let y = 0; y < 260; y += 16) g.fillRect(0, y, 70, 8);
    g.fillStyle = 'rgba(201,211,174,0.45)'; for (let x = 0; x < 70; x += 16) for (let y = 0; y < 260; y += 16) g.fillRect(x, y, 8, 8);
    g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(0, 0, 70, 260);
    g.restore();
    shape(); g.strokeStyle = '#A9B28E'; g.lineWidth = 3; g.lineJoin = 'round'; g.stroke();
    g.strokeStyle = 'rgba(169,178,142,0.5)'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(24, 10); g.bezierCurveTo(30, 90, 22, 170, 36, 246); g.stroke();
    return c;
  }
  function wallCache(L, si, dpr) {
    for (const w of WC) if (w.Lref === L && w.si === si && w.dpr === dpr && w.LW === L.W && w.LH === L.H) return w;
    const G = RECIPE.wallLayout(L), m = MOODS[si];
    for (const w of WC) if (w.W === L.W && w.h === G.h && w.si === si && w.cx === G.cx && w.y0 === G.y0 && w.dpr === dpr) { w.Lref = L; w.LW = L.W; w.LH = L.H; return w; }
    const im = img('env/wall_' + m);
    const kd = Math.max(1, Math.round(400 * G.k * dpr)) / 400;    // device scale with an integer strip width (seamless tiles)
    const stripD = Math.round(400 * kd), fullW = stripD * 4, fullH = Math.round(400 * kd);
    const ent = { W: L.W, h: G.h, si, cx: G.cx, y0: G.y0, dpr, G, Lref: L, LW: L.W, LH: L.H, base: null, over: null, cloud: null, tw: null, flaps: null, glow: null, ready: !!im };
    const base = canvas(L.W * dpr, G.h * dpr);
    if (base && im) {
      const raster = canvas(fullW, fullH); raster.getContext('2d').drawImage(im, 0, 0, fullW, fullH);
      const g = base.getContext('2d'), x0d = Math.round(G.x0 * dpr), sh = base.height;
      g.drawImage(raster, 0, 0, fullW, fullH, x0d, 0, fullW, sh);
      for (let x = x0d - stripD; x > -stripD; x -= stripD) g.drawImage(raster, 0, 0, stripD, fullH, x, 0, stripD, sh);
      for (let x = x0d + fullW; x < base.width; x += stripD) g.drawImage(raster, fullW - stripD, 0, stripD, fullH, x, 0, stripD, sh);
      ent.base = base;
      // the "over" layer: mullions + glass reflections, redrawn over the live view (crop of the opening from the raster
      // with everything but the mullions and the reflections cut away would be costly — the mullions are simply re-cut)
      const Op = RECIPE.OPENING, ox = Math.floor(Op.x0 * kd), oy = Math.floor(Op.top * kd), ow = Math.ceil((Op.x1 - Op.x0) * kd), oh = Math.ceil((Op.bottom - Op.top) * kd);
      const over = canvas(ow, oh), og = over.getContext('2d');
      const mx = Math.floor(Op.mullX[0] * kd) - 2, mw = Math.ceil((Op.mullX[1] - Op.mullX[0]) * kd) + 4, my = Math.floor(Op.mullY[0] * kd) - 2, mh = Math.ceil((Op.mullY[1] - Op.mullY[0]) * kd) + 4;
      og.drawImage(raster, mx, oy, mw, oh, mx - ox, 0, mw, oh);
      og.drawImage(raster, ox, my, ow, mh, 0, my - oy, ow, mh);
      og.fillStyle = 'rgba(255,255,255,0.12)';
      for (const [u, w] of [[548, 24], [586, 10], [840, 22], [876, 8]]) { og.beginPath(); og.moveTo((u - Op.x0) * kd, oh); og.lineTo((u + w - Op.x0) * kd, oh); og.lineTo((u + w + 108 - Op.x0) * kd, 0); og.lineTo((u + 108 - Op.x0) * kd, 0); og.closePath(); og.fill(); }
      ent.over = over; ent.overW = ow / kd * G.k; ent.overH = oh / kd * G.k;
      const an = RECIPE.ANIM[m], kk = G.k * dpr;
      ent.cloud = cloudSprite(kk, an.grey, si === 3);
      if (an.sparkle) ent.tw = twinkleSprite(Math.max(8, Math.round(18 * Math.max(G.k, 0.5) * dpr)));
      if (an.flaps) ent.flaps = [flapSprite(kk, -1), flapSprite(kk, 1)];
      if (an.lamp) ent.glow = soft('255,227,168', 0.85, 96);
    }
    WC.push(ent); if (WC.length > 2) WC.shift();
    return ent;
  }
  function drawWall(ctx, L, season, t, opt) {
    opt = opt || {};
    const si = sIndex(season), dpr = dprOf(ctx, opt), e = wallCache(L, si, dpr), G = e.G, m = MOODS[si];
    if (!e.ready) {   // art not loaded yet: plain tiles + the window's sky + the ledge (also the node path)
      if (!img('env/wall_' + m)) { WC = WC.filter(w => w !== e); }
      ctx.save(); if (opt.alpha != null) ctx.globalAlpha *= opt.alpha;
      ctx.fillStyle = '#F6EEDF'; ctx.fillRect(0, G.y0, L.W, G.h);
      ctx.fillStyle = RECIPE.SKY[m][0]; ctx.fillRect(G.glass.x, G.glass.y, G.glass.w, G.glass.h);
      ctx.fillStyle = '#C9A06E'; ctx.fillRect(0, G.rimY, L.W, G.y0 + G.h - G.rimY);
      ctx.restore(); return;
    }
    if (!e.base) return;
    ctx.save(); if (opt.alpha != null) ctx.globalAlpha *= opt.alpha;
    const a0 = ctx.globalAlpha, q = opt.quality == null ? 1 : opt.quality, an = RECIPE.ANIM[m], k = G.k, gl = G.glass;
    t = t || 0;
    ctx.drawImage(e.base, 0, G.y0, L.W, G.h);
    ctx.save(); ctx.beginPath(); ctx.rect(gl.x, gl.y, gl.w, gl.h); ctx.clip();
    // clouds (sunny: drifting · breezy: racing · rain: grey · rainbow: one warm puff)
    if (e.cloud) {
      const n = q >= 0.6 ? an.clouds : Math.min(1, an.clouds);
      for (let i = 0; i < n; i++) {
        const sc = 0.8 + 0.35 * ((i * 0.37) % 1), cw = 120 * k * sc, ch = 50 * k * sc, span = gl.w + cw;
        const x = gl.x - cw + (((t * an.cloudV * k * (1 + i * 0.18) + i * span * 0.57 + 60 * k) % span) + span) % span;
        const y = gl.y + (an.grey ? 4 + (i % 2) * 26 : 14 + ((i * 41) % 90)) * k + Math.sin(t * 0.5 + i) * 2 * k;
        ctx.globalAlpha = a0 * an.cloudA; ctx.drawImage(e.cloud, x, y, cw, ch);
      }
      ctx.globalAlpha = a0;
    }
    // rain: slanted streaks (one path) + drops running down the glass (one path of drops + one of their trails)
    if (an.rain && q >= 0.5) {
      const n = Math.min(an.rain, 64), len = 18 * k, sl = 0.22;
      ctx.strokeStyle = 'rgba(236,242,250,0.75)'; ctx.lineWidth = Math.max(1, 1.8 * k); ctx.lineCap = 'round'; ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const sp = SP[i * 4 + 2], y = gl.y + ((SP[i * 4 + 1] * (gl.h + len) + t * 300 * sp * k) % (gl.h + len)) - len;
        const x = gl.x + ((SP[i * 4] * gl.w + (y - gl.y) * sl) % gl.w);
        ctx.moveTo(x, y); ctx.lineTo(x - len * sl, y + len);
      }
      ctx.stroke();
    }
    if (an.drops && q >= 0.5) {
      const n = Math.min(an.drops, 16);
      ctx.strokeStyle = 'rgba(232,240,248,0.55)'; ctx.lineWidth = Math.max(1, 2 * k); ctx.beginPath();
      for (let i = 0; i < n; i++) {   // stop-and-go slide: smooth steps
        const j = 32 + i, sp = SP[j * 4 + 2], ph = t * 0.35 * sp + SP[j * 4 + 1], u = ph % 1, step = Math.floor(ph) + u * u * (3 - 2 * u);
        const y = gl.y + ((step * 0.42 * gl.h + SP[j * 4 + 3] * gl.h) % gl.h), x = gl.x + 10 * k + SP[j * 4] * (gl.w - 20 * k);
        const tl = Math.min(26 * k, y - gl.y);
        ctx.moveTo(x, y - tl); ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.fillStyle = 'rgba(244,248,252,0.9)'; ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const j = 32 + i, sp = SP[j * 4 + 2], ph = t * 0.35 * sp + SP[j * 4 + 1], u = ph % 1, step = Math.floor(ph) + u * u * (3 - 2 * u);
        const y = gl.y + ((step * 0.42 * gl.h + SP[j * 4 + 3] * gl.h) % gl.h), x = gl.x + 10 * k + SP[j * 4] * (gl.w - 20 * k), r = (2.4 + sp * 1.6) * k;
        ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.283);
      }
      ctx.fill();
    }
    // rainbow sparkles
    if (e.tw && an.sparkle && q >= 0.5) {
      const n = Math.min(an.sparkle, 24), s = e.tw.width / dpr;
      for (let i = 0; i < n; i++) {
        const ph = Math.sin(t * (0.8 + SP[i * 4 + 2]) + SP[i * 4 + 3]), a = ph * ph * ph;
        if (a <= 0.05) continue;
        const x = gl.x + SP[i * 4] * gl.w, y = gl.y + (0.05 + SP[i * 4 + 1] * 0.6) * gl.h, ss = s * (0.6 + 0.4 * a);
        ctx.globalAlpha = a0 * a; ctx.drawImage(e.tw, x - ss / 2, y - ss / 2, ss, ss);
      }
      ctx.globalAlpha = a0;
    }
    ctx.restore();
    // mullions + glass reflections over the live view
    if (e.over) ctx.drawImage(e.over, gl.x, gl.y, e.overW, e.overH);
    // breezy: the loose curtain flaps blow in over the glass (shear about the rod)
    if (e.flaps) {
      const CU = RECIPE.CURTAIN, sw = e.flaps[0].width / dpr, sh = e.flaps[0].height / dpr;
      const gust = 0.16 + 0.1 * Math.sin(t * 1.7) + 0.05 * Math.sin(t * 4.3 + 1) + 0.03 * Math.sin(t * 9.1);
      for (let s = 0; s < 2; s++) {
        const side = s ? 1 : -1, px = G.x0 + (s ? CU.R[0] + 4 : CU.L[1] - 4) * k, py = G.y0 + (CU.rodY + 2) * k, g2 = gust * (s ? 0.9 : 1) + (s ? 0.02 * Math.sin(t * 2.3) : 0);
        ctx.save(); ctx.translate(px, py); ctx.transform(1, 0, -side * g2, 1, 0, 0);
        ctx.drawImage(e.flaps[s], s ? -sw * 0.2 : -sw * 0.8, 0, sw, sh);
        ctx.restore();
      }
    }
    // rain: the lamp's warm pool flickers softly
    if (e.glow) {
      const lp = G.lamp, r = 120 * k * (1 + 0.03 * Math.sin(t * 2.2) + 0.015 * Math.sin(t * 7.3));
      ctx.globalAlpha = a0 * (0.55 + 0.06 * Math.sin(t * 2.2)); ctx.drawImage(e.glow, lp.x - r, lp.y - r * 0.6, r * 2, r * 2);
    }
    ctx.restore();
  }

  // =================================================================================================================
  // MILK-JUG DOCK (bakery) + SKID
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
  const DASH_ST = [5, 14];
  function drawBakery(ctx, L, t, opt) {
    opt = opt || {}; t = t || 0;
    const g = bakeryGeom(L), k = g.k, im = img('env/bakery');
    ctx.save(); if (opt.alpha != null) ctx.globalAlpha *= opt.alpha;
    const a0 = ctx.globalAlpha;
    const lx = g.dx + BAKERY.chimney[0] * k, ly = g.dy + BAKERY.chimney[1] * k;
    // where the stream lands: gentle rings spreading on the canal (under the jug art's stream end)
    const puff = opt.puff == null ? 0.35 : clamp(opt.puff, 0, 1);
    ctx.lineWidth = Math.max(1.4, 2.4 * k); ctx.strokeStyle = '#FFFDF6';
    for (let i = 0; i < 2; i++) {
      const ph = (t * 0.7 + i * 0.5) % 1, r = (10 + ph * 34) * k;
      ctx.globalAlpha = a0 * (1 - ph) * (0.5 + 0.5 * puff); ctx.beginPath(); ctx.ellipse(lx, ly + 4 * k, r, r * 0.5, 0, 0, 6.283); ctx.stroke();
    }
    ctx.globalAlpha = a0;
    const sh = soft('142,106,66', 0.35, 64);
    if (sh) ctx.drawImage(sh, g.dx + 4 * k, g.dy + 180 * k, 250 * k, 56 * k);
    if (im) ctx.drawImage(im, g.dx, g.dy, BAKERY.w * k, BAKERY.h * k);
    else {
      ctx.fillStyle = '#FBF6EC'; ctx.beginPath(); ctx.ellipse(g.dx + 112 * k, g.dy + 124 * k, 80 * k, 60 * k, 0.4, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#FFF8EC'; ctx.fillRect(g.dx + 150 * k, g.dy + 160 * k, 24 * k, 76 * k);
    }
    // the stream's shimmer sliding down (dashes on the stream curve)
    const S = BAKERY.stream;
    ctx.strokeStyle = '#FFFFFF'; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1.5, 3 * k); ctx.globalAlpha = a0 * 0.9;
    ctx.setLineDash(DASH_ST); ctx.lineDashOffset = -t * 40;
    ctx.beginPath(); ctx.moveTo(g.dx + S[0][0] * k, g.dy + S[0][1] * k); ctx.quadraticCurveTo(g.dx + S[1][0] * k, g.dy + S[1][1] * k, g.dx + S[2][0] * k, g.dy + S[2][1] * k); ctx.stroke();
    ctx.setLineDash(NO_DASH); ctx.lineDashOffset = 0;
    // milk splash (opt.puff): droplets hopping up from the landing point
    if (puff > 0) {
      ctx.fillStyle = '#FFFDF6'; ctx.strokeStyle = 'rgba(214,201,178,0.8)'; ctx.lineWidth = Math.max(0.8, 1.2 * k);
      for (let i = 0; i < 5; i++) {
        const ph = (t * 1.3 + i / 5) % 1, side = (i % 2 ? 1 : -1) * (0.6 + (i % 3) * 0.3), x = lx + side * ph * 34 * k, y = ly - (ph * (1 - ph) * 4) * 26 * k * (0.7 + 0.3 * puff), r = (2.4 + (i % 2)) * k * (1 - ph * 0.4);
        ctx.globalAlpha = a0 * puff * Math.min(1, (1 - ph) * 2); ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill(); ctx.stroke();
      }
    }
    // the jug's mouth: a soft cream glow on "ding" (a treat / passenger loaded)
    const ding = opt.ding || 0, glow = soft('255,250,232', 0.9, 96);
    if (ding > 0 && glow) {
      const r = BAKERY.oven[2] * k * 3.2;
      ctx.globalAlpha = a0 * ding * 0.8; ctx.drawImage(glow, g.dx + BAKERY.oven[0] * k - r, g.dy + BAKERY.oven[1] * k - r, r * 2, r * 2);
    }
    ctx.restore();
  }
  function drawSkid(ctx, x, y, r, a) {
    if (!(a > 0) || !(r > 0)) return;
    ctx.save(); ctx.globalAlpha *= clamp(a, 0, 1);
    // QA-V P2-3: a visible wake ring on the milk (no white fill)
    ctx.strokeStyle = 'rgba(184,158,118,0.45)'; ctx.lineWidth = Math.max(2, r * 0.14); ctx.beginPath(); ctx.ellipse(x, y + Math.max(0.8, r * 0.05), r, r * 0.55, 0, 0, 6.283); ctx.stroke();
    ctx.strokeStyle = '#FFFDF6'; ctx.lineWidth = Math.max(1.2, r * 0.11); ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.55, 0, 0, 6.283); ctx.stroke();
    if (r > 8) { ctx.globalAlpha *= 0.6; ctx.lineWidth = Math.max(1, r * 0.07); ctx.beginPath(); ctx.ellipse(x, y, r * 0.55, r * 0.3, 0, 0, 6.283); ctx.stroke(); }
    ctx.restore();
  }

  function _reset() { TCACHE.length = 0; lastTable = null; lastDecor = []; RC = null; WC = []; for (const k in SOFT) delete SOFT[k]; }
  KB.TableArt = { drawTable, drawRoads, drawWall, drawBakery, drawSkid, wallLayout: L => RECIPE.wallLayout(L), bumps, bakeryPoints,
    decorRects: () => lastDecor.slice(), RECIPE, SPRITES, BAKERY, MOODS, moodIndex: sIndex, _reset };
})(typeof window !== 'undefined' ? (window.KB = window.KB || {}) : (globalThis.KB = globalThis.KB || {}));
