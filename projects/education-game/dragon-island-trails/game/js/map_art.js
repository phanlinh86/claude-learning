/* Bon's Treasure Trails — DT.MapArt (character artist B), DESIGN §0.1 / §0.3 (+ baseline §4.2 API). Everything is drawn
 * by code on a 2D canvas at the CURRENT transform. Node-safe at load (no DOM; Path2D is used lazily when it exists, else
 * paths are rebuilt on the context). Colours: a palette key ('red', 'blue', …, read from DT.PALETTE when present), any
 * '#RRGGBB', or null (neutral: map-brown route dashes, gold sparkle trail / spark / coins).
 * Same function names / signatures as the forked DT.GardenArt, re-skinned for a pirate island:
 *
 *   drawBed(ctx, box, opt)                 SCREEN px. box = layout.bed {x, y, w, h} = the play area of the parchment
 *        treasure map; the torn paper edge reaches ≤ 0.75 × opt.frame (default 18) OUTSIDE it, 4 shells / pebbles hold the
 *        corners. opt {mood 'sunny'|'breezy'|'rain'|'rainbow' (old names morning/noon/sunset/night are mapped), glow 0..1
 *        (warm gold edge glow), frame, time, wind 0..1 (breezy: how far the top-right corner lifts, default 0.7)}
 *   drawGuide(ctx, path, state, opt)       PICTURE px. state = DT.Trace state {stroke, done, complete} or a number (arc
 *        length done). The REMAINING route as rounded pirate-map dashes every ≈ 29 px along the travel direction; the head
 *        = a big glowing gold star-coin (r ≈ 20, white catch-light; on colour routes a ring of the route colour) with a
 *        pulsing ring + a direction chevron; multi-stroke glyphs: numbered badges at each later stroke's start.
 *        opt {hex (route colour; null = map brown #8A5A34), dark, pulse 0..1, glow 0..1 (hint halo), alpha, dim 0..1,
 *        start (default true), time, screenScale (CSS px per picture px), dpr}. Dashes stay ≥ 10 CSS px thick and the
 *        start coin ≥ 40 CSS px across at any bed scale.
 *   drawWater(ctx, pts, width, opt)        PICTURE px. The sparkle trail: dark edge + body (hex, or gold #F7B733) + cream
 *        core (3 strokes / polyline), twinkling 4-point glints drifting forward with opt.time, a glow at the head.
 *        opt {hex, wet 0..1 (glint brightness), time, alpha}
 *   drawSprout(ctx, size, grow, opt)       a twinkle: a 4-point sparkle star popping (grow 0..~1.2). origin = the BASE
 *        point (the star floats ≈ 0.45 size above it). opt {rot, hex (→ a tiny gold coin instead), alpha}
 *   drawFlower(ctx, hex, size, opt)        a GOLD COIN (count coins / flyer fallback). origin = bottom-centre; coin
 *        diameter ≈ 0.6 size × opt.head. opt {open 0..1+ (pop scale, overshoot ok), sway (rad), stem (lift, default
 *        0.4 → ≈ 0.1 size), head, alpha, spin 0..1, gem bool (a tiny gem of hex in the centre)}. hex is otherwise ignored.
 *   drawCoin(ctx, size, opt)               a gold coin centred on the origin, size = diameter. opt {spin 0..1 (turns
 *        about the vertical axis), shine 0..1 (a glint sweeping across), hex (tiny centre gem), alpha}
 *   drawBud(ctx, hex, size, open, opt)     the colour goal: a pirate flag on a tiny sand island. origin = island
 *        bottom-centre; open 0 = flag furled on a short pole, 1 = pole shot up + the flag (hex, white star emblem) waving.
 *        opt {time, wind 0..1, sway (rad), stem (pole length factor, default 0.62 → total ≈ 1.1 size), alpha}
 *   drawFlag(ctx, hex, size, opt)          = drawBud with opt.open (default 1).
 *   drawPond(ctx, pts, fill, opt)          PICTURE px. A shape island: the closed outline fills with turquoise lagoon
 *        water from the bottom up, a sand rim, foam + ripple highlight; a tiny palm pops in the middle over fill 0.9 → 1.
 *        opt {time, alpha, palm 0..1 (overrides the palm pop)}
 *   drawAnimal(ctx, animal, size, opt)     origin = BOTTOM-CENTRE, facing LEFT, size = sticker height (≈ 90 px), white
 *        sticker border ≈ 4 px. animal ∈ ANIMALS. opt {happy, hop (px up), look −1..1, time, alpha}
 *   drawPlanter(ctx, border, opt)          SCREEN px. The lantern rope: border {x, y, w, h, size, slots[{x, y}]} — two
 *        little wooden posts, a rope festooned between them and an UNLIT paper lantern at every slot (lantern bottom ON the
 *        slot point, rope at slot.y − size). opt {time, wind 0..1, skip: [slot indexes not to draw (lit ones)]}
 *   drawLantern(ctx, hex, size, opt)       one paper lantern, origin = BOTTOM-CENTRE (tassel end), it hangs from
 *        (0, −size). opt {lit 0..1 (warm inner glow tinted hex; hex null = warm gold), sway (rad, about the hang point),
 *        alpha}. lanternSway(i, time, wind) = the sway drawPlanter uses for slot i (use it for lit ones too).
 *   drawDrop(ctx, size, opt)               the glowing gold spark at the trail end. origin = centre. opt {glow 0..1,
 *        squash 0..1, ang (rad, squash axis), hex (route colour ring), time, alpha}
 *   drawComet(ctx, hex, size, opt)         a sparkle comet (flyer): head at the origin, tail pointing away from
 *        opt.ang (travel direction, rad). opt {time, alpha}
 *   drawIcon(ctx, thing, size)             Talk-time picture centred on the origin in a size × size box. kinds:
 *        color{color} (a waving flag; alias blob / flower / flag) · shape{shape, color?} · size{size, shape?, animal?} ·
 *        number{n} · letter{text|letter} · animal{animal} · flowers{n} (alias dots / coins: a coin cluster) ·
 *        sum{a, b, op} · word{word, animal?} · drop{color} (the spark)
 *   drawGhostHand(ctx, size, press)        pointing hand, origin = fingertip (finger points UP), press 0..1
 *   Helpers: pal(c), hexOf(c), shapeOutline(shape), arcLengths(stroke), clearCache(), lanternSway(i, t, wind),
 *            GOLD, MAP, ROUTE, LAGOON, WATER (= LAGOON), SAND, PALETTE, COLORS, ANIMALS, SHAPES, MOODS, FONT, ANIMAL_COLORS.
 */
