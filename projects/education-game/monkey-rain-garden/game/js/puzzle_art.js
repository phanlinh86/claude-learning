/* Toto's Rainy Garden Puzzle — RG.PuzzleArt (character artist B), DESIGN §0.2 / §0.5 / §3 / §4.2. Everything here is drawn by
 * code on a 2D canvas (a cosy back garden: watercolour paintings on an easel, pieces pegged on a washing line).
 *
 *   drawPiece(ctx, thing, size, opt)   origin = piece CENTRE, size = the piece's longest side (px).
 *       thing = { kind: 'obj'|'shape'|'bananas'|'dots'|'animal'|'glyph', obj?, color?, shape?, n?, animal?, text? }
 *               ('bunch' is kept as an alias of 'bananas')
 *       opt   = { glow 0..1 (gold halo), lift 0..1 (drop shadow below), dim 0..1, count -1|0..n (lit bananas / dots: the
 *                 first `count` get a white ring), alive 0..1 (the "comes alive" pose), season 0..3, t (s, idle phase) }
 *       obj ∈ can, boot, umbrella, pot, barrow, spade, birdhouse, kite   (thing.color = answer colour = the body; details neutral)
 *       animal ∈ ladybird, butterfly, bee, bird, rabbit, hedgehog, duck, squirrel   (stickers, 6 px white border)
 *   drawShadow(ctx, thing, size, opt)  the empty slot: EXACTLY the piece's silhouette (same paths / same text drawing),
 *       styled per §3 (rgba(40,36,60,.30) fill, 4 px darker inner rim, inner bevel, dashed light outline 10/8).
 *       opt = { glow 0..1 (pulsing gold rim), alpha 0..1 }
 *   pieceBox(thing, size) → { w, h }   the visible bounding box; max(w, h) === size (the longest side is `size`), except
 *                                      bananas: one constant banana size for every n (n = 5 fills `size`, fewer → smaller box).
 *   bananaSpots(n, size) → [{ x, y, r, w, h, rot }] banana centres (px, relative to the piece centre, counting order: top row
 *       left → right, then down), r = half the banana length, w/h = its (rotated) box incl. the outline — for count fx.
 *   drawBoard(ctx, board, scene, season, opt)   origin = board top-left; board = { w, h, r, frame? }. A light wooden easel
 *       frame OUTSIDE (thickness opt.frame || board.frame || 22, + a clamp on top and a ledge under it), a calm watercolour
 *       painting on cream paper inside, clipped to the rounded rect. scene ∈ beds | shed | orchard | pond | lawn | fence
 *       (old / topic names map via SCENE_ALIAS). season = mood 0 sunny, 1 breezy, 2 rain, 3 rainbow.
 *       opt = { shine 0..1, alive 0..1, t (s), frame, flip }
 *   drawEaselLegs(ctx, board)          origin = board top-left (call BEFORE drawBoard): the easel's two splayed front legs and
 *       the back leg; board = { w, h, frame?, ground? (y of the ground in board-local px, default 1.6 × h) }.
 *   sceneBusy(scene, w, h, opt) → [{x, y, w, h}] busy scenery boxes (board-local) slots should avoid (opt.flip mirrors).
 *   drawTray(ctx, tray, season, opt)   a faint soft grass shadow under the washing line; tray = { x, y, w, h, spots? } in the
 *       CURRENT coordinates; opt = { item (px, default 112), ground (y px of the grass line, default tray.y + tray.h), t }.
 *   drawRope(ctx, pts, season)         the washing line through pts [{x, y}] (current coordinates), knots at both ends.
 *   drawPost(ctx, x, yTop, yBottom, season)   a round-topped wooden post (x = centre line) from yTop down into the grass.
 *   drawPeg(ctx, size, open, season)   a wooden clothes peg, origin = the clip point ON the rope, size = the piece size (item):
 *       the peg is ≈ 0.28·size tall, from y = −0.08·size (above the rope) to its jaw tips at y = +0.2·size (where the piece's
 *       top edge sits, pegLen ≈ 22 at 112); open 0..1 swings the jaws apart.
 *   drawBloom(ctx, size, open, t)      the giant finale sunflower, origin = BOTTOM CENTRE (stem base), size = width (leaves /
 *       head); total height ≈ 1.5 × size; open 0..1 unfolds the petals (bud → full flower), t (s) sway + glow shimmer.
 *   drawFlower(ctx, size, kind, color, grow, t)   a bed flower, origin = BOTTOM CENTRE, size = full height (px); kind 0 tulip,
 *       1 daisy, 2 round flower; color = palette name or '#hex'; grow 0..1 (sprout → stem → bud → open; > 1 overshoot), t sway.
 *   drawSeed(ctx, r, t)                a glowing seed, origin = centre, r = seed radius; its sparkle trail points to −x (rotate
 *       the ctx to the flight direction).
 *   drawFish(ctx, size, a)             a friendly frog head peeking out of a puddle, origin = the puddle surface centre,
 *                                      size = head width, a = 0..1 (0 under water … 1 fully up, hands on the rim)
 *   drawBubble(ctx, r, opt)            soap bubble, origin = centre; opt = { pop 0..1 (0 whole … 1 gone), t }
 *   drawIcon(ctx, thing, size)         centred in a size × size box: any piece thing, or number {n} | color {color} |
 *                                      size {big, obj?, color?, animal?} | letter {text}
 *   drawGhostHand(ctx, size, press)    friendly pointing hand, origin = fingertip (finger points UP-LEFT), press 0..1
 *   Helpers: pal(color), PALETTE, FONT, OBJECTS, SHAPES, ANIMALS, SCENES, SCENE_ALIAS, thingKey(thing), clearCache().
 *
 * How it works: every piece is designed in a ~100-unit box; its silhouette is a list of path builders (or, for glyphs, the
 * very same fillText/strokeText calls). geom() measures that silhouette once and scales it so the longest side is exactly
 * `size`. Shadows, the lift drop shadow and the glow halo are rendered from ONE opaque mask of that silhouette into small
 * cached offscreen canvases (erode / dilate by shifted copies) — so they match the piece pixel for pixel and inner part
 * edges never show. Path2D objects are cached per part (size-independent, the ctx is scaled); layers per thing+size+dpr.
 * Node-safe at load (no DOM); without Path2D / document (node tests) paths are rebuilt on the ctx and shadows are vector.
 */
