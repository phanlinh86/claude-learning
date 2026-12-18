/* Tutu's Mushroom Band — TB.DrumArt (character artist B), DESIGN §T.1 / §T.2 (overrides) / §3 / §4.2. Everything here is drawn by
 * code on a 2D canvas (original paths, no images). Back-garden look: bouncy mushrooms with spotted caps in the answer colours,
 * neutral tan mushrooms carrying shape / glyph / seed-dot emblems, garden animals peeking from behind a small mushroom, the big
 * brown mushroom with a gold leaf, low mossy tree stumps, a bluebell vine between two bean poles, a tin watering can on a
 * shepherd's crook, a wooden plant label, pastel butterflies.
 *
 *   drawDrum(ctx, thing, size, opt)  a MUSHROOM. origin = the BOTTOM CENTRE of the stalk (where it stands on its stump); the
 *       body stands UP (−y). size = the longest side (cap width).
 *       thing = { kind: 'drum'|'shape'|'big'|'dots'|'animal'|'glyph', color?, shape?, n?, animal?, text?, big? }
 *         drum   spotted cap in TB.PALETTE[color]                       shape  tan cap with a big TB.SHAPES emblem in thing.color
 *         dots   tan cap with n (0–12) seed dots (dice 1–6)             glyph  tan cap with a chunky letter / number
 *         big    the big brown (porcini) mushroom with a gold leaf      animal TB.ANIMALS friend peeking from behind a small tan
 *                                                                              mushroom, paws / wings on its cap
 *       opt = { glow 0..1, ring 0..1 (rim flash + sound rings), dull 0|1 (wrong: no flash / rings), sq (vertical squash, 1 = rest;
 *               width × 1/√sq, bottom stays at the anchor), skin 0..1 + skinPh rad (CAP BOUNCE: lift 0.10·size·skin·|sin ph|,
 *               cap scaleY 1 − 0.18·skin·sin ph, scaleX = 1/scaleY; the stalk stretches to follow and compresses a little on
 *               the down beat; dew beads jiggle), dim 0..1, night 0..1 (thin light rim only), pop 0..1.5 (scale about the
 *               anchor), count -1|0..n (dots: the first `count` seeds get a gold ring), sing 0..1 (animal mouth + sound lines) }
 *   bodyBox(thing, size) → { w, h, cy }   visible box at rest (w, h ≤ size); cy = body centre offset from the anchor (< 0)
 *   drawCushion(ctx, x, y, w, opt)        a LOW MOSSY TREE STUMP; origin = the centre of its cut top (the mushroom stands there).
 *                                         Height ≈ 0.27 w. opt { dent −1..1 (the top squishes down like a sponge; the stump's
 *                                         foot stays on the lawn: the art lowers it by cushionDip), rip 0..1 (1 = fresh dew
 *                                         spray: droplets hop outward in arcs + a ring on the moss, fading as rip → 0), t, wind 0..1
 *                                         (grass blades sway), tilt (ignored), alpha, pop 0..1.5 (grows out of the lawn) }
 *   cushionDip(w, dent) → px              how far the pad sinks for that dent = the world's padY sink
 *                                         (TB.CONFIG dentPx · cushionHK / cushionK · w; dentUpK for negative dents)
 *   drawGarland(ctx, garland, lanterns, opt)   a flowering vine between the tops of two bamboo bean poles at x0 / x1;
 *                                         lanterns[i] = {x, y (on the vine), lit, color|null, swing, flash} = hanging BLUEBELLS
 *                                         (closed pale bud → open glowing bell in the colour's light tone, gold when null);
 *                                         opt { t, wind 0..1, r (22), groundY (where the poles stand; else they fade out) }
 *   drawCymbal(ctx, cym, opt)             a tin watering can hanging from a black iron shepherd's crook; cym = {x, y (crook foot
 *                                         bottom centre), s (or h → s = h / 140)}; fits 120·s × 140·s; opt { tilt rad (the can
 *                                         swings about the hook), ring 0..1 (= crash: drops sprinkle from the rose + a shimmer),
 *                                         crash (alias of ring), t }
 *   drawCard(ctx, x, y, n, opt)           wooden plant label (numeral + n seed dots) on a stake in a soil mound, origin = CENTRE;
 *                                         opt { lit, pop, flash, size (label height 150) }
 *   drawNote(ctx, x, y, size, opt)        ♪ centred at (x, y), size = height; opt { color, alpha, rot }
 *   drawIcon(ctx, thing, size)            centred in size × size: any mushroom thing (no stump), or number {n} | color {color} |
 *                                         size {big, color?} | sound {animal} | letter {text}
 *   drawGhostHand(ctx, size, press)       friendly pointing hand, origin = fingertip (finger points UP-LEFT), press 0..1
 *   drawFirefly(ctx, x, y, r, glow, popped, opt)  a small pastel BUTTERFLY (wingspan ≈ 1.7 r): alpha ∝ glow (≤ 1), glow > 1 →
 *                                         soft halo; glow > 1 or popped → it flutters off (fading, sparkle trail; progress from
 *                                         glow 1.6 → 0). opt { t (s; wings flap — default: the clock), i (colour 0..3: lilac,
 *                                         peach, sky, mint; default from r), dir (±1 facing) }. drawButterfly = the same.
 *   Helpers: pal(color), PALETTE, CAP_TAN, PORCINI, STALK, GILL, STUMP, MOSS, TIN, IRON, BAMBOO, VINE, LABEL, SEED, DEW, GOLD,
 *            SLATE, OUT, FONT, SHAPES, ANIMALS, KINDS, CYMBAL_H, MUSH (geometry), capBounce(opt), thingKey, lanternRadius,
 *            cushionDip, clearCache.
 *
 * Mushrooms are designed in a 100-unit box (x −50..50, y −100..0, anchor at (0, 0)); the ctx is scaled by size / 100.
 * Path2D objects are cached per part (size independent — equivalent to per thing+size because the ctx is scaled).
 * Node-safe at load (no DOM). Without Path2D (node tests) paths are rebuilt on the ctx each draw.
 */
