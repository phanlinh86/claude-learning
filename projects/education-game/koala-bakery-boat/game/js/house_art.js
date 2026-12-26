/* Bubu's Teacup Boat — KB.HouseArt (character artist B), DESIGN §0.2 / §0.3 / §0.5 / §4.3. Pure canvas code, node-safe at
 * load (no DOM touched until the first draw). Code identifiers are the bakery game's (house = a cupcake house on its little
 * wooden pier, cookies = the counting strawberries, chimney = the cherry on the cupcake house); the art is the milk-canal bakery.
 *
 *   drawHouse(ctx, S, opt)             a CUPCAKE HOUSE on a tiny wooden pier, S = width (height ≈ 0.97·S incl. the cherry).
 *                                      ORIGIN = the DOOR point = bottom-centre of the house (on the pier). A fluted kraft-cream
 *                                      paper-cup liner with an arched door + two round windows, a puffy swirl frosting roof in
 *                                      vanilla, a small dark cherry on top.
 *                                      opt = { seed (frosting style 0..2, window style 0..2, topping 0..4: pastel sprinkles /
 *                                      sugar pearls / wafer stick / drizzle / none — calm neutrals only), color (answer colour
 *                                      name: the frosting roof AND the door in that colour, the cherry becomes a vanilla sprinkle
 *                                      star) | null, sign: thing | null (sign mode: a cream board on a stick in front of the roof
 *                                      shows the thing; board 0.70 × 0.56·S), door 0..1 (the door swings open on its left hinge),
 *                                      lit 0..1 (warm window + doorway glow), glow 0..1 (hint: warm outline), active 0..1 (soft
 *                                      ripple ring on the milk + a little lift), squash (scaleY, 1 = none; x widens to keep the
 *                                      volume), snow 0..1 (unused by the teacup game: a faint powdered-sugar dusting), alpha,
 *                                      lang ('@odd') }
 *   houseBox(S, opt)                   { x0, y0, x1, y1, w, h, signC:[x,y], signR, signW, signH, chimney:[x,y] (the cherry),
 *                                      door:{x0,y0,x1,y1}, windows:[[x,y]…] } relative to the door point
 *                                      (opt.color → signC/signR = the coloured frosting swirl)
 *   drawThing(ctx, thing, size, opt)   size = box height in px; ORIGIN = BOTTOM-CENTRE. thing.kind ∈ KINDS:
 *       treat {obj ∈ cupcake|macaron|donut|jelly|lollipop (old names: gem→cupcake, planetball→macaron, rocket→donut,
 *       lantern→jelly, balloon/cakepop→lollipop, anything else → cupcake), color} · shape {shape, color} (a chunky iced shape
 *       cookie) · cookies {n 1–12} (n plump strawberries in neat rows on a cream plate) · dots {n, numeral}
 *       · tile {text | n} ('@odd' / '@even' → the word in opt.lang / KB.lang) · animal {animal} · home {home} · blob {color}
 *       (a colour splat-sweet). big:false → drawn at size × 0.6. Neutral colours (not answers): 'vanilla' (#F3E2C2, the size
 *       topic) and 'lilac' (alias of vanilla). opt = { glow 0..1, wiggle −1..1, rot, alpha, count (dots / strawberries: the
 *       first `count` are ringed while counted aloud), shadow (default true), direct (skip the bitmap cache), lang }
 *   drawHomeBadge(ctx, home, r, opt)   farm|sea|ice|jungle|savanna; opt { a, pop }            (centred)
 *   drawSnowflake(ctx, r, rot, a)      centred (kept)
 *   drawBubble(ctx, r, a)              a floating milk bubble, centred, radius r: thin cream rim, pastel rainbow sheen, white
 *                                      highlight (the rainbow-evening surprise)
 *   drawIcon(ctx, choice, size)        centred in a size × size box: any thing, {kind:'color', color}, {kind:'number', n},
 *                                      {kind:'home', home}, {kind:'size', big, thing?}, {kind:'letter', text}
 *   drawHintHand(ctx, x, y, press, alpha, size?)  fingertip at (x, y), points UP-LEFT (cream baker's sleeve)
 *   drawHeartPuff(ctx, r, a)           a soft pink-white heart-shaped puff, centred, r = half width
 *   drawSprinkle(ctx, kind, r, rot)    kind 0..5 (0–2 rounded sprinkle rods, 3–5 round nonpareil dots; colour = kind),
 *                                      r = half size; pastels (HSL S ≤ 0.5)
 *   dotLayout(n, numeral), cookieLayout(n) → { n, rs, pts } centres in the 100-unit box (origin bottom-centre, y up negative)
 *   thingTop(thing, size) → px above the origin where the thing's top is
 *   Helpers: pal, lineOf, contrast, PALETTE, KINDS, TREATS, SHAPES, ANIMALS, HOMES, SMALL, HOUSE, SIGN, INK, SPRINKLES,
 *            GUMS, GROUNDS, BERRY, thingKey, variant, houseStyle, clearCache, stats
 *
 * Things are designed in a 100-unit box (x −50..50, y −50..50) and shifted so their foot sits on the origin. Paths are
 * cached as Path2D. In a browser every thing is rasterised once per thing + device-px bucket (×1.1 steps); every house body
 * (pier, liner, windows, frosting, topping, cherry, the sign board with its thing) once per (seed variant, colour, sign key,
 * snow quarter, device-px bucket). Door, lit glow, hint glow, active and squash are drawn per frame on top.
 * Without `document` everything is drawn as vectors (unit tests).
 */
