/* Mika's Garden Rocket — KG.IsleArt (character artist B), DESIGN §00 (GARDEN DELTA) / §3 / §4.3. Pure canvas code, node-safe at load.
 *
 *   drawIsle(ctx, S, opt)              a GIANT GARDEN FLOWER seen from slightly above. ORIGIN = the centre of its honey-cream centre
 *                                      DISC (#F2E3B8, the landing pad: padRx = 0.46·S, padRy = 0.155·S; landPt ±0.42·S lies on it;
 *                                      things stand on the origin; this function never moves the origin). 10–14 pale petals (per-
 *                                      seed tint blush / butter / lilac-grey) reach ±0.78·S: back ones peek above the disc, front ones
 *                                      hang below it; sage sepals under the head; a springy sage stem with 1–2 leaves goes DOWN
 *                                      opt.stem px (pre-scale; default 0.55·S). opt = { seed, stem (px), fold 0..1 (petals lift about
 *                                      their base, the front ones last; past 0.55 the head closes into a bud; default = stone·0.55),
 *                                      wet 0..1 (glossy rain drops on the petals), rise 0..1 (< 1: the stem wiggles as it grows), dip
 *                                      (px, + = pushed down: the stem buckles + a tiny squash), wob −1..1 (the head tilts ±0.14 rad,
 *                                      the stem top swings), sway (stem bend phase, rad), gold 0..1, glow 0..1 (warm hint pulse
 *                                      #F4D27A), active 0..1 (dashed white ring on the disc), night 0..1 (the WINTER amount: petals a
 *                                      touch cooler; ≥ 0.9 → snow), snow 0..1 (soft snow caps on the back petals + the disc's back rim),
 *                                      stone 0..1 (visited: a half-closed golden bud, glow + 2 warm sparkles, the disc full size as the
 *                                      rocket's seat), alpha 0..1, t (s: dash / sparkle animation) }
 *   drawThing(ctx, thing, size, opt)   size = box height in px (itemH); ORIGIN = BOTTOM-CENTRE (stands on the isle top centre).
 *                                      opt = { glow 0..1, wiggle −1..1 (no-no rock ±0.3 rad), rot, alpha, count (dots: the
 *                                      first `count` strawberries ringed while counted aloud), shadow (default true), numeral,
 *                                      halo 0..1 (cream lift), night 0..1 (> 0.5: purple / blue things get a cream halo + a
 *                                      light glow outline), direct (skip the bitmap cache) }
 *       thing = { kind 'obj'|'shape'|'dots'|'tile'|'animal', color?, obj? (alias obc), shape?, n?, numeral?, animal?, text?, big? }
 *       obj ∈ flower | umbrella | ball | can (watering can) | boot (rain boot);  dots = STRAWBERRIES on a wooden plant label;
 *       tile = the plant label with text;  big:false → drawn at size × 0.6
 *   drawLantern(ctx, thing, w, opt)    a small glass JAM-JAR lantern, ORIGIN = its hang point (top of the twine handle), w wide,
 *                                      lanternH(w) = 1.25·w tall; cream cloth lid tied with twine; colour things: the jar glows
 *                                      that colour; others: a warm glow; a small icon of the thing inside. opt { swing, glow, night, t, alpha }
 *   drawVine(ctx, x, y0, y1, opt)      the jar string from the pergola arm: twine with tiny sage leaves and a few fairy bulbs
 *                                      (sways ≤ 1.6 px so hung jars stay attached); opt { t, sway }
 *   drawPlatform(ctx, x0, x1, y, opt)  Mika's round wooden deck on top of the tree stump; y = the deck top (the rocket's nozzle stands
 *                                      on it); planks #C9A577 / #86653F, a painted cream launch ring at opt.padX; opt { glow, padX, t }
 *   drawTrail(ctx, pts, opt)           dotted warm sparkle path along pts [{x,y}|[x,y]…], a dot every 22 px; opt { alpha, lit 0..1
 *                                      (finale: the part up to lit·length glows brighter + a spark head), t, night 0..1 }.
 *                                      Dots are one cached glow sprite (no per-dot gradients); resampling memoised per array.
 *   drawAim(ctx, pts, opt)             dashed white aim curve with a soft shadow, fading towards its end; opt { t, alpha }
 *   drawPuff(ctx, x, y, r, a, kind)    'puff' (soft cream cloud ball, radius r) | 'spark' (tiny warm 4-point sparkle) |
 *                                      'drop' (a tiny water droplet #CFE6EE from the watering-can rocket's rose)
 *   drawFirefly(ctx, x, y, r, a)       a warm glowing sparkle dot (trail / stones / finale); r = core radius (glow ≈ 3.2·r)
 *   drawSnowflake(ctx, x, y, r, a, rot) a soft six-armed cream-white snowflake #F7FBFF with a pale blue glow #CFE3F5; r = arm
 *                                      length, a alpha 0..1, rot (rad) — the winter snowflake surprise
 *   drawHomeBadge(ctx, home, r, opt)   farm|sea|ice|jungle|savanna; opt { a, pop }       (centred)
 *   drawIcon(ctx, choice, size)        centred in a size × size box: any thing, {kind:'color', color}, {kind:'number', n}
 *                                      (numeral + strawberries), {kind:'home', home}, {kind:'size', big, thing?}, {kind:'letter', text}
 *   drawHintHand(ctx, x, y, press, alpha, size?)  fingertip at (x, y), points UP-LEFT
 *   dotLayout(n, numeral) → { n, rs, pts } strawberry centres in the 100-unit thing box (origin bottom-centre, y up negative)
 *   thingTop(thing, size), lanternH(w), isleBox(S) → {x0, y0, x1, y1} (the flower head WITHOUT its stem, relative to the origin:
 *   ±0.82·S, −0.52·S..+0.45·S), padRx(S), padRy(S) (the disc half-axes), petalCount(seed), STONE_FOLD (0.55)
 *   Helpers: pal, lineOf, contrast, PALETTE, PAD (disc), ISLE (flower), GOLD, SIGN, STAKE, COCO (strawberry colours), JAR, DECK, OBJS, SHAPES, ANIMALS, HOMES, KINDS,
 *            SMALL, SNOW, thingKey, variant, clearCache, stats
 *
 * Things are designed in a 100-unit box (x −50..50, y −50..50) and shifted so their foot sits on the origin. Paths are cached
 * as Path2D. With a canvas factory (document or OffscreenCanvas) every thing is rasterised once per thing + device-px bucket
 * (×1.1 steps) and every flower head once per (variant 0..3, fold bucket 1/16, night bucket, snow bucket, gold, device-px bucket)
 * in its own ≤ 48-entry FIFO; the stem (+ leaves) is two vector strokes per frame so its length can vary; dip / wob are
 * transforms; wet / gold / glow / active / stone sparkles are cheap vector overlays. Without a
 * canvas factory everything is drawn as vectors (unit tests in node).
 */