(function (G) {
  'use strict';
  var TB = G.TB = G.TB || {};

  var TAU = Math.PI * 2, LW = 3.2;            // outline width in the 100-unit design box (≈ 3.6 px at 112)
  var FONT = 'ui-rounded, "Arial Rounded MT Bold", Nunito, "Arial Black", system-ui, sans-serif';
  var FALLBACK = {
    red:    { base: '#E84A4A', dark: '#A8282E', light: '#F7A0A0' },
    blue:   { base: '#3C8DE8', dark: '#1F5BA8', light: '#A6CCF5' },
    yellow: { base: '#FFD23F', dark: '#C99A12', light: '#FFEB9C' },
    green:  { base: '#4CC26B', dark: '#2A8343', light: '#A8E6B8' },
    orange: { base: '#FF9A2E', dark: '#C4650C', light: '#FFCB8E' },
    purple: { base: '#8E44AD', dark: '#6840A8', light: '#D2BDF3' },
    pink:   { base: '#FF8FC0', dark: '#C9558A', light: '#FFCCE2' }
  };
  var OUT = '#5A4636';                                                                       // warm dark outline (§T.2)
  var CAP_TAN = { base: '#EBD7B4', dark: '#BC9C6E', light: '#FBEEDB', line: OUT };          // neutral mushroom cap
  var PORCINI = { base: '#A8743F', dark: '#74491F', light: '#D6A469', line: '#4A2E16' };    // the big mushroom (brown, not orange)
  var STALK = { base: '#FFF3DE', dark: '#E3CFAE', light: '#FFFFFF', line: OUT };
  var GILL = { base: '#F1E0C2', dark: '#CDB48C', line: '#B39670' };
  var SPOT = '#FFFDF6';
  var DEW = { base: '#CFEAF7', rim: '#7FB4CF', light: '#FFFFFF' };
  var STUMP = { top: '#E7C894', ring: '#C49A62', bark: '#8A6A4A', barkDark: '#6E5238', barkLight: '#A88762', line: '#4E3A28' };
  var MOSS = { base: '#8DBF6A', dark: '#6E9E50', light: '#B5DA92', line: '#4E7A3A' };
  var TIN = { base: '#AEB8BF', dark: '#77838C', light: '#DDE4E8', line: '#4E5860' };
  var IRON = { base: '#3E3E46', light: '#7A7A86', line: '#1F1F25' };
  var BAMBOO = { base: '#D9C08A', dark: '#A88B55', light: '#F0E0B6', line: '#7E6438' };
  var VINE = { base: '#5E9A4E', dark: '#3E6E34', leaf: '#78B45E', leafDark: '#4E8A40', light: '#A8D88A' };
  var LABEL = { base: '#EBD3A6', dark: '#A8834E', light: '#F8E8C8', line: '#7A5A32' };
  var SOIL = { base: '#7A5A3C', dark: '#5A4030', light: '#9C7A58' };
  var SEED = { base: '#5A3420', dark: '#3A2014', light: '#8A5A3C', line: '#3A2014' };
  var GOLD = { base: '#E9B949', dark: '#9C7838', light: '#F8E3A6' };
  var LEAF_GOLD = { base: '#F2C94C', dark: '#A8801E', light: '#FCE9A6', line: '#7A5A10' };
  var BULB_GOLD = '#FFE27A';
  var BUD = { base: '#E9E6F2', dark: '#C4BDD8', line: '#8E86A8' };
  var INK = '#5A3420', SLATE = '#5B6B85';
  var SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval'];
  var ANIMALS = ['frog', 'duck', 'cat', 'dog', 'hen', 'mouse', 'bee'];
  var KINDS = ['drum', 'shape', 'big', 'dots', 'animal', 'glyph'];
  var EYE = '#2F2A3A', CHEEK = '#F4A9A0', MOUTH = '#7A2E3A', TONGUE = '#F28B9A';

  // ---------------------------------------------------------------- colour helpers
  function rgb(h) { h = String(h).replace('#', ''); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
  function mix(a, b, t) {
    var A = rgb(a), B = rgb(b), o = '#';
    for (var i = 0; i < 3; i++) { var v = Math.round(A[i] + (B[i] - A[i]) * t); o += (v < 16 ? '0' : '') + v.toString(16); }
    return o.toUpperCase();
  }
  function rgba(hex, a) { var c = rgb(hex); a = +a; if (!isFinite(a)) a = 0; return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + Math.max(0, Math.min(1, a)).toFixed(3) + ')'; }
  function clamp01(v) { v = +v || 0; return v < 0 ? 0 : v > 1 ? 1 : v; }
  function num(v, d) { v = +v; return isFinite(v) ? v : d; }
  function pal(name) {
    var P = TB.PALETTE, c = P && P[name] && P[name].base ? P[name] : FALLBACK[name];
    return c || null;
  }
  function lineOf(c) { return c.line || (c.base === '#FFD23F' ? '#A87E0A' : c.dark); }
  function shadeOf(c) { return mix(c.base, c.dark, 0.36); }
  /** a colour cap's outline: the colour's dark tone pulled toward the warm outline (yellow gets a clearly darker edge) */
  function capLine(c) { return c.line || mix(c.dark, OUT, c.base === '#FFD23F' ? 0.6 : 0.42); }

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

  function circ(t, x, y, r) { r = Math.max(0.01, r); t.moveTo(x + r, y); t.arc(x, y, r, 0, TAU); t.closePath(); }
  function ell(t, x, y, rx, ry, rot) { rot = rot || 0; rx = Math.max(0.01, rx); ry = Math.max(0.01, ry); t.moveTo(x + rx * Math.cos(rot), y + rx * Math.sin(rot)); t.ellipse(x, y, rx, ry, rot, 0, TAU); t.closePath(); }
  function rrect(t, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    t.moveTo(x + r, y); t.lineTo(x + w - r, y); t.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
    t.lineTo(x + w, y + h - r); t.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    t.lineTo(x + r, y + h); t.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
    t.lineTo(x, y + r); t.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5); t.closePath();
  }
  function rpoly(t, pts, r) {   // rounded polygon: corner i rounded with radius r (number or array)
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
  function mirror(pts) { return pts.map(function (p) { return [-p[0], p[1]]; }).reverse(); }

  function hasP2D() { return typeof Path2D !== 'undefined'; }
  var pcache = {}, pN = 0, bcache = {};
  function P(key, build) {
    if (!hasP2D()) return build;
    var p = pcache[key];
    if (!p) { if (pN > 2500) { pcache = {}; pN = 0; } p = pcache[key] = new Path2D(); build(p); pN++; }
    return p;
  }
  function fillP(ctx, p) { if (typeof p === 'function') { ctx.beginPath(); p(ctx); ctx.fill(); } else ctx.fill(p); }
  function strokeP(ctx, p) { if (typeof p === 'function') { ctx.beginPath(); p(ctx); ctx.stroke(); } else ctx.stroke(p); }
  function clipP(ctx, p) { if (typeof p === 'function') { ctx.beginPath(); p(ctx); ctx.clip(); } else ctx.clip(p); }
  function bbox(key, build) { var b = bcache[key]; if (!b) { var r = new Rec(); build(r); b = bcache[key] = { x: r.x0, y: r.y0, w: r.x1 - r.x0, h: r.y1 - r.y0 }; } return b; }

  /** one-step cel shading: base, a shade crescent lower-right, a soft highlight upper-left, the outline */
  function cel(ctx, key, build, c, o) {
    o = o || {};
    var p = P(key, build), b = bbox(key, build), s = o.s != null ? o.s : Math.max(1.5, Math.min(7, Math.min(b.w, b.h) * 0.12));
    if (o.under) { ctx.strokeStyle = o.line || lineOf(c); ctx.lineWidth = 2 * (o.lw || LW); strokeP(ctx, p); }   // union outline
    ctx.fillStyle = c.base; fillP(ctx, p);
    ctx.save(); clipP(ctx, p);
    if (s !== 0) {
      ctx.fillStyle = o.shade || shadeOf(c); ctx.fillRect(b.x - 4, b.y - 4, b.w + 8, b.h + 8);
      ctx.translate(-s, -s * 1.1); ctx.fillStyle = c.base; fillP(ctx, p); ctx.translate(s, s * 1.1);
    }
    if (o.hl !== false) {
      var h = o.hl || [b.x + b.w * 0.3, b.y + b.h * 0.26, Math.max(1, b.w * 0.13), Math.max(0.8, b.h * 0.08), -0.6];
      ctx.fillStyle = o.hlc || rgba(mix(c.light, '#FFFFFF', 0.45), 0.85);
      ctx.beginPath(); ell(ctx, h[0], h[1], h[2], h[3], h[4] || 0); ctx.fill();
    }
    if (o.inner) o.inner(ctx, b);
    ctx.restore();
    if (o.line !== false && !o.under) { ctx.strokeStyle = o.line || lineOf(c); ctx.lineWidth = o.lw || LW; strokeP(ctx, p); }
    return p;
  }
  function dot(ctx, x, y, r, col) { ctx.fillStyle = col; ctx.beginPath(); circ(ctx, x, y, Math.max(0.01, r)); ctx.fill(); }
  function oval(ctx, x, y, rx, ry, rot, col) { ctx.fillStyle = col; ctx.beginPath(); ell(ctx, x, y, rx, ry, rot); ctx.fill(); }
  function line(ctx, pts, col, w) {
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
    for (var i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.stroke();
  }
  function sparkle(ctx, x, y, r, col) {
    r = Math.max(0.01, r);
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r); ctx.closePath(); ctx.fill();
  }
  function starPts(cx, cy, ro, ri) {
    var pts = [];
    for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? ri : ro; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    return pts;
  }
  /** a dew bead (white-blue water drop with a highlight) */
  function dewBead(ctx, x, y, r, a) {
    a = a == null ? 1 : a;
    ctx.fillStyle = rgba(DEW.base, 0.95 * a); ctx.beginPath(); circ(ctx, x, y, r); ctx.fill();
    ctx.strokeStyle = rgba(DEW.rim, 0.95 * a); ctx.lineWidth = Math.max(0.6, r * 0.32); ctx.beginPath(); circ(ctx, x, y, r); ctx.stroke();
    dot(ctx, x - r * 0.35, y - r * 0.38, r * 0.36, rgba('#FFFFFF', a));
  }

  // ---------------------------------------------------------------- faces
  function eye(ctx, x, y, r) {
    oval(ctx, x, y, r, r * 1.15, 0, EYE);
    dot(ctx, x - r * 0.3, y - r * 0.4, r * 0.42, '#FFFFFF');
    dot(ctx, x + r * 0.35, y + r * 0.42, r * 0.17, 'rgba(255,255,255,0.8)');
  }
  function cheek(ctx, x, y, r) { oval(ctx, x, y, r, r * 0.62, 0, rgba(CHEEK, 0.8)); }
  /** a small mouth: closed smile, or (open > 0) an open singing "o"-smile */
  function mouth(ctx, x, y, w, open, col) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (open > 0.05) {
      var h = w * (0.5 + 1.1 * open);
      var m = function (q) {
        q.moveTo(x - w, y); q.quadraticCurveTo(x, y - w * 0.25, x + w, y);
        q.quadraticCurveTo(x + w * 0.9, y + h, x, y + h); q.quadraticCurveTo(x - w * 0.9, y + h, x - w, y); q.closePath();
      };
      ctx.fillStyle = MOUTH; ctx.beginPath(); m(ctx); ctx.fill();
      ctx.save(); ctx.beginPath(); m(ctx); ctx.clip();
      ctx.fillStyle = TONGUE; ctx.beginPath(); ell(ctx, x, y + h * 0.85, w * 0.55, h * 0.32, 0); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = col; ctx.lineWidth = 1.6; ctx.beginPath(); m(ctx); ctx.stroke();
    } else {
      ctx.strokeStyle = col; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(x - w, y); ctx.quadraticCurveTo(x - w * 0.5, y + w * 0.75, x, y + w * 0.1);
      ctx.quadraticCurveTo(x + w * 0.5, y + w * 0.75, x + w, y); ctx.stroke();
    }
  }
  function whiskers(ctx, y, x0, x1, col) {
    ctx.strokeStyle = col; ctx.lineWidth = 1.1; ctx.beginPath();
    [-1, 1].forEach(function (sd) {
      ctx.moveTo(sd * x0, y - 1); ctx.lineTo(sd * x1, y - 3.5);
      ctx.moveTo(sd * x0, y + 1.2); ctx.lineTo(sd * x1, y + 2);
    });
    ctx.stroke();
  }

  // ================================================================= MUSHROOM GEOMETRY (all kinds share one builder)
  // W = cap half width, top = cap top, rim = the cap's rim line (pivot of the bounce), dip = how far the curled rim's middle
  // hangs below the rim line, gx / gy = gills (underside) ellipse half axes, sTop = stalk top (hidden under the gills),
  // sFoot / sNeck = stalk half widths at the foot / under the cap, bulge = stalk belly, skirt = the little ring (y) or null.
  var MG = {
    m:     { W: 50, top: -86, rim: -37, dip: 5, gx: 42, gy: 6.5, sTop: -38, sFoot: 20, sNeck: 15, bulge: 1.6, skirt: -24, skW: 18.5 },
    big:   { W: 50, top: -95, rim: -47, dip: 5, gx: 43, gy: 7, sTop: -48, sFoot: 24, sNeck: 18.5, bulge: 4.6, skirt: null },
    small: { W: 34, top: -41, rim: -15, dip: 3.6, gx: 28, gy: 4.2, sTop: -16, sFoot: 13, sNeck: 10, bulge: 1, skirt: -8.5, skW: 12 }
  };
  var GB = {}, FLASH = 0;
  function gp(k, name) {
    var key = 'mg.' + k + '.' + name, B = GB[key];
    if (B) return B;
    var g = MG[k], W = g.W, H = g.rim - g.top, d = g.dip;
    if (name === 'cap') B = function (t) {
      t.moveTo(-W, g.rim);
      t.bezierCurveTo(-W * 1.04, g.rim - H * 0.66, -W * 0.64, g.top, 0, g.top);
      t.bezierCurveTo(W * 0.64, g.top, W * 1.04, g.rim - H * 0.66, W, g.rim);
      t.quadraticCurveTo(W * 1.01, g.rim + d * 0.95, W * 0.84, g.rim + d * 0.8);   // the curled-under rim end
      t.quadraticCurveTo(0, g.rim + d * 1.6, -W * 0.84, g.rim + d * 0.8);
      t.quadraticCurveTo(-W * 1.01, g.rim + d * 0.95, -W, g.rim);
      t.closePath();
    };
    else if (name === 'gills') B = function (t) { ell(t, 0, g.rim + d * 0.9, g.gx, g.gy, 0); };
    else if (name === 'stalk') B = function (t) {
      var my = g.sTop * 0.45;
      t.moveTo(-g.sNeck, g.sTop);
      t.quadraticCurveTo(-g.sNeck - 2 * g.bulge - (g.sFoot - g.sNeck) * 0.4, my, -g.sFoot, -3);
      t.quadraticCurveTo(0, 3, g.sFoot, -3);
      t.quadraticCurveTo(g.sNeck + 2 * g.bulge + (g.sFoot - g.sNeck) * 0.4, my, g.sNeck, g.sTop);
      t.closePath();
    };
    else if (name === 'skirt') B = function (t) {   // a little frilly ring around the stalk
      var y = g.skirt, w = g.skW, n = 6;
      t.moveTo(-w + 1, y - 2.4);
      t.quadraticCurveTo(0, y - 4.6, w - 1, y - 2.4);
      t.quadraticCurveTo(w + 1.2, y + 1, w - 0.5, y + 2.6);
      for (var i = 0; i < n; i++) {
        var xa = w - 0.5 - i * (2 * w - 1) / n, xb = xa - (2 * w - 1) / n;
        t.quadraticCurveTo((xa + xb) / 2, y + 6.2 - Math.abs(i - (n - 1) / 2) * 0.5, xb, y + 3.2 - Math.abs(i + 1 - n / 2) * 0.25);
      }
      t.quadraticCurveTo(-w - 1.2, y + 1, -w + 1, y - 2.4);
      t.closePath();
    };
    GB[key] = B;
    return B;
  }
  function mushBox(k) { var g = MG[k]; return { w: 2 * g.W + LW, h: -g.top + LW / 2 }; }
  /** the cap bounce from skin / skinPh: { lift (units), sy, sx, ss (stalk stretch), comp (stalk squash) } */
  function capBounce(o) {
    o = o || {};
    var sk = clamp01(o.skin), ph = num(o.skinPh, 0), s = Math.sin(ph);
    var sy = 1 - 0.18 * sk * s;
    return { lift: 10 * sk * Math.abs(s), sy: sy, sx: 1 / sy, comp: 1 - 0.06 * sk * Math.max(0, -s), sk: sk, ph: ph };
  }
  function capXform(ctx, g, b) { ctx.translate(0, g.rim - b.lift); ctx.scale(b.sx, b.sy); ctx.translate(0, -g.rim); }
  function stalkXform(ctx, g, b) {
    var ss = (-g.sTop + b.lift) / -g.sTop * b.comp;
    ctx.scale(1 / Math.sqrt(ss), ss);
  }

  /** the stalk (stretched to follow the cap) with its skirt */
  function drawStalk(ctx, k, b) {
    var g = MG[k];
    ctx.save(); stalkXform(ctx, g, b);
    ctx.fillStyle = 'rgba(70,50,30,0.16)'; ctx.beginPath(); ell(ctx, 1.5, -0.5, g.sFoot + 3, 3.2, 0); ctx.fill();   // contact shadow
    cel(ctx, 'mg.' + k + '.stalk', gp(k, 'stalk'), STALK, {
      s: 0, hl: false, line: OUT, lw: LW * 0.9,
      inner: function (x) {
        x.fillStyle = rgba(STALK.dark, 0.95); x.beginPath(); ell(x, g.sFoot * 0.95, g.sTop * 0.5, g.sFoot * 0.42, -g.sTop, 0); x.fill();
        x.fillStyle = rgba(STALK.dark, 0.6); x.beginPath(); ell(x, 0, g.sTop + 2, g.sNeck * 1.3, 4.5, 0); x.fill();   // under the cap
        x.fillStyle = 'rgba(255,255,255,0.8)'; x.beginPath(); rrect(x, -g.sNeck * 0.72, g.sTop * 0.78, g.sNeck * 0.22, -g.sTop * 0.55, g.sNeck * 0.11); x.fill();
        if (k === 'big') {   // porcini net texture
          x.strokeStyle = rgba(STALK.dark, 0.9); x.lineWidth = 0.9; x.beginPath();
          for (var i = -2; i <= 2; i++) { x.moveTo(i * 8 - 4, g.sTop + 8); x.quadraticCurveTo(i * 8 + 2, g.sTop * 0.5, i * 9, -6); }
          x.stroke();
        }
        if (FLASH > 0.01) { x.fillStyle = 'rgba(255,255,255,' + (0.35 * FLASH).toFixed(3) + ')'; x.fillRect(-40, g.sTop - 4, 80, -g.sTop + 8); }
      }
    });
    if (g.skirt != null) cel(ctx, 'mg.' + k + '.skirt', gp(k, 'skirt'), STALK, { s: 1, lw: LW * 0.7, line: OUT, hl: false, shade: '#F1E2C6' });
    ctx.restore();
  }
  /** spots on a colour cap (design units of the 'm' cap; scaled for other caps) */
  var SPOTS = [[-27, -64, 8], [-1, -77.5, 6], [23, -66, 7.4], [-7, -50, 5.2], [40, -48, 4.6], [-42, -47, 4.2], [11, -49.5, 3.6]];
  var DEWS_COLOR = [[-14, -81, 2.6], [31, -56, 2.1]], DEWS_TAN = [[-38, -60, 2.5], [37, -68, 2.2]];
  /** the cap (+ gills, spots / emblem, dew) in the bounce transform. S = { cap, line, spots, dews, shade }; deco(ctx) on top. */
  function drawCap(ctx, k, S, b, deco, front) {
    var g = MG[k], sc = g.W / 50, c = S.cap;
    ctx.save(); capXform(ctx, g, b);
    // gills (underside), then the dome
    cel(ctx, 'mg.' + k + '.gills', gp(k, 'gills'), GILL, {
      s: 0, hl: false, line: OUT, lw: LW * 0.85,
      inner: function (x) {
        x.strokeStyle = rgba(GILL.line, 0.8); x.lineWidth = 0.9; x.beginPath();
        for (var i = -6; i <= 6; i++) { var gx = i / 6.5 * g.gx; x.moveTo(gx * 0.35, g.rim + g.dip * 0.9 - g.gy * 0.2); x.lineTo(gx, g.rim + g.dip * 0.9 + g.gy * 0.9); }
        x.stroke();
        x.fillStyle = rgba(GILL.dark, 0.7); x.beginPath(); ell(x, 0, g.rim + g.dip * 0.9 - 1, g.sNeck * 1.25, g.gy * 0.55, 0); x.fill();
      }
    });
    var H = g.rim - g.top;
    cel(ctx, 'mg.' + k + '.cap', gp(k, 'cap'), c, {
      s: 0, hl: false, line: S.line, lw: LW,
      inner: function (x) {
        // dome shading: shade crescent lower-right, a darker rim band, a soft highlight upper-left
        x.fillStyle = S.shade || shadeOf(c); x.beginPath(); ell(x, g.W * 0.62, g.rim - H * 0.2, g.W * 0.62, H * 0.95, -0.35); x.fill();
        x.fillStyle = rgba(c.dark, 0.32); x.beginPath(); ell(x, 0, g.rim + g.dip * 1.1, g.W * 1.08, g.dip * 2.1, 0); x.fill();
        if (S.spots) SPOTS.forEach(function (p, i) {
          var px = p[0] * sc, py = g.rim + (p[1] - MG.m.rim) * (H / (MG.m.rim - MG.m.top)), pr = p[2] * sc;
          x.fillStyle = SPOT; x.beginPath(); ell(x, px, py, pr, pr * 0.9, 0); x.fill();
          x.strokeStyle = rgba(S.line, 0.38); x.lineWidth = 1; x.beginPath(); ell(x, px, py, pr, pr * 0.9, 0); x.stroke();
          x.fillStyle = rgba(c.light, 0.5); x.beginPath(); ell(x, px + pr * 0.22, py + pr * 0.25, pr * 0.62, pr * 0.5, 0); x.fill();
          void i;
        });
        x.fillStyle = 'rgba(255,255,255,0.55)'; x.beginPath(); ell(x, -g.W * 0.42, g.top + H * 0.36, g.W * 0.2, H * 0.1, -0.75); x.fill();
        dot(x, -g.W * 0.22, g.top + H * 0.17, g.W * 0.045, 'rgba(255,255,255,0.75)');
        if (FLASH > 0.01) { x.fillStyle = 'rgba(255,255,255,' + (0.42 * FLASH).toFixed(3) + ')'; x.fillRect(-g.W - 4, g.top - 4, 2 * g.W + 8, H + 16); }
      }
    });
    if (deco) deco(ctx);
    // dew beads jiggle with the bounce
    var dews = S.dews || [];
    for (var i = 0; i < dews.length; i++) {
      var d = dews[i], jy = -2.2 * b.sk * Math.sin(b.ph * 2 + i * 1.7), jx = 0.8 * b.sk * Math.sin(b.ph * 3 + i);
      dewBead(ctx, d[0] * sc + jx, g.rim + (d[1] - MG.m.rim) * (H / (MG.m.rim - MG.m.top)) + jy, d[2] * Math.max(0.8, sc));
    }
    if (front) front(ctx);
    ctx.restore();
  }
  /** a whole mushroom of geometry k; S = cap scheme; deco on the cap (in the cap transform) */
  function mushroom(ctx, k, S, o, deco, front) {
    var b = capBounce(o);
    drawStalk(ctx, k, b);
    drawCap(ctx, k, S, b, deco, front);
    return b;
  }
  /** stroke the silhouette (rims: glow / flash / thin light edge) */
  function mushSil(ctx, k, o, extra) {
    var g = MG[k], b = capBounce(o);
    ctx.save(); stalkXform(ctx, g, b); strokeP(ctx, P('mg.' + k + '.stalk', gp(k, 'stalk'))); ctx.restore();
    ctx.save(); capXform(ctx, g, b);
    strokeP(ctx, P('mg.' + k + '.gills', gp(k, 'gills'))); strokeP(ctx, P('mg.' + k + '.cap', gp(k, 'cap')));
    if (extra) extra(ctx, b);
    ctx.restore();
  }
  function capScheme(c) { return { cap: c, line: capLine(c), spots: true, dews: DEWS_COLOR }; }
  var TAN_S = { cap: CAP_TAN, line: OUT, spots: false, dews: DEWS_TAN, shade: '#DCC398' };
  var EMB = { cy: -60, h: 42, w: 62 };   // the emblem area on the front of a cap (design units)

  // ================================================================= DRUM → colour mushroom
  var DRUM = {
    g: 'm',
    col: function (th) { return pal(th.color) || FALLBACK.red; },
    draw: function (ctx, th, o) { mushroom(ctx, 'm', capScheme(this.col(th)), o); }
  };

  // ================================================================= SHAPE mushroom (tan + big emblem)
  var SHAPE = {   // emblems in a −50..50 × 8..103 design box, scaled onto the cap front
    circle:   { b: function (t) { circ(t, 0, 55, 44); }, k: 1 },
    square:   { b: function (t) { rrect(t, -42, 13, 84, 84, 10); }, k: 0.95 },
    triangle: { b: function (t) { rpoly(t, [[0, 6], [54, 98], [-54, 98]], [9, 9, 9]); }, k: 1.06, dy: 2 },
    star:     { b: function (t) { rpoly(t, starPts(0, 59, 54, 24), [5, 2.5, 5, 2.5, 5, 2.5, 5, 2.5, 5, 2.5]); }, k: 1.1, dy: 2 },
    heart:    { b: function (t) {
      t.moveTo(0, 96);
      t.bezierCurveTo(-14, 85, -48, 66, -48, 38);
      t.bezierCurveTo(-48, 22, -36, 13, -23.5, 13);
      t.bezierCurveTo(-11, 13, -3, 20, 0, 29);
      t.bezierCurveTo(3, 20, 11, 13, 23.5, 13);
      t.bezierCurveTo(36, 13, 48, 22, 48, 38);
      t.bezierCurveTo(48, 66, 14, 85, 0, 96);
      t.closePath();
    }, k: 1.04 },
    rect:     { b: function (t) { rrect(t, -60, 28, 120, 56, 9); }, k: 1 },
    diamond:  { b: function (t) { rpoly(t, [[0, 4], [34, 55], [0, 106], [-34, 55]], [6, 6, 6, 6]); }, k: 1.04 },
    oval:     { b: function (t) { ell(t, 0, 55, 30, 45, 0); }, k: 1.02 }
  };
  function shapeOf(th) { return SHAPE[th.shape] ? th.shape : 'circle'; }
  function emblem(ctx, s, c, cy, H, W) {
    var S = SHAPE[s], b = bbox('emb.' + s, S.b), k = Math.min(H / b.h, W / b.w) * S.k;
    if (b.w * k > W + 4) k = (W + 4) / b.w;
    if (b.h * k > H + 4) k = (H + 4) / b.h;
    ctx.save(); ctx.translate(0, cy + (S.dy || 0) * k); ctx.scale(k, k); ctx.translate(0, -(b.y + b.h / 2));
    var p = P('emb.' + s, S.b);
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 8 / k; ctx.lineJoin = 'round'; strokeP(ctx, p);     // sticker edge
    cel(ctx, 'emb.' + s, S.b, c, { s: 5, lw: 3.4 / k, line: capLine(c), hl: [b.x + b.w * 0.3, b.y + b.h * 0.27, b.w * 0.12, b.h * 0.07, -0.6] });
    ctx.restore();
  }
  var SHAPED = {
    g: 'm',
    col: function (th) { return pal(th.color) || FALLBACK.blue; },
    draw: function (ctx, th, o) {
      var c = this.col(th), s = shapeOf(th);
      mushroom(ctx, 'm', TAN_S, o, function (x) { emblem(x, s, c, EMB.cy, EMB.h, EMB.w); });
    }
  };

  // ================================================================= BIG brown mushroom (beat mode) with a gold leaf
  function leafPath(t) {   // a plump leaf pointing up-right, stem at the bottom-left; centred near (0, 0), ≈ 44 × 34
    t.moveTo(-15, 15);
    t.bezierCurveTo(-22, -4, -8, -20, 20, -17);
    t.bezierCurveTo(22, 10, 2, 22, -15, 15);
    t.closePath();
  }
  function goldLeaf(ctx, cx, cy, sc, rot) {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(sc, sc); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 7 / sc + 2; ctx.beginPath(); leafPath(ctx); ctx.stroke();
    line(ctx, [-15, 15, -21, 21], '#FFFFFF', 7 / sc + 1);
    line(ctx, [-15, 15, -21, 21], LEAF_GOLD.line, 4.2); line(ctx, [-15, 15, -21, 21], LEAF_GOLD.base, 2.2);
    cel(ctx, 'leaf.gold', leafPath, LEAF_GOLD, { s: 2.4, lw: 2.8, line: LEAF_GOLD.line, hl: [-6, -8, 6, 2.4, -0.7] });
    ctx.strokeStyle = LEAF_GOLD.dark; ctx.lineWidth = 1.6; ctx.beginPath();
    ctx.moveTo(-13, 13); ctx.quadraticCurveTo(2, 2, 17, -14);                     // midrib
    [[-6, 6, -8, -4], [1, 0, 0, -11], [8, -6, 9, -14], [-4, 4, 4, 10], [4, -2, 12, 2]].forEach(function (v) { ctx.moveTo(v[0], v[1]); ctx.lineTo(v[2], v[3]); });
    ctx.stroke();
    ctx.restore();
    sparkle(ctx, cx + 20 * sc, cy - 18 * sc, 4.4, 'rgba(255,255,255,0.95)');
  }
  var BIG_S = { cap: PORCINI, line: PORCINI.line, spots: false, dews: [[-37, -62, 2.6], [36, -72, 2.2]], shade: mix(PORCINI.base, PORCINI.dark, 0.42) };
  var BIG = {
    g: 'big',
    col: function () { return PORCINI; },
    draw: function (ctx, th, o) {
      mushroom(ctx, 'big', BIG_S, o, function (x) { goldLeaf(x, 0, -72, 1.05, -0.08); });
    }
  };

  // ================================================================= DOTS mushroom (counting, age 5+): seed dots
  function seedLayout(n, cy) {
    n = Math.max(0, Math.min(12, Math.round(n) || 0));
    var out = [], dx = 19, dy = 14.5, r = 7.6;
    var DICE = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
      5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
    if (n <= 6) { (DICE[n] || []).forEach(function (p) { out.push([p[0] * dx, cy + p[1] * dy, n === 1 ? 11 : r]); }); return out; }
    var ROWS = { 7: [2, 3, 2], 8: [3, 2, 3], 9: [3, 3, 3], 10: [3, 4, 3], 11: [4, 3, 4], 12: [4, 4, 4] }[n], sx = n <= 9 ? 19 : 15.5, r2 = n <= 9 ? 6.8 : 6.2;
    ROWS.forEach(function (k, row) { for (var i = 0; i < k; i++) out.push([(i - (k - 1) / 2) * sx, cy + (row - 1) * dy, r2]); });
    return out;
  }
  /** a round seed dot (dark brown with a highlight); on → gold glow + ring */
  function seed(ctx, x, y, r, on, tight) {
    if (on) {
      var gr = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * (tight ? 1.7 : 2.3));
      gr.addColorStop(0, 'rgba(255,226,110,0.9)'); gr.addColorStop(1, 'rgba(255,226,110,0)');
      ctx.fillStyle = gr; ctx.beginPath(); circ(ctx, x, y, r * (tight ? 1.7 : 2.3)); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(1.4, r * 0.38); ctx.beginPath(); circ(ctx, x, y, r); ctx.stroke();
    dot(ctx, x, y, r, SEED.base);
    ctx.fillStyle = SEED.dark; ctx.beginPath(); ell(ctx, x + r * 0.22, y + r * 0.25, r * 0.72, r * 0.6, 0); ctx.fill();
    ctx.fillStyle = SEED.base; ctx.beginPath(); ell(ctx, x - r * 0.1, y - r * 0.08, r * 0.78, r * 0.7, 0); ctx.fill();
    oval(ctx, x - r * 0.34, y - r * 0.36, r * 0.3, r * 0.18, -0.7, rgba(SEED.light, 0.95));
    if (on) {
      var rr = r + (tight ? 1.9 : 3);
      ctx.strokeStyle = '#E8A21A'; ctx.lineWidth = tight ? 2.8 : 3.4; ctx.beginPath(); circ(ctx, x, y, rr); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.1; ctx.beginPath(); circ(ctx, x, y, rr); ctx.stroke();
    }
  }
  var DOTS = {
    g: 'm',
    col: function () { return CAP_TAN; },
    draw: function (ctx, th, o) {
      var cnt = o.count == null ? -1 : Math.round(num(o.count, -1)), n = num(th.n, 3);
      mushroom(ctx, 'm', TAN_S, o, function (x) {
        var L = seedLayout(n, EMB.cy);
        for (var i = 0; i < L.length; i++) seed(x, L[i][0], L[i][1], L[i][2], cnt >= 0 && i < cnt);
      });
    }
  };

  // ================================================================= GLYPH mushroom
  function glyphText(t) { var s = t.text != null ? String(t.text) : t.n != null ? String(t.n) : '?'; return s.length ? s.slice(0, 2) : '?'; }
  function glyphFont(px) { return '900 ' + Math.round(px * 10) / 10 + 'px ' + FONT; }
  /** chunky text centred at (x, y) fitting maxW × maxH; col = ink colour, with a white sticker lip */
  function carvedText(ctx, txt, x, y, maxW, maxH, col, edge) {
    var px = maxH * 1.12;
    ctx.font = glyphFont(px);
    var m = ctx.measureText ? ctx.measureText(txt) : null, w = m && m.width > 0 ? m.width : px * 0.64 * txt.length;
    if (w > maxW) { px *= maxW / w; ctx.font = glyphFont(px); m = ctx.measureText ? ctx.measureText(txt) : null; }
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    var asc = m && m.actualBoundingBoxAscent > 0 ? m.actualBoundingBoxAscent : px * 0.72,
      desc = m && m.actualBoundingBoxDescent >= 0 && m.actualBoundingBoxAscent > 0 ? m.actualBoundingBoxDescent : 0;
    var by = y + (asc - desc) / 2;
    ctx.lineJoin = 'round';
    if (edge !== false && ctx.strokeText) { ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = Math.max(2, px * 0.14); ctx.strokeText(txt, x, by); }
    ctx.fillStyle = mix(col, '#2F2A3A', 0.35); ctx.fillText(txt, x + 0.7, by + 1.1);       // a soft shadow
    ctx.fillStyle = col; ctx.fillText(txt, x, by);
  }
  var GLYPH = {
    g: 'm',
    col: function () { return CAP_TAN; },
    draw: function (ctx, th, o) {
      var c = pal(th.color), txt = glyphText(th), ink = c ? (c.base === '#FFD23F' ? '#C99A12' : c.base) : '#5B6B9A';
      mushroom(ctx, 'm', TAN_S, o, function (x) {
        carvedText(x, txt, 0, EMB.cy + 1, txt.length > 1 ? 66 : 52, 40, ink);
      });
    }
  };

  // ================================================================= GARDEN ANIMALS peeking from behind a small tan mushroom
  // Heads are designed around (0, 0) = head centre (≈ radius 22, nothing above −31) and drawn at (0, HY) scaled HS. Slate
  // sticker border B. The head sits BEHIND the small mushroom's cap; paws / wings rest on the cap (and bounce with it).
  var HY = -65, HS = 1.1, B = 3.2, PAWX = 20.5, PAWY = -35, PAWK = 0.86;
  var DOG_EAR = { base: '#B07C50', dark: '#73492A', light: '#D9AD82', line: '#5A3A22' };
  var BEE_DARK = { base: '#4A3A2A', dark: '#2A1E14', light: '#7A6450', line: '#2A1E14' };
  var BEE_WING = { base: '#E4F2FB', dark: '#B4D0E2', light: '#FFFFFF', line: '#8FB0C6' };
  var AN = {
    frog: {
      c: { base: '#8DBF7A', dark: '#577F48', light: '#D3EAC6' }, paw: 'frog',
      parts: [
        ['eyeL', function (t) { circ(t, -12.5, -16.5, 9.5); }], ['eyeR', function (t) { circ(t, 12.5, -16.5, 9.5); }],
        ['head', function (t) { ell(t, 0, 0, 25.5, 17.5, 0); }]
      ],
      face: function (ctx, c, o) {
        oval(ctx, 0, 8, 17, 7, 0, rgba(c.light, 0.85));
        [-12.5, 12.5].forEach(function (x) {
          cel(ctx, 'frog.w' + x, function (t) { circ(t, x, -16.5, 6.6); }, { base: '#FFFDF5', dark: '#B5C9A8', light: '#FFFFFF' }, { lw: 1.6, s: 1.2, hl: false });
          eye(ctx, x + 0.4, -16, 3.7);
        });
        dot(ctx, -3.5, -4, 1.2, c.dark); dot(ctx, 3.5, -4, 1.2, c.dark);
        cheek(ctx, -17, 2, 4); cheek(ctx, 17, 2, 4);
        if (o > 0.05) {
          var h = 4 + 8 * o;
          var m = function (q) { q.moveTo(-15, 1); q.quadraticCurveTo(0, 4, 15, 1); q.quadraticCurveTo(12, 1 + h, 0, 1 + h); q.quadraticCurveTo(-12, 1 + h, -15, 1); q.closePath(); };
          ctx.fillStyle = MOUTH; ctx.beginPath(); m(ctx); ctx.fill();
          oval(ctx, 0, 1 + h * 0.72, 6, Math.max(0.5, h * 0.22), 0, TONGUE);
          ctx.strokeStyle = c.dark; ctx.lineWidth = 1.8; ctx.beginPath(); m(ctx); ctx.stroke();
        } else {
          ctx.strokeStyle = c.dark; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(-15, 1); ctx.quadraticCurveTo(0, 10, 15, 1); ctx.stroke();
        }
      }
    },
    duck: {
      c: { base: '#F5DC8E', dark: '#B8963E', light: '#FFF6D2' }, paw: 'wing',
      parts: [
        ['tuft1', function (t) { ell(t, -3.5, -21.5, 3.2, 5.6, -0.35); }], ['tuft2', function (t) { ell(t, 3, -21.5, 2.8, 4.8, 0.4); }],
        ['head', function (t) { circ(t, 0, 0, 22); }]
      ],
      face: function (ctx, c, o) {
        var Bk = { base: '#F2A65A', dark: '#B46A2E', light: '#FAD3A8' };
        eye(ctx, -9, -6, 3.9); eye(ctx, 9, -6, 3.9);
        cheek(ctx, -15.5, 4, 3.8); cheek(ctx, 15.5, 4, 3.8);
        if (o > 0.05) {
          oval(ctx, 0, 10 + 2.5 * o, 10.5, 2.4 + 4.4 * o, 0, MOUTH);
          oval(ctx, 0, 12 + 3.6 * o, 5.5, 1.5 + 1.8 * o, 0, TONGUE);
          ctx.save(); ctx.translate(0, 6.5 * o);
          cel(ctx, 'duck.billL', function (t) { ell(t, 0, 10, 11, 4.4, 0); }, Bk, { lw: 2.2, s: 1.2, hl: false });
          ctx.restore();
          cel(ctx, 'duck.billU', function (t) { ell(t, 0, 5.8, 13, 5, 0); }, Bk, { lw: 2.2, s: 1.2, hl: [-5, 4, 3.5, 1.4, -0.2] });
        } else {
          cel(ctx, 'duck.bill', function (t) { ell(t, 0, 7.5, 13, 6.6, 0); }, Bk, { lw: 2.2, s: 1.4, hl: [-5, 5, 3.5, 1.5, -0.2] });
          ctx.strokeStyle = Bk.dark; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-11, 8); ctx.quadraticCurveTo(0, 11.5, 11, 8); ctx.stroke();
          dot(ctx, -3.5, 4.5, 1.1, Bk.dark); dot(ctx, 3.5, 4.5, 1.1, Bk.dark);
        }
      }
    },
    cat: {
      c: { base: '#E9B47E', dark: '#A8703F', light: '#F8DCBA' }, paw: 'paw', pawC: '#F2BCB8',
      parts: [
        ['earL', function (t) { rpoly(t, [[-22, -6], [-18, -26.5], [-5, -18]], [3.5, 3, 3]); }],
        ['earR', function (t) { rpoly(t, mirror([[-22, -6], [-18, -26.5], [-5, -18]]), [3, 3, 3.5]); }],
        ['head', function (t) { ell(t, 0, 0, 23, 20, 0); }]
      ],
      face: function (ctx, c, o) {
        ctx.fillStyle = '#F2BCB8'; ctx.beginPath(); rpoly(ctx, [[-18.5, -11], [-16.5, -22], [-9, -17]], 2); ctx.fill();
        ctx.beginPath(); rpoly(ctx, mirror([[-18.5, -11], [-16.5, -22], [-9, -17]]), 2); ctx.fill();
        ctx.strokeStyle = rgba(c.dark, 0.6); ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.beginPath();
        ctx.moveTo(0, -19); ctx.lineTo(0, -13); ctx.moveTo(-5, -18.5); ctx.lineTo(-4, -13.5); ctx.moveTo(5, -18.5); ctx.lineTo(4, -13.5);
        ctx.moveTo(-23, 0); ctx.lineTo(-18, 1); ctx.moveTo(23, 0); ctx.lineTo(18, 1); ctx.stroke();
        oval(ctx, -4.6, 8, 6, 4.6, 0, '#FFF4E8'); oval(ctx, 4.6, 8, 6, 4.6, 0, '#FFF4E8');
        eye(ctx, -9, -3, 4); eye(ctx, 9, -3, 4);
        cheek(ctx, -16, 5, 3.2); cheek(ctx, 16, 5, 3.2);
        ctx.fillStyle = '#E58A9E'; ctx.beginPath(); rpoly(ctx, [[-3, 3.5], [3, 3.5], [0, 6.8]], 1); ctx.fill();
        whiskers(ctx, 8, 9, 22, rgba('#7A5232', 0.6));
        if (o > 0.05) mouth(ctx, 0, 9.5, 4.4, o, c.dark);
        else {
          ctx.strokeStyle = c.dark; ctx.lineWidth = 1.7; ctx.beginPath(); ctx.moveTo(0, 6.8); ctx.lineTo(0, 9);
          ctx.moveTo(-4.2, 9); ctx.quadraticCurveTo(-2, 11.6, 0, 9); ctx.quadraticCurveTo(2, 11.6, 4.2, 9); ctx.stroke();
        }
      }
    },
    dog: {   // a small cream puppy with floppy brown ears and a brown eye patch (original)
      c: { base: '#F4E6CF', dark: '#B39A78', light: '#FFFFFF' }, paw: 'paw', pawC: '#D9B48A',
      parts: [
        ['head', function (t) { ell(t, 0, 0, 21.5, 19.5, 0); }],
        ['earL', function (t) { t.moveTo(-14, -15); t.bezierCurveTo(-26, -17, -31, -2, -27, 10); t.bezierCurveTo(-25, 16, -17, 15, -16, 8); t.bezierCurveTo(-15, 0, -11, -8, -14, -15); t.closePath(); }, DOG_EAR],
        ['earR', function (t) { t.moveTo(14, -15); t.bezierCurveTo(26, -17, 31, -2, 27, 10); t.bezierCurveTo(25, 16, 17, 15, 16, 8); t.bezierCurveTo(15, 0, 11, -8, 14, -15); t.closePath(); }, DOG_EAR]
      ],
      face: function (ctx, c, o) {
        ctx.save(); clipP(ctx, P('dog.head', AN.dog.parts[0][1]));
        oval(ctx, 9, -6, 8.5, 7.5, 0.2, '#D9AD82');                 // eye patch
        oval(ctx, 0, -19, 6, 4, 0, '#D9AD82');                      // a little brown crown spot
        ctx.restore();
        oval(ctx, 0, 7.5, 11.5, 8.2, 0, '#FFFBF4');                 // muzzle
        eye(ctx, -8.5, -5, 3.9); eye(ctx, 8.5, -5, 3.9);
        cheek(ctx, -15, 5, 3.2); cheek(ctx, 15, 5, 3.2);
        ctx.fillStyle = '#3A2A26'; ctx.beginPath(); rpoly(ctx, [[-4.6, 1.6], [4.6, 1.6], [0, 6.4]], 2.2); ctx.fill();
        dot(ctx, -1.4, 2.6, 1, 'rgba(255,255,255,0.8)');
        if (o > 0.05) mouth(ctx, 0, 9.4, 4.6, o, '#6E4A2C');
        else {
          ctx.strokeStyle = '#6E4A2C'; ctx.lineWidth = 1.7; ctx.beginPath(); ctx.moveTo(0, 6.2); ctx.lineTo(0, 9);
          ctx.moveTo(-4.6, 9); ctx.quadraticCurveTo(-2.2, 12, 0, 9); ctx.quadraticCurveTo(2.2, 12, 4.6, 9); ctx.stroke();
          oval(ctx, 1.6, 11.6, 2, 2.2, 0, TONGUE);                  // a little tongue tip
        }
      }
    },
    hen: {
      c: { base: '#F5EBDC', dark: '#B39C80', light: '#FFFFFF' }, paw: 'wing',
      parts: [
        ['comb', function (t) { circ(t, -6.5, -20.5, 5); circ(t, 0, -22, 5.5); circ(t, 6.5, -20.5, 5); }, { base: '#D9675F', dark: '#A3443E', light: '#F0A8A2' }],
        ['head', function (t) { ell(t, 0, 0, 21, 21.5, 0); }]
      ],
      face: function (ctx, c, o) {
        var BK = { base: '#E8A54B', dark: '#B07424' }, RED = '#D9675F';
        eye(ctx, -8.5, -5, 3.8); eye(ctx, 8.5, -5, 3.8);
        cheek(ctx, -14.5, 4, 3.4); cheek(ctx, 14.5, 4, 3.4);
        ctx.lineJoin = 'round';
        if (o > 0.05) {
          oval(ctx, 0, 5.5 + 2 * o, 3.6, 1.5 + 2.6 * o, 0, MOUTH);
          ctx.fillStyle = RED; ctx.beginPath(); ell(ctx, 0, 14.5 + 3 * o, 2.8, 3.6, 0); ctx.fill();
          ctx.fillStyle = BK.base; ctx.strokeStyle = BK.dark; ctx.lineWidth = 1.5;
          ctx.beginPath(); rpoly(ctx, [[-5, 1], [5, 1], [0, 5.5]], 1); ctx.fill(); ctx.stroke();
          ctx.beginPath(); rpoly(ctx, [[-4, 7 + 3 * o], [4, 7 + 3 * o], [0, 10.5 + 3 * o]], 1); ctx.fill(); ctx.stroke();
        } else {
          ctx.fillStyle = RED; ctx.beginPath(); ell(ctx, 0, 12.5, 2.8, 3.8, 0); ctx.fill();
          ctx.fillStyle = BK.base; ctx.strokeStyle = BK.dark; ctx.lineWidth = 1.5;
          ctx.beginPath(); rpoly(ctx, [[-5, 1], [5, 1], [0, 9]], 1.2); ctx.fill(); ctx.stroke();
          line(ctx, [-3.5, 4.5, 3.5, 4.5], BK.dark, 1);
        }
      }
    },
    mouse: {
      c: { base: '#BEB5BA', dark: '#7E7479', light: '#E8E2E5' }, paw: 'paw', pawC: '#E9C4C8',
      parts: [
        ['earL', function (t) { circ(t, -17, -14.5, 11.5); }], ['earR', function (t) { circ(t, 17, -14.5, 11.5); }],
        ['head', function (t) { ell(t, 0, 1, 19.5, 18.5, 0); }]
      ],
      face: function (ctx, c, o) {
        dot(ctx, -17, -14, 7, '#F2C0C6'); dot(ctx, 17, -14, 7, '#F2C0C6');
        eye(ctx, -7.5, -1.5, 3.8); eye(ctx, 7.5, -1.5, 3.8);
        cheek(ctx, -13, 6, 3); cheek(ctx, 13, 6, 3);
        oval(ctx, 0, 10, 7.5, 5, 0, rgba(c.light, 0.9));
        dot(ctx, 0, 7, 2.8, '#E58A9E'); dot(ctx, -0.9, 6.2, 0.9, 'rgba(255,255,255,0.8)');
        whiskers(ctx, 9, 6, 19, rgba('#5E5458', 0.55));
        if (o > 0.05) mouth(ctx, 0, 11, 3.6, o, c.dark);
        else {
          ctx.strokeStyle = c.dark; ctx.lineWidth = 1.5; ctx.beginPath();
          ctx.moveTo(-3.4, 10.5); ctx.quadraticCurveTo(-1.7, 12.6, 0, 10.5); ctx.quadraticCurveTo(1.7, 12.6, 3.4, 10.5); ctx.stroke();
          ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#A99FA4'; ctx.lineWidth = 0.9;
          ctx.beginPath(); rrect(ctx, -2.2, 11.6, 4.4, 3.4, 0.8); ctx.fill(); ctx.stroke();
        }
      }
    },
    bee: {   // a round fuzzy bumblebee: yellow fur (not an answer cap), dark-brown stripes, see-through wings, antennae
      c: { base: '#F6CF4A', dark: '#B8901E', light: '#FFF0B0' }, paw: 'paw',
      parts: [
        ['wingL', function (t) { ell(t, -23, -15, 11, 7.5, -0.55); }, BEE_WING], ['wingR', function (t) { ell(t, 23, -15, 11, 7.5, 0.55); }, BEE_WING],
        ['antL', function (t) { circ(t, -11.5, -25.5, 3.4); }, BEE_DARK], ['antR', function (t) { circ(t, 11.5, -25.5, 3.4); }, BEE_DARK],
        ['head', function (t) {   // a fuzzy round head: a soft bumpy edge
          var n = 18, r = 21;
          t.moveTo(r, 0);
          for (var i = 1; i <= n; i++) { var a = i * TAU / n, am = a - Math.PI / n; t.quadraticCurveTo(Math.cos(am) * r * 1.07, Math.sin(am) * r * 1.07, Math.cos(a) * r, Math.sin(a) * r); }
          t.closePath();
        }]
      ],
      face: function (ctx, c, o) {
        // wing veins
        ctx.strokeStyle = rgba(BEE_WING.line, 0.7); ctx.lineWidth = 1; ctx.beginPath();
        ctx.moveTo(-15, -12); ctx.quadraticCurveTo(-23, -16, -31, -19); ctx.moveTo(15, -12); ctx.quadraticCurveTo(23, -16, 31, -19); ctx.stroke();
        // antenna stalks
        ctx.lineCap = 'round';
        line(ctx, [-5, -17, -8.5, -20.5, -11, -23.5], BEE_DARK.base, 2.4); line(ctx, [5, -17, 8.5, -20.5, 11, -23.5], BEE_DARK.base, 2.4);
        // a dark-brown stripe across the crown + a fuzzy fur rim
        ctx.save(); clipP(ctx, P('bee.head', AN.bee.parts[4][1]));
        ctx.fillStyle = BEE_DARK.base; ctx.beginPath(); ctx.moveTo(-26, -14); ctx.quadraticCurveTo(0, -22, 26, -14); ctx.lineTo(26, -30); ctx.lineTo(-26, -30); ctx.closePath(); ctx.fill();
        ctx.fillStyle = rgba(BEE_DARK.base, 0.85); ctx.beginPath(); ctx.moveTo(-26, 17); ctx.quadraticCurveTo(0, 12, 26, 17); ctx.lineTo(26, 30); ctx.lineTo(-26, 30); ctx.closePath(); ctx.fill();
        ctx.restore();
        ctx.strokeStyle = rgba(c.dark, 0.55); ctx.lineWidth = 1; ctx.beginPath();
        [[-14, -11], [-17, -4], [14, -11], [17, -4], [-9, -15], [9, -15]].forEach(function (p) { ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] * 1.1, p[1] * 1.1 - 1); });
        ctx.stroke();
        eye(ctx, -8, -2, 4.2); eye(ctx, 8, -2, 4.2);
        cheek(ctx, -14, 6, 3.4); cheek(ctx, 14, 6, 3.4);
        if (o > 0.05) mouth(ctx, 0, 6.5, 4.2, o, BEE_DARK.base);
        else mouth(ctx, 0, 6.5, 4, 0, BEE_DARK.base);
      }
    }
  };
  var FALLBACK_ANIMAL = 'frog';
  function animalOf(th) { return th && AN[th.animal] ? th.animal : FALLBACK_ANIMAL; }
  function headParts(t, a) { a.parts.forEach(function (p) { p[1](t); }); }
  function headUnion(ctx, a, name, w, col) {
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = w; ctx.lineJoin = 'round';
    for (var i = 0; i < a.parts.length; i++) { var p = P(name + '.' + a.parts[i][0], a.parts[i][1]); strokeP(ctx, p); fillP(ctx, p); }
  }
  /** the head (slate sticker border + parts + face) at the current origin (head units) */
  function drawHead(ctx, name, open) {
    var a = AN[name];
    ctx.save(); ctx.translate(0.8, 1.6); headUnion(ctx, a, name, 2 * B + 1.6, 'rgba(60,45,40,0.18)'); ctx.restore();
    headUnion(ctx, a, name, 2 * B, SLATE);
    for (var i = 0; i < a.parts.length; i++) {
      var pp = a.parts[i], main = pp[0] === 'head';
      cel(ctx, name + '.' + pp[0], pp[1], pp[2] || a.c, { lw: 2.2, s: main ? 3.6 : 2, under: pp[0] === 'comb' });
    }
    a.face(ctx, a.c, open);
  }
  function pawPath(kind, sd) {
    var x = sd * PAWX, y = PAWY, k = PAWK;
    if (kind === 'wing') return function (t) { ell(t, x, y - 1 * k, 12.5 * k, 7.5 * k, sd * 0.25); circ(t, x + sd * 7.5 * k, y + 4 * k, 4.4 * k); circ(t, x + sd * 0.8 * k, y + 5.6 * k, 4.4 * k); circ(t, x - sd * 6 * k, y + 5 * k, 4 * k); };
    if (kind === 'frog') return function (t) { ell(t, x, y, 10 * k, 6.6 * k, 0); circ(t, x - 6.2 * k, y + 4.4 * k, 3.2 * k); circ(t, x, y + 5.4 * k, 3.2 * k); circ(t, x + 6.2 * k, y + 4.4 * k, 3.2 * k); };
    return function (t) { ell(t, x, y, 10 * k, 7.5 * k, 0); };
  }
  function drawPaws(ctx, name) {
    var a = AN[name], kind = a.paw || 'paw', col = a.pawCol || a.c;
    [-1, 1].forEach(function (sd) {
      var b = pawPath(kind, sd), key = name + '.paw' + sd, p = P(key, b);
      ctx.strokeStyle = SLATE; ctx.lineWidth = 2 * B; ctx.lineJoin = 'round'; strokeP(ctx, p);
      ctx.fillStyle = SLATE; fillP(ctx, p);
      cel(ctx, key, b, col, { lw: 2, s: 1.6, hl: false, under: kind === 'frog' || kind === 'wing' });
      var x = sd * PAWX, y = PAWY;
      ctx.lineCap = 'round';
      if (kind === 'wing') {
        ctx.strokeStyle = rgba(col.dark, 0.6); ctx.lineWidth = 1.3; ctx.beginPath();
        ctx.moveTo(x - sd * 6, y - 1); ctx.quadraticCurveTo(x, y + 2, x + sd * 6, y - 0.5); ctx.stroke();
      } else if (kind === 'paw') {
        line(ctx, [x - 2.8, y + 2, x - 2.8, y + 5.8], rgba(col.dark, 0.85), 1.4);
        line(ctx, [x + 2.8, y + 2, x + 2.8, y + 5.8], rgba(col.dark, 0.85), 1.4);
        if (a.pawC) dot(ctx, x, y - 1.4, 2.3, a.pawC);
      }
    });
  }
  function songLines(ctx, s, by) {
    if (s < 0.05) return;
    ctx.save(); ctx.globalAlpha *= clamp01(s * 1.5); ctx.lineCap = 'round';
    [[11, 1], [17.5, 0.8]].forEach(function (q) {
      var r = q[0], cx = 31, cy = HY - 12 - (by || 0);
      [[cx, -0.85, 0.15], [-cx, Math.PI - 0.15, Math.PI + 0.85]].forEach(function (A) {
        ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 5.4; ctx.beginPath(); ctx.arc(A[0], cy, r, A[1], A[2]); ctx.stroke();
        ctx.strokeStyle = SLATE; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(A[0], cy, r, A[1], A[2]); ctx.stroke();
      });
    });
    ctx.restore();
  }
  function headBoxU(name) { return bbox('head.' + name, function (t) { headParts(t, AN[name]); }); }
  var ANIMAL = {
    g: 'small',
    col: function () { return CAP_TAN; },
    box: function (th) {
      var name = animalOf(th), hb = headBoxU(name), mb = mushBox('small'), pad = B * HS;
      var w = Math.max(mb.w, 2 * Math.max(-(hb.x * HS - pad), (hb.x + hb.w) * HS + pad), 2 * (PAWX + 13 * PAWK + B));
      var h = Math.max(mb.h, -(HY + hb.y * HS - pad));
      return { w: Math.min(100, w), h: Math.min(100, h), cy: -Math.min(100, h) / 2 };
    },
    sil: function (ctx, th, b) {     // the animal's extra silhouette (head parts + paws), stroked by the rims (in the cap transform)
      var name = animalOf(th), a = AN[name], lw = ctx.lineWidth;
      ctx.lineWidth = lw + 2 * B;
      [-1, 1].forEach(function (sd) { strokeP(ctx, P(name + '.paw' + sd, pawPath(a.paw || 'paw', sd))); });
      ctx.restore(); ctx.save();       // leave the cap transform: the head bobs on its own
      ctx.translate(0, HY - 0.6 * b.lift); ctx.scale(HS, HS); ctx.lineWidth = (lw + 2 * B * HS) / HS;
      for (var i = 0; i < a.parts.length; i++) strokeP(ctx, P(name + '.' + a.parts[i][0], a.parts[i][1]));
      ctx.lineWidth = lw;
    },
    draw: function (ctx, th, o) {
      var name = animalOf(th), open = clamp01(o.sing), b = capBounce(o);
      // the friend behind the mushroom: a strike makes it bob up (60 % of the cap lift) + a little when singing
      var bob = 0.6 * b.lift + 1.5 * open;
      ctx.save(); ctx.translate(0, HY - bob); ctx.rotate(0.03 * b.sk * Math.sin(b.ph)); ctx.scale(HS, HS); drawHead(ctx, name, open); ctx.restore();
      drawStalk(ctx, 'small', b);
      drawCap(ctx, 'small', { cap: CAP_TAN, line: OUT, spots: false, dews: [], shade: '#DCC398' }, b, null, function (x) { drawPaws(x, name); });
      songLines(ctx, open, bob);
    }
  };

  var K = { drum: DRUM, shape: SHAPED, big: BIG, dots: DOTS, animal: ANIMAL, glyph: GLYPH };
  function kindOf(th) { return K[th && th.kind] || DRUM; }
  function boxU(th) {           // design-unit box {w, h, cy}
    var Kd = kindOf(th);
    if (Kd.box) return Kd.box(th);
    var b = mushBox(Kd.g);
    return { w: Math.min(100, b.w), h: Math.min(100, b.h), cy: -Math.min(100, b.h) / 2 };
  }

  // ================================================================= PUBLIC: mushrooms
  function bodyBox(thing, size) {
    size = num(size, 112);
    var b = boxU(thing || {}), s = size / 100;
    return { w: Math.min(size, b.w * s), h: Math.min(size, b.h * s), cy: b.cy * s };
  }
  function thingKey(t) {
    if (!t) return '?';
    return [t.kind, t.color || '', t.shape || '', t.n != null ? t.n : '', t.animal || '', t.text != null ? t.text : ''].join(':');
  }

  function drawDrum(ctx, thing, size, opt) {
    if (!ctx || !thing) return;
    size = num(size, 112); if (!(size > 0)) return;
    var o = opt || {}, Kd = kindOf(thing), pop = o.pop == null ? 1 : Math.max(0, Math.min(1.5, num(o.pop, 1)));
    if (pop <= 0.001) return;
    var b = boxU(thing), c = Kd.col(thing), s = size / 100 * pop, g = MG[Kd.g];
    var glow = clamp01(o.glow), dull = !!(+o.dull), ring = dull ? 0 : clamp01(o.ring), dim = clamp01(o.dim);
    var sq = Math.max(0.5, Math.min(1.5, num(o.sq, 1))), sx = 1 / Math.sqrt(sq), cy = b.cy;
    ctx.save();
    ctx.scale(s, s);
    if (dim > 0) ctx.globalAlpha *= 1 - 0.55 * dim;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // soft gold halo (not squashed)
    if (glow > 0.01) {
      var R = 64 + 16 * glow;
      var gr = ctx.createRadialGradient(0, cy, R * 0.2, 0, cy, R);
      gr.addColorStop(0, 'rgba(255,230,140,' + (0.75 * glow).toFixed(3) + ')');
      gr.addColorStop(0.55, 'rgba(255,214,100,' + (0.42 * glow).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(255,210,90,0)');
      ctx.fillStyle = gr; ctx.beginPath(); circ(ctx, 0, cy, R); ctx.fill();
    }
    ctx.scale(sx, sq);
    // rims behind the mushroom: gold glow, a thin light edge (reads on grass and sky), white strike flash
    var rim = function (col, w) {
      ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = w;
      mushSil(ctx, Kd.g, o, Kd.sil ? function (x, bb) { Kd.sil(x, thing, bb); } : null);
      ctx.restore();
    };
    if (glow > 0.01) rim('rgba(255,236,160,' + (0.9 * glow).toFixed(3) + ')', 8 + 6 * glow);
    rim('rgba(255,255,255,' + (0.55 + 0.25 * clamp01(o.night)).toFixed(3) + ')', LW + 2.6);
    if (ring > 0.01) rim('rgba(255,255,255,' + (0.9 * ring).toFixed(3) + ')', 5 + 8 * ring);
    FLASH = ring;
    try { Kd.draw(ctx, thing, o); } finally { FLASH = 0; }
    // sound rings rising over the cap: )) (( arcs on both sides, expanding and fading + a sparkle
    if (ring > 0.01) {
      var bo = capBounce(o), ac = c === CAP_TAN || c === PORCINI ? GOLD : c, H = Kd === ANIMAL ? 40 : g.W + 4;
      var ty = Kd === ANIMAL ? HY - 8 : g.top - bo.lift - 2;
      for (var k = 0; k < 3; k++) {
        var f = (1 - ring) * 0.9 + k * 0.22, a = ring * (1 - k * 0.26);
        if (a < 0.03) continue;
        var rx = H * (0.86 + 0.34 * f), ry = rx * 0.55, yy = ty + 6 - f * 14, span = 0.5 - k * 0.07;
        for (var side = 0; side < 2; side++) {
          var a0 = side ? -span : Math.PI - span, a1 = side ? span : Math.PI + span;
          ctx.strokeStyle = rgba(ac.base, a * 0.85); ctx.lineWidth = 5.4;
          ctx.beginPath(); ctx.ellipse(0, yy, rx, ry, 0, a0, a1); ctx.stroke();
          ctx.strokeStyle = 'rgba(255,255,255,' + (a * 0.95).toFixed(3) + ')'; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.ellipse(0, yy, rx, ry, 0, a0, a1); ctx.stroke();
        }
      }
      sparkle(ctx, H * 0.62, ty - 4 - 10 * (1 - ring), 4 + 5 * ring, 'rgba(255,255,255,' + (0.95 * ring).toFixed(3) + ')');
    }
    ctx.restore();
  }

  // ================================================================= MOSSY TREE STUMP (was the cushion; same API)
  // Designed for w = 100 units; origin = the centre of the cut top (where the mushroom's foot stands). Top ellipse at TY (half
  // axes TRX × TRY), bark down to BOT (root flares). The world sinks padY by cushionDip(w, dent) on a strike: the stump's foot
  // stays on the lawn (drawn at BOT − dip) and the stump squishes (shorter, a little wider) so its top stays at the origin.
  var ST = { TY: 1.5, TRX: 44, TRY: 8.5, BOT: 26.5 };
  function dentCfg() {
    var C = TB.CONFIG || {};
    var k = 100 / num(C.cushionK, 1.25) * num(C.cushionHK, 0.32) * num(C.dentPx, 0.2);
    return { k: isFinite(k) && k > 0 ? k : 5.12, up: num(C.dentUpK, 0.5) };
  }
  function dipU(dent) {
    dent = Math.max(-1, Math.min(1, num(dent, 0)));
    var d = dentCfg();
    return dent >= 0 ? d.k * dent : d.k * d.up * dent;
  }
  /** px the pad sinks for that dent = the world's padY sink (≈ 0.05 w at dent 1); negative dent → it rides up */
  function cushionDip(w, dent) { return num(w, 140) / 100 * dipU(dent); }

  function stumpBody(trx, bot) {
    var TY = ST.TY;
    return function (t) {
      t.moveTo(-trx, TY);
      t.quadraticCurveTo(-trx - 1.5, (TY + bot) / 2, -trx - 2, bot - 5);
      t.quadraticCurveTo(-trx - 3, bot - 1, -trx - 9, bot + 0.5);          // root flare left
      t.quadraticCurveTo(-trx * 0.6, bot - 1.5, -trx * 0.42, bot + 1.2);
      t.quadraticCurveTo(0, bot + 3, trx * 0.45, bot + 1.2);
      t.quadraticCurveTo(trx * 0.62, bot - 1.5, trx + 9, bot + 0.5);        // root flare right
      t.quadraticCurveTo(trx + 3, bot - 1, trx + 2, bot - 5);
      t.quadraticCurveTo(trx + 1.5, (TY + bot) / 2, trx, TY);
      t.ellipse(0, TY, trx, ST.TRY, 0, 0, Math.PI, false);
      t.closePath();
    };
  }
  function mossTuft(ctx, x, y, s, flip) {   // a soft clump of moss (bumpy) hanging over the rim
    var bl = function (t) {
      circ(t, x - 6 * s * flip, y, 4.6 * s); circ(t, x, y - 1.6 * s, 5.6 * s); circ(t, x + 6.5 * s * flip, y + 0.4 * s, 4.4 * s);
      ell(t, x + 0.5 * s, y + 3.4 * s, 9.5 * s, 3.6 * s, 0);
    };
    ctx.strokeStyle = MOSS.line; ctx.lineWidth = 2.4; ctx.beginPath(); bl(ctx); ctx.stroke();
    ctx.fillStyle = MOSS.base; ctx.beginPath(); bl(ctx); ctx.fill();
    oval(ctx, x + 1.5 * s, y + 3.2 * s, 8 * s, 2.4 * s, 0, MOSS.dark);
    dot(ctx, x - 1.6 * s, y - 3.4 * s, 1.8 * s, MOSS.light); dot(ctx, x - 6.5 * s * flip, y - 1.6 * s, 1.2 * s, MOSS.light);
  }
  function clover(ctx, x, y, s) {
    line(ctx, [x, y + 5 * s, x + 0.8 * s, y], MOSS.dark, 1.2);
    [[-1, -0.6], [1, -0.6], [0, -1.6]].forEach(function (d) {
      var cx = x + d[0] * 2.4 * s, cy2 = y + d[1] * 2.2 * s;
      ctx.fillStyle = '#7DBF5E'; ctx.beginPath(); circ(ctx, cx, cy2, 2.4 * s); ctx.fill();
      ctx.strokeStyle = MOSS.line; ctx.lineWidth = 0.8; ctx.beginPath(); circ(ctx, cx, cy2, 2.4 * s); ctx.stroke();
    });
    dot(ctx, x, y - 0.8 * s, 0.8 * s, '#C9E6A8');
  }
  function dewSpray(ctx, rip) {
    if (rip < 0.02) return;
    var p = 1 - rip, a = Math.min(1, rip * 1.8);
    // a faint ring on the top
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.7 * a).toFixed(3) + ')'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(0, ST.TY, 16 + 26 * p, 3 + 5.5 * p, 0, 0, TAU); ctx.stroke();
    // 8 droplets hopping outward in little arcs (both sides), falling past the rim
    var D = [[-1, 1.0, 1.0], [1, 0.95, 1.1], [-1, 0.6, 1.4], [1, 0.7, 1.3], [-1, 1.4, 0.7], [1, 1.3, 0.75], [-1, 0.3, 1.6], [1, 0.4, 1.55]];
    for (var i = 0; i < D.length; i++) {
      var d = D[i], sd = d[0], vx = d[1], vy = d[2];
      var x = sd * (8 + 40 * vx * p), y = ST.TY - 2 - 30 * vy * p + 34 * p * p;
      var r = 3.8 - 1.1 * p;
      ctx.fillStyle = rgba(DEW.base, 0.95 * a); ctx.beginPath(); ell(ctx, x, y, r, r * 1.2, sd * 0.5 * (1 - p)); ctx.fill();
      ctx.strokeStyle = rgba('#5E98B8', 0.95 * a); ctx.lineWidth = 1.3; ctx.beginPath(); ell(ctx, x, y, r, r * 1.2, sd * 0.5 * (1 - p)); ctx.stroke();
      dot(ctx, x - r * 0.35, y - r * 0.4, r * 0.35, rgba('#FFFFFF', a));
    }
  }
  function drawStump(ctx, o) {
    var dent = Math.max(-1, Math.min(1, num(o.dent, 0))), D = dipU(dent), t = num(o.t, 0), wind = clamp01(o.wind), rip = clamp01(o.rip);
    var bot = ST.BOT - D, trx = ST.TRX + 0.35 * D, TY = ST.TY;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // a soft shadow on the lawn
    oval(ctx, 2, bot + 1.5, ST.TRX + 12, 4.4, 0, 'rgba(40,60,20,0.2)');
    // bark
    var bk = stumpBody(trx, bot);
    cel(ctx, 'stump.body.' + D.toFixed(2), bk, { base: STUMP.bark, dark: STUMP.barkDark, light: STUMP.barkLight }, {
      s: 0, hl: false, line: STUMP.line, lw: 2.8,
      inner: function (x) {
        x.fillStyle = STUMP.barkDark; x.beginPath(); ell(x, trx * 1.05, (TY + bot) / 2 + 2, trx * 0.45, bot, 0); x.fill();
        x.strokeStyle = rgba(STUMP.barkDark, 0.95); x.lineWidth = 1.5; x.beginPath();
        [-34, -21, -8, 6, 19, 31].forEach(function (gx, i) {
          var k = gx / trx, top = TY + ST.TRY * Math.sqrt(Math.max(0, 1 - k * k)) + 1.5;
          x.moveTo(gx, top); x.quadraticCurveTo(gx + (i % 2 ? 2.2 : -2.2), (top + bot) / 2, gx + (i % 2 ? -0.6 : 0.6), bot - 1);
        });
        x.stroke();
        x.strokeStyle = rgba(STUMP.barkLight, 0.9); x.lineWidth = 1.2; x.beginPath();
        [-28, -15, 0, 13].forEach(function (gx) { var k = gx / trx, top = TY + ST.TRY * Math.sqrt(Math.max(0, 1 - k * k)) + 3; x.moveTo(gx + 2.5, top); x.lineTo(gx + 3.2, top + (bot - top) * 0.55); });
        x.stroke();
      }
    });
    // the cut top: rings + a crack
    var top = function (q) { ell(q, 0, TY, trx, ST.TRY, 0); };
    cel(ctx, 'stump.top.' + trx.toFixed(2), top, { base: STUMP.top, dark: STUMP.ring, light: '#F6E2B8' }, {
      s: 0, hl: false, line: STUMP.line, lw: 2.4,
      inner: function (x) {
        x.strokeStyle = STUMP.bark; x.lineWidth = 3; x.beginPath(); ell(x, 0, TY, trx - 1.4, ST.TRY - 1.2, 0); x.stroke();
        x.strokeStyle = rgba(STUMP.ring, 0.95); x.lineWidth = 1.1; x.beginPath();
        [0.74, 0.5, 0.27].forEach(function (k) { ell(x, 1.5 * (1 - k), TY + 0.3 * (1 - k), trx * k, ST.TRY * k, 0); });
        x.stroke();
        dot(x, 2, TY + 0.4, 1.3, STUMP.ring);
        x.strokeStyle = rgba(STUMP.barkDark, 0.6); x.lineWidth = 1; x.beginPath(); x.moveTo(trx * 0.55, TY - 2.5); x.lineTo(trx * 0.3, TY - 0.5); x.lineTo(trx * 0.18, TY - 1.4); x.stroke();
      }
    });
    // moss on the rim, grass blades, a clover
    mossTuft(ctx, -trx * 0.72, TY + ST.TRY * 0.62, 1, 1);
    mossTuft(ctx, trx * 0.84, TY - 1, 0.72, -1);
    ctx.strokeStyle = MOSS.dark; ctx.lineWidth = 1.6; ctx.beginPath();
    var sw = (0.6 + wind) * Math.sin(t * 2.3) * 2.2;
    [[-trx - 6, 1], [-trx - 3, 1.3], [trx + 4, 1.1], [trx + 7.5, 0.8], [-8, 0.7]].forEach(function (g, i) {
      var gx = g[0], gy = bot + 0.8, h = 8 * g[1];
      ctx.moveTo(gx, gy); ctx.quadraticCurveTo(gx + (i % 2 ? 1 : -1), gy - h * 0.6, gx + sw * g[1] + (i % 2 ? 2 : -2), gy - h);
    });
    ctx.stroke();
    clover(ctx, trx * 0.5, bot - 3.5, 0.9);
    dewSpray(ctx, rip);
  }
  function drawCushion(ctx, x, y, w, opt) {
    if (!ctx) return;
    var o = opt || {}, W = num(w, 140); if (!(W > 0)) return;
    var pop = o.pop == null ? 1 : Math.max(0, Math.min(1.5, num(o.pop, 1))), al = o.alpha == null ? 1 : clamp01(o.alpha);
    if (pop <= 0.001 || al <= 0.001) return;
    var s = W / 100, py = ST.BOT - dipU(o.dent);   // pop grows / shrinks about the stump's foot (out of the lawn)
    ctx.save(); ctx.translate(num(x, 0), num(y, 0)); ctx.scale(s, s); ctx.globalAlpha *= al * Math.min(1, pop * 2.5);
    if (pop !== 1) { ctx.translate(0, py); ctx.scale(pop, pop); ctx.translate(0, -py); }
    drawStump(ctx, o);
    ctx.restore();
  }

  // ================================================================= GARLAND: a bluebell vine between two bamboo bean poles
  var LANTERN_R = 22;
  function lanternRadius() { return LANTERN_R; }
  function beanPole(ctx, x, y, foot, sd, t) {   // a bamboo cane from foot up past the vine knot at (x, y); sd = side (−1 left)
    var topY = y - 30, lean = sd * 6, w = 4.2;
    var fy = foot == null ? y + 300 : Math.max(y + 20, foot);   // no ground known: the cane fades out downwards
    var px = function (yy) { return x + (yy - y) / (fy - topY || 1) * -lean; };
    ctx.save(); ctx.lineCap = 'butt';
    var seg = 46, y0 = topY, n = Math.ceil((fy - topY) / seg);
    for (var i = 0; i < n; i++) {
      var a = y0 + i * seg, b = Math.min(fy, a + seg - 2), al = foot == null ? Math.max(0, Math.min(1, (fy - a) / 160)) : 1;
      if (al <= 0.02) break;
      ctx.globalAlpha = al;
      ctx.strokeStyle = BAMBOO.line; ctx.lineWidth = 2 * w + 2.6; ctx.beginPath(); ctx.moveTo(px(a), a); ctx.lineTo(px(b), b); ctx.stroke();
      ctx.strokeStyle = BAMBOO.base; ctx.lineWidth = 2 * w; ctx.beginPath(); ctx.moveTo(px(a), a + 0.5); ctx.lineTo(px(b), b - 0.5); ctx.stroke();
      ctx.strokeStyle = BAMBOO.dark; ctx.lineWidth = w * 0.7; ctx.beginPath(); ctx.moveTo(px(a) + w * 0.55, a + 1); ctx.lineTo(px(b) + w * 0.55, b - 1); ctx.stroke();
      ctx.strokeStyle = BAMBOO.light; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(px(a) - w * 0.45, a + 2); ctx.lineTo(px(b) - w * 0.45, b - 2); ctx.stroke();
      // the node ring
      ctx.strokeStyle = BAMBOO.line; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(px(b) - w - 1.2, b + 1); ctx.lineTo(px(b) + w + 1.2, b + 1); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // the cut top
    oval(ctx, px(topY), topY, w + 0.6, 1.9, 0, BAMBOO.dark);
    ctx.strokeStyle = BAMBOO.line; ctx.lineWidth = 1.4; ctx.beginPath(); ell(ctx, px(topY), topY, w + 0.6, 1.9, 0); ctx.stroke();
    // twine wrapped where the vine is tied
    ctx.strokeStyle = '#B89B72'; ctx.lineWidth = 1.8; ctx.beginPath();
    for (var k = 0; k < 4; k++) { var ty = y - 6 + k * 3.2; ctx.moveTo(px(ty) - w - 1, ty + 1.6); ctx.lineTo(px(ty) + w + 1, ty - 1.6); }
    ctx.stroke();
    // a vine tendril winding down the cane a little
    ctx.strokeStyle = VINE.base; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(px(y), y + 2);
    for (var j = 1; j <= 8; j++) { var yy = y + j * 7; ctx.lineTo(px(yy) + Math.sin(j * 1.6 + t * 0.3) * (w + 2.5), yy); }
    ctx.stroke();
    leaf(ctx, px(y + 30) + sd * 7, y + 30, 6.5, sd * 0.9 + 0.2);
    ctx.restore();
  }
  function leaf(ctx, x, y, s, rot) {   // a small pointed vine leaf
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    var lf = function (q) { q.moveTo(-s, 0); q.quadraticCurveTo(-s * 0.2, -s * 0.85, s, 0); q.quadraticCurveTo(-s * 0.2, s * 0.85, -s, 0); q.closePath(); };
    ctx.fillStyle = VINE.leaf; ctx.beginPath(); lf(ctx); ctx.fill();
    ctx.strokeStyle = VINE.dark; ctx.lineWidth = 1.3; ctx.beginPath(); lf(ctx); ctx.stroke();
    ctx.strokeStyle = rgba(VINE.light, 0.9); ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(-s * 0.7, 0); ctx.lineTo(s * 0.6, 0); ctx.stroke();
    ctx.restore();
  }
  // bluebell shapes in R units (R = 1), hanging below the vine point (0, 0)
  function budPath(t) {
    t.moveTo(-0.2, 0.2); t.bezierCurveTo(-0.44, 0.3, -0.42, 0.76, -0.13, 0.98);
    t.quadraticCurveTo(0, 1.06, 0.13, 0.98); t.bezierCurveTo(0.42, 0.76, 0.44, 0.3, 0.2, 0.2);
    t.quadraticCurveTo(0, 0.13, -0.2, 0.2); t.closePath();
  }
  function bellPath(t) {
    t.moveTo(-0.24, 0.2);
    t.bezierCurveTo(-0.48, 0.28, -0.5, 0.58, -0.56, 0.78);
    t.quadraticCurveTo(-0.62, 0.92, -0.82, 0.93);      // left tip curls out
    t.quadraticCurveTo(-0.5, 0.94, -0.28, 1.1);        // tip
    t.quadraticCurveTo(0, 0.96, 0.28, 1.1);
    t.quadraticCurveTo(0.5, 0.94, 0.82, 0.93);
    t.quadraticCurveTo(0.62, 0.92, 0.56, 0.78);
    t.bezierCurveTo(0.5, 0.58, 0.48, 0.28, 0.24, 0.2);
    t.quadraticCurveTo(0, 0.12, -0.24, 0.2); t.closePath();
  }
  function calyx(ctx) {
    ctx.fillStyle = VINE.leaf; ctx.strokeStyle = VINE.dark; ctx.lineWidth = 0.07;
    ctx.beginPath(); ctx.moveTo(-0.27, 0.2); ctx.quadraticCurveTo(-0.24, 0.06, 0, 0.05); ctx.quadraticCurveTo(0.24, 0.06, 0.27, 0.2);
    ctx.lineTo(0.17, 0.33); ctx.lineTo(0.08, 0.23); ctx.lineTo(0, 0.36); ctx.lineTo(-0.08, 0.23); ctx.lineTo(-0.17, 0.33); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  function drawBell(ctx, L, R, extraSwing, dx, dy) {
    var lit = clamp01(L.lit), flash = clamp01(L.flash), c = L.color ? (pal(L.color) || null) : null;
    var tone = c ? c.light : BULB_GOLD, deep = c ? c.base : GOLD.base, edge = c ? capLine(c) : GOLD.dark, k = R * 1.12;
    ctx.save(); ctx.translate(num(L.x, 0) + dx, num(L.y, 0) + dy);
    if (lit > 0.01 || flash > 0.01) {   // the halo around the bell
      var gR = R * (2.6 + 1.2 * flash), gc = mix(tone, '#FFF6D0', 0.25), g = ctx.createRadialGradient(0, R * 0.6, R * 0.2, 0, R * 0.6, gR);
      g.addColorStop(0, rgba(gc, Math.min(1, 0.8 * lit + 0.4 * flash)));
      g.addColorStop(0.45, rgba(gc, 0.3 * lit + 0.2 * flash));
      g.addColorStop(1, rgba(gc, 0));
      ctx.fillStyle = g; ctx.beginPath(); circ(ctx, 0, R * 0.6, gR); ctx.fill();
    }
    ctx.rotate(num(L.swing, 0) + extraSwing + 0.12);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // the little arching stalk from the vine to the flower
    ctx.strokeStyle = VINE.dark; ctx.lineWidth = Math.max(2.6, R * 0.13); ctx.beginPath(); ctx.moveTo(-R * 0.22, -R * 0.05); ctx.quadraticCurveTo(0, -R * 0.3, 0, R * 0.1); ctx.stroke();
    ctx.strokeStyle = VINE.base; ctx.lineWidth = Math.max(1.3, R * 0.07); ctx.beginPath(); ctx.moveTo(-R * 0.22, -R * 0.05); ctx.quadraticCurveTo(0, -R * 0.3, 0, R * 0.1); ctx.stroke();
    ctx.save(); ctx.scale(k, k);
    var lw = 2.4 / k;
    // the closed bud (fades out as the bell opens)
    if (lit < 0.99) {
      ctx.save(); ctx.globalAlpha *= 1 - lit; ctx.translate(0, 0.2); ctx.scale(1 - 0.2 * lit, 1); ctx.translate(0, -0.2);
      ctx.fillStyle = BUD.base; ctx.beginPath(); budPath(ctx); ctx.fill();
      ctx.save(); ctx.beginPath(); budPath(ctx); ctx.clip();
      ctx.fillStyle = BUD.dark; ctx.beginPath(); ell(ctx, 0.3, 0.62, 0.26, 0.5, 0); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ell(ctx, -0.18, 0.5, 0.07, 0.22, 0.1); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = BUD.line; ctx.lineWidth = lw; ctx.beginPath(); budPath(ctx); ctx.stroke();
      ctx.strokeStyle = rgba(BUD.line, 0.6); ctx.lineWidth = lw * 0.5; ctx.beginPath(); ctx.moveTo(-0.1, 0.3); ctx.quadraticCurveTo(-0.14, 0.7, -0.05, 0.96); ctx.moveTo(0.12, 0.3); ctx.quadraticCurveTo(0.16, 0.7, 0.07, 0.96); ctx.stroke();
      ctx.restore();
    }
    // the open bell (grows in as it lights)
    if (lit > 0.01) {
      ctx.save(); ctx.globalAlpha *= Math.min(1, lit * 1.4); ctx.translate(0, 0.2); var sc = 0.75 + 0.25 * lit; ctx.scale(sc, 0.85 + 0.15 * lit); ctx.translate(0, -0.2);
      var bg = ctx.createRadialGradient(-0.1, 0.55, 0.05, 0, 0.62, 0.8);
      bg.addColorStop(0, mix('#FFFFFF', tone, 0.35)); bg.addColorStop(0.55, tone); bg.addColorStop(1, mix(tone, deep, 0.55));
      ctx.fillStyle = bg; ctx.beginPath(); bellPath(ctx); ctx.fill();
      ctx.save(); ctx.beginPath(); bellPath(ctx); ctx.clip();
      ctx.fillStyle = rgba(deep, 0.35); ctx.beginPath(); ell(ctx, 0.36, 0.6, 0.24, 0.5, 0); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ell(ctx, -0.25, 0.52, 0.07, 0.22, 0.15); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = edge; ctx.lineWidth = lw; ctx.beginPath(); bellPath(ctx); ctx.stroke();
      ctx.strokeStyle = rgba(edge, 0.55); ctx.lineWidth = lw * 0.5; ctx.beginPath(); ctx.moveTo(-0.14, 0.3); ctx.quadraticCurveTo(-0.24, 0.7, -0.28, 1.06); ctx.moveTo(0.14, 0.3); ctx.quadraticCurveTo(0.24, 0.7, 0.28, 1.06); ctx.stroke();
      // a little stamen peeking out
      dot(ctx, 0, 1.02, 0.07, mix(deep, '#FFFFFF', 0.2));
      ctx.restore();
    }
    calyx(ctx);
    ctx.restore();
    if (flash > 0.01) {
      sparkle(ctx, R * 0.8, R * 0.1, 4 + 6 * flash, 'rgba(255,255,255,' + flash.toFixed(3) + ')');
      sparkle(ctx, -R * 0.85, R * 0.85, 2 + 4 * flash, 'rgba(255,255,255,' + (0.8 * flash).toFixed(3) + ')');
    }
    ctx.restore();
  }
  function drawGarland(ctx, garland, lanterns, opt) {
    if (!ctx || !garland) return;
    var o = opt || {}, g = garland, sag = num(g.sag, 22), x0 = num(g.x0, 0), x1 = num(g.x1, 0), gy = num(g.y, 0), mx = (x0 + x1) / 2;
    var R = num(o.r, LANTERN_R), t = num(o.t, 0), wind = clamp01(o.wind), foot = o.groundY != null && isFinite(+o.groundY) ? +o.groundY : null;
    if (!(R > 0)) R = LANTERN_R;
    // wind: the vine's middle drifts sideways / bellies a little; bells ride it and flutter
    var cdx = wind * 10 * Math.sin(t * 0.9), cdy = wind * 3.5 * Math.sin(t * 1.3 + 0.6) + wind * 2;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    beanPole(ctx, x0, gy, foot, -1, t); beanPole(ctx, x1, gy, foot, 1, t + 1);
    var qx = mx + cdx, qy = gy + 2 * sag + 2 * cdy;
    var at = function (u) { return [(1 - u) * (1 - u) * x0 + 2 * u * (1 - u) * qx + u * u * x1, (1 - u) * (1 - u) * gy + 2 * u * (1 - u) * qy + u * u * gy]; };
    var str = function (x) { x.moveTo(x0, gy); x.quadraticCurveTo(qx, qy, x1, gy); };
    ctx.strokeStyle = 'rgba(40,60,20,0.14)'; ctx.lineWidth = 4; ctx.save(); ctx.translate(1.5, 3); ctx.beginPath(); str(ctx); ctx.stroke(); ctx.restore();
    ctx.strokeStyle = VINE.dark; ctx.lineWidth = 5; ctx.beginPath(); str(ctx); ctx.stroke();
    ctx.strokeStyle = VINE.base; ctx.lineWidth = 2.6; ctx.beginPath(); str(ctx); ctx.stroke();
    // leaves + tendril curls along the vine (a fixed pattern so they don't crawl)
    var span = Math.abs(x1 - x0) || 1, nL = Math.max(4, Math.round(span / 46));
    for (var b = 1; b < nL; b++) {
      var u = b / nL, p = at(u), up = b % 2 ? -1 : 1, fl = Math.sin(t * 2.2 + b) * wind * 0.25;
      leaf(ctx, p[0] + 4, p[1] + up * 5.5, 7, up * 0.7 + 0.3 + fl);
      if (b % 3 === 0) {
        ctx.strokeStyle = VINE.base; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(p[0] - 8, p[1]);
        ctx.quadraticCurveTo(p[0] - 12, p[1] - 9, p[0] - 7, p[1] - 11); ctx.quadraticCurveTo(p[0] - 3, p[1] - 9, p[0] - 6, p[1] - 6.5); ctx.stroke();
      }
    }
    var Ls = lanterns || [], spanx = x1 - x0 || 1;
    for (var i = 0; i < Ls.length; i++) {
      var L = Ls[i]; if (!L) continue;
      var uu = Math.max(0, Math.min(1, (num(L.x, 0) - x0) / spanx)), k = 2 * uu * (1 - uu);
      drawBell(ctx, L, R, wind * 0.07 * Math.sin(t * 2.6 + i * 1.3), k * cdx, k * 2 * cdy);
    }
    ctx.restore();
  }

  // ================================================================= CYMBAL → tin watering can on a shepherd's crook
  var CYM_H = 140;
  var CAN = { px: 14, py: -108 };   // the hook point the can hangs from
  function canParts(ctx, ring, t) {   // in the can frame: pivot (handle top) at (0, 0), the can hangs below, spout to the left
    var body = function (q) {
      q.moveTo(-19, 26); q.quadraticCurveTo(0, 22.5, 19, 26);
      q.lineTo(23, 58); q.quadraticCurveTo(23.4, 62, 19, 62.4); q.quadraticCurveTo(0, 64.5, -19, 62.4); q.quadraticCurveTo(-23.4, 62, -23, 58);
      q.closePath();
    };
    var spout = function (q) {
      q.moveTo(-19, 47); q.lineTo(-45, 21.5); q.lineTo(-40.5, 17.5); q.lineTo(-19.5, 37.5); q.closePath();
    };
    // arched top handle (thick strap)
    var handle = function (q) { q.moveTo(-15, 26); q.bezierCurveTo(-15, -5, 15, -5, 15, 26); };
    ctx.strokeStyle = TIN.line; ctx.lineWidth = 7.2; ctx.beginPath(); handle(ctx); ctx.stroke();
    ctx.strokeStyle = TIN.base; ctx.lineWidth = 4.4; ctx.beginPath(); handle(ctx); ctx.stroke();
    ctx.strokeStyle = TIN.light; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(-12, 16); ctx.bezierCurveTo(-10, 2, 6, 1, 9, 6); ctx.stroke();
    // side handle (right)
    var side = function (q) { q.moveTo(20, 32); q.bezierCurveTo(34, 31, 35, 53, 22, 54); };
    ctx.strokeStyle = TIN.line; ctx.lineWidth = 6.6; ctx.beginPath(); side(ctx); ctx.stroke();
    ctx.strokeStyle = TIN.base; ctx.lineWidth = 3.8; ctx.beginPath(); side(ctx); ctx.stroke();
    // spout + rose
    cel(ctx, 'can.spout', spout, TIN, { s: 1.2, lw: 2.6, line: TIN.line, hl: false });
    ctx.save(); ctx.translate(-45.5, 17.5); ctx.rotate(-0.78);
    cel(ctx, 'can.rose', function (q) { rrect(q, -6, -3.2, 12, 6.4, 2.2); ell(q, 0, -4.2, 8.2, 3.4, 0); }, TIN, { s: 1, lw: 2.4, line: TIN.line, hl: false, under: true });
    oval(ctx, 0, -4.2, 7, 2.5, 0, TIN.light);
    [[-4.5, 0], [-1.5, -0.8], [1.5, -0.8], [4.5, 0], [0, 0.8], [-3, 0.9], [3, 0.9]].forEach(function (h) { dot(ctx, h[0], -4.2 + h[1], 0.75, TIN.dark); });
    ctx.restore();
    // the body
    cel(ctx, 'can.body', body, TIN, {
      s: 0, hl: false, line: TIN.line, lw: 2.8,
      inner: function (x) {
        x.fillStyle = TIN.dark; x.beginPath(); ell(x, 26, 44, 13, 26, 0); x.fill();
        x.fillStyle = mix(TIN.base, TIN.dark, 0.4); x.beginPath(); ell(x, 15, 44, 6, 26, 0); x.fill();
        [[-14, 0.9, 3.4], [-6, 0.4, 1.6], [6, 0.25, 1.2]].forEach(function (s) { x.fillStyle = 'rgba(255,255,255,' + s[1] + ')'; x.fillRect(s[0], 26, s[2], 38); });
        // rolled bands + rivets
        x.strokeStyle = TIN.line; x.lineWidth = 1.4; x.beginPath(); x.moveTo(-21, 33); x.quadraticCurveTo(0, 30.5, 21, 33); x.moveTo(-22.5, 56); x.quadraticCurveTo(0, 58.5, 22.5, 56); x.stroke();
        x.strokeStyle = TIN.light; x.lineWidth = 1; x.beginPath(); x.moveTo(-21, 34.6); x.quadraticCurveTo(0, 32.1, 21, 34.6); x.stroke();
        [-12, 0, 12].forEach(function (rx) { dot(x, rx, 29.6 + Math.abs(rx) * 0.05, 1.1, TIN.dark); dot(x, rx - 0.3, 29.2, 0.45, '#FFFFFF'); });
        var sh = 0.5 + 0.5 * Math.sin(t * 2.3) + ring;
        x.fillStyle = 'rgba(255,255,255,' + Math.min(0.85, 0.15 + 0.3 * sh).toFixed(3) + ')'; x.beginPath(); ell(x, -9, 44, 2.2, 9, 0.05); x.fill();
      }
    });
    // the opening at the top
    oval(ctx, 0, 26, 18.5, 2.6, 0, '#5E6870');
    ctx.strokeStyle = TIN.line; ctx.lineWidth = 2; ctx.beginPath(); ell(ctx, 0, 26, 19, 3.1, 0); ctx.stroke();
    ctx.strokeStyle = TIN.light; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.ellipse(0, 26, 19, 3.1, 0, 0.1, Math.PI - 0.1); ctx.stroke();
  }
  function sprinkle(ctx, ring, rx, ry, dir) {   // drops falling out of the rose (world frame, origin = crook foot)
    if (ring < 0.02) return;
    var p = 1 - ring, a = Math.min(1, ring * 1.6);
    for (var i = 0; i < 11; i++) {
      var spread = (i - 5) / 5, vx = dir * (14 + 8 * spread + (i % 3) * 3), vy = -4 + spread * 7;
      var q = Math.min(1, p * 1.15 + (i % 4) * 0.04);
      var x = rx + vx * q * 1.8, y = ry + vy * q + 70 * q * q;
      var r = 3.1 - 0.5 * (i % 2);
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(vy + 140 * q, vx * 1.8) - Math.PI / 2);
      ctx.fillStyle = rgba(DEW.base, 0.95 * a); ctx.beginPath(); ctx.moveTo(0, -r * 2.1); ctx.quadraticCurveTo(r * 1.2, 0, 0, r); ctx.quadraticCurveTo(-r * 1.2, 0, 0, -r * 2.1); ctx.fill();
      ctx.strokeStyle = rgba('#5E98B8', 0.95 * a); ctx.lineWidth = 1.2; ctx.stroke();
      ctx.restore();
    }
  }
  function drawCymbal(ctx, cym, opt) {
    if (!ctx || !cym) return;
    var o = opt || {}, s = cym.s != null ? num(cym.s, 1) : (cym.h ? num(cym.h, CYM_H) / CYM_H : 1);
    if (!(s > 0)) return;
    var tilt = num(o.tilt, 0), ring = clamp01(o.crash != null ? o.crash : o.ring), t = num(o.t, 0);
    ctx.save(); ctx.translate(num(cym.x, 0), num(cym.y, 0)); ctx.scale(s, s); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    oval(ctx, -6, -0.5, 26, 3.6, 0, 'rgba(40,60,20,0.2)');
    // the shepherd's crook: a rod from the lawn up, curling over into a hook; a little scroll and a leaf finial
    var crook = function (q) { q.moveTo(-18, 2); q.lineTo(-18, -118); q.arc(-2, -118, 16, Math.PI, TAU, false); q.lineTo(14, -112); };
    ctx.strokeStyle = IRON.line; ctx.lineWidth = 6.4; ctx.beginPath(); crook(ctx); ctx.stroke();
    ctx.strokeStyle = IRON.base; ctx.lineWidth = 3.8; ctx.beginPath(); crook(ctx); ctx.stroke();
    ctx.strokeStyle = rgba(IRON.light, 0.85); ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(-19.2, -6); ctx.lineTo(-19.2, -116); ctx.arc(-2, -118, 17.2, Math.PI, Math.PI * 1.4, false); ctx.stroke();
    var scroll = function (q) { q.moveTo(-18, -96); q.bezierCurveTo(-30, -98, -32, -84, -25, -82); q.quadraticCurveTo(-21, -81, -22, -86); };
    ctx.strokeStyle = IRON.line; ctx.lineWidth = 4.6; ctx.beginPath(); scroll(ctx); ctx.stroke();
    ctx.strokeStyle = IRON.base; ctx.lineWidth = 2.2; ctx.beginPath(); scroll(ctx); ctx.stroke();
    // the hook tip curl
    ctx.strokeStyle = IRON.line; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(11.5, -111.5, 2.6, 0, Math.PI * 1.1); ctx.stroke();
    // a vine leaf winding the rod near the ground
    leaf(ctx, -12, -18, 6.5, -0.5); leaf(ctx, -24, -30, 5.5, Math.PI + 0.5);
    ctx.strokeStyle = VINE.base; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-18, -2);
    for (var j = 1; j <= 6; j++) ctx.lineTo(-18 + Math.sin(j * 1.7) * 5, -2 - j * 6.5);
    ctx.stroke();
    // the swinging can
    ctx.save(); ctx.translate(CAN.px, CAN.py); ctx.rotate(tilt);
    if (ring > 0.01) {   // the crash shimmer: soft silver rings around the can
      for (var k = 0; k < 3; k++) {
        var f = (1 - ring) * 0.9 + k * 0.25, a = ring * (1 - k * 0.28), rr = 34 + f * 24;
        if (a < 0.03) continue;
        ctx.strokeStyle = rgba(TIN.light, a * 0.9); ctx.lineWidth = 4.6; ctx.beginPath(); circ(ctx, 0, 44, rr); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,' + (a * 0.9).toFixed(3) + ')'; ctx.lineWidth = 1.8; ctx.beginPath(); circ(ctx, 0, 44, rr); ctx.stroke();
      }
    }
    canParts(ctx, ring, t);
    if (ring > 0.01) {
      sparkle(ctx, -14, 34, 3 + 5 * ring, 'rgba(255,255,255,' + ring.toFixed(3) + ')');
      sparkle(ctx, 24, 58, 2 + 4 * ring, 'rgba(255,255,255,' + (0.9 * ring).toFixed(3) + ')');
    }
    ctx.restore();
    // drops from the rose (rose position follows the swing)
    var c0 = Math.cos(tilt), s0 = Math.sin(tilt), rox = -48, roy = 13;
    sprinkle(ctx, ring, CAN.px + rox * c0 - roy * s0, CAN.py + rox * s0 + roy * c0, -1);
    ctx.restore();
  }

  // ================================================================= PLANT LABEL (beat mode)
  function labelDots(n) {
    var out = [], i, one = n <= 3, top = one ? n : Math.ceil(n / 2), sp = one ? 23 : Math.min(20, 80 / top), r = one ? 8.2 : Math.min(7, sp * 0.36);
    for (i = 0; i < n; i++) {
      var row = one ? 0 : (i < top ? 0 : 1), inRow = row ? n - top : top, col = row ? i - top : i;
      out.push([(col - (inRow - 1) / 2) * sp, one ? 6 : -3 + row * Math.max(15, 2 * r + 2.5), r]);
    }
    return out;
  }
  function labelFace(ctx, n, lit, flash, hang) {
    var w = n <= 3 ? 80 : 96, top = -50, bot = 22, txt = String(n);
    ctx.lineJoin = 'round';
    // the soil mound with a tiny sprout + the stake
    var mound = function (q) { q.moveTo(-24, 50); q.quadraticCurveTo(-16, 38, 0, 38); q.quadraticCurveTo(16, 38, 24, 50); q.closePath(); };
    var stake = function (q) { q.moveTo(-8, bot - 2); q.lineTo(8, bot - 2); q.lineTo(7, 40); q.lineTo(0, 48); q.lineTo(-7, 40); q.closePath(); };
    if (hang > 0) {   // above the big mushroom (portrait): the label hangs from the bluebell vine on two twine strings
      ctx.strokeStyle = '#A88B55'; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.beginPath();
      ctx.moveTo(-w / 2 + 7, top + 7); ctx.lineTo(-6, top - hang); ctx.moveTo(w / 2 - 7, top + 7); ctx.lineTo(6, top - hang); ctx.stroke();
      leaf(ctx, -6, top - hang + 4, 5, -0.8); leaf(ctx, 6, top - hang + 4, 5, -2.3);
    } else {
      cel(ctx, 'label.stake', stake, LABEL, { s: 1.4, lw: 2.6, line: LABEL.line, hl: false });
      cel(ctx, 'label.mound', mound, SOIL, { s: 1.6, lw: 2.4, line: '#3E2C1E', hl: [-8, 42, 5, 1.4, -0.2] });
      dot(ctx, -10, 46, 1.2, SOIL.light); dot(ctx, 9, 44, 1, SOIL.light); dot(ctx, 14, 47.5, 1.3, SOIL.dark);
      line(ctx, [15, 40, 16, 33], VINE.dark, 1.6); leaf(ctx, 12.5, 32.5, 4.2, -0.6); leaf(ctx, 19.5, 31.5, 4.2, -2.4);
    }
    // the board
    ctx.fillStyle = 'rgba(60,40,20,0.18)'; ctx.beginPath(); rrect(ctx, -w / 2 + 2.5, top + 4, w, bot - top, 10); ctx.fill();
    if (flash > 0.01) { ctx.strokeStyle = 'rgba(255,226,120,' + (0.85 * flash).toFixed(3) + ')'; ctx.lineWidth = 6 + 10 * flash; ctx.beginPath(); rrect(ctx, -w / 2, top, w, bot - top, 10); ctx.stroke(); }
    var board = function (q) { rrect(q, -w / 2, top, w, bot - top, 10); };
    cel(ctx, 'label.' + w, board, LABEL, {
      s: -2.4, shade: '#DDC08C', lw: 3, hl: false, line: LABEL.line,
      inner: function (x) {   // wood grain + a nail hole at each top corner
        x.strokeStyle = rgba(LABEL.dark, 0.35); x.lineWidth = 1; x.beginPath();
        [[-w / 2 + 4, top + 12, 0.6], [-w / 2 + 8, 2, 0.4], [-w / 2 + 2, 14, 0.5]].forEach(function (g) {
          x.moveTo(g[0], g[1]); x.bezierCurveTo(g[0] + w * 0.25, g[1] - 3, g[0] + w * g[2], g[1] + 3, w / 2 - 3, g[1] - 1);
        });
        x.stroke();
        oval(x, w * 0.28, top + 30, 3, 1.6, 0.2, rgba(LABEL.dark, 0.4));
        x.fillStyle = 'rgba(255,255,255,0.5)'; x.fillRect(-w / 2, top + 1.5, w, 2);
      }
    });
    dot(ctx, -w / 2 + 7, top + 7, 1.6, LABEL.dark); dot(ctx, w / 2 - 7, top + 7, 1.6, LABEL.dark);
    carvedText(ctx, txt, 0, n > 3 ? -30 : -24, txt.length > 1 ? 60 : 48, n > 3 ? 25 : 30, INK, false);
    var D = labelDots(n);
    for (var i = 0; i < D.length; i++) { var d = D[i]; seed(ctx, d[0], d[1], d[2], i < lit, true); }
    if (lit > 0 && lit <= D.length) { var L = D[lit - 1]; sparkle(ctx, L[0] + L[2] * 1.4, L[1] - L[2] * 1.5, 4, '#FFFFFF'); }
  }
  function drawCard(ctx, x, y, n, opt) {
    if (!ctx) return;
    var o = opt || {}, N = Math.max(1, Math.min(12, Math.round(num(n, 1)))), H = num(o.size, 150);
    var pop = o.pop == null ? 1 : Math.max(0, Math.min(1.5, num(o.pop, 1)));
    if (pop <= 0.001 || !(H > 0)) return;
    var lit = Math.max(0, Math.min(N, Math.round(num(o.lit, 0)))), flash = clamp01(o.flash), s = H / 100 * pop * (1 + 0.05 * flash);
    ctx.save(); ctx.translate(num(x, 0), num(y, 0)); ctx.scale(s, s);
    labelFace(ctx, N, lit, flash, o.hang > 0 ? num(o.hang, 0) / s : 0);   // opt.hang = px of twine up to the vine (0 = staked in soil)
    ctx.restore();
  }

  // ================================================================= NOTE ♪
  function drawNote(ctx, x, y, size, opt) {
    if (!ctx) return;
    var o = opt || {}, s = num(size, 40) / 100, c = o.color ? (pal(o.color) || GOLD) : GOLD, a = o.alpha == null ? 1 : clamp01(o.alpha);
    if (a <= 0.001 || !(s > 0)) return;
    ctx.save(); ctx.translate(num(x, 0), num(y, 0)); ctx.rotate(num(o.rot, 0)); ctx.scale(s, s); ctx.globalAlpha *= a;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var g = ctx.createRadialGradient(0, 0, 8, 0, 0, 72);
    g.addColorStop(0, rgba(mix(c.light, '#FFF6E0', 0.35), 0.8)); g.addColorStop(1, rgba(c.light, 0));
    ctx.fillStyle = g; ctx.beginPath(); circ(ctx, 0, 0, 72); ctx.fill();
    var shape = function (q) {
      ell(q, -12, 30, 20, 14, -0.38);
      q.moveTo(2, 28); q.lineTo(2, -46); q.lineTo(12, -46); q.lineTo(12, 26); q.closePath();
      q.moveTo(8, -48); q.bezierCurveTo(16, -30, 40, -26, 36, 2); q.bezierCurveTo(32, -14, 20, -18, 10, -22); q.closePath();
    };
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 15; ctx.beginPath(); shape(ctx); ctx.stroke();
    ctx.strokeStyle = lineOf(c); ctx.lineWidth = 9; ctx.beginPath(); shape(ctx); ctx.stroke();
    ctx.fillStyle = c.base; ctx.beginPath(); shape(ctx); ctx.fill();
    oval(ctx, -17, 25, 6, 3.4, -0.4, 'rgba(255,255,255,0.75)');
    line(ctx, [5.5, -38, 5.5, 14], 'rgba(255,255,255,0.45)', 2.4);
    ctx.restore();
  }

  // ================================================================= FIREFLY → a small pastel butterfly (rainbow chapter surprise)
  var WINGS = [
    { base: '#D9C8F2', dark: '#9C86C8', light: '#F2ECFC' },   // lilac
    { base: '#FFD0B5', dark: '#D98E6A', light: '#FFEEE2' },   // peach
    { base: '#C3E2F6', dark: '#6FA3C8', light: '#ECF6FD' },   // sky
    { base: '#C6EDD4', dark: '#64AE84', light: '#EAF9EF' }    // mint
  ];
  function clock() { try { return (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) / 1000; } catch (e) { return 0; } }
  function butterfly(ctx, r, flap, C) {   // body vertical at the origin; flap 0..1 = how open the wings are (1 = flat open)
    var fo = 0.28 + 0.72 * flap;
    var up = function (q) { q.moveTo(0, -0.12); q.bezierCurveTo(0.25, -0.85, 1.0, -0.95, 0.92, -0.38); q.bezierCurveTo(0.88, -0.08, 0.45, 0.02, 0, 0.02); q.closePath(); };
    var lo = function (q) { q.moveTo(0, 0.0); q.bezierCurveTo(0.42, 0.02, 0.72, 0.22, 0.62, 0.52); q.bezierCurveTo(0.5, 0.82, 0.12, 0.6, 0, 0.22); q.closePath(); };
    [-1, 1].forEach(function (sd) {
      ctx.save(); ctx.scale(sd * fo * r, r);
      var lw = 1.6 / r;
      [lo, up].forEach(function (w, wi) {
        ctx.fillStyle = C.base; ctx.beginPath(); w(ctx); ctx.fill();
        ctx.save(); ctx.beginPath(); w(ctx); ctx.clip();
        ctx.fillStyle = rgba(C.dark, 0.35); ctx.beginPath(); ell(ctx, 0.05, wi ? -0.1 : 0.15, 0.32, 0.3, 0); ctx.fill();
        ctx.restore();
        ctx.strokeStyle = C.dark; ctx.lineWidth = lw / fo * 0.9; ctx.beginPath(); w(ctx); ctx.stroke();
      });
      // white dots on the wings
      [[0.6, -0.52, 0.1], [0.74, -0.34, 0.07], [0.42, 0.42, 0.07]].forEach(function (d) { ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ell(ctx, d[0], d[1], d[2], d[2] * fo, 0); ctx.fill(); });
      ctx.restore();
    });
    // body + head + antennae
    oval(ctx, 0, 0.08 * r, 0.1 * r, 0.42 * r, 0, OUT);
    dot(ctx, 0, -0.38 * r, 0.12 * r, OUT);
    ctx.strokeStyle = OUT; ctx.lineWidth = Math.max(0.8, r * 0.04); ctx.beginPath();
    ctx.moveTo(-0.04 * r, -0.46 * r); ctx.quadraticCurveTo(-0.12 * r, -0.72 * r, -0.26 * r, -0.78 * r);
    ctx.moveTo(0.04 * r, -0.46 * r); ctx.quadraticCurveTo(0.12 * r, -0.72 * r, 0.26 * r, -0.78 * r); ctx.stroke();
    dot(ctx, -0.27 * r, -0.79 * r, 0.05 * r, OUT); dot(ctx, 0.27 * r, -0.79 * r, 0.05 * r, OUT);
    dot(ctx, -0.035 * r, -0.41 * r, 0.035 * r, 'rgba(255,255,255,0.85)');
  }
  function drawFirefly(ctx, x, y, r, glow, popped, opt) {
    if (!ctx) return;
    r = num(r, 20); var gw = Math.max(0, num(glow == null ? 1 : glow, 1)), o = opt || {};
    if (!(r > 0)) return;
    var t = o.t != null && isFinite(+o.t) ? +o.t : clock(), idx = o.i != null ? Math.abs(Math.round(num(o.i, 0))) % 4 : Math.abs(Math.round(r)) % 4;
    var C = WINGS[idx], R = r * 0.85;
    ctx.save(); ctx.translate(num(x, 0), num(y, 0)); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var leaving = popped || gw > 1, p = 0;
    if (leaving) p = popped ? Math.max(0, Math.min(1, 1 - gw / 1.6)) : Math.max(0, Math.min(1, (1.6 - gw) / 0.6));
    var al = leaving ? 1 - p : Math.min(1, gw * 1.8);
    if (al <= 0.01) { ctx.restore(); return; }
    // a soft halo when glowing
    var hg = leaving ? 0.6 * (1 - p) : Math.max(0, gw - 0.5);
    if (hg > 0.01) {
      var g = ctx.createRadialGradient(0, 0, R * 0.2, 0, 0, R * 1.7);
      g.addColorStop(0, rgba('#FFF3C8', 0.55 * Math.min(1, hg))); g.addColorStop(1, rgba('#FFF3C8', 0));
      ctx.fillStyle = g; ctx.beginPath(); circ(ctx, 0, 0, R * 1.7); ctx.fill();
    }
    if (leaving) {   // a sparkle trail below as it zips off
      for (var i = 0; i < 3; i++) sparkle(ctx, (i - 1) * R * 0.5, R * (0.7 + 0.45 * i) * (0.5 + p), R * (0.22 - i * 0.05) * (1 - p) + 0.5, 'rgba(255,255,255,' + (0.9 * (1 - p)).toFixed(3) + ')');
    }
    ctx.globalAlpha *= al;
    var rate = leaving ? 30 : 15, flap = 0.5 + 0.5 * Math.cos(t * rate + idx * 1.3 + num(x, 0) * 0.001);
    ctx.rotate(0.18 * Math.sin(t * 2.1 + idx) * (num(o.dir, 1) < 0 ? -1 : 1));
    butterfly(ctx, R, flap, C);
    ctx.restore();
  }

  // ================================================================= ICON (Talk-time pictures: the mushroom art without the stump)
  function drawIcon(ctx, thing, size) {
    if (!ctx || !thing) return;
    size = num(size, 100); if (!(size > 0)) return;
    var t = thing, k = t.kind;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (K[k]) {
      var bu = boxU(t), sz = size * (k === 'animal' ? 0.98 : 0.92) * 100 / Math.max(bu.w, bu.h, 60);
      ctx.translate(0, -bu.cy * sz / 100); drawDrum(ctx, t, sz, {});
    } else if (k === 'letter') {
      var th = { kind: 'glyph', text: t.text, color: t.color }, bg = boxU(th), sg = size * 0.9 * 100 / Math.max(bg.w, bg.h);
      ctx.translate(0, -bg.cy * sg / 100); drawDrum(ctx, th, sg, {});
    } else if (k === 'number') {
      var n = Math.round(num(t.n != null ? t.n : t.text, 1)), s1 = size / 100;
      ctx.scale(s1, s1);
      if (n >= 1 && n <= 6 && !t.plain) { ctx.scale(0.92, 0.92); labelFace(ctx, n, 0, 0); }
      else {
        cel(ctx, 'ic.board', function (q) { rrect(q, -40, -46, 80, 92, 10); }, LABEL, { s: -2.4, shade: '#DDC08C', lw: 3, hl: false, line: LABEL.line });
        carvedText(ctx, String(n), 0, 0, 66, 56, INK, false);
      }
    } else if (k === 'color') {
      var c = pal(t.color) || FALLBACK.red, s2 = size / 100;
      ctx.scale(s2, s2);
      var blob = function (x) {
        x.moveTo(40, 0);
        for (var j = 1; j <= 9; j++) { var a = j * TAU / 9, am = a - TAU / 18, ro = j % 2 ? 44 : 38; x.quadraticCurveTo(Math.cos(am) * 48, Math.sin(am) * 46, Math.cos(a) * ro, Math.sin(a) * ro * 0.95); }
        x.closePath();
      };
      cel(ctx, 'ic.blob', blob, c, { s: 5, hl: [-16, -18, 10, 6, -0.6], line: capLine(c) });
      dot(ctx, 30, 34, 6, c.base); ctx.strokeStyle = capLine(c); ctx.lineWidth = 2.4; ctx.beginPath(); circ(ctx, 30, 34, 6); ctx.stroke();
      dot(ctx, 4, -24, 3.5, 'rgba(255,255,255,0.7)');
    } else if (k === 'size') {
      var big = t.big === true || t.size === 'big', inner = { kind: 'drum', color: t.color || 'red' }, ib = boxU(inner);
      if (big) { var sb = size * 0.92; ctx.translate(0, -ib.cy * sb / 100); drawDrum(ctx, inner, sb, {}); }
      else {
        ctx.strokeStyle = 'rgba(120,100,80,0.28)'; if (ctx.setLineDash) ctx.setLineDash([5, 5]); ctx.lineWidth = 2;
        ctx.beginPath(); rrect(ctx, -size * 0.44, -size * 0.44, size * 0.88, size * 0.88, size * 0.12); ctx.stroke(); if (ctx.setLineDash) ctx.setLineDash([]);
        ctx.translate(0, size * 0.4); drawDrum(ctx, inner, size * 0.5, {});
      }
    } else if (k === 'sound' || k === 'head') {
      var name = animalOf(t), hb = headBoxU(name), ext = Math.max(hb.w, hb.h) + 2 * B, s3 = size * 0.98 / ext;
      ctx.scale(s3, s3); ctx.translate(-(hb.x + hb.w / 2), -(hb.y + hb.h / 2));
      drawHead(ctx, name, clamp01(t.sing));
    } else {
      dot(ctx, 0, 0, size * 0.35, '#E9D7B9'); ctx.strokeStyle = '#A8875E'; ctx.lineWidth = 3; ctx.beginPath(); circ(ctx, 0, 0, size * 0.35); ctx.stroke();
    }
    ctx.restore();
  }

  // ================================================================= GHOST HAND (points up-left, tip at origin)
  function drawGhostHand(ctx, size, press) {
    if (!ctx) return;
    var s = num(size, 100); if (!(s > 0)) return;
    var p = clamp01(press), F = '#FFF6EA', L = '#B9835A', EDGE2 = '#4A3B5C';
    ctx.save();
    if (p > 0.02) {
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * p).toFixed(3) + ')'; ctx.lineWidth = s * 0.035;
      ctx.beginPath(); ctx.arc(0, 0, s * (0.1 + 0.14 * (1 - p)), 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,214,90,' + (0.7 * p).toFixed(3) + ')'; ctx.lineWidth = s * 0.02;
      ctx.beginPath(); ctx.arc(0, 0, s * (0.2 + 0.1 * (1 - p)), 0, TAU); ctx.stroke();
    }
    ctx.rotate(-0.35);
    ctx.translate(0, s * 0.06 * (1 - p));
    ctx.scale(1 - 0.06 * p, 1 - 0.06 * p);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    function hand(x) {
      x.beginPath();
      rrect(x, -s * 0.085, 0, s * 0.17, s * 0.52, s * 0.085);
      rrect(x, -s * 0.26, s * 0.36, s * 0.47, s * 0.42, s * 0.14);
      x.moveTo(-s * 0.2, s * 0.5);
      x.ellipse(-s * 0.27, s * 0.46, s * 0.07, s * 0.15, -0.6, 0, TAU);
    }
    ctx.globalAlpha *= 0.95;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
    hand(ctx); ctx.lineWidth = s * 0.07 + 6; ctx.strokeStyle = EDGE2; ctx.stroke(); ctx.restore();
    hand(ctx); ctx.lineWidth = s * 0.07; ctx.strokeStyle = L; ctx.stroke();
    hand(ctx); ctx.fillStyle = F; ctx.fill();
    ctx.strokeStyle = '#F1D6B8'; ctx.lineWidth = s * 0.03;
    ctx.beginPath(); ctx.moveTo(0, s * 0.5); ctx.lineTo(s * 0.18, s * 0.5); ctx.moveTo(0, s * 0.62); ctx.lineTo(s * 0.18, s * 0.62); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ell(ctx, -s * 0.03, s * 0.12, s * 0.025, s * 0.07, 0); ctx.fill();
    // cuff: Tutu's knitted cream scarf with taupe stripes
    ctx.fillStyle = '#F6EBDA'; ctx.strokeStyle = '#8F7259'; ctx.lineWidth = s * 0.03;
    ctx.beginPath(); rrect(ctx, -s * 0.25, s * 0.76, s * 0.46, s * 0.15, s * 0.06); ctx.fill(); ctx.stroke();
    line(ctx, [-s * 0.2, s * 0.81, s * 0.16, s * 0.81], '#B8977A', s * 0.022);
    line(ctx, [-s * 0.2, s * 0.86, s * 0.16, s * 0.86], '#B8977A', s * 0.022);
    ctx.restore();
  }

  function clearCache() { pcache = {}; pN = 0; bcache = {}; }

  TB.DrumArt = {
    drawDrum: drawDrum, bodyBox: bodyBox, drawCushion: drawCushion, cushionDip: cushionDip, drawGarland: drawGarland,
    drawCymbal: drawCymbal, drawCard: drawCard, drawNote: drawNote, drawIcon: drawIcon, drawGhostHand: drawGhostHand,
    drawFirefly: drawFirefly, drawButterfly: drawFirefly, capBounce: capBounce,
    pal: function (n) { return pal(n) || null; }, PALETTE: FALLBACK, CAP_TAN: CAP_TAN, PORCINI: PORCINI, STALK: STALK, GILL: GILL,
    STUMP: STUMP, MOSS: MOSS, TIN: TIN, IRON: IRON, BAMBOO: BAMBOO, VINE: VINE, LABEL: LABEL, SOIL: SOIL, SEED: SEED, DEW: DEW,
    BUD: BUD, GOLD: GOLD, LEAF_GOLD: LEAF_GOLD, WINGS: WINGS, SLATE: SLATE, OUT: OUT, FONT: FONT, SHAPES: SHAPES,
    ANIMALS: ANIMALS, KINDS: KINDS, CYMBAL_H: CYM_H, MUSH: MG,
    thingKey: thingKey, lanternRadius: lanternRadius, clearCache: clearCache
  };
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
