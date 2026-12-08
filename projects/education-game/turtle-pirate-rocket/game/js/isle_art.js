/* Coco's Coconut Rocket — CR.IsleArt (character artist B), DESIGN §3 / §4.3. Pure canvas code, node-safe at load.
 *
 *   drawIsle(ctx, S, opt)              a round sandy island IN the lagoon, seen from slightly above: a flat sand top (S × 0.38·S)
 *                                      with a lighter landing circle (padRx × padRy = 0.34·S × 0.125·S) where the thing stands,
 *                                      a short sand side down to a FIXED waterline (white foam ring), the part under the water a
 *                                      translucent teal. ORIGIN = the CENTRE of the sand TOP. opt = { seed, water (px: waterline y
 *                                      under the origin, default waterY(S) = 0.10·S), sub (px: how far the island is still below
 *                                      its rest height while rising / sinking — the island emerges THROUGH the waterline), rise 0..1
 *                                      (< 1: water pours off the sides), dip (px, + = pushed down: the waterline climbs, a tiny
 *                                      squash), wob −1..1 (tilt ±0.12 rad about the waterline), sway (unused phase, kept), gold 0..1,
 *                                      glow 0..1 (warm hint pulse #F4D27A), active 0..1 (dashed white ring round the landing
 *                                      circle), aim 0..1 (soft white halo while the slingshot points at it), stone 0..1 (sandbar
 *                                      look: a sparkle or two; the caller scales it ×0.6), flag 0..1 (Coco's flag at the back-left,
 *                                      grows up), rain 0..1 (wet darker sand + rain rings), wind 0..1 (flag flutter), palm (false:
 *                                      no palm sprout), alpha, t (s) }
 *   drawThing(ctx, thing, size, opt)   size = box height in px (itemH); ORIGIN = BOTTOM-CENTRE (stands on the island top centre).
 *                                      opt = { glow 0..1, wiggle −1..1 (no-no rock ±0.3 rad), rot, alpha, count (dots: the first
 *                                      `count` starfish ringed while counted aloud), shadow (default true), numeral, halo 0..1,
 *                                      night 0..1, direct (skip the bitmap cache) }
 *       thing = { kind 'obj'|'shape'|'dots'|'tile'|'animal', color?, obj? (alias `ocr`), shape?, n?, numeral?, animal?, text?, big? }
 *       obj ∈ ball (beach ball) | pail (sand pail) | shell (scallop) | kite | umbrella (beach umbrella); dots = STARFISH on a
 *       driftwood sign; big:false → drawn at size × 0.6
 *   drawLantern(ctx, thing, w, opt)    = the treasure-map STAMP: a round wax-seal badge, ORIGIN = its centre, w = diameter
 *                                      (stampH(w) = lanternH(w) = w). Colour things: a coloured ring + the thing's silhouette in
 *                                      its colour; others: numeral + starfish / text / animal. opt { glow 0..1, pop 0..1 (stamp-in
 *                                      squash, 1 = settled), swing (rad), t, alpha }.  Alias drawStamp.
 *   drawVine(ctx, map, opt)            = the TREASURE MAP on a driftwood post. map = layout.map {x0, y0, x1, y1}. opt { slots
 *                                      [{x,y}…] (stamp centres), mapX {x,y}, lit 0..1 (finale: route bright up to lit), x 0..1
 *                                      (X sparkle), postY (post foot, default y1 + 0.45·h), t, wind, rain, alpha }.
 *                                      Legacy form drawVine(ctx, x, y0, y1, opt) draws a 220 × 150 map centred on x.  Alias drawMap.
 *   drawPlatform(ctx, layout, opt)     = the SLINGSHOT BACK: both driftwood posts (rope wraps, sand mounds) + the kelp band's back
 *                                      strands from the tips to the leather pouch behind the rocket. layout.sling {lx, ly, rx, ry,
 *                                      postY} (or layout.pad → derived). opt { pouch {x, y} (default the rest point between the
 *                                      tips, 50 px under them), stretch 0..1, wob (band wobble amplitude, −1..1), t, glow }.
 *                                      Legacy drawPlatform(ctx, x0, x1, y, opt) → pad = ((x0+x1)/2 | opt.padX, y).  Alias drawSling.
 *   drawSlingFront(ctx, layout, opt)   the band's FRONT strands, drawn over the rocket's lower part; same opt.
 *   drawTrail(ctx, pts, opt)           soft cream dots every 22 px along pts; opt { alpha, lit 0..1 (+ sparkle head), t, night }
 *   drawAim(ctx, pts, opt)             the dotted aim ARC: round white dots with a soft shadow, growing towards the landing, a ring
 *                                      at the end; opt { t, alpha, snapped 0..1 (warm gold) }
 *   drawPuff(ctx, x, y, r, a, kind)    'puff' (cream ball) | 'spark' (warm 4-point) | 'bubble' (ring + highlight) | 'drop' (droplet)
 *   drawFirefly(ctx, x, y, r, a)       a small sparkle / glint (r = core radius; the glow reaches ≈ 3.2·r)
 *   drawRipple(ctx, x, y, r, a)        an elliptical water ripple ring (flatten 0.35)
 *   drawSplash(ctx, x, y, s, k)        a cartoon splash crown, s = width px, k 0..1 life (rises, falls, fades)
 *   drawWave(ctx, layout, k, dir)      the wipe: a big friendly foamy wave crossing the screen (layout.W × layout.H) along dir
 *                                      {x, y} (default +x); it covers the whole screen from k ≈ 0.42 to 0.58 (swap at 0.5)
 *   drawHomeBadge(ctx, home, r, opt)   farm|sea|ice|jungle|savanna; opt { a, pop }       (centred)
 *   drawIcon(ctx, choice, size)        centred: any thing, {kind:'color'}, {kind:'number', n} (numeral + starfish), {kind:'home'},
 *                                      {kind:'size', big, thing?}, {kind:'letter', text}
 *   drawHintHand(ctx, x, y, press, alpha, size?)  fingertip at (x, y), points UP-LEFT
 *   dotLayout(n, numeral), thingTop(thing, size), lanternH(w), isleBox(S), padRx(S), padRy(S), waterY(S), mapRoute(map, slots,
 *   mapX) → [{x, y}…] (the route polyline), slingPoints(layout, opt) → {tips, attach, pouch, ends, u}
 *
 * Things are designed in a 100-unit box (x −50..50, y −50..50) and shifted so their foot sits on the origin. Paths are cached
 * as Path2D. With a canvas factory every thing is rasterised once per thing + device-px bucket (×1.1 steps), every island body
 * once per (variant 0..3, palm, device-px bucket), the map parchment once per (size, device px). Without a canvas factory
 * everything is drawn as vectors (unit tests in node).
 */
