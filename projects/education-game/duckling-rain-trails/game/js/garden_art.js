/* Bibi's Rain Trails — RT.GardenArt (character artist B), DESIGN §3 / §4.2 / §5.3. Everything is drawn by code on a 2D
 * canvas at the CURRENT transform. Node-safe at load (no DOM; Path2D is used lazily when it exists, else paths are rebuilt
 * on the context). Colours: a palette key ('red', 'blue', …, read from RT.PALETTE when present), any '#RRGGBB', or
 * null / 'water' (water blue #4FB3E8 / #2A7DB8 / #BDE6FA).
 *
 *   drawBed(ctx, box, opt)                 SCREEN px. box = layout.bed {x, y, w, h} = the INNER sandy soil; the wooden
 *        edging is drawn OUTSIDE it (≤ opt.frame px, default 18). opt {mood 'morning'|'noon'|'sunset'|'night',
 *        night bool, glow 0..1 (warm finish pulse), frame, time}
 *   drawGuide(ctx, path, state, opt)       PICTURE px (inside the bed transform). state = RT.Trace state {stroke, done,
 *        complete} or a number (arc length done along the whole path). Remaining part as raindrop dots (tip forward) every
 *        ≈ 26 px, r ≈ 7; the head = a big glowing raindrop (r ≈ 20, tip up) with a pulsing ring + a direction chevron;
 *        multi-stroke: numbered badges at each stroke start. opt {hex (colour; null = water blue), dark, pulse 0..1,
 *        glow 0..1 (hint halo), alpha, dim 0..1 (→ 0.55 alpha), start (default true; false = dots only), time,
 *        screenScale (CSS px per picture px, default from the ctx transform ÷ dpr), dpr}. Dots stay ≥ 11 CSS px across
 *        and the start ≥ 40 CSS px across at any bed scale.
 *   drawWater(ctx, pts, width, opt)        PICTURE px. pts = [[x,y]…] or a list of polylines (RT.Trace.drawn). Glossy
 *        ribbon: dark edge + body + a moving dashed highlight (3 strokes / polyline), round caps. width ≈ 20.
 *        opt {hex (null = water), wet 0..1, time, alpha}
 *   drawSprout(ctx, size, grow, opt)       origin = the sprout's BASE on the soil; size = full height at grow 1 (≈ 30).
 *        grow 0..~1.2 (scale; leaves unfold from 0.3). opt {rot (rad), hex (a tiny flower head on top, scaled by grow)}
 *   drawFlower(ctx, hex, size, opt)        origin = the stem BASE (bottom-centre); size = total height when open (head
 *        diameter ≈ 0.6 size). opt {open 0..1(+overshoot ok; 0 = closed bud in a green calyx), sway (rad, about the base),
 *        face bool, stem (stem length × size, default 0.4), head (head scale, default 1), noStem, leaf (default true), alpha}
 *   drawBud(ctx, hex, size, open, opt)     drawFlower with a taller stem and a 1.2× head (total height ≈ 1.3 size) — the
 *        colour-path goal (use size ≥ 60 picture px so the colour reads on a phone).
 *   drawPond(ctx, pts, fill, opt)          PICTURE px. pts = the closed outline (e.g. the shape path's stroke pts); water
 *        rises from the bottom (fill 0..1), ripple rings + highlight, a soft blue rim. opt {time, alpha}
 *   drawAnimal(ctx, animal, size, opt)     origin = BOTTOM-CENTRE (the animal stands on the point), facing LEFT; size =
 *        sticker height (≈ 90 picture px). White sticker border ≈ 4 px. animal ∈ ANIMALS. opt {happy bool (eyes ^^, mouth
 *        open), hop (px up; the shadow stays on the ground), look −1..1 (pupils), time, alpha}
 *   drawPlanter(ctx, border, opt)          SCREEN px. border {x, y, w, h, size, slots[{x, y}]}: weathered blue-grey wooden
 *        window box; the soil line is at the slots' mean y (flowers stand ON the slot points). opt {night, time}
 *   drawDrop(ctx, size, opt)               the raindrop riding the finger. origin = the centre of the round bulb; size =
 *        total height (tip up). opt {glow 0..1, squash AMOUNT 0..1 (0 = none, as world.drop.squash), hex, alpha}
 *   drawIcon(ctx, thing, size)             Talk-time picture centred on the origin in a size × size box. thing kinds:
 *        color{color} (alias blob) · shape{shape, color?} · size{size:'big'|'small', shape?, animal?, color?} ·
 *        number{n} · letter{text|letter} · animal{animal} · flowers{n, color?} (alias dots) · sum{a, b, op '+'|'-'} ·
 *        word{word, animal?} · flower{color} · drop{color}
 *   drawGhostHand(ctx, size, press)        pointing hand, origin = fingertip (finger points UP), press 0..1
 *   Helpers: pal(c) → {base, dark, light} | null, hexOf(c), shapeOutline(shape) → unit closed outline (RT.Trace.SHAPE_UNIT),
 *            arcLengths(stroke), clearCache(), WATER, SOIL, PALETTE, COLORS, ANIMALS, SHAPES, MOODS, FONT.
 */
