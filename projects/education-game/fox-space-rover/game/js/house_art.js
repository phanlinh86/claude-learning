/* Rin's Moon Rover — MR.HouseArt (character artist B), DESIGN §0.2 / §0.3 / §4.3. Pure canvas code, node-safe at load
 * (no DOM touched until the first draw). The code identifiers are the bakery game's (house = a moon-base dome, cookies =
 * the counting stars, chimney = the dome's antenna ball); the art is the moon base.
 *
 *   drawHouse(ctx, S, opt)             a moon-base DOME, S = width (height ≈ 0.94·S incl. the antenna). ORIGIN = the DOOR point
 *                                      = bottom-centre of the dome. A light-blue glass dome on a round base ring, a sliding
 *                                      airlock at the bottom centre, an antenna with a cream ball on the right shoulder.
 *                                      opt = { seed (antenna style 0..2, porthole layout 0..2, accessory 0..4: solar panel /
 *                                      beacon / vent … calm neutrals only), color (answer colour name: the ring's stripe + the
 *                                      airlock door in that colour + a round colour-blob plaque on the glass) | null, sign:
 *                                      thing | null (sign mode: a cream board over the door shows the thing; board 0.70 × 0.56·S),
 *                                      door 0..1 (the two airlock halves slide apart), lit 0..1 (warm glow inside the glass +
 *                                      portholes), glow 0..1 (hint: warm outline), active 0..1 (soft ring on the ground + a little
 *                                      lift), squash (scaleY, 1 = none; x widens to keep the volume), snow 0..1 (snow cap), alpha,
 *                                      lang ('@odd') }
 *   houseBox(S, opt)                   { x0, y0, x1, y1, w, h, signC:[x,y], signR, signW, signH, chimney:[x,y] (antenna ball),
 *                                      door:{x0,y0,x1,y1}, windows:[[x,y]…] (portholes) } relative to the door point
 *                                      (opt.color → signC/signR = the colour plaque)
 *   drawThing(ctx, thing, size, opt)   size = box height in px; ORIGIN = BOTTOM-CENTRE. thing.kind ∈ KINDS:
 *       treat {obj ∈ gem|planetball|rocket|lantern|balloon (old cupcake|macaron|donut|cakepop|jelly map onto them), color}
 *       · shape {shape, color} (a glossy space-candy tile) · cookies {n 1–12} (n golden stars on a night tray) · dots {n, numeral}
 *       · tile {text | n} ('@odd' / '@even' → the word in opt.lang / MR.lang) · animal {animal} · home {home} · blob {color}
 *       (a round paint planet). big:false → drawn at size × 0.6.  opt = { glow 0..1, wiggle −1..1, rot, alpha, count (dots /
 *       stars: the first `count` are ringed while counted aloud), shadow (default true), direct (skip the bitmap cache), lang }
 *   drawHomeBadge(ctx, home, r, opt)   farm|sea|ice|jungle|savanna; opt { a, pop }            (centred)
 *   drawSnowflake(ctx, r, rot, a)      centred
 *   drawIcon(ctx, choice, size)        centred in a size × size box: any thing, {kind:'color', color}, {kind:'number', n},
 *                                      {kind:'home', home}, {kind:'size', big, thing?}, {kind:'letter', text}
 *   drawHintHand(ctx, x, y, press, alpha, size?)  fingertip at (x, y), points UP-LEFT (space-suit cuff)
 *   drawHeartPuff(ctx, r, a)           a soft pink-white heart-shaped puff, centred, r = half width
 *   drawSprinkle(ctx, kind, r, rot)    kind 0..5 (0–2 four-point twinkles, 3–5 round sparkles; colour = kind), r = half size;
 *                                      pastels (HSL S ≤ 0.5)
 *   dotLayout(n, numeral), cookieLayout(n) → { n, rs, pts } centres in the 100-unit box (origin bottom-centre, y up negative)
 *   thingTop(thing, size) → px above the origin where the thing's top is
 *   Helpers: pal, lineOf, contrast, PALETTE, KINDS, TREATS, SHAPES, ANIMALS, HOMES, SMALL, HOUSE, SIGN, INK, SPRINKLES,
 *            GUMS, GROUNDS, thingKey, variant, houseStyle, clearCache, stats
 *
 * Things are designed in a 100-unit box (x −50..50, y −50..50) and shifted so their foot sits on the origin. Paths are
 * cached as Path2D. In a browser every thing is rasterised once per thing + device-px bucket (×1.1 steps); every dome body
 * (glass, ring, portholes, antenna, accessory, the sign board with its thing, snow) once per (seed variant, colour, sign key,
 * snow quarter, device-px bucket). Door, lit glow, hint glow, active and squash are drawn per frame on top.
 * Without `document` everything is drawn as vectors (unit tests).
 */