(function (G) {
  'use strict';
  var KB = G.KB = G.KB || {};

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
  var VANILLA = { base: '#F3E2C2', dark: '#CDB48A', light: '#FFF6E4' };   // the size topic's neutral vanilla (not an answer)
  var NEUTRAL = { vanilla: VANILLA, lilac: VANILLA };
  var GROUNDS = ['#E9C99A', '#DDB886', '#FFF8EC', '#FBF8F2'];   // honey counter, plank seam, milk, teacup saucer
  var TABLE = GROUNDS[0];
  var HOUSE = {
    liner: '#EAD3AE', flute: '#D3B68A', linerLight: '#F6E6CA', linerLine: '#9A7650',
    frost: '#FFF3DC', frostShade: '#F0DDBB', frostLight: '#FFFBF1', frostLine: '#B79A70',
    cherry: '#C8475A', cherryDark: '#8E2C3E', cherryLight: '#E58A96', stem: '#7A5A3A',
    door: '#C49260', doorDark: '#A2733F', doorLine: '#7A5432', inside: '#6A4A34', insideLow: '#8A6446',
    win: '#8A6A50', winLight: '#B49478', lit: '#FFE7A8', litLight: '#FFF6DA',
    pier: '#C9A06E', pierDark: '#A98250', pierLight: '#DDBB8C', pierLine: '#7E5C36', post: '#B48A5A'
  };
  var SNOWC = { base: '#FFFDF8', shade: '#EFE6D6', line: '#CBB99A' };   // powdered sugar (the unused snow option)
  var SIGN = { base: '#FFF6E4', dark: '#EADBBE', light: '#FFFFFF', line: '#9A7650' };
  var POST = { base: '#D7B07A', dark: '#B98E58', light: '#EBCFA4', line: '#8A6440' };
  var BERRY = { base: '#D9485A', dark: '#A8303F', light: '#F08A96', line: '#7E2232', seed: '#FFF1CC', leaf: '#7FA86A', leafDark: '#557A44' };
  var STAR = BERRY;   // sister-game compat: the counting things' colour set
  var CREAM_TRAY = { base: '#FFF6E2', dark: '#EADCC0', light: '#FFFFFF', line: '#A08A64' };
  var CREAM = { base: '#FFF4D6', dark: '#E6D9B8', light: '#FFFFFF', line: '#9C8A66' };
  var BISC = { base: '#E2B474', dark: '#C08E4E', light: '#F2D3A0', line: '#8A6236' };
  var LINER = { base: '#EAD3AE', dark: '#D3B68A', light: '#F6E6CA', line: '#9A7650' };
  var STICK = { base: '#FFFDF6', dark: '#E4DCCB', light: '#FFFFFF', line: '#A89C88' };
  var TRIM = { base: '#D7B07A', dark: '#B98E58', light: '#EBCFA4', line: '#8A6440' };
  var INK = '#3A3640';
  var SHADOW = '110,78,44';
  var GUMS = ['#EDD3D9', '#CFE5D8', '#ECE6CE', '#CFDDEA', '#DCD2E8'];   // calm pastel toppings (never an answer)
  var SPRINKLES = ['#EDD3D9', '#CFE5D8', '#ECE6CE', '#CFDDEA', '#DCD2E8', '#EEDDD2'];   // pastels, HSL saturation ≤ 0.5
  var TREATS = ['cupcake', 'macaron', 'donut', 'jelly', 'lollipop'];
  var TREAT_ALIAS = { gem: 'cupcake', planetball: 'macaron', rocket: 'donut', lantern: 'jelly', balloon: 'lollipop', cakepop: 'lollipop' };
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
    var P = KB.PALETTE, c = P && P[name] && okHex(P[name].base) && okHex(P[name].dark) && okHex(P[name].light) ? P[name] : (FALLBACK[name] || NEUTRAL[name]);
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
  var DEPTH = 6;   // cookie thickness: the darker baked side shows below
  /** a chunky shape cookie: a golden biscuit with a thick layer of icing in the colour, piped white dots round the edge */
  function drawShape(ctx, th, c) {
    var s = shapeOf(th), key = 'shp.' + s, b = SHP[s], bb = bbox(key, b), line = lineOf(c);
    var cx = bb.x + bb.w / 2, cy = bb.y + bb.h / 2, K = 0.84;
    // the biscuit (a darker baked side + the top face)
    ctx.save(); ctx.translate(0, DEPTH);
    ctx.fillStyle = BISC.dark; fillP(ctx, P(key, b)); ctx.strokeStyle = BISC.line; ctx.lineWidth = LW; strokeP(ctx, P(key, b));
    ctx.restore();
    ctx.save(); ctx.translate(0, DEPTH / 2); ctx.strokeStyle = BISC.dark; ctx.lineWidth = DEPTH + 1; strokeP(ctx, P(key, b)); ctx.restore();
    cel(ctx, key, b, BISC, { s: 2.6, hl: false, line: BISC.line, lw: LW });
    // the icing: the same shape, a little smaller, in the answer colour (≈ 70 % of the face)
    ctx.save(); ctx.translate(cx, cy - 1.2); ctx.scale(K, K); ctx.translate(-cx, -cy);
    ctx.fillStyle = c.base; fillP(ctx, P(key, b));
    ctx.save(); clipP(ctx, P(key, b));
    ctx.fillStyle = shadeOf(c); ctx.translate(4, 5); ctx.fillRect(bb.x - 10, bb.y - 10, bb.w + 20, bb.h + 20); ctx.translate(-4, -5);
    ctx.fillStyle = c.base; ctx.translate(-2, -2); fillP(ctx, P(key, b)); ctx.translate(2, 2);
    ctx.fillStyle = rgba('#FFFFFF', 0.6);
    ctx.beginPath(); ell(ctx, bb.x + bb.w * 0.32, bb.y + bb.h * 0.3, Math.max(2.4, bb.w * 0.13), Math.max(1.6, bb.h * 0.06), -0.75); ctx.fill();
    dot(ctx, bb.x + bb.w * 0.22, bb.y + bb.h * 0.45, Math.max(1.5, bb.w * 0.035), 'rgba(255,255,255,0.7)');
    ctx.restore();
    ctx.strokeStyle = line; ctx.lineWidth = LW / K; strokeP(ctx, P(key, b));
    ctx.restore();
  }

  // ================================================================= BAKERY TREATS (frosting / shells / glaze / jelly / swirl in the colour)
  var TR = {};
  var cuLiner = function (t) { rpoly(t, [[-31, 8], [31, 8], [24, 47], [-24, 47]], [3, 3, 5, 5]); };
  var cuT1 = function (t) { ell(t, 0, 6, 41, 13.5, 0); };
  var cuT2 = function (t) { ell(t, 0, -10, 32, 11.5, 0); };
  var cuT3 = function (t) { ell(t, 1, -24, 21, 9.5, 0); };
  var cuTip = function (t) { t.moveTo(-11, -28); t.quadraticCurveTo(-10, -40, 2, -46); t.quadraticCurveTo(4, -38, 12, -30); t.quadraticCurveTo(0, -24, -11, -28); t.closePath(); };
  TR.cupcake = { foot: 48, head: -48, draw: function (ctx, c) {
    cel(ctx, 'cu.liner', cuLiner, LINER, { s: 3, line: LINER.line, hl: false, inner: function (x) {
      x.strokeStyle = LINER.dark; x.lineWidth = 2.6; x.beginPath();
      for (var i = -3; i <= 3; i++) { x.moveTo(i * 9.4, 8); x.lineTo(i * 7.1, 47); }
      x.stroke();
    } });
    var swirl = function (rx, y) { return function (x) { x.strokeStyle = rgba(mix(c.light, '#FFFFFF', 0.3), 0.9); x.lineWidth = 2.6; x.beginPath(); x.ellipse(0, y, rx, 4, 0, Math.PI * 1.08, Math.PI * 1.62); x.stroke(); }; };
    cel(ctx, 'cu.t1', cuT1, c, { s: 4.4, hl: false, inner: swirl(30, 4) });
    cel(ctx, 'cu.t2', cuT2, c, { s: 3.8, hl: false, inner: swirl(23, -12) });
    cel(ctx, 'cu.t3', cuT3, c, { s: 3.2, hl: [-6, -27, 7, 3, -0.3] });
    cel(ctx, 'cu.tip', cuTip, c, { s: 2, hl: false, lw: 3 });
    // a few cream sprinkles (never a cherry: a red cherry would read as an answer colour)
    [[-22, 4, 0.6], [16, 6, -0.5], [-6, -12, 1.1], [14, -14, 0.2], [-24, -6, -1.0], [26, -2, 0.9]].forEach(function (r, i) {
      ctx.save(); ctx.translate(r[0], r[1]); ctx.rotate(r[2]);
      ctx.fillStyle = i % 2 ? '#FFFFFF' : '#FFF1D6'; ctx.strokeStyle = rgba('#7A6A5A', 0.5); ctx.lineWidth = 1;
      ctx.beginPath(); rrect(ctx, -3.8, -1.4, 7.6, 2.8, 1.4); ctx.fill(); ctx.stroke(); ctx.restore();
    });
  } };
  var maTop = function (t) { t.moveTo(-44, -5); t.bezierCurveTo(-46, -34, -28, -40, 0, -40); t.bezierCurveTo(28, -40, 46, -34, 44, -5); t.closePath(); };
  var maBot = function (t) { t.moveTo(-44, 9); t.lineTo(44, 9); t.bezierCurveTo(46, 38, 28, 45, 0, 45); t.bezierCurveTo(-28, 45, -46, 38, -44, 9); t.closePath(); };
  var maFill = function (t) { rrect(t, -40, -7, 80, 18, 6); };
  function ruffle(ctx, y, c) {   // the macaron's frilly "foot"
    ctx.fillStyle = mix(c.base, c.light, 0.35); ctx.strokeStyle = lineOf(c); ctx.lineWidth = 2;
    ctx.beginPath();
    for (var x = -40; x <= 40; x += 8) { ctx.moveTo(x + 4.2, y); ctx.arc(x, y, 4.2, 0, TAU); }
    ctx.fill(); ctx.stroke();
  }
  TR.macaron = { foot: 46, head: -41, draw: function (ctx, c) {
    cel(ctx, 'ma.fill', maFill, CREAM, { s: 2, line: CREAM.line, lw: 2.8, hl: false });
    ruffle(ctx, 11, c); cel(ctx, 'ma.bot', maBot, c, { s: 4.4, hl: false });
    ruffle(ctx, -6, c); cel(ctx, 'ma.top', maTop, c, { s: 4.4, hl: [-18, -28, 11, 4.5, -0.25] });
  } };
  var doBody = function (t) { ell(t, 0, 8, 47, 34, 0); };
  var doGlaze = function (t) {
    var pts = [];
    for (var i = 0; i < 18; i++) {
      var a = i / 18 * TAU, drip = Math.sin(a) > 0.2 ? (i % 3 === 0 ? 8 : i % 3 === 1 ? 3 : 5) * Math.sin(a) : 0;
      pts.push([Math.cos(a) * 41, 2 + Math.sin(a) * 26 + drip]);
    }
    smooth(t, pts);
  };
  var doHole = function (t) { ell(t, 0, 4, 12.5, 8, 0); };
  TR.donut = { foot: 43, head: -27, draw: function (ctx, c) {
    cel(ctx, 'do.body', doBody, BISC, { s: 5, line: BISC.line, hl: false });
    cel(ctx, 'do.glaze', doGlaze, c, { s: 3.6, lw: 3, hl: [-20, -12, 10, 4, -0.3], inner: function (x) {
      var R = [[-26, -4, 0.5], [-14, -15, -0.4], [6, -17, 0.9], [22, -9, -0.6], [30, 6, 0.3], [16, 18, 1.1], [-6, 20, -0.2], [-28, 12, 0.8], [-34, 0, -1.2], [26, 17, -0.9]];
      R.forEach(function (r, i) {
        x.save(); x.translate(r[0], r[1]); x.rotate(r[2]);
        x.fillStyle = i % 2 ? '#FFFFFF' : '#FFF1D6'; x.strokeStyle = rgba('#7A6A5A', 0.55); x.lineWidth = 1;
        x.beginPath(); rrect(x, -4.2, -1.5, 8.4, 3, 1.5); x.fill(); x.stroke(); x.restore();
      });
    } });
    ctx.fillStyle = BISC.dark; ctx.beginPath(); doHole(ctx); ctx.fill();
    ctx.fillStyle = 'rgba(110,70,36,0.5)'; ctx.beginPath(); ell(ctx, 0, 6, 10, 5.5, 0); ctx.fill();
    ctx.strokeStyle = lineOf(c); ctx.lineWidth = 2.6; ctx.beginPath(); doHole(ctx); ctx.stroke();
  } };
  var jeBody = function (t) { t.moveTo(-38, 32); t.bezierCurveTo(-46, 2, -34, -38, 0, -42); t.bezierCurveTo(34, -38, 46, 2, 38, 32); t.bezierCurveTo(20, 37, -20, 37, -38, 32); t.closePath(); };
  var jePlate = function (t) { ell(t, 0, 39, 48, 8, 0); };
  TR.jelly = { foot: 48, head: -43, draw: function (ctx, c) {
    cel(ctx, 'je.plate', jePlate, CREAM, { s: 2.4, line: CREAM.line, lw: 2.8, hl: false });
    cel(ctx, 'je.body', jeBody, c, { s: 5.4, hl: false, inner: function (x) {
      x.fillStyle = rgba(c.light, 0.45); x.beginPath(); ell(x, -4, -4, 20, 26, 0); x.fill();
      x.strokeStyle = rgba(mix(c.light, '#FFFFFF', 0.3), 0.85); x.lineWidth = 3;
      x.beginPath();
      [-24, -9, 7, 22].forEach(function (fx) { x.moveTo(fx * 0.55, -38); x.quadraticCurveTo(fx * 1.12, -4, fx * 1.25, 32); });
      x.stroke();
      x.fillStyle = 'rgba(255,255,255,0.85)'; x.beginPath(); ell(x, -18, -18, 4.5, 11, 0.25); x.fill();
      dot(x, -10, -32, 2.6, 'rgba(255,255,255,0.9)');
    } });
  } };
  // lollipop: a round swirl disc in the colour with a white spiral, on a cream stick with a little bow
  var loStick = function (t) { rrect(t, -3.6, 4, 7.2, 44, 3.6); };
  var loDisc = function (t) { circ(t, 0, -18, 33); };
  function spiralPath(x, cx, cy, r0, r1, turns) {
    var n = 60; x.moveTo(cx + r0, cy);
    for (var i = 1; i <= n; i++) { var t = i / n, a = t * turns * TAU, r = r0 + (r1 - r0) * t; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
  }
  TR.lollipop = { foot: 48, head: -52, draw: function (ctx, c) {
    cel(ctx, 'lo.stick', loStick, STICK, { s: 1.6, line: STICK.line, lw: 2.6, hl: false });
    cel(ctx, 'lo.disc', loDisc, c, { s: 5, hl: false, inner: function (x) {
      x.strokeStyle = rgba('#FFFFFF', 0.92); x.lineWidth = 6; x.beginPath(); spiralPath(x, 0, -18, 2, 27, 2.4); x.stroke();
      x.fillStyle = 'rgba(255,255,255,0.75)'; x.beginPath(); ell(x, -14, -34, 8, 4, -0.6); x.fill();
    } });
    ctx.fillStyle = CREAM.base; ctx.strokeStyle = CREAM.line; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, 19); ctx.lineTo(-10, 14); ctx.lineTo(-10, 24); ctx.closePath(); ctx.moveTo(0, 19); ctx.lineTo(10, 14); ctx.lineTo(10, 24); ctx.closePath(); ctx.fill(); ctx.stroke();
    dot(ctx, 0, 19, 3, CREAM.dark);
  } };
  function treatOf(th) { var o = TREAT_ALIAS[th.obj] || th.obj; return TR[o] ? o : 'cupcake'; }

  // ================================================================= STRAWBERRIES (cookies kind: n plump strawberries on a cream plate)
  var plOuter = function (t) { ell(t, 0, 1, 50, 48, 0); };
  var COOKR = { e: [0, 1, 44.5, 41.5], cap: 17 };
  var ccache = {}, COPT = { 3: [[1, 2]], 5: [[2, 1, 2]], 7: [[2, 3, 2]] };
  function cookieLayoutC(n) {
    n = Math.max(1, Math.min(12, Math.round(num(n, 1))));
    if (ccache[n]) return ccache[n];
    var best = null;
    DOPT[n].concat(COPT[n] || []).forEach(function (rows) { var u = unitPts(rows), rs = fitR(u, COOKR); if (!best || rs > best.rs + 0.3) best = { u: u, rs: rs }; });
    var rs = n === 1 ? 28 : best.rs;
    return (ccache[n] = { n: n, rs: rs, pts: best.u.map(function (p) { return [p[0] * rs, 1 + p[1] * rs]; }) });
  }
  function cookieLayout(n) { var L = cookieLayoutC(n); return { n: L.n, rs: L.rs, pts: L.pts.map(function (p) { return [p[0], p[1] - 48]; }) }; }
  /** a plump strawberry filling the circle (x, y, rs): rounded heart-ish berry, cream seeds, a sage leafy top */
  function berryPath(t, x, y, r) {
    var top = y - r * 0.62;
    t.moveTo(x, top + r * 0.04);
    t.bezierCurveTo(x + r * 0.5, top - r * 0.12, x + r * 1.0, top + r * 0.02, x + r * 0.9, y + r * 0.12);
    t.bezierCurveTo(x + r * 0.8, y + r * 0.6, x + r * 0.3, y + r * 0.98, x, y + r * 0.98);
    t.bezierCurveTo(x - r * 0.3, y + r * 0.98, x - r * 0.8, y + r * 0.6, x - r * 0.9, y + r * 0.12);
    t.bezierCurveTo(x - r * 1.0, top + r * 0.02, x - r * 0.5, top - r * 0.12, x, top + r * 0.04);
    t.closePath();
  }
  function strawberry(ctx, x, y, rs) {
    var r = rs * 1.02, B = BERRY;
    ctx.fillStyle = B.base; ctx.beginPath(); berryPath(ctx, x, y, r); ctx.fill();
    ctx.save(); ctx.beginPath(); berryPath(ctx, x, y, r); ctx.clip();
    ctx.fillStyle = mix(B.base, B.dark, 0.55); ctx.beginPath(); berryPath(ctx, x + r * 0.16, y + r * 0.14, r); ctx.rect(x - r * 2, y - r * 2, r * 4, r * 4); ctx.fill('evenodd');
    oval(ctx, x - r * 0.42, y - r * 0.2, r * 0.2, r * 0.32, 0.35, rgba(B.light, 0.85));
    ctx.restore();
    if (r >= 7) {   // cream seeds (only when big enough to read as seeds, not noise)
      [[-0.42, 0.05], [0.0, 0.0], [0.42, 0.05], [-0.22, 0.42], [0.22, 0.42], [0, 0.74], [-0.5, -0.3], [0.5, -0.3]].forEach(function (q) {
        oval(ctx, x + q[0] * r, y + q[1] * r, Math.max(0.6, r * 0.06), Math.max(0.9, r * 0.1), q[0] * 0.6, B.seed);
      });
    }
    ctx.strokeStyle = B.line; ctx.lineWidth = Math.max(1.3, Math.min(3, r * 0.12)); ctx.beginPath(); berryPath(ctx, x, y, r); ctx.stroke();
    // the leafy top: 5 small sage leaves + a tiny stalk
    var ty = y - r * 0.58;
    ctx.fillStyle = B.leaf; ctx.strokeStyle = B.leafDark; ctx.lineWidth = Math.max(0.9, r * 0.07);
    ctx.beginPath();
    [-0.75, -0.38, 0, 0.38, 0.75].forEach(function (a) {
      var lx = x + Math.sin(a) * r * 0.46, ly = ty + Math.cos(a) * r * 0.1 + Math.abs(a) * r * 0.08;
      ctx.moveTo(x, ty - r * 0.05); ctx.quadraticCurveTo(x + Math.sin(a) * r * 0.18, ty + r * 0.2, lx, ly + r * 0.06);
      ctx.quadraticCurveTo(x + Math.sin(a) * r * 0.32, ty - r * 0.12, x, ty - r * 0.05);
    });
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = B.leafDark; ctx.lineWidth = Math.max(1.1, r * 0.1);
    ctx.beginPath(); ctx.moveTo(x, ty - r * 0.04); ctx.quadraticCurveTo(x + r * 0.04, ty - r * 0.26, x + r * 0.14, ty - r * 0.32); ctx.stroke();
  }
  function drawCookies(ctx, th) {
    var L = cookieLayoutC(th.n);
    cel(ctx, 'ck.plate3', plOuter, CREAM_TRAY, { s: 3, line: CREAM_TRAY.line, lw: 3, hl: false, inner: function (x) {
      x.strokeStyle = rgba('#FFFFFF', 0.9); x.lineWidth = 3; x.beginPath(); ell(x, 0, 1, 46.5, 44.5, 0); x.stroke();
    } });
    L.pts.forEach(function (p) { strawberry(ctx, p[0], p[1], L.rs); });
  }
  function drawRings(ctx, L, count) {   // counted dots / strawberries get a white + gold ring (vector overlay, never cached)
    var n = Math.min(count, L.n);
    for (var i = 0; i < n; i++) {
      var p = L.pts[i], rr = L.rs * 1.32 + 1;
      ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = Math.max(2, L.rs * 0.36);
      ctx.beginPath(); circ(ctx, p[0], p[1], rr); ctx.stroke();
      ctx.strokeStyle = 'rgba(240,170,40,0.95)'; ctx.lineWidth = Math.max(1.2, L.rs * 0.2);
      ctx.beginPath(); circ(ctx, p[0], p[1], rr); ctx.stroke();
    }
  }

  // ================================================================= COLOUR BLOB (a round colour splat-sweet)
  var blobP = function (x) {
    var pts = [];
    for (var j = 0; j < 14; j++) { var a = j * TAU / 14, r = 39 + (j % 2 ? -3.5 : 3.5) + (j % 5 === 0 ? 2 : 0); pts.push([Math.cos(a) * r, 2 + Math.sin(a) * r * 0.97]); }
    smooth(x, pts);
  };
  var splatP = function (x) { circ(x, 38, -32, 6.5); circ(x, -41, 28, 4.5); circ(x, 44, 22, 3.6); };
  function drawBlob(ctx, c) {
    cel(ctx, 'bl.splat', splatP, c, { s: 1.4, lw: 2.6, hl: false });
    cel(ctx, 'bl.blob2', blobP, c, { s: 5.5, hl: [-17, -18, 12, 7, -0.6], inner: function (x) {
      x.strokeStyle = rgba(mix(c.light, '#FFFFFF', 0.35), 0.75); x.lineWidth = 3.6; x.beginPath(); x.arc(0, 2, 28, 2.3, 3.1); x.stroke();
      x.strokeStyle = rgba(c.dark, 0.25); x.lineWidth = 3; x.beginPath(); x.arc(0, 2, 26, 0.2, 1.2); x.stroke();
    } });
    dot(ctx, 4, -26, 2.6, 'rgba(255,255,255,0.75)'); sparkle(ctx, 14, -24, 5, 'rgba(255,255,255,0.95)');
  }
  // ================================================================= SIGNS (dots + tiles)
  // dots sign: a round cream disc on a short caramel stick. With a numeral: a taller tablet, numeral on top, dots below.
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
        x.strokeStyle = rgba('#E2CFA8', 0.9); x.lineWidth = 2; strokeP(x, P(S.key + '.in', S.inner));
        oval(x, -20, kind === 'wide' ? -24 : -38, 11, 4, -0.35, 'rgba(255,255,255,0.8)');
      }
    });
    var by = kind === 'tall' ? -46 : kind === 'wide' ? -31 : -45;
    dot(ctx, 0, by, 2.6, '#D2B486'); dot(ctx, -0.6, by - 0.7, 0.9, 'rgba(255,255,255,0.8)');   // a tiny nail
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
    dot(ctx, x + rs * 0.08, y + rs * 0.12, rs, 'rgba(120,90,50,0.25)');   // a tiny shadow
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
      var w = s.slice(1), L = lang === 'vi' ? 'vi' : lang === 'en' ? 'en' : (KB.lang === 'vi' ? 'vi' : 'en'), got = null;
      try { if (KB.I18N && typeof KB.I18N.word === 'function') got = KB.I18N.word(L, w); } catch (e) { got = null; }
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
    var A = KB.Assets;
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
  function langOf(o) { var l = (o && o.lang) || KB.lang || (KB.I18N && KB.I18N.lang) || 'en'; return l === 'vi' ? 'vi' : 'en'; }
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
      var sw = k === 'dots' || k === 'tile' ? 0.2 : k === 'cookies' || k === 'home' ? 0.42 : k === 'treat' && treatOf(thing) === 'lollipop' ? 0.12 : 0.32;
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

  // ================================================================= CUPCAKE HOUSES (the "houses")
  // Design units: S = 100, origin = the door point (bottom-centre, on the pier deck). Pier deck x −58..58, y −6..5, posts to
  // y 10; the paper-cup liner a trapezoid x ±45 at y −40 → x ±36 at y 0; the arched door x −11..11, y −27..0; two round
  // windows r 7 at (±27, −19); the frosting roof = 3 tiers (y −56..−30, −70..−46, −81..−61) + a swirl tip to −87; the cherry
  // r 5.5 at (3, −88) (colour mode: a vanilla sprinkle star there); the sign board x −35..35, y −85..−29 on a little stick.
  var HV = 45, hgeo = {};
  function variant(seed) {
    var s = num(seed, 0);
    if (s % 1 !== 0) s = Math.floor(Math.abs(s) * 7919);
    return Math.abs(Math.floor(s)) % HV;
  }
  var CHERRY = [3, -88], CHR = 5.5;
  var BOARD = { x0: -35, y0: -85, x1: 35, y1: -29, cy: -57 };
  var WINS = [[-27, -19], [27, -19]], WR = 7;
  var hLiner = function (t) { rpoly(t, [[-45, -40], [45, -40], [36, 0], [-36, 0]], [4, 4, 5, 5]); };
  var hDoor = function (t) { t.moveTo(-11, 0); t.lineTo(-11, -16); t.arc(0, -16, 11, Math.PI, TAU); t.lineTo(11, 0); t.closePath(); };
  var hDoorFrame = function (t) { t.moveTo(-14.5, 0.5); t.lineTo(-14.5, -16); t.arc(0, -16, 14.5, Math.PI, TAU); t.lineTo(14.5, 0.5); t.closePath(); };
  var hBoard = function (t) { rrect(t, BOARD.x0, BOARD.y0, BOARD.x1 - BOARD.x0, BOARD.y1 - BOARD.y0, 13); };
  var hCherry = function (t) { circ(t, CHERRY[0], CHERRY[1], CHR); };
  var hDeck = function (t) { rrect(t, -58, -7, 116, 9, 4); };
  var hDeckFront = function (t) { rrect(t, -58, -1, 116, 6, 3); };
  var hWin = function (i) { return function (t) { circ(t, WINS[i][0], WINS[i][1], WR); }; };
  // the frosting tiers per style: 0 classic swirl (smooth tiers with drips), 1 puffy clouds (bumpy), 2 ruffled (wavy edges)
  var TIERS = [[0, -43, 54, 13], [0, -58, 41, 12], [1, -71, 27, 10]];
  function bumpyEll(t, cx, cy, rx, ry, n, amp, phase) {
    var pts = [];
    for (var i = 0; i < n * 2; i++) {
      var a = i / (n * 2) * TAU + (phase || 0), k = i % 2 ? 1 - amp : 1 + amp * 0.35;
      pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
    }
    smooth(t, pts);
  }
  function tierPath(style, i) {
    var T = TIERS[i];
    if (style === 1) return function (t) { bumpyEll(t, T[0], T[1], T[2], T[3], [8, 6, 4][i], 0.16, 0.2); };
    if (style === 2) return function (t) { bumpyEll(t, T[0], T[1], T[2], T[3], [16, 12, 9][i], 0.08, 0); };
    if (i === 0) return function (t) {   // smooth with three soft drips on the front
      t.moveTo(-54, -43);
      t.bezierCurveTo(-54, -52, -30, -56, 0, -56); t.bezierCurveTo(30, -56, 54, -52, 54, -43);
      t.bezierCurveTo(54, -36, 44, -33, 38, -32); t.quadraticCurveTo(34, -26, 30, -31);
      t.quadraticCurveTo(10, -29, 6, -30); t.quadraticCurveTo(2, -23, -2, -30);
      t.quadraticCurveTo(-18, -30, -26, -31); t.quadraticCurveTo(-30, -25, -34, -32);
      t.bezierCurveTo(-46, -34, -54, -37, -54, -43); t.closePath();
    };
    return function (t) { ell(t, T[0], T[1], T[2], T[3], 0); };
  }
  var hTip = function (t) { t.moveTo(-12, -74); t.quadraticCurveTo(-10, -85, 2, -88); t.quadraticCurveTo(0, -81, 12, -75); t.quadraticCurveTo(0, -69, -12, -74); t.closePath(); };
  function geoH(v) {
    if (hgeo[v]) return hgeo[v];
    var g = { v: v, roof: v % 3, win: Math.floor(v / 3) % 3, gum: Math.floor(v / 9) % 5 };
    g.tiers = [0, 1, 2].map(function (i) { return P('h.tier' + g.roof + i, tierPath(g.roof, i)); });
    g.tierB = [0, 1, 2].map(function (i) { return tierPath(g.roof, i); });
    return (hgeo[v] = g);
  }
  function houseBox(S, opt) {
    S = num(S, 150); var k = S / 100, o = opt || {}, col = houseColour(o);
    return {
      x0: -58 * k, y0: -98 * k, x1: 58 * k, y1: 10 * k, w: 116 * k, h: 108 * k,
      signC: [0, (col ? -58 : BOARD.cy) * k], signR: (col ? 24 : 28) * k, signW: (col ? 48 : BOARD.x1 - BOARD.x0) * k, signH: (col ? 48 : BOARD.y1 - BOARD.y0) * k,
      chimney: [CHERRY[0] * k, CHERRY[1] * k], door: { x0: -11 * k, y0: -27 * k, x1: 11 * k, y1: 0 },
      windows: WINS.map(function (p) { return [p[0] * k, p[1] * k]; })
    };
  }
  function houseColour(o) { return pal(o.color) && !NEUTRAL[o.color] ? o.color : (o.sign && o.sign.kind === 'blob' && pal(o.sign.color) && !NEUTRAL[o.sign.color] ? o.sign.color : null); }
  var FROSTC = { base: HOUSE.frost, dark: HOUSE.frostShade, light: HOUSE.frostLight };
  var LINERC = { base: HOUSE.liner, dark: HOUSE.flute, light: HOUSE.linerLight };
  var PIERC = { base: HOUSE.pier, dark: HOUSE.pierDark, light: HOUSE.pierLight };
  var CHERRYC = { base: HOUSE.cherry, dark: HOUSE.cherryDark, light: HOUSE.cherryLight };
  /** the little wooden pier the house stands on (deck + front edge + two posts into the milk) */
  function pier(ctx) {
    [[-47, 1], [47, 1]].forEach(function (p) {   // posts with a tiny milk ripple
      ctx.strokeStyle = 'rgba(234,220,196,0.9)'; ctx.lineWidth = 1.6; ctx.beginPath(); ell(ctx, p[0], 10, 7, 2, 0); ctx.stroke();
      cel(ctx, 'h.post' + p[0], function (t) { rrect(t, p[0] - 4, 1, 8, 9.5, 2.5); }, { base: HOUSE.post, dark: HOUSE.pierDark, light: HOUSE.pierLight }, { s: 1.4, line: HOUSE.pierLine, lw: 2.2, hl: false });
    });
    cel(ctx, 'h.deckf', hDeckFront, { base: HOUSE.pierDark, dark: mix(HOUSE.pierDark, HOUSE.pierLine, 0.4), light: HOUSE.pier }, { s: 1.2, line: HOUSE.pierLine, lw: 2.4, hl: false });
    cel(ctx, 'h.deck', hDeck, PIERC, { s: 1.6, line: HOUSE.pierLine, lw: 2.6, hl: false, inner: function (x) {
      x.strokeStyle = rgba(HOUSE.pierDark, 0.8); x.lineWidth = 1.3; x.beginPath();
      for (var px = -44; px <= 44; px += 14.7) { x.moveTo(px, -7); x.lineTo(px, 2); }
      x.stroke();
      x.fillStyle = rgba(HOUSE.pierLight, 0.9); x.fillRect(-58, -7, 116, 1.8);
      [-51, -22, 7, 36].forEach(function (nx) { dot(x, nx, -3, 0.9, HOUSE.pierLine); });
    } });
  }
  /** the fluted paper-cup liner with the door frame, door interior and windows (unlit) */
  function liner(ctx, g) {
    cel(ctx, 'h.liner', hLiner, LINERC, { s: 3, line: HOUSE.linerLine, hl: false, inner: function (x) {
      // flutes: alternate darker stripes between the pleats
      x.fillStyle = rgba(HOUSE.flute, 0.75);
      for (var i = -5; i < 5; i += 2) {
        var a0 = i * 9.6, a1 = (i + 1) * 9.6, b0 = i * 7.7, b1 = (i + 1) * 7.7;
        x.beginPath(); poly(x, [[a0, -41], [a1, -41], [b1, 1], [b0, 1]]); x.fill();
      }
      x.strokeStyle = rgba(HOUSE.linerLine, 0.35); x.lineWidth = 1.2; x.beginPath();
      for (var j = -5; j <= 5; j++) { x.moveTo(j * 9.6, -41); x.lineTo(j * 7.7, 1); }
      x.stroke();
      x.fillStyle = rgba(HOUSE.linerLight, 0.7); x.fillRect(-46, -2.6, 92, 2.6);   // the rolled bottom edge
    } });
    // door frame (a cream piped arch) + the dark doorway behind the door
    cel(ctx, 'h.dframe', hDoorFrame, { base: HOUSE.frost, dark: HOUSE.frostShade, light: '#FFFFFF' }, { s: 1.6, line: HOUSE.linerLine, lw: 2.4, hl: false });
    var gi = ctx.createLinearGradient(0, -27, 0, 0); gi.addColorStop(0, HOUSE.inside); gi.addColorStop(1, HOUSE.insideLow);
    ctx.fillStyle = gi; fillP(ctx, P('h.door', hDoor));
    ctx.strokeStyle = HOUSE.doorLine; ctx.lineWidth = 2; strokeP(ctx, P('h.door', hDoor));
    // windows (style: 0 cross mullion, 1 plain with a sill, 2 four-pane with a frosting trim)
    WINS.forEach(function (w, i) {
      var wp = P('h.win' + i, hWin(i));
      dot(ctx, w[0], w[1], WR + 2.4, HOUSE.frost);
      ctx.fillStyle = HOUSE.win; fillP(ctx, wp);
      ctx.save(); clipP(ctx, wp); oval(ctx, w[0] - 2.4, w[1] - 2.6, 2.8, 1.7, -0.5, rgba(HOUSE.winLight, 0.95)); ctx.restore();
      winBars(ctx, g, w);
      ctx.strokeStyle = HOUSE.linerLine; ctx.lineWidth = 2.2; ctx.beginPath(); circ(ctx, w[0], w[1], WR + 2.4); ctx.stroke();
      if (g.win === 1) cel(ctx, 'h.sill' + i, function (t) { rrect(t, w[0] - 9, w[1] + WR + 1, 18, 3.6, 1.8); }, FROSTC, { s: 1, line: HOUSE.frostLine, lw: 1.8, hl: false });
    });
  }
  function winBars(ctx, g, w) {
    ctx.strokeStyle = HOUSE.frost; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(w[0] - WR, w[1]); ctx.lineTo(w[0] + WR, w[1]);
    if (g.win !== 1) { ctx.moveTo(w[0], w[1] - WR); ctx.lineTo(w[0], w[1] + WR); }
    if (g.win === 2) { ctx.moveTo(w[0] - WR * 0.7, w[1] - WR * 0.7); ctx.lineTo(w[0] + WR * 0.7, w[1] + WR * 0.7); }
    ctx.stroke();
  }
  /** the puffy swirl frosting roof (vanilla, or the answer colour) */
  function frosting(ctx, g, F, line) {
    for (var i = 0; i < 3; i++) {
      var T = TIERS[i];
      cel(ctx, 'h.tier' + g.roof + i, g.tierB[i], F, { s: [3.6, 3.2, 2.8][i], line: line, hl: false, inner: function (x) {
        // a soft swirl highlight along the upper-left of each tier
        x.strokeStyle = rgba(mix(F.light, '#FFFFFF', 0.4), 0.95); x.lineWidth = [3.4, 3, 2.6][i];
        x.beginPath(); x.ellipse(T[0], T[1], T[2] * 0.78, T[3] * 0.5, 0, Math.PI * 1.06, Math.PI * 1.6); x.stroke();
      } });
    }
    cel(ctx, 'h.tip', hTip, F, { s: 2, line: line, lw: 2.8, hl: [-3, -80, 3, 1.6, -0.5] });
  }
  /** seeded topping on the frosting: 0 sprinkles · 1 sugar pearls · 2 wafer stick · 3 drizzle · 4 none */
  function topping(ctx, g, coloured) {
    var kind = g.gum, tint = GUMS[g.v % GUMS.length];
    if (kind === 0) {
      [[-36, -45, 0.6], [-14, -50, -0.5], [18, -48, 1.1], [40, -41, 0.2], [-24, -62, -1.0], [6, -63, 0.9], [26, -59, -0.3], [-8, -74, 0.4], [12, -72, -0.8]].forEach(function (r, i) {
        ctx.save(); ctx.translate(r[0], r[1]); ctx.rotate(r[2]);
        ctx.fillStyle = coloured ? (i % 2 ? '#FFFFFF' : '#FFF4DA') : SPRINKLES[(i + g.v) % SPRINKLES.length];
        ctx.strokeStyle = rgba('#7A6A5A', 0.45); ctx.lineWidth = 0.9;
        ctx.beginPath(); rrect(ctx, -3.6, -1.3, 7.2, 2.6, 1.3); ctx.fill(); ctx.stroke(); ctx.restore();
      });
    } else if (kind === 1) {
      [[-40, -44], [-26, -51], [-10, -53], [8, -53], [24, -51], [40, -44], [-28, -60], [-12, -66], [12, -66], [28, -60], [-14, -76], [16, -75]].forEach(function (p) {
        dot(ctx, p[0], p[1], 2.2, '#FFFDF6'); dot(ctx, p[0] - 0.7, p[1] - 0.8, 0.8, '#FFFFFF');
        ctx.strokeStyle = rgba('#B79A70', 0.6); ctx.lineWidth = 0.8; ctx.beginPath(); circ(ctx, p[0], p[1], 2.2); ctx.stroke();
      });
    } else if (kind === 2) {   // a rolled wafer stick poking out of the top tier
      ctx.save(); ctx.translate(-26, -62); ctx.rotate(-0.75);
      cel(ctx, 'h.wafer', function (t) { rrect(t, -3.2, -16, 6.4, 18, 2.4); }, { base: '#E8C890', dark: '#C9A06A', light: '#F6E2BC' }, { s: 1.2, line: '#8E6A3E', lw: 2, hl: false, inner: function (x) {
        x.strokeStyle = 'rgba(142,106,62,0.6)'; x.lineWidth = 1; x.beginPath(); for (var yy = -14; yy < 2; yy += 4) { x.moveTo(-3.2, yy + 2); x.lineTo(3.2, yy); } x.stroke();
      } });
      ctx.restore();
    } else if (kind === 3) {   // a soft drizzle across the middle tier
      ctx.strokeStyle = coloured ? 'rgba(255,250,238,0.95)' : mix(tint, '#B79A70', 0.25); ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-36, -58); ctx.quadraticCurveTo(-24, -50, -14, -60); ctx.quadraticCurveTo(-2, -50, 10, -60); ctx.quadraticCurveTo(22, -50, 34, -59); ctx.stroke();
    }
  }
  /** the cherry (neutral houses) or a vanilla sprinkle star (colour houses: a red-ish cherry must never compete) */
  function topper(ctx, coloured) {
    if (coloured) {
      cel(ctx, 'h.star', function (t) { rpoly(t, starPts(CHERRY[0], CHERRY[1], 8.2, 3.8), 1.2); }, VANILLA, { s: 1.4, line: '#A88A58', lw: 2.2, hl: false });
      dot(ctx, CHERRY[0] - 1.6, CHERRY[1] - 2, 1.2, 'rgba(255,255,255,0.9)');
      return;
    }
    ctx.strokeStyle = HOUSE.stem; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(CHERRY[0] + 1, CHERRY[1] - CHR + 0.6); ctx.quadraticCurveTo(CHERRY[0] + 2, CHERRY[1] - 9, CHERRY[0] + 7, CHERRY[1] - 10.5); ctx.stroke();
    cel(ctx, 'h.cherry', hCherry, CHERRYC, { s: 1.4, line: HOUSE.cherryDark, lw: 2.2, hl: [CHERRY[0] - 1.8, CHERRY[1] - 2, 1.8, 1.2, -0.6] });
  }
  /** powdered sugar (the inherited snow option; harmless and faint) */
  function sugar(ctx, q) {
    if (!(q > 0)) return;
    ctx.save(); ctx.globalAlpha *= 0.8 * q;
    [[-42, -50], [-30, -54], [-18, -55], [-4, -56], [10, -55], [24, -54], [38, -51], [-30, -66], [-16, -69], [0, -70], [16, -69], [30, -66], [-14, -79], [0, -81], [14, -79]].forEach(function (p, i) {
      dot(ctx, p[0], p[1], 1.2 + (i % 3) * 0.4, SNOWC.base);
    });
    ctx.restore();
  }
  /** the static body (cached): pier, liner + windows + doorway, frosting, topping, cherry / star, sign board, sugar */
  function houseBody(ctx, g, colour, sign, q, lang, img) {
    var c = colour ? pal(colour) : null;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    pier(ctx);
    liner(ctx, g);
    var F = c ? { base: c.base, dark: c.dark, light: c.light } : FROSTC, line = c ? lineOf(c) : HOUSE.frostLine;
    frosting(ctx, g, F, line);
    topping(ctx, g, !!c);
    topper(ctx, !!c);
    sugar(ctx, q);
    if (!c && sign) {
      // the little stick from the board down to the door arch, then the cream board
      cel(ctx, 'h.stick', function (t) { rrect(t, -3, BOARD.y1 - 2, 6, 6, 2); }, POST, { s: 1, line: POST.line, lw: 2, hl: false });
      cel(ctx, 'h.board', hBoard, SIGN, { s: 3.4, line: SIGN.line, lw: 3.6, hl: false, inner: function (x) {
        x.strokeStyle = rgba('#FFFFFF', 0.9); x.lineWidth = 2.2; x.beginPath(); rrect(x, BOARD.x0 + 4, BOARD.y0 + 4, 62, 48, 9); x.stroke();
      } });
      ctx.save(); ctx.beginPath(); rrect(ctx, BOARD.x0 + 1, BOARD.y0 + 1, 68, 54, 12); ctx.clip();
      boardThing(ctx, sign, lang, img);
      ctx.restore();
    }
  }
  /** a thing on the sign board (board inner ≈ 66 × 52 at centre (0, −57)); dots / tiles are drawn straight on the board */
  function boardThing(ctx, th, lang, img) {
    var k = kindOf(th), CX = 0, CY = BOARD.cy, D = CY + 61;   // D: the shift from the old board centre (−61)
    if (k === 'dots') {
      var n = Math.max(1, Math.min(12, Math.round(num(th.n, 1))));
      if (th.numeral) {
        var two = n >= 10, dvx = two ? 4 : -1;   // two-digit numerals get a wider column
        signText(ctx, String(n), two ? -15 : -17, CY + 1, two ? 34 : 27, 42, INK);
        ctx.strokeStyle = rgba(SIGN.line, 0.5); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(dvx, -83 + D); ctx.lineTo(dvx, -39 + D); ctx.stroke();
        boardDots(ctx, n, { r: [dvx + 3, -85 + D, 32, -37 + D], cap: 8 });
      } else boardDots(ctx, n, { r: [-32, -86 + D, 32, -36 + D], cap: 11 });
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
  var HSW = 132, HSH = 118, HSX = 66, HSY = 106;   // house sprite box (design units) and the origin inside it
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
    // on the milk: the soft shadow under the pier and the active ripple ring
    ctx.fillStyle = sh(0.18); ctx.beginPath(); ell(ctx, 3, 8, 62, 7, 0); ctx.fill();
    if (act > 0.01) {
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * act).toFixed(3) + ')'; ctx.lineWidth = 4;
      ctx.beginPath(); ell(ctx, 0, 6, 68, 11, 0); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,226,140,' + (0.55 * act).toFixed(3) + ')'; ctx.lineWidth = 2;
      ctx.beginPath(); ell(ctx, 0, 6, 74, 13, 0); ctx.stroke();
    }
    ctx.scale(1 + (1 - sq) * 0.5, sq);
    if (act > 0.01) ctx.translate(0, -3 * act);
    if (glow > 0.01) {   // hint: a warm outline around the whole house
      var parts = [['l', hLiner], ['c', hCherry], ['t', hTip]].concat(g.tierB.map(function (b, i) { return ['t' + g.roof + i, b]; })).concat(board ? [['s', hBoard]] : []);
      [[13, 'rgba(255,196,70,', 0.5], [7, 'rgba(255,226,130,', 0.95]].forEach(function (L) {
        ctx.strokeStyle = L[1] + (L[2] * glow).toFixed(3) + ')'; ctx.lineWidth = L[0];
        parts.forEach(function (p) { strokeP(ctx, P('h.glow' + p[0], p[1])); });
      });
    }
    drawHouseBody(ctx, g, colour, sign, q, lang);
    // lit: the windows glow warm (+ a soft halo), the doorway glows when the door is open
    if (lit > 0.01) {
      WINS.forEach(function (w, i) {
        var hg = ctx.createRadialGradient(w[0], w[1], 2, w[0], w[1], 17);
        hg.addColorStop(0, rgba(HOUSE.litLight, 0.55 * lit)); hg.addColorStop(1, rgba(HOUSE.lit, 0));
        ctx.fillStyle = hg; ctx.beginPath(); circ(ctx, w[0], w[1], 17); ctx.fill();
        var wp = P('h.win' + i, hWin(i));
        ctx.save(); ctx.globalAlpha *= lit;
        var gw = ctx.createLinearGradient(0, w[1] - WR, 0, w[1] + WR); gw.addColorStop(0, HOUSE.litLight); gw.addColorStop(1, HOUSE.lit);
        ctx.fillStyle = gw; fillP(ctx, wp);
        winBars(ctx, g, w);
        ctx.strokeStyle = HOUSE.linerLine; ctx.lineWidth = 2.2; ctx.beginPath(); circ(ctx, w[0], w[1], WR + 2.4); ctx.stroke();
        ctx.restore();
      });
      if (door > 0.02) {
        ctx.save(); clipP(ctx, P('h.door', hDoor));
        var gd = ctx.createRadialGradient(0, -4, 1, 0, -10, 24);
        gd.addColorStop(0, rgba(HOUSE.litLight, 0.95 * lit * door)); gd.addColorStop(1, rgba(HOUSE.lit, 0.3 * lit * door));
        ctx.fillStyle = gd; ctx.fillRect(-12, -28, 24, 29); ctx.restore();
      }
    }
    // the door: hinged on the left, it swings open (the panel narrows towards the hinge)
    if (door < 0.995) {
      var D = c ? { base: c.base, dark: c.dark, light: c.light } : { base: HOUSE.door, dark: HOUSE.doorDark, light: '#E0B888' }, dl = c ? lineOf(c) : HOUSE.doorLine;
      var wk = 1 - 0.88 * door;
      ctx.save(); clipP(ctx, P('h.door', hDoor));
      ctx.translate(-11, 0); ctx.scale(wk, 1); ctx.translate(11, 0);
      cel(ctx, 'h.dpanel', hDoor, D, { s: 2.4, line: false, hl: false, inner: function (x) {
        x.strokeStyle = rgba(D.dark, 0.55); x.lineWidth = 1.6; x.beginPath(); rrect(x, -7, -20, 14, 9, 3.5); rrect(x, -7, -9, 14, 7, 2.5); x.stroke();
        x.fillStyle = rgba(mix(D.light, '#FFFFFF', 0.4), 0.7); x.beginPath(); ell(x, -4, -22, 3, 1.6, -0.4); x.fill();
      } });
      dot(ctx, 6.5, -10, 1.8, c ? '#FFF6E4' : '#F6E2BC'); ctx.strokeStyle = dl; ctx.lineWidth = 1; ctx.beginPath(); circ(ctx, 6.5, -10, 1.8); ctx.stroke();
      ctx.strokeStyle = dl; ctx.lineWidth = 2.4 / Math.max(0.2, wk); strokeP(ctx, P('h.door', hDoor));
      ctx.restore();
      if (door > 0.02) { ctx.fillStyle = sh(0.3 * Math.min(1, door * 3)); ctx.fillRect(-11 + 22 * wk, -26, 2.4, 26); }
      ctx.strokeStyle = HOUSE.doorLine; ctx.lineWidth = 2; strokeP(ctx, P('h.door', hDoor));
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
    var k = Math.abs(Math.round(num(kind, 0))) % 6, col = SPRINKLES[k], line = mix(col, '#8A7460', 0.42);
    ctx.save(); ctx.rotate(num(rot, 0));
    ctx.fillStyle = col; ctx.strokeStyle = line; ctx.lineWidth = Math.max(0.7, r * 0.14);
    ctx.beginPath();
    if (k < 3) rrect(ctx, -r, -r * 0.34, r * 2, r * 0.68, r * 0.34);   // a sprinkle rod
    else circ(ctx, 0, 0, r * 0.55);                                  // a round nonpareil
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath();
    if (k < 3) rrect(ctx, -r * 0.7, -r * 0.2, r * 0.9, r * 0.16, r * 0.08);
    else ell(ctx, -r * 0.18, -r * 0.2, r * 0.18, r * 0.12, -0.6);
    ctx.fill();
    ctx.restore();
  }
  /** a milk bubble: a faint milky body, a pastel rainbow sheen, a thin cream rim and a white highlight (centred, radius r) */
  var BUBBLE_SHEEN = ['#EED8DE', '#EFE5D2', '#DCEBD6', '#D4E2F0', '#E2D8EE'];   // pastel, HSL S ≤ 0.5
  function drawBubble(ctx, r, a) {
    if (!ctx) return;
    a = a == null ? 1 : clamp01(a); r = num(r, 20); if (a <= 0.001 || !(r > 0)) return;
    ctx.save(); ctx.globalAlpha *= a;
    var body = ctx.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.1, 0, 0, r);
    body.addColorStop(0, 'rgba(255,253,246,0.10)'); body.addColorStop(0.75, 'rgba(255,248,236,0.22)'); body.addColorStop(1, 'rgba(255,246,228,0.55)');
    ctx.fillStyle = body; ctx.beginPath(); circ(ctx, 0, 0, r); ctx.fill();
    // the rainbow sheen: soft pastel arcs hugging the lower-right inside the rim
    ctx.lineCap = 'round';
    BUBBLE_SHEEN.forEach(function (col, i) {
      ctx.strokeStyle = rgba(col, 0.85); ctx.lineWidth = Math.max(1, r * 0.075);
      ctx.beginPath(); ctx.arc(0, 0, r * (0.86 - i * 0.065), -0.15 + i * 0.05, 1.95 - i * 0.05); ctx.stroke();
    });
    ctx.strokeStyle = rgba('#DCEBD6', 0.6); ctx.lineWidth = Math.max(1, r * 0.06);
    ctx.beginPath(); ctx.arc(0, 0, r * 0.84, 3.4, 4.1); ctx.stroke();
    // the thin cream rim
    ctx.strokeStyle = rgba('#F1E2C4', 0.95); ctx.lineWidth = Math.max(1, r * 0.06); ctx.beginPath(); circ(ctx, 0, 0, r); ctx.stroke();
    ctx.strokeStyle = rgba('#B89C70', 0.75); ctx.lineWidth = Math.max(0.8, r * 0.03); ctx.beginPath(); circ(ctx, 0, 0, r * 1.025); ctx.stroke();
    // the white highlights
    oval(ctx, -r * 0.4, -r * 0.42, r * 0.22, r * 0.12, -0.75, 'rgba(255,255,255,0.95)');
    dot(ctx, -r * 0.16, -r * 0.6, r * 0.06, 'rgba(255,255,255,0.9)');
    oval(ctx, r * 0.42, r * 0.44, r * 0.1, r * 0.05, -0.75, 'rgba(255,255,255,0.6)');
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
    ctx.strokeStyle = '#EADBBE'; ctx.lineWidth = 2.4; ctx.beginPath(); circ(ctx, 0, 0, 44); ctx.stroke();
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
      var inner = t.thing && KINDS.indexOf(t.thing.kind) >= 0 ? Object.assign({}, t.thing) : { kind: 'treat', obj: 'cupcake', color: t.color || 'vanilla' };
      var big = t.big === true || t.size === 'big';
      inner.big = true;
      if (big) { ctx.translate(0, size * 0.43); drawThing(ctx, inner, size * 0.86, { shadow: false }); }
      else {
        ctx.strokeStyle = 'rgba(138,100,64,0.45)'; if (ctx.setLineDash) ctx.setLineDash([5, 5]); ctx.lineWidth = 2;
        ctx.beginPath(); rrect(ctx, -size * 0.44, -size * 0.44, size * 0.88, size * 0.88, size * 0.12); ctx.stroke(); if (ctx.setLineDash) ctx.setLineDash([]);
        ctx.translate(0, size * 0.42); drawThing(ctx, inner, size * 0.86 * SMALL, { shadow: false });
      }
    } else {
      dot(ctx, 0, 0, size * 0.35, '#FFF6E4'); ctx.strokeStyle = '#C9A06E'; ctx.lineWidth = 3; ctx.beginPath(); circ(ctx, 0, 0, size * 0.35); ctx.stroke();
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
    var F = '#FFF8EE', L = '#C9B08A', EDGE = '#5E4632';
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
    ctx.strokeStyle = '#EFE2CC'; ctx.lineWidth = s * 0.03;
    ctx.beginPath(); ctx.moveTo(0, s * 0.5); ctx.lineTo(s * 0.18, s * 0.5); ctx.moveTo(0, s * 0.62); ctx.lineTo(s * 0.18, s * 0.62); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ell(ctx, -s * 0.03, s * 0.12, s * 0.025, s * 0.07, 0); ctx.fill();
    // cuff: a cream baker's sleeve with a sage trim
    ctx.fillStyle = '#FFFDF6'; ctx.strokeStyle = '#9A8A70'; ctx.lineWidth = s * 0.03;
    ctx.beginPath(); rrect(ctx, -s * 0.25, s * 0.76, s * 0.46, s * 0.14, s * 0.06); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#B9C7A0'; ctx.fillRect(-s * 0.23, s * 0.805, s * 0.42, s * 0.04);
    ctx.restore();
  }

  function clearCache() { pcache = {}; pN = 0; bcache = {}; lcache = {}; ccache = {}; scache = {}; sN = 0; hgeo = {}; lineMemo = {}; }

  KB.HouseArt = {
    drawHouse: drawHouse, houseBox: houseBox, drawThing: drawThing, drawHomeBadge: drawHomeBadge, drawSnowflake: drawSnowflake,
    drawIcon: drawIcon, drawHintHand: drawHintHand, drawHeartPuff: drawHeartPuff, drawSprinkle: drawSprinkle, drawBubble: drawBubble,
    dotLayout: function (n, numeral) { return dotLayout(n, numeral); }, cookieLayout: function (n) { return cookieLayout(n); },
    thingTop: thingTop, variant: variant,
    houseStyle: function (seed) { var g = geoH(variant(seed)); return { roof: g.roof, win: g.win, gum: g.gum, frosting: g.roof, windows: g.win, topping: g.gum }; },
    pal: function (n) { return pal(n) || null; }, lineOf: function (c) { var p = typeof c === 'string' ? pal(c) : c; return p ? lineOf(p) : null; },
    contrast: contrast, tileText: function (t, lang) { return tileText(t || {}, lang); },
    PALETTE: FALLBACK, HOUSE: HOUSE, SIGN: SIGN, TABLE: TABLE, GROUNDS: GROUNDS, FONT: FONT, INK: INK, SPRINKLES: SPRINKLES, GUMS: GUMS,
    STAR: STAR, BERRY: BERRY, VANILLA: VANILLA, BUBBLE_SHEEN: BUBBLE_SHEEN, TREATS: TREATS, TREAT_ALIAS: TREAT_ALIAS, SHAPES: SHAPES, ANIMALS: ANIMALS, HOMES: HOMES, KINDS: KINDS, SMALL: SMALL,
    thingKey: function (t, lang) { return thingKey(t, lang); }, clearCache: clearCache, stats: stats
  };
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