(function (RT) {
  'use strict';

  var TAU = Math.PI * 2;
  var FALLBACK_PALETTE = {
    red:    { base: '#E84A4A', dark: '#A8282E', light: '#F7A0A0' },
    blue:   { base: '#3C8DE8', dark: '#1F5BA8', light: '#A6CCF5' },
    yellow: { base: '#FFD23F', dark: '#C99A12', light: '#FFEB9C' },
    green:  { base: '#4CC26B', dark: '#2A8343', light: '#A8E6B8' },
    orange: { base: '#FF9A2E', dark: '#C4650C', light: '#FFCB8E' },
    purple: { base: '#8E44AD', dark: '#6840A8', light: '#D2BDF3' },
    pink:   { base: '#FF8FC0', dark: '#C9558A', light: '#FFCCE2' }
  };
  var COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
  var WATER = { base: '#4FB3E8', dark: '#2A7DB8', light: '#BDE6FA' };
  var SOIL = { base: '#EFE2C6', speck: '#E2D1AE', light: '#F8F0DE', pebble: '#D8C8AA', pebbleDk: '#B9A584' };
  var WOOD = { base: '#B98A5A', shade: '#8E6238', light: '#D3A776', line: '#6E4A2A' };
  var MOSS = { base: '#8DBE6A', shade: '#6C9E4E', light: '#B5DA8F' };
  var PLANT = { leaf: '#86C658', leafDk: '#4E8A2E', leafLt: '#B7E28A', stem: '#6FA94A', stemDk: '#467A2C' };
  var PLANTER = { base: '#8FA3AD', shade: '#6B7F89', light: '#B4C4CB', line: '#4E606A', soil: '#7A5A40', soilDk: '#5A4030' };
  var FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", system-ui, sans-serif';
  var ANIMALS = ['frog', 'bee', 'bird', 'cat', 'dog', 'mouse', 'snail', 'rabbit'];
  var SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval'];
  var MOODS = ['morning', 'noon', 'sunset', 'night'];

  // ---------------------------------------------------------------- helpers
  function num(v, d) { v = +v; return isFinite(v) ? v : (d || 0); }
  function clamp01(v) { v = +v || 0; return v < 0 ? 0 : v > 1 ? 1 : v; }
  function amt(v) { return v === true ? 1 : clamp01(v); }
  function rgb(h) { h = String(h).replace('#', ''); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
  function mix(a, b, t) {
    var A = rgb(a), B = rgb(b), o = '#';
    for (var i = 0; i < 3; i++) { var v = Math.round(A[i] + (B[i] - A[i]) * t); o += (v < 16 ? '0' : '') + v.toString(16); }
    return o.toUpperCase();
  }
  function rgba(h, a) { var c = rgb(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + clamp01(a).toFixed(3) + ')'; }
  function nowSec() { return (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) / 1000; }
  function smooth(a, b, v) { var t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); }
  function pal(c) {
    if (!c) return null;
    if (c === 'water') return { base: WATER.base, dark: WATER.dark, light: WATER.light };
    var P = RT.PALETTE || FALLBACK_PALETTE, p = (P && P[c]) || FALLBACK_PALETTE[c];
    if (p && typeof p === 'object' && p.base) return { base: p.base, dark: p.dark || mix(p.base, '#000000', 0.35), light: p.light || mix(p.base, '#FFFFFF', 0.45) };
    if (typeof c === 'string' && /^#[0-9A-Fa-f]{6}$/.test(c)) {
      for (var k in FALLBACK_PALETTE) if (FALLBACK_PALETTE[k].base.toUpperCase() === c.toUpperCase()) return pal(k);
      if (c.toUpperCase() === WATER.base) return pal('water');
      return { base: c, dark: mix(c, '#000000', 0.32), light: mix(c, '#FFFFFF', 0.5) };
    }
    return null;
  }
  function palW(c) { return pal(c) || pal('water'); }
  function hexOf(c) { var p = pal(c); return p ? p.base : null; }
  function isYellow(c) { return c && c.base && c.base.toUpperCase() === FALLBACK_PALETTE.yellow.base; }
  function rr(p, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    p.moveTo(x + r, y); p.lineTo(x + w - r, y); p.arcTo(x + w, y, x + w, y + r, r);
    p.lineTo(x + w, y + h - r); p.arcTo(x + w, y + h, x + w - r, y + h, r);
    p.lineTo(x + r, y + h); p.arcTo(x, y + h, x, y + h - r, r);
    p.lineTo(x, y + r); p.arcTo(x, y, x + r, y, r); p.closePath();
  }
  function C(p, x, y, r) { p.moveTo(x + r, y); p.arc(x, y, Math.max(0, r), 0, TAU); p.closePath(); }
  function El(p, x, y, rx, ry, rot) { rot = rot || 0; rx = Math.max(0, rx); ry = Math.max(0, ry); p.moveTo(x + rx * Math.cos(rot), y + rx * Math.sin(rot)); p.ellipse(x, y, rx, ry, rot, 0, TAU); p.closePath(); }
  function poly(p, v, r) {   // rounded polygon, auto-oriented clockwise
    var n = v.length, a = 0, i;
    for (i = 0; i < n; i++) a += v[i][0] * v[(i + 1) % n][1] - v[(i + 1) % n][0] * v[i][1];
    if (a < 0) v = v.slice().reverse();
    var m0 = [(v[n - 1][0] + v[0][0]) / 2, (v[n - 1][1] + v[0][1]) / 2];
    p.moveTo(m0[0], m0[1]);
    for (i = 0; i < n; i++) { var q = v[i], nx = v[(i + 1) % n]; p.arcTo(q[0], q[1], (q[0] + nx[0]) / 2, (q[1] + nx[1]) / 2, r); }
    p.closePath();
  }
  function sc(v, s) { return v.map(function (q) { return [q[0] * s, q[1] * s]; }); }
  /** a raindrop: round bulb (x, y, r) with its tip k·r away in direction a (radians) */
  function dropPath(p, x, y, r, a, k) {
    k = k || 2; var d = r * k, b = Math.acos(1 / k), tx = x + Math.cos(a) * d, ty = y + Math.sin(a) * d;
    var p1a = a + b, p2a = a - b, cu = r * 0.18;
    var p1x = x + Math.cos(p1a) * r, p1y = y + Math.sin(p1a) * r, p2x = x + Math.cos(p2a) * r, p2y = y + Math.sin(p2a) * r;
    p.moveTo(tx, ty);
    // slightly convex sides (a plump drop), then the round bulb
    p.quadraticCurveTo((tx + p1x) / 2 + Math.cos(a + Math.PI / 2) * cu, (ty + p1y) / 2 + Math.sin(a + Math.PI / 2) * cu, p1x, p1y);
    p.arc(x, y, r, p1a, p2a + TAU, false);
    p.quadraticCurveTo((tx + p2x) / 2 + Math.cos(a - Math.PI / 2) * cu, (ty + p2y) / 2 + Math.sin(a - Math.PI / 2) * cu, tx, ty);
    p.closePath();
  }

  // ---------------------------------------------------------------- Path2D cache: a "shape" = {p: Path2D|null, fn}
  var cache = {}, cacheN = 0, MAX_CACHE = 500;
  function shape(key, fn) {
    if (typeof Path2D === 'undefined') return { p: null, fn: fn };
    var hit = cache[key];
    if (!hit) {
      if (cacheN > MAX_CACHE) { cache = {}; cacheN = 0; }
      var p = new Path2D(); fn(p);
      hit = cache[key] = { p: p, fn: fn }; cacheN++;
    }
    return hit;
  }
  function tmp(fn) { if (typeof Path2D === 'undefined') return { p: null, fn: fn }; var p = new Path2D(); fn(p); return { p: p, fn: fn }; }
  function fillS(ctx, S) { if (S.p) ctx.fill(S.p); else { ctx.beginPath(); S.fn(ctx); ctx.fill(); } }
  function strokeS(ctx, S) { if (S.p) ctx.stroke(S.p); else { ctx.beginPath(); S.fn(ctx); ctx.stroke(); } }
  function clipS(ctx, S) { if (S.p) ctx.clip(S.p); else { ctx.beginPath(); S.fn(ctx); ctx.clip(); } }
  var polyCache = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  /** Path2D for a polyline / closed outline, cached by array identity + length (static paths cost nothing per frame). */
  function polyShape(pts, closed) {
    var hit = polyCache && polyCache.get(pts);
    if (hit && hit.n === pts.length && hit.c === !!closed) return hit.S;
    var S = tmp(function (p) { polyPath(p, pts); if (closed) p.closePath(); });
    if (polyCache && typeof pts === 'object') polyCache.set(pts, { n: pts.length, c: !!closed, S: S });
    return S;
  }
  function clearCache() { cache = {}; cacheN = 0; glyphM = {}; if (typeof WeakMap !== 'undefined') { polyCache = new WeakMap(); arcOf = new WeakMap(); } }
  function polyPath(p, pts) {
    var n = pts.length, i, q = pts[0];
    p.moveTo(num(q[0]), num(q[1]));
    if (n === 1) { p.lineTo(num(q[0]) + 0.01, num(q[1])); return; }
    for (i = 1; i < n; i++) { q = pts[i]; p.lineTo(num(q[0]), num(q[1])); }
  }
  /** CSS px per local unit: the ctx transform scale ÷ devicePixelRatio, or opt.screenScale. Falls back to 1. */
  function screenScale(ctx, opt) {
    if (opt && +opt.screenScale > 0) return +opt.screenScale;
    var m = null;
    try { m = ctx.getTransform ? ctx.getTransform() : null; } catch (e) { m = null; }
    if (!m || !isFinite(m.a) || !isFinite(m.b)) return 1;
    var dpr = (opt && +opt.dpr > 0) ? +opt.dpr : (typeof window !== 'undefined' && window.devicePixelRatio > 0 ? Math.min(3, window.devicePixelRatio) : 1);
    var k = Math.hypot(m.a, m.b) / dpr;
    return k > 0.01 && isFinite(k) ? k : 1;
  }
  // small deterministic hash noise
  function hn(i, k) { var x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); }

  // ---------------------------------------------------------------- arc length helpers (guide)
  var arcOf = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function arcLengths(st) {
    var pts = st && st.pts; if (!pts || !pts.length) return [0];
    var hit = arcOf && arcOf.get(st);
    if (hit && hit.n === pts.length && hit.p === pts) return hit.L;
    var L = [0];
    for (var i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(num(pts[i][0]) - num(pts[i - 1][0]), num(pts[i][1]) - num(pts[i - 1][1])));
    if (arcOf) arcOf.set(st, { n: pts.length, p: pts, L: L });
    return L;
  }
  function at(pts, L, s) {
    var n = pts.length;
    if (n === 1) return { x: num(pts[0][0]), y: num(pts[0][1]), ang: 0 };
    var tot = L[n - 1]; s = Math.max(0, Math.min(tot, s));
    var lo = 0, hi = n - 1;
    while (hi - lo > 1) { var m = (lo + hi) >> 1; if (L[m] <= s) lo = m; else hi = m; }
    var seg = L[hi] - L[lo] || 1, t = (s - L[lo]) / seg, a = pts[lo], b = pts[hi];
    var ax = num(a[0]), ay = num(a[1]), bx = num(b[0]), by = num(b[1]);
    return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t, ang: Math.atan2(by - ay, bx - ax) };
  }
  /** direction of travel around s, smoothed over ±w px (sharp corners do not flip a drop) */
  function dirAt(pts, L, s, w) {
    var a = at(pts, L, s - w), b = at(pts, L, s + w), dx = b.x - a.x, dy = b.y - a.y;
    return dx * dx + dy * dy > 1e-6 ? Math.atan2(dy, dx) : at(pts, L, s).ang;
  }

  // ================================================================ BED
  var MOOD = {
    morning: { tint: null, k: 0, wood: null, wk: 0 },
    noon:    { tint: '#7E95A8', k: 0.07, wood: '#5E6E7E', wk: 0.08, damp: true },
    sunset:  { tint: '#FFB27E', k: 0.08, wood: '#FF9A6A', wk: 0.08 },
    night:   { tint: '#3A4478', k: 0.15, wood: '#25305A', wk: 0.3 }
  };
  function bedSpeckles(w, h) {
    return shape('speck|' + Math.round(w) + '|' + Math.round(h), function (p) {
      var n = Math.min(220, Math.round(w * h / 1500));
      for (var i = 0; i < n; i++) { var x = hn(i, 1) * w, y = hn(i, 2) * h, r = 0.9 + hn(i, 3) * 1.8; El(p, x, y, r * 1.3, r, hn(i, 4) * 3); }
    });
  }
  function bedLightSpeckles(w, h) {
    return shape('speckL|' + Math.round(w) + '|' + Math.round(h), function (p) {
      var n = Math.min(120, Math.round(w * h / 2600));
      for (var i = 0; i < n; i++) { var x = hn(i, 7) * w, y = hn(i, 8) * h, r = 0.8 + hn(i, 9) * 1.3; C(p, x, y, r); }
    });
  }
  function drawBed(ctx, box, opt) {
    if (!box) return;
    opt = opt || {};
    var x = num(box.x), y = num(box.y), w = num(box.w), h = num(box.h);
    if (!(w > 0 && h > 0)) return;
    var mood = MOOD[opt.mood] ? opt.mood : (opt.night ? 'night' : 'morning');
    if (opt.night && mood !== 'night') mood = 'night';
    var M = MOOD[mood], night = mood === 'night';
    var time = opt.time == null ? nowSec() : num(opt.time);
    var F = Math.max(6, Math.min(num(opt.frame, 18) || 18, Math.min(w, h) * 0.07));
    var X = x - F, Y = y - F, WW = w + 2 * F, HH = h + 2 * F, R0 = F * 1.3, i;
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // ground shadow
    ctx.fillStyle = 'rgba(30,45,25,0.22)'; ctx.beginPath(); rr(ctx, X - 2, Y + F * 0.6, WW + 4, HH + 2, R0); ctx.fill();
    // finish glow
    var glow = clamp01(opt.glow);
    if (glow > 0) {
      var pu = 0.65 + 0.35 * Math.sin(time * 5);
      ctx.beginPath(); rr(ctx, X - 7, Y - 7, WW + 14, HH + 14, R0 + 7);
      ctx.lineWidth = 16; ctx.strokeStyle = 'rgba(255,226,120,' + (0.55 * glow * pu).toFixed(3) + ')'; ctx.stroke();
      ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(255,250,215,' + (0.75 * glow).toFixed(3) + ')'; ctx.stroke();
    }
    // wooden edging (low rounded border)
    var wb = M.wood ? mix(WOOD.base, M.wood, M.wk) : WOOD.base, wl = M.wood ? mix(WOOD.light, M.wood, M.wk) : WOOD.light, wsh = M.wood ? mix(WOOD.shade, M.wood, M.wk) : WOOD.shade;
    var g = ctx.createLinearGradient(0, Y, 0, Y + HH);
    g.addColorStop(0, wl); g.addColorStop(0.12, wb); g.addColorStop(0.88, wb); g.addColorStop(1, wsh);
    ctx.fillStyle = g; ctx.beginPath(); rr(ctx, X, Y, WW, HH, R0); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = WOOD.line; ctx.stroke();
    // plank seams + grain
    ctx.lineWidth = 1.6; ctx.strokeStyle = rgba(WOOD.line, 0.55); ctx.beginPath();
    var seam = Math.max(70, w / 6);
    for (var sx = X + seam; sx < X + WW - R0; sx += seam) { ctx.moveTo(sx, Y + 2); ctx.lineTo(sx, Y + F - 2); ctx.moveTo(sx + seam * 0.4, Y + HH - F + 2); ctx.lineTo(sx + seam * 0.4, Y + HH - 2); }
    for (var sy = Y + seam * 0.8; sy < Y + HH - R0; sy += seam) { ctx.moveTo(X + 2, sy); ctx.lineTo(X + F - 2, sy); ctx.moveTo(X + WW - F + 2, sy + seam * 0.3); ctx.lineTo(X + WW - 2, sy + seam * 0.3); }
    ctx.stroke();
    ctx.lineWidth = 1; ctx.strokeStyle = rgba(wl, 0.6); ctx.beginPath();
    ctx.moveTo(X + R0, Y + F * 0.35); ctx.lineTo(X + WW * 0.45, Y + F * 0.38); ctx.moveTo(X + WW * 0.55, Y + F * 0.62); ctx.lineTo(X + WW - R0, Y + F * 0.6);
    ctx.moveTo(X + R0, Y + HH - F * 0.55); ctx.lineTo(X + WW * 0.6, Y + HH - F * 0.5);
    ctx.stroke();
    ctx.lineWidth = Math.max(1.5, F * 0.14); ctx.strokeStyle = 'rgba(255,240,210,0.35)';
    ctx.beginPath(); rr(ctx, X + F * 0.18, Y + F * 0.18, WW - F * 0.36, HH - F * 0.36, R0 * 0.85); ctx.stroke();
    // inner lip (the border's inside face)
    var lip = Math.max(2, F * 0.28);
    ctx.fillStyle = wsh; ctx.beginPath(); rr(ctx, x - lip, y - lip, w + 2 * lip, h + 2 * lip, F * 0.7); ctx.fill();
    // soil
    var soil = M.tint ? mix(SOIL.base, M.tint, M.k) : SOIL.base, soilL = M.tint ? mix(SOIL.light, M.tint, M.k * 0.8) : SOIL.light;
    var sg = ctx.createRadialGradient(x + w * 0.42, y + h * 0.4, Math.min(w, h) * 0.1, x + w * 0.5, y + h * 0.5, Math.max(w, h) * 0.75);
    sg.addColorStop(0, soilL); sg.addColorStop(0.55, soil); sg.addColorStop(1, mix(soil, '#C9B48C', 0.35));
    ctx.beginPath(); rr(ctx, x, y, w, h, F * 0.6); ctx.fillStyle = sg; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.translate(x, y);
    ctx.fillStyle = rgba(M.tint ? mix('#D7C39C', M.tint, M.k) : '#D7C39C', 0.7); fillS(ctx, bedSpeckles(w, h));
    ctx.fillStyle = 'rgba(255,252,244,0.75)'; fillS(ctx, bedLightSpeckles(w, h));
    // damp patches (noon shower) — subtle, never dark
    if (M.damp) {
      ctx.fillStyle = 'rgba(150,130,100,0.06)'; ctx.beginPath();
      for (i = 0; i < 6; i++) El(ctx, hn(i, 21) * w, hn(i, 22) * h, 30 + hn(i, 23) * 50, 14 + hn(i, 24) * 20, 0);
      ctx.fill();
    }
    // pebbles near the edges (never in the middle where paths go)
    var np = Math.max(5, Math.round((w + h) / 110));
    for (i = 0; i < np; i++) {
      var side = i % 4, t = hn(i, 31), px, py, pr = 2.6 + hn(i, 32) * 3.2;
      if (side === 0) { px = t * w; py = 6 + hn(i, 33) * 10; } else if (side === 1) { px = w - 6 - hn(i, 33) * 10; py = t * h; }
      else if (side === 2) { px = t * w; py = h - 6 - hn(i, 33) * 10; } else { px = 6 + hn(i, 33) * 10; py = t * h; }
      ctx.beginPath(); El(ctx, px, py, pr * 1.3, pr, hn(i, 34) * 3);
      ctx.fillStyle = M.tint ? mix(SOIL.pebble, M.tint, M.k) : SOIL.pebble; ctx.fill();
      ctx.lineWidth = 1; ctx.strokeStyle = SOIL.pebbleDk; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); El(ctx, px - pr * 0.4, py - pr * 0.35, pr * 0.45, pr * 0.28, 0); ctx.fill();
    }
    // inner shadow along the top / left edge
    var ish = Math.min(26, h * 0.08);
    var tg = ctx.createLinearGradient(0, 0, 0, ish); tg.addColorStop(0, 'rgba(110,80,40,0.22)'); tg.addColorStop(1, 'rgba(110,80,40,0)');
    ctx.fillStyle = tg; ctx.fillRect(0, 0, w, ish);
    var lg = ctx.createLinearGradient(0, 0, ish * 0.7, 0); lg.addColorStop(0, 'rgba(110,80,40,0.14)'); lg.addColorStop(1, 'rgba(110,80,40,0)');
    ctx.fillStyle = lg; ctx.fillRect(0, 0, ish * 0.7, h);
    // night: lantern-lit pool (warm centre, soft cool edges; the soil stays ≥ #C9BFA8)
    if (night) {
      var ng = ctx.createRadialGradient(w * 0.5, h * 0.45, Math.min(w, h) * 0.15, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      ng.addColorStop(0, 'rgba(255,222,160,0.16)'); ng.addColorStop(0.6, 'rgba(255,222,160,0)'); ng.addColorStop(1, 'rgba(40,46,90,0.10)');
      ctx.fillStyle = ng; ctx.fillRect(0, 0, w, h);
    } else if (mood === 'sunset') {
      var sg2 = ctx.createLinearGradient(0, 0, w, h); sg2.addColorStop(0, 'rgba(255,214,160,0.12)'); sg2.addColorStop(1, 'rgba(255,214,160,0)');
      ctx.fillStyle = sg2; ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
    ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(WOOD.line, 0.5); ctx.beginPath(); rr(ctx, x, y, w, h, F * 0.6); ctx.stroke();
    // moss tufts on the border + grass tufts at the corners
    var mossC = M.wood ? mix(MOSS.base, M.wood, M.wk * 0.7) : MOSS.base, mossD = M.wood ? mix(MOSS.shade, M.wood, M.wk * 0.7) : MOSS.shade;
    var spots = [[0.08, 0], [0.31, 0], [0.74, 0], [0.93, 2], [0.55, 2], [0.18, 2], [0.4, 1], [0.7, 3]];
    for (i = 0; i < spots.length; i++) {
      var f = spots[i][0], sd = spots[i][1], mx, my;
      if (sd === 0) { mx = X + R0 + f * (WW - 2 * R0); my = Y + F * 0.3; } else if (sd === 2) { mx = X + R0 + f * (WW - 2 * R0); my = Y + HH - F * 0.3; }
      else if (sd === 1) { mx = X + WW - F * 0.4; my = Y + R0 + f * (HH - 2 * R0); } else { mx = X + F * 0.4; my = Y + R0 + f * (HH - 2 * R0); }
      var mr = F * (0.26 + hn(i, 41) * 0.12);
      ctx.fillStyle = mossD; ctx.beginPath(); C(ctx, mx - mr * 0.9, my + mr * 0.25, mr * 0.75); C(ctx, mx, my + mr * 0.1, mr); C(ctx, mx + mr * 1.0, my + mr * 0.3, mr * 0.7); ctx.fill();
      ctx.fillStyle = mossC; ctx.beginPath(); C(ctx, mx - mr * 0.95, my + mr * 0.05, mr * 0.6); C(ctx, mx - mr * 0.05, my - mr * 0.1, mr * 0.82); C(ctx, mx + mr * 0.95, my + mr * 0.12, mr * 0.55); ctx.fill();
      ctx.fillStyle = rgba(MOSS.light, 0.8); ctx.beginPath(); C(ctx, mx - mr * 0.3, my - mr * 0.4, mr * 0.28); ctx.fill();
    }
    // grass tufts at the four outer corners
    ctx.lineWidth = Math.max(1.6, F * 0.16); ctx.strokeStyle = mossD;
    [[X + R0 * 0.3, Y + HH], [X + WW - R0 * 0.4, Y + HH], [X + WW - R0 * 0.2, Y + R0 * 0.4], [X + R0 * 0.1, Y + R0 * 0.6]].forEach(function (q, k) {
      var gx = q[0], gy = q[1], gh = F * (1.2 + 0.3 * (k % 2));
      ctx.beginPath();
      for (var b = -2; b <= 2; b++) { ctx.moveTo(gx + b * F * 0.22, gy); ctx.quadraticCurveTo(gx + b * F * 0.3, gy - gh * 0.6, gx + b * F * 0.5, gy - gh * (1 - Math.abs(b) * 0.18)); }
      ctx.strokeStyle = mossD; ctx.lineWidth = Math.max(2.2, F * 0.2); ctx.stroke();
      ctx.strokeStyle = mossC; ctx.lineWidth = Math.max(1.2, F * 0.11); ctx.stroke();
    });
    ctx.restore();
  }

  // ================================================================ GUIDE (raindrop dots + start drop + chevron + badges)
  function badge(ctx, x, y, n, a, f, c) {
    f = f || 1;
    ctx.save(); ctx.globalAlpha *= a; ctx.translate(x, y); ctx.scale(f, f);
    ctx.fillStyle = 'rgba(40,40,60,0.3)'; ctx.beginPath(); C(ctx, 0.5, 2, 15); ctx.fill();
    ctx.fillStyle = c.dark; ctx.beginPath(); C(ctx, 0, 0, 15); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#FFFFFF'; ctx.stroke();
    ctx.fillStyle = '#FFFFFF'; ctx.font = '900 19px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(n), 0, 1);
    ctx.restore();
  }
  /** the big glossy raindrop (tip up), bulb centred at (x, y) radius r; c = palette colours */
  function bigDrop(ctx, x, y, r, c, rimW, edgeW) {
    var S = tmp(function (p) { dropPath(p, x, y, r, -Math.PI / 2, 1.85); });
    ctx.save(); ctx.translate(0.8 * rimW / 5, 2.4 * rimW / 5); ctx.fillStyle = 'rgba(40,50,70,0.25)'; ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = edgeW + rimW; strokeS(ctx, S); fillS(ctx, S); ctx.restore();
    ctx.lineWidth = edgeW + rimW * 2; ctx.strokeStyle = c.dark; strokeS(ctx, S);
    ctx.lineWidth = rimW * 2; ctx.strokeStyle = '#FFFFFF'; strokeS(ctx, S);
    var g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.1, x, y, r * 1.25);
    g.addColorStop(0, mix(c.base, '#FFFFFF', 0.45)); g.addColorStop(0.55, c.base); g.addColorStop(1, mix(c.base, c.dark, 0.45));
    ctx.fillStyle = g; fillS(ctx, S);
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); El(ctx, x - r * 0.38, y - r * 0.3, r * 0.22, r * 0.36, 0.5); ctx.fill();
    ctx.beginPath(); C(ctx, x - r * 0.15, y - r * 0.92, r * 0.1); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); El(ctx, x + r * 0.42, y + r * 0.38, r * 0.18, r * 0.1, -0.7); ctx.fill();
  }
  function drawGuide(ctx, path, done, opt) {
    if (!path || !path.strokes || !path.strokes.length) return;
    opt = opt || {};
    var strokes = path.strokes, ns = strokes.length, cur = 0, d = 0, i, k;
    if (done && typeof done === 'object') { if (done.complete) return; cur = done.stroke | 0; d = num(done.done); }
    else {
      d = num(done);
      while (cur < ns) { var Lc = arcLengths(strokes[cur]); var len = Lc[Lc.length - 1]; if (d >= len - 0.01 && cur < ns - 1) { d -= len; cur++; } else break; }
      var LL = arcLengths(strokes[ns - 1]); if (cur === ns - 1 && d >= LL[LL.length - 1] - 0.01 && num(done) > 0) return;
    }
    if (cur >= ns || !strokes[cur].pts || !strokes[cur].pts.length) return;
    var c = palW(opt.hex); if (opt.dark) c = { base: c.base, dark: hexOf(opt.dark) || opt.dark, light: c.light };
    var yellow = isYellow(c), edge = yellow ? mix(c.dark, '#6A4A00', 0.25) : c.dark;
    var time = opt.time == null ? nowSec() : num(opt.time);
    var ph = opt.pulse == null ? (time * 1.1) % 1 : num(opt.pulse) % 1, pw = Math.sin(ph * TAU);
    var glow = clamp01(opt.glow), dim = amt(opt.dim), showStart = opt.start !== false;
    var scl = screenScale(ctx, opt), DR = Math.max(7, 4.6 / scl), RR = Math.max(18, 13 / scl)   /* lead fix: on iPhone the start drop must not hide the glyph it starts */, f = RR / 20;
    var SP = Math.max(29, DR * 3.9), px = 1 / scl;
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (opt.alpha != null) ctx.globalAlpha *= clamp01(opt.alpha);
    if (dim) ctx.globalAlpha *= 1 - 0.45 * dim;
    // collect the drops: [x, y, ang, s from the head]
    var dotsCur = [], dotsLater = [];
    for (k = cur; k < ns; k++) {
      var st = strokes[k], pts = st.pts; if (!pts || !pts.length) continue;
      var L = arcLengths(st), tot = L[L.length - 1];
      var s0 = k === cur ? d + (showStart ? RR * 1.75 + 14 * f : DR) : RR * 0.6 + DR, end = st.closed ? tot - DR * 2 : tot + 0.01;
      var first = Math.ceil(s0 / SP) * SP;
      var lastX = 1e9, lastY = 1e9, list = k === cur ? dotsCur : dotsLater, MIN2 = (SP * 0.62) * (SP * 0.62);
      for (var s = first; s <= end; s += SP) {
        var q = at(pts, L, s), dx = q.x - lastX, dy = q.y - lastY;
        if (dx * dx + dy * dy < MIN2) continue;
        list.push([q.x, q.y, dirAt(pts, L, s, 6), s - d]); lastX = q.x; lastY = q.y;
      }
      if (!st.closed && tot - (k === cur ? d : 0) > RR + DR) { var qe = at(pts, L, tot), ex = qe.x - lastX, ey = qe.y - lastY; if (ex * ex + ey * ey > MIN2) list.push([qe.x, qe.y, dirAt(pts, L, tot - 6, 6), tot - d]); }
    }
    if (glow > 0) {   // hint halo under the drops
      ctx.fillStyle = 'rgba(255,246,170,' + (0.6 * glow).toFixed(3) + ')'; ctx.beginPath();
      for (i = 0; i < dotsCur.length; i++) C(ctx, dotsCur[i][0], dotsCur[i][1], DR * 2.3);
      ctx.fill();
    }
    function dropPass(list, a, wave) {
      if (!list.length) return;
      var R = [], ring = Math.max(1.4 * px, DR * 0.24), edgeW = Math.max(1.1 * px, DR * 0.17);
      for (i = 0; i < list.length; i++) {
        var r = DR;
        if (wave) { var z = list[i][3] / 260 - ph; z = z - Math.floor(z); r = DR * (1 + 0.3 * Math.max(0, 1 - Math.abs(z - 0.5) * 6)); }
        R.push(r);
      }
      function build(p, grow, ox, oy) { for (i = 0; i < list.length; i++) dropPath(p, list[i][0] + ox, list[i][1] + oy, R[i] + grow, list[i][2], 1.6); }
      ctx.fillStyle = 'rgba(50,50,70,' + (0.22 * a).toFixed(3) + ')'; ctx.beginPath(); build(ctx, ring + edgeW, 0.6 * f, 1.8 * f); ctx.fill();
      ctx.fillStyle = rgba(edge, a); ctx.beginPath(); build(ctx, ring + edgeW, 0, 0); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')'; ctx.beginPath(); build(ctx, ring, 0, 0); ctx.fill();
      ctx.fillStyle = rgba(c.base, a); ctx.beginPath(); build(ctx, 0, 0, 0); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,' + (0.85 * a).toFixed(3) + ')'; ctx.beginPath();
      for (i = 0; i < list.length; i++) C(ctx, list[i][0] - R[i] * 0.3, list[i][1] - R[i] * 0.32, R[i] * 0.3);
      ctx.fill();
    }
    dropPass(dotsLater, 0.6, false);
    dropPass(dotsCur, 1, true);
    if (!showStart) { ctx.restore(); return; }
    // later strokes: small start rings
    for (k = cur + 1; k < ns; k++) {
      var sk = strokes[k]; if (!sk.pts || !sk.pts.length) continue;
      var p0 = at(sk.pts, arcLengths(sk), 0), r0 = RR * 0.62;
      ctx.lineWidth = 6 * f; ctx.strokeStyle = rgba(edge, 0.8); ctx.beginPath(); C(ctx, p0.x, p0.y, r0); ctx.stroke();
      ctx.lineWidth = 3 * f; ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.stroke();
      ctx.fillStyle = rgba(c.base, 0.35); ctx.fill();
    }
    // the head: a big glowing raindrop
    var cs = strokes[cur], Lc2 = arcLengths(cs), pS = at(cs.pts, Lc2, d);
    var rr0 = RR * (1 + 0.06 * pw);
    var gg = ctx.createRadialGradient(pS.x, pS.y, rr0 * 0.6, pS.x, pS.y, rr0 * 2.2);
    gg.addColorStop(0, rgba(mix(c.light, '#FFFFFF', 0.4), 0.85 + 0.15 * glow)); gg.addColorStop(1, rgba(c.light, 0));
    ctx.fillStyle = gg; ctx.beginPath(); C(ctx, pS.x, pS.y - rr0 * 0.3, rr0 * 2.2); ctx.fill();
    // outward ping ring
    ctx.lineWidth = 3.5 * f; ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * (1 - ph)).toFixed(3) + ')'; ctx.beginPath(); C(ctx, pS.x, pS.y, rr0 * (1.15 + 0.7 * ph)); ctx.stroke();
    ctx.lineWidth = 2 * f; ctx.strokeStyle = rgba(c.base, 0.7 * (1 - ph)); ctx.beginPath(); C(ctx, pS.x, pS.y, rr0 * (1.15 + 0.7 * ph) + 2.5 * f); ctx.stroke();
    bigDrop(ctx, pS.x, pS.y, rr0, { base: c.base, dark: edge, light: c.light }, 3.2 * f, 3.4 * f);
    // direction chevron just ahead of the drop, on the path
    var tot2 = Lc2[Lc2.length - 1];
    if (tot2 - d > RR * 1.4) {
      var ad = d + RR * 1.75 + 5 * f * (0.5 + 0.5 * pw), pc = at(cs.pts, Lc2, Math.min(tot2, ad));
      var ang = dirAt(cs.pts, Lc2, Math.min(tot2, ad), 6);
      ctx.save(); ctx.translate(pc.x, pc.y); ctx.rotate(ang); ctx.scale(f, f);
      ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(-7, -12); ctx.lineTo(-2, 0); ctx.lineTo(-7, 12); ctx.closePath();
      ctx.lineJoin = 'round'; ctx.lineWidth = 6; ctx.strokeStyle = edge; ctx.stroke();
      ctx.fillStyle = '#FFFFFF'; ctx.fill();
      ctx.restore();
    }
    if (ns > 1) {
      for (k = cur; k < ns; k++) {
        var bk = strokes[k]; if (!bk.pts || !bk.pts.length) continue;
        var Lb = arcLengths(bk), pb = at(bk.pts, Lb, k === cur ? d : 0), a2 = dirAt(bk.pts, Lb, (k === cur ? d : 0) + 8, 8);
        if (!isFinite(a2)) a2 = 0;
        var off = (k === cur ? RR * 1.35 + 18 * f : RR * 0.62 + 18 * f), nx = Math.sin(a2), ny = -Math.cos(a2);
        if (ny > 0 || (Math.abs(ny) < 0.2 && nx > 0)) { nx = -nx; ny = -ny; }
        badge(ctx, pb.x + nx * off - Math.cos(a2) * 8 * f, pb.y + ny * off - Math.sin(a2) * 8 * f, k + 1, k === cur ? 1 : 0.8, f, { dark: edge });
      }
    }
    ctx.restore();
  }

  // ================================================================ WATER RIBBON
  function drawWater(ctx, pts, width, opt) {
    if (!pts || !pts.length) return;
    if (Array.isArray(pts[0]) && Array.isArray(pts[0][0])) { for (var j = 0; j < pts.length; j++) drawWater(ctx, pts[j], width, opt); return; }
    if (!Array.isArray(pts[0])) return;
    opt = opt || {};
    var c = palW(opt.hex), yellow = isYellow(c);
    var w = num(width, 20) || 20, wet = opt.wet == null ? 0.7 : clamp01(opt.wet), u = w / 20;
    var time = opt.time == null ? nowSec() : num(opt.time);
    var S = polyShape(pts, false);
    ctx.save();
    if (opt.alpha != null) ctx.globalAlpha *= clamp01(opt.alpha);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // 1 dark edge (+ a soft wet halo on the sand)
    var ow = Math.max(1.8 * u, 1.3 / screenScale(ctx, opt));
    ctx.lineWidth = w + 2 * ow + 5 * u * wet; ctx.strokeStyle = rgba(yellow ? '#B08A2E' : c.dark, 0.18 * wet); strokeS(ctx, S);
    ctx.lineWidth = w + 2 * ow; ctx.strokeStyle = yellow ? mix(c.dark, '#7A5500', 0.2) : c.dark; strokeS(ctx, S);
    // 2 body: a vertical sheen (lighter top) in one stroke
    ctx.lineWidth = w; ctx.strokeStyle = c.base; strokeS(ctx, S);
    // 3 moving glints (dashed highlight, slightly up)
    ctx.save(); ctx.translate(-0.5 * u, -w * 0.16);
    ctx.lineWidth = w * 0.3; ctx.strokeStyle = rgba(mix(c.light, '#FFFFFF', 0.5), 0.55 + 0.4 * wet);
    if (ctx.setLineDash) { ctx.setLineDash([w * 1.3, w * 0.9]); ctx.lineDashOffset = -time * 46 * u; }
    strokeS(ctx, S);
    if (ctx.setLineDash) { ctx.setLineDash([]); ctx.lineDashOffset = 0; }
    ctx.restore();
    // the running front: a bright bead at the head
    var hq = pts[pts.length - 1];
    ctx.fillStyle = 'rgba(255,255,255,' + (0.5 + 0.45 * wet).toFixed(3) + ')'; ctx.beginPath(); C(ctx, num(hq[0]) - w * 0.12, num(hq[1]) - w * 0.16, w * 0.16); ctx.fill();
    ctx.restore();
  }

  // ================================================================ SPROUT
  function drawSprout(ctx, size, grow, opt) {
    opt = opt || {};
    var s = num(size, 30) || 30, g = Math.max(0, num(grow, 1));
    if (g <= 0.001) return;
    var lw = Math.max(1, s * 0.05);
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (opt.alpha != null) ctx.globalAlpha *= clamp01(opt.alpha);
    // soil crumb mound (does not scale with the rotation)
    ctx.fillStyle = 'rgba(150,115,70,0.45)'; ctx.beginPath(); El(ctx, 0, 0, s * 0.26 * Math.min(1, g * 1.5), s * 0.08 * Math.min(1, g * 1.5), 0); ctx.fill();
    ctx.rotate(num(opt.rot)); ctx.scale(g, g);
    var top = -s * 0.62;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(s * 0.06, top * 0.5, 0, top);
    ctx.lineWidth = s * 0.09 + lw; ctx.strokeStyle = PLANT.stemDk; ctx.stroke();
    ctx.lineWidth = s * 0.09; ctx.strokeStyle = PLANT.stem; ctx.stroke();
    var lf = smooth(0.25, 0.95, g);
    if (lf > 0) {
      var leaf = function (p, side) { var a = side < 0 ? -2.55 : -0.6; var lx = side * s * 0.2 * lf, ly = top - s * 0.06 * lf; El(p, lx, ly, s * 0.22 * lf, s * 0.11 * lf, a + Math.PI / 2 - Math.PI / 2); };
      ctx.beginPath(); leaf(ctx, -1); leaf(ctx, 1);
      ctx.lineWidth = lw * 2; ctx.strokeStyle = PLANT.leafDk; ctx.stroke();
      ctx.fillStyle = PLANT.leaf; ctx.fill();
      ctx.fillStyle = rgba(PLANT.leafLt, 0.85); ctx.beginPath();
      El(ctx, -s * 0.22 * lf, top - s * 0.1 * lf, s * 0.1 * lf, s * 0.04 * lf, -0.5); El(ctx, s * 0.18 * lf, top - s * 0.12 * lf, s * 0.1 * lf, s * 0.04 * lf, 0.5); ctx.fill();
    }
    var hc = pal(opt.hex);
    if (hc) { ctx.save(); ctx.translate(0, top - s * 0.04); flowerHead(ctx, hc, s * 0.26 * Math.min(1, g), 1, false, lw); ctx.restore(); }
    ctx.restore();
  }

  // ================================================================ FLOWER
  var CENTER = { base: '#ECB23E', dark: '#A8701E', light: '#FFE08A' };
  var CENTER_Y = { base: '#D9822B', dark: '#97511A', light: '#F2B266' };
  /** a 5-petal flower head centred at 0,0, radius R (petal tips), open e (0 = closed bud pointing up) */
  function flowerHead(ctx, c, R, e, face, lw) {
    e = Math.max(0, num(e, 1));
    var eo = Math.min(1, e), over = e > 1 ? 1 + (e - 1) * 0.6 : 1, i;
    var lwP = Math.max(1, num(lw, R * 0.08));
    var pet = [];
    for (i = 0; i < 5; i++) {
      var th = -Math.PI / 2 + (i - 2) * TAU / 5, cl = -Math.PI / 2 + (i - 2) * 0.22;
      var phi = cl + (th - cl) * eo;
      var dist = R * (0.3 + 0.24 * eo) * over, rx = R * (0.62 - 0.12 * eo) * over, ry = R * (0.25 + 0.13 * eo) * over;
      var cy0 = -R * 0.22 * (1 - eo);
      pet.push([Math.cos(phi) * dist, cy0 + Math.sin(phi) * dist, rx, ry, phi]);
    }
    // back-to-front when closed: outer petals first, the middle one last
    var order = eo < 0.5 ? [0, 4, 1, 3, 2] : [0, 1, 2, 3, 4];
    var petals = function (p) { for (var j = 0; j < 5; j++) { var q = pet[order[j]]; El(p, q[0], q[1], q[2], q[3], q[4]); } };
    // calyx behind (open) — green sepals
    if (eo < 0.98) {
      ctx.fillStyle = PLANT.leaf; ctx.strokeStyle = PLANT.leafDk; ctx.lineWidth = lwP;
      ctx.beginPath(); El(ctx, -R * 0.26, R * 0.12, R * 0.28, R * 0.12, -0.5); El(ctx, R * 0.26, R * 0.12, R * 0.28, R * 0.12, 0.5); ctx.stroke(); ctx.fill();
    }
    // petals: union outline (dark stroke under the fill), then per-petal light vein
    ctx.beginPath(); petals(ctx); ctx.lineWidth = lwP * 2; ctx.strokeStyle = c.dark; ctx.stroke();
    if (eo < 0.5) {   // closed: individual petal edges so the bud reads as folded petals
      for (i = 0; i < 5; i++) { var q0 = pet[order[i]]; ctx.beginPath(); El(ctx, q0[0], q0[1], q0[2], q0[3], q0[4]); ctx.fillStyle = c.base; ctx.fill(); ctx.lineWidth = lwP; ctx.strokeStyle = c.dark; ctx.stroke(); }
    } else { ctx.fillStyle = c.base; ctx.fill(); }
    ctx.fillStyle = rgba(c.light, 0.75); ctx.beginPath();
    for (i = 0; i < 5; i++) { var q = pet[i]; El(ctx, q[0] - Math.cos(q[4]) * q[2] * 0.15 - R * 0.04, q[1] - Math.sin(q[4]) * q[2] * 0.15 - R * 0.05, q[2] * 0.45, q[3] * 0.36, q[4]); }
    ctx.fill();
    // closed bud: the green calyx cups the bud in front
    if (eo < 0.6) {
      var ca = 1 - eo / 0.6;
      ctx.save(); ctx.globalAlpha *= ca;
      ctx.beginPath(); ctx.moveTo(-R * 0.42, R * 0.02); ctx.quadraticCurveTo(-R * 0.3, R * 0.36, 0, R * 0.38); ctx.quadraticCurveTo(R * 0.3, R * 0.36, R * 0.42, R * 0.02);
      ctx.lineTo(R * 0.26, R * 0.1); ctx.lineTo(R * 0.12, -R * 0.12); ctx.lineTo(0, R * 0.06); ctx.lineTo(-R * 0.12, -R * 0.12); ctx.lineTo(-R * 0.26, R * 0.1); ctx.closePath();
      ctx.fillStyle = PLANT.leaf; ctx.fill(); ctx.lineWidth = lwP; ctx.strokeStyle = PLANT.leafDk; ctx.stroke();
      ctx.restore();
    }
    // centre: light ring + seed disc
    var cc = smooth(0.3, 0.85, eo) * over;
    if (cc > 0.01) {
      var CC = isYellow(c) ? CENTER_Y : CENTER;
      ctx.fillStyle = rgba(c.light, 0.95); ctx.beginPath(); C(ctx, 0, 0, R * 0.42 * cc); ctx.fill();
      ctx.beginPath(); C(ctx, 0, 0, R * 0.3 * cc); ctx.fillStyle = CC.base; ctx.fill(); ctx.lineWidth = lwP; ctx.strokeStyle = CC.dark; ctx.stroke();
      ctx.fillStyle = rgba(CC.light, 0.9); ctx.beginPath(); C(ctx, -R * 0.09 * cc, -R * 0.1 * cc, R * 0.1 * cc); ctx.fill();
      if (face && R * cc > 6) {
        var fr = R * 0.3 * cc;
        ctx.fillStyle = '#4A2C16'; ctx.beginPath(); El(ctx, -fr * 0.36, -fr * 0.14, fr * 0.12, fr * 0.16, 0); El(ctx, fr * 0.36, -fr * 0.14, fr * 0.12, fr * 0.16, 0); ctx.fill();
        ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); C(ctx, -fr * 0.4, -fr * 0.2, fr * 0.05); C(ctx, fr * 0.32, -fr * 0.2, fr * 0.05); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-fr * 0.3, fr * 0.2); ctx.quadraticCurveTo(0, fr * 0.55, fr * 0.3, fr * 0.2);
        ctx.lineWidth = Math.max(1, fr * 0.12); ctx.strokeStyle = '#4A2C16'; ctx.stroke();
        ctx.fillStyle = 'rgba(240,120,110,0.55)'; ctx.beginPath(); El(ctx, -fr * 0.66, fr * 0.18, fr * 0.16, fr * 0.1, 0); El(ctx, fr * 0.66, fr * 0.18, fr * 0.16, fr * 0.1, 0); ctx.fill();
      }
    }
  }
  function drawFlower(ctx, hex, size, opt) {
    opt = opt || {};
    var c = pal(hex) || pal('red'), s = num(size, 60) || 60;
    var open = opt.open == null ? 1 : Math.max(0, num(opt.open, 1));
    var stemK = opt.noStem ? 0 : (opt.stem == null ? 0.4 : Math.max(0, num(opt.stem, 0.4)));
    var R = s * 0.3 * Math.max(0.3, num(opt.head, 1)), lw = Math.max(1, s * 0.022), stemTop = -s * stemK - (opt.noStem ? 0 : 0) , headY = opt.noStem ? -R : stemTop - R * 0.65;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (opt.alpha != null) ctx.globalAlpha *= clamp01(opt.alpha);
    ctx.rotate(num(opt.sway));
    if (!opt.noStem) {
      var bend = s * 0.04;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(bend, headY * 0.5, 0, headY);
      ctx.lineWidth = s * 0.06 + lw * 2; ctx.strokeStyle = PLANT.stemDk; ctx.stroke();
      ctx.lineWidth = s * 0.06; ctx.strokeStyle = PLANT.stem; ctx.stroke();
      if (opt.leaf !== false) {
        var ly = headY * 0.42;
        ctx.beginPath(); El(ctx, s * 0.13, ly, s * 0.14, s * 0.055, -0.55);
        if (stemK > 0.55) El(ctx, -s * 0.12, headY * 0.68, s * 0.12, s * 0.05, 0.55 + Math.PI);
        ctx.lineWidth = lw * 2; ctx.strokeStyle = PLANT.leafDk; ctx.stroke(); ctx.fillStyle = PLANT.leaf; ctx.fill();
        ctx.beginPath(); ctx.moveTo(s * 0.03, ly + s * 0.035); ctx.lineTo(s * 0.21, ly - s * 0.06); ctx.lineWidth = lw * 0.8; ctx.strokeStyle = rgba(PLANT.leafLt, 0.9); ctx.stroke();
      }
    }
    ctx.translate(0, headY);
    flowerHead(ctx, c, R, open, !!opt.face, lw);
    ctx.restore();
  }
  function drawBud(ctx, hex, size, open, opt) {
    var o = {}; opt = opt || {};
    for (var k in opt) o[k] = opt[k];
    o.open = open == null ? (opt.open == null ? 0 : opt.open) : open;
    if (o.stem == null) o.stem = 0.62;
    if (o.head == null) o.head = 1.2;
    drawFlower(ctx, hex, size, o);
  }

  // ================================================================ POND (a shape filling with rainwater)
  function drawPond(ctx, pts, fill, opt) {
    if (!pts || pts.length < 3) return;
    opt = opt || {};
    var fl = clamp01(fill), time = opt.time == null ? nowSec() : num(opt.time), i;
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (i = 0; i < pts.length; i++) { var px = num(pts[i][0]), py = num(pts[i][1]); if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; }
    var w = x1 - x0, h = y1 - y0; if (!(w > 1 && h > 1)) return;
    var S = polyShape(pts, true);
    ctx.save();
    if (opt.alpha != null) ctx.globalAlpha *= clamp01(opt.alpha);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // damp sand inside the outline (it is getting wet)
    ctx.fillStyle = 'rgba(160,135,95,' + (0.16 * Math.min(1, fl * 4)).toFixed(3) + ')'; fillS(ctx, S);
    if (fl > 0.001) {
      var lvl = y1 - (h + 6) * fl, wave = Math.min(5, h * 0.03) * (1 - 0.6 * fl);
      ctx.save(); clipS(ctx, S);
      var g = ctx.createLinearGradient(0, lvl, 0, y1);
      g.addColorStop(0, mix(WATER.base, WATER.light, 0.35)); g.addColorStop(0.5, WATER.base); g.addColorStop(1, mix(WATER.base, WATER.dark, 0.4));
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x0 - 4, y1 + 4);
      for (var xx = x0 - 4; xx <= x1 + 4; xx += 8) ctx.lineTo(xx, lvl + Math.sin(xx * 0.06 + time * 3) * wave);
      ctx.lineTo(x1 + 4, y1 + 4); ctx.closePath(); ctx.fill();
      // surface highlight line
      ctx.beginPath();
      for (var x2 = x0 - 4; x2 <= x1 + 4; x2 += 8) { var yy = lvl + Math.sin(x2 * 0.06 + time * 3) * wave + 2; if (x2 === x0 - 4) ctx.moveTo(x2, yy); else ctx.lineTo(x2, yy); }
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.stroke();
      // ripple rings
      var cx = (x0 + x1) / 2, cy = Math.max(lvl + 12, (y0 + y1) / 2 + h * 0.1);
      ctx.lineWidth = 2;
      for (var k = 0; k < 2; k++) {
        var ph = (time * 0.45 + k * 0.5) % 1, rr0 = w * (0.06 + 0.22 * ph);
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.55 * (1 - ph) * Math.min(1, fl * 2)).toFixed(3) + ')';
        ctx.beginPath(); El(ctx, cx + (k ? w * 0.12 : -w * 0.1), cy + (k ? h * 0.08 : 0), rr0, rr0 * 0.4, 0); ctx.stroke();
      }
      // sky highlight upper-left
      ctx.fillStyle = 'rgba(255,255,255,' + (0.35 * fl).toFixed(3) + ')'; ctx.beginPath(); El(ctx, x0 + w * 0.32, Math.max(lvl + 10, y0 + h * 0.3), w * 0.14, h * 0.05, -0.3); ctx.fill();
      ctx.restore();
    }
    // a soft blue rim (wet edge)
    ctx.lineWidth = 7; ctx.strokeStyle = rgba(WATER.light, 0.55 * Math.min(1, 0.4 + fl)); strokeS(ctx, S);
    ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(WATER.dark, 0.5 * Math.min(1, 0.3 + fl)); strokeS(ctx, S);
    ctx.restore();
  }

  // ================================================================ ANIMALS (stickers, facing left, bottom-centre anchor)
  var INK = '#3A2A22';
  function eye(ctx, x, y, r, look, happy, lw) {
    if (happy) {
      ctx.beginPath(); ctx.moveTo(x - r * 0.95, y + r * 0.3); ctx.quadraticCurveTo(x, y - r * 1.05, x + r * 0.95, y + r * 0.3);
      ctx.lineWidth = Math.max(1.2, r * 0.42); ctx.strokeStyle = INK; ctx.stroke(); return;
    }
    var lx = num(look) * r * 0.25;
    ctx.fillStyle = INK; ctx.beginPath(); El(ctx, x + lx, y, r * 0.9, r, 0); ctx.fill();
    ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); C(ctx, x + lx - r * 0.3, y - r * 0.38, r * 0.38); C(ctx, x + lx + r * 0.32, y + r * 0.34, r * 0.15); ctx.fill();
  }
  function cheek(ctx, x, y, r) { ctx.fillStyle = 'rgba(240,120,120,0.45)'; ctx.beginPath(); El(ctx, x, y, r, r * 0.65, 0); ctx.fill(); }
  function smile(ctx, x0, y0, x1, y1, depth, happy, lw) {
    var mx = (x0 + x1) / 2, my = (y0 + y1) / 2 + depth;
    if (happy) {
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my + depth * 1.3, x1, y1); ctx.quadraticCurveTo(mx, my - depth * 0.6, x0, y0); ctx.closePath();
      ctx.fillStyle = '#8E3A3A'; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.stroke();
      ctx.save(); ctx.clip(); ctx.fillStyle = '#F08A9A'; ctx.beginPath(); El(ctx, mx, my + depth * 0.95, Math.abs(x1 - x0) * 0.25, Math.abs(depth) * 0.6, 0); ctx.fill(); ctx.restore();
      return;
    }
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my + depth * 0.6, x1, y1); ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.stroke();
  }
  /** fill + one-step cel shade (bottom-right) + outline */
  function cel(ctx, fn, base, shade, line, lw, k) {
    ctx.save(); ctx.beginPath(); fn(ctx); ctx.fillStyle = shade; ctx.fill(); ctx.clip();
    ctx.translate(-k * 0.55, -k); ctx.beginPath(); fn(ctx); ctx.fillStyle = base; ctx.fill();
    ctx.restore();
    ctx.beginPath(); fn(ctx); ctx.lineWidth = lw; ctx.strokeStyle = line; ctx.stroke();
  }
  function flat(ctx, fn, fill, line, lw) { ctx.beginPath(); fn(ctx); ctx.fillStyle = fill; ctx.fill(); if (line) { ctx.lineWidth = lw; ctx.strokeStyle = line; ctx.stroke(); } }
  function hl(ctx, x, y, rx, ry, rot, a) { ctx.fillStyle = 'rgba(255,255,255,' + (a || 0.4) + ')'; ctx.beginPath(); El(ctx, x, y, rx, ry, rot || 0); ctx.fill(); }
  function thickLine(ctx, fn, w, fill, line, lw) {
    ctx.beginPath(); fn(ctx); ctx.lineWidth = w + 2 * lw; ctx.strokeStyle = line; ctx.stroke();
    ctx.lineWidth = w; ctx.strokeStyle = fill; ctx.stroke();
  }
  function whiskers(ctx, s, x, y, side, lw) {
    ctx.beginPath();
    ctx.moveTo(x, y - s * 0.01); ctx.lineTo(x + side * s * 0.16, y - s * 0.04);
    ctx.moveTo(x, y + s * 0.02); ctx.lineTo(x + side * s * 0.17, y + s * 0.03);
    ctx.lineWidth = lw * 0.75; ctx.strokeStyle = rgba(INK, 0.75); ctx.stroke();
  }

  var AN = {
    frog: {
      col: { b: '#7CC66A', s: '#5CA34E', l: '#3B7637', belly: '#EAF4B8' },
      sil: function (p, s) { El(p, s * 0.05, -s * 0.3, s * 0.44, s * 0.3); El(p, -s * 0.1, -s * 0.5, s * 0.4, s * 0.27); C(p, -s * 0.3, -s * 0.73, s * 0.16); C(p, s * 0.06, -s * 0.76, s * 0.16); El(p, s * 0.34, -s * 0.06, s * 0.2, s * 0.08); El(p, -s * 0.24, -s * 0.06, s * 0.24, s * 0.08); },
      draw: function (ctx, s, o) {
        var K = this.col, lw = o.lw, k = s * 0.05;
        cel(ctx, function (p) { El(p, s * 0.28, -s * 0.24, s * 0.2, s * 0.18); }, K.b, K.s, K.l, lw, k);                        // haunch
        cel(ctx, function (p) { El(p, s * 0.36, -s * 0.06, s * 0.19, s * 0.07); }, K.b, K.s, K.l, lw, k * 0.5);                  // back foot
        cel(ctx, function (p) { El(p, s * 0.05, -s * 0.3, s * 0.42, s * 0.28); }, K.b, K.s, K.l, lw, k);                        // body
        flat(ctx, function (p) { El(p, -s * 0.06, -s * 0.2, s * 0.25, s * 0.15); }, K.belly, null);
        ctx.fillStyle = K.s; ctx.beginPath(); C(ctx, s * 0.22, -s * 0.42, s * 0.05); C(ctx, s * 0.33, -s * 0.32, s * 0.035); C(ctx, s * 0.12, -s * 0.48, s * 0.03); ctx.fill();
        // front legs + feet
        cel(ctx, function (p) { El(p, -s * 0.33, -s * 0.06, s * 0.12, s * 0.065); El(p, -s * 0.1, -s * 0.05, s * 0.11, s * 0.06); }, K.b, K.s, K.l, lw, k * 0.4);
        // head
        cel(ctx, function (p) { El(p, -s * 0.1, -s * 0.5, s * 0.38, s * 0.25); }, K.b, K.s, K.l, lw, k);
        cel(ctx, function (p) { C(p, -s * 0.3, -s * 0.73, s * 0.145); C(p, s * 0.06, -s * 0.76, s * 0.145); }, K.b, K.s, K.l, lw, k * 0.6);
        if (!o.happy) { ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); C(ctx, -s * 0.31, -s * 0.74, s * 0.1); C(ctx, s * 0.05, -s * 0.77, s * 0.1); ctx.fill(); }
        eye(ctx, -s * 0.33, -s * 0.74, s * 0.065, o.look, o.happy, lw); eye(ctx, s * 0.03, -s * 0.77, s * 0.065, o.look, o.happy, lw);
        ctx.fillStyle = K.l; ctx.beginPath(); C(ctx, -s * 0.36, -s * 0.57, s * 0.017); C(ctx, -s * 0.27, -s * 0.585, s * 0.017); ctx.fill();
        smile(ctx, -s * 0.36, -s * 0.47, -s * 0.02, -s * 0.46, s * 0.06, o.happy, lw * 1.1);
        cheek(ctx, -s * 0.4, -s * 0.47, s * 0.05); cheek(ctx, s * 0.06, -s * 0.47, s * 0.05);
        hl(ctx, -s * 0.2, -s * 0.62, s * 0.12, s * 0.04, -0.2, 0.35);
      }
    },
    bee: {
      col: { b: '#FFCE4E', s: '#E5A82C', l: '#9A6A1C', stripe: '#4A3426', wing: '#EAF6FF', wingL: '#8FB3CC' },
      sil: function (p, s) { El(p, s * 0.05, -s * 0.45, s * 0.42, s * 0.31); El(p, -s * 0.04, -s * 0.8, s * 0.17, s * 0.24, -0.35); El(p, s * 0.2, -s * 0.8, s * 0.17, s * 0.24, 0.4); C(p, -s * 0.36, -s * 0.94, s * 0.06); El(p, s * 0.03, -s * 0.12, s * 0.14, s * 0.06); },
      draw: function (ctx, s, o) {
        var K = this.col, lw = o.lw, k = s * 0.05, fl = o.happy ? Math.sin(num(o.time) * 40) * 0.25 : 0;
        // legs
        ctx.beginPath(); ctx.moveTo(-s * 0.08, -s * 0.18); ctx.lineTo(-s * 0.1, -s * 0.08); ctx.moveTo(s * 0.06, -s * 0.17); ctx.lineTo(s * 0.06, -s * 0.07); ctx.moveTo(s * 0.18, -s * 0.19); ctx.lineTo(s * 0.2, -s * 0.1);
        ctx.lineWidth = Math.max(1.6, s * 0.035); ctx.strokeStyle = K.stripe; ctx.stroke();
        // back wing
        ctx.save(); ctx.translate(s * 0.2, -s * 0.66); ctx.rotate(0.4 + fl);
        flat(ctx, function (p) { El(p, 0, -s * 0.16, s * 0.16, s * 0.23); }, rgba(K.wing, 0.9), K.wingL, lw); ctx.restore();
        // stinger
        flat(ctx, function (p) { poly(p, sc([[0.42, -0.5], [0.56, -0.44], [0.42, -0.38]], s), s * 0.02); }, K.stripe, null);
        var body = function (p) { El(p, s * 0.05, -s * 0.45, s * 0.4, s * 0.29); };
        cel(ctx, body, K.b, K.s, K.l, lw, k);
        ctx.save(); ctx.beginPath(); body(ctx); ctx.clip();
        ctx.fillStyle = K.stripe; ctx.beginPath();
        El(ctx, s * 0.13, -s * 0.45, s * 0.065, s * 0.34, 0.12); El(ctx, s * 0.33, -s * 0.45, s * 0.06, s * 0.34, 0.12); ctx.fill();
        ctx.restore();
        ctx.beginPath(); body(ctx); ctx.lineWidth = lw; ctx.strokeStyle = K.l; ctx.stroke();
        hl(ctx, -s * 0.12, -s * 0.62, s * 0.12, s * 0.05, -0.3, 0.5);
        // antennae
        ctx.beginPath(); ctx.moveTo(-s * 0.2, -s * 0.7); ctx.quadraticCurveTo(-s * 0.26, -s * 0.88, -s * 0.36, -s * 0.93);
        ctx.moveTo(-s * 0.08, -s * 0.73); ctx.quadraticCurveTo(-s * 0.1, -s * 0.9, -s * 0.18, -s * 0.97);
        ctx.lineWidth = Math.max(1.4, s * 0.025); ctx.strokeStyle = K.stripe; ctx.stroke();
        ctx.fillStyle = K.stripe; ctx.beginPath(); C(ctx, -s * 0.36, -s * 0.94, s * 0.04); C(ctx, -s * 0.18, -s * 0.98, s * 0.04); ctx.fill();
        // front wing (in front, see-through)
        ctx.save(); ctx.translate(-s * 0.02, -s * 0.68); ctx.rotate(-0.35 - fl);
        flat(ctx, function (p) { El(p, 0, -s * 0.15, s * 0.15, s * 0.22); }, rgba(K.wing, 0.8), K.wingL, lw);
        ctx.strokeStyle = rgba(K.wingL, 0.7); ctx.lineWidth = lw * 0.7; ctx.beginPath(); ctx.moveTo(0, -s * 0.02); ctx.lineTo(0, -s * 0.26); ctx.stroke();
        ctx.restore();
        // face (left end)
        eye(ctx, -s * 0.24, -s * 0.5, s * 0.06, o.look, o.happy, lw); eye(ctx, -s * 0.06, -s * 0.51, s * 0.06, o.look, o.happy, lw);
        smile(ctx, -s * 0.24, -s * 0.38, -s * 0.06, -s * 0.38, s * 0.05, o.happy, lw * 1.1);
        cheek(ctx, -s * 0.31, -s * 0.4, s * 0.045); cheek(ctx, 0, -s * 0.41, s * 0.045);
      }
    },
    bird: {
      col: { b: '#78C6D2', s: '#55A6B4', l: '#357A86', belly: '#FFF3DC', beak: '#F7A24A', beakD: '#B8641E', leg: '#E08A4E' },
      sil: function (p, s) { C(p, s * 0.06, -s * 0.38, s * 0.31); C(p, -s * 0.17, -s * 0.63, s * 0.24); poly(p, sc([[0.24, -0.44], [0.5, -0.66], [0.56, -0.6], [0.52, -0.54], [0.6, -0.5], [0.32, -0.3]], s), s * 0.03); poly(p, sc([[-0.36, -0.68], [-0.54, -0.6], [-0.36, -0.52]], s), s * 0.02); C(p, -s * 0.2, -s * 0.88, s * 0.06); El(p, s * 0.02, -s * 0.05, s * 0.18, s * 0.06); },
      draw: function (ctx, s, o) {
        var K = this.col, lw = o.lw, k = s * 0.05;
        // legs
        ctx.beginPath(); ctx.moveTo(-s * 0.06, -s * 0.12); ctx.lineTo(-s * 0.07, -s * 0.01); ctx.lineTo(-s * 0.14, s * 0.0); ctx.moveTo(-s * 0.07, -s * 0.01); ctx.lineTo(-s * 0.01, s * 0.0);
        ctx.moveTo(s * 0.1, -s * 0.12); ctx.lineTo(s * 0.1, -s * 0.01); ctx.lineTo(s * 0.03, s * 0.0); ctx.moveTo(s * 0.1, -s * 0.01); ctx.lineTo(s * 0.16, s * 0.0);
        ctx.lineWidth = Math.max(1.6, s * 0.035); ctx.strokeStyle = K.leg; ctx.stroke();
        cel(ctx, function (p) { poly(p, sc([[0.24, -0.44], [0.5, -0.66], [0.56, -0.6], [0.52, -0.54], [0.6, -0.5], [0.32, -0.3]], s), s * 0.03); }, K.s, mix(K.s, K.l, 0.3), K.l, lw, k * 0.5);
        cel(ctx, function (p) { C(p, s * 0.06, -s * 0.38, s * 0.3); }, K.b, K.s, K.l, lw, k);
        flat(ctx, function (p) { El(p, -s * 0.06, -s * 0.3, s * 0.2, s * 0.19, 0.2); }, K.belly, null);
        // head + tuft
        cel(ctx, function (p) { El(p, -s * 0.2, -s * 0.86, s * 0.05, s * 0.09, -0.4); El(p, -s * 0.12, -s * 0.87, s * 0.04, s * 0.08, 0.3); }, K.b, K.s, K.l, lw, k * 0.3);
        cel(ctx, function (p) { C(p, -s * 0.17, -s * 0.63, s * 0.23); }, K.b, K.s, K.l, lw, k);
        hl(ctx, -s * 0.24, -s * 0.76, s * 0.08, s * 0.035, -0.4, 0.45);
        // wing (raised when happy)
        ctx.save(); ctx.translate(s * 0.1, -s * 0.42); ctx.rotate(o.happy ? -0.7 : 0.35);
        cel(ctx, function (p) { p.moveTo(-s * 0.12, -s * 0.04); p.quadraticCurveTo(s * 0.06, -s * 0.16, s * 0.22, -s * 0.02); p.quadraticCurveTo(s * 0.04, s * 0.14, -s * 0.12, -s * 0.04); p.closePath(); }, K.s, mix(K.s, K.l, 0.35), K.l, lw, k * 0.4);
        ctx.restore();
        // beak (open when happy)
        if (o.happy) {
          flat(ctx, function (p) { poly(p, sc([[-0.36, -0.68], [-0.55, -0.7], [-0.37, -0.6]], s), s * 0.015); }, K.beak, K.beakD, lw);
          flat(ctx, function (p) { poly(p, sc([[-0.37, -0.58], [-0.52, -0.52], [-0.36, -0.52]], s), s * 0.015); }, K.beak, K.beakD, lw);
        } else flat(ctx, function (p) { poly(p, sc([[-0.36, -0.68], [-0.55, -0.6], [-0.36, -0.53]], s), s * 0.02); }, K.beak, K.beakD, lw);
        eye(ctx, -s * 0.27, -s * 0.67, s * 0.055, o.look, o.happy, lw); eye(ctx, -s * 0.08, -s * 0.69, s * 0.05, o.look, o.happy, lw);
        cheek(ctx, -s * 0.24, -s * 0.55, s * 0.045); cheek(ctx, -s * 0.0, -s * 0.57, s * 0.04);
      }
    },
    cat: {
      col: { b: '#A7AEC6', s: '#878EAB', l: '#575E7C', white: '#F6F4FA', ear: '#F4B5C3', nose: '#EB8BA2', stripe: '#7C83A2' },
      sil: function (p, s) { El(p, s * 0.08, -s * 0.3, s * 0.31, s * 0.3); El(p, -s * 0.1, -s * 0.62, s * 0.31, s * 0.25); poly(p, sc([[-0.38, -0.68], [-0.36, -0.98], [-0.14, -0.82]], s), s * 0.03); poly(p, sc([[-0.02, -0.84], [0.14, -0.98], [0.2, -0.68]], s), s * 0.03); El(p, s * 0.44, -s * 0.36, s * 0.12, s * 0.26, 0.2); El(p, -s * 0.03, -s * 0.04, s * 0.25, s * 0.06); },
      draw: function (ctx, s, o) {
        var K = this.col, lw = o.lw, k = s * 0.05;
        // tail curling up behind
        thickLine(ctx, function (p) { p.moveTo(s * 0.28, -s * 0.1); p.quadraticCurveTo(s * 0.56, -s * 0.12, s * 0.5, -s * 0.36); p.quadraticCurveTo(s * 0.46, -s * 0.52, s * 0.38, -s * 0.56); }, s * 0.1, K.b, K.l, lw);
        cel(ctx, function (p) { El(p, s * 0.08, -s * 0.3, s * 0.3, s * 0.29); }, K.b, K.s, K.l, lw, k);
        ctx.save(); ctx.beginPath(); El(ctx, s * 0.08, -s * 0.3, s * 0.3, s * 0.29); ctx.clip();
        ctx.beginPath(); ctx.moveTo(s * 0.3, -s * 0.5); ctx.quadraticCurveTo(s * 0.24, -s * 0.42, s * 0.3, -s * 0.36); ctx.moveTo(s * 0.37, -s * 0.36); ctx.quadraticCurveTo(s * 0.29, -s * 0.28, s * 0.36, -s * 0.2);
        ctx.lineWidth = s * 0.035; ctx.strokeStyle = K.stripe; ctx.stroke(); ctx.restore();
        flat(ctx, function (p) { El(p, -s * 0.06, -s * 0.28, s * 0.14, s * 0.18); }, K.white, null);
        cel(ctx, function (p) { El(p, -s * 0.13, -s * 0.05, s * 0.1, s * 0.06); El(p, s * 0.07, -s * 0.05, s * 0.1, s * 0.06); }, K.white, '#DCD8E6', K.l, lw, k * 0.3);
        // ears + head
        cel(ctx, function (p) { poly(p, sc([[-0.37, -0.66], [-0.35, -0.97], [-0.13, -0.8]], s), s * 0.03); poly(p, sc([[-0.01, -0.82], [0.14, -0.97], [0.19, -0.66]], s), s * 0.03); }, K.b, K.s, K.l, lw, k * 0.4);
        flat(ctx, function (p) { poly(p, sc([[-0.32, -0.72], [-0.31, -0.9], [-0.19, -0.8]], s), s * 0.02); poly(p, sc([[0.04, -0.8], [0.12, -0.9], [0.15, -0.72]], s), s * 0.02); }, K.ear, null);
        cel(ctx, function (p) { El(p, -s * 0.1, -s * 0.62, s * 0.3, s * 0.24); }, K.b, K.s, K.l, lw, k);
        ctx.beginPath(); ctx.moveTo(-s * 0.14, -s * 0.84); ctx.lineTo(-s * 0.13, -s * 0.76); ctx.moveTo(-s * 0.07, -s * 0.85); ctx.lineTo(-s * 0.07, -s * 0.76); ctx.moveTo(0, -s * 0.84); ctx.lineTo(-s * 0.02, -s * 0.76);
        ctx.lineWidth = s * 0.03; ctx.strokeStyle = K.stripe; ctx.stroke();
        hl(ctx, -s * 0.24, -s * 0.72, s * 0.08, s * 0.035, -0.3, 0.4);
        flat(ctx, function (p) { El(p, -s * 0.2, -s * 0.53, s * 0.13, s * 0.085); }, K.white, null);
        eye(ctx, -s * 0.27, -s * 0.65, s * 0.058, o.look, o.happy, lw); eye(ctx, -s * 0.04, -s * 0.66, s * 0.058, o.look, o.happy, lw);
        flat(ctx, function (p) { poly(p, sc([[-0.24, -0.58], [-0.15, -0.58], [-0.195, -0.535]], s), s * 0.012); }, K.nose, null);
        if (o.happy) smile(ctx, -s * 0.27, -s * 0.5, -s * 0.12, -s * 0.5, s * 0.05, true, lw);
        else { ctx.beginPath(); ctx.moveTo(-s * 0.195, -s * 0.535); ctx.lineTo(-s * 0.195, -s * 0.505); ctx.moveTo(-s * 0.25, -s * 0.505); ctx.quadraticCurveTo(-s * 0.22, -s * 0.47, -s * 0.195, -s * 0.505); ctx.quadraticCurveTo(-s * 0.17, -s * 0.47, -s * 0.14, -s * 0.505); ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.stroke(); }
        whiskers(ctx, s, -s * 0.33, -s * 0.53, -1, lw); whiskers(ctx, s, -s * 0.06, -s * 0.54, 1, lw);
        cheek(ctx, -s * 0.33, -s * 0.56, s * 0.04); cheek(ctx, s * 0.04, -s * 0.57, s * 0.04);
      }
    },
    dog: {
      col: { b: '#DDA46C', s: '#BF8651', l: '#7E512C', ear: '#8C5A3B', earS: '#6C4329', muz: '#FBEBD3', nose: '#3E2A22', tongue: '#F0899A' },
      sil: function (p, s) { El(p, s * 0.08, -s * 0.3, s * 0.31, s * 0.3); El(p, -s * 0.1, -s * 0.63, s * 0.32, s * 0.27); El(p, -s * 0.38, -s * 0.6, s * 0.11, s * 0.2, 0.35); El(p, s * 0.24, -s * 0.6, s * 0.11, s * 0.2, -0.4); El(p, s * 0.42, -s * 0.36, s * 0.1, s * 0.16, -0.5); El(p, -s * 0.03, -s * 0.04, s * 0.25, s * 0.06); },
      draw: function (ctx, s, o) {
        var K = this.col, lw = o.lw, k = s * 0.05, wag = o.happy ? Math.sin(num(o.time) * 18) * 0.35 : 0;
        ctx.save(); ctx.translate(s * 0.3, -s * 0.2); ctx.rotate(wag);
        thickLine(ctx, function (p) { p.moveTo(0, 0); p.quadraticCurveTo(s * 0.14, -s * 0.04, s * 0.14, -s * 0.24); }, s * 0.09, K.b, K.l, lw);
        ctx.restore();
        cel(ctx, function (p) { El(p, s * 0.08, -s * 0.3, s * 0.3, s * 0.29); }, K.b, K.s, K.l, lw, k);
        flat(ctx, function (p) { El(p, -s * 0.06, -s * 0.3, s * 0.14, s * 0.17); }, K.muz, null);
        cel(ctx, function (p) { El(p, -s * 0.13, -s * 0.05, s * 0.1, s * 0.06); El(p, s * 0.07, -s * 0.05, s * 0.1, s * 0.06); }, K.muz, '#E9D3B2', K.l, lw, k * 0.3);
        cel(ctx, function (p) { El(p, -s * 0.1, -s * 0.63, s * 0.31, s * 0.26); }, K.b, K.s, K.l, lw, k);
        flat(ctx, function (p) { El(p, -s * 0.02, -s * 0.7, s * 0.085, s * 0.075, 0.2); }, K.ear, null);
        hl(ctx, -s * 0.22, -s * 0.78, s * 0.1, s * 0.035, -0.25, 0.4);
        // floppy ears
        cel(ctx, function (p) { El(p, -s * 0.39, -s * 0.6, s * 0.1, s * 0.19, 0.35); El(p, s * 0.24, -s * 0.6, s * 0.1, s * 0.19, -0.4); }, K.ear, K.earS, mix(K.earS, '#000000', 0.25), lw, k * 0.5);
        flat(ctx, function (p) { El(p, -s * 0.2, -s * 0.53, s * 0.15, s * 0.1); }, K.muz, null);
        eye(ctx, -s * 0.24, -s * 0.68, s * 0.058, o.look, o.happy, lw); eye(ctx, -s * 0.02, -s * 0.69, s * 0.058, o.look, o.happy, lw);
        flat(ctx, function (p) { El(p, -s * 0.27, -s * 0.585, s * 0.06, s * 0.045); }, K.nose, null);
        hl(ctx, -s * 0.29, -s * 0.6, s * 0.02, s * 0.012, 0, 0.8);
        if (o.happy) {
          smile(ctx, -s * 0.3, -s * 0.5, -s * 0.12, -s * 0.5, s * 0.05, true, lw);
          flat(ctx, function (p) { El(p, -s * 0.2, -s * 0.44, s * 0.05, s * 0.07); }, K.tongue, '#C45E70', lw);
        } else { ctx.beginPath(); ctx.moveTo(-s * 0.27, -s * 0.54); ctx.lineTo(-s * 0.27, -s * 0.5); ctx.moveTo(-s * 0.34, -s * 0.5); ctx.quadraticCurveTo(-s * 0.3, -s * 0.46, -s * 0.27, -s * 0.5); ctx.quadraticCurveTo(-s * 0.23, -s * 0.46, -s * 0.19, -s * 0.5); ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.stroke(); }
        cheek(ctx, -s * 0.1, -s * 0.55, s * 0.045);
      }
    },
    mouse: {
      col: { b: '#C2B2AB', s: '#A3928A', l: '#6E5D55', ear: '#F4B3BE', nose: '#EB8BA2', belly: '#F1E8E3', foot: '#F2B9C2' },
      sil: function (p, s) { El(p, s * 0.12, -s * 0.26, s * 0.33, s * 0.25); C(p, -s * 0.17, -s * 0.4, s * 0.24); poly(p, sc([[-0.3, -0.5], [-0.5, -0.34], [-0.3, -0.26]], s), s * 0.04); C(p, -s * 0.26, -s * 0.72, s * 0.19); C(p, s * 0.06, -s * 0.73, s * 0.2); El(p, s * 0.02, -s * 0.03, s * 0.24, s * 0.05); },
      silLines: function (p, s) { p.moveTo(s * 0.42, -s * 0.16); p.quadraticCurveTo(s * 0.64, -s * 0.1, s * 0.6, -s * 0.34); p.quadraticCurveTo(s * 0.57, -s * 0.48, s * 0.66, -s * 0.52); },
      silW: 0.035,
      draw: function (ctx, s, o) {
        var K = this.col, lw = o.lw, k = s * 0.05;
        thickLine(ctx, function (p) { AN.mouse.silLines(p, s); }, s * 0.035, K.foot, K.l, lw * 0.8);
        cel(ctx, function (p) { El(p, s * 0.12, -s * 0.26, s * 0.32, s * 0.24); }, K.b, K.s, K.l, lw, k);
        flat(ctx, function (p) { El(p, -s * 0.02, -s * 0.18, s * 0.16, s * 0.12); }, K.belly, null);
        cel(ctx, function (p) { El(p, -s * 0.12, -s * 0.03, s * 0.08, s * 0.04); El(p, s * 0.06, -s * 0.03, s * 0.08, s * 0.04); El(p, s * 0.26, -s * 0.03, s * 0.08, s * 0.04); }, K.foot, '#DE98A4', K.l, lw * 0.8, k * 0.2);
        // ears (big, round)
        cel(ctx, function (p) { C(p, -s * 0.26, -s * 0.72, s * 0.18); C(p, s * 0.06, -s * 0.73, s * 0.19); }, K.b, K.s, K.l, lw, k * 0.5);
        flat(ctx, function (p) { C(p, -s * 0.26, -s * 0.72, s * 0.11); C(p, s * 0.06, -s * 0.73, s * 0.12); }, K.ear, null);
        // head with a pointed snout to the left
        cel(ctx, function (p) { p.moveTo(-s * 0.06, -s * 0.62); p.bezierCurveTo(-s * 0.3, -s * 0.66, -s * 0.42, -s * 0.48, -s * 0.5, -s * 0.36); p.bezierCurveTo(-s * 0.44, -s * 0.24, -s * 0.24, -s * 0.18, -s * 0.06, -s * 0.2); p.bezierCurveTo(s * 0.12, -s * 0.24, s * 0.12, -s * 0.58, -s * 0.06, -s * 0.62); p.closePath(); }, K.b, K.s, K.l, lw, k);
        hl(ctx, -s * 0.16, -s * 0.54, s * 0.09, s * 0.035, -0.4, 0.4);
        flat(ctx, function (p) { C(p, -s * 0.49, -s * 0.36, s * 0.045); }, K.nose, mix(K.nose, '#000000', 0.25), lw * 0.8);
        eye(ctx, -s * 0.3, -s * 0.45, s * 0.05, o.look, o.happy, lw); eye(ctx, -s * 0.11, -s * 0.46, s * 0.05, o.look, o.happy, lw);
        whiskers(ctx, s, -s * 0.44, -s * 0.33, -1, lw);
        smile(ctx, -s * 0.38, -s * 0.28, -s * 0.24, -s * 0.27, s * 0.03, o.happy, lw);
        cheek(ctx, -s * 0.24, -s * 0.33, s * 0.04);
      }
    },
    snail: {
      col: { b: '#EED9B4', s: '#D6BC8E', l: '#9A7A50', shell: '#C9875A', shellS: '#A6663C', shellL: '#6E4126', spiral: '#7E4C2C', shellHl: '#E8B488' },
      sil: function (p, s) { El(p, -s * 0.02, -s * 0.09, s * 0.5, s * 0.1); El(p, -s * 0.34, -s * 0.34, s * 0.14, s * 0.27, -0.2); C(p, s * 0.12, -s * 0.44, s * 0.35); C(p, -s * 0.46, -s * 0.8, s * 0.08); C(p, -s * 0.26, -s * 0.82, s * 0.08); },
      draw: function (ctx, s, o) {
        var K = this.col, lw = o.lw, k = s * 0.05;
        // foot + neck
        cel(ctx, function (p) { p.moveTo(-s * 0.44, -s * 0.02); p.bezierCurveTo(-s * 0.52, -s * 0.04, -s * 0.5, -s * 0.2, -s * 0.36, -s * 0.2); p.lineTo(s * 0.3, -s * 0.17); p.bezierCurveTo(s * 0.44, -s * 0.16, s * 0.54, -s * 0.06, s * 0.56, -s * 0.02); p.closePath(); }, K.b, K.s, K.l, lw, k * 0.4);
        // eye stalks
        thickLine(ctx, function (p) { p.moveTo(-s * 0.38, -s * 0.5); p.lineTo(-s * 0.45, -s * 0.76); p.moveTo(-s * 0.3, -s * 0.52); p.lineTo(-s * 0.27, -s * 0.78); }, s * 0.04, K.b, K.l, lw);
        cel(ctx, function (p) { p.moveTo(-s * 0.46, -s * 0.12); p.bezierCurveTo(-s * 0.52, -s * 0.36, -s * 0.46, -s * 0.58, -s * 0.34, -s * 0.58); p.bezierCurveTo(-s * 0.2, -s * 0.58, -s * 0.18, -s * 0.36, -s * 0.16, -s * 0.14); p.closePath(); }, K.b, K.s, K.l, lw, k * 0.6);
        // shell
        var sh = function (p) { C(p, s * 0.12, -s * 0.44, s * 0.33); };
        cel(ctx, sh, K.shell, K.shellS, K.shellL, lw, k * 1.2);
        ctx.beginPath(); var cx = s * 0.12, cy = -s * 0.44, n = 70;
        for (var i = 0; i <= n; i++) { var t = i / n, a = -Math.PI * 0.5 + t * Math.PI * 4.2, r = s * (0.27 - 0.25 * t); var X = cx + Math.cos(a) * r, Y = cy + Math.sin(a) * r * 0.97; if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); }
        ctx.lineWidth = Math.max(1.6, s * 0.04); ctx.strokeStyle = K.spiral; ctx.stroke();
        hl(ctx, s * 0.0, -s * 0.62, s * 0.09, s * 0.045, -0.6, 0.45);
        // eyes on the stalk tips
        flat(ctx, function (p) { C(p, -s * 0.46, -s * 0.8, s * 0.075); C(p, -s * 0.26, -s * 0.82, s * 0.075); }, '#FFFFFF', K.l, lw);
        eye(ctx, -s * 0.47, -s * 0.8, s * 0.045, o.look, o.happy, lw); eye(ctx, -s * 0.27, -s * 0.82, s * 0.045, o.look, o.happy, lw);
        smile(ctx, -s * 0.44, -s * 0.36, -s * 0.32, -s * 0.38, s * 0.04, o.happy, lw);
        cheek(ctx, -s * 0.36, -s * 0.3, s * 0.04);
      }
    },
    rabbit: {
      col: { b: '#F8F2EA', s: '#E0D3C8', l: '#7E6C62', ear: '#F6B4C2', nose: '#EE8FA4', tooth: '#FFFFFF' },
      sil: function (p, s) { El(p, s * 0.1, -s * 0.26, s * 0.3, s * 0.26); El(p, s * 0.2, -s * 0.18, s * 0.21, s * 0.18); C(p, -s * 0.12, -s * 0.48, s * 0.22); El(p, -s * 0.21, -s * 0.78, s * 0.08, s * 0.22, -0.2); El(p, -s * 0.01, -s * 0.79, s * 0.08, s * 0.22, 0.18); C(p, s * 0.42, -s * 0.22, s * 0.1); El(p, -s * 0.06, -s * 0.04, s * 0.2, s * 0.06); },
      draw: function (ctx, s, o) {
        var K = this.col, lw = o.lw, k = s * 0.05, flop = o.happy ? 0.15 : 0;
        flat(ctx, function (p) { C(p, s * 0.42, -s * 0.22, s * 0.09); }, '#FFFFFF', K.l, lw);
        cel(ctx, function (p) { El(p, s * 0.1, -s * 0.26, s * 0.29, s * 0.25); }, K.b, K.s, K.l, lw, k);
        cel(ctx, function (p) { El(p, s * 0.2, -s * 0.17, s * 0.2, s * 0.16); }, K.b, K.s, K.l, lw, k * 0.8);
        cel(ctx, function (p) { El(p, -s * 0.08, -s * 0.04, s * 0.17, s * 0.055); El(p, s * 0.24, -s * 0.03, s * 0.12, s * 0.045); }, K.b, K.s, K.l, lw, k * 0.3);
        // ears
        ctx.save(); ctx.translate(-s * 0.18, -s * 0.6); ctx.rotate(-0.2 - flop);
        cel(ctx, function (p) { El(p, 0, -s * 0.18, s * 0.08, s * 0.21); }, K.b, K.s, K.l, lw, k * 0.4);
        flat(ctx, function (p) { El(p, 0, -s * 0.17, s * 0.04, s * 0.15); }, K.ear, null); ctx.restore();
        ctx.save(); ctx.translate(-s * 0.03, -s * 0.61); ctx.rotate(0.18 + flop);
        cel(ctx, function (p) { El(p, 0, -s * 0.18, s * 0.08, s * 0.21); }, K.b, K.s, K.l, lw, k * 0.4);
        flat(ctx, function (p) { El(p, 0, -s * 0.17, s * 0.04, s * 0.15); }, K.ear, null); ctx.restore();
        cel(ctx, function (p) { C(p, -s * 0.12, -s * 0.47, s * 0.21); }, K.b, K.s, K.l, lw, k);
        hl(ctx, -s * 0.2, -s * 0.58, s * 0.08, s * 0.035, -0.4, 0.6);
        eye(ctx, -s * 0.23, -s * 0.5, s * 0.055, o.look, o.happy, lw); eye(ctx, -s * 0.04, -s * 0.51, s * 0.055, o.look, o.happy, lw);
        flat(ctx, function (p) { El(p, -s * 0.2, -s * 0.42, s * 0.04, s * 0.03); }, K.nose, null);
        flat(ctx, function (p) { rr(p, -s * 0.225, -s * 0.37, s * 0.05, s * 0.05, s * 0.01); }, K.tooth, K.l, lw * 0.7);
        if (o.happy) smile(ctx, -s * 0.28, -s * 0.385, -s * 0.12, -s * 0.385, s * 0.04, false, lw * 1.1);
        else { ctx.beginPath(); ctx.moveTo(-s * 0.2, -s * 0.39); ctx.lineTo(-s * 0.2, -s * 0.375); ctx.moveTo(-s * 0.26, -s * 0.375); ctx.quadraticCurveTo(-s * 0.2, -s * 0.36, -s * 0.14, -s * 0.375); ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.stroke(); }
        whiskers(ctx, s, -s * 0.3, -s * 0.41, -1, lw);
        cheek(ctx, -s * 0.3, -s * 0.43, s * 0.04); cheek(ctx, -s * 0.0, -s * 0.44, s * 0.04);
      }
    }
  };
  function drawAnimal(ctx, animal, size, opt) {
    var A = AN[animal]; if (!A) return;
    opt = opt || {};
    var s = size == null ? 90 : num(size, 0); if (!(s > 2)) return;
    var hop = Math.max(0, num(opt.hop)), lw = Math.max(1.2, s * 0.022), B = Math.max(2, s * 0.045);
    var o = { happy: !!opt.happy, look: Math.max(-1, Math.min(1, num(opt.look))), lw: lw, time: opt.time == null ? nowSec() : num(opt.time) };
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (opt.alpha != null) ctx.globalAlpha *= clamp01(opt.alpha);
    // ground shadow (stays on the ground while hopping)
    var sk = 1 / (1 + hop / (s * 0.5));
    ctx.fillStyle = 'rgba(60,45,25,' + (0.24 * sk).toFixed(3) + ')'; ctx.beginPath(); El(ctx, 0, 0, s * 0.42 * sk, s * 0.07 * sk, 0); ctx.fill();
    ctx.translate(0, -hop);
    // sticker: soft edge + white border (strokes under the fill = a clean union)
    var S = shape('sil|' + animal + '|' + (Math.round(s * 4) / 4), function (p) { A.sil(p, s); });
    var L = A.silLines ? shape('silL|' + animal + '|' + (Math.round(s * 4) / 4), function (p) { A.silLines(p, s); }) : null;
    ctx.fillStyle = ctx.strokeStyle = 'rgba(70,55,40,0.28)'; ctx.lineWidth = 2 * (B + lw) + 2.5;
    strokeS(ctx, S); fillS(ctx, S);
    if (L) { ctx.lineWidth = s * A.silW + 2 * (B + lw) + 2.5; strokeS(ctx, L); }
    ctx.fillStyle = ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2 * (B + lw);
    strokeS(ctx, S); fillS(ctx, S);
    if (L) { ctx.lineWidth = s * A.silW + 2 * (B + lw); strokeS(ctx, L); }
    A.draw(ctx, s, o);
    ctx.restore();
  }

  // ================================================================ PLANTER (window flower box)
  function drawPlanter(ctx, border, opt) {
    if (!border) return;
    opt = opt || {};
    var x = num(border.x), y = num(border.y), w = num(border.w), h = num(border.h);
    if (!(w > 0 && h > 0)) return;
    var slots = border.slots || [], soilY = 0, i;
    if (slots.length) { for (i = 0; i < slots.length; i++) soilY += num(slots[i].y); soilY /= slots.length; } else soilY = y + h * 0.45;
    var bottom = Math.max(y + h, soilY + 26), top = soilY - 3, BH = bottom - top, lip = Math.max(5, BH * 0.18);
    var night = !!opt.night, P = PLANTER, r = Math.min(8, BH * 0.15);
    ctx.save(); ctx.lineJoin = 'round';
    ctx.fillStyle = 'rgba(30,35,40,0.22)'; ctx.beginPath(); rr(ctx, x + 3, top + 6, w, BH, r); ctx.fill();
    // brackets
    ctx.fillStyle = P.line;
    [x + w * 0.16, x + w * 0.84].forEach(function (bx) { ctx.beginPath(); ctx.moveTo(bx - 5, bottom - 2); ctx.lineTo(bx + 5, bottom - 2); ctx.lineTo(bx + 2, bottom + BH * 0.22); ctx.lineTo(bx - 2, bottom + BH * 0.22); ctx.closePath(); ctx.fill(); });
    // soil showing at the top
    ctx.fillStyle = P.soil; ctx.beginPath(); rr(ctx, x + 4, top - 5, w - 8, 12, 5); ctx.fill();
    ctx.fillStyle = P.soilDk; ctx.beginPath(); for (i = 0; i < Math.floor(w / 14); i++) C(ctx, x + 10 + i * 14 + hn(i, 5) * 6, top - 1 + hn(i, 6) * 3, 1.6); ctx.fill();
    // box body: planks
    var g = ctx.createLinearGradient(0, top, 0, bottom); g.addColorStop(0, P.light); g.addColorStop(0.25, P.base); g.addColorStop(1, P.shade);
    ctx.fillStyle = g; ctx.beginPath(); rr(ctx, x, top + lip * 0.5, w, BH - lip * 0.5, r); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = P.line; ctx.stroke();
    ctx.lineWidth = 1.4; ctx.strokeStyle = rgba(P.line, 0.55); ctx.beginPath();
    var nPl = Math.max(1, Math.round((BH - lip) / 16));
    for (i = 1; i < nPl; i++) { var py = top + lip + (BH - lip) * i / nPl; ctx.moveTo(x + 3, py); ctx.lineTo(x + w - 3, py); }
    for (i = 1; i < 4; i++) { var px = x + w * i / 4 + (i % 2 ? 10 : -10); ctx.moveTo(px, top + lip + 3); ctx.lineTo(px, bottom - 3); }
    ctx.stroke();
    // weathering: light flecks
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath();
    for (i = 0; i < Math.floor(w / 24); i++) El(ctx, x + 8 + hn(i, 51) * (w - 16), top + lip + 4 + hn(i, 52) * (BH - lip - 8), 6 + hn(i, 53) * 8, 1.2, 0);
    ctx.fill();
    // top rim board
    ctx.fillStyle = P.base; ctx.beginPath(); rr(ctx, x - 4, top, w + 8, lip, Math.min(4, lip / 2)); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = P.line; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x, top + 1.5, w, Math.max(1.5, lip * 0.22));
    // a little heart-shaped cut-out in the middle (garden charm, not text)
    var hx = x + w / 2, hy = top + lip + (BH - lip) * 0.5, hs = Math.min(10, (BH - lip) * 0.22);
    ctx.fillStyle = rgba(P.line, 0.6); ctx.beginPath(); ctx.moveTo(hx, hy + hs * 0.8); ctx.bezierCurveTo(hx - hs * 1.3, hy - hs * 0.1, hx - hs * 0.6, hy - hs, hx, hy - hs * 0.35); ctx.bezierCurveTo(hx + hs * 0.6, hy - hs, hx + hs * 1.3, hy - hs * 0.1, hx, hy + hs * 0.8); ctx.fill();
    if (night) { ctx.fillStyle = 'rgba(30,40,80,0.22)'; ctx.beginPath(); rr(ctx, x - 4, top - 5, w + 8, BH + 5, r); ctx.fill(); }
    ctx.restore();
  }

  // ================================================================ DROP (finger head)
  function drawDrop(ctx, size, opt) {
    opt = opt || {};
    var s = num(size, 44) || 44, c = palW(opt.hex), glow = clamp01(opt.glow), q = clamp01(opt.squash);
    var r = s / 2.9;   // bulb radius: total height = r + 1.9 r
    ctx.save(); ctx.lineJoin = 'round';
    if (opt.alpha != null) ctx.globalAlpha *= clamp01(opt.alpha);
    if (glow > 0) {
      var g = ctx.createRadialGradient(0, -r * 0.3, r * 0.4, 0, -r * 0.3, r * 2.6);
      g.addColorStop(0, rgba(mix(c.light, '#FFFFFF', 0.5), 0.8 * glow)); g.addColorStop(1, rgba(c.light, 0));
      ctx.fillStyle = g; ctx.beginPath(); C(ctx, 0, -r * 0.3, r * 2.6); ctx.fill();
    }
    ctx.translate(0, r * 0.95); ctx.scale(1 + 0.3 * q, 1 - 0.3 * q); ctx.translate(0, -r * 0.95);
    bigDrop(ctx, 0, 0, r, { base: c.base, dark: isYellow(c) ? mix(c.dark, '#6A4A00', 0.25) : c.dark, light: c.light }, Math.max(1.5, r * 0.15), Math.max(1.5, r * 0.16));
    ctx.restore();
  }

  // ================================================================ ICONS
  var glyphM = {};
  function glyphText(ctx, text, s, fill, line) {
    text = String(text == null ? '' : text); if (!text) return;
    var k = text + '|' + Math.round(s), g = glyphM[k];
    if (!g) {
      ctx.save(); ctx.font = '900 100px ' + FONT; var m = ctx.measureText(text) || {}; ctx.restore();
      var hgt = (m.actualBoundingBoxAscent != null && isFinite(m.actualBoundingBoxAscent) && m.actualBoundingBoxAscent > 1) ? m.actualBoundingBoxAscent + (m.actualBoundingBoxDescent || 0) : 72;
      var asc = m.actualBoundingBoxAscent > 1 ? m.actualBoundingBoxAscent : 72, dsc = m.actualBoundingBoxAscent > 1 ? (m.actualBoundingBoxDescent || 0) : 0;
      var wid = num(m.width, 60 * text.length) || 60 * text.length;
      var f = Math.min((s * 0.62) / hgt, (s * 0.78) / wid);
      g = glyphM[k] = { fs: 100 * f, dy: (asc - dsc) / 2 * f };
    }
    ctx.save();
    ctx.font = '900 ' + g.fs.toFixed(1) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, s * 0.07); ctx.strokeStyle = line; ctx.strokeText(text, 0, g.dy);
    ctx.fillStyle = fill; ctx.fillText(text, 0, g.dy);
    ctx.restore();
  }
  /** a round cream stepping-stone pebble the numerals / letters sit on */
  function pebble(ctx, s) {
    ctx.fillStyle = 'rgba(70,55,40,0.2)'; ctx.beginPath(); El(ctx, s * 0.02, s * 0.05, s * 0.46, s * 0.43, 0); ctx.fill();
    ctx.beginPath(); El(ctx, 0, 0, s * 0.46, s * 0.43, 0);
    var g = ctx.createRadialGradient(-s * 0.15, -s * 0.18, s * 0.05, 0, 0, s * 0.5); g.addColorStop(0, '#FFFCF4'); g.addColorStop(1, '#EFE2C6');
    ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = Math.max(2, s * 0.03); ctx.strokeStyle = '#B9A584'; ctx.stroke();
  }
  function shapeOutline(shapeName) {
    try { if (RT.Trace && RT.Trace.SHAPE_UNIT) return RT.Trace.SHAPE_UNIT(shapeName); } catch (e) { /* fall back */ }
    var pts = [];
    for (var i = 0; i < 64; i++) { var a = -Math.PI / 2 + TAU * i / 64; pts.push([0.5 * Math.cos(a), 0.5 * Math.sin(a)]); }
    return pts;
  }
  function drawShapeFill(ctx, shapeName, k, c) {
    var U = shapeOutline(shapeName);
    var S = shape('shape|' + shapeName + '|' + Math.round(k), function (p) { polyPath(p, sc(U, k)); p.closePath(); });
    ctx.save(); ctx.translate(k * 0.02, k * 0.04); ctx.fillStyle = 'rgba(60,45,30,0.2)'; fillS(ctx, S); ctx.restore();
    ctx.lineWidth = Math.max(4, k * 0.08); ctx.strokeStyle = c.dark; strokeS(ctx, S);
    ctx.fillStyle = c.base; fillS(ctx, S);
    ctx.save(); clipS(ctx, S);
    var hg = ctx.createRadialGradient(-k * 0.2, -k * 0.22, 0, -k * 0.2, -k * 0.22, k * 0.42);
    hg.addColorStop(0, 'rgba(255,255,255,0.55)'); hg.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = hg; ctx.fillRect(-k, -k, 2 * k, 2 * k);
    ctx.restore();
  }
  function flowerCluster(ctx, n, s, col) {
    n = Math.max(0, Math.min(20, n | 0)); if (!n) return;
    var per = n <= 3 ? n : n === 4 ? 2 : n <= 6 ? 3 : n <= 8 ? 4 : 5, rows = Math.ceil(n / per);
    var gap = s * 0.9 / Math.max(per, rows, 2), fr = Math.min(gap * 0.5, s * 0.22);
    var c = pal(col) || pal('red');
    for (var d = 0; d < n; d++) {
      var row = Math.floor(d / per), inRow = Math.min(per, n - row * per), cl = d - row * per;
      ctx.save(); ctx.translate((cl - (inRow - 1) / 2) * gap, (row - (rows - 1) / 2) * gap);
      flowerHead(ctx, c, fr, 1, false, Math.max(1, fr * 0.08)); ctx.restore();
    }
  }
  function drawIcon(ctx, thing, size) {
    if (!thing || typeof thing !== 'object') return;
    var s = num(size, 100) || 100, c;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    switch (thing.kind) {
      case 'color': case 'blob': case 'flower':   // a big flower head of the colour
        flowerHead(ctx, pal(thing.color || thing.hex) || pal('red'), s * 0.44, 1, false, Math.max(1.5, s * 0.025));
        break;
      case 'drop': ctx.translate(0, s * 0.12); drawDrop(ctx, s * 0.8, { hex: thing.color || null }); break;
      case 'shape':
        c = pal(thing.color) || pal('water');
        drawShapeFill(ctx, thing.shape || 'circle', s * 0.78, c);
        break;
      case 'size': {
        var small = thing.size === 'small', k = small ? 0.5 : 0.92;
        ctx.translate(0, small ? s * 0.2 : 0);
        if (thing.animal && AN[thing.animal]) { ctx.translate(0, s * k * 0.46); drawAnimal(ctx, thing.animal, s * k * 0.9, { time: 0 }); }
        else if (thing.shape) drawShapeFill(ctx, thing.shape, s * k * 0.84, pal(thing.color) || pal('water'));
        else { ctx.translate(0, s * k * 0.44); drawFlower(ctx, thing.color || 'pink', s * k * 0.9, { stem: 0.32 }); }
        break;
      }
      case 'number': pebble(ctx, s); glyphText(ctx, thing.n != null ? thing.n : thing.value, s * 0.92, WATER.base, WATER.dark); break;
      case 'letter': pebble(ctx, s); glyphText(ctx, thing.text != null ? thing.text : thing.letter, s * 0.92, '#4CA36A', '#2A6B40'); break;
      case 'animal': ctx.translate(0, s * 0.42); drawAnimal(ctx, thing.animal, s * 0.84, { time: 0 }); break;
      case 'flowers': case 'dots': flowerCluster(ctx, thing.n, s, thing.color || 'red'); break;
      case 'sum': {
        var a = Math.max(0, thing.a | 0), b = Math.max(0, thing.b | 0), op = thing.op === '-' || thing.op === '−' ? '−' : '+';
        if (op === '+' && a + b <= 10 && a <= 5 && b <= 5) {
          ctx.save(); ctx.translate(-s * 0.27, 0); flowerCluster(ctx, a, s * 0.46, thing.colorA || 'red'); ctx.restore();
          ctx.save(); ctx.translate(s * 0.27, 0); flowerCluster(ctx, b, s * 0.46, thing.colorB || 'blue'); ctx.restore();
          ctx.lineWidth = Math.max(4, s * 0.06); ctx.strokeStyle = '#5A4632'; ctx.beginPath(); ctx.moveTo(-s * 0.07, 0); ctx.lineTo(s * 0.07, 0); ctx.moveTo(0, -s * 0.07); ctx.lineTo(0, s * 0.07); ctx.stroke();
        } else { pebble(ctx, s); glyphText(ctx, a + op + b, s * 0.9, WATER.base, WATER.dark); }
        break;
      }
      case 'word': {
        var an = thing.animal || (AN[thing.word] ? thing.word : null);
        if (an) { ctx.translate(0, s * 0.42); drawAnimal(ctx, an, s * 0.84, { time: 0 }); }
        else { pebble(ctx, s); glyphText(ctx, thing.word || thing.text || '', s * 0.9, '#4CA36A', '#2A6B40'); }
        break;
      }
      default: break;
    }
    ctx.restore();
  }

  // ================================================================ GHOST HAND (the bakery's, teal raincoat cuff)
  function drawGhostHand(ctx, size, press) {
    var s = num(size, 90) || 90, F = '#FFF4E4', L = '#B9835A', SH = '#F1D6B8', EDGE = '#5A3A28';
    var pr = clamp01(press);
    ctx.save();
    if (pr > 0.4) {
      var q = (pr - 0.4) / 0.6;
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * q).toFixed(3) + ')'; ctx.lineWidth = s * 0.035;
      ctx.beginPath(); C(ctx, 0, 0, s * (0.1 + 0.14 * q)); ctx.stroke();
      ctx.strokeStyle = 'rgba(79,179,232,' + (0.7 * q).toFixed(3) + ')'; ctx.lineWidth = s * 0.02;
      ctx.beginPath(); C(ctx, 0, 0, s * (0.16 + 0.16 * q)); ctx.stroke();
    }
    ctx.translate(0, s * 0.06 * (1 - pr));
    var ks = 1 - 0.04 * pr; ctx.scale(ks, ks);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    function hand() {
      ctx.beginPath();
      rr(ctx, -s * 0.085, 0, s * 0.17, s * 0.52, s * 0.085);
      rr(ctx, -s * 0.26, s * 0.36, s * 0.47, s * 0.42, s * 0.14);
      ctx.moveTo(-s * 0.2, s * 0.5);
      ctx.ellipse(-s * 0.27, s * 0.46, s * 0.07, s * 0.15, -0.6, 0, TAU);
    }
    ctx.globalAlpha *= 0.95;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
    hand(); ctx.lineWidth = s * 0.07 + 6; ctx.strokeStyle = EDGE; ctx.stroke();
    ctx.restore();
    hand(); ctx.lineWidth = s * 0.07; ctx.strokeStyle = L; ctx.stroke();
    hand(); ctx.fillStyle = F; ctx.fill();
    ctx.strokeStyle = SH; ctx.lineWidth = s * 0.03;
    ctx.beginPath(); ctx.moveTo(0, s * 0.5); ctx.lineTo(s * 0.18, s * 0.5); ctx.moveTo(0, s * 0.62); ctx.lineTo(s * 0.18, s * 0.62); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath(); ctx.ellipse(-s * 0.03, s * 0.12, s * 0.025, s * 0.07, 0, 0, TAU); ctx.fill();
    // cuff: Bibi's teal raincoat with a cream stripe
    ctx.fillStyle = '#4E9A9A'; ctx.strokeStyle = '#367474'; ctx.lineWidth = s * 0.04;
    ctx.beginPath(); rr(ctx, -s * 0.24, s * 0.76, s * 0.44, s * 0.14, s * 0.05); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 3; ctx.strokeStyle = EDGE; ctx.stroke();
    ctx.fillStyle = '#FFF1C2'; ctx.fillRect(-s * 0.2, s * 0.81, s * 0.36, s * 0.035);
    ctx.restore();
  }

  RT.GardenArt = {
    drawBed: drawBed, drawGuide: drawGuide, drawWater: drawWater, drawSprout: drawSprout, drawFlower: drawFlower,
    drawBud: drawBud, drawPond: drawPond, drawAnimal: drawAnimal, drawPlanter: drawPlanter, drawDrop: drawDrop,
    drawIcon: drawIcon, drawGhostHand: drawGhostHand,
    pal: pal, hexOf: hexOf, shapeOutline: shapeOutline, arcLengths: arcLengths, clearCache: clearCache,
    PALETTE: FALLBACK_PALETTE, COLORS: COLORS, WATER: WATER, SOIL: SOIL, WOOD: WOOD, PLANTER: PLANTER, FONT: FONT,
    ANIMALS: ANIMALS, SHAPES: SHAPES, MOODS: MOODS,
    ANIMAL_COLORS: (function () { var o = {}; for (var k in AN) o[k] = AN[k].col; return o; })()
  };
})(typeof window !== 'undefined' ? (window.RT = window.RT || {}) : (global.RT = global.RT || {}));
