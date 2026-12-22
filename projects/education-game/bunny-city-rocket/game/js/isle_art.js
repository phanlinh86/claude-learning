/* Bibo's City Rocket — BC.IsleArt (character artist B), DESIGN §0 (CITY DELTA) / §3 / §4.3. Pure canvas code, node-safe at load.
 *
 *   drawIsle(ctx, S, opt)              a floating ROOFTOP isle: a flat oval roof top (S × 0.34·S, warm grey) with the cream landing
 *                                      pad + ring, a low muted brick parapet rim, a little chimney / potted plant on the back edge;
 *                                      underneath a cream-plaster building chunk with 1–2 tiny arched windows tapering to a
 *                                      rounded point ≈ 0.44·S below the top; 2–3 ivy strands + one festoon of tiny warm bulbs
 *                                      dangle (to ≈ 0.48·S). ORIGIN = the CENTRE of the TOP oval (things stand there; the world's
 *                                      isle.y already includes bob / dip — this function never moves the origin). opt = { seed,
 *                                      rise 0..1 (ivy + bulbs trail longer while < 1), dip (px, + = pushed down: ivy + bulbs lag
 *                                      up + a tiny squash), wob −1..1 (tilts the isle ±0.14 rad, ivy swings), sway (sway phase,
 *                                      rad), gold 0..1, glow 0..1 (warm hint pulse #F4D27A), active 0..1 (dashed white ring on the
 *                                      pad), night 0..1 (= the WINTER amount: windows glow warm, a soft cool rim; > 0.5 snow caps
 *                                      on the parapet, chimney and sills; the pad + things never tinted), stone 0..1 (visited
 *                                      stepping-stone look: golden roof glow + 2 warm sparkles; the caller passes the already-
 *                                      scaled S), alpha 0..1, t (s, optional: dash / sparkle animation) }
 *   drawThing(ctx, thing, size, opt)   size = box height in px (itemH); ORIGIN = BOTTOM-CENTRE (stands on the isle top centre).
 *                                      opt = { glow 0..1, wiggle −1..1 (no-no rock ±0.3 rad), rot, alpha, count (dots: the
 *                                      first `count` carrots ringed while counted aloud), shadow (default true), numeral,
 *                                      halo 0..1 (cream lift), night 0..1 (> 0.5: purple / blue things get a cream halo + a
 *                                      light glow outline), direct (skip the bitmap cache) }
 *       thing = { kind 'obj'|'shape'|'dots'|'tile'|'animal', color?, obj? (alias obc), shape?, n?, numeral?, animal?, text?, big? }
 *       obj ∈ flower | umbrella | ball | kite | drum;  dots = CARROTS on a cream shop sign;  big:false → drawn at size × 0.6
 *   drawLantern(ctx, thing, w, opt)    a round Vietnamese-style paper lantern, ORIGIN = its hang point (top), w wide,
 *                                      lanternH(w) = 1.25·w tall; cream ribs, caramel + teal caps, a tassel; colour things: the
 *                                      paper IS the colour and glows; others: warm cream paper; a small icon of the thing on it.
 *                                      opt { swing (rad), glow 0..1, night 0..1, t, alpha }
 *   drawVine(ctx, x, y0, y1, opt)      the lantern cord from Bibo's balcony bracket: a thin dark-caramel cord with tiny warm bulbs
 *                                      (sways ≤ 1.6 px so hung lanterns stay attached); opt { t, sway }
 *   drawPlatform(ctx, x0, x1, y, opt)  Bibo's flat roof slab; y = the slab top (the rocket's nozzle stands on it); a round painted
 *                                      launch ring (cream + dusty teal) at opt.padX (default the middle); opt { glow, padX, t }
 *   drawTrail(ctx, pts, opt)           dotted warm sparkle path along pts [{x,y}|[x,y]…], a dot every 22 px; opt { alpha, lit 0..1
 *                                      (finale: the part up to lit·length glows brighter + a spark head), t, night 0..1 }.
 *                                      Dots are one cached glow sprite (no per-dot gradients); resampling memoised per array.
 *   drawAim(ctx, pts, opt)             dashed white aim curve with a soft shadow, fading towards its end; opt { t, alpha }
 *   drawPuff(ctx, x, y, r, a, kind)    'puff' (soft cream cloud ball, radius r) | 'spark' (tiny warm 4-point sparkle)
 *   drawFirefly(ctx, x, y, r, a)       a warm glowing sparkle dot (trail / stones / finale); r = core radius (glow ≈ 3.2·r)
 *   drawSnowflake(ctx, x, y, r, a, rot) a soft six-armed cream-white snowflake #F7FBFF with a pale blue glow #CFE3F5; r = arm
 *                                      length, a alpha 0..1, rot (rad) — the winter snowflake surprise
 *   drawHomeBadge(ctx, home, r, opt)   farm|sea|ice|jungle|savanna; opt { a, pop }       (centred)
 *   drawIcon(ctx, choice, size)        centred in a size × size box: any thing, {kind:'color', color}, {kind:'number', n}
 *                                      (numeral + carrots), {kind:'home', home}, {kind:'size', big, thing?}, {kind:'letter', text}
 *   drawHintHand(ctx, x, y, press, alpha, size?)  fingertip at (x, y), points UP-LEFT
 *   dotLayout(n, numeral) → { n, rs, pts } carrot centres in the 100-unit thing box (origin bottom-centre, y up negative)
 *   thingTop(thing, size), lanternH(w), isleBox(S) → {x0, y0, x1, y1} (body + dangles, relative to the origin),
 *   padRx(S), padRy(S) (the landing pad half-axes: landPt ±0.42·S lies on it)
 *   Helpers: pal, lineOf, contrast, PALETTE, PAD, ISLE, GOLD, SIGN, COCO (carrot colours), OBJS, SHAPES, ANIMALS, HOMES, KINDS,
 *            SMALL, SNOW, thingKey, variant, clearCache, stats
 *
 * Things are designed in a 100-unit box (x −50..50, y −50..50) and shifted so their foot sits on the origin. Paths are cached
 * as Path2D. With a canvas factory (document or OffscreenCanvas) every thing is rasterised once per thing + device-px bucket
 * (×1.1 steps) and every isle body once per (variant 0..3, night bucket 0/.25/.5/.75/1, device-px bucket); dip / wob / sway
 * are transforms + a few vector ivy / bulb strokes per frame; gold / glow / active / stone are cheap vector overlays. Without a
 * canvas factory everything is drawn as vectors (unit tests in node).
 */
