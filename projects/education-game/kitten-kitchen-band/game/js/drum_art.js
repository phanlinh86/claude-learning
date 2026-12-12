/* Miu's Kitchen Band — KB.DrumArt (character artist B), DESIGN §K.1 / §K.2 (overrides) / §3 / §4.2. Everything here is drawn by
 * code on a 2D canvas (original paths, no images). Kitchen look: enamel cooking pots with jumping lids, cream neutral pots with
 * shape / glyph / chocolate-chip emblems, farm animals peeking over a small cream pot, a big stainless stock pot with a gold
 * whisk, little wooden wall shelves with quilted pot holders, cookie fairy lights between copper hooks, a copper frying pan
 * hanging from a wooden utensil stand, a recipe card, soap bubbles.
 *
 *   drawDrum(ctx, thing, size, opt)  a POT. origin = the BOTTOM CENTRE of the pot (where it sits on its pot holder); the body
 *       stands UP (−y). size = the longest side of the pot.
 *       thing = { kind: 'drum'|'shape'|'big'|'dots'|'animal'|'glyph', color?, shape?, n?, animal?, text?, big? }
 *         drum   enamel pot in KB.PALETTE[color] (lid a lighter tone, cream rim + knob)
 *         shape  cream pot with a big KB.SHAPES emblem in thing.color      dots   cream pot with n (0–12) chocolate chips (dice 1–6)
 *         glyph  cream pot with a chunky letter / number                    big    stainless stock pot with a gold whisk emblem
 *         animal KB.ANIMALS farm animal peeking over a small lidless cream pot, paws / wings / hooves on the rim
 *       opt = { glow 0..1, ring 0..1 (rim flash + sound rings), dull 0|1 (wrong: no flash / rings), sq (vertical squash, 1 = rest;
 *               width × 1/√sq, bottom stays at the anchor), skin 0..1 + skinPh rad (the LID JUMPS: lift 0.20·size·skin·|sin ph|,
 *               tilt 0.25·skin·sin ph), dim 0..1, night 0..1 (thin light rim only), pop 0..1.5 (scale about the anchor),
 *               count -1|0..n (dots pot: the first `count` chips get a gold ring), sing 0..1 (animal mouth open + sound lines) }
 *   bodyBox(thing, size) → { w, h, cy }   visible box at rest (w, h ≤ size); cy = body centre offset from the anchor (< 0)
 *   drawCushion(ctx, x, y, w, opt)        WALL SHELF: a wooden plank on two curly iron brackets with a quilted pot holder on top;
 *                                         origin = the pot holder's TOP centre (the pot sits there). Height ≈ 0.27 w.
 *                                         opt { dent −1..1 (the plank springs down / the holder squishes; the brackets stay on the
 *                                         wall: the art lifts them by cushionDip), rip 0..1 (1 = fresh flour puff spreading sideways,
 *                                         fading as rip → 0), t, wind 0..1 (the holder's hanging loop swings), tilt (ignored: shelves
 *                                         don't rock), alpha, pop 0..1.5 (appear / leave: grows out of / shrinks into the wall) }
 *   cushionDip(w, dent) → px              how far the pad (holder top) sinks for that dent = the world's padY sink
 *                                         (KB.CONFIG dentPx · cushionHK / cushionK · w; dentUpK for negative dents)
 *   drawGarland(ctx, garland, lanterns, opt)   cookie fairy lights: cream cord between two copper wall hooks at x0 / x1;
 *                                         lanterns[i] = {x, y (light CENTRE, on the cord), lit, color|null, swing, flash};
 *                                         opt { t, wind 0..1, r (22) }
 *   drawCymbal(ctx, cym, opt)             wooden utensil stand on the counter with a hanging copper frying pan; cym = {x, y (stand
 *                                         foot bottom centre), s (or h → s = h / 140)}; fits 120·s × 140·s; opt { tilt rad (the pan
 *                                         swings about its hook), ring 0..1 (shimmer), t }
 *   drawCard(ctx, x, y, n, opt)           recipe card (checked strip, peg, numeral + n chocolate chips), origin = CENTRE;
 *                                         opt { lit, pop, flash, size (card height 150) }
 *   drawNote(ctx, x, y, size, opt)        ♪ centred at (x, y), size = height; opt { color, alpha, rot }
 *   drawIcon(ctx, thing, size)            centred in size × size: any pot thing (no shelf), or number {n} | color {color} |
 *                                         size {big, color?} | sound {animal} | letter {text}
 *   drawGhostHand(ctx, size, press)       friendly pointing hand, origin = fingertip (finger points UP-LEFT), press 0..1
 *   drawFirefly(ctx, x, y, r, glow, popped)  a SOAP BUBBLE of radius r: alpha ∝ glow (≤ 1); glow > 1 or popped → a pop burst
 *                                         (droplets + sparkle; progress from glow 1.6 → 0)
 *   Helpers: pal(color), PALETTE, ENAMEL, CREAM_POT, STEEL, COPPER, CHIP, WOOD, OAK, QUILT, IRON, BRASS, SILVER, SKIN, CLOUD/FLOE
 *            (= shelf colours), SNOW, SLATE, FONT, SHAPES, ANIMALS, KINDS, CYMBAL_H, thingKey, lanternRadius, cushionDip,
 *            clearCache.
 *
 * Pots are designed in a 100-unit box (x −50..50, y −100..0, anchor at (0, 0)); the ctx is scaled by size / 100.
 * Path2D objects are cached per part (size independent — equivalent to per thing+size because the ctx is scaled).
 * Node-safe at load (no DOM). Without Path2D (node tests) paths are rebuilt on the ctx each draw.
 */