(function (DT) {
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
  var GOLD = { base: '#F7B733', dark: '#C4841A', light: '#FFE59A', line: '#8E5A10', cream: '#FFF4D2' };
  var ROUTE = { base: '#8A5A34', dark: '#5E3A1E', light: '#C99D6E' };
  var MAP = { base: '#F4E7C6', light: '#FBF4E0', stain: '#E6D3A8', burn: '#CDAE78', burnDk: '#A8834E', wash: '#CFE6E8', washDk: '#8FBEC6', under: '#E6D2A4' };
  var LAGOON = { base: '#3FBFCB', dark: '#1F8A9C', light: '#A9E8EC', deep: '#2AA3B5' };
  var SAND = { base: '#F0D49C', dark: '#C9A266', light: '#FBEAC4' };
  var WOOD = { base: '#A9784A', shade: '#80562F', light: '#C99A6A', line: '#5A3A1E' };
  var ROPE = { base: '#CFA86C', dark: '#7A5430', light: '#EBD3A0' };
  var PAPER = { base: '#EFE3C8', shade: '#D9C59C', line: '#A8875A' };
  var FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", system-ui, sans-serif';
  var ANIMALS = ['parrot', 'monkey', 'seal', 'dolphin', 'turtle', 'octopus', 'whale', 'pelican'];
  var SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval'];
  var MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
  var MOOD_ALIAS = { morning: 'sunny', noon: 'rain', sunset: 'rainbow', night: 'rain' };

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
  function backOut(t) { t = clamp01(t); var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
  function pal(c) {
    if (!c) return null;
    if (c === 'water' || c === 'lagoon') return { base: LAGOON.base, dark: LAGOON.dark, light: LAGOON.light };
    if (c === 'gold') return { base: GOLD.base, dark: GOLD.dark, light: GOLD.light };
    if (c === 'route' || c === 'map') return { base: ROUTE.base, dark: ROUTE.dark, light: ROUTE.light };
    var P = DT.PALETTE || FALLBACK_PALETTE, p = (P && P[c]) || FALLBACK_PALETTE[c];
    if (p && typeof p === 'object' && p.base) return { base: p.base, dark: p.dark || mix(p.base, '#000000', 0.35), light: p.light || mix(p.base, '#FFFFFF', 0.45) };
    if (typeof c === 'string' && /^#[0-9A-Fa-f]{6}$/.test(c)) {
      for (var k in FALLBACK_PALETTE) if (FALLBACK_PALETTE[k].base.toUpperCase() === c.toUpperCase()) return pal(k);
      if (c.toUpperCase() === GOLD.base) return pal('gold');
      return { base: c, dark: mix(c, '#000000', 0.32), light: mix(c, '#FFFFFF', 0.5) };
    }
    return null;
  }
  function hexOf(c) { var p = pal(c); return p ? p.base : null; }
  function isYellow(c) { return c && c.base && (c.base.toUpperCase() === FALLBACK_PALETTE.yellow.base || c.base.toUpperCase() === GOLD.base); }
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
  /** n-point star (outer R, inner r) centred at x, y, first tip at angle rot; corners softly rounded */
  function starPath(p, x, y, R, r, n, rot, round) {
    n = n || 5; rot = rot == null ? -Math.PI / 2 : rot;
    var v = [];
    for (var i = 0; i < n * 2; i++) { var a = rot + i * Math.PI / n, d = i % 2 ? r : R; v.push([x + Math.cos(a) * d, y + Math.sin(a) * d]); }
    if (round) poly(p, v, round); else { p.moveTo(v[0][0], v[0][1]); for (i = 1; i < v.length; i++) p.lineTo(v[i][0], v[i][1]); p.closePath(); }
  }
  /** a 4-point twinkle (concave sides) */
  function star4(p, x, y, r, rot, k) {
    k = k == null ? 0.22 : k; rot = rot || 0;
    var pts = [], i;
    for (i = 0; i < 4; i++) { var a = rot - Math.PI / 2 + i * Math.PI / 2; pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); }
    p.moveTo(pts[0][0], pts[0][1]);
    for (i = 0; i < 4; i++) {
      var b = pts[(i + 1) % 4], am = rot - Math.PI / 2 + (i + 0.5) * Math.PI / 2;
      p.quadraticCurveTo(x + Math.cos(am) * r * k, y + Math.sin(am) * r * k, b[0], b[1]);
    }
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
  var tornCache = {};
  function clearCache() { cache = {}; cacheN = 0; glyphM = {}; tornCache = {}; if (typeof WeakMap !== 'undefined') { polyCache = new WeakMap(); arcOf = new WeakMap(); } }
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
  /** direction of travel around s, smoothed over ±w px */
  function dirAt(pts, L, s, w) {
    var a = at(pts, L, s - w), b = at(pts, L, s + w), dx = b.x - a.x, dy = b.y - a.y;
    return dx * dx + dy * dy > 1e-6 ? Math.atan2(dy, dx) : at(pts, L, s).ang;
  }

  // ================================================================ BED = the parchment treasure map
  var WEATHER = {
    sunny:   { tint: null, k: 0 },
    breezy:  { tint: '#E4EEEA', k: 0.05, lift: true },
    rain:    { tint: '#8D9AA5', k: 0.075, rain: true },
    rainbow: { tint: '#FFE9CC', k: 0.06 }
  };
  /** torn paper outline points (clockwise from the top-left), optionally with the top-right corner folded at size c */
  function tornPts(X, Y, W, H, m, c) {
    var key = [Math.round(X), Math.round(Y), Math.round(W), Math.round(H), Math.round(m * 10), Math.round(c)].join('|');
    if (tornCache[key]) return tornCache[key];
    var out = [], step = Math.max(9, Math.min(18, (W + H) / 90)), i = 0, j = m * 0.55;
    function side(x0, y0, x1, y1, nx, ny, sd) {
      var L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(L / step));
      for (var k = 0; k < n; k++) {
        var t = k / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, h1 = hn(i, 11 + sd), h2 = hn(i, 17 + sd);
        var d = j * (0.25 + 0.75 * h1);
        if (h2 > 0.9) d += j * 0.9;   // an occasional bigger nick in the paper
        if (k === 0) d = j * 0.6;      // corners slightly rounded off
        out.push([x + nx * d, y + ny * d]); i++;
      }
    }
    side(X, Y, X + W, Y, 0, 1, 0); side(X + W, Y, X + W, Y + H, -1, 0, 1);
    side(X + W, Y + H, X, Y + H, 0, -1, 2); side(X, Y + H, X, Y, 1, 0, 3);
    if (c > 0) {   // cut the top-right corner along the fold line x' + y' = c (x' from the right edge, y' from the top)
      var A = [X + W - c, Y + j * 0.4], B = [X + W - j * 0.4, Y + c], cut = [], done = false;
      for (var q = 0; q < out.length; q++) {
        var pp = out[q], inCorner = (X + W - pp[0]) + (pp[1] - Y) < c;
        if (inCorner) { if (!done) { cut.push(A, B); done = true; } continue; }
        cut.push(pp);
      }
      out = cut;
    }
    tornCache[key] = out;
    return out;
  }
  function shell(ctx, kind, x, y, r, rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0);
    ctx.fillStyle = 'rgba(80,60,30,0.25)'; ctx.beginPath(); El(ctx, r * 0.12, r * 0.28, r * 1.02, r * 0.78, 0); ctx.fill();
    var lw = Math.max(1.2, r * 0.13), i;
    if (kind === 0) {           // scallop shell (peach)
      var fan = function (p) {
        p.moveTo(-r * 0.32, r * 0.62);
        for (i = 0; i <= 6; i++) { var a = Math.PI * (1.12 + i * 0.76 / 6), a2 = Math.PI * (1.12 + (i + 0.5) * 0.76 / 6); if (i < 6) p.quadraticCurveTo(Math.cos(a2) * r * 1.22, r * 0.5 + Math.sin(a2) * r * 1.22, Math.cos(a + Math.PI * 0.76 / 6) * r * 1.05, r * 0.5 + Math.sin(a + Math.PI * 0.76 / 6) * r * 1.05); else p.lineTo(Math.cos(a) * r * 1.05, r * 0.5 + Math.sin(a) * r * 1.05); }
        p.lineTo(r * 0.32, r * 0.62); p.closePath();
      };
      ctx.beginPath(); fan(ctx); ctx.fillStyle = '#F4C3A4'; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = '#B8704A'; ctx.stroke();
      ctx.beginPath(); for (i = 1; i < 6; i++) { var aa = Math.PI * (1.12 + i * 0.76 / 6); ctx.moveTo(0, r * 0.55); ctx.lineTo(Math.cos(aa) * r * 0.95, r * 0.5 + Math.sin(aa) * r * 0.95); }
      ctx.lineWidth = lw * 0.6; ctx.strokeStyle = 'rgba(184,112,74,0.7)'; ctx.stroke();
      ctx.beginPath(); rr(ctx, -r * 0.36, r * 0.5, r * 0.72, r * 0.24, r * 0.08); ctx.fillStyle = '#E9AE8A'; ctx.fill(); ctx.lineWidth = lw * 0.8; ctx.strokeStyle = '#B8704A'; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); El(ctx, -r * 0.35, -r * 0.2, r * 0.18, r * 0.1, -0.6); ctx.fill();
    } else if (kind === 2) {    // spiral sea snail shell (cream)
      ctx.beginPath(); El(ctx, 0, 0, r * 0.95, r * 0.75, 0.3); ctx.fillStyle = '#F3E2C4'; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = '#A9875A'; ctx.stroke();
      ctx.beginPath();
      for (i = 0; i <= 40; i++) { var t = i / 40, a3 = t * Math.PI * 3.4, rad = r * (0.7 - 0.62 * t); var X = Math.cos(a3) * rad * 1.1, Y = Math.sin(a3) * rad * 0.85; if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); }
      ctx.lineWidth = lw * 0.8; ctx.strokeStyle = '#C49A62'; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); El(ctx, -r * 0.4, -r * 0.35, r * 0.2, r * 0.1, -0.5); ctx.fill();
    } else {                    // smooth pebbles (grey / sandstone)
      var base = kind === 1 ? '#AEB8BB' : '#CDB89C', dk = kind === 1 ? '#77858A' : '#9A8264';
      ctx.beginPath(); El(ctx, 0, 0, r, r * 0.74, 0.2); ctx.fillStyle = base; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = dk; ctx.stroke();
      ctx.fillStyle = rgba(dk, 0.35); ctx.beginPath(); El(ctx, r * 0.2, r * 0.25, r * 0.6, r * 0.35, 0.2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); El(ctx, -r * 0.35, -r * 0.3, r * 0.3, r * 0.15, -0.3); ctx.fill();
    }
    ctx.restore();
  }
  function compass(ctx, x, y, R, a) {
    ctx.save(); ctx.translate(x, y); ctx.globalAlpha *= a;
    ctx.lineWidth = Math.max(1, R * 0.05); ctx.strokeStyle = ROUTE.base;
    ctx.beginPath(); C(ctx, 0, 0, R * 0.78); ctx.stroke();
    ctx.lineWidth = Math.max(0.8, R * 0.03); ctx.beginPath(); C(ctx, 0, 0, R * 0.68); ctx.stroke();
    for (var i = 0; i < 8; i++) {   // 4 long + 4 short points, half dark / half light (a classic rose, no letters)
      var a0 = -Math.PI / 2 + i * Math.PI / 4, L = i % 2 ? R * 0.62 : R, wd = i % 2 ? R * 0.12 : R * 0.17;
      var tx = Math.cos(a0) * L, ty = Math.sin(a0) * L, lx = Math.cos(a0 - Math.PI / 2) * wd, ly = Math.sin(a0 - Math.PI / 2) * wd;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(tx, ty); ctx.lineTo(lx, ly); ctx.closePath(); ctx.fillStyle = i % 2 ? ROUTE.light : ROUTE.base; ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(tx, ty); ctx.lineTo(-lx, -ly); ctx.closePath(); ctx.fillStyle = i % 2 ? '#E9D3AA' : ROUTE.light; ctx.fill();
    }
    ctx.fillStyle = GOLD.base; ctx.beginPath(); C(ctx, 0, 0, R * 0.12); ctx.fill(); ctx.lineWidth = Math.max(0.8, R * 0.04); ctx.strokeStyle = ROUTE.dark; ctx.stroke();
    ctx.restore();
  }
  function waves(ctx, x, y, w, n, col, lw) {   // a few little "‿‿‿" sea lines
    ctx.beginPath();
    for (var k = 0; k < n; k++) {
      var yy = y + k * w * 0.32, xx = x + (k % 2) * w * 0.25, seg = w / 3;
      ctx.moveTo(xx, yy);
      for (var q = 0; q < 3; q++) ctx.quadraticCurveTo(xx + seg * (q + 0.5), yy + (q % 2 ? -1 : 1) * seg * 0.28, xx + seg * (q + 1), yy);
    }
    ctx.lineWidth = lw; ctx.strokeStyle = col; ctx.stroke();
  }
  function drawBed(ctx, box, opt) {
    if (!box) return;
    opt = opt || {};
    var x = num(box.x), y = num(box.y), w = num(box.w), h = num(box.h);
    if (!(w > 0 && h > 0)) return;
    var mood = WEATHER[opt.mood] ? opt.mood : (MOOD_ALIAS[opt.mood] || (opt.night ? 'rain' : 'sunny'));
    var M = WEATHER[mood], time = opt.time == null ? nowSec() : num(opt.time), i;
    var F = Math.max(6, Math.min(num(opt.frame, 18) || 18, Math.min(w, h) * 0.07)), m = F * 0.75;
    var X = x - m, Y = y - m, WW = w + 2 * m, HH = h + 2 * m, mn = Math.min(w, h);
    var fold = M.lift ? Math.min(WW, HH) * 0.14 : 0;
    var wind = opt.wind == null ? 0.7 : clamp01(opt.wind);
    var lift = M.lift ? wind * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 2.3) * Math.sin(time * 0.9 + 1))) : 0;
    var P = tornPts(X, Y, WW, HH, m, fold);
    var S = shape('torn|' + P.length + '|' + Math.round(X) + '|' + Math.round(Y) + '|' + Math.round(WW) + '|' + Math.round(HH) + '|' + Math.round(fold) + '|' + Math.round(m * 10), function (p) { polyPath(p, P); p.closePath(); });
    var tint = function (c, k) { return M.tint ? mix(c, M.tint, M.k * (k == null ? 1 : k)) : c; };
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // shadow on the sand
    ctx.save(); ctx.translate(2, Math.max(4, m * 0.5)); ctx.fillStyle = 'rgba(90,60,20,0.2)'; fillS(ctx, S); ctx.restore();
    ctx.save(); ctx.translate(1, Math.max(2, m * 0.22)); ctx.fillStyle = 'rgba(90,60,20,0.16)'; fillS(ctx, S); ctx.restore();
    // finish glow (warm gold edge)
    var glow = clamp01(opt.glow);
    if (glow > 0) {
      var pu = 0.65 + 0.35 * Math.sin(time * 5);
      ctx.lineWidth = 20; ctx.strokeStyle = 'rgba(255,205,90,' + (0.5 * glow * pu).toFixed(3) + ')'; strokeS(ctx, S);
      ctx.lineWidth = 9; ctx.strokeStyle = 'rgba(255,240,180,' + (0.75 * glow).toFixed(3) + ')'; strokeS(ctx, S);
    }
    // paper
    var base = tint(MAP.base), light = tint(MAP.light, 0.8);
    var g = ctx.createRadialGradient(x + w * 0.45, y + h * 0.42, mn * 0.12, x + w * 0.5, y + h * 0.5, Math.max(w, h) * 0.72);
    g.addColorStop(0, light); g.addColorStop(0.6, base); g.addColorStop(1, mix(base, MAP.stain, 0.55));
    ctx.fillStyle = g; fillS(ctx, S);
    ctx.save(); clipS(ctx, S);
    // sea wash in two corners (top-right, bottom-left) with little wave lines
    [[X + WW, Y, 1], [X, Y + HH, -1]].forEach(function (q, k) {
      var rg = ctx.createRadialGradient(q[0], q[1], 0, q[0], q[1], mn * 0.42);
      rg.addColorStop(0, rgba(tint(MAP.wash), 0.95)); rg.addColorStop(0.55, rgba(tint(MAP.wash), 0.55)); rg.addColorStop(1, rgba(MAP.wash, 0));
      ctx.fillStyle = rg; ctx.fillRect(q[0] - mn * 0.45, q[1] - mn * 0.45, mn * 0.9, mn * 0.9);
      var ww = mn * 0.09, wx = k ? X + mn * 0.07 : X + WW - mn * 0.24, wy = k ? Y + HH - mn * 0.2 : Y + mn * 0.07 + (fold ? fold * 0.6 : 0);
      waves(ctx, wx, wy, ww, 3, rgba(MAP.washDk, 0.75), Math.max(1, mn * 0.006));
    });
    // stains + paper fibres
    ctx.fillStyle = rgba(MAP.stain, 0.42); ctx.beginPath();
    for (i = 0; i < 6; i++) El(ctx, X + (0.1 + hn(i, 61) * 0.8) * WW, Y + (0.1 + hn(i, 62) * 0.8) * HH, mn * (0.05 + hn(i, 63) * 0.07), mn * (0.035 + hn(i, 64) * 0.05), hn(i, 65) * 3);
    ctx.fill();
    ctx.fillStyle = rgba(MAP.stain, 0.6); ctx.beginPath();
    var nf = Math.min(140, Math.round(w * h / 2600));
    for (i = 0; i < nf; i++) El(ctx, X + hn(i, 71) * WW, Y + hn(i, 72) * HH, 1 + hn(i, 73) * 2.2, 0.6, hn(i, 74) * 3);
    ctx.fill();
    // compass rose (top-left, faint) — no letters
    compass(ctx, x + mn * 0.1, y + mn * 0.11, mn * 0.085, 0.6);
    // weather
    if (mood === 'sunny' || mood === 'rainbow') {
      var sg = ctx.createLinearGradient(X, Y, X + WW * 0.6, Y + HH * 0.6);
      sg.addColorStop(0, mood === 'sunny' ? 'rgba(255,246,210,0.35)' : 'rgba(255,226,190,0.32)'); sg.addColorStop(1, 'rgba(255,246,210,0)');
      ctx.fillStyle = sg; ctx.fillRect(X, Y, WW, HH);
    }
    if (mood === 'rainbow') {
      var rbx = X + mn * 0.2, rby = Y + HH - mn * 0.06, rbr = mn * 0.13, cols = ['#F2A0A0', '#F6C48E', '#F4E08E', '#A9DCA6', '#9CC6EE', '#C3AEE6'];
      ctx.lineWidth = rbr * 0.09; ctx.lineCap = 'butt';
      cols.forEach(function (cc, q) { ctx.strokeStyle = rgba(cc, 0.75); ctx.beginPath(); ctx.arc(rbx, rby, rbr - q * rbr * 0.09, Math.PI, TAU); ctx.stroke(); });
      ctx.lineCap = 'round';
    }
    if (M.rain) {   // rain spots: little wet circles that come and go
      var rv = ctx.createLinearGradient(0, Y, 0, Y + HH); rv.addColorStop(0, 'rgba(120,135,150,0.07)'); rv.addColorStop(1, 'rgba(120,135,150,0)');
      ctx.fillStyle = rv; ctx.fillRect(X, Y, WW, HH);
      for (i = 0; i < 26; i++) {
        var a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 0.9 + i * 2.1)), rx = X + (0.04 + hn(i, 81) * 0.92) * WW, ry = Y + (0.04 + hn(i, 82) * 0.92) * HH, r = 3 + hn(i, 83) * 5;
        ctx.fillStyle = 'rgba(150,120,80,' + (0.26 * a).toFixed(3) + ')'; ctx.beginPath(); El(ctx, rx, ry, r * 1.1, r, 0); ctx.fill();
        ctx.lineWidth = Math.max(0.8, r * 0.2); ctx.strokeStyle = 'rgba(130,100,65,' + (0.3 * a).toFixed(3) + ')'; ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,' + (0.5 * a).toFixed(3) + ')'; ctx.beginPath(); El(ctx, rx - r * 0.35, ry - r * 0.35, r * 0.35, r * 0.25, 0); ctx.fill();
      }
    }
    // burnt / aged edge
    ctx.lineWidth = m * 2.2; ctx.strokeStyle = rgba(MAP.burn, 0.38); strokeS(ctx, S);
    ctx.lineWidth = m * 0.9; ctx.strokeStyle = rgba(MAP.burn, 0.55); strokeS(ctx, S);
    ctx.restore();
    ctx.lineWidth = Math.max(1, m * 0.14); ctx.strokeStyle = rgba(MAP.burnDk, 0.85); strokeS(ctx, S);
    // breezy: the folded top-right corner lifts in the wind
    if (fold > 0) {
      var j = m * 0.55 * 0.4, Ax = X + WW - fold, Ay = Y + j, Bx = X + WW - j, By = Y + fold;
      var Px = X + WW, Py = Y, k2 = 0.25 + 0.7 * lift, Tx = Px - fold * k2, Ty = Py + fold * k2;
      ctx.fillStyle = 'rgba(90,60,20,' + (0.18 + 0.22 * lift).toFixed(3) + ')';
      ctx.beginPath(); ctx.moveTo(Ax, Ay); ctx.lineTo(Bx, By); ctx.lineTo(Tx + fold * 0.18 * lift + 2, Ty + fold * 0.3 * lift + 3); ctx.closePath(); ctx.fill();
      var fg = ctx.createLinearGradient((Ax + Bx) / 2, (Ay + By) / 2, Tx, Ty);
      fg.addColorStop(0, mix(MAP.under, MAP.burn, 0.35)); fg.addColorStop(1, mix(base, MAP.under, Math.min(1, 0.4 + lift)));
      ctx.beginPath(); ctx.moveTo(Ax, Ay); ctx.quadraticCurveTo(Tx - fold * 0.1, Ty - fold * 0.25 * lift, Tx, Ty); ctx.quadraticCurveTo(Tx + fold * 0.25 * lift, Ty + fold * 0.1, Bx, By); ctx.closePath();
      ctx.fillStyle = fg; ctx.fill(); ctx.lineWidth = Math.max(1, m * 0.14); ctx.strokeStyle = rgba(MAP.burnDk, 0.85); ctx.stroke();
    }
    // shells / pebbles holding the corners
    var sr = Math.max(10, Math.min(28, mn * 0.056)), ins = m + sr * 0.35;
    shell(ctx, 0, X + ins, Y + ins, sr, -0.5);
    if (fold > 0) shell(ctx, 1, X + WW - fold * 1.15, Y + fold * 1.0, sr * 0.92, 0.3);
    else shell(ctx, 1, X + WW - ins, Y + ins, sr * 0.92, 0.3);
    shell(ctx, 2, X + WW - ins, Y + HH - ins, sr * 0.95, 0.2);
    shell(ctx, 3, X + ins, Y + HH - ins, sr * 0.85, -0.2);
    ctx.restore();
  }

  // ================================================================ GUIDE (map dashes + gold star-coin start + chevron + badges)
  function badge(ctx, x, y, n, a, f, c) {
    f = f || 1;
    ctx.save(); ctx.globalAlpha *= a; ctx.translate(x, y); ctx.scale(f, f);
    ctx.fillStyle = 'rgba(60,40,20,0.3)'; ctx.beginPath(); C(ctx, 0.5, 2, 15); ctx.fill();
    ctx.fillStyle = c.dark; ctx.beginPath(); C(ctx, 0, 0, 15); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#FFFFFF'; ctx.stroke();
    ctx.fillStyle = '#FFFFFF'; ctx.font = '900 19px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(n), 0, 1);
    ctx.restore();
  }
  /** the coin face centred at 0,0 radius r (already scaled for spin by the caller) */
  function coinFace(ctx, r, opt) {
    opt = opt || {};
    var lw = Math.max(1, r * 0.1);
    ctx.fillStyle = GOLD.dark; ctx.beginPath(); C(ctx, 0, 0, r); ctx.fill();
    ctx.lineWidth = lw; ctx.strokeStyle = GOLD.line; ctx.stroke();
    var g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.05, 0, 0, r);
    g.addColorStop(0, mix(GOLD.light, '#FFFFFF', 0.35)); g.addColorStop(0.55, GOLD.base); g.addColorStop(1, mix(GOLD.base, GOLD.dark, 0.35));
    ctx.fillStyle = g; ctx.beginPath(); C(ctx, 0, 0, r * 0.84); ctx.fill();
    ctx.lineWidth = Math.max(0.8, r * 0.06); ctx.strokeStyle = rgba(GOLD.dark, 0.6); ctx.beginPath(); C(ctx, 0, 0, r * 0.68); ctx.stroke();
    // embossed star: dark offset below, light face on top
    ctx.fillStyle = rgba(GOLD.dark, 0.75); ctx.beginPath(); starPath(ctx, r * 0.04, r * 0.06, r * 0.5, r * 0.22, 5, -Math.PI / 2, r * 0.05); ctx.fill();
    ctx.fillStyle = GOLD.light; ctx.beginPath(); starPath(ctx, 0, 0, r * 0.5, r * 0.22, 5, -Math.PI / 2, r * 0.05); ctx.fill();
    var gm = pal(opt.hex);
    if (gm) {
      ctx.beginPath(); poly(ctx, [[0, -r * 0.2], [r * 0.17, 0], [0, r * 0.2], [-r * 0.17, 0]], r * 0.03);
      ctx.fillStyle = gm.base; ctx.fill(); ctx.lineWidth = Math.max(0.8, r * 0.05); ctx.strokeStyle = gm.dark; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); C(ctx, -r * 0.05, -r * 0.07, r * 0.045); ctx.fill();
    }
    // catch-light + optional sweeping shine
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); El(ctx, -r * 0.46, -r * 0.46, r * 0.17, r * 0.09, -0.8); ctx.fill();
    ctx.beginPath(); C(ctx, -r * 0.2, -r * 0.66, r * 0.06); ctx.fill();
    if (opt.shine != null) {
      var sh = clamp01(opt.shine);
      if (sh > 0 && sh < 1) {
        ctx.save(); ctx.beginPath(); C(ctx, 0, 0, r * 0.84); ctx.clip();
        var sx = -r * 1.3 + sh * r * 2.6;
        ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.moveTo(sx - r * 0.1, -r); ctx.lineTo(sx + r * 0.18, -r); ctx.lineTo(sx - r * 0.1, r); ctx.lineTo(sx - r * 0.38, r); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }
  }
  /** the start: a big glowing gold star-coin (route colour ring on colour routes) */
  function starCoin(ctx, x, y, r, route, edge, f) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = 'rgba(70,45,15,0.28)'; ctx.beginPath(); El(ctx, 1 * f, 3 * f, r * 1.12, r * 1.05, 0); ctx.fill();
    if (route) {
      ctx.fillStyle = edge; ctx.beginPath(); C(ctx, 0, 0, r * 1.26 + 1.5 * f); ctx.fill();
      ctx.fillStyle = route.base; ctx.beginPath(); C(ctx, 0, 0, r * 1.26); ctx.fill();
      ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); C(ctx, 0, 0, r * 1.03); ctx.fill();
    } else {
      ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); C(ctx, 0, 0, r * 1.1); ctx.fill();
      ctx.lineWidth = 2 * f; ctx.strokeStyle = ROUTE.dark; ctx.stroke();
    }
    coinFace(ctx, r * 0.96, {});
    ctx.restore();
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
    var route = pal(opt.hex), c = route || ROUTE;
    if (opt.dark) c = { base: c.base, dark: hexOf(opt.dark) || opt.dark, light: c.light };
    var yellow = isYellow(c), edge = route ? (yellow ? mix(c.dark, '#6A4A00', 0.3) : c.dark) : ROUTE.dark;
    var time = opt.time == null ? nowSec() : num(opt.time);
    var ph = opt.pulse == null ? (time * 1.1) % 1 : num(opt.pulse) % 1, pw = Math.sin(ph * TAU);
    var glow = clamp01(opt.glow), dim = amt(opt.dim), showStart = opt.start !== false;
    var scl = screenScale(ctx, opt), DR = Math.max(7, 4.6 / scl), RR = Math.max(18, 13 / scl), f = RR / 20;
    var SP = Math.max(29, DR * 3.9), px = 1 / scl, HL = SP * 0.16;
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (opt.alpha != null) ctx.globalAlpha *= clamp01(opt.alpha);
    if (dim) ctx.globalAlpha *= 1 - 0.45 * dim;
    // collect the dashes: [x, y, ang, s from the head]
    var dashCur = [], dashLater = [];
    for (k = cur; k < ns; k++) {
      var st = strokes[k], pts = st.pts; if (!pts || !pts.length) continue;
      var L = arcLengths(st), tot = L[L.length - 1];
      var s0 = k === cur ? d + (showStart ? RR * 1.75 + 14 * f : DR) : RR * 0.6 + DR + HL, end = st.closed ? tot - DR * 2 - HL : tot - HL * 0.5 + 0.01;
      var first = Math.ceil(s0 / SP) * SP;
      var lastX = 1e9, lastY = 1e9, list = k === cur ? dashCur : dashLater, MIN2 = (SP * 0.62) * (SP * 0.62);
      for (var s = first; s <= end; s += SP) {
        var q = at(pts, L, s), dx = q.x - lastX, dy = q.y - lastY;
        if (dx * dx + dy * dy < MIN2) continue;
        list.push([q.x, q.y, dirAt(pts, L, s, 8), s - d]); lastX = q.x; lastY = q.y;
      }
      if (!st.closed && tot - (k === cur ? d : 0) > RR + DR + HL) { var qe = at(pts, L, tot - HL * 0.6), ex = qe.x - lastX, ey = qe.y - lastY; if (ex * ex + ey * ey > MIN2) list.push([qe.x, qe.y, dirAt(pts, L, tot - 8, 8), tot - d]); }
    }
    if (glow > 0) {   // hint halo under the dashes
      ctx.lineWidth = DR * 4.4; ctx.strokeStyle = 'rgba(255,236,150,' + (0.6 * glow).toFixed(3) + ')'; ctx.beginPath();
      for (i = 0; i < dashCur.length; i++) { var gq = dashCur[i], gc = Math.cos(gq[2]) * HL, gs = Math.sin(gq[2]) * HL; ctx.moveTo(gq[0] - gc, gq[1] - gs); ctx.lineTo(gq[0] + gc, gq[1] + gs); }
      ctx.stroke();
    }
    function dashPass(list, a, wave) {
      if (!list.length) return;
      var buckets = [[], [], [], []];
      for (i = 0; i < list.length; i++) {
        var b = 0;
        if (wave) { var z = list[i][3] / 260 - ph; z = z - Math.floor(z); b = Math.round(3 * Math.max(0, 1 - Math.abs(z - 0.5) * 6)); }
        buckets[b].push(list[i]);
      }
      var core = DR * 1.45, rim = route ? Math.max(1.3 * px, DR * 0.32) : 0, edgeW = Math.max(1.1 * px, DR * 0.2);
      buckets.forEach(function (B, bi) {
        if (!B.length) return;
        var kf = 1 + 0.11 * bi, hl = HL * (1 + 0.1 * bi);
        var build = function (ox, oy) { ctx.beginPath(); for (var j = 0; j < B.length; j++) { var q = B[j], cx = Math.cos(q[2]) * hl, cy = Math.sin(q[2]) * hl; ctx.moveTo(q[0] - cx + ox, q[1] - cy + oy); ctx.lineTo(q[0] + cx + ox, q[1] + cy + oy); } };
        build(0.5 * f, 1.8 * f); ctx.lineWidth = (core + 2 * rim + 2 * edgeW) * kf; ctx.strokeStyle = 'rgba(70,45,20,' + (0.22 * a).toFixed(3) + ')'; ctx.stroke();
        build(0, 0);
        ctx.lineWidth = (core + 2 * rim + 2 * edgeW) * kf; ctx.strokeStyle = rgba(edge, a); ctx.stroke();
        if (rim) { ctx.lineWidth = (core + 2 * rim) * kf; ctx.strokeStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')'; ctx.stroke(); }
        ctx.lineWidth = core * kf; ctx.strokeStyle = rgba(bi ? mix(c.base, '#FFFFFF', 0.12 * bi) : c.base, a); ctx.stroke();
        build(-0.3 * f, -core * 0.2 * kf); ctx.lineWidth = core * 0.3 * kf; ctx.strokeStyle = 'rgba(255,255,255,' + ((route ? 0.6 : 0.35) * a).toFixed(3) + ')'; ctx.stroke();
      });
    }
    dashPass(dashLater, 0.6, false);
    dashPass(dashCur, 1, true);
    if (!showStart) { ctx.restore(); return; }
    // later strokes: small start rings
    for (k = cur + 1; k < ns; k++) {
      var sk = strokes[k]; if (!sk.pts || !sk.pts.length) continue;
      var p0 = at(sk.pts, arcLengths(sk), 0), r0 = RR * 0.62;
      ctx.lineWidth = 6 * f; ctx.strokeStyle = rgba(edge, 0.8); ctx.beginPath(); C(ctx, p0.x, p0.y, r0); ctx.stroke();
      ctx.lineWidth = 3 * f; ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.stroke();
      ctx.fillStyle = rgba(GOLD.base, 0.4); ctx.fill();
    }
    // the head: a big glowing gold star-coin
    var cs = strokes[cur], Lc2 = arcLengths(cs), pS = at(cs.pts, Lc2, d);
    var rr0 = RR * (1 + 0.06 * pw);
    var gg = ctx.createRadialGradient(pS.x, pS.y, rr0 * 0.6, pS.x, pS.y, rr0 * 2.3);
    gg.addColorStop(0, rgba(mix(GOLD.light, '#FFFFFF', 0.3), 0.8 + 0.2 * glow)); gg.addColorStop(1, rgba(GOLD.light, 0));
    ctx.fillStyle = gg; ctx.beginPath(); C(ctx, pS.x, pS.y, rr0 * 2.3); ctx.fill();
    // outward ping ring
    ctx.lineWidth = 3.5 * f; ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * (1 - ph)).toFixed(3) + ')'; ctx.beginPath(); C(ctx, pS.x, pS.y, rr0 * (1.3 + 0.7 * ph)); ctx.stroke();
    ctx.lineWidth = 2 * f; ctx.strokeStyle = rgba(route ? c.base : GOLD.base, 0.75 * (1 - ph)); ctx.beginPath(); C(ctx, pS.x, pS.y, rr0 * (1.3 + 0.7 * ph) + 2.5 * f); ctx.stroke();
    starCoin(ctx, pS.x, pS.y, rr0, route ? c : null, edge, f);
    // direction chevron just ahead of the coin, on the path
    var tot2 = Lc2[Lc2.length - 1];
    if (tot2 - d > RR * 1.4) {
      var ad = d + RR * 1.85 + 5 * f * (0.5 + 0.5 * pw), pc = at(cs.pts, Lc2, Math.min(tot2, ad));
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
        var off = (k === cur ? RR * 1.45 + 18 * f : RR * 0.62 + 18 * f), nx = Math.sin(a2), ny = -Math.cos(a2);
        if (ny > 0 || (Math.abs(ny) < 0.2 && nx > 0)) { nx = -nx; ny = -ny; }
        badge(ctx, pb.x + nx * off - Math.cos(a2) * 8 * f, pb.y + ny * off - Math.sin(a2) * 8 * f, k + 1, k === cur ? 1 : 0.8, f, { dark: edge });
      }
    }
    ctx.restore();
  }

  // ================================================================ SPARKLE TRAIL
  function drawWater(ctx, pts, width, opt) {
    if (!pts || !pts.length) return;
    if (Array.isArray(pts[0]) && Array.isArray(pts[0][0])) { for (var j = 0; j < pts.length; j++) drawWater(ctx, pts[j], width, opt); return; }
    if (!Array.isArray(pts[0])) return;
    opt = opt || {};
    var route = pal(opt.hex), c = route || GOLD, yellow = isYellow(c);
    var w = num(width, 20) || 20, wet = opt.wet == null ? 0.8 : clamp01(opt.wet), u = w / 20;
    var time = opt.time == null ? nowSec() : num(opt.time);
    var S = polyShape(pts, false), i;
    ctx.save();
    if (opt.alpha != null) ctx.globalAlpha *= clamp01(opt.alpha);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var ow = Math.max(1.8 * u, 1.3 / screenScale(ctx, opt));
    // 1 edge  2 body  3 cream core
    ctx.lineWidth = w + 2 * ow; ctx.strokeStyle = route ? (yellow ? mix(c.dark, '#6A4A00', 0.25) : c.dark) : GOLD.dark; strokeS(ctx, S);
    ctx.lineWidth = w; ctx.strokeStyle = c.base; strokeS(ctx, S);
    ctx.lineWidth = w * 0.36; ctx.strokeStyle = route ? rgba(mix(c.light, '#FFFFFF', 0.55), 0.9) : GOLD.cream; strokeS(ctx, S);
    // twinkling glints drifting forward along the trail
    var n = pts.length, tot = 0, Ls = [0];
    for (i = 1; i < n; i++) { tot += Math.hypot(num(pts[i][0]) - num(pts[i - 1][0]), num(pts[i][1]) - num(pts[i - 1][1])); Ls.push(tot); }
    if (tot > 4) {
      var SPg = Math.max(30 * u, tot / 70), phase = time * 34 * u, off = phase % SPg, base0 = Math.floor(phase / SPg);
      ctx.fillStyle = 'rgba(255,255,255,' + (0.6 + 0.4 * wet).toFixed(3) + ')'; ctx.beginPath();
      var seg = 0;
      for (var sg = off, gi = 0; sg < tot - 2; sg += SPg, gi++) {
        while (seg < n - 2 && Ls[seg + 1] < sg) seg++;
        var sl = Ls[seg + 1] - Ls[seg] || 1, t = (sg - Ls[seg]) / sl, a0 = pts[seg], b0 = pts[seg + 1] || a0;
        var gx = num(a0[0]) + (num(b0[0]) - num(a0[0])) * t, gy = num(a0[1]) + (num(b0[1]) - num(a0[1])) * t;
        var id = gi - base0, tw = 0.45 + 0.55 * Math.abs(Math.sin(time * 4.5 + id * 2.3));
        var an = Math.atan2(num(b0[1]) - num(a0[1]), num(b0[0]) - num(a0[0])), side = (hn(id, 91) - 0.5) * w * 0.55;
        star4(ctx, gx - Math.sin(an) * side, gy + Math.cos(an) * side, w * 0.34 * tw, 0, 0.2);
      }
      ctx.fill();
    }
    // the head glow
    var hq = pts[n - 1], hx = num(hq[0]), hy = num(hq[1]);
    var hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, w * 1.2);
    hg.addColorStop(0, 'rgba(255,255,240,' + (0.55 + 0.4 * wet).toFixed(3) + ')'); hg.addColorStop(1, rgba(c.light, 0));
    ctx.fillStyle = hg; ctx.beginPath(); C(ctx, hx, hy, w * 1.2); ctx.fill();
    ctx.restore();
  }

  // ================================================================ TWINKLE (sprout)
  function drawSprout(ctx, size, grow, opt) {
    opt = opt || {};
    var s = num(size, 30) || 30, g = Math.max(0, num(grow, 1));
    if (g <= 0.001) return;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (opt.alpha != null) ctx.globalAlpha *= clamp01(opt.alpha);
    ctx.translate(0, -s * 0.45);
    ctx.rotate(num(opt.rot) + (1 - Math.min(1, g)) * 1.4); ctx.scale(g, g);
    if (pal(opt.hex)) {   // a tiny gold coin
      ctx.fillStyle = 'rgba(80,50,10,0.25)'; ctx.beginPath(); El(ctx, s * 0.03, s * 0.05, s * 0.36, s * 0.34, 0); ctx.fill();
      coinFace(ctx, s * 0.34, {});
    } else {
      var lw = Math.max(1, s * 0.06);
      var gl = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 0.55); gl.addColorStop(0, 'rgba(255,240,170,0.75)'); gl.addColorStop(1, 'rgba(255,240,170,0)');
      ctx.fillStyle = gl; ctx.beginPath(); C(ctx, 0, 0, s * 0.55); ctx.fill();
      ctx.beginPath(); star4(ctx, 0, 0, s * 0.42, 0, 0.24);
      ctx.lineWidth = lw * 2; ctx.strokeStyle = GOLD.dark; ctx.stroke();
      ctx.fillStyle = GOLD.light; ctx.fill();
      ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); star4(ctx, 0, 0, s * 0.2, 0, 0.3); ctx.fill();
      ctx.beginPath(); star4(ctx, s * 0.4, -s * 0.36, s * 0.12, 0.4, 0.25); ctx.lineWidth = lw; ctx.strokeStyle = GOLD.dark; ctx.stroke(); ctx.fillStyle = GOLD.cream; ctx.fill();
    }
    ctx.restore();
  }

  // ================================================================ COIN (drawFlower / drawCoin)
  function drawCoin(ctx, size, opt) {
    opt = opt || {};
    var s = num(size, 40); if (!(s > 0.5)) return;
    var r = s / 2, spin = num(opt.spin) % 1, cx = Math.cos(spin * TAU), k = Math.max(0.1, Math.abs(cx));
    ctx.save(); ctx.lineJoin = 'round';
    if (opt.alpha != null) ctx.globalAlpha *= clamp01(opt.alpha);
    if (k < 0.98) {   // the coin's edge thickness while it spins
      ctx.fillStyle = GOLD.dark; ctx.beginPath(); El(ctx, (cx >= 0 ? 1 : -1) * r * 0.14 * (1 - k), 0, r * k, r, 0); ctx.fill();
      ctx.fillStyle = GOLD.line; ctx.fillRect(-r * 0.14 * (1 - k), -r * 0.02, r * 0.28 * (1 - k), r * 0.04);
    }
    ctx.scale(k, 1);
    coinFace(ctx, r, { hex: opt.hex, shine: opt.shine });
    ctx.restore();
  }
  function drawFlower(ctx, hex, size, opt) {
    opt = opt || {};
    var s = num(size, 60) || 60;
    var open = opt.open == null ? 1 : Math.max(0, num(opt.open, 1));
    var sc0 = open < 1 ? 0.25 + 0.75 * open : 1 + (open - 1) * 0.6;
    var stemK = opt.noStem ? 0 : (opt.stem == null ? 0.4 : Math.max(0, num(opt.stem, 0.4)));
    var R = s * 0.3 * Math.max(0.3, num(opt.head, 1)), cy = -R - s * stemK * 0.25;
    ctx.save();
    if (opt.alpha != null) ctx.globalAlpha *= clamp01(opt.alpha);
    ctx.fillStyle = 'rgba(80,50,10,0.22)'; ctx.beginPath(); El(ctx, 0, 0, R * 0.8 * sc0, R * 0.18 * sc0, 0); ctx.fill();
    ctx.translate(0, cy); ctx.rotate(num(opt.sway)); ctx.scale(sc0, sc0);
    drawCoin(ctx, R * 2, { spin: opt.spin || 0, hex: opt.gem ? hex : null, shine: opt.shine });
    ctx.restore();
  }

  // ================================================================ FLAG on a tiny island (drawBud / drawFlag)
  function island(ctx, s, lw) {
    ctx.fillStyle = rgba(LAGOON.base, 0.85); ctx.beginPath(); El(ctx, 0, -s * 0.05, s * 0.5, s * 0.12, 0); ctx.fill();
    ctx.lineWidth = lw; ctx.strokeStyle = LAGOON.dark; ctx.stroke();
    ctx.lineWidth = lw * 1.2; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); El(ctx, 0, -s * 0.065, s * 0.42, s * 0.085, 0); ctx.stroke();
    ctx.beginPath(); El(ctx, 0, -s * 0.075, s * 0.38, s * 0.08, 0); ctx.fillStyle = SAND.base; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = SAND.dark; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); El(ctx, -s * 0.12, -s * 0.1, s * 0.14, s * 0.025, 0); ctx.fill();
    ctx.fillStyle = rgba(SAND.dark, 0.6); ctx.beginPath(); C(ctx, s * 0.16, -s * 0.06, s * 0.012); C(ctx, s * 0.22, -s * 0.08, s * 0.009); C(ctx, -s * 0.24, -s * 0.06, s * 0.01); ctx.fill();
  }
  function drawFlag(ctx, hex, size, opt) {
    opt = opt || {};
    var c = pal(hex) || pal('red'), s = num(size, 70) || 70;
    var open = opt.open == null ? 1 : Math.max(0, num(opt.open, 1)), o1 = Math.min(1, open);
    var time = opt.time == null ? nowSec() : num(opt.time), wind = opt.wind == null ? 0.35 : clamp01(opt.wind);
    var stemK = opt.stem == null ? 0.62 : Math.max(0.2, num(opt.stem, 0.62));
    var lw = Math.max(1, s * 0.025), edge = isYellow(c) ? mix(c.dark, '#6A4A00', 0.3) : c.dark;
    var e = smooth(0, 0.5, o1), over = open > 1 ? 1 + (open - 1) * 0.5 : 1;
    var H0 = s * 0.42, H1 = s * (0.3 + 0.75 * stemK), poleH = (H0 + (H1 - H0) * e) * over;
    var u = smooth(0.3, 1, o1), px = -s * 0.2, baseY = -s * 0.08, topY = baseY - poleH;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (opt.alpha != null) ctx.globalAlpha *= clamp01(opt.alpha);
    island(ctx, s, lw);
    ctx.translate(px, baseY); ctx.rotate(num(opt.sway)); ctx.translate(-px, -baseY);
    // pole + gold finial
    ctx.beginPath(); ctx.moveTo(px, baseY); ctx.lineTo(px, topY);
    ctx.lineWidth = s * 0.05 + lw * 2; ctx.strokeStyle = WOOD.line; ctx.stroke();
    ctx.lineWidth = s * 0.05; ctx.strokeStyle = WOOD.base; ctx.stroke();
    ctx.lineWidth = s * 0.015; ctx.strokeStyle = rgba(WOOD.light, 0.9); ctx.beginPath(); ctx.moveTo(px - s * 0.01, baseY - s * 0.02); ctx.lineTo(px - s * 0.01, topY + s * 0.03); ctx.stroke();
    ctx.fillStyle = 'rgba(80,50,20,0.35)'; ctx.beginPath(); El(ctx, px, baseY + s * 0.005, s * 0.06, s * 0.018, 0); ctx.fill();
    ctx.beginPath(); C(ctx, px, topY - s * 0.025, s * 0.045); ctx.fillStyle = GOLD.base; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = GOLD.line; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); C(ctx, px - s * 0.015, topY - s * 0.04, s * 0.013); ctx.fill();
    // furled flag (rolled round the pole, tied with two cream bands)
    if (u < 0.999) {
      ctx.save(); ctx.globalAlpha *= 1 - u;
      var fy = topY + s * 0.04, fl = Math.min(poleH * 0.82, s * 0.44) * (1 - 0.4 * u), fwd = s * 0.17;
      ctx.beginPath(); rr(ctx, px - s * 0.02, fy, fwd, fl, fwd * 0.45);
      ctx.fillStyle = c.base; ctx.fill(); ctx.lineWidth = lw * 1.2; ctx.strokeStyle = edge; ctx.stroke();
      ctx.fillStyle = rgba(c.light, 0.85); ctx.fillRect(px + s * 0.0, fy + s * 0.04, s * 0.025, fl - s * 0.08);
      ctx.fillStyle = '#FFF1D6'; ctx.fillRect(px - s * 0.022, fy + fl * 0.28, fwd + s * 0.004, s * 0.026); ctx.fillRect(px - s * 0.022, fy + fl * 0.66, fwd + s * 0.004, s * 0.026);
      ctx.restore();
    }
    // the waving flag
    if (u > 0.001) {
      var fw = s * 0.68 * u, fh = s * 0.46 * (0.35 + 0.65 * u), fy0 = topY + s * 0.02, N = 10, top = [], bot = [], i;
      var spd = 5 + wind * 4, ampK = fh * (0.08 + 0.1 * wind);
      for (i = 0; i <= N; i++) {
        var t = i / N, xx = px + fw * t, dy = Math.sin(time * spd - t * 4.2) * ampK * t;
        top.push([xx, fy0 + dy]); bot.push([xx, fy0 + fh * (1 - 0.1 * t) + dy * 1.1]);
      }
      var flagP = function (p) { p.moveTo(top[0][0], top[0][1]); for (i = 1; i <= N; i++) p.lineTo(top[i][0], top[i][1]); for (i = N; i >= 0; i--) p.lineTo(bot[i][0], bot[i][1]); p.closePath(); };
      ctx.fillStyle = 'rgba(60,40,20,0.18)'; ctx.beginPath(); ctx.save(); ctx.translate(s * 0.02, s * 0.03); flagP(ctx); ctx.restore(); ctx.fill();
      var gr = ctx.createLinearGradient(px, 0, px + fw, 0);
      for (i = 0; i <= N; i++) { var tt = i / N, sh = Math.cos(time * spd - tt * 4.2) * tt; gr.addColorStop(tt, sh > 0 ? mix(c.base, '#FFFFFF', 0.22 * sh) : mix(c.base, c.dark, -0.3 * sh)); }
      ctx.beginPath(); flagP(ctx); ctx.fillStyle = gr; ctx.fill(); ctx.lineWidth = lw * 1.4; ctx.strokeStyle = edge; ctx.stroke();
      // white star emblem
      var mi = Math.round(N * 0.5), ex = px + fw * 0.5, ey = (top[mi][1] + bot[mi][1]) / 2, er = fh * 0.3 * u;
      ctx.beginPath(); starPath(ctx, ex, ey, er, er * 0.45, 5, -Math.PI / 2 + Math.sin(time * spd - 2.1) * 0.08, er * 0.08);
      ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.lineWidth = Math.max(0.8, lw * 0.7); ctx.strokeStyle = rgba(edge, 0.7); ctx.stroke();
      // hoist rings on the pole
      ctx.fillStyle = WOOD.line; ctx.beginPath(); C(ctx, px, fy0 + s * 0.015, s * 0.022); C(ctx, px, fy0 + fh - s * 0.02, s * 0.022); ctx.fill();
    }
    ctx.restore();
  }
  function drawBud(ctx, hex, size, open, opt) {
    var o = {}; opt = opt || {};
    for (var k in opt) o[k] = opt[k];
    o.open = open == null ? (opt.open == null ? 0 : opt.open) : open;
    drawFlag(ctx, hex, size, o);
  }

  // ================================================================ SHAPE ISLAND (drawPond)
  function palm(ctx, ps, time) {
    var lw = Math.max(1, ps * 0.035), sway = Math.sin(time * 1.4) * 0.05;
    ctx.fillStyle = SAND.base; ctx.strokeStyle = SAND.dark; ctx.lineWidth = lw;
    ctx.beginPath(); El(ctx, 0, 0, ps * 0.36, ps * 0.1, 0); ctx.fill(); ctx.stroke();
    ctx.save(); ctx.rotate(sway);
    var tx = ps * 0.14, ty = -ps * 0.78;
    ctx.beginPath(); ctx.moveTo(-ps * 0.02, -ps * 0.02); ctx.quadraticCurveTo(ps * 0.12, -ps * 0.4, tx, ty);
    ctx.lineWidth = ps * 0.11 + lw * 2; ctx.strokeStyle = '#6E4626'; ctx.stroke();
    ctx.lineWidth = ps * 0.11; ctx.strokeStyle = '#B07A48'; ctx.stroke();
    ctx.lineWidth = lw * 0.8; ctx.strokeStyle = '#7E5230'; ctx.beginPath();
    for (var i = 1; i < 6; i++) { var t = i / 6, bx = -ps * 0.02 + (tx + ps * 0.02) * t + Math.sin(t * Math.PI) * ps * 0.06, by = -ps * 0.02 + (ty + ps * 0.02) * t; ctx.moveTo(bx - ps * 0.05, by + ps * 0.01); ctx.lineTo(bx + ps * 0.05, by - ps * 0.01); }
    ctx.stroke();
    var leaves = [[-2.7, 0.5], [-2.0, 0.42], [-1.25, 0.4], [-0.55, 0.46], [0.05, 0.5]];
    leaves.forEach(function (L, k) {
      var a = L[0] + Math.sin(time * 2 + k) * 0.05, len = ps * L[1];
      ctx.save(); ctx.translate(tx, ty); ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(len * 0.5, -len * 0.32, len, len * 0.18); ctx.quadraticCurveTo(len * 0.5, len * 0.1, 0, 0); ctx.closePath();
      ctx.fillStyle = k % 2 ? '#4E9E45' : '#62B556'; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = '#2C6A2E'; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(len * 0.1, -len * 0.02); ctx.quadraticCurveTo(len * 0.5, -len * 0.14, len * 0.9, len * 0.14); ctx.lineWidth = lw * 0.7; ctx.strokeStyle = 'rgba(190,235,160,0.8)'; ctx.stroke();
      ctx.restore();
    });
    ctx.fillStyle = '#7A4E2C'; ctx.strokeStyle = '#4A2E18'; ctx.lineWidth = lw * 0.8;
    ctx.beginPath(); C(ctx, tx - ps * 0.05, ty + ps * 0.05, ps * 0.055); C(ctx, tx + ps * 0.05, ty + ps * 0.06, ps * 0.05); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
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
    // dry lagoon floor (pale sand) appears as the island forms
    ctx.fillStyle = rgba(SAND.light, 0.85 * Math.min(1, fl * 4)); fillS(ctx, S);
    if (fl > 0.001) {
      var lvl = y1 - (h + 6) * fl, wave = Math.min(5, h * 0.03) * (1 - 0.6 * fl);
      ctx.save(); clipS(ctx, S);
      ctx.beginPath(); ctx.moveTo(x0 - 4, y1 + 4);
      for (var xx = x0 - 4; xx <= x1 + 4; xx += 8) ctx.lineTo(xx, lvl + Math.sin(xx * 0.06 + time * 3) * wave);
      ctx.lineTo(x1 + 4, y1 + 4); ctx.closePath();
      var g = ctx.createLinearGradient(0, Math.min(lvl, y1 - 1), 0, y1);
      g.addColorStop(0, mix(LAGOON.base, LAGOON.light, 0.35)); g.addColorStop(0.55, LAGOON.base); g.addColorStop(1, LAGOON.deep);
      ctx.fillStyle = g; ctx.fill();
      ctx.save(); ctx.clip();   // foam along the shore, inside the water only
      ctx.lineWidth = 16; ctx.strokeStyle = 'rgba(255,255,255,0.38)'; strokeS(ctx, S);
      ctx.lineWidth = 7; ctx.strokeStyle = rgba(LAGOON.light, 0.75); strokeS(ctx, S);
      ctx.restore();
      // surface highlight line
      ctx.beginPath();
      for (var x2 = x0 - 4; x2 <= x1 + 4; x2 += 8) { var yy = lvl + Math.sin(x2 * 0.06 + time * 3) * wave + 2; if (x2 === x0 - 4) ctx.moveTo(x2, yy); else ctx.lineTo(x2, yy); }
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.stroke();
      // ripples + sparkle
      var cx = (x0 + x1) / 2, cy = Math.max(lvl + 12, (y0 + y1) / 2 + h * 0.12);
      ctx.lineWidth = 2;
      for (var k = 0; k < 2; k++) {
        var ph = (time * 0.45 + k * 0.5) % 1, r0 = w * (0.06 + 0.22 * ph);
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.55 * (1 - ph) * Math.min(1, fl * 2)).toFixed(3) + ')';
        ctx.beginPath(); El(ctx, cx + (k ? w * 0.14 : -w * 0.12), cy + (k ? h * 0.1 : 0), r0, r0 * 0.4, 0); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,' + (0.4 * fl).toFixed(3) + ')'; ctx.beginPath(); El(ctx, x0 + w * 0.3, Math.max(lvl + 10, y0 + h * 0.3), w * 0.13, h * 0.045, -0.3); ctx.fill();
      ctx.restore();
    }
    // sand rim (the island's beach)
    var ra = Math.min(1, 0.3 + fl * 2.5);
    ctx.lineWidth = 15; ctx.strokeStyle = rgba(SAND.dark, ra); strokeS(ctx, S);
    ctx.lineWidth = 11; ctx.strokeStyle = rgba(SAND.base, ra); strokeS(ctx, S);
    ctx.lineWidth = 3; ctx.strokeStyle = rgba(SAND.light, 0.8 * ra); ctx.save(); ctx.translate(-1, -2); strokeS(ctx, S); ctx.restore();
    // a tiny palm pops in the middle
    var pk = opt.palm != null ? clamp01(opt.palm) : smooth(0.955, 1, fl);
    if (pk > 0.01) {
      var ps = Math.min(w, h) * 0.42 * backOut(pk), mx = (x0 + x1) / 2, my = y0 + h * 0.62;
      ctx.save(); ctx.translate(mx, my); palm(ctx, ps, time); ctx.restore();
    }
    ctx.restore();
  }

  // ================================================================ ANIMALS (stickers, facing left, bottom-centre anchor)
  var INK = '#33251F';
  function eye(ctx, x, y, r, look, happy) {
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
    ctx.moveTo(x, y - s * 0.01); ctx.lineTo(x + side * s * 0.15, y - s * 0.05);
    ctx.moveTo(x, y + s * 0.015); ctx.lineTo(x + side * s * 0.16, y + s * 0.015);
    ctx.moveTo(x, y + s * 0.04); ctx.lineTo(x + side * s * 0.14, y + s * 0.07);
    ctx.lineWidth = lw * 0.75; ctx.strokeStyle = rgba(INK, 0.7); ctx.stroke();
  }
  /** A context wrapper that turns every fill / stroke into a solid sticker silhouette `border` px wider (one source of
   *  truth: the sticker border is the animal drawing itself, grown). */
  function stickerCtx(real, border, color) {
    if (typeof Proxy === 'undefined') return null;
    var lw = 1;
    return new Proxy(real, {
      get: function (t, k) {
        if (k === 'fill') return function (a, b) {
          t.save(); t.lineJoin = 'round'; t.lineWidth = 2 * border; t.strokeStyle = color; t.fillStyle = color;
          if (a && typeof a === 'object') { t.stroke(a); t.fill(a, b); } else { t.stroke(); if (a) t.fill(a); else t.fill(); }
          t.restore();
        };
        if (k === 'stroke') return function (a) {
          t.save(); t.lineJoin = 'round'; t.lineCap = 'round'; t.lineWidth = lw + 2 * border; t.strokeStyle = color;
          if (a) t.stroke(a); else t.stroke(); t.restore();
        };
        if (k === 'lineWidth') return lw;
        var v = t[k]; return typeof v === 'function' ? v.bind(t) : v;
      },
      set: function (t, k, v) {
        if (k === 'lineWidth') { lw = +v || 1; return true; }
        if (k === 'fillStyle' || k === 'strokeStyle' || k === 'globalAlpha') return true;
        t[k] = v; return true;
      }
    });
  }

  var AN = {
    parrot: {
      col: { b: '#DE3B3B', s: '#B92E31', l: '#7A1C22', face: '#FFF6EE', beakU: '#F3EBDD', beakL: '#3E3A44', beakLine: '#5E564E', yel: '#F7C744', blu: '#2F7FD0', bluS: '#235FA0', wood: '#B08A62', woodS: '#8C6A46', woodL: '#5E4428', feet: '#8E8A96' },
      draw: function (ctx, s, o) {
        var K = this.col, lw = o.lw, k = s * 0.05;
        // driftwood perch
        cel(ctx, function (p) { rr(p, -s * 0.36, -s * 0.1, s * 0.72, s * 0.09, s * 0.045); }, K.wood, K.woodS, K.woodL, lw, k * 0.3);
        ctx.beginPath(); ctx.moveTo(-s * 0.2, -s * 0.06); ctx.lineTo(-s * 0.05, -s * 0.055); ctx.moveTo(s * 0.08, -s * 0.045); ctx.lineTo(s * 0.24, -s * 0.05); ctx.lineWidth = lw * 0.7; ctx.strokeStyle = K.woodS; ctx.stroke();
        // tail (behind)
        cel(ctx, function (p) { poly(p, sc([[0.08, -0.3], [0.34, -0.02], [0.46, -0.05], [0.2, -0.4]], s), s * 0.04); }, K.blu, K.bluS, K.l, lw, k * 0.3);
        cel(ctx, function (p) { poly(p, sc([[0.06, -0.32], [0.26, -0.05], [0.35, -0.08], [0.16, -0.4]], s), s * 0.035); }, K.b, K.s, K.l, lw, k * 0.3);
        // body
        cel(ctx, function (p) { El(p, 0.0, -s * 0.42, s * 0.21, s * 0.29, 0.3); }, K.b, K.s, K.l, lw, k);
        // feet gripping the perch
        flat(ctx, function (p) { El(p, -s * 0.08, -s * 0.11, s * 0.05, s * 0.035); El(p, s * 0.05, -s * 0.11, s * 0.05, s * 0.035); }, K.feet, '#5A5660', lw);
        // wing (red shoulder, yellow band, blue flight feathers); raised when happy
        ctx.save(); ctx.translate(s * 0.08, -s * 0.48); ctx.rotate(o.happy ? -0.9 : 0.42);
        var wing = function (p) { p.moveTo(-s * 0.1, -s * 0.12); p.quadraticCurveTo(s * 0.06, -s * 0.2, s * 0.12, -s * 0.02); p.quadraticCurveTo(s * 0.12, s * 0.2, s * 0.02, s * 0.3); p.quadraticCurveTo(-s * 0.12, s * 0.12, -s * 0.1, -s * 0.12); p.closePath(); };
        ctx.save(); ctx.beginPath(); wing(ctx); ctx.clip();
        ctx.fillStyle = K.b; ctx.fillRect(-s * 0.3, -s * 0.3, s * 0.6, s * 0.7);
        ctx.fillStyle = K.yel; ctx.fillRect(-s * 0.3, -s * 0.02, s * 0.6, s * 0.08);
        ctx.fillStyle = K.blu; ctx.fillRect(-s * 0.3, s * 0.06, s * 0.6, s * 0.4);
        ctx.strokeStyle = K.bluS; ctx.lineWidth = lw * 0.8; ctx.beginPath(); ctx.moveTo(-s * 0.04, s * 0.08); ctx.lineTo(-s * 0.02, s * 0.28); ctx.moveTo(s * 0.04, s * 0.08); ctx.lineTo(s * 0.05, s * 0.24); ctx.stroke();
        ctx.restore();
        ctx.beginPath(); wing(ctx); ctx.lineWidth = lw; ctx.strokeStyle = K.l; ctx.stroke();
        ctx.restore();
        // head
        cel(ctx, function (p) { C(p, -s * 0.1, -s * 0.73, s * 0.19); }, K.b, K.s, K.l, lw, k);
        hl(ctx, -s * 0.12, -s * 0.85, s * 0.08, s * 0.035, -0.3, 0.45);
        flat(ctx, function (p) { El(p, -s * 0.17, -s * 0.72, s * 0.1, s * 0.085, 0.2); }, K.face, null);
        ctx.strokeStyle = 'rgba(200,150,140,0.7)'; ctx.lineWidth = lw * 0.6; ctx.beginPath(); ctx.moveTo(-s * 0.2, -s * 0.67); ctx.lineTo(-s * 0.14, -s * 0.66); ctx.moveTo(-s * 0.19, -s * 0.645); ctx.lineTo(-s * 0.13, -s * 0.64); ctx.stroke();
        eye(ctx, -s * 0.16, -s * 0.75, s * 0.05, o.look, o.happy);
        // hooked beak (lower beak opens when happy)
        ctx.save(); ctx.translate(-s * 0.27, -s * 0.66); ctx.rotate(o.happy ? 0.45 : 0);
        flat(ctx, function (p) { p.moveTo(s * 0.02, -s * 0.01); p.quadraticCurveTo(-s * 0.08, s * 0.08, s * 0.01, s * 0.07); p.quadraticCurveTo(s * 0.05, s * 0.05, s * 0.04, s * 0.0); p.closePath(); }, K.beakL, INK, lw);
        if (o.happy) flat(ctx, function (p) { El(p, -s * 0.0, s * 0.02, s * 0.025, s * 0.015, 0.3); }, '#F08A9A', null);
        ctx.restore();
        flat(ctx, function (p) { p.moveTo(-s * 0.24, -s * 0.81); p.bezierCurveTo(-s * 0.36, -s * 0.84, -s * 0.44, -s * 0.74, -s * 0.4, -s * 0.6); p.quadraticCurveTo(-s * 0.36, -s * 0.66, -s * 0.31, -s * 0.66); p.quadraticCurveTo(-s * 0.27, -s * 0.66, -s * 0.24, -s * 0.68); p.closePath(); }, K.beakU, K.beakLine, lw);
        hl(ctx, -s * 0.33, -s * 0.77, s * 0.035, s * 0.015, -0.4, 0.8);
        cheek(ctx, -s * 0.06, -s * 0.66, s * 0.04);
      }
    },
    monkey: {
      col: { b: '#9A6A44', s: '#7D5233', l: '#4E311D', face: '#F1D2AA', faceS: '#DDB78A', nose: '#5A3A26' },
      draw: function (ctx, s, o) {
        var K = this.col, lw = o.lw, k = s * 0.05;
        // curly tail
        thickLine(ctx, function (p) { p.moveTo(s * 0.18, -s * 0.12); p.bezierCurveTo(s * 0.48, -s * 0.12, s * 0.5, -s * 0.42, s * 0.38, -s * 0.5); p.bezierCurveTo(s * 0.3, -s * 0.55, s * 0.26, -s * 0.44, s * 0.33, -s * 0.42); }, s * 0.06, K.b, K.l, lw);
        // feet
        cel(ctx, function (p) { El(p, -s * 0.17, -s * 0.045, s * 0.11, s * 0.05); El(p, s * 0.13, -s * 0.045, s * 0.11, s * 0.05); }, K.face, K.faceS, K.l, lw, k * 0.3);
        // body + belly
        cel(ctx, function (p) { El(p, -s * 0.01, -s * 0.27, s * 0.24, s * 0.24); }, K.b, K.s, K.l, lw, k);
        flat(ctx, function (p) { El(p, -s * 0.04, -s * 0.24, s * 0.14, s * 0.16); }, K.face, null);
        // arms (up when happy)
        var arms = o.happy ? [[-s * 0.17, -s * 0.4, -s * 0.38, -s * 0.66], [s * 0.14, -s * 0.4, s * 0.34, -s * 0.66]] : [[-s * 0.18, -s * 0.4, -s * 0.1, -s * 0.15], [s * 0.15, -s * 0.4, s * 0.1, -s * 0.15]];
        arms.forEach(function (a) {
          thickLine(ctx, function (p) { p.moveTo(a[0], a[1]); p.quadraticCurveTo(a[0] + (a[2] - a[0]) * 0.2 + (a[0] < 0 ? -1 : 1) * s * 0.08, (a[1] + a[3]) / 2, a[2], a[3]); }, s * 0.075, K.b, K.l, lw);
          cel(ctx, function (p) { C(p, a[2], a[3], s * 0.055); }, K.face, K.faceS, K.l, lw, k * 0.2);
        });
        // ears + head
        cel(ctx, function (p) { C(p, -s * 0.33, -s * 0.64, s * 0.09); C(p, s * 0.21, -s * 0.66, s * 0.09); }, K.b, K.s, K.l, lw, k * 0.4);
        flat(ctx, function (p) { C(p, -s * 0.33, -s * 0.64, s * 0.05); C(p, s * 0.21, -s * 0.66, s * 0.05); }, K.face, null);
        // hair tuft
        cel(ctx, function (p) { p.moveTo(-s * 0.16, -s * 0.84); p.quadraticCurveTo(-s * 0.1, -s * 0.96, -s * 0.02, -s * 0.88); p.quadraticCurveTo(s * 0.02, -s * 0.97, s * 0.08, -s * 0.84); p.closePath(); }, K.b, K.s, K.l, lw, k * 0.3);
        cel(ctx, function (p) { C(p, -s * 0.06, -s * 0.64, s * 0.235); }, K.b, K.s, K.l, lw, k);
        hl(ctx, -s * 0.0, -s * 0.8, s * 0.08, s * 0.03, -0.2, 0.35);
        // face mask (two eye lobes + muzzle)
        flat(ctx, function (p) { C(p, -s * 0.15, -s * 0.68, s * 0.085); C(p, -s * 0.0, -s * 0.69, s * 0.085); El(p, -s * 0.09, -s * 0.565, s * 0.15, s * 0.1); }, K.face, null);
        eye(ctx, -s * 0.15, -s * 0.69, s * 0.045, o.look, o.happy); eye(ctx, -s * 0.01, -s * 0.7, s * 0.045, o.look, o.happy);
        ctx.fillStyle = K.nose; ctx.beginPath(); El(ctx, -s * 0.11, -s * 0.595, s * 0.014, s * 0.01); El(ctx, -s * 0.065, -s * 0.595, s * 0.014, s * 0.01); ctx.fill();
        smile(ctx, -s * 0.17, -s * 0.545, -s * 0.02, -s * 0.545, s * 0.035, o.happy, lw);
        cheek(ctx, -s * 0.22, -s * 0.58, s * 0.035); cheek(ctx, s * 0.06, -s * 0.59, s * 0.035);
      }
    },
    seal: {
      col: { b: '#9AA8B5', s: '#7C8A98', l: '#4B5866', belly: '#D8DFE6', nose: '#3A3F48', flip: '#7F8D9B' },
      draw: function (ctx, s, o) {
        var K = this.col, lw = o.lw, k = s * 0.05, clap = o.happy ? Math.sin(num(o.time) * 14) * 0.04 : 0;
        // tail flippers
        cel(ctx, function (p) { El(p, s * 0.42, -s * 0.05, s * 0.09, s * 0.04, -0.25); El(p, s * 0.43, -s * 0.11, s * 0.09, s * 0.04, 0.45); }, K.flip, K.s, K.l, lw, k * 0.3);
        var body = function (p) { p.moveTo(-s * 0.32, -s * 0.02); p.bezierCurveTo(-s * 0.42, -s * 0.26, -s * 0.38, -s * 0.5, -s * 0.22, -s * 0.56); p.bezierCurveTo(-s * 0.02, -s * 0.52, s * 0.14, -s * 0.28, s * 0.4, -s * 0.12); p.quadraticCurveTo(s * 0.44, -s * 0.03, s * 0.36, -s * 0.02); p.closePath(); };
        cel(ctx, body, K.b, K.s, K.l, lw, k);
        ctx.save(); ctx.beginPath(); body(ctx); ctx.clip();
        flat(ctx, function (p) { El(p, -s * 0.28, -s * 0.24, s * 0.1, s * 0.24, 0.12); }, K.belly, null);
        ctx.fillStyle = rgba(K.s, 0.7); ctx.beginPath(); C(ctx, s * 0.06, -s * 0.33, s * 0.02); C(ctx, s * 0.14, -s * 0.26, s * 0.015); C(ctx, s * 0.0, -s * 0.24, s * 0.014); ctx.fill();
        ctx.restore();
        // front flipper(s)
        if (o.happy) cel(ctx, function (p) { El(p, -s * 0.38 + clap * s, -s * 0.36, s * 0.11, s * 0.045, -1.0); El(p, -s * 0.36 - clap * s, -s * 0.33, s * 0.11, s * 0.045, -0.5); }, K.flip, K.s, K.l, lw, k * 0.3);
        else cel(ctx, function (p) { El(p, -s * 0.14, -s * 0.13, s * 0.13, s * 0.05, 0.75); }, K.flip, K.s, K.l, lw, k * 0.3);
        // head + snout
        cel(ctx, function (p) { C(p, -s * 0.2, -s * 0.66, s * 0.19); }, K.b, K.s, K.l, lw, k);
        hl(ctx, -s * 0.14, -s * 0.78, s * 0.08, s * 0.03, -0.2, 0.45);
        cel(ctx, function (p) { El(p, -s * 0.34, -s * 0.59, s * 0.1, s * 0.07); }, K.belly, '#C3CCD5', K.l, lw, k * 0.3);
        flat(ctx, function (p) { El(p, -s * 0.42, -s * 0.625, s * 0.038, s * 0.026); }, K.nose, null);
        hl(ctx, -s * 0.43, -s * 0.632, s * 0.012, s * 0.007, 0, 0.8);
        ctx.fillStyle = rgba(K.l, 0.6); ctx.beginPath(); C(ctx, -s * 0.37, -s * 0.585, s * 0.008); C(ctx, -s * 0.33, -s * 0.58, s * 0.008); C(ctx, -s * 0.35, -s * 0.565, s * 0.008); ctx.fill();
        whiskers(ctx, s, -s * 0.37, -s * 0.575, -1, lw); whiskers(ctx, s, -s * 0.28, -s * 0.58, 1, lw);
        eye(ctx, -s * 0.28, -s * 0.71, s * 0.05, o.look, o.happy); eye(ctx, -s * 0.13, -s * 0.72, s * 0.05, o.look, o.happy);
        smile(ctx, -s * 0.4, -s * 0.54, -s * 0.31, -s * 0.535, s * 0.025, o.happy, lw);
        cheek(ctx, -s * 0.2, -s * 0.6, s * 0.035);
      }
    },
    dolphin: {
      col: { b: '#6EA2C9', s: '#5284AD', l: '#2D5B80', belly: '#E2EEF6', wave: '#55BCD8', waveS: '#3696B6', waveL: '#1F6F8C', foam: '#FFFFFF' },
      draw: function (ctx, s, o) {
        var K = this.col, lw = o.lw, k = s * 0.05, t = num(o.time);
        // tail flukes (dip into the wave)
        cel(ctx, function (p) { El(p, s * 0.22, -s * 0.2, s * 0.1, s * 0.04, 0.5); El(p, s * 0.4, -s * 0.2, s * 0.1, s * 0.04, -0.5); }, K.b, K.s, K.l, lw, k * 0.3);
        // dorsal fin
        cel(ctx, function (p) { p.moveTo(-s * 0.06, -s * 0.9); p.quadraticCurveTo(s * 0.06, -s * 1.03, s * 0.15, -s * 1.0); p.quadraticCurveTo(s * 0.1, -s * 0.92, s * 0.12, -s * 0.82); p.closePath(); }, K.b, K.s, K.l, lw, k * 0.3);
        var body = function (p) { p.moveTo(-s * 0.48, -s * 0.71); p.bezierCurveTo(-s * 0.36, -s * 0.96, s * 0.12, -s * 1.0, s * 0.28, -s * 0.58); p.quadraticCurveTo(s * 0.34, -s * 0.4, s * 0.33, -s * 0.22); p.lineTo(s * 0.27, -s * 0.22); p.quadraticCurveTo(s * 0.2, -s * 0.46, s * 0.02, -s * 0.58); p.bezierCurveTo(-s * 0.16, -s * 0.66, -s * 0.34, -s * 0.62, -s * 0.48, -s * 0.66); p.quadraticCurveTo(-s * 0.52, -s * 0.69, -s * 0.48, -s * 0.71); p.closePath(); };
        cel(ctx, body, K.b, K.s, K.l, lw, k);
        ctx.save(); ctx.beginPath(); body(ctx); ctx.clip();
        flat(ctx, function (p) { El(p, -s * 0.16, -s * 0.6, s * 0.36, s * 0.08, 0.12); }, K.belly, null);
        ctx.restore();
        ctx.beginPath(); body(ctx); ctx.lineWidth = lw; ctx.strokeStyle = K.l; ctx.stroke();
        hl(ctx, -s * 0.12, -s * 0.86, s * 0.14, s * 0.03, -0.15, 0.4);
        // pectoral fin
        cel(ctx, function (p) { El(p, -s * 0.04, -s * 0.6, s * 0.09, s * 0.04, 0.9); }, K.b, K.s, K.l, lw, k * 0.3);
        eye(ctx, -s * 0.28, -s * 0.78, s * 0.048, o.look, o.happy);
        if (o.happy) smile(ctx, -s * 0.47, -s * 0.69, -s * 0.33, -s * 0.69, s * 0.03, true, lw);
        else { ctx.beginPath(); ctx.moveTo(-s * 0.47, -s * 0.69); ctx.quadraticCurveTo(-s * 0.4, -s * 0.66, -s * 0.33, -s * 0.69); ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.stroke(); }
        cheek(ctx, -s * 0.3, -s * 0.7, s * 0.035);
        // the little wave in front
        var wave = function (p) {
          p.moveTo(-s * 0.46, 0); p.lineTo(-s * 0.46, -s * 0.07);
          for (var i = 0; i < 4; i++) { var x0 = -s * 0.46 + i * s * 0.23; p.quadraticCurveTo(x0 + s * 0.08, -s * 0.2, x0 + s * 0.16, -s * 0.12); p.quadraticCurveTo(x0 + s * 0.18, -s * 0.07, x0 + s * 0.23, -s * 0.07); }
          p.lineTo(s * 0.46, 0); p.closePath();
        };
        cel(ctx, wave, K.wave, K.waveS, K.waveL, lw, k * 0.5);
        ctx.fillStyle = K.foam; ctx.beginPath(); for (var i = 0; i < 4; i++) { var x0 = -s * 0.46 + i * s * 0.23; C(ctx, x0 + s * 0.12, -s * 0.155, s * 0.025); C(ctx, x0 + s * 0.16, -s * 0.13, s * 0.02); } ctx.fill();
        if (o.happy) { ctx.fillStyle = '#D6F1FA'; ctx.strokeStyle = K.waveL; ctx.lineWidth = lw * 0.7; ctx.beginPath(); for (var d = 0; d < 4; d++) C(ctx, -s * 0.38 + d * s * 0.24, -s * 0.26 - Math.abs(Math.sin(t * 6 + d)) * s * 0.08, s * 0.025); ctx.fill(); ctx.stroke(); }
      }
    },
    turtle: {
      col: { b: '#6CAE5C', s: '#4F8E45', l: '#2E5F2B', plate: '#94CB78', rim: '#E6D49A', rimS: '#C6B077', skin: '#B5D27C', skinS: '#93B25C', skinL: '#5E7D33' },
      draw: function (ctx, s, o) {
        var K = this.col, lw = o.lw, k = s * 0.05, lift = o.happy ? -s * 0.06 : 0;
        // legs + tail
        cel(ctx, function (p) { El(p, s * 0.26, -s * 0.07, s * 0.09, s * 0.075); El(p, -s * 0.18, -s * 0.07, s * 0.09, s * 0.075); }, K.skin, K.skinS, K.skinL, lw, k * 0.3);
        cel(ctx, function (p) { poly(p, sc([[0.34, -0.2], [0.48, -0.15], [0.36, -0.12]], s), s * 0.02); }, K.skin, K.skinS, K.skinL, lw, k * 0.2);
        // neck + head (peeking out to the left)
        cel(ctx, function (p) { El(p, -s * 0.3, -s * 0.27 + lift * 0.5, s * 0.11, s * 0.08, -0.4); }, K.skin, K.skinS, K.skinL, lw, k * 0.3);
        cel(ctx, function (p) { El(p, -s * 0.4, -s * 0.37 + lift, s * 0.14, s * 0.12, 0); }, K.skin, K.skinS, K.skinL, lw, k * 0.5);
        hl(ctx, -s * 0.43, -s * 0.44 + lift, s * 0.05, s * 0.02, -0.3, 0.5);
        eye(ctx, -s * 0.44, -s * 0.39 + lift, s * 0.042, o.look, o.happy);
        smile(ctx, -s * 0.52, -s * 0.33 + lift, -s * 0.42, -s * 0.32 + lift, s * 0.025, o.happy, lw);
        cheek(ctx, -s * 0.37, -s * 0.33 + lift, s * 0.03);
        // shell dome + rim
        var dome = function (p) { p.moveTo(-s * 0.32, -s * 0.16); p.bezierCurveTo(-s * 0.3, -s * 0.66, s * 0.36, -s * 0.66, s * 0.38, -s * 0.16); p.closePath(); };
        cel(ctx, dome, K.b, K.s, K.l, lw, k);
        ctx.save(); ctx.beginPath(); dome(ctx); ctx.clip();
        var plate = function (p, x, y, r) { var v = []; for (var i = 0; i < 6; i++) { var a = i * Math.PI / 3 + Math.PI / 6; v.push([x + Math.cos(a) * r, y + Math.sin(a) * r * 0.85]); } poly(p, v, r * 0.25); };
        ctx.beginPath(); plate(ctx, s * 0.03, -s * 0.4, s * 0.11); plate(ctx, -s * 0.18, -s * 0.27, s * 0.09); plate(ctx, s * 0.24, -s * 0.27, s * 0.09); plate(ctx, s * 0.03, -s * 0.21, s * 0.07);
        ctx.fillStyle = K.plate; ctx.fill(); ctx.lineWidth = lw * 0.8; ctx.strokeStyle = K.s; ctx.stroke();
        ctx.restore();
        ctx.beginPath(); dome(ctx); ctx.lineWidth = lw; ctx.strokeStyle = K.l; ctx.stroke();
        hl(ctx, -s * 0.08, -s * 0.5, s * 0.09, s * 0.035, -0.35, 0.45);
        cel(ctx, function (p) { rr(p, -s * 0.36, -s * 0.19, s * 0.78, s * 0.07, s * 0.035); }, K.rim, K.rimS, K.l, lw, k * 0.2);
      }
    },
    octopus: {
      col: { b: '#F4A0A6', s: '#E07D87', l: '#A24F5C', spot: '#FAC6CA', cup: '#FFE3E1' },
      draw: function (ctx, s, o) {
        var K = this.col, lw = o.lw, k = s * 0.05, t = num(o.time), wig = o.happy ? 1 : 0.35;
        // 8 arms, clearly countable: [base x, tip x, tip y, curl dir]; outer four behind (shade colour), inner four in front
        var arms = [[-0.2, -0.47, -0.3], [0.2, 0.47, -0.3], [-0.16, -0.45, -0.11], [0.16, 0.45, -0.11], [-0.1, -0.3, -0.05], [0.1, 0.3, -0.05], [-0.04, -0.13, -0.05], [0.04, 0.13, -0.05]];
        arms.forEach(function (A2, i) {
          var back = i < 4, sd = A2[1] < 0 ? -1 : 1, bx = A2[0], wv = Math.sin(t * 3 + i * 1.3) * 0.02 * wig;
          var up = o.happy && i < 2 ? -0.2 : 0;   // the two outer arms wave up when happy
          var ex = (A2[1] + wv) * s, ey = (A2[2] + up) * s, cr = s * (i < 2 ? 0.035 : i < 6 ? 0.027 : 0.02);
          var fn = function (p) {
            p.moveTo(bx * s, -s * 0.38);
            p.bezierCurveTo((bx + sd * 0.02) * s, -s * 0.22, (A2[1] - sd * 0.2) * s, (A2[2] + up) * s + s * 0.07, ex, ey);
            p.arc(ex, ey - cr, cr, Math.PI / 2, Math.PI / 2 - sd * Math.PI * 1.3, sd > 0);
          };
          thickLine(ctx, fn, s * (i < 6 ? 0.062 : 0.054), back ? K.s : K.b, K.l, lw);
          if (!back) { ctx.fillStyle = K.cup; ctx.beginPath(); C(ctx, (bx * 0.45 + A2[1] * 0.55) * s, -s * 0.15, s * 0.011); C(ctx, (bx * 0.2 + A2[1] * 0.8) * s, -s * 0.09, s * 0.01); ctx.fill(); }
        });
        // mantle (head)
        var head = function (p) { p.moveTo(-s * 0.26, -s * 0.38); p.bezierCurveTo(-s * 0.36, -s * 0.72, -s * 0.18, -s * 0.97, s * 0.03, -s * 0.97); p.bezierCurveTo(s * 0.26, -s * 0.97, s * 0.38, -s * 0.72, s * 0.26, -s * 0.38); p.quadraticCurveTo(0, -s * 0.3, -s * 0.26, -s * 0.38); p.closePath(); };
        cel(ctx, head, K.b, K.s, K.l, lw, k);
        ctx.fillStyle = K.spot; ctx.beginPath(); C(ctx, s * 0.12, -s * 0.84, s * 0.035); C(ctx, s * 0.2, -s * 0.74, s * 0.025); C(ctx, s * 0.05, -s * 0.9, s * 0.02); ctx.fill();
        hl(ctx, -s * 0.12, -s * 0.84, s * 0.1, s * 0.04, -0.5, 0.45);
        eye(ctx, -s * 0.13, -s * 0.55, s * 0.06, o.look, o.happy); eye(ctx, s * 0.06, -s * 0.56, s * 0.06, o.look, o.happy);
        smile(ctx, -s * 0.08, -s * 0.45, s * 0.01, -s * 0.45, s * 0.03, o.happy, lw);
        cheek(ctx, -s * 0.21, -s * 0.47, s * 0.04); cheek(ctx, s * 0.14, -s * 0.48, s * 0.04);
      }
    },
    whale: {
      col: { b: '#6E90B6', s: '#56769C', l: '#334E70', belly: '#E4EBF3', groove: '#B9C7D6', spout: '#BFE7F7', spoutL: '#5FA8C8' },
      draw: function (ctx, s, o) {
        var K = this.col, lw = o.lw, k = s * 0.05, t = num(o.time), sp = o.happy ? 1.25 : 1;
        // spout (behind the head)
        var sy = -s * 0.6, top = sy - s * 0.25 * sp - Math.sin(t * 5) * s * 0.015;
        flat(ctx, function (p) {
          p.moveTo(-s * 0.15, sy); p.quadraticCurveTo(-s * 0.16, (sy + top) / 2, -s * 0.14, top);
          p.quadraticCurveTo(-s * 0.26, top - s * 0.04, -s * 0.3, top + s * 0.07); p.quadraticCurveTo(-s * 0.22, top + s * 0.02, -s * 0.13, top + s * 0.03);
          p.quadraticCurveTo(-s * 0.12, top - s * 0.05, -s * 0.1, top + s * 0.03);
          p.quadraticCurveTo(s * 0.0, top + s * 0.02, s * 0.06, top + s * 0.08); p.quadraticCurveTo(s * 0.02, top - s * 0.04, -s * 0.12, top);
          p.quadraticCurveTo(-s * 0.1, (sy + top) / 2, -s * 0.09, sy); p.closePath();
        }, K.spout, K.spoutL, lw);
        ctx.fillStyle = K.spout; ctx.strokeStyle = K.spoutL; ctx.lineWidth = lw * 0.7; ctx.beginPath();
        C(ctx, -s * 0.33, top + s * 0.13, s * 0.022); C(ctx, s * 0.09, top + s * 0.14, s * 0.02); C(ctx, -s * 0.12, top - s * 0.06, s * 0.02); if (o.happy) { C(ctx, -s * 0.38, top + s * 0.03, s * 0.018); C(ctx, s * 0.14, top + s * 0.04, s * 0.018); }
        ctx.fill(); ctx.stroke();
        // tail flukes (up, behind)
        cel(ctx, function (p) { El(p, s * 0.4, -s * 0.38, s * 0.05, s * 0.12, -0.55); El(p, s * 0.5, -s * 0.33, s * 0.05, s * 0.12, 0.75); }, K.b, K.s, K.l, lw, k * 0.3);
        var body = function (p) { p.moveTo(-s * 0.47, -s * 0.2); p.bezierCurveTo(-s * 0.5, -s * 0.52, -s * 0.24, -s * 0.66, s * 0.02, -s * 0.6); p.bezierCurveTo(s * 0.24, -s * 0.54, s * 0.34, -s * 0.36, s * 0.45, -s * 0.28); p.lineTo(s * 0.44, -s * 0.2); p.bezierCurveTo(s * 0.2, -s * 0.04, -s * 0.3, 0, -s * 0.47, -s * 0.2); p.closePath(); };
        cel(ctx, body, K.b, K.s, K.l, lw, k);
        ctx.save(); ctx.beginPath(); body(ctx); ctx.clip();
        flat(ctx, function (p) { El(p, -s * 0.1, -s * 0.06, s * 0.4, s * 0.12, 0.05); }, K.belly, null);
        ctx.beginPath(); for (var g = 0; g < 4; g++) { ctx.moveTo(-s * 0.36 + g * s * 0.04, -s * 0.13 + g * s * 0.018); ctx.lineTo(s * 0.1 + g * s * 0.02, -s * 0.11 + g * s * 0.025); } ctx.lineWidth = lw * 0.7; ctx.strokeStyle = K.groove; ctx.stroke();
        ctx.restore();
        ctx.beginPath(); body(ctx); ctx.lineWidth = lw; ctx.strokeStyle = K.l; ctx.stroke();
        hl(ctx, -s * 0.24, -s * 0.52, s * 0.12, s * 0.035, -0.25, 0.4);
        cel(ctx, function (p) { El(p, -s * 0.06, -s * 0.2, s * 0.11, s * 0.045, 0.55); }, K.b, K.s, K.l, lw, k * 0.3);
        eye(ctx, -s * 0.3, -s * 0.36, s * 0.048, o.look, o.happy);
        if (o.happy) smile(ctx, -s * 0.46, -s * 0.27, -s * 0.26, -s * 0.25, s * 0.035, true, lw);
        else { ctx.beginPath(); ctx.moveTo(-s * 0.46, -s * 0.27); ctx.quadraticCurveTo(-s * 0.37, -s * 0.22, -s * 0.24, -s * 0.26); ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.stroke(); }
        cheek(ctx, -s * 0.24, -s * 0.3, s * 0.04);
      }
    },
    pelican: {
      col: { b: '#F6F5F0', s: '#D9DCE0', l: '#7B848D', wing: '#E4E7EA', tip: '#5E6873', beak: '#F3A947', beakS: '#D7862A', beakL: '#9A5716', pouch: '#F7C77A', leg: '#F0A35A', legL: '#A8601E', fish: '#9FB4C4' },
      draw: function (ctx, s, o) {
        var K = this.col, lw = o.lw, k = s * 0.05;
        // legs + webbed feet
        thickLine(ctx, function (p) { p.moveTo(-s * 0.02, -s * 0.2); p.lineTo(-s * 0.04, -s * 0.05); p.moveTo(s * 0.1, -s * 0.2); p.lineTo(s * 0.1, -s * 0.05); }, s * 0.035, K.leg, K.legL, lw * 0.8);
        cel(ctx, function (p) { El(p, -s * 0.08, -s * 0.035, s * 0.07, s * 0.03); El(p, s * 0.07, -s * 0.035, s * 0.07, s * 0.03); }, K.leg, K.beakS, K.legL, lw, k * 0.2);
        // tail + body + wing (dark tips)
        cel(ctx, function (p) { poly(p, sc([[0.26, -0.4], [0.46, -0.34], [0.3, -0.26]], s), s * 0.03); }, K.wing, K.s, K.l, lw, k * 0.2);
        cel(ctx, function (p) { El(p, s * 0.06, -s * 0.33, s * 0.27, s * 0.18, -0.12); }, K.b, K.s, K.l, lw, k);
        ctx.save(); ctx.translate(s * 0.13, -s * 0.37); ctx.rotate(o.happy ? -0.5 : -0.15);
        var wing = function (p) { El(p, 0, 0, s * 0.22, s * 0.1, 0); };
        ctx.save(); ctx.beginPath(); wing(ctx); ctx.fillStyle = K.wing; ctx.fill(); ctx.clip(); ctx.fillStyle = K.tip; ctx.fillRect(s * 0.1, -s * 0.2, s * 0.2, s * 0.4);
        ctx.strokeStyle = K.s; ctx.lineWidth = lw * 0.7; ctx.beginPath(); ctx.moveTo(-s * 0.1, s * 0.02); ctx.lineTo(s * 0.08, s * 0.04); ctx.stroke(); ctx.restore();
        ctx.beginPath(); wing(ctx); ctx.lineWidth = lw; ctx.strokeStyle = K.l; ctx.stroke();
        ctx.restore();
        // S-neck + head
        thickLine(ctx, function (p) { p.moveTo(-s * 0.08, -s * 0.4); p.bezierCurveTo(-s * 0.24, -s * 0.5, -s * 0.02, -s * 0.66, -s * 0.12, -s * 0.78); }, s * 0.12, K.b, K.l, lw);
        cel(ctx, function (p) { C(p, -s * 0.12, -s * 0.8, s * 0.11); }, K.b, K.s, K.l, lw, k * 0.5);
        cel(ctx, function (p) { p.moveTo(-s * 0.1, -s * 0.9); p.quadraticCurveTo(-s * 0.02, -s * 0.97, s * 0.02, -s * 0.92); p.quadraticCurveTo(-s * 0.03, -s * 0.9, -s * 0.04, -s * 0.88); p.closePath(); }, K.b, K.s, K.l, lw, k * 0.2);
        // pouch (bigger when happy, a little fish tail pokes out)
        var pd = o.happy ? 0.06 : 0;
        if (o.happy) cel(ctx, function (p) { p.moveTo(-s * 0.42, -s * 0.6); p.lineTo(-s * 0.5, -s * 0.66); p.lineTo(-s * 0.49, -s * 0.56); p.closePath(); }, K.fish, '#7F95A6', '#4E6272', lw, k * 0.1);
        cel(ctx, function (p) { p.moveTo(-s * 0.2, -s * 0.76); p.lineTo(-s * 0.47, -s * 0.62); p.quadraticCurveTo(-s * 0.36, -s * (0.44 - pd), -s * 0.18, -s * 0.62); p.closePath(); }, K.pouch, K.beak, K.beakL, lw, k * 0.3);
        // upper beak (long, hooked tip)
        cel(ctx, function (p) { p.moveTo(-s * 0.19, -s * 0.85); p.lineTo(-s * 0.5, -s * 0.66); p.quadraticCurveTo(-s * 0.55, -s * 0.62, -s * 0.5, -s * 0.6); p.lineTo(-s * 0.19, -s * 0.77); p.closePath(); }, K.beak, K.beakS, K.beakL, lw, k * 0.15);
        flat(ctx, function (p) { C(p, -s * 0.12, -s * 0.825, s * 0.05); }, '#F4D66A', null);
        eye(ctx, -s * 0.12, -s * 0.825, s * 0.036, o.look, o.happy);
        cheek(ctx, -s * 0.06, -s * 0.76, s * 0.03);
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
    ctx.fillStyle = 'rgba(60,45,25,' + (0.24 * sk).toFixed(3) + ')'; ctx.beginPath(); El(ctx, 0, 0, s * 0.44 * sk, s * 0.07 * sk, 0); ctx.fill();
    ctx.translate(0, -hop);
    // sticker: a soft drop edge, then the white border — both are the drawing itself grown by the border
    var sh = stickerCtx(ctx, B + 1.4, '#CBB58C'), wt = stickerCtx(ctx, B, '#FFFFFF');
    if (sh && wt) {
      ctx.save(); ctx.translate(0, Math.max(1, s * 0.014)); A.draw(sh, s, o); ctx.restore();
      ctx.save(); A.draw(wt, s, o); ctx.restore();
    }
    A.draw(ctx, s, o);
    ctx.restore();
  }

  // ================================================================ LANTERN ROPE (drawPlanter) + LANTERN
  function lanternSway(i, time, wind) { return Math.sin(num(time) * 1.3 + num(i) * 0.9) * (0.035 + 0.11 * clamp01(wind)); }
  function drawLantern(ctx, hex, size, opt) {
    opt = opt || {};
    var s = num(size, 56) || 56, lit = clamp01(opt.lit), c = pal(hex);
    var warm = c ? mix(c.base, '#FFF2CF', 0.18) : '#FFC64F', dark = c ? c.dark : '#C4841A';
    var paper = mix(PAPER.base, warm, lit), line = mix(PAPER.line, dark, lit), lw = Math.max(1, s * 0.03);
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (opt.alpha != null) ctx.globalAlpha *= clamp01(opt.alpha);
    ctx.translate(0, -s); ctx.rotate(num(opt.sway)); ctx.translate(0, s);
    var cy = -s * 0.5, rx = s * 0.3, ry = s * 0.26;
    if (lit > 0) {   // warm halo
      var hg = ctx.createRadialGradient(0, cy, s * 0.1, 0, cy, s * 0.8);
      hg.addColorStop(0, rgba(mix(warm, '#FFF6D8', 0.5), 0.55 * lit)); hg.addColorStop(1, rgba(warm, 0));
      ctx.fillStyle = hg; ctx.beginPath(); C(ctx, 0, cy, s * 0.8); ctx.fill();
    }
    // hanging string
    ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(0, -s * 0.82); ctx.lineWidth = lw; ctx.strokeStyle = ROPE.dark; ctx.stroke();
    // body
    var g = ctx.createRadialGradient(-s * 0.05, cy - s * 0.03, s * 0.02, 0, cy, rx * 1.1);
    g.addColorStop(0, mix(paper, '#FFFBEA', 0.25 + 0.6 * lit)); g.addColorStop(0.6, paper); g.addColorStop(1, mix(paper, line, 0.3));
    ctx.beginPath(); El(ctx, 0, cy, rx, ry, 0); ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = lw * 1.3; ctx.strokeStyle = line; ctx.stroke();
    // ribs
    ctx.lineWidth = lw * 0.7; ctx.strokeStyle = rgba(line, 0.55); ctx.beginPath();
    El(ctx, 0, cy, rx * 0.38, ry, 0); El(ctx, 0, cy, rx * 0.75, ry, 0); ctx.moveTo(-rx * 0.95, cy - ry * 0.3); ctx.lineTo(rx * 0.95, cy - ry * 0.3); ctx.moveTo(-rx * 0.95, cy + ry * 0.3); ctx.lineTo(rx * 0.95, cy + ry * 0.3);
    ctx.stroke();
    if (lit > 0) { ctx.fillStyle = 'rgba(255,255,235,' + (0.55 * lit).toFixed(3) + ')'; ctx.beginPath(); El(ctx, 0, cy + ry * 0.05, rx * 0.35, ry * 0.45, 0); ctx.fill(); }
    hl(ctx, -rx * 0.5, cy - ry * 0.45, rx * 0.18, ry * 0.12, -0.6, 0.5);
    // caps + tassel
    ctx.fillStyle = WOOD.shade; ctx.strokeStyle = WOOD.line; ctx.lineWidth = lw;
    ctx.beginPath(); rr(ctx, -s * 0.14, -s * 0.84, s * 0.28, s * 0.09, s * 0.03); ctx.fill(); ctx.stroke();
    ctx.beginPath(); rr(ctx, -s * 0.12, -s * 0.27, s * 0.24, s * 0.08, s * 0.03); ctx.fill(); ctx.stroke();
    var tc = c && lit > 0.5 ? c.base : '#C9A46A';
    ctx.beginPath(); for (var i = -2; i <= 2; i++) { ctx.moveTo(i * s * 0.02, -s * 0.19); ctx.lineTo(i * s * 0.03, -s * 0.03); }
    ctx.lineWidth = lw * 1.1; ctx.strokeStyle = tc; ctx.stroke();
    ctx.fillStyle = WOOD.line; ctx.beginPath(); C(ctx, 0, -s * 0.19, s * 0.03); ctx.fill();
    ctx.restore();
  }
  function drawPlanter(ctx, border, opt) {
    if (!border) return;
    opt = opt || {};
    var x = num(border.x), y = num(border.y), w = num(border.w), h = num(border.h);
    if (!(w > 0 && h > 0)) return;
    var size = num(border.size, 56) || 56, slots = (border.slots || []).map(function (q, i) { return { x: num(q.x), y: num(q.y), i: i }; }), i;
    var slotY = 0;
    if (slots.length) { for (i = 0; i < slots.length; i++) slotY += slots[i].y; slotY /= slots.length; } else slotY = y + h * 0.9;
    slots.sort(function (a, b) { return a.x - b.x; });
    var time = opt.time == null ? nowSec() : num(opt.time), wind = clamp01(opt.wind), skip = opt.skip || [];
    var ay = slotY - size, x0 = slots.length ? Math.min(x, slots[0].x - size * 0.55) : x, x1 = slots.length ? Math.max(x + w, slots[slots.length - 1].x + size * 0.55) : x + w;
    var postTop = ay - size * 0.14, postBot = slotY + size * 0.05, pw = Math.max(5, size * 0.13);
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // posts
    [x0, x1].forEach(function (px) {
      ctx.fillStyle = 'rgba(60,40,20,0.22)'; ctx.beginPath(); El(ctx, px + 2, postBot, pw * 1.1, pw * 0.3, 0); ctx.fill();
      var g = ctx.createLinearGradient(px - pw / 2, 0, px + pw / 2, 0); g.addColorStop(0, WOOD.light); g.addColorStop(0.5, WOOD.base); g.addColorStop(1, WOOD.shade);
      ctx.beginPath(); rr(ctx, px - pw / 2, postTop, pw, postBot - postTop, pw * 0.4); ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = Math.max(1.2, size * 0.03); ctx.strokeStyle = WOOD.line; ctx.stroke();
      ctx.lineWidth = Math.max(1, size * 0.02); ctx.strokeStyle = rgba(WOOD.line, 0.5); ctx.beginPath(); ctx.moveTo(px - pw * 0.1, postTop + pw); ctx.lineTo(px - pw * 0.1, postBot - pw); ctx.stroke();
    });
    // rope festooned between the posts and the lantern hooks
    var pts = [[x0, postTop + pw * 0.6]];
    slots.forEach(function (q) { pts.push([q.x, ay]); });
    pts.push([x1, postTop + pw * 0.6]);
    var rope = function () {
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      for (var k = 1; k < pts.length; k++) { var a = pts[k - 1], b = pts[k], sag = Math.abs(b[0] - a[0]) * 0.16 + 2; ctx.quadraticCurveTo((a[0] + b[0]) / 2, Math.max(a[1], b[1]) + sag + Math.sin(time * 1.1 + k) * wind * 2, b[0], b[1]); }
    };
    rope(); ctx.lineWidth = Math.max(2.4, size * 0.075); ctx.strokeStyle = ROPE.dark; ctx.stroke();
    ctx.lineWidth = Math.max(1.5, size * 0.045); ctx.strokeStyle = ROPE.base; ctx.stroke();
    if (ctx.setLineDash) { ctx.setLineDash([Math.max(2, size * 0.05), Math.max(2, size * 0.06)]); ctx.lineWidth = Math.max(1, size * 0.02); ctx.strokeStyle = ROPE.light; ctx.stroke(); ctx.setLineDash([]); }
    ctx.fillStyle = ROPE.dark; ctx.beginPath(); C(ctx, x0, postTop + pw * 0.6, pw * 0.32); C(ctx, x1, postTop + pw * 0.6, pw * 0.32); ctx.fill();
    // unlit lanterns
    slots.forEach(function (q) {
      if (skip.indexOf(q.i) >= 0) return;
      ctx.save(); ctx.translate(q.x, q.y); drawLantern(ctx, null, size, { lit: 0, sway: lanternSway(q.i, time, wind) }); ctx.restore();
    });
    ctx.restore();
  }

  // ================================================================ SPARK (finger head) + COMET (flyer)
  function drawDrop(ctx, size, opt) {
    opt = opt || {};
    var s = num(size, 44) || 44, glow = clamp01(opt.glow), q = clamp01(opt.squash), ang = num(opt.ang), c = pal(opt.hex);
    var time = opt.time == null ? nowSec() : num(opt.time), r = s * 0.3;
    ctx.save(); ctx.lineJoin = 'round';
    if (opt.alpha != null) ctx.globalAlpha *= clamp01(opt.alpha);
    var hg = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 2.6);
    hg.addColorStop(0, 'rgba(255,240,180,' + (0.45 + 0.45 * glow).toFixed(3) + ')'); hg.addColorStop(1, rgba(c ? c.light : GOLD.light, 0));
    ctx.fillStyle = hg; ctx.beginPath(); C(ctx, 0, 0, r * 2.6); ctx.fill();
    ctx.rotate(ang); ctx.scale(1 + 0.3 * q, 1 - 0.3 * q); ctx.rotate(-ang);
    if (c) { ctx.lineWidth = Math.max(1.5, r * 0.22); ctx.strokeStyle = c.base; ctx.beginPath(); C(ctx, 0, 0, r * 1.05); ctx.stroke(); ctx.lineWidth = Math.max(1, r * 0.08); ctx.strokeStyle = '#FFFFFF'; ctx.beginPath(); C(ctx, 0, 0, r * 0.88); ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,248,215,0.95)'; ctx.beginPath(); star4(ctx, 0, 0, r * (1.45 + 0.2 * glow), time * 1.2, 0.18); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); star4(ctx, 0, 0, r * 1.0, Math.PI / 4 - time * 0.8, 0.2); ctx.fill();
    var g = ctx.createRadialGradient(-r * 0.2, -r * 0.25, r * 0.05, 0, 0, r * 0.65);
    g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.45, GOLD.light); g.addColorStop(1, GOLD.base);
    ctx.fillStyle = g; ctx.beginPath(); C(ctx, 0, 0, r * 0.6); ctx.fill(); ctx.lineWidth = Math.max(1, r * 0.1); ctx.strokeStyle = GOLD.dark; ctx.stroke();
    // three tiny sparks orbiting
    ctx.fillStyle = '#FFFFFF'; ctx.beginPath();
    for (var i = 0; i < 3; i++) { var a = time * 3 + i * TAU / 3; star4(ctx, Math.cos(a) * r * 1.5, Math.sin(a) * r * 1.5, r * 0.28, 0, 0.25); }
    ctx.fill();
    ctx.restore();
  }
  function drawComet(ctx, hex, size, opt) {
    opt = opt || {};
    var s = num(size, 40) || 40, c = pal(hex), time = opt.time == null ? nowSec() : num(opt.time), ang = num(opt.ang), i;
    ctx.save(); ctx.lineCap = 'round';
    if (opt.alpha != null) ctx.globalAlpha *= clamp01(opt.alpha);
    ctx.rotate(ang);
    var tg = ctx.createLinearGradient(0, 0, -s * 1.8, 0);
    tg.addColorStop(0, rgba(c ? c.light : GOLD.light, 0.9)); tg.addColorStop(1, rgba(c ? c.light : GOLD.light, 0));
    ctx.fillStyle = tg; ctx.beginPath(); ctx.moveTo(0, -s * 0.28); ctx.quadraticCurveTo(-s, -s * 0.2, -s * 1.8, 0); ctx.quadraticCurveTo(-s, s * 0.2, 0, s * 0.28); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath();
    for (i = 0; i < 4; i++) { var d = ((time * 2.2 + i / 4) % 1), tw = 1 - d; star4(ctx, -s * (0.4 + d * 1.3), Math.sin(i * 2.1 + time * 5) * s * 0.18, s * 0.12 * tw, 0, 0.25); }
    ctx.fill();
    ctx.rotate(-ang);
    if (c) {   // a glowing ball of the colour with a bright core
      var hg = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 0.75); hg.addColorStop(0, rgba(c.light, 0.8)); hg.addColorStop(1, rgba(c.light, 0));
      ctx.fillStyle = hg; ctx.beginPath(); C(ctx, 0, 0, s * 0.75); ctx.fill();
      var bg = ctx.createRadialGradient(-s * 0.1, -s * 0.12, s * 0.03, 0, 0, s * 0.36); bg.addColorStop(0, '#FFFFFF'); bg.addColorStop(0.35, c.light); bg.addColorStop(1, c.base);
      ctx.fillStyle = bg; ctx.strokeStyle = c.dark; ctx.lineWidth = Math.max(1, s * 0.06); ctx.beginPath(); C(ctx, 0, 0, s * 0.36); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.beginPath(); star4(ctx, 0, 0, s * 0.62, time * 1.5, 0.16); ctx.fill();
    } else drawDrop(ctx, s, { glow: 0.8, time: time });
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
  /** a round parchment disc the numerals / letters sit on */
  function pebble(ctx, s) {
    ctx.fillStyle = 'rgba(70,55,40,0.2)'; ctx.beginPath(); El(ctx, s * 0.02, s * 0.05, s * 0.46, s * 0.43, 0); ctx.fill();
    ctx.beginPath(); El(ctx, 0, 0, s * 0.46, s * 0.43, 0);
    var g = ctx.createRadialGradient(-s * 0.15, -s * 0.18, s * 0.05, 0, 0, s * 0.5); g.addColorStop(0, MAP.light); g.addColorStop(1, MAP.base);
    ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = Math.max(2, s * 0.03); ctx.strokeStyle = MAP.burnDk; ctx.stroke();
  }
  function shapeOutline(shapeName) {
    try { if (DT.Trace && DT.Trace.SHAPE_UNIT) return DT.Trace.SHAPE_UNIT(shapeName); } catch (e) { /* fall back */ }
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
  function coinCluster(ctx, n, s) {
    n = Math.max(0, Math.min(20, n | 0)); if (!n) return;
    var per = n <= 3 ? n : n === 4 ? 2 : n <= 6 ? 3 : n <= 8 ? 4 : 5, rows = Math.ceil(n / per);
    var gap = s * 0.9 / Math.max(per, rows, 2), fr = Math.min(gap * 0.46, s * 0.22);
    for (var d = 0; d < n; d++) {
      var row = Math.floor(d / per), inRow = Math.min(per, n - row * per), cl = d - row * per;
      ctx.save(); ctx.translate((cl - (inRow - 1) / 2) * gap, (row - (rows - 1) / 2) * gap);
      ctx.fillStyle = 'rgba(80,50,10,0.22)'; ctx.beginPath(); El(ctx, fr * 0.08, fr * 0.14, fr, fr * 0.95, 0); ctx.fill();
      coinFace(ctx, fr, {}); ctx.restore();
    }
  }
  /** up to 6 coins in rows of 2 (the two sides of a sum) */
  function coinColumn(ctx, n, s) {
    n = Math.max(0, Math.min(6, n | 0)); if (!n) return;
    var rows = Math.ceil(n / 2), g = s * 0.19, r = s * 0.085;
    for (var d = 0; d < n; d++) {
      var row = Math.floor(d / 2), inRow = Math.min(2, n - row * 2), cl = d - row * 2;
      ctx.save(); ctx.translate((cl - (inRow - 1) / 2) * g, (row - (rows - 1) / 2) * g);
      ctx.fillStyle = 'rgba(80,50,10,0.22)'; ctx.beginPath(); El(ctx, r * 0.08, r * 0.14, r, r * 0.95, 0); ctx.fill();
      coinFace(ctx, r, {}); ctx.restore();
    }
  }
  function drawIcon(ctx, thing, size) {
    if (!thing || typeof thing !== 'object') return;
    var s = num(size, 100) || 100, c;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    switch (thing.kind) {
      case 'color': case 'blob': case 'flower': case 'flag':   // a waving flag of the colour
        ctx.translate(s * 0.05, s * 0.44); drawFlag(ctx, thing.color || thing.hex || 'red', s * 0.82, { open: 1, time: 0.6, stem: 0.5 });
        break;
      case 'drop': drawDrop(ctx, s * 0.85, { hex: thing.color || null, glow: 0.6, time: 0 }); break;
      case 'shape':
        c = pal(thing.color) || pal('water');
        drawShapeFill(ctx, thing.shape || 'circle', s * 0.78, c);
        break;
      case 'size': {
        var small = thing.size === 'small', k = small ? 0.5 : 0.92;
        ctx.translate(0, small ? s * 0.2 : 0);
        if (thing.animal && AN[thing.animal]) { ctx.translate(0, s * k * 0.46); drawAnimal(ctx, thing.animal, s * k * 0.9, { time: 0 }); }
        else if (thing.shape) drawShapeFill(ctx, thing.shape, s * k * 0.84, pal(thing.color) || pal('water'));
        else drawCoin(ctx, s * k * 0.8, {});
        break;
      }
      case 'number': pebble(ctx, s); glyphText(ctx, thing.n != null ? thing.n : thing.value, s * 0.92, '#2C9AA8', '#16606C'); break;
      case 'letter': pebble(ctx, s); glyphText(ctx, thing.text != null ? thing.text : thing.letter, s * 0.92, '#C8642E', '#7A3418'); break;
      case 'animal': ctx.translate(0, s * 0.44); drawAnimal(ctx, thing.animal, s * 0.86, { time: 0 }); break;
      case 'flowers': case 'dots': case 'coins': coinCluster(ctx, thing.n, s); break;
      case 'sum': {
        var a = Math.max(0, thing.a | 0), b = Math.max(0, thing.b | 0), op = thing.op === '-' || thing.op === '−' ? '−' : '+';
        if (op === '+' && a + b <= 10 && a <= 5 && b <= 5) {
          ctx.save(); ctx.translate(-s * 0.3, 0); coinColumn(ctx, a, s); ctx.restore();
          ctx.save(); ctx.translate(s * 0.3, 0); coinColumn(ctx, b, s); ctx.restore();
          ctx.lineWidth = Math.max(4, s * 0.06); ctx.strokeStyle = ROUTE.dark; ctx.beginPath(); ctx.moveTo(-s * 0.07, 0); ctx.lineTo(s * 0.07, 0); ctx.moveTo(0, -s * 0.07); ctx.lineTo(0, s * 0.07); ctx.stroke();
        } else { pebble(ctx, s); glyphText(ctx, a + op + b, s * 0.9, '#2C9AA8', '#16606C'); }
        break;
      }
      case 'word': {
        var an = thing.animal || (AN[thing.word] ? thing.word : null);
        if (an && AN[an]) { ctx.translate(0, s * 0.44); drawAnimal(ctx, an, s * 0.86, { time: 0 }); }
        else { pebble(ctx, s); glyphText(ctx, thing.word || thing.text || '', s * 0.9, '#C8642E', '#7A3418'); }
        break;
      }
      default: break;
    }
    ctx.restore();
  }

  // ================================================================ GHOST HAND (navy bandana cuff with cream dots)
  function drawGhostHand(ctx, size, press) {
    var s = num(size, 90) || 90, F = '#FFF4E4', L = '#B9835A', SH = '#F1D6B8', EDGE = '#5A3A28';
    var pr = clamp01(press);
    ctx.save();
    if (pr > 0.4) {
      var q = (pr - 0.4) / 0.6;
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * q).toFixed(3) + ')'; ctx.lineWidth = s * 0.035;
      ctx.beginPath(); C(ctx, 0, 0, s * (0.1 + 0.14 * q)); ctx.stroke();
      ctx.strokeStyle = 'rgba(247,183,51,' + (0.8 * q).toFixed(3) + ')'; ctx.lineWidth = s * 0.02;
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
    // cuff: Bon's navy bandana cloth with cream polka dots
    ctx.fillStyle = '#2F4A6E'; ctx.strokeStyle = '#1E3150'; ctx.lineWidth = s * 0.04;
    ctx.beginPath(); rr(ctx, -s * 0.24, s * 0.76, s * 0.44, s * 0.14, s * 0.05); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 3; ctx.strokeStyle = EDGE; ctx.stroke();
    ctx.fillStyle = '#F6EBD2'; ctx.beginPath(); for (var i = 0; i < 4; i++) C(ctx, -s * 0.16 + i * s * 0.11, s * 0.8 + (i % 2) * s * 0.05, s * 0.018); ctx.fill();
    ctx.restore();
  }

  DT.MapArt = {
    drawBed: drawBed, drawGuide: drawGuide, drawWater: drawWater, drawSprout: drawSprout, drawFlower: drawFlower,
    drawCoin: drawCoin, drawBud: drawBud, drawFlag: drawFlag, drawPond: drawPond, drawAnimal: drawAnimal,
    drawPlanter: drawPlanter, drawLantern: drawLantern, lanternSway: lanternSway, drawDrop: drawDrop, drawComet: drawComet,
    drawIcon: drawIcon, drawGhostHand: drawGhostHand,
    pal: pal, hexOf: hexOf, shapeOutline: shapeOutline, arcLengths: arcLengths, clearCache: clearCache,
    PALETTE: FALLBACK_PALETTE, COLORS: COLORS, GOLD: GOLD, MAP: MAP, ROUTE: ROUTE, LAGOON: LAGOON, WATER: LAGOON, SAND: SAND,
    WOOD: WOOD, ROPE: ROPE, FONT: FONT, ANIMALS: ANIMALS, SHAPES: SHAPES, MOODS: MOODS,
    ANIMAL_COLORS: (function () { var o = {}; for (var k in AN) o[k] = AN[k].col; return o; })()
  };
})(typeof window !== 'undefined' ? (window.DT = window.DT || {}) : (globalThis.DT = globalThis.DT || {}));