(function (G) {
  'use strict';
  var CR = G.CR = G.CR || {};

  var TAU = Math.PI * 2, LW = 3.4;
  var FONT = 'ui-rounded, "Arial Rounded MT Bold", "SF Pro Rounded", Nunito, "Varela Round", system-ui, sans-serif';
  var FALLBACK = {
    red:    { base: '#E84A4A', dark: '#A8282E', light: '#F7A0A0' },
    blue:   { base: '#3C8DE8', dark: '#1F5BA8', light: '#A6CCF5' },
    yellow: { base: '#FFD23F', dark: '#C99A12', light: '#FFEB9C' },
    green:  { base: '#4CC26B', dark: '#2A8343', light: '#A8E6B8' },
    orange: { base: '#FF9A2E', dark: '#C4650C', light: '#FFCB8E' },
    purple: { base: '#8E44AD', dark: '#6840A8', light: '#D2BDF3' },
    pink:   { base: '#FF8FC0', dark: '#C9558A', light: '#FFCCE2' }
  };
  // DESIGN §3 island: sand top / shade / outline, the lighter landing circle (= "PAD": things stand on it)
  var SAND = { top: '#EED9A8', shade: '#D9BE86', line: '#A88B58', side: '#DDC28C', wet: '#C9AC78', hl: '#F8EBC9', speck: '#B99A64' };
  var LAND = '#F6EBCF';
  var PAD = { top: LAND, ring: '#E6D3A8', line: '#C9AE7A', shade: '#EEDDB8', hl: '#FFFAEC' };
  var SEA = { near: '#8FD3D1', far: '#5FB0BC', rain: '#7FA9AE', deep: '#3F8E98', foam: '#FFFFFF', shallow: '#D3F2EC', tint: '#4C9EA6' };
  var TUFT = { base: '#8FA878', line: '#5F7A52' };                               // grass tufts (muted sage, never answer green)
  var PALM = { trunk: '#A9845E', trunkLine: '#6E5236', ring: '#8E6C48', frond: '#7FA06C', frondLine: '#55703F', nut: '#8A5E3B' };
  var GOLD = '#F4D27A';
  var SIGN = { base: '#E9D8B6', dark: '#CFBB94', light: '#F7EEDB', line: '#9C7A5A' };   // driftwood sign (DESIGN §4.3)
  var POST = { base: '#B89470', dark: '#9A7856', light: '#D6B892', line: '#6E5236' };   // driftwood posts (slingshot, sign, map)
  var ROPE = { base: '#E6D3A8', line: '#A08A60' };
  var KELP = { base: '#7C8E4E', line: '#55633A', light: '#A3B474', bladder: '#8E9E5C' };
  var LEATHER = { base: '#8A6A4E', dark: '#6E5038', line: '#5E4632', stitch: '#C9AE84' };
  // starfish on the signs: a saturated coral-salmon that pops on the driftwood sign (a dark rim carries the outline ≥ 7:1 vs
  // #E9D8B6; integrator fix for visual QA P2-3) — RGB distance > 60 from every answer colour (between red and orange, paler)
  var STAR = { base: '#EE8766', dark: '#D06A4C', light: '#FAC0A6', dots: '#FCE6D6', line: '#6E2E1A' };
  var STAMP = { base: '#F3E6CC', shade: '#E3D0AE', rim: '#B08A62', ink: '#8E6A46' };
  var MAP = { paper: '#F1E2BD', edge: '#C9AE7A', line: '#8E7046', ink: '#8E7046', faint: '#B39A70', wave: '#8FB3AD', x: '#E8C25A', lit: '#E8B040' };
  var FLAG = { cloth: '#F6EEDC', line: '#9C7A5A', shell: '#C99A5E', scute: '#B07E46', shellLine: '#7A5530', pole: '#B89470', poleLine: '#6E5236' };
  var CREAMB = { base: '#FBF3E0', dark: '#E6D7B8', light: '#FFFFFF' };          // cream panels / stripes of ball, umbrella
  var INK = '#3A3640';
  var OBJS = ['ball', 'pail', 'shell', 'kite', 'umbrella'];
  var SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'oval', 'rect', 'diamond'];
  var ANIMALS = ['cow', 'pig', 'sheep', 'duck', 'hen', 'horse', 'goat', 'crab', 'penguin', 'lion', 'monkey', 'fishbowl'];
  var HOMES = ['farm', 'sea', 'ice', 'jungle', 'savanna'];
  var KINDS = ['obj', 'shape', 'dots', 'tile', 'animal'];
  var SMALL = 0.6, NV = 4;

  // ---------------------------------------------------------------- colour helpers
  function rgb(h) { h = String(h).replace('#', ''); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
  function mix(a, b, t) {
    var A = rgb(a), B = rgb(b), o = '#';
    for (var i = 0; i < 3; i++) { var v = Math.round(A[i] + (B[i] - A[i]) * t); o += (v < 16 ? '0' : '') + v.toString(16); }
    return o.toUpperCase();
  }
  function rgba(hex, a) { var c = rgb(hex); a = +a; if (!(a > 0)) a = 0; if (a > 1) a = 1; return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a.toFixed(3) + ')'; }
  function clamp01(v) { v = +v || 0; return v < 0 ? 0 : v > 1 ? 1 : v; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function num(v, d) { v = +v; return isFinite(v) ? v : d; }
  function okHex(h) { return /^#[0-9A-Fa-f]{6}$/.test(h || ''); }
  function pal(name) {
    var P = CR.PALETTE, c = P && P[name] && okHex(P[name].base) && okHex(P[name].dark) && okHex(P[name].light) ? P[name] : FALLBACK[name];
    return c || null;
  }
  function lum(h) { var c = rgb(h).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  var LINES = { '#FFD23F': '#7A5600', '#FF9A2E': '#8A4600', '#FF8FC0': '#9A3A6A', '#4CC26B': '#1E6A34' }, lineMemo = {};
  /** outline of an answer colour: a darker tone of the fill, ≥ 3:1 against the cream landing circle AND the sand */
  function lineOf(c) {
    var k = String(c.base).toUpperCase() + c.dark;
    if (lineMemo[k]) return lineMemo[k];
    var l = LINES[String(c.base).toUpperCase()] || c.dark, i = 0;
    while ((contrast(l, LAND) < 3.05 || contrast(l, SAND.top) < 3.05) && i++ < 14) l = mix(l, '#1E1812', 0.14);
    return (lineMemo[k] = l);
  }
  function shadeOf(c) { return mix(c.base, c.dark, 0.34); }
  function hash(i) { var x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

  // ---------------------------------------------------------------- path recorder (bbox) + Path2D cache
  function Rec() { this.x0 = 1e9; this.y0 = 1e9; this.x1 = -1e9; this.y1 = -1e9; this.px = 0; this.py = 0; }
  Rec.prototype._p = function (x, y) { if (x < this.x0) this.x0 = x; if (x > this.x1) this.x1 = x; if (y < this.y0) this.y0 = y; if (y > this.y1) this.y1 = y; };
  Rec.prototype.moveTo = function (x, y) { this._p(x, y); this.px = x; this.py = y; };
  Rec.prototype.lineTo = function (x, y) { this._p(x, y); this.px = x; this.py = y; };
  Rec.prototype.quadraticCurveTo = function (cx, cy, x, y) {
    for (var i = 1; i <= 8; i++) { var t = i / 8, u = 1 - t; this._p(u * u * this.px + 2 * u * t * cx + t * t * x, u * u * this.py + 2 * u * t * cy + t * t * y); }
    this.px = x; this.py = y;
  };
  Rec.prototype.bezierCurveTo = function (ax, ay, bx, by, x, y) {
    for (var i = 1; i <= 12; i++) {
      var t = i / 12, u = 1 - t;
      this._p(u * u * u * this.px + 3 * u * u * t * ax + 3 * u * t * t * bx + t * t * t * x, u * u * u * this.py + 3 * u * u * t * ay + 3 * u * t * t * by + t * t * t * y);
    }
    this.px = x; this.py = y;
  };
  Rec.prototype.ellipse = function (x, y, rx, ry, rot, a0, a1, ccw) {
    var d = a1 - a0;
    if (!ccw) { while (d < 0) d += TAU; } else { while (d > 0) d -= TAU; }
    if (Math.abs(d) > TAU) d = d > 0 ? TAU : -TAU;
    var cr = Math.cos(rot), sr = Math.sin(rot), ex = 0, ey = 0;
    for (var i = 0; i <= 32; i++) {
      var a = a0 + d * i / 32; ex = rx * Math.cos(a); ey = ry * Math.sin(a);
      this._p(x + ex * cr - ey * sr, y + ex * sr + ey * cr);
    }
    this.px = x + ex * cr - ey * sr; this.py = y + ex * sr + ey * cr;
  };
  Rec.prototype.arc = function (x, y, r, a0, a1, ccw) { this.ellipse(x, y, r, r, 0, a0, a1, ccw); };
  Rec.prototype.closePath = function () {};
  Rec.prototype.rect = function (x, y, w, h) { this._p(x, y); this._p(x + w, y + h); };

  function circ(t, x, y, r) { t.moveTo(x + r, y); t.arc(x, y, r, 0, TAU); t.closePath(); }
  function ell(t, x, y, rx, ry, rot) { rot = rot || 0; t.moveTo(x + rx * Math.cos(rot), y + rx * Math.sin(rot)); t.ellipse(x, y, rx, ry, rot, 0, TAU); t.closePath(); }
  function rrect(t, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    t.moveTo(x + r, y); t.lineTo(x + w - r, y); t.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
    t.lineTo(x + w, y + h - r); t.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    t.lineTo(x + r, y + h); t.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
    t.lineTo(x, y + r); t.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5); t.closePath();
  }
  function rpoly(t, pts, r) {
    var n = pts.length;
    for (var i = 0; i < n; i++) {
      var p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], ri = typeof r === 'number' ? r : (r ? r[i] : 0);
      var d0 = Math.hypot(p0[0] - p1[0], p0[1] - p1[1]) || 1, d2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) || 1;
      var k0 = Math.min(ri, d0 / 2) / d0, k2 = Math.min(ri, d2 / 2) / d2;
      var ax = p1[0] + (p0[0] - p1[0]) * k0, ay = p1[1] + (p0[1] - p1[1]) * k0, bx = p1[0] + (p2[0] - p1[0]) * k2, by = p1[1] + (p2[1] - p1[1]) * k2;
      if (i === 0) t.moveTo(ax, ay); else t.lineTo(ax, ay);
      t.quadraticCurveTo(p1[0], p1[1], bx, by);
    }
    t.closePath();
  }
  function smooth(t, pts) {   // a closed curve through the midpoints (quadratic B-spline): no corners
    var n = pts.length, m = function (i) { var a = pts[(i + n) % n], b = pts[(i + 1 + n) % n]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
    var s0 = m(0); t.moveTo(s0[0], s0[1]);
    for (var i = 1; i <= n; i++) { var c = pts[i % n], e = m(i); t.quadraticCurveTo(c[0], c[1], e[0], e[1]); }
    t.closePath();
  }
  function poly(t, pts) { t.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) t.lineTo(pts[i][0], pts[i][1]); t.closePath(); }
  function starPts(cx, cy, ro, ri) {
    var pts = [];
    for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? ri : ro; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    return pts;
  }

  function hasP2D() { return typeof Path2D !== 'undefined'; }
  var pcache = {}, pN = 0, bcache = {};
  function P(key, build) {
    if (!hasP2D()) return build;
    var p = pcache[key];
    if (!p) { if (pN > 3000) { pcache = {}; pN = 0; } p = pcache[key] = new Path2D(); build(p); pN++; }
    return p;
  }
  function fillP(ctx, p) { if (typeof p === 'function') { ctx.beginPath(); p(ctx); ctx.fill(); } else ctx.fill(p); }
  function strokeP(ctx, p) { if (typeof p === 'function') { ctx.beginPath(); p(ctx); ctx.stroke(); } else ctx.stroke(p); }
  function clipP(ctx, p) { if (typeof p === 'function') { ctx.beginPath(); p(ctx); ctx.clip(); } else ctx.clip(p); }
  function bbox(key, build) { var b = bcache[key]; if (!b) { var r = new Rec(); build(r); b = bcache[key] = { x: r.x0, y: r.y0, w: r.x1 - r.x0, h: r.y1 - r.y0 }; } return b; }

  /** one-step cel shading: base, a shade crescent lower-right, a soft highlight upper-left, the outline */
  function cel(ctx, key, build, c, o) {
    o = o || {};
    var p = P(key, build), b = bbox(key, build), s = o.s != null ? o.s : Math.max(1.5, Math.min(6.5, Math.min(b.w, b.h) * 0.12));
    ctx.fillStyle = c.base; fillP(ctx, p);
    ctx.save(); clipP(ctx, p);
    if (s) {
      ctx.fillStyle = o.shade || shadeOf(c); ctx.fillRect(b.x - 4, b.y - 4, b.w + 8, b.h + 8);
      ctx.translate(-s, -s * 1.05); ctx.fillStyle = c.base; fillP(ctx, p); ctx.translate(s, s * 1.05);
    }
    if (o.hl !== false) {
      var h = o.hl || [b.x + b.w * 0.3, b.y + b.h * 0.24, Math.max(1, b.w * 0.13), Math.max(0.8, b.h * 0.07), -0.6];
      ctx.fillStyle = o.hlc || rgba(mix(c.light, '#FFFFFF', 0.45), 0.85);
      ctx.beginPath(); ell(ctx, h[0], h[1], h[2], h[3], h[4] || 0); ctx.fill();
    }
    if (o.inner) o.inner(ctx, b);
    ctx.restore();
    if (o.line !== false) { ctx.strokeStyle = o.line || lineOf(c); ctx.lineWidth = o.lw || LW; strokeP(ctx, p); }
    return p;
  }
  function dot(ctx, x, y, r, col) { ctx.fillStyle = col; ctx.beginPath(); circ(ctx, x, y, r); ctx.fill(); }
  function oval(ctx, x, y, rx, ry, rot, col) { ctx.fillStyle = col; ctx.beginPath(); ell(ctx, x, y, rx, ry, rot); ctx.fill(); }
  function sparkle(ctx, x, y, r, col) {
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r); ctx.closePath(); ctx.fill();
  }
  function eye(ctx, x, y, r) {
    oval(ctx, x, y, r, r * 1.12, 0, '#2F2A3A');
    dot(ctx, x - r * 0.3, y - r * 0.4, r * 0.42, '#FFFFFF');
  }
  function leafPath(g, x, y, len, wid, a) {   // a pointed leaf from (x, y) along angle a
    var c = Math.cos(a), s = Math.sin(a), px = -s, py = c;
    g.moveTo(x, y);
    g.quadraticCurveTo(x + c * len * 0.5 + px * wid, y + s * len * 0.5 + py * wid, x + c * len, y + s * len);
    g.quadraticCurveTo(x + c * len * 0.5 - px * wid, y + s * len * 0.5 - py * wid, x, y);
    g.closePath();
  }
  function leaf(g, x, y, len, wid, a, fill, line, lw) {
    g.beginPath(); leafPath(g, x, y, len, wid, a);
    g.fillStyle = fill; g.fill(); g.strokeStyle = line; g.lineWidth = lw || 1.6; g.stroke();
    g.strokeStyle = rgba(line, 0.6); g.lineWidth = (lw || 1.6) * 0.6;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len * 0.8, y + Math.sin(a) * len * 0.8); g.stroke();
  }

  // ---------------------------------------------------------------- DOM helpers (lazy, node-safe)
  function canDOM() {
    return (typeof document !== 'undefined' && !!document && typeof document.createElement === 'function') || typeof OffscreenCanvas !== 'undefined';
  }
  function makeCanvas(w, h) {
    w = Math.max(1, Math.ceil(w)); h = Math.max(1, Math.ceil(h));
    if (typeof document !== 'undefined' && document && typeof document.createElement === 'function') {
      var c = document.createElement('canvas'); c.width = w; c.height = h; return c;
    }
    return new OffscreenCanvas(w, h);
  }
  function devScale(ctx) {
    var m = null;
    try { m = ctx.getTransform ? ctx.getTransform() : null; } catch (e) { m = null; }
    var k = m ? Math.max(Math.hypot(m.a, m.b), Math.hypot(m.c, m.d)) : 0;
    return k > 0 && isFinite(k) ? k : (G.devicePixelRatio || 1);
  }
  var BK = 1.1, LBK = Math.log(BK);
  function bucket(px, lo, hi) { px = Math.max(lo, Math.min(hi, px)); return Math.pow(BK, Math.ceil(Math.log(px) / LBK - 1e-9)); }
  var stats = { thingBuilt: 0, thingHit: 0, isleBuilt: 0, isleHit: 0, mapBuilt: 0, mapHit: 0 };
  var scache = {}, sN = 0;          // bitmap cache, cleared when it grows past 260 entries
  function sget(key) { return scache[key] || null; }
  function sput(key, c) { if (sN > 260) { scache = {}; sN = 0; } scache[key] = c; sN++; return c; }
  /** a cached bitmap of a design drawn in a box of `units` × `units` design units centred on (0, 0); drawn back at that size */
  function boxSprite(ctx, key, units, devPerUnit, draw, st) {
    var devPx = bucket(units * devPerUnit, 12, 1400), u = devPx / units, k2 = key + '|' + devPx.toFixed(1);
    var c = sget(k2);
    if (c) { stats[st + 'Hit']++; }
    else {
      try {
        c = makeCanvas(devPx, devPx);
        var g = c.getContext('2d');
        if (!g) c = null;
        else { g.setTransform(u, 0, 0, u, devPx / 2, devPx / 2); g.lineJoin = 'round'; g.lineCap = 'round'; draw(g); stats[st + 'Built']++; sput(k2, c); }
      } catch (e) { c = null; }
    }
    if (!c) return false;
    ctx.drawImage(c, -units / 2, -units / 2, units, units);
    return true;
  }

  // ================================================================= OBJS (painted in the answer colour; centred 100 box)
  var OBJ = {};
  // ---- ball: a beach ball — five panels from pole to pole: colour, cream, COLOUR, cream, colour (colour dominant), a cream cap
  var BLC = [0, 7], BLR = 40, BLT = [-9, -31], BLB = [9, 45];
  var blBody = function (t) { circ(t, BLC[0], BLC[1], BLR); };
  function meridian(t, d, back) {   // a curve from the top pole to the bottom pole bulging sideways by d (quadratic, control 2·d)
    var mx = (BLT[0] + BLB[0]) / 2 + 2 * d, my = (BLT[1] + BLB[1]) / 2;
    if (!back) { t.moveTo(BLT[0], BLT[1]); t.quadraticCurveTo(mx, my, BLB[0], BLB[1]); }
    else t.quadraticCurveTo(mx, my, BLT[0], BLT[1]);
  }
  function blPanel(a, b) { return function (t) { meridian(t, a, false); meridian(t, b, true); t.closePath(); }; }
  var blPanelL = blPanel(-38, -19), blPanelR = blPanel(19, 38);
  OBJ.ball = {
    sil: blBody,
    draw: function (ctx, c) {
      var L = lineOf(c);
      cel(ctx, 'bl.body', blBody, c, {
        s: 0, hl: false, line: false,
        inner: function (x) {
          // the two cream panels
          x.fillStyle = CREAMB.base; fillP(x, P('bl.pl', blPanelL)); fillP(x, P('bl.pr', blPanelR));
          // seams
          x.strokeStyle = rgba(L, 0.55); x.lineWidth = 1.8;
          [-38, -19, 19, 38].forEach(function (d) { x.beginPath(); meridian(x, d, false); x.stroke(); });
          // one-step shade: a crescent lower-right over everything
          x.fillStyle = 'rgba(70,40,30,0.16)'; x.beginPath(); circ(x, BLC[0], BLC[1], BLR + 1); ell(x, BLC[0] - 7, BLC[1] - 7, BLR - 1, BLR - 2, 0); x.fill('evenodd');
          // the cream cap at the top pole + highlight
          dot(x, BLT[0] + 1.5, BLT[1] + 3.5, 6.2, CREAMB.base);
          x.strokeStyle = rgba(L, 0.7); x.lineWidth = 1.8; x.beginPath(); circ(x, BLT[0] + 1.5, BLT[1] + 3.5, 6.2); x.stroke();
          oval(x, -20, -12, 8, 4.2, -0.7, 'rgba(255,255,255,0.8)');
          dot(x, -27, -2, 2.2, 'rgba(255,255,255,0.7)');
        }
      });
      ctx.strokeStyle = L; ctx.lineWidth = LW; strokeP(ctx, P('bl.body', blBody));
    }
  };
  // ---- pail: a sand pail in the colour, a cream wave band, a darker inside, a handle arching over it
  var paBody = function (t) { rpoly(t, [[-35, -18], [35, -18], [26, 45], [-26, 45]], [3, 3, 7, 7]); };
  var paRim = function (t) { ell(t, 0, -18, 36, 8.5, 0); };
  var paIn = function (t) { ell(t, 0, -18, 31, 6, 0); };
  var paHandle = function (t) { t.moveTo(-31, -12); t.bezierCurveTo(-34, -56, 34, -56, 31, -12); };
  var paBand = function (t) {
    t.moveTo(-40, 6);
    for (var i = 0; i <= 8; i++) { var x0 = -40 + i * 10; t.quadraticCurveTo(x0 + 5, 2 + (i % 2 ? 4 : -4), x0 + 10, 6); }
    t.lineTo(40, 17);
    for (var j = 8; j >= 0; j--) { var x1 = -40 + j * 10; t.quadraticCurveTo(x1 + 5, 13 + (j % 2 ? 4 : -4), x1, 17); }
    t.closePath();
  };
  OBJ.pail = {
    sil: function (t) { paBody(t); paRim(t); rrect(t, -34, -50, 68, 8, 3); },
    icon: function (t) { paBody(t); paRim(t); },
    draw: function (ctx, c) {
      var L = lineOf(c);
      // handle (behind the rim at its ends)
      ctx.lineCap = 'round';
      ctx.strokeStyle = L; ctx.lineWidth = 6.4; strokeP(ctx, P('pa.h', paHandle));
      ctx.strokeStyle = mix(c.base, c.light, 0.25); ctx.lineWidth = 2.8; strokeP(ctx, P('pa.h', paHandle));
      cel(ctx, 'pa.body', paBody, c, {
        s: 5.5, hl: [-22, 4, 3.6, 14, 0.12],
        inner: function (x) {
          x.fillStyle = CREAMB.base; fillP(x, P('pa.band', paBand));
          x.strokeStyle = rgba(c.dark, 0.35); x.lineWidth = 1.2; strokeP(x, P('pa.band', paBand));
          x.fillStyle = 'rgba(70,40,30,0.12)'; x.fillRect(14, -20, 30, 70);
          // a tiny cream starfish-free decal: two dots
          dot(x, 12, 30, 2.6, rgba(CREAMB.base, 0.9)); dot(x, 19, 34, 1.8, rgba(CREAMB.base, 0.9));
        }
      });
      // rim: a lighter lip + the darker inside
      ctx.fillStyle = mix(c.base, c.light, 0.4); fillP(ctx, P('pa.rim', paRim));
      ctx.fillStyle = mix(c.dark, '#3A2A20', 0.3); fillP(ctx, P('pa.in', paIn));
      ctx.save(); clipP(ctx, P('pa.in', paIn)); oval(ctx, 4, -15, 30, 5, 0, mix(c.dark, c.base, 0.35)); ctx.restore();
      ctx.strokeStyle = L; ctx.lineWidth = 2.4; strokeP(ctx, P('pa.in', paIn));
      ctx.strokeStyle = L; ctx.lineWidth = LW; strokeP(ctx, P('pa.rim', paRim));
      // handle rivets
      dot(ctx, -31, -12, 3.4, L); dot(ctx, 31, -12, 3.4, L); dot(ctx, -31.6, -12.8, 1.4, 'rgba(255,255,255,0.7)'); dot(ctx, 30.4, -12.8, 1.4, 'rgba(255,255,255,0.7)');
    }
  };
  // ---- shell: a scallop seashell — a ribbed fan with a scalloped edge and two little "ears" at the hinge
  var SHC = [0, 40], SHN = 7;
  function shFanPts() {
    var pts = [];
    for (var i = 0; i <= SHN; i++) { var a = -5 * Math.PI / 6 + i * (2 * Math.PI / 3) / SHN; pts.push([SHC[0] + 49 * Math.cos(a), SHC[1] + 80 * Math.sin(a)]); }
    return pts;
  }
  var SHV = shFanPts();
  var shFan = function (t) {
    t.moveTo(-7, 41); t.lineTo(SHV[0][0], SHV[0][1]);
    for (var i = 0; i < SHN; i++) {
      var a = SHV[i], b = SHV[i + 1], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = mx - SHC[0], dy = my - SHC[1], d = Math.hypot(dx, dy) || 1;
      t.quadraticCurveTo(mx + dx / d * 9, my + dy / d * 9, b[0], b[1]);
    }
    t.lineTo(7, 41); t.closePath();
  };
  var shEars = function (t) { rpoly(t, [[-19, 35], [19, 35], [12, 47], [-12, 47]], [3, 3, 3, 3]); };   // the hinge (one piece: never reads as feet)
  OBJ.shell = {
    sil: function (t) { shFan(t); shEars(t); },
    icon: function (t) { shFan(t); shEars(t); },
    draw: function (ctx, c) {
      var L = lineOf(c);
      cel(ctx, 'sh.ears', shEars, c, { s: 2, hl: false, lw: 2.8, shade: mix(c.base, c.dark, 0.5) });
      cel(ctx, 'sh.fan', shFan, c, {
        s: 5, hl: false,
        inner: function (x) {
          // lighter ridges between the ribs (every other wedge), then the ribs
          x.fillStyle = rgba(mix(c.light, '#FFFFFF', 0.25), 0.55);
          for (var i = 0; i < SHN; i += 2) {
            var a = SHV[i], b = SHV[i + 1];
            x.beginPath(); x.moveTo(SHC[0], SHC[1]); x.lineTo(a[0] * 1.15, SHC[1] + (a[1] - SHC[1]) * 1.15); x.lineTo(b[0] * 1.15, SHC[1] + (b[1] - SHC[1]) * 1.15); x.closePath(); x.fill();
          }
          x.strokeStyle = rgba(c.dark, 0.6); x.lineWidth = 1.8; x.beginPath();
          for (var j = 1; j < SHN; j++) { var p = SHV[j]; x.moveTo(SHC[0], SHC[1] - 2); x.lineTo(SHC[0] + (p[0] - SHC[0]) * 0.97, SHC[1] + (p[1] - SHC[1]) * 0.97); }
          x.stroke();
          // growth lines (arcs) + a highlight
          x.strokeStyle = rgba(c.dark, 0.28); x.lineWidth = 1.3;
          [0.42, 0.7].forEach(function (f) { x.beginPath(); x.ellipse(SHC[0], SHC[1], 49 * f, 80 * f, 0, -5 * Math.PI / 6, -Math.PI / 6, false); x.stroke(); });
          oval(x, -18, -14, 7, 3.4, -0.8, 'rgba(255,255,255,0.75)');
        }
      });
      dot(ctx, 0, 40, 2.4, L);
      ctx.strokeStyle = L; ctx.lineWidth = LW; strokeP(ctx, P('sh.fan', shFan));
    }
  };
  // ---- kite: a diamond kite in the colour (two light panels, cross spars) whose bow tail curls down onto the island
  var KT = [0, -50], KR = [37, -16], KB = [0, 23], KL = [-37, -16], KY = -16;
  var ktBody = function (t) { rpoly(t, [KT, KR, KB, KL], [5, 5, 6, 5]); };
  var ktTail = function (t) { t.moveTo(0, 22); t.bezierCurveTo(-10, 30, 10, 35, 1, 41); t.bezierCurveTo(-5, 45, 3, 48.5, 10, 47.5); };
  function bowAt(t, x, y, r, s) {   // a bowtie: two rounded triangles meeting at (x, y), tilted by r
    var c = Math.cos(r), sn = Math.sin(r), p = function (u, v) { return [x + u * c - v * sn, y + u * sn + v * c]; };
    rpoly(t, [p(0, 0), p(-s, -s * 0.62), p(-s, s * 0.62)], [1.2, 2, 2]);
    rpoly(t, [p(0, 0), p(s, -s * 0.62), p(s, s * 0.62)], [1.2, 2, 2]);
  }
  var ktBows = function (t) { bowAt(t, -3, 31, 0.35, 7.5); bowAt(t, 3.5, 41.5, -0.3, 6.5); };
  OBJ.kite = {
    sil: function (t) { ktBody(t); rrect(t, -11, 20, 22, 29, 6); },
    icon: function (t) { ktBody(t); bowAt(t, -3, 33, 0.35, 10); rrect(t, -2.4, 20, 4.8, 12, 2); },
    draw: function (ctx, c) {
      var L = lineOf(c);
      ctx.lineCap = 'round';
      ctx.strokeStyle = L; ctx.lineWidth = 4.6; strokeP(ctx, P('kt.tail', ktTail));
      ctx.strokeStyle = mix(c.light, '#FFFFFF', 0.35); ctx.lineWidth = 2; strokeP(ctx, P('kt.tail', ktTail));
      cel(ctx, 'kt.bows', ktBows, c, { s: 1.6, hl: false, lw: 2.6 });
      dot(ctx, -3, 31, 2.2, c.dark); dot(ctx, 3.5, 41.5, 2, c.dark);
      cel(ctx, 'kt.body', ktBody, c, {
        s: 4.4, hl: false,
        inner: function (x) {
          x.fillStyle = mix(c.base, c.light, 0.62);
          x.beginPath(); x.moveTo(KT[0], KT[1]); x.lineTo(0, KY); x.lineTo(KL[0], KL[1]); x.closePath(); x.fill();
          x.beginPath(); x.moveTo(0, KY); x.lineTo(KR[0], KR[1]); x.lineTo(KB[0], KB[1]); x.closePath(); x.fill();
          x.strokeStyle = rgba(c.dark, 0.85); x.lineWidth = 2.4;
          x.beginPath(); x.moveTo(0, -48); x.lineTo(0, 21); x.moveTo(-35, KY); x.lineTo(35, KY); x.stroke();
          oval(x, -13, -31, 6, 2.8, -0.75, 'rgba(255,255,255,0.75)');
        }
      });
      dot(ctx, 0, KY, 2.8, L);
    }
  };
  // ---- umbrella: a beach umbrella — a scalloped dome in colour + cream gores (colour, cream, COLOUR, cream, colour), a cream pole
  var UMX = 48, UMY = -12, UAP = [0, -47], UMJ = [-48, -28.8, -9.6, 9.6, 28.8, 48];
  var umCanopy = function (t) {
    t.moveTo(-UMX, UMY);
    t.bezierCurveTo(-47, -36, -25, UAP[1], 0, UAP[1]);
    t.bezierCurveTo(25, UAP[1], 47, -36, UMX, UMY);
    for (var i = UMJ.length - 1; i > 0; i--) t.quadraticCurveTo((UMJ[i] + UMJ[i - 1]) / 2, UMY + 9, UMJ[i - 1], UMY);
    t.closePath();
  };
  function umGore(i) { return function (t) { t.moveTo(UAP[0], UAP[1] - 4); t.lineTo(UMJ[i] * 1.25, UMY + 12); t.lineTo(UMJ[i + 1] * 1.25, UMY + 12); t.closePath(); }; }
  var umPole = function (t) { rrect(t, -3.2, -44, 6.4, 92, 3.2); };
  OBJ.umbrella = {
    sil: function (t) { umCanopy(t); umPole(t); rrect(t, -4, UAP[1] - 5, 8, 6, 3); },
    icon: function (t) { umCanopy(t); rrect(t, -3.5, -14, 7, 58, 3.5); },
    draw: function (ctx, c) {
      var L = lineOf(c);
      // pole
      ctx.fillStyle = CREAMB.base; fillP(ctx, P('um.pole', umPole));
      ctx.fillStyle = CREAMB.dark; ctx.fillRect(0.6, -40, 2.4, 86);
      ctx.strokeStyle = POST.line; ctx.lineWidth = 2.4; strokeP(ctx, P('um.pole', umPole));
      cel(ctx, 'um.can', umCanopy, c, {
        s: 4.6, hl: false,
        inner: function (x) {
          x.fillStyle = CREAMB.base; fillP(x, P('um.g1', umGore(1))); fillP(x, P('um.g3', umGore(3)));
          x.fillStyle = 'rgba(70,40,30,0.14)'; x.beginPath(); x.moveTo(0, UAP[1]); x.bezierCurveTo(25, UAP[1], 47, -36, UMX, UMY); x.lineTo(UMX, UMY + 12); x.lineTo(16, UMY + 12); x.closePath(); x.fill();
          x.strokeStyle = rgba(L, 0.5); x.lineWidth = 1.6; x.beginPath();
          for (var i = 1; i < UMJ.length - 1; i++) { x.moveTo(UAP[0], UAP[1]); x.lineTo(UMJ[i], UMY); }
          x.stroke();
          oval(x, -22, -33, 9, 3.6, -0.5, 'rgba(255,255,255,0.7)');
        }
      });
      // finial
      dot(ctx, 0, UAP[1] - 2, 4.2, L); dot(ctx, -1.1, UAP[1] - 3.2, 1.5, 'rgba(255,255,255,0.8)');
    }
  };
  function objName(th) { return th ? (th.obj != null ? th.obj : th.ocr) : null; }
  function objOf(th) { var o = objName(th); return OBJ[o] ? o : 'ball'; }

  // ================================================================= SHAPES (chunky cookies standing up)
  var heartS = function (t) {
    var X = function (x) { return x * 0.9; }, Y = function (y) { return (y - 56) * 0.92; };
    t.moveTo(X(0), Y(96));
    t.bezierCurveTo(X(-14), Y(85), X(-46.5), Y(66), X(-46.5), Y(39));
    t.bezierCurveTo(X(-46.5), Y(23), X(-35), Y(14), X(-23), Y(14));
    t.bezierCurveTo(X(-11), Y(14), X(-3), Y(21), X(0), Y(30));
    t.bezierCurveTo(X(3), Y(21), X(11), Y(14), X(23), Y(14));
    t.bezierCurveTo(X(35), Y(14), X(46.5), Y(23), X(46.5), Y(39));
    t.bezierCurveTo(X(46.5), Y(66), X(14), Y(85), X(0), Y(96));
    t.closePath();
  };
  var SHP = {
    circle:   function (t) { circ(t, 0, 0, 40); },
    square:   function (t) { rrect(t, -36, -36, 72, 72, 9); },
    triangle: function (t) { rpoly(t, [[0, -44], [47, 36], [-47, 36]], [9, 8, 8]); },
    star:     function (t) { rpoly(t, starPts(0, 3, 48, 21.5), [5, 2.5, 5, 2.5, 5, 2.5, 5, 2.5, 5, 2.5]); },
    heart:    heartS,
    oval:     function (t) { ell(t, 0, -2, 27, 42, 0); },
    rect:     function (t) { rrect(t, -47, -24, 94, 48, 9); },
    diamond:  function (t) { rpoly(t, [[0, -47], [34, -2], [0, 43], [-34, -2]], [7, 6, 7, 6]); }
  };
  function shapeOf(th) { return SHP[th.shape] ? th.shape : 'circle'; }
  var DEPTH = 6;   // cookie thickness: the side shows below
  function drawShape(ctx, th, c) {
    var s = shapeOf(th), key = 'shp.' + s, b = SHP[s];
    ctx.save(); ctx.translate(0, DEPTH);
    ctx.fillStyle = mix(c.base, c.dark, 0.62); fillP(ctx, P(key, b));
    ctx.strokeStyle = lineOf(c); ctx.lineWidth = LW; strokeP(ctx, P(key, b));
    ctx.restore();
    ctx.save(); ctx.translate(0, DEPTH / 2);
    ctx.strokeStyle = mix(c.base, c.dark, 0.62); ctx.lineWidth = 6; strokeP(ctx, P(key, b));
    ctx.restore();
    var bb = bbox(key, b);
    cel(ctx, key, b, c, {
      s: 4.4, hl: false,
      inner: function (x) {
        x.save(); x.translate(-1.4, -1.4); x.strokeStyle = rgba(mix(c.light, '#FFFFFF', 0.35), 0.75); x.lineWidth = 5.4; strokeP(x, P(key, b)); x.restore();
        x.fillStyle = rgba(mix(c.light, '#FFFFFF', 0.5), 0.9);
        x.beginPath(); ell(x, bb.x + bb.w * 0.33, bb.y + bb.h * 0.3, Math.max(2.4, bb.w * 0.1), Math.max(1.6, bb.h * 0.055), -0.7); x.fill();
        sparkle(x, bb.x + bb.w * 0.52, bb.y + bb.h * 0.25, 3.4, 'rgba(255,255,255,0.9)');
      }
    });
  }

  // ================================================================= DRIFTWOOD SIGN (dots + tiles)
  var sgDisc = function (t) { circ(t, 0, -9, 41); };
  var sgTall = function (t) { rrect(t, -43, -51, 86, 86, 24); };
  var sgWide = function (t) { rrect(t, -58, -38, 116, 68, 26); };
  var sgBoard = function (t) { rrect(t, -60, -40, 120, 72, 24); };   // 7–12 starfish: two rows (a ten-frame), drawn ×1.45
  var SIGNS = {
    disc: { path: sgDisc, key: 'sg.disc', inner: function (t) { circ(t, 0, -9, 34.5); }, knot: [26, 14] },
    tall: { path: sgTall, key: 'sg.tall', inner: function (t) { rrect(t, -37, -45, 74, 74, 19); }, knot: [30, 22] },
    wide: { path: sgWide, key: 'sg.wide', inner: function (t) { rrect(t, -52, -32, 104, 56, 21); }, knot: [46, 16] },
    board: { path: sgBoard, key: 'sg.board', inner: function (t) { rrect(t, -55, -35, 110, 62, 20); }, knot: [48, 18] }
  };
  var sgPost = function (t) { rpoly(t, [[-6, 14], [7, 14], [7.5, 50], [-7, 50]], [3, 3, 2, 2]); };
  function drawSign(ctx, kind) {
    var S = SIGNS[kind];
    cel(ctx, 'sg.post', sgPost, POST, { s: 2.4, line: POST.line, lw: 2.8, hl: false,
      inner: function (x) { x.strokeStyle = rgba(POST.line, 0.45); x.lineWidth = 1.1; x.beginPath(); x.moveTo(-2, 18); x.lineTo(-2.5, 48); x.moveTo(3, 20); x.lineTo(3.4, 46); x.stroke(); } });
    cel(ctx, S.key, S.path, SIGN, {
      s: 4.2, line: SIGN.line, lw: LW, hl: false,
      inner: function (x) {
        // driftwood: a soft weathered inner rim, long grain lines, one knot — keeps the face calm for the starfish
        x.strokeStyle = rgba('#BFA67E', 0.75); x.lineWidth = 2; strokeP(x, P(S.key + '.in', S.inner));
        x.strokeStyle = rgba('#C8B08A', 0.55); x.lineWidth = 1.3; x.beginPath();
        x.moveTo(-34, -38); x.bezierCurveTo(-14, -42, 6, -34, 30, -38); x.moveTo(-38, 24); x.bezierCurveTo(-10, 29, 8, 20, 34, 25);
        x.moveTo(-40, 5); x.quadraticCurveTo(-44, -6, -38, -18);
        x.stroke();
        var kx = S.knot[0], ky = S.knot[1];
        oval(x, kx, ky, 3.6, 2.2, -0.3, rgba('#A88B66', 0.5)); x.strokeStyle = rgba('#A88B66', 0.6); x.lineWidth = 1; x.beginPath(); ell(x, kx, ky, 6, 3.8, -0.3); x.stroke();
        oval(x, -20, kind === 'wide' ? -24 : kind === 'board' ? -30 : -38, 11, 3.6, -0.35, 'rgba(255,255,255,0.6)');
      }
    });
    dot(ctx, 0, kind === 'tall' ? -46 : kind === 'wide' ? -31 : kind === 'board' ? -36.5 : -45, 2.4, '#8E7A62');   // the nail
  }
  // ---- dot layouts (in dot-radius units; centre spacing ≥ 2.75 → gap ≥ 0.75·r: every starfish clearly separate)
  var HX = 2.8, HY = 2.65, DD = 1.98;
  var DOPT = {
    1: [[[0, 0]]], 2: [[2]], 3: ['d3', [3]], 4: [[2, 2]], 5: ['d5', [3, 2]], 6: [[3, 3], [2, 2, 2]], 7: [[2, 3, 2], [4, 3]], 8: [[3, 2, 3], [4, 4]],
    9: [[3, 3, 3], [5, 4]], 10: [[3, 4, 3], [5, 5], [4, 3, 3]], 11: [[4, 3, 4], [6, 5]], 12: [[4, 4, 4], [6, 6]]
  };
  function unitPts(rows) {
    if (rows === 'd3') return [[-DD, -DD], [0, 0], [DD, DD]];
    if (rows === 'd5') return [[-DD, -DD], [DD, -DD], [0, 0], [-DD, DD], [DD, DD]];
    if (typeof rows[0] !== 'number') return rows;
    var pts = [], nr = rows.length;
    rows.forEach(function (cnt, ri) { for (var i = 0; i < cnt; i++) pts.push([(i - (cnt - 1) / 2) * HX, (ri - (nr - 1) / 2) * HY]); });
    return pts;
  }
  var DREG = { disc: { e: [0, -9, 33, 33], cap: 11 }, tall: { r: [-36, -9, 36, 28], cap: 9.4 }, board: { r: [-54, -33, 54, 25], cap: 12 } };
  function dotSign(n, numeral) { return numeral ? 'tall' : num(n, 1) >= 7 ? 'board' : 'disc'; }
  function fitR(u, R) {
    var lo = 1, hi = R.cap;
    var fits = function (rs) {
      return u.every(function (p) {
        var x = p[0] * rs, y = p[1] * rs;
        if (R.e) return R.e[2] > rs && R.e[3] > rs && Math.hypot(x / (R.e[2] - rs), y / (R.e[3] - rs)) <= 1 + 1e-6;
        return Math.abs(x) + rs <= (R.r[2] - R.r[0]) / 2 + 1e-6 && Math.abs(y) + rs <= (R.r[3] - R.r[1]) / 2 + 1e-6;
      });
    };
    if (fits(hi)) return hi;
    for (var i = 0; i < 30; i++) { var m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m; }
    return lo;
  }
  var lcache = {};
  function dotLayoutC(n, numeral) {   // centred (design box) coordinates
    n = Math.max(1, Math.min(12, Math.round(num(n, 1))));
    var key = n + (numeral ? 'n' : '');
    if (lcache[key]) return lcache[key];
    var sk = dotSign(n, numeral), R = DREG[sk], best = null;
    (sk === 'board' ? [[Math.ceil(n / 2), Math.floor(n / 2)]] : DOPT[n]).forEach(function (rows) { var u = unitPts(rows), rs = fitR(u, R); if (!best || rs > best.rs + 0.3) best = { u: u, rs: rs }; });
    var rs = n === 1 ? (numeral ? 12 : 15) : best.rs;
    var cx = R.e ? R.e[0] : (R.r[0] + R.r[2]) / 2, cy = R.e ? R.e[1] : (R.r[1] + R.r[3]) / 2;
    return (lcache[key] = { n: n, rs: rs, pts: best.u.map(function (p) { return [cx + p[0] * rs, cy + p[1] * rs]; }) });
  }
  function dotLayout(n, numeral) {   // public: origin = bottom-centre of the 100 box (foot at y 0)
    var L = dotLayoutC(n, numeral);
    return { n: L.n, rs: L.rs, pts: L.pts.map(function (p) { return [p[0], p[1] - 50]; }) };
  }
  // ---- a starfish in a circle of radius 10 (scaled to the layout's rs): five round-tipped arms, little dots, shade + highlight
  var sfBody = function (t) { rpoly(t, starPts(0, 0.9, 10.2, 4.9), [2.4, 1.4, 2.4, 1.4, 2.4, 1.4, 2.4, 1.4, 2.4, 1.4]); };
  var sfDots = function (t) {
    circ(t, 0, 0.9, 1.15);
    for (var i = 0; i < 5; i++) { var a = -Math.PI / 2 + i * TAU / 5; circ(t, Math.cos(a) * 5.2, 0.9 + Math.sin(a) * 5.2, 0.85); }
  };
  function starfish(ctx, x, y, r) {
    var k = r / 10;
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
    ctx.save(); ctx.translate(0.9, 1.3); ctx.fillStyle = 'rgba(110,80,46,0.24)'; fillP(ctx, P('sf.body', sfBody)); ctx.restore();   // carved shadow
    ctx.fillStyle = STAR.base; fillP(ctx, P('sf.body', sfBody));
    ctx.save(); clipP(ctx, P('sf.body', sfBody));
    ctx.fillStyle = STAR.dark; ctx.beginPath(); ell(ctx, 4.2, 4.6, 11, 11, 0); ctx.fill();
    ctx.fillStyle = STAR.base; ctx.beginPath(); ell(ctx, -1.3, -1.1, 10.4, 10.2, 0); ctx.fill();
    ctx.fillStyle = STAR.dots; fillP(ctx, P('sf.dots', sfDots));
    oval(ctx, -2.6, -4.6, 1.8, 1, -0.9, 'rgba(255,244,232,0.9)');
    ctx.restore();
    ctx.strokeStyle = STAR.line; ctx.lineWidth = 1.7; ctx.lineJoin = 'round'; strokeP(ctx, P('sf.body', sfBody));
    ctx.restore();
  }
  function drawDots(ctx, th) {
    var numeral = !!th.numeral, L = dotLayoutC(th.n, numeral);
    drawSign(ctx, dotSign(L.n, numeral));
    if (numeral) signText(ctx, String(L.n), 0, -28, 66, 30, INK);
    L.pts.forEach(function (p) { starfish(ctx, p[0], p[1], L.rs); });
  }
  function drawDotCount(ctx, th, count) {   // counted starfish get a white + gold ring (vector overlay, never cached)
    var L = dotLayoutC(th.n, !!th.numeral), n = Math.min(count, L.n);
    for (var i = 0; i < n; i++) {
      var p = L.pts[i], rr = L.rs * 1.45;
      ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = Math.max(2, L.rs * 0.42);
      ctx.beginPath(); circ(ctx, p[0], p[1], rr); ctx.stroke();
      ctx.strokeStyle = 'rgba(240,170,40,0.95)'; ctx.lineWidth = Math.max(1.2, L.rs * 0.22);
      ctx.beginPath(); circ(ctx, p[0], p[1], rr); ctx.stroke();
    }
  }
  // ---- tiles (text on the sign)
  function tileText(th) {
    var s = th.text != null ? String(th.text) : th.n != null ? String(th.n) : '?';
    s = s.replace(/-/g, '−');
    return s.length ? s.slice(0, 6) : '?';
  }
  function glyphFont(px) { return 'bold ' + Math.round(px * 10) / 10 + 'px ' + FONT; }
  function signText(ctx, txt, x, y, maxW, maxH, col) {
    var px = maxH * 1.36;
    ctx.font = glyphFont(px);
    var m = ctx.measureText ? ctx.measureText(txt) : null, w = m && m.width > 0 ? m.width : px * 0.62 * txt.length;
    if (w > maxW) { px *= maxW / w; ctx.font = glyphFont(px); m = ctx.measureText ? ctx.measureText(txt) : null; }
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    var asc = m && m.actualBoundingBoxAscent > 0 ? m.actualBoundingBoxAscent : px * 0.72,
      desc = m && m.actualBoundingBoxDescent >= 0 && m.actualBoundingBoxAscent > 0 ? m.actualBoundingBoxDescent : 0;
    var by = y + (asc - desc) / 2;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = col; ctx.lineWidth = Math.max(0.6, px * 0.06);
    ctx.fillStyle = col; ctx.fillText(txt, x, by); if (ctx.strokeText) ctx.strokeText(txt, x, by);
  }
  function tileSign(txt) { return txt.length <= 2 ? 'disc' : 'wide'; }
  function drawTile(ctx, th) {
    var txt = tileText(th), n = txt.length, kind = tileSign(txt);
    drawSign(ctx, kind);
    if (kind === 'disc') signText(ctx, txt, 0, -9, n <= 1 ? 62 : 68, n <= 1 ? 48 : 42, INK);
    else signText(ctx, txt, 0, -4, 108, n <= 3 ? 46 : 42, INK);   // sums ("10−3") read bigger (visual QA P2-4)
  }

  // ================================================================= ANIMALS (images by the animal artist; placeholder)
  var ANC = {
    cow: ['#F4EFE6', '#8C7A6A'], pig: ['#F2B8B0', '#B87870'], sheep: ['#F3EEE4', '#9A8E80'], duck: ['#F6F2E6', '#A8A08A'],
    hen: ['#E9C9A2', '#9C7650'], horse: ['#B98A62', '#6E4E34'], goat: ['#E3D8C6', '#8E7E66'], crab: ['#E08A6E', '#9A4E3A'],
    penguin: ['#4A5268', '#2A3042'], lion: ['#E2B46E', '#9A7038'], monkey: ['#A87A56', '#6A4A30'], fishbowl: ['#CFE8F2', '#6E98AC']
  };
  var anBody = function (t) { ell(t, -6, 10, 34, 23, 0); };
  var anHead = function (t) { circ(t, 24, -14, 20); };
  var anLegs = function (t) { rrect(t, -30, 20, 10, 29, 5); rrect(t, -12, 20, 10, 29, 5); rrect(t, 6, 20, 10, 29, 5); rrect(t, 18, 20, 10, 29, 5); };
  function animalOf(th) { return ANC[th.animal] ? th.animal : 'cow'; }
  function assetImg(key, px) {
    var A = CR.Assets;
    if (!A) return null;
    try {
      if (typeof A.has === 'function' && typeof A.sprite === 'function' && A.has(key)) { var s = A.sprite(key, px); if (s) return s; }
      if (typeof A.img === 'function') { var i = A.img(key); if (i) return i; }
      if (A.images && A.images[key]) return A.images[key];
    } catch (e) { /* placeholder */ }
    return null;
  }
  // SVG 0 0 200 200, feet (100, 194), body ≈ y 14..194 (180 tall) → 100 units: k = 100/180, feet at design (0, 50)
  var AK = 100 / 180, AW = 200 * AK, AX = -100 * AK, AY = 50 - 194 * AK;
  function drawAnimal(ctx, th, img) {
    if (img) { ctx.drawImage(img, AX, AY, AW, AW); return; }
    var c = ANC[animalOf(th)], C = { base: c[0], dark: c[1], light: '#FFFFFF' };
    ctx.save(); ctx.globalAlpha *= 0.85;
    cel(ctx, 'an.legs', anLegs, C, { s: 1.6, line: c[1], lw: 2.6, hl: false });
    cel(ctx, 'an.body', anBody, C, { s: 4, line: c[1], lw: 3 });
    cel(ctx, 'an.head', anHead, C, { s: 3, line: c[1], lw: 3 });
    eye(ctx, 30, -17, 3.6);
    oval(ctx, 34, -8, 3.6, 2.2, 0, rgba('#F2A99A', 0.85));
    ctx.restore();
  }

  // ================================================================= PUBLIC: things
  function kindOf(th) { return KINDS.indexOf(th && th.kind) >= 0 ? th.kind : 'obj'; }
  function colOf(th, d) { return pal(th.color) || FALLBACK[d || 'red']; }
  function thingKey(t) {
    if (!t) return '?';
    var o = objName(t);
    return [t.kind, t.color || '', o || '', t.shape || '', t.n != null ? t.n : '', t.numeral ? 'N' : '', t.animal || '', t.text != null ? t.text : '', t.big === false ? 's' : ''].join(':');
  }
  /** design-unit y of the thing's foot (the point that sits on the origin) */
  function footOf(th) {
    var k = kindOf(th);
    if (k === 'obj') { var o = OBJ[objOf(th)], b = bbox('sil.' + objOf(th), o.sil); return b.y + b.h + 1.2; }
    if (k === 'shape') { var s = shapeOf(th), bs = bbox('shp.' + s, SHP[s]); return bs.y + bs.h + DEPTH + 1.4; }
    return 50;
  }
  function headOf(th) {   // design-unit y of the thing's top
    var k = kindOf(th);
    if (k === 'obj') { var o = OBJ[objOf(th)]; return bbox('sil.' + objOf(th), o.sil).y - 1.5; }
    if (k === 'shape') { var s = shapeOf(th); return bbox('shp.' + s, SHP[s]).y - 1.5; }
    if (k === 'dots') return th.numeral ? -53 : dotSign(th.n, false) === 'board' ? -42 : -52;
    if (k === 'tile') return tileSign(tileText(th)) === 'disc' ? -52 : -38;
    return -50;
  }
  /** many starfish (≥ 7) get a bigger sign (the board ×1.45; with a numeral ×1.16) so every starfish stays countable on a phone */
  function bigDots(th) { if (!th || kindOf(th) !== 'dots' || !(num(th.n, 0) >= 7)) return 1; return th.numeral ? 1.16 : 1.45; }
  function thingTop(thing, size) {
    if (!thing) return 0;
    var sc = (thing.big === false ? SMALL : 1) * bigDots(thing);
    return (footOf(thing) - headOf(thing)) * num(size, 90) * sc / 100;
  }
  function thingBody(ctx, th, img) {
    var k = kindOf(th);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (k === 'obj') OBJ[objOf(th)].draw(ctx, colOf(th));
    else if (k === 'shape') drawShape(ctx, th, colOf(th, 'blue'));
    else if (k === 'dots') drawDots(ctx, th);
    else if (k === 'tile') drawTile(ctx, th);
    else drawAnimal(ctx, th, img);
  }
  var BOXU = 132;   // sprite box in design units (100 + padding for outlines)
  function drawThing(ctx, thing, size, opt) {
    if (!ctx || !thing) return;
    size = num(size, 90); if (!(size > 0)) return;
    var o = opt || {};
    if (o.numeral && thing.kind === 'dots' && !thing.numeral) thing = Object.assign({}, thing, { numeral: true });
    var sc = (thing.big === false ? SMALL : 1) * bigDots(thing), box = size * sc, s = box / 100;
    var alpha = o.alpha == null ? 1 : clamp01(num(o.alpha, 1)); if (alpha <= 0.001) return;
    var glow = clamp01(o.glow), wig = Math.max(-1, Math.min(1, num(o.wiggle, 0))), rot = num(o.rot, 0), count = Math.round(num(o.count, -1));
    var k = kindOf(thing), foot = footOf(thing);
    ctx.save(); ctx.globalAlpha *= alpha;
    if (o.shadow !== false) {   // contact shadow on the sand (before any rotation: it stays on the ground)
      var sw = k === 'dots' || k === 'tile' ? 0.2 : 0.34;
      ctx.fillStyle = 'rgba(120,92,50,0.30)'; ctx.beginPath(); ell(ctx, 0, 0, box * sw, box * 0.075, 0); ctx.fill();
      ctx.fillStyle = 'rgba(100,76,40,0.22)'; ctx.beginPath(); ell(ctx, 0, 0, box * sw * 0.6, box * 0.045, 0); ctx.fill();
    }
    var r = wig * 0.3 + rot;
    if (r) ctx.rotate(r);
    if (wig) ctx.scale(1 + 0.04 * Math.abs(wig), 1 - 0.04 * Math.abs(wig));
    ctx.scale(s, s);
    ctx.translate(0, -foot);
    if (glow > 0.01) {
      var cy = (headOf(thing) + foot) / 2, R = 62 + 12 * glow, gr = ctx.createRadialGradient(0, cy, R * 0.25, 0, cy, R);
      gr.addColorStop(0, 'rgba(255,236,150,' + (0.85 * glow).toFixed(3) + ')');
      gr.addColorStop(0.6, 'rgba(255,214,100,' + (0.42 * glow).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(255,210,90,0)');
      ctx.fillStyle = gr; ctx.beginPath(); circ(ctx, 0, cy, R); ctx.fill();
    }
    var halo = clamp01(num(o.halo, 0));
    var dev = devScale(ctx);
    var img = k === 'animal' ? assetImg('animals/' + animalOf(thing), AW * dev) : null;
    if (halo > 0.01 && (k === 'obj' || k === 'shape')) {   // a cream halo lifts a thing off a busy background
      var hc = (headOf(thing) + foot) / 2, hr = 58, hg = ctx.createRadialGradient(0, hc, hr * 0.35, 0, hc, hr);
      hg.addColorStop(0, 'rgba(251,243,221,' + (0.7 * halo).toFixed(3) + ')'); hg.addColorStop(0.7, 'rgba(251,243,221,' + (0.4 * halo).toFixed(3) + ')'); hg.addColorStop(1, 'rgba(251,243,221,0)');
      ctx.fillStyle = hg; ctx.beginPath(); circ(ctx, 0, hc, hr); ctx.fill();
    }
    var nl = clamp01(num(o.night, 0)), lift = nl > 0.5 && (thing.color === 'purple' || thing.color === 'blue') ? (nl - 0.5) * 2 : 0;
    if (lift > 0.01 && !(halo > 0.01 && (k === 'obj' || k === 'shape'))) {
      var nc = (headOf(thing) + foot) / 2, nr = 60, ng = ctx.createRadialGradient(0, nc, nr * 0.3, 0, nc, nr);
      ng.addColorStop(0, 'rgba(255,246,220,' + (0.62 * lift).toFixed(3) + ')'); ng.addColorStop(0.72, 'rgba(255,246,220,' + (0.34 * lift).toFixed(3) + ')'); ng.addColorStop(1, 'rgba(255,246,220,0)');
      ctx.fillStyle = ng; ctx.beginPath(); circ(ctx, 0, nc, nr); ctx.fill();
    }
    var draw = function () {
      var dn = false;
      if (canDOM() && !o.direct) {
        var key = 'th:' + thingKey(thing) + '|' + (k === 'animal' ? (img ? 'i' : 'p') : '');
        dn = boxSprite(ctx, key, BOXU, dev, function (g) { thingBody(g, thing, img); }, 'thing');
      }
      if (!dn) thingBody(ctx, thing, img);
    };
    if (lift > 0.01) {
      ctx.save();
      ctx.shadowColor = 'rgba(255,248,228,' + (0.95 * lift).toFixed(3) + ')'; ctx.shadowBlur = Math.max(4, 4 * dev); ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
      draw(); draw();
      ctx.restore();
    }
    draw();
    if (k === 'dots' && count > 0) drawDotCount(ctx, thing, count);
    ctx.restore();
  }

  // ================================================================= ISLANDS (design units: S = 100 wide; origin = the sand top's centre)
  //   sand top: blobby oval TRX × TRY at y 0 · landing circle LRX × LRY · side down to the base ellipse BRX × BRY at y BY ·
  //   rest waterline WL under the origin (0.10·S) · the part under the waterline is drawn translucent teal
  var TRX = 50, TRY = 19, LRX = 34, LRY = 12.5, BRX = 57, BRY = 21, BY = 23, WL = 10;
  var IBW = 136, IBH = 108, IBX = 68, IBY = 60;   // body sprite box (design units) + the origin inside it
  function isleVariant(seed) {
    var s = num(seed, 0);
    if (s % 1 !== 0) s = Math.floor(Math.abs(s) * 7919);
    return Math.abs(Math.floor(s)) % NV;
  }
  function padRx(S) { return num(S, 0) * LRX / 100; }
  function padRy(S) { return num(S, 0) * LRY / 100; }
  function waterY(S) { return num(S, 0) * WL / 100; }
  var TOPPTS = [];
  for (var tv = 0; tv < NV; tv++) {
    var tp = [];
    for (var ti = 0; ti < 30; ti++) {
      var ta = ti / 30 * TAU, tr = 1 + 0.03 * Math.sin(3 * ta + tv * 1.7) + 0.018 * Math.sin(5 * ta + tv * 2.3);
      tp.push([TRX * tr * Math.cos(ta), TRY * tr * Math.sin(ta)]);
    }
    TOPPTS.push(tp);
  }
  function topPath(v) { return function (t) { smooth(t, TOPPTS[v]); }; }
  function silPath(v) {   // the island's outline: the back half of the top + the front half of the base ellipse
    return function (t) {
      var pts = [], T = TOPPTS[v], n = T.length;
      for (var j = n / 2; j <= n; j++) pts.push(T[j % n]);   // a = π..2π: left → back → right
      for (var i = 0; i <= 16; i++) { var a = i / 16 * Math.PI; pts.push([BRX * Math.cos(a), BY + BRY * Math.sin(a)]); }
      smooth(t, pts);
    };
  }
  var landP = function (t) { ell(t, 0, 0, LRX, LRY, 0); };
  // per-variant decoration [x, y, size]: pebbles, tiny cream shells, grass tufts at the back; palm on variants 1 and 3
  var DECOR = [
    { peb: [[38, 6, 2.2], [41.5, 2.5, 1.4]], shl: [[-38, 7, 1, 0.3]], tuft: [[22, -15, 1], [-20, -15, 0.9]] },
    { peb: [[-40, 5, 2], [30, 12, 1.6]], shl: [[40, 4, 1, -0.4]], tuft: [[16, -16, 1]] },
    { peb: [[-30, 12, 2], [-26, 13.6, 1.3], [44, 0, 1.6]], shl: [[34, -11, 0.9, 0.2]], tuft: [[-34, -10, 1.1], [6, -17, 0.9]] },
    { peb: [[36, 9, 2.1]], shl: [[-28, 13, 0.9, -0.2], [22, 14, 0.9, 0.5]], tuft: [[30, -12, 1]] }
  ];
  var PALMV = [false, true, false, true];
  function tuft(g, x, y, s) {
    g.strokeStyle = TUFT.line; g.lineWidth = 2.6 * s; g.lineCap = 'round';
    g.beginPath(); [[-3.2, -5.5], [0, -7.5], [3.4, -5]].forEach(function (b) { g.moveTo(x, y); g.quadraticCurveTo(x + b[0] * 0.3 * s, y + b[1] * 0.6 * s, x + b[0] * s, y + b[1] * s); }); g.stroke();
    g.strokeStyle = TUFT.base; g.lineWidth = 1.3 * s; g.stroke();
  }
  function tinyShell(g, x, y, s, r) {
    g.save(); g.translate(x, y); g.rotate(r); g.scale(s, s);
    g.fillStyle = '#F7E9D8'; g.strokeStyle = '#B89A7A'; g.lineWidth = 0.9;
    g.beginPath(); g.moveTo(0, 2); g.lineTo(-3.4, -1.2); g.quadraticCurveTo(0, -4.6, 3.4, -1.2); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(0, 2); g.lineTo(-1.2, -2.6); g.moveTo(0, 2); g.lineTo(1.2, -2.6); g.stroke();
    g.restore();
  }
  function palmSprout(g) {   // a small palm at the back-left, leaning out (never over the thing at the centre)
    var bx = -37, by = -10, tx = -46, ty = -41;
    g.lineCap = 'round';
    g.strokeStyle = PALM.trunkLine; g.lineWidth = 7.4; g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(-36, -28, tx, ty); g.stroke();
    g.strokeStyle = PALM.trunk; g.lineWidth = 4.4; g.stroke();
    g.strokeStyle = PALM.ring; g.lineWidth = 1.1; g.beginPath();
    [0.25, 0.45, 0.65, 0.82].forEach(function (f) { var u = 1 - f, x = u * u * bx + 2 * u * f * -36 + f * f * tx, y = u * u * by + 2 * u * f * -28 + f * f * ty; g.moveTo(x - 2.2, y + 0.6); g.lineTo(x + 2.2, y - 0.6); });
    g.stroke();
    dot(g, tx + 2.4, ty + 3.4, 2.5, PALM.nut); dot(g, tx - 1.8, ty + 3.8, 2.3, PALM.nut); dot(g, tx + 1.6, ty + 2.6, 0.8, 'rgba(255,230,200,0.6)');
    [[-2.75, 15], [-2.2, 17], [-1.45, 14], [-0.62, 13], [2.55, 12]].forEach(function (f, i) {
      leaf(g, tx, ty, f[1], 4.4, f[0], i % 2 ? PALM.frond : mix(PALM.frond, '#A9C08E', 0.3), PALM.frondLine, 1.4);
    });
  }
  /** the static island body (vector): sand side + wet band, sand top with shade / highlight / specks, landing circle, decor, palm */
  function isleBody(g, v, palm) {
    var sil = P('is.sil' + v, silPath(v)), top = P('is.top' + v, topPath(v)), D = DECOR[v];
    g.lineJoin = 'round'; g.lineCap = 'round';
    // ---- side: sand shade, a lighter left flank, a darker wet band towards the water, a few strata
    g.fillStyle = SAND.side; fillP(g, sil);
    g.save(); clipP(g, sil);
    g.fillStyle = SAND.shade; g.beginPath(); ell(g, 14, BY + 6, BRX, BRY + 4, 0); g.fill();
    g.fillStyle = SAND.wet; g.fillRect(-70, WL - 2, 140, 60);
    g.fillStyle = rgba('#B2955F', 0.45); g.fillRect(-70, WL + 6, 140, 60);
    g.strokeStyle = rgba(SAND.line, 0.35); g.lineWidth = 1.3;
    g.beginPath(); g.ellipse(0, 4, TRX + 2, TRY + 3, 0, 0.25, Math.PI - 0.35, false); g.stroke();
    g.restore();
    // ---- the sand top
    g.fillStyle = SAND.top; fillP(g, top);
    g.save(); clipP(g, top);
    g.fillStyle = mix(SAND.top, SAND.shade, 0.5); g.beginPath(); ell(g, 7, 5, TRX, TRY, 0); g.fill();
    g.fillStyle = SAND.top; g.beginPath(); ell(g, -1.5, -1.2, TRX - 2.5, TRY - 1.6, 0); g.fill();
    oval(g, -27, -9, 14, 3.2, -0.1, rgba(SAND.hl, 0.95));
    g.fillStyle = rgba(SAND.speck, 0.4);
    for (var q = 0; q < 26; q++) {
      var a = hash(q * 3.1 + v * 17) * TAU, rr = 0.45 + 0.5 * hash(q * 7.7 + v), sx = Math.cos(a) * TRX * rr, sy = Math.sin(a) * TRY * rr;
      if ((sx * sx) / (LRX * LRX) + (sy * sy) / (LRY * LRY) < 1.05) continue;
      g.beginPath(); circ(g, sx, sy, 0.55 + 0.35 * hash(q + v * 5)); g.fill();
    }
    g.restore();
    // a rounded lip: a light band just under the top's front edge, the edge itself soft
    g.save(); clipP(g, sil); g.strokeStyle = rgba(SAND.hl, 0.55); g.lineWidth = 3.2;
    g.beginPath(); g.ellipse(0, 2.6, TRX - 1, TRY - 0.6, 0, 0.2, Math.PI - 0.2, false); g.stroke(); g.restore();
    g.strokeStyle = rgba(SAND.line, 0.32); g.lineWidth = 1.3; strokeP(g, top);
    // ---- the lighter landing circle (things stand on it; never tinted)
    var land = P('is.land', landP);
    g.fillStyle = PAD.shade; g.beginPath(); ell(g, 0, 1.2, LRX, LRY, 0); g.fill();
    g.fillStyle = LAND; fillP(g, land);
    g.save(); clipP(g, land);
    g.strokeStyle = rgba(PAD.ring, 0.9); g.lineWidth = 1.3; g.beginPath(); ell(g, 0, 0, LRX * 0.8, LRY * 0.8, 0); g.stroke();
    oval(g, -12, -5, 12, 2.4, -0.04, rgba(PAD.hl, 0.95));
    g.restore();
    g.strokeStyle = PAD.line; g.lineWidth = 1.4; strokeP(g, land);
    // ---- decor
    D.peb.forEach(function (p) {
      oval(g, p[0], p[1], p[2] * 1.4, p[2] * 0.9, 0, '#C2B196'); oval(g, p[0] + p[2] * 0.2, p[1] + p[2] * 0.3, p[2] * 1.1, p[2] * 0.5, 0, '#A9987C');
      oval(g, p[0] - p[2] * 0.4, p[1] - p[2] * 0.35, p[2] * 0.5, p[2] * 0.3, 0, 'rgba(255,250,236,0.8)');
    });
    D.shl.forEach(function (p) { tinyShell(g, p[0], p[1], p[2], p[3]); });
    D.tuft.forEach(function (p) { tuft(g, p[0], p[1], p[2]); });
    // ---- the outline
    g.strokeStyle = SAND.line; g.lineWidth = 2.6; strokeP(g, sil);
    if (palm) palmSprout(g);
  }
  function isleBitmap(ctx, v, palm, k) {
    if (!canDOM()) return null;
    var dev = devScale(ctx) * k, devPx = bucket(100 * dev, 12, 1600), u = devPx / 100;
    var key = 'isle:' + v + ':' + (palm ? 'p' : '') + '|' + devPx.toFixed(1), c = sget(key);
    if (c) { stats.isleHit++; return { c: c, u: u }; }
    try {
      c = makeCanvas(IBW * u, IBH * u);
      var g = c.getContext('2d');
      if (!g) return null;
      g.setTransform(u, 0, 0, u, IBX * u, IBY * u); isleBody(g, v, palm); stats.isleBuilt++; sput(key, c);
      return { c: c, u: u };
    } catch (e) { return null; }
  }
  /** the waterline cross-section at local y = wl (units): rx / ry of the foam ellipse */
  function section(wl) {
    var f = clamp(wl / BY, 0, 1.4);
    return { rx: TRX + (BRX - TRX) * f, ry: TRY + (BRY - TRY) * f };
  }
  var BIG = 400;
  function abovePath(t, wl, cs) {   // everything above the water surface: the half-plane y < wl plus the waterline ellipse
    t.moveTo(-BIG, -BIG); t.lineTo(BIG, -BIG); t.lineTo(BIG, wl); t.lineTo(cs.rx, wl);
    t.ellipse(0, wl, cs.rx, cs.ry, 0, 0, Math.PI, false);
    t.lineTo(-BIG, wl); t.closePath();
  }
  function belowPath(t, wl, cs) {
    t.moveTo(-BIG, wl); t.lineTo(-cs.rx, wl);
    t.ellipse(0, wl, cs.rx, cs.ry, 0, Math.PI, 0, true);
    t.lineTo(BIG, wl); t.lineTo(BIG, BIG); t.lineTo(-BIG, BIG); t.closePath();
  }
  function drawFlag(ctx, f, t, wind) {   // Coco's flag at the back-left of the sand top; f 0..1 grows it
    var e = clamp01(f); if (e <= 0.01) return;
    var bx = -25, by = -9, H = 40 * e, top = by - H, L = 19 * e, fl = Math.sin(t * (4 + 3 * wind) + 1) * (1.6 + 2.2 * wind) * e;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    oval(ctx, bx + 0.5, by + 0.8, 4.5 * e + 1, 1.6 * e + 0.6, 0, rgba(SAND.shade, 0.9));
    ctx.strokeStyle = FLAG.poleLine; ctx.lineWidth = 4.4; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, top); ctx.stroke();
    ctx.strokeStyle = FLAG.pole; ctx.lineWidth = 2.2; ctx.stroke();
    // the pennant: cream, waving, a little turtle-shell mark
    var y0 = top + 1.2 * e, y1 = top + 13 * e;
    ctx.beginPath(); ctx.moveTo(bx + 0.8, y0);
    ctx.quadraticCurveTo(bx + L * 0.5, y0 + fl * 0.8 + 1, bx + L, (y0 + y1) / 2 + fl);
    ctx.quadraticCurveTo(bx + L * 0.5, y1 + fl * 0.8 - 1, bx + 0.8, y1);
    ctx.closePath();
    ctx.fillStyle = FLAG.cloth; ctx.fill(); ctx.strokeStyle = FLAG.line; ctx.lineWidth = 1.5; ctx.stroke();
    var sx = bx + L * 0.4, sy = (y0 + y1) / 2 + fl * 0.45;
    oval(ctx, sx, sy, 3.6 * e, 2.9 * e, 0, FLAG.shell);
    ctx.strokeStyle = FLAG.shellLine; ctx.lineWidth = 0.9; ctx.beginPath(); ell(ctx, sx, sy, 3.6 * e, 2.9 * e, 0); ctx.stroke();
    ctx.strokeStyle = rgba(FLAG.scute, 0.95); ctx.lineWidth = 0.7; ctx.beginPath(); ell(ctx, sx, sy, 1.5 * e, 1.2 * e, 0);
    ctx.moveTo(sx - 1.5 * e, sy); ctx.lineTo(sx - 3.5 * e, sy); ctx.moveTo(sx + 1.5 * e, sy); ctx.lineTo(sx + 3.5 * e, sy); ctx.stroke();
    dot(ctx, bx, top - 0.6, 2 * e + 0.4, ROPE.base); ctx.strokeStyle = ROPE.line; ctx.lineWidth = 0.8; ctx.beginPath(); circ(ctx, bx, top - 0.6, 2 * e + 0.4); ctx.stroke();
    ctx.restore();
  }
  function isleBox(S) {
    var k = num(S, 0) / 100;
    return { x0: -IBX * k, y0: -IBY * k, x1: IBX * k, y1: (BY + BRY + 3) * k };
  }
  function drawIsle(ctx, S, opt) {
    if (!ctx) return;
    S = num(S, 0); if (!(S > 0)) return;
    var o = opt || {}, alpha = o.alpha == null ? 1 : clamp01(num(o.alpha, 1)); if (alpha <= 0.001) return;
    if (alpha < 0.999) {   // one flat layer, so the submerged copy never shows through the semi-transparent body
      var o2 = Object.assign({}, o, { alpha: 1 });
      layer(ctx, -0.74 * S, -0.66 * S, 1.48 * S, 1.22 * S, alpha, function (g2) { drawIsle(g2, S, o2); });
      return;
    }
    var v = isleVariant(o.seed), k = S / 100;
    var rise = o.rise == null ? 1 : clamp01(num(o.rise, 1));
    var dip = clamp(num(o.dip, 0), -0.4 * S, 0.4 * S), sub = Math.max(0, num(o.sub, 0));
    var wob = clamp(num(o.wob, 0), -1, 1), t = num(o.t, 0) % 3600;
    var gold = clamp01(o.gold), glow = clamp01(o.glow), act = clamp01(o.active), stone = clamp01(o.stone), aim = clamp01(o.aim);
    var flag = clamp01(o.flag), rain = clamp01(o.rain), wind = clamp01(o.wind), palm = o.palm === false ? false : PALMV[v];
    var water = o.water != null && isFinite(+o.water) ? +o.water / k : WL;
    var wl = clamp(water - (sub + dip) / k, -120, 60), cs = section(wl);
    var vis = clamp01(wl / 4), depth = clamp01(1 + Math.min(0, wl) / 60), q = clamp(dip / (0.1 * S), -1, 1);
    ctx.save(); ctx.scale(k, k);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // ---- halos behind: aim (soft white), hint / gold / sandbar warmth
    if (aim > 0.01) {
      ctx.save(); ctx.scale(1, 0.5);
      var ag = ctx.createRadialGradient(0, 6, 20, 0, 6, 86);
      ag.addColorStop(0, rgba('#FFFFFF', 0.7 * aim)); ag.addColorStop(0.65, rgba('#FFFFFF', 0.3 * aim)); ag.addColorStop(1, rgba('#FFFFFF', 0));
      ctx.fillStyle = ag; ctx.beginPath(); circ(ctx, 0, 6, 86); ctx.fill();
      ctx.restore();
    }
    var hA = Math.max(0.55 * gold, 0.75 * glow, 0.35 * stone);
    if (hA > 0.01) {
      ctx.save(); ctx.scale(1, 0.55);
      var R = 76 + 12 * glow, hg = ctx.createRadialGradient(0, 8, 18, 0, 8, R);
      hg.addColorStop(0, rgba(GOLD, hA)); hg.addColorStop(0.6, rgba(GOLD, hA * 0.42)); hg.addColorStop(1, rgba(GOLD, 0));
      ctx.fillStyle = hg; ctx.beginPath(); circ(ctx, 0, 8, R); ctx.fill();
      ctx.restore();
    }
    // ---- the shallow water ring + the back half of the foam
    if (vis > 0.01) {
      oval(ctx, 0, wl + 1, cs.rx + 10, cs.ry + 5.5, 0, rgba(SEA.shallow, 0.38 * vis));
      ctx.strokeStyle = rgba('#FFFFFF', 0.6 * vis); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(0, wl, cs.rx + 1.5, cs.ry + 0.8, 0, Math.PI, TAU, false); ctx.stroke();
    }
    var bm = isleBitmap(ctx, v, palm, k), sil = P('is.sil' + v, silPath(v));
    var body = function () { if (bm) ctx.drawImage(bm.c, -IBX, -IBY, IBW, IBH); else isleBody(ctx, v, palm); };
    var tilt = function () {   // wobble + dip squash about the waterline centre
      if (!wob && !q) return;
      ctx.translate(0, wl); if (wob) ctx.rotate(wob * 0.12); if (q) ctx.scale(1 + 0.03 * q, 1 - 0.045 * q); ctx.translate(0, -wl);
    };
    // ---- under the water: a faded, teal-tinted copy
    ctx.save();
    ctx.beginPath(); belowPath(ctx, wl, cs); ctx.clip();
    tilt();
    ctx.globalAlpha *= 0.42 * depth;
    body();
    clipP(ctx, sil);
    var tg = ctx.createLinearGradient(0, wl, 0, wl + 34);
    tg.addColorStop(0, rgba(SEA.tint, 0.5)); tg.addColorStop(1, rgba('#5FB0BC', 0.92));
    ctx.fillStyle = tg; ctx.fillRect(-IBX, -IBY, IBW, IBH);
    ctx.restore();
    // ---- above the water: the island itself + its overlays
    if (vis > 0.001) {
      ctx.save();
      ctx.beginPath(); abovePath(ctx, wl, cs); ctx.clip();
      tilt();
      body();
      var top = P('is.top' + v, topPath(v)), land = P('is.land', landP);
      if (rain > 0.01) {   // wet sand: darker, with a soft gloss
        ctx.save(); clipP(ctx, sil); ctx.fillStyle = rgba('#7A6440', 0.2 * rain); ctx.fillRect(-IBX, -30, IBW, 90); ctx.restore();
        oval(ctx, -18, -6, 16, 2.6, -0.05, rgba('#FFFFFF', 0.3 * rain));
      }
      var pour = rise < 0.999 ? clamp01((1 - rise) * 3) * clamp01(rise * 20) : 0;
      if (pour > 0.01) {   // water pours off the sides while it rises
        ctx.save(); clipP(ctx, sil);
        ctx.fillStyle = rgba('#FFFFFF', 0.2 * pour); fillP(ctx, top);
        ctx.strokeStyle = rgba('#E8FBFA', 0.85 * pour); ctx.lineWidth = 2.2;
        [-40, -22, -4, 14, 32, 44].forEach(function (x, i) {
          var y0 = TRY * Math.sqrt(Math.max(0, 1 - (x * x) / (TRX * TRX))) - 1, y1 = wl + cs.ry * Math.sqrt(Math.max(0, 1 - (x * x) / (cs.rx * cs.rx))), w = Math.sin(t * 9 + i * 1.7) * 1.4;
          ctx.beginPath(); ctx.moveTo(x, y0); ctx.quadraticCurveTo(x + w + 1, (y0 + y1) / 2, x + w * 0.5 + (x > 0 ? 1.5 : -1.5), y1); ctx.stroke();
        });
        ctx.restore();
      }
      if (gold > 0.01) {
        ctx.save(); clipP(ctx, land);
        ctx.fillStyle = rgba(GOLD, 0.45 * gold); ctx.fillRect(-LRX, -LRY, LRX * 2, LRY * 2);
        ctx.fillStyle = 'rgba(255,250,225,' + (0.45 * gold).toFixed(3) + ')'; ctx.beginPath(); ell(ctx, -10, -4, 13, 3, -0.04); ctx.fill();
        ctx.restore();
        ctx.strokeStyle = 'rgba(214,160,60,' + (0.85 * gold).toFixed(3) + ')'; ctx.lineWidth = 2.4; strokeP(ctx, top);
        if (gold > 0.6) {
          var ga = (gold - 0.6) / 0.4;
          sparkle(ctx, -40, -8, 5 * ga, 'rgba(255,255,255,0.95)'); sparkle(ctx, 42, 3, 3.8 * ga, 'rgba(255,250,220,0.95)'); sparkle(ctx, 14, -15, 3 * ga, 'rgba(255,255,255,0.9)');
        }
      }
      if (aim > 0.01) { ctx.strokeStyle = rgba('#FFFFFF', 0.75 * aim); ctx.lineWidth = 2.2; strokeP(ctx, top); }
      if (glow > 0.01) {
        ctx.strokeStyle = 'rgba(255,190,60,' + (0.55 * glow).toFixed(3) + ')'; ctx.lineWidth = 9; strokeP(ctx, top);
        ctx.strokeStyle = 'rgba(255,230,130,' + (0.95 * glow).toFixed(3) + ')'; ctx.lineWidth = 4; strokeP(ctx, top);
        ctx.strokeStyle = 'rgba(255,252,232,' + (0.9 * glow).toFixed(3) + ')'; ctx.lineWidth = 1.5; strokeP(ctx, top);
      }
      if (act > 0.01) {
        var arx = LRX + 5, ary = LRY + 2.8;
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.45 * act).toFixed(3) + ')'; ctx.lineWidth = 6.5;
        ctx.beginPath(); ell(ctx, 0, 0.5, arx, ary, 0); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.98 * act).toFixed(3) + ')'; ctx.lineWidth = 3.2;
        if (ctx.setLineDash) { ctx.setLineDash([8, 6]); ctx.lineDashOffset = -t * 16; }
        ctx.beginPath(); ell(ctx, 0, 0.5, arx, ary, 0); ctx.stroke();
        if (ctx.setLineDash) ctx.setLineDash([]);
      }
      if (stone > 0.01) {   // sandbar: a warm sheen on the top edge + two twinkling glints
        ctx.strokeStyle = rgba('#FFF4D6', 0.8 * stone); ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.ellipse(0, -0.5, TRX - 2, TRY - 1.4, 0, Math.PI * 1.05, Math.PI * 1.75, false); ctx.stroke();
        for (var j = 0; j < 2; j++) {
          var tw = 0.5 + 0.5 * Math.sin(t * 3.2 + j * 2.6 + v);
          drawFirefly(ctx, j ? 30 : -34, j ? -9 : 4, 3.4, stone * (0.35 + 0.65 * tw));
        }
      }
      drawFlag(ctx, flag, t, wind);
      ctx.restore();
    }
    // ---- the front half of the foam ring, foam bubbles, rain rings
    if (vis > 0.01) {
      ctx.strokeStyle = rgba('#FFFFFF', 0.35 * vis); ctx.lineWidth = 6.5;
      ctx.beginPath(); ctx.ellipse(0, wl, cs.rx + 2, cs.ry + 1.2, 0, 0.04, Math.PI - 0.04, false); ctx.stroke();
      ctx.strokeStyle = rgba('#FFFFFF', 0.92 * vis); ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.ellipse(0, wl, cs.rx + 1.2, cs.ry + 0.6, 0, 0.02, Math.PI - 0.02, false); ctx.stroke();
      for (var b = 0; b < 11; b++) {
        var ba = 0.12 + b / 10 * (Math.PI - 0.24), bo = 2.6 + 1.6 * Math.sin(t * 2.2 + b * 1.3 + v), br = 1.1 + 0.9 * hash(b + v * 11);
        dot(ctx, Math.cos(ba) * (cs.rx + bo), wl + Math.sin(ba) * (cs.ry + bo * 0.5), br, rgba('#FFFFFF', 0.85 * vis));
      }
      if (rain > 0.01) {
        ctx.lineWidth = 1.1;
        for (var rr = 0; rr < 3; rr++) {
          var ph = (t * 0.9 + rr / 3) % 1, rx0 = [-62, 58, 8][rr], ry0 = wl + [8, 12, cs.ry + 8][rr];
          ctx.strokeStyle = rgba('#FFFFFF', 0.7 * rain * (1 - ph)); ctx.beginPath(); ell(ctx, rx0, ry0, 2 + 7 * ph, (2 + 7 * ph) * 0.35, 0); ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  // ================================================================= ICON SILHOUETTES (stamp / lantern icons)
  function silhouette(ctx, th, size, fill, line) {   // a colour thing's own silhouette, centred, fit in size × size
    var k = kindOf(th), key, build;
    if (k === 'obj') { var ob = objOf(th); key = 'sil.' + ob; build = OBJ[ob].sil; if (OBJ[ob].icon) { key = 'ico.' + ob; build = OBJ[ob].icon; } }
    else { var sh = shapeOf(th); key = 'shp.' + sh; build = SHP[sh]; }
    var b = bbox(key, build), sc = size / Math.max(b.w, b.h, 1);
    ctx.save(); ctx.scale(sc, sc); ctx.translate(-(b.x + b.w / 2), -(b.y + b.h / 2));
    var lw = 2.4 / sc + 4;
    ctx.strokeStyle = line; ctx.lineWidth = lw; ctx.lineJoin = 'round'; strokeP(ctx, P(key, build));
    if (key === 'ico.pail') { ctx.lineCap = 'round'; ctx.strokeStyle = line; ctx.lineWidth = lw + 1; strokeP(ctx, P('pa.h', paHandle)); }
    ctx.fillStyle = fill; fillP(ctx, P(key, build));
    var thin = 2.6 / sc + 1.4;
    ctx.strokeStyle = line; ctx.lineWidth = thin; ctx.lineCap = 'round';
    if (key === 'ico.kite') { ctx.beginPath(); ctx.moveTo(0, -46); ctx.lineTo(0, 20); ctx.moveTo(-33, KY); ctx.lineTo(33, KY); ctx.stroke(); }
    if (key === 'sil.ball') {   // the beach-ball meridians: never a plain circle shape
      ctx.save(); clipP(ctx, P('bl.body', blBody)); ctx.fillStyle = rgba('#FFFFFF', 0.85); fillP(ctx, P('bl.pl', blPanelL)); fillP(ctx, P('bl.pr', blPanelR)); ctx.restore();
      [-38, -19, 19, 38].forEach(function (d) { ctx.beginPath(); meridian(ctx, d, false); ctx.stroke(); });
    }
    if (key === 'ico.pail') { ctx.beginPath(); ell(ctx, 0, -18, 31, 6, 0); ctx.stroke(); }
    if (key === 'ico.shell') { ctx.beginPath(); for (var j = 1; j < SHN; j++) { var p = SHV[j]; ctx.moveTo(SHC[0], SHC[1] - 2); ctx.lineTo(SHC[0] + (p[0] - SHC[0]) * 0.9, SHC[1] + (p[1] - SHC[1]) * 0.9); } ctx.stroke(); }
    if (key === 'ico.umbrella') { ctx.beginPath(); for (var i = 1; i < UMJ.length - 1; i++) { ctx.moveTo(UAP[0], UAP[1]); ctx.lineTo(UMJ[i], UMY); } ctx.stroke(); }
    ctx.restore();
  }

  // ================================================================= MAP STAMPS (drawLantern; design: w = 48; origin = the centre)
  var stBody = function (t) {
    var pts = [];
    for (var i = 0; i < 28; i++) { var a = i / 28 * TAU, r = i % 2 ? 21.6 : 23.4; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
    smooth(t, pts);
  };
  function lanternH(w) { return num(w, 48); }
  function drawLantern(ctx, thing, w, opt) {
    if (!ctx) return;
    w = num(w, 48); if (!(w > 0)) return;
    var o = opt || {}, a = o.alpha == null ? 1 : clamp01(num(o.alpha, 1)); if (a <= 0.001) return;
    var sw = clamp(num(o.swing, 0), -1.4, 1.4), glow = clamp01(o.glow), t = num(o.t, 0) % 3600, pop = o.pop == null ? 1 : clamp01(num(o.pop, 1));
    var th = thing || { kind: 'obj', obj: 'ball', color: 'red' }, kk = kindOf(th);
    var c = (kk === 'obj' || kk === 'shape') ? pal(th.color) : null;
    var k = w / 48, L = c ? lineOf(c) : STAMP.rim;
    ctx.save(); ctx.globalAlpha *= a; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (sw) ctx.rotate(sw * 0.5);
    ctx.scale(k, k);
    var sq = 1 - pop;
    if (sq > 0.001) ctx.scale(1 + 0.3 * sq, 1 - 0.3 * sq);
    if (glow > 0.01) {   // the finale count pulse
      var hc = c ? mix(c.light, '#FFFFFF', 0.2) : '#FFE3A0', R = 34 + 10 * glow, hg = ctx.createRadialGradient(0, 0, 14, 0, 0, R);
      hg.addColorStop(0, rgba(hc, 0.95 * glow)); hg.addColorStop(0.55, rgba(GOLD, 0.5 * glow)); hg.addColorStop(1, rgba(GOLD, 0));
      ctx.fillStyle = hg; ctx.beginPath(); circ(ctx, 0, 0, R); ctx.fill();
    }
    // shadow, the scalloped wax-seal disc, one-step shade, the rim
    var body = P('st.body', stBody);
    ctx.save(); ctx.translate(1.2, 2.2); ctx.fillStyle = 'rgba(80,56,30,0.25)'; fillP(ctx, body); ctx.restore();
    ctx.fillStyle = STAMP.base; fillP(ctx, body);
    ctx.save(); clipP(ctx, body);
    ctx.fillStyle = STAMP.shade; ctx.beginPath(); circ(ctx, 5, 6, 24); circ(ctx, 1, 1.5, 22.4); ctx.fill('evenodd');
    oval(ctx, -9, -13, 7.5, 3.2, -0.6, 'rgba(255,255,255,0.7)');
    ctx.restore();
    ctx.strokeStyle = STAMP.rim; ctx.lineWidth = 2.2; strokeP(ctx, body);
    if (c) {   // the coloured ring
      ctx.strokeStyle = L; ctx.lineWidth = 4.6; ctx.beginPath(); circ(ctx, 0, 0, 19); ctx.stroke();
      ctx.strokeStyle = c.base; ctx.lineWidth = 2.6; ctx.beginPath(); circ(ctx, 0, 0, 19); ctx.stroke();
    } else {
      ctx.strokeStyle = rgba(STAMP.rim, 0.75); ctx.lineWidth = 1.4; ctx.beginPath(); circ(ctx, 0, 0, 17.6); ctx.stroke();
    }
    // the icon of the thing
    var isz = 22;
    ctx.save();
    if (c) isz = 25;
    if (c) silhouette(ctx, th, isz, c.base, L);
    else if (kk === 'dots') {
      var n = Math.max(1, Math.min(12, Math.round(num(th.n, 1))));
      signText(ctx, String(n), -isz * 0.2, 0, isz * 0.9, isz * 0.66, INK);
      starfish(ctx, isz * 0.42, 1, isz * 0.24);
    } else if (kk === 'tile') {
      signText(ctx, tileText(th), 0, 0, isz * 1.4, isz * 0.62, INK);
    } else {
      ctx.translate(0, isz * 0.56); drawThing(ctx, Object.assign({}, th, { big: true }), isz * 1.12, { shadow: false });
    }
    ctx.restore();
    if (glow > 0.6) { var gs = (glow - 0.6) / 0.4; ctx.save(); ctx.translate(15, -15); ctx.rotate(t * 2); sparkle(ctx, 0, 0, 6 * gs, 'rgba(255,255,255,0.95)'); ctx.restore(); }
    ctx.restore();
  }

  // ================================================================= TREASURE MAP on a driftwood post (drawVine)
  function ptOf(p) { if (!p) return null; var x = p.x != null ? +p.x : +p[0], y = p.y != null ? +p.y : +p[1]; return isFinite(x) && isFinite(y) ? { x: x, y: y } : null; }
  function mapRect(m) {
    var x0 = num(m && m.x0, 0), y0 = num(m && m.y0, 0), x1 = num(m && m.x1, x0 + 220), y1 = num(m && m.y1, y0 + 150);
    if (x1 < x0) { var sx = x0; x0 = x1; x1 = sx; } if (y1 < y0) { var sy = y0; y0 = y1; y1 = sy; }
    if (x1 - x0 < 60) x1 = x0 + 60; if (y1 - y0 < 40) y1 = y0 + 40;
    return { x0: x0, y0: y0, x1: x1, y1: y1, w: x1 - x0, h: y1 - y0 };
  }
  /** the route's waypoints: Coco's beach → slots[0..] → the X (defaults: a zig-zag across the map) */
  function routeStops(R, slots, mapX) {
    var S = [];
    (slots && slots.length ? slots : [0, 1, 2, 3].map(function (i) { return { x: R.x0 + R.w * (0.24 + 0.17 * i), y: R.y0 + R.h * (i % 2 ? 0.36 : 0.62) }; }))
      .forEach(function (p) { var q = ptOf(p); if (q) S.push(q); });
    var X = ptOf(mapX) || { x: R.x0 + R.w * 0.88, y: R.y0 + R.h * 0.34 };
    var st;
    if (S.length >= 2) st = { x: S[0].x - (S[1].x - S[0].x) * 0.7, y: S[0].y + Math.abs(S[1].y - S[0].y) * 0.5 };
    else if (S.length === 1) st = { x: S[0].x - R.w * 0.16, y: S[0].y + R.h * 0.12 };
    else st = { x: R.x0 + R.w * 0.12, y: R.y0 + R.h * 0.72 };
    st.x = clamp(st.x, R.x0 + 14, R.x1 - 14); st.y = clamp(st.y, R.y0 + 14, R.y1 - 14);
    return { start: st, stops: S, X: X };
  }
  function routePoly(R, slots, mapX) {
    var RS = routeStops(R, slots, mapX), W = [RS.start].concat(RS.stops, [RS.X]), pts = [{ x: W[0].x, y: W[0].y }];
    for (var i = 1; i < W.length; i++) {
      var a = W[i - 1], b = W[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, side = i % 2 ? 1 : -1;
      var cx = (a.x + b.x) / 2 - dy / d * d * 0.16 * side, cy = (a.y + b.y) / 2 + dx / d * d * 0.16 * side;
      for (var j = 1; j <= 10; j++) { var f = j / 10, u = 1 - f; pts.push({ x: u * u * a.x + 2 * u * f * cx + f * f * b.x, y: u * u * a.y + 2 * u * f * cy + f * f * b.y }); }
    }
    return { pts: pts, RS: RS };
  }
  function mapRoute(map, slots, mapX) { return routePoly(mapRect(map), slots, mapX).pts; }
  function paperPath(w, h) {   // a wavy-edged parchment rectangle in (0, 0, w, h)
    return function (t) {
      var pts = [], step = 13, i, n;
      n = Math.max(3, Math.round(w / step));
      for (i = 0; i < n; i++) pts.push([w * i / n, 1.6 * hash(i * 1.3) - 0.4]);
      n = Math.max(3, Math.round(h / step));
      for (i = 0; i < n; i++) pts.push([w - 1.6 * hash(i * 2.1 + 9) + 0.4, h * i / n]);
      n = Math.max(3, Math.round(w / step));
      for (i = 0; i < n; i++) pts.push([w - w * i / n, h - 1.6 * hash(i * 3.7 + 4) + 0.4]);
      n = Math.max(3, Math.round(h / step));
      for (i = 0; i < n; i++) pts.push([1.6 * hash(i * 1.9 + 21) - 0.4, h - h * i / n]);
      poly(t, pts);
    };
  }
  function compass(g, x, y, r) {
    g.save(); g.translate(x, y);
    g.strokeStyle = rgba(MAP.ink, 0.55); g.lineWidth = 1.2; g.beginPath(); circ(g, 0, 0, r * 0.72); g.stroke();
    g.fillStyle = rgba(MAP.ink, 0.75); g.beginPath(); poly(g, [[0, -r], [r * 0.2, -r * 0.2], [r, 0], [r * 0.2, r * 0.2], [0, r], [-r * 0.2, r * 0.2], [-r, 0], [-r * 0.2, -r * 0.2]]); g.fill();
    g.fillStyle = MAP.paper; g.beginPath(); poly(g, [[0, -r], [r * 0.2, -r * 0.2], [0, 0]]); poly(g, [[r, 0], [r * 0.2, r * 0.2], [0, 0]]); poly(g, [[0, r], [-r * 0.2, r * 0.2], [0, 0]]); poly(g, [[-r, 0], [-r * 0.2, -r * 0.2], [0, 0]]); g.fill();
    dot(g, 0, 0, r * 0.14, MAP.ink);
    g.restore();
  }
  function islandDoodle(g, x, y, s, palm) {
    g.save(); g.translate(x, y); g.scale(s, s);
    g.fillStyle = rgba('#E2C98E', 0.85); g.strokeStyle = rgba(MAP.ink, 0.7); g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(-14, 2); g.quadraticCurveTo(-8, -6, 0, -6); g.quadraticCurveTo(10, -6, 14, 2); g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = rgba(MAP.wave, 0.9); g.beginPath(); g.moveTo(-18, 5); g.quadraticCurveTo(-15, 3, -12, 5); g.moveTo(12, 5); g.quadraticCurveTo(15, 3, 18, 5); g.stroke();
    if (palm) {
      g.strokeStyle = rgba(MAP.ink, 0.8); g.lineWidth = 1.4; g.beginPath(); g.moveTo(-2, -5); g.quadraticCurveTo(-1, -12, -4, -17); g.stroke();
      g.strokeStyle = rgba('#7FA06C', 0.95); g.lineWidth = 1.6; g.beginPath();
      g.moveTo(-4, -17); g.quadraticCurveTo(-9, -19, -12, -15); g.moveTo(-4, -17); g.quadraticCurveTo(0, -20, 4, -16); g.moveTo(-4, -17); g.quadraticCurveTo(-5, -21, -8, -22); g.stroke();
    }
    g.restore();
  }
  /** the static parchment (vector, design px w × h): paper, vignette edges, stains, compass, wave doodles, a fold */
  function parchment(g, w, h) {
    var pp = paperPath(w, h);
    g.lineJoin = 'round'; g.lineCap = 'round';
    g.save(); g.translate(2, 3); g.fillStyle = 'rgba(70,50,30,0.25)'; g.beginPath(); pp(g); g.fill(); g.restore();
    g.fillStyle = MAP.paper; g.beginPath(); pp(g); g.fill();
    g.save(); g.beginPath(); pp(g); g.clip();
    g.strokeStyle = rgba(MAP.edge, 0.45); g.lineWidth = 18; g.beginPath(); pp(g); g.stroke();
    g.strokeStyle = rgba(MAP.edge, 0.7); g.lineWidth = 6; g.beginPath(); pp(g); g.stroke();
    oval(g, w * 0.7, h * 0.72, w * 0.12, h * 0.08, 0.3, 'rgba(190,150,90,0.12)');
    oval(g, w * 0.22, h * 0.24, w * 0.08, h * 0.06, -0.2, 'rgba(190,150,90,0.1)');
    // fold creases
    g.strokeStyle = 'rgba(160,128,80,0.22)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(w / 2, 4); g.lineTo(w / 2 + 2, h - 4); g.moveTo(4, h / 2); g.lineTo(w - 4, h / 2 - 2); g.stroke();
    // wave doodles
    g.strokeStyle = rgba(MAP.wave, 0.85); g.lineWidth = 1.4;
    [[0.46, 0.16], [0.08, 0.42], [0.62, 0.86], [0.92, 0.66], [0.3, 0.9]].forEach(function (p) {
      var x = w * p[0], y = h * p[1]; g.beginPath(); g.moveTo(x - 7, y); g.quadraticCurveTo(x - 3.5, y - 3, x, y); g.quadraticCurveTo(x + 3.5, y + 3, x + 7, y); g.stroke();
    });
    compass(g, w - 18, 18, 10);
    islandDoodle(g, w * 0.88, h * 0.34 + 8, 1, false);   // the treasure island under the X (default position)
    g.restore();
    // the curled corner (bottom-right)
    g.fillStyle = '#F8EDD2'; g.strokeStyle = rgba(MAP.line, 0.8); g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(w - 16, h); g.quadraticCurveTo(w - 12, h - 10, w, h - 15); g.lineTo(w - 6, h - 4); g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = MAP.line; g.lineWidth = 2.2; g.beginPath(); pp(g); g.stroke();
    // two nails at the top
    [[w * 0.18, 8], [w * 0.82, 8]].forEach(function (p) { dot(g, p[0], p[1], 3, '#7A6450'); dot(g, p[0] - 0.8, p[1] - 0.9, 1, 'rgba(255,255,255,0.6)'); });
  }
  function mapBitmap(ctx, w, h) {
    if (!canDOM()) return null;
    var dev = Math.min(4, devScale(ctx)), key = 'map:' + Math.round(w) + 'x' + Math.round(h) + '|' + dev.toFixed(2), c = sget(key);
    if (c) { stats.mapHit++; return c; }
    try {
      c = makeCanvas((w + 6) * dev, (h + 6) * dev);
      var g = c.getContext('2d'); if (!g) return null;
      g.setTransform(dev, 0, 0, dev, 0, 0); parchment(g, w, h); stats.mapBuilt++; sput(key, c);
      return c;
    } catch (e) { return null; }
  }
  function strokePoly(ctx, pts, n) {
    ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < n; i++) ctx.lineTo(pts[i].x, pts[i].y);
  }
  function drawVine(ctx, a, b, c, d) {
    if (!ctx) return;
    var R, o;
    if (a && typeof a === 'object') { R = mapRect(a); o = b || {}; }
    else {
      var x = num(a, 0), y0 = num(b, 0); R = mapRect({ x0: x - 110, y0: y0, x1: x + 110, y1: y0 + 150 }); o = (d && typeof d === 'object') ? d : {};
      if (c != null && isFinite(+c) && o.postY == null) o = Object.assign({}, o, { postY: Math.max(+c, y0 + 160) });
    }
    var al = o.alpha == null ? 1 : clamp01(num(o.alpha, 1)); if (al <= 0.001) return;
    var t = num(o.t, 0) % 3600, lit = clamp01(o.lit), xs = clamp01(o.x), wind = clamp01(o.wind), rain = clamp01(o.rain);
    var postY = num(o.postY, R.y1 + 0.45 * R.h), cx = (R.x0 + R.x1) / 2;
    var kk = Math.max(0.6, Math.min(R.w / 220, R.h / 150));
    ctx.save(); ctx.globalAlpha *= al; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // ---- the driftwood post (behind the map) + its sand mound
    if (postY > R.y0 + 20) {
      oval(ctx, cx + 2, postY + 1, 20, 6, 0, rgba('#C9AE7A', 0.6));
      ctx.fillStyle = POST.base; ctx.beginPath(); rpoly(ctx, [[cx - 7, R.y0 + 20], [cx + 6, R.y0 + 20], [cx + 8, postY], [cx - 8, postY]], [3, 3, 2, 2]); ctx.fill();
      ctx.fillStyle = POST.dark; ctx.fillRect(cx + 2, R.y1, 5, Math.max(0, postY - R.y1 - 1));
      ctx.strokeStyle = rgba(POST.line, 0.5); ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(cx - 3, R.y1 + 4); ctx.lineTo(cx - 3.5, postY - 3); ctx.stroke();
      ctx.strokeStyle = POST.line; ctx.lineWidth = 2.4; ctx.beginPath(); rpoly(ctx, [[cx - 7, R.y0 + 20], [cx + 6, R.y0 + 20], [cx + 8, postY], [cx - 8, postY]], [3, 3, 2, 2]); ctx.stroke();
      oval(ctx, cx, postY + 1, 13, 4, 0, '#E3CC9C');
    }
    // ---- the parchment (cached bitmap), with a gentle flutter in the wind
    ctx.save(); ctx.translate(R.x0, R.y0);
    var fl = 0.02 * wind * Math.sin(t * 5.3);
    if (fl) ctx.transform(1, fl * 0.5, fl, 1, 0, 0);
    var bm = mapBitmap(ctx, R.w, R.h);
    if (bm) ctx.drawImage(bm, 0, 0, R.w + 6, R.h + 6); else parchment(ctx, R.w, R.h);
    if (rain > 0.01) { oval(ctx, R.w * 0.3, R.h * 0.4, 14, 9, 0.3, rgba('#B89A64', 0.16 * rain)); oval(ctx, R.w * 0.76, R.h * 0.2, 10, 7, -0.2, rgba('#B89A64', 0.14 * rain)); }
    ctx.restore();
    // ---- the route: beach doodle, dashed path, empty stamp sockets, the X
    var RT = routePoly(R, o.slots, o.mapX), pts = RT.pts, RS = RT.RS;
    if (fl) { ctx.save(); ctx.translate(R.x0, R.y0); ctx.transform(1, fl * 0.5, fl, 1, 0, 0); ctx.translate(-R.x0, -R.y0); }
    islandDoodle(ctx, RS.start.x, RS.start.y + 6 * kk, 0.9 * kk, true);
    ctx.strokeStyle = rgba(MAP.ink, 0.85); ctx.lineWidth = 2.6 * kk;
    if (ctx.setLineDash) { ctx.setLineDash([6 * kk, 5 * kk]); ctx.lineDashOffset = 0; }
    strokePoly(ctx, pts, pts.length); ctx.stroke();
    if (ctx.setLineDash) ctx.setLineDash([]);
    RS.stops.forEach(function (s) {
      dot(ctx, s.x, s.y, 21 * kk, rgba('#FBF3DD', 0.55));
      ctx.strokeStyle = rgba(MAP.faint, 0.85); ctx.lineWidth = 1.6 * kk;
      if (ctx.setLineDash) ctx.setLineDash([4 * kk, 3.5 * kk]);
      ctx.beginPath(); circ(ctx, s.x, s.y, 21 * kk); ctx.stroke();
      if (ctx.setLineDash) ctx.setLineDash([]);
    });
    // lit route (finale): bright gold up to lit·length, a sparkle at its head
    var cum = [0];
    for (var i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    var Ltot = cum[cum.length - 1] || 1;
    if (lit > 0.001) {
      var ls = lit * Ltot, n = 1; while (n < pts.length && cum[n] <= ls) n++;
      var head = pts[pts.length - 1];
      if (n < pts.length) { var f = (ls - cum[n - 1]) / Math.max(1e-6, cum[n] - cum[n - 1]); head = { x: pts[n - 1].x + (pts[n].x - pts[n - 1].x) * f, y: pts[n - 1].y + (pts[n].y - pts[n - 1].y) * f }; }
      var lp = pts.slice(0, n).concat([head]);
      ctx.strokeStyle = 'rgba(255,214,110,0.45)'; ctx.lineWidth = 9 * kk; strokePoly(ctx, lp, lp.length); ctx.stroke();
      ctx.strokeStyle = MAP.lit; ctx.lineWidth = 4 * kk; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,252,236,0.95)'; ctx.lineWidth = 1.4 * kk; ctx.stroke();
      if (lit < 0.999) { ctx.save(); ctx.translate(head.x, head.y); ctx.rotate(t * 3); sparkle(ctx, 0, 0, 9 * kk, 'rgba(255,246,206,0.95)'); sparkle(ctx, 0, 0, 5 * kk, '#FFFFFF'); ctx.restore(); }
    }
    // the X (red-free: gold with a dark-brown outline), sparkling with o.x
    var X = RS.X, xr = 9 * kk * (1 + 0.18 * xs * Math.sin(t * 8));
    if (xs > 0.01) {
      var xg = ctx.createRadialGradient(X.x, X.y, 2, X.x, X.y, 30 * kk);
      xg.addColorStop(0, rgba('#FFF4C8', 0.95 * xs)); xg.addColorStop(0.5, rgba(GOLD, 0.55 * xs)); xg.addColorStop(1, rgba(GOLD, 0));
      ctx.fillStyle = xg; ctx.beginPath(); circ(ctx, X.x, X.y, 30 * kk); ctx.fill();
    }
    var xpath = function () { ctx.beginPath(); ctx.moveTo(X.x - xr, X.y - xr); ctx.lineTo(X.x + xr, X.y + xr); ctx.moveTo(X.x + xr, X.y - xr); ctx.lineTo(X.x - xr, X.y + xr); };
    xpath(); ctx.strokeStyle = '#6E5236'; ctx.lineWidth = 7.4 * kk; ctx.stroke();
    xpath(); ctx.strokeStyle = MAP.x; ctx.lineWidth = 4 * kk; ctx.stroke();
    if (xs > 0.01) {
      for (var sp = 0; sp < 4; sp++) {
        var sa = t * 1.6 + sp * TAU / 4, sr = (16 + 3 * Math.sin(t * 5 + sp)) * kk;
        sparkle(ctx, X.x + Math.cos(sa) * sr, X.y + Math.sin(sa) * sr, (3 + 2.5 * xs) * kk * (0.6 + 0.4 * Math.sin(t * 7 + sp * 2)), rgba('#FFFFFF', 0.95 * xs));
      }
    }
    if (fl) ctx.restore();
    ctx.restore();
  }

  // ================================================================= SLINGSHOT (drawPlatform = posts + back strands, drawSlingFront)
  function slingOf(L) {
    var s = L && L.sling, pad = L && L.pad && ptOf(L.pad);
    if (s && isFinite(+s.lx) && isFinite(+s.ly) && isFinite(+s.rx) && isFinite(+s.ry)) {
      return { lx: +s.lx, ly: +s.ly, rx: +s.rx, ry: +s.ry, postY: num(s.postY, Math.max(+s.ly, +s.ry) + 150) };
    }
    if (pad) return { lx: pad.x - 70, ly: pad.y - 120, rx: pad.x + 70, ry: pad.y - 120, postY: pad.y + 30 };
    return { lx: -70, ly: -120, rx: 70, ry: -120, postY: 30 };
  }
  /** the band geometry: tips, attach points (on the rope wraps), the pouch, its two ends and the unit vector u (pouch → front) */
  function slingPoints(L, o) {
    o = o || {};
    var s = slingOf(L), pq = ptOf(o.pouch), M = { x: (s.lx + s.rx) / 2, y: (s.ly + s.ry) / 2 };
    var pouch = pq || { x: M.x, y: M.y + 50 };
    var A = [{ x: s.lx, y: s.ly + 12 }, { x: s.rx, y: s.ry + 12 }], Am = { x: (A[0].x + A[1].x) / 2, y: (A[0].y + A[1].y) / 2 };
    var dx = Am.x - pouch.x, dy = Am.y - pouch.y, d = Math.hypot(dx, dy), u = d > 1 ? { x: dx / d, y: dy / d } : { x: 0, y: -1 };
    var n = { x: -u.y, y: u.x }; if (n.x < 0 || (n.x === 0 && n.y < 0)) { n.x = -n.x; n.y = -n.y; }
    var hp = 21;
    return { s: s, tips: [{ x: s.lx, y: s.ly }, { x: s.rx, y: s.ry }], attach: A, pouch: pouch, u: u, n: n,
      ends: [{ x: pouch.x - n.x * hp, y: pouch.y - n.y * hp }, { x: pouch.x + n.x * hp, y: pouch.y + n.y * hp }], pull: d };
  }
  function slingArgs(a, b, c, d) {
    if (a && typeof a === 'object') return { L: a, o: (b && typeof b === 'object') ? b : {} };
    var x0 = num(a, 0), x1 = num(b, x0 + 200), y = num(c, 0), o = (d && typeof d === 'object') ? d : {};
    var px = o.padX != null && isFinite(+o.padX) ? +o.padX : (x0 + x1) / 2;
    return { L: { pad: { x: px, y: y } }, o: o };
  }
  function kelpStrand(ctx, A, E, sag, w, stretch, off, front) {
    var mx = (A.x + E.x) / 2, my = (A.y + E.y) / 2 + sag, dx = E.x - A.x, dy = E.y - A.y, d = Math.hypot(dx, dy) || 1;
    mx += -dy / d * off; my += dx / d * off;
    var path = function () { ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.quadraticCurveTo(mx, my, E.x, E.y); };
    var base = mix(KELP.base, '#A9B878', 0.45 * stretch);
    path(); ctx.strokeStyle = KELP.line; ctx.lineWidth = w + 4; ctx.stroke();
    path(); ctx.strokeStyle = front ? base : mix(base, KELP.line, 0.25); ctx.lineWidth = w; ctx.stroke();
    path(); ctx.strokeStyle = rgba(KELP.light, front ? 0.75 : 0.45); ctx.lineWidth = Math.max(1, w * 0.26); ctx.stroke();
    if (front && w > 5) {   // two little kelp bladders along the strand
      [0.36, 0.68].forEach(function (f) {
        var u = 1 - f, bx = u * u * A.x + 2 * u * f * mx + f * f * E.x, by = u * u * A.y + 2 * u * f * my + f * f * E.y;
        oval(ctx, bx, by, w * 0.55, w * 0.42, Math.atan2(dy, dx), KELP.bladder);
        ctx.strokeStyle = KELP.line; ctx.lineWidth = 1.2; ctx.beginPath(); ell(ctx, bx, by, w * 0.55, w * 0.42, Math.atan2(dy, dx)); ctx.stroke();
        dot(ctx, bx - w * 0.15, by - w * 0.15, w * 0.14, 'rgba(255,255,240,0.6)');
      });
    }
  }
  function slingPost(ctx, tip, postY, side, glow, t) {
    var h = Math.max(30, postY - tip.y), bx = tip.x - side * h * 0.1, by = postY;
    var nx = bx - tip.x, ny = by - tip.y, nd = Math.hypot(nx, ny) || 1, px = -ny / nd, py = nx / nd;
    var pts = [[tip.x + px * 7, tip.y + py * 7 - 2], [tip.x - px * 7, tip.y - py * 7 - 2], [bx - px * 9, by], [bx + px * 9, by]];
    // sand mound behind the foot
    oval(ctx, bx, by + 2, 22, 7, 0, '#D9BE86'); oval(ctx, bx - 2, by, 18, 5.4, 0, '#EBD7AE');
    ctx.fillStyle = POST.base; ctx.beginPath(); rpoly(ctx, pts, [6, 6, 2, 2]); ctx.fill();
    ctx.save(); ctx.beginPath(); rpoly(ctx, pts, [6, 6, 2, 2]); ctx.clip();
    ctx.fillStyle = POST.dark; ctx.beginPath(); ctx.moveTo(tip.x + px * 2, tip.y); ctx.lineTo(tip.x + px * 9, tip.y); ctx.lineTo(bx + px * 10, by); ctx.lineTo(bx + px * 3, by); ctx.closePath(); ctx.fill();
    ctx.fillStyle = rgba(POST.light, 0.7); ctx.beginPath(); ctx.moveTo(tip.x - px * 5, tip.y); ctx.lineTo(tip.x - px * 3, tip.y); ctx.lineTo(bx - px * 4, by); ctx.lineTo(bx - px * 6.5, by); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = rgba(POST.line, 0.45); ctx.lineWidth = 1.1; ctx.beginPath();
    ctx.moveTo(tip.x - px * 1, tip.y + 30); ctx.lineTo(bx - px * 1.5, by - 10); ctx.moveTo(tip.x + px * 4, tip.y + 50); ctx.quadraticCurveTo(tip.x + px * 5 + nx * 0.5, tip.y + ny * 0.5, bx + px * 5, by - 24);
    ctx.stroke();
    oval(ctx, tip.x + nx * 0.62 - px * 1, tip.y + ny * 0.62, 2.6, 4, Math.atan2(ny, nx), rgba(POST.line, 0.55));   // a knot
    ctx.restore();
    ctx.strokeStyle = POST.line; ctx.lineWidth = 2.6; ctx.beginPath(); rpoly(ctx, pts, [6, 6, 2, 2]); ctx.stroke();
    // end grain on top
    oval(ctx, tip.x, tip.y - 2, 6.4, 2.6, 0, POST.light); ctx.strokeStyle = POST.line; ctx.lineWidth = 1.4; ctx.beginPath(); ell(ctx, tip.x, tip.y - 2, 6.4, 2.6, 0); ctx.stroke();
    ctx.strokeStyle = rgba(POST.line, 0.5); ctx.lineWidth = 0.8; ctx.beginPath(); ell(ctx, tip.x, tip.y - 2, 3, 1.2, 0); ctx.stroke();
    // rope wraps where the band is tied
    for (var r = 0; r < 3; r++) {
      var yy = tip.y + 7 + r * 5.6, xx = tip.x + (bx - tip.x) * (yy - tip.y) / h;
      ctx.fillStyle = ROPE.base; ctx.beginPath(); rrect(ctx, xx - 8.6, yy - 2.4, 17.2, 4.8, 2.4); ctx.fill();
      ctx.strokeStyle = ROPE.line; ctx.lineWidth = 1.2; ctx.beginPath(); rrect(ctx, xx - 8.6, yy - 2.4, 17.2, 4.8, 2.4); ctx.stroke();
    }
    if (glow > 0.01) {
      ctx.strokeStyle = rgba('#FFE27A', 0.8 * glow * (0.7 + 0.3 * Math.sin(t * 6))); ctx.lineWidth = 3;
      ctx.beginPath(); rpoly(ctx, pts, [6, 6, 2, 2]); ctx.stroke();
    }
  }
  function drawPlatform(ctx, a, b, c, d) {
    if (!ctx) return;
    var A = slingArgs(a, b, c, d), o = A.o, G2 = slingPoints(A.L, o), s = G2.s;
    var stretch = clamp01(o.stretch), wob = clamp(num(o.wob, 0), -1, 1), t = num(o.t, 0) % 3600, glow = clamp01(o.glow);
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    slingPost(ctx, G2.tips[0], s.postY, -1, glow, t);
    slingPost(ctx, G2.tips[1], s.postY, 1, glow, t);
    // back strands → the pouch's back edge
    var w = 8.5 * (1 - 0.4 * stretch), sag = 7 * (1 - stretch);
    [0, 1].forEach(function (i) {
      var E = { x: G2.ends[i].x - G2.u.x * 4, y: G2.ends[i].y - G2.u.y * 4 }, At = { x: G2.attach[i].x, y: G2.attach[i].y - 2 };
      kelpStrand(ctx, At, E, sag, w * 0.9, stretch, wob * 12 * Math.sin(t * 28 + i * 2.2), false);
    });
    // the leather pouch (behind the rocket)
    var P0 = G2.pouch, ang = Math.atan2(G2.n.y, G2.n.x), cxp = P0.x - G2.u.x * 5, cyp = P0.y - G2.u.y * 5;
    ctx.save(); ctx.translate(cxp, cyp); ctx.rotate(ang);
    ctx.fillStyle = LEATHER.base; ctx.beginPath(); ell(ctx, 0, 0, 24, 10, 0); ctx.fill();
    ctx.fillStyle = LEATHER.dark; ctx.beginPath(); ell(ctx, 0, 2.5, 20, 6, 0); ctx.fill();
    ctx.strokeStyle = LEATHER.stitch; ctx.lineWidth = 1.1; if (ctx.setLineDash) ctx.setLineDash([2.4, 2.4]);
    ctx.beginPath(); ctx.ellipse(0, 0, 20, 7, 0, Math.PI * 1.1, Math.PI * 1.9, false); ctx.stroke(); if (ctx.setLineDash) ctx.setLineDash([]);
    ctx.strokeStyle = LEATHER.line; ctx.lineWidth = 2.2; ctx.beginPath(); ell(ctx, 0, 0, 24, 10, 0); ctx.stroke();
    ctx.restore();
    ctx.restore();
  }
  function drawSlingFront(ctx, a, b) {
    if (!ctx) return;
    var A = slingArgs(a, b), o = A.o, G2 = slingPoints(A.L, o);
    var al = o.alpha == null ? 1 : clamp01(num(o.alpha, 1)); if (al <= 0.001) return;
    var stretch = clamp01(o.stretch), wob = clamp(num(o.wob, 0), -1, 1), t = num(o.t, 0) % 3600;
    ctx.save(); ctx.globalAlpha *= al; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var w = 9.5 * (1 - 0.4 * stretch), sag = 8 * (1 - stretch);
    [0, 1].forEach(function (i) {
      var E = { x: G2.ends[i].x + G2.u.x * 3, y: G2.ends[i].y + G2.u.y * 3 }, At = { x: G2.attach[i].x, y: G2.attach[i].y + 2 };
      kelpStrand(ctx, At, E, sag, w, stretch, wob * 14 * Math.sin(t * 28 + i * 2.2 + 0.6), true);
      // the knot where the strand meets the pouch
      dot(ctx, E.x, E.y, w * 0.62, LEATHER.base); ctx.strokeStyle = LEATHER.line; ctx.lineWidth = 1.6; ctx.beginPath(); circ(ctx, E.x, E.y, w * 0.62); ctx.stroke();
    });
    ctx.restore();
  }

  // ================================================================= TRAIL (soft cream dots) + AIM ARC
  function cleanPts(pts) {
    var out = [];
    if (!pts || typeof pts.length !== 'number') return out;
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i]; if (!p) continue;
      var x = p.x != null ? +p.x : +p[0], y = p.y != null ? +p.y : +p[1];
      if (isFinite(x) && isFinite(y)) out.push([x, y]);
    }
    return out;
  }
  var TRAIL_STEP = 22, tmemo = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function trailDots(pts) {
    var sig = null;
    if (tmemo && pts && typeof pts === 'object') {
      var f = pts[0], l = pts[pts.length - 1];
      sig = pts.length + ':' + (f ? (f.x != null ? f.x : f[0]) + ',' + (f.y != null ? f.y : f[1]) : '') + ':' + (l ? (l.x != null ? l.x : l[0]) + ',' + (l.y != null ? l.y : l[1]) : '');
      var m = tmemo.get(pts); if (m && m.sig === sig) return m;
    }
    var P2 = cleanPts(pts), d = [], L = 0, next = 0;
    for (var i = 0; i < P2.length; i++) {
      if (i === 0) { d.push([P2[0][0], P2[0][1], 0]); next = TRAIL_STEP; continue; }
      var ax = P2[i - 1][0], ay = P2[i - 1][1], seg = Math.hypot(P2[i][0] - ax, P2[i][1] - ay);
      while (seg > 0 && next <= L + seg) { var u = (next - L) / seg; d.push([ax + (P2[i][0] - ax) * u, ay + (P2[i][1] - ay) * u, next]); next += TRAIL_STEP; }
      L += seg;
    }
    var out = { d: d, L: L, P: P2, sig: sig };
    if (tmemo && sig) try { tmemo.set(pts, out); } catch (e) { /* not an object */ }
    return out;
  }
  function pointAt(T, s) {
    var P2 = T.P, acc = 0;
    for (var i = 1; i < P2.length; i++) {
      var seg = Math.hypot(P2[i][0] - P2[i - 1][0], P2[i][1] - P2[i - 1][1]);
      if (acc + seg >= s && seg > 0) { var u = (s - acc) / seg; return [P2[i - 1][0] + (P2[i][0] - P2[i - 1][0]) * u, P2[i - 1][1] + (P2[i][1] - P2[i - 1][1]) * u]; }
      acc += seg;
    }
    return P2[P2.length - 1];
  }
  var glowSprites = {};
  /** a cached soft glow dot (64 px canvas): 'dot' cream trail dot, 'lit' bright white-gold, 'glint' white sparkle glow */
  function glowSprite(kind) {
    if (glowSprites[kind] !== undefined) return glowSprites[kind];
    var c = null;
    if (canDOM()) {
      try {
        c = makeCanvas(64, 64); var g = c.getContext('2d');
        if (!g) c = null;
        else {
          var S = {
            dot: [[0, 'rgba(255,253,244,1)'], [0.2, 'rgba(255,246,222,1)'], [0.28, 'rgba(214,186,130,0.95)'], [0.33, 'rgba(255,248,226,0.45)'], [0.6, 'rgba(255,250,232,0.14)'], [1, 'rgba(255,250,232,0)']],
            lit: [[0, 'rgba(255,255,255,1)'], [0.2, 'rgba(255,248,210,1)'], [0.3, 'rgba(250,200,90,0.95)'], [0.4, 'rgba(255,220,130,0.55)'], [0.7, 'rgba(255,210,110,0.18)'], [1, 'rgba(255,200,100,0)']],
            glint: [[0, 'rgba(255,255,255,1)'], [0.18, 'rgba(255,252,236,1)'], [0.3, 'rgba(255,240,190,0.55)'], [0.6, 'rgba(255,236,170,0.16)'], [1, 'rgba(255,236,170,0)']]
          }[kind];
          var gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
          S.forEach(function (s) { gr.addColorStop(s[0], s[1]); });
          g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
        }
      } catch (e) { c = null; }
    }
    return (glowSprites[kind] = c);
  }
  function glowDot(ctx, x, y, r, a, kind) {   // r = core radius; the glow reaches ≈ 3.2·r
    if (a <= 0.003) return;
    var sp = glowSprite(kind), R = r * 3.2;
    ctx.globalAlpha = Math.min(1, a);
    if (sp) { ctx.drawImage(sp, x - R, y - R, R * 2, R * 2); return; }
    ctx.globalAlpha = Math.min(1, a * 0.3); dot(ctx, x, y, R * 0.6, kind === 'lit' ? '#FFD27A' : '#FFF6E0');
    ctx.globalAlpha = Math.min(1, a); dot(ctx, x, y, r, kind === 'dot' ? '#D6BA82' : '#FFE7A0'); dot(ctx, x, y, r * 0.72, kind === 'lit' ? '#FFFFFF' : '#FFFBF0');
  }
  function drawTrail(ctx, pts, opt) {
    if (!ctx || !pts) return;
    var o = opt || {}, a = o.alpha == null ? 1 : clamp01(num(o.alpha, 1)); if (a <= 0.001) return;
    var lit = clamp01(o.lit), t = num(o.t, 0) % 3600, night = clamp01(o.night);
    var T = trailDots(pts); if (!T.d.length) return;
    var litS = lit * T.L, base = ctx.globalAlpha;
    ctx.save();
    for (var i = 0; i < T.d.length; i++) {
      var p = T.d[i], on = lit > 0 && p[2] <= litS + 0.01, tw = 0.72 + 0.28 * Math.sin(t * 3.1 + i * 1.93);
      var r = (on ? 3.6 : 3) * (1 + 0.2 * night) * (0.92 + 0.08 * tw);
      glowDot(ctx, p[0], p[1], r, base * a * (on ? 1 : 0.85) * (0.82 + 0.18 * tw), on ? 'lit' : 'dot');
    }
    if (lit > 0.001 && lit < 0.999 && T.L > 0) {   // the spark running along the path
      var h = pointAt(T, litS);
      glowDot(ctx, h[0], h[1], 6, base * a, 'lit');
      ctx.globalAlpha = base * a;
      ctx.save(); ctx.translate(h[0], h[1]); ctx.rotate(t * 3);
      sparkle(ctx, 0, 0, 11, 'rgba(255,248,214,0.95)'); sparkle(ctx, 0, 0, 6, '#FFFFFF');
      ctx.restore();
    }
    ctx.restore();
  }
  var AIM_STEP = 17;
  function drawAim(ctx, pts, opt) {
    if (!ctx || !pts) return;
    var o = opt || {}, a = o.alpha == null ? 1 : clamp01(num(o.alpha, 1)), t = num(o.t, 0) % 3600; if (a <= 0.001) return;
    var snapped = clamp01(o.snapped), T = trailDots(pts); if (T.P.length < 2 || !(T.L > 1)) return;
    var col = mix('#FFFFFF', '#FFCC55', snapped), ring = mix('#FFFFFF', '#FFD873', snapped), base = ctx.globalAlpha, ph = (t * 30) % AIM_STEP;
    ctx.save();
    for (var s = ph; s <= T.L - 6; s += AIM_STEP) {
      var f = s / T.L, p = pointAt(T, s), r = 2.6 + 3.4 * f, al = base * a * (0.45 + 0.55 * f);
      ctx.globalAlpha = al * 0.9; dot(ctx, p[0] + 1.2, p[1] + 2.2, r + 0.8, 'rgba(24,56,66,0.28)');
      ctx.globalAlpha = al; dot(ctx, p[0], p[1], r, col);
      if (snapped > 0.01) { ctx.globalAlpha = al * snapped; ctx.strokeStyle = 'rgba(170,110,20,0.6)'; ctx.lineWidth = 1; ctx.beginPath(); circ(ctx, p[0], p[1], r); ctx.stroke(); }
    }
    var q = T.P[T.P.length - 1], rr = 10 + 1.6 * Math.sin(t * 6) + 2 * snapped;
    ctx.globalAlpha = base * a * 0.8;
    ctx.strokeStyle = 'rgba(24,56,66,0.28)'; ctx.lineWidth = 4.4; ctx.beginPath(); ell(ctx, q[0] + 1, q[1] + 2, rr, rr * 0.5, 0); ctx.stroke();
    ctx.globalAlpha = base * a;
    ctx.strokeStyle = ring; ctx.lineWidth = 3; ctx.beginPath(); ell(ctx, q[0], q[1], rr, rr * 0.5, 0); ctx.stroke();
    dot(ctx, q[0], q[1], 3, ring);
    ctx.restore();
  }

  // ================================================================= PUFFS / BUBBLES / DROPS, GLINTS, RIPPLES, SPLASHES
  function drawPuff(ctx, x, y, r, a, kind) {
    if (!ctx) return;
    a = a == null ? 1 : clamp01(num(a, 1)); r = num(r, 6); if (a <= 0.001 || !(r > 0)) return;
    x = num(x, 0); y = num(y, 0);
    ctx.save(); ctx.globalAlpha *= a;
    if (kind === 'spark') {
      dot(ctx, x, y, r * 1.2, 'rgba(255,232,176,0.35)');
      sparkle(ctx, x, y, r, '#FFE8B0'); sparkle(ctx, x, y, r * 0.5, '#FFFFFF');
    } else if (kind === 'bubble') {
      dot(ctx, x, y, r, 'rgba(225,248,248,0.22)');
      ctx.strokeStyle = 'rgba(60,140,150,0.35)'; ctx.lineWidth = Math.max(0.8, r * 0.2); ctx.beginPath(); circ(ctx, x + r * 0.06, y + r * 0.08, r); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = Math.max(0.8, r * 0.14); ctx.beginPath(); circ(ctx, x, y, r); ctx.stroke();
      ctx.lineWidth = Math.max(0.8, r * 0.18); ctx.beginPath(); ctx.arc(x, y, r * 0.62, Math.PI * 1.08, Math.PI * 1.45); ctx.stroke();
      dot(ctx, x + r * 0.38, y + r * 0.36, r * 0.12, 'rgba(255,255,255,0.8)');
    } else if (kind === 'drop') {
      ctx.fillStyle = '#E4F8F6'; ctx.strokeStyle = 'rgba(60,140,150,0.75)'; ctx.lineWidth = Math.max(0.8, r * 0.16);
      ctx.beginPath(); ctx.moveTo(x, y - r * 1.6); ctx.quadraticCurveTo(x + r * 0.9, y - r * 0.4, x + r * 0.9, y + r * 0.2);
      ctx.arc(x, y + r * 0.2, r * 0.9, 0, Math.PI); ctx.quadraticCurveTo(x - r * 0.9, y - r * 0.4, x, y - r * 1.6); ctx.closePath();
      ctx.fill(); ctx.stroke();
      oval(ctx, x - r * 0.32, y - r * 0.05, r * 0.18, r * 0.36, -0.3, 'rgba(255,255,255,0.95)');
    } else {
      dot(ctx, x + r * 0.14, y + r * 0.16, r, '#EADCC2');
      dot(ctx, x - r * 0.06, y - r * 0.07, r * 0.9, '#FFF6E6');
      dot(ctx, x - r * 0.36, y - r * 0.38, r * 0.27, 'rgba(255,255,255,0.9)');
      ctx.strokeStyle = 'rgba(196,176,146,0.55)'; ctx.lineWidth = Math.max(0.8, r * 0.09);
      ctx.beginPath(); circ(ctx, x + r * 0.05, y + r * 0.05, r * 1.02); ctx.stroke();
    }
    ctx.restore();
  }
  /** a small sparkle / glint (finale burst, sandbar shine); kept under the old name */
  function drawFirefly(ctx, x, y, r, a) {
    if (!ctx) return;
    a = a == null ? 1 : clamp01(num(a, 1)); r = num(r, 4); if (a <= 0.001 || !(r > 0)) return;
    x = num(x, 0); y = num(y, 0);
    var base = ctx.globalAlpha;
    ctx.save();
    glowDot(ctx, x, y, r, base * a * 0.9, 'glint');
    ctx.globalAlpha = Math.min(1, base * a);
    sparkle(ctx, x, y, r * 2.4, 'rgba(255,250,226,0.95)');
    sparkle(ctx, x, y, r * 1.2, '#FFFFFF');
    dot(ctx, x, y, r * 0.42, '#FFFFFF');
    ctx.restore();
  }
  function drawRipple(ctx, x, y, r, a) {
    if (!ctx) return;
    a = a == null ? 1 : clamp01(num(a, 1)); r = num(r, 10); if (a <= 0.001 || !(r > 0)) return;
    x = num(x, 0); y = num(y, 0);
    ctx.save(); ctx.globalAlpha *= a;
    ctx.strokeStyle = 'rgba(40,110,120,0.25)'; ctx.lineWidth = Math.max(1, Math.min(4, r * 0.06)) + 1.4;
    ctx.beginPath(); ell(ctx, x, y + 1.2, r, r * 0.35, 0); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(1, Math.min(4, r * 0.06));
    ctx.beginPath(); ell(ctx, x, y, r, r * 0.35, 0); ctx.stroke();
    if (r > 8) { ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = Math.max(0.8, Math.min(2.4, r * 0.035)); ctx.beginPath(); ell(ctx, x, y, r * 0.66, r * 0.66 * 0.35, 0); ctx.stroke(); }
    ctx.restore();
  }
  function drawSplash(ctx, x, y, s, k) {
    if (!ctx) return;
    s = num(s, 60); k = clamp01(num(k, 0)); if (!(s > 0) || k >= 0.999) return;
    x = num(x, 0); y = num(y, 0);
    var fade = Math.pow(1 - k, 0.7);
    ctx.save(); ctx.globalAlpha *= fade; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // the foam pool on the water
    var pr = s * (0.32 + 0.3 * k);
    oval(ctx, x, y, pr, pr * 0.32, 0, 'rgba(255,255,255,0.55)');
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(1, s * 0.03); ctx.beginPath(); ell(ctx, x, y, pr, pr * 0.32, 0); ctx.stroke();
    // the crown (early life): a spiky white wall
    if (k < 0.6) {
      var cw = s * (0.28 + 0.22 * k), ch = s * 0.5 * Math.sin(Math.min(1, k / 0.6) * Math.PI) + 2, pts = [];
      pts.push([x - cw, y]);
      for (var i = 0; i <= 6; i++) { var f = i / 6, xx = x - cw * 1.1 + f * cw * 2.2, tip = i % 2 ? 0.62 : 1; pts.push([xx, y - ch * tip * (0.75 + 0.25 * Math.sin(f * Math.PI))]); }
      pts.push([x + cw, y]);
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      for (var j = 1; j < pts.length; j++) ctx.lineTo(pts[j][0], pts[j][1]);
      ctx.quadraticCurveTo(x, y + cw * 0.3, pts[0][0], pts[0][1]); ctx.closePath();
      ctx.fillStyle = '#F4FFFD'; ctx.fill();
      ctx.strokeStyle = 'rgba(60,140,150,0.7)'; ctx.lineWidth = Math.max(1, s * 0.025); ctx.stroke();
      ctx.fillStyle = 'rgba(190,233,230,0.8)'; ctx.beginPath(); ell(ctx, x + cw * 0.3, y - ch * 0.25, cw * 0.35, ch * 0.18 + 0.5, 0); ctx.fill();
    }
    // flying droplets (ballistic)
    for (var d = 0; d < 7; d++) {
      var sd = hash(d * 5.3 + 1), dx = (d - 3) / 3 * s * (0.25 + 0.55 * k) * (0.8 + 0.4 * sd), up = 4 * k * (1 - k) * s * (0.55 + 0.45 * sd) * (1 - Math.abs(d - 3) / 6);
      var dr = s * 0.05 * (1 - 0.4 * k) * (0.8 + 0.4 * sd);
      if (dr > 0.3) { dot(ctx, x + dx, y - up, dr, '#F4FFFD'); ctx.strokeStyle = 'rgba(60,140,150,0.6)'; ctx.lineWidth = Math.max(0.6, dr * 0.3); ctx.beginPath(); circ(ctx, x + dx, y - up, dr); ctx.stroke(); }
    }
    ctx.restore();
  }

  // ================================================================= THE WAVE WIPE
  function drawWave(ctx, layout, k, dir) {
    if (!ctx) return;
    k = clamp01(num(k, 0)); if (k <= 0.001 || k >= 0.999) return;
    var W = num(layout && layout.W, 1280), H = num(layout && layout.H, 720); if (!(W > 0) || !(H > 0)) return;
    var dx = num(dir && dir.x, 1), dy = num(dir && dir.y, 0); if (!(Math.hypot(dx, dy) > 1e-6)) { dx = 1; dy = 0; }
    var ang = Math.atan2(dy, dx), ca = Math.abs(Math.cos(ang)), sa = Math.abs(Math.sin(ang));
    var D = W * ca + H * sa, Pd = W * sa + H * ca, B = D * 1.3, front = -D / 2 + k * (D + B), back = front - B, t = k * 6;
    ctx.save();
    ctx.translate(W / 2, H / 2); ctx.rotate(ang);
    var v0 = -Pd / 2 - 40, v1 = Pd / 2 + 40, n = Math.max(8, Math.ceil((v1 - v0) / 46));
    var edge = function (base, amp, ph) { var a = []; for (var i = 0; i <= n; i++) { var v = v0 + (v1 - v0) * i / n; a.push([base + amp * Math.sin(v / 70 + ph) + amp * 0.5 * Math.sin(v / 31 + ph * 1.7), v]); } return a; };
    var F = edge(front, 26, t), Bk = edge(back, 20, t * 0.8 + 2);
    // the water body
    ctx.beginPath(); ctx.moveTo(Bk[0][0], Bk[0][1]);
    F.forEach(function (p) { ctx.lineTo(p[0], p[1]); });
    for (var j = Bk.length - 1; j >= 0; j--) ctx.lineTo(Bk[j][0], Bk[j][1]);
    ctx.closePath();
    var gr = ctx.createLinearGradient(back, 0, front, 0);
    gr.addColorStop(0, '#9ADBD6'); gr.addColorStop(0.35, SEA.near); gr.addColorStop(0.78, SEA.far); gr.addColorStop(0.9, '#3F98A6'); gr.addColorStop(0.96, '#8ED6D2'); gr.addColorStop(1, '#D8F5F1');
    ctx.fillStyle = gr; ctx.fill();
    // soft foam streaks inside
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    for (var s = 0; s < 7; s++) {
      var su = back + B * (0.18 + 0.1 * s), sv = v0 + (v1 - v0) * hash(s * 3.3 + 2);
      ctx.beginPath(); ctx.moveTo(su - 40, sv); ctx.quadraticCurveTo(su, sv - 14, su + 40, sv); ctx.stroke();
    }
    // the foamy crest: a ridge of round foam blobs along the leading edge + bubbles, and a gentler trailing foam
    var crest = function (E, big, ph, al) {
      for (var i = 0; i < E.length; i++) {
        var p = E[i], r = big * (0.8 + 0.35 * Math.sin(i * 2.1 + ph));
        dot(ctx, p[0] - r * 0.35, p[1], r, rgba('#E6F7F5', al));
        dot(ctx, p[0] - r * 0.55, p[1] - r * 0.2, r * 0.78, rgba('#FFFFFF', al));
        if (i < E.length - 1) { var m = [(p[0] + E[i + 1][0]) / 2, (p[1] + E[i + 1][1]) / 2]; dot(ctx, m[0] - r * 0.3, m[1], r * 0.8, rgba('#FFFFFF', al)); }
      }
    };
    // the face of the breaking wave: a curl of lighter water leaning forward, then a big two-row foam crest
    ctx.strokeStyle = 'rgba(200,240,236,0.55)'; ctx.lineWidth = 10;
    ctx.beginPath(); F.forEach(function (p, i) { if (i) ctx.lineTo(p[0] - 46, p[1]); else ctx.moveTo(p[0] - 46, p[1]); }); ctx.stroke();
    crest(F.map(function (p) { return [p[0] - 18, p[1] + 12]; }), 24, t + 2, 0.9);
    crest(F, 34, t, 1);
    crest(Bk, 16, t + 1, 0.85);
    for (var b = 0; b < 22; b++) {
      var bu = back + B * (0.08 + 0.84 * hash(b * 1.7 + 4)), bv = v0 + (v1 - v0) * hash(b * 2.9 + 1), br = 4 + 9 * hash(b * 4.1);
      bv += Math.sin(t * 2 + b) * 10;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2; ctx.beginPath(); circ(ctx, bu, bv, br); ctx.stroke();
      dot(ctx, bu - br * 0.35, bv - br * 0.35, br * 0.22, 'rgba(255,255,255,0.9)');
    }
    ctx.restore();
  }

  // ================================================================= HOME BADGES (unit radius 50, centred)
  var BADGE = {
    farm: { sky: ['#CFE7F1', '#EEF6E8'], draw: function (x) {
      oval(x, -10, 46, 70, 30, 0, '#9CC27A'); oval(x, 30, 52, 60, 24, 0, '#86B064');
      x.fillStyle = '#B5735E'; x.strokeStyle = '#7E4A3C'; x.lineWidth = 3;
      x.beginPath(); x.moveTo(-24, 26); x.lineTo(-24, -4); x.lineTo(-12, -20); x.lineTo(12, -20); x.lineTo(24, -4); x.lineTo(24, 26); x.closePath(); x.fill(); x.stroke();
      x.fillStyle = '#7E4A3C'; x.beginPath(); x.moveTo(-28, -2); x.lineTo(-13, -24); x.lineTo(13, -24); x.lineTo(28, -2); x.lineTo(24, 0); x.lineTo(11, -19); x.lineTo(-11, -19); x.lineTo(-24, 0); x.closePath(); x.fill();
      x.fillStyle = '#5A3428'; x.fillRect(-9, 6, 18, 20);
      x.strokeStyle = '#F1E6CF'; x.lineWidth = 2.2; x.strokeRect(-9, 6, 18, 20);
      x.beginPath(); x.moveTo(-9, 6); x.lineTo(9, 26); x.moveTo(9, 6); x.lineTo(-9, 26); x.stroke();
      x.fillStyle = '#F1E6CF'; x.fillRect(-5, -12, 10, 8);
      oval(x, -36, -26, 9, 4, 0, '#FFFFFF'); oval(x, -29, -28, 7, 4.5, 0, '#FFFFFF');
    } },
    sea: { sky: ['#BFE3F2', '#E6F4F8'], draw: function (x) {
      oval(x, 22, -24, 9, 9, 0, '#F7D98A');
      x.fillStyle = '#5BA7C9'; x.fillRect(-60, -2, 120, 70);
      x.strokeStyle = '#FFFFFF'; x.lineWidth = 3.2;
      [-2, 12].forEach(function (yy, j) { x.beginPath(); for (var i = -60; i <= 60; i += 20) { x.moveTo(i + (j ? 10 : 0), yy); x.quadraticCurveTo(i + 5 + (j ? 10 : 0), yy - 6, i + 10 + (j ? 10 : 0), yy); } x.stroke(); });
      oval(x, 0, 40, 60, 14, 0, '#F1DDB0');
      x.save(); x.translate(-6, 30);
      x.fillStyle = '#F4B8A8'; x.strokeStyle = '#B9705E'; x.lineWidth = 2.4;
      x.beginPath(); x.moveTo(-14, 6); x.quadraticCurveTo(-16, -14, 0, -15); x.quadraticCurveTo(16, -14, 14, 6); x.closePath(); x.fill(); x.stroke();
      x.fillRect(-5, 5, 10, 4); x.strokeRect(-5, 5, 10, 4);
      x.beginPath(); [-8, -3, 3, 8].forEach(function (d) { x.moveTo(d * 0.4, 5); x.lineTo(d * 1.2, -11); }); x.stroke();
      x.restore();
    } },
    ice: { sky: ['#D6E6F7', '#F2F7FC'], draw: function (x) {
      x.fillStyle = '#7FA9CF'; x.fillRect(-60, 14, 120, 60);
      x.fillStyle = '#FFFFFF'; x.strokeStyle = '#8EB4D6'; x.lineWidth = 3;
      x.beginPath(); x.moveTo(-34, 16); x.lineTo(-22, -16); x.lineTo(-10, -8); x.lineTo(4, -30); x.lineTo(20, -6); x.lineTo(30, -14); x.lineTo(40, 16); x.closePath(); x.fill(); x.stroke();
      x.fillStyle = '#D6E8F7'; x.beginPath(); x.moveTo(4, -30); x.lineTo(20, -6); x.lineTo(30, -14); x.lineTo(40, 16); x.lineTo(8, 16); x.closePath(); x.fill();
      x.fillStyle = 'rgba(214,232,247,0.75)'; x.beginPath(); x.moveTo(-30, 18); x.lineTo(36, 18); x.lineTo(22, 34); x.lineTo(-18, 32); x.closePath(); x.fill();
      x.strokeStyle = '#FFFFFF'; x.lineWidth = 2.4; x.beginPath(); x.moveTo(-44, 44); x.lineTo(-30, 44); x.moveTo(18, 50); x.lineTo(36, 50); x.stroke();
    } },
    jungle: { sky: ['#CDE8C2', '#EDF6E2'], draw: function (x) {
      oval(x, 0, 48, 70, 22, 0, '#6E9E58');
      x.strokeStyle = '#7A5130'; x.lineWidth = 7; x.beginPath(); x.moveTo(-6, 44); x.quadraticCurveTo(-10, 10, 4, -14); x.stroke();
      x.strokeStyle = '#A57A4C'; x.lineWidth = 2; x.beginPath(); [34, 22, 10, -2].forEach(function (yy) { x.moveTo(-10, yy); x.lineTo(-3, yy - 2); }); x.stroke();
      [[-2.6, 34], [-1.9, 32], [-0.9, 30], [-0.2, 32], [0.6, 30]].forEach(function (f) {
        x.save(); x.translate(4, -14); x.rotate(f[0]);
        x.fillStyle = '#5E9A4A'; x.strokeStyle = '#3E6E30'; x.lineWidth = 2.2;
        x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(f[1] * 0.5, -10, f[1], 2); x.quadraticCurveTo(f[1] * 0.5, 3, 0, 0); x.closePath(); x.fill(); x.stroke();
        x.restore();
      });
      [[-30, 36, -0.6], [30, 38, 0.7]].forEach(function (l) {
        x.save(); x.translate(l[0], l[1]); x.rotate(l[2]);
        x.fillStyle = '#7BB660'; x.strokeStyle = '#3E6E30'; x.lineWidth = 2.2;
        x.beginPath(); ell(x, 0, -10, 9, 16, 0); x.fill(); x.stroke();
        x.beginPath(); x.moveTo(0, 4); x.lineTo(0, -22); x.stroke();
        x.restore();
      });
      dot(x, 8, -4, 3.4, '#8E6A3E'); dot(x, 1, -2, 3.2, '#8E6A3E');
    } },
    savanna: { sky: ['#F7D9A8', '#FBEBCB'], draw: function (x) {
      dot(x, 18, -14, 15, '#F3B65A'); dot(x, 18, -14, 11, '#F7C978');
      x.fillStyle = '#D8B46E'; x.fillRect(-60, 18, 120, 60);
      oval(x, 0, 20, 70, 8, 0, '#C9A25C');
      x.strokeStyle = '#6E4E34'; x.lineWidth = 5; x.beginPath(); x.moveTo(-14, 22); x.lineTo(-14, -2); x.moveTo(-14, 4); x.lineTo(-26, -8); x.moveTo(-14, 0); x.lineTo(-2, -10); x.stroke();
      x.fillStyle = '#7E9A4E'; x.strokeStyle = '#506A30'; x.lineWidth = 2.4;
      x.beginPath(); ell(x, -14, -14, 30, 9, 0); x.fill(); x.stroke();
      oval(x, -20, -17, 14, 3, 0, '#9AB566');
      x.strokeStyle = '#B08A48'; x.lineWidth = 1.8;
      x.beginPath(); [-40, -34, 26, 32, 38].forEach(function (gx) { x.moveTo(gx, 36); x.lineTo(gx - 2, 29); x.moveTo(gx + 3, 36); x.lineTo(gx + 4, 30); }); x.stroke();
    } }
  };
  function drawHomeBadge(ctx, home, r, opt) {
    if (!ctx) return;
    r = num(r, 46); if (!(r > 0)) return;
    var o = opt || {}, a = o.a != null ? clamp01(o.a) : o.alpha != null ? clamp01(o.alpha) : 1, pop = o.pop == null ? 1 : clamp01(o.pop);
    if (a <= 0.001 || pop <= 0.001) return;
    var B = BADGE[home] || BADGE.farm, s = r / 50 * pop;
    ctx.save(); ctx.globalAlpha *= a; ctx.scale(s, s);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    oval(ctx, 2, 4, 52, 52, 0, 'rgba(60,50,40,0.22)');
    dot(ctx, 0, 0, 52, '#FFFDF6');
    ctx.save(); ctx.beginPath(); circ(ctx, 0, 0, 44); ctx.clip();
    var g = ctx.createLinearGradient(0, -44, 0, 44); g.addColorStop(0, B.sky[0]); g.addColorStop(1, B.sky[1]);
    ctx.fillStyle = g; ctx.fillRect(-46, -46, 92, 92);
    B.draw(ctx);
    ctx.restore();
    ctx.strokeStyle = '#E2D6BE'; ctx.lineWidth = 2.4; ctx.beginPath(); circ(ctx, 0, 0, 44); ctx.stroke();
    ctx.strokeStyle = '#9C7A5A'; ctx.lineWidth = 2.8; ctx.beginPath(); circ(ctx, 0, 0, 52); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ell(ctx, -22, -28, 10, 4.5, -0.6); ctx.fill();
    ctx.restore();
  }

  // ================================================================= ICONS (centred in a size × size box)
  function drawIcon(ctx, choice, size) {
    if (!ctx || !choice) return;
    size = num(size, 100); if (!(size > 0)) return;
    var t = choice, k = t.kind;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (KINDS.indexOf(k) >= 0) {
      var box = size * 0.82, sc = t.big === false ? SMALL : 1, h = thingTop(t, box);
      ctx.translate(0, h / 2 + (t.big === false ? box * 0.2 * sc : 0));
      drawThing(ctx, t, box, { shadow: false });
    } else if (k === 'letter') {
      ctx.translate(0, size * 0.41); drawThing(ctx, { kind: 'tile', text: t.text }, size * 0.82, { shadow: false });
    } else if (k === 'number') {
      var n = Math.round(num(t.n != null ? t.n : t.text, 1)), s1 = size / 100;
      ctx.scale(s1, s1);
      var dots = n >= 1 && n <= 12;
      cel(ctx, 'ic.card', function (x) { rrect(x, -45, -47, 90, 94, 20); }, SIGN, { s: 3.4, line: SIGN.line, lw: 3.2, hl: false });
      signText(ctx, String(n), 0, dots ? -14 : 0, 70, dots ? 36 : 54, INK);
      if (dots) {
        var rows = n <= 5 ? [n] : n <= 10 ? [5, n - 5] : [6, n - 6], wide = n > 10, dr = wide ? 5.6 : 6.6, sp = wide ? 13.6 : 16;
        rows.forEach(function (cnt, ri) {
          for (var i = 0; i < cnt; i++) {
            var dx = (i - (cnt - 1) / 2) * sp, dy = rows.length === 1 ? 25 : 18 + ri * (wide ? 14 : 16);
            starfish(ctx, dx, dy, dr);
          }
        });
      }
    } else if (k === 'color') {
      var c = pal(t.color) || FALLBACK.red, s2 = size / 100;
      ctx.scale(s2, s2);
      var blob = function (x) {
        x.moveTo(40, 0);
        for (var j = 1; j <= 9; j++) { var a = j * TAU / 9, am = a - TAU / 18, ro = j % 2 ? 43 : 38; x.quadraticCurveTo(Math.cos(am) * 47, Math.sin(am) * 45, Math.cos(a) * ro, Math.sin(a) * ro * 0.95); }
        x.closePath();
      };
      cel(ctx, 'ic.blob', blob, c, { s: 5, hl: [-16, -18, 10, 6, -0.6] });
      dot(ctx, 30, 35, 6, c.base); ctx.strokeStyle = lineOf(c); ctx.lineWidth = 2.4; ctx.beginPath(); circ(ctx, 30, 35, 6); ctx.stroke();
      dot(ctx, 4, -24, 3.5, 'rgba(255,255,255,0.7)');
    } else if (k === 'home') {
      drawHomeBadge(ctx, t.home, size * 0.46, {});
    } else if (k === 'size') {
      var inner = t.thing && KINDS.indexOf(t.thing.kind) >= 0 ? Object.assign({}, t.thing) : { kind: 'obj', obj: 'ball', color: t.color || 'red' };
      var big = t.big === true || t.size === 'big';
      inner.big = true;
      if (big) { ctx.translate(0, size * 0.43); drawThing(ctx, inner, size * 0.86, { shadow: false }); }
      else {
        ctx.strokeStyle = 'rgba(110,100,90,0.4)'; if (ctx.setLineDash) ctx.setLineDash([5, 5]); ctx.lineWidth = 2;
        ctx.beginPath(); rrect(ctx, -size * 0.44, -size * 0.44, size * 0.88, size * 0.88, size * 0.12); ctx.stroke(); if (ctx.setLineDash) ctx.setLineDash([]);
        ctx.translate(0, size * 0.42); drawThing(ctx, inner, size * 0.86 * SMALL, { shadow: false });
      }
    } else {
      dot(ctx, 0, 0, size * 0.35, '#EEE8DC'); ctx.strokeStyle = '#B9A58A'; ctx.lineWidth = 3; ctx.beginPath(); circ(ctx, 0, 0, size * 0.35); ctx.stroke();
    }
    ctx.restore();
  }

  // ================================================================= HINT HAND (fingertip at (x, y), points UP-LEFT)
  var scratch = null;
  function layer(ctx, x0, y0, w, h, alpha, fn) {
    var m = canDOM() && ctx.getTransform ? ctx.getTransform() : null;
    var k = m ? Math.min(6, Math.max(Math.hypot(m.a, m.b), Math.hypot(m.c, m.d))) : 0;
    if (!(k > 0) || w * k > 2048 || h * k > 2048) { ctx.save(); ctx.globalAlpha *= alpha; fn(ctx); ctx.restore(); return; }
    var W = Math.ceil(w * k), H = Math.ceil(h * k);
    if (!scratch) { try { scratch = makeCanvas(W, H); } catch (e) { scratch = null; } }
    if (!scratch) { ctx.save(); ctx.globalAlpha *= alpha; fn(ctx); ctx.restore(); return; }
    if (scratch.width < W || scratch.height < H) { scratch.width = Math.max(scratch.width, W); scratch.height = Math.max(scratch.height, H); }
    var g = scratch.getContext('2d');
    if (!g) { ctx.save(); ctx.globalAlpha *= alpha; fn(ctx); ctx.restore(); return; }
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W + 1, H + 1);
    g.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
    g.lineJoin = 'round'; g.lineCap = 'round';
    fn(g);
    g.setTransform(1, 0, 0, 1, 0, 0);
    ctx.save(); ctx.globalAlpha *= alpha;
    ctx.drawImage(scratch, 0, 0, W, H, x0, y0, W / k, H / k);
    ctx.restore();
  }
  function drawHintHand(ctx, x, y, press, alpha, size) {
    if (!ctx) return;
    var a = alpha == null ? 1 : clamp01(alpha); if (a <= 0.001) return;
    var s = num(size, 96); if (!(s > 0)) return;
    var p = clamp01(press);
    ctx.save(); ctx.translate(num(x, 0), num(y, 0));
    if (a < 0.999) layer(ctx, -s * 0.45, -s * 0.4, s * 1.05, s * 1.5, a, function (g) { handBody(g, s, p); });
    else handBody(ctx, s, p);
    ctx.restore();
  }
  function handBody(ctx, s, p) {
    var F = '#FFF8EE', L = '#B9A58A', EDGE = '#4A4250';
    ctx.save();
    if (p > 0.02) {
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * p).toFixed(3) + ')'; ctx.lineWidth = s * 0.035;
      ctx.beginPath(); ctx.arc(0, 0, s * (0.1 + 0.14 * (1 - p)), 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,206,90,' + (0.8 * p).toFixed(3) + ')'; ctx.lineWidth = s * 0.02;
      ctx.beginPath(); ctx.arc(0, 0, s * (0.2 + 0.1 * (1 - p)), 0, TAU); ctx.stroke();
    }
    ctx.rotate(-0.35);
    ctx.translate(0, s * 0.06 * (1 - p));
    ctx.scale(1 - 0.06 * p, 1 - 0.06 * p);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    function hand(q) {
      q.beginPath();
      rrect(q, -s * 0.085, 0, s * 0.17, s * 0.52, s * 0.085);
      rrect(q, -s * 0.26, s * 0.36, s * 0.47, s * 0.42, s * 0.14);
      q.moveTo(-s * 0.2, s * 0.5);
      q.ellipse(-s * 0.27, s * 0.46, s * 0.07, s * 0.15, -0.6, 0, TAU);
    }
    ctx.globalAlpha *= 0.96;
    ctx.save(); ctx.shadowColor = 'rgba(30,40,40,0.3)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
    hand(ctx); ctx.lineWidth = s * 0.07 + 6; ctx.strokeStyle = EDGE; ctx.stroke(); ctx.restore();
    hand(ctx); ctx.lineWidth = s * 0.07; ctx.strokeStyle = L; ctx.stroke();
    hand(ctx); ctx.fillStyle = F; ctx.fill();
    ctx.strokeStyle = '#EADFCB'; ctx.lineWidth = s * 0.03;
    ctx.beginPath(); ctx.moveTo(0, s * 0.5); ctx.lineTo(s * 0.18, s * 0.5); ctx.moveTo(0, s * 0.62); ctx.lineTo(s * 0.18, s * 0.62); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ell(ctx, -s * 0.03, s * 0.12, s * 0.025, s * 0.07, 0); ctx.fill();
    // cuff: the cream trim of Coco's captain's hat with sea-foam dots
    ctx.fillStyle = '#EFE4CF'; ctx.strokeStyle = '#9C8A6C'; ctx.lineWidth = s * 0.03;
    ctx.beginPath(); rrect(ctx, -s * 0.25, s * 0.76, s * 0.46, s * 0.14, s * 0.06); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(111,176,156,0.95)';
    [-0.15, -0.03, 0.09].forEach(function (dx) { ctx.beginPath(); circ(ctx, s * dx, s * 0.83, s * 0.018); ctx.fill(); });
    ctx.restore();
  }

  function clearCache() { pcache = {}; pN = 0; bcache = {}; lcache = {}; scache = {}; sN = 0; lineMemo = {}; glowSprites = {}; if (typeof WeakMap !== 'undefined') tmemo = new WeakMap(); }

  CR.IsleArt = {
    drawIsle: drawIsle, drawThing: drawThing, drawLantern: drawLantern, drawStamp: drawLantern, drawVine: drawVine, drawMap: drawVine,
    drawPlatform: drawPlatform, drawSling: drawPlatform, drawSlingFront: drawSlingFront,
    drawTrail: drawTrail, drawAim: drawAim, drawPuff: drawPuff, drawFirefly: drawFirefly, drawGlint: drawFirefly,
    drawRipple: drawRipple, drawSplash: drawSplash, drawWave: drawWave,
    drawHomeBadge: drawHomeBadge, drawIcon: drawIcon, drawHintHand: drawHintHand,
    dotLayout: function (n, numeral) { return dotLayout(n, numeral); }, thingTop: thingTop, lanternH: lanternH, stampH: lanternH, isleBox: isleBox,
    padRx: padRx, padRy: padRy, waterY: waterY, variant: isleVariant, trailLength: function (pts) { return trailDots(pts).L; },
    mapRoute: mapRoute, slingPoints: function (L, o) { var g = slingPoints(L, o); return { tips: g.tips, attach: g.attach, pouch: g.pouch, ends: g.ends, u: g.u, postY: g.s.postY }; },
    pal: function (n) { return pal(n) || null; }, lineOf: function (c) { var p = typeof c === 'string' ? pal(c) : c; return p ? lineOf(p) : null; },
    contrast: contrast, PALETTE: FALLBACK, PAD: PAD, LAND: LAND, SAND: SAND, SEA: SEA, KELP: KELP, POST: POST, ROPE: ROPE, LEATHER: LEATHER,
    GOLD: GOLD, SIGN: SIGN, STAR: STAR, STAMP: STAMP, MAP: MAP, FLAG: FLAG, PALM: PALM, TUFT: TUFT, FONT: FONT, INK: INK,
    OBJS: OBJS, SHAPES: SHAPES, ANIMALS: ANIMALS, HOMES: HOMES, KINDS: KINDS, SMALL: SMALL,
    thingKey: thingKey, clearCache: clearCache, stats: stats
  };
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