(function (G) {
  'use strict';
  var MR = G.MR = G.MR || {};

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
  var NEUTRAL = { lilac: { base: '#B9B0E0', dark: '#7F74B4', light: '#DCD7F2' } };   // the size topic's moon gems (not an answer)
  var GROUNDS = ['#ECE6DA', '#F1E6CB', '#EBDCC9', '#E1E6EC'];   // moon dust per planet (spring, summer, autumn, winter)
  var TABLE = GROUNDS[0];
  var HOUSE = {
    glass: '#D8ECF7', glassTop: '#EEF7FC', glassA: 0.85, rim: '#FFFFFF', glassLine: '#7C8FB0', strut: '#B4CFE4',
    ring: '#D4D2E0', ringShade: '#AEABC4', ringLine: '#6E6B8E', ringLight: '#ECEBF4', stripe: '#BEBAD4',
    door: '#BDBAD2', doorDark: '#9C98B8', doorLine: '#6E6B8E', inside: '#3A3658', insideLow: '#5A5482',
    port: '#6D7A9C', portLight: '#9AA8C4', lit: '#FFE7A8', litLight: '#FFF6DA',
    antenna: '#8A86A6', ball: '#FFF4D6', ballLine: '#A39A7E', panel: '#56618A', panelLine: '#3E4566', panelGrid: '#AEB8D6'
  };
  var SNOWC = { base: '#F7F9FC', shade: '#D3DCE8', line: '#A5B3C6' };
  var SIGN = { base: '#F3EEDF', dark: '#DCD4C0', light: '#FFFCF3', line: '#8E88A8' };
  var POST = { base: '#B9B4CE', dark: '#9893B2', light: '#D9D6E6', line: '#6E6B8E' };
  var STAR = { base: '#FFD86B', dark: '#E0AE3C', light: '#FFF0B8', line: '#9A6E12' };
  var CREAM_TRAY = { base: '#FFF6E2', dark: '#EADCC0', light: '#FFFFFF', line: '#9C8E6E' };
  var NIGHT = { base: '#3B4280', dark: '#2A2F62', light: '#5A62A0', line: '#24284E' };
  var CREAM = { base: '#FFF4D6', dark: '#E6D9B8', light: '#FFFFFF', line: '#9C9276' };
  var TRIM = { base: '#A9A3C4', dark: '#8A84A8', light: '#D6D2E6', line: '#5E5A7E' };
  var INK = '#3A3640';
  var SHADOW = '58,54,92';
  var GUMS = ['#E6E1D0', '#D5DBE6', '#DFD8E6', '#D8E2DA', '#E6DCD4'];   // calm accent tints for the dome details (never an answer)
  var SPRINKLES = ['#EDD3D9', '#CFE5D8', '#ECE6CE', '#CFDDEA', '#DCD2E8', '#EEDDD2'];   // pastels, HSL saturation ≤ 0.5
  var TREATS = ['gem', 'planetball', 'rocket', 'lantern', 'balloon'];
  var TREAT_ALIAS = { cupcake: 'gem', macaron: 'planetball', donut: 'rocket', cakepop: 'lantern', jelly: 'balloon' };
  var SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'oval', 'rect', 'diamond'];
  var ANIMALS = ['cow', 'pig', 'sheep', 'duck', 'hen', 'horse', 'goat', 'crab', 'penguin', 'lion', 'monkey', 'fishbowl'];
  var HOMES = ['farm', 'sea', 'ice', 'jungle', 'savanna'];
  var KINDS = ['treat', 'shape', 'cookies', 'dots', 'tile', 'animal', 'home', 'blob'];
  var SMALL = 0.6;
  var WORDS = { en: { odd: 'odd', even: 'even' }, vi: { odd: 'lẻ', even: 'chẵn' } };

  // ---------------------------------------------------------------- colour helpers
  function rgb(h) { h = String(h).replace('#', ''); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
  function mix(a, b, t) {
    var A = rgb(a), B = rgb(b), o = '#';
    for (var i = 0; i < 3; i++) { var v = Math.round(A[i] + (B[i] - A[i]) * t); o += (v < 16 ? '0' : '') + v.toString(16); }
    return o.toUpperCase();
  }
  function rgba(hex, a) { var c = rgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (+a).toFixed(3) + ')'; }
  function sh(a) { return 'rgba(' + SHADOW + ',' + (+a).toFixed(3) + ')'; }
  function clamp01(v) { v = +v || 0; return v < 0 ? 0 : v > 1 ? 1 : v; }
  function num(v, d) { v = +v; return isFinite(v) ? v : d; }
  function okHex(h) { return /^#[0-9A-Fa-f]{6}$/.test(h || ''); }
  function pal(name) {
    var P = MR.PALETTE, c = P && P[name] && okHex(P[name].base) && okHex(P[name].dark) && okHex(P[name].light) ? P[name] : (FALLBACK[name] || NEUTRAL[name]);
    return c || null;
  }
  function lum(h) { var c = rgb(h).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function minGround(l) { var m = 99; GROUNDS.forEach(function (g) { m = Math.min(m, contrast(l, g)); }); return m; }
  var LINES = { '#FFD23F': '#7A5600', '#FF9A2E': '#8A4600', '#FF8FC0': '#9A3A6A', '#4CC26B': '#1E6A34' }, lineMemo = {};
  /** outline of an answer colour: a darker tone of the fill, ≥ 3:1 against every moon-dust ground */
  function lineOf(c) {
    var k = String(c.base).toUpperCase() + c.dark;
    if (lineMemo[k]) return lineMemo[k];
    var l = LINES[String(c.base).toUpperCase()] || c.dark, i = 0;
    while (minGround(l) < 3.05 && i++ < 12) l = mix(l, '#1E1812', 0.14);
    return (lineMemo[k] = l);
  }
  function shadeOf(c) { return mix(c.base, c.dark, 0.34); }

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
  function canDOM() { return typeof document !== 'undefined' && !!document.createElement; }
  function makeCanvas(w, h) {
    var c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c;
  }
  function devScale(ctx) {
    var m = null;
    try { m = ctx.getTransform ? ctx.getTransform() : null; } catch (e) { m = null; }
    var k = m ? Math.max(Math.hypot(m.a, m.b), Math.hypot(m.c, m.d)) : 0;
    return k > 0 && isFinite(k) ? k : (G.devicePixelRatio || 1);
  }
  var BK = 1.1, LBK = Math.log(BK);
  function bucket(px, lo, hi) { px = Math.max(lo, Math.min(hi, px)); return Math.pow(BK, Math.ceil(Math.log(px) / LBK - 1e-9)); }
  var stats = { thingBuilt: 0, thingHit: 0, houseBuilt: 0, houseHit: 0 };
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

  // ================================================================= SHAPES (a chunky glossy space-candy tile in the colour)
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
    circle:   function (t) { circ(t, 0, 0, 41); },
    square:   function (t) { rrect(t, -37, -37, 74, 74, 9); },
    triangle: function (t) { rpoly(t, [[0, -45], [48, 37], [-48, 37]], [9, 8, 8]); },
    star:     function (t) { rpoly(t, starPts(0, 3, 49, 22), [5, 2.5, 5, 2.5, 5, 2.5, 5, 2.5, 5, 2.5]); },
    heart:    heartS,
    oval:     function (t) { ell(t, 0, -2, 27, 43, 0); },
    rect:     function (t) { rrect(t, -48, -25, 96, 50, 9); },
    diamond:  function (t) { rpoly(t, [[0, -48], [35, -2], [0, 44], [-35, -2]], [7, 6, 7, 6]); }
  };
  function shapeOf(th) { return SHP[th.shape] ? th.shape : 'circle'; }
  var DEPTH = 7;   // tile thickness: the darker candy side shows below
  function drawShape(ctx, th, c) {
    var s = shapeOf(th), key = 'shp.' + s, b = SHP[s], bb = bbox(key, b), line = lineOf(c);
    // the candy's side (extruded, darker tone of the same colour)
    var side = mix(c.base, c.dark, 0.62);
    ctx.save(); ctx.translate(0, DEPTH);
    ctx.fillStyle = side; fillP(ctx, P(key, b)); ctx.strokeStyle = line; ctx.lineWidth = LW; strokeP(ctx, P(key, b));
    ctx.restore();
    ctx.save(); ctx.translate(0, DEPTH / 2); ctx.strokeStyle = side; ctx.lineWidth = DEPTH + 1; strokeP(ctx, P(key, b)); ctx.restore();
    // the glossy face
    cel(ctx, key, b, c, {
      s: 4.2, hl: false, lw: LW, line: line,
      inner: function (x) {
        // a soft bevel: light rim upper-left inside the edge
        x.save(); x.translate(2.2, 2.4); x.strokeStyle = rgba(mix(c.light, '#FFFFFF', 0.3), 0.75); x.lineWidth = 5; strokeP(x, P(key, b)); x.restore();
        x.save(); x.translate(2.2, 2.4); x.fillStyle = c.base; x.scale(0.94, 0.94); fillP(x, P(key, b)); x.restore();
        // a long glossy streak + a round gloss dot + a twinkle: reads as hard candy, not as a biscuit
        x.fillStyle = rgba('#FFFFFF', 0.62);
        x.beginPath(); ell(x, bb.x + bb.w * 0.32, bb.y + bb.h * 0.3, Math.max(2.4, bb.w * 0.13), Math.max(1.6, bb.h * 0.06), -0.75); x.fill();
        dot(x, bb.x + bb.w * 0.22, bb.y + bb.h * 0.45, Math.max(1.5, bb.w * 0.035), 'rgba(255,255,255,0.7)');
        sparkle(x, bb.x + bb.w * 0.62, bb.y + bb.h * 0.24, 4.2, 'rgba(255,255,255,0.95)');
      }
    });
  }

  // ================================================================= SPACE PARCELS (colour = the main body)
  var TR = {};
  // gem: a chunky faceted moon crystal (wide crown, pointed pavilion)
  var GEMP = [[-25, -34], [25, -34], [46, -11], [0, 42], [-46, -11]];
  var gmBody = function (t) { rpoly(t, GEMP, [6, 6, 5, 6, 5]); };
  TR.gem = { foot: 45, head: -37, draw: function (ctx, c) {
    var line = lineOf(c), lt = mix(c.base, c.light, 0.55), dk = mix(c.base, c.dark, 0.45);
    cel(ctx, 'gm.body', gmBody, c, { s: 0, hl: false, line: false });
    ctx.save(); clipP(ctx, P('gm.body', gmBody));
    // crown facets (light left, base centre, shade right) and pavilion facets
    ctx.fillStyle = lt; ctx.beginPath(); poly(ctx, [[-25, -34], [-10, -34], [-18, -11], [-46, -11]]); ctx.fill();
    ctx.fillStyle = mix(c.base, c.light, 0.25); ctx.beginPath(); poly(ctx, [[-10, -34], [10, -34], [18, -11], [-18, -11]]); ctx.fill();
    ctx.fillStyle = dk; ctx.beginPath(); poly(ctx, [[10, -34], [25, -34], [46, -11], [18, -11]]); ctx.fill();
    ctx.fillStyle = mix(c.base, c.light, 0.18); ctx.beginPath(); poly(ctx, [[-46, -11], [-18, -11], [0, 42]]); ctx.fill();
    ctx.fillStyle = mix(c.base, c.dark, 0.25); ctx.beginPath(); poly(ctx, [[18, -11], [46, -11], [0, 42]]); ctx.fill();
    // the facet lines
    ctx.strokeStyle = rgba(mix(c.light, '#FFFFFF', 0.4), 0.85); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-46, -11); ctx.lineTo(46, -11); ctx.moveTo(-10, -34); ctx.lineTo(-18, -11); ctx.lineTo(0, 42);
    ctx.moveTo(10, -34); ctx.lineTo(18, -11); ctx.lineTo(0, 42); ctx.stroke();
    // a glint
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); poly(ctx, [[-22, -31], [-14, -31], [-19, -16], [-34, -16]]); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = line; ctx.lineWidth = LW; strokeP(ctx, P('gm.body', gmBody));
    sparkle(ctx, 22, -26, 6, 'rgba(255,255,255,0.95)');
    sparkle(ctx, -6, 12, 3.4, 'rgba(255,255,255,0.7)');
  } };
  // planetball: a round ball with a cream ring around it
  var pbBall = function (t) { circ(t, 0, 2, 37); };
  function ringArc(ctx, back) {
    ctx.beginPath(); ctx.ellipse(0, 4, 51, 12, -0.32, back ? Math.PI : 0, back ? TAU : Math.PI);
  }
  TR.planetball = { foot: 43, head: -38, draw: function (ctx, c) {
    var line = lineOf(c);
    // back half of the ring
    ringArc(ctx, true); ctx.strokeStyle = CREAM.line; ctx.lineWidth = 10; ctx.stroke();
    ringArc(ctx, true); ctx.strokeStyle = CREAM.dark; ctx.lineWidth = 6.4; ctx.stroke();
    cel(ctx, 'pb.ball', pbBall, c, { s: 6, hl: [-14, -18, 11, 6.5, -0.6], line: line, inner: function (x) {
      // soft bands + a crater: a little planet
      x.strokeStyle = rgba(c.light, 0.45); x.lineWidth = 5;
      x.beginPath(); x.moveTo(-40, -8); x.quadraticCurveTo(0, -18, 40, -12); x.moveTo(-40, 18); x.quadraticCurveTo(0, 10, 40, 14); x.stroke();
      dot(x, 14, 22, 5, rgba(c.dark, 0.35)); dot(x, 13, 21, 3.4, rgba(c.light, 0.45));
    } });
    // front half of the ring over the ball
    ringArc(ctx, false); ctx.strokeStyle = CREAM.line; ctx.lineWidth = 10; ctx.stroke();
    ringArc(ctx, false); ctx.strokeStyle = CREAM.base; ctx.lineWidth = 6.4; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, 3, 50, 11, -0.32, 0.35, 1.3); ctx.stroke();
  } };
  // rocket: a toy rocket, body in the colour, cream window, lilac-grey fins, a cream puff below
  var rkBody = function (t) { t.moveTo(0, -50); t.bezierCurveTo(16, -40, 21, -16, 19, 12); t.quadraticCurveTo(18, 27, 12, 30); t.lineTo(-12, 30); t.quadraticCurveTo(-18, 27, -19, 12); t.bezierCurveTo(-21, -16, -16, -40, 0, -50); t.closePath(); };
  var rkFinL = function (t) { rpoly(t, [[-16, 2], [-33, 26], [-32, 37], [-15, 29]], [3, 4, 3, 2]); };
  var rkFinR = function (t) { rpoly(t, [[16, 2], [33, 26], [32, 37], [15, 29]], [3, 4, 3, 2]); };
  var rkNoz = function (t) { rrect(t, -10, 28, 20, 8, 3); };
  var rkWin = function (t) { circ(t, 0, -12, 10); };
  TR.rocket = { foot: 47, head: -52, draw: function (ctx, c) {
    // a cream puff under the nozzle (never a flame: orange / yellow are answer colours)
    [[-12, 41, 6.5], [0, 43, 7.5], [12, 41, 6.5]].forEach(function (p) { dot(ctx, p[0], p[1], p[2] + 1.6, CREAM.line); });
    [[-12, 41, 6.5], [0, 43, 7.5], [12, 41, 6.5]].forEach(function (p) { dot(ctx, p[0], p[1], p[2], '#FFFDF6'); });
    cel(ctx, 'rk.finL', rkFinL, TRIM, { s: 2.4, line: TRIM.line, lw: 3, hl: false });
    cel(ctx, 'rk.finR', rkFinR, TRIM, { s: 2.4, line: TRIM.line, lw: 3, hl: false });
    cel(ctx, 'rk.noz', rkNoz, TRIM, { s: 1.6, line: TRIM.line, lw: 2.8, hl: false });
    cel(ctx, 'rk.body', rkBody, c, { s: 5, hl: [-8, -30, 4, 10, 0.15], inner: function (x) {
      x.strokeStyle = rgba(mix(c.light, '#FFFFFF', 0.3), 0.8); x.lineWidth = 3; x.beginPath(); x.moveTo(-18, 10); x.quadraticCurveTo(0, 14, 18, 10); x.stroke();
    } });
    cel(ctx, 'rk.win', rkWin, CREAM, { s: 2.6, line: TRIM.line, lw: 3.2, hl: [-3, -16, 3.4, 2.2, -0.6] });
    ctx.strokeStyle = TRIM.base; ctx.lineWidth = 2.2; ctx.beginPath(); circ(ctx, 0, -12, 7); ctx.stroke();
    sparkle(ctx, 3, -10, 3, 'rgba(255,255,255,0.95)');
  } };
  // lantern: a round star lantern (paper ribs in the colour, a glowing cream star in the middle, lilac-grey caps + handle)
  var lnBody = function (t) { ell(t, 0, 5, 38, 30, 0); };
  var lnTop = function (t) { rrect(t, -15, -30, 30, 8, 3); };
  var lnBot = function (t) { rrect(t, -13, 33, 26, 7, 3); };
  var lnStar = function (t) { rpoly(t, starPts(0, 6, 15, 7), 1.6); };
  TR.lantern = { foot: 45, head: -49, draw: function (ctx, c) {
    ctx.strokeStyle = TRIM.line; ctx.lineWidth = 6.4; ctx.beginPath(); ctx.moveTo(-10, -29); ctx.quadraticCurveTo(0, -56, 10, -29); ctx.stroke();
    ctx.strokeStyle = TRIM.base; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-10, -29); ctx.quadraticCurveTo(0, -56, 10, -29); ctx.stroke();
    cel(ctx, 'ln.body', lnBody, c, { s: 5.4, hl: [-20, -10, 6, 9, 0.4], inner: function (x) {
      x.strokeStyle = rgba(c.dark, 0.32); x.lineWidth = 2.4; x.beginPath();
      [-24, -9, 9, 24].forEach(function (fx) { x.moveTo(fx * 0.5, -25); x.quadraticCurveTo(fx * 1.45, 5, fx * 0.5, 35); });
      x.stroke();
      var gr = x.createRadialGradient(0, 6, 2, 0, 6, 24); gr.addColorStop(0, 'rgba(255,246,214,0.85)'); gr.addColorStop(1, 'rgba(255,246,214,0)');
      x.fillStyle = gr; x.beginPath(); circ(x, 0, 6, 24); x.fill();
    } });
    cel(ctx, 'ln.star', lnStar, CREAM, { s: 1.6, line: mix(c.dark, '#3A3048', 0.2), lw: 2.4, hl: false });
    cel(ctx, 'ln.top', lnTop, TRIM, { s: 1.8, line: TRIM.line, lw: 2.8, hl: false });
    cel(ctx, 'ln.bot', lnBot, TRIM, { s: 1.6, line: TRIM.line, lw: 2.8, hl: false });
  } };
  // balloon: a round balloon in the colour on a short string
  var blBody = function (t) { t.moveTo(0, 22); t.bezierCurveTo(-22, 18, -36, 0, -35, -18); t.bezierCurveTo(-34, -40, -18, -52, 0, -52); t.bezierCurveTo(18, -52, 34, -40, 35, -18); t.bezierCurveTo(36, 0, 22, 18, 0, 22); t.closePath(); };
  var blKnot = function (t) { rpoly(t, [[0, 19], [6, 28], [-6, 28]], 2); };
  TR.balloon = { foot: 48, head: -54, draw: function (ctx, c) {
    ctx.strokeStyle = HOUSE.antenna; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(0, 27); ctx.bezierCurveTo(7, 33, -7, 40, 1, 47); ctx.stroke();
    cel(ctx, 'bl.knot', blKnot, c, { s: 1.4, hl: false, lw: 2.6 });
    cel(ctx, 'bl.body', blBody, c, { s: 6, hl: [-16, -32, 7, 12, 0.45], inner: function (x) {
      dot(x, -8, -44, 2.6, 'rgba(255,255,255,0.8)');
      x.strokeStyle = rgba(mix(c.light, '#FFFFFF', 0.4), 0.6); x.lineWidth = 2.4; x.beginPath(); x.ellipse(0, -16, 26, 30, 0, 0.2, 1.1); x.stroke();
    } });
  } };
  function treatOf(th) { var o = TREAT_ALIAS[th.obj] || th.obj; return TR[o] ? o : 'gem'; }

  // ================================================================= STARS (cookies kind: n golden stars on a round night tray)
  var plOuter = function (t) { ell(t, 0, 1, 50, 48, 0); };
  var COOKR = { e: [0, 1, 44.5, 41.5], cap: 17 };
  var ccache = {}, COPT = { 3: [[1, 2]], 5: [[2, 1, 2]], 7: [[2, 3, 2]] };   // star-friendly extra layouts (bigger stars)
  function cookieLayoutC(n) {
    n = Math.max(1, Math.min(12, Math.round(num(n, 1))));
    if (ccache[n]) return ccache[n];
    var best = null;
    DOPT[n].concat(COPT[n] || []).forEach(function (rows) { var u = unitPts(rows), rs = fitR(u, COOKR); if (!best || rs > best.rs + 0.3) best = { u: u, rs: rs }; });
    var rs = n === 1 ? 28 : best.rs;
    return (ccache[n] = { n: n, rs: rs, pts: best.u.map(function (p) { return [p[0] * rs, 1 + p[1] * rs]; }) });
  }
  function cookieLayout(n) { var L = cookieLayoutC(n); return { n: L.n, rs: L.rs, pts: L.pts.map(function (p) { return [p[0], p[1] - 48]; }) }; }
  function starPath(t, x, y, r) { rpoly(t, starPts(x, y + r * 0.08, r, r * 0.5), r * 0.16); }
  function goldStar(ctx, x, y, rs) {
    var r = rs * 1.2;
    // soft glow
    var gr = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * 1.3);
    gr.addColorStop(0, 'rgba(255,224,130,0.55)'); gr.addColorStop(1, 'rgba(255,224,130,0)');
    ctx.fillStyle = gr; ctx.beginPath(); circ(ctx, x, y, r * 1.3); ctx.fill();
    ctx.fillStyle = STAR.base; ctx.beginPath(); starPath(ctx, x, y, r); ctx.fill();
    ctx.save(); ctx.beginPath(); starPath(ctx, x, y, r); ctx.clip();
    ctx.fillStyle = mix(STAR.base, STAR.dark, 0.6); ctx.beginPath(); starPath(ctx, x + r * 0.12, y + r * 0.14, r); ctx.fill();
    ctx.fillStyle = STAR.base; ctx.beginPath(); starPath(ctx, x - r * 0.04, y - r * 0.05, r * 0.95); ctx.fill();
    oval(ctx, x - r * 0.3, y - r * 0.28, r * 0.2, r * 0.1, -0.7, rgba(STAR.light, 0.95));
    ctx.restore();
    ctx.strokeStyle = STAR.line; ctx.lineWidth = Math.max(1.4, Math.min(3, r * 0.13)); ctx.beginPath(); starPath(ctx, x, y, r); ctx.stroke();
    // a tiny smile (+ eyes when there is room)
    var fy = y + r * 0.12;
    if (rs >= 10) { dot(ctx, x - r * 0.17, fy - r * 0.06, r * 0.075, '#5A3E1A'); dot(ctx, x + r * 0.17, fy - r * 0.06, r * 0.075, '#5A3E1A'); }
    ctx.strokeStyle = '#5A3E1A'; ctx.lineWidth = Math.max(0.9, r * 0.06);
    ctx.beginPath(); ctx.arc(x, fy + r * 0.04, r * 0.14, 0.25, Math.PI - 0.25); ctx.stroke();
  }
  function drawCookies(ctx, th) {
    var L = cookieLayoutC(th.n);
    // QA-V P2-1: a light cream tray so the gold stars read as separate stars (the night tray made one blob)
    cel(ctx, 'ck.plate2', plOuter, CREAM_TRAY, { s: 3, line: TRIM.line, lw: 3, hl: false, inner: function (x) {
      x.strokeStyle = rgba('#FFFFFF', 0.9); x.lineWidth = 3; x.beginPath(); ell(x, 0, 1, 46.5, 44.5, 0); x.stroke();
    } });
    L.pts.forEach(function (p) { goldStar(ctx, p[0], p[1], L.rs); });
  }
  function drawRings(ctx, L, count) {   // counted dots / stars get a white + gold ring (vector overlay, never cached)
    var n = Math.min(count, L.n);
    for (var i = 0; i < n; i++) {
      var p = L.pts[i], rr = L.rs * 1.32 + 1;
      ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = Math.max(2, L.rs * 0.36);
      ctx.beginPath(); circ(ctx, p[0], p[1], rr); ctx.stroke();
      ctx.strokeStyle = 'rgba(240,170,40,0.95)'; ctx.lineWidth = Math.max(1.2, L.rs * 0.2);
      ctx.beginPath(); circ(ctx, p[0], p[1], rr); ctx.stroke();
    }
  }

  // ================================================================= COLOUR BLOB (a round paint planet)
  var blobP = function (x) {
    var pts = [];
    for (var j = 0; j < 12; j++) { var a = j * TAU / 12, r = 41 + (j % 3 === 0 ? 2.5 : j % 3 === 1 ? -1.5 : 0.5); pts.push([Math.cos(a) * r, 2 + Math.sin(a) * r * 0.97]); }
    smooth(x, pts);
  };
  var moonP = function (x) { circ(x, 37, -33, 7.5); };
  function drawBlob(ctx, c) {
    cel(ctx, 'bl.blob', blobP, c, { s: 5.5, hl: [-17, -18, 12, 7, -0.6], inner: function (x) {
      // soft paint craters
      [[14, 14, 8], [-20, 18, 5.5], [22, -10, 4.5]].forEach(function (p) {
        dot(x, p[0] + 1, p[1] + 1.2, p[2], rgba(c.dark, 0.32)); dot(x, p[0], p[1], p[2] * 0.82, rgba(mix(c.base, c.light, 0.45), 0.9));
      });
      // a paint drip swirl
      x.strokeStyle = rgba(mix(c.light, '#FFFFFF', 0.35), 0.7); x.lineWidth = 3.2; x.beginPath(); x.arc(0, 2, 31, 2.3, 3.0); x.stroke();
    } });
    cel(ctx, 'bl.moon', moonP, c, { s: 1.6, lw: 2.6, hl: [35, -35, 2.2, 1.4, -0.6] });
    dot(ctx, 4, -28, 2.6, 'rgba(255,255,255,0.75)'); sparkle(ctx, 14, -26, 5, 'rgba(255,255,255,0.95)');
  }
  // ================================================================= MOON SIGNPOST (dots + tiles)
  // dots sign: a round cream disc on a short lilac-grey post. With a numeral: a taller tablet, numeral on top, dots below.
  var sgDisc = function (t) { circ(t, 0, -9, 41); };
  var sgTall = function (t) { rrect(t, -43, -51, 86, 86, 24); };
  var sgWide = function (t) { rrect(t, -49, -36, 98, 64, 26); };
  var SIGNS = {
    disc: { path: sgDisc, key: 'sg.disc', inner: function (t) { circ(t, 0, -9, 34.5); }, postTop: 26 },
    tall: { path: sgTall, key: 'sg.tall', inner: function (t) { rrect(t, -37, -45, 74, 74, 19); }, postTop: 30 },
    wide: { path: sgWide, key: 'sg.wide', inner: function (t) { rrect(t, -43, -30, 86, 52, 21); }, postTop: 24 }
  };
  var sgPost = function (t) { rrect(t, -6.5, 14, 13, 36, 4); };
  function drawSign(ctx, kind) {
    var S = SIGNS[kind];
    cel(ctx, 'sg.post', sgPost, POST, { s: 2.4, line: POST.line, lw: 2.8, hl: false });
    cel(ctx, S.key, S.path, SIGN, {
      s: 4.2, line: SIGN.line, lw: LW, hl: false,
      inner: function (x) {
        // a soft inner rim (a panel), a soft gloss: keeps the face calm for the dots
        x.strokeStyle = rgba('#C9C2D8', 0.9); x.lineWidth = 2; strokeP(x, P(S.key + '.in', S.inner));
        oval(x, -20, kind === 'wide' ? -24 : -38, 11, 4, -0.35, 'rgba(255,255,255,0.8)');
      }
    });
    var by = kind === 'tall' ? -46 : kind === 'wide' ? -31 : -45;
    dot(ctx, 0, by, 2.6, '#B4AECB'); dot(ctx, -0.6, by - 0.7, 0.9, 'rgba(255,255,255,0.8)');   // a bolt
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
  var DREG = { disc: { e: [0, -9, 33, 33], cap: 11 }, tall: { r: [-36, -9, 36, 28], cap: 8.6 } };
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
    var R = DREG[numeral ? 'tall' : 'disc'], best = null;
    DOPT[n].forEach(function (rows) { var u = unitPts(rows), rs = fitR(u, R); if (!best || rs > best.rs + 0.3) best = { u: u, rs: rs }; });
    var rs = n === 1 ? (numeral ? 10 : 15) : best.rs;
    var cx = R.e ? R.e[0] : (R.r[0] + R.r[2]) / 2, cy = R.e ? R.e[1] : (R.r[1] + R.r[3]) / 2;
    return (lcache[key] = { n: n, rs: rs, pts: best.u.map(function (p) { return [cx + p[0] * rs, cy + p[1] * rs]; }) });
  }
  function dotLayout(n, numeral) {   // public: origin = bottom-centre of the 100 box (foot at y 0)
    var L = dotLayoutC(n, numeral);
    return { n: L.n, rs: L.rs, pts: L.pts.map(function (p) { return [p[0], p[1] - 50]; }) };
  }
  function inkDot(ctx, x, y, rs) {
    dot(ctx, x + rs * 0.08, y + rs * 0.12, rs, 'rgba(90,84,120,0.25)');   // a tiny shadow
    dot(ctx, x, y, rs, INK);
    dot(ctx, x - rs * 0.32, y - rs * 0.34, rs * 0.28, 'rgba(255,255,255,0.55)');
  }
  function drawDots(ctx, th) {
    var numeral = !!th.numeral, L = dotLayoutC(th.n, numeral);
    drawSign(ctx, numeral ? 'tall' : 'disc');
    if (numeral) signText(ctx, String(L.n), 0, -28, 64, 27, INK);
    L.pts.forEach(function (p) { inkDot(ctx, p[0], p[1], L.rs); });
  }
  // ---- tiles (text on the sign)
  function tileText(th, lang) {
    var s = th.text != null ? String(th.text) : th.n != null ? String(th.n) : '?';
    if (th.lang === 'vi' || th.lang === 'en') lang = th.lang;
    if (s.charAt(0) === '@') {   // '@odd' / '@even': the word in the current language
      var w = s.slice(1), L = lang === 'vi' ? 'vi' : lang === 'en' ? 'en' : (MR.lang === 'vi' ? 'vi' : 'en'), got = null;
      try { if (MR.I18N && typeof MR.I18N.word === 'function') got = MR.I18N.word(L, w); } catch (e) { got = null; }
      s = typeof got === 'string' && got ? got : (WORDS[L][w] || w);
    }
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
    if (asc + desc > maxH * 1.08) {   // tall glyphs (Vietnamese stacked marks "ẵ", "Ặ") also fit the height
      var f = maxH * 1.08 / (asc + desc); px *= f; asc *= f; desc *= f; ctx.font = glyphFont(px);
    }
    var by = y + (asc - desc) / 2;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = col; ctx.lineWidth = Math.max(0.6, px * 0.06);
    ctx.fillStyle = col; ctx.fillText(txt, x, by); if (ctx.strokeText) ctx.strokeText(txt, x, by);
  }
  function tileSign(txt) { return txt.length <= 2 ? 'disc' : 'wide'; }
  function drawTile(ctx, th, lang) {
    var txt = tileText(th, lang), n = txt.length, kind = tileSign(txt);
    drawSign(ctx, kind);
    if (kind === 'disc') signText(ctx, txt, 0, -9, n <= 1 ? 54 : 60, n <= 1 ? 40 : 33, INK);
    else signText(ctx, txt, 0, -4, 84, n <= 3 ? 34 : 30, INK);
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
    var A = MR.Assets;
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
  function kindOf(th) { return KINDS.indexOf(th && th.kind) >= 0 ? th.kind : 'treat'; }
  function colOf(th, d) { return pal(th.color) || FALLBACK[d || 'red']; }
  function homeOf(th) { return BADGE[th.home] ? th.home : 'farm'; }
  function thingKey(t, lang) {
    if (!t) return '?';
    var k = kindOf(t);
    return [k, t.color || '', k === 'treat' ? treatOf(t) : t.obj || '', t.shape || '', t.n != null ? t.n : '', t.numeral ? 'N' : '', t.animal || '', t.home || '',
      k === 'tile' ? tileText(t, lang) : '', t.big === false ? 's' : ''].join(':');
  }
  /** design-unit y of the thing's foot (the point that sits on the origin) */
  function footOf(th) {
    var k = kindOf(th);
    if (k === 'treat') return TR[treatOf(th)].foot;
    if (k === 'shape') { var s = shapeOf(th), bs = bbox('shp.' + s, SHP[s]); return bs.y + bs.h + DEPTH + 1.4; }
    if (k === 'cookies') return 49;
    if (k === 'home') return 50;
    if (k === 'blob') return 45;
    return 50;
  }
  function headOf(th) {   // design-unit y of the thing's top
    var k = kindOf(th);
    if (k === 'treat') return TR[treatOf(th)].head;
    if (k === 'shape') { var s = shapeOf(th); return bbox('shp.' + s, SHP[s]).y - 1.5; }
    if (k === 'cookies') return -47;
    if (k === 'dots') return th.numeral ? -53 : -52;
    if (k === 'tile') return tileSign(tileText(th)) === 'disc' ? -52 : -38;
    if (k === 'home') return -50;
    if (k === 'blob') return -43;
    return -50;
  }
  /** many dots (≥ 7, no numeral) get a bigger sign so every dot stays countable on a phone */
  function bigDots(th) { return th && kindOf(th) === 'dots' && !th.numeral && num(th.n, 0) >= 7 ? 1.28 : 1; }
  function thingTop(thing, size) {
    if (!thing) return 0;
    var sc = (thing.big === false ? SMALL : 1) * bigDots(thing);
    return (footOf(thing) - headOf(thing)) * num(size, 90) * sc / 100;
  }
  function thingBody(ctx, th, img, lang) {
    var k = kindOf(th);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (k === 'treat') TR[treatOf(th)].draw(ctx, colOf(th));
    else if (k === 'shape') drawShape(ctx, th, colOf(th, 'blue'));
    else if (k === 'cookies') drawCookies(ctx, th);
    else if (k === 'dots') drawDots(ctx, th);
    else if (k === 'tile') drawTile(ctx, th, lang);
    else if (k === 'home') drawHomeBadge(ctx, homeOf(th), 46, {});
    else if (k === 'blob') drawBlob(ctx, colOf(th));
    else drawAnimal(ctx, th, img);
  }
  function langOf(o) { var l = (o && o.lang) || MR.lang || (MR.I18N && MR.I18N.lang) || 'en'; return l === 'vi' ? 'vi' : 'en'; }
  var BOXU = 132;   // sprite box in design units (100 + padding for outlines)
  function drawThing(ctx, thing, size, opt) {
    if (!ctx || !thing) return;
    size = num(size, 90); if (!(size > 0)) return;
    var o = opt || {}, sc = (thing.big === false ? SMALL : 1) * bigDots(thing), box = size * sc, s = box / 100;
    var alpha = o.alpha == null ? 1 : clamp01(num(o.alpha, 1)); if (alpha <= 0.001) return;
    var glow = clamp01(o.glow), wig = Math.max(-1, Math.min(1, num(o.wiggle, 0))), rot = num(o.rot, 0), count = Math.round(num(o.count, -1));
    var k = kindOf(thing), foot = footOf(thing), lang = langOf(o);
    ctx.save(); ctx.globalAlpha *= alpha;
    if (o.shadow !== false) {   // a soft contact shadow on the moon dust / tray
      var sw = k === 'dots' || k === 'tile' ? 0.2 : k === 'cookies' || k === 'home' ? 0.42 : k === 'treat' && treatOf(thing) === 'gem' ? 0.16 : 0.32;
      ctx.fillStyle = sh(0.24); ctx.beginPath(); ell(ctx, 0, 0, box * sw, box * 0.07, 0); ctx.fill();
      ctx.fillStyle = sh(0.16); ctx.beginPath(); ell(ctx, 0, 0, box * sw * 0.6, box * 0.04, 0); ctx.fill();
    }
    var r = wig * 0.3 + rot;
    if (r) ctx.rotate(r);
    if (wig) ctx.scale(1 + 0.04 * Math.abs(wig), 1 - 0.04 * Math.abs(wig));
    ctx.scale(s, s);
    ctx.translate(0, -foot);
    if (glow > 0.01) {
      var cy = (headOf(thing) + foot) / 2, R = 62 + 12 * glow, gr = ctx.createRadialGradient(0, cy, R * 0.25, 0, cy, R);
      gr.addColorStop(0, 'rgba(255,240,170,' + (0.85 * glow).toFixed(3) + ')');
      gr.addColorStop(0.6, 'rgba(255,224,130,' + (0.42 * glow).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(255,220,120,0)');
      ctx.fillStyle = gr; ctx.beginPath(); circ(ctx, 0, cy, R); ctx.fill();
    }
    var dev = devScale(ctx);
    var img = k === 'animal' ? assetImg('animals/' + animalOf(thing), AW * dev * s) : null;
    var done = false;
    if (canDOM() && !o.direct) {
      var key = 'th:' + thingKey(thing, lang) + '|' + (k === 'animal' ? (img ? 'i' : 'p') : '');
      done = boxSprite(ctx, key, BOXU, dev * s, function (g) { thingBody(g, thing, img, lang); }, 'thing');
    }
    if (!done) thingBody(ctx, thing, img, lang);
    if (count > 0 && k === 'dots') drawRings(ctx, dotLayoutC(thing.n, !!thing.numeral), count);
    if (count > 0 && k === 'cookies') drawRings(ctx, cookieLayoutC(thing.n), count);
    ctx.restore();
  }

  // ================================================================= DOMES (the "houses")
  // Design units: S = 100, origin = the door point (bottom-centre). Base ring x −54..54, y −26..0; glass dome = the upper half
  // of an ellipse centred (0, −22), rx 50, ry 68 (top y −90); the airlock porch x −18..18, y −34..0 with the door opening
  // x −12..12, y −28..0; the sign board x −35..35, y −89..−33 (sign mode); the colour plaque r 24 at (0, −58) (colour mode);
  // the antenna on the right shoulder with its ball at (48, −84); portholes on the ring at y −15.
  var HV = 45, hgeo = {};
  function variant(seed) {
    var s = num(seed, 0);
    if (s % 1 !== 0) s = Math.floor(Math.abs(s) * 7919);
    return Math.abs(Math.floor(s)) % HV;
  }
  var DCY = -22, DRX = 50, DRY = 68;
  var hDome = function (t) { t.moveTo(-DRX, DCY); t.ellipse(0, DCY, DRX, DRY, 0, Math.PI, TAU); t.lineTo(DRX, DCY + 2); t.lineTo(-DRX, DCY + 2); t.closePath(); };
  var hRing = function (t) { rrect(t, -54, -26, 108, 26, 9); };
  var hPorch = function (t) { t.moveTo(-18, 0); t.lineTo(-18, -22); t.arc(-6, -22, 12, Math.PI, Math.PI * 1.5); t.lineTo(6, -34); t.arc(6, -22, 12, Math.PI * 1.5, TAU); t.lineTo(18, 0); t.closePath(); };
  var hDoor = function (t) { t.moveTo(-12, 0); t.lineTo(-12, -20); t.quadraticCurveTo(-12, -28, -4, -28); t.lineTo(4, -28); t.quadraticCurveTo(12, -28, 12, -20); t.lineTo(12, 0); t.closePath(); };
  var hBoard = function (t) { rrect(t, -35, -89, 70, 56, 13); };
  var hBall = function (t) { circ(t, 48, -84, 5.6); };
  var BALL = [48, -84], ROOT = [41, -58];
  var PORTY = -14.5;
  var PORTS = [   // porthole layouts on the ring (either side of the airlock)
    [[-35, 5.4, 'o'], [35, 5.4, 'o']],
    [[-29, 4.4, 'o'], [-43, 4.4, 'o'], [29, 4.4, 'o'], [43, 4.4, 'o']],
    [[-36, 0, 'w'], [36, 0, 'w']]
  ];
  function portPath(p) { return function (t) { if (p[2] === 'w') rrect(t, p[0] - 8.5, PORTY - 5, 17, 10, 4.5); else circ(t, p[0], PORTY, p[1]); }; }
  function geoH(v) {
    if (hgeo[v]) return hgeo[v];
    var g = { v: v, roof: v % 3, win: Math.floor(v / 3) % 3, gum: Math.floor(v / 9) % 5 };
    g.ports = PORTS[g.win];
    return (hgeo[v] = g);
  }
  function plaque(colour) { return colour ? { c: [0, -58], r: 24 } : { c: [0, -61], r: 28 }; }
  function houseBox(S, opt) {
    S = num(S, 150); var k = S / 100, o = opt || {}, col = houseColour(o), pq = plaque(col);
    return {
      x0: -57 * k, y0: -92 * k, x1: 57 * k, y1: 2 * k, w: 114 * k, h: 94 * k,
      signC: [pq.c[0] * k, pq.c[1] * k], signR: pq.r * k, signW: (col ? 48 : 70) * k, signH: (col ? 48 : 56) * k,
      chimney: [BALL[0] * k, BALL[1] * k], door: { x0: -12 * k, y0: -28 * k, x1: 12 * k, y1: 0 },
      windows: PORTS[0].map(function (p) { return [p[0] * k, PORTY * k]; })
    };
  }
  function houseColour(o) { return pal(o.color) ? o.color : (o.sign && o.sign.kind === 'blob' && pal(o.sign.color) ? o.sign.color : null); }
  var RINGC = { base: HOUSE.ring, dark: HOUSE.ringShade, light: HOUSE.ringLight };
  var BALLC = { base: HOUSE.ball, dark: '#E8DDBE', light: '#FFFFFF' };
  function snowBand(ctx, build, d, th) {   // the region of a shape (shifted up d) that lies above the shape shifted down th
    ctx.save();
    ctx.translate(0, -d); ctx.beginPath(); build(ctx); ctx.clip();
    ctx.beginPath(); build(ctx); ctx.translate(0, d + th); build(ctx); ctx.translate(0, -th);
    ctx.fillStyle = SNOWC.base; ctx.fill('evenodd');
    ctx.strokeStyle = SNOWC.line; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.restore();
  }
  /** a soft bumpy snow pile sitting on a flat top edge (x0..x1 at y), h tall */
  function snowPile(ctx, x0, x1, y, h) {
    var n = Math.max(2, Math.round((x1 - x0) / 11)), w = (x1 - x0) / n;
    ctx.beginPath(); ctx.moveTo(x0 - 1.5, y + 1.6);
    ctx.quadraticCurveTo(x0 - 2, y - h * 0.6, x0 + w * 0.5, y - h * 0.8);
    for (var i = 1; i < n; i++) { var hx = x0 + w * (i + 0.5), hh = h * (i % 2 ? 1 : 0.8); ctx.quadraticCurveTo(x0 + w * i, y - h * 1.15 - (i % 2 ? 0.6 : 0), hx, y - hh); }
    ctx.quadraticCurveTo(x1 + 2, y - h * 0.6, x1 + 1.5, y + 1.6); ctx.closePath();
    ctx.fillStyle = SNOWC.base; ctx.fill(); ctx.strokeStyle = SNOWC.line; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ell(ctx, x0 + w * 0.9, y - h * 0.55, Math.min(4, w * 0.3), h * 0.18, -0.2); ctx.fill();
  }
  function snowLump(ctx, x, y, rx, ry) { ctx.fillStyle = SNOWC.base; ctx.strokeStyle = SNOWC.line; ctx.lineWidth = 1.6; ctx.beginPath(); ell(ctx, x, y, rx, ry, 0); ctx.fill(); ctx.stroke(); }
  /** the antenna (3 styles) from the right shoulder to the cream ball */
  function antenna(ctx, g, q) {
    var R = ROOT, B = BALL;
    ctx.lineCap = 'round';
    var mast = function (x) {
      x.beginPath(); x.moveTo(R[0], R[1]);
      if (g.roof === 2) {   // a springy coil mast
        for (var i = 1; i <= 6; i++) { var t = i / 6, mx = R[0] + (B[0] - R[0]) * t + (i < 6 ? (i % 2 ? 3 : -3) : 0), my = R[1] + (B[1] - R[1]) * t; x.lineTo(mx, my); }
      } else x.lineTo(B[0], B[1]);
    };
    mast(ctx); ctx.strokeStyle = HOUSE.ringLine; ctx.lineWidth = 5.2; ctx.stroke();
    mast(ctx); ctx.strokeStyle = HOUSE.ringLight; ctx.lineWidth = 2.4; ctx.stroke();
    // the foot of the mast on the glass
    cel(ctx, 'h.afoot', function (t) { circ(t, R[0], R[1], 3.6); }, RINGC, { s: 1, line: HOUSE.ringLine, lw: 2.2, hl: false });
    if (g.roof === 1) {   // two little cross bars with bead ends (a TV-style aerial)
      [[0.45, 6], [0.7, 4.5]].forEach(function (b) {
        var bx = R[0] + (B[0] - R[0]) * b[0], by = R[1] + (B[1] - R[1]) * b[0];
        ctx.strokeStyle = HOUSE.ringLine; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(bx - b[1], by + 1); ctx.lineTo(bx + b[1], by - 1); ctx.stroke();
        ctx.strokeStyle = HOUSE.ringLight; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(bx - b[1], by + 1); ctx.lineTo(bx + b[1], by - 1); ctx.stroke();
        dot(ctx, bx - b[1], by + 1, 1.9, HOUSE.ringLine); dot(ctx, bx + b[1], by - 1, 1.9, HOUSE.ringLine);
      });
    }
    if (g.roof === 0) {   // a plain mast with two small beads
      [0.38, 0.68].forEach(function (f) {
        var mx = R[0] + (B[0] - R[0]) * f, my = R[1] + (B[1] - R[1]) * f;
        dot(ctx, mx, my, 3, HOUSE.ringLine); dot(ctx, mx, my, 1.8, HOUSE.ringLight);
      });
    }
    cel(ctx, 'h.ball', hBall, BALLC, { s: 1.6, line: HOUSE.ballLine, lw: 2.6, hl: [46, -86, 1.8, 1.2, -0.6] });
    if (q > 0) snowLump(ctx, B[0], B[1] - 5, 4 + 2 * q, 1.6 + 1.2 * q);
  }
  /** the seeded accessory on the left: 0 solar panel on an arm · 1 beacon · 2 solar panel on the ring · 3 vent · 4 none */
  function accessory(ctx, g, q) {
    var kind = g.gum, tint = GUMS[g.v % GUMS.length];
    if (kind === 0 || kind === 2) {
      ctx.save();
      if (kind === 0) {
        ctx.strokeStyle = HOUSE.ringLine; ctx.lineWidth = 4.4; ctx.beginPath(); ctx.moveTo(-40, -60); ctx.lineTo(-46, -70); ctx.stroke();
        ctx.strokeStyle = HOUSE.ringLight; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-40, -60); ctx.lineTo(-46, -70); ctx.stroke();
        ctx.translate(-47, -73); ctx.rotate(-0.55);
      } else { ctx.translate(-44, -30); ctx.rotate(-0.12); }
      var panel = function (t) { rrect(t, -10, -5.5, 20, 11, 2); };
      ctx.fillStyle = HOUSE.panel; fillP(ctx, P('h.panel', panel));
      ctx.strokeStyle = HOUSE.panelGrid; ctx.lineWidth = 1; ctx.beginPath();
      ctx.moveTo(-3.3, -5); ctx.lineTo(-3.3, 5); ctx.moveTo(3.3, -5); ctx.lineTo(3.3, 5); ctx.moveTo(-10, 0); ctx.lineTo(10, 0); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); poly(ctx, [[-9, -4.5], [-4, -4.5], [-8, 0], [-9, 0]]); ctx.fill();
      ctx.strokeStyle = HOUSE.panelLine; ctx.lineWidth = 2.2; strokeP(ctx, P('h.panel', panel));
      if (q > 0) snowLump(ctx, 0, -5.5, 8, 1.4 + q);
      ctx.restore();
    } else if (kind === 1) {   // a little beacon light on the ring's left
      cel(ctx, 'h.bcnb', function (t) { rrect(t, -45, -31, 12, 6, 2); }, RINGC, { s: 1.2, line: HOUSE.ringLine, lw: 2.2, hl: false });
      cel(ctx, 'h.bcn', function (t) { t.moveTo(-44, -30); t.quadraticCurveTo(-44, -38, -39, -38); t.quadraticCurveTo(-34, -38, -34, -30); t.closePath(); },
        { base: '#FFF1CC', dark: '#EAD9A8', light: '#FFFFFF' }, { s: 1.2, line: HOUSE.ballLine, lw: 2.2, hl: [-41, -34, 1.4, 1, 0] });
      if (q > 0) snowLump(ctx, -39, -38.5, 4 + q, 1.4 + q);
    } else if (kind === 3) {   // a vent pipe with a cap
      cel(ctx, 'h.vent', function (t) { rrect(t, -45, -40, 8, 15, 2.5); }, { base: tint, dark: mix(tint, '#8A86A6', 0.4), light: '#FFFFFF' }, { s: 1.4, line: HOUSE.ringLine, lw: 2.4, hl: false });
      cel(ctx, 'h.ventc', function (t) { rrect(t, -47.5, -43, 13, 4.5, 2); }, RINGC, { s: 1, line: HOUSE.ringLine, lw: 2.2, hl: false });
      if (q > 0) snowLump(ctx, -41, -44, 6 + q, 1.4 + q);
    }
  }
  /** the static body (cached): glass dome, struts, antenna, ring + portholes, accessory, airlock porch + interior, sign, snow */
  function houseBody(ctx, g, colour, sign, q, lang, img) {
    var c = colour ? pal(colour) : null;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // ---- the glass dome
    var dp = P('h.dome', hDome);
    ctx.save(); ctx.globalAlpha *= HOUSE.glassA;
    var gg = ctx.createLinearGradient(0, -90, 0, -22); gg.addColorStop(0, HOUSE.glassTop); gg.addColorStop(1, HOUSE.glass);
    ctx.fillStyle = gg; fillP(ctx, dp);
    ctx.restore();
    ctx.save(); clipP(ctx, dp);
    // a soft floor inside + the dome's struts (a geodesic frame: two meridians + two latitudes)
    oval(ctx, 0, -24, 44, 7, 0, rgba('#B9CFE0', 0.6));
    ctx.strokeStyle = HOUSE.strut; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, DCY, 25, DRY, 0, Math.PI, TAU); ctx.moveTo(0, DCY); ctx.lineTo(0, DCY - DRY);
    ctx.moveTo(-46, -50); ctx.quadraticCurveTo(0, -42, 46, -50); ctx.moveTo(-33, -74); ctx.quadraticCurveTo(0, -68, 33, -74);
    ctx.stroke();
    // the rim highlight + a glint
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 4.4;
    ctx.beginPath(); ctx.ellipse(0, DCY, DRX - 6, DRY - 6, 0, Math.PI * 1.1, Math.PI * 1.4); ctx.stroke();
    ctx.lineWidth = 2.4; ctx.beginPath(); ctx.ellipse(0, DCY, DRX - 6, DRY - 6, 0, Math.PI * 1.46, Math.PI * 1.52); ctx.stroke();
    oval(ctx, 30, -66, 4.5, 2.2, 0.9, 'rgba(255,255,255,0.75)');
    ctx.restore();
    ctx.strokeStyle = HOUSE.glassLine; ctx.lineWidth = LW; strokeP(ctx, dp);
    if (q > 0) snowBand(ctx, hDome, 1.5 + 2 * q, 2 + 6 * q);
    // ---- antenna + accessory
    antenna(ctx, g, q);
    accessory(ctx, g, q);
    // ---- base ring with its stripe (the answer colour in the colour topic)
    cel(ctx, 'h.ring', hRing, RINGC, { s: 3.6, line: HOUSE.ringLine, hl: false, inner: function (x) {
      x.fillStyle = HOUSE.ringLight; x.fillRect(-56, -27, 112, 5.5);                     // the top lip
      x.strokeStyle = rgba(HOUSE.ringShade, 0.9); x.lineWidth = 1.4; x.beginPath(); x.moveTo(-56, -21.3); x.lineTo(56, -21.3); x.stroke();
      if (c) { x.fillStyle = c.base; x.fillRect(-56, -9.5, 112, 7); x.fillStyle = rgba(c.light, 0.7); x.fillRect(-56, -9.5, 112, 1.8); x.strokeStyle = lineOf(c); x.lineWidth = 1.6; x.beginPath(); x.moveTo(-56, -9.5); x.lineTo(56, -9.5); x.moveTo(-56, -2.5); x.lineTo(56, -2.5); x.stroke(); }
      else { x.fillStyle = HOUSE.stripe; x.fillRect(-56, -8.5, 112, 5); }
    } });
    // rivets on the lip
    for (var rx = -48; rx <= 48; rx += 12) if (Math.abs(rx) > 20) dot(ctx, rx, -23.8, 1.1, HOUSE.ringShade);
    // portholes (unlit; the warm glow is an overlay)
    g.ports.forEach(function (p, i) {
      var pp = P('h.port' + g.win + i, portPath(p));
      ctx.fillStyle = HOUSE.port; fillP(ctx, pp);
      ctx.save(); clipP(ctx, pp); oval(ctx, p[0] - 1.6, PORTY - 2, 2.6, 1.5, -0.5, rgba(HOUSE.portLight, 0.9)); ctx.restore();
      ctx.strokeStyle = HOUSE.ringLine; ctx.lineWidth = 2.6; strokeP(ctx, pp);
    });
    // ---- the airlock porch + its dark interior (the sliding door halves are drawn per frame)
    cel(ctx, 'h.porch', hPorch, RINGC, { s: 2.4, line: HOUSE.ringLine, lw: 3, hl: false, inner: function (x) {
      x.fillStyle = rgba(HOUSE.ringLight, 0.9); x.fillRect(-18, -2, 36, 2);
    } });
    var gi = ctx.createLinearGradient(0, -28, 0, 0); gi.addColorStop(0, HOUSE.inside); gi.addColorStop(1, HOUSE.insideLow);
    ctx.fillStyle = gi; fillP(ctx, P('h.door', hDoor));
    oval(ctx, 0, -2, 8, 2.4, 0, 'rgba(255,231,168,0.35)');
    ctx.strokeStyle = HOUSE.ringLine; ctx.lineWidth = 2.2; strokeP(ctx, P('h.door', hDoor));
    if (q > 0) { snowPile(ctx, -51, -21, -26, 2 + 3 * q); snowPile(ctx, 21, 51, -26, 2 + 3 * q); }
    // ---- the sign: a round colour plaque on the glass, or the cream board over the door
    if (c) {
      var pq = plaque(true);
      cel(ctx, 'h.plq', function (t) { circ(t, pq.c[0], pq.c[1], pq.r); }, SIGN, { s: 2.4, line: SIGN.line, lw: 3, hl: false });
      ctx.save(); ctx.translate(pq.c[0], pq.c[1]); ctx.scale(0.42, 0.42); ctx.translate(-1, 0); drawBlob(ctx, c); ctx.restore();
    } else if (sign) {
      cel(ctx, 'h.board', hBoard, SIGN, { s: 3.4, line: SIGN.line, lw: 3.6, hl: false, inner: function (x) {
        x.strokeStyle = rgba('#FFFFFF', 0.9); x.lineWidth = 2.2; x.beginPath(); rrect(x, -31, -85, 62, 48, 9); x.stroke();
      } });
      [[-29, -83], [29, -83], [-29, -39], [29, -39]].forEach(function (b) { dot(ctx, b[0], b[1], 1.7, '#C9C2D8'); });
      ctx.save(); ctx.beginPath(); rrect(ctx, -34, -88, 68, 54, 12); ctx.clip();
      boardThing(ctx, sign, lang, img);
      ctx.restore();
      if (q > 0) snowPile(ctx, -31, 31, -89, 2.5 + 4 * q);
    }
  }
  /** a thing on the sign board (board inner ≈ 66 × 52 at centre (0, −61)); dots / tiles are drawn straight on the board */
  function boardThing(ctx, th, lang, img) {
    var k = kindOf(th), CX = 0, CY = -61;
    if (k === 'dots') {
      var n = Math.max(1, Math.min(12, Math.round(num(th.n, 1))));
      if (th.numeral) {
        var two = n >= 10, dvx = two ? 4 : -1;   // two-digit numerals get a wider column
        signText(ctx, String(n), two ? -15 : -17, CY + 1, two ? 34 : 27, 42, INK);
        ctx.strokeStyle = rgba(SIGN.line, 0.5); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(dvx, -83); ctx.lineTo(dvx, -39); ctx.stroke();
        boardDots(ctx, n, { r: [dvx + 3, -85, 32, -37], cap: 8 });
      } else boardDots(ctx, n, { r: [-32, -86, 32, -36], cap: 11 });
      return;
    }
    if (k === 'tile') { var txt = tileText(th, lang); signText(ctx, txt, CX, CY, 62, txt.length <= 1 ? 46 : txt.length <= 2 ? 40 : 30, INK); return; }
    var size = 56, ext = (footOf(th) - headOf(th)) / 100 * (th.big === false ? SMALL : 1);
    if (ext * size > 52) size = 52 / ext;
    ctx.save(); ctx.translate(CX, CY + ext * size / 2);
    ctx.scale(size / 100 * (th.big === false ? SMALL : 1), size / 100 * (th.big === false ? SMALL : 1)); ctx.translate(0, -footOf(th));
    thingBody(ctx, th, img, lang);
    ctx.restore();
  }
  function boardDots(ctx, n, R) {
    var best = null;
    DOPT[n].concat(BOPT[n] || []).forEach(function (rows) { var u = unitPts(rows), rs = fitR(u, R); if (!best || rs > best.rs + 0.3) best = { u: u, rs: rs }; });
    var rs = n === 1 ? R.cap * 1.25 : best.rs, cx = (R.r[0] + R.r[2]) / 2, cy = (R.r[1] + R.r[3]) / 2;
    best.u.forEach(function (p) { inkDot(ctx, cx + p[0] * rs, cy + p[1] * rs, rs); });
  }
  var BOPT = { 7: [[2, 2, 2, 1], [2, 1, 2, 2]], 8: [[2, 2, 2, 2]], 9: [[3, 3, 3]], 10: [[3, 2, 3, 2], [2, 3, 3, 2]], 11: [[3, 3, 3, 2]], 12: [[3, 3, 3, 3]] };
  var HSW = 132, HSH = 116, HSX = 66, HSY = 104;   // dome sprite box (design units) and the origin inside it
  function drawHouseBody(ctx, g, colour, sign, q, lang) {
    var img = sign && kindOf(sign) === 'animal' ? assetImg('animals/' + animalOf(sign), 200 * devScale(ctx) * 0.6) : null;
    if (canDOM()) {
      var dev = devScale(ctx), devPx = bucket(100 * dev, 12, 1400), u = devPx / 100;
      var key = 'h:' + g.v + ':' + (colour || '') + ':' + (colour ? '' : sign ? thingKey(sign, lang) + (img ? 'i' : '') : '') + ':' + Math.round(q * 4) + '|' + devPx.toFixed(1), cv = sget(key);
      if (cv) stats.houseHit++;
      else {
        try {
          cv = makeCanvas(HSW * u, HSH * u);
          var x = cv.getContext('2d');
          if (!x) cv = null; else { x.setTransform(u, 0, 0, u, HSX * u, HSY * u); houseBody(x, g, colour, sign, q, lang, img); stats.houseBuilt++; sput(key, cv); }
        } catch (e) { cv = null; }
      }
      if (cv) { ctx.drawImage(cv, -HSX, -HSY, HSW, HSH); return; }
    }
    houseBody(ctx, g, colour, sign, q, lang, img);
  }
  function drawHouse(ctx, S, opt) {
    if (!ctx) return;
    S = num(S, 0); if (!(S > 0)) return;
    var o = opt || {}, alpha = o.alpha == null ? 1 : clamp01(num(o.alpha, 1)); if (alpha <= 0.001) return;
    var g = geoH(variant(o.seed)), colour = houseColour(o), sign = o.sign && typeof o.sign === 'object' ? o.sign : null;
    var door = clamp01(o.door), lit = clamp01(o.lit), glow = clamp01(o.glow), act = clamp01(o.active), q = Math.round(clamp01(o.snow) * 4) / 4;
    var sq = Math.max(0.5, Math.min(1.5, num(o.squash, 1))), k = S / 100, lang = langOf(o);
    var c = colour ? pal(colour) : null, board = !c && sign;
    ctx.save(); ctx.globalAlpha *= alpha;
    ctx.scale(k, k);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // on the ground: the soft shadow and the active ring
    ctx.fillStyle = sh(0.22); ctx.beginPath(); ell(ctx, 3, 1, 60, 8, 0); ctx.fill();
    if (act > 0.01) {
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * act).toFixed(3) + ')'; ctx.lineWidth = 4;
      ctx.beginPath(); ell(ctx, 0, 1, 66, 11, 0); ctx.stroke();
    }
    ctx.scale(1 + (1 - sq) * 0.5, sq);
    if (act > 0.01) ctx.translate(0, -3 * act);
    if (glow > 0.01) {   // hint: a warm outline around the whole dome
      var parts = [['d', hDome], ['r', hRing], ['b', hBall]].concat(board ? [['s', hBoard]] : []);
      [[13, 'rgba(255,196,70,', 0.5], [7, 'rgba(255,226,130,', 0.95]].forEach(function (L) {
        ctx.strokeStyle = L[1] + (L[2] * glow).toFixed(3) + ')'; ctx.lineWidth = L[0];
        parts.forEach(function (p) { strokeP(ctx, P('h.glow' + p[0], p[1])); });
      });
    }
    drawHouseBody(ctx, g, colour, sign, q, lang);
    // lit: a warm glow inside the glass (around the board / plaque / porch), the portholes glow
    if (lit > 0.01) {
      ctx.save();
      clipP(ctx, P('h.dome', hDome));
      ctx.beginPath(); ctx.rect(-60, -100, 120, 100);
      if (board) hBoard(ctx); else if (c) circ(ctx, 0, -58, 24);
      hPorch(ctx);
      ctx.clip('evenodd');
      var gr = ctx.createRadialGradient(0, -36, 6, 0, -40, 62);
      gr.addColorStop(0, rgba(HOUSE.litLight, 0.85 * lit)); gr.addColorStop(0.5, rgba(HOUSE.lit, 0.5 * lit)); gr.addColorStop(1, rgba(HOUSE.lit, 0));
      ctx.fillStyle = gr; ctx.fillRect(-60, -100, 120, 100);
      // keep the glass edge crisp: re-stroke only the dome's arc (inside the same clip, so never over the board or ring)
      ctx.strokeStyle = HOUSE.glassLine; ctx.lineWidth = LW; ctx.beginPath(); ctx.ellipse(0, DCY, DRX, DRY, 0, Math.PI, TAU); ctx.stroke();
      ctx.restore();
      g.ports.forEach(function (p, i) {
        var pp = P('h.port' + g.win + i, portPath(p));
        ctx.save(); ctx.globalAlpha *= lit;
        var gw = ctx.createLinearGradient(0, PORTY - 6, 0, PORTY + 6); gw.addColorStop(0, HOUSE.litLight); gw.addColorStop(1, HOUSE.lit);
        ctx.fillStyle = gw; fillP(ctx, pp);
        ctx.strokeStyle = HOUSE.ringLine; ctx.lineWidth = 2.6; strokeP(ctx, pp);
        ctx.restore();
      });
      if (door > 0.02) {   // warm light spilling from the open airlock
        ctx.save(); clipP(ctx, P('h.door', hDoor));
        var gd = ctx.createRadialGradient(0, -4, 1, 0, -8, 22);
        gd.addColorStop(0, rgba(HOUSE.litLight, 0.9 * lit * door)); gd.addColorStop(1, rgba(HOUSE.lit, 0.25 * lit * door));
        ctx.fillStyle = gd; ctx.fillRect(-13, -29, 26, 30); ctx.restore();
      }
    }
    // the sliding airlock: two halves slide apart into the porch walls
    if (door < 0.995) {
      var D = c ? { base: c.base, dark: c.dark, light: c.light } : { base: HOUSE.door, dark: HOUSE.doorDark, light: '#E2E0EE' }, dl = c ? lineOf(c) : HOUSE.doorLine;
      ctx.save(); clipP(ctx, P('h.door', hDoor));
      [-1, 1].forEach(function (sd) {
        var off = sd * 12.5 * door;
        ctx.save(); ctx.translate(off, 0);
        var half = sd < 0 ? function (t) { t.rect(-13, -29, 13, 30); } : function (t) { t.rect(0, -29, 13, 30); };
        cel(ctx, 'h.dh' + sd, half, D, { s: 2.4, line: false, hl: false, inner: function (x) {
          x.fillStyle = rgba(mix(D.light, '#FFFFFF', 0.4), 0.85); x.beginPath(); rrect(x, sd * 6.5 - 3.2, -21, 6.4, 8, 3); x.fill();
          x.strokeStyle = rgba(D.dark, 0.6); x.lineWidth = 1.6; x.beginPath(); x.moveTo(sd < 0 ? -12 : 1, -8); x.lineTo(sd < 0 ? -1 : 12, -8); x.stroke();
        } });
        ctx.strokeStyle = dl; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -29); ctx.lineTo(0, 1); ctx.stroke();
        if (door > 0.02) { ctx.fillStyle = sh(0.3); ctx.fillRect(sd < 0 ? -2.4 : 0, -29, 2.4, 30); }
        ctx.restore();
      });
      ctx.restore();
      ctx.strokeStyle = HOUSE.ringLine; ctx.lineWidth = 2.2; strokeP(ctx, P('h.door', hDoor));
    }
    ctx.restore();
  }

  // ================================================================= HEART PUFF + SPRINKLES (twinkles)
  var heartP = function (t) {   // a puffy heart, ≈ 100 × 90 centred
    t.moveTo(0, 42);
    t.bezierCurveTo(-18, 30, -50, 10, -48, -14);
    t.bezierCurveTo(-46, -36, -20, -44, 0, -24);
    t.bezierCurveTo(20, -44, 46, -36, 48, -14);
    t.bezierCurveTo(50, 10, 18, 30, 0, 42);
    t.closePath();
  };
  function drawHeartPuff(ctx, r, a) {
    if (!ctx) return;
    a = a == null ? 1 : clamp01(a); r = num(r, 16); if (a <= 0.001 || !(r > 0)) return;
    var s = r / 50;
    ctx.save(); ctx.globalAlpha *= a; ctx.scale(s, s);
    var gs = ctx.createRadialGradient(0, 0, 8, 0, 0, 70); gs.addColorStop(0, 'rgba(255,236,242,0.55)'); gs.addColorStop(1, 'rgba(255,236,242,0)');
    ctx.fillStyle = gs; ctx.beginPath(); circ(ctx, 0, 0, 70); ctx.fill();
    ctx.lineJoin = 'round';
    var hp = P('hp.heart', heartP);
    ctx.fillStyle = '#FBE4EA'; fillP(ctx, hp);
    ctx.save(); clipP(ctx, hp);
    ctx.fillStyle = '#F2CBD6'; ctx.beginPath(); ell(ctx, 16, 20, 40, 26, -0.4); ctx.fill();
    [[-24, -16, 17], [22, -16, 17], [0, 8, 20], [-14, 14, 12], [14, 14, 12]].forEach(function (b) { dot(ctx, b[0] - 3, b[1] - 3, b[2], 'rgba(255,248,250,0.8)'); });
    ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ell(ctx, -24, -22, 11, 6, -0.6); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#E2A9BA'; ctx.lineWidth = 5; strokeP(ctx, hp);
    ctx.restore();
  }
  function twinkle(t, r) {   // a four-point star, r = half size
    var w = r * 0.26;
    t.moveTo(0, -r); t.quadraticCurveTo(w, -w, r, 0); t.quadraticCurveTo(w, w, 0, r); t.quadraticCurveTo(-w, w, -r, 0); t.quadraticCurveTo(-w, -w, 0, -r); t.closePath();
  }
  function drawSprinkle(ctx, kind, r, rot) {
    if (!ctx) return;
    r = num(r, 6); if (!(r > 0)) return;
    var k = Math.abs(Math.round(num(kind, 0))) % 6, col = SPRINKLES[k], line = mix(col, '#7A6E8A', 0.42);
    ctx.save(); ctx.rotate(num(rot, 0));
    ctx.fillStyle = col; ctx.strokeStyle = line; ctx.lineWidth = Math.max(0.7, r * 0.14);
    ctx.beginPath();
    if (k < 3) twinkle(ctx, r * 1.15);
    else circ(ctx, 0, 0, r * 0.55);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath();
    if (k < 3) circ(ctx, 0, 0, r * 0.2);
    else { ell(ctx, -r * 0.18, -r * 0.2, r * 0.18, r * 0.12, -0.6); }
    ctx.fill();
    if (k >= 3) { ctx.translate(r * 0.62, -r * 0.62); ctx.fillStyle = col; ctx.beginPath(); twinkle(ctx, r * 0.42); ctx.fill(); }   // a tiny twinkle beside the dot
    ctx.restore();
  }
  function drawSnowflake(ctx, r, rot, a) {
    if (!ctx) return;
    a = a == null ? 1 : clamp01(a); r = num(r, 30); if (a <= 0.001 || !(r > 0)) return;
    ctx.save(); ctx.globalAlpha *= a; ctx.rotate(num(rot, 0));
    var gs = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.2);
    gs.addColorStop(0, 'rgba(255,255,255,0.55)'); gs.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gs; ctx.beginPath(); circ(ctx, 0, 0, r * 1.2); ctx.fill();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    function arms(q) {
      q.beginPath();
      for (var i = 0; i < 6; i++) {
        var an = i * TAU / 6 - Math.PI / 2, c = Math.cos(an), s = Math.sin(an);
        q.moveTo(c * r * 0.18, s * r * 0.18); q.lineTo(c * r * 0.86, s * r * 0.86);
        [[0.46, 0.22], [0.68, 0.16]].forEach(function (b) {
          var bx = c * r * b[0], by = s * r * b[0];
          [0.9, -0.9].forEach(function (d) { var a2 = an + d; q.moveTo(bx, by); q.lineTo(bx + Math.cos(a2) * r * b[1], by + Math.sin(a2) * r * b[1]); });
        });
      }
    }
    var w = Math.max(2, r * 0.12);
    arms(ctx); ctx.strokeStyle = '#8FA8D0'; ctx.lineWidth = w + Math.max(2, r * 0.07); ctx.stroke();
    arms(ctx); ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = w; ctx.stroke();
    for (var i = 0; i < 6; i++) {
      var an = i * TAU / 6 - Math.PI / 2;
      dot(ctx, Math.cos(an) * r * 0.9, Math.sin(an) * r * 0.9, r * 0.1, '#8FA8D0');
      dot(ctx, Math.cos(an) * r * 0.9, Math.sin(an) * r * 0.9, r * 0.07, '#FFFFFF');
    }
    ctx.fillStyle = '#8FA8D0'; ctx.beginPath(); circ(ctx, 0, 0, r * 0.26); ctx.fill();
    ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); circ(ctx, 0, 0, r * 0.2); ctx.fill();
    dot(ctx, -r * 0.06, -r * 0.07, r * 0.06, '#DCE8FA');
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
    oval(ctx, 2, 4, 52, 52, 0, sh(0.22));
    dot(ctx, 0, 0, 52, '#FFFCF3');
    ctx.save(); ctx.beginPath(); circ(ctx, 0, 0, 44); ctx.clip();
    var g = ctx.createLinearGradient(0, -44, 0, 44); g.addColorStop(0, B.sky[0]); g.addColorStop(1, B.sky[1]);
    ctx.fillStyle = g; ctx.fillRect(-46, -46, 92, 92);
    B.draw(ctx);
    ctx.restore();
    ctx.strokeStyle = '#DCD6E6'; ctx.lineWidth = 2.4; ctx.beginPath(); circ(ctx, 0, 0, 44); ctx.stroke();
    ctx.strokeStyle = SIGN.line; ctx.lineWidth = 2.8; ctx.beginPath(); circ(ctx, 0, 0, 52); ctx.stroke();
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
      var box = size * 0.82, h = thingTop(t, box);
      ctx.translate(0, h / 2);
      drawThing(ctx, t, box, { shadow: false });
    } else if (k === 'letter') {
      var lt = { kind: 'tile', text: t.text }, hb = thingTop(lt, size * 0.82);
      ctx.translate(0, hb / 2); drawThing(ctx, lt, size * 0.82, { shadow: false });
    } else if (k === 'number') {
      var n = Math.round(num(t.n != null ? t.n : t.text, 1)), s1 = size / 100;
      ctx.scale(s1, s1);
      var dots = n >= 1 && n <= 10;
      cel(ctx, 'ic.card', function (x) { rrect(x, -45, -47, 90, 94, 20); }, SIGN, { s: 3.4, line: SIGN.line, lw: 3.2, hl: false });
      signText(ctx, String(n), 0, dots ? -14 : 0, 70, dots ? 36 : 54, INK);
      if (dots) {
        var rows = n <= 5 ? [n] : [5, n - 5], dr = 6;
        rows.forEach(function (cnt, ri) {
          for (var i = 0; i < cnt; i++) {
            var dx = (i - (cnt - 1) / 2) * 16, dy = rows.length === 1 ? 26 : 20 + ri * 15;
            dot(ctx, dx, dy, dr, INK); dot(ctx, dx - 1.8, dy - 2, 1.6, 'rgba(255,255,255,0.55)');
          }
        });
      }
    } else if (k === 'color') {
      var c = pal(t.color) || FALLBACK.red, s2 = size / 100;
      ctx.scale(s2, s2); ctx.translate(0, -2);
      drawBlob(ctx, c);
    } else if (k === 'home') {
      drawHomeBadge(ctx, t.home, size * 0.46, {});
    } else if (k === 'size') {
      var inner = t.thing && KINDS.indexOf(t.thing.kind) >= 0 ? Object.assign({}, t.thing) : { kind: 'treat', obj: 'gem', color: t.color || 'lilac' };
      var big = t.big === true || t.size === 'big';
      inner.big = true;
      if (big) { ctx.translate(0, size * 0.43); drawThing(ctx, inner, size * 0.86, { shadow: false }); }
      else {
        ctx.strokeStyle = 'rgba(100,96,130,0.4)'; if (ctx.setLineDash) ctx.setLineDash([5, 5]); ctx.lineWidth = 2;
        ctx.beginPath(); rrect(ctx, -size * 0.44, -size * 0.44, size * 0.88, size * 0.88, size * 0.12); ctx.stroke(); if (ctx.setLineDash) ctx.setLineDash([]);
        ctx.translate(0, size * 0.42); drawThing(ctx, inner, size * 0.86 * SMALL, { shadow: false });
      }
    } else {
      dot(ctx, 0, 0, size * 0.35, '#ECEAF2'); ctx.strokeStyle = '#A9A3C4'; ctx.lineWidth = 3; ctx.beginPath(); circ(ctx, 0, 0, size * 0.35); ctx.stroke();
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
    if (!scratch) scratch = document.createElement('canvas');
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
    var F = '#FFF8EE', L = '#B4AEC6', EDGE = '#4A4660';
    ctx.save();
    if (p > 0.02) {
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * p).toFixed(3) + ')'; ctx.lineWidth = s * 0.035;
      ctx.beginPath(); ctx.arc(0, 0, s * (0.1 + 0.14 * (1 - p)), 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,214,110,' + (0.8 * p).toFixed(3) + ')'; ctx.lineWidth = s * 0.02;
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
    ctx.save(); ctx.shadowColor = 'rgba(30,30,60,0.3)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
    hand(ctx); ctx.lineWidth = s * 0.07 + 6; ctx.strokeStyle = EDGE; ctx.stroke(); ctx.restore();
    hand(ctx); ctx.lineWidth = s * 0.07; ctx.strokeStyle = L; ctx.stroke();
    hand(ctx); ctx.fillStyle = F; ctx.fill();
    ctx.strokeStyle = '#E6E0EE'; ctx.lineWidth = s * 0.03;
    ctx.beginPath(); ctx.moveTo(0, s * 0.5); ctx.lineTo(s * 0.18, s * 0.5); ctx.moveTo(0, s * 0.62); ctx.lineTo(s * 0.18, s * 0.62); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ell(ctx, -s * 0.03, s * 0.12, s * 0.025, s * 0.07, 0); ctx.fill();
    // cuff: Rin's white space suit with a lilac-grey trim
    ctx.fillStyle = '#F6F4EE'; ctx.strokeStyle = '#8A86A6'; ctx.lineWidth = s * 0.03;
    ctx.beginPath(); rrect(ctx, -s * 0.25, s * 0.76, s * 0.46, s * 0.14, s * 0.06); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#A9A3C4'; ctx.fillRect(-s * 0.23, s * 0.805, s * 0.42, s * 0.04);
    ctx.restore();
  }

  function clearCache() { pcache = {}; pN = 0; bcache = {}; lcache = {}; ccache = {}; scache = {}; sN = 0; hgeo = {}; lineMemo = {}; }

  MR.HouseArt = {
    drawHouse: drawHouse, houseBox: houseBox, drawThing: drawThing, drawHomeBadge: drawHomeBadge, drawSnowflake: drawSnowflake,
    drawIcon: drawIcon, drawHintHand: drawHintHand, drawHeartPuff: drawHeartPuff, drawSprinkle: drawSprinkle,
    dotLayout: function (n, numeral) { return dotLayout(n, numeral); }, cookieLayout: function (n) { return cookieLayout(n); },
    thingTop: thingTop, variant: variant,
    houseStyle: function (seed) { var g = geoH(variant(seed)); return { roof: g.roof, win: g.win, gum: g.gum, antenna: g.roof, ports: g.win, accessory: g.gum }; },
    pal: function (n) { return pal(n) || null; }, lineOf: function (c) { var p = typeof c === 'string' ? pal(c) : c; return p ? lineOf(p) : null; },
    contrast: contrast, tileText: function (t, lang) { return tileText(t || {}, lang); },
    PALETTE: FALLBACK, HOUSE: HOUSE, SIGN: SIGN, TABLE: TABLE, GROUNDS: GROUNDS, FONT: FONT, INK: INK, SPRINKLES: SPRINKLES, GUMS: GUMS,
    STAR: STAR, TREATS: TREATS, TREAT_ALIAS: TREAT_ALIAS, SHAPES: SHAPES, ANIMALS: ANIMALS, HOMES: HOMES, KINDS: KINDS, SMALL: SMALL,
    thingKey: function (t, lang) { return thingKey(t, lang); }, clearCache: clearCache, stats: stats
  };
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