(function (G) {
  'use strict';
  var KG = G.KG = G.KG || {};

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
  // the giant flower's honey-cream centre disc = the landing pad (DESIGN §00): things stand on it, outlines are tuned ≥ 3:1 against it
  var PAD = { top: '#F2E3B8', ring: '#D9C58E', line: '#A98F5A', shade: '#E8D49F', side: '#DCC383', hl: '#FBF2D6' };
  // the giant garden flower (DESIGN §00): pale petals (per-seed tint), sage sepals + a springy sage stem with leaves
  var ISLE = { petal: '#FBF5EA', petalLine: '#C9B89A', blush: '#F6E2D8', butter: '#F8EFD0', lilac: '#ECE6EE', vein: '#E2D2BA',
    sepal: '#8FAE78', sepalDk: '#7A9A66', sepalLine: '#5E7A52', stem: '#8FAE78', stemHi: '#B4CC9F', stemLine: '#5E7A52',
    leaf: '#93B27C', leafDk: '#7E9E6A', drop: '#D6ECF3', dropLine: '#86A9B8', rim: '#CFE0F2',
    goldPetal: '#F7E2A0', goldLine: '#C9A050', ivy: '#8FAE78', ivyLine: '#56704A', bulb: '#FFE8B0', bulbCap: '#8A7A66' };
  var SNOW = { base: '#F7FBFF', shade: '#D9E6F2', line: '#7F9BB8', glow: '#B9D3EE' };   // line + glow deepened so the flakes read on the pale winter sky (visual QA P2-7)
  var GOLD = '#F4D27A';
  var SIGN = { base: '#F3E6CC', dark: '#D9C29A', light: '#FFF8E8', line: '#9C7A5A' };
  var STAKE = { base: '#E6D3AC', dark: '#CDB68A', light: '#F6EBD2', line: '#9C7A5A' };   // the plant label's pointed wooden stake
  var COCO = { base: '#D9534F', dark: '#B9403D', light: '#F08A80', line: '#A33A36', seed: '#FBEFCF', leaf: '#8FAE78', leafDk: '#76965F', leafLine: '#56704A' };   // strawberries
  var SAGE = { base: '#8FB47A', dark: '#6A9058', light: '#C4DDB4', line: '#4F6E43' };
  var CREAM = { base: '#F6EEDC', dark: '#E2D4B6', light: '#FFFFFF', line: '#9C8763' };
  var INK = '#3A3640';
  var OBJS = ['flower', 'umbrella', 'ball', 'can', 'boot'];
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
    var P = KG.PALETTE, c = P && P[name] && okHex(P[name].base) && okHex(P[name].dark) && okHex(P[name].light) ? P[name] : FALLBACK[name];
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
  // ---- can: a small watering can — barrel body in the colour (light rim band, a rib, a highlight), an arched top handle + a back
  //      grip in the colour, a long spout rising to the right ending in a round cream sprinkler ROSE with little holes
  var cnBody = function (t) { rpoly(t, [[-33, -12], [11, -12], [14, 45], [-36, 45]], [6, 6, 8, 8]); };
  var cnTop = function (t) { ell(t, -11, -12, 21.5, 5.4, 0); };
  var cnSpout = function (t) { rpoly(t, [[9, 35], [9, 19], [35, -15], [41, -9.5]], [2, 2, 2.4, 2.4]); };
  var cnHandle = function (t) {   // the arched carry handle over the top (a ring shape, ≈ 7 thick)
    t.moveTo(-28, -11); t.bezierCurveTo(-28, -45, 7, -45, 7, -11);
    t.lineTo(0, -11); t.bezierCurveTo(0, -35, -21, -35, -21, -11); t.closePath();
  };
  var cnGrip = function (t) {     // the back pouring grip
    t.moveTo(-33, -3); t.bezierCurveTo(-50, -3, -50, 31, -35, 31);
    t.lineTo(-35.4, 24.5); t.bezierCurveTo(-43, 24.5, -43, 3.5, -33.4, 3.5); t.closePath();
  };
  var cnRose = function (t) { ell(t, 42.5, -17.5, 5.2, 10.2, 0.78); };
  var cnNeck = function (t) { rpoly(t, [[34.5, -14.5], [39.5, -20], [44, -15.5], [38.5, -10]], 1.2); };
  OBJ.can = {
    sil: function (t) { cnBody(t); cnSpout(t); cnHandle(t); cnGrip(t); cnRose(t); },
    icon: function (t) { cnBody(t); cnSpout(t); cnHandle(t); cnGrip(t); cnRose(t); },
    draw: function (ctx, c) {
      var L = lineOf(c);
      cel(ctx, 'cn.grip', cnGrip, c, { s: 2, hl: false, lw: 2.8 });
      cel(ctx, 'cn.handle', cnHandle, c, { s: 2.2, hl: [-19, -35, 5, 1.8, -0.35], lw: 2.8 });
      cel(ctx, 'cn.spout', cnSpout, c, { s: 2.4, hl: false, lw: 2.8,
        inner: function (x) { x.strokeStyle = rgba(mix(c.light, '#FFFFFF', 0.4), 0.8); x.lineWidth = 1.6; x.beginPath(); x.moveTo(12, 24); x.lineTo(34, -12.5); x.stroke(); } });
      cel(ctx, 'cn.body', cnBody, c, {
        s: 6, hl: false,
        inner: function (x) {
          x.fillStyle = mix(c.base, c.light, 0.55); x.fillRect(-40, -12, 60, 8);                 // the light rim band
          x.strokeStyle = rgba(c.dark, 0.55); x.lineWidth = 2;
          x.beginPath(); x.moveTo(-40, -4); x.lineTo(20, -4); x.moveTo(-40, 33); x.lineTo(20, 33); x.stroke();   // rolled ribs
          oval(x, -24, 14, 3.6, 13, 0.05, 'rgba(255,255,255,0.7)');
          dot(x, -23, -6 + 30, 1.8, 'rgba(255,255,255,0.6)');
        }
      });
      // the opening on top (a darker inside with a lit rim)
      ctx.fillStyle = mix(c.dark, '#2A2220', 0.2); fillP(ctx, P('cn.top', cnTop));
      oval(ctx, -11, -10.6, 17, 2.6, 0, rgba(c.dark, 0.9));
      ctx.strokeStyle = L; ctx.lineWidth = 2.6; strokeP(ctx, P('cn.top', cnTop));
      ctx.strokeStyle = rgba(mix(c.light, '#FFFFFF', 0.5), 0.85); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.ellipse(-11, -12, 19.5, 4, 0, Math.PI * 1.05, Math.PI * 1.7, false); ctx.stroke();
      // the cream sprinkler rose: a short neck + the round face with a ring of holes
      cel(ctx, 'cn.neck', cnNeck, STEM, { s: 1.2, line: STEM.line, lw: 2.2, hl: false });
      cel(ctx, 'cn.rose', cnRose, STEM, { s: 1.8, line: STEM.line, lw: 2.4, hl: false,
        inner: function (x) {
          var ca = Math.cos(0.78), sa = Math.sin(0.78);
          [[0, 0], [0, -5.5], [0, 5.5], [-2.4, -2.8], [-2.4, 2.8], [2.4, -2.8], [2.4, 2.8]].forEach(function (p) {
            dot(x, 42.5 + p[0] * ca - p[1] * sa, -17.5 + p[0] * sa + p[1] * ca, 0.95, '#9C7A5A');
          });
        } });
    }
  };
  // ---- boot: a rain boot / welly facing right — shaft + foot in the colour, a cream top band, a thick cream sole with treads
  var BX = -7;
  var btBody = function (t) {
    t.moveTo(BX - 24, -36); t.lineTo(BX - 25, 30); t.quadraticCurveTo(BX - 25, 38, BX - 17, 38);
    t.lineTo(BX + 32, 38); t.bezierCurveTo(BX + 45, 38, BX + 45, 19, BX + 31, 16);
    t.bezierCurveTo(BX + 21, 13.5, BX + 13, 9, BX + 11, 0); t.lineTo(BX + 10, -36); t.closePath();
  };
  var btBand = function (t) { rrect(t, BX - 27.5, -46, 40.5, 12, 5); };
  var btSole = function (t) {
    t.moveTo(BX - 28, 35); t.lineTo(BX + 33, 35); t.bezierCurveTo(BX + 44, 35, BX + 47, 39, BX + 45, 43);
    t.quadraticCurveTo(BX + 44, 46, BX + 39, 46); t.lineTo(BX - 24, 46); t.quadraticCurveTo(BX - 28.5, 46, BX - 28.5, 41.5); t.closePath();
  };
  OBJ.boot = {
    sil: function (t) { btBody(t); btBand(t); btSole(t); },
    icon: function (t) { btBody(t); btBand(t); btSole(t); },
    draw: function (ctx, c) {
      cel(ctx, 'bt.body', btBody, c, {
        s: 6, hl: false,
        inner: function (x) {
          oval(x, BX - 15, -6, 3.6, 17, 0, 'rgba(255,255,255,0.72)');
          dot(x, BX - 15, 17, 2, 'rgba(255,255,255,0.6)');
          oval(x, BX + 26, 24, 6, 2.6, -0.35, rgba(mix(c.light, '#FFFFFF', 0.4), 0.8));     // toe shine
          x.strokeStyle = rgba(c.dark, 0.5); x.lineWidth = 1.8;                               // the ankle crease
          x.beginPath(); x.moveTo(BX + 9, 6); x.quadraticCurveTo(BX + 3, 14, BX + 5, 24); x.stroke();
        }
      });
      cel(ctx, 'bt.sole', btSole, STEM, { s: 2, line: STEM.line, lw: 2.6, hl: false,
        inner: function (x) {
          x.strokeStyle = rgba('#9C7A5A', 0.7); x.lineWidth = 1.6; x.beginPath();
          for (var i = 0; i < 8; i++) { var tx = BX - 23 + i * 8.6; x.moveTo(tx, 46); x.lineTo(tx + 2.6, 42.5); }
          x.stroke();
        } });
      cel(ctx, 'bt.band', btBand, STEM, { s: 1.8, line: STEM.line, lw: 2.6, hl: [BX - 17, -43, 7, 1.6, 0],
        inner: function (x) { x.strokeStyle = rgba(c.base, 0.9); x.lineWidth = 2.2; x.beginPath(); x.moveTo(BX - 26, -38.5); x.lineTo(BX + 11, -38.5); x.stroke(); } });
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

  // ================================================================= PLANT LABEL (dots + tiles)
  // a cream-wood garden plant label (#F3E6CC, outline #9C7A5A) with a faint wood grain and two little nail dots, on a short pointed
  // wooden stake pushed into the flower's disc. Kinds: 'disc' (the square label for 1–6 strawberries / short tiles), 'tall'
  // (numeral on top, strawberries below), 'wide' (sums), 'board' (7–12 strawberries, 2 rows)
  var sgDisc = function (t) { rrect(t, -41, -50, 82, 82, 17); };
  var sgTall = function (t) { rrect(t, -43, -51, 86, 86, 20); };
  var sgWide = function (t) { rrect(t, -58, -38, 116, 68, 20); };   // QA P1-3: wider so sums read bigger
  // fix round 2 (visual P2-4): 7–12 strawberries sit on a wide board in two rows (a ten-frame), drawn ×1.45 → every strawberry ≥ 14 CSS px
  // on an iPhone (phones cap countSel at 8)
  var sgBoard = function (t) { rrect(t, -60, -40, 120, 72, 20); };
  var SIGNS = {
    disc: { path: sgDisc, key: 'sg.disc', inner: function (t) { rrect(t, -36, -45, 72, 72, 13); }, top: -50, hw: 41, bot: 32 },
    tall: { path: sgTall, key: 'sg.tall', inner: function (t) { rrect(t, -38, -46, 76, 76, 16); }, top: -51, hw: 43, bot: 35 },
    wide: { path: sgWide, key: 'sg.wide', inner: function (t) { rrect(t, -53, -33, 106, 58, 16); }, top: -38, hw: 58, bot: 30 },
    board: { path: sgBoard, key: 'sg.board', inner: function (t) { rrect(t, -55, -35, 110, 62, 16); }, top: -40, hw: 60, bot: 32 }
  };
  var sgStake = function (t) { t.moveTo(-6, 24); t.lineTo(6, 24); t.lineTo(6, 41); t.lineTo(0, 50); t.lineTo(-6, 41); t.closePath(); };
  function drawSign(ctx, kind) {
    var S = SIGNS[kind];
    cel(ctx, 'sg.stake', sgStake, STAKE, { s: 2, line: STAKE.line, lw: 2.6, hl: false,
      inner: function (x) { x.strokeStyle = rgba(STAKE.line, 0.35); x.lineWidth = 1; x.beginPath(); x.moveTo(-1.5, 30); x.lineTo(-1.2, 44); x.stroke(); } });
    cel(ctx, S.key, S.path, SIGN, {
      s: 4.2, line: SIGN.line, lw: LW, hl: false,
      inner: function (x) {
        // a faint wood grain (three long wavy lines + a knot), then a painted inner frame line keeps the face calm
        x.strokeStyle = rgba('#D9C29A', 0.75); x.lineWidth = 1.3; x.beginPath();
        [-0.62, 0.02, 0.6].forEach(function (f, i) {
          var yy = S.top + (S.bot - S.top) * (0.5 + f * 0.5);
          x.moveTo(-S.hw + 4, yy); x.bezierCurveTo(-S.hw * 0.4, yy - 2.6 + i, S.hw * 0.3, yy + 2.4 - i, S.hw - 4, yy - 0.6);
        });
        x.stroke();
        x.beginPath(); ell(x, S.hw * 0.52, S.top + (S.bot - S.top) * 0.72, 3.4, 1.8, 0.1); x.stroke();
        x.strokeStyle = rgba('#C9AE84', 0.85); x.lineWidth = 2; strokeP(x, P(S.key + '.in', S.inner));
        oval(x, -S.hw * 0.5, S.top + 8, S.hw * 0.26, 2.4, -0.1, 'rgba(255,255,255,0.7)');
      }
    });
    // two little nail heads at the top corners
    [-1, 1].forEach(function (sd) { dot(ctx, sd * (S.hw - 9), S.top + 8.5, 2.1, '#A8916E'); dot(ctx, sd * (S.hw - 9) - 0.6, S.top + 7.9, 0.8, '#F6EBD2'); });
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
  /** the sign a strawberry count stands on: with a numeral the tall tablet, 7+ the wide board (two rows), else the round disc */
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
  // ---- a strawberry in a circle of radius 10 (design units; scaled to the layout's rs): a chunky berry-red heart-cone #D9534F
  //      pointing down with cream seeds, a soft highlight and a sage leaf cap + a tiny stalk — every strawberry one countable thing
  var ccBody = function (t) {
    t.moveTo(0, -5.4);
    t.bezierCurveTo(3.4, -7.6, 8.4, -6.2, 8.2, -1.6);
    t.bezierCurveTo(8, 3.2, 3.6, 7.6, 0.6, 9.6);
    t.quadraticCurveTo(0, 10, -0.6, 9.6);
    t.bezierCurveTo(-3.6, 7.6, -8, 3.2, -8.2, -1.6);
    t.bezierCurveTo(-8.4, -6.2, -3.4, -7.6, 0, -5.4);
    t.closePath();
  };
  var ccLeaves = function (t) {   // a five-point sage leaf cap (star-ish) over the top
    leafPath(t, 0, -5.4, 6.2, 2.2, Math.PI - 0.25);
    leafPath(t, 0, -5.4, 6.2, 2.2, 0.25);
    leafPath(t, 0, -5.4, 5, 2, Math.PI / 2 + 0.75);
    leafPath(t, 0, -5.4, 5, 2, Math.PI / 2 - 0.75);
  };
  var SEEDS = [[-4.4, -1.6], [0, -1.8], [4.4, -1.6], [-2.4, 2.2], [2.4, 2.2], [-5.6, 1.6], [5.6, 1.6], [0, 5.6], [-2.2, 6.4]];
  function strawberry(ctx, x, y, r) {
    var k = r / 10;
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.rotate(0.16);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = 'rgba(110,80,46,0.22)'; ctx.beginPath(); ell(ctx, 1.4, 2.4, 7.8, 8, 0); ctx.fill();   // printed shadow
    // the body: base, one-step shade on the right, a soft highlight on the left, cream seeds
    var body = P('cc.body', ccBody);
    ctx.fillStyle = COCO.base; fillP(ctx, body);
    ctx.save(); clipP(ctx, body);
    ctx.fillStyle = COCO.dark; ctx.beginPath(); ell(ctx, 7.4, 3, 5.6, 11, 0); ctx.fill();
    oval(ctx, -4.4, -2.4, 1.8, 3.2, 0.3, rgba(COCO.light, 0.95));
    if (k > 0.55) SEEDS.forEach(function (s) { oval(ctx, s[0], s[1], 0.62, 0.95, s[0] * 0.08, COCO.seed); });
    ctx.restore();
    ctx.strokeStyle = COCO.line; ctx.lineWidth = 1.7; strokeP(ctx, body);
    // the leaf cap + stalk on top
    ctx.strokeStyle = COCO.leafLine; ctx.lineWidth = 2; strokeP(ctx, P('cc.leaves', ccLeaves));
    ctx.fillStyle = COCO.leaf; fillP(ctx, P('cc.leaves', ccLeaves));
    ctx.strokeStyle = COCO.leafLine; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(0, -5.2); ctx.quadraticCurveTo(0.4, -8, 1.8, -9.2); ctx.stroke();
    ctx.restore();
  }
  function drawDots(ctx, th) {
    var numeral = !!th.numeral, L = dotLayoutC(th.n, numeral);
    drawSign(ctx, dotSign(L.n, numeral));
    if (numeral) signText(ctx, String(L.n), 0, -28, 66, 30, INK);
    L.pts.forEach(function (p) { strawberry(ctx, p[0], p[1], L.rs); });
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
    var A = KG.Assets;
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
    if (k === 'dots') return th.numeral ? -52.5 : dotSign(th.n, false) === 'board' ? -41.5 : -51.5;
    if (k === 'tile') return tileSign(tileText(th)) === 'disc' ? -51.5 : -39.5;
    return -50;
  }
  /** many strawberries (≥ 7) get a bigger sign (the board ×1.45; with a numeral ×1.16) so every strawberry stays countable on a phone */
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

  // ================================================================= GIANT GARDEN FLOWERS (design units: S = 100; origin = disc centre)
  // The head is seen from slightly above: a honey-cream centre disc (DRX × DRY, a thin cushion side below it), petals attached at the
  // disc rim and splayed outwards (back ones peek above the disc, front ones hang below it), sage sepals under the head, and a springy
  // sage stem going down opt.stem px. fold 0..1 lifts every petal about its base (the front ones lag) and shrinks the head towards a
  // closed bud; stone = a half-closed golden bud that still shows the disc as the rocket's seat.
  var DRX = 46, DRY = 15.5, DSIDE = 3.4;           // the disc (landing pad) half-axes + its cushion side
  var PKY = 0.6, PKZ = 0.9, PLEN = 34;             // petal in-plane squash, lift squash, length
  var E0 = 0.1, E1 = 2.3, STONE_FOLD = 0.55;       // petal lift (rad) open / closed
  var HBX = 88, HBY = 84, HBW = 176, HBH = 142;    // head sprite box (design units) + the origin inside it
  var STEMY = 22, STEMW = 7;                       // where the stem leaves the sepal cup, its thickness (0.07·S)
  // per-seed looks: petal count, tint, width, notched tips (cosmos), angle offset, which petals carry rain drops
  var FLV = [
    { n: 12, tint: '#F6E2D8', w: 1.0, notch: 0, off: 0.12, drops: [3, 5, 9] },
    { n: 10, tint: '#F8EFD0', w: 1.1, notch: 1, off: 0.31, drops: [2, 4] },
    { n: 14, tint: '#ECE6EE', w: 0.9, notch: 0, off: 0.05, drops: [4, 6, 11] },
    { n: 12, tint: '#F8EFD0', w: 1.0, notch: 1, off: 0.0, drops: [2, 4, 8] }
  ];
  function isleVariant(seed) {
    var s = num(seed, 0);
    if (s % 1 !== 0) s = Math.floor(Math.abs(s) * 7919);
    return Math.abs(Math.floor(s)) % NV;
  }
  function padRx(S) { return num(S, 0) * DRX / 100; }
  function padRy(S) { return num(S, 0) * DRY / 100; }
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
  function snowLump(g, x, y, w, h, a) {   // a soft snow cap: a rounded lump with a pale blue under-shade
    if (a <= 0.01) return;
    g.save(); g.globalAlpha *= a;
    g.fillStyle = SNOW.shade; g.beginPath(); ell(g, x + 0.3, y + 0.8, w / 2 + 0.3, h / 2 + 0.3, 0); g.fill();
    g.fillStyle = SNOW.base; g.beginPath(); ell(g, x, y, w / 2, h / 2, 0); g.fill();
    g.restore();
  }
  function ease(f) { return f * f * (3 - 2 * f); }
  /** the head's shrink while folding: the disc keeps its full size up to the stone fold, then closes towards a bud */
  function headK(fold) { return fold <= STONE_FOLD ? 1 : 1 - 0.44 * ease((fold - STONE_FOLD) / (1 - STONE_FOLD)); }
  var gmemo = {};
  /** petal geometry for variant v at fold f: [{a, s (sin a: < 0 back), B (base), T (tip), W (width vector), d (T − B)}], sorted back → front */
  function petalGeo(v, fold) {
    var key = v + ':' + fold.toFixed(3);
    if (gmemo[key]) return gmemo[key];
    var V = FLV[v], hk = headK(fold), out = [];
    for (var i = 0; i < V.n; i++) {
      var a = V.off + i * TAU / V.n, ca = Math.cos(a), sa = Math.sin(a);
      // the front petals lag (they lift last and droop a little when open), so a half-closed stone still shows the whole disc
      var fe = Math.pow(fold, 1 + 2.2 * Math.max(0, sa)), e0 = E0 - 0.28 * Math.max(0, sa) * (1 - fold), e = e0 + (E1 - e0) * ease(Math.min(1, fe));
      var L = PLEN * (1 + 0.1 * (hash(v * 31 + i) - 0.5)) * (0.86 + 0.14 * hk);
      var B = [DRX * 0.93 * hk * ca, DRY * 0.93 * hk * sa + (sa > 0 ? DSIDE * sa : 0)];
      var T = [B[0] + L * Math.cos(e) * ca, B[1] + L * Math.cos(e) * sa * PKY - L * Math.sin(e) * PKZ];
      var hw = (TAU * DRX / V.n) * 0.5 * 1.02 * V.w * (0.7 + 0.3 * hk);
      // the width always lies across the petal's screen axis; a lifted petal curls to show its face (never an edge-on blade)
      var dx = T[0] - B[0], dy = T[1] - B[1], dl = Math.hypot(dx, dy), wp = Math.hypot(sa * hw, ca * hw * PKY * 1.2);
      var wm = Math.max(wp, hw * (0.5 + 0.42 * Math.max(0, Math.sin(e)))), W = dl > 1e-6 ? [-dy / dl * wm, dx / dl * wm] : [-sa * hw, ca * hw * PKY];
      out.push({ i: i, a: a, s: sa, B: B, T: T, W: W, d: [dx, dy], e: e });
    }
    out.sort(function (p, q) { return p.s - q.s; });
    if (Object.keys(gmemo).length > 400) gmemo = {};
    return (gmemo[key] = out);
  }
  function petalPath(t, p, notch) {
    var B = p.B, T = p.T, w = p.W, d = p.d;
    var X = function (u, k) { return B[0] + d[0] * u + w[0] * k; }, Y = function (u, k) { return B[1] + d[1] * u + w[1] * k; };
    t.moveTo(X(0, -0.34), Y(0, -0.34));
    t.bezierCurveTo(X(0.32, -1.1), Y(0.32, -1.1), X(0.86, -1.02), Y(0.86, -1.02), X(1, -0.5), Y(1, -0.5));
    if (notch) {
      t.quadraticCurveTo(X(1.1, -0.3), Y(1.1, -0.3), X(0.98, 0), Y(0.98, 0));
      t.quadraticCurveTo(X(1.1, 0.3), Y(1.1, 0.3), X(1, 0.5), Y(1, 0.5));
    } else t.quadraticCurveTo(X(1.16, 0), Y(1.16, 0), X(1, 0.5), Y(1, 0.5));
    t.bezierCurveTo(X(0.86, 1.02), Y(0.86, 1.02), X(0.32, 1.1), Y(0.32, 1.1), X(0, 0.34), Y(0, 0.34));
    t.closePath();
  }
  /** one petal: a soft gradient (deeper at the base, near white at the tip), a centre crease, the outline */
  function drawPetal(g, p, V, tint, line, night) {
    var d = p.d, B = p.B, back = p.e > Math.PI / 2;   // past upright we see the petal's paler underside
    var base = mix(tint, '#D8C2AE', 0.2 + (back ? 0.08 : 0)), tip = mix(tint, '#FFFFFF', back ? 0.25 : 0.55);
    if (night > 0.01) { base = mix(base, '#C9D3E2', 0.22 * night); tip = mix(tip, '#EEF3F8', 0.3 * night); }
    var gr = g.createLinearGradient(B[0], B[1], B[0] + d[0], B[1] + d[1]);
    gr.addColorStop(0, base); gr.addColorStop(0.45, tint); gr.addColorStop(1, tip);
    g.beginPath(); petalPath(g, p, V.notch); g.fillStyle = gr; g.fill();
    g.strokeStyle = rgba(ISLE.vein, 0.9); g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(B[0] + d[0] * 0.12, B[1] + d[1] * 0.12); g.lineTo(B[0] + d[0] * 0.66, B[1] + d[1] * 0.66); g.stroke();
    g.strokeStyle = line; g.lineWidth = 1.7; g.beginPath(); petalPath(g, p, V.notch); g.stroke();
  }
  /** the honey-cream centre disc: a thin cushion side, the face with one-step shade + highlight, two rings of seed dots, outline */
  function drawDisc(g, hk) {
    var rx = DRX * hk, ry = DRY * hk;
    g.fillStyle = PAD.side; g.beginPath(); ell(g, 0, DSIDE * hk, rx, ry, 0); g.fill();
    g.strokeStyle = PAD.line; g.lineWidth = 1.8; g.beginPath(); ell(g, 0, DSIDE * hk, rx, ry, 0); g.stroke();
    g.fillStyle = PAD.top; g.beginPath(); ell(g, 0, 0, rx, ry, 0); g.fill();
    g.save(); g.beginPath(); ell(g, 0, 0, rx, ry, 0); g.clip();
    g.fillStyle = PAD.shade; g.beginPath(); ell(g, 4 * hk, 2.8 * hk, rx, ry, 0); g.fill();
    g.fillStyle = PAD.top; g.beginPath(); ell(g, -1.6 * hk, -0.9 * hk, rx - 1, ry - 0.8, 0); g.fill();
    var ring = function (f, n, r, col, ph) {
      for (var i = 0; i < n; i++) { var a = ph + i * TAU / n; dot(g, Math.cos(a) * rx * f, Math.sin(a) * ry * f, r * hk, col); }
    };
    g.strokeStyle = rgba(PAD.ring, 0.7); g.lineWidth = 1.2; g.beginPath(); ell(g, 0, 0, rx * 0.7, ry * 0.7, 0); g.stroke();
    ring(0.86, 26, 1.05, PAD.ring, 0.1); ring(0.78, 22, 0.8, '#CDB577', 0.25);
    oval(g, -14 * hk, -5.4 * hk, 12 * hk, 2.2 * hk, -0.05, rgba(PAD.hl, 0.95));
    g.restore();
    g.strokeStyle = PAD.line; g.lineWidth = 2.2; g.beginPath(); ell(g, 0, 0, rx, ry, 0); g.stroke();
  }
  /** the sage sepal cup under the head (more of it shows as the head closes into a bud) */
  function drawSepals(g, fold, hk) {
    var cupY = 16 + 4 * hk;
    g.fillStyle = ISLE.sepalDk; g.beginPath(); ell(g, 0, cupY + 2, 15 * hk + 4, 8, 0); g.fill();
    g.strokeStyle = ISLE.sepalLine; g.lineWidth = 1.8; g.stroke();
    var spread = 1.25 - 0.55 * ease(fold), n = 5;
    for (var j = 0; j < n; j++) {
      var u = j / (n - 1) - 0.5, a = Math.PI / 2 + u * 2 * spread + Math.PI;   // upward-outward fan
      var len = 15 + 6 * fold;
      leaf(g, u * 14 * hk, cupY + 4, len, 4.4, a + Math.PI, j % 2 ? ISLE.sepal : ISLE.sepalDk, ISLE.sepalLine, 1.5);
    }
  }
  /** the static flower head (vector): sepals, back petals, disc, front petals, winter snow on the back petals; stone = golden petals */
  function headBody(g, v, fold, night, snow, gold) {
    var V = FLV[v], hk = headK(fold), geo = petalGeo(v, fold);
    var tint = gold ? mix(V.tint, ISLE.goldPetal, 0.7) : V.tint, line = gold ? ISLE.goldLine : ISLE.petalLine;
    g.lineJoin = 'round'; g.lineCap = 'round';
    drawSepals(g, fold, hk);
    var k;
    for (k = 0; k < geo.length; k++) if (geo[k].s < 0) drawPetal(g, geo[k], V, tint, line, night);
    if (snow > 0.01) geo.forEach(function (p) {   // snow resting on the back petals' upper surface (not on steep petals)
      if (p.s < -0.25 && p.e < 1.25) snowLump(g, p.B[0] + p.d[0] * 0.62, p.B[1] + p.d[1] * 0.62 - 1.2, Math.max(6, Math.hypot(p.W[0], p.W[1]) * 1.3), 4.2, snow * (1 - Math.max(0, p.e - 0.8) * 2));
    });
    drawDisc(g, hk);
    if (snow > 0.01) {   // a thin snow rim on the back of the disc (the middle stays clear: swept for landing)
      g.save(); g.globalAlpha *= snow; g.strokeStyle = SNOW.base; g.lineWidth = 2.6 * hk;
      g.beginPath(); g.ellipse(0, -0.4, DRX * hk - 1.2, DRY * hk - 0.8, 0, Math.PI * 1.08, Math.PI * 1.92, false); g.stroke(); g.restore();
    }
    for (k = 0; k < geo.length; k++) if (geo[k].s >= 0) drawPetal(g, geo[k], V, tint, line, night);
  }
  var hcache = {}, hkeys = [];   // head bitmaps: their own small FIFO (≤ 48) so fold buckets never flood the thing cache
  function headBitmap(ctx, v, fb, nb, sb, gold, k) {
    if (!canDOM()) return null;
    var dev = devScale(ctx) * k, devPx = bucket(100 * dev, 12, 1600), u = devPx / 100;
    var key = v + ':' + fb + ':' + nb + ':' + sb + ':' + (gold ? 'g' : '') + '|' + devPx.toFixed(1), c = hcache[key];
    if (c) { stats.isleHit++; return { c: c, u: u }; }
    try {
      c = makeCanvas(HBW * u, HBH * u);
      var g = c.getContext('2d');
      if (!g) return null;
      g.setTransform(u, 0, 0, u, HBX * u, HBY * u); headBody(g, v, fb, nb, sb, gold); stats.isleBuilt++;
      hcache[key] = c; hkeys.push(key);
      if (hkeys.length > 48) delete hcache[hkeys.shift()];
      return { c: c, u: u };
    } catch (e) { return null; }
  }
  function drawHead(ctx, v, fold, night, snow, gold, k) {
    var fb = Math.round(fold * 16) / 16, nb = Math.round(night * 4) / 4, sb = Math.round(snow * 4) / 4;
    var bm = headBitmap(ctx, v, fb, nb, sb, gold, k);
    if (bm) ctx.drawImage(bm.c, -HBX, -HBY, HBW, HBH);
    else headBody(ctx, v, fb, nb, sb, gold);
  }
  /** the springy stem (vector, per frame): from the sepal cup down stemU design units; sway bends it, dip buckles it, wob swings
   *  the top with the tilted head, a rising flower's stem wiggles; 1–2 leaves */
  function drawStem(ctx, v, stemU, sway, wob, dipU, rise, t) {
    if (!(stemU > 1)) return;
    var r = wob * 0.14, tx = -STEMY * Math.sin(r), ty = STEMY * Math.cos(r);
    var bow = Math.max(-14, Math.min(14, dipU)) * 0.9 * (v % 2 ? -1 : 1), grow = (1 - rise) * 9 * Math.sin(rise * 7 + v);
    var b1 = 3.4 * Math.sin(sway) - wob * 16 + bow + grow, b2 = 2.6 * Math.sin(sway * 0.8 + 1.3) + bow * 0.8 - grow * 0.7;
    var c1 = [tx + b1 * 0.6, ty + stemU * 0.33], c2 = [b2, ty + stemU * 0.68], e = [0, ty + stemU];
    var at = function (u) {
      var w = 1 - u;
      return [w * w * w * tx + 3 * w * w * u * c1[0] + 3 * w * u * u * c2[0] + u * u * u * e[0], w * w * w * ty + 3 * w * w * u * c1[1] + 3 * w * u * u * c2[1] + u * u * u * e[1]];
    };
    var path = function () { ctx.beginPath(); ctx.moveTo(tx, ty); ctx.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], e[0], e[1]); };
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    path(); ctx.strokeStyle = ISLE.stemLine; ctx.lineWidth = STEMW + 2.6; ctx.stroke();
    path(); ctx.strokeStyle = ISLE.stem; ctx.lineWidth = STEMW; ctx.stroke();
    ctx.save(); ctx.translate(-1.6, 0); path(); ctx.strokeStyle = rgba(ISLE.stemHi, 0.9); ctx.lineWidth = 1.6; ctx.stroke(); ctx.restore();
    // leaves at fixed distances below the head (so they show above the hedge), fluttering a little with the sway
    var L = [[Math.min(stemU * 0.42, 34), v % 2 ? 1 : -1, 24], [Math.min(stemU * 0.72, 72), v % 2 ? -1 : 1, 20]];
    L.forEach(function (q, j) {
      if (stemU < (j ? 64 : 26)) return;
      var p = at(q[0] / stemU), fl = 0.1 * Math.sin(sway * 1.3 + j * 2 + t * 0.8), a = q[1] > 0 ? -0.45 + fl : Math.PI + 0.45 - fl;
      leaf(ctx, p[0] + q[1] * 2.6, p[1], q[2], q[2] * 0.3, a, j ? ISLE.leafDk : ISLE.leaf, ISLE.stemLine, 1.6);
    });
  }
  /** glossy rain drops resting on a few front petals (wet 0..1) */
  function drawDrops(ctx, v, fold, wet) {
    var V = FLV[v], geo = petalGeo(v, Math.round(fold * 16) / 16), n = 2 + (v % 2 ? 0 : 1);
    var by = {}; geo.forEach(function (p) { by[p.i] = p; });
    ctx.save(); ctx.globalAlpha *= wet;
    V.drops.slice(0, n).forEach(function (i, j) {
      var p = by[i % V.n]; if (!p) return;
      var x = p.B[0] + p.d[0] * 0.58 + p.W[0] * (j % 2 ? 0.3 : -0.25), y = p.B[1] + p.d[1] * 0.58 + p.W[1] * 0.2, r = 2.6 - 0.4 * (j % 2);
      ctx.fillStyle = 'rgba(120,140,150,0.18)'; ctx.beginPath(); ell(ctx, x + 0.5, y + 1.2, r * 1.05, r * 0.55, 0); ctx.fill();
      ctx.fillStyle = rgba(ISLE.drop, 0.9); ctx.beginPath(); ctx.moveTo(x, y - r * 1.5); ctx.quadraticCurveTo(x + r * 1.1, y - 0.2, x, y + r); ctx.quadraticCurveTo(x - r * 1.1, y - 0.2, x, y - r * 1.5); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = rgba(ISLE.dropLine, 0.75); ctx.lineWidth = 0.8; ctx.stroke();
      dot(ctx, x - r * 0.3, y - r * 0.35, r * 0.32, 'rgba(255,255,255,0.95)');
    });
    ctx.restore();
  }
  /** the flower's footprint relative to the origin, WITHOUT the stem (it hides behind the hedge): open petals ±0.8·S, back petals
   *  (+ a half-closed stone's lifted petals / snow) up to −0.52·S, front petals + sepals to +0.45·S */
  function isleBox(S) {
    var k = num(S, 0) / 100;
    return { x0: -82 * k, y0: -52 * k, x1: 82 * k, y1: 45 * k };
  }
  function drawIsle(ctx, S, opt) {
    if (!ctx) return;
    S = num(S, 0); if (!(S > 0)) return;
    var o = opt || {}, alpha = o.alpha == null ? 1 : clamp01(num(o.alpha, 1)); if (alpha <= 0.001) return;
    var v = isleVariant(o.seed), k = S / 100;
    var rise = o.rise == null ? 1 : clamp01(num(o.rise, 1)), dip = Math.max(-0.4 * S, Math.min(0.4 * S, num(o.dip, 0)));
    var wob = Math.max(-1, Math.min(1, num(o.wob, 0))), sway = num(o.sway, 0) % (TAU * 64), t = num(o.t, 0) % 3600;
    var gold = clamp01(o.gold), glow = clamp01(o.glow), act = clamp01(o.active), night = clamp01(o.night), stone = clamp01(o.stone);
    var wet = clamp01(o.wet);
    var fold = o.fold != null && isFinite(+o.fold) ? clamp01(+o.fold) : stone * STONE_FOLD;
    var snow = Math.max(o.snow != null ? clamp01(o.snow) : 0, night >= 0.9 ? 1 : 0);
    var stemPx = o.stem != null && isFinite(+o.stem) ? Math.max(0, Math.min(4000, +o.stem)) : 0.55 * S;
    var stemU = stemPx / k, q = Math.max(-1, Math.min(1, dip / (0.12 * S)));
    if (alpha < 0.999) {   // one flat layer, so the stem never shows through the semi-transparent head
      var o2 = Object.assign({}, o, { alpha: 1, stem: stemPx });
      layer(ctx, -0.92 * S, -0.62 * S, 1.84 * S, 0.62 * S + 0.3 * S + stemPx + 0.1 * S, alpha, function (g2) { drawIsle(g2, S, o2); });
      return;
    }
    ctx.save(); ctx.scale(k, k);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // halos behind: hint pulse / gold / stepping-stone warmth
    var hA = Math.max(0.55 * gold, 0.7 * glow, 0.5 * stone);
    if (hA > 0.01) {
      ctx.save(); ctx.scale(1, 0.66);
      var R = 82 + 10 * glow, hg = ctx.createRadialGradient(0, -4, 16, 0, -4, R);
      hg.addColorStop(0, rgba(GOLD, hA)); hg.addColorStop(0.6, rgba(GOLD, hA * 0.42)); hg.addColorStop(1, rgba(GOLD, 0));
      ctx.fillStyle = hg; ctx.beginPath(); circ(ctx, 0, -4, R); ctx.fill();
      ctx.restore();
    }
    drawStem(ctx, v, stemU, sway, wob, dip / k, rise, t);
    if (wob) ctx.rotate(wob * 0.14);
    if (q) ctx.scale(1 + 0.03 * q, 1 - 0.045 * q);
    var hk = headK(fold), rx = DRX * hk, ry = DRY * hk;
    if (stone < 0.999) drawHead(ctx, v, fold, night, snow, false, k);
    if (stone > 0.01) {   // the golden bud, crossfaded in over the plain head
      ctx.save(); ctx.globalAlpha *= stone; drawHead(ctx, v, fold, night, snow, true, k); ctx.restore();
    }
    if (wet > 0.01) drawDrops(ctx, v, fold, wet);
    var disc = function (g) { ell(g, 0, 0, rx, ry, 0); };
    if (stone > 0.01) {   // a warm glow on the seat + a couple of warm sparkles circling the bud
      ctx.fillStyle = rgba(GOLD, 0.28 * stone); ctx.beginPath(); disc(ctx); ctx.fill();
      var ph = t * 1.3 + sway * 0.5 + v;
      for (var j = 0; j < 2; j++) {
        var fa = ph * (j ? -0.7 : 0.8) + j * Math.PI;
        drawFirefly(ctx, Math.cos(fa) * 54, -20 + Math.sin(fa) * 12 - 5 * Math.sin(ph * 1.7 + j * 2), 3.8, stone * (0.75 + 0.25 * Math.sin(t * 5 + j * 2.4)));
      }
    }
    if (gold > 0.01) {
      ctx.save(); ctx.beginPath(); disc(ctx); ctx.clip();
      ctx.fillStyle = rgba(GOLD, 0.45 * gold); ctx.fillRect(-rx, -ry, rx * 2, ry * 2);
      ctx.fillStyle = 'rgba(255,250,225,' + (0.45 * gold).toFixed(3) + ')'; ctx.beginPath(); ell(ctx, -12, -5, 16, 3.6, -0.04); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = 'rgba(214,160,60,' + (0.85 * gold).toFixed(3) + ')'; ctx.lineWidth = 2.6; ctx.beginPath(); disc(ctx); ctx.stroke();
      if (gold > 0.6) {
        var ga = (gold - 0.6) / 0.4;
        sparkle(ctx, -58, -16, 5 * ga, 'rgba(255,255,255,0.95)'); sparkle(ctx, 60, 2, 3.8 * ga, 'rgba(255,250,220,0.95)'); sparkle(ctx, 16, -30, 3 * ga, 'rgba(255,255,255,0.9)');
      }
    }
    if (glow > 0.01) {
      ctx.beginPath(); ell(ctx, 0, 1, rx + 3, ry + 2.4, 0);
      ctx.strokeStyle = 'rgba(255,190,60,' + (0.55 * glow).toFixed(3) + ')'; ctx.lineWidth = 9; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,230,130,' + (0.95 * glow).toFixed(3) + ')'; ctx.lineWidth = 4; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,252,232,' + (0.9 * glow).toFixed(3) + ')'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    if (act > 0.01) {   // a dashed white ring ON the disc (inside its rim)
      var arx = rx - 4, ary = ry - 2.6;
      ctx.strokeStyle = 'rgba(112,88,40,' + (0.34 * act).toFixed(3) + ')'; ctx.lineWidth = 5.6;
      ctx.beginPath(); ell(ctx, 0, 0.4, arx, ary, 0); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.98 * act).toFixed(3) + ')'; ctx.lineWidth = 3.2;
      if (ctx.setLineDash) { ctx.setLineDash([8, 6]); ctx.lineDashOffset = -t * 16; }
      ctx.beginPath(); ell(ctx, 0, 0.4, arx, ary, 0); ctx.stroke();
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
    if (key === 'ico.can') {   // the opening on top, the rim band and the rose face, so it reads as a watering can
      ctx.strokeStyle = line; ctx.lineWidth = 2.6 / sc + 1.5; ctx.beginPath();
      ell(ctx, -11, -12, 21.5, 5.4, 0); ctx.moveTo(-34, -4); ctx.lineTo(12, -4); ell(ctx, 42.5, -17.5, 5.2, 10.2, 0.78); ctx.stroke();
    }
    if (key === 'ico.umbrella') {   // the canopy ribs + scallop edge, so it never reads as a plain dome
      ctx.strokeStyle = line; ctx.lineWidth = 2.6 / sc + 1.5; ctx.beginPath();
      [1, 2, 3].forEach(function (i) { ctx.moveTo(UAPEX[0], UAPEX[1] + 1); ctx.quadraticCurveTo(UTIP[i] * 0.55, -26, UTIP[i], -0.5); });
      ctx.stroke();
    }
    if (key === 'ico.boot') {   // the top band + the sole line
      ctx.strokeStyle = line; ctx.lineWidth = 2.6 / sc + 1.5; ctx.beginPath();
      ctx.moveTo(BX - 26, -35); ctx.lineTo(BX + 11, -35); ctx.moveTo(BX - 27, 35.5); ctx.lineTo(BX + 36, 35.5); ctx.stroke();
    }
    if (key === 'sil.ball') {   // the ball's two seams, so it never reads as a plain circle shape
      ctx.strokeStyle = line; ctx.lineWidth = 3.2 / sc + 1.5; ctx.beginPath();
      ctx.moveTo(-40, 3); ctx.bezierCurveTo(-18, -15, 20, -17, 40, -1); ctx.moveTo(-38, 21); ctx.bezierCurveTo(-18, 2, 20, 0, 39, 16); ctx.stroke();
    }
    ctx.restore();
  }
  // ================================================================= JAM-JAR LANTERNS (design: w = 48; origin = the hang point)
  // a small round glass jam jar hanging from a twine bail handle: a cream cloth lid with a scalloped edge tied with twine, the glass
  // glowing warm inside with a small icon of the thing. Colour things: the jar glows that colour.
  var LCY = 39, JAR = { glassLine: '#B08A52', warm: '#FFE9B8', warmCore: '#FFF8E4', warmEdge: '#F2CF8C',
    cloth: '#F4EBD8', clothSh: '#E2D3B6', clothLine: '#9C8763', twine: '#B59A72', twineDk: '#7E6646' };
  var LANTERN = { line: JAR.glassLine, string: JAR.twineDk };
  var jrBody = function (t) {
    t.moveTo(-12.5, 19); t.lineTo(12.5, 19); t.lineTo(12.5, 22.5);
    t.bezierCurveTo(19, 24, 20, 27, 20, 32); t.lineTo(20, 51); t.bezierCurveTo(20, 57, 16, 58.5, 10, 58.5);
    t.lineTo(-10, 58.5); t.bezierCurveTo(-16, 58.5, -20, 57, -20, 51); t.lineTo(-20, 32);
    t.bezierCurveTo(-20, 27, -19, 24, -12.5, 22.5); t.closePath();
  };
  var jrCloth = function (t) {   // the cloth lid: a domed top + a scalloped skirt over the jar's neck
    t.moveTo(-15.5, 17); t.bezierCurveTo(-15.5, 9.5, 15.5, 9.5, 15.5, 17);
    t.lineTo(17.5, 23);
    for (var i = 0; i < 6; i++) { var xa = 17.5 - i * 35 / 6; t.quadraticCurveTo(xa - 35 / 12, 27, xa - 35 / 6, 23); }
    t.closePath();
  };
  function lanternH(w) { return num(w, 48) * 1.25; }
  function drawLantern(ctx, thing, w, opt) {
    if (!ctx) return;
    w = num(w, 48); if (!(w > 0)) return;
    var o = opt || {}, a = o.alpha == null ? 1 : clamp01(num(o.alpha, 1)); if (a <= 0.001) return;
    var sw = Math.max(-1.4, Math.min(1.4, num(o.swing, 0))), glow = clamp01(o.glow), night = clamp01(o.night), t = num(o.t, 0) % 3600;
    var th = thing || { kind: 'obj', obj: 'ball', color: 'red' }, kk = kindOf(th);
    var c = (kk === 'obj' || kk === 'shape') ? pal(th.color) : null;
    var k = w / 48, L = c ? lineOf(c) : JAR.glassLine;
    ctx.save(); ctx.globalAlpha *= a; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (sw) ctx.rotate(sw);
    ctx.scale(k, k);
    // the warm glow around it (always a little; more in winter and on the finale count pulse); a flicker inside
    var fl = 0.92 + 0.08 * Math.sin(t * 7.3) * Math.sin(t * 3.1 + 1);
    var hA = Math.min(1, (0.24 + 0.36 * night + 0.65 * glow) * fl), hc = c ? mix(c.light, '#FFFFFF', 0.25) : '#FFE3A0';
    var R = 36 + 14 * glow + 5 * night, hg = ctx.createRadialGradient(0, LCY, 10, 0, LCY, R);
    hg.addColorStop(0, rgba(hc, hA)); hg.addColorStop(0.55, rgba(hc, hA * 0.38)); hg.addColorStop(1, rgba(hc, 0));
    ctx.fillStyle = hg; ctx.beginPath(); circ(ctx, 0, LCY, R); ctx.fill();
    // the glass jar glowing from inside
    var body = P('jr.body', jrBody);
    var inner = c ? mix(c.light, '#FFFFFF', 0.4 + 0.2 * night) : JAR.warmCore, mid = c ? mix(c.light, c.base, 0.35) : JAR.warm, edge = c ? c.base : JAR.warmEdge;
    var bg = ctx.createRadialGradient(-2, LCY - 2, 2, 0, LCY, 24);
    bg.addColorStop(0, inner); bg.addColorStop(0.5 - 0.1 * night, mid); bg.addColorStop(1, edge);
    ctx.fillStyle = bg; fillP(ctx, body);
    ctx.save(); clipP(ctx, body);
    ctx.fillStyle = rgba(c ? c.dark : '#C9A060', 0.22); ctx.beginPath(); ell(ctx, 7, LCY + 7, 20, 22, 0); ell(ctx, 1.4, LCY + 1.4, 19, 21, 0); ctx.fill('evenodd');
    ctx.fillStyle = rgba(c ? c.dark : '#B88A4C', 0.18); ctx.fillRect(-22, 54.5, 44, 6);   // the thick glass bottom
    ctx.restore();
    // the icon of the thing, inside the glass
    var isz = 22;
    ctx.save(); ctx.translate(0, LCY + 1);
    if (c) silhouette(ctx, th, isz, mix(c.light, '#FFFFFF', 0.7), rgba(c.dark, 0.95));
    else if (kk === 'dots') {
      var n = Math.max(1, Math.min(12, Math.round(num(th.n, 1))));
      signText(ctx, String(n), -isz * 0.22, 0, isz * 0.9, isz * 0.66, INK);
      strawberry(ctx, isz * 0.42, 0.5, isz * 0.27);
    } else if (kk === 'tile') {
      signText(ctx, tileText(th), 0, 0, isz * 1.45, isz * 0.62, INK);
    } else {
      ctx.translate(0, isz * 0.55); drawThing(ctx, Object.assign({}, th, { big: true }), isz * 1.2, { shadow: false });
    }
    ctx.restore();
    // glass shine over the icon: a tall streak on the left, a small one on the right, the rim of the neck
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-15.5, 31); ctx.quadraticCurveTo(-16.5, 41, -15, 51); ctx.stroke();
    ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(15.2, 34); ctx.lineTo(15.2, 39); ctx.stroke();
    ctx.strokeStyle = L; ctx.lineWidth = 2.4; strokeP(ctx, body);
    // the cloth lid (scalloped skirt, a soft shade band), then the twine tied round the neck with a little bow
    var cl = P('jr.cloth', jrCloth);
    ctx.fillStyle = JAR.cloth; fillP(ctx, cl);
    ctx.save(); clipP(ctx, cl);
    ctx.fillStyle = JAR.clothSh; ctx.fillRect(-20, 19.5, 40, 9);
    oval(ctx, -6, 12.6, 6, 1.6, -0.1, 'rgba(255,255,255,0.85)');
    ctx.fillStyle = rgba('#C9B48E', 0.6); [-9, -2, 5, 12].forEach(function (x) { dot(ctx, x, 15, 0.9, rgba('#C9B48E', 0.6)); });
    ctx.restore();
    ctx.strokeStyle = JAR.clothLine; ctx.lineWidth = 1.7; strokeP(ctx, cl);
    ctx.strokeStyle = JAR.twineDk; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-16, 19.6); ctx.quadraticCurveTo(0, 21.4, 16, 19.6); ctx.stroke();
    ctx.strokeStyle = JAR.twine; ctx.lineWidth = 1.6; ctx.stroke();
    var bw = Math.sin(t * 2.2 + sw * 3) * 0.8;   // the bow's tails swing a little
    ctx.strokeStyle = JAR.twineDk; ctx.lineWidth = 1.4; ctx.beginPath();
    ctx.moveTo(8, 20.6); ctx.quadraticCurveTo(10 + bw, 25, 9 + bw * 1.5, 28); ctx.moveTo(8, 20.6); ctx.quadraticCurveTo(6.5 + bw, 25.5, 6 + bw * 1.5, 27.5);
    ctx.stroke();
    ctx.beginPath(); ell(ctx, 5.6, 19.6, 2.4, 1.5, -0.4); ell(ctx, 10.2, 19.6, 2.4, 1.5, 0.4); ctx.stroke();
    // the twine bail handle: from the hang point down to both sides of the neck, knotted on top
    ctx.strokeStyle = JAR.twineDk; ctx.lineWidth = 2.6; ctx.beginPath();
    ctx.moveTo(-15, 19.6); ctx.quadraticCurveTo(-11, 3, 0, 0.5); ctx.quadraticCurveTo(11, 3, 15, 19.6); ctx.stroke();
    ctx.strokeStyle = JAR.twine; ctx.lineWidth = 1.2; ctx.stroke();
    dot(ctx, 0, 0.8, 2.3, JAR.twineDk); dot(ctx, -0.5, 0.3, 1.1, JAR.twine);
    ctx.restore();
  }

  // ================================================================= JAR STRING (twine from the pergola arm)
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
    // the twine: a dark under-stroke, the twine colour, little twist marks
    path(); ctx.strokeStyle = JAR.twineDk; ctx.lineWidth = 3.2; ctx.stroke();
    path(); ctx.strokeStyle = JAR.twine; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.strokeStyle = rgba(JAR.twineDk, 0.8); ctx.lineWidth = 0.9; ctx.beginPath();
    for (var ty = y0 + 4; ty < y1 - 2; ty += 5) { var tx = x + dx(ty); ctx.moveTo(tx - 1.2, ty - 1); ctx.lineTo(tx + 1.2, ty + 1); }
    ctx.stroke();
    // the knot loop it hangs from
    ctx.strokeStyle = JAR.twineDk; ctx.lineWidth = 2; ctx.beginPath(); ell(ctx, x, y0 - 2, 3, 3.6, 0); ctx.stroke();
    dot(ctx, x, y0 + 2, 2.6, JAR.twineDk); dot(ctx, x - 0.6, y0 + 1.4, 1.1, JAR.twine);
    // tiny leaves (alternating sides) and a few warm fairy bulbs along it
    var li = 0;
    for (var ly = y0 + 10; ly < y1 - 4; ly += 19) {
      var lx = x + dx(ly), side = li % 2 ? 1 : -1, la = side > 0 ? -0.5 + 0.12 * Math.sin(t * 1.7 + li) : Math.PI + 0.5 - 0.12 * Math.sin(t * 1.7 + li);
      leaf(ctx, lx, ly, 7.5, 2.6, la, li % 3 ? ISLE.leaf : ISLE.leafDk, ISLE.stemLine, 1);
      li++;
    }
    var bi = 0;
    for (var by = y0 + 22; by < y1 - 3; by += 28) {
      var bx = x + dx(by), tw = 0.8 + 0.2 * Math.sin(t * 2.6 + bi * 1.7), sd = bi % 2 ? 1 : -1;
      var px = bx + sd * 3, py = by + 3.6;
      ctx.strokeStyle = JAR.twineDk; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(px, py - 1.6); ctx.stroke();
      ctx.fillStyle = 'rgba(255,232,176,' + (0.4 * tw).toFixed(3) + ')'; ctx.beginPath(); circ(ctx, px, py, 5.6); ctx.fill();
      dot(ctx, px, py - 2, 1.3, ISLE.bulbCap);
      dot(ctx, px, py, 2.4, ISLE.bulb); dot(ctx, px - 0.6, py - 0.6, 0.9, '#FFFFFF');
      bi++;
    }
    // the end: a little twine tassel
    var ex = pts[pts.length - 1][0];
    ctx.strokeStyle = JAR.twine; ctx.lineWidth = 1.4; ctx.beginPath();
    [-1.6, 0, 1.6].forEach(function (d) { ctx.moveTo(ex, y1 + 2); ctx.lineTo(ex + d * 1.4, y1 + 10); }); ctx.stroke();
    dot(ctx, ex, y1 + 2, 2.8, JAR.twineDk);
    ctx.restore();
  }

  // ================================================================= WOODEN DECK ON THE STUMP (the launch platform)
  var DECK = { top: '#C9A577', topHi: '#D8B98E', topSh: '#B8935F', gap: '#A88453', rim: '#A9844F', rimSh: '#93703F', line: '#86653F',
    bark: '#8E6A50', barkDk: '#73543E', ring: '#F3E8D2', ringLine: '#B89A6A' };
  function drawPlatform(ctx, x0, x1, y, opt) {
    if (!ctx) return;
    x0 = num(x0, 0); x1 = num(x1, x0 + 200); y = num(y, 0);
    if (x1 < x0) { var sx = x0; x0 = x1; x1 = sx; }
    if (x1 - x0 < 40) x1 = x0 + 40;
    var o = opt || {}, glow = clamp01(o.glow), px = o.padX != null && isFinite(+o.padX) ? +o.padX : (x0 + x1) / 2, t = num(o.t, 0) % 3600;
    px = Math.max(x0 + 20, Math.min(x1 - 20, px));
    var w = x1 - x0, cx = (x0 + x1) / 2, rx = w / 2, ry = Math.max(7, Math.min(13, w * 0.055)), th = 10;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // the top of the stump just under the deck (bark with a few grooves)
    var sw2 = rx * 0.72;
    var sb = y + th + ry + 20;
    ctx.fillStyle = DECK.bark; ctx.beginPath(); ctx.moveTo(cx - sw2, y + th); ctx.lineTo(cx - sw2 - 4, sb); ctx.lineTo(cx + sw2 + 4, sb); ctx.lineTo(cx + sw2, y + th); ctx.closePath(); ctx.fill();
    ctx.fillStyle = DECK.barkDk; ctx.fillRect(cx + sw2 * 0.55, y + th, sw2 * 0.45 + 3, sb - y - th);
    ctx.strokeStyle = DECK.barkDk; ctx.lineWidth = 1.8; ctx.beginPath();
    for (var gx = cx - sw2 + 10; gx < cx + sw2 - 4; gx += 15) { ctx.moveTo(gx, y + th + 2); ctx.quadraticCurveTo(gx - 2, (y + th + sb) / 2, gx - 1, sb); }
    ctx.stroke();
    ctx.strokeStyle = '#5E4636'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - sw2, y + th); ctx.lineTo(cx - sw2 - 4, sb); ctx.moveTo(cx + sw2, y + th); ctx.lineTo(cx + sw2 + 4, sb); ctx.stroke();
    ctx.fillStyle = 'rgba(40,30,20,0.28)'; ctx.beginPath(); ell(ctx, cx, y + ry + th + 1, rx * 0.8, ry * 0.5, 0); ctx.fill();   // the deck's shadow
    // the deck's front rim (plank ends) …
    ctx.fillStyle = DECK.rim; ctx.beginPath(); ell(ctx, cx, y + th, rx, ry, 0); ctx.fill();
    ctx.fillRect(x0, y, w, th);
    ctx.fillStyle = DECK.rimSh; ctx.beginPath(); ctx.ellipse(cx, y + th, rx, ry, 0, 0.15, Math.PI - 0.15, false); ctx.lineTo(cx - rx * 0.9, y + th + ry * 0.2); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = rgba(DECK.line, 0.6); ctx.lineWidth = 1; ctx.beginPath();
    for (var q = 1; q < 9; q++) { var qa = Math.PI * q / 9, qx = cx + Math.cos(qa) * rx, qy = y + Math.sin(qa) * ry; ctx.moveTo(qx, qy + 0.5); ctx.lineTo(qx, qy + th - 0.5); }
    ctx.stroke();
    ctx.strokeStyle = DECK.line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0, y + th); ctx.ellipse(cx, y + th, rx, ry, 0, Math.PI, 0, true); ctx.lineTo(x1, y); ctx.stroke();
    // … and the round plank top (boards running front to back, a soft light on the left)
    ctx.fillStyle = DECK.top; ctx.beginPath(); ell(ctx, cx, y, rx, ry, 0); ctx.fill();
    ctx.save(); ctx.beginPath(); ell(ctx, cx, y, rx, ry, 0); ctx.clip();
    ctx.fillStyle = DECK.topSh; ctx.beginPath(); ell(ctx, cx + 6, y + 3, rx, ry, 0); ctx.fill();
    ctx.fillStyle = DECK.top; ctx.beginPath(); ell(ctx, cx - 2, y - 0.8, rx - 1, ry - 0.6, 0); ctx.fill();
    ctx.fillStyle = rgba(DECK.topHi, 0.8); ctx.beginPath(); ell(ctx, cx - rx * 0.45, y - ry * 0.3, rx * 0.35, ry * 0.3, 0); ctx.fill();
    ctx.strokeStyle = DECK.gap; ctx.lineWidth = 1.4; ctx.beginPath();
    var pw = Math.max(14, w / 11);
    for (var bx = x0 + pw; bx < x1 - 2; bx += pw) { ctx.moveTo(bx, y - ry - 1); ctx.lineTo(bx + 2, y + ry + 1); }
    ctx.stroke();
    ctx.fillStyle = rgba(DECK.line, 0.55);
    for (var nx = x0 + pw / 2; nx < x1; nx += pw) { dot(ctx, nx, y - ry * 0.55, 0.9, rgba(DECK.line, 0.55)); dot(ctx, nx + 1.6, y + ry * 0.55, 0.9, rgba(DECK.line, 0.55)); }
    ctx.restore();
    ctx.strokeStyle = DECK.line; ctx.lineWidth = 2; ctx.beginPath(); ell(ctx, cx, y, rx, ry, 0); ctx.stroke();
    // the painted cream launch ring under the pad
    var lrx = Math.min(34, rx * 0.5), lry = Math.min(ry * 0.72, lrx * 0.19);
    if (glow > 0.01) {
      ctx.save(); ctx.translate(px, y); ctx.scale(1, 0.3);
      var gg = ctx.createRadialGradient(0, 0, 8, 0, 0, 70);
      gg.addColorStop(0, 'rgba(255,226,140,' + (0.75 * glow).toFixed(3) + ')'); gg.addColorStop(1, 'rgba(255,210,100,0)');
      ctx.fillStyle = gg; ctx.beginPath(); circ(ctx, 0, 0, 70); ctx.fill();
      ctx.restore();
    }
    ctx.strokeStyle = rgba(DECK.ringLine, 0.8); ctx.lineWidth = 5; ctx.beginPath(); ell(ctx, px, y, lrx, lry, 0); ctx.stroke();
    ctx.strokeStyle = DECK.ring; ctx.lineWidth = 3.2; ctx.beginPath(); ell(ctx, px, y, lrx, lry, 0); ctx.stroke();
    ctx.lineWidth = 1.8; ctx.beginPath(); ell(ctx, px, y, lrx * 0.5, lry * 0.5, 0); ctx.stroke();
    ctx.lineWidth = 2; ctx.beginPath();
    for (var k2 = 0; k2 < 8; k2++) {
      var a = k2 / 8 * TAU + 0.2;
      ctx.moveTo(px + Math.cos(a) * lrx * 0.64, y + Math.sin(a) * lry * 0.64); ctx.lineTo(px + Math.cos(a) * lrx * 0.84, y + Math.sin(a) * lry * 0.84);
    }
    ctx.stroke();
    if (glow > 0.01) {
      ctx.strokeStyle = 'rgba(255,230,130,' + (0.95 * glow).toFixed(3) + ')'; ctx.lineWidth = 3;
      if (ctx.setLineDash) { ctx.setLineDash([6, 5]); ctx.lineDashOffset = -t * 14; }
      ctx.beginPath(); ell(ctx, px, y, lrx + 8, lry + 3, 0); ctx.stroke();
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
    if (kind === 'drop') {   // a tiny water droplet from the watering-can rocket's rose (DESIGN §00 exhaust)
      ctx.fillStyle = 'rgba(207,230,238,0.95)'; ctx.beginPath(); ctx.moveTo(x, y - r * 1.5);
      ctx.quadraticCurveTo(x + r * 1.05, y - r * 0.1, x, y + r); ctx.quadraticCurveTo(x - r * 1.05, y - r * 0.1, x, y - r * 1.5); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(110,150,170,0.7)'; ctx.lineWidth = Math.max(0.7, r * 0.16); ctx.stroke();
      dot(ctx, x - r * 0.3, y - r * 0.2, r * 0.3, 'rgba(255,255,255,0.95)');
    } else if (kind === 'spark') {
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
      if (dots) {   // strawberries big enough to count on a phone: one row up to 5, then two rows
        var rows = n <= 5 ? [n] : n <= 10 ? [5, n - 5] : [6, n - 6], wide = n > 10, dr = wide ? 7 : two ? 8 : 8.6, sp = wide ? 13.8 : 16.4;
        rows.forEach(function (cnt, ri) {
          for (var i = 0; i < cnt; i++) {
            var dx = (i - (cnt - 1) / 2) * sp, dy = rows.length === 1 ? 24 : 11 + ri * (wide ? 18 : 19);
            strawberry(ctx, dx, dy, dr);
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
    // cuff: Mika's terracotta flower-pot rim with cream dots
    ctx.fillStyle = '#C98F72'; ctx.strokeStyle = '#85573F'; ctx.lineWidth = s * 0.03;
    ctx.beginPath(); rrect(ctx, -s * 0.25, s * 0.76, s * 0.46, s * 0.14, s * 0.06); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(246,238,220,0.95)';
    [-0.15, -0.03, 0.09].forEach(function (dx) { ctx.beginPath(); circ(ctx, s * dx, s * 0.83, s * 0.018); ctx.fill(); });
    ctx.restore();
  }

  function clearCache() { hcache = {}; hkeys = []; gmemo = {}; pcache = {}; pN = 0; bcache = {}; lcache = {}; scache = {}; sN = 0; lineMemo = {}; glowSprites = {}; if (typeof WeakMap !== 'undefined') tmemo = new WeakMap(); }

  KG.IsleArt = {
    drawIsle: drawIsle, drawThing: drawThing, drawLantern: drawLantern, drawVine: drawVine, drawPlatform: drawPlatform,
    drawTrail: drawTrail, drawAim: drawAim, drawPuff: drawPuff, drawFirefly: drawFirefly, drawSnowflake: drawSnowflake, drawHomeBadge: drawHomeBadge,
    drawIcon: drawIcon, drawHintHand: drawHintHand,
    dotLayout: function (n, numeral) { return dotLayout(n, numeral); }, thingTop: thingTop, lanternH: lanternH, isleBox: isleBox,
    padRx: padRx, padRy: padRy, variant: isleVariant, trailLength: function (pts) { return trailDots(pts).L; },
    pal: function (n) { return pal(n) || null; }, lineOf: function (c) { var p = typeof c === 'string' ? pal(c) : c; return p ? lineOf(p) : null; },
    contrast: contrast, PALETTE: FALLBACK, PAD: PAD, ISLE: ISLE, GOLD: GOLD, SIGN: SIGN, STAKE: STAKE, COCO: COCO, SNOW: SNOW, JAR: JAR, DECK: DECK,
    STONE_FOLD: STONE_FOLD, petalCount: function (seed) { return FLV[isleVariant(seed)].n; }, FONT: FONT, INK: INK,
    OBJS: OBJS, SHAPES: SHAPES, ANIMALS: ANIMALS, HOMES: HOMES, KINDS: KINDS, SMALL: SMALL,
    thingKey: thingKey, clearCache: clearCache, stats: stats
  };
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