(function (G) {
  'use strict';
  var KB = G.KB = G.KB || {};

  var TAU = Math.PI * 2, LW = 3.6;            // outline width in the 100-unit design box (≈ 4 px at 112)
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
  var CREAM_POT = { base: '#F3E9D8', dark: '#B9A78C', light: '#FFFCF5', line: '#8C6A48', rim: '#8C6A48' };   // neutral enamel
  var STEEL = { base: '#C9D2DB', dark: '#8A96A3', light: '#EEF2F6', line: '#5F6B78', rim: '#EEF2F6' };      // big stock pot
  var COPPER = { base: '#C8794A', dark: '#8E4E2C', light: '#E9A97E', line: '#7A4024' };
  var IRON_PAN = '#4A4A52';
  var CHIP = { base: '#5A3420', dark: '#3A2014', light: '#8A5A3C', line: '#3A2014' };
  var WOOD = { base: '#D9B48A', dark: '#9E7550', light: '#F0D6B4', line: '#86603E' };     // birch: utensil stand, peg, spoons
  var OAK = { base: '#C99466', dark: '#8E5F3A', light: '#E9C29A', line: '#7A4E2E' };      // shelf plank (§3 neutral wood)
  var IRON = { base: '#4A4A52', light: '#7A7A86', line: '#2E2E34' };                      // curly shelf brackets
  var QUILT = { base: '#E9C9A0', dark: '#C29C6E', light: '#F8E6CB', line: '#8A6440', piping: '#B07D52', stitch: '#B07D52' };   // warmer, deeper: reads on the cream / rainy wall (QA visual P3-4)
  var BISCUIT = { base: '#D9A86C', dark: '#9C6A38', light: '#F0CF9A' };
  var FLOUR = { base: '#FFF8EC', edge: '#E4D6BC' };
  var BRASS = { base: '#D8B26A', dark: '#9C7838', light: '#F3DFAE' };
  var SILVER = { base: '#E4E6EE', dark: '#9AA0B4', light: '#FFFFFF', line: '#7E8496' };
  var SKIN = { base: '#FFF6E6', dark: '#EADBC0', light: '#FFFFFF', line: '#B89B72' };    // cream rims / knobs
  var GOLD = { base: '#E9B949', dark: '#9C7838', light: '#F8E3A6' };                       // whisk, notes / lights with no colour
  var BULB_GOLD = '#FFE27A';
  var PAPER = { base: '#FFF8EA', dark: '#C9B08A', light: '#FFFFFF', line: '#A88B62' };     // recipe card
  var CHECK = '#E8A0A0';
  var SNOW = { base: '#FFFFFF', shade: '#F1E6D2', line: '#C9B08A' };                       // (kept for API compatibility)
  var CLOUD = { base: QUILT.base, shade: QUILT.dark, line: QUILT.line, light: QUILT.light, side: OAK.base, side2: OAK.dark };
  var INK = '#6A3B2A', SLATE = '#5B6B85';
  var SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval'];
  var ANIMALS = ['cow', 'duck', 'pig', 'frog', 'sheep', 'hen', 'mouse'];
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
    var P = KB.PALETTE, c = P && P[name] && P[name].base ? P[name] : FALLBACK[name];
    return c || null;
  }
  function lineOf(c) { return c.line || (c.base === '#FFD23F' ? '#A87E0A' : c.dark); }   // yellow gets a deeper outline so it reads
  function shadeOf(c) { return mix(c.base, c.dark, 0.36); }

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
    ctx.fillStyle = o.shade || shadeOf(c); ctx.fillRect(b.x - 4, b.y - 4, b.w + 8, b.h + 8);
    ctx.translate(-s, -s * 1.1); ctx.fillStyle = c.base; fillP(ctx, p); ctx.translate(s, s * 1.1);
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

  // ================================================================= POT GEOMETRY (all kinds share one builder)
  // R = body half width, top = rim ellipse centre (ry its half height), bry = bottom ellipse half height, bulge = side belly,
  // hy / hw / hh = side lug (handle) centre y / reach / height, lidH = dome height above the rim, kn / knH = knob half width / height.
  var PG = {
    pot:   { R: 40, top: -62, ry: 7, bry: 6, bulge: 2.2, hy: -49, hw: 7.5, hh: 10, lidH: 17, kn: 7.5, knH: 6.5, lid: true },
    big:   { R: 43, top: -71, ry: 7.5, bry: 6.5, bulge: 2.4, hy: -57, hw: 6.5, hh: 13, lidH: 15.5, kn: 9, knH: 7, lid: true },
    small: { R: 31, top: -36, ry: 6, bry: 5, bulge: 1.8, hy: -22, hw: 6, hh: 8, lid: false }
  };
  var GB = {}, FLASH = 0;
  /** geometry path builders (cached per pot kind + part) */
  function gp(k, name) {
    var key = 'pg.' + k + '.' + name, B = GB[key];
    if (B) return B;
    var g = PG[k], R = g.R;
    if (name === 'body') B = function (t) {       // the front: sides + bottom + the FRONT arc of the rim ellipse
      var my = (g.top - g.bry) / 2;
      t.moveTo(-R, g.top); t.quadraticCurveTo(-R - 2 * g.bulge, my, -R + 0.5, -g.bry);
      t.ellipse(0, -g.bry, R - 0.5, g.bry, 0, Math.PI, 0, true);
      t.quadraticCurveTo(R + 2 * g.bulge, my, R, g.top);
      t.ellipse(0, g.top, R, g.ry, 0, 0, Math.PI, false);
      t.closePath();
    };
    else if (name === 'mouth') B = function (t) { ell(t, 0, g.top, R, g.ry, 0); };
    else if (name === 'lugL' || name === 'lugR') B = function (t) {
      var sd = name === 'lugR' ? 1 : -1, x0 = sd > 0 ? R - 6 : -R - g.hw;
      rrect(t, x0, g.hy - g.hh / 2, g.hw + 6, g.hh, g.hh / 2);
    };
    else if (name === 'brim') B = function (t) { ell(t, 0, g.top - 0.8, R - 0.6, g.ry - 0.4, 0); };
    else if (name === 'dome') B = function (t) {
      var r = R - 3, h = g.lidH, y = g.top - 1;
      t.moveTo(-r, y);
      t.bezierCurveTo(-r + 1, y - h * 0.86, -R * 0.42, g.top - h, 0, g.top - h);
      t.bezierCurveTo(R * 0.42, g.top - h, r - 1, y - h * 0.86, r, y);
      t.ellipse(0, y, r, g.ry * 0.7, 0, 0, Math.PI, false);
      t.closePath();
    };
    else if (name === 'knob') B = function (t) {
      var y = g.top - g.lidH;
      rrect(t, -g.kn * 0.42, y - g.knH * 0.6, g.kn * 0.84, g.knH * 0.7, 1.5);
      ell(t, 0, y - g.knH * 0.62, g.kn, g.knH * 0.48, 0);
    };
    GB[key] = B;
    return B;
  }
  function potBox(k) {
    var g = PG[k], top = g.lid ? g.top - g.lidH - g.knH * 1.1 : g.top - g.ry;
    return { w: 2 * (g.R + g.hw) + LW, h: -top + LW / 2 };
  }
  /** lid transform from the skin / skinPh of a strike: { lift (units), tilt (rad) } */
  function lidMove(o) {
    var sk = clamp01(o.skin), ph = num(o.skinPh, 0);
    return { lift: 20 * sk * Math.abs(Math.sin(ph)), tilt: 0.25 * sk * Math.sin(ph) };
  }
  function lidXform(ctx, g, lm) { ctx.translate(0, g.top - lm.lift); ctx.rotate(lm.tilt); ctx.translate(0, -g.top); }

  /** pot colour scheme from a body colour {base, dark, light} */
  function scheme(c, kind) {
    if (kind === 'cream') return { body: CREAM_POT, lid: CREAM_POT, rim: CREAM_POT.rim, knob: OAK, lug: CREAM_POT, inside: '#4A3A30' };
    if (kind === 'steel') return { body: STEEL, lid: { base: '#D3DBE3', dark: STEEL.dark, light: STEEL.light, line: STEEL.line }, rim: STEEL.light,
      knob: { base: '#55555E', dark: '#2E2E34', light: '#8A8A96', line: '#2E2E34' }, lug: STEEL, inside: '#3C434C', steel: true };
    var lc = { base: mix(c.base, c.light, 0.38), dark: c.dark, light: mix(c.light, '#FFFFFF', 0.4), line: lineOf(c) };
    return { body: c, lid: lc, rim: SKIN.base, knob: { base: SKIN.base, dark: SKIN.line, light: '#FFFFFF', line: mix(c.dark, '#5A4030', 0.4) },
      lug: { base: mix(c.base, c.dark, 0.18), dark: c.dark, light: c.light, line: lineOf(c) }, inside: mix(c.dark, '#22181A', 0.55), brimC: mix(c.base, c.dark, 0.28) };
  }

  /** the side lugs (drawn first; the body covers their inner ends) */
  function lugs(ctx, k, S) {
    var g = PG[k];
    ['lugL', 'lugR'].forEach(function (nm, i) {
      cel(ctx, 'pg.' + k + '.' + nm, gp(k, nm), S.lug, { s: 1.6, lw: 3, hl: false });
      var sd = i ? 1 : -1;
      oval(ctx, sd * (g.R + g.hw * 0.42), g.hy, g.hw * 0.32, g.hh * 0.2, 0, rgba(S.lug.line || S.lug.dark, 0.75));
    });
  }
  /** the dark opening + the back wall (visible under a lifted lid, or around an animal) */
  function inside(ctx, k, S) {
    var g = PG[k], p = P('pg.' + k + '.mouth', gp(k, 'mouth'));
    ctx.fillStyle = mix(S.inside, S.body.base, 0.35); fillP(ctx, p);
    ctx.save(); clipP(ctx, p);
    ctx.fillStyle = S.inside; ctx.beginPath(); ell(ctx, 0, g.top + g.ry * 0.38, g.R * 0.93, g.ry * 0.78, 0); ctx.fill();
    ctx.restore();
    // back half of the rim roll
    ctx.lineCap = 'round';
    ctx.strokeStyle = lineOf(S.body); ctx.lineWidth = 6.4; ctx.beginPath(); ctx.ellipse(0, g.top, g.R, g.ry, 0, Math.PI, TAU, false); ctx.stroke();
    ctx.strokeStyle = S.rim; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.ellipse(0, g.top, g.R, g.ry, 0, Math.PI, TAU, false); ctx.stroke();
  }
  /** the enamel / steel body with gloss, optional front decoration, then the front half of the rim roll */
  function potBody(ctx, k, S, deco) {
    var g = PG[k], R = g.R, B = gp(k, 'body'), my = (g.top - g.bry) / 2;
    cel(ctx, 'pg.' + k + '.body', B, S.body, {
      s: 0, hl: false, line: lineOf(S.body),
      inner: function (x) {
        // soft cylinder shading: darker right side, a gentle darker band low on the left, a bright gloss streak
        x.fillStyle = shadeOf(S.body); x.beginPath(); ell(x, R * 1.08, my, R * 0.5, 70, 0); x.fill();
        x.fillStyle = rgba(S.body.dark, 0.22); x.beginPath(); ell(x, R * 1.25, my, R * 0.42, 70, 0); x.fill();
        x.fillStyle = rgba(S.body.dark, 0.14); x.beginPath(); ell(x, 0, -g.bry + 2, R * 1.1, g.bry + 3, 0); x.fill();
        if (S.steel) {      // brushed steel: vertical reflections
          [[-0.62, 0.11, 0.75], [-0.3, 0.05, 0.45], [0.25, 0.08, 0.3], [0.55, 0.04, 0.35]].forEach(function (q) {
            x.fillStyle = 'rgba(255,255,255,' + q[2] + ')'; x.fillRect(R * q[0], g.top, R * q[1], -g.top);
          });
          x.fillStyle = rgba('#5F6B78', 0.18); x.fillRect(R * 0.05, g.top, R * 0.08, -g.top);
        } else {
          var y0 = g.top + g.ry + 4, y1 = -g.bry - 3;
          x.fillStyle = 'rgba(255,255,255,0.55)'; x.beginPath(); rrect(x, -R * 0.78, y0, R * 0.13, (y1 - y0) * 0.6, R * 0.065); x.fill();
          dot(x, -R * 0.715, y0 + (y1 - y0) * 0.74, R * 0.055, 'rgba(255,255,255,0.5)');
        }
        if (deco) deco(x);
        if (FLASH > 0.01) { x.fillStyle = 'rgba(255,255,255,' + (0.35 * FLASH).toFixed(3) + ')'; x.fillRect(-R - 6, g.top - 10, 2 * R + 12, -g.top + 12); }
      }
    });
    // front half of the rim roll (white enamel rim on colour pots, brown line on cream pots, bright steel lip on the big pot)
    ctx.lineCap = 'round';
    ctx.strokeStyle = lineOf(S.body); ctx.lineWidth = 7; ctx.beginPath(); ctx.ellipse(0, g.top, g.R, g.ry, 0, 0, Math.PI, false); ctx.stroke();
    ctx.strokeStyle = S.rim; ctx.lineWidth = 3.6; ctx.beginPath(); ctx.ellipse(0, g.top, g.R, g.ry, 0, 0.05, Math.PI - 0.05, false); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(0, g.top - 0.6, g.R - 0.5, g.ry, 0, Math.PI * 0.55, Math.PI * 0.85, false); ctx.stroke();
  }
  /** the lid: brim, dome, knob (in the lid transform) */
  function potLid(ctx, k, S, lm) {
    var g = PG[k];
    ctx.save(); lidXform(ctx, g, lm);
    var brimC = { base: S.brimC || S.lid.base, dark: S.lid.dark, light: S.lid.light, line: S.lid.line || lineOf(S.lid) };
    cel(ctx, 'pg.' + k + '.brim', gp(k, 'brim'), brimC, { s: -1.2, lw: 3, hl: false });
    cel(ctx, 'pg.' + k + '.dome', gp(k, 'dome'), S.lid, {
      s: 2.6, lw: 3.2, line: S.lid.line || lineOf(S.lid),
      hl: [-g.R * 0.36, g.top - g.lidH * 0.62, g.R * 0.2, g.lidH * 0.17, -0.3],
      inner: function (x) {
        if (S.steel) { x.fillStyle = 'rgba(255,255,255,0.55)'; x.fillRect(-g.R * 0.62, g.top - 30, g.R * 0.1, 40); }
        if (FLASH > 0.01) { x.fillStyle = 'rgba(255,255,255,' + (0.5 * FLASH).toFixed(3) + ')'; x.fillRect(-g.R, g.top - 30, 2 * g.R, 40); }
      }
    });
    cel(ctx, 'pg.' + k + '.knob', gp(k, 'knob'), S.knob, { s: 1.2, lw: 2.6, hl: [-g.kn * 0.35, g.top - g.lidH - g.knH * 0.8, g.kn * 0.32, g.knH * 0.14, -0.2], under: true });
    ctx.restore();
  }
  /** a lid rattle: tiny clatter marks at both lid edges while it is up */
  function clatter(ctx, g, lm) {
    if (lm.lift < 1.5) return;
    var a = Math.min(1, lm.lift / 8), y = g.top - lm.lift * 0.5 - 4;
    ctx.save(); ctx.lineCap = 'round'; ctx.globalAlpha *= a;
    [-1, 1].forEach(function (sd) {
      [[0, -5], [3, 0], [0, 5]].forEach(function (q, i) {
        var x0 = sd * (g.R + 4 + q[0]), y0 = y + q[1];
        line(ctx, [x0, y0, x0 + sd * (6 - Math.abs(i - 1) * 1.5), y0 + q[1] * 0.4], 'rgba(255,255,255,0.95)', 3.4);
        line(ctx, [x0, y0, x0 + sd * (6 - Math.abs(i - 1) * 1.5), y0 + q[1] * 0.4], rgba('#8C6A48', 0.85), 1.6);
      });
    });
    ctx.restore();
  }
  /** a whole lidded pot of kind k with colour scheme S; deco(ctx) draws on the body front (clipped) */
  function lidPot(ctx, k, S, o, deco) {
    var g = PG[k], lm = lidMove(o);
    lugs(ctx, k, S);
    inside(ctx, k, S);
    potBody(ctx, k, S, deco);
    potLid(ctx, k, S, lm);
    clatter(ctx, g, lm);
  }
  /** stroke the pot silhouette (rims: glow / flash / thin light edge) */
  function potSil(ctx, k, o, extra) {
    var g = PG[k];
    strokeP(ctx, P('pg.' + k + '.body', gp(k, 'body')));
    strokeP(ctx, P('pg.' + k + '.mouth', gp(k, 'mouth')));
    strokeP(ctx, P('pg.' + k + '.lugL', gp(k, 'lugL'))); strokeP(ctx, P('pg.' + k + '.lugR', gp(k, 'lugR')));
    if (g.lid) {
      ctx.save(); lidXform(ctx, g, lidMove(o));
      strokeP(ctx, P('pg.' + k + '.dome', gp(k, 'dome'))); strokeP(ctx, P('pg.' + k + '.brim', gp(k, 'brim'))); strokeP(ctx, P('pg.' + k + '.knob', gp(k, 'knob')));
      ctx.restore();
    }
    if (extra) extra(ctx);
  }
  var EMB = { cy: -30, h: 44, w: 64 };   // the emblem area on the front of a pot (design units)

  // ================================================================= DRUM → colour enamel pot
  var DRUM = {
    g: 'pot',
    col: function (th) { return pal(th.color) || FALLBACK.red; },
    draw: function (ctx, th, o) { lidPot(ctx, 'pot', scheme(this.col(th)), o); }
  };

  // ================================================================= SHAPE pot (cream + big emblem)
  var SHAPE = {   // emblems in a −50..50 × 8..103 design box, scaled onto the pot front
    circle:   { b: function (t) { circ(t, 0, 55, 44); }, k: 1 },
    square:   { b: function (t) { rrect(t, -42, 13, 84, 84, 10); }, k: 0.97 },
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
    cel(ctx, 'emb.' + s, S.b, c, { s: 5, lw: 3.4 / k, line: lineOf(c), hl: [b.x + b.w * 0.3, b.y + b.h * 0.27, b.w * 0.12, b.h * 0.07, -0.6] });
    ctx.restore();
  }
  var SHAPED = {
    g: 'pot',
    col: function (th) { return pal(th.color) || FALLBACK.blue; },
    draw: function (ctx, th, o) {
      var c = this.col(th), s = shapeOf(th);
      lidPot(ctx, 'pot', scheme(null, 'cream'), o, function (x) { emblem(x, s, c, EMB.cy, EMB.h, EMB.w); });
    }
  };

  // ================================================================= BIG stock pot (beat mode) with a gold whisk
  function whiskPath(t, sc) {
    var tip = 10 * sc, top = -24 * sc;
    [17, 11, 5].forEach(function (w) {
      w *= sc;
      t.moveTo(0, tip); t.bezierCurveTo(-w * 0.8, tip - 8 * sc, -w * 1.15, top + 2 * sc, 0, top);
      t.bezierCurveTo(w * 1.15, top + 2 * sc, w * 0.8, tip - 8 * sc, 0, tip);
    });
  }
  function whisk(ctx, cx, cy, sc, rot) {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var handle = function (t) { rrect(t, -4.2 * sc, 9 * sc, 8.4 * sc, 18 * sc, 4.2 * sc); };
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 7.5; ctx.beginPath(); whiskPath(ctx, sc); ctx.stroke(); ctx.beginPath(); handle(ctx); ctx.stroke();
    ctx.strokeStyle = GOLD.dark; ctx.lineWidth = 4.4; ctx.beginPath(); whiskPath(ctx, sc); ctx.stroke();
    ctx.strokeStyle = GOLD.base; ctx.lineWidth = 2.2; ctx.beginPath(); whiskPath(ctx, sc); ctx.stroke();
    cel(ctx, 'whisk.h.' + sc, handle, GOLD, { s: 1.4, lw: 2.4, hl: [-1.4 * sc, 14 * sc, 1.2 * sc, 4 * sc, 0] });
    dot(ctx, 0, 23 * sc, 1.6 * sc, GOLD.dark);
    oval(ctx, 0, 9.5 * sc, 5.6 * sc, 2.4 * sc, 0, GOLD.dark); oval(ctx, 0, 9.2 * sc, 4.4 * sc, 1.5 * sc, 0, GOLD.light);
    ctx.restore();
    sparkle(ctx, cx + 14 * sc, cy - 18 * sc, 4.2, 'rgba(255,255,255,0.95)');
  }
  var BIG = {
    g: 'big',
    col: function () { return STEEL; },
    draw: function (ctx, th, o) {
      lidPot(ctx, 'big', scheme(null, 'steel'), o, function (x) { whisk(x, 0, -33, 1.32, -0.42); });
    }
  };

  // ================================================================= DOTS pot (counting, age 5+): chocolate chips
  function chipLayout(n, cy) {
    n = Math.max(0, Math.min(12, Math.round(n) || 0));
    var out = [], dx = 19, dy = 15, r = 8.2;
    var DICE = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
      5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
    if (n <= 6) { (DICE[n] || []).forEach(function (p) { out.push([p[0] * dx, cy + p[1] * dy, n === 1 ? 12 : r]); }); return out; }
    var ROWS = { 7: [2, 3, 2], 8: [3, 2, 3], 9: [3, 3, 3], 10: [3, 4, 3], 11: [4, 3, 4], 12: [4, 4, 4] }[n], sx = n <= 9 ? 19 : 16, r2 = n <= 9 ? 7.4 : 6.9;
    ROWS.forEach(function (k, row) { for (var i = 0; i < k; i++) out.push([(i - (k - 1) / 2) * sx, cy + (row - 1) * dy, r2]); });
    return out;
  }
  function chipPath(t, x, y, r) {   // a chunky chocolate chip seen from the front: round with a soft peak
    t.moveTo(x - r, y + r * 0.45);
    t.quadraticCurveTo(x - r * 1.02, y - r * 0.35, x - r * 0.35, y - r * 0.75);
    t.quadraticCurveTo(x, y - r * 1.25, x + r * 0.35, y - r * 0.75);
    t.quadraticCurveTo(x + r * 1.02, y - r * 0.35, x + r, y + r * 0.45);
    t.quadraticCurveTo(x, y + r * 1.05, x - r, y + r * 0.45); t.closePath();
  }
  function chip(ctx, x, y, r, on, key, tight) {
    if (on) {
      var gr = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * (tight ? 1.7 : 2.4));
      gr.addColorStop(0, 'rgba(255,226,110,0.9)'); gr.addColorStop(1, 'rgba(255,226,110,0)');
      ctx.fillStyle = gr; ctx.beginPath(); circ(ctx, x, y, r * (tight ? 1.7 : 2.4)); ctx.fill();
    }
    ctx.save(); ctx.translate(0.7, 1.3); ctx.fillStyle = 'rgba(120,85,50,0.3)'; ctx.beginPath(); chipPath(ctx, x, y, r); ctx.fill(); ctx.restore();
    cel(ctx, key, function (t) { chipPath(t, x, y, r); }, CHIP, { s: r * 0.22, lw: 1.6, line: CHIP.dark, hl: [x - r * 0.32, y - r * 0.3, r * 0.3, r * 0.17, -0.7], hlc: rgba(CHIP.light, 0.95) });
    if (on) {
      var rr = r + (tight ? 1.9 : 3.2);
      ctx.strokeStyle = '#E8A21A'; ctx.lineWidth = tight ? 2.8 : 3.6; ctx.beginPath(); circ(ctx, x, y, rr); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.1; ctx.beginPath(); circ(ctx, x, y, rr); ctx.stroke();
    }
  }
  var DOTS = {
    g: 'pot',
    col: function () { return CREAM_POT; },
    draw: function (ctx, th, o) {
      var cnt = o.count == null ? -1 : Math.round(num(o.count, -1)), n = num(th.n, 3);
      lidPot(ctx, 'pot', scheme(null, 'cream'), o, function (x) {
        var L = chipLayout(n, EMB.cy);
        for (var i = 0; i < L.length; i++) chip(x, L[i][0], L[i][1], L[i][2], cnt >= 0 && i < cnt, 'chip.' + L.length + '.' + i);
      });
    }
  };

  // ================================================================= GLYPH pot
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
    if (edge !== false && ctx.strokeText) { ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = Math.max(2, px * 0.12); ctx.strokeText(txt, x, by); }
    ctx.fillStyle = mix(col, '#2F2A3A', 0.35); ctx.fillText(txt, x + 0.7, by + 1.1);       // a soft shadow
    ctx.fillStyle = col; ctx.fillText(txt, x, by);
  }
  var GLYPH = {
    g: 'pot',
    col: function () { return CREAM_POT; },
    draw: function (ctx, th, o) {
      var c = pal(th.color), txt = glyphText(th), ink = c ? (c.base === '#FFD23F' ? '#C99A12' : c.base) : '#5B6B9A';
      lidPot(ctx, 'pot', scheme(null, 'cream'), o, function (x) {
        carvedText(x, txt, 0, EMB.cy, txt.length > 1 ? 66 : 52, 42, ink);
      });
    }
  };

  // ================================================================= FARM ANIMALS peeking over a small cream pot
  // Heads (from Pudi's bakery, original) are designed around (0, 0) = head centre (≈ radius 22, nothing above −28) and drawn at
  // (0, HY) scaled HS. Slate sticker border B. The shoulders sit in the pot opening; paws / wings / hooves rest on the front rim.
  var HY = -62, HS = 1.2, B = 3.2, PAWX = 21, PAWY = -33, PAWK = 0.86;
  var AN = {
    cow: {
      c: { base: '#F3EDE4', dark: '#8F8379', light: '#FFFFFF' }, paw: 'hoof', hoof: '#6E5B50',
      parts: [
        ['hornL', function (t) { ell(t, -11, -20.5, 3.6, 5.4, -0.45); }, { base: '#F2E6C8', dark: '#A89470', light: '#FFFFFF' }],
        ['hornR', function (t) { ell(t, 11, -20.5, 3.6, 5.4, 0.45); }, { base: '#F2E6C8', dark: '#A89470', light: '#FFFFFF' }],
        ['earL', function (t) { ell(t, -27, -7, 10.5, 5.6, 0.32); }], ['earR', function (t) { ell(t, 27, -7, 10.5, 5.6, -0.32); }],
        ['head', function (t) { ell(t, 0, 0, 22, 21, 0); }]
      ],
      face: function (ctx, c, o) {
        oval(ctx, -28, -6.5, 5.5, 2.6, 0.32, '#EDBFB4'); oval(ctx, 28, -6.5, 5.5, 2.6, -0.32, '#EDBFB4');
        ctx.save(); clipP(ctx, P('cow.head', AN.cow.parts[4][1]));
        oval(ctx, 13, -15, 11, 7.5, 0.35, '#7E6656'); oval(ctx, -17, 3, 6, 8, 0.2, '#7E6656');
        ctx.restore();
        cel(ctx, 'cow.muz', function (t) { ell(t, 0, 10.5, 16.5, 9.8, 0); }, { base: '#EDC6B8', dark: '#B9877A', light: '#FFFFFF' }, { lw: 2.2, s: 1.8, hl: false });
        oval(ctx, -6.5, 8.5, 2.2, 3, 0.2, '#A06A60'); oval(ctx, 6.5, 8.5, 2.2, 3, -0.2, '#A06A60');
        eye(ctx, -9, -4, 3.8); eye(ctx, 9, -4, 3.8);
        cheek(ctx, -17, 3, 3.4); cheek(ctx, 17, 3, 3.4);
        mouth(ctx, 0, 14.5, 4.2, o, '#8C5A52');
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
    pig: {
      c: { base: '#F2BDB6', dark: '#B9787A', light: '#FCE0DC' }, paw: 'hoof', hoof: '#C98E8E',
      parts: [
        ['earL', function (t) { rpoly(t, [[-7, -19], [-26, -21], [-21, -5]], [3, 4, 3]); }],
        ['earR', function (t) { rpoly(t, mirror([[-7, -19], [-26, -21], [-21, -5]]), [3, 4, 3]); }],
        ['head', function (t) { ell(t, 0, 0, 23.5, 20.5, 0); }]
      ],
      face: function (ctx, c, o) {
        ctx.fillStyle = rgba('#E59A9E', 0.8); ctx.beginPath(); rpoly(ctx, [[-11, -17.5], [-22.5, -19], [-19.5, -9.5]], 2); ctx.fill();
        ctx.beginPath(); rpoly(ctx, mirror([[-11, -17.5], [-22.5, -19], [-19.5, -9.5]]), 2); ctx.fill();
        eye(ctx, -10, -6, 3.7); eye(ctx, 10, -6, 3.7);
        cheek(ctx, -17, 4, 3.6); cheek(ctx, 17, 4, 3.6);
        cel(ctx, 'pig.snout', function (t) { ell(t, 0, 4.5, 10.5, 7.2, 0); }, { base: '#EFA9A6', dark: '#B06C6E', light: '#FCE0DC' }, { lw: 2.2, s: 1.4, hl: [-4, 1.5, 3, 1.4, -0.3] });
        oval(ctx, -3.6, 4.8, 1.8, 2.9, 0, '#9C5A5E'); oval(ctx, 3.6, 4.8, 1.8, 2.9, 0, '#9C5A5E');
        mouth(ctx, 0, 14, 4, o, '#9C5A5E');
      }
    },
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
    sheep: {
      c: { base: '#F6F1E8', dark: '#B4A899', light: '#FFFFFF' }, paw: 'hoof', hoof: '#6E625C',
      parts: [
        ['earL', function (t) { ell(t, -24, 1, 9, 4.6, 0.35); }, { base: '#CDBDB2', dark: '#7F6C62', light: '#EEE3DA' }],
        ['earR', function (t) { ell(t, 24, 1, 9, 4.6, -0.35); }, { base: '#CDBDB2', dark: '#7F6C62', light: '#EEE3DA' }],
        ['wool', function (t) { for (var i = 0; i < 9; i++) { var a = -Math.PI / 2 + i * TAU / 9; circ(t, Math.cos(a) * 15, -2 + Math.sin(a) * 14, 8.6); } circ(t, 0, -2, 16); }],
        ['face', function (t) { ell(t, 0, 4, 12.5, 14.5, 0); }, { base: '#CDBDB2', dark: '#7F6C62', light: '#EEE3DA' }]
      ],
      face: function (ctx, c, o) {
        [[-5, -9], [0, -11.5], [5, -9]].forEach(function (p) { dot(ctx, p[0], p[1], 5, c.base); });
        ctx.strokeStyle = rgba(c.dark, 0.7); ctx.lineWidth = 1.4; ctx.beginPath();
        ctx.arc(-5, -9, 5, Math.PI * 0.15, Math.PI * 0.85); ctx.moveTo(5 + 5 * Math.cos(Math.PI * 0.15), -9 + 5 * Math.sin(Math.PI * 0.15)); ctx.arc(5, -9, 5, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
        eye(ctx, -5.5, 2, 3.3); eye(ctx, 5.5, 2, 3.3);
        cheek(ctx, -9, 9, 2.6); cheek(ctx, 9, 9, 2.6);
        ctx.fillStyle = '#6E5A52'; ctx.beginPath(); rpoly(ctx, [[-2.6, 9.5], [2.6, 9.5], [0, 12]], 1); ctx.fill();
        mouth(ctx, 0, 13.5, 3.4, o, '#6E5A52');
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
    }
  };
  function animalOf(th) { return th && AN[th.animal] ? th.animal : 'cow'; }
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
      var pp = a.parts[i], main = pp[0] === 'head' || pp[0] === 'wool';
      cel(ctx, name + '.' + pp[0], pp[1], pp[2] || a.c, { lw: 2.2, s: main ? 3.6 : 2, under: pp[0] === 'wool' || pp[0] === 'comb' });
    }
    a.face(ctx, a.c, open);
  }
  var SHOULDER = function (t) { ell(t, 0, -37, 25, 11.5, 0); };
  var SHOULDER_SHEEP = function (t) { for (var i = 0; i < 6; i++) circ(t, -20 + i * 8, -40 + (i % 2) * 2.5, 7.5); ell(t, 0, -36, 25, 10, 0); };
  function shoulderOf(name) { return name === 'sheep' ? SHOULDER_SHEEP : SHOULDER; }
  function pawPath(kind, sd) {
    var x = sd * PAWX, y = PAWY, k = PAWK;
    if (kind === 'hoof') return function (t) { rrect(t, x - 8.5 * k, y - 7 * k, 17 * k, 14 * k, 6.5 * k); };
    if (kind === 'wing') return function (t) { ell(t, x, y - 1 * k, 12.5 * k, 7.5 * k, sd * 0.25); circ(t, x + sd * 7.5 * k, y + 4 * k, 4.4 * k); circ(t, x + sd * 0.8 * k, y + 5.6 * k, 4.4 * k); circ(t, x - sd * 6 * k, y + 5 * k, 4 * k); };
    if (kind === 'frog') return function (t) { ell(t, x, y, 10 * k, 6.6 * k, 0); circ(t, x - 6.2 * k, y + 4.4 * k, 3.2 * k); circ(t, x, y + 5.4 * k, 3.2 * k); circ(t, x + 6.2 * k, y + 4.4 * k, 3.2 * k); };
    return function (t) { ell(t, x, y, 10 * k, 7.5 * k, 0); };
  }
  function drawShoulders(ctx, name) {
    var a = AN[name], sb = shoulderOf(name), sp = P(name + '.sh', sb);
    ctx.strokeStyle = SLATE; ctx.lineWidth = 2 * B; ctx.lineJoin = 'round'; strokeP(ctx, sp); ctx.fillStyle = SLATE; fillP(ctx, sp);
    cel(ctx, name + '.sh', sb, a.c, { lw: 2, s: 2.6, hl: false, under: name === 'sheep' });
    if (name === 'cow') { ctx.save(); clipP(ctx, sp); oval(ctx, -15, -40, 8, 5, 0.3, '#7E6656'); ctx.restore(); }
  }
  function drawPaws(ctx, name) {
    var a = AN[name], kind = a.paw || 'paw', k = PAWK;
    [-1, 1].forEach(function (sd) {
      var b = pawPath(kind, sd), key = name + '.paw' + sd, p = P(key, b);
      ctx.strokeStyle = SLATE; ctx.lineWidth = 2 * B; ctx.lineJoin = 'round'; strokeP(ctx, p);
      ctx.fillStyle = SLATE; fillP(ctx, p);
      cel(ctx, key, b, a.c, { lw: 2, s: 1.6, hl: false, under: kind === 'frog' || kind === 'wing' });
      var x = sd * PAWX, y = PAWY;
      ctx.lineCap = 'round';
      if (kind === 'hoof') {
        ctx.save(); clipP(ctx, p); ctx.fillStyle = a.hoof || '#6E5B50'; ctx.fillRect(x - 10, y + 1.5 * k, 20, 8); ctx.restore();
        line(ctx, [x, y + 2 * k, x, y + 7 * k], rgba(a.c.dark, 0.9), 1.5);
        ctx.strokeStyle = lineOf(a.c); ctx.lineWidth = 2; strokeP(ctx, p);
      } else if (kind === 'wing') {
        ctx.strokeStyle = rgba(a.c.dark, 0.6); ctx.lineWidth = 1.3; ctx.beginPath();
        ctx.moveTo(x - sd * 6, y - 1); ctx.quadraticCurveTo(x, y + 2, x + sd * 6, y - 0.5); ctx.stroke();
      } else if (kind === 'paw') {
        line(ctx, [x - 2.8, y + 2, x - 2.8, y + 5.8], rgba(a.c.dark, 0.85), 1.4);
        line(ctx, [x + 2.8, y + 2, x + 2.8, y + 5.8], rgba(a.c.dark, 0.85), 1.4);
        if (a.pawC) dot(ctx, x, y - 1.4, 2.3, a.pawC);
      }
    });
  }
  function songLines(ctx, s) {
    if (s < 0.05) return;
    ctx.save(); ctx.globalAlpha *= clamp01(s * 1.5); ctx.lineCap = 'round';
    [[11, 1], [17.5, 0.8]].forEach(function (q) {
      var r = q[0], cx = 30, cy = HY - 12;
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
    col: function () { return CREAM_POT; },
    box: function (th) {
      var name = animalOf(th), hb = headBoxU(name), pb = potBox('small'), pad = B * HS;
      var w = Math.max(pb.w, 2 * Math.max(-(hb.x * HS - pad), (hb.x + hb.w) * HS + pad), 2 * (PAWX + 13 * PAWK + B));
      var h = Math.max(pb.h, -(HY + hb.y * HS - pad));
      return { w: Math.min(100, w), h: Math.min(100, h), cy: -Math.min(100, h) / 2 };
    },
    sil: function (ctx, th) {     // the animal's extra silhouette (head parts + paws), stroked by the rims
      var name = animalOf(th), a = AN[name], lw = ctx.lineWidth;
      ctx.lineWidth = lw + 2 * B;
      strokeP(ctx, P(name + '.sh', shoulderOf(name)));
      [-1, 1].forEach(function (sd) { strokeP(ctx, P(name + '.paw' + sd, pawPath(a.paw || 'paw', sd))); });
      ctx.save(); ctx.translate(0, HY); ctx.scale(HS, HS); ctx.lineWidth = (lw + 2 * B * HS) / HS;
      for (var i = 0; i < a.parts.length; i++) strokeP(ctx, P(name + '.' + a.parts[i][0], a.parts[i][1]));
      ctx.restore();
      ctx.lineWidth = lw;
    },
    draw: function (ctx, th, o) {
      var name = animalOf(th), open = clamp01(o.sing), S = scheme(null, 'cream'), lm = lidMove(o);
      lugs(ctx, 'small', S);
      inside(ctx, 'small', S);
      // a strike makes the friend bob up a little (the lid-jump phase, half as high)
      var bob = 0.35 * lm.lift + 1.5 * open;
      ctx.save(); ctx.translate(0, -bob * 0.6); drawShoulders(ctx, name); ctx.restore();
      ctx.save(); ctx.translate(0, HY - bob); ctx.rotate(lm.tilt * 0.4); ctx.scale(HS, HS); drawHead(ctx, name, open); ctx.restore();
      potBody(ctx, 'small', S);
      drawPaws(ctx, name);
      songLines(ctx, open);
    }
  };

  var K = { drum: DRUM, shape: SHAPED, big: BIG, dots: DOTS, animal: ANIMAL, glyph: GLYPH };
  function kindOf(th) { return K[th && th.kind] || DRUM; }
  function boxU(th) {           // design-unit box {w, h, cy}
    var Kd = kindOf(th);
    if (Kd.box) return Kd.box(th);
    var b = potBox(Kd.g);
    return { w: Math.min(100, b.w), h: Math.min(100, b.h), cy: -Math.min(100, b.h) / 2 };
  }

  // ================================================================= PUBLIC: pots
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
    var b = boxU(thing), c = Kd.col(thing), s = size / 100 * pop, g = PG[Kd.g];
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
    // rims behind the pot: gold glow, a thin light edge (reads on the warm wall), white strike flash
    var rim = function (col, w) {
      ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = w;
      potSil(ctx, Kd.g, o, Kd.sil ? function (x) { Kd.sil(x, thing); } : null);
      ctx.restore();
    };
    if (glow > 0.01) rim('rgba(255,236,160,' + (0.9 * glow).toFixed(3) + ')', 8 + 6 * glow);
    rim('rgba(255,255,255,0.6)', LW + 2.6);
    if (ring > 0.01) rim('rgba(255,255,255,' + (0.9 * ring).toFixed(3) + ')', 5 + 8 * ring);
    FLASH = ring;
    try { Kd.draw(ctx, thing, o); } finally { FLASH = 0; }
    // sound rings rising over the lid: )) (( arcs on both sides, expanding and fading + a sparkle
    if (ring > 0.01) {
      var ac = c === CREAM_POT || c === STEEL ? GOLD : c, H = Kd === ANIMAL ? 40 : g.R + 4, ty = Kd === ANIMAL ? HY - 8 : g.top - (g.lid ? g.lidH : 4);
      for (var k = 0; k < 3; k++) {
        var f = (1 - ring) * 0.9 + k * 0.22, a = ring * (1 - k * 0.26);
        if (a < 0.03) continue;
        var rx = H * (0.86 + 0.34 * f), ry = rx * 0.55, yy = ty - 2 - f * 14, span = 0.5 - k * 0.07;
        for (var side = 0; side < 2; side++) {
          var a0 = side ? -span : Math.PI - span, a1 = side ? span : Math.PI + span;
          ctx.strokeStyle = rgba(ac.base, a * 0.85); ctx.lineWidth = 5.4;
          ctx.beginPath(); ctx.ellipse(0, yy, rx, ry, 0, a0, a1); ctx.stroke();
          ctx.strokeStyle = 'rgba(255,255,255,' + (a * 0.95).toFixed(3) + ')'; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.ellipse(0, yy, rx, ry, 0, a0, a1); ctx.stroke();
        }
      }
      sparkle(ctx, H * 0.62, ty - 8 - 10 * (1 - ring), 4 + 5 * ring, 'rgba(255,255,255,' + (0.95 * ring).toFixed(3) + ')');
    }
    ctx.restore();
  }

  // ================================================================= WALL SHELF + QUILTED POT HOLDER (was the cushion; same API)
  // Designed for w = 100 units; origin = the pot holder's TOP centre. Holder band 0..HT (half width HW), plank top PT .. PT + PK
  // (half width 50), iron brackets under it at ±BX down to BB. The world sinks padY by cushionDip(w, dent) on a strike: the
  // brackets and the plank ends stay where they are on the wall (drawn at −dip), the plank's middle bends down by 60 % of the
  // dip and the holder squishes by the remaining 40 %, so the holder top stays at the origin (where the pot sits).
  var SH = { HW: 40, HT: 7.5, PT: 7.5, PK: 6.5, PW: 50, BX: 29, BB: 27 };
  function dentCfg() {
    var C = KB.CONFIG || {};
    var k = 100 / num(C.cushionK, 1.25) * num(C.cushionHK, 0.32) * num(C.dentPx, 0.2);
    return { k: isFinite(k) && k > 0 ? k : 5.12, up: num(C.dentUpK, 0.5) };
  }
  function dipU(dent) {
    dent = Math.max(-1, Math.min(1, num(dent, 0)));
    var d = dentCfg();
    return dent >= 0 ? d.k * dent : d.k * d.up * dent;
  }
  /** px the pad (holder top) sinks for that dent = the world's padY sink (≈ 0.05 w at dent 1); negative dent → it rides up */
  function cushionDip(w, dent) { return num(w, 140) / 100 * dipU(dent); }

  function bracket(ctx, sd, y0) {   // a curly wrought-iron bracket under the plank (y0 = rest offset)
    var x = sd * SH.BX, top = SH.PT + SH.PK + y0, bot = SH.BB + y0;
    var path = function (t) {
      t.moveTo(x, top); t.lineTo(x, bot - 2);                                                   // the wall strip
      t.moveTo(x, bot - 2); t.quadraticCurveTo(x + sd * 15, bot - 3, x + sd * 16, top + 0.5);   // the brace
      t.moveTo(x + sd * 2.5, bot - 2.5); t.bezierCurveTo(x + sd * 8, bot - 8, x + sd * 4, top + 3.5, x + sd * 9, top + 2.5);   // inner curl
      t.moveTo(x + sd * 9.4, top + 6.2); t.arc(x + sd * 7.2, top + 6.2, 2.2, 0, TAU);          // a little scroll
    };
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(80,55,30,0.16)'; ctx.lineWidth = 4.2; ctx.save(); ctx.translate(1.6, 2.2); ctx.beginPath(); path(ctx); ctx.stroke(); ctx.restore();   // wall shadow
    ctx.strokeStyle = IRON.line; ctx.lineWidth = 3.8; ctx.beginPath(); path(ctx); ctx.stroke();
    ctx.strokeStyle = IRON.base; ctx.lineWidth = 2.2; ctx.beginPath(); path(ctx); ctx.stroke();
    ctx.strokeStyle = rgba(IRON.light, 0.9); ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(x - sd * 0.5, top + 1); ctx.lineTo(x - sd * 0.5, bot - 4); ctx.stroke();
    // a curl at the foot + a screw
    ctx.strokeStyle = IRON.line; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x - sd * 2.2, bot - 0.6, 2.4, sd > 0 ? -0.4 : Math.PI + 0.4, sd > 0 ? Math.PI * 1.2 : -Math.PI * 0.2, sd < 0); ctx.stroke();
    dot(ctx, x, top + 4, 1.3, '#B8BCC6');
  }
  function plankPath(y0, bend) {   // a band whose middle sags by `bend`; ends rounded
    var L = -SH.PW, Rr = SH.PW, t0 = SH.PT + y0, t1 = t0 + SH.PK, r = 2.4;
    return function (t) {
      t.moveTo(L + r, t0); t.quadraticCurveTo(0, t0 + 2 * bend, Rr - r, t0);
      t.quadraticCurveTo(Rr, t0, Rr, t0 + r); t.lineTo(Rr, t1 - r); t.quadraticCurveTo(Rr, t1, Rr - r, t1);
      t.quadraticCurveTo(0, t1 + 2 * bend, L + r, t1);
      t.quadraticCurveTo(L, t1, L, t1 - r); t.lineTo(L, t0 + r); t.quadraticCurveTo(L, t0, L + r, t0); t.closePath();
    };
  }
  function holderPath(hw, ht) {   // a puffy quilted pad: scalloped top, rounded ends
    return function (t) {
      var n = 8, seg = 2 * hw / n;
      t.moveTo(-hw, ht - 2.2); t.lineTo(-hw, 1.6); t.quadraticCurveTo(-hw, -0.6, -hw + 2, -0.6);
      for (var i = 0; i < n; i++) { var xa = -hw + 2 + i * (2 * hw - 4) / n, xb = xa + (2 * hw - 4) / n; t.quadraticCurveTo((xa + xb) / 2, -1.8, xb, -0.6); }
      t.quadraticCurveTo(hw, -0.6, hw, 1.6); t.lineTo(hw, ht - 2.2); t.quadraticCurveTo(hw, ht, hw - 2.2, ht);
      t.lineTo(-hw + 2.2, ht); t.quadraticCurveTo(-hw, ht, -hw, ht - 2.2); t.closePath();
      void seg;
    };
  }
  function flourPuff(ctx, rip, base) {
    if (rip < 0.02) return;
    var p = 1 - rip, a = Math.min(1, rip * 1.6);
    var P5 = [[-1, 0.0, 1], [1, 0.1, 1], [-1, 0.5, 0.75], [1, 0.55, 0.8], [0, 0.3, 0.65]];
    P5.forEach(function (q, i) {
      var sd = q[0], x = sd ? sd * (SH.HW - 4 + 34 * p * (1 - q[1] * 0.4)) : 10 * Math.sin(i + p * 3), y = base - 1 - 9 * p * (0.6 + q[1]) - (sd ? 0 : 6 + 10 * p);
      var r = (6.5 + 6 * p) * q[2], al = a * (sd ? 0.9 : 0.6) * (1 - 0.25 * q[1]);
      ctx.fillStyle = rgba(FLOUR.edge, 0.7 * al); ctx.beginPath(); circ(ctx, x + 0.6, y + 0.9, r); ctx.fill();
      ctx.fillStyle = rgba(FLOUR.base, al); ctx.beginPath(); circ(ctx, x, y, r); circ(ctx, x + sd * r * 0.7 + r * 0.3, y + r * 0.25, r * 0.72); circ(ctx, x - sd * r * 0.55, y + r * 0.3, r * 0.6); ctx.fill();
      dot(ctx, x - r * 0.3, y - r * 0.35, r * 0.25, 'rgba(255,255,255,' + (0.9 * al).toFixed(3) + ')');
    });
    // a few fine flour specks
    for (var j = 0; j < 6; j++) {
      var sd2 = j % 2 ? 1 : -1, xx = sd2 * (SH.HW + 6 + 40 * p * (0.5 + (j % 3) * 0.25)), yy = base - 4 - 16 * p * (0.4 + (j % 3) * 0.3);
      dot(ctx, xx, yy, 1.2, rgba('#FFFFFF', a * 0.9));
    }
  }
  function drawShelf(ctx, o) {
    var dent = Math.max(-1, Math.min(1, num(o.dent, 0))), D = dipU(dent), t = num(o.t, 0), wind = clamp01(o.wind), rip = clamp01(o.rip);
    var y0 = -D, bend = 0.6 * D, ht = SH.HT - 0.4 * D, hw = SH.HW + 0.6 * (SH.HT - ht);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // soft wall shadow under the plank
    oval(ctx, 1.5, SH.PT + SH.PK + y0 + 3.5, SH.PW - 2, 4.5, 0, 'rgba(110,75,40,0.14)');
    bracket(ctx, -1, y0); bracket(ctx, 1, y0);
    // the plank: front face oak with grain; a lighter top edge
    var pk = plankPath(y0, bend);
    cel(ctx, 'shelf.plank.' + D.toFixed(2), pk, OAK, {
      s: -1.4, lw: 2.8, hl: false, shade: mix(OAK.base, OAK.dark, 0.3),
      inner: function (x) {
        x.strokeStyle = rgba(OAK.dark, 0.35); x.lineWidth = 0.9; x.beginPath();
        [[-46, -12, 2.6], [-6, 30, 4.2], [18, 44, 2.4]].forEach(function (q) {
          x.moveTo(q[0], SH.PT + y0 + q[2] + bend * 0.7); x.bezierCurveTo(q[0] + 8, SH.PT + y0 + q[2] - 1.2 + bend, q[1] - 8, SH.PT + y0 + q[2] + 1.2 + bend, q[1], SH.PT + y0 + q[2] + bend * 0.7);
        });
        x.stroke();
        oval(x, -24, SH.PT + y0 + 3.4 + bend * 0.8, 2.2, 1.1, 0, rgba(OAK.dark, 0.45));
        x.strokeStyle = rgba(OAK.light, 0.95); x.lineWidth = 1.6; x.beginPath(); x.moveTo(-SH.PW + 2, SH.PT + y0 + 1.1); x.quadraticCurveTo(0, SH.PT + y0 + 1.1 + 2 * bend, SH.PW - 2, SH.PT + y0 + 1.1); x.stroke();
      }
    });
    // the pot holder: a soft contact shadow, the quilted pad, piping, diamond stitches, a hanging loop
    var hp = holderPath(hw, ht), hk = 'shelf.holder.' + ht.toFixed(2);
    cel(ctx, hk, hp, QUILT, {
      s: 1.4, lw: 2.6, line: QUILT.line, hl: false,
      inner: function (x) {
        x.strokeStyle = rgba(QUILT.stitch, 0.85); x.lineWidth = 0.9; if (x.setLineDash) x.setLineDash([1.6, 1.4]);
        x.beginPath();
        for (var i = -5; i <= 5; i++) { var cx0 = i * 8.4; x.moveTo(cx0 - ht * 0.6, 0); x.lineTo(cx0 + ht * 0.6, ht); x.moveTo(cx0 + ht * 0.6, 0); x.lineTo(cx0 - ht * 0.6, ht); }
        x.stroke(); if (x.setLineDash) x.setLineDash([]);
        x.fillStyle = 'rgba(255,255,255,0.55)'; x.fillRect(-hw, -1, 2 * hw, 1.6);
      }
    });
    ctx.strokeStyle = QUILT.piping; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-hw + 1.5, ht - 1.2); ctx.lineTo(hw - 1.5, ht - 1.2); ctx.stroke();
    oval(ctx, 0, -0.4, 28, 1.6, 0, 'rgba(90,60,30,0.22)');
    // the hanging loop on the right corner (swings with the draught)
    var sw = 0.18 * Math.sin(t * 2.1) * (0.3 + wind) + 0.12;
    ctx.save(); ctx.translate(hw - 3, ht - 0.5); ctx.rotate(-sw);
    ctx.strokeStyle = QUILT.line; ctx.lineWidth = 2.4; ctx.beginPath(); ell(ctx, 0, 4.4, 2.4, 4.2, 0); ctx.stroke();
    ctx.strokeStyle = QUILT.piping; ctx.lineWidth = 1.2; ctx.beginPath(); ell(ctx, 0, 4.4, 2.4, 4.2, 0); ctx.stroke();
    ctx.restore();
    flourPuff(ctx, rip, 0);
  }
  function drawCushion(ctx, x, y, w, opt) {
    if (!ctx) return;
    var o = opt || {}, W = num(w, 140); if (!(W > 0)) return;
    var pop = o.pop == null ? 1 : Math.max(0, Math.min(1.5, num(o.pop, 1))), al = o.alpha == null ? 1 : clamp01(o.alpha);
    if (pop <= 0.001 || al <= 0.001) return;
    var s = W / 100, D = dipU(o.dent), py = SH.PT + SH.PK / 2 - D;   // pop grows / shrinks about the plank's wall centre
    ctx.save(); ctx.translate(num(x, 0), num(y, 0)); ctx.scale(s, s); ctx.globalAlpha *= al * Math.min(1, pop * 2.5);
    if (pop !== 1) { ctx.translate(0, py); ctx.scale(pop, pop); ctx.translate(0, -py); }
    drawShelf(ctx, o);
    ctx.restore();
  }

  // ================================================================= GARLAND: cookie fairy lights between two copper hooks
  var LANTERN_R = 22;
  function lanternRadius() { return LANTERN_R; }
  function copperHook(ctx, x, y, sd, wob) {   // a copper wall plate with a J-hook; the cord hangs at (x, y)
    ctx.save(); ctx.translate(x, y); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    oval(ctx, 1.5, -13, 9, 9, 0, 'rgba(110,75,40,0.16)');
    cel(ctx, 'hook.plate', function (t) { circ(t, 0, -15, 8); }, COPPER, { s: 1.6, lw: 2.4, hl: [-2.6, -18, 2.6, 1.6, -0.5] });
    dot(ctx, 0, -15, 1.8, COPPER.dark); dot(ctx, -0.5, -15.5, 0.7, COPPER.light);
    var hk = function (t) { t.moveTo(0, -15); t.lineTo(0, -4); t.quadraticCurveTo(0, 2.5, sd * 4.5, 1.5); t.quadraticCurveTo(sd * 8, 0, sd * 7, -4.5); };
    ctx.strokeStyle = COPPER.line; ctx.lineWidth = 4.4; ctx.beginPath(); hk(ctx); ctx.stroke();
    ctx.strokeStyle = COPPER.base; ctx.lineWidth = 2.4; ctx.beginPath(); hk(ctx); ctx.stroke();
    ctx.strokeStyle = rgba(COPPER.light, 0.9); ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(-0.6, -12); ctx.lineTo(-0.6, -5); ctx.stroke();
    sparkle(ctx, 5, -21, 2.4 + 0.8 * Math.sin(wob), 'rgba(255,255,255,0.85)');
    ctx.restore();
  }
  function cookieEdge(t, R) {   // a scalloped round sugar cookie
    var n = 12;
    t.moveTo(R, 0);
    for (var i = 1; i <= n; i++) { var a = i * TAU / n, am = a - Math.PI / n; t.quadraticCurveTo(Math.cos(am) * R * 1.12, Math.sin(am) * R * 1.12, Math.cos(a) * R, Math.sin(a) * R); }
    t.closePath();
  }
  function drawLantern(ctx, L, R, extraSwing, dx, dy) {
    var lit = clamp01(L.lit), flash = clamp01(L.flash), c = L.color ? (pal(L.color) || null) : null;
    var tone = c ? c.light : BULB_GOLD, deep = c ? c.base : GOLD.base;
    ctx.save(); ctx.translate(num(L.x, 0) + dx, num(L.y, 0) + dy);
    if (lit > 0.01 || flash > 0.01) {   // the halo
      var gR = R * (3 + 1.3 * flash), gc = mix(tone, '#FFF6D0', 0.25), g = ctx.createRadialGradient(0, R * 0.12, R * 0.25, 0, R * 0.12, gR);
      g.addColorStop(0, rgba(gc, Math.min(1, 0.75 * lit + 0.4 * flash)));
      g.addColorStop(0.45, rgba(gc, 0.28 * lit + 0.2 * flash));
      g.addColorStop(1, rgba(gc, 0));
      ctx.fillStyle = g; ctx.beginPath(); circ(ctx, 0, 0, gR); ctx.fill();
    }
    ctx.translate(0, -R); ctx.rotate(num(L.swing, 0) + extraSwing); ctx.translate(0, R);
    // a little cream loop tied to the cord at the top
    ctx.strokeStyle = SKIN.line; ctx.lineWidth = 2.6; ctx.beginPath(); circ(ctx, 0, -R - 1, 3); ctx.stroke();
    ctx.strokeStyle = '#F3E6CF'; ctx.lineWidth = 1.2; ctx.beginPath(); circ(ctx, 0, -R - 1, 3); ctx.stroke();
    // the sugar cookie (scalloped biscuit with a pale icing ring + sprinkles)
    var ck = function (t) { cookieEdge(t, R * 0.9); };
    cel(ctx, 'light.cookie.' + R, ck, BISCUIT, { s: R * 0.08, lw: 2.6, line: BISCUIT.dark, hl: false });
    ctx.strokeStyle = 'rgba(255,248,232,0.97)'; ctx.lineWidth = R * 0.16; ctx.beginPath(); circ(ctx, 0, 0, R * 0.7); ctx.stroke();   // icing ring
    ctx.strokeStyle = 'rgba(200,150,100,0.45)'; ctx.lineWidth = Math.max(1, R * 0.03); ctx.beginPath(); circ(ctx, 0, 0, R * 0.79); ctx.stroke();
    [[0.2, '#F7A0A0'], [1.3, '#A6CCF5'], [2.4, '#FFEB9C'], [3.5, '#A8E6B8'], [4.6, '#FFCCE2'], [5.6, '#FFFFFF']].forEach(function (q) {
      var a = q[0], x = Math.cos(a) * R * 0.68, y = Math.sin(a) * R * 0.68;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a + 0.9); ctx.fillStyle = q[1]; ctx.beginPath(); rrect(ctx, -R * 0.12, -R * 0.045, R * 0.24, R * 0.09, R * 0.045); ctx.fill(); ctx.restore();   // sprinkles big enough to read on a phone
    });
    // the glass bulb dome in the middle (+ a cream collar on top)
    var br = R * 0.56, bulb = function (t) { circ(t, 0, R * 0.06, br); };
    if (lit > 0.01) {
      var bg = ctx.createRadialGradient(-br * 0.25, -br * 0.15, 1, 0, R * 0.06, br);
      bg.addColorStop(0, mix('#FFFFFF', tone, 0.25 + 0.2 * (1 - lit))); bg.addColorStop(0.65, mix('#F7F3EA', tone, lit)); bg.addColorStop(1, mix('#E9E2D4', deep, 0.45 * lit));
      ctx.fillStyle = bg;
    } else ctx.fillStyle = 'rgba(246,242,234,0.95)';
    ctx.beginPath(); bulb(ctx); ctx.fill();
    ctx.strokeStyle = lit > 0.01 ? mix('#B8A890', c ? lineOf(c) : GOLD.dark, lit) : '#B8A890'; ctx.lineWidth = 1.8; ctx.beginPath(); bulb(ctx); ctx.stroke();
    // filament
    ctx.strokeStyle = lit > 0.01 ? 'rgba(255,255,255,0.95)' : 'rgba(170,150,120,0.7)'; ctx.lineWidth = 1.1; ctx.beginPath();
    ctx.moveTo(-br * 0.35, -br * 0.1); ctx.quadraticCurveTo(-br * 0.17, br * 0.35, 0, -br * 0.05); ctx.quadraticCurveTo(br * 0.17, br * 0.35, br * 0.35, -br * 0.1); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ell(ctx, -br * 0.4, -br * 0.3, br * 0.2, br * 0.12, -0.7); ctx.fill();
    ctx.fillStyle = '#F3E6CF'; ctx.strokeStyle = SKIN.line; ctx.lineWidth = 1.2; ctx.beginPath(); rrect(ctx, -br * 0.42, -br * 1.05, br * 0.84, br * 0.42, br * 0.12); ctx.fill(); ctx.stroke();
    if (flash > 0.01) {
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * flash).toFixed(3) + ')'; ctx.lineWidth = 3; ctx.beginPath(); circ(ctx, 0, 0, R * 1.08); ctx.stroke();
      sparkle(ctx, R * 0.85, -R * 0.75, 4 + 6 * flash, 'rgba(255,255,255,' + flash.toFixed(3) + ')');
      sparkle(ctx, -R * 0.95, R * 0.55, 2 + 4 * flash, 'rgba(255,255,255,' + (0.8 * flash).toFixed(3) + ')');
    }
    ctx.restore();
  }
  function drawGarland(ctx, garland, lanterns, opt) {
    if (!ctx || !garland) return;
    var o = opt || {}, g = garland, sag = num(g.sag, 22), x0 = num(g.x0, 0), x1 = num(g.x1, 0), gy = num(g.y, 0), mx = (x0 + x1) / 2;
    var R = num(o.r, LANTERN_R), t = num(o.t, 0), wind = clamp01(o.wind);
    // wind: the cord's middle drifts sideways / bellies a little; lights ride it and flutter
    var cdx = wind * 10 * Math.sin(t * 0.9), cdy = wind * 3.5 * Math.sin(t * 1.3 + 0.6) + wind * 2;
    ctx.save(); ctx.lineCap = 'round';
    var str = function (x) { x.moveTo(x0, gy); x.quadraticCurveTo(mx + cdx, gy + 2 * sag + 2 * cdy, x1, gy); };
    ctx.strokeStyle = 'rgba(110,75,40,0.12)'; ctx.lineWidth = 3; ctx.save(); ctx.translate(1.5, 3); ctx.beginPath(); str(ctx); ctx.stroke(); ctx.restore();
    ctx.strokeStyle = SKIN.line; ctx.lineWidth = 3.4; ctx.beginPath(); str(ctx); ctx.stroke();
    ctx.strokeStyle = '#F3E6CF'; ctx.lineWidth = 1.6; ctx.beginPath(); str(ctx); ctx.stroke();
    // twist marks along the cord
    ctx.strokeStyle = 'rgba(184,155,114,0.7)'; ctx.lineWidth = 0.9; ctx.beginPath();
    for (var b = 1; b < 30; b++) {
      var u = b / 30, bx = (1 - u) * (1 - u) * x0 + 2 * u * (1 - u) * (mx + cdx) + u * u * x1, by = (1 - u) * (1 - u) * gy + 2 * u * (1 - u) * (gy + 2 * sag + 2 * cdy) + u * u * gy;
      ctx.moveTo(bx - 1.2, by - 1.2); ctx.lineTo(bx + 1.2, by + 1.2);
    }
    ctx.stroke();
    copperHook(ctx, x0, gy, -1, t * 1.4); copperHook(ctx, x1, gy, 1, t * 1.4 + 2);
    var Ls = lanterns || [], span = x1 - x0 || 1;
    for (var i = 0; i < Ls.length; i++) {
      var L = Ls[i]; if (!L) continue;
      var uu = Math.max(0, Math.min(1, (num(L.x, 0) - x0) / span)), k = 2 * uu * (1 - uu);
      drawLantern(ctx, L, R, wind * 0.07 * Math.sin(t * 2.6 + i * 1.3), k * cdx, k * 2 * cdy);
    }
    ctx.restore();
  }

  // ================================================================= CYMBAL → copper frying pan on a wooden utensil stand
  var CYM_H = 140;
  var PAN = { hx: 17, hy: -116, len: 30, r: 33 };   // hook point, handle length, pan radius (pan centre = hook + len + r − 4)
  function drawPan(ctx, ring, t) {
    var cy = PAN.len + PAN.r - 4;
    // handle (copper, riveted) with a hanging hole at the top
    var hd = function (q) { rrect(q, -4.6, -1, 9.2, PAN.len + 4, 4.6); };
    cel(ctx, 'pan.handle', hd, COPPER, { s: 1.4, lw: 2.8, hl: [-1.8, 12, 1.2, 9, 0] });
    dot(ctx, 0, 4.2, 2.3, '#6A3A20'); dot(ctx, 0.4, 4.6, 1.1, '#3A2014');
    dot(ctx, -2.2, PAN.len - 3, 1.2, COPPER.light); dot(ctx, 2.2, PAN.len - 3, 1.2, COPPER.light);
    // the pan: copper rim + dark iron cooking surface
    cel(ctx, 'pan.rim', function (q) { circ(q, 0, cy, PAN.r); }, COPPER, { s: 2.4, lw: 3.2, hl: [-PAN.r * 0.5, cy - PAN.r * 0.55, 5, 2.4, -0.7] });
    var inner = function (q) { circ(q, 0, cy, PAN.r - 6); };
    ctx.fillStyle = IRON_PAN; fillP(ctx, inner);
    ctx.save(); clipP(ctx, inner);
    ctx.fillStyle = '#5C5C66'; ctx.beginPath(); circ(ctx, -3, cy - 3, PAN.r - 8); ctx.fill();
    ctx.fillStyle = IRON_PAN; ctx.beginPath(); circ(ctx, 2, cy + 2, PAN.r - 10); ctx.fill();
    var sh = 0.5 + 0.5 * Math.sin(t * 2.3) + ring;
    ctx.strokeStyle = 'rgba(255,255,255,' + Math.min(0.9, 0.28 + 0.25 * sh).toFixed(3) + ')'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, cy, PAN.r - 12, Math.PI * 1.05, Math.PI * 1.45); ctx.stroke();
    ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(0, cy, PAN.r - 15, Math.PI * 1.15, Math.PI * 1.3); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = '#2E2E34'; ctx.lineWidth = 1.8; strokeP(ctx, inner);
    ctx.strokeStyle = rgba(COPPER.light, 0.9); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(0, cy, PAN.r - 2.6, Math.PI * 0.95, Math.PI * 1.5); ctx.stroke();
    if (ring > 0.01) {   // the crash shimmer: copper-gold rings + sparkles
      for (var k = 0; k < 3; k++) {
        var f = (1 - ring) * 0.9 + k * 0.25, a = ring * (1 - k * 0.28), rr = PAN.r + 6 + f * 26;
        if (a < 0.03) continue;
        ctx.strokeStyle = rgba(COPPER.light, a * 0.9); ctx.lineWidth = 5; ctx.beginPath(); circ(ctx, 0, cy, rr); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,' + (a * 0.9).toFixed(3) + ')'; ctx.lineWidth = 2; ctx.beginPath(); circ(ctx, 0, cy, rr); ctx.stroke();
      }
      sparkle(ctx, -PAN.r * 0.7, cy - PAN.r * 0.75, 4 + 6 * ring, 'rgba(255,255,255,' + ring.toFixed(3) + ')');
      sparkle(ctx, PAN.r * 0.85, cy + PAN.r * 0.2, 3 + 5 * ring, 'rgba(255,255,255,' + (0.9 * ring).toFixed(3) + ')');
    }
  }
  function drawCymbal(ctx, cym, opt) {
    if (!ctx || !cym) return;
    var o = opt || {}, s = cym.s != null ? num(cym.s, 1) : (cym.h ? num(cym.h, CYM_H) / CYM_H : 1);
    if (!(s > 0)) return;
    var tilt = num(o.tilt, 0), ring = clamp01(o.ring), t = num(o.t, 0);
    ctx.save(); ctx.translate(num(cym.x, 0), num(cym.y, 0)); ctx.scale(s, s); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    oval(ctx, 0, -1, 46, 4.5, 0, 'rgba(90,60,30,0.2)');
    // base block, post with a ball finial, top arm, a peg with a little wooden spoon
    cel(ctx, 'stand.base', function (q) { rrect(q, -40, -13, 80, 13, 5); }, WOOD, { s: 1.8, lw: 2.8, hl: [-24, -9.5, 9, 1.6, 0],
      inner: function (x) { x.strokeStyle = rgba(WOOD.dark, 0.3); x.lineWidth = 0.9; x.beginPath(); x.moveTo(-34, -6); x.bezierCurveTo(-18, -8, -4, -4, 10, -6.5); x.moveTo(16, -4); x.lineTo(34, -5.5); x.stroke(); } });
    cel(ctx, 'stand.post', function (q) { rrect(q, -31, -134, 9, 123, 4); }, WOOD, { s: 1.6, lw: 2.6, hl: [-28.5, -100, 1.1, 22, 0] });
    cel(ctx, 'stand.arm', function (q) { rrect(q, -32, -133, 58, 8, 4); }, WOOD, { s: 1.2, lw: 2.6, hl: [-10, -130.5, 12, 1.1, 0] });
    cel(ctx, 'stand.ball', function (q) { circ(q, -26.5, -136, 6.5); }, WOOD, { s: 1.4, lw: 2.6, hl: [-28.5, -138.5, 2, 1.4, -0.5] });
    cel(ctx, 'stand.ball2', function (q) { circ(q, 27, -129, 4.4); }, WOOD, { s: 1, lw: 2.4, hl: [26, -130.5, 1.3, 0.9, -0.5] });
    line(ctx, [-31, -96, -39, -98], WOOD.line, 4.6); line(ctx, [-31, -96, -39, -98], WOOD.base, 2.4);
    ctx.save(); ctx.translate(-40.5, -97); ctx.rotate(0.05 + 0.03 * Math.sin(t * 1.7));
    cel(ctx, 'stand.spoon', function (q) { rrect(q, -1.8, 0, 3.6, 26, 1.8); ell(q, 0, 31, 4.6, 7, 0); }, WOOD, { s: 0.8, lw: 2, hl: false, under: true });
    oval(ctx, -0.8, 30, 1.8, 3.6, 0, rgba(WOOD.dark, 0.35));
    ctx.restore();
    // the S-hook and the swinging pan
    var hk = function (q) { q.moveTo(PAN.hx, -125); q.quadraticCurveTo(PAN.hx + 4.5, -122, PAN.hx + 1.5, -119.5); q.quadraticCurveTo(PAN.hx - 3, -117.5, PAN.hx, PAN.hy); };
    ctx.strokeStyle = COPPER.line; ctx.lineWidth = 3.4; ctx.beginPath(); hk(ctx); ctx.stroke();
    ctx.strokeStyle = COPPER.light; ctx.lineWidth = 1.5; ctx.beginPath(); hk(ctx); ctx.stroke();
    ctx.save(); ctx.translate(PAN.hx, PAN.hy); ctx.rotate(tilt);
    drawPan(ctx, ring, t);
    ctx.restore();
    ctx.restore();
  }

  // ================================================================= RECIPE CARD (beat mode)
  function cardDots(n) {
    var out = [], i, one = n <= 3, top = one ? n : Math.ceil(n / 2), sp = one ? 23 : Math.min(21, 84 / top), r = one ? 8.8 : Math.min(7.6, sp * 0.36);
    for (i = 0; i < n; i++) {
      var row = one ? 0 : (i < top ? 0 : 1), inRow = row ? n - top : top, col = row ? i - top : i;
      out.push([(col - (inRow - 1) / 2) * sp, one ? 26 : 18 + row * Math.max(15, 2 * r + 3), r]);
    }
    return out;
  }
  function peg(ctx, y) {   // a tiny wooden clothes-peg clipping the card at the top centre
    ctx.save(); ctx.translate(0, y);
    cel(ctx, 'card.peg', function (q) { rrect(q, -5.5, -14, 11, 26, 3.5); }, WOOD, { s: 1.2, lw: 2.2, hl: [-2.6, -6, 1.2, 5, 0] });
    line(ctx, [0, -12, 0, 10], rgba(WOOD.dark, 0.8), 1.2);
    ctx.fillStyle = '#C9CDD6'; ctx.strokeStyle = '#7E8496'; ctx.lineWidth = 1.1; ctx.beginPath(); rrect(ctx, -6.5, -3, 13, 4.2, 1.6); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  function cardFace(ctx, n, lit, flash) {
    var w = n <= 3 ? 82 : 98, h = 100, txt = String(n);
    ctx.lineJoin = 'round';
    ctx.fillStyle = 'rgba(110,75,40,0.18)'; ctx.beginPath(); rrect(ctx, -w / 2 + 2.5, -h / 2 + 4, w, h, 9); ctx.fill();
    if (flash > 0.01) { ctx.strokeStyle = 'rgba(255,226,120,' + (0.85 * flash).toFixed(3) + ')'; ctx.lineWidth = 6 + 10 * flash; ctx.beginPath(); rrect(ctx, -w / 2, -h / 2, w, h, 9); ctx.stroke(); }
    var card = function (q) { rrect(q, -w / 2, -h / 2, w, h, 9); };
    cel(ctx, 'card.' + w, card, PAPER, {
      s: -2.4, shade: '#F1E4CA', lw: 3, hl: false, line: PAPER.line,
      inner: function (x) {   // the red-checked strip on top + a faint ruled line
        var sz = 6, y0 = -h / 2, rows = 2;
        x.fillStyle = '#FFFFFF'; x.fillRect(-w / 2, y0, w, rows * sz);
        for (var r = 0; r < rows; r++) for (var cI = 0; cI * sz < w; cI++) {
          if ((r + cI) % 2) continue;
          x.fillStyle = CHECK; x.fillRect(-w / 2 + cI * sz, y0 + r * sz, sz, sz);
        }
        x.fillStyle = rgba(CHECK, 0.45); for (var c2 = 0; c2 * sz < w; c2 += 2) x.fillRect(-w / 2 + c2 * sz + sz, y0, sz, rows * sz);
        x.strokeStyle = rgba('#C9555A', 0.5); x.lineWidth = 1.2; x.beginPath(); x.moveTo(-w / 2, y0 + rows * sz + 0.6); x.lineTo(w / 2, y0 + rows * sz + 0.6); x.stroke();
        x.strokeStyle = 'rgba(160,190,210,0.35)'; x.lineWidth = 0.9; x.beginPath(); x.moveTo(-w / 2 + 8, 9); x.lineTo(w / 2 - 8, 9); x.stroke();
      }
    });
    peg(ctx, -h / 2 + 2);
    carvedText(ctx, txt, 0, n > 3 ? -17 : -10, txt.length > 1 ? 64 : 50, n > 3 ? 30 : 34, INK, false);
    var D = cardDots(n);
    for (var i = 0; i < D.length; i++) {
      var d = D[i], on = i < lit;
      chip(ctx, d[0], d[1], d[2], on, 'cchip.' + n + '.' + i, true);
    }
    if (lit > 0 && lit <= D.length) { var L = D[lit - 1]; sparkle(ctx, L[0] + L[2] * 1.4, L[1] - L[2] * 1.5, 4, '#FFFFFF'); }
  }
  function drawCard(ctx, x, y, n, opt) {
    if (!ctx) return;
    var o = opt || {}, N = Math.max(1, Math.min(12, Math.round(num(n, 1)))), H = num(o.size, 150);
    var pop = o.pop == null ? 1 : Math.max(0, Math.min(1.5, num(o.pop, 1)));
    if (pop <= 0.001 || !(H > 0)) return;
    var lit = Math.max(0, Math.min(N, Math.round(num(o.lit, 0)))), flash = clamp01(o.flash), s = H / 100 * pop * (1 + 0.05 * flash);
    ctx.save(); ctx.translate(num(x, 0), num(y, 0)); ctx.scale(s, s);
    cardFace(ctx, N, lit, flash);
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

  // ================================================================= FIREFLY → soap bubble (rainbow chapter surprise)
  function bubblePop(ctx, r, p) {   // p 0 → 1: the bubble has just burst — droplets fly out, a sparkle, a broken rim
    var a = 1 - p;
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * a).toFixed(3) + ')'; ctx.lineWidth = Math.max(1, r * 0.07);
    for (var i = 0; i < 6; i++) {
      var a0 = i * TAU / 6 + 0.2, rr = r * (1 + 0.5 * p);
      ctx.beginPath(); ctx.arc(0, 0, rr, a0, a0 + 0.45 * (1 - p) + 0.08); ctx.stroke();
    }
    for (var j = 0; j < 9; j++) {
      var b = j * TAU / 9 + 0.5, d = r * (0.9 + 0.9 * p), dr = Math.max(0.4, r * 0.09 * (1 - 0.6 * p));
      dot(ctx, Math.cos(b) * d, Math.sin(b) * d, dr, rgba(['#BFE6FF', '#FFD6EC', '#FFF3B0'][j % 3], a));
      dot(ctx, Math.cos(b) * d - dr * 0.3, Math.sin(b) * d - dr * 0.3, dr * 0.4, 'rgba(255,255,255,' + a.toFixed(3) + ')');
    }
    sparkle(ctx, 0, 0, r * (0.5 + 0.4 * a), 'rgba(255,255,255,' + a.toFixed(3) + ')');
  }
  function drawFirefly(ctx, x, y, r, glow, popped) {
    if (!ctx) return;
    r = num(r, 20); var gw = Math.max(0, num(glow == null ? 1 : glow, 1));
    if (!(r > 0)) return;
    ctx.save(); ctx.translate(num(x, 0), num(y, 0)); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (popped || gw > 1) {
      var p = popped ? Math.max(0, Math.min(1, 1 - gw / 1.6)) : Math.max(0, Math.min(1, (1.6 - gw) / 0.6));
      bubblePop(ctx, r, p);
      ctx.restore(); return;
    }
    var al = Math.min(1, gw * 1.8);
    if (al <= 0.01) { ctx.restore(); return; }
    ctx.globalAlpha *= al;
    // body: an almost clear disc, slightly brighter at the rim
    var g = ctx.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.1, 0, 0, r);
    g.addColorStop(0, 'rgba(255,255,255,0.08)'); g.addColorStop(0.7, 'rgba(215,235,255,0.2)'); g.addColorStop(1, 'rgba(190,220,255,0.5)');
    ctx.fillStyle = g; ctx.beginPath(); circ(ctx, 0, 0, r); ctx.fill();
    // a soft blue-grey edge so it reads on the cream wall, then the white rim
    ctx.strokeStyle = 'rgba(100,130,170,0.6)'; ctx.lineWidth = Math.max(1.2, r * 0.085); ctx.beginPath(); circ(ctx, 0, 0, r + r * 0.03); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = Math.max(0.8, r * 0.05); ctx.beginPath(); circ(ctx, 0, 0, r); ctx.stroke();
    // rainbow sheen arcs (lower right) + a faint one upper left
    [['#FF9EC7', 0.86], ['#FFE27A', 0.8], ['#8FE0C0', 0.74], ['#8FC4FF', 0.68]].forEach(function (q, i) {
      ctx.strokeStyle = rgba(q[0], 0.75); ctx.lineWidth = Math.max(0.8, r * 0.06);
      ctx.beginPath(); ctx.arc(0, 0, r * q[1], 0.05 + i * 0.03, 1.25 - i * 0.05); ctx.stroke();
    });
    ctx.strokeStyle = 'rgba(200,170,255,0.55)'; ctx.lineWidth = Math.max(0.7, r * 0.05); ctx.beginPath(); ctx.arc(0, 0, r * 0.82, Math.PI + 0.2, Math.PI + 1.0); ctx.stroke();
    // highlights: a curved window glint + a dot
    ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.beginPath(); ell(ctx, -r * 0.42, -r * 0.45, r * 0.22, r * 0.11, -0.75); ctx.fill();
    dot(ctx, -r * 0.18, -r * 0.66, r * 0.07, 'rgba(255,255,255,0.95)');
    if (gw > 0.75) sparkle(ctx, r * 0.72, -r * 0.72, r * 0.22 * (gw - 0.5), 'rgba(255,255,255,0.95)');
    ctx.restore();
  }

  // ================================================================= ICON (Talk-time pictures: the pot art without the shelf)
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
      if (n >= 1 && n <= 6 && !t.plain) { ctx.translate(0, 4); ctx.scale(0.84, 0.84); cardFace(ctx, n, 0, 0); }   // chips only ≤ 6 (QA visual P3-6)
      else {
        cel(ctx, 'ic.card', function (q) { rrect(q, -40, -46, 80, 92, 10); }, PAPER, { s: -2.4, shade: '#F1E4CA', lw: 3, hl: false, line: PAPER.line });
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
      cel(ctx, 'ic.blob', blob, c, { s: 5, hl: [-16, -18, 10, 6, -0.6] });
      dot(ctx, 30, 34, 6, c.base); ctx.strokeStyle = lineOf(c); ctx.lineWidth = 2.4; ctx.beginPath(); circ(ctx, 30, 34, 6); ctx.stroke();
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
    // cuff: Miu's cream apron cloth with a brown trim stripe
    ctx.fillStyle = '#F3E6CF'; ctx.strokeStyle = '#B08A5E'; ctx.lineWidth = s * 0.035;
    ctx.beginPath(); rrect(ctx, -s * 0.25, s * 0.76, s * 0.46, s * 0.15, s * 0.06); ctx.fill(); ctx.stroke();
    line(ctx, [-s * 0.2, s * 0.835, s * 0.16, s * 0.835], '#B08A5E', s * 0.025);
    ctx.restore();
  }

  function clearCache() { pcache = {}; pN = 0; bcache = {}; }

  KB.DrumArt = {
    drawDrum: drawDrum, bodyBox: bodyBox, drawCushion: drawCushion, cushionDip: cushionDip, drawGarland: drawGarland,
    drawCymbal: drawCymbal, drawCard: drawCard, drawNote: drawNote, drawIcon: drawIcon, drawGhostHand: drawGhostHand,
    drawFirefly: drawFirefly,
    pal: function (n) { return pal(n) || null; }, PALETTE: FALLBACK, ENAMEL: FALLBACK, CREAM_POT: CREAM_POT, STEEL: STEEL, COPPER: COPPER,
    CHIP: CHIP, WOOD: WOOD, OAK: OAK, QUILT: QUILT, IRON: IRON, BISCUIT: BISCUIT, FLOUR: FLOUR, PAPER: PAPER, BRASS: BRASS,
    SILVER: SILVER, SKIN: SKIN, CLOUD: CLOUD, FLOE: CLOUD, SHELF: CLOUD, SNOW: SNOW, SLATE: SLATE, FONT: FONT, SHAPES: SHAPES,
    ANIMALS: ANIMALS, KINDS: KINDS, CYMBAL_H: CYM_H, POT: PG,
    thingKey: thingKey, lanternRadius: lanternRadius, clearCache: clearCache
  };
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