(function (G) {
  'use strict';
  var BC = G.BC = G.BC || {};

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
  var PAD = { top: '#EFE2C6', ring: '#CDB68E', line: '#9C8763', shade: '#E2D1AE', side: '#D6C29C', hl: '#FBF4E4' };   // the isle's stone landing pad
  // the rooftop isle (DESIGN §0): warm grey roof, muted brick parapet, cream plaster building chunk, ivy, tiny warm bulbs
  var ISLE = { roof: '#CFC6B8', roofSh: '#BEB4A5', roofHi: '#DED7CB', roofLine: '#8E8373',
    brick: '#B88A78', brickHi: '#C79C8A', brickSh: '#9F7564', brickLine: '#7E5A4E', joint: '#E3CDBF',
    plaster: '#E9DCC8', plasterSh: '#CDBFA9', plasterHi: '#F5EDE0', plasterLine: '#9A876E', crack: '#BBA98F',
    glass: '#AFC1C9', glassHi: '#DCE8EC', lit: '#FFE3A6', litCore: '#FFF4D6', frame: '#A88566', frameLine: '#7E6248',
    ivy: '#8FAE78', ivyDk: '#7A9A66', ivyLine: '#56704A', bulb: '#FFE8B0', bulbCap: '#8A7A66', cord: '#6E5238',
    pot: '#C4927A', potLine: '#8A5E4C', rim: '#CFE0F2' };
  var SNOW = { base: '#F7FBFF', shade: '#D9E6F2', line: '#7F9BB8', glow: '#B9D3EE' };   // line + glow deepened so the flakes read on the pale winter sky (visual QA P2-7)
  var GOLD = '#F4D27A';
  var SIGN = { base: '#F3E6CC', dark: '#D9C29A', light: '#FFF8E8', line: '#9C7A5A' };
  var POST = { base: '#9C8670', dark: '#7E6A56', light: '#BFAE98', line: '#5E4E40' };   // the shop sign's little metal stand
  var AWN = { cream: '#FBF3E2', teal: '#7FA8A2', line: '#4F7470' };                    // the tiny striped awning on top
  var COCO = { base: '#E98A3A', dark: '#C96E26', light: '#F6B67A', line: '#A85A1E', leaf: '#8FAE78', leafDk: '#76965F', leafLine: '#56704A' };   // carrots
  var SAGE = { base: '#8FB47A', dark: '#6A9058', light: '#C4DDB4', line: '#4F6E43' };
  var CREAM = { base: '#F6EEDC', dark: '#E2D4B6', light: '#FFFFFF', line: '#9C8763' };
  var INK = '#3A3640';
  var OBJS = ['flower', 'umbrella', 'ball', 'kite', 'drum'];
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
  function rgba(hex, a) { var c = rgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (+a).toFixed(3) + ')'; }
  function clamp01(v) { v = +v || 0; return v < 0 ? 0 : v > 1 ? 1 : v; }
  function num(v, d) { v = +v; return isFinite(v) ? v : d; }
  function okHex(h) { return /^#[0-9A-Fa-f]{6}$/.test(h || ''); }
  function pal(name) {
    var P = BC.PALETTE, c = P && P[name] && okHex(P[name].base) && okHex(P[name].dark) && okHex(P[name].light) ? P[name] : FALLBACK[name];
    return c || null;
  }
  function lum(h) { var c = rgb(h).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  var LINES = { '#FFD23F': '#7A5600', '#FF9A2E': '#8A4600', '#FF8FC0': '#9A3A6A', '#4CC26B': '#1E6A34' }, lineMemo = {};
  /** outline of an answer colour: a darker tone of the fill, ≥ 3:1 against the cream stone pad */
  function lineOf(c) {
    var k = String(c.base).toUpperCase() + c.dark;
    if (lineMemo[k]) return lineMemo[k];
    var l = LINES[String(c.base).toUpperCase()] || c.dark, i = 0;
    while (contrast(l, PAD.top) < 3.05 && i++ < 12) l = mix(l, '#1E1812', 0.14);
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
  var stats = { thingBuilt: 0, thingHit: 0, isleBuilt: 0, isleHit: 0 };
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
  // ---- flower: five big petals, brown centre, short sage stem with two leaves
  var flStem = function (t) { t.moveTo(0, 47); t.bezierCurveTo(-3, 34, 3, 22, 0, 4); };
  var flLeafL = function (t) { t.moveTo(-1, 36); t.bezierCurveTo(-8, 24, -22, 22, -27, 26); t.bezierCurveTo(-22, 36, -10, 40, -1, 36); t.closePath(); };
  var flLeafR = function (t) { t.moveTo(1, 28); t.bezierCurveTo(8, 18, 21, 15, 26, 18); t.bezierCurveTo(22, 28, 10, 32, 1, 28); t.closePath(); };
  var FLC = [0, -15], FLD = 18.5;
  function flPetal(i) { var a = -Math.PI / 2 + i * TAU / 5; return function (t) { ell(t, FLC[0] + Math.cos(a) * FLD, FLC[1] + Math.sin(a) * FLD, 17, 14, a); }; }
  var flCentre = function (t) { circ(t, FLC[0], FLC[1], 11.5); };
  var CENTRE = { base: '#B47A40', dark: '#8A5A2C', light: '#E2B27A' };
  OBJ.flower = {
    sil: function (t) { for (var i = 0; i < 5; i++) flPetal(i)(t); rrect(t, -3, 0, 6, 47, 3); flLeafL(t); flLeafR(t); },
    draw: function (ctx, c) {
      ctx.lineCap = 'round';
      ctx.strokeStyle = SAGE.line; ctx.lineWidth = 8.6; strokeP(ctx, P('fl.stem', flStem));
      ctx.strokeStyle = SAGE.base; ctx.lineWidth = 4.2; strokeP(ctx, P('fl.stem', flStem));
      cel(ctx, 'fl.leafL', flLeafL, SAGE, { s: 2, line: SAGE.line, lw: 2.8, hl: false });
      cel(ctx, 'fl.leafR', flLeafR, SAGE, { s: 2, line: SAGE.line, lw: 2.8, hl: false });
      // petals back-to-front so the lower ones overlap the upper ones (reads as a cupped flower)
      [0, 1, 4, 2, 3].forEach(function (i) {
        cel(ctx, 'fl.p' + i, flPetal(i), c, { s: 3.2, hl: i === 0 || i === 4 ? null : false, lw: 3.2 });
      });
      cel(ctx, 'fl.c', flCentre, CENTRE, { s: 2.4, line: '#6E4522', lw: 2.6, hl: [FLC[0] - 4, FLC[1] - 5, 3.6, 2.2, -0.6],
        inner: function (x) { [[3, -2], [-2, 4], [5, 4]].forEach(function (p) { dot(x, FLC[0] + p[0], FLC[1] + p[1], 1.5, '#7A4A22'); }); } });
    }
  };
  // ---- umbrella: a little open umbrella — a scalloped canopy in the colour (alternating light / dark panels, ribs, a cream
  //      tip), a cream shaft with a hooked handle resting on the isle
  var UTIP = [-48, -24, 0, 24, 48], UAPEX = [0, -43];
  var umCanopy = function (t) {
    t.moveTo(-48, 0);
    t.bezierCurveTo(-48, -29, -27, -43, 0, -43);
    t.bezierCurveTo(27, -43, 48, -29, 48, 0);
    for (var i = UTIP.length - 1; i > 0; i--) t.quadraticCurveTo((UTIP[i] + UTIP[i - 1]) / 2, -8.5, UTIP[i - 1], 0);
    t.closePath();
  };
  var umShaft = function (t) { rrect(t, -2.8, -6, 5.6, 45, 2.8); };
  var umHook = function (t) {   // a J hook: a thick half ring below the shaft, ending in a round tip
    t.moveTo(2.8, 38); t.arc(-6.4, 38, 9.2, 0, Math.PI, false);
    t.arc(-12.6, 38, 3, Math.PI, 0, false);
    t.arc(-6.4, 38, 3.2, Math.PI, 0, true);
    t.closePath();
  };
  var umTip = function (t) { rrect(t, -3, -50, 6, 9, 3); };
  var STEM = { base: '#F6EBD6', dark: '#D9C4A0', light: '#FFFFFF', line: '#9C7A5A' };
  OBJ.umbrella = {
    sil: function (t) { umCanopy(t); umShaft(t); umHook(t); umTip(t); },
    icon: function (t) { umCanopy(t); umShaft(t); umHook(t); umTip(t); },
    draw: function (ctx, c) {
      var L = lineOf(c);
      // shaft + hooked handle (behind the canopy), the little tip on top
      cel(ctx, 'um.shaft', umShaft, STEM, { s: 1.6, line: STEM.line, lw: 2.6, hl: false });
      cel(ctx, 'um.hook', umHook, STEM, { s: 1.8, line: STEM.line, lw: 2.6, hl: false });
      oval(ctx, -11.5, 40, 1.6, 2.6, 0.3, 'rgba(255,255,255,0.8)');
      cel(ctx, 'um.tip', umTip, STEM, { s: 1.2, line: STEM.line, lw: 2.4, hl: false });
      cel(ctx, 'um.canopy', umCanopy, c, {
        s: 4.6, hl: false,
        inner: function (x) {
          // alternating panels: the 2nd + 4th panels a lighter tone (reads as an umbrella at once), the underside lip darker
          x.fillStyle = mix(c.base, c.light, 0.55);
          [1, 3].forEach(function (i) {
            x.beginPath(); x.moveTo(UAPEX[0], UAPEX[1]); x.lineTo(UTIP[i], 0); x.quadraticCurveTo((UTIP[i] + UTIP[i + 1]) / 2, -8.5, UTIP[i + 1], 0); x.closePath(); x.fill();
          });
          x.fillStyle = mix(c.base, c.dark, 0.7);
          x.beginPath(); x.moveTo(-50, 2);
          for (var i = 0; i < UTIP.length - 1; i++) x.quadraticCurveTo((UTIP[i] + UTIP[i + 1]) / 2, -8.5, UTIP[i + 1], 0);
          x.lineTo(50, 2); for (var j = UTIP.length - 1; j > 0; j--) x.quadraticCurveTo((UTIP[j] + UTIP[j - 1]) / 2, -5.6, UTIP[j - 1], 2);
          x.closePath(); x.fill();
          // ribs
          x.strokeStyle = rgba(c.dark, 0.7); x.lineWidth = 1.8; x.beginPath();
          [1, 2, 3].forEach(function (i) { x.moveTo(UAPEX[0], UAPEX[1] + 1); x.quadraticCurveTo(UTIP[i] * 0.55, -26, UTIP[i], -0.5); });
          x.stroke();
          oval(x, -22, -28, 9, 4.2, -0.6, 'rgba(255,255,255,0.8)');
          dot(x, -9, -36, 2.2, 'rgba(255,255,255,0.75)');
        }
      });
      // little cream rib-end beads on the scallop points
      UTIP.forEach(function (px) { dot(ctx, px, 0.6, 2.4, L); dot(ctx, px, 0.6, 1.4, '#FFF6E6'); });
    }
  };
  // ---- ball: one colour, a wide light stripe + two seams
  var blBody = function (t) { circ(t, 0, 7, 40); };
  OBJ.ball = {
    sil: blBody,
    draw: function (ctx, c) {
      cel(ctx, 'bl.body', blBody, c, {
        s: 6, hl: false,
        inner: function (x) {
          x.fillStyle = mix(c.base, c.light, 0.55);
          x.beginPath(); x.moveTo(-46, 5); x.bezierCurveTo(-20, -17, 22, -19, 46, -1); x.lineTo(46, 17); x.bezierCurveTo(22, -1, -20, 1, -46, 23); x.closePath(); x.fill();
          x.strokeStyle = rgba(c.dark, 0.55); x.lineWidth = 2.2;
          x.beginPath(); x.moveTo(-46, 5); x.bezierCurveTo(-20, -17, 22, -19, 46, -1); x.moveTo(-46, 23); x.bezierCurveTo(-20, 1, 22, -1, 46, 17); x.stroke();
          oval(x, -16, -15, 9, 5, -0.6, 'rgba(255,255,255,0.85)');
          dot(x, -4, -22, 2.6, 'rgba(255,255,255,0.8)');
        }
      });
    }
  };
  // ---- kite: a diamond kite in the colour (two light panels, cross spars) whose bow tail curls down onto the isle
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
          // two light panels (top-left + bottom-right): reads as a kite at once
          x.fillStyle = mix(c.base, c.light, 0.62);
          x.beginPath(); x.moveTo(KT[0], KT[1]); x.lineTo(0, KY); x.lineTo(KL[0], KL[1]); x.closePath(); x.fill();
          x.beginPath(); x.moveTo(0, KY); x.lineTo(KR[0], KR[1]); x.lineTo(KB[0], KB[1]); x.closePath(); x.fill();
          // spars
          x.strokeStyle = rgba(c.dark, 0.85); x.lineWidth = 2.4;
          x.beginPath(); x.moveTo(0, -48); x.lineTo(0, 21); x.moveTo(-35, KY); x.lineTo(35, KY); x.stroke();
          oval(x, -13, -31, 6, 2.8, -0.75, 'rgba(255,255,255,0.75)');
        }
      });
      dot(ctx, 0, KY, 2.8, L);
    }
  };
  // ---- drum: a little hand drum — the body is the colour, cream drumhead, cream zig-zag lacing, two wooden sticks on top
  var DRX = 37, DRY = 10.5, DTOP = -14, DBOT = 37;
  var drBody = function (t) {
    t.moveTo(-DRX, DTOP); t.lineTo(-DRX, DBOT);
    t.ellipse(0, DBOT, DRX, DRY, 0, Math.PI, 0, true);
    t.lineTo(DRX, DTOP);
    t.ellipse(0, DTOP, DRX, DRY, 0, 0, -Math.PI, true);
    t.closePath();
  };
  var drHead = function (t) { ell(t, 0, DTOP, DRX - 1.5, DRY - 1.2, 0); };
  var drStickA = function (t) { t.moveTo(-6, -15); t.lineTo(30, -44); };
  var drStickB = function (t) { t.moveTo(9, -17); t.lineTo(-27, -43); };
  var HEAD = { base: '#F7EEDB', dark: '#E2D2B2', light: '#FFFFFF', line: '#9C7A5A' };
  var WOOD = { base: '#E2C48E', line: '#8A6A44' };
  OBJ.drum = {
    sil: function (t) { drBody(t); rrect(t, -32, -49, 64, 22, 6); },
    icon: function (t) { drBody(t); },
    draw: function (ctx, c) {
      var L = lineOf(c);
      cel(ctx, 'dr.body', drBody, c, {
        s: 6, hl: [-24, 8, 4.5, 13, 0],
        inner: function (x) {
          // darker rim bands top + bottom
          x.fillStyle = mix(c.base, c.dark, 0.55);
          x.beginPath(); x.moveTo(-DRX - 2, DTOP); x.ellipse(0, DTOP, DRX + 2, DRY, 0, Math.PI, 0, true); x.lineTo(DRX + 2, DTOP + 9);
          x.ellipse(0, DTOP + 9, DRX + 2, DRY, 0, 0, Math.PI, false); x.closePath(); x.fill();
          x.beginPath(); x.moveTo(-DRX - 2, DBOT - 8); x.ellipse(0, DBOT - 8, DRX + 2, DRY, 0, Math.PI, 0, true); x.lineTo(DRX + 2, DBOT + 12);
          x.lineTo(-DRX - 2, DBOT + 12); x.closePath(); x.fill();
          // the lacing: a cream zig-zag between the bands with little knots
          var zx = [-34, -22, -10, 2, 14, 26, 36], top = function (xx) { return DTOP + 9 + DRY * Math.sqrt(Math.max(0, 1 - xx * xx / (DRX * DRX))) + 1; },
            bot = function (xx) { return DBOT - 8 + DRY * Math.sqrt(Math.max(0, 1 - xx * xx / (DRX * DRX))) - 1; };
          x.strokeStyle = '#FFF3DA'; x.lineWidth = 2.8; x.beginPath();
          for (var i = 0; i < zx.length; i++) { var yy = i % 2 ? bot(zx[i]) : top(zx[i]); if (i) x.lineTo(zx[i], yy); else x.moveTo(zx[i], yy); }
          x.stroke();
          for (var j = 0; j < zx.length; j++) dot(x, zx[j], j % 2 ? bot(zx[j]) : top(zx[j]), 2, '#FFF3DA');
        }
      });
      // the drumhead
      ctx.fillStyle = HEAD.base; fillP(ctx, P('dr.head', drHead));
      ctx.save(); clipP(ctx, P('dr.head', drHead));
      oval(ctx, 6, DTOP + 4, DRX - 4, DRY - 3, 0, HEAD.dark);
      oval(ctx, 0, DTOP + 0.5, DRX - 5, DRY - 3.4, 0, HEAD.base);
      oval(ctx, -12, DTOP - 3, 9, 2.4, -0.1, 'rgba(255,255,255,0.9)');
      ctx.restore();
      ctx.strokeStyle = mix(c.dark, '#3A2A20', 0.2); ctx.lineWidth = 2.6; strokeP(ctx, P('dr.head', drHead));
      ctx.strokeStyle = L; ctx.lineWidth = LW; strokeP(ctx, P('dr.body', drBody));
      // two sticks crossed on the head
      ctx.lineCap = 'round';
      [['dr.sA', drStickA, 30, -44], ['dr.sB', drStickB, -27, -43]].forEach(function (s) {
        ctx.strokeStyle = WOOD.line; ctx.lineWidth = 6.6; strokeP(ctx, P(s[0], s[1]));
        ctx.strokeStyle = WOOD.base; ctx.lineWidth = 3.4; strokeP(ctx, P(s[0], s[1]));
        dot(ctx, s[2], s[3], 5.4, WOOD.line); dot(ctx, s[2], s[3], 3.9, '#F1DDB4'); dot(ctx, s[2] - 1.2, s[3] - 1.3, 1.3, '#FFFFFF');
      });
    }
  };
  function objName(th) { return th ? (th.obj != null ? th.obj : th.obc) : null; }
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

  // ================================================================= SHOP SIGN (dots + tiles)
  // a cream shop-sign board on a little metal stand with a tiny striped cream / teal awning on top. Kinds: 'disc' (the square
  // board for 1–6 carrots / short tiles), 'tall' (numeral on top, carrots below), 'wide' (sums), 'board' (7–12 carrots, 2 rows)
  var sgDisc = function (t) { rrect(t, -41, -50, 82, 82, 17); };
  var sgTall = function (t) { rrect(t, -43, -51, 86, 86, 20); };
  var sgWide = function (t) { rrect(t, -58, -38, 116, 68, 20); };   // QA P1-3: wider so sums read bigger
  // fix round 2 (visual P2-4): 7–12 carrots sit on a wide board in two rows (a ten-frame), drawn ×1.45 → every carrot ≥ 14 CSS px
  // on an iPhone (phones cap countSel at 8)
  var sgBoard = function (t) { rrect(t, -60, -40, 120, 72, 20); };
  var SIGNS = {
    disc: { path: sgDisc, key: 'sg.disc', inner: function (t) { rrect(t, -36, -45, 72, 72, 13); }, top: -50, hw: 41, postTop: 26 },
    tall: { path: sgTall, key: 'sg.tall', inner: function (t) { rrect(t, -38, -46, 76, 76, 16); }, top: -51, hw: 43, postTop: 30 },
    wide: { path: sgWide, key: 'sg.wide', inner: function (t) { rrect(t, -53, -33, 106, 58, 16); }, top: -38, hw: 58, postTop: 24 },
    board: { path: sgBoard, key: 'sg.board', inner: function (t) { rrect(t, -55, -35, 110, 62, 16); }, top: -40, hw: 60, postTop: 26 }
  };
  function awningPath(t, top, hw) {
    var w0 = hw - 8, w1 = hw - 3, y0 = top - 6, y1 = top + 4, n = Math.max(4, Math.round(w1 * 2 / 13)), sw = w1 * 2 / n;
    t.moveTo(-w0, y0); t.lineTo(w0, y0); t.lineTo(w1, y1);
    for (var i = 0; i < n; i++) { var xa = w1 - i * sw; t.quadraticCurveTo(xa - sw / 2, y1 + 5.2, xa - sw, y1); }
    t.closePath();
    return { w0: w0, w1: w1, y0: y0, y1: y1, n: n, sw: sw };
  }
  var sgPost = function (t) { rrect(t, -4.5, 14, 9, 34, 3); };
  var sgFoot = function (t) { rrect(t, -14, 45, 28, 5, 2.5); };
  function drawSign(ctx, kind) {
    var S = SIGNS[kind];
    cel(ctx, 'sg.post', sgPost, POST, { s: 1.8, line: POST.line, lw: 2.6, hl: false });
    cel(ctx, 'sg.foot', sgFoot, POST, { s: 1.4, line: POST.line, lw: 2.4, hl: false });
    cel(ctx, S.key, S.path, SIGN, {
      s: 4.2, line: SIGN.line, lw: LW, hl: false,
      inner: function (x) {
        // a painted inner frame line keeps the face calm for the carrots / glyphs
        x.strokeStyle = rgba('#C9AE84', 0.85); x.lineWidth = 2; strokeP(x, P(S.key + '.in', S.inner));
        oval(x, -S.hw * 0.5, S.top + 9, S.hw * 0.26, 2.6, -0.1, 'rgba(255,255,255,0.7)');
      }
    });
    // the tiny striped awning (cream / dusty teal) with a scalloped edge
    var key = 'sg.awn.' + kind, A = null;
    var build = function (t) { A = awningPath(t, S.top, S.hw); };
    var rec = new Rec(); A = awningPath(rec, S.top, S.hw);
    ctx.fillStyle = AWN.cream; fillP(ctx, P(key, build));
    ctx.save(); clipP(ctx, P(key, build));
    ctx.fillStyle = AWN.teal;
    for (var i = 0; i < A.n; i += 2) {
      var xb = A.w1 - i * A.sw, xt = A.w0 - i * A.sw * A.w0 / A.w1;
      ctx.beginPath(); ctx.moveTo(xt, A.y0 - 1); ctx.lineTo(xt - A.sw * A.w0 / A.w1, A.y0 - 1); ctx.lineTo(xb - A.sw, A.y1 + 6); ctx.lineTo(xb, A.y1 + 6); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = 'rgba(40,60,58,0.16)'; ctx.fillRect(-A.w1 - 2, A.y1 - 1.6, A.w1 * 2 + 4, 9);
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillRect(-A.w0, A.y0, A.w0 * 2, 1.6);
    ctx.restore();
    ctx.strokeStyle = AWN.line; ctx.lineWidth = 2.2; strokeP(ctx, P(key, build));
  }
  // ---- dot layouts (in dot-radius units; centre spacing ≥ 2.75 → gap ≥ 0.75·r: every dot clearly separate)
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
  /** the sign a carrot count stands on: with a numeral the tall tablet, 7+ the wide board (two rows), else the round disc */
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
  // ---- a carrot in a circle of radius 10 (design units; scaled to the layout's rs): a chunky orange cone, tilted a little,
  //      pointing down, with ridges, a highlight and a sage leaf tuft on top — every carrot clearly one countable thing
  var ccBody = function (t) {
    t.moveTo(-6.6, -3.4);
    t.bezierCurveTo(-6.8, -6.6, 6.8, -6.6, 6.6, -3.4);
    t.bezierCurveTo(6.2, 1.5, 2.6, 7.6, 0.4, 9.6);
    t.quadraticCurveTo(0, 10, -0.4, 9.6);
    t.bezierCurveTo(-2.6, 7.6, -6.2, 1.5, -6.6, -3.4);
    t.closePath();
  };
  var ccLeaves = function (t) {
    leafPath(t, -0.6, -5, 6.2, 2.1, -Math.PI / 2 - 0.62);
    leafPath(t, 0, -5.2, 7.4, 2.3, -Math.PI / 2 + 0.02);
    leafPath(t, 0.6, -5, 6.2, 2.1, -Math.PI / 2 + 0.66);
  };
  var ccRidge = function (t) { t.moveTo(-4.6, -0.6); t.quadraticCurveTo(-2.4, 0.4, -1.2, -0.4); t.moveTo(1.6, 2.6); t.quadraticCurveTo(3.4, 3.4, 4.2, 2.4); t.moveTo(-2.6, 5); t.quadraticCurveTo(-1.2, 5.8, 0, 5.2); };
  function carrot(ctx, x, y, r) {
    var k = r / 10;
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.rotate(0.26);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = 'rgba(110,80,46,0.22)'; ctx.beginPath(); ell(ctx, 1.4, 2.2, 6.4, 8, 0); ctx.fill();   // printed shadow
    // the leaf tuft (behind the body's top)
    ctx.strokeStyle = COCO.leafLine; ctx.lineWidth = 2.2; strokeP(ctx, P('cc.leaves', ccLeaves));
    ctx.fillStyle = COCO.leaf; fillP(ctx, P('cc.leaves', ccLeaves));
    ctx.fillStyle = COCO.leafDk; ctx.beginPath(); leafPath(ctx, 0.6, -5, 6.2, 2.1, -Math.PI / 2 + 0.66); ctx.fill();
    // the body: base, one-step shade on the right, a soft highlight on the left, ridges
    var body = P('cc.body', ccBody);
    ctx.fillStyle = COCO.base; fillP(ctx, body);
    ctx.save(); clipP(ctx, body);
    ctx.fillStyle = COCO.dark; ctx.beginPath(); ell(ctx, 6.4, 2, 5.4, 11, 0); ctx.fill();
    oval(ctx, -3.4, -2.2, 1.6, 3.6, 0.15, rgba(COCO.light, 0.95));
    ctx.strokeStyle = rgba(COCO.line, 0.6); ctx.lineWidth = 1.1; strokeP(ctx, P('cc.ridge', ccRidge));
    ctx.restore();
    ctx.strokeStyle = COCO.line; ctx.lineWidth = 1.7; strokeP(ctx, body);
    ctx.restore();
  }
  function drawDots(ctx, th) {
    var numeral = !!th.numeral, L = dotLayoutC(th.n, numeral);
    drawSign(ctx, dotSign(L.n, numeral));
    if (numeral) signText(ctx, String(L.n), 0, -28, 66, 30, INK);
    L.pts.forEach(function (p) { carrot(ctx, p[0], p[1], L.rs); });
  }
  function drawDotCount(ctx, th, count) {   // counted dots get a white + gold ring (vector overlay, never cached)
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
    // QA P1-3: bigger glyphs (were 40 / 33 / 34 / 30 high, 54 / 60 / 84 wide)
    if (kind === 'disc') signText(ctx, txt, 0, -9, n <= 1 ? 60 : 64, n <= 1 ? 46 : 38, INK);
    else signText(ctx, txt, 0, -4, 102, n <= 3 ? 40 : 36, INK);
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
    var A = BC.Assets;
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
    return [t.kind, t.color || '', objName(t) || '', t.shape || '', t.n != null ? t.n : '', t.numeral ? 'N' : '', t.animal || '', t.text != null ? t.text : '', t.big === false ? 's' : ''].join(':');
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
    if (k === 'dots') return th.numeral ? -58.5 : dotSign(th.n, false) === 'board' ? -47.5 : -57.5;   // incl. the awning
    if (k === 'tile') return tileSign(tileText(th)) === 'disc' ? -57.5 : -45.5;
    return -50;
  }
  /** many carrots (≥ 7) get a bigger sign (the board ×1.45; with a numeral ×1.16) so every carrot stays countable on a phone */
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
  var BOXU = 132;   // sprite box in design units (100 + padding for petals / outlines)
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
    if (o.shadow !== false) {   // contact shadow on the pad (before any rotation: it stays on the pad)
      var sw = k === 'dots' || k === 'tile' ? 0.2 : 0.34;
      ctx.fillStyle = 'rgba(52,44,36,0.30)'; ctx.beginPath(); ell(ctx, 0, 0, box * sw, box * 0.075, 0); ctx.fill();
      ctx.fillStyle = 'rgba(52,44,36,0.22)'; ctx.beginPath(); ell(ctx, 0, 0, box * sw * 0.6, box * 0.045, 0); ctx.fill();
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
    if (halo > 0.01 && (k === 'obj' || k === 'shape')) {   // QA P2-6: a cream halo lifts a thing off a busy background
      var hc = (headOf(thing) + foot) / 2, hr = 58, hg = ctx.createRadialGradient(0, hc, hr * 0.35, 0, hc, hr);
      hg.addColorStop(0, 'rgba(251,243,221,' + (0.7 * halo).toFixed(3) + ')'); hg.addColorStop(0.7, 'rgba(251,243,221,' + (0.4 * halo).toFixed(3) + ')'); hg.addColorStop(1, 'rgba(251,243,221,0)');
      ctx.fillStyle = hg; ctx.beginPath(); circ(ctx, 0, hc, hr); ctx.fill();
    }
    // fix round 2 (visual P2-5): at night purple / blue things get a soft cream halo and a light glow outline (≥ 3:1 vs the sky)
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
    if (lift > 0.01) {   // the light outline: the silhouette's own cream glow (shadow, no offset), then the thing on top
      ctx.save();
      ctx.shadowColor = 'rgba(255,248,228,' + (0.95 * lift).toFixed(3) + ')'; ctx.shadowBlur = Math.max(4, 4 * dev); ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
      draw(); draw();
      ctx.restore();
    }
    draw();
    if (k === 'dots' && count > 0) drawDotCount(ctx, thing, count);
    ctx.restore();
  }

  // ================================================================= ROOFTOP ISLES (design units: S = 100 wide; origin = top-oval centre)
  var TRX = 50, TRY = 17, PRX = 45, PRY = 10.4, LIPY = 4.6;   // LIPY = the height of the parapet's front face
  var RRX = 46.4, RRY = 14.2, RDY = 0.8, RFACE = 2.6;       // the roof floor inside the parapet (+ the back parapet's inner face)
  var IBW = 128, IBH = 80, IBX = 64, IBY = 28;   // body sprite box (design units) + the origin inside it
  function isleVariant(seed) {
    var s = num(seed, 0);
    if (s % 1 !== 0) s = Math.floor(Math.abs(s) * 7919);
    return Math.abs(Math.floor(s)) % NV;
  }
  function padRx(S) { return num(S, 0) * PRX / 100; }
  function padRy(S) { return num(S, 0) * PRY / 100; }
  var topP = function (t) { ell(t, 0, 0, TRX, TRY, 0); };
  var padP = function (t) { ell(t, 0, 0, PRX, PRY, 0); };
  var floorP = function (t) { ell(t, 0, RDY, RRX, RRY, 0); };
  function frontY(x) { var u = Math.max(0, 1 - (x * x) / (TRX * TRX)); return TRY * Math.sqrt(u); }   // the top oval's front edge
  function faceY(x) { return frontY(x) + LIPY; }                                                     // the parapet face's bottom
  // the plaster building chunk: shoulders under the parapet, tapering to a rounded point (closed smooth curve; the top hides)
  var UNDER = [
    [[-51, -3], [-50.5, 10], [-47, 19], [-39, 27], [-28, 33], [-16, 39], [-5, 44], [5, 44], [16, 39], [28, 33], [39, 27], [47, 19], [50.5, 10], [51, -3], [0, -5]],
    [[-51, -3], [-50.5, 9], [-46, 18], [-38, 26], [-27, 32], [-15, 39], [-3, 44], [8, 43], [19, 37], [30, 31], [40, 25], [47, 17], [50.5, 8], [51, -3], [0, -5]],
    [[-51, -3], [-50.5, 11], [-46, 21], [-37, 28], [-25, 34], [-13, 40], [-1, 44], [9, 43], [19, 38], [31, 31], [41, 24], [47.5, 16], [50.5, 8], [51, -3], [0, -5]],
    [[-51, -3], [-50.5, 9], [-46.5, 18], [-39, 25], [-29, 31], [-18, 37], [-7, 42], [4, 44], [14, 40], [26, 34], [37, 28], [46, 19], [50.5, 10], [51, -3], [0, -5]]
  ];
  // arched windows [x, y (sill), scale]; exposed brick patch [x, y]; roof props [kind, x]
  var WINDOWS = [[[-15, 35, 1.2], [14, 36, 1.1]], [[-3, 37, 1.3]], [[-21, 33, 1.1], [9, 38, 1.15]], [[15, 35, 1.25]]];
  var BRICKS = [[22, 26], [-30, 25], [26, 24], [-24, 27]];
  var PROPS = [[['chim', -33]], [['pot', 34]], [['vent', -36], ['chim', 31]], [['pot', -34], ['vent', 32]]];
  // dangles: ivy strands [x, length, curl] creeping over the parapet; the bulb festoon's 3 anchors on the parapet face
  var IVY = [[[-44, 22, 1], [-30, 15, -1], [41, 19, -1]], [[-41, 20, 1], [36, 17, -1], [45, 13, 1]], [[-45, 17, -1], [27, 15, 1], [43, 21, -1]], [[-38, 19, 1], [-46, 14, -1], [40, 18, 1]]];
  var FEST = [[-41, -3, 37], [-38, 4, 42], [-43, -6, 35], [-36, 2, 41]];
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
  function archPath(g, x, y, w, h) {   // an arched window: sill at y, w wide, h tall
    var r = w / 2;
    g.moveTo(x - r, y); g.lineTo(x - r, y - h + r); g.arc(x, y - h + r, r, Math.PI, 0, false); g.lineTo(x + r, y); g.closePath();
  }
  function snowLump(g, x, y, w, h, a) {   // a soft snow cap: a rounded lump with a pale blue under-shade
    if (a <= 0.01) return;
    g.save(); g.globalAlpha *= a;
    g.fillStyle = SNOW.shade; g.beginPath(); ell(g, x + 0.3, y + 0.7, w / 2 + 0.3, h / 2 + 0.2, 0); g.fill();
    g.fillStyle = SNOW.base; g.beginPath(); ell(g, x, y, w / 2, h / 2, 0); g.fill();
    g.restore();
  }
  /** a roof prop on the back rim (never where the thing stands): a little chimney, a potted plant, a vent pipe */
  function roofProp(g, kind, x, snow) {
    var by = -frontY(x) + 1.6;
    if (kind === 'chim') {
      var w = 9, h = 10;
      g.fillStyle = ISLE.brick; g.fillRect(x - w / 2, by - h, w, h);
      g.fillStyle = ISLE.brickSh; g.fillRect(x + w / 2 - 2.6, by - h, 2.6, h);
      g.strokeStyle = rgba(ISLE.joint, 0.75); g.lineWidth = 0.8; g.beginPath();
      for (var r = 1; r < 4; r++) { var yy = by - h + r * h / 4; g.moveTo(x - w / 2 + 0.5, yy); g.lineTo(x + w / 2 - 0.5, yy); }
      g.moveTo(x, by - h + h / 4); g.lineTo(x, by - h + h / 2); g.moveTo(x - 2.2, by - h + h / 2); g.lineTo(x - 2.2, by - h + 3 * h / 4); g.moveTo(x + 2.2, by - h + h / 2); g.lineTo(x + 2.2, by - h + 3 * h / 4);
      g.stroke();
      g.strokeStyle = ISLE.brickLine; g.lineWidth = 1.6; g.strokeRect(x - w / 2, by - h, w, h);
      g.fillStyle = ISLE.plaster; g.beginPath(); rrect(g, x - w / 2 - 1.4, by - h - 2.8, w + 2.8, 3.2, 1.2); g.fill();
      g.strokeStyle = ISLE.plasterLine; g.lineWidth = 1.3; g.stroke();
      snowLump(g, x, by - h - 3.1, w + 2.2, 3.2, snow);
    } else if (kind === 'pot') {
      leaf(g, x - 0.5, by - 5.5, 8.5, 2.6, -Math.PI / 2 - 0.55, ISLE.ivyDk, ISLE.ivyLine, 1.2);
      leaf(g, x, by - 5.5, 10, 2.8, -Math.PI / 2 + 0.08, ISLE.ivy, ISLE.ivyLine, 1.2);
      leaf(g, x + 0.5, by - 5.5, 8, 2.5, -Math.PI / 2 + 0.7, ISLE.ivyDk, ISLE.ivyLine, 1.2);
      dot(g, x + 1.6, by - 15, 2, '#FBF3E2'); dot(g, x + 1.6, by - 15, 0.9, '#E3B98A');
      g.fillStyle = ISLE.pot; g.beginPath(); g.moveTo(x - 5, by - 6); g.lineTo(x + 5, by - 6); g.lineTo(x + 3.8, by); g.lineTo(x - 3.8, by); g.closePath(); g.fill();
      g.fillStyle = rgba(ISLE.potLine, 0.35); g.fillRect(x + 1.4, by - 6, 2.6, 6);
      g.strokeStyle = ISLE.potLine; g.lineWidth = 1.3; g.stroke();
      g.fillStyle = mix(ISLE.pot, '#FFFFFF', 0.2); g.beginPath(); rrect(g, x - 5.6, by - 7.6, 11.2, 2.4, 1); g.fill(); g.stroke();
      snowLump(g, x - 1, by - 7.8, 8, 2.2, snow);
    } else {   // vent pipe with a little round cap
      g.fillStyle = '#B7AFA2'; g.fillRect(x - 2, by - 6.5, 4, 6.5);
      g.fillStyle = '#A0978A'; g.fillRect(x + 0.6, by - 6.5, 1.4, 6.5);
      g.strokeStyle = ISLE.roofLine; g.lineWidth = 1.2; g.strokeRect(x - 2, by - 6.5, 4, 6.5);
      g.fillStyle = '#C9C2B6'; g.beginPath(); ell(g, x, by - 7, 4, 1.8, 0); g.fill(); g.stroke();
      snowLump(g, x, by - 8.1, 7, 2.2, snow);
    }
  }
  /** the static isle body (vector): plaster underside + windows, brick parapet, roof floor, cream pad, roof props, snow caps */
  function isleBody(g, v, night) {
    var U = UNDER[v], ub = function (t) { smooth(t, U); }, under = P('isle.u' + v, ub);
    var PL = { base: ISLE.plaster, dark: ISLE.plasterSh, light: ISLE.plasterHi };
    var snow = night > 0.5 ? Math.min(1, (night - 0.5) * 2) : 0;
    g.lineJoin = 'round'; g.lineCap = 'round';
    // ---- the plaster building chunk: one-step shade lower right, a light band under the parapet, a crack, a brick patch
    cel(g, 'isle.u' + v, ub, PL, {
      s: 6, shade: ISLE.plasterSh, line: ISLE.plasterLine, lw: 2.8, hl: false,
      inner: function (x) {
        x.fillStyle = ISLE.plasterHi; x.beginPath(); ell(x, -3, 9, TRX, TRY + 1, 0); x.fill();
        x.fillStyle = ISLE.plaster; x.beginPath(); ell(x, -1, 13.5, TRX - 3, TRY, 0); x.fill();
        x.fillStyle = ISLE.plasterSh; x.beginPath(); ell(x, 17, 33, 31, 17, -0.2); x.fill();
        // a hairline crack + a few chips
        x.strokeStyle = rgba(ISLE.crack, 0.9); x.lineWidth = 1.1; x.beginPath();
        var cx = v % 2 ? -34 : 33, cs = v % 2 ? 1 : -1;
        x.moveTo(cx, 22); x.lineTo(cx + cs * 2.5, 26); x.lineTo(cx + cs * 1.2, 29); x.lineTo(cx + cs * 3.6, 32); x.stroke();
        // exposed brick patch (plaster chipped off): 3 little bricks
        var B = BRICKS[v];
        x.fillStyle = rgba(ISLE.plasterSh, 0.9); x.beginPath(); ell(x, B[0] + 0.5, B[1] + 2.2, 7.2, 4.4, 0.1); x.fill();
        [[-4.2, 0], [1.2, 0], [-1.5, 2.6]].forEach(function (d) {
          x.fillStyle = ISLE.brickHi; x.fillRect(B[0] + d[0], B[1] + d[1], 4.8, 2.2);
          x.strokeStyle = rgba(ISLE.brickLine, 0.75); x.lineWidth = 0.8; x.strokeRect(B[0] + d[0], B[1] + d[1], 4.8, 2.2);
        });
        if (night > 0.01) { x.fillStyle = 'rgba(130,160,200,' + (0.12 * night).toFixed(3) + ')'; x.fillRect(-60, -10, 120, 60); }
      }
    });
    if (night > 0.01) {   // a soft cool rim light on the left of the underside (winter light)
      g.save(); clipP(g, under); g.beginPath(); g.rect(-60, 4, 40, 50); g.clip();
      g.strokeStyle = rgba(ISLE.rim, 0.55 * night); g.lineWidth = 5; strokeP(g, under);
      g.restore();
    }
    // ---- the arched windows (glass by day, warm glow in winter)
    WINDOWS[v].forEach(function (W) {
      var wx = W[0], wy = W[1], s = W[2], ww = 7 * s, wh = 10 * s;
      if (night > 0.01) {
        var gg = g.createRadialGradient(wx, wy - wh / 2, 1, wx, wy - wh / 2, 11 * s);
        gg.addColorStop(0, rgba(ISLE.lit, 0.55 * night)); gg.addColorStop(1, rgba(ISLE.lit, 0));
        g.fillStyle = gg; g.beginPath(); circ(g, wx, wy - wh / 2, 11 * s); g.fill();
      }
      g.fillStyle = ISLE.frame; g.beginPath(); archPath(g, wx, wy, ww + 2.6, wh + 1.6); g.fill();
      g.strokeStyle = ISLE.frameLine; g.lineWidth = 1.2; g.stroke();
      g.fillStyle = night > 0.01 ? mix(ISLE.glass, ISLE.lit, Math.min(1, night * 1.3)) : ISLE.glass;
      g.beginPath(); archPath(g, wx, wy - 0.3, ww, wh); g.fill();
      if (night > 0.01) { g.fillStyle = rgba(ISLE.litCore, 0.8 * night); g.beginPath(); ell(g, wx, wy - wh * 0.42, ww * 0.3, wh * 0.26, 0); g.fill(); }
      else { g.strokeStyle = rgba(ISLE.glassHi, 0.95); g.lineWidth = 1.2; g.beginPath(); g.moveTo(wx - ww * 0.3, wy - wh * 0.35); g.lineTo(wx - ww * 0.05, wy - wh * 0.62); g.stroke(); }
      g.strokeStyle = ISLE.frame; g.lineWidth = 1; g.beginPath(); g.moveTo(wx, wy - 0.4); g.lineTo(wx, wy - wh + 0.6); g.moveTo(wx - ww / 2, wy - wh * 0.42); g.lineTo(wx + ww / 2, wy - wh * 0.42); g.stroke();
      g.fillStyle = ISLE.plasterHi; g.beginPath(); rrect(g, wx - ww / 2 - 2.2, wy - 0.2, ww + 4.4, 2.2, 0.9); g.fill();
      g.strokeStyle = ISLE.plasterLine; g.lineWidth = 1; g.stroke();
      snowLump(g, wx, wy - 0.6, ww + 4, 1.8, snow);
    });
    // ---- the brick parapet: its front face (two courses of bricks) …
    g.fillStyle = ISLE.brick; g.beginPath(); ell(g, 0, LIPY, TRX, TRY, 0); g.fill();
    g.save(); g.beginPath(); ell(g, 0, LIPY, TRX, TRY, 0); g.clip();
    g.fillStyle = ISLE.brickSh; g.beginPath(); ell(g, 6, LIPY + 1.2, TRX, TRY, 0); g.fill();
    g.fillStyle = ISLE.brick; g.beginPath(); ell(g, -2, LIPY - 0.4, TRX - 1, TRY, 0); g.fill();
    g.strokeStyle = rgba(ISLE.joint, 0.7); g.lineWidth = 0.9; g.beginPath();
    g.ellipse(0, LIPY / 2, TRX, TRY, 0, 0.04, Math.PI - 0.04, false);
    for (var i = 0; i < 22; i++) {
      var a = 0.08 + i / 21 * (Math.PI - 0.16), jx = TRX * Math.cos(a), jy = TRY * Math.sin(a);
      if (i % 2) { g.moveTo(jx, jy + 0.3); g.lineTo(jx, jy + LIPY / 2); }
      else { g.moveTo(jx, jy + LIPY / 2); g.lineTo(jx, jy + LIPY - 0.3); }
    }
    g.stroke();
    g.restore();
    g.strokeStyle = ISLE.brickLine; g.lineWidth = 2.2; g.beginPath(); ell(g, 0, LIPY, TRX, TRY, 0); g.stroke();
    // … its top cap …
    var top = P('isle.top', topP);
    g.fillStyle = ISLE.brickHi; fillP(g, top);
    // … the roof floor inside it (the back parapet's inner face shows as a darker band at the back)
    var fl = P('isle.floor', floorP);
    g.save(); clipP(g, fl);
    g.fillStyle = ISLE.brickSh; fillP(g, fl);
    g.fillStyle = ISLE.roofSh; g.beginPath(); ell(g, 0, RDY + RFACE, RRX, RRY, 0); g.fill();
    g.fillStyle = ISLE.roof; g.beginPath(); ell(g, -1.6, RDY + RFACE + 0.2, RRX - 2, RRY - 1.4, 0); g.fill();
    oval(g, -30, -6, 9, 2.4, -0.12, rgba(ISLE.roofHi, 0.95));
    g.strokeStyle = rgba(ISLE.roofLine, 0.25); g.lineWidth = 0.9; g.beginPath();   // faint roof-felt seams
    g.moveTo(-44, 4); g.lineTo(44, 4); g.moveTo(-36, -6.5); g.lineTo(38, -6.5); g.stroke();
    if (night > 0.01) { g.fillStyle = 'rgba(130,160,200,' + (0.1 * night).toFixed(3) + ')'; g.fillRect(-TRX, -TRY, TRX * 2, TRY * 2); }
    g.restore();
    g.strokeStyle = rgba(ISLE.brickLine, 0.55); g.lineWidth = 1; strokeP(g, fl);
    g.strokeStyle = ISLE.brickLine; g.lineWidth = 1.8; strokeP(g, top);
    if (night > 0.01) {   // the cool rim light along the upper-left edge of the cap
      g.strokeStyle = rgba(ISLE.rim, 0.75 * night); g.lineWidth = 1.8;
      g.beginPath(); g.ellipse(0, 0, TRX - 1.2, TRY - 0.9, 0, Math.PI * 0.92, Math.PI * 1.62, false); g.stroke();
    }
    // ---- roof props on the back rim
    PROPS[v].forEach(function (p) { roofProp(g, p[0], p[1], snow); });
    // ---- the cream landing pad (never tinted): a low slab, ring band, a few joints, a soft highlight
    var pad = P('isle.pad', padP);
    g.fillStyle = 'rgba(70,60,50,0.16)'; g.beginPath(); ell(g, 1.5, 2.6, PRX + 0.5, PRY + 0.4, 0); g.fill();   // soft contact shadow on the roof
    g.fillStyle = PAD.side; g.beginPath(); ell(g, 0, 1.3, PRX, PRY, 0); g.fill();
    g.strokeStyle = PAD.line; g.lineWidth = 1.8; g.beginPath(); ell(g, 0, 1.3, PRX, PRY, 0); g.stroke();
    g.fillStyle = PAD.top; fillP(g, pad);
    g.save(); clipP(g, pad);
    g.fillStyle = PAD.shade; g.beginPath(); ell(g, 4, 2.6, PRX, PRY, 0); g.fill();
    g.fillStyle = PAD.top; g.beginPath(); ell(g, -1.4, -0.8, PRX - 1, PRY - 0.7, 0); g.fill();
    g.strokeStyle = PAD.ring; g.lineWidth = 3; g.beginPath(); ell(g, 0, 0, PRX * 0.84, PRY * 0.84, 0); g.stroke();
    g.strokeStyle = rgba(PAD.line, 0.28); g.lineWidth = 1;
    g.beginPath(); ell(g, 0, 0, PRX * 0.34, PRY * 0.34, 0); g.stroke();
    g.beginPath();
    [0.4, 1.45, 2.5, 3.6, 4.7, 5.6].forEach(function (a) {
      g.moveTo(Math.cos(a) * PRX * 0.9, Math.sin(a) * PRY * 0.9); g.lineTo(Math.cos(a) * PRX * 0.99, Math.sin(a) * PRY * 0.99);
    });
    g.stroke();
    oval(g, -15, -5, 12, 2.2, -0.04, rgba(PAD.hl, 0.95));
    g.restore();
    g.strokeStyle = PAD.line; g.lineWidth = 2.4; strokeP(g, pad);
    // ---- winter: soft snow along the parapet cap, lumps hanging over its front (the pad stays clear: swept for landing)
    if (snow > 0.01) {
      g.save(); g.globalAlpha *= snow;
      g.save(); g.beginPath(); ell(g, 0, 0, TRX + 1.4, TRY + 1.2, 0); ell(g, 0, RDY, RRX - 0.4, RRY - 0.4, 0); g.clip('evenodd');
      g.fillStyle = SNOW.base; g.beginPath(); ell(g, 0, -0.6, TRX + 1, TRY + 0.6, 0); g.fill();
      g.restore();
      for (var q = 0; q < 12; q++) {
        var aq = 0.12 + q / 11 * (Math.PI - 0.24), sx = (TRX + 0.2) * Math.cos(aq), sy = (TRY - 0.2) * Math.sin(aq), sr = 2.1 + 1.1 * hash(v * 17 + q);
        g.fillStyle = SNOW.shade; g.beginPath(); circ(g, sx + 0.3, sy + 0.8, sr); g.fill();
        g.fillStyle = SNOW.base; g.beginPath(); circ(g, sx, sy + 0.3, sr); g.fill();
      }
      g.strokeStyle = rgba(SNOW.line, 0.55); g.lineWidth = 0.9; g.beginPath(); g.ellipse(0, 0.9, TRX + 1.6, TRY + 1.6, 0, 0.15, Math.PI - 0.15, false); g.stroke();
      g.restore();
    }
  }
  function isleBitmap(ctx, v, nb, k) {
    if (!canDOM()) return null;
    var dev = devScale(ctx) * k, devPx = bucket(100 * dev, 12, 1600), u = devPx / 100;
    var key = 'isle:' + v + ':' + nb + '|' + devPx.toFixed(1), c = sget(key);
    if (c) { stats.isleHit++; return { c: c, u: u }; }
    try {
      c = makeCanvas(IBW * u, IBH * u);
      var g = c.getContext('2d');
      if (!g) return null;
      g.setTransform(u, 0, 0, u, IBX * u, IBY * u); isleBody(g, v, nb); stats.isleBuilt++; sput(key, c);
      return { c: c, u: u };
    } catch (e) { return null; }
  }
  /** the dangles (vector, per frame: they sway, lag on dip, trail while rising): ivy strands creeping over the parapet and
   *  hanging below the wall, and one festoon of tiny warm bulbs draped along the parapet face */
  function isleDangles(ctx, v, sway, wob, lagU, stretch, night) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var lagC = Math.max(-10, Math.min(10, lagU));
    // ---- the bulb festoon: two swags between 3 anchors on the parapet face
    var F = FEST[v], an = F.map(function (x) { return [x, faceY(x) - 0.8]; }), bulbs = [];
    ctx.strokeStyle = ISLE.cord; ctx.lineWidth = 0.9; ctx.beginPath();
    for (var s = 0; s < 2; s++) {
      var A = an[s], B = an[s + 1], sag = Math.max(1.5, 5.2 * stretch - lagC * 0.3);
      var cx = (A[0] + B[0]) / 2 + 2 * Math.sin(sway * 1.1 + s * 2.1) + 2.6 * wob, cy = (A[1] + B[1]) / 2 + 2 * sag;
      ctx.moveTo(A[0], A[1]); ctx.quadraticCurveTo(cx, cy, B[0], B[1]);
      [0.2, 0.5, 0.8].forEach(function (u) { var w = 1 - u; bulbs.push([w * w * A[0] + 2 * w * u * cx + u * u * B[0], w * w * A[1] + 2 * w * u * cy + u * u * B[1]]); });
    }
    ctx.stroke();
    var bg = 0.3 + 0.5 * night;
    bulbs.forEach(function (b, i) {
      var bx = b[0] + 0.5 * Math.sin(sway * 1.6 + i), by = b[1] + 1.9;
      ctx.fillStyle = rgba(ISLE.bulb, bg * 0.6); ctx.beginPath(); circ(ctx, bx, by, 3.2); ctx.fill();
      dot(ctx, b[0], b[1] + 0.4, 0.9, ISLE.bulbCap);
      dot(ctx, bx, by, 1.5, ISLE.bulb); dot(ctx, bx - 0.4, by - 0.4, 0.6, '#FFFFFF');
    });
    // ---- ivy: a tapered strand + little leaves, alternating sides
    IVY[v].forEach(function (R, i) {
      var ax = R[0], ay = frontY(ax) + 0.6, L = R[1] * stretch, curl = R[2];
      var th = 0.15 * Math.sin(sway + i * 1.9) + 0.4 * wob * (i % 2 ? 1 : 0.8);
      var lag = lagC * (0.5 + 0.12 * i);
      var ex = ax + Math.sin(th) * L + curl * 1.5, ey = ay + Math.cos(th) * L - lag;
      var cx = ax + curl * 3 + Math.sin(th) * L * 0.25, cy = ay + L * 0.5 - lag * 0.35;
      var pt = function (u) { var w = 1 - u; return [w * w * ax + 2 * w * u * cx + u * u * ex, w * w * ay + 2 * w * u * cy + u * u * ey]; };
      ctx.strokeStyle = ISLE.ivyLine; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(cx, cy, ex, ey); ctx.stroke();
      ctx.strokeStyle = ISLE.ivyDk; ctx.lineWidth = 1; ctx.stroke();
      var nL = Math.max(3, Math.round(L / 4.6));
      for (var j = 0; j < nL; j++) {
        var u = (j + 0.6) / (nL + 0.2), p = pt(u), side = j % 2 ? 1 : -1, sz = 5.4 - 1.4 * u;
        leaf(ctx, p[0], p[1], sz, sz * 0.42, Math.PI / 2 + side * 1.05 + th * 0.6, j % 2 ? ISLE.ivy : ISLE.ivyDk, ISLE.ivyLine, 1);
      }
    });
  }
  function isleBox(S) {
    var k = num(S, 0) / 100;
    return { x0: -TRX * k - 2, y0: -TRY * k - 8 * k, x1: TRX * k + 2, y1: 50 * k };
  }
  function drawIsle(ctx, S, opt) {
    if (!ctx) return;
    S = num(S, 0); if (!(S > 0)) return;
    var o = opt || {}, alpha = o.alpha == null ? 1 : clamp01(num(o.alpha, 1)); if (alpha <= 0.001) return;
    var v = isleVariant(o.seed), k = S / 100;
    var rise = o.rise == null ? 1 : clamp01(num(o.rise, 1)), dip = Math.max(-0.4 * S, Math.min(0.4 * S, num(o.dip, 0)));
    var wob = Math.max(-1, Math.min(1, num(o.wob, 0))), sway = num(o.sway, 0) % (TAU * 64), t = num(o.t, 0) % 3600;
    var gold = clamp01(o.gold), glow = clamp01(o.glow), act = clamp01(o.active), night = clamp01(o.night), stone = clamp01(o.stone);
    var nb = Math.round(night * 4) / 4, q = Math.max(-1, Math.min(1, dip / (0.12 * S)));
    if (alpha < 0.999) {   // one flat layer, so the dangles never show through the semi-transparent body
      var o2 = Object.assign({}, o, { alpha: 1 });
      layer(ctx, -0.9 * S, -0.62 * S, 1.8 * S, 1.3 * S, alpha, function (g2) { drawIsle(g2, S, o2); });
      return;
    }
    ctx.save(); ctx.scale(k, k);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (wob) ctx.rotate(wob * 0.14);
    if (q) ctx.scale(1 + 0.03 * q, 1 - 0.045 * q);
    // halos behind: hint pulse / gold / stepping-stone warmth
    var hA = Math.max(0.55 * gold, 0.7 * glow, 0.42 * stone);
    if (hA > 0.01) {
      ctx.save(); ctx.scale(1, 0.62);
      var R = 74 + 10 * glow, hg = ctx.createRadialGradient(0, 14, 18, 0, 14, R);
      hg.addColorStop(0, rgba(GOLD, hA)); hg.addColorStop(0.6, rgba(GOLD, hA * 0.42)); hg.addColorStop(1, rgba(GOLD, 0));
      ctx.fillStyle = hg; ctx.beginPath(); circ(ctx, 0, 14, R); ctx.fill();
      ctx.restore();
    }
    var bm = isleBitmap(ctx, v, nb, k);
    if (bm) ctx.drawImage(bm.c, -IBX, -IBY, IBW, IBH);
    else isleBody(ctx, v, nb);
    isleDangles(ctx, v, sway, wob, dip / k, 1 + 0.3 * (1 - rise), night);
    var top = P('isle.top', topP), pad = P('isle.pad', padP);
    if (stone > 0.01) {   // a golden roof glow (the pad keeps its cream) + a couple of warm sparkles
      ctx.save(); ctx.beginPath(); ell(ctx, 0, 0, TRX, TRY, 0); ell(ctx, 0, 0, PRX, PRY, 0); ctx.fillStyle = rgba(GOLD, 0.62 * stone); ctx.fill('evenodd'); ctx.restore();
      ctx.strokeStyle = rgba('#E0B04E', 0.9 * stone); ctx.lineWidth = 2.4; strokeP(ctx, top);
      ctx.fillStyle = rgba(GOLD, 0.3 * stone); ctx.beginPath(); ell(ctx, 0, LIPY + 1, TRX, TRY, 0); ctx.fill();
      var ph = t * 1.3 + sway * 0.5 + v;
      for (var j = 0; j < 2; j++) {
        var fa = ph * (j ? -0.7 : 0.8) + j * Math.PI;
        drawFirefly(ctx, Math.cos(fa) * 46, -12 + Math.sin(fa) * 10 - 5 * Math.sin(ph * 1.7 + j * 2), 3.6, stone * (0.75 + 0.25 * Math.sin(t * 5 + j * 2.4)));
      }
    }
    if (gold > 0.01) {
      ctx.save(); clipP(ctx, pad);
      ctx.fillStyle = rgba(GOLD, 0.45 * gold); ctx.fillRect(-PRX, -PRY, PRX * 2, PRY * 2);
      ctx.fillStyle = 'rgba(255,250,225,' + (0.45 * gold).toFixed(3) + ')'; ctx.beginPath(); ell(ctx, -12, -5, 16, 3.6, -0.04); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = 'rgba(214,160,60,' + (0.85 * gold).toFixed(3) + ')'; ctx.lineWidth = 2.6; strokeP(ctx, top);
      if (gold > 0.6) {
        var ga = (gold - 0.6) / 0.4;
        sparkle(ctx, -40, -8, 5 * ga, 'rgba(255,255,255,0.95)'); sparkle(ctx, 42, 3, 3.8 * ga, 'rgba(255,250,220,0.95)'); sparkle(ctx, 14, -15, 3 * ga, 'rgba(255,255,255,0.9)');
      }
    }
    if (glow > 0.01) {
      ctx.strokeStyle = 'rgba(255,190,60,' + (0.55 * glow).toFixed(3) + ')'; ctx.lineWidth = 9; strokeP(ctx, top);
      ctx.strokeStyle = 'rgba(255,230,130,' + (0.95 * glow).toFixed(3) + ')'; ctx.lineWidth = 4; strokeP(ctx, top);
      ctx.strokeStyle = 'rgba(255,252,232,' + (0.9 * glow).toFixed(3) + ')'; ctx.lineWidth = 1.5; strokeP(ctx, top);
    }
    if (act > 0.01) {
      var arx = PRX + 4, ary = PRY + 3.6;
      // a soft slate under-stroke so the white dashes read on snow caps and pale skies too
      ctx.strokeStyle = 'rgba(52,64,84,' + (0.38 * act).toFixed(3) + ')'; ctx.lineWidth = 6.2;
      ctx.beginPath(); ell(ctx, 0, 0.5, arx, ary, 0); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.4 * act).toFixed(3) + ')'; ctx.lineWidth = 4.6;
      ctx.beginPath(); ell(ctx, 0, 0.5, arx, ary, 0); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.98 * act).toFixed(3) + ')'; ctx.lineWidth = 3.2;
      if (ctx.setLineDash) { ctx.setLineDash([8, 6]); ctx.lineDashOffset = -t * 16; }
      ctx.beginPath(); ell(ctx, 0, 0.5, arx, ary, 0); ctx.stroke();
      if (ctx.setLineDash) ctx.setLineDash([]);
    }
    ctx.restore();
  }
  function silhouette(ctx, th, size, fill, line) {   // a colour thing's own silhouette, centred, fit in size × size
    var k = kindOf(th), key, build;
    if (k === 'obj') { var ob = objOf(th); key = 'sil.' + ob; build = OBJ[ob].sil; if (OBJ[ob].icon) { key = 'ico.' + ob; build = OBJ[ob].icon; } }
    else { var sh = shapeOf(th); key = 'shp.' + sh; build = SHP[sh]; }
    var b = bbox(key, build), sc = size / Math.max(b.w, b.h, 1);
    ctx.save(); ctx.scale(sc, sc); ctx.translate(-(b.x + b.w / 2), -(b.y + b.h / 2));
    ctx.strokeStyle = line; ctx.lineWidth = 2.4 / sc + 4; ctx.lineJoin = 'round'; strokeP(ctx, P(key, build));
    ctx.fillStyle = fill; fillP(ctx, P(key, build));
    if (key === 'ico.drum') {   // drumhead rim + zig-zag lacing + the two sticks
      ctx.strokeStyle = line; ctx.lineWidth = 3 / sc + 2; ctx.beginPath();
      ctx.moveTo(-DRX, DTOP); ctx.ellipse(0, DTOP, DRX, DRY, 0, Math.PI, 0, true);
      ctx.moveTo(-DRX, DTOP + 9); ctx.ellipse(0, DTOP + 9, DRX, DRY, 0, Math.PI, 0, true); ctx.moveTo(-DRX, DBOT - 8); ctx.ellipse(0, DBOT - 8, DRX, DRY, 0, Math.PI, 0, true);
      ctx.moveTo(-6, -16); ctx.lineTo(30, -46); ctx.moveTo(6, -16); ctx.lineTo(-30, -46); ctx.stroke();
      ctx.strokeStyle = fill; ctx.lineWidth = 3 / sc + 1; ctx.beginPath(); ctx.moveTo(-6, -16); ctx.lineTo(30, -46); ctx.moveTo(6, -16); ctx.lineTo(-30, -46); ctx.stroke();
    }
    if (key === 'ico.umbrella') {   // the canopy ribs + scallop edge, so it never reads as a plain dome
      ctx.strokeStyle = line; ctx.lineWidth = 2.6 / sc + 1.5; ctx.beginPath();
      [1, 2, 3].forEach(function (i) { ctx.moveTo(UAPEX[0], UAPEX[1] + 1); ctx.quadraticCurveTo(UTIP[i] * 0.55, -26, UTIP[i], -0.5); });
      ctx.stroke();
    }
    if (key === 'ico.kite') {   // the cross spars
      ctx.strokeStyle = line; ctx.lineWidth = 2.6 / sc + 1.5; ctx.beginPath();
      ctx.moveTo(0, -46); ctx.lineTo(0, 20); ctx.moveTo(-33, KY); ctx.lineTo(33, KY); ctx.stroke();
    }
    if (key === 'sil.ball') {   // the ball's two seams, so it never reads as a plain circle shape
      ctx.strokeStyle = line; ctx.lineWidth = 3.2 / sc + 1.5; ctx.beginPath();
      ctx.moveTo(-40, 3); ctx.bezierCurveTo(-18, -15, 20, -17, 40, -1); ctx.moveTo(-38, 21); ctx.bezierCurveTo(-18, 2, 20, 0, 39, 16); ctx.stroke();
    }
    ctx.restore();
  }
  // ================================================================= PAPER LANTERNS (design: w = 48; origin = the hang point)
  // a round Vietnamese-style paper lantern: a teal top cap, a round paper body with curved cream ribs, a caramel bottom cap and a
  // little tassel. Colour things: the paper IS the colour and glows from inside; others: warm cream paper.
  var LCY = 31.5, LRX = 22, LRY = 19.5;
  var lnBody = function (t) { ell(t, 0, LCY, LRX, LRY, 0); };
  var LANTERN = { paper: '#FFF1D2', core: '#FFFBEE', edge: '#F1D7A4', line: '#B08A52', rib: '#E4C48E',
    teal: '#7FA8A2', tealLine: '#4F7470', cap: '#B98A5E', capLine: '#7E5E3E', string: '#6E5238' };
  function lanternH(w) { return num(w, 48) * 1.25; }
  function drawLantern(ctx, thing, w, opt) {
    if (!ctx) return;
    w = num(w, 48); if (!(w > 0)) return;
    var o = opt || {}, a = o.alpha == null ? 1 : clamp01(num(o.alpha, 1)); if (a <= 0.001) return;
    var sw = Math.max(-1.4, Math.min(1.4, num(o.swing, 0))), glow = clamp01(o.glow), night = clamp01(o.night), t = num(o.t, 0) % 3600;
    var th = thing || { kind: 'obj', obj: 'ball', color: 'red' }, kk = kindOf(th);
    var c = (kk === 'obj' || kk === 'shape') ? pal(th.color) : null;
    var k = w / 48, L = c ? lineOf(c) : LANTERN.line;
    ctx.save(); ctx.globalAlpha *= a; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (sw) ctx.rotate(sw);
    ctx.scale(k, k);
    // the glow around it (always a little; more in winter and on the finale count pulse)
    var hA = Math.min(1, 0.22 + 0.36 * night + 0.65 * glow), hc = c ? mix(c.light, '#FFFFFF', 0.25) : '#FFE3A0';
    var R = 35 + 14 * glow + 5 * night, hg = ctx.createRadialGradient(0, LCY, 10, 0, LCY, R);
    hg.addColorStop(0, rgba(hc, hA)); hg.addColorStop(0.55, rgba(hc, hA * 0.38)); hg.addColorStop(1, rgba(hc, 0));
    ctx.fillStyle = hg; ctx.beginPath(); circ(ctx, 0, LCY, R); ctx.fill();
    // string
    ctx.strokeStyle = LANTERN.string; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 7); ctx.stroke();
    // tassel (behind the bottom cap): a bead and a few threads that swing a little
    var tw = Math.sin(t * 2.2 + sw * 3) * 1.4, tc = c ? c.dark : LANTERN.cap;
    ctx.strokeStyle = tc; ctx.lineWidth = 1.7;
    ctx.beginPath(); [-2.2, -0.7, 0.7, 2.2].forEach(function (dx) { ctx.moveTo(dx * 0.35, 56.5); ctx.quadraticCurveTo(dx * 0.8 + tw * 0.5, 58.5, dx * 1.15 + tw, 61.5); }); ctx.stroke();
    dot(ctx, tw * 0.15, 56, 2.2, LANTERN.teal); ctx.strokeStyle = LANTERN.tealLine; ctx.lineWidth = 1; ctx.beginPath(); circ(ctx, tw * 0.15, 56, 2.2); ctx.stroke();
    // bottom cap (caramel with a teal band)
    ctx.fillStyle = LANTERN.cap; ctx.beginPath(); rrect(ctx, -7.5, 49.2, 15, 5.4, 2.4); ctx.fill();
    ctx.fillStyle = LANTERN.teal; ctx.fillRect(-7.5, 51.4, 15, 1.4);
    ctx.strokeStyle = LANTERN.capLine; ctx.lineWidth = 1.5; ctx.beginPath(); rrect(ctx, -7.5, 49.2, 15, 5.4, 2.4); ctx.stroke();
    // the round paper body: glowing from inside
    var body = P('ln.body', lnBody);
    var inner = c ? mix(c.light, '#FFFFFF', 0.35 + 0.25 * night) : LANTERN.core, edge = c ? c.base : LANTERN.edge;
    var bg = ctx.createRadialGradient(-3, LCY - 2, 2, 0, LCY, LRX + 2);
    bg.addColorStop(0, inner); bg.addColorStop(0.42 - 0.1 * night, c ? mix(c.light, c.base, 0.45) : LANTERN.paper); bg.addColorStop(1, edge);
    ctx.fillStyle = bg; fillP(ctx, body);
    ctx.save(); clipP(ctx, body);
    // one-step shade (a darker crescent lower right), curved cream ribs, a soft highlight
    ctx.fillStyle = rgba(c ? c.dark : '#C9A060', 0.22); ctx.beginPath(); ell(ctx, 6, LCY + 6, LRX, LRY, 0); ell(ctx, 1, LCY + 1, LRX - 1, LRY - 1, 0); ctx.fill('evenodd');
    var rib = c ? rgba(mix(c.light, '#FFF6E0', 0.6), 0.85) : rgba(LANTERN.rib, 0.9);
    ctx.strokeStyle = rib; ctx.lineWidth = 1.3;
    [0.36, 0.72].forEach(function (f) { ctx.beginPath(); ell(ctx, 0, LCY, LRX * f, LRY, 0); ctx.stroke(); });
    ctx.beginPath(); ctx.moveTo(0, LCY - LRY); ctx.lineTo(0, LCY + LRY); ctx.stroke();
    ctx.strokeStyle = c ? rgba(c.dark, 0.3) : rgba('#B88A4C', 0.35); ctx.lineWidth = 1;   // a faint seam beside each rib
    [0.36, 0.72].forEach(function (f) { ctx.beginPath(); ell(ctx, 0.9, LCY, LRX * f, LRY, 0); ctx.stroke(); });
    oval(ctx, -11, LCY - 10, 4.6, 2.8, -0.6, 'rgba(255,255,255,0.6)');
    ctx.restore();
    ctx.strokeStyle = L; ctx.lineWidth = 2.6; strokeP(ctx, body);
    // top cap (dusty teal with a caramel rim) + the knot
    ctx.fillStyle = LANTERN.teal; ctx.beginPath(); rrect(ctx, -8, 8.4, 16, 5.6, 2.4); ctx.fill();
    ctx.fillStyle = LANTERN.cap; ctx.fillRect(-8, 12, 16, 1.4);
    ctx.strokeStyle = LANTERN.tealLine; ctx.lineWidth = 1.5; ctx.beginPath(); rrect(ctx, -8, 8.4, 16, 5.6, 2.4); ctx.stroke();
    dot(ctx, 0, 7.4, 2, LANTERN.cap); ctx.strokeStyle = LANTERN.capLine; ctx.lineWidth = 1; ctx.beginPath(); circ(ctx, 0, 7.4, 2); ctx.stroke();
    // the icon of the thing
    var isz = 24;
    ctx.save(); ctx.translate(0, LCY + 1.5);
    if (c) silhouette(ctx, th, isz, mix(c.light, '#FFFFFF', 0.7), rgba(c.dark, 0.95));
    else if (kk === 'dots') {
      var n = Math.max(1, Math.min(12, Math.round(num(th.n, 1))));
      signText(ctx, String(n), -isz * 0.2, 0, isz * 0.9, isz * 0.66, INK);
      carrot(ctx, isz * 0.44, 0.5, isz * 0.25);
    } else if (kk === 'tile') {
      signText(ctx, tileText(th), 0, 0, isz * 1.45, isz * 0.62, INK);
    } else {
      ctx.translate(0, isz * 0.55); drawThing(ctx, Object.assign({}, th, { big: true }), isz * 1.15, { shadow: false });
    }
    ctx.restore();
    ctx.restore();
  }

  // ================================================================= LANTERN CORD (from Bibo's balcony bracket)
  function drawVine(ctx, x, y0, y1, opt) {
    if (!ctx) return;
    x = num(x, 0); y0 = num(y0, 0); y1 = num(y1, y0 + 200);
    if (!(y1 > y0 + 8)) y1 = y0 + 8;
    var o = opt || {}, t = num(o.t, 0) % 3600, sw = num(o.sway, 0) % 3600, H = y1 - y0;
    var dx = function (y) { var f = (y - y0) / H; return 1.6 * f * Math.sin(t * 1.2 + sw + f * 2.6); };
    var n = Math.max(2, Math.ceil(H / 10)), pts = [];
    for (var i = 0; i <= n; i++) { var y = y0 + H * i / n; pts.push([x + dx(y), y]); }
    var path = function () { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (var j = 1; j < pts.length; j++) ctx.lineTo(pts[j][0], pts[j][1]); };
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // the little iron bracket it hangs from: a short arm with a scroll + a ring
    ctx.strokeStyle = '#5E4E40'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x - 15, y0 - 3); ctx.lineTo(x + 3, y0 - 3); ctx.stroke();
    ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 13, y0 - 3); ctx.quadraticCurveTo(x - 12, y0 + 6, x - 5, y0 + 2); ctx.quadraticCurveTo(x - 2, y0, x - 4.5, y0 - 1.5); ctx.stroke();
    ctx.strokeStyle = '#8A7666'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - 14, y0 - 3.6); ctx.lineTo(x + 2, y0 - 3.6); ctx.stroke();
    // the cord: thin dark caramel
    path(); ctx.strokeStyle = '#4E3A28'; ctx.lineWidth = 3; ctx.stroke();
    path(); ctx.strokeStyle = '#8A6644'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.strokeStyle = '#5E4E40'; ctx.lineWidth = 1.8; ctx.beginPath(); circ(ctx, x, y0 + 0.5, 2.6); ctx.stroke();
    // tiny warm bulbs along it (most sit between the lanterns; the lanterns hide the rest)
    var bi = 0;
    for (var by = y0 + 13; by < y1 - 3; by += 14) {
      var bx = x + dx(by), tw = 0.8 + 0.2 * Math.sin(t * 2.6 + bi * 1.7), side = bi % 2 ? 1 : -1;
      var px = bx + side * 2.6, py = by + 3.6;
      ctx.strokeStyle = '#4E3A28'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(px, py - 1.6); ctx.stroke();
      ctx.fillStyle = 'rgba(255,232,176,' + (0.38 * tw).toFixed(3) + ')'; ctx.beginPath(); circ(ctx, px, py, 5.4); ctx.fill();
      dot(ctx, px, py - 2, 1.3, '#8A7A66');
      dot(ctx, px, py, 2.4, '#FFE8B0'); dot(ctx, px - 0.6, py - 0.6, 0.9, '#FFFFFF');
      bi++;
    }
    // the end: a small bead + a short tassel
    var ex = pts[pts.length - 1][0];
    ctx.strokeStyle = '#8A6644'; ctx.lineWidth = 1.4; ctx.beginPath();
    [-1.6, 0, 1.6].forEach(function (d) { ctx.moveTo(ex, y1 + 3); ctx.lineTo(ex + d * 1.4, y1 + 10); }); ctx.stroke();
    dot(ctx, ex, y1 + 2, 3, '#7FA8A2'); ctx.strokeStyle = '#4F7470'; ctx.lineWidth = 1.2; ctx.beginPath(); circ(ctx, ex, y1 + 2, 3); ctx.stroke();
    ctx.restore();
  }

  // ================================================================= ROOF SLAB (the launch platform on Bibo's building)
  var SLAB = { top: '#CFC6B8', topHi: '#DDD6CA', topSh: '#BCB2A3', face: '#E9DCC8', faceSh: '#CDBFA9', trim: '#B88A78', trimLine: '#7E5A4E', line: '#8A7C68' };
  function drawPlatform(ctx, x0, x1, y, opt) {
    if (!ctx) return;
    x0 = num(x0, 0); x1 = num(x1, x0 + 200); y = num(y, 0);
    if (x1 < x0) { var sx = x0; x0 = x1; x1 = sx; }
    if (x1 - x0 < 40) x1 = x0 + 40;
    var o = opt || {}, glow = clamp01(o.glow), px = o.padX != null && isFinite(+o.padX) ? +o.padX : (x0 + x1) / 2, t = num(o.t, 0) % 3600;
    px = Math.max(x0 + 20, Math.min(x1 - 20, px));
    var w = x1 - x0, yt = y - 6, yf = y + 3, yb = y + 17;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = 'rgba(40,40,30,0.2)'; ctx.fillRect(x0 + 4, yb, w - 8, 4);   // soft shadow under the cornice
    // front face: cream plaster cornice with a muted brick trim band
    ctx.fillStyle = SLAB.face; ctx.beginPath(); rrect(ctx, x0, yt, w, yb - yt, 4); ctx.fill();
    ctx.fillStyle = SLAB.faceSh; ctx.fillRect(x0 + 2, yb - 4.5, w - 4, 3.5);
    ctx.fillStyle = SLAB.trim; ctx.fillRect(x0 + 1, yf + 4.5, w - 2, 4);
    ctx.strokeStyle = rgba(SLAB.trimLine, 0.7); ctx.lineWidth = 1; ctx.beginPath();
    ctx.moveTo(x0 + 1, yf + 4.5); ctx.lineTo(x1 - 1, yf + 4.5); ctx.moveTo(x0 + 1, yf + 8.5); ctx.lineTo(x1 - 1, yf + 8.5);
    for (var bx = x0 + 9; bx < x1 - 4; bx += 12) { ctx.moveTo(bx, yf + 4.6); ctx.lineTo(bx, yf + 8.4); }
    ctx.stroke();
    // the flat roof top
    ctx.fillStyle = SLAB.top; ctx.fillRect(x0 + 2, yt + 1, w - 4, yf - yt - 1);
    ctx.fillStyle = SLAB.topSh; ctx.fillRect(x0 + 2, yf - 2, w - 4, 2);
    ctx.fillStyle = rgba(SLAB.topHi, 0.9); ctx.fillRect(x0 + 6, yt + 1.5, w - 12, 1.8);
    ctx.strokeStyle = rgba(SLAB.line, 0.7); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x0 + 2, yf); ctx.lineTo(x1 - 2, yf); ctx.stroke();
    ctx.strokeStyle = SLAB.line; ctx.lineWidth = 2.2; ctx.beginPath(); rrect(ctx, x0, yt, w, yb - yt, 4); ctx.stroke();
    // the round painted launch ring under the pad (cream disc, dusty teal rings + ticks)
    var rx = 34, ry = 6.4, cy = y - 1.5;
    if (glow > 0.01) {
      ctx.save(); ctx.translate(px, cy); ctx.scale(1, 0.3);
      var gg = ctx.createRadialGradient(0, 0, 8, 0, 0, 70);
      gg.addColorStop(0, 'rgba(255,226,140,' + (0.75 * glow).toFixed(3) + ')'); gg.addColorStop(1, 'rgba(255,210,100,0)');
      ctx.fillStyle = gg; ctx.beginPath(); circ(ctx, 0, 0, 70); ctx.fill();
      ctx.restore();
    }
    oval(ctx, px, cy, rx, ry, 0, '#F3E8D2');
    ctx.strokeStyle = '#7FA8A2'; ctx.lineWidth = 2.6; ctx.beginPath(); ell(ctx, px, cy, rx - 1.5, ry - 0.6, 0); ctx.stroke();
    ctx.lineWidth = 1.4; ctx.beginPath(); ell(ctx, px, cy, rx * 0.55, ry * 0.55, 0); ctx.stroke();
    ctx.lineWidth = 1.8; ctx.beginPath();
    for (var q = 0; q < 8; q++) {
      var a = q / 8 * TAU + 0.2;
      ctx.moveTo(px + Math.cos(a) * rx * 0.66, cy + Math.sin(a) * ry * 0.66); ctx.lineTo(px + Math.cos(a) * rx * 0.86, cy + Math.sin(a) * ry * 0.86);
    }
    ctx.stroke();
    ctx.strokeStyle = '#9C8763'; ctx.lineWidth = 1.2; ctx.beginPath(); ell(ctx, px, cy, rx, ry, 0); ctx.stroke();
    if (glow > 0.01) {
      ctx.strokeStyle = 'rgba(255,230,130,' + (0.95 * glow).toFixed(3) + ')'; ctx.lineWidth = 3;
      if (ctx.setLineDash) { ctx.setLineDash([6, 5]); ctx.lineDashOffset = -t * 14; }
      ctx.beginPath(); ell(ctx, px, cy, rx + 8, ry + 3, 0); ctx.stroke();
      if (ctx.setLineDash) ctx.setLineDash([]);
    }
    ctx.restore();
  }

  // ================================================================= TRAIL (dotted warm sparkle path) + AIM CURVE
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
  /** resample a polyline into dots every TRAIL_STEP px → { d: [[x, y, s]…], L } (memoised per array + its ends / length) */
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
  function pointAt(T, s) {   // a point at arc length s along the cleaned polyline
    var P2 = T.P, acc = 0;
    for (var i = 1; i < P2.length; i++) {
      var seg = Math.hypot(P2[i][0] - P2[i - 1][0], P2[i][1] - P2[i - 1][1]);
      if (acc + seg >= s && seg > 0) { var u = (s - acc) / seg; return [P2[i - 1][0] + (P2[i][0] - P2[i - 1][0]) * u, P2[i - 1][1] + (P2[i][1] - P2[i - 1][1]) * u]; }
      acc += seg;
    }
    return P2[P2.length - 1];
  }
  var glowSprites = {};
  /** a cached soft glow dot (64 px canvas): 'dot' warm, 'lit' brighter white-gold, 'fly' warm cream sparkle, 'snow' pale blue */
  function glowSprite(kind) {
    if (glowSprites[kind] !== undefined) return glowSprites[kind];
    var c = null;
    if (canDOM()) {
      try {
        c = makeCanvas(64, 64); var g = c.getContext('2d');
        if (!g) c = null;
        else {
          var S = {
            dot: [[0, 'rgba(255,250,228,1)'], [0.17, 'rgba(255,228,150,1)'], [0.27, 'rgba(240,170,60,0.95)'], [0.33, 'rgba(250,196,96,0.5)'], [0.6, 'rgba(255,204,110,0.16)'], [1, 'rgba(255,200,100,0)']],
            lit: [[0, 'rgba(255,255,255,1)'], [0.2, 'rgba(255,248,210,1)'], [0.3, 'rgba(250,200,90,0.95)'], [0.4, 'rgba(255,220,130,0.55)'], [0.7, 'rgba(255,210,110,0.18)'], [1, 'rgba(255,200,100,0)']],
            fly: [[0, 'rgba(255,255,244,1)'], [0.18, 'rgba(255,240,196,1)'], [0.3, 'rgba(255,222,150,0.6)'], [0.6, 'rgba(255,212,130,0.18)'], [1, 'rgba(255,206,120,0)']],
            snow: [[0, 'rgba(247,251,255,0.95)'], [0.3, 'rgba(207,227,245,0.7)'], [0.62, 'rgba(207,227,245,0.24)'], [1, 'rgba(207,227,245,0)']]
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
    ctx.globalAlpha = a;
    if (sp) { ctx.drawImage(sp, x - R, y - R, R * 2, R * 2); return; }
    if (kind === 'snow') { ctx.globalAlpha = a * 0.35; dot(ctx, x, y, R * 0.7, SNOW.glow); ctx.globalAlpha = a; return; }
    ctx.globalAlpha = a * 0.3; dot(ctx, x, y, R * 0.6, kind === 'fly' ? '#FFE3A6' : '#FFD27A');
    ctx.globalAlpha = a; dot(ctx, x, y, r, kind === 'fly' ? '#FFE8B0' : '#F0AA3C'); dot(ctx, x, y, r * 0.62, kind === 'lit' ? '#FFFFFF' : '#FFF4D0');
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
      var r = (on ? 3.6 : 2.9) * (1 + 0.2 * night) * (0.92 + 0.08 * tw);
      glowDot(ctx, p[0], p[1], r, base * a * (on ? 1 : 0.78 + 0.15 * night) * (0.8 + 0.2 * tw), on ? 'lit' : 'dot');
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
  function drawAim(ctx, pts, opt) {
    if (!ctx || !pts) return;
    var o = opt || {}, a = o.alpha == null ? 1 : clamp01(num(o.alpha, 1)), t = num(o.t, 0) % 3600; if (a <= 0.001) return;
    var P2 = cleanPts(pts), n = P2.length; if (n < 2) return;
    var cum = [0];
    for (var i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(P2[i][0] - P2[i - 1][0], P2[i][1] - P2[i - 1][1]));
    var L = cum[n - 1] || 1, CH = 4, base = ctx.globalAlpha, ph = (t * 40) % 22;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (var pass = 0; pass < 2; pass++) {
      for (var s = 0; s < n - 1; s += CH) {
        var e = Math.min(n - 1, s + CH), f = cum[s] / L;
        ctx.globalAlpha = base * a * (1 - 0.72 * f);
        if (ctx.setLineDash) { ctx.setLineDash([12, 10]); ctx.lineDashOffset = cum[s] - ph; }
        ctx.beginPath();
        var ox = pass ? 0 : 1.5, oy = pass ? 0 : 2.5;
        ctx.moveTo(P2[s][0] + ox, P2[s][1] + oy);
        for (var j = s + 1; j <= e; j++) ctx.lineTo(P2[j][0] + ox, P2[j][1] + oy);
        ctx.strokeStyle = pass ? '#FFFFFF' : 'rgba(30,40,60,0.3)'; ctx.lineWidth = pass ? 4.4 : 6.5;
        ctx.stroke();
      }
    }
    if (ctx.setLineDash) ctx.setLineDash([]);
    var q = P2[n - 1];
    ctx.globalAlpha = base * a * 0.55;
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2.6; ctx.beginPath(); circ(ctx, q[0], q[1], 8 + 1.5 * Math.sin(t * 6)); ctx.stroke();
    dot(ctx, q[0], q[1], 3, '#FFFFFF');
    ctx.restore();
  }

  // ================================================================= EXHAUST PUFFS + SPARKLES + SNOWFLAKES
  function drawPuff(ctx, x, y, r, a, kind) {
    if (!ctx) return;
    a = a == null ? 1 : clamp01(num(a, 1)); r = num(r, 6); if (a <= 0.001 || !(r > 0)) return;
    x = num(x, 0); y = num(y, 0);
    ctx.save(); ctx.globalAlpha *= a;
    if (kind === 'spark') {
      dot(ctx, x, y, r * 1.2, 'rgba(255,232,176,0.35)');
      sparkle(ctx, x, y, r, '#FFE8B0'); sparkle(ctx, x, y, r * 0.5, '#FFFFFF');
    } else {
      dot(ctx, x + r * 0.14, y + r * 0.16, r, '#EADCC2');
      dot(ctx, x - r * 0.06, y - r * 0.07, r * 0.9, '#FFF6E6');
      dot(ctx, x - r * 0.36, y - r * 0.38, r * 0.27, 'rgba(255,255,255,0.9)');
      ctx.strokeStyle = 'rgba(196,176,146,0.55)'; ctx.lineWidth = Math.max(0.8, r * 0.09);
      ctx.beginPath(); circ(ctx, x + r * 0.05, y + r * 0.05, r * 1.02); ctx.stroke();
    }
    ctx.restore();
  }
  /** a warm glowing sparkle dot (trail / stones / finale burst): soft cream-gold glow, a round core, a tiny 4-point twinkle */
  function drawFirefly(ctx, x, y, r, a) {
    if (!ctx) return;
    a = a == null ? 1 : clamp01(num(a, 1)); r = num(r, 4); if (a <= 0.001 || !(r > 0)) return;
    x = num(x, 0); y = num(y, 0);
    var base = ctx.globalAlpha;
    ctx.save();
    glowDot(ctx, x, y, r, base * a, 'fly');
    ctx.globalAlpha = base * a;
    sparkle(ctx, x, y, r * 1.9, 'rgba(255,246,214,0.9)');
    dot(ctx, x, y, r * 0.66, '#FFE8B0'); dot(ctx, x - r * 0.16, y - r * 0.16, r * 0.34, '#FFFFFF');
    ctx.restore();
  }
  /** a soft six-armed snowflake (the winter snowflake surprise): cream-white #F7FBFF arms with little side branches over a pale
   *  blue glow #CFE3F5 and a faint blue under-stroke so it reads on the pale winter sky. r = arm length, a = alpha, rot (rad) */
  function drawSnowflake(ctx, x, y, r, a, rot) {
    if (!ctx) return;
    a = a == null ? 1 : clamp01(num(a, 1)); r = num(r, 8); if (a <= 0.001 || !(r > 0)) return;
    x = num(x, 0); y = num(y, 0); rot = num(rot, 0) % TAU;
    var base = ctx.globalAlpha;
    ctx.save();
    glowDot(ctx, x, y, r * 0.9, base * a, 'snow');
    ctx.globalAlpha = base * a;
    ctx.translate(x, y); if (rot) ctx.rotate(rot);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var arms = function () {
      ctx.beginPath();
      for (var i = 0; i < 6; i++) {
        var an = i * TAU / 6, c = Math.cos(an), s = Math.sin(an), px = -s, py = c;
        ctx.moveTo(0, 0); ctx.lineTo(c * r, s * r);
        [[0.5, 0.3], [0.76, 0.22]].forEach(function (b) {
          var bx = c * r * b[0], by = s * r * b[0], L = r * b[1];
          ctx.moveTo(bx, by); ctx.lineTo(bx + (c * 0.6 + px * 0.8) * L, by + (s * 0.6 + py * 0.8) * L);
          ctx.moveTo(bx, by); ctx.lineTo(bx + (c * 0.6 - px * 0.8) * L, by + (s * 0.6 - py * 0.8) * L);
        });
      }
    };
    var lw = Math.max(1, r * 0.17);
    arms(); ctx.strokeStyle = rgba(SNOW.line, 0.75); ctx.lineWidth = lw + Math.max(1.2, r * 0.1); ctx.stroke();
    arms(); ctx.strokeStyle = SNOW.base; ctx.lineWidth = lw; ctx.stroke();
    for (var j = 0; j < 6; j++) { var aj = j * TAU / 6; dot(ctx, Math.cos(aj) * r, Math.sin(aj) * r, lw * 0.75, SNOW.base); }
    dot(ctx, 0, 0, r * 0.26, SNOW.line); dot(ctx, 0, 0, r * 0.2, SNOW.base); dot(ctx, -r * 0.06, -r * 0.06, r * 0.08, '#FFFFFF');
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
      var two = n > 5;
      signText(ctx, String(n), 0, dots ? (two ? -20 : -15) : 0, 70, dots ? (two ? 30 : 34) : 54, INK);
      if (dots) {   // carrots big enough to count on a phone: one row up to 5, then two rows
        var rows = n <= 5 ? [n] : n <= 10 ? [5, n - 5] : [6, n - 6], wide = n > 10, dr = wide ? 7 : two ? 8 : 8.6, sp = wide ? 13.8 : 16.4;
        rows.forEach(function (cnt, ri) {
          for (var i = 0; i < cnt; i++) {
            var dx = (i - (cnt - 1) / 2) * sp, dy = rows.length === 1 ? 24 : 11 + ri * (wide ? 18 : 19);
            carrot(ctx, dx, dy, dr);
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
    // cuff: Bibo's cream helmet band
    ctx.fillStyle = '#EFE4CF'; ctx.strokeStyle = '#9C8A6C'; ctx.lineWidth = s * 0.03;
    ctx.beginPath(); rrect(ctx, -s * 0.25, s * 0.76, s * 0.46, s * 0.14, s * 0.06); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(127,168,162,0.95)';
    [-0.15, -0.03, 0.09].forEach(function (dx) { ctx.beginPath(); circ(ctx, s * dx, s * 0.83, s * 0.018); ctx.fill(); });
    ctx.restore();
  }

  function clearCache() { pcache = {}; pN = 0; bcache = {}; lcache = {}; scache = {}; sN = 0; lineMemo = {}; glowSprites = {}; if (typeof WeakMap !== 'undefined') tmemo = new WeakMap(); }

  BC.IsleArt = {
    drawIsle: drawIsle, drawThing: drawThing, drawLantern: drawLantern, drawVine: drawVine, drawPlatform: drawPlatform,
    drawTrail: drawTrail, drawAim: drawAim, drawPuff: drawPuff, drawFirefly: drawFirefly, drawSnowflake: drawSnowflake, drawHomeBadge: drawHomeBadge,
    drawIcon: drawIcon, drawHintHand: drawHintHand,
    dotLayout: function (n, numeral) { return dotLayout(n, numeral); }, thingTop: thingTop, lanternH: lanternH, isleBox: isleBox,
    padRx: padRx, padRy: padRy, variant: isleVariant, trailLength: function (pts) { return trailDots(pts).L; },
    pal: function (n) { return pal(n) || null; }, lineOf: function (c) { var p = typeof c === 'string' ? pal(c) : c; return p ? lineOf(p) : null; },
    contrast: contrast, PALETTE: FALLBACK, PAD: PAD, ISLE: ISLE, GOLD: GOLD, SIGN: SIGN, COCO: COCO, SNOW: SNOW, FONT: FONT, INK: INK,
    OBJS: OBJS, SHAPES: SHAPES, ANIMALS: ANIMALS, HOMES: HOMES, KINDS: KINDS, SMALL: SMALL,
    thingKey: thingKey, clearCache: clearCache, stats: stats
  };
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