(function (G) {
  'use strict';
  var RG = G.RG = G.RG || {};

  var TAU = Math.PI * 2, LW = 3.6;           // outline width in the 100-unit design box (≈ 4 px at 112)
  var FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", Nunito, "Arial Black", system-ui, sans-serif';
  var GLYPH_FONT = '900 100px ' + FONT;
  var FALLBACK = {
    red:    { base: '#E84A4A', dark: '#A8282E', light: '#F7A0A0' },
    blue:   { base: '#3C8DE8', dark: '#1F5BA8', light: '#A6CCF5' },
    yellow: { base: '#FFD23F', dark: '#C99A12', light: '#FFEB9C' },
    green:  { base: '#4CC26B', dark: '#2A8343', light: '#A8E6B8' },
    orange: { base: '#FF9A2E', dark: '#C4650C', light: '#FFCB8E' },
    purple: { base: '#8E44AD', dark: '#6840A8', light: '#D2BDF3' },
    pink:   { base: '#FF8FC0', dark: '#C9558A', light: '#FFCCE2' }
  };
  var NEUTRAL = { base: '#E9D7B9', dark: '#A8875E', light: '#F7EEDD' };
  var OBJECTS = ['can', 'boot', 'umbrella', 'pot', 'barrow', 'spade', 'birdhouse', 'kite'];
  var SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval'];
  var ANIMALS = ['ladybird', 'butterfly', 'bee', 'bird', 'rabbit', 'hedgehog', 'duck', 'squirrel'];
  var SCENES = ['beds', 'shed', 'orchard', 'pond', 'lawn', 'fence'];
  // topic names and the older scene names (town / pirate forks) → garden scenes
  var SCENE_ALIAS = {
    colors: 'beds', street: 'beds', cove: 'beds', shapes: 'shed', sails: 'shed', count: 'orchard', balloons: 'orchard', cave: 'orchard',
    animals: 'pond', initial: 'pond', park: 'pond', lagoon: 'pond', size: 'lawn', shore: 'lawn',
    letters: 'fence', lower: 'fence', add: 'fence', sub: 'fence', oddeven: 'fence', deck: 'fence'
  };
  var EYE = '#2F2A3A', CHEEK = '#F4A9A0';
  // neutral detail palettes (never an answer colour)
  var N = {
    cream: { base: '#FFF3DC', dark: '#B89B72', light: '#FFFFFF' },
    petal: { base: '#FFF8EA', dark: '#B8A27E', light: '#FFFFFF' },
    leaf:  { base: '#D8D2AE', dark: '#8F8A64', light: '#EEEAD2' },     // khaki-sage: a plant detail that never reads "green"
    wood:  { base: '#C99560', dark: '#7A5232', light: '#E8C092' },
    woodL: { base: '#DDB07C', dark: '#8E6238', light: '#F2D3A8' },
    metal: { base: '#C9C6D0', dark: '#7E7A8C', light: '#F2F0F5' },
    tyre:  { base: '#6F6A74', dark: '#45414B', light: '#9A96A0' },
    brass: { base: '#E2BE6A', dark: '#9A7428', light: '#F8E3A8' },
    string: '#9C8B7A', grey: { base: '#CFCBD6', dark: '#8A8696', light: '#F2F0F5' }
  };
  // ---------------------------------------------------------------- colour helpers
  function rgb(h) { h = String(h).replace('#', ''); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
  function mix(a, b, t) {
    var A = rgb(a), B = rgb(b), o = '#';
    for (var i = 0; i < 3; i++) { var v = Math.round(A[i] + (B[i] - A[i]) * t); o += (v < 16 ? '0' : '') + v.toString(16); }
    return o.toUpperCase();
  }
  function rgba(hex, a) { var c = rgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (+a).toFixed(3) + ')'; }
  function clamp01(v) { v = +v || 0; return v < 0 ? 0 : v > 1 ? 1 : v; }
  function num(v, d) { v = +v; return Number.isFinite ? (Number.isFinite(v) ? v : d) : (isFinite(v) ? v : d); }
  function pal(name) {
    var P = RG.PALETTE, c = P && P[name] && P[name].base ? P[name] : FALLBACK[name];
    return c || NEUTRAL;
  }
  function lineOf(c) { return c.base === '#FFD23F' ? '#A87E0A' : c.dark; }     // yellow gets a deeper outline so it reads
  function shadeOf(c) { return mix(c.base, c.dark, 0.36); }

  // ---------------------------------------------------------------- path recorder (bbox) + Path2D cache
  function Rec() { this.c = []; this.x0 = 1e9; this.y0 = 1e9; this.x1 = -1e9; this.y1 = -1e9; this.px = 0; this.py = 0; }
  Rec.prototype._p = function (x, y) { if (x < this.x0) this.x0 = x; if (x > this.x1) this.x1 = x; if (y < this.y0) this.y0 = y; if (y > this.y1) this.y1 = y; };
  Rec.prototype.moveTo = function (x, y) { this.c.push(['moveTo', x, y]); this._p(x, y); this.px = x; this.py = y; };
  Rec.prototype.lineTo = function (x, y) { this.c.push(['lineTo', x, y]); this._p(x, y); this.px = x; this.py = y; };
  Rec.prototype.quadraticCurveTo = function (cx, cy, x, y) {
    this.c.push(['quadraticCurveTo', cx, cy, x, y]);
    for (var i = 1; i <= 8; i++) { var t = i / 8, u = 1 - t; this._p(u * u * this.px + 2 * u * t * cx + t * t * x, u * u * this.py + 2 * u * t * cy + t * t * y); }
    this.px = x; this.py = y;
  };
  Rec.prototype.bezierCurveTo = function (ax, ay, bx, by, x, y) {
    this.c.push(['bezierCurveTo', ax, ay, bx, by, x, y]);
    for (var i = 1; i <= 12; i++) {
      var t = i / 12, u = 1 - t;
      this._p(u * u * u * this.px + 3 * u * u * t * ax + 3 * u * t * t * bx + t * t * t * x, u * u * u * this.py + 3 * u * u * t * ay + 3 * u * t * t * by + t * t * t * y);
    }
    this.px = x; this.py = y;
  };
  Rec.prototype.ellipse = function (x, y, rx, ry, rot, a0, a1, ccw) {
    this.c.push(['ellipse', x, y, rx, ry, rot, a0, a1, !!ccw]);
    var d = a1 - a0;
    if (!ccw) { while (d < 0) d += TAU; } else { while (d > 0) d -= TAU; }
    if (Math.abs(d) > TAU) d = d > 0 ? TAU : -TAU;
    var cr = Math.cos(rot), sr = Math.sin(rot), ex, ey;
    for (var i = 0; i <= 32; i++) {
      var a = a0 + d * i / 32; ex = rx * Math.cos(a); ey = ry * Math.sin(a);
      this._p(x + ex * cr - ey * sr, y + ex * sr + ey * cr);
    }
    this.px = x + ex * cr - ey * sr; this.py = y + ex * sr + ey * cr;
  };
  Rec.prototype.arc = function (x, y, r, a0, a1, ccw) {
    this.ellipse(x, y, r, r, 0, a0, a1, ccw); this.c[this.c.length - 1] = ['arc', x, y, r, a0, a1, !!ccw];
  };
  Rec.prototype.closePath = function () { this.c.push(['closePath']); };
  Rec.prototype.rect = function (x, y, w, h) { this.c.push(['rect', x, y, w, h]); this._p(x, y); this._p(x + w, y + h); };
  Rec.prototype.replay = function (t) { for (var i = 0; i < this.c.length; i++) { var q = this.c[i]; t[q[0]].apply(t, q.slice(1)); } };

  function circ(t, x, y, r) { t.moveTo(x + r, y); t.arc(x, y, r, 0, TAU); t.closePath(); }
  function ell(t, x, y, rx, ry, rot) { rot = rot || 0; t.moveTo(x + rx * Math.cos(rot), y + rx * Math.sin(rot)); t.ellipse(x, y, rx, ry, rot, 0, TAU); t.closePath(); }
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
  function poly(t, pts) { t.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) t.lineTo(pts[i][0], pts[i][1]); t.closePath(); }

  function hasP2D() { return typeof Path2D !== 'undefined'; }
  var pcache = {}, pN = 0, bcache = {};
  function P(key, build) {
    if (!hasP2D()) return build;
    var p = pcache[key];
    if (!p) { if (pN > 2500) { pcache = {}; pN = 0; } p = pcache[key] = new Path2D(); build(p); pN++; }
    return p;
  }
  function fillP(ctx, p, rule) { if (typeof p === 'function') { ctx.beginPath(); p(ctx); ctx.fill(rule || 'nonzero'); } else ctx.fill(p, rule || 'nonzero'); }
  function strokeP(ctx, p) { if (typeof p === 'function') { ctx.beginPath(); p(ctx); ctx.stroke(); } else ctx.stroke(p); }
  function clipP(ctx, p) { if (typeof p === 'function') { ctx.beginPath(); p(ctx); ctx.clip(); } else ctx.clip(p); }
  function bbox(key, build) { var b = bcache[key]; if (!b) { var r = new Rec(); build(r); b = bcache[key] = { x: r.x0, y: r.y0, w: r.x1 - r.x0, h: r.y1 - r.y0 }; } return b; }

  /** fill + optional outline */
  function part(ctx, key, build, fill, line, lw) {
    var p = P(key, build);
    if (fill) { ctx.fillStyle = fill; fillP(ctx, p); }
    if (line) { ctx.strokeStyle = line; ctx.lineWidth = lw || LW; strokeP(ctx, p); }
    return p;
  }
  /** one-step cel shading: base, a shade crescent lower-right, a soft highlight upper-left, the outline */
  function cel(ctx, key, build, c, o) {
    o = o || {};
    var p = P(key, build), b = bbox(key, build), s = o.s != null ? o.s : Math.max(2.5, Math.min(7, Math.min(b.w, b.h) * 0.12));
    ctx.fillStyle = c.base; fillP(ctx, p);
    ctx.save(); clipP(ctx, p);
    ctx.fillStyle = o.shade || shadeOf(c); ctx.fillRect(b.x - 4, b.y - 4, b.w + 8, b.h + 8);
    ctx.translate(-s, -s * 1.1); ctx.fillStyle = c.base; fillP(ctx, p); ctx.translate(s, s * 1.1);
    if (o.hl !== false) {
      var h = o.hl || [b.x + b.w * 0.3, b.y + b.h * 0.26, Math.max(2, b.w * 0.13), Math.max(1.5, b.h * 0.08), -0.6];
      ctx.fillStyle = o.hlc || rgba(mix(c.light, '#FFFFFF', 0.45), 0.9);
      ctx.beginPath(); ell(ctx, h[0], h[1], h[2], h[3], h[4] || 0); ctx.fill();
    }
    if (o.inner) o.inner(ctx);
    ctx.restore();
    if (o.line !== false) { ctx.strokeStyle = o.line || lineOf(c); ctx.lineWidth = o.lw || LW; strokeP(ctx, p); }
    return p;
  }
  function stroke(ctx, build, col, w) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); build(ctx); ctx.stroke(); }
  function dot(ctx, x, y, r, col) { ctx.fillStyle = col; ctx.beginPath(); circ(ctx, x, y, r); ctx.fill(); }
  function oval(ctx, x, y, rx, ry, rot, col) { ctx.fillStyle = col; ctx.beginPath(); ell(ctx, x, y, rx, ry, rot); ctx.fill(); }

  // ---------------------------------------------------------------- faces
  function eye(ctx, x, y, r, happy) {
    if (happy > 0.5) {   // ^ ^ happy closed eye
      ctx.strokeStyle = EYE; ctx.lineWidth = r * 0.75; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - r, y + r * 0.35); ctx.quadraticCurveTo(x, y - r * 1.1, x + r, y + r * 0.35); ctx.stroke();
      return;
    }
    oval(ctx, x, y, r, r * 1.18, 0, EYE);
    dot(ctx, x - r * 0.32, y - r * 0.42, r * 0.42, '#FFFFFF');
    dot(ctx, x + r * 0.35, y + r * 0.4, r * 0.16, 'rgba(255,255,255,0.8)');
  }
  function cheeks(ctx, x1, x2, y, r) { oval(ctx, x1, y, r, r * 0.62, 0, rgba(CHEEK, 0.75)); oval(ctx, x2, y, r, r * 0.62, 0, rgba(CHEEK, 0.75)); }
  function smile(ctx, x, y, w, open, col) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (open > 0.3) {
      ctx.fillStyle = '#7A2E3A'; ctx.beginPath(); ctx.moveTo(x - w, y); ctx.quadraticCurveTo(x, y + w * 1.6 * open, x + w, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#F28B9A'; ctx.beginPath(); ell(ctx, x, y + w * 0.75 * open, w * 0.45, w * 0.3 * open, 0); ctx.fill();
      ctx.strokeStyle = col || '#5A3A3A'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - w, y); ctx.quadraticCurveTo(x, y + w * 1.6 * open, x + w, y); ctx.closePath(); ctx.stroke();
    } else {
      ctx.strokeStyle = col || '#5A3A3A'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(x - w, y); ctx.quadraticCurveTo(x, y + w * 0.9, x + w, y); ctx.stroke();
    }
  }
  function tileFace(ctx, x, y, s, line) {   // the cute face a shape / flower gets when it comes alive
    eye(ctx, x - s * 0.42, y - s * 0.12, s * 0.17, 1);
    eye(ctx, x + s * 0.42, y - s * 0.12, s * 0.17, 1);
    cheeks(ctx, x - s * 0.7, x + s * 0.7, y + s * 0.16, s * 0.16);
    smile(ctx, x, y + s * 0.16, s * 0.26, 0.9, line);
  }


  // ================================================================= OBJECTS (thing.color) — garden things
  function bez(p0, p1, p2, p3, s) { var u = 1 - s; return [u * u * u * p0[0] + 3 * u * u * s * p1[0] + 3 * u * s * s * p2[0] + s * s * s * p3[0], u * u * u * p0[1] + 3 * u * u * s * p1[1] + 3 * u * s * s * p2[1] + s * s * s * p3[1]]; }
  function bowB(x, y, r, rot) {
    return function (t) {
      var c = Math.cos(rot), s = Math.sin(rot);
      function R(px, py) { return [x + px * c - py * s, y + px * s + py * c]; }
      rpoly(t, [R(0, 0), R(-r, -r * 0.75), R(-r, r * 0.75)], 1.4);
      rpoly(t, [R(0, 0), R(r, -r * 0.75), R(r, r * 0.75)], 1.4);
    };
  }
  function rotAbout(ctx, x, y, a) { if (a) { ctx.translate(x, y); ctx.rotate(a); ctx.translate(-x, -y); } }
  /** a path target that rotates every point by a about (ox, oy) — for silhouettes of tilted things (Path2D has no transform) */
  function rotT(t, a, ox, oy) {
    var c = Math.cos(a), s = Math.sin(a);
    function X(x, y) { return ox + (x - ox) * c - (y - oy) * s; }
    function Y(x, y) { return oy + (x - ox) * s + (y - oy) * c; }
    return {
      moveTo: function (x, y) { t.moveTo(X(x, y), Y(x, y)); }, lineTo: function (x, y) { t.lineTo(X(x, y), Y(x, y)); },
      quadraticCurveTo: function (a1, b1, x, y) { t.quadraticCurveTo(X(a1, b1), Y(a1, b1), X(x, y), Y(x, y)); },
      bezierCurveTo: function (a1, b1, a2, b2, x, y) { t.bezierCurveTo(X(a1, b1), Y(a1, b1), X(a2, b2), Y(a2, b2), X(x, y), Y(x, y)); },
      arc: function (x, y, r, a0, a1, ccw) { t.arc(X(x, y), Y(x, y), r, a0 + a, a1 + a, ccw); },
      ellipse: function (x, y, rx, ry, rot, a0, a1, ccw) { t.ellipse(X(x, y), Y(x, y), rx, ry, rot + a, a0, a1, ccw); },
      closePath: function () { t.closePath(); }, rect: function (x, y, w, h) { poly(this, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]); }
    };
  }
  function rotB(build, a, ox, oy) { return function (t) { build(rotT(t, a, ox || 0, oy || 0)); }; }
  function sil(b, w) { return { b: b, w: w }; }   // an open (stroked) silhouette part of width w

  // --- can: a watering can (round tub, an arched top handle, a long spout with a sprinkler rose)
  var canBody = function (t) { rrect(t, -46, -6, 62, 46, 18); };
  var canHandle = function (t) { t.moveTo(-44, 24); t.bezierCurveTo(-66, 0, -46, -42, -8, -4); };
  var canSpout = function (t) { t.moveTo(8, 30); t.lineTo(42, -24); };
  var CAN_A = Math.atan2(-54, 34);
  var canRose = rotB(function (t) { rpoly(t, [[38, -28.5], [54, -35], [54, -13], [38, -19.5]], [2, 4, 4, 2]); }, CAN_A, 42, -24);
  // --- boot: a rain boot (wellie) side view, toe to the right, a neutral sole and a pull-tab loop
  var bootBody = function (t) { rpoly(t, [[-30, -46], [12, -46], [12, 6], [34, 12], [46, 26], [46, 38], [-30, 38]], [5, 5, 12, 12, 9, 4, 4]); };
  var bootSole = function (t) { rrect(t, -33, 34, 83, 11, 5); };
  var bootTab = function (t) { t.moveTo(-28, -40); t.bezierCurveTo(-46, -42, -46, -20, -28, -22); };
  // --- umbrella: open, scalloped canopy, a wooden shaft and a J handle
  var UX = [50, 30, 10, -10, -30, -50];
  var umbCanopy = function (t) {
    t.moveTo(-52, -8); t.bezierCurveTo(-52, -40, -28, -54, 0, -54); t.bezierCurveTo(28, -54, 52, -40, 52, -8);
    var px = [52, 31.2, 10.4, -10.4, -31.2, -52];
    for (var i = 0; i < 5; i++) t.quadraticCurveTo((px[i] + px[i + 1]) / 2, 3, px[i + 1], -8);
    t.closePath();
  };
  var umbTip = function (t) { rrect(t, -3.5, -63, 7, 11, 3); };
  var umbShaft = function (t) { t.moveTo(0, -10); t.lineTo(0, 30); t.quadraticCurveTo(0, 46, -12, 46); t.quadraticCurveTo(-24, 46, -24, 34); };
  // --- pot: a flower pot (the POT is the answer colour) with a neutral cream daisy sticking out
  var potBody = function (t) { rpoly(t, [[-31, 0], [31, 0], [23, 46], [-23, 46]], [3, 3, 7, 7]); };
  var potRim = function (t) { rrect(t, -37, -11, 74, 15, 6); };
  var potStem = function (t) { t.moveTo(0, -9); t.quadraticCurveTo(-3, -28, 2, -42); };
  var potLeafL = function (t) { t.moveTo(-1, -18); t.quadraticCurveTo(-14, -34, -26, -26); t.quadraticCurveTo(-16, -14, -1, -18); t.closePath(); };
  var potLeafR = function (t) { t.moveTo(1, -24); t.quadraticCurveTo(14, -38, 25, -32); t.quadraticCurveTo(16, -20, 1, -24); t.closePath(); };
  var POT_F = [2, -50];
  var potFlower = function (t) { for (var i = 0; i < 8; i++) { var a = i * TAU / 8; circ(t, POT_F[0] + Math.cos(a) * 9.5, POT_F[1] + Math.sin(a) * 9.5, 7.2); } circ(t, POT_F[0], POT_F[1], 8); };
  // --- barrow: a wheelbarrow, side view (the tub is the answer colour; wheel, frame and handles neutral)
  var barTub = function (t) { rpoly(t, [[-48, -28], [36, -28], [24, 10], [-32, 10]], [5, 5, 9, 9]); };
  var barWheel = function (t) { circ(t, 30, 22, 16); };
  var barFrame = function (t) { t.moveTo(30, 22); t.lineTo(-34, 9); t.lineTo(-58, 4); };
  var barLeg = function (t) { t.moveTo(-24, 10); t.lineTo(-30, 36); };
  // --- spade: a small garden spade leaning right (blade = answer colour, wooden shaft, D grip)
  var SPA = 0.5;
  var spadeBladeU = function (t) { rpoly(t, [[-21, 8], [21, 8], [21, 32], [0, 52], [-21, 32]], [5, 5, 12, 8, 12]); };
  var spadeCollarU = function (t) { rrect(t, -7, -6, 14, 17, 4); };
  var spadeShaftU = function (t) { t.moveTo(0, -4); t.lineTo(0, -38); };
  var spadeGripU = function (t) { rrect(t, -10, -53, 20, 12, 5); };
  var spadeBlade = rotB(spadeBladeU, SPA), spadeCollar = rotB(spadeCollarU, SPA), spadeShaft = rotB(spadeShaftU, SPA), spadeGrip = rotB(spadeGripU, SPA);
  // --- birdhouse: a little house with a round door, an overhanging wooden roof, a post stub
  var bhBody = function (t) { rpoly(t, [[-29, -14], [0, -38], [29, -14], [29, 38], [-29, 38]], [3, 3, 3, 6, 6]); };
  var bhRoof = function (t) { rpoly(t, [[-44, -6], [0, -52], [44, -6], [37, 1], [0, -38], [-37, 1]], [4, 5, 4, 3, 2, 3]); };
  var bhPost = function (t) { rrect(t, -8, 36, 16, 16, 3); };
  // --- kite (diamond + tail with two bows)
  var KITE = [[-6, -50], [28, -26], [2, 14], [-36, -18]], KC = [-3, -22];
  var kiteQuad = function (t) { rpoly(t, KITE, 4); };
  var kiteTail = function (t) { t.moveTo(2, 14); t.bezierCurveTo(16, 26, 18, 44, 44, 46); };
  var TAILP = [[2, 14], [16, 26], [18, 44], [44, 46]];
  var kiteBows = [0.42, 0.72].map(function (s, i) { var p = bez(TAILP[0], TAILP[1], TAILP[2], TAILP[3], s); return bowB(p[0], p[1], 6, 0.5 + i * 0.4); });

  function drops(ctx, x, y, a, tt, n) {   // little water drops falling from a point (alive watering can)
    for (var i = 0; i < n; i++) {
      var ph = (tt * 1.6 + i / n) % 1, dx = x + (i - (n - 1) / 2) * 5 + ph * 8, dy = y + ph * 34;
      ctx.fillStyle = 'rgba(150,200,235,' + (0.9 * a * (1 - ph)).toFixed(3) + ')'; ctx.beginPath(); ell(ctx, dx, dy, 2.2, 3.2, 0); ctx.fill();
    }
  }
  var OBJ = {
    can: { sil: [sil(canHandle, 8), sil(canSpout, 10), canRose, canBody], draw: function (ctx, c, o) {
      var al = o.alive || 0, tt = o.t || 0, tip = al * (0.12 + Math.sin(tt * 2.6) * 0.06);
      ctx.save(); rotAbout(ctx, -10, 40, tip);
      ctx.lineCap = 'round';
      stroke(ctx, canHandle, lineOf(c), 8); stroke(ctx, canHandle, c.base, 8 - LW);
      stroke(ctx, canHandle, rgba(mix(c.light, '#FFFFFF', 0.3), 0.8), 1.6);
      stroke(ctx, canSpout, lineOf(c), 10); stroke(ctx, canSpout, shadeOf(c), 10 - LW);
      stroke(ctx, function (t) { t.moveTo(9, 27); t.lineTo(40, -23); }, c.base, 2.4);
      cel(ctx, 'can.rose', canRose, N.metal, { s: 1.5, hl: false, inner: function (x) {
        x.save(); x.translate(42, -24); x.rotate(CAN_A); x.translate(9, 0);
        for (var i = -1; i <= 1; i++) for (var j = -1; j <= 1; j += 2) dot(x, 3 + j * 1.5, i * 5.5 + j * 1.2, 1.1, N.metal.dark);
        x.restore();
      } });
      cel(ctx, 'can.body', canBody, c, { s: 6, hl: [-32, 6, 4.5, 10, 0.1], inner: function (x) {
        x.fillStyle = rgba(c.light, 0.75); x.fillRect(-48, 16, 66, 6);
        x.fillStyle = rgba(c.dark, 0.5); x.beginPath(); ell(x, -18, -6, 16, 4.5, 0); x.fill();
      } });
      ctx.strokeStyle = rgba(lineOf(c), 0.9); ctx.lineWidth = 2; ctx.beginPath(); ell(ctx, -18, -6, 16, 4.5, 0); ctx.stroke();
      if (al > 0.3) tileFace(ctx, -16, 24, 14 * Math.min(1, al * 1.6), lineOf(c));
      ctx.restore();
      if (al > 0.05) drops(ctx, 54, -26, al, tt, 3);
    } },
    boot: { sil: [sil(bootTab, 5), bootBody, bootSole], draw: function (ctx, c, o) {
      var al = o.alive || 0, tt = o.t || 0, hop = al * Math.max(0, Math.sin(tt * 6)) * 5;
      ctx.save(); ctx.translate(0, -hop); rotAbout(ctx, 6, 40, al * Math.sin(tt * 6) * 0.05);
      ctx.lineCap = 'round';
      stroke(ctx, bootTab, N.wood.dark, 5); stroke(ctx, bootTab, N.wood.base, 2);
      cel(ctx, 'boot.body', bootBody, c, { s: 6, hl: [-18, -20, 4, 16, 0], inner: function (x) {
        x.fillStyle = rgba(c.light, 0.85); x.fillRect(-32, -48, 46, 9);
        x.strokeStyle = rgba(lineOf(c), 0.7); x.lineWidth = 1.6; x.beginPath(); x.moveTo(-32, -39); x.lineTo(14, -39); x.stroke();
        x.fillStyle = rgba('#FFFFFF', 0.55); x.beginPath(); ell(x, 26, 20, 7, 3, 0.4); x.fill();
      } });
      cel(ctx, 'boot.sole', bootSole, N.tyre, { s: 2, hl: false, inner: function (x) {
        x.strokeStyle = rgba(N.tyre.light, 0.8); x.lineWidth = 1.4; x.beginPath();
        for (var i = -26; i < 46; i += 9) { x.moveTo(i, 40); x.lineTo(i + 4, 44); } x.stroke();
      } });
      if (al > 0.3) tileFace(ctx, -9, 2, 14 * Math.min(1, al * 1.6), lineOf(c));
      ctx.restore();
    } },
    umbrella: { sil: [sil(umbShaft, 6.5), umbCanopy, umbTip], draw: function (ctx, c, o) {
      var al = o.alive || 0, tt = o.t || 0;
      ctx.save(); rotAbout(ctx, 0, 30, al * Math.sin(tt * 2.8) * 0.08);
      ctx.lineCap = 'round';
      stroke(ctx, umbShaft, N.wood.dark, 6.5); stroke(ctx, umbShaft, N.wood.base, 3);
      cel(ctx, 'umb.tip', umbTip, N.wood, { s: 1.2, hl: false });
      cel(ctx, 'umb.can', umbCanopy, c, { s: 6, hl: false, inner: function (x) {
        var px = [52, 31.2, 10.4, -10.4, -31.2, -52];
        x.fillStyle = rgba(c.dark, 0.18);
        for (var i = 0; i < 5; i += 2) {
          x.beginPath(); x.moveTo(0, -54); x.quadraticCurveTo(px[i] * 0.55, -44, px[i], -8);
          x.quadraticCurveTo((px[i] + px[i + 1]) / 2, 3, px[i + 1], -8); x.quadraticCurveTo(px[i + 1] * 0.55, -44, 0, -54); x.fill();
        }
        x.fillStyle = rgba(mix(c.light, '#FFFFFF', 0.4), 0.75); x.beginPath(); ell(x, -24, -34, 10, 4.5, -0.7); x.fill();
        x.strokeStyle = lineOf(c); x.lineWidth = 1.8;
        x.beginPath(); for (i = 1; i < 5; i++) { x.moveTo(0, -54); x.quadraticCurveTo(px[i] * 0.55, -44, px[i], -8); } x.stroke();
      } });
      [-52, -31.2, -10.4, 10.4, 31.2, 52].forEach(function (x) { dot(ctx, x, -8, 2, N.wood.dark); });
      if (al > 0.3) tileFace(ctx, 0, -28, 15 * Math.min(1, al * 1.6), lineOf(c));
      ctx.restore();
    } },
    pot: { sil: [sil(potStem, 4.6), potLeafL, potLeafR, potFlower, potRim, potBody], draw: function (ctx, c, o) {
      var al = o.alive || 0, tt = o.t || 0;
      ctx.save(); rotAbout(ctx, 0, -9, al * Math.sin(tt * 3.2) * 0.12);
      ctx.lineCap = 'round';
      stroke(ctx, potStem, N.leaf.dark, 4.6); stroke(ctx, potStem, N.leaf.base, 1.8);
      cel(ctx, 'pot.ll', potLeafL, N.leaf, { s: 2, hl: false, line: N.leaf.dark, lw: 2.4 });
      cel(ctx, 'pot.lr', potLeafR, N.leaf, { s: 2, hl: false, line: N.leaf.dark, lw: 2.4 });
      part(ctx, 'pot.fl', potFlower, N.petal.base, N.petal.dark, 2.4);
      ctx.fillStyle = N.petal.base; ctx.beginPath(); circ(ctx, POT_F[0], POT_F[1], 12); ctx.fill();
      part(ctx, 'pot.fc', function (t) { circ(t, POT_F[0], POT_F[1], 7); }, '#D6B48A', '#9C7A52', 2);
      dot(ctx, POT_F[0] - 2, POT_F[1] - 2.4, 2, 'rgba(255,255,255,0.75)');
      if (al > 0.3) { eye(ctx, POT_F[0] - 2.6, POT_F[1] - 0.5, 1.4, 1); eye(ctx, POT_F[0] + 2.6, POT_F[1] - 0.5, 1.4, 1); }
      ctx.restore();
      cel(ctx, 'pot.body', potBody, c, { s: 6, hl: [-15, 14, 3.6, 12, 0.15] });
      cel(ctx, 'pot.rim', potRim, C3(mix(c.base, c.light, 0.2), c.dark, c.light), { s: 3, hl: [-20, -7, 10, 1.8, 0] });
      if (al > 0.3) tileFace(ctx, 0, 22, 15 * Math.min(1, al * 1.6), lineOf(c));
    } },
    barrow: { sil: [sil(barFrame, 6), sil(barLeg, 6), barWheel, barTub], draw: function (ctx, c, o) {
      var al = o.alive || 0, tt = o.t || 0, spin = al * tt * 5;
      ctx.lineCap = 'round';
      stroke(ctx, barFrame, N.wood.dark, 6); stroke(ctx, barFrame, N.wood.base, 2.6);
      stroke(ctx, barLeg, N.wood.dark, 6); stroke(ctx, barLeg, N.wood.base, 2.6);
      part(ctx, 'bar.grip', function (t) { rrect(t, -64, 0, 13, 8, 4); }, N.tyre.base, N.tyre.dark, 1.6);
      cel(ctx, 'bar.wheel', barWheel, N.tyre, { s: 2.5, hl: false, inner: function (x) {
        dot(x, 30, 22, 8.5, N.cream.base);
        x.strokeStyle = N.cream.dark; x.lineWidth = 1.6; x.beginPath(); circ(x, 30, 22, 8.5); x.stroke();
        x.strokeStyle = N.cream.dark; x.lineWidth = 1.8; x.beginPath();
        for (var i = 0; i < 4; i++) { var a = spin + i * Math.PI / 4; x.moveTo(30 - Math.cos(a) * 7.5, 22 - Math.sin(a) * 7.5); x.lineTo(30 + Math.cos(a) * 7.5, 22 + Math.sin(a) * 7.5); } x.stroke();
        dot(x, 30, 22, 2.6, N.metal.dark);
      } });
      cel(ctx, 'bar.tub', barTub, c, { s: 6, hl: [-30, -18, 11, 3, -0.05], inner: function (x) {
        x.fillStyle = rgba(c.light, 0.8); x.fillRect(-52, -30, 92, 6);
        x.strokeStyle = rgba(lineOf(c), 0.75); x.lineWidth = 1.6; x.beginPath(); x.moveTo(-52, -24); x.lineTo(40, -24); x.stroke();
      } });
      if (al > 0.3) tileFace(ctx, -6, -8, 15 * Math.min(1, al * 1.6), lineOf(c));
    } },
    spade: { sil: [sil(spadeShaft, 7.5), sil(spadeGrip, 7), spadeCollar, spadeBlade], draw: function (ctx, c, o) {
      var al = o.alive || 0, tt = o.t || 0;
      ctx.save(); rotAbout(ctx, 0, 0, SPA + al * Math.sin(tt * 4) * 0.1);
      ctx.lineCap = 'round';
      stroke(ctx, spadeShaftU, N.wood.dark, 7.5); stroke(ctx, spadeShaftU, N.wood.base, 7.5 - LW);
      stroke(ctx, function (t) { t.moveTo(-1.2, -6); t.lineTo(-1.2, -36); }, rgba(N.wood.light, 0.9), 1.4);
      stroke(ctx, spadeGripU, N.wood.dark, 7); stroke(ctx, spadeGripU, N.wood.base, 7 - LW);
      cel(ctx, 'spade.col', spadeCollarU, N.metal, { s: 1.6, hl: false });
      cel(ctx, 'spade.blade', spadeBladeU, c, { s: 6, hl: [-12, 18, 3.5, 9, 0.1], inner: function (x) {
        x.strokeStyle = rgba(c.dark, 0.35); x.lineWidth = 2; x.beginPath(); x.moveTo(0, 12); x.lineTo(0, 44); x.stroke();
      } });
      if (al > 0.3) tileFace(ctx, 0, 28, 13 * Math.min(1, al * 1.6), lineOf(c));
      ctx.restore();
    } },
    birdhouse: { sil: [bhPost, bhBody, bhRoof], draw: function (ctx, c, o) {
      var al = o.alive || 0, tt = o.t || 0;
      cel(ctx, 'bh.post', bhPost, N.wood, { s: 2, hl: false });
      ctx.save(); rotAbout(ctx, 0, 38, al * Math.sin(tt * 3) * 0.05);
      cel(ctx, 'bh.body', bhBody, c, { s: 6, hl: [-18, 0, 3.5, 12, 0], inner: function (x) {
        x.strokeStyle = rgba(c.dark, 0.28); x.lineWidth = 1.5; x.beginPath();
        for (var i = -15; i < 30; i += 14) { x.moveTo(i, -30); x.lineTo(i, 40); } x.stroke();
      } });
      // the round door: a dark hole with a lit lower rim, and a little perch
      dot(ctx, 0, 4, 10.5, '#4A3A40'); ctx.strokeStyle = lineOf(c); ctx.lineWidth = 2.2; ctx.beginPath(); circ(ctx, 0, 4, 10.5); ctx.stroke();
      ctx.strokeStyle = rgba('#FFFFFF', 0.35); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(0, 4, 8, 0.3, Math.PI - 0.3); ctx.stroke();
      if (al > 0.3) { eye(ctx, -3.6, 3, 2.4, 0); eye(ctx, 3.6, 3, 2.4, 0); }
      ctx.lineCap = 'round'; stroke(ctx, function (t) { t.moveTo(0, 20); t.lineTo(0, 27); }, N.wood.dark, 5.4); dot(ctx, 0, 27, 3.4, N.wood.base);
      ctx.strokeStyle = N.wood.dark; ctx.lineWidth = 1.4; ctx.beginPath(); circ(ctx, 0, 27, 3.4); ctx.stroke();
      cel(ctx, 'bh.roof', bhRoof, N.woodL, { s: 2.5, hl: false, inner: function (x) {
        x.strokeStyle = rgba(N.woodL.dark, 0.5); x.lineWidth = 1.3; x.beginPath(); x.moveTo(-36, -8); x.lineTo(0, -46); x.lineTo(36, -8); x.stroke();
      } });
      ctx.restore();
    } },
    kite: { sil: [kiteQuad, sil(kiteTail, 2.6)].concat(kiteBows), draw: function (ctx, c, o) {
      var sw = (o.alive || 0) * Math.sin((o.t || 0) * 6) * 6;
      ctx.lineCap = 'round';
      stroke(ctx, function (t) { t.moveTo(2, 14); t.bezierCurveTo(16 + sw, 26, 18 - sw, 44, 44, 46); }, N.string, 2.6);
      cel(ctx, 'kite.q', kiteQuad, c, { s: 4, hl: false, inner: function (x) {
        x.fillStyle = c.light;
        x.beginPath(); x.moveTo(KITE[0][0], KITE[0][1]); x.lineTo(KITE[1][0], KITE[1][1]); x.lineTo(KC[0], KC[1]); x.closePath(); x.fill();
        x.beginPath(); x.moveTo(KITE[2][0], KITE[2][1]); x.lineTo(KITE[3][0], KITE[3][1]); x.lineTo(KC[0], KC[1]); x.closePath(); x.fill();
        x.strokeStyle = N.wood.dark; x.lineWidth = 2.2;
        x.beginPath(); x.moveTo(KITE[0][0], KITE[0][1]); x.lineTo(KITE[2][0], KITE[2][1]); x.moveTo(KITE[1][0], KITE[1][1]); x.lineTo(KITE[3][0], KITE[3][1]); x.stroke();
        x.fillStyle = 'rgba(255,255,255,0.6)'; x.beginPath(); ell(x, -18, -26, 4, 7, 0.9); x.fill();
      } });
      kiteBows.forEach(function (b, i) { part(ctx, 'kite.bow' + i, b, N.cream.base, N.cream.dark, 2); });
      if (o.alive > 0.3) tileFace(ctx, -4, -20, 13 * Math.min(1, o.alive * 1.6), lineOf(c));
    } }
  };

  // ================================================================= SHAPES (tiles)
  function starPts(R, r, n) { var p = []; for (var i = 0; i < n * 2; i++) { var a = -Math.PI / 2 + i * Math.PI / n, q = i % 2 ? r : R; p.push([Math.cos(a) * q, Math.sin(a) * q + 2]); } return p; }
  var SHAPE_B = {
    circle: function (t) { circ(t, 0, 0, 48); },
    square: function (t) { rrect(t, -46, -46, 92, 92, 15); },
    triangle: function (t) { rpoly(t, [[0, -44], [50, 40], [-50, 40]], 11); },
    star: function (t) { rpoly(t, starPts(51, 24, 5), 4.5); },
    heart: function (t) {
      t.moveTo(0, 44); t.bezierCurveTo(-28, 24, -50, 6, -50, -16); t.bezierCurveTo(-50, -36, -36, -46, -24, -46);
      t.bezierCurveTo(-12, -46, -3, -38, 0, -28); t.bezierCurveTo(3, -38, 12, -46, 24, -46);
      t.bezierCurveTo(36, -46, 50, -36, 50, -16); t.bezierCurveTo(50, 6, 28, 24, 0, 44); t.closePath();
    },
    rect: function (t) { rrect(t, -50, -33, 100, 66, 13); },
    diamond: function (t) { rpoly(t, [[0, -50], [38, 0], [0, 50], [-38, 0]], 8); },
    oval: function (t) { ell(t, 0, 0, 37, 50, 0); }
  };
  var SHAPE_FACE = { circle: 0, square: 0, triangle: 14, star: 4, heart: -6, rect: 0, diamond: 0, oval: 0 };
  function drawShapeTile(ctx, shape, c, o) {
    var b = SHAPE_B[shape] || SHAPE_B.circle, k = 'sh.' + (SHAPE_B[shape] ? shape : 'circle');
    part(ctx, k, b, mix(c.base, c.dark, 0.5), lineOf(c), LW);      // the bevel side
    ctx.save(); ctx.translate(-1.3, -2); ctx.scale(0.86, 0.86);
    cel(ctx, k, b, c, { s: 4, line: false, hl: false });
    ctx.strokeStyle = rgba(mix(c.light, '#FFFFFF', 0.4), 0.9); ctx.lineWidth = 2.4;
    ctx.save(); clipP(ctx, P(k, b)); ctx.translate(2.4, 2.8); strokeP(ctx, P(k, b)); ctx.restore();
    ctx.restore();
    var bb = bbox(k, b);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ell(ctx, bb.x + bb.w * 0.3, bb.y + bb.h * 0.27 + (shape === 'triangle' ? 18 : shape === 'star' ? 14 : 0), Math.max(3, bb.w * 0.07), Math.max(2, bb.h * 0.04), -0.7); ctx.fill();
    if (o.alive > 0.3) tileFace(ctx, 0, SHAPE_FACE[shape] || 0, 22 * Math.min(1, o.alive * 1.6), lineOf(c));
  }

  // ================================================================= BANANAS: n separate bananas (counting, ages ≤ 4)
  // One banana = a chunky "smile" crescent lying on its side (stem to the right), ≈ 54 × 26 design units. Layouts: 1 · 2 side
  // by side · 3 a little fan (1 on top, 2 below tilted out) · 4 = 2 + 2 · 5 = 2 · 1 · 2. Counting order: top row L→R, then
  // down. EVERY bananas piece uses the scale of the n = 5 layout (spec.ref), so a banana has the same size for any n; the
  // boxes of two bananas (outline included) are always ≥ 6 px apart at size 112 so the SHADOW shows n separate bananas.
  var BAN = { y: '#FFE07A', d: '#C9A126', l: '#FFF2B8', tip: '#6B4A2B' };
  var BANANA = C3(BAN.y, BAN.d, BAN.l);
  function bananaShape(t) {   // local: centre (0, 0), stem at the right
    t.moveTo(-25, -9);
    t.bezierCurveTo(-21, 19, 12, 20, 24, -3);                 // the round belly (bottom)
    t.quadraticCurveTo(27, -6, 29, -10);                       // up to the stem
    t.lineTo(30.5, -14); t.quadraticCurveTo(28, -17, 25.5, -14.5);
    t.lineTo(22.5, -10.5);
    t.bezierCurveTo(12, -3, -11, -5, -21, -13);                // the inner curve (top)
    t.quadraticCurveTo(-26.5, -14, -25, -9);
    t.closePath();
  }
  var BAN_C = [2, 1];   // visual centre of the shape (used as the rotation pivot)
  // [x, y, rot] per banana, design units
  var BAN_L = {
    1: [[0, 0, -0.12]],
    2: [[-34, 0, -0.1], [34, 0, -0.1]],
    3: [[0, -24, 0], [-36, 22, 0.24], [36, 22, -0.24]],
    4: [[-34, -22, -0.06], [34, -22, -0.06], [-34, 22, -0.06], [34, 22, -0.06]],
    5: [[-34, -42, -0.06], [34, -42, -0.06], [0, 0, -0.06], [-34, 42, -0.06], [34, 42, -0.06]]
  };
  var bananaCache = {};
  // QA fix round: the bananas sit on ONE cream garden tag (the same card for every n, sized for the 5-banana layout, a little
  // string hole at the top), so a 1- or 2-banana piece is a full-size piece; its shadow = the card with light banana marks.
  var BCX0 = -68, BCY0 = -70, BCW = 136, BCH = 132;
  var bananaCard = function (t) { rrect(t, BCX0, BCY0, BCW, BCH, 16); };
  function bananaDef(n) {
    n = Math.max(1, Math.min(5, Math.round(num(n, 1))));
    if (bananaCache[n]) return bananaCache[n];
    var L = BAN_L[n], pts = [], parts = [], boxes = [];
    L.forEach(function (q, i) {
      // rotate about the banana's own centre: shift so the centre is at the origin, rotate, shift back to (x, y)
      var rb = function (t) {
        var c = Math.cos(q[2]), s = Math.sin(q[2]);
        function X(x, y) { x -= BAN_C[0]; y -= BAN_C[1]; return q[0] + x * c - y * s; }
        function Y(x, y) { x -= BAN_C[0]; y -= BAN_C[1]; return q[1] + x * s + y * c; }
        bananaShape({ moveTo: function (x, y) { t.moveTo(X(x, y), Y(x, y)); }, lineTo: function (x, y) { t.lineTo(X(x, y), Y(x, y)); },
          quadraticCurveTo: function (a, b2, x, y) { t.quadraticCurveTo(X(a, b2), Y(a, b2), X(x, y), Y(x, y)); },
          bezierCurveTo: function (a, b2, c2, d, x, y) { t.bezierCurveTo(X(a, b2), Y(a, b2), X(c2, d), Y(c2, d), X(x, y), Y(x, y)); },
          closePath: function () { t.closePath(); } });
      };
      var r = new Rec(); rb(r);
      pts.push([q[0], q[1], q[2]]); parts.push(rb);
      boxes.push({ x0: r.x0 - LW / 2, y0: r.y0 - LW / 2, x1: r.x1 + LW / 2, y1: r.y1 + LW / 2 });
    });
    var marks = function (t) { parts.forEach(function (rb) { rb(t); }); };
    return (bananaCache[n] = { n: n, pts: pts, parts: parts, boxes: boxes, sil: [bananaCard], marks: marks });
  }
  function drawBanana(ctx, key, part, q, o, i, lit) {
    var al = o.alive || 0, tt = o.t || 0;
    if (lit) {   // counted: a white sticker-like ring around this banana
      ctx.save(); ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(214,150,20,0.9)'; ctx.lineWidth = 19; strokeP(ctx, P(key, part));
      ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 14; strokeP(ctx, P(key, part));
      ctx.restore();
    }
    cel(ctx, key, part, BANANA, { s: 4, hl: false, line: '#A07A16', inner: function (x) {
      x.save(); x.translate(q[0], q[1]); x.rotate(q[2]); x.translate(-BAN_C[0], -BAN_C[1]);
      // a ridge line along the banana + a soft light band near the top edge
      x.strokeStyle = rgba(BAN.d, 0.55); x.lineWidth = 1.6; x.beginPath(); x.moveTo(-19, -3); x.bezierCurveTo(-10, 10, 10, 11, 21, -4); x.stroke();
      x.strokeStyle = rgba('#FFFFFF', 0.7); x.lineWidth = 3; x.beginPath(); x.moveTo(-17, -7.5); x.bezierCurveTo(-8, -1, 6, -1, 14, -5); x.stroke();
      // brown stem cap and the little dark tip
      x.fillStyle = BAN.tip; x.beginPath(); x.moveTo(23, -11); x.lineTo(30.5, -14.5); x.quadraticCurveTo(28, -18, 25, -14.5); x.lineTo(22, -10); x.closePath(); x.fill();
      x.fillStyle = mix(BAN.y, BAN.tip, 0.35); x.beginPath(); x.moveTo(20, -10); x.quadraticCurveTo(24, -5, 26, -6); x.lineTo(28, -11); x.quadraticCurveTo(24, -13, 20, -10); x.fill();
      dot(x, -24.5, -11, 2.4, BAN.tip);
      x.restore();
    } });
    if (al > 0.05) {   // a glint that runs from banana to banana
      var ph = (tt * 1.2 - i * 0.22) % 1; if (ph < 0) ph += 1;
      if (ph < 0.35) {
        var k = Math.sin(ph / 0.35 * Math.PI) * al;
        ctx.fillStyle = rgba('#FFFFFF', 0.95 * k); ctx.beginPath(); starPath(ctx, q[0] + 6, q[1] - 8, 8 * k + 0.5, 2.4 * k + 0.2); ctx.fill();
      }
    }
  }
  function drawBananaCard(ctx) {
    var T = { base: '#FFF6E6', dark: '#B89B72', light: '#FFFFFF' };
    cel(ctx, 'bcard', bananaCard, T, { s: 3.5, hl: [BCX0 + 14, BCY0 + 8, 7, 2.4, -0.2] });
    ctx.strokeStyle = rgba('#D9C3A0', 0.9); ctx.lineWidth = 1.4; ctx.setLineDash([3, 3]);
    ctx.beginPath(); rrect(ctx, BCX0 + 4, BCY0 + 4, BCW - 8, BCH - 8, 12); ctx.stroke(); ctx.setLineDash([]);
    // the string hole with a little reinforcing ring
    dot(ctx, 0.75, BCY0 + 7, 5.2, '#F1E2C6'); ctx.strokeStyle = '#B89B72'; ctx.lineWidth = 1.3; ctx.beginPath(); circ(ctx, 0.75, BCY0 + 7, 5.2); ctx.stroke();
    dot(ctx, 0.75, BCY0 + 7, 2.6, '#8C7458');
  }
  function drawBananas(ctx, n, o) {
    var d = bananaDef(n), cnt = o.count == null ? -1 : o.count, al = o.alive || 0, tt = o.t || 0;
    drawBananaCard(ctx);
    d.pts.forEach(function (q, i) {
      var hop = al * Math.max(0, Math.sin(tt * 6 - i * 0.7)) * 3;
      ctx.save(); ctx.translate(0, -hop);
      drawBanana(ctx, 'ban' + d.n + '.' + i, d.parts[i], q, o, i, cnt > i);
      ctx.restore();
    });
  }
  /** banana centres in px relative to the piece centre for a bananas piece of `size` (counting order) */
  function bananaSpots(n, size) {
    var t = { kind: 'bananas', n: n }, d = bananaDef(n), g = geom(t), k = num(size, 112) / 100 * g.k;
    return d.pts.map(function (p, i) {
      var b = d.boxes[i];
      return { x: (p[0] - g.cx) * k, y: (p[1] - g.cy) * k, r: 28 * k, rot: p[2],
        w: (b.x1 - b.x0) * k, h: (b.y1 - b.y0) * k, x0: (b.x0 - g.cx) * k, y0: (b.y0 - g.cy) * k };
    });
  }

  // ================================================================= DOTS tile (1..12)
  // One fixed card for every n (a ten-frame-like 4 × 3 grid sized for 12): dots fill row by row, L→R; empty wells show the
  // free places. Dot radius DR = 9 design units ≈ 9.7 px at 112. The shadow shows the dots as light discs (spec.marks).
  var DCOLS = 4, DROWS = 3, DR = 9, DS = 22, DM = 9;
  var DW = (DCOLS - 1) * DS + 2 * DR + 2 * DM, DH = (DROWS - 1) * DS + 2 * DR + 2 * DM;
  var dotsCache = {};
  var dotTile = function (t) { rrect(t, -DW / 2, -DH / 2, DW, DH, 12); };
  function dotGrid(i) { return [(i % DCOLS - (DCOLS - 1) / 2) * DS, (Math.floor(i / DCOLS) - (DROWS - 1) / 2) * DS]; }
  function dotsDef(n) {
    n = Math.max(0, Math.min(12, Math.round(num(n, 1))));
    if (dotsCache[n]) return dotsCache[n];
    var pts = [], wells = [];
    for (var i = 0; i < DCOLS * DROWS; i++) (i < n ? pts : wells).push(dotGrid(i));
    var marks = function (t) { pts.forEach(function (p) { circ(t, p[0], p[1], DR); }); };
    return (dotsCache[n] = { n: n, W: DW, H: DH, pts: pts, wells: wells, r: DR, tile: dotTile, sil: [dotTile], marks: marks });
  }
  function drawDots(ctx, n, o) {
    var d = dotsDef(n), T = { base: '#FFF6E6', dark: '#B89B72', light: '#FFFFFF' }, red = pal('red'), cnt = o.count == null ? -1 : o.count;
    cel(ctx, 'dt', d.tile, T, { s: 3.5, hl: [-d.W / 2 + 12, -d.H / 2 + 7, 7, 2.4, -0.2] });
    ctx.strokeStyle = rgba('#D9C3A0', 0.9); ctx.lineWidth = 1.4; ctx.setLineDash([3, 3]);
    ctx.beginPath(); rrect(ctx, -d.W / 2 + 4, -d.H / 2 + 4, d.W - 8, d.H - 8, 9); ctx.stroke(); ctx.setLineDash([]);
    d.wells.forEach(function (p) {   // the empty places: soft pressed rings, so the card is a ten-frame-like grid
      dot(ctx, p[0], p[1], d.r * 0.62, 'rgba(184,155,114,0.16)');
      ctx.strokeStyle = 'rgba(184,155,114,0.38)'; ctx.lineWidth = 1.3; ctx.beginPath(); circ(ctx, p[0], p[1], d.r * 0.62); ctx.stroke();
    });
    var bounce = (o.alive || 0);
    d.pts.forEach(function (p, i) {
      var y = p[1] - bounce * Math.max(0, Math.sin((o.t || 0) * 7 - i * 0.6)) * 3;
      if (cnt > i) { dot(ctx, p[0], y, d.r + 2.6, '#FFFFFF'); ctx.strokeStyle = '#FFC93C'; ctx.lineWidth = 2; ctx.beginPath(); circ(ctx, p[0], y, d.r + 2.6); ctx.stroke(); }
      dot(ctx, p[0] + 0.8, y + 1.2, d.r, red.dark);
      dot(ctx, p[0], y, d.r, red.base);
      ctx.strokeStyle = red.dark; ctx.lineWidth = 1.6; ctx.beginPath(); circ(ctx, p[0], y, d.r); ctx.stroke();
      dot(ctx, p[0] - d.r * 0.35, y - d.r * 0.38, d.r * 0.3, 'rgba(255,255,255,0.8)');
    });
  }


  // ================================================================= ANIMAL stickers (garden friends)
  var STK = 5.4;                      // sticker border (each side) in design units ≈ 6 px at 112
  var A = {};
  function C3(b, d, l) { return { base: b, dark: d, light: l }; }
  var AC = {
    lady: C3('#E8604E', '#A8372C', '#F7A496'), dark: C3('#4A4250', '#29232E', '#7A7284'),
    wing: C3('#F7B25E', '#B8722C', '#FFDDB0'), wingLow: C3('#F9CB8C', '#BE8A44', '#FFE7C4'), bfBody: C3('#7A5E4C', '#46352A', '#A68C78'),
    bee: C3('#FFD45A', '#B98E1C', '#FFEDA8'), stripe: '#5E4636', glass: C3('#EEF6FC', '#93A9BC', '#FFFFFF'),
    robin: C3('#AC8A6C', '#6A5040', '#D2B8A0'), breast: C3('#F59056', '#B95A2E', '#FFC4A2'), cream: '#F8F0E3', beakD: C3('#6A5648', '#3E3028', '#9A8678'),
    rabbit: C3('#D6C6B4', '#8F7B67', '#F0E6DA'), pinkIn: '#F2C4C0', nose: '#E59A9C',
    spike: C3('#9E7652', '#5E4028', '#C8A27A'), hface: C3('#F0D9B6', '#A98A62', '#FFF3DE'),
    duck: C3('#FCF9F1', '#A39883', '#FFFFFF'), duckWing: C3('#E4E0D6', '#A39883', '#FFFFFF'), bill: C3('#F9A94A', '#BC6C1C', '#FFD6A2'),
    squirrel: C3('#CD7E48', '#8A4A22', '#EAAE80'), sqBelly: '#F6E4CA', acorn: C3('#BE8E58', '#74522A', '#E0BE8E'), cap: C3('#8C6C48', '#56402A', '#B4946E')
  };
  function face2(ctx, x1, x2, y, r, al, cy, cr, my, mw, line) {   // two eyes + cheeks + smile
    eye(ctx, x1, y, r, al); eye(ctx, x2, y, r, al);
    cheeks(ctx, x1 - (x2 - x1) * 0.45, x2 + (x2 - x1) * 0.45, cy, cr);
    smile(ctx, (x1 + x2) / 2, my, mw, al > 0.3 ? 0.8 * al : 0, line);
  }
  function feetStroke(ctx, b, col, w) { ctx.lineCap = 'round'; ctx.lineJoin = 'round'; stroke(ctx, b, col, w); }

  // --- ladybird (top view, head up: a round red shell with spots, a dark head with big eyes, six little legs)
  A.ladybird = (function () {
    var LEGS = [[-26, -10, -40, -16], [-30, 8, -44, 8], [-26, 26, -38, 36], [26, -10, 40, -16], [30, 8, 44, 8], [26, 26, 38, 36]];
    var legs = LEGS.map(function (q) { return function (t) { t.moveTo(q[0], q[1]); t.lineTo(q[2], q[3]); }; });
    var antL = function (t) { t.moveTo(-6, -38); t.quadraticCurveTo(-10, -50, -18, -53); }, antR = function (t) { t.moveTo(6, -38); t.quadraticCurveTo(10, -50, 18, -53); };
    var knobL = function (t) { circ(t, -18, -53, 4.4); }, knobR = function (t) { circ(t, 18, -53, 4.4); };
    var head = function (t) { ell(t, 0, -30, 21, 15, 0); };
    var body = function (t) { circ(t, 0, 8, 35); };
    var SP = [[-17, -6, 6.5], [18, -4, 6], [-21, 17, 6], [20, 19, 6.5], [-8, 33, 5], [9, 34, 5]];
    return { sil: legs.map(function (b) { return sil(b, 4.6); }).concat([sil(antL, 3.4), sil(antR, 3.4), knobL, knobR, body, head]), draw: function (ctx, o) {
      var al = o.alive || 0, tt = o.t || 0, wg = al * Math.sin(tt * 12) * 2;
      ctx.lineCap = 'round';
      LEGS.forEach(function (q, i) { var w = i % 2 ? wg : -wg; stroke(ctx, function (t) { t.moveTo(q[0], q[1]); t.lineTo(q[2], q[3] + w); }, AC.dark.base, 4.6); });
      stroke(ctx, antL, AC.dark.base, 3.4); stroke(ctx, antR, AC.dark.base, 3.4);
      cel(ctx, 'lb.kl', knobL, AC.dark, { s: 1, hl: false }); cel(ctx, 'lb.kr', knobR, AC.dark, { s: 1, hl: false });
      cel(ctx, 'lb.b', body, AC.lady, { s: 6, hl: [-16, -14, 9, 5, -0.6], inner: function (x) {
        SP.forEach(function (q) { dot(x, q[0], q[1], q[2], AC.dark.base); });
        x.strokeStyle = AC.dark.base; x.lineWidth = 2.6; x.beginPath(); x.moveTo(0, -24); x.lineTo(0, 44); x.stroke();
      } });
      cel(ctx, 'lb.h', head, AC.dark, { s: 3, hl: [-10, -38, 5, 2, -0.3], line: AC.dark.dark });
      dot(ctx, -8.5, -31, 6.4, '#FFFFFF'); dot(ctx, 8.5, -31, 6.4, '#FFFFFF');
      eye(ctx, -8, -30.5, 3.9, al); eye(ctx, 8, -30.5, 3.9, al);
      oval(ctx, -15, -23, 3.6, 2.2, 0, rgba(CHEEK, 0.9)); oval(ctx, 15, -23, 3.6, 2.2, 0, rgba(CHEEK, 0.9));
      smile(ctx, 0, -22.5, 4, al > 0.3 ? 0.8 : 0, '#FFFFFF');
    } };
  })();
  // --- butterfly (front view: two big upper wings, two round lower wings, a little body, curly antennae)
  A.butterfly = (function () {
    var uL = function (t) { ell(t, -25, -14, 25, 20, -0.55); }, uR = function (t) { ell(t, 25, -14, 25, 20, 0.55); };
    var lL = function (t) { ell(t, -18, 17, 15, 17, 0.5); }, lR = function (t) { ell(t, 18, 17, 15, 17, -0.5); };
    var body = function (t) { ell(t, 0, 6, 6.5, 26, 0); };
    var head = function (t) { circ(t, 0, -24, 10); };
    var aL = function (t) { t.moveTo(-3, -32); t.quadraticCurveTo(-6, -44, -15, -48); }, aR = function (t) { t.moveTo(3, -32); t.quadraticCurveTo(6, -44, 15, -48); };
    var kL = function (t) { circ(t, -15, -48, 3.8); }, kR = function (t) { circ(t, 15, -48, 3.8); };
    function wingDots(x, sg) { [[30, -22, 3.6], [40, -10, 2.8], [22, 24, 3]].forEach(function (q) { dot(x, sg * q[0], q[1], q[2], 'rgba(255,248,232,0.9)'); }); }
    return { sil: [sil(aL, 3), sil(aR, 3), kL, kR, uL, uR, lL, lR, body, head], draw: function (ctx, o) {
      var al = o.alive || 0, fl = al * Math.abs(Math.sin((o.t || 0) * 7)) * 0.32;
      ctx.lineCap = 'round';
      stroke(ctx, aL, AC.bfBody.base, 3); stroke(ctx, aR, AC.bfBody.base, 3);
      cel(ctx, 'bf.kl', kL, AC.bfBody, { s: 1, hl: false }); cel(ctx, 'bf.kr', kR, AC.bfBody, { s: 1, hl: false });
      [-1, 1].forEach(function (sg) {
        ctx.save(); ctx.scale(1 - fl, 1);
        cel(ctx, sg < 0 ? 'bf.ll' : 'bf.lr', sg < 0 ? lL : lR, AC.wingLow, { s: 3, hl: false, inner: function (x) { oval(x, sg * 20, 20, 7, 8, sg * -0.5, rgba(AC.wing.base, 0.7)); } });
        cel(ctx, sg < 0 ? 'bf.ul' : 'bf.ur', sg < 0 ? uL : uR, AC.wing, { s: 4, hl: [sg * 18, -22, 6, 3, sg * -0.5], inner: function (x) {
          x.strokeStyle = rgba(AC.wing.dark, 0.85); x.lineWidth = 5; x.beginPath(); ell(x, sg * 25, -14, 25, 20, sg * 0.55); x.stroke();
          oval(x, sg * 22, -10, 9, 7, sg * 0.5, rgba(AC.wing.light, 0.8));
        } });
        wingDots(ctx, sg);
        ctx.restore();
      });
      cel(ctx, 'bf.b', body, AC.bfBody, { s: 2, hl: false, inner: function (x) {
        x.strokeStyle = rgba(AC.bfBody.light, 0.6); x.lineWidth = 1.3; x.beginPath(); for (var y = -8; y < 30; y += 7) { x.moveTo(-5, y); x.lineTo(5, y); } x.stroke();
      } });
      cel(ctx, 'bf.h', head, AC.bfBody, { s: 2, hl: [-4, -29, 2.6, 1.6, -0.4] });
      eye(ctx, -3.8, -25, 2.5, al); eye(ctx, 3.8, -25, 2.5, al);
      oval(ctx, -6.5, -20, 2, 1.3, 0, rgba(CHEEK, 0.9)); oval(ctx, 6.5, -20, 2, 1.3, 0, rgba(CHEEK, 0.9));
    } };
  })();
  // --- bee (side view facing right: a round striped body, see-through wings up top, a tiny stinger, antennae)
  A.bee = (function () {
    var body = function (t) { ell(t, -2, 8, 33, 26, 0); };
    var sting = function (t) { rpoly(t, [[-33, 2], [-53, 9], [-33, 16]], 2); };
    var wB = function (t) { ell(t, -17, -26, 13, 21, -0.55); }, wF = function (t) { ell(t, 8, -29, 13, 21, 0.45); };
    var aA = function (t) { t.moveTo(18, -12); t.quadraticCurveTo(24, -30, 34, -38); }, aB = function (t) { t.moveTo(25, -8); t.quadraticCurveTo(38, -20, 47, -24); };
    var kA = function (t) { circ(t, 34, -38, 4.4); }, kB = function (t) { circ(t, 47, -24, 4.4); };
    var legs = function (t) { t.moveTo(-10, 32); t.lineTo(-12, 39); t.moveTo(4, 33); t.lineTo(4, 40); };
    return { sil: [sil(aA, 3), sil(aB, 3), kA, kB, sil(legs, 4), sting, wB, body, wF], draw: function (ctx, o) {
      var al = o.alive || 0, buzz = al * Math.sin((o.t || 0) * 30) * 0.18;
      ctx.lineCap = 'round';
      stroke(ctx, legs, AC.stripe, 4);
      stroke(ctx, aA, AC.stripe, 3); stroke(ctx, aB, AC.stripe, 3);
      cel(ctx, 'be.ka', kA, AC.dark, { s: 1, hl: false }); cel(ctx, 'be.kb', kB, AC.dark, { s: 1, hl: false });
      ctx.save(); rotAbout(ctx, -10, -8, -buzz); cel(ctx, 'be.wb', wB, AC.glass, { s: 2, hl: false, inner: function (x) { x.strokeStyle = rgba(AC.glass.dark, 0.45); x.lineWidth = 1.2; x.beginPath(); x.moveTo(-12, -10); x.lineTo(-21, -38); x.stroke(); } }); ctx.restore();
      cel(ctx, 'be.st', sting, AC.dark, { s: 1, hl: false });
      cel(ctx, 'be.b', body, AC.bee, { s: 6, hl: [-12, -6, 8, 4, -0.3], line: '#9C7614', inner: function (x) {
        x.fillStyle = AC.stripe;
        [[-22, 9], [-4, 10]].forEach(function (q) { x.beginPath(); x.moveTo(q[0], -24); x.quadraticCurveTo(q[0] + 6, 8, q[0], 40); x.lineTo(q[0] + q[1], 40); x.quadraticCurveTo(q[0] + q[1] + 6, 8, q[0] + q[1], -24); x.closePath(); x.fill(); });
      } });
      ctx.save(); rotAbout(ctx, 0, -6, buzz); ctx.globalAlpha *= 0.88;
      cel(ctx, 'be.wf', wF, AC.glass, { s: 2, hl: [4, -36, 3, 6, 0.45], inner: function (x) { x.strokeStyle = rgba(AC.glass.dark, 0.45); x.lineWidth = 1.2; x.beginPath(); x.moveTo(3, -12); x.lineTo(12, -44); x.stroke(); } });
      ctx.restore();
      eye(ctx, 18, 2, 4.8, al);
      oval(ctx, 20, 13, 4, 2.4, 0, rgba(CHEEK, 0.9));
      smile(ctx, 26, 11, 4, al > 0.3 ? 0.8 : 0, '#7A5A1C');
    } };
  })();
  // --- bird (a robin, side view facing right: a round brown body, an orange breast, a perky tail, thin legs)
  A.bird = (function () {
    var tail = function (t) { rpoly(t, [[-22, 8], [-58, -20], [-50, -31], [-14, -6]], [4, 4, 4, 4]); };
    var body = function (t) { ell(t, 0, 2, 32, 30, 0); };
    var beak = function (t) { rpoly(t, [[27, -15], [48, -9], [27, -3]], 1.6); };
    var legs = function (t) { t.moveTo(-6, 30); t.lineTo(-9, 48); t.lineTo(0, 49); t.moveTo(8, 30); t.lineTo(8, 48); t.lineTo(17, 49); };
    var wing = function (t) { ell(t, -11, 6, 19, 13, -0.3); };
    return { sil: [sil(legs, 3.6), tail, body, beak], draw: function (ctx, o) {
      var al = o.alive || 0, tt = o.t || 0, hop = al * Math.max(0, Math.sin(tt * 7)) * 4, flick = al * Math.sin(tt * 9) * 0.2;
      feetStroke(ctx, legs, AC.beakD.base, 3.6);
      ctx.save(); ctx.translate(0, -hop);
      ctx.save(); rotAbout(ctx, -18, -2, flick); cel(ctx, 'bd.t', tail, AC.robin, { s: 2.5, hl: false, inner: function (x) {
        x.strokeStyle = rgba(AC.robin.dark, 0.5); x.lineWidth = 1.3; x.beginPath(); x.moveTo(-22, 0); x.lineTo(-52, -24); x.stroke();
      } }); ctx.restore();
      cel(ctx, 'bd.b', body, AC.robin, { s: 6, hl: [-8, -18, 8, 4, -0.4], inner: function (x) {
        x.fillStyle = AC.breast.base; x.beginPath(); ell(x, 15, 6, 20, 21, -0.2); x.fill();
        x.fillStyle = rgba(AC.breast.light, 0.6); x.beginPath(); ell(x, 14, 0, 9, 7, -0.2); x.fill();
        x.fillStyle = AC.cream; x.beginPath(); ell(x, 4, 27, 20, 10, 0); x.fill();
      } });
      cel(ctx, 'bd.w', wing, C3(mix(AC.robin.base, AC.robin.dark, 0.18), AC.robin.dark, AC.robin.light), { s: 2.5, hl: false, lw: 2.2, inner: function (x) {
        x.strokeStyle = rgba(AC.robin.dark, 0.55); x.lineWidth = 1.3; x.beginPath(); x.moveTo(-22, 10); x.quadraticCurveTo(-12, 16, -2, 12); x.moveTo(-24, 4); x.quadraticCurveTo(-14, 10, -4, 6); x.stroke();
      } });
      cel(ctx, 'bd.k', beak, AC.beakD, { s: 1.2, hl: false });
      eye(ctx, 16, -11, 4.6, al);
      oval(ctx, 21, -1, 3.4, 2.2, 0, rgba(CHEEK, 0.85));
      ctx.restore();
    } };
  })();
  // --- rabbit (sitting, front view: two long ears with pink insides, a round head, a pear body, big feet)
  A.rabbit = (function () {
    var eL = function (t) { ell(t, -15, -37, 9.5, 24, -0.26); }, eR = function (t) { ell(t, 15, -37, 9.5, 24, 0.26); };
    var head = function (t) { ell(t, 0, -6, 25, 21, 0); };
    var body = function (t) { ell(t, 0, 26, 25, 22, 0); };
    var core = function (t) { ell(t, 0, 10, 20, 20, 0); };
    var fL = function (t) { ell(t, -15, 46, 12, 6.5, 0); }, fR = function (t) { ell(t, 15, 46, 12, 6.5, 0); };
    return { sil: [eL, eR, core, body, fL, fR, head], draw: function (ctx, o) {
      var al = o.alive || 0, tw = al * Math.sin((o.t || 0) * 7) * 0.22, c = AC.rabbit;
      cel(ctx, 'rb.el', eL, c, { s: 2.5, hl: false, inner: function (x) { oval(x, -15, -36, 4.6, 17, -0.26, AC.pinkIn); } });
      ctx.save(); rotAbout(ctx, 12, -16, tw);
      cel(ctx, 'rb.er', eR, c, { s: 2.5, hl: false, inner: function (x) { oval(x, 15, -36, 4.6, 17, 0.26, AC.pinkIn); } });
      ctx.restore();
      cel(ctx, 'rb.b', body, c, { s: 5, hl: false, inner: function (x) { oval(x, 0, 30, 14, 15, 0, AC.cream); } });
      cel(ctx, 'rb.fl', fL, c, { s: 1.5, hl: false, inner: function (x) { dot(x, -15, 46, 3, AC.pinkIn); } });
      cel(ctx, 'rb.fr', fR, c, { s: 1.5, hl: false, inner: function (x) { dot(x, 15, 46, 3, AC.pinkIn); } });
      part(ctx, 'rb.pl', function (t) { ell(t, -9, 24, 6, 7, 0); }, c.light, c.dark, 2); part(ctx, 'rb.pr', function (t) { ell(t, 9, 24, 6, 7, 0); }, c.light, c.dark, 2);
      cel(ctx, 'rb.h', head, c, { s: 4, hl: [-12, -18, 6, 3, -0.5], inner: function (x) { oval(x, 0, 2, 11, 8, 0, rgba(AC.cream, 0.9)); } });
      eye(ctx, -9.5, -8, 4.6, al); eye(ctx, 9.5, -8, 4.6, al);
      cheeks(ctx, -16, 16, 1, 4.2);
      ctx.fillStyle = AC.nose; ctx.beginPath(); ctx.moveTo(-3.4, -0.5); ctx.quadraticCurveTo(0, -3, 3.4, -0.5); ctx.quadraticCurveTo(0, 4, -3.4, -0.5); ctx.fill();
      ctx.strokeStyle = '#8A6A5E'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(0, 4.5); ctx.moveTo(-4, 6); ctx.quadraticCurveTo(-2, 8, 0, 4.5); ctx.quadraticCurveTo(2, 8, 4, 6); ctx.stroke();
      ctx.strokeStyle = rgba(c.dark, 0.45); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-8, 3); ctx.lineTo(-20, 1); ctx.moveTo(-8, 5); ctx.lineTo(-19, 6.5); ctx.moveTo(8, 3); ctx.lineTo(20, 1); ctx.moveTo(8, 5); ctx.lineTo(19, 6.5); ctx.stroke();
    } };
  })();
  // --- hedgehog (side view facing right: a spiky dome, a pointy cream face with a button nose, tiny feet)
  A.hedgehog = (function () {
    var CX = -6, CY = 14, N_SP = 8;
    var spikes = function (t) {
      t.moveTo(-46, 18);
      for (var i = 0; i <= N_SP * 2; i++) {
        var a = Math.PI + i / (N_SP * 2) * Math.PI * 0.86, r = i % 2 ? 54 : 34;
        t.lineTo(CX + Math.cos(a) * r, CY + Math.sin(a) * r * 0.95);
      }
      t.lineTo(22, 20); t.closePath();
    };
    var face = function (t) { rpoly(t, [[6, -18], [30, -4], [47, 7], [44, 15], [12, 26], [-2, 10]], [10, 10, 6, 5, 9, 6]); };
    var belly = function (t) { ell(t, -4, 20, 36, 11, 0); };
    var fA = function (t) { ell(t, -24, 30, 7.5, 5, 0); }, fB = function (t) { ell(t, 12, 30, 7.5, 5, 0); };
    var nose = function (t) { circ(t, 47, 9, 4.6); };
    return { sil: [fA, fB, belly, spikes, face, nose], draw: function (ctx, o) {
      var al = o.alive || 0, sn = al * Math.sin((o.t || 0) * 10) * 1.2;
      cel(ctx, 'hh.fa', fA, AC.hface, { s: 1.2, hl: false }); cel(ctx, 'hh.fb', fB, AC.hface, { s: 1.2, hl: false });
      cel(ctx, 'hh.be', belly, AC.hface, { s: 2, hl: false });
      cel(ctx, 'hh.s', spikes, AC.spike, { s: 5, hl: false, line: AC.spike.dark, inner: function (x) {
        x.strokeStyle = rgba(AC.spike.light, 0.8); x.lineWidth = 1.8; x.beginPath();
        for (var i = 0; i < 14; i++) {
          var a = Math.PI * 1.08 + i / 13 * Math.PI * 0.72, r0 = 14 + (i % 3) * 5;
          x.moveTo(CX + Math.cos(a) * r0, CY + Math.sin(a) * r0); x.lineTo(CX + Math.cos(a + 0.12) * (r0 + 14), CY + Math.sin(a + 0.12) * (r0 + 14));
        }
        x.stroke();
      } });
      ctx.save(); ctx.translate(sn * 0.4, 0);
      cel(ctx, 'hh.f', face, AC.hface, { s: 3, hl: [16, -6, 5, 2.4, 0.5] });
      cel(ctx, 'hh.n', nose, AC.dark, { s: 1, hl: [46, 7.5, 1.4, 1, 0] });
      part(ctx, 'hh.ear', function (t) { circ(t, 12, -12, 5.4); }, AC.hface.dark, AC.spike.dark, 1.8);
      eye(ctx, 26, -1, 4.2, al);
      oval(ctx, 28, 9, 3.6, 2.2, 0, rgba(CHEEK, 0.9));
      ctx.strokeStyle = '#6E4F3A'; ctx.lineWidth = 1.8; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(34, 14); ctx.quadraticCurveTo(38, 17 + al * 2, 42, 14); ctx.stroke();
      ctx.restore();
    } };
  })();
  // --- duck (side view facing right: a white boat-shaped body, a perky tail, an orange bill and webbed feet)
  A.duck = (function () {
    var body = function (t) {
      t.moveTo(-44, -12); t.quadraticCurveTo(-38, 2, -30, 2); t.bezierCurveTo(-14, -4, 18, -4, 30, 6);
      t.bezierCurveTo(36, 20, 22, 34, 0, 34); t.bezierCurveTo(-26, 34, -42, 22, -44, -12); t.closePath();
    };
    var neck = function (t) { rrect(t, 6, -22, 21, 30, 10); };
    var head = function (t) { circ(t, 18, -26, 16); };
    var bill = function (t) { rpoly(t, [[29, -27], [47, -24], [46, -16], [29, -17]], [2, 5, 4, 2]); };
    var legs = function (t) { t.moveTo(-6, 33); t.lineTo(-6, 41); t.moveTo(9, 33); t.lineTo(9, 41); };
    var fA = function (t) { rpoly(t, [[-12, 44], [4, 44], [-6, 38]], 2); }, fB = function (t) { rpoly(t, [[3, 44], [19, 44], [9, 38]], 2); };
    var wing = function (t) { t.moveTo(-26, 4); t.bezierCurveTo(-14, -4, 8, 0, 12, 12); t.bezierCurveTo(2, 22, -20, 20, -26, 4); t.closePath(); };
    return { sil: [sil(legs, 4.4), fA, fB, body, neck, head, bill], draw: function (ctx, o) {
      var al = o.alive || 0, tt = o.t || 0, nod = al * Math.sin(tt * 6) * 0.1, wf = al * Math.abs(Math.sin(tt * 8)) * 0.35;
      feetStroke(ctx, legs, AC.bill.dark, 4.4); feetStroke(ctx, legs, AC.bill.base, 1.6);
      cel(ctx, 'dk.fa', fA, AC.bill, { s: 1, hl: false }); cel(ctx, 'dk.fb', fB, AC.bill, { s: 1, hl: false });
      cel(ctx, 'dk.b', body, AC.duck, { s: 6, hl: [-8, 4, 10, 3, -0.1] });
      ctx.save(); rotAbout(ctx, -24, 6, -wf);
      cel(ctx, 'dk.w', wing, AC.duckWing, { s: 2.5, hl: false, lw: 2.4, inner: function (x) {
        x.strokeStyle = rgba(AC.duckWing.dark, 0.5); x.lineWidth = 1.3; x.beginPath(); x.moveTo(-18, 8); x.quadraticCurveTo(-6, 12, 4, 10); x.moveTo(-16, 14); x.quadraticCurveTo(-6, 17, 2, 15); x.stroke();
      } });
      ctx.restore();
      ctx.save(); rotAbout(ctx, 16, 6, nod);
      cel(ctx, 'dk.n', neck, AC.duck, { s: 3, hl: false, line: false });
      cel(ctx, 'dk.h', head, AC.duck, { s: 3, hl: [10, -35, 5, 2.6, -0.5] });
      ctx.strokeStyle = AC.duck.dark; ctx.lineWidth = LW; ctx.beginPath(); ctx.moveTo(6.2, -12); ctx.lineTo(6.2, -2); ctx.moveTo(26.8, -14); ctx.lineTo(26.8, -1); ctx.stroke();
      cel(ctx, 'dk.k', bill, AC.bill, { s: 1.6, hl: [36, -24, 4, 1.2, 0.1], inner: function (x) { x.strokeStyle = rgba(AC.bill.dark, 0.6); x.lineWidth = 1.2; x.beginPath(); x.moveTo(30, -21.5); x.lineTo(45, -20); x.stroke(); } });
      eye(ctx, 20, -29, 4.4, al);
      oval(ctx, 22, -18, 3.4, 2, 0, rgba(CHEEK, 0.9));
      ctx.restore();
    } };
  })();
  // --- squirrel (sitting, side view facing right: a huge bushy curled tail behind, holding an acorn)
  A.squirrel = (function () {
    var tail = function (t) {
      t.moveTo(-2, 42); t.bezierCurveTo(-54, 48, -64, -12, -42, -38); t.bezierCurveTo(-30, -56, -2, -56, -4, -36);
      t.bezierCurveTo(-6, -24, -22, -30, -24, -14); t.bezierCurveTo(-26, 2, -14, 20, -2, 24); t.closePath();
    };
    var body = function (t) { ell(t, 10, 20, 20, 25, 0.15); };
    var head = function (t) { circ(t, 20, -14, 17); };
    var snout = function (t) { ell(t, 33, -9, 9, 7.5, 0.1); };
    var ear = function (t) { rpoly(t, [[10, -26], [12, -42], [20, -28]], 3); };
    var foot = function (t) { ell(t, 16, 44, 11, 5, 0); };
    var nut = function (t) { ell(t, 32, 14, 7.5, 8.5, 0); }, cap = function (t) { ell(t, 32, 7, 8.5, 5, 0); };
    return { sil: [tail, ear, body, foot, head, snout, nut, cap], draw: function (ctx, o) {
      var al = o.alive || 0, tt = o.t || 0, sw = al * Math.sin(tt * 4) * 0.1, c = AC.squirrel;
      ctx.save(); rotAbout(ctx, -4, 38, sw);
      cel(ctx, 'sq.t', tail, c, { s: 6, hl: false, inner: function (x) {
        x.fillStyle = rgba(c.light, 0.75); x.beginPath(); x.moveTo(-8, 34); x.bezierCurveTo(-44, 36, -50, -8, -36, -30); x.bezierCurveTo(-28, -42, -14, -44, -12, -38);
        x.bezierCurveTo(-22, -36, -34, -24, -32, -8); x.bezierCurveTo(-30, 10, -18, 26, -8, 34); x.fill();
        x.strokeStyle = rgba(c.dark, 0.4); x.lineWidth = 1.4; x.beginPath(); x.moveTo(-40, 10); x.lineTo(-48, 6); x.moveTo(-44, -14); x.lineTo(-52, -16); x.moveTo(-30, -44); x.lineTo(-34, -50); x.stroke();
      } });
      ctx.restore();
      cel(ctx, 'sq.e', ear, c, { s: 1.5, hl: false, inner: function (x) { oval(x, 14, -30, 2.4, 5, 0.1, AC.pinkIn); } });
      cel(ctx, 'sq.b', body, c, { s: 5, hl: false, inner: function (x) { oval(x, 16, 24, 11, 17, 0.15, AC.sqBelly); } });
      cel(ctx, 'sq.f', foot, c, { s: 1.5, hl: false });
      cel(ctx, 'sq.h', head, c, { s: 4, hl: [12, -24, 5, 2.6, -0.5] });
      cel(ctx, 'sq.s', snout, C3(AC.sqBelly, c.dark, '#FFFFFF'), { s: 1.5, hl: false });
      cel(ctx, 'sq.n', nut, AC.acorn, { s: 2, hl: [29, 11, 2, 3, 0] });
      cel(ctx, 'sq.c', cap, AC.cap, { s: 1.5, hl: false, inner: function (x) { x.strokeStyle = rgba(AC.cap.dark, 0.6); x.lineWidth = 1; x.beginPath(); x.moveTo(26, 7); x.lineTo(38, 7); x.moveTo(28, 4); x.lineTo(36, 4); x.stroke(); } });
      part(ctx, 'sq.pw', function (t) { ell(t, 25, 12, 5, 4, -0.4); }, c.base, c.dark, 2);
      dot(ctx, 41, -11, 2.8, '#4A3A40');
      eye(ctx, 24, -17, 4.3, al);
      oval(ctx, 27, -6, 3.2, 2, 0, rgba(CHEEK, 0.9));
    } };
  })();
  // --- unknown animal → a friendly round bear-ish face so nothing ever breaks
  A._generic = (function () {
    var head = function (t) { circ(t, 0, 0, 40); }, eL = function (t) { circ(t, -28, -30, 13); }, eR = function (t) { circ(t, 28, -30, 13); };
    return { sil: [eL, eR, head], draw: function (ctx, o) {
      var c = C3('#D9B48C', '#9A7450', '#F2DCC2');
      cel(ctx, 'ge.l', eL, c, { s: 2, hl: false }); cel(ctx, 'ge.r', eR, c, { s: 2, hl: false }); cel(ctx, 'ge.h', head, c, { s: 5 });
      eye(ctx, -14, -6, 5, o.alive); eye(ctx, 14, -6, 5, o.alive); oval(ctx, 0, 10, 7, 5, 0, '#5A3A30'); cheeks(ctx, -24, 24, 10, 5);
    } };
  })();

  // ================================================================= GLYPH (font text)
  var GEX = 0.7, GEY = 1.0, GD = 4, GLW = LW * 1.3;   // GLW = glyph outer stroke width (outline GLW/2 outside)           // extrusion direction and steps (design units)
  var measureCtx = null;
  function mctx() {
    if (measureCtx !== null) return measureCtx || null;
    try {
      if (typeof document !== 'undefined' && document.createElement) { var c = document.createElement('canvas'); measureCtx = c.getContext('2d') || false; }
      else if (typeof OffscreenCanvas !== 'undefined') measureCtx = new OffscreenCanvas(4, 4).getContext('2d') || false;
      else measureCtx = false;
    } catch (e) { measureCtx = false; }
    return measureCtx || null;
  }
  function glyphText(t) { var s = t.text != null ? String(t.text) : t.n != null ? String(t.n) : '?'; return s.length ? s : '?'; }
  function glyphMetrics(txt) {
    var m = mctx(), r = null;
    if (m && m.measureText) {
      m.font = GLYPH_FONT; m.textAlign = 'center'; m.textBaseline = 'alphabetic';
      var q = m.measureText(txt);
      if (q && q.actualBoundingBoxAscent != null && isFinite(q.actualBoundingBoxLeft)) r = { l: -q.actualBoundingBoxLeft, r: q.actualBoundingBoxRight, t: -q.actualBoundingBoxAscent, b: q.actualBoundingBoxDescent };
    }
    if (!r) {   // node / old engine estimate
      var w = 0, desc = /[gjpqy]/.test(txt) ? 20 : 0;
      for (var i = 0; i < txt.length; i++) w += /[MWmw]/.test(txt[i]) ? 86 : /[Iil1.,!|]/.test(txt[i]) ? 34 : 64;
      r = { l: -w / 2, r: w / 2, t: /[a-z]/.test(txt) && !/[A-Z0-9bdfhklt]/.test(txt) ? -52 : -72, b: desc };
    }
    return r;
  }
  function textOn(g) { g.font = GLYPH_FONT; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; g.lineCap = 'round'; }
  function drawGlyph(ctx, t, o) {
    var txt = glyphText(t), c = t.color ? pal(t.color) : C3('#8FA6C9', '#5A6E94', '#C9D6EA'), L = t.color ? lineOf(c) : c.dark;
    textOn(ctx);
    ctx.strokeStyle = L; ctx.lineWidth = GLW;
    for (var d = GD; d >= 0; d--) ctx.strokeText(txt, d * GEX, d * GEY);
    ctx.fillStyle = c.base;
    for (d = GD; d >= 1; d--) ctx.fillText(txt, d * GEX, d * GEY);
    ctx.fillStyle = rgba(c.dark, 0.35); ctx.fillText(txt, GD * GEX, GD * GEY);
    ctx.lineWidth = LW * 0.9; ctx.strokeText(txt, 0, 0);
    var m = glyphMetrics(txt), gr = ctx.createLinearGradient(0, m.t, 0, m.b);
    gr.addColorStop(0, '#FFFFFF'); gr.addColorStop(0.45, '#FFF8EC'); gr.addColorStop(1, '#F1E3CC');
    ctx.fillStyle = gr; ctx.fillText(txt, 0, 0);
    if (o.alive > 0.05) { ctx.fillStyle = rgba('#FFFFFF', 0.7 * o.alive); ctx.beginPath(); starPath(ctx, m.r - 4, m.t + 6, 7, 2.6); ctx.fill(); }
  }
  function starPath(t, x, y, R, r) { var p = starPts(R, r, 4); t.moveTo(x + p[0][0], y + p[0][1]); for (var i = 1; i < p.length; i++) t.lineTo(x + p[i][0], y + p[i][1]); t.closePath(); }

  // ================================================================= specs, geometry
  function thingKey(t) { t = t || {}; return [t.kind, t.obj, t.color, t.shape, t.n, t.animal, t.text].join('|'); }
  function silKey(t) {
    t = t || {};
    switch (t.kind) {
      case 'obj': return 'o|' + (OBJ[t.obj] ? t.obj : 'can');
      case 'shape': return 's|' + (SHAPE_B[t.shape] ? t.shape : 'circle');
      case 'bananas': case 'bunch': return 'c|' + bananaDef(t.n).n;
      case 'dots': return 'd|' + dotsDef(t.n).n;
      case 'animal': return 'a|' + (A[t.animal] && t.animal !== '_generic' ? t.animal : '_generic');
      case 'glyph': return 'g|' + glyphText(t);
      default: return 'x';
    }
  }
  var MISSING = { sil: [function (t) { rrect(t, -45, -45, 90, 90, 20); }], grow: LW, draw: function (ctx) {
    cel(ctx, 'x.box', MISSING.sil[0], NEUTRAL, { s: 5 }); dot(ctx, 0, 0, 8, NEUTRAL.dark);
  } };
  var specCache = {};
  function spec(t) {
    var k = silKey(t), s = specCache[k];
    if (s) return s;
    t = t || {};
    if (t.kind === 'obj') { var o = OBJ[t.obj] || OBJ.can; s = { sil: o.sil, grow: LW, draw: function (ctx, th, op) { o.draw(ctx, pal(th.color), op); } }; }
    else if (t.kind === 'shape') { var sh = SHAPE_B[t.shape] ? t.shape : 'circle'; s = { sil: [SHAPE_B[sh]], grow: LW, draw: function (ctx, th, op) { drawShapeTile(ctx, sh, pal(th.color), op); } }; }
    else if (t.kind === 'bananas' || t.kind === 'bunch') { var bd = bananaDef(t.n); s = { sil: bd.sil, grow: LW, marks: bd.marks, draw: function (ctx, th, op) { drawBananas(ctx, bd.n, op); } }; }
    else if (t.kind === 'dots') { var dd = dotsDef(t.n); s = { sil: dd.sil, grow: LW, marks: dd.marks, draw: function (ctx, th, op) { drawDots(ctx, dd.n, op); } }; }
    else if (t.kind === 'animal') {
      var an = A[t.animal] && t.animal !== '_generic' ? A[t.animal] : A._generic;
      s = { sil: an.sil, grow: LW + 2 * STK, sticker: true, draw: function (ctx, th, op) { drawSticker(ctx, s); an.draw(ctx, op); } };
    }
    else if (t.kind === 'glyph') { var tx = glyphText(t); s = { text: tx, grow: GLW, draw: function (ctx, th, op) { drawGlyph(ctx, th, op); } }; }
    else s = MISSING;
    return (specCache[k] = s);
  }
  function drawSticker(ctx, s) {   // white die-cut border with a thin warm-grey edge
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    silPaint(ctx, s, '#D8D0C4', 0);
    silPaint(ctx, s, '#FFFFFF', -2.4);
  }
  /** paint the silhouette opaque in `col` (fill + grow stroke); extra adds to the stroke width. face (glyphs only): the FRONT
   *  face alone (no outer outline, no extrusion copies) — the shadow of a letter / number keeps its counters and apertures open. */
  var FACE_W = 0.35 * GLW;
  function silPaint(g, s, col, extra, face) {
    extra = extra || 0;
    g.fillStyle = col; g.strokeStyle = col; g.lineJoin = 'round'; g.lineCap = 'round';
    if (s.text && face) {
      textOn(g); g.fillStyle = col; g.strokeStyle = col; g.lineWidth = Math.max(0.1, FACE_W + extra);
      g.fillText(s.text, 0, 0); g.strokeText(s.text, 0, 0);
      return;
    }
    if (s.text) {
      textOn(g); g.fillStyle = col; g.strokeStyle = col; g.lineWidth = Math.max(0.1, s.grow + extra);
      for (var d = 0; d <= GD; d++) { g.fillText(s.text, d * GEX, d * GEY); g.strokeText(s.text, d * GEX, d * GEY); }
      return;
    }
    for (var i = 0; i < s.sil.length; i++) {
      var e = s.sil[i], b = typeof e === 'function' ? e : e.b, open = typeof e !== 'function', key = 'sil' + i + '|' + silKeyOf(s);
      var p = P(key, b);
      if (open) { g.lineWidth = Math.max(0.1, e.w + (s.grow - LW) + extra); strokeP(g, p); }
      else { fillP(g, p); g.lineWidth = Math.max(0.1, s.grow + extra); strokeP(g, p); }
    }
  }
  function silKeyOf(s) { if (!s._k) { s._k = 'k' + (++silKeyOf.n); } return s._k; }
  silKeyOf.n = 0;
  /** stroke only the silhouette outline paths (for the dashed rim) */
  function silStroke(g, s, w, face) {
    g.lineJoin = 'round'; g.lineCap = 'round';
    if (s.text && face) { textOn(g); g.lineWidth = Math.max(0.1, w - s.grow + FACE_W); g.strokeText(s.text, 0, 0); return; }
    if (s.text) { textOn(g); g.lineWidth = w; g.strokeText(s.text, 0, 0); g.strokeText(s.text, GD * GEX, GD * GEY); return; }
    for (var i = 0; i < s.sil.length; i++) {
      var e = s.sil[i], b = typeof e === 'function' ? e : e.b, open = typeof e !== 'function';
      g.lineWidth = open ? e.w + (s.grow - LW) + w : w;
      strokeP(g, P('sil' + i + '|' + silKeyOf(s), b));
    }
  }
  var geomCache = {};
  function geom(t) {
    var k = silKey(t), gm = geomCache[k];
    if (gm) return gm;
    var s = spec(t), x0, y0, x1, y1;
    if (s.text) {
      var m = glyphMetrics(s.text), e = s.grow / 2;
      x0 = m.l - e; x1 = m.r + GD * GEX + e; y0 = m.t - e; y1 = m.b + GD * GEY + e;
    } else {
      x0 = 1e9; y0 = 1e9; x1 = -1e9; y1 = -1e9;
      s.sil.forEach(function (en) {
        var r = new Rec(), open = typeof en !== 'function';
        (open ? en.b : en)(r);
        var g2 = open ? (en.w + s.grow - LW) / 2 : s.grow / 2;
        x0 = Math.min(x0, r.x0 - g2); y0 = Math.min(y0, r.y0 - g2); x1 = Math.max(x1, r.x1 + g2); y1 = Math.max(y1, r.y1 + g2);
      });
    }
    var w = x1 - x0, h = y1 - y0;
    // s.ref: a reference thing whose scale is shared (bananas: every n uses the n = 5 scale → constant banana radius)
    var den = Math.max(w, h, 1); if (s.ref) { var rg = geom(s.ref); den = Math.max(den, 100 / rg.k); }
    gm = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: w, h: h, k: 100 / den };
    // a glyph measured before a canvas existed is re-measured later
    if (!(s.text && !mctx())) geomCache[k] = gm;
    return gm;
  }
  function pieceBox(t, size) {
    var g = geom(t || {}), s = num(size, 100) / 100 * g.k;
    return { w: g.w * s, h: g.h * s };
  }

  // ---------------------------------------------------------------- offscreen layers (mask, hole, dash, halo, gold rim)
  function canvasOK() { return typeof document !== 'undefined' && document && typeof document.createElement === 'function'; }
  function newCanvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
  function pxScale(ctx, cap) {
    var s = 2;
    try {
      var m = ctx.getTransform && ctx.getTransform();
      if (m && isFinite(m.a)) s = Math.max(Math.hypot(m.a, m.b), Math.hypot(m.c, m.d));
    } catch (e) { /* keep 2 */ }
    s = s <= 1.05 ? 1 : s <= 1.6 ? 1.5 : s <= 2.2 ? 2 : 3;
    return Math.min(s, cap || 2);
  }
  var layerCache = {}, layerOrder = [];
  function freeLayer(L) { ['A', 'hole', 'dash', 'halo', 'gold'].forEach(function (k) { if (L[k]) { L[k].width = 0; L[k].height = 0; } }); }
  /** offscreen silhouette layers; face = the shadow version (a glyph's front face only, see silPaint) */
  function layers(t, size, sc, face) {
    var s = spec(t); face = !!(face && s.text);
    var key = silKey(t) + '|' + Math.round(size * 2) / 2 + '|' + sc + (face ? '|f' : ''), L = layerCache[key];
    if (L) return L;
    if (!canvasOK()) return null;
    var g0 = geom(t), k = size / 100 * g0.k, bw = g0.w * k, bh = g0.h * k, pad = 22;
    var W = Math.ceil((bw + 2 * pad) * sc), H = Math.ceil((bh + 2 * pad) * sc);
    var Acv = newCanvas(W, H), a = Acv.getContext('2d');
    if (!a) return null;
    a.setTransform(sc, 0, 0, sc, W / 2, H / 2); a.scale(k, k); a.translate(-g0.cx, -g0.cy);
    silPaint(a, s, '#000000', 0, face);
    L = { A: Acv, W: W, H: H, lw: W / sc, lh: H / sc, sc: sc, k: k, g: g0, s: s, face: face };
    layerCache[key] = L; layerOrder.push(key);
    while (layerOrder.length > 48) { var old = layerOrder.shift(); if (layerCache[old]) freeLayer(layerCache[old]); delete layerCache[old]; }
    return L;
  }
  function cvOps(L) {
    var W = L.W, H = L.H;
    function cp(src) { var c = newCanvas(W, H); c.getContext('2d').drawImage(src, 0, 0); return c; }
    function dil(src, r) {
      var c = newCanvas(W, H), x = c.getContext('2d'); x.drawImage(src, 0, 0);
      for (var i = 0; i < 16; i++) { var an = i * TAU / 16; x.drawImage(src, Math.cos(an) * r, Math.sin(an) * r); }
      if (r > 2) for (i = 0; i < 8; i++) { an = i * TAU / 8 + 0.2; x.drawImage(src, Math.cos(an) * r / 2, Math.sin(an) * r / 2); }
      return c;
    }
    function ero(src, r) {
      var c = cp(src), x = c.getContext('2d'); x.globalCompositeOperation = 'destination-in';
      for (var i = 0; i < 16; i++) { var an = i * TAU / 16; x.drawImage(src, Math.cos(an) * r, Math.sin(an) * r); }
      return c;
    }
    function minus(a, b) { var c = cp(a), x = c.getContext('2d'); x.globalCompositeOperation = 'destination-out'; x.drawImage(b, 0, 0); return c; }
    function shift(src, dx, dy) { var c = newCanvas(W, H); c.getContext('2d').drawImage(src, dx, dy); return c; }
    function tint(src, col) { var c = cp(src), x = c.getContext('2d'); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, W, H); return c; }
    return { cp: cp, dil: dil, ero: ero, minus: minus, shift: shift, tint: tint };
  }
  function holeLayers(L) {
    if (L.hole) return L;
    var o = cvOps(L), A0 = L.A, sc = L.sc;
    var hole = newCanvas(L.W, L.H), h = hole.getContext('2d');
    // a near-opaque warm underlay first: trees / the sail / the stains behind the shadow must not cut its silhouette
    h.drawImage(o.tint(A0, 'rgba(236,231,224,0.78)'), 0, 0);
    h.drawImage(o.tint(A0, 'rgba(40,36,60,0.36)'), 0, 0);
    h.drawImage(o.tint(o.minus(A0, o.ero(A0, 4 * sc)), 'rgba(40,36,60,0.215)'), 0, 0);            // inner rim → 0.45
    h.drawImage(o.tint(o.minus(A0, o.shift(A0, 3 * sc, 5 * sc)), 'rgba(40,36,60,0.16)'), 0, 0);   // hole depth, top-left
    h.drawImage(o.tint(o.minus(A0, o.shift(A0, -2 * sc, -3 * sc)), 'rgba(255,255,255,0.22)'), 0, 0); // lit lower-right lip
    if (L.s.marks) {   // dots cards: the dots show as light discs inside the dark shadow, so the count reads from the shadow
      h.save(); h.setTransform(sc, 0, 0, sc, L.W / 2, L.H / 2); h.scale(L.k, L.k); h.translate(-L.g.cx, -L.g.cy); markPaint(h, L.s.marks); h.restore();
    }
    // dashed light outline straddling the edge
    var ring = o.minus(o.dil(A0, 2.5 * sc), o.ero(A0, 2 * sc));
    var dash = newCanvas(L.W, L.H), d = dash.getContext('2d');
    d.setTransform(sc, 0, 0, sc, L.W / 2, L.H / 2); d.scale(L.k, L.k); d.translate(-L.g.cx, -L.g.cy);
    d.setLineDash([10 / L.k, 8 / L.k]); d.strokeStyle = '#FFFFFF';
    silStroke(d, L.s, L.s.grow + 7 / L.k, L.face);
    d.setTransform(1, 0, 0, 1, 0, 0); d.setLineDash([]); d.globalCompositeOperation = 'destination-in'; d.drawImage(ring, 0, 0);
    L.dash = o.tint(dash, 'rgba(255,255,255,0.62)');
    // gold rim for hints (shadow glow)
    var gold = newCanvas(L.W, L.H), gg = gold.getContext('2d');
    gg.drawImage(o.tint(o.minus(o.dil(A0, 16 * sc), A0), 'rgba(255,214,90,0.5)'), 0, 0);       // wide soft halo (reads on phones too)
    gg.drawImage(o.tint(o.minus(o.dil(A0, 7 * sc), o.ero(A0, 3 * sc)), '#FFC93C'), 0, 0);
    L.gold = gold; L.hole = hole;
    return L;
  }
  function haloLayer(L) {
    if (L.halo) return L;
    var o = cvOps(L), A0 = L.A, sc = L.sc, c = newCanvas(L.W, L.H), x = c.getContext('2d');
    x.drawImage(o.tint(o.dil(A0, 12 * sc), 'rgba(255,222,120,0.42)'), 0, 0);
    x.drawImage(o.tint(o.dil(A0, 6 * sc), 'rgba(255,208,70,0.7)'), 0, 0);
    L.halo = c;
    return L;
  }
  function blit(ctx, L, cv, dx, dy, sx) { sx = sx || 1; ctx.drawImage(cv, -L.lw * sx / 2 + (dx || 0), -L.lh * sx / 2 + (dy || 0), L.lw * sx, L.lh * sx); }

  /** a resting piece as a cached sprite (pieces are static unless alive / counting / dimmed) */
  var spriteCache = {}, spriteOrder = [];
  function sprite(t, size, sc, o) {
    var season = 0;
    var key = thingKey(t) + '|' + Math.round(size * 2) / 2 + '|' + sc + '|' + season, S = spriteCache[key];
    if (S) return S;
    if (!canvasOK()) return null;
    var g0 = geom(t), sp = spec(t), k = size / 100 * g0.k, pad = 3;
    var W = Math.ceil((g0.w * k + 2 * pad) * sc), H = Math.ceil((g0.h * k + 2 * pad) * sc);
    var c = newCanvas(W, H), x = c.getContext('2d');
    if (!x) return null;
    x.setTransform(sc, 0, 0, sc, W / 2, H / 2); x.scale(k, k); x.translate(-g0.cx, -g0.cy); x.lineJoin = 'round'; x.lineCap = 'round';
    sp.draw(x, t, { glow: 0, lift: 0, dim: 0, count: -1, alive: 0, season: season, t: 0 });
    S = spriteCache[key] = { c: c, lw: W / sc, lh: H / sc };
    spriteOrder.push(key);
    while (spriteOrder.length > 40) { var old = spriteOrder.shift(); if (spriteCache[old]) { spriteCache[old].c.width = 0; spriteCache[old].c.height = 0; } delete spriteCache[old]; }
    return S;
  }

  /** vector fallback (no DOM): paint the silhouette in design space */
  function vecSil(ctx, t, size, fn) {
    var g = geom(t), s = spec(t), k = size / 100 * g.k;
    ctx.save(); ctx.scale(k, k); ctx.translate(-g.cx, -g.cy); fn(s, k); ctx.restore();
  }

  // ================================================================= drawPiece / drawShadow
  function drawPiece(ctx, thing, size, opt) {
    if (!ctx || !thing) return;
    size = num(size, 112); if (!(size > 0)) return;
    opt = opt || {};
    var o = { glow: clamp01(opt.glow), lift: clamp01(opt.lift), dim: clamp01(opt.dim), count: opt.count == null ? -1 : num(opt.count, -1),
      alive: clamp01(opt.alive), season: opt.season == null ? 0 : Math.round(num(opt.season, 0)), t: num(opt.t, 0) };
    var g = geom(thing), sp = spec(thing), k = size / 100 * g.k;
    ctx.save();
    if (o.lift > 0.01 || o.glow > 0.01) {
      var L = layers(thing, size, pxScale(ctx));
      if (o.lift > 0.01) {
        if (L) {
          var al = ctx.globalAlpha;
          ctx.globalAlpha = al * 0.16 * o.lift; blit(ctx, L, L.A, size * 0.05 * o.lift, size * 0.13 * o.lift, 1.06);
          ctx.globalAlpha = al * 0.12 * o.lift; blit(ctx, L, L.A, size * 0.04 * o.lift, size * 0.10 * o.lift, 1.0);
          ctx.globalAlpha = al;
        } else {
          ctx.save(); ctx.translate(size * 0.05 * o.lift, size * 0.12 * o.lift);
          vecSil(ctx, thing, size, function (s) { silPaint(ctx, s, 'rgba(40,30,50,' + (0.25 * o.lift).toFixed(3) + ')', 0); });
          ctx.restore();
        }
      }
      if (o.glow > 0.01) {
        if (L) { haloLayer(L); var a2 = ctx.globalAlpha; ctx.globalAlpha = a2 * o.glow; blit(ctx, L, L.halo); ctx.globalAlpha = a2; }
        else vecSil(ctx, thing, size, function (s, kk) { silPaint(ctx, s, 'rgba(255,214,90,' + (0.6 * o.glow).toFixed(3) + ')', 12 / kk); });
      }
    }
    if (!(o.alive > 0.01 || o.count >= 0 || o.dim > 0.01) && opt.sprite !== false) {
      var SP = sprite(thing, size, pxScale(ctx, 3), o);
      if (SP) { ctx.drawImage(SP.c, -SP.lw / 2, -SP.lh / 2, SP.lw, SP.lh); ctx.restore(); return; }
    }
    if (o.dim > 0.01) ctx.globalAlpha *= 1 - 0.45 * o.dim;
    ctx.scale(k, k); ctx.translate(-g.cx, -g.cy);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    sp.draw(ctx, thing, o);
    ctx.restore();
    if (o.dim > 0.01 && !sp.text) {   // a soft warm veil so a dimmed piece also loses some colour
      ctx.save(); ctx.scale(k, k); ctx.translate(-g.cx, -g.cy); ctx.globalAlpha *= 0.35 * o.dim;
      silPaintParts(ctx, sp, '#EFE8DC'); ctx.restore();
    }
  }
  function markPaint(g, marks) {
    g.fillStyle = 'rgba(252,248,240,0.82)'; g.beginPath(); marks(g); g.fill();
    g.strokeStyle = 'rgba(40,36,60,0.34)'; g.lineWidth = 2; g.beginPath(); marks(g); g.stroke();
  }
  function silPaintParts(ctx, s, col) {   // fill only (no grow) — for the dim veil
    ctx.fillStyle = col;
    if (s.text) { textOn(ctx); ctx.fillText(s.text, 0, 0); return; }
    // one combined path so overlaps are not painted twice
    if (hasP2D()) {
      var pk = 'veil|' + silKeyOf(s), p = pcache[pk];
      if (!p) { p = pcache[pk] = new Path2D(); s.sil.forEach(function (e) { if (typeof e === 'function') e(p); }); }
      ctx.fill(p, 'nonzero');
    } else { ctx.beginPath(); s.sil.forEach(function (e) { if (typeof e === 'function') e(ctx); }); ctx.fill(); }
  }
  function drawShadow(ctx, thing, size, opt) {
    if (!ctx || !thing) return;
    size = num(size, 112); if (!(size > 0)) return;
    opt = opt || {};
    var alpha = opt.alpha == null ? 1 : clamp01(opt.alpha), glow = clamp01(opt.glow);
    if (alpha <= 0.001) return;
    ctx.save();
    var L = layers(thing, size, pxScale(ctx), true);
    if (L) {
      holeLayers(L);
      ctx.globalAlpha *= alpha;
      blit(ctx, L, L.hole); blit(ctx, L, L.dash);
      if (glow > 0.01) { ctx.globalAlpha *= glow; blit(ctx, L, L.gold); }
    } else {
      vecSil(ctx, thing, size, function (s, k) {
        ctx.globalAlpha *= alpha;
        silPaint(ctx, s, 'rgba(236,231,224,0.78)', 0, true);   // the underlay flattens the scenery inside the silhouette
        silPaint(ctx, s, 'rgba(40,36,60,0.36)', 0, true);
        if (s.marks) markPaint(ctx, s.marks);
        if (ctx.setLineDash) ctx.setLineDash([10 / k, 8 / k]);
        ctx.strokeStyle = 'rgba(255,255,255,0.55)'; silStroke(ctx, s, s.text ? s.grow + 2.5 / k : 2.5 / k, true);
        if (ctx.setLineDash) ctx.setLineDash([]);
        if (glow > 0.01) { ctx.globalAlpha *= glow; ctx.strokeStyle = '#FFC93C'; silStroke(ctx, s, s.grow + 9 / k, true); }
      });
    }
    ctx.restore();
  }

  // ================================================================= BOARD — calm watercolour garden paintings on cream paper
  // Light pastel washes with soft, slightly darker pigment edges + a faint pencil line here and there, all on warm paper, so
  // the answer colours of the pieces pop. The cached front = paper + sky (mood) + scenery + mood touches; the live layer
  // (per frame) = drifting clouds, rain streaks + rings, leaves, sparkles, bunting.
  var PAPER = '#FBF5E8', PEN = '#8E7B66';
  var WC = {
    lawn: '#CFE2B2', lawnD: '#B9D39A', hedge: '#B7CFA2', hedgeD: '#9DBC8A', leaf: '#C3D8A6', leafD: '#A7C48C', trunk: '#C9AD8E',
    soil: '#DCC4A6', path: '#EDE0C8', stone: '#DDD6CB', stoneD: '#C8BFB1', wood: '#E4CFAE', woodD: '#CDB28C', fence: '#EFE3CC',
    shed: '#CFDDD8', shedD: '#B5C9C2', roof: '#D4A898', water: '#C7E1E2', waterD: '#A9CED2', glass: '#E4F0F4',
    mauve: '#D9C2D6', rose: '#EBC6C8', lilac: '#D8CFE8', butter: '#F2E5B0', peach: '#F2D2BC', sky: '#D3E8F2', cloud: '#FFFFFF',
    rainSky: '#C9CDD9', rainCloud: '#B9BDCB', sun: '#F8E4A6', drop: '#B8D2E0'
  };
  var MOOD = [
    { name: 'sunny', sun: 1, sky: ['#CDE7F4', '#EEF6F4'] }, { name: 'breezy', wind: 1, sun: 0.7, sky: ['#D5EAF1', '#F1F6F2'] },
    { name: 'rain', rain: 1, sky: ['#C6CBD8', '#E3E3E6'] }, { name: 'rainbow', rainbow: 1, sun: 0.85, sky: ['#CFE8F4', '#FBEEE0'] }
  ];
  function moodIdx(i) { i = Math.round(num(i, 0)); return ((i % 4) + 4) % 4; }
  function sceneName(s) { s = SCENE_ALIAS[s] || s; return SCENE[s] ? s : 'beds'; }
  function rnd(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function hashS(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function pen(g, lw, a) { g.strokeStyle = rgba(PEN, a == null ? 0.55 : a); g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round'; }

  // --- wobbly shapes (precomputed points → the same path for every pass of a wash)
  function smoothClosed(t, p) {
    var n = p.length, m = function (i) { var a = p[(i + n) % n], b = p[(i + 1 + n) % n]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
    var s = m(-1); t.moveTo(s[0], s[1]);
    for (var i = 0; i < n; i++) { var e = m(i); t.quadraticCurveTo(p[i][0], p[i][1], e[0], e[1]); }
    t.closePath();
  }
  function wobEll(R, cx, cy, rx, ry, amp, n) {
    n = n || 18; var p = [];
    for (var i = 0; i < n; i++) { var a = i * TAU / n, k = 1 + (R() - 0.5) * 2 * amp; p.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]); }
    return function (t) { smoothClosed(t, p); };
  }
  function wobPoly(R, pts, amp, step) {   // a polygon with gently wobbling edges (amp px), corners kept
    var p = [];
    for (var i = 0; i < pts.length; i++) {
      var a = pts[i], b = pts[(i + 1) % pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / (step || 26)));
      var nx = -(b[1] - a[1]) / (L || 1), ny = (b[0] - a[0]) / (L || 1);
      for (var j = 0; j < n; j++) { var s = j / n, o = j ? (R() - 0.5) * 2 * amp : 0; p.push([a[0] + (b[0] - a[0]) * s + nx * o, a[1] + (b[1] - a[1]) * s + ny * o]); }
    }
    return function (t) { t.moveTo(p[0][0], p[0][1]); for (var k = 1; k < p.length; k++) t.lineTo(p[k][0], p[k][1]); t.closePath(); };
  }
  function band(R, w, y, amp, h, step) {   // a ground / hedge band: a wobbly top line at y, down to y + h
    var p = [[-10, y + h]];
    for (var x = -10; x < w + 10; x += step || 30) p.push([x, y + (R() - 0.5) * 2 * amp]);
    p.push([w + 10, y]); p.push([w + 10, y + h]);
    return function (t) { t.moveTo(p[0][0], p[0][1]); for (var i = 1; i < p.length; i++) { var q = p[i - 1], r = p[i]; if (i > 1 && i < p.length - 1) t.quadraticCurveTo(q[0], q[1], (q[0] + r[0]) / 2, (q[1] + r[1]) / 2); else t.lineTo(r[0], r[1]); } t.closePath(); };
  }
  /** a watercolour wash: a flat transparent fill, two offset ghost layers, a darker pigment edge and an optional pencil line */
  function wash(g, build, col, a, R, o) {
    o = o || {};
    g.save(); g.globalAlpha *= a == null ? 0.85 : a;
    g.fillStyle = col; g.beginPath(); build(g); g.fill();
    var j = o.j == null ? 2.2 : o.j;
    g.globalAlpha *= 0.28;
    for (var k = 0; k < 2; k++) { g.save(); g.translate((R() - 0.5) * 2 * j, (R() - 0.5) * 2 * j); g.beginPath(); build(g); g.fill(); g.restore(); }
    g.globalAlpha /= 0.28;
    g.strokeStyle = mix(col, '#6A5848', 0.22); g.globalAlpha *= 0.5; g.lineWidth = o.edge || 1.6; g.lineJoin = 'round'; g.beginPath(); build(g); g.stroke();
    g.restore();
    if (o.pen) { pen(g, o.pen, o.penA); g.beginPath(); build(g); g.stroke(); }
  }
  function softDot(g, x, y, r, col, a) {
    var gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, rgba(col, a)); gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function paper(g, w, h, seed) {
    var R = rnd(seed), M = Math.max(w, h), i;
    g.fillStyle = PAPER; g.fillRect(0, 0, w, h);
    for (i = 0; i < 6; i++) softDot(g, R() * w, R() * h, (0.12 + R() * 0.2) * M, '#EFE3CB', 0.35 + R() * 0.2);
    for (i = 0; i < 4; i++) softDot(g, R() * w, R() * h, (0.08 + R() * 0.12) * M, '#FFFFFF', 0.4);
    for (i = 0; i < 260; i++) dot(g, R() * w, R() * h, 0.4 + R() * 0.8, 'rgba(160,135,100,' + (0.04 + R() * 0.07).toFixed(3) + ')');
  }
  function paperEdges(g, w, h) {
    var e = Math.min(w, h) * 0.07;
    [[0, 0, 0, e], [0, h, 0, h - e], [0, 0, e, 0], [w, 0, w - e, 0]].forEach(function (q) {
      var gr = g.createLinearGradient(q[0], q[1], q[2], q[3]);
      gr.addColorStop(0, 'rgba(214,192,154,0.24)'); gr.addColorStop(1, 'rgba(214,192,154,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
  }
  // --- sky & mood touches
  function skyWash(g, w, h, yb, M, R) {
    var gr = g.createLinearGradient(0, 0, 0, yb); gr.addColorStop(0, M.sky[0]); gr.addColorStop(1, M.sky[1]);
    g.save(); g.globalAlpha *= 0.85; g.fillStyle = gr; g.beginPath(); band(R, w, yb, 6, -yb - 20, 40)(g); g.fill(); g.restore();
    for (var i = 0; i < 3; i++) softDot(g, R() * w, R() * yb * 0.8, (0.08 + R() * 0.08) * w, '#FFFFFF', 0.35);   // lighter blooms
  }
  function cloudShape(R, x, y, s) {
    var p = [], n = 14;
    for (var i = 0; i < n; i++) {
      var a = Math.PI + i / (n - 1) * Math.PI, bump = 1 + 0.18 * Math.sin(i * 2.3 + R() * 2);
      p.push([x + Math.cos(a) * s * 1.1 * bump, y + Math.sin(a) * s * 0.55 * bump]);
    }
    p.push([x + s * 1.05, y + s * 0.18]); p.push([x - s * 1.05, y + s * 0.18]);
    return function (t) { smoothClosed(t, p); };
  }
  function sunWash(g, x, y, r, a) {
    g.save(); g.globalAlpha *= a == null ? 1 : a;
    softDot(g, x, y, r * 3, '#FFF1C2', 0.7);
    var R = rnd(7); wash(g, wobEll(R, x, y, r, r, 0.05, 14), WC.sun, 0.95, R, { j: 1.2 });
    g.strokeStyle = rgba('#EFC873', 0.45); g.lineWidth = Math.max(1.4, r * 0.1); g.lineCap = 'round';
    for (var i = 0; i < 10; i++) { var an = i * TAU / 10 + 0.2; g.beginPath(); g.moveTo(x + Math.cos(an) * r * 1.35, y + Math.sin(an) * r * 1.35); g.lineTo(x + Math.cos(an) * r * 1.7, y + Math.sin(an) * r * 1.7); g.stroke(); }
    g.restore();
  }
  function rainbowWash(g, x, y, r) {
    var cols = ['#F2B9B0', '#F5D5A8', '#F3EBB4', '#CFE3BA', '#BCD9EA', '#D5C9E8'], bw = r * 0.075;
    g.save(); g.globalAlpha *= 0.62; g.lineCap = 'round';
    cols.forEach(function (c, i) { g.strokeStyle = c; g.lineWidth = bw * 1.15; g.beginPath(); g.arc(x, y, r - i * bw, Math.PI * 1.04, Math.PI * 1.96); g.stroke(); });
    g.restore();
  }
  function moodSky(g, w, h, sd, M, R) {
    var yb = sd.horizon * h, sx = sd.sun[0] * w, sy = sd.sun[1] * h, r = Math.min(w, h) * 0.055;
    skyWash(g, w, h, yb + h * 0.06, M, R);
    if (M.rainbow) rainbowWash(g, w * (sd.sun[0] > 0.5 ? 0.3 : 0.7), yb + h * 0.05, Math.min(w * 0.42, yb * 1.6));
    if (M.sun) sunWash(g, sx, sy, r, M.sun);
    if (M.rain) {
      for (var i = 0; i < 4; i++) wash(g, cloudShape(R, w * (0.1 + i * 0.28 + R() * 0.06), h * (0.06 + R() * 0.06), Math.min(w, h) * (0.12 + R() * 0.05)), WC.rainCloud, 0.75, R, { j: 3 });
    } else {
      wash(g, cloudShape(R, w * (sd.sun[0] > 0.5 ? 0.3 : 0.62), h * 0.1, Math.min(w, h) * 0.08), '#FFFFFF', 0.85, R, { j: 2 });
    }
  }
  function moodOver(g, w, h, sd, M, R) {
    if (M.rain) {
      g.fillStyle = 'rgba(120,128,150,0.10)'; g.fillRect(0, 0, w, h);
      (sd.puddles || []).forEach(function (q) {
        var b = wobEll(R, q[0] * w, q[1] * h, q[2] * w, q[2] * w * 0.22, 0.12, 14);
        wash(g, b, '#BCD2DC', 0.8, R, { j: 1.5 });
        g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1.6; g.beginPath(); g.ellipse(q[0] * w - q[2] * w * 0.2, q[1] * h - 1, q[2] * w * 0.4, q[2] * w * 0.06, 0, Math.PI, TAU); g.stroke();
      });
    }
    if (M.rainbow) for (var i = 0; i < 5; i++) { var x = R() * w, y = R() * h * 0.6, s = Math.min(w, h) * 0.012; g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); starPath(g, x, y, s * 1.6, s * 0.45); g.fill(); }
    if (M.wind) {   // a couple of soft pencil wind swirls
      pen(g, 1.4, 0.35);
      [[0.18, 0.2], [0.7, 0.28]].forEach(function (q) { var x = q[0] * w, y = q[1] * h, s = Math.min(w, h) * 0.07; g.beginPath(); g.moveTo(x - s, y); g.bezierCurveTo(x - s * 0.3, y - s * 0.15, x + s * 0.3, y + s * 0.1, x + s * 0.7, y - s * 0.05); g.bezierCurveTo(x + s, y - s * 0.15, x + s * 0.9, y - s * 0.5, x + s * 0.65, y - s * 0.42); g.stroke(); });
    }
  }
  // --- garden painting helpers (sizes in px of the picture)
  function treeWash(g, R, x, by, H, lean, kind) {
    var tw = Math.max(5, H * 0.08), tx = x + H * 0.08 * (lean || 0);
    wash(g, function (t) { t.moveTo(x - tw * 0.7, by); t.quadraticCurveTo(x - tw * 0.4, by - H * 0.3, tx - tw * 0.4, by - H * 0.58); t.lineTo(tx + tw * 0.4, by - H * 0.58); t.quadraticCurveTo(x + tw * 0.4, by - H * 0.3, x + tw * 0.7, by); t.closePath(); }, WC.trunk, 0.9, R, { pen: 1.1, penA: 0.35 });
    var cx = tx + H * 0.05 * (lean || 0), cy = by - H * 0.68, rr = H * 0.34;
    wash(g, wobEll(R, cx, cy, rr * 1.05, rr * 0.92, 0.08, 16), WC.leafD, 0.75, R);
    wash(g, wobEll(R, cx - rr * 0.25, cy - rr * 0.2, rr * 0.7, rr * 0.6, 0.1, 14), WC.leaf, 0.8, R, { j: 1.5 });
    softDot(g, cx - rr * 0.35, cy - rr * 0.35, rr * 0.45, '#FFFFFF', 0.3);
    if (kind === 'fruit') for (var i = 0; i < 6; i++) { var a = R() * TAU, d = R() * rr * 0.75; wash(g, wobEll(R, cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.85, H * 0.03, H * 0.03, 0.1, 8), WC.rose, 0.9, R, { j: 0.6 }); }
  }
  function bushes(g, R, w, y, n, s) {
    for (var i = 0; i < n; i++) { var x = (i + 0.5) / n * w + (R() - 0.5) * w / n * 0.5; wash(g, wobEll(R, x, y, s * (0.8 + R() * 0.5), s * (0.55 + R() * 0.25), 0.1, 14), i % 2 ? WC.hedge : WC.hedgeD, 0.6, R); }
  }
  function grassTufts(g, R, w, y0, y1, n, s) {
    pen(g, Math.max(1, s * 0.08), 0.3);
    for (var i = 0; i < n; i++) {
      var x = R() * w, y = y0 + R() * (y1 - y0);
      g.beginPath(); g.moveTo(x - s * 0.3, y); g.quadraticCurveTo(x - s * 0.3, y - s * 0.5, x - s * 0.55, y - s * 0.8); g.moveTo(x, y); g.lineTo(x + s * 0.05, y - s); g.moveTo(x + s * 0.3, y); g.quadraticCurveTo(x + s * 0.35, y - s * 0.5, x + s * 0.6, y - s * 0.7); g.stroke();
    }
  }
  function flowerDabs(g, R, x0, y0, x1, y1, n, s, cols) {
    for (var i = 0; i < n; i++) {
      var x = x0 + R() * (x1 - x0), y = y0 + R() * (y1 - y0), c = cols[i % cols.length];
      pen(g, 1, 0.3); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 3, y + s * 1.4); g.stroke();
      wash(g, wobEll(R, x, y, s * (0.8 + R() * 0.4), s * (0.7 + R() * 0.3), 0.15, 8), c, 0.9, R, { j: 0.6, edge: 1 });
    }
  }
  function steps(g, R, pts, s) { pts.forEach(function (p) { wash(g, wobEll(R, p[0], p[1], s * (p[2] || 1), s * 0.5 * (p[2] || 1), 0.1, 12), WC.stone, 0.95, R, { pen: 1, penA: 0.3 }); }); }

  // Each scene: front(g, w, h, M, R) paints the cached picture; horizon (fraction) = where the sky wash ends, sun = [x, y]
  // fractions, puddles = [x, y, r] fractions (rain), busy(w, h) = boxes slots should avoid, live(g, w, h, t, al, M) optional.
  var SCENE = {};
  SCENE.beds = {
    horizon: 0.36, sun: [0.86, 0.15], puddles: [[0.47, 0.92, 0.08], [0.2, 0.9, 0.05]],
    front: function (g, w, h, M, R) {
      bushes(g, R, w, h * 0.33, 7, h * 0.09);
      treeWash(g, R, w * 0.9, h * 0.4, h * 0.36, M.wind ? 1 : 0.2);
      wash(g, band(R, w, h * 0.36, 4, h), WC.lawn, 0.85, R);
      // the path: wide at the bottom, narrowing into the distance
      wash(g, function (t) { t.moveTo(w * 0.36, h + 4); t.bezierCurveTo(w * 0.44, h * 0.75, w * 0.6, h * 0.6, w * 0.56, h * 0.38); t.lineTo(w * 0.6, h * 0.38); t.bezierCurveTo(w * 0.68, h * 0.6, w * 0.62, h * 0.8, w * 0.66, h + 4); t.closePath(); }, WC.path, 0.95, R, { pen: 1, penA: 0.3 });
      steps(g, R, [[w * 0.52, h * 0.92, 1.1], [w * 0.56, h * 0.74, 0.9], [w * 0.585, h * 0.6, 0.7], [w * 0.585, h * 0.49, 0.5]], h * 0.05);
      // two raised beds with a wooden edge and soft flower dabs
      [[0.04, 0.5, 0.36, 0.78], [0.72, 0.55, 0.97, 0.86]].forEach(function (b) {
        var x0 = b[0] * w, y0 = b[1] * h, x1 = b[2] * w, y1 = b[3] * h, e = h * 0.035;
        wash(g, wobPoly(R, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], 1.5), WC.woodD, 0.9, R, { pen: 1.1, penA: 0.35 });
        wash(g, wobPoly(R, [[x0 + e, y0 + e * 0.6], [x1 - e, y0 + e * 0.6], [x1 - e, y1 - e], [x0 + e, y1 - e]], 1.5), WC.soil, 0.9, R);
        flowerDabs(g, R, x0 + e * 1.5, y0 - e * 0.5, x1 - e * 1.5, y1 - e * 2.2, Math.round((x1 - x0) / (h * 0.045)), h * 0.022, [WC.rose, WC.lilac, WC.butter, '#FFFFFF', WC.peach]);
      });
      grassTufts(g, R, w, h * 0.42, h, 14, h * 0.035);
      // a little bird bath
      var bx = w * 0.84, by = h * 0.44;
      wash(g, function (t) { rrect(t, bx - h * 0.018, by - h * 0.07, h * 0.036, h * 0.09, 3); }, WC.stone, 0.95, R, { pen: 1, penA: 0.35 });
      wash(g, function (t) { ell(t, bx, by - h * 0.075, h * 0.07, h * 0.018, 0); }, WC.stoneD, 0.95, R, { pen: 1, penA: 0.35 });
    },
    busy: function (w, h) { return [{ x: w * 0.84 - h * 0.08, y: h * 0.33, w: h * 0.16, h: h * 0.13 }, { x: w * 0.9 - h * 0.15, y: h * 0.04, w: h * 0.3, h: h * 0.26 }]; }
  };
  SCENE.shed = {
    horizon: 0.2, sun: [0.12, 0.08], puddles: [[0.3, 0.95, 0.07]],
    front: function (g, w, h, M, R) {
      var y0 = h * 0.17, y1 = h * 0.86;
      // the wall of vertical planks
      wash(g, function (t) { t.rect(-5, y0, w + 10, y1 - y0); }, WC.shed, 0.9, R, { j: 1 });
      pen(g, 1.1, 0.28);
      for (var x = w * 0.07; x < w; x += w * 0.075) { g.beginPath(); g.moveTo(x + (R() - 0.5) * 2, y0); g.lineTo(x + (R() - 0.5) * 2, y1); g.stroke(); }
      for (var i = 0; i < 14; i++) dot(g, R() * w, y0 + R() * (y1 - y0), 1.4, rgba(WC.shedD, 0.7));
      // roof eaves
      wash(g, wobPoly(R, [[-6, h * 0.1], [w + 6, h * 0.1], [w + 6, y0 + h * 0.02], [-6, y0 + h * 0.02]], 1.5), WC.roof, 0.85, R, { pen: 1.2, penA: 0.35 });
      pen(g, 1, 0.25); for (x = 0; x < w; x += h * 0.06) { g.beginPath(); g.moveTo(x, h * 0.13); g.lineTo(x + h * 0.03, y0 + h * 0.015); g.stroke(); }
      // window with four panes and a window box
      var wx = w * 0.09, wy = h * 0.3, ww = w * 0.24, wh = h * 0.27;
      wash(g, function (t) { rrect(t, wx - 6, wy - 6, ww + 12, wh + 12, 4); }, WC.fence, 0.95, R, { pen: 1.2, penA: 0.4 });
      wash(g, function (t) { t.rect(wx, wy, ww, wh); }, WC.glass, 0.95, R, { j: 1 });
      softDot(g, wx + ww * 0.3, wy + wh * 0.3, ww * 0.35, '#FFFFFF', 0.6);
      pen(g, 3, 0.45); g.strokeStyle = rgba('#D9CBB0', 0.95); g.beginPath(); g.moveTo(wx + ww / 2, wy); g.lineTo(wx + ww / 2, wy + wh); g.moveTo(wx, wy + wh / 2); g.lineTo(wx + ww, wy + wh / 2); g.stroke();
      wash(g, function (t) { rrect(t, wx - 8, wy + wh + 8, ww + 16, h * 0.06, 3); }, WC.woodD, 0.95, R, { pen: 1.1, penA: 0.4 });
      flowerDabs(g, R, wx, wy + wh - h * 0.01, wx + ww, wy + wh + h * 0.02, 8, h * 0.02, [WC.rose, WC.lilac, '#FFFFFF', WC.butter]);
      // the door
      var dx = w * 0.64, dw = w * 0.22, dy = h * 0.27;
      wash(g, function (t) { rrect(t, dx, dy, dw, y1 - dy, 5); }, WC.shedD, 0.9, R, { pen: 1.3, penA: 0.45 });
      pen(g, 1, 0.3); for (x = dx + dw / 4; x < dx + dw - 2; x += dw / 4) { g.beginPath(); g.moveTo(x, dy + 4); g.lineTo(x, y1); g.stroke(); }
      pen(g, 4, 0.3); g.beginPath(); g.moveTo(dx + 6, dy + (y1 - dy) * 0.25); g.lineTo(dx + dw - 6, dy + (y1 - dy) * 0.25); g.moveTo(dx + 6, dy + (y1 - dy) * 0.75); g.lineTo(dx + dw - 6, dy + (y1 - dy) * 0.75);
      g.moveTo(dx + 8, dy + (y1 - dy) * 0.73); g.lineTo(dx + dw - 8, dy + (y1 - dy) * 0.27); g.stroke();
      wash(g, function (t) { circ(t, dx + dw * 0.85, dy + (y1 - dy) * 0.52, h * 0.012); }, '#D4B884', 1, R, { pen: 1, penA: 0.5 });
      // ground strip with grass and a muted flower pot
      wash(g, band(R, w, y1, 3, h), WC.lawn, 0.9, R);
      grassTufts(g, R, w, y1 + h * 0.03, h, 10, h * 0.035);
      var px = w * 0.52, py = h * 0.9;
      wash(g, function (t) { rpoly(t, [[px - h * 0.05, py - h * 0.09], [px + h * 0.05, py - h * 0.09], [px + h * 0.038, py], [px - h * 0.038, py]], 3); }, '#E1BFA6', 0.95, R, { pen: 1, penA: 0.4 });
      wash(g, wobEll(R, px, py - h * 0.13, h * 0.05, h * 0.045, 0.15, 10), WC.leafD, 0.85, R);
      flowerDabs(g, R, px - h * 0.03, py - h * 0.17, px + h * 0.03, py - h * 0.12, 3, h * 0.014, [WC.rose, '#FFFFFF']);
    },
    busy: function (w, h) { return [{ x: w * 0.09 - 8, y: h * 0.3 + h * 0.2, w: w * 0.24 + 16, h: h * 0.15 }, { x: w * 0.52 - h * 0.07, y: h * 0.73, w: h * 0.14, h: h * 0.2 }]; }
  };
  SCENE.orchard = {
    horizon: 0.42, sun: [0.55, 0.13], puddles: [[0.6, 0.9, 0.07], [0.88, 0.94, 0.05]],
    front: function (g, w, h, M, R) {
      wash(g, band(R, w, h * 0.38, 10, h, 60), '#DDE6C2', 0.75, R);   // far hills
      wash(g, band(R, w, h * 0.46, 4, h), WC.lawn, 0.85, R);
      // the banana plant (left): a stem, big ribbed drooping leaves, a mauve flower bud (no painted bananas: the pieces are)
      var bx = w * 0.14, by = h * 0.92, bh = h * 0.72, lean = M.wind ? 0.12 : 0;
      wash(g, function (t) { t.moveTo(bx - h * 0.03, by); t.quadraticCurveTo(bx - h * 0.02, by - bh * 0.5, bx - h * 0.012 + lean * h * 0.1, by - bh * 0.72); t.lineTo(bx + h * 0.012 + lean * h * 0.1, by - bh * 0.72); t.quadraticCurveTo(bx + h * 0.025, by - bh * 0.5, bx + h * 0.03, by); t.closePath(); }, '#CFD7A4', 0.95, R, { pen: 1.1, penA: 0.35 });
      var tx = bx + lean * h * 0.1, ty = by - bh * 0.72;
      [[-2.6, 0.95], [-2.1, 1.0], [-1.55, 0.9], [-1.0, 0.95], [-0.45, 0.85], [0.05, 0.75]].forEach(function (q, k) {
        var a = q[0] + lean * 0.8, L = bh * 0.48 * q[1], ex = tx + Math.cos(a) * L, ey = ty + Math.sin(a) * L * 0.6 + L * 0.35;
        var mx = tx + Math.cos(a) * L * 0.5, my = ty + Math.sin(a) * L * 0.5 - L * 0.12, nx = -(ey - ty), ny = ex - tx, nl = Math.hypot(nx, ny) || 1, wd = L * 0.2;
        nx /= nl; ny /= nl;
        wash(g, function (t) { t.moveTo(tx, ty); t.quadraticCurveTo(mx + nx * wd, my + ny * wd, ex, ey); t.quadraticCurveTo(mx - nx * wd * 0.9, my - ny * wd * 0.9, tx, ty); t.closePath(); }, k % 2 ? WC.leafD : WC.leaf, 0.85, R, { pen: 0.9, penA: 0.3 });
        pen(g, 0.9, 0.3); g.beginPath(); g.moveTo(tx, ty); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
      });
      wash(g, function (t) { t.moveTo(tx + h * 0.01, ty + h * 0.03); t.quadraticCurveTo(tx + h * 0.06, ty + h * 0.05, tx + h * 0.07, ty + h * 0.12); t.quadraticCurveTo(tx + h * 0.03, ty + h * 0.12, tx + h * 0.01, ty + h * 0.03); t.closePath(); }, WC.mauve, 0.95, R, { pen: 0.9, penA: 0.35 });
      // two fruit trees (right) with a leaning ladder and a basket
      treeWash(g, R, w * 0.62, h * 0.62, h * 0.58, M.wind ? 1 : 0, 'fruit');
      treeWash(g, R, w * 0.86, h * 0.66, h * 0.5, M.wind ? 1 : 0.1, 'fruit');
      pen(g, 2.2, 0.45); g.beginPath(); g.moveTo(w * 0.69, h * 0.66); g.lineTo(w * 0.66, h * 0.3); g.moveTo(w * 0.72, h * 0.66); g.lineTo(w * 0.69, h * 0.3); g.stroke();
      pen(g, 1.6, 0.4); g.beginPath(); for (var k2 = 1; k2 < 6; k2++) { var s = k2 / 6; g.moveTo(w * (0.69 - 0.03 * s), h * (0.66 - 0.36 * s)); g.lineTo(w * (0.72 - 0.03 * s), h * (0.66 - 0.36 * s)); } g.stroke();
      var kx = w * 0.42, ky = h * 0.86;
      wash(g, function (t) { rpoly(t, [[kx - h * 0.07, ky - h * 0.07], [kx + h * 0.07, ky - h * 0.07], [kx + h * 0.055, ky], [kx - h * 0.055, ky]], 4); }, WC.wood, 0.95, R, { pen: 1, penA: 0.4 });
      pen(g, 1, 0.3); g.beginPath(); g.moveTo(kx - h * 0.065, ky - h * 0.045); g.lineTo(kx + h * 0.065, ky - h * 0.045); g.moveTo(kx - h * 0.06, ky - h * 0.022); g.lineTo(kx + h * 0.06, ky - h * 0.022); g.stroke();
      grassTufts(g, R, w, h * 0.5, h, 14, h * 0.035);
    },
    busy: function (w, h) { return [{ x: w * 0.14 - h * 0.05, y: h * 0.4, w: h * 0.1, h: h * 0.52 }, { x: w * 0.66, y: h * 0.28, w: w * 0.07, h: h * 0.38 }]; }
  };
  SCENE.pond = {
    horizon: 0.3, sun: [0.85, 0.12], puddles: [[0.12, 0.93, 0.05]], ripples: [[0.4, 0.62], [0.62, 0.72], [0.5, 0.8], [0.7, 0.6]],
    front: function (g, w, h, M, R) {
      bushes(g, R, w, h * 0.29, 8, h * 0.08);
      wash(g, band(R, w, h * 0.32, 4, h), WC.lawn, 0.85, R);
      var px = w * 0.53, py = h * 0.68, rx = Math.min(w * 0.36, h * 0.62), ry = h * 0.2;
      // stones around the rim, then the water
      for (var i = 0; i < 18; i++) { var a = i / 18 * TAU, sx = px + Math.cos(a) * rx * 1.04, sy = py + Math.sin(a) * ry * 1.1; wash(g, wobEll(R, sx, sy, h * (0.035 + R() * 0.015), h * 0.022, 0.12, 10), i % 2 ? WC.stone : WC.stoneD, 0.95, R, { pen: 0.9, penA: 0.3 }); }
      var pond = wobEll(R, px, py, rx, ry, 0.03, 22);
      wash(g, pond, WC.water, 0.95, R, { pen: 1.2, penA: 0.35 });
      g.save(); g.beginPath(); pond(g); g.clip();
      var wg = g.createLinearGradient(0, py - ry, 0, py + ry); wg.addColorStop(0, 'rgba(255,255,255,0.35)'); wg.addColorStop(1, rgba(WC.waterD, 0.6));
      g.fillStyle = wg; g.fillRect(px - rx, py - ry, rx * 2, ry * 2);
      g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 2; g.lineCap = 'round';
      for (i = 0; i < 4; i++) { var lx = px - rx * 0.5 + R() * rx, ly = py - ry * 0.4 + i * ry * 0.25; g.beginPath(); g.moveTo(lx, ly); g.lineTo(lx + rx * 0.25, ly); g.stroke(); }
      g.restore();
      // lily pads + a soft pink water lily
      [[-0.45, 0.25, 0.09], [0.3, -0.35, 0.07], [0.55, 0.35, 0.08], [-0.1, 0.5, 0.06]].forEach(function (q) {
        var lx = px + q[0] * rx, ly = py + q[1] * ry, lr = h * q[2];
        wash(g, function (t) { t.moveTo(lx, ly); t.ellipse(lx, ly, lr, lr * 0.45, 0, 0.35, TAU - 0.15); t.closePath(); }, WC.leafD, 0.9, R, { j: 0.8, pen: 0.9, penA: 0.3 });
      });
      wash(g, wobEll(R, px + 0.32 * rx, py - 0.42 * ry, h * 0.03, h * 0.02, 0.25, 8), WC.rose, 0.95, R, { j: 0.6, pen: 0.8, penA: 0.3 });
      // reeds and cattails on both sides
      [[0.06, 1], [0.92, -1]].forEach(function (q) {
        var rxx = q[0] * w;
        for (var k = 0; k < 6; k++) {
          var x = rxx + (k - 2.5) * h * 0.025, top = h * (0.42 + R() * 0.12), lean = (M.wind ? 0.06 : 0.02) * (k % 2 ? 1 : -0.4);
          pen(g, 2.2, 0.5); g.strokeStyle = rgba('#A9BC86', 0.95); g.beginPath(); g.moveTo(x, h * 0.86); g.quadraticCurveTo(x, (top + h * 0.86) / 2, x + lean * h, top); g.stroke();
          if (k % 2) wash(g, function (t) { rrect(t, x + lean * h - h * 0.012, top + h * 0.02, h * 0.024, h * 0.07, h * 0.012); }, '#C8A27E', 0.95, R, { j: 0.5, pen: 0.8, penA: 0.35 });
        }
      });
      grassTufts(g, R, w, h * 0.36, h * 0.5, 8, h * 0.03);
    },
    live: function (g, w, h, t, al, M) {   // a few soft rings on the pond
      var px = w * 0.53, py = h * 0.68, rx = Math.min(w * 0.36, h * 0.62), ry = h * 0.2;
      for (var i = 0; i < (M.rain ? 6 : 3); i++) {
        var q = t * (M.rain ? 0.9 : 0.35) * (1 + al) + i * 0.37, p = q - Math.floor(q), hs = hashS('p' + i + ':' + Math.floor(q));
        var x = px + ((hs % 1000) / 1000 - 0.5) * rx * 1.3, y = py + (((hs >>> 10) % 1000) / 1000 - 0.5) * ry * 1.1;
        g.strokeStyle = 'rgba(255,255,255,' + (0.75 * (1 - p)).toFixed(3) + ')'; g.lineWidth = 1.6; g.beginPath(); ell(g, x, y, 3 + p * h * 0.05, 1 + p * h * 0.012, 0); g.stroke();
      }
    },
    busy: function (w, h) { return [{ x: 0, y: h * 0.4, w: w * 0.12, h: h * 0.46 }, { x: w * 0.86, y: h * 0.4, w: w * 0.14, h: h * 0.46 }]; }
  };
  SCENE.lawn = {
    horizon: 0.38, sun: [0.5, 0.1], puddles: [[0.3, 0.9, 0.07], [0.72, 0.94, 0.06]],
    front: function (g, w, h, M, R) {
      bushes(g, R, w, h * 0.36, 6, h * 0.08);
      wash(g, band(R, w, h * 0.4, 4, h), WC.lawn, 0.85, R);
      // a mown-stripe hint on the lawn
      for (var i = 0; i < 5; i++) { g.fillStyle = 'rgba(255,255,255,0.07)'; g.beginPath(); g.moveTo(w * (i * 0.24 - 0.1), h); g.lineTo(w * (i * 0.24 + 0.02), h); g.lineTo(w * (0.4 + i * 0.05), h * 0.42); g.lineTo(w * (0.38 + i * 0.05), h * 0.42); g.closePath(); g.fill(); }
      var t1 = w * 0.1, t2 = w * 0.9, gy = h * 0.82, th = h * 0.78;
      treeWash(g, R, t1, gy, th, M.wind ? 1 : 0.1);
      treeWash(g, R, t2, gy, th * 0.95, M.wind ? 1 : -0.1);
      // the hammock: two ropes to a striped cloth sagging in the middle
      var ay = gy - th * 0.45, hx0 = t1 + w * 0.1, hx1 = t2 - w * 0.1, sag = h * 0.16;
      pen(g, 1.6, 0.55); g.beginPath(); g.moveTo(t1 + h * 0.02, ay); g.lineTo(hx0, ay + sag * 0.35); g.moveTo(t2 - h * 0.02, ay); g.lineTo(hx1, ay + sag * 0.35); g.stroke();
      var top = function (t) { t.moveTo(hx0, ay + sag * 0.35); t.quadraticCurveTo((hx0 + hx1) / 2, ay + sag * 1.9, hx1, ay + sag * 0.35); };
      var cloth = function (t) { top(t); t.quadraticCurveTo((hx0 + hx1) / 2, ay + sag * 2.5, hx0, ay + sag * 0.35); t.closePath(); };
      wash(g, cloth, WC.fence, 0.95, R, { pen: 1.2, penA: 0.4 });
      g.save(); g.beginPath(); cloth(g); g.clip();
      for (i = 0; i < 9; i++) { var sx = hx0 + (hx1 - hx0) * (i + 0.5) / 9; g.fillStyle = i % 2 ? rgba(WC.peach, 0.8) : rgba('#C9DCE6', 0.8); g.fillRect(sx - (hx1 - hx0) / 36, ay - 10, (hx1 - hx0) / 18, sag * 3); }
      g.restore();
      wash(g, wobEll(R, (hx0 + hx1) / 2 - w * 0.12, ay + sag * 1.15, h * 0.045, h * 0.025, 0.1, 10), '#FFFFFF', 0.95, R, { pen: 0.9, penA: 0.35 });   // a little pillow
      grassTufts(g, R, w, h * 0.45, h, 16, h * 0.035);
      flowerDabs(g, R, w * 0.02, h * 0.86, w * 0.2, h * 0.95, 5, h * 0.016, [WC.butter, '#FFFFFF', WC.lilac]);
    },
    busy: function (w, h) { var gy = h * 0.82, th = h * 0.78; return [{ x: w * 0.1 - h * 0.05, y: gy - th * 0.6, w: h * 0.1, h: th * 0.6 }, { x: w * 0.9 - h * 0.05, y: gy - th * 0.6, w: h * 0.1, h: th * 0.6 }]; }
  };
  SCENE.fence = {
    horizon: 0.5, sun: [0.86, 0.22], puddles: [[0.25, 0.92, 0.07], [0.68, 0.9, 0.06]],
    front: function (g, w, h, M, R) {
      treeWash(g, R, w * 0.12, h * 0.52, h * 0.36, M.wind ? 1 : 0);
      treeWash(g, R, w * 0.6, h * 0.5, h * 0.3, M.wind ? 1 : 0.1);
      wash(g, band(R, w, h * 0.66, 3, h), WC.lawn, 0.85, R);
      // tall muted hollyhocks behind the fence
      [0.3, 0.36, 0.8, 0.86].forEach(function (fx, k) { var x = w * fx, y0 = h * (0.4 + (k % 2) * 0.05); pen(g, 1.4, 0.35); g.beginPath(); g.moveTo(x, h * 0.66); g.lineTo(x, y0); g.stroke(); for (var j = 0; j < 4; j++) wash(g, wobEll(R, x + (j % 2 ? 3 : -3), y0 + j * h * 0.045, h * 0.022, h * 0.02, 0.15, 8), k < 2 ? WC.rose : WC.lilac, 0.9, R, { j: 0.6 }); });
      // the picket fence
      var fy0 = h * 0.44, fy1 = h * 0.74, pw = Math.max(10, h * 0.042), gap = pw * 0.75;
      for (var x = -pw * 0.3; x < w + pw; x += pw + gap) {
        wash(g, function (t) { rpoly(t, [[x, fy0 + pw * 0.6], [x + pw / 2, fy0], [x + pw, fy0 + pw * 0.6], [x + pw, fy1], [x, fy1]], [2, 3, 2, 1, 1]); }, WC.fence, 0.95, R, { j: 0.8, pen: 1, penA: 0.38 });
      }
      [0.52, 0.67].forEach(function (f) { wash(g, function (t) { t.rect(-5, h * f, w + 10, h * 0.035); }, WC.fence, 0.95, R, { j: 0.8, pen: 1, penA: 0.38 }); });
      g.fillStyle = 'rgba(150,130,100,0.12)'; g.fillRect(0, fy1 - 2, w, h * 0.03);
      flowerDabs(g, R, w * 0.02, h * 0.72, w * 0.98, h * 0.77, 16, h * 0.016, [WC.butter, '#FFFFFF', WC.rose, WC.lilac]);
      steps(g, R, [[w * 0.44, h * 0.9, 1.1], [w * 0.52, h * 0.8, 0.8]], h * 0.05);
      grassTufts(g, R, w, h * 0.78, h, 12, h * 0.035);
    },
    live: function (g, w, h, t, al) { bunting(g, -w * 0.02, h * 0.035, w * 1.04, h * 0.06, h, t, al); },
    busy: function (w, h) { return [{ x: 0, y: 0, w: w, h: h * 0.1 }]; }
  };

  function sceneFront(g, scene, mi, w, h) {
    var sd = SCENE[scene], M = MOOD[mi], seed = hashS(scene);
    paper(g, w, h, seed);
    moodSky(g, w, h, sd, M, rnd(seed + 11 + mi * 7));
    g.save(); sd.front(g, w, h, M, rnd(seed + 3)); g.restore();
    moodOver(g, w, h, sd, M, rnd(seed + 29 + mi));
    paperEdges(g, w, h);
  }
  function sceneLive(g, scene, mi, w, h, t, al) {
    var sd = SCENE[scene], M = MOOD[mi], sp = 1 + 2.5 * al, i, m = Math.min(w, h);
    // one soft cloud drifting across the sky band
    if (!M.rain) {
      var cx = ((t * 0.012 * sp + 0.15) % 1.3) * (w + m * 0.5) - m * 0.25, cy = sd.horizon * h * 0.45;
      g.save(); g.globalAlpha *= 0.55 * Math.min(1, Math.sin(Math.min(1, Math.max(0, cx / w)) * Math.PI) * 3);
      softDot(g, cx, cy, m * 0.07, '#FFFFFF', 0.9); softDot(g, cx + m * 0.06, cy + m * 0.01, m * 0.055, '#FFFFFF', 0.9); softDot(g, cx - m * 0.06, cy + m * 0.015, m * 0.05, '#FFFFFF', 0.9);
      g.restore();
    }
    if (sd.live) { g.save(); sd.live(g, w, h, t, al, M); g.restore(); }
    if (M.rain) {   // soft pencil rain streaks
      g.strokeStyle = 'rgba(120,140,170,0.35)'; g.lineWidth = 1.3; g.lineCap = 'round'; g.beginPath();
      for (i = 0; i < 26; i++) { var q = (t * 0.9 * sp + i * 0.173) % 1, x = ((i * 0.618 + 0.1) % 1) * w + q * m * 0.05, y = q * (h + m * 0.1) - m * 0.05; g.moveTo(x, y); g.lineTo(x - m * 0.01, y + m * 0.04); }
      g.stroke();
      (sd.puddles || []).forEach(function (pq, k) {
        var p = (t * 0.8 + k * 0.41) % 1; g.strokeStyle = 'rgba(255,255,255,' + (0.7 * (1 - p)).toFixed(3) + ')'; g.lineWidth = 1.3;
        g.beginPath(); ell(g, pq[0] * w + (k % 2 ? 6 : -6), pq[1] * h, 2 + p * pq[2] * w * 0.6, 0.6 + p * pq[2] * w * 0.13, 0); g.stroke();
      });
    } else if (M.wind) {   // leaves drifting sideways
      for (i = 0; i < 4; i++) {
        var lp = (t * 0.09 * sp + i * 0.27) % 1, lx = lp * (w + 40) - 20, ly = h * (0.15 + ((i * 0.37) % 0.6)) + Math.sin(t * 2 + i) * m * 0.03;
        g.save(); g.translate(lx, ly); g.rotate(t * 2.4 + i); g.globalAlpha *= Math.sin(lp * Math.PI) * 0.8;
        g.fillStyle = i % 2 ? WC.leafD : '#E2C98E'; g.beginPath(); ell(g, 0, 0, m * 0.014, m * 0.007, 0); g.fill(); g.restore();
      }
    } else {   // sunny / rainbow: a few twinkles
      for (i = 0; i < 4; i++) {
        var k2 = Math.sin(t * 2.2 + i * 1.9); if (k2 < 0.55) continue;
        var sx = w * ((0.15 + i * 0.23) % 1), sy = h * (0.1 + ((i * 0.31) % 0.5)), sz = m * 0.012 * (k2 - 0.4) * 2;
        g.fillStyle = 'rgba(255,255,255,' + Math.min(0.95, (k2 - 0.55) * 2.4).toFixed(3) + ')'; g.beginPath(); starPath(g, sx, sy, sz, sz * 0.3); g.fill();
      }
    }
  }
  function bunting(g, x0, y0, bw, sag, h, t, al) {
    var x1 = x0 + bw, n = Math.max(6, Math.round(bw / (h * 0.085))), cols = ['#EBC6C8', '#D3E3BE', '#F2E5B0', '#D8CFE8', '#C9DCE6'];
    pen(g, 1.3, 0.6); g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2, y0 + sag * 2, x1, y0); g.stroke();
    for (var i = 0; i < n; i++) {
      var s = (i + 0.5) / n, x = x0 + (x1 - x0) * s, y = y0 + 2 * s * (1 - s) * sag * 2, sw = Math.sin(t * 1.8 + i * 0.9) * 0.1 * (1 + 2 * al), fs = h * 0.03;
      g.save(); g.translate(x, y); g.rotate(sw);
      g.fillStyle = cols[i % 5]; g.beginPath(); g.moveTo(-fs, 0); g.lineTo(fs, 0); g.lineTo(0, fs * 1.7); g.closePath(); g.fill();
      pen(g, 1, 0.4); g.stroke();
      g.restore();
    }
  }

  /** Busy scenery boxes of a board picture (board-local px): World.placeSlots prefers slots off these. opt.flip mirrors them. */
  function sceneBusy(scene, w, h, opt) {
    w = num(w, 0); h = num(h, 0);
    var sc = sceneName(scene), out = SCENE[sc].busy ? SCENE[sc].busy(w, h) : [];
    if (opt && opt.flip) out.forEach(function (r) { r.x = w - r.x - r.w; });
    return out;
  }

  var boardCache = {}, boardOrder = [];
  function boardFront(scene, mi, w, h, sc) {
    var key = scene + '|' + mi + '|' + Math.round(w) + 'x' + Math.round(h) + '|' + sc, c = boardCache[key];
    if (c) return c;
    if (!canvasOK()) return null;
    c = newCanvas(w * sc, h * sc); var g = c.getContext('2d'); if (!g) return null;
    g.setTransform(sc, 0, 0, sc, 0, 0); sceneFront(g, scene, mi, w, h);
    boardCache[key] = c; boardOrder.push(key);
    while (boardOrder.length > 8) { var k = boardOrder.shift(); if (boardCache[k]) { boardCache[k].width = 0; boardCache[k].height = 0; } delete boardCache[k]; }
    return c;
  }
  // --- the light wooden easel
  var EW = { base: '#E3BC88', dark: '#A7743F', light: '#F5DCB4', grain: 'rgba(167,116,63,0.28)' };
  function woodBar(ctx, x, y, w, h, r, vertical) {
    var gr = vertical ? ctx.createLinearGradient(x, 0, x + w, 0) : ctx.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, EW.light); gr.addColorStop(0.35, EW.base); gr.addColorStop(1, mix(EW.base, EW.dark, 0.3));
    ctx.fillStyle = gr; ctx.strokeStyle = EW.dark; ctx.lineWidth = 2;
    ctx.beginPath(); rrect(ctx, x, y, w, h, r); ctx.fill(); ctx.stroke();
  }
  function drawFrame(ctx, w, h, r, F) {
    var RO = r + F * 0.6;
    ctx.fillStyle = 'rgba(70,50,30,0.2)'; ctx.beginPath(); rrect(ctx, -F + 3, -F + 8, w + 2 * F, h + 2 * F, RO); ctx.fill();
    ctx.beginPath(); rrect(ctx, -F, -F, w + 2 * F, h + 2 * F, RO); rrect(ctx, 0, 0, w, h, r);
    var wg = ctx.createLinearGradient(0, -F, 0, h + F); wg.addColorStop(0, '#EAC696'); wg.addColorStop(1, '#D9AE78');
    ctx.fillStyle = wg; ctx.fill('evenodd');
    ctx.save(); ctx.beginPath(); rrect(ctx, -F, -F, w + 2 * F, h + 2 * F, RO); rrect(ctx, 0, 0, w, h, r); ctx.clip('evenodd');
    ctx.strokeStyle = EW.grain; ctx.lineWidth = 1.2;
    for (var gi = 0; gi < 3; gi++) { var o = -F + 3 + gi * F * 0.22; ctx.beginPath(); rrect(ctx, o, o, w - 2 * o, h - 2 * o, Math.max(2, RO + o + F * 0.6)); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,244,222,0.9)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); rrect(ctx, -F + 2.5, -F + 2.5, w + 2 * F - 5, h + 2 * F - 5, RO - 2.5); ctx.stroke();
    // mitred corner joints
    ctx.strokeStyle = 'rgba(167,116,63,0.45)'; ctx.lineWidth = 1.4; ctx.beginPath();
    [[0, 0, -1, -1], [w, 0, 1, -1], [0, h, -1, 1], [w, h, 1, 1]].forEach(function (c) { ctx.moveTo(c[0] + c[2] * r * 0.29, c[1] + c[3] * r * 0.29); ctx.lineTo(c[0] + c[2] * (F + r * 0.2) * 0.9, c[1] + c[3] * (F + r * 0.2) * 0.9); });
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = EW.dark; ctx.lineWidth = 2.4; ctx.beginPath(); rrect(ctx, -F, -F, w + 2 * F, h + 2 * F, RO); ctx.stroke();
    ctx.strokeStyle = 'rgba(140,96,52,0.55)'; ctx.lineWidth = 1.6; ctx.beginPath(); rrect(ctx, -0.5, -0.5, w + 1, h + 1, r + 0.5); ctx.stroke();
  }
  function drawEaselTop(ctx, w, h, F) {
    // the clamp at the top holding the paper, and the ledge the board rests on
    var cw = Math.max(40, Math.min(110, w * 0.13)), ch = F + 12;
    woodBar(ctx, w / 2 - cw / 2, -F - 8, cw, ch, 6);
    dot(ctx, w / 2, -F - 8 + ch * 0.45, 3.4, EW.dark); dot(ctx, w / 2 - 0.8, -F - 8 + ch * 0.45 - 0.8, 1.6, EW.light);
    var lx = -F - 14, lw = w + 2 * F + 28, ly = h + F - 6;
    ctx.fillStyle = 'rgba(70,50,30,0.18)'; ctx.beginPath(); rrect(ctx, lx + 3, ly + 6, lw, 14, 6); ctx.fill();
    woodBar(ctx, lx, ly, lw, 14, 6);
    ctx.strokeStyle = 'rgba(255,244,222,0.85)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(lx + 6, ly + 3); ctx.lineTo(lx + lw - 6, ly + 3); ctx.stroke();
  }
  /** the easel legs behind the board: two splayed front legs and a back leg (origin = board top-left; call before drawBoard) */
  function drawEaselLegs(ctx, board) {
    if (!ctx || !board) return;
    var w = num(board.w, 0), h = num(board.h, 0); if (!(w > 4 && h > 4)) return;
    var F = num(board.frame, 22), gy = num(board.ground, h * 1.6), lw = Math.max(12, Math.min(22, w * 0.024));
    var top = -F - 6, spread = Math.min(w * 0.46, (gy - top) * 0.42);   // the apex hides behind the frame + clamp (QA: it peeked over the screen top)
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    function leg(x0, x1, wd, col, dk) {
      var a = Math.atan2(gy - top, x1 - x0), nx = Math.sin(a) * wd / 2, ny = -Math.cos(a) * wd / 2;
      ctx.fillStyle = col; ctx.strokeStyle = dk; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x0 - nx, top - ny); ctx.lineTo(x0 + nx, top + ny); ctx.lineTo(x1 + nx, gy + ny); ctx.lineTo(x1 - nx, gy - ny); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,244,222,0.7)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x0 - nx * 0.4, top - ny * 0.4); ctx.lineTo(x1 - nx * 0.4, gy - ny * 0.4); ctx.stroke();
      ctx.fillStyle = 'rgba(70,60,40,0.18)'; ctx.beginPath(); ell(ctx, x1, gy + 2, wd * 1.1, wd * 0.3, 0); ctx.fill();
    }
    // the back leg (darker, further away), then the two front legs meeting at the top
    leg(w / 2, w / 2, lw * 0.8, mix(EW.base, EW.dark, 0.35), EW.dark);
    leg(w / 2 - lw * 0.4, w / 2 - spread, lw, EW.base, EW.dark);
    leg(w / 2 + lw * 0.4, w / 2 + spread, lw, EW.base, EW.dark);
    woodBar(ctx, w / 2 - lw * 1.1, top - lw * 0.6, lw * 2.2, lw * 1.2, lw * 0.5);
    ctx.restore();
  }
  function drawBoard(ctx, board, scene, season, opt) {
    if (!ctx || !board) return;
    opt = opt || {};
    var w = num(board.w, 0), h = num(board.h, 0); if (!(w > 4 && h > 4)) return;
    var r = Math.min(num(board.r, 26) * 0.5, w / 2, h / 2), F = num(opt.frame != null ? opt.frame : board.frame, 22);
    scene = sceneName(scene);
    var mi = moodIdx(season), t = num(opt.t, 0), al = clamp01(opt.alive);
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (F > 0) drawFrame(ctx, w, h, r, F);
    ctx.save(); ctx.beginPath(); rrect(ctx, 0, 0, w, h, r); ctx.clip();
    var flip = !!opt.flip;
    if (flip) { ctx.save(); ctx.translate(w, 0); ctx.scale(-1, 1); }
    var front = boardFront(scene, mi, w, h, pxScale(ctx, 2));
    if (front) ctx.drawImage(front, 0, 0, w, h);
    else { ctx.save(); sceneFront(ctx, scene, mi, w, h); ctx.restore(); }
    ctx.save(); sceneLive(ctx, scene, mi, w, h, t, al); ctx.restore();
    if (flip) ctx.restore();
    // the paper sits a little deeper than the frame
    ctx.strokeStyle = 'rgba(110,80,40,0.16)'; ctx.lineWidth = 8; ctx.beginPath(); rrect(ctx, -3, -3, w + 6, h + 6, r + 3); ctx.stroke();
    var shine = num(opt.shine, 0);
    if (shine > 0 && shine < 1) {
      var bx = -w * 0.35 + shine * (w * 1.7), bw = Math.max(w, h) * 0.16;
      ctx.save(); ctx.transform(1, 0, -0.45, 1, h * 0.25, 0);
      var sg = ctx.createLinearGradient(bx - bw, 0, bx + bw, 0);
      sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, 'rgba(255,255,255,0.55)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg; ctx.fillRect(bx - bw, -10, bw * 2, h + 20);
      ctx.restore();
    }
    ctx.restore();
    if (F > 0) drawEaselTop(ctx, w, h, F);
    ctx.restore();
  }

  // ================================================================= TRAY — just a faint soft grass shadow under the washing line
  function drawTray(ctx, tray, season, opt) {
    if (!ctx || !tray) return;
    opt = opt || {};
    var x = num(tray.x, 0), y = num(tray.y, 0), w = num(tray.w, 0), h = num(tray.h, 0); if (!(w > 4 && h > 4)) return;
    var mi = moodIdx(season), item = num(opt.item, 112), gy = num(opt.ground, y + h);
    ctx.save();
    var a = mi === 2 ? 0.16 : 0.11;
    var gr = ctx.createLinearGradient(0, gy - item * 0.16, 0, gy + 6);
    gr.addColorStop(0, 'rgba(60,90,50,0)'); gr.addColorStop(1, 'rgba(60,90,50,' + a.toFixed(3) + ')');
    ctx.fillStyle = gr; ctx.beginPath(); ell(ctx, x + w / 2, gy, w * 0.52, item * 0.16, 0); ctx.fill();
    (tray.spots || []).forEach(function (s) {
      var sx = num(s.x, 0);
      var rg = ctx.createRadialGradient(sx, gy - 2, 0, sx, gy - 2, item * 0.42);
      rg.addColorStop(0, 'rgba(50,80,45,' + (a * 1.4).toFixed(3) + ')'); rg.addColorStop(1, 'rgba(50,80,45,0)');
      ctx.fillStyle = rg; ctx.save(); ctx.translate(sx, gy - 2); ctx.scale(1, 0.22); ctx.translate(-sx, -(gy - 2));
      ctx.beginPath(); circ(ctx, sx, gy - 2, item * 0.42); ctx.fill(); ctx.restore();
    });
    ctx.restore();
  }

  // ================================================================= WASHING LINE: rope, posts, pegs
  var ROPE = [{ f: '#F3EBDD', o: '#B8A88E' }, { f: '#F3EBDD', o: '#B8A88E' }, { f: '#E0D7C6', o: '#978870' }, { f: '#F3EBDD', o: '#B8A88E' }];
  function ropePath(ctx, P2) {
    ctx.moveTo(P2[0].x, P2[0].y);
    if (P2.length === 2) { ctx.lineTo(P2[1].x, P2[1].y); return; }
    for (var i = 1; i < P2.length - 1; i++) ctx.quadraticCurveTo(P2[i].x, P2[i].y, (P2[i].x + P2[i + 1].x) / 2, (P2[i].y + P2[i + 1].y) / 2);
    ctx.lineTo(P2[P2.length - 1].x, P2[P2.length - 1].y);
  }
  function drawRope(ctx, pts, season) {
    if (!ctx || !pts || pts.length < 2) return;
    var P2 = []; for (var i = 0; i < pts.length; i++) { var p = pts[i]; if (p && isFinite(p.x) && isFinite(p.y)) P2.push({ x: +p.x, y: +p.y }); }
    if (P2.length < 2) return;
    var mi = moodIdx(season), C = ROPE[mi];
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(60,50,40,0.12)'; ctx.lineWidth = 5; ctx.save(); ctx.translate(1.5, 4); ctx.beginPath(); ropePath(ctx, P2); ctx.stroke(); ctx.restore();
    ctx.strokeStyle = C.o; ctx.lineWidth = 5.6; ctx.beginPath(); ropePath(ctx, P2); ctx.stroke();
    ctx.strokeStyle = C.f; ctx.lineWidth = 3.4; ctx.beginPath(); ropePath(ctx, P2); ctx.stroke();
    // the twist: short slanted ticks every ~6 px along the polyline
    ctx.strokeStyle = rgba(C.o, 0.75); ctx.lineWidth = 1.1; ctx.beginPath();
    var acc = 0, drops = [];
    for (i = 1; i < P2.length; i++) {
      var a = P2[i - 1], b = P2[i], L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 0.01) continue;
      var ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
      for (var s = (6 - acc % 6) % 6; s < L; s += 6) {
        var px = a.x + ux * s, py = a.y + uy * s;
        ctx.moveTo(px - ux * 1.6 + uy * 1.6, py - uy * 1.6 - ux * 1.6); ctx.lineTo(px + ux * 1.6 - uy * 1.6, py + uy * 1.6 + ux * 1.6);
        if (Math.round((acc + s) / 6) % 7 === 3) drops.push([px, py]);
      }
      acc += L;
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 0.9; ctx.save(); ctx.translate(0, -0.9); ctx.beginPath(); ropePath(ctx, P2); ctx.stroke(); ctx.restore();
    if (mi === 2) drops.forEach(function (d) {   // rain: little beads hanging under the wet rope
      ctx.fillStyle = 'rgba(190,215,232,0.95)'; ctx.beginPath(); ctx.moveTo(d[0], d[1] + 1); ctx.quadraticCurveTo(d[0] + 2.6, d[1] + 4, d[0], d[1] + 6.4); ctx.quadraticCurveTo(d[0] - 2.6, d[1] + 4, d[0], d[1] + 1); ctx.fill();
      dot(ctx, d[0] - 0.6, d[1] + 4, 0.8, 'rgba(255,255,255,0.95)');
    });
    // knots at both ends
    [P2[0], P2[P2.length - 1]].forEach(function (k) {
      ctx.fillStyle = C.f; ctx.strokeStyle = C.o; ctx.lineWidth = 1.4;
      ctx.beginPath(); ell(ctx, k.x, k.y, 5.6, 4.4, 0); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(k.x - 2.5, k.y - 3.2); ctx.lineTo(k.x + 1, k.y + 3.6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(k.x + 1, k.y + 4); ctx.quadraticCurveTo(k.x + 3, k.y + 10, k.x + 1, k.y + 14); ctx.stroke();
    });
    ctx.restore();
  }
  var POST = [{ b: '#B98A5E', d: '#7A5532', l: '#D4A87C' }, { b: '#B98A5E', d: '#7A5532', l: '#D4A87C' }, { b: '#9E7350', d: '#634428', l: '#B98E68' }, { b: '#B98A5E', d: '#7A5532', l: '#D4A87C' }];
  function drawPost(ctx, x, yTop, yBottom, season) {
    if (!ctx) return;
    x = num(x, 0); yTop = num(yTop, 0); yBottom = num(yBottom, yTop + 100); if (!(yBottom - yTop > 4)) return;
    var mi = moodIdx(season), C = POST[mi], pw = 16, r = pw / 2;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = 'rgba(50,70,40,0.18)'; ctx.beginPath(); ell(ctx, x + 4, yBottom, pw * 1.3, 4, 0); ctx.fill();
    function body(t) { t.moveTo(x - r, yBottom); t.lineTo(x - r, yTop + r); t.arc(x, yTop + r, r, Math.PI, TAU); t.lineTo(x + r, yBottom); t.closePath(); }
    var gr = ctx.createLinearGradient(x - r, 0, x + r, 0); gr.addColorStop(0, C.l); gr.addColorStop(0.4, C.b); gr.addColorStop(1, mix(C.b, C.d, 0.35));
    ctx.fillStyle = gr; ctx.beginPath(); body(ctx); ctx.fill();
    ctx.save(); ctx.beginPath(); body(ctx); ctx.clip();
    ctx.strokeStyle = rgba(C.d, 0.35); ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(x - 2, yTop + r + 4); ctx.quadraticCurveTo(x - 4, (yTop + yBottom) / 2, x - 1, yBottom); ctx.moveTo(x + 3.5, yTop + r * 2); ctx.quadraticCurveTo(x + 2, (yTop + yBottom) * 0.55, x + 4, yBottom); ctx.stroke();
    ctx.beginPath(); ell(ctx, x + 1, yTop + (yBottom - yTop) * 0.42, 1.8, 3.4, 0); ctx.stroke();
    if (mi === 2) { ctx.fillStyle = 'rgba(80,60,40,0.18)'; ctx.fillRect(x - r, yTop, pw * 0.45, yBottom - yTop); }
    ctx.restore();
    ctx.strokeStyle = C.d; ctx.lineWidth = 2.2; ctx.beginPath(); body(ctx); ctx.stroke();
    ctx.fillStyle = rgba('#FFFFFF', 0.35); ctx.beginPath(); ell(ctx, x - 2.5, yTop + r * 0.8, 2.4, 3.6, -0.4); ctx.fill();
    // a grass tuft at the foot
    ctx.strokeStyle = '#8DB86C'; ctx.lineWidth = 2.2; ctx.beginPath();
    [[-11, -7, -14], [-6, -2, -12], [6, 3, -11], [11, 9, -15], [0, -1, -9]].forEach(function (q) { ctx.moveTo(x + q[0], yBottom + 1); ctx.quadraticCurveTo(x + q[0], yBottom - 4, x + q[1] + q[0] * 0.3, yBottom + q[2]); });
    ctx.stroke();
    ctx.restore();
  }
  /** wooden clothes peg; origin = clip point on the rope; size = item size; open 0..1 */
  function drawPeg(ctx, size, open, season) {
    if (!ctx) return;
    var S = num(size, 112); if (!(S > 4)) return;
    var o = clamp01(open), mi = moodIdx(season), k = S / 112;
    var C = mi === 2 ? { b: '#D2AE84', d: '#8A6640', l: '#E4C8A2' } : { b: '#E2C194', d: '#9A7448', l: '#F4DDB8' };
    var top = -9 * k, bot = 22.4 * k, hw = 4.2 * k, pv = 1 * k, ang = o * 0.32;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    function prong(sg) {
      ctx.save(); ctx.translate(sg * hw * 0.55, pv); ctx.rotate(-sg * ang); ctx.translate(-sg * hw * 0.55, -pv);
      var x0 = sg < 0 ? -hw * 2 : 0, x1 = sg < 0 ? 0 : hw * 2;
      ctx.fillStyle = sg < 0 ? C.l : C.b; ctx.strokeStyle = C.d; ctx.lineWidth = Math.max(1, 1.3 * k);
      ctx.beginPath();
      ctx.moveTo(x0 + (sg < 0 ? 0.6 : 0) * k, top); ctx.lineTo(x1 - (sg > 0 ? 0.6 : 0) * k, top);
      ctx.lineTo(x1 - (sg > 0 ? 1.2 * k : 0), bot); ctx.quadraticCurveTo((x0 + x1) / 2, bot + 1.6 * k, x0 + (sg < 0 ? 1.2 * k : 0), bot);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = rgba(C.d, 0.4); ctx.lineWidth = Math.max(0.6, 0.8 * k); ctx.beginPath(); ctx.moveTo((x0 + x1) / 2, top + 3 * k); ctx.lineTo((x0 + x1) / 2, bot - 4 * k); ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(40,30,20,0.16)'; ctx.beginPath(); rrect(ctx, -hw * 2 + 1.5 * k, top + 2 * k, hw * 4, bot - top, hw); ctx.fill();
    prong(-1); prong(1);
    // the metal spring coil at the pivot (on the rope)
    ctx.fillStyle = '#D4D2DA'; ctx.strokeStyle = '#7E7A8C'; ctx.lineWidth = Math.max(0.8, 1 * k);
    ctx.beginPath(); rrect(ctx, -hw * 2.3, pv - 2.4 * k, hw * 4.6, 4.8 * k, 2.4 * k); ctx.fill(); ctx.stroke();
    ctx.beginPath(); for (var i = 1; i < 4; i++) { var cx = -hw * 2.3 + hw * 4.6 * i / 4; ctx.moveTo(cx, pv - 2.4 * k); ctx.lineTo(cx + 0.8 * k, pv + 2.4 * k); } ctx.stroke();
    ctx.restore();
  }

  // ================================================================= BUBBLE
  function drawBubble(ctx, r, opt) {
    if (!ctx) return;
    r = num(r, 30); if (!(r > 0.5)) return;
    opt = opt || {};
    var pop = clamp01(opt.pop), t = num(opt.t, 0);
    if (pop >= 1) return;
    ctx.save();
    if (pop > 0) {   // ring breaks into droplets
      var q = pop, rr = r * (1 + 0.35 * q);
      ctx.globalAlpha *= 1 - q;
      for (var i = 0; i < 10; i++) {
        var a = i * TAU / 10 + 0.3; dot(ctx, Math.cos(a) * rr * (1 + 0.3 * q), Math.sin(a) * rr * (1 + 0.3 * q), Math.max(1.2, r * 0.1 * (1 - q * 0.4)), i % 2 ? 'rgba(200,230,255,0.95)' : 'rgba(255,230,250,0.95)');
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(1, r * 0.06);
      for (i = 0; i < 6; i++) { a = i * TAU / 6 + q; ctx.beginPath(); ctx.arc(0, 0, rr, a, a + 0.45 * (1 - q)); ctx.stroke(); }
      ctx.restore(); return;
    }
    var wob = Math.sin(t * 3.1) * 0.03;
    ctx.scale(1 + wob, 1 - wob);
    // visible on the pale board too (visual P2-9): a milky fill, a strong blue rim, the rainbow sheen and a big white glint
    var g = ctx.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.1, 0, 0, r);
    g.addColorStop(0, 'rgba(255,255,255,0.28)'); g.addColorStop(0.7, 'rgba(225,240,255,0.3)'); g.addColorStop(1, 'rgba(190,215,250,0.5)');
    ctx.fillStyle = g; ctx.beginPath(); circ(ctx, 0, 0, r); ctx.fill();
    ctx.strokeStyle = 'rgba(120,170,230,0.85)'; ctx.lineWidth = 4; ctx.beginPath(); circ(ctx, 0, 0, r - 2); ctx.stroke();
    var hues = ['rgba(255,150,190,0.55)', 'rgba(255,210,120,0.55)', 'rgba(150,230,170,0.55)', 'rgba(130,190,255,0.6)', 'rgba(200,150,255,0.55)'];
    ctx.lineWidth = Math.max(1.2, r * 0.07);
    for (i = 0; i < 10; i++) {
      var a0 = i * TAU / 10 + t * 0.6;
      ctx.strokeStyle = hues[i % 5]; ctx.beginPath(); ctx.arc(0, 0, r * 0.95, a0, a0 + TAU / 10 + 0.02); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = Math.max(1, r * 0.035); ctx.beginPath(); circ(ctx, 0, 0, r); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.55, Math.PI * 1.08, Math.PI * 1.45); ctx.stroke();   // the upper-left glint arc
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ell(ctx, -r * 0.4, -r * 0.42, r * 0.2, r * 0.11, -0.75); ctx.fill();
    dot(ctx, -r * 0.12, -r * 0.62, r * 0.06, 'rgba(255,255,255,0.85)');
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = Math.max(1, r * 0.05);
    ctx.beginPath(); ctx.arc(0, 0, r * 0.75, 0.3, 1.1); ctx.stroke();
    ctx.restore();
  }

  // ================================================================= ICON
  function drawIcon(ctx, thing, size) {
    if (!ctx || !thing) return;
    size = num(size, 100); if (!(size > 0)) return;
    var t = thing, k = t.kind;
    ctx.save();
    if (k === 'number' || k === 'letter') {
      drawPiece(ctx, { kind: 'glyph', text: k === 'number' ? (t.n != null ? t.n : t.text) : t.text, color: t.color }, size * 0.86, {});
    } else if (k === 'color') {
      var c = pal(t.color), s = size / 100;
      ctx.scale(s, s); ctx.lineJoin = 'round';
      var blob = function (x) {
        x.moveTo(40, 0);
        for (var i = 1; i <= 9; i++) { var a = i * TAU / 9, am = a - TAU / 18, ro = i % 2 ? 44 : 38; x.quadraticCurveTo(Math.cos(am) * 48, Math.sin(am) * 46, Math.cos(a) * ro, Math.sin(a) * ro * 0.95); }
        x.closePath();
      };
      cel(ctx, 'ic.blob', blob, c, { s: 5, hl: [-16, -18, 10, 6, -0.6] });
      dot(ctx, 30, 34, 6, c.base); ctx.strokeStyle = lineOf(c); ctx.lineWidth = 2.4; ctx.beginPath(); circ(ctx, 30, 34, 6); ctx.stroke();
      dot(ctx, 4, -24, 3.5, 'rgba(255,255,255,0.7)');
    } else if (k === 'size') {
      var big = t.big === true || t.size === 'big', inner = t.animal ? { kind: 'animal', animal: t.animal } : { kind: 'obj', obj: t.obj || 'can', color: t.color || 'red' };
      if (big) drawPiece(ctx, inner, size * 0.92, {});
      else {
        ctx.strokeStyle = 'rgba(120,100,80,0.28)'; ctx.setLineDash([5, 5]); ctx.lineWidth = 2;
        ctx.beginPath(); rrect(ctx, -size * 0.44, -size * 0.44, size * 0.88, size * 0.88, size * 0.12); ctx.stroke(); ctx.setLineDash([]);
        ctx.translate(0, size * 0.14); drawPiece(ctx, inner, size * 0.48, {});
      }
    } else if (k === 'obj' || k === 'shape' || k === 'bananas' || k === 'bunch' || k === 'dots' || k === 'animal' || k === 'glyph') {
      drawPiece(ctx, t, size * 0.92, {});
    } else {
      dot(ctx, 0, 0, size * 0.35, NEUTRAL.base); ctx.strokeStyle = NEUTRAL.dark; ctx.lineWidth = 3; ctx.beginPath(); circ(ctx, 0, 0, size * 0.35); ctx.stroke();
    }
    ctx.restore();
  }

  // ================================================================= GHOST HAND (points up-left, tip at origin)
  function drawGhostHand(ctx, size, press) {
    if (!ctx) return;
    var s = num(size, 100); if (!(s > 0)) return;
    var p = clamp01(press), F = '#FCE9D6', L = '#B9835A', EDGE = '#4A3B5C';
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
    hand(ctx); ctx.lineWidth = s * 0.07 + 6; ctx.strokeStyle = EDGE; ctx.stroke(); ctx.restore();
    hand(ctx); ctx.lineWidth = s * 0.07; ctx.strokeStyle = L; ctx.stroke();
    hand(ctx); ctx.fillStyle = F; ctx.fill();
    ctx.strokeStyle = '#F1D6B8'; ctx.lineWidth = s * 0.03;
    ctx.beginPath(); ctx.moveTo(0, s * 0.5); ctx.lineTo(s * 0.18, s * 0.5); ctx.moveTo(0, s * 0.62); ctx.lineTo(s * 0.18, s * 0.62); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ell(ctx, -s * 0.03, s * 0.12, s * 0.025, s * 0.07, 0); ctx.fill();
    // cuff: Toto's warm brown fur
    ctx.fillStyle = '#9A6B4B'; ctx.strokeStyle = '#5A3A26'; ctx.lineWidth = s * 0.035;
    ctx.beginPath(); rrect(ctx, -s * 0.25, s * 0.76, s * 0.46, s * 0.15, s * 0.07); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#B98A66'; ctx.lineWidth = s * 0.02; ctx.beginPath();
    for (var fi = 0; fi < 5; fi++) { var fx = -s * 0.18 + fi * s * 0.08; ctx.moveTo(fx, s * 0.8); ctx.lineTo(fx + s * 0.02, s * 0.86); } ctx.stroke();
    ctx.restore();
  }

  // ================================================================= GARDEN finale bits: sunflower, bed flowers, seed, frog
  var PLANT = { stem: '#7DB063', stemD: '#4E7A3A', leaf: '#86BC6A', leafD: '#4E7A3A', leafL: '#B4DA98' };
  function ease(v) { v = clamp01(v); return v * v * (3 - 2 * v); }
  function leafPath(t, x, y, L, a, wd) {   // a pointed leaf from (x, y) of length L at angle a
    var ex = x + Math.cos(a) * L, ey = y + Math.sin(a) * L, nx = -Math.sin(a) * L * wd, ny = Math.cos(a) * L * wd;
    var mx = (x + ex) / 2, my = (y + ey) / 2;
    t.moveTo(x, y); t.quadraticCurveTo(mx + nx, my + ny, ex, ey); t.quadraticCurveTo(mx - nx, my - ny, x, y); t.closePath();
  }
  function drawLeaf(ctx, x, y, L, a, wd, lw) {
    ctx.fillStyle = PLANT.leaf; ctx.strokeStyle = PLANT.leafD; ctx.lineWidth = lw;
    ctx.beginPath(); leafPath(ctx, x, y, L, a, wd); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = rgba(PLANT.leafL, 0.9); ctx.lineWidth = lw * 0.6; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * L * 0.8, y + Math.sin(a) * L * 0.8); ctx.stroke();
  }
  function petal(ctx, L, wd) { ctx.moveTo(0, 0); ctx.quadraticCurveTo(wd, L * 0.45, 0, L); ctx.quadraticCurveTo(-wd, L * 0.45, 0, 0); ctx.closePath(); }

  /** the giant finale sunflower; origin = bottom centre (stem base), size = width; height ≈ 1.5 × size */
  function drawBloom(ctx, size, open, t) {
    if (!ctx) return;
    var W = num(size, 160); if (!(W > 2)) return;
    var a = clamp01(open), tt = num(t, 0), lw = Math.max(1.5, W * 0.016), hy = -W * 1.08, sw = Math.sin(tt * 1.3) * 0.025;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    oval(ctx, 0, 0, W * 0.3, W * 0.05, 0, 'rgba(50,70,40,0.22)');
    ctx.rotate(sw);
    // stem + two big leaves
    ctx.strokeStyle = PLANT.stemD; ctx.lineWidth = W * 0.075 + lw * 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(W * 0.05, hy * 0.5, 0, hy); ctx.stroke();
    ctx.strokeStyle = PLANT.stem; ctx.lineWidth = W * 0.075; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(W * 0.05, hy * 0.5, 0, hy); ctx.stroke();
    ctx.strokeStyle = rgba(PLANT.leafL, 0.8); ctx.lineWidth = W * 0.015; ctx.beginPath(); ctx.moveTo(-W * 0.015, -W * 0.05); ctx.quadraticCurveTo(W * 0.03, hy * 0.5, -W * 0.015, hy * 0.85); ctx.stroke();
    var lf = 0.75 + 0.25 * ease(a * 2);
    drawLeaf(ctx, W * 0.01, -W * 0.34, W * 0.42 * lf, Math.PI + 0.45 + Math.sin(tt * 1.7) * 0.04, 0.32, lw);
    drawLeaf(ctx, W * 0.025, -W * 0.6, W * 0.4 * lf, -0.5 + Math.sin(tt * 1.5 + 1) * 0.04, 0.32, lw);
    // glow behind the head
    if (a > 0.02) {
      var gk = ease(a), gr = ctx.createRadialGradient(0, hy, 0, 0, hy, W * (0.4 + 0.35 * gk));
      gr.addColorStop(0, 'rgba(255,240,160,' + (0.75 * gk).toFixed(3) + ')'); gr.addColorStop(0.55, 'rgba(255,214,90,' + (0.3 * gk).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,214,90,0)');
      ctx.fillStyle = gr; ctx.fillRect(-W, hy - W, W * 2, W * 2);
      for (var i = 0; i < 12; i++) {   // soft rays
        var ra = i * TAU / 12 + tt * 0.25, rl = W * (0.62 + 0.1 * (i % 2)) * gk;
        ctx.fillStyle = 'rgba(255,244,190,' + (0.22 * gk).toFixed(3) + ')';
        ctx.beginPath(); ctx.moveTo(0, hy); ctx.lineTo(Math.cos(ra - 0.06) * rl, hy + Math.sin(ra - 0.06) * rl); ctx.lineTo(Math.cos(ra + 0.06) * rl, hy + Math.sin(ra + 0.06) * rl); ctx.closePath(); ctx.fill();
      }
    }
    var dr = W * (0.13 + 0.07 * ease(a)), pl = W * 0.26 * ease((a - 0.05) / 0.95), pw = W * 0.075;
    ctx.save(); ctx.translate(0, hy);
    // green sepals (the closed bud) — always under the petals
    for (i = 0; i < 10; i++) {
      ctx.save(); ctx.rotate(i * TAU / 10 + 0.15); ctx.translate(0, dr * 0.7);
      ctx.fillStyle = PLANT.stem; ctx.strokeStyle = PLANT.stemD; ctx.lineWidth = lw * 0.8; ctx.beginPath(); petal(ctx, dr * 0.7 + W * 0.04, W * 0.05); ctx.fill(); ctx.stroke(); ctx.restore();
    }
    if (pl > 0.5) {
      [[16, 0, '#F4B732', '#B8801A'], [16, TAU / 32, '#FFD54A', '#C9921C']].forEach(function (ring, ri) {
        for (var j = 0; j < ring[0]; j++) {
          var an = j * TAU / ring[0] + ring[1] + Math.sin(tt * 2 + j) * 0.02;
          ctx.save(); ctx.rotate(an); ctx.translate(0, dr * 0.82);
          ctx.fillStyle = ring[2]; ctx.strokeStyle = ring[3]; ctx.lineWidth = lw * 0.8;
          ctx.beginPath(); petal(ctx, pl * (ri ? 0.92 : 1), pw * (ri ? 1 : 0.9)); ctx.fill(); ctx.stroke();
          if (ri) { ctx.strokeStyle = 'rgba(255,246,200,0.8)'; ctx.lineWidth = lw * 0.5; ctx.beginPath(); ctx.moveTo(0, pl * 0.15); ctx.lineTo(0, pl * 0.7); ctx.stroke(); }
          ctx.restore();
        }
      });
    }
    // the seed disc with a friendly face
    ctx.fillStyle = '#8A5A35'; ctx.strokeStyle = '#5A3820'; ctx.lineWidth = lw; ctx.beginPath(); circ(ctx, 0, 0, dr); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#A06C40'; ctx.beginPath(); circ(ctx, -dr * 0.08, -dr * 0.1, dr * 0.78); ctx.fill();
    for (i = 0; i < 34; i++) { var ga = i * 2.39996, gd = dr * 0.82 * Math.sqrt((i + 0.5) / 34); dot(ctx, Math.cos(ga) * gd, Math.sin(ga) * gd, dr * 0.045, 'rgba(70,40,20,0.45)'); }
    if (a > 0.3) {
      var fk = ease((a - 0.3) / 0.5), happy = a > 0.92 ? 1 : 0;
      ctx.save(); ctx.globalAlpha *= fk;
      eye(ctx, -dr * 0.34, -dr * 0.12, dr * 0.13, happy); eye(ctx, dr * 0.34, -dr * 0.12, dr * 0.13, happy);
      cheeks(ctx, -dr * 0.58, dr * 0.58, dr * 0.2, dr * 0.13);
      smile(ctx, 0, dr * 0.18, dr * 0.28, 0.9, '#4A2A14');
      ctx.restore();
    }
    if (a < 0.35) {   // the closed green bud wraps the disc; it opens as `open` grows
      var bk = 1 - a / 0.35;
      ctx.save(); ctx.globalAlpha *= bk;
      ctx.fillStyle = PLANT.stem; ctx.strokeStyle = PLANT.stemD; ctx.lineWidth = lw;
      ctx.beginPath(); circ(ctx, 0, 0, dr * 1.08); ctx.fill(); ctx.stroke();
      for (i = 0; i < 5; i++) { ctx.save(); ctx.rotate(-Math.PI / 2 + (i - 2) * 0.55); ctx.beginPath(); petal(ctx, dr * 1.3, dr * 0.4); ctx.fill(); ctx.stroke(); ctx.restore(); }
      ctx.strokeStyle = rgba(PLANT.leafL, 0.9); ctx.lineWidth = lw * 0.8; ctx.beginPath(); ctx.arc(0, 0, dr * 0.7, Math.PI * 1.1, Math.PI * 1.5); ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ell(ctx, -dr * 0.4, -dr * 0.5, dr * 0.25, dr * 0.12, -0.6); ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  function flowerCol(color) {
    if (typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)) return C3(color, mix(color, '#3A2A2A', 0.32), mix(color, '#FFFFFF', 0.5));
    return pal(color);
  }
  /** a bed flower; origin = bottom centre, size = full height, kind 0 tulip | 1 daisy | 2 round, grow 0..1 (> 1 overshoot) */
  function drawFlower(ctx, size, kind, color, grow, t) {
    if (!ctx) return;
    var S = num(size, 60); if (!(S > 2)) return;
    var g = Math.max(0, Math.min(1.35, num(grow, 1))), tt = num(t, 0), c = flowerCol(color), k = Math.round(num(kind, 0));
    k = ((k % 3) + 3) % 3;
    if (g <= 0.001) return;
    var lw = Math.max(1, S * 0.03), sh = S * 0.62 * ease((g - 0.08) / 0.5), sp = ease(g / 0.25);
    var hs = g > 1 ? g : ease((g - 0.42) / 0.5), op = ease((g - 0.62) / 0.38);
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    oval(ctx, 0, 0, S * 0.14 * Math.max(sp, 0.3), S * 0.03, 0, 'rgba(60,45,30,0.25)');
    ctx.rotate(Math.sin(tt * 1.6 + S) * 0.05 * Math.min(1, g));
    // the sprout's two leaves, then the stem
    var ls = S * 0.2 * sp;
    if (ls > 0.5) { drawLeaf(ctx, 0, -Math.min(sh, S * 0.05), ls, Math.PI + 0.55, 0.38, lw); drawLeaf(ctx, 0, -Math.min(sh, S * 0.08), ls * 0.9, -0.6, 0.38, lw); }
    if (sh > 0.5) {
      ctx.strokeStyle = PLANT.stemD; ctx.lineWidth = S * 0.05 + lw * 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(S * 0.03, -sh * 0.5, 0, -sh); ctx.stroke();
      ctx.strokeStyle = PLANT.stem; ctx.lineWidth = S * 0.05; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(S * 0.03, -sh * 0.5, 0, -sh); ctx.stroke();
    }
    if (hs > 0.01) {
      ctx.save(); ctx.translate(0, -sh); ctx.scale(hs, hs);
      var R = S * 0.17;
      if (op < 0.05 || k === 0) {   // bud / tulip cup
        var o2 = k === 0 ? 0.25 + 0.75 * op : 0, bw = R * (0.62 + 0.5 * o2), bh = R * 1.6;
        ctx.fillStyle = mix(c.base, c.dark, 0.2); ctx.strokeStyle = c.dark; ctx.lineWidth = lw;
        [-1, 1].forEach(function (sg) { ctx.beginPath(); ctx.moveTo(0, R * 0.1); ctx.quadraticCurveTo(sg * bw * 1.25, -bh * 0.2, sg * bw * (0.55 + 0.35 * o2), -bh); ctx.quadraticCurveTo(sg * bw * 0.25, -bh * 0.55, 0, -bh * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke(); });
        ctx.fillStyle = c.base; ctx.beginPath(); ctx.moveTo(-bw * 0.85, -bh * 0.3); ctx.quadraticCurveTo(-bw * 0.9, R * 0.3, 0, R * 0.3); ctx.quadraticCurveTo(bw * 0.9, R * 0.3, bw * 0.85, -bh * 0.3);
        ctx.quadraticCurveTo(bw * 0.6, -bh * 1.05, 0, -bh * 1.08); ctx.quadraticCurveTo(-bw * 0.6, -bh * 1.05, -bw * 0.85, -bh * 0.3); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = rgba(mix(c.light, '#FFFFFF', 0.4), 0.75); ctx.beginPath(); ell(ctx, -bw * 0.35, -bh * 0.55, bw * 0.16, bh * 0.25, 0.15); ctx.fill();
      } else if (k === 1) {   // daisy: petals in the colour round a butter centre
        for (var i = 0; i < 10; i++) {
          ctx.save(); ctx.rotate(i * TAU / 10 + 0.2); ctx.translate(0, R * 0.32);
          ctx.fillStyle = i % 2 ? c.base : mix(c.base, c.light, 0.25); ctx.strokeStyle = c.dark; ctx.lineWidth = lw * 0.8;
          ctx.beginPath(); ell(ctx, 0, R * 0.42 * op + R * 0.12, R * 0.22, R * 0.5 * op + R * 0.12, 0); ctx.fill(); ctx.stroke(); ctx.restore();
        }
        ctx.fillStyle = '#F6CE4E'; ctx.strokeStyle = '#B98E1C'; ctx.lineWidth = lw; ctx.beginPath(); circ(ctx, 0, 0, R * 0.42); ctx.fill(); ctx.stroke();
        dot(ctx, -R * 0.12, -R * 0.14, R * 0.12, 'rgba(255,255,255,0.7)');
      } else {   // round pompom flower
        var pts = [[0, 0], [-0.55, -0.15], [0.55, -0.15], [-0.3, -0.62], [0.3, -0.62], [-0.3, 0.38], [0.3, 0.38]];
        pts.forEach(function (p, j) {
          var rr = R * (0.42 + 0.18 * op);
          ctx.fillStyle = j % 2 ? c.base : mix(c.base, c.light, 0.2); ctx.strokeStyle = c.dark; ctx.lineWidth = lw * 0.8;
          ctx.beginPath(); circ(ctx, p[0] * R * (0.6 + 0.4 * op), p[1] * R * (0.6 + 0.4 * op) - R * 0.3, rr); ctx.fill(); ctx.stroke();
        });
        dot(ctx, -R * 0.25, -R * 0.75, R * 0.14, 'rgba(255,255,255,0.7)');
      }
      ctx.restore();
    }
    ctx.restore();
  }
  /** a glowing seed (origin = centre, radius r); its sparkle trail points to −x */
  function drawSeed(ctx, r, t) {
    if (!ctx) return;
    r = num(r, 10); if (!(r > 0.5)) return;
    var tt = num(t, 0);
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    softDot(ctx, 0, 0, r * 3.2, '#FFE79A', 0.55);
    for (var i = 0; i < 6; i++) {
      var x = -r * (1.8 + i * 1.5), y = Math.sin(tt * 9 + i * 1.3) * r * 0.5, s = r * (0.75 - i * 0.1), a = 0.95 - i * 0.14;
      if (s <= 0.2 || a <= 0) continue;
      ctx.fillStyle = rgba(i % 2 ? '#FFFFFF' : '#FFE58A', a); ctx.beginPath(); starPath(ctx, x, y, s, s * 0.3); ctx.fill();
    }
    ctx.save(); ctx.rotate(-0.5 + Math.sin(tt * 6) * 0.15);
    ctx.fillStyle = '#B07A45'; ctx.strokeStyle = '#6E4626'; ctx.lineWidth = Math.max(1, r * 0.16);
    ctx.beginPath(); ctx.moveTo(0, -r * 1.15); ctx.bezierCurveTo(r * 0.9, -r * 0.6, r * 0.9, r * 0.95, 0, r * 0.95); ctx.bezierCurveTo(-r * 0.9, r * 0.95, -r * 0.9, -r * 0.6, 0, -r * 1.15); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,230,190,0.75)'; ctx.lineWidth = Math.max(0.8, r * 0.12); ctx.beginPath(); ctx.moveTo(-r * 0.25, -r * 0.6); ctx.quadraticCurveTo(-r * 0.45, 0, -r * 0.2, r * 0.55); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); starPath(ctx, r * 0.9, -r * 0.9, r * 0.7 * (0.6 + 0.4 * Math.sin(tt * 7)), r * 0.18); ctx.fill();
    ctx.restore();
  }

  // ================================================================= FROG peeking out of a puddle (origin = puddle surface centre)
  var FROG = C3('#7DBE6E', '#4F8A45', '#B5DDA6');
  function drawFish(ctx, size, a) {
    if (!ctx) return;
    var S = num(size, 60), v = clamp01(a); if (!(S > 1)) return;
    var R = S * 0.5, lw = Math.max(1.5, S * 0.045), cy = -R * 0.55 + (1 - v) * R * 1.75;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // the puddle
    ctx.fillStyle = 'rgba(150,190,210,0.75)'; ctx.beginPath(); ell(ctx, 0, R * 0.12, S * 0.85, S * 0.2, 0); ctx.fill();
    ctx.strokeStyle = 'rgba(110,150,170,0.6)'; ctx.lineWidth = lw * 0.7; ctx.beginPath(); ell(ctx, 0, R * 0.12, S * 0.85, S * 0.2, 0); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ell(ctx, -S * 0.3, R * 0.04, S * 0.3, S * 0.05, 0); ctx.fill();
    if (v > 0.001) {
      ctx.save(); ctx.beginPath(); ctx.rect(-S * 2, -S * 3, S * 4, S * 3 + R * 0.08); ctx.clip();
      ctx.translate(0, cy);
      var head = function (t) { ell(t, 0, 0, R, R * 0.68, 0); circ(t, -R * 0.5, -R * 0.58, R * 0.33); circ(t, R * 0.5, -R * 0.58, R * 0.33); };
      ctx.strokeStyle = FROG.dark; ctx.lineWidth = lw * 2; ctx.beginPath(); head(ctx); ctx.stroke();
      ctx.fillStyle = FROG.base; ctx.beginPath(); head(ctx); ctx.fill();
      ctx.save(); ctx.beginPath(); head(ctx); ctx.clip();
      ctx.fillStyle = shadeOf(FROG); ctx.fillRect(-R * 1.2, R * 0.15, R * 2.4, R);
      ctx.fillStyle = FROG.base; ctx.beginPath(); ell(ctx, -R * 0.06, -R * 0.06, R * 0.96, R * 0.6, 0); ctx.fill();
      ctx.fillStyle = rgba('#EAF2C8', 0.9); ctx.beginPath(); ell(ctx, 0, R * 0.52, R * 0.7, R * 0.3, 0); ctx.fill();
      ctx.restore();
      ctx.fillStyle = rgba(FROG.light, 0.7); ctx.beginPath(); ell(ctx, -R * 0.35, -R * 0.2, R * 0.3, R * 0.12, -0.3); ctx.fill();
      [-1, 1].forEach(function (sg) {
        dot(ctx, sg * R * 0.5, -R * 0.6, R * 0.25, '#FFFFFF');
        ctx.strokeStyle = rgba(FROG.dark, 0.5); ctx.lineWidth = lw * 0.5; ctx.beginPath(); circ(ctx, sg * R * 0.5, -R * 0.6, R * 0.25); ctx.stroke();
        eye(ctx, sg * R * 0.47, -R * 0.56, R * 0.14, 0);
      });
      dot(ctx, -R * 0.1, -R * 0.12, R * 0.035, FROG.dark); dot(ctx, R * 0.1, -R * 0.12, R * 0.035, FROG.dark);
      cheeks(ctx, -R * 0.62, R * 0.62, R * 0.12, R * 0.15);
      ctx.strokeStyle = FROG.dark; ctx.lineWidth = lw * 0.8; ctx.beginPath(); ctx.moveTo(-R * 0.5, R * 0.08); ctx.quadraticCurveTo(-R * 0.25, R * 0.26, -R * 0.12, R * 0.18); ctx.moveTo(R * 0.5, R * 0.08); ctx.quadraticCurveTo(R * 0.25, R * 0.26, R * 0.12, R * 0.18); ctx.stroke();
      ctx.fillStyle = '#B4584A'; ctx.beginPath(); ell(ctx, 0, R * 0.2, R * 0.12, R * 0.12, 0); ctx.fill();   // a round "o", blowing bubbles
      ctx.fillStyle = 'rgba(255,190,190,0.85)'; ctx.beginPath(); ell(ctx, 0, R * 0.25, R * 0.06, R * 0.05, 0); ctx.fill();
      ctx.restore();
      // ripples + the waterline + little hands on the rim
      var k = Math.min(1, v * 1.6);
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * k).toFixed(3) + ')'; ctx.lineWidth = Math.max(1.5, S * 0.04);
      ctx.beginPath(); ctx.ellipse(0, R * 0.06, R * 1.05, S * 0.07, 0, 0.1, Math.PI - 0.1); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.5 * k).toFixed(3) + ')'; ctx.lineWidth = Math.max(1, S * 0.025);
      ctx.beginPath(); ell(ctx, 0, R * 0.1, S * 0.72, S * 0.15, 0); ctx.stroke();
      if (v > 0.6) {
        var hk = ease((v - 0.6) / 0.4);
        [-1, 1].forEach(function (sg) {
          var hx = sg * R * 0.95, hy = R * 0.06;
          ctx.fillStyle = FROG.base; ctx.strokeStyle = FROG.dark; ctx.lineWidth = lw * 0.7;
          for (var f = -1; f <= 1; f++) { ctx.beginPath(); circ(ctx, hx + f * R * 0.13 * hk, hy - R * 0.04, R * 0.08 * hk + 0.3); ctx.fill(); ctx.stroke(); }
        });
      }
    }
    ctx.restore();
  }

  function clearCache() {
    pcache = {}; pN = 0; bcache = {}; geomCache = {}; specCache = {}; bananaCache = {}; dotsCache = {};
    Object.keys(layerCache).forEach(function (k) { freeLayer(layerCache[k]); }); layerCache = {}; layerOrder = [];
    Object.keys(boardCache).forEach(function (k) { boardCache[k].width = 0; }); boardCache = {}; boardOrder = [];
    Object.keys(spriteCache).forEach(function (k) { spriteCache[k].c.width = 0; }); spriteCache = {}; spriteOrder = [];
    measureCtx = null;
  }

  RG.PuzzleArt = {
    drawPiece: drawPiece, drawShadow: drawShadow, pieceBox: pieceBox, drawBoard: drawBoard, drawEaselLegs: drawEaselLegs, drawTray: drawTray,
    drawRope: drawRope, drawPost: drawPost, drawPeg: drawPeg, drawBloom: drawBloom, drawFlower: drawFlower, drawSeed: drawSeed,
    drawBubble: drawBubble, drawIcon: drawIcon, drawGhostHand: drawGhostHand, sceneBusy: sceneBusy, drawFish: drawFish, bananaSpots: bananaSpots,
    pal: pal, PALETTE: FALLBACK, FONT: FONT, OBJECTS: OBJECTS, SHAPES: SHAPES, ANIMALS: ANIMALS, SCENES: SCENES, SCENE_ALIAS: SCENE_ALIAS,
    thingKey: thingKey, clearCache: clearCache
  };
})(typeof window !== 'undefined' ? window : this);
